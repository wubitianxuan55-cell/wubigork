package agent

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/evidence"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/telemetry"
	"github.com/gaea/gaea/internal/gaea/tool"
)

func (a *AgentRunner) Run(ctx context.Context, input string) (*TurnResult, error) {
	return a.runDirect(ctx, input)
}

// runDirect is the original single-model execution path.
func (a *AgentRunner) runDirect(ctx context.Context, input string) (*TurnResult, error) {
	// generate trace ID for this turn
	traceID := NewTraceID()
	ctx = WithTraceID(ctx, traceID)
	// S3 双空间：把会话空间注入运行上下文（组装运行上下文点，与 trace 同位）。
	// 工具（task / run_skill 等）经 SpaceFromContext 读取并把空间继承给子代理
	// 会话；空 space（space.mode=off 平铺形态）归一为 work，行为与改造前一致。
	// 子代理 runSubAgentInternal 会在自己的 runDirect 再盖一次同一空间（其会话
	// 已被断言与 ctx 一致），不产生漂移。
	ctx = WithSpace(ctx, a.session.Space())
	// A5：archive 目录随 ctx 下发（recall_archived 检索面；空=工具如实报未配置）。
	ctx = WithArchiveDir(ctx, a.compaction.ArchiveDir)
	// B3（Reasonix 2.x sessioninbox/steer_unapplied 蒸馏）：退出不再裸清
	// steer 队列——先关门（拒新入队）再 drain，未消费的插话落会话记录+Notice，
	// 消除「UI 已回执、消息却静默丢失」的窗口；本轮开闸在下方。
	defer a.drainSteerOnExit()
	a.steerMu.Lock()
	a.steerIntakeClosed = false
	a.steerMu.Unlock()

	if a.evidence != nil {
		a.evidence.Reset()
	}
	// v4.1 证据链：回合号自增 + 清空变更台账；回合结束（含错误路径）flush Journal。
	a.turnSeq.Add(1)
	a.changes.Reset()
	if a.journalDir != "" {
		// v4.1b：基线快照目录（<cwd>/.gaea/work/rollback），写盘工具 StageBaseline 用。
		a.changes.SetBaselineDir(filepath.Join(filepath.Dir(a.journalDir), "rollback"))
	}
	defer a.flushJournal()
	// 本地模型工具运行记录（变相子代理）回合级兜底：任何异常返回路径
	// （流中断/审批取消/工具批被抑制）都会让 open 的 mt_ 记录停在 running，
	// 这里统一收尾为 failed——正常路径由 ToolResult 先删掉 map 条目。
	defer a.cleanupModelToolRunsOnTurnEnd("回合中断：本地模型工具调用未完成")
	a.sink.Emit(event.Event{Kind: event.TurnStarted, Trigger: TurnTriggerFromContext(ctx)})
	// wrap user input with transient language preference blocks
	// (Design adopted from DeepSeek-Reasonix-V1.12)
	// A4：若有中断交接记录，先前置 <interrupted-turn-recovery> 块（一次性
	// 消费——不要盲目重复已完成写入；用户新消息优先）。
	input = a.withInterruptedRecovery(input)
	input = a.withTurnPreferences(input)
	a.session.Add(provider.Message{Role: provider.RoleUser, Content: input})

	// rebuild canonical todo state from session history
	// (Design adopted from DeepSeek-Reasonix-V1.12)
	a.rebuildTodoState(a.session.Messages)

	// P0-1: reset tool filter from previous turn (prefix must be immutable).
	a.activeSchemasMu.Lock()
	// P0-1 reset（v4.380 修正）：恢复构造期基线而非一律 nil——子代理的
	// 父对齐 schema（V10.36）此前在第一轮就被这里抹成子注册表，fork 测试
	// 当场抓出；主代理无基线时恢复 nil，与历史行为逐字节一致。
	a.activeSchemas = a.baseSchemas
	a.activeSchemasMu.Unlock()

	// reset pre-execution cache and tool result cache for new turn
	a.preMu.Lock()
	a.preOutcomes = make(map[string]toolOutcome)
	a.dedupHashes = nil // P0-2: reset dedup hashes each turn
	a.steerCount = 0    // P0-3: reset steer counter each turn
	a.preMu.Unlock()
	// reset per-turn bg/stale/repeat state under turnMu — these fields are
	// written by executeOne's parallel goroutines (audit P0 race fix), so the
	// reset must serialize against them, not just against pre-execution.
	a.turnMu.Lock()
	a.bgJobStartedThisTurn = false // 每轮重置启停标志
	a.bgOutputReadThisTurn = false
	a.bgJobKilledThisTurn = false
	a.bgStartKillStreak = 0   // 新用户轮次重置循环计数
	a.staleWrittenFiles = nil // 每轮重置 stale anchor 追踪
	a.staleReadFiles = nil
	a.repeatSuccessCounts = nil // 每轮重置成功循环计数
	a.repeatSuccessNudged = nil // 每轮重置 advisory 去重
	a.turnMu.Unlock()
	// A2 in-history 播种：历史里调用过的工具视为已激活（幂等，只增不减；
	// 目录关闭时 no-op）。activated 是会话级，不在上面的 per-turn 重置块里。
	a.seedActivatedFromHistory()
	// per-turn TurnResult tracking — accumulated here and returned by Run().
	var turnFilesCreated []string
	var turnFilesModified []string
	var turnToolErrors []string
	var turnLastSummary string
	// 重置参数风暴断路器——每个 turn 独立统计
	if a.paramStorm != nil {
		a.paramStorm.Reset()
	}
	a.overflowRecoveries = 0 // 刀1: 每轮重置溢出自愈预算
	a.maybeIdlePrune()
	// the clear() method resets mtime caches auto-expired entries

	// recall-reminder lets the model know mid-turn context remains
	a.maybeRecallReminder()

	graceRound := false
	// stream recovery + empty final detection counters
	streamRecoveries := 0
	const maxStreamRecoveries = 3
	emptyFinalBlocks := 0
	const maxEmptyFinalBlocks = 3
	// 空终答重试退避基数（2026-11-10 实弹：无退避的三连发 2 秒内打光，上游
	// 瞬时空响应窗口未过即弃；第 N 次重试前等 N×基数）。Options 可注入小值。
	emptyFinalRetryBackoff := a.emptyFinalRetryBackoff
	if emptyFinalRetryBackoff <= 0 {
		emptyFinalRetryBackoff = emptyFinalRetryBackoffDefault
	}
	finalReadinessBlocks := 0
	const maxFinalReadinessBlocks = 3
	// B5（Reasonix 2.x readiness_continuation 蒸馏）：停滞签名=reason 全文
	// （gaea readiness 只有一类缺失，未验证清单即完整未满足态；换措辞绕不过，
	// 因为清单内容变了 reason 就变）。连续两轮同签名=没有推进，提前停。
	lastReadinessReason := ""
	for step := 0; a.maxSteps <= 0 || step < a.maxSteps || graceRound; step++ {
		// consume a queued mid-turn steer as session guidance
		// (Design adopted from DeepSeek-Reasonix-V1.12)
		if it, ok := a.consumeSteer(); ok {
			content := midTurnSteerMessage(it.text)
			if it.origin == steerFromParent {
				content = midTurnParentSteerMessage(it.text)
			} else if it.origin == steerFromSubagent {
				// 子代理中期回报：署名信封在入队时已带（ref 必填），原文呈现。
				content = it.text
			}
			a.session.Add(provider.Message{Role: provider.RoleUser, Content: content})
			// 用户插话不再在此回显（2026-12-03 去重）：Controller.Steer 接受
			// 入队时已 emit 过一次，消费点再发就是两条相同 notice 在对话窗
			// 重复显示。父/子代理通道没有接受时 emit，消费点仍回显一次。
			if it.origin != steerFromUser {
				a.sink.Emit(event.Event{Kind: event.Steer, Text: it.text})
			}
			// 用户插话重置重复链（Distilled from Reasonix/dsh
			// repeat-tool-reminder：新指引值得新绳子）。
			a.repeatSig, a.repeatCount = "", 0
		}
		// mid-turn compaction — before the next sampling round, check whether
		// the tool batch (or a mid-turn steer) pushed the estimated prompt past
		// the high-water mark. Compacting here prevents long tool chains from
		// growing the context monotonically to the window limit (distilled from
		// codex CompactionPhase::MidTurn). Skipped during the grace round so the
		// final summary never pays a message rewrite right before finishing.
		if !graceRound {
			a.midTurnMaybeCompact(ctx)
		}
		// v4.26 对话流式重造：每次模型调用前发 phase「思考中」（Why：长工具
		// 结果装配/网络首包延迟可达数秒，TurnStarted 后到首个 delta 前前端
		// 依旧静默；逐步骤发射让发送后每一秒都有事件可见）。子代理场景无
		// 噪音：subSinkFor 只透传工具/用量/完成回投事件，Phase 有意丢弃。
		a.sink.Emit(event.Event{Kind: event.Phase, Text: "思考中"})
		text, reasoning, signature, calls, usage, interrupted, err := a.stream(ctx, step+1)
		if err != nil {
			// 刀1: provider 确认的上下文溢出——剪枝+强制压缩后重试同一轮
			// （Distilled from Reasonix/dsh compaction-basic）。不恢复才走
			// 既有的中断/终局路径。
			if !interrupted && a.tryOverflowRecovery(ctx, err) {
				if step > 0 {
					step--
				}
				continue
			}
			// stream recovery — save partial output and inject recovery prompt
			if interrupted && streamRecoveries < maxStreamRecoveries {
				streamRecoveries++
				if strings.TrimSpace(text) != "" {
					a.session.Add(provider.Message{
						Role:               provider.RoleAssistant,
						Content:            text,
						ReasoningContent:   reasoning,
						ReasoningSignature: signature,
					})
				}
				a.session.Add(provider.Message{
					Role:    provider.RoleUser,
					Content: streamRecoveryMessage(strings.TrimSpace(text) != ""),
				})
				a.sink.Emit(event.Event{Kind: event.Retrying, RetryAttempt: streamRecoveries, RetryMax: maxStreamRecoveries})
				// recovery retries do not consume the tool-round budget. step--
				// is clamped at 0: a negative step would keep the loop condition
				// `step < a.maxSteps` vacuously true and, combined with the
				// grace-round boundary below, could grant an extra model round.
				if step > 0 {
					step--
				}
				continue
			}
			a.preWG.Wait() // drain any in-flight pre-execution goroutines before returning
			// terminal stream error (unrecoverable, or recovery exhausted) — do
			// not drop already-received partial output. Persist it to the session
			// and to the result summary so the user and the next turn still see
			// the content the model produced before the failure.
			// 刀2（v4.379，dsh 中断流结构化块保全蒸馏）：calls 一并落库——
			// 此前只存文本，模型已声明的调用意图从历史消失。assistant 带
			// tool_calls 必须成对补 tool 结果行（否则下次请求是非法历史形态），
			// 见 persistInterruptedCalls。真零内容（无文本无思考无调用）不落库
			// 空历史（v4.374 刀5 纪律不变）。
			if strings.TrimSpace(text) != "" || strings.TrimSpace(reasoning) != "" || len(calls) > 0 {
				a.session.Add(provider.Message{
					Role:               provider.RoleAssistant,
					Content:            text,
					ReasoningContent:   reasoning,
					ReasoningSignature: signature,
					ToolCalls:          calls,
				})
				if strings.TrimSpace(text) != "" {
					turnLastSummary = text
				}
				a.persistInterruptedCalls(calls, "stream aborted before dispatch")
			}
			// A4：终局（流错误/取消）把本轮回执折叠成交接记录——下一轮用户
			// 消息前置「不要盲目重复已完成写入」块。
			a.captureInterruptedRecovery()
			return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), err
		}
		streamRecoveries = 0
		a.overflowRecoveries = 0                              // 采样成功即清零溢出自愈预算（dsh 语义）
		a.lastStreamDoneUnixNano.Store(time.Now().UnixNano()) // Z2：空闲闸判据

		// length-truncation — inject nudge when finish_reason="length" and no tool calls
		if a.maybeContinueOutputLength(usage, calls) {
			continue
		}

		if usage != nil && usage.TotalTokens > 0 {
			a.sink.Emit(event.Event{Kind: event.Usage, Usage: usage, Pricing: a.pricing,
				SessionHit: int(a.sessCacheHit.Load()), SessionMiss: int(a.sessCacheMiss.Load()),
				UsageSource: event.UsageSourceExecutor, Turn: a.turnNow(),
				UsageProvider: a.prov.Name(), UsageModel: a.modelNow(), UsageWindow: a.ContextWindow()})
			// budget gate — cumulative fee check
			if a.budgetGate != nil {
				status := a.budgetGate.Check(a.pricing, usage)
				if status == BudgetWarn {
					a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
						Text: a.budgetGate.StatusMessage()})
				}
				if status == BudgetBlock {
					a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
						Text: a.budgetGate.StatusMessage()})
					a.preWG.Wait()
					// 刀2（v4.379）：预算阻断同样保全已收到的部分输出——
					// assistant（含 calls）+成对结果行，非法悬空形态不产生。
					if strings.TrimSpace(text) != "" || strings.TrimSpace(reasoning) != "" || len(calls) > 0 {
						a.session.Add(provider.Message{
							Role:               provider.RoleAssistant,
							Content:            text,
							ReasoningContent:   reasoning,
							ReasoningSignature: signature,
							ToolCalls:          calls,
						})
						if strings.TrimSpace(text) != "" {
							turnLastSummary = text
						}
						a.persistInterruptedCalls(calls, "budget exceeded")
					}
					// A4：预算阻断同样算中断——已完成写入的回执照样交接。
					a.captureInterruptedRecovery()
					return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), fmt.Errorf("budget exceeded: %s", a.budgetGate.StatusMessage())
				}
			}
		}
		// Phase 3: compute cache-shape fingerprint for TCCA diagnostics
		if a.prefixFingerprintSet {
			shape := a.CaptureShape()
			a.lastPrefixShape = shape
		}

		if msg, ok := finishReasonMessage(usage); ok {
			a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn, Text: msg})
		}

		// automatic compaction — truncates history when prompt
		// exceeds the high-water mark. legacyTruncate preserves
		// L1+L2+prefix+summary+tail for maximum cache continuity.
		// Skip during grace round: compaction rewrites the message
		// array (LogRewriteVersion++), zeroing the prefix cache
		// right before the turn ends — pure waste.
		if !graceRound {
			a.maybeCompact(ctx, usage)
		}

		// Keep reasoning_content on the assistant turn for display and session
		// archive. It is NOT re-uploaded to the API: the openai provider drops it
		// when building the request, since re-sent reasoning is billable prompt
		// input for no cache or coherence gain.
		a.session.Add(provider.Message{
			Role:               provider.RoleAssistant,
			Content:            text,
			ReasoningContent:   reasoning,
			ReasoningSignature: signature,
			ToolCalls:          calls,
		})
		// capture last assistant text for TurnResult
		turnLastSummary = text

		// archive the assistant turn for cross-session analysis
		if a.archive != nil {
			tcJSON := "[]"
			if len(calls) > 0 {
				if b, err := json.Marshal(calls); err == nil {
					tcJSON = string(b)
				}
			}
			a.archive.RecordMessage(a.sessionID, string(provider.RoleAssistant), text, tcJSON, step+1)
		}

		if len(calls) == 0 {
			// finish-gate — prevent premature model stop
			// Grace Round — model produced summary, done.
			if graceRound {
				// clean up grace-round nudge from session before exit
				a.session.DropLast() // GA1-06：经锁内方法，勿裸写 Messages
				return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), nil
			}

			// 刀5（Reasonix v1.37 蒸馏，Deterministic natural-turn
			// completion）：reasoning-only 的干净 stop 即最终回答——思考完整
			// 收束而正文为空时不再强制可见文本、不再注 nudge 重试（上游实测
			// 重试无收益）。assistant 消息（含 reasoning）已持久化。
			// 真零内容（无文本无思考无工具调用）= 冻结请求原样重放——不注
			// 入合成 user 消息污染缓存前缀、不落库空历史；上限不变，超限
			// 如实报错。
			if strings.TrimSpace(text) == "" {
				if strings.TrimSpace(reasoning) != "" {
					return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), nil
				}
				emptyFinalBlocks++
				if emptyFinalBlocks >= maxEmptyFinalBlocks {
					return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), fmt.Errorf("model finished without a visible final answer %d times", emptyFinalBlocks)
				}
				a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
					Text: fmt.Sprintf("empty final answer blocked: retrying (%d/%d)", emptyFinalBlocks, maxEmptyFinalBlocks)})
				// 空终答退避（2026-11-10 实弹根修：上游瞬时空响应窗口内三次
				// 2 秒内打光即弃，同请求 12 秒后自愈——无退避的重试是对同一
				// 坏时刻的连发。ctx 感知；测试可缩 emptyFinalRetryBackoff）。
				select {
				case <-ctx.Done():
					return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), ctx.Err()
				case <-time.After(time.Duration(emptyFinalBlocks) * emptyFinalRetryBackoff):
				}
				a.maybeCompact(ctx, usage)
				continue
			}

			// Gate 1: task gate — check against task completion state

			if a.taskGate() {
				continue
			}
			// Gate 2: goal gate — judge model goal verification
			if a.goalGate(ctx) {
				continue
			}
			// verify gate merged into taskGate — no separate call needed
			// final-answer readiness gate — verify evidence before accepting completion
			if blocked, reason := a.finalReadinessCheck(); blocked {
				finalReadinessBlocks++
				stalled := reason == lastReadinessReason
				lastReadinessReason = reason
				if finalReadinessBlocks >= maxFinalReadinessBlocks || (stalled && finalReadinessBlocks >= 2) {
					// A4 交接块第三挂点：readiness 拒绝的回合同样以未竟工作
					// 收尾——回执折叠给下一轮「别重做已完成写入」。
					a.captureInterruptedRecovery()
					return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), fmt.Errorf("final-answer readiness failed %d times: %s", finalReadinessBlocks, reason)
				}
				a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelWarn,
					Text: "final-answer readiness blocked: " + reason})
				a.session.Add(provider.Message{Role: provider.RoleUser, Content: finalReadinessRetryMessage(reason)})
				a.maybeCompact(ctx, usage)
				continue
			}
			if a.steerQueueLen() > 0 {
				continue // more steers pending — another pass
			}
			return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), nil // all gates passed
		}

		// wait for stream() pre-execution goroutines to finish before
		// dispatching the full batch — avoids races and double-execution.
		emptyFinalBlocks = 0 // reset empty-final counter when model calls tools successfully
		// Grace Round guard — if model still calls tools during grace round, exit.
		// Ported from Reasonix to prevent infinite loops under MaxSteps limit.
		if graceRound {
			a.preWG.Wait() // drain pre-exec goroutines started during grace streaming
			// clean up grace-round nudge to prevent leaking to next user turn
			a.session.DropLast() // GA1-06：经锁内方法，勿裸写 Messages
			return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), fmt.Errorf("paused after %d tool-call rounds (agent.max_steps) — the model continued calling tools during the grace round; the work so far is saved. Send another message to continue, or increase max_steps", a.maxSteps)
		}
		a.preWG.Wait()
		results, resultImages := a.executeBatch(ctx, calls)
		// P0-2: deterministic pruning — skip duplicate tool results.
		// only dedup ReadOnly tools — bash/git_commit etc. may produce
		// different results on repeated calls (state changed between calls).
		for i, call := range calls {
			// track writer tool paths for TurnResult（失败或被拦的调用不计：没动成文件
			// 就不是「动过的文件」——子代理失败回执的文件清单据此而立，报了一个其实
			// 没写成的文件会误导主控，2026-11-28 黄甲反馈）
			if !hasToolErrorPrefix(results[i]) {
				switch call.Name {
				case "write_file":
					if p := extractFilePath(call.Name, call.Arguments); p != "" {
						turnFilesCreated = append(turnFilesCreated, p)
					}
				case "edit_file", "move_file":
					if p := extractFilePath(call.Name, call.Arguments); p != "" {
						turnFilesModified = append(turnFilesModified, p)
					}
				}
			}
			// collect tool errors, blocks, and suppressions for TurnResult (max 5):
			// a blocked or suppressed call still fails the turn — Success is true
			// only when the whole turn ran clean (no errors, no blocks, no
			// suppressions). Blocks arrive as plain "blocked:" / "precheck blocked:"
			// prefixed results, suppressions as "suppressed:", execution errors as
			// legacy "error:" / "tool panic:" prefixes.
			// B2 失败即值（2026-11-10）：失败信封 JSON 同样入账（旧口径数不到，
			// 回合摘要漏失败）；入账形态压成一行（compactToolError）防大
			// detail 撑爆摘要。
			if len(turnToolErrors) < 5 && hasToolErrorPrefix(results[i]) {
				turnToolErrors = append(turnToolErrors, compactToolError(results[i]))
			}
			// Skip suppressed calls (already have placeholder result).
			if strings.HasPrefix(results[i], "suppressed:") {
				a.session.Add(provider.Message{
					Role:       provider.RoleTool,
					Content:    results[i],
					Images:     resultImages[i],
					ToolCallID: call.ID,
					Name:       call.Name,
				})
				continue
			}
			// Only dedup read-only tools — writers may legitimately change state
			dedupOK := false
			if t, ok := a.tools.Get(call.Name); ok {
				dedupOK = t.ReadOnly()
				// Read-only for approval does not imply idempotent: todo_write
				// persists host state, and its count-only ack can repeat across
				// different lists. Never deduplicate declared cache mutators.
				if _, mutatesCache := t.(tool.CachePathResolver); mutatesCache {
					dedupOK = false
				}
			}
			if dedupOK {
				// Hash the complete result, not its first 64 bytes. Domain readers
				// often share the same metadata prefix while the chapter/todo body
				// changes; prefix-only dedup used to replay stale content.
				sum := sha256.Sum256([]byte(results[i]))
				dk := call.Name + "|" + call.Arguments + "|" + fmt.Sprintf("%x", sum[:])
				if a.dedupHashes == nil {
					a.dedupHashes = make(map[string]bool)
				}
				if a.dedupHashes[dk] {
					results[i] = cachedResultMarker(call.Name, results[i])
					resultImages[i] = nil // 缓存命中只回提示文本，旧截图不再随行（防过期帧回灌）
				} else {
					a.dedupHashes[dk] = true
				}
			}
			a.session.Add(provider.Message{
				Role:       provider.RoleTool,
				Content:    results[i],
				Images:     resultImages[i],
				ToolCallID: call.ID,
				Name:       call.Name,
			})
		}

		// advance canonical todo state for successful complete_step calls
		// B2：失败信封同样不得推进（旧前缀口径数不到信封失败，失败调用曾照推）。
		for i, call := range calls {
			if call.Name == "complete_step" && !hasToolErrorPrefix(results[i]) {
				step := extractStepFromArgs(call.Arguments)
				if step != "" {
					a.advanceCanonicalTodo(step)
				}
			}
		}

		// P0-3: mid-turn steer — detect error patterns and inject corrective hints.
		if a.shouldMidTurnSteer(calls, results) {
			continue // steer injected, skip compaction and continue loop
		}

		// bg start-kill cycle — detect repeated background job start→kill
		// without reading output, inject corrective nudge after 3 cycles.
		if a.checkBgStartKillCycle() {
			continue
		}

		// repeat-detection — inject nudge after 3 same-tool calls
		if a.detectRepeatedSteps(calls) {
			continue // nudge injected, skip compaction and continue loop
		}

		// 刀2（Reasonix 裁决蒸馏）：同签名写工具成功循环 advisory——硬阻断
		// 已退役，真实结果照落会话，越线时注入一次性提醒换思路。
		if a.advisoryRepeatSuccess() {
			continue // advisory injected, skip compaction and continue loop
		}

		// Grace Round — when maxSteps is reached, give one extra final turn.
		// step is always >= 0 here (the recovery path clamps step-- at 0), so
		// this boundary fires at most once per turn and never from a negative
		// step — no extra round beyond maxSteps + 1 (one grace).
		if a.maxSteps > 0 && step+1 >= a.maxSteps && !graceRound {
			graceRound = true
			nudge := "Do not call any more tools — your tool-call round limit (agent.max_steps) has been reached. Instead, synthesize a final answer from all the work already completed: summarize what was accomplished, what remains to be done, and any decisions the user should make."
			a.session.Add(provider.Message{
				Role:    provider.RoleUser,
				Content: nudge,
			})
			continue
		}

		// no mid-turn compaction — cache grows monotonically within each turn
	}
	// Only reached when a positive maxSteps guard is configured. The work so far
	// is already in the session, so the user can just send another message to pick
	// up where it left off.
	return buildTurnResult(turnFilesCreated, turnFilesModified, turnToolErrors, turnLastSummary), fmt.Errorf("paused after %d tool-call rounds (agent.max_steps)", a.maxSteps)
}

// persistInterruptedCalls 在回合异常终止（终态流错误/预算阻断）时为已收到
// 但未派发的工具调用补齐结果行（v4.379 刀2，dsh 中断流结构化块保全蒸馏）。
// assistant(tool_calls) 后面必须有 tool 结果——否则下次请求是非法历史形态
// （provider 拒绝），这正是此前「只存文本不存 calls」的根因。结果两路：
// 流式预执行（只读工具在 ChunkToolCall 即开跑）有真实结果用真实；其余合成
// 「已收到未执行」占位（与 executeBatch 的 correspondence guard 同纪律）。
// ToolResult 事件照发，前端半开的工具卡片得以收口。调用方已 preWG.Wait()。
func (a *AgentRunner) persistInterruptedCalls(calls []provider.ToolCall, reason string) {
	if len(calls) == 0 {
		return
	}
	a.preMu.Lock()
	pre := a.preOutcomes
	a.preOutcomes = make(map[string]toolOutcome)
	a.preMu.Unlock()
	for _, c := range calls {
		out, ok := pre[c.ID]
		if !ok {
			// 与正常路径同约定：会话里的 tool 结果一律是信封 JSON。
			// D3：未执行=零效应可重发，结构化（subcode+effect none）。
			env := tool.WrapFailure(&tool.Failure{
				Code:        tool.CodeExecError,
				Subcode:     "NOT_EXECUTED",
				Err:         fmt.Errorf("stream interrupted: this call was received but not executed (%s); re-issue it if still needed", reason),
				Retryable:   true,
				EffectState: tool.EffectNone,
				NextAction:  "未执行零副作用：按需重发原调用",
			}, "stream interrupted: this call was received but not executed ("+reason+"); re-issue it if still needed",
				map[string]any{"tool": c.Name})
			out = toolOutcome{output: env, errMsg: "not executed: " + reason}
		}
		a.session.Add(provider.Message{
			Role:       provider.RoleTool,
			Content:    out.output,
			Images:     out.images,
			ToolCallID: c.ID,
			Name:       c.Name,
		})
		if t, tok := a.tools.Get(c.Name); tok {
			a.sink.Emit(event.Event{Kind: event.ToolResult, Turn: a.turnNow(), Tool: event.Tool{
				ID:          c.ID,
				Name:        c.Name,
				Args:        c.Arguments,
				Output:      out.output,
				Err:         out.errMsg,
				Recoverable: out.recoverable,
				ReadOnly:    t.ReadOnly(),
				Sources:     successfulToolSources(c.Name, c.Arguments, out.output, out.errMsg),
				Model:       a.modelNow(),
			}})
			// P7 观测：pre-exec 路径与批量路径同口径记账。
			telemetry.Default().Record("tool_result",
				map[string]string{"name": c.Name, "ok": boolTag(out.errMsg == "")},
				float64(out.durMS))
		}
	}
}

// flushJournal 回合收尾：把本回合 work 空间的变更证据卡写入 Journal
// （JSONL 追加 + 导出 markdown 投影）。play 回合不落盘（设计红线：
// 乐园是创作空间，不做审计）。journalDir 为空（未启用）时静默跳过。
func (a *AgentRunner) flushJournal() {
	if a.journalDir == "" {
		return
	}
	recs := a.changes.Records()
	if len(recs) == 0 {
		return
	}
	// 红线：只落 work；play 回合即使有写盘工具调用也整体丢弃。
	if a.session.Space() != "work" {
		return
	}
	st, err := evidence.OpenJournal(a.journalDir)
	if err != nil {
		return
	}
	now := time.Now().UnixMilli()
	for i := range recs {
		recs[i].Space = "work"
		recs[i].SessionID = a.sessionID
		recs[i].Turn = int(a.turnSeq.Load())
		recs[i].At = now
		if recs[i].ID == "" {
			recs[i].ID = fmt.Sprintf("%s-%d-%d", a.sessionID, a.turnSeq.Load(), i)
		}
		if err := st.Append(recs[i]); err != nil {
			continue // 单卡失败不阻断回合（证据链尽力而为）
		}
	}
	// markdown 投影：<journalDir>/../exports/journal/<session>/turn-<n>.md
	// 失败 warn 留痕（2026-09-19 审计）：导出目录被占用/磁盘满时 JSONL 证据链
	// 仍在（Append 已成功），但投影静默缺失让人以为导出通道坏了也没人知道。
	exportsJournalDir := filepath.Join(filepath.Dir(a.journalDir), "exports", "journal")
	if _, err := st.WriteTurnMarkdown(exportsJournalDir, a.sessionID, int(a.turnSeq.Load()), recs); err != nil {
		slog.Warn("journal turn markdown 投影失败", "session", a.sessionID, "turn", a.turnSeq.Load(), "error", err)
	}
}

// buildTurnResult assembles a TurnResult from per-turn tracking variables.
// Used by runDirect at every return point so callers get partial results
// even when the turn ends with an error.
func buildTurnResult(created []string, modified []string, errors []string, summary string) *TurnResult {
	return &TurnResult{
		FilesCreated:  uniqFiles(created),
		FilesModified: uniqFiles(modified),
		Summary:       summary,
		Success:       len(errors) == 0,
		Errors:        errors,
	}
}

func uniqFiles(files []string) []string {
	seen := make(map[string]bool, len(files))
	uniq := make([]string, 0, len(files))
	for _, f := range files {
		if !seen[f] {
			seen[f] = true
			uniq = append(uniq, f)
		}
	}
	return uniq
}

// emptyFinalRetryBackoffDefault 空终答重试退避基数（Run 内变量可测试覆盖）。
const emptyFinalRetryBackoffDefault = 2 * time.Second
