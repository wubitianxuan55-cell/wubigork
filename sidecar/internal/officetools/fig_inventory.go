// fig_inventory.go — 图件台账生成/核验（2026-12-26 夜间自进化批，fbmy4gi7fd-0 /
// fbmy4dr4fm-0 / fbmy4dr4x2-0 / fbmy4drjkn-0 四条合并）：扫描章节 md 的图题注与
// ![](路径) 图引用，产出图件台账——编号 / 名称 / 首见位置 / 从各章节目录出发的
// 引用相对路径 / 文件存在性 / 像素尺寸（PNG IHDR、JPEG SOF 段）。此前子代理逐张
// 手工反查（preserve_images 导出的哈希文件名对不上题注、插图前要二次 glob 确认、
// 落纸 ppi 无读数），一个工具并掉四条诉求。台账以 Markdown 表格回执返回，md 模式
// 只读，要落盘由模型用文件工具自行写。2027-01-02 反馈批（fbmyab70ca-0）加
// mode=docx_media：.docx 不转 md、直接读包盘内嵌媒体（见 fig_inventory_docx.go）。
package officetools

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

type FigInventoryTool struct{ workRoot string }

func NewFigInventoryTool(workRoot string) *FigInventoryTool {
	return &FigInventoryTool{workRoot: workRoot}
}

func (FigInventoryTool) Name() string { return "fig_inventory" }

func (FigInventoryTool) Description() string {
	return "图件台账生成/核验：扫描章节 md 的图题注（图X-Y 名称）与 ![](路径) 图引用，逐图产出台账——编号、名称、首见位置、从各章节目录出发的引用相对路径、文件存在性、像素尺寸（PNG/JPEG）。并行分章写作的插图核验就用它：插图前先查台账确认图已落盘可引、交稿前跑一遍核对每个题注都有真图、哈希文件名与题注的对应关系一眼看清。paths 传多章=合并台账（同图多章引用会归到同一行并列出各章引用）。mode=docx_media 换个吃法：paths 全为 .docx 时直接读包盘点内嵌媒体——逐个正文内联图按文档序一行（媒体/格式/原始像素/显示尺寸cm/真ppi/所在标题路径/前后文/前后题注/SHA256 前 12 位/被正文引用次数/段内图数，>1 即图组），并列出未被正文引用的媒体（页眉/页脚引用者标注，没被任何部件引用的标「未使用」）；可选 match_dir 同源比对（PNG/JPEG/GIF 按 9×8 dHash，汉明距离≤10 记同源）、export_dir 导出原图并落 ledger.csv/ledger.json（此参数会写盘）、section 只导出/只列标题路径命中该前缀的图。EMF/WMF/WDP/TIFF 像素记「矢量/未知」，显示尺寸照给。缺省（不传 mode）走 md 台账；不传 export_dir 时纯只读，不经模型。"
}

func (FigInventoryTool) Schema() json.RawMessage {
	return json.RawMessage(`{
"type":"object",
"properties":{
  "paths":{"type":"array","items":{"type":"string"},"description":"章节 md 路径（mode=docx_media 时为 .docx 路径，建议绝对路径）；与 path 至少给一个。相对路径只在带 workspace 或同调用有能推出会话工作区的绝对路径时按会话工作区解析"},
  "path":{"type":"string","description":"单文件路径（.md 或 mode=docx_media 时的 .docx）；与 paths 至少给一个"},
  "workspace":{"type":"string","description":"可选：会话工作目录的绝对路径——相对路径用它作锚"},
  "mode":{"type":"string","enum":["md","docx_media"],"description":"台账模式：md（缺省）=扫章节 md 的题注与 ![]() 图引用；docx_media=paths 全为 .docx，直接读包盘点内嵌媒体（逐个正文内联图一行 + 未被正文引用的媒体单列）"},
  "match_dir":{"type":"string","description":"可选（docx_media）：同源图库目录（一层，不递归）——对 PNG/JPEG/GIF 内嵌图按 9×8 dHash 比对，汉明距离≤10 记同源，标「有高清同源（源 N×M）/ 仅缩略图 / 无同源」；不可解码格式标「格式不支持比对」"},
  "export_dir":{"type":"string","description":"可选（docx_media）：导出目录——正文引用的原图写到 <export_dir>/media/<序号>_<原文件名>，同目录落 ledger.csv 与 ledger.json；给了这个参数会写盘"},
  "section":{"type":"string","description":"可选（docx_media）：标题路径前缀——给了就只导出、只列所在标题路径以它为前缀的图"}
},
"required":[]
}`)
}

// ReadOnly 缺省路径（md 台账 / docx_media 不带 export_dir）纯只读，但 export_dir
// 会按调用方指定目录落盘（2027-01-02 反馈批 fbmyab70ca-0）——只读标注按「能写」
// 的保守口径给，宿主权限面不把它当零副作用工具。
func (FigInventoryTool) ReadOnly() bool { return false }

// figEntry 台账一行：一个图题注。
type figEntry struct {
	no       string   // 图5-1（归一）
	name     string   // 题注名称
	file     string   // 首见章节基名
	line     int      // 首见行
	refs     []string // 各章引用（相对该章目录的路径串）
	missing  int      // 引用中不存在的个数
	found    int      // 引用中存在的个数
	w, h     int      // 首个存在文件的像素尺寸（0=未知格式/无引用）
	unknownF bool     // 有引用但格式不支持读尺寸
}

// reFigCaption 图题注（行首，容忍引用块前缀）；reFigRef md 图片引用。
var (
	reFigCaption = regexp.MustCompile(`^(?:>\s*)?图\s*([0-9]+(?:[-–—][0-9]+)*[A-Za-z]?)\s+(.*)$`)
	reFigRef     = regexp.MustCompile(`!\[[^\]]*\]\(([^)]+)\)`)
)

func (t FigInventoryTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	var p struct {
		Path      string   `json:"path"`
		Paths     []string `json:"paths,omitempty"`
		Workspace string   `json:"workspace,omitempty"`
		Mode      string   `json:"mode,omitempty"`
		MatchDir  string   `json:"match_dir,omitempty"`
		ExportDir string   `json:"export_dir,omitempty"`
		Section   string   `json:"section,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("fig_inventory 参数解析失败: %w", err)
	}
	base := newPathBase(t.workRoot, args, "path", "paths")
	var srcs []string
	if strings.TrimSpace(p.Path) != "" {
		srcs = append(srcs, p.Path)
	}
	srcs = append(srcs, p.Paths...)
	if len(srcs) == 0 {
		return "", fmt.Errorf("path 与 paths 至少给一个")
	}
	// mode=docx_media：直接读 docx 包盘内嵌媒体（见 fig_inventory_docx.go）；
	// 缺省 md 走下面的章节 md 台账，行为与此前逐字相同。
	mode := strings.TrimSpace(p.Mode)
	if mode == "" {
		mode = "md"
	}
	switch mode {
	case "docx_media":
		return t.executeDocxMedia(base, srcs, p.MatchDir, p.ExportDir, p.Section)
	case "md":
	default:
		return "", fmt.Errorf("mode 只支持 md（缺省，章节 md 图引台账）或 docx_media（docx 内嵌媒体盘点），收到 %q", p.Mode)
	}
	type loaded struct{ name, dir, text string }
	var files []loaded
	for _, f := range srcs {
		src := base.read(f)
		ext := strings.ToLower(filepath.Ext(src))
		if ext != ".md" && ext != ".markdown" && ext != ".txt" && ext != ".docx" {
			return "", fmt.Errorf("暂支持 md/markdown/txt/docx（收到 %q）", ext)
		}
		text, err := mdvLoadText(src)
		if err != nil {
			return "", err
		}
		files = append(files, loaded{name: filepath.Base(src), dir: filepath.Dir(src), text: text})
	}

	// 逐文件收集题注与图引用；引用解析为绝对路径并核算存在性与像素。
	type refInfo struct {
		rel    string // 相对章节目录的引用串
		abs    string
		exists bool
		w, h   int
		fmtOK  bool
	}
	captions := map[string]*figEntry{} // 归一编号 → 行（跨章同号并入一行、列多章引用）
	order := []*figEntry{}
	orphan := map[string][]string{} // 未挂题注的图引用 → 所在章节
	for _, lf := range files {
		lines := strings.Split(strings.ReplaceAll(lf.text, "\r\n", "\n"), "\n")
		// 2026-12-27 审计：原只认上方最近题注（lastCap）——`![流程](fig.png)` 在上、
		// `图10-1 应急响应流程图` 在下的排版整行失配。改双向取最近题注：同距离取
		// 上方（题注在图下是常见排版，两个方向都不偏袒时按原主方向优先）。
		type capAt struct {
			line int // 0-based 行号
			e    *figEntry
		}
		var caps []capAt
		for i, ln := range lines {
			trimmed := strings.TrimSpace(ln)
			if m := reFigCaption.FindStringSubmatch(trimmed); m != nil {
				no := mdvNormNum(m[1])
				key := "图" + no
				e := captions[key]
				if e == nil {
					e = &figEntry{no: "图" + no, name: strings.TrimSpace(m[2]), file: lf.name, line: i + 1}
					captions[key] = e
					order = append(order, e)
				}
				caps = append(caps, capAt{line: i, e: e})
			}
		}
		nearestCap := func(i int) *figEntry {
			var best *figEntry
			bestDist := -1
			for _, c := range caps {
				d := i - c.line
				if d < 0 {
					d = -d
				}
				// 严格更近才替换：同距离保留先见者（行号小=上方）。
				if best == nil || d < bestDist {
					best, bestDist = c.e, d
				}
			}
			return best
		}
		for i, ln := range lines {
			trimmed := strings.TrimSpace(ln)
			for _, m := range reFigRef.FindAllStringSubmatch(trimmed, -1) {
				// 2026-12-27 审计：与 md_validate 的 images 检查同一套解析（剥 title / 角括号 /
				// URL 解码）——此前 `![流程](fig.png "图10-1 流程图")` 连 title 一起当路径
				// 去 stat，必判「缺」，e.refs 里还留一串带引号的脏引用。
				ref := mdvParseImageRefTarget(m[1])
				if ref == "" || strings.HasPrefix(ref, "http://") || strings.HasPrefix(ref, "https://") || strings.HasPrefix(ref, "data:") {
					continue
				}
				abs := ref
				if !filepath.IsAbs(abs) {
					abs = filepath.Join(lf.dir, ref)
				}
				ri := refInfo{rel: ref, abs: abs}
				if st, err := os.Stat(abs); err == nil && !st.IsDir() {
					ri.exists = true
					ri.w, ri.h, ri.fmtOK = imageDims(abs)
				}
				e := nearestCap(i)
				if e == nil {
					// 全文件没有任何题注：真孤儿（原「只认上方最近题注」时题注上方
					// 的引用也会落到这里，双向语义下只有无题注文件才判未挂）。
					orphan[abs] = append(orphan[abs], lf.name)
					continue
				}
				if rel, err := filepath.Rel(lf.dir, abs); err == nil {
					e.refs = append(e.refs, filepath.ToSlash(rel))
				} else {
					e.refs = append(e.refs, filepath.ToSlash(abs))
				}
				if ri.exists {
					e.found++
					if e.w == 0 && ri.fmtOK {
						e.w, e.h = ri.w, ri.h
					}
					if !ri.fmtOK {
						e.unknownF = true
					}
				} else {
					e.missing++
				}
			}
		}
	}

	var b strings.Builder
	totalRefs, missing := 0, 0
	fmt.Fprintf(&b, "图件台账：%d 个图题注 / %d 个章节文件\n\n", len(order), len(files))
	b.WriteString("| 题注 | 名称 | 首见 | 引用路径（相对章节目录） | 存在 | 像素 |\n| --- | --- | --- | --- | --- | --- |\n")
	for _, e := range order {
		totalRefs += len(e.refs)
		missing += e.missing
		exist := "—"
		if len(e.refs) > 0 {
			exist = fmt.Sprintf("%d/%d", e.found, len(e.refs))
			if e.missing > 0 {
				exist += "（缺 " + strconv.Itoa(e.missing) + "）"
			}
		}
		px := "—"
		if e.w > 0 {
			px = fmt.Sprintf("%d×%d", e.w, e.h)
		} else if e.unknownF {
			px = "未知格式"
		}
		fmt.Fprintf(&b, "| %s | %s | %s L%d | %s | %s | %s |\n",
			e.no, e.name, e.file, e.line, strings.Join(e.refs, "<br>"), exist, px)
	}
	b.WriteString("\n")
	if missing > 0 {
		fmt.Fprintf(&b, "⚠ %d 处引用指向不存在的文件（插图未落盘就引了——先落图，或删引用）。\n", missing)
	}
	for k, v := range orphan {
		fmt.Fprintf(&b, "未挂题注的图引用：%s（出现在 %s）——图在文里但没有对应图题注，补题注或核对引用。\n", k, strings.Join(v, "、"))
	}
	if missing == 0 && len(orphan) == 0 {
		b.WriteString("核验通过：每个图题注都有真实文件，引用全部落盘。\n")
	}
	return b.String(), nil
}

// imageDims 读图片像素尺寸：PNG 读 IHDR（定长头），JPEG 扫 SOF0/1/2 段；其余
// 格式返回 fmtOK=false（svg/gif/bmp 暂不支持，台账写「未知格式」）。
func imageDims(path string) (w, h int, ok bool) {
	b, err := os.ReadFile(path)
	if err != nil {
		return 0, 0, false
	}
	if len(b) >= 24 && b[0] == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G' {
		return int(binary.BigEndian.Uint32(b[16:20])), int(binary.BigEndian.Uint32(b[20:24])), true
	}
	if len(b) >= 4 && b[0] == 0xFF && b[1] == 0xD8 {
		for i := 2; i+9 < len(b); {
			if b[i] != 0xFF {
				i++
				continue
			}
			marker := b[i+1]
			if marker == 0xD8 || marker == 0x01 || (marker >= 0xD0 && marker <= 0xD9) {
				i += 2
				continue
			}
			segLen := int(binary.BigEndian.Uint16(b[i+2 : i+4]))
			if (marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) || (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF) {
				if i+9 <= len(b) {
					h = int(binary.BigEndian.Uint16(b[i+5 : i+7]))
					w = int(binary.BigEndian.Uint16(b[i+7 : i+9]))
					return w, h, true
				}
				return 0, 0, false
			}
			i += 2 + segLen
		}
	}
	return 0, 0, false
}
