package builtin

// aifeedback.go — `ai_feedback` 工具：模型侧的产品反馈入口。
//
// 2026-11-20 用户立项：模型在任务中遇到困难、发现不足后主动提交反馈，供后期
// 优化迭代 gaea。2026-11-29 记忆中枢包 1b 加强：
//
//   - 反馈不是记忆，永不进上下文（用户令）：落独立的反馈库 <userDir>\feedback\，
//     不进任何会话前缀 / 召回。
//   - 反馈不问用户，模型自己决定（用户令）：写入不需要确认卡；系统的职责是提醒
//     ——循环守卫首次越线时在对话尾部提醒（agent 包 feedbackReminder）。
//   - 上下文由程序带：板块 / 工作区 / 模型在引擎装配期定下（boot 注入，实例化
//     注册替换全局件），会话 id 与「最近一次失败的工具 + 报错首行」从本次调用的
//     会话历史里读。不再让模型自报板块（实盘 6 条里 4 条标错）。
//
// 同一工具同一报错再次提交时并入已有反馈累计次数，不另建条目（feedback.Signature）。

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/gaea/gaea/internal/gaea/config"
	"github.com/gaea/gaea/internal/gaea/feedback"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/tool"
)

func init() { tool.RegisterBuiltin(&AIFeedback{}) }

// AIFeedback 是 `ai_feedback` 工具。桌面端每个引擎一份（NewAIFeedback：绑定反馈库
// 与本引擎的归属，装配期替换全局件）；CLI / TUI 宿主用 init 注册的全局件——按
// 用户目录自己开库，归属为空（上下文只带会话 id）。
type AIFeedback struct {
	store *feedback.Store
	rep   feedback.Context // 板块 / 工作区 / 模型（引擎装配期定下）
}

// NewAIFeedback 构造绑定反馈库 st 与归属 rep 的 `ai_feedback` 工具。
func NewAIFeedback(st *feedback.Store, rep feedback.Context) *AIFeedback {
	return &AIFeedback{store: st, rep: rep}
}

func (*AIFeedback) Name() string { return "ai_feedback" }

func (*AIFeedback) Description() string {
	return "向开发者提交一条产品反馈——当你在任务中遇到真实困难时主动用，不用问用户，你自己判断要不要提：" +
		"工具反复试错不顺手、行为与预期不符、缺少关键能力、工作流有摩擦；系统在对话里提醒你反馈时优先处理。一条反馈讲一件事，" +
		"写清：当时在做什么、工具名（tool 参数也填上）、报错原文首行、期望的行为；有真实回执 / 数字 / 路径就引用。" +
		"板块、工作区、会话与最近失败的工具报错程序会自动附上，不用你填。" +
		"反馈只供后期迭代排查，不进任何会话上下文。不用于提问（提问直接问用户）、不用于报任务进度、不要为凑数提交空泛意见。"
}

func (*AIFeedback) Schema() json.RawMessage {
	return json.RawMessage(`{
	"type": "object",
	"properties": {
	  "title": {"type": "string", "description": "一句话概括问题（≤80 字，具体到工具 / 场景）"},
	  "detail": {"type": "string", "description": "具体描述：当时在做什么、工具返回了什么、为什么不顺、期望是什么。有真实回执 / 数字 / 路径就引用"},
	  "tool": {"type": "string", "description": "出问题的工具名（如 longdoc_build）。与最近一次失败的工具对得上时，报错原文首行会自动附上；同一处问题再次出现会并入已有反馈累计次数"},
	  "category": {"type": "string", "enum": ["tool-friction", "bug", "missing-capability", "workflow", "other"], "description": "tool-friction=工具不好用；bug=行为不对；missing-capability=缺能力；workflow=流程摩擦；other"},
	  "severity": {"type": "string", "enum": ["low", "medium", "high"], "description": "low=偶发摩擦；medium=明显浪费时间；high=阻塞交付或产生返工"}
	},
	"required": ["title", "detail"]
}`)
}

type aiFeedbackArgs struct {
	Title    string `json:"title"`
	Detail   string `json:"detail"`
	Tool     string `json:"tool"`
	Category string `json:"category"`
	Severity string `json:"severity"`
}

// ReadOnly 写的是 gaea 自管的反馈库（<userDir>\feedback\），不是用户工作区写面
// ——权限按只读放行（与 evidence journal 落 .gaea/ 同语义）。
func (*AIFeedback) ReadOnly() bool { return true }

// SpaceTag 自声明 shared：办公 / 文学引擎都装配（image_gen shared 先例）。
func (*AIFeedback) SpaceTag() string { return SpaceShared }

func (*AIFeedback) CompactDescription() string {
	return compactDesc["ai_feedback"]
}
func (*AIFeedback) CompactSchema() json.RawMessage { return compactSchema["ai_feedback"] }

// openDefaultStore 是全局件开库的缝（测试可换）：按用户目录开独立反馈库。
var openDefaultStore = func() *feedback.Store {
	dir := config.MemoryUserDir()
	if dir == "" {
		return nil
	}
	st, err := feedback.OpenAt(dir)
	if err != nil {
		return nil
	}
	return st
}

func (f *AIFeedback) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	return f.ExecuteWithContext(ctx, tool.ToolContext{}, args)
}

// ExecuteWithContext 提交一条反馈。tc.SessionID 记进上下文；tc.Messages 用来读
// 「最近一次失败的工具 + 报错首行」。
func (f *AIFeedback) ExecuteWithContext(_ context.Context, tc tool.ToolContext, args json.RawMessage) (string, error) {
	var in aiFeedbackArgs
	if err := json.Unmarshal(args, &in); err != nil {
		return "", fmt.Errorf("ai_feedback 参数解析失败: %w", err)
	}
	in.Title = strings.TrimSpace(in.Title)
	in.Detail = strings.TrimSpace(in.Detail)
	if in.Title == "" {
		return "", fmt.Errorf("title is required：一句话概括问题（具体到工具 / 场景）")
	}
	if in.Detail == "" {
		return "", fmt.Errorf("detail is required：描述当时在做什么、工具返回了什么、期望是什么")
	}
	if !feedback.ValidCategory(in.Category) {
		return "", fmt.Errorf("category %q 不在枚举内（schema 列出合法值），修正后重试", in.Category)
	}
	if !feedback.ValidSeverity(in.Severity) {
		return "", fmt.Errorf("severity %q 不在枚举内（low / medium / high），修正后重试", in.Severity)
	}
	st := f.store
	if st == nil {
		st = openDefaultStore()
	}
	if st == nil {
		return "", fmt.Errorf("反馈库不可用（用户目录解析不了）")
	}
	res, err := st.Add(feedback.Draft{
		Title:    redact(in.Title),
		Detail:   redact(in.Detail),
		Category: in.Category,
		Severity: in.Severity,
		Context:  feedbackContext(f.rep, tc, in.Tool, in.Title+" "+in.Detail),
	})
	if err != nil {
		return "", fmt.Errorf("反馈入库失败: %w", err)
	}
	if res.Merged {
		return fmt.Sprintf("这条与已有反馈 %s 是同一处问题（第 %d 次出现），已并在它上面累计，没有另建。继续手头的任务。", res.Item.ID, res.Item.Occurrences+1), nil
	}
	return fmt.Sprintf("反馈已记录（%s）。它只进记忆中枢「反馈」层供后期迭代排查，不用等用户处理；继续手头的任务。", res.Item.ID), nil
}

// feedbackContext 拼出这条反馈的运行环境：装配期的归属 + 会话 id + 最近失败。
// 最近失败只在两种情况下带上：模型点名了工具（tool 参数），或者反馈文本里提到
// 了那件工具——否则那是别的调用留下的失败，与这条反馈无关，不能当聚合依据。
func feedbackContext(rep feedback.Context, tc tool.ToolContext, named, text string) feedback.Context {
	c := rep
	c.Source = feedback.ContextSourceProgram
	if c.AppVersion == "" {
		c.AppVersion = feedback.AppVersion()
	}
	if tc.SessionID != "" {
		c.SessionID = tc.SessionID
	}
	last := LastFailure(tc.Messages)
	named = strings.ToLower(strings.TrimSpace(named))
	switch {
	case named != "":
		c.Tool = named
		if last.Tool == named {
			c.Error, c.FailCount = last.Error, last.Count
		}
	case last.Tool != "" && strings.Contains(strings.ToLower(text), last.Tool):
		c.Tool, c.Error, c.FailCount = last.Tool, last.Error, last.Count
	default:
		c.Tool, c.Error, c.FailCount = "", "", 0
	}
	return c
}

// redact 落盘前脱敏（沿用记忆写入的七条密钥形态正则）：报错原文里可能带着 token。
func redact(s string) string {
	out, _ := mnemo.Sanitize(s)
	return out
}
