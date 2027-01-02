package longdocs

// docxretypeset_live_test.go — docx_retypeset 的夹具活体（2027-01-02 反馈批 L3 验收）：
// 黄甲完工报告初稿·第3章重编（84MB / 220 页，蓝本《报告排版规范化》首批实测的同一
// 份源稿）的**副本**上实跑两遍法全链，验收口径取蓝本 _验收记录.md（只读参照，对得
// 上计数口径就对）：
//
//   - 结构计数：标题 254（H1 8/H2 33/H3 92/H4 79/H5 42）、表 99（格 4737）、
//     插图 108、图题注 108、预留位 14、目录条目 212（H1..H4=8+33+92+79）；
//   - 内容保全三项全等（正文段落/表格逐格/图与媒体哈希——硬闸在脚本内，缺一不落产物）；
//   - 目录实测页码回填（212/212 渲染实测 + 三节版式显示页码）；
//   - dry_run 不落盘；产物 XML 直证（三节/pgNumType/TOC 域 \o "1-4"/SEQ 题注/
//     具名样式/core.xml 清残留）。
//
// 门控：python/python-docx（requireLivePythonDocx）、LibreOffice（渲染量页是本
// 测试的核心）、夹具在位（只认 GAEA_RETYPESET_FIXTURE 显式指定；未设=Skip）。夹具
// 原件永不动——测试只对 t.TempDir() 里的拷贝跑。实跑约 84MB×3 遍 python + 一次
// 220 页渲染（本机实测约 32 秒），跑法：
// GAEA_RETYPESET_FIXTURE=<夹具副本绝对路径> go test -run TestDocxRetypesetFixtureLive
// -count=1 -timeout 30m ./internal/longdocs/

import (
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"gaea-sidecar/internal/docmd"
)

// retypesetFixturePath 夹具位置只认显式环境变量 GAEA_RETYPESET_FIXTURE（黄甲初稿是
// 用户真实项目文件，不入库、不写死本机路径——编排会话 2027-01-02 定：默认跳过，verify-all
// 与 go test ./... 不拿用户文档当常驻活体；要跑时指向本机保留的副本）。
func retypesetFixturePath(t *testing.T) string {
	t.Helper()
	p := strings.TrimSpace(os.Getenv("GAEA_RETYPESET_FIXTURE"))
	if p == "" {
		t.Skip("未设 GAEA_RETYPESET_FIXTURE（夹具活体是显式 opt-in：指向黄甲初稿副本的绝对路径才跑）")
	}
	if _, err := os.Stat(p); err != nil {
		t.Skipf("GAEA_RETYPESET_FIXTURE=%s 指定的夹具不在位（Skip；要跑请恢复夹具或改指有效路径）", p)
	}
	return p
}

func TestDocxRetypesetFixtureLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过夹具活体")
	}
	requireLivePythonDocx(t)
	if docmd.FindSoffice() == "" {
		t.Skip("LibreOffice 不在位（两遍法量页是本测试的核心；Skip）")
	}
	fixture := retypesetFixturePath(t)

	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	if FindDocxRetypesetScript() == "" {
		t.Fatal("retypeset 脚本物化后应可找到")
	}
	// 夹具拷进临时目录，原件不动（验收铁律：只在拷贝上跑）。
	src := filepath.Join(root, "base.docx")
	if err := copyFixture(fixture, src); err != nil {
		t.Fatalf("夹具拷贝失败: %v", err)
	}
	tool := NewDocxRetypesetTool(root)
	outPath := filepath.Join(root, "out", "retyped.docx")

	// ── dry_run：结构报告全量出、不落盘 ──
	args, _ := json.Marshal(map[string]any{"path": src, "output_path": outPath,
		"confirm": true, "dry_run": true, "template": "报告（规范字号版）"})
	receipt, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("dry_run 失败: %v", err)
	}
	if _, serr := os.Stat(outPath); !os.IsNotExist(serr) {
		t.Fatalf("dry_run 不落盘被违反")
	}
	if !strings.Contains(receipt, "结构报告（dry-run") {
		t.Fatalf("dry_run 回执形态不符:\n%s", truncateStr(receipt, 600))
	}
	assertBlueprintCounts(t, receipt)

	// ── 两遍法全链：实测回填 + 内容保全 + 落产物 ──
	args, _ = json.Marshal(map[string]any{"path": src, "output_path": outPath,
		"confirm": true, "template": "报告（规范字号版）"})
	receipt, err = tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("两遍法全链失败（内容保全硬闸或量页出错——差异见错误正文）: %v", err)
	}
	if !strings.Contains(receipt, "TOC 域+实测缓存（212/212 条渲染实测回填，按正文节显示页码") {
		t.Fatalf("目录应 212/212 渲染实测回填（蓝本口径：212 条全部命中）:\n%s", truncateStr(receipt, 900))
	}
	if !strings.Contains(receipt, "3 节（封面无页眉页脚") || !strings.Contains(receipt, "全部一致") ||
		!strings.Contains(receipt, "sha256：") {
		t.Fatalf("回执应报三节/内容保全全等/sha256:\n%s", truncateStr(receipt, 900))
	}
	assertBlueprintCounts(t, receipt)
	assertBlueprintProductXML(t, outPath)
	assertSectionParts(t, src, outPath)
	assertSectionsAndPagesRendered(t, src, outPath)
}

// assertSectionParts 分节部件分家（L3 返修 #2 验收）：三节里封面节不带页眉页脚
// 引用；目录节与正文节各有自己的 header/footer 部件（rId 不同、经 rels 解析到
// 不同目标），且都不是源稿那份。
func assertSectionParts(t *testing.T, src, outPath string) {
	t.Helper()
	refs := sectHeaderFooterRefs(t, outPath)
	if len(refs) != 3 {
		t.Fatalf("应有三节，got %d", len(refs))
	}
	if len(refs[0].headerRIds) != 0 || len(refs[0].footerRIds) != 0 {
		t.Fatalf("封面节不应带页眉页脚引用: %+v", refs[0])
	}
	if len(refs[1].footerRIds) == 0 || len(refs[2].footerRIds) == 0 {
		t.Fatalf("目录节/正文节应各带页脚引用: %+v", refs)
	}
	relMap := docRelsMap(t, outPath)
	tocFooter, bodyFooter := relMap[refs[1].footerRIds[0]], relMap[refs[2].footerRIds[0]]
	if tocFooter == bodyFooter {
		t.Fatalf("目录节与正文节页脚应各是自己的部件（都指向 %s）", tocFooter)
	}
	srcRefs := sectHeaderFooterRefs(t, src)
	var srcFooterTarget, srcHeaderTarget string
	if len(srcRefs) > 0 {
		last := srcRefs[len(srcRefs)-1]
		m := docRelsMap(t, src)
		if len(last.footerRIds) > 0 {
			srcFooterTarget = m[last.footerRIds[0]]
		}
		if len(last.headerRIds) > 0 {
			srcHeaderTarget = m[last.headerRIds[0]]
		}
	}
	if tocFooter == srcFooterTarget || bodyFooter == srcFooterTarget {
		t.Fatalf("目录/正文节页脚不得沿用源稿部件（%s）", srcFooterTarget)
	}
	if len(refs[1].headerRIds) == 0 || len(refs[2].headerRIds) == 0 {
		t.Fatalf("源稿有页眉时目录节/正文节应各带页眉引用: %+v", refs)
	}
	tocHeader, bodyHeader := relMap[refs[1].headerRIds[0]], relMap[refs[2].headerRIds[0]]
	if tocHeader == bodyHeader {
		t.Fatalf("目录节与正文节页眉应各是自己的部件（都指向 %s）", tocHeader)
	}
	if tocHeader == srcHeaderTarget || bodyHeader == srcHeaderTarget {
		t.Fatalf("目录/正文节页眉不得沿用源稿部件（%s）", srcHeaderTarget)
	}
}

// sectRels 一节的页眉页脚引用 rId 集。
type sectRels struct {
	headerRIds []string
	footerRIds []string
}

// sectHeaderFooterRefs 按 document.xml 文档序收集每节的页眉页脚引用 rId。
func sectHeaderFooterRefs(t *testing.T, docxPath string) []sectRels {
	t.Helper()
	doc := parseDocXML(t, readZipEntry(t, docxPath, "word/document.xml"))
	body := doc.children[0].child("body")
	if body == nil {
		t.Fatal("document.xml 没有 body")
	}
	var out []sectRels
	var walk func(n *xmlNode)
	walk = func(n *xmlNode) {
		if n.name.Local == "sectPr" {
			s := sectRels{}
			for _, r := range n.children {
				switch r.name.Local {
				case "headerReference":
					s.headerRIds = append(s.headerRIds, r.attr("id"))
				case "footerReference":
					s.footerRIds = append(s.footerRIds, r.attr("id"))
				}
			}
			out = append(out, s)
			return
		}
		for _, c := range n.children {
			walk(c)
		}
	}
	walk(body)
	return out
}

// docRelsMap document.xml.rels 的 rId → Target 映射。
func docRelsMap(t *testing.T, docxPath string) map[string]string {
	t.Helper()
	raw := string(readZipEntry(t, docxPath, "word/_rels/document.xml.rels"))
	out := map[string]string{}
	for _, m := range relTarget.FindAllStringSubmatch(raw, -1) {
		out[m[1]] = m[2]
	}
	return out
}

var relTarget = regexp.MustCompile(`<Relationship[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"`)

// stripAllWS 去全部空白（渲染文本与源稿文本的对账口径）。
func stripAllWS(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch r {
		case ' ', '\t', '\n', '\r', '\v', '\f', '　', 0x00A0, 0x200B:
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// assertSectionsAndPagesRendered 真渲染验收（L3 返修 #1/#2）：p1 是封面（含封面
// 文字、无页眉文字、无「页」字样）；目录页页脚只有罗马数字；正文首页页脚形如
// 「第 1 页」；全文无「第 X 页X」「页X第」的重复页脚形态。
func assertSectionsAndPagesRendered(t *testing.T, src, outPath string) {
	t.Helper()
	// 源稿封面文字标记（归一后比对；封面页全等断言见下）。
	srcDoc := string(readZipEntry(t, src, "word/document.xml"))
	coverMarker := firstNonEmptyParaText(t, srcDoc)
	if coverMarker == "" {
		t.Fatal("源稿里没找到封面文字标记（首个非空段）")
	}

	pdf := filepath.Join(t.TempDir(), "retyped.pdf")
	_ = os.Remove(pdf)
	if err := docmd.ConvertToPdfFile(outPath, pdf); err != nil {
		t.Fatalf("产物渲染失败: %v", err)
	}
	pages, err := docmd.PDFPageTexts(pdf)
	if err != nil {
		t.Fatalf("PDF 逐页文本失败: %v", err)
	}
	if len(pages) < 5 {
		t.Fatalf("产物页数异常少（%d 页）", len(pages))
	}
	p1 := stripAllWS(pages[0])
	if !strings.Contains(p1, coverMarker) {
		t.Fatalf("第 1 页应是封面（应含封面文字 %q）: %.120s", coverMarker, p1)
	}
	// 封面页只许有封面文字本身：归一化后与源稿封面区各行全等。页眉文字若泄漏
	// 到封面页必然引入多余字符（页眉文字与封面标题同串时=重复出现，全等同样
	// 拦下——黄甲夹具的页眉文字恰与封面标题同串，包含式判断不成立）。
	coverText := sourceCoverText(t, src)
	if coverText != "" && p1 != coverText {
		t.Fatalf("封面页应只有封面文字（页眉/页脚泄漏）：\n渲染=%.200s\n封面区=%.200s", p1, coverText)
	}
	if !strings.Contains(coverText, "页") && strings.Contains(p1, "页") {
		t.Fatalf("封面页不应有任何页眉页脚文字（含「页」）: %.160s", p1)
	}
	// 目录节各页页脚只有罗马数字、正文首页形如「第 1 页」——用页脚签名划界：
	// 封面（p1，无页脚）之后连续的罗马页脚页 = 目录节，第一个阿拉伯页脚页 = 正文首页。
	lastLine := func(p string) string {
		ls := strings.Split(strings.TrimRight(p, "\n"), "\n")
		for i := len(ls) - 1; i >= 0; i-- {
			if s := strings.TrimSpace(ls[i]); s != "" {
				return s
			}
		}
		return ""
	}
	romanRe := regexp.MustCompile(`^[IVXLCDM]+$`)
	bodyFirstRe := regexp.MustCompile(`^第 \d+ 页$`)
	firstBody := -1
	for i := 1; i < len(pages); i++ {
		ln := lastLine(pages[i])
		if bodyFirstRe.MatchString(ln) {
			firstBody = i
			break
		}
		if !romanRe.MatchString(ln) {
			t.Fatalf("目录节（物理第 %d 页）页脚应只是罗马数字，got %q", i+1, ln)
		}
	}
	if firstBody < 0 {
		t.Fatalf("没找到正文首页（页脚「第 N 页」）")
	}
	if firstBody < 2 {
		t.Fatalf("目录页数异常（%d：封面后没有罗马页脚的目录页）", firstBody)
	}
	// 任何页的页脚行都不得出现重复页脚形态（部件没分家=两份页脚串在页脚行）。
	// 只扫页脚行不扫整页——正文散文里「见第 5 页第 2 段」是合法语序，整页扫会误伤。
	for i, p := range pages {
		n := stripAllWS(lastLine(p))
		if n != "" && i != 0 &&
			(regexp.MustCompile(`第[IVX0-9]+页[IVX0-9]+`).MatchString(n) ||
				regexp.MustCompile(`页\d+第`).MatchString(n)) {
			t.Fatalf("物理第 %d 页页脚行出现重复页脚形态（页眉页脚部件没分家）: %.120s", i+1, n)
		}
	}
}

// firstNonEmptyParaText document.xml 首个非空段文本（去空白后 ≥8 字；封面文字标记）。
func firstNonEmptyParaText(t *testing.T, docXML string) string {
	t.Helper()
	doc := parseDocXML(t, []byte(docXML))
	body := doc.children[0].child("body")
	if body == nil {
		t.Fatal("document.xml 没有 body")
	}
	for _, p := range body.childrenNamed("p") {
		s := stripAllWS(p.allText())
		if len([]rune(s)) >= 8 {
			return s
		}
	}
	return ""
}

// sourceCoverText 源稿封面区（目录标题之前的非空段）的归一化拼接文本；没找到
// 目录标题返回空串（调用方跳过全等断言）。页眉页脚文字不在正文段落里，天然不
// 会被拼进来——封面页渲染文本与之全等即证明封面节没有页眉页脚。
func sourceCoverText(t *testing.T, srcDocx string) string {
	t.Helper()
	doc := parseDocXML(t, readZipEntry(t, srcDocx, "word/document.xml"))
	body := doc.children[0].child("body")
	if body == nil {
		t.Fatal("document.xml 没有 body")
	}
	tocTitleRe := regexp.MustCompile(`^目[\s　]*录$`)
	var cover []string
	for _, p := range body.childrenNamed("p") {
		txt := p.allText()
		if tocTitleRe.MatchString(strings.TrimSpace(txt)) {
			break
		}
		if s := stripAllWS(txt); s != "" {
			cover = append(cover, s)
		}
	}
	return strings.Join(cover, "")
}

// assertBlueprintCounts 结构计数对蓝本验收记录（首批实测：源稿 220 页那份）。
func assertBlueprintCounts(t *testing.T, receipt string) {
	t.Helper()
	for _, want := range []string{
		"H1 8/H2 33/H3 92/H4 79/H5 42",
		"共 254，编号 241，不编号 13",
		"图题注 108",
		"表 99（格 4737",
		"插图 108",
		"预留位保留 14",
	} {
		if !strings.Contains(receipt, want) {
			t.Fatalf("结构计数应含 %q（蓝本验收记录口径）:\n%s", want, truncateStr(receipt, 900))
		}
	}
}

// assertBlueprintProductXML 产物 XML 直证（不依赖回执文本）。
func assertBlueprintProductXML(t *testing.T, outPath string) {
	t.Helper()
	doc := string(readZipEntry(t, outPath, "word/document.xml"))
	stylesXML := string(readZipEntry(t, outPath, "word/styles.xml"))
	settings := string(readZipEntry(t, outPath, "word/settings.xml"))
	core := string(readZipEntry(t, outPath, "docProps/core.xml"))

	if got := strings.Count(doc, "<w:sectPr"); got != 3 {
		t.Fatalf("三节版式应 3 个 sectPr，got %d", got)
	}
	if !strings.Contains(doc, `w:fmt="upperRoman"`) || !strings.Contains(doc, `w:fmt="decimal"`) {
		t.Fatalf("目录节 upperRoman / 正文节 decimal 的 pgNumType 应在册")
	}
	if !strings.Contains(doc, `TOC \o "1-4"`) {
		t.Fatalf("TOC 域应收 1-4 级（模板 toc.levels=4）")
	}
	for sid, want := range map[string]int{
		"Heading1": 8, "Heading2": 33, "Heading3": 92, "Heading4": 79, "Heading5": 42,
		"ReportBody": -1, "FigImage": 108, "FigCaption": 108, "TableHeader": -1, "TblNote": -1,
	} {
		got := strings.Count(doc, `w:val="`+sid+`"`)
		if want >= 0 && got != want {
			t.Fatalf("pStyle %s 计数 = %d，要 %d（蓝本验收记录口径）", sid, got, want)
		}
		if want < 0 && got == 0 {
			t.Fatalf("pStyle %s 应在册（>0），got 0", sid)
		}
	}
	if got := strings.Count(doc, "<w:tbl>"); got != 99 {
		t.Fatalf("表格数 = %d，要 99（蓝本口径）", got)
	}
	if got := strings.Count(doc, "<w:tc>"); got != 4737 {
		t.Fatalf("表格格数 = %d，要 4737（蓝本口径）", got)
	}
	if got := strings.Count(doc, "<w:drawing>"); got != 108 {
		t.Fatalf("inline drawing 数 = %d，要 108（蓝本口径）", got)
	}
	if got := strings.Count(doc, "SEQ 图"); got != 108 {
		t.Fatalf("图题注 SEQ 域数 = %d，要 108（蓝本口径）", got)
	}
	if !strings.Contains(stylesXML, "ReportTable") {
		t.Fatalf("styles.xml 应有表格样式 ReportTable")
	}
	if !strings.Contains(settings, `w:eastAsia="zh-CN"`) || strings.Contains(settings, "updateFields") {
		t.Fatalf("settings.xml 应补 themeFontLang eastAsia=zh-CN 且不写 updateFields")
	}
	if strings.Contains(core, "python-docx") {
		t.Fatalf("core.xml 应清掉 python-docx 残留")
	}
}

// copyFixture 流式拷贝（84MB 不整读进内存）。
func copyFixture(src, dst string) error {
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
