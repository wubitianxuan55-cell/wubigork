// 主题变更的整页 cross-fade（View Transition）。
//
// 上游换配色走的就是这条（switcher.ts applyVariant → document.startViewTransition），
// 动画时长/缓动由它的皮肤 CSS 定（component.ts 的 ::view-transition-* 320ms），动效
// 停用与 prefers-reduced-motion 时它自己清零。gaea 的明暗切换借同一条：状态翻转放进
// 过渡回调，浏览器先拍「旧」快照、回调跑完再拍「新」快照，颜色整页流过去而不是瞬切。
//
// 回调里等两帧再收尾：React 提交（body 深色标记、根令牌）与令牌桥重映射都发生在这
// 期间的微任务里，等它们落定再让浏览器拍新快照，过渡的终点才是最终画面。

type TransitionHost = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => unknown
}

function motionReduced(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * 在整页过渡里执行 apply。不支持 View Transition、上游动效已停用、或系统要求减弱
 * 动效时直接同步执行（行为与从前一致）。
 */
export function runWithThemeTransition(apply: () => void): void {
  const doc = (typeof document === 'undefined' ? undefined : document) as TransitionHost | undefined
  const start = doc?.startViewTransition
  if (!doc || !start || doc.body?.getAttribute('data-bloom-motion') === 'off' || motionReduced()) {
    apply()
    return
  }
  const view = doc.defaultView
  start.call(doc, () => new Promise<void>((resolve) => {
    apply()
    const frame = view?.requestAnimationFrame?.bind(view) ?? ((callback: () => void) => setTimeout(callback, 16))
    frame(() => frame(() => resolve()))
  }))
}
