/**
 * Wails 运行时类型声明
 * 为 window.go.app.App.* 与 window.runtime.* 提供类型安全，
 * 消除全站的 @ts-ignore 和 any 类型（T6-10.2「any 清零」）。
 *
 * 说明：Go 侧大量绑定返回 map[string]interface{}，无法穷举字段；
 * 动态载荷一律以 unknown 表达，由调用方用类型守卫/最小接口收窄。
 */

/**
 * window.runtime 事件 API（Wails 原生与 HTTP polyfill 共有形态）。
 * 使用方法签名（方法参数双变检查）：调用方可传 (data: unknown) => void，
 * 也可传具体载荷类型（如 TTSStreamEvent），由调用方自行收窄。
 * 泛型 T（默认 unknown）让具体载荷回调在 strict 下直接通过推导，
 * 而非依赖 unknown → T 的反向赋值（strictFunctionTypes 会拒绝）。
 */
export interface RuntimeAPI {
  EventsOn<T = unknown>(event: string, handler: (data: T) => void): void
  EventsOff?<T = unknown>(event: string, callback?: (data: T) => void): void
  EventsOnce?<T = unknown>(event: string, handler: (data: T) => void): void
  EventsOnMultiple?<T = unknown>(event: string, handler: (data: T) => void, maxCallbacks: number): (() => void) | void
  EventsEmit?(event: string, ...data: unknown[]): void
  BrowserOpenURL?(url: string): void
}

declare global {
  interface Window {
    go?: {
      app?: {
        App: AppAPI
      }
    }
    runtime?: RuntimeAPI
  }
}

/**
 * window.go.app.App 的精确签名面。
 *
 * 运行期这个对象是 gaea/lib/bridge/http.ts 挂的兼容代理，按方法名路由到各板块门面，
 * 能调的就是 bindingNames.ts 里的那 643 个绑定。绝大多数调用点走 gaea/lib/bridge 的
 * app 访问器，不经过这里；本接口只服务「直接拿 window.go.app.App 调」的少数几处
 * （每个成员上方注明调用方），按名字直调其余绑定的调用点把对象断言成 AppFacade。
 *
 * 2026-12-06 审计 FE1-06：此前这里是 72 个名字的手写面，其中 53 个早已不在 Go
 * 绑定全集里（小说时代的 GetOutlines / GenerateChapter / GetCharacters…），另有多处
 * 把恒返回 Promise 的绑定写成同步值。无人消费的全部删除，连同只为它们服务的
 * 载荷类型。
 */
export interface AppAPI {
  /** stores/appStore.ts（经 lib/wailsApp.ts） */
  Login(): Promise<string>
  GetLoginStatus(): Promise<boolean>
  Logout(): Promise<void>
  /** layouts/MainLayout.tsx（经 lib/wailsApp.ts） */
  GetActiveModel(): Promise<string>
  /** components/SecurityBanner.tsx（mock / HTTP 环境没有这个方法，调用处用了可选链） */
  HerdsmanSecurityCheck(): Promise<LanExposure>
}

/**
 * legacy App 动态方法门面：AppAPI 的已知方法保留精确签名，其余方法名按
 * 「任意参数 → Promise」收窄。供按名字直调 window.go.app.App 绑定的调用点使用
 * （api/engines.ts、SecurityPanel、BenchmarkSection、useBindState）。
 */
export type AppFacade = AppAPI & Record<string, (...args: unknown[]) => Promise<unknown>>

/** Herdsman LAN 暴露检测结果（对齐 internal/herdsman.LanExposure） */
interface LanExposure {
  config_path: string
  exposed: boolean
  port: number
  config_missing: boolean
  parse_error?: string
  guidance?: string
}
