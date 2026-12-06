package cache

import (
	"strings"
	"sync"

	"github.com/gaea/gaea/internal/gaea/strutil"
)

// RuntimeLayer is the L2 cache domain — session-stable context injected as a
// second system message between the L1 prefix and conversation history.
// ProjectState and the prompt hint are frozen by the first-turn Lock, so the
// L2 message never changes within a session (prefix-cache stable).
type RuntimeLayer struct {
	mu         sync.Mutex
	project    ProjectState
	promptHint string
	locked     bool
	compactL2  bool // V5.30: 启用 L2 紧凑格式（结构化 KV，非 Markdown）
}

// ProjectState holds workspace properties that never change during a session.
type ProjectState struct {
	// V4.0: project domain for task routing. Empty/"code" = code project (default).
	// "data" = data analysis, "writing" = document writing, "general" = mixed.
	Domain       string
	Language     string
	Module       string
	EntryPoints  []string
	TopDirs      []string
	TotalFiles   int
	Dependencies []string
	// RootPath is the workspace root directory name (not full path — just the
	// basename, e.g. "gaea"). Injected into L2 so the agent knows which
	// project it's working in after a workspace switch. V10.18+.
	RootPath string
	// V3.3: reserved for future multimodal content (images, diagrams, file previews).
	// Inserted at the end of L2 so it doesn't disturb the cache-stable prefix.
	Extra []string `json:"extra,omitempty"`
}

// NewRuntimeLayer creates an empty, unlocked RuntimeLayer.
func NewRuntimeLayer() *RuntimeLayer {
	return &RuntimeLayer{}
}

// SetProject stores the workspace profile. Must be called before Lock().
func (rc *RuntimeLayer) SetProject(p ProjectState) {
	rc.mu.Lock()
	defer rc.mu.Unlock()
	if rc.locked {
		return
	}
	rc.project = p
}

// SetPromptHint 设置 PromptHint，在 Lock() 之前注入到 L2 中。
// Lock 后调用被忽略，确保 L2 缓存稳定。
func (rc *RuntimeLayer) SetPromptHint(hint string) {
	rc.mu.Lock()
	defer rc.mu.Unlock()
	if rc.locked {
		return
	}
	rc.promptHint = hint
}

// SetCompactL2 切换 L2 紧凑格式。必须在 Lock() 之前调用，
// 紧凑格式使用 @p/@h 前缀的 KV 行替代 Markdown 列表，
// L2 token 减少约 60%（~100 tok → ~40 tok）。
func (rc *RuntimeLayer) SetCompactL2(v bool) {
	rc.mu.Lock()
	defer rc.mu.Unlock()
	if rc.locked {
		return
	}
	rc.compactL2 = v
}

// Lock freezes the project state, prompt hint and L2 format. Idempotent.
func (rc *RuntimeLayer) Lock() {
	rc.mu.Lock()
	defer rc.mu.Unlock()
	rc.locked = true
}

// IsLocked reports whether Lock() has been called.
func (rc *RuntimeLayer) IsLocked() bool {
	rc.mu.Lock()
	defer rc.mu.Unlock()
	return rc.locked
}

// SystemPrompt returns the L2 content as a single string for injection as a
// second system message. Returns "" when no content (first turn, no overhead).
//
// V5.30: 当 compactL2 为 true 时，使用紧凑格式替代 Markdown 格式。
// 紧凑格式使用 @p/@h 前缀的行级 KV 结构，L2 token 减少约 60%。
// 格式在 Lock() 时确定，之后不会变化——不破坏前缀缓存稳定性。
func (rc *RuntimeLayer) SystemPrompt() string {
	rc.mu.Lock()
	defer rc.mu.Unlock()

	if rc.compactL2 {
		return rc.compactSystemPrompt()
	}
	return rc.verboseSystemPrompt()
}

// verboseSystemPrompt 是旧的 Markdown 格式 L2 系统提示（V5.29- 默认）。
func (rc *RuntimeLayer) verboseSystemPrompt() string {
	var parts []string

	// Project state (locked, always included after first turn)
	if rc.project.Language != "" || rc.project.RootPath != "" {
		var sb strings.Builder
		sb.WriteString("## Project\n")
		if rc.project.RootPath != "" {
			sb.WriteString("- Root: " + rc.project.RootPath + "\n")
		}
		if rc.project.Module != "" {
			sb.WriteString("- Module: " + rc.project.Module + "\n")
		}
		if rc.project.Language != "" {
			sb.WriteString("- Language: " + rc.project.Language + "\n")
		}
		if len(rc.project.EntryPoints) > 0 {
			sb.WriteString("- Entry points: " + strings.Join(rc.project.EntryPoints, ", ") + "\n")
		}
		if len(rc.project.TopDirs) > 0 {
			sb.WriteString("- Top dirs: " + strings.Join(rc.project.TopDirs, ", ") + "\n")
		}
		parts = append(parts, sb.String())
	}

	// Guideline hint (V5.30: PromptHint 注入 L2，首轮锁定后不变)
	if rc.promptHint != "" {
		parts = append(parts, "## Guidelines\n"+rc.promptHint)
	}

	return strings.Join(parts, "\n\n")
}

// compactSystemPrompt 是紧凑格式 L2 系统提示（V5.30+）。
// 使用 @p/@h 前缀的 KV 行替代 Markdown 列表，token 减少约 60%。
// 完全确定性——相同输入→相同输出，不破坏前缀缓存稳定性。
func (rc *RuntimeLayer) compactSystemPrompt() string {
	var lines []string

	// Project line: @p root=name m=module l=lang ep=entry dir=dirs files=N
	if rc.project.Language != "" || rc.project.RootPath != "" {
		var sb strings.Builder
		sb.WriteString("@p")
		if rc.project.RootPath != "" {
			sb.WriteString(" root=" + rc.project.RootPath)
		}
		if rc.project.Module != "" {
			sb.WriteString(" m=" + rc.project.Module)
		}
		if rc.project.Language != "" {
			sb.WriteString(" l=" + rc.project.Language)
		}
		if len(rc.project.EntryPoints) > 0 {
			sb.WriteString(" ep=" + strings.Join(rc.project.EntryPoints, ","))
		}
		if len(rc.project.TopDirs) > 0 {
			sb.WriteString(" dir=" + strings.Join(rc.project.TopDirs, ","))
		}
		if rc.project.TotalFiles > 0 {
			sb.WriteString(" files=" + strutil.Itoa(rc.project.TotalFiles))
		}
		lines = append(lines, sb.String())
	}

	// Guideline hint: @h hintText
	if rc.promptHint != "" {
		lines = append(lines, "@h "+rc.promptHint)
	}

	if len(lines) == 0 {
		return ""
	}
	return strings.Join(lines, "\n")
}
