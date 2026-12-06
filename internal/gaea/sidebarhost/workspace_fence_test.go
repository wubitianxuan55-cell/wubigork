package sidebarhost

import (
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func newStrictWorkspaceHost(t *testing.T, external ExternalOpener) *Host {
	t.Helper()
	h, err := New(Options{
		Git:                   stubGit,
		External:              external,
		RequireRegisteredRoot: true,
		SettingsPath:          filepath.Join(t.TempDir(), "settings.json"),
		AllowedOrigins:        []string{"http://wails.localhost"},
		Logger:                slog.New(slog.NewTextHandler(io.Discard, nil)),
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return h
}

func TestStrictWorkspaceRequiresRegisteredSession(t *testing.T) {
	h := newStrictWorkspaceHost(t, nil)
	root := t.TempDir()
	decoy := t.TempDir()
	h.SetDefaultRoot(decoy)
	h.SetSessionRoot("s", root)
	writeFile(t, filepath.Join(root, "inside.txt"), "inside")

	got := value(t, call(t, h, "session.cwd", map[string]any{
		"sessionId": "s", "cwd": decoy,
	}))
	if got["cwd"] != root {
		t.Fatalf("registered cwd = %v, want %q", got["cwd"], root)
	}

	for _, tc := range []struct {
		method string
		body   map[string]any
	}{
		{"session.cwd", map[string]any{"sessionId": "unknown"}},
		{"session.cwd", map[string]any{"sessionId": "unknown", "cwd": decoy}},
		{"session.phase", map[string]any{"sessionId": "unknown"}},
		{"fs.tree", map[string]any{"sessionId": "unknown"}},
		{"git.status", map[string]any{"sessionId": "unknown"}},
		{"changes.ops", map[string]any{"sessionId": "unknown"}},
		{"subagents.live", map[string]any{"rootSessionId": "unknown"}},
	} {
		r := call(t, h, tc.method, tc.body)
		if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
			t.Errorf("%s unregistered = %d %s", tc.method, r.status, r.raw)
		}
	}

	// 非会话级设置仍可按全局面读取。
	value(t, call(t, h, "settings.get", map[string]any{}))

	h.RemoveSession("s")
	r := call(t, h, "session.cwd", map[string]any{"sessionId": "s"})
	if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Fatalf("removed session = %d %s", r.status, r.raw)
	}
}

func TestStrictWorkspaceRejectsTraversalAndSymlinkEscape(t *testing.T) {
	h := newStrictWorkspaceHost(t, nil)
	root := t.TempDir()
	h.SetSessionRoot("s", root)
	writeFile(t, filepath.Join(root, "inside.txt"), "inside")
	outsideDir := t.TempDir()
	outsideFile := filepath.Join(outsideDir, "outside.txt")
	writeFile(t, outsideFile, "secret")

	for _, target := range []string{"../outside.txt", outsideFile} {
		r := call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": target})
		if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
			t.Errorf("target %q = %d %s", target, r.status, r.raw)
		}
	}

	link := filepath.Join(root, "escape")
	if err := os.Symlink(outsideDir, link); err != nil {
		t.Logf("skip symlink assertion: %v", err)
		return
	}
	r := call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "escape/outside.txt"})
	if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Errorf("symlink escape = %d %s", r.status, r.raw)
	}
}

func TestStrictWorkspaceFencesExternalReveal(t *testing.T) {
	var opened []string
	h := newStrictWorkspaceHost(t, func(action, target string) error {
		opened = append(opened, action+":"+target)
		return nil
	})
	root := t.TempDir()
	h.SetSessionRoot("s", root)
	inside := filepath.Join(root, "inside.txt")
	writeFile(t, inside, "inside")
	outside := filepath.Join(t.TempDir(), "outside.txt")
	writeFile(t, outside, "outside")

	value(t, call(t, h, "open.external", map[string]any{"action": "reveal", "path": inside}))
	r := call(t, h, "open.external", map[string]any{"action": "reveal", "path": outside})
	if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Fatalf("outside reveal = %d %s", r.status, r.raw)
	}
	if len(opened) != 1 || opened[0] != "reveal:"+inside {
		t.Fatalf("opened = %v", opened)
	}
}

// TestStrictWorkspaceRejectsJunctionEscape 目录联接逃逸：mklink /J 不需要管理员
// 权限（与 symlink 不同），而当前 Windows 运行时的 filepath.EvalSymlinks 不解析
// 联接——旧自写 realpath 由此放行，wspath.RealPath
// （GetFinalPathNameByHandle）解析（2026-12 审计 GA9-03）。
func TestStrictWorkspaceRejectsJunctionEscape(t *testing.T) {
	h := newStrictWorkspaceHost(t, nil)
	root := t.TempDir()
	h.SetSessionRoot("s", root)
	outsideDir := t.TempDir()
	writeFile(t, filepath.Join(outsideDir, "outside.txt"), "secret")

	link := filepath.Join(root, "junction")
	if out, err := exec.Command("cmd", "/c", "mklink", "/J", link, outsideDir).CombinedOutput(); err != nil {
		t.Skipf("skip junction assertion: %v (%s)", err, out)
	}
	r := call(t, h, "fs.read", map[string]any{"sessionId": "s", "path": "junction/outside.txt"})
	if r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Fatalf("junction escape = %d %s", r.status, r.raw)
	}
}
