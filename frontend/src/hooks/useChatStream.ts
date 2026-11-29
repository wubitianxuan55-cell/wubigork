// ChatPage 拆分产物：plain/persona 统一真实流式发送状态机。
// 原 ChatPage.doSend 的 plain 流订阅（T6-3.1：先订阅后收帧、30s 无帧超时、
// done/error/启动失败终态、卸载收尾）继续保留；绑定模型冷启动使用独立
// 320s 启动窗，runID 到达后才启用 30s 流超时。角色模式共用同一事件协议。
import { useCallback, useEffect, useRef, useState } from 'react'
import { EventsOn } from '../../wailsjs/runtime/runtime'
import { app } from '../gaea/lib/bridge'
import {
  CHAT_ENGINE_START_TIMEOUT_MS, STREAM_HARD_TIMEOUT_MS, STREAM_INACTIVITY_TIMEOUT_MS,
} from '../pages/chat/constants'
import { nextMsgKey, nowStr } from '../pages/chat/utils'
import { describeChatError } from '../pages/chat/chatErrors'
import type { ChatMsg } from '../pages/chat/types'
import type { AnsweredByInfo } from '../components/chat/AnsweredByLine'

/** chat-stream:<runID> 事件的动态载荷（最小消费面） */
interface ChatStreamPayload {
  type?: string
  content?: string
  reply?: string
  reasoning?: string
  error?: string
  /** B1：错误结构化码（Go classifyChatStreamError），未命中缺省 → 前端回落原文 */
  code?: string
  /** v4.15 可选：实际回答的引擎/模型/来源/费用；旧事件无此字段 → 静默跳过 */
  answered_by?: AnsweredByInfo
  /** 角色流完成帧附带的会话状态（plain 流不携带） */
  emotion?: string
  aff?: number
  aro?: number
  /** 搜索回合的最小进度/终态摘要 */
  phase?: string
  round?: number
  search?: number
  query?: string
  search_state?: string
  searches?: number
  search_rounds?: number
  degraded_reason?: string
  sources?: number
  elapsed_ms?: number
  search_summary?: Record<string, unknown>
  /** 模型经 remember 提出的记忆（预填便签，用户存下才落库）；没有就不带 */
  memory_requests?: unknown
}

export interface UseChatStreamOptions {
  updateMessage: (key: string, patch: Partial<ChatMsg>) => void
  setMessages: React.Dispatch<React.SetStateAction<ChatMsg[]>>
  // G2：草稿表派生后，ChatPage 的 setInput 收窄为值语义（hook 内仅 setInput('') 清空）
  setInput: (v: string) => void
  setEmotion: (v: string) => void
  setAff: (v: number) => void
  setAro: (v: number) => void
  finalizeTopicAfterSend: (topicId: string, firstUserText: string) => Promise<void>
  /** A 批分支轮（编辑提问/重生成）终态后重载话题（db 权威回填 bt/兄弟版本） */
  reloadAfterBranch?: () => Promise<void>
}

export interface ChatSendParams {
  text: string
  mode: string
  active: string
  search: boolean
  thinking: boolean
  force: boolean
  retryKey?: string
  /** A 批编辑提问：挂到该 assistant 行（问题行的 bt.p）下新分支 */
  branchParentMsgID?: number
  /** A 批重生成：在该 question 行下挂新 assistant 版本（不落新 user 行） */
  branchRegenerateOf?: number
}

function describeStreamStatus(payload: ChatStreamPayload): string {
  const query = (payload.query || '').trim()
  const shortQuery = query.length > 60 ? `${query.slice(0, 60)}…` : query
  switch (payload.phase) {
    case 'thinking':
      if (payload.search && payload.search > 0) return '正在基于检索结果整理'
      return payload.round && payload.round > 1 ? `正在进行第 ${payload.round} 轮整理` : '正在理解问题'
    case 'searching':
      return shortQuery ? `正在联网检索：${shortQuery}` : '正在联网检索'
    case 'search_done': {
      const sources = typeof payload.sources === 'number' ? payload.sources : 0
      if (payload.search_state === 'degraded') {
        return sources > 0 ? `主搜索源降级，已找到 ${sources} 个备用来源，正在整理` : '搜索已降级，正在整理'
      }
      if (payload.search_state === 'empty') return '未找到相关结果，正在基于已有知识回答'
      if (payload.search_state === 'all_failed') return '联网搜索不可用，正在基于已有知识回答'
      return sources > 0 ? `已找到 ${sources} 个来源，正在整理` : '检索完成，正在整理'
    }
    case 'finalizing':
      return payload.search && payload.search > 0 ? '检索完成，正在组织最终回答' : '正在组织回答'
    case 'fallback':
      return '搜索工具暂不可用，正在切换到直接回答'
    default:
      return '正在生成'
  }
}

export function useChatStream(opts: UseChatStreamOptions) {
  const { updateMessage, setMessages, setInput, setEmotion, setAff, setAro, finalizeTopicAfterSend, reloadAfterBranch } = opts
  const [sending, setSending] = useState(false)
  const logReloadErr = (err: unknown) => console.error('[chat] 分支轮重载失败', err)
  const [streamKey, setStreamKey] = useState<string | null>(null)
  const [streamText, setStreamText] = useState('')
  // 思考流实时面（2026-11-11）：reasoning 帧此前只进 reasoningAcc 缓冲、done 才整块
  // 落卡——思考期间界面零反馈。镜像 delta 的 rAF 节流模式实时上屏。
  const [streamReasoning, setStreamReasoning] = useState('')
  const [streamStatus, setStreamStatus] = useState('')
  // 终态/超时需要保留已显示的正文；仅靠 streamText state 在异步回调里会读到旧值。
  const streamTextRef = useRef('')
  // 旧接口保留的取消标志（外部切话题/卸载调用取消后端流，新一轮发送复位）。
  const typingCancelRef = useRef(false)
  // 真实流式订阅的清理函数：卸载时取消监听，避免泄漏。
  const streamCleanupRef = useRef<(() => void) | null>(null)
  // T6-3.1：当前流式对话的终态回调（done/error/超时/卸载时调用一次，
  // 保证挂起的流 Promise 必然收尾、finally 必执行、sending 四路径均可复位）。
  const streamFinishRef = useRef<((ok: boolean) => void) | null>(null)

  // 卸载收尾：取消流式订阅 + 收尾挂起的流 Promise（sending 复位路径完整）、
  // 中止模拟打字循环。
  useEffect(() => () => {
    // T6-3.1：卸载时触发流终态回调——挂起的流 Promise 得以 resolve，
    // finally 必执行（组件已卸载，setState 无副作用），不留悬挂计时器/监听。
    streamFinishRef.current?.(false)
    streamFinishRef.current = null
    streamCleanupRef.current?.()
    streamCleanupRef.current = null
    typingCancelRef.current = true
    const rid = activeRunIDRef.current
    activeRunIDRef.current = null
    if (rid) void app.ChatStreamCancel(rid).catch(() => {})
  }, [])

  // P1-5：进行中流式回合的 runID（停止入口用；无流/角色模式为 null）。
  const activeRunIDRef = useRef<string | null>(null)
  const cancelTyping = useCallback(() => {
    typingCancelRef.current = true
    const rid = activeRunIDRef.current
    if (rid) {
      activeRunIDRef.current = null
      void app.ChatStreamCancel(rid).catch(() => {})
    }
  }, [])
  const resetTyping = useCallback(() => { typingCancelRef.current = false }, [])

  const send = useCallback(async (params: ChatSendParams) => {
    const { text, mode, active, search, thinking, force, retryKey, branchParentMsgID, branchRegenerateOf } = params
    const trimmed = text.trim()
    // A 批：重生成不带新文本（问题行早已在库），其余路径仍要求非空
    if ((!trimmed && !branchRegenerateOf) || sending || !active) return
    // T6-3.3：新一轮发送复位模拟打字取消标志（旧循环已被切话题/卸载置 true）
    typingCancelRef.current = false
    activeRunIDRef.current = null
    setInput(''); setSending(true)
    const um: ChatMsg = { key: nextMsgKey(), role: 'user', content: trimmed, createdAt: nowStr() }
    const am: ChatMsg = { key: nextMsgKey(), role: 'assistant', content: '', streaming: true, createdAt: nowStr() }
    setMessages(prev => {
      if (!retryKey) return [...prev, ...(branchRegenerateOf ? [] : [um]), am]
      // 重试：失败消息未落库，其前置用户消息同样未落库，一并移除保持与 DB 一致
      const errIdx = prev.findIndex(m => m.key === retryKey)
      const drop = new Set<string>([retryKey])
      if (errIdx >= 0) {
        const userMsg = prev.slice(0, errIdx).reverse().find(m => m.role === 'user')
        if (userMsg) drop.add(userMsg.key)
      }
      return [...prev.filter(m => !drop.has(m.key)), um, am]
    })
    streamTextRef.current = ''
    setStreamKey(am.key); setStreamText(''); setStreamStatus(''); setStreamReasoning('')

    // 普通对话与角色对话统一走真实流：角色链路此前先等整段返回，再做前端模拟
    // 打字，长回复会额外增加数十秒可见延迟；现在首个模型分片即上屏。
    {
      let unsub: (() => void) | null = null
      let reasoningAcc = ''
      // v4.365 流式节流：每 chunk 一次 setState 使 ChatPage 以 chunk 频率（30~120/s）
      // 全页重渲染+每帧强制 reflow（吸底）。改为 buffer + rAF flush——一帧最多一刷，
      // 最终文本一致（done/error/超时路径 flush 前先取消挂起帧）。
      let deltaBuf = ''
      let deltaRaf = 0
      const cancelPendingDelta = () => {
        if (deltaRaf) { cancelAnimationFrame(deltaRaf); deltaRaf = 0 }
        deltaBuf = ''
      }
      const flushDelta = () => {
        deltaRaf = 0
        if (!deltaBuf) return
        const chunk = deltaBuf
        deltaBuf = ''
        streamTextRef.current += chunk
        setStreamText(prev => prev + chunk)
      }
      let reasoningBuf = ''
      let reasoningRaf = 0
      const cancelPendingReasoning = () => {
        if (reasoningRaf) { cancelAnimationFrame(reasoningRaf); reasoningRaf = 0 }
        reasoningBuf = ''
      }
      const flushReasoning = () => {
        reasoningRaf = 0
        if (!reasoningBuf) return
        const chunk = reasoningBuf
        reasoningBuf = ''
        setStreamReasoning(prev => prev + chunk)
      }
      const resetStreamReasoning = () => { cancelPendingReasoning(); setStreamReasoning('') }
      const cleanup = () => { cancelPendingDelta(); cancelPendingReasoning(); if (unsub) { const f = unsub; unsub = null; f() } }
      streamCleanupRef.current = cleanup
      try {
        // T6-3.1：流 Promise 自带「无帧超时 + 终态兜底」。runID 一到立即在
        // 同一同步块注册精确频道监听（与 binding 解析零异步间隙，先订阅后收帧）；
        // 首帧若在注册前发出（后端 goroutine 竞态——Wails JS 事件按事件名精确
        // 匹配，runID 未知时无法提前订阅），由超时兜底：30s 无任何帧按失败展示，
        // sending 必复位、finally 必执行。
        const ok = await new Promise<boolean>((resolve) => {
          let settled = false
          let startTimer: ReturnType<typeof setTimeout> | null = null
          let inactivityTimer: ReturnType<typeof setTimeout> | null = null
          let hardTimer: ReturnType<typeof setTimeout> | null = null
          const finish = (okVal: boolean) => {
            if (settled) return
            settled = true
            if (startTimer !== null) clearTimeout(startTimer)
            if (inactivityTimer !== null) clearTimeout(inactivityTimer)
            if (hardTimer !== null) clearTimeout(hardTimer)
            if (streamFinishRef.current === finish) streamFinishRef.current = null
            resolve(okVal)
          }
          streamFinishRef.current = finish
          // 后端返回 runID 前可能正在冷启动绑定模型（35B 最长 300s）；此阶段
          // 不能套用 30s“流无帧”阈值，否则引擎尚在加载就被前端误判超时。
          startTimer = setTimeout(() => {
            cancelPendingDelta()
            setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
            updateMessage(am.key, {
              content: '绑定模型启动超时，请检查本机引擎状态后重试',
              streaming: false,
              error: true,
            })
            finish(false)
          }, CHAT_ENGINE_START_TIMEOUT_MS)
          const timeoutMessage = (why: string) => {
            // action-3（pan_1794012727813 病灶③）：超时即撤销后端任务——不撤销
            // 会让后端继续生成并把完整正文落库，与界面保留的 partial 形成两份
            // 权威（刷新后正文 ≠ 用户所见），且白白烧引擎。
            const rid = activeRunIDRef.current
            if (rid) void app.ChatStreamCancel(rid).catch(() => {})
            if (deltaBuf) flushDelta()
            const partial = streamTextRef.current.trimEnd()
            setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
            updateMessage(am.key, {
              content: partial
                ? `${partial}\n\n（请求超时：${why}，已保留以上内容）`
                : `请求超时：${why}，请重试`,
              streaming: false,
              error: true,
            })
            finish(false)
          }
          const armInactivityTimeout = () => {
            if (inactivityTimer !== null) clearTimeout(inactivityTimer)
            inactivityTimer = setTimeout(() => {
              timeoutMessage(`${STREAM_INACTIVITY_TIMEOUT_MS / 1000} 秒内未收到新进度`)
            }, STREAM_INACTIVITY_TIMEOUT_MS)
          }
          const armTimers = () => {
            if (startTimer !== null) {
              clearTimeout(startTimer)
              startTimer = null
            }
            armInactivityTimeout()
            if (hardTimer === null) {
              hardTimer = setTimeout(() => {
                timeoutMessage(`本轮超过 ${STREAM_HARD_TIMEOUT_MS / 1000} 秒`)
              }, STREAM_HARD_TIMEOUT_MS)
            }
          }
          const opening = branchRegenerateOf
            ? app.ChatRegenerate(active, branchRegenerateOf, search, thinking, force)
            : branchParentMsgID
              ? app.ChatStreamPlainAt(active, branchParentMsgID, trimmed, search, thinking, force)
              : mode === 'plain'
                ? app.ChatStreamPlain(active, trimmed, search, thinking, force)
                : app.ChatStreamPersona(active, trimmed, mode, search, thinking, force)
          opening
            .then((runID: string) => {
              activeRunIDRef.current = runID
              // 启动超时/卸载先于 binding resolve：runID 现在才到，直接撤销后端
              // 任务，不再为已结束的前端回合挂监听。
              if (settled) {
                activeRunIDRef.current = null
                void app.ChatStreamCancel(runID).catch(() => {})
                return
              }
              // 订阅注册紧跟 runID 解析：同一微任务内完成，先订阅后收帧，首帧不丢
              unsub = EventsOn(`chat-stream:${runID}`, (payload: ChatStreamPayload) => {
                if (settled) return
                const p = payload || {}
                if (p.type === 'delta' || p.type === 'reasoning' || p.type === 'status') {
                  armInactivityTimeout()
                }
                if (p.type === 'delta') {
                  deltaBuf += (p.content || '')
                  if (!deltaRaf) deltaRaf = requestAnimationFrame(flushDelta)
                } else if (p.type === 'reasoning') {
                  reasoningAcc += p.content || ''
                  reasoningBuf += p.content || ''
                  if (!reasoningRaf) reasoningRaf = requestAnimationFrame(flushReasoning)
                } else if (p.type === 'status') {
                  setStreamStatus(describeStreamStatus(p))
                } else if (p.type === 'done') {
                  const reply = typeof p.reply === 'string' ? p.reply : ''
                  const reasoning = typeof p.reasoning === 'string' ? p.reasoning : reasoningAcc
                  // answered_by 与角色状态随 done 帧下发；统一写入 extra，
                  // 刷新会话后指标仍可从消息记录恢复。
                  const extra: Record<string, unknown> = {}
                  const ab = p.answered_by
                  if (ab && typeof ab === 'object' && typeof ab.engine === 'string' && typeof ab.model === 'string') {
                    extra.answered_by = ab
                  }
                  if (typeof p.emotion === 'string' && p.emotion) extra.emotion = p.emotion
                  if (typeof p.reasoning === 'string' && p.reasoning) extra.reasoning = p.reasoning
                  if (p.search_summary && typeof p.search_summary === 'object') {
                    extra.search = p.search_summary
                  } else if (typeof p.search_state === 'string') {
                    extra.search = {
                      state: p.search_state,
                      searches: p.searches,
                      rounds: p.search_rounds,
                    }
                  }
                  // 模型经 remember 提出的记忆：随 done 帧下发并已落库在消息 extra 里，
                  // 这里写回 extra 让便签卡立刻出现（重开话题时从 extra 恢复）。
                  if (Array.isArray(p.memory_requests) && p.memory_requests.length > 0) {
                    extra.memory_requests = p.memory_requests
                  }
                  cancelPendingDelta()
                  setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
                  updateMessage(am.key, { content: reply, streaming: false, reasoning, extra })
                  if (typeof p.emotion === 'string' && p.emotion) setEmotion(p.emotion)
                  if (typeof p.aff === 'number') setAff(Math.round(p.aff))
                  if (typeof p.aro === 'number') setAro(Math.round(p.aro))
                  finish(true)
                } else if (p.type === 'cancelled') {
                  // P1-5 用户停止：已生成部分落库（后端已 appendChatExchange），
                  // 前端如实展示部分回复 + 停止标注（不按失败处理）。
                  // action-3（pan_1794012727813 病灶②）：后端 canonical 优先；
                  // 后端空（取消打断在缓冲段/空轮）时回退本地已外发 partial——
                  // 可见正文不得被「未收到内容」吞掉。
                  if (deltaBuf) flushDelta()
                  const backend = typeof p.reply === 'string' ? p.reply : ''
                  const partial = backend || streamTextRef.current
                  setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
                  const extra: Record<string, unknown> = {}
                  if (p.answered_by && typeof p.answered_by === 'object') extra.answered_by = p.answered_by
                  if (Array.isArray(p.memory_requests) && p.memory_requests.length > 0) extra.memory_requests = p.memory_requests
                  updateMessage(am.key, {
                    content: partial ? partial + '\n\n（已停止生成）' : '（已停止生成，未收到内容）',
                    streaming: false, reasoning: p.reasoning || reasoningAcc, extra,
                  })
                  finish(false)
                } else if (p.type === 'error') {
                  cancelPendingDelta()
                  setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
                  // B1（chat-demo describe.ts 语义对齐）：按结构化码出友好文案，
                  // 原文入 extra.error_detail 保留排障线索；未命中码回落原文零变化。
                  const described = describeChatError(p.code, p.error)
                  updateMessage(am.key, {
                    content: described.text,
                    streaming: false,
                    error: true,
                    ...(p.code ? { extra: { error_code: p.code, error_detail: p.error || '' } } : {}),
                  })
                  finish(false)
                }
              })
              armTimers()
              // 用户在 runID 返回前已点停止：订阅建立后立即撤销后端任务，
              // cancelled 帧仍会走统一收尾。
              if (typingCancelRef.current) {
                void app.ChatStreamCancel(runID).catch(() => {})
              }
            })
            .catch((err: unknown) => {
              // 启动失败（binding 拒绝）：直接按失败收尾，与事件错误终态一致
              cancelPendingDelta()
              setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
              updateMessage(am.key, { content: `请求失败：${err instanceof Error ? err.message : String(err)}`, streaming: false, error: true })
              finish(false)
            })
        })
        const isBranch = branchParentMsgID !== undefined || branchRegenerateOf !== undefined
        if (ok && !isBranch) await finalizeTopicAfterSend(active, trimmed)
        if (isBranch) {
          // A 批：分支轮终态后以 db 为权威重载（回填 bt/兄弟版本/新行正式位次）
          try { await reloadAfterBranch?.() } catch (err: unknown) {
            logReloadErr(err)
          }
        }
      } catch (err: unknown) {
        setStreamText(''); setStreamKey(null); setStreamStatus(''); resetStreamReasoning()
        updateMessage(am.key, { content: `请求失败：${err instanceof Error ? err.message : String(err)}`, streaming: false, error: true })
        // A 批分支轮异常同样以 db 权威收口（乐观行撤销）
        if (branchParentMsgID !== undefined || branchRegenerateOf !== undefined) {
          try { await reloadAfterBranch?.() } catch (reloadErr: unknown) { logReloadErr(reloadErr) }
        }
      } finally {
        cleanup()
        activeRunIDRef.current = null
        if (streamCleanupRef.current === cleanup) streamCleanupRef.current = null
        setSending(false)
      }
      return
    }
  }, [sending, updateMessage, setMessages, setInput, setEmotion, setAff, setAro, finalizeTopicAfterSend, reloadAfterBranch])

  /** P1-5 停止生成：plain/persona 流均调后端取消，cancelled 帧收尾并保留部分回复。 */
  const stop = useCallback(() => {
    if (typingCancelRef.current !== null && !sending) return
    cancelTyping()
  }, [sending, cancelTyping])

  return { sending, streamKey, streamText, streamReasoning, streamStatus, send, stop, cancelTyping, resetTyping }
}
