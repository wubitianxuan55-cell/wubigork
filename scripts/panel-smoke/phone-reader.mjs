// phone-reader.mjs — 文学阅读室的手机形态冒烟（场景按手机视口渲染）：阅读页签下目录栏 /
// 信息栏不渲染，换成浮动顶栏 + 底部操作条；历史记录三级（阅读页签 → 全屏 → 浮层）由
// 返回键逐级退、栈深记账；目录 / 设置是底部浮层（含本章小节分段、只画得出同一副字形
// 时字体行不出）；底部操作条调字号；点按分区（正中翻工具条、章末点右侧进下一章）；
// 离开阅读页签撤回沉浸申请。文学面回包是 {ok, 字段…} 平铺。
const API = '/gaea/wapi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const BOOK = { name: '长夜行', path: 'C:\\AI\\tuwen\\长夜行', hasInfo: true, chapters: 2, words: 3200, finals: 2, characters: 0, modTime: 1767300000000, adultLevel: '' }
const chapter = (n, title, words) => ({ path: `定稿/第${n}章.md`, name: `第${n}章.md`, number: n, title, words, modTime: 1767300000000 })
const MARKDOWN_STUB = (React) => (props) => React.createElement('pre', { 'data-stub': 'MarkdownText' }, props.text)
const PREFS = 'gaea.v5.wenxue.reading.prefs.v4'
const FOCUS = 'gaea.v5.wenxue.reading.phoneFocus.v1'

export default {
  id: 'gaea-wenxue',
  phone: true,
  stubs: (React) => ({ MarkdownText: MARKDOWN_STUB(React) }),
  respond(route, body, state, q) {
    if (!route.startsWith(API)) return
    const path = route.slice(API.length)
    if (path === '/shelf') return ok({ root: 'C:\\AI\\tuwen', books: [BOOK] })
    if (path === '/finals') return ok({ chapters: [chapter(1, '雪落', 1600), chapter(2, '入城', 1600)] })
    if (path === '/final') {
      return ok({ content: q.path.endsWith('第1章.md') ? '# 第1章\n\n## 雪落\n\n夜色压城，雪落无声。\n\n## 入城\n\n长街无人。' : `# ${q.path}\n\n夜色压城，雪落无声。` })
    }
    if (path === '/chapter-images') return ok({ chapter: q.chapter, images: [], declare: 0, auto: 0 })
    // 六个工作面常驻挂载（hidden）：插图页签的图库回包要给，否则它在后台就炸
    if (path === '/gallery') return ok({ book: q.book, images: [], chapters: [] })
    return
  },
  async steps(ctx) {
    const { t, click, qa, window, act, sleep } = ctx
    const doc = window.document
    const history = window.history
    const store = window.localStorage
    const immerse = []
    window.addEventListener('gaea-immerse', (event) => immerse.push(event.detail))
    const last = () => immerse[immerse.length - 1]
    const wait = async (ms = 80) => { await act(async () => { await sleep(ms) }) }
    const pop = async () => { await act(async () => { history.back() }); await wait(100) }
    const tab = () => (doc.querySelector('.wxl-root') || {}).getAttribute?.('data-wxl-tab')
    const chapterTitle = () => ((doc.querySelector('.wxl-reader-head-copy strong') || {}).textContent || '')
    const headHidden = () => /is-hidden/.test((doc.querySelector('.wxl-reader-head') || {}).className || '')
    const tool = (label) => qa('.wxl-reader-head button').find((b) => b.getAttribute('aria-label') === label)
    const prefs = () => JSON.parse(store.getItem(PREFS) || '{}')

    // 主题色元数据：真机上游前端维护；这里先放一个，阅读器改不动它时也不许出事（jsdom 无画布）
    const themeMeta = doc.createElement('meta')
    themeMeta.name = 'theme-color'
    themeMeta.content = '#123456'
    doc.head.appendChild(themeMeta)

    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(200)
    const workspace = doc.querySelector('.wxl-read-workspace')
    t('阅读工作区带手机标记', !!workspace && /is-phone/.test(workspace.className))
    t('手机阅读器：浮动顶栏 + 底部操作条，目录栏 / 信息栏不渲染', !!doc.querySelector('.wxl-reader-head.is-phone') && !!doc.querySelector('.wxl-read-dock') && !doc.querySelector('.wxl-chapter-rail') && !doc.querySelector('.wxl-read-aside'))
    t('根元素记着当前页签', tab() === 'read')
    t('阅读页签占一条历史记录（带栈深）', !!history.state && history.state.wxlRead === 1 && history.state.wxlDepth === 1, JSON.stringify(history.state))
    t('向手机层申请沉浸（top：收顶栏让位区）', !!last() && last().on === true && last().panel === 'gaea-wenxue' && last().chrome === 'top', JSON.stringify(last()))
    t('正文出得了', /雪落/.test(doc.querySelector('.wxl-paper')?.textContent || ''))
    t('章末翻章钮两枚', qa('.wxl-read-nav').length === 2)

    await click(tool('全屏阅读'))
    t('全屏：再占一条历史记录', !!history.state && history.state.wxlFull === 1 && history.state.wxlDepth === 2, JSON.stringify(history.state))
    t('全屏：沉浸申请升到 all（收底部板块栏）', last().chrome === 'all')
    t('全屏偏好落 localStorage', store.getItem(FOCUS) === '1')
    t('全屏钮变「退出」', !!tool('退出全屏阅读'))
    await pop()
    t('系统返回只退全屏：仍在阅读页签', tab() === 'read' && !!history.state && history.state.wxlRead === 1 && !history.state.wxlFull, JSON.stringify(history.state))
    t('退全屏后申请回 top、偏好不动', last().chrome === 'top' && store.getItem(FOCUS) === '1')

    await click(tool('目录'))
    const sheet = doc.querySelector('.wxl-sheet')
    t('目录是底部浮层、占一条历史记录', !!sheet && sheet.getAttribute('aria-label') === '目录' && history.state.wxlSheet === 'toc' && history.state.wxlDepth === 2, JSON.stringify(history.state))
    t('目录列出全部章节并高亮当前章', qa('.wxl-sheet .wxl-list-button').length === 2 && qa('.wxl-sheet .wxl-list-button.is-active').length === 1)
    t('本章有小标题：出「章节 / 本章小节」分段', !!doc.querySelector('.wxl-sheet-seg'))
    await click(qa('.wxl-sheet-seg button').find((b) => b.textContent.includes('本章小节')))
    t('本章小节列出两个', qa('.wxl-sheet .wxl-read-outline button').length === 2)
    await click(qa('.wxl-sheet-seg button').find((b) => b.textContent.includes('章节')))
    t('切回章节分段', qa('.wxl-sheet .wxl-list-button').length === 2)
    await click(qa('.wxl-sheet .wxl-list-button')[1])
    await wait(150)
    t('选章后浮层收起、历史退回', !doc.querySelector('.wxl-sheet') && !!history.state && !history.state.wxlSheet && history.state.wxlDepth === 1, JSON.stringify(history.state))
    t('章已切到第 2 章', chapterTitle() === '入城', chapterTitle())

    await click(tool('阅读设置'))
    t('设置是底部浮层', (doc.querySelector('.wxl-sheet') || {}).getAttribute?.('aria-label') === '阅读设置' && history.state.wxlSheet === 'settings')
    t('字体行：只画得出同一副字形时不出', !qa('.wxl-sheet .wxl-chip').some((c) => !/is-surface-/.test(c.className)))
    t('背景四档', qa('.wxl-sheet .wxl-chip.is-surface-auto, .wxl-sheet .wxl-chip.is-surface-paper, .wxl-sheet .wxl-chip.is-surface-mist, .wxl-sheet .wxl-chip.is-surface-night').length === 4)
    await click(qa('.wxl-sheet .wxl-chip').find((c) => c.textContent.includes('夜墨')))
    t('背景落偏好、阅读面标记跟随', prefs().background === 'night' && doc.querySelector('.wxl-read-workspace').getAttribute('data-reading-surface') === 'night')
    t('主题色元数据不被改坏', themeMeta.content === '#123456')
    await click(qa('.wxl-sheet-tool').find((b) => b.getAttribute('aria-label') === '收起阅读设置'))
    await wait(150)
    t('收起设置：浮层关、历史退回', !doc.querySelector('.wxl-sheet') && !!history.state && !history.state.wxlSheet)

    const sizeBefore = prefs().fontSize
    await click(qa('.wxl-dock-step').find((b) => b.getAttribute('aria-label') === '增大字号'))
    t('底部操作条 A+：字号 +1', prefs().fontSize === sizeBefore + 1, `${sizeBefore} -> ${prefs().fontSize}`)
    await click(qa('.wxl-dock-btn').find((b) => b.textContent.includes('上一章')))
    await wait(150)
    t('底部操作条「上一章」', chapterTitle() === '雪落', chapterTitle())

    // 点按分区：台子里量不到盒子，直接给一个 376 宽的
    const scroll = doc.querySelector('.wxl-reader-scroll')
    scroll.getBoundingClientRect = () => ({ left: 0, top: 0, width: 376, height: 700 })
    const tapAt = async (x) => { await act(async () => { scroll.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: 300 })); await sleep(30) }) }
    await tapAt(188)
    t('点正中：工具条收起', headHidden() && /is-hidden/.test(doc.querySelector('.wxl-read-dock').className))
    await tapAt(188)
    t('再点正中：工具条呼出', !headHidden() && !/is-hidden/.test(doc.querySelector('.wxl-read-dock').className))
    await tapAt(20)
    t('点左侧：章首不动', chapterTitle() === '雪落')
    await tapAt(360)
    await wait(150)
    t('点右侧：在章末就进下一章', chapterTitle() === '入城', chapterTitle())

    await pop()
    await wait(150)
    t('系统返回：阅读页签退回书架', tab() === 'shelf')
    t('离开阅读：向手机层撤回沉浸', !!last() && last().on === false, JSON.stringify(last()))
    t('阅读页签的历史记录已退掉', !history.state || !history.state.wxlRead, JSON.stringify(history.state))

    // 再进一次阅读（上次全屏的偏好还在）：两条记录一起补上，点目录里的「书架」一次退干净
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(200)
    t('按偏好恢复全屏', !!history.state && history.state.wxlRead === 1 && history.state.wxlFull === 1 && history.state.wxlDepth === 2, JSON.stringify(history.state))
    await click(tool('目录'))
    await click(qa('.wxl-sheet-tool').find((b) => b.textContent.includes('书架')))
    await wait(200)
    const finalState = history.state || {}
    t('「书架」：浮层与全屏记录一起退、回到书架', tab() === 'shelf' && !finalState.wxlRead && !finalState.wxlFull && !finalState.wxlSheet, JSON.stringify(history.state))

    // ── 壳随包字体 ─────────────────────────────────────────────────────────────
    // jsdom 没有画布，字体分组的像素比对走不了（回到「全部可选」）；这里验的是接线：UA 不带
    // GaeaShell 时一款都不请求；带上之后请求的是壳的拦截地址，随包宋体就绪即「书宋」在
    // 纸面上换成它，楷体等到设置浮层打开才加载
    const requested = []
    const added = []
    window.FontFace = class {
      constructor(family, source) {
        this.family = family
        requested.push(`${family} ${source}`)
      }
      load() {
        return Promise.resolve(this)
      }
    }
    doc.fonts = { add: (face) => { added.push(face.family) } }
    const setUa = (value) => Object.defineProperty(window.navigator, 'userAgent', { value, configurable: true })
    const paperStyle = () => (doc.querySelector('.wxl-paper') || {}).getAttribute?.('style') || ''
    setUa('Mozilla/5.0 (Phone; OpenHarmony 7.0) Mobile')
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(200)
    t('不在壳里：不请求随包字体', requested.length === 0, JSON.stringify(requested))
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf'))
    await wait(100)
    setUa('Mozilla/5.0 (Phone; OpenHarmony 7.0) GaeaShell/1.3 Mobile')
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(250)
    t('在壳里：只请求随包宋体，地址是壳的拦截入口', requested.length === 1 && /^Gaea Song url\(".*\/__gaea_fonts\/song\.woff2"\)$/.test(requested[0]), JSON.stringify(requested))
    t('随包宋体就绪：「书宋」在纸面上换成它', /--wxl-serif:\s*"Gaea Song"/.test(paperStyle()), paperStyle())
    await click(tool('阅读设置'))
    await wait(250)
    t('设置浮层打开：楷体也加载进来', requested.length === 2 && /^Gaea Kai url\(".*\/__gaea_fonts\/kai\.woff2"\)$/.test(requested[1]) && added.includes('Gaea Kai'), JSON.stringify({ requested, added }))

    // ── 历史栈的刷新残留（2026-12-26 审计 W4）────────────────────────────────────
    // history.state 跨 reload 保留：上一轮会话把目录浮层条目压在栈上时刷新，重挂后它
    // 还在——重挂首次 push 前要就地把它改写成自己的 READ 条目，第一次系统返回直接回
    // 书架，不凭空弹回旧浮层
    store.removeItem(FOCUS) // 全屏偏好收起，栈上只留 READ 一条，断言不受它搅
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf'))
    await wait(120)
    history.pushState({ wxlRead: 1, wxlSheet: 'toc', wxlDepth: 3 }, '') // 模拟残留：刷前会话的浮层条目
    const lenBeforeResidue = history.length
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(250)
    t('刷新残留就地改写成 READ 条目：浮层键清掉、栈深重新从 1 记', !!history.state && history.state.wxlRead === 1 && history.state.wxlDepth === 1 && !history.state.wxlSheet, JSON.stringify(history.state))
    t('残留条目就地改写、没有叠新条目（栈长度不变）', history.length === lenBeforeResidue, `${lenBeforeResidue} -> ${history.length}`)
    await pop()
    t('不凭空弹回旧浮层（旧条目里的 toc 不复活）', !doc.querySelector('.wxl-sheet'))
    t('残留改写后：第一次系统返回直接回书架', tab() === 'shelf' && (!history.state || !history.state.wxlRead), JSON.stringify(history.state))

    // pushState 失败不记账（W4）：READ 推成功、全屏那条被拒——栈深只记一条，离开只退
    // 一格，不会多退一格把用户自己的历史带走
    if (tab() !== 'shelf') { await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf')); await wait(200) }
    history.pushState({ wxlProbe: 1 }, '') // 探针条目：退过头就会错过它
    let pushCalls = 0
    const realPush = history.pushState.bind(history)
    history.pushState = (...args) => { pushCalls += 1; if (pushCalls === 2) throw new Error('quota'); return realPush(...args) }
    store.setItem(FOCUS, '1') // 全屏偏好让第二条 push 发生
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(250)
    t('全屏条目被拒：只有 READ 占条目、栈深记 1', !!history.state && history.state.wxlRead === 1 && !history.state.wxlFull && history.state.wxlDepth === 1, JSON.stringify(history.state))
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf'))
    await wait(200)
    history.pushState = realPush
    t('离开只退到压栈前的探针条目（不多退一格）', tab() === 'shelf' && !!history.state && history.state.wxlProbe === 1, `tab=${tab()} state=${JSON.stringify(history.state)}`)

    // 浮层的栈深同样绑定 pushState 成功
    store.removeItem(FOCUS)
    if (tab() !== 'shelf') { await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf')); await wait(200) }
    history.pushState({ wxlProbe2: 1 }, '')
    pushCalls = 0
    history.pushState = (...args) => { pushCalls += 1; if (pushCalls === 2) throw new Error('quota'); return realPush(...args) }
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'read'))
    await wait(250)
    await click(tool('目录'))
    await wait(120)
    t('浮层条目被拒：浮层照开、栈上只有 READ 一条', !!doc.querySelector('.wxl-sheet') && !!history.state && history.state.wxlRead === 1 && !history.state.wxlSheet, JSON.stringify(history.state))
    await click(qa('.wxl-sheet-tool').find((b) => b.getAttribute('aria-label') === '收起目录'))
    await wait(150)
    history.pushState = realPush
    t('收浮层：没有历史条目可退就直接收', !doc.querySelector('.wxl-sheet') && !!history.state && history.state.wxlRead === 1, JSON.stringify(history.state))
    await click(qa('[data-wxl-tab]').find((b) => b.getAttribute('data-wxl-tab') === 'shelf'))
    await wait(200)
    t('离开仍只退一格（浮层那次没多记账）', tab() === 'shelf' && !!history.state && history.state.wxlProbe2 === 1, `tab=${tab()} state=${JSON.stringify(history.state)}`)
    await pop() // 收尾：把探针条目也退掉，别给后面留栈
  },
}
