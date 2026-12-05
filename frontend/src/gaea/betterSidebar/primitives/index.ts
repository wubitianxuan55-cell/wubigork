// dsh-better-sidebar 官方产物拿到的 @deepseek-ai/dsh-client-ui-primitives。
// 派生模块：基础替身（contextui/shim/primitives.tsx）的导出全部复用，本目录补齐官方产物
// 还读、而基础替身没有的约 50 个名字，并覆盖三件基础替身里只是占位的：
//   Menu（原返回 null）、Tooltip（原只是 title 属性）、MarkdownText（原只是 <pre>）。
// 之所以派生而不是直接改基础替身：dsh-context 那条线有自己的在途批，这里不碰它的面。
// 导出覆盖情况由 primitives.test.ts 对着 vendor.meta.json 的清单在运行时断言。
import '../dswTokens.css'
import './primitives.css'
import * as base from '../../contextui/shim/primitives'
import * as blocks from './blocks'
import * as controls from './controls'
import * as helpers from './helpers'
import * as hooks from './hooks'
import * as icons from './icons'
import * as markdown from './markdown'
import * as overlay from './overlay'

const OVERRIDES = {
  ...icons,
  ...controls,
  ...overlay,
  ...blocks,
  ...markdown,
  ...helpers,
  ...hooks,
}

type Base = typeof base
type Extra = typeof OVERRIDES
/** 合并后的模块面：覆盖项以本目录为准，其余取基础替身。 */
export const primitives = { ...base, ...OVERRIDES } as Base & Extra
