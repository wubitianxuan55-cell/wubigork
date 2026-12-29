// movefile_fence_test.go — move_file 目标侧工作区围栏回归（fbmy5gvyh5-0，
// 2026-12-30 白天拍板 proceed=同意反馈建议方向）：源在工作区（.gaea/ 标记）
// 内时目标默认必须在同一工作区内——实测发生过工作区文件被 move 到用户桌面、
// C:\Windows 被拒只是 OS 权限不是围栏；confirm:true 显式放行并在回执注明；
// 临时目录源（无标记）移入工作区的「发布」流向不受此栏；同工作区内随意移动。
package filetools

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// makeWorkspace 造一个带 .gaea/ 标记的临时工作区。
func makeWorkspace(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	return root
}

// writeWSFile 在 dir 下建多级文件（含父目录）。
func writeWSFile(t *testing.T, dir, rel, content string) string {
	t.Helper()
	p := filepath.Join(dir, rel)
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

// 围栏主路径：源在工作区内、目标在outside（模拟移到桌面）→ 拒且源原位不动。
func TestMoveFileTargetFenceRejectsOutsideWorkspace(t *testing.T) {
	ws := makeWorkspace(t)
	outside := t.TempDir()
	src := writeWSFile(t, ws, filepath.Join(".gaea", "work", "工具自测", "degenerate.md"), "payload\n")
	dst := filepath.Join(outside, "leaked.md")

	_, err := NewMoveFileTool(ws).Execute(bg(), mustArgs(t, map[string]any{"source": src, "destination": dst}))
	if err == nil {
		t.Fatal("目标在工作区外应拒")
	}
	for _, want := range []string{"目标在源工作区", "confirm:true", "bash cp"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error miss %q: %v", want, err)
		}
	}
	if _, serr := os.Stat(src); serr != nil {
		t.Errorf("source must stay put, stat err=%v", serr)
	}
	if _, serr := os.Stat(dst); !os.IsNotExist(serr) {
		t.Errorf("destination must not exist, stat err=%v", serr)
	}
}

// confirm:true 显式放行 + 回执注明。
func TestMoveFileTargetFenceConfirmAllows(t *testing.T) {
	ws := makeWorkspace(t)
	outside := t.TempDir()
	src := writeWSFile(t, ws, filepath.Join("work", "degenerate.md"), "payload\n")
	dst := filepath.Join(outside, "leaked.md")

	out := execTool(t, NewMoveFileTool(ws), map[string]any{"source": src, "destination": dst, "confirm": true})
	if !strings.Contains(out, "confirm") || !strings.Contains(out, "moved ") {
		t.Errorf("output = %q", out)
	}
	if content, err := os.ReadFile(dst); err != nil || string(content) != "payload\n" {
		t.Errorf("destination = %q err=%v", content, err)
	}
}

// 跨工作区移动同款被拦（dst 自己有 .gaea 标记、根不同）。
func TestMoveFileTargetFenceCrossWorkspace(t *testing.T) {
	wsA := makeWorkspace(t)
	wsB := makeWorkspace(t)
	src := writeWSFile(t, wsA, filepath.Join("造价", "a.md"), "A\n")
	dst := filepath.Join(wsB, "a.md")

	if _, err := NewMoveFileTool(wsA).Execute(bg(), mustArgs(t, map[string]any{"source": src, "destination": dst})); err == nil {
		t.Fatal("跨工作区移动应拒（不带 confirm）")
	}
	execTool(t, NewMoveFileTool(wsA), map[string]any{"source": src, "destination": dst, "confirm": true})
	if _, err := os.Stat(dst); err != nil {
		t.Errorf("confirm 放行后目标应存在: %v", err)
	}
}

// 临时目录源（无 .gaea 标记）移入工作区 = V4 铜陵 #2 的「发布」流向，不受栏。
func TestMoveFileTempSourceIntoWorkspaceAllowed(t *testing.T) {
	ws := makeWorkspace(t)
	tmp := t.TempDir()
	src := writeWSFile(t, tmp, "draft.md", "发布内容\n")
	dst := filepath.Join(ws, "交付", "draft.md")

	out := execTool(t, NewMoveFileTool(ws), map[string]any{"source": src, "destination": dst})
	if !strings.Contains(out, "moved ") || strings.Contains(out, "confirm 移出") {
		t.Errorf("output = %q", out)
	}
	if _, err := os.Stat(dst); err != nil {
		t.Errorf("destination: %v", err)
	}
}

// 同工作区内移动不受栏。
func TestMoveFileWithinSameWorkspaceAllowed(t *testing.T) {
	ws := makeWorkspace(t)
	src := writeWSFile(t, ws, filepath.Join("交付", "a.md"), "x\n")
	dst := filepath.Join(ws, ".gaea", "work", "a.md")

	out := execTool(t, NewMoveFileTool(ws), map[string]any{"source": src, "destination": dst})
	if !strings.Contains(out, "moved ") || strings.Contains(out, "confirm 移出") {
		t.Errorf("output = %q", out)
	}
}

// workspaceRootOf 直测：最近标记优先（嵌套两层取内层）；无标记=false。
func TestWorkspaceRootOfNearestMarkerWins(t *testing.T) {
	outer := makeWorkspace(t)
	inner := filepath.Join(outer, "子项目")
	if err := os.MkdirAll(filepath.Join(inner, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	src := writeWSFile(t, inner, filepath.Join("a", "b.md"), "x\n")
	got, ok := workspaceRootOf(src)
	if !ok || filepath.Clean(got) != filepath.Clean(inner) {
		t.Errorf("nearest marker: got %q ok=%v", got, ok)
	}
	if _, ok := workspaceRootOf(filepath.Join(t.TempDir(), "loose.md")); ok {
		t.Error("无标记散件不应给出工作区根")
	}
}
