// docrender.go — doc_render（文档渲染为页 PNG，只读）的旁车移植。
//
// V4 源：internal/gaea/tool/builtin/docrender.go（F2 蒸馏刀：渲染与评审分离、
// 渲染工具只读化）。逐字移植；缝：builtin 壳 → officetools 四件套、resolveIn→
// resolvePath、posixStylePathHint 随迁。产物落工作区 .gaea/renders/：PDF 中间
// 件按内容 revision 缓存（anchor.Rev1，同 revision 不重复 soffice），页 PNG
// 每次现渲。目录只负责隔离，不入证据链（derived 档语义）。
package officetools

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"gaea-sidecar/internal/anchor"
	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/wspath"
)

// DocRenderTool doc_render 只读渲染入口。
type DocRenderTool struct {
	workRoot string
}

// NewDocRenderTool 构造。
func NewDocRenderTool(workRoot string) *DocRenderTool {
	return &DocRenderTool{workRoot: workRoot}
}

// Name 工具名。
func (t *DocRenderTool) Name() string { return "doc_render" }

// Description 与 V4 逐字一致。
func (t *DocRenderTool) Description() string {
	return "把文档渲染成页 PNG（只读，不修改原文件）：docx/pptx/xlsx/pdf 经 LibreOffice+poppler 渲染，返回 PNG 路径列表（会话侧识图/视觉验收按路径逐张读取即可），并返回 total_pages（文档总页数——核对页数直接用它，勿另写脚本）。回执带 page_index（每页开头文字摘要——按内容选页直接查索引，不必逐页识图猜；扫描件无文字层时无此项）。pages 支持 \"3\" 或 \"2-5\"（1-based 连续区间）。需要本机已装 LibreOffice 与 poppler，未装会如实报错。path 支持工作区相对路径或绝对路径（建议绝对路径）。"
}

// Schema 入参 JSON Schema（V4 内容一致）。
func (t *DocRenderTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"文档路径（建议绝对路径）：docx/pptx/xlsx/pdf。相对路径只在带 workspace、或本次调用有能推出会话工作区的绝对路径参数时才按会话工作区解析，否则按旁车启动根解析（通常找不到）"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——path 写相对路径时用它作锚"},
  "pages":{"type":"string","description":"可选页区间：\"3\" / \"2-5\" / \"1-3,10,46\"（1-based 含端点，逗号分段），缺省渲染全部页"},
  "dpi":{"type":"integer","description":"可选渲染分辨率，缺省 110，最高 400（视觉验收够用，越高越慢；超过 400 按 400 处理并在回执注明）"}
},
"required":["path"]
}`)
}

// docRenderDefaultDPI / docRenderMaxDPI 渲染分辨率的缺省与上限（口径与 schema
// 一致；2026-12-27 工具自测反馈：dpi=401 此前既不拒也不钳，回执原样回 401）。
const (
	docRenderDefaultDPI = 110
	docRenderMaxDPI     = 400
)

var renderableExts = map[string]bool{
	".docx": true, ".pptx": true, ".xlsx": true, ".pdf": true,
	".doc": true, ".ppt": true, ".xls": true, ".odt": true, ".ods": true, ".odp": true,
}

// 渲染入口的接缝（测试堵住外呼并核对分派；生产直连 docmd）。清页口径
// （2026-12-26 审计 A4）：多段逐段清、单段区间只清区间、全档不预清——只有
// RenderPDFPageRange（本工具不再用它，longdocs 等调用方保留整目录清语义）。
var (
	renderSegmentsFn = docmd.RenderPDFPageSegments
	renderBoundedFn  = docmd.RenderPDFPageBounded
	renderAllFn      = docmd.RenderPDFPagesAll
)

var rePageSpan = regexp.MustCompile(`^(\d+)(?:-(\d+))?$`)

// parsePageSegments 解析 pages 参数："3" / "2-5" / "1-3,10,46" → 区间列表
// （1-based 含端点）。空串 = 全档渲染，返回 nil。
func parsePageSegments(sp string) ([][2]int, error) {
	sp = strings.TrimSpace(sp)
	if sp == "" {
		return nil, nil
	}
	var segs [][2]int
	for _, part := range strings.Split(sp, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		m := rePageSpan.FindStringSubmatch(part)
		if m == nil {
			return nil, fmt.Errorf("pages 只支持 \"3\" / \"2-5\" / \"1-3,10,46\"（1-based 含端点，逗号分段），收到 %q", part)
		}
		first, _ := strconv.Atoi(m[1])
		last := first
		if m[2] != "" {
			last, _ = strconv.Atoi(m[2])
		}
		if first < 1 || last < first {
			return nil, fmt.Errorf("pages 区间无效: %q", sp)
		}
		segs = append(segs, [2]int{first, last})
	}
	return segs, nil
}

// docRenderRendersDir 渲染产物目录：文档所在的工作区（wspath.InferWorkspace）下的
// .gaea/renders；文档不在任何工作区内（散件）退回启动根 boot。
func docRenderRendersDir(src, boot string) string {
	ws := wspath.InferWorkspace(src)
	if ws == "" {
		ws = boot
	}
	return filepath.Join(ws, ".gaea", "renders")
}

// posixStylePathHint V4 builtin 同款（/d/... bash 方言提示）。
func posixStylePathHint(p string) string {
	if strings.HasPrefix(strings.TrimSpace(p), "/") {
		return "（提示：/d/... 是 bash 的 POSIX 写法，本工具不认——传 Windows 盘符绝对路径 D:\\...\\文件.md（正斜杠 D:/ 亦可）或工作区相对路径）"
	}
	return ""
}

// Execute 与 V4 逐字一致。
func (t *DocRenderTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path  string `json:"path"`
		Pages string `json:"pages"`
		DPI   int    `json:"dpi"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	// 路径锚（2026-12-24 太化南厂基坑支护实测反馈 1.1）：相对 path 只认显式 workspace
	// （doc_render 没有别的路径参数可自证）；推不出退回启动根，找不到即报并说明。
	pb := newPathBase(t.workRoot, args)
	src := pb.read(p.Path)
	ext := strings.ToLower(filepath.Ext(src))
	if !renderableExts[ext] {
		return "", fmt.Errorf("不支持的格式 %q（支持 docx/pptx/xlsx/pdf 及 odf 系）", ext)
	}
	raw, err := os.ReadFile(src)
	if err != nil {
		return "", fmt.Errorf("读取文档失败: %w%s%s", err, posixStylePathHint(p.Path), pb.noAnchorNote(p.Path))
	}
	rev := anchor.Rev1(raw)

	// pages 多段（V5 修订 2026-12-23 丰宁 2632 反馈 E2）："1-3,10,46" 一次调用
	// 渲染不连续页——此前只收连续区间，并行调用还会互踩（渲染前清空共享 rev
	// 目录的全部旧页，先前页面文件 not found）。现在按段渲染、只清本请求区间。
	segs, serr := parsePageSegments(p.Pages)
	if serr != nil {
		return "", serr
	}
	first, last := 0, 0
	for _, s := range segs {
		if first == 0 || s[0] < first {
			first = s[0]
		}
		if s[1] > last {
			last = s[1]
		}
	}

	// 渲染产物跟随文档所在的工作区（<会话工作区>/.gaea/renders/，用户侧直接可取）——
	// 此前恒落启动根 C:\AI\Gaea\.gaea\renders，会话工作区里看不到（同一反馈 8）。
	rendersDir := docRenderRendersDir(src, t.workRoot)
	if err := os.MkdirAll(rendersDir, 0o755); err != nil {
		return "", fmt.Errorf("创建渲染目录失败: %w", err)
	}
	base := strings.TrimSuffix(filepath.Base(src), ext)
	stem := base + "-" + rev[:8]

	pdfPath := src
	if ext != ".pdf" {
		cached := filepath.Join(rendersDir, stem+".pdf")
		if _, err := os.Stat(cached); err != nil {
			if err := docmd.ConvertToPdfFile(src, cached); err != nil {
				return "", fmt.Errorf("文档转 PDF 失败（视觉验收需本机 LibreOffice）: %w", err)
			}
		}
		pdfPath = cached
	}

	// dpi 越界钳制（2026-12-27 工具自测反馈）：超上限此前静默放行，pdftoppm
	// 按 401dpi 真渲、回执也写 401——描述与实现脱节。现在钳到上限并在回执
	// clamp_notes 明示 from→to；≤0 走缺省不算钳制、不提示。
	var clampNotes []string
	dpi := p.DPI
	if dpi <= 0 {
		dpi = docRenderDefaultDPI
	} else if dpi > docRenderMaxDPI {
		clampNotes = append(clampNotes, fmt.Sprintf("⚠ 参数已钳制：dpi %d→%d", dpi, docRenderMaxDPI))
		dpi = docRenderMaxDPI
	}
	pagesDir := filepath.Join(rendersDir, stem)
	if err := os.MkdirAll(pagesDir, 0o755); err != nil {
		return "", fmt.Errorf("创建页目录失败: %w", err)
	}
	var pngs []string
	switch {
	case len(segs) > 1:
		pngs, err = renderSegmentsFn(ctx, pdfPath, filepath.Join(pagesDir, "page"), dpi, segs)
	case len(segs) == 1:
		// 单段连续区间：只清请求区间旧页（整目录清会误删并行/连发的别的
		// 区间调用刚渲出的页，2026-12-26 审计 A4——E2 修复只覆盖了多段）。
		pngs, err = renderBoundedFn(ctx, pdfPath, filepath.Join(pagesDir, "page"), dpi, segs[0][0], segs[0][1])
	default:
		// 全档：不预清整目录，渲染完只删超出本次产出页数的旧页（同上）。
		pngs, err = renderAllFn(ctx, pdfPath, filepath.Join(pagesDir, "page"), dpi)
	}
	if err != nil {
		return "", fmt.Errorf("渲染页 PNG 失败（需本机 poppler/pdftoppm）: %w", err)
	}
	if len(pngs) == 0 {
		return "", fmt.Errorf("渲染产出 0 页（文档可能为空或页区间超范围）")
	}
	// total_pages（实测反馈②：验证页数此前只能现搭脚本）。pdfinfo 可用时
	// 恒准（含区间渲染）；不可用时仅全档渲染可推（len(pngs) 即总页数），
	// 区间渲染省略字段并在 note 说明取法。
	total, perr := docmd.PDFPageCount(pdfPath)
	if perr != nil {
		total = 0 // 页数查询失败不阻断渲染交付，降级省略字段
	}
	if total == 0 && first == 0 {
		total = len(pngs)
	}
	resp := map[string]any{
		"pdf":         pdfPath,
		"source":      src,
		"renders_dir": rendersDir,
		"rev":         rev,
		"dpi":         dpi,
		"count":       len(pngs),
	}
	// 回执瘦身（2026-11-21 复盘 B8：未传 pages 的 195 页方案一次回近 200 条
	// 路径刷屏）。全档渲染且页数>8 只列首尾页+目录；指定 pages=有意逐页，
	// 全列不变。
	if first == 0 && len(pngs) > 8 {
		resp["pages"] = []string{pngs[0], pngs[len(pngs)-1]}
		resp["pages_dir"] = pagesDir
		resp["vision"] = fmt.Sprintf("全档 %d 页已渲染，此处只列首尾页；全部页图在 pages_dir（pdftoppm 命名 page-N.png，位数随总页数补零，先列目录取名）。逐页核对按序读图", len(pngs))
	} else {
		resp["pages"] = pngs
		resp["vision"] = "按以上 PNG 路径逐张读取（image_path）"
	}
	if total > 0 {
		resp["total_pages"] = total
	} else {
		resp["note"] = "total_pages 未知（本机无 pdfinfo 且指定了页区间）；不传 pages 全档渲染即可得总页数"
	}
	if len(clampNotes) > 0 {
		resp["clamp_notes"] = clampNotes
	}
	// 每页内容索引（2026-12-09 反馈 fb1796284340323875500-3：vision 核对页码
	// 靠猜，一次任务多烧 2~3 次调用）。pdftotext 可用且文档有文字层时给每页
	// 开头摘要；扫描件无文字层则省略，不阻断渲染交付。
	// 指定 pages 时索引只列所选页（2026-12-29 fbmy8hiwi8-0 / fbmy8pyp4e-0：
	// 322 页手册抽样渲 2 页，整簿索引 3 万+字符挤占上下文，无增量收益）。
	if idx := docRenderPageIndex(pdfPath, segs); idx != nil {
		if first != 0 {
			resp["page_index_note"] = "page_index 只列本次所选页（页码仍是全档页号）；要整簿索引不带 pages 重调一次"
		}
		resp["page_index"] = idx
	}
	out, _ := json.Marshal(resp)
	return string(out), nil
}

// docRenderPageIndex doc_render 回执的 page_index：pdftotext 逐页文本取每页
// 开头 48 字（空白归一）。扫描件（无文字层）或 pdftotext 不可用时返回 nil；
// 页码恒为 1-based 全档页号，与 PNG 命名 page-N.png 对齐。segs 非空时只产
// 所选页的条目（fbmy8hiwi8-0：指定 pages 抽样渲染不需要整簿索引）。
func docRenderPageIndex(pdfPath string, segs [][2]int) []map[string]any {
	pages, err := docmd.PDFPageTexts(pdfPath)
	if err != nil || len(pages) == 0 || len(pages) > 400 {
		return nil
	}
	idx := make([]map[string]any, 0, len(pages))
	hasText := false
	for i, pg := range pages {
		if len(segs) > 0 && !pageInSegments(i+1, segs) {
			continue
		}
		fields := strings.Fields(pg)
		if len(fields) == 0 {
			idx = append(idx, map[string]any{"page": i + 1, "head": ""}) // 空白页保号
			continue
		}
		hasText = true
		head := strings.Join(fields, " ")
		runes := []rune(head)
		if len(runes) > 48 {
			head = string(runes[:48]) + "…"
		}
		idx = append(idx, map[string]any{"page": i + 1, "head": head})
	}
	if !hasText {
		return nil
	}
	return idx
}

// pageInSegments 报告 1-based 页号是否落在任一 pages 区间内（含端点）。
func pageInSegments(page int, segs [][2]int) bool {
	for _, s := range segs {
		if page >= s[0] && page <= s[1] {
			return true
		}
	}
	return false
}
