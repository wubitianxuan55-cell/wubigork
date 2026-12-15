// sidepanel.mjs — 官方产物收口后的右栏冒烟：只保留「插图」一种 Gaea 页签，
// 不再注册产物类型、产物正文或造价/方案会话头产物入口（记忆面板是自建件
// gaea-memory 自带并挂一级导轨，2026-12-15 起不在这里安家）。
const WAPI = '/gaea/wapi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const BOOKS = [{ name: '长夜行', path: 'C:\\AI\\tuwen\\长夜行' }, { name: '雾港', path: 'C:\\AI\\tuwen\\雾港' }]
const IMG = (rel, source, chapter) => ({ rel, name: rel.split('/').pop(), source, size: 1536000, modTime: 1767300000, chapter })
const IMAGES = [IMG('插图/第01章-雪落.png', 'workspace', 1), IMG('.gaea/uploads/gen-1.png', 'uploads', 2), IMG('插图/封面.png', 'workspace', 0)]
const TARGETS = [
  { path: '定稿/001-雪落.md', name: '001-雪落.md', number: 1, title: '雪落', stage: '定稿' },
  { path: '章节/001-雪落.md', name: '001-雪落.md', number: 1, title: '雪落', stage: '章节' },
]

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
  pick(registered, { React }) {
    const session = { byId: { 's-wx': { projectionValues: { agentPreset: 'wenxue' }, cwd: 'C:\\AI\\tuwen\\长夜行' } } }
    const listeners = new Set()
    const presetOf = () => session.byId['s-wx'].projectionValues.agentPreset
    globalThis.__gaeaSetPreset = (preset) => {
      session.byId['s-wx'].projectionValues.agentPreset = preset
      for (const notify of listeners) notify()
    }
    const useSessions = (sel) => sel(session)
    const header = registered.find((r) => r.name === 'conversation.session.header.utilities')
    const headerProps = { sessionId: 's-wx', useSessions, ...(header && typeof header.inject === 'function' ? header.inject() : {}) }
    const illustrations = registered.find((r) => r.key === 'gaea-sidepanel/illustrations')
    const Shell = () => {
      const preset = React.useSyncExternalStore((notify) => { listeners.add(notify); return () => listeners.delete(notify) }, presetOf)
      return React.createElement('div', { id: 'smoke-shell', 'data-preset': preset },
        React.createElement('section', { id: 'illustrations' }, illustrations && React.createElement(illustrations.Comp, { sessionId: 's-wx', useSessions })),
        React.createElement('section', { id: 'header' }, header && React.createElement(header.Comp, headerProps)))
    }
    return { Comp: Shell, props: {} }
  },
  respond(route, body, state, q) {
    if (route === WAPI + '/shelf') return ok({ root: 'C:\\AI\\tuwen', books: BOOKS })
    if (route === WAPI + '/gallery') {
      state.galleries = [...(state.galleries || []), q.book]
      return ok({ book: q.book, images: state.noImages ? [] : IMAGES, chapters: TARGETS })
    }
    if (route === WAPI + '/chapter-images') return ok({ chapter: q.chapter, images: [], declare: 0, auto: 0 })
    return
  },
  async steps(ctx) {
    const { t, click, setSelect, qa, window, state, act, sleep } = ctx
    const sec = (id) => window.document.getElementById(id)
    await act(async () => { await sleep(140) })

    const reg = state.registered || []
    const types = reg.filter((r) => r.tabType)
    t('只登记插图一种页签', types.length === 1 && Array.isArray(types[0].guide) && types[0].guide.length === 1 && types[0].kind === 'gaea-illustrations', JSON.stringify(types.map((x) => [x.id, x.kind])))
    const bodies = reg.filter((r) => r.name === 'sidebar.right.pane.tab')
    t('只挂一份 Gaea 右栏正文，没有产物正文', bodies.map((b) => b.key).join() === 'gaea-sidepanel/illustrations', JSON.stringify(bodies.map((b) => b.key)))
    t('不再注册任何 gaea-artifacts 类型或正文', !reg.some((r) => JSON.stringify(r).includes('gaea-artifacts') || JSON.stringify(r).includes('/artifacts')))
    t('记忆面板不在 Gaea 右栏安家（自建 gaea-memory 面板走一级导轨）', !reg.some((r) => /nebula|memory/i.test(JSON.stringify(r))))

    await act(async () => { await sleep(80) })

    t('插图：按文学会话工作区自动认书', (state.galleries || []).join() === '长夜行', JSON.stringify(state.galleries))
    const cards = () => qa('#illustrations .gil-card').length
    t('插图：三张图列出并带章号/来源', cards() === 3 && !!sec('illustrations').querySelector('.gil-badge.is-auto') && (sec('illustrations').textContent || '').includes('第 2 章'))
    await setSelect(sec('illustrations').querySelector('select[aria-label="按章节筛选"]'), '1')
    t('插图：按章筛选保留第一章', cards() === 1, String(cards()))

    const headBtn = () => sec('header').querySelector('.gsp-head')
    t('文学会话：会话头仍有「插图」入口', !!headBtn() && (headBtn().textContent || '').includes('插图'))
    await click(headBtn())
    t('点会话头入口打开插图页签', (state.sidebarOpens || []).some((o) => o.kind === 'gaea-illustrations' && o.sessionId === 's-wx'), JSON.stringify(state.sidebarOpens))
    await act(async () => { globalThis.__gaeaSetPreset('cost'); await sleep(30) })
    t('造价会话：不再出现 Gaea 产物入口', !headBtn(), sec('header').textContent || '')
    await act(async () => { globalThis.__gaeaSetPreset('proposal'); await sleep(30) })
    t('方案会话：不再出现 Gaea 产物入口', !headBtn(), sec('header').textContent || '')

    state.noImages = true
    await click(sec('illustrations').querySelector('[aria-label="刷新图册"]'))
    t('空图册仍如实显示空态', (sec('illustrations').textContent || '').includes('这本书还没有插图') && cards() === 0)
  },
}
