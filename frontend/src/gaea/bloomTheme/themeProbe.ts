// 外观主题的真壳只读快照——前端半边（2026-12-09）。
//
// 生产壳不开 CDP 调试口（Wails v2.13 的新 WebView2 加载器创建环境时清空
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS，端口带不进去），装机版暗色「深字压深底」
// 这类显示问题在 mock / 无头里又不复现。诊断口 GET /theme-probe 发来 theme:probe
// 事件后，在真实 WebView2 页面里读一遍计算样式并 POST 回诊断口（no-cors 简单
// 请求，不读响应），宿主把快照原样回给调用方。
//
// 只读：只调 getComputedStyle / 属性 / 存储读，不接收任何表达式、不写任何状态——
// 诊断口不因此多出可执行面。根 App 挂一次；无 Wails runtime（纯浏览器/测试）时静默跳过。
import { subscribeWailsEvent } from '../lib/wailsEvents'
import { useAppStore } from '../../stores/appStore'
import { getBridgedTheme } from './tokenBridge'

/** 诊断口固定在 127.0.0.1:18123（internal/app/app.go debugServerPort）。 */
const REPORT_URL = 'http://127.0.0.1:18123/theme-probe/report'
const THEME_PROBE_EVENT = 'theme:probe'

type Dict = Record<string, unknown>

/** 令牌链上要逐级读的变量：某个祖先若重定义了它们，这里能看出从哪一级开始变。 */
const CHAIN_VARS = [
  '--md-sys-color-text',
  '--md-sys-color-on-surface',
  '--md-sys-color-primary',
  '--md-sys-color-on-primary',
  '--md-sys-color-surface',
  '--md-sys-color-bg-layout',
  '--md-sys-color-shell-sidebar',
  '--md-sys-color-text-secondary',
  '--gaea-accent',
  '--gaea-accent-readable',
  '--gaea-ink-primary',
  '--gaea-label-secondary',
  '--gaea-border-1',
  '--fg',
  '--dsw-alias-label-primary',
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-specific-sidebar-fill',
] as const

const classOf = (el: Element): string => {
  const raw = el.getAttribute('class') ?? ''
  return raw.replace(/\s+/g, ' ').slice(0, 110)
}

const pickVars = (el: Element, names: readonly string[]): Record<string, string> => {
  const style = getComputedStyle(el)
  const out: Record<string, string> = {}
  for (const name of names) out[name] = style.getPropertyValue(name).trim()
  return out
}

const attrsOf = (el: Element): Record<string, string> =>
  Object.fromEntries([...el.attributes].filter((a) => a.name !== 'style').map((a) => [a.name, a.value.slice(0, 80)]))

/** 一条过渡/动画的现场：卡在半路的过渡靠 playState + currentTime 看出来。 */
const animationOf = (animation: Animation): Dict => {
  const effect = animation.effect as KeyframeEffect | null | undefined
  const named = animation as Animation & { animationName?: string; transitionProperty?: string }
  const target = effect?.target
  return {
    kind: animation.constructor.name,
    name: named.transitionProperty ?? named.animationName ?? '',
    state: animation.playState,
    pending: animation.pending,
    currentTime: animation.currentTime === null ? null : Math.round(Number(animation.currentTime)),
    duration: effect?.getTiming?.().duration,
    pseudo: effect?.pseudoElement ?? '',
    target: target ? `${target.tagName.toLowerCase()}.${classOf(target).slice(0, 50)}` : '',
  }
}

interface DescribeOptions {
  /** 是否带完整祖先链的令牌读数与动画现场（只给焦点元素开，省体积）。 */
  deep?: boolean
}

const describe = (el: Element, { deep = false }: DescribeOptions = {}): Dict => {
  const style = getComputedStyle(el)
  const rect = el.getBoundingClientRect()
  const out: Dict = {
    tag: el.tagName.toLowerCase(),
    cls: classOf(el),
    rect: [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)],
    color: style.color,
    bg: style.backgroundColor,
    bgImage: style.backgroundImage === 'none' ? '' : style.backgroundImage.slice(0, 90),
    opacity: style.opacity,
    display: style.display,
    visibility: style.visibility,
    filter: style.filter === 'none' ? '' : style.filter.slice(0, 90),
    backdrop: style.backdropFilter === 'none' ? '' : style.backdropFilter.slice(0, 90),
    blend: style.mixBlendMode === 'normal' ? '' : style.mixBlendMode,
    isolate: style.isolation === 'auto' ? '' : style.isolation,
    z: style.zIndex === 'auto' ? '' : style.zIndex,
    pos: style.position === 'static' ? '' : style.position,
    transform: style.transform === 'none' ? '' : style.transform.slice(0, 70),
    clip: style.clipPath === 'none' ? '' : style.clipPath.slice(0, 70),
    transition: style.transitionProperty === 'all' && style.transitionDuration === '0s' ? '' : `${style.transitionProperty}|${style.transitionDuration}`,
    animation: style.animationName === 'none' ? '' : `${style.animationName}|${style.animationDuration}`,
    pointer: style.pointerEvents === 'auto' ? '' : style.pointerEvents,
    vars: pickVars(el, CHAIN_VARS),
  }
  if (el instanceof SVGElement) {
    out.fill = style.fill
    out.stroke = style.stroke
  }
  if (deep) {
    const animations = el.getAnimations().map(animationOf)
    if (animations.length > 0) out.anims = animations
  }
  return out
}

/** 含某段文字的最内层元素（没有同样含它的子元素）——文字真正落在哪个节点上。 */
function innermostByText(text: string, scope = 'body'): Element | undefined {
  const root = document.querySelector(scope)
  if (!root) return undefined
  let best: Element | undefined
  for (const el of root.querySelectorAll('*')) {
    if (!el.textContent?.includes(text)) continue
    const child = [...el.children].find((c) => c.textContent?.includes(text))
    if (child) continue
    if (!best || (el.textContent?.length ?? 0) <= (best.textContent?.length ?? 0)) best = el
  }
  return best
}

/** 焦点元素的现场：自身 + 祖先链 + 该点上叠着的所有元素（盖在上面的层在这里现形）。 */
function inspect(label: string, el: Element | null | undefined): Dict | undefined {
  if (!el) return { label, missing: true }
  const rect = el.getBoundingClientRect()
  const ancestors: Dict[] = []
  let node: Element | null = el
  for (let depth = 0; depth < 16 && node && node !== document.documentElement; depth++, node = node.parentElement) {
    ancestors.push(describe(node, { deep: depth === 0 }))
  }
  ancestors.push(describe(document.documentElement))
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const stacked = rect.width > 0 && rect.height > 0
    ? document.elementsFromPoint(cx, cy).slice(0, 10).map((layer) => ({
      tag: layer.tagName.toLowerCase(),
      cls: classOf(layer).slice(0, 70),
      isTarget: layer === el || el.contains(layer) || layer.contains(el),
      ...describe(layer),
    }))
    : []
  return { label, at: [Math.round(cx), Math.round(cy)], ancestors, stacked }
}

/** 页面里的全部过渡/动画按状态计数，再列出仍在跑的——「冻在半路」的过渡在这里现形。 */
function animationCensus(): Dict {
  const all = document.getAnimations()
  const byState: Record<string, number> = {}
  const viewTransition: Dict[] = []
  const infinite: Dict[] = []
  for (const animation of all) {
    const item = animationOf(animation)
    byState[String(item.state)] = (byState[String(item.state)] ?? 0) + 1
    if (typeof item.pseudo === 'string' && item.pseudo.startsWith('::view-transition')) viewTransition.push(item)
    const timing = animation.effect as KeyframeEffect | null | undefined
    if (timing?.getTiming?.().iterations === Infinity) infinite.push(item)
  }
  return {
    total: all.length,
    byState,
    viewTransition,
    infinite: infinite.slice(0, 8),
    sample: all.slice(0, 24).map(animationOf),
  }
}

function storage(): Record<string, string> {
  const out: Record<string, string> = {}
  try {
    for (const key of Object.keys(localStorage)) {
      if (/bloom|theme|surface|display|accent|font|density|motion|boot/i.test(key)) out[key] = String(localStorage.getItem(key)).slice(0, 120)
    }
  } catch {
    // 存储不可读（隐私态等）：快照其余部分照常。
  }
  return out
}

/** 读一遍页面现场。纯读，任何一步抛错都不该让整份快照丢掉——调用方包了 try。 */
export function collectThemeSnapshot(): Dict {
  const root = document.documentElement
  const body = document.body
  const store = useAppStore.getState()
  const bridged = getBridgedTheme()
  const bootNodes = document.querySelectorAll('[class*="boot-splash"],[class*="bs-"]')
  return {
    url: location.href,
    dpr: devicePixelRatio,
    visibility: document.visibilityState,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    prefersDark: matchMedia('(prefers-color-scheme: dark)').matches,
    forcedColors: matchMedia('(forced-colors: active)').matches,
    htmlAttrs: attrsOf(root),
    htmlStyle: root.getAttribute('style') ?? '',
    htmlVars: pickVars(root, CHAIN_VARS),
    bodyAttrs: attrsOf(body),
    bodyStyle: body.getAttribute('style') ?? '',
    bodyVars: pickVars(body, CHAIN_VARS),
    body: describe(body),
    store: {
      mode: store.mode,
      darkMode: store.darkMode,
      systemDark: store.systemDark,
      baseTheme: store.baseTheme,
      surfaceStyle: store.surfaceStyle,
      motion: store.motion,
      accentColor: store.accentColor ?? null,
    },
    bridged: bridged
      ? {
        dark: bridged.dark,
        variant: bridged.variant,
        colorText: bridged.tokens.colorText,
        onSurface: bridged.tokens.onSurface,
        colorPrimary: bridged.tokens.colorPrimary,
        surface: bridged.tokens.surface,
        bodyBackground: bridged.tokens.bodyBackground,
        labelSecondary: bridged.tokens.labelSecondary,
        border1: bridged.tokens.border1,
        shellSidebar: bridged.tokens.shellSidebar,
      }
      : null,
    storage: storage(),
    styleTags: [...document.querySelectorAll('style')]
      .map((node) => ({ id: node.id, attrs: attrsOf(node), len: (node.textContent ?? '').length }))
      .filter((item) => item.len > 0)
      .slice(0, 48),
    bootNodes: bootNodes.length,
    bootFirst: bootNodes.length > 0 ? describe(bootNodes[0]) : null,
    focus: [
      inspect('title', innermostByText('与你同行')),
      inspect('welcome', innermostByText('欢迎回来')),
      inspect('quick', innermostByText('周报')),
      inspect('tab', innermostByText('对话')),
      inspect('modelPill', innermostByText('glm-')),
      inspect('status', innermostByText('herdsman')),
      inspect('chip', innermostByText('询问')),
      inspect('placeholder', document.querySelector('textarea')),
      inspect('railIcon', document.querySelector('nav svg, aside svg')),
    ],
    animations: animationCensus(),
  }
}

async function report(id: string, snapshot: Dict): Promise<void> {
  await fetch(REPORT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ id, snapshot }),
  })
}

declare global {
  interface Window {
    __themeProbeMounted?: boolean
  }
}

/** 根 App 挂一次；无 Wails runtime（纯浏览器/测试）时静默跳过。 */
export function mountThemeProbe(): void {
  if (typeof window === 'undefined' || window.__themeProbeMounted) return
  if (!window.runtime?.EventsOn) return
  window.__themeProbeMounted = true
  subscribeWailsEvent(window.runtime, THEME_PROBE_EVENT, (data) => {
    const id = (data as { id?: unknown } | null)?.id
    if (typeof id !== 'string') return
    let snapshot: Dict
    try {
      snapshot = collectThemeSnapshot()
    } catch (error) {
      snapshot = { probeError: String((error as Error)?.message ?? error) }
    }
    void report(id, snapshot).catch((error: unknown) => {
      console.error('[bloomTheme] 主题探针回执失败：', error)
    })
  })
}
