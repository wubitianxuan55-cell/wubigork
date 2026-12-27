// 任务提醒的判据（纯逻辑，不依赖 electron）。页面 → 壳的消息来自手机壳那条桥
// （plugins\gaea-desktop\client\mobile\shellBridge.ts，认 UA 里的 GaeaDesktop）：
//   { t: 'busy', n }              在跑的会话数（子代理归并到根会话）
//   { t: 'done', id, title, ms }  一轮答完；ms = 这一轮跑了多久，-1 = 页面打开前就在跑
//   { t: 'ask', id, title }       开始等审批 / 提问
// 提醒规则蒸馏自鸿蒙壳 GaeaNotify.ets：在场不吵、一轮不足 10 秒不吵、同会话两分钟内不重复。
// 壳 → 页面：window.__gaeaShell.emit({ t: 'open', sessionId }) 回到那个会话（与手机壳同一条）；
// window.__gaeaShell.emit({ t: 'board', id }) 进入某个板块（只有桌面壳发）。

import { SHELL_PREFIX } from './config.js'

export function parseShellMessage(text) {
  if (typeof text !== 'string' || !text.startsWith(SHELL_PREFIX)) return null
  try {
    const message = JSON.parse(text.slice(SHELL_PREFIX.length))
    if (!message || typeof message !== 'object') return null
    if (message.t === 'busy' && Number.isInteger(message.n)) return { t: 'busy', n: Math.max(0, message.n) }
    if ((message.t === 'done' || message.t === 'ask') && typeof message.id === 'string' && message.id !== '') {
      const row = { t: message.t, id: message.id, title: String(message.title ?? message.id).slice(0, 60) }
      if (message.t === 'done') row.ms = typeof message.ms === 'number' ? message.ms : -1
      return row
    }
    return null
  } catch {
    return null
  }
}

export function createNotifyPolicy({ now = Date.now, minRoundMs = 10000, dedupeMs = 120000 } = {}) {
  let busy = 0
  let pending = new Set()
  const lastNotified = new Map()

  const prune = (time) => {
    for (const [id, at] of lastNotified) {
      if (time - at > dedupeMs) lastNotified.delete(id)
    }
  }

  return {
    // 记录页面报上来的状态，返回这次要不要提醒（present = 人正看着窗口）
    observe(message, { present = false } = {}) {
      const time = now()
      prune(time)
      if (message.t === 'busy') {
        busy = message.n
        return { notify: null, busyChanged: true }
      }
      if (message.t === 'ask') {
        pending.add(message.id)
        if (present || lastNotified.has(message.id)) return { notify: null }
        lastNotified.set(message.id, time)
        return { notify: { kind: 'ask', sessionId: message.id, title: 'Gaea', body: `在等你确认 · ${message.title}` } }
      }
      // done：ms = -1（或没报）= 页面打开前就在跑的，照常提醒；跑了不足 minRoundMs 的短轮不吵
      if (present || lastNotified.has(message.id)) return { notify: null }
      if (message.ms >= 0 && message.ms < minRoundMs) return { notify: null }
      lastNotified.set(message.id, time)
      return { notify: { kind: 'done', sessionId: message.id, title: 'Gaea', body: `答完了 · ${message.title}` } }
    },
    busy: () => busy,
    pendingCount: () => pending.size,
    // 等确认的计数在人回到窗口时清零重记（桥对同一次等待只报一声、不报「已处理」；
    // 人回来了审批卡就在眼前，托盘上的提醒不再需要）
    resetPending() { pending = new Set() },
    // 托盘悬停提示：有在等的先说在等的，其次说在跑的
    tooltip(product = 'Gaea') {
      if (pending.size > 0) return `${product} · ${pending.size} 个会话在等你确认`
      if (busy > 0) return `${product} · ${busy} 个会话在跑`
      return product
    },
  }
}

// 壳 → 页面：打开那个会话（点提醒回来）。id 经 JSON 编码，不拼进源码
export function openSessionScript(sessionId) {
  return `window.__gaeaShell && typeof window.__gaeaShell.emit === 'function' && window.__gaeaShell.emit({ t: 'open', sessionId: ${JSON.stringify(String(sessionId))} })`
}

// 壳 → 页面：进入某个板块（任务栏跳转列表、托盘「进入板块」、gaea://board/<id>）。网页收到后按 id 找到板块名，
// 再发首页那条 gaea-open-board 事件——与在首页点卡片同一条路。脚本回 true = 页面接住了（壳据此决定等不等桥）。
export function openBoardScript(id) {
  return `(() => { const bridge = window.__gaeaShell; if (!bridge || typeof bridge.emit !== 'function') return false; bridge.emit({ t: 'board', id: ${JSON.stringify(String(id))} }); return true })()`
}
