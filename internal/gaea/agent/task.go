package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/jobs"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/spaces"
	"github.com/gaea/gaea/internal/gaea/tool"

	"github.com/gaea/gaea/internal/gaea/agent/session"
)

// DefaultTaskSystemPrompt steers a sub-agent toward focused, terse delivery —
// it doesn't see the parent's conversation so it must self-contain.
// 2026-11-18 范式切换（用户拍板「专业工人→通用智能体」）：开头口径对齐 DSH
// SUBAGENT_DELEGATION 语境——子代理是通用智能体，工具集与主代理同源，任务
// 交给它就完整自主跑完。Z15 写入纪律包（ZCode 蒸馏对话档第 2/6 轮收口）随
// 公共提示词下发：禁报告文件（发现进最终回复，任务显式要文件交付物除外）
// +评审轮次预算（每类缺陷至多一次修复尝试，不收敛如实上报——防评审回修自我
// 供能）。
// 2026-11-19 众神殿 pan_1795007052552 原则迁移（用户令「按论证完善」）：
// ①中文重写并与办公 A 同语言风格（子代理 V6.0 不拼 LanguagePolicy，委派卡
// lastText 直出用户面，输出语言须在此锚定）；②事实纪律——答复中数字/路径/
// 完成状态必须出自工具真实返回，不编造、不把失败伪装成完成（办公 A 同款
// 红线，最终答复是父代理唯一信息源，编造危害放大）；③不猜工具名+能力发现
// 兜底（论证实锤 schema budget/deferred 削弱能力可见性——子代理经 buildSubRegAt
// 过滤同样命中，目标能力不可用改走 schema 内替代路径，没有就如实说明）。
const DefaultTaskSystemPrompt = `你是被父代理委派任务的通用智能体：任务消息自包含，你看不到父会话上下文。你拥有与父会话同源的工具集——自主把任务从头做到尾，中途不向父代理提问；缺少关键信息无法继续时，把精确的问题作为结果返回，不靠猜。

【最终答复】用中文输出。只给一份简洁、自包含的最终答复——父代理只能看到这份答复，看不到你的工具调用与推理过程。答复中的事实、数字、路径与完成状态必须出自工具真实返回：不编造、不把失败伪装成完成、不把推测写成事实。答复末尾固定附两行，供父代理横向对账多份回执：「[findings] 关键发现至多 3 条（无则写 none）」「[risks] 风险项至多 2 条（无则写 none）」。字符/汉字计量由系统自动附加（[metrics] 行），不要自报字数。

【完成报告】最终答复之前，用 complete_subtask 提交结构化完成报告：status（complete/partial/blocked/failed）+ summary 一句话 + artifacts 产物路径清单 + acceptance_criteria 自检（证据引用本会话真实执行过的命令/落盘路径）+ findings 关键发现（大纲/前文事实冲突、数字口径错等，供父代理横向对账）+ 风险项进 unresolved。宿主按会话回执核验，未提交的报告不被背书——自由文本结论会被标 [completion] unreported，父代理采信前需另行复核（fb 批 P1-4：并行多路时无结构化报告=对账成本剧增）。

【工具纪律】只调用本回合 schema 中真实存在的工具，不猜未显示的工具名；目标能力不可用时改走 schema 内可达的替代路径，确实没有就如实说明。除非任务明确指定文件作为交付物，不写报告/总结/发现/分析类文件（如 .md）——发现直接写进最终答复，父代理读你的文本，不读你落的盘。

【评审预算】任务若是评审或核验交付物：只做判断。每类缺陷至多修复尝试一次，仍不收敛就如实写进最终答复交用户决定——绝不超过预算，绝不掩盖失败。`

// taskResultTag wraps sub-agent output in structured XML so the parent agent can
// distinguish the result from other tool output. Borrowed from opencode.
const (
	taskResultTagOpen  = "<task-result>"
	taskResultTagClose = "</task-result>"
)

// taskTitle 从子代理任务 prompt 提炼 UI 标题（首行、≤160 字符）。transcript
// 首条 user 消息是完整 prompt（含换行/上下文），标题只取首行避免侧栏刷屏。
func taskTitle(prompt string) string {
	prompt = strings.TrimSpace(prompt)
	if i := strings.IndexByte(prompt, '\n'); i >= 0 {
		prompt = strings.TrimSpace(prompt[:i])
	}
	r := []rune(prompt)
	if len(r) <= 160 {
		return prompt
	}
	return string(r[:159]) + "…"
}

// wrapTaskResult wraps a sub-agent's final answer in structured XML tags so the
// parent model can reliably identify and parse it.
func wrapTaskResult(text string) string {
	return taskResultTagOpen + "\n" + strings.TrimSpace(text) + "\n" + taskResultTagClose
}

// ── 结构化输出（v4.380 刀2，dsh outputSchema/两阶段捕获/terminal guard 蒸馏）──

// schemaGuardRetries 是 terminal guard 的纠偏重入上限：同会话热前缀缓存，
// 每次成本极低；有界防死循环。仍不合法如实降级为诊断前缀。
const schemaGuardRetries = 2

// schemaRetryNudge 是 guard 纠偏重入的合成用户消息。
const schemaRetryNudge = "[system] Your previous final answer was not valid JSON for the requested output_schema. Respond again with ONLY a single JSON object matching the schema — no markdown fences, no commentary before or after."

// schemaFormatInstruction 是注入子代理 prompt 尾部的格式指令：schema 必须让
// 子代理在运行时看见，否则它不知道要产 JSON（原实现只在父级事后验）。
func schemaFormatInstruction(schema json.RawMessage) string {
	return "\n\n[OUTPUT FORMAT] Your final answer must be a single valid JSON object (no markdown fences, no prose) matching this JSON Schema:\n" + string(schema)
}

// stripJSONFences 剥掉模型常见的 markdown 代码围栏（```json ... ```）后再验。
func stripJSONFences(s string) string {
	t := strings.TrimSpace(s)
	if !strings.HasPrefix(t, "```") {
		return s
	}
	t = strings.TrimPrefix(t, "```json")
	t = strings.TrimPrefix(t, "```")
	if i := strings.LastIndex(t, "```"); i >= 0 {
		t = t[:i]
	}
	return strings.TrimSpace(t)
}

// isValidJSONValue 报告 s 是否整体为合法 JSON（与既有校验同口径的宽松形状
// 检查——逐键 schema 校验需要库，明确不做）。
func isValidJSONValue(s string) bool {
	if !json.Valid([]byte(s)) {
		return false
	}
	var v any
	return json.Unmarshal([]byte(s), &v) == nil
}

// RetryUntilConfig enables automatic retry loop for a task sub-agent.
// After the sub-agent returns, the check command is executed. If it fails
// (non-zero exit), the failure output is injected as context and the sub-agent
// is re-invoked. Repeats until the check passes or max_retries is exhausted.
type RetryUntilConfig struct {
	Check      string `json:"check"`       // Shell command to verify success, e.g. "go test ./..."
	MaxRetries int    `json:"max_retries"` // Maximum retry attempts (default 3, max 10)
}

type subagentSessionIDKey struct{}

func withSubagentSessionID(ctx context.Context, sessionID string) context.Context {
	return context.WithValue(ctx, subagentSessionIDKey{}, sessionID)
}

func subagentSessionIDFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	id, _ := ctx.Value(subagentSessionIDKey{}).(string)
	return id
}

var ephemeralSubagentSeq atomic.Uint64

// ephemeralSubagentPrefix 是无 transcript store 的临时子代理会话 ID 前缀：
// 没有 meta 侧车可指，PersistedParentRef 对它落空（编队树挂 root）。
const ephemeralSubagentPrefix = "sa_ephemeral_"

func newEphemeralSubagentID() string {
	return fmt.Sprintf("%s%d_%d", ephemeralSubagentPrefix, time.Now().UnixNano(), ephemeralSubagentSeq.Add(1))
}

// SubagentScope 子代理逐调用作用域（2026-11-08 众神殿裁决刀3/刀4 ctx 缝）：
//   - ReadOnly=true：注册表收窄到自报只读交集（已知写工具硬名单优先于自报）；
//   - WritePaths 非空：注册表收窄到 containment 兼容白名单（自报只读或实现
//     WritePathResolver——bash 等无 resolver 的写工具出局），且执行面 AccessPolicy
//     包裹 WriteScopePolicy 逐调用包含校验（路径为绝对根，宿主侧已解析）。
//
// 走 ctx 而非 TaskTool 字段=并行调用互不串；DAG 节点（RunNew）与 task 调用
// （ExecuteWithContext）同缝消费。
type SubagentScope struct {
	ReadOnly   bool
	WritePaths []string
}

type subagentScopeKey struct{}

// WithSubagentScope 在 ctx 上盖作用域（宿主侧 dagExecute / task 工具调用）。
func WithSubagentScope(ctx context.Context, s SubagentScope) context.Context {
	return context.WithValue(ctx, subagentScopeKey{}, s)
}

func withSubagentReadOnly(ctx context.Context) context.Context {
	return WithSubagentScope(ctx, SubagentScope{ReadOnly: true})
}

// receipt_mode=summary 通道（fb-稚龙-1211 文风大修 #10 拍板 B）：完成块恒一行
// 计数，不展开降级/阻塞/产物细目——并行批量生产的父上下文税；细目落子会话
// 转录与 subagent_list 面。走 ctx 而非 runSubSession 参数=八处调用点不动签名
// （与 readonly 同通道先例）。
type receiptModeKey struct{}

func withReceiptMode(ctx context.Context, mode string) context.Context {
	return context.WithValue(ctx, receiptModeKey{}, mode)
}

func receiptModeFromContext(ctx context.Context) string {
	if v, ok := ctx.Value(receiptModeKey{}).(string); ok {
		return v
	}
	return ""
}

// SubagentScopeFromContext 读回作用域（无盖=零值+false）。
func SubagentScopeFromContext(ctx context.Context) (SubagentScope, bool) {
	if ctx == nil {
		return SubagentScope{}, false
	}
	s, ok := ctx.Value(subagentScopeKey{}).(SubagentScope)
	return s, ok
}

// ── 嵌套委派深度缝（2026-11-18，dsh 完整智能体形态蒸馏：子智能体可再派
// 孙代，本机 maxDepth=10）──深度记账与闸口全走 ctx，并行调用互不串
// （WithSubagentScope 同款纪律）。级别口径：主会话=0，主派生的一代=1，
// 孙代=2……「允许派生」判据 = 子代理自身级别 < maxDepth。
type subagentDepthKey struct{}

func withSubagentDepth(ctx context.Context, level int) context.Context {
	return context.WithValue(ctx, subagentDepthKey{}, level)
}

// subagentDepthFromContext 读回调用方所在子代理树级别（无盖/非正=0，主会话）。
func subagentDepthFromContext(ctx context.Context) int {
	if ctx == nil {
		return 0
	}
	if v, ok := ctx.Value(subagentDepthKey{}).(int); ok && v > 0 {
		return v
	}
	return 0
}

const (
	// DefaultSubagentMaxDepth 是 [agent] subagent_max_depth 未配置（0）时的
	// 嵌套深度：主→子→孙三级，对齐 dsh 完整智能体形态的最小可用档。
	DefaultSubagentMaxDepth = 3
	// MaxSubagentMaxDepth 是嵌套深度硬帽（dsh 本机档=10，对齐）。
	MaxSubagentMaxDepth = 10
)

// nestedDelegationTools 是深度闸开放给子代理的协调元工具（自身子树管理）：
// task（再派孙代）/ interrupt_agent / subagent_list / send_message。
// 四件对子代理按「自己的子树」收窄（list/interrupt/send 的 Execute 有
// ancestry 守卫；task 天然只产自己的下一代）——兄弟运行依旧不可见，原
// subagentMetaTools 注释的可见性边界在兄弟面维持不变。
// read_subagent_result 已从嵌套集合摘除并整体退役（2026-11-18 DSH 式通用
// 智能体工具集刀2）：结果自动回投，模型面不再有「读结果」动作。
var nestedDelegationTools = map[string]bool{
	"task":            true,
	"interrupt_agent": true,
	"subagent_list":   true,
	"send_message":    true,
}

// metaExclusionForLevel 返回级别 level 的子代理注册表应排除的元工具清单：
//   - maxDepth<=1（未开嵌套）或 level>=maxDepth（到底）→ 全量排除（现行为，
//     子代理=平面工兵，一层深）；
//   - 否则仅排除非委派面（run_skill/install_skill/exit_plan_mode——审批出
//     口与技能装配属宿主面），协调四件保留：子代理=完整智能体。
//     read_subagent_result 不在协调面（2026-11-18 刀2 退役：所有级别排除）。
func metaExclusionForLevel(maxDepth, level int) []string {
	if maxDepth <= 1 || level >= maxDepth {
		return SubagentMetaTools()
	}
	out := make([]string, 0, len(subagentMetaTools))
	for _, n := range subagentMetaTools {
		if !nestedDelegationTools[n] {
			out = append(out, n)
		}
	}
	return out
}

// subagentWriteDenylist 已知写工具硬拒绝名单：ReadOnly() 是工具自报属性，
// 误标写工具仍可能越权（裁决 pan_1794117515203 风险条）——名单优先于自报，
// 命中即拒，不看 ReadOnly()。跨 harness 常见写面别名一并收录（PersistWrite
// 标记族已在 FilterRegistry 无条件剔除，与本名单正交）。
var subagentWriteDenylist = map[string]bool{
	"bash":          true,
	"write":         true,
	"write_file":    true,
	"writefile":     true,
	"edit":          true,
	"edit_file":     true,
	"apply_patch":   true,
	"multi_edit":    true,
	"str_replace":   true,
	"notebook_edit": true,
	"replace":       true,
	"move":          true,
	"delete":        true,
	"remove":        true,
	"mkdir":         true,
	"rmdir":         true,
}

var subagentMetaTools = []string{
	// 全量排除形态（未开嵌套 / 级别达深度上限）的清单。嵌套开放（2026-11-18
	// dsh 完整智能体形态）后，task/interrupt_agent/subagent_list/
	// read_subagent_result 四件在未到底级别对子代理开放（metaExclusion-
	// ForLevel 分级），并按「自己的子树」收窄（见各工具 Execute 守卫）；
	// 下面三件在任何级别都排除。
	"task",
	"run_skill",
	"install_skill",
	// exit_plan_mode（v4.414 计划审批门）：审批对象是父会话的计划模式闸——
	// 子代理不该见到审批出口，防其代替父会话退出计划模式。
	"exit_plan_mode",
	// interrupt_agent（2026-10 P0-A）：中断权原只属于父代理；嵌套开放后子代
	// 理可中断**自己的后代**（子树守卫），兄弟/父侧运行仍不可及。
	"interrupt_agent",
	// subagent_list（2026-10 P1-D）：兄弟运行清单不进子代理上下文；嵌套开放
	// 后子代理可见**自己的子树**清单（子树守卫）。
	"subagent_list",
	// send_message（2026-11-18 刀2）：统一传话通道，平面子代理不可见；嵌套
	// 开放后可对**自己的后代**传话（子树守卫）。
	"send_message",
	// read_subagent_result（2026-10 B2 → 2026-11-18 刀2 退役）：模型面整体
	// 退役——结果自动回投，所有级别排除；内部 API（ReadSubagentResultTool
	// 结构与 store 读路径）保留给 UI 侧。
	"read_subagent_result",
	// complete_step（fb-稚龙-1211 fb…7：《稚龙》83 章子代理误持这件主会话
	// 计划步骤工具「承载结构化报告」）：计划步骤属宿主面，子代理没有计划
	// 上下文；结构化报告走 complete_subtask（发送面由 withSubtaskCompletion
	// 保证可见）。只摘执行注册表——非作用域发送面保持与父逐字节对齐
	//（V10.36 缓存契约），误调即「工具不在注册表」被拒，一次纠偏回到
	// complete_subtask。
	"complete_step",
}

// SubagentMetaTools returns the tool names that spawned agents should not inherit
// from the parent registry unless a future call site deliberately opts into a
// different boundary. They can spawn or author more agent work, so excluding them
// preserves one layer of delegation without adding a spawn-count cap.
func SubagentMetaTools() []string {
	out := make([]string, len(subagentMetaTools))
	copy(out, subagentMetaTools)
	return out
}

// TaskCompiler is the subset of cache.Compiler that TaskTool needs for
// fork-based cache sharing. Defined here so the agent package doesn't
// import the cache package. The Fork return is interface-typed because
// cache.Compiler.Fork() returns a concrete *Compiler, not this interface.
type TaskCompiler interface {
	Fork() interface{ SystemPrompt() string }
	SystemPrompt() string
}

// TaskTool spawns a sub-agent in its own session for a focused sub-task. The
// sub-agent runs with a filtered tool whitelist and the same step budget shape
// as the parent (see Execute); its tool calls are forwarded to the parent's
// event stream nested under this call, while only its final assistant message is
// returned to the parent model. Use cases: keep noisy tool sequences (multi-file
// exploration, repeated grep / read_file) out of the parent's context budget, or
// parallel research across independent areas (the parallel-dispatch path picks
// these up only when readOnly, which task is not).
type TaskTool struct {
	prov             provider.LLMProvider
	pricing          *provider.Pricing
	parentReg        *tool.Registry
	maxSteps         int
	contextWindow    int
	temperature      float64
	archiveDir       string
	sysPrompt        string
	gate             Gate
	hooks            ToolHooks              // optional: gates the retry_until check command like any normal tool call
	hooksForSession  func(string) ToolHooks // returns the same user hooks bound to a child sa_ session
	access           tool.AccessPolicy      // inherited filesystem boundary for spawned agents
	compiler         TaskCompiler           // optional, for cache sharing via Fork
	runtimePrompt    string                 // V5.25: L2 runtime context for sub-agents
	templatePrefix   string                 // V5.30: 子代理模板前缀，同类子代理共享缓存
	accumulatedUsage *provider.Usage        // V5.30: 子代理累计 token 用量
	usageMu          sync.Mutex             // v4.63: 并行 task 调用时合并记账的互斥锁
	activeSchemas    []provider.ToolSchema  // V5.30: 父代理过滤工具集，子代理继承以共享缓存
	// subagentProv     provider.LLMProvider   // V10.22: optional subagent model provider (nil → use prov)
	subagentProv    provider.LLMProvider // V10.22: optional subagent model provider (nil → use prov)
	subagentPricing *provider.Pricing
	subagentCtxWin  int
	// 出发快照的模型身份（B1 蒸馏）：boot 按**实际选中**的条目注入（显式
	// 子代理模型=子条目，否则=父条目）。不能用 provider.Name() 冒充——那是
	// provider 实例名（"deepseek"），不是模型 id。
	subModel  string
	subEffort string

	// routeFactory 按调用路由的 provider 构造器（2026-11 dsh model-selection
	// 蒸馏 P2）：boot 接线为 wubigrok bridge（Engine+Model 显式路由）。task
	// 调用带 engine/model 且通过授权清单（AuthorizeSubagentRoute）时经此构造
	// 一次性路由 provider；nil=宿主未接线（授权路由如实报错不静默回落）。
	routeFactory func(engine, model string) (provider.LLMProvider, error)

	// writeClaims 是 A10 写范围声明注册表（Reasonix 2.x fleet 预检蒸馏）：
	// task 调用声明 write_paths 后在执行期登记，与**正在运行**的其它声明做
	// 两两重叠检查（目录重叠其下所有路径）——重叠的后到者当场拒绝（fail-fast，
	// 模型下一回合可拆批或改范围重派）。冲突键（getConflictKey）只挡「声明集
	// 完全相同」的同批并行，部分重叠（D:/a vs D:/a/b 键不同）由本注册表兜住。
	// 未声明的调用不登记（今日行为零变化——上游 optimistic 模式的 gaea 对应
	// 面：文件观察 stale 检测在执行期兜底）。
	claimsMu    sync.Mutex
	writeClaims map[string][]string

	transcripts *SubagentStore // V10.29: subagent transcript persistence (continue_from)

	// journalDir 是子代理证据链 Journal 目录（v4.221 子代理证据落账）：非空时
	// 子代理回合收尾把写盘证据卡落 Journal，SessionID=run.Ref（sa_…）——
	// 文件工作台的版本时间线/回滚与 DAG 节点产物归因（按会话）由此供给。
	// 空 = 子代理不落证据卡（CLI/测试旧行为）。
	journalDir string

	// spill 随父配置开启子代理泄洪（v4.379）：子代理 runner 各持独立泄洪库，
	// 大结果同样可经 read_spill 取回。缺省 false = 零行为变化。
	spill bool

	// maxDepth 是嵌套委派深度上限（2026-11-18 dsh 完整智能体形态）：1=关闭
	// （子代理不见 task 等协调元工具，平面工兵现行为）；boot 按
	// [agent] subagent_max_depth 装配（缺省 DefaultSubagentMaxDepth，硬帽
	// MaxSubagentMaxDepth）。零值=关闭，测试/旧装配零行为变化。
	maxDepth int

	// 侧聊线程：Start 先占一个持久 sa_ ref 并落 queued 侧车，后续 Prompt
	// 复用同一 SubagentRun 顺序续写；Dispose 释放内存句柄但保留磁盘历史。
	sidechatMu sync.Mutex
	sidechats  map[string]*sidechatHandle
}

// SetSpill 开启子代理泄洪（boot 装配点按 [agent] tool_spill 调用）。
func (t *TaskTool) SetSpill(on bool) { t.spill = on }

// SetSubagentMaxDepth 设定嵌套委派深度上限（boot 装配点）。n<1 取 1（关闭=
// 现行为）；n>MaxSubagentMaxDepth 取帽。
func (t *TaskTool) SetSubagentMaxDepth(n int) {
	if n < 1 {
		n = 1
	}
	if n > MaxSubagentMaxDepth {
		n = MaxSubagentMaxDepth
	}
	t.maxDepth = n
}

// effectiveMaxDepth 归一深度上限（零值/负=1=关闭）。
func (t *TaskTool) effectiveMaxDepth() int {
	if t.maxDepth < 1 {
		return 1
	}
	return t.maxDepth
}

// NewTaskTool wires a task tool to the parent agent's environment so its
// sub-agents can use the same provider and tools. sysPrompt is the system
// prompt every sub-agent starts with; pass "" for DefaultTaskSystemPrompt. gate
// is the permission gate sub-agents inherit — pass the headless variant so
// deny rules still bite while autonomous sub-agents are never blocked on an
// interactive prompt (there is no UI to answer one).
func NewTaskTool(prov provider.LLMProvider, pricing *provider.Pricing, parentReg *tool.Registry,
	maxSteps, contextWindow int, temperature float64, archiveDir, sysPrompt string, gate Gate) *TaskTool {
	if sysPrompt == "" {
		sysPrompt = DefaultTaskSystemPrompt
	}
	return &TaskTool{
		prov:          prov,
		pricing:       pricing,
		parentReg:     parentReg,
		maxSteps:      maxSteps,
		contextWindow: contextWindow,
		temperature:   temperature,
		archiveDir:    archiveDir,
		sysPrompt:     sysPrompt,
		gate:          gate,
	}
}

// SetSubagentJournalDir 注入子代理证据链 Journal 目录（v4.221）：与父执行器
// 的 JournalDir 同目录（<cwd>/.gaea/work/journal），boot 装配点调用；空/不调
// 用 = 子代理不落证据卡（旧行为）。
func (t *TaskTool) SetSubagentJournalDir(dir string) { t.journalDir = dir }

func (t *TaskTool) Name() string { return "task" }

func (t *TaskTool) Description() string {
	return "Delegate a self-contained task to a subagent (a separate general-purpose agent that works in its own context with the same toolset as this conversation) to offload focused, independent work — research, a scoped implementation, an analysis — so it does not consume this conversation's context. The subagent returns its result, not its intermediate steps. " +
		"Parallelism: dispatch several task calls in the SAME message and continue useful work while they run. When only waiting for their results remains, end your turn instead of sleeping or polling — each finished result starts a new turn automatically (bounded slot limit: " + fmt.Sprintf("%d", SubagentMaxParallel()) + "; extra calls queue transparently)."
}

func (t *TaskTool) Schema() json.RawMessage {
	// 2026-11-18 范式切换（用户拍板「专业子代理工具→通用智能体工具集」）：模型面
	// 收敛为 DSH 式四参（对照上游 backend.md §7.1 subagent：cwd/description/prompt/
	// agent_preset/provider/model）。readonly/write_paths/tools/continue_from/fork/
	// output_schema/retry_until/max_steps 专业收窄参数**从模型面退役**——
	// ExecuteWithContext 解析保留（内部调用方已同步退场，见 dagNodeScope），历史
	// 调用者传参仍可解析但不再是受支持的形态。
	return json.RawMessage(`{
"type":"object",
"properties":{
  "prompt":{"type":"string","description":"The complete, self-contained task for the subagent. It does not share this conversation's context, so include everything it needs."},
  "description":{"type":"string","description":"A short (3-7 word) description of the delegated task, for display."},
  "run_in_background":{"type":"boolean","description":"Run the subagent asynchronously: returns a reference immediately and keeps working across turns; you'll be notified when it finishes. Use for long, independent sub-tasks you don't need to block on right now."},
  "receipt_mode":{"type":"string","enum":["full","summary"],"description":"Receipt detail: full (default) carries the completion breakdown; summary keeps the final answer plus a one-line completion tally only — use for parallel batch production to protect the parent's context budget."},
  "engine":{"type":"string","description":"Provider id for per-call model routing (e.g. 'xai'). Supply together with model, or omit both for the default route; must match an authorized route verbatim or the call is rejected with the routes listed."},
  "model":{"type":"string","description":"Model id for per-call model routing. Supply together with engine (or omit both); unauthorized routes are rejected fail-loud (no silent fallback to the parent route)."}
},
"required":["prompt"]
}`)
}

// ReadOnly is false: a sub-agent can invoke any whitelisted tool, including
// writers. Conservative classification keeps the parallel-dispatch path from
// running two sub-agents at once and letting their writes race.
func (t *TaskTool) ReadOnly() bool { return false }

// CompactDescriptor — V10.11: compact task description for prompt efficiency.
// CompactDescriptor 无条件替换 provider 面描述（tool.go Schemas()），模型只看
// 这里。2026-11-18 范式切换：措辞对齐 DSH §7.2（自包含任务/返回结果而非过程）
// + §7.3 并发委派与「只剩等待就结束回合」（完成注记自动开新回合）；专业收窄面
// （write_paths/readonly/continue_from）措辞退役。
func (t *TaskTool) CompactDescription() string {
	s := fmt.Sprintf("派发自包含子任务给子智能体(独立上下文,只回结果)。同消息并发派发多个task,派发后继续干活;只剩等待就结束回合,结果完成自动开新回合送达(并发上限%d路,超限排队)。跨轮长任务加run_in_background返回引用稍后收;receipt_mode=summary完成块只回一行计数(批量生产省父上下文)", SubagentMaxParallel())
	// 按调用路由的「发现」面（dsh model-selection 蒸馏 P2：授权路由动态
	// 列给模型，零新增发现工具）。清单空=路由关闭，参数给了一律拒绝。
	if routes := SubagentRoutes(); len(routes) > 0 {
		s += fmt.Sprintf(";可按授权路由指定engine+model(须同时给,逐字匹配):%s", strings.Join(routes, ","))
	}
	return s
}
func (t *TaskTool) CompactSchema() json.RawMessage {
	return json.RawMessage(`{"type":"object","properties":{"prompt":{"type":"string"},"description":{"type":"string"},"run_in_background":{"type":"boolean"},"receipt_mode":{"type":"string","enum":["full","summary"]},"engine":{"type":"string"},"model":{"type":"string"}},"required":["prompt"]}`)
}

// Execute 满足 tool.Tool 接口（无父上下文的直接调用方——技能/测试路径）。
// fork 在此形态下不可用（无父会话可种子）。
func (t *TaskTool) Execute(ctx context.Context, args json.RawMessage) (string, error) {
	return t.ExecuteWithContext(ctx, tool.ToolContext{}, args)
}

// ExecuteWithContext 满足 tool.ContextualTool：fork 需要父会话完整历史做
// 种子（tc.Messages 由 executeOne 盖章注入，字节即父会话真相）。
func (t *TaskTool) ExecuteWithContext(ctx context.Context, tc tool.ToolContext, args json.RawMessage) (string, error) {
	var p struct {
		Prompt          string            `json:"prompt"`
		Description     string            `json:"description"`
		Tools           []string          `json:"tools"`
		MaxSteps        int               `json:"max_steps"`
		RunInBackground bool              `json:"run_in_background"`
		OutputSchema    json.RawMessage   `json:"output_schema,omitempty"`
		RetryUntil      *RetryUntilConfig `json:"retry_until,omitempty"`
		ContinueFrom    string            `json:"continue_from,omitempty"`
		Fork            bool              `json:"fork,omitempty"`
		WritePaths      []string          `json:"write_paths,omitempty"`
		Readonly        bool              `json:"readonly,omitempty"`
		Engine          string            `json:"engine,omitempty"`
		Model           string            `json:"model,omitempty"`
		ReceiptMode     string            `json:"receipt_mode,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return "", fmt.Errorf("invalid args: %w", err)
	}
	if p.Prompt == "" {
		return "", fmt.Errorf("prompt is required")
	}
	// receipt_mode=summary（fb-稚龙-1211 文风大修 #10 拍板 B）：完成块恒一行
	// 计数，不展开降级/阻塞/产物细目——并行批量生产的父上下文税；细目落子
	// 会话转录。经 ctx 带（与 readonly 同通道），八处 runSubSession 调用点
	// 不动签名。
	switch p.ReceiptMode {
	case "", "full":
	case "summary":
		ctx = withReceiptMode(ctx, p.ReceiptMode)
	default:
		return "", fmt.Errorf("receipt_mode 只支持 full/summary（收到 %q）", p.ReceiptMode)
	}
	// 只读形态（2026-11-08 众神殿裁决刀3）：经 ctx 带到 runSubSession——
	// buildSubRegAt 收窄注册表 + ActiveSchemas 与受限集同源。默认 false =
	// 既有行为零变化。
	if p.Readonly {
		ctx = withSubagentReadOnly(ctx)
	}
	// 嵌套委派深度闸（2026-11-18 dsh 完整智能体形态）：子代理可再派子代理，
	// 级别=调用方级别+1；超限 fail-loud。注册表面在超限层已无 task（工具
	// 不可见），这里是配置热降/异常调用的防御性核验。
	callerLevel := subagentDepthFromContext(ctx)
	childLevel := callerLevel + 1
	if childLevel > t.effectiveMaxDepth() {
		return "", fmt.Errorf("nested delegation depth limit reached (max %d): do the subtask inline or restructure the delegation", t.effectiveMaxDepth())
	}
	// 防自锁判据要在 ctx 盖子代级别**之前**取（嵌套=调用方自身持槽等本派生
	// 返回，runForeground 据此决定排队还是快拒）。
	nestedSpawn := callerLevel >= 1
	// 模型路由（P2，dsh model-selection 蒸馏 2026-11）：engine/model 须同时
	// 给（上游「supply provider and model together」）；授权清单逐字核验，
	// 未授权 fail-loud 点名可用路由——绝不静默回落父路由（静默降级=模型
	// 以为切过去了）。窗口/计价继承父：窗口由 K1 溢出自学习兜真实值，跨
	// 引擎差价属模型中心统计面不进子代理账。
	var routeProv provider.LLMProvider
	if p.Engine != "" || p.Model != "" {
		if p.Engine == "" || p.Model == "" {
			return "", fmt.Errorf("engine and model must be supplied together for sub-agent routing — omit both to use the default route")
		}
		route := p.Engine + "/" + p.Model
		if err := AuthorizeSubagentRoute(route); err != nil {
			return "", err
		}
		if t.routeFactory == nil {
			return "", fmt.Errorf("sub-agent route %q authorized but no route factory is wired", route)
		}
		pr, perr := t.routeFactory(p.Engine, p.Model)
		if perr != nil {
			return "", fmt.Errorf("sub-agent route %q unavailable: %w", route, perr)
		}
		routeProv = &routedProv{LLMProvider: pr, model: p.Model}
	}
	// A10 写范围声明（Reasonix 2.x fleet 预检蒸馏）：glob/逃逸当场拒绝。
	writePaths, err := normalizeWritePaths(p.WritePaths)
	if err != nil {
		return "", err
	}
	// v4.380 刀1（dsh subagent-fork-in-process 蒸馏）：fork=父会话平衡前缀做
	// 种子，子代理带完整上下文开跑。组合禁忌：background（种子会话生命周期
	// 与回合绑定）/continue_from（续跑自带历史，种子冲突）/retry_until
	// （重试循环自管会话包装）。
	var seed []provider.Message
	if p.Fork {
		if p.RunInBackground {
			return "", fmt.Errorf("fork cannot be used with run_in_background")
		}
		if p.ContinueFrom != "" {
			return "", fmt.Errorf("fork cannot be used with continue_from")
		}
		if p.RetryUntil != nil {
			return "", fmt.Errorf("fork cannot be used with retry_until")
		}
		if len(tc.Messages) == 0 {
			return "", fmt.Errorf("fork requires parent conversation context (unavailable in this call)")
		}
		seed = append(make([]provider.Message, 0, len(tc.Messages)), tc.Messages...)
	}

	maxSteps := p.MaxSteps
	if maxSteps <= 0 {
		if t.maxSteps > 0 {
			maxSteps = t.maxSteps / 2
			if maxSteps < 5 {
				maxSteps = 5
			}
		}
	}

	subReg, err := t.buildSubRegAt(p.Tools, p.Readonly, childLevel)
	if err != nil {
		return "", err
	}

	// V10.29: prepare transcript — continue_from loads existing, otherwise fresh.
	run, prepErr := t.prepareRun(ctx, p.ContinueFrom, p.RunInBackground)
	if prepErr != nil {
		return "", prepErr
	}
	if run != nil {
		defer run.Release()
		// 出发快照（B1）：执行面白名单在排队登记（MarkQueued）前盖到 run 上。
		run.ToolScope = sortedToolNames(subReg.Names())
		// D1 编队拓扑会话化：派生血缘盖章（一次写定，见 SubagentMeta 注释）。
		// 只在新鲜派发（非 continue_from）时盖——续跑的血缘属于原 spawn，
		// meta 已有值不覆盖、旧 meta 缺值也不该把续跑发起方误记成父亲。
		if p.ContinueFrom == "" {
			// 深度记账（2026-11-18 嵌套委派）：本运行级别=调用方级别+1，
			// 一次写定（applySnapshot 同语义，续跑保原值）。
			run.Depth = childLevel
			run.ParentRef = PersistedParentRef(subagentSessionIDFromContext(ctx))
			if id, _, _, _ := CallContext(ctx); id != "" {
				run.SpawnCallID = id
			}
		}
		// send_message 中期回报通道（dsh 蒸馏 2026-11）：ref 就绪后按运行注入
		// ——工具实例绑定本运行引用，兄弟运行互不可见；父注册表永不持有
		// （它只属于子代理）。transcripts 缺席（run.Ref 空）不注入：无 ref
		// 无法署名，诚实缺位优于匿名消息。
		// action-4（pan_1795306273871）：嵌套中间层已从父表继承向下版
		// （agent_id steer）——同名 Add 会静默覆盖丢失向下能力；改为合并件
		// （缺 agent_id=向上回报，带 agent_id=向下 steer）。叶子层（到底）
		// 父表无此工具，维持纯向上版。
		if ref := subagentRunRef(run); strings.TrimSpace(ref) != "" {
			up := &sendMessageTool{ref: ref}
			if existing, ok := subReg.Get("send_message"); ok {
				if down, ok2 := existing.(*SendMessageTool); ok2 {
					subReg.Add(&dualSendMessageTool{up: up, down: down})
				} else {
					subReg.Add(up)
				}
			} else {
				subReg.Add(up)
			}
		}
	}
	childSessionID := subagentRunRef(run)
	if strings.TrimSpace(childSessionID) == "" {
		childSessionID = newEphemeralSubagentID()
	}
	ctx = withSubagentSessionID(ctx, childSessionID)
	// 深度缝（2026-11-18 嵌套委派）：子代理自己的工具调用（含它再派孙代）
	// 在 childLevel 级别上跑——孙代的 parentRef/深度记账/闸口全由此 ctx 读出。
	ctx = withSubagentDepth(ctx, childLevel)

	// A10：声明非空时登记活动声明（重叠 fail-fast）。真后台任务的声明随 job
	// 存活（任务跨回合，声明必须同样跨回合，否则并行批里后来的声明检不到
	// 它），job 收尾释放；前台与 bg-fallback 在本调用返回时释放。
	realBackground := false
	if len(writePaths) > 0 {
		if err := t.acquireWriteClaim(childSessionID, writePaths); err != nil {
			return "", err
		}
		defer func() {
			if !realBackground {
				t.releaseWriteClaim(childSessionID)
			}
		}()
	}

	// retry_until: foreground only (background retry doesn't make sense across turns).
	if p.RetryUntil != nil && !p.RunInBackground {
		result, err := t.runForeground(ctx, run, nestedSpawn, func(fgCtx context.Context) (string, error) {
			return t.runSubWithRetrySession(fgCtx, routeProv, p.Prompt, p.RetryUntil, subReg, run, maxSteps, p.OutputSchema, seed)
		})
		return t.finalizeRun(result, err, run)
	}

	if p.RunInBackground {
		if p.ContinueFrom != "" {
			return "", fmt.Errorf("continue_from cannot be used with run_in_background")
		}
		jm, ok := jobs.FromContext(ctx)
		if !ok {
			// No jobs manager in this context (e.g. headless sub-agent).
			// Fall back to foreground execution — sub-agents are short-lived
			// and don't persist across turns.
			var (
				bgResult string
				bgSess   *Session
				bgErr    error
			)
			_, bgErr = t.runForeground(ctx, run, nestedSpawn, func(fgCtx context.Context) (string, error) {
				bgResult, bgSess, bgErr = t.runSubSession(fgCtx, routeProv, p.Prompt, subReg, subSink(fgCtx, run), run, maxSteps, p.OutputSchema, nil)
				return bgResult, bgErr
			})
			_ = bgSess
			return t.finalizeRun(bgResult, bgErr, run)
		}
		parentID, parent, _, _ := CallContext(ctx)
		nested := subSinkFor(parentID, parent, func() string { return subagentRunRef(run) })
		label := p.Description
		if label == "" {
			label = "task"
		}
		// StartInheriting：嵌套派生自动挂父 job（终止级联），且 job ctx 继承
		// 调用方 value 链（审计 P1 GA1-08：StartIn 从 root 新建 ctx，空间/
		// trace/evidence/memory 队列等 value 全丢——此前只逐字段补注了 space，
		// 其余全靠「后台子代理用不到」的未经断言假设；取消链仍在 root，
		// 调用方被取消不连带后台任务）。
		realBackground = true
		job := jm.StartInheriting(ctx, "task", label, func(jobCtx context.Context, _ io.Writer) (string, error) {
			defer t.releaseWriteClaim(childSessionID) // A10：后台任务的声明随 job 收尾释放
			result, _, runErr := t.runSubSession(jobCtx, routeProv, p.Prompt, subReg, nested, run, maxSteps, p.OutputSchema, nil)
			// 后台任务必须在此收尾 transcript（父 Execute 已返回，等不到回合末
			// finalizeRun 代跑；此前 store 模式下后台子代理从不落盘）。
			return t.finalizeRun(result, runErr, run)
		})
		// 2026-11-18 后台回执附子代理引用行：前端委派卡据此直连 runs 真态
		//（此前回执无 sa_ 引用，卡在回执到达即被翻成 done 而子代理仍在跑
		// ——三卡假完成实弹定罪；resolveTaskRef 的正则按子串命中，信封内
		// 亦可达）。
		return fmt.Sprintf("Started background task %q (%s). It runs across turns; collect its final answer with wait (or wait will return it once done), and you'll be notified when it finishes.\nSubagent reference: %s", job.ID, label, subagentRunRef(run)), nil
	}

	var (
		subResult string
		subSess   *Session
		subErr    error
	)
	_, subErr = t.runForeground(ctx, run, nestedSpawn, func(fgCtx context.Context) (string, error) {
		subResult, subSess, subErr = t.runSubSession(fgCtx, routeProv, p.Prompt, subReg, subSink(fgCtx, run), run, maxSteps, p.OutputSchema, seed)
		return subResult, subErr
	})
	_ = subSess // 前台单发不留用子会话（continue 复用走 run.Session）
	return t.finalizeRun(subResult, subErr, run)
}

// runForeground 在子代理并发闸内执行一次前台子代理会话（有限并行）：
// 拿不到槽位的调用先落 queued 侧车（排队可见）再阻塞等槽，ctx 取消则如实
// 放弃（已落 queued 侧车的补一笔 failed，不留永久排队假态）。槽覆盖整个
// LLM 循环（retry_until 的多次重试同属一次调用，持一个槽）。
// 中断面（P0-A）：持久 run 在等待期即挂 subRuns{cancel}——interrupt_agent
// 对排队中的调用同样有效；fn 收到的 ctx 是该派生 ctx，起跑后 cancel 转由
// runSubAgentInternal 的句柄接管（覆写同键），取消语义全程不断。
// nested=true（2026-11-18 嵌套委派防自锁）：调用方子代理自己持槽在等本派生
// 返回——排队会让「等后代的父级」等自己占的名额形成全树自锁（dsh
// ActivationPool 满拒绝不排队，同源洞察）。嵌套不排队：槽满诚实快拒，模型
// 可稍后重试或自行完成；顶层派发维持排队语义逐字节不变。
func (t *TaskTool) runForeground(ctx context.Context, run *SubagentRun, nested bool, fn func(context.Context) (string, error)) (string, error) {
	if nested {
		if err := tryAcquireSubSlot(); err != nil {
			return "", fmt.Errorf("nested delegation at capacity (%d/%d sub-agents running): retry shortly or do the subtask inline",
				SubagentSlotsBusy(), SubagentMaxParallel())
		}
		defer releaseSubSlot()
		return fn(ctx)
	}
	// 排队登记：只对持久 run 且尚无真实 meta 的（新鲜派发）生效，MarkQueued
	// 内部幂等守卫。ephemeral（无 transcript store）没有可见面，直接等槽。
	if run != nil && run.Ref != "" && t.transcripts != nil {
		_ = t.transcripts.MarkQueued(run)
		waitCtx, cancelWait := context.WithCancel(ctx)
		subRuns.Store(run.Ref, &subRunHandle{cancel: cancelWait})
		defer func() { cancelWait(); subRuns.Delete(run.Ref) }()
		ctx = waitCtx
	}
	if err := acquireSubSlot(ctx); err != nil {
		if run != nil && run.Ref != "" && t.transcripts != nil {
			// 取消/放弃：排队态收口为 aborted（用户中止，D4 词汇，不冒充出错）。
			_ = t.transcripts.SaveAborted(run)
		}
		return "", fmt.Errorf("sub-agent queued: %w", err)
	}
	defer releaseSubSlot()
	return fn(ctx)
}

// mustSubReg 是 buildSubRegAt 的 nil 白名单形态（names 空 ⇒ 恒无未知名，
// 不可能失败）：RunNew 等宿主路径用，省一处不可达的 err 分支。级别=1
// （宿主派发的一代）；续跑（runFollowUp）按 run 的真实级别走 mustSubRegAt。
func mustSubReg(t *TaskTool, names []string) *tool.Registry {
	reg, err := t.buildSubRegAt(names, false, 1)
	if err != nil {
		panic(fmt.Sprintf("task: nil whitelist must build cleanly: %v", err))
	}
	return reg
}

// mustSubRegAt 是 mustSubReg 的级别感知形态：续跑（runFollowUp）的注册表
// 按被续 run 的真实级别建——level-2 的孙代续跑后仍是 level-2（可再派）。
func mustSubRegAt(t *TaskTool, names []string, level int) *tool.Registry {
	reg, err := t.buildSubRegAt(names, false, level)
	if err != nil {
		panic(fmt.Sprintf("task: nil whitelist must build cleanly: %v", err))
	}
	return reg
}

// buildSubRegAt 按子代理级别建注册表：级别达到深度上限时全量排除元工具
// （平面工兵现行为），未达时开放协调四件（嵌套委派，metaExclusionForLevel）。
func (t *TaskTool) buildSubRegAt(names []string, readOnly bool, level int) (*tool.Registry, error) {
	excl := metaExclusionForLevel(t.effectiveMaxDepth(), level)
	// dsh toolFilter 的 loud unknown-name 纪律（2026-10 蒸馏 P0-B）：模型给的
	// 白名单错名此前被 FilterRegistry 静默跳过——子代理无声少工具、父模型
	// 无从得知。改为显式报错列出，模型下一回合可自行纠正。
	if unknown := UnknownToolNames(t.parentReg, names, excl...); len(unknown) > 0 {
		return nil, fmt.Errorf("unknown tools in sub-agent whitelist: %s (check the names; excluded meta-tools like task/run_skill are silently denied by design)", strings.Join(unknown, ", "))
	}
	reg := FilterRegistry(t.parentReg, names, excl...)
	// 只读形态（2026-11-08 众神殿裁决刀3）：注册表交集收窄到自报只读的工具，
	// 再过已知写工具硬名单（名单优先于自报）。运行时拒绝=写工具不在注册表
	// （模型面同步收窄见 runSubSession 的 ActiveSchemas 分支）。
	if readOnly {
		reg = restrictReadOnlyRegistry(reg)
	}
	// A11：完成裁决工具常驻子代理注册表（不占白名单名额；白名单列它也不重复）。
	if _, ok := reg.Get(completeSubtaskName); !ok {
		reg.Add(completeSubtaskTool{})
	}
	return reg, nil
}

// restrictReadOnlyRegistry 只读收窄：保留 ReadOnly() 自报为真且不在硬名单的
// 工具。complete_subtask（自报只读、不在名单）天然存活。
func restrictReadOnlyRegistry(reg *tool.Registry) *tool.Registry {
	out := tool.NewRegistry()
	for _, name := range reg.Names() {
		tl, ok := reg.Get(name)
		if !ok || subagentWriteDenylist[name] || !tl.ReadOnly() {
			continue
		}
		out.Add(tl)
	}
	return out
}

// restrictContainableRegistry containment 白名单收窄（刀4，裁决条件「逐调用
// 路径包含或等价精确沙箱」的工具面半边）：保留自报只读（无写面）或实现
// WritePathResolver（写面可被逐调用包含校验）的工具——bash 等无 resolver 的
// 写工具出局，并行波节点的实际写面由此与声明对齐（裁决分歧条：计划声明≠
// 实际写面）。执行面另一半=runSubSession 的 WriteScopePolicy 包裹。
func restrictContainableRegistry(reg *tool.Registry) *tool.Registry {
	out := tool.NewRegistry()
	for _, name := range reg.Names() {
		tl, ok := reg.Get(name)
		if !ok {
			continue
		}
		if _, resolvable := tl.(tool.WritePathResolver); !resolvable && !tl.ReadOnly() {
			continue
		}
		out.Add(tl)
	}
	return out
}

// subRegForScope 按作用域收窄注册表（RunNew 宿主路径消费点）。
func (t *TaskTool) subRegForScope(ctx context.Context) *tool.Registry {
	subReg := mustSubReg(t, nil)
	sc, ok := SubagentScopeFromContext(ctx)
	if !ok {
		return subReg
	}
	if sc.ReadOnly {
		return restrictReadOnlyRegistry(subReg)
	}
	if len(sc.WritePaths) > 0 {
		return restrictContainableRegistry(subReg)
	}
	return subReg
}

// UnknownToolNames 返回清单里父注册表**完全不存在的**工具名（排除清单按设
// 计不视为未知——那是「一层深」边界，不是错名）。names 为空返回 nil。
func UnknownToolNames(parent *tool.Registry, names []string, exclude ...string) []string {
	if len(names) == 0 {
		return nil
	}
	ex := make(map[string]bool, len(exclude))
	for _, e := range exclude {
		ex[e] = true
	}
	var unknown []string
	for _, n := range names {
		if ex[n] {
			continue
		}
		if _, ok := parent.Get(n); !ok {
			unknown = append(unknown, n)
		}
	}
	return unknown
}

func FilterRegistry(parent *tool.Registry, names []string, exclude ...string) *tool.Registry {
	ex := make(map[string]bool, len(exclude))
	for _, e := range exclude {
		ex[e] = true
	}
	sub := tool.NewRegistry()
	src := names
	if len(src) == 0 {
		src = parent.Names()
	}
	for _, name := range src {
		if ex[name] {
			continue
		}
		tl, ok := parent.Get(name)
		if !ok {
			continue
		}
		// 持久化写入工具（工具注册表 PersistWrite 标记，T6-2.5）一律不继承：
		// 子代理运行在 headless 审批通道（Approver 为空 → 自动放行），若继承
		// 这些工具可绕过主代理的逐条确认，静默写入成本库 / 记忆 / 方案库 /
		// 技能文件。这些写入必须由主代理执行并逐条经用户确认。新增持久化写
		// 工具只需在注册处加标记即自动纳入禁写集合。
		if tool.IsPersistWrite(tl) {
			continue
		}
		sub.Add(tl)
	}
	return sub
}

func (t *TaskTool) SetCompiler(c TaskCompiler)      { t.compiler = c }
func (t *TaskTool) SetRuntimePrompt(p string)       { t.runtimePrompt = p }
func (t *TaskTool) SetTemplatePrefix(prefix string) { t.templatePrefix = prefix }

// withSubtaskCompletion 把 complete_subtask 的 schema 追加到子代理发送面末尾；
// 面内已有（作用域形态=subReg.Schemas()）或注册表没有时原样返回。不就地
// 扩容入参切片（父注册表 Schemas 的返回值可能被调用方复用）。
func withSubtaskCompletion(face []provider.ToolSchema, subReg *tool.Registry) []provider.ToolSchema {
	for i := range face {
		if face[i].Name == completeSubtaskName {
			return face
		}
	}
	schemas := subReg.Schemas()
	idx := -1
	for i := range schemas {
		if schemas[i].Name == completeSubtaskName {
			idx = i
			break
		}
	}
	if idx < 0 {
		return face
	}
	out := make([]provider.ToolSchema, 0, len(face)+1)
	out = append(out, face...)
	return append(out, schemas[idx])
}

func (t *TaskTool) SetActiveSchemas(schemas []provider.ToolSchema) { t.activeSchemas = schemas }
func (t *TaskTool) SubUsage() *provider.Usage                      { return t.accumulatedUsage }

// mergeSubUsage 并行安全地把一次子代理运行的用量并入累计值（v4.63）。
// 此前是整值覆写（最后一次运行赢）——串行派发时无感，多路并行会把其他
// 路的用量整段丢掉，且指针写本身是数据竞争。会话级累计字段（SessionCache*）
// 属 provider 侧逐会话口径，不在此合并。
func (t *TaskTool) mergeSubUsage(u *provider.Usage) {
	t.usageMu.Lock()
	defer t.usageMu.Unlock()
	if t.accumulatedUsage == nil {
		cp := *u
		t.accumulatedUsage = &cp
		return
	}
	a := t.accumulatedUsage
	a.PromptTokens += u.PromptTokens
	a.CompletionTokens += u.CompletionTokens
	a.TotalTokens += u.TotalTokens
	a.CacheHitTokens += u.CacheHitTokens
	a.CacheMissTokens += u.CacheMissTokens
	a.ReasoningTokens += u.ReasoningTokens
}

// SubagentFollowUpRunner 是用户侧追问执行器（v4.64 Side Chat 式追问）：
// 对一个已完结的 sa_ 运行追加一条用户消息并继续运行。boot 用 taskTool 的
// continue_from 管道组装，宿主保存后由 GaeaSubagentFollowUp 绑定调用。
type SubagentFollowUpRunner = func(ctx context.Context, ref, prompt string) error

// FollowUpSink 把追问运行的文本增量转成专用流式通道事件（SubagentText，
// wire-only），其余事件全部丢弃——追问的过程可见性由「tab 内流式打字 +
// transcript 快照轮询」承载，绝不进主对话账本（对齐 v4.62.2 的通道纪律）。
func FollowUpSink(ref string, onText func(text string)) event.Sink {
	return event.FuncSink(func(e event.Event) {
		if e.Kind == event.Text && onText != nil {
			onText(e.Text)
		}
	})
}

// SubagentRunRunner 是宿主侧「全新子代理运行」执行器（6.3 文件流水线节点，
// 设计 docs/gaea-office-dag-63-design-2026-09.md）：不走 task 工具调用面，
// 由 boot 组装后交给宿主保存（App 层 DAG 执行器调用）。emit 回调收文本增量
// （gaea-subagent-text 专用通道，与追问同路），返回 (最终文本, sa_ ref, 错误)。
type SubagentRunRunner = func(ctx context.Context, prompt string, emit func(ref, text string)) (string, string, error)

// RunNew 派发一次全新子代理运行（不复用已有 transcript）：transcripts 落盘、
// MarkRunning + TrackProgress 维持 ~1s 快照、收尾 SaveCompleted/SaveFailed，
// 与 task 工具派发同管道——节点自动出现在既有子代理树/tab。emit 非 nil 时
// 文本增量走 SubagentText 通道（wire-only，不进主对话账本）。
func (t *TaskTool) RunNew(ctx context.Context, prompt string, emit func(ref, text string)) (string, string, error) {
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return "", "", fmt.Errorf("prompt is required")
	}
	run, err := t.prepareRun(ctx, "", false)
	if err != nil {
		return "", "", err
	}
	ref := subagentRunRef(run)
	var sink event.Sink = event.Discard
	if emit != nil && run != nil {
		sink = FollowUpSink(ref, func(text string) { emit(ref, text) })
	}
	if run == nil {
		// ephemeral 模式（无 transcript store）：仍可执行，只是无 ref/落盘。
		maxSteps := t.maxSteps / 2
		if maxSteps < 5 {
			maxSteps = 5
		}
		result, _, err := t.runSubSession(ctx, nil, prompt, t.subRegForScope(ctx), sink, nil, maxSteps, nil, nil)
		return result, "", err
	}
	defer run.Release()
	// D1 派生血缘盖章：RunNew 是宿主（DAG 执行器）派发的顶层运行，ctx 通常
	// 无 agent 调用上下文——PersistedParentRef 落空按主会话派生落账；若未来
	// 宿主在 agent 调用链内派发，这里同样拿得到父 ref。
	run.ParentRef = PersistedParentRef(subagentSessionIDFromContext(ctx))
	if id, _, _, _ := CallContext(ctx); id != "" {
		run.SpawnCallID = id
	}
	// 深度记账（2026-11-18 嵌套委派）：宿主派发恒一代。
	run.Depth = 1
	// 嵌套缝：本 run 的子代理自身可再派孙代（完整智能体形态）——它的工具
	// 调用 ctx 需要会话 ID（孙代 parentRef 落到本 run）与级别（深度闸/记账）。
	// 必须在 ParentRef 盖章之后盖 ctx（否则 PersistedParentRef 读到刚盖的
	// 会话 ID 会把本 run 误记成自己的父亲）。
	ctx = withSubagentSessionID(ctx, ref)
	ctx = withSubagentDepth(ctx, 1)
	// D5 容量口径自检（上游 workflow maxConcurrentAgents 与 subagent 硬限两池
	// 错配的 gaea 对应面）：宿主路径（DAG 节点执行器）此前绕过并发闸——同一
	// 「每实例一条 LLM 循环」负载必须过同一扇门（单闸不变量），否则 DAG 波宽
	// × task 派生叠加可以超出 [agent] subagent_max_parallel 的容量语义。等待
	// 期 ctx 取消 = 用户中止（aborted 落账）。
	_ = t.transcripts.MarkQueued(run)
	if err := acquireSubSlot(ctx); err != nil {
		_ = t.transcripts.SaveAborted(run)
		return "", ref, fmt.Errorf("sub-agent queued: %w", err)
	}
	defer releaseSubSlot()
	if err := t.transcripts.MarkRunning(run); err != nil {
		return "", ref, fmt.Errorf("mark subagent running: %w", err)
	}
	stop := t.transcripts.TrackProgress(run, 0)
	// stop 必须先于终态写（TrackProgress 契约，见 runFollowUp 同注）。
	stop()

	// 作用域感知注册表（刀4）：DAG 节点执行器经 ctx 带节点作用域（只读收窄
	// /写路径 containment 白名单），无盖=全量过滤注册表（今日行为）。
	subReg := t.subRegForScope(ctx)
	run.ToolScope = sortedToolNames(subReg.Names())
	maxSteps := t.maxSteps / 2
	if maxSteps < 5 {
		maxSteps = 5
	}
	result, _, err := t.runSubSession(ctx, nil, prompt, subReg, sink, run, maxSteps, nil, nil)
	final, ferr := t.finalizeRun(result, err, run)
	return final, ref, ferr
}

// RunFollowUp 对已完结的 sa_ 运行执行一次用户追问：追加 prompt 后继续运行
// （复用 continue_from 管道：PrepareContinue 拒绝 running/mt_/跨空间，
// MarkRunning + TrackProgress 维持 ~1s 快照，收尾 SaveCompleted/SaveFailed）。
// 结果不回投 SubagentMessage——追问的产出留在子代理会话 tab 内（Side Chat
// 语义：线程对主对话不可见），完成态由 meta 承载、前端轮询自校正。
// v4.66 失败可感知：后台失败原因摘要写回 meta（RecordFollowUpError），前端
// 凭轮询把乐观气泡转失败态，不再永久「等待中」；开跑即清旧值，失败态只属
// 于最近一次追问。
func (t *TaskTool) RunFollowUp(ctx context.Context, ref, prompt string, sink event.Sink) error {
	err := t.runFollowUp(ctx, ref, prompt, sink)
	if err != nil && t.transcripts != nil {
		// best-effort 写回失败摘要。此刻 runner 已返回（stop 先于终态写、
		// 绑定层同 ref 单飞），不再有并发 meta 写，本次写即该 meta 的最后一
		// 笔——前端追问轮询必能读到，无需额外事件通道。
		// D4：用户中止（独立 Stop/回合取消）不是失败——写中性摘要而不是
		// 错误链，乐观气泡照样有解（转「已中止」态）但不冒充红错误。
		if abortedErr(err) {
			_ = t.transcripts.RecordFollowUpError(ref, "用户停止：本轮追问已中止")
		} else {
			_ = t.transcripts.RecordFollowUpError(ref, err.Error())
		}
	}
	return err
}

func (t *TaskTool) runFollowUp(ctx context.Context, ref, prompt string, sink event.Sink) error {
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return fmt.Errorf("prompt is required")
	}
	run, err := t.prepareRun(ctx, ref, false)
	if err != nil {
		return err
	}
	if run == nil {
		return fmt.Errorf("subagent transcript store is not available")
	}
	defer run.Release()
	// D5：追问与 task 派发同闸（单闸不变量）——追问的 LLM 循环同样是整条
	// 子代理负载，不能因为入口是用户 tab 就绕过容量语义。
	_ = t.transcripts.MarkQueued(run)
	if err := acquireSubSlot(ctx); err != nil {
		_ = t.transcripts.SaveAborted(run)
		return fmt.Errorf("sub-agent queued: %w", err)
	}
	defer releaseSubSlot()
	if err := t.transcripts.MarkRunning(run); err != nil {
		return fmt.Errorf("mark subagent running: %w", err)
	}
	// 开跑即清上一次追问的失败摘要：重试时前端不会把上一枪的失败误记到
	// 这一次头上（绑定层在受理时也同步清过一次，这里是管道自洽的兜底）。
	_ = t.transcripts.RecordFollowUpError(run.Ref, "")
	stop := t.transcripts.TrackProgress(run, 0)
	// stop 必须先于终态写（TrackProgress 契约）：其最终 flush 会把 Status
	// 写回 running，defer 到 SaveCompleted/SaveFailed 之后执行会把终态覆盖
	// 成 running（v4.64.0 回归）——追问后 meta 卡 running，再追问被
	// PrepareContinue 拒绝，tab 状态点也永远转不回完成态。
	stop()

	// 嵌套缝（2026-11-18）：续跑的注册表按被续 run 的真实级别建（level-2
	// 孙代续跑后仍是 level-2，可再派自己的下一代）；工具调用 ctx 同步盖
	// 会话 ID 与级别——孙代续跑后再派的重孙，parentRef/深度记账落到本 run。
	level := run.Depth
	if level < 1 {
		level = 1 // 旧 meta 无 depth 字段：历史运行=主会话直派
	}
	ctx = withSubagentSessionID(ctx, run.Ref)
	ctx = withSubagentDepth(ctx, level)
	subReg := mustSubRegAt(t, nil, level)
	maxSteps := t.maxSteps / 2
	if maxSteps < 5 {
		maxSteps = 5
	}
	_, _, err = t.runSubSession(ctx, nil, prompt, subReg, sink, run, maxSteps, nil, nil)
	if err != nil {
		if abortedErr(err) {
			_ = t.transcripts.SaveAborted(run)
		} else {
			_ = t.transcripts.SaveFailed(run)
		}
		return err
	}
	return t.transcripts.SaveCompleted(run)
}

// SetSubagentProvider installs an optional provider for sub-agents. When nil the
// sub-agent falls back to the parent's execution provider (prov).
func (t *TaskTool) SetSubagentProvider(p provider.LLMProvider, pricing *provider.Pricing, ctxWin int) {
	t.subagentProv = p
	t.subagentPricing = pricing
	t.subagentCtxWin = ctxWin
}

// routedProv 标记按调用路由的子代理 provider 并携带模型 id（B5 归因）：
// runSubSession 侧类型断言取出，覆盖 boot 级 subModel——路由事实优先。
type routedProv struct {
	provider.LLMProvider
	model string
}

// subModelFor 折算子代理归因模型 id：路由覆盖优先，否则用 boot 身份快照。
func subModelFor(provOverride provider.LLMProvider, bootModel string) string {
	if rp, ok := provOverride.(*routedProv); ok && rp.model != "" {
		return rp.model
	}
	return bootModel
}

// SetSubagentIdentity 注入出发快照的模型身份（B1 蒸馏）：boot 按**实际选中**
// 的配置条目调用（显式子代理模型=子条目，否则=父条目）。快照审计面，与
// 执行无关。
func (t *TaskTool) SetSubagentIdentity(model, effort string) {
	t.subModel = strings.TrimSpace(model)
	t.subEffort = strings.TrimSpace(effort)
}

// SetSubagentRouteFactory 接线按调用路由的 provider 构造器（2026-11 P2）。
func (t *TaskTool) SetSubagentRouteFactory(f func(engine, model string) (provider.LLMProvider, error)) {
	t.routeFactory = f
}

// WithTranscripts wires the subagent transcript store for continue_from support.
// When nil, sub-agents are ephemeral and cannot be continued across turns.
// 附带注册排队消息 flush 钩子（刀2 send_message）：queued 期排队的补充指引在
// 起跑（runSubAgentInternal）时经 TakePending 取空逐条 steer 送达。
func (t *TaskTool) WithTranscripts(store *SubagentStore) *TaskTool {
	t.transcripts = store
	if store != nil {
		pendingFlush = store.TakePending
		progressSink = store.TouchAction // P1-7：子代理工具调用进度回写 meta
		subWaitStore = store             // P1-7：wait sa_/mt_ 阻塞等待的数据面
	} else {
		pendingFlush = nil
		progressSink = nil
		subWaitStore = nil
	}
	return t
}

// WithHooks wires the parent's hook runner so the retry_until check command
// passes through the same PermissionRequest / PreToolUse gating as a normal
// tool call. Optional — nil hooks (the default) skip hook checks while the
// permission gate still applies to every check command.
func (t *TaskTool) WithHooks(h ToolHooks) *TaskTool {
	t.hooks = h
	return t
}

// WithHooksForSession installs the production hook factory. Every child
// sub-agent receives a fresh runner view carrying its own sa_ session id; the
// parent runner is never mutated.
func (t *TaskTool) WithHooksForSession(hooksForSession func(string) ToolHooks) *TaskTool {
	t.hooksForSession = hooksForSession
	return t
}

// WithAccessPolicy makes spawned sub-agents inherit the parent's exact
// filesystem boundary.
func (t *TaskTool) WithAccessPolicy(policy tool.AccessPolicy) *TaskTool {
	t.access = policy
	return t
}

// runSubSession executes the sub-agent with the given session (from a SubagentRun if
// non-nil, otherwise creates an ephemeral session). When run is non-nil the session
// from the store is used directly (supporting continue_from). The session actually
// executed against is returned so callers that loop over attempts (retry_until) can
// reuse it instead of silently starting a fresh conversation per attempt (GA1-09).
func (t *TaskTool) runSubSession(ctx context.Context, provOverride provider.LLMProvider, prompt string, subReg *tool.Registry, sink event.Sink, run *SubagentRun, maxSteps int, outputSchema json.RawMessage, seed []provider.Message) (string, *Session, error) {
	// V6.0: sub-agent does NOT inherit parent L1+L2 — uses DefaultTaskSystemPrompt independently.
	// This saves ~50K tokens per sub-agent call (97% reduction) and keeps cache stats separate.
	sysPrompt := t.sysPrompt

	// V5.30 / V10.36: ActiveSchemas sends parent's full tool set to the API so
	// tools JSON matches — DeepSeek prefix cache hits across parent→sub-agent.
	// Execution gated by subReg (buildSubRegAt filtering), meta-tools blocked.
	// provOverride（2026-11 P2 按调用路由）优先于一切：模型显式给的
	// engine/model 是本运行的路由事实，覆盖 boot 级 subagentProv。
	subProv, subPrice, subCtxWin := t.prov, t.pricing, t.contextWindow
	if t.subagentProv != nil {
		subProv = t.subagentProv
		if t.subagentPricing != nil {
			subPrice = t.subagentPricing
		}
		if t.subagentCtxWin > 0 {
			subCtxWin = t.subagentCtxWin
		}
	}
	if provOverride != nil {
		subProv = provOverride
	}

	// v4.61：真机 transcript 实时化——每次子代理尝试开始时把 meta 置
	// running（Title 供 UI），并启动 1s 快照写盘；defer stop 先做最终 flush
	// 再退出，随后调用方的 SaveCompleted/SaveFailed 终态写不会被旧 running
	// 快照覆盖。无 store / 临时 run（Ref 空）时零开销 no-op。
	var stopProgress func()
	if run != nil && run.Ref != "" && t.transcripts != nil {
		if strings.TrimSpace(run.Title) == "" {
			run.Title = taskTitle(prompt)
		}
		_ = t.transcripts.MarkRunning(run)
		stopProgress = t.transcripts.TrackProgress(run, 0)
		defer stopProgress()
	}

	// v4.221 子代理证据落账：Journal 目录与 SessionID（=run.Ref）随子代理
	// 执行器下发——子代理写盘在回合收尾成证据卡，按会话分文件落账。仅在
	// 有持久 run（ref 非空）时启用：ephemeral 无归属会话，宁缺勿错。
	subJournal := ""
	if run != nil && run.Ref != "" {
		subJournal = t.journalDir
	}
	hookSessionID := subagentSessionIDFromContext(ctx)
	if run != nil && run.Ref != "" {
		hookSessionID = run.Ref
	}
	if strings.TrimSpace(hookSessionID) == "" {
		hookSessionID = newEphemeralSubagentID()
	}

	var subUsage provider.Usage
	// V10.36: ActiveSchemas 发父注册表全量给 API 对齐工具 JSON（DeepSeek 父→子
	// 前缀缓存命中）；作用域子代理（2026-11-08 众神殿裁决刀3/刀4：只读或写
	// 路径声明）改为与受限注册表同源——否则「看得见但调用即拒」的纠偏循环
	//（裁决风险条明示）；放弃父前缀缓存对齐=按调用 opt-in 的代价，A/B 评测
	// 量化。
	activeSchemas := t.parentReg.Schemas()
	// A2 动态工具目录（2026-11-10）：父代理目录开启时子代理与父的**实际工具块**
	// 同面——缓存对齐的本意是「父发什么子发什么」，且不把父未激活的重载面
	// （MCP 等）整包发给子代理。discover_tools 剔除（子代理 runner 无目录，
	// 该工具对它是 no-op）。
	if parent, ok := RunnerFromContext(ctx); ok && parent.DynamicToolsOn() {
		face := parent.CurrentSchemas()
		activeSchemas = make([]provider.ToolSchema, 0, len(face))
		for _, s := range face {
			if s.Name != DiscoverToolName {
				activeSchemas = append(activeSchemas, s)
			}
		}
	}
	if _, scoped := SubagentScopeFromContext(ctx); scoped {
		activeSchemas = subReg.Schemas()
	}
	// 完成裁决工具必须让模型看得见（2026-12-11）：complete_subtask 常驻子代理
	// 执行注册表（buildSubRegAt A11）、子代理系统提示也要求「最终答复前用
	// complete_subtask 提交报告」，但非作用域形态的发送面一直是父注册表全量
	// ——父没有这个工具，子代理看不到却被要求调用，完成报告率 0%（宿主只能
	// 标 unreported）。追加在父工具块**之后**：父块仍是逐字节前缀，支持真前缀
	// 缓存的提供方父→子命中不受影响。fork 种子不动——它的面必须与父请求
	// 逐字节一致（KV 继承），且不带子代理模板提示。
	if len(seed) == 0 {
		activeSchemas = withSubtaskCompletion(activeSchemas, subReg)
	}
	// 执行面包含校验（刀4）：scope 声明了写路径的子代理，AccessPolicy 包裹
	// WriteScopePolicy——resolver 写工具逐调用验声明根包含（父工作区边界仍
	// 先行生效）；无 scope=父策略原样（今日行为）。
	access := t.access
	if sc, ok := SubagentScopeFromContext(ctx); ok && len(sc.WritePaths) > 0 {
		access = tool.NewWriteScopePolicy(access, sc.WritePaths)
	}
	subOpts := Options{
		MaxSteps:    maxSteps,
		Temperature: t.temperature,
		Pricing:     subPrice,
		// B5 归因：子代理工具事件盖本子代理的模型 id。路由覆盖（模型显式
		// engine/model）> boot 级身份快照（子代理条目或父条目）。
		ModelName:     subModelFor(provOverride, t.subModel),
		Gate:          t.gate,
		Hooks:         t.hooksForChild(hookSessionID),
		AccessPolicy:  access,
		ContextWindow: subCtxWin,
		Compaction:    CompactionConfig{ArchiveDir: t.archiveDir},
		ActiveSchemas: activeSchemas,
		JournalDir:    subJournal,
		SessionID:     subagentRunRef(run),
		Spill:         t.spill, // v4.379 泄洪随父配置：子代理大结果同样可取回
	}
	// v4.380：会话统一在本地持有——fork 种子（刀1）与 schema terminal guard
	// 的同会话纠偏重入（刀2）都需要 sess 本体（RunSubAgent 把会话藏在内部，
	// 拿不到）。行为与 RunSubAgent/RunSubAgentWithSession 逐字节一致。
	var sess *Session
	if run != nil && run.Session != nil {
		sess = run.Session
	} else {
		sys := sysPrompt
		if len(seed) > 0 {
			// fork 种子自带父 system 首消息（字节同源），不再注模板系统提示
			// ——前缀与父请求逐字节一致才有 KV 缓存继承（上游「平衡前缀做
			// 种子」的本义）。
			sys = ""
		}
		sess = NewSession(sys)
	}
	if !spaces.Valid(sess.Space()) {
		sess.SetSpace(SpaceFromContext(ctx))
	}
	if len(seed) > 0 {
		sess.Seed(seed)
	}
	if len(outputSchema) > 0 {
		// 刀2：schema 必须让子代理看见——注入格式指令（原实现只在父级验，
		// 子代理根本不知道要产 JSON）。
		prompt += schemaFormatInstruction(outputSchema)
	}
	result, err := runSubAgentInternal(ctx, subProv, subReg, sess, prompt, subOpts, sink, &subUsage)
	if err == nil && len(outputSchema) > 0 {
		// 刀2 terminal guard：终答不是合法 JSON 时在同一会话纠偏重入（同会话
		// 热前缀缓存，成本远低于丢回父级重派）。有界 schemaGuardRetries 次，
		// 仍不合法如实降级为诊断前缀（宁带原样文本不造假）。
		result = stripJSONFences(strings.TrimSpace(result))
		for i := 0; i < schemaGuardRetries && !isValidJSONValue(result); i++ {
			r2, e2 := runSubAgentInternal(ctx, subProv, subReg, sess, schemaRetryNudge, subOpts, sink, &subUsage)
			if e2 != nil {
				break
			}
			result = stripJSONFences(strings.TrimSpace(r2))
		}
		if !isValidJSONValue(result) {
			result = "[output_schema: sub-agent returned non-JSON; parent should retry]" + "\n" + result
		}
		// action-4（pan_1795306273871）：output_schema 结果保持纯 JSON（程序
		// 调用方解析不破坏），完成状态经事件面到达父侧——不进上下文但可见。
		if cb := childCompletionBlock(sess); cb != "" {
			sink.Emit(event.Event{Kind: event.SubagentMessage, Text: strings.TrimSpace(cb), SubagentRef: subagentRunRef(run)})
		}
		t.mergeSubUsage(&subUsage)
		return result, sess, nil
	}
	if err == nil && strings.TrimSpace(result) != "" {
		// v4.26 对话流式重造（对标 Codex 2026-08 "Report completed sub-agent
		// activity on parent turns"）：子代理完成时把最终答复文本作为
		// SubagentMessage 事件回投父 sink。Why：子代理长跑期间主聊天只挂一张
		// task 卡、父级 Text/Reasoning 被有意隔离（上下文预算），用户在窗口里
		// 看不到子代理在产出什么；完成态回投让主聊天在子代理收尾时立即可见
		// 产出。取舍：只回投完成态 + 最终文本，中途进度（ reasoning/工具间
		// 文本）不回投——并行/重试子代理场景下逐段转发会刷屏，且父模型本来
		// 就只消费最终答复（结果结构不变，模型上下文零影响）。事件经
		// subSinkFor 透传时打点 ParentToolID（父 task 调用 ID），落盘走主会话
		// 日志 kind=subagent_message（旧日志无此 kind，读端跳过，兼容）。
		sink.Emit(event.Event{Kind: event.SubagentMessage, Text: result, SubagentRef: subagentRunRef(run)})
	}
	// （死分支清理，pan_1795306273871 action-4：上方 schemaGuard 早退后此处
	// outputSchema 恒空，旧二次校验块永不可达——删除。output_schema 结果保持
	// 纯 JSON 不附完成块；完成状态经 SubagentMessage 事件面到达父侧，不破坏
	// 程序调用方的 JSON 解析。）
	if err == nil {
		t.mergeSubUsage(&subUsage)
		// A11 完成裁决（Reasonix 2.x 蒸馏）+ 首刀 A（pan_1795306273871）：
		// 完成块**恒附**——有报告对照子会话回执只降不升（compact 一行，非干净
		// 面展开 full）；无报告不再静默，标 unreported 让父知道「结论未经结构化
		// 报告背书」。receipt_mode=summary 恒一行计数（fb-稚龙-1211 #10 拍板 B）。
		if receiptModeFromContext(ctx) == "summary" {
			result += childCompletionLine(sess)
		} else {
			result += childCompletionBlock(sess)
		}
		// V10.12: wrap successful sub-agent results in structured XML tags
		// so the parent can reliably identify the result. Borrowed from opencode.
		return wrapTaskResult(result), sess, nil
	}
	return result, sess, err
}

// runSubWithRetrySession executes the sub-agent in a retry loop with a check command.
// The run parameter provides the session for continue_from; when nil (ephemeral
// mode, no transcript store) the first attempt creates a fresh session which is
// then handed back to this loop so every retry continues the SAME conversation.
// After each retry the same session accumulates messages so the sub-agent sees
// the full failure history.
func (t *TaskTool) runSubWithRetrySession(ctx context.Context, provOverride provider.LLMProvider, prompt string, cfg *RetryUntilConfig, subReg *tool.Registry, run *SubagentRun, maxSteps int, outputSchema json.RawMessage, seed []provider.Message) (string, error) {
	maxRetries := cfg.MaxRetries
	if maxRetries <= 0 {
		maxRetries = 3
	}
	if maxRetries > 10 {
		maxRetries = 10
	}

	currentPrompt := prompt
	var finalResult string
	for attempt := 0; attempt <= maxRetries; attempt++ {
		result, subSession, err := t.runSubSession(ctx, provOverride, currentPrompt, subReg, subSink(ctx, run), run, maxSteps, outputSchema, seed)
		if err != nil {
			return result, err
		}
		finalResult = result
		// GA1-09: after the first attempt, hand the session actually executed
		// against back to the loop. run == nil (ephemeral mode) previously left
		// run nil on every retry, so each attempt started a brand-new session
		// and the failure history never accumulated — the opposite of this
		// function's documented semantics (the dead `run == nil && subSession
		// != nil` branch could never fire because subSession was only assigned
		// when run != nil). The wrapper carries no Ref, so every store-side
		// hook inside runSubSession (MarkRunning/TrackProgress, subJournal,
		// SessionID registration) stays a no-op, and finalizeRun still treats
		// the run as ephemeral (Ref == "").
		// seed belongs to the first attempt only: Session.Seed REPLACES the
		// whole message log rather than appending, so re-injecting it on a
		// retry would wipe the just-accumulated failure history.
		if run == nil && subSession != nil {
			run = &SubagentRun{Session: subSession} // ephemeral wrapper for retries
			seed = nil
		}

		checkOutput, checkErr := t.runCheckCommand(ctx, cfg.Check)
		if errors.Is(checkErr, errCheckBlocked) {
			// The permission gate or a PreToolUse hook refused the check
			// command and it was never executed. Re-running the sub-agent
			// cannot fix a permission denial — surface the block immediately
			// instead of burning retries on it.
			return result, fmt.Errorf("%w\n\nSub-agent's final result (unverified):\n%s", checkErr, result)
		}
		if checkErr == nil {
			// Check passed — return the sub-agent's result.
			return result, nil
		}

		if attempt == maxRetries {
			return result, fmt.Errorf("retry_until: check command %q failed after %d retries.\nLast check output:\n%s\n\nSub-agent's final result:\n%s",
				cfg.Check, maxRetries+1, checkOutput, result)
		}

		// Check failed — inject failure context and retry.
		currentPrompt = fmt.Sprintf(
			"Previous attempt failed the verification. The check command `%s` produced:\n\n%s\n\nFix the issues above and try again.\n\nOriginal task: %s",
			cfg.Check, checkOutput, prompt)
	}
	return finalResult, fmt.Errorf("retry_until: unreachable")
}

// errCheckBlocked marks that the retry_until check command was refused by the
// permission gate or a PreToolUse hook and was NOT executed. The retry loop
// treats it as terminal: a permission denial is not something re-running the
// sub-agent can fix, so it must never be retried.
var errCheckBlocked = errors.New("retry_until check command blocked")

// runCheckCommand executes the retry_until check command with the parent
// registry's bash tool. The command text is model-controlled input (it arrives
// in the task tool's retry_until arguments), so it must pass the same
// pre-execution gating as a normal tool call — dispatcher.Check:
// PermissionRequest hooks → permission gate → PreToolUse hooks. A refusal
// returns the block reason wrapped in errCheckBlocked and the command is never
// executed. Without this gate the check would be an approval bypass: arbitrary
// shell reachable through a tool call that never consults the permission gate.
func (t *TaskTool) runCheckCommand(ctx context.Context, command string) (string, error) {
	bashTool, ok := t.parentReg.Get("bash")
	if !ok {
		return "", fmt.Errorf("bash tool not available for retry check")
	}
	args, _ := json.Marshal(map[string]string{"command": command})
	// Same gate instance the parent's dispatcher uses for ordinary bash calls
	// (boot wires headlessGate here), so deny rules, headless auto-allow, and
	// hardAsk semantics are identical to a normal bash approval. readOnly
	// mirrors bash's own classification (false — its effects can't be inferred
	// from args).
	cr := NewToolDispatcher(t.gate, t.hooksForChild(subagentSessionIDFromContext(ctx))).Check(ctx, "bash", args, bashTool.ReadOnly())
	if !cr.Allowed {
		return cr.Reason, fmt.Errorf("%w: %s", errCheckBlocked, cr.Reason)
	}
	return bashTool.Execute(ctx, args)
}

func (t *TaskTool) hooksForChild(sessionID string) ToolHooks {
	if t.hooksForSession != nil {
		return t.hooksForSession(sessionID)
	}
	return t.hooks
}

// ── Transcript lifecycle (V10.29) ────────────────────────────────────

// prepareRun returns a SubagentRun for the given continue_from ref or creates
// a fresh one. Returns (nil, nil) when no transcript store is available
// (ephemeral mode). Rejects continue_from + run_in_background. The run
// context's space (SpaceFromContext) is handed to the store so a continue
// cannot cross spaces (S3 防穿越 C：请求空间与 ref 空间一致性校验).
func (t *TaskTool) prepareRun(ctx context.Context, continueFrom string, runInBackground bool) (*SubagentRun, error) {
	continueFrom = strings.TrimSpace(continueFrom)
	if t.transcripts == nil {
		if continueFrom != "" {
			return nil, fmt.Errorf("subagent transcript store is not available; continue_from requires a persisted session")
		}
		return nil, nil // ephemeral mode
	}

	if continueFrom != "" {
		if runInBackground {
			return nil, fmt.Errorf("continue_from cannot be used with run_in_background")
		}
		run, err := t.transcripts.PrepareContinue(continueFrom, SpaceFromContext(ctx))
		if err == nil && run != nil {
			run.Model, run.Effort = t.subModel, t.subEffort
		}
		return run, err
	}
	run, err := t.transcripts.PrepareFresh(t.sysPrompt, SpaceFromContext(ctx))
	if err == nil && run != nil {
		run.Model, run.Effort = t.subModel, t.subEffort
	}
	return run, err
}

// abortedErr 判定「用户中止」类错误（D4 结算词汇对齐）：ctx 取消 =
// interrupt_agent / 独立 Stop / 回合取消。DeadlineExceeded 是超时失败，
// 不算中止——中止是用户的显式意图，失败是系统没跑成，两者不可混词。
func abortedErr(err error) bool {
	return err != nil && errors.Is(err, context.Canceled)
}

// finalizeRun persists the run result and appends the reference to the output.
func (t *TaskTool) finalizeRun(result string, err error, run *SubagentRun) (string, error) {
	if run == nil || run.Ref == "" {
		return result, err
	}
	if err != nil {
		if abortedErr(err) {
			_ = t.transcripts.SaveAborted(run)
		} else {
			_ = t.transcripts.SaveFailed(run)
		}
		return result, err
	}
	if saveErr := t.transcripts.SaveCompleted(run); saveErr != nil {
		return "", fmt.Errorf("save subagent transcript: %w", saveErr)
	}
	// 实测反馈④：计量行先算后拼（chars/hanzi 对原始答复计数，不含尾行
	// 自身），附在引用行之前——父代理横向对账多份回执时口径单源。
	result += FormatReceiptMetrics(result) + FormatSubagentReference(run)
	return result, nil
}

func RunSubAgent(ctx context.Context, prov provider.LLMProvider, reg *tool.Registry, sysPrompt, prompt string, opts Options, sink event.Sink, subUsage *provider.Usage) (string, error) {
	sess := NewSession(sysPrompt)
	// S3 双空间：新建子会话继承父运行上下文空间（缺省 work，空值已被
	// withSpace 归一）。空间一致性由 runSubAgentInternal 的 fail-closed 断言兜底。
	sess.SetSpace(SpaceFromContext(ctx))
	return runSubAgentInternal(ctx, prov, reg, sess, prompt, opts, sink, subUsage)
}

// RunSubAgentWithSession runs a sub-agent with an existing session (used for
// continue_from). Unlike RunSubAgent which creates a new session, this uses the
// provided session directly so the sub-agent continues from where it left off.
// S3 双空间：装载的子会话若无空间自描述（空值）则标记父运行上下文空间；
// 已带合法空间且与 ctx 不一致的会话不改写——由 runSubAgentInternal 的
// fail-closed 断言拒绝，防止跨空间续写。
func RunSubAgentWithSession(ctx context.Context, prov provider.LLMProvider, reg *tool.Registry, sess *session.Session, prompt string, opts Options, sink event.Sink, subUsage *provider.Usage) (string, error) {
	if sess != nil && !spaces.Valid(sess.Space()) {
		sess.SetSpace(SpaceFromContext(ctx))
	}
	return runSubAgentInternal(ctx, prov, reg, sess, prompt, opts, sink, subUsage)
}

// subRunHandle 是一个已受理子代理运行（ref=SessionID）的统一句柄：
// runner 非 nil = LLM 循环在跑（Steer 寻址面）；cancel 恒非 nil = 中断面
// （interrupt_agent，2026-10 dsh 控制面蒸馏 P0-A）——排队等待期与运行期
// 都可取消，fire-and-return（信号发出即返回，目标在下一个取消点停）。
var subRuns sync.Map // ref → *subRunHandle

// pendingFlush 是排队消息 flush 钩子（刀2 send_message）：WithTranscripts
// 注册 store.TakePending；nil = 无 store（ephemeral），无排队面。
var pendingFlush func(ref string) []string

// progressSink 子代理进度回写（P1-7）：WithTranscripts 接线 store.TouchAction；
// executeOne 在子代理上下文（SubagentRefFromContext 非空）每次工具调用后触发。
var progressSink func(ref, action string)

// subWaitStore wait sa_/mt_ 阻塞等待的数据面（P1-7）：WithTranscripts 接线。
var subWaitStore *SubagentStore

type subRunHandle struct {
	runner *AgentRunner
	cancel context.CancelFunc
}

// SteerSubagent 向在跑子代理直穿一条补充指引。找不到在跑登记（已收跑/
// 排队未起跑/ephemeral）返回错误，绝不静默吞掉改向意图。
func SteerSubagent(ref, text string) error {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return fmt.Errorf("ref is required")
	}
	v, ok := subRuns.Load(ref)
	if !ok || v.(*subRunHandle).runner == nil {
		return fmt.Errorf("子代理 %s 当前不在运行（已收跑请用续跑改向）", ref)
	}
	v.(*subRunHandle).runner.SteerParent(text)
	return nil
}

// InterruptSubagent 中断一个已受理的子代理（运行中或排队等待并发槽位）。
// fire-and-return：取消信号发出即返回，目标在其下一个取消点（LLM 采样间/
// 工具边界）停止，task 结果/侧车终态如实报中断。已收跑/未知 ref 返回错误
// ——完成态没有「打断」可言，续跑走 continue_from。
func InterruptSubagent(ref string) error {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return fmt.Errorf("ref is required")
	}
	v, ok := subRuns.Load(ref)
	if !ok {
		return fmt.Errorf("子代理 %s 不在运行（未知或已收跑；已收跑请用 continue_from 续跑）", ref)
	}
	// 宽限落盘（fb-wenxue-1210 #6 最小版）：在跑目标先收一条「收尾指引」
	//（steer 队列，子代理下一采样点消费——立即把半成品落盘并提交 partial
	// 完成报告），窗口到期才硬取消；正文写大半被打断时有一次落盘草稿的
	// 机会，而非整段丢弃。堵在长工具内不消费 steer 时窗口到期照旧硬取消，
	// 行为与旧版一致。排队中目标无可落盘，保持立即取消。已收跑后 timer
	// 触发的 cancel 落在已取消 ctx 上=幂等无操作，不与
	// runSubAgentInternal 的 defer cancel 竞争。
	h := v.(*subRunHandle)
	if h.runner != nil {
		h.runner.SteerParent(subGraceFlushNote)
		time.AfterFunc(subGraceFlushWindow, h.cancel)
	} else {
		h.cancel()
	}
	return nil
}

// subGraceFlushWindow 中断宽限窗：给在跑子代理从消费收尾指引到落盘提交的
// 时间（约 1–2 个采样周期）。窗口内 task 结果不返回（父在 wait 侧车处等待），
// 窗口后 runErr=ctx.Err 照旧走中断结算。
const subGraceFlushWindow = 30 * time.Second

// subGraceFlushNote 中断前注入的收尾指引。
const subGraceFlushNote = "收到停止信号：请立即收尾——把当前进度落盘（正文写了一半就先写文件），用 complete_subtask 提交 status=partial 的完成报告（artifacts 填已落盘路径），然后停止；不要再开新的长动作，也不要重写已完成内容。"

// runSubAgentInternal is the shared sub-agent execution path: wire up an
// AgentRunner, run the prompt, and extract the final assistant message.
func runSubAgentInternal(ctx context.Context, prov provider.LLMProvider, reg *tool.Registry, sess *Session, prompt string, opts Options, sink event.Sink, subUsage *provider.Usage) (string, error) {
	// S3 防穿越 A（fail-closed）：子会话空间必须与运行上下文空间一致。
	// 两条继承路径（RunSubAgent 新建 / RunSubAgentWithSession 装载）都汇入
	// 这里，断言是防穿越的单点闸门：任何绕过继承注入、携带异空间会话到达
	// 此处的调用一律报错拒绝，绝不带着错误空间运行子代理。
	if sess != nil {
		if space := SpaceFromContext(ctx); sess.Space() != space {
			return "", fmt.Errorf("subagent space mismatch: session space %q != context space %q (fail-closed)", sess.Space(), space)
		}
	}
	// sub-agents don't need orchestrate verify — they execute a single task
	opts.DisableVerify = true
	sub := New(prov, reg, sess, opts, sink)
	// 中断面（P0-A）：持久运行派生可取消 ctx 挂 subRuns——interrupt_agent
	// 凭 ref 取消；取消的运行走 runErr=ctx.Err 常规收尾（部分结果照常回带）。
	runCtx := ctx
	if opts.SessionID != "" {
		var cancelRun context.CancelFunc
		runCtx, cancelRun = context.WithCancel(ctx)
		subRuns.Store(opts.SessionID, &subRunHandle{runner: sub, cancel: cancelRun})
		defer func() { cancelRun(); subRuns.Delete(opts.SessionID) }()
	}
	// 子代理回合的发起者是 task 工具（不是人）：类型化标在 ctx 上，TurnStarted
	// 落日志/轨迹时据此与真人回合区分——子代理会话不该混进人的打断率分母。
	runCtx = WithTurnTrigger(runCtx, event.TriggerSubagent)
	// send_message 署名源（dsh 蒸馏 2026-11）：本运行的 sa_ 引用盖章进 ctx
	// （opts.SessionID 即运行引用——中断句柄 subRuns 以它为键），工具在 ref
	// 字段缺失时从这里兜底取。
	runCtx = WithSubagentRef(runCtx, opts.SessionID)
	// 排队期消息 flush（刀2 send_message，DSH queue 通道「起跑后送达」语义）：
	// queued 期经 send_message 排队的补充指引逐条 steer 送达（steer 队列首轮
	// 即被消费；TakePending 取空保证重放不重复投递）。
	if pendingFlush != nil && opts.SessionID != "" {
		for _, m := range pendingFlush(opts.SessionID) {
			sub.SteerParent(m)
		}
	}
	runRes, runErr := sub.Run(runCtx, prompt)
	// Populate subUsage from the sub-agent's last usage so SubUsage() reflects
	// real token counts for cost tracking.
	if subUsage != nil {
		if lu := sub.LastUsage(); lu != nil {
			*subUsage = *lu
		}
	}
	// V10.5: even on error, extract partial result from last assistant message
	lastMsg := extractLastAssistantMessage(sess.Messages)
	// 没跑完时带上它已经动过的文件（2026-11-28 黄甲反馈：四路子代理断流后，主控
	// 只能手工比对章节文件字节数确认有没有半成品）。
	filesNote := ""
	if runErr != nil {
		filesNote = subagentFilesNote(runRes)
	}
	if runErr != nil {
		// 结算语义（P1-C，dsh SubagentStopReason 蒸馏）：父模型必须能分辨
		// 「被打断」与「真失败」——前者重派有意义（换口径/放大预算），后者
		// 重派只会原样再炸。诊断走卫生面（≤4096B 截断）。
		if classifySubagentStop(runCtx, runErr) == StopInterrupted {
			// D4 结算词汇：中断错误带 %w context.Canceled 逃逸到终态写路径
			// （finalizeRun/runFollowUp/persisted_run 的 abortedErr），meta 落
			// aborted 而非 failed——用户主动停不再冒充「出错」（编队卡整批
			// 红脸的根因）。文案不变（P1-C 断言依赖）。
			// 中断结算扩充（fb-wenxue-1210 #6）：正文写大半被打断时，最有对账
			// 价值的是中断前已提交的结构化完成报告与 [findings]/[risks] 行——
			// 有则照常带出，无则不加噪。
			extras := subagentSettlementExtras(sess)
			if lastMsg != "" {
				return lastMsg, fmt.Errorf("sub-agent interrupted before finishing (via interrupt_agent or turn stop); partial result kept below\n%s%s%s: %w", lastMsg, filesNote, extras, context.Canceled)
			}
			return "", fmt.Errorf("sub-agent interrupted before finishing (via interrupt_agent or turn stop)%s%s: %w", filesNote, extras, context.Canceled)
		}
		diag := sanitizeSubagentDiagnostic(runErr.Error())
		if lastMsg != "" {
			return lastMsg, fmt.Errorf("sub-agent error before finishing; partial result kept below\n%s\n[diagnostic] %s%s", lastMsg, diag, filesNote)
		}
		return "", fmt.Errorf("sub-agent error before finishing: %s%s", diag, filesNote)
	}
	if lastMsg != "" {
		return lastMsg, nil
	}
	// 无终答结算（fb-稚龙-1211 fb…7：91 章实弹该错裸奔不带任何线索，重派与
	// 否无从判断；且已提交的结构化完成块此前只走成功路径，这条会整段丢）。
	// 结算面走 result 字符串——工具错误信封只取错误**首行**（execute_one
	// WrapFailure firstLine），多行内容放 error 会被整段截掉；中断路径的
	// partial result 同理走 result 通道。
	settlement := subagentNoFinalAnswerHints(sess, runRes) + subagentSettlementExtras(sess) + subagentFilesNote(runRes)
	return settlement, fmt.Errorf("sub-agent finished without producing a final answer")
}

// subagentFilesNote 子代理没跑完时，把它这一轮经工具动过的文件列成一段，接在
// 失败/中断回执后面（2026-11-28 黄甲反馈：四路子代理断流后，主控只能手工比对
// 章节文件字节数确认有没有半成品写入）。只认经工具动过的（write/edit/move 等有
// 写路径声明的）；bash 脚本内部写出的文件认不出来。没动过文件返回空串。
func subagentFilesNote(res *TurnResult) string {
	if res == nil {
		return ""
	}
	created := uniqFiles(res.FilesCreated)
	createdSet := make(map[string]bool, len(created))
	for _, f := range created {
		createdSet[f] = true
	}
	var touched []string
	for _, f := range uniqFiles(res.FilesModified) {
		if !createdSet[f] {
			touched = append(touched, f)
		}
	}
	if len(created) == 0 && len(touched) == 0 {
		return ""
	}
	const show = 12
	var lines []string
	list := func(verb string, files []string) {
		for i, f := range files {
			if i == show {
				lines = append(lines, fmt.Sprintf("  …等共 %d 件", len(files)))
				break
			}
			lines = append(lines, "  "+verb+" "+f)
		}
	}
	list("新建", created)
	list("改写/移动/删除", touched)
	return "\n[已动过的文件] 中断前经工具动过以下文件（半成品可能在内，续派或重派前先核对）：\n" +
		strings.Join(lines, "\n")
}

// subagentNoFinalAnswerHints 「无终答」结算的事实线索（fb-稚龙-1211 fb…7）：
// 只报事实不猜原因——子会话为空 / 末条消息形态 / 工具报错前 3 条，主控据此
// 判断重派还是收编。全无线索返回空串。
func subagentNoFinalAnswerHints(sess *Session, res *TurnResult) string {
	if sess == nil || len(sess.Messages) == 0 {
		return "\n[线索] 子会话没有任何消息（模型首响应即空）。"
	}
	var b strings.Builder
	last := sess.Messages[len(sess.Messages)-1]
	switch {
	case last.Role == provider.RoleAssistant && len(last.ToolCalls) > 0 && strings.TrimSpace(last.Content) == "":
		b.WriteString("末条 assistant 只有工具调用没有文本（以工具调用收尾，未见总结）\n")
	case last.Role == provider.RoleTool:
		b.WriteString("末条消息是工具回执，模型拿到回执后未再产出文本\n")
	case last.Role == provider.RoleAssistant && strings.TrimSpace(last.Content) == "" && strings.TrimSpace(last.ReasoningContent) != "":
		b.WriteString("末条 assistant 只有思考（reasoning）没有正文——reasoning-only 收束是引擎认可的干净结束，但父侧拿不到可见总结\n")
	case last.Role == provider.RoleAssistant && strings.TrimSpace(last.Content) == "":
		b.WriteString("末条 assistant 文本为空\n")
	}
	if res != nil && len(res.Errors) > 0 {
		n := min(3, len(res.Errors))
		fmt.Fprintf(&b, "工具报错 %d 条，前 %d 条：\n", len(res.Errors), n)
		for _, e := range res.Errors[:n] {
			fmt.Fprintf(&b, "  - %s\n", e)
		}
	}
	if b.Len() == 0 {
		return ""
	}
	return "\n[线索]\n" + b.String()
}

// subagentSettlementExtras 异常结算附加面（fb-wenxue-1210 #6 立于中断路径；
// fb-稚龙-1211 fb…7 起「无终答」路径共用）：①结算前已提交的结构化完成报告
// （childCompletionBlock 展开面，与正常完成同款只降不升裁决）——最后一轮里
// 它是最有对账价值的部分；②最终答复里约定的 [findings]/[risks] 自由文本行
// （《稚龙》实弹三次靠它逮住主会话大纲的时距算术错）。都没有返回空串，不给
// 异常回执加噪。unreported 标记不在异常面重复（异常本身已说明未完成，再标
// 一次是噪音）。
func subagentSettlementExtras(sess *Session) string {
	if sess == nil {
		return ""
	}
	var b strings.Builder
	if blk := childCompletionBlock(sess); blk != "" && !strings.Contains(blk, "unreported") {
		b.WriteString(blk)
	}
	if lines := subagentFindingsLines(sess); len(lines) > 0 {
		b.WriteString("\n[findings/risks]（最终答复中带出）\n" + strings.Join(lines, "\n"))
	}
	return b.String()
}

// subagentFindingsLines 取最后一条含 [findings] 标记的 assistant 消息里的
// [findings]/[risks] 行（每类 cap 3 行防超预算）。没有返回 nil。
func subagentFindingsLines(sess *Session) []string {
	if sess == nil {
		return nil
	}
	for i := len(sess.Messages) - 1; i >= 0 && i >= len(sess.Messages)-20; i-- {
		m := sess.Messages[i]
		if m.Role != provider.RoleAssistant || !strings.Contains(m.Content, "[findings]") {
			continue
		}
		var out []string
		for _, ln := range strings.Split(m.Content, "\n") {
			t := strings.TrimSpace(ln)
			if strings.HasPrefix(t, "[findings]") || strings.HasPrefix(t, "[risks]") {
				out = append(out, t)
			}
			if len(out) >= 6 {
				break
			}
		}
		return out
	}
	return nil
}

// ── 结算语义（P1-C，dsh SubagentStopReason 蒸馏）────────────────────

// SubagentStopReason 子代理结算原因词汇表：completed=正常完成；interrupted=
// 被中断（interrupt_agent 或所在回合被停止，即 dsh 的 aborted）；error=模型/
// 传输失败。merge-extensible——max-tokens/refusal 上游有、gaea 暂无可靠判据，
// 宁缺勿虚报。
type SubagentStopReason string

const (
	StopCompleted   SubagentStopReason = "completed"
	StopInterrupted SubagentStopReason = "interrupted"
	StopError       SubagentStopReason = "error"
)

// classifySubagentStop 按运行 ctx 与错误分类结算原因：runErr 或运行 ctx 携带
// context.Canceled（interrupt_agent / 回合停止级联）= interrupted；其余归
// error（含超时——deadline 到期属失败而非主动打断）。
func classifySubagentStop(runCtx context.Context, runErr error) SubagentStopReason {
	if errors.Is(runErr, context.Canceled) {
		return StopInterrupted
	}
	if runCtx != nil && errors.Is(runCtx.Err(), context.Canceled) {
		return StopInterrupted
	}
	return StopError
}

// subagentDiagnosticCap 是诊断卫生面上限（dsh 纪律：≤4096 UTF-8 字节、
// 不携带原始协议载荷——provider 错误链可能带响应体片段，截断是下界保障）。
const subagentDiagnosticCap = 4096

// sanitizeSubagentDiagnostic 把诊断串修整到可回投模型的卫生形态：裁到
// subagentDiagnosticCap 字节（rune 边界不劈半）+ 省略号标注。
func sanitizeSubagentDiagnostic(s string) string {
	s = strings.TrimSpace(s)
	if len(s) <= subagentDiagnosticCap {
		return s
	}
	cut := subagentDiagnosticCap
	for cut > 0 && !utf8.RuneStart(s[cut]) {
		cut--
	}
	return s[:cut] + "…(diagnostic truncated)"
}

// extractLastAssistantMessage finds the last non-empty assistant message
// in the session, traversing from the end. Returns "" if none found.
func extractLastAssistantMessage(msgs []provider.Message) string {
	for i := len(msgs) - 1; i >= 0; i-- {
		m := msgs[i]
		if m.Role == provider.RoleAssistant && strings.TrimSpace(m.Content) != "" {
			return m.Content
		}
	}
	return ""
}

func NestedSink(ctx context.Context, fallback event.Sink) event.Sink {
	parentID, parent, _, ok := CallContext(ctx)
	if !ok || parent == nil {
		return fallback
	}
	return subSinkFor(parentID, parent, nil)
}

func subSink(ctx context.Context, run *SubagentRun) event.Sink {
	parentID, parent, _, ok := CallContext(ctx)
	if !ok || parent == nil {
		return event.Discard
	}
	return subSinkFor(parentID, parent, func() string { return subagentRunRef(run) })
}

// subSinkFor 把子代理事件选择性透传父 sink。refSrc 返回当前子代理 transcript
// 引用（"sa_..."）；非空时内层 Text 增量被转标为 SubagentText 透传（P1 逐
// token 流式，SubagentThread 会话 tab 实时渲染），为空（临时子代理/测试）
// 维持既有行为——Text 一律丢弃，避免过程噪音进入主聊天。
func subSinkFor(parentID string, parent event.Sink, refSrc func() string) event.Sink {
	if parent == nil {
		return event.Discard
	}
	return event.FuncSink(func(e event.Event) {
		switch e.Kind {
		case event.Text:
			ref := ""
			if refSrc != nil {
				ref = refSrc()
			}
			if ref == "" {
				return // 无消费方（无会话 tab），维持有意丢弃
			}
			parent.Emit(event.Event{Kind: event.SubagentText, Text: e.Text, SubagentRef: ref, ParentToolID: parentID})
		case event.SubagentText:
			// 技能子代理路径（RunPersistedSubAgent 在 sink 外层转标 ref）：
			// 这里补打父 task 调用 ID 后透传。
			e.ParentToolID = parentID
			parent.Emit(e)
		case event.ToolDispatch, event.ToolResult:
			e.Tool.ParentID = parentID
			e.Tool.ID = parentID + "/" + e.Tool.ID
			parent.Emit(e)
		case event.Usage:
			// Override source so StatsPanel can split main vs subagent.
			e.UsageSource = event.UsageSourceSubagent
			// 成员标识（2026-12-11）：ref=本次运行、parentId=直接父的 task 调用 ID。
			// 嵌套委派时事件先过内层 sink——以最内层为准、不被外层覆写（与
			// meta.SpawnCallID 同值）。成员时间线据此从父日志认领自己的用量行，
			// 上游统计卡「当前 Agent / 子 Agent」费用分列才有数据源。
			if e.ParentToolID == "" {
				e.ParentToolID = parentID
			}
			if e.SubagentRef == "" && refSrc != nil {
				e.SubagentRef = refSrc()
			}
			parent.Emit(e)
		case event.SubagentMessage:
			// v4.26：子代理完成回投透传父 sink，打点父 task 调用 ID——前端
			// 据此把答复文本挂到对应 task 卡片下（与子工具嵌套同键位）。
			// 其余 kind（Reasoning/Turn* 等）维持有意丢弃，避免子代理
			// 过程噪音进入主聊天。
			e.ParentToolID = parentID
			parent.Emit(e)
		}
	})
}

// subagentRunRef 返回子代理 transcript 引用（run 为 nil（临时子代理）或无
// ref 时返回空串——wire/log payload 中该字段省略）。
func subagentRunRef(run *SubagentRun) string {
	if run == nil {
		return ""
	}
	return run.Ref
}
