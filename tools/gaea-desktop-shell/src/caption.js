// Windows 标题栏覆盖条（官方桌面同款）的常量与颜色收口（纯逻辑，不依赖 electron）。
//
// 官方桌面不要原生标题栏（titleBarStyle: 'hidden'），系统的最小化 / 最大化 / 关闭三枚按钮以「覆盖条」
// 压在窗口右上角（apps/desktop/src/main.ts，高度取 windows-layout.ts 的 WINDOWS_TITLEBAR_HEIGHT = 40）；
// 网页侧靠 html[data-windows-titlebar] + --dsh-windows-titlebar-height 给它让位（ui-layout 的 AppFrame.module.css）。
// 覆盖条的底色要跟网页那条标题栏条同色，所以由 preload 把页面主题色报上来，这里只做收口。

export const CAPTION_HEIGHT = 40

export const CAPTION_CHANNELS = Object.freeze({
  color: 'gaea:caption:color',
  fullscreen: 'gaea:caption:fullscreen',
  browser: 'gaea:browser',
})

// 页面还没报颜色时（启动瞬间、本地连接页）按系统主题兜底；取值与官方 chromeFallbackFill 一致
export function captionFallback(dark) {
  return dark ? { color: '#1b1b1c', symbol: '#f9fafb' } : { color: '#f9fafb', symbol: '#0f1115' }
}

// 页面报上来的是 CSS 颜色（#rrggbb 或 rgb / rgba）；覆盖条只认不透明的十六进制。
// 透明与认不出的一律 null（调用方继续用兜底色），通道值超出 0–255 的夹回去。
export function captionColor(value) {
  const text = String(value ?? '').trim()
  const hex = /^#([0-9a-f]{6})$/i.exec(text)
  if (hex) return `#${hex[1].toLowerCase()}`
  const rgba = /^rgba?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(text)
  if (!rgba) return null
  const alpha = rgba[4] === undefined ? 1 : Number(rgba[4])
  if (!(alpha > 0.05)) return null
  const channel = (raw) => Math.min(255, Math.max(0, Math.round(Number(raw)))).toString(16).padStart(2, '0')
  return `#${channel(rgba[1])}${channel(rgba[2])}${channel(rgba[3])}`
}
