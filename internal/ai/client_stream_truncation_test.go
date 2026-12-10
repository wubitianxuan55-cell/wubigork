package ai

// client_stream_truncation_test.go — 截断可见化（fb-wenxue-1210 #2）：
// finish_reason=length 收尾时累积中的工具调用必须 flush 进最终 Done 块，
// 不再静默丢弃（此前残缺 args 直接消失，模型看不到任何失败信号）。

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gaea/gaea/internal/modelengine"
)

// TestChatStreamFlushesPendingToolCallsOnLengthFinish 长参数被输出上限截断的
// 实弹形态：工具调用 args 半截 + finish_reason=length → 最终块带 ToolCalls。
func TestChatStreamFlushesPendingToolCallsOnLengthFinish(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		// 工具调用 delta：name + 前半段 args（合法 JSON 的开头）。
		_, _ = w.Write([]byte("data: {\"choices\":[{\"index\":0,\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_1\",\"type\":\"function\",\"function\":{\"name\":\"write_file\",\"arguments\":\"{\\\"path\\\":\\\"051.md\\\",\\\"content\\\":\\\"\"}}]}}]}\n\n"))
		// args 后半段 + length 收尾（旧代码在此分支丢弃 pending）。
		_, _ = w.Write([]byte("data: {\"choices\":[{\"index\":0,\"delta\":{\"tool_calls\":[{\"index\":0,\"function\":{\"arguments\":\"很长很长的中文正文被截断\"}}],\"finish_reason\":\"length\"}}]}\n\n"))
	}))
	t.Cleanup(srv.Close)

	mgr := modelengine.NewManager("", "")
	if err := mgr.SaveEngine(modelengine.EngineConfig{ID: "herdsman", BaseURL: srv.URL + "/v1", Enabled: true}); err != nil {
		t.Fatalf("SaveEngine: %v", err)
	}
	c, _ := newTestClient(t, http.NotFoundHandler())
	c.SetEngineManager(mgr)

	chunks, cancel, err := c.ChatStreamChunks(context.Background(), "", "sys", "hi", ChatSimpleOptions{EngineID: "herdsman"})
	if err != nil {
		t.Fatalf("ChatStreamChunks: %v", err)
	}
	var last *SSEChunk
	for ch := range chunks {
		if ch.Error != "" {
			t.Fatalf("stream error: %s", ch.Error)
		}
		cc := ch
		last = &cc
	}
	cancel()
	if last == nil {
		t.Fatal("无任何 chunk")
	}
	if len(last.ToolCalls) != 1 {
		t.Fatalf("finish=length 应 flush 累积中的工具调用，最终块 ToolCalls=%+v", last.ToolCalls)
	}
	if last.ToolCalls[0].Function.Name != "write_file" {
		t.Fatalf("工具名应保留，got %q", last.ToolCalls[0].Function.Name)
	}
	if !strings.Contains(last.ToolCalls[0].Function.Arguments, "很长很长的中文正文被截断") {
		t.Fatalf("截断的 args 应原样带出供执行面报残缺 JSON，got %q", last.ToolCalls[0].Function.Arguments)
	}
}
