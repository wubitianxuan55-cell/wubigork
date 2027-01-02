package longdocs

// docxretypeset_test.go — docx_retypeset 的回归（2027-01-02 反馈批 L3）：
//
//   - 参数闸（纯 Go，不依赖 python）：源稿缺 ext/不存在、output 缺失、
//     产物=源稿拒、产物已存在须 overwrite；
//   - locateTocEntries 抽取件的直测（裸题名兜底 / 未匹配保「—」/ 空键跳过）；
//     密挤正文页与目录续页判据由 longdoc_tocpage_dense_test.go 经
//     measureTocEntries 钉着；
//   - 脚本实弹（真解释器真跑，python 缺席时按包内口径 Skip / GAEA_LIVE_PYTHON_REQUIRED
//     变红）：合成初稿的 pass-1 结构报告、pass-2 内容保全三项全等、dry-run 不落盘、
//     无标题稿退出码 3 列疑似行（负向）、题注跳号退出码 1（负向）、py_compile；
//   - Go 编排实弹（渲染缝打桩，不碰 LibreOffice）：confirm 闸/dry_run 行为、
//     两遍法全链（占位页带点线引导符 → 目录页防误判 → 实测回填+显示页码）、
//     渲染链不可用回落裸 TOC 域且回执如实标注。
//
// 夹具（黄甲 84MB 初稿副本）活体在 docxretypeset_live_test.go。

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// buildRetypesetSrcDocx 合成「普通初稿 docx」（真 python 真跑 python-docx）：
// 直接格式、静态目录区、字面编号标题、图+题注、表+表注、预留位、杂空段——
// retypeset 识别规则的样本形态与派单口径一致。
func buildRetypesetSrcDocx(t *testing.T, outPath, pngPath string) {
	t.Helper()
	const py = `
import sys
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

def main(out, png):
    doc = Document()
    def line(text, size=None, bold=None, align=None, style=None):
        if style:
            return doc.add_paragraph(text, style=style)
        p = doc.add_paragraph()
        if align is not None:
            p.alignment = align
        r = p.add_run(text)
        if size:
            r.font.size = Pt(size)
        if bold is not None:
            r.font.bold = bold
        return p
    line("某地块土壤污染修复项目完工报告", size=26, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    line("初稿·第3章重编", size=18, align=WD_ALIGN_PARAGRAPH.CENTER)
    line("某环境科技有限公司", size=14, align=WD_ALIGN_PARAGRAPH.CENTER)
    line("2027年1月", size=12, align=WD_ALIGN_PARAGRAPH.CENTER)
    doc.add_paragraph()
    line("目 录", align=WD_ALIGN_PARAGRAPH.CENTER)
    line("第1章 总则 .......... 1")
    line("1.1 目的与依据 .......... 1")
    line("第2章 项目概况与评价标准 .......... 3")
    line("附录A 附件清单 .......... 9")
    doc.add_paragraph()
    line("摘要", style="Heading 1")
    line("本报告对某地块土壤污染修复完工情况予以总结。")
    line("【待补：检测报告编号】", size=12)
    line("第1章 总则", style="Heading 1")
    line("1.1 目的与依据", style="Heading 2")
    line("本章说明编制目的、依据与评价标准。")
    line("1.1.1 评价标准", style="Heading 3")
    line("正文段落二，沿用直接格式。")
    line("第2章 项目概况与评价标准", style="Heading 2")
    line("2.1 场地概况", style="Heading 3")
    doc.add_picture(png, width=Cm(6))
    line("图1-1 场地平面示意图")
    line("表1-1 主要设备一览")
    tbl = doc.add_table(rows=2, cols=3)
    tbl.style = doc.styles["Table Grid"]
    for j, txt in enumerate(["序号", "设备名称", "备注"]):
        c = tbl.rows[0].cells[j]
        c.text = ""
        r = c.paragraphs[0].add_run(txt)
        r.font.bold = True
        r.font.size = Pt(10.5)
    for j, txt in enumerate(["1", "挖掘机", "PC220"]):
        tbl.rows[1].cells[j].text = txt
    line("注：表中设备按进场顺序排列。")
    line("表A-1 附件清单")
    t2 = doc.add_table(rows=1, cols=2)
    t2.style = doc.styles["Table Grid"]
    t2.rows[0].cells[0].text = "附件1"
    t2.rows[0].cells[1].text = "检测报告"
    doc.add_paragraph()
    doc.add_paragraph()
    line("第3章 结论与建议", style="Heading 1")
    line("3.1 结论", style="Heading 2")
    line("修复工程达到预期目标，可进入后续验收程序。")
    doc.save(out)

main(sys.argv[1], sys.argv[2])
`
	// 构造器脚本落盘后真跑（内嵌脚本测试必须真解释器真跑；构造器只写自己的
	// 临时目录，不带内嵌 import，-I 隔离模式跑）。
	pyPath := filepath.Join(t.TempDir(), "build_retypeset_src.py")
	if err := os.WriteFile(pyPath, []byte(py), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := exec.Command("python", "-I", pyPath, outPath, pngPath).CombinedOutput()
	if err != nil {
		t.Fatalf("合成初稿构造失败: %v\n%s", err, truncateStr(string(out), 1200))
	}
	if _, err := os.Stat(outPath); err != nil {
		t.Fatalf("合成初稿没落盘: %v", err)
	}
}

// retypesetSpecForTest 归一模板规格（单一出口真跑 create_docx.py --template-spec）。
func retypesetSpecForTest(t *testing.T, dir, template string) string {
	t.Helper()
	script := materializeDocxScriptForTest(t)
	code, out := runDocxScript(t, 120e9, script, "--template-spec", template)
	if code != 0 {
		t.Fatalf("template-spec 失败（exit=%d）:\n%s", code, truncateStr(out, 800))
	}
	specPath := filepath.Join(dir, "spec-"+template+".json")
	if err := os.WriteFile(specPath, []byte(out), 0o644); err != nil {
		t.Fatal(err)
	}
	return specPath
}

// runRetypesetScript 直跑 retypeset 脚本（exit code + stdout；stderr 合并不入 stdout，
// 回执 JSON 是 stdout 唯一一份）。
func runRetypesetScript(t *testing.T, timeoutSec int, args ...string) (int, string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeoutSec)*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "python", args...)
	var stdout strings.Builder
	cmd.Stdout = &stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		t.Fatalf("python 启动失败: %v", err)
	}
	code := 0
	if err := cmd.Wait(); err != nil {
		ee, ok := err.(*exec.ExitError)
		if !ok {
			t.Fatalf("脚本执行失败: %v", err)
		}
		code = ee.ExitCode()
	}
	return code, stdout.String()
}

// parseRetypesetReceipt 取 stdout 唯一一份 JSON 回执。
func parseRetypesetReceipt(t *testing.T, stdout string) *retypesetReceipt {
	t.Helper()
	trimmed := strings.TrimSpace(stdout)
	var r retypesetReceipt
	if err := json.Unmarshal([]byte(trimmed), &r); err != nil {
		for _, line := range strings.Split(trimmed, "\n") {
			line = strings.TrimSpace(line)
			if strings.HasPrefix(line, "{") && json.Unmarshal([]byte(line), &r) == nil {
				return &r
			}
		}
		t.Fatalf("回执解析失败: %v\n%s", err, truncateStr(trimmed, 800))
	}
	return &r
}

func TestDocxRetypesetParamGates(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "src.docx")
	if err := os.WriteFile(src, []byte("placeholder"), 0o644); err != nil {
		t.Fatal(err)
	}
	existsOut := filepath.Join(dir, "exists.docx")
	if err := os.WriteFile(existsOut, []byte("old"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewDocxRetypesetTool(dir)
	cases := []struct {
		name string
		args map[string]any
		want string
	}{
		{"缺 path", map[string]any{"output_path": filepath.Join(dir, "o.docx")}, "缺少 path"},
		{"缺 output_path", map[string]any{"path": src}, "缺少 output_path"},
		{"源稿不是 docx", map[string]any{"path": filepath.Join(dir, "src.md"), "output_path": filepath.Join(dir, "o.docx")}, "源稿须为 .docx"},
		{"源稿不存在", map[string]any{"path": filepath.Join(dir, "nope.docx"), "output_path": filepath.Join(dir, "o.docx")}, "源稿不存在"},
		{"产物=源稿", map[string]any{"path": src, "output_path": src}, "不得等于源稿"},
		{"产物已存在", map[string]any{"path": src, "output_path": existsOut}, "产物已存在"},
	}
	for _, c := range cases {
		args, err := json.Marshal(c.args)
		if err != nil {
			t.Fatal(err)
		}
		_, err = tool.Execute(context.Background(), args)
		if err == nil {
			t.Fatalf("%s：应被拒", c.name)
		}
		if !strings.Contains(err.Error(), c.want) {
			t.Fatalf("%s：错误应含 %q，收到 %q", c.name, c.want, err.Error())
		}
	}
	// 负向对照的正向位：同一「产物已存在」带 overwrite=true 时闸放行（走到模板
	// 规格那一步才因 python/环境缺席而失败——错误不再是「产物已存在」）。
	args, _ := json.Marshal(map[string]any{"path": src, "output_path": existsOut, "overwrite": true})
	_, err := tool.Execute(context.Background(), args)
	if err != nil && strings.Contains(err.Error(), "产物已存在") {
		t.Fatalf("overwrite=true 后不应再拦「产物已存在」: %v", err)
	}
}

// TestLocateTocEntriesExtraction 抽取件直测：裸题名兜底、未匹配保「—」、空键跳过
// （目录页判据本体由 longdoc_tocpage_dense_test 两条钉着）。
func TestLocateTocEntriesExtraction(t *testing.T) {
	entries := []ExportTocEntry{
		{Text: "第1章 总则", Level: 1, Page: "—"},    // 渲染文本编号异写 → 裸题名兜底
		{Text: "第2章 不存在的章", Level: 1, Page: "—"}, // 哪页都没有 → 保「—」
		{Text: "", Level: 1, Page: "—"},          // 空键跳过，不panic
	}
	pages := []string{
		"封面页",
		"目 录\n第1章 总则....—\n第2章 不存在的章....—",
		"1 总则\n本章说明编制目的。",
		"其它内容页",
	}
	got := locateTocEntries(pages, append([]ExportTocEntry(nil), entries...))
	if got[0].Page != "3" {
		t.Fatalf("裸题名兜底应命中第 3 页，got %q", got[0].Page)
	}
	if got[1].Page != "—" {
		t.Fatalf("匹配不到的条目应保持「—」（如实可见），got %q", got[1].Page)
	}
	if got[2].Page != "—" {
		t.Fatalf("空键条目应原样跳过，got %q", got[2].Page)
	}
}

// TestDocxRetypesetScriptLive 脚本实弹：pass-1 结构报告 → pass-2 内容保全 →
// dry-run 不落盘 → 无标题稿（退出码 3，负向）→ 题注跳号（退出码 1，负向）。
func TestDocxRetypesetScriptLive(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	t.Setenv("LOCALAPPDATA", filepath.Join(t.TempDir(), "localappdata"))
	script, err := materializeBundledScript("docx/scripts/docx_retypeset.py")
	if err != nil {
		t.Fatalf("物化 retypeset 脚本失败: %v", err)
	}
	dir := t.TempDir()
	specPath := retypesetSpecForTest(t, dir, "报告（规范字号版）")
	src := filepath.Join(dir, "src.docx")
	png := filepath.Join(dir, "fig.png")
	writeLivePNG(t, png)
	buildRetypesetSrcDocx(t, src, png)

	// ── pass-1：结构报告与条目 ──
	p1 := filepath.Join(dir, "pass1.docx")
	code, out := runRetypesetScript(t, 300, script, "--input", src, "--output", p1,
		"--template-spec", specPath, "--emit-toc-entries")
	if code != 0 {
		t.Fatalf("pass-1 退出码 %d（要 0）:\n%s", code, truncateStr(out, 1500))
	}
	r1 := parseRetypesetReceipt(t, out)
	s := r1.Structure
	if s.HeadingsTotal != 8 || s.HeadingsNumbered != 7 || s.HeadingsUnnumbered != 1 {
		t.Fatalf("标题计数要 8（编号 7/不编号 1），got 总=%d 编号=%d 不编号=%d", s.HeadingsTotal, s.HeadingsNumbered, s.HeadingsUnnumbered)
	}
	if s.HeadingsByLevel["1"] != 3 || s.HeadingsByLevel["2"] != 3 || s.HeadingsByLevel["3"] != 2 {
		t.Fatalf("分级计数要 3/3/2，got %v", s.HeadingsByLevel)
	}
	if s.Placeholders != 1 || s.Tables != 2 || s.TableCells != 8 || s.TableNotes != 1 || s.Figures != 1 {
		t.Fatalf("角色计数不符：预留位=%d 表=%d 格=%d 表注=%d 插图=%d", s.Placeholders, s.Tables, s.TableCells, s.TableNotes, s.Figures)
	}
	if s.FigCaptions != 1 || s.TblCaptions != 2 {
		t.Fatalf("题注计数要 图1/表2，got 图%d/表%d", s.FigCaptions, s.TblCaptions)
	}
	if !s.Sectioned || s.SectionsAfter != 3 || s.SectionsBefore != 1 {
		t.Fatalf("单节稿应分三节，got before=%d after=%d sectioned=%v", s.SectionsBefore, s.SectionsAfter, s.Sectioned)
	}
	if s.TocMode != "static" || len(r1.TocEntries) != 8 {
		t.Fatalf("目录模式要 static 且 8 条，got %s / %d 条", s.TocMode, len(r1.TocEntries))
	}
	if r1.ContentCheck.Checked {
		t.Fatalf("pass-1 占位稿不应跑内容保全硬闸")
	}
	if r1.TocEntries[0].Text != "摘要" || r1.TocEntries[1].Text != "第1章 总则" || r1.TocEntries[7].Text != "2.1 结论" {
		t.Fatalf("目录条目编号口径不符: %v", r1.TocEntries)
	}

	// ── pass-2：带实测页码从源稿重跑，内容保全硬闸三项全等 ──
	entries := make([]map[string]string, len(r1.TocEntries))
	for i, e := range r1.TocEntries {
		entries[i] = map[string]string{"level": strconv.Itoa(e.Level), "text": e.Text, "page": strconv.Itoa(i + 1)}
	}
	eb, _ := json.Marshal(entries)
	entriesPath := filepath.Join(dir, "toc-entries.json")
	if err := os.WriteFile(entriesPath, eb, 0o644); err != nil {
		t.Fatal(err)
	}
	p2 := filepath.Join(dir, "pass2.docx")
	code, out = runRetypesetScript(t, 300, script, "--input", src, "--output", p2,
		"--template-spec", specPath, "--toc-entries", entriesPath)
	if code != 0 {
		t.Fatalf("pass-2 退出码 %d（要 0）:\n%s", code, truncateStr(out, 1500))
	}
	r2 := parseRetypesetReceipt(t, out)
	if !r2.ContentCheck.Checked || !r2.ContentCheck.OK {
		t.Fatalf("pass-2 内容保全应对账全等: %+v", r2.ContentCheck)
	}
	if r2.ContentCheck.Paragraphs == 0 || r2.ContentCheck.Cells != 8 || r2.ContentCheck.Drawings != 1 || r2.ContentCheck.Media != 1 {
		t.Fatalf("内容保全读数不符：段=%d 格=%d drawing=%d 媒体=%d", r2.ContentCheck.Paragraphs, r2.ContentCheck.Cells, r2.ContentCheck.Drawings, r2.ContentCheck.Media)
	}
	if _, err := os.Stat(p2); err != nil {
		t.Fatalf("pass-2 产物没落盘: %v", err)
	}

	// ── dry-run：不落盘 ──
	dry := filepath.Join(dir, "dry.docx")
	code, out = runRetypesetScript(t, 300, script, "--input", src, "--output", dry,
		"--template-spec", specPath, "--dry-run")
	if code != 0 {
		t.Fatalf("dry-run 退出码 %d（要 0）:\n%s", code, truncateStr(out, 800))
	}
	if _, err := os.Stat(dry); !os.IsNotExist(err) {
		t.Fatalf("dry-run 不落盘被违反（文件在册）")
	}
	rd := parseRetypesetReceipt(t, out)
	if rd.Mode != "dry" || !rd.ContentCheck.Checked {
		t.Fatalf("dry-run 回执形态不符: mode=%s checked=%v", rd.Mode, rd.ContentCheck.Checked)
	}

	// ── 负向：无标题稿 → 退出码 3 + 疑似标题行，不猜 ──
	nohead := filepath.Join(dir, "nohead.docx")
	nh, err := os.Create(nohead)
	if err != nil {
		t.Fatal(err)
	}
	_ = nh.Close()
	const noheadPy = `
import sys
from docx import Document
d = Document()
for txt in ("第1章 总则", "编制目的与依据说明。", "1.1 编制目的", "正文若干。"):
    d.add_paragraph(txt)
d.save(sys.argv[1])
`
	if err := os.WriteFile(filepath.Join(dir, "mk_nohead.py"), []byte(noheadPy), 0o644); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command("python", "-I", filepath.Join(dir, "mk_nohead.py"), nohead).CombinedOutput(); err != nil {
		t.Fatalf("无标题稿构造失败: %v\n%s", err, truncateStr(string(out), 500))
	}
	code, out = runRetypesetScript(t, 120, script, "--input", nohead, "--output", filepath.Join(dir, "nh.docx"),
		"--template-spec", specPath)
	if code != 3 {
		t.Fatalf("无标题稿退出码要 3，got %d:\n%s", code, truncateStr(out, 800))
	}
	r3 := parseRetypesetReceipt(t, out)
	if len(r3.Structure.SuspectedHeadings) == 0 {
		t.Fatalf("无标题稿应列疑似标题行（不猜）: %+v", r3.Structure.SuspectedHeadings)
	}
	if _, err := os.Stat(filepath.Join(dir, "nh.docx")); !os.IsNotExist(err) {
		t.Fatalf("退出码 3 不应落产物")
	}

	// ── 负向：题注跳号 → 退出码 1 列位置，不静默重排 ──
	gap := filepath.Join(dir, "gapcap.docx")
	const gapPy = `
import sys
from docx import Document
d = Document()
d.add_paragraph("第1章 总则", style="Heading 1")
d.add_paragraph("表1-1 设备表")
t = d.add_table(rows=1, cols=2)
t.rows[0].cells[0].text = "1"
t.rows[0].cells[1].text = "2"
d.add_paragraph("表1-3 结果表")
t2 = d.add_table(rows=1, cols=2)
t2.rows[0].cells[0].text = "a"
t2.rows[0].cells[1].text = "b"
d.save(sys.argv[1])
`
	if err := os.WriteFile(filepath.Join(dir, "mk_gap.py"), []byte(gapPy), 0o644); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command("python", "-I", filepath.Join(dir, "mk_gap.py"), gap).CombinedOutput(); err != nil {
		t.Fatalf("跳号稿构造失败: %v\n%s", err, truncateStr(string(out), 500))
	}
	code, out = runRetypesetScript(t, 120, script, "--input", gap, "--output", filepath.Join(dir, "gap.docx"),
		"--template-spec", specPath)
	if code != 1 {
		t.Fatalf("题注跳号退出码要 1，got %d:\n%s", code, truncateStr(out, 800))
	}
	rg := parseRetypesetReceipt(t, out)
	if !strings.Contains(rg.Error, "表1-3 应为序号 2") {
		t.Fatalf("跳号错误应列位置（表1-3 应为序号 2），got %q", rg.Error)
	}
}

// TestDocxRetypesetPyCompile 内嵌脚本语法闸（真解释器 py_compile）。
func TestDocxRetypesetPyCompile(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过")
	}
	requireLivePythonDocx(t)
	t.Setenv("LOCALAPPDATA", filepath.Join(t.TempDir(), "localappdata"))
	script, err := materializeBundledScript("docx/scripts/docx_retypeset.py")
	if err != nil {
		t.Fatalf("物化失败: %v", err)
	}
	code, out := runDocxScript(t, 120e9, "-m", "py_compile", script)
	if code != 0 {
		t.Fatalf("py_compile 失败（exit=%d）:\n%s", code, truncateStr(out, 1200))
	}
}

// TestDocxRetypesetExecuteFlow Go 编排实弹（渲染缝打桩，不碰 LibreOffice）：
// confirm 闸 → dry_run；两遍法全链（占位目录页带点线 → 防误判 → 实测回填+显示页码）；
// 渲染链不可用回落裸 TOC 域且回执如实标注。
func TestDocxRetypesetExecuteFlow(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	if FindDocxRetypesetScript() == "" {
		t.Fatal("retypeset 脚本物化后应可找到")
	}
	specPath := retypesetSpecForTest(t, root, "报告（规范字号版）")
	_ = specPath // Execute 自己经 docxTemplateSpec 取规格；此处只预验出口可用
	src := filepath.Join(root, "src.docx")
	png := filepath.Join(root, "fig.png")
	writeLivePNG(t, png)
	buildRetypesetSrcDocx(t, src, png)
	tool := NewDocxRetypesetTool(root)

	// pass-1 的目录条目（decoration 确定性——与脚本的 decorate_toc_entries 同源），
	// 打桩 PDF 逐页文本按它造：页 1=目录页（全部条目带点线引导符）、页 2/3=正文
	// （密挤多条但无点线，防误判判据的正向面）。
	tocTexts := []string{"摘要", "第1章 总则", "1.1 目的与依据", "1.1.1 评价标准",
		"1.2 项目概况与评价标准", "1.2.1 场地概况", "第2章 结论与建议", "2.1 结论"}
	tocPage := "目 录"
	for _, tx := range tocTexts {
		tocPage += "\n" + tx + "........—"
	}
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error {
		return os.WriteFile(dst, []byte("%PDF-fake"), 0o644)
	}
	longdocPDFPageTexts = func(string) ([]string, error) {
		return []string{
			tocPage,
			"摘要\n本报告对完工情况予以总结。\n第1章 总则\n1.1 目的与依据\n1.1.1 评价标准\n1.2 项目概况与评价标准",
			"1.2.1 场地概况\n第2章 结论与建议\n2.1 结论\n正文。",
		}, nil
	}

	// ── confirm 闸：不真=按 dry_run 走、不落盘、回执写明 ──
	outPath := filepath.Join(root, "out", "retyped.docx")
	args, _ := json.Marshal(map[string]any{"path": src, "output_path": outPath})
	receipt, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("confirm 缺席应按 dry_run 走（不是拒绝）: %v", err)
	}
	if _, serr := os.Stat(outPath); !os.IsNotExist(serr) {
		t.Fatalf("confirm 缺席不应落产物")
	}
	if !strings.Contains(receipt, "confirm 未带") || !strings.Contains(receipt, "dry-run") {
		t.Fatalf("回执应写明 confirm 未带与 dry_run 行为:\n%s", truncateStr(receipt, 800))
	}

	// ── 两遍法全链：实测回填 + 显示页码 + 产物在册 + sha256 ──
	args, _ = json.Marshal(map[string]any{"path": src, "output_path": outPath, "confirm": true})
	receipt, err = tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("confirm=true 全链失败: %v", err)
	}
	if _, serr := os.Stat(outPath); serr != nil {
		t.Fatalf("产物没落盘: %v", serr)
	}
	if !strings.Contains(receipt, "TOC 域+实测缓存（8/8 条渲染实测回填，按正文节显示页码") {
		t.Fatalf("回执应报 8/8 实测回填与显示页码换算:\n%s", truncateStr(receipt, 900))
	}
	if !strings.Contains(receipt, "3 节（封面无页眉页脚") {
		t.Fatalf("回执应报分节:\n%s", truncateStr(receipt, 900))
	}
	if !strings.Contains(receipt, "内容保全：正文段落") || !strings.Contains(receipt, "全部一致") {
		t.Fatalf("回执应报内容保全三项全等:\n%s", truncateStr(receipt, 900))
	}
	if !strings.Contains(receipt, "sha256：") {
		t.Fatalf("回执应带 Go 自算 sha256:\n%s", truncateStr(receipt, 900))
	}
	// 产物里目录页码=显示页码（正文首页为 1——pass-1 目录页被防误判跳过、
	// 摘要/总则等条目落在物理页 2 → 显示 1）。python-docx 把 \t 写成 <w:tab/>
	// 元素，断言走去标签文本（第1章 总则 + 页码 1 相邻）。
	outXML := string(readZipEntry(t, outPath, "word/document.xml"))
	if !strings.Contains(stripXMLTags(outXML), "第1章 总则1") {
		t.Fatalf("目录缓存应写显示页码（第1章 总则→1）")
	}

	// ── 渲染链不可用 → 裸 TOC 域回落、回执如实标注、产物照常落 ──
	longdocConvertToPdf = func(src, dst string) error {
		return errors.New("soffice 不在位（测试桩）")
	}
	fallback := filepath.Join(root, "out", "fallback.docx")
	args, _ = json.Marshal(map[string]any{"path": src, "output_path": fallback, "confirm": true})
	receipt, err = tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("渲染不可用应回落不失败: %v", err)
	}
	if !strings.Contains(receipt, "裸 TOC 域回落") || !strings.Contains(receipt, "渲染链不可用") {
		t.Fatalf("回执应如实标注回落原因:\n%s", truncateStr(receipt, 900))
	}
	fbXML := string(readZipEntry(t, fallback, "word/document.xml"))
	if !strings.Contains(fbXML, "目录页码待生成") {
		t.Fatalf("回落产物应带裸 TOC 域占位")
	}
}

// stripXMLTags 去 XML 标签（w:tab 之类无文字元素随之一并消失）。
func stripXMLTags(s string) string {
	var b strings.Builder
	inTag := false
	for _, r := range s {
		switch {
		case r == '<':
			inTag = true
		case r == '>':
			inTag = false
		case !inTag:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// buildRetypesetSecSrcDocx 合成「封面文字 + 带分页符空段 + 目录 + 源稿页眉页脚
// 部件」形态（L3 返修两个根因的复现形态：带分页符的空段紧邻目录标题之前；
// 源稿节自带页眉页脚部件）。
func buildRetypesetSecSrcDocx(t *testing.T, outPath string) {
	t.Helper()
	const py = `
import sys
from docx import Document
from docx.enum.text import WD_BREAK
from docx.oxml.ns import qn

def main(out):
    doc = Document()
    sec = doc.sections[0]
    sec.header.is_linked_to_previous = False
    sec.header.paragraphs[0].add_run("源稿页眉文字")
    sec.footer.is_linked_to_previous = False
    fp = sec.footer.paragraphs[0]
    fp.add_run("源稿页脚占位")
    def line(text, style=None):
        return doc.add_paragraph(text, style=style) if style else doc.add_paragraph(text)
    line("测试文档封面标题")
    line("编制单位：某某环境科技有限公司")
    pb = doc.add_paragraph()
    pb.add_run().add_break(WD_BREAK.PAGE)
    line("目 录")
    line("第1章 总则 .......... 1")
    line("第2章 结论 .......... 3")
    line("第1章 总则", style="Heading 1")
    line("正文一段。")
    line("第2章 结论", style="Heading 1")
    line("结论正文。")
    doc.save(out)

main(sys.argv[1])
`
	pyPath := filepath.Join(t.TempDir(), "build_sec_src.py")
	if err := os.WriteFile(pyPath, []byte(py), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := exec.Command("python", "-I", pyPath, outPath).CombinedOutput()
	if err != nil {
		t.Fatalf("分节形态构造失败: %v\n%s", err, truncateStr(string(out), 800))
	}
}

// TestDocxRetypesetSectionsAndParts 返修回归（渲染缝打桩，不碰 LibreOffice）：
//   - #1 载体位置：封面文字段在第一个分节段之前（封面文字属第 1 节）；带分页符
//     的空段被用作封面节载体且分页痕迹被清掉（分节符自己起新页）；
//   - #2 部件分家：封面节不带页眉页脚引用；目录节与正文节各有自己的页眉/页脚
//     部件（rId 不同、经 rels 解析到不同目标），都不是源稿那份；页眉文字保留
//     源稿页眉；页脚目录节只有 PAGE、正文节只有「第 {page} 页」。
func TestDocxRetypesetSectionsAndParts(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	root := t.TempDir()
	prevRoot := workRoot()
	SetWorkRoot(root)
	t.Cleanup(func() { SetWorkRoot(prevRoot) })
	t.Setenv("LOCALAPPDATA", filepath.Join(root, "localappdata"))
	if FindDocxRetypesetScript() == "" {
		t.Fatal("retypeset 脚本物化后应可找到")
	}
	src := filepath.Join(root, "sec_src.docx")
	buildRetypesetSecSrcDocx(t, src)
	tool := NewDocxRetypesetTool(root)
	outPath := filepath.Join(root, "out", "sec.docx")

	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error {
		return os.WriteFile(dst, []byte("%PDF-fake"), 0o644)
	}
	longdocPDFPageTexts = func(string) ([]string, error) {
		return []string{
			"目 录\n第1章 总则........1\n第2章 结论........3",
			"第1章 总则\n正文一段。",
			"第2章 结论\n结论正文。",
		}, nil
	}
	args, _ := json.Marshal(map[string]any{"path": src, "output_path": outPath, "confirm": true})
	receipt, err := tool.Execute(context.Background(), args)
	if err != nil {
		t.Fatalf("实跑失败: %v", err)
	}
	if !strings.Contains(receipt, "全部一致") {
		t.Fatalf("内容保全应全等:\n%s", truncateStr(receipt, 800))
	}

	// 载体位置：封面文字段 index < 第一个带 in-pPr sectPr 的段 index。
	doc := parseDocXML(t, readZipEntry(t, outPath, "word/document.xml"))
	body := doc.children[0].child("body")
	if body == nil {
		t.Fatal("document.xml 没有 body")
	}
	coverIdx, firstSectIdx := -1, -1
	for i, el := range body.children {
		if el.name.Local == "p" {
			if coverIdx < 0 && strings.Contains(el.allText(), "测试文档封面标题") {
				coverIdx = i
			}
			if pp := el.child("pPr"); pp != nil && pp.child("sectPr") != nil && firstSectIdx < 0 {
				firstSectIdx = i
			}
		}
	}
	if coverIdx < 0 || firstSectIdx < 0 {
		t.Fatalf("没找到封面文字段或分节段（cover=%d sect=%d）", coverIdx, firstSectIdx)
	}
	if coverIdx > firstSectIdx {
		t.Fatalf("封面文字段（%d）应落在第一个分节段（%d）之前——封面文字落进了目录节", coverIdx, firstSectIdx)
	}
	if strings.Contains(string(readZipEntry(t, outPath, "word/document.xml")), `<w:br w:type="page"`) {
		t.Fatal("载体段上的分页痕迹应被清掉（分节符自己起新页）")
	}

	// 部件分家。
	refs := sectHeaderFooterRefs(t, outPath)
	if len(refs) != 3 {
		t.Fatalf("应有三节，got %d", len(refs))
	}
	if len(refs[0].headerRIds) != 0 || len(refs[0].footerRIds) != 0 {
		t.Fatalf("封面节不应带页眉页脚引用: %+v", refs[0])
	}
	relMap := docRelsMap(t, outPath)
	tocFooter, bodyFooter := relMap[refs[1].footerRIds[0]], relMap[refs[2].footerRIds[0]]
	if tocFooter == bodyFooter {
		t.Fatalf("目录节与正文节页脚应各是自己的部件（都指向 %s）", tocFooter)
	}
	if tocFooter == "footer1.xml" || bodyFooter == "footer1.xml" {
		t.Fatalf("目录/正文节页脚不得沿用源稿部件 footer1.xml")
	}
	tocFooterXML := string(readZipEntry(t, outPath, "word/"+tocFooter))
	bodyFooterXML := string(readZipEntry(t, outPath, "word/"+bodyFooter))
	if strings.Contains(tocFooterXML, "源稿页脚") || !strings.Contains(tocFooterXML, "PAGE") {
		t.Fatalf("目录节页脚应只有 PAGE 域: %.200s", tocFooterXML)
	}
	if strings.Contains(bodyFooterXML, "源稿页脚") || !strings.Contains(bodyFooterXML, "PAGE") ||
		!strings.Contains(stripXMLTags(bodyFooterXML), "第") {
		t.Fatalf("正文节页脚应只有「第 {PAGE} 页」: %.200s", bodyFooterXML)
	}
	tocHeader, bodyHeader := relMap[refs[1].headerRIds[0]], relMap[refs[2].headerRIds[0]]
	if tocHeader == bodyHeader || tocHeader == "header1.xml" || bodyHeader == "header1.xml" {
		t.Fatalf("目录/正文节页眉应各是自己的新部件（%s / %s）", tocHeader, bodyHeader)
	}
	if !strings.Contains(stripXMLTags(string(readZipEntry(t, outPath, "word/"+tocHeader))), "源稿页眉文字") ||
		!strings.Contains(stripXMLTags(string(readZipEntry(t, outPath, "word/"+bodyHeader))), "源稿页眉文字") {
		t.Fatal("目录/正文节页眉应保留源稿页眉文字")
	}
}
