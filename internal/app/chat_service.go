package app

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"

	"github.com/gaea/gaea/internal/ai"
	"github.com/gaea/gaea/internal/chat"
	"github.com/gaea/gaea/internal/gaea/genui"
	"github.com/gaea/gaea/internal/gaea/tool/builtin"
	"github.com/gaea/gaea/internal/modelengine"
)

// chatPlainSystemPrompt 普通对话（聊天板块 plain 模式）的系统提示词。
// 众神殿刀1 三层契约第三层：删「不要说自己无法联网搜索」的反向施压——搜索
// 状态由注入头如实携带（ok/empty/失败三分叉，chat_search_adapter.go），提示词
// 只要求未获取到实时信息时如实说明。仅 plain 有这段联网说明，人格路径没有、勿加。
// 2026-11-19 众神殿 pan_1795007052552 原则迁移（用户令「按论证完善」）：按
// 办公 A 五段式重构为 身份/范围/事实与时效/边界——①身份补「不编造未核验的
// 事实」（同款红线）；②范围段划界（正式交付物归办公板块，聊天不假装能做）；
// ③事实段收拢三分（检索结果/已有知识/推断不混说）；④边界段=不猜工具名
// （聊天仅 web_search 单工具且随开关装配，显式声明即单源，与办公「schema
// 单源」不同源的刻意取舍）+搜索词不携带隐私。回归钉四句保留：Gaea 桌面
// AI 助手/不要把自己说成 xAI/如实告知用户未获取到实时信息/（禁）不要说
// 自己无法联网搜索。ChatRule 仍由装配层追加（交付规则单源）。
var chatPlainSystemPrompt = "你是 Gaea 桌面 AI 助手，也是用户的日常 AI 伙伴——用中文自然、轻松地对话。\n" +
	"你是 AI：不冒充人类，不编造未核验的事实、来源或完成状态。用户问你是谁时，明确回答你是 Gaea 的 AI 助手；不要把自己说成 xAI、Grok、OpenAI 或任何底层模型厂商的官方助手。\n\n" +
	"【范围】日常对话、问答、闲聊与信息检索。正式交付物（文档、表格、演示文稿）属于办公板块——聊天里只做讨论与建议，不假装能产出文件；需要产出时建议用户到办公板块发起。\n\n" +
	"【事实与时效】时效性问题（天气/新闻/价格/影视/版本）在联网开启时先用 web_search 检索，基于检索结果作答并注明信息来源；搜索失败或无结果时如实告知用户未获取到实时信息，再基于已有知识回答并注明不确定，不要假装已搜索到。联网关闭时直接基于已有知识回答并注明可能过时。严格区分检索结果、已有知识与推断，不把猜测说成事实。\n\n" +
	"【边界】你只有 web_search 一个工具，且随联网开关启用——不猜未显示的工具名，任何时候都不在回复正文里输出工具调用格式的文本。搜索词不携带用户隐私或敏感内容。\n\n" + genui.ChatRule

// ChatSend 统一聊天入口（聊天/轻语板块合并，后端）。
// mode 为空或 "plain" → 普通对话；否则按人格 ID 走轻语 Orchestrator（记忆/情绪）。
// searchEnabled 打开时自动检测搜索意图并注入实时搜索结果（普通对话同样生效）。
// thinking 打开时对本地 Qwen3 系模型开启思考模式，回复附带思考链。
func (a *App) ChatSend(topicID, message, mode string, searchEnabled, thinking, forceSearch bool) (map[string]interface{}, error) {
	if topicID == "" {
		return nil, fmt.Errorf("话题 ID 不能为空")
	}
	if mode == "" || mode == "plain" {
		return a.chatSendPlain(topicID, message, searchEnabled, thinking, forceSearch)
	}
	return a.chatSendPersona(topicID, message, mode, searchEnabled, thinking, forceSearch)
}

// preparePlainChatMessage 联网搜索增强：命中搜索意图/强制搜索时，经统一检索
// 核 adapter（chat_search_adapter.go）注入——注入头按状态选文案（三层契约
// 第二层）：OK=实时结果；EMPTY=已搜索无相关结果；ALL_FAILED=联网暂不可用。
func (a *App) chatSendPlain(topicID, message string, searchEnabled, thinking, forceSearch bool) (map[string]interface{}, error) {
	if a.clientRef() == nil {
		return nil, fmt.Errorf("AI 客户端未初始化")
	}
	userMessage := message
	eng, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		return nil, err
	}
	opts := ai.ChatSimpleOptions{
		EngineID: eng, Feature: "chat", EnableThinking: thinking, DisableThinking: !thinking,
		DisableFailover: source == "feature",
	}
	var reply, reasoning string
	var searchRuns []chatSearchTrace
	var searchRounds, searches int
	memoryRequests := []chatMemoryRequest{} // 空也要是 []：线格式不发 null
	// 长期记忆（2026-11-29 记忆体系重建）：固化前缀拼在系统提示词后、本轮召回
	// 接在给模型的那份用户消息后（落库的仍是原句）。没装配到记忆时两份都与从前
	// 逐字节一致。
	mem := a.plainChatMemory()
	msgs := dressPlainChatMessages([]ai.ChatMessage{{Role: "system", Content: chatPlainSystemPrompt}, {Role: "user", Content: userMessage}}, mem)
	// B7 工具循环（按钮语义=允许联网总开关）：开着即带 web_search 真工具，
	// 要不要搜/搜什么由模型判断（关键词门控退役）；关闭且没装配记忆=不传工具零变化。
	if searchEnabled || forceSearch || mem != nil {
		res, loopErr := a.runChatToolLoop(a.ctx, eng, model, msgs,
			opts, forceSearch, searchEnabled || forceSearch, mem, nil, nil, nil)
		if loopErr != nil {
			return nil, loopErr
		}
		reply, reasoning = res.Reply, res.Reasoning
		searchRuns, searchRounds, searches = res.SearchRuns, res.SearchRounds, res.Searches
		memoryRequests = res.MemoryRequests
	} else {
		reply, reasoning, err = a.clientRef().ChatSimpleStreamDetailed(a.ctx, model,
			msgs[0].Content, msgs[len(msgs)-1].Content, opts)
		if err != nil {
			return nil, err
		}
		reply = stripToolCallMarkup(reply)
	}
	persistedExtra := map[string]interface{}{}
	if reasoning != "" {
		persistedExtra["reasoning"] = reasoning
	}
	if len(memoryRequests) > 0 {
		persistedExtra["memory_requests"] = memoryRequests
	}
	searchSummary := summarizeChatSearchRuns(searchRuns, searchRounds)
	if searchEnabled || forceSearch {
		persistedExtra["search"] = searchSummary
	}
	extra := ""
	if len(persistedExtra) > 0 {
		if b, err := json.Marshal(persistedExtra); err == nil {
			extra = string(b)
		}
	}
	// T6-3.2：落库失败必须透传给调用方（前端可见），不再静默吞错。
	if err := a.appendChatExchange(topicID, userMessage, reply, extra); err != nil {
		return nil, err
	}
	// answered_by 回显：engine/model/source 来自 routeModel（离线过滤 + 全局/
	// 兜底已生效），source 即「为何」。ChatSimpleStreamDetailed 不返回本次 usage
	// （用量内部已上报统计）→ usage 在此点不可达，cost_cny 诚实记 0，不虚报。
	answeredBy := map[string]interface{}{"engine": eng, "model": model, "source": source, "cost_cny": 0.0}
	return map[string]interface{}{
		"reply": reply, "reasoning": reasoning, "mode": "plain", "topicID": topicID, "answered_by": answeredBy,
		"search_state": searchSummary["state"], "searches": searches, "search_rounds": searchRounds,
		"search_summary": searchSummary,
	}, nil
}

// newChatStreamRunID 生成流式 runID（测试可替换为固定值以订阅固定事件名）。
// 毫秒时间戳尾部拼进程内序号：同毫秒两路并发（双面板连发/程序化重试）不再
// 碰撞——碰撞即两 goroutine 向同一 "chat-stream:<runID>" 通道交错发帧。
var chatStreamRunSeq atomic.Int64

var newChatStreamRunID = func() string {
	return fmt.Sprintf("cs_%d_%d", time.Now().UnixMilli(), chatStreamRunSeq.Add(1))
}

// streamTokensPerSecond 生成速度（tok/s）＝ completion tokens ÷ 实测流式耗时，
// 四舍五入到 0.1；tokens 或耗时非正值返回 0（调用方按 0 = 不下发不落库，
// 不虚报）。聊天与原罪两条流式链路共用同一口径。
func streamTokensPerSecond(tokens int64, elapsed time.Duration) float64 {
	if tokens <= 0 || elapsed <= 0 {
		return 0
	}
	return math.Round(float64(tokens)/elapsed.Seconds()*10) / 10
}

// streamOutputMetrics 汇总一次流式生成的可见性能指标。
// 首字延迟从请求发出计到首个正文/推理分片；prefill_tps 使用 prompt tokens
// 除以首字耗时，completion_tps 使用 completion tokens 除以首字后的生成时段。
// 这是通用 OpenAI 兼容流能稳定获得的口径，不把网络排队时间伪装成 GPU 预填时间。
func streamOutputMetrics(requestStart, firstTokenAt, finishedAt time.Time, usage *ai.ChatUsage) map[string]interface{} {
	metrics := map[string]interface{}{}
	if !requestStart.IsZero() && !finishedAt.IsZero() && finishedAt.After(requestStart) {
		metrics["duration_ms"] = finishedAt.Sub(requestStart).Milliseconds()
	}
	if !requestStart.IsZero() && !firstTokenAt.IsZero() && firstTokenAt.After(requestStart) {
		firstMS := firstTokenAt.Sub(requestStart).Milliseconds()
		metrics["first_token_ms"] = firstMS
		metrics["prefill_ms"] = firstMS
		if usage != nil && usage.PromptTokens > 0 {
			metrics["prefill_tps"] = math.Round(float64(usage.PromptTokens)/firstTokenAt.Sub(requestStart).Seconds()*10) / 10
		}
	}
	if !firstTokenAt.IsZero() && !finishedAt.IsZero() && finishedAt.After(firstTokenAt) {
		decodeMS := finishedAt.Sub(firstTokenAt).Milliseconds()
		metrics["decode_ms"] = decodeMS
		if usage != nil && usage.CompletionTokens > 0 {
			metrics["completion_tps"] = streamTokensPerSecond(usage.CompletionTokens, finishedAt.Sub(firstTokenAt))
		}
	}
	if usage != nil {
		metrics["prompt_tokens"] = usage.PromptTokens
		metrics["completion_tokens"] = usage.CompletionTokens
		total := usage.TotalTokens
		if total <= 0 {
			total = usage.PromptTokens + usage.CompletionTokens
		}
		metrics["total_tokens"] = total
		metrics["cache_hit_tokens"] = usage.CacheHitTokens()
		metrics["cache_miss_tokens"] = usage.CacheMissTokens()
		if tps, ok := metrics["completion_tps"].(float64); ok && tps > 0 {
			metrics["tokens_per_second"] = tps
		}
	}
	return metrics
}

const maxChatSearchReferences = 8

// summarizeChatSearchRuns folds per-search diagnostics into the minimal
// user-facing state. A successful retry after a degraded/failed attempt is
// still degraded: the UI must not hide that part of the turn was unreliable.
func summarizeChatSearchRuns(runs []chatSearchTrace, rounds int) map[string]interface{} {
	summary := map[string]interface{}{
		"state":           "not_requested",
		"queries":         []string{},
		"degraded_reason": "",
		"sources":         0,
		"searches":        0,
		"rounds":          rounds,
		"elapsed_ms":      int64(0),
		"references":      []chatSearchReference{},
	}
	if len(runs) == 0 {
		return summary
	}
	queries := make([]string, 0, len(runs))
	seenQueries := make(map[string]bool)
	hasOK := false
	hasDegraded := false
	hasEmpty := false
	hasFailed := false
	maxSources := 0
	degradedReason := ""
	var elapsedMS int64
	references := make([]chatSearchReference, 0, maxChatSearchReferences)
	seenReferences := make(map[string]bool)
	for _, run := range runs {
		if run.Query != "" && !seenQueries[run.Query] {
			seenQueries[run.Query] = true
			queries = append(queries, run.Query)
		}
		if run.Sources > maxSources {
			maxSources = run.Sources
		}
		elapsedMS += run.ElapsedMS
		for _, ref := range run.References {
			if len(references) >= maxChatSearchReferences {
				break
			}
			key := strings.ToLower(strings.TrimRight(strings.TrimSpace(ref.URL), "/"))
			if key == "" || seenReferences[key] {
				continue
			}
			seenReferences[key] = true
			references = append(references, ref)
		}
		if run.DegradedReason != "" && degradedReason == "" {
			degradedReason = run.DegradedReason
		}
		switch run.State {
		case builtin.SearchStateOK:
			hasOK = true
		case builtin.SearchStateDegraded:
			hasDegraded = true
		case builtin.SearchStateEmpty:
			hasEmpty = true
		default:
			hasFailed = true
		}
	}
	state := "degraded"
	switch {
	case hasDegraded || hasEmpty || hasFailed:
		if !hasOK && !hasDegraded && hasEmpty && !hasFailed {
			state = "empty"
		} else if !hasOK && !hasDegraded && !hasEmpty && hasFailed {
			state = "all_failed"
		}
	case hasOK:
		state = "ok"
	}
	summary["state"] = state
	summary["queries"] = queries
	summary["degraded_reason"] = degradedReason
	summary["searches"] = len(runs)
	summary["elapsed_ms"] = elapsedMS
	summary["references"] = references
	if len(references) > maxSources {
		maxSources = len(references)
	}
	summary["sources"] = maxSources
	return summary
}

// ChatStreamPlain 普通对话真实流式入口：先完成聊天绑定引擎预检，再返回 runID，
// 前端订阅 "chat-stream:<runID>" 事件流（delta / reasoning / done / error），完成后落库。
// 联网搜索注入只进入模型上下文，落库仍保留用户原文。
//
// T6-3.1 时序保障：delta 帧在 goroutine 内就绪即发，首帧可能早于前端订阅建立；
// 「订阅先行 + 首帧可重放」由本刀前端（ChatPage 订阅竞态修复）负责，后端不做
// emit 前等待。后端只保证终态纪律：任一失败路径（启动失败/流错误/落库失败/panic）
// 必 emit error，正常完成必 emit done；无帧超时由前端兜底（等待超时按失败展示）。
func (a *App) ChatStreamPlain(topicID, message string, searchEnabled, thinking, forceSearch bool) (string, error) {
	if topicID == "" {
		return "", fmt.Errorf("话题 ID 不能为空")
	}
	if a.clientRef() == nil {
		return "", fmt.Errorf("AI 客户端未初始化")
	}
	eng, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		return "", err
	}
	runID := newChatStreamRunID()
	// P1-5 对话条：请求级 ctx 登记进取消表（ChatStreamCancel 可中断——长回合
	// 不再只能等 30s 静默超时）；协程退出独占清表（chapterGen 同款纪律）。
	parent := a.ctx
	if parent == nil {
		parent = context.Background() // 裸构造（测试桩）防御；生产 a.ctx 恒就绪
	}
	streamCtx, cancel := context.WithCancel(parent)
	a.chatStreamRegister(runID, cancel)
	go a.runChatStreamPlain(streamCtx, runID, topicID, message, eng, model, source, searchEnabled, thinking, forceSearch, 0, false)
	return runID, nil
}

// ChatStreamPersona 角色对话真实流式入口。人格链路仍由 Whisper 编排器完成
// 情绪、记忆与状态收尾，但模型正文不再等整段完成后才回前端：首个 delta 直接
// 通过 chat-stream:<runID> 下发，前端无需再模拟打字。
func (a *App) ChatStreamPersona(topicID, message, mode string, searchEnabled, thinking, forceSearch bool) (string, error) {
	if topicID == "" {
		return "", fmt.Errorf("话题 ID 不能为空")
	}
	if strings.TrimSpace(mode) == "" || mode == "plain" {
		return "", fmt.Errorf("角色对话模式无效")
	}
	if a.clientRef() == nil {
		return "", fmt.Errorf("AI 客户端未初始化")
	}
	// 角色流同样先完成绑定引擎预检，再返回 runID。否则冷启动期间前端只握着
	// 一个尚无事件的 runID，会先触发 30s 流超时。
	if _, _, _, err := a.resolveChatModelRoute(); err != nil {
		return "", err
	}
	runID := newChatStreamRunID()
	parent := a.ctx
	if parent == nil {
		parent = context.Background()
	}
	streamCtx, cancel := context.WithCancel(parent)
	a.chatStreamRegister(runID, cancel)
	go a.runChatStreamPersona(streamCtx, runID, topicID, message, mode, searchEnabled, thinking, forceSearch)
	return runID, nil
}

// chatStreamRegister 登记进行中的对话流取消函数。
func (a *App) chatStreamRegister(runID string, cancel context.CancelFunc) {
	a.chatStreamMu.Lock()
	defer a.chatStreamMu.Unlock()
	if a.chatStreamCancels == nil {
		a.chatStreamCancels = make(map[string]context.CancelFunc)
	}
	a.chatStreamCancels[runID] = cancel
}

// chatStreamUnregister 协程退出时独占清表（幂等）。
func (a *App) chatStreamUnregister(runID string) {
	a.chatStreamMu.Lock()
	delete(a.chatStreamCancels, runID)
	a.chatStreamMu.Unlock()
}

// ChatStreamCancel 取消指定对话流（P1-5）：已生成部分照常落库并以 cancelled
// 终态收尾（对齐章节生成取消语义——保留部分回复）；runID 未知（已结束/不存在）
// 返回 false 不算错。
func (a *App) ChatStreamCancel(runID string) bool {
	a.chatStreamMu.Lock()
	cancel, running := a.chatStreamCancels[runID]
	a.chatStreamMu.Unlock()
	if !running || cancel == nil {
		return false
	}
	cancel()
	return true
}

// plain 聊天历史窗口（2026-11-11「下一轮不知道上一轮」根修）：plain 此前每轮
// 只发 [system, 当前 user] 单轮，话题内多轮上下文为零。窗口=最近
// plainChatHistoryMaxMessages 条、总字符 plainChatHistoryMaxChars（超限从最旧
// 侧整条丢弃；单条超预算即停——本轮带巨物时优先保正文预算）。
const (
	plainChatHistoryMaxMessages = 24
	plainChatHistoryMaxChars    = 8000
)

// plainChatHistoryMessages 装载话题内多轮上下文（不含当前这条 userMessage——
// 由调用方显式追加）。重试去重：库尾出现「同文 user(+assistant)」对=该轮在
// 重发（后端 AppendExchange 每次生成都追加，重试会堆叠同文对），成对裁掉且
// 可连续裁；取消轮只落单 user 行的形态同样裁。装载失败降级单轮（不阻塞聊天）。
func (a *App) plainChatHistoryMessages(topicID, userMessage string) []ai.ChatMessage {
	if a == nil || a.core == nil || a.core.chatStore == nil || strings.TrimSpace(topicID) == "" {
		return nil
	}
	msgs, _, err := a.core.chatStore.ListMessagesPage(topicID, plainChatHistoryMaxMessages+2, 0)
	if err != nil {
		slog.Warn("chat plain 历史装载失败（降级单轮）", "topicID", topicID, "error", err)
		return nil
	}
	// A 批分支感知：树形话题（全部消息带 bt）历史只进可见路径——隐藏分支
	// 不得混入上下文；线形话题（任一缺 bt）直通，旧行为零。
	if !chat.BTNeeded(msgs) {
		msgs = chat.VisiblePath(msgs)
	}
	for {
		n := len(msgs)
		if n == 0 {
			break
		}
		if msgs[n-1].Role == "assistant" && n >= 2 &&
			msgs[n-2].Role == "user" && msgs[n-2].Content == userMessage {
			msgs = msgs[:n-2] // 重试对：同文 user + 旧回答
			continue
		}
		if msgs[n-1].Role == "user" && msgs[n-1].Content == userMessage {
			msgs = msgs[:n-1] // 取消轮：只落了 user 单行
			continue
		}
		break
	}
	out := make([]ai.ChatMessage, 0, len(msgs))
	budget := plainChatHistoryMaxChars
	for i := len(msgs) - 1; i >= 0; i-- {
		m := msgs[i]
		if (m.Role != "user" && m.Role != "assistant") || strings.TrimSpace(m.Content) == "" {
			continue
		}
		n := len([]rune(m.Content))
		if n > budget {
			break
		}
		budget -= n
		out = append([]ai.ChatMessage{{Role: m.Role, Content: m.Content}}, out...)
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

// plainChatPathMessages A 批分支感知历史装载：可见路径上截到 anchor（includeAnchor
// 决定是否含锚点），再按预算从新到旧装配。线形话题路径=seq 序——锚点截断
// 使编辑提问/重生成只带「该分支位置之前」的上下文。
func (a *App) plainChatPathMessages(topicID string, anchorID int64, includeAnchor bool, currentUser string) []ai.ChatMessage {
	if a == nil || a.core == nil || a.core.chatStore == nil || strings.TrimSpace(topicID) == "" {
		return nil
	}
	msgs, err := a.core.chatStore.ListMessages(topicID)
	if err != nil {
		slog.Warn("chat plain 分支历史装载失败（降级单轮）", "topicID", topicID, "error", err)
		return nil
	}
	path := chat.VisiblePath(msgs)
	cut := len(path)
	for i := range path {
		if path[i].ID == anchorID {
			cut = i
			if includeAnchor {
				cut = i + 1
			}
			break
		}
	}
	path = path[:cut]
	out := make([]ai.ChatMessage, 0, len(path))
	budget := plainChatHistoryMaxChars
	for i := len(path) - 1; i >= 0; i-- {
		m := path[i]
		if (m.Role != "user" && m.Role != "assistant") || strings.TrimSpace(m.Content) == "" {
			continue
		}
		n := len([]rune(m.Content))
		if n > budget {
			break
		}
		budget -= n
		out = append([]ai.ChatMessage{{Role: m.Role, Content: m.Content}}, out...)
	}
	_ = currentUser // 当前 user 由 plainChatRequestMessages 同款尾部追加（调用方拼装）
	return out
}

// chatMessagesWithinBudget 路径 → 请求消息（角色过滤 + 从新到旧吃字符预算，
// plainChatHistoryMessages 同款口径；A 批续写装配共用）。
func chatMessagesWithinBudget(path []chat.Message) []ai.ChatMessage {
	out := make([]ai.ChatMessage, 0, len(path))
	budget := plainChatHistoryMaxChars
	for i := len(path) - 1; i >= 0; i-- {
		m := path[i]
		if (m.Role != "user" && m.Role != "assistant") || strings.TrimSpace(m.Content) == "" {
			continue
		}
		n := len([]rune(m.Content))
		if n > budget {
			break
		}
		budget -= n
		out = append([]ai.ChatMessage{{Role: m.Role, Content: m.Content}}, out...)
	}
	return out
}

// extraFlagTrue extra JSON 顶层布尔键读取（A 批续写准入：extra.stopped）。
func extraFlagTrue(extra string, key string) bool {
	var m map[string]json.RawMessage
	if err := json.Unmarshal([]byte(extra), &m); err != nil {
		return false
	}
	raw, ok := m[key]
	if !ok {
		return false
	}
	var v bool
	if err := json.Unmarshal(raw, &v); err != nil {
		return false
	}
	return v
}

// ChatContinue A 批续写（chat-demo continueReply 语义子集）：对「已停止」的
// 回答行以 assistant prefill 续写，新文本拼接进原行（不新开分支/消息）。
// 准入（服务端兜底）：行存在、本话题、role=assistant、extra.stopped=true。
// 引擎兼容性：OpenAI 兼容接口普遍接受末条 assistant 为续写前缀（llama-server
// 实证支持）；个别引擎可能整段重答——用户实弹验收项，调研台账记档。
func (a *App) ChatContinue(topicID string, assistantMsgID int64) (string, error) {
	if topicID == "" {
		return "", fmt.Errorf("话题 ID 不能为空")
	}
	if a.clientRef() == nil {
		return "", fmt.Errorf("AI 客户端未初始化")
	}
	if a.chatStore == nil {
		return "", fmt.Errorf("chat store 未初始化")
	}
	if assistantMsgID <= 0 {
		return "", fmt.Errorf("消息 ID 无效")
	}
	m, err := a.chatStore.GetMessage(assistantMsgID)
	if err != nil {
		return "", err
	}
	if m.TopicID != topicID {
		return "", fmt.Errorf("消息不在话题内")
	}
	if m.Role != "assistant" {
		return "", fmt.Errorf("续写锚须为回答行")
	}
	if !extraFlagTrue(m.Extra, "stopped") {
		return "", fmt.Errorf("该回答不是已停止状态，无法续写")
	}
	if strings.TrimSpace(m.Content) == "" {
		return "", fmt.Errorf("该回答无正文，无法续写")
	}
	eng, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		return "", err
	}
	runID := newChatStreamRunID()
	parent := a.ctx
	if parent == nil {
		parent = context.Background()
	}
	streamCtx, cancel := context.WithCancel(parent)
	a.chatStreamRegister(runID, cancel)
	go a.runChatContinue(streamCtx, runID, topicID, assistantMsgID, m.Content, eng, model, source)
	return runID, nil
}

// runChatContinue 续写流：可见路径取问题与历史，末条 assistant 为 prefill；
// 新文本拼接进原行落库（取消也保留已收部分，P1-5 同款语义）。
func (a *App) runChatContinue(ctx context.Context, runID, topicID string, assistantMsgID int64, original, eng, model, source string) {
	defer a.chatStreamUnregister(runID)
	defer func() {
		if r := recover(); r != nil {
			slog.Error("chat continue panic", "panic", r)
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": "续写异常"})
		}
	}()
	slog.Info("chat continue", "engine", eng, "topicID", topicID, "assistantMsgID", assistantMsgID)

	// 可见路径定位：assistant 行与其前的提问行（历史=路径上该轮之前的部分）
	msgs, err := a.chatStore.ListMessages(topicID)
	if err != nil {
		a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": "续写历史装载失败: " + err.Error()})
		return
	}
	path := chat.VisiblePath(msgs)
	idx := -1
	for i := range path {
		if path[i].ID == assistantMsgID {
			idx = i
			break
		}
	}
	if idx <= 0 || path[idx-1].Role != "user" {
		a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": "续写锚不在可见路径上"})
		return
	}
	question := path[idx-1]
	reqMsgs := make([]ai.ChatMessage, 0, 4)
	reqMsgs = append(reqMsgs, ai.ChatMessage{Role: "system", Content: chatPlainSystemPrompt})
	reqMsgs = append(reqMsgs, chatMessagesWithinBudget(path[:idx-1])...)
	reqMsgs = append(reqMsgs,
		ai.ChatMessage{Role: "user", Content: question.Content},
		ai.ChatMessage{Role: "assistant", Content: original},
	)

	var reply strings.Builder
	mf := &markupDeltaFilter{} // 与 plain 同款：工具标记不落用户面
	chunks, cancel, err := a.clientRef().ChatStreamMessages(ctx, model, reqMsgs,
		ai.ChatSimpleOptions{
			EngineID: eng, Feature: "chat", DisableThinking: true,
			DisableFailover: source == "feature",
		}, nil)
	if err != nil {
		a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": err.Error(), "code": classifyChatStreamError(err.Error())})
		return
	}
	defer cancel()
	for chunk := range chunks {
		if chunk.Error != "" {
			if ctx.Err() != nil {
				break // 取消打断：已收部分走下方保留落库
			}
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": chunk.Error, "code": classifyChatStreamError(chunk.Error)})
			return
		}
		if chunk.Done {
			break
		}
		if chunk.Content != "" {
			if safe := mf.feed(chunk.Content); safe != "" {
				reply.WriteString(safe)
				a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": safe})
			}
		}
	}
	if rest := mf.flush(); rest != "" {
		reply.WriteString(rest)
		a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": rest})
	}
	cancelled := ctx.Err() != nil
	continuation := strings.TrimRight(reply.String(), "")
	if strings.TrimSpace(continuation) == "" {
		if cancelled {
			a.emit("chat-stream:"+runID, map[string]interface{}{
				"type": "cancelled", "reply": "", "continued": assistantMsgID, "topicID": topicID,
			})
			return
		}
		a.emit("chat-stream:"+runID, map[string]interface{}{
			"type": "error", "error": "续写未生成内容（引擎可能不支持续写前缀）", "code": "empty_reply",
		})
		return
	}
	merged := original + "\n\n" + continuation
	if err := a.chatStore.UpdateMessageContent(assistantMsgID, merged); err != nil {
		slog.Error("chat continue 落库失败", "runID", runID, "assistantMsgID", assistantMsgID, "error", err)
		a.emit("chat-stream:"+runID, map[string]interface{}{
			"type": "error", "error": "续写完成但保存失败: " + err.Error(), "code": "persistence",
		})
		return
	}
	finalType := "done"
	if cancelled {
		finalType = "cancelled"
	}
	a.emit("chat-stream:"+runID, map[string]interface{}{
		"type": finalType, "reply": continuation, "continued": assistantMsgID,
		"topicID": topicID,
	})
}

// plainChatRequestMessages plain 聊天完整请求消息：system + 话题历史 + 当前 user。
func (a *App) plainChatRequestMessages(topicID, userMessage string) []ai.ChatMessage {
	msgs := make([]ai.ChatMessage, 0, plainChatHistoryMaxMessages+2)
	msgs = append(msgs, ai.ChatMessage{Role: "system", Content: chatPlainSystemPrompt})
	msgs = append(msgs, a.plainChatHistoryMessages(topicID, userMessage)...)
	msgs = append(msgs, ai.ChatMessage{Role: "user", Content: userMessage})
	return msgs
}

// containsAny 报告 s 是否含 subs 里任一子串。
func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

// classifyChatStreamError —— B1 错误分类（chat-demo describe.ts 语义对齐，
// docs/gaea-deepseek-chatdemo-distill-2026-11.md §1.3）：给 error 帧补结构化
// code，前端按码出友好文案与动作按钮（如引擎不可达→跳模型中心）。
// 引擎错误是无结构字符串，只能在 Go 侧按模式归类——chat-demo errors.ts 对
// file_id 类 400 同款取舍（服务端无结构码时按文案模式归）。
// 未命中返回 ""：前端回落原文展示，零行为变化。
func classifyChatStreamError(msg string) string {
	lower := strings.ToLower(msg)
	switch {
	case strings.Contains(msg, "消息保存失败"):
		return "persistence"
	case strings.Contains(msg, "本轮未生成可交付正文"):
		return "empty_reply"
	case containsAny(lower,
		"connection refused", "connection reset", "dial tcp", "tls handshake",
		"no such host", "连接失败", "无法连接", "引擎不可用"):
		return "engine_unreachable"
	case containsAny(lower, "http 401", "http 403", "鉴权", "api key", "invalid api key"):
		return "auth"
	case containsAny(lower, "http 429", "http 502", "http 503", "http 504", "繁忙", "busy", "overloaded"):
		return "engine_busy"
	case containsAny(lower, "timeout", "deadline exceeded", "超时"):
		return "timeout"
	case containsAny(lower, "context length", "context window", "上下文超", "上下文长度"):
		return "context_overflow"
	}
	return ""
}

// containsAny 复用 main_brain.go 同名助手。

func (a *App) runChatStreamPlain(ctx context.Context, runID, topicID, userMessage, eng, model, source string, searchEnabled, thinking, forceSearch bool, parentMsgID int64, regenerate bool) {
	defer a.chatStreamUnregister(runID)
	defer func() {
		if r := recover(); r != nil {
			slog.Error("chat stream plain panic", "panic", r)
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": "流式生成异常"})
		}
	}()

	// B7 工具循环（按钮语义=允许联网总开关）：开着即带 web_search 真工具，
	// 要不要搜/搜什么由模型判断（关键词门控退役）；关闭=不传工具零变化。
	toolMode := searchEnabled || forceSearch
	// 长期记忆（2026-11-29 记忆体系重建）：装配了就带记忆工具进循环，前缀与
	// 召回由 dressPlainChatMessages 穿在消息上；没装配时与从前逐字节一致。
	mem := a.plainChatMemory()
	// 可观测性（2026-11-11 联网开关脱节排查）：决策因子入日志，按钮态与
	// 实际请求是否一致一条 grep 可验。
	slog.Info("chat stream plain", "engine", eng, "searchEnabled", searchEnabled, "forceSearch", forceSearch, "toolMode", toolMode)
	requestStart := time.Now()
	var reply strings.Builder
	var reasoning strings.Builder
	// usage 由流结束块携带（OpenAI 兼容 API 最后一块带 usage，SSEChunk.Usage）；
	// 服务端未带 usage 时保持 nil → 费用诚实记 0。
	var usage *ai.ChatUsage
	// 生成速度计时：从首个内容/思考 delta 起表（排队与首字延迟不计入 tok/s）。
	var firstTokenAt time.Time
	var searchRuns []chatSearchTrace
	var searchRounds, searches int
	memoryRequests := []chatMemoryRequest{} // 空也要是 []：线格式不发 null
	// 多轮上下文（2026-11-11 根修）：system + 话题历史 + 当前 user——plain
	// 此前每轮单发，下一轮不知道上一轮说了什么。
	// A 批分支感知：重生成=路径到问题前；编辑提问=路径含父（截到父）；
	// 普通发送=现状（线形话题直通，树形话题可见路径）。
	var chatMessages []ai.ChatMessage
	switch {
	case regenerate:
		chatMessages = a.plainChatPathMessages(topicID, parentMsgID, false, userMessage)
	case parentMsgID > 0:
		chatMessages = a.plainChatPathMessages(topicID, parentMsgID, true, userMessage)
	default:
		chatMessages = a.plainChatRequestMessages(topicID, userMessage)
	}
	chatMessages = dressPlainChatMessages(chatMessages, mem)
	if toolMode {
		res, loopErr := a.runChatToolLoop(ctx, eng, model,
			chatMessages,
			ai.ChatSimpleOptions{
				EngineID: eng, Feature: "chat", EnableThinking: thinking, DisableThinking: !thinking,
				DisableFailover: source == "feature",
			},
			forceSearch, toolMode, mem,
			func(ev chatToolLoopEvent) {
				payload := map[string]interface{}{
					"type": "status", "phase": ev.Phase, "round": ev.Round,
				}
				if ev.Search > 0 {
					payload["search"] = ev.Search
				}
				if ev.Query != "" {
					payload["query"] = ev.Query
				}
				if ev.State != "" {
					payload["search_state"] = string(ev.State)
				}
				if ev.DegradedReason != "" {
					payload["degraded_reason"] = ev.DegradedReason
				}
				if ev.Sources > 0 {
					payload["sources"] = ev.Sources
				}
				if ev.ElapsedMS > 0 {
					payload["elapsed_ms"] = ev.ElapsedMS
				}
				a.emit("chat-stream:"+runID, payload)
			},
			func(delta string) {
				reply.WriteString(delta)
				a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": delta})
			},
			func(r string) {
				reasoning.WriteString(r)
				a.emit("chat-stream:"+runID, map[string]interface{}{"type": "reasoning", "content": r})
			})
		if loopErr != nil && ctx.Err() == nil {
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": loopErr.Error(), "code": classifyChatStreamError(loopErr.Error())})
			return
		}
		// 取消轮（loopErr 因 ctx 取消）同样以 res.Reply 为落库权威：工具循环已把
		// 当前轮残段抢救并入（action-3），下方 cancelled 流程照常落库——不再对
		// 用户裸奔 error「请求已取消」并丢弃已流出正文。
		usage = res.Usage
		firstTokenAt = res.FirstToken
		searchRuns, searchRounds, searches = res.SearchRuns, res.SearchRounds, res.Searches
		memoryRequests = res.MemoryRequests
		// The tool-loop canonical reply is the only persistence authority.
		// onDelta is a transport surface and may never become the source of truth.
		reply.Reset()
		reply.WriteString(res.Reply)
		reasoning.Reset()
		reasoning.WriteString(res.Reasoning)
	} else {
		// 流式直通：正文边收边发。装配了记忆时流末带回工具调用就执行记忆工具、把结果
		// 接上再流一轮，正文续在同一个回复上（至多续 chatMemStreamRounds 轮）——逐字
		// 流式不因为带记忆而变成整段一起蹦出。
		var streamTools []ai.ChatToolSchema
		if mem != nil {
			streamTools = mem.toolDefs()
		}
		for memRound := 0; ; memRound++ {
			chunks, cancel, err := a.clientRef().ChatStreamMessages(ctx, model, chatMessages,
				ai.ChatSimpleOptions{
					EngineID: eng, Feature: "chat", EnableThinking: thinking, DisableThinking: !thinking,
					DisableFailover: source == "feature",
				}, streamTools)
			if err != nil {
				a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": err.Error()})
				return
			}
			mf := &markupDeltaFilter{}   // B7 残刀三：非工具轮标记流式吞除
			var roundRaw strings.Builder // 本轮原始正文（含文本形态的工具调用标记）
			var toolCalls []ai.ChatToolCall
			for chunk := range chunks {
				if chunk.Error != "" {
					if ctx.Err() != nil {
						// 取消打断流：已流出 partial 留在 reply builder，break 走下方
						// 取消落库（对齐 whisper 非工具分支 P1-5 语义，action-3）——
						// 不再对用户裸奔 error「请求已取消」。
						break
					}
					cancel()
					a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": chunk.Error, "code": classifyChatStreamError(chunk.Error)})
					return
				}
				if chunk.Done {
					usage = chunk.Usage
					toolCalls = chunk.ToolCalls
					break
				}
				if (chunk.Content != "" || chunk.Reasoning != "") && firstTokenAt.IsZero() {
					firstTokenAt = time.Now()
				}
				if chunk.Content != "" {
					roundRaw.WriteString(chunk.Content)
					safe := mf.feed(chunk.Content)
					if safe != "" {
						reply.WriteString(safe)
						a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": safe})
					}
				}
				if chunk.Reasoning != "" {
					reasoning.WriteString(chunk.Reasoning)
					a.emit("chat-stream:"+runID, map[string]interface{}{"type": "reasoning", "content": chunk.Reasoning})
				}
			}
			if rest := mf.flush(); rest != "" {
				reply.WriteString(rest)
				a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": rest})
			}
			cancel()
			// 文本形态的记忆工具调用已从外发流里剥掉，这里补记进来一并执行。
			if markupCalls, _ := extractMarkupToolCalls(roundRaw.String()); len(markupCalls) > 0 {
				toolCalls = append(toolCalls, markupCalls...)
			}
			if len(toolCalls) == 0 || mem == nil || ctx.Err() != nil || memRound >= chatMemStreamRounds {
				break
			}
			chatMessages = a.appendMemoryToolResults(ctx, mem, chatMessages, roundRaw.String(), toolCalls, &memoryRequests)
		}
	}

	// P1-5 用户取消：已生成部分照常走落库与终态——按 cancelled（而非 done/error）
	// 如实告知前端（保留部分回复，对齐章节生成取消语义）。
	cancelled := ctx.Err() != nil
	finishedAt := time.Now()
	replyStr := reply.String()
	reasoningStr := reasoning.String()
	if strings.TrimSpace(replyStr) == "" {
		if ctx.Err() != nil {
			// 取消且无正文：对齐 persona 空轮语义——不落 assistant（不伪造
			// 成功），发 cancelled 空终态让前端走「已停止生成」收尾；但用户
			// 输入不随取消湮灭，单条落 user 行（AppendExchange 原子对被空
			// assistant 拒绝，走 AppendMessage 单条口，action-3）。
			slog.Warn("chat stream plain 取消空轮不落库 assistant", "runID", runID, "topicID", topicID)
			if a.chatStore != nil {
				// A 批：分支轮（编辑提问/重生成）取消空轮同样不伪造 assistant；
				// user 行分支感知落库（重生成轮不落 user 行——问题行早已在库）。
				if err := a.persistChatUserOnly(topicID, parentMsgID, regenerate, userMessage); err != nil {
					slog.Error("chat stream plain 取消空轮用户行落库失败", "runID", runID, "topicID", topicID, "error", err)
				}
			}
			a.emit("chat-stream:"+runID, map[string]interface{}{
				"type": "cancelled", "reply": "", "reasoning": reasoningStr, "topicID": topicID,
			})
			return
		}
		a.emit("chat-stream:"+runID, map[string]interface{}{
			"type":  "error",
			"error": "本轮未生成可交付正文，请重试",
			"code":  "empty_reply",
		})
		return
	}
	// answered_by 回显：费用按本次实际 token（流结束块 usage）经 EstimateCostCNY
	// 估算，汇率取配置（与 GaeaGetUsdCnyRate 同源；非法值由 EstimateCostCNY 内
	// 回退默认 7.2）；usage 不可达时 cost_cny=0（诚实，不虚报）。
	costCNY := 0.0
	if usage != nil {
		usdCny := 0.0
		if a.cfg != nil {
			usdCny = a.cfg.UsdCnyRate
		}
		costCNY = modelengine.EstimateCostCNY(eng, model, usage.PromptTokens, usage.CompletionTokens, usdCny)
	}
	finalType := "done"
	if cancelled {
		finalType = "cancelled"
	}
	// 生成速度（tok/s）随 answered_by 下发：usage 缺失/无正文时不带该键（不虚报）。
	answeredBy := map[string]interface{}{
		"engine": eng, "model": model, "source": source, "cost_cny": costCNY,
	}
	metrics := streamOutputMetrics(requestStart, firstTokenAt, finishedAt, usage)
	if len(metrics) > 0 {
		answeredBy["metrics"] = metrics
	}
	if usage != nil && !firstTokenAt.IsZero() {
		if s := streamTokensPerSecond(usage.CompletionTokens, finishedAt.Sub(firstTokenAt)); s > 0 {
			answeredBy["tokens_per_second"] = s
		}
	}
	persistedExtra := map[string]interface{}{"answered_by": answeredBy}
	if reasoningStr != "" {
		persistedExtra["reasoning"] = reasoningStr
	}
	// A 批续写准入标记：取消轮落库打 stopped（FE 凭此出「继续生成」入口）
	if cancelled {
		persistedExtra["stopped"] = true
	}
	if len(memoryRequests) > 0 {
		persistedExtra["memory_requests"] = memoryRequests
	}
	searchSummary := summarizeChatSearchRuns(searchRuns, searchRounds)
	if toolMode {
		persistedExtra["search"] = searchSummary
	}
	extra := ""
	if b, err := json.Marshal(persistedExtra); err == nil {
		extra = string(b)
	}
	// T6-3.2 落库错误透传：delta 流不受影响，仅在最终落库失败时 emit error 终态
	// 而非 done——前端可见失败（消息已生成但未持久化）。
	// A 批：分支感知持久化分流（重生成只落 assistant/编辑提问挂 parent/普通发送
	// 线形话题走 AppendExchange 现状）。
	if err := a.persistChatPlainExchange(topicID, parentMsgID, regenerate, userMessage, replyStr, extra); err != nil {
		slog.Error("chat stream plain 落库失败", "runID", runID, "topicID", topicID, "error", err)
		a.emit("chat-stream:"+runID, map[string]interface{}{
			"type":  "error",
			"error": "回复生成完成但消息保存失败: " + err.Error(),
			"code":  "persistence",
		})
		return
	}
	a.emit("chat-stream:"+runID, map[string]interface{}{
		"type":            finalType,
		"reply":           replyStr,
		"reasoning":       reasoningStr,
		"topicID":         topicID,
		"answered_by":     answeredBy,
		"search_state":    searchSummary["state"],
		"searches":        searches,
		"search_rounds":   searchRounds,
		"search_summary":  searchSummary,
		"memory_requests": memoryRequests,
	})
}

// dressPlainChatMessages 给普通对话的消息穿上长期记忆：固化前缀拼在首条 system
// 后（跨轮稳定，吃引擎前缀缓存），本轮召回块接在末条 user 后。mem 为 nil 或
// 没有内容时原样返回；落库的始终是用户原句（这里只改送给模型的那份）。
func dressPlainChatMessages(msgs []ai.ChatMessage, mem *chatMemory) []ai.ChatMessage {
	if mem == nil || len(msgs) == 0 {
		return msgs
	}
	out := make([]ai.ChatMessage, len(msgs))
	copy(out, msgs)
	if out[0].Role == "system" {
		if p := mem.prefix(); p != "" {
			out[0].Content += "\n\n" + p
		}
	}
	if last := len(out) - 1; out[last].Role == "user" {
		if blk := mem.recallBlock(out[last].Content); blk != "" {
			out[last].Content += "\n\n" + blk
		}
	}
	return out
}

func (a *App) runChatStreamPersona(ctx context.Context, runID, topicID, userMessage, mode string, searchEnabled, thinking, forceSearch bool) {
	defer a.chatStreamUnregister(runID)
	defer func() {
		if r := recover(); r != nil {
			slog.Error("chat stream persona panic", "panic", r)
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": "角色流式生成异常"})
		}
	}()

	out, err := a.whisperChatStream(
		ctx,
		userMessage,
		mode,
		searchEnabled,
		thinking,
		forceSearch,
		false,
		func(delta string) {
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "delta", "content": delta})
		},
		func(delta string) {
			a.emit("chat-stream:"+runID, map[string]interface{}{"type": "reasoning", "content": delta})
		},
	)
	if err != nil {
		a.emit("chat-stream:"+runID, map[string]interface{}{"type": "error", "error": err.Error(), "code": classifyChatStreamError(err.Error())})
		return
	}

	reply := fmt.Sprint(out["reply"])
	if reply == "<nil>" {
		reply = ""
	}
	reasoning := fmt.Sprint(out["reasoning"])
	if reasoning == "<nil>" {
		reasoning = ""
	}
	answeredBy := out["answered_by"]
	persistedExtra := map[string]interface{}{
		"emotion": out["emotion"], "trust": out["trust"], "stage": out["stage"],
		"totalTurns": out["totalTurns"], "answered_by": answeredBy,
	}
	if reasoning != "" {
		persistedExtra["reasoning"] = reasoning
	}
	// 模型经 remember 提出的记忆（预填便签，用户存下才落库）随消息落库，
	// 重开话题卡片还在。
	memoryRequests, _ := out["memoryRequests"].([]chatMemoryRequest)
	if len(memoryRequests) > 0 {
		persistedExtra["memory_requests"] = memoryRequests
	}
	extra := ""
	if b, marshalErr := json.Marshal(persistedExtra); marshalErr == nil {
		extra = string(b)
	}

	finalType := "done"
	if cancelled, _ := out["cancelled"].(bool); cancelled {
		finalType = "cancelled"
	}
	// 众神殿刀1：空 assistant 一律不落库（取消空轮/异常空流不再伪造成功交换）；
	// 取消但保留了部分文本仍照常落库（产品语义：保留已生成内容）。
	if reply != "" {
		if err := a.appendChatExchange(topicID, userMessage, reply, extra); err != nil {
			slog.Error("chat stream persona 落库失败", "runID", runID, "topicID", topicID, "error", err)
			a.emit("chat-stream:"+runID, map[string]interface{}{
				"type":  "error",
				"error": "回复生成完成但消息保存失败: " + err.Error(),
				"code":  "persistence",
			})
			return
		}
	} else {
		slog.Warn("chat stream persona 空回复不落库", "runID", runID, "finalType", finalType)
	}
	a.emit("chat-stream:"+runID, map[string]interface{}{
		"type":            finalType,
		"reply":           reply,
		"reasoning":       reasoning,
		"topicID":         topicID,
		"mode":            mode,
		"emotion":         out["emotion"],
		"aff":             out["aff"],
		"aro":             out["aro"],
		"answered_by":     answeredBy,
		"memory_requests": memoryRequests,
	})
}

func (a *App) chatSendPersona(topicID, message, mode string, searchEnabled, thinking, forceSearch bool) (map[string]interface{}, error) {
	var out map[string]interface{}
	var err error
	if forceSearch || searchEnabled {
		out, err = a.WhisperChatWithSearch(message, mode, thinking, forceSearch)
	} else {
		out, err = a.WhisperChat(message, mode, thinking)
	}
	if err != nil {
		return nil, err
	}
	extra := ""
	if b, err := json.Marshal(map[string]interface{}{
		"emotion": out["emotion"], "trust": out["trust"], "stage": out["stage"], "totalTurns": out["totalTurns"],
		"reasoning": out["reasoning"], "answered_by": out["answered_by"],
	}); err == nil {
		extra = string(b)
	}
	// T6-3.2：persona 路径同样把落库失败透传给调用方。
	// 众神殿刀1：空 assistant 不落库、不上报成功（与流式路径同一守卫口径）。
	reply := fmt.Sprint(out["reply"])
	if reply == "<nil>" {
		reply = ""
	}
	if reply == "" {
		return nil, fmt.Errorf("模型返回空回复")
	}
	if err := a.appendChatExchange(topicID, message, reply, extra); err != nil {
		return nil, err
	}
	out["mode"] = mode
	out["topicID"] = topicID
	return out, nil
}

// appendChatExchange 把「用户消息 + 助手消息」原子落库；失败时返回 error
// （调用方决定透传还是转 error 事件），不再静默吞错。
func (a *App) appendChatExchange(topicID, userMsg, reply, extra string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	if err := a.chatStore.AppendExchange(topicID, userMsg, reply, extra); err != nil {
		slog.Error("chat exchange 落库失败", "topicID", topicID, "error", err)
		return err
	}
	return nil
}

// ── A 批分支感知持久化（docs/gaea-chat-branch-tree-design-2026-11.md §3）────

// chatTopicNormalized 话题是否已完成分支规范化（全部消息带 bt）。
func (a *App) chatTopicNormalized(topicID string) bool {
	if a == nil || a.core == nil || a.core.chatStore == nil {
		return false
	}
	msgs, err := a.core.chatStore.ListMessages(topicID)
	if err != nil {
		return false
	}
	return !chat.BTNeeded(msgs)
}

// ensureTopicNormalized 首次分支操作前的整话题规范化（幂等）。
func (a *App) ensureTopicNormalized(topicID string) error {
	if a == nil || a.core == nil || a.core.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	return a.core.chatStore.NormalizeTopicBranches(topicID)
}

// chatTopicLeaf 当前可见路径叶消息 id（树形话题）；线形/空话题返回末条/0。
func (a *App) chatTopicLeaf(topicID string) int64 {
	if a == nil || a.core == nil || a.core.chatStore == nil {
		return 0
	}
	msgs, err := a.core.chatStore.ListMessages(topicID)
	if err != nil || len(msgs) == 0 {
		return 0
	}
	path := chat.VisiblePath(msgs)
	if len(path) == 0 {
		return 0
	}
	return path[len(path)-1].ID
}

// appendChatUserRow 带 bt 落 user 单行。
func (a *App) appendChatUserRow(topicID string, parentID int64, content string) (int64, error) {
	extra, err := chat.MergeExtraBT("", chat.BT{P: parentID})
	if err != nil {
		return 0, err
	}
	m, err := a.chatStore.AppendMessage(topicID, "user", content, extra)
	if err != nil {
		return 0, err
	}
	return m.ID, nil
}

// appendChatAssistantRow 带 bt 落 assistant 单行（extra 与 bt 合并，保留
// answered_by/reasoning/search 等既有键）。
func (a *App) appendChatAssistantRow(topicID string, parentID int64, content, extra string) (int64, error) {
	merged, err := chat.MergeExtraBT(extra, chat.BT{P: parentID})
	if err != nil {
		return 0, err
	}
	m, err := a.chatStore.AppendMessage(topicID, "assistant", content, merged)
	if err != nil {
		return 0, err
	}
	return m.ID, nil
}

// persistChatPlainExchange A 批持久化分流：
//   - regenerate=true：只落 assistant 行挂 question（parentMsgID）下并选中，
//     不落新 user 行（问题行早已在库）；
//   - 其余：树形话题=在可见路径叶下挂 [user, assistant] 并选中（普通发送在
//     已分支话题里继续树）；线形话题=AppendExchange 现状，零行为变化。
func (a *App) persistChatPlainExchange(topicID string, parentMsgID int64, regenerate bool, userMsg, reply, extra string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	if regenerate {
		aid, err := a.appendChatAssistantRow(topicID, parentMsgID, reply, extra)
		if err != nil {
			return err
		}
		return a.chatStore.SetSelectedChild(parentMsgID, aid)
	}
	if !a.chatTopicNormalized(topicID) {
		return a.chatStore.AppendExchange(topicID, userMsg, reply, extra)
	}
	leaf := a.chatTopicLeaf(topicID)
	if leaf == 0 {
		return a.chatStore.AppendExchange(topicID, userMsg, reply, extra)
	}
	uid, err := a.appendChatUserRow(topicID, leaf, userMsg)
	if err != nil {
		return err
	}
	aid, err := a.appendChatAssistantRow(topicID, uid, reply, extra)
	if err != nil {
		return err
	}
	if err := a.chatStore.SetSelectedChild(leaf, uid); err != nil {
		return err
	}
	// 助手行同样入选中链（下一轮叶回溯才落在新回答上）
	return a.chatStore.SetSelectedChild(uid, aid)
}

// persistChatUserOnly 取消空轮 user 单行（分支感知）：重生成轮不落（问题行
// 早已在库）；树形话题挂叶并选中；线形话题现状 AppendMessage。
func (a *App) persistChatUserOnly(topicID string, parentMsgID int64, regenerate bool, userMsg string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	if regenerate {
		return nil
	}
	if !a.chatTopicNormalized(topicID) {
		_, err := a.chatStore.AppendMessage(topicID, "user", userMsg, "")
		return err
	}
	leaf := a.chatTopicLeaf(topicID)
	if leaf == 0 {
		_, err := a.chatStore.AppendMessage(topicID, "user", userMsg, "")
		return err
	}
	uid, err := a.appendChatUserRow(topicID, leaf, userMsg)
	if err != nil {
		return err
	}
	return a.chatStore.SetSelectedChild(leaf, uid)
}

// ChatStreamPlainAt A 批编辑提问：在 parentMsgID（须为 assistant 回答行）下挂
// 新提问分支并发起流式。首次分支操作触发整话题规范化。
// v1 不支持编辑首条提问（根无父行存选择指针，见设计文档 §5）。
func (a *App) ChatStreamPlainAt(topicID string, parentMsgID int64, message string, searchEnabled, thinking, forceSearch bool) (string, error) {
	if topicID == "" {
		return "", fmt.Errorf("话题 ID 不能为空")
	}
	if strings.TrimSpace(message) == "" {
		return "", fmt.Errorf("消息不能为空")
	}
	if a.clientRef() == nil {
		return "", fmt.Errorf("AI 客户端未初始化")
	}
	if a.chatStore == nil {
		return "", fmt.Errorf("chat store 未初始化")
	}
	if parentMsgID <= 0 {
		return "", fmt.Errorf("编辑提问须指定父回答行")
	}
	pm, err := a.chatStore.GetMessage(parentMsgID)
	if err != nil {
		return "", err
	}
	if pm.TopicID != topicID {
		return "", fmt.Errorf("父消息不在话题内")
	}
	if pm.Role != "assistant" {
		return "", fmt.Errorf("编辑提问的父须为回答行")
	}
	if err := a.ensureTopicNormalized(topicID); err != nil {
		return "", err
	}
	eng, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		return "", err
	}
	runID := newChatStreamRunID()
	parent := a.ctx
	if parent == nil {
		parent = context.Background() // 裸构造（测试桩）防御；生产 a.ctx 恒就绪
	}
	streamCtx, cancel := context.WithCancel(parent)
	a.chatStreamRegister(runID, cancel)
	go a.runChatStreamPlain(streamCtx, runID, topicID, message, eng, model, source, searchEnabled, thinking, forceSearch, parentMsgID, false)
	return runID, nil
}

// ChatRegenerate A 批重新生成：在问题行下挂新 assistant 版本（不落新 user 行）。
func (a *App) ChatRegenerate(topicID string, questionMsgID int64, searchEnabled, thinking, forceSearch bool) (string, error) {
	if topicID == "" {
		return "", fmt.Errorf("话题 ID 不能为空")
	}
	if a.clientRef() == nil {
		return "", fmt.Errorf("AI 客户端未初始化")
	}
	if a.chatStore == nil {
		return "", fmt.Errorf("chat store 未初始化")
	}
	if questionMsgID <= 0 {
		return "", fmt.Errorf("问题消息 ID 无效")
	}
	qm, err := a.chatStore.GetMessage(questionMsgID)
	if err != nil {
		return "", err
	}
	if qm.TopicID != topicID {
		return "", fmt.Errorf("问题消息不在话题内")
	}
	if qm.Role != "user" {
		return "", fmt.Errorf("重生成的锚须为提问行")
	}
	if strings.TrimSpace(qm.Content) == "" {
		return "", fmt.Errorf("问题消息为空，无法重生成")
	}
	if err := a.ensureTopicNormalized(topicID); err != nil {
		return "", err
	}
	eng, model, source, err := a.resolveChatModelRoute()
	if err != nil {
		return "", err
	}
	runID := newChatStreamRunID()
	parent := a.ctx
	if parent == nil {
		parent = context.Background()
	}
	streamCtx, cancel := context.WithCancel(parent)
	a.chatStreamRegister(runID, cancel)
	go a.runChatStreamPlain(streamCtx, runID, topicID, qm.Content, eng, model, source, searchEnabled, thinking, forceSearch, questionMsgID, true)
	return runID, nil
}

// ChatSelectVersion A 批版本切换：改父消息的选中子指针（bt.c）。
func (a *App) ChatSelectVersion(topicID string, msgID int64) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	m, err := a.chatStore.GetMessage(msgID)
	if err != nil {
		return err
	}
	if m.TopicID != topicID {
		return fmt.Errorf("消息不在话题内")
	}
	bt, ok := chat.ParseBT(m.Extra)
	if !ok {
		return fmt.Errorf("话题未规范化，无版本可切")
	}
	if bt.P <= 0 {
		return fmt.Errorf("首条消息无兄弟版本")
	}
	return a.chatStore.SetSelectedChild(bt.P, msgID)
}

// ── 话题 CRUD（统一会话存储）─────────────────────────────────

// ChatTopicsList 列出聊天板块话题（T6-3.2：读错返回 error，前端可见失败而非空列表）。
// mode=sin 的存量话题行（原罪板块 2026-11-15 已退役，代码已删）继续过滤——
// 聊天板块的 persona 分支不认识该 mode，放进去既污染列表也会走错生成路径。
func (a *App) ChatTopicsList() ([]chat.Topic, error) {
	if a.chatStore == nil {
		return nil, fmt.Errorf("chat store 未初始化")
	}
	all, err := a.chatStore.ListTopics()
	if err != nil {
		slog.Error("chat 话题列表读取失败", "error", err)
		return nil, err
	}
	topics := make([]chat.Topic, 0, len(all))
	for _, t := range all {
		if t.Mode == "sin" {
			continue
		}
		topics = append(topics, t)
	}
	return topics, nil
}

// chatTopicSeq 话题 id 同毫秒防撞序（狂点新建两个话题同 ms 创建时
// UnixMilli 相同 → UNIQUE 炸第二条；测试期实测逮到，生产同样可触）。
var chatTopicSeq atomic.Uint64

func (a *App) ChatTopicCreate(title, mode string) (chat.Topic, error) {
	if a.chatStore == nil {
		return chat.Topic{}, fmt.Errorf("chat store 未初始化")
	}
	id := fmt.Sprintf("t_%d_%03d", time.Now().UnixMilli(), chatTopicSeq.Add(1)%1000)
	if err := a.chatStore.CreateTopic(id, title, mode); err != nil {
		return chat.Topic{}, err
	}
	return a.chatStore.GetTopic(id)
}

func (a *App) ChatTopicRename(id, title string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	return a.chatStore.RenameTopic(id, title)
}

// ChatTopicSetMode 切换话题模式（plain ↔ personaID），前端模式切换器使用。
func (a *App) ChatTopicSetMode(id, mode string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	return a.chatStore.SetMode(id, mode)
}

// ChatTopicClear 清空话题消息（前端「清空当前对话」）。
func (a *App) ChatTopicClear(id string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	return a.chatStore.ClearMessages(id)
}

func (a *App) ChatTopicDelete(id string) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	return a.chatStore.DeleteTopic(id)
}

// ChatMessagesList 列出话题全部消息（T6-3.2：读错返回 error，前端可见失败而非空列表）。
// ChatMessagesPageResult 分页拉取结果：Messages 升序（旧→新），HasMore 表示
// 是否还存在更早的历史（v4.370 聊天历史分页）。
type ChatMessagesPageResult struct {
	Messages  []chat.Message `json:"messages"`
	HasMore   bool           `json:"hasMore"`
	OldestSeq int64          `json:"oldestSeq"`
}

// ChatMessagesPage 游标式分页拉取话题消息：beforeSeq<=0 从最新一条向前取
// limit 条；否则取 seq<beforeSeq 的最新 limit 条。前端首屏取最新 200 条，
// 向上翻页时以本批最早 seq 为游标继续拉。
func (a *App) ChatMessagesPage(topicID string, limit int, beforeSeq int64) (ChatMessagesPageResult, error) {
	if a.chatStore == nil {
		return ChatMessagesPageResult{}, fmt.Errorf("chat store 未初始化")
	}
	msgs, hasMore, err := a.chatStore.ListMessagesPage(topicID, limit, beforeSeq)
	if err != nil {
		slog.Error("chat 消息分页读取失败", "topicID", topicID, "error", err)
		return ChatMessagesPageResult{}, err
	}
	var oldest int64
	if len(msgs) > 0 {
		oldest = int64(msgs[0].Seq)
	}
	return ChatMessagesPageResult{Messages: msgs, HasMore: hasMore, OldestSeq: oldest}, nil
}

func (a *App) ChatMessagesList(topicID string) ([]chat.Message, error) {
	if a.chatStore == nil {
		return nil, fmt.Errorf("chat store 未初始化")
	}
	msgs, err := a.chatStore.ListMessages(topicID)
	if err != nil {
		slog.Error("chat 消息列表读取失败", "topicID", topicID, "error", err)
		return nil, err
	}
	return msgs, nil
}

// ChatAppendMessages 把一组消息追加到已有话题（T6-3.3 语音消息持久化）：
// 单事务批量写入，全部成功或全部回滚；role 仅接受 user/assistant，其余跳过。
// 语音消息目前只在前端内存——前端可在收到语音识别结果后调用本绑定落库。
func (a *App) ChatAppendMessages(topicID string, messages []ChatMessageInput) error {
	if a.chatStore == nil {
		return fmt.Errorf("chat store 未初始化")
	}
	inputs := make([]chat.MessageInput, 0, len(messages))
	for _, m := range messages {
		role := strings.TrimSpace(m.Role)
		if role != "user" && role != "assistant" {
			continue
		}
		inputs = append(inputs, chat.MessageInput{Role: role, Content: m.Content, Extra: m.Extra})
	}
	return a.chatStore.AppendMessagesTx(topicID, inputs)
}

// ChatTopicExportMarkdown 把话题全部消息导出为 Markdown 文件，写到用户数据目录
// 的 exports/chat 下，返回绝对路径（前端可展示/复制路径）。
func (a *App) ChatTopicExportMarkdown(topicID string) (string, error) {
	if a.chatStore == nil {
		return "", fmt.Errorf("chat store 未初始化")
	}
	topic, err := a.chatStore.GetTopic(topicID)
	if err != nil {
		return "", err
	}
	title := topic.Title
	msgs, err := a.chatStore.ListMessages(topicID)
	if err != nil {
		return "", err
	}

	var b strings.Builder
	b.WriteString("# " + title + "\n\n")
	b.WriteString("> 导出时间：" + time.Now().Format("2006-01-02 15:04:05") + "\n\n")
	for _, m := range msgs {
		role := "用户"
		if m.Role == "assistant" {
			role = "AI"
		}
		b.WriteString("## " + role + "\n\n")
		// T6-3.5：消息原文写前转义 Markdown 结构敏感字符，避免破坏导出文档
		// （如行首井号生成新标题）；保留换行与加粗/斜体等基础格式。
		b.WriteString(escapeMarkdownContent(m.Content) + "\n\n")
	}

	dir := filepath.Join(a.whisperDataRoot, "exports", "chat")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	name := fmt.Sprintf("%s_%d.md", sanitizeChatFilename(title), time.Now().UnixMilli())
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(b.String()), 0o644); err != nil {
		return "", err
	}
	return path, nil
}

// windowsReservedNames Windows 保留设备名（大小写不敏感，含扩展名同样保留）。
var windowsReservedNames = map[string]bool{
	"CON": true, "PRN": true, "AUX": true, "NUL": true,
	"COM1": true, "COM2": true, "COM3": true, "COM4": true, "COM5": true,
	"COM6": true, "COM7": true, "COM8": true, "COM9": true,
	"LPT1": true, "LPT2": true, "LPT3": true, "LPT4": true, "LPT5": true,
	"LPT6": true, "LPT7": true, "LPT8": true, "LPT9": true,
}

// escapeMarkdownContent 转义消息原文中会破坏 Markdown 文档结构的字符
// （行首井号、反引号、尖括号、竖线），保留换行与基础格式（加粗/斜体/列表不受影响）。
func escapeMarkdownContent(s string) string {
	lines := strings.Split(s, "\n")
	var b strings.Builder
	for i, line := range lines {
		if i > 0 {
			b.WriteByte('\n')
		}
		b.WriteString(escapeMarkdownLine(line))
	}
	return b.String()
}

// escapeMarkdownLine 单行转义：行首（可带前导空格）的 # 转义为 \#（避免生成标题），
// 反引号/尖括号/竖线全部转义为 \X（避免代码块/HTML/表格结构被破坏）。
func escapeMarkdownLine(line string) string {
	runes := []rune(line)
	firstNonSpace := 0
	for firstNonSpace < len(runes) && runes[firstNonSpace] == ' ' {
		firstNonSpace++
	}
	var b strings.Builder
	for i, r := range runes {
		switch {
		case i == firstNonSpace && r == '#':
			b.WriteString("\\#")
		case r == '`' || r == '<' || r == '>' || r == '|':
			b.WriteString("\\")
			b.WriteRune(r)
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

// sanitizeChatFilename 把话题标题规整为安全的文件名片段：
// 非法字符替换为 _、去首尾空白与尾部点号、截断 40 字符、规避 Windows 保留名。
func sanitizeChatFilename(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r == '/' || r == '\\' || r == ':' || r == '*' || r == '?' || r == '"' || r == '<' || r == '>' || r == '|' || r < 32:
			b.WriteRune('_')
		default:
			b.WriteRune(r)
		}
	}
	out := strings.Trim(b.String(), " .")
	if out == "" {
		out = "chat"
	}
	runes := []rune(out)
	if len(runes) > 40 {
		out = string(runes[:40])
	}
	base := out
	if i := strings.LastIndexByte(out, '.'); i > 0 {
		base = out[:i]
	}
	if windowsReservedNames[strings.ToUpper(base)] {
		out = "_" + out
	}
	return out
}

// ChatMessageInput 历史消息导入输入（旧 localStorage 话题迁入 chat.db）。
type ChatMessageInput struct {
	Role    string `json:"role"`
	Content string `json:"content"`
	Extra   string `json:"extra"`
}

// ChatImportTopic 创建话题并按序导入历史消息（迁移旧 localStorage 会话，不调用 AI）。
// T6-3.4：建话题 + 全部消息改走单事务（ImportTopicTx），中途失败整体回滚，
// 不再出现「话题已建但消息只落了一半」的脏状态。
func (a *App) ChatImportTopic(title, mode string, messages []ChatMessageInput) (chat.Topic, error) {
	if a.chatStore == nil {
		return chat.Topic{}, fmt.Errorf("chat store 未初始化")
	}
	id := fmt.Sprintf("t_%d", time.Now().UnixMilli())
	inputs := make([]chat.MessageInput, 0, len(messages))
	for _, m := range messages {
		role := strings.TrimSpace(m.Role)
		if role != "user" && role != "assistant" {
			continue
		}
		inputs = append(inputs, chat.MessageInput{Role: role, Content: m.Content, Extra: m.Extra})
	}
	if err := a.chatStore.ImportTopicTx(id, title, mode, inputs); err != nil {
		return chat.Topic{}, err
	}
	return a.chatStore.GetTopic(id)
}
