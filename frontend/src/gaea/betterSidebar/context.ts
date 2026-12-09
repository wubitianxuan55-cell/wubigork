// 官方 dsh-better-sidebar 客户端半是按 cordis 插件的写法组织的：apply(ctx) 里用
// ctx.effect / ctx.inject / ctx.provide，服务经 ctx.<name> 与 ctx.get(<name>) 读取。
// 这里实现它真实用到的那个子集，语义对齐 cordis 的四条：
//   · effect 在新的子作用域里跑回调，回调返回的 disposer 归这个子作用域；
//     回调执行期间再建的 effect 也挂进去——所以释放一个 effect 会连带释放它建的。
//   · inject(deps, cb) 等依赖的服务都在了才跑 cb；cb 收到一个**子上下文**（cordis 把新建的
//     scope 本身传给回调：scope.effect / scope.inject / scope.on 是它自己作用域的版本，
//     服务经属性点读），cb 及其内部 effect 归这个注入作用域，注入作用域归调用方作用域；
//     返回带 dispose() 的句柄（官方产物用 seat.dispose()）。
//   · provide(name, value) 发布服务，随后 ctx.<name> 与 ctx.get(name) 都读得到。
//   · on / emit 是事件总线；注入作用域里建的订阅随作用域释放。
// 作用域按「当前正在执行的回调」动态确定（cordis 的 caller 语义），所以 inject 回调里
// 调 ctx.slots.inject(...) 建的 effect 归注入作用域，而不是插件根作用域。
// 不引 Cordis 本体：没有插件加载器、没有热重载、服务不会消失后重现。

type Disposer = () => void

interface Scope {
  readonly disposers: Disposer[]
  disposed: boolean
}

type InjectCallback = (injected: SidebarContext) => unknown

let currentScope: Scope | null = null

function runInScope<T>(scope: Scope, fn: () => T): T {
  const previous = currentScope
  currentScope = scope
  try {
    return fn()
  } finally {
    currentScope = previous
  }
}

function disposeScope(scope: Scope): void {
  if (scope.disposed) return
  scope.disposed = true
  for (const disposer of scope.disposers.splice(0).reverse()) {
    try {
      disposer()
    } catch (error) {
      console.error('[betterSidebar] disposer threw:', error)
    }
  }
}

/** 把 effect 回调的返回值归一成 disposer：同步函数、Promise<函数>、其它值都接。 */
function settleDisposer(result: unknown): Disposer {
  if (typeof result === 'function') return result as Disposer
  if (result !== null && typeof result === 'object' && typeof (result as PromiseLike<unknown>).then === 'function') {
    let disposed = false
    let pending: Disposer | undefined
    void (result as PromiseLike<unknown>).then((value) => {
      if (typeof value !== 'function') return
      if (disposed) (value as Disposer)()
      else pending = value as Disposer
    })
    return () => {
      disposed = true
      pending?.()
      pending = undefined
    }
  }
  return () => {}
}

export interface SidebarContext {
  readonly services: Record<string, unknown>
  /** 服务读取：支持 'a.b' 点分路径（cordis 对嵌套访问要 inject，这里不设防）。 */
  get(name: string): unknown
  /** 注册一个带生命周期的作用；返回可重复调用的 disposer。 */
  effect(callback: () => unknown, label?: string): Disposer
  /** 依赖齐了再跑回调；回调收到子上下文，返回的句柄释放子上下文及其内部 effect。 */
  inject(deps: readonly string[], callback: InjectCallback): { dispose(): void }
  /** 发布服务：ctx.<name> 与 ctx.get(name) 立即可读，并唤醒等它的 inject。 */
  provide(name: string, value: unknown): void
  /** 订阅宿主事件（如 'theme/change'）；返回退订 disposer。 */
  on(event: string, callback: () => void): Disposer
  /** 广播宿主事件（上游契约：明暗切换时宿主发 'theme/change'）。 */
  emit(event: string): void
  /** 释放所在作用域（插件停用；注入子上下文上是释放该注入）。 */
  dispose(): void
}

export function createSidebarContext(initial: Record<string, unknown> = {}): SidebarContext {
  const services: Record<string, unknown> = { ...initial }
  const root: Scope = { disposers: [], disposed: false }
  const pending: InjectEntry[] = []
  const eventBus = new Map<string, Set<() => void>>()

  interface InjectEntry {
    readonly deps: readonly string[]
    readonly callback: InjectCallback
    readonly scope: Scope
  }

  const get = (name: string): unknown => {
    if (name in services) return services[name]
    // 'remote.session' 这类点分名：有嵌套对象就顺着取。
    const [head, ...rest] = name.split('.')
    if (rest.length === 0) return undefined
    let node: unknown = services[head]
    for (const part of rest) {
      if (node === null || typeof node !== 'object') return undefined
      node = (node as Record<string, unknown>)[part]
    }
    return node
  }

  /** 在 parent 下建一个作用域并跑回调；回调返回的 disposer 归新作用域，新作用域归 parent。 */
  const effectIn = (parent: Scope, callback: () => unknown): Disposer => {
    const scope: Scope = { disposers: [], disposed: false }
    let settled: Disposer | undefined
    let disposed = false
    const dispose: Disposer = () => {
      if (disposed) return
      disposed = true
      const index = parent.disposers.indexOf(dispose)
      if (index >= 0) parent.disposers.splice(index, 1)
      settled?.()
      disposeScope(scope)
    }
    if (parent.disposed) {
      // 父作用域已释放（插件停用后才建 effect）：不跑回调，回一个空操作。
      return dispose
    }
    parent.disposers.push(dispose)
    try {
      settled = settleDisposer(runInScope(scope, callback))
    } catch (error) {
      dispose()
      throw error
    }
    return dispose
  }

  // 服务读取面：ctx.<name> 与注入子上下文的属性点读都走这里。
  const serviceLookup: ProxyHandler<object> = {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && !(prop in target) && prop in services) return services[prop]
      return Reflect.get(target, prop, receiver)
    },
    has(target, prop) {
      return Reflect.has(target, prop) || (typeof prop === 'string' && prop in services)
    },
  }

  const emit = (event: string): void => {
    for (const listener of [...(eventBus.get(event) ?? [])]) {
      try {
        listener()
      } catch (error) {
        console.error('[betterSidebar] event listener threw:', event, error)
      }
    }
  }

  /** 注入回调拿到的子上下文：cordis 语义下可直接点读服务、建 effect / 子注入 / 订阅，
   * 全部归这个注入作用域。纯 { get } 面会让上游的 `scope.effect?.(…)` 静默跳过。 */
  const scopeFace = (scope: Scope): SidebarContext => {
    const face = {
      services,
      get,
      effect: (callback: () => unknown): Disposer => effectIn(scope, callback),
      inject: (deps: readonly string[], callback: InjectCallback): { dispose(): void } =>
        injectIn(scope, deps, callback),
      on: (event: string, callback: () => void): Disposer => {
        const listeners = eventBus.get(event) ?? new Set()
        listeners.add(callback)
        eventBus.set(event, listeners)
        const off = (): void => {
          listeners.delete(callback)
        }
        scope.disposers.push(off)
        return off
      },
      emit,
      provide: (name: string, value: unknown): void => {
        services[name] = value
        flush()
      },
      dispose: (): void => disposeScope(scope),
    }
    return new Proxy(face, serviceLookup) as SidebarContext
  }

  const runInject = (entry: InjectEntry): void => {
    runInScope(entry.scope, () => {
      const injected = scopeFace(entry.scope)
      const result = entry.callback.call(injected, injected)
      if (result !== undefined && result !== null) entry.scope.disposers.push(settleDisposer(result))
    })
  }

  const flush = (): void => {
    for (let index = pending.length - 1; index >= 0; index--) {
      const entry = pending[index]
      if (entry.deps.every((dep) => get(dep) !== undefined)) {
        pending.splice(index, 1)
        runInject(entry)
      }
    }
  }

  /** 在 parent 下建注入：注入归调用方作用域——调用方释放时，等待中的登记撤掉、
   * 已跑的子作用域一并释放（cordis 的 inject 作用域是调用方的子节点）。 */
  const injectIn = (parent: Scope, deps: readonly string[], callback: InjectCallback): { dispose(): void } => {
    if (parent.disposed) return { dispose: () => {} }
    const entry: InjectEntry = { deps, callback, scope: { disposers: [], disposed: false } }
    const teardown = (): void => {
      const at = pending.indexOf(entry)
      if (at >= 0) pending.splice(at, 1)
      disposeScope(entry.scope)
    }
    parent.disposers.push(teardown)
    if (deps.every((dep) => get(dep) !== undefined)) runInject(entry)
    else pending.push(entry)
    return {
      dispose: () => {
        const at = parent.disposers.indexOf(teardown)
        if (at >= 0) parent.disposers.splice(at, 1)
        teardown()
      },
    }
  }

  const base = {
    services,
    get,
    effect: (callback: () => unknown): Disposer => effectIn(currentScope ?? root, callback),
    inject: (deps: readonly string[], callback: InjectCallback): { dispose(): void } =>
      injectIn(currentScope ?? root, deps, callback),
    provide(name: string, value: unknown): void {
      services[name] = value
      flush()
    },
    on(event: string, callback: () => void): Disposer {
      const listeners = eventBus.get(event) ?? new Set()
      listeners.add(callback)
      eventBus.set(event, listeners)
      return () => {
        listeners.delete(callback)
      }
    },
    emit,
    dispose(): void {
      disposeScope(root)
    },
  }

  // ctx.<name> 直读服务（ctx.sessions / ctx.slots / ctx.betterSidebar …）：代理转发到服务表。
  return new Proxy(base, serviceLookup) as SidebarContext
}
