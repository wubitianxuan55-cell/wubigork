package ai

import "encoding/json"

// ChatMessage OpenAI 兼容消息格式
type ChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
	// Images 是本条消息附带的多模态图片（data URL，provider 层序列化前编码）。
	// 不占 JSON 键：有图时 MarshalJSON 把 Content 展开为 content parts
	// （[{type:text},{type:image_url},…]），无图路径与旧结构体序列化逐字节一致。
	Images     []string       `json:"-"`
	ToolCalls  []ChatToolCall `json:"tool_calls,omitempty"`   // assistant：模型请求的工具调用
	ToolCallID string         `json:"tool_call_id,omitempty"` // tool：回传的工具调用 ID
	Name       string         `json:"name,omitempty"`         // tool：工具名（部分 API 需要）
	// ReasoningContent 是 assistant 消息回传的思考内容。DeepSeek/GLM 思考模式的工具
	// 调用子轮次要求回传（不回传时新回合首个请求服务端按「无推理」形态重建整段
	// 会话：缓存全失效并丢弃上一回合的大块工具结果）；是否上送由 ai.Client 按引擎
	// 决定（见 bodyForMarshal）。空=不出 JSON 键，无推理路径序列化字节不变。
	ReasoningContent string `json:"reasoning_content,omitempty"`
}

// MarshalJSON 有图时把 Content 展开为 OpenAI 多模态 content parts；无图路径
// 与旧结构体序列化逐字节一致（golden 测试钉死）。"images" 键永不出现。
func (m ChatMessage) MarshalJSON() ([]byte, error) {
	if len(m.Images) == 0 {
		// 别名类型绕开 MarshalJSON 递归，走原生字段序列化（零行为变化）。
		type chatMessagePlain ChatMessage
		return json.Marshal(chatMessagePlain(m))
	}
	parts := make([]map[string]any, 0, 1+len(m.Images))
	parts = append(parts, map[string]any{"type": "text", "text": m.Content})
	for _, img := range m.Images {
		parts = append(parts, map[string]any{
			"type":      "image_url",
			"image_url": map[string]string{"url": img},
		})
	}
	// 显式镜像字段（不内嵌原结构体：Content 的 string/parts 两型靠这层区分）。
	return json.Marshal(struct {
		Role             string           `json:"role"`
		Content          []map[string]any `json:"content"`
		ToolCalls        []ChatToolCall   `json:"tool_calls,omitempty"`
		ToolCallID       string           `json:"tool_call_id,omitempty"`
		Name             string           `json:"name,omitempty"`
		ReasoningContent string           `json:"reasoning_content,omitempty"`
	}{
		Role:             m.Role,
		Content:          parts,
		ToolCalls:        m.ToolCalls,
		ToolCallID:       m.ToolCallID,
		Name:             m.Name,
		ReasoningContent: m.ReasoningContent,
	})
}

// ChatToolCall OpenAI 兼容工具调用（assistant 消息内）。
type ChatToolCall struct {
	ID       string           `json:"id"`
	Type     string           `json:"type,omitempty"`
	Function ChatToolFunction `json:"function,omitempty"`
}

// ChatToolFunction 工具调用的函数名与参数（JSON 字符串）。
type ChatToolFunction struct {
	Name      string `json:"name,omitempty"`
	Arguments string `json:"arguments,omitempty"`
}

// ChatToolFunctionSpec 单个工具的 function 定义（OpenAI 兼容 tools 元素内部）。
type ChatToolFunctionSpec struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Parameters  json.RawMessage `json:"parameters"`
}

// ChatToolSchema OpenAI 兼容工具定义（tools 数组元素）。
// OpenAI 规范要求 {"type":"function","function":{...}}——缺失 type 字段
// 会被 DeepSeek/Grok 等兼容 API 以 400 拒绝（"tools[0]: missing field `type`"）。
type ChatToolSchema struct {
	Type     string               `json:"type"` // 固定 "function"
	Function ChatToolFunctionSpec `json:"function"`
}

// ChatToolCallDelta 流式 tool_calls 增量分片，按 Index 拼装。
type ChatToolCallDelta struct {
	Index    int    `json:"index"`
	ID       string `json:"id,omitempty"`
	Type     string `json:"type,omitempty"`
	Function struct {
		Name      string `json:"name,omitempty"`
		Arguments string `json:"arguments,omitempty"`
	} `json:"function,omitempty"`
}

// ChatRequest Chat Completions 请求
type ChatRequest struct {
	Model              string             `json:"model"`
	EngineID           string             `json:"-"` // 功能级引擎覆盖（空=全局激活引擎），不序列化
	Feature            string             `json:"-"` // 账目 feature 标签（7.1-2 A 线：调用方功能域，如 chat/novel/office；空=未标记），不序列化
	ConvID             string             `json:"-"` // 会话粘性路由键（Z0 蒸馏刀）：仅 xai 分支消费为 x-grok-conv-id 请求头——xAI 缓存条目按服务器存，同会话路由一致才易命中前缀缓存；其他引擎不设，不序列化 // 账目 feature 标签（7.1-2 A 线：调用方功能域，如 chat/novel/office；空=未标记），不序列化
	Messages           []ChatMessage      `json:"messages"`
	MaxTokens          int                `json:"max_tokens,omitempty"`
	Temperature        float64            `json:"temperature,omitempty"`
	Stream             bool               `json:"stream"`
	Tools              []ChatToolSchema   `json:"tools,omitempty"`                // 工具定义（agent 工具循环用）
	ReasoningEffort    string             `json:"reasoning_effort,omitempty"`     // Grok: "low" / "high" — 控制推理深度
	EnableThinking     *bool              `json:"enable_thinking,omitempty"`      // Qwen3 等本地模型：开启思考模式（输出 reasoning_content）
	ChatTemplateKwargs map[string]any     `json:"chat_template_kwargs,omitempty"` // llama.cpp 系服务端模板参数（如 enable_thinking）
	TopP               float64            `json:"top_p,omitempty"`                // nucleus sampling
	TopK               int                `json:"top_k,omitempty"`                // llama.cpp server 顶层键（0=不发送，服务端默认 40）
	FrequencyPenalty   float64            `json:"frequency_penalty,omitempty"`    // -2.0..2.0，抑制重复
	PresencePenalty    float64            `json:"presence_penalty,omitempty"`     // -2.0..2.0，鼓励新话题
	StreamOptions      *ChatStreamOptions `json:"stream_options,omitempty"`       // 流式用量上报（include_usage）

	// ── 防重复采样（阶段八 8.7）──
	// llama.cpp server 顶层键（herdsman 真机验证接受）
	// 云端 OpenAI 兼容服务对未知字段不保证容忍——由调用方（app 层）只对本地
	// 引擎注入，本结构不设引擎门控（传输层保持哑管道）。strata 服务层只透传
	// temperature/top_p/top_k/seed（前置核实 2026-10-15），这些键发了无效，调用
	// 方对 strata 不注入。
	DryMultiplier    float64 `json:"dry_multiplier,omitempty"`     // 0=关；llama.cpp 缺省语义 0.8
	DryBase          float64 `json:"dry_base,omitempty"`           // 缺省语义 1.75
	DryAllowedLength int     `json:"dry_allowed_length,omitempty"` // 缺省语义 2
	DryPenaltyLastN  int     `json:"dry_penalty_last_n,omitempty"` // 上下文窗口（-1=全部）；缺省语义 4096
	XtcProbability   float64 `json:"xtc_probability,omitempty"`    // 0=关（XTC 激进，缺省关）
	XtcThreshold     float64 `json:"xtc_threshold,omitempty"`      // 缺省语义 0.1

	skipIncludeUsage bool `json:"-"` // 内部：重试时不再请求 include_usage
	failoverDone     bool `json:"-"` // 内部：故障转移重试请求已转移过一次，不再二次转移（C 刀 v0）
	DisableFailover  bool `json:"-"` // 显式功能绑定：失败就是失败，不静默换到其它引擎
}

// ChatStreamOptions OpenAI 兼容流式附加选项。
type ChatStreamOptions struct {
	IncludeUsage bool `json:"include_usage"`
}

// ChatSimpleOptions ChatSimpleStream 的可选参数覆盖
type ChatSimpleOptions struct {
	EngineID        string  // 功能级引擎覆盖（空=全局激活引擎）
	Feature         string  // 账目 feature 标签（7.1-2 A 线：调用方功能域；空=未标记）
	Temperature     float64 // 覆盖默认 temperature（0 表示使用默认值）
	MaxTokens       int     // 覆盖默认 max_tokens（0 表示使用默认值）
	ReasoningEffort string  // 推理深度（"" 表示不开启推理）
	EnableThinking  bool    // 本地 Qwen3 系模型：开启思考模式（输出 reasoning_content）
	// DisableThinking 显式关闭思考（思考开关三态语义的「关」侧）。
	//
	// 只有带用户可见思考开关的调用方需要置位（聊天页/轻语人格的 thinking 开关）。
	// 两个字段都为零值 = 调用方未表态，由引擎缺省决定：
	//   - herdsman：缺省关，EnableThinking 显式开；
	//   - strata：缺省开（思考原生引擎），DisableThinking 显式关；
	//   - whirl：缺省关（服务端默认开，由漏斗层顶层 enable_thinking=false
	//     显式关），EnableThinking 显式开；
	//   - llama：缺省关（服务级 --reasoning off），EnableThinking 显式开走
	//     chat_template_kwargs（顶层字段对 llama-server 无效，2026-11-11 实测）。
	//     例外：qwen4 档（模型 id 含 qwen4）思考原生缺省开——服务级
	//     --reasoning auto + 官方缺省 effort=high，DisableThinking 显式关并
	//     随轮配对官方非思考采样套件（2026-12-04 接入）。
	// 缺了「关」侧，strata 这种服务端默认开思考的引擎就无法被用户关掉——
	// 界面上思考开关会变成空钮，推理照跑、预算照烧。
	DisableThinking bool
	TopP            float64 // nucleus sampling（0 表示不发送）
	TimeoutMinutes  int     // 超时分钟数（0 表示使用默认 5 分钟）
	DisableFailover bool    // 显式功能绑定命中时锁定路由，禁止换引擎重试
}

// ChatChoice 单个候选
type ChatChoice struct {
	Index   int         `json:"index"`
	Delta   ChatDelta   `json:"delta,omitempty"`
	Message ChatMessage `json:"message,omitempty"`
}

// ChatDelta SSE 流式 delta
type ChatDelta struct {
	Role             string              `json:"role,omitempty"`
	Content          string              `json:"content,omitempty"`
	ReasoningContent string              `json:"reasoning_content,omitempty"` // 思考模式下的推理分片（Qwen3/DeepSeek 系）
	ToolCalls        []ChatToolCallDelta `json:"tool_calls,omitempty"`        // 工具调用分片（按 Index 拼装）
	FinishReason     string              `json:"finish_reason,omitempty"`
}

// ChatResponse Chat Completions 响应（非流式）
type ChatResponse struct {
	ID      string       `json:"id,omitempty"`
	Model   string       `json:"model,omitempty"`
	Choices []ChatChoice `json:"choices"`
	Usage   *ChatUsage   `json:"usage,omitempty"`
	Error   *struct {
		Message string `json:"message"`
		Code    string `json:"code"`
	} `json:"error,omitempty"`
}

// ChatUsage OpenAI 兼容 usage 字段（流式最后一块通常也携带）。
// 缓存拆分兼容两种形状：DeepSeek 顶层 prompt_cache_{hit,miss}_tokens，
// 以及 OpenAI/MiMo 标准 prompt_tokens_details.cached_tokens。
type ChatUsage struct {
	PromptTokens          int64 `json:"prompt_tokens,omitempty"`
	CompletionTokens      int64 `json:"completion_tokens,omitempty"`
	TotalTokens           int64 `json:"total_tokens,omitempty"`
	PromptCacheHitTokens  int64 `json:"prompt_cache_hit_tokens,omitempty"`  // DeepSeek 风格
	PromptCacheMissTokens int64 `json:"prompt_cache_miss_tokens,omitempty"` // DeepSeek 风格
	PromptTokensDetails   *struct {
		CachedTokens int64 `json:"cached_tokens,omitempty"` // OpenAI/MiMo 风格
	} `json:"prompt_tokens_details,omitempty"`
}

// CacheHitTokens 返回缓存的 prompt token 数（兼容两种形状）。
func (u *ChatUsage) CacheHitTokens() int64 {
	if u == nil {
		return 0
	}
	if u.PromptCacheHitTokens > 0 {
		return u.PromptCacheHitTokens
	}
	if u.PromptTokensDetails != nil {
		return u.PromptTokensDetails.CachedTokens
	}
	return 0
}

// CacheMissTokens 返回未命中的 prompt token 数；服务端未拆分时按
// prompt - cache_hit 推算（下限 0），保证统计面板不出现负数。
func (u *ChatUsage) CacheMissTokens() int64 {
	if u == nil {
		return 0
	}
	if u.PromptCacheMissTokens > 0 {
		return u.PromptCacheMissTokens
	}
	miss := u.PromptTokens - u.CacheHitTokens()
	if miss < 0 {
		return 0
	}
	return miss
}

// SSEChunk 流式响应的一帧
type SSEChunk struct {
	Content   string         `json:"content"`             // delta 文本
	Reasoning string         `json:"reasoning,omitempty"` // 思考模式下的推理 delta
	Done      bool           `json:"done"`                // 是否结束
	Error     string         `json:"error,omitempty"`
	ToolCalls []ChatToolCall `json:"tool_calls,omitempty"` // 完整工具调用（finish_reason=tool_calls 时携带）
	Usage     *ChatUsage     `json:"usage,omitempty"`      // 流结束块携带的用量（若有）
}

// ModelsResponse /v1/models
type ModelsResponse struct {
	Data []struct {
		ID      string `json:"id"`
		OwnedBy string `json:"owned_by"`
	} `json:"data"`
}

// ── 图片生成 ───────────────────────────────────────────────

// ImageGenerationRequest POST /v1/images/generations
type ImageGenerationRequest struct {
	Model          string   `json:"model"`
	Prompt         string   `json:"prompt"`
	Negative       string   `json:"negative,omitempty"`
	N              int      `json:"n,omitempty"`
	Size           string   `json:"size,omitempty"`
	ResponseFormat string   `json:"response_format,omitempty"` // "url" 或 "b64_json"
	Seed           int      `json:"seed,omitempty"`
	Lora           string   `json:"lora,omitempty"`       // LoRA 文件名（逗号分隔多个）
	Mode           string   `json:"mode,omitempty"`       // txt2img | img2img | t2v
	InitImage      string   `json:"init_image,omitempty"` // img2img 参考图（base64 data URL）
	Mask           string   `json:"mask,omitempty"`       // 蒙版局部重绘（阶段二刀 B）：灰度 PNG data URL，白=重绘区、黑=保留区；仅 mode=edit 消费
	RefImages      []string `json:"ref_images,omitempty"` // T2 一致性参考槽（data URL/本地路径）
	RefMethod      string   `json:"ref_method,omitempty"` // ""|"img2img" 现支持；"ipadapter"|"pulid" 排期中
	Denoise        float64  `json:"denoise,omitempty"`    // img2img 重绘幅度 0-1
	Frames         int      `json:"frames,omitempty"`     // t2v 帧数
	FPS            int      `json:"fps,omitempty"`        // t2v 帧率
	// ProgressCallback 生成进度回调（status/elapsedSeconds/percent(-1=未知)/node 当前节点 class_type）。
	// 仅 ComfyUI 后端会带上真实 percent 与 node；其余后端 percent 恒为 -1。
	ProgressCallback func(status string, elapsedSeconds int, percent int, node string) `json:"-"`
}

// PortraitStylePrefix 角色剧照统一前置风格提示词（写实摄影风）。
// 角色库与小说角色的剧照生成共用，保证出图风格一致。
const PortraitStylePrefix = "写实摄影风格，自然光线，超高分辨率，逼真质感，细节丰富，8K，专业拍摄，"

// ImageData 单张图片结果
type ImageData struct {
	URL           string `json:"url,omitempty"`
	B64JSON       string `json:"b64_json,omitempty"`
	RevisedPrompt string `json:"revised_prompt,omitempty"`
	Kind          string `json:"kind,omitempty"` // image | video
}

// ImageGenerationResponse /v1/images/generations 响应
type ImageGenerationResponse struct {
	Created int64       `json:"created"`
	Data    []ImageData `json:"data"`
}
