package agent

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/provider"
)

// currentSchemas resolves the tool schemas exactly as stream() sends them —
// the summarizer request must mirror the real request's tools block for the
// provider prefix cache to hit.
// A2（dsh-ops 蒸馏 2026-11-10）：目录开启（resident 非空）时 schema 面=
// resident ∪ activated；activeSchemas 覆盖（子代理父对齐）优先级更高。
func (a *AgentRunner) currentSchemas() []provider.ToolSchema {
	if a.tools == nil {
		return nil
	}
	a.activeSchemasMu.RLock()
	override := a.activeSchemas
	a.activeSchemasMu.RUnlock()
	if override != nil {
		return override
	}
	if a.resident != nil {
		names := make([]string, 0, len(a.resident)+len(a.activated)+4)
		a.turnMu.Lock()
		for n := range a.resident {
			names = append(names, n)
		}
		for n := range a.activated {
			if !a.resident[n] {
				names = append(names, n)
			}
		}
		a.turnMu.Unlock()
		return a.tools.FilteredSchemas(names)
	}
	return a.tools.Schemas()
}

func (a *AgentRunner) stream(ctx context.Context, turn int) (string, string, string, []provider.ToolCall, *provider.Usage, bool, error) {
	// Build tools and messages. L4 conversation messages always come from
	// Session �� NOT from ctxMgr.AssemblePrompt() which reads FlowLayer.
	// FlowLayer is only updated during compact, so reading it on every turn
	// would send stale/empty messages to the model (information pollution).
	tools := a.currentSchemas()
	msgs := a.session.Messages

	// V3.4: request header 事件——把本次请求实际发给模型的 system prompt 与
	// 工具 schema 入日志（context-view 折叠的数据源，也是「模型可见必入日志」
	// 不变量在请求头这一层的落点）。
	// v4.212（5.2）：随事件携带消息级编译摘要与相邻请求前缀稳定判定——
	// 装配 dump/diff 落日志可回放，与 usage 的 CacheHitTokens 配对即
	// 「前缀字节级稳定 + 缓存命中可证」。首请求无 prev，判定字段缺省。
	// 刀A v4.245：增量摘要——前缀指针身份核对后复用，只重哈希新增/改写
	// 消息（与 DigestMessages 逐元素等价，见 compile.go DigestCache）。
	digests := a.digestCache.Digest(msgs)
	hadPrev := len(a.lastDigests) > 0
	compileDiff := CompileDiff{Hash: SequenceHash(digests)}
	if hadPrev {
		compileDiff = DiffMessages(a.lastDigests, digests)
		compileDiff.Hash = SequenceHash(digests)
		compileDiff.PrevHash = SequenceHash(a.lastDigests)
	}
	a.lastDigests = digests
	header := event.RequestHeaderInfo{
		System:      systemPromptFromMessages(msgs),
		Tools:       headerToolsFromSchemas(tools),
		Window:      a.ContextWindow(),
		CompileHash: compileDiff.Hash,
		Provider:    a.prov.Name(),
		Model:       a.modelNow(),
	}
	if hadPrev {
		stable := compileDiff.Stable
		header.PrevCompileHash = compileDiff.PrevHash
		header.PrefixStable = &stable
		header.PrefixBytes = compileDiff.PrefixBytes
		header.AppendCount = compileDiff.AppendCount
		header.RewriteCount = compileDiff.RewriteCount
	}
	a.sink.Emit(event.Event{Kind: event.RequestHeader, Header: header})

	// V5.10: ImmutablePrefix guard — capture prefix shape before API call,
	// compare against session baseline; emit Notice on drift (not panic).
	prevShape := a.verifyPrefixAndShape()

	// 沉默看门狗（2026-12-01）：GLM 写工具参数不边写边传，一段长参数就是几分钟零输出，界面上
	// 只有「思考中」，用户分不清在写还是死了（025B：三段 5～8 分钟的沉默全被手动取消）。
	// 每 15 秒报一次已等多久、多久没新输出；只发 Phase，子代理场景被 subSinkFor 丢弃。
	stopWatch := a.emitWaitPhases(ctx)
	defer stopWatch()

	ch, err := a.prov.Stream(ctx, provider.Request{
		Messages:    msgs,
		Tools:       tools,
		Temperature: a.temperature,
		ConvID:      a.sessionID,
	})
	if err != nil {
		return "", "", "", nil, nil, false, err
	}

	// A PostLLMCall hook rewrites the whole reasoning block, so when one is wired
	// up we buffer reasoning silently and emit the transformed text once after the
	// stream. With no such hook the reasoning streams live, chunk by chunk, as
	// before �� the common case must not lose its live "thinking��" display.
	transformReasoning := a.hooks != nil && a.hooks.HasPostLLMCall()

	var text, reasoning strings.Builder
	var signature string // provider-issued proof for the reasoning (Anthropic thinking)
	var calls []provider.ToolCall
	var usage *provider.Usage
	batcher := newStreamBatcher(a.sink)
	for chunk := range ch {
		a.lastChunkNano.Store(time.Now().UnixNano())
		switch chunk.Type {
		case provider.ChunkReasoning:
			reasoning.WriteString(chunk.Text)
			if chunk.Signature != "" {
				signature = chunk.Signature
			}
			if chunk.Text != "" && !transformReasoning {
				batcher.AddReasoning(chunk.Text)
			}
		case provider.ChunkText:
			text.WriteString(chunk.Text)
			batcher.AddText(chunk.Text)
		case provider.ChunkToolCallStart:
			batcher.FlushNow()
			// Surface the tool card as soon as the call begins �� before its
			// (possibly large) arguments finish streaming �� so the user sees it
			// working instead of a stall. executeBatch emits the full dispatch
			// (with args) once the call completes; the frontend merges by ID.
			if tc := chunk.ToolCall; tc != nil {
				a.sink.Emit(event.Event{Kind: event.ToolDispatch, Turn: a.turnNow(), Tool: event.Tool{
					ID: tc.ID, Name: tc.Name, ReadOnly: a.toolReadOnly(tc.Name), Partial: true,
					Model: a.modelNow(),
				}})
			}
		case provider.ChunkToolCall:
			calls = append(calls, *chunk.ToolCall)
			// V4.2: pre-execute read-only tools as each call completes streaming,
			// overlapping tool execution with the model's remaining output.
			// Skip complete_step/todo_write (ordering-dependent on prior calls)
			// and calls with empty IDs (lookup key collision).
			if tc := chunk.ToolCall; tc != nil && tc.ID != "" && a.toolReadOnly(tc.Name) &&
				tc.Name != "complete_step" && tc.Name != "todo_write" {
				// v4.61 变相子代理显示：ModelBacked 工具（vision/summarize_file）
				// 在真正执行前开 mt_ 记录——这是 UI 能展示「正在运行」的唯一
				// 起点（此后结果事件才到达，纯 batch 起点会几乎立即完成）。
				if a.isModelBacked(tc.Name) {
					a.startModelToolRun(ctx, tc.ID, tc.Name, tc.Arguments)
				}
				a.preWG.Add(1)
				go func(call provider.ToolCall) {
					defer func() {
						if r := recover(); r != nil {
							slog.Error("agent: pre-exec goroutine panic recovered", "tool", call.Name, "panic", r)
						}
					}()
					defer a.preWG.Done()
					o := a.executeOneTimed(ctx, call)
					a.preMu.Lock()
					a.preOutcomes[call.ID] = o
					a.preMu.Unlock()
				}(*tc)
			}
		case provider.ChunkUsage:
			usage = chunk.Usage
			a.lastUsage.Store(chunk.Usage)
			a.sessCacheHit.Add(int64(chunk.Usage.CacheHitTokens))
			chunk.Usage.SessionCacheHitTokens = int(a.sessCacheHit.Load())
			a.sessCacheMiss.Add(int64(chunk.Usage.CacheMissTokens))
			chunk.Usage.SessionCacheMissTokens = int(a.sessCacheMiss.Load())
			batcher.FlushNow()
			// Phase 3: CompareShape diagnostics — explain cache behaviour
			if chunk.Usage != nil {
				postShape := a.CaptureShape()
				diag := CompareShape(prevShape, postShape, chunk.Usage)
				if diag.PrefixChanged {
					a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
						Text: diag.Format()})
				}
				a.lastPrefixShape = postShape
			}
		case provider.ChunkError:
			batcher.FlushNow()
			if provider.IsStreamInterrupted(chunk.Err) {
				return text.String(), reasoning.String(), signature, calls, usage, true, chunk.Err
			}
			// keep whatever the model already produced — runDirect persists it
			// to the session before returning the terminal error.
			return text.String(), reasoning.String(), signature, calls, usage, false, chunk.Err
		}
	}
	// D7-B 取消执行闸·出口带（dsh-ops 超代对账审计落点，2026-11-10）：bridge
	// 流中继在 ctx 取消时干净关闭 out 通道（无 ChunkError），本循环把它当正常
	// 收尾返回 err=nil → runDirect 视为成功采样轮派发 executeBatch——用户按
	// 停止后**已流式收到的工具调用仍被派发执行（含写盘）**。闸：干净收尾但
	// ctx 已取消 ⇒ 视为中断返回（runDirect 走既有的取消/中断交接路径）。
	if ctx.Err() != nil {
		return text.String(), reasoning.String(), signature, calls, usage, true, ctx.Err()
	}
	batcher.FlushAll()
	// With a PostLLMCall hook, the live stream was suppressed above; transform the
	// full reasoning now and emit it once so the sink never sees the untranslated
	// text. Without a hook this is skipped �� the chunk-by-chunk events already fired.
	original := reasoning.String()
	display := original
	if transformReasoning && original != "" {
		display = a.hooks.PostLLMCall(ctx, original, turn)
		if display != "" {
			a.sink.Emit(event.Event{Kind: event.Reasoning, Text: display})
		}
	}
	// Store the transformed reasoning �� except when a provider signature pins it to
	// the original text (Anthropic extended thinking). That signed thinking block is
	// replayed verbatim on the next tool-call turn; re-uploading transformed text
	// under the original signature is rejected, so keep the original for storage
	// while the user still sees the transformed version live.
	stored := display
	if signature != "" {
		stored = original
	}
	// Close the text stream: a sink may re-render the streamed raw text as
	// styled markdown now that it is complete. Reasoning rides along so the sink
	// has the full chain if it wants it.
	// 定稿闸（v4.211）：改写后的全文随 Message 事件发出（前端整泡替换）并作为
	// 返回值进 session/摘要/归档——模型幻觉的引用键到不了持久层。流式增量原样
	// 已发出，由 Message 重渲染收敛，不新增事件形态。
	final := text.String()
	if a.finalizeText != nil && final != "" {
		final = a.finalizeText(final)
	}
	if text.Len() > 0 || display != "" {
		a.sink.Emit(event.Event{Kind: event.Message, Text: final, Reasoning: display})
	}
	return final, stored, signature, calls, usage, false, nil
}

// systemPromptFromMessages 拼接请求中全部 system 角色的内容（L1 + L2）。
func systemPromptFromMessages(msgs []provider.Message) string {
	var b strings.Builder
	for _, m := range msgs {
		if m.Role == provider.RoleSystem && m.Content != "" {
			if b.Len() > 0 {
				b.WriteString("\n\n")
			}
			b.WriteString(m.Content)
		}
	}
	return b.String()
}

// headerToolsFromSchemas 把工具 schema 序列化为 header 事件携带的形态。
func headerToolsFromSchemas(schemas []provider.ToolSchema) []event.ToolSchemaInfo {
	out := make([]event.ToolSchemaInfo, 0, len(schemas))
	for _, s := range schemas {
		schemaJSON, _ := json.Marshal(s)
		out = append(out, event.ToolSchemaInfo{
			Name:   s.Name,
			Schema: string(schemaJSON),
			Source: s.Source,
		})
	}
	return out
}

// repairArguments applies Tool-Call-Repair fixes (flatten wrappers, scavenge
// JSON strings, truncate oversized strings) to a tool call's arguments in-place.
// Called once per call in executeBatch; executeOne no longer repeats it.
func repairArguments(args *string, readOnly bool) {
	if *args == "" {
		return
	}
	var raw map[string]any
	if err := json.Unmarshal([]byte(*args), &raw); err != nil {
		return
	}
	opts := ToolArgumentRepairOptions{PreserveLongStrings: !readOnly}
	repaired := RepairDispatchToolArguments(raw, opts)
	if len(repaired.Notes) > 0 {
		if fixed, err := json.Marshal(repaired.Arguments); err == nil {
			*args = string(fixed)
		}
	}
}

// executeBatch runs a set of tool calls, parallelising read-only calls (all
// writers serialised). Repair runs first (once per call), then paramStorm
// detection, then execution. executeOne no longer repeats repair.
// ToolResult events are emitted after the batch in call order.
// nil usage. The sink renders the message; the "! " prefix is presentation.
func finishReasonMessage(u *provider.Usage) (string, bool) {
	if u == nil {
		return "", false
	}
	switch u.FinishReason {
	case "length":
		return "response truncated: hit max output tokens", true
	case "content_filter":
		return "response blocked by content filter", true
	case "repetition_truncation":
		return "response truncated: model repetition detected", true
	default:
		return "", false
	}
}
