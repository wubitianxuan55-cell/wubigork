// fig_inventory_docx.go — fig_inventory 的 mode=docx_media 半边（2027-01-02 反馈批
// fbmyab70ca-0）：不转 md、直接读 docx 包（archive/zip + encoding/xml），逐个正文
// 内联图（wp:inline）按文档序出一行台账——媒体 / 格式 / 原始像素 / 显示尺寸 cm
// （wp:extent ÷360000）/ 真 ppi（像素 ÷ 落纸英寸）/ 所在标题路径（Heading1~5、
// 中文稿数字样式 id、outlineLvl 三路识别，标题栈拼接）/ 前后非空段上下文（各 ≤24
// 字）/ 前后最近题注（前后 3 段内找 图X-Y / 表X-Y）/ SHA256 前 12 位 / 同媒体被
// 正文引用次数 / 段内图数（>1=图组）；另列未被正文引用的媒体（页眉 / 页脚引用者
// 标注，没被任何部件引用的标「未使用」）。match_dir 给了做 9×8 dHash 同源比对；
// export_dir 给了导原图并落 ledger.csv / ledger.json；section 给了只导出、只列
// 标题路径命中该前缀的图。像素读取：PNG/JPEG/GIF 走 image.DecodeConfig，WebP/BMP
// 手写头解析（WebP 不可解码只取宽高），EMF/WMF/WDP/TIFF 记「矢量/未知」。全部
// 只读（除 export_dir 的落盘）。
package officetools

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"image"
	"image/color"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"math"
	"math/bits"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// dxFig 台账一行：一个正文内联图。
type dxFig struct {
	seq       int    // 全调用统一序号（跨 docx 连续，导出文件名用它保证不撞）
	docxName  string // 来源 docx 基名
	docxPath  string
	media     string // zip 内路径（word/media/x.png）；关系缺失时=rId，外链时=目标
	format    string
	w, h      int    // 原始像素（读不出=0）
	decodable bool   // PNG/JPEG/GIF（dHash 可比对）
	mediaOK   bool   // 媒体文件在包里
	mediaNote string // 非 mediaOK 时的说明（关系缺失/外链/缺失）
	cx, cy    int64  // wp:extent，EMU
	heading   string // 标题路径（> 连接）
	prevCtx   string
	nextCtx   string
	capBefore string
	capAfter  string
	sha12     string
	refs      int // 同媒体被正文引用次数
	paraImgs  int // 所在段落内图片数
	match     string
	data      []byte
	exported  string // 导出后的相对路径（media/<名>）；未导出为空
}

// dxImgRef 一条 wp:inline 图引用。
type dxImgRef struct {
	rid     string // r:embed / r:link 的关系 id
	ridLink bool   // true=r:link（外链图）
	cx, cy  int64  // wp:extent，EMU
}

// dxPara document.xml 的一个段落（表格内段落按文档序一并算）。
type dxPara struct {
	text    string // 全部 w:t 拼接
	style   string // w:pStyle 的 val
	outline int    // w:outlineLvl 的 val（-1=无）
	imgs    []dxImgRef
}

// dxRel 一条 .rels 关系。
type dxRel struct {
	target   string
	external bool // TargetMode="External"
}

// dxMatchCand match_dir 里的一个候选源图。
type dxMatchCand struct {
	rel  string // 相对 match_dir 的路径
	w, h int
	bits uint64 // 9×8 dHash
}

// dxLedgerRow ledger.json 的一行（字段同表格列，键用 snake_case 便于程序读）。
type dxLedgerRow struct {
	Seq           int    `json:"seq"`
	Docx          string `json:"docx"`
	Media         string `json:"media"`
	Format        string `json:"format"`
	Pixels        string `json:"pixels"`
	Width         int    `json:"width,omitempty"`
	Height        int    `json:"height,omitempty"`
	DisplayCm     string `json:"display_cm"`
	PPI           string `json:"ppi"`
	HeadingPath   string `json:"heading_path"`
	PrevContext   string `json:"prev_context"`
	NextContext   string `json:"next_context"`
	CaptionBefore string `json:"caption_before"`
	CaptionAfter  string `json:"caption_after"`
	SHA12         string `json:"sha256_12"`
	BodyRefs      int    `json:"body_refs"`
	ParaImages    int    `json:"para_images"`
	Group         bool   `json:"group"`
	Match         string `json:"match"`
	Exported      string `json:"exported,omitempty"`
}

// dxLedgerHeaders ledger.csv 表头（与回执 Markdown 表各列一致）。
var dxLedgerHeaders = []string{"序", "来源", "媒体", "格式", "原始像素", "显示尺寸cm", "真ppi", "标题路径", "前文", "后文", "前题注", "后题注", "SHA256", "引用", "段内图数", "同源比对"}

// reDxCaption docx 段落里的题注（行首 图X-Y / 表X-Y，容忍全角破折号）。
var reDxCaption = regexp.MustCompile(`^\s*(图|表)\s*([0-9]+(?:[-–—][0-9]+)*[A-Za-z]?)`)

// executeDocxMedia mode=docx_media 的主入口。
func (t FigInventoryTool) executeDocxMedia(base pathBase, srcs []string, matchDirRaw, exportDirRaw, section string) (string, error) {
	// match_dir：给了才做同源比对；候选先算好（一层，不递归）。
	var cands []dxMatchCand
	if strings.TrimSpace(matchDirRaw) != "" {
		matchDir := base.read(matchDirRaw)
		st, err := os.Stat(matchDir)
		if err != nil {
			return "", fmt.Errorf("match_dir 读取失败: %w", err)
		}
		if !st.IsDir() {
			return "", fmt.Errorf("match_dir 不是目录: %s", matchDir)
		}
		if cands, err = dxLoadMatchDir(matchDir); err != nil {
			return "", err
		}
	}
	// export_dir：相对路径必须有工作区锚（writeNew 的人话报错）。
	exportDir := ""
	if strings.TrimSpace(exportDirRaw) != "" {
		d, err := base.writeNew(exportDirRaw, "export_dir")
		if err != nil {
			return "", err
		}
		exportDir = d
	}

	seq := 0
	var figs []dxFig
	type unrefRow struct{ cells []string }
	var unref []unrefRow
	for _, src := range srcs {
		ext := strings.ToLower(filepath.Ext(src))
		if ext != ".docx" {
			return "", fmt.Errorf("mode=docx_media 只接受 .docx（收到 %s）：%s——md 章节的图引台账请去掉 mode 参数或传 mode=\"md\"", ext, src)
		}
		data, err := os.ReadFile(src)
		if err != nil {
			return "", fmt.Errorf("读取 %s 失败: %w", src, err)
		}
		zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil {
			return "", fmt.Errorf("%s 不是有效的 docx 包（zip 打不开）: %v", src, err)
		}
		z := &dxZip{r: zr, cache: map[string][]byte{}}
		docXML, err := z.read("word/document.xml")
		if err != nil {
			return "", fmt.Errorf("%s 不是有效的 docx 包（%v）", src, err)
		}
		paras, err := dxParseDocumentXML(docXML)
		if err != nil {
			return "", err
		}
		docRels := map[string]dxRel{}
		if rb, rerr := z.read("word/_rels/document.xml.rels"); rerr == nil {
			docRels = dxParseRels(rb)
		}

		// 正文引用计数（同媒体被引用次数）。
		used := map[string]int{}
		for _, p := range paras {
			for _, im := range p.imgs {
				rel, ok := docRels[im.rid]
				if !ok || rel.external {
					continue
				}
				used[dxRelZipPath("word", rel.target)]++
			}
		}

		// 逐段出图行（标题栈随段落推进）。
		var head [5]string
		isCap := make([]bool, len(paras))
		capLabel := make([]string, len(paras))
		for i, p := range paras {
			if m := reDxCaption.FindStringSubmatch(p.text); m != nil {
				isCap[i] = true
				capLabel[i] = m[1] + strings.NewReplacer("–", "-", "—", "-").Replace(m[2])
			}
		}
		for i, p := range paras {
			if lvl := dxHeadingLevel(p); lvl >= 1 {
				head[lvl-1] = strings.TrimSpace(p.text)
				for j := lvl; j < 5; j++ {
					head[j] = ""
				}
			}
			if len(p.imgs) == 0 {
				continue
			}
			prevCtx, nextCtx := dxContext(paras, i)
			capB, capA := dxCaptionsAround(isCap, capLabel, i)
			for _, im := range p.imgs {
				seq++
				f := dxFig{
					seq: seq, docxName: filepath.Base(src), docxPath: src,
					cx: im.cx, cy: im.cy,
					heading: dxHeadPath(head), prevCtx: prevCtx, nextCtx: nextCtx,
					capBefore: capB, capAfter: capA, paraImgs: len(p.imgs),
				}
				rel, ok := docRels[im.rid]
				switch {
				case !ok:
					f.media, f.format, f.mediaNote = im.rid, "关系缺失", "关系缺失"
				case rel.external:
					f.media, f.format, f.mediaNote = rel.target, "外链", "外链"
				default:
					zp := dxRelZipPath("word", rel.target)
					f.media = zp
					f.refs = used[zp]
					if mb, rerr := z.read(zp); rerr == nil {
						f.data = mb
						f.mediaOK = true
						f.w, f.h, f.format, f.decodable = dxMediaMeta(mb, zp)
						sum := sha256.Sum256(mb)
						f.sha12 = hex.EncodeToString(sum[:])[:12]
					} else {
						f.format, f.mediaNote = "缺失", "缺失"
					}
				}
				figs = append(figs, f)
			}
		}

		// 未被正文引用的媒体（页眉 / 页脚引用者标注；都没有=未使用）。
		leftover := map[string]bool{}
		sizes := map[string]uint64{}
		for _, fe := range zr.File {
			if fe.FileInfo().IsDir() {
				continue
			}
			if strings.HasPrefix(fe.Name, "word/media/") {
				leftover[fe.Name] = true
				sizes[fe.Name] = fe.UncompressedSize64
			}
		}
		for zp := range used {
			delete(leftover, zp)
		}
		names := make([]string, 0, len(leftover))
		for n := range leftover {
			names = append(names, n)
		}
		sort.Strings(names)
		for _, name := range names {
			format, px := "未知", "—"
			if b, rerr := z.read(name); rerr == nil {
				w, h, fmtName, _ := dxMediaMeta(b, name)
				format = fmtName
				if w > 0 && h > 0 {
					px = fmt.Sprintf("%d×%d", w, h)
				} else {
					px = "矢量/未知"
				}
			}
			refBy := dxPartRefs(z, name)
			refCell := "未使用"
			if len(refBy) > 0 {
				refCell = strings.Join(refBy, "、")
			}
			unref = append(unref, unrefRow{cells: []string{dxCell(name), dxCell(format), px, strconv.FormatUint(sizes[name], 10), dxCell(refCell)}})
		}
	}

	// 同源比对（match_dir 给了才算）。
	if len(cands) > 0 || strings.TrimSpace(matchDirRaw) != "" {
		for i := range figs {
			figs[i].match = dxMatchLabel(&figs[i], cands)
		}
	}

	// section 过滤：只列（也只导出）标题路径命中前缀的图。
	section = strings.TrimSpace(section)
	if section != "" {
		kept := figs[:0]
		for _, f := range figs {
			if strings.HasPrefix(f.heading, section) {
				kept = append(kept, f)
			}
		}
		figs = kept
	}

	// 导出：原图 + ledger.csv / ledger.json。
	exported := 0
	if exportDir != "" {
		var err error
		if exported, err = dxExport(figs, exportDir); err != nil {
			return "", err
		}
	}

	// 回执：Markdown 表 + 提示句（与 md 半边同款形态）。
	var b strings.Builder
	groupFigs := 0
	for _, f := range figs {
		if f.paraImgs > 1 {
			groupFigs++
		}
	}
	fmt.Fprintf(&b, "图件台账（docx 内嵌媒体）：%d 个 docx / 正文内联图 %d 张", len(srcs), len(figs))
	if groupFigs > 0 {
		fmt.Fprintf(&b, "（图组 %d 张）", groupFigs)
	}
	fmt.Fprintf(&b, "；未被正文引用的媒体 %d 件\n", len(unref))
	if section != "" {
		fmt.Fprintf(&b, "（按 section=%s 只列标题路径命中前缀的图）\n", section)
	}
	if len(figs) > 0 {
		b.WriteString("\n| " + strings.Join(dxLedgerHeaders, " | ") + " |\n")
		b.WriteString("|" + strings.Repeat(" --- |", len(dxLedgerHeaders)) + "\n")
		for i := range figs {
			cells := dxFigCells(&figs[i])
			b.WriteString("| " + strings.Join(cells, " | ") + " |\n")
		}
	} else {
		b.WriteString("\n没找到正文内联图（docx 里没有 wp:inline 图）。\n")
	}
	if len(unref) > 0 {
		b.WriteString("\n未被正文引用的媒体：\n\n| 文件 | 格式 | 原始像素 | 字节 | 引用者 |\n| --- | --- | --- | --- | --- |\n")
		for _, r := range unref {
			b.WriteString("| " + strings.Join(r.cells, " | ") + " |\n")
		}
	}
	b.WriteString("\n")
	bad := 0
	for i := range figs {
		if !figs[i].mediaOK {
			bad++
		}
	}
	if bad > 0 {
		fmt.Fprintf(&b, "⚠ %d 张内联图的媒体没落到包内文件（关系缺失 / 外链 / 缺失），见台账行——核对排版导出或重新插图。\n", bad)
	}
	if len(unref) > 0 {
		fmt.Fprintf(&b, "⚠ %d 件媒体未被正文引用——页眉 / 页脚引用属正常；「未使用」件确认无用后可在瘦身时清理。\n", len(unref))
	}
	if exportDir != "" {
		fmt.Fprintf(&b, "已导出 %d 张原图到 %s（media/ 子目录），台账 ledger.csv / ledger.json 同目录。\n", exported, exportDir)
	}
	if bad == 0 && len(unref) == 0 && len(figs) > 0 {
		b.WriteString("核验通过：正文内联图的媒体全部在包内、读取齐全，无未引用件。\n")
	}
	return b.String(), nil
}

// dxFigCells 台账行（回执表与 ledger.csv 共用，列序对齐 dxLedgerHeaders）。
func dxFigCells(f *dxFig) []string {
	px := "矢量/未知"
	if f.w > 0 && f.h > 0 {
		px = fmt.Sprintf("%d×%d", f.w, f.h)
	} else if !f.mediaOK {
		px = "—"
	}
	format := f.format
	if format == "" {
		format = "未知"
	}
	disp, ppi := "—", "—"
	if f.cx > 0 && f.cy > 0 {
		disp = fmt.Sprintf("%.2f×%.2f", float64(f.cx)/360000, float64(f.cy)/360000)
		if f.w > 0 && f.h > 0 {
			iw, ih := float64(f.cx)/914400, float64(f.cy)/914400
			if iw > 0 && ih > 0 {
				ppi = fmt.Sprintf("%.1f×%.1f", float64(f.w)/iw, float64(f.h)/ih)
			}
		}
	}
	sha := f.sha12
	if sha == "" {
		sha = "—"
	}
	group := strconv.Itoa(f.paraImgs)
	if f.paraImgs > 1 {
		group = fmt.Sprintf("%d（图组）", f.paraImgs)
	}
	match := f.match
	if match == "" {
		match = "—"
	}
	heading := f.heading
	if heading == "" {
		heading = "—" // 首个标题之前的图（封面区等）
	}
	return []string{
		strconv.Itoa(f.seq), f.docxName, dxCell(f.media), dxCell(format), px, disp, ppi,
		dxCell(heading), dxCell(f.prevCtx), dxCell(f.nextCtx),
		dxCell(f.capBefore), dxCell(f.capAfter), sha,
		strconv.Itoa(f.refs), group, match,
	}
}

// dxCell 单元格净化：文档文本里可能出现竖线，先换成全角，别把表割裂。
func dxCell(s string) string {
	return strings.ReplaceAll(s, "|", "｜")
}

// dxExport 导出正文引用的原图 + ledger.csv / ledger.json。返回导出张数。
func dxExport(figs []dxFig, exportDir string) (int, error) {
	mediaDir := filepath.Join(exportDir, "media")
	if err := os.MkdirAll(mediaDir, 0o755); err != nil {
		return 0, fmt.Errorf("创建导出目录失败: %w", err)
	}
	exported := 0
	for i := range figs {
		if !figs[i].mediaOK {
			continue
		}
		name := fmt.Sprintf("%d_%s", figs[i].seq, path.Base(filepath.ToSlash(figs[i].media)))
		if err := os.WriteFile(filepath.Join(mediaDir, name), figs[i].data, 0o644); err != nil {
			return exported, fmt.Errorf("写出 %s 失败: %w", name, err)
		}
		figs[i].exported = "media/" + name
		exported++
	}
	// ledger.csv（UTF-8 带 BOM，Excel 直开不乱码）。
	cf, err := os.Create(filepath.Join(exportDir, "ledger.csv"))
	if err != nil {
		return exported, fmt.Errorf("创建 ledger.csv 失败: %w", err)
	}
	if _, err := cf.Write([]byte{0xEF, 0xBB, 0xBF}); err != nil {
		cf.Close()
		return exported, err
	}
	cw := csv.NewWriter(cf)
	if err := cw.Write(dxLedgerHeaders); err != nil {
		cf.Close()
		return exported, err
	}
	for i := range figs {
		if err := cw.Write(dxFigCells(&figs[i])); err != nil {
			cf.Close()
			return exported, err
		}
	}
	cw.Flush()
	if err := cw.Error(); err != nil {
		cf.Close()
		return exported, err
	}
	if err := cf.Close(); err != nil {
		return exported, err
	}
	// ledger.json（字段同表格列）。
	rows := make([]dxLedgerRow, 0, len(figs))
	for i := range figs {
		f := &figs[i]
		px := "矢量/未知"
		if f.w > 0 && f.h > 0 {
			px = fmt.Sprintf("%d×%d", f.w, f.h)
		} else if !f.mediaOK {
			px = "—"
		}
		disp, ppi := "—", "—"
		if f.cx > 0 && f.cy > 0 {
			disp = fmt.Sprintf("%.2f×%.2f", float64(f.cx)/360000, float64(f.cy)/360000)
			if f.w > 0 && f.h > 0 {
				iw, ih := float64(f.cx)/914400, float64(f.cy)/914400
				if iw > 0 && ih > 0 {
					ppi = fmt.Sprintf("%.1f×%.1f", float64(f.w)/iw, float64(f.h)/ih)
				}
			}
		}
		rows = append(rows, dxLedgerRow{
			Seq: f.seq, Docx: f.docxName, Media: f.media, Format: f.format,
			Pixels: px, Width: f.w, Height: f.h, DisplayCm: disp, PPI: ppi,
			HeadingPath: f.heading, PrevContext: f.prevCtx, NextContext: f.nextCtx,
			CaptionBefore: f.capBefore, CaptionAfter: f.capAfter, SHA12: f.sha12,
			BodyRefs: f.refs, ParaImages: f.paraImgs, Group: f.paraImgs > 1,
			Match: f.match, Exported: f.exported,
		})
	}
	jb, err := json.MarshalIndent(rows, "", "  ")
	if err != nil {
		return exported, err
	}
	if err := os.WriteFile(filepath.Join(exportDir, "ledger.json"), jb, 0o644); err != nil {
		return exported, fmt.Errorf("写出 ledger.json 失败: %w", err)
	}
	return exported, nil
}

// dxZip docx 包内文件读取（带缓存；media 一次读入，像素 / SHA / 导出共用）。
type dxZip struct {
	r     *zip.Reader
	cache map[string][]byte
}

func (z *dxZip) read(name string) ([]byte, error) {
	if b, ok := z.cache[name]; ok {
		return b, nil
	}
	var fe *zip.File
	for _, f := range z.r.File {
		if f.Name == name {
			fe = f
			break
		}
	}
	if fe == nil {
		return nil, fmt.Errorf("包里没有 %s", name)
	}
	// 解压上限（编排会话审查补，2027-01-02）：媒体整件读进内存做像素 / SHA / 导出，
	// 坏包或谎报尺寸的条目不许把旁车内存吃穿——单条目 1 GiB 封顶，超了按人话拒。
	const dxMaxEntryBytes = 1 << 30
	if fe.UncompressedSize64 > dxMaxEntryBytes {
		return nil, fmt.Errorf("包内 %s 解压后 %d 字节，超过单件上限 %d 字节（疑为坏包或压缩炸弹）", name, fe.UncompressedSize64, dxMaxEntryBytes)
	}
	rc, err := fe.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	b, err := io.ReadAll(io.LimitReader(rc, dxMaxEntryBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > dxMaxEntryBytes {
		return nil, fmt.Errorf("包内 %s 实际解压量超过单件上限 %d 字节（头部尺寸与实际不符，疑为压缩炸弹）", name, dxMaxEntryBytes)
	}
	z.cache[name] = b
	return b, nil
}

// dxNsW wordprocessingml 命名空间（w: 元素；strict/transitional 两个 IRI 都认）。
func dxNsW(space string) bool { return strings.Contains(space, "wordprocessingml") }

// dxAttr 按本地名取属性（OOXML 各前缀的 IRI 不同，Local 足够定位）。
func dxAttr(se *xml.StartElement, local string) string {
	for _, a := range se.Attr {
		if a.Name.Local == local {
			return a.Value
		}
	}
	return ""
}

func dxAttrI64(se *xml.StartElement, local string) int64 {
	v := dxAttr(se, local)
	if v == "" {
		return 0
	}
	n, _ := strconv.ParseInt(v, 10, 64)
	return n
}

// dxParseDocumentXML 流式扫 document.xml：段落（含表格内）、段落文本、标题样式
// /outlineLvl、wp:inline 图（extent + r:embed/r:link）。wp:anchor 浮动图不算
// （方案口径：只盘正文内联图）。
func dxParseDocumentXML(data []byte) ([]dxPara, error) {
	dec := xml.NewDecoder(bytes.NewReader(data))
	dec.Strict = false
	var paras []dxPara
	cur := -1
	var pstack []int
	inT := false
	var pending *dxImgRef
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("解析 word/document.xml 失败: %w", err)
		}
		switch tt := tok.(type) {
		case xml.StartElement:
			loc, space := tt.Name.Local, tt.Name.Space
			switch {
			case loc == "p" && dxNsW(space):
				// w:p 可嵌在文本框 w:txbxContent 里，用栈记住外层段。
				if cur >= 0 {
					pstack = append(pstack, cur)
				}
				paras = append(paras, dxPara{outline: -1})
				cur = len(paras) - 1
			case cur < 0:
				// 段外杂项
			case loc == "pStyle" && dxNsW(space):
				paras[cur].style = dxAttr(&tt, "val")
			case loc == "outlineLvl" && dxNsW(space):
				if v := dxAttr(&tt, "val"); v != "" {
					if n, e := strconv.Atoi(v); e == nil {
						paras[cur].outline = n
					}
				}
			case loc == "t" && dxNsW(space):
				inT = true
			case loc == "inline":
				pending = &dxImgRef{}
			case loc == "extent" && pending != nil:
				pending.cx = dxAttrI64(&tt, "cx")
				pending.cy = dxAttrI64(&tt, "cy")
			case loc == "blip" && pending != nil:
				if v := dxAttr(&tt, "embed"); v != "" {
					pending.rid = v
				} else if v := dxAttr(&tt, "link"); v != "" {
					pending.rid = v
					pending.ridLink = true
				}
			}
		case xml.CharData:
			if inT && cur >= 0 {
				paras[cur].text += string(tt)
			}
		case xml.EndElement:
			loc, space := tt.Name.Local, tt.Name.Space
			if loc == "t" && dxNsW(space) {
				inT = false
			}
			if loc == "inline" {
				if cur >= 0 && pending != nil && pending.rid != "" {
					paras[cur].imgs = append(paras[cur].imgs, *pending)
				}
				pending = nil
			}
			if loc == "p" && dxNsW(space) {
				if n := len(pstack); n > 0 {
					cur = pstack[n-1]
					pstack = pstack[:n-1]
				} else {
					cur = -1
				}
			}
		}
	}
	return paras, nil
}

// dxHeadingLevel 段落的标题级别（0=非标题）：styleId Heading1~5（大小写不敏感）
// / 中文稿的数字样式 id "1"~"5" / 直接 outlineLvl（0 基 → 级别 +1）。
func dxHeadingLevel(p dxPara) int {
	s := p.style
	for i := 1; i <= 5; i++ {
		n := strconv.Itoa(i)
		if s == "Heading"+n || strings.EqualFold(s, "heading "+n) || s == n {
			return i
		}
	}
	if p.outline >= 0 {
		return p.outline + 1
	}
	return 0
}

// dxHeadPath 标题栈 → 路径（「 > 」连接）。
func dxHeadPath(head [5]string) string {
	var parts []string
	for _, s := range head {
		if s != "" {
			parts = append(parts, s)
		}
	}
	return strings.Join(parts, " > ")
}

// dxContext 前后最近非空段（各截 24 字；没有=—）。
func dxContext(paras []dxPara, i int) (string, string) {
	prev, next := "—", "—"
	for j := i - 1; j >= 0; j-- {
		if s := strings.TrimSpace(paras[j].text); s != "" {
			prev = dxCtxClip(s)
			break
		}
	}
	for j := i + 1; j < len(paras); j++ {
		if s := strings.TrimSpace(paras[j].text); s != "" {
			next = dxCtxClip(s)
			break
		}
	}
	return prev, next
}

// dxCtxClip 按 rune 截 24 字。
func dxCtxClip(s string) string {
	r := []rune(s)
	if len(r) > 24 {
		r = r[:24]
	}
	return string(r)
}

// dxCaptionsAround 前后最近题注：各自在前后 3 个段落内找，没有=—。
func dxCaptionsAround(isCap []bool, labels []string, i int) (string, string) {
	before, after := "—", "—"
	for d := 1; d <= 3; d++ {
		j := i - d
		if j < 0 {
			break
		}
		if isCap[j] {
			before = labels[j]
			break
		}
	}
	for d := 1; d <= 3; d++ {
		j := i + d
		if j >= len(isCap) {
			break
		}
		if isCap[j] {
			after = labels[j]
			break
		}
	}
	return before, after
}

// dxParseRels 解析 .rels（Relationship Id/Target/TargetMode）。
func dxParseRels(data []byte) map[string]dxRel {
	out := map[string]dxRel{}
	dec := xml.NewDecoder(bytes.NewReader(data))
	dec.Strict = false
	for {
		tok, err := dec.Token()
		if err != nil {
			break
		}
		if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "Relationship" {
			id, tgt := dxAttr(&se, "Id"), dxAttr(&se, "Target")
			if id == "" || tgt == "" {
				continue
			}
			r := dxRel{target: tgt}
			if strings.EqualFold(dxAttr(&se, "TargetMode"), "External") {
				r.external = true
			}
			out[id] = r
		}
	}
	return out
}

// dxRelZipPath .rels 的 Target（相对部件所在目录）→ zip 内路径。
func dxRelZipPath(baseDir, target string) string {
	t := strings.ReplaceAll(target, "\\", "/")
	if strings.HasPrefix(t, "/") {
		return strings.TrimPrefix(t, "/")
	}
	return path.Join(baseDir, t)
}

// dxPartRefs 谁引用了这件媒体：扫包里除 document.xml.rels 外的全部 .rels
// （页眉 / 页脚为主，脚注等部件顺带覆盖），返回部件标注列表。
func dxPartRefs(z *dxZip, mediaPath string) []string {
	var refs []string
	for _, f := range z.r.File {
		if !strings.HasPrefix(f.Name, "word/_rels/") || !strings.HasSuffix(f.Name, ".rels") {
			continue
		}
		base := strings.TrimSuffix(strings.TrimPrefix(f.Name, "word/_rels/"), ".rels")
		if base == "document.xml" {
			continue
		}
		rb, err := z.read(f.Name)
		if err != nil {
			continue
		}
		hit := false
		for _, rel := range dxParseRels(rb) {
			if !rel.external && dxRelZipPath("word", rel.target) == mediaPath {
				hit = true
				break
			}
		}
		if !hit {
			continue
		}
		switch {
		case strings.Contains(base, "header"):
			refs = append(refs, "word/"+base+"（页眉）")
		case strings.Contains(base, "footer"):
			refs = append(refs, "word/"+base+"（页脚）")
		default:
			refs = append(refs, "word/"+base)
		}
	}
	return refs
}

// dxMediaMeta 媒体字节 → 宽高 / 格式名 / 是否可解码（PNG/JPEG/GIF）。
func dxMediaMeta(data []byte, name string) (w, h int, format string, decodable bool) {
	format = strings.ToUpper(strings.TrimPrefix(filepath.Ext(name), "."))
	if format == "JPG" {
		format = "JPEG"
	}
	decCfg := func() (int, int, bool) {
		cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil {
			return 0, 0, false
		}
		return cfg.Width, cfg.Height, true
	}
	switch {
	case bytes.HasPrefix(data, []byte{0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}):
		w, h, ok := decCfg()
		return w, h, "PNG", ok
	case len(data) >= 2 && data[0] == 0xFF && data[1] == 0xD8:
		w, h, ok := decCfg()
		return w, h, "JPEG", ok
	case bytes.HasPrefix(data, []byte("GIF8")):
		w, h, ok := decCfg()
		return w, h, "GIF", ok
	case len(data) >= 12 && bytes.Equal(data[0:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WEBP")):
		w, h, _ := dxWebPDims(data)
		return w, h, "WebP", false // 不可解码（标准库无 WebP），宽高仅够台账
	case bytes.HasPrefix(data, []byte("BM")) && len(data) >= 26:
		w = int(int32(binary.LittleEndian.Uint32(data[18:22])))
		h = int(int32(binary.LittleEndian.Uint32(data[22:26])))
		if h < 0 {
			h = -h // top-down 位图存负高
		}
		return w, h, "BMP", false
	case bytes.HasPrefix(data, []byte("II*\x00")) || bytes.HasPrefix(data, []byte("MM\x00*")):
		return 0, 0, "TIFF", false
	case len(data) >= 44 && bytes.Equal(data[40:44], []byte(" EMF")):
		return 0, 0, "EMF", false
	case len(data) >= 4 && binary.LittleEndian.Uint32(data[0:4]) == 0x9AC6CDD7:
		return 0, 0, "WMF", false // placeable 头
	case len(data) >= 4 && data[0] == 0x01 && data[1] == 0x00 && data[2] == 0x09 && data[3] == 0x00:
		return 0, 0, "WMF", false // 标准头
	}
	// 魔数没认出来的，按扩展名给格式名（EMF/WDP 等常无统一魔数可用）。
	switch format {
	case "EMF", "WMF", "WDP", "TIFF", "TIF":
		if format == "TIF" {
			format = "TIFF"
		}
		return 0, 0, format, false
	}
	if format == "" {
		format = "未知"
	}
	return 0, 0, format, false
}

// dxWebPDims 手写解析 RIFF 容器：VP8X（扩展）/ VP8L（无损）/ VP8（有损）三种头。
func dxWebPDims(b []byte) (w, h int, ok bool) {
	i := 12
	for i+8 <= len(b) {
		tag := string(b[i : i+4])
		size := int(binary.LittleEndian.Uint32(b[i+4 : i+8]))
		if i+8+size > len(b) {
			return 0, 0, false
		}
		p := b[i+8 : i+8+size]
		switch tag {
		case "VP8X":
			if size >= 10 {
				w = 1 + int(p[4]) + int(p[5])<<8 + int(p[6])<<16
				h = 1 + int(p[7]) + int(p[8])<<8 + int(p[9])<<16
				return w, h, true
			}
		case "VP8 ":
			if size >= 10 && p[3] == 0x9d && p[4] == 0x01 && p[5] == 0x2a {
				w = int(binary.LittleEndian.Uint16(p[6:8])) & 0x3FFF
				h = int(binary.LittleEndian.Uint16(p[8:10])) & 0x3FFF
				return w, h, true
			}
		case "VP8L":
			if size >= 5 && p[0] == 0x2f {
				u := binary.LittleEndian.Uint32(p[1:5])
				w = int(u&0x3FFF) + 1
				h = int((u>>14)&0x3FFF) + 1
				return w, h, true
			}
		}
		i += 8 + size + size%2 // RIFF 块按偶数对齐
	}
	return 0, 0, false
}

// dxDHash 9×8 均值缩放 dHash：灰度均值缩到 9×8，逐行相邻右减左得 64 位。
// 只支持标准库可解码格式（PNG/JPEG/GIF）。
func dxDHash(data []byte) (uint64, bool) {
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return 0, false
	}
	g := dxBoxGray(img, 9, 8)
	var hb uint64
	for y := 0; y < 8; y++ {
		for x := 0; x < 8; x++ {
			if g[y][x+1] > g[y][x] {
				hb |= 1 << uint(y*8+x)
			}
		}
	}
	return hb, true
}

// dxLum 感知亮度（0~255）。
func dxLum(c color.Color) float64 {
	r, g, b, _ := c.RGBA()
	return 0.299*float64(r>>8) + 0.587*float64(g>>8) + 0.114*float64(b>>8)
}

// dxBoxGray 均值缩放：每个目标格取源图对应矩形区域的灰度均值（放大时区域
// 不足一像素，退化为最近像素）。
func dxBoxGray(img image.Image, tw, th int) [][]float64 {
	b := img.Bounds()
	sw, sh := b.Dx(), b.Dy()
	out := make([][]float64, th)
	for y := 0; y < th; y++ {
		row := make([]float64, tw)
		y0 := int(float64(y) * float64(sh) / float64(th))
		y1 := int(math.Ceil(float64(y+1) * float64(sh) / float64(th)))
		if y1 <= y0 {
			y1 = y0 + 1
		}
		if y1 > sh {
			y1 = sh
		}
		if y0 >= sh {
			y0, y1 = sh-1, sh
		}
		for x := 0; x < tw; x++ {
			x0 := int(float64(x) * float64(sw) / float64(tw))
			x1 := int(math.Ceil(float64(x+1) * float64(sw) / float64(tw)))
			if x1 <= x0 {
				x1 = x0 + 1
			}
			if x1 > sw {
				x1 = sw
			}
			if x0 >= sw {
				x0, x1 = sw-1, sw
			}
			var sum, cnt float64
			for yy := y0; yy < y1; yy++ {
				for xx := x0; xx < x1; xx++ {
					sum += dxLum(img.At(b.Min.X+xx, b.Min.Y+yy))
					cnt++
				}
			}
			if cnt == 0 {
				cnt = 1
			}
			row[x] = sum / cnt
		}
		out[y] = row
	}
	return out
}

// dxLoadMatchDir 同源图库候选：match_dir 一层（不递归）里的 PNG/JPEG/GIF。
func dxLoadMatchDir(dir string) ([]dxMatchCand, error) {
	ents, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("match_dir 读取失败: %w", err)
	}
	var cands []dxMatchCand
	for _, e := range ents {
		if e.IsDir() {
			continue
		}
		switch strings.ToLower(filepath.Ext(e.Name())) {
		case ".png", ".jpg", ".jpeg", ".gif":
		default:
			continue
		}
		b, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		cfg, _, derr := image.DecodeConfig(bytes.NewReader(b))
		if derr != nil {
			continue // 图库坏件跳过
		}
		hb, ok := dxDHash(b)
		if !ok {
			continue
		}
		cands = append(cands, dxMatchCand{rel: filepath.ToSlash(e.Name()), w: cfg.Width, h: cfg.Height, bits: hb})
	}
	sort.Slice(cands, func(i, j int) bool { return cands[i].rel < cands[j].rel })
	return cands, nil
}

// dxMatchLabel 同源比对结论：汉明距离 ≤10 的最近候选；源图像素 ≥ 内嵌=
// 「有高清同源（源 N×M，相对路径）」、源图更小=「仅缩略图」、没有≤10=「无同源」、
// 不可解码=「格式不支持比对」。
func dxMatchLabel(f *dxFig, cands []dxMatchCand) string {
	if !f.decodable {
		return "格式不支持比对"
	}
	hb, ok := dxDHash(f.data)
	if !ok {
		return "格式不支持比对"
	}
	found := false
	var best dxMatchCand
	bestDist := 0
	for _, c := range cands {
		d := bits.OnesCount64(hb ^ c.bits)
		if !found || d < bestDist {
			found, best, bestDist = true, c, d
		}
	}
	if !found || bestDist > 10 {
		return "无同源"
	}
	if best.w*best.h >= f.w*f.h {
		return fmt.Sprintf("有高清同源（源 %d×%d，%s）", best.w, best.h, best.rel)
	}
	return "仅缩略图"
}
