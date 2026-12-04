package ai

// client_llama_thinking_test.go — 自管 llama 的思考通道测试（2026-11-11 实测
// 口径的契约钉）：服务级 --reasoning off 下唯一可覆盖通道是
// chat_template_kwargs.enable_thinking=true（顶层字段无效）；关思考零字段
// （缺省路径不变）；开思考必同批预算守护。

import (
	"testing"
)

func TestLlama_ThinkingExplicitOnViaCTKOnly(t *testing.T) {
	c, _ := newStrataTestClient(t)

	req := c.prepareStreamRequest("qwen35", nil, ChatSimpleOptions{EngineID: "llama", EnableThinking: true})
	if v, ok := req.ChatTemplateKwargs["enable_thinking"].(bool); !ok || !v {
		t.Errorf("llama 显式开思考应传 ctk enable_thinking=true，got %v", req.ChatTemplateKwargs)
	}
	if req.EnableThinking != nil {
		t.Errorf("llama 不应发顶层 enable_thinking（b12110 实测无效），got %v", *req.EnableThinking)
	}
	if req.MaxTokens < minThinkingBudget {
		t.Errorf("llama 开思考预算应被守护抬到 %d，got %d", minThinkingBudget, req.MaxTokens)
	}

	// 显式关压过显式开（UI 互斥传参，但 API 语义上关优先——不发任何字段）
	req = c.prepareStreamRequest("qwen35", nil, ChatSimpleOptions{EngineID: "llama", EnableThinking: true, DisableThinking: true})
	if _, ok := req.ChatTemplateKwargs["enable_thinking"]; ok {
		t.Errorf("llama DisableThinking 优先：不应发 ctk，got %v", req.ChatTemplateKwargs)
	}
}

func TestLlama_ThinkingDefaultOff_KeepsBudget(t *testing.T) {
	c, _ := newStrataTestClient(t)

	// 未表态：不发思考字段（服务级 --reasoning off 兜底），预算原样保留
	//（不享受守护——llama 缺省无思考，小预算是调用方自己的选择）。
	req := c.prepareStreamRequest("qwen35", nil, ChatSimpleOptions{EngineID: "llama", MaxTokens: 300})
	if _, ok := req.ChatTemplateKwargs["enable_thinking"]; ok {
		t.Errorf("llama 缺省不应发思考字段，got %v", req.ChatTemplateKwargs)
	}
	if req.MaxTokens != 300 {
		t.Errorf("llama 缺省预算应原样 300，got %d", req.MaxTokens)
	}

	// 显式关：同样零字段
	req = c.prepareStreamRequest("qwen35", nil, ChatSimpleOptions{EngineID: "llama", DisableThinking: true, MaxTokens: 160})
	if _, ok := req.ChatTemplateKwargs["enable_thinking"]; ok {
		t.Errorf("llama 显式关不应发思考字段，got %v", req.ChatTemplateKwargs)
	}
	if req.MaxTokens != 160 {
		t.Errorf("llama 关思考预算应原样 160，got %d", req.MaxTokens)
	}
}

// TestLlamaQwen4_ThinkingNativeDefaultOn Qwen4 思考原生契约（2026-12-04 接入）：
// 缺省开思考（官方模板缺省 effort=high）+ 官方思考采样套件 + 预算守护。
func TestLlamaQwen4_ThinkingNativeDefaultOn(t *testing.T) {
	c, _ := newStrataTestClient(t)

	// 未表态 → 缺省开思考（ctk 通道）+ 思考套件采样 + 预算守护
	req := c.prepareStreamRequest("qwen4", nil, ChatSimpleOptions{EngineID: "llama", MaxTokens: 300})
	if v, ok := req.ChatTemplateKwargs["enable_thinking"].(bool); !ok || !v {
		t.Errorf("qwen4 未表态应缺省开思考（ctk true），got %v", req.ChatTemplateKwargs)
	}
	if req.Temperature != 1.0 || req.TopP != 0.95 || req.TopK != 20 {
		t.Errorf("qwen4 思考套件采样 = (%v,%v,%v), want (1.0,0.95,20)", req.Temperature, req.TopP, req.TopK)
	}
	if req.PresencePenalty != 0 {
		t.Errorf("qwen4 思考轮不应带 presence penalty, got %v", req.PresencePenalty)
	}
	if req.MaxTokens < minThinkingBudget {
		t.Errorf("qwen4 开思考预算应被守护抬到 %d，got %d", minThinkingBudget, req.MaxTokens)
	}

	// 显式开：同缺省态
	req = c.prepareStreamRequest("qwen4", nil, ChatSimpleOptions{EngineID: "llama", EnableThinking: true})
	if v, ok := req.ChatTemplateKwargs["enable_thinking"].(bool); !ok || !v {
		t.Errorf("qwen4 显式开思考应传 ctk true，got %v", req.ChatTemplateKwargs)
	}
	if req.Temperature != 1.0 {
		t.Errorf("qwen4 显式开采样应随思考套件 1.0，got %v", req.Temperature)
	}
}

// TestLlamaQwen4_DisableThinkingPairsNonThinkingSuite Qwen4 显式关思考：
// ctk=false + 官方非思考采样套件（temp=0.7/top_p=0.80/top_k=20/presence=1.5）
// + 预算不守护（思考关了，小预算是调用方自己的选择）。
func TestLlamaQwen4_DisableThinkingPairsNonThinkingSuite(t *testing.T) {
	c, _ := newStrataTestClient(t)

	req := c.prepareStreamRequest("qwen4", nil, ChatSimpleOptions{EngineID: "llama", DisableThinking: true, MaxTokens: 300})
	if v, ok := req.ChatTemplateKwargs["enable_thinking"].(bool); !ok || v {
		t.Errorf("qwen4 显式关应传 ctk enable_thinking=false，got %v", req.ChatTemplateKwargs)
	}
	if req.Temperature != 0.7 || req.TopP != 0.80 || req.TopK != 20 {
		t.Errorf("qwen4 非思考套件采样 = (%v,%v,%v), want (0.7,0.80,20)", req.Temperature, req.TopP, req.TopK)
	}
	if req.PresencePenalty != 1.5 {
		t.Errorf("qwen4 非思考轮应带 presence 1.5，got %v", req.PresencePenalty)
	}
	if req.MaxTokens != 300 {
		t.Errorf("qwen4 关思考预算应原样 300，got %d", req.MaxTokens)
	}
}

// TestLlamaQwen4_ExplicitSamplingWins 三态语义：调用方显式 Temperature/TopP
// 压过官方套件（通道不替调用方做判断）。
func TestLlamaQwen4_ExplicitSamplingWins(t *testing.T) {
	c, _ := newStrataTestClient(t)

	req := c.prepareStreamRequest("qwen4", nil, ChatSimpleOptions{
		EngineID: "llama", DisableThinking: true, Temperature: 0.2, TopP: 0.5,
	})
	if req.Temperature != 0.2 || req.TopP != 0.5 {
		t.Errorf("显式采样应压过套件 = (%v,%v), want (0.2,0.5)", req.Temperature, req.TopP)
	}
	// TopK/Presence 无调用方入口，仍按非思考套件
	if req.TopK != 20 || req.PresencePenalty != 1.5 {
		t.Errorf("TopK/Presence 应按套件 (20,1.5)，got (%d,%v)", req.TopK, req.PresencePenalty)
	}
}

// TestLlamaQwen4_AliasServedIdAlsoMatches served 别名（qwen4_35b_a3b）走同一分支。
func TestLlamaQwen4_AliasServedIdAlsoMatches(t *testing.T) {
	c, _ := newStrataTestClient(t)

	req := c.prepareStreamRequest("qwen4_35b_a3b", nil, ChatSimpleOptions{EngineID: "llama"})
	if v, ok := req.ChatTemplateKwargs["enable_thinking"].(bool); !ok || !v {
		t.Errorf("qwen4 别名模型应同享思考原生缺省，got %v", req.ChatTemplateKwargs)
	}
}
