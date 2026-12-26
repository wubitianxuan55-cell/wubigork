package wspath

// resolve_new_file_test.go — 2026-12-26 审计 B5/B9 回归：
//   B5 ResolveNewFile（officetools writeNew 口径的共享帮手，diagram_gen /
//   chart_gen / proposal_export 三写点换用）：绝对直通 / 相对带锚按锚 / 相对
//   无锚拒绝并指路 / workspace 非绝对拒绝 / keys 里的绝对路径推出锚；
//   B9 InferWorkspace 主目录排除在 Windows 大小写异形下不失效。

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func jsonStr(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}

func TestResolveNewFile(t *testing.T) {
	base := t.TempDir()
	ws := filepath.Join(base, "ws")
	boot := filepath.Join(base, "host-root")
	proj := filepath.Join(base, "proj") // keys 推锚用的工作区（.gaea + AGENTS.md 特征）
	for _, d := range []string{ws, boot, filepath.Join(proj, ".gaea", "work")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(proj, "AGENTS.md"), []byte("# proj"), 0o644); err != nil {
		t.Fatal(err)
	}
	args := func(s string) json.RawMessage { return json.RawMessage(s) }

	// 相对 + 无锚 → 拒，指路带 workspace= 与启动根名（不再静默落启动根）。
	_, err := ResolveNewFile(boot, args(`{}`), "方案/交付/x.png", "output")
	if !errors.Is(err, ErrNoWorkspace) || !strings.Contains(err.Error(), "workspace=") || !strings.Contains(err.Error(), "host-root") {
		t.Fatalf("相对无锚应拒并指路: %v", err)
	}

	// 相对 + workspace → 锚下解析。
	abs, err := ResolveNewFile(boot, args(`{"workspace":`+jsonStr(ws)+`}`), "方案/交付/x.png", "output")
	if err != nil || abs != filepath.Join(ws, "方案", "交付", "x.png") {
		t.Fatalf("workspace 锚下解析: abs=%q err=%v", abs, err)
	}

	// 绝对 → 直通（Clean 归一）。
	want := filepath.Join(base, "elsewhere", "y.png")
	abs, err = ResolveNewFile(boot, args(`{}`), filepath.ToSlash(want), "output")
	if err != nil || abs != want {
		t.Fatalf("绝对路径直通: abs=%q err=%v", abs, err)
	}

	// workspace 给了但不是绝对路径 → 拒。
	_, err = ResolveNewFile(boot, args(`{"workspace":"rel/ws"}`), "x.png", "output")
	if !errors.Is(err, ErrNoWorkspace) || !strings.Contains(err.Error(), "绝对路径") {
		t.Fatalf("相对 workspace 应拒: %v", err)
	}

	// keys 里的绝对路径推出工作区锚（写点调用方依 schema 传 keys）。
	anchorSrc := filepath.Join(proj, ".gaea", "work", "in.json")
	abs, err = ResolveNewFile(boot, args(`{"data":`+jsonStr(anchorSrc)+`}`), "图/x.png", "output", "data")
	if err != nil || abs != filepath.Join(proj, "图", "x.png") {
		t.Fatalf("keys 绝对路径应推出锚: abs=%q err=%v", abs, err)
	}

	// 空 raw → 缺参错误。
	if _, err := ResolveNewFile(boot, args(`{}`), "  ", "output"); err == nil || !strings.Contains(err.Error(), "缺少 output") {
		t.Fatalf("空 raw 应报缺少: %v", err)
	}
}

func TestInferWorkspaceHomeExclusionCaseInsensitive(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("大小写不敏感排除是 Windows 文件系统语义")
	}
	base := t.TempDir()
	home := filepath.Join(base, "UserHome")
	// 主目录满足工作区特征（现实组合：用户级 ~/.gaea 技能目录 + 自建 AGENTS.md）。
	if err := os.MkdirAll(filepath.Join(home, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, "AGENTS.md"), []byte("# home"), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)

	// 大小写异形的同一主目录：排除必须仍生效（B9 修前 `dir != home` 成立，
	// 主目录被认成工作区锚，相对写落主目录）。
	cased := strings.ToUpper(home)
	if cased == home {
		t.Skip("临时目录路径无大小写可变体（全大写盘符环境）")
	}
	if ws := InferWorkspace(filepath.Join(cased, "sub", "x.png")); ws != "" {
		t.Fatalf("大小写异形的主目录应被排除，却被认成工作区: %q", ws)
	}
	// 同盘的非主目录工作区照常认出（排除不误伤）。
	proj := filepath.Join(base, "proj")
	if err := os.MkdirAll(filepath.Join(proj, ".gaea", "work"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(proj, "AGENTS.md"), []byte("# proj"), 0o644); err != nil {
		t.Fatal(err)
	}
	if ws := InferWorkspace(filepath.Join(proj, "sub", "x.png")); ws != proj {
		t.Fatalf("真工作区应照常推出: %q", ws)
	}
}
