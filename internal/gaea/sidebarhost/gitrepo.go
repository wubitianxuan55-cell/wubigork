package sidebarhost

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

// 仓库发现与检出清单（上游 git.ts 的 repoRoots / worktrees / resolveWorktree）。
// gaea 没有 WSL 与远程镜像会话，上游的 wslLaunch / wslRootSpelling 不移植。

const (
	discoveryLimit          = 200
	discoveryMaxDepth       = 4
	discoveryCacheTTL       = 60 * time.Second
	repoCacheMax            = 256
	gitStatusLimit          = 2000
	numstatPathspecMaxBytes = 8000
)

// GitKind 是注入的 GitRunner 区分的调用档。
type GitKind int

const (
	// GitRead 是读面（status/diff/log…）。
	GitRead GitKind = iota
	// GitWrite 是写面（add/commit/checkout/push/pull…，可能跑钩子、走网络）。
	GitWrite
	// GitStrict 是图谱/history 的独立只读出口：有界缓冲、不提示、不惰性取对象。
	GitStrict
)

// GitRunner 执行一条 git 子命令：在 cwd 之上跑 args（exec 列表、无 shell），
// 回 stdout；失败时 error 的文本是 git 的 stderr。app 层注入 hardened 实现
// （超时 + 输出预算 + 硬化 -c 对），并可在「不是仓库」时回 *GitError{Code:"not-repo"}。
type GitRunner func(cwd string, kind GitKind, args []string) (string, error)

// git 是本包唯一的 git 出口：全局选项（不分页、无色、路径不转义）+ 方法参数。
func (h *Host) git(cwd string, kind GitKind, args ...string) (string, error) {
	prefix := []string{"--no-pager", "-c", "color.ui=false", "-c", "core.quotePath=false"}
	if kind == GitStrict {
		prefix = []string{"--no-pager", "--no-replace-objects", "-c", "color.ui=false"}
	}
	out, err := h.opts.Git(cwd, kind, append(prefix, args...))
	if err != nil {
		return "", asGitError(err)
	}
	return out, nil
}

// literalPathspec：路径是用户给的字面文件名，不加这个全局选项 git 会把 `a[1].txt`
// 里的 `[1]` 当 pathspec 通配符，连 a1.txt 一起丢弃/暂存（改动不可恢复）。必须
// 前置在子命令前才是全局选项。
func literalPathspec(path string) []string {
	if path == "" {
		return nil
	}
	return []string{"--literal-pathspecs"}
}

type repoCacheEntry struct {
	roots   []string
	err     error
	expires time.Time
	done    chan struct{}
}

type repoCache struct {
	mu      sync.Mutex
	entries map[string]*repoCacheEntry
	order   []string
}

func newRepoCache() *repoCache {
	return &repoCache{entries: map[string]*repoCacheEntry{}}
}

// repoRoots 是当前仓库 + cwd 之下至多 discoveryMaxDepth-1 层的子仓库。按 cwd
// 缓存并让并发调用共享同一次发现：面板一轮并行发好几个 git.*，只花一次发现。
func (h *Host) repoRoots(cwd string) ([]string, error) {
	h.repos.mu.Lock()
	if entry, ok := h.repos.entries[cwd]; ok && time.Now().Before(entry.expires) {
		h.repos.mu.Unlock()
		<-entry.done
		return entry.roots, entry.err
	}
	entry := &repoCacheEntry{done: make(chan struct{})}
	h.repos.entries[cwd] = entry
	h.repos.order = append(h.repos.order, cwd)
	for len(h.repos.order) > repoCacheMax {
		oldest := h.repos.order[0]
		h.repos.order = h.repos.order[1:]
		delete(h.repos.entries, oldest)
	}
	h.repos.mu.Unlock()

	roots, err := h.discoverRepoRoots(cwd)
	h.repos.mu.Lock()
	entry.roots, entry.err = roots, err
	if err == nil {
		entry.expires = time.Now().Add(discoveryCacheTTL)
	}
	close(entry.done)
	h.repos.mu.Unlock()
	return roots, err
}

// discoverRepoRoots 是 cwd 之下的广度优先扫描：每个访问过的目录一次 readdir、
// 不逐个子目录起 git 进程（按 dirent 的 `.git` 形态——目录、worktree 文件或
// 链接——裁定）。扫到的仓库内部继续下钻，嵌在别的仓库里的仓库（没做成子模块
// 的 vendored 检出）也能发现。
func (h *Host) discoverRepoRoots(cwd string) ([]string, error) {
	roots := []string{}
	if out, err := h.git(cwd, GitRead, "rev-parse", "--show-toplevel"); err == nil {
		roots = append(roots, strings.TrimSpace(out))
	}
	level := []string{cwd}
	for depth := 1; depth <= discoveryMaxDepth && len(level) > 0; depth++ {
		var next []string
		for _, dir := range level[:min(len(level), discoveryLimit)] {
			entries, _ := os.ReadDir(dir)
			hasGit := false
			var subdirs []string
			for _, entry := range entries {
				switch {
				case entry.Name() == ".git":
					// worktree 与子模块的 `.git` 是文件（或链接），不是目录。
					hasGit = true
				case entry.IsDir() && entry.Type()&fs.ModeSymlink == 0 &&
					!strings.HasPrefix(entry.Name(), ".") && entry.Name() != "node_modules":
					subdirs = append(subdirs, filepath.Join(dir, entry.Name()))
				}
			}
			if hasGit && !samePathIdentity(dir, cwd) {
				// 两次归一都为了把同一个检出拼成同一种写法：realpath 解掉符号
				// 链接，Windows 把分隔符折成 `rev-parse --show-toplevel` 报的正斜杠
				// ——否则扫出来的根与 git 报的根看起来是两个仓库。
				resolved, err := filepath.EvalSymlinks(dir)
				if err != nil {
					resolved = dir
				}
				root := resolved
				if runtime.GOOS == "windows" {
					root = filepath.ToSlash(resolved)
				}
				duplicate := false
				for _, existing := range roots {
					if samePathIdentity(existing, root) {
						duplicate = true
						break
					}
				}
				if !duplicate {
					roots = append(roots, root)
				}
			}
			sort.Strings(subdirs)
			next = append(next, subdirs...)
		}
		level = next
	}
	return roots, nil
}

// isGitRepo 报告目录是否在一个 git 工作树里。
func (h *Host) isGitRepo(cwd string) bool {
	out, err := h.git(cwd, GitRead, "rev-parse", "--is-inside-work-tree")
	return err == nil && strings.TrimSpace(out) == "true"
}

// repoRoot 解析选中的仓库，默认取发现的第一个根。
func (h *Host) repoRoot(cwd, selected string) (string, error) {
	roots, err := h.repoRoots(cwd)
	if err != nil {
		return "", asGitError(err)
	}
	if len(roots) == 0 {
		return "", gitFail("not-repo", "not a git repository")
	}
	if selected != "" {
		for _, root := range roots {
			if samePathIdentity(root, selected) {
				return root, nil
			}
		}
	}
	return roots[0], nil
}

// currentBranch 是符号 HEAD 的真实分支名（含未出生分支）；游离 HEAD 时失败。
func (h *Host) currentBranch(cwd string) (string, error) {
	out, err := h.git(cwd, GitRead, "symbolic-ref", "--quiet", "--short", "HEAD")
	return strings.TrimSpace(out), err
}

// currentOperation 读本次出检出的 Git 目录里的操作标记（不是与链接检出共享的
// 公共目录）。`git am` 也用 rebase-apply，但只有 rebase 会创建 `rebasing` 标记。
func (h *Host) currentOperation(cwd string) string {
	gitDir, err := h.git(cwd, GitRead, "rev-parse", "--absolute-git-dir")
	if err != nil {
		return ""
	}
	names, err := os.ReadDir(strings.TrimSpace(gitDir))
	if err != nil {
		return ""
	}
	has := func(name string) bool {
		for _, entry := range names {
			if entry.Name() == name {
				return true
			}
		}
		return false
	}
	if has("rebase-merge") {
		return "rebase"
	}
	if has("rebase-apply") {
		if inner, err := os.ReadDir(filepath.Join(strings.TrimSpace(gitDir), "rebase-apply")); err == nil {
			for _, entry := range inner {
				if entry.Name() == "rebasing" {
					return "rebase"
				}
			}
		}
	}
	if has("MERGE_HEAD") {
		return "merge"
	}
	return ""
}

// numstatPathsOf 从同一份 status --porcelain=v2 -z 输出里读出两个 numstat diff
// 真正要看的路径：除 `??` 以外的每个报出的路径 + 每条改名/复制记录的原路径。
// ok=false 表示集合大到命令行拼不下（调用方退回整仓 diff）。
func numstatPathsOf(porcelainZ string) (paths []string, ok bool) {
	paths = []string{}
	bytes := 0
	add := func(path string) bool {
		if path == "" {
			return true
		}
		bytes += len(path) + 1
		if bytes > numstatPathspecMaxBytes {
			return false
		}
		paths = append(paths, path)
		return true
	}
	for _, token := range porcelainV2Tokens(porcelainZ) {
		if token.meta || token.xy == "??" {
			continue
		}
		if !add(token.path) {
			return nil, false
		}
		if token.hasOrigin && !add(token.origin) {
			return nil, false
		}
	}
	return paths, true
}

// status 是工作树状态（含未跟踪）。一次 `status --porcelain=v2 --branch
// --ahead-behind -z --untracked-files=all` 同时给出行与分支身份；每路径的行数
// 搭同一份读数的路径做 pathspec，三个 git 进程一批答完，numstat 失败只丢行数
// ——status 本身绝不能因它失败。
func (h *Host) status(cwd, selected string) (statusResult, error) {
	repositories, err := h.repoRoots(cwd)
	if err != nil {
		return statusResult{}, asGitError(err)
	}
	if len(repositories) == 0 {
		return statusResult{IsRepo: false, Entries: []statusEntry{}, Repositories: []string{}}, nil
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return statusResult{}, err
	}
	operation := ""
	if op := h.currentOperation(root); op != "" {
		operation = op
	}
	raw, err := h.git(root, GitRead, "status", "--porcelain=v2", "--branch", "--ahead-behind", "-z", "--untracked-files=all")
	if err != nil {
		return statusResult{}, err
	}
	snapshot := parseStatusPorcelainV2Z(raw)
	pathspec, pathspecOK := numstatPathsOf(raw)
	unstagedNumstat, stagedNumstat := "", ""
	// pathspec 拼不下 → 整仓 diff；没有跟踪改动 → 两个 diff 必空，不起进程。
	if !pathspecOK || len(pathspec) > 0 {
		head := []string{}
		paths := []string{}
		if pathspecOK {
			head = []string{"--literal-pathspecs"}
			paths = append([]string{"--"}, pathspec...)
		}
		unstaged := append(append(append([]string{}, head...), "diff", "--numstat", "-z"), paths...)
		if out, err := h.git(root, GitRead, unstaged...); err == nil {
			unstagedNumstat = out
		}
		staged := append(append(append([]string{}, head...), "diff", "--cached", "--numstat", "-z"), paths...)
		if out, err := h.git(root, GitRead, staged...); err == nil {
			stagedNumstat = out
		}
	}
	stagedCounts := parseNumstat(stagedNumstat)
	unstagedCounts := parseNumstat(unstagedNumstat)
	parsed := snapshot.Entries
	truncated := len(parsed) > gitStatusLimit
	bounded := parsed
	if truncated {
		bounded = parsed[:gitStatusLimit]
	}
	entries := make([]statusEntry, len(bounded))
	for i, entry := range bounded {
		staged := stagedCounts[entry.Path]
		unstaged := unstagedCounts[entry.Path]
		if staged == nil && unstaged == nil {
			// git 两侧都没有 numstat 行的路径（未跟踪文件）保持原样：缺席本身
			// 就是信息。
			entries[i] = entry
			continue
		}
		entries[i] = statusEntry{Path: entry.Path, XY: entry.XY, Staged: staged, Unstaged: unstaged}
	}
	return statusResult{
		IsRepo: true, Branch: snapshot.Branch, Upstream: snapshot.Upstream,
		Ahead: snapshot.Ahead, Behind: snapshot.Behind, Detached: snapshot.Detached,
		Operation: operation, Entries: entries, Truncated: truncated,
		Root: root, Repositories: repositories,
	}, nil
}

// worktreeItem 是 git worktree list --porcelain 的一条链接检出。
type worktreeItem struct {
	Path   string `json:"path"`
	Branch string `json:"branch"`
	// Current 报告这个检出是否包含会话 cwd。
	Current bool `json:"current"`
	// Changes 是暂存 + 未暂存的状态行数（两侧都改的文件只算一次）。
	Changes int `json:"changes"`
}

// listedWorktrees 是可用的原始检出记录，清单与目标校验共用。可修剪的记录指向
// 已不存在的路径，故意不进选择器也不进命令目标白名单。
func (h *Host) listedWorktrees(cwd string) ([]worktreeRecord, error) {
	raw := ""
	var err error
	if h.worktreeListZ < 0 {
		raw, err = h.git(cwd, GitRead, "worktree", "list", "--porcelain")
	} else if raw, err = h.git(cwd, GitRead, "worktree", "list", "--porcelain", "-z"); err == nil {
		h.worktreeListZ = 1
	} else {
		// Git < 2.36 不认 -z：记下能力，面板轮询不再反复起一条已知失败的命令。
		h.worktreeListZ = -1
		raw, err = h.git(cwd, GitRead, "worktree", "list", "--porcelain")
	}
	if err != nil {
		return nil, err
	}
	usable := []worktreeRecord{}
	for _, record := range parseWorktreeList(raw) {
		if !record.prunable {
			usable = append(usable, record)
		}
	}
	return usable, nil
}

// worktrees 是该仓库全部链接检出，带实时改动数；当前检出排第一。
func (h *Host) worktrees(cwd string) ([]worktreeItem, error) {
	if !h.isGitRepo(cwd) {
		return []worktreeItem{}, nil
	}
	currentRoot, err := h.repoRoot(cwd, "")
	if err != nil {
		return nil, err
	}
	listed, err := h.listedWorktrees(cwd)
	if err != nil {
		return nil, err
	}
	rows := make([]worktreeItem, 0, len(listed))
	for _, entry := range listed {
		changes := 0
		// 一个过期/权限竞争的链接检出不能把有效的当前仓库从面板上藏掉；定向
		// 操作照样大声失败。
		if out, err := h.git(entry.path, GitRead, "status", "--porcelain=v1", "-z", "--untracked-files=normal"); err == nil {
			changes = len(parsePorcelainZ(out))
		}
		rows = append(rows, worktreeItem{Path: entry.path, Branch: entry.branch, Current: samePathIdentity(entry.path, currentRoot), Changes: changes})
	}
	sort.SliceStable(rows, func(i, j int) bool { return rows[i].Current && !rows[j].Current })
	return rows, nil
}

// resolveWorktree 解析客户端可选的链接检出：目标必须出现在会话仓库权威的
// worktree 清单里，调用方永远不能借这条缝把 git 操作指向无关的仓库。
func (h *Host) resolveWorktree(cwd, requested string) (string, error) {
	if requested == "" {
		return cwd, nil
	}
	listed, err := h.listedWorktrees(cwd)
	if err != nil {
		return "", err
	}
	for _, entry := range listed {
		if samePathIdentity(entry.path, requested) {
			return entry.path, nil
		}
	}
	return "", gitFail("git-worktree", fmt.Sprintf("unknown linked worktree: %s", requested))
}
