// docxretypeset.go — docx_retypeset（2027-01-02 反馈批 L3，A5 / fbmyb6zf7d-0）：
// 既有 docx 版式规范化。识别与版式重排在 python 脚本（bundled/docx/docx_retypeset.py，
// 与 create_docx 共用 docx_style_engine 单一样式事实源）；本文件是 Go 工具面与
// 两遍法目录编排：pass-1（页码占位出条目）→ docmd 渲染量页 → locateTocEntries
// 定位（与 longdoc_build 同一份匹配核心）→ 三节版式换算显示页码 → pass-2 从
// 源稿重跑带页码。渲染链不可用 → 退回裸 TOC 域并回执如实标注（与 longdoc_build
// 同口径）。内容保全硬闸在脚本内自检（正文段落/表格逐格/图与媒体哈希三项，
// 不过不落产物、退出码 2）；源稿永不覆盖（产物=源稿在 Go 侧拒绝，脚本侧双保险）。
package longdocs

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// docxRetypesetTool 既有 docx 版式规范化（写工具；confirm 写入闸）。
type docxRetypesetTool struct{ workRoot string }

// NewDocxRetypesetTool 构造器（MCP 注册口，与长文三件同批）。
func NewDocxRetypesetTool(workRoot string) docxRetypesetTool {
	return docxRetypesetTool{workRoot: workRoot}
}

func (docxRetypesetTool) Name() string   { return "docx_retypeset" }
func (docxRetypesetTool) ReadOnly() bool { return false }

func (docxRetypesetTool) Description() string {
	return "把既有 docx 初稿一次性规范成正式报告排版：样式分离（正文/标题/题注/表格文字与表头/插图/封面/目录各级都是具名样式）、标题字面编号剥离转联动多级编号、题注重建 SEQ 域（跳号撞号硬错不静默重排）、表格挂表格样式（首行表头底纹由样式条件提供）、旧静态目录区整体替换为 TOC 域+两遍法实测页码缓存（渲染链不可用如实回落裸 TOC 域）、单节稿按模板分三节（封面无页眉页脚·目录罗马页码·正文「第 N 页」从 1 起）。逐条识别规则进结构报告，拿不准的一律不动并计未支持；源稿一个标题都认不出时不猜（列疑似标题行退出）。不改任何正文语义与数据：产物落盘前自检正文段落/表格逐格/插图与媒体哈希三项内容保全，任一缺失不落产物（退出码 2 报差异）。源稿永不覆盖，产物另存（output_path 不得等于源稿；已存在须 overwrite=true）。回执：产物路径、模板、各角色计数、目录模式与实测页码条数、分节数、内容保全结果、sha256。适用：长文链/python-docx 系生成或 WPS/Word 导出的单节静态目录初稿；模板缺省 报告（规范字号版）。红线：dry_run 或 confirm 不真时只出结构报告不写文件；已有多节/浮动图/合并格等未支持项如实列出。"
}

func (docxRetypesetTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object","required":["path","output_path"],
"properties":{
  "path":{"type":"string","description":"源 docx 路径（建议绝对路径；永不覆盖）。相对路径按会话工作区解析——锚来自 workspace，或本调用里能推出工作区的绝对路径"},
  "output_path":{"type":"string","description":"产物 docx 落点（建议绝对路径：<会话工作目录>/方案/交付/<名>_规范版.docx）。不得等于源稿；已存在须 overwrite=true。相对路径按会话工作区解析，推不出工作区即拒绝"},
  "template":{"type":"string","description":"docx 模板：内置名（通用|公文|报告|合同|标书|技术方案（正式）|技术方案（精简）|报告（规范字号版））或登记格式模板名（会话工作区 .gaea/templates/docx/<名>.json）。缺省 报告（规范字号版）——样式分离/五级标题/表格样式/三节页码全套；旧模板（无 v2 版式块）只做结构识别与目录重建"},
  "toc":{"type":"boolean","description":"识别到目录区就重建 TOC 域并两遍法回填实测页码（缺省 true）；false 保留旧静态目录区"},
  "dry_run":{"type":"boolean","description":"只出结构报告与内容保全对账，不写文件"},
  "confirm":{"type":"boolean","description":"V5 写入闸：落产物前先给用户核对结构报告与落点，用户同意后带 confirm=true 重发；confirm 不真一律按 dry_run 走并在回执写明"},
  "overwrite":{"type":"boolean","description":"产物已存在时覆盖（缺省 false=已存在即拒）"},
  "keep_bold":{"type":"boolean","description":"清正文/表格直接格式时保留加粗（缺省 false：加粗随样式）"},
  "unnumbered":{"type":"array","items":{"type":"string"},"description":"追加不编号 H1 前缀（如 [\"结论\",\"附件\"]，追加到模板的 unnumbered；命中 H1 及其后下级保留字面不编号）"},
  "cover_map":{"type":"object","additionalProperties":{"type":"string"},"description":"封面行→角色显式指定（{\"<行序号或行文>\":\"title|type|draft|org|date\"}）；缺省按首 run 字号就近映射到模板 cover 各行样式"},
  "metadata":{"type":"object","additionalProperties":{"type":"string"},"description":"文档属性（title/subject/creator/keywords/description）——写 docProps/core.xml；无论写不写都清 python-docx 残留"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path/output_path 写相对路径时用它作锚；登记模板也先查它下面的 .gaea/templates/docx/"}
}
}`)
}

func (t docxRetypesetTool) WritePaths(args json.RawMessage) ([]string, error) {
	var p struct {
		OutputPath string `json:"output_path"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, fmt.Errorf("参数解析失败: %w", err)
	}
	if strings.TrimSpace(p.OutputPath) == "" {
		return nil, fmt.Errorf("缺少写路径参数（output_path）")
	}
	anc := longdocCallAnchor(args, "path")
	abs, err := anc.resolve(p.OutputPath, "output_path")
	if err != nil {
		return nil, err
	}
	return []string{abs}, nil
}

// retypesetStructure 结构报告（脚本 stdout JSON 的 structure 段；回执取数用）。
type retypesetStructure struct {
	Styled              bool           `json:"styled"`
	HeadingsByLevel     map[string]int `json:"headings_by_level"`
	HeadingsTotal       int            `json:"headings_total"`
	HeadingsNumbered    int            `json:"headings_numbered"`
	HeadingsUnnumbered  int            `json:"headings_unnumbered"`
	UnnumberedTitles    []string       `json:"unnumbered_titles"`
	BodyParagraphs      int            `json:"body_paragraphs"`
	FigCaptions         int            `json:"fig_captions"`
	TblCaptions         int            `json:"tbl_captions"`
	CaptionsLiteral     int            `json:"captions_literal"`
	Figures             int            `json:"figures"`
	FloatingUnsupported int            `json:"floating_unsupported"`
	TableNotes          int            `json:"table_notes"`
	Placeholders        int            `json:"placeholders"`
	Tables              int            `json:"tables"`
	TableCells          int            `json:"table_cells"`
	TableHeaderCells    int            `json:"table_header_cells"`
	TableDataCells      int            `json:"table_data_cells"`
	EmptyRemoved        int            `json:"empty_removed"`
	CoverLinesTotal     int            `json:"cover_lines_total"`
	TocRegionFound      bool           `json:"toc_region_found"`
	TocOldLines         int            `json:"toc_old_lines"`
	TocRebuilt          bool           `json:"toc_rebuilt"`
	TocMode             string         `json:"toc_mode"`
	TocEntriesCount     int            `json:"toc_entries_count"`
	TocLevels           int            `json:"toc_levels"`
	SectionsBefore      int            `json:"sections_before"`
	SectionsAfter       int            `json:"sections_after"`
	Sectioned           bool           `json:"sectioned"`
	Unsupported         []string       `json:"unsupported"`
	Warnings            []string       `json:"warnings"`
	SuspectedHeadings   []string       `json:"suspected_headings"`
}

// retypesetContent 内容保全对账段（脚本 stdout JSON 的 content_check 段）。
type retypesetContent struct {
	Checked    bool     `json:"checked"`
	OK         bool     `json:"ok"`
	Paragraphs int      `json:"paragraphs"`
	Tables     int      `json:"tables"`
	Cells      int      `json:"cells"`
	Drawings   int      `json:"drawings"`
	Media      int      `json:"media"`
	Diffs      []string `json:"diffs"`
	DiffTotal  int      `json:"diff_total"`
}

// retypesetReceipt 脚本回执（stdout 唯一一份 JSON）。
type retypesetReceipt struct {
	OK           bool               `json:"ok"`
	Error        string             `json:"error"`
	Mode         string             `json:"mode"`
	Input        string             `json:"input"`
	Output       string             `json:"output"`
	Structure    retypesetStructure `json:"structure"`
	TocEntries   []ExportTocEntry   `json:"toc_entries"`
	ContentCheck retypesetContent   `json:"content_check"`
}

func (t docxRetypesetTool) Execute(_ context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path       string            `json:"path"`
		OutputPath string            `json:"output_path"`
		Template   string            `json:"template"`
		TOC        *bool             `json:"toc"`
		DryRun     bool              `json:"dry_run"`
		Confirm    bool              `json:"confirm"`
		Overwrite  bool              `json:"overwrite"`
		KeepBold   bool              `json:"keep_bold"`
		Unnumbered []string          `json:"unnumbered"`
		CoverMap   map[string]string `json:"cover_map"`
		Metadata   map[string]string `json:"metadata"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("docx_retypeset 参数解析失败: %w", err)
	}
	anc := longdocCallAnchor(args, "path")
	srcAbs, err := anc.resolve(p.Path, "path")
	if err != nil {
		return "", err
	}
	anc.learn(srcAbs)
	if strings.TrimPrefix(strings.ToLower(filepath.Ext(srcAbs)), ".") != "docx" {
		return "", fmt.Errorf("源稿须为 .docx（收到 %q）——md 源走 longdoc_build，pdf 走 format_convert", filepath.Ext(srcAbs))
	}
	if info, serr := os.Stat(srcAbs); serr != nil || info.IsDir() {
		return "", fmt.Errorf("源稿不存在或不是文件：%s", srcAbs)
	}
	if strings.TrimSpace(p.OutputPath) == "" {
		return "", fmt.Errorf("缺少 output_path（声明写路径）：产物必须另存，源稿永不覆盖")
	}
	dstAbs, err := anc.resolve(p.OutputPath, "output_path")
	if err != nil {
		return "", err
	}
	if strings.EqualFold(filepath.Clean(srcAbs), filepath.Clean(dstAbs)) {
		return "", fmt.Errorf("output_path 不得等于源稿 %s（源稿永不覆盖，产物另存）", srcAbs)
	}
	if info, serr := os.Stat(dstAbs); serr == nil && !info.IsDir() && !p.Overwrite {
		return "", fmt.Errorf("产物已存在：%s——确认覆盖带 overwrite=true，或换 output_path", dstAbs)
	}
	if err := os.MkdirAll(filepath.Dir(dstAbs), 0o755); err != nil {
		return "", err
	}
	template := strings.TrimSpace(p.Template)
	if template == "" {
		template = "报告（规范字号版）"
	}
	dryRun := p.DryRun || !p.Confirm
	dryNote := ""
	if !p.Confirm && !p.DryRun {
		dryNote = "；confirm 未带：本次按 dry_run 走（只出结构报告不写文件）——核对后带 confirm=true 重发落产物"
	}

	// 模板规格单一出口（create_docx.py --template-spec；Go 不镜像内置模板表）。
	spec, ok := docxTemplateSpec(template, anc.ws)
	if !ok {
		return "", fmt.Errorf("模板规格拿不到：create_docx.py --template-spec %q 失败（内置名或登记模板名核对——登记模板查 %s）",
			template, strings.Join(docxTemplateSearchedDirs(anc.ws), " ｜ "))
	}
	script := FindDocxRetypesetScript()
	if script == "" {
		return "", fmt.Errorf("未找到 docx_retypeset.py（内嵌物化或工作区 .gaea/skills/docx/scripts）")
	}

	tmpDir, err := os.MkdirTemp("", "gaea-retypeset-*")
	if err != nil {
		return "", err
	}
	defer func() { _ = os.RemoveAll(tmpDir) }()
	specPath := filepath.Join(tmpDir, "spec.json")
	if b, serr := json.Marshal(spec); serr != nil {
		return "", serr
	} else if werr := os.WriteFile(specPath, b, 0o644); werr != nil {
		return "", werr
	}
	// 源稿进 temp 的只读工作副本（双保险：脚本无论如何写不到源路径）。
	workSrc := filepath.Join(tmpDir, "src.docx")
	if cerr := copyFile(srcAbs, workSrc); cerr != nil {
		return "", fmt.Errorf("源稿工作副本失败: %w", cerr)
	}

	// 公共参数拼装。
	buildArgs := func(outPath string, extra ...string) []string {
		args := []string{script,
			"--input", workSrc, "--output", outPath,
			"--template-spec", specPath}
		if p.TOC != nil && !*p.TOC {
			args = append(args, "--no-toc")
		}
		if p.KeepBold {
			args = append(args, "--keep-bold")
		}
		if len(p.Unnumbered) > 0 {
			args = append(args, "--unnumbered", strings.Join(p.Unnumbered, ","))
		}
		if len(p.CoverMap) > 0 {
			f := filepath.Join(tmpDir, "cover-map.json")
			if b, e := json.Marshal(p.CoverMap); e == nil && os.WriteFile(f, b, 0o644) == nil {
				args = append(args, "--cover-map", f)
			}
		}
		if len(p.Metadata) > 0 {
			f := filepath.Join(tmpDir, "metadata.json")
			if b, e := json.Marshal(p.Metadata); e == nil && os.WriteFile(f, b, 0o644) == nil {
				args = append(args, "--metadata", f)
			}
		}
		args = append(args, extra...)
		return args
	}
	// 脚本退出码语义（0 成功 / 2 内容保全 / 3 无标题 / 1 其它）：runPythonOut 在
	// 非零退出时把 stderr（脚本人话摘要，含差异清单）并进错误，直接如实上抛。
	runScript := func(args []string) (*retypesetReceipt, error) {
		out, err := runPythonOut(args, 570)
		if err != nil {
			return nil, err
		}
		var r retypesetReceipt
		trimmed := strings.TrimSpace(out)
		if jerr := json.Unmarshal([]byte(trimmed), &r); jerr != nil {
			// 逐行兜底（脚本未来改多行打印时同构——stdout 约定是唯一一份 JSON）。
			for _, line := range strings.Split(trimmed, "\n") {
				line = strings.TrimSpace(line)
				if !strings.HasPrefix(line, "{") {
					continue
				}
				if json.Unmarshal([]byte(line), &r) == nil {
					return &r, nil
				}
			}
			return nil, fmt.Errorf("docx_retypeset.py 回执解析失败（stdout 不是 JSON）: %s", truncateStr(trimmed, 400))
		}
		return &r, nil
	}

	var receipt *retypesetReceipt
	tocNote := ""
	wantTOC := p.TOC == nil || *p.TOC
	switch {
	case dryRun:
		r, rerr := runScript(buildArgs(dstAbs, "--dry-run"))
		if rerr != nil {
			return "", rerr
		}
		receipt = r
	case !wantTOC:
		// buildArgs 已按 toc=false 带 --no-toc。
		r, rerr := runScript(buildArgs(dstAbs))
		if rerr != nil {
			return "", rerr
		}
		receipt = r
		tocNote = "；目录=保留旧静态目录区（toc=false）"
	default:
		// 两遍法：pass-1 出占位目录稿与条目 → 渲染量页 → pass-2 从源稿重跑带页码。
		pass1Path := filepath.Join(tmpDir, "pass1.docx")
		r1, rerr := runScript(buildArgs(pass1Path, "--emit-toc-entries"))
		if rerr != nil {
			return "", fmt.Errorf("pass-1 失败: %w", rerr)
		}
		entries := r1.TocEntries
		// 目录层级脚本自己读 spec；这里只判 sections 在不在（显示页码换算用）。
		_, hasSections := spec["sections"].(map[string]any)
		if r1.Structure.TocRegionFound && len(entries) > 0 {
			pdfPath := filepath.Join(tmpDir, "pass1.pdf")
			if merr := longdocConvertToPdf(pass1Path, pdfPath); merr != nil {
				tocNote = fmt.Sprintf("；目录=裸 TOC 域回落（渲染链不可用：%v；打开后 Ctrl+A→F9 刷新页码）", merr)
			} else {
				pages, perr := longdocPDFPageTexts(pdfPath)
				if perr != nil {
					tocNote = fmt.Sprintf("；目录=裸 TOC 域回落（PDF 文字层不可用：%v；打开后 Ctrl+A→F9 刷新页码）", perr)
				} else {
					measured := locateTocEntries(pages, entries)
					displayNote := ""
					if hasSections {
						measured = tocDisplayPages(measured)
						displayNote = "，按正文节显示页码"
					}
					entriesJSON, merr := json.Marshal(measured)
					if merr != nil {
						return "", merr
					}
					entriesPath := filepath.Join(tmpDir, "toc-entries.json")
					if werr := os.WriteFile(entriesPath, entriesJSON, 0o644); werr != nil {
						return "", werr
					}
					r2, rerr2 := runScript(buildArgs(dstAbs, "--toc-entries", entriesPath))
					if rerr2 != nil {
						return "", fmt.Errorf("pass-2 失败: %w", rerr2)
					}
					receipt = r2
					matched := 0
					for _, e := range measured {
						if e.Page != "" && e.Page != "—" {
							matched++
						}
					}
					tocNote = fmt.Sprintf("；目录=TOC 域+实测缓存（%d/%d 条渲染实测回填%s；打开即准确页码，WPS/Word 里 F9 或打印预览全联动重排；LibreOffice 口径 Word 打印可能 ±1~2 页）",
						matched, len(measured), displayNote)
				}
			}
		} else if r1.Structure.TocRegionFound {
			tocNote = "；目录=裸 TOC 域（目录区收不到标题条目）"
		} else {
			tocNote = "；目录=未识别到目录区（无「目 录」标题段或其后没有标题——不猜不删）"
		}
		if receipt == nil {
			// 渲染链回落等分支：不带页码重跑一遍落产物（脚本退回裸 TOC 域）。
			r2, rerr2 := runScript(buildArgs(dstAbs))
			if rerr2 != nil {
				return "", rerr2
			}
			receipt = r2
		}
	}

	if receipt == nil || !receipt.OK {
		msg := "docx_retypeset 未产出回执"
		if receipt != nil {
			msg = receipt.Error
		}
		return "", fmt.Errorf("%s", msg)
	}
	s := &receipt.Structure
	// sha256 Go 自算（终案口径：哈希不以渲染链为准）。
	hash := ""
	if !dryRun {
		if data, rerr := os.ReadFile(dstAbs); rerr == nil {
			sum := sha256.Sum256(data)
			hash = hex.EncodeToString(sum[:])
		}
	}
	appendOfficeEvidence("docx_retypeset", dstAbs,
		fmt.Sprintf("源稿 %s（%d 节）", srcAbs, s.SectionsBefore),
		fmt.Sprintf("模板=%s 标题=%d 编号=%d 表=%d 题注=%d+%d 目录=%s 节=%d",
			template, s.HeadingsTotal, s.HeadingsNumbered, s.Tables, s.FigCaptions, s.TblCaptions, s.TocMode, s.SectionsAfter),
		"", "")
	var b strings.Builder
	if dryRun {
		fmt.Fprintf(&b, "docx 版式规范化·结构报告（dry-run，未落盘）%s\n", dryNote)
	} else {
		fmt.Fprintf(&b, "docx 版式规范化完成：%s\n", dstAbs)
	}
	fmt.Fprintf(&b, "源稿：%s（未动；%d 节）；模板：%s；样式层模式：%s\n",
		srcAbs, s.SectionsBefore, template, map[bool]string{true: "是", false: "否（模板无 v2 版式块，只做结构识别与目录重建）"}[s.Styled])
	hl := make([]string, 0, 5)
	for lvl := 1; lvl <= 5; lvl++ {
		if n := s.HeadingsByLevel[fmt.Sprintf("%d", lvl)]; n > 0 {
			hl = append(hl, fmt.Sprintf("H%d %d", lvl, n))
		}
	}
	fmt.Fprintf(&b, "结构：标题 %s（共 %d，编号 %d，不编号 %d）；正文段 %d；图题注 %d/表题注 %d/保持字面 %d；表注 %d；表 %d（格 %d：表头 %d/数据 %d）；插图 %d；删除空段 %d；预留位保留 %d\n",
		strings.Join(hl, "/"), s.HeadingsTotal, s.HeadingsNumbered, s.HeadingsUnnumbered,
		s.BodyParagraphs, s.FigCaptions, s.TblCaptions, s.CaptionsLiteral,
		s.TableNotes, s.Tables, s.TableCells, s.TableHeaderCells, s.TableDataCells,
		s.Figures, s.EmptyRemoved, s.Placeholders)
	fmt.Fprintf(&b, "封面：%d 行（映射见结构报告）；目录：%s（旧区 %d 行）%s\n",
		s.CoverLinesTotal, tocModeText(s), s.TocOldLines, tocNote)
	if dryRun && wantTOC && s.TocRegionFound && s.TocMode == "bare_field" {
		fmt.Fprintln(&b, "（dry-run 不渲染量页——正式落盘时两遍法回填实测页码）")
	}
	if s.Sectioned {
		fmt.Fprintf(&b, "分节：%d → 3 节（封面无页眉页脚·目录页码·正文页码从 1 起）\n", s.SectionsBefore)
	} else {
		fmt.Fprintf(&b, "分节：未分节（保持 %d 节）\n", s.SectionsBefore)
	}
	if receipt.ContentCheck.Checked {
		state := "全部一致"
		if !receipt.ContentCheck.OK {
			state = "不过（已拦下，未落产物）"
		}
		fmt.Fprintf(&b, "内容保全：正文段落 %d/表 %d·格 %d/inline drawing %d/媒体 %d —— %s\n",
			receipt.ContentCheck.Paragraphs, receipt.ContentCheck.Tables, receipt.ContentCheck.Cells,
			receipt.ContentCheck.Drawings, receipt.ContentCheck.Media, state)
	}
	if len(s.Unsupported) > 0 {
		fmt.Fprintf(&b, "未支持 %d 项（如实保留未动）：\n", len(s.Unsupported))
		for i, u := range s.Unsupported {
			if i >= 8 {
				fmt.Fprintf(&b, "  … 其余 %d 项见产物结构报告\n", len(s.Unsupported)-8)
				break
			}
			fmt.Fprintf(&b, "  - %s\n", u)
		}
	}
	for i, w := range s.Warnings {
		if i >= 5 {
			fmt.Fprintf(&b, "  … 其余 %d 条提醒略\n", len(s.Warnings)-5)
			break
		}
		fmt.Fprintf(&b, "提醒：%s\n", w)
	}
	if dryRun {
		fmt.Fprintf(&b, "下一步：核对结构报告后带 confirm=true 重发落产物（落点 %s）%s\n", dstAbs, dryNote)
	} else {
		if hash != "" {
			fmt.Fprintf(&b, "sha256：%s\n", hash)
		}
		fmt.Fprintf(&b, "后续验证：doc_render 取页数与逐页观感；longdoc_verify book·layout·provenance 整册终验。\n")
	}
	return b.String(), nil
}

func tocModeText(s *retypesetStructure) string {
	switch s.TocMode {
	case "static":
		return fmt.Sprintf("TOC 域+实测缓存（%d 条）", s.TocEntriesCount)
	case "bare_field":
		return "裸 TOC 域（打开后 F9 生成）"
	case "kept_old":
		return "保留旧静态目录区（toc=false）"
	default:
		return "未识别到目录区"
	}
}

// copyFile 流式直拷（源稿工作副本；84MB 级夹具不整读进内存）。
func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer func() { _ = in.Close() }()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err = io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}
