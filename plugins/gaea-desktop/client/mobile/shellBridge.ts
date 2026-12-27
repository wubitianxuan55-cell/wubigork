// 网页 ↔ 鸿蒙壳 的任务提醒桥（2026-12-21）。
//
// 蒸馏自同类手机端的共同做法：离桌之后「一轮答完了 / 在等你确认」要主动提醒，点通知
// 回到那个会话；人正看着时不吵（在场不提醒）。纯血鸿蒙没有 Web Push，壳一退后台页面
// 就被冻结（2026-12-21 真机钉死：后台 62 秒心跳只走了 1 拍）；挂上系统长时任务后页面
// 照常运行（同一台机子：后台 62 秒 30 拍无空洞）。所以提醒只在「有任务在跑」时成立：
// 页面把在跑的会话数报给壳，壳只在它 > 0 时为退后台挂长时任务。
//
// 信号都取上游现成的客户端服务，不自造协议：
//   sessions.list                  每行带 running（宿主的在跑状态）
//   uiSession.pendingInteractions  在等审批 / 提问的会话
// 页面 → 壳 走 console（壳的 onConsole 按前缀截获，与主题色上报同一条路）：
//   { t: 'busy', n }               在跑的会话数（子代理归并到根会话）
//   { t: 'done', id, title, ms }   一轮答完；ms = 这一轮跑了多久，-1 = 页面打开前就在跑
//   { t: 'ask', id, title }        开始等审批 / 提问
// 壳 → 页面：
//   { t: 'open', sessionId }       打开那个会话（点提醒回来；手机壳与桌面壳同一条）
//   { t: 'board', id }             进入某个板块（只有桌面壳发：任务栏跳转列表 / 托盘「进入板块」/ gaea://board/<id>）
// 进板块走首页那条 gaea-open-board 事件——与在首页点卡片同一条路（fork-sidebar 监听并执行）。
// 只在壳里装（认 UA 里的壳标记）：手机壳（鸿蒙 / 安卓）带 GaeaShell，Windows 桌面壳带
// GaeaDesktop（2026-12-27，tools\gaea-desktop-shell）——手机浏览器 / 桌面窄窗 / 普通浏览器没有
// 对面的壳。随包字体仍只认 GaeaShell（桌面壳不供给字体），所以桌面壳的标记不能复用 GaeaShell。
import { LAUNCHER_BOARDS } from '../boardHomes.tsx'

const SHELL_PREFIX = 'GaeaShell:b:'
const UA_MARKS = ['GaeaShell', 'GaeaDesktop']
// 服务可能比本插件晚几拍就位：200 毫秒一探，最多等 30 秒
const SERVICE_POLL_MS = 200
const SERVICE_POLL_TRIES = 150
// 通知标题上限（会话名再长也只带这一截）
const TITLE_MAX = 60

interface SessionRow {
  running?: boolean
  parentId?: string
  displayTitle?: string
}

interface ListSnapshot {
  ids?: string[]
  byId?: Record<string, SessionRow>
}

interface ShellMessage {
  t?: string
  n?: number
  id?: string
  title?: string
  ms?: number
}

export function inGaeaShell(): boolean {
  try {
    if (typeof navigator === 'undefined') return false
    const ua = navigator.userAgent
    return UA_MARKS.some((mark) => ua.indexOf(mark) >= 0)
  } catch {
    return false
  }
}

function send(message: ShellMessage): void {
  try {
    console.info(SHELL_PREFIX + JSON.stringify(message))
  } catch {
    // 发不出去只影响这一次提醒
  }
}

// 子代理会话归并到它的根会话：根在跑 = 自己在跑，或任何一个后代在跑（主轮结束后
// 子代理还在跑时宿主已把主会话标成不在跑——dsh-mobile-plugin 踩过的「假完成」）
function rootOf(id: string, byId: Record<string, SessionRow>): string {
  let current = id
  for (let hop = 0; hop < 8; hop += 1) {
    const parent = byId[current]?.parentId
    if (typeof parent !== 'string' || parent === '' || byId[parent] === undefined) break
    current = parent
  }
  return current
}

function titleOf(id: string, byId: Record<string, SessionRow>): string {
  const raw = String(byId[id]?.displayTitle ?? id)
  return raw.length > TITLE_MAX ? raw.slice(0, TITLE_MAX) + '…' : raw
}

function watchSessions(list: any): () => void {
  let active = new Map<string, number>()
  let seeded = false
  const evaluate = (): void => {
    let snapshot: ListSnapshot
    try {
      snapshot = list.getSnapshot() as ListSnapshot
    } catch {
      return
    }
    const byId: Record<string, SessionRow> = snapshot?.byId ?? {}
    const ids: string[] = Array.isArray(snapshot?.ids) ? snapshot.ids as string[] : Object.keys(byId)
    const next = new Map<string, number>()
    for (const id of ids) {
      if (byId[id]?.running !== true) continue
      const root = rootOf(id, byId)
      if (!next.has(root)) {
        // 页面打开前就在跑的：起跑时间未知，记 0（壳按「不限时长」提醒）
        next.set(root, active.get(root) ?? (seeded ? Date.now() : 0))
      }
    }
    const finished: Array<{ id: string; ms: number }> = []
    for (const [root, since] of active) {
      if (!next.has(root)) finished.push({ id: root, ms: since > 0 ? Date.now() - since : -1 })
    }
    const countChanged = next.size !== active.size
    active = next
    if (seeded) {
      // 先报「答完」再报新的在跑数：壳收到 0 会摘长时任务，顺序反了提醒可能发不出
      for (const item of finished) send({ t: 'done', id: item.id, title: titleOf(item.id, byId), ms: item.ms })
    }
    if (!seeded || countChanged) send({ t: 'busy', n: next.size })
    seeded = true
  }
  evaluate()
  const stop = typeof list.subscribe === 'function' ? list.subscribe(evaluate) : undefined
  return () => {
    if (typeof stop === 'function') stop()
  }
}

function watchPending(pending: any, list: any): () => void {
  const seen = new Set<string>()
  const evaluate = (): void => {
    let live: Map<string, unknown>
    try {
      live = pending.getSnapshot() as Map<string, unknown>
    } catch {
      return
    }
    const present = new Set<string>()
    if (live && typeof live.forEach === 'function') {
      live.forEach((_value: unknown, key: string) => {
        const id = String(key)
        present.add(id)
        if (seen.has(id)) return
        seen.add(id)
        let byId: Record<string, SessionRow> = {}
        try {
          byId = (list.getSnapshot() as ListSnapshot)?.byId ?? {}
        } catch {
          byId = {}
        }
        send({ t: 'ask', id, title: titleOf(id, byId) })
      })
    }
    // 同一次等待只报一声；它消失了再出现（下一轮又在等）才重新报
    for (const id of seen) {
      if (!present.has(id)) seen.delete(id)
    }
  }
  evaluate()
  const stop = typeof pending.subscribe === 'function' ? pending.subscribe(evaluate) : undefined
  return () => {
    if (typeof stop === 'function') stop()
  }
}

// 壳 → 页面：{ t: 'open' } 回到那个会话；{ t: 'board', id } 进入某个板块（id 只认首页目录里的，别的忽略）
function openBoard(id: unknown): void {
  const board = LAUNCHER_BOARDS.find((item) => item.id === id)
  if (!board) return
  window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label: board.label } }))
}

function installReceiver(openSession: (sessionId: string) => void): () => void {
  const previous = (window as any).__gaeaShell
  ;(window as any).__gaeaShell = {
    emit(message: { t?: string; sessionId?: string; id?: string } | null | undefined): void {
      if (!message) return
      if (message.t === 'board') {
        openBoard(message.id)
        return
      }
      if (message.t === 'open' && typeof message.sessionId === 'string' && message.sessionId !== '') {
        openSession(message.sessionId)
      }
    },
  }
  return () => {
    ;(window as any).__gaeaShell = previous
  }
}

export function shellBridgeApply(ctx: any): void {
  if (!inGaeaShell()) return
  ctx.effect(() => {
    const stops: Array<() => void> = []
    let tries = 0
    let disposed = false
    const timer = setInterval(() => {
      const sessions = ctx.get('sessions')
      const uiSession = ctx.get('uiSession')
      if (!sessions?.list || !uiSession?.pendingInteractions) {
        if ((tries += 1) >= SERVICE_POLL_TRIES) clearInterval(timer)
        return
      }
      clearInterval(timer)
      if (disposed) return
      try {
        stops.push(watchSessions(sessions.list))
        stops.push(watchPending(uiSession.pendingInteractions, sessions.list))
      } catch (error) {
        console.warn('[gaea-desktop] 壳的任务提醒桥未能挂上：', error)
      }
    }, SERVICE_POLL_MS)
    stops.push(installReceiver((sessionId: string) => {
      const workspace = ctx.get('uiWorkspace')
      if (!workspace || typeof workspace.openSession !== 'function') return
      try {
        workspace.openSession(sessionId)
      } catch (error) {
        console.warn('[gaea-desktop] 壳要求打开的会话打不开：', sessionId, error)
      }
    }))
    return () => {
      disposed = true
      clearInterval(timer)
      for (const stop of stops.reverse()) {
        try {
          stop()
        } catch {
          // 退订失败不影响别处
        }
      }
    }
  })
}
