package proposaltools

// search.go — proposal_search + proposal_read 移植（V4 builtin/proposal_tools.go
// 同名段）：全文+语义混合检索（语义依赖=模型中心 embed/rerank 绑定，未绑定时纯关键词路，回执 Mode 如实）与
// 按需读取。只读，不闸。

import (
	"context"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"

	"gaea-sidecar/internal/proposal"
)

// ── proposal_search：全文 + 语义 → 精排 ─────────────────────────────

// proposal_search 的 limit 生效规则，与 internal/proposal 的
// SearchInput.normalize 同口径（<=0→缺省 10，>30→上限 30；那头的 10/30 是
// 未导出字面量）。这里只按同一规则算提示，生效值仍由库侧 normalize 决定；
// 对账由库侧 search_test 与本包回执测（limit=40 实测命中 30 条）两头守着。
const (
	proposalSearchDefaultLimit = 10
	proposalSearchMaxLimit     = 30
)

// searchLimitClampNote limit 越界的钳制提示（无钳制返回空串）。givenLimit
// 区分「没给→走库侧缺省、不算钳制、不提示」与「给了越界值→提示」。给了
// 0/负数同样回落缺省，如实写「（缺省）」（2026-12-27 回执明示批：此前
// limit=31 静默按 30 出）。
func searchLimitClampNote(givenLimit bool, limit int) string {
	if !givenLimit {
		return ""
	}
	if limit > proposalSearchMaxLimit {
		return fmt.Sprintf("⚠ 参数已钳制：limit %d→%d", limit, proposalSearchMaxLimit)
	}
	if limit <= 0 {
		return fmt.Sprintf("⚠ 参数已钳制：limit %d→%d（缺省）", limit, proposalSearchDefaultLimit)
	}
	return ""
}

// SearchTool proposal_search。
type SearchTool struct {
	store *proposal.Store
}

// NewSearchTool 构造。
func NewSearchTool(store *proposal.Store) *SearchTool { return &SearchTool{store: store} }

func (t *SearchTool) Name() string { return "proposal_search" }
func (t *SearchTool) Description() string {
	return "检索方案库。query 可以是关键词（多个词用空格分隔，都需出现），也可以是自然语言问法——全文路管精确词（规范号、术语），语义路（本地 embedding，模型中心 embed/rerank 绑定后自动启用；未绑定时只按全文路检索，命中口径如实回执）。scope=title 只在 1~4 级标题里找（参照历史方案的章节骨架）。可按 level/project_type/year/proposal 过滤。不填 query：给 proposal 就返回该方案的标题树，否则返回方案清单。命中给出小节 id、标题路径、命中位置摘要和子节清单，用 proposal_read 读取。"
}
func (t *SearchTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "query":{"type":"string","description":"关键词或自然语言问法（可选）"},
  "scope":{"type":"string","enum":["title"],"description":"title=只在标题树里找（章节骨架参照）"},
  "level":{"type":"integer","description":"标题层级过滤 1~4（可选）"},
  "project_type":{"type":"string","description":"项目类型过滤（可选）"},
  "year":{"type":"string","description":"年度过滤（可选）"},
  "proposal":{"type":"string","description":"限定在某份方案内（标题；可选）"},
  "limit":{"type":"integer","description":"返回条数（默认 10，上限 30）"}
}
}`)
}

func (t *SearchTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Query       string  `json:"query"`
		Scope       string  `json:"scope"`
		Level       int     `json:"level"`
		ProjectType string  `json:"project_type"`
		Year        metaStr `json:"year"`
		Proposal    string  `json:"proposal"`
		Limit       int     `json:"limit"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	// 给定标记：没给 limit 走库侧缺省不算钳制（int 零值区分不了，指针重读；
	// 显式 null 同缺席）。
	var given struct {
		Limit *int `json:"limit"`
	}
	_ = json.Unmarshal(args, &given)
	clampNote := searchLimitClampNote(given.Limit != nil, p.Limit)
	st := t.store
	if strings.TrimSpace(p.Query) == "" {
		text := ""
		var err error
		if name := strings.TrimSpace(p.Proposal); name != "" {
			text, err = outlineText(st, name, p.Level)
		} else {
			text, err = overview(st)
		}
		if err != nil {
			return "", err
		}
		return text, nil
	}
	in := proposal.SearchInput{
		Query: p.Query, Level: p.Level, TopN: p.Limit,
		ProjectType: strings.TrimSpace(p.ProjectType), Year: strings.TrimSpace(string(p.Year)),
		Proposal: strings.TrimSpace(p.Proposal),
	}
	switch strings.ToLower(strings.TrimSpace(p.Scope)) {
	case "", "all", "body":
	case "title":
		in.Scope = proposal.ScopeTitle
	default:
		return "", fmt.Errorf("scope 只能是 title（只在标题树里找）或不填，收到 %q", p.Scope)
	}
	res, err := st.HybridSearch(context.Background(), in, proposalSemantic())
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	// 钳制提示拼在回执最前（先报钳制再看结果；命中与未命中两条路都报——
	// 钳制在库侧 normalize 已发生，与命中多少无关）。
	if clampNote != "" {
		clampNote += "\n\n"
	}
	if len(res.Hits) == 0 {
		return clampNote + "方案库未命中。换词（两字以上的专业词最稳）、换说法，或用 scope=title 按章节标题找；不填 query 可看方案清单与标题树。", nil
	}
	return clampNote + hitsText(res), nil
}

// overview 方案库清单（V4 proposalOverview 移植；「先 format_convert 转成
// Markdown」改 V5 口径）。
func overview(st *proposal.Store) (string, error) {
	list, err := st.List()
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	if len(list) == 0 {
		return "方案库为空。把历史方案录进来：先用 format_convert 把原件转成 Markdown 文本，再用 proposal_save 按标题层级录入。", nil
	}
	var b strings.Builder
	fmt.Fprintf(&b, "## 方案库概览（%d 份）\n\n", len(list))
	b.WriteString("| 标题 | 类型 | 年度 | 状态 | 标题节点 | 字数 | 语义索引 | 目录 | 来源 |\n|---|---|---|---|---|---|---|---|---|\n")
	for _, it := range list {
		idx := "—"
		if it.IndexTotal > 0 {
			idx = fmt.Sprintf("%d/%d", it.IndexDone, it.IndexTotal)
		}
		fmt.Fprintf(&b, "| %s | %s | %s | %s | %d | %s | %s | %s | %s |\n",
			cell(it.Title), cell(orDash(it.ProjectType)), cell(orDash(it.Year)), it.Status,
			it.Sections, fmtChars(it.Chars), idx, cell(dirName(it.Workspace)), cell(orDash(it.Source)))
	}
	b.WriteString("\n目录=来源工作区的末级目录名（只是归档信息，不参与分组与检索）。用 query 检索；给 proposal（标题）看它的标题树。")
	return b.String(), nil
}

// dirName 工作区路径的末级目录名（清单里只放这一段）。
func dirName(ws string) string {
	ws = strings.TrimSpace(strings.TrimRight(strings.ReplaceAll(ws, "/", "\\"), "\\"))
	if ws == "" {
		return "—"
	}
	return filepath.Base(ws)
}

// outlineText 某方案的标题树（level 1~4 时只列该级）。
func outlineText(st *proposal.Store, name string, level int) (string, error) {
	p, err := st.Resolve(name)
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	if p == nil {
		return fmt.Sprintf("方案库里没有《%s》。不填 proposal 可看方案清单。", name), nil
	}
	secs, err := st.Outline(p.ID)
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	if level >= 1 && level <= proposal.MaxLevels {
		kept := secs[:0:0]
		for _, s := range secs {
			if s.Level == level {
				kept = append(kept, s)
			}
		}
		secs = kept
	}
	var b strings.Builder
	fmt.Fprintf(&b, "## 《%s》标题树（共 %d 节%s）\n\n", p.Title, len(secs), ingestingTag(p.Status))
	for i, s := range secs {
		if i >= outlineCap {
			fmt.Fprintf(&b, "…（共 %d 节，仅列前 %d 个；用 level 过滤，或 proposal_read 看某节的子节）\n", len(secs), outlineCap)
			break
		}
		fmt.Fprintf(&b, "%s[%d] %s（%s）\n", strings.Repeat("  ", s.Level-1), s.ID, s.Title, fmtChars(s.Chars))
	}
	b.WriteString("\n方括号里是 section_id；proposal_read section_id=… 读该节（scope=subtree 连子节，query 只取相关段落）。")
	return b.String(), nil
}

func hitsText(res *proposal.SearchResult) string {
	var b strings.Builder
	fmt.Fprintf(&b, "## 方案库命中 %d 条（%s）\n\n", len(res.Hits), res.Mode)
	if res.Note != "" {
		fmt.Fprintf(&b, "%s\n\n", res.Note)
	}
	for i, h := range res.Hits {
		fmt.Fprintf(&b, "### %d. %s\n\n", i+1, h.Title)
		fmt.Fprintf(&b, "- **方案**: %s（%s / %s）%s\n", h.ProposalTitle, orDash(h.ProjectType), orDash(h.Year), ingestingTag(h.Status))
		fmt.Fprintf(&b, "- **层级**: L%d　**路径**: %s　**本节**: %s\n", h.Level, h.TitlePath, fmtChars(h.Chars))
		if len(h.Matched) > 0 || h.SemanticScore > 0 || h.RerankScore != 0 {
			fmt.Fprintf(&b, "- **命中**: ")
			if len(h.Matched) > 0 {
				fmt.Fprintf(&b, "全文词 %s", strings.Join(h.Matched, "、"))
			}
			if h.SemanticScore > 0 {
				fmt.Fprintf(&b, "　语义相似度 %.2f", h.SemanticScore)
			}
			if h.RerankScore != 0 {
				fmt.Fprintf(&b, "　精排分 %.2f", h.RerankScore)
			}
			b.WriteString("\n")
		}
		fmt.Fprintf(&b, "%s\n\n", quoteLines(h.Snippet))
		if len(h.Children) > 0 {
			b.WriteString("- **子节**（可下钻）: ")
			for j, c := range h.Children {
				if j >= 12 {
					fmt.Fprintf(&b, "…共 %d 个", h.ChildCount)
					break
				}
				if j > 0 {
					b.WriteString("；")
				}
				fmt.Fprintf(&b, "[%d] %s（%s）", c.ID, c.Title, fmtChars(c.Chars))
			}
			b.WriteString("\n")
		}
		fmt.Fprintf(&b, "\n（proposal_read section_id=%d 读整节；加 query 只取相关段落）\n\n---\n\n", h.SectionID)
	}
	return b.String()
}

// ── proposal_read：按需读取 ─────────────────────────────────────────

// ReadTool proposal_read。
type ReadTool struct {
	store *proposal.Store
}

// NewReadTool 构造。
func NewReadTool(store *proposal.Store) *ReadTool { return &ReadTool{store: store} }

func (t *ReadTool) Name() string { return "proposal_read" }
func (t *ReadTool) Description() string {
	return "读取方案库某小节：默认返回整节正文（过长自动分页，回执给出续读 offset）；query 只取含这些词的段落；scope=subtree 连同全部子节整读。section_id 来自 proposal_search 命中或标题树（方括号里的数字）。引用其中的内容时注明方案名与标题路径——别的项目里的工程量、人员、设备等专属数据不得照搬。"
}
func (t *ReadTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "section_id":{"type":"integer","description":"小节 id（proposal_search 命中或标题树方括号里的数字）"},
  "scope":{"type":"string","enum":["subtree"],"description":"subtree=连同全部子节整读（默认只读本节）"},
  "query":{"type":"string","description":"只取含这些词的段落（可选）"},
  "offset":{"type":"integer","description":"分页起点（字，默认 0）"},
  "limit":{"type":"integer","description":"本次最多返回的字数（默认 12000，上限 30000）"}
},
"required":["section_id"]}`)
}

func (t *ReadTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		SectionID int64  `json:"section_id"`
		Scope     string `json:"scope"`
		Query     string `json:"query"`
		Offset    int    `json:"offset"`
		Limit     int    `json:"limit"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	if p.SectionID <= 0 {
		return "", fmt.Errorf("section_id 为必填项（proposal_search 命中里的小节 id，或标题树方括号里的数字）")
	}
	opt := proposal.ReadOpt{Offset: p.Offset, Limit: p.Limit, Query: p.Query}
	switch strings.ToLower(strings.TrimSpace(p.Scope)) {
	case "", "self":
	case "subtree":
		opt.Scope = "subtree"
	default:
		return "", fmt.Errorf("scope 只能是 subtree（连子节整读）或不填，收到 %q", p.Scope)
	}
	r, err := t.store.Read(p.SectionID, opt)
	if err != nil {
		return "", err
	}
	return readText(r, opt), nil
}

func readText(r *proposal.ReadResult, opt proposal.ReadOpt) string {
	sec := r.Section
	var b strings.Builder
	if len(r.Passages) > 0 {
		fmt.Fprintf(&b, "## %s（按「%s」取到 %d 处）\n\n", sec.Title, strings.TrimSpace(opt.Query), len(r.Passages))
	} else {
		fmt.Fprintf(&b, "## %s\n\n", sec.Title)
	}
	fmt.Fprintf(&b, "**方案**: %s%s　**路径**: %s\n", r.Proposal.Title, ingestingTag(r.Proposal.Status), sec.TitlePath)
	if len(r.Parts) > 1 {
		fmt.Fprintf(&b, "**范围**: 本节 %s，连子节 %d 个共 %s\n", fmtChars(sec.Chars), len(r.Parts)-1, fmtChars(r.Total))
	} else {
		fmt.Fprintf(&b, "**本节**: %s\n", fmtChars(r.Total))
	}
	if len(r.Children) > 0 {
		b.WriteString("**子节**: ")
		for j, c := range r.Children {
			if j >= 20 {
				fmt.Fprintf(&b, "…共 %d 个", len(r.Children))
				break
			}
			if j > 0 {
				b.WriteString("；")
			}
			fmt.Fprintf(&b, "[%d] %s（%s）", c.ID, c.Title, fmtChars(c.Chars))
		}
		b.WriteString("\n")
	}
	b.WriteString("\n")

	if len(r.Passages) > 0 {
		for i, ps := range r.Passages {
			fmt.Fprintf(&b, "**段落 %d**", i+1)
			if ps.SectionID != sec.ID {
				fmt.Fprintf(&b, "（出自子节 %s）", ps.Title)
			}
			fmt.Fprintf(&b, "（第 %d 字起）\n%s\n\n", ps.Start+1, quoteLines(ps.Text))
		}
		b.WriteString("---\n只返回了含检索词的段落；本节")
		if len(r.Parts) > 1 {
			b.WriteString("（连子节）")
		}
		b.WriteString("其余内容未返回，去掉 query 可顺序分页读全文。")
		return b.String()
	}
	if strings.TrimSpace(r.Text) == "" {
		b.WriteString("（本节标题下没有正文")
		if len(r.Children) > 0 {
			fmt.Fprintf(&b, "，内容在 %d 个子节里，见上方子节清单", len(r.Children))
		}
		if opt.Offset > 0 && r.Total > 0 {
			fmt.Fprintf(&b, "；offset=%d 已到节尾（共 %s）", opt.Offset, fmtChars(r.Total))
		}
		b.WriteString("）\n")
	}
	if r.Text != "" {
		b.WriteString(r.Text + "\n\n")
	}
	b.WriteString("---\n")
	fmt.Fprintf(&b, "共 %s，本次返回第 %d~%d 字。", fmtChars(r.Total), r.Offset+1, r.Offset+len([]rune(r.Text)))
	if r.HasMore {
		fmt.Fprintf(&b, "未完，继续读：offset=%d；只看某方面内容可加 query。", r.Offset+len([]rune(r.Text)))
	} else if r.Total > proposal.DefaultReadLimit {
		b.WriteString("（已到节尾）")
	}
	return b.String()
}
