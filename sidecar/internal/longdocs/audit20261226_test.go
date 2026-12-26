package longdocs

// audit20261226_test.go — 2026-12-26 审计批 B 组（longdocs Go 半边）回归：
//   B2 ink 门 docx 直入渲染页区间（1-based 含端点，此前 page-1 判错页）；
//   B6 longdoc_verify 六门与 ReadTarget 的路径锚（workspace 在时生效）；
//   B11 safeDeliverableName 按 rune 截（中文标题劈半=坏 UTF-8 文件名）；
//   B15 words_range 非法区间点名（不再静默退化）；
//   B16 单条目目录的目录页自匹配防护（点线引导符证据）；
//   B3  python 子进程环境钉 UTF-8 两键（seam + 活体编码探针）。

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// ── B2 ink 渲染页区间 ────────────────────────────────────────────────────────

func TestInkDocxRendersRequestedPage(t *testing.T) {
	dir := t.TempDir()
	pdf := filepath.Join(dir, "in.pdf")
	if err := os.WriteFile(pdf, []byte("%PDF-fake"), 0o644); err != nil {
		t.Fatal(err)
	}
	png := filepath.Join(dir, "page.png")
	writeLivePNG(t, png)
	var gotFirst, gotLast int
	orig := ldvRenderPageRange
	ldvRenderPageRange = func(ctx context.Context, pdfPath, prefix string, dpi, first, last int) ([]string, error) {
		gotFirst, gotLast = first, last
		return []string{png}, nil
	}
	t.Cleanup(func() { ldvRenderPageRange = orig })

	out, err := (longdocVerifyTool{}).Execute(t.Context(),
		[]byte(`{"action":"ink","docx":`+jsonQuote(pdf)+`,"page":3}`))
	if err != nil {
		t.Fatalf("ink 执行失败: %v", err)
	}
	// RenderPDFPageRange 的 first/last 是 1-based 含端点：page=3 → 3..3。
	// 修前传 page-1 → 渲染 2..3、pngs[0] 是第 2 页，判色的是错页。
	if gotFirst != 3 || gotLast != 3 {
		t.Fatalf("page=3 应渲染 3..3（1-based 含端点），实际 %d..%d——判色的是错页", gotFirst, gotLast)
	}
	if !strings.Contains(out, "判色") {
		t.Fatalf("回执应走到判色面: %s", out)
	}
}

// ── B6 verify 路径锚 ─────────────────────────────────────────────────────────

func TestVerifyReadTargetFollowsWorkspace(t *testing.T) {
	ws, boot := newWsFixture(t)
	withBootRoot(t, boot)

	// workspace 在时相对 docx 按锚解析（修前恒锚启动根）。
	abs, ok := (longdocVerifyTool{}).ReadTarget(
		[]byte(`{"action":"book","docx":"方案/册.docx","workspace":` + jsonQuote(ws) + `}`))
	if !ok || abs != filepath.Join(ws, "方案", "册.docx") {
		t.Fatalf("book 相对 docx 应按 workspace 锚解析: %q ok=%v", abs, ok)
	}
	// 锚推不出：退回启动根（读语义不变）。
	abs, ok = (longdocVerifyTool{}).ReadTarget([]byte(`{"action":"book","docx":"册.docx"}`))
	if !ok || abs != filepath.Join(boot, "册.docx") {
		t.Fatalf("无锚相对 docx 应退回启动根: %q ok=%v", abs, ok)
	}
}

func TestVerifyChapterFollowsWorkspace(t *testing.T) {
	ws, boot := newWsFixture(t)
	withBootRoot(t, boot)
	md := filepath.Join(ws, "第一章.md")
	if err := os.WriteFile(md, []byte("# 第一章 总则\n\n正文一段。\n\n图1-1 示意图\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	out, err := (longdocVerifyTool{}).Execute(t.Context(),
		[]byte(`{"action":"chapter","path":"第一章.md","workspace":`+jsonQuote(ws)+`}`))
	if err != nil {
		t.Fatalf("带 workspace 的相对 path 应解析到工作区: %v", err)
	}
	if !strings.Contains(out, filepath.Join(ws, "第一章.md")) {
		t.Fatalf("回执应按工作区锚显示路径: %s", out)
	}

	// 无 workspace：按启动根解析 → 读不到（读语义原样）。
	_, err = (longdocVerifyTool{}).Execute(t.Context(), []byte(`{"action":"chapter","path":"第一章.md"}`))
	if err == nil || !strings.Contains(err.Error(), "读取章节失败") {
		t.Fatalf("无锚时应按启动根解析并如实报缺: %v", err)
	}
}

// ── B11 交付名 rune 截断 ─────────────────────────────────────────────────────

func TestSafeDeliverableNameRuneSafe(t *testing.T) {
	// 2 字节 é + 20 个 3 字节汉字 = 62 字节：按字节截 60 会把最后一个汉字劈半
	// （修前 utf8.ValidString=false，写盘文件名带 U+FFFD）。
	got := safeDeliverableName("é" + strings.Repeat("汉", 20))
	if !isUTF8Valid(got) {
		t.Fatalf("截断后须仍是合法 UTF-8: %q", got)
	}
	if !strings.HasPrefix(got, "é") {
		t.Fatalf("内容不应被破坏: %q", got)
	}
	// 长名截到 60 rune（修前按字节截只得到 20 个汉字）。
	got = safeDeliverableName(strings.Repeat("汉", 80))
	if n := runeLen(got); n != 60 {
		t.Fatalf("应截到 60 rune，得到 %d", n)
	}
}

func isUTF8Valid(s string) bool {
	for _, r := range s {
		if r == 0xFFFD {
			// 源串没有 U+FFFD：出现即说明截断劈坏了序列。
			return false
		}
	}
	return true
}

func runeLen(s string) int { return len([]rune(s)) }

// ── B15 words_range 非法区间点名 ─────────────────────────────────────────────

func TestQuotaWordsRangeInvalidNamed(t *testing.T) {
	m := &longdocManifestFile{Title: "x", Chapters: []longdocChapter{
		{No: 1, Title: "第一章", WordsRange: []int{50, 10}},  // 逆序
		{No: 2, Title: "第二章", WordsRange: []int{100}},     // 单值
		{No: 3, Title: "第三章", WordsRange: []int{10, 100}}, // 合法：不点名
	}}
	out := longdocQuotaSummary(m, filepath.Join(t.TempDir(), "manifest.json"))
	if !strings.Contains(out, "words_range=[50 10]") || !strings.Contains(out, "words_range=[100]") {
		t.Fatalf("非法区间应逐条点名（修前静默按无区间处理）: %s", out)
	}
	if n := strings.Count(out, "非法"); n != 2 {
		t.Fatalf("合法区间不应被点名（实得 %d 处）: %s", n, out)
	}
}

// ── B16 单条目目录的自匹配防护 ───────────────────────────────────────────────

func TestMeasureTocEntriesSingleEntryTocPage(t *testing.T) {
	origConv, origPages := longdocConvertToPdf, longdocPDFPageTexts
	defer func() { longdocConvertToPdf, longdocPDFPageTexts = origConv, origPages }()
	longdocConvertToPdf = func(src, dst string) error {
		return os.WriteFile(dst, []byte("%PDF-fake"), 0o644)
	}
	// 第 1 页=单条目占位目录（点线引导符）；第 2 页=正文章页（标题恰同文）。
	// 修前 hits>=2 永不成立 → 目录页不被标记 → 页码命到目录页自己（恒=1）。
	longdocPDFPageTexts = func(path string) ([]string, error) {
		return []string{
			"目录\n第一章 总则........1",
			"第一章 总则\n这里是第一章的正文内容。",
		}, nil
	}
	in := ExportDeliverableInput{TocEntries: []ExportTocEntry{
		{Text: "第一章 总则", Level: 1, Page: "—"},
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
	if got[0].Page != "2" {
		t.Fatalf("单条目目录应命到正文页 2，得到 %q（命到目录页=自匹配未防；误标正文页=防护过宽）", got[0].Page)
	}
}

// ── B3 python 子进程环境 ─────────────────────────────────────────────────────

func TestPythonExecEnvPinsUTF8(t *testing.T) {
	// 清掉父环境里的两键（开发机有用户级 PYTHONUTF8=1 会掩盖注入缺失）——
	// 断言两键必须来自 pythonExecEnv 的显式注入。
	t.Setenv("PYTHONUTF8", "")
	t.Setenv("PYTHONIOENCODING", "")
	env := pythonExecEnv()
	has := func(kv string) bool {
		for _, e := range env {
			if e == kv {
				return true
			}
		}
		return false
	}
	if !has("PYTHONUTF8=1") || !has("PYTHONIOENCODING=utf-8") {
		t.Fatalf("python 子进程环境须钉 UTF-8 两键（Windows Python 不吃 LANG/LC_ALL）: %v", env)
	}
	// CommandEnv 合并点语义仍在：确定性变量与 GAEA_CI 标记不丢。
	if !has("GAEA_CI=1") || !has("LC_ALL=C.UTF-8") {
		t.Fatalf("CommandEnv 的确定性注入不应丢: %v", env)
	}
}

func TestPythonExecEnvLiveEncoding(t *testing.T) {
	if out, err := exec.Command("python", "-c", "print(1)").CombinedOutput(); err != nil {
		t.Skipf("python 不在位，跳过活体编码探针: %v (%s)", err, strings.TrimSpace(string(out)))
	}
	cmd := exec.Command("python", "-c", "import sys;print(sys.stdout.encoding)")
	cmd.Env = pythonExecEnv()
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("编码探针失败: %v (%s)", err, strings.TrimSpace(string(out)))
	}
	// 钉了 PYTHONIOENCODING=utf-8 后管道编码恒 utf-8——修前无兜底，没设用户级
	// PYTHONUTF8 的机器上这里是 gbk（回执中文乱码 / 含 GBK 外字符时 print 抛
	// UnicodeEncodeError）。
	if enc := strings.ToLower(strings.TrimSpace(string(out))); !strings.Contains(enc, "utf") {
		t.Fatalf("管道编码应钉成 utf-8，得到 %q", enc)
	}
}
