// slots 服务：DSH 宿主里「宿主声明槽位、插件往槽位里登记组件」的注册表。
// dsh-better-sidebar 官方产物往这些槽位登记：
//   sidebar.right.pane.tab        右栏 tab 的正文（每个 tab 类型一条，key = 类型的实现 id）
//   sidebar.right.pane.tab.title  右栏 tab 条上的标题 chip
//   sidebar.right.tab.guide       开始页接管（gaea 的空右栏渲染这条登记）
//   settings.section(.icon)       设置壳里的「侧边卡片」分区
// gaea 是宿主：声明哪些槽、渲染时挑哪条登记，由 gaea 的右栏与设置页决定。
// inject(name, cb) 的语义对齐上游：槽位已声明就立刻跑 cb，否则等声明时再跑；
// 整个等待与登记挂在调用方当前的作用域上（经 ctx.effect），作用域释放时一并撤掉。
import type { SidebarContext } from './context'

export interface SlotRegistration {
  readonly name: string
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly label?: string | (() => string)
  readonly select?: (owner: unknown) => unknown
  readonly inject?: (...args: unknown[]) => Record<string, unknown>
  readonly priority?: number
  /** 登记的组件（React 组件，由宿主渲染）。 */
  readonly component: unknown
}

export interface SlotsService {
  inject(name: string, callback: () => unknown): () => void
  register(options: Omit<SlotRegistration, 'component'>, component: unknown): () => void
  /** 宿主面：声明一个槽位（幂等），唤醒等它的登记。 */
  declare(name: string): void
  isDeclared(name: string): boolean
  /** 宿主面：某槽位下的全部登记（按登记顺序）。 */
  registrationsOf(name: string): readonly SlotRegistration[]
  /**
   * 宿主面：按调用方提供的键取某槽位的一条登记。
   *
   * 上游有两套寻址字段：正文 / 标题槽用 `key`，设置分区与图标槽用 `id`。
   * 这里同时认两者；显式带键但没有命中时返回 undefined，不再回落到第一条——
   * 回落会把 A 插件的正文或设置面板画成 B 的。
   */
  find(name: string, key?: string): SlotRegistration | undefined
  /** 宿主面：登记增减时通知（右栏据此重渲染）。 */
  subscribe(listener: () => void): () => void
}

export function createSlotsService(ctx: SidebarContext): SlotsService {
  const declared = new Set<string>()
  const waiters = new Set<() => void>()
  const registrations: SlotRegistration[] = []
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const listener of [...listeners]) listener()
  }

  const register = (options: Omit<SlotRegistration, 'component'>, component: unknown): (() => void) => {
    const entry: SlotRegistration = Object.freeze({ ...options, component })
    registrations.push(entry)
    notify()
    let disposed = false
    return () => {
      if (disposed) return
      disposed = true
      const index = registrations.indexOf(entry)
      if (index >= 0) registrations.splice(index, 1)
      notify()
    }
  }

  return {
    inject(name: string, callback: () => unknown): () => void {
      // 经 ctx.effect 挂到调用方作用域：回调跑出的 disposer 随作用域释放。
      return ctx.effect(() => {
        let release: (() => void) | undefined
        let released = false
        const run = (): void => {
          const result = callback()
          if (typeof result === 'function') release = result as () => void
        }
        if (declared.has(name)) {
          run()
        } else {
          const wait = (): void => {
            if (released || !declared.has(name)) return
            waiters.delete(wait)
            run()
          }
          waiters.add(wait)
        }
        return () => {
          released = true
          release?.()
          release = undefined
        }
      })
    },
    register,
    declare(name: string): void {
      if (declared.has(name)) return
      declared.add(name)
      for (const waiter of [...waiters]) waiter()
      notify()
    },
    isDeclared: (name) => declared.has(name),
    registrationsOf: (name) => registrations.filter((entry) => entry.name === name),
    find(name, key) {
      const matches = registrations.filter((entry) => entry.name === name)
      if (matches.length === 0) return undefined
      if (key === undefined) return matches[0]
      return matches.find((entry) => entry.key === key || entry.id === key)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
