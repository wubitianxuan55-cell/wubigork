package longdocs

// bundled_docx_layout_live_test.go — 内嵌 create_docx.py 的分页实测（2026-12-24 太化
// 南厂基坑支护实测反馈批）。
//
// 反馈里三条版式缺陷只有渲染后才显形：小表跨页后新页只剩「合计」一行（3.2）、
// 表后空段叠上章标题另起页成了只有页码的空白页（4.4）、整册标题当一级标题独占
// 一页（4.1）。这里用真 python-docx 出 docx、真 LibreOffice 转 PDF、pdftotext 取
// 逐页文本，断言分页结果——不只看 XML 里有没有 keepNext。
//
// 多个场景合在一份 docx 里（每个场景前显式分页，场景彼此独立），一次转换测完
// 一整组页底位置：旧实现必中、新实现一处不中。「必中」不靠碰——每个测试自带余量
// 断言（用 pdftotext -bbox 的词框坐标量），场景集没覆盖到触发位置时直接报「量具没有
// 牙」。LibreOffice / pdftotext 缺席时 Skip（分页实测不是导出链的硬前提）。

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"hash/crc32"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/docmd"
)

// layoutLiveEnv 分页实测环境：python-docx + LibreOffice；物化缓存指进临时目录。
func layoutLiveEnv(t *testing.T) string {
	t.Helper()
	if testing.Short() {
		t.Skip("short 模式跳过分页实测")
	}
	requireLivePythonDocx(t)
	if docmd.FindSoffice() == "" {
		t.Skip("本机无 LibreOffice，跳过分页实测")
	}
	root := t.TempDir()
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	return root
}

// layoutRender 分页实测的一份渲染结果：逐页文本、逐页词框、版心上下沿（pt，自页顶
// 起算，取自 docx 的页设置）。
type layoutRender struct {
	pages      []string
	boxes      []docmd.PDFPageText
	textTop    float64
	textBottom float64
}

// runBundledSpec JSON spec 模式出 docx → LibreOffice 转 PDF → 逐页文本与词框。
// 页脚照 Go 链恒传「第 {page} 页」：真实交付物都带页码，空白页判定必须剥得掉它。
func runBundledSpec(t *testing.T, root, name string, blocks []map[string]any) layoutRender {
	t.Helper()
	spec := map[string]any{"title": name, "template": "技术方案（正式）", "blocks": blocks, "footer": "第 {page} 页"}
	b, err := json.Marshal(spec)
	if err != nil {
		t.Fatal(err)
	}
	specPath := filepath.Join(root, name+".json")
	if err := os.WriteFile(specPath, b, 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(root, name+".docx")
	script := officeCreateDocxScript()
	if script == "" {
		t.Fatal("内嵌 create_docx.py 未物化")
	}
	start := time.Now()
	if outb, err := runPythonOut([]string{script, specPath, out, "--spec", "--title", name}, 300); err != nil {
		t.Fatalf("%s 生成失败: %v\n%s", name, err, outb)
	}
	pages := docxPageTexts(t, out, start)
	pdf := strings.TrimSuffix(out, ".docx") + ".pdf"
	boxes, err := docmd.PDFTextBBoxes(pdf)
	if err != nil {
		t.Skipf("pdftotext -bbox 不可用，分页实测跳过: %v", err)
	}
	sect := parseDocXML(t, readZipEntry(t, out, "word/document.xml")).children[0].child("body").child("sectPr")
	return layoutRender{
		pages:      pages,
		boxes:      boxes,
		textTop:    float64(attrInt(t, sect.child("pgMar"), "top")) * 0.05,
		textBottom: float64(attrInt(t, sect.child("pgSz"), "h")-attrInt(t, sect.child("pgMar"), "bottom")) * 0.05,
	}
}

var layoutFooterRe = regexp.MustCompile(`第[0-9]+页`)

// layoutPageBody 一页去掉页脚页码后的正文（归一化、去空白）——空串即空白页。
func layoutPageBody(p string) string {
	return strings.TrimSpace(layoutFooterRe.ReplaceAllString(longdocNormForMatch(p), ""))
}

// pageLowestBody 页内正文最低一行文字的下沿（pt）；页脚页码在版心下沿之外，不算。
func pageLowestBody(p docmd.PDFPageText, textBottom float64) float64 {
	low := 0.0
	for _, w := range p.Words {
		if w.YMax <= textBottom+1 && w.YMax > low {
			low = w.YMax
		}
	}
	return low
}

// wordY 同页首个文字恰为 text 的词的上沿（pt；找不到即 -1）。
func wordY(p docmd.PDFPageText, text string) float64 {
	for _, w := range p.Words {
		if w.Text == text {
			return w.YMin
		}
	}
	return -1
}

func docxPageTexts(t *testing.T, docx string, start time.Time) []string {
	t.Helper()
	pdf := strings.TrimSuffix(docx, ".docx") + ".pdf"
	if err := docmd.ConvertToPdfFile(docx, pdf); err != nil {
		t.Fatalf("LibreOffice 转 PDF 失败: %v", err)
	}
	pages, err := docmd.PDFPageTexts(pdf)
	if err != nil {
		t.Skipf("pdftotext 不可用，分页实测跳过: %v", err)
	}
	t.Logf("%s：共 %d 页（%s）", filepath.Base(docx), len(pages), time.Since(start).Round(time.Millisecond))
	return pages
}

func pageOfToken(pages []string, tok string) int {
	key := longdocNormForMatch(tok)
	for i, p := range pages {
		if strings.Contains(longdocNormForMatch(p), key) {
			return i + 1
		}
	}
	return 0
}

// 场景参数（2026-12-25 按实测几何定）：粗步长 k = 表前正文行数（21 到 25），细步长两道
// ——r = 表的附加数据行数（0/1/2，一行 14.6pt）、d = 末两行并成一段（省掉一个段后距
// 10pt）。本机 LibreOffice + 技术方案（正式）实测：一个单行正文段占 28.5pt（行高 18.5
// + docDefaults 段后 10），旧实现表后那条衬底空段也是一行 18.5pt。只有粗步长时表尾离
// 页底的余量以 28.5pt 为一格跳，「余量不足一行」的窗口约三分之一概率被整个跨过（负向
// 自测没红就是这个原因）；两道细步长加上后相邻场景的余量差不超过 10pt，必有一个落进
// 窗口——这一条由测试里的余量断言兜住，场景漂了会直接报「量具没有牙」。
type layoutScene struct{ k, r, d int }

var layoutScenes = func() []layoutScene {
	var out []layoutScene
	for k := 21; k <= 25; k++ {
		for r := 0; r <= 2; r++ {
			for d := 0; d <= 1; d++ {
				out = append(out, layoutScene{k, r, d})
			}
		}
	}
	return out
}()

// layoutRowMarks 表行里的唯一记号词（量行高用：pdftotext 把中文与数字切成不同的词）。
var layoutRowMarks = []string{"甲行", "乙行", "丙行", "丁行", "戊行"}

// fillerBlocks 一个场景的表前内容：k 行正文（非首场景前显式分页，场景彼此独立）；
// d=1 时末两行并作一段。
func fillerBlocks(n int, s layoutScene) []map[string]any {
	var out []map[string]any
	if n > 0 { // 首个场景前不分页（文档开头分页=空白首页）
		out = append(out, map[string]any{"type": "pagebreak"})
	}
	line := func(i int) string { return fmt.Sprintf("填充段落%02d之%02d", n, i) }
	singles := s.k
	if s.d == 1 {
		singles -= 2
	}
	for i := 0; i < singles; i++ {
		out = append(out, map[string]any{"type": "paragraph", "text": line(i)})
	}
	if s.d == 1 {
		out = append(out, map[string]any{"type": "paragraph", "text": line(s.k-2) + "\n" + line(s.k-1)})
	}
	return out
}

// docxDefaultsAfter docx 的 docDefaults 段后距（pt）——python-docx 默认模板是 200 twips，
// 正文段与衬底空段都吃它。
func docxDefaultsAfter(t *testing.T, docx string) float64 {
	t.Helper()
	styles := string(readZipEntry(t, docx, "word/styles.xml"))
	i := strings.Index(styles, "<w:pPrDefault>")
	if i < 0 {
		t.Fatal("styles.xml 里没有 pPrDefault，段后距口径变了——分页实测的行高折算要重看")
	}
	m := regexp.MustCompile(`w:after="([0-9]+)"`).FindStringSubmatch(styles[i:])
	if m == nil {
		return 0
	}
	n, err := strconv.Atoi(m[1])
	if err != nil {
		t.Fatal(err)
	}
	return float64(n) / 20
}

// TestLiveSmallTableKeptTogether 小表整表同页：场景扫过页底整段区间，任何场景都不许
// 被分页切开；且至少有一个场景是「表放不下、被整体挪到下一页，而页底剩下的高度够放
// 题注加表头加一行」——没有整表同页，这种位置就会被切开（证明 keepNext 真起了作用，
// 不是碰巧没撞上页底）。
func TestLiveSmallTableKeptTogether(t *testing.T) {
	root := layoutLiveEnv(t)
	var blocks []map[string]any
	type scene struct{ n, k int }
	var scenes []scene
	tokens := map[int][]string{}
	for _, s := range layoutScenes {
		if s.r != 0 {
			continue // 行数不参与这张表的位置：只用段数与并段两道步长
		}
		n := len(scenes)
		scenes = append(scenes, scene{n, s.k})
		blocks = append(blocks, fillerBlocks(n, s)...)
		blocks = append(blocks, map[string]any{"type": "caption", "kind": "表", "chap": n + 1, "seq": 1, "suffix": "", "title": "整表同页试验"})
		var rows [][]string
		for ri := 1; ri <= 5; ri++ {
			tok := fmt.Sprintf("记号甲%02d乙%d", n, ri)
			tokens[n] = append(tokens[n], tok)
			rows = append(rows, []string{strconv.Itoa(ri), layoutRowMarks[ri-1], "允许偏差值", tok})
		}
		blocks = append(blocks, map[string]any{"type": "table", "header": []string{"序号", "检查项目", "允许偏差", "备注"}, "rows": rows})
	}
	r := runBundledSpec(t, root, "keep", blocks)
	after := docxDefaultsAfter(t, filepath.Join(root, "keep.docx"))
	moved, decisive := 0, 0
	for _, sc := range scenes {
		n := sc.n
		first := pageOfToken(r.pages, tokens[n][0])
		if first == 0 {
			t.Fatalf("场景 %d 的表没渲染出来（%s）", n, tokens[n][0])
		}
		for _, tok := range tokens[n][1:] {
			if p := pageOfToken(r.pages, tok); p != first {
				t.Fatalf("场景 %d 的小表被分页切开：%s 在第 %d 页、%s 在第 %d 页（整表同页没生效）",
					n, tokens[n][0], first, tok, p)
			}
		}
		pf := pageOfToken(r.pages, fmt.Sprintf("填充段落%02d之%02d", n, sc.k-1))
		if pf == first {
			continue // 表就放在填充段同页：没撞上页底
		}
		moved++
		// 撞上页底：页底剩的高度（去掉段后距）对「题注+表头+一行」的需求
		// （整块高度减后四行）。
		left := r.textBottom - pageLowestBody(r.boxes[pf-1], r.textBottom) - after
		tp := r.boxes[first-1]
		rowPitch := (wordY(tp, layoutRowMarks[4]) - wordY(tp, layoutRowMarks[0])) / 4
		need := pageLowestBody(tp, r.textBottom) - r.textTop - 4*rowPitch
		if rowPitch > 0 && left >= need+8 {
			decisive++
		}
	}
	if moved == 0 || decisive == 0 {
		t.Fatalf("量具没有牙：%d 个场景里 %d 个表被挪页、%d 个挪页位置够放题注加表头加一行——场景参数要重调", len(scenes), moved, decisive)
	}
	t.Logf("小表整表同页：%d 个场景全过，其中 %d 个表被整体挪到下一页（%d 个位置没有整表同页就会被切开）", len(scenes), moved, decisive)
}

// TestLiveNoBlankPageBeforeChapter 表后不再留空段：每个场景以一张 2 到 4 行的小表收尾、
// 紧跟另起页的章标题。旧实现表后必有衬底空段，表贴着页底时空段被挤到新页顶部、标题再
// 另起一页，就成了只有页码的空白页（2026-12-24 太化南厂实测第 35 页）。任何场景都不许
// 出空白页；且至少一个场景的表尾离页底不足一行（旧空段放不下）——余量断言兜住量具。
func TestLiveNoBlankPageBeforeChapter(t *testing.T) {
	root := layoutLiveEnv(t)
	var blocks []map[string]any
	for n, s := range layoutScenes {
		blocks = append(blocks, fillerBlocks(n, s)...)
		rows := [][]string{{"表尾行甲", fmt.Sprintf("数值甲%02d", n)}, {"合计", "100"}}
		for i := 0; i < s.r; i++ {
			rows = append(rows, []string{layoutRowMarks[i], strconv.Itoa(100 + i)})
		}
		blocks = append(blocks, map[string]any{"type": "table", "header": []string{"项目", "数值"}, "rows": rows})
		blocks = append(blocks, map[string]any{"type": "heading1", "text": fmt.Sprintf("第%d章 章标题丙%02d", n+1, n)})
		blocks = append(blocks, map[string]any{"type": "paragraph", "text": fmt.Sprintf("章首段丁%02d", n)})
	}
	r := runBundledSpec(t, root, "blank", blocks)
	for i, p := range r.pages {
		if layoutPageBody(p) == "" {
			t.Fatalf("第 %d 页是空白页（剥掉页脚页码后没有内容）——章标题前残留了空段", i+1)
		}
	}
	after := docxDefaultsAfter(t, filepath.Join(root, "blank.docx"))
	// 行高 = 相邻两个单行段的行距 − 段后距（旧衬底空段占的就是这一行）。
	y0, y1 := -1.0, -1.0
	for _, w := range r.boxes[0].Words {
		if w.Text == "填充段落" {
			if y0 < 0 {
				y0 = w.YMin
			} else {
				y1 = w.YMin
				break
			}
		}
	}
	if y0 < 0 || y1 <= y0 {
		t.Fatalf("首页量不到正文行距（%v → %v）", y0, y1)
	}
	line := y1 - y0 - after
	best := math.Inf(1)
	for n, s := range layoutScenes {
		p := pageOfToken(r.pages, fmt.Sprintf("数值甲%02d", n))
		if p == 0 {
			t.Fatalf("场景 %d 的表没渲染出来", n)
		}
		if pageOfToken(r.pages, fmt.Sprintf("填充段落%02d之%02d", n, s.k-1)) != p {
			continue // 表整体挪到了下一页，表尾不在页底
		}
		if slack := r.textBottom - pageLowestBody(r.boxes[p-1], r.textBottom); slack < best {
			best = slack
		}
	}
	if best > line-1 {
		t.Fatalf("量具没有牙：%d 个场景里表尾离页底的最小余量 %.1fpt，不小于一行 %.1fpt——没有一个场景落在「旧衬底空段放不下」的位置，场景参数要重调", len(layoutScenes), best, line)
	}
	t.Logf("章前空白页：%d 个场景零空白页，表尾离页底最小余量 %.1fpt（一行 %.1fpt）", len(layoutScenes), best, line)
}

// TestLiveTitleInBody 文档标题的处理：标题进正文首行时与第 1 章同页；有封面时
// 标题不进正文、不独占一页（反馈 4.1 的「目录页后半空白页」）。
func TestLiveTitleInBody(t *testing.T) {
	root := layoutLiveEnv(t)
	withBootRootForTest(t, filepath.Join(root, "host-root"))
	title := "太化南厂区基坑支护工艺专项方案"
	// 无封面：标题进正文首行，与第 1 章同处一页。
	res, _, err := gaeaExportDeliverable(ExportDeliverableInput{
		Format: "docx", Template: "技术方案（正式）", Title: title, TitleInBody: true,
		Markdown: "# 第1章 编制说明\n\n正文一段。\n\n# 第2章 工程概况\n\n正文二段。", OutputPath: filepath.Join(root, "nobody.docx"),
	})
	if err != nil {
		t.Fatal(err)
	}
	pages := docxPageTexts(t, res.AbsPath, time.Now())
	if len(pages) != 2 {
		t.Fatalf("两章两页，实得 %d 页: %q", len(pages), pages)
	}
	if p1 := longdocNormForMatch(pages[0]); !strings.Contains(p1, title) || !strings.Contains(p1, "第1章编制说明") {
		t.Fatalf("正文首页应同时有文档标题与第 1 章: %q", pages[0])
	}
	// 有封面：标题只上封面，正文从第 1 章起——第 2 页就是第 1 章，没有标题独占的一页。
	res, _, err = gaeaExportDeliverable(ExportDeliverableInput{
		Format: "docx", Template: "技术方案（正式）", Title: title, Cover: true,
		Markdown: "# 第1章 编制说明\n\n正文一段。\n\n# 第2章 工程概况\n\n正文二段。", OutputPath: filepath.Join(root, "cover.docx"),
	})
	if err != nil {
		t.Fatal(err)
	}
	pages = docxPageTexts(t, res.AbsPath, time.Now())
	if len(pages) != 3 {
		t.Fatalf("封面 + 两章 = 3 页，实得 %d 页: %q", len(pages), pages)
	}
	if p2 := longdocNormForMatch(pages[1]); !strings.Contains(p2, "第1章编制说明") || strings.Contains(p2, title) {
		t.Fatalf("封面后第一页应直接是第 1 章、不再重复标题: %q", pages[1])
	}
	// 回执里的标题处理：标题只上封面时不给正文标题段落；docx 里一级标题恰两章。
	doc := parseDocXML(t, readZipEntry(t, res.AbsPath, "word/document.xml"))
	h1 := 0
	for _, p := range doc.children[0].child("body").children {
		if p.name.Local == "p" && p.child("pPr") != nil && p.child("pPr").child("pStyle") != nil && p.child("pPr").child("pStyle").attr("val") == "Heading1" {
			h1++
		}
	}
	if h1 != 2 {
		t.Fatalf("docx 里一级标题应恰为两章（文档标题不再是一级标题），实得 %d", h1)
	}
}

// TestLiveTableStructureAndImageWidth 表格结构与图片宽度的 XML 级断言（不用
// LibreOffice）：小表各行 keepNext、表后紧跟标题或图不留空段、相邻表之间才留衬底、
// 编码列按整格宽给下限、技术方案模板的图满版心、回执带落纸读数。
func TestLiveTableStructureAndImageWidth(t *testing.T) {
	requireLivePythonDocx(t)
	root := t.TempDir()
	withBootRootForTest(t, filepath.Join(root, "host-root"))
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	// 图 A：1654×827、不带 dpi 元数据；图 B：1200×600、220dpi（matplotlib 出图的
	// 形态）——原生 5.45in≈13.8cm，比版心窄，技术方案模板下放大到满版心。
	if err := os.MkdirAll(filepath.Join(root, "figs"), 0o755); err != nil {
		t.Fatal(err)
	}
	writeLiveSizedPNG(t, filepath.Join(root, "figs", "nodpi.png"), 1654, 827, 0)
	writeLiveSizedPNG(t, filepath.Join(root, "figs", "up.png"), 1200, 600, 220)

	md := "表1-1 甲表\n\n| 坑号 | 深度 | 备注 |\n|---|---|---|\n| XCTMMM-311 | 9.0 | 钢板桩 |\n| XCTMMM-312 | 6.5 | 放坡 |\n\n表1-2 乙表\n\n| c | d |\n|---|---|\n| 3 | 4 |\n\n![图1-1 工艺示意](figs/nodpi.png)\n\n图1-1 工艺示意\n\n![图1-2 大样示意](figs/up.png)\n\n图1-2 大样示意\n\n表1-3 丙表\n\n| e | f |\n|---|---|\n| 5 | 6 |\n\n# 第2章 工程概况\n\n正文。\n"
	res, _, err := gaeaExportDeliverable(ExportDeliverableInput{
		Format: "docx", Template: "技术方案（正式）", Title: "结构试验", Markdown: md,
		OutputPath: "方案/交付/s.docx", Workspace: root,
	})
	if err != nil {
		t.Fatalf("导出失败: %v", err)
	}
	doc := parseDocXML(t, readZipEntry(t, res.AbsPath, "word/document.xml"))
	kids := doc.children[0].child("body").children
	// 正文序列：题注、表、题注、表、图、图题注、图、图题注、题注、表、章标题、正文段
	//（表后紧跟标题不留空段——结构级断言，不依赖 LibreOffice；分页后果见
	// TestLiveNoBlankPageBeforeChapter）。
	var kinds, detail []string
	for _, k := range kids {
		if k.name.Local == "sectPr" {
			continue // 节属性收尾元素，不是正文块
		}
		name := "other"
		switch {
		case k.name.Local == "tbl":
			name = "tbl"
		case k.name.Local == "p" && strings.TrimSpace(k.allText()) == "" && !k.has("drawing") && !k.has("br"):
			name = "EMPTY"
		case k.name.Local == "p" && k.has("drawing"):
			name = "img"
		case k.name.Local == "p":
			name = "p"
		}
		kinds = append(kinds, name)
		rs := []rune(strings.TrimSpace(k.allText()))
		if len(rs) > 14 {
			rs = rs[:14]
		}
		detail = append(detail, name+"「"+string(rs)+"」")
	}
	if got := strings.Join(kinds, ","); got != "p,tbl,p,tbl,img,p,img,p,p,tbl,p,p" {
		t.Fatalf("正文块序列不对（表与章标题之间不许有空段）: %s\n%s", got, strings.Join(detail, " "))
	}
	// 小表（3 行）：表头行与中间行 keepNext，末行不留（末行留会把后文也拖上）。
	tbl := kids[1]
	rows := tbl.childrenNamed("tr")
	if len(rows) != 3 {
		t.Fatalf("甲表应 3 行，实得 %d", len(rows))
	}
	for ri, r := range rows {
		has := false
		for _, p := range r.childrenNamed("tc")[0].childrenNamed("p") {
			if p.child("pPr") != nil && p.child("pPr").child("keepNext") != nil {
				has = true
			}
		}
		if want := ri < 2; has != want {
			t.Fatalf("甲表第 %d 行 keepNext=%v，要 %v（小表除末行外整表串起来）", ri+1, has, want)
		}
	}
	// 编码列 XCTMMM-311 是整格不可断片段：列宽 ≥ 10 字符×0.6em×1.08 + 内边距。
	grid := tbl.child("tblGrid").childrenNamed("gridCol")
	em := 10.5 * 20
	if w := attrInt(t, grid[0], "w"); float64(w) < 10*0.6*em*1.08+216-2 {
		t.Fatalf("坑号列宽 %d 低于「XCTMMM-311」整格需求（编号会被折行）", w)
	}
	// 技术方案模板：两张图都满版心（窄图放大、宽图缩到版心）。
	pgSz, pgMar := doc.children[0].child("body").child("sectPr").child("pgSz"), doc.children[0].child("body").child("sectPr").child("pgMar")
	textW := attrInt(t, pgSz, "w") - attrInt(t, pgMar, "left") - attrInt(t, pgMar, "right")
	for _, idx := range []int{4, 6} {
		if cx := extentCX(kids[idx]); cx < int64(textW)*635-30000 {
			t.Fatalf("第 %d 个块的图宽 %d EMU 不到版心宽 %d twips（技术方案模板应满版心）", idx, cx, textW)
		}
	}
	if len(res.ImageMetrics) != 2 {
		t.Fatalf("图片落纸读数应 2 条: %+v", res.ImageMetrics)
	}
	a, b := res.ImageMetrics[0], res.ImageMetrics[1]
	if a.InsertedCm < 16.4 || a.Scale != 0 || a.EffPPI <= 0 {
		t.Fatalf("无 dpi 元数据的图：满版心、不报缩放（原生尺寸是估的）、有效分辨率照给: %+v", a)
	}
	if b.InsertedCm < 16.4 || b.Scale <= 1 || b.Scale < 1.15 || b.EffPPI < 150 || b.NativeIn < 5 {
		t.Fatalf("220dpi 窄图应放大到满版心且有效分辨率不低于 150ppi: %+v", b)
	}
	note := FormatImageMetrics(res.ImageMetrics)
	if !strings.Contains(note, "插入 16.6cm") || strings.Contains(note, "⚠") {
		t.Fatalf("落纸回执应写插入宽度、两张图都不该告警: %s", note)
	}
}

// extentCX 取 drawing 里第一个 extent 的 cx（EMU）。
func extentCX(n *xmlNode) int64 {
	if n.name.Local == "extent" {
		v, _ := strconv.ParseInt(n.attr("cx"), 10, 64)
		return v
	}
	for _, c := range n.children {
		if v := extentCX(c); v > 0 {
			return v
		}
	}
	return 0
}

func withBootRootForTest(t *testing.T, boot string) {
	t.Helper()
	prev := workRoot()
	SetWorkRoot(boot)
	t.Cleanup(func() { SetWorkRoot(prev) })
}

func writeLiveSizedPNG(t *testing.T, path string, w, h, dpi int) {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y += 40 {
		for x := 0; x < w; x++ {
			img.Set(x, y, color.RGBA{0x20, 0x40, 0x80, 0xff})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	raw := buf.Bytes()
	if dpi > 0 {
		// 插 pHYs（dpi 元数据）：matplotlib 出的 PNG 都带它。签名 8 + IHDR 4+4+13+4。
		ppm := uint32(float64(dpi) / 0.0254)
		data := []byte{byte(ppm >> 24), byte(ppm >> 16), byte(ppm >> 8), byte(ppm),
			byte(ppm >> 24), byte(ppm >> 16), byte(ppm >> 8), byte(ppm), 1}
		chunk := append([]byte{0, 0, 0, 9}, []byte("pHYs")...)
		chunk = append(chunk, data...)
		sum := crc32.ChecksumIEEE(chunk[4:])
		chunk = append(chunk, byte(sum>>24), byte(sum>>16), byte(sum>>8), byte(sum))
		at := 8 + 4 + 4 + 13 + 4
		raw = append(append(append([]byte{}, raw[:at]...), chunk...), raw[at:]...)
	}
	if err := os.WriteFile(path, raw, 0o644); err != nil {
		t.Fatal(err)
	}
}

// TestLiveLongdocBuildAnchorAndTitle longdoc_build 工具级：manifest 是绝对路径时
// 相对 output_path 落到 manifest 所在的会话工作区；会话工作区的登记模板命中；
// 回执首行是解析后的绝对路径；推不出工作区的相对路径被拒。
func TestLiveLongdocBuildAnchorAndTitle(t *testing.T) {
	requireLivePythonDocx(t)
	root := t.TempDir()
	withBootRootForTest(t, filepath.Join(root, "host-root"))
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	ws := filepath.Join(root, "ws")
	mdir := filepath.Join(ws, ".gaea", "work", "longdoc", "m")
	for _, d := range []string{mdir, filepath.Join(ws, ".gaea", "templates", "docx")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	title := "太化南厂区025地块基坑支护工艺专项方案（工艺篇）"
	mf := `{"title":` + jsonQuote(title) + `,"chapters":[{"no":1,"title":"第1章 编制说明","path":"ch01.md"},{"no":2,"title":"第2章 工程概况","path":"ch02.md"}]}`
	if err := os.WriteFile(filepath.Join(mdir, "manifest.json"), []byte(mf), 0o644); err != nil {
		t.Fatal(err)
	}
	for i, ch := range []string{"# 第1章 编制说明\n\n正文一。\n", "# 第2章 工程概况\n\n正文二。\n"} {
		if err := os.WriteFile(filepath.Join(mdir, "ch0"+strconv.Itoa(i+1)+".md"), []byte(ch), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(ws, ".gaea", "templates", "docx", "proj.json"), []byte(`{"base":"技术方案（正式）","fontSize":10.5}`), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := longdocBuildTool{}
	manifestAbs := filepath.Join(mdir, "manifest.json")
	// ① 相对 output_path：锚=manifest 所在的会话工作区（当晚 22:44 那次调用落到了宿主根）。
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"manifest":`+jsonQuote(manifestAbs)+`,"format":"docx","output_path":"方案/交付/x.docx","confirm":true,"cover":true,"template":"proj"}`))
	if err != nil {
		t.Fatalf("longdoc_build: %v", err)
	}
	wantOut := filepath.ToSlash(filepath.Join(ws, "方案", "交付", "x.docx"))
	if _, err := os.Stat(filepath.Join(ws, "方案", "交付", "x.docx")); err != nil {
		t.Fatalf("交付物没落到会话工作区: %v", err)
	}
	for _, want := range []string{wantOut, "工作区：" + ws, "模板：proj", "机检 0 硬伤"} {
		if !strings.Contains(out, want) {
			t.Fatalf("回执应含 %q:\n%s", want, out)
		}
	}
	if _, err := os.Stat(filepath.Join(root, "host-root", "方案")); !os.IsNotExist(err) {
		t.Fatalf("启动根下不该出现 方案/ 目录: %v", err)
	}
	// 文档标题不再是一级标题：docx 里一级标题恰为两章。
	doc := parseDocXML(t, readZipEntry(t, filepath.Join(ws, "方案", "交付", "x.docx"), "word/document.xml"))
	h1 := 0
	for _, p := range doc.children[0].child("body").children {
		if p.name.Local == "p" && p.child("pPr") != nil && p.child("pPr").child("pStyle") != nil && p.child("pPr").child("pStyle").attr("val") == "Heading1" {
			h1++
		}
	}
	if h1 != 2 {
		t.Fatalf("docx 里一级标题应恰为两章，实得 %d", h1)
	}
	// ② 相对 manifest、没有 workspace、也没有别的绝对路径 → 拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"manifest":".gaea/work/longdoc/m/manifest.json","format":"md","output_path":"方案/交付/y.md","confirm":true}`)); !errors.Is(err, ErrNoWorkspace) {
		t.Fatalf("推不出工作区的相对路径应拒: %v", err)
	}
	// ③ 显式 workspace：相对 manifest 照常。
	if out, err := tool.Execute(context.Background(), json.RawMessage(`{"manifest":".gaea/work/longdoc/m/manifest.json","format":"md","output_path":"方案/交付/y.md","confirm":true,"workspace":`+jsonQuote(ws)+`}`)); err != nil || !strings.Contains(out, "方案/交付/y.md") {
		t.Fatalf("带 workspace 的相对路径应成功: %v %s", err, out)
	}
	// ④ 模板找不到：报错列出查找过的目录。
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"manifest":`+jsonQuote(manifestAbs)+`,"format":"docx","output_path":`+jsonQuote(filepath.Join(ws, "z.docx"))+`,"confirm":true,"template":"nope"}`)); err == nil ||
		!strings.Contains(err.Error(), "不支持的模板") || !strings.Contains(err.Error(), filepath.ToSlash(filepath.Join(ws, ".gaea", "templates", "docx"))) {
		t.Fatalf("模板找不到应报错并列出查找目录: %v", err)
	}
}
