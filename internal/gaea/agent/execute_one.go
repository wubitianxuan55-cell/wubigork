package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gaea/gaea/internal/gaea/event"
	"github.com/gaea/gaea/internal/gaea/evidence"
	"github.com/gaea/gaea/internal/gaea/jobs"
	"github.com/gaea/gaea/internal/gaea/mnemo"
	"github.com/gaea/gaea/internal/gaea/provider"
	"github.com/gaea/gaea/internal/gaea/spill"
	"github.com/gaea/gaea/internal/gaea/tool"
)

// executeOneTimed 包装 executeOne 补执行耗时（P7 观测：工具 p95 数据源；
// 含闸门/缓存命中等前置判定——它们也是「这次调用花了多久」的一部分）。
// W0 多模态旁路：每次调用注入一个图片收集器，调用后随 outcome 带回
// （工具经 tool.ImageSinkFromContext(ctx) 登记；不登记=无图=零影响）。
func (a *AgentRunner) executeOneTimed(ctx context.Context, call provider.ToolCall) toolOutcome {
	start := time.Now()
	sink := &tool.ImageSink{}
	out := a.executeOne(tool.WithImageSink(ctx, sink), call)
	out.images = sink.Paths()
	out.durMS = time.Since(start).Milliseconds()
	return out
}

func (a *AgentRunner) executeOne(ctx context.Context, call provider.ToolCall) toolOutcome {
	t, ok := a.tools.Get(call.Name)
	if !ok {
		return toolOutcome{
			output: tool.WrapError(tool.CodeUnknownTool, fmt.Sprintf("unknown tool %q", call.Name), nil),
			errMsg: fmt.Sprintf("unknown tool %q", call.Name),
		}
	}
	// A2 动态工具目录（dsh-ops 蒸馏 2026-11-10）：目录开启时，未进 schema 面
	// 的工具软拒——模型没拿到过它的 schema（参数形状无据），凭名字猜调用
	// 应被引导到 discover_tools 而非盲执行。可见性≠授权的反面闸。
	if !a.toolActive(call.Name) {
		msg := fmt.Sprintf("tool %q 未激活（不在当前会话工具面）", call.Name)
		env := tool.WrapFailure(&tool.Failure{
			Code:        tool.CodeValidationError,
			Subcode:     "TOOL_NOT_ACTIVATED",
			Err:         fmt.Errorf("%s", msg),
			EffectState: tool.EffectNone,
			NextAction:  "用 discover_tools 按关键词查找并激活（下一模型步生效）；权限/审批闸照常",
		}, msg, map[string]any{"tool": call.Name})
		return toolOutcome{output: env, errMsg: msg}
	}

	// V10.13 → v4.376: 成功循环检测降级 advisory — 硬阻断已退役（上游
	// reasonix 裁决：实测硬阻断误伤多于收益），计数照记、提醒走批后的
	// advisoryRepeatSuccess，真实工具结果不再被 blocked 替换。

	// Centralised pre-execution checks via the ToolDispatcher (production path).
	// When dispatcher is nil (test/benchmark paths), gate/hooks are
	// checked inline — preserving backward compatibility with existing tests.
	// checked inline — preserving backward compatibility with existing tests.
	if a.dispatcher != nil {
		cr := a.dispatcher.Check(ctx, call.Name, json.RawMessage(call.Arguments), t.ReadOnly())
		if !cr.Allowed {
			return toolOutcome{
				output:  cr.Reason,
				blocked: cr.Blocked,
				errMsg:  cr.Reason,
			}
		}
	} else {
		if a.hooks != nil {
			allow, modifiedArgs, reason := a.hooks.PermissionRequest(ctx, call.Name, json.RawMessage(call.Arguments))
			if !allow {
				return toolOutcome{
					output:  "blocked by PermissionRequest hook: " + reason,
					blocked: true,
					errMsg:  "blocked by PermissionRequest hook",
				}
			}
			if len(modifiedArgs) > 0 {
				call.Arguments = string(modifiedArgs)
			}
		}
		// Audit P1: load the gate once, atomically — the controller may swap
		// it mid-turn (SetPermLevel) while this goroutine runs, so a plain
		// field read could tear. One Load yields one whole gate (old or new).
		if gw := a.gate.Load(); gw != nil {
			allow, reason, err := gw.g.Check(ctx, call.Name, json.RawMessage(call.Arguments), t.ReadOnly())
			if err != nil {
				return toolOutcome{
					output:  fmt.Sprintf("blocked: %s (%v)", reason, err),
					blocked: true,
					errMsg:  fmt.Sprintf("blocked: %v", err),
				}
			}
			if !allow {
				return toolOutcome{
					output:  "blocked: " + reason,
					blocked: true,
					errMsg:  "blocked by permission policy",
				}
			}
		}
		if a.hooks != nil {
			if block, msg := a.hooks.PreToolUse(ctx, call.Name, json.RawMessage(call.Arguments)); block {
				if msg == "" {
					msg = "blocked by a PreToolUse hook"
				}
				return toolOutcome{
					output:  "blocked: " + msg,
					blocked: true,
					errMsg:  "blocked by PreToolUse hook",
				}
			}
		}
	}
	if err := a.checkToolAccess(ctx, t, json.RawMessage(call.Arguments)); err != nil {
		return toolOutcome{
			output:  "blocked: " + err.Error(),
			blocked: true,
			errMsg:  "blocked by path access policy",
		}
	}
	// Phase 1 DSpark: 确定性预检查 — 在文件编辑工具实际执行前，
	// 验证 old_string / anchor 是否存在于目标文件中。
	// 预检查命中时返回诊断消息，阻止必然失败的操作，节省一整轮 API 调用。
	// 缓存安全: 纯运行时判断，返回内容作为本轮新 tool_result 追加在末尾。
	if msg := a.precheckToolFor(t, call.Name, json.RawMessage(call.Arguments)); msg != "" {
		return toolOutcome{
			output:  msg,
			blocked: true,
			errMsg:  msg,
		}
	}
	// V10.28: stale anchor 守卫 — 同一轮内已编辑的文件必须先 read_file 才能再编辑
	if !t.ReadOnly() && isFileWriter(call.Name) {
		// move_file 豁免（2026-11-25 铜陵反馈 #8）：move 不改内容、没有编辑锚点，
		// 「本回合脚本 cp 覆盖临时件 → move_file 落正式名」恰是合规落盘的推荐
		// 流程——stale 闸拦它纯属惩罚（实测换文件名绕行，留下一堆 .tmp 副本）。
		if call.Name != "move_file" {
			// 路径取工具自己的解析结果（相对路径 → 工作区内的绝对路径），见
			// staleGuardPaths：拿原始串按进程 cwd 读，锚点豁免在正式环境从未生效。
			if paths := staleGuardPaths(t, call.Name, call.Arguments); len(paths) > 0 {
				path := paths[0]
				// 刀2（Reasonix fileops observation 蒸馏）：跨轮外部修改检测——
				// 模型观察过的版本与磁盘当前版本不一致即拦，防静默覆盖外部修改。
				// edit_file 的锚点仍锚在当前磁盘内容上时放行：定点替换不动别处，
				// 外部改动原样保留（口径与同回合闸的锚点豁免一致）。
				if msg := a.checkFileStale(path); msg != "" && !sameTurnEditAnchorFresh(call.Name, call.Arguments, path) {
					return toolOutcome{output: msg, blocked: true, errMsg: msg}
				}
				// turnMu guards the per-turn stale maps against the other executeOne
				// goroutines running this batch (audit P0 race fix). Only the map
				// reads happen under the lock; the message is built outside it.
				a.turnMu.Lock()
				written := a.staleWrittenFiles != nil && a.staleWrittenFiles[path]
				read := a.staleReadFiles != nil && a.staleReadFiles[path]
				a.turnMu.Unlock()
				// D2（2026-11-20 缺陷清单）：write_file 显式 overwrite:true 豁免同
				// 回合迭代闸——整篇重写不需要旧内容锚点，强迫重读 48KB 文件是纯
				// 惩罚（实测被拦 3 次，绕行产物=目录里 _v1/_v2/_v3 冗余堆）。跨轮
				// 外部修改检测（checkFileStale）不豁免——stale 的本意是防外部改动。
				// P2-10（2026-11-21 沿江反馈）：edit_file 的 old_string 仍锚在当前
				// 磁盘内容上时同样放行——文件是本回合自己写的（内容是新鲜的，不是
				// stale），改一行却要重读 370KB 整篇是纯惩罚（实测被拒 6 次）。锚点
				// 失配时仍拦（那才是闸的本意）。
				// fb 批 P2-5（2026-12-10 图文 50 章实弹）：write_file 同回合二次写入
				// 一律放行——本闸 map 是每 Agent 一份，written 必为「自己本回合写的」，
				// 先初始化后整篇替换（如 时间线.md）是合法工作流；外部改动由跨轮
				// checkFileStale 独立把守，overwrite 参数退役为兼容形参。同批次并行
				// 双写同路径=后到者胜（与 overwrite 直通同暴露面，工具纪律约束）。
				if written && !read &&
					call.Name != "write_file" &&
					!sameTurnEditAnchorFresh(call.Name, call.Arguments, path) {
					msg := fmt.Sprintf("blocked: [stale content] %q was already modified this turn. "+
						"要局部修改：先 read_file（可用 offset+limit 只读目标段，行号用 grep 定位）再 edit_file（old_string 仍匹配当前内容时会自动放行）；整篇替换走 write_file（同回合自写已放行，跨轮外部修改另有闸）。原提示：Re-read it with read_file first so your edit anchors (old_string/anchors) match the current file content.", path)
					return toolOutcome{output: msg, blocked: true, errMsg: msg}
				}
			}
		}
	}
	// V4.2: tool result cache — avoid redundant disk IO for repeat file reads.
	// Use the tool's resolved read target (absolute for workspace-bound tools)
	// so cache invalidation and reads agree even when the model passes a relative
	// path.
	readPath := ""
	var readArgs struct {
		Path   string `json:"path"`
		Offset int    `json:"offset"`
		Limit  int    `json:"limit"`
	}
	if call.Name == "read_file" &&
		json.Unmarshal(json.RawMessage(call.Arguments), &readArgs) == nil &&
		readArgs.Path != "" {
		if rt, ok := t.(tool.ReadTargeter); ok {
			if target, ok := rt.ReadTarget(json.RawMessage(call.Arguments)); ok {
				readPath = target
			}
		}
		if readPath != "" && a.tc != nil {
			if cached, ok := a.tc.Get(readPath, readArgs.Offset, readArgs.Limit); ok {
				return toolOutcome{output: cached}
			}
		}
	}

	cctx := withCallContext(ctx, call.ID, a.sink, a.asker)
	// request_permission：把交互式 PermissionRequester 盖章到工具 ctx（与
	// asker 同纪律——SetPermissionRequester 在回合启动前注入，nil 不盖章，
	// headless 运行保持「无交互用户」语义）。
	cctx = WithPermissionRequester(cctx, a.permReq)
	// plan gate：计划模式闸盖章（exit_plan_mode 经 PlanGateFromContext 读取；
	// 与 asker 同位同纪律，runner 恒实现故不判空）。
	cctx = WithPlanGate(cctx, a)
	if a.evidence != nil {
		// strictVerify 默认为 false（由 NewLedger 设定）。Plan Mode 下由外部
		// 显式设为 true 后保留，不在每轮工具调用时重置。
		cctx = evidence.WithLedger(cctx, a.evidence)
	}
	// v4.1 证据链：把变更台账盖章进工具 ctx（与 WithLedger 同位注入）——
	// 写盘工具（edit_file/write_file/move_file）成功后经 evidence.RecordChange 上报。
	cctx = evidence.WithChanges(cctx, a.changes)
	if a.jobs != nil {
		cctx = jobs.WithManager(cctx, a.jobs)
	}
	if a.memQueue != nil {
		cctx = mnemo.WithQueue(cctx, a.memQueue)
	}
	// 记忆工具（remember / memory_search）自 2026-11-29 起直接绑定本引擎的记忆
	// 会话，归属由会话自带，不再经 ctx 盖空间章。
	// v4.379 spill 泄洪库盖章（read_spill 工具经 ctx 取库，与 jobs/queue 同注入点）。
	cctx = spill.WithStore(cctx, a.spill)
	// send_message 通道（dsh 蒸馏 2026-11）：执行器自盖章，嵌套工具（task）
	// 派生的子代理凭此把中期回报投进宿主 steer 队列。
	cctx = WithRunner(cctx, a)
	var result string
	var err error
	if ct, ok := t.(tool.ContextualTool); ok {
		// Messages 取快照（锁内拷贝头）：本函数也会跑在只读工具的预执行协程里
		// （agent_stream.go），而主流在流结束后先 maybeCompact / session.Add、
		// 后才 preWG.Wait()——裸读 a.session.Messages 的切片头与那两把写并发
		// （2026-12-06 审计 GA1-01）。快照顺带坐实 ToolContext 的「只读」约定。
		tc := tool.ToolContext{
			SessionID:  a.sessionID,
			AgentName:  "agent",
			ToolCallID: call.ID,
			Messages:   a.session.Snapshot(),
		}
		result, err = ct.ExecuteWithContext(cctx, tc, json.RawMessage(call.Arguments))
	} else {
		result, err = t.Execute(cctx, json.RawMessage(call.Arguments))
	}

	// Cache invalidation happens for every declared writer, including domain
	// writers (wenxue_*) and read-only tools with host-side persistence
	// (todo_write). A failed/unknown-effect call also invalidates conservatively.
	a.invalidateToolReadCache(t, json.RawMessage(call.Arguments))

	// V4.2: cache successful file reads.
	if a.tc != nil {
		if call.Name == "read_file" && err == nil && readPath != "" {
			a.tc.Set(readPath, readArgs.Offset, readArgs.Limit, result)
		}
	}

	// 刀2（Reasonix fileops observation 蒸馏）：版本观察记账——真实磁盘读
	// 成功后记录指纹（缓存命中早退不经过这里，不假装观察过）；写成功后刷新
	// 指纹（后续编辑站在自己刚写的内容上，自身写入不算「外部修改」）。
	if err == nil {
		switch {
		case call.Name == "read_file":
			if paths := staleGuardPaths(t, call.Name, call.Arguments); len(paths) > 0 {
				a.observeFile(paths[0])
			}
		case isFileWriter(call.Name):
			if paths := staleGuardPaths(t, call.Name, call.Arguments); len(paths) > 0 {
				a.observeFile(paths[0])
			}
		}
	}

	// V3.2 的 auditFunc 钩子已退役（B5 归因，2026-11-17）：全仓零消费方、
	// 签名缺 call_id/回合号/模型名，且第二参从落地起恒为空串。工具审计的
	// 真账本=会话日志（ToolDispatch/ToolResult 带 ID+Turn+Model 盖戳）。

	if a.evidence != nil {
		if call.Name == "complete_step" {
			if err == nil {
				a.evidence.Record(evidence.ReceiptFromToolCall(call.Name, json.RawMessage(call.Arguments), true, t.ReadOnly()))
			}
		} else {
			a.evidence.Record(evidence.ReceiptFromToolCall(call.Name, json.RawMessage(call.Arguments), err == nil, t.ReadOnly()))
		}
	}
	// P1-7 进度可见性（2026-11-21 沿江反馈：并行子代理只有 [running]+updated Ns
	// ago，主控全盲只能 sleep 轮询）：子代理上下文的每次工具调用回写 lastAction
	// 进 meta 侧车——subagent_list 立即可见「正在做什么」，fire-and-forget。
	if progressSink != nil {
		if ref := SubagentRefFromContext(cctx); ref != "" {
			action := call.Name
			if p := extractFilePath(call.Name, call.Arguments); p != "" {
				action += " " + filepath.Base(p)
			}
			if err != nil {
				action += "（失败）"
			}
			progressSink(ref, action)
		}
	}
	// PostToolUse hooks observe the result (they can't block); fired whether the
	// call succeeded or errored, since the tool did run.
	if a.hooks != nil {
		a.hooks.PostToolUse(ctx, call.Name, json.RawMessage(call.Arguments), result)
	}
	if err != nil {
		// Errors from tool execution are agent-recoverable (bad args, wrong file,
		// command failed) — the model can fix them on the next turn. Errors from
		// unknown-tool / blocked / panic are NOT recoverable.
		recoverable := true
		detail := strings.TrimSpace(result)
		// V10.13: 参数非法 JSON 时附带工具 schema，帮助模型一次修正。
		// 移植自 Reasonix malformed-args schema echo。
		if !json.Valid([]byte(call.Arguments)) {
			// 截断可见化（fb-wenxue-1210 #2）：残缺 JSON 最常见根因是输出
			// token 上限把长参数截断（流式拼接半截照常下发）——点名根因与
			// 改法，模型一次修正；原样重发大概率再次截断。
			detail = strings.TrimRight(detail, "\n") +
				"\n参数不是合法 JSON——最常见根因：输出 token 上限把长参数截断。改小单次载荷后重发：长文分段写（先 write_file 前半、再用 edit_file 补后半）或精简内容；不要原样重发。" +
				"\nThe arguments were not valid JSON. Re-emit them exactly per this schema:\n" + string(t.Schema())
		}
		// B2 失败即值（dsh-ops 蒸馏 2026-11-10）：结构化 Failure 按字段渲染
		// 信封；未结构化错误按副作用账本默认分类（D3 精确化：原子 rename
		// 收尾的写族失败=目标未动→none；原地写/命令族=unknown）。
		var env string
		if f, isF := tool.AsFailure(err); isF {
			bdetail, _ := budgetPayloadForEnvelope(detail)
			data := map[string]any{"tool": call.Name, "detail": bdetail}
			if f.HasExitCode {
				data["exit_code"] = f.ExitCode
			}
			env = tool.WrapFailure(f, firstLine(err.Error()), data)
		} else {
			bdetail, _ := budgetPayloadForEnvelope(detail)
			env = tool.WrapFailure(&tool.Failure{
				Code:        tool.CodeExecError,
				Err:         err,
				Retryable:   true,
				EffectState: defaultEffectForTool(call.Name),
			}, firstLine(err.Error()), map[string]any{"tool": call.Name, "detail": bdetail})
		}
		body, truncMsg := truncateToolOutput(env)
		return toolOutcome{output: body, errMsg: firstLine(err.Error()), recoverable: recoverable, truncated: truncMsg != "", truncMsg: truncMsg}
	}
	// V10.13: 记录成功签名用于循环检测
	a.recordRepeatSuccess(call, t)
	// V10.27: 追踪后台任务启停模式，用于检测 start-kill 循环
	// turnMu guards the bg flags/streak — sibling executeOne goroutines in the
	// same batch and the run loop's checkBgStartKillCycle touch them too
	// (audit P0 race fix).
	a.turnMu.Lock()
	switch call.Name {
	case "bash":
		var bp struct {
			RunInBackground bool `json:"run_in_background"`
		}
		if json.Unmarshal([]byte(call.Arguments), &bp) == nil && bp.RunInBackground {
			a.bgJobStartedThisTurn = true
		} else {
			// 前台 bash — 证明模型愿意等结果，重置循环计数
			a.bgStartKillStreak = 0
		}
	case "bash_output", "wait":
		a.bgOutputReadThisTurn = true
		a.bgStartKillStreak = 0 // 读取了输出 — 正常使用模式
	case "kill_shell":
		a.bgJobKilledThisTurn = true
	}
	a.turnMu.Unlock()
	// V10.28: 追踪 stale anchor — 记录本轮成功的读写操作
	// Locked: the lazy map init + writes race with the other executeOne
	// goroutines of this batch (audit P0 — "concurrent map writes" crash).
	a.turnMu.Lock()
	if paths := staleGuardPaths(t, call.Name, call.Arguments); len(paths) > 0 {
		// 记账键与闸的查找键同源：工具解析后的路径（相对/绝对写法指向同一个文件）。
		path := paths[len(paths)-1]
		if call.Name != "move_file" {
			path = paths[0]
		}
		if t.ReadOnly() && call.Name == "read_file" {
			if a.staleReadFiles == nil {
				a.staleReadFiles = make(map[string]bool)
			}
			a.staleReadFiles[path] = true
			if a.staleWrittenFiles != nil {
				delete(a.staleWrittenFiles, path) // 刷新后重置
			}
		} else if !t.ReadOnly() && isFileWriter(call.Name) {
			if a.staleWrittenFiles == nil {
				a.staleWrittenFiles = make(map[string]bool)
			}
			a.staleWrittenFiles[path] = true
		}
	}
	a.turnMu.Unlock()
	// A foreground `task` sub-agent just finished — its result is the final answer.
	if a.hooks != nil && call.Name == "task" && !isBackgroundTaskCall(call.Arguments) {
		a.hooks.SubagentStop(ctx, result)
	}
	// B2 失败即值：内层失败信封塌缩（dsh-ops 蒸馏 2026-11-10）。工具在成功
	// 通道返回整串失败信封（browser 族 validation、图表族缺数据）时，旧口径
	// 再包 ok:true 外壳=「成功包着失败」的不诚实呈现。（bash json 模式非零
	// 退出自 D3 起改走错误通道，不再依赖塌缩。）仅整串解析命中才塌缩（code
	// 非空且非 ok），不做子串猜测；既有记账在塌缩前完成，零行为变化。
	if inner, isEnv := tool.ParseEnvelope(result); isEnv && !inner.OK && inner.Code != "" && inner.Code != tool.CodeOK {
		if m, isMap := inner.Data.(map[string]any); isMap {
			m["tool"] = call.Name
		} else if inner.Data == nil {
			inner.Data = map[string]any{"tool": call.Name}
		}
		msg := inner.Error
		if msg == "" {
			msg = inner.Code
		}
		body, truncMsg := truncateToolOutput(tool.MarshalEnvelope(inner))
		return toolOutcome{output: body, errMsg: firstLine(msg), truncated: truncMsg != "", truncMsg: truncMsg}
	}
	// 刀1（v4.379，dsh spill-policy 蒸馏）：泄洪捕获必须在 SmartCompress 之前
	// ——按工具压缩与全局截断都会销毁中段，泄洪保的是原文；预览仍交给既有
	// 压缩管线。best-effort：库关着/工具豁免/不足阈值/超限拒收一律返回 ""
	// 零影响，泄洪失败绝不把成功调用变错误或藏掉内联结果。
	rawBytes := len(result)
	spillID := ""
	if a.spill != nil && spillCandidate(call.Name) && rawBytes >= spillMinBytes {
		spillID = a.spill.Save(call.Name, result)
	}
	result = SmartCompress(call.Name, result)
	if spillID != "" {
		// locator 前置：单行 JSON 信封被字节帽头部截断、多行结果 head+tail
		// 两种形态下头部都必保（见 spillNotice 注释的生存性结论）。
		result = spillNotice(spillID, rawBytes) + "\n" + result
	}
	// D1：payload 层转义感知预算（序列化前）——信封恒完整合法 JSON，
	// 下方 truncateToolOutput 退化为 backstop；截断事实由预算层传回。
	result, budgetNotice := budgetPayloadForEnvelope(result)
	env := tool.WrapResult(tool.CodeOK, map[string]any{"tool": call.Name, "result": result})
	body, truncMsg := truncateToolOutput(env)
	return toolOutcome{output: body, truncated: budgetNotice != "" || truncMsg != "", truncMsg: firstNonEmpty(budgetNotice, truncMsg)}
}

// isBackgroundTaskCall reports whether a `task` call set run_in_background.
func isBackgroundTaskCall(args string) bool {
	var p struct {
		RunInBackground bool `json:"run_in_background"`
	}
	_ = json.Unmarshal([]byte(args), &p)
	return p.RunInBackground
}

// defaultEffectForTool 未结构化错误的默认副作用分类（D3 精确化，dsh-ops
// 蒸馏 2026-11-10；D4 更新）。原子性依据（盘查实证）：
//   - edit_file/multi_edit/edit_lines 走 fileutil.AtomicWrite / ooxml 同款
//     ——rename 收尾，失败即目标未动 → none；
//   - write_file 自 D4 起同走 atomicWriteEncoded（半写债收口）→ none；
//   - docx_apply/pptx_apply 走 ooxml.WriteAtomic（rename 收尾；docx_accept
//     2026-11-25 起是 docx_apply 的 accept:true 写法，同一落盘路径），
//     xlsx_apply 走 xlsxedit.saveAtomic（同目录临时文件+RenameWithRetry，
//     2026-11-19 A 案）——同为 rename 收尾，失败即目标未动 → none
//     （xlsx_apply 的预览失败已降级不报错；占用 A/B 实测 clean-fail）；
//   - move_file copy+remove 有中途态（删源失败有专门 applied 站点）→ unknown；
//   - bash/生成导出族（format_convert/chart_gen/diagram_gen/office_generate）
//     效果不可静态推断 → unknown；只读族 → none。
func defaultEffectForTool(name string) string {
	switch name {
	case "edit_file", "write_file",
		"docx_apply", "pptx_apply", "xlsx_apply":
		return tool.EffectNone
	case "bash", "move_file":
		return tool.EffectUnknown
	default:
		if evidence.IsDeliverableTool(name) {
			return tool.EffectUnknown
		}
		return tool.EffectNone
	}
}

// toolReadOnly reports a tool's ReadOnly classification by name.
func (a *AgentRunner) toolReadOnly(name string) bool {
	t, ok := a.tools.Get(name)
	return ok && t.ReadOnly()
}

// ── V10.13: 成功循环检测 — 移植自 Reasonix ──────────────────────────

// repeatSuccessAllowed 是同一写工具签名触发 advisory 的成功次数阈值。
// 2 次给模型自我修正的空间；第 3 次起提醒（不再阻止执行——v4.376 降级
// 裁决，Distilled from Reasonix repeat-tool-reminder 纯 advisory 立场）。
const repeatSuccessAllowed = 2

// repeatSuccessAdvisory 是同签名写工具第 3 次成功后的批后提醒。合成 user
// 消息（turn 尾，不动缓存稳定前缀），每签名每轮至多一条。
const repeatSuccessAdvisory = "[system] The same write tool call has now succeeded %d times with identical arguments in this turn (tool %q). The writes are real — re-running the identical call again is unlikely to help. Verify the result with a read or test command, change the approach, or explain the blocker in your final answer."

// advisoryRepeatSuccess scans the repeat-success counter for signatures that
// just crossed the threshold and injects one advisory per signature. Returns
// true when a nudge was injected (caller continues the loop). Counting
// happened in executeOne; the injection happens here on the run-loop
// goroutine because session.Add is not goroutine-safe with the batch.
func (a *AgentRunner) advisoryRepeatSuccess() bool {
	type crossed struct {
		name  string
		count int
	}
	var newly []crossed
	a.turnMu.Lock()
	for sig, count := range a.repeatSuccessCounts {
		if count <= repeatSuccessAllowed || a.repeatSuccessNudged[sig] {
			continue
		}
		if a.repeatSuccessNudged == nil {
			a.repeatSuccessNudged = make(map[string]bool)
		}
		a.repeatSuccessNudged[sig] = true
		name := sig
		if i := strings.IndexByte(sig, 0); i >= 0 {
			name = sig[:i]
		}
		newly = append(newly, crossed{name: name, count: count})
	}
	a.turnMu.Unlock()
	if len(newly) == 0 {
		return false
	}
	// 确定性序：多签名同批越线时注入顺序稳定。
	sort.Slice(newly, func(i, j int) bool { return newly[i].name < newly[j].name })
	for _, c := range newly {
		a.session.Add(provider.Message{
			Role:    provider.RoleUser,
			Content: fmt.Sprintf(repeatSuccessAdvisory, c.count, c.name),
		})
		a.sink.Emit(event.Event{Kind: event.Notice, Level: event.LevelInfo,
			Text: fmt.Sprintf("repeat-success advisory: %q succeeded %d times with identical arguments", c.name, c.count)})
	}
	return true
}

// recordRepeatSuccess 记录一次成功的写工具调用，用于循环检测。
// turnMu covers the lazy map init and the increment — executeOne runs in
// parallel goroutines and unsynchronized map access here is a fatal
// "concurrent map writes" crash (audit P0 race fix).
func (a *AgentRunner) recordRepeatSuccess(call provider.ToolCall, t tool.Tool) {
	sig, ok := repeatSuccessSignature(call, t)
	if !ok {
		return
	}
	a.turnMu.Lock()
	if a.repeatSuccessCounts == nil {
		a.repeatSuccessCounts = make(map[string]int)
	}
	a.repeatSuccessCounts[sig]++
	a.turnMu.Unlock()
}

// repeatSuccessSignature 为写工具调用计算可比较的签名。
// 只读工具不参与（不会修改文件状态）；仅对写文件工具和写入型 bash 签名。
func repeatSuccessSignature(call provider.ToolCall, t tool.Tool) (string, bool) {
	if t.ReadOnly() {
		return "", false
	}
	switch call.Name {
	case "write_file", "edit_file", "move_file":
		return call.Name + "\x00" + canonicalToolArgs(call.Arguments), true
	case "bash":
		var p struct {
			Command         string `json:"command"`
			RunInBackground bool   `json:"run_in_background"`
		}
		if err := json.Unmarshal([]byte(call.Arguments), &p); err != nil {
			return "", false
		}
		if p.RunInBackground || !isShellFileWriteCommand(p.Command) {
			return "", false
		}
		return "bash\x00" + normalizeShellCommand(p.Command), true
	default:
		return "", false
	}
}

// canonicalToolArgs 将 JSON 参数规范化为紧凑可比较形式。
func canonicalToolArgs(raw string) string {
	var v any
	if err := json.Unmarshal([]byte(raw), &v); err != nil {
		return strings.TrimSpace(raw)
	}
	b, err := json.Marshal(v)
	if err != nil {
		return strings.TrimSpace(raw)
	}
	var compact bytes.Buffer
	if err := json.Compact(&compact, b); err != nil {
		return string(b)
	}
	return compact.String()
}

// normalizeShellCommand 规范化 shell 命令（合并空白）。
func normalizeShellCommand(command string) string {
	return strings.Join(strings.Fields(command), " ")
}

// isShellFileWriteCommand 判断 shell 命令是否会写入文件。
func isShellFileWriteCommand(command string) bool {
	lower := strings.ToLower(command)
	switch {
	case shellPythonOpenWrites(lower):
		return true
	case strings.Contains(lower, "set-content") || strings.Contains(lower, "add-content") || strings.Contains(lower, "out-file"):
		return true
	case strings.Contains(lower, "sed -i") || strings.Contains(lower, "perl -pi"):
		return true
	case hasShellWriteRedirect(command):
		return true
	default:
		return false
	}
}

// shellPythonOpenWrites 检测 Python open() 调用是否以写模式打开文件。
func shellPythonOpenWrites(lower string) bool {
	if !strings.Contains(lower, "open(") {
		return false
	}
	if strings.Contains(lower, ".write(") {
		return true
	}
	for _, marker := range []string{", 'w", `, "w`, ", 'a", `, "a`, ", 'x", `, "x`, "mode='w", `mode="w`, "mode='a", `mode="a`, "mode='x", `mode="x`} {
		if strings.Contains(lower, marker) {
			return true
		}
	}
	return false
}

// hasShellWriteRedirect 检测 shell 命令是否包含写重定向（> 非 2>）。
func hasShellWriteRedirect(command string) bool {
	var quote rune
	var prev rune
	for _, r := range command {
		if quote != 0 {
			if r == quote {
				quote = 0
			}
			prev = r
			continue
		}
		if r == '\'' || r == '"' {
			quote = r
			prev = r
			continue
		}
		if r == '>' {
			if prev == '2' {
				prev = r
				continue
			}
			return true
		}
		prev = r
	}
	return false
}

// isFileWriter reports whether the tool name targets a specific file for writing.
func isFileWriter(name string) bool {
	switch name {
	case "edit_file", "write_file", "move_file":
		return true
	}
	return false
}

// invalidateToolReadCache invalidates cached reads affected by a tool call.
// CachePathResolver is the precise/domain hook; WritePathResolver is the
// existing write-scope declaration used by built-in and office writers.
func (a *AgentRunner) invalidateToolReadCache(t tool.Tool, args json.RawMessage) {
	if a == nil || a.tc == nil || t == nil {
		return
	}
	var paths []string
	if cp, ok := t.(tool.CachePathResolver); ok {
		paths = cp.CachePaths(args)
	}
	if len(paths) == 0 {
		if wp, ok := t.(tool.WritePathResolver); ok {
			if resolved, err := wp.WritePaths(args); err == nil {
				paths = resolved
			}
		}
	}
	for _, path := range paths {
		if strings.TrimSpace(path) != "" {
			a.tc.InvalidateUnder(path)
		}
	}
}
