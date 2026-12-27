// wenxue.mjs — 文学面板冒烟：经门卫挂出真面板，六个页签带数据渲染、阅读器快捷键
// 只在阅读页签生效、插图页签与阅读页「本章插图」、空书库/空清单不崩、私密保护三件
// （隐藏恒滤现书豁免/失焦遮罩/首页匿名化）。文学面回包是 {ok, 字段…} 平铺。
const API = '/gaea/wapi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const BOOK = { name: '长夜行', path: 'C:\\AI\\tuwen\\长夜行', hasInfo: true, chapters: 2, words: 3200, finals: 2, characters: 1, modTime: 1767300000000, adultLevel: '' }
const UNRESTRICTED_BOOK = { name: '夜航西', path: 'C:\\AI\\tuwen\\夜航西', hasInfo: true, chapters: 1, words: 900, finals: 1, characters: 0, modTime: 1767400000000, adultLevel: '深度成人（无限制）' }
const chapter = (n, title, words) => ({ path: `定稿/第${n}章.md`, name: `第${n}章.md`, number: n, title, words, modTime: 1767300000000 })
const IMAGE = (rel, source, n) => ({ rel, name: rel.split('/').pop(), source, size: 1536000, modTime: 1767300000, chapter: n })
const IMAGES = [IMAGE('插图/第01章-雪落.png', 'workspace', 1), IMAGE('.gaea/uploads/gen-9.png', 'uploads', 0)]
const MARKDOWN_STUB = (React) => (props) => React.createElement('pre', { 'data-stub': 'MarkdownText' }, props.text)
const CHAR = { id: 'c1', name: '林晚', kind: 'custom', gender: '女', age: '27', tags: ['主角'], portraitUrl: '', roleType: '主角', personality: '冷静', background: '侦探', appearance: '黑发', status: 'Alive', chatEnabled: true, hidden: false }

export default {
  id: 'gaea-wenxue',
  gate: { preset: 'wenxue', sessionId: 's-wx' , gateId: 'wenxue-db-gate' },
  // MarkdownText 出成 <pre>：断言「阅读页不排 front-matter」要看得到交给它的正文；
  // Input 出真 <input>（删书确认要打书名，通用 stub 只渲染 div 吃不了 setValue）
  stubs: (React) => ({
    MarkdownText: MARKDOWN_STUB(React),
    Input: React.forwardRef(function StubInput(props, ref) {
      return React.createElement('input', {
        ref,
        value: props.value,
        placeholder: props.placeholder,
        'aria-label': props['aria-label'],
        onChange: (event) => props.onChange && props.onChange({ target: { value: event.target.value } }),
        onKeyDown: props.onKeyDown,
      })
    }),
  }),
  respond(route, body, state, q) {
    if (!route.startsWith(API)) return
    const path = route.slice(API.length)
    if (path === '/shelf') return ok({ root: 'C:\\AI\\tuwen', books: state.empty ? null : (state.unrestricted ? [UNRESTRICTED_BOOK, BOOK] : [BOOK]) })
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
    if (path === '/progress') {
      // 阅读进度存档（2026-12-26 W1）：GET 回场景预置的服务端账（state.serverProgress），
      // PUT 记下来当新账（模拟另一台设备写在服务端落了地）
      if (body && typeof body === 'object' && body.lastPath !== undefined) { state.serverProgress = body; return ok({}) }
      return ok({ progress: state.serverProgress || null })
    }
    if (path === '/book/delete') {
      // 删书（2026-12-26）：记账（断言请求带真书名），deleteFail 模拟旁车 500
      state.deletes = [...(state.deletes || []), body]
      if (state.deleteFail) return { status: 500, body: { ok: false, error: '模拟删除失败' } }
      return ok({ name: body && body.name })
    }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, text, calls, state, window, act, sleep } = ctx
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
    // 2026-12-19 审计：原断言的三目两臂同值（恒真），顾昀检查被白丢——改成真能失败
    // 的形态：共用库数据要真拉到、且把林晚渲染出来（本书角色卡按模式懒拉，不在此断言）。
    t('角色页签：共用角色库拉到数据且渲染出林晚', text().includes('林晚') && hit('/characters') >= 1, JSON.stringify([hit('/characters'), text().slice(0, 120)]))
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

    // ── 私密保护（纯面板层，localStorage 三键）：按钮条件渲染、隐藏恒滤现书豁免、
    // 失焦遮罩（blur + visibilitychange）、首页匿名化 ──
    await click(tab('书架'))
    t('全年龄书库：不出「私密保护」按钮', qa('.wxl-privacy-anchor').length === 0, String(qa('.wxl-privacy-anchor').length))
    state.unrestricted = true
    await click(qa('button').find((b) => (b.textContent || '').includes('刷新')))
    await act(async () => { await sleep(120) })
    t('无限制档书入库：「私密保护」按钮出现', qa('.wxl-privacy-anchor').length === 1, String(qa('.wxl-privacy-anchor').length))

    await click(qa('.wxl-privacy-anchor button')[0])
    await act(async () => { await sleep(60) })
    const popRows = () => qa('.wxl-privacy-book')
    t('隐私面板：书目两行 + 遮罩开关缺省为开', popRows().length === 2 && qa('.wxl-privacy-toggle input')[0]?.checked === true, String(popRows().length))
    const maskBox = qa('.wxl-privacy-toggle input')[0]
    await click(maskBox)
    t('遮罩开关关：localStorage=0', window.localStorage.getItem('gaea.v5.wenxue.privacy.mask.v1') === '0', String(window.localStorage.getItem('gaea.v5.wenxue.privacy.mask.v1')))
    await click(maskBox)
    t('遮罩开关再开：localStorage=1', window.localStorage.getItem('gaea.v5.wenxue.privacy.mask.v1') === '1', String(window.localStorage.getItem('gaea.v5.wenxue.privacy.mask.v1')))

    const rowOf = (name) => popRows().find((b) => (b.textContent || '').includes(name))
    const hiddenIn = () => { try { return JSON.parse(window.localStorage.getItem('gaea.v5.wenxue.privacy.hidden.v1') || '[]') } catch { return [] } }
    const gridTitles = () => qa('.wxl-book-card .wxl-book-title').map((el) => el.textContent || '')
    const optionValues = () => qa('.wxl-book-select option').map((o) => o.value || '')
    await click(rowOf('长夜行'))
    t('隐藏非现书：落清单、行置删除线、书架滤掉、下拉摘除', hiddenIn().includes('长夜行')
      && (rowOf('长夜行')?.className || '').includes('is-hidden')
      && gridTitles().join(',') === '夜航西'
      && !optionValues().includes('长夜行'),
    JSON.stringify({ hidden: hiddenIn(), grid: gridTitles(), opts: optionValues() }))
    await click(rowOf('夜航西'))
    // 2026-12-16 二次收紧（用户拍板「下拉里面还看得见已经隐藏的书籍」）：网格与下拉
    // 都严格滤掉——隐藏=全隐，现书被藏时浏览选区落到第一本可见书
    t('隐藏现书：书架网格与下拉都严格滤掉（隐藏=全隐）', gridTitles().join(',') === '' && !optionValues().includes('夜航西') && hiddenIn().length === 2, JSON.stringify({ grid: gridTitles(), hidden: hiddenIn() }))
    await click(rowOf('夜航西'))
    t('再点恢复：清单退回一本', hiddenIn().join(',') === '长夜行', JSON.stringify(hiddenIn()))
    await click(qa('.wxl-privacy-backdrop')[0])
    await act(async () => { await sleep(30) })

    // 失焦遮罩：armed=遮罩开 && 现书无限制档（现书=夜航西，刷新后数组首个）
    await act(async () => {
      window.dispatchEvent(new window.Event('blur'))
      await sleep(30)
    })
    t('失焦上罩（现书无限制档）', qa('.wxl-privacy-mask').length === 1, String(qa('.wxl-privacy-mask').length))
    await click(qa('.wxl-privacy-mask')[0])
    t('点击遮罩摘罩', qa('.wxl-privacy-mask').length === 0, String(qa('.wxl-privacy-mask').length))
    await act(async () => {
      Object.defineProperty(window.document, 'visibilityState', { value: 'hidden', configurable: true })
      window.document.dispatchEvent(new window.Event('visibilitychange'))
      await sleep(30)
    })
    t('页签隐藏也上罩（visibilitychange）', qa('.wxl-privacy-mask').length === 1, String(qa('.wxl-privacy-mask').length))
    await click(qa('.wxl-privacy-mask')[0])
    await act(async () => {
      Object.defineProperty(window.document, 'visibilityState', { value: 'visible', configurable: true })
      await sleep(10)
    })

    // 全年龄现书不武装遮罩：先恢复长夜行、切现书，再失焦
    await click(qa('.wxl-privacy-anchor button')[0])
    await act(async () => { await sleep(30) })
    await click(rowOf('长夜行'))
    await click(qa('.wxl-privacy-backdrop')[0])
    await act(async () => { await sleep(30) })
    await setSelect(qa('.wxl-book-select')[0], '长夜行')
    await act(async () => {
      window.dispatchEvent(new window.Event('blur'))
      await sleep(30)
    })
    t('全年龄现书：失焦不上罩', qa('.wxl-privacy-mask').length === 0, String(qa('.wxl-privacy-mask').length))
    t('隐藏清单已清空（两本都恢复）', hiddenIn().length === 0, JSON.stringify(hiddenIn()))

    // 首页匿名化：Shield 开关改显示名，下拉 value 仍真名
    const shieldOf = () => qa('.wxl-shelf-tools button').find((b) => /首页隐私|已匿名/.test(b.textContent || ''))
    await click(shieldOf())
    // 匿名化范围=书架浏览面（V4 首页同口径：书卡/封面/feature 标题/下拉文案）；
    // 阅读/角色/设定工作台的现书名保留（V4 FileTree 区同款），不在此断言。
    t('首页隐私开：书架面匿名（书卡/封面/feature 标题/下拉文案）', qa('.wxl-book-title').every((el) => !/长夜行|夜航西/.test(el.textContent || ''))
      && qa('.wxl-cover-title').every((el) => !/长夜行|夜航西/.test(el.textContent || ''))
      && !/长夜行|夜航西/.test(qa('#wxl-current-book-title')[0]?.textContent || '')
      && qa('.wxl-book-select option').every((o) => !/长夜行|夜航西/.test(o.textContent || '')),
    JSON.stringify(qa('.wxl-book-title, .wxl-cover-title').map((el) => el.textContent)))
    t('匿名后下拉 value 仍真名 + 偏好落 localStorage', optionValues().includes('长夜行') && optionValues().includes('夜航西')
      && window.localStorage.getItem('gaea.v5.wenxue.home.privacy.v1') === '1',
    JSON.stringify({ opts: optionValues(), home: window.localStorage.getItem('gaea.v5.wenxue.home.privacy.v1') }))
    await click(shieldOf())
    t('首页隐私关：显示名恢复', text().includes('长夜行') && window.localStorage.getItem('gaea.v5.wenxue.home.privacy.v1') === '0', '')

    // 空数据（null 列表）：各页签不崩
    Object.assign(state, { empty: true, emptyFinals: true, emptySettings: true, emptyChars: true, emptyCards: true, emptyLogs: true, emptyGallery: true })
    for (const label of ['书架', '阅读', '插图', '角色', '设定', '日志']) {
      await click(tab(label))
      await act(async () => { await sleep(80) })
    }
    t('空库/空清单：六个页签都走了一遍不崩', qa('[role="tab"]').length >= 6 && !text().includes('NaN'), '')

    // ── 阅读进度跨端语义（2026-12-26 审计 W1）───────────────────────────────────
    // 台面要点：位置没变的落账（重复 scroll、关页补交）不许重打时间戳、不许推宿主；
    // 主动点章落 locate（lastPath 跟人走、openedAt 打定位时刻）；合并比 openedAt 不比
    // updatedAt（停在旧章的旧页面晚落一笔，不许把 lastPath 拉回旧章）。
    const wait = async (ms) => { await act(async () => { await sleep(ms) }) }
    const PROGRESS_KEY = 'gaea.v5.wenxue.reading.progress.v1'
    const doc = window.document
    const store = window.localStorage
    const putCalls = () => calls.filter((c) => c.route === API + '/progress' && c.method === 'PUT')
    const localRecord = () => { try { return JSON.parse(store.getItem(PROGRESS_KEY) || '{}').长夜行 } catch { return null } }
    // 预置本地账：两章各 {0,0}@1000；此时 current=第 1 章（前面 Alt+← 折回来的）
    store.setItem(PROGRESS_KEY, JSON.stringify({ 长夜行: { lastPath: '定稿/第1章.md', positions: { '定稿/第1章.md': { top: 0, ratio: 0, updatedAt: 1000 }, '定稿/第2章.md': { top: 0, ratio: 0, updatedAt: 1000 } }, updatedAt: 1000 } }))
    state.serverProgress = null
    const scroll = doc.querySelector('.wxl-reader-scroll')
    Object.defineProperty(scroll, 'scrollHeight', { value: 2000, configurable: true })
    Object.defineProperty(scroll, 'clientHeight', { value: 1000, configurable: true })
    const scrollEvent = async (top) => {
      Object.defineProperty(scroll, 'scrollTop', { value: top, configurable: true })
      await act(async () => { scroll.dispatchEvent(new window.Event('scroll', { bubbles: true })); await sleep(20) })
    }
    const flushServer = async () => {
      // visibilitychange hidden 触发模块级 flush：省 1.2s 防抖
      Object.defineProperty(window.document, 'visibilityState', { value: 'hidden', configurable: true })
      await act(async () => { window.document.dispatchEvent(new window.Event('visibilitychange')); await sleep(20) })
      Object.defineProperty(window.document, 'visibilityState', { value: 'visible', configurable: true })
    }

    const puts0 = (await (async () => { await flushServer(); await wait(1400); return putCalls().length })()) // 先把前面攒的 pending 排干再计数
    await scrollEvent(0)
    await wait(300) // 过 180ms 防抖
    t('重复位置的滚动落账：不重打该章时间戳（W1）', localRecord()?.positions['定稿/第1章.md']?.updatedAt === 1000, JSON.stringify(localRecord()))
    await act(async () => { window.dispatchEvent(new window.Event('pagehide')); await sleep(20) })
    await wait(1400) // 过服务端 1.2s 防抖
    t('关页补交（keep）：位置没变就整笔跳过、不推宿主（W1）', putCalls().length === puts0 && localRecord()?.positions['定稿/第1章.md']?.updatedAt === 1000, JSON.stringify({ puts0, puts: putCalls().length, rec: localRecord() }))

    // 脏位置关页补交：scroll 之后、防抖落地之前 pagehide——keep 见位置真变过，按 read
    // 补一笔（本地同步落住，W2 的保证），服务端那笔带 openedAt
    await scrollEvent(500)
    await act(async () => { window.dispatchEvent(new window.Event('pagehide')); await sleep(20) })
    await wait(1400)
    const dirty = localRecord()?.positions['定稿/第1章.md']
    t('脏位置关页补交：位置落到本地（top/ratio 跟上）', !!dirty && dirty.top === 500 && dirty.ratio === 0.5, JSON.stringify(dirty))
    const dirtyPut = putCalls().at(-1)?.body
    t('脏位置补交是主动定位口径：lastPath 跟人走、openedAt 打上时刻（W1）', !!dirtyPut && dirtyPut.lastPath === '定稿/第1章.md' && typeof dirtyPut.openedAt === 'number' && dirtyPut.openedAt > 1000, JSON.stringify(dirtyPut))

    // 主动点章（locate）：位置没变不重打该章时间戳，但 lastPath/openedAt 要动
    await flushServer()
    const puts1 = putCalls().length
    await click(qa('.wxl-chapter-list .wxl-list-button')[1])
    await wait(80)
    await flushServer()
    const locatePut = putCalls().length === puts1 + 1 ? putCalls().at(-1).body : null
    t('点章（locate）：lastPath 跟到第 2 章、openedAt 是新账', !!locatePut && locatePut.lastPath === '定稿/第2章.md' && typeof locatePut.openedAt === 'number' && locatePut.openedAt > 1000, JSON.stringify(locatePut))
    t('locate 位置没变：该章位置的 updatedAt 不重打', !!locatePut && locatePut.positions['定稿/第2章.md']?.updatedAt === 1000, JSON.stringify(locatePut?.positions))

    // 合并语义（纯函数出口，验的是构建产物里的真函数）
    const hooks = window.__gaeaWenxueProgress
    t('合并语义出口在（mergeBookProgress / sameProgress）', !!hooks && typeof hooks.mergeBookProgress === 'function' && typeof hooks.sameProgress === 'function', String(typeof hooks))
    if (hooks && typeof hooks.mergeBookProgress === 'function') {
      const phone = { lastPath: '定稿/第30章.md', openedAt: 2000, updatedAt: 2000, positions: { '定稿/第30章.md': { top: 5, ratio: 0.1, updatedAt: 2000 } } }
      const stale = { lastPath: '定稿/第1章.md', openedAt: 900, updatedAt: 3000, positions: { '定稿/第1章.md': { top: 0, ratio: 0, updatedAt: 3000 } } }
      const merged = hooks.mergeBookProgress(phone, stale)
      t('旧页晚到的落账不改 lastPath（比 openedAt 定位时间，不比 updatedAt）', merged.lastPath === '定稿/第30章.md' && merged.openedAt === 2000, JSON.stringify(merged))
      t('位置仍逐条比 updatedAt 取新', merged.positions['定稿/第1章.md']?.updatedAt === 3000 && merged.positions['定稿/第30章.md']?.updatedAt === 2000, JSON.stringify(merged.positions))
      const located = hooks.mergeBookProgress(stale, { lastPath: '定稿/第2章.md', openedAt: 4000, updatedAt: 4000, positions: { '定稿/第2章.md': { top: 1, ratio: 0.2, updatedAt: 4000 } } })
      t('主动点章的新账赢回 lastPath', located.lastPath === '定稿/第2章.md' && located.openedAt === 4000, JSON.stringify(located))
      const legacy = { lastPath: '定稿/第1章.md', updatedAt: 9000, positions: { '定稿/第1章.md': { top: 0, ratio: 0, updatedAt: 9000 } } }
      const mergedLegacy = hooks.mergeBookProgress(phone, legacy)
      t('旧形状账（无 openedAt）能合并：回退比 updatedAt', mergedLegacy.lastPath === '定稿/第1章.md' && mergedLegacy.openedAt === 9000 && mergedLegacy.positions['定稿/第30章.md']?.updatedAt === 2000, JSON.stringify(mergedLegacy))
      t('sameProgress 认 openedAt', hooks.sameProgress(phone, { ...phone }) === true && hooks.sameProgress(phone, { ...phone, openedAt: 9999 }) === false, '')
    }

    // ── 删书（2026-12-26 用户令「书架增加书籍删除按钮，可以直接删除文件夹」）──
    // 详情区「删除」→ 确认弹框；带内容的书要逐字输书名，删除钮才亮；删成调
    // /book/delete 带真书名、弹框收场。确认责任与安全门都在面板层。
    // 前面「空数据」段把 state.empty 留成了 true、私密段留了 unrestricted=true（书架会
    // 回 [夜航西, 长夜行]、特写书变夜航西）：删书段要确定的当前书（长夜行），两个都复位。
    Object.assign(state, { empty: false, unrestricted: false })
    await click(tab('书架'))
    await wait(80)
    const delBtn = qa('.wxl-feature-actions button').find((b) => b.textContent === '删除')
    t('删书：详情区有「删除」按钮', !!delBtn, qa('.wxl-feature-actions button').map((b) => b.textContent).join('|'))
    await click(delBtn)
    await wait(60)
    const delDlg = () => qa('[role="dialog"][aria-label="删除书籍"]')[0]
    const delConfirm = () => { const d = delDlg(); return d ? [...d.querySelectorAll('button')].find((b) => b.textContent === '删除书籍') : null }
    const delInput = () => { const d = delDlg(); return d ? d.querySelector('input') : null }
    t('删书：长夜行带内容，弹框要输书名、删除钮先禁用', !!delDlg() && delInput() !== null && delConfirm().disabled === true, '')
    t('删书：弹框展示盘上路径与统计', (delDlg().textContent || '').includes('C:\\AI\\tuwen\\长夜行') && (delDlg().textContent || '').includes('2 章'), delDlg().textContent.slice(0, 160))
    await setValue(delInput(), '写错的名字')
    await wait(30)
    t('删书：输错名删除钮仍禁用', delConfirm().disabled === true, '')
    await setValue(delInput(), '长夜行')
    await wait(30)
    t('删书：输对书名删除钮亮起', delConfirm().disabled === false, '')
    await click(delConfirm())
    await wait(150)
    t('删书：删成调 /book/delete 带真书名、弹框收场', (state.deletes || []).some((d) => d && d.name === '长夜行') && !delDlg(), JSON.stringify(state.deletes))
    // 失败如实报：模拟旁车 500，弹框收场（删除按钮的 error 通知在 jsdom 里是 no-op stub）
    state.deleteFail = true
    await wait(300) // 删成后的 refresh（书架重载）落定，详情区回来再点
    t('删书：刷新后详情区还在（书架 stub 仍回这本书）', !!qa('.wxl-feature-actions button').find((b) => b.textContent === '删除'), 'actions=' + qa('.wxl-feature-actions button').map((b) => b.textContent).join('|'))
    await click(qa('.wxl-feature-actions button').find((b) => b.textContent === '删除'))
    await wait(60)
    await setValue(delInput(), '长夜行')
    await wait(30)
    await click(delConfirm())
    await wait(150)
    t('删书：旁车报错时请求发出、弹框照样收场不卡死', (state.deletes || []).length === 2 && !delDlg(), JSON.stringify({ n: (state.deletes || []).length, dialog: !!delDlg() }))
    state.deleteFail = false
  },
}
