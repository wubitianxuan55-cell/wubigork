// Package bridge 实现 gaea provider.Provider 接口，通过 gaea 的 ai.LLMClient
// （模型引擎中心）驱动 gaea agent 引擎。这是 gaeaW 移植到 gaea 的模型适配层：
// gaeaW 自身的 openai/anthropic/xai 实现（模型引擎）不移植，统一走 gaea 模型中心。
package bridge

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// Provider 是 gaea provider.LLMProvider（seam 定义）的 gaea 模型中心实现。
// 注册 kind = "wubigrok"（provider.LLMKindWubigrok），是缺省 LLM 提供者。
type Provider struct {
	name    string
	model   string
	client  ai.LLMClient
	engine  string // 办公功能级引擎（空 = 由 ai.Client 按活跃引擎解析）
	feature string // 账目 feature 标签（7.1-2 A 线）："gaea"=主 agent（引擎未显式指定）；"office"=app 侧显式引擎的功能域调用
}

// _ 编译期断言：bridge Provider 满足 LLM seam 定义接口（Stream + Chat）。
var _ provider.LLMProvider = (*Provider)(nil)

// Name 返回 provider 实例名。
func (p *Provider) Name() string { return p.name }

// Chat 执行一次性（非流式）补全：聚合 Stream 的同一转换路径（ChatFromStream），
// 保证 Chat 与流式结果语义一致（思考链/工具调用/用量全部透传）。
func (p *Provider) Chat(ctx context.Context, req provider.Request) (*provider.Completion, error) {
	return provider.ChatFromStream(ctx, p, req)
}

// Stream 将 gaea 请求转发到 gaea 模型中心，并把流式响应转换为 gaea Chunk。
func (p *Provider) Stream(ctx context.Context, req provider.Request) (<-chan provider.Chunk, error) {
	creq := &ai.ChatRequest{
		Model:       p.model,
		Messages:    toChatMessages(req.Messages),
		Tools:       toChatTools(req.Tools),
		MaxTokens:   req.MaxTokens,
		Temperature: req.Temperature,
		EngineID:    p.engine,
		Feature:     p.feature,
		ConvID:      req.ConvID,
	}
	// Qwen3 等本地模型默认不输出推理；开启思考模式（enable_thinking +
	// chat_template_kwargs）后服务端才会流式下发 reasoning_content，
	// 前端据此显示思考链。
	switch p.engine {
	case "herdsman":
		t := true
		creq.EnableThinking = &t
		creq.ChatTemplateKwargs = map[string]any{"enable_thinking": true}
		// 测评（docs/2026-08-12-herdsman-models-evaluation-report.md §8.1/§9）：
		// 思考模式与正文共享 max_tokens，预算 <4096 时会出现「只有推理、无正文」。
		// 守护：显式指定过小预算时抬到 4096（常量单一来源在 ai 包，见
		// ClampThinkingMaxTokens——此前此处与 client_chat.go 各写一遍 4096）。
		creq.MaxTokens = ai.ClampThinkingMaxTokens(creq.MaxTokens)
	case "strata", "tianxuan":
		// Strata 与天璇引擎（gufo）：思考原生引擎，服务端默认开思考，办公
		// 智能体的多轮工具循环同样吃这份共享预算——不守护则小预算轮次被
		// 推理烧空（正文截断/空，真机实测见 internal/ai/client_chat.go
		// strata/tianxuan 分支）。通道：顶层 enable_thinking 实测无效（strata
		// 传 false 仍产出 reasoning_content），只有 chat_template_kwargs 有效
		// （天璇真机实测同通道），故只发 ctk。
		creq.ChatTemplateKwargs = map[string]any{"enable_thinking": true}
		creq.MaxTokens = ai.ClampThinkingMaxTokens(creq.MaxTokens)
	case "llama":
		// llama-server（服务级 --reasoning off）：DSH 工具循环与 herdsman 同款
		// 要思考。通道实测（2026-11-11 b12110）只有 chat_template_kwargs 可
		// 覆盖服务级缺省（顶层 enable_thinking 无效）——只发 ctk + 守护。
		creq.ChatTemplateKwargs = map[string]any{"enable_thinking": true}
		creq.MaxTokens = ai.ClampThinkingMaxTokens(creq.MaxTokens)
	case "whirl":
		// WHIRL：办公智能体多轮工具循环与 herdsman/strata 同款要思考；通道
		// 与 strata 相反——顶层 enable_thinking 有效（官方 server.md §4），
		// 无需 ctk。共享预算未知，按同款守护抬高（宁保守）。
		t := true
		creq.EnableThinking = &t
		creq.MaxTokens = ai.ClampThinkingMaxTokens(creq.MaxTokens)
	}
	raw, err := p.client.ChatStream(ctx, creq)
	if err != nil {
		return nil, fmt.Errorf("bridge: chat stream: %w", err)
	}

	out := make(chan provider.Chunk, 64)
	go func() {
		defer close(out)
		defer func() {
			if r := recover(); r != nil {
				slog.Error("bridge: stream relay panic recovered", "panic", r)
				out <- provider.Chunk{Type: provider.ChunkError, Err: fmt.Errorf("stream relay panic: %v", r)}
			}
		}()
		// send 在 ctx 取消时停止发送并返回 false，避免下游退出后阻塞泄漏
		send := func(ch provider.Chunk) bool {
			select {
			case out <- ch:
				return true
			case <-ctx.Done():
				return false
			}
		}
		for c := range raw {
			if c.Error != "" {
				err := errors.New(c.Error)
				// 传输层瞬时中断标成可恢复中断（2026-11-28 黄甲反馈）：四路并行
				// 子代理同一秒被代理侧重置（wsarecv: forcibly closed），全部以终态
				// 错误收场。agent 的流恢复分支（存部分输出 + 恢复提示续跑，上限
				// 3 次）一直在，但只认 StreamInterruptedError——此前全仓只有测试在
				// 构造它，这里发的是普通错误，恢复分支走不到。主对话与子代理走
				// 同一条 runDirect，一并受益。取消、鉴权、限流、空闲超时照旧终态。
				if ai.IsStreamTransportError(c.Error) {
					err = &provider.StreamInterruptedError{Err: err}
				}
				if !send(provider.Chunk{Type: provider.ChunkError, Err: err}) {
					return
				}
				return
			}
			// 透传用量（统计面板依赖 ChunkUsage；此前丢弃导致 Token/成本全为 0）。
			if c.Usage != nil {
				if !send(provider.Chunk{Type: provider.ChunkUsage, Usage: usageFromChat(c.Usage)}) {
					return
				}
			}
			for _, tc := range c.ToolCalls {
				if !send(provider.Chunk{
					Type: provider.ChunkToolCall,
					ToolCall: &provider.ToolCall{
						ID:        tc.ID,
						Name:      tc.Function.Name,
						Arguments: tc.Function.Arguments,
					},
				}) {
					return
				}
			}
			if c.Content != "" {
				if !send(provider.Chunk{Type: provider.ChunkText, Text: c.Content}) {
					return
				}
			}
			if c.Reasoning != "" {
				if !send(provider.Chunk{Type: provider.ChunkReasoning, Text: c.Reasoning}) {
					return
				}
			}
			if c.Done {
				if !send(provider.Chunk{Type: provider.ChunkDone}) {
					return
				}
				return
			}
		}
		if !send(provider.Chunk{Type: provider.ChunkDone}) {
			return
		}
	}()
	return out, nil
}

// usageFromChat 把 ai 客户端的用量转换为 provider.Usage（缓存拆分兼容
// DeepSeek 顶层字段与 OpenAI prompt_tokens_details.cached_tokens）。
func usageFromChat(u *ai.ChatUsage) *provider.Usage {
	if u == nil {
		return nil
	}
	hit := u.CacheHitTokens()
	miss := u.CacheMissTokens()
	return &provider.Usage{
		PromptTokens:     int(u.PromptTokens),
		CompletionTokens: int(u.CompletionTokens),
		TotalTokens:      int(u.TotalTokens),
		CacheHitTokens:   int(hit),
		CacheMissTokens:  int(miss),
	}
}

// client 持有注入的 gaea AI 客户端（模型引擎中心入口）。
var client ai.LLMClient

// SetClient 注入 gaea ai.LLMClient。须在创建任何 Provider 前调用。
func SetClient(c ai.LLMClient) { client = c }

// featureEngine/featureModel 是办公功能级模型绑定（老栈 func_gaea_engine/
// func_gaea_model），由 app 层在 GaeaInit 时注入。它让办公 agent 走指定
// 引擎（如 deepseek），而不是全局活跃引擎——避免活跃引擎为 xai 时把
// 其他模型名发到 xAI 导致 404。空值 = 跟随全局活跃引擎（原行为）。
var featureEngine, featureModel string

// SetFeature 注入办公功能级引擎与模型（空 = 跟随全局活跃引擎）。
// 注入只影响引擎/模型解析；账目 feature 标签不经此传入——工厂按
// 「引擎是否显式指定」判定：默认 provider（主 agent）标 "gaea"，
// app 侧显式引擎的 provider（成本/摘要/知识/读屏等）标 "office"。
func SetFeature(engine, model string) {
	featureEngine, featureModel = engine, model
}

func init() {
	// LLM seam：wubigrok 是缺省 kind（provider.DefaultLLMKind）。互斥注册——
	// 重复注册会在 init 阶段 panic（编译期接线错误，seam 三纪律）。
	provider.Register(provider.LLMKindWubigrok, func(cfg provider.Config) (provider.Provider, error) {
		if client == nil {
			return nil, errors.New("bridge: ai.LLMClient 未注入，请先调用 bridge.SetClient")
		}
		model := cfg.Model
		if model == "" {
			model = featureModel // 功能级模型（未绑定则为空，由 ai.Client 动态解析）
		}
		engine := cfg.Engine
		feature := "gaea" // 主 agent（gaea 绑定键域；boot.NewProvider 不传 Engine）
		if engine != "" {
			// app 侧功能域调用显式传入引擎（routeOfficeLocal/routeSensitiveLocal
			// 解析结果：成本/摘要/知识导入/读屏等，全部 office 域）。
			feature = "office"
		}
		if override, _ := cfg.Extra["feature"].(string); strings.TrimSpace(override) != "" {
			feature = strings.TrimSpace(override)
		}
		if engine == "" {
			engine = featureEngine // 功能级引擎（未绑定则为空，由 ai.Client 按活跃引擎解析）
		}
		return &Provider{name: cfg.Name, model: model, engine: engine, feature: feature, client: client}, nil
	})
}

// maxImagesPerRequest 单请求图片张数上限（电脑操控施工单 W0：每回合 4 张）。
const maxImagesPerRequest = 4

// toChatMessages 转换 gaea 消息为 OpenAI 兼容消息。消息携带 Images（本地路径）
// 时在此序列化边界编码为 data URL（缩边+JPEG），无图路径零额外工作。
func toChatMessages(msgs []provider.Message) []ai.ChatMessage {
	// 图片预算：全请求最多 maxImagesPerRequest 张。超限从最旧的消息整组丢弃
	//（旧帧是过期观察，最新观察才驱动下一次动作；不拆散单次结果的图片组）。
	remaining := maxImagesPerRequest
	encodedImgs := make([][]string, len(msgs))
	for i := len(msgs) - 1; i >= 0 && remaining > 0; i-- {
		n := len(msgs[i].Images)
		if n == 0 || n > remaining {
			continue
		}
		set := make([]string, 0, n)
		for _, p := range msgs[i].Images {
			u, err := provider.EncodeImagePart(p, provider.DefaultImageMaxEdge)
			if err != nil {
				continue // 单张失败跳过（文本里仍有落盘路径），不拖垮请求
			}
			set = append(set, u)
		}
		remaining -= n
		encodedImgs[i] = set
	}
	out := make([]ai.ChatMessage, 0, len(msgs))
	for i, m := range msgs {
		cm := ai.ChatMessage{
			Role:       string(m.Role),
			Content:    m.Content,
			Images:     encodedImgs[i],
			ToolCallID: m.ToolCallID,
			Name:       m.Name,
			// 思考内容随 assistant 消息回传（2026-12-01 根修）：DeepSeek/GLM 思考模式
			// 的工具调用子轮次要求回传 reasoning_content。此前这里丢掉不传，回合
			// 中段服务端还肯从缓存代补，一换回合就按「无推理」形态重建整段会话——
			// 缓存从 system+tools 之后全失效，并丢弃上一回合的大块工具结果（南岸
			// 会话第 95 个请求：不回传处理 184,844/命中 19,200；回传 241,988/命中
			// 241,664，真 API 复现）。是否真的上送由 ai.Client 按引擎决定。
			ReasoningContent: m.ReasoningContent,
		}
		for _, tc := range m.ToolCalls {
			cm.ToolCalls = append(cm.ToolCalls, ai.ChatToolCall{
				ID:   tc.ID,
				Type: "function",
				Function: ai.ChatToolFunction{
					Name:      tc.Name,
					Arguments: tc.Arguments,
				},
			})
		}
		out = append(out, cm)
	}
	return out
}

// toChatTools 转换 gaea 工具定义为 OpenAI 兼容 tools。
func toChatTools(tools []provider.ToolSchema) []ai.ChatToolSchema {
	if len(tools) == 0 {
		return nil
	}
	out := make([]ai.ChatToolSchema, 0, len(tools))
	for _, t := range tools {
		out = append(out, ai.ChatToolSchema{
			Type: "function",
			Function: ai.ChatToolFunctionSpec{
				Name:        t.Name,
				Description: strings.TrimSpace(t.Description),
				Parameters:  t.Parameters,
			},
		})
	}
	return out
}
