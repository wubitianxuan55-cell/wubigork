package builtin

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// 工作区内递归删除一律拒（fb-稚龙-1211 文风大修 P0#2 拍板 A，2026-12-11）：
// 执行面与静态 guard 同口径；工作区外递归删除维持直接执行（temp 清理刻意
// 偏差），且不得生成 .trash 副本或把目标「移动」过去。
func TestBashDeletesChildDirectoryDirectly(t *testing.T) {
	// 工作区内：rm -rf build 拒，目标原样保留。
	root := t.TempDir()
	victim := filepath.Join(root, "build")
	if err := os.MkdirAll(victim, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(victim, "artifact.txt"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	b := bash{workDir: root}
	if out, err := b.Execute(context.Background(), []byte(`{"command":"rm -rf build"}`)); err == nil || !strings.Contains(out+errString(err), "parallel agents") {
		t.Fatalf("工作区内递归 rm 应拒（带出路），got err=%v out=%q", err, out)
	}
	if _, err := os.Stat(victim); err != nil {
		t.Fatalf("拒绝后目标必须原样保留: %v", err)
	}

	// 工作区外：直接删除，无 .trash 回退。
	ext := t.TempDir()
	extVictim := filepath.Join(ext, "build")
	if err := os.MkdirAll(extVictim, 0o755); err != nil {
		t.Fatal(err)
	}
	if out, err := b.Execute(context.Background(), []byte(`{"command":"rm -rf `+filepath.ToSlash(extVictim)+`"}`)); err != nil {
		t.Fatalf("direct rm failed: %v (out=%q)", err, out)
	}
	if _, err := os.Stat(extVictim); !os.IsNotExist(err) {
		t.Fatalf("target still exists after rm: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, ".trash")); !os.IsNotExist(err) {
		t.Fatalf("rm created a .trash fallback: %v", err)
	}
}

func errString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
