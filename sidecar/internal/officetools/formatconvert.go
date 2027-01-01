// formatconvert.go — format_convert（文档格式转换）的旁车移植。
//
// V4 源：internal/gaea/tool/builtin/format_convert.go（2026-12 前最新版，逐字
// 移植；docmd 内核两仓完全一致）。机械改写（与 docx_apply 同批缝）：
//   - builtin 壳 → officetools 四件套（Name/Description/Schema/Execute），
//     workDir 注入改构造参 workRoot，路径解析 resolveIn→resolvePath（绝对直通）；
//   - V4 的 U1 错误码（codedError）不迁——MCP 口回 plain error，错误文案逐字保留；
//   - tool.WrapText 包裹不迁（MCP TextContent 直返文本）；
//   - ReadTarget/WritePaths/Compact* 是 V4 宿主访问系统的声明面，V5 旁车无此层。
package officetools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"gaea-sidecar/internal/docmd"
)

// FormatConvertTool format_convert 转换入口。
type FormatConvertTool struct {
	workRoot string
}

// NewFormatConvertTool 构造。
func NewFormatConvertTool(workRoot string) *FormatConvertTool {
	return &FormatConvertTool{workRoot: workRoot}
}

// Name 工具名。
func (t *FormatConvertTool) Name() string { return "format_convert" }

// Description V4 原文 + V5 修订：大结果落盘一句（2026-12-27）。
func (t *FormatConvertTool) Description() string {
	return "文档格式转换：将 docx/xlsx/pptx/pdf 文件转换为 Markdown。docx→md 带表格重建（脏 Word 自动展开合并网格、重拼折行、剔目录，回执带结构体检）；xlsx→md 生成表格；pptx→md 提取每页文本与备注。PDF 优先经本机 WPS 转换（需已登录 WPS 会员）：文字型 PDF 表格成真表格、图片保留；扫描件走 WPS 在线 OCR（174 页约 1 分钟），照片版 PDF 也能出真表格。WPS 不可用或失败时退回本地提取 / 本地 OCR（本地 OCR 一次最多 30 页，超限报错——用 pages 分段）。preserve_images=true 时保留内嵌图片到 Markdown 同目录的 -assets 子目录并改相对引用（必须同时给 output）；录方案库时建议开启；遇 WDP/EMF 等不支持的图片格式自动跳过并回执说明。回执附标题/表格/图片计数，三项全 0 说明产物不可用。不给 output 时正文直接返回，超过 50 KB 自动落盘（工作区 .gaea/work/spill/，回执给路径、字数与开头预览——大文件要自选落点就给 output）。耗时数秒到数分钟，取决于页数（233 页经 WPS 约 1 分半）；不消耗主模型 token。to=xlsx：把 PDF（清单 / 定额表 / 报价单）或图片、装着图片的目录转成 Excel 真表格（金额是真数值，定额编码带前导零存文本），必须给 output（.xlsx）。文字型 PDF 走本地引擎（约 0.6 秒/页）；扫描件 / 照片走 WPS 在线识别，默认开 ai_fix（数字零丢改，约 14 秒/页，一次最多 20 页，超出用 pages 分一段连续页）；ai_fix=false 快 8 倍但实测约 5% 数字格会丢改，只能要快不能取数。scanned=true/false 强制路线；per_page_sheet=true 一页一个工作表。回执列出疑似缺格的行（在线识别实测会漏掉工程量为 1 的格子），须对照原件抽检。to=docx：PDF 转 Word（WPS pdf2word，必须给 output=.docx；scanned 同 to=xlsx）。录方案库的 PDF 源必经此路——直转 Markdown 表格散架；转出的 Word 再转 md 时自动表格重建（合并展开/折行重拼/目录剔除），一般无须手工修格式；错字仍须对照 PDF 原件抽检。PDF 转 Markdown 单次最多 500 页：不给 pages 时超限只转前 500 页（回执与文件头尾都会醒目标出缺了哪几页），pages 可指定任意区间（如 501-676）补转，或 all_pages=true 自动分段转完。path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *FormatConvertTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"源文件路径（支持 .docx/.xlsx/.pptx/.pdf）"},
  "output":{"type":"string","description":"输出文件路径：转 Markdown 时可省略（不指定则返回文本；正文超过 50 KB 时自动落盘到工作区 .gaea/work/spill/，只回路径、字数与开头预览）；to=xlsx 时必填（.xlsx）；to=docx 时必填（.docx）"},
  "pages":{"type":"string","description":"PDF 页码区间（如 1-500、501-676 或 1,3,5）：任意区间都行，单次最多 500 页；超限报错并给出分段写法（或改用 all_pages）。仅 PDF 有效；to=xlsx/to=docx 时只收一段连续页"},
  "all_pages":{"type":"boolean","description":"PDF 转 Markdown 时，超过单次上限（500 页）自动分段转完并拼接（须给 output，与 pages 互斥）；回执汇总总页数与各段页码"},
  "preserve_images":{"type":"boolean","description":"保留 DOCX/PPTX 内嵌图片：要求同时给 output，图片写入同名 -assets 目录，Markdown 改相对引用。录方案库时建议开启；遇 WDP/EMF 等不支持的图片格式自动跳过不报错（回执列出跳过数与格式），正文与其余图片照常导出。不设则产物只含文字（图片不导出）"},
  "to":{"type":"string","enum":["md","xlsx","docx"],"description":"md（默认）=转 Markdown；xlsx=PDF/图片转 Excel 表格（走本机 WPS，需登录会员）；docx=PDF 转 Word 文档（走本机 WPS pdf2word，需登录会员）——录方案库的 PDF 源必须先走它"},
  "scanned":{"type":"string","enum":["auto","true","false"],"description":"输入是 PDF 时有效：auto=自动判断（默认）；true=按扫描件走 WPS 在线识别（md / xlsx / docx 都认——转 md 遇文字层是噪声或残缺、没被认成扫描件时用它强制）；false=按文字型走本地引擎（仅 xlsx / docx）"},
  "ai_fix":{"type":"boolean","description":"仅 to=xlsx 的在线识别路线：AI 修复，默认开（数字零丢改，约 14 秒/页）；false 快 8 倍但约 5% 数字格会丢改"},
  "per_page_sheet":{"type":"boolean","description":"仅 to=xlsx：一页一个工作表（默认全部页堆进一个工作表）"}
},
"required":["path"]
}`)
}

// fcInput 入参（V4 同名结构）。
type fcInput struct {
	Path           string `json:"path"`
	Output         string `json:"output,omitempty"`
	Pages          string `json:"pages,omitempty"`
	PreserveImages bool   `json:"preserve_images,omitempty"`
	// To："xlsx" 走 to=xlsx（PDF / 图片 → Excel）；"docx" 走 to=docx（PDF → Word）；
	// 空 / "md" 是默认的转 Markdown。
	To string `json:"to,omitempty"`
	// Scanned 输入是 PDF 时有效：空 / "auto"（默认）/ "true" / "false"。true 对
	// md / xlsx / docx 都生效（md = 强制走扫描件路线）；false 只对 xlsx / docx 生效。
	Scanned string `json:"scanned,omitempty"`
	// AIFix 仅 to=xlsx 的在线识别路线；nil = 默认开。
	AIFix *bool `json:"ai_fix,omitempty"`
	// PerPageSheet 仅 to=xlsx：一页一个工作表。
	PerPageSheet bool `json:"per_page_sheet,omitempty"`
	// AllPages 仅 PDF→md：超过单次上限（500 页）时自动分段转完再拼接（2026-11-27
	// AI 反馈 #6②：676 页扫描件只转了前 500 页，补转还得自装 pymupdf 拆文件）。
	AllPages bool `json:"all_pages,omitempty"`
}

// convertPreservingImagesReport 转换 seam（测试打桩；单测不得真调 WPS / OCR）。
// 带报告：docx 的结构完整性指标（列数一致率/合并展开/目录剔除）随转换回执。
var convertPreservingImagesReport = docmd.ConvertPreservingImagesReport

// convertToExcel to=xlsx 的转换 seam（同上）。
var convertToExcel = docmd.ConvertToExcel

// convertToDocx to=docx 的转换 seam（同上；单测不得真调 WPS）。
var convertToDocx = docmd.ConvertToDocx

// convertScannedPDF to=md 且 scanned=true 的强制扫描件路线 seam（同上）。
var convertScannedPDF = docmd.PDFToMarkdownScanned

// fcPDFPageTexts 页码溯源的逐页文本 seam（测试打桩；生产走 docmd.PDFPageTexts
// ——pdftotext \f 分页，返回切片下标=页码-1）。
var fcPDFPageTexts = docmd.PDFPageTexts

// fcSourceRow sources.json 一行（page=null=溯源未命中，如实留空不编页码）。
type fcSourceRow struct {
	File    string `json:"file"`
	Page    *int   `json:"page"`
	Context string `json:"context"`
}

// fcSourceRows 图引用 + 逐页文本 → sources.json 行（页码 1-based）。纯函数，
// 便于单测喂两页文本验「第二页语境的图得 page=2」。2026-12-27 审计从 Execute
// 里抽出；页码来源由恒错的 PdfTextLayer+\f 切页换成逐页提取器（见 Execute）。
func fcSourceRows(imgRefs []docmd.ImageRef, pages []string) ([]fcSourceRow, int) {
	matched := 0
	rows := make([]fcSourceRow, 0, len(imgRefs))
	for _, r := range imgRefs {
		row := fcSourceRow{File: r.File, Context: r.Context}
		if pg, ok := docmd.MatchPageByContext(pages, r.Context); ok {
			p := pg + 1
			row.Page = &p
			matched++
		}
		rows = append(rows, row)
	}
	return rows, matched
}

// fcOutcome 一次转换的结果（后台 goroutine 经管道回传）。
type fcOutcome struct {
	md        string
	total     int
	truncated bool
	images    int
	rep       *docmd.DocxRebuildReport
	err       error
	// segments 非空 = all_pages 分段转换的各段页码（整份一次转完时为空）。
	segments []string
}

// convertAllPages all_pages=true：先按整份转一次，超过单次上限被截断时再从截断处
// 起按上限一段段续转、拼接（各段之间放一行 HTML 注释记页码，渲染不可见）。
func convertAllPages(p fcInput) (md string, total int, segments []string, images int, rep *docmd.DocxRebuildReport, err error) {
	md, total, truncated, images, rep, err := convertPreservingImagesReport(p.Path, "", docmd.DefaultMaxPDFPages)
	if err != nil || !truncated {
		return md, total, nil, images, rep, err // 没超限：整份就是一次转完
	}
	_ = truncated
	cap := docmd.DefaultMaxPDFPages
	segments = []string{fmt.Sprintf("1-%d", cap)}
	parts := []string{md}
	for start := cap + 1; start <= total; start += cap {
		end := start + cap - 1
		if end > total {
			end = total
		}
		seg, _, _, n, _, serr := convertPreservingImagesReport(p.Path, fmt.Sprintf("%d-%d", start, end), cap)
		if serr != nil {
			return "", total, segments, images, rep, fmt.Errorf("第 %d-%d 页续转失败（前 %d 段已转出）: %w", start, end, len(segments), serr)
		}
		parts = append(parts, seg)
		images += n
		segments = append(segments, fmt.Sprintf("%d-%d", start, end))
	}
	return strings.Join(parts, "\n\n"), total, segments, images, rep, nil
}

// fcPageNote 截断告警（PDF→md 只转了前面一部分）：文件头尾各放一份醒目标记。
// 此前只在正文末尾夹一行小字引用块，回执只报成功与字数——残缺文本被当完整
// 文本录进方案库，靠人工读文件尾才发现（2026-11-27 AI 反馈 #6）。
func fcPageNote(total, capPages int) string {
	return fmt.Sprintf("PDF 共 %d 页，本次只转换了第 1–%d 页；第 %d–%d 页缺失。续转：format_convert 加 pages=%d-%d，或 all_pages=true 一次转完。",
		total, capPages, capPages+1, total, capPages+1, total)
}

// Execute 与 V4 逐字一致（错误码层剥掉，文案原样）。
func (t *FormatConvertTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p fcInput
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("参数无效: %v", err)
	}
	if p.Path == "" {
		return "", fmt.Errorf("path 不能为空")
	}
	switch p.To {
	case "", "md", "xlsx", "docx":
	default:
		return "", fmt.Errorf("to 取值无效（%s）：只收 md / xlsx / docx", p.To)
	}
	if p.PreserveImages && strings.TrimSpace(p.Output) == "" {
		return "", fmt.Errorf("preserve_images=true 需要同时给 output 路径")
	}
	isPDF := strings.EqualFold(filepath.Ext(strings.TrimSpace(p.Path)), ".pdf")
	if p.AllPages && (p.To == "xlsx" || p.To == "docx") {
		return "", fmt.Errorf("all_pages 只用于 PDF 转 Markdown（to=md）")
	}
	if p.AllPages && strings.TrimSpace(p.Output) == "" {
		return "", fmt.Errorf("all_pages=true 需要同时给 output 路径（整份转完的文本很大，不直接回给模型）")
	}
	if p.AllPages && strings.TrimSpace(p.Pages) != "" {
		return "", fmt.Errorf("all_pages 与 pages 互斥：all_pages=整份分段转完；pages=只转指定区间")
	}
	if p.AllPages && !isPDF {
		return "", fmt.Errorf("all_pages 只对 PDF 有效（%s 不是 PDF）", filepath.Base(p.Path))
	}
	// 路径锚（2026-12-24 太化南厂基坑支护实测反馈 1.1）：输入是绝对路径时，相对
	// 的 output 按输入文档所在的工作区解析；output 相对又推不出工作区 → 拒
	// （此前静默落到启动根）。输入相对且推不出 → 退回启动根，找不到即报。
	base := newPathBase(t.workRoot, args, "path")
	p.Path = base.read(p.Path)
	if p.Output != "" {
		out, oerr := base.writeNew(p.Output, "output")
		if oerr != nil {
			return "", oerr
		}
		p.Output = out
	}
	if p.To == "xlsx" {
		return t.toExcel(ctx, p)
	}
	if p.To == "docx" {
		return t.toDocx(ctx, p)
	}

	// 转换链不看取消信号（pdftoppm / wpscli / OCR 引擎请求都是整段同步的）：用户按
	// 停止时立即返回，让本轮收尾——否则会话侧死等这个工具，下一条消息一直「排队中」
	// （2026-11-26 实弹：174 页扫描件 OCR 堵到重启）。转换在后台跑完即弃，结果仍进
	// docmd 的进程内缓存，重试同一份可秒回；落盘在下面，取消后不会写文件。
	ch := make(chan fcOutcome, 1)
	go func() {
		if p.AllPages {
			md, total, segments, images, rep, err := convertAllPages(p)
			ch <- fcOutcome{md: md, total: total, images: images, rep: rep, err: err, segments: segments}
			return
		}
		if isPDF && p.Scanned == "true" {
			// 强制按扫描件处理（WPS 在线 OCR → 本地 OCR）：文字层是噪声 / 残缺、
			// 自动判断没认出扫描件时的手动出口。
			md, total, truncated, images, err := convertScannedPDF(p.Path, p.Pages, docmd.DefaultMaxPDFPages, true)
			ch <- fcOutcome{md: md, total: total, truncated: truncated, images: images, err: err}
			return
		}
		md, total, truncated, images, rep, err := convertPreservingImagesReport(p.Path, p.Pages, docmd.DefaultMaxPDFPages)
		ch <- fcOutcome{md: md, total: total, truncated: truncated, images: images, rep: rep, err: err}
	}()
	var r fcOutcome
	select {
	case r = <-ch:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	md, total, truncated, images, rep, err := r.md, r.total, r.truncated, r.images, r.rep, r.err
	if err != nil {
		switch {
		case strings.Contains(err.Error(), "不支持的文件格式"):
			return "", fmt.Errorf("%v", err)
		case errors.Is(err, os.ErrNotExist) || os.IsNotExist(err):
			return "", fmt.Errorf("源文件不存在: %s（%v）", p.Path, err)
		case strings.Contains(err.Error(), "文字层无法解码"):
			// 自写提取只认得到乱码（子集字体缺字体映射），本机 WPS 与 OCR 都没接住：
			// 如实报失败，不把乱码落盘（2026-11-24 实弹：233 页报告转出 17 万替换字符却报成功）。
			return "", fmt.Errorf("%v", err)
		default:
			return "", fmt.Errorf("%v", err)
		}
	}
	if isPDF && docmd.LooksLikeRawPDFDump(md) {
		// 转换器把原始字节当正文返回的指纹（2026-11-30 实弹：68 页扫描件转出 7MB
		// 乱码、回执 ok）。宁可如实报失败并指路，也不把几 MB 二进制交给模型。
		return "", fmt.Errorf("%s", "扫描件 PDF 没有可用的文字层，本次只读出了原始字节，已丢弃。"+
			"取数请用 to=xlsx（清单 / 定额表 / 报价单，扫描件走 WPS 在线识别，可加 scanned=true），要正文用 to=md 加 scanned=true")
	}
	// 页数说明：截断 / 分段都在文件头尾放醒目标记（此前只在正文末尾夹一行小字）。
	var topNote, endNote string
	switch {
	case truncated:
		note := fcPageNote(total, docmd.DefaultMaxPDFPages)
		topNote = "> ⚠️ **本文档不完整**：" + note + "\n\n"
		endNote = "\n\n---\n\n> [!WARNING]\n> **转换在第 " + strconv.Itoa(docmd.DefaultMaxPDFPages) + " 页之后截断**：" + note
	case len(r.segments) > 0:
		topNote = fmt.Sprintf("<!-- gaea format_convert：共 %d 页，分 %d 段转换（%s），已全部转换 -->\n\n",
			total, len(r.segments), strings.Join(r.segments, "、"))
	}
	md = fmt.Sprintf("# 文档转换: %s\n\n%s%s%s\n\n---\n*由 gaea format_convert 转换*", filepath.Base(p.Path), topNote, md, endNote)

	// 回执的页数一行：总页数 / 本次处理了哪几页 / 缺了哪几页。
	pageLine := ""
	if isPDF {
		switch {
		case truncated:
			pageLine = fmt.Sprintf("；页数：共 %d 页，⚠ 只转换了第 1–%d 页，缺第 %d–%d 页（续转 pages=%d-%d，或 all_pages=true）",
				total, docmd.DefaultMaxPDFPages, docmd.DefaultMaxPDFPages+1, total, docmd.DefaultMaxPDFPages+1, total)
		case len(r.segments) > 0:
			pageLine = fmt.Sprintf("；页数：共 %d 页，分 %d 段转换（%s），已全部转换", total, len(r.segments), strings.Join(r.segments, "、"))
		case strings.TrimSpace(p.Pages) != "":
			pageLine = fmt.Sprintf("；页数：共 %d 页，本次 pages=%s", total, p.Pages)
		default:
			pageLine = fmt.Sprintf("；页数：共 %d 页（全部）", total)
		}
	}

	if p.Output != "" {
		// 自动创建输出文件的父目录，与 write_file 行为一致；否则输出路径
		// 指向不存在的目录时 os.WriteFile 会失败，导致“没有生成文件”。
		if dir := filepath.Dir(p.Output); dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o755); err != nil {
				return "", fmt.Errorf("创建输出目录失败: %v", err)
			}
		}
		assetDir := ""
		var imgRefs []docmd.ImageRef
		var sourcesNote string
		var skippedNote string
		if p.PreserveImages {
			assetDir = formatConvertAssetDir(p.Output)
			var externalized int
			var skippedImgs []docmd.SkippedImage
			md, externalized, imgRefs, skippedImgs, err = docmd.ExternalizeDataImages(md, filepath.Dir(p.Output), assetDir)
			if err != nil {
				return "", fmt.Errorf("保存文档图片失败: %v", err)
			}
			images = externalized
			skippedNote = skippedImagesNote(skippedImgs)
		} else if strings.Contains(md, "](data:image/") {
			// 落盘但不保图：产物只留文字（2026-11-28 黄甲反馈）。此前 base64 原样内嵌
			// 进落盘的 md——50MB 的方案转出 53MB，后续读文件单行超 1MB。不落盘返回那条
			// 路一直在剥（见下），这里补齐；要图片走上面的 preserve_images=true。
			images = strings.Count(md, "](data:image/")
			md = docmd.StripDataImages(md)
		}
		if err := os.WriteFile(p.Output, []byte(md), 0o644); err != nil {
			return "", fmt.Errorf("写入输出文件失败: %v", err)
		}
		// 页码溯源 sidecar（fbmy4gi7eu-0）：PDF 源 + preserve_images 时，把每张
		// 外置图（哈希名）与其在源 PDF 里的页码/邻近文本对上，落 -assets/sources
		// .json——图件台账与题注溯源不再逐张人工反查。页码=邻近文本与源 PDF 逐页
		// 文字层的最佳匹配（best-effort：两套提取器的文本有差异，匹配不上如实
		// 留 null），非 PDF 源不出此单。
		// 2026-12-27 审计：原取 docmd.PdfTextLayer 全文再按 \f 切页——其文本以 \n
		// 拼接，恒得 1 页，sources.json 每张图 page 恒 1、回执还报「页码匹配 N/N」；
		// 且 PdfTextLayer 会滤掉无文字页，页号本就错位。改用逐页提取器
		// docmd.PDFPageTexts（pdftotext \f 分页，下标=页码-1，页码口径 1-based）；
		// pdftotext 缺失/失败时 sources.json 照落但 page 全 null，回执如实写
		// 「页码溯源不可用」，不假装成功。
		if p.PreserveImages && len(imgRefs) > 0 && strings.EqualFold(filepath.Ext(p.Path), ".pdf") {
			var rows []fcSourceRow
			if pages, tlErr := fcPDFPageTexts(p.Path); tlErr != nil {
				for _, r := range imgRefs {
					rows = append(rows, fcSourceRow{File: r.File, Context: r.Context})
				}
				sourcesNote = fmt.Sprintf("；页码溯源不可用（%v）——sources.json 已照落，页码全部留空待人工确认", tlErr)
			} else {
				var matched int
				rows, matched = fcSourceRows(imgRefs, pages)
				sourcesNote = fmt.Sprintf("；溯源清单 sources.json（页码匹配 %d/%d）", matched, len(rows))
			}
			if mf, merr := json.MarshalIndent(rows, "", "  "); merr == nil {
				mPath := filepath.Join(assetDir, "sources.json")
				if werr := os.WriteFile(mPath, mf, 0o644); werr != nil {
					sourcesNote = "" // 落盘失败不宣称有清单（原口径：best-effort）
				}
			} else {
				sourcesNote = ""
			}
		}
		// 回执带结构计数：调用方一眼判断产物可用（乱码/空转换的特征是三项全 0）。
		st := docmd.CountStructure(md)
		detail := fmt.Sprintf("已转换并保存为 %s（%d 字）", p.Output, utf8.RuneCountInString(md))
		detail += pageLine
		detail += fmt.Sprintf("；标题 %d / 表格 %d / 图片 %d", st.Headings, st.Tables, st.Images)
		// 无标题 PDF 大纲建议（fbmy4gi7dt-0：545 页实施方案回执「标题 1」，主控
		// 只能自己 Select-String 还原章节结构）：PDF 源标题计数很低时主动指路
		// proposal_save 的 detect_headings——编号形态认标题，主控免手工 grep。
		if st.Headings <= 3 && strings.EqualFold(filepath.Ext(p.Path), ".pdf") {
			detail += "；⚠ 标题计数很低（源 PDF 多半没有井号标题结构）——可用 proposal_save action=detect_headings 按编号形态认标题还原大纲，不必手工 grep"
		}
		if rep != nil {
			detail += "；" + docxStructReport(rep)
		}
		if sourcesNote != "" {
			detail += sourcesNote
		}
		if skippedNote != "" {
			detail += skippedNote
		}
		switch {
		case images > 0 && p.PreserveImages:
			detail += fmt.Sprintf("（保留图片 %d 张到 %s）", images, assetDir)
		case images > 0:
			detail += fmt.Sprintf("（内嵌图片 %d 张未导出，产物只含文字；需要图片请设 preserve_images=true 重转）", images)
		case p.PreserveImages && strings.EqualFold(filepath.Ext(p.Path), ".pdf"):
			detail += "（未抽取到图片：该 PDF 没有内嵌图，或本机没有 WPS、只做了纯文本提取）"
		}
		return detail, nil
	}
	// 不落盘时图片没法交付：去掉 data URI 再回（几百页的 PDF 经 WPS 转换带 108 张图，
	// 原样回给模型是几 MB 的 base64），并在回执里说明怎么要图片。
	if strings.Contains(md, "data:image/") {
		n := strings.Count(md, "](data:image/")
		md = strings.TrimSpace(docmd.StripDataImages(md)) +
			fmt.Sprintf("\n\n---\n*内嵌图片 %d 张未随文本返回；需要图片请给 output 与 preserve_images=true 落成文件*", n)
	}
	if rep != nil && rep.Rebuilt {
		md += "\n\n---\n*" + docxStructReport(rep) + "*"
	}
	if pageLine != "" {
		md += "\n\n---\n*转换回执" + pageLine + "*"
	}
	// 大结果落盘（2026-12-27 造价场自测 fbmy5gvyf5-0：427 页 PDF 不给 output，134 万
	// 字节直接回给模型，被宿主截断后仍灌进来 100 KB+）。超过内联上限就不回正文，
	// 落到会话工作区的 .gaea/work/spill/（推不出工作区落系统临时目录——旁车不往
	// 用户目录里写），只回路径 + 字数 + 结构计数 + 开头预览；要自选落点带 output 重跑。
	if len(md) > formatConvertInlineMaxBytes {
		return t.spillLargeResult(md, p, pageLine, base)
	}
	return md, nil
}

// formatConvertInlineMaxBytes format_convert 不给 output 时内联回给模型的正文上限
// （字节）。read_file 单次输出帽是 96KB、宿主对工具结果另有截断——50KB 以上的正文
// 内联回去了也读不全。
const formatConvertInlineMaxBytes = 50 << 10

// spillLargeResult 不给 output 的大结果：落盘 + 短回执。落不了盘就如实说明并把正文
// 照旧内联（宿主会截断），不装成成功。
func (t *FormatConvertTool) spillLargeResult(md string, p fcInput, pageLine string, base pathBase) (string, error) {
	runes := utf8.RuneCountInString(md)
	st := docmd.CountStructure(md)
	name := fmt.Sprintf("format-convert-%s-%d.md",
		spillSafeName(strings.TrimSuffix(filepath.Base(p.Path), filepath.Ext(p.Path))), time.Now().UnixMilli())
	var dir, where string
	if base.ws != "" {
		dir, where = filepath.Join(base.ws, ".gaea", "work", "spill"), "会话工作区的过程文件目录"
	} else {
		dir, where = filepath.Join(os.TempDir(), "gaea-spill"), "系统临时目录——源文件不在任何工作区内，旁车不往用户目录里写；要留在工作区请带 output=路径 重跑"
	}
	if err := os.MkdirAll(dir, 0o755); err == nil {
		path := filepath.Join(dir, name)
		if err := os.WriteFile(path, []byte(md), 0o644); err == nil {
			preview, lines := spillPreview(md, 30, 200, 2000)
			return fmt.Sprintf("⚠ 转换结果 %d 字（%d 字节）超过内联上限 %d KB，本次没给 output——正文没有回给模型。\n"+
				"已落盘：%s（%s）。\n标题 %d / 表格 %d / 图片 %d%s\n"+
				"接着读：read_file 分页读这个文件；要自选落点：带 output=路径 重跑（同源转换有进程缓存，秒回）。\n\n"+
				"---\n*以下为开头预览（前 %d 行）*\n\n%s",
				runes, len(md), formatConvertInlineMaxBytes>>10, path, where, st.Headings, st.Tables, st.Images, pageLine, lines, preview), nil
		}
	}
	return md + fmt.Sprintf("\n\n---\n*⚠ 结果 %d 字超过内联上限 %d KB，且自动落盘失败（%s 不可写）——正文照旧内联返回、可能被截断；请带 output=路径 重跑*",
		runes, formatConvertInlineMaxBytes>>10, dir), nil
}

// spillPreview 正文开头预览：前 maxLines 行、单行不超过 lineRunes 字、总体不超过
// totalRunes 字。返回预览与实际行数。
func spillPreview(md string, maxLines, lineRunes, totalRunes int) (string, int) {
	var b strings.Builder
	n, used := 0, 0
	for _, line := range strings.Split(md, "\n") {
		r := []rune(line)
		if len(r) > lineRunes {
			line = string(r[:lineRunes]) + "…"
			r = []rune(line)
		}
		if n >= maxLines || (n > 0 && used+len(r)+1 > totalRunes) {
			break
		}
		b.WriteString(line)
		b.WriteByte('\n')
		n++
		used += len(r) + 1
	}
	return strings.TrimRight(b.String(), "\n"), n
}

// spillSafeName 落盘文件名里的源文件名：去掉路径分隔符与 Windows 不许的字符，限长。
func spillSafeName(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r < 0x20 || strings.ContainsRune(`<>:"/\|?*`, r):
			b.WriteByte('_')
		default:
			b.WriteRune(r)
		}
		if b.Len() >= 120 { // 约 40 个汉字
			break
		}
	}
	out := strings.Trim(b.String(), " .")
	if out == "" {
		out = "result"
	}
	return out
}

// skippedImagesNote 不支持格式的跳过汇总一行（fbmya7tohk-0）：preserve_images
// 遇 WDP/EMF 等不再整次失败，回执要点名跳了几张、什么格式。
func skippedImagesNote(skipped []docmd.SkippedImage) string {
	if len(skipped) == 0 {
		return ""
	}
	parts := make([]string, 0, len(skipped))
	total := 0
	for _, s := range skipped {
		parts = append(parts, fmt.Sprintf("%s×%d", s.Kind, s.Count))
		total += s.Count
	}
	return fmt.Sprintf("；⚠ 跳过不支持的图片 %d 张（%s）——这些图未导出，产物对应位置留有注释标记；Word 高清照片(WDP)/矢量图(EMF)不在支持范围，要图请从源文档手工另存或走 PDF 源", total, strings.Join(parts, "、"))
}

// docxStructReport docx 结构完整性指标一行（沿江包1 复盘 P0-2）：直接回答「表格
// 问题是源文档固有的还是转换引入的」——重建路线的输出恒列数一致，源表一致率是
// 脏文档的量化证据。
func docxStructReport(rep *docmd.DocxRebuildReport) string {
	if rep.Rebuilt {
		return fmt.Sprintf("结构体检：表格重建路线——输出列数矛盾 0；源表列数一致率 %.0f%%；合并展开 %d｜目录剔除 %d（域 %d+残表 %d）｜折行重拼 %d 格｜剔空段 %d",
			rep.GridConformanceRate()*100, rep.MergedCells, rep.TocSkipped+rep.CatalogSkipped, rep.TocSkipped, rep.CatalogSkipped, rep.FragmentedCells, rep.EmptyParasDropped)
	}
	return fmt.Sprintf("结构体检：常规转换（源表列数一致率 %.0f%%，%d 行）", rep.GridConformanceRate()*100, rep.GridRows)
}

func formatConvertAssetDir(output string) string {
	ext := filepath.Ext(output)
	stem := strings.TrimSuffix(filepath.Base(output), ext)
	return filepath.Join(filepath.Dir(output), stem+"-assets")
}

// ── to=xlsx：PDF / 图片 → Excel ─────────────────────────────────────

// errExcelOutputWrite Excel 产物搬到目标位置失败（与转换失败分开报）。
var errExcelOutputWrite = errors.New("Excel 产物写入目标位置失败")

// toExcel to=xlsx：PDF / 图片转 Excel 真表格，走本机 WPS（见 docmd/wps_excel.go）。
//
// 取消语义与转 Markdown 一致：用户按停止立即返回。落盘在 save 回调里、先看取消信号，
// 所以取消后不写文件。目标目录在拉起 WPS 之前就建好——转换动辄几分钟，不能到最后才
// 因为目录不存在失败。
func (t *FormatConvertTool) toExcel(ctx context.Context, p fcInput) (string, error) {
	if strings.TrimSpace(p.Output) == "" {
		return "", fmt.Errorf("to=xlsx 需要同时给 output（.xlsx 文件路径）")
	}
	if !strings.EqualFold(filepath.Ext(p.Output), ".xlsx") {
		return "", fmt.Errorf("to=xlsx 的 output 必须是 .xlsx 文件，收到 %s", p.Output)
	}
	if p.PreserveImages {
		return "", fmt.Errorf("preserve_images 只用于转 Markdown，to=xlsx 不需要它")
	}
	st, statErr := os.Stat(p.Path)
	if statErr != nil {
		if errors.Is(statErr, os.ErrNotExist) {
			return "", fmt.Errorf("源文件不存在: %s（%v）", p.Path, statErr)
		}
		return "", fmt.Errorf("读取源文件失败: %v", statErr)
	}
	fromImages := true // 目录 / 图片走 photo2excel；回执里的「页」是图片张数
	switch {
	case st.IsDir():
	case strings.EqualFold(filepath.Ext(p.Path), ".pdf"):
		fromImages = false
	case docmd.IsExcelSourceExt(filepath.Ext(p.Path)):
	default:
		return "", fmt.Errorf("to=xlsx 支持 .pdf、图片（jpg/jpeg/png/bmp/gif/tif/tiff）或装着图片的目录，收到 %s", p.Path)
	}
	if dir := filepath.Dir(p.Output); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "", fmt.Errorf("创建输出目录失败: %v", err)
		}
	}
	aiFix := p.AIFix == nil || *p.AIFix // 默认开：数字保真优先，要快由调用方显式关
	type outcome struct {
		rec docmd.ExcelReceipt
		err error
	}
	ch := make(chan outcome, 1)
	go func() {
		rec, err := convertToExcel(p.Path, docmd.ExcelOptions{
			Pages: p.Pages, Scanned: p.Scanned, AIFix: aiFix, PerPageSheet: p.PerPageSheet,
		}, func(prod string) error {
			if err := ctx.Err(); err != nil {
				return err
			}
			if err := docmd.MoveOrCopyFile(prod, p.Output); err != nil {
				return fmt.Errorf("%w（目标被 Excel / WPS 占用时先关闭它）: %v", errExcelOutputWrite, err)
			}
			return nil
		})
		ch <- outcome{rec, err}
	}()
	var o outcome
	select {
	case o = <-ch:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	if o.err != nil {
		switch {
		case errors.Is(o.err, context.Canceled), errors.Is(o.err, context.DeadlineExceeded):
			return "", o.err
		case errors.Is(o.err, errExcelOutputWrite):
			return "", fmt.Errorf("%v", o.err)
		case strings.Contains(o.err.Error(), "不支持的文件格式"), strings.Contains(o.err.Error(), "目录里没有图片"):
			// 输入不是 to=xlsx 认的类型（含空图片目录）：如实告知不支持，不落盘
			return "", fmt.Errorf("%v", o.err)
		default:
			return "", fmt.Errorf("%v", o.err)
		}
	}
	return formatExcelReceipt(p.Output, fromImages, aiFix, o.rec), nil
}

// formatExcelReceipt to=xlsx 的回执：产物位置、结构计数，以及该抽检的地方。
func formatExcelReceipt(output string, images, aiFix bool, r docmd.ExcelReceipt) string {
	var b strings.Builder
	fmt.Fprintf(&b, "已转换为 Excel：%s（", output)
	switch {
	case images && r.Pages > 1:
		fmt.Fprintf(&b, "%d 张图片，", r.Pages)
	case !images && r.Pages > 0:
		fmt.Fprintf(&b, "%d 页，", r.Pages)
	}
	fmt.Fprintf(&b, "耗时 %s）\n工作表 %d 个，共 %d 行、最宽 %d 列；非空格子 %d（数字格 %d",
		r.Elapsed.Round(time.Second), r.Sheets, r.Rows, r.MaxCols, r.Cells, r.Numbers)
	if r.NumberText > 0 {
		fmt.Fprintf(&b, "，另有 %d 格数字以文本保存——定额编码、多级序号，前导零保留", r.NumberText)
	}
	b.WriteString("）")
	if r.OnlineOCR {
		if aiFix {
			b.WriteString("\n经 WPS 在线识别（AI 修复开）：数字须对照原件抽检")
		} else {
			b.WriteString("\n经 WPS 在线识别（未开 AI 修复，实测约 5% 数字格会丢改）：只能要快，不能直接取数，数字须对照原件逐个核对")
		}
	}
	if r.SuspectCount > 0 {
		fmt.Fprintf(&b, "\n疑似缺格 %d 行（%s", r.SuspectCount, strings.Join(r.Suspects, "、"))
		if r.SuspectCount > len(r.Suspects) {
			fmt.Fprintf(&b, " 等")
		}
		b.WriteString("）：这些行的数字列是空的——在线识别实测会漏掉工程量为 1 的格子，请对照原件核对")
	}
	// 质量门（fbmy8n7ltf-0 轻量版，白天裁决同意）：空工作表与疑似重复行两道
	// 确定性告警——在线识别对空白/极淡页产出空表、对密集表格偶发同内容行连发，
	// 都属「产物不可直接采信」的信号。
	if len(r.EmptySheets) > 0 {
		fmt.Fprintf(&b, "\n〔质量门〕空工作表 %d 个（%s）——这些页大概率没转出内容（空白/极淡页或识别失败），对照原件确认是否漏转", len(r.EmptySheets), strings.Join(r.EmptySheets, "、"))
	}
	if r.DupRows >= 8 {
		fmt.Fprintf(&b, "\n〔质量门〕疑似重复行 %d 处（与紧邻上一行形态完全相同的数据行）——OCR 幻觉的常见形态是同内容行连发，对照原件核对这些行", r.DupRows)
	}
	return b.String()
}

// ── to=docx：PDF → Word ─────────────────────────────────────────────

// errDocxOutputWrite Word 产物搬到目标位置失败（与转换失败分开报）。
var errDocxOutputWrite = errors.New("Word 产物写入目标位置失败")

// toDocx to=docx：PDF 转 Word 文档，走本机 WPS pdf2word（见 docmd/wps_docx.go）。
//
// 这是录方案库的 PDF 源的正路第一站：PDF 直接转 Markdown 表格会散架（包1技术标复盘
// 实测列数矛盾 42 块），先转 Word 交用户修正格式，修正后的 docx 再走转 Markdown 录入。
// 取消语义与 to=xlsx 一致：用户按停止立即返回，取消后不落盘。
func (t *FormatConvertTool) toDocx(ctx context.Context, p fcInput) (string, error) {
	if strings.TrimSpace(p.Output) == "" {
		return "", fmt.Errorf("to=docx 需要同时给 output（.docx 文件路径）")
	}
	if !strings.EqualFold(filepath.Ext(p.Output), ".docx") {
		return "", fmt.Errorf("to=docx 的 output 必须是 .docx 文件，收到 %s", p.Output)
	}
	if p.PreserveImages {
		return "", fmt.Errorf("preserve_images 只用于转 Markdown，to=docx 不需要它")
	}
	st, statErr := os.Stat(p.Path)
	if statErr != nil {
		if errors.Is(statErr, os.ErrNotExist) {
			return "", fmt.Errorf("源文件不存在: %s（%v）", p.Path, statErr)
		}
		return "", fmt.Errorf("读取源文件失败: %v", statErr)
	}
	if !st.IsDir() && !strings.EqualFold(filepath.Ext(p.Path), ".pdf") {
		return "", fmt.Errorf("to=docx 只收 .pdf（docx/pptx 源直接走转 Markdown 即可），收到 %s", p.Path)
	}
	if dir := filepath.Dir(p.Output); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return "", fmt.Errorf("创建输出目录失败: %v", err)
		}
	}
	type outcome struct {
		rec docmd.DocxReceipt
		err error
	}
	ch := make(chan outcome, 1)
	go func() {
		rec, err := convertToDocx(p.Path, docmd.DocxOptions{Pages: p.Pages, Scanned: p.Scanned}, func(prod string) error {
			if err := ctx.Err(); err != nil {
				return err
			}
			if err := docmd.MoveOrCopyFile(prod, p.Output); err != nil {
				return fmt.Errorf("%w（目标被 Word / WPS 占用时先关闭它）: %v", errDocxOutputWrite, err)
			}
			return nil
		})
		ch <- outcome{rec, err}
	}()
	var o outcome
	select {
	case o = <-ch:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	if o.err != nil {
		switch {
		case errors.Is(o.err, context.Canceled), errors.Is(o.err, context.DeadlineExceeded):
			return "", o.err
		case errors.Is(o.err, errDocxOutputWrite):
			return "", fmt.Errorf("%v", o.err)
		case strings.Contains(o.err.Error(), "不支持的文件格式"):
			return "", fmt.Errorf("%v", o.err)
		default:
			return "", fmt.Errorf("%v", o.err)
		}
	}
	return formatDocxReceipt(p.Output, o.rec), nil
}

// formatDocxReceipt to=docx 的回执：产物位置、路线，以及机器转 Word 必须人工修正的
// 三类结构缺陷（包1技术标复盘 §2.1 的实证清单——不提醒，调用方会把「转出成功」当
// 「格式可录」，带病入库）。
func formatDocxReceipt(output string, r docmd.DocxReceipt) string {
	var b strings.Builder
	fmt.Fprintf(&b, "已转换为 Word：%s（", output)
	if r.Pages > 0 {
		fmt.Fprintf(&b, "%d 页，", r.Pages)
	}
	fmt.Fprintf(&b, "耗时 %s）", r.Elapsed.Round(time.Second))
	if r.OnlineOCR {
		b.WriteString("\n扫描件走 WPS 在线识别：文字与表格均须对照原件核对")
	}
	b.WriteString(`
机器转换的 Word 有三类结构性缺陷几乎必然存在，录方案库前必须先人工修正（在 Word/WPS 里逐项过）：
1. 表格——单元格内每个折行是独立段落，连词被切断；合并单元格全部丢失；跨页续表被切成多块。重点把断行并回单元格、恢复合并表头、接回续表；
2. 垂直居中夹出的空段落——表格里成片的空白格，删干净；
3. 目录域与章节目录表没有目录标记——会被当正文录入，删掉或标注。
修正完成并经用户确认后，以这份 docx 为源文件走 format_convert 转 Markdown 再 proposal_save 录入；不要绕回 PDF 直转。`)
	return b.String()
}
