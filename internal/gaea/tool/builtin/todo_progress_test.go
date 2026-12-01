package builtin

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/gaea/tool"
)

// TestSaveProgressMarkdownWritesAgentTodosOnly v4.27.4 / 2026-12-01 回归：todo_write 的
// 计划持久化写 .gaea/agent-todos.md，**绝不碰宿主仓库项目记忆同名的 todos.md /
// progress.md**。progress.md 与 todos.md 都是宿主仓库（用 gaea 开发 gaea）的项目记忆
// 文件，同名覆盖曾把 wubigrok 仓库的任务进度冲掉多次。
func TestSaveProgressMarkdownWritesAgentTodosOnly(t *testing.T) {
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	work := filepath.Join(root, "nested", "deep")
	if err := os.MkdirAll(work, 0o755); err != nil {
		t.Fatal(err)
	}
	oldWd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = os.Chdir(oldWd) }()
	if err := os.Chdir(work); err != nil {
		t.Fatal(err)
	}

	saveProgressMarkdown([]todoItem{
		{Content: "编制方案", Status: "completed"},
		{Content: "生成 Word", Status: "in_progress", ActiveForm: "正在生成 Word"},
	})

	data, err := os.ReadFile(filepath.Join(root, ".gaea", "agent-todos.md"))
	if err != nil {
		t.Fatalf("agent-todos.md 应被写入: %v", err)
	}
	if !strings.Contains(string(data), "编制方案") || !strings.Contains(string(data), "任务进度") {
		t.Fatalf("agent-todos.md 内容错误: %s", data)
	}
	for _, name := range []string{"progress.md", "todos.md"} {
		if _, err := os.Stat(filepath.Join(root, ".gaea", name)); !os.IsNotExist(err) {
			t.Fatalf(".gaea/%s 不得被 todo_write 创建/触碰 (stat err = %v)", name, err)
		}
	}
}

// TestSaveProgressMarkdownUsesInjectedWorkspace 2026-12-01 回归：宿主注入了工作区解析器
// 时，todo 持久化落**会话工作区**，不看进程 cwd——壳从开发仓目录被拉起时，进程 cwd 的
// 祖先里有开发仓的 .gaea/（项目记忆），025B 入库会话就把它整份覆盖了。
func TestSaveProgressMarkdownUsesInjectedWorkspace(t *testing.T) {
	// 进程 cwd 这边：一个带 .gaea/todos.md 的「开发仓」，里面是项目记忆。
	repo := t.TempDir()
	memory := filepath.Join(repo, ".gaea", "todos.md")
	if err := os.MkdirAll(filepath.Join(repo, ".gaea"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(memory, []byte("# 任务进度\n| ⏳ | 开发仓的长期待办 |\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	// 会话工作区：另一个目录，.gaea 还不存在。
	ws := t.TempDir()
	tool.SetWorkspaceResolver(func() string { return ws })
	t.Cleanup(func() { tool.SetWorkspaceResolver(nil) })

	oldWd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = os.Chdir(oldWd) }()
	if err := os.Chdir(repo); err != nil {
		t.Fatal(err)
	}

	saveProgressMarkdown([]todoItem{{Content: "正式入库", Status: "completed"}})
	got, err := os.ReadFile(filepath.Join(ws, ".gaea", "agent-todos.md"))
	if err != nil || !strings.Contains(string(got), "正式入库") {
		t.Fatalf("应写到会话工作区 .gaea/agent-todos.md: %q %v", string(got), err)
	}
	if mem, _ := os.ReadFile(memory); !strings.Contains(string(mem), "开发仓的长期待办") || strings.Contains(string(mem), "正式入库") {
		t.Fatalf("进程 cwd 祖先里开发仓的项目记忆不得被碰: %q", string(mem))
	}
	paths := (todoWrite{}).CachePaths(nil)
	if len(paths) != 1 || filepath.Clean(paths[0]) != filepath.Clean(filepath.Join(ws, ".gaea", "agent-todos.md")) {
		t.Fatalf("缓存失效路径应指向会话工作区那份: %v", paths)
	}
}
