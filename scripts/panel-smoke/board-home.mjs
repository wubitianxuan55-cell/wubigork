// board-home.mjs — 板块首页冒烟（2026-12-28 用户令「点击板块不再新建会话，切到各自板块的首页」）：
// 挂 gaea-desktop 的 main 槽 gaea-board-home（经 pick 取注册；默认挂的是 Gaea 首页），验：
//   挂出来不建会话、名下工作区按归属列、最近会话的排序与过滤、三个动作各起什么参数的单、
//   空态的去归属 / 新建工作区、宿主路由不在时退回本地缓存。
// 归属走宿主路由 /api/gaea-board-assignments（respond 里有 GET / POST 的替身）。
const ASSIGN_API = '/api/gaea-board-assignments'
const VARIANT = (process.argv.find((a) => a.startsWith('--variant=')) || '').slice(10)
const OFFLINE = VARIANT === 'offline'
// late-host：页面先起（路由不在）、旧数据只在本地；之后宿主半边才热重载出来
const LATE_HOST = VARIANT === 'late-host'
const EMPTY_COST = VARIANT === 'empty'
// fresh-profile：全新浏览器配置（本地缓存是空的）对着一张健康的宿主表，宿主的第一次应答由场景闸住
const FRESH = VARIANT === 'fresh-profile'

const workspaces = [
  { workspaceId: 'ws-code', title: 'Gaea', path: 'C:\\AI\\Gaea', sessionIds: ['s1', 's2', 's3', 's4', 's5'] },
  { workspaceId: 'ws-cost', title: '2632丰宁皮革', path: 'D:\\新工作\\2632丰宁皮革', sessionIds: ['c1'] },
  { workspaceId: 'ws-other', title: '别的项目', path: 'D:\\新工作\\别的项目', sessionIds: ['o1'] },
]
const sessions = {
  ids: ['s1', 's2', 's3', 's4', 's5', 'c1', 'o1'],
  byId: {
    s1: { id: 's1', displayTitle: '最早的一个', blank: false, updatedAt: 1000, parentId: undefined },
    s2: { id: 's2', displayTitle: '最近的一次', blank: false, updatedAt: 5000, parentId: undefined },
    s3: { id: 's3', displayTitle: '新会话', blank: true, updatedAt: 6000, parentId: undefined },
    s4: { id: 's4', displayTitle: '子代理', blank: false, updatedAt: 7000, parentId: 's2' },
    s5: { id: 's5', displayTitle: '归档的', blank: false, updatedAt: 8000, parentId: undefined },
    c1: { id: 'c1', displayTitle: '造价会话', blank: false, updatedAt: 9000, parentId: undefined },
    o1: { id: 'o1', displayTitle: '别的会话', blank: false, updatedAt: 9500, parentId: undefined },
  },
}

export default {
  id: 'gaea-desktop',
  // offline / late-host 变体：插件 apply 之前先把本地缓存写进 localStorage（共享实例在 apply 里建、首屏就读它）
  stubs() {
    if (OFFLINE || LATE_HOST) {
      globalThis.localStorage.setItem('gaea.board-workspaces.v1', JSON.stringify({ version: 2, assignments: { 'ws-other': ['聊天'] }, settled: {} }))
    }
    return {}
  },
  // GET 回归属表；POST 记进 state.posts、按键合并后回整表。offline 变体：路由不在（404）；
  // late-host 变体：路由在 state.hostLive 置真之后才在
  respond(route, body, state) {
    if (route !== ASSIGN_API) return
    if (OFFLINE || (LATE_HOST && !state.hostLive)) return { body: { error: 'not found' }, status: 404 }
    if (!state.store) {
      state.store = EMPTY_COST
        ? { assignments: { 'ws-code': ['编程'] }, settled: {} }
        : FRESH
          ? { assignments: { 'ws-code': ['编程'], 'ws-cost': ['造价'], 'ws-other': ['聊天'] }, settled: { 'ws-code': true, 'ws-cost': true, 'ws-other': true } }
          : { assignments: { 'ws-code': ['编程'], 'ws-cost': ['造价'] }, settled: { 'ws-code': true } }
    }
    if (body && typeof body === 'object' && !body._raw) {
      state.posts = [...(state.posts || []), body]
      for (const [id, list] of Object.entries(body.assign || {})) {
        if (list.length) state.store.assignments[id] = list
        else delete state.store.assignments[id]
      }
      for (const id of body.settle || []) state.store.settled[id] = true
      // import（宿主半边的口径）：宿主这一键为空才采纳，settled 取并
      for (const [id, list] of Object.entries((body.import && body.import.assignments) || {})) {
        if (list.length && !(state.store.assignments[id] || []).length) state.store.assignments[id] = list
      }
      for (const id of (body.import && body.import.settled && Object.keys(body.import.settled)) || []) state.store.settled[id] = true
    }
    const reply = { body: { ok: true, ...state.store } }
    // fresh-profile 变体：场景放行之前宿主不应答（回包是放行前算好的快照，与真实宿主「请求到了才读盘」一致）
    if (FRESH && state.assignHold && !state.assignHold.released) return { ...reply, wait: state.assignHold.promise }
    return reply
  },
  uiWorkspace: (state) => ({
    workspaces: { list: { getSnapshot: () => ({ items: workspaces }) } },
    startSession: (workspaceId, opts) => { state.starts = [...(state.starts || []), { workspaceId, opts }] },
    openSession: (sessionId) => { state.opens = [...(state.opens || []), sessionId] },
  }),
  pick(registered) {
    const home = registered.find((r) => r.name === 'main' && r.key === 'gaea-board-home')
    return {
      Comp: home && home.Comp,
      props: {
        useWorkspaces: (sel) => sel({ items: workspaces, archivedSessionIds: ['s5'] }),
        useSessions: (sel) => sel(sessions),
      },
    }
  },
  async steps(ctx) {
    const { t, click, qa, text, calls, state, window, act, sleep } = ctx
    const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    await act(async () => { await sleep(80) })
    t('注册面：main 槽有 gaea-board-home、不进官方面板清单', state.registered.some((r) => r.name === 'main' && r.key === 'gaea-board-home')
      && !state.registered.some((r) => r.name === 'sidebar.panellist' && r.id === 'gaea-board-home'), JSON.stringify(state.registered.map((r) => r.name + ':' + (r.key || r.id))))
    // 默认板块是「聊天」（fork 没起，__GAEA_BOARD__ 没人写）
    t('板块首页挂出来就有标题、主按钮与三个快捷开始', text().includes('聊天') && !!btn('新会话') && qa('[data-gaea-board-home-quick]').length === 3, text().slice(0, 160))
    t('挂出来不建会话：startSession 一次都没调', (state.starts || []).length === 0, JSON.stringify(state.starts))
    t('起页面就把本配置的旧数据并进宿主（POST import）、以宿主回的整表为准、记成已迁移',
      (state.posts || []).some((p) => p.import) && calls.some((c) => c.route === ASSIGN_API)
      && window.__gaeaBoardAssignments.hosted() === true
      && window.localStorage.getItem('gaea.board-workspaces.host-migrated.v1') !== null, JSON.stringify(calls.map((c) => c.method)) + ' ' + JSON.stringify(state.posts))
    // 切到编程：fork 写的是 window.__GAEA_BOARD__ + gaea-board-changed 事件
    await act(async () => {
      window.__GAEA_BOARD__ = '编程'
      window.dispatchEvent(new window.CustomEvent('gaea-board-changed'))
      await sleep(60)
    })
    const wsNames = qa('.gbm-ws strong').map((el) => el.textContent)
    t('编程名下只列归属里有「编程」的工作区', wsNames.length === 1 && wsNames[0] === 'Gaea', JSON.stringify(wsNames))
    const rows = qa('.gbm-session .gbm-session-title').map((el) => el.textContent)
    t('最近会话按更新时间倒序；空白会话、子代理会话、归档会话不列', JSON.stringify(rows) === JSON.stringify(['最近的一次', '最早的一个']), JSON.stringify(rows))
    t('「继续」指向名下最近的一个会话', text().includes('继续「最近的一次」'), text().slice(0, 200))

    await click(btn('新会话'))
    t('点「新会话」：按板块预设 code 在名下工作区起会话、不预填', (state.starts || []).length === 1
      && state.starts[0].workspaceId === 'ws-code' && state.starts[0].opts && state.starts[0].opts.agentPreset === 'code'
      && state.starts[0].opts.prompt === undefined, JSON.stringify(state.starts))

    await click(qa('[data-gaea-board-home-quick]')[1])
    t('点快捷开始：同一工作区 + code 预设 + 预填提示词（替换已有草稿）、不直接发', (state.starts || []).length === 2
      && state.starts[1].workspaceId === 'ws-code' && state.starts[1].opts.agentPreset === 'code'
      && typeof state.starts[1].opts.prompt === 'string' && state.starts[1].opts.whenDraftExists === 'replace', JSON.stringify(state.starts))

    await click(qa('.gbm-session')[0])
    t('点最近会话：openSession 那个会话', JSON.stringify(state.opens) === JSON.stringify(['s2']), JSON.stringify(state.opens))

    // 别的端改了归属（宿主那份变了）：拉一次就跟上——各端共用同一份
    state.store.assignments['ws-other'] = ['编程']
    await act(async () => { await window.__gaeaBoardAssignments.refresh(); await sleep(60) })
    const synced = qa('.gbm-ws strong').map((el) => el.textContent)
    t('宿主那份变了（别的端改的）：拉一次就跟上', JSON.stringify(synced) === JSON.stringify(['Gaea', '别的项目']), JSON.stringify(synced))
    t('拉回来的也落进本地缓存（下次首屏用的是宿主那一份）', JSON.stringify(JSON.parse(window.localStorage.getItem('gaea.board-workspaces.v1')).assignments['ws-other']) === JSON.stringify(['编程']))

    // 数据库直达（2026-12-29 用户令「造价模式和方案模式首页增加各自的数据库入口」）：
    // 造价 / 方案首页有库面板直达钮、其余板块没有；点了 selectPanel 到各自库面板
    await act(async () => {
      window.__GAEA_BOARD__ = '造价'
      window.dispatchEvent(new window.CustomEvent('gaea-board-changed'))
      await sleep(60)
    })
    t('造价首页有数据库直达钮（造价数据库）', qa('[data-gaea-board-home-db]').length === 1 && text().includes('造价数据库'), text().slice(0, 200))
    await click(qa('[data-gaea-board-home-db]')[0])
    t('点数据库直达：selectPanel 到造价库面板', state.layoutPanel === 'gaea-cost-db', String(state.layoutPanel))
    await act(async () => {
      window.__GAEA_BOARD__ = '方案'
      window.dispatchEvent(new window.CustomEvent('gaea-board-changed'))
      await sleep(60)
    })
    await click(qa('[data-gaea-board-home-db]')[0])
    t('方案首页同款：直达方案库面板', state.layoutPanel === 'gaea-proposal-db', String(state.layoutPanel))
    await act(async () => {
      window.__GAEA_BOARD__ = '编程'
      window.dispatchEvent(new window.CustomEvent('gaea-board-changed'))
      await sleep(60)
    })
    t('编程 / 聊天首页没有数据库直达钮', qa('[data-gaea-board-home-db]').length === 0, String(qa('[data-gaea-board-home-db]').length))
  },
  variants: {
    // 全新浏览器配置（本地缓存为空）对着一张健康的宿主表，宿主第一次应答被闸住（2026-12-28 实测的原型：
    // 清了缓存的测试页面加载 12 秒后共享表里 13 个工作区全在「文学」名下——启动逻辑抢在宿主表回来之前
    // 按空表做了决定）。这里钉共享模块的契约：第一次同步做完之前 synced() 为假、whenSynced() 不放行；
    // 做完之后读到的就是宿主那张表；空表期间共享模块自己不发出任何按键写入。
    'fresh-profile': {
      seedState: (() => {
        let release = () => {}
        const promise = new Promise((resolve) => { release = resolve })
        return { assignHold: { promise, release, released: false } }
      })(),
      async steps(ctx) {
        const { t, state, window, act, sleep, calls, qa } = ctx
        const api = window.__gaeaBoardAssignments
        const names = () => qa('.gbm-ws strong').map((el) => el.textContent)
        await act(async () => { await sleep(120) })
        t('本地缓存是空的', window.localStorage.getItem('gaea.board-workspaces.v1') === null)
        t('宿主还没应答：synced() 为假、读到的是空表', !!api && typeof api.synced === 'function' && api.synced() === false
          && Object.keys(api.read().assignments).length === 0 && Object.keys(api.read().settled).length === 0, JSON.stringify(api && api.read()))
        let released = false
        const when = api.whenSynced().then(() => { released = true })
        await act(async () => { await sleep(60) })
        t('whenSynced() 在宿主应答之前不放行', released === false)
        t('空表期间只发出了一单空的 import（拉取排在它后面的同一条队列里），没有任何按键写入（assign / settle）',
          (state.posts || []).every((p) => p.import && !p.assign && !p.settle)
          && calls.filter((c) => c.route === ASSIGN_API).length === 1 && calls.find((c) => c.route === ASSIGN_API).method === 'POST', JSON.stringify(state.posts) + ' ' + JSON.stringify(calls.filter((c) => c.route === ASSIGN_API).map((c) => c.method)))
        state.assignHold.released = true
        state.assignHold.release()
        await act(async () => { await when; await sleep(120) })
        t('宿主应答后 synced() 为真、whenSynced() 放行', api.synced() === true && released === true)
        t('读到的就是宿主那张表（三个工作区各有归属、全部已定）', JSON.stringify(api.read()) === JSON.stringify(state.store), JSON.stringify(api.read()))
        t('全程没有发出任何按键写入——没有哪个工作区被扫进别的板块', !(state.posts || []).some((p) => p.assign || p.settle), JSON.stringify(state.posts))
        t('首屏列表以宿主表为准：聊天名下只有「别的项目」', JSON.stringify(names()) === JSON.stringify(['别的项目']), JSON.stringify(names()))
        t('拉回来的表落进本地缓存（下次首屏不再是一张空表）', JSON.stringify(JSON.parse(window.localStorage.getItem('gaea.board-workspaces.v1') || '{}').settled) === JSON.stringify(state.store.settled))
        t('不建会话', (state.starts || []).length === 0, JSON.stringify(state.starts))
      },
    },
    // 空态：归属里没有「造价」的工作区 → 去归属（切到 gaea-assign）/ 新建工作区（经 fork 挂的全局桥，建完直接起会话）
    empty: {
      async steps(ctx) {
        const { t, click, qa, text, state, window, act, sleep } = ctx
        const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
        await act(async () => { await sleep(80) })
        await act(async () => {
          window.__GAEA_BOARD__ = '造价'
          window.dispatchEvent(new window.CustomEvent('gaea-board-changed'))
          await sleep(60)
        })
        t('空态：说明文字 + 去归属 + 新建工作区，主按钮与快捷开始禁用', qa('.gbm-ws').length === 0 && !!btn('去归属') && qa('[data-gaea-board-home-create]').length === 1
          && qa('[data-gaea-board-home-new]')[0].disabled === true, text().slice(0, 200))
        let created = ''
        window.__gaeaBoardCreateWorkspace = async (label) => { created = label; return 'ws-new' }
        await click(qa('[data-gaea-board-home-create]')[0])
        t('点新建工作区：经全局桥建「造价」工作区，建完按 cost 预设在里面起会话', created === '造价' && (state.starts || []).length === 1
          && state.starts[0].workspaceId === 'ws-new' && state.starts[0].opts.agentPreset === 'cost', JSON.stringify({ created, starts: state.starts }))
        await click(btn('去归属'))
        t('点去归属：切到工作区归属面板', state.layoutPanel === 'gaea-assign', String(state.layoutPanel))
      },
    },
    // 宿主路由不在（旧宿主半边 / 没有数据家）：退回 localStorage 的同一份缓存，界面照常能用
    offline: {
      async steps(ctx) {
        const { t, qa, text, state, window, act, sleep } = ctx
        await act(async () => { await sleep(80) })
        const wsNames = qa('.gbm-ws strong').map((el) => el.textContent)
        t('宿主路由不在：首屏用本地缓存（聊天名下是本地归属的那个工作区）', wsNames.length === 1 && wsNames[0] === '别的项目', JSON.stringify(wsNames) + ' | ' + text().slice(0, 120))
        t('共享实例在、但不算宿主在线', !!window.__gaeaBoardAssignments && window.__gaeaBoardAssignments.hosted() === false)
        await act(async () => { await sleep(60) })
        t('路由不在时不记「已迁移」（下次宿主半边起来再并）', window.localStorage.getItem('gaea.board-workspaces.host-migrated.v1') === null)
        t('路由不在时不建会话', (state.starts || []).length === 0)
      },
    },
    // 路由晚于页面起来（先发了客户端包、宿主半边后热重载）：页面先按本地旧数据画；路由一出来，
    // 下一次拉取必须先把旧数据并进宿主再以宿主为准——顺序反了会被宿主的空表把旧数据冲掉（2026-12-28 复核时抓到）
    'late-host': {
      async steps(ctx) {
        const { t, qa, state, window, calls, act, sleep } = ctx
        const names = () => qa('.gbm-ws strong').map((el) => el.textContent)
        await act(async () => { await sleep(80) })
        t('路由还没出来：页面按本地旧数据画', JSON.stringify(names()) === JSON.stringify(['别的项目']), JSON.stringify(names()))
        state.hostLive = true // 宿主半边此刻热重载出来
        await act(async () => { await window.__gaeaBoardAssignments.refresh(); await sleep(80) })
        t('路由出来后的第一次拉取：先把旧数据并进宿主（POST import 带着本地那张表）', (state.posts || []).some((p) => p.import && p.import.assignments && p.import.assignments['ws-other']), JSON.stringify(state.posts))
        t('并完以宿主为准——旧归属还在，没被空表冲掉', JSON.stringify(names()) === JSON.stringify(['别的项目']) && !!state.store.assignments['ws-other'], JSON.stringify(names()) + ' ' + JSON.stringify(state.store))
        t('此后记成已迁移、算宿主在线', window.localStorage.getItem('gaea.board-workspaces.host-migrated.v1') !== null && window.__gaeaBoardAssignments.hosted() === true)
        // 起页面时迁移之后紧跟着拉一次（synced() 不等到 15 秒定时 / 回前台才为真）：路由不在 → 迁移的 import 404、
        // 拉取段里再并一次 404 + GET 404；路由出来后这次 refresh = 一单 import + 一单 GET
        t('这次拉取只发了一单 import + 一单 GET（迁移与拉取同在一个队列段里，没有自己等自己）',
          JSON.stringify(calls.filter((c) => c.route === ASSIGN_API).slice(-2).map((c) => c.method)) === JSON.stringify(['POST', 'GET'])
          && JSON.stringify(calls.filter((c) => c.route === ASSIGN_API).map((c) => c.method)) === JSON.stringify(['POST', 'POST', 'GET', 'POST', 'GET']), JSON.stringify(calls.map((c) => c.method)))
      },
    },
  },
}
