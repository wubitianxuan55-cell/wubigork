package filetools

// readfile_clamp_test.go — read_file 越界参数钳制的回执明示（2026-12-27 工具
// 自测反馈：limit=10001 此前静默按 10000 返回，回执看不出；max_bytes 同病）。
// 口径：越界被钳 → 回执尾加「⚠ 参数已钳制：<参数> <from>→<to>」；缺省（≤0）
// 与恰好等于上限不算钳制、不提示。

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// TestReadFileLimitClampNote 越界 limit 钳到 10000 并在回执明示 from→to。
func TestReadFileLimitClampNote(t *testing.T) {
	dir := t.TempDir()
	var body strings.Builder
	for i := 1; i <= 50; i++ {
		fmt.Fprintf(&body, "line%d\n", i)
	}
	if err := os.WriteFile(filepath.Join(dir, "doc.txt"), []byte(body.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, limit := range []int{10001, 20000} {
		out, err := NewReadFileTool(dir).Execute(context.Background(),
			json.RawMessage(fmt.Sprintf(`{"path":"doc.txt","limit":%d}`, limit)))
		if err != nil {
			t.Fatalf("limit=%d: %v", limit, err)
		}
		want := fmt.Sprintf("⚠ 参数已钳制：limit %d→10000", limit)
		if !strings.Contains(out, want) {
			t.Fatalf("limit=%d 回执应含 %q:\n%s", limit, want, out)
		}
		if !strings.Contains(out, "1→line1") {
			t.Fatalf("limit=%d 正文应照常返回（钳制只提示不吞内容）:\n%s", limit, out)
		}
	}
}

// TestReadFileNoClampNoteOnNormalLimit 负例：缺省（不传 / ≤0）与正常值不提示。
func TestReadFileNoClampNoteOnNormalLimit(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "doc.txt"), []byte("a\nb\nc\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, args := range []string{
		`{"path":"doc.txt"}`,
		`{"path":"doc.txt","limit":0}`,
		`{"path":"doc.txt","limit":2}`,
		`{"path":"doc.txt","limit":10000}`,
	} {
		out, err := NewReadFileTool(dir).Execute(context.Background(), json.RawMessage(args))
		if err != nil {
			t.Fatalf("%s: %v", args, err)
		}
		if strings.Contains(out, "参数已钳制") {
			t.Fatalf("%s 不应提示钳制:\n%s", args, out)
		}
	}
}

// TestReadFileMaxBytesClampNote 字节窗口同口径：越界 max_bytes 钳到 24576 并
// 明示；窗口按钳后的上限走（续读游标按 24576 给）。
func TestReadFileMaxBytesClampNote(t *testing.T) {
	dir := t.TempDir()
	payload := strings.Repeat("x", 40000)
	if err := os.WriteFile(filepath.Join(dir, "one.json"), []byte(payload), 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := NewReadFileTool(dir).Execute(context.Background(),
		json.RawMessage(`{"path":"one.json","byte_offset":0,"max_bytes":40000}`))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "⚠ 参数已钳制：max_bytes 40000→24576") {
		t.Fatalf("越界 max_bytes 回执应含钳制提示:\n%s", out)
	}
	if !strings.Contains(out, "pass byte_offset=24576") {
		t.Fatalf("续读游标应按钳后的 24576 给:\n%s", out)
	}
}

// TestReadFileNoClampNoteOnNormalMaxBytes 负例：缺省与恰好等于上限不提示。
func TestReadFileNoClampNoteOnNormalMaxBytes(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "one.json"), []byte(strings.Repeat("x", 40000)), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, args := range []string{
		`{"path":"one.json","byte_offset":0}`,
		`{"path":"one.json","byte_offset":0,"max_bytes":16384}`,
		`{"path":"one.json","byte_offset":0,"max_bytes":24576}`,
	} {
		out, err := NewReadFileTool(dir).Execute(context.Background(), json.RawMessage(args))
		if err != nil {
			t.Fatalf("%s: %v", args, err)
		}
		if strings.Contains(out, "参数已钳制") {
			t.Fatalf("%s 不应提示钳制:\n%s", args, out)
		}
	}
}
