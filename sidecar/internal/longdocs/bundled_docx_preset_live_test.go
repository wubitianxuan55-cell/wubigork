package longdocs

// bundled_docx_preset_live_test.go — 内置预设「报告（规范字号版）」与模板 schema v2
// 的实弹回归（2027-01-02 反馈批 L1 验收 + 同日真渲染活体返修 #1~#6）：
//
//   - 两遍法目录（longdoc_build 同口径：占位出 pass-1 → LO 渲染定位 → 三节显示
//     页码回填）后目录条目无「—」、首条显示页码 1；
//   - 返修 #1 分节页眉页脚：封面节无 header/footerReference，目录/正文节各自
//     持有部件（is_linked_to_previous=False），渲染后封面页无「页」、目录页页脚
//     只有罗马数字、正文页「第 N 页」；
//   - 返修 #2 目录标题不编号：渲染后正文首章「第1章 总则」（无「第2章」）、
//     编号 H2「1.1 部署要求」；TOC Heading 样式带 numId=0；
//   - 返修 #3 标题字体：styles.xml Heading N 的 rFonts 无 *Theme 属性；
//     numbering.xml 编号层带 rPr；
//   - 返修 #5 图组 V8：组段落 n 个制表符 run、n 个 wp:inline 全带四个 dist=0、
//     无空格 run、居中式制表位；
//   - 负向对照（TestBundledCreateDocxPresetNegativeLive）：同一 md 用旧模板
//     （标书）出档——styles.xml 没有 ReportBody/TableText/FigCaption 任何一个、
//     正文段落没有 pStyle=ReportBody；
//   - 返修 #4 校验负向（TestLiveTemplateCoverHeaderRejected）：sections.cover
//     .header=true 报字段级错误退出 3。
//
// 起法与 bundled_docx_live_test 同一套：真 python 子进程（物化内嵌成套脚本 →
// gaeaExportDeliverable 同链）+ LibreOffice 渲染 + pdftotext 取页文本。

import (
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/docmd"
)

// presetMarkdown 预设活体夹具。presetFiller 占位正文把标题按页铺开（分页更接近真实
// 册子）。注意：2027-01-02 量页核心的目录页判据已改成「过半命中带点线引导符」——
// 密挤夹具（一页正文挤着全书一半以上标题）不再被误判成目录页，该形态由
// longdoc_tocpage_dense_test.go 两条回归钉着；这里的垫正文只为分页形态，不是绕判据。
func presetMarkdown() string {
	f := strings.Repeat(
		"这一段是占位正文，用于把相邻标题铺到不同页面，保证量页防护不被密集标题误触发。", 14)
	return `# 回归报告

# 摘要

摘要正文一段，带红字<red>待补</red>占位。

` + f + `

## 摘要范围

摘要范围内容一段。

` + f + `

# 总则

总则正文一段。

## 部署要求

部署内容一段。

` + f + `

#### 四级标题

四级内容一段。

##### 五级标题

五级内容一段。

![图1-1 流程一](figs/flow.png)
![图1-2 流程二](figs/flow.png)
![图1-3 流程三](figs/flow.png)

图1-1 流程组图

表1-1 主要设备表

| 序号 | 设备名称 | 备注 |
|---|---|---|
| 1 | 水泥 | 42.5 级散装水泥，进场须复检 |

注：表中单价为含税价。

# 附录A 试验数据

附录内容一段。

` + f + `

## A.1 采样清单

采样清单内容一段。
`
}

func TestBundledCreateDocxPresetLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	if docmd.FindSoffice() == "" {
		t.Skip("本机无 LibreOffice，跳过预设活体（两遍法量页与页文本断言需要渲染）")
	}

	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	// 物化缓存的根指进临时目录，不碰机器上的 %LOCALAPPDATA%\gaea\builtin-skills。
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	writeLivePNG(t, filepath.Join(root, "figs", "flow.png"))

	in := ExportDeliverableInput{
		Format:     "docx",
		Template:   "报告（规范字号版）",
		Title:      "回归报告",
		Cover:      true,
		TOC:        true,
		Header:     "回归测试页眉",
		Markdown:   presetMarkdown(),
		Workspace:  root,
		OutputPath: filepath.ToSlash(filepath.Join("out", "preset.docx")),
	}
	// 两遍法（longdoc_build 同口径）：目录条目按模板 toc.levels 抽 → 占位出
	// pass-1 → LO 渲染定位物理页 → 三节显示页码换算 → 回填重建。封面标题条目
	// 不入静态目录（它会量到封面页 1，显示页码换算的「正文起始页」锚就被带偏
	// ——与本测试无关生产口径，夹具排除）。
	var entries []ExportTocEntry
	for _, e := range longdocTocEntries(presetMarkdown(), 4) {
		if e.Text != "回归报告" {
			entries = append(entries, e)
		}
	}
	if len(entries) < 6 {
		t.Fatalf("目录条目按 toc.levels=4 应收 ≥6 条，got %d: %+v", len(entries), entries)
	}
	in.TocEntries = entries
	measured, merr := longdocMeasureTocPages(in)
	if merr != nil {
		t.Fatalf("两遍法量页失败: %v", merr)
	}
	measured = tocDisplayPages(measured)
	for _, e := range measured {
		if e.Page == "—" {
			t.Fatalf("目录条目 %q 未量到页码（渲染实测应全命中）", e.Text)
		}
	}
	if measured[0].Page != "1" {
		t.Fatalf("三节显示页码：首条应为 1（物理页 − 正文起始页 + 1），got %+v", measured)
	}
	in.TocEntries = measured
	res, degrade, err := gaeaExportDeliverable(in)
	if err != nil {
		t.Fatalf("预设出档失败: %v（降级备注：%s）", err, degrade)
	}
	if degrade != "" {
		t.Fatalf("内嵌现行脚本应认「报告（规范字号版）」模板，却报降级: %s", degrade)
	}
	abs := res.AbsPath

	// 回执：图组 1 组（连续三张图引并排）、内嵌 3 张。
	if res.ImageGroups != 1 {
		t.Fatalf("回执 image_groups = %d，要 1 组（连续三张图引）", res.ImageGroups)
	}
	if res.Images != 3 || !res.ImagesKnown {
		t.Fatalf("内嵌图片回执 = %d（known=%v），要 3 张", res.Images, res.ImagesKnown)
	}

	// ── LibreOffice 渲染 + 逐页文本（返修 #1/#2 活体断言）──
	pdf := filepath.Join(root, "out", "preset.pdf")
	if cerr := longdocConvertToPdf(abs, pdf); cerr != nil {
		t.Fatalf("渲染 PDF: %v", cerr)
	}
	pages, perr := docmd.PDFPageTexts(pdf)
	if perr != nil || len(pages) < 3 {
		t.Fatalf("取页文本: err=%v pages=%d", perr, len(pages))
	}
	// 封面页（第 1 物理页）无页眉页脚：文本不含「页」。
	if strings.Contains(pages[0], "页") {
		t.Fatalf("封面页不应出现页眉/页脚文字（含「页」）: %q", truncateStr(pages[0], 200))
	}
	// 目录页（第 2 物理页）：页脚只有罗马数字；标题不被编号（无「第」字样——
	// 返修 #2 前它渲染成「第1章 目 录」并吃掉章号）。
	// 目录页标题行紧跟页眉行、就是「目 录」（返修 #2 前它渲染成「第1章 目 录」
	// 并吃掉章号）；页脚只有罗马数字 I（末行——串节时会冒出「第 1 页」或
	// 「1第 I 页」）。条目区出现「第1章 总则」是编号条目，合法。
	tocLines := nonEmptyLines(pages[1])
	if len(tocLines) < 3 || tocLines[1] != "目 录" {
		t.Fatalf("目录页标题行应为「目 录」（不被编号），实际前几行: %q", tocLines[:minInt(3, len(tocLines))])
	}
	if tocLines[len(tocLines)-1] != "I" {
		t.Fatalf("目录页页脚应只有罗马数字 I（最后非空行），实际尾行: %q（全页 %q）",
			tocLines[len(tocLines)-1:], truncateStr(pages[1], 300))
	}
	body := strings.Join(pages[2:], "\n")
	if !strings.Contains(body, "第1章 总则") {
		t.Fatalf("正文首章应渲染「第1章 总则」（返修 #2：编号不再被目录标题吃掉）")
	}
	if strings.Contains(body, "第2章 总则") {
		t.Fatalf("正文首章不得渲染成「第2章 总则」（编号被目录标题吃掉一位）")
	}
	if !strings.Contains(body, "1.1 部署要求") {
		t.Fatalf("编号二级标题应渲染「1.1 部署要求」（章计数器从首章起算）")
	}

	// ── XML 断言 ──
	doc := parseDocXML(t, readZipEntry(t, abs, "word/document.xml"))
	bodyEl := doc.children[0].child("body")
	if bodyEl == nil {
		t.Fatal("document.xml 没有 body")
	}

	// 返修 #1：三节引用归属——封面节无 header/footerReference，目录/正文节各有。
	var sects []*xmlNode
	var walk func(*xmlNode)
	walk = func(n *xmlNode) {
		if n.name.Local == "sectPr" {
			sects = append(sects, n)
		}
		for _, c := range n.children {
			walk(c)
		}
	}
	walk(bodyEl)
	if len(sects) != 3 {
		t.Fatalf("三节版式应有 3 个 sectPr，实际 %d", len(sects))
	}
	for i, s := range sects {
		refs := 0
		for _, c := range s.children {
			if c.name.Local == "headerReference" || c.name.Local == "footerReference" {
				refs++
			}
		}
		if i == 0 && refs != 0 {
			t.Fatalf("封面节不应有页眉页脚引用，实际 %d 个", refs)
		}
		if i > 0 && refs < 2 {
			t.Fatalf("第 %d 节应各自持有页眉与页脚引用（返修 #1 断链接），实际 %d 个", i+1, refs)
		}
	}
	tocPG, bodyPG := sects[1].child("pgNumType"), sects[2].child("pgNumType")
	if tocPG == nil || tocPG.attr("fmt") != "upperRoman" || tocPG.attr("start") != "1" {
		t.Fatalf("目录节 pgNumType 应 upperRoman start=1，got %+v", tocPG)
	}
	if bodyPG == nil || bodyPG.attr("fmt") != "decimal" || bodyPG.attr("start") != "1" {
		t.Fatalf("正文节 pgNumType 应 decimal start=1，got %+v", bodyPG)
	}

	// 返修 #5：图组段——3 个制表符 run + 3 张 inline 全带四个 dist=0、无空格 run、
	// 居中式制表位；keepNext（后随题注）保留。
	groupParas := 0
	for _, p := range bodyEl.childrenNamed("p") {
		inls := childrenNamedDeep(p, "inline")
		if len(inls) < 2 {
			continue
		}
		groupParas++
		runs := p.childrenNamed("r")
		tabRuns, spaceRuns := 0, 0
		for _, r := range runs {
			if r.child("tab") != nil {
				tabRuns++
			}
			if t := strings.TrimSpace(r.allText()); t == "" && r.child("drawing") == nil && r.child("tab") == nil {
				spaceRuns++
			}
		}
		if tabRuns != len(inls) {
			t.Fatalf("图组段应有 %d 个制表符 run（首张也要），实际 %d", len(inls), tabRuns)
		}
		if spaceRuns != 0 {
			t.Fatalf("图组段不应有空格 run（V8 几何由制表位定），实际 %d 个", spaceRuns)
		}
		for _, inl := range inls {
			for _, a := range []string{"distT", "distB", "distL", "distR"} {
				if inl.attr(a) != "0" {
					t.Fatalf("组内 wp:inline 应显式 %s=0（LO 缺省环绕距离 0.32cm/侧会折行），got %q", a, inl.attr(a))
				}
			}
		}
		if tabs := p.child("pPr").child("tabs"); tabs == nil || len(tabs.childrenNamed("tab")) != len(inls) {
			t.Fatalf("图组段应有 %d 个居中式制表位（V8 槽）", len(inls))
		}
		if p.child("pPr").child("keepNext") == nil {
			t.Fatal("图组段缺 keepNext（后随题注行）")
		}
	}
	if groupParas != 1 {
		t.Fatalf("连续三张图引应落同一段落（图组），实际同段多图的段落 %d 个", groupParas)
	}

	// ── styles.xml：具名样式在册 + 返修 #2/#3 断言 ──
	stylesXML := string(readZipEntry(t, abs, "word/styles.xml"))
	for _, sid := range []string{"ReportBody", "TableText", "TableHeader", "FigCaption",
		"TblCaption", "TblNote", "FigImage", "TOC1", "TOC4", "ReportTable",
		"CoverTitle", "CoverSubtitle", "CoverAuthor", "CoverDate"} {
		if !strings.Contains(stylesXML, `w:styleId="`+sid+`"`) {
			t.Fatalf("styles.xml 缺样式 %s", sid)
		}
	}
	styles := parseDocXML(t, []byte(stylesXML))
	for _, st := range styles.children[0].childrenNamed("style") {
		sid := st.attr("styleId")
		// 只查模板会配置的 Heading1~5（6~9 是默认模板未动的样式，主题属性照旧）。
		if sid == "Heading1" || sid == "Heading2" || sid == "Heading3" || sid == "Heading4" || sid == "Heading5" {
			rf := st.child("rPr").child("rFonts")
			if rf == nil {
				t.Fatalf("样式 %s 缺 rFonts", sid)
			}
			for _, a := range []string{"asciiTheme", "eastAsiaTheme", "hAnsiTheme", "cstheme"} {
				if rf.attr(a) != "" {
					t.Fatalf("样式层模式 %s 的 rFonts 应删主题字体属性 %s（主题属性优先会压过模板字体，返修 #3）", sid, a)
				}
			}
		}
		if sid == "TOCHeading" {
			np := st.child("pPr").child("numPr")
			if np == nil || np.child("numId") == nil || np.child("numId").attr("val") != "0" {
				t.Fatalf("TOC Heading 样式应带段落级 numId=0（返修 #2：不摘出会编成「第1章 目 录」并吃掉章号）")
			}
		}
	}

	// 返修 #3 顺带：编号层（挂 Heading 样式的 lvl）带 rPr。
	numXML := parseDocXML(t, readZipEntry(t, abs, "word/numbering.xml"))
	lvlChecked := 0
	var walkNum func(*xmlNode)
	walkNum = func(n *xmlNode) {
		if n.name.Local == "lvl" {
			for _, c := range n.children {
				if c.name.Local == "pStyle" && strings.HasPrefix(c.attr("val"), "Heading") {
					if n.child("rPr") == nil || n.child("rPr").child("rFonts") == nil {
						t.Fatalf("编号层 %s 应带 rPr/rFonts（编号标签与标题同字体，返修 #3）", c.attr("val"))
					}
					lvlChecked++
				}
			}
		}
		for _, c := range n.children {
			walkNum(c)
		}
	}
	walkNum(numXML)
	if lvlChecked < 5 {
		t.Fatalf("五层编号都应挂 Heading 样式并带 rPr，实际检查到 %d 层", lvlChecked)
	}

	// ── docProps：core.xml 无 python-docx 残留 ──
	core := string(readZipEntry(t, abs, "docProps/core.xml"))
	if strings.Contains(core, "python-docx") {
		t.Fatalf("core.xml 应清掉 python-docx 残留: %s", core)
	}
}

// TestBundledCreateDocxColWidthsLive colWidths 表头签名命中=给定列宽（登记模板）；
// 未命中签名（负向对照）照内容权重自动分配且回执 warnings 点名。
func TestBundledCreateDocxColWidthsLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)

	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))

	// 登记模板：base=报告（规范字号版），只加 table.colWidths（签名=表头各列）。
	tmplDir := filepath.Join(root, ".gaea", "templates", "docx")
	if err := os.MkdirAll(tmplDir, 0o755); err != nil {
		t.Fatal(err)
	}
	tmplPath := filepath.Join(tmplDir, "列宽签名版.json")
	tmplJSON := `{
  "base": "报告（规范字号版）",
  "description": "colWidths 签名命中的验收模板",
  "table": {"colWidths": [{"header": ["序号", "设备名称", "备注"], "cm": [1.5, 3, 9]}]}
}`
	if err := os.WriteFile(tmplPath, []byte(tmplJSON), 0o644); err != nil {
		t.Fatal(err)
	}

	in := ExportDeliverableInput{
		Format:     "docx",
		Template:   "列宽签名版",
		Title:      "列宽签名",
		Markdown:   "# 表\n\n| 序号 | 设备名称 | 备注 |\n|---|---|---|\n| 1 | 水泥 | 42.5 级 |\n",
		Workspace:  root,
		OutputPath: filepath.ToSlash(filepath.Join("out", "colw.docx")),
	}
	res, _, err := gaeaExportDeliverable(in)
	if err != nil {
		t.Fatalf("登记模板出档失败: %v", err)
	}
	doc := parseDocXML(t, readZipEntry(t, res.AbsPath, "word/document.xml"))
	tbl := doc.children[0].child("body").child("tbl")
	if tbl == nil {
		t.Fatal("正文没有表")
	}
	cols := tbl.child("tblGrid").childrenNamed("gridCol")
	if len(cols) != 3 {
		t.Fatalf("tblGrid 列数 = %d，要 3", len(cols))
	}
	// 签名命中=给定列宽（cm→twips，与脚本 int(round(Cm(x).twips)) 同式）。
	want := []int{}
	for _, cm := range []float64{1.5, 3, 9} {
		want = append(want, int(math.Round(cm*1440.0/2.54)))
	}
	for i, c := range cols {
		if got := attrInt(t, c, "w"); got != want[i] {
			t.Fatalf("第 %d 列宽 = %d twips，签名命中应等于给定值 %d（cm=%v）", i+1, got, want[i], want)
		}
	}

	// 未命中签名（负向对照）：表头与 colWidths 签名不同的表照内容权重自动分配，
	// 回执 warnings 点名「列宽未命中签名」。
	out2 := filepath.Join(tmplDir, "..", "work", "colw-miss.docx")
	_ = os.MkdirAll(filepath.Dir(out2), 0o755)
	mdMiss := filepath.Join(tmplDir, "..", "work", "colw-miss.md")
	_ = os.MkdirAll(filepath.Dir(mdMiss), 0o755)
	if err := os.WriteFile(mdMiss, []byte("# 表\n\n| 甲 | 乙 |\n|---|---|\n| 1 | 2 |\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	script := materializeDocxScriptForTest(t)
	code, sout := runDocxScript(t, 120*time.Second, script, mdMiss, out2,
		"--template-file", tmplPath)
	if code != 0 {
		t.Fatalf("未命中签名的表应照常出档（exit=%d）:\n%s", code, truncateStr(sout, 800))
	}
	found := false
	for _, w := range receiptWarnings(sout) {
		if strings.Contains(w, "列宽未命中签名") {
			found = true
		}
	}
	if !found {
		t.Fatalf("回执 warnings 应点名「列宽未命中签名」: %v", receiptWarnings(sout))
	}
}

// TestLiveTemplateCoverHeaderRejected 返修 #4 校验负向：sections.cover.header=true
// 报字段级错误（封面节固定无页眉页脚）、退出 3。
func TestLiveTemplateCoverHeaderRejected(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	tmpl := filepath.Join(dir, "bad.json")
	if err := os.WriteFile(tmpl, []byte(`{"base":"报告（规范字号版）","sections":{"cover":{"header":true}}}`), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out := runDocxScript(t, 60*time.Second, script, "--check-template", tmpl)
	if code != 3 {
		t.Fatalf("sections.cover.header=true 应报字段级错误退出 3，exit=%d:\n%s", code, truncateStr(out, 600))
	}
	if !strings.Contains(out, "封面节不带页眉页脚") {
		t.Fatalf("错误应点名封面节口径: %s", truncateStr(out, 600))
	}
}

// TestBundledCreateDocxPresetNegativeLive 负向对照：同一 md 用旧模板（标书）出档
// ——styles.xml 没有 ReportBody/TableText/FigCaption 任何一个、正文段落没有
// pStyle=ReportBody（旧模板不写 v2 新块 → 不建新样式，零漂移面）。
func TestBundledCreateDocxPresetNegativeLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)

	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	writeLivePNG(t, filepath.Join(root, "figs", "flow.png"))

	in := ExportDeliverableInput{
		Format:     "docx",
		Template:   "标书",
		Title:      "回归报告",
		Markdown:   presetMarkdown(),
		Workspace:  root,
		OutputPath: filepath.ToSlash(filepath.Join("out", "bid.docx")),
	}
	res, _, err := gaeaExportDeliverable(in)
	if err != nil {
		t.Fatalf("标书模板出档失败: %v", err)
	}
	stylesXML := string(readZipEntry(t, res.AbsPath, "word/styles.xml"))
	for _, sid := range []string{"ReportBody", "TableText", "FigCaption"} {
		if strings.Contains(stylesXML, `w:styleId="`+sid+`"`) {
			t.Fatalf("旧模板（标书）不应建新样式 %s（零漂移面）", sid)
		}
	}
	// v1 路径 Heading 样式的主题字体属性原样保留（返修 #3 只删样式层模式）。
	styles := parseDocXML(t, []byte(stylesXML))
	h1 := (*xmlNode)(nil)
	for _, st := range styles.children[0].childrenNamed("style") {
		if st.attr("styleId") == "Heading1" {
			h1 = st
		}
	}
	if h1 != nil {
		if rf := h1.child("rPr").child("rFonts"); rf != nil && rf.attr("asciiTheme") == "" {
			t.Fatalf("v1 模式 Heading1 的主题字体属性应原样保留（零漂移逐属性一致）")
		}
	}
	doc := parseDocXML(t, readZipEntry(t, res.AbsPath, "word/document.xml"))
	for _, p := range doc.children[0].child("body").childrenNamed("p") {
		if pp := p.child("pPr"); pp != nil {
			if ps := pp.child("pStyle"); ps != nil && ps.attr("val") == "ReportBody" {
				t.Fatalf("旧模板正文段落不应走 ReportBody 样式: %q", p.allText())
			}
		}
	}
}

// nonEmptyLines 页文本的非空行（trim 后）。
func nonEmptyLines(page string) []string {
	var out []string
	for _, ln := range strings.Split(page, "\n") {
		if s := strings.TrimSpace(ln); s != "" {
			out = append(out, s)
		}
	}
	return out
}

// childrenNamedDeep 指定本地名的全部后代元素（图组段里数 w:drawing / wp:inline 用）。
func childrenNamedDeep(n *xmlNode, local string) []*xmlNode {
	var out []*xmlNode
	var walk func(*xmlNode)
	walk = func(x *xmlNode) {
		for _, c := range x.children {
			if c.name.Local == local {
				out = append(out, c)
			}
			walk(c)
		}
	}
	walk(n)
	return out
}

// minInt 小助手（目录页断言取前几行用）。
func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
