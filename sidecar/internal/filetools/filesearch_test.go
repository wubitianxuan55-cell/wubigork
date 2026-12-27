package filetools

// filesearch_test.go — file_search 整件重写（2026-12-27 审计批）的回归：
//   - 文本命中带 文件:行号: 内容；大小写不敏感；回执首行是原样 query；
//   - GB18030 / UTF-16LE（带 BOM）文本文件能搜中（旧实现裸字节搜不中）；
//   - .docx 经纯 Go 抽取后可搜、位置标 ⟨docx 转文本 L行号⟩；
//   - .xlsx / 二进制 / 超大文件跳过并点名；路径不存在点名不静默；
//   - 读面围栏（凭据 / 会话件）不读、计数进回执、内容绝不进回执；
//   - node_modules 噪音目录整枝跳过；
//   - 截断语义：恰好 max_hits 条不报「还有更多」，多探一条才报；
//   - 目录递归 + workspace 相对路径锚。

import (
	"archive/zip"
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// writeMinimalDocx 造一个最小可解 docx：word/document.xml 里每段一个
// <w:p><w:r><w:t>…</w:t></w:r></w:p>（docmd.DocxText 纯 Go 抽取，不需要外部程序）。
func writeMinimalDocx(t *testing.T, path string, paragraphs []string) {
	t.Helper()
	var sb strings.Builder
	sb.WriteString(xmlHeader)
	sb.WriteString(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>`)
	for _, p := range paragraphs {
		sb.WriteString("<w:p><w:r><w:t>" + p + "</w:t></w:r></w:p>")
	}
	sb.WriteString(`</w:body></w:document>`)
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte(sb.String())); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
}

const xmlHeader = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`

// TestFileSearchTextHitsAndQueryEcho：命中格式 文件:行号: 内容；大小写不敏感；
// 回执首行回显原样 query（不是小写后的）。
func TestFileSearchTextHitsAndQueryEcho(t *testing.T) {
	root := t.TempDir()
	path := writeTemp(t, root, "notes.md", "intro line\nbudget plan approved\nBUDGET caps line\nunrelated\n")
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{path}, "query": "Budget"}))
	if err != nil {
		t.Fatal(err)
	}
	// 两处命中：小写 budget 与大写 BUDGET（大小写不敏感），带行号与内容。
	if !strings.Contains(out, filepath.ToSlash(path)+":2: budget plan approved") {
		t.Fatalf("应命中第 2 行且带 文件:行号: 内容:\n%s", out)
	}
	if !strings.Contains(out, filepath.ToSlash(path)+":3: BUDGET caps line") {
		t.Fatalf("应命中第 3 行:\n%s", out)
	}
	if strings.Contains(out, ":1: intro line") {
		t.Fatalf("不含检索词的行不该命中:\n%s", out)
	}
	// 回执首行是原样 query（旧实现会把 needle 小写后打印）。
	first := strings.SplitN(out, "\n", 2)[0]
	if !strings.Contains(first, `"Budget"`) || strings.Contains(first, `"budget"`) {
		t.Fatalf("回执首行应打印原样 query: %q", first)
	}
}

// TestFileSearchEncodings：GB18030 与 UTF-16LE（带 BOM）文本文件都能搜中
// （旧实现裸 string(raw) 字节搜，两种编码一律零命中）。
func TestFileSearchEncodings(t *testing.T) {
	root := t.TempDir()

	gbPath := filepath.Join(root, "gb.txt")
	if err := os.WriteFile(gbPath, Encode("第一行没有检索词\n预算调整说明在第二行\n", GB18030), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{gbPath}, "query": "预算"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, filepath.ToSlash(gbPath)+":2: 预算调整说明在第二行") {
		t.Fatalf("GB18030 文件应按编码解码后搜中:\n%s", out)
	}

	u16Path := filepath.Join(root, "u16.txt")
	if err := os.WriteFile(u16Path, Encode("第一行 filler\n预算审批表第二行\n", UTF16LE), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err = NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{u16Path}, "query": "预算审批表"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, filepath.ToSlash(u16Path)+":2: 预算审批表第二行") {
		t.Fatalf("UTF-16LE（带 BOM）文件应搜中:\n%s", out)
	}
}

// TestFileSearchDocxConverted：docx 走纯 Go 抽取后可搜，位置标 ⟨docx 转文本 L行号⟩。
// DocxText 把每个非空段落作为一段、段间以空行连接 → 第 3 段落在转出文本第 5 行。
func TestFileSearchDocxConverted(t *testing.T) {
	root := t.TempDir()
	docx := filepath.Join(root, "报告.docx")
	writeMinimalDocx(t, docx, []string{"第一季度报告", "成本分析", "对账单核对结论", "附注说明"})

	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{docx}, "query": "对账单"}))
	if err != nil {
		t.Fatal(err)
	}
	want := filepath.ToSlash(docx) + "⟨docx 转文本 L5⟩: 对账单核对结论"
	if !strings.Contains(out, want) {
		t.Fatalf("docx 应转文本后搜中且行号标注为转出文本行号:\n%s", out)
	}
	if !strings.Contains(out, "检索 1 个文件") {
		t.Fatalf("docx 计入已检索文件数:\n%s", out)
	}
	if strings.Contains(out, "未检索") {
		t.Fatalf("成功转换的 docx 不该进跳过名单:\n%s", out)
	}
}

// TestFileSearchSkipsNamed：xlsx 点名指 format_convert；二进制（扩展名黑名单 +
// 解码后含 NUL）计数；超 16MB 点名。
func TestFileSearchSkipsNamed(t *testing.T) {
	root := t.TempDir()
	writeTemp(t, root, "清单.xlsx", "PK fake bytes")
	if err := os.WriteFile(filepath.Join(root, "blob.bin"), []byte{0x00, 0x01, 0x02}, 0o644); err != nil {
		t.Fatal(err)
	}
	// 非 blacklist 扩展名但解码后含 NUL → 二进制兜底探不进来。
	if err := os.WriteFile(filepath.Join(root, "weird.log"), []byte("text\x00needleToken binary"), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root}, "query": "needleToken"}))
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"未检索", ".xlsx×1", "format_convert 转 md", "二进制文件 2 个"} {
		if !strings.Contains(out, want) {
			t.Errorf("回执缺 %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "needleToken binary") {
		t.Errorf("含 NUL 的文件内容不该进回执:\n%s", out)
	}
}

// TestFileSearchOversizeNamed：超过 16MB 的文件跳过并点名（os.Truncate 造稀疏
// 文件，不真写 16MB）。
func TestFileSearchOversizeNamed(t *testing.T) {
	root := t.TempDir()
	huge := filepath.Join(root, "huge.txt")
	if err := os.WriteFile(huge, []byte("oversizeNeedle small head\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Truncate(huge, fileSearchMaxFileBytes+1); err != nil {
		t.Fatal(err)
	}
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root}, "query": "oversizeNeedle"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "超过 16MB 的文件 1 个") {
		t.Fatalf("超 16MB 文件应点名跳过:\n%s", out)
	}
	if strings.Contains(out, "oversizeNeedle small head") {
		t.Fatalf("超限文件不该被读:\n%s", out)
	}
}

// TestFileSearchMissingPathReported：路径不存在逐条点名，不静默。
func TestFileSearchMissingPathReported(t *testing.T) {
	root := t.TempDir()
	miss := filepath.Join(root, "不存在.md")
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root, miss}, "query": "anything"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "路径不存在：") || !strings.Contains(out, "不存在.md") {
		t.Fatalf("不存在的路径应在回执点名:\n%s", out)
	}
}

// TestFileSearchFencesSkipWithoutLeaking：.env / .ssh/id_rsa / .gaea/sessions/x.jsonl
// 不读、计入围栏跳过，文件内容绝不进回执。
func TestFileSearchFencesSkipWithoutLeaking(t *testing.T) {
	root := t.TempDir()
	secret := "needleToken SUPERSECRETVALUE"
	for _, rel := range []string{".env", filepath.Join(".ssh", "id_rsa"), filepath.Join(".gaea", "sessions", "x.jsonl")} {
		p := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		writeTemp(t, filepath.Dir(p), filepath.Base(p), secret)
	}
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root}, "query": "needleToken"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "围栏跳过：凭据形态 2、会话件 1") {
		t.Fatalf("围栏跳过应计数进回执:\n%s", out)
	}
	if strings.Contains(out, "SUPERSECRETVALUE") {
		t.Fatalf("围栏文件的内容绝不该进回执:\n%s", out)
	}
	if !strings.Contains(out, "0 处命中") {
		t.Fatalf("围栏文件不该计为命中:\n%s", out)
	}
}

// TestFileSearchNoiseDirSkipped：node_modules 整枝跳过，正常文件照常命中。
func TestFileSearchNoiseDirSkipped(t *testing.T) {
	root := t.TempDir()
	nm := filepath.Join(root, "node_modules", "pkg")
	if err := os.MkdirAll(nm, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTemp(t, nm, "junk.js", "uniqueNeedleXYZ in vendored junk")
	writeTemp(t, root, "keep.txt", "uniqueNeedleXYZ in real file")

	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root}, "query": "uniqueNeedleXYZ"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, filepath.ToSlash(filepath.Join(root, "keep.txt"))+":1: uniqueNeedleXYZ in real file") {
		t.Fatalf("正常文件应命中:\n%s", out)
	}
	if strings.Contains(out, "node_modules") || strings.Contains(out, "junk.js") {
		t.Fatalf("node_modules 整枝不该出现在回执:\n%s", out)
	}
	if !strings.Contains(out, "1 处命中") {
		t.Fatalf("只应有一处命中:\n%s", out)
	}
}

// TestFileSearchTruncationSemantics：恰好 max_hits 条命中不报「还有更多」；
// max_hits+1 条才报且只列 max_hits 条。
func TestFileSearchTruncationSemantics(t *testing.T) {
	root := t.TempDir()
	exact := writeTemp(t, root, "exact.txt", "dup line 1\ndup line 2\ndup line 3\n中间隔一行\n")
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{exact}, "query": "dup", "max_hits": 3}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "还有更多命中") {
		t.Fatalf("恰好 max_hits 条不该报截断:\n%s", out)
	}
	if strings.Contains(out, "早停") {
		t.Fatalf("恰好 max_hits 条不该报早停:\n%s", out)
	}
	if got := strings.Count(out, "dup line "); got != 3 {
		t.Fatalf("恰好 3 条命中应全列，got %d:\n%s", got, out)
	}

	more := writeTemp(t, root, "more.txt", "dup line 1\ndup line 2\ndup line 3\ndup line 4\n")
	out, err = NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{more}, "query": "dup", "max_hits": 3}))
	if err != nil {
		t.Fatal(err)
	}
	// 早停口径（2026-12-27 造价场自测）：写明是达到 max_hits 后早停、扫了多少 /
	// 候选多少——别让「检索 N 个文件」读成「只扫了 N 个」的上限缺陷。
	if !strings.Contains(out, "达到 max_hits=3 后早停") || !strings.Contains(out, "已检索 1 个文件、候选共 1 个") {
		t.Fatalf("max_hits+1 条应按早停口径报:\n%s", out)
	}
	if !strings.Contains(out, "耗时") {
		t.Fatalf("回执应带耗时:\n%s", out)
	}
	if got := strings.Count(out, "dup line "); got != 3 {
		t.Fatalf("截断后只应列 3 条，got %d:\n%s", got, out)
	}
}

// TestFileSearchArtifactDirsSkippedByDefault（2026-12-27 造价场自测 B3）：递归默认
// 跳过 .gaea/renders 与 .gaea/versions（工具产物 + 交付快照的重复拷贝），.gaea/work
// 照搜；paths 显式指到过程产物目录时不跳。
func TestFileSearchArtifactDirsSkippedByDefault(t *testing.T) {
	root := t.TempDir()
	writeNested := func(rel, content string) string {
		t.Helper()
		p := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		return writeTemp(t, filepath.Dir(p), filepath.Base(p), content)
	}
	writeNested(".gaea/renders/a/页图说明.txt", "needle 在渲染目录\n")
	writeNested(".gaea/versions/b/交付快照.txt", "needle 在快照目录\n")
	work := writeNested(".gaea/work/c/底稿.txt", "needle 在工作底稿\n")
	// 别的目录里同名的普通子目录不受影响：只有 .gaea 下的 renders / versions 才算。
	writeNested("交付/renders/图纸说明.txt", "needle 在交付的 renders 子目录\n")
	out, err := NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{root}, "query": "needle"}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(out, "needle 在") != 2 {
		t.Fatalf("应只搜中 .gaea/work 与交付目录下的普通 renders 子目录:\n%s", out)
	}
	if !strings.Contains(out, "needle 在工作底稿") || !strings.Contains(out, "needle 在交付的 renders 子目录") {
		t.Fatalf("应命中的两处缺失:\n%s", out)
	}
	if !strings.Contains(out, "默认跳过过程产物目录 2 个") {
		t.Fatalf("回执应说明默认跳过了过程产物目录:\n%s", out)
	}
	_ = work
	// 显式指到过程产物目录：不跳。
	out, err = NewFileSearchTool(root).Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{filepath.Join(root, ".gaea", "renders")}, "query": "needle"}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "needle 在渲染目录") || strings.Contains(out, "默认跳过") {
		t.Fatalf("显式指向过程产物目录时不应跳过:\n%s", out)
	}
}

// TestFileSearchConvertCache（2026-12-27 B3）：docx / PDF 的转文本结果（含「无
// 文字层」的判定）按（路径、大小、mtime）缓存在进程里——第二次不重读；文件一改
// 键就变，不会读到旧文本。
func TestFileSearchConvertCache(t *testing.T) {
	fileSearchClearCache()
	t.Cleanup(fileSearchClearCache)
	root := t.TempDir()
	docx := filepath.Join(root, "稿.docx")
	writeMinimalDocx(t, docx, []string{"初稿内容 alpha", "第二段"})
	run := func() string {
		out, err := NewFileSearchTool(root).Execute(context.Background(),
			mustArgs(t, map[string]any{"paths": []string{docx}, "query": "alpha"}))
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	first := run()
	if strings.Contains(first, "来自缓存") || !strings.Contains(first, "初稿内容") {
		t.Fatalf("首搜应真抽取并命中:\n%s", first)
	}
	second := run()
	if !strings.Contains(second, "来自缓存 1 份") || !strings.Contains(second, "初稿内容") {
		t.Fatalf("二搜应命中缓存:\n%s", second)
	}
	// 改文件（内容变长 → 大小与 mtime 都变）：旧键失效，按新内容检索。
	writeMinimalDocx(t, docx, []string{"改后内容 beta beta beta", "第二段第二段"})
	out := run()
	if strings.Contains(out, "初稿内容") || strings.Contains(out, "来自缓存") {
		t.Fatalf("文件改了不应读到缓存旧文:\n%s", out)
	}
	// 「无文字层」的判定同样进缓存：第二次不再重读。
	pdf := writeTemp(t, root, "扫描件.pdf", "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n")
	for i := 0; i < 2; i++ {
		out, err := NewFileSearchTool(root).Execute(context.Background(),
			mustArgs(t, map[string]any{"paths": []string{pdf}, "query": "needle"}))
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(out, "PDF 无可用文字层 1 个") {
			t.Fatalf("第 %d 次：应如实报无文字层:\n%s", i+1, out)
		}
		if i == 1 && !strings.Contains(out, "来自缓存") {
			t.Fatalf("第二次无文字层判定应来自缓存:\n%s", out)
		}
	}
}

// TestFileSearchWorkspaceAnchor：相对路径 + workspace 参数作锚，目录递归照常。
func TestFileSearchWorkspaceAnchor(t *testing.T) {
	root := t.TempDir()
	sub := filepath.Join(root, "data")
	if err := os.MkdirAll(sub, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTemp(t, sub, "inner.txt", "锚点命中词在这里\n")

	out, err := NewFileSearchTool("").Execute(context.Background(),
		mustArgs(t, map[string]any{"paths": []string{"data"}, "query": "锚点命中词", "workspace": root}))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, filepath.ToSlash(filepath.Join(sub, "inner.txt"))+":1: 锚点命中词在这里") {
		t.Fatalf("相对路径应以 workspace 为锚递归检索:\n%s", out)
	}
}
