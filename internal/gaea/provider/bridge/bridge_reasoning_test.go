package bridge

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// TestBridge_ReasoningRoundTrip 钉 2026-12-01 根修：assistant 消息的思考内容随请求
// 回传（ai.ChatMessage.ReasoningContent），不再在桥接层丢掉——DeepSeek/GLM 思考
// 模式的工具调用子轮次要求回传，不回传时新回合首个请求服务端会按「无推理」形态
// 重建整段会话（缓存全失效 + 丢弃上一回合的大块工具结果）。
func TestBridge_ReasoningRoundTrip(t *testing.T) {
	mc := &mockClient{chunks: []ai.SSEChunk{{Done: true}}}
	SetClient(mc)
	p := &Provider{name: "gaea", model: "deepseek-flash", engine: "deepseek", client: mc}

	_, err := p.Stream(context.Background(), provider.Request{
		Messages: []provider.Message{
			{Role: provider.RoleUser, Content: "测算"},
			{Role: provider.RoleAssistant, ReasoningContent: "先读清单再套定额", ToolCalls: []provider.ToolCall{{ID: "c1", Name: "ls", Arguments: "{}"}}},
			{Role: provider.RoleTool, ToolCallID: "c1", Name: "ls", Content: "ok"},
			{Role: provider.RoleAssistant, ReasoningContent: "收尾", Content: "完成"},
			{Role: provider.RoleUser, Content: "继续"},
		},
	})
	if err != nil {
		t.Fatalf("Stream: %v", err)
	}
	if mc.gotReq == nil {
		t.Fatal("client 未收到请求")
	}
	ms := mc.gotReq.Messages
	if len(ms) != 5 {
		t.Fatalf("messages = %d, want 5", len(ms))
	}
	if ms[1].ReasoningContent != "先读清单再套定额" {
		t.Errorf("assistant 工具调用消息应回传 reasoning_content，得 %q", ms[1].ReasoningContent)
	}
	if ms[3].ReasoningContent != "收尾" {
		t.Errorf("assistant 文本消息应回传 reasoning_content，得 %q", ms[3].ReasoningContent)
	}
	if ms[2].ReasoningContent != "" || ms[0].ReasoningContent != "" {
		t.Errorf("非 assistant 消息不应带 reasoning_content")
	}
	// 回传后线上体应含该键（DeepSeek 是回传引擎；是否上送由 ai.Client 按引擎决定）。
	b, err := json.Marshal(mc.gotReq)
	if err != nil {
		t.Fatal(err)
	}
	if want := `"reasoning_content":"先读清单再套定额"`; !contains(string(b), want) {
		t.Errorf("序列化后的请求应含 %s: %s", want, b)
	}
}

func contains(s, sub string) bool {
	return len(s) >= len(sub) && (func() bool {
		for i := 0; i+len(sub) <= len(s); i++ {
			if s[i:i+len(sub)] == sub {
				return true
			}
		}
		return false
	})()
}
