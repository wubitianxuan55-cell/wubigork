// 模块表：官方产物是 CJS 闭包 factory(require)，require 只认 DSH 平台的几个外部模块。
// gaea 把这几个名字指到自己的实例上——React 必须是 gaea 正在用的那一个，
// 否则插件里的 hooks 会跑在另一份 React 上。
import * as ReactDOM from 'react-dom'
import * as ReactDOMClient from 'react-dom/client'
import * as React from 'react'
import * as ReactJsxRuntime from 'react/jsx-runtime'
import { primitives } from './primitives'

export type ModuleTable = Record<string, unknown>

/**
 * @param slots gaea 的 slots 服务（DSH 的 ui-slots 在 v0.33.0 的产物里只是类型依赖，
 *   这里留作模块表的一项，懒块将来 require 到时拿得到）。
 * @param cordis cordis 子集的运行时面（当前产物不 require，同上留位）。
 */
export function createModuleTable(slots: unknown, cordis: unknown): ModuleTable {
  return {
    react: React,
    'react/jsx-runtime': ReactJsxRuntime,
    'react-dom': ReactDOM,
    'react-dom/client': ReactDOMClient,
    cordis,
    '@deepseek-ai/dsh-client-ui-slots': slots,
    '@deepseek-ai/dsh-client-ui-primitives': primitives,
  }
}

/** 懒块（编辑器 / mermaid 等）的 require 只能解析模块表里有的名字，缺了如实报错。 */
export function requireFromTable(table: ModuleTable): (spec: string) => unknown {
  return (spec: string): unknown => {
    if (!(spec in table)) throw new Error(`[betterSidebar] 产物 require('${spec}')：gaea 模块表里没有这一项`)
    return table[spec]
  }
}
