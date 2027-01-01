// memory.mjs — 记忆库面板冒烟：三层目录（全局 / 模式·模式级+工作空间 / 回收站）与状态
// 形态（固化 / 失效 / 回收站）、检索、详情与操作（读 / 固化）、记一条便签（拆三段、选
// 落点、近邻拦截 →「仍存为新条」）、会话视角预览；私密保护：限制级文学工作空间记忆
//（书架分级≠全年龄）默认遮蔽，详情/预览给「显示」放行，头部开关一键放开/收回；
// 变体 error=库打不开时如实报错不出树；shelf-fail=书架拉不到→文学工作空间全遮（保护优先）；
// fb-error=反馈池打不开的报错态；level-conflict=书架分级路径/书名两源打架时遮蔽判定与档位展示同源。
const ROUTE = '/api/gaea-memory'
const SHELF_ROUTE = '/gaea/wapi/shelf'

const mk = (key, title, summary, extra) => ({
  key, name: key.split('/').pop(), title, summary, type: 'project', typeLabel: '项目', pinned: false, tags: [], origin: 'manual',
  status: 'active', level: 'global', levelLabel: '全局', mode: '', modeLabel: '', ws: '', wsName: '', wsPath: '',
  created: 1797000000000, updated: 1797300000000, useCount: 0, lastUsed: 0, invalidReason: '', supersededBy: '', archivedAt: 0, session: '',
  ...extra,
})
const G1 = mk('global///回复要简洁', '回复要简洁', '用户要短回答，先给结论', { type: 'user', typeLabel: '用户' })
const WM = mk('mode/wenxue//对白不加引号', '对白不加引号', '文学板块的所有作品对白不加引号', { level: 'mode', levelLabel: '模式级', mode: 'wenxue', modeLabel: '文学', pinned: true, status: 'pinned' })
const WW = mk('workspace/wenxue/c--books-日本之家/日本之家人物', '日本之家的人物', '主角妹妹叫小雪', {
  level: 'workspace', levelLabel: '本工作空间', mode: 'wenxue', modeLabel: '文学', ws: 'c--books-日本之家', wsName: '日本之家', wsPath: 'C:/Books/日本之家', useCount: 3, origin: 'agent',
})
// 全年龄的文学工作空间条目：防误伤回归线（遮蔽判定按路径命中「全年龄」→ 不遮）
const WWS = mk('workspace/wenxue/c--books-清风书馆/清风书馆笔记', '清风书馆的笔记', '清风书馆的读书笔记摘录', {
  level: 'workspace', levelLabel: '本工作空间', mode: 'wenxue', modeLabel: '文学', ws: 'c--books-清风书馆', wsName: '清风书馆', wsPath: 'C:/Books/清风书馆',
})
const CM = mk('mode/cost//取费规矩', '取费规矩', '按定额取费', { level: 'mode', levelLabel: '模式级', mode: 'cost', modeLabel: '造价' })
// 书架分级两源打架的夹具（level-conflict 变体用）：路径命中「成人」→ 该遮；
// 书名却命中「全年龄」→ 档位展示若按书名优先就会把已遮蔽的卡标成全年龄
const DC = mk('workspace/wenxue/c--books-双面书/双面书设定', '双面书的设定', '双面书的人物设定', {
  level: 'workspace', levelLabel: '本工作空间', mode: 'wenxue', modeLabel: '文学', ws: 'c--books-双面书', wsName: '双面书', wsPath: 'D:/Books/双面书',
})
const INV = mk('mode/cost//旧取费口径', '旧取费口径', '按老定额', { level: 'mode', levelLabel: '模式级', mode: 'cost', modeLabel: '造价', status: 'invalid', invalidReason: '已被新规矩取代' })
const ARC = mk('global///作废条目', '作废条目', '已归档', { status: 'archived', archivedAt: 1797100000000 })
const ENTRIES = [G1, WM, WW, WWS, CM, INV, ARC]
const SHELF_BOOKS = [
  { name: '日本之家', path: 'C:/Books/日本之家', adultLevel: '深度成人（无限制）' },
  { name: '清风书馆', path: 'C:/Books/清风书馆', adultLevel: '全年龄' },
]
// 遮蔽卡的 data-key 是不透明形（客户端 opaqueKey，同名同式）：条目名本身是内容提示，不能进 DOM 属性。
// 遮蔽卡定位不靠 data-key（那上面不再有原文），靠 aria-label 里的书名（书名不是被遮内容）。
const opaqueKeyOf = (key) => { let h = 5381; for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0; return 'm' + h.toString(36) }
const maskedCardOf = (qa) => qa('.gm-card.is-masked').find((c) => (c.getAttribute('aria-label') || '').includes('日本之家'))
const entriesAll = (state) => [...ENTRIES, ...(state.extraEntries || [])]
const BODIES = { 日本之家人物: '主角的妹妹叫小雪，住在札幌。', 对白不加引号: '所有人物对白直接写，不用引号包裹。' }
const PREVIEW_TEXT = '## 记忆\n\n【固化记忆】\n- 对白不加引号 [MEM:对白不加引号]：所有人物对白直接写，不用引号包裹。\n\n## 记忆索引\n\n### 全局（1）\n- 回复要简洁 [MEM:回复要简洁]：用户要短回答，先给结论\n\n### 本工作空间（日本之家）（1）\n- 日本之家的人物 [MEM:日本之家人物]：主角妹妹叫小雪\n'

// state.registered 只带 name/id/key（run.mjs 的投影，没有 label/order）；登记的完整
// 元数据经 pick 钩子拿（返回空对象 = 照旧挂 main）。
let registeredAll = []

export default {
  id: 'gaea-memory',
  pick(registered) { registeredAll = registered; return {} },
  respond(route, body, state) {
    if (route === SHELF_ROUTE) {
      if (state.shelfFail) return { status: 503 } // 文学面拉不到：面板按「书查不到」的保护优先口径全遮
      return { body: { ok: true, books: state.shelfBooks || SHELF_BOOKS } }
    }
    // 自我进化反馈（时间线、详情与批量归档/删除；全在内存里模拟宿主文件动作）
    if (route === '/api/gaea-selfevo') {
      if (state.failSelfevo) return { ok: false, error: { code: 'internal', message: '反馈池打不开' } }
      const ep = body && body.endpoint
      const p2 = (body && body.payload) || {}
      if (!state.fbItems) state.fbItems = [
        { id: 'fbseed-b', title: '旧旁车进程不退出', detail: 'y', target: 'mcp', targetName: 'gaea-wenxue-sidecar', kind: 'bug', severity: 'medium', origin: 'model', status: 'fixed', resolution: 'commit abc1234（验证绿）', occurrences: 2, createdAt: '2026-12-25T14:00:00Z', updatedAt: '2026-12-26T02:00:00Z' },
        { id: 'fbseed-a', title: '文学书架接口偶发秒级延迟', detail: 'x', target: 'mcp', targetName: 'gaea-wenxue-sidecar', kind: 'bug', severity: 'medium', origin: 'developer', status: 'new', resolution: '', occurrences: 1, createdAt: '2026-12-25T14:00:00Z', updatedAt: '2026-12-25T14:00:00Z' },
        { id: 'fbseed-c', title: '建议把导出改成富文本', detail: 'z', target: 'plugin', targetName: 'gaea-desktop', kind: 'change', severity: 'low', origin: 'model', status: 'ask', resolution: '拿不准：改默认导出格式动用户习惯，留白天问用户', occurrences: 1, createdAt: '2026-12-25T15:00:00Z', updatedAt: '2026-12-26T02:00:00Z' },
        { id: 'fbseed-e', title: '文学会话把反馈通道当书稿记事本', detail: 'w', target: 'tool', targetName: 'ai_feedback', kind: 'other', severity: 'low', origin: 'model', status: 'wontfix', resolution: '判定为误用不是缺陷：工具描述已补「只提 Gaea 工程/产品反馈」口径', occurrences: 1, createdAt: '2026-12-26T03:00:00Z', updatedAt: '2026-12-26T03:10:00Z' },
        { id: 'fbseed-d', title: '已归档旧问题', detail: 'd', target: 'ui', targetName: 'gaea-memory', kind: 'bug', severity: 'low', origin: 'model', status: 'fixed', resolution: '已处理', occurrences: 1, createdAt: '2026-12-20T10:00:00Z', updatedAt: '2026-12-21T10:00:00Z', archived: true },
      ]
      if (!state.fbReports) state.fbReports = [
        { name: '2026-12-26.md', size: 900, mtime: 1798000000000, archived: false },
        { name: '2026-12-24.md', size: 700, mtime: 1797800000000, archived: true },
      ]
      if (ep === 'pool') {
        return {
          value: {
            items: state.fbItems.map((x) => ({ ...x })),
            user: { count: 4, recent: [
              // 用户原声时间戳的四种真实/边界形状：ISO 串（带空格）、数字毫秒（gaea-desktop
              // 落盘原形）、数字串秒级、解析不出的垃圾串（展示层要如实写「时间未知」）
              { ts: '2026-12-25 21:00', type: 'bug', text: '造价面板分页在窄屏溢出', preset: 'cost', sessionId: '' },
              { ts: 1798212600000, type: 'suggestion', text: '检索结果想按相关度排序', preset: '', sessionId: '' },
              { ts: '1798207200', type: 'bug', text: '导出表格想带单位列', preset: '', sessionId: '' },
              { ts: '不是时间', type: 'other', text: '语音想记住上次音色', preset: '', sessionId: '' },
            ] },
          },
        }
      }
      if (ep === 'reports') return { value: { list: state.fbReports.map((x) => ({ ...x })) } }
      // stats/lessons（P1 看板件替身）：池总览 + 经验库只读回显
      if (ep === 'stats') {
        return {
          value: {
            totals: { active: 4, archived: 1, user: 4 },
            byStatus: { new: 1, ask: 1, fixed: 2, wontfix: 1 },
            byTarget: { mcp: 2, plugin: 1, tool: 1, ui: 1 },
            topOccurrences: [{ id: 'fbseed-b', title: '旧旁车进程不退出', occurrences: 2 }],
            lessons: 2,
            dupes: [{ a: 'fbseed-a', b: 'fbseed-c', titles: ['文学书架接口偶发秒级延迟', '建议把导出改成富文本'] }],
          },
        }
      }
      if (ep === 'lessons') return { value: { text: '# 夜间消化经验库\n\n- [2027-01-01] cue: 测试情境\n  lesson: 测试操作\n  evidence: 测试\n  confidence: 高\n', mtimeMs: 1798000000000, bytes: 120, entries: 1 } }
      if (ep === 'report') {
        const name = String(p2.name || '')
        return { value: { name, text: `# 自我进化晨报 ${name.replace(/\.md$/, '')}\n- [fbseed-b] 旧旁车进程不退出 → 提交 abc1234（验证绿）` } }
      }
      if (ep === 'answer') {
        const hit = state.fbItems.find((x) => x.id === p2.id)
        if (!hit) return { ok: false, error: { code: 'internal', message: '反馈不存在' } }
        if (hit.status !== 'ask') return { ok: false, error: { code: 'internal', message: `只有「白天问」里的反馈可以回答（当前状态：${hit.status}）` } }
        const decision = String(p2.decision || '')
        if (!['proceed', 'decline', 'custom'].includes(decision)) return { ok: false, error: { code: 'internal', message: '请选择处理方向' } }
        const typed = String(p2.text || '').trim()
        if (decision === 'custom' && !typed) return { ok: false, error: { code: 'internal', message: '自定义回答不能为空' } }
        const label = { proceed: '同意建议，继续处理', decline: '不处理', custom: '按用户回答处理' }[decision]
        const text = typed || (decision === 'decline' ? '不采纳，这条不再处理。' : '同意现有建议，请按反馈中给出的方向继续处理。')
        hit.resolution = `${hit.resolution || ''}\n【2026-12-28 白天回答｜${label}】${text}`
        hit.daytimeAnswer = { decision, text, answeredAt: '2026-12-28T08:30:00.000Z' }
        hit.status = 'new'
        hit.updatedAt = '2026-12-28T08:30:00.000Z'
        state.fbAnswers = [...(state.fbAnswers || []), { id: hit.id, decision, text }]
        return { value: { item: { ...hit } } }
      }
      if (ep === 'archive' || ep === 'restore' || ep === 'delete') {
        let changed = 0, missing = 0
        for (const target of p2.targets || []) {
          if (target.type === 'feedback') {
            const hit = state.fbItems.find((x) => x.id === target.id)
            if (!hit) { missing++; continue }
            if (ep === 'delete') state.fbItems = state.fbItems.filter((x) => x.id !== target.id)
            else hit.archived = ep === 'archive'
            changed++
          } else if (target.type === 'report') {
            const hit = state.fbReports.find((x) => x.name === target.name)
            if (!hit) { missing++; continue }
            if (ep === 'delete') state.fbReports = state.fbReports.filter((x) => x.name !== target.name)
            else hit.archived = ep === 'archive'
            changed++
          }
        }
        return { value: { changed, missing } }
      }
      return { ok: false, error: { code: 'internal', message: '未知 endpoint: ' + String(ep) } }
    }
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    const p = (body && body.payload) || {}
    if (ep === 'inventory') {
      if (state.failInventory) return { ok: false, error: { code: 'internal', message: '记忆库还没打开' } } // 宿主口径：HTTP 200 + {ok:false}

      return {
        value: {
          root: 'C:/AI/Gaea/home/storages/gaea-memory', revision: 7, entries: entriesAll(state).map((e) => ({ ...e })),
          workspaces: [{ mode: 'wenxue', ws: 'c--books-日本之家', path: 'C:/Books/日本之家', name: '日本之家', count: 1 }, { mode: 'wenxue', ws: 'c--books-清风书馆', path: 'C:/Books/清风书馆', name: '清风书馆', count: 1 }], problems: [],
          modes: [{ mode: 'chat', label: '聊天' }, { mode: 'standard', label: '通用编程' }, { mode: 'code', label: '编程工作台' }, { mode: 'cost', label: '造价' }, { mode: 'proposal', label: '方案' }, { mode: 'wenxue', label: '文学' }],
          engine: { embed: { on: true, model: 'bge-m3', reason: '' }, rerank: { on: true, model: 'bge-reranker-v2-m3', reason: '' } }, pendingVectors: 0,
        },
      }
    }
    if (ep === 'status') return { value: { embed: { on: true, ready: true, model: 'bge-m3', baseUrl: 'http://localhost:8080/v1', reason: '', lastError: '' }, rerank: { on: true, ready: true, model: 'bge-reranker-v2-m3', baseUrl: 'http://localhost:8080/v1', reason: '', lastError: '' }, pendingVectors: 0 } }
    if (ep === 'read') {
      // 竞态守卫回归（E2）用：state.gateKey 指的这次 read 用 promise 闸住不放，模拟慢响应
      if (state.gateWait && p.key === state.gateKey) {
        const gate = state.gateWait
        state.gateKey = null
        state.gateWait = null
        return { wait: gate }
      }
      const e = entriesAll(state).find((x) => x.key === p.key) || { ...WM, key: p.key, name: String(p.key).split('/').pop() }
      return { value: { entry: { ...e, pinned: state.pinnedKey === e.key ? state.pinned : e.pinned, body: BODIES[e.name] || '', path: 'C:/AI/Gaea/home/storages/gaea-memory/' + e.name + '.md' } } }
    }
    if (ep === 'search') {
      state.queries = [...(state.queries || []), p.query]
      return { value: { hits: String(p.query).includes('小雪') ? [{ ...WW, score: 0.0328, dense: 0.81, coverage: 1, reranked: false }] : [] } }
    }
    if (ep === 'setPinned') {
      state.pinnedKey = p.key
      state.pinned = p.pinned
      const e = entriesAll(state).find((x) => x.key === p.key)
      return { value: { entry: { ...e, pinned: p.pinned, body: BODIES[e.name] || '', path: 'x' } } }
    }
    if (ep === 'save') {
      state.saves = [...(state.saves || []), p]
      if (!p.force) return { value: { saved: false, near: [{ ...WM, score: 1, sameName: false }], name: '对白口径', updating: null } }
      return { value: { saved: true, entry: { ...WM, key: 'mode/wenxue//对白口径', name: '对白口径', title: '对白口径', summary: '文学板块所有作品对白不加引号', body: '所有人物对白直接写，不用引号包裹。', path: 'y' }, near: [{ ...WM, score: 1 }] } }
    }
    if (ep === 'preview') {
      state.preview = p
      return { value: { scope: { mode: p.mode }, text: PREVIEW_TEXT, visible: [G1, WM, WW] } }
    }
  },
  variants: {
    error: {
      seedState: { failInventory: true },
      async steps({ t, qa, text }) {
        t('库打不开：如实报错', qa('.gm-error').length === 1 && text().includes('出错：记忆库还没打开'), text().slice(0, 200))
        t('库打不开：不出目录树', qa('.gm-tree').length === 0 && qa('.gm-card').length === 0)
      },
    },
    'shelf-fail': {
      seedState: { shelfFail: true },
      async steps({ t, qa, text, sleep, act }) {
        const settle = async (ms = 60) => { await act(async () => { await sleep(ms) }) }
        await settle(80)
        const privBtn = () => qa('.gm-head-actions button').find((b) => (b.textContent || '').includes('私密保护'))
        t('书架拉不到：文学工作空间条目一律按限制级遮蔽（保护优先，全年龄书也不例外）', qa('.gm-card.is-masked').length === 2 && (privBtn().textContent || '').includes('私密保护 2'), privBtn() && privBtn().textContent)
        t('非文学条目不受牵连', text().includes('用户要短回答，先给结论') && text().includes('对白不加引号') && text().includes('取费规矩'))
      },
    },
    'fb-error': {
      seedState: { failSelfevo: true },
      async steps({ t, qa, click, text, sleep, act }) {
        const settle = async (ms = 60) => { await act(async () => { await sleep(ms) }) }
        await settle(40)
        await click(qa('.gm-tool-link')[1])
        await settle(80)
        t('反馈池打不开：如实报错，不出时间线与批量工具栏', qa('.gm-fb-error').length === 1 && (qa('.gm-fb-error')[0].textContent || '').includes('反馈池打不开') && qa('.gm-fb-timeline').length === 0 && qa('.gm-fb-toolbar').length === 0, qa('.gm-fb-error')[0] && qa('.gm-fb-error')[0].textContent)
      },
    },
    'level-conflict': {
      seedState: {
        shelfBooks: [
          ...SHELF_BOOKS,
          { name: '别的书', path: 'D:/Books/双面书', adultLevel: '成人' },
          { name: '双面书', path: 'X:/不相干路径', adultLevel: '全年龄' },
        ],
        extraEntries: [DC],
      },
      async steps({ t, click, qa, sleep, act }) {
        const settle = async (ms = 60) => { await act(async () => { await sleep(ms) }) }
        await settle(80)
        const masked = qa('.gm-card.is-masked').find((c) => (c.getAttribute('aria-label') || '').includes('双面书'))
        t('路径分级命中限制级 → 卡遮蔽（遮蔽判定按路径优先）', !!masked && qa('.gm-card.is-masked').length === 2)
        const button = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
        await click(masked)
        await settle(40)
        const detail = qa('.gm-detail')[0]
        t('遮蔽详情的档位文案与判定同源：按路径报「成人」，不按书名误报「全年龄」', !!detail && (detail.textContent || '').includes('（成人）') && !(detail.textContent || '').includes('（全年龄）') && !(detail.textContent || '').includes('成人档'), detail && detail.textContent.slice(0, 160))
      },
    },
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, text, calls, state, sleep, act, window } = ctx
    const lastCall = (ep) => [...calls].reverse().find((x) => x.body && x.body.endpoint === ep)
    const settle = async (ms = 60) => { await act(async () => { await sleep(ms) }) }
    const button = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    const field = (label) => qa('.gm-field').find((el) => (el.textContent || '').startsWith(label))

    // ── 注册面与走线 ──
    const reg = state.registered || []
    const plist = registeredAll.find((r) => r.name === 'sidebar.panellist' && r.id === 'gaea-memory')
    t('main + sidebar.panellist 双登记（导轨 selectPanel 靠后者找到面板；标签「记忆库」排 54）', reg.some((r) => r.name === 'main' && r.key === 'gaea-memory') && !!plist && plist.label === '记忆库' && plist.order === 54 && typeof plist.Comp === 'function', JSON.stringify([reg.map((r) => [r.name, r.key || r.id]), plist && [plist.label, plist.order]]))
    t('走线：面板数据全走 POST /api/gaea-memory {endpoint, payload}；书架分级走 GET /gaea/wapi/shelf', calls.length > 0 && calls.filter((c) => c.route === ROUTE).every((c) => c.method === 'POST' && c.body && typeof c.body.endpoint === 'string' && c.body.payload && typeof c.body.payload === 'object') && calls.some((c) => c.route === SHELF_ROUTE && c.method === 'GET'))

    // ── 书架分级只拉一次（E5）：reload 换新数组不重拉，卸载/依赖变化时掐掉在途请求 ──
    t('书架分级在出现文学工作空间记忆后拉一次', calls.filter((c) => c.route === SHELF_ROUTE).length === 1, `shelf calls=${calls.filter((c) => c.route === SHELF_ROUTE).length}`)
    await click(qa('.gm-btn.gm-refresh')[0])
    await settle(60)
    t('刷新（reload）后书架分级不重拉', calls.filter((c) => c.route === SHELF_ROUTE).length === 1, `shelf calls=${calls.filter((c) => c.route === SHELF_ROUTE).length}`)

    // ── 头部与馆藏：主任务先出现，运行细节收进工具抽屉 ──
    t('标题在', text().includes('记忆库') && text().includes('三层隔离'))
    await settle(40)
    const labelOf = (el) => (el?.querySelector('span')?.textContent || '').trim()
    const scopeButton = (label) => qa('.gm-scope-filter').find((b) => labelOf(b) === label)
    const statusButton = (label) => qa('.gm-rail-status .gm-filter').find((b) => labelOf(b) === label)
    const scopeNav = qa('.gm-scope-filter').map((b) => (b.textContent || '').replace(/\s+/g, '').trim())
    const statusNav = qa('.gm-rail-status .gm-filter').map((b) => (b.textContent || '').replace(/\s+/g, '').trim())
    t('馆藏摘要：6 在用；范围与状态各有独立入口', (qa('.gm-rail-total')[0]?.textContent || '').replace(/\s+/g, ' ').trim() === '6条' && scopeNav.join('|') === '全部记忆6|全局1|模式级3|工作空间2' && statusNav.join('|') === '全部6|已固化1|已失效1|回收站1', `${scopeNav.join(' | ')} // ${statusNav.join(' | ')}`)
    t('默认不展开阅读台，主区先给检索与目录', !qa('.gm-root')[0].classList.contains('has-inspector') && qa('.gm-tree').length === 1 && !!qa('input[aria-label="搜索记忆"]')[0])
    t('工具入口只报摘要：检索引擎 2 项就绪', (qa('.gm-tool-link')[0]?.textContent || '').includes('2 项就绪') && !qa('.gm-engine-card').length, qa('.gm-tool-link')[0] && qa('.gm-tool-link')[0].textContent)
    await click(qa('.gm-tool-link')[0])
    await settle(30)
    const engineCards = qa('.gm-engine-card').map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
    t('检索引擎抽屉：向量 bge-m3 与精排 bge-reranker-v2-m3 就绪', qa('.gm-status-panel').length === 1 && engineCards.some((c) => c.includes('向量检索') && c.includes('bge-m3') && c.includes('就绪')) && engineCards.some((c) => c.includes('精排') && c.includes('bge-reranker-v2-m3') && c.includes('就绪')), engineCards.join(' | '))
    await click(qa('.gm-inspector-close')[0])
    await settle(20)

    // ── 全部记忆：默认给一张统一列表，范围不再摊成目录树 ──
    t('默认就是「全部记忆」：范围高亮、标题一致、单张列表', labelOf(qa('.gm-scope-filter.is-active')[0]) === '全部记忆' && (qa('.gm-section-title')[0]?.textContent || '').trim() === '全部记忆' && qa('.gm-flat-list').length === 1 && qa('.gm-card').length === 6 && qa('.gm-group').length === 0 && qa('.gm-ws').length === 0, `${qa('.gm-section-title')[0]?.textContent} / ${qa('.gm-card').length}`)
    t('全部列表不按层级拆段，条目只在元信息里标明归属', text().includes('工作空间 · 日本之家') && text().includes('工作空间 · 清风书馆') && text().includes('模式 · 文学') && qa('.gm-card-scope').length === 6 && !text().includes('作废条目'))
    const wsCard = maskedCardOf(qa)
    t('私密保护：限制级念卡遮蔽（标题换名 + 摘要藏住 + 归属仍在），全年龄的文学工作空间条目不遮', !!wsCard && wsCard.classList.contains('is-masked') && (wsCard.textContent || '').includes('限制级记忆') && (wsCard.textContent || '').includes('内容已遮蔽') && !(wsCard.textContent || '').includes('小雪') && (wsCard.textContent || '').includes('日本之家') && text().includes('用户要短回答，先给结论') && text().includes('文学板块的所有作品对白不加引号') && text().includes('清风书馆的笔记') && qa('.gm-card.is-masked').length === 1, [...qa('.gm-card.is-masked')].length + ' masked')
    // E1：条目名本身是内容提示——遮蔽态 DOM 属性里也不能读到它（data-key 换不透明形）
    const rootHtml = (qa('.gm-root')[0] || {}).outerHTML || ''
    t('遮蔽态 DOM 属性不带条目名（data-key 换不透明形；非遮蔽卡仍带原键）', !!wsCard && new RegExp('^m[0-9a-z]+$').test(wsCard.getAttribute('data-key') || '') && !rootHtml.includes('日本之家人物') && !!qa('.gm-card[data-key="' + WM.key + '"]')[0] && wsCard.getAttribute('data-key') === opaqueKeyOf(WW.key), (rootHtml.match(/data-key="[^"]*日本之家人物[^"]*"/) || ['（无泄漏）'])[0])
    const privBtn = () => qa('.gm-head-actions button').find((b) => (b.textContent || '').includes('私密保护'))
    t('头部私隐开关：直接报出遮蔽数量', !!privBtn() && (privBtn().textContent || '').includes('私密保护 1'), privBtn() && privBtn().textContent)
    const pinned = qa('.gm-card').find((c) => c.getAttribute('data-key') === WM.key)
    t('层级靠左侧色线（is-global / is-mode / is-workspace）', !!pinned && pinned.classList.contains('is-mode') && qa('.gm-card.is-global').length === 1 && qa('.gm-card.is-workspace').length === 2 && qa('.gm-card.is-mode').length === 3)
    t('固化靠形态：图钉文字（不挂徽章排）', !!pinned && pinned.querySelector('.gm-pin') !== null && (pinned.querySelector('.gm-pin').textContent || '').includes('固化') && qa('.gm-pin').length === 1)
    const invalid = qa('.gm-card.is-invalid')[0]
    t('失效：虚线褪色 + 文字状态 + 原因', !!invalid && (invalid.textContent || '').includes('已失效') && (invalid.textContent || '').includes('已被新规矩取代'))

    // ── 范围与状态各自筛选，组合后才显示对应集合 ──
    await click(scopeButton('模式级'))
    t('点「模式级」才只看模式级：3 条、标题同步、无跨层混排', qa('.gm-card').length === 3 && qa('.gm-card.is-mode').length === 3 && (qa('.gm-section-title')[0]?.textContent || '').trim() === '模式级' && labelOf(qa('.gm-scope-filter.is-active')[0]) === '模式级')
    const modeFilter = qa('select[aria-label="按模式筛选模式级记忆"]')[0]
    const modeFilterTexts = modeFilter ? [...modeFilter.options].map((o) => o.textContent) : []
    t('模式级内出现具体模式筛选，按预设顺序带数量', !!modeFilter && modeFilter.value === '' && modeFilterTexts.join('|') === '全部模式（3）|造价（2）|文学（1）', modeFilterTexts.join(' | '))
    await setSelect(modeFilter, 'cost')
    t('按模式筛选：选造价只剩造价模式级 2 条，标题与状态计数同步', qa('.gm-card').length === 2 && qa('.gm-card.is-mode').length === 2 && (qa('.gm-section-title')[0]?.textContent || '').trim() === '模式级 · 造价' && qa('.gm-card').every((c) => (c.textContent || '').includes('造价')) && qa('.gm-rail-status .gm-filter').map((b) => (b.textContent || '').replace(/\s+/g, '')).join('|') === '全部2|已固化0|已失效1|回收站0', qa('.gm-section-title')[0] && qa('.gm-section-title')[0].textContent)
    await setSelect(modeFilter, 'wenxue')
    t('切换模式：文学只剩文学模式级 1 条，固化计数随筛选变化', qa('.gm-card').length === 1 && (qa('.gm-card')[0].textContent || '').includes('对白不加引号') && (qa('.gm-section-title')[0]?.textContent || '').trim() === '模式级 · 文学' && qa('.gm-rail-status .gm-filter').map((b) => (b.textContent || '').replace(/\s+/g, '')).join('|') === '全部1|已固化1|已失效0|回收站0')
    await setSelect(modeFilter, '')
    t('清除模式筛选回到全部模式级', qa('.gm-card').length === 3)
    await click(scopeButton('工作空间'))
    t('点「工作空间」只看工作空间级：2 条并保留私密遮蔽', qa('.gm-card').length === 2 && qa('.gm-card.is-workspace').length === 2 && text().includes('工作空间 · 日本之家') && text().includes('清风书馆的笔记'), qa('.gm-card').map((c) => (c.textContent || '').slice(0, 30)).join(' | '))
    const wsFilter = qa('select[aria-label="按工作空间筛选工作空间级记忆"]')[0]
    const wsFilterTexts = wsFilter ? [...wsFilter.options].map((o) => o.textContent) : []
    t('工作空间内出现具体工作空间筛选，带所属模式与数量', !!wsFilter && wsFilter.value === '' && wsFilterTexts.join('|') === '全部工作空间（2）|清风书馆 · 文学（1）|日本之家 · 文学（1）', wsFilterTexts.join(' | '))
    await setSelect(wsFilter, [...wsFilter.options].find((o) => o.textContent.includes('日本之家')).value)
    t('按工作空间筛选：只留日本之家，标题写明工作空间与模式', qa('.gm-card').length === 1 && qa('.gm-card.is-workspace').length === 1 && (qa('.gm-section-title')[0]?.textContent || '').trim() === '工作空间 · 日本之家 · 文学' && !!qa('.gm-dimension-filter .gm-btn')[0], qa('.gm-section-title')[0] && qa('.gm-section-title')[0].textContent)
    await click(scopeButton('全局'))
    t('点「全局」只看全局级；空状态不再占着总览首屏', qa('.gm-card').length === 1 && qa('.gm-card.is-global').length === 1 && (qa('.gm-section-title')[0]?.textContent || '').trim() === '全局')
    await click(statusButton('回收站'))
    const archived = qa('.gm-card.is-archived')[0]
    t('范围与状态可组合：全局 + 回收站只出作废条目', !!archived && (archived.textContent || '').includes('回收站') && qa('.gm-card').length === 1 && (qa('.gm-section-title')[0]?.textContent || '').includes('全局 · 回收站'), qa('.gm-section-title')[0] && qa('.gm-section-title')[0].textContent)
    await click(statusButton('全部'))
    await click(scopeButton('全部记忆'))
    t('回到「全部记忆」恢复统一列表', qa('.gm-card').length === 6 && qa('.gm-flat-list').length === 1 && labelOf(qa('.gm-scope-filter.is-active')[0]) === '全部记忆')

    // ── 详情与操作 ──
    const card = maskedCardOf(qa)
    await click(card)
    await settle(40)
    t('点念卡 → 读详情', !!lastCall('read') && lastCall('read').body.payload.key === WW.key)
    const detail = qa('.gm-detail')[0]
    t('限制级详情默认遮蔽：标题换名 + 无正文 + 无操作钮，只有「显示」', !!detail && (detail.textContent || '').includes('限制级记忆') && (detail.textContent || '').includes('深度成人（无限制）') && !(detail.textContent || '').includes('小雪') && !button('编辑') && !button('固化') && !!button('显示'), detail && detail.textContent.slice(0, 160))
    await click(button('显示'))
    await settle(40)
    t('显示 → 正文当文章读 + 行迹 + 操作钮齐', !!detail && detail.textContent.includes('主角的妹妹叫小雪，住在札幌。') && detail.textContent.includes('[MEM:日本之家人物]') && detail.textContent.includes('模型存入') && !!button('编辑') && !!button('固化') && !!button('标为失效') && !!button('移入回收站') && !!button('移动归属') && !button('彻底删除…'), detail && detail.textContent.slice(0, 160))
    t('操作：编辑 / 固化 / 标为失效 / 移入回收站 / 移动归属', !!button('编辑') && !!button('固化') && !!button('标为失效') && !!button('移入回收站') && !!button('移动归属') && !button('彻底删除…'))
    await click(button('固化'))
    await settle(40)
    t('固化 → 写链 setPinned(true) → 回执', !!lastCall('setPinned') && lastCall('setPinned').body.payload.pinned === true && text().includes('已固化'), JSON.stringify(lastCall('setPinned') && lastCall('setPinned').body.payload))
    t('固化后操作翻成「取消固化」', !!button('取消固化'))
    // 揭示按条目 key 记忆：切到别的条目再切回来，不重新遮蔽（总闸收回才会全遮）
    await click(qa('.gm-card').find((c) => c.getAttribute('data-key') === CM.key))
    await settle(40)
    t('切到别的条目正常显示', !!qa('.gm-detail')[0] && (qa('.gm-detail')[0].textContent || '').includes('取费规矩'), qa('.gm-detail')[0] && qa('.gm-detail')[0].textContent.slice(0, 80))
    await click(maskedCardOf(qa))
    await settle(40)
    t('切回已放行的限制级条目：按 key 记忆，不重新遮蔽', !!qa('.gm-detail')[0] && (qa('.gm-detail')[0].textContent || '').includes('主角的妹妹叫小雪') && !button('显示'), qa('.gm-detail')[0] && qa('.gm-detail')[0].textContent.slice(0, 80))
    // E3：Esc 优先收起便签 / 侧栏（阅读台、工具、反馈详情同一出口），其次清空检索
    await act(async () => { window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    await settle(20)
    t('Esc 收起阅读台', !qa('.gm-root')[0].classList.contains('has-inspector') && qa('.gm-detail').length === 0, qa('.gm-root')[0].className)
    // 回收站条目才有彻底删除，且两步确认
    await click(statusButton('回收站'))
    await settle(30)
    const arcCard = qa('.gm-card').find((c) => c.getAttribute('data-key') === ARC.key)
    await click(arcCard)
    await settle(40)
    t('回收站条目：移出回收站 / 彻底删除（两步）', !!button('移出回收站') && !!button('彻底删除…') && !button('编辑'))
    await click(button('彻底删除…'))
    t('彻底删除先变确认态', !!button('确认彻底删除'))
    await click(button('确认彻底删除'))
    await settle(50)
    await click(statusButton('全部'))
    await settle(30)

    // ── 详情读取竞态（E2）：慢响应的旧 read 不得覆盖新选中 ──
    let releaseRead
    state.gateKey = G1.key
    state.gateWait = new Promise((resolve) => { releaseRead = resolve })
    await click(qa('.gm-card').find((c) => c.getAttribute('data-key') === G1.key))
    await settle(30)
    t('慢读进行中：详情先给骨架', qa('.gm-detail-loading').length === 1 && qa('.gm-detail').length === 0, `${qa('.gm-detail-loading').length} loading / ${qa('.gm-detail').length} detail`)
    await click(qa('.gm-card').find((c) => c.getAttribute('data-key') === CM.key))
    await settle(40)
    t('快速连点：新选中的详情先到先显', !!qa('.gm-detail')[0] && (qa('.gm-detail')[0].textContent || '').includes('取费规矩'))
    releaseRead()
    await settle(40)
    t('晚到的旧响应被丢弃：详情仍是新选中，不卡骨架', qa('.gm-detail-loading').length === 0 && !!qa('.gm-detail')[0] && (qa('.gm-detail')[0].textContent || '').includes('取费规矩') && !(qa('.gm-detail')[0].textContent || '').includes('回复要简洁'), qa('.gm-detail')[0] && qa('.gm-detail')[0].textContent.slice(0, 80))

    // ── 检索 ──
    const search = qa('input[aria-label="搜索记忆"]')[0]
    await setValue(search, '小雪')
    await settle(420)
    t('检索走 search，结果带相关度', state.queries && state.queries.includes('小雪') && qa('.gm-hit').length === 1 && qa('.gm-score').length === 1 && text().includes('的命中 1 条'), JSON.stringify(state.queries))
    t('检索时目录树让位；命中的限制级卡也遮蔽', qa('.gm-tree').length === 0 && text().includes('工作空间 · 日本之家') && (qa('.gm-hit .gm-card')[0]?.textContent || '').includes('限制级记忆') && !(qa('.gm-hit .gm-card')[0]?.textContent || '').includes('小雪'))
    await click(button('清除'))
    await settle(60)
    t('清除检索回到「全部记忆」统一列表', qa('.gm-tree').length === 1 && qa('.gm-card').length === 6 && (qa('.gm-section-title')[0]?.textContent || '').trim() === '全部记忆')
    await setValue(search, '完全不存在的东西')
    await settle(420)
    t('无命中如实说', text().includes('的命中 0 条') && text().includes('没有相关的记忆'))
    await click(button('清除'))
    await settle(60)

    // ── 记一条 ──
    await click(button('记一条'))
    t('便签打开', qa('.gm-composer').length === 1 && !!qa('.gm-composer textarea')[0])
    await click(button('保存'))
    t('只点保存不写内容 → 提示至少两行', (qa('.gm-composer .gm-error')[0]?.textContent || '').includes('至少要两行') && !state.saves)
    await setValue(qa('.gm-composer textarea')[0], '对白口径\n文学板块所有作品对白不加引号\n所有人物对白直接写，不用引号包裹。')
    await setSelect(field('落点').querySelector('select'), 'mode')
    await settle(20)
    const modeSel = field('模式').querySelector('select')
    t('落点选模式级后出模式下拉（默认第一个模式）', !!modeSel && modeSel.value === 'chat')
    await setSelect(modeSel, 'wenxue')
    await click(qa('.gm-seg-item').find((b) => (b.textContent || '').trim() === '反馈'))
    const before = (state.saves || []).length
    await click(button('保存'))
    await settle(60)
    const save1 = (state.saves || [])[before]
    t('保存：便签拆三段（标题 / 摘要 / 正文）+ 落点 + 类型', !!save1 && save1.level === 'mode' && save1.mode === 'wenxue' && save1.title === '对白口径' && save1.description === '文学板块所有作品对白不加引号' && save1.body === '所有人物对白直接写，不用引号包裹。' && save1.type === 'feedback' && save1.force === false, JSON.stringify(save1))
    t('近邻拦截：摆出相似条目与两个去路', qa('.gm-near').length === 1 && qa('.gm-near')[0].textContent.includes('[MEM:对白不加引号]') && !!button('仍存为新条') && !!button('改为编辑那条') && qa('.gm-composer').length === 1)
    await click(button('仍存为新条'))
    await settle(60)
    const save2 = (state.saves || [])[before + 1]
    t('仍存为新条 → force 再存 → 便签收起 + 回执', !!save2 && save2.force === true && qa('.gm-composer').length === 0 && text().includes('已存记忆「对白口径」'), JSON.stringify(save2))
    // 落点选工作空间：出工作区下拉，选「新工作区」出路径框
    await click(button('记一条'))
    await setSelect(field('落点').querySelector('select'), 'workspace')
    await setSelect(field('模式').querySelector('select'), 'wenxue')
    const wsSel = field('工作空间').querySelector('select')
    t('落点选工作空间 → 工作区下拉（已有工作区 + 新工作区）', !!wsSel && [...wsSel.options].some((o) => o.textContent.includes('日本之家')) && [...wsSel.options].some((o) => o.value === '__new__'))
    await setSelect(wsSel, '__new__')
    await settle(20)
    t('选新工作区 → 出路径输入框', !!field('工作区路径').querySelector('input'))
    await click(button('取消'))
    t('取消收起便签', qa('.gm-composer').length === 0)

    // ── 会话视角预览 ──
    await click(qa('.gm-tool-link')[2])
    await settle(40)
    t('工具入口打开会话视角', qa('.gm-preview-panel').length === 1 && (qa('.gm-inspector-top')[0]?.textContent || '').includes('会话视角'))
    await setSelect(field('模式').querySelector('select'), 'wenxue')
    await settle(20)
    await setSelect(field('工作空间').querySelector('select'), 'c--books-日本之家')
    await click(button('预览'))
    await settle(40)
    t('预览走 preview（模式 + 工作区路径）', state.preview && state.preview.mode === 'wenxue' && state.preview.wsPath === 'C:/Books/日本之家', JSON.stringify(state.preview))
    t('预览遮蔽：可见条目里的限制级换名，注入块不直接显示', qa('.gm-pre').length === 0 && text().includes('3 条可见') && text().includes('回复要简洁、对白不加引号、限制级记忆') && text().includes('1 条限制级记忆') && !!button('显示'), qa('.gm-detail-mask').map((m) => (m.textContent || '').slice(0, 80)).join(' | '))
    await click(button('显示'))
    await settle(40)
    t('预览显示后：注入块全文与真实标题都在', qa('.gm-pre')[0]?.textContent.includes('本工作空间（日本之家）') && text().includes('回复要简洁、对白不加引号、日本之家的人物'))

    // ── 私密保护开关 ──
    await click(privBtn())
    await settle(40)
    t('关掉私隐：真实标题与摘要回来，遮蔽卡清零', text().includes('日本之家的人物') && text().includes('主角妹妹叫小雪') && qa('.gm-card.is-masked').length === 0 && (privBtn().textContent || '').includes('私密保护 已关'))
    await click(privBtn())
    await settle(40)
    t('重新开启：卡片遮蔽回来，放行过的预览也回到遮蔽态', qa('.gm-card.is-masked').length === 1 && !text().includes('主角妹妹叫小雪') && qa('.gm-pre').length === 0 && text().includes('1 条限制级记忆') && (privBtn().textContent || '').includes('私密保护 1'))
    await click(maskedCardOf(qa))
    await settle(40)
    t('总闸收回把按条目的放行一并清零：详情回到遮蔽态', !!qa('.gm-detail')[0] && (qa('.gm-detail')[0].textContent || '').includes('限制级记忆') && !!button('显示') && !(qa('.gm-detail')[0].textContent || '').includes('小雪'), qa('.gm-detail')[0] && qa('.gm-detail')[0].textContent.slice(0, 80))
    await click(button('显示'))
    await settle(30)

    // ── 反馈与晨报：主栏时间线 + 多选批量动作；右侧只开单条详情 ──
    t('反馈入口未打开前不预取', !!qa('.gm-rail-tools')[0] && !calls.some((c) => c.route === '/api/gaea-selfevo'))
    await click(qa('.gm-tool-link')[1])
    await settle(80)
    t('打开后在工作区主栏加载，不挤进右侧抽屉', qa('.gm-main .gm-fb-workspace').length === 1 && !!lastCall('pool') && !!lastCall('reports') && !qa('.gm-root')[0].classList.contains('has-inspector') && qa('.gm-fb-detail').length === 0)
    t('默认时间线按时间混排活跃反馈、晨报与用户原声', qa('.gm-fb-timeline-item').length === 9 && qa('.gm-fb-timeline-item.is-feedback').length === 4 && qa('.gm-fb-timeline-item.is-report').length === 1 && qa('.gm-fb-timeline-item.is-user').length === 4 && text().includes('旧旁车进程不退出') && text().includes('2026-12-26') && text().includes('造价面板分页在窄屏溢出'))
    // stats/lessons 看板件（P1，2027-01-01）：统计条 + 经验库折叠
    const fbStatsBar = qa('.gm-fb-stats')[0]
    t('池统计条在场：未结/累计/经验库三段数字', !!fbStatsBar && (fbStatsBar.textContent || '').includes('未结 1 新 · 1 白天问 · 0 留人') && (fbStatsBar.textContent || '').includes('已修复 2 · 不修 1 · 归档 1') && (fbStatsBar.textContent || '').includes('经验库 2 条'), fbStatsBar && fbStatsBar.textContent)
    t('疑似同题提示在场且带组数（替身池喂 1 组）', (fbStatsBar?.textContent || '').includes('疑似同题 1 组（夜间消化时人工合并）'))
    await click(qa('.gm-fb-lessons-toggle')[0])
    await settle(20)
    const fbLessonsPre = qa('.gm-fb-lessons')[0]
    t('经验库折叠展开回显全文，toggle 收起', !!fbLessonsPre && (fbLessonsPre.textContent || '').includes('cue: 测试情境') && qa('.gm-fb-lessons-toggle')[0].getAttribute('aria-expanded') === 'true')
    await click(qa('.gm-fb-lessons-toggle')[0])
    await settle(20)
    t('经验库再点收起', qa('.gm-fb-lessons').length === 0 && qa('.gm-fb-lessons-toggle')[0].getAttribute('aria-expanded') === 'false')
    t('时间线固定展示处理情况：有结论给结论，未处理明确说明', text().includes('commit abc1234（验证绿）') && text().includes('新收到，尚未开始处理。') && text().includes('判定为误用不是缺陷') && qa('.gm-fb-event-progress').length === 4)
    t('时间线只有反馈与晨报可勾选，用户原声标明只读', qa('.gm-fb-timeline-item input[type="checkbox"]').length === 5 && text().includes('只读'))
    const dayToggles = qa('.gm-fb-date-toggle')
    t('时间线按自然日分组，晨报按报告日归档、未知时间沉底', dayToggles.length === 3 && (dayToggles[0].textContent || '').includes('12月26日') && (dayToggles[1].textContent || '').includes('12月25日') && (dayToggles[2].textContent || '').includes('时间未知') && (dayToggles[0].querySelector('.gm-fb-date-count')?.textContent || '') === '4条', dayToggles.map((b) => (b.textContent || '').trim()).join(' | '))
    await click(dayToggles[0])
    await settle(20)
    t('点日期标题即可折叠该日，隐藏内容且保留其他日期', qa('.gm-fb-date-group')[0].classList.contains('is-collapsed') && qa('.gm-fb-date-toggle')[0].getAttribute('aria-expanded') === 'false' && qa('.gm-fb-date-group')[0].querySelectorAll('.gm-fb-timeline-item').length === 0 && qa('.gm-fb-timeline-item').length === 5)
    await click(qa('.gm-fb-date-toggle')[0])
    await settle(20)
    t('再次点日期标题恢复展开', qa('.gm-fb-date-toggle')[0].getAttribute('aria-expanded') === 'true' && qa('.gm-fb-timeline-item').length === 9)
    await click(qa('.gm-fb-collapse-all')[0])
    await settle(20)
    t('「折叠全部日期」一次收起当前视图', qa('.gm-fb-date-toggle').every((b) => b.getAttribute('aria-expanded') === 'false') && qa('.gm-fb-timeline-item').length === 0 && (qa('.gm-fb-collapse-all')[0].textContent || '').includes('展开全部日期'))
    await click(qa('.gm-fb-collapse-all')[0])
    await settle(20)
    t('「展开全部日期」恢复当前视图', qa('.gm-fb-date-toggle').every((b) => b.getAttribute('aria-expanded') === 'true') && qa('.gm-fb-timeline-item').length === 9 && (qa('.gm-fb-collapse-all')[0].textContent || '').includes('折叠全部日期'))
    const resultChip = (id) => qa('.gm-fb-chip').find((chip) => chip.getAttribute('data-filter') === id)
    const resultCounts = () => qa('.gm-fb-chip').map((chip) => (chip.querySelector('.gm-fb-chip-count')?.textContent || '').trim()).join(',')
    t('处理结果筛选覆盖全部六态并带数量', qa('.gm-fb-chip').map((chip) => chip.getAttribute('data-filter')).join('|') === 'all|new|triaging|fixed|wontfix|blocked|ask' && resultCounts() === '4,1,0,1,1,0,1', resultCounts())
    await click(resultChip('fixed'))
    await settle(20)
    t('时间线也能按处理结果收窄：筛选时只留命中的反馈，不混入晨报与用户原声', qa('.gm-fb-timeline-item').length === 1 && qa('.gm-fb-timeline-item.is-feedback').length === 1 && (qa('.gm-fb-timeline-item')[0].textContent || '').includes('旧旁车进程不退出') && qa('.gm-fb-timeline-item.is-report').length === 0 && qa('.gm-fb-timeline-item.is-user').length === 0 && (qa('.gm-fb-filter-note')[0]?.textContent || '').includes('晨报与用户原声已暂时收起'))
    await click(qa('.gm-fb-clear-filter')[0])
    await settle(20)
    t('清除处理结果筛选后恢复完整时间线', qa('.gm-fb-timeline-item').length === 9 && resultChip('all').getAttribute('aria-pressed') === 'true')
    // E8：用户原声时间戳断链回归——写方落数字毫秒、池端点 String() 成数字串，解析要两档都认
    const userRow = (needle) => qa('.gm-fb-timeline-item.is-user').find((r) => (r.textContent || '').includes(needle))
    const userTime = (needle) => (userRow(needle)?.querySelector('time')?.textContent || '').trim()
    t('数字毫秒时间戳在日期组内显示为时刻（不再显示 epoch 切片数字）', /^\d{2}:\d{2}$/.test(userTime('按相关度排序')), userTime('按相关度排序'))
    t('数字串秒级时间戳也认（放大到毫秒）', /^\d{2}:\d{2}$/.test(userTime('导出表格想带单位列')), userTime('导出表格想带单位列'))
    t('解析不出的时间如实写「时间未知」', userTime('语音想记住上次音色') === '时间未知', userTime('语音想记住上次音色'))
    t('时间线按解析后的时间排：新的用户原声排在旧的前面（不再永远沉底）', qa('.gm-fb-timeline-item.is-user')[0]?.textContent?.includes('按相关度排序') === true, qa('.gm-fb-timeline-item.is-user').map((r) => (r.querySelector('time')?.textContent || '').trim()).join(' | '))

    const timelineButton = (needle) => qa('.gm-fb-timeline-main').find((b) => (b.textContent || '').includes(needle))
    await click(timelineButton('旧旁车进程不退出'))
    await settle(30)
    const fbDetail = qa('.gm-fb-detail')[0]
    t('点反馈只在右侧打开详情，主栏时间线仍保留', qa('.gm-root')[0].classList.contains('has-inspector') && !!fbDetail && (fbDetail.textContent || '').includes('旧旁车进程不退出') && (fbDetail.textContent || '').includes('y') && (fbDetail.textContent || '').includes('处理情况') && (fbDetail.textContent || '').includes('commit abc1234（验证绿）') && qa('.gm-fb-date-groups').length === 1 && qa('.gm-fb-timeline-item').length === 9)
    await click(qa('.gm-inspector-close')[0])
    await settle(20)
    await click(timelineButton('文学书架接口偶发秒级延迟'))
    await settle(20)
    t('没有 resolution 的新反馈，详情也明确显示未处理状态', (qa('.gm-fb-detail')[0]?.textContent || '').includes('处理情况') && (qa('.gm-fb-detail')[0]?.textContent || '').includes('新收到，尚未开始处理。'))
    await click(qa('.gm-inspector-close')[0])
    await settle(20)
    t('关闭详情回到时间线，不离开反馈工作区', !qa('.gm-root')[0].classList.contains('has-inspector') && qa('.gm-fb-date-groups').length === 1 && qa('.gm-fb-timeline-item').length === 9)
    await click(timelineButton('2026-12-26'))
    await settle(40)
    t('点晨报在右侧打开全文详情，正文按可读的轻量 Markdown 排版', !!qa('.gm-fb-report-detail')[0] && (qa('.gm-fb-report-detail')[0].textContent || '').includes('自我进化晨报 2026-12-26') && text().includes('提交 abc1234') && !!qa('.gm-fb-report-doc h3')[0] && qa('.gm-fb-report-doc li').length === 1)
    await click(qa('.gm-inspector-close')[0])
    await settle(20)

    const viewTab = (label) => qa('.gm-fb-view-tabs button').find((b) => (b.textContent || '').startsWith(label))
    const scopeTab = (label) => qa('.gm-fb-scope-tabs button').find((b) => (b.textContent || '').startsWith(label))
    await click(viewTab('反馈'))
    t('反馈页默认展示当前范围全部结果，并按日期折叠分组', qa('.gm-fb-manage-list .gm-fb-item').length === 4 && qa('.gm-fb-date-group').length === 2 && qa('.gm-fb-date-toggle').every((b) => b.getAttribute('aria-expanded') === 'true') && text().includes('文学书架接口偶发秒级延迟') && text().includes('建议把导出改成富文本') && text().includes('旧旁车进程不退出') && text().includes('书稿记事本'))
    t('反馈页保留处理情况全文入口与状态摘要', text().includes('新收到，尚未开始处理。') && text().includes('拿不准：改默认导出格式动用户习惯，留白天问用户') && qa('.gm-fb-event-progress').length === 0 && qa('.gm-fb-item-progress').length === 4)
    await click(resultChip('fixed'))
    await settle(20)
    t('状态筛选：已修复只出对应反馈', qa('.gm-fb-manage-list .gm-fb-item').length === 1 && qa('.gm-fb-date-group').length === 1 && (qa('.gm-fb-manage-list .gm-fb-item')[0].textContent || '').includes('旧旁车进程不退出') && resultChip('fixed').getAttribute('aria-pressed') === 'true')
    await click(resultChip('wontfix'))
    await settle(20)
    t('「不修」等六态各自有入口：切到不修只出对应反馈与处理说明', qa('.gm-fb-manage-list .gm-fb-item').length === 1 && (qa('.gm-fb-manage-list .gm-fb-item')[0].textContent || '').includes('书稿记事本') && (qa('.gm-fb-manage-list .gm-fb-item')[0].textContent || '').includes('不修') && (qa('.gm-fb-manage-list .gm-fb-item')[0].textContent || '').includes('判定为误用'))
    await click(resultChip('blocked'))
    await settle(20)
    t('筛选到零条时给明确空态与一键恢复，而不是空白列表', qa('.gm-fb-manage-list .gm-fb-item').length === 0 && (qa('.gm-fb-empty-state')[0]?.textContent || '').includes('没有处理结果为「留人」的反馈') && !!button('查看全部结果'))
    await click(button('查看全部结果'))
    await settle(20)
    t('从空态恢复全部结果', qa('.gm-fb-manage-list .gm-fb-item').length === 4 && resultChip('all').getAttribute('aria-pressed') === 'true')

    // 白天问：详情抽屉内必须能选方向、输入自由回答，并把决定真实回写后重新排队。
    await click(qa('.gm-fb-row-main').find((b) => (b.textContent || '').includes('建议把导出改成富文本')))
    await settle(20)
    t('白天问详情提供回答表单、三种方向和自由输入', qa('.gm-fb-answer-form').length === 1 && qa('.gm-fb-answer-option').length === 3 && qa('.gm-fb-answer-option input[value="proceed"]')[0]?.checked === true && !!qa('.gm-fb-answer-field textarea')[0] && text().includes('下一次消化会按你的选择处理'))
    await click(qa('.gm-fb-answer-option input[value="custom"]')[0])
    await settle(10)
    await click(button('提交回答并重新排队'))
    await settle(20)
    t('自定义回答留空：就地报错，不发请求也不改状态', (qa('.gm-fb-answer-error')[0]?.textContent || '').includes('请写下你的决定') && !(state.fbAnswers || []).length && state.fbItems.find((x) => x.id === 'fbseed-c').status === 'ask')
    await setValue(qa('.gm-fb-answer-field textarea')[0], '选择 B：保留更保守的导出方式，先不要改默认格式。')
    await click(button('提交回答并重新排队'))
    await settle(120)
    const answeredAsk = state.fbItems.find((x) => x.id === 'fbseed-c')
    t('提交回答走 answer 端点：选择与原文写入条目并重新进入 new', !!lastCall('answer') && lastCall('answer').body.payload.id === 'fbseed-c' && lastCall('answer').body.payload.decision === 'custom' && answeredAsk.status === 'new' && answeredAsk.daytimeAnswer?.text.includes('选择 B') && answeredAsk.resolution.includes('白天回答｜按用户回答处理'))
    t('提交后详情即时确认：表单收起、显示已提交回答和重新排队状态', qa('.gm-fb-answer-form').length === 0 && qa('.gm-fb-answer-saved').length === 1 && (qa('.gm-fb-answer-saved')[0].textContent || '').includes('选择 B') && (qa('.gm-fb-answer-saved')[0].textContent || '').includes('下一次夜间消化会按这个决定继续') && (qa('.gm-fb-detail .gm-fb-badge')[0]?.textContent || '') === '新反馈')
    t('回答后结果数量即时重算：白天问归零、新反馈加一', resultCounts() === '4,2,0,1,1,0,0', resultCounts())
    await click(qa('.gm-inspector-close')[0])
    await settle(20)

    await click(viewTab('时间线'))
    const pick = (needle) => qa('.gm-fb-timeline-item input[type="checkbox"]').find((input) => (input.getAttribute('aria-label') || '').includes(needle))
    await click(pick('旧旁车进程不退出'))
    await click(pick('2026-12-26'))
    t('可跨反馈与晨报多选，工具栏同步数量', (qa('.gm-fb-selected-count')[0]?.textContent || '').includes('已选 2 项') && qa('.gm-fb-timeline-item.is-selected').length === 2)
    await click(qa('.gm-fb-batch-actions button').find((b) => (b.textContent || '').trim() === '归档'))
    await settle(90)
    t('批量归档同时改两类记录并从当前时间线移走', state.fbItems.find((x) => x.id === 'fbseed-b').archived === true && state.fbReports.find((x) => x.name === '2026-12-26.md').archived === true && text().includes('已归档 2 项') && qa('.gm-fb-timeline-item.is-feedback').length === 3 && qa('.gm-fb-timeline-item.is-report').length === 0)
    t('归档后右侧详情关闭且选择清空', !qa('.gm-root')[0].classList.contains('has-inspector') && (qa('.gm-fb-selected-count')[0]?.textContent || '').includes('已选') === false)

    await click(scopeTab('已归档'))
    await settle(30)
    t('已归档视图包含原归档项与新归档的反馈、晨报', qa('.gm-fb-timeline-item').length === 4 && text().includes('已归档旧问题') && text().includes('旧旁车进程不退出') && text().includes('2026-12-26') && text().includes('2026-12-24'))
    await click(pick('旧旁车进程不退出'))
    await click(pick('2026-12-26'))
    await click(qa('.gm-fb-batch-actions button').find((b) => (b.textContent || '').trim() === '恢复'))
    await settle(90)
    t('归档项可批量恢复，恢复到当前范围', state.fbItems.find((x) => x.id === 'fbseed-b').archived === false && state.fbReports.find((x) => x.name === '2026-12-26.md').archived === false && text().includes('已恢复 2 项') && qa('.gm-fb-timeline-item').length === 2)

    await click(scopeTab('当前'))
    await settle(30)
    await click(pick('旧旁车进程不退出'))
    await click(pick('2026-12-26'))
    await click(qa('.gm-fb-batch-actions button').find((b) => (b.textContent || '').trim() === '删除'))
    t('删除先二次确认，尚不改数据', qa('.gm-fb-confirm').length === 1 && (qa('.gm-fb-confirm')[0].textContent || '').includes('彻底删除已选的 2 项') && !!state.fbItems.find((x) => x.id === 'fbseed-b') && !!state.fbReports.find((x) => x.name === '2026-12-26.md'))
    await click(qa('.gm-fb-confirm button').find((b) => (b.textContent || '').includes('确认删除')))
    await settle(90)
    t('确认后批量彻底删除反馈与晨报', !state.fbItems.find((x) => x.id === 'fbseed-b') && !state.fbReports.find((x) => x.name === '2026-12-26.md') && text().includes('已彻底删除 2 项') && qa('.gm-fb-confirm').length === 0)
    await click(scopeTab('已归档'))
    await settle(30)
    await click(viewTab('晨报'))
    t('晨报页用按日期分组的可勾选列表，不再挤在右栏', qa('.gm-fb-report-row').length === 1 && qa('.gm-fb-report-row input[type="checkbox"]').length === 1 && qa('.gm-fb-date-group').length === 1 && text().includes('查看详情'))
    t('晨报页不显示不适用的处理结果筛选器', qa('.gm-fb-result-panel').length === 0)
    await click(qa('.gm-fb-date-toggle')[0])
    await settle(20)
    t('晨报同样可以按日期折叠', qa('.gm-fb-date-group')[0].classList.contains('is-collapsed') && qa('.gm-fb-report-row').length === 0)
    await click(qa('.gm-fb-date-toggle')[0])
    await settle(20)
    t('晨报日期再展开恢复列表', qa('.gm-fb-report-row').length === 1)
  },
}
