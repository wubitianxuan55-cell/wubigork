package sidebarhost

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"
	"time"
)

// 真实仓库上的集成验证：测试自己起 git 子进程当 GitRunner（隔离全局配置与身份），
// 走完整的 HTTP 线协议，验证线格式对得上 git 的真实输出。

func gitEnv(t *testing.T) []string {
	t.Helper()
	return append(os.Environ(),
		"GIT_TERMINAL_PROMPT=0", "GIT_CONFIG_NOSYSTEM=1",
		"GIT_CONFIG_GLOBAL="+filepath.Join(t.TempDir(), "gitconfig"),
		"GIT_AUTHOR_NAME=t", "GIT_AUTHOR_EMAIL=t@example.invalid",
		"GIT_COMMITTER_NAME=t", "GIT_COMMITTER_EMAIL=t@example.invalid",
	)
}

func newRealGit(t *testing.T) GitRunner {
	t.Helper()
	env := gitEnv(t)
	return func(cwd string, _ GitKind, args []string) (string, error) {
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "git", append([]string{"-C", cwd}, args...)...)
		cmd.Env = env
		out, err := cmd.Output()
		if err != nil {
			var exitErr *exec.ExitError
			if errors.As(err, &exitErr) {
				return string(out), errors.New(strings.TrimSpace(string(exitErr.Stderr)))
			}
			return string(out), err
		}
		return string(out), nil
	}
}

func initRepo(t *testing.T) string {
	t.Helper()
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git 不在 PATH 上")
	}
	repo := t.TempDir()
	env := gitEnv(t)
	run := func(args ...string) {
		t.Helper()
		cmd := exec.Command("git", append([]string{"-C", repo, "-c", "init.defaultBranch=main"}, args...)...)
		cmd.Env = env
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v\n%s", args, err, out)
		}
	}
	run("init")
	writeFile(t, filepath.Join(repo, "a.txt"), "one\n")
	writeFile(t, filepath.Join(repo, "中文 空格.txt"), "你好\n")
	run("add", "-A")
	run("commit", "-m", "first commit")
	writeFile(t, filepath.Join(repo, "a.txt"), "one\ntwo\n")
	return repo
}

func rows(t *testing.T, r reply, key string) []map[string]any {
	t.Helper()
	var raw []any
	if key == "" {
		raw, _ = r.body["value"].([]any)
	} else if v, ok := r.body["value"].(map[string]any); ok {
		raw, _ = v[key].([]any)
	}
	out := make([]map[string]any, 0, len(raw))
	for _, item := range raw {
		if row, ok := item.(map[string]any); ok {
			out = append(out, row)
		}
	}
	return out
}

func TestGitAgainstRealRepository(t *testing.T) {
	repo := initRepo(t)
	h := newTestHost(t, newRealGit(t))
	h.SetSessionRoot("s", repo)

	status := value(t, call(t, h, "git.status", map[string]any{"sessionId": "s"}))
	if status["isRepo"] != true || status["branch"] != "main" || status["root"] == "" {
		t.Fatalf("git.status = %v", status)
	}
	entries := rows(t, reply{body: map[string]any{"value": status}}, "entries")
	if len(entries) != 1 || entries[0]["xy"] != " M" || entries[0]["path"] != "a.txt" {
		t.Fatalf("entries = %v", entries)
	}
	unstaged, _ := entries[0]["unstaged"].(map[string]any)
	if unstaged["additions"] != float64(1) || unstaged["deletions"] != float64(0) {
		t.Errorf("unstaged counts = %v", entries[0])
	}
	diff, _ := value(t, call(t, h, "git.diff", map[string]any{"sessionId": "s", "path": "a.txt"}))["diff"].(string)
	if !strings.Contains(diff, "+two") {
		t.Errorf("git.diff = %q", diff)
	}
	// 中文与空格路径原样到达（core.quotePath=false）。
	writeFile(t, filepath.Join(repo, "中文 空格.txt"), "你好\n再见\n")
	found := false
	for _, row := range rows(t, call(t, h, "git.status", map[string]any{"sessionId": "s"}), "entries") {
		if row["path"] == "中文 空格.txt" {
			found = true
		}
	}
	if !found {
		t.Errorf("中文路径没有原样到达状态行")
	}

	// 字面 pathspec：名字里带方括号的文件只暂存它自己。
	writeFile(t, filepath.Join(repo, "a1.txt"), "x\n")
	writeFile(t, filepath.Join(repo, "a[1].txt"), "br\n")
	call(t, h, "git.stage", map[string]any{"sessionId": "s", "path": "a[1].txt"})
	xy := map[string]string{}
	for _, row := range rows(t, call(t, h, "git.status", map[string]any{"sessionId": "s"}), "entries") {
		xy[row["path"].(string)] = row["xy"].(string)
	}
	if xy["a[1].txt"] != "A " || xy["a.txt"] != " M" || xy["a1.txt"] != "??" {
		t.Errorf("stage 后 xy = %v", xy)
	}
	call(t, h, "git.commit", map[string]any{"sessionId": "s", "message": "second commit"})
	log := rows(t, call(t, h, "git.log", map[string]any{"sessionId": "s"}), "")
	if len(log) != 2 || log[0]["subject"] != "second commit" || !regexp.MustCompile(`^[0-9a-f]{7,}$`).MatchString(log[0]["hash"].(string)) {
		t.Fatalf("git.log = %v", log)
	}
	first := log[1]
	if first["parents"] == nil || len(first["parents"].([]any)) != 0 || len(log[0]["parents"].([]any)) != 1 {
		t.Errorf("parents = %v / %v", first["parents"], log[0]["parents"])
	}

	branch := value(t, call(t, h, "git.branch", map[string]any{"sessionId": "s"}))
	if branch["current"] != "main" || len(branch["names"].([]any)) != 1 {
		t.Errorf("git.branch = %v", branch)
	}
	graph := value(t, call(t, h, "git.graph", map[string]any{"sessionId": "s"}))
	graphRows := rows(t, reply{body: map[string]any{"value": graph}}, "entries")
	if graph["isRepo"] != true || len(graphRows) != 2 || !regexp.MustCompile(`^[a-f0-9]{64}$`).MatchString(graph["snapshot"].(string)) {
		t.Fatalf("git.graph = %v", graph)
	}
	if refs, _ := graphRows[0]["refs"].([]any); len(refs) == 0 || refs[0] != "HEAD" {
		t.Errorf("graph refs = %v", graphRows[0]["refs"])
	}
	history := value(t, call(t, h, "git.history", map[string]any{"sessionId": "s", "count": 1}))
	if history["hasMore"] != true || history["nextCursor"] == "" {
		t.Fatalf("git.history = %v", history)
	}
	next := value(t, call(t, h, "git.history", map[string]any{"sessionId": "s", "count": 1, "cursor": history["nextCursor"]}))
	if len(rows(t, reply{body: map[string]any{"value": next}}, "entries")) != 1 || next["hasMore"] != false {
		t.Errorf("git.history 第二页 = %v", next)
	}
	if r := call(t, h, "git.history", map[string]any{"sessionId": "s", "cursor": "bogus"}); r.status != http.StatusBadRequest || code(t, r) != "bad-request" {
		t.Errorf("坏游标 = %d %s", r.status, r.raw)
	}

	blame := value(t, call(t, h, "git.blame", map[string]any{"sessionId": "s", "path": "a.txt", "startLine": 1, "endLine": 2}))
	lines := rows(t, reply{body: map[string]any{"value": blame}}, "lines")
	if len(lines) != 2 || lines[0]["author"] != "t" || !strings.Contains(lines[0]["date"].(string), "T") {
		t.Errorf("git.blame = %v", lines)
	}
	shown := value(t, call(t, h, "git.show", map[string]any{"sessionId": "s", "rev": "HEAD", "path": "a.txt"}))
	if shown["content"] != "one\n" {
		t.Errorf("git.show = %v", shown)
	}
	if missing := value(t, call(t, h, "git.show", map[string]any{"sessionId": "s", "rev": "HEAD", "path": "nope.txt"})); missing["content"] != nil {
		t.Errorf("缺失路径应回 null：%v", missing)
	}
	commitDiff := value(t, call(t, h, "git.commit-diff", map[string]any{"sessionId": "s", "hash": first["hashFull"]}))["diff"].(string)
	if !strings.Contains(commitDiff, "+one") {
		t.Errorf("git.commit-diff = %q", commitDiff)
	}
	// 操作数里以 - 开头的修订不会变成选项。
	// 选项形的修订不会变成选项：只是解不出修订，回 null。
	if r := call(t, h, "git.show", map[string]any{"sessionId": "s", "rev": "--output=NUL", "path": "a.txt"}); r.status != http.StatusOK || value(t, r)["content"] != nil {
		t.Errorf("选项形的修订 = %d %s", r.status, r.raw)
	}
	worktrees := call(t, h, "git.worktrees", map[string]any{"sessionId": "s"})
	list := worktrees.body["value"].([]any)
	if len(list) != 1 || list[0].(map[string]any)["current"] != true {
		t.Errorf("git.worktrees = %s", worktrees.raw)
	}
	// 改名检测 + 丢弃。
	if err := os.Rename(filepath.Join(repo, "a1.txt"), filepath.Join(repo, "a2.txt")); err != nil {
		t.Fatal(err)
	}
	if r := call(t, h, "git.discard", map[string]any{"sessionId": "s", "path": "a.txt"}); r.status != http.StatusOK {
		t.Errorf("git.discard = %d %s", r.status, r.raw)
	}
	if raw, _ := os.ReadFile(filepath.Join(repo, "a.txt")); string(raw) != "one\n" {
		t.Errorf("discard 没还原到 HEAD：%q", raw)
	}
}

func TestGitOutsideRepository(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git 不在 PATH 上")
	}
	h := newTestHost(t, newRealGit(t))
	dir := t.TempDir()
	h.SetSessionRoot("s", dir)
	status := value(t, call(t, h, "git.status", map[string]any{"sessionId": "s"}))
	if status["isRepo"] != false || len(status["repositories"].([]any)) != 0 {
		t.Errorf("非仓库 status = %v", status)
	}
	if r := call(t, h, "git.log", map[string]any{"sessionId": "s"}); r.status != http.StatusConflict || code(t, r) != "not-repo" {
		t.Errorf("非仓库 log = %d %s", r.status, r.raw)
	}
	graph := call(t, h, "git.graph", map[string]any{"sessionId": "s"})
	if graph.body["value"].(map[string]any)["isRepo"] != false {
		t.Errorf("非仓库 graph = %s", graph.raw)
	}
	if list := call(t, h, "git.worktrees", map[string]any{"sessionId": "s"}).body["value"].([]any); len(list) != 0 {
		t.Errorf("非仓库 worktrees = %v", list)
	}
}

func TestGitParsers(t *testing.T) {
	raw := "# branch.oid abc123\x00# branch.head main\x00# branch.upstream origin/main\x00# branch.ab +2 -1\x00" +
		"1 .M N... 100644 100644 100644 h1 h2 a b.txt\x00" +
		"2 R. N... 100644 100644 100644 h1 h2 R100 new.txt\x00old.txt\x00" +
		"? untracked.txt\x00" +
		"u UU N... 000000 100644 100644 100644 000000 000000 000000 conflict.txt\x00"
	st := parseStatusPorcelainV2Z(raw)
	if st.Branch != "main" || st.Upstream != "origin/main" || *st.Ahead != 2 || *st.Behind != 1 || st.Detached {
		t.Errorf("branch metadata = %+v", st)
	}
	want := []statusEntry{{Path: "a b.txt", XY: " M"}, {Path: "new.txt", XY: "R "}, {Path: "untracked.txt", XY: "??"}, {Path: "conflict.txt", XY: "UU"}}
	for i, entry := range st.Entries {
		if entry.Path != want[i].Path || entry.XY != want[i].XY {
			t.Errorf("entry %d = %+v, want %+v", i, entry, want[i])
		}
	}
	if paths, ok := numstatPathsOf(raw); !ok || strings.Join(paths, "|") != "a b.txt|new.txt|old.txt|conflict.txt" {
		t.Errorf("numstatPathsOf = %v %v", paths, ok)
	}

	// -z 框架：普通记录是 `加\t删\t名字`，改名记录是 `加\t删\t` + NUL + 旧名 + NUL + 新名。
	framed := parseNumstat("1\t2\tadd/del.txt\x00-\t-\tbin.dat\x003\t1\t\x00old name\x00new name\x00")
	if c := framed["add/del.txt"]; c == nil || c.Binary || *c.Additions != 1 || *c.Deletions != 2 {
		t.Errorf("framed numstat = %v", framed["add/del.txt"])
	}
	if c := framed["bin.dat"]; c == nil || !c.Binary {
		t.Errorf("binary numstat = %v", framed["bin.dat"])
	}
	if c := framed["new name"]; c == nil || c.Binary || *c.Additions != 3 || framed["old name"] != nil {
		t.Errorf("framed rename = %v", framed["new name"])
	}
	plain := parseNumstat("3\t1\tsrc/{a => b}/x.ts\n2\t0\told => new.txt\n")
	if plain["src/b/x.ts"] == nil || plain["new.txt"] == nil || plain["src/b/x.ts"].Binary {
		t.Errorf("plain numstat = %v", plain)
	}

	wt := parseWorktreeList("worktree /r/main\x00HEAD\x00branch refs/heads/main\x00\x00worktree /r/linked\x00branch refs/heads/feat\x00locked\x00\x00worktree /r/gone\x00prunable gitdir file points to non-existent location\x00")
	if len(wt) != 3 || wt[0].branch != "main" || wt[0].locked || !wt[1].locked || wt[1].branch != "feat" || !wt[2].prunable || wt[2].branch != "HEAD" {
		t.Errorf("worktrees = %+v", wt)
	}

	log := parseLogLines("abc1234\x1fsubject line\x1fAuthor\x1f2024-01-01 10:00:00 +0800\x1fabc1234567890\x1fHEAD -> main\x1fp1 p2\n")
	if len(log) != 1 || log[0].Hash != "abc1234" || log[0].HashFull != "abc1234567890" || log[0].Refs != "HEAD -> main" || strings.Join(log[0].Parents, ",") != "p1,p2" || log[0].Author != "Author" {
		t.Errorf("log = %+v", log)
	}
	if empty := parseLogLines(""); len(empty) != 0 {
		t.Errorf("空 log 应是空表（JSON 里要是 []）")
	}

	hash := strings.Repeat("ab", 20)
	blame := parseBlamePorcelain(hash + " 1 1 2\nauthor Bob\nauthor-time 1700000000\nauthor-tz +0800\nsummary hi\n\tline1\n" + hash + " 2 2\n\tline2\n")
	if len(blame) != 2 || blame[0].Author != "Bob" || blame[1].Line != 2 || blame[1].Summary != "hi" || !strings.HasSuffix(blame[0].Date, "+08:00") || !strings.Contains(blame[0].Date, "T") {
		t.Errorf("blame = %+v", blame)
	}
}

func TestByteRangeOf(t *testing.T) {
	cases := []struct {
		header           string
		start, end, kind int64
	}{
		{"", 0, 0, 0}, {"bytes=0-", 0, 9, 1}, {"bytes=2-4", 2, 4, 1}, {"bytes=-3", 7, 9, 1},
		{"bytes=10-", 0, 0, 2}, {"bytes=5-2", 0, 0, 0}, {"bytes=0-1,3-4", 0, 0, 0}, {"bytes=-", 0, 0, 0},
	}
	for _, tc := range cases {
		start, end, kind := byteRangeOf(tc.header, 10)
		if start != tc.start || end != tc.end || kind != int(tc.kind) {
			t.Errorf("byteRangeOf(%q) = %d %d %d, want %d %d %d", tc.header, start, end, kind, tc.start, tc.end, tc.kind)
		}
	}
	if _, _, kind := byteRangeOf("bytes=0-", 0); kind != 2 {
		t.Errorf("空文件的 range 应满足不了")
	}
}

// 目录联接（junction）行删掉只是删链接：目标里的文件必须还在。
func TestRemoveJunctionOnlyRemovesLink(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("junction 是 Windows 形态")
	}
	base := t.TempDir()
	target := filepath.Join(base, "target")
	writeFile(t, filepath.Join(target, "keep.txt"), "keep")
	link := filepath.Join(base, "link")
	if out, err := exec.Command("cmd", "/c", "mklink", "/J", link, target).CombinedOutput(); err != nil {
		t.Skipf("mklink /J 不可用: %v %s", err, out)
	}
	h := newTestHost(t, stubGit)
	h.SetSessionRoot("s", base)
	if r := call(t, h, "fs.remove", map[string]any{"sessionId": "s", "path": link}); r.status != http.StatusOK {
		t.Fatalf("remove = %d %s", r.status, r.raw)
	}
	if raw, err := os.ReadFile(filepath.Join(target, "keep.txt")); err != nil || string(raw) != "keep" {
		t.Fatalf("删链接行递归进了目标：%q %v", raw, err)
	}
	if _, err := os.Lstat(link); !os.IsNotExist(err) {
		t.Fatalf("链接本身没删掉：%v", err)
	}
}
