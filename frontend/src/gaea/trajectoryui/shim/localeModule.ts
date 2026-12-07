// shim for @deepseek-ai/dsh-client-locale/client。
// vendored trajectory 只做 Context 合并锚导入（ctx.locale 服务面）；服务本体
// 由 adapter/host 装配（localeModule 运行时面：register/bind 字典注册表）。
// 上游 dsh-v0.2.3-alpha.4：packages/client/locale/src/client/。

import type { Context } from '@deepseek-ai/cordis'

/** 平面字典：key → 「含 {name} 占位」模板（上游 locale 契约）。 */
export type LocaleDictionary = Record<string, string>

/** 上游 LocaleService 的宿主面：register 入册、bind 出翻译函数。 */
export interface LocaleService {
  register(ns: string, dicts: Record<string, LocaleDictionary>): void
  bind(ns: string): Translate
  getLocale(): string
}

/** 翻译函数：key + {name} 插值；缺 key 回落 en 再回落 key 本身。 */
export type Translate = (key: string, vars?: Record<string, unknown>) => string

declare module '@deepseek-ai/cordis' {
  interface Context {
    locale: LocaleService
  }
}

// 供 host 装配引用的 Context 重导出（保持模块被导入即完成增补）。
export type { Context }
