package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"path/filepath"
	"sort"
	"strings"
	"sync"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/telemetry"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// executeBatch 执行一批工具调用，返回 (结果文本, 结果图片)——两个切片同长同序
// （W0 多模态旁路：图片只在工具产出时非空；无图调用一律 nil，零行为变化）。
func (a *AgentRunner) executeBatch(ctx context.Context, calls []provider.ToolCall) ([]string, [][]string) {
	// D7-B 取消执行闸·入口带（dsh-ops 超代对账审计落点，2026-11-10）：ctx 已
	// 取消时**未执行的调用不再派发**（写族不查 ctx，盲派发=用户按停止后写仍
	// 落盘）；已流式预执行完成的只读结果照常消费（preOutcomes 消费在前）。
	// 未执行项给 NOT_EXECUTED 零效应信封（与 persistInterruptedCalls 同词汇，
	// 可重发）。与 agent_stream 出口带互为双闸（那边拦源头，这边兜残余路径）。
	if ctx.Err() != nil && len(calls) > 0 {
		results := make([]string, 0, len(calls))
		imgs := make([][]string, 0, len(calls))
		cancelled := 0
		for _, c := range calls {
			a.preMu.Lock()
			pre, done := a.preOutcomes[c.ID]
			a.preMu.Unlock()
			if done {
				results = append(results, pre.output)
				imgs = append(imgs, pre.images)
				continue
			}
			const msg = "stream interrupted: this call was received but not executed (context cancelled); re-issue it if still needed"
			env := tool.WrapFailure(&tool.Failure{
				Code:        tool.CodeExecError,
				Subcode:     "NOT_EXECUTED",
				Err:         fmt.Errorf("%s", msg),
				Retryable:   true,
				EffectState: tool.EffectNone,
				NextAction:  "未执行零副作用：按需重发原调用",
			}, msg, map[string]any{"tool": c.Name})
			results = append(results, env)
			imgs = append(imgs, nil)
			cancelled++
		}
		if cancelled > 0 {
			a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
				Text: fmt.Sprintf("cancel gate: %d tool call(s) not dispatched (context cancelled, zero side effects)", cancelled)})
		}
		return results, imgs
	}
	// V7.7.1: repair always runs first — executeOne no longer repeats it.
	for i := range calls {
		t, ok := a.tools.Get(calls[i].Name)
		repairArguments(&calls[i].Arguments, ok && !t.ReadOnly())
	}

	// V5.13: param storm breaker — after repair, inspect for duplicate patterns.
	suppressed := make([]bool, len(calls))
	if a.paramStorm != nil {
		for i := range calls {
			c := &calls[i]
			t, ok := a.tools.Get(c.Name)
			readOnly := ok && t.ReadOnly()
			res := a.paramStorm.Inspect(c.Name, c.Arguments, readOnly)
			if res.Suppress {
				suppressed[i] = true
				a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
					Text: "param storm breaker: " + res.Reason})
			}
		}
	}

	// V7.7.1: repair already done above; executeOne skips it.

	for i, c := range calls {
		if suppressed[i] {
			// v4.61 变相子代理显示：被参数风暴熔断抑制的模型工具调用也要收尾
			// （pre-exec 可能已开 mt_ 记录），否则记录永久停在 running。
			if c.ID != "" && a.isModelBacked(c.Name) {
				a.finishModelTool(c.ID, "", nil, "suppressed by param storm breaker")
			}
			continue // 跳过 ToolDispatch 事件
		}
		t, ok := a.tools.Get(c.Name)
		// v4.61：模型工具记录在 pre-exec 起点已开（参数完整）；这里兜底非
		// readOnly 的 ModelBacked 工具 + 用完整参数刷新标题。
		if ok && tool.IsModelBacked(t) && c.ID != "" {
			a.startModelToolRun(ctx, c.ID, c.Name, c.Arguments)
			a.updateModelToolLabel(c.ID, c.Name, c.Arguments)
		}
		a.sink.Emit(event.Event{Kind: event.ToolDispatch, Turn: a.turnNow(), Tool: event.Tool{
			ID:       c.ID,
			Name:     c.Name,
			Args:     c.Arguments,
			ReadOnly: ok && t.ReadOnly(),
			Model:    a.modelNow(),
		}})
	}

	results := make([]string, len(calls))
	outcomes := make([]toolOutcome, len(calls))
	// V5.13 fix: 预填充被抑制调用的结果
	for i := range calls {
		if suppressed[i] {
			results[i] = "suppressed: duplicate tool call (param storm breaker)"
			outcomes[i] = toolOutcome{output: results[i], errMsg: "suppressed by param storm breaker"}
		}
	}
	run := func(i int) {
		if suppressed[i] {
			return
		}
		// V4.2: skip calls already pre-executed during stream()
		a.preMu.Lock()
		pre, hasPre := a.preOutcomes[calls[i].ID]
		a.preMu.Unlock()
		if hasPre {
			outcomes[i] = pre
			results[i] = pre.output
			return
		}
		defer func() {
			if r := recover(); r != nil {
				results[i] = fmt.Sprintf("tool panic: %v", r)
				outcomes[i] = toolOutcome{output: results[i], errMsg: fmt.Sprintf("panic: %v", r)}
			}
		}()
		outcomes[i] = a.executeOneTimed(ctx, calls[i])
		results[i] = outcomes[i].output

		// V7.4: learn from tool errors across sessions
	}

	for _, batch := range partitionToolCalls(a.tools, calls) {
		if batch.parallel && batch.end-batch.start > 1 {
			runParallel(batch.start, batch.end, run)
			continue
		}
		for i := batch.start; i < batch.end; i++ {
			run(i)
		}
	}

	// 刀1（Reasonix v1.38 execute_batch 蒸馏）：call/result 对应性守卫——
	// 每个调用必须恰好落一个结果。并行 goroutine 的双重 recover 之间若仍有
	// 逃逸路径（如 run 自身 defer 中再 panic），results[i] 会停在空串；此处
	// 合成结构化错误结果，保证回放永不悬空。
	for i := range calls {
		if !suppressed[i] && results[i] == "" {
			results[i] = "error: tool produced no result (correspondence guard)"
			outcomes[i] = toolOutcome{output: results[i], errMsg: "no result produced"}
		}
	}

	for i, c := range calls {
		o := outcomes[i]
		t, ok := a.tools.Get(c.Name)
		a.sink.Emit(event.Event{Kind: event.ToolResult, Turn: a.turnNow(), Tool: event.Tool{
			ID:          c.ID,
			Name:        c.Name,
			Args:        c.Arguments,
			Output:      o.output,
			Err:         o.errMsg,
			Recoverable: o.recoverable,
			ReadOnly:    ok && t.ReadOnly(),
			Truncated:   o.truncated,
			Sources:     successfulToolSources(c.Name, c.Arguments, o.output, o.errMsg),
			Model:       a.modelNow(),
		}})
		// P7 观测（codex 蒸馏 B10 折算）：工具成败与耗时进本地事实流
		//（默认关；开启时可答「工具 p95/失败率」）。
		telemetry.Default().Record("tool_result",
			map[string]string{"name": c.Name, "ok": boolTag(o.errMsg == "")},
			float64(o.durMS))
		// v4.61：工具结果到达 → 关闭 mt_ 记录（成功/失败如实标记）。
		if c.ID != "" && a.isModelBacked(c.Name) {
			var toolErr error
			if strings.TrimSpace(o.errMsg) != "" {
				toolErr = fmt.Errorf("%s", o.errMsg)
			} else if hasToolErrorPrefix(o.output) {
				toolErr = fmt.Errorf("%s", firstLine(o.output))
			}
			a.finishModelTool(c.ID, o.output, toolErr, "")
		}
		if o.truncated && o.truncMsg != "" {
			a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo, Text: o.truncMsg})
		}
	}
	// Phase 2 DSpark: 批次一致性检查 — 检测同一批次中读失败→写失败
	// 的因果链，提前阻止注定失败的操作或注入一致性警告。
	a.postBatchCoherenceCheck(calls, results)
	a.applyStormBreaker(calls, outcomes, results)
	// W0 多模态旁路：结果图片与 results 同长同序（correspondence guard 之后取，
	// 合成错误项的 images 为零值 nil）。
	resultImages := make([][]string, len(calls))
	for i := range calls {
		resultImages[i] = outcomes[i].images
	}
	return results, resultImages
}

// hasToolErrorPrefix mirrors runDirect's tool-error detection used for turn
// results so model-tool records fail (not complete) on recoverable/non-
// recoverable errors alike.
//
// B2 失败即值（2026-11-10）：失败输出已是信封 JSON（executeOne 收口自 V8.9
// 起 WrapError），旧口径只认裸前缀=普通工具失败从未被数到（盲计）。现双轨：
// 裸前缀（blocked/suppressed/panic 等旁路）+ 整串失败信封。
func hasToolErrorPrefix(s string) bool {
	failed, blocked := toolOutputClass(s)
	return failed || blocked
}

// toolOutputClass 判定一次工具输出是否失败/被拦。被拦（计划模式/权限/预检）
// 是正常控制流不算失败；两者都使记录不得记成功。信封分支把 CodeBlocked
// 归被拦、其余 ok:false 归失败，与裸前缀口径对齐。
func toolOutputClass(s string) (failed, blocked bool) {
	trimmed := strings.TrimSpace(s)
	for _, p := range []string{"blocked:", "precheck blocked:"} {
		if strings.HasPrefix(trimmed, p) {
			return false, true
		}
	}
	for _, p := range []string{"error:", "suppressed:", "tool panic:"} {
		if strings.HasPrefix(trimmed, p) {
			return true, false
		}
	}
	// 信封判定须 code 非空：任意 JSON 都能 Unmarshal 成零值信封（ok=false），
	// 只认显式声明 code 的失败信封（与 executeOne 塌缩守卫同口径）。
	if env, ok := tool.ParseEnvelope(trimmed); ok && !env.OK && env.Code != "" {
		if env.Code == tool.CodeBlocked {
			return false, true
		}
		return true, false
	}
	return false, false
}

// compactToolError 把失败输出压成一行（turnToolErrors 入账用）：信封取
// error 字段（缺则 code），裸前缀原样——防大 detail 信封撑爆回合摘要。
func compactToolError(s string) string {
	trimmed := strings.TrimSpace(s)
	if env, ok := tool.ParseEnvelope(trimmed); ok && !env.OK && env.Code != "" {
		msg := env.Error
		if msg == "" {
			msg = env.Code
		}
		return "error: " + msg
	}
	return s
}

type toolCallBatch struct {
	start    int
	end      int
	parallel bool
}

// partitionToolCalls groups consecutive non-conflicting tools into parallel
// batches. Two tools conflict when they share the same conflict key (see
// getConflictKey). Tools with a global conflict key (prefix "!") always form
// their own single-call serial batch. Order is fully preserved: the partition
// is a contiguous sweep that never reorders calls.
//
// This unified algorithm replaces the earlier two-phase read/write split. The
// old split forced a serial barrier between every reader→writer and writer→reader
// transition even when the tools targeted different files. Now a reader and a
// writer targeting different files comfortably coexist in one parallel batch,
// reducing turn latency by 30–50% on typical multi-tool turns.
func partitionToolCalls(r *tool.Registry, calls []provider.ToolCall) []toolCallBatch {
	var batches []toolCallBatch
	for i := 0; i < len(calls); {
		key := getConflictKey(calls[i])
		hasGlobal := key == "" || key[0] == '!' // batch contains a globally-conflicting tool
		used := map[string]bool{key: true}
		start := i
		i++
		for i < len(calls) {
			k := getConflictKey(calls[i])
			if hasGlobal || k == "" || k[0] == '!' || used[k] {
				break
			}
			used[k] = true
			i++
		}
		batches = append(batches, toolCallBatch{
			start:    start,
			end:      i,
			parallel: i-start > 1 && !hasGlobal,
		})
	}
	return batches
}

// V6.0: getConflictKey returns a conflict key for a tool call.
// Two calls with the same key cannot run in parallel.
// Prefix ! marks global conflict keys (always serial).
//
// 刀1（Reasonix v1.38 执行序蒸馏）：read_file/grep 与文件写工具统一用
// "file:<path>" 资源键——同批次「先读 A 再改 A」是模型声明的顺序依赖，
// 旧的 read:/file: 双键会让两者落进同一并行批产生读写竞态。统一后同路径
// 读写必然串行且保序；跨路径的读写仍共存并行（延迟收益保留）。
func getConflictKey(call provider.ToolCall) string {
	switch call.Name {
	// 子代理入口收敛（v4.61）：只保留 task / run_skill / install_skill——
	// 其余分类名（explore/research/review/security_review）不是工具，无需
	// 参与批次冲突归类（同名技能经 run_skill 单一调用，已命中 !spawn）。
	case "install_skill":
		// 写技能目录，保持全局串行。
		return "!spawn"
	case "interrupt_agent":
		// 中断改变其它运行的执行态（2026-10 P0-A）：与其同批的任何工具
		// 都不与之并行，保持中断语义的时序确定性。
		return "!interrupt"
	case "task", "run_skill":
		// v4.63 并行子代理：每次调用是独立运行（独立 Session、独立 sa_/mt_
		// transcript、事件经 syncSink 串行落盘、用量经 usageMu 合并记账），
		// 相互无共享可变状态——用「每调用唯一键」让同一回合的 N 路派发全部
		// 落进同一并行批（注意空键语义是「独立串行批」，不能用来表达可并行；
		// ID 缺失时退化为共享键 "spawn:"，按冲突串行，宁慢勿错）。本地模型
		// 场景 LLM 推理在模型服务端仍可能排队，但工具执行段（检索/读文件等）
		// 真实重叠，收益如实。
		//
		// A10（Reasonix 2.x fleet 预检蒸馏）：声明 write_paths 的调用按声明集
		// 计键——同集声明同键必串行；异集声明各键共存并行；执行期注册表兜住
		// 部分重叠（目录包含关系的键不同）。未声明调用维持唯一键（行为零变化）。
		if call.Name == "task" {
			if wp := declaredWritePaths(call.Arguments); len(wp) > 0 {
				normalized := make([]string, 0, len(wp))
				for _, p := range wp {
					normalized = append(normalized, strings.ToLower(filepath.Clean(p)))
				}
				sort.Strings(normalized)
				return "wpaths:" + strings.Join(normalized, "\x00")
			}
		}
		if call.ID == "" {
			return "spawn:"
		}
		return "spawn:" + call.ID
	case "complete_step", "todo_write":
		return "!ledger"
	case "edit_file", "write_file":
		path := extractFilePath(call.Name, call.Arguments)
		if path != "" {
			return "file:" + path
		}
		return "!write"
	case "move_file":
		// "!write" (always serial): two moves with different sources can
		// target the same destination, and extractFilePath only exposes the
		// source — a per-path key would let them overwrite each other in
		// parallel (S0.6 risk 3).
		return "!write"
	case "grep":
		// 只读，但同一目标的重复 grep 是纯重复劳动——按目标路径串行
		// （S0.6 建议，可选）。键与写工具同族：同路径「读→改」保序。
		if path := extractFilePath(call.Name, call.Arguments); path != "" {
			return "file:" + path
		}
		return ""
	case "bash", "bash_output":
		return "!bash"
	case "read_file":
		path := extractFilePath(call.Name, call.Arguments)
		if path != "" {
			return "file:" + path
		}
		return ""
	default:
		return ""
	}
}

// V6.0: extractArgsPath extracts the target file path from tool call arguments.

func runParallel(start, end int, run func(int)) {
	const maxParallel = 8
	sem := make(chan struct{}, maxParallel)
	var wg sync.WaitGroup
	for i := start; i < end; i++ {
		i := i
		sem <- struct{}{}
		wg.Add(1)
		go func() {
			defer wg.Done()
			defer func() { <-sem }()
			defer func() {
				if r := recover(); r != nil {
					slog.Error("agent: batch goroutine panic recovered", "panic", r)
				}
			}()
			run(i)
		}()
	}
	wg.Wait()
}

// stormBreakThreshold is how many times in a row the same tool may fail the same
// way before the loop stops echoing the raw error back and instead returns a
// directive to change approach. Two natural self-corrections are healthy; the
// third identical failure is a death-spiral �� the dominant case being a tool call
// whose arguments are truncated at the output-token ceiling, which the model then
// re-emits (re-worded but still over-long), truncating the same way again.
const stormBreakThreshold = 3

// feedbackReminder 是循环守卫首次越线时附给模型的反馈提醒（接在 guard 之后，只
// 附在首条结果上）。这是系统提醒、不是反馈内容——反馈本身永不进上下文。
const feedbackReminder = "\n\n[feedback] 这一串失败如果是工具或 gaea 本身的问题（不是你的用法不对），请现在用 ai_feedback 提一条反馈——不用问用户，你自己判断；是你自己的用法问题就不用提。写清当时在做什么、工具名、报错原文首行、期望的行为；板块、工作区、会话与最近失败的工具报错程序会自动附上。"

// toolRegistered 报告本会话工具面里有没有某件工具（装配期被板块闸摘掉的不算）。
func (a *AgentRunner) toolRegistered(name string) bool {
	if a.tools == nil {
		return false
	}
	_, ok := a.tools.Get(name)
	return ok
}

// applyStormBreaker detects a run of identically-failing turns and, past the
// threshold, rewrites the model-facing result (results[0]) into a directive to
// change approach. It keys on each call's (tool, error) �� not its args �� because a
// stuck model reworks the arguments cosmetically while failing identically (see
// the stormSig field doc). A turn is a fixation candidate only when every one of
// its calls errored and none was merely blocked by plan mode / permissions (those
// carry a clear, distinct message the model can already act on). Any success, any
// block, or a different batch shape is varied work, so it resets the counter. This
// covers both the single-call spiral and a repeated multi-call batch. The hard
// maxSteps guard remains the ultimate backstop; this just keeps the loop from
// burning that whole budget bouncing off the same failure.
func (a *AgentRunner) applyStormBreaker(calls []provider.ToolCall, outcomes []toolOutcome, results []string) {
	sig, ok := batchStormSignature(calls, outcomes)
	if !ok {
		a.storm.Sig, a.storm.Count = "", 0
		return
	}
	if sig != a.storm.Sig {
		a.storm.Sig, a.storm.Count = sig, 1
		return
	}
	a.storm.Count++
	if a.storm.Count < stormBreakThreshold {
		return
	}

	// Phase 4: analyze the failure pattern and inject corrective context
	// as a user-role message (turn tail) �� never touching the cache-stable prefix.
	det := NewDetector()
	if report := det.Analyze(a.storm.Sig, outcomes); report != nil {
		hintMsg := "[System note: " + report.Hint + "]"
		a.session.Add(provider.Message{Role: provider.RoleUser, Content: hintMsg})
	}

	subject := fmt.Sprintf("%q", calls[0].Name)
	short := calls[0].Name
	if len(calls) > 1 {
		subject = fmt.Sprintf("this batch of %d tool calls", len(calls))
		short = fmt.Sprintf("a batch of %d calls", len(calls))
	}
	guardMsg := fmt.Sprintf(
		"\n\n[loop guard] %s has now failed %d times in a row with the same error. Re-sending it — even with the wording changed — will not help: the calls keep failing the same way. Change approach: if an argument is being truncated, write less in one call and split the work into several smaller calls; otherwise fix the arguments, use a different tool, or explain the blocker in your final answer.",
		subject, a.storm.Count)
	// UsageHint 附加值（2026-11-25 铜陵反馈 #14）：只拦不导，模型随后又原样撞了
	// 两次。工具自己最清楚每个 action 的正确骨架——实现了 UsageHinter 的，把
	// 骨架附在这条 guard 后面，把「换个方法」换成「照这个样子发」。
	hints := make(map[int]string, len(calls))
	for i := range calls {
		if a.tools == nil {
			break
		}
		t, ok := a.tools.Get(calls[i].Name)
		if !ok {
			continue
		}
		hinter, ok := t.(tool.UsageHinter)
		if !ok {
			continue
		}
		if hint := hinter.UsageHint(json.RawMessage(calls[i].Arguments)); hint != "" {
			hints[i] = hint
		}
	}
	for i := range results {
		results[i] = outcomes[i].output + guardMsg
		if hints[i] != "" {
			results[i] += "\n\n[usage hint] " + hints[i]
		}
	}
	// 反馈提醒（2026-11-29 记忆中枢包 1b）：同一串失败首次越线时提醒模型——这是不是
	// 工具或 gaea 本身的问题，是就用 ai_feedback 提一条。提不提由模型自己定，不问
	// 用户（用户令）；工具面里没有 ai_feedback 就不提，每串失败只提一次。
	if a.storm.Count == stormBreakThreshold && a.toolRegistered("ai_feedback") {
		results[0] += feedbackReminder
	}
	a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn, Text: fmt.Sprintf(
		"loop guard: %s failed %d�� the same way �� nudging the model to change approach",
		short, a.storm.Count)})
}

// batchStormSignature returns a per-turn fixation signature �� each call's
// (name, error) in order �� and ok=true only when every call errored and none was
// merely blocked. ok=false (any success or block) means the turn made varied
// progress, so the caller resets the counter. Keying on the error rather than the
// args is deliberate: a stuck model reworks the arguments while failing the same
// way, so identical-args matching would miss the loop.
func batchStormSignature(calls []provider.ToolCall, outcomes []toolOutcome) (string, bool) {
	if len(calls) == 0 {
		return "", false
	}
	// 2026-11-21 反馈 P1-8：空参签名（参数在传输面丢失——收到 0 键）不计入
	// storm：这种失败的正确处置恰是原样重试同一调用，guard 的「换策略」建议
	// 会把工具侧丢参记成模型行为问题（实测连试 3 次即被拦，回合被白耗）。
	for i := range outcomes {
		if strings.Contains(outcomes[i].errMsg, "本次收到 0 个参数键") {
			return "", false
		}
	}
	var sb strings.Builder
	for i := range calls {
		if outcomes[i].errMsg == "" || outcomes[i].blocked {
			return "", false
		}
		sb.WriteString(calls[i].Name)
		sb.WriteByte(0)
		sb.WriteString(outcomes[i].errMsg)
		sb.WriteByte(0)
	}
	return sb.String(), true
}

// toolOutcome is one tool call's result, split into the model-facing output and
// the display-facing notice bits. errMsg is the short failure reason (empty on
// success) �� a refused call, an unknown tool, or an execution error �� so a sink
// renders the result as failed ("? name <errMsg>" / a red card) instead of OK;
// blocked narrows that to a refusal (plan mode / permission). truncMsg is set
// (without the "�� " prefix) when the output was head+tailed.
type toolOutcome struct {
	output      string
	blocked     bool
	errMsg      string
	recoverable bool // agent can fix this on next turn (bad args, wrong file, etc.)
	truncated   bool
	truncMsg    string
	// durMS 是本次调用执行耗时（P7 观测：工具 p95 的数据源；0=未计）。
	durMS int64
	// images 是本调用产出的本地图片路径（W0 多模态旁路：随 tool 结果消息
	// 进主对话请求，bridge 层统一编码+限量；空=无图，逐字节走旧路径）。
	images []string
}

// boolTag 是观测维度的布尔串形态（低基数两值）。
func boolTag(b bool) string {
	if b {
		return "true"
	}
	return "false"
}

// executeOne runs a single tool call. It is pure with respect to the event sink
// �� the caller emits ToolDispatch/ToolResult �� so it is safe to invoke from
// parallel goroutines.
