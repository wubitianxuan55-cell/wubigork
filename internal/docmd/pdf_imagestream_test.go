package docmd

import (
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// 2026-11-30 太化南厂实弹：68 页复印机扫描件（ApeosPort-V，PDF 1.3，每页一个
// DCTDecode 图像流）经 format_convert to=md 返回了 7MB 原始字节并报成功。
// 根因三层：isTextStreamBody 只认子串（一页 JPEG 四五百 KB，随机字节里必然凑齐
// "BT""ET""Tj"）→ 图像流被当文字流留下 → extractRawText 的可打印过滤把它洗成
// 「字母数字符号串」→ meaningfulText 英文支线放行。下面按三层各钉一条。

// naiveTextStream 根修前的流分类口径（子串 + 体积），用来证明夹具复现得了旧 bug。
func naiveTextStream(body []byte) bool {
	s := string(body)
	return len(s) <= 1<<20 && strings.Contains(s, "BT") && strings.Contains(s, "ET") &&
		(strings.Contains(s, "Tj") || strings.Contains(s, "TJ"))
}

// copierJPEGStream 一页「复印机扫描 JPEG」的替身：伪随机字节 + JFIF 头。
func copierJPEGStream(rng *rand.Rand, size int) []byte {
	for attempt := 0; attempt < 500; attempt++ {
		body := make([]byte, size)
		_, _ = rng.Read(body)
		if naiveTextStream(body) {
			copy(body, []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0})
			return body
		}
	}
	panic("夹具生成失败：随机流体里凑不齐 BT/ET/Tj 子串")
}

// buildCopierScanPDF 复印件扫描 PDF 的最小替身：每页一个 DCTDecode 图像流，
// 没有文字层；字典与流结构和 ApeosPort 产物同型。
func buildCopierScanPDF(t testing.TB, pages, streamBytes int) string {
	t.Helper()
	rng := rand.New(rand.NewSource(20261130))
	var sb strings.Builder
	sb.WriteString("%PDF-1.3\n%\n/CreationDate (D:20261020143103+08'00')\n/Creator (ApeosPort-V C5575)\n")
	for i := 1; i <= pages; i++ {
		img := copierJPEGStream(rng, streamBytes)
		fmt.Fprintf(&sb, "/Type /Page\n/Contents [ %d 0 R ]\n/Im%d %d 0 R\n", 2*i, i, 2*i+1)
		fmt.Fprintf(&sb, "<< /Length %d /Type /XObject /Subtype /Image /Width 2480 /Height 3508 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode >>\nstream\n", len(img))
		sb.Write(img)
		sb.WriteString("\nendstream\nendobj\n")
	}
	sb.WriteString("%%EOF\n")
	path := filepath.Join(t.TempDir(), fmt.Sprintf("copier-scan-%d-%d.pdf", pages, streamBytes))
	if err := os.WriteFile(path, []byte(sb.String()), 0o644); err != nil {
		t.Fatalf("write pdf: %v", err)
	}
	return path
}

// TestIsTextStreamBody_DictAndTokens 流分类先看字典、再认独立成记号的操作符。
func TestIsTextStreamBody_DictAndTokens(t *testing.T) {
	const content = "BT /F1 12 Tf 72 720 Td (hello) Tj ET"
	cases := []struct {
		name       string
		dict, body string
		want       bool
	}{
		{"真文本内容流", "<< /Length 40 >>", content, true},
		{"Flate 解压后的文本流", "<< /Length 40 /Filter /FlateDecode >>", content, true},
		{"图像流里带文本操作符", "<< /Subtype /Image /Filter /DCTDecode >>", content, false},
		{"图像流字典无空格写法", "<</Subtype/Image/Filter/DCTDecode>>", content, false},
		{"内嵌字体程序", "<< /Length1 2222 /Length2 333 >>", content, false},
		{"子串黏在别的字节上", "<< /Length 40 >>", "xABT yETz (wTjv) aTJk", false},
		{"数组紧贴操作符算独立记号", "<< /Length 40 >>", "BT [(a) 5 (b)]TJ ET", true},
		{"超过 1MiB", "<< /Length 40 >>", strings.Repeat("x", 1<<20) + content, false},
	}
	for _, c := range cases {
		if got := isTextStreamBody(c.dict, c.body); got != c.want {
			t.Errorf("%s: isTextStreamBody = %v, want %v", c.name, got, c.want)
		}
	}
}

// TestStripNonTextStreams_DropsCopierImages 图像流整块剔除，字节不外漏。
func TestStripNonTextStreams_DropsCopierImages(t *testing.T) {
	data, err := os.ReadFile(buildCopierScanPDF(t, 3, 420_000))
	if err != nil {
		t.Fatal(err)
	}
	stripped := stripNonTextStreams(string(data))
	if strings.Contains(stripped, "JFIF") {
		t.Fatalf("图像流字节不得留在文本视图里（长度 %d）", len(stripped))
	}
	if got := extractRawText(data); got != "" {
		r := []rune(got)
		t.Fatalf("复印件扫描件没有文字层，兜底提取应回空串（走 OCR），实际 %d 字符 head=%q", len(r), r[:min(60, len(r))])
	}
}

// TestConvertPreservingImages_CopierScanNotGarbage 端到端：format_convert 的入口
// （WPS 优先）遇到复印件扫描件，WPS 关闭、本地 OCR 不可用时必须如实报错并指出
// 走到了 OCR，而不是把可打印残渣当正文报成功。
func TestConvertPreservingImages_CopierScanNotGarbage(t *testing.T) {
	t.Setenv("GAEA_WPS_PDF", "0")
	forbidOCR(t)
	path := buildCopierScanPDF(t, 4, 430_000)

	md, _, _, _, err := ConvertPreservingImages(path, "", 0)
	if err == nil {
		t.Fatalf("扫描件转换失败应报错，实际回成功 %d 字符 head=%q", len(md), []rune(md)[:min(40, len([]rune(md)))])
	}
	if !strings.Contains(err.Error(), "pdftoppm") {
		t.Fatalf("应落到本地 OCR 渲染路径（报 pdftoppm 缺失），得到 err=%v", err)
	}
	if LooksLikeRawPDFDump(md) || strings.Contains(md, "JFIF") {
		t.Fatalf("不得返回原始字节：%q", []rune(md)[:min(40, len([]rune(md)))])
	}
}

// TestConvertPreservingImages_RawTextFallbackPrefersWPS BT/ET 读不出正文、原始字节
// 兜底筛出了字面串：WPS 优先口径下先让 WPS 在线识别读，WPS 没成才用兜底结果。
func TestConvertPreservingImages_RawTextFallbackPrefersWPS(t *testing.T) {
	// 没有 BT/ET 块、字面串裸放在对象之间：BT/ET 提取为空，原始字节兜底能筛出文字。
	data := "%PDF-1.4\n1 0 obj\n<</Type/Page>>\nendobj\n" +
		"Fujian Environmental Monitoring Fee Guide\n" +
		"Water quality pH COD total nitrogen\n" +
		"水质监测每点位每次收费三百元至八百元\n" +
		"trailer\n%%EOF\n"
	path := filepath.Join(t.TempDir(), "literal.pdf")
	if err := os.WriteFile(path, []byte(data), 0o644); err != nil {
		t.Fatal(err)
	}
	forbidOCR(t)

	s := stubWpsBoth(t, "", "# 在线识别结果")
	md, _, _, _, err := ConvertPreservingImages(path, "", 0)
	if err != nil || !strings.Contains(md, "在线识别结果") {
		t.Fatalf("WPS 优先：应返回在线识别结果，得到 md=%q err=%v", md, err)
	}
	if !*s.scanned || *s.text {
		t.Fatalf("应只走在线识别通路：text=%v scanned=%v", *s.text, *s.scanned)
	}

	// WPS 没成：兜底结果照常可用（没被丢掉）。
	stubWpsBoth(t, "", "")
	md, _, _, _, err = ConvertPreservingImages(path, "", 0)
	if err != nil || !strings.Contains(md, "Fujian Environmental") {
		t.Fatalf("WPS 失败后应回原始字节兜底结果，得到 md=%q err=%v", md, err)
	}
}

// TestPDFToMarkdownScanned_ForcesOnlineOCR scanned=true 的强制路线：有文字层也走
// 在线识别，不碰文字型通路。
func TestPDFToMarkdownScanned_ForcesOnlineOCR(t *testing.T) {
	s := stubWpsBoth(t, "文字型结果", "在线识别结果")
	md, total, truncated, _, err := PDFToMarkdownScanned(buildPagePDF(t, 2), "", 0, true)
	if err != nil || md != "在线识别结果" || total != 2 || truncated {
		t.Fatalf("强制扫描件路线：md=%q total=%d truncated=%v err=%v", md, total, truncated, err)
	}
	if !*s.scanned || *s.text {
		t.Fatalf("应只走在线识别通路：text=%v scanned=%v", *s.text, *s.scanned)
	}
}

// TestPDFToMarkdownScanned_LocalOCRAfterWPSFailure WPS 没成落本地 OCR；本地也没有时
// 真因两头都带上。
func TestPDFToMarkdownScanned_LocalOCRAfterWPSFailure(t *testing.T) {
	stubWpsBoth(t, "文字型结果", "")
	forbidOCR(t)
	_, _, _, _, err := PDFToMarkdownScanned(buildPagePDF(t, 2), "", 0, false)
	if err == nil || !strings.Contains(err.Error(), "WPS 在线 OCR 没成功") || !strings.Contains(err.Error(), "pdftoppm") {
		t.Fatalf("应报 WPS 与本地 OCR 两头的原因：%v", err)
	}
}

// TestRawTextJunky 可打印垃圾的性状闸：随机可打印字节判垃圾；真英文、中文表格、
// 纯数字不误伤。
func TestRawTextJunky(t *testing.T) {
	rng := rand.New(rand.NewSource(7))
	randomPrintable := make([]byte, 3000)
	for i := range randomPrintable {
		randomPrintable[i] = byte(32 + rng.Intn(95))
	}
	cases := []struct {
		name string
		in   string
		want bool
	}{
		{"随机可打印字节（JPEG 流洗出来的形态）", string(randomPrintable), true},
		{"真英文散文", "The environmental monitoring guidance price applies to all institutions in Fujian province. The fee standard is determined by monitoring points, frequency and project complexity.", false},
		{"中文表格混排", "类别 项目 收费标准\n水质 pH值 80\n噪声 厂界噪声 200\n大气 颗粒物 180", false},
		{"定额行（编码 名称 单位 单价）", "D19C 地面硬化200mm厚C20 m2 85.5\nD20A 洗车台成品 座 12000", false},
		{"纯数字表格（字母不足不判）", "1,234.56\n789.01\n12.5\n300", false},
		{"空串", "", false},
	}
	for _, c := range cases {
		if got := rawTextJunky(c.in); got != c.want {
			t.Errorf("%s: rawTextJunky = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestLooksLikeRawPDFDump(t *testing.T) {
	if !LooksLikeRawPDFDump("%PDF-1.3\n%\n/CreationDate (D:2026)") {
		t.Error("PDF 文件头开头应判原始字节流")
	}
	if LooksLikeRawPDFDump("# 文档转换: 投标报价.pdf\n\n%PDF-1.3") {
		t.Error("带包装头的正文不归本函数判（调用方在包装前判）")
	}
	if LooksLikeRawPDFDump("第一章 总则\n本章说明 %PDF- 相关字样出现在正文中间") {
		t.Error("正文中间出现字样不算")
	}
}
