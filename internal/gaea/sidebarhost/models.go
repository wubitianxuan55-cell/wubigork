package sidebarhost

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

// GitModelRoute 是提交说明生成使用的一条 provider/model 路线。
type GitModelRoute struct {
	Provider string `json:"provider"`
	Model    string `json:"model"`
}

type GitModelInfo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type GitModelProvider struct {
	Provider string         `json:"provider"`
	Name     string         `json:"name"`
	Models   []GitModelInfo `json:"models"`
}

type GitModelCatalog struct {
	LLM       bool               `json:"llm"`
	Providers []GitModelProvider `json:"providers"`
	Recent    []GitModelRoute    `json:"recent"`
	Default   *GitModelRoute     `json:"default,omitempty"`
}

// ModelService 把 gaea 的模型目录接到插件的 Git 卡片。GenerateCommitMessage
// 必须只做一次短文本生成，不创建会话、不写会话日志，也不把凭据交给前端。
type ModelService interface {
	Catalog(ctx context.Context) GitModelCatalog
	Current(sessionID string) (GitModelRoute, bool)
	GenerateCommitMessage(ctx context.Context, route GitModelRoute, system, user string) (string, error)
}

const (
	suggestDiffLimit = 12_000
	suggestTimeout   = 30 * time.Second
	commitModelKey   = "commitModel"
)

func parseCommitModelRoute(value any) *GitModelRoute {
	raw, ok := value.(string)
	if !ok {
		return nil
	}
	raw = strings.TrimSpace(raw)
	slash := strings.IndexByte(raw, '/')
	if slash <= 0 || slash == len(raw)-1 {
		return nil
	}
	provider := strings.TrimSpace(raw[:slash])
	model := strings.TrimSpace(raw[slash+1:])
	if provider == "" || model == "" {
		return nil
	}
	return &GitModelRoute{Provider: provider, Model: model}
}

func (h *Host) pinnedCommitRoute() *GitModelRoute {
	if h.settings == nil {
		return nil
	}
	value, _ := h.settings.get()
	pluginSettings, _ := value["pluginSettings"].(map[string]any)
	gitSettings, _ := pluginSettings["git"].(map[string]any)
	return parseCommitModelRoute(gitSettings[commitModelKey])
}

func (h *Host) resolvedCommitRoute(sessionID string) (*GitModelRoute, bool) {
	if pinned := h.pinnedCommitRoute(); pinned != nil {
		return pinned, true
	}
	if h.opts.Models != nil {
		if route, ok := h.opts.Models.Current(sessionID); ok {
			return &route, false
		}
	}
	return nil, false
}

func (h *Host) gitModels(ctx context.Context, p payload) (any, error) {
	catalog := GitModelCatalog{
		Providers: []GitModelProvider{},
		Recent:    []GitModelRoute{},
	}
	if h.opts.Models == nil {
		return catalog, nil
	}
	catalog = h.opts.Models.Catalog(ctx)
	if catalog.Providers == nil {
		catalog.Providers = []GitModelProvider{}
	}
	if catalog.Recent == nil {
		catalog.Recent = []GitModelRoute{}
	}
	sessionID := p.text("sessionId")
	if route, ok := h.opts.Models.Current(sessionID); ok {
		if len(catalog.Recent) == 0 {
			catalog.Recent = []GitModelRoute{route}
		}
		if catalog.Default == nil {
			catalog.Default = &route
		}
	}
	return catalog, nil
}

func (h *Host) gitCommitModel(_ context.Context, p payload) (any, error) {
	route, pinned := h.resolvedCommitRoute(p.text("sessionId"))
	out := map[string]any{"pinned": pinned}
	if route != nil {
		out["route"] = route
	}
	return out, nil
}

func truncateCommitDiff(diff string) string {
	if utf8.RuneCountInString(diff) <= suggestDiffLimit {
		return diff
	}
	runes := []rune(diff)
	return string(runes[:suggestDiffLimit]) + "\n...(diff truncated)"
}

func commitPrompt(language string, files []string, diff string) (system, user string) {
	fileList := strings.Join(files, "\n")
	if language == "zh" {
		return "你是 git 提交信息生成助手。根据给定的文件清单与差异，生成一行 Conventional Commits 风格的中文提交信息" +
				"（类型前缀：feat/fix/refactor/chore/docs/test/perf/style，必要时可附简短正文）。只输出提交信息本身，不要解释。",
			"改动的文件：\n" + fileList + "\n\n差异：\n" + diff
	}
	return "You are a git commit message assistant. Based on the given file list and diff, write a one-line" +
			" Conventional Commits style commit message in English (type prefix: feat/fix/refactor/chore/docs/test/perf/style," +
			" with a short body when needed). Output only the commit message itself, no explanation.",
		"Changed files:\n" + fileList + "\n\nDiff:\n" + diff
}

func cleanCommitSuggestion(text string) string {
	lines := strings.Split(strings.ReplaceAll(text, "\r", ""), "\n")
	kept := make([]string, 0, len(lines))
	for _, line := range lines {
		if strings.HasPrefix(strings.TrimSpace(line), "```") {
			continue
		}
		kept = append(kept, strings.TrimRight(line, " \t"))
	}
	return strings.TrimSpace(strings.Join(kept, "\n"))
}

func (h *Host) gitSuggestMessage(ctx context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	status, err := h.status(cwd, selected)
	if err != nil {
		return nil, err
	}
	if !status.IsRepo {
		return nil, newError("git-suggest-error", "not a git repository", http.StatusBadRequest)
	}
	staged := make([]statusEntry, 0)
	unstaged := make([]statusEntry, 0)
	untracked := make([]statusEntry, 0)
	for _, entry := range status.Entries {
		if entry.XY == "??" {
			untracked = append(untracked, entry)
			continue
		}
		if len(entry.XY) > 0 && entry.XY[0] != ' ' && entry.XY[0] != '?' {
			staged = append(staged, entry)
		}
		if len(entry.XY) > 1 && entry.XY[1] != ' ' && entry.XY[1] != '?' {
			unstaged = append(unstaged, entry)
		}
	}
	if len(staged) == 0 && len(unstaged) == 0 && len(untracked) == 0 {
		return nil, newError("git-suggest-empty", "no pending changes", http.StatusBadRequest)
	}
	focus := staged
	cached := true
	if len(focus) == 0 {
		focus = unstaged
		cached = false
	}
	if len(focus) == 0 {
		focus = untracked
	}
	diff := ""
	if len(focus) > 0 && (cached || len(unstaged) > 0) {
		args := []string{"diff", "--no-ext-diff", "--no-color", "-U3"}
		if cached {
			args = append(args, "--cached")
		}
		diff, err = h.git(status.Root, GitRead, args...)
		if err != nil {
			return nil, err
		}
	}
	files := make([]string, 0, len(focus))
	for _, entry := range focus {
		files = append(files, entry.Path)
	}
	route, _ := h.resolvedCommitRoute(p.text("sessionId"))
	if route == nil {
		return nil, newError("git-suggest-error", "cannot resolve a model route for this conversation", http.StatusServiceUnavailable)
	}
	if h.opts.Models == nil {
		return nil, newError("git-suggest-error", "the model service is unavailable", http.StatusServiceUnavailable)
	}
	system, user := commitPrompt(p.text("language"), files, truncateCommitDiff(diff))
	runCtx, cancel := context.WithTimeout(ctx, suggestTimeout)
	defer cancel()
	message, err := h.opts.Models.GenerateCommitMessage(runCtx, *route, system, user)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			return nil, newError("git-suggest-error", "commit-message generation timed out", http.StatusGatewayTimeout)
		}
		return nil, newError("git-suggest-error", err.Error(), http.StatusBadGateway)
	}
	message = cleanCommitSuggestion(message)
	if message == "" {
		return nil, newError("git-suggest-error", "the model returned an empty commit message", http.StatusBadGateway)
	}
	return map[string]any{
		"message":  message,
		"provider": route.Provider,
		"model":    route.Model,
	}, nil
}
