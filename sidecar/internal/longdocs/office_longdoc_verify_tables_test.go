package longdocs

// office_longdoc_verify_tables_test.go — tables 门（表格完整性，2027-01-02 反馈批
// fbmya7t2iq-0，方案 §1.7 / §1.9 L2）与 book 红字读数的回归钉。夹具全自造（真 zip
// 手法的 docx、程序化构造的表样），零外部依赖；渲染两步（docx→PDF / 取逐页文本）
// 仿照 gaeaexport_test.go 换 longdocConvertToPdf / longdocPDFPageTexts seam。
//
// 量具自检纪律（2026-12-26 教训）：对账样本的格文本由无重复字符池程序化构造，
// 测试先验「池无重复字符、各格字符二元组两两不重叠」再出数——否则缺格文本会从
// 别的在册格蹭到二元组覆盖，把「该报缺」的样本判成「在」，量具自己就错了。

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// ── 夹具 ────────────────────────────────────────────────────────────────────

// ldvTablesDocx 造最小 docx（只有 word/document.xml），body 里带表格 XML。
func ldvTablesDocx(t *testing.T, path, body string) {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	f, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.Write([]byte(`<w:document><w:body>` + body + `<w:sectPr/></w:body></w:document>`)); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

func ldvCellXML(text string) string {
	return `<w:tc><w:p><w:r><w:t>` + text + `</w:t></w:r></w:p></w:tc>`
}

func ldvRowXML(cells ...string) string {
	var b strings.Builder
	b.WriteString(`<w:tr>`)
	for _, c := range cells {
		b.WriteString(ldvCellXML(c))
	}
	b.WriteString(`</w:tr>`)
	return b.String()
}

func ldvTblXML(rows ...[]string) string {
	var b strings.Builder
	b.WriteString(`<w:tbl>`)
	for _, r := range rows {
		b.WriteString(ldvRowXML(r...))
	}
	b.WriteString(`</w:tbl>`)
	return b.String()
}

// ldvDisjointPool 无重复字符池（97 字）：ASCII 字母数字 + 天干地支 + 金属部。
// 每格从池按下标 3i..3i+3 取 4 字——任意两格的字符二元组两两不重叠（3j+3 是格 j
// 的末字、格 j+1 的首字，但有序对 (3j+2,3j+3) 与 (3j+3,3j+4) 不同），缺格文本
// 不会从别的在册文本蹭到覆盖。池按 rune 存取（string 按字节切会把多字节汉字
// 劈成非法 UTF-8，写进 document.xml 后 xml 解码器报错、表解析整体落空——第一
// 版踩过）。
var ldvDisjointPool = []rune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" +
	"甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥" +
	"金银铜铁锡铅锌镁锰钾钠钙岩")

func ldvDisjointCell(i int) string {
	return string(ldvDisjointPool[3*i : 3*i+4])
}

// ldvTable14 14 行 × 2 列样本表（行 1 表头 + 行 2..14 数据；格下标 0..27）。
func ldvTable14() ldvTableText {
	rows := [][]string{{ldvDisjointCell(0), ldvDisjointCell(1)}}
	for i := 1; i <= 13; i++ {
		rows = append(rows, []string{ldvDisjointCell(2 * i), ldvDisjointCell(2*i + 1)})
	}
	return ldvTableText{Rows: rows}
}

// ── 解析面：逐表逐行逐格 w:t 拼接；合并格续格只计一次 ───────────────────────

func TestLongdocVerifyTablesDocxParse(t *testing.T) {
	dir := t.TempDir()
	dx := filepath.Join(dir, "表.docx")
	body := `<w:p><w:t>表前正文</w:t></w:p>` +
		ldvTblXML([]string{"品种名称", "规格说明"}, []string{"物料甲名称", "物料甲参数"}) +
		`<w:tbl><w:tr>` +
		`<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>跨行合并格</w:t></w:r></w:p></w:tc>` +
		`<w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>横跨两列锚格</w:t></w:r></w:p></w:tc>` +
		`</w:tr><w:tr>` +
		`<w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>` + // vMerge 续格：无文本
		`<w:tc><w:p><w:r><w:t>续行普通格</w:t></w:r></w:p></w:tc>` +
		`</w:tr></w:tbl>`
	ldvTablesDocx(t, dx, body)
	tbls, err := ldvDocxTables(dx)
	if err != nil {
		t.Fatal(err)
	}
	if len(tbls) != 2 {
		t.Fatalf("应解析出 2 张表：%+v", tbls)
	}
	if len(tbls[0].Rows) != 2 || tbls[0].Rows[0][0] != "品种名称" || tbls[0].Rows[1][1] != "物料甲参数" {
		t.Fatalf("表 1 行格文本不符：%+v", tbls[0])
	}
	if len(tbls[1].Rows) != 2 {
		t.Fatalf("表 2 应 2 行：%+v", tbls[1])
	}
	if tbls[1].Rows[0][0] != "跨行合并格" || tbls[1].Rows[0][1] != "横跨两列锚格" {
		t.Fatalf("gridSpan/vMerge 锚格文本应照常携带：%+v", tbls[1].Rows[0])
	}
	if tbls[1].Rows[1][0] != "" {
		t.Fatalf("vMerge 续格无文本只计一次（不摊锚格文本），实得 %q", tbls[1].Rows[1][0])
	}
	if tbls[1].Rows[1][1] != "续行普通格" {
		t.Fatalf("续行普通格应照常：%q", tbls[1].Rows[1][1])
	}

	// 续格藏字（2027-01-02 审查补）：渲染器不画 vMerge 续格内容，但 PDF 转 docx、
	// WPS 存盘等来源会在续格里留下文字——续格（val 缺省或 continue）一律当空
	// 文本，否则「整行只有续格带字」会被误判缺行。行 2/行 3 只有续格藏字+短格，
	// 修正前藏字进格文本 → 整行判缺；修正后行内无可判定格 → 只计数不判。
	dx2 := filepath.Join(dir, "续格藏字.docx")
	body2 := `<w:tbl><w:tr>` +
		`<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>锚格跨行文本</w:t></w:r></w:p></w:tc>` +
		`<w:tc><w:p><w:r><w:t>普通格在册文本</w:t></w:r></w:p></w:tc>` +
		`</w:tr><w:tr>` +
		`<w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p><w:r><w:t>续格藏字渲染不见</w:t></w:r></w:p></w:tc>` +
		`<w:tc><w:p><w:r><w:t>暂无</w:t></w:r></w:p></w:tc>` +
		`</w:tr><w:tr>` +
		`<w:tc><w:tcPr><w:vMerge w:val="continue"/></w:tcPr><w:p><w:r><w:t>显式继续藏字也不见</w:t></w:r></w:p></w:tc>` +
		`<w:tc><w:p><w:r><w:t>空白</w:t></w:r></w:p></w:tc>` +
		`</w:tr></w:tbl>`
	ldvTablesDocx(t, dx2, body2)
	tbls2, err := ldvDocxTables(dx2)
	if err != nil {
		t.Fatal(err)
	}
	if len(tbls2) != 1 || len(tbls2[0].Rows) != 3 {
		t.Fatalf("续格藏字样本应 1 表 3 行：%+v", tbls2)
	}
	if tbls2[0].Rows[0][0] != "锚格跨行文本" {
		t.Fatalf("restart 锚格应照常携带文本：%q", tbls2[0].Rows[0][0])
	}
	if tbls2[0].Rows[1][0] != "" || tbls2[0].Rows[2][0] != "" {
		t.Fatalf("续格（val 缺省/continue）都应空文本：%q / %q", tbls2[0].Rows[1][0], tbls2[0].Rows[2][0])
	}
	// 对账面：语料只有锚格与普通格（藏字不在其中）→ 不缺行，行 2/3 只计数。
	v := ldvTablesReconcile(tbls2, []string{"锚格跨行文本\n普通格在册文本"})
	if len(v.MissingRows) != 0 || len(v.MissingCells) != 0 {
		t.Fatalf("续格藏字不应误判缺行/缺格：%+v / %+v", v.MissingRows, v.MissingCells)
	}
	if v.NoJudgeRows != 2 || v.JudgeableRows != 1 {
		t.Fatalf("行 2/3 应只剩不可判定格（NoJudge=2, Judgeable=1）：%+v", v)
	}
}

// ── 纯函数面：对账核心直喂样本 ──────────────────────────────────────────────

func TestLongdocVerifyTablesReconcileCore(t *testing.T) {
	// 量具自检：池无重复字符；本测试会用到的 32 格两两 bigram 不重叠。
	seen := map[rune]bool{}
	for _, r := range ldvDisjointPool {
		if seen[r] {
			t.Fatalf("量具坏了：字符池有重复字符 %q", r)
		}
		seen[r] = true
	}
	if len(ldvDisjointPool) != 97 {
		t.Fatalf("量具坏了：字符池应 97 字，实得 %d", len(ldvDisjointPool))
	}
	bg := map[string]bool{}
	for i := 0; i < 32; i++ {
		rs := []rune(ldvDisjointCell(i))
		if len(rs) != 4 {
			t.Fatalf("量具坏了：格 %d 应 4 字，实得 %d", i, len(rs))
		}
		for k := 0; k+1 < len(rs); k++ {
			pair := string(rs[k : k+2])
			if bg[pair] {
				t.Fatalf("量具坏了：格 %d 与先前格共享二元组 %q——缺格样本会蹭覆盖", i, pair)
			}
			bg[pair] = true
		}
	}

	tbl := ldvTable14()
	cells := func(tbs ...ldvTableText) []string {
		var out []string
		for _, tb := range tbs {
			for _, row := range tb.Rows {
				out = append(out, row...)
			}
		}
		return out
	}

	// ① 完整样本：全部格都在页文本里 → 0 缺行 0 缺格。
	pages := []string{strings.Join(cells(tbl), "\n"), "项目概述与编制说明内容"}
	v := ldvTablesReconcile([]ldvTableText{tbl}, pages)
	if v.Tables != 1 || v.Rows != 14 || v.JudgeableRows != 14 || v.PDFPages != 2 {
		t.Fatalf("完整样本读数不符：%+v", v)
	}
	if len(v.MissingRows) != 0 || len(v.MissingCells) != 0 {
		t.Fatalf("完整样本应 0 缺行 0 缺格：%+v", v)
	}

	// ② 渲染后缺 13 行：页文本拿掉第 2..14 行 → 报「行 2–14」缺行区间。
	broken := []string{tbl.Rows[0][0] + "\n" + tbl.Rows[0][1] + "\n项目概述与编制说明内容"}
	v2 := ldvTablesReconcile([]ldvTableText{tbl}, broken)
	if len(v2.MissingRows) != 1 || v2.MissingRowsN != 13 {
		t.Fatalf("缺 13 行应并成 1 个区间：%+v", v2.MissingRows)
	}
	mr := v2.MissingRows[0]
	if mr.Table != 1 || mr.From != 2 || mr.To != 14 {
		t.Fatalf("缺行区间应为 表1·行2–14，实得 %+v", mr)
	}
	if want := ldvShort(ldvDropSpace(tbl.Rows[1][0]), 16); mr.Preview != want {
		t.Fatalf("缺行预览应取首格文本 %q，实得 %q", want, mr.Preview)
	}
	if len(v2.MissingCells) != 0 {
		t.Fatalf("缺行的格不应重复报缺格：%+v", v2.MissingCells)
	}

	// ③ 非连续缺行并区间：行 2、3 与行 5、6、7 缺 → [2–3] 与 [5–7]。
	rowsM := make([][]string, 7)
	rowsM[0] = []string{ldvDisjointCell(0), ldvDisjointCell(1)}
	for i := 1; i <= 6; i++ {
		rowsM[i] = []string{ldvDisjointCell(2 * i), ldvDisjointCell(2*i + 1)}
	}
	tblM := ldvTableText{Rows: rowsM}
	missingRow := map[int]bool{2: true, 3: true, 5: true, 6: true, 7: true}
	var keep []string
	for i, row := range tblM.Rows {
		if !missingRow[i+1] {
			keep = append(keep, row...)
		}
	}
	v3 := ldvTablesReconcile([]ldvTableText{tblM}, []string{strings.Join(keep, "\n")})
	if len(v3.MissingRows) != 2 || v3.MissingRowsN != 5 {
		t.Fatalf("非连续缺行应并成 2 个区间共 5 行：%+v", v3.MissingRows)
	}
	if v3.MissingRows[0].From != 2 || v3.MissingRows[0].To != 3 ||
		v3.MissingRows[1].From != 5 || v3.MissingRows[1].To != 7 {
		t.Fatalf("区间应为 2–3 与 5–7：%+v", v3.MissingRows)
	}

	// ④ 多行单元格被逐行交错的页文本不误报：格文本折成两段散进别的行里，
	// 只丢折行边界一两个 bigram，覆盖率仍 ≥0.85 判在。
	inner := ldvTableText{Rows: [][]string{
		{"工序名称清单", "质量控制要点栏"},
		{"混凝土浇筑振捣完成之后", "养护洒水七天整"},
		{"钢筋绑扎牢固可靠", "保护层厚度达标"},
	}}
	interleaved := []string{"第 1 页\n" +
		"工序名称清单 混凝土浇筑\n" +
		"质量控制要点栏 保护层厚度达标\n" +
		"钢筋绑扎牢固可靠 振捣完成之后\n" +
		"养护洒水七天整"}
	v4 := ldvTablesReconcile([]ldvTableText{inner}, interleaved)
	if len(v4.MissingRows) != 0 || len(v4.MissingCells) != 0 {
		t.Fatalf("折行/交错不应误报：%+v / %+v", v4.MissingRows, v4.MissingCells)
	}

	// ⑤ 全是短格（去空白 <4 字）的行：只计数不判，不误报。
	shortRows := ldvTableText{Rows: [][]string{
		{"工序名称清单", "质量控制要点栏"},
		{"是", "否"},
		{"合计总金额核对", "备注栏位填充"},
	}}
	shortPages := []string{strings.Join(cells(shortRows), "\n")}
	v5 := ldvTablesReconcile([]ldvTableText{shortRows}, shortPages)
	if v5.NoJudgeRows != 1 || v5.JudgeableRows != 2 || len(v5.MissingRows) != 0 {
		t.Fatalf("短格行应只计数不判：%+v", v5)
	}
	if st := v5.PerTable[0]; st.NoJudge != 1 || st.Judgeable != 2 {
		t.Fatalf("逐表读数应含无可判定格行 1：%+v", st)
	}

	// ⑥ 部分格缺 → 缺格（不缺行，不 fail）。
	partial := ldvTableText{Rows: [][]string{
		{"工序名称清单", "质量控制要点栏"},
		{"混凝土浇筑振捣完成之后", "此格内容渲染后消失不见"},
	}}
	v6 := ldvTablesReconcile([]ldvTableText{partial}, []string{
		"工序名称清单\n质量控制要点栏\n混凝土浇筑振捣完成之后",
	})
	if len(v6.MissingRows) != 0 {
		t.Fatalf("一行里只缺一格不构成缺行：%+v", v6.MissingRows)
	}
	if len(v6.MissingCells) != 1 || v6.MissingCells[0].Col != 2 || v6.MissingCells[0].State != ldvCellMissing {
		t.Fatalf("缺格应记第 2 格为缺：%+v", v6.MissingCells)
	}

	// ⑦ 不确定区间（覆盖率 0.5~0.85）也归缺格（warn）。
	uncertain := ldvTableText{Rows: [][]string{
		{"abcdefghijklmnopqrstuvwxyz", "甲乙丙丁戊己庚辛"},
	}}
	v7 := ldvTablesReconcile([]ldvTableText{uncertain}, []string{
		"abcdefghijklmnopq\n甲乙丙丁戊己庚辛", // 前 15/25 个 bigram 在 → 0.6 不确定
	})
	if len(v7.MissingRows) != 0 {
		t.Fatalf("不确定不应升级成缺行：%+v", v7.MissingRows)
	}
	if len(v7.MissingCells) != 1 || v7.MissingCells[0].State != ldvCellUncertain {
		t.Fatalf("覆盖率 0.6 应判不确定归缺格：%+v", v7.MissingCells)
	}
}

// ── 整门：Execute + 渲染腿 seam 替换 ────────────────────────────────────────

func TestLongdocVerifyTablesGate(t *testing.T) {
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()

	tbl14 := ldvTable14()
	tbl2 := ldvTableText{Rows: [][]string{
		{ldvDisjointCell(28), ldvDisjointCell(29)},
		{ldvDisjointCell(30), ldvDisjointCell(31)},
	}}
	allCells := func(tbs ...ldvTableText) []string {
		var out []string
		for _, tb := range tbs {
			for _, row := range tb.Rows {
				out = append(out, row...)
			}
		}
		return out
	}
	completePages := []string{
		strings.Join(allCells(tbl14), "\n"),
		strings.Join(allCells(tbl2), "\n"),
	}
	// 破坏面页文本：表 1 只剩表头行，表 2 完整。
	brokenPages := []string{
		tbl14.Rows[0][0] + "\n" + tbl14.Rows[0][1] + "\n项目概述与编制说明内容",
		strings.Join(allCells(tbl2), "\n"),
	}

	dir := t.TempDir()
	dx := filepath.Join(dir, "整册.docx")
	ldvTablesDocx(t, dx, ldvTblXML(tbl14.Rows...)+ldvTblXML(tbl2.Rows...))
	// 负向对照前置：pdf= 直给的落盘文件（完整渲染件）。
	pdfPath := filepath.Join(dir, "rendered.pdf")
	if err := os.WriteFile(pdfPath, []byte("%PDF-1.4\n最小可写 PDF\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	// 渲染腿替换：写最小 PDF + 返回预设页文本。
	convCalls := 0
	longdocConvertToPdf = func(src, dst string) error {
		convCalls++
		if src != dx {
			t.Errorf("渲染腿应吃 docx 源，实得 %q", src)
		}
		return os.WriteFile(dst, []byte("%PDF-1.4\n最小可写 PDF\n%%EOF\n"), 0o644)
	}
	longdocPDFPageTexts = func(string) ([]string, error) { return brokenPages, nil }

	out, err := ldvRun(t, `{"action":"tables","docx":`+ldvJSON(dx)+`}`)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"对账概览：docx 表 2 张、行 16、可判定行 16；PDF 2 页",
		"[1] 表 1：行 14（可判定 14）",
		"[1] 表 2：行 2（可判定 2）",
		"表 1·行 2–14",
		"表格缺行 13 行（1 个区间）",
		"✗ 验证未通过",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("破坏面回执应含 %q：\n%s", want, out)
		}
	}
	if strings.Contains(out, "表格完整性通过") {
		t.Errorf("缺 13 行不得通过：\n%s", out)
	}
	if strings.Contains(out, "[warn] 缺格") {
		t.Errorf("缺行的格不应重复报缺格：\n%s", out)
	}
	if convCalls != 1 {
		t.Fatalf("无 pdf= 时应走 docx→PDF 渲染腿，实调 %d 次", convCalls)
	}

	// 负向对照：pdf= 直给且页文本完整 → 通过（不再渲染）。
	longdocPDFPageTexts = func(string) ([]string, error) { return completePages, nil }
	out2, err := ldvRun(t, `{"action":"tables","docx":`+ldvJSON(dx)+`,"pdf":`+ldvJSON(pdfPath)+`}`)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"表格完整性通过", "✓ 全部通过"} {
		if !strings.Contains(out2, want) {
			t.Errorf("负向对照（完整页文本）应通过并含 %q：\n%s", want, out2)
		}
	}
	if strings.Contains(out2, "表格缺行") {
		t.Errorf("负向对照不应报缺行：\n%s", out2)
	}
	if convCalls != 1 {
		t.Fatalf("pdf= 直给时不应再渲染，实调 %d 次", convCalls)
	}
}

// ── 契约面：schema / 描述 / ReadTarget / 入参拒绝 ───────────────────────────

func TestLongdocVerifyTablesContract(t *testing.T) {
	sd := string(longdocVerifyTool{}.Schema())
	if !strings.Contains(sd, `"tables"`) {
		t.Fatalf("action 枚举应含 tables：%s", sd)
	}
	if !strings.Contains(sd, `"pdf"`) {
		t.Fatalf("schema 应有 pdf 参数：%s", sd)
	}
	d := longdocVerifyTool{}.Description()
	if !strings.Contains(d, "七门") || !strings.Contains(d, "tables=表格完整性门") {
		t.Fatalf("Description 应为七门并说明 tables 门：%s", d)
	}
	dx := filepath.Join(t.TempDir(), "整册.docx")
	ldvTablesDocx(t, dx, "")
	got, ok := longdocVerifyTool{}.ReadTarget(json.RawMessage(`{"action":"tables","docx":` + ldvJSON(dx) + `}`))
	if !ok || got != dx {
		t.Fatalf("ReadTarget tables=%q,%v（应取 docx）", got, ok)
	}
	if _, err := ldvRun(t, `{"action":"tables"}`); err == nil || !strings.Contains(err.Error(), "tables 门需要 docx") {
		t.Fatalf("缺 docx 应被拒：%v", err)
	}
	if _, err := ldvRun(t, `{"action":"bogus"}`); err == nil || !strings.Contains(err.Error(), "tables") {
		t.Fatalf("未知 action 提示应列出 tables：%v", err)
	}
}

// ── book 红字读数 ───────────────────────────────────────────────────────────

func TestLongdocVerifyBookRedRuns(t *testing.T) {
	dir := t.TempDir()
	// 红字样本：第 2、4 段各一个 FF0000 run（一大小写各一）；第 5 段的段落标记位
	// （pPr/rPr）红不算 run。
	dx := filepath.Join(dir, "整册.docx")
	ldvFakeDocx(t, dx,
		`<w:p><w:r><w:t>第一段正常黑字</w:t></w:r></w:p>`+
			`<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>红字占位甲</w:t></w:r></w:p>`+
			`<w:p><w:r><w:t>第三段正常黑字</w:t></w:r></w:p>`+
			`<w:p><w:r><w:rPr><w:color w:val="ff0000"/></w:rPr><w:t>红字占位乙小写值</w:t></w:r></w:p>`+
			`<w:p><w:pPr><w:rPr><w:color w:val="FF0000"/></w:rPr></w:pPr><w:r><w:t>段落标记红不算run</w:t></w:r></w:p>`)
	out, err := ldvRun(t, `{"action":"book","docx":`+ldvJSON(dx)+`}`)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"[3+] 红字占位 2 处", "[warn] 红字占位残留 2 处", "第2段", "第4段", "交付前清零"} {
		if !strings.Contains(out, want) {
			t.Errorf("红字样本回执应含 %q：\n%s", want, out)
		}
	}

	// 全黑样本：只出计数行，无 warn。
	dx2 := filepath.Join(dir, "全黑.docx")
	ldvFakeDocx(t, dx2, `<w:p><w:r><w:rPr><w:color w:val="000000"/></w:rPr><w:t>正常黑字</w:t></w:r></w:p>`)
	out2, err := ldvRun(t, `{"action":"book","docx":`+ldvJSON(dx2)+`}`)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out2, "红字占位 0 处") {
		t.Fatalf("全黑样本应出计数行 0：\n%s", out2)
	}
	if strings.Contains(out2, "交付前清零") || strings.Contains(out2, "[warn] 红字占位残留") {
		t.Fatalf("全黑样本不应出红字 warn：\n%s", out2)
	}

	// 9 处：只列前 8 段，余数注明。
	var red strings.Builder
	for i := 0; i < 9; i++ {
		red.WriteString(fmt.Sprintf(`<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>红字占位%d</w:t></w:r></w:p>`, i))
	}
	dx3 := filepath.Join(dir, "九处.docx")
	ldvFakeDocx(t, dx3, red.String())
	out3, err := ldvRun(t, `{"action":"book","docx":`+ldvJSON(dx3)+`}`)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"红字占位 9 处", "第8段", "等 9 处"} {
		if !strings.Contains(out3, want) {
			t.Errorf("9 处样本应含 %q：\n%s", want, out3)
		}
	}
	if strings.Contains(out3, "第9段") {
		t.Errorf("位置最多列 8 处：\n%s", out3)
	}
}
