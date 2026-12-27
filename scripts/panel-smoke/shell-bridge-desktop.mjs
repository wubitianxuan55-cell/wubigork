// shell-bridge-desktop.mjs — 同一座任务提醒桥，换成 Windows 桌面壳的 UA（GaeaDesktop 标记，
// 宽窗桌面 Chrome 形态）。报文序列与点通知回来的打开动作同手机壳；多断三条：桌面壳的 UA
// 不带 GaeaShell，随包字体那条线不会被带上（它只认 GaeaShell）；桌面壳独有的「进入板块」
// （{ t: 'board', id }，任务栏跳转列表 / 托盘 / gaea:// 都发它）走首页那条 gaea-open-board 事件。
import base from './shell-bridge.mjs'

const steps = base.steps
export default {
  ...base,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Gaea/0.2.0 Chrome/152.0.0.0 Electron/44.11.5 Safari/537.36 GaeaDesktop/1',
  async steps(ctx) {
    await steps(ctx)
    ctx.t('桌面壳标记不带 GaeaShell（不触发随包字体）', ctx.window.navigator.userAgent.indexOf('GaeaShell') < 0)
    ctx.t('宽窗下没有手机界面标记', ctx.window.document.documentElement.getAttribute('data-gaea-phone') === null)

    const seen = []
    const listener = (event) => seen.push(event.detail)
    ctx.window.addEventListener('gaea-open-board', listener)
    const bridge = ctx.window.__gaeaShell
    bridge.emit({ t: 'board', id: 'cost' })
    bridge.emit({ t: 'board', id: 'write' })
    bridge.emit({ t: 'board', id: 'nope' })
    bridge.emit({ t: 'board' })
    bridge.emit({ t: 'board', id: '__proto__' })
    ctx.t('进板块走首页那条 gaea-open-board 事件（id 只认首页目录里的）', JSON.stringify(seen) === JSON.stringify([{ label: '造价' }, { label: '文学' }]), JSON.stringify(seen))
    ctx.window.removeEventListener('gaea-open-board', listener)
  },
}
