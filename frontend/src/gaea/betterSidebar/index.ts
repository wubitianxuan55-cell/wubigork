// gaea 右栏 × 官方 dsh-better-sidebar 插件：宿主门面。
//
// 右栏里文件 / Git / 编辑器这些面不再由 gaea 自研，而是原样运行上游发布的 npm 构建产物
// （frontend/public/vendor/dsh-better-sidebar/lib/，升级见 scripts/sync-dsh-better-sidebar.mjs）。
// 产物是按 DSH 平台写的，它向宿主要的东西都由这个目录提供，一件不少地落在 gaea 自己的
// 接缝层：
//   moduleTable / moduleLoader   DSH 模块加载器与平台外部模块（React 必须是 gaea 这一份）
//   primitives/                  @deepseek-ai/dsh-client-ui-primitives 替身（派生自 contextui 基础替身）
//   context.ts                   cordis 子集（effect / inject / provide）
//   slots.ts                     槽位注册表（右栏 tab 正文与标题 chip、设置分区）
//   sidebarRight.ts              右栏 tab 类型注册表与 tab 控制器
//   sessions.ts / locale.ts      会话清单与语言服务面
//   boot.ts                      激活入口
//   host.ts                      宿主单例：激活 + 把 gaea 的 tab 条（lib/paneTabs）接到插件控制器
//   address.ts / paneBridge.ts   文件地址文法 + tab 条 ⇄ 控制器的双向对账
//   PluginTabStack.tsx           右栏里承载插件 tab 正文与标题 chip 的渲染件
//   hostProbe.ts                 宿主路由的真壳自检（诊断口 /sidebar-host-probe 的页面半边）
// 宿主半（文件 / Git / 终端 / 侧聊服务）由 Go 按同一份契约实现：internal/gaea/sidebarhost，
// 契约清单在 vendor.meta.json。
//
// 目录内的模块之间直接互相 import；这里只对外转出冒烟测试要用的激活面与产物元数据。

export { activateBetterSidebar, type SidebarActivation } from './boot'
export { installModuleLoader, resetModuleLoaderForTests } from './moduleLoader'
export { createModuleTable } from './moduleTable'
export { primitives } from './primitives'
import meta from './vendor.meta.json'

/** 当前入库的官方产物元数据（同步脚本生成；契约清单供测试与文档用）。 */
export const vendorMeta = meta as Readonly<{
  upstream: string
  package: string
  version: string
  commit?: string
  syncedAt: string
  files: readonly { name: string; bytes: number; sha256: string }[]
  contract: {
    methods: readonly string[]
    routes: readonly string[]
    websockets: readonly string[]
    chunks: readonly string[]
  }
  primitives: readonly string[]
  tokens: readonly string[]
}>
