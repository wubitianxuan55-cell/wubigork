package longdocs

// gaeaexport_test.go — 2026-12-19 审计修复回归：
//   ① exportXlsx 此前把正文文本恒写「数据」页，而该页只在首张表 flush 时才
//      存在——表前正文与无表文档的正文全部静默丢失；
//   ② measureTocEntries 目录两遍法的「首个命中页」此前会命到目录页自己
//      （占位目录页本身含全部条目文本），页码恒=目录页。

import (
	"bytes"
	"hash/crc32"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func readSheetCol(t *testing.T, path, sheet string) []string {
	t.Helper()
	f, err := excelize.OpenFile(path)
	if err != nil {
		t.Fatalf("open xlsx: %v", err)
	}
	defer func() { _ = f.Close() }()
	rows, err := f.GetRows(sheet)
	if err != nil {
		t.Fatalf("rows of %s: %v", sheet, err)
	}
	var out []string
	for _, r := range rows {
		if len(r) > 0 {
			out = append(out, r[0])
		}
	}
	return out
}

func TestExportXlsxKeepsBodyText(t *testing.T) {
	// 无表文档：正文落「数据」页（摘要页整页更名），不再静默丢失。
	out1 := filepath.Join(t.TempDir(), "no-table.xlsx")
	in1 := ExportDeliverableInput{Title: "报告", Markdown: "# 报告\n\n第一段正文。\n\n第二段正文。"}
	if err := exportXlsx(in1, out1); err != nil {
		t.Fatalf("exportXlsx no-table: %v", err)
	}
	rows := readSheetCol(t, out1, "数据")
	joined := ""
	for _, r := range rows {
		joined += r + "|"
	}
	if !strings.Contains(joined, "第一段正文。") || !strings.Contains(joined, "第二段正文。") {
		t.Fatalf("body text lost in no-table case: %v", rows)
	}

	// 带表文档：表前正文落「摘要」页标题下；表格进「数据」页。
	out2 := filepath.Join(t.TempDir(), "with-table.xlsx")
	md := "# 报告\n\n表前的一段说明文字。\n\n| 名称 | 数量 |\n|---|---|\n| 水泥 | 10 |\n"
	if err := exportXlsx(ExportDeliverableInput{Title: "报告", Markdown: md}, out2); err != nil {
		t.Fatalf("exportXlsx with-table: %v", err)
	}
	summary := readSheetCol(t, out2, "摘要")
	if len(summary) < 2 || summary[0] != "报告" || !strings.Contains(summary[1], "表前的一段说明文字。") {
		t.Fatalf("body text lost in with-table case (摘要): %v", summary)
	}
	data := readSheetCol(t, out2, "数据")
	if len(data) < 2 || data[0] != "名称" || data[1] != "水泥" {
		t.Fatalf("table lost in 数据 sheet: %v", data)
	}
}

func TestMeasureTocEntriesSkipsTocPage(t *testing.T) {
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error {
		return os.WriteFile(dst, []byte("%PDF-fake"), 0o644)
	}
	// 第 1 页=占位目录（含全部条目文本）；2~4 页=正文页各含一个标题。
	longdocPDFPageTexts = func(path string) ([]string, error) {
		return []string{
			"目录\n第一章 甲 …… 1\n第二章 乙 …… 2\n第三章 丙 …… 3",
			"第一章 甲 正文甲甲甲",
			"第二章 乙 正文乙乙乙",
			"第三章 丙 正文丙丙丙",
		}, nil
	}
	in := ExportDeliverableInput{TocEntries: []ExportTocEntry{
		{Text: "第一章 甲", Level: 1, Page: "—"},
		{Text: "第二章 乙", Level: 1, Page: "—"},
		{Text: "第三章 丙", Level: 1, Page: "—"},
	}}
	fake := filepath.Join(t.TempDir(), "pass1.docx")
	if err := os.WriteFile(fake, []byte("docx"), 0o644); err != nil {
		t.Fatal(err)
	}
	got, err := measureTocEntries(in, func(ExportDeliverableInput) (ExportDeliverableResult, error) {
		return ExportDeliverableResult{Path: "pass1.docx"}, nil
	}, func(string) (string, error) { return fake, nil })
	if err != nil {
		t.Fatalf("measureTocEntries: %v", err)
	}
	want := []string{"2", "3", "4"}
	for i, e := range got {
		if e.Page != want[i] {
			t.Fatalf("entry %d page=%s want %s（命中目录页=自匹配未防）", i, e.Page, want[i])
		}
	}
}

// TestPngDecodeRejectsHugeImage pngDecode 的解压炸弹闸（2026-12-19 审计）：
// IHDR 声明超大宽高的 PNG 直接拒绝，不进整幅解压。
func TestPngDecodeRejectsHugeImage(t *testing.T) {
	chunk := func(typ string, data []byte) []byte {
		buf := bytes.NewBuffer(nil)
		lenBytes := []byte{byte(len(data) >> 24), byte(len(data) >> 16), byte(len(data) >> 8), byte(len(data))}
		buf.Write(lenBytes)
		buf.WriteString(typ)
		buf.Write(data)
		sum := crc32.ChecksumIEEE(append([]byte(typ), data...))
		buf.Write([]byte{byte(sum >> 24), byte(sum >> 16), byte(sum >> 8), byte(sum)})
		return buf.Bytes()
	}
	ihdr := make([]byte, 13)
	// width=20000, height=20000（4 亿像素，远超上限）；bit depth 8，色型 2（RGB）
	ihdr[0], ihdr[1], ihdr[2], ihdr[3] = 0, 0, 0x4E, 0x20
	ihdr[4], ihdr[5], ihdr[6], ihdr[7] = 0, 0, 0x4E, 0x20
	ihdr[8] = 8
	ihdr[9] = 2
	fake := bytes.NewBuffer(nil)
	fake.Write([]byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'})
	fake.Write(chunk("IHDR", ihdr))
	fake.Write(chunk("IEND", nil))

	path := filepath.Join(t.TempDir(), "bomb.png")
	if err := os.WriteFile(path, fake.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	if _, err := pngDecode(f); err == nil {
		t.Fatal("huge IHDR must be rejected by pngDecode")
	} else if !bytes.Contains([]byte(err.Error()), []byte("尺寸超限")) {
		t.Fatalf("unexpected error: %v", err)
	}
}

// TestLdvDecodeImageAcceptsSmall 正常小图照常解码（闸不误伤）。
func TestLdvDecodeImageAcceptsSmall(t *testing.T) {
	small := image.NewRGBA(image.Rect(0, 0, 8, 8))
	dir := t.TempDir()
	path := filepath.Join(dir, "small.png")
	fh, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := png.Encode(fh, small); err != nil {
		_ = fh.Close()
		t.Fatal(err)
	}
	_ = fh.Close()
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	img, err := ldvDecodeImage(f)
	if err != nil {
		t.Fatalf("small image must decode: %v", err)
	}
	if img.Bounds().Dx() != 8 || img.Bounds().Dy() != 8 {
		t.Fatalf("unexpected bounds: %v", img.Bounds())
	}
}
