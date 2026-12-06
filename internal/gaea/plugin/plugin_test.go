package plugin

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"
)

// TestStdioEndToEnd drives a real subprocess (this test binary re-invoked in
// helper mode) through the full MCP handshake and a tool call, exercising
// StartAvailable, tools/list, and tools/call over stdio JSON-RPC.
func TestStdioEndToEnd(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	spec := Spec{
		Name:    "mock",
		Command: os.Args[0],
		Args:    []string{"-test.run=TestHelperProcess", "--"},
		Env:     map[string]string{"GO_WANT_HELPER_PROCESS": "1"},
	}

	host, tools := StartAvailable(ctx, []Spec{spec})
	defer host.Close()
	if f := host.Failures(); len(f) != 0 {
		t.Fatalf("StartAvailable: %+v", f)
	}

	if len(tools) != 2 {
		t.Fatalf("want 2 tools, got %d", len(tools))
	}
	if got := tools[0].Name(); got != "mcp__mock__echo" {
		t.Fatalf("tool name: want mcp__mock__echo, got %q", got)
	}
	if got, want := string(tools[0].Schema()), `{"properties":{"msg":{}},"required":["msg","z"],"type":"object"}`; got != want {
		t.Fatalf("tool schema = %s, want %s", got, want)
	}

	out, err := tools[0].Execute(ctx, json.RawMessage(`{"msg":"hi"}`))
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if out != "echo: hi" {
		t.Fatalf("result: want %q, got %q", "echo: hi", out)
	}
}

// TestStartAvailableStdioSurvivesStartup 钉住一条回归：经生产启动路径连上的 stdio
// 服务器，在启动函数返回之后必须还活着。2026-11-17 起 startWithDeadline 把子进程
// 绑在启动超时上下文上，函数一返回子进程就被杀——工具列得出来、调用即
// 「read: context canceled」。旧测试走的是死入口 StartAll（绑长命 ctx），没照到。
func TestStartAvailableStdioSurvivesStartup(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	spec := Spec{
		Name:    "mock",
		Command: os.Args[0],
		Args:    []string{"-test.run=TestHelperProcess", "--"},
		Env:     map[string]string{"GO_WANT_HELPER_PROCESS": "1"},
	}
	host, tools := StartAvailable(ctx, []Spec{spec})
	defer host.Close()
	if f := host.Failures(); len(f) != 0 {
		t.Fatalf("StartAvailable: %+v", f)
	}
	// 杀进程是异步的（exec 的看门狗协程），刚返回那一下未必已落地：持续调 2 秒，
	// 中途任何一次失败都算没活过启动。
	deadline := time.Now().Add(2 * time.Second)
	for i := 0; ; i++ {
		out, err := tools[0].Execute(ctx, json.RawMessage(`{"msg":"still-alive"}`))
		if err != nil {
			t.Fatalf("第 %d 次调用：stdio 插件没能活过启动：%v", i+1, err)
		}
		if out != "echo: still-alive" {
			t.Fatalf("result = %q", out)
		}
		if time.Now().After(deadline) {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
}

func TestStartAvailableKeepsGoodServers(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	good := Spec{
		Name:    "good",
		Command: os.Args[0],
		Args:    []string{"-test.run=TestHelperProcess", "--"},
		Env:     map[string]string{"GO_WANT_HELPER_PROCESS": "1"},
	}
	bad := Spec{Name: "bad", Command: "gaea-missing-mcp-binary"}

	host, tools := StartAvailable(ctx, []Spec{bad, good})
	defer host.Close()

	if len(tools) != 2 {
		t.Fatalf("want tools from the good server, got %d", len(tools))
	}
	if got := host.ServerNames(); len(got) != 1 || got[0] != "good" {
		t.Fatalf("connected servers = %v, want [good]", got)
	}
	failures := host.Failures()
	if len(failures) != 1 || failures[0].Name != "bad" {
		t.Fatalf("failures = %+v, want bad", failures)
	}
}

func TestStdioFailureCapturesStderr(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	host, _ := StartAvailable(ctx, []Spec{{
		Name:    "stderr",
		Command: os.Args[0],
		Args:    []string{"-test.run=TestHelperProcess", "--"},
		Env:     map[string]string{"GO_WANT_HELPER_STDERR_EXIT": "1"},
	}})
	defer host.Close()

	failures := host.Failures()
	if len(failures) != 1 {
		t.Fatalf("failures = %+v, want one", failures)
	}
	if !strings.Contains(failures[0].Error, "helper stderr boom") {
		t.Fatalf("failure should include stderr, got %q", failures[0].Error)
	}
}

// TestHelperProcess is not a real test; it acts as a minimal MCP stdio server
// when invoked by TestStdioEndToEnd. It exits before the test framework can
// print to stdout, keeping the JSON-RPC channel clean.
func TestHelperProcess(t *testing.T) {
	if os.Getenv("GO_WANT_HELPER_STDERR_EXIT") == "1" {
		os.Stderr.WriteString("helper stderr boom\n")
		os.Exit(2)
	}
	if os.Getenv("GO_WANT_HELPER_PROCESS") != "1" {
		return
	}
	defer os.Exit(0)

	in := bufio.NewReader(os.Stdin)
	for {
		line, err := in.ReadBytes('\n')
		if err != nil {
			return
		}
		line = bytes.TrimSpace(line)
		if len(line) == 0 {
			continue
		}

		var req struct {
			ID     *int            `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if err := json.Unmarshal(line, &req); err != nil {
			continue
		}
		if req.ID == nil {
			continue // notification: no response
		}

		var result any
		switch req.Method {
		case "initialize":
			result = map[string]any{
				"protocolVersion": protocolVersion,
				"serverInfo":      map[string]any{"name": "mock", "version": "0"},
			}
		case "tools/list":
			result = map[string]any{"tools": []map[string]any{{
				"name":        "zed",
				"description": "Sorted after echo.",
				"inputSchema": map[string]any{"type": "object"},
			}, {
				"name":        "echo",
				"description": "Echo back the message.",
				"inputSchema": map[string]any{
					"type":       "object",
					"properties": map[string]any{"msg": map[string]any{"type": "string"}},
					"required":   []string{"z", "msg"},
				},
			}}}
		case "tools/call":
			var p struct {
				Arguments struct {
					Msg string `json:"msg"`
				} `json:"arguments"`
			}
			_ = json.Unmarshal(req.Params, &p)
			result = map[string]any{"content": []map[string]any{
				{"type": "text", "text": "echo: " + p.Arguments.Msg},
			}}
		}

		resp := map[string]any{"jsonrpc": "2.0", "id": *req.ID, "result": result}
		b, _ := json.Marshal(resp)
		os.Stdout.Write(append(b, '\n'))
	}
}

// TestHelperHangProcess 是 StartAvailable 超时测试的挂死子进程（永不写
// stdio，spawn+initialize 永不完成）。
func TestHelperHangProcess(t *testing.T) {
	if os.Getenv("GO_WANT_HANG_PROCESS") != "1" {
		return
	}
	// sleep 循环保持进程存活——select{} 会触发 Go 死锁检测器把子进程
	// 自己杀掉（EOF 而非超时路径）。
	for {
		time.Sleep(time.Hour)
	}
}

// 刀G v4.251（普查二遍#4）：挂死的 MCP server 不得无限期卡住会话装配——
// StartAvailable 必须在连接上限内返回、如实记失败；并行语义下好 server
// 不受坏 server 拖累照常连上。
func TestStartAvailableTimesOutHungServer(t *testing.T) {
	old := mcpConnectTimeout
	mcpConnectTimeout = 2 * time.Second
	defer func() { mcpConnectTimeout = old }()

	hangSpec := func(name string) Spec {
		return Spec{
			Name:    name,
			Command: os.Args[0],
			Args:    []string{"-test.run=TestHelperHangProcess", "--"},
			Env:     map[string]string{"GO_WANT_HANG_PROCESS": "1"},
		}
	}
	good := Spec{
		Name:    "good",
		Command: os.Args[0],
		Args:    []string{"-test.run=TestHelperProcess", "--"},
		Env:     map[string]string{"GO_WANT_HELPER_PROCESS": "1"},
	}

	// 两个挂死 server + 一个好 server：并行=约一个超时（2s），
	// 串行=两个超时+好 server 连接（>4s）——耗时上界即并行性守卫。
	start := time.Now()
	host, tools := StartAvailable(context.Background(), []Spec{hangSpec("hang1"), hangSpec("hang2"), good})
	elapsed := time.Since(start)
	defer host.Close()

	if elapsed > 3500*time.Millisecond {
		t.Fatalf("StartAvailable 耗时 %s，超时或并行性失效", elapsed)
	}
	if len(tools) != 2 {
		t.Fatalf("tools = %d, want 2（好 server 应照常连上）", len(tools))
	}
	failed := map[string]bool{}
	for _, f := range host.Failures() {
		failed[f.Name] = true
		if !strings.Contains(f.Error, "timeout") {
			t.Fatalf("failure %q error = %q, want timeout", f.Name, f.Error)
		}
	}
	if !failed["hang1"] || !failed["hang2"] || len(failed) != 2 {
		t.Fatalf("failures = %v, want [hang1 hang2]", failed)
	}
}
