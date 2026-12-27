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

    // 「更多」→「设置」直达：替用户点 抽屉开关 → 账号菜单 → 菜单里自动聚焦的那项（设置）。
    // 这里把上游的三步 DOM 摆出来（壳架 / 导轨里的账号钮 / 弹出的菜单），只认结构属性。
    const frame = doc.createElement('div')
    frame.className = 'x_frame'
    frame.setAttribute('data-sidebar-drawer', '')
    frame.setAttribute('data-sidebar-collapsed', '')
    const opener = doc.createElement('button')
    opener.setAttribute('data-sidebar-opener', '')
    const rail = doc.createElement('div')
    rail.setAttribute('data-gaea-rail', '')
    const trigger = doc.createElement('button')
    trigger.setAttribute('aria-haspopup', 'menu')
    const menu = doc.createElement('div')
    menu.setAttribute('role', 'menu')
    const picks = []
    const item = (focus) => {
      const el = doc.createElement('button')
      el.setAttribute('role', 'menuitem')
      if (focus) el.setAttribute('data-dsh-automatic-focus', '')
      el.addEventListener('click', () => { picks.push(focus ? 'settings' : 'sign-out') })
      return el
    }
    menu.appendChild(item(true))
    menu.appendChild(item(false))
    opener.addEventListener('click', () => { frame.removeAttribute('data-sidebar-collapsed'); doc.body.appendChild(rail) })
    trigger.addEventListener('click', () => { trigger.setAttribute('aria-expanded', 'true'); doc.body.appendChild(menu) })
    rail.appendChild(trigger)
    frame.appendChild(opener)
    doc.body.appendChild(frame)
    await click(more)
    const settingsTool = qa('[data-gaea-phone-tool="settings"]')[0]
    t('「更多」里有「设置」入口', !!settingsTool && /设置/.test(settingsTool.textContent))
    if (settingsTool) await click(settingsTool)
    await act(async () => { await sleep(120) })
    t('「设置」直达：开抽屉 → 点账号菜单 → 只点自动聚焦的那项', JSON.stringify(picks) === '["settings"]', JSON.stringify(picks))
    t('点完收「更多」面板', !doc.querySelector('[data-gaea-phone-sheet]'))
    frame.remove(); rail.remove(); menu.remove()
  },
}
