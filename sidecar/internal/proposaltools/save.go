package proposaltools

// save.go — proposal_save 移植（V4 builtin/proposal_tools.go 同名段）：
// 录入（标题 1~4 级，模型定层级）。V5 confirm 闸=强制演练组：工具自带原生
// dry_run 分支，未带 confirm:true 时一律按演练执行并在回执尾部给 V5 指引。

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	fileenc "gaea-sidecar/internal/fileutil/encoding"
	"gaea-sidecar/internal/proposal"
	"gaea-sidecar/internal/wspath"
)

// SaveTool proposal_save。
type SaveTool struct {
	store    *proposal.Store
	workRoot string
}

// NewSaveTool 构造：store 注入（main 以 OpenWithAssets 打开），workRoot=路径解析根。
func NewSaveTool(store *proposal.Store, workRoot string) *SaveTool {
	return &SaveTool{store: store, workRoot: workRoot}
}

func (t *SaveTool) Name() string { return "proposal_save" }
func (t *SaveTool) Description() string {
	return "把方案录入方案库（标题 1~4 级，由你划分层级）。两种给法：①按源文件切正文（推荐，几百页的方案用这个）：先用 format_convert 把原文件转成 Markdown（docx 直转 md 并带 preserve_images=true 保图；PDF 源先 to=docx 转 Word、交用户修正结构并确认后再转 md，细则见 proposal-longform 技能），你只列出认定的标题与层级 outline=[{level,title,line?,display_title?}]，正文由工具从源文件逐字切出，不必重打；正文引用的本地图片会复制为方案托管资产并改写稳定引用。源文件标题有 OCR 错字时：title 照源文件的写法定位，display_title 写修正后的（入库用显示名；给了 display_title，title 差一两个字也能对上）。源文件没有井号标题（扫描件转出的正文很常见）：先用 action=detect_headings（配合 source_file）按「第X章 / 1.1 / 一、/（一）」编号形态列出标题样行与建议层级；再给 outline_file 就把结果写成 outline 草稿文件，改完直接用 outline_file 录入，几百个标题不必抄进参数。长文档分批：每批 100~200 个标题，之后各批 mode=append 续录（title 不变），最后一批 finalize=true。②直给正文 sections=[{level,title,body}]，适合短文档或你自己写的内容。outline/sections 须按文档顺序、父级在前、逐级展开（不能跳级，第一项 1 级）；title 写标题原文（可带编号），拿不准时给 line。已有同名方案时整册覆盖须 overwrite=true。分批录入中断后用 action=status（配合 title）查已录到第几行、下一批从哪里接；dry_run=true 先演练一批（校验与定位照做、不写库）。回执的「方案库」一行是全库份数（含录入中、含本方案），与「本批」的录入进度是两回事。仅用户明确要求沉淀方案时调用。"
}
func (t *SaveTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "title":{"type":"string","description":"方案标题（同一份方案续录时保持不变）"},
  "project_type":{"type":"string","description":"项目类型（如 技术标/修复方案/调查报告）"},
  "year":{"type":"string","description":"年度（如 2026）"},
  "summary":{"type":"string","description":"一段话摘要"},
  "mode":{"type":"string","enum":["replace","append"],"description":"replace=新建或整册覆盖（默认）；append=续录同一份方案"},
  "overwrite":{"type":"boolean","description":"方案库已有同名方案时，整册覆盖须显式 true"},
  "source_file":{"type":"string","description":"已转成 Markdown 的源文件路径（.md/.txt）；按 outline 录入、认标题时必填。建议一律给绝对路径；相对路径有锚（workspace，或 outline_file 是工作区内的绝对路径）按会话工作区解析，没有锚退回旁车启动根找"},
  "outline_file":{"type":"string","description":"outline 的文件形态（JSON 数组，元素同 outline 条目）：录入时从这里读，几百个标题不必抄进参数；action=detect_headings 时反过来——把认出的标题草稿写到这个路径。建议一律给绝对路径；写草稿时相对路径推不出会话工作区即拒（不再静默落旁车启动根，2026-12-26 审计）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——source_file / outline_file 写相对路径时用它作锚"},
  "outline":{"type":"array","description":"你认定的标题与层级，按文档顺序（不必带正文；与 outline_file 二选一）","items":{"type":"object","properties":{
    "level":{"type":"integer","description":"标题层级 1~4"},
    "title":{"type":"string","description":"定位用：源文件里标题的写法（照原文，OCR 错字也照写）"},
    "line":{"type":"integer","description":"该标题在源文件中的行号（可选，拿不准定位时给）"},
    "display_title":{"type":"string","description":"入库显示名（可选）：源文件标题有错字时写修正后的；给了它，title 差一两个字也能对上，源文件行自带的编号会补回去"}
  },"required":["level","title"]}},
  "sections":{"type":"array","description":"直给正文（与 outline 二选一）","items":{"type":"object","properties":{
    "level":{"type":"integer","description":"标题层级 1~4"},
    "title":{"type":"string","description":"标题"},
    "body":{"type":"string","description":"该节正文（Markdown）"}
  },"required":["level","title","body"]}},
  "finalize":{"type":"boolean","description":"源文件形态：本批是最后一批，末节正文截至文件尾"},
  "action":{"type":"string","enum":["status","detect_headings"],"description":"都不写库：status=查录入进度（配合 title：已录到源文件第几行、下一批从哪里接）；detect_headings=认标题（配合 source_file：源文件没有井号标题时，按编号形态列出标题样行与建议层级；再给 outline_file 就把草稿写成文件）"},
  "dry_run":{"type":"boolean","description":"演练：整批校验、标题定位、切正文照做，但不写库"},
  "confirm":{"type":"boolean","description":"V5 写入闸：演练通过、用户确认后带 confirm=true 正式录入（未带时本工具一律按演练执行）"}
}}`)
}

func (t *SaveTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Title       string       `json:"title"`
		ProjectType string       `json:"project_type"`
		Year        metaStr      `json:"year"`
		Summary     string       `json:"summary"`
		Mode        string       `json:"mode"`
		Overwrite   bool         `json:"overwrite"`
		SourceFile  string       `json:"source_file"`
		OutlineFile string       `json:"outline_file"`
		Outline     []outlineArg `json:"outline"`
		Sections    []struct {
			Level int    `json:"level"`
			Title string `json:"title"`
			Body  string `json:"body"`
		} `json:"sections"`
		Finalize bool   `json:"finalize"`
		Action   string `json:"action"`
		DryRun   bool   `json:"dry_run"`
		Confirm  bool   `json:"confirm"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %w", err)
	}
	// 只读的进度查询走同一个工具（不另设工具占提示词位）：分批续录被打断后，模型据此
	// 知道「已录到第几行、下一批从哪个标题接」，不必靶回执末尾的行号人工推算。
	switch action := strings.ToLower(strings.TrimSpace(p.Action)); action {
	case "":
	case "status":
		if p.DryRun || p.Confirm || p.Mode != "" || len(p.Outline) > 0 || len(p.Sections) > 0 {
			return "", errors.New("action=status 只查进度，不能同时带录入内容（outline/sections/mode/dry_run）")
		}
		return t.ingestStatus(strings.TrimSpace(p.Title))
	case "detect_headings":
		// 认标题（V4 AI 反馈 #12 机械保留）：扫描件转出的正文没有井号标题时，按编号
		// 形态找标题行。只读源文件、不写库；带了 outline_file 才落一份 outline 草稿
		//（非交付件，文件操作可恢复，不闸）。
		if p.DryRun || p.Confirm || p.Mode != "" || strings.TrimSpace(p.Title) != "" || len(p.Outline) > 0 || len(p.Sections) > 0 {
			return "", errors.New("action=detect_headings 只认标题，不能同时带录入内容（title/outline/sections/mode/dry_run）")
		}
		text, err := t.detectHeadings(args, p.SourceFile, p.OutlineFile)
		if err != nil {
			return "", err
		}
		return text, nil
	default:
		return "", fmt.Errorf("action 只支持 status（查录入进度）与 detect_headings（认标题），都不写库；收到 %q", p.Action)
	}
	mode := strings.ToLower(strings.TrimSpace(p.Mode))
	switch mode {
	case "", "replace":
	case "append":
	default:
		return "", fmt.Errorf("mode 只能是 replace（默认，新建或整册覆盖）或 append（续录同一份方案），收到 %q", p.Mode)
	}
	in := proposal.SaveInput{
		Meta: proposal.Proposal{
			Title: p.Title, ProjectType: strings.TrimSpace(p.ProjectType),
			Year: strings.TrimSpace(string(p.Year)), Summary: strings.TrimSpace(p.Summary),
		},
		Overwrite: p.Overwrite, Append: mode == "append", Finalize: p.Finalize,
		SourceFile:   strings.TrimSpace(p.SourceFile),
		AssetBaseDir: t.workRoot,
	}
	if p.OutlineFile != "" && len(p.Outline) > 0 {
		return "", errors.New("outline 与 outline_file 只能给一个")
	}
	if p.OutlineFile != "" {
		loaded, err := outlineFromFile(t.workRoot, args, p.OutlineFile)
		if err != nil {
			return "", err
		}
		p.Outline = loaded
	}
	for _, e := range p.Outline {
		in.Outline = append(in.Outline, proposal.OutlineEntry{Level: e.Level, Title: e.Title, Line: e.Line, DisplayTitle: e.DisplayTitle})
	}
	for _, s := range p.Sections {
		in.Sections = append(in.Sections, proposal.Section{Level: s.Level, Title: s.Title, Body: s.Body})
	}
	if len(in.Outline) > 0 || (in.Append && in.Finalize && in.SourceFile != "") {
		abs, lines, err := t.sourceLines(args, in.SourceFile)
		if err != nil {
			return "", err
		}
		// 留痕用解析后的绝对路径：之后 action=status 重读它时不再依赖本次调用的锚
		in.SourceFile = abs
		in.Lines = lines
		in.AssetBaseDir = filepath.Dir(abs)
		if in.Meta.Source == "" {
			in.Meta.Source = filepath.Base(abs)
		}
		if in.Meta.Workspace == "" {
			in.Meta.Workspace = filepath.Dir(abs)
		}
	}
	// V5 confirm 闸（强制演练组）：正式录入必须 confirm=true；否则一律降为演练，
	// 回执尾部给 V5 指引。dry_run=true 显式演练不在此列（同为演练口径）。
	// P2 修复（M4.3 南岸实测）：p.DryRun 必须传入 SaveInput——此前只在闸分支
	// 置 true，显式 dry_run=true（未 confirm）时 gated=false 且 in.DryRun 零值
	// → 演练变真写库。闸语义不变：未 confirm 一律演练。
	in.DryRun = p.DryRun
	gated := !p.Confirm
	if gated {
		in.DryRun = true
	}
	res, err := t.store.Save(in)
	if err != nil {
		return "", err
	}
	out := saveReceipt(t.store, in, res)
	if gated {
		out += "\n【V5 写入闸】本次按**演练**执行（正式录入需 confirm）。把演练回执交用户核对，用户同意后**去掉 dry_run、带 confirm:true 重发同一批参数**正式录入。\n"
	}
	return out, nil
}

// outlineArg outline 条目的参数形态：内联 outline 与 outline_file 文件同构。
type outlineArg struct {
	Level        int    `json:"level"`
	Title        string `json:"title"`
	Line         int    `json:"line"`
	DisplayTitle string `json:"display_title"`
}

// outlineFromFile 读 outline_file：标准形态是 JSON 数组（元素同 outline 条目，
// 草稿每行一条，便于逐行编辑）；每行一个对象的写法也认。
func outlineFromFile(workRoot string, args json.RawMessage, path string) ([]outlineArg, error) {
	abs := resolveSaveRead(workRoot, args, path, "outline_file", "source_file")
	if err := sessionFence("当 outline 文件", abs); err != nil {
		return nil, err
	}
	raw, err := os.ReadFile(abs)
	if err != nil {
		return nil, fmt.Errorf("读不到 outline_file %s: %w", path, err)
	}
	var entries []outlineArg
	if err := json.Unmarshal(raw, &entries); err != nil {
		entries = nil
		for n, line := range strings.Split(string(raw), "\n") {
			if strings.TrimSpace(line) == "" {
				continue
			}
			var one outlineArg
			if jerr := json.Unmarshal([]byte(line), &one); jerr != nil {
				return nil, fmt.Errorf("outline_file %s 第 %d 行不是 outline 条目（元素形如 {level,title,line,display_title}）：%v", path, n+1, jerr)
			}
			entries = append(entries, one)
		}
	}
	if len(entries) == 0 {
		return nil, fmt.Errorf("outline_file %s 是空的", path)
	}
	return entries, nil
}

// resolveSaveRead proposal_save 读路径（source_file / outline_file 读）的解析（2026-12-26
// 审计，与图件链同口径）：绝对直通；相对路径有锚（显式 workspace，或 keys 里推得出工作区
// 的绝对路径）按锚；没有锚退回旁车启动根——读允许回落，找不到时错误里带着解析后的路径。
// args 为 nil（action=status 重读库里留痕的路径）时只走启动根。
func resolveSaveRead(workRoot string, args json.RawMessage, raw string, keys ...string) string {
	q := strings.TrimSpace(raw)
	fromSlash := filepath.FromSlash(q)
	if filepath.IsAbs(fromSlash) {
		return filepath.Clean(fromSlash)
	}
	if args != nil {
		if ws, _ := wspath.CallAnchor(args, keys...); ws != "" {
			return filepath.Join(ws, fromSlash)
		}
	}
	return resolveIn(workRoot, q)
}

// detectHeadings 认标题（proposal_save action=detect_headings）：按编号形态
// 列出标题样行与建议层级。给了 outlineFile 就把拿得准的那些写成 outline 草稿
// （每行一条 JSON），拿不准的只在回执里列出来。
func (t *SaveTool) detectHeadings(args json.RawMessage, sourceFile, outlineFile string) (string, error) {
	_, lines, err := t.sourceLines(args, sourceFile)
	if err != nil {
		return "", err
	}
	cands := proposal.DetectHeadings(lines)
	var b strings.Builder
	fmt.Fprintf(&b, "## 认标题：%s（共 %d 行）\n\n", strings.TrimSpace(sourceFile), len(lines))
	if len(cands) == 0 {
		b.WriteString("没认出编号形态的标题样行。只认井号标题与「第X章 / 第X节 / 1.1 / 一、/（一）/ 1.」；目录行、代码块、表格里的正文不算。源文件用的是别的体例时请自己列 outline（可先 dry_run=true 演练）。\n")
		return b.String(), nil
	}
	var levelCount [proposal.MaxLevels + 1]int
	kindCount := map[string]int{}
	var kindOrder []string
	sure := make([]proposal.HeadingCandidate, 0, len(cands))
	unsure := make([]proposal.HeadingCandidate, 0, len(cands))
	for _, c := range cands {
		if kindCount[c.Kind] == 0 {
			kindOrder = append(kindOrder, c.Kind)
		}
		kindCount[c.Kind]++
		if c.Weak {
			unsure = append(unsure, c)
			continue
		}
		levelCount[c.Level]++
		sure = append(sure, c)
	}
	fmt.Fprintf(&b, "**认出 %d 个标题样行**（拿得准 %d、拿不准 %d）", len(cands), len(sure), len(unsure))
	if len(sure) > 0 {
		var levels []string
		for lv := 1; lv <= proposal.MaxLevels; lv++ {
			if levelCount[lv] > 0 {
				levels = append(levels, fmt.Sprintf("%d 级 %d", lv, levelCount[lv]))
			}
		}
		fmt.Fprintf(&b, "；层级建议：%s", strings.Join(levels, "、"))
	}
	var kinds []string
	for _, k := range kindOrder {
		kinds = append(kinds, fmt.Sprintf("%s %d", k, kindCount[k]))
	}
	fmt.Fprintf(&b, "；形态：%s\n", strings.Join(kinds, "、"))

	if outlineFile != "" {
		// 新文件落点（2026-12-26 审计，与 chart_gen / proposal_export 同口径）：相对路径
		// 推不出会话工作区即拒——此前 resolveIn 静默落旁车启动根，模型按会话工作区的
		// 路径再去读 outline_file 就「读不到」。锚可由 source_file 的绝对路径推出。
		out, err := wspath.ResolveNewFile(t.workRoot, args, outlineFile, "outline_file", "source_file")
		if err != nil {
			return "", err
		}
		if err := sessionFence("把 outline 草稿写进去", out); err != nil {
			return "", err
		}
		var buf strings.Builder
		buf.WriteString("[\n")
		for i, c := range sure {
			one, _ := json.Marshal(map[string]any{"level": c.Level, "title": c.Title, "line": c.Line})
			buf.Write(one)
			if i < len(sure)-1 {
				buf.WriteByte(',')
			}
			buf.WriteByte('\n')
		}
		buf.WriteString("]\n")
		if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
			return "", fmt.Errorf("建 outline 草稿目录失败: %w", err)
		}
		if err := os.WriteFile(out, []byte(buf.String()), 0o644); err != nil {
			return "", fmt.Errorf("写 outline 草稿失败: %w", err)
		}
		fmt.Fprintf(&b, "\n**草稿已写出**：%s（%d 条，每行一条 level / title / line）\n", strings.TrimSpace(outlineFile), len(sure))
		listCandidates(&b, "开头", sure[:min(5, len(sure))])
		if len(sure) > 5 {
			listCandidates(&b, "末尾", sure[max(5, len(sure)-3):])
		}
		if len(unsure) > 0 {
			fmt.Fprintf(&b, "**没写进草稿的 %d 行**（像标题但拿不准：单个数字开头、或藏在表格行里；要用就自己加进草稿）：\n", len(unsure))
			for i, c := range unsure {
				if i >= 12 {
					fmt.Fprintf(&b, "- …共 %d 行\n", len(unsure))
					break
				}
				fmt.Fprintf(&b, "- 第 %d 行「%s」（%s）\n", c.Line, c.Title, c.Kind)
			}
		}
		// 2026-12-27：上游 edit/write 已在方案预设屏蔽，草稿修改走旁车 edit_file。
		b.WriteString("\n下一步：层级是按编号形态与上下文推的，以你的认定为准。用 edit_file 改草稿（层级不对的、多认的删掉、错字加 display_title），再 proposal_save 带 source_file + outline_file 录入（先加 dry_run=true 演练，正式录入带 confirm=true）。\n")
		return b.String(), nil
	}

	b.WriteString("\n| 行 | 级 | 形态 | 标题 |\n|---|---|---|---|\n")
	for i, c := range cands {
		if i >= detectRowCap {
			fmt.Fprintf(&b, "…（共 %d 行，只列前 %d 行；给 outline_file 可把结果写成草稿文件）\n", len(cands), detectRowCap)
			break
		}
		kind := c.Kind
		if c.InTable {
			kind += "·表格行"
		} else if c.Weak {
			kind += "·拿不准"
		}
		fmt.Fprintf(&b, "| %d | %d | %s | %s |\n", c.Line, c.Level, kind, cell(c.Title))
	}
	b.WriteString("\n下一步：层级是按编号形态与上下文推的，以你的认定为准。标题多时给 outline_file 把这份清单写成草稿再改；也可以直接抄进 outline（带 line）。先加 dry_run=true 演练。\n")
	return b.String(), nil
}

// listCandidates 回执里列几条候选：「第 12 行 1 级「…」」。
func listCandidates(b *strings.Builder, label string, cs []proposal.HeadingCandidate) {
	if len(cs) == 0 {
		return
	}
	fmt.Fprintf(b, "**%s**：", label)
	for i, c := range cs {
		if i > 0 {
			b.WriteString("、")
		}
		fmt.Fprintf(b, "第 %d 行 %d 级「%s」", c.Line, c.Level, c.Title)
	}
	b.WriteString("\n")
}

// sourceLines 读源文件为行数组（行号一致才可续录）。只收 Markdown/文本——
// Word/PDF 先用 format_convert 转 Markdown，转换只做一次，分批续录时行号才
// 稳定。编码按 V4 同一套检测（UTF-8/UTF-16/GBK，fileenc 机械拷贝）。
func (t *SaveTool) sourceLines(args json.RawMessage, path string) (abs string, lines []string, err error) {
	path = strings.TrimSpace(path)
	if path == "" {
		return "", nil, errors.New("按 outline 录入需要 source_file（已转成 Markdown 的源文件路径）")
	}
	abs = resolveSaveRead(t.workRoot, args, path, "source_file", "outline_file")
	if err := sessionFence("作为方案库的来源文件", abs); err != nil {
		return "", nil, err
	}
	switch strings.ToLower(filepath.Ext(abs)) {
	case ".md", ".markdown", ".txt", "":
	default:
		return "", nil, fmt.Errorf("source_file 只收 Markdown/文本（.md/.txt/.markdown）；请先用 format_convert 把 Word/PDF 转成 .md 再录入（收到 %s）", filepath.Ext(abs))
	}
	info, err := os.Stat(abs)
	if err != nil {
		return "", nil, fmt.Errorf("读不到源文件 %s: %w", abs, err)
	}
	if info.IsDir() {
		return "", nil, fmt.Errorf("source_file 是目录，不是文件：%s", abs)
	}
	if info.Size() > sourceMaxBytes {
		return "", nil, fmt.Errorf("源文件 %s 有 %d MB，超过上限 %d MB", abs, info.Size()>>20, sourceMaxBytes>>20)
	}
	raw, err := os.ReadFile(abs)
	if err != nil {
		return "", nil, fmt.Errorf("读源文件失败: %w", err)
	}
	kind, _ := fileenc.Detect(raw)
	text := string(fileenc.Decode(raw, kind))
	text = strings.TrimPrefix(text, "\uFEFF")
	text = strings.ReplaceAll(text, "\r\n", "\n")
	text = strings.ReplaceAll(text, "\r", "\n")
	lines = strings.Split(text, "\n")
	if n := len(lines); n > 0 && lines[n-1] == "" {
		lines = lines[:n-1] // 末尾换行不算一行
	}
	return abs, lines, nil
}

// saveReceipt 录入回执：结构统计、源文件进度、语义索引进度、过长小节、
// 弱匹配点名与下一步指引（V4 proposalSaveReceipt 移植；语义索引一句按
// V5 缝取——未接语义时如实报「只按全文路」）。
func saveReceipt(st *proposal.Store, in proposal.SaveInput, res *proposal.SaveResult) string {
	title := strings.TrimSpace(in.Meta.Title)
	var b strings.Builder
	switch {
	case res.DryRun && res.Done:
		fmt.Fprintf(&b, "🔍 演练通过（未写库）：%s\n\n", title)
	case res.DryRun:
		fmt.Fprintf(&b, "🔍 演练通过（未写库；末节正文待收尾）：%s\n\n", title)
	case res.Done:
		fmt.Fprintf(&b, "✅ 已录入方案库：%s\n\n", title)
	default:
		fmt.Fprintf(&b, "✅ 已录入方案库（录入中，末节正文待收尾）：%s\n\n", title)
	}
	if in.Meta.ProjectType != "" || in.Meta.Year != "" {
		fmt.Fprintf(&b, "**类型/年度**: %s / %s\n", orDash(in.Meta.ProjectType), orDash(in.Meta.Year))
	}
	if list, err := st.List(); err == nil {
		n, ingesting := len(list), 0
		for i := range list {
			if list[i].Status == proposal.StatusIngesting {
				ingesting++
			}
		}
		fmt.Fprintf(&b, "**落点**: %s\n", landing(st, in))
		if res.DryRun && res.Created {
			fmt.Fprintf(&b, "**方案库**: 现有 %d 份（现行 %d、录入中 %d），不含本方案；正式写入后 %d 份\n", n, n-ingesting, ingesting, n+1)
		} else {
			fmt.Fprintf(&b, "**方案库**: 全库共 %d 份（现行 %d、录入中 %d），含本方案\n", n, n-ingesting, ingesting)
		}
	}
	stt := res.Stats
	if res.DryRun {
		fmt.Fprintf(&b, "**本批（演练）**: 将新增 %d 个标题节点（压到 4 级 %d 个）；写入后共 %d 个节点、%s（1 级 %d / 2 级 %d / 3 级 %d / 4 级 %d）\n",
			res.Added, res.Clamped, stt.Sections, fmtChars(stt.Chars), stt.LevelCounts[1], stt.LevelCounts[2], stt.LevelCounts[3], stt.LevelCounts[4])
	} else {
		fmt.Fprintf(&b, "**本批**: 新增 %d 个标题节点（压到 4 级 %d 个）；累计 %d 个节点、%s（1 级 %d / 2 级 %d / 3 级 %d / 4 级 %d）\n",
			res.Added, res.Clamped, stt.Sections, fmtChars(stt.Chars), stt.LevelCounts[1], stt.LevelCounts[2], stt.LevelCounts[3], stt.LevelCounts[4])
	}
	fmt.Fprintf(&b, "**字数口径**: 库内=%s 为 md 字符数（含空白与标记）；成稿去空白口径会低约 8%%，与 PDF 原件字数三者不等属正常\n", fmtChars(stt.Chars))
	if res.TotalLines > 0 {
		fmt.Fprintf(&b, "**源文件**: %s（共 %d 行，已录到第 %d 行）", in.SourceFile, res.TotalLines, res.IngestLine)
		if res.SkippedLines > 0 {
			fmt.Fprintf(&b, "；首个标题前 %d 行（封面/目录）未入库", res.SkippedLines)
		}
		b.WriteString("\n")
	}
	if res.DryRun {
		b.WriteString("**语义索引**: 演练不写库、不建索引\n")
	} else {
		fmt.Fprintf(&b, "**语义索引**: %s\n", indexStatus(st, res.ProposalID))
	}
	if res.Assets > 0 {
		fmt.Fprintf(&b, "**图片资产**: 已托管 %d 张（正文引用已改为 gaea-asset:// 稳定 ID）\n", res.Assets)
	}
	if len(res.MissingAssets) > 0 {
		fmt.Fprintf(&b, "**图片未托管**（%d 处，原引用保留；修正路径或重新转换后再录入）：\n", len(res.MissingAssets))
		for i, item := range res.MissingAssets {
			if i >= 8 {
				fmt.Fprintf(&b, "- …共 %d 处\n", len(res.MissingAssets))
				break
			}
			b.WriteString("- " + item + "\n")
		}
	}
	if long := longSections(st, res.ProposalID); long != "" {
		fmt.Fprintf(&b, "\n**过长小节**（超过 %s，建议在其内部补下级标题后重录）：\n%s\n", fmtChars(longSectionHint), long)
	}
	if len(res.WeakMatches) > 0 {
		b.WriteString("\n**标题定位待核对**（落在正文句或长行上；若是误判，用 line 指明标题行号后重发该批）：\n")
		for i, w := range res.WeakMatches {
			if i >= 12 {
				fmt.Fprintf(&b, "- …共 %d 处\n", len(res.WeakMatches))
				break
			}
			b.WriteString("- " + w + "\n")
		}
	}
	if len(res.TitleFixes) > 0 {
		b.WriteString("\n**标题修正**（title 定位到源文件行，入库用的是 display_title；请核对）：\n")
		for i, f := range res.TitleFixes {
			if i >= 12 {
				fmt.Fprintf(&b, "- …共 %d 处\n", len(res.TitleFixes))
				break
			}
			b.WriteString("- " + f + "\n")
		}
	}
	b.WriteString("\n")
	switch {
	case res.DryRun:
		b.WriteString("下一步：确认无误后正式录入这一批（带 confirm:true；正式写入前会再走一遍完整校验）。\n")
	case !res.Done:
		fmt.Fprintf(&b, "下一步：继续 mode=append 传下一批 outline（title 保持 %q）；全部传完用 mode=append + finalize=true 收尾。\n", title)
	case res.Replaced:
		b.WriteString("已整册覆盖旧内容。用 proposal_search 抽查几个关键词核对结构。\n")
	default:
		b.WriteString("用 proposal_search 抽查几个关键词核对结构；写新方案时按标题树参照骨架、按段落取材。\n")
	}
	return b.String()
}

// landing 回执里的落点：已入库的取库里记的工作区（续录时沿用原值），演练新方案
// 取本次给的；都没有就写「未注明」。工作区只是归档信息，不参与分组与检索。
func landing(st *proposal.Store, in proposal.SaveInput) string {
	ws := strings.TrimSpace(in.Meta.Workspace)
	if p, err := st.Resolve(strings.TrimSpace(in.Meta.Title)); err == nil && p != nil {
		ws = strings.TrimSpace(p.Workspace)
	}
	return "工作区 " + orDash(ws)
}

// ingestStatus 分批续录的进度（proposal_save action=status）：已录到源文件第
// 几行、末几个标题、下一批从哪里接。
func (t *SaveTool) ingestStatus(title string) (string, error) {
	if title == "" {
		return "", errors.New("action=status 需要同时给 title（方案标题）")
	}
	st := t.store
	p, err := st.Resolve(title)
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	if p == nil {
		return "", fmt.Errorf("方案库里没有《%s》。不填参数调用 proposal_search 可看方案清单", title)
	}
	secs, err := st.Outline(p.ID)
	if err != nil {
		return "", fmt.Errorf("%s: %w", proposal.ErrStoreUnreadable, err)
	}
	var b strings.Builder
	fmt.Fprintf(&b, "## 《%s》录入状态\n\n", p.Title)
	if p.Status != proposal.StatusIngesting {
		fmt.Fprintf(&b, "**状态**: 现行——已录入完成，%d 个标题节点。\n", len(secs))
		b.WriteString("要改结构请整册重录（mode=replace + overwrite=true）；只改个别标题或某一节正文用 proposal_update。\n")
		return b.String(), nil
	}
	b.WriteString("**状态**: 录入中——最后一批的末节正文还没截取，全部录完前这份方案在库里不算完整。\n")
	if p.SourceFile != "" {
		if abs, lines, err := t.sourceLines(nil, p.SourceFile); err == nil {
			fmt.Fprintf(&b, "**源文件**: %s（共 %d 行，已录到第 %d 行）\n", abs, len(lines), p.IngestLine)
		} else {
			fmt.Fprintf(&b, "**源文件**: %s（现在读不到：%v）\n", p.SourceFile, err)
		}
	}
	fmt.Fprintf(&b, "**已录**: %d 个标题节点", len(secs))
	if n := len(secs); n > 0 {
		from := n - 3
		if from < 0 {
			from = 0
		}
		fmt.Fprintf(&b, "；末 %d 个：", n-from)
		for i := from; i < n; i++ {
			if i > from {
				b.WriteString("、")
			}
			fmt.Fprintf(&b, "%d 级「%s」（第 %d 行）", secs[i].Level, secs[i].Title, secs[i].SrcLine)
		}
	}
	b.WriteString("\n")
	fmt.Fprintf(&b, "**下一步**: 从源文件第 %d 行之后接着录——mode=append、title 保持 %q，传下一批 outline（首个标题须在第 %d 行之后）；全部传完用 mode=append + finalize=true 收尾。拿不准下一批怎么切，可先加 dry_run=true 演练。\n",
		p.IngestLine+1, p.Title, p.IngestLine)
	return b.String(), nil
}

// indexStatus 录入后的语义索引状态（V5 缝：未接语义时如实报全文路口径）。
func indexStatus(st *proposal.Store, pid int64) string {
	sem := proposalSemantic()
	if sem == nil || sem.Embed == nil {
		return "语义检索未接入（V5 M3 口径），检索只按全文路；段落切块已落库，接语义后自动补齐"
	}
	if cur, err := st.EmbedModel(); err == nil && cur != "" && cur != sem.Model {
		_ = st.ResetEmbedding(sem.Model) // 模型变了：旧向量不可比，整库重嵌（本方案先补，其余检索时补）
	}
	_, pending, err := st.EmbedPending(context.Background(), sem.Embed, sem.Model, pid, indexBudget)
	if err != nil {
		return fmt.Sprintf("向量化中断（%v），余量检索时自动补齐", err)
	}
	_, total := st.PendingCount(pid)
	if total == 0 {
		return "无可向量化的正文"
	}
	if pending > 0 {
		return fmt.Sprintf("已向量化 %d/%d 块，余 %d 块检索时自动补齐（%s）", total-pending, total, pending, sem.Model)
	}
	return fmt.Sprintf("已向量化 %d/%d 块（%s）", total, total, sem.Model)
}

func longSections(st *proposal.Store, pid int64) string {
	long, err := st.Longest(pid, 6)
	if err != nil {
		return ""
	}
	var b strings.Builder
	for _, s := range long {
		if s.Chars <= longSectionHint {
			break
		}
		fmt.Fprintf(&b, "- %s（%s）\n", s.TitlePath, fmtChars(s.Chars))
	}
	return b.String()
}
