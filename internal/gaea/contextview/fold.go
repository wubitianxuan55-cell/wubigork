package contextview

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/gaea/gaea/internal/gaea/agent/session"
	"github.com/gaea/gaea/internal/gaea/event"
)

// 常量：上下文分类标签（浏览器/归档重建用）。
const (
	catSystem    = "system"
	catTools     = "tools"
	catUser      = "user"
	catInject    = "inject"
	catSkill     = "skill"
	catAssistant = "assistant"
	catTool      = "tool"
)

const (
	// refContextPrefix 是 ResolveRefs 注入上下文时拼进 user 消息的前缀
	// （control.Submit）。折叠时把前缀块拆到 inject 分类，保持与效果图口径一致。
	refContextPrefix = "Referenced context:\n\n"
	maxBrief         = 160
	maxNodePreview   = 300
)

// 浏览器视图上限（对齐 dsh-context DEFAULT_BOUNDS 的诚实子集）。上限只收
// 「浏览器视图」：token 合计与差分走增量计数器（见 snapshotSurface），视图
// 截断不改变构成口径；NodesDropped/NodesFloor 向前端标注边界。
const (
	maxNodes    = 2000 // 活跃 surface 节点（dsh maxNodes 同值）
	maxArchive  = 400  // 压缩归档（dsh maxArchiveNodes 同值）
	maxEvents   = 400  // 上下文事件（dsh maxEvents 同值）
	maxFiles    = 400  // 文件活动（dsh maxFileOps 同值）
	maxCommands = 400  // 命令执行（dsh maxCommands 同值）
	maxCmdPrevw = 240  // 命令行预览截断（全文在日志 tool_dispatch）
	maxSpans    = 2000 // 计时段（步详情时间轴条带）
)

// 计时段类型（对齐上游 TimingSpan.kind；gaea 日志没有流式工具参数增量，
// toolarg 段诚实缺席）。
const (
	spanTTFT      = "ttft"
	spanReasoning = "reasoning"
	spanText      = "text"
	spanTools     = "tools"
)

// FoldTimeline 把会话日志条目序列折叠为逐请求上下文快照。纯函数：同输入
// 必同输出，retention 为 0 时使用 DefaultRetention，RetainAllRequests（负数）
// 时请求记录全保留。
//
// 口径是**主代理自己的上下文**：子代理的工具调用/结果/用量行（派发带
// parentId、用量 source=subagent，与主代理混写在同一份日志里）不是主代理
// 模型看到的东西——不进请求面、七分类构成、模型可见节点、请求 brief、
// 缓存命中率与首字/生成耗时（2026-12-11 根修：此前混记，66 个子代理的
// 会话「当前上下文」显示 72 万 token 而主代理真实 prompt 只有 17 万；
// Token 卡的命中率随保留窗口里父子请求的配比上下跳）。子代理自己的
// 上下文看 GaeaSubagentContextView（transcript 折叠）。文件活动/命令时间线/
// 工具调用计数是会话级活动面，仍含子代理行。要子代理记录的聚合面（跨会话
// 洞察：token 与工具活动属本会话的派生开销）走 FoldSessionTimeline。
func FoldTimeline(entries []session.LogEntry, window int64, retention int) ContextTimeline {
	return fold(entries, window, retention, false)
}

// FoldSessionTimeline 是 FoldTimeline 的聚合专用形态：主代理口径不变，另把
// 子代理用量行折成的请求记录（SubRequests，日志序）与工具/技能活动点
// （SubNodes）留在结果里。给不出桥的聚合消费方（跨会话洞察）用——会话
// token/费用/请求数与工具统计要含子代理。
func FoldSessionTimeline(entries []session.LogEntry, retention int) ContextTimeline {
	return fold(entries, 0, retention, true)
}

func fold(entries []session.LogEntry, window int64, retention int, sessionScope bool) ContextTimeline {
	if retention == 0 {
		retention = DefaultRetention
	}
	f := &folding{window: window, sessionScope: sessionScope}
	for _, e := range entries {
		f.apply(e)
	}
	f.killOpenCmds(0) // 收尾：未闭合命令（回合被硬杀无 turn_done）按 killed 落地
	f.trimBrowserWindow()
	tl := ContextTimeline{
		Ok:           true,
		Window:       f.window,
		Current:      f.current(),
		Stats:        f.stats,
		Events:       f.events,
		Nodes:        f.nodes,
		Archive:      f.archive,
		Files:        f.files,
		NodesDropped: f.nodesDropped,
		NodesFloor:   f.nodesFloor,
		Model:        f.model,
		Provider:     f.provider,
		ToolTally:    f.toolTally,
		ProgramTally: f.programTally,
		HumanInputs:  f.humanInputs,
		Answers:      f.answers,
		LastUser:     f.lastUserText,
		Spans:        f.spans,
	}
	if split := f.assistantReasoningLive + f.assistantAnswersLive + f.assistantCallsLive; split > 0 {
		tl.CurrentAssistant = &AssistantSplit{
			Reasoning:    f.assistantReasoningLive,
			AnswerTokens: f.assistantAnswersLive,
			CallTokens:   f.assistantCallsLive,
		}
	}
	if len(f.commands) > 0 {
		tl.Commands = f.commands
		tl.CommandStats = f.commandStats()
	}
	if n := len(f.requests); retention >= 0 && n > retention {
		tl.Requests = append([]RequestRecord(nil), f.requests[n-retention:]...)
	} else {
		tl.Requests = append([]RequestRecord(nil), f.requests...)
	}
	if n := len(f.subRequests); n > 0 {
		if retention >= 0 && n > retention {
			tl.SubRequests = append([]RequestRecord(nil), f.subRequests[n-retention:]...)
		} else {
			tl.SubRequests = append([]RequestRecord(nil), f.subRequests...)
		}
	}
	if len(f.subNodes) > 0 {
		tl.SubNodes = append([]SurfaceNode(nil), f.subNodes...)
	}
	f.timingClose()
	if f.timing.nonZero() {
		t := f.timing
		t.Tools = f.timingToolsRanked()
		tl.Timing = &t
	}
	if f.rateIn > 0 || f.rateOut > 0 || f.rateCacheHit > 0 {
		tl.Rate = &CostRate{
			InputPer1M:    f.rateIn,
			OutputPer1M:   f.rateOut,
			CacheHitPer1M: f.rateCacheHit,
			Currency:      f.currency,
		}
	}
	// Go 的 nil 切片会序列化成 JSON null，前端按数组消费（.length / for-of）
	// 会整页崩——空会话恰好四条全 nil。统一兜底为空切片。
	if tl.Requests == nil {
		tl.Requests = []RequestRecord{}
	}
	if tl.Events == nil {
		tl.Events = []ContextEvent{}
	}
	if tl.Nodes == nil {
		tl.Nodes = []SurfaceNode{}
	}
	if tl.Archive == nil {
		tl.Archive = []SurfaceNode{}
	}
	if tl.Files == nil {
		tl.Files = []FileActivity{}
	}
	if tl.Commands == nil {
		tl.Commands = []CommandRecord{}
	}
	if tl.Spans == nil {
		tl.Spans = []TimingSpan{}
	}
	// The caller passes the model's current window. Historical request headers
	// may carry an older value (for example 256k before an Office model switch);
	// those remain in per-request records, but the live timeline summary must
	// reflect the current 1M window.
	if window > 0 {
		tl.Window = window
	}
	return tl
}

// folding 是折叠器的单遍状态。
type folding struct {
	window int64
	turn   int
	step   int

	systemTok    int64  // 最新 request_header 的 system prompt 估算
	toolsTok     int64  // 最新 request_header 的 tool schema 估算
	lastSysNode  string // 已入 nodes 的 system 预览（变化才新增节点）
	lastToolsKey string // 已入 nodes 的工具名集合键（变化才新增节点）

	userTok      int64 // 活着的 user 节点 token 合计
	injectTok    int64 // 活着的 inject 节点 token 合计
	skillTok     int64 // 活着的 skill 节点 token 合计（run_skill 结果）
	assistantTok int64 // 活着的 assistant 节点 token 合计（含运行期工具调用参数重放账）
	toolTok      int64 // 活着的 tool 节点 token 合计

	// assistant 活节点的三拆（与 assistantTok 同拍增减；压缩时随节点一起回收）：
	// 上游 Token 圆环把「助手」拆成思考 / 回复 / 工具调用参数三段画，读的就是这组
	// 当前在上下文里的拆分。按计数器维护而不是扫节点表，浏览器节点窗口截断不影响。
	assistantReasoningLive int64
	assistantAnswersLive   int64
	assistantCallsLive     int64

	// catItems 是各活分类的节点条数（user/inject/skill/assistant/tool）。
	// 与上面 token 计数器同为增量维护：浏览器视图截断（trimBrowserWindow）
	// 只动节点列表，不动这里——差分快照的口径不受视图上限影响。
	catItems map[string]int64

	nodes   []SurfaceNode
	archive []SurfaceNode

	// ─── 对比上一步（per-request surface 快照）状态：与上面各字段同趟维护 ───
	prevSurface *surfaceSnapshot // 上一次请求快照点（nil=尚无基线，首个请求 First）
	compactMark int64            // 最近一次压缩事件 seq（快照间变化=Approx 近似）

	requests []RequestRecord
	events   []ContextEvent
	stats    Stats

	pending *RequestRecord // request_header 已开、usage 未到的请求

	lastUser      string
	lastIn        []string
	lastAssistant string
	lastToolCall  string
	// brief 跳转锚点（2.5d）：brief 文本来源事件的 seq（对应 SurfaceNode）。
	// user/assistant 取消息事件自身（节点同 seq）；tool 交换在结果到达时锚到
	// 结果节点（结果行带来源 chip+全文，比派发事件更有跳转价值），结果未到前
	// 保持 assistant 锚（调用文本在 assistant 消息里）。0=暂无锚点。
	lastUserSeq      int64
	lastAssistantSeq int64
	lastToolCallSeq  int64
	files            []FileActivity
	fileIdx          map[string]int // 同工具+动作+路径+轮次+步骤 → files 下标（合并去重）
	// fileByDispatch 是 dispatch id → files 下标（v4.81 结果阶段回填命中行数；
	// LRU 淘汰重建时一并作废）。
	fileByDispatch map[string]int
	cacheHit       int64
	cacheMiss      int64
	cost           float64
	currency       string
	rateIn         float64 // 最近一次 usage 上报的单价（每 1M tokens）
	rateOut        float64
	rateCacheHit   float64
	provider       string // 最新 request_header 的供应商实例名（切换事件判定）
	model          string // 最新 request_header 的模型 id（没戳的日志为空；只被非空值覆盖）
	toolTally      map[string]int
	programTally   map[string]int
	humanInputs    int
	answers        int
	lastUserText   string
	spans          []TimingSpan

	// ─── 子代理分流状态 ───
	// subCalls 是子代理工具调用的派发 id 集：tool_result 行不带 parentId，
	// 靠它与派发行配对（结果到达即出集）。subRequests/subNodes 是子代理的
	// 用量记录与工具/技能活动点，只在 sessionScope（聚合形态）时保留——
	// 视图形态不出桥。
	subCalls     map[string]bool
	subRequests  []RequestRecord
	subNodes     []SurfaceNode
	sessionScope bool

	// ─── 命令执行折叠（bash 工具推导）状态 ───
	openCmds map[string]*CommandRecord // dispatch id → 待收结果的命令记录
	commands []CommandRecord

	// pendingSkill 是 run_skill 派发 id → 技能名（结果节点 Name 用）。
	pendingSkill map[string]string

	// 浏览器视图边界（trimBrowserWindow 落值，FoldTimeline 导出）。
	nodesDropped int
	nodesFloor   int64

	// ─── 耗时折叠（timing）状态：与上面各字段同趟累加，不引入第二遍扫描 ───
	timing    ContextTiming
	turnStart int64 // 当前轮 turn_started ts（0=无开启轮次）
	stepStart int64 // 当前步起点（request_header ts；0=未知，退化用 lastTs）
	genStart  int64 // 当前步首 token（首条 reasoning/text 增量）ts（0=未到）
	lastTs    int64 // 上一条日志的 ts（步骤起点退化基准）
	// 思考/回复分段计时（1:1 上游 Timing Stats 拆分；秒级首末差）。
	reasoningStart int64
	reasoningLast  int64
	textStart      int64
	textLast       int64
	openTools      map[string]toolOpen
	toolAgg        map[string]*toolAgg
}

// toolOpen 是一次已派发未收结果的工具调用（按调用 id 配对）。
type toolOpen struct {
	name string
	ts   int64
}

// toolAgg 是单个工具名的耗时累计。
type toolAgg struct {
	calls int
	ms    int64
}

func (f *folding) apply(e session.LogEntry) {
	switch e.Kind {
	case "turn_started":
		f.turn++
		f.step = 0
		// stats.Turns 同步计数（真实数据探针定罪：旧日志无 usage 事件时
		// stats.Turns/Steps 恒 0，但请求与轮次明明存在——只在 usage 路径
		// 更新是漏账；这里改为事件驱动，usage 路径的赋值保持幂等）。
		f.stats.Turns = f.turn
		f.timingTurnStart(e)
	case "request_header":
		f.applyHeader(e)
		f.timingStepStart(e)
	case "user_message":
		f.applyUser(e)
	case "reasoning", "text":
		// 主回合的推理/文本增量落盘（v4.62 起子代理增量 wire-only 不落盘），
		// 首条增量即该步「首 token」——真实 TTFT 的秒粒度近似。
		f.timingToken(e)
		f.timingSpan(e, e.Kind == "reasoning")
	case "message", "assistant_message":
		f.applyAssistant(e)
		f.timingAssistant(e)
	case "tool_dispatch":
		f.applyToolDispatch(e)
		f.timingToolDispatch(e)
	case "tool_result":
		f.applyToolResult(e)
		f.timingToolResult(e)
	case "usage":
		// 子代理用量不是主代理的请求：先分流（不关主代理在途请求、不重置
		// 步起点、不把子代理输出记进主代理的解码量）。
		if f.applySubagentUsage(e) {
			break
		}
		f.applyUsage(e)
		f.timingUsage(e)
		f.timingOutput(usagePayloadOf(e.Payload))
	case "turn_done":
		f.closePending(e)
		f.killOpenCmds(e.Ts)
		f.timingTurnDone(e)
	case "compaction_done":
		f.applyCompaction(e)
	case "ask_request":
		f.applyAsk(e)
	}
	// 上一条日志 ts（下一步骤起点 header 缺失时的退化基准）。
	if e.Ts > 0 {
		f.lastTs = e.Ts
	}
}

// closePending 在回合结束（turn_done）时关闭仍未收到 usage 的待完成请求：
// 用当前估算分类落一条 estimated 记录——旧日志（迁移/兜底投影）与不报用量
// 的提供方因此仍有趋势柱，诚实标注「估算」不伪造用量数字。
func (f *folding) closePending(e session.LogEntry) {
	rec := f.pending
	if rec == nil {
		return
	}
	rec.Estimated = true
	// 刷新到回合末的当前估算构成（旧日志没有逐请求用量，回合末构成是
	// 「该请求发生时模型可见上下文」的最诚实近似）。
	rec.Category = f.current()
	rec.Ts = e.Ts
	rec.BriefUserSeq = f.lastUserSeq
	rec.BriefRespSeq = f.lastToolCallSeq
	if rec.BriefRespSeq == 0 {
		rec.BriefRespSeq = f.lastAssistantSeq
	}
	if rec.BriefResp == "" {
		rec.BriefResp = f.lastToolCall
	}
	if rec.BriefResp == "" {
		rec.BriefResp = f.lastAssistant
	}
	f.requests = append(f.requests, *rec)
	// stats.Steps 同步（同上：estimated 关闭的请求也计步，旧日志不再恒 0）。
	if rec.Step > f.stats.Steps {
		f.stats.Steps = rec.Step
	}
	f.pending = nil
}

// applyHeader 记录请求头（system prompt + 工具 schema），并开启一个待完成的
// 请求记录（等 usage 带上真实用量后关闭）。
func (f *folding) applyHeader(e session.LogEntry) {
	var h requestHeaderPayload
	if err := json.Unmarshal(e.Payload, &h); err != nil {
		return
	}
	if h.Window > 0 {
		f.window = int64(h.Window)
	}
	// 供应商实例戳（v4.542 刀1）：请求头带 provider 实例名，折叠出模型切换
	// 事件（dsh switch 事件同款）。旧日志无戳（零值），不造事件。
	// 标签取「模型 id，没戳则供应商实例名」：有模型 id 的日志按模型切换记，
	// 旧日志口径不变（按供应商实例切换记）。
	if h.Provider != "" || h.Model != "" {
		label := providerModelLabel(h.Provider, h.Model)
		if (f.provider != "" || f.model != "") && label != providerModelLabel(f.provider, f.model) {
			f.events = append(f.events, ContextEvent{
				Kind: "switch",
				Seq:  e.Seq,
				From: providerModelLabel(f.provider, f.model),
				To:   label,
				Turn: f.turn,
				Step: f.step,
				Ts:   e.Ts,
			})
		}
		if h.Provider != "" {
			f.provider = h.Provider
		}
		if h.Model != "" {
			f.model = h.Model
		}
	}
	f.systemTok = estimateTokens(h.System)
	var toolsTotal int64
	var toolNames []string
	for _, t := range h.Tools {
		toolsTotal += estimateTokens(t.Schema)
		if t.Name != "" {
			toolNames = append(toolNames, t.Name)
		}
	}
	f.toolsTok = toolsTotal
	// 模型可见节点：system prompt / 工具集合只在「变化」时新增一条
	// （每步重复入列会刷屏；节点文本是预览，全文在日志 request_header 里）。
	if h.System != "" && f.lastSysNode != h.System {
		f.lastSysNode = h.System
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catSystem, Tokens: f.systemTok, Text: briefOf(h.System, maxNodePreview)})
	}
	toolsKey := strings.Join(toolNames, "|")
	if toolsTotal > 0 && f.lastToolsKey != toolsKey {
		f.lastToolsKey = toolsKey
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catTools, Tokens: toolsTotal, Text: briefOf(strings.Join(toolNames, " · "), maxNodePreview)})
	}

	rec := RequestRecord{
		Seq:       e.Seq,
		Ts:        e.Ts,
		Turn:      f.turn,
		Step:      f.step + 1,
		Category:  f.current(),
		BriefUser: f.lastUser,
		BriefIn:   append([]string(nil), f.lastIn...),
		BriefResp: f.lastToolCall,
		Provider:  f.provider,
		Model:     f.model,
		// 跳转锚点与 brief 文本同源同拍：user 锚最后一条用户消息节点，resp 锚
		// 优先工具结果节点、退化 assistant 消息节点（0=前端不渲染跳转）。
		BriefUserSeq: f.lastUserSeq,
		BriefRespSeq: f.lastToolCallSeq,
	}
	if rec.BriefRespSeq == 0 {
		rec.BriefRespSeq = f.lastAssistantSeq
	}
	if rec.BriefResp == "" {
		rec.BriefResp = f.lastAssistant
	}
	// 对比上一步：快照点与 Category 同拍（header 组装时），delta 与分类构成自洽。
	f.attachRequestDelta(&rec)
	// v4.212：前缀稳定判定（request_header 编译摘要 → 趋势柱证据链）。
	if h.PrefixStable != nil {
		rec.Prefix = &PrefixVerdict{
			Stable:       *h.PrefixStable,
			PrefixBytes:  h.PrefixBytes,
			AppendCount:  h.AppendCount,
			RewriteCount: h.RewriteCount,
			Hash:         h.CompileHash,
			PrevHash:     h.PrevCompileHash,
		}
	}
	f.pending = &rec
}

// applyUser 处理用户消息；带 "Referenced context:" 前缀的拆分为 inject + user。
func (f *folding) applyUser(e session.LogEntry) {
	var p userPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	// 2.5b 后半：用户消息里的图片附件引用（@路径）计入 stats.Images
	// （此前恒 0 的死字段；引用出现次数口径）。
	f.stats.Images += countImageRefs(p.Content)
	inject, user := splitInjected(p.Content)
	if user != "" {
		tok := estimateTokens(user)
		f.userTok += tok
		f.humanInputs++
		// 引用块拆出后正文以空行开头：先去首尾空白再取首行预览，否则用户节点
		// 的预览与最近一条用户消息恒为空（带 @引用 的消息在浏览器里成空行）。
		trimmed := strings.TrimSpace(user)
		f.lastUser = briefOf(trimmed, maxBrief)
		f.lastUserText = briefOf(trimmed, 200)
		f.lastUserSeq = e.Seq
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catUser, Tokens: tok, Text: briefOf(trimmed, maxNodePreview)})
	}
	if inject != "" {
		tok := estimateTokens(inject)
		f.injectTok += tok
		f.stats.Injects++
		// 刀13（1:1 上游 inject 事件 form 细分）：引用块自带结构标签
		// （<file path=…>/<dir>/<image>/<referenced-session>/<resource>，
		// 与 control.refs.go appendRefBlock 落盘格式对拍），解析出源形态与
		// 定位名；解析不到标签（旧格式/其他来源）回退正文预览。
		form, src := classifyInjectSources(inject)
		if src == "" {
			src = briefOf(strings.TrimSpace(strings.TrimPrefix(inject, refContextPrefix)), 80)
		}
		f.lastIn = append(f.lastIn, src)
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catInject, Tokens: tok, Text: briefOf(inject, maxNodePreview)})
		// inject 事件（1:1 上游 Context Events Inject 行：来源·摘要 + delta）；
		// 此前只统计不落事件，事件流看不到注入何时发生。
		f.events = append(f.events, ContextEvent{
			Kind:   "inject",
			Seq:    e.Seq,
			Delta:  tok,
			Source: src,
			Form:   form,
			Turn:   f.turn,
			Step:   f.step,
			Ts:     e.Ts,
		})
	}
}

// inject 形态机器键（ContextEvent.Form；前端 i18n 渲染分类 chip）。
const (
	injectFormFile     = "file"
	injectFormDir      = "dir"
	injectFormImage    = "image"
	injectFormSession  = "session"
	injectFormResource = "resource"
	injectFormMixed    = "mixed"
)

// injectSourceTagRe 匹配引用块开标签及其定位属性（appendRefBlock 形如
// `<file path="a/b.txt">` / `<resource ref="@srv:uri">`；首引号串即定位）。
var injectSourceTagRe = regexp.MustCompile(
	`<(file|dir|image|referenced-session|resource)\b[^>]*?"([^"]+)"`)

// classifyInjectSources 从引用块文本解析源标签，返回（form, 定位名串）。
// form=单一形态键；≥2 种形态=mixed。名串取前 3 个定位（路径取 basename，
// 引用截 24 列），更多以 +N 计。无标签返回空串（调用方回退正文预览）。
func classifyInjectSources(block string) (string, string) {
	matches := injectSourceTagRe.FindAllStringSubmatch(block, -1)
	if len(matches) == 0 {
		return "", ""
	}
	kindOf := func(tag string) string {
		switch tag {
		case "file":
			return injectFormFile
		case "dir":
			return injectFormDir
		case "image":
			return injectFormImage
		case "referenced-session":
			return injectFormSession
		default:
			return injectFormResource
		}
	}
	kinds := map[string]bool{}
	locators := make([]string, 0, len(matches))
	for _, m := range matches {
		kinds[kindOf(m[1])] = true
		loc := m[2]
		if m[1] == "file" || m[1] == "dir" || m[1] == "image" {
			loc = filepath.Base(loc)
		}
		if len(loc) > 24 {
			loc = loc[:24]
		}
		locators = append(locators, loc)
	}
	const maxShown = 3
	source := strings.Join(locators[:min(len(locators), maxShown)], " · ")
	if len(locators) > maxShown {
		source += fmt.Sprintf(" +%d", len(locators)-maxShown)
	}
	form := injectFormMixed
	if len(kinds) == 1 {
		for k := range kinds {
			form = k
		}
	}
	return form, source
}

// applyAssistant 处理 assistant 文本（message / assistant_message），三拆
// 思考/正文/工具调用参数（对齐 dsh-context assistantReasoning/Answer/Call）。
// 口径：token 账只认 message/assistant_message（流式增量事件不重复计）；
// 工具调用参数两条来源互斥不重计——运行期日志 message 不内嵌 tool_calls
// （EventLogSink 只落 text/reasoning），参数在 tool_dispatch 事件里另账累计
// （见 applyToolDispatch）；迁移日志（ToLogEntries）反之，tool_calls 内嵌于
// assistant_message、无派发事件。
func (f *folding) applyAssistant(e session.LogEntry) {
	var p assistantPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	// 响应序号：本行就是当前待完成请求的响应消息（运行期日志的 message 行；
	// 同一请求只认第一条）。没有待完成请求的孤儿消息不记。
	if f.pending != nil && f.pending.ResponseSeq == 0 {
		f.pending.ResponseSeq = e.Seq
	}
	if strings.TrimSpace(p.Text) != "" {
		f.answers++
	}
	ans := estimateTokens(p.Text)
	reas := estimateTokens(p.Reasoning)
	var call int64
	for _, tc := range p.ToolCalls {
		if tc.Name != "" {
			call += estimateTokens(tc.Name + " " + tc.Args)
		}
		// legacy 命令推导（v4.542 真实数据探针定罪：迁移日志零 tool_dispatch，
		// 命令时间线恒空而 bash 结果在——内嵌 tool_calls 即派发事实，按其 id
		// 开挂起命令，后续 tool_result 既有配对照常收尾）。Start=消息 ts
		// （秒级粒度下与真实 exec 起点同拍）；运行期日志 message 不内嵌
		// tool_calls，两路径互斥不重计。
		if tc.Name == "bash" && tc.ID != "" {
			f.openCommand(e, tc.ID, tc.Name, tc.Args)
		}
	}
	total := ans + reas + call
	if total == 0 {
		return
	}
	f.assistantTok += total
	f.stats.AssistantReasoning += reas
	f.stats.AssistantAnswerTokens += ans
	f.stats.AssistantCallTokens += call
	f.assistantReasoningLive += reas
	f.assistantAnswersLive += ans
	f.assistantCallsLive += call
	if p.Text != "" {
		f.lastAssistant = briefOf(p.Text, maxBrief)
		f.lastAssistantSeq = e.Seq
	}
	for _, tc := range p.ToolCalls {
		if tc.Name != "" {
			f.lastToolCall = briefOf(tc.Name+" "+tc.Args, maxBrief)
			f.lastToolCallSeq = e.Seq
		}
	}
	f.addNode(SurfaceNode{
		Seq: e.Seq, Ts: e.Ts, Cat: catAssistant, Tokens: total,
		Text:      briefOf(p.Text, maxNodePreview),
		Reasoning: reas, AnswerTokens: ans, CallTokens: call,
	})
}

// applyToolDispatch 记录工具调用的简短回复（供步骤 brief 的 Response 行），
// 并给运行期工具调用参数记重放账（assistant 分类子计数；见 applyAssistant
// 口径注）、给 bash 命令与 run_skill 技能开挂起记录。
func (f *folding) applyToolDispatch(e session.LogEntry) {
	var p toolDispatchPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	if p.Partial || p.Name == "" {
		return
	}
	// task 委派派发 = 派生代理事件（对齐上游 agent 事件）。
	if p.Name == "task" {
		f.applyAgentSpawn(e, p.Args)
	}
	if p.ParentID != "" {
		f.applySubagentDispatch(e, p)
		return
	}
	// 运行期参数重放账：工具名+参数会随助手消息进入后续请求的上下文
	// （迁移日志无派发事件、由 applyAssistant 的内嵌 tool_calls 记账）。
	// 挂到最后一条 assistant 节点上（参数紧跟该消息入上下文）：节点携带
	// 子计数，压缩时随节点一起回收，不留虚账。
	callTok := estimateTokens(p.Name + " " + p.Args)
	f.attachCallTokens(callTok)
	f.lastToolCall = briefOf(p.Name+" "+p.Args, maxBrief)
	// 参数带图片路径（识图 image_path 等）同样计入图片引用数。
	f.stats.Images += countImageRefs(p.Args)
	f.openCommand(e, p.ID, p.Name, p.Args)
	f.pendingSkillName(e.Seq, p.ID, p.Name, p.Args)
	f.recordFile(e.Seq, e.Ts, p.Name, p.Args, "", false, p.ID)
}

// applySubagentDispatch 折子代理的工具派发（payload.parentId=父 task 调用
// ID）。它不是主代理的上下文：调用参数不记 assistant 重放账、不改请求
// brief；记下派发 id 供结果行配对（tool_result 行不带 parentId）。文件
// 活动、命令时间线、图片引用数是会话级活动面，照常记。
func (f *folding) applySubagentDispatch(e session.LogEntry, p toolDispatchPayload) {
	if p.ID != "" {
		if f.subCalls == nil {
			f.subCalls = map[string]bool{}
		}
		f.subCalls[p.ID] = true
	}
	f.stats.Images += countImageRefs(p.Args)
	f.openCommand(e, p.ID, p.Name, p.Args)
	f.pendingSkillName(e.Seq, p.ID, p.Name, p.Args)
	f.recordFile(e.Seq, e.Ts, p.Name, p.Args, "", false, p.ID)
}

// isSubagentResult 判定一条工具结果是否出于子代理：payload 自带 parentId
// （新写入端）或 id 配对到子代理派发（配对即出集）。
func (f *folding) isSubagentResult(p toolResultPayload) bool {
	if p.ParentID != "" {
		return true
	}
	if f.subCalls[p.ID] {
		delete(f.subCalls, p.ID)
		return true
	}
	return false
}

// applySubagentResult 折子代理的工具结果：不入主代理的 tool/skill 分类与
// 模型可见节点、不改 brief 锚点、不计剪枝与技能装载（那是主代理上下文的
// 注入事件）——子代理自己的上下文看 GaeaSubagentContextView。工具调用
// 计数、命令收尾与文件活动是会话级活动面，照常记；聚合形态另把工具/技能
// 活动点留在 subNodes，供洞察按事件日归因、排 Top。
func (f *folding) applySubagentResult(e session.LogEntry, p toolResultPayload) {
	if p.Name == "run_skill" {
		if f.sessionScope {
			f.subNodes = append(f.subNodes, SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catSkill, Tool: p.Name, Name: f.takeSkillName(p.ID)})
		}
	} else {
		f.stats.ToolCalls++
		if p.Name != "" {
			if f.toolTally == nil {
				f.toolTally = map[string]int{}
			}
			f.toolTally[p.Name]++
		}
		if f.sessionScope {
			f.subNodes = append(f.subNodes, SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catTool, Tool: p.Name})
		}
	}
	f.closeCommand(p.ID, e, p)
	f.recordFile(e.Seq, e.Ts, p.Name, "", p.Output, true, p.ID)
}

// applySubagentUsage 折子代理的用量行（payload.source=subagent），返回 true=
// 已按子代理处理、主代理请求面不动。此前它走主代理同一条路径：关掉主代理
// 在途的 pending 请求并把 prompt 记成子代理的数、白计一步、把会话级缓存
// 命中率改写成该子代理自己的累计值。子代理 token 是本会话的派生开销：
// 单列进 Stats.Subagent*（会话费用估算只含主代理，洞察按请求记录合计）；
// 请求记录只在聚合形态（sessionScope）时保留。
func (f *folding) applySubagentUsage(e session.LogEntry) bool {
	var p usagePayload
	if err := json.Unmarshal(e.Payload, &p); err != nil || p.Source != event.UsageSourceSubagent {
		return false
	}
	f.stats.SubagentRequests++
	f.stats.SubagentPromptTokens += p.PromptTokens
	f.stats.SubagentOutputTokens += p.CompletionTokens
	f.stats.SubagentCacheHitTokens += p.CacheHitTokens
	rec := RequestRecord{
		Seq: e.Seq, Ts: e.Ts, Turn: f.turn, Step: f.step,
		PromptTokens:    p.PromptTokens,
		OutputTokens:    p.CompletionTokens,
		CacheHitTokens:  p.CacheHitTokens,
		CacheMissTokens: p.CacheMissTokens,
		Provider:        p.Provider,
		Model:           p.Model,
	}
	if p.CacheHitPrice > 0 || p.Input > 0 || p.Output > 0 {
		rec.Cost = (float64(p.CacheHitTokens)*p.CacheHitPrice +
			float64(p.CacheMissTokens)*p.Input +
			float64(p.CompletionTokens)*p.Output) / 1e6
		f.stats.SubagentCostEstimate += rec.Cost
	}
	if f.sessionScope {
		f.subRequests = append(f.subRequests, rec)
	}
	return true
}

// openCommand 把 bash 派发折进命令执行时间线（挂起态，结果到达时关闭）。
// 非 bash 工具不构成命令记录（dsh 命令卡口径=shell 执行）。
func (f *folding) openCommand(e session.LogEntry, dispatchID, tool, args string) {
	if tool != "bash" {
		return
	}
	var a struct {
		Command    string `json:"command"`
		Background bool   `json:"run_in_background"`
	}
	if err := json.Unmarshal([]byte(args), &a); err != nil || a.Command == "" {
		return // 非 JSON/无命令：诚实不造记录
	}
	if f.openCmds == nil {
		f.openCmds = map[string]*CommandRecord{}
	}
	// 逐命令程序名计数（与洞察页程序统计同一提取口径）。
	if program := commandProgram(a.Command); program != "" {
		if f.programTally == nil {
			f.programTally = map[string]int{}
		}
		f.programTally[program]++
	}
	rec := &CommandRecord{
		Seq:        e.Seq,
		Time:       e.Ts,
		Tool:       tool,
		Cmd:        briefOf(a.Command, maxCmdPrevw),
		Turn:       f.turn,
		Step:       f.step,
		Start:      e.Ts,
		Background: a.Background,
		Derived:    true,
	}
	f.openCmds[dispatchID] = rec
}

// pendingSkillName 记 run_skill 派发的技能名（结果节点 Name 展示用）。
func (f *folding) pendingSkillName(seq int64, dispatchID, tool, args string) {
	if tool != "run_skill" {
		return
	}
	var a struct {
		Name string `json:"name"`
	}
	if err := json.Unmarshal([]byte(args), &a); err != nil || a.Name == "" {
		return
	}
	if f.pendingSkill == nil {
		f.pendingSkill = map[string]string{}
	}
	f.pendingSkill[dispatchID] = a.Name
}

// attachCallTokens 把工具调用参数重放账挂到最后一条 assistant 节点（Tokens
// 与 CallTokens 同加，压缩随节点回收；stats 子计数同步累计）。找不到宿主
// 节点（极端：回合第一个动作就是工具调用）只进计数器——该笔在压缩时无法
// 回收，诚实近似（幅度=单次调用参数，残留到会话末）。
func (f *folding) attachCallTokens(tok int64) {
	if tok == 0 {
		return
	}
	f.assistantTok += tok
	f.stats.AssistantCallTokens += tok
	f.assistantCallsLive += tok
	for i := len(f.nodes) - 1; i >= 0; i-- {
		if f.nodes[i].Cat == catAssistant {
			f.nodes[i].Tokens += tok
			f.nodes[i].CallTokens += tok
			return
		}
	}
}

// killOpenCmds 把仍未收到结果的命令落为 killed（回合中断/日志截断）。
// ts>0 用事件时间戳收尾；ts=0 是折叠收尾兜底（End 留零=未知）。
func (f *folding) killOpenCmds(ts int64) {
	for id, rec := range f.openCmds {
		rec.Status = CommandKilled
		rec.End = ts
		f.commands = append(f.commands, *rec)
		delete(f.openCmds, id)
	}
}

// closeCommand 用工具结果关闭挂起的命令记录（成功/失败 + 诚实可提取的
// 退出码与输出量）。exit 只认 bash JSON 信封（output_format=json）里的
// exit_code 字段；plain 输出无退出码，留零不猜。
func (f *folding) closeCommand(dispatchID string, e session.LogEntry, p toolResultPayload) {
	rec, ok := f.openCmds[dispatchID]
	if !ok {
		return
	}
	delete(f.openCmds, dispatchID)
	rec.ResultSeq = e.Seq
	rec.End = e.Ts
	if p.Err != "" {
		rec.Status = CommandFailed
		rec.Err = true
	} else {
		rec.Status = CommandCompleted
	}
	rec.OutChars = int64(utf8.RuneCountInString(p.Output))
	rec.Truncated = p.Truncated
	var env struct {
		ExitCode *float64 `json:"exit_code"`
	}
	if err := json.Unmarshal([]byte(p.Output), &env); err == nil && env.ExitCode != nil {
		rec.Exit = int64(*env.ExitCode)
	}
	f.commands = append(f.commands, *rec)
}

// commandStats 从命令时间线汇总会话摘要（runs/failed/ms/bg）。ms 是秒级
// 时间戳差值×1000 的诚实近似（与 Timing 同口径）。
func (f *folding) commandStats() *CommandStats {
	s := &CommandStats{Runs: len(f.commands)}
	for _, c := range f.commands {
		if c.Err {
			s.Failed++
		}
		if c.Background {
			s.Bg++
		}
		if c.End > c.Start {
			s.Ms += (c.End - c.Start) * 1000
		}
	}
	return s
}

// applyToolResult 处理工具结果节点；截断记一次 prune 事件。run_skill 的
// 结果单列 skill 分类（技能内容不藏在 tool 里，对齐 dsh 第七分类）；bash
// 结果关闭挂起的命令记录。
func (f *folding) applyToolResult(e session.LogEntry) {
	var p toolResultPayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	if f.isSubagentResult(p) {
		f.applySubagentResult(e, p)
		return
	}
	text := p.Output
	if p.Err != "" {
		text = "[error] " + p.Err
	}
	tok := estimateTokens(text)
	f.closeCommand(p.ID, e, p)
	if p.Name == "run_skill" {
		f.skillTok += tok
		f.stats.Skills++
		skill := f.takeSkillName(p.ID)
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catSkill, Tokens: tok, Text: briefOf(text, maxNodePreview), Tool: p.Name, Name: skill, Err: p.Err != ""})
		// 技能装载记成 inject 事件（对齐上游 sub=skill、form=instructions）：
		// 事件流里看得到技能指令何时进入上下文。装载失败不记。
		if p.Err == "" {
			f.events = append(f.events, ContextEvent{
				Kind: "inject", Sub: "skill", Form: "instructions", Name: skill,
				Seq: e.Seq, Delta: tok, Turn: f.turn, Step: f.step, Ts: e.Ts,
			})
		}
	} else {
		f.toolTok += tok
		f.stats.ToolCalls++
		if p.Name != "" {
			if f.toolTally == nil {
				f.toolTally = map[string]int{}
			}
			f.toolTally[p.Name]++
		}
		f.addNode(SurfaceNode{Seq: e.Seq, Ts: e.Ts, Cat: catTool, Tokens: tok, Text: briefOf(text, maxNodePreview), Tool: p.Name, Err: p.Err != ""})
	}
	// 结果到达：最近一次工具交换的 brief 锚点改到结果节点（来源 chip+全文，
	// 跳转价值高于派发事件——派发事件本身没有浏览器节点）。
	f.lastToolCallSeq = e.Seq
	if p.Truncated {
		f.stats.Prunes++
		f.events = append(f.events, ContextEvent{
			Kind:   "prune",
			Seq:    e.Seq,
			Source: p.Name,
			Turn:   f.turn,
			Step:   f.step,
			Ts:     e.Ts,
		})
	}
	// 参数里没有路径、但结果携带文件路径的工具（screen_capture 等）在结果
	// 阶段补记；已从参数记过的工具跳过（避免重复行）。
	f.recordFile(e.Seq, e.Ts, p.Name, "", p.Output, true, p.ID)
}

// takeSkillName 取回并清除挂起的技能名（结果节点一次性消费）。
func (f *folding) takeSkillName(dispatchID string) string {
	name, ok := f.pendingSkill[dispatchID]
	if ok {
		delete(f.pendingSkill, dispatchID)
	}
	return name
}

// recordFile 把一次工具调用折叠进文件活动时间线：优先从工具参数提取路径
// （read/write/move/dir 白名单工具），参数无路径时允许从结果输出提取
// （resultOK=true，仅白名单工具）。同一工具+动作+路径在同一轮同一步骤内
// 重复调用合并为一条（刷新时间戳），避免刷屏。
func (f *folding) recordFile(seq, ts int64, tool, args, output string, resultOK bool, dispatchID string) {
	action, ok := fileActionByTool[tool]
	if !ok {
		return
	}
	path := extractPathFromArgs(args)
	if path == "" && resultOK {
		path = extractPathFromOutput(tool, output)
	}
	if path == "" {
		// 无路径但行已在册（grep 等「参数带路径、结果无路径」的工具）：结果
		// 阶段按 dispatch id 回填结果侧信息（命中行数）。
		if dispatchID != "" && resultOK {
			if i, ok := f.fileByDispatch[dispatchID]; ok && tool == "grep" {
				f.files[i].Hits = int64(countLines(output)) // 写入端截断时为命中行数下界（诚实近似）
			}
		}
		return
	}
	rec := FileActivity{Seq: seq, Ts: ts, Turn: f.turn, Step: f.step, Tool: tool, Action: action, Path: briefOf(path, maxFilePreview)}
	if action == "write" {
		rec.Added, rec.Removed = fileDeltaFromArgs(tool, args)
	}
	if tool == "grep" && resultOK {
		rec.Hits = int64(countLines(output))
	}
	if i, ok := f.fileIdx[fileActivityKey(rec)]; ok {
		f.files[i] = rec // 同一步骤同路径重复调用：合并刷新
		if dispatchID != "" {
			f.fileByDispatch[dispatchID] = i
		}
		return
	}
	if f.fileIdx == nil {
		f.fileIdx = map[string]int{}
	}
	f.files = append(f.files, rec)
	f.fileIdx[fileActivityKey(rec)] = len(f.files) - 1
	if dispatchID != "" {
		if f.fileByDispatch == nil {
			f.fileByDispatch = map[string]int{}
		}
		f.fileByDispatch[dispatchID] = len(f.files) - 1
	}
	if len(f.files) > maxFiles {
		f.files = append([]FileActivity(nil), f.files[len(f.files)-maxFiles:]...)
		f.fileIdx = map[string]int{}
		f.fileByDispatch = map[string]int{} // 下标已整体重排，旧映射作废
		for i, x := range f.files {
			f.fileIdx[fileActivityKey(x)] = i
		}
	}
}

// fileActivityKey 生成文件活动的去重键（同轮同步骤同工具同路径合并）。
func fileActivityKey(f FileActivity) string {
	return fmt.Sprintf("%s|%s|%s|%d|%d", f.Tool, f.Action, f.Path, f.Turn, f.Step)
}

// fileDeltaFromArgs 从写类工具参数确定性提取行级增量（v4.81，dsh
// ±added/−removed 同款语义；诚实口径——非 JSON/缺键/类型不符一律零值不猜）：
//   - write_file {content} → +行
//   - edit_file {old_string, new_string} → +new 行 / −old 行
//   - multi_edit {edits: [{old_string, new_string}...]} → 逐条求和
//   - edit_lines {new_content, start_line, end_line} → +new 行 / −(end−start+1) 行
func fileDeltaFromArgs(tool, args string) (added, removed int64) {
	if args == "" {
		return 0, 0
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(args), &m); err != nil {
		return 0, 0
	}
	str := func(key string) string {
		s, _ := m[key].(string)
		return s
	}
	switch tool {
	case "write_file":
		return int64(countLines(str("content"))), 0
	case "edit_file":
		return int64(countLines(str("new_string"))), int64(countLines(str("old_string")))
	case "multi_edit":
		edits, _ := m["edits"].([]any)
		for _, it := range edits {
			em, _ := it.(map[string]any)
			if em == nil {
				continue
			}
			o, _ := em["old_string"].(string)
			nw, _ := em["new_string"].(string)
			added += int64(countLines(nw))
			removed += int64(countLines(o))
		}
		return added, removed
	case "edit_lines":
		added = int64(countLines(str("new_content")))
		sf, _ := m["start_line"].(float64)
		ef, _ := m["end_line"].(float64)
		if sf > 0 && ef >= sf {
			removed = int64(ef) - int64(sf) + 1
		}
		return added, removed
	}
	return 0, 0
}

// fileActionByTool 是「工具 → 文件活动动作」白名单。动作语义：read=读取/
// 搜索/识别输入；write=写入/编辑/生成产物；move=移动/重命名；dir=列目录。
var fileActionByTool = map[string]string{
	"read_file":      "read",
	"grep":           "read",
	"vision":         "read",
	"format_convert": "read",
	"write_file":     "write",
	"edit_file":      "write",
	"multi_edit":     "write",
	"edit_lines":     "write",
	"chart_gen":      "write",
	"diagram_gen":    "write",
	"screen_capture": "write",
	"move_file":      "move",
	"replace":        "write",
	"ls":             "dir",
}

// filePathFromOutputTools 是「路径只能从结果输出提取」的工具白名单
// （参数无路径键，输出携带生成/保存的文件路径）。
var filePathFromOutputTools = map[string]bool{"screen_capture": true}

// filePathArgKeys 是工具参数里的路径键候选（按优先级）。桌面办公扩展工具
// （docx/xlsx/preview 等）统一用 rel/path 键，内置工具用 path/source 等。
var filePathArgKeys = []string{"path", "rel", "source", "destination", "image_path", "output"}

// extractPathFromArgs 从工具参数 JSON 里确定性提取路径（按 filePathArgKeys
// 优先级取第一个非空字符串；非 JSON 或取不到返回空）。
func extractPathFromArgs(args string) string {
	if args == "" {
		return ""
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(args), &m); err != nil {
		return ""
	}
	for _, k := range filePathArgKeys {
		if s, ok := m[k].(string); ok && strings.TrimSpace(s) != "" {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

// extractPathFromOutput 从工具结果输出提取路径（仅 filePathFromOutputTools
// 白名单；输出可能是 JSON 或纯文本，纯文本里不猜路径——诚实不造数）。
func extractPathFromOutput(tool, output string) string {
	if !filePathFromOutputTools[tool] || output == "" {
		return ""
	}
	var m map[string]any
	if err := json.Unmarshal([]byte(output), &m); err != nil {
		return ""
	}
	for _, k := range filePathArgKeys {
		if s, ok := m[k].(string); ok && strings.TrimSpace(s) != "" {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

// maxFilePreview 是文件活动路径的展示上限（浏览视图截断，全文在日志里）。
const maxFilePreview = 240

// usagePayloadOf 解析 usage 事件的输出量（timingOutput 用；独立小函数避免
// applyUsage 与计时路径耦合解析）。
func usagePayloadOf(raw json.RawMessage) usagePayload {
	var p usagePayload
	_ = json.Unmarshal(raw, &p)
	return p
}

// applyUsage 用真实用量关闭待完成请求（或为旧日志创建请求记录），并把分类
// 按实际 promptTokens 等比缩放锚定。
func (f *folding) applyUsage(e session.LogEntry) {
	var p usagePayload
	if err := json.Unmarshal(e.Payload, &p); err != nil {
		return
	}
	if p.Turn > 0 {
		f.turn = p.Turn
	}
	f.step++
	rec := f.pending
	if rec == nil {
		rec = &RequestRecord{
			Seq:          e.Seq,
			Ts:           e.Ts,
			Turn:         f.turn,
			Step:         f.step,
			Category:     f.current(),
			BriefUser:    f.lastUser,
			BriefIn:      append([]string(nil), f.lastIn...),
			BriefResp:    f.lastToolCall,
			BriefUserSeq: f.lastUserSeq,
			BriefRespSeq: f.lastToolCallSeq,
		}
		if rec.BriefResp == "" {
			rec.BriefResp = f.lastAssistant
		}
		if rec.BriefRespSeq == 0 {
			rec.BriefRespSeq = f.lastAssistantSeq
		}
		// 旧日志无 request_header 的退化路径：快照点退到 usage 关闭时（该步
		// 输出已入 surface，与 header 路径口径有差——诚实近似，delta 同拍
		// Category，仍自洽）。
		f.attachRequestDelta(rec)
	} else {
		rec.Step = f.step
		// 活跃耗时（1:1 上游趋势 Duration 模式数据源）：请求跨度 = usage 关闭
		// 时刻 − header 发出时刻（秒级粒度 ×1000 诚实近似；旧日志无 header
		// 退化为 usage 即创建，跨度 0 缺省）。
		if rec.Ts > 0 && e.Ts > rec.Ts {
			rec.ActiveMs = (e.Ts - rec.Ts) * 1000
		}
		rec.Ts = e.Ts
		// header 在用户消息/工具调用之前发出：关闭时刷新 brief，让
		// 「输入→回复」反映该请求实际看到的最近内容。锚点同拍刷新。
		rec.BriefUser = f.lastUser
		rec.BriefIn = append([]string(nil), f.lastIn...)
		rec.BriefResp = f.lastToolCall
		rec.BriefUserSeq = f.lastUserSeq
		rec.BriefRespSeq = f.lastToolCallSeq
		if rec.BriefResp == "" {
			rec.BriefResp = f.lastAssistant
		}
		if rec.BriefRespSeq == 0 {
			rec.BriefRespSeq = f.lastAssistantSeq
		}
	}
	rec.PromptTokens = p.PromptTokens
	rec.OutputTokens = p.CompletionTokens
	rec.CacheHitTokens = p.CacheHitTokens
	rec.CacheMissTokens = p.CacheMissTokens
	rec.Category = scaleCategory(rec.Category, p.PromptTokens, rec.Category.Total())
	// 逐请求成本（usage 带价格时按该事件单价计得；洞察页逐日归因数据源）。
	reqCost := (float64(p.CacheHitTokens)*p.CacheHitPrice +
		float64(p.CacheMissTokens)*p.Input +
		float64(p.CompletionTokens)*p.Output) / 1e6
	if p.CacheHitPrice > 0 || p.Input > 0 || p.Output > 0 {
		rec.Cost = reqCost
	}
	f.requests = append(f.requests, *rec)
	f.pending = nil

	// 会话级缓存命中率与费用估算（pricing 字段存在时）。
	if p.SessionCacheHitTokens > 0 || p.SessionCacheMissTokens > 0 {
		f.cacheHit = p.SessionCacheHitTokens
		f.cacheMiss = p.SessionCacheMissTokens
	} else {
		f.cacheHit += p.CacheHitTokens
		f.cacheMiss += p.CacheMissTokens
	}
	if f.cacheHit+f.cacheMiss > 0 {
		f.stats.CacheHitPercent = float64(f.cacheHit) * 100 / float64(f.cacheHit+f.cacheMiss)
	}
	if p.Currency != "" {
		f.currency = p.Currency
	}
	if p.CacheHitPrice > 0 || p.Input > 0 || p.Output > 0 {
		f.cost += reqCost
	}
	// 2.5e 成本 hover：记录最近一次非零单价（供应商口径，每 1M tokens）。
	if p.Input > 0 {
		f.rateIn = p.Input
	}
	if p.Output > 0 {
		f.rateOut = p.Output
	}
	if p.CacheHitPrice > 0 {
		f.rateCacheHit = p.CacheHitPrice
	}
	f.stats.CostEstimate = f.cost
	f.stats.Steps = f.step
	f.stats.Turns = f.turn
}

// applyCompaction 标记被压缩的节点为 gone 并移入归档，记录 compact 事件。
func (f *folding) applyCompaction(e session.LogEntry) {
	f.stats.Compacts++
	var reclaimed int64
	archived := 0
	kept := f.nodes[:0]
	for _, n := range f.nodes {
		if n.Cat == catSystem || n.Cat == catTools || n.Gone != nil {
			kept = append(kept, n)
			continue
		}
		gone := e.Seq
		n.Gone = &gone
		f.archive = append(f.archive, n)
		archived++
		switch n.Cat {
		case catUser:
			f.userTok -= n.Tokens
		case catInject:
			f.injectTok -= n.Tokens
		case catSkill:
			f.skillTok -= n.Tokens
		case catAssistant:
			f.assistantTok -= n.Tokens
			f.assistantReasoningLive -= n.Reasoning
			f.assistantAnswersLive -= n.AnswerTokens
			f.assistantCallsLive -= n.CallTokens
		case catTool:
			f.toolTok -= n.Tokens
		}
		f.catItems[n.Cat]--
		reclaimed += n.Tokens
	}
	f.nodes = kept
	f.events = append(f.events, ContextEvent{
		Kind:  "compact",
		Seq:   e.Seq,
		Delta: -reclaimed,
		Count: archived,
		Turn:  f.turn,
		Step:  f.step,
		Ts:    e.Ts,
	})
	// 对比上一步：压缩改写差分基线（被压节点移入归档），其后首个请求的
	// delta 标 Approx 近似。
	f.compactMark = e.Seq
}

// current 返回当前七分类构成（系统/工具来自最新 header 估算）。
func (f *folding) current() Category {
	return Category{
		System:    f.systemTok,
		Tools:     f.toolsTok,
		User:      f.userTok,
		Inject:    f.injectTok,
		Skill:     f.skillTok,
		Assistant: f.assistantTok,
		Tool:      f.toolTok,
	}
}

// addNode 追加浏览器节点并维护活分类条数计数（快照差分的口径源，与节点
// 列表解耦——视图截断不动计数，见 snapshotSurface）。
func (f *folding) addNode(n SurfaceNode) {
	f.nodes = append(f.nodes, n)
	switch n.Cat {
	case catSystem, catTools:
		// header 节点只在变化时入列，是「快照」不是逐项元素：快照侧按
		// systemTok/toolsTok 整值聚合（恒 1 项），不计条数。
	default:
		if f.catItems == nil {
			f.catItems = map[string]int64{}
		}
		f.catItems[n.Cat]++
	}
}

// trimBrowserWindow 收口浏览器视图上限：节点/归档/事件/文件/命令超出上限
// 时丢最旧（token 合计与差分走增量计数器，不受影响）。NodesDropped/
// NodesFloor 向前端标注节点保真边界。
func (f *folding) trimBrowserWindow() {
	if len(f.nodes) > maxNodes {
		dropped := f.nodes[:len(f.nodes)-maxNodes]
		for _, n := range dropped {
			switch n.Cat {
			case catSystem, catTools:
			default:
				f.catItems[n.Cat]--
			}
		}
		f.nodes = append([]SurfaceNode(nil), f.nodes[len(f.nodes)-maxNodes:]...)
		f.nodesDropped = len(dropped)
	}
	if len(f.archive) > maxArchive {
		f.archive = append([]SurfaceNode(nil), f.archive[len(f.archive)-maxArchive:]...)
	}
	if len(f.events) > maxEvents {
		f.events = append([]ContextEvent(nil), f.events[len(f.events)-maxEvents:]...)
	}
	if len(f.files) > maxFiles {
		f.files = append([]FileActivity(nil), f.files[len(f.files)-maxFiles:]...)
	}
	if len(f.commands) > maxCommands {
		f.commands = append([]CommandRecord(nil), f.commands[len(f.commands)-maxCommands:]...)
	}
	if len(f.nodes) > 0 {
		f.nodesFloor = f.nodes[0].Seq
	}
}

// ─── 对比上一步（per-request surface 快照与差分） ───────────────────

// surfaceSnapshot 是一次请求快照点的活上下文聚合（项数/token 按七分类）。
type surfaceSnapshot struct {
	items       map[string]int64
	tokens      map[string]int64
	compactMark int64
}

// catDeltaOrder 是差分遍历的分类顺序（稳定，不依赖 map 迭代序）。
var catDeltaOrder = [...]string{catSystem, catTools, catUser, catInject, catSkill, catAssistant, catTool}

// snapshotSurface 聚合当前模型可见上下文。全分类走增量计数器（token 见
// userTok 等字段、条数见 catItems）——与浏览器节点列表解耦，视图截断不
// 改变差分口径。system/tools 是「整值快照」分类：最新 header 的整体估算
// 记 1 项（节点只在变化时入列且旧头不回收，逐条聚合会重计历史头）。
func (f *folding) snapshotSurface() *surfaceSnapshot {
	s := &surfaceSnapshot{
		items:       map[string]int64{},
		tokens:      map[string]int64{},
		compactMark: f.compactMark,
	}
	if f.systemTok > 0 {
		s.items[catSystem] = 1
		s.tokens[catSystem] = f.systemTok
	}
	if f.toolsTok > 0 {
		s.items[catTools] = 1
		s.tokens[catTools] = f.toolsTok
	}
	for _, cat := range []string{catUser, catInject, catSkill, catAssistant, catTool} {
		if n := f.catItems[cat]; n > 0 {
			s.items[cat] = n
		}
	}
	for cat, tok := range map[string]int64{
		catUser:      f.userTok,
		catInject:    f.injectTok,
		catSkill:     f.skillTok,
		catAssistant: f.assistantTok,
		catTool:      f.toolTok,
	} {
		if tok > 0 {
			s.tokens[cat] = tok
		}
	}
	return s
}

// attachRequestDelta 计算该请求相对上一次请求的 surface 净变化（Signed：
// +=新增/膨胀，−=移除/瘦身），挂到 rec.Delta，并把当前 surface 记为新基线。
// prev=nil（首个请求）时 First=true，差值即全量构成；两次快照间发生过压缩
// 时 Approx=true（基线被结构性改写，诚实标注近似）。ByCat 只含有变化的
// 分类，按 |tokens| 降序（并列按名称稳定排序，与 Tools 排行同纪律）。
func (f *folding) attachRequestDelta(rec *RequestRecord) {
	cur := f.snapshotSurface()
	prev := f.prevSurface
	d := &RequestDelta{First: prev == nil, Approx: prev != nil && prev.compactMark != cur.compactMark}
	empty := surfaceSnapshot{items: map[string]int64{}, tokens: map[string]int64{}}
	base := prev
	if base == nil {
		base = &empty
	}
	for _, c := range catDeltaOrder {
		di := cur.items[c] - base.items[c]
		dt := cur.tokens[c] - base.tokens[c]
		if di == 0 && dt == 0 {
			continue
		}
		d.Items += di
		d.Tokens += dt
		d.ByCat = append(d.ByCat, CatDelta{Cat: c, Items: di, Tokens: dt})
	}
	sort.SliceStable(d.ByCat, func(i, j int) bool {
		ai, aj := d.ByCat[i].Tokens, d.ByCat[j].Tokens
		if ai < 0 {
			ai = -ai
		}
		if aj < 0 {
			aj = -aj
		}
		if ai != aj {
			return ai > aj
		}
		return d.ByCat[i].Cat < d.ByCat[j].Cat
	})
	f.prevSurface = cur
	rec.Delta = d
}

// splitInjected 把带 "Referenced context:" 前缀的 user 消息拆为 inject 与 user。
// 刀13 根修：引用块是 appendRefBlock 的连续标签序列（<tag …>\n正文\n</tag>，
// 块间空行，多引用一次注入很常见），此前按首个空行切——第二个起的标签整块被
// 误记成 user 正文（token 账错分类）。现取最后一个闭合标签之后为用户正文；
// 旧格式（无标签）回退首个空行切分（行为不变）。
func splitInjected(s string) (inject, user string) {
	if !strings.HasPrefix(s, refContextPrefix) {
		return "", s
	}
	rest := s[len(refContextPrefix):]
	if i := strings.LastIndex(rest, "</"); i >= 0 {
		if end := strings.Index(rest[i:], ">"); end >= 0 {
			cut := i + end + 1
			return refContextPrefix + rest[:cut], rest[cut:]
		}
	}
	if i := strings.Index(rest, "\n\n"); i >= 0 {
		return refContextPrefix + rest[:i], rest[i+2:]
	}
	return s, ""
}

// ─── payload 解析结构（与 session 日志 JSON 对齐，独立副本避免耦合） ───

type userPayload struct {
	Content string `json:"content"`
	Name    string `json:"name,omitempty"`
}

type assistantPayload struct {
	ID        string `json:"id,omitempty"`
	Text      string `json:"text,omitempty"`
	Reasoning string `json:"reasoning,omitempty"`
	ToolCalls []struct {
		ID   string `json:"id,omitempty"`
		Name string `json:"name"`
		Args string `json:"args"`
	} `json:"tool_calls,omitempty"`
}

type toolDispatchPayload struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Args    string `json:"args"`
	Partial bool   `json:"partial,omitempty"`
	// ParentID 非空=子代理的工具调用（父 task 调用 ID）：不进主代理上下文。
	ParentID string `json:"parentId,omitempty"`
}

type toolResultPayload struct {
	ID        string `json:"id"`
	ParentID  string `json:"parentId,omitempty"` // 子代理结果（写入端目前不落该键，配对靠派发 id；留位兼容）
	Name      string `json:"name,omitempty"`
	Output    string `json:"output,omitempty"`
	Err       string `json:"err,omitempty"`
	Truncated bool   `json:"truncated,omitempty"`
}

type usagePayload struct {
	PromptTokens           int64   `json:"promptTokens,omitempty"`
	CompletionTokens       int64   `json:"completionTokens,omitempty"`
	CacheHitTokens         int64   `json:"cacheHitTokens,omitempty"`
	CacheMissTokens        int64   `json:"cacheMissTokens,omitempty"`
	SessionCacheHitTokens  int64   `json:"sessionCacheHitTokens,omitempty"`
	SessionCacheMissTokens int64   `json:"sessionCacheMissTokens,omitempty"`
	Input                  float64 `json:"input,omitempty"`
	Output                 float64 `json:"output,omitempty"`
	CacheHitPrice          float64 `json:"cacheHitPrice,omitempty"`
	Currency               string  `json:"currency,omitempty"`
	Source                 string  `json:"source,omitempty"`
	Turn                   int     `json:"turn,omitempty"`
	// 成员标识与归因盖戳（2026-12-11 起子代理用量行带；旧日志无这些键）。
	ParentID string `json:"parentId,omitempty"`
	Ref      string `json:"ref,omitempty"`
	Provider string `json:"provider,omitempty"`
	Model    string `json:"model,omitempty"`
	Window   int    `json:"window,omitempty"`
}

type requestHeaderPayload struct {
	System string `json:"system,omitempty"`
	Tools  []struct {
		Name   string `json:"name"`
		Schema string `json:"schema,omitempty"`
		Source string `json:"source,omitempty"`
	} `json:"tools,omitempty"`
	Window int `json:"window,omitempty"`
	// Provider 是供应商实例名（v4.542 刀1 追加列，旧日志零值=无戳不折叠
	// 切换事件）。
	Provider string `json:"provider,omitempty"`
	// Model 是模型 id（日志 payload.model；提供方条目没配 model 时为空）。
	Model string `json:"model,omitempty"`
	// v4.212（5.2）前缀稳定判定（追加列，旧日志零值=未计算不折叠）。
	CompileHash     string `json:"compileHash,omitempty"`
	PrevCompileHash string `json:"prevCompileHash,omitempty"`
	PrefixStable    *bool  `json:"prefixStable,omitempty"`
	PrefixBytes     int64  `json:"prefixBytes,omitempty"`
	AppendCount     int    `json:"appendCount,omitempty"`
	RewriteCount    int    `json:"rewriteCount,omitempty"`
}
