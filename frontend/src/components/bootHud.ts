// bootHud — HUD 关键帧曲线的 JS 单源移植（boot-splash.css @keyframes 的镜像已删）。
// 背景：锁屏/遮挡节流下 Chromium 不推进（甚至不创建）CSS Animation，HUD 曾整体
// 隐形、负 delay 与 WAAPI currentTime 两种刮扫都救不回。改为按成片时间直接算帧
// 写内联样式（BootSplash 的 rAF+timeupdate 驱动）——HUD 与成片构造上同钟，
// 任何节流环境都同步；JS 未跑时元素回落基础可见态（fail-visible）。
//
// 曲线口径与已删的 @keyframes 逐条一致（bs-chrome/emblem/word/progress-wrap/
// progress-fill/progress-head）；改动曲线时同步本文件与文档。

type Stop = [percent: number, value: number]

/** 分段线性采样：stops 按 percent 升序，p 超界取端点（替代 CSS 的分段插值）。 */
function sample(stops: Stop[], p: number): number {
  const first = stops[0]
  const last = stops[stops.length - 1]
  if (p <= first[0]) return first[1]
  if (p >= last[0]) return last[1]
  for (let i = 1; i < stops.length; i++) {
    const [p1, v1] = stops[i]
    const [p0, v0] = stops[i - 1]
    if (p <= p1) return v0 + ((v1 - v0) * (p - p0)) / (p1 - p0)
  }
  return last[1]
}

// bs-chrome（lock/brand-glow/status/progress-wrap 共用的进出场曲线）。
const CHROME_OP: Stop[] = [[0, 0], [3, 0], [9, 1], [91, 1], [97, 0], [100, 0]]
const EMBLEM_OP: Stop[] = [[0, 0], [5, 0], [14, 1], [88, 1], [96, 0], [100, 0]]
const EMBLEM_TY: Stop[] = [[0, 8], [5, 8], [14, 0], [88, -2], [96, -4], [100, -4]]
const EMBLEM_SC: Stop[] = [[0, 0.94], [5, 0.94], [14, 1], [88, 1], [96, 0.985], [100, 0.985]]
const WORD_OP: Stop[] = [[0, 0], [9, 0], [19, 1], [90, 1], [96, 0], [100, 0]]
const PWRAP_OP: Stop[] = [[0, 0], [9, 0], [14, 1], [95, 1], [99, 0], [100, 0]]
const FILL_X: Stop[] = [[0, 0], [12, 0], [25.5, 0.68], [39, 0.7], [62, 0.72], [79, 0.88], [95, 1], [100, 1]]
const HEAD_X: Stop[] = [[0, 0], [12, 0], [25.5, 68], [39, 70], [62, 72], [79, 88], [95, 100], [100, 100]]

const round3 = (v: number): string => String(Math.round(v * 1000) / 1000)

/** 按成片进度（0..1，越界截断）把 HUD 各元素写进当帧内联样式。
 *  曲线表是 0..100 的百分刻度（对齐原 @keyframes 口径），先换算再采样。 */
export function applyHudFrame(splash: HTMLElement, progress: number): void {
  const p = Math.min(100, Math.max(0, progress * 100))
  const set = (selector: string, opacity: string | number, transform?: string): void => {
    const el = splash.querySelector<HTMLElement>(selector)
    if (!el) return
    el.style.opacity = String(opacity)
    if (transform !== undefined) el.style.transform = transform
  }

  const chromeOp = round3(sample(CHROME_OP, p))
  set('.bs-brand-glow', Number(chromeOp))
  set('.bs-lock', Number(chromeOp))
  set('.bs-status', Number(chromeOp))
  set('.bs-word', round3(sample(WORD_OP, p)), 'translateX(-50%)')
  set(
    '.bs-emblem',
    round3(sample(EMBLEM_OP, p)),
    `translate(-50%, ${round3(sample(EMBLEM_TY, p))}px) scale(${round3(sample(EMBLEM_SC, p))})`,
  )
  set('.bs-progress', round3(sample(PWRAP_OP, p)), 'translateX(-50%)')
  const fill = round3(sample(FILL_X, p))
  set('.bs-progress-fill', 1, `scaleX(${fill})`)
  set('.bs-progress-head', 1, `translate(${round3(sample(HEAD_X, p))}%,-50%)`)
}
