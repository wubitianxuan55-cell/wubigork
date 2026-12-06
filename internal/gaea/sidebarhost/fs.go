package sidebarhost

import (
	"context"
	"github.com/gaea/gaea/internal/gaea/wspath"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// session.* 与 fs.* 方法（上游 index.ts buildApi 对应条目的移植）。

// SessionRoots 是会话 → 工作目录的登记表。桌面宿主开启 RequireRegisteredRoot
// 后，没登记的会话一律拒绝；宽松模式保留默认根 / 客户端提示，供 CLI 与旧测试。
type SessionRoots struct {
	mu          sync.Mutex
	defaultRoot string
	defaultFunc func() string
	roots       map[string]string
}

func newSessionRoots() *SessionRoots {
	return &SessionRoots{roots: map[string]string{}}
}

// Set 登记一个会话的工作目录（词法归一为绝对路径）。
func (s *SessionRoots) Set(sessionID, cwd string) {
	if cleaned, err := requireAbsolute(cwd); err == nil {
		cwd = cleaned
	}
	s.mu.Lock()
	s.roots[sessionID] = cwd
	s.mu.Unlock()
}

func (s *SessionRoots) Delete(sessionID string) {
	s.mu.Lock()
	delete(s.roots, sessionID)
	s.mu.Unlock()
}

// SetDefault 设所有未登记会话的默认根。
func (s *SessionRoots) SetDefault(cwd string) {
	s.mu.Lock()
	s.defaultRoot = cwd
	s.mu.Unlock()
}

// SetDefaultFunc 设默认根的解析函数：每次解析现取，跟随宿主的工作区切换。
func (s *SessionRoots) SetDefaultFunc(fn func() string) {
	s.mu.Lock()
	s.defaultFunc = fn
	s.mu.Unlock()
}

func (s *SessionRoots) lookup(sessionID string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.roots[sessionID]
}

func (s *SessionRoots) fallback() string {
	s.mu.Lock()
	fn, root := s.defaultFunc, s.defaultRoot
	s.mu.Unlock()
	if fn != nil {
		return fn()
	}
	return root
}

func (s *SessionRoots) snapshot() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	roots := make([]string, 0, len(s.roots))
	for _, root := range s.roots {
		if root != "" {
			roots = append(roots, root)
		}
	}
	return roots
}

// cwdOf 解析一条文件/Git 请求的会话 cwd：已登记的会话根 > 默认根 > 客户端提示
// > 进程 cwd（上游 sessionCwdOf 的顺序）。
func (h *Host) cwdOf(p payload) (string, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return "", err
	}
	return h.sessionCwd(sessionID, p.text("cwd"))
}

func (h *Host) sessionCwd(sessionID, hint string) (string, error) {
	if root := h.roots.lookup(sessionID); root != "" {
		return requireAbsolute(root)
	}
	if h.opts.RequireRegisteredRoot {
		return "", newError("forbidden", "session is not registered with this sidebar host", http.StatusForbidden)
	}
	if fallback := h.roots.fallback(); fallback != "" {
		return requireAbsolute(fallback)
	}
	if hint != "" {
		absolute, err := requireAbsolute(hint)
		if err != nil {
			return "", badRequest("invalid working directory %q", hint)
		}
		return absolute, nil
	}
	cwd, err := os.Getwd()
	if err != nil {
		return "", newError("internal", err.Error(), http.StatusInternalServerError)
	}
	return cwd, nil
}

func (h *Host) requireRegisteredSession(sessionID string) error {
	if !h.opts.RequireRegisteredRoot {
		return nil
	}
	if strings.TrimSpace(sessionID) == "" || h.roots.lookup(sessionID) == "" {
		return newError("forbidden", "session is not registered with this sidebar host", http.StatusForbidden)
	}
	return nil
}

func (h *Host) withinRegisteredRoots(path string) bool {
	if !h.opts.RequireRegisteredRoot {
		return true
	}
	absolute, err := requireAbsolute(path)
	if err != nil {
		return false
	}
	targetReal, realErr := wspath.RealPath(absolute)
	for _, root := range h.roots.snapshot() {
		if wspath.Within(root, absolute) {
			return true
		}
		if realErr != nil {
			continue
		}
		rootReal, err := wspath.RealPath(root)
		if err == nil && wspath.Within(rootReal, targetReal) {
			return true
		}
	}
	return false
}

func (h *Host) sessionPhase(_ context.Context, p payload) (any, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	if err := h.requireRegisteredSession(sessionID); err != nil {
		return nil, err
	}
	// gaea 的会话头由自己的壳渲染；这里恒报非空白会话。
	return map[string]any{"blank": false}, nil
}

func (h *Host) sessionCwdMethod(_ context.Context, p payload) (any, error) {
	sessionID, err := requireString(p, "sessionId")
	if err != nil {
		return nil, err
	}
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"sessionId": sessionID,
		"cwd":       cwd,
		"root":      rootLabel(cwd),
		"parent":    parentOf(cwd),
	}, nil
}

func (h *Host) fsTree(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	target := cwd
	if _, present := p["path"]; present {
		path, err := requireString(p, "path")
		if err != nil {
			return nil, err
		}
		if target, err = resolveTarget(cwd, path); err != nil {
			return nil, err
		}
	}
	// 客户端的 explorerExclude 偏好随请求走（在这里编译，列表与折叠探测共用一份）。
	exclude := compileExcludePatterns(p["exclude"], cwd)
	return h.listDirectory(target, listLimit, exclude, newProbeGate())
}

func (h *Host) fsTrees(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	var paths []string
	if raw, ok := p["paths"].([]any); ok {
		for _, item := range raw {
			if text, ok := item.(string); ok && text != "" {
				paths = append(paths, text)
			}
		}
	}
	if len(paths) == 0 {
		return nil, badRequest("paths must be a non-empty array")
	}
	if len(paths) > fsTreesMaxPaths {
		return nil, badRequest("too many paths (max %d)", fsTreesMaxPaths)
	}
	exclude := compileExcludePatterns(p["exclude"], cwd)
	// 整批一个探测预算：每层保有自己的上限，但最多 64 层不叠乘。
	gate := newProbeGate()
	levels := make([]FsListing, 0, len(paths))
	for _, raw := range paths {
		homeRelative := raw == "~" || strings.HasPrefix(raw, "~/") || strings.HasPrefix(raw, `~\`)
		requested := raw
		if !filepath.IsAbs(raw) && !homeRelative {
			requested = cwd + string(filepath.Separator) + raw
		}
		level, err := h.listLevel(cwd, requested, exclude, gate)
		if err != nil {
			// 单层失败：整批仍是成功（一个读不了的目录不能把整棵树弄空白）。
			level = FsListing{Path: requested, Entries: []FsEntry{}, Error: messageOf(err)}
		}
		levels = append(levels, level)
	}
	return map[string]any{"levels": levels}, nil
}

func (h *Host) listLevel(cwd, requested string, exclude *excludeMatcher, gate probeGate) (FsListing, error) {
	target, err := resolveTarget(cwd, requested)
	if err != nil {
		return FsListing{}, err
	}
	return h.listDirectory(target, listLimit, exclude, gate)
}

func (h *Host) fsSearch(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	query, err := requireString(p, "query")
	if err != nil {
		return nil, err
	}
	return searchFiles(cwd, query, compileExcludePatterns(p["exclude"], cwd)), nil
}

// readBase 是 fs.read / fs.readPage 的路径基：默认是会话 cwd，选了仓库就是仓库根。
// 文件链接是会话相对的；Git 调用方必须给绝对路径或显式选仓库。
func (h *Host) readBase(cwd string, p payload) (string, error) {
	selected, err := selectedRepoOf(p)
	if err != nil || selected == "" {
		return cwd, err
	}
	return h.repoRoot(cwd, selected)
}

func (h *Host) fsRead(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	base, err := h.readBase(cwd, p)
	if err != nil {
		return nil, err
	}
	target, err := resolveTarget(base, path)
	if err != nil {
		return nil, err
	}
	return readTextFile(target)
}

func (h *Host) fsReadPage(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	base, err := h.readBase(cwd, p)
	if err != nil {
		return nil, err
	}
	target, err := resolveTarget(base, path)
	if err != nil {
		return nil, err
	}
	offset := 0.0
	if value, ok := p.number("offset"); ok && value >= 0 {
		offset = math.Floor(value)
	}
	return h.readPageFile(target, int64(offset))
}

func renameArg(p payload) (path, name string, err error) {
	if path, err = requireString(p, "path"); err != nil {
		return "", "", err
	}
	if name, err = requireString(p, "name"); err != nil {
		return "", "", err
	}
	return path, name, nil
}

func (h *Host) fsRename(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, name, err := renameArg(p)
	if err != nil {
		return nil, err
	}
	return h.renameWorkspaceEntry(cwd, path, name)
}

func (h *Host) fsMkdir(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, name, err := renameArg(p)
	if err != nil {
		return nil, err
	}
	return h.mkdirWorkspaceEntry(cwd, path, name)
}

func (h *Host) fsCreateFile(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, name, err := renameArg(p)
	if err != nil {
		return nil, err
	}
	return h.createWorkspaceFile(cwd, path, name)
}

func (h *Host) fsRemove(_ context.Context, p payload) (any, error) {
	cwd, err := h.cwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	return h.removeWorkspaceEntry(cwd, path)
}
