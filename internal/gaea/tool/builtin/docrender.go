package builtin

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/gaea/gaea/internal/docmd"
	"github.com/gaea/gaea/internal/gaea/tool"
	"github.com/gaea/gaea/internal/office/anchor"
)

func init() { tool.RegisterBuiltin(docRender{}) }

// docRender 只读渲染工具（F2 蒸馏刀，对话档 X2 裁决的交汇点）：把文档
// 渲染为页 PNG 供视觉验收/识图消费——渲染与评审分离、渲染工具只读化，
// 「只读评审员」不再为渲染弹权限卡（此前 bash 跑 soffice/pdftoppm 属
// 写操作默认 ask，评审弹卡产品不可接受）。
//
// 产物落工作区 .gaea/renders/：PDF 中间件按内容 revision 缓存（同
// revision 不重复 soffice），页 PNG 每次现渲（png 便宜，且 dpi/页区间
// 是调用参数）。目录只负责隔离，不入证据链（derived 档语义，父指针
// 归属属 F1 相位）。
type docRender struct{ workDir string }

func (docRender) Name() string { return "doc_render" }

func (docRender) Description() string {
	return "把文档渲染成页 PNG（只读，不修改原文件）：docx/pptx/xlsx/pdf 经 LibreOffice+poppler 渲染，返回 PNG 路径列表供 vision 工具/视觉验收使用，并返回 total_pages（文档总页数——核对页数直接用它，勿另写脚本）。回执带 page_index（每页开头文字摘要——按内容选页直接查索引，不必逐页 vision 猜；扫描件无文字层时无此项）。pages 支持 \"3\" 或 \"2-5\"（1-based 连续区间）。需要本机已装 LibreOffice 与 poppler，未装会如实报错。"
}

func (docRender) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "path":{"type":"string","description":"文档路径（相对工作区或绝对）：docx/pptx/xlsx/pdf"},
  "pages":{"type":"string","description":"可选页区间：\"3\" 或 \"2-5\"（1-based 含端点），缺省渲染全部页"},
  "dpi":{"type":"integer","description":"可选渲染分辨率，缺省 110（视觉验收够用，越高越慢）"}
},
"required":["path"]
}`)
}

// ReadOnly 渲染不落任何用户文件（产物在 .gaea/renders 工具自管目录），
// 权限面按只读放行——这是 F2 的存在理由。
func (docRender) ReadOnly() bool { return true }

func (d docRender) ReadTarget(args json.RawMessage) (string, bool) {
	var p struct {
		Path string `json:"path"`
	}
	if err := json.Unmarshal(args, &p); err != nil || strings.TrimSpace(p.Path) == "" {
		return "", false
	}
	return resolveIn(d.workDir, p.Path), true
}

func (docRender) CompactDescription() string     { return compactDesc["doc_render"] }
func (docRender) CompactSchema() json.RawMessage { return compactSchema["doc_render"] }

var renderableExts = map[string]bool{
	".docx": true, ".pptx": true, ".xlsx": true, ".pdf": true,
	".doc": true, ".ppt": true, ".xls": true, ".odt": true, ".ods": true, ".odp": true,
}

var rePageSpan = regexp.MustCompile(`^(\d+)(?:-(\d+))?$`)

func (d docRender) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path  string `json:"path"`
		Pages string `json:"pages"`
		DPI   int    `json:"dpi"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	src := resolveIn(d.workDir, p.Path)
	ext := strings.ToLower(filepath.Ext(src))
	if !renderableExts[ext] {
		return "", fmt.Errorf("不支持的格式 %q（支持 docx/pptx/xlsx/pdf 及 odf 系）", ext)
	}
	raw, err := os.ReadFile(src)
	if err != nil {
		return "", fmt.Errorf("读取文档失败: %w%s", err, posixStylePathHint(p.Path))
	}
	rev := anchor.Rev1(raw)

	first, last := 0, 0
	if sp := strings.TrimSpace(p.Pages); sp != "" {
		m := rePageSpan.FindStringSubmatch(sp)
		if m == nil {
			return "", fmt.Errorf("pages 只支持连续区间 \"3\" 或 \"2-5\"（1-based 含端点），不支持逗号列表")
		}
		first, _ = strconv.Atoi(m[1])
		last = first
		if m[2] != "" {
			last, _ = strconv.Atoi(m[2])
		}
		if first < 1 || last < first {
			return "", fmt.Errorf("pages 区间无效: %q", sp)
		}
	}

	rendersDir := filepath.Join(d.workDir, ".gaea", "renders")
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

	dpi := p.DPI
	if dpi <= 0 {
		dpi = 110
	}
	pagesDir := filepath.Join(rendersDir, stem)
	if err := os.MkdirAll(pagesDir, 0o755); err != nil {
		return "", fmt.Errorf("创建页目录失败: %w", err)
	}
	pngs, err := docmd.RenderPDFPageRange(ctx, pdfPath, filepath.Join(pagesDir, "page"), dpi, first, last)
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
		"pdf":   pdfPath,
		"rev":   rev,
		"dpi":   dpi,
		"count": len(pngs),
	}
	// 回执瘦身（2026-11-21 复盘 B8：未传 pages 的 195 页方案一次回近 200 条
	// 路径刷屏）。全档渲染且页数>8 只列首尾页+目录；指定 pages=有意逐页，
	// 全列不变。
	if first == 0 && len(pngs) > 8 {
		resp["pages"] = []string{pngs[0], pngs[len(pngs)-1]}
		resp["pages_dir"] = pagesDir
		resp["vision"] = fmt.Sprintf("全档 %d 页已渲染，此处只列首尾页；全部页图在 pages_dir（pdftoppm 命名 page-N.png，位数随总页数补零，先列目录取名）。逐页核对按序 vision", len(pngs))
	} else {
		resp["pages"] = pngs
		resp["vision"] = "用 vision 工具读取以上 PNG（image_path 逐张）"
	}
	if total > 0 {
		resp["total_pages"] = total
	} else {
		resp["note"] = "total_pages 未知（本机无 pdfinfo 且指定了页区间）；不传 pages 全档渲染即可得总页数"
	}
	// 每页内容索引（2026-12-09 反馈 fb1796284340323875500-3：vision 核对页码
	// 靠猜，一次任务多烧 2~3 次调用）。pdftotext 可用且文档有文字层时给每页
	// 开头摘要；扫描件无文字层则省略，不阻断渲染交付。
	if idx := docRenderPageIndex(pdfPath); idx != nil {
		resp["page_index"] = idx
	}
	out, _ := json.Marshal(resp)
	return string(out), nil
}

// docRenderPageIndex doc_render 回执的 page_index：pdftotext 逐页文本取每页
// 开头 48 字（空白归一）。扫描件（无文字层）或 pdftotext 不可用时返回 nil；
// 页码恒为 1-based 全档页号，与 PNG 命名 page-N.png 对齐。
func docRenderPageIndex(pdfPath string) []map[string]any {
	pages, err := docmd.PDFPageTexts(pdfPath)
	if err != nil || len(pages) == 0 || len(pages) > 400 {
		return nil
	}
	idx := make([]map[string]any, 0, len(pages))
	hasText := false
	for i, pg := range pages {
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
