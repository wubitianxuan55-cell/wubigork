package longdocs

// bundled_docx_audit_live_test.go — 2026-12-26 审计批 B 组（内嵌 create_docx.py
// 半边）的实弹回归：
//   B1 parse_markdown 对 `####`/`##无空格` 行的死循环（此前 python 100% CPU，
//      Go 侧 300s 超时整册导出失败）——纯函数级断言 + 带整体超时的整册导出；
//   B4 登记模板 base=公文 的编号缺省层（此前按 bid 反推伪 base，标题挂
//      「第1章」叠在公文字面编号上）；
//   B7 numbering 只给 1 层 + 目录含 level-2 条目的 fmts[1] 越界；
//   B8 缺分隔行的 Markdown 表（此前第二行数据被当分隔行吃掉、单行表整块丢弃）；
//   B10 正文控制字符剥离与坏 spec JSON 的人话错误。
// python / python-docx 缺席时 Skip（GAEA_LIVE_PYTHON_REQUIRED 下变红，同
// bundled_docx_live_test 的口径）。

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// materializeDocxScriptForTest 物化内嵌脚本（LOCALAPPDATA 指进临时目录，不碰
// 在跑旁车的缓存）。
func materializeDocxScriptForTest(t *testing.T) string {
	t.Helper()
	if t.Failed() {
		return ""
	}
	t.Setenv("LOCALAPPDATA", filepath.Join(t.TempDir(), "localappdata"))
	p, err := materializeBundledScript("docx/scripts/create_docx.py")
	if err != nil {
		t.Fatalf("物化内嵌脚本失败: %v", err)
	}
	return p
}

// runDocxScript 带整体超时跑内嵌脚本（B1 回归的挂死防线：回归成死循环时在
// timeout 内杀掉并报失败，而不是把测试挂死）。返回 exit code 与合并输出。
func runDocxScript(t *testing.T, timeout time.Duration, args ...string) (int, string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, "python", args...)
	out, err := cmd.CombinedOutput()
	code := 0
	if err != nil {
		ee, ok := err.(*exec.ExitError)
		if !ok {
			t.Fatalf("脚本执行失败（exit=%v，%v 超时杀掉=疑似回归成挂死）:\n%s", err, timeout, truncateStr(string(out), 2000))
		}
		code = ee.ExitCode()
	}
	return code, string(out)
}

// receiptWarnings 从脚本收尾回执 JSON 取 warnings（B8）。
func receiptWarnings(stdout string) []string {
	for _, line := range strings.Split(strings.TrimSpace(stdout), "\n") {
		line = strings.TrimSpace(line)
		if !strings.HasPrefix(line, "{") {
			continue
		}
		var r struct {
			OK       bool     `json:"ok"`
			Warnings []string `json:"warnings"`
		}
		if json.Unmarshal([]byte(line), &r) == nil && r.OK {
			return r.Warnings
		}
	}
	return nil
}

// ── B1 标题解析死循环 ────────────────────────────────────────────────────────

const deepHeadingMD = `# 回归报告

正文一段。

#### 四级标题

四级内容。

##### 五级标题

五级内容。

##无空格标签

标签行内容。

后续段落。
`

// TestLiveParseMarkdownDeepHeadings 纯函数级：parse_markdown 对四级/五级标题与
// 「##无空格标签」各成块、不挂死（修前内层 while 对当前行原地重跑 → 死循环）。
func TestLiveParseMarkdownDeepHeadings(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	mdPath := filepath.Join(dir, "in.md")
	if err := os.WriteFile(mdPath, []byte(deepHeadingMD), 0o644); err != nil {
		t.Fatal(err)
	}
	code := "import sys, json\n" +
		"sys.path.insert(0, r'" + filepath.ToSlash(filepath.Dir(script)) + "')\n" +
		"import create_docx as c\n" +
		"blocks = c.parse_markdown(open(r'" + filepath.ToSlash(mdPath) + "', encoding='utf-8').read())\n" +
		"print(json.dumps(blocks, ensure_ascii=False))\n"
	probe := filepath.Join(dir, "probe.py")
	if err := os.WriteFile(probe, []byte(code), 0o644); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "python", probe)
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("parse_markdown 探针失败（90s 超时杀掉=死循环回归）: %v\n%s", err, truncateStr(string(out), 1500))
	}
	var blocks []map[string]any
	if err := json.Unmarshal(out, &blocks); err != nil {
		t.Fatalf("探针输出解析失败: %v\n%s", err, truncateStr(string(out), 1500))
	}
	var h45, paras []string
	for _, b := range blocks {
		switch b["type"] {
		case "heading4", "heading5":
			h45 = append(h45, b["text"].(string))
		case "paragraph":
			paras = append(paras, b["text"].(string))
		}
	}
	// 2027-01-02 schema v2：####→heading4、#####→heading5（解析恒等式；此前按
	// heading3 处理是三级样式兜底——本批改判是派单验收里唯一允许的行为变化，
	// 断言随新解析口径改）。「##无空格标签」仍按普通段落文本保留。
	for _, want := range []string{"四级标题", "五级标题"} {
		if !containsAny(h45, want) {
			t.Fatalf("「%s」应按 heading4/heading5 成块: %v", want, h45)
		}
	}
	if !containsAny(paras, "##无空格标签") {
		t.Fatalf("「##无空格标签」应按普通段落文本保留: %v", paras)
	}
	if !containsAny(paras, "后续段落。") {
		t.Fatalf("后续内容不应丢: %v", paras)
	}
}

func containsAny(list []string, sub string) bool {
	for _, s := range list {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

// TestLiveExportDeepHeadingsTerminates 整册导出带整体超时：含四级/五级标题与
// 「##无空格标签」的 Markdown 导出成功且各成块（修前死循环 → 300s 超时整单失败）。
func TestLiveExportDeepHeadingsTerminates(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	mdPath := filepath.Join(dir, "in.md")
	outPath := filepath.Join(dir, "out.docx")
	if err := os.WriteFile(mdPath, []byte(deepHeadingMD), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out := runDocxScript(t, 120*time.Second, script, mdPath, outPath)
	if code != 0 {
		t.Fatalf("导出应成功（exit=%d）:\n%s", code, truncateStr(out, 1500))
	}
	if _, err := os.Stat(outPath); err != nil {
		t.Fatalf("docx 未落盘: %v", err)
	}
	docXML := string(readZipEntry(t, outPath, "word/document.xml"))
	for _, want := range []string{"四级标题", "五级标题", "##无空格标签", "后续段落。"} {
		if !strings.Contains(docXML, want) {
			t.Fatalf("document.xml 应含 %q（行被吞或 Markdown 原文漏出）", want)
		}
	}
}

// ── B4 公文登记模板的编号缺省层 ──────────────────────────────────────────────

func TestLiveTemplateBaseGongwenNoNumbering(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	tmpl := filepath.Join(dir, "tmpl.json")
	if err := os.WriteFile(tmpl, []byte(`{"base":"公文"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	mdPath := filepath.Join(dir, "in.md")
	outPath := filepath.Join(dir, "out.docx")
	if err := os.WriteFile(mdPath, []byte("# 第一章 总则\n\n正文一段。\n\n## 一、基本情况\n\n内容。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out := runDocxScript(t, 120*time.Second, script, mdPath, outPath, "--template-file", tmpl)
	if code != 0 {
		t.Fatalf("导出应成功（exit=%d）:\n%s", code, truncateStr(out, 1500))
	}
	docXML := string(readZipEntry(t, outPath, "word/document.xml"))
	// base=公文 → 编号联动关：标题字面原样进正文（修前按 bid 反推成「通用」→
	// 挂 _NUM_STD 多级编号、字面前缀被剥——「第一章」凭空消失，叠在公文字面
	// 编号上是内容损伤）。
	if !strings.Contains(docXML, "第一章") {
		t.Fatalf("base=公文 的登记模板不应给标题挂多级编号（标题字面「第一章」须保留）")
	}
}

// ── B7 单层编号 + level-2 目录条目 ───────────────────────────────────────────

func TestLiveTocDecorateSingleLevelNumbering(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	tmpl := filepath.Join(dir, "tmpl.json")
	if err := os.WriteFile(tmpl, []byte(`{"base":"通用","numbering":["第%1章"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	tocSpec := filepath.Join(dir, "toc.json")
	if err := os.WriteFile(tocSpec, []byte(
		`[{"text":"概述","level":1,"page":"1"},{"text":"背景","level":2,"page":"2"}]`), 0o644); err != nil {
		t.Fatal(err)
	}
	mdPath := filepath.Join(dir, "in.md")
	outPath := filepath.Join(dir, "out.docx")
	if err := os.WriteFile(mdPath, []byte("# 概述\n\n正文。\n\n## 背景\n\n内容。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	// 修前 fmts[1] 越界裸 traceback（exit 1）；修后 level-2 条目沿用字面。
	code, out := runDocxScript(t, 120*time.Second, script, mdPath, outPath,
		"--template-file", tmpl, "--toc", "--toc-spec", tocSpec)
	if code != 0 {
		t.Fatalf("1 层 numbering + level-2 目录条目不应裸 traceback（exit=%d）:\n%s", code, truncateStr(out, 1500))
	}
}

// ── B8 缺分隔行的 Markdown 表 ────────────────────────────────────────────────

func TestLiveMarkdownTableWithoutSeparator(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	mdPath := filepath.Join(dir, "in.md")
	outPath := filepath.Join(dir, "out.docx")
	// 两行 |-| 块、没有分隔行：修前第二行被当分隔行吃掉（「水泥」丢失且回执照
	// 报成功）；修后整块按段落文本保留 + 回执告警。
	if err := os.WriteFile(mdPath, []byte("# 表\n\n| 名称 | 数量 |\n| 水泥 | 10 |\n\n尾段。\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out := runDocxScript(t, 120*time.Second, script, mdPath, outPath)
	if code != 0 {
		t.Fatalf("导出应成功（exit=%d）:\n%s", code, truncateStr(out, 1500))
	}
	warns := receiptWarnings(out)
	if len(warns) == 0 || !containsAny(warns, "分隔行") {
		t.Fatalf("回执 warnings 应点名缺分隔行: %v", warns)
	}
	docXML := string(readZipEntry(t, outPath, "word/document.xml"))
	if !strings.Contains(docXML, "水泥") {
		t.Fatalf("数据行应按段落文本保留（修前被当分隔行吃掉）")
	}
	if strings.Contains(docXML, "<w:tbl>") {
		t.Fatalf("没有分隔行不该编造成表格")
	}
}

// ── B10 控制字符与坏 JSON ────────────────────────────────────────────────────

func TestLiveControlCharsStripped(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	specPath := filepath.Join(dir, "spec.json")
	outPath := filepath.Join(dir, "out.docx")
	// PDF 复制粘贴常见的 \x0c 换页符混进 spec 正文：修前 lxml 在 add_run 处抛
	// ValueError 裸堆栈（exit 1）。spec 模式是真实触发路径——Markdown 模式的
	// splitlines() 本来就把 \x0c 当行边界切开，走不到 add_run；JSON 里裸控制
	// 字符非法，走 \u000c 转义（json.loads 解出真字符后才到 add_run）。
	spec := `{"title":"报告","blocks":[{"type":"paragraph","text":"前段\u000c后段"}]}`
	if err := os.WriteFile(specPath, []byte(spec), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out := runDocxScript(t, 120*time.Second, script, specPath, outPath, "--spec")
	if code != 0 {
		t.Fatalf("含 \\x0c 的 spec 正文导出应成功（exit=%d）:\n%s", code, truncateStr(out, 1500))
	}
	docXML := string(readZipEntry(t, outPath, "word/document.xml"))
	if !strings.Contains(docXML, "前段后段") {
		t.Fatalf("控制字符应被剥离、正文原样保留（前段=%v 后段=%v）",
			strings.Contains(docXML, "前段"), strings.Contains(docXML, "后段"))
	}
	if strings.ContainsRune(docXML, '\x0c') {
		t.Fatalf("控制字符不应进 XML")
	}
}

func TestLiveSpecBadJSONHumanError(t *testing.T) {
	if testing.Short() {
		t.Skip("short 模式跳过内嵌脚本实弹")
	}
	requireLivePythonDocx(t)
	script := materializeDocxScriptForTest(t)
	dir := t.TempDir()
	specPath := filepath.Join(dir, "spec.json")
	if err := os.WriteFile(specPath, []byte("{\"title\": \"x\",}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	outPath := filepath.Join(dir, "out.docx")
	code, out := runDocxScript(t, 60*time.Second, script, specPath, outPath, "--spec")
	if code != 3 {
		t.Fatalf("坏 spec 应报人话错误退出 3（修前裸 JSONDecodeError 堆栈 exit 1），exit=%d:\n%s", code, truncateStr(out, 1500))
	}
	if !strings.Contains(out, "不是合法 JSON") || !strings.Contains(out, "行") {
		t.Fatalf("错误应带人话与行号: %s", truncateStr(out, 800))
	}
	if strings.Contains(out, "Traceback") {
		t.Fatalf("不应裸堆栈: %s", truncateStr(out, 800))
	}
}
