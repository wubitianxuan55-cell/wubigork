// hooks.mjs — 面板冒烟台的模块解析钩子：react / react-dom / scheduler 一律改指
// GAEA_SMOKE_NODE_MODULES 那份（工作区根 node_modules 没装 react-dom），其余落回默认解析。
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const nm = createRequire(process.env.GAEA_SMOKE_NODE_MODULES || import.meta.url + '.missing-package.json')

export async function resolve(specifier, context, next) {
  if (/^(react|react-dom|scheduler)($|\/)/.test(specifier)) {
    try {
      return { url: pathToFileURL(nm.resolve(specifier)).href, shortCircuit: true }
    } catch { /* 自带的那份没有这个子路径：落回默认解析 */ }
  }
  return next(specifier, context)
}
