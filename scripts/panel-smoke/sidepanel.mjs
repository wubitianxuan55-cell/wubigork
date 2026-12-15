// sidepanel.mjs — 右栏扩展冒烟（gaea-sidepanel）：三种页签类型（产物/插图/记忆星云）
// + 三份正文 + 会话头入口都注册到位；「产物」正文列文件、筛选、预览地址、系统打开/
// 定位；「插图」正文认书、筛选、灯箱、挂接、上传、生成；「记忆星云」正文探到引擎口
// 就挂 iframe；会话头按钮按预设开对应页签。三个正文拼在一个壳里一次挂出来测
// （它们互不依赖）。
const GAPI = '/api/gaea-sidepanel'
const WAPI = '/gaea/wapi'
const DREAM = '/api/gaea-dream'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const FILE = (path, kind, bytes, mtime, zone = '') => ({
  path, abs: `C:\\proj\\${path.replaceAll('/', '\\')}`, name: path.split('/').pop(), bytes, mtime, kind, zone,
})
const ARTIFACTS = [
  FILE('交付/投标报价表.xlsx', 'sheet', 20480, 1767300120, '交付'),
  FILE('成果说明.docx', 'doc', 102400, 1767300100),
  FILE('效果图/立面.png', 'image', 1536000, 1767300090),
  FILE('资料.zip', 'archive', 307200, 1767300000),
  FILE('笔记.md', 'doc', 900, 1767290000),
]
const BOOKS = [{ name: '长夜行', path: 'C:\\AI\\tuwen\\长夜行' }, { name: '雾港', path: 'C:\\AI\\tuwen\\雾港' }]
const REGISTRY = {
  '交付/投标报价表.xlsx': { status: 'confirmed', at: '2026-12-15T12:00:00.000+08:00', versionAt: 1767300120, versionHash: '' },
}
const VERSIONS = {
  '交付/投标报价表.xlsx': [
    { at: 1767300120, bytes: 20480, hash: 'abcd1234', kind: 'sheet', zone: '交付', src: 'observe' },
    { at: 1767280000, bytes: 18944, hash: '1111aaaa', kind: 'sheet', zone: '交付', src: 'observe' },
  ],
  '成果说明.docx': [{ at: 1767300100, bytes: 102400, hash: 'bbbb2222', kind: 'doc', zone: '', src: 'observe' }],
}
const CARD = (id, tool, path, restorable, reason = '') => ({
  id, at: '2026-12-15T12:30:00.000+08:00', tool, action: restorable ? 'apply' : 'generate',
  target: `C:\\proj\\${path.replaceAll('/', '\\')}`, path, fileHash: '0123456789abcdef0123456789abcdef',
  restorable, failReason: reason, actor: 'session', hasBaseline: restorable,
})
const CARDS = [CARD('ev-2002', 'office_generate', '成果说明.docx', false, '无基线快照（生成类新文件）'), CARD('ev-2001', 'xlsx_apply', '交付/投标报价表.xlsx', true)]
const IMG = (rel, source, chapter) => ({ rel, name: rel.split('/').pop(), source, size: 1536000, modTime: 1767300000, chapter })
const IMAGES = [IMG('插图/第01章-雪落.png', 'workspace', 1), IMG('.gaea/uploads/gen-1.png', 'uploads', 2), IMG('插图/封面.png', 'workspace', 0)]
const TARGETS = [
  { path: '定稿/001-雪落.md', name: '001-雪落.md', number: 1, title: '雪落', stage: '定稿' },
  { path: '章节/001-雪落.md', name: '001-雪落.md', number: 1, title: '雪落', stage: '章节' },
  { path: '定稿/002-入城.md', name: '002-入城.md', number: 2, title: '入城', stage: '定稿' },
]
const enc = (s) => encodeURIComponent(s).replace(/%3A/gi, ':')
const address = (sessionId, path) => `dsh-resource://file/session/${enc(sessionId)}/${path.split('/').map(enc).join('/')}`
const PNG = [137, 80, 78, 71, 13, 10, 26, 10]

function byTextIn(root, needle, exact = false) {
  if (!root) return null
  return [...root.querySelectorAll('button')].find((b) => {
    const text = (b.textContent || '').trim()
    return exact ? text === needle : text.includes(needle)
  }) || null
}

export default {
  id: 'gaea-sidepanel',
  stubs: (React) => ({
    Input: React.forwardRef(function SmokeInput(props, ref) {
      return React.createElement('input', { ref, 'data-stub': 'Input', value: props.value, placeholder: props.placeholder, onChange: props.onChange, 'aria-label': props['aria-label'] })
    }),
    ImageLightbox: (props) => React.createElement('div', { role: 'dialog', 'data-stub': 'ImageLightbox' },
      React.createElement('img', { src: props.src, alt: props.alt }),
      React.createElement('button', { type: 'button', 'data-lightbox-close': '', onClick: props.onClose }, '关闭预览')),
  }),
  // 会话状态可变：场景中途换预设，会话头按钮该跟着换（__gaeaSetPreset 触发重渲）。
  pick(registered, { React }) {
    const session = { byId: { 's-cost': { projectionValues: { agentPreset: 'cost' }, cwd: 'C:\\AI\\tuwen\\长夜行' } } }
    const listeners = new Set()
    const presetOf = () => session.byId['s-cost'].projectionValues.agentPreset
    globalThis.__gaeaSetPreset = (preset) => {
      session.byId['s-cost'].projectionValues.agentPreset = preset
      for (const notify of listeners) notify()
    }
    const useSessions = (sel) => sel(session)
    const header = registered.find((r) => r.name === 'conversation.session.header.utilities')
    const headerProps = { sessionId: 's-cost', useSessions, ...(header && typeof header.inject === 'function' ? header.inject() : {}) }
    const artifacts = registered.find((r) => r.key === 'gaea-sidepanel/artifacts')
    const illustrations = registered.find((r) => r.key === 'gaea-sidepanel/illustrations')
    const nebula = registered.find((r) => r.key === 'gaea-sidepanel/memory-nebula')
    const Shell = () => {
      const preset = React.useSyncExternalStore((notify) => { listeners.add(notify); return () => listeners.delete(notify) }, presetOf)
      return React.createElement('div', { id: 'smoke-shell', 'data-preset': preset },
        React.createElement('section', { id: 'artifacts' }, artifacts && React.createElement(artifacts.Comp, {
          sessionId: 's-cost', useSessions,
          hooks: { tabInfo: () => ({ tab: { kind: 'gaea-artifacts', actions: { openResource: (a) => { globalThis.__gaeaTabOpen = a } } } }) },
        })),
        React.createElement('section', { id: 'illustrations' }, illustrations && React.createElement(illustrations.Comp, { sessionId: 's-cost', useSessions })),
        React.createElement('section', { id: 'nebula' }, nebula && React.createElement(nebula.Comp, {})),
        React.createElement('section', { id: 'header' }, header && React.createElement(header.Comp, headerProps)))
    }
    return { Comp: Shell, props: {} }
  },
  respond(route, body, state, q) {
    if (route === 'http://127.0.0.1:8899/healthz') return { body: { ok: true, service: 'dsh-nebula-memory' } }
    if (route === GAPI + '/artifacts') {
      if (body && typeof body === 'object') {
        state.opens = [...(state.opens || []), body]
        if (state.openFails) return { status: 409, body: { ok: false, error: '宿主桌面不可用，无法用系统程序打开' } }
        return ok({ action: body.action })
      }
      state.lists = [...(state.lists || []), q.session]
      if (state.noFiles) return ok({ root: 'C:\\proj', files: [], truncated: false })
      return ok({ root: 'C:\\proj', files: ARTIFACTS, truncated: state.truncated === true })
    }
    if (route === GAPI + '/artifacts/meta') {
      state.metaReads = [...(state.metaReads || []), q.session]
      if (state.metaFails) return { status: 500, body: { ok: false, error: '证据目录读取失败' } }
      return ok({ registry: state.registryOverride ?? REGISTRY, versions: VERSIONS, journal: { available: true, reason: '', cards: state.restoreHappened ? [CARD('ev-2003', 'artifacts', '交付/投标报价表.xlsx', true), ...CARDS] : CARDS } })
    }
    if (route === GAPI + '/artifacts/status') {
      state.marks = [...(state.marks || []), body]
      const next = { ...REGISTRY }
      if (body.status === 'open') delete next[body.path]
      else next[body.path] = { status: body.status, at: '2026-12-15T13:00:00.000+08:00', versionAt: 1767300120, versionHash: '' }
      state.registryOverride = next
      return ok({ status: body.status, path: body.path, registry: next })
    }
    if (route === GAPI + '/artifacts/restore') {
      state.restores = [...(state.restores || []), body]
      state.restoreHappened = true
      return ok({ path: 'C:\\proj\\交付\\投标报价表.xlsx', rel: '交付/投标报价表.xlsx', restoredBytes: 20480, newCardId: 'ev-2003' })
    }
    if (route === GAPI + '/artifacts/zip') {
      state.zips = [...(state.zips || []), body]
      if (state.zipFails) return { status: 413, body: { ok: false, error: '打包总量超过 512MB 上限' } }
      return ok({ name: 'gaea-会话产物-20261215-130000.zip', rel: '.gaea/exports/gaea-会话产物-20261215-130000.zip', abs: 'C:\\proj\\.gaea\\exports\\gaea-会话产物-20261215-130000.zip', entries: body.paths.length, bytes: 456789, skipped: 0 })
    }
    if (route === WAPI + '/shelf') return ok({ root: 'C:\\AI\\tuwen', books: state.noBooks ? [] : BOOKS })
    if (route === WAPI + '/gallery') {
      state.galleries = [...(state.galleries || []), q.book]
      return ok({ book: q.book, images: state.noImages ? [] : IMAGES, chapters: TARGETS })
    }
    if (route === WAPI + '/chapter-images') {
      state.chapterReads = [...(state.chapterReads || []), q.chapter]
      const declared = (state.declared || {})[q.chapter] || []
      return ok({
        chapter: q.chapter,
        images: [...declared.map((rel) => ({ rel, name: rel.split('/').pop(), source: 'front-matter' })), { rel: '插图/第01章-雪落.png', name: '第01章-雪落.png', source: 'auto' }],
        declare: declared.length, auto: 1,
      })
    }
    if (route === WAPI + '/illustration/bind') {
      state.binds = [...(state.binds || []), body]
      state.declared = { ...(state.declared || {}), [body.chapter]: body.rels }
      return ok({ chapter: body.chapter, images: body.rels.map((rel) => ({ rel, name: rel.split('/').pop(), source: 'front-matter' })), declare: body.rels.length, auto: 1 })
    }
    if (route === WAPI + '/illustration/save') {
      state.saves = [...(state.saves || []), body]
      return ok({ rel: `插图/${body.name}.png` })
    }
    if (route === DREAM) {
      if (!body) {
        state.assetReads = [...(state.assetReads || []), q.asset]
        return { raw: { ok: true, status: 200, blob: async () => new globalThis.window.Blob([new Uint8Array(PNG)], { type: 'image/png' }) } }
      }
      state.dream = [...(state.dream || []), body]
      if (body.endpoint === 'getBinding') return { value: { binding: { engine: 'comfyui', model: 'z-image-turbo' } } }
      if (body.endpoint === 'generate') {
        if (state.generateBusy) return { ok: false, error: { code: 'internal', message: '已有生成任务在进行中，请等当前任务结束' } }
        return { value: { assets: [{ id: 'a1' }], binding: { engine: 'comfyui', model: 'z-image-turbo' } } }
      }
      return { ok: false, error: { code: 'internal', message: '未知端点' } }
    }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, text, calls, state, window, act, sleep } = ctx
    const sec = (id) => window.document.getElementById(id)
    const says = (id, needle) => (sec(id).textContent || '').includes(needle)
    const notice = (id) => (sec(id).querySelector('.gar-notice, .gil-notice')?.textContent || '')
    await act(async () => { await sleep(120) })

    // 注册面
    const reg = state.registered || []
    const types = reg.filter((r) => r.tabType)
    t('登记了三种页签类型（产物/插图/记忆星云），各带引导页入口', types.length === 3 && types.every((x) => Array.isArray(x.guide) && x.guide.length === 1) && types.map((x) => x.kind).sort().join() === 'gaea-artifacts,gaea-illustrations,gaea-memory-nebula', JSON.stringify(types.map((x) => [x.id, x.kind, x.guide && x.guide.length])))
    const bodies = reg.filter((r) => r.name === 'sidebar.right.pane.tab')
    t('三份正文按类型 id 挂键，类型 id 互不相同', bodies.map((b) => b.key).sort().join() === 'gaea-sidepanel/artifacts,gaea-sidepanel/illustrations,gaea-sidepanel/memory-nebula' && new Set(types.map((x) => x.id)).size === 3, JSON.stringify(bodies.map((b) => b.key)))
    t('会话头入口登记在 utilities 槽并注入开页签动作', reg.some((r) => r.name === 'conversation.session.header.utilities' && typeof r.inject === 'function'), JSON.stringify(reg.map((r) => r.name)))

    // 记忆星云：healthz 桩认 service 名 → 探到 8899 就挂 iframe
    await act(async () => { await sleep(80) })
    const nebulaFrame = () => sec('nebula').querySelector('iframe[src*="127.0.0.1:8899"]')
    t('记忆星云：探到本家引擎口（8899 优先）并挂 iframe', !!nebulaFrame() && /\?rev=\d+/.test(nebulaFrame().getAttribute('src') || ''), sec('nebula').textContent || '')

    // 产物
    t('「产物」正文按会话拉清单并列出文件', (state.lists || []).join() === 's-cost' && says('artifacts', '投标报价表') && says('artifacts', '成果说明'), sec('artifacts').textContent.slice(0, 200))
    t('交付区文件带「交付」标', !!sec('artifacts').querySelector('.gar-badge'), '')
    t('图片行用图片字节地址当缩略图', !!sec('artifacts').querySelector('.gar-glyph img[src*="/artifacts/file?session=s-cost"]'), '')
    const rows = () => qa('#artifacts .gar-row').length
    t('五个产物都列出', rows() === 5, String(rows()))
    const chip = (label) => qa('#artifacts .gar-chip').find((b) => (b.textContent || '').trim() === label)
    await click(chip('图片'))
    t('按类型筛选：图片只剩 1 行', rows() === 1, String(rows()))
    await click(chip('全部'))
    await setValue(sec('artifacts').querySelector('input[data-stub="Input"]'), '报价')
    t('搜文件名：命中 1 行', rows() === 1 && says('artifacts', '投标报价表'), String(rows()))
    await setValue(sec('artifacts').querySelector('input[data-stub="Input"]'), '')
    const tool = (label) => qa('#artifacts .gar-tool').find((b) => b.getAttribute('aria-label') === label)
    await click(qa('#artifacts .gar-name button')[0])
    t('预览：地址是会话文件地址（按段编码）', globalThis.__gaeaTabOpen === address('s-cost', '交付/投标报价表.xlsx'), String(globalThis.__gaeaTabOpen))
    await click(tool('打开'))
    t('打开：POST open（带会话、工作区相对路径、动作）', (state.opens || []).some((b) => b.action === 'open' && b.path === '交付/投标报价表.xlsx' && b.session === 's-cost'), JSON.stringify(state.opens))
    await click(tool('所在文件夹'))
    t('定位：POST reveal', (state.opens || []).some((b) => b.action === 'reveal'), JSON.stringify(state.opens))
    await click(tool('复制路径'))
    t('复制路径：出回执（jsdom 没有剪贴板 → 走失败提示）', says('artifacts', '复制'), notice('artifacts'))
    state.openFails = true
    await click(tool('打开'))
    t('打开失败如实报错', says('artifacts', '宿主桌面不可用'), notice('artifacts'))
    state.openFails = false

    // —— 产物页四件：验收标记 / 版本时间线 / 打包下载 / 证据卡回滚 ——
    const btn = (label) => qa('#artifacts button').find((b) => b.getAttribute('aria-label') === label)
    t('登记面：验收徽标（已验收）与汇总「已验收 1/5」', !!sec('artifacts').querySelector('.gar-badge.is-ok') && says('artifacts', '已验收 1/5'), sec('artifacts').querySelector('.gar-toolbar-2')?.textContent || '')
    const chip2 = (label) => qa('#artifacts .gar-toolbar-2 .gar-chip').find((b) => (b.textContent || '').trim() === label)
    await click(chip2('已验收'))
    t('按验收状态筛选：只剩已验收那行', rows() === 1 && says('artifacts', '投标报价表'), String(rows()))
    await click(chip2('全部'))
    t('vN 徽标：登记版本 ≥2 的文件带 v2', says('artifacts', 'v2'), sec('artifacts').querySelector('.gar-list')?.textContent.slice(0, 120))
    await click(btn('版本时间线'))
    t('时间线展开：登记版+证据卡合并成列（2 登记 + 1 卡），可恢复的卡带恢复按钮', sec('artifacts').querySelectorAll('.gar-vrow').length === 3 && [...qa('#artifacts .gar-vrestore')].some((b) => !b.disabled) && says('artifacts', '登记'), sec('artifacts').querySelector('.gar-timeline')?.textContent.slice(0, 160))
    await click(qa('#artifacts .gar-vrestore').find((b) => !b.disabled))
    t('恢复：POST restore 带卡 id，回执说明恢复前留了快照', (state.restores || []).length === 1 && state.restores[0].cardId === 'ev-2001' && says('artifacts', '已恢复') && says('artifacts', '快照'), notice('artifacts'))
    t('恢复后重拉清单与登记面', (state.lists || []).length >= 2 && (state.metaReads || []).length >= 2, JSON.stringify({ lists: (state.lists || []).length, meta: (state.metaReads || []).length }))
    await click(btn('证据卡'))
    t('证据卡区：卡列出来、不可恢复卡给原因不按钮、可恢复卡给按钮', sec('artifacts').querySelectorAll('.gar-ccard').length >= 2 && says('artifacts', '无基线快照（生成类新文件）') && [...qa('#artifacts .gar-ccard .gar-vrestore')].every((b) => !b.disabled) && qa('#artifacts .gar-ccard').length === qa('#artifacts .gar-ccard .gar-vrestore').length + 1, sec('artifacts').querySelector('.gar-cards')?.textContent.slice(0, 200))
    await click(btn('要求修改'))
    t('标记要求修改：POST status=redo，徽标出现', (state.marks || []).some((m) => m.status === 'redo' && m.path === '交付/投标报价表.xlsx') && !!sec('artifacts').querySelector('.gar-badge.is-redo'), JSON.stringify(state.marks))
    await click(btn('要求修改'))
    t('再点同状态=重新查看：POST open 回待验收，徽标消失', (state.marks || []).some((m) => m.status === 'open' && m.path === '交付/投标报价表.xlsx') && !sec('artifacts').querySelector('.gar-badge.is-redo'), JSON.stringify(state.marks))
    await click(btn('打包下载'))
    t('打包：POST zip 带可见清单全部路径，回执带 exports 落点', (state.zips || []).length === 1 && state.zips[0].paths.length === 5 && says('artifacts', '已打包 5 个文件') && says('artifacts', '.gaea/exports'), notice('artifacts'))
    state.registryOverride = undefined
    state.metaFails = true
    await click(btn('刷新产物'))
    t('登记面拉取失败：清单照常，验收 UI 整体降级（无筛选、无徽标）', rows() === 5 && !sec('artifacts').querySelector('.gar-toolbar-2 .gar-chips') && !sec('artifacts').querySelector('.gar-badge.is-ok') && !sec('artifacts').querySelector('.gar-badge.is-redo'), sec('artifacts').querySelector('.gar-toolbar-2')?.textContent || '')
    state.metaFails = false

    // 插图：会话工作区就是「长夜行」→ 自动认书
    t('插图：按会话工作区认书（拉了长夜行的图册）', (state.galleries || []).join() === '长夜行', JSON.stringify(state.galleries))
    const cards = () => qa('#illustrations .gil-card').length
    t('三张图都列出，带来源标与章号', cards() === 3 && !!sec('illustrations').querySelector('.gil-badge.is-auto') && says('illustrations', '第 2 章'), sec('illustrations').textContent.slice(0, 240))
    await setSelect(sec('illustrations').querySelector('select[aria-label="按章节筛选"]'), '1')
    t('按章筛选：只剩第 1 章那张', cards() === 1, String(cards()))
    await setSelect(sec('illustrations').querySelector('select[aria-label="按章节筛选"]'), '0')
    await click(sec('illustrations').querySelector('.gil-card-open'))
    t('点图开灯箱', !!sec('illustrations').querySelector('[data-stub="ImageLightbox"] img[src*="/image?book="]'), '')
    await click(sec('illustrations').querySelector('[data-lightbox-close]'))
    t('关灯箱', !sec('illustrations').querySelector('[data-stub="ImageLightbox"]'), '')

    // 挂接：先读这一章的现状，再把图并进声明整表替换
    const cardTool = (index, label) => [...qa('#illustrations .gil-card')[index].querySelectorAll('.gil-tool')].find((b) => b.getAttribute('aria-label') === label)
    const binder = () => sec('illustrations').querySelector('[role="dialog"][aria-label="挂到章节"]')
    await click(cardTool(2, '挂到章节')) // 第三张：封面.png
    t('挂接面板打开、默认落第一章定稿', !!binder() && (binder().querySelector('select')?.value || '') === '定稿/001-雪落.md', binder()?.textContent || '')
    await act(async () => { await sleep(40) })
    await click(byTextIn(binder(), '挂到这一章'))
    t('挂到这一章：POST bind（声明并入，带上现读的清单）', (state.binds || []).length === 1 && state.binds[0].chapter === '定稿/001-雪落.md' && state.binds[0].rels.includes('插图/封面.png') && (state.chapterReads || []).includes('定稿/001-雪落.md'), JSON.stringify(state.binds))
    t('挂完给回执并重拉图册', says('illustrations', '已挂到') && (state.galleries || []).length >= 2, notice('illustrations'))
    await click(cardTool(2, '挂到章节'))
    await act(async () => { await sleep(40) })
    t('已挂过的图：面板给的是「从这一章撤下」', !!byTextIn(binder(), '从这一章撤下'), binder()?.textContent || '')
    await click(byTextIn(binder(), '从这一章撤下'))
    t('撤下：声明里去掉这张', (state.binds || []).length === 2 && !state.binds[1].rels.includes('插图/封面.png'), JSON.stringify(state.binds))

    // 上传：选了图就存进书的「插图/」
    const input = sec('illustrations').querySelector('input[type="file"]')
    const file = new window.File([new Uint8Array(PNG)], '远景.png', { type: 'image/png' })
    await act(async () => {
      Object.defineProperty(input, 'files', { value: [file], configurable: true })
      input.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    await act(async () => { await sleep(60) })
    t('上传：POST save，带 data URL 与文件名', (state.saves || []).length === 1 && /^data:image\/png;base64,/.test(state.saves[0].dataUrl) && state.saves[0].name === '远景' && state.saves[0].book === '长夜行', JSON.stringify(state.saves))

    // 生成：绘梦 RPC 出图 → 取字节 → 存进书
    await click([...sec('illustrations').querySelectorAll('button')].find((b) => (b.getAttribute('title') || '').startsWith('用绘梦的引擎')))
    const gen = () => sec('illustrations').querySelector('[role="dialog"][aria-label="生成插图"]')
    t('生成面板打开、读到引擎绑定', !!gen() && (gen().textContent || '').includes('comfyui / z-image-turbo'), gen()?.textContent || '')
    await setValue(gen().querySelector('textarea'), '雨后桔园，晨雾')
    await click(byTextIn(gen(), '生成', true))
    await act(async () => { await sleep(80) })
    t('生成：先问绑定再下单，取图后存进书', (state.dream || []).map((c) => c.endpoint).join() === 'getBinding,generate' && (state.assetReads || []).join() === 'a1' && state.saves.length === 2 && state.saves[1].name === '雨后桔园，晨雾' && state.saves[1].dataUrl.startsWith('data:image/png;base64,'), JSON.stringify({ dreamCalls: state.dream, assetReads: state.assetReads, saves: state.saves && state.saves.map((s) => s.name) }))
    t('生成完出回执', says('illustrations', '已生成并存进'), notice('illustrations'))

    // 会话头入口：按预设换页签
    const headBtn = () => sec('header').querySelector('.gsp-head')
    t('造价会话：会话头出「产物」入口', !!headBtn() && (headBtn().textContent || '').includes('产物'), sec('header').textContent || '')
    await click(headBtn())
    t('点入口 → 在本会话右栏开「产物」页签', (state.sidebarOpens || []).some((o) => o.kind === 'gaea-artifacts' && o.sessionId === 's-cost'), JSON.stringify(state.sidebarOpens))
    await act(async () => { globalThis.__gaeaSetPreset('wenxue'); await sleep(30) })
    t('文学会话：入口换成「插图」', !!headBtn() && (headBtn().textContent || '').includes('插图'), sec('header').textContent || '')
    await click(headBtn())
    t('点入口 → 开「插图」页签', (state.sidebarOpens || []).some((o) => o.kind === 'gaea-illustrations'), JSON.stringify(state.sidebarOpens))
    await act(async () => { globalThis.__gaeaSetPreset('general'); await sleep(30) })
    t('别的预设：不出入口', !headBtn(), sec('header').textContent || '')
    t('书下拉在（右栏按会话认书后仍可换书）', !!sec('illustrations').querySelector('select[aria-label="选择作品"]'), '')

    // 空态
    state.noImages = true
    await click(sec('illustrations').querySelector('[aria-label="刷新图册"]'))
    t('空图册：如实空态', says('illustrations', '这本书还没有插图') && cards() === 0, sec('illustrations').textContent.slice(0, 160))
    state.noFiles = true
    await click(sec('artifacts').querySelector('[aria-label="刷新产物"]'))
    t('空工作区：如实空态', says('artifacts', '工作区里还没有产物') && rows() === 0, sec('artifacts').textContent.slice(0, 160))
    void text; void calls
  },
}
