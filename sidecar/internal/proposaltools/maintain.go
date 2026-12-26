package proposaltools

// maintain.go — proposal_update / proposal_delete / proposal_export 移植
//（V4 builtin/proposal_maintain_tools.go）。update / delete 无原生演练形态
// → confirm 写入闸拒到确认（V5 唯一行为偏离，同造价）；export 是文件发放
//（可恢复）→ 不闸。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/wspath"
)

// proposalResolve 取方案；不存在时给带清单指引的错误。
func proposalResolve(st *proposal.Store, name string) (*proposal.Proposal, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, errors.New("proposal（方案标题）为必填项")
	}
	p, err := st.Resolve(name)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	if p == nil {
		return nil, fmt.Errorf("方案库里没有《%s》。不填参数调用 proposal_search 可看方案清单", name)
	}
	return p, nil
}

// ── proposal_update：改元数据 / 增量修正小节 ─────────────────────────

// UpdateTool proposal_update。
type UpdateTool struct {
	store    *proposal.Store
	workRoot string
}

// NewUpdateTool 构造。
func NewUpdateTool(store *proposal.Store, workRoot string) *UpdateTool {
	return &UpdateTool{store: store, workRoot: workRoot}
}

func (t *UpdateTool) Name() string { return "proposal_update" }
func (t *UpdateTool) Description() string {
	return "修改方案库里的一份方案，不必整册重录。两类改动可同时给：①元数据 title（改名）/project_type/year/summary/workspace；②增量修正某一小节 section_id + section_title（标题路径与子节路径随之更新）和/或 body（整节替换正文）。section_id 来自 proposal_search 命中或标题树。只在你明确要改的字段；只改元数据时不要给 section_id。改动持久化数据：V5 写入闸——先给用户看要改什么，用户同意后带 confirm=true 执行。"
}
func (t *UpdateTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "proposal":{"type":"string","description":"要改的方案（标题）"},
  "title":{"type":"string","description":"改方案标题（方案名随之改）"},
  "project_type":{"type":"string","description":"项目类型"},
  "year":{"type":"string","description":"年度"},
  "summary":{"type":"string","description":"一段话摘要"},
  "workspace":{"type":"string","description":"来源工作区路径（归档信息，不参与分组与检索）"},
  "section_id":{"type":"integer","description":"只修正这一小节（增量，不必整册重录）"},
  "section_title":{"type":"string","description":"小节的新标题；它的子节标题路径一并更新"},
  "body":{"type":"string","description":"整节替换的新正文（Markdown）；相对图片按会话工作区解析并托管"},
  "confirm":{"type":"boolean","description":"V5 写入闸：用户确认改动内容后带 confirm=true 正式执行；不带时本工具拒绝执行"}
},
"required":["proposal"]}`)
}

func (t *UpdateTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Proposal     string  `json:"proposal"`
		Title        string  `json:"title"`
		ProjectType  string  `json:"project_type"`
		Year         metaStr `json:"year"`
		Summary      string  `json:"summary"`
		Workspace    string  `json:"workspace"`
		SectionID    int64   `json:"section_id"`
		SectionTitle *string `json:"section_title"`
		Body         *string `json:"body"`
		Confirm      bool    `json:"confirm"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	if !p.Confirm {
		// 先核对存在性与改动面，把「将要改什么」回给模型，便于向用户复述确认。
		st := t.store
		prop, err := proposalResolve(st, p.Proposal)
		if err != nil {
			return "", err
		}
		var b strings.Builder
		b.WriteString("【V5 写入闸】改动方案库需 confirm=true（预演：未写库）。\n\n")
		fmt.Fprintf(&b, "**目标方案**: 《%s》（%d 节）\n", prop.Title, func() int {
			secs, err := st.Outline(prop.ID)
			if err != nil {
				return 0
			}
			return len(secs)
		}())
		if strings.TrimSpace(p.Title) != "" {
			fmt.Fprintf(&b, "- 标题 →「%s」\n", strings.TrimSpace(p.Title))
		}
		for k, v := range map[string]string{"project_type": p.ProjectType, "year": string(p.Year), "summary": p.Summary, "workspace": p.Workspace} {
			if strings.TrimSpace(v) != "" {
				fmt.Fprintf(&b, "- %s →「%s」\n", k, truncRunes(strings.TrimSpace(v), 60))
			}
		}
		if p.SectionID > 0 {
			sec, err := sectionOf(st, prop, p.SectionID)
			if err != nil {
				return "", err
			}
			fmt.Fprintf(&b, "- 小节 %d「%s」", p.SectionID, sec.Title)
			if p.SectionTitle != nil && strings.TrimSpace(*p.SectionTitle) != "" {
				fmt.Fprintf(&b, " 标题 →「%s」", strings.TrimSpace(*p.SectionTitle))
			}
			if p.Body != nil {
				fmt.Fprintf(&b, " 正文整节替换（%s）", fmtChars(len([]rune(*p.Body))))
			}
			b.WriteString("\n")
		}
		b.WriteString("\n把上面的改动面给用户核对；用户同意后带 confirm=true 重发。")
		return b.String(), nil
	}
	st := t.store
	prop, err := proposalResolve(st, p.Proposal)
	if err != nil {
		return "", err
	}
	meta := proposal.UpdateInput{
		ProjectType: optString(p.ProjectType), Year: optString(string(p.Year)),
		Summary: optString(p.Summary), Workspace: optString(p.Workspace),
	}
	hasMeta := meta.ProjectType != nil || meta.Year != nil || meta.Summary != nil || meta.Workspace != nil
	if strings.TrimSpace(p.Title) != "" && strings.TrimSpace(p.Title) != prop.Title {
		meta.Title = optString(p.Title)
		hasMeta = true
	}
	edit := proposal.SectionEdit{AssetBaseDir: t.workRoot}
	if p.SectionID > 0 {
		if p.SectionTitle != nil && strings.TrimSpace(*p.SectionTitle) != "" {
			edit.Title = p.SectionTitle
		}
		if p.Body != nil {
			edit.Body = p.Body
		}
		if edit.Title == nil && edit.Body == nil {
			return "", errors.New("给了 section_id 就要给 section_title 或 body（至少一项）")
		}
		// 归属先核（预演即拒绝，不等到确认才报）。
		if _, err := sectionOf(st, prop, p.SectionID); err != nil {
			return "", err
		}
	}
	if !hasMeta && edit.Title == nil && edit.Body == nil {
		return "", errors.New("没有要改的内容：元数据字段（title/project_type/year/summary/workspace）或 section_id + section_title/body 至少给一项")
	}

	var b strings.Builder
	if edit.Title != nil || edit.Body != nil {
		// 确认路径再核一次归属（预演与确认之间库可能已变）；old 取自目标方案。
		old, err := sectionOf(st, prop, p.SectionID)
		if err != nil {
			return "", err
		}
		affected, err := st.UpdateSection(p.SectionID, edit)
		if err != nil {
			return "", err
		}
		cur := affected[0]
		b.WriteString("✅ 已修正方案库小节\n\n")
		fmt.Fprintf(&b, "**方案**: %s\n**小节**: %d 级", prop.Title, cur.Level)
		if edit.Title != nil {
			fmt.Fprintf(&b, "，「%s」→「%s」", old.Title, cur.Title)
		} else {
			fmt.Fprintf(&b, "「%s」", cur.Title)
		}
		if edit.Body != nil {
			fmt.Fprintf(&b, "；正文已整节替换（%s）", fmtChars(len([]rune(*edit.Body))))
		}
		b.WriteString("\n")
		fmt.Fprintf(&b, "**路径**: %s\n", cur.TitlePath)
		if n := len(affected) - 1; n > 0 && edit.Title != nil {
			fmt.Fprintf(&b, "**连带**: %d 个子节的标题路径已同步\n", n)
		}
		fmt.Fprintf(&b, "**语义索引**: %s\n\n", indexStatus(st, prop.ID))
	}
	if hasMeta {
		updated, err := st.UpdateMeta(p.Proposal, meta)
		if err != nil {
			return "", err
		}
		b.WriteString("✅ 已修改方案信息\n\n")
		fmt.Fprintf(&b, "**标题**: %s", updated.Title)
		if updated.Title != prop.Title {
			fmt.Fprintf(&b, "（原名「%s」）", prop.Title)
		}
		b.WriteString("\n")
		fmt.Fprintf(&b, "**类型/年度**: %s / %s\n", orDash(updated.ProjectType), orDash(updated.Year))
		fmt.Fprintf(&b, "**落点**: 工作区 %s\n", orDash(updated.Workspace))
	}
	return b.String(), nil
}

// sectionOf 取目标方案内的小节；不属于该方案（或已不存在）即拒绝——绝不跨方案
// 改节。section_id 来自检索命中或标题树，模型可能把 B 方案的节配到 A 方案名下：
// 预演写的是「目标方案 A」，用户确认的也是 A，不校验就会改掉 B 且无备份。
func sectionOf(st *proposal.Store, prop *proposal.Proposal, sectionID int64) (proposal.Section, error) {
	if sectionID <= 0 {
		return proposal.Section{}, errors.New("要改小节请给 section_id")
	}
	secs, err := st.Outline(prop.ID)
	if err != nil {
		return proposal.Section{}, err
	}
	for _, s := range secs {
		if s.ID == sectionID {
			return s, nil
		}
	}
	return proposal.Section{}, fmt.Errorf("小节 %d 不属于方案《%s》（或已不存在）——section_id 请取自该方案自己的标题树/检索命中，别拿别的方案的节来改", sectionID, prop.Title)
}

func truncRunes(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= n {
		return string(r)
	}
	return string(r[:n]) + "…"
}

// ── proposal_delete：删除方案 ────────────────────────────────────────

// DeleteTool proposal_delete。
type DeleteTool struct {
	store *proposal.Store
}

// NewDeleteTool 构造。
func NewDeleteTool(store *proposal.Store) *DeleteTool { return &DeleteTool{store: store} }

func (t *DeleteTool) Name() string { return "proposal_delete" }
func (t *DeleteTool) Description() string {
	return "从方案库删除一份方案（标题节点、语义索引、全文索引一并清除，不可恢复；原文件不受影响，需要时可重新录入）。只在用户明确要求删除时调用，并在调用前复述要删的是哪一份。V5 写入闸：先复述目标，用户确认后带 confirm=true 执行。"
}
func (t *DeleteTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "proposal":{"type":"string","description":"要删除的方案（标题）"},
  "reason":{"type":"string","description":"删除理由（进确认摘要）"},
  "confirm":{"type":"boolean","description":"V5 写入闸：用户确认后带 confirm=true 正式删除；不带时本工具拒绝执行"}
},
"required":["proposal"]}`)
}

func (t *DeleteTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Proposal string `json:"proposal"`
		Reason   string `json:"reason"`
		Confirm  bool   `json:"confirm"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	st := t.store
	prop, err := proposalResolve(st, p.Proposal)
	if err != nil {
		return "", err
	}
	if !p.Confirm {
		secs, secsErr := st.Outline(prop.ID)
		if secsErr != nil {
			return "", secsErr
		}
		_, chunks := st.PendingCount(prop.ID)
		return fmt.Sprintf("【V5 写入闸】删除方案库需 confirm=true（预演：未写库）。\n\n**将删除**: 《%s》（%d 个标题节点、%d 个语义块，全文索引一并清除，**不可恢复**）%s\n\n向用户复述这份方案并得到明确同意后，带 confirm=true 重发。",
			prop.Title, len(secs), chunks, func() string {
				if strings.TrimSpace(p.Reason) != "" {
					return "；理由：" + strings.TrimSpace(p.Reason)
				}
				return ""
			}()), nil
	}
	secs, err := st.Outline(prop.ID)
	if err != nil {
		return "", err
	}
	_, chunks := st.PendingCount(prop.ID)
	if err := st.Delete(prop.Name); err != nil {
		return "", err
	}
	rest := 0
	if list, err := st.List(); err == nil {
		rest = len(list)
	}
	return fmt.Sprintf("🗑 已从方案库删除《%s》：%d 个标题节点、%d 个语义块一并清除。方案库现有 %d 份。原文件未动，需要时可重新录入。\n",
		prop.Title, len(secs), chunks, rest), nil
}

// ── proposal_export：导回 Markdown ──────────────────────────────────

// ExportTool proposal_export（文件发放，可恢复，不闸）。
type ExportTool struct {
	store    *proposal.Store
	workRoot string
}

// NewExportTool 构造。
func NewExportTool(store *proposal.Store, workRoot string) *ExportTool {
	return &ExportTool{store: store, workRoot: workRoot}
}

func (t *ExportTool) Name() string { return "proposal_export" }
func (t *ExportTool) Description() string {
	return "把方案库里的一份方案导回 Markdown 文件：按标题层级写成 # ~ ####，正文原样；正文里的托管图片落成文件，存到输出文件同名的 -assets 目录并改为相对引用。output 为 .md 文件路径（建议一律给绝对路径；相对路径须带 workspace 锚，推不出即拒绝——旁车启动根不是会话工作区）。"
}
func (t *ExportTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "proposal":{"type":"string","description":"要导出的方案（标题）"},
  "output":{"type":"string","description":"导出的 Markdown 文件路径（.md，建议绝对路径）。相对路径按会话工作区解析（锚=workspace），推不出即拒绝——不再静默落旁车启动根（2026-12-26 审计 B5）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——output 写相对路径时用它作锚"}
},
"required":["proposal","output"]}`)
}

func (t *ExportTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Proposal string `json:"proposal"`
		Output   string `json:"output"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	if strings.TrimSpace(p.Output) == "" {
		return "", errors.New("output（导出的 .md 文件路径）为必填项")
	}
	// 新文件落点（2026-12-26 审计 B5，与 officetools writeNew 同口径）：相对
	// output 推不出会话工作区即拒——不再静默落启动根。
	out, err := wspath.ResolveNewFile(t.workRoot, args, p.Output, "output")
	if err != nil {
		return "", err
	}
	if err := sessionFence("写入导出文件", out); err != nil {
		return "", err
	}
	switch strings.ToLower(filepath.Ext(out)) {
	case ".md", ".markdown", ".txt":
	default:
		return "", fmt.Errorf("output 只收 .md/.markdown/.txt，收到 %s", filepath.Ext(out))
	}
	res, err := t.store.Export(p.Proposal, out)
	if err != nil {
		return "", err
	}
	detail := fmt.Sprintf("已导出《%s》到 %s：%d 个标题节点、%s", res.Title, res.Path, res.Sections, fmtChars(res.Chars))
	if res.Images > 0 {
		detail += fmt.Sprintf("；图片 %d 张存到 %s", res.Images, res.AssetsDir)
	}
	if res.Missing > 0 {
		detail += fmt.Sprintf("；%d 处图片引用的托管文件缺失（保留了原引用）", res.Missing)
	}
	return detail, nil
}
