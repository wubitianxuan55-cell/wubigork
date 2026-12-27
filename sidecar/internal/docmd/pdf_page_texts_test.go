package docmd

// pdf_page_texts_test.go — 2026-12-27 造价场工具自测（file_search 全工作区检索
// 168 秒）钉出的 pdfPageTexts 重扫缺陷的回归：输出与旧实现逐字一致，且在
// 「大量 BT/ET 字节对 + 没有页对象」的膨胀图像数据上不再平方级重扫。

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

// pdfPageTextsRef 旧实现原样（每遇到一个 BT..ET 块都从当前位置重扫余下全文找
// 页对象）——留作对照，新实现的输出必须与它逐字相同。
func pdfPageTextsRef(content string) []string {
	pages := make([]string, 0, 16)
	curPage := -1
	pos := 0
	for {
		relBT := strings.Index(content[pos:], "BT")
		relPG := findPageType(content[pos:])
		if relPG >= 0 && (relBT < 0 || relPG < relBT) {
			curPage++
			pos += relPG + 1
			continue
		}
		if relBT < 0 {
			break
		}
		afterBT := pos + relBT + len("BT")
		etIdx := strings.Index(content[afterBT:], "ET")
		if etIdx < 0 {
			break
		}
		etPos := afterBT + etIdx
		text := extractPDFText(content[afterBT:etPos])
		if strings.TrimSpace(text) != "" {
			if curPage < 0 {
				curPage = 0
			}
			for len(pages) <= curPage {
				pages = append(pages, "")
			}
			if pages[curPage] == "" {
				pages[curPage] = text
			} else {
				pages[curPage] += "\n" + text
			}
		}
		pos = etPos + len("ET")
	}
	return pages
}

func TestPDFPageTextsMatchesReference(t *testing.T) {
	cases := map[string]string{
		"空":                "",
		"无页对象只有一块":         "BT (你好) Tj ET",
		"两页各一块":            "/Type /Page BT (甲) Tj ET /Type /Page BT (乙) Tj ET",
		"页在前文本在后":          "/Type /Page q 1 0 0 1 0 0 cm BT /F1 12 Tf (x) Tj ET Q",
		"/Pages 不算页":       "/Type /Pages /Type /Page BT (a) Tj ET",
		"无空格写法":            "/Type/Page BT (a) Tj ET /Type/Page BT (b) Tj ET",
		"FontType 之类不算":    "/FontType /Type /Page BT (a) Tj ET",
		"BT 无 ET":          "BT (lost",
		"图像字节对无页对象":        "xxBTyyETzzBTwwETqqBTeeET",
		"页对象夹在字节对之间":       "BTzzET/Type /PageBTqqET/Type /Page BT (真) Tj ET",
		"同页多块":             "/Type /Page BT (1) Tj ET BT (2) Tj ET",
		"TJ 数组不算（旧实现同样不取）": "/Type /Page BT [(a) 5 (b)] TJ ET",
		"页对象正好在起点且前一字节是 name 字符": "abc/Type /Page BT (edge) Tj ET",
	}
	for name, content := range cases {
		got := pdfPageTexts(content)
		want := pdfPageTextsRef(content)
		if len(got) != len(want) {
			t.Errorf("%s: 页数 %d want %d（got %q want %q）", name, len(got), len(want), got, want)
			continue
		}
		for i := range got {
			if got[i] != want[i] {
				t.Errorf("%s: 第 %d 页文本 %q want %q", name, i+1, got[i], want[i])
			}
		}
	}
	// 量具自检：对照实现得真的在干活（别拿两个空结果互比）。
	if got := pdfPageTextsRef("/Type /Page BT (甲) Tj ET"); len(got) != 1 || got[0] != "甲" {
		t.Fatalf("对照实现自检失败: %q", got)
	}
}

// TestPDFPageTextsNoQuadraticRescan 膨胀后的扫描件形态：几十 MB 的图像字节里散着
// 上万个「BT…ET」字节对、没有页对象——旧实现每对都重扫余下全文（实测一份 12 MB
// 的 PDF 要 57 秒），新实现必须是线性一遍。
func TestPDFPageTextsNoQuadraticRescan(t *testing.T) {
	var b bytes.Buffer
	unit := "BT" + strings.Repeat("\x91\x37\xa5", 600) + "ET" + strings.Repeat("\x00\xff\x12", 300)
	for b.Len() < 24<<20 {
		b.WriteString(unit)
	}
	content := b.String()
	start := time.Now()
	pages := pdfPageTexts(content)
	if d := time.Since(start); d > 5*time.Second {
		t.Fatalf("24MB 无页对象内容应在秒级扫完（线性），实际 %s", d)
	}
	// 图像字节里解不出文字：结果为空（与旧实现一致——小样本上已逐字对照）。
	if len(pages) != 0 {
		t.Fatalf("图像字节不应解出文本: %q", pages)
	}
}
