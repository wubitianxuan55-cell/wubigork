package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"testing"
)

// reasoningReplayReq 构造一条带推理的工具调用历史（assistant 推理 + tool_calls → tool 结果）。
func reasoningReplayReq() *ChatRequest {
	return &ChatRequest{
		Model: "m",
		Messages: []ChatMessage{
			{Role: "user", Content: "查一下"},
			{Role: "assistant", Content: "", ReasoningContent: "先查再答", ToolCalls: []ChatToolCall{{ID: "c1", Type: "function", Function: ChatToolFunction{Name: "ls", Arguments: "{}"}}}},
			{Role: "tool", ToolCallID: "c1", Name: "ls", Content: "ok"},
		},
	}
}

// TestBodyForMarshal_ReplayEngines：DeepSeek/GLM 原样上送 reasoning_content。
func TestBodyForMarshal_ReplayEngines(t *testing.T) {
	for _, eng := range []string{"deepseek", "glm"} {
		req := reasoningReplayReq()
		got := bodyForMarshal(req, eng)
		if got != req {
			t.Errorf("%s: 应回传原请求本身（浅拷贝也没必要）", eng)
		}
		b, err := json.Marshal(got)
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Contains(b, []byte(`"reasoning_content":"先查再答"`)) {
			t.Errorf("%s: 线上体缺 reasoning_content: %s", eng, b)
		}
	}
}

// TestBodyForMarshal_OtherEngines：非回传引擎剥掉字段，且不动原请求（故障转移
// 换到 DeepSeek 时原字段还在）。
func TestBodyForMarshal_OtherEngines(t *testing.T) {
	for _, eng := range []string{"xai", "herdsman", "strata", "llama", "whirl", "opencode-go", ""} {
		req := reasoningReplayReq()
		got := bodyForMarshal(req, eng)
		if got == req {
			t.Errorf("%q: 带推理的消息应返回剥字段的副本", eng)
			continue
		}
		for i := range got.Messages {
			if got.Messages[i].ReasoningContent != "" {
				t.Errorf("%q: 副本消息 %d 仍带 reasoning_content", eng, i)
			}
		}
		if got.Messages[1].ReasoningContent == "" && req.Messages[1].ReasoningContent != "先查再答" {
			t.Errorf("%q: 原请求被改动", eng)
		}
		if len(got.Messages[1].ToolCalls) != 1 || got.Messages[2].Content != "ok" {
			t.Errorf("%q: 副本其余字段走样: %+v", eng, got.Messages)
		}
		b, _ := json.Marshal(got)
		if bytes.Contains(b, []byte("reasoning_content")) {
			t.Errorf("%q: 线上体不应出现 reasoning_content: %s", eng, b)
		}
	}
}

// TestBodyForMarshal_NoReasoning：消息没带推理时不做拷贝。
func TestBodyForMarshal_NoReasoning(t *testing.T) {
	req := &ChatRequest{Messages: []ChatMessage{{Role: "user", Content: "hi"}}}
	if bodyForMarshal(req, "xai") != req {
		t.Error("无推理消息应原样返回")
	}
	if bodyForMarshal(nil, "xai") != nil {
		t.Error("nil 请求应原样返回")
	}
}

// TestChatMessageMarshal_ReasoningKey：无推理路径字节不变；有推理时键在末尾。
func TestChatMessageMarshal_ReasoningKey(t *testing.T) {
	b, _ := json.Marshal(ChatMessage{Role: "tool", ToolCallID: "c1", Name: "ls", Content: "ok"})
	if string(b) != `{"role":"tool","content":"ok","tool_call_id":"c1","name":"ls"}` {
		t.Errorf("无推理序列化变了: %s", b)
	}
	b, _ = json.Marshal(ChatMessage{Role: "assistant", Content: "", ReasoningContent: "想一想"})
	if string(b) != `{"role":"assistant","content":"","reasoning_content":"想一想"}` {
		t.Errorf("推理键应以 omitempty 出现在末尾: %s", b)
	}
}

// TestChatStream_WireStripsReasoningForNonReplayEngine：走真实 ChatStream 漏斗
// （测试客户端是 xAI 路径），线上体不带 reasoning_content，原请求不动。
func TestChatStream_WireStripsReasoningForNonReplayEngine(t *testing.T) {
	var got []byte
	c, _ := newTestClient(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got, _ = io.ReadAll(r.Body)
		w.Header().Set("Content-Type", "text/event-stream")
		w.Write([]byte("data: {\"choices\":[{\"index\":0,\"delta\":{\"content\":\"ok\"},\"finish_reason\":\"stop\"}]}" + "\n\n"))
		w.Write([]byte("data: [DONE]\n\n"))
	}))
	req := reasoningReplayReq()
	req.Model = "grok-4.20"
	for ch := range func() <-chan SSEChunk {
		chunks, err := c.ChatStream(context.Background(), req)
		if err != nil {
			t.Fatalf("ChatStream: %v", err)
		}
		return chunks
	}() {
		if ch.Error != "" {
			t.Fatalf("stream error: %s", ch.Error)
		}
	}
	if bytes.Contains(got, []byte("reasoning_content")) {
		t.Fatalf("非回传引擎线上体不应带 reasoning_content: %s", got)
	}
	if req.Messages[1].ReasoningContent != "先查再答" {
		t.Fatalf("原请求的 reasoning_content 被改动")
	}
}
