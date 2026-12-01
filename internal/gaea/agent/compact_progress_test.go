package agent

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/gaea/gaea/internal/gaea/tool"
)

// TestReadProgressFilePrefersTodosAndFallsBack v4.27.4 / 2026-12-01：todo 持久化两次
// 改名（progress.md → todos.md → agent-todos.md）后，读取端优先新名、回退旧名
// （存量工作区兼容）。
func TestReadProgressFilePrefersTodosAndFallsBack(t *testing.T) {
	root := t.TempDir()
	gaeaDir := filepath.Join(root, ".gaea")
	if err := os.MkdirAll(gaeaDir, 0o755); err != nil {
		t.Fatal(err)
	}
	work := filepath.Join(root, "sub")
	if err := os.MkdirAll(work, 0o755); err != nil {
		t.Fatal(err)
	}
	oldWd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	defer os.Chdir(oldWd)
	if err := os.Chdir(work); err != nil {
		t.Fatal(err)
	}

	// 三份并存：优先 agent-todos.md（2026-12-01），其次 todos.md（v4.27.4），最后 progress.md
	if err := os.WriteFile(filepath.Join(gaeaDir, "todos.md"), []byte("新"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(gaeaDir, "progress.md"), []byte("旧"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(gaeaDir, "agent-todos.md"), []byte("最新"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := readProgressFile(); got != "最新" {
		t.Fatalf("并存时应优先 agent-todos.md, got %q", got)
	}
	if err := os.Remove(filepath.Join(gaeaDir, "agent-todos.md")); err != nil {
		t.Fatal(err)
	}
	if got := readProgressFile(); got != "新" {
		t.Fatalf("并存时应优先 todos.md, got %q", got)
	}

	// 只有旧名：回退兼容（存量工作区）
	if err := os.Remove(filepath.Join(gaeaDir, "todos.md")); err != nil {
		t.Fatal(err)
	}
	if got := readProgressFile(); got != "旧" {
		t.Fatalf("仅旧名时应回退 progress.md, got %q", got)
	}

	// 注：不测「均缺失→空串」——readProgressFile 会向上遍历祖先目录，真实
	// 机器上（用户主目录/仓库根）常存在其他 .gaea/progress.md，属于设计内行为。
}

// TestReadProgressFileUsesInjectedWorkspace 2026-12-01 回归：宿主注入了工作区解析器时，
// 进度回读只看会话工作区，不再去进程 cwd 的祖先里找——那里可能是宿主开发仓的项目记忆。
func TestReadProgressFileUsesInjectedWorkspace(t *testing.T) {
	// 进程 cwd 这边：「开发仓」的 .gaea/todos.md 是项目记忆。
	repo := t.TempDir()
	if err := os.MkdirAll(filepath.Join(repo, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(repo, ".gaea", "todos.md"), []byte("开发仓的项目记忆"), 0o644); err != nil {
		t.Fatal(err)
	}
	oldWd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = os.Chdir(oldWd) }()
	if err := os.Chdir(repo); err != nil {
		t.Fatal(err)
	}

	ws := t.TempDir()
	tool.SetWorkspaceResolver(func() string { return ws })
	t.Cleanup(func() { tool.SetWorkspaceResolver(nil) })

	// 工作区里没有进度文件：返回空，不去读开发仓的项目记忆。
	if got := readProgressFile(); got != "" {
		t.Fatalf("工作区没有进度文件应为空，实得 %q", got)
	}
	if err := os.MkdirAll(filepath.Join(ws, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(ws, ".gaea", "agent-todos.md"), []byte("工作区的进度"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := readProgressFile(); got != "工作区的进度" {
		t.Fatalf("应读会话工作区那份, got %q", got)
	}
}
