package sidebarhost

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

type stubModelService struct {
	mu        sync.Mutex
	generated string
	calls     int
	system    string
	user      string
}

func (s *stubModelService) Catalog(context.Context) GitModelCatalog {
	return GitModelCatalog{
		LLM: true,
		Providers: []GitModelProvider{{
			Provider: "demo",
			Name:     "Demo",
			Models:   []GitModelInfo{{ID: "m1", Name: "Model One"}},
		}},
	}
}

func (s *stubModelService) Current(string) (GitModelRoute, bool) {
	return GitModelRoute{Provider: "demo", Model: "m1"}, true
}

func (s *stubModelService) GenerateCommitMessage(
	_ context.Context,
	_ GitModelRoute,
	system string,
	user string,
) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.calls++
	s.system = system
	s.user = user
	return s.generated, nil
}

func waitArchiveReady(t *testing.T, h *Host, id string) map[string]any {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		status := value(t, call(t, h, "archive.status", map[string]any{"sessionId": "s", "id": id}))
		if status["state"] == "ready" || status["state"] == "error" {
			return status
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("archive build did not finish")
	return nil
}

func TestArchiveBuildStatusDownloadAndFence(t *testing.T) {
	h, root := setupWorkspace(t)
	writeFile(t, filepath.Join(root, "sub", "中文.txt"), "内容")

	built := value(t, call(t, h, "archive.build", map[string]any{
		"sessionId": "s",
		"paths":     []string{"a.txt", "sub"},
		"name":      "导出.zip",
	}))
	if built["name"] != "导出.zip" || built["entries"] != float64(3) {
		t.Fatalf("archive.build = %v", built)
	}
	id, _ := built["id"].(string)
	status := waitArchiveReady(t, h, id)
	if status["state"] != "ready" || status["bytes"].(float64) <= 0 {
		t.Fatalf("archive.status = %v", status)
	}

	download := do(t, h, http.MethodGet, "/sidebar/archive?sessionId=s&id="+id, "", nil)
	if download.status != http.StatusOK || download.header.Get("Content-Type") != "application/zip" {
		t.Fatalf("archive download = %d %v", download.status, download.header)
	}
	reader, err := zip.NewReader(bytes.NewReader(download.raw), int64(len(download.raw)))
	if err != nil {
		t.Fatalf("zip.NewReader: %v", err)
	}
	names := map[string]bool{}
	for _, file := range reader.File {
		names[file.Name] = true
	}
	for _, want := range []string{"a.txt", "sub/c.txt", "sub/中文.txt"} {
		if !names[want] {
			t.Errorf("archive missing %q: %v", want, names)
		}
	}
	if again := do(t, h, http.MethodGet, "/sidebar/archive?sessionId=s&id="+id, "", nil); again.status != http.StatusNotFound {
		t.Errorf("download-once = %d %s", again.status, again.raw)
	}

	outside := filepath.Join(t.TempDir(), "outside.txt")
	writeFile(t, outside, "secret")
	if r := call(t, h, "archive.build", map[string]any{
		"sessionId": "s", "paths": []string{outside}, "name": "x",
	}); r.status != http.StatusForbidden || code(t, r) != "forbidden" {
		t.Errorf("outside archive = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "archive.build", map[string]any{
		"sessionId": "s", "paths": []string{"missing"}, "name": "x",
	}); code(t, r) != "fs-error" {
		t.Errorf("missing archive path = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "archive.build", map[string]any{
		"sessionId": "s", "paths": []string{"a.txt"}, "name": "../escape",
	}); code(t, r) != "bad-request" {
		t.Errorf("archive name traversal = %d %s", r.status, r.raw)
	}
}

func TestGitModelsCommitModelAndExternalOpen(t *testing.T) {
	h, root := setupWorkspace(t)
	models := &stubModelService{generated: "feat: 完成右栏小方法"}
	h.opts.Models = models
	var openedAction, openedTarget string
	h.opts.External = func(action, target string) error {
		openedAction, openedTarget = action, target
		return nil
	}

	catalog := value(t, call(t, h, "git.models", map[string]any{"sessionId": "s"}))
	if catalog["llm"] != true || len(catalog["providers"].([]any)) != 1 || len(catalog["recent"].([]any)) != 1 {
		t.Fatalf("git.models = %v", catalog)
	}
	route := value(t, call(t, h, "git.commit-model", map[string]any{"sessionId": "s"}))
	if route["pinned"] != false || route["route"].(map[string]any)["model"] != "m1" {
		t.Fatalf("git.commit-model = %v", route)
	}
	if got := value(t, call(t, h, "open.external", map[string]any{"action": "reveal", "path": filepath.Join(root, "a.txt")})); got["started"] != true {
		t.Fatalf("open.external reveal = %v", got)
	}
	if openedAction != "reveal" || openedTarget != filepath.Join(root, "a.txt") {
		t.Errorf("external opener = %q %q", openedAction, openedTarget)
	}
	if r := call(t, h, "open.external", map[string]any{"action": "reveal", "path": "a.txt"}); code(t, r) != "fs-error" {
		t.Errorf("relative reveal = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "open.external", map[string]any{"action": "url", "url": "https://example.com"}); code(t, r) != "bad-request" {
		t.Errorf("unsafe URL = %d %s", r.status, r.raw)
	}
	if r := call(t, h, "open.external", map[string]any{"action": "url", "url": "vscode://file/a\nb"}); code(t, r) != "bad-request" {
		t.Errorf("control-char URL = %d %s", r.status, r.raw)
	}
	if got := value(t, call(t, h, "open.external", map[string]any{"action": "url", "url": "vscode://file/C:/work/a.txt"})); got["started"] != true {
		t.Fatalf("open.external URL = %v", got)
	}
}

func TestGitSuggestMessagePromptAndCleanup(t *testing.T) {
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "changed.txt"), "hello")
	models := &stubModelService{generated: "```\nfix: 修正右侧面板\n```\n"}
	git := func(_ string, _ GitKind, args []string) (string, error) {
		joined := strings.Join(args, " ")
		switch {
		case strings.Contains(joined, "rev-parse --show-toplevel"):
			return root + "\n", nil
		case strings.Contains(joined, "status --porcelain=v2"):
			return "1 .M N... 100644 100644 100644 abc abc changed.txt\x00", nil
		case strings.Contains(joined, " diff "):
			return "diff --git a/changed.txt b/changed.txt\n+hello\n", nil
		default:
			return "", nil
		}
	}
	h := newTestHost(t, git)
	h.SetSessionRoot("s", root)
	h.opts.Models = models

	got := value(t, call(t, h, "git.suggest-message", map[string]any{
		"sessionId": "s", "language": "zh",
	}))
	if got["message"] != "fix: 修正右侧面板" || got["provider"] != "demo" || got["model"] != "m1" {
		t.Fatalf("suggest = %v", got)
	}
	models.mu.Lock()
	defer models.mu.Unlock()
	if models.calls != 1 || !strings.Contains(models.system, "Conventional Commits") || !strings.Contains(models.user, "changed.txt") {
		t.Errorf("model prompt = calls:%d system:%q user:%q", models.calls, models.system, models.user)
	}
}

func TestArchiveTempFilesRemovedOnClose(t *testing.T) {
	h, _ := setupWorkspace(t)
	built := value(t, call(t, h, "archive.build", map[string]any{
		"sessionId": "s", "paths": []string{"a.txt"}, "name": "close-test",
	}))
	id := built["id"].(string)
	if status := waitArchiveReady(t, h, id); status["state"] != "ready" {
		t.Fatalf("archive not ready: %v", status)
	}
	task, ok := h.archives.get("s", id)
	if !ok {
		t.Fatal("archive task missing")
	}
	if err := h.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(task.path); !os.IsNotExist(err) {
		t.Errorf("archive temp file survived Close: %v", err)
	}
}

func TestSubagentsLiveRootRowAndQueuedMember(t *testing.T) {
	h, _ := setupWorkspace(t)
	liveRows := func(t *testing.T) map[string]any {
		t.Helper()
		live := value(t, call(t, h, "subagents.live", map[string]any{"rootSessionId": "s"}))
		rows, _ := live["live"].(map[string]any)
		return rows
	}
	push := func(t *testing.T, payload string) {
		t.Helper()
		if err := h.SetSessionSubagents("s", payload); err != nil {
			t.Fatal(err)
		}
	}

	push(t, `{"members":[{"id":"sa_q","name":"等槽的","status":"queued","task":"整理引文"}],
		"root":{"status":"running","lastText":"先把目录读一遍","lastTool":"read_file: D:/图/基础平面图.dwg","toolRunning":true}}`)
	rows := liveRows(t)
	// 根的行不带 running：上游按会话清单判定根的运行态（宿主无法给根分类）。
	rootRow, _ := rows["s"].(map[string]any)
	if _, has := rootRow["running"]; has {
		t.Errorf("root row carries running: %v", rootRow)
	}
	if rootRow["text"] != "先把目录读一遍" {
		t.Errorf("root text = %v", rootRow["text"])
	}
	rootSummary, _ := rootRow["summary"].(map[string]any)
	if rootSummary["running"] != "tools" || rootSummary["runningDetail"] != "read_file: D:/图/基础平面图.dwg" || rootSummary["preparing"] != nil {
		t.Errorf("root summary = %v", rootSummary)
	}
	// 排队中的成员：按运行中 · 准备中报（如实报「没在跑」会在任务树上显示成已完成）。
	// 它还没有任何输出，所以不带 text。
	queued, _ := rows["sa_q"].(map[string]any)
	queuedSummary, _ := queued["summary"].(map[string]any)
	if queued["running"] != true || queuedSummary["preparing"] != true || queued["text"] != nil {
		t.Errorf("queued member live = %v", queued)
	}

	// 工具跑完、主会话在写回复：状态条回到「准备中」。
	push(t, `{"members":[],"root":{"status":"running","lastText":"先说结论","lastTool":"read_file: x.dwg","toolRunning":false}}`)
	rootRow, _ = liveRows(t)["s"].(map[string]any)
	rootSummary, _ = rootRow["summary"].(map[string]any)
	if rootSummary["preparing"] != true {
		t.Errorf("root summary without a tool in flight = %v", rootSummary)
	}
	// 主会话停了：没有状态条，只留最后一段回复。
	push(t, `{"members":[],"root":{"status":"idle","lastText":"结论如下"}}`)
	rootRow, _ = liveRows(t)["s"].(map[string]any)
	if rootRow["summary"] != nil || rootRow["text"] != "结论如下" {
		t.Errorf("idle root row = %v", rootRow)
	}
	// 不带 root = 清掉上一次登记的根。
	push(t, `{"members":[]}`)
	if rootRow, _ = liveRows(t)["s"].(map[string]any); len(rootRow) != 0 {
		t.Errorf("root row should be cleared, got %v", rootRow)
	}
}

func TestSubagentsLiveAndLocatePush(t *testing.T) {
	h, root := setupWorkspace(t)
	if err := h.SetSessionSubagents("s", `{"members":[
		{"id":"sa_parent","name":"父代理","status":"completed","task":"梳理章节"},
		{"id":"sa_child","name":"子代理","status":"running","task":"校验时间线","parentId":"sa_parent","lastText":"正在核对","lastTool":"read_file","lastTs":1700000000}
	]}`); err != nil {
		t.Fatal(err)
	}
	live := value(t, call(t, h, "subagents.live", map[string]any{"rootSessionId": "s"}))
	rows, _ := live["live"].(map[string]any)
	if rows["s"] == nil || rows["sa_parent"] == nil || rows["sa_child"] == nil {
		t.Fatalf("subagents.live rows = %v", rows)
	}
	child := rows["sa_child"].(map[string]any)
	if child["running"] != true || child["text"] != "正在核对" || child["lastEventTime"] != float64(1700000000000) {
		t.Errorf("child live = %v", child)
	}
	summary := child["summary"].(map[string]any)
	if summary["running"] != "tools" || summary["runningDetail"] != "read_file" {
		t.Errorf("child summary = %v", summary)
	}

	if err := h.PushAgentOpenForSession("s", "locate", "sub/c.txt", ""); err != nil {
		t.Fatal(err)
	}
	_, backlog, detach := h.agentOpens.attach("s")
	defer detach()
	if len(backlog) != 1 {
		t.Fatalf("agent-open backlog = %d", len(backlog))
	}
	var request map[string]any
	if err := json.Unmarshal(backlog[0], &request); err != nil {
		t.Fatal(err)
	}
	if request["kind"] != "folder" || request["target"] != filepath.Join(root, "sub") || request["title"] != "sub" {
		t.Errorf("locate request = %v", request)
	}
	if err := h.PushAgentOpenForSession("s", "locate", filepath.Join(root, "missing"), ""); err == nil {
		t.Error("missing locate target should fail")
	}
}
