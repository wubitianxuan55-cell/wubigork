// phone.mjs — 手机模式外壳层冒烟（gaea-desktop 的 PhoneBar，场景按手机视口渲染）：
// 底栏挂上游 shell.bottom 槽、页签 = 首页 + 固定项 + 更多；沉浸申请（面板自带全屏面
// 时收外壳）top / all 两档、只认当前活动面板、面板切走挂起切回恢复、撤回清标记；
// 「更多」面板占一条历史记录、图钉固定落 localStorage。
const PINS_KEY = 'gaea.phone.pins.v1'

export default {
  id: 'gaea-desktop',
  phone: true,
  pick(registered, { React }) {
    const bar = registered.find((r) => r.name === 'shell.bottom')
    const home = registered.find((r) => r.name === 'main')
    const Shell = () => {
      const [showHome, setShowHome] = React.useState(true)
      React.useEffect(() => {
        const hide = () => setShowHome(false)
        window.addEventListener('gaea-board-changed', hide)
        return () => window.removeEventListener('gaea-board-changed', hide)
      }, [])
      return React.createElement('div', null,
        showHome && home ? React.createElement(home.Comp, { sessionId: 's-phone' }) : null,
        bar ? React.createElement(bar.Comp, {}) : null)
    }
    return { Comp: Shell, props: {} }
  },
  async steps(ctx) {
    const { t, click, qa, text, state, window, act, sleep } = ctx
    const doc = window.document
    const html = doc.documentElement
    const registered = state.registered || []
    const bar = () => doc.querySelector('[data-gaea-phone-bar]')
    const attr = () => html.getAttribute('data-gaea-immersive')
    const barImmersed = () => /is-immersive/.test((bar() || {}).className || '')
    const fire = async (detail) => {
      await act(async () => {
        window.dispatchEvent(new window.CustomEvent('gaea-immerse', { detail }))
        await sleep(30)
      })
    }
    const panel = async (id) => {
      await act(async () => {
        state.layoutService.selectPanel(id)
        await sleep(40)
      })
    }

    t('手机模式标记落在根元素', html.hasAttribute('data-gaea-phone'))
    t('手机首页走独立组件树，桌面首页不渲染', !!doc.querySelector('[data-mobile-home]') && !doc.querySelector('.gah-root'))
    t('手机首页保留七个工作场入口与用途说明', qa('.gmh-card').length === 7 && qa('.gmh-card small').length === 7)
    t('底栏挂在上游 shell.bottom 槽（此前无插件登记）', registered.some((r) => r.name === 'shell.bottom' && r.id === 'gaea-phone-bar'), registered.map((r) => r.name + ':' + (r.id || r.key || '')).join(' | '))
    t('底栏渲染', !!bar())
    const tabs = qa('[data-gaea-phone-tab]').map((el) => el.getAttribute('data-gaea-phone-tab'))
    t('页签 = 首页 + 三个默认固定项 + 更多', JSON.stringify(tabs) === JSON.stringify(['Gaea 首页', '聊天', '编程', '文学', '更多']), tabs.join(','))

    await act(async () => {
      window.dispatchEvent(new window.Event('gaea-board-changed'))
      await sleep(30)
    })
    t('首页卸载后，仍在运行的手机外壳保留根标记', html.hasAttribute('data-gaea-phone') && !!bar())

    await panel('gaea-wenxue')
    await fire({ on: true, panel: 'gaea-home', chrome: 'all' })
    t('非当前活动面板的申请不认', attr() === null && !barImmersed())
    await fire({ on: true, panel: 'gaea-wenxue', chrome: 'top' })
    t('top 档：根元素标记 top，底栏不动', attr() === 'top' && !!bar() && !barImmersed())
    await fire({ on: true, panel: 'gaea-wenxue', chrome: 'all' })
    t('all 档：标记 all、底栏让位', attr() === 'all' && barImmersed())
    await panel('gaea-home')
    t('面板被切走：沉浸挂起（标记清、底栏回来）', attr() === null && !barImmersed())
    await panel('gaea-wenxue')
    t('面板切回：沉浸恢复', attr() === 'all' && barImmersed())
    await fire({ on: false, panel: 'gaea-other' })
    t('别的面板的撤回不影响', attr() === 'all' && barImmersed())
    await fire({ on: false, panel: 'gaea-wenxue' })
    t('面板自己撤回：标记清、底栏回来', attr() === null && !barImmersed())

    const more = qa('[data-gaea-phone-tab]').find((el) => el.getAttribute('data-gaea-phone-tab') === '更多')
    await click(more)
    t('「更多」面板打开', !!doc.querySelector('[data-gaea-phone-sheet]'))
    // 2026-12-27 起「更多」多一张「工作区归属」卡：非系统面板 11 张，总入口 16
    t('「更多」改为两列说明卡并显示入口总数', qa('.gph-board small').length === 11 && /16 个入口/.test(text()))
    t('「更多」占一条历史记录', !!(window.history.state && window.history.state.gaeaPhoneSheet), JSON.stringify(window.history.state))
    const before = JSON.parse(window.localStorage.getItem(PINS_KEY) || 'null')
    const pin = doc.querySelector('.gph-pin')
    await click(pin)
    const after = JSON.parse(window.localStorage.getItem(PINS_KEY) || 'null')
    t('图钉切换落 localStorage', JSON.stringify(before) !== JSON.stringify(after), `${JSON.stringify(before)} -> ${JSON.stringify(after)}`)
    await act(async () => { window.history.back() })
    await act(async () => { await sleep(80) })
    t('系统返回（历史后退）收「更多」面板', !doc.querySelector('[data-gaea-phone-sheet]'))

    // 「更多」→「设置」直达（2027-01-01 起左列是官方 ui-sidebar，照官方 DOM 的真实形态摆）：
    // 替用户 开抽屉（主区的 button[data-sidebar-toggle]「打开侧边栏」）→ 点侧栏列里最后一枚
    // aria-haspopup="menu" 钮（账号菜单；行菜单与「更多」也是 menu 钮，不能点到它们）→
    // 点页级菜单里的「设置」项（指针打开时上游不打自动聚焦标记，按文案认）→ 同步收抽屉。
    // 设置面板是页级全屏模态（不在侧栏列里），挂上来后给侧栏列打 inert。
    const frame = doc.createElement('div')
    frame.className = 'x_frame'
    frame.setAttribute('data-sidebar-drawer', '')
    frame.setAttribute('data-sidebar-collapsed', '')
    const picks = []
    const button = (attrs, onClick, text) => {
      const el = doc.createElement('button')
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      if (text) el.textContent = text
      el.addEventListener('click', () => onClick(el))
      return el
    }
    const opener = button({ 'data-sidebar-toggle': '', 'aria-label': '打开侧边栏' }, () => {
      picks.push('open')
      frame.removeAttribute('data-sidebar-collapsed')
      frame.appendChild(column)
    })
    const column = doc.createElement('div')
    column.className = 'x_sidebarCol'
    // 列里的行菜单与「更多」：同为 menu 钮，都不许被点到
    const rowMenu = button({ 'aria-haspopup': 'menu', 'data-context-menu-trigger': '', 'aria-label': '工作区“x”的操作' }, () => picks.push('row-menu'))
    const more2 = button({ 'aria-haspopup': 'menu', 'aria-label': '更多', 'aria-expanded': 'false' }, () => picks.push('more-menu'), '更多')
    const account = button({ 'aria-haspopup': 'menu', 'aria-label': '账号菜单', 'aria-expanded': 'false' }, (el) => {
      picks.push('account')
      el.setAttribute('aria-expanded', 'true')
      doc.body.appendChild(menu)
    }, '无衣师尹')
    const closer = button({ 'data-sidebar-toggle': '', 'aria-label': '收起侧边栏' }, () => {
      picks.push('close')
      frame.setAttribute('data-sidebar-collapsed', '')
      column.remove()
    })
    column.appendChild(rowMenu)
    column.appendChild(more2)
    column.appendChild(account)
    column.appendChild(closer)
    const menu = doc.createElement('div')
    menu.setAttribute('role', 'menu')
    for (const [text, tag] of [['意见反馈', 'feedback'], ['设置Ctrl+Alt+S', 'settings'], ['退出登录', 'sign-out']]) {
      menu.appendChild(button({ role: 'menuitem' }, () => {
        picks.push(tag)
        if (tag === 'settings') {
          menu.remove()
          doc.body.appendChild(settingsPanel)
          frame.setAttribute('inert', '') // 模态的焦点陷阱：此后侧栏列里的钮点不动
        }
      }, text))
    }
    const settingsPanel = doc.createElement('div')
    settingsPanel.setAttribute('data-settings-panel', '')
    settingsPanel.setAttribute('role', 'dialog')
    frame.appendChild(opener)
    doc.body.appendChild(frame)
    await click(more)
    const settingsTool = qa('[data-gaea-phone-tool="settings"]')[0]
    t('「更多」里有「设置」入口', !!settingsTool && /设置/.test(settingsTool.textContent))
    if (settingsTool) await click(settingsTool)
    await act(async () => { await sleep(1500) })
    t('「设置」直达：开抽屉 → 只点账号菜单那一枚（行菜单 / 「更多」不碰，且只点一次）→ 点菜单里的「设置」项', JSON.stringify(picks.filter((p) => p !== 'close')) === JSON.stringify(['open', 'account', 'settings']), JSON.stringify(picks))
    t('点完同步收抽屉（设置面板是页级模态，抽屉收了它照样在）', picks[picks.length - 1] === 'close' && frame.hasAttribute('data-sidebar-collapsed') && !!doc.querySelector('[data-settings-panel]'), JSON.stringify(picks))
    t('点完收「更多」面板', !doc.querySelector('[data-gaea-phone-sheet]'))
    // 底栏：再点一下当前工作区板块 = 开抽屉（openDrawer 走同一枚官方开关钮）
    picks.length = 0
    frame.removeAttribute('inert')
    settingsPanel.remove()
    const litTab = qa('[data-gaea-phone-tab]').find((el) => el.getAttribute('data-gaea-phone-tab') === '文学')
    await act(async () => {
      // 当前板块改成「文学」：只走 storage 同步（gaea-board-changed 会顺带起一轮「收抽屉」轮询，和紧随其后的开抽屉抢拍）
      window.__GAEA_BOARD__ = '文学'
      window.localStorage.setItem('gaea.board-current.v2', '文学')
      window.dispatchEvent(new window.Event('storage'))
      await sleep(40)
    })
    await click(litTab)
    await act(async () => { await sleep(300) })
    t('底栏再点当前板块 = 开抽屉（点官方「打开侧边栏」钮）；板块没变就不收', picks.includes('open') && !picks.includes('close') && !frame.hasAttribute('data-sidebar-collapsed'), JSON.stringify(picks))
    frame.remove(); column.remove(); menu.remove(); settingsPanel.remove()
  },
}
