// assign-panel.mjs — 工作区归属面板冒烟（2026-12-28 用户令「归属要各端共用」）：面板读写走宿主路由
// /api/gaea-board-assignments（_shared/client/boardAssignments.ts 的共享实例），不再只写 localStorage。
// 挂 gaea-desktop 的 main 槽 gaea-assign（经 pick 取注册），验勾选 / 取消各送什么单、宿主那份变了跟着重画。
const ASSIGN_API = '/api/gaea-board-assignments'
const items = [
  { workspaceId: 'ws-code', title: 'Gaea', path: 'C:\\AI\\Gaea' },
  { workspaceId: 'ws-cost', title: '2632丰宁皮革', path: 'D:\\新工作\\2632丰宁皮革' },
  { workspaceId: 'ws-other', title: '别的项目', path: 'D:\\新工作\\别的项目' },
]

export default {
  id: 'gaea-desktop',
  respond(route, body, state) {
    if (route !== ASSIGN_API) return
    if (!state.store) state.store = { assignments: { 'ws-code': ['编程'], 'ws-cost': ['造价'] }, settled: { 'ws-code': true } }
    if (body && typeof body === 'object' && !body._raw) {
      state.posts = [...(state.posts || []), body]
      for (const [id, list] of Object.entries(body.assign || {})) {
        if (list.length) state.store.assignments[id] = list
        else delete state.store.assignments[id]
      }
      for (const id of body.settle || []) state.store.settled[id] = true
    }
    return { body: { ok: true, ...state.store } }
  },
  pick(registered) {
    const panel = registered.find((r) => r.name === 'main' && r.key === 'gaea-assign')
    return { Comp: panel && panel.Comp, props: { useWorkspaces: (sel) => sel({ items, archivedSessionIds: [] }) } }
  },
  async steps(ctx) {
    const { t, click, qa, text, state, window, act, sleep } = ctx
    await act(async () => { await sleep(80) })
    const chip = (workspace, board) => qa('.gwa-row').find((row) => row.querySelector('strong')?.textContent === workspace)
      ?.querySelector(`.gwa-chip[aria-label*="${board}"]`)
    const pressed = (el) => el?.getAttribute('aria-pressed')
    t('面板挂出来：三个工作区各一行、脚注写明保存在宿主各端共用', qa('.gwa-row').length === 3 && text().includes('桌面壳、浏览器与手机共用同一份'), text().slice(0, 160))
    t('勾选状态按宿主那份画（丰宁 → 造价、Gaea → 编程、别的项目未归属）', pressed(chip('2632丰宁皮革', '造价')) === 'true' && pressed(chip('Gaea', '编程')) === 'true'
      && qa('.gwa-row[data-unassigned="true"] .gwa-name strong')?.[0]?.textContent === '别的项目', '')
    const assignPosts = () => (state.posts || []).filter((p) => p.assign)
    await click(chip('别的项目', '编程'))
    t('点勾选：按板块表整替 + 记已定，一次送进宿主', assignPosts().length === 1
      && JSON.stringify(assignPosts()[0]) === JSON.stringify({ assign: { 'ws-other': ['编程'] }, settle: ['ws-other'] }), JSON.stringify(state.posts))
    t('勾选后界面立刻跟着变（乐观更新）', pressed(chip('别的项目', '编程')) === 'true' && qa('.gwa-row[data-unassigned="true"]').length === 0)
    await click(chip('2632丰宁皮革', '造价'))
    t('点取消：空表 = 移出所有板块，同样记已定', assignPosts().length === 2
      && JSON.stringify(assignPosts()[1]) === JSON.stringify({ assign: { 'ws-cost': [] }, settle: ['ws-cost'] }), JSON.stringify(state.posts))
    t('取消后画成未归属', pressed(chip('2632丰宁皮革', '造价')) === 'false' && qa('.gwa-row[data-unassigned="true"] .gwa-name strong')?.[0]?.textContent === '2632丰宁皮革')
    // 别的端改了归属：共享实例拉到新表，面板跟着重画（不刷新页面）
    state.store.assignments['ws-other'] = ['方案']
    await act(async () => { await window.__gaeaBoardAssignments.refresh(); await sleep(60) })
    t('宿主那份变了（别的端把「别的项目」改归方案）：面板跟着重画', pressed(chip('别的项目', '编程')) === 'false' && pressed(chip('别的项目', '方案')) === 'true')
  },
}
