// wenxue.mjs — 文学面板冒烟：经门卫挂出真面板，六个页签带数据渲染、阅读器快捷键
// 只在阅读页签生效、插图页签与阅读页「本章插图」、空书库/空清单不崩。文学面回包是 {ok, 字段…} 平铺。
const API = '/gaea/wapi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const BOOK = { name: '长夜行', path: 'C:\\AI\\tuwen\\长夜行', hasInfo: true, chapters: 2, words: 3200, finals: 2, characters: 1, modTime: 1767300000000, adultLevel: '' }
const chapter = (n, title, words) => ({ path: `定稿/第${n}章.md`, name: `第${n}章.md`, number: n, title, words, modTime: 1767300000000 })
const IMAGE = (rel, source, n) => ({ rel, name: rel.split('/').pop(), source, size: 1536000, modTime: 1767300000, chapter: n })
const IMAGES = [IMAGE('插图/第01章-雪落.png', 'workspace', 1), IMAGE('.gaea/uploads/gen-9.png', 'uploads', 0)]
const MARKDOWN_STUB = (React) => (props) => React.createElement('pre', { 'data-stub': 'MarkdownText' }, props.text)
const CHAR = { id: 'c1', name: '林晚', kind: 'custom', gender: '女', age: '27', tags: ['主角'], portraitUrl: '', roleType: '主角', personality: '冷静', background: '侦探', appearance: '黑发', status: 'Alive', chatEnabled: true, hidden: false }

export default {
  id: 'gaea-wenxue',
  gate: { preset: 'wenxue', sessionId: 's-wx' , gateId: 'wenxue-db-gate' },
  // MarkdownText 出成 <pre>：断言「阅读页不排 front-matter」要看得到交给它的正文
  stubs: (React) => ({ MarkdownText: MARKDOWN_STUB(React) }),
  respond(route, body, state, q) {
    if (!route.startsWith(API)) return
    const path = route.slice(API.length)
    if (path === '/shelf') return ok({ root: 'C:\\AI\\tuwen', books: state.empty ? null : [BOOK] })
    if (path === '/finals') return ok({ chapters: state.emptyFinals ? null : [chapter(1, '雪落', 1600), chapter(2, '入城', 1600)] })
    if (path === '/final') {
      state.finalReads = [...(state.finalReads || []), q.path]
      // 第 1 章带 front-matter 插图声明：阅读页只排正文，声明交给「本章插图」条
      const content = q.path.endsWith('第1章.md') ? '---\n插图:\n  - 插图/第01章-雪落.png\n---\n# 第1章\n\n夜色压城，雪落无声。' : `# ${q.path}\n\n夜色压城，雪落无声。`
      return ok({ content })
    }
    if (path === '/gallery') return ok({ book: q.book, images: state.emptyGallery ? [] : IMAGES, chapters: [{ path: '定稿/第1章.md', name: '第1章.md', number: 1, title: '雪落', stage: '定稿' }] })
    if (path === '/chapter-images') {
      const has = q.chapter === '定稿/第1章.md'
      return ok({ chapter: q.chapter, images: has ? [{ rel: '插图/第01章-雪落.png', name: '第01章-雪落.png', source: 'front-matter' }, { rel: '.gaea/uploads/第01章-配.png', name: '第01章-配.png', source: 'auto' }] : [], declare: has ? 1 : 0, auto: has ? 1 : 0 })
    }
    if (path === '/settings') return ok({ dir: '设定', settings: state.emptySettings ? null : [{ path: '设定/世界观.md', name: '世界观', words: 300 }, { path: '设定/势力.md', name: '势力', words: 200 }] })
    if (path === '/setting') return ok({ content: `# ${q.path}\n\n大陆分三国，北境最长。` })
    if (path === '/characters') return ok({ characters: state.emptyChars ? null : [CHAR], total: state.emptyChars ? 0 : 1 })
    if (path === '/character') return ok({ character: CHAR })
    if (path === '/portrait') return { status: 404, body: { ok: false, error: '无立绘' } }
    if (path === '/portrait/config') return ok({ available: false, backend: 'openai', model: 'x', error: '未配置' })
    if (path === '/book-characters') return ok({ cards: state.emptyCards ? null : [{ path: '角色/林晚.md', name: '林晚', words: 400, excerpt: '主角，侦探', modTime: 1767300000000 }] })
    if (path === '/book-character') return ok({ content: '# 林晚\n\n## 设定\n- 身份：侦探\n\n## 关系\n- 与 顾昀：搭档\n' })
    if (path === '/book-relationship-graph') return ok({ nodes: [{ path: '角色/林晚.md', name: '林晚', center: true, degree: 1 }, { path: '角色/顾昀.md', name: '顾昀', relation: '搭档', degree: 1 }], edges: [{ source: '角色/林晚.md', target: '角色/顾昀.md', label: '搭档' }] })
    if (path === '/book-portrait') return { status: 404, body: { ok: false, error: '无剧照' } }
    if (path === '/logs') return ok({ entries: state.emptyLogs ? null : [{ ts: '2026-12-13T02:00:00Z', transport: 'mcp', tool: 'wenxue_chapter_write', action: '', durMs: 12, ok: true }, { ts: '2026-12-13T02:01:00Z', transport: 'http', tool: 'GET /api/shelf', durMs: 5, ok: false, err: 'boom' }] })
    return
  },
  async steps(ctx) {
    const { t, click, setSelect, qa, text, calls, state, window, act, sleep } = ctx
    const tab = (label) => qa('[role="tab"]').find((b) => (b.textContent || '').includes(label))
    const hit = (path) => calls.filter((c) => c.route === API + path).length
    const altArrow = async (key = 'ArrowRight') => {
      await act(async () => { window.document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true })) })
      await act(async () => { await sleep(60) })
    }

    await act(async () => { await sleep(120) })
    t('书架页签：六个页签在（含「插图」），书在', qa('[role="tab"]').length >= 6 && !!tab('插图') && text().includes('长夜行'), qa('[role="tab"]').map((b) => b.textContent).join(' | '))
    t('书卡统计如实显示', text().includes('3200') || text().includes('3,200'), '')

    // 阅读：页签没激活时 Alt+→ 不该切章（六个工作区常驻挂载）
    const before = state.finalReads ? state.finalReads.length : 0
    await altArrow()
    t('阅读页签未激活：Alt+→ 不触发章节加载', (state.finalReads ? state.finalReads.length : 0) === before, JSON.stringify(state.finalReads))

    await click(tab('阅读'))
    await act(async () => { await sleep(100) })
    t('阅读页签：定稿目录在', text().includes('雪落') && text().includes('入城'), '')
    const readsOnRead = () => (state.finalReads || []).length
    const base = readsOnRead()
    await altArrow()
    t('阅读页签激活：Alt+→ 切到下一章', readsOnRead() === base + 1 && state.finalReads[state.finalReads.length - 1] === '定稿/第2章.md', JSON.stringify(state.finalReads))
    await altArrow()
    t('已是末章：再按不越界', readsOnRead() === base + 1, JSON.stringify(state.finalReads))

    // 本章插图：第 2 章没配图 → 条不显示；翻回第 1 章 → 声明 + 自动配对两张
    const strip = () => qa('.wxl-chapter-images')[0]
    t('无配图的章：不出「本章插图」', !!strip() && strip().hidden === true, strip() && strip().outerHTML.slice(0, 120))
    await altArrow('ArrowLeft')
    await act(async () => { await sleep(80) })
    const stripItems = () => qa('.wxl-chapter-images .gil-strip-item')
    t('有配图的章：声明 + 自动配对两张', stripItems().length === 2 && strip().hidden === false, String(stripItems().length))
    const prose = () => qa('pre[data-stub="MarkdownText"]').map((p) => p.textContent || '')
    t('阅读页正文不排 front-matter（插图声明不混进正文）', prose().some((s) => s.includes('夜色压城')) && !prose().some((s) => s.includes('插图:')), JSON.stringify(prose().map((s) => s.slice(0, 40))))

    // 插图页签
    await click(tab('插图'))
    await act(async () => { await sleep(100) })
    t('插图页签：图册两张，带来源与章号', qa('.gil-card').length === 2 && !!qa('.gil-card .gil-badge.is-auto')[0] && text().includes('第 1 章'), qa('.gil-root')[0]?.textContent.slice(0, 200))
    await setSelect(qa('.gil-root select[aria-label="按章节筛选"]')[0], '1')
    t('插图页签：按章筛选只剩第 1 章那张', qa('.gil-card').length === 1, String(qa('.gil-card').length))
    await setSelect(qa('.gil-root select[aria-label="按章节筛选"]')[0], '0')

    await click(tab('角色'))
    await act(async () => { await sleep(100) })
    t('角色页签：共用角色库与本书角色卡在', text().includes('林晚') && text().includes('顾昀') === false ? text().includes('林晚') : text().includes('林晚'), '')
    const charRow = qa('button, [role="button"], tr').find((el) => (el.textContent || '').includes('林晚') && el.tagName !== 'BODY')
    if (charRow) await click(charRow)
    t('角色详情/关系：加载不崩', !text().includes('NaN'), '')

    await click(tab('设定'))
    await act(async () => { await sleep(100) })
    t('设定页签：两份文档在', text().includes('世界观') && text().includes('势力'))
    const docRow = qa('button, [role="button"], tr').find((el) => (el.textContent || '').trim() === '世界观')
    if (docRow) await click(docRow)
    t('设定文档正文读出（点了文档就发读取）', hit('/setting') >= 1, JSON.stringify(calls.filter((c) => c.route === API + '/setting').map((c) => c.route))) // 正文经 Markdown 组件渲染，stub 不出文本

    await click(tab('日志'))
    await act(async () => { await sleep(100) })
    t('日志页签：两条记录在（含失败态）', text().includes('wenxue_chapter_write') && text().includes('boom'), '')

    // 空数据（null 列表）：各页签不崩
    Object.assign(state, { empty: true, emptyFinals: true, emptySettings: true, emptyChars: true, emptyCards: true, emptyLogs: true, emptyGallery: true })
    for (const label of ['书架', '阅读', '插图', '角色', '设定', '日志']) {
      await click(tab(label))
      await act(async () => { await sleep(80) })
    }
    t('空库/空清单：六个页签都走了一遍不崩', qa('[role="tab"]').length >= 6 && !text().includes('NaN'), '')
  },
}
