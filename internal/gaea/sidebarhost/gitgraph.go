package sidebarhost

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode"
)

// 提交图谱与线性历史（上游 git-graph.ts 的移植）。两者都是「不可变 OID 遍历 +
// 前后引用指纹」：不同历史的两页永远拼不到一起。没有服务端缓存，不改仓库。
// 走自己的只读出口（GitStrict）：有界缓冲、不提示、不惰性取对象、不用替换对象。

const (
	graphMaxOffset    = 10_000
	graphMaxTags      = 5000
	historyMaxRefs    = 100_000
	historyShallowMax = 1 << 20
	graphLogFormat    = "--format=%H%x00%P%x00%an%x00%ai%x00%s%x00%B%x00"
)

var (
	oidRe         = regexp.MustCompile(`^(?:[a-f0-9]{40}|[a-f0-9]{64})$`)
	cursorRe      = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
	branchRefRe   = regexp.MustCompile(`^refs/(heads|remotes)/.+`)
	deepRefName   = regexp.MustCompile(`^refs/(heads|remotes)/`)
	fingerprintRe = regexp.MustCompile(`^[a-f0-9]{64}$`)
)

type graphEntry struct {
	Hash     string   `json:"hash"`
	HashFull string   `json:"hashFull"`
	Parents  []string `json:"parents"`
	Subject  string   `json:"subject"`
	Author   string   `json:"author"`
	Date     string   `json:"date"`
	Refs     []string `json:"refs"`
	Message  string   `json:"message"`
}

type graphBranch struct {
	Ref      string `json:"ref"`
	Name     string `json:"name"`
	HashFull string `json:"hashFull"`
}

type graphResult struct {
	IsRepo     bool          `json:"isRepo"`
	Root       string        `json:"root,omitempty"`
	Entries    []graphEntry  `json:"entries"`
	Branches   []graphBranch `json:"branches"`
	HasMore    bool          `json:"hasMore"`
	NextCursor string        `json:"nextCursor,omitempty"`
	Snapshot   string        `json:"snapshot"`
}

type historyResult struct {
	IsRepo     bool         `json:"isRepo"`
	Root       string       `json:"root,omitempty"`
	Entries    []graphEntry `json:"entries"`
	HasMore    bool         `json:"hasMore"`
	NextCursor string       `json:"nextCursor,omitempty"`
	Snapshot   string       `json:"snapshot"`
}

type graphCursor struct {
	fingerprint string
	offset      int
}

type graphSnapshot struct {
	branches    []graphBranch
	fingerprint string
	tips        []string
	decorations map[string][]string
	selected    *graphBranch
}

// strictOrEmpty 跑一条允许「没有」的探测（未出生的 HEAD）：任何失败都回空串。
func (h *Host) strictOrEmpty(root string, args ...string) string {
	out, err := h.git(root, GitStrict, args...)
	if err != nil {
		return ""
	}
	return out
}

func decodeCursor(value any, label string) (*graphCursor, error) {
	if value == nil {
		return nil, nil
	}
	text, ok := value.(string)
	if !ok || len(text) > 512 || !cursorRe.MatchString(text) {
		return nil, gitFail("bad-request", fmt.Sprintf("Invalid %s cursor", label))
	}
	raw, err := base64.RawURLEncoding.DecodeString(text)
	if err != nil {
		return nil, gitFail("bad-request", fmt.Sprintf("Invalid %s cursor", label))
	}
	var parsed struct {
		Version     int    `json:"version"`
		Fingerprint string `json:"fingerprint"`
		Offset      *int   `json:"offset"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, gitFail("bad-request", fmt.Sprintf("Invalid %s cursor", label))
	}
	if parsed.Version != 1 || !fingerprintRe.MatchString(parsed.Fingerprint) || parsed.Offset == nil ||
		*parsed.Offset < 1 || *parsed.Offset > graphMaxOffset {
		return nil, gitFail("bad-request", fmt.Sprintf("Invalid %s cursor", label))
	}
	return &graphCursor{fingerprint: parsed.Fingerprint, offset: *parsed.Offset}, nil
}

func encodeCursor(fingerprint string, offset int) string {
	raw, _ := json.Marshal(map[string]any{"version": 1, "fingerprint": fingerprint, "offset": offset})
	return base64.RawURLEncoding.EncodeToString(raw)
}

func sha256Hex(parts any) string {
	raw, _ := json.Marshal(parts)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// graphSnapshot 读分支清单、HEAD 与标签，折出遍历起点、装饰与状态指纹。
func (h *Host) graphSnapshot(root, branch string) (*graphSnapshot, error) {
	raw, err := h.git(root, GitStrict, "for-each-ref", "--sort=refname",
		"--format=%(refname)%00%(objectname)", "refs/heads/", "refs/remotes/")
	if err != nil {
		return nil, err
	}
	branches := []graphBranch{}
	for _, line := range strings.Split(strings.TrimRightFunc(raw, unicode.IsSpace), "\n") {
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "\x00", 2)
		if len(parts) != 2 || parts[0] == "" || !oidRe.MatchString(parts[1]) {
			return nil, gitFail("git-error", "Invalid Git reference output")
		}
		branches = append(branches, graphBranch{Ref: parts[0], Name: deepRefName.ReplaceAllString(parts[0], ""), HashFull: parts[1]})
	}
	// 引用清单巨大的仓库里 argv 与输出都要有界。
	if len(branches) > 1000 {
		return nil, gitFail("graph-limit", "Too many branches for graph (limit 1000)")
	}
	head := strings.TrimSpace(h.strictOrEmpty(root, "rev-parse", "--verify", "--quiet", "HEAD"))
	symbolicHead := strings.TrimSpace(h.strictOrEmpty(root, "symbolic-ref", "--quiet", "HEAD"))
	if head != "" && !oidRe.MatchString(head) {
		return nil, gitFail("git-error", "Invalid HEAD")
	}
	if head == "" {
		unborn := symbolicHead != ""
		for _, item := range branches {
			if item.Ref == symbolicHead {
				unborn = false
			}
		}
		if !unborn {
			return nil, gitFail("git-error", "Cannot resolve HEAD")
		}
	}
	// 标签有自己的数量/输出预算：按引用名留前 5000 个（或预算内的整行前缀），
	// 不占分支上限，也不往遍历里加只属于标签的历史。
	rawTags, tagsErr := h.git(root, GitStrict, "for-each-ref", "--sort=refname",
		"--count=5000", "--format=%(refname)%00%(objectname)%00%(objecttype)%00%(*objectname)%00%(*objecttype)", "refs/tags/")
	type tagRef struct{ name, hashFull string }
	tags := []tagRef{}
	if tagsErr == nil {
		for _, line := range strings.Split(strings.TrimRightFunc(rawTags, unicode.IsSpace), "\n") {
			if line == "" {
				continue
			}
			fields := strings.Split(line, "\x00")
			for len(fields) < 5 {
				fields = append(fields, "")
			}
			hashFull, kind := fields[3], fields[2]
			if hashFull != "" {
				kind = fields[4]
			} else {
				hashFull = fields[1]
			}
			// 带注解的标签用 git 剥出来的目标；只有指向提交的目标才装饰图上的条目，
			// 指向树/二进制的标签忽略。
			if kind != "commit" {
				continue
			}
			if !strings.HasPrefix(fields[0], "refs/tags/") || hashFull == "" || !oidRe.MatchString(hashFull) {
				return nil, gitFail("git-error", "Invalid Git tag output")
			}
			tags = append(tags, tagRef{name: "tag: " + strings.TrimPrefix(fields[0], "refs/tags/"), hashFull: hashFull})
		}
	}
	fingerprint := sha256Hex(struct {
		Root         string        `json:"root"`
		Branch       string        `json:"branch"`
		Branches     []graphBranch `json:"branches"`
		Tags         string        `json:"tags"`
		Head         string        `json:"head"`
		SymbolicHead string        `json:"symbolicHead"`
	}{root, branch, branches, rawTags, head, symbolicHead})
	var selected *graphBranch
	if branch != "" {
		for i := range branches {
			if branches[i].Ref == branch {
				selected = &branches[i]
			}
		}
	}
	var tips []string
	switch {
	case branch == "":
		seen := map[string]bool{}
		for _, item := range branches {
			if !seen[item.HashFull] {
				seen[item.HashFull] = true
				tips = append(tips, item.HashFull)
			}
		}
		if head != "" && !seen[head] {
			tips = append(tips, head)
		}
		sortStrings(tips)
	case selected != nil:
		tips = []string{selected.HashFull}
	}
	decorations := map[string][]string{}
	for _, item := range branches {
		decorations[item.HashFull] = append(decorations[item.HashFull], item.Name)
	}
	for _, tag := range tags {
		decorations[tag.hashFull] = append(decorations[tag.hashFull], tag.name)
	}
	if head != "" {
		decorations[head] = append([]string{"HEAD"}, decorations[head]...)
	}
	return &graphSnapshot{branches: branches, fingerprint: fingerprint, tips: tips, decorations: decorations, selected: selected}, nil
}

// historySnapshot 是线性历史的状态指纹：全部引用 + HEAD + 浅克隆边界文件。
func (h *Host) historySnapshot(root string) (string, error) {
	refs, err := h.git(root, GitStrict, "for-each-ref", "--sort=refname", "--format=%(refname)%00%(objectname)")
	if err != nil {
		return "", err
	}
	lines := []string{}
	for _, line := range strings.Split(strings.TrimRightFunc(refs, unicode.IsSpace), "\n") {
		if line != "" {
			lines = append(lines, line)
		}
	}
	if len(lines) > historyMaxRefs {
		return "", gitFail("graph-limit", "Too many references to safely snapshot history (limit 100000)")
	}
	head := strings.TrimSpace(h.strictOrEmpty(root, "rev-parse", "--verify", "--quiet", "HEAD"))
	shallowPath, err := h.git(root, GitStrict, "rev-parse", "--git-path", "shallow")
	if err != nil {
		return "", err
	}
	shallow := ""
	if bytes, readErr := os.ReadFile(filepath.Join(root, strings.TrimSpace(shallowPath))); readErr == nil {
		if len(bytes) > historyShallowMax {
			return "", gitFail("graph-limit", "Shallow boundary metadata exceeds 1 MiB")
		}
		shallow = base64.StdEncoding.EncodeToString(bytes)
	}
	return sha256Hex(struct {
		Root    string   `json:"root"`
		Refs    []string `json:"refs"`
		Head    string   `json:"head"`
		Shallow string   `json:"shallow"`
	}{root, lines, head, shallow}), nil
}

// parseGraphEntries 解 NUL 框架的 log 记录；refs 由调用方按装饰补。
func parseGraphEntries(output string, decorations map[string][]string, withRefs bool) ([]graphEntry, error) {
	fields := strings.Split(output, "\x00")
	entries := []graphEntry{}
	for i := 0; i+5 < len(fields); i += 6 {
		// git 用 LF 分隔记录；只从下一个 OID 上剥掉它，绝不从消息字段上剥。
		hashFull := strings.TrimSpace(fields[i])
		parents := []string{}
		for _, parent := range strings.Split(fields[i+1], " ") {
			if parent != "" {
				parents = append(parents, parent)
			}
		}
		if !oidRe.MatchString(hashFull) {
			return nil, gitFail("git-error", "Invalid Git graph output")
		}
		for _, parent := range parents {
			if !oidRe.MatchString(parent) {
				return nil, gitFail("git-error", "Invalid Git graph output")
			}
		}
		refs := []string{}
		if withRefs {
			refs = decorations[hashFull]
			if refs == nil {
				refs = []string{}
			}
		}
		entries = append(entries, graphEntry{
			Hash: hashFull[:7], HashFull: hashFull, Parents: parents,
			Author: fields[i+2], Date: fields[i+3], Subject: fields[i+4], Message: fields[i+5], Refs: refs,
		})
	}
	return entries, nil
}

func sortStrings(items []string) {
	for i := 1; i < len(items); i++ {
		for j := i; j > 0 && items[j] < items[j-1]; j-- {
			items[j], items[j-1] = items[j-1], items[j]
		}
	}
}

// graphHTTPError 把图谱自己的游标信号原样送上 HTTP（共享映射会把旧码折叠掉）。
func graphHTTPError(err error) error {
	ge := asGitError(err)
	switch ge.Code {
	case "graph-stale":
		return newError("graph-stale", ge.Message, http.StatusConflict)
	case "graph-limit", "bad-request":
		return newError(ge.Code, ge.Message, http.StatusBadRequest)
	}
	return err
}

func (h *Host) gitGraph(_ context.Context, p payload) (any, error) {
	result, err := h.graph(p)
	if err != nil {
		return nil, graphHTTPError(err)
	}
	return result, nil
}

func (h *Host) gitHistory(_ context.Context, p payload) (any, error) {
	result, err := h.history(p)
	if err != nil {
		return nil, graphHTTPError(err)
	}
	return result, nil
}

func (h *Host) graph(p payload) (any, error) {
	branch := ""
	if value, present := p["branch"]; present && value != nil {
		text, ok := value.(string)
		if !ok || len(text) > 1024 || !branchRefRe.MatchString(text) {
			return nil, gitFail("bad-request", "Expected a full local or remote branch ref")
		}
		branch = text
	}
	count := 50.0
	if value, present := p["count"]; present && value != nil {
		number, ok := p.number("count")
		if !ok || number != math.Trunc(number) || number < 1 || number > 9007199254740991 {
			return nil, gitFail("bad-request", "Invalid graph count")
		}
		count = number
	}
	limit := int(math.Min(count, 200))
	cursor, err := decodeCursor(p["cursor"], "graph")
	if err != nil {
		return nil, err
	}
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	// 先严格探测：既有的发现故意吞错误；图谱不能把权限、坏掉的 Git 或超时变成
	// 一个空界面。
	var root string
	if out, probeErr := h.git(cwd, GitStrict, "rev-parse", "--show-toplevel"); probeErr == nil {
		root = strings.TrimSpace(out)
		if selected != "" {
			if root, err = h.repoRoot(cwd, selected); err != nil {
				return nil, err
			}
		}
	} else {
		ge := asGitError(probeErr)
		if ge.Code != "not-repo" && !strings.HasPrefix(ge.Message, "fatal: not a git repository") {
			return nil, probeErr
		}
		discovered, discoverErr := h.repoRoot(cwd, selected)
		if discoverErr != nil {
			if asGitError(discoverErr).Code != "not-repo" {
				return nil, discoverErr
			}
			if cursor != nil {
				return nil, gitFail("graph-stale", "Graph repository changed; refresh")
			}
			return graphResult{IsRepo: false, Entries: []graphEntry{}, Branches: []graphBranch{}}, nil
		}
		root = strings.TrimSpace(h.strictOrEmpty(discovered, "rev-parse", "--show-toplevel"))
	}
	before, err := h.graphSnapshot(root, branch)
	if err != nil {
		return nil, err
	}
	if cursor != nil && cursor.fingerprint != before.fingerprint {
		return nil, gitFail("graph-stale", "Graph changed; refresh")
	}
	if branch != "" && before.selected == nil {
		return nil, gitFail("bad-request", "Unknown graph branch")
	}
	offset := 0
	if cursor != nil {
		offset = cursor.offset
	}
	entries := []graphEntry{}
	if len(before.tips) > 0 {
		args := []string{"log", "--topo-order", "--no-decorate", "--no-show-signature", "--encoding=UTF-8",
			"--max-count=" + itoa(limit+1), "--skip=" + itoa(offset), graphLogFormat}
		args = append(args, before.tips...)
		args = append(args, "--")
		output, err := h.git(root, GitStrict, args...)
		if err != nil {
			return nil, err
		}
		if entries, err = parseGraphEntries(output, before.decorations, true); err != nil {
			return nil, err
		}
	}
	after, err := h.graphSnapshot(root, branch)
	if err != nil {
		return nil, err
	}
	if after.fingerprint != before.fingerprint {
		return nil, gitFail("graph-stale", "Graph changed; refresh")
	}
	return pagedGraph(graphResult{
		IsRepo: true, Root: root, Branches: before.branches, Snapshot: before.fingerprint,
	}, entries, offset, limit, "Graph history limit reached (10000)")
}

func (h *Host) history(p payload) (any, error) {
	count := 50.0
	if value, present := p["count"]; present && value != nil {
		number, ok := p.number("count")
		if !ok || number != math.Trunc(number) || number < 1 || number > 9007199254740991 {
			return nil, gitFail("bad-request", "Invalid history count")
		}
		count = number
	}
	limit := int(math.Min(count, 200))
	cursor, err := decodeCursor(p["cursor"], "history")
	if err != nil {
		return nil, err
	}
	cwd, err := h.gitCwdOf(p)
	if err != nil {
		return nil, err
	}
	selected, err := selectedRepoOf(p)
	if err != nil {
		return nil, err
	}
	var root string
	if selected != "" {
		if root, err = h.repoRoot(cwd, selected); err != nil {
			return nil, err
		}
	} else if out, probeErr := h.git(cwd, GitStrict, "rev-parse", "--show-toplevel"); probeErr == nil {
		root = strings.TrimSpace(out)
	} else {
		return nil, probeErr
	}
	before, err := h.historySnapshot(root)
	if err != nil {
		return nil, err
	}
	if cursor != nil && cursor.fingerprint != before {
		return nil, gitFail("graph-stale", "History changed; refresh")
	}
	offset := 0
	if cursor != nil {
		offset = cursor.offset
	}
	output, err := h.git(root, GitStrict, "log", "--branches", "--remotes", "HEAD", "--topo-order", "--no-decorate",
		"--no-show-signature", "--encoding=UTF-8", "--max-count="+itoa(limit+1), "--skip="+itoa(offset), graphLogFormat, "--")
	if err != nil {
		return nil, err
	}
	entries, err := parseGraphEntries(output, nil, false)
	if err != nil {
		return nil, err
	}
	after, err := h.historySnapshot(root)
	if err != nil {
		return nil, err
	}
	if after != before {
		return nil, gitFail("graph-stale", "History changed; refresh")
	}
	return pagedGraph(historyResult{IsRepo: true, Root: root, Snapshot: before}, entries, offset, limit, "History limit reached (10000)")
}

// pagedGraph 裁到 limit 并在还有更多时签出下一页游标。
func pagedGraph(result any, entries []graphEntry, offset, limit int, limitMessage string) (any, error) {
	hasMore := len(entries) > limit
	if hasMore && offset+limit > graphMaxOffset {
		return nil, gitFail("graph-limit", limitMessage)
	}
	next := ""
	if hasMore {
		next = encodeCursor(snapshotOf(result), offset+limit)
	}
	entries = entries[:min(len(entries), limit)]
	switch typed := result.(type) {
	case graphResult:
		typed.Entries, typed.HasMore, typed.NextCursor = entries, hasMore, next
		return typed, nil
	case historyResult:
		typed.Entries, typed.HasMore, typed.NextCursor = entries, hasMore, next
		return typed, nil
	}
	return result, nil
}

func snapshotOf(result any) string {
	switch typed := result.(type) {
	case graphResult:
		return typed.Snapshot
	case historyResult:
		return typed.Snapshot
	}
	return ""
}

func itoa(value int) string {
	raw, _ := json.Marshal(value)
	return string(raw)
}
