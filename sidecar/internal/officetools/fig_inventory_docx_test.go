// fig_inventory_docx_test.go — fig_inventory mode=docx_media 回归（2027-01-02 反馈批
// fbmyab70ca-0）：docx 样本全部用 archive/zip 现场手写（最小包），图片用标准库
// png/jpeg/gif 编码器现场生成；WebP 手拼 VP8X 头。量具（dHash / WebP 头解析）先拿
// 已知答案自检再验被测工具。负向：md 进 docx_media 拒、坏包拒、mode 非法拒；
// mode 缺省（md）路径的行为由 fig_inventory_test.go 原有回归钉着不变。
package officetools

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"math/bits"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strconv"
	"strings"
	"testing"
)

// ---- 现场造图片 ----

func dxTestGray(t *testing.T, w, h int, px func(x, y int) uint8) *image.Gray {
	t.Helper()
	img := image.NewGray(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetGray(x, y, color.Gray{Y: px(x, y)})
		}
	}
	return img
}

func dxTestPNG(t *testing.T, w, h int, px func(x, y int) uint8) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, dxTestGray(t, w, h, px)); err != nil {
		t.Fatalf("png.Encode: %v", err)
	}
	return buf.Bytes()
}

func dxTestJPEG(t *testing.T, w, h int, px func(x, y int) uint8) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dxTestGray(t, w, h, px), nil); err != nil {
		t.Fatalf("jpeg.Encode: %v", err)
	}
	return buf.Bytes()
}

func dxTestGIF(t *testing.T, w, h int, px func(x, y int) uint8) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := gif.Encode(&buf, dxTestGray(t, w, h, px), nil); err != nil {
		t.Fatalf("gif.Encode: %v", err)
	}
	return buf.Bytes()
}

// dxGradPNG 渐变图：diag=true 对角渐变（dHash 全 1 位），false 纵向渐变
// （行内全等，dHash 全 0 位）——两个已知答案，量具自检与同源比对都用它们。
func dxGradPNG(t *testing.T, w, h int, diag bool) []byte {
	t.Helper()
	return dxTestPNG(t, w, h, func(x, y int) uint8 {
		var v float64
		if diag {
			if w+h > 2 {
				v = float64(x+y) / float64(w+h-2) * 255
			}
		} else if h > 1 {
			v = float64(y) / float64(h-1) * 255
		}
		return uint8(v + 0.5)
	})
}

// dxTestWebP 手拼最小 WebP（RIFF + VP8X 扩展头，画布 w×h）。
func dxTestWebP(w, h int) []byte {
	buf := make([]byte, 30)
	copy(buf[0:4], "RIFF")
	binary.LittleEndian.PutUint32(buf[4:8], 22) // 文件长-8
	copy(buf[8:12], "WEBP")
	copy(buf[12:16], "VP8X")
	binary.LittleEndian.PutUint32(buf[16:20], 10)
	putLE24 := func(off int, v int) {
		buf[off] = byte(v)
		buf[off+1] = byte(v >> 8)
		buf[off+2] = byte(v >> 16)
	}
	putLE24(20+4, w-1) // VP8X 载荷：4 字节标志 + 宽-1 LE24 + 高-1 LE24
	putLE24(20+7, h-1)
	return buf
}

// ---- 现场造 docx ----

// dxTestPara 一段测试段落：heading 非空=一级标题段；media 非空=图片段
// （extents 与 media 一一对应，EMU）；否则普通文本段。
type dxTestPara struct {
	heading string
	text    string
	media   []string
	extents [][2]int64
}

func dxTestDocXML(paras []dxTestPara, relIDs map[string]string) []byte {
	var sb strings.Builder
	sb.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"` +
		` xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"` +
		` xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"` +
		` xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"` +
		` xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
		`<w:body>`)
	for _, p := range paras {
		switch {
		case p.heading != "":
			sb.WriteString(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>` + p.heading + `</w:t></w:r></w:p>`)
		case len(p.media) > 0:
			sb.WriteString(`<w:p>`)
			for i, m := range p.media {
				cx, cy := p.extents[i][0], p.extents[i][1]
				sb.WriteString(`<w:r><w:drawing><wp:inline><wp:extent cx="` + strconv.FormatInt(cx, 10) + `" cy="` + strconv.FormatInt(cy, 10) + `"/>` +
					`<a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="` + relIDs[m] + `"/>` +
					`</pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`)
			}
			sb.WriteString(`</w:p>`)
		default:
			sb.WriteString(`<w:p><w:r><w:t xml:space="preserve">` + p.text + `</w:t></w:r></w:p>`)
		}
	}
	sb.WriteString(`</w:body></w:document>`)
	return []byte(sb.String())
}

func dxTestRels(pairs [][2]string) []byte {
	var sb strings.Builder
	sb.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`)
	for _, pr := range pairs {
		sb.WriteString(`<Relationship Id="` + pr[0] + `" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="` + pr[1] + `"/>`)
	}
	sb.WriteString(`</Relationships>`)
	return []byte(sb.String())
}

func dxTestZip(t *testing.T, files map[string][]byte) []byte {
	t.Helper()
	names := make([]string, 0, len(files))
	for n := range files {
		names = append(names, n)
	}
	sort.Strings(names)
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, n := range names {
		w, err := zw.Create(n)
		if err != nil {
			t.Fatalf("zip.Create(%s): %v", n, err)
		}
		if _, err := w.Write(files[n]); err != nil {
			t.Fatalf("zip 写 %s: %v", n, err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip.Close: %v", err)
	}
	return buf.Bytes()
}

// dxBuildSampleDocx 方案验收样本：两个一级标题、四张 inline 图（一段落两张=图组、
// 一段前后各一题注）、一个页眉 logo（只被 header1.xml 引用）、一个未被任何部件
// 引用的 media。extent 手算：3657600EMU=4in=10.16cm（600px→150ppi）、
// 1828800EMU=2in（192px→96ppi）、914400EMU=1in、457200EMU=0.5in（64px→64ppi）。
func dxBuildSampleDocx(t *testing.T, root string) (string, []byte) {
	t.Helper()
	img1 := dxTestPNG(t, 600, 300, func(int, int) uint8 { return 128 })
	img2 := dxTestJPEG(t, 192, 96, func(int, int) uint8 { return 90 })
	img3 := dxTestGIF(t, 64, 32, func(int, int) uint8 { return 200 })
	img4 := dxTestPNG(t, 32, 16, func(int, int) uint8 { return 60 })
	logo := dxTestPNG(t, 100, 40, func(int, int) uint8 { return 30 })
	unused := dxTestPNG(t, 10, 10, func(int, int) uint8 { return 255 })
	relIDs := map[string]string{"image1.png": "rId1", "image2.jpg": "rId2", "image3.gif": "rId3", "image4.png": "rId4"}
	paras := []dxTestPara{
		{heading: "第5章 施工布置"},
		{text: "图5-1 施工布置总图"},
		{media: []string{"image1.png"}, extents: [][2]int64{{3657600, 1828800}}},
		{text: "正文段落说明文字，布置原则如下。"},
		{media: []string{"image2.jpg", "image3.gif"}, extents: [][2]int64{{1828800, 914400}, {914400, 457200}}},
		{text: "图5-2 布置详图"},
		{heading: "第6章 安全管理"},
		{text: "图6-1 安全标识"},
		{media: []string{"image4.png"}, extents: [][2]int64{{1828800, 914400}}},
		{text: "图6-2 应急疏散"},
	}
	files := map[string][]byte{
		"[Content_Types].xml":          []byte(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`),
		"_rels/.rels":                  []byte(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`),
		"word/document.xml":            dxTestDocXML(paras, relIDs),
		"word/_rels/document.xml.rels": dxTestRels([][2]string{{"rId1", "media/image1.png"}, {"rId2", "media/image2.jpg"}, {"rId3", "media/image3.gif"}, {"rId4", "media/image4.png"}}),
		"word/header1.xml":             []byte(`<?xml version="1.0"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:t>Gaea</w:t></w:p></w:hdr>`),
		"word/_rels/header1.xml.rels":  dxTestRels([][2]string{{"rId1", "media/logo.png"}}),
	}
	for name, data := range map[string][]byte{
		"image1.png": img1, "image2.jpg": img2, "image3.gif": img3,
		"image4.png": img4, "logo.png": logo, "unused.png": unused,
	} {
		files["word/media/"+name] = data
	}
	docxPath := filepath.Join(root, "报告.docx")
	if err := os.WriteFile(docxPath, dxTestZip(t, files), 0o644); err != nil {
		t.Fatal(err)
	}
	return docxPath, img1
}

// dxTableRows 从回执里抽出含 marker 表头的表格数据行（跳分隔行）。
func dxTableRows(t *testing.T, out, marker string) [][]string {
	t.Helper()
	var rows [][]string
	found := false
	for _, ln := range strings.Split(out, "\n") {
		trimmed := strings.TrimSpace(ln)
		if !strings.HasPrefix(trimmed, "|") {
			if found {
				break
			}
			continue
		}
		if !found {
			if strings.Contains(trimmed, marker) {
				found = true
			}
			continue
		}
		if strings.Contains(strings.ReplaceAll(trimmed, " ", ""), "---") {
			continue // 分隔行
		}
		var cells []string
		for _, c := range strings.Split(strings.Trim(trimmed, "|"), "|") {
			cells = append(cells, strings.TrimSpace(c))
		}
		rows = append(rows, cells)
	}
	if !found {
		t.Fatalf("回执里没有含 %q 表头的表:\n%s", marker, out)
	}
	return rows
}

// TestFigInventoryDocxMedia 方案验收主样本：逐图行字段齐、标题路径对、真 ppi
// 精确等于手算值、图组标注、未引用媒体单列且页眉 logo 标引用者。
func TestFigInventoryDocxMedia(t *testing.T) {
	root := t.TempDir()
	docxPath, img1 := dxBuildSampleDocx(t, root)
	out, err := NewFigInventoryTool(root).Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media"}`))
	if err != nil {
		t.Fatalf("docx_media: %v", err)
	}
	if !strings.Contains(out, "正文内联图 4 张") || !strings.Contains(out, "未被正文引用的媒体 2 件") {
		t.Fatalf("回执头统计不对:\n%s", out)
	}
	sum := sha256.Sum256(img1)
	wantSHA := hex.EncodeToString(sum[:])[:12]
	rows := dxTableRows(t, out, "同源比对")
	if len(rows) != 4 {
		t.Fatalf("正文内联图应 4 行，得 %d:\n%s", len(rows), out)
	}
	// 列序：序/来源/媒体/格式/原始像素/显示尺寸cm/真ppi/标题路径/前文/后文/
	// 前题注/后题注/SHA256/引用/段内图数/同源比对
	type want struct {
		who  string
		cels map[int]string
	}
	for _, w := range []want{
		{"图1(600×300 PNG)", map[int]string{
			0: "1", 2: "word/media/image1.png", 3: "PNG", 4: "600×300",
			5: "10.16×5.08", 6: "150.0×150.0", // 手算：600px/4in=150、300px/2in=150
			7: "第5章 施工布置", 8: "图5-1 施工布置总图", 9: "正文段落说明文字，布置原则如下。",
			10: "图5-1", 11: "图5-2", 12: wantSHA, 13: "1", 14: "1", 15: "—",
		}},
		{"图2(192×96 JPEG)", map[int]string{
			2: "word/media/image2.jpg", 3: "JPEG", 4: "192×96",
			5: "5.08×2.54", 6: "96.0×96.0", // 1828800EMU=2in=5.08cm；192px/2in=96、96px/1in=96
			7: "第5章 施工布置", 10: "图5-1", 11: "图5-2", 14: "2（图组）",
		}},
		{"图3(64×32 GIF)", map[int]string{
			3: "GIF", 4: "64×32", 6: "64.0×64.0", 14: "2（图组）",
		}},
		{"图4(32×16 PNG)", map[int]string{
			4: "32×16", 6: "16.0×16.0", // 32px/2in=16、16px/1in=16
			7: "第6章 安全管理", 8: "图6-1 安全标识", 9: "图6-2 应急疏散",
			10: "图6-1", 11: "图6-2",
		}},
	} {
		idx := map[string]int{"图1(600×300 PNG)": 0, "图2(192×96 JPEG)": 1, "图3(64×32 GIF)": 2, "图4(32×16 PNG)": 3}[w.who]
		row := rows[idx]
		for col, v := range w.cels {
			if row[col] != v {
				t.Errorf("%s 第 %d 列应 %q，得 %q（整行 %v）", w.who, col, v, row[col], row)
			}
		}
	}
	// 未引用媒体：页眉 logo 标引用者，无人引用的标未使用。
	ur := dxTableRows(t, out, "引用者")
	if len(ur) != 2 {
		t.Fatalf("未引用媒体应 2 行，得 %d:\n%s", len(ur), out)
	}
	if ur[0][0] != "word/media/logo.png" || ur[0][2] != "100×40" || ur[0][4] != "word/header1.xml（页眉）" {
		t.Errorf("页眉 logo 行不对: %v", ur[0])
	}
	if ur[1][0] != "word/media/unused.png" || ur[1][4] != "未使用" {
		t.Errorf("未使用媒体行不对: %v", ur[1])
	}
}

// TestFigInventoryDocxMatch dHash 同源比对：量具先自检（已知答案），再验工具。
func TestFigInventoryDocxMatch(t *testing.T) {
	// 量具自检：对角渐变（任意尺寸 dHash=全 1）、纵向渐变（全 0）、WebP 头 40×24。
	src := dxGradPNG(t, 20, 12, true)
	same := dxGradPNG(t, 8, 5, true)
	diff := dxGradPNG(t, 8, 5, false)
	hs, ok1 := dxDHash(src)
	hsame, ok2 := dxDHash(same)
	hdiff, ok3 := dxDHash(diff)
	if !ok1 || !ok2 || !ok3 {
		t.Fatalf("量具自检：dxDHash 解码失败 %v/%v/%v", ok1, ok2, ok3)
	}
	if d := bits.OnesCount64(hs ^ hsame); d != 0 {
		t.Fatalf("量具自检：同图缩放 dHash 距离应 0，得 %d", d)
	}
	if d := bits.OnesCount64(hs ^ hdiff); d != 64 {
		t.Fatalf("量具自检：反向渐变 dHash 距离应 64，得 %d", d)
	}
	if w, h, ok := dxWebPDims(dxTestWebP(40, 24)); !ok || w != 40 || h != 24 {
		t.Fatalf("量具自检：WebP 头解析应 40×24，得 %d×%d ok=%v", w, h, ok)
	}

	root := t.TempDir()
	big := dxGradPNG(t, 40, 24, true)
	matchDir := filepath.Join(root, "图库")
	if err := os.MkdirAll(matchDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(matchDir, "source.png"), src, 0o644); err != nil {
		t.Fatal(err)
	}
	relIDs := map[string]string{"emb_same.png": "rId1", "emb_big.png": "rId2", "emb_diff.png": "rId3", "emb.webp": "rId4"}
	paras := []dxTestPara{
		{heading: "第7章 图件"},
		{media: []string{"emb_same.png", "emb_big.png", "emb_diff.png", "emb.webp"},
			extents: [][2]int64{{1828800, 914400}, {1828800, 914400}, {1828800, 914400}, {1828800, 914400}}},
	}
	files := map[string][]byte{
		"word/document.xml":            dxTestDocXML(paras, relIDs),
		"word/_rels/document.xml.rels": dxTestRels([][2]string{{"rId1", "media/emb_same.png"}, {"rId2", "media/emb_big.png"}, {"rId3", "media/emb_diff.png"}, {"rId4", "media/emb.webp"}}),
		"word/media/emb_same.png":      same,
		"word/media/emb_big.png":       big,
		"word/media/emb_diff.png":      diff,
		"word/media/emb.webp":          dxTestWebP(40, 24),
	}
	docxPath := filepath.Join(root, "比对.docx")
	if err := os.WriteFile(docxPath, dxTestZip(t, files), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewFigInventoryTool(root).Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media","match_dir":`+jsonMarshal(matchDir)+`}`))
	if err != nil {
		t.Fatalf("match: %v", err)
	}
	rows := dxTableRows(t, out, "同源比对")
	if len(rows) != 4 {
		t.Fatalf("应 4 行，得 %d:\n%s", len(rows), out)
	}
	if rows[0][15] != "有高清同源（源 20×12，source.png）" {
		t.Errorf("8×5 同图缩放应命中高清同源，得 %q:\n%s", rows[0][15], out)
	}
	if rows[1][15] != "仅缩略图" {
		t.Errorf("40×24 内嵌大于 20×12 源应判仅缩略图，得 %q:\n%s", rows[1][15], out)
	}
	if rows[2][15] != "无同源" {
		t.Errorf("结构完全不同的图应判无同源，得 %q:\n%s", rows[2][15], out)
	}
	if rows[3][3] != "WebP" || rows[3][4] != "40×24" {
		t.Errorf("WebP 应读出像素 40×24，得 %s/%s:\n%s", rows[3][3], rows[3][4], out)
	}
	if rows[3][15] != "格式不支持比对" {
		t.Errorf("WebP 不可解码应判格式不支持比对，得 %q:\n%s", rows[3][15], out)
	}
	// 没给 match_dir：同源列一律 —（不做比对）。
	out2, err := NewFigInventoryTool(root).Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media"}`))
	if err != nil {
		t.Fatalf("no match_dir: %v", err)
	}
	rows2 := dxTableRows(t, out2, "同源比对")
	for i, r := range rows2 {
		if r[15] != "—" {
			t.Errorf("没给 match_dir 时第 %d 行同源列应 —，得 %q", i+1, r[15])
		}
	}
}

// TestFigInventoryDocxExport 导出：文件数与 ledger 行数对得上；section 过滤只出该节。
func TestFigInventoryDocxExport(t *testing.T) {
	root := t.TempDir()
	docxPath, _ := dxBuildSampleDocx(t, root)
	tool := NewFigInventoryTool(root)
	exportDir := filepath.Join(root, "导出")
	out, err := tool.Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media","export_dir":`+jsonMarshal(exportDir)+`}`))
	if err != nil {
		t.Fatalf("export: %v", err)
	}
	if !strings.Contains(out, "已导出 4 张原图") {
		t.Fatalf("回执应注明导出 4 张:\n%s", out)
	}
	entries, err := os.ReadDir(filepath.Join(exportDir, "media"))
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, e := range entries {
		names = append(names, e.Name())
	}
	sort.Strings(names)
	wantNames := []string{"1_image1.png", "2_image2.jpg", "3_image3.gif", "4_image4.png"}
	if !reflect.DeepEqual(names, wantNames) {
		t.Fatalf("导出文件应 %v，得 %v", wantNames, names)
	}
	// ledger.csv：表头 + 4 行数据。
	cf, err := os.Open(filepath.Join(exportDir, "ledger.csv"))
	if err != nil {
		t.Fatal(err)
	}
	recs, err := csv.NewReader(cf).ReadAll()
	cf.Close()
	if err != nil {
		t.Fatal(err)
	}
	if len(recs) != 5 || len(recs[0]) != 16 {
		t.Fatalf("ledger.csv 应 1 表头+4 行、16 列，得 %d 行:%v", len(recs), recs[0])
	}
	recs[0][0] = strings.TrimPrefix(recs[0][0], "\uFEFF") // 去我方写入的 UTF-8 BOM
	if recs[0][0] != "序" {
		t.Fatalf("ledger.csv 表头首列应「序」，得 %q", recs[0][0])
	}
	if recs[1][2] != "word/media/image1.png" || recs[1][6] != "150.0×150.0" {
		t.Fatalf("ledger.csv 首行数据不对: %v", recs[1])
	}
	// ledger.json：字段同表格列。
	jb, err := os.ReadFile(filepath.Join(exportDir, "ledger.json"))
	if err != nil {
		t.Fatal(err)
	}
	var lrows []dxLedgerRow
	if err := json.Unmarshal(jb, &lrows); err != nil {
		t.Fatalf("ledger.json 解析: %v", err)
	}
	if len(lrows) != 4 {
		t.Fatalf("ledger.json 应 4 行，得 %d", len(lrows))
	}
	r0 := lrows[0]
	if r0.Seq != 1 || r0.Media != "word/media/image1.png" || r0.Pixels != "600×300" ||
		r0.PPI != "150.0×150.0" || r0.Exported != "media/1_image1.png" || r0.Group {
		t.Fatalf("ledger.json 首行不对: %+v", r0)
	}
	if !lrows[1].Group || lrows[1].ParaImages != 2 || lrows[1].Pixels != "192×96" {
		t.Fatalf("ledger.json 图组行不对: %+v", lrows[1])
	}
	// 三者对账：导出文件数 == ledger 数据行数 == json 行数。
	if len(names) != len(recs)-1 || len(recs)-1 != len(lrows) {
		t.Fatalf("导出文件 %d / csv 行 %d / json 行 %d 应一致", len(names), len(recs)-1, len(lrows))
	}

	// section 过滤：只出第5章的三张图。
	exportDir2 := filepath.Join(root, "导出2")
	out, err = tool.Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media","export_dir":`+jsonMarshal(exportDir2)+`,"section":"第5章"}`))
	if err != nil {
		t.Fatalf("section: %v", err)
	}
	if !strings.Contains(out, "section=第5章") {
		t.Fatalf("回执应注明 section 过滤:\n%s", out)
	}
	if strings.Contains(out, "第6章") {
		t.Fatalf("section 过滤后不应再列第6章的图:\n%s", out)
	}
	entries2, err := os.ReadDir(filepath.Join(exportDir2, "media"))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries2) != 3 {
		t.Fatalf("section 过滤后应导出 3 张，得 %d", len(entries2))
	}
	jb2, err := os.ReadFile(filepath.Join(exportDir2, "ledger.json"))
	if err != nil {
		t.Fatal(err)
	}
	var lrows2 []dxLedgerRow
	if err := json.Unmarshal(jb2, &lrows2); err != nil {
		t.Fatal(err)
	}
	if len(lrows2) != 3 || lrows2[0].Seq != 1 || lrows2[2].Seq != 3 {
		t.Fatalf("section 过滤的 ledger 应 3 行（序号保留 1~3），得 %+v", lrows2)
	}
}

// TestFigInventoryDocxRefCount 同媒体被正文引用两次 → 每行引用列都记 2；
// 另有一张封面区（首个标题之前）的图，标题路径列应出「—」。
func TestFigInventoryDocxRefCount(t *testing.T) {
	root := t.TempDir()
	img := dxTestPNG(t, 24, 12, func(int, int) uint8 { return 128 })
	relIDs := map[string]string{"image1.png": "rId1", "cover.png": "rId2"}
	paras := []dxTestPara{
		{media: []string{"cover.png"}, extents: [][2]int64{{914400, 457200}}},
		{heading: "第1章 总述"},
		{media: []string{"image1.png"}, extents: [][2]int64{{1828800, 914400}}},
		{text: "说明段落。"},
		{media: []string{"image1.png"}, extents: [][2]int64{{1828800, 914400}}},
	}
	files := map[string][]byte{
		"word/document.xml":            dxTestDocXML(paras, relIDs),
		"word/_rels/document.xml.rels": dxTestRels([][2]string{{"rId1", "media/image1.png"}, {"rId2", "media/cover.png"}}),
		"word/media/image1.png":        img,
		"word/media/cover.png":         dxTestPNG(t, 64, 32, func(int, int) uint8 { return 200 }),
	}
	docxPath := filepath.Join(root, "复用.docx")
	if err := os.WriteFile(docxPath, dxTestZip(t, files), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewFigInventoryTool(root).Execute(context.Background(),
		json.RawMessage(`{"path":`+jsonMarshal(docxPath)+`,"mode":"docx_media"}`))
	if err != nil {
		t.Fatalf("refcount: %v", err)
	}
	rows := dxTableRows(t, out, "同源比对")
	if len(rows) != 3 {
		t.Fatalf("应 3 行，得 %d:\n%s", len(rows), out)
	}
	if rows[0][7] != "—" || rows[0][2] != "word/media/cover.png" {
		t.Errorf("封面区图的标题路径应 —，得 %q/%q:\n%s", rows[0][7], rows[0][2], out)
	}
	if rows[0][13] != "1" {
		t.Errorf("封面图引用列应 1，得 %q", rows[0][13])
	}
	for i, r := range rows[1:] {
		if r[13] != "2" {
			t.Errorf("第 %d 行引用列应 2（同媒体两处引用），得 %q:\n%s", i+1, r[13], out)
		}
		if r[14] != "1" {
			t.Errorf("第 %d 行段内图数应 1，得 %q", i+1, r[14])
		}
	}
}

// TestFigInventoryDocxNegative 负向对照：md 进 docx_media 拒（人话）、坏包拒、
// 非法 mode 拒、zip 缺 document.xml 拒。
func TestFigInventoryDocxNegative(t *testing.T) {
	root := t.TempDir()
	tool := NewFigInventoryTool(root)
	md := filepath.Join(root, "ch.md")
	if err := os.WriteFile(md, []byte("# 第一章\n\n图1-1 示意\n\n![a](fig.png)\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(md)+`,"mode":"docx_media"}`)); err == nil || !strings.Contains(err.Error(), "只接受 .docx") {
		t.Fatalf("docx_media 传 .md 应报「只接受 .docx」，得: %v", err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(md)+`,"mode":"xlsx"}`)); err == nil || !strings.Contains(err.Error(), "mode 只支持") {
		t.Fatalf("非法 mode 应报「mode 只支持」，得: %v", err)
	}
	bad := filepath.Join(root, "坏包.docx")
	if err := os.WriteFile(bad, []byte("hello, not a zip"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(bad)+`,"mode":"docx_media"}`)); err == nil || !strings.Contains(err.Error(), "不是有效的 docx") {
		t.Fatalf("坏包应报「不是有效的 docx」，得: %v", err)
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("[Content_Types].xml")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte(`<?xml version="1.0"?><Types/>`)); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	empty := filepath.Join(root, "空包.docx")
	if err := os.WriteFile(empty, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(empty)+`,"mode":"docx_media"}`)); err == nil || !strings.Contains(err.Error(), "不是有效的 docx") {
		t.Fatalf("缺 document.xml 的包应报「不是有效的 docx」，得: %v", err)
	}
}
