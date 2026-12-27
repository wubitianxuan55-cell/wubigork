package officetools

// md_validate_aggregate_test.go — 2026-12-27 回执聚合批（实测反馈 fbmy5fk230-0）：
// md_validate checks=[images] 对「200 个图引指向同一个不存在的文件」不再逐行刷
// 40KB——缺失图引按解析后的目标路径聚合成行（×N → 同一路径，首例/末例行号）；
// 不同路径各一行；路径数超过 20 个时其余折叠。钉四件事：
//
//   - 50 个同路径图引 → 一行 ×50（含 ./ 前缀与 ../ 穿越两种同目标异写法）；
//   - 少量/不同路径不并行，逐条位置仍可见；单条发现保持原逐条文案；
//   - >20 个缺失路径折叠成「另有 N 个缺失路径未展开」，被折叠路径不点名；
//   - 头部条数统计按聚合前的原始发现数（「硬伤 50」与「×50」互相印证）。

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func mdvAggRun(t *testing.T, root, doc, args string) string {
	t.Helper()
	out, err := NewMdValidateTool(root).Execute(context.Background(), json.RawMessage(fmt.Sprintf(`{"path":%s%s}`, jsonMarshal(doc), args)))
	if err != nil {
		t.Fatalf("md_validate: %v", err)
	}
	return out
}

// TestMdValidateImagesAggregatedByTarget 50 个图引（含两种同目标异写法）指向同一
// 个缺失文件 → 一行「×50 → 同一路径 …（首例 L3，末例 L101）」，不再 50 行刷屏。
func TestMdValidateImagesAggregatedByTarget(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch.md")
	var b strings.Builder
	b.WriteString("# 第1章\n\n")
	for i := 0; i < 48; i++ { // 逐行图引，中间隔空行
		fmt.Fprintf(&b, "![图%d](图件/missing.png)\n\n", i)
	}
	// 同一解析路径的两种异写法也归并到同一组（./ 前缀、../ 穿越回同目录）。
	b.WriteString("![别名](./图件/missing.png)\n\n![穿越写法](图件/../图件/missing.png)\n")
	if err := os.WriteFile(doc, []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	out := mdvAggRun(t, root, doc, `,"checks":["images"]`)
	t.Logf("聚合后回执 %d 字节（50 行逐条形态约 50×130=6500 字节量级）", len(out))
	if n := strings.Count(out, "[images·硬伤]"); n != 1 {
		t.Fatalf("同一缺失路径应聚合成 1 行，实得 %d 行：\n%s", n, out)
	}
	if !strings.Contains(out, "×50") {
		t.Fatalf("应给出聚合计数 ×50（48 同写法+./ 别名+../ 穿越写法）：\n%s", out)
	}
	if !strings.Contains(out, "同一路径") || !strings.Contains(out, "首例 L3") || !strings.Contains(out, "末例 L") {
		t.Fatalf("聚合行应带同一路径与首例/末例行号：\n%s", out)
	}
	// 头部条数按聚合前的原始发现数：50 处硬伤与聚合行 ×50 互相印证。
	if !strings.Contains(out, "硬伤 50") {
		t.Fatalf("头部应保留原始发现数「硬伤 50」：\n%s", out)
	}
	// 逐条文案不重复进回执（旧形态 50 行各自带同一段文案）。
	if n := strings.Count(out, "插图未落盘就先引了"); n != 1 {
		t.Fatalf("逐条文案应只出现 1 次（旧形态=每行一次），实得 %d 次：\n%s", n, out)
	}
}

// TestMdValidateImagesDistinctPathsStaySeparate 负例：不同缺失路径各成一行；
// 单条发现保持原逐条文案（含原始写法与解析路径），两处的行号仍逐条可见。
func TestMdValidateImagesDistinctPathsStaySeparate(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "图件"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "图件", "ok.png"), []byte("png"), 0o644); err != nil {
		t.Fatal(err)
	}
	doc := filepath.Join(root, "ch.md")
	body := "# 第1章\n\n" +
		"![甲](图件/miss-a.png)\n\n" +
		"![乙](图件/miss-a.png)\n\n" +
		"![丙](图件/miss-b.png)\n\n" +
		"![在](图件/ok.png)\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	out := mdvAggRun(t, root, doc, `,"checks":["images"]`)
	if n := strings.Count(out, "[images·硬伤]"); n != 2 {
		t.Fatalf("两个缺失路径应各一行，实得 %d 行：\n%s", n, out)
	}
	if !strings.Contains(out, "×2 → 同一路径") || !strings.Contains(out, "首例 L3") || !strings.Contains(out, "末例 L5") {
		t.Fatalf("双例组应聚合成 ×2 并给首例/末例行号：\n%s", out)
	}
	if !strings.Contains(out, "图引指向的文件不存在：图件/miss-b.png（按 md 所在目录解析为") {
		t.Fatalf("单条发现应保持原逐条文案：\n%s", out)
	}
	if strings.Contains(out, "ok.png") {
		t.Fatalf("存在的图不该报：\n%s", out)
	}
}

// TestMdValidateImagesFoldBeyond20Paths 缺失路径超过 20 个：前 20 个各一行，
// 其余折叠成「另有 N 个缺失路径未展开」，被折叠路径不点名。
func TestMdValidateImagesFoldBeyond20Paths(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch.md")
	var b strings.Builder
	b.WriteString("# 第1章\n\n")
	const total = 22
	for i := 1; i <= total; i++ {
		fmt.Fprintf(&b, "![图%d](图件/miss%02d.png)\n\n", i, i)
	}
	if err := os.WriteFile(doc, []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	out := mdvAggRun(t, root, doc, `,"checks":["images"]`)
	if n := strings.Count(out, "图引指向的文件不存在："); n != 20 {
		t.Fatalf("应展开 20 个缺失路径（单条原文案），实得 %d 行：\n%s", n, out)
	}
	if !strings.Contains(out, "另有 2 个缺失路径未展开") {
		t.Fatalf("其余 2 个路径应折叠：\n%s", out)
	}
	if strings.Contains(out, "miss21.png") || strings.Contains(out, "miss22.png") {
		t.Fatalf("被折叠的路径不应点名：\n%s", out)
	}
	if !strings.Contains(out, "硬伤 22") {
		t.Fatalf("头部条数仍按原始发现数（22 处）：\n%s", out)
	}
}
