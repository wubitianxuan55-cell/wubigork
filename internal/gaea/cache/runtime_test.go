package cache

import (
	"strings"
	"testing"
)

func TestRuntimeLayerEmptyByDefault(t *testing.T) {
	rc := NewRuntimeLayer()
	if rc.SystemPrompt() != "" {
		t.Errorf("empty RuntimeLayer SystemPrompt = %q, want empty", rc.SystemPrompt())
	}
	if rc.IsLocked() {
		t.Error("new RuntimeLayer should not be locked")
	}
}

func TestRuntimeLayerLockPreventsMutation(t *testing.T) {
	// 项目块只在 Language / RootPath 非空时才渲染，所以这里必须用它们来探。
	rc := NewRuntimeLayer()
	rc.SetProject(ProjectState{Language: "go"})
	rc.SetPromptHint("hint-one")
	first := rc.SystemPrompt()
	rc.Lock()

	// Setters after Lock must be ignored.
	rc.SetProject(ProjectState{Language: "rust"})
	rc.SetPromptHint("hint-two")
	sys := rc.SystemPrompt()
	if sys != first {
		t.Errorf("locked RuntimeLayer changed after SetProject/SetPromptHint: got %q, want %q", sys, first)
	}
	if strings.Contains(sys, "rust") || strings.Contains(sys, "hint-two") {
		t.Error("locked RuntimeLayer must not contain post-lock content")
	}
}

func TestRuntimeLayerIsLockedAfterLock(t *testing.T) {
	rc := NewRuntimeLayer()
	if rc.IsLocked() {
		t.Error("should not be locked initially")
	}
	rc.Lock()
	if !rc.IsLocked() {
		t.Error("should be locked after Lock()")
	}
}

func TestRuntimeLayerSystemPromptEmptyWhenNoContent(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.Lock() // locking empty context should still produce empty prompt
	if rc.SystemPrompt() != "" {
		t.Errorf("empty locked RuntimeLayer SystemPrompt = %q, want empty", rc.SystemPrompt())
	}
}

// TestSetPromptHint 验证 SetPromptHint 在 Lock 前可设、Lock 后忽略。
// V5.30: PromptHint 注入 L2 Guidelines 段，Lock 后锁定保证缓存稳定。
func TestSetPromptHint(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.SetPromptHint("批量工具调用以节省轮次")

	sys := rc.SystemPrompt()
	if !strings.Contains(sys, "批量工具调用以节省轮次") {
		t.Errorf("SystemPrompt must contain PromptHint, got: %q", sys)
	}

	// Lock 后 SetPromptHint 应被忽略
	rc.Lock()
	first := rc.SystemPrompt()
	rc.SetPromptHint("这个提示不应出现")
	sys2 := rc.SystemPrompt()
	if sys2 != first {
		t.Errorf("locked SystemPrompt changed after SetPromptHint: %q → %q", first, sys2)
	}
}

// TestSetCompactL2 验证 SetCompactL2 切换格式，Lock 后不可改。
func TestSetCompactL2(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.SetProject(ProjectState{Language: "go", Module: "test"})

	// 默认 verbose 格式
	sysVerbose := rc.SystemPrompt()
	if !strings.Contains(sysVerbose, "## Project") {
		t.Error("default SystemPrompt should use verbose Markdown format")
	}

	// 切换紧凑格式
	rc.SetCompactL2(true)
	sysCompact := rc.SystemPrompt()
	if strings.Contains(sysCompact, "## Project") {
		t.Error("compact SystemPrompt must NOT contain Markdown headers")
	}
	if !strings.Contains(sysCompact, "@p") {
		t.Error("compact SystemPrompt must contain @p project line")
	}

	// Lock 后不可改回
	rc.Lock()
	rc.SetCompactL2(false)
	sysAfterLock := rc.SystemPrompt()
	if sysAfterLock != sysCompact {
		t.Errorf("locked compact SystemPrompt changed after SetCompactL2(false): %q → %q", sysCompact, sysAfterLock)
	}
}

// TestCompactL2Format 验证紧凑格式的正确输出结构。
func TestCompactL2Format(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.SetProject(ProjectState{
		Module:     "gaea",
		Language:   "go",
		TotalFiles: 120,
	})
	rc.SetCompactL2(true)

	sys := rc.SystemPrompt()

	// 必须包含 @p 项目行
	if !strings.Contains(sys, "@p") || !strings.Contains(sys, "m=gaea") || !strings.Contains(sys, "l=go") {
		t.Errorf("compact @p line missing fields, got: %q", sys)
	}
	if !strings.Contains(sys, "files=120") {
		t.Errorf("compact @p line missing files count, got: %q", sys)
	}
}

// TestCompactL2Idempotent 验证紧凑格式同输入同输出（缓存稳定性）。
func TestCompactL2Idempotent(t *testing.T) {
	rc1 := NewRuntimeLayer()
	rc1.SetProject(ProjectState{Module: "test", Language: "go", TotalFiles: 42})
	rc1.SetCompactL2(true)
	rc1.Lock()

	rc2 := NewRuntimeLayer()
	rc2.SetProject(ProjectState{Module: "test", Language: "go", TotalFiles: 42})
	rc2.SetCompactL2(true)
	rc2.Lock()

	if rc1.SystemPrompt() != rc2.SystemPrompt() {
		t.Errorf("compact SystemPrompt not idempotent:\n  %q\n  %q", rc1.SystemPrompt(), rc2.SystemPrompt())
	}
}

// TestCompactL2Empty 验证空 RuntimeLayer 的紧凑格式返回空字符串。
func TestCompactL2Empty(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.SetCompactL2(true)
	rc.Lock()

	if rc.SystemPrompt() != "" {
		t.Errorf("empty compact SystemPrompt should be empty, got: %q", rc.SystemPrompt())
	}
}

// TestL2PromptGolden 钉住 L2 两种格式的逐字节输出（项目态 + 提示）。L2 是前缀
// 缓存里的固定段，格式一变命中率就塌——清死件前后必须逐字节一致。
// 注意 Markdown 格式的项目块自带行尾换行，与提示段之间因此是三个换行。
func TestL2PromptGolden(t *testing.T) {
	rc := NewRuntimeLayer()
	rc.SetProject(ProjectState{
		RootPath:    "wubigrok",
		Module:      "cache",
		Language:    "go",
		EntryPoints: []string{"main.go", "boot.go"},
		TopDirs:     []string{"agent", "control"},
		TotalFiles:  120,
	})
	rc.SetPromptHint("批量工具调用以节省轮次")

	wantVerbose := "## Project\n" +
		"- Root: wubigrok\n" +
		"- Module: cache\n" +
		"- Language: go\n" +
		"- Entry points: main.go, boot.go\n" +
		"- Top dirs: agent, control\n" +
		"\n" +
		"\n" +
		"## Guidelines\n" +
		"批量工具调用以节省轮次"
	if got := rc.SystemPrompt(); got != wantVerbose {
		t.Errorf("verbose L2 = %q, want %q", got, wantVerbose)
	}

	rc.SetCompactL2(true)
	wantCompact := "@p root=wubigrok m=cache l=go ep=main.go,boot.go dir=agent,control files=120\n" +
		"@h 批量工具调用以节省轮次"
	if got := rc.SystemPrompt(); got != wantCompact {
		t.Errorf("compact L2 = %q, want %q", got, wantCompact)
	}
}
