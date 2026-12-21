// home-split.mjs — 桌面与手机的界面树分流：同一份板块目录，桌面宽度只挂桌面首页；
// 手机宽度由 phone.mjs 断言只挂 MobileHome。业务数据与事件入口保持同一套。
export default {
  id: 'gaea-desktop',
  phone: false,
  pick(registered, { React }) {
    const home = registered.find((r) => r.name === 'main')
    return { Comp: () => React.createElement(home.Comp, { sessionId: 's-desktop-home' }), props: {} }
  },
  async steps(ctx) {
    const { t, window } = ctx
    const doc = window.document
    t('桌面宽度渲染桌面首页', !!doc.querySelector('.gah-root'))
    t('桌面首页不包含手机工作场卡片', !doc.querySelector('[data-mobile-home]') && !doc.querySelector('.gmh-card'))
    t('桌面宽度不挂手机底栏', !doc.querySelector('[data-gaea-phone-bar]') && !doc.documentElement.hasAttribute('data-gaea-phone'))
    // 桥认 UA 里的 GaeaShell 才装：台子的 jsdom UA 不带它，这里必须没有接收端
    t('不在壳里（UA 不带 GaeaShell）不装任务提醒桥', !window.__gaeaShell)
  },
}
