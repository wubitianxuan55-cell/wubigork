// insert_mode_test.go — edit_file 插入/追加模式与 list_files ** 递归的回归
//（2026-12-27 夜间自进化批 A 组优化：fbmy4drjjz-0 锚点插入/文末追加、
// glob ** 递归语义对齐上游）。
package filetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func jsonArgs(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
func TestEditFileInsertModes(t *testing.T) {
	root := t.TempDir()
	doc := filepath.Join(root, "ch.md")
	body := "## 8.5 设备\n\n正文段落。\n"
	if err := os.WriteFile(doc, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewEditFileTool(root)

	// insert_before：锚点前整段插入（锚点保留）。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(doc)+`,"mode":"insert_before","old_string":"## 8.5 设备","new_string":"## 8.4 前置\n"}`))
	if err != nil || !strings.Contains(out, "edited") {
		t.Fatalf("insert_before: %v %s", err, out)
	}
	got, _ := os.ReadFile(doc)
	if !strings.HasPrefix(string(got), "## 8.4 前置\n## 8.5 设备") {
		t.Fatalf("insert_before 位置不对: %q", string(got[:40]))
	}

	// insert_after：锚点后插入。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(doc)+`,"mode":"insert_after","old_string":"## 8.4 前置","new_string":"\n插入内容"}`))
	if err != nil {
		t.Fatalf("insert_after: %v", err)
	}
	got, _ = os.ReadFile(doc)
	if !strings.Contains(string(got), "## 8.4 前置\n插入内容") {
		t.Fatalf("insert_after 未生效: %q", string(got[:60]))
	}

	// append_end：文末追加（自动补前置换行）。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(doc)+`,"mode":"append_end","new_string":"## 图表索引\n"}`))
	if err != nil {
		t.Fatalf("append_end: %v", err)
	}
	got, _ = os.ReadFile(doc)
	if !strings.HasSuffix(string(got), "## 图表索引\n") {
		t.Fatalf("append_end 应追加到文末: %q", string(got[len(got)-30:]))
	}

	// 锚点未命中：报错带最接近候选指引（replaceInContent 语义）。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(doc)+`,"mode":"insert_before","old_string":"不存在的锚","new_string":"x"}`))
	if err == nil || !strings.Contains(err.Error(), "锚点未命中") && !strings.Contains(err.Error(), "not found") {
		t.Fatalf("锚点未命中应报错: %v %s", err, out)
	}

	// replace 模式回归（默认）不受影响。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(doc)+`,"old_string":"正文段落。","new_string":"改后段落。"}`))
	if err != nil || !strings.Contains(out, "1 occurrence") {
		t.Fatalf("replace 默认模式回归: %v %s", err, out)
	}
}

func TestListFilesRecursiveGlob(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "图件", "子目录"), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, f := range []string{"图件/fig.png", "图件/子目录/deep.png", "根.png"} {
		if err := os.WriteFile(filepath.FromSlash(filepath.Join(root, f)), []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	tool := NewListFilesTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(root)+`,"pattern":"**/*.png","include_dirs":false}`))
	if err != nil {
		t.Fatalf("** 递归: %v", err)
	}
	for _, want := range []string{"图件/fig.png", "图件/子目录/deep.png", "根.png"} {
		if !strings.Contains(out, want) {
			t.Fatalf("**/*.png 应命中全部三层 %q:\n%s", want, out)
		}
	}
	// 单层语义不受 ** 改动影响（无 ** 走 filepath.Match）。
	out, err = tool.Execute(context.Background(), json.RawMessage(
		`{"path":`+jsonArgs(root)+`,"pattern":"图件/*.png","include_dirs":false}`))
	if err != nil {
		t.Fatalf("单层: %v", err)
	}
	if !strings.Contains(out, "fig.png") || strings.Contains(out, "deep.png") {
		t.Fatalf("单层 pattern 不应递归: %s", out)
	}
}
