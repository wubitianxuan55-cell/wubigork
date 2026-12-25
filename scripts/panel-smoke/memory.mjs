// memory.mjs — 记忆库面板冒烟：三层目录（全局 / 模式·模式级+工作空间 / 回收站）与状态
// 形态（固化 / 失效 / 回收站）、检索、详情与操作（读 / 固化）、记一条便签（拆三段、选
// 落点、近邻拦截 →「仍存为新条」）、会话视角预览；私密保护：限制级文学工作空间记忆
//（书架分级≠全年龄）默认遮蔽，详情/预览给「显示」放行，头部开关一键放开/收回；
// 变体 error=库打不开时如实报错不出树。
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
const CM = mk('mode/cost//取费规矩', '取费规矩', '按定额取费', { level: 'mode', levelLabel: '模式级', mode: 'cost', modeLabel: '造价' })
const INV = mk('mode/cost//旧取费口径', '旧取费口径', '按老定额', { level: 'mode', levelLabel: '模式级', mode: 'cost', modeLabel: '造价', status: 'invalid', invalidReason: '已被新规矩取代' })
const ARC = mk('global///作废条目', '作废条目', '已归档', { status: 'archived', archivedAt: 1797100000000 })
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
      return { body: { ok: true, books: [{ name: '日本之家', path: 'C:/Books/日本之家', adultLevel: '深度成人（无限制）' }] } }
    }
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    const p = (body && body.payload) || {}
    if (ep === 'inventory') {
      if (state.failInventory) return { ok: false, error: { code: 'internal', message: '记忆库还没打开' } } // 宿主口径：HTTP 200 + {ok:false}

      return {
        value: {
          root: 'C:/AI/Gaea/home/storages/gaea-memory', revision: 7, entries: [G1, WM, WW, CM, INV, ARC].map((e) => ({ ...e })),
          workspaces: [{ mode: 'wenxue', ws: 'c--books-日本之家', path: 'C:/Books/日本之家', name: '日本之家', count: 1 }], problems: [],
          modes: [{ mode: 'chat', label: '聊天' }, { mode: 'standard', label: '通用编程' }, { mode: 'code', label: '编程工作台' }, { mode: 'cost', label: '造价' }, { mode: 'proposal', label: '方案' }, { mode: 'wenxue', label: '文学' }],
          engine: { embed: { on: true, model: 'bge-m3', reason: '' }, rerank: { on: true, model: 'bge-reranker-v2-m3', reason: '' } }, pendingVectors: 0,
        },
      }
    }
    if (ep === 'status') return { value: { embed: { on: true, ready: true, model: 'bge-m3', baseUrl: 'http://localhost:8080/v1', reason: '', lastError: '' }, rerank: { on: true, ready: true, model: 'bge-reranker-v2-m3', baseUrl: 'http://localhost:8080/v1', reason: '', lastError: '' }, pendingVectors: 0 } }
    if (ep === 'read') {
      const e = [G1, WM, WW, CM, INV, ARC].find((x) => x.key === p.key) || { ...WM, key: p.key, name: String(p.key).split('/').pop() }
      return { value: { entry: { ...e, pinned: state.pinnedKey === e.key ? state.pinned : e.pinned, body: BODIES[e.name] || '', path: 'C:/AI/Gaea/home/storages/gaea-memory/' + e.name + '.md' } } }
    }
    if (ep === 'search') {
      state.queries = [...(state.queries || []), p.query]
      return { value: { hits: String(p.query).includes('小雪') ? [{ ...WW, score: 0.0328, dense: 0.81, coverage: 1, reranked: false }] : [] } }
    }
    if (ep === 'setPinned') {
      state.pinnedKey = p.key
      state.pinned = p.pinned
      const e = [G1, WM, WW, CM, INV, ARC].find((x) => x.key === p.key)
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
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, text, calls, state, sleep, act } = ctx
    const lastCall = (ep) => [...calls].reverse().find((x) => x.body && x.body.endpoint === ep)
    const settle = async (ms = 60) => { await act(async () => { await sleep(ms) }) }
    const button = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    const field = (label) => qa('.gm-field').find((el) => (el.textContent || '').startsWith(label))

    // ── 注册面与走线 ──
    const reg = state.registered || []
    const plist = registeredAll.find((r) => r.name === 'sidebar.panellist' && r.id === 'gaea-memory')
    t('main + sidebar.panellist 双登记（导轨 selectPanel 靠后者找到面板；标签「记忆库」排 54）', reg.some((r) => r.name === 'main' && r.key === 'gaea-memory') && !!plist && plist.label === '记忆库' && plist.order === 54 && typeof plist.Comp === 'function', JSON.stringify([reg.map((r) => [r.name, r.key || r.id]), plist && [plist.label, plist.order]]))
    t('走线：面板数据全走 POST /api/gaea-memory {endpoint, payload}；书架分级走 GET /gaea/wapi/shelf', calls.length > 0 && calls.filter((c) => c.route === ROUTE).every((c) => c.method === 'POST' && c.body && typeof c.body.endpoint === 'string' && c.body.payload && typeof c.body.payload === 'object') && calls.some((c) => c.route === SHELF_ROUTE && c.method === 'GET'))

    // ── 头部：计数与引擎状态 ──
    t('标题在', text().includes('记忆库') && text().includes('三层隔离'))
    await settle(40)
    const chips = qa('.gm-chip').map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
    t('计数：5 在用 / 全局 1 / 模式 3 / 工作空间 1 / 回收站 1', chips.includes('5 在用') && chips.includes('全局 1') && chips.includes('模式 3') && chips.includes('工作空间 1') && chips.includes('回收站 1'), chips.join(' | '))
    t('引擎：向量 bge-m3 与精排 bge-reranker-v2-m3 就绪', chips.some((c) => c.startsWith('向量检索 bge-m3')) && chips.some((c) => c.startsWith('精排 bge-reranker-v2-m3')) && !chips.some((c) => c.includes('未就绪')), chips.join(' | '))

    // ── 三层目录 ──
    const groups = qa('.gm-group-toggle h3').map((h) => (h.textContent || '').trim())
    t('分组：全局 / 模式 · 造价 / 模式 · 文学 / 回收站（模式按预设清单顺序）', groups.join(',') === '全局,模式 · 造价,模式 · 文学,回收站', groups.join(','))
    t('六张念卡（含失效与回收站）', qa('.gm-card').length === 6, String(qa('.gm-card').length))
    const subheads = qa('.gm-subhead').map((s) => (s.textContent || '').replace(/\s+/g, ' ').trim())
    t('模式组内分「模式级 / 工作空间」', subheads.filter((s) => s.startsWith('模式级')).length === 2 && subheads.filter((s) => s.startsWith('工作空间')).length === 2, subheads.join(' | '))
    const wsToggle = qa('.gm-ws-toggle')[0]
    t('工作区行：展示名 + 路径 + 计数', !!wsToggle && wsToggle.textContent.includes('日本之家') && wsToggle.textContent.includes('C:/Books/日本之家') && !!qa('.gm-ws')[0].querySelector('.gm-card'), wsToggle && wsToggle.textContent)
    const wsCard = qa('.gm-card').find((c) => c.getAttribute('data-key') === WW.key)
    t('私密保护：限制级念卡遮蔽（标题换名 + 摘要藏住；书名在所在工作区组头上），全年龄/模式级照常', !!wsCard && wsCard.classList.contains('is-masked') && (wsCard.textContent || '').includes('限制级记忆') && (wsCard.textContent || '').includes('内容已遮蔽') && !(wsCard.textContent || '').includes('小雪') && !!qa('.gm-ws-toggle')[0] && qa('.gm-ws-toggle')[0].textContent.includes('日本之家') && text().includes('用户要短回答，先给结论') && text().includes('文学板块的所有作品对白不加引号'))
    t('念卡带来路与行迹（遮蔽卡的 meta 保留）', text().includes('模型存入') && text().includes('用过 3 次') && text().includes('更新'))
    const privBtn = () => qa('.gm-head-actions button').find((b) => (b.textContent || '').includes('私密保护'))
    t('头部私隐开关：计数 1 条已遮蔽', !!privBtn() && (privBtn().textContent || '').includes('1 条已遮蔽'), privBtn() && privBtn().textContent)
    const pinned = qa('.gm-card').find((c) => c.getAttribute('data-key') === WM.key)
    t('层级靠左侧色线（is-global / is-mode / is-workspace）', !!pinned && pinned.classList.contains('is-mode') && qa('.gm-card.is-global').length === 2 && qa('.gm-card.is-workspace').length === 1 && qa('.gm-card.is-mode').length === 3)
    t('固化靠形态：图钉文字（不挂徽章排）', !!pinned && pinned.querySelector('.gm-pin') !== null && (pinned.querySelector('.gm-pin').textContent || '').includes('固化') && qa('.gm-pin').length === 1)
    const invalid = qa('.gm-card.is-invalid')[0]
    t('失效：虚线褪色 + 文字状态 + 原因', !!invalid && (invalid.textContent || '').includes('已失效') && (invalid.textContent || '').includes('已被新规矩取代'))
    const archived = qa('.gm-card.is-archived')[0]
    t('回收站：整体淡下去 + 文字状态', !!archived && (archived.textContent || '').includes('回收站'))
    // 折叠 / 展开
    await click(qa('.gm-group-toggle')[0])
    t('分组可折叠', qa('.gm-group')[0].querySelectorAll('.gm-card').length === 0)
    await click(qa('.gm-group-toggle')[0])
    t('分组可展开', qa('.gm-group')[0].querySelectorAll('.gm-card').length === 1)

    // ── 详情与操作 ──
    const card = qa('.gm-card').find((c) => c.getAttribute('data-key') === WW.key)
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
    // 回收站条目才有彻底删除，且两步确认
    const arcCard = qa('.gm-card').find((c) => c.getAttribute('data-key') === ARC.key)
    await click(arcCard)
    await settle(40)
    t('回收站条目：移出回收站 / 彻底删除（两步）', !!button('移出回收站') && !!button('彻底删除…') && !button('编辑'))
    await click(button('彻底删除…'))
    t('彻底删除先变确认态', !!button('确认彻底删除'))

    // ── 检索 ──
    const search = qa('input[aria-label="搜索记忆"]')[0]
    await setValue(search, '小雪')
    await settle(420)
    t('检索走 search，结果带相关度', state.queries && state.queries.includes('小雪') && qa('.gm-hit').length === 1 && qa('.gm-score').length === 1 && text().includes('的命中 1 条'), JSON.stringify(state.queries))
    t('检索时目录树让位；命中的限制级卡也遮蔽', qa('.gm-tree').length === 0 && text().includes('工作空间 · 日本之家') && (qa('.gm-hit .gm-card')[0]?.textContent || '').includes('限制级记忆') && !(qa('.gm-hit .gm-card')[0]?.textContent || '').includes('小雪'))
    await click(button('清除'))
    await settle(60)
    t('清除检索回到三层目录', qa('.gm-tree').length === 1 && qa('.gm-card').length === 6)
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
    const summary = qa('.gm-preview summary')[0]
    await click(summary)
    await settle(40)
    t('展开预览', qa('.gm-preview')[0].open === true)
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
    t('关掉私隐：真实标题与摘要回来，遮蔽卡清零', text().includes('日本之家的人物') && text().includes('主角妹妹叫小雪') && qa('.gm-card.is-masked').length === 0 && (privBtn().textContent || '').includes('私密保护 · 关'))
    await click(privBtn())
    await settle(40)
    t('重新开启：全收回——卡片遮蔽回来、放行过的预览也回到遮蔽态', qa('.gm-card.is-masked').length === 1 && !text().includes('主角妹妹叫小雪') && qa('.gm-pre').length === 0 && text().includes('1 条限制级记忆') && (privBtn().textContent || '').includes('1 条已遮蔽'))
  },
}
