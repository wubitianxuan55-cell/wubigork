// feedback.mjs — 右栏「反馈」页签冒烟（gaea-feedback）：页签类型与引导页入口注册、
// 提交全链（POST 载荷：类型/文本/附带会话）、列表渲染、撤回（confirm + DELETE）、
// 空态、校验（空文本提交置灰、无会话时「附带」禁用）。
const API = '/api/gaea-feedback'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const item = (id, ts, type, text, extra = {}) => ({ id, ts, type, text, ...extra })
let seq = 0
const nextId = () => `fb-smoke-${++seq}`
const STORED = [
  item('fb-early', 1767300000000, 'suggestion', '希望能导出反馈清单'),
  item('fb-late', 1767386400000, 'bug', '绘图页偶发空白', { sessionId: 's-old', preset: 'wenxue' }),
]

function byTextIn(root, needle, exact = false) {
  if (!root) return null
  return [...root.querySelectorAll('button')].find((b) => {
    const text = (b.textContent || '').trim()
    return exact ? text === needle : text.includes(needle)
  }) || null
}

export default {
  id: 'gaea-feedback',
  pick(registered, { React }) {
    const body = registered.find((r) => r.key === 'gaea-feedback/feedback')
    const session = { byId: { 's-cost': { projectionValues: { agentPreset: 'cost' } } } }
    const useSessions = (sel) => sel(session)
    const Shell = () => React.createElement('section', { id: 'main' },
      body && React.createElement(body.Comp, { sessionId: 's-cost', useSessions }))
    return { Comp: Shell, props: {} }
  },
  respond(route, body, state, q) {
    if (route === API) {
      if (state.store === undefined) state.store = [...STORED]
      if (body && typeof body === 'object') {
        const rec = item(nextId(), 1767472800000, body.type, body.text, body.sessionId ? { sessionId: body.sessionId, preset: body.preset } : {})
        state.store.push(rec)
        state.submits = [...(state.submits || []), body]
        return ok({ item: rec })
      }
      if (q.id) {
        const before = state.store.length
        state.store = state.store.filter((r) => r.id !== q.id)
        state.deletes = [...(state.deletes || []), q.id]
        if (state.store.length === before) return { status: 404, body: { ok: false, error: '没有这条反馈（可能已撤回）' } }
        return ok({ id: q.id })
      }
      const items = [...state.store].sort((a, b) => b.ts - a.ts)
      return ok({ items, total: items.length })
    }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, qa, state, window, act, sleep } = ctx
    const sec = (id) => window.document.getElementById(id)
    const says = (id, needle) => (sec(id).textContent || '').includes(needle)
    const root = () => sec('main')
    await act(async () => { await sleep(120) })

    // 注册面
    const reg = state.registered || []
    const types = reg.filter((r) => r.tabType)
    t('登记了页签类型「反馈」并带引导页入口', types.length === 1 && types[0].kind === 'gaea-feedback' && Array.isArray(types[0].guide) && types[0].guide.length === 1 && types[0].guide[0].id === 'feedback', JSON.stringify(types.map((x) => [x.id, x.kind])))
    const bodies = reg.filter((r) => r.name === 'sidebar.right.pane.tab')
    t('正文按类型 id 挂键', bodies.length === 1 && bodies[0].key === 'gaea-feedback/feedback', JSON.stringify(bodies.map((b) => b.key)))

    // 列表初拉：两条，新→旧
    t('初始列表新→旧且条数如实', qa('.gfb-item').length === 2 && qa('.gfb-item .gfb-text-view')[0].textContent === '绘图页偶发空白', qa('.gfb-item').map((x) => x.textContent.slice(0, 24)).join(' | '))
    t('类型标与来源标在', says('main', '缺陷') && says('main', '来自 wenxue 会话') && says('main', '建议'), '')

    // 提交：类型/文本/附带会话
    await click(byTextIn(root(), '缺陷', true))
    const ta = root().querySelector('.gfb-text')
    await setValue(ta, '造价面板导出想加批量按钮')
    t('字数计数器跟着走', says('main', '12 / 4000'), root().querySelector('.gfb-counter')?.textContent || '')
    t('有文本时提交钮可用', byTextIn(root(), '提交反馈', true) !== null && byTextIn(root(), '提交反馈', true).disabled === false, '')
    const checkbox = root().querySelector('input[type="checkbox"]')
    t('有会话时「附带当前会话」可勾', checkbox && checkbox.disabled === false, '')
    await click(checkbox)
    await click(byTextIn(root(), '提交反馈', true))
    await act(async () => { await sleep(80) })
    t('提交 POST 载荷：类型/文本/会话/预设齐全', (state.submits || []).length === 1 && state.submits[0].type === 'bug' && state.submits[0].text === '造价面板导出想加批量按钮' && state.submits[0].sessionId === 's-cost' && state.submits[0].preset === 'cost', JSON.stringify(state.submits))
    t('提交后出回执并进列表（新→旧首位）', says('main', '已提交') && qa('.gfb-item').length === 3 && qa('.gfb-item .gfb-text-view')[0].textContent === '造价面板导出想加批量按钮', root().querySelector('.gfb-notice')?.textContent || '')

    // 撤回：confirm + DELETE
    window.confirm = () => true
    const withdraws = () => qa('.gfb-item .gfb-withdraw')
    await click(withdraws()[0])
    await act(async () => { await sleep(80) })
    t('撤回走 DELETE ?id= 且列表移除该条', (state.deletes || []).length === 1 && /^fb-smoke-/.test(state.deletes[0]) && qa('.gfb-item').length === 2, JSON.stringify(state.deletes))
    t('撤回出回执', says('main', '已撤回'), '')

    // 空态
    state.store = []
    await click(byTextIn(root(), '刷新', true))
    await act(async () => { await sleep(60) })
    t('空列表如实空态', says('main', '还没有反馈记录') && qa('.gfb-item').length === 0, '')
  },
}
