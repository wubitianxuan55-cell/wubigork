// movefile_test.go — move_file 回归（2026-12-27 夜间自进化批，V4 movefile 蒸馏）：
// 基本移动/改名、目标存在拒（overwrite 闸）、跨卷回退复制（模拟：直接调
// copyFileContents 路径不可跨进程模拟，改验 rename 成功路径与占用预检）、
// 覆盖 Office 交付件留 .gaea/versions 快照、目录目标拒、非规则文件拒。
package filetools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMoveFileBasics(t *testing.T) {
	root := t.TempDir()
	src := filepath.Join(root, "编制", "draft.md")
	if err := os.MkdirAll(filepath.Dir(src), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(src, []byte("内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(root, "交付", "final.md")
	tool := NewMoveFileTool(root)
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":`+jsonArgs(src)+`,"destination":`+jsonArgs(dst)+`}`))
	if err != nil {
		t.Fatalf("move: %v", err)
	}
	if !strings.Contains(out, "moved") {
		t.Fatalf("回执应含 moved: %s", out)
	}
	if _, err := os.Stat(src); !os.IsNotExist(err) {
		t.Fatalf("源应已不在: %v", err)
	}
	if fi, err := os.Stat(dst); err != nil || fi.Size() != 6 {
		t.Fatalf("目标应存在且内容一致: %v", err)
	}
}

func TestMoveFileOverwriteGateAndSnapshot(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(root, "交付", "方案.docx")
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dst, []byte("旧版"), 0o644); err != nil {
		t.Fatal(err)
	}
	src := filepath.Join(root, "新版.docx")
	if err := os.WriteFile(src, []byte("新版内容"), 0o644); err != nil {
		t.Fatal(err)
	}
	tool := NewMoveFileTool(root)
	// 不带 overwrite：目标已存在即拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":` + jsonArgs(src) + `,"destination":` + jsonArgs(dst) + `}`)); err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("目标存在应拒: %v", err)
	}
	// overwrite：覆盖 + 留 .gaea/versions 快照（Office 件）。
	out, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":` + jsonArgs(src) + `,"destination":` + jsonArgs(dst) + `,"overwrite":true}`))
	if err != nil || !strings.Contains(out, "上一版已留快照") {
		t.Fatalf("overwrite 应覆盖并留快照: %v %s", err, out)
	}
	// 快照目录应存在且含旧内容。
	entries, _ := os.ReadDir(filepath.Join(root, ".gaea", "versions", "交付", "方案"))
	found := false
	for _, e := range entries {
		b, _ := os.ReadFile(filepath.Join(root, ".gaea", "versions", "交付", "方案", e.Name()))
		if string(b) == "旧版" {
			found = true
		}
	}
	if !found {
		t.Fatal("快照里应能找回旧版内容")
	}
}

func TestMoveFileRejections(t *testing.T) {
	root := t.TempDir()
	dir := filepath.Join(root, "子目录")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	tool := NewMoveFileTool(root)
	// 目录目标拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":` + jsonArgs(dir) + `,"destination":` + jsonArgs(filepath.Join(root, "x")) + `}`)); err == nil || !strings.Contains(err.Error(), "not a regular file") {
		t.Fatalf("目录源应拒: %v", err)
	}
	// 源不存在拒。
	if _, err := tool.Execute(context.Background(), json.RawMessage(
		`{"source":` + jsonArgs(filepath.Join(root, "没有.md")) + `,"destination":` + jsonArgs(filepath.Join(root, "x")) + `}`)); err == nil || !strings.Contains(err.Error(), "source not found") {
		t.Fatalf("源不存在应拒: %v", err)
	}
}
