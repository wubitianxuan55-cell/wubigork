// format_convert_v4_test.go — V4 format_convert_test.go + _pages_test.go +
// _scanned_test.go 的移植批（V4 测试函数名原样保留，对账按函数名）。与 V4
// 断言不同处是 V5 有意差异，逐处注明：
//   - V4 的错误码信封（Error [FORMAT_…]: …）→ V5 裸 error，断言改错误文案子串；
//   - 相对 output 需带 workspace 锚（V5 新落点口径）；
//   - 带 docx 图夹具改纯 Go 现拼（V4 用 python-docx）：夹具带一个合并网格
//     小表 → 命中脏文档签名 → 恒走原生重建路线保图（data URI），不依赖本机
//     markitdown 的取图行为。
//
// 只移植不依赖外部二进制的用例（转换链一律打桩；docx 用手写最小 zip，不需
// markitdown/soffice/WPS）。未移植并注明依赖（见台账分片）：
//   - TestFormatConvertPreserveImagesWritePaths / ToExcel_WritePaths —— V4 宿主
//     WritePaths 声明面，V5 旁车无此层（formatconvert.go 头注）。
package officetools

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"gaea-sidecar/internal/docmd"
)

// writeMinimalDocx 最小结构合法 docx（仅 word/document.xml），内置 docx 解析器
// 可读——markitdown 在不在都不影响断言（V4 同名帮手同形）。
func writeMinimalDocx(t *testing.T) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "sample.docx")
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatalf("zip create: %v", err)
	}
	docXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>项目周报</w:t></w:r></w:p>
  </w:body>
</w:document>`
	if _, err := w.Write([]byte(docXML)); err != nil {
		t.Fatalf("zip write: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	if err := os.WriteFile(path, buf.Bytes(), 0o644); err != nil {
		t.Fatalf("write docx: %v", err)
	}
	return path
}

// writeDocxWithImage 纯 Go 拼一个带内嵌图的 docx（V4 用 python-docx 造；V5
// 旁车测试不依赖 python）。word/media 一张 1×1 PNG + document.xml 里带
// r:embed 引用的 drawing；另附一个 gridSpan 合并格小表命中脏文档签名，保证
// 恒走原生重建路线（data URI 内嵌），不依赖 markitdown 的取图行为。
func writeDocxWithImage(t *testing.T, dir, name string) string {
	t.Helper()
	const pngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Wl9sAAAAASUVORK5CYII="
	raw, err := base64.StdEncoding.DecodeString(pngB64)
	if err != nil {
		t.Fatal(err)
	}
	docXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>第一章 工艺</w:t></w:r></w:p>
    <w:p><w:r><w:t>工艺流程图如下：</w:t></w:r></w:p>
    <w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="237490" cy="237490"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="figure.png"/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="237490" cy="237490"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
    <w:tbl><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>合并格</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
  </w:body>
</w:document>`
	rels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
</Relationships>`
	ct := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
	files := map[string]string{
		"[Content_Types].xml":          ct,
		"_rels/.rels":                  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
		"word/document.xml":            docXML,
		"word/_rels/document.xml.rels": rels,
		"word/media/image1.png":        string(raw),
	}
	p := filepath.Join(dir, name)
	if err := os.WriteFile(p, zipOf(t, files), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// 输出文件的父目录不存在时自动创建（与 write_file 行为一致）。
func TestFormatConvertWritesOutputFile(t *testing.T) {
	docx := writeMinimalDocx(t)
	out := filepath.Join(t.TempDir(), "nested", "deep", "converted.md")
	args, err := json.Marshal(map[string]string{"path": docx, "output": out})
	if err != nil {
		t.Fatalf("marshal args: %v", err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !strings.Contains(res, "已转换并保存为") {
		t.Errorf("unexpected result: %s", res)
	}
	data, err := os.ReadFile(out)
	if err != nil {
		t.Fatalf("output file not generated: %v", err)
	}
	if !strings.HasPrefix(string(data), "# 文档转换:") {
		t.Errorf("unexpected output content: %.120s", data)
	}
}

// preserve_images=true：内嵌图外置到 -assets、md 改相对引用、回执说明张数。
func TestFormatConvertPreservesDocxImages(t *testing.T) {
	dir := t.TempDir()
	docx := writeDocxWithImage(t, dir, "with-image.docx")
	outPath := filepath.Join(dir, "converted", "方案.md")
	args, err := json.Marshal(map[string]any{
		"path": docx, "output": outPath, "preserve_images": true,
	})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !strings.Contains(res, "保留图片 1 张") {
		t.Fatalf("回执未说明图片: %s", res)
	}
	md, err := os.ReadFile(outPath)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(md), "data:image/") || !strings.Contains(string(md), "方案-assets/") {
		t.Fatalf("Markdown 图片未外置: %.800s", md)
	}
	entries, err := os.ReadDir(filepath.Join(filepath.Dir(outPath), "方案-assets"))
	if err != nil || len(entries) != 1 {
		t.Fatalf("sidecar 图片: %v %+v", err, entries)
	}
}

// 不给 output 时图片没法随文本交付：回执里不能带 data URI，正文保留并说明
// 图片去向（几百页的 PDF 原样回是几 MB 的 base64）。
func TestFormatConvertNoOutputStripsDataImages(t *testing.T) {
	dir := t.TempDir()
	docx := writeDocxWithImage(t, dir, "with-image.docx")
	args, err := json.Marshal(map[string]any{"path": docx})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if strings.Contains(res, "data:image/") {
		t.Fatalf("不落盘时不得把 data URI 回给模型: %.600s", res)
	}
	if !strings.Contains(res, "工艺流程图如下") || !strings.Contains(res, "内嵌图片 1 张未随文本返回") {
		t.Fatalf("正文应保留并说明图片去向: %.600s", res)
	}
}

// 落盘但不保图时产物只含文字（2026-11-28 黄甲反馈：此前 base64 原样内嵌进
// 落盘的 md——50MB 的方案转出 53MB），回执说明图片去向。
func TestFormatConvertOutputWithoutPreserveStripsDataImages(t *testing.T) {
	dir := t.TempDir()
	docx := writeDocxWithImage(t, dir, "with-image.docx")
	out := filepath.Join(dir, "converted.md")
	args, err := json.Marshal(map[string]any{"path": docx, "output": out})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	data, err := os.ReadFile(out)
	if err != nil {
		t.Fatalf("output file not generated: %v", err)
	}
	if strings.Contains(string(data), "data:image/") {
		t.Fatalf("不保图落盘时产物不得带 base64 图片: %.600s", data)
	}
	if !strings.Contains(string(data), "工艺流程图如下") {
		t.Fatalf("正文应保留: %.600s", data)
	}
	for _, want := range []string{"内嵌图片 1 张未导出", "preserve_images=true"} {
		if !strings.Contains(res, want) {
			t.Fatalf("回执应说明图片去向（含 %q）: %.600s", want, res)
		}
	}
}

// ── 页数口径（V4 format_convert_pages_test.go）──────────────────────────

// stubConvert 按页规格返回可预测正文并记下每次调用的规格（V4 同名帮手同形，
// capForTest 与 docmd.capPageSpec 同口径的桩内复刻：空规格超限 → 前 500 页）。
func stubConvert(t *testing.T, total int) *[]string {
	t.Helper()
	orig := convertPreservingImagesReport
	var seen []string
	convertPreservingImagesReport = func(_, pages string, maxPages int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		seen = append(seen, pages)
		eff, truncated, err := func() (string, bool, error) {
			if pages == "" {
				if total > maxPages {
					return "1-500", true, nil
				}
				return "", false, nil
			}
			return pages, false, nil
		}()
		if err != nil {
			return "", total, false, 0, nil, err
		}
		return "正文[" + eff + "]", total, truncated, 0, nil, nil
	}
	t.Cleanup(func() { convertPreservingImagesReport = orig })
	return &seen
}

func pdfPath(t *testing.T) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "包1技术标V5.pdf")
	if err := os.WriteFile(p, []byte("%PDF-1.4\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// 截断要响：回执与文件头尾都醒目标出缺了哪几页与续转办法（2026-11-27 AI 反馈 #6）。
func TestFormatConvert_TruncationIsLoud(t *testing.T) {
	stubConvert(t, 676)
	out := filepath.Join(t.TempDir(), "out", "book.md")
	args, _ := json.Marshal(map[string]string{"path": pdfPath(t), "output": out})
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("转换应成功: %v", err)
	}
	for _, want := range []string{"页数：共 676 页", "只转换了第 1–500 页，缺第 501–676 页", "pages=501-676", "all_pages=true"} {
		if !strings.Contains(res, want) {
			t.Errorf("回执应含 %q：%s", want, res)
		}
	}
	data, _ := os.ReadFile(out)
	md := string(data)
	head := md[:min(len(md), 600)]
	tail := md[max(0, len(md)-500):]
	if !strings.Contains(head, "本文档不完整") || !strings.Contains(head, "第 501–676 页缺失") {
		t.Errorf("文件头应有醒目的不完整告警：%s", head)
	}
	if !strings.Contains(tail, "[!WARNING]") || !strings.Contains(tail, "转换在第 500 页之后截断") {
		t.Errorf("文件尾（截断处）应有告警块：%s", tail)
	}
}

// pages=501-676 后半段区间照常转换，回执写明本次区间。
func TestFormatConvert_LaterPageRange(t *testing.T) {
	calls := stubConvert(t, 676)
	out := filepath.Join(t.TempDir(), "part2.md")
	args, _ := json.Marshal(map[string]string{"path": pdfPath(t), "output": out, "pages": "501-676"})
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("后半段区间应可转换: %v", err)
	}
	if len(*calls) != 1 || (*calls)[0] != "501-676" {
		t.Fatalf("应原样把区间交给转换链：%v", *calls)
	}
	if !strings.Contains(res, "页数：共 676 页，本次 pages=501-676") {
		t.Errorf("回执应写明本次区间：%s", res)
	}
	if data, _ := os.ReadFile(out); strings.Contains(string(data), "本文档不完整") {
		t.Error("显式区间不是截断，文件里不该有不完整告警")
	}
}

// all_pages=true：超限自动分段转完再拼接，回执汇总各段页码，正文按页序。
func TestFormatConvert_AllPagesSegments(t *testing.T) {
	calls := stubConvert(t, 676)
	out := filepath.Join(t.TempDir(), "whole.md")
	args, _ := json.Marshal(map[string]any{"path": pdfPath(t), "output": out, "all_pages": true})
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("all_pages 应成功: %v", err)
	}
	if strings.Join(*calls, "|") != "|501-676" {
		t.Fatalf("应先整份试一次、再从 501 起续转：%v", *calls)
	}
	if !strings.Contains(res, "共 676 页，分 2 段转换（1-500、501-676），已全部转换") {
		t.Errorf("回执应汇总各段页码：%s", res)
	}
	data, _ := os.ReadFile(out)
	md := string(data)
	if !strings.Contains(md, "已全部转换") || !strings.Contains(md, "正文[1-500]") || !strings.Contains(md, "正文[501-676]") ||
		strings.Index(md, "正文[1-500]") > strings.Index(md, "正文[501-676]") {
		t.Errorf("各段正文应按页序拼接：%.300s", md)
	}
	if strings.Contains(md, "本文档不完整") {
		t.Error("整份转完不该有不完整告警")
	}
}

// all_pages 参数校验：须给 output、与 pages 互斥、只对 PDF→md；续转中途失败点明
// 段落与已完成段数、不留半份成功文件。
func TestFormatConvert_AllPagesValidation(t *testing.T) {
	run := func(m map[string]any) error {
		args, _ := json.Marshal(m)
		_, err := NewFormatConvertTool("").Execute(context.Background(), args)
		return err
	}
	p := pdfPath(t)
	for name, m := range map[string]map[string]any{
		"no output":     {"path": p, "all_pages": true},
		"with pages":    {"path": p, "output": "x.md", "all_pages": true, "pages": "1-3"},
		"to=docx":       {"path": p, "output": "x.docx", "all_pages": true, "to": "docx"},
		"non-pdf input": {"path": filepath.Join(t.TempDir(), "a.docx"), "output": "x.md", "all_pages": true},
	} {
		if err := run(m); err == nil {
			t.Errorf("%s：all_pages 应被参数校验拒绝", name)
		}
	}
	stubConvert(t, 1200)
	orig := convertPreservingImagesReport
	convertPreservingImagesReport = func(_, pages string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		if pages == "1001-1200" {
			return "", 1200, false, 0, nil, errors.New("WPS 超时")
		}
		return "正文[" + pages + "]", 1200, pages == "", 0, nil, nil
	}
	t.Cleanup(func() { convertPreservingImagesReport = orig })
	out := filepath.Join(t.TempDir(), "whole.md")
	args, _ := json.Marshal(map[string]any{"path": p, "output": out, "all_pages": true})
	_, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "第 1001-1200 页续转失败") || !strings.Contains(err.Error(), "前 2 段已转出") {
		t.Fatalf("续转失败应点名段落与已完成段数：%v", err)
	}
	if _, serr := os.Stat(out); !os.IsNotExist(serr) {
		t.Error("失败时不应留下半份成功文件")
	}
}

// ── 取消语义与扫描件路线（V4 format_convert_test.go / _scanned_test.go）────

// 用户按停止：立即返回 context.Canceled，转换后台跑完即弃、不落盘。
func TestFormatConvert_CancelReturnsImmediatelyAndWritesNothing(t *testing.T) {
	orig := convertPreservingImagesReport
	release := make(chan struct{})
	started := make(chan struct{})
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		close(started)
		<-release
		return "# 慢转换的结果", 1, false, 0, nil, nil
	}
	t.Cleanup(func() { convertPreservingImagesReport = orig })

	dir := t.TempDir()
	out := filepath.Join(dir, "converted.md")
	args, err := json.Marshal(map[string]string{"path": "a.pdf", "output": out})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		_, err := NewFormatConvertTool(dir).Execute(ctx, args)
		done <- err
	}()
	select {
	case <-started:
	case <-time.After(5 * time.Second):
		t.Fatal("转换没有启动")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("取消后应返回 context.Canceled，得到 %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("取消后应立即返回，不该等转换结束")
	}
	close(release)
	time.Sleep(200 * time.Millisecond)
	if _, err := os.Stat(out); !os.IsNotExist(err) {
		t.Fatalf("取消后不得落盘，Stat err=%v", err)
	}
}

// to=md 带 scanned=true 走强制扫描件路线（不再经自动判断），回执带正文与页数。
func TestFormatConvertScannedForcesScannedRoute(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	origScan, origAuto := convertScannedPDF, convertPreservingImagesReport
	t.Cleanup(func() { convertScannedPDF, convertPreservingImagesReport = origScan, origAuto })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		t.Error("scanned=true 不应再走自动判断路线")
		return "", 0, false, 0, nil, errors.New("自动判断路线不该跑")
	}
	called, gotKeep := false, false
	convertScannedPDF = func(_, _ string, _ int, keepImages bool) (string, int, bool, int, error) {
		called, gotKeep = true, keepImages
		return "在线识别正文", 68, false, 0, nil
	}
	args, err := json.Marshal(map[string]any{"path": pdf, "to": "md", "scanned": "true"})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !called || !gotKeep {
		t.Fatalf("应走强制扫描件路线并保留图片交调用方处理：called=%v keep=%v", called, gotKeep)
	}
	if !strings.Contains(res, "在线识别正文") || !strings.Contains(res, "共 68 页") {
		t.Fatalf("回执应带强制路线的正文与页数：%q", res)
	}
}

// 强制路线失败如实报出（V5 裸 error：断言文案子串；V4 还断言 FORMAT_CONVERT_FAILED
// 错误码信封——V5 无信封层，不钉）。
func TestFormatConvertScannedRouteErrorsPropagate(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	origScan, origAuto := convertScannedPDF, convertPreservingImagesReport
	t.Cleanup(func() { convertScannedPDF, convertPreservingImagesReport = origScan, origAuto })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		t.Error("强制路线失败后不该回落自动判断路线")
		return "", 0, false, 0, nil, errors.New("自动判断路线不该跑")
	}
	convertScannedPDF = func(_, _ string, _ int, _ bool) (string, int, bool, int, error) {
		return "", 68, false, 0, errors.New("WPS 在线 OCR 没成功（未登录）；本地 OCR 也没成功：需要 pdftoppm")
	}
	args, err := json.Marshal(map[string]any{"path": pdf, "to": "md", "scanned": "true"})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "pdftoppm") || res != "" {
		t.Fatalf("应如实报失败：%v / %q", err, res)
	}
}

// 转换器把原始字节当正文交回（docmd 根修前的病态）：入口如实报失败并指路，
// 不回给模型，也不落盘。
func TestFormatConvertRejectsRawPDFDump(t *testing.T) {
	pdf := filepath.Join(t.TempDir(), "scan.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4\n%%EOF\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	orig := convertPreservingImagesReport
	t.Cleanup(func() { convertPreservingImagesReport = orig })
	convertPreservingImagesReport = func(_, _ string, _ int) (string, int, bool, int, *docmd.DocxRebuildReport, error) {
		return "%PDF-1.3\n%\n/CreationDate (D:20261020143103+08'00')\n" + strings.Repeat("JFIF", 100), 68, false, 0, nil, nil
	}
	args, _ := json.Marshal(map[string]any{"path": pdf, "to": "md"})
	res, err := NewFormatConvertTool("").Execute(context.Background(), args)
	if err == nil || !strings.Contains(err.Error(), "to=xlsx") || res != "" {
		t.Fatalf("原始字节流应报失败并指路：%v / %q", err, res)
	}
	out := filepath.Join(t.TempDir(), "out.md")
	args, _ = json.Marshal(map[string]any{"path": pdf, "to": "md", "output": out})
	if _, err := NewFormatConvertTool("").Execute(context.Background(), args); err == nil {
		t.Fatal("落盘分支同样要拦")
	}
	if _, statErr := os.Stat(out); !os.IsNotExist(statErr) {
		t.Fatalf("不得把原始字节写成 Markdown：%v", statErr)
	}
}

// ── to=xlsx（V4 stubExcelConverter 一族）────────────────────────────────

type excelCall struct {
	src      string
	opt      docmd.ExcelOptions
	prodUsed bool
}

// stubExcelConverter 把 to=xlsx 的转换 seam 换成桩：记下参数，往临时目录写一个
// 假产物并经 save 落盘，再返回 rec；convErr 非空时不产出、直接报错。单测不得
// 真调 WPS（V4 同名帮手同形）。
func stubExcelConverter(t *testing.T, rec docmd.ExcelReceipt, convErr error) *[]excelCall {
	t.Helper()
	calls := &[]excelCall{}
	orig := convertToExcel
	convertToExcel = func(src string, opt docmd.ExcelOptions, save func(string) error) (docmd.ExcelReceipt, error) {
		*calls = append(*calls, excelCall{src: src, opt: opt})
		if convErr != nil {
			return docmd.ExcelReceipt{}, convErr
		}
		prod := filepath.Join(t.TempDir(), "out.xlsx")
		if err := os.WriteFile(prod, []byte("fake xlsx"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := save(prod); err != nil {
			return docmd.ExcelReceipt{}, err
		}
		(*calls)[len(*calls)-1].prodUsed = true
		return rec, nil
	}
	t.Cleanup(func() { convertToExcel = orig })
	return calls
}

// 参数不对在拉起 WPS 之前就报错（V5 裸 error：断言文案子串，不再钉错误码），
// 且不进转换、不产文件。
func TestFormatConvertToExcel_ArgumentValidation(t *testing.T) {
	calls := stubExcelConverter(t, docmd.ExcelReceipt{Cells: 1}, nil)
	dir := t.TempDir()
	docx := filepath.Join(dir, "x.docx")
	if err := os.WriteFile(docx, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name, wantMsg string
		args          map[string]any
	}{
		{"to 取值无效", "to 取值无效", map[string]any{"path": "a.pdf", "to": "csv"}},
		{"to=xlsx 必须给 output", "需要同时给 output", map[string]any{"path": "a.pdf", "to": "xlsx"}},
		{"output 必须是 .xlsx", "必须是 .xlsx", map[string]any{"path": "a.pdf", "to": "xlsx", "output": "a.csv", "workspace": dir}},
		{"preserve_images 与 to=xlsx 互斥", "preserve_images", map[string]any{"path": "a.pdf", "to": "xlsx", "output": "a.xlsx", "workspace": dir, "preserve_images": true}},
		{"源文件不存在", "源文件不存在", map[string]any{"path": "missing.pdf", "to": "xlsx", "output": "a.xlsx", "workspace": dir}},
		{"不支持的输入", "to=xlsx 支持", map[string]any{"path": docx, "to": "xlsx", "output": "a.xlsx", "workspace": dir}},
	}
	for _, c := range cases {
		args, err := json.Marshal(c.args)
		if err != nil {
			t.Fatal(err)
		}
		res, err := NewFormatConvertTool(dir).Execute(context.Background(), args)
		if err == nil || !strings.Contains(err.Error(), c.wantMsg) {
			t.Fatalf("%s：应报含「%s」，得到 res=%q err=%v", c.name, c.wantMsg, res, err)
		}
	}
	if _, err := os.Stat(filepath.Join(dir, "a.xlsx")); !os.IsNotExist(err) {
		t.Fatalf("参数不对时不得产出文件，Stat err=%v", err)
	}
	if len(*calls) != 0 {
		t.Fatalf("参数不对时不应进入转换：%+v", *calls)
	}
}

// 正常路径：参数原样到转换 seam（ai_fix 默认开）、嵌套目录自动创建、产物落盘、
// 回执带结构计数与抽检提示；ai_fix=false、图片目录各自落到参数与回执措辞上。
// （V5 有意差异：回执首行「已转换为 Excel …」不再带 output 路径与转义反斜杠，
// 落点断言改为读盘文件内容。）
func TestFormatConvertToExcel_WritesFileAndReceipt(t *testing.T) {
	rec := docmd.ExcelReceipt{Sheets: 2, Rows: 30, MaxCols: 9, Cells: 120, Numbers: 40, NumberText: 12,
		Suspects: []string{"Sheet2!6", "Sheet2!9"}, SuspectCount: 2, Pages: 2, OnlineOCR: true, Elapsed: 83 * time.Second}
	calls := stubExcelConverter(t, rec, nil)
	dir := t.TempDir()
	pdf := filepath.Join(dir, "报价单.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4"), 0o644); err != nil {
		t.Fatal(err)
	}
	args, err := json.Marshal(map[string]any{
		"path": pdf, "to": "xlsx", "output": "exports/报价单.xlsx", "workspace": dir,
		"pages": "3-4", "per_page_sheet": true, "scanned": "true",
	})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool(dir).Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	out := filepath.Join(dir, "exports", "报价单.xlsx")
	if data, err := os.ReadFile(out); err != nil || string(data) != "fake xlsx" {
		t.Fatalf("产物没有落到 output（嵌套目录应自动创建）：data=%q err=%v", data, err)
	}
	if len(*calls) != 1 {
		t.Fatalf("转换次数=%d，want 1", len(*calls))
	}
	got := (*calls)[0]
	if got.src != pdf || !got.prodUsed || got.opt != (docmd.ExcelOptions{Pages: "3-4", Scanned: "true", AIFix: true, PerPageSheet: true}) {
		t.Fatalf("转换 seam 收到的参数不对：%+v", got)
	}
	for _, want := range []string{
		"已转换为 Excel", "（2 页，耗时 1m23s）", "工作表 2 个，共 30 行、最宽 9 列", "非空格子 120（数字格 40",
		"另有 12 格数字以文本保存", "经 WPS 在线识别（AI 修复开）", "疑似缺格 2 行（Sheet2!6、Sheet2!9）", "对照原件核对",
	} {
		if !strings.Contains(res, want) {
			t.Fatalf("回执缺 %q：\n%s", want, res)
		}
	}

	// ai_fix=false：显式关掉。
	args, _ = json.Marshal(map[string]any{"path": pdf, "to": "xlsx", "output": "b.xlsx", "workspace": dir, "ai_fix": false})
	if res, err = NewFormatConvertTool(dir).Execute(context.Background(), args); err != nil {
		t.Fatalf("Execute(ai_fix=false): %v", err)
	}
	if (*calls)[1].opt.AIFix || !strings.Contains(res, "未开 AI 修复") {
		t.Fatalf("ai_fix=false 应关掉 AI 修复并在回执里说明：opt=%+v\n%s", (*calls)[1].opt, res)
	}

	// 图片目录：回执里的「页」是图片张数。
	imgs := filepath.Join(dir, "photos")
	if err := os.MkdirAll(imgs, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, n := range []string{"a.jpg", "b.png"} {
		if err := os.WriteFile(filepath.Join(imgs, n), []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	args, _ = json.Marshal(map[string]any{"path": imgs, "to": "xlsx", "output": "c.xlsx", "workspace": dir})
	if res, err = NewFormatConvertTool(dir).Execute(context.Background(), args); err != nil {
		t.Fatalf("Execute(图片目录): %v", err)
	}
	if (*calls)[2].src != imgs || !strings.Contains(res, "2 张图片") {
		t.Fatalf("图片目录应原样交给转换、回执按张数说：src=%q\n%s", (*calls)[2].src, res)
	}
}

// to=xlsx 用户按停止：立即返回，产物不落盘（落盘在 save 里、先看取消信号）。
func TestFormatConvertToExcel_CancelReturnsImmediatelyAndWritesNothing(t *testing.T) {
	orig := convertToExcel
	release := make(chan struct{})
	started := make(chan struct{})
	convertToExcel = func(_ string, _ docmd.ExcelOptions, save func(string) error) (docmd.ExcelReceipt, error) {
		close(started)
		<-release
		prod := filepath.Join(t.TempDir(), "out.xlsx")
		if err := os.WriteFile(prod, []byte("late"), 0o644); err != nil {
			return docmd.ExcelReceipt{}, err
		}
		if err := save(prod); err != nil {
			return docmd.ExcelReceipt{}, err
		}
		return docmd.ExcelReceipt{Cells: 1}, nil
	}
	t.Cleanup(func() { convertToExcel = orig })

	dir := t.TempDir()
	pdf := filepath.Join(dir, "a.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4"), 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(dir, "清单.xlsx")
	args, err := json.Marshal(map[string]string{"path": pdf, "to": "xlsx", "output": out})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		_, err := NewFormatConvertTool(dir).Execute(ctx, args)
		done <- err
	}()
	select {
	case <-started:
	case <-time.After(5 * time.Second):
		t.Fatal("转换没有启动")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("取消后应返回 context.Canceled，得到 %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("取消后应立即返回，不该等转换结束")
	}
	close(release)
	time.Sleep(200 * time.Millisecond)
	if _, err := os.Stat(out); !os.IsNotExist(err) {
		t.Fatalf("取消后不得落盘，Stat err=%v", err)
	}
}

// to=xlsx 转换失败透传原因；产物写不进目标位置（目标被同名目录占着）给出处置
// 建议（V5 裸 error：断言文案子串，不再钉错误码信封）。
func TestFormatConvertToExcel_ErrorCodes(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "a.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4"), 0o644); err != nil {
		t.Fatal(err)
	}
	args, err := json.Marshal(map[string]string{"path": pdf, "to": "xlsx", "output": filepath.Join(dir, "清单.xlsx")})
	if err != nil {
		t.Fatal(err)
	}
	stubExcelConverter(t, docmd.ExcelReceipt{}, errors.New("本机未找到 WPS（wpscli）：转 Excel 需要 WPS Office（登录会员）"))
	if _, err := NewFormatConvertTool("").Execute(context.Background(), args); err == nil ||
		!strings.Contains(err.Error(), "未找到 WPS") {
		t.Fatalf("转换失败应透传原因，得到 err=%v", err)
	}

	// 产物写不进目标位置：目标被一个同名目录占着，模拟「文件被 Excel / WPS 占用」
	// （V4 同款：盖掉上一段报错桩，换成会产出产物的桩）。
	origExcel := convertToExcel
	convertToExcel = func(_ string, _ docmd.ExcelOptions, save func(string) error) (docmd.ExcelReceipt, error) {
		prod := filepath.Join(t.TempDir(), "out.xlsx")
		if err := os.WriteFile(prod, []byte("x"), 0o644); err != nil {
			return docmd.ExcelReceipt{}, err
		}
		if err := save(prod); err != nil {
			return docmd.ExcelReceipt{}, err
		}
		return docmd.ExcelReceipt{Cells: 1}, nil
	}
	t.Cleanup(func() { convertToExcel = origExcel })
	locked := filepath.Join(dir, "locked.xlsx")
	if err := os.Mkdir(locked, 0o755); err != nil {
		t.Fatal(err)
	}
	args, _ = json.Marshal(map[string]string{"path": pdf, "to": "xlsx", "output": locked})
	if _, err := NewFormatConvertTool("").Execute(context.Background(), args); err == nil ||
		!strings.Contains(err.Error(), "先关闭它") {
		t.Fatalf("产物写不进目标位置应给出处置建议，得到 err=%v", err)
	}
}

// ── to=docx（V4 stubDocxConverter 一族）────────────────────────────────

type docxCall struct {
	src      string
	opt      docmd.DocxOptions
	prodUsed bool
}

// stubDocxConverter 把 to=docx 的转换 seam 换成桩（V4 同名帮手同形）。
func stubDocxConverter(t *testing.T, rec docmd.DocxReceipt, convErr error) *[]docxCall {
	t.Helper()
	calls := &[]docxCall{}
	orig := convertToDocx
	convertToDocx = func(src string, opt docmd.DocxOptions, save func(string) error) (docmd.DocxReceipt, error) {
		*calls = append(*calls, docxCall{src: src, opt: opt})
		if convErr != nil {
			return docmd.DocxReceipt{}, convErr
		}
		prod := filepath.Join(t.TempDir(), "out.docx")
		if err := os.WriteFile(prod, []byte("fake docx"), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := save(prod); err != nil {
			return docmd.DocxReceipt{}, err
		}
		(*calls)[len(*calls)-1].prodUsed = true
		return rec, nil
	}
	t.Cleanup(func() { convertToDocx = orig })
	return calls
}

// 参数不对在拉起 WPS 之前就报错，且不进转换。
func TestFormatConvertToDocx_ArgumentValidation(t *testing.T) {
	calls := stubDocxConverter(t, docmd.DocxReceipt{Pages: 3}, nil)
	dir := t.TempDir()
	docx := filepath.Join(dir, "x.docx")
	if err := os.WriteFile(docx, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name, wantMsg string
		args          map[string]any
	}{
		{"to=docx 必须给 output", "需要同时给 output", map[string]any{"path": "a.pdf", "to": "docx"}},
		{"output 必须是 .docx", "必须是 .docx", map[string]any{"path": "a.pdf", "to": "docx", "output": "a.md", "workspace": dir}},
		{"preserve_images 与 to=docx 互斥", "preserve_images", map[string]any{"path": "a.pdf", "to": "docx", "output": "a.docx", "workspace": dir, "preserve_images": true}},
		{"源文件不存在", "源文件不存在", map[string]any{"path": "missing.pdf", "to": "docx", "output": "a.docx", "workspace": dir}},
		{"不支持的输入", "to=docx 只收 .pdf", map[string]any{"path": docx, "to": "docx", "output": "a.docx", "workspace": dir}},
	}
	for _, c := range cases {
		args, err := json.Marshal(c.args)
		if err != nil {
			t.Fatal(err)
		}
		res, err := NewFormatConvertTool(dir).Execute(context.Background(), args)
		if err == nil || !strings.Contains(err.Error(), c.wantMsg) {
			t.Fatalf("%s：应报含「%s」，得到 res=%q err=%v", c.name, c.wantMsg, res, err)
		}
	}
	if len(*calls) != 0 {
		t.Fatalf("参数不对不得触达转换: %v", *calls)
	}
}

// 正路：产物落到 output（父目录自动建），回执列三类必修缺陷并指明下一步。
func TestFormatConvertToDocx_ReceiptListsMandatoryFixes(t *testing.T) {
	calls := stubDocxConverter(t, docmd.DocxReceipt{Pages: 233, Elapsed: 42 * time.Second}, nil)
	dir := t.TempDir()
	pdf := filepath.Join(dir, "标书.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-1.4"), 0o644); err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(dir, "nested", "标书.docx")
	args, err := json.Marshal(map[string]any{"path": pdf, "to": "docx", "output": out})
	if err != nil {
		t.Fatal(err)
	}
	res, err := NewFormatConvertTool(dir).Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if len(*calls) != 1 || (*calls)[0].src != pdf || !(*calls)[0].prodUsed {
		t.Fatalf("应把源 PDF 原样交给转换且产物走到落盘: %+v", *calls)
	}
	if data, err := os.ReadFile(out); err != nil || string(data) != "fake docx" {
		t.Fatalf("产物应搬到 output: %v %q", err, data)
	}
	for _, want := range []string{"已转换为 Word", "233 页", "单元格内每个折行", "合并单元格", "跨页续表", "空段落", "目录域", "proposal_save"} {
		if !strings.Contains(res, want) {
			t.Fatalf("回执缺 %q:\n%s", want, res)
		}
	}
}
