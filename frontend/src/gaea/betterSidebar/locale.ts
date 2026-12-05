// locale 服务面：官方产物把语言服务挂进它自己的 t()，active 以 zh 开头走中文字典、
// 其余走英文；另外用 register 收字典、用 subscribe 在切换语言时整树重渲染。
// gaea 的应用语言直接作为 active（zh-CN / zh-TW / en …），切换时由宿主调 setLocale。

type Listener = () => void
type Dict = Record<string, unknown>

export interface SidebarLocaleFace {
  getSnapshot(): { active: string }
  register(ns: string, lang: string, dict: Dict): () => void
  /** 预览插件沿用的上游两参数形态：语言字典以对象一次登记。 */
  register(ns: string, dictionaries: Record<string, Dict>): () => void
  subscribe(listener: Listener): () => void
  /** 绑定一个命名空间的翻译函数；没登记过的命名空间原样回 key（产物据此判断「宿主没这个词」）。 */
  bind(ns: string): (key: string, params?: Record<string, string | number>) => string
}

export function createSidebarLocale(initialActive: string): SidebarLocaleFace & { setLocale(active: string): void } {
  // 快照对象只在语言切换时换（产物把它交给 useSyncExternalStore，引用必须稳定）。
  let snapshot = { active: initialActive }
  const dictionaries = new Map<string, Map<string, Dict>>()
  const listeners = new Set<Listener>()
  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }
  const translateOf = (ns: string): ((key: string, params?: Record<string, string | number>) => string) => (key, params) => {
    const lang = snapshot.active
    const byLang = dictionaries.get(ns)
    // 精确语言 → 同语系的基础语言（zh-TW 落到上游的 zh 字典）→ 英文字典；都没有就原样回 key。
    const dict = (
      byLang?.get(lang.toLowerCase())
      ?? byLang?.get(lang.split('-')[0].toLowerCase())
      ?? byLang?.get('en')
    ) as Record<string, string> | undefined
    let text = dict?.[key] ?? key
    if (params !== undefined) {
      for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value))
    }
    return text
  }
  const registerLanguage = (ns: string, lang: string, dict: Dict): (() => void) => {
    const normalized = lang.toLowerCase()
    const byLang = dictionaries.get(ns) ?? new Map<string, Dict>()
    byLang.set(normalized, { ...(byLang.get(normalized) ?? {}), ...dict })
    dictionaries.set(ns, byLang)
    return () => {
      byLang.delete(normalized)
    }
  }
  return {
    getSnapshot: () => snapshot,
    register(ns, langOrDictionaries: string | Record<string, Dict>, maybeDict?: Dict) {
      if (typeof langOrDictionaries !== 'string') {
        const disposers = Object.entries(langOrDictionaries)
          .map(([lang, dict]) => registerLanguage(ns, lang, dict))
        return () => {
          for (const dispose of disposers.reverse()) dispose()
        }
      }
      return registerLanguage(ns, langOrDictionaries, maybeDict ?? {})
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    // 必须保持方法调用形态：产物经 service.bind(ns) 取翻译（不能解绑 this）。
    bind: (ns) => translateOf(ns),
    setLocale(next) {
      if (next === snapshot.active) return
      snapshot = { active: next }
      notify()
    },
  }
}
