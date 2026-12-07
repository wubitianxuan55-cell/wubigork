/**
 * Wails 运行时类型声明
 * 为 window.go.app.App.* 与 window.runtime.* 提供类型安全，
 * 消除全站的 @ts-ignore 和 any 类型（T6-10.2「any 清零」）。
 *
 * 说明：Go 侧大量绑定返回 map[string]interface{}，无法穷举字段；
 * 动态载荷一律以 unknown 表达，由调用方用类型守卫/最小接口收窄。
 */

import type { legacyBindings } from '../gaea/lib/legacyBindings'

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
 * legacy App 直调门面（2026-12-07 审计 FE1-04：此前是 Record<string, …> 索引
 * 签名——任何方法名都过检，改名 / 移出清单 / 拼错名 tsc 全不红，真机抛
 * TypeError 被调用方 catch 降级成「未知」，桥接层的类型安全在这一面失效）。
 *
 * 收口 = 不手写签名：从 wailsjs 生成的分域命名空间按 legacy 清单 Pick，签名
 * 与绑定再生自动同步——名字从 legacy 面摘除即从本面消失，调用点立刻 tsc 红。
 * 成员集 = legacyBindings（174 名，gen_bindings -legacy-ts 生成）去掉 AppAPI
 * 已声明的五个。分域清单有新分域时在此补一行；漏补的话新分域的名字不在本面，
 * 调用点同样 tsc 红，不会静默。
 *
 * 四个消费方：api/engines.ts、SecurityPanel、BenchmarkSection、useBindState。
 * 已认领名（AppBindings 门面键）不在此面——走 bridge app 的 invoke 才有留痕 /
 * 空间门控 / mock 回退，绕过即 tsc 红（api/engines.ts 的 GaeaRoute* /
 * Qwen35Engine* / GaeaLocalServiceModels 八处与 BenchmarkSection 的
 * PickDirectory 已随本刀转正）。
 */
type WailsAppNS = typeof import('../../wailsjs/go/app/CoreB')
  & typeof import('../../wailsjs/go/app/ImageB')
  & typeof import('../../wailsjs/go/app/ModelB')
  & typeof import('../../wailsjs/go/app/VoiceB')
  & typeof import('../../wailsjs/go/app/ChatB')
  & typeof import('../../wailsjs/go/app/MemoryB')
  & typeof import('../../wailsjs/go/app/OfficeB')
  & typeof import('../../wailsjs/go/app/PantheonB')
  & typeof import('../../wailsjs/go/app/ProposalB')
  & typeof import('../../wailsjs/go/app/CharlibB')
  & typeof import('../../wailsjs/go/app/WenxueB')
  & typeof import('../../wailsjs/go/app/CostB')

type LegacyBindingNames = Exclude<(typeof legacyBindings)[number], keyof AppAPI>

// 生成分域函数的对象参数带 wailsjs 类型的类实例要求（convertValues 实例方法），
// 调用方传的是普通对象——对象参数放宽为 unknown。名字与返回类型保持严格；
// 对象载荷的精确校验在 FE1-03 转正时落在 bridge 门面。
type FacadeFn<F> = F extends (...args: infer A) => infer R
  ? (...args: { [i in keyof A]: unknown }) => R
  : never

type LegacyAppMethods = {
  [K in LegacyBindingNames & keyof WailsAppNS]: FacadeFn<WailsAppNS[K & keyof WailsAppNS]>
}

export type AppFacade = AppAPI & LegacyAppMethods

/** Herdsman LAN 暴露检测结果（对齐 internal/herdsman.LanExposure） */
interface LanExposure {
  config_path: string
  exposed: boolean
  port: number
  config_missing: boolean
  parse_error?: string
  guidance?: string
}
