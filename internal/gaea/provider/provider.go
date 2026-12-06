// Package provider 定义模型后端抽象（请求 / 流式分片 / 用量计价 / 流中断与上下文
// 超限判定）与按 kind 注册的工厂表。现役实现只有 bridge 一个 kind
// （provider/bridge，经模型中心路由）；ChatFromStream / NewLLM 是非流式补全的
// 通用 seam。多后端时代（openai / anthropic 各自子包、重试退避、工具调用配对
// 修复、鉴权错误链路）的实现早已不在，仍在的配套件 2026-12-06 审计 GA7-06 清掉。
package provider

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/gaea/gaea/internal/gaea/nilutil"
)

// Role is the role of a message.
type Role string

const (
	RoleSystem    Role = "system"
	RoleUser      Role = "user"
	RoleAssistant Role = "assistant"
	RoleTool      Role = "tool"
)

// Message is a single conversation message.
type Message struct {
	Role             Role   `json:"role"`
	Content          string `json:"content,omitempty"`
	ReasoningContent string `json:"reasoning_content,omitempty"` // assistant: thinking-mode chain-of-thought, round-tripped on multi-turn
	// ReasoningSignature is an opaque, provider-issued proof that ReasoningContent
	// is genuine model output. Anthropic requires the signed thinking block be
	// replayed on the next turn when a tool call followed thinking; providers
	// without signed reasoning (e.g. the openai-compatible ones) leave it empty.
	// Round-tripped alongside ReasoningContent.
	ReasoningSignature string `json:"reasoning_signature,omitempty"`
	// Images 是本条消息附带的本地图片绝对路径（工具结果旁路，电脑操控截图等）。
	// 会话存储只存路径（小）；编码成 data URL 多模态 parts 只发生在请求序列化
	// 时（bridge → ai.ChatMessage），且全请求有张数上限（见 bridge 层）。
	Images     []string   `json:"images,omitempty"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`   // set by assistant
	ToolCallID string     `json:"tool_call_id,omitempty"` // links a tool result to its call
	Name       string     `json:"name,omitempty"`         // tool message: tool name
}

// ToolCall is a tool invocation requested by the model. Arguments is raw JSON.
type ToolCall struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

// ToolSchema is a tool definition exposed to the model. Parameters is JSON Schema.
type ToolSchema struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Parameters  json.RawMessage `json:"parameters"`
	// Source 是 Gaea 工具注册面的权威来源（builtin-workspace / build-internal /
	// extra-app / mcp:<server>）。仅用于上下文审计，不发送给模型。
	Source string `json:"-"`
}

// Request is a single completion request.
type Request struct {
	Messages    []Message
	Tools       []ToolSchema
	Temperature float64
	MaxTokens   int
	// ConvID 会话粘性路由键（Z0 蒸馏刀）：主采样/压缩摘要/goal 判定同一会话
	// 共用一键，bridge 透传 ai.ChatRequest.ConvID（仅 xai 分支消费）。
	ConvID string
}

// ChunkType identifies the kind of a streamed increment.
type ChunkType int

const (
	ChunkText          ChunkType = iota // text delta
	ChunkReasoning                      // thinking-mode reasoning delta (before the visible answer)
	ChunkToolCallStart                  // a tool call has begun (ToolCall: ID+Name; args still streaming)
	ChunkToolCall                       // one complete tool call
	ChunkUsage                          // token usage for the completion
	ChunkDone                           // completion finished normally
	ChunkError                          // an error occurred
)

// Usage reports token accounting for a completion. Cache hit/miss come from
// either DeepSeek's top-level prompt_cache_{hit,miss}_tokens or the OpenAI/MiMo
// standard prompt_tokens_details.cached_tokens — the openai provider normalises
// both shapes into these fields. ReasoningTokens is the thinking-mode subset of
// CompletionTokens reported by thinking-capable models. FinishReason carries
// the model's last reported choices[0].finish_reason so the agent can surface
// abnormal terminations ("length", "content_filter", "repetition_truncation").
type Usage struct {
	PromptTokens           int
	CompletionTokens       int
	TotalTokens            int
	CacheHitTokens         int    // prompt tokens served from cache
	CacheMissTokens        int    // prompt tokens not cached
	ReasoningTokens        int    // subset of CompletionTokens spent on chain-of-thought
	SessionCacheHitTokens  int    // cumulative cache hit tokens across the session
	SessionCacheMissTokens int    // cumulative cache miss tokens across the session
	FinishReason           string // "stop", "tool_calls", "length", "content_filter", "repetition_truncation", …
}

// Pricing is a provider's per-1M-token rates, used to estimate spend. Currency
// is just a display symbol (default "¥"). toml tags let config decode it.
type Pricing struct {
	CacheHit float64 `toml:"cache_hit"` // per 1M cached prompt tokens
	Input    float64 `toml:"input"`     // per 1M uncached prompt tokens
	Output   float64 `toml:"output"`    // per 1M completion tokens
	Currency string  `toml:"currency"`
}

// Cost estimates the spend for a usage record.
func (p *Pricing) Cost(u *Usage) float64 {
	if p == nil || u == nil {
		return 0
	}
	return (float64(u.CacheHitTokens)*p.CacheHit +
		float64(u.CacheMissTokens)*p.Input +
		float64(u.CompletionTokens)*p.Output) / 1e6
}

// Symbol returns the currency display symbol, defaulting to "¥".
func (p *Pricing) Symbol() string {
	if p == nil || p.Currency == "" {
		return "¥"
	}
	return p.Currency
}

// Chunk is a single streamed event. Read the field matching Type.
type Chunk struct {
	Type      ChunkType
	Text      string    // ChunkText, ChunkReasoning
	Signature string    // ChunkReasoning: opaque proof for the reasoning (Anthropic thinking signature), when issued
	ToolCall  *ToolCall // ChunkToolCallStart (ID+Name only), ChunkToolCall (complete)
	Usage     *Usage    // ChunkUsage
	Err       error     // ChunkError
}

// Provider is a chat-capable model backend.
type Provider interface {
	// Name returns the provider instance name, e.g. "deepseek" / "mimo".
	Name() string
	// Stream starts a streaming completion, pushing increments on the channel.
	// Cancelling ctx must abort the underlying request; a closed channel marks
	// the end of the completion.
	Stream(ctx context.Context, req Request) (<-chan Chunk, error)
}

// Config is a resolved provider instance configuration.
type Config struct {
	Name    string         // instance name, e.g. "deepseek"
	BaseURL string         // OpenAI-compatible endpoint
	Model   string         // model id
	APIKey  string         // resolved from api_key_env
	Engine  string         // 模型中心引擎 id（bridge 类 provider 用；空 = 功能绑定/全局活跃）
	Extra   map[string]any // kind-specific options
}

// Factory builds a Provider from a resolved Config.
type Factory func(cfg Config) (Provider, error)

var registry = map[string]Factory{}

// Register adds a factory under a kind (生产只注册 bridge 一个 kind；测试自注册桩).
// It panics on a duplicate kind, since that is a compile-time wiring mistake.
func Register(kind string, f Factory) {
	if _, dup := registry[kind]; dup {
		panic("provider: duplicate kind " + kind)
	}
	registry[kind] = f
}

// New instantiates the provider of the given kind.
func New(kind string, cfg Config) (Provider, error) {
	f, ok := registry[kind]
	if !ok {
		return nil, fmt.Errorf("provider: unknown kind %q (registered: %v)", kind, Kinds())
	}
	p, err := f(cfg)
	if err != nil {
		return nil, err
	}
	if nilutil.IsNil(p) {
		return nil, fmt.Errorf("provider: factory %q returned nil provider", kind)
	}
	return p, nil
}

// Kinds returns the registered kinds, sorted.
func Kinds() []string {
	out := make([]string, 0, len(registry))
	for k := range registry {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// StreamInterruptedError 标记一个可恢复的流传输中断——在调用者已经收到模型输出
// 之后发生。Provider 不能自行重放这些请求，因为那样可能重复可见文本或工具调用；
// Agent 可以注入尾部恢复提示语来替代。
// (Design adopted from DeepSeek-Reasonix-V1.12)
type StreamInterruptedError struct {
	Err error
}

func (e *StreamInterruptedError) Error() string {
	if e == nil || e.Err == nil {
		return "stream interrupted"
	}
	return e.Err.Error()
}

func (e *StreamInterruptedError) Unwrap() error {
	if e == nil {
		return nil
	}
	return e.Err
}

// IsStreamInterrupted 检查 error 是否为可恢复的流中断。
func IsStreamInterrupted(err error) bool {
	var interrupted *StreamInterruptedError
	return errors.As(err, &interrupted)
}

// contextOverflowMarkers 列出各家 provider 报「上下文超限」的常见措辞。
// 只匹配输入侧超限，绝不匹配 "max_tokens"（那是输出预算，重试无益）。
var contextOverflowMarkers = []string{
	"context_length_exceeded", // OpenAI/DeepSeek 错误码
	"maximum context length",  // OpenAI/DeepSeek 消息正文
	"context window",          // 泛用（context window exceeded）
	"prompt is too long",      // Anthropic
	"input token count",       // Gemini（input token count exceeds the maximum）
	"input length exceeds",    // 泛用
	"context limit",           // 泛用
}

// IsContextOverflow 检查 error 是否为 provider 确认的上下文超限。
// 蒸馏自 Reasonix/dsh compaction-basic 的 CONTEXT_WINDOW_EXCEEDED 自愈：
// agent 层识别到这类错误后可以剪枝+压缩+重试，把致命错误变成可恢复路径。
func IsContextOverflow(err error) bool {
	if err == nil {
		return false
	}
	s := strings.ToLower(err.Error())
	for _, marker := range contextOverflowMarkers {
		if strings.Contains(s, marker) {
			return true
		}
	}
	return false
}

// contextOverflowLimitPatterns 从溢出错误正文提取 provider 声明的真实窗口
// （K1 窗口自学习，dsh model-switch-compaction 蒸馏 2026-11）。三个实测
// 措辞家族（与上方 markers 的用例同源），逐一保守——匹配不到数字就不
// 采纳，调用方维持配置窗口。
var contextOverflowLimitPatterns = []*regexp.Regexp{
	regexp.MustCompile(`maximum context length is (\d+) tokens`),     // OpenAI/DeepSeek/vLLM
	regexp.MustCompile(`(\d+) tokens? > (\d+) maximum`),              // Anthropic（prompt is too long: N tokens > M maximum，取 M）
	regexp.MustCompile(`maximum number of tokens allowed \((\d+)\)`), // Gemini
}

// ContextOverflowLimit 从 provider 确认的溢出错误中提取其声明的上下文窗口。
// IsContextOverflow 命中但正文不含可解析数字（如裸 context_length_exceeded
// 错误码）时返回 false。这是切引擎/模型后窗口重解析的自学习实现：模型中心
// 引擎登记表无窗口元数据（刀前核实，docs/archive/gaea-dsh-022-distill-2026-11.md
// K1），provider 的溢出错误是唯一权威窗口声明源。
func ContextOverflowLimit(err error) (int, bool) {
	if err == nil || !IsContextOverflow(err) {
		return 0, false
	}
	s := err.Error()
	for i, re := range contextOverflowLimitPatterns {
		m := re.FindStringSubmatch(s)
		if m == nil {
			continue
		}
		// Anthropic 形态取第二个捕获组（maximum），其余取第一组。
		idx := 1
		if i == 1 {
			idx = 2
		}
		n, perr := strconv.Atoi(m[idx])
		if perr == nil && n > 0 {
			return n, true
		}
	}
	return 0, false
}
