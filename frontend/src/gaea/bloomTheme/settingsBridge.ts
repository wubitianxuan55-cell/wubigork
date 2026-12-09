// 上游 → gaea 的数据桥（设置面）。
//
// 上游设置节（设置 › Bloom 外观）里的「材质」「动效」原先在 gaea 是两枚死键：上游只把它们
// 写成 body 标记（data-bloom-glass / data-bloom-motion），皮肤 CSS 又只认 DSH 宿主的
// 类名。而 gaea 外观面板自己也有「表面质感」「动效」两个开关，各存各的——同一个偏好
// 两处两份。这里并成一份，上游为真源：
//   · 上游 → gaea：观察 body 标记，映射进 appStore 的 surfaceStyle / motion（面板读这两个值）；
//   · gaea → 上游：面板上改了，去点官方设置节里的对应按钮（上游自己更新缓存、存储、
//     标记与选中态）；设置节没挂载时按上游 applyMotion / writeGlassMode 的落点直接写。
// 深浅走的是另一条（themeService 的 getTheme/setTheme），不在这里。
import { useAppStore, type MotionPref, type SurfaceStyle } from '../../stores/appStore'

/** 上游材质档在 body 上的值 → gaea 表面质感档（off 由上游写成 solid）。 */
const GLASS_TO_SURFACE: Record<string, SurfaceStyle> = {
  frosted: 'veil',
  matte: 'matte',
  liquid: 'soft',
  solid: 'solid',
}

/** gaea 表面质感档 → 上游材质档（上游存储值）。 */
const SURFACE_TO_GLASS: Record<SurfaceStyle, 'frosted' | 'matte' | 'liquid' | 'off'> = {
  veil: 'frosted',
  matte: 'matte',
  soft: 'liquid',
  solid: 'off',
}

/** 上游存储键（glass.ts 的 `${STORAGE_KEY}-glass-mode`、meta.ts 的 STORAGE_MOTION_KEY）。 */
const GLASS_KEY = 'dsh-bloom-variant-glass-mode'
const MOTION_KEY = 'dsh-bloom-motion'

function mediaMatches(doc: Document, query: string): boolean {
  try {
    return doc.defaultView?.matchMedia(query).matches === true
  } catch {
    return false
  }
}

/**
 * 上游当前生效的材质 → gaea 档。对齐 glass.ts effectiveGlassMode：显式档原样；
 * auto（body 无标记）两档都解析成液态玻璃，只有系统要求降透明/强制色时才落 solid。
 */
export function surfaceStyleFromUpstream(doc: Document = document): SurfaceStyle {
  // getAttribute 在标记不存在时回 null（= 上游 auto 档）。
  const attr = doc.body?.getAttribute('data-bloom-glass')
  if (typeof attr === 'string') return GLASS_TO_SURFACE[attr] ?? 'soft'
  const downgraded = mediaMatches(doc, '(forced-colors: active)')
    || mediaMatches(doc, '(prefers-contrast: more)')
    || mediaMatches(doc, '(prefers-reduced-transparency: reduce)')
  return downgraded ? 'solid' : 'soft'
}

/** 上游动效开关 → gaea 动效偏好（上游关动效时写 data-bloom-motion="off"，开时摘掉）。 */
export function motionFromUpstream(doc: Document = document): MotionPref {
  return doc.body?.getAttribute('data-bloom-motion') === 'off' ? 'reduced' : 'full'
}

/** 官方设置节里的对应按钮在页面上就点它：上游自己收尾（缓存、存储、body 标记、选中态）。 */
function clickOfficialChoice(selector: string): boolean {
  const button = document.querySelector<HTMLElement>(`.dsh-bloom-detail ${selector}`)
  if (!button) return false
  button.click()
  return true
}

/** 把动效开关写给上游（对齐 dom.ts applyMotion 的落点）。 */
export function setUpstreamMotion(on: boolean): void {
  const body = document.body
  if (!body) return
  if (motionFromUpstream() === (on ? 'full' : 'reduced')) return
  if (clickOfficialChoice(`[data-motion="${on ? 'on' : 'off'}"]`)) return
  try {
    if (on) localStorage.removeItem(MOTION_KEY)
    else localStorage.setItem(MOTION_KEY, 'off')
  } catch {}
  if (on) body.removeAttribute('data-bloom-motion')
  else body.setAttribute('data-bloom-motion', 'off')
}

/** 把材质档写给上游（对齐 glass.ts writeGlassMode 的落点：off 在 body 上写成 solid）。 */
export function setUpstreamGlass(mode: 'frosted' | 'matte' | 'liquid' | 'off'): void {
  const body = document.body
  if (!body) return
  const attr = mode === 'off' ? 'solid' : mode
  if (body.getAttribute('data-bloom-glass') === attr) return
  if (clickOfficialChoice(`[data-glass="${mode}"]`)) return
  try {
    localStorage.setItem(GLASS_KEY, mode)
  } catch {}
  body.setAttribute('data-bloom-glass', attr)
}

/** 上游 → gaea：按 body 标记对齐 appStore（值相同不写，避免抖动订阅方）。 */
function syncFromUpstream(): void {
  const store = useAppStore.getState()
  const surface = surfaceStyleFromUpstream()
  if (store.surfaceStyle !== surface) store.setSurfaceStyle(surface)
  const motion = motionFromUpstream()
  if (store.motion !== motion) store.setMotion(motion)
}

/**
 * 首次由上游接管时的一次性搬家：上游还没存过档位、而 gaea 这边用户明确选过，就把
 * gaea 的选择带过去。soft/full 是两边的缺省（等价于上游 auto/开），不算「选过」。
 * 之后上游有档了，这条不再触发——gaea 的旧键只剩首帧兜底。
 */
function migrateLocalPrefsToUpstream(): void {
  let upstreamGlass: string | null = null
  let upstreamMotion: string | null = null
  try {
    upstreamGlass = localStorage.getItem(GLASS_KEY)
    upstreamMotion = localStorage.getItem(MOTION_KEY)
  } catch {}
  const state = useAppStore.getState()
  if (upstreamGlass === null && state.surfaceStyle !== 'soft') setUpstreamGlass(SURFACE_TO_GLASS[state.surfaceStyle])
  if (upstreamMotion === null && state.motion === 'reduced') setUpstreamMotion(false)
}

/** 挂桥：body 标记 → gaea；gaea 面板改动 → 上游。返回卸载函数。 */
export function mountSettingsBridge(): () => void {
  if (typeof document === 'undefined') return () => {}
  migrateLocalPrefsToUpstream()
  syncFromUpstream()

  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(syncFromUpstream)
    : undefined
  observer?.observe(document.body, { attributes: true, attributeFilter: ['data-bloom-glass', 'data-bloom-motion'] })
  // auto 档的生效材质跟着系统设置走：降透明度开关一变，gaea 的档位要跟着落。
  const reducedTransparency = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-transparency: reduce)')
    : undefined
  reducedTransparency?.addEventListener?.('change', syncFromUpstream)

  // gaea 面板上改了 → 写给上游。上游当前映射出来的 gaea 值已经等于新值时不写
  // （那是 syncFromUpstream 刚同步过来的，回写会把「系统降级成的 solid」固化成用户选择）。
  const unsubscribeStore = useAppStore.subscribe((state, prev) => {
    if (state.surfaceStyle !== prev.surfaceStyle && state.surfaceStyle !== surfaceStyleFromUpstream()) {
      setUpstreamGlass(SURFACE_TO_GLASS[state.surfaceStyle])
    }
    if (state.motion !== prev.motion && state.motion !== motionFromUpstream()) {
      setUpstreamMotion(state.motion !== 'reduced')
    }
  })

  return () => {
    observer?.disconnect()
    reducedTransparency?.removeEventListener?.('change', syncFromUpstream)
    unsubscribeStore()
  }
}
