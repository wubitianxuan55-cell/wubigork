// shell-bridge.mjs — 壳的任务提醒桥（client/mobile/shellBridge.ts）。桥认 UA 里的 GaeaShell
// 才装，所以本场景声明 userAgent 与 services 两个替身：sessions.list（每行带 running）与
// uiSession.pendingInteractions。桥经 console 报消息，台子收进 state.shellNotes；断言的是
// 报文序列与点通知回来的打开动作。
const listListeners = new Set()
const snapshot = {
  ids: ['s1', 's2', 'c1'],
  byId: {
    s1: { running: true, displayTitle: '甲会话' },
    s2: { running: false, displayTitle: '乙会话' },
    // c1 是 s2 的子代理：子代理在跑 = 根会话算在跑（「假完成」防线）
    c1: { running: true, parentId: 's2', displayTitle: '子代理' },
  },
}
const pendingListeners = new Set()
let pending = new Map()
const opened = []

export default {
  id: 'gaea-desktop',
  userAgent: 'Mozilla/5.0 (Phone; OpenHarmony 7.0) GaeaShell/1.0 Android',
  services: {
    sessions: {
      list: {
        getSnapshot: () => snapshot,
        subscribe: (fn) => { listListeners.add(fn); return () => listListeners.delete(fn) },
      },
    },
    uiSession: {
      pendingInteractions: {
        getSnapshot: () => pending,
        subscribe: (fn) => { pendingListeners.add(fn); return () => pendingListeners.delete(fn) },
      },
    },
  },
  // uiWorkspace 是台子的顶层字段（多个场景共用），不放进 services
  uiWorkspace: { openSession: (id) => { opened.push(id) } },
  async steps({ t, sleep, state, window }) {
    const notes = state.shellNotes
    const bridgeMessages = () => notes.filter((line) => line.indexOf('GaeaShell:b:') === 0).map((line) => JSON.parse(line.slice('GaeaShell:b:'.length)))
    const bridge = () => window.__gaeaShell
    t('壳里装上接收端', typeof bridge() === 'object' && typeof bridge().emit === 'function')
    t('页面就绪前还没有报在跑数', bridgeMessages().length === 0)
    await sleep(320)
    // s1 在跑；c1 在跑归并到根 s2 → 在跑的根会话 2 个
    const first = bridgeMessages()
    t('首报在跑数（子代理归并到根）', JSON.stringify(first) === JSON.stringify([{ t: 'busy', n: 2 }]), JSON.stringify(first))
    notes.length = 0

    snapshot.byId.s1.running = false
    for (const fn of listListeners) fn()
    const second = bridgeMessages()
    t('答完先报 done 再报新的在跑数', JSON.stringify(second) === JSON.stringify([
      { t: 'done', id: 's1', title: '甲会话', ms: -1 },
      { t: 'busy', n: 1 },
    ]), JSON.stringify(second))
    notes.length = 0

    snapshot.byId.c1.running = false
    for (const fn of listListeners) fn()
    const third = bridgeMessages()
    t('根会话的子代理答完算根会话答完', third.some((m) => m.t === 'done' && m.id === 's2') && third.some((m) => m.t === 'busy' && m.n === 0), JSON.stringify(third))
    notes.length = 0

    pending = new Map([['s2', { kind: 'approval' }]])
    for (const fn of pendingListeners) fn()
    const asked = bridgeMessages()
    t('开始等确认报 ask（带会话名）', JSON.stringify(asked) === JSON.stringify([{ t: 'ask', id: 's2', title: '乙会话' }]), JSON.stringify(asked))
    notes.length = 0
    for (const fn of pendingListeners) fn()
    t('同一次等待不重复报', bridgeMessages().length === 0, JSON.stringify(bridgeMessages()))

    notes.length = 0
    snapshot.byId.s2.running = true
    for (const fn of listListeners) fn()
    const started = bridgeMessages().find((m) => m.t === 'busy')
    t('新开一轮按当前时刻起算', !!started && started.n === 1, JSON.stringify(bridgeMessages()))
    snapshot.byId.s2.running = false
    for (const fn of listListeners) fn()
    const done = bridgeMessages().find((m) => m.t === 'done' && m.id === 's2')
    t('这一轮的时长是实数（壳据此过滤短问答）', !!done && done.ms >= 0 && done.ms < 5000, JSON.stringify(done))

    bridge().emit({ t: 'open', sessionId: 's2' })
    bridge().emit({ t: 'open', sessionId: '' })
    bridge().emit({ t: 'noop', sessionId: 's1' })
    t('点通知回来只打开有效会话', opened.length === 1 && opened[0] === 's2', JSON.stringify(opened))
  },
}
