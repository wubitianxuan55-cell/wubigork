package sidebarhost

import (
	"context"
	"github.com/gaea/gaea/internal/gaea/wspath"
	"math"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
)

// git.* 方法（上游 index.ts buildApi 的 git 组 + src/git.ts 的逐条命令移植）。
// 一切走系统 git、按请求起进程；每个方法都经 gitCwdOf/selectedRepoOf 解析目标
// 检出。客户端给的修订/分支一律放在 --end-of-options 之后：没有它，一个以 `-`
// 开头的值会被当成选项（-f 强制丢弃工作区改动、--output=NUL 静默写文件）。

// gitCwdOf 解析 Git 面板可选的检出选择器。与 cwd 不同，worktree 永远不被直接
// 信任：必须出现在所选仓库权威的 worktree 清单里。
func (h *Host) gitCwdOf(p payload) (string, error) {
	base, err := h.cwdOf(p)
	if err != nil {
		return "", err
	}
	requested := p.text("worktree")
	if requested == "" {
		return base, nil
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return "", err
	}
	root, err := h.repoRoot(base, selected)
	if err != nil {
		return "", err
	}
	resolved, err := h.resolveWorktree(root, requested)
	if err != nil {
		return "", err
	}
	if h.opts.RequireRegisteredRoot && !wspath.Within(base, resolved) {
		return "", newError("forbidden", "git worktree is outside the session workspace", http.StatusForbidden)
	}
	return resolved, nil
}

// selectedRepoOf 取 Git 面板在容器型 cwd 上选中的子仓库。
func selectedRepoOf(p payload) (string, error) {
	if _, present := p["repoRoot"]; !present {
		return "", nil
	}
	value, err := requireString(p, "repoRoot")
	if err != nil {
		return "", err
	}
	return requireAbsolute(value)
}

// repoRootOf 按 payload 的 repoRoot 选择器解析目标仓库根。
func (h *Host) repoRootOf(p payload, cwd string) (string, error) {
	selected, err := selectedRepoOf(p)
	if err != nil {
		return "", err
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return "", err
	}
	if h.opts.RequireRegisteredRoot && !wspath.Within(cwd, root) {
		return "", newError("forbidden", "git repository is outside the session workspace", http.StatusForbidden)
	}
	return root, nil
}

// requireLineNumber 取一个必填的 1 起行号。
func requireLineNumber(p payload, key string) (int, error) {
	value, ok := p.number(key)
	if !ok || value != math.Trunc(value) || value < 1 {
		return 0, badRequest("%q must be a positive integer line number", key)
	}
	return int(value), nil
}

// resolveStatusPath 把状态行带的路径解成绝对路径：绝对的原样；相对的以仓库根
// 为底（git 自己的路径是仓库根相对的）。
func (h *Host) resolveStatusPath(cwd, raw, selected string) (string, error) {
	if filepath.IsAbs(raw) {
		return requireAbsolute(raw)
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		root = cwd
	}
	return requireAbsolute(filepath.Join(root, raw))
}

// resolveGitPath 解 Git 面带的路径（git.blame、git.diff-head）：会话相对的解读
// 能命中一个存在的路径时优先，仓库根是回退——git 自己的路径是仓库根相对的，
// 所以根是真实的回退，而不是对缺失会话文件的静默替换。文件链接不走这里。
func (h *Host) resolveGitPath(cwd, raw, selected string) (string, error) {
	if filepath.IsAbs(raw) {
		return requireAbsolute(raw)
	}
	sessionPath, err := requireAbsolute(filepath.Join(cwd, raw))
	if err != nil {
		return "", err
	}
	if exists, _ := pathExists(sessionPath); exists {
		return sessionPath, nil
	}
	root, rootErr := h.repoRoot(cwd, selected)
	if rootErr != nil {
		root = cwd
	}
	return requireAbsolute(filepath.Join(root, raw))
}

func (h *Host) gitWorktrees(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	// 工作区容器（cwd 上没有仓库）有子仓库：worktree 清单属于选中的子仓库，
	// 不是容器。把校验过的 repoRoot 传下去，所选子仓库的链接检出才会出现。
	base := cwd
	if selected != "" {
		if root, rootErr := h.repoRoot(cwd, selected); rootErr == nil {
			base = root
		}
	}
	return h.worktrees(base)
}

func (h *Host) gitStatus(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	return h.status(cwd, selected)
}

func (h *Host) gitDiff(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	path := ""
	if _, present := p["path"]; present {
		raw, err := requireString(p, "path")
		if err != nil {
			return nil, err
		}
		if path, err = h.resolveStatusPath(cwd, raw, selected); err != nil {
			return nil, err
		}
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return nil, err
	}
	args := append(literalPathspec(path), "diff", "--no-ext-diff", "--no-color", "-U3")
	if p["staged"] == true {
		args = append(args, "--cached")
	}
	if path != "" {
		args = append(args, "--", path)
	}
	out, err := h.git(root, GitRead, args...)
	if err != nil {
		return nil, err
	}
	return map[string]any{"diff": out}, nil
}

// gitDiffHead 是编辑器变更槽问的「这个文件相对 HEAD 的全部未提交改动」——
// 暂存与未暂存在一个补丁里（两个 git.diff 侧各只报一半暂存文件）。
func (h *Host) gitDiffHead(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	raw, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	resolved, err := h.resolveGitPath(cwd, raw, selected)
	if err != nil {
		return nil, err
	}
	path, err := resolveTarget(cwd, resolved)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return nil, err
	}
	head := append(literalPathspec(path), "diff", "--no-ext-diff", "--no-color", "-U3", "HEAD")
	tail := []string{}
	if path != "" {
		tail = []string{"--", path}
	}
	if out, err := h.git(root, GitRead, append(head, tail...)...); err == nil {
		return map[string]any{"diff": out}, nil
	}
	// HEAD 还没出生的仓库答不了 diff HEAD：退回 diff --cached（索引对空树）。
	out, err := h.git(root, GitRead, append(append(literalPathspec(path), "diff", "--no-ext-diff", "--no-color", "-U3", "--cached"), tail...)...)
	if err != nil {
		return nil, err
	}
	return map[string]any{"diff": out}, nil
}

// optionalPath 取可选的 path 字段（缺省 = 全部路径）。
func optionalPath(p payload) (string, error) {
	if _, present := p["path"]; !present {
		return "", nil
	}
	return requireString(p, "path")
}

func (h *Host) gitStage(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := optionalPath(p)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	args := append(literalPathspec(path), "add", "-A")
	if path != "" {
		args = append(args, "--", path)
	}
	if _, err := h.git(root, GitWrite, args...); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

func (h *Host) gitUnstage(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := optionalPath(p)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	args := append(literalPathspec(path), "reset", "-q")
	if path != "" {
		args = append(args, "--", path)
	}
	if _, err := h.git(root, GitWrite, args...); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

func (h *Host) gitCommit(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	message, err := requireString(p, "message")
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	// 用用户自己的全局 git 身份，从不设置 user.name/user.email。
	if _, err := h.git(root, GitWrite, "commit", "-m", message); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

// gitPush/gitPull：不离开面板就把提交发出去。两者都报 git 自己的 stderr：
// 缺上游（push）或分支分叉（pull 是 --ff-only）由用户在终端里解决。
func (h *Host) gitPush(_ context.Context, p payload) (any, error) {
	return h.gitTransport(p, []string{"push"})
}

func (h *Host) gitPull(_ context.Context, p payload) (any, error) {
	// 只快进：无头的面板不会被拖进合并/冲突编辑器。
	return h.gitTransport(p, []string{"pull", "--ff-only"})
}

func (h *Host) gitTransport(p payload, args []string) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	if _, err := h.git(root, GitWrite, args...); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

func (h *Host) gitBranch(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	current, currentErr := h.currentBranch(root)
	if currentErr != nil {
		current = ""
	}
	raw, err := h.git(root, GitRead, "for-each-ref", "--format=%(refname:short)", "refs/heads")
	if err != nil {
		return nil, err
	}
	names := []string{}
	for _, line := range strings.Split(raw, "\n") {
		if line != "" {
			names = append(names, line)
		}
	}
	if current != "" {
		found := false
		for _, name := range names {
			if name == current {
				found = true
				break
			}
		}
		if !found {
			names = append([]string{current}, names...)
		}
	}
	return map[string]any{"current": current, "names": names}, nil
}

func (h *Host) gitCheckout(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	branch, err := requireString(p, "branch")
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	if _, err := h.git(root, GitWrite, "checkout", "--end-of-options", branch); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

func (h *Host) gitLog(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	count, skip := 30, 0
	if value, ok := p.number("count"); ok && value > 0 && value == math.Trunc(value) {
		count = int(value)
	}
	if value, ok := p.number("skip"); ok && value >= 0 && value == math.Trunc(value) {
		skip = int(value)
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	// --all 也让未出生 HEAD 上的空历史能答上来。
	raw, err := h.git(root, GitRead, "log", "--all", "--topo-order", "-n", strconv.Itoa(count), "--skip", strconv.Itoa(skip),
		"--decorate=short", "--pretty=format:%h%x1f%s%x1f%an%x1f%ai%x1f%H%x1f%D%x1f%P")
	if err != nil {
		return nil, err
	}
	return parseLogLines(raw), nil
}

// gitCommitDiff 是一次提交的完整补丁（不带提交头的 git show）。合并提交显示对
// 第一父的 diff（-m --first-parent 对普通提交是空操作），所以点历史永远有内容。
func (h *Host) gitCommitDiff(_ context.Context, p payload) (any, error) {
	hash, err := requireString(p, "hash")
	if err != nil {
		return nil, err
	}
	return h.gitShowText(p, hash, []string{"show", "--no-ext-diff", "--no-color", "--format=", "-m", "--first-parent", "--end-of-options"})
}

// gitShow 是某个修订下一个文件的内容，修订里没有这个路径时回 null（新文件/
// 未跟踪文件没有 HEAD 侧）。path 原样透传：`git show <rev>:<path>` 寻的是修订
// 树里的路径，仓库根相对。
func (h *Host) gitShow(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	path, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	rev, err := requireString(p, "rev")
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	out, err := h.git(root, GitRead, "show", "--end-of-options", rev+":"+path)
	if err != nil {
		return map[string]any{"content": nil}, nil
	}
	return map[string]any{"content": out}, nil
}

// gitShowText 以 --end-of-options 跑一条以客户端值为操作数的 git 命令。
func (h *Host) gitShowText(p payload, operand string, args []string) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	out, err := h.git(root, GitRead, append(args, operand)...)
	if err != nil {
		return nil, err
	}
	return map[string]any{"diff": out}, nil
}

// gitDiscard 丢弃一个路径的工作区改动（git checkout -- <path>；索引不动）。
func (h *Host) gitDiscard(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	raw, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	path, err := h.resolveStatusPath(cwd, raw, selected)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return nil, err
	}
	if _, err := h.git(root, GitWrite, append(literalPathspec(path), "checkout", "--", path)...); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

// gitRevert/gitCherryPick 把一次提交应用/复原到当前分支。
func (h *Host) gitRevert(_ context.Context, p payload) (any, error) {
	return h.gitApplyHash(p, []string{"revert", "--no-edit", "--end-of-options"})
}

func (h *Host) gitCherryPick(_ context.Context, p payload) (any, error) {
	return h.gitApplyHash(p, []string{"cherry-pick", "--end-of-options"})
}

func (h *Host) gitApplyHash(p payload, args []string) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	hash, err := requireString(p, "hash")
	if err != nil {
		return nil, err
	}
	root, err := h.repoRootOf(p, cwd)
	if err != nil {
		return nil, err
	}
	if _, err := h.git(root, GitWrite, append(args, hash)...); err != nil {
		return nil, err
	}
	return map[string]any{"ok": true}, nil
}

// gitBlame 是编辑器悬停 blame：一次请求一个行区间（提示框从不预取整个文件），
// 任何失败都是空列表——不是仓库、未跟踪文件、坏修订、卡死的挂载命中超时，
// 都只让提示框什么都不显示，缺一个回答永远不能破坏编辑面。
func (h *Host) gitBlame(_ context.Context, p payload) (any, error) {
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	raw, err := requireString(p, "path")
	if err != nil {
		return nil, err
	}
	startLine, err := requireLineNumber(p, "startLine")
	if err != nil {
		return nil, err
	}
	endLine, err := requireLineNumber(p, "endLine")
	if err != nil {
		return nil, err
	}
	if endLine < startLine {
		return nil, badRequest(`"endLine" must not precede "startLine"`)
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	resolved, err := h.resolveGitPath(cwd, raw, selected)
	if err != nil {
		return nil, err
	}
	path, err := resolveTarget(cwd, resolved)
	if err != nil {
		return nil, err
	}
	root, err := h.repoRoot(cwd, selected)
	if err != nil {
		return map[string]any{"lines": []blameLine{}}, nil
	}
	out, err := h.git(root, GitRead, append(literalPathspec(path), "blame", "--porcelain", "-L",
		strconv.Itoa(startLine)+","+strconv.Itoa(endLine), "--", path)...)
	if err != nil {
		return map[string]any{"lines": []blameLine{}}, nil
	}
	return map[string]any{"lines": parseBlamePorcelain(out)}, nil
}

// gitMethods 是 git 组的方法表。
func (h *Host) gitMethods() map[string]methodFunc {
	return map[string]methodFunc{
		"git.worktrees":   h.gitWorktrees,
		"git.status":      h.gitStatus,
		"git.diff":        h.gitDiff,
		"git.diff-head":   h.gitDiffHead,
		"git.stage":       h.gitStage,
		"git.unstage":     h.gitUnstage,
		"git.commit":      h.gitCommit,
		"git.push":        h.gitPush,
		"git.pull":        h.gitPull,
		"git.branch":      h.gitBranch,
		"git.checkout":    h.gitCheckout,
		"git.log":         h.gitLog,
		"git.commit-diff": h.gitCommitDiff,
		"git.discard":     h.gitDiscard,
		"git.revert":      h.gitRevert,
		"git.cherry-pick": h.gitCherryPick,
		"git.show":        h.gitShow,
		"git.blame":       h.gitBlame,
	}
}
