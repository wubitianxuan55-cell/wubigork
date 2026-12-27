// shell-bridge-desktop.mjs — 同一座任务提醒桥，换成 Windows 桌面壳的 UA（GaeaDesktop 标记，
// 宽窗桌面 Chrome 形态）。报文序列与点通知回来的打开动作同手机壳；多断一条：桌面壳的 UA
// 不带 GaeaShell，随包字体那条线不会被带上（它只认 GaeaShell）。
import base from './shell-bridge.mjs'

const steps = base.steps
export default {
  ...base,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Gaea/0.1.0 Chrome/152.0.0.0 Electron/44.11.5 Safari/537.36 GaeaDesktop/1',
  async steps(ctx) {
    await steps(ctx)
    ctx.t('桌面壳标记不带 GaeaShell（不触发随包字体）', ctx.window.navigator.userAgent.indexOf('GaeaShell') < 0)
    ctx.t('宽窗下没有手机界面标记', ctx.window.document.documentElement.getAttribute('data-gaea-phone') === null)
  },
}
