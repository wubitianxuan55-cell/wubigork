// sidebar.mjs — gaea-sidebar 悬浮导轨 + 板块行为层冒烟（2027-01-01 左列交还官方 ui-sidebar 后，
// 本包只剩 shell.overlay 的悬浮导轨、新会话行旁的板块标签、官方「更多」菜单里的板块行、板块行为：
// 新会话按板块预设 / 工作空间树按归属过滤 / 归属自动归入 / 板块跟随活动面板 / 文学建书）。
// 官方侧栏本体是官方件，不在这里测。这里把官方树的行、官方布局框、官方「添加工作区」钮用最小
// DOM 摆出来，只认结构属性（data-row-key / class*=_frame / class*=_sidebarCol / aria-label="添加工作区"）。
//   默认：注册面 / 导轨 DOM / 点板块 / 树过滤三类行 / 隐私 / 文学建书链 / 新会话策略 / 板块跟随 /
//         收起态 / rAF 兜底 / 新工作区自动归入 / 更多菜单板块行
//   --variant=late-host：宿主归属路由晚到（请求被闸住）——第一次同步做完之前不做任何自动归入、
//                        新会话策略也不凭空建板块默认工作区
import { createRequire } from 'node:module'

const ASSIGN = '/api/gaea-board-assignments'
const BOARD_KEY = 'gaea.board-current.v2'

// ── 宿主侧数据（场景自己当宿主）──
const table = {
  assignments: {
    'ws-default': ['编程'],
    'ws-cost': ['造价'],
    'ws-code': ['编程'],
    'ws-book': ['文学'],
    'ws-hidden': ['文学'],
  },
  settled: { 'ws-default': true, 'ws-cost': true, 'ws-code': true, 'ws-book': true, 'ws-hidden': true, 'ws-plan': true },
}
const ITEMS = [
  { workspaceId: 'ws-default', title: '默认工作区', path: 'C:\\AI\\default-workspace', sessionIds: ['s0'] },
  { workspaceId: 'ws-cost', title: '丰宁皮革', path: 'C:\\AI\\丰宁皮革', sessionIds: ['s1', 's2'] },
  { workspaceId: 'ws-code', title: 'wuDesk', path: 'C:\\AI\\wuDesk', sessionIds: ['s3'] },
  { workspaceId: 'ws-plan', title: '太化南厂', path: 'C:\\AI\\太化南厂', sessionIds: ['s7', 's8'] }, // 未归属且已定过：任何板块都不列
  { workspaceId: 'ws-book', title: '孺子帝', path: 'C:\\AI\\tuwen\\孺子帝', sessionIds: ['s9'] },
  { workspaceId: 'ws-lib', title: '天下第一', path: 'C:\\AI\\tuwen\\天下第一', sessionIds: ['s10'] }, // 书库根下、没归属：文学板块照列
  { workspaceId: 'ws-hidden', title: '日本之家', path: 'C:\\AI\\tuwen\\日本之家', sessionIds: ['s11'] }, // 隐私隐藏清单里的书
  { workspaceId: 'ws-titled', title: '造价', path: 'C:\\AI\\造价', sessionIds: [] }, // 名字恰是板块名：启动时按名字归入
]

// ── 客户端服务替身（导轨经 ctx.get 取；新会话策略在 apply 时就装到 uiWorkspace 替身上）──
const toggles = []
const starts = []
const opens = []
const creates = []
const uiWorkspaceStub = {
  startSession(workspaceId, options) { starts.push({ workspaceId, options }) },
  openWorkspace(id, _before, options) { opens.push({ id, options }) },
}
// 台子在 apply 之前调 uiWorkspace(state)：借这一下拿到台子的 state（layout 服务在里面）
const uiWorkspace = (state) => { stateRef = state; return uiWorkspaceStub }
// 工作区远端的回执照宿主形状：value.workspace 是 WorkspaceView 对象（createBoardWorkspace 取它的 workspaceId）
const services = {
  workspaces: { list: { getSnapshot: () => wsSnap } },
  'remote.workspace': { create: async ({ path }) => { creates.push(path); return { ok: true, value: { workspace: { workspaceId: 'ws-made-' + creates.length } } } } },
  'remote.directoryPicker': { createDirectory: async () => {} },
}
// 工作区快照 / 会话快照 / 活动面板：三个外部存储（React 经 useSyncExternalStore 订阅）。活动面板的
// 真源是台子的 layout 服务（state.layoutService，导轨经包内闭包的 ctx.get('layout') 拿到的是它），
// pick 里给它补 toggleSidebar、把 selectPanel 包一层来通知订阅者。
const storeListeners = new Set()
const notify = () => storeListeners.forEach((fn) => fn())
const subscribe = (fn) => { storeListeners.add(fn); return () => storeListeners.delete(fn) }
let wsSnap = { items: ITEMS }
let sessionSnap = { ids: [], byId: {} }
let frame = null
let stateRef = null
let chipComp = null
let menuComp = null
let React_ = null

// 宿主路由闸（late-host 变体）：放开前归属表的所有请求都挂着
let release = null
const hold = new Promise((resolve) => { release = resolve })
const officialAdds = []

const row = (doc, key, label) => {
  const el = doc.createElement('div')
  el.setAttribute('data-row-key', key)
  el.textContent = label
  return el
}

export default {
  id: 'gaea-sidebar',
  services,
  uiWorkspace,
  // MenuItemButton 替身：官方弹层行组件，台里给成真 button——current / separatorBefore 出成
  // data 属性、onSelect 落到 onClick，场景才能点行、才能断言当前态与分组线
  stubs(React) {
    return {
      MenuItemButton: (props) => React.createElement('button', {
        type: 'button',
        'data-stub': 'MenuItemButton',
        'data-current': props.current === true ? 'true' : 'false',
        'data-separator': props.separatorBefore === true ? 'true' : 'false',
        onClick: props.onSelect,
      }, props.icon || null, props.children),
    }
  },
  pick(registered, { React }) {
    React_ = React
    const rail = registered.find((r) => r.name === 'shell.overlay' && r.id === 'gaea-rail')
    chipComp = (registered.find((r) => r.name === 'sidebar.session.action' && r.id === 'gaea-board-chip') || {}).Comp
    menuComp = (registered.find((r) => r.name === 'sidebar.panellist.actions' && r.id === 'gaea-boards') || {}).Comp
    const layout = stateRef.layoutService
    const selectPanel = layout.selectPanel
    layout.selectPanel = (id) => { selectPanel(id); notify() }
    layout.toggleSidebar = () => {
      toggles.push(1)
      if (frame) {
        if (frame.hasAttribute('data-sidebar-collapsed')) frame.removeAttribute('data-sidebar-collapsed')
        else frame.setAttribute('data-sidebar-collapsed', '')
      }
    }
    // 文学面板暴露的隐私隐藏清单（同源同键）
    window.__gaeaWenxuePrivacy = { hiddenList: () => ['日本之家'] }
    const hook = (get) => (sel) => React.useSyncExternalStore(subscribe, () => sel(get()), () => sel(get()))
    // 导轨上只有图标没有文字：外面包一层带文字的壳，台子的「挂载点有内容」才有东西可看；props 原样透传
    const Shell = (props) => React.createElement('div', null, 'gaea-sidebar rail', rail ? React.createElement(rail.Comp, props) : null)
    return {
      Comp: Shell,
      props: {
        useWorkspaces: hook(() => wsSnap),
        useSessions: hook(() => sessionSnap),
        usePanelInfo: hook(() => ({ activePanelId: stateRef.layoutPanel || '' })),
      },
    }
  },
  respond(route, body, state) {
    if (state.hold && route === ASSIGN) return { wait: hold }
    if (route === ASSIGN) {
      // 归属路由回平铺文档（不走 {ok,value} 信封；共享模块认顶层 assignments 对象）
      if (body && typeof body === 'object' && ('assign' in body || 'settle' in body || 'import' in body)) {
        if (body.assign) for (const [id, list] of Object.entries(body.assign)) table.assignments[id] = list
        if (body.settle) for (const id of body.settle) table.settled[id] = true
        return { body: { ok: true, assignments: { ...table.assignments }, settled: { ...table.settled } } }
      }
      return { body: { ok: true, assignments: { ...table.assignments }, settled: { ...table.settled } } }
    }
    if (route === '/gaea/wapi/book/create') return { ok: true, value: {} }
    return undefined
  },
  variants: {
    'late-host': {
      seedState: { hold: true },
      async steps(ctx2) {
        const { t, qa, click, calls, window, act, sleep } = ctx2
        await act(async () => { await sleep(120) })
        const posts = () => calls.filter((c) => c.route === ASSIGN && c.method === 'POST' && c.body && !('import' in c.body))
        t('宿主路由没应答前：不做任何自动归入（名字恰是板块名的工作区也不动）', posts().length === 0, JSON.stringify(posts().map((p) => p.body)))
        await click(qa('[data-gaea-rail-item="gaea-proposal"]')[0])
        uiWorkspaceStub.startSession()
        await act(async () => { await sleep(150) })
        t('归属没对过之前，新会话策略不凭空建板块默认工作区（先等同步）', creates.length === 0 && starts.length === 0, JSON.stringify({ creates, starts }))
        await act(async () => { release(); await sleep(600) })
        t('路由到了：同步后补做启动时的按名字归入', posts().some((p) => p.body.assign && p.body.assign['ws-titled'] && p.body.assign['ws-titled'].join() === '造价'), JSON.stringify(posts().map((p) => p.body)))
        t('同步后新会话才落：方案板块首次使用 → 建默认工作区并归入 → 带 proposal 预设', creates.length === 1 && /方案$/.test(creates[0]) && starts.length === 1 && starts[0].workspaceId === 'ws-made-1' && starts[0].options.agentPreset === 'proposal', JSON.stringify({ creates, starts }))
        t('挂载点有导轨', qa('[data-gaea-rail]').length === 1)
      },
    },
  },
  async steps(ctx2) {
    const { t, click, setValue, qa, calls, state, window, act, sleep } = ctx2
    const doc = window.document
    const html = doc.documentElement
    const boardEvents = []
    window.addEventListener('gaea-board-changed', (e) => boardEvents.push(e.detail))
    const board = () => window.__GAEA_BOARD__
    const railItem = (key) => qa(`[data-gaea-rail-item="${key}"]`)[0]

    // ── 官方左列的最小 DOM：布局框 + 侧栏列 + 树头部「添加工作区」+ 工作空间树 + 「未分组」桶 ──
    frame = doc.createElement('div')
    frame.className = 'x_frame'
    const col = doc.createElement('div')
    col.className = 'x_sidebarCol'
    const header = doc.createElement('div')
    header.setAttribute('data-sidebar-workspace-header', '')
    const addBtn = doc.createElement('button')
    addBtn.setAttribute('aria-label', '添加工作区')
    addBtn.addEventListener('click', () => officialAdds.push(1))
    header.appendChild(addBtn)
    const tree = doc.createElement('div')
    for (const w of ITEMS) {
      tree.appendChild(row(doc, 'workspace:' + w.workspaceId, w.title))
      for (const sid of w.sessionIds) tree.appendChild(row(doc, 'session:' + sid, '会话 ' + sid))
    }
    tree.appendChild(row(doc, 'workspace:', '未分组'))
    tree.appendChild(row(doc, 'session:s-ungrouped', '散会话'))
    col.appendChild(header)
    col.appendChild(tree)
    frame.appendChild(col)
    doc.body.appendChild(frame)

    const css = () => ((qa('style[data-gaea-tree-filter]')[0] || {}).textContent || '')
    const hidden = (key) => css().includes(`[data-row-key="${key}"]{display:none!important}`)
    const wait = async (ms) => { await act(async () => { await sleep(ms) }) }
    const poke = async (fn, ms = 50) => { await act(async () => { await fn(); await sleep(ms) }) }
    const posts = () => calls.filter((c) => c.route === ASSIGN && c.method === 'POST' && c.body && !('import' in c.body))
    const settle = async (ms = 4000) => {
      const until = performance.now() + ms
      while (performance.now() < until && !posts().some((p) => p.body.assign && p.body.assign['ws-titled'])) await act(async () => { await sleep(40) })
      await wait(80)
    }

    // ── 注册面 ──
    const reg = state.registered || []
    t('注册面：shell.overlay 追加条目 gaea-rail + sidebar.session.action 板块标签 + sidebar.panellist.actions 更多菜单板块行；不注册 sidebar 壳槽 / 面板清单',
      reg.some((r) => r.name === 'shell.overlay' && r.id === 'gaea-rail') && reg.some((r) => r.name === 'sidebar.session.action' && r.id === 'gaea-board-chip')
      && reg.some((r) => r.name === 'sidebar.panellist.actions' && r.id === 'gaea-boards')
      && !reg.some((r) => r.name === 'sidebar' || r.name === 'sidebar.panellist'), reg.map((r) => r.name + ':' + (r.id || '')).join(' | '))

    // ── 导轨 DOM ──
    t('悬浮导轨挂载：停靠层 + 左缘触发带 + 导轨本体', qa('[data-gaea-rail-dock]').length === 1 && qa('[data-gaea-rail-hover]').length === 1 && qa('[data-gaea-rail]').length === 1)
    const labels = qa('[data-gaea-rail-item]').map((el) => el.getAttribute('aria-label'))
    t('导轨项 = 11 个板块 + 4 个 DSH 面板（展开态没有「展开侧边栏」）+ 首页钮', labels.length === 15 && qa('[data-gaea-rail-home]').length === 1 && !railItem('sidebar-expand'), labels.join(','))
    t('板块顺序与目录一致', JSON.stringify(labels.slice(0, 11)) === JSON.stringify(['聊天', '编程', '造价', '方案', '文学', '绘梦', '模型中心', '工具箱', '记忆库', '众神殿', '工作区归属']) && JSON.stringify(labels.slice(11)) === JSON.stringify(['插件', '插件市场', '自动化任务', '上下文洞察']), labels.join(','))
    t('本地没存过板块：默认聊天，固定板块标记在、「聊天」为当前', board() === '聊天' && html.hasAttribute('data-gaea-fixed-board') && railItem('chat').getAttribute('data-gaea-rail-active') === 'true')
    const railCss = (qa('[data-gaea-rail-dock] style')[0] || {}).textContent || ''
    t('导轨样式：悬停弹入 / 手机档不画 / 固定板块不提供「添加工作区」/ 官方面板清单摘掉 8 个 Gaea 面板',
      /\[data-gaea-rail-dock\]:hover \[data-gaea-rail\]\{transform:translateX\(0\)!important;/.test(railCss) && /@media \(max-width:767px\)\{\[data-gaea-rail-dock\]\{display:none!important;\}\}/.test(railCss)
      && railCss.includes('html[data-gaea-fixed-board] [data-sidebar-workspace-header] button[aria-label="添加工作区"]{display:none!important;}')
      && ['Gaea 首页', '文学', '绘梦', '众神殿', '模型中心', '工具箱', '记忆库', '工作区归属'].every((label) => railCss.includes(`[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="${label}"]){display:none!important;}`))
      && !railCss.includes('aria-label="插件市场"'))

    await settle()
    t('启动同步后：名字恰是板块名且没定过的工作区按名字归入，在册的全部记 settled', posts().some((p) => p.body.assign && p.body.assign['ws-titled'] && p.body.assign['ws-titled'].join() === '造价' && ITEMS.every((w) => p.body.settle.includes(w.workspaceId))), JSON.stringify(posts().map((p) => p.body)))
    t('已定过且没归属的工作区不被扫进任何板块', !posts().some((p) => p.body.assign && 'ws-plan' in p.body.assign))

    // ── 点导轨 ──
    await click(qa('[data-gaea-rail-home]')[0])
    t('首页钮 → gaea-home', state.layoutPanel === 'gaea-home')
    await click(railItem('dsh-market'))
    t('DSH 面板钮直接开面板', state.layoutPanel === 'dsh-market' && board() === '聊天')
    await click(railItem('gaea-cost'))
    t('点「造价」= 切板块 + 开板块首页：不建会话、不开工作区、不动左列', board() === '造价' && state.layoutPanel === 'gaea-board-home' && starts.length === 0 && opens.length === 0 && toggles.length === 0 && creates.length === 0)
    t('板块状态落 localStorage 并广播（带名下第一个工作区）', window.localStorage.getItem(BOARD_KEY) === '造价' && boardEvents.at(-1) && boardEvents.at(-1).label === '造价' && boardEvents.at(-1).suffix === '丰宁皮革' && window.__GAEA_BOARD_WS__ === 'ws-cost' && window.__GAEA_BOARD_WS_NAME__ === '丰宁皮革', JSON.stringify(boardEvents.at(-1)))
    t('固定板块标记随板块撤', !html.hasAttribute('data-gaea-fixed-board') && railItem('gaea-cost').getAttribute('data-gaea-rail-active') === 'true')

    // ── 工作空间树按归属过滤 ──
    await wait(60)
    t('造价板块：只列归入造价的工作区——别的工作区行、它们的会话行、「未分组」桶都藏', hidden('workspace:ws-code') && hidden('session:s3') && hidden('workspace:ws-default') && hidden('session:s0') && hidden('workspace:ws-book') && hidden('workspace:ws-lib') && hidden('workspace:ws-plan') && hidden('workspace:') && hidden('session:s-ungrouped'), css())
    t('归入造价的工作区行与会话行不藏（含启动时按名字归入的那个）', !hidden('workspace:ws-cost') && !hidden('session:s1') && !hidden('session:s2') && !hidden('workspace:ws-titled'), css())
    t('规则进常驻 <style>，不改行的内联 style', qa('[data-row-key]').every((el) => !el.style.display) && qa('style[data-gaea-tree-filter]').length === 1)

    await click(railItem('gaea-memory'))
    await wait(60)
    t('面板型板块（记忆库）：只开面板、切板块，树不过滤', board() === '记忆库' && state.layoutPanel === 'gaea-memory' && !hidden('workspace:ws-code') && !hidden('workspace:ws-plan') && !hidden('workspace:'))
    t('隐私隐藏清单里的书任何板块都摘', hidden('workspace:ws-hidden') && hidden('session:s11'))

    await click(railItem('gaea-wenxue'))
    await wait(60)
    t('文学板块：归入文学的 + 书库根下的都列；别的板块的藏；隐私书仍摘', board() === '文学' && state.layoutPanel === 'gaea-wenxue' && !hidden('workspace:ws-book') && !hidden('workspace:ws-lib') && hidden('workspace:ws-cost') && hidden('session:s1') && hidden('workspace:ws-hidden') && hidden('workspace:ws-plan'))

    // ── 文学建书链 ──
    await click(addBtn)
    const dlg = doc.getElementById('gaea-wx-newbook')
    t('文学板块「添加工作区」= 新建书弹框（接管官方树头部那一枚）', !!dlg && officialAdds.length === 0)
    t('弹框路径文案运行时是单反斜杠', !!dlg && /将建在 C:\\AI\\tuwen 下/.test(dlg.textContent), dlg && dlg.textContent.slice(0, 30))
    await click(doc.getElementById('gaea-wx-newbook-ok'))
    t('空书名不放行', !!doc.getElementById('gaea-wx-newbook') && creates.length === 0)
    await setValue(doc.getElementById('gaea-wx-newbook-name'), '测试书')
    await click(doc.getElementById('gaea-wx-newbook-ok'))
    await wait(500)
    const createCall = calls.find((c) => c.route === '/gaea/wapi/book/create')
    t('建书链：旁车建书骨架（名 + 成人等级）→ 注册书工作区（强制 C:\\AI\\tuwen 下）→ 归入文学并记 settled → 带 wenxue 预设打开',
      !!createCall && createCall.body.name === '测试书' && createCall.body.adultLevel === '全年龄'
      && creates.at(-1) === 'C:\\AI\\tuwen\\测试书'
      && opens.at(-1) && opens.at(-1).id === 'ws-made-1' && opens.at(-1).options && opens.at(-1).options.agentPreset === 'wenxue'
      && posts().some((p) => p.body.assign && p.body.assign['ws-made-1'] && p.body.assign['ws-made-1'].join() === '文学' && p.body.settle.includes('ws-made-1'))
      && !doc.getElementById('gaea-wx-newbook'), JSON.stringify({ createCall: createCall && createCall.body, creates, opens: opens.at(-1) }))

    // ── 新会话按板块预设 ──
    await click(railItem('code'))
    uiWorkspaceStub.startSession()
    await wait(80)
    t('编程板块新会话：落在名下第一个归属工作区、带 code 预设', starts.at(-1) && starts.at(-1).workspaceId === 'ws-default' && starts.at(-1).options.agentPreset === 'code' && Object.keys(starts.at(-1).options).join() === 'agentPreset', JSON.stringify(starts.at(-1)))
    uiWorkspaceStub.startSession('ws-x', { agentPreset: 'plugin-foo', title: 't' })
    t('显式带预设的调用原样放行（插件的「创建插件」/ 自动化任务）', starts.at(-1).workspaceId === 'ws-x' && starts.at(-1).options.agentPreset === 'plugin-foo' && starts.at(-1).options.title === 't')
    uiWorkspaceStub.startSession('ws-code', { title: '带落点' })
    await wait(80)
    t('显式给了工作区就按它、预设仍按板块补上', starts.at(-1).workspaceId === 'ws-code' && starts.at(-1).options.agentPreset === 'code' && starts.at(-1).options.title === '带落点', JSON.stringify(starts.at(-1)))
    await click(addBtn)
    t('非文学板块不接管「添加工作区」（走官方流程）', !doc.getElementById('gaea-wx-newbook') && officialAdds.length === 1)
    await click(railItem('gaea-toolbox'))
    uiWorkspaceStub.startSession()
    t('面板型板块原样放行（不补预设、不找落点）', board() === '工具箱' && starts.at(-1).workspaceId === undefined && starts.at(-1).options === undefined, JSON.stringify(starts.at(-1)))
    await click(railItem('chat'))
    uiWorkspaceStub.startSession()
    await wait(80)
    t('聊天板块：固定落 default-workspace、带 chat 预设', starts.at(-1).workspaceId === 'ws-default' && starts.at(-1).options.agentPreset === 'chat', JSON.stringify(starts.at(-1)))
    const createsBefore = creates.length
    await click(railItem('gaea-proposal'))
    uiWorkspaceStub.startSession()
    await wait(500)
    t('板块还没有工作区（首次使用）：先在默认工作区根下建板块同名工作区并归入本板块，再按板块预设起会话',
      creates.length === createsBefore + 1 && creates.at(-1) === 'C:\\AI\\方案' && starts.at(-1).workspaceId === 'ws-made-2' && starts.at(-1).options.agentPreset === 'proposal'
      && posts().some((p) => p.body.assign && p.body.assign['ws-made-2'] && p.body.assign['ws-made-2'].join() === '方案' && p.body.settle.includes('ws-made-2')), JSON.stringify({ creates: creates.at(-1), starts: starts.at(-1) }))
    t('策略幂等：装过的 startSession 不重复包装', uiWorkspaceStub.startSession.__gaeaBoardPolicy === true)
    let made = null
    await poke(async () => { made = await window.__gaeaBoardCreateWorkspace('编程') }, 80)
    t('板块首页的「新建工作区」：建板块默认工作区并归入本板块（经 window.__gaeaBoardCreateWorkspace）', made === 'ws-made-3' && creates.at(-1) === 'C:\\AI\\编程' && posts().some((p) => p.body.assign && p.body.assign['ws-made-3'] && p.body.assign['ws-made-3'].join() === '编程' && p.body.settle.includes('ws-made-3')), JSON.stringify({ made, creates: creates.at(-1) }))

    // ── 板块跟随活动面板（官方面板清单 / 更多菜单走上游 selectPanel，不经过导轨）──
    await poke(() => state.layoutService.selectPanel('gaea-modelcenter'))
    t('活动面板切到已知板块面板 → 反推板块写回', board() === '模型中心' && window.localStorage.getItem(BOARD_KEY) === '模型中心' && window.__GAEA_BOARD_WS__ === null)
    await poke(() => state.layoutService.selectPanel('dsh-market'))
    t('未映射的面板不改板块', board() === '模型中心')
    await poke(() => state.layoutService.selectPanel('gaea-cost'))
    t('工作区型板块的反推带名下第一个工作区', board() === '造价' && window.__GAEA_BOARD_WS__ === 'ws-cost' && window.__GAEA_BOARD_WS_NAME__ === '丰宁皮革')

    // ── 收起态 ──
    await poke(() => frame.setAttribute('data-sidebar-collapsed', ''))
    t('左列收起：导轨多出「展开侧边栏」钮', !!railItem('sidebar-expand'))
    await poke(() => state.layoutService.selectPanel('gaea-pantheon'), 80)
    t('进入板块时侧栏收起就展开一次（调官方 toggleSidebar）', board() === '众神殿' && toggles.length === 1 && !frame.hasAttribute('data-sidebar-collapsed') && !railItem('sidebar-expand'))
    await poke(() => frame.setAttribute('data-sidebar-collapsed', ''))
    await poke(() => state.layoutService.selectPanel('gaea-pantheon'))
    await poke(() => state.layoutService.selectPanel('gaea-pantheon-room'))
    t('同板块内手动收起不打扰', toggles.length === 1 && !!railItem('sidebar-expand'))
    await click(railItem('sidebar-expand'))
    t('「展开侧边栏」钮调官方 toggleSidebar', toggles.length === 2 && !frame.hasAttribute('data-sidebar-collapsed') && !railItem('sidebar-expand'))

    // ── rAF 兜底 ──
    await click(railItem('gaea-cost'))
    await wait(60)
    const realRaf = window.requestAnimationFrame
    const realCancel = window.cancelAnimationFrame
    let rafCalls = 0
    window.requestAnimationFrame = () => { rafCalls += 1; return 0 } // 永不触发：后台标签 / 被遮挡的窗格
    window.cancelAnimationFrame = () => {}
    const late = row(doc, 'session:s-late', '晚到的会话')
    qa('[data-row-key="session:s3"]')[0].after(late) // wuDesk（编程）名下新挂载的会话行：造价板块该藏
    await wait(450)
    t('rAF 不跑时重算仍有定时器兜底：新挂载的行 450ms 内被规则盖住', rafCalls >= 1 && hidden('session:s-late'), JSON.stringify({ rafCalls, css: css() }))
    window.requestAnimationFrame = realRaf
    window.cancelAnimationFrame = realCancel

    // ── 列表里新出现的工作区：归入当时所在的板块并记 settled ──
    await poke(() => { wsSnap = { items: [...ITEMS, { workspaceId: 'ws-new', title: '新项目', path: 'C:\\AI\\新项目', sessionIds: [] }] }; notify() }, 120)
    t('造价板块里新出现的工作区归入造价并记 settled；树里照列', posts().some((p) => p.body.assign && p.body.assign['ws-new'] && p.body.assign['ws-new'].join() === '造价' && p.body.settle.includes('ws-new')), JSON.stringify(posts().slice(-2).map((p) => p.body)))
    tree.appendChild(row(doc, 'workspace:ws-new', '新项目'))
    await wait(120)
    t('新工作区的行挂上来就被既有规则判过（归入本板块的不藏）', !hidden('workspace:ws-new'))

    // ── 板块标签（hoc 槽 sidebar.session.action）：另起一个根渲染 ──
    if (chipComp && React_) {
      const { createRoot } = createRequire(process.env.GAEA_SMOKE_NODE_MODULES)('react-dom/client')
      const holder = doc.createElement('div')
      doc.body.appendChild(holder)
      const root = createRoot(holder)
      const official = () => React_.createElement('button', { 'data-official': 'new-session' }, '新会话')
      await act(async () => { root.render(React_.createElement(chipComp, { wide: true, children: official() })) })
      const chip = holder.querySelector('[data-gaea-board-chip]')
      t('板块标签：原样渲染官方新会话钮，旁边标出当前板块', !!holder.querySelector('[data-official="new-session"]') && !!chip && chip.getAttribute('data-gaea-board') === board() && chip.textContent.includes(board()) && /当前板块/.test(chip.title), holder.textContent)
      await act(async () => { root.render(React_.createElement(chipComp, { wide: false, children: official() })) })
      t('收起态不画标签，官方钮照旧', !!holder.querySelector('[data-official="new-session"]') && !holder.querySelector('[data-gaea-board-chip]'))
    } else {
      t('板块标签组件已注册', false)
    }

    // ── 「更多」菜单的板块行（list 槽 sidebar.panellist.actions）：另起一个根渲染 ──
    if (menuComp && React_) {
      const { createRoot } = createRequire(process.env.GAEA_SMOKE_NODE_MODULES)('react-dom/client')
      const holder = doc.createElement('div')
      doc.body.appendChild(holder)
      const root = createRoot(holder)
      const dismissals = []
      // owner entries 是 SidebarRoot 递进来的官方面板清单（含 active）——摆五面板 + 一枚非板块行
      const officialEntries = [
        { id: 'gaea-dream', label: '绘梦', pinned: true, active: false },
        { id: 'gaea-modelcenter', label: '模型中心', pinned: true, active: true },
        { id: 'gaea-toolbox', label: '工具箱', pinned: true, active: false },
        { id: 'gaea-memory', label: '记忆库', pinned: true, active: false },
        { id: 'gaea-assign', label: '工作区归属', pinned: true, active: false },
        { id: 'plugins', label: '插件', pinned: true, active: false },
      ]
      await act(async () => { root.render(React_.createElement(menuComp, {
        entries: officialEntries,
        onDismiss: () => { dismissals.push(1) },
        onOpen: () => {},
        onPinnedChange: () => {},
      })) })
      const rows = Array.from(holder.querySelectorAll('[data-stub="MenuItemButton"]'))
      const rowLabels = rows.map((el) => el.textContent)
      t('更多菜单：11 个板块行、顺序与导轨一致、首行带分组线',
        rowLabels.join(',') === ['聊天', '编程', '造价', '方案', '文学', '绘梦', '模型中心', '工具箱', '记忆库', '众神殿', '工作区归属'].join(',')
        && rows[0].getAttribute('data-separator') === 'true'
        && !!rows[0].querySelector('svg[data-gaea-icon="menu-chat"]'), rowLabels.join(','))
      const current = rows.filter((el) => el.getAttribute('data-current') === 'true').map((el) => el.textContent)
      t('当前态：工作区型按板块状态（造价），面板型按官方 entries 的 active（模型中心在列、绘梦不在）',
        current.join(',') === '造价,模型中心', JSON.stringify({ current, board: board() }))
      await act(async () => { rows[7].click() })
      await wait(80)
      t('点「工具箱」行：先收菜单，再派 gaea-open-board → 开面板、板块跟随',
        dismissals.length === 1 && state.layoutPanel === 'gaea-toolbox' && board() === '工具箱', JSON.stringify({ dismissals: dismissals.length, panel: state.layoutPanel, board: board() }))
      await act(async () => { rows[4].click() })
      await wait(80)
      t('点「文学」行：带名下第一本书的目录名切板块、开书架面板', board() === '文学' && window.__GAEA_BOARD_WS_NAME__ === '孺子帝' && state.layoutPanel === 'gaea-wenxue', JSON.stringify({ panel: state.layoutPanel, board: board() }))
      await act(async () => { rows[0].click() })
      await wait(80)
      t('点「聊天」行：切回聊天、开板块首页、固定板块标记上身', board() === '聊天' && state.layoutPanel === 'gaea-board-home' && html.hasAttribute('data-gaea-fixed-board'), JSON.stringify({ panel: state.layoutPanel, board: board() }))
    } else {
      t('更多菜单板块行组件已注册', false)
    }
  },
}
