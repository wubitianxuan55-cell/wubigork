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
  // 场景 id = 插件 id（run.mjs 按 plugins/<id>/lib/client.js 取包）；反馈页签已并入 gaea-desktop。
  id: 'gaea-desktop',
  pick(registered, { React }) {
    const body = registered.find((r) => r.key === 'gaea-feedback/feedback')
    const session = { byId: { 's-cost': { projectionValues: { agentPreset: 'cost' } } } }
    const useSessions = (sel) => sel(session)
    const Shell = () => React.createElement('section', { id: 'main' },
      body && React.createElement(body.Comp, { sessionId: 's-cost', useSessions }))
    return { Comp: Shell, props: {} }
  },
  respond(route, body, state, q) {
    if (route === API + '/export') {
      state.exports = [...(state.exports || []), body]
      return ok({ count: body.ids.length, skipped: 0, path: 'C:\\ws\\.gaea\\exports\\反馈导出-20261213-173000.md', abs: 'C:\\ws\\.gaea\\exports\\反馈导出-20261213-173000.md' })
    }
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

    // 2026-12-13 并入的开机动画（dsh-boot-video 工厂体内嵌）：工厂在模块求值期跑、
    // 求值失败被隔离（只丢片头与设置页，不连坐本包其余件）——所以必须正面确认它
    // 活着，否则它静默丢了，本场景其余断言照样全绿。
    const bootPage = reg.find((r) => r.name === 'settings.section' && r.id === 'boot-video')
    t('内嵌开机动画活着：设置页「开机动画」一格已由 apply 代调注册', !!bootPage, JSON.stringify(reg.filter((r) => r.name === 'settings.section').map((r) => r.id)))
    t('内嵌开机画面的覆盖层在（模块求值期挂上，不归 apply 管）', qa('.dshbv-host').length === 1, String(qa('.dshbv-host').length))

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

    // 多选导出：全选 → 导出所选 → 落点回执；取消全选 → 按钮置灰
    const selectAll = () => root().querySelector('input[aria-label="全选反馈"]')
    const exportBtn = () => [...root().querySelectorAll('button')].find((b) => (b.textContent || '').startsWith('导出所选'))
    t('导出所选初始置灰（未勾选）', exportBtn() && exportBtn().disabled === true, exportBtn()?.textContent || '')
    await click(selectAll())
    t('全选：按钮亮起并计数', exportBtn().textContent.includes('导出所选（2）') && exportBtn().disabled === false, exportBtn()?.textContent || '')
    await click(exportBtn())
    await act(async () => { await sleep(80) })
    t('导出 POST 载荷：ids 全集 + 会话上下文', (state.exports || []).length === 1 && Array.isArray(state.exports[0].ids) && state.exports[0].ids.length === 2 && state.exports[0].sessionId === 's-cost', JSON.stringify(state.exports))
    t('导出回执带条数与落点路径', says('main', '已导出 2 条') && says('main', '反馈导出-20261213-173000.md'), root().querySelector('.gfb-notice')?.textContent || '')
    await click(selectAll())
    t('取消全选：按钮置灰', exportBtn().disabled === true, exportBtn()?.textContent || '')
    const firstCheck = () => qa('.gfb-item input[type="checkbox"]')[0]
    await click(firstCheck())
    t('单选一条：计数变 1', exportBtn().textContent.includes('导出所选（1）'), exportBtn()?.textContent || '')

    // 空态：列表清空后选择集跟着收敛
    state.store = []
    await click(byTextIn(root(), '刷新', true))
    await act(async () => { await sleep(60) })
    t('空列表如实空态', says('main', '还没有反馈记录') && qa('.gfb-item').length === 0, '')
    t('列表清空后选择集收敛、全选禁用', exportBtn().disabled === true && exportBtn().textContent.includes('导出所选（0）') && selectAll().disabled === true, exportBtn()?.textContent || '')
  },
  // 2026-12-16 事故回归：市场件 dsh-boot-video 在插件页被切回「开」，作为独立客户端插件
  // 先占了 settings.section 的「boot-video」一格——内嵌那份的同 id 注册抛重复错。修复前
  // 这一下从 apply 顶出去，品牌 / 首页 / 反馈 / 标题后缀全没执行；修复后内嵌那份让位。
  variants: {
    'boot-video-dup': {
      occupied: [{ name: 'settings.section', id: 'boot-video', by: 'boot-video' }],
      async steps({ t, qa, state, window }) {
        const reg = state.registered || []
        const has = (name, extra) => reg.some((r) => r.name === name && (!extra || extra(r)))
        const names = JSON.stringify(reg.map((r) => r.name + ':' + (r.id || r.key || '')))
        t('独立件占了设置页格：内嵌那份让位，不再注册 settings.section', !reg.some((r) => r.name === 'settings.section'), names)
        t('品牌插槽照常注册（导轨顶的标 / 名字）', has('sidebar.brand.mark', (r) => r.priority === -1) && has('sidebar.brand.name', (r) => r.priority === -1), names)
        t('对话 hero 的品牌标与框架照常', has('conversation.hero.brand.mark') && has('conversation.hero.frame', (r) => r.id === 'brand-gaea-frame'), names)
        t('Gaea 首页面板照常（main gaea-home）', has('main', (r) => r.key === 'gaea-home'), names)
        t('反馈页签类型与正文照常', reg.some((r) => r.tabType && r.kind === 'gaea-feedback') && has('sidebar.right.pane.tab', (r) => r.key === 'gaea-feedback/feedback'), names)
        t('标题后缀样式已注入（apply 走到了最后一步）', !!window.document.getElementById('gaea-titlebar-style'), '')
        t('内嵌覆盖层已收掉（画面归独立件）', qa('.dshbv-host').length === 0, String(qa('.dshbv-host').length))
      },
    },
  },
}
