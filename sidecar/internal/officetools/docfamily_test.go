// docfamily_test.go — 文档工具族（2026-12-14 迁入批）的工具层测试。
//
// 覆盖：docx_apply 三态（替换/accept/reject 校验与往返）、pptx_apply 往返、
// office_generate 壳（模板名/落点声明）、office_batch 桩、ops 归一与 caption
// 剥离、settle 行解析、选区排版、settings env 解析、COM 工具形状与 BUSY 透传
// （helper 调用全走 stubCaller，协议真进程在 comhelper 包）。
// 夹具做法沿用 V4（archive/zip 现拼最小 OOXML）。
package officetools

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"gaea-sidecar/internal/comhelper"
	"gaea-sidecar/internal/docmd"
	"gaea-sidecar/internal/evidence"
	"gaea-sidecar/internal/longdocs"
)

// ── 夹具 ──────────────────────────────────────────────────────────────────

func zipOf(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range files {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write([]byte(content)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func docxWithText(t *testing.T, text string) []byte {
	t.Helper()
	docXML := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>` + text + `</w:t></w:r></w:p>
  </w:body>
</w:document>`
	ct := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
	rels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
	return zipOf(t, map[string]string{
		"[Content_Types].xml": ct, "_rels/.rels": rels, "word/document.xml": docXML,
	})
}

func pptxWithSlideText(t *testing.T, text string) []byte {
	t.Helper()
	ct := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
</Types>`
	pres := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst>
</p:presentation>`
	slide := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld><p:spTree>
    <p:sp><p:nvSpPr><p:cNvPr id="4" name="标题 1"/></p:nvSpPr><p:txBody><a:p><a:r><a:t>` + text + `</a:t></a:r></a:p></p:txBody></p:sp>
  </p:spTree></p:cSld>
</p:sld>`
	presRels := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
</Relationships>`
	return zipOf(t, map[string]string{
		"[Content_Types].xml": ct, "ppt/presentation.xml": pres,
		"ppt/_rels/presentation.xml.rels": presRels, "ppt/slides/slide1.xml": slide,
	})
}

func writeFixture(t *testing.T, dir, name string, raw []byte) string {
	t.Helper()
	p := filepath.Join(dir, name)
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, raw, 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// ── docx_apply ────────────────────────────────────────────────────────────

func TestDocxApplyReplaceAndAccept(t *testing.T) {
	root := t.TempDir()
	rec := evidence.NewRecorder(root, "session")
	tool := NewDocxApplyTool(root, rec)
	src := writeFixture(t, root, filepath.Join(".gaea", "work", "doc-edit-test.docx"), docxWithText(t, "合同期限为 30 天。"))

	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonMarshal(src)+`,"selected_text":"30 天","replacement":"60 天"}`))
	if err != nil {
		t.Fatalf("replace: %v", err)
	}
	if !strings.Contains(out, "修订已写入") || !strings.Contains(out, "证据卡") {
		t.Fatalf("replace 回执不对: %s", out)
	}
	// 修订制写入：原文进 w:delText、新文进 w:ins（断言走 zip 条目——重写 zip
	// 用 deflate，原始字节里找不到明文）
	doc := zipEntryText(t, src, "word/document.xml")
	if !strings.Contains(doc, "w:delText") || !strings.Contains(doc, "60 天") || !strings.Contains(doc, "30 天") {
		t.Fatalf("修订写入不对: %s", doc)
	}
	// accept 接受全部修订：del/ins 标记清除、正文只留新文
	out, err = tool.Execute(context.Background(), json.RawMessage(`{"path":`+jsonMarshal(src)+`,"accept":true}`))
	if err != nil {
		t.Fatalf("accept: %v", err)
	}
	doc = zipEntryText(t, src, "word/document.xml")
	if strings.Contains(doc, "w:delText") || strings.Contains(doc, "30 天") || !strings.Contains(doc, "60 天") {
		t.Fatalf("accept 后内容不对: %s", doc)
	}
	if !strings.Contains(out, "已全部接受") {
		t.Fatalf("accept 回执不对: %s", out)
	}
	// 证据卡两账（docx_apply / docx_accept）
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	tools := map[string]int{}
	for _, r := range recs {
		tools[r.Tool]++
	}
	if tools["docx_apply"] != 1 || tools["docx_accept"] != 1 {
		t.Fatalf("证据卡账目不对: %v", tools)
	}
}

func TestDocxApplyValidation(t *testing.T) {
	root := t.TempDir()
	tool := NewDocxApplyTool(root, evidence.NewRecorder(root, "session"))
	cases := []struct {
		args string
		want string
	}{
		{`{"path":"x.docx","accept":true,"selected_text":"a","replacement":"b"}`, "不要再给 selected_text"},
		{`{"path":"x.docx"}`, "须同时给 selected_text"},
		{`{"path":"x.docx","selected_text":"a"}`, "须同时给 selected_text"},
		{`{"path":"","selected_text":"a","replacement":"b"}`, "缺少文件路径"},
		{`{"path":"nope.docx","selected_text":"a","replacement":"b"}`, "文件不存在"},
	}
	for _, c := range cases {
		_, err := tool.Execute(context.Background(), json.RawMessage(c.args))
		if err == nil || !strings.Contains(err.Error(), c.want) {
			t.Fatalf("args=%s 期望含 %q 的错误，得到 %v", c.args, c.want, err)
		}
	}
	// 不存在的目标文本 → docxedit 报错透传
	src := writeFixture(t, root, "a.docx", docxWithText(t, "正文。"))
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonMarshal(src)+`,"selected_text":"不存在的文本","replacement":"x"}`)); err == nil {
		t.Fatal("未命中目标文本应当报错")
	}
}

// ── pptx_apply ────────────────────────────────────────────────────────────

func TestPptxApplyReplace(t *testing.T) {
	root := t.TempDir()
	rec := evidence.NewRecorder(root, "session")
	tool := NewPptxApplyTool(root, rec)
	src := writeFixture(t, root, "deck-test.pptx", pptxWithSlideText(t, "一季度营收 100 万"))

	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonMarshal(src)+`,"slide":1,"target":"100 万","replacement":"120 万"}`))
	if err != nil {
		t.Fatalf("replace: %v", err)
	}
	if !strings.Contains(out, "第 1 页替换已写入") || !strings.Contains(out, "证据卡") {
		t.Fatalf("回执不对: %s", out)
	}
	if got := zipEntryText(t, src, "ppt/slides/slide1.xml"); !strings.Contains(got, "120 万") {
		t.Fatalf("替换未落盘: %s", got)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonMarshal(src)+`,"slide":0,"target":"a","replacement":"b"}`)); err == nil || !strings.Contains(err.Error(), "页码从 1 起") {
		t.Fatalf("slide=0 应报页码错误: %v", err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonMarshal(src)+`,"slide":1,"target":"   ","replacement":"b"}`)); err == nil || !strings.Contains(err.Error(), "替换目标为空") {
		t.Fatalf("空 target 应报错: %v", err)
	}
}

// ── office_generate 壳 ────────────────────────────────────────────────────

func TestOfficeGenerateShell(t *testing.T) {
	root := t.TempDir()
	longdocsSetWorkRootForTest(t, root)
	rec := evidence.NewRecorder(root, "session")
	tool := NewOfficeGenerateTool(rec)
	// 相对 output_path 没有会话工作区锚 → 拒（2026-12-24 太化南厂基坑支护实测反馈 1.1：
	// 此前静默落到旁车启动根）。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"markdown":"# 测试交付\n\n正文一段。","format":"md","output_path":"交付/测试.md"}`)); err == nil || !errors.Is(err, longdocs.ErrNoWorkspace) {
		t.Fatalf("相对 output_path 无锚应报 ErrNoWorkspace: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "交付")); !os.IsNotExist(err) {
		t.Fatalf("被拒的调用不许建目录: %v", err)
	}
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"markdown":"# 测试交付\n\n正文一段。","format":"md","output_path":"交付/测试.md","workspace":`+jsonMarshal(root)+`}`))
	if err != nil {
		t.Fatalf("generate: %v", err)
	}
	if !strings.Contains(out, "已生成 md") || !strings.Contains(out, "声明路径与实际落点一致") {
		t.Fatalf("回执不对: %s", out)
	}
	// 回执首行的落点是解析后的绝对路径（模型接着调 doc_render 直接用）。
	if !strings.Contains(out, filepath.ToSlash(filepath.Join(root, "交付", "测试.md"))) {
		t.Fatalf("回执应带绝对落点: %s", out)
	}
	if _, err := os.Stat(filepath.Join(root, "交付", "测试.md")); err != nil {
		t.Fatalf("产物没落盘: %v", err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"markdown":"# x","format":"md"}`)); err == nil || !strings.Contains(err.Error(), "缺少 output_path") {
		t.Fatalf("缺 output_path 应报错: %v", err)
	}
}

// ── office_batch（桩）────────────────────────────────────────────────────

func TestOfficeBatchStubbed(t *testing.T) {
	root := t.TempDir()
	src1 := writeFixture(t, root, "a.docx", docxWithText(t, "一。"))
	src2 := writeFixture(t, root, "b.docx", docxWithText(t, "二。"))
	src3 := writeFixture(t, root, "c.docx", docxWithText(t, "三。"))
	prev := officeBatchBatch
	defer func() { officeBatchBatch = prev }()
	// 批量 seam 桩：c.docx 转不了，其余出件（真 soffice 的分轮/二分在 docmd 包测）。
	officeBatchBatch = func(items []docmd.PdfBatchItem) ([]docmd.PdfBatchItem, []docmd.PdfBatchFailure) {
		var ok []docmd.PdfBatchItem
		var fails []docmd.PdfBatchFailure
		for _, it := range items {
			if strings.Contains(it.Src, "c.docx") {
				fails = append(fails, docmd.PdfBatchFailure{Src: it.Src, Dst: it.Dst, Err: os.ErrNotExist})
				continue
			}
			if err := os.WriteFile(it.Dst, []byte("pdf"), 0o644); err != nil {
				fails = append(fails, docmd.PdfBatchFailure{Src: it.Src, Dst: it.Dst, Err: err})
				continue
			}
			ok = append(ok, it)
		}
		return ok, fails
	}
	tool := NewOfficeBatchTool(root)
	// out_dir 相对路径的锚（2026-12-24）：显式 workspace（临时根没有 .gaea 特征，
	// 推不出工作区——生产上 files 在工作区内时由其绝对路径自证）。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"files":[` + jsonMarshal(src1) + `,` + jsonMarshal(src2) + `,` + jsonMarshal(src3) + `],"out_dir":"pdf-out","workspace":` + jsonMarshal(root) + `}`))
	if err != nil {
		t.Fatalf("batch: %v", err)
	}
	if !strings.Contains(out, "2/3 成功") || !strings.Contains(out, "失败 1 个") || !strings.Contains(out, "c.docx") {
		t.Fatalf("批转回执不对: %s", out)
	}
	// 回执自证（2026-12-27 B2：自测反馈怀疑「51 个路径被静默截成 50」）：收到几个
	// 路径、耗时都写明白；重复路径去重并如实报数。
	if !strings.Contains(out, "收到 3 个路径") || !strings.Contains(out, "耗时") {
		t.Fatalf("批转回执应写明收到的路径数与耗时: %s", out)
	}
	dup := `{"files":[` + jsonMarshal(src1) + `,`+jsonMarshal(src2)+`,`+jsonMarshal(src1)+`,`+jsonMarshal(src1)+`],"out_dir":"pdf-out","workspace":` + jsonMarshal(root) + `}`
	if out, err := tool.Execute(context.Background(), json.RawMessage(dup)); err != nil {
		t.Fatalf("batch dup: %v", err)
	} else if !strings.Contains(out, "2/2 成功") || !strings.Contains(out, "收到 4 个路径，去重后 2 个") {
		t.Fatalf("重复路径应去重并如实报数: %s", out)
	}
	// 相对 out_dir 推不出会话工作区 → 拒（此前静默落到启动根）。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"files":[` + jsonMarshal(src1) + `],"out_dir":"pdf-out"}`)); err == nil || !errors.Is(err, ErrNoWorkspace) {
		t.Fatalf("相对 out_dir 无锚应报 ErrNoWorkspace， got %v", err)
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"files":[],"out_dir":"x"}`)); err == nil {
		t.Fatal("空 files 应报错")
	}
	if _, err := tool.Execute(context.Background(), json.RawMessage(`{"files":["a"],"out_dir":""}`)); err == nil || !strings.Contains(err.Error(), "缺少 out_dir") {
		t.Fatal("缺 out_dir 应报错")
	}
	// 超上限：51 个不同路径 → 明确报错并点明收到的数量（不会静默截断——2026-12-27
	// 自测反馈怀疑过这件事，回执与报错都要能自证）。
	big := make([]string, OfficeBatchMaxFiles+1)
	for i := range big {
		big[i] = "f" + strconv.Itoa(i) + ".docx"
	}
	over, _ := json.Marshal(map[string]any{"files": big, "out_dir": "x"})
	if _, err := tool.Execute(context.Background(), over); err == nil ||
		!strings.Contains(err.Error(), "拆批") || !strings.Contains(err.Error(), "收到 51 个路径") {
		t.Fatalf("超上限应报拆批并点明收到的路径数: %v", err)
	}
	// 去重按去重后的数量计：51 个里只有 50 个不同 → 放行。
	dups := append(append([]string{}, big[:OfficeBatchMaxFiles]...), big[0])
	dupOver, _ := json.Marshal(map[string]any{"files": dups, "out_dir": "pdf-out", "workspace": root})
	if out, err := tool.Execute(context.Background(), dupOver); err != nil {
		t.Fatalf("去重后不超限应放行: %v", err)
	} else if !strings.Contains(out, "50/50 成功") || !strings.Contains(out, "收到 51 个路径，去重后 50 个") {
		t.Fatalf("去重回执不对: %s", out)
	}
}

// ── COM 纯函数与形状 ──────────────────────────────────────────────────────

func TestNormalizeOps(t *testing.T) {
	out, notes, caps := normalizeOps([]json.RawMessage{
		json.RawMessage(`{"op":" Write_Range ","sheet":1}`),
		json.RawMessage(`{"op":"insert_image","caption":"图1 龙港区现状"}`),
	})
	if !strings.Contains(out, `"write_range"`) {
		t.Fatalf("操作名归一没生效: %s", out)
	}
	if len(notes) != 1 || !strings.Contains(notes[0], "→write_range") {
		t.Fatalf("归一备注不对: %v", notes)
	}
	if len(caps) != 1 || !strings.Contains(caps[0], "自带图号已剥离") {
		t.Fatalf("caption 剥离备注不对: %v", caps)
	}
	// 带附加符的怪名（V4 旺平 #1：wrİte_range）
	if got := normalizeOpName("wrİte_range"); got != "write_range" {
		t.Fatalf("附加符归一不对: %q", got)
	}
}

func TestParseOfficeComSettleLine(t *testing.T) {
	cases := []struct {
		line  string
		saved bool
		path  string
	}{
		{"saved and closed D:\\w\\a.docx", true, "D:\\w\\a.docx"},
		{"saved D:\\w\\b.docx (the user has it on screen)", true, "D:\\w\\b.docx"},
		{"closed D:\\w\\c.docx", false, "D:\\w\\c.docx"},
		{"left open D:\\w\\d.docx (unsaved changes)", false, "D:\\w\\d.docx (unsaved changes)"},
		{"could not close x: reason", false, ""},
	}
	for _, c := range cases {
		got := parseOfficeComSettleLine(c.line)
		if got.saved != c.saved || got.path != c.path {
			t.Fatalf("%q → %+v，期望 saved=%v path=%q", c.line, got, c.saved, c.path)
		}
	}
}

func TestFormatSelectionReply(t *testing.T) {
	out := formatSelectionReply(officeSelectionReply{App: "word", Selected: true, Text: "选中的句子", Para: 3, Start: 10, End: 16, Before: "上文", After: "下文"}, "word")
	if !strings.Contains(out, "第 3 段") || !strings.Contains(out, "replace_text") {
		t.Fatalf("word 选区排版不对: %s", out)
	}
	out = formatSelectionReply(officeSelectionReply{Selected: false}, "word")
	if !strings.Contains(out, "当前没有选区") {
		t.Fatalf("未选中口径不对: %s", out)
	}
}

func TestOfficeComSettingsEnv(t *testing.T) {
	t.Setenv("GAEA_OFFICE_COM", "")
	s := officeComSettings()
	if s.suite != "auto" || !s.follow || !s.typing || s.renderWidth != 1100 || s.silent {
		t.Fatalf("缺省口径不对: %+v", s)
	}
	t.Setenv("GAEA_OFFICE_COM", `{"suite":"wps","silent":true,"follow":false,"typing":false,"render_width":900}`)
	s = officeComSettings()
	if s.suite != "wps" || !s.silent || s.follow || s.typing || s.renderWidth != 900 {
		t.Fatalf("env 解析不对: %+v", s)
	}
	t.Setenv("GAEA_OFFICE_COM", `not-json`)
	if s := officeComSettings(); s.suite != "auto" {
		t.Fatalf("坏 env 应回默认: %+v", s)
	}
	t.Setenv("GAEA_OFFICE_COM", `{"render_width":9999}`)
	if s := officeComSettings(); s.renderWidth != 1100 {
		t.Fatalf("越界 render_width 应回默认: %+v", s)
	}
}

func TestOfficeComToolsShape(t *testing.T) {
	open := &OfficeComOpenTool{}
	if open.Name() != "office_open" || open.ReadOnly() {
		t.Fatal("open 形状不对")
	}
	read := &OfficeComReadTool{}
	if read.Name() != "office_read" || !read.ReadOnly() {
		t.Fatal("read 形状不对")
	}
	edit := &OfficeComEditTool{}
	if edit.ReadOnly() {
		t.Fatal("edit 应为写面")
	}
	for _, tt := range []struct{ name string; raw json.RawMessage }{
		{"office_open", open.Schema()}, {"office_read", read.Schema()}, {"office_edit", edit.Schema()},
		{"office_render", (&OfficeComRenderTool{}).Schema()}, {"office_save", (&OfficeComSaveTool{}).Schema()},
		{"office_close", (&OfficeComCloseTool{}).Schema()}, {"office_selection", (&OfficeComSelectionTool{}).Schema()},
	} {
		var m map[string]any
		if err := json.Unmarshal(tt.raw, &m); err != nil {
			t.Fatalf("%s schema 非法 JSON: %v", tt.name, err)
		}
	}
	// 空状态 edit：无目标文档如实拒绝
	resetOfficeComForTest(&stubCaller{})
	if _, err := edit.Execute(context.Background(), json.RawMessage(`{"ops":[{"op":"set_text","para":1,"expect":"a","text":"b"}]}`)); err == nil || !strings.Contains(err.Error(), "还没有目标文档") {
		t.Fatalf("空状态 edit 应拒绝: %v", err)
	}
}

func TestOfficeComBusyPassesThrough(t *testing.T) {
	root := t.TempDir()
	SetOfficeComWorkRoot(root)
	src := writeFixture(t, root, "busy.docx", docxWithText(t, "正文。"))
	resetOfficeComForTest(&stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		return nil, &comhelper.ComError{Code: "BUSY", Message: "user is typing"}
	}})
	edit := &OfficeComEditTool{}
	// V5 锚口径（2026-12-27 A2）：临时目录不是可识别的工作区，绝对路径带显式 workspace。
	_, err := edit.Execute(context.Background(), withWs(root, `{"doc":`+jsonMarshal(src)+`,"ops":[{"op":"set_text","para":1,"expect":"正文。","text":"新"}]}`))
	if err == nil {
		t.Fatal("BUSY 应报错")
	}
	if !comhelper.IsBusy(err) {
		t.Fatalf("BUSY 语义必须透传（Unwrap 链）: %v", err)
	}
	if !strings.Contains(err.Error(), "稍等 10~30 秒重试") {
		t.Fatalf("BUSY 指令缺失: %v", err)
	}
}

func TestOfficeComSaveEvidence(t *testing.T) {
	root := t.TempDir()
	SetOfficeComWorkRoot(root)
	rec := evidence.NewRecorder(root, "session")
	SetOfficeComEvidence(rec)
	t.Cleanup(func() { SetOfficeComEvidence(nil) })
	src := writeFixture(t, root, "save-me.docx", docxWithText(t, "正文。"))
	resetOfficeComForTest(&stubCaller{reply: func(cmd string, args map[string]any) (json.RawMessage, error) {
		switch cmd {
		case "save":
			return stubJSON(map[string]any{"path": src, "bytes": 42}), nil
		default:
			return stubJSON(map[string]any{}), nil
		}
	}})
	save := &OfficeComSaveTool{}
	// V5 锚口径（2026-12-27 A2）：临时目录不是可识别的工作区，绝对路径带显式 workspace。
	out, err := save.Execute(context.Background(), withWs(root, `{"doc":`+jsonMarshal(src)+`}`))
	if err != nil {
		t.Fatalf("save: %v", err)
	}
	if !strings.Contains(out, "恢复边界") {
		t.Fatalf("save 回执缺恢复边界: %s", out)
	}
	recs, lerr := rec.LoadRecords()
	if lerr != nil {
		t.Fatal(lerr)
	}
	found := false
	for _, r := range recs {
		if r.Tool == "office_save" {
			found = true
		}
	}
	if !found {
		t.Fatal("office_save 证据卡没落账")
	}
}

// ── COM 桩（V4 stubCaller 同款）──────────────────────────────────────────

type stubCall struct {
	cmd  string
	args map[string]any
}

type stubCaller struct {
	mu    sync.Mutex
	calls []stubCall
	reply func(cmd string, args map[string]any) (json.RawMessage, error)
}

func (s *stubCaller) Call(_ context.Context, cmd string, args map[string]any, _ time.Duration) (json.RawMessage, error) {
	s.mu.Lock()
	s.calls = append(s.calls, stubCall{cmd: cmd, args: args})
	reply, err := s.reply(cmd, args)
	s.mu.Unlock()
	return reply, err
}

func (s *stubCaller) count(cmd string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, c := range s.calls {
		if c.cmd == cmd {
			n++
		}
	}
	return n
}

func stubJSON(v any) json.RawMessage {
	raw, _ := json.Marshal(v)
	return raw
}

// resetOfficeComForTest 单例复位 + 注入桩（包级单例仅测试操纵）。
func resetOfficeComForTest(stub officeComCaller) {
	officeCom.mu.Lock()
	officeCom.caller = stub
	officeCom.currentApp, officeCom.currentDoc = "", ""
	officeCom.own = nil
	officeCom.lastActive = time.Time{}
	officeCom.lastSettle = time.Time{}
	officeCom.silentOpen = nil
	officeCom.mu.Unlock()
	officeCom.toldMu.Lock()
	officeCom.told = nil
	officeCom.toldMu.Unlock()
	officeCom.unseenMu.Lock()
	officeCom.unseen = nil
	officeCom.unseenMu.Unlock()
}

// ── md_validate（fixture md）─────────────────────────────────────────────

func TestMdValidateNumbering(t *testing.T) {
	root := t.TempDir()
	md := writeFixture(t, root, "chap.md", []byte(`# 第一章

正文引用表1-1 与图1-2。

表1-1 示例表
图1-2 示例图
图1-2 重复图号
表1-4 无引用的表

| 列A | 列B |
| --- | --- |
| 1 | 2 |
| 3 |`))
	tool := NewMdValidateTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(`{"path":` + jsonMarshal(md) + `}`))
	if err != nil {
		t.Fatalf("md_validate: %v", err)
	}
	if !strings.Contains(out, "1-2") {
		t.Fatalf("撞号未检出: %s", out)
	}
}

// ── 帮手 ─────────────────────────────────────────────────────────────────

// zipEntryText 读 zip 内指定条目的文本（替换断言须解压后比对——重写 zip 的
// 压缩方式不保证条目以 Store 落盘，原始字节里找不到明文）。
func zipEntryText(t *testing.T, path, name string) string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range zr.File {
		if f.Name != name {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		defer rc.Close()
		var b bytes.Buffer
		if _, err := b.ReadFrom(rc); err != nil {
			t.Fatal(err)
		}
		return b.String()
	}
	t.Fatalf("zip 里没有 %s", name)
	return ""
}

func jsonMarshal(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

// longdocsSetWorkRootForTest office_generate 壳依赖 longdocs 的 workRoot 缝。
func longdocsSetWorkRootForTest(t *testing.T, root string) {
	t.Helper()
	longdocs.SetWorkRoot(root)
	t.Cleanup(func() { longdocs.SetWorkRoot("") })
}
