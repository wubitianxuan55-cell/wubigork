// check-host-halves.mjs — 宿主半边（plugins/*/lib/*.js，ESM 直载）的未定义标识符静态检查。
//
// 与 check-panel-bundles.mjs 同一算法：宿主半边没有构建步骤，写错一个名字（漏 import、
// 改名没改全）要到宿主加载或跑到那一行才 ReferenceError。这里把「既不是 import/声明、
// 也不属于 Node/JS 全局」的自由标识符挑出来。import 进来却没再用到的名字也一并报
//（改结构后残留的死 import）。
//
// 用法：node scripts\check-host-halves.mjs [插件 id…]（缺省查全部带 lib 的自建插件）
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const gaeaRequire = createRequire(join(root, 'package.json'))
const acorn = gaeaRequire('acorn')
const walk = gaeaRequire('acorn-walk')

const pluginIds = () => {
  const dir = join(root, 'plugins')
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('_') && existsSync(join(dir, e.name, 'package.json'))).map((e) => e.name).sort() : []
}

const NODE_GLOBALS = new Set((
  'Buffer process console globalThis setTimeout clearTimeout setInterval clearInterval setImmediate clearImmediate ' +
  'queueMicrotask structuredClone fetch Response Request Headers URL URLSearchParams AbortController AbortSignal TextEncoder ' +
  'TextDecoder Blob FileReaderSync ReadableStream WritableStream TransformStream URLSearchParams crypto performance ' +
  'require module exports __dirname __filename arguments undefined NaN Infinity'
).split(/\s+/).filter(Boolean))

const globals = new Set([...Object.getOwnPropertyNames(globalThis), ...NODE_GLOBALS])

const isKeyPosition = (node, parent) => {
  if (!parent) return false
  if ((parent.type === 'MemberExpression' || parent.type === 'PropertyDefinition' || parent.type === 'MethodDefinition') && parent.key === node && !parent.computed) return true
  if (parent.type === 'Property' && parent.key === node && !parent.computed && !parent.shorthand) return true
  if ((parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') && parent.label === node) return true
  return false
}

let bad = 0
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : pluginIds()) {
  const libDir = join(root, 'plugins', id, 'lib')
  if (!existsSync(libDir)) continue
  for (const name of readdirSync(libDir).filter((n) => n.endsWith('.js')).sort()) {
    if (name === 'client.js') continue // 浏览器 bundle，归 check-panel-bundles.mjs
    const file = join(libDir, name)
    const code = readFileSync(file, 'utf8')
    const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, locations: true })
    const declared = new Map() // name → 首次出现行
    const refs = new Map()
    const patternNames = (p) => {
      if (!p) return
      if (p.type === 'Identifier') { if (!declared.has(p.name)) declared.set(p.name, p.loc.start.line); return }
      if (p.type === 'ObjectPattern') { for (const prop of p.properties) patternNames(prop.type === 'RestElement' ? prop.argument : prop.value); return }
      if (p.type === 'ArrayPattern') { for (const el of p.elements) patternNames(el); return }
      if (p.type === 'AssignmentPattern') { patternNames(p.left); return }
      if (p.type === 'RestElement') { patternNames(p.argument); return }
    }
    const imports = new Set() // import 进来的名字（查「import 后未使用」）
    walk.full(ast, (node) => {
      if (node.type === 'VariableDeclarator') patternNames(node.id)
      else if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) {
        if (node.id) { if (!declared.has(node.id.name)) declared.set(node.id.name, node.id.loc.start.line) }
        for (const p of node.params) patternNames(p)
      } else if (node.type === 'CatchClause') patternNames(node.param)
      else if (node.type === 'ClassDeclaration' && node.id) { if (!declared.has(node.id.name)) declared.set(node.id.name, node.id.loc.start.line) }
      else if (node.type === 'ImportSpecifier' || node.type === 'ImportDefaultSpecifier' || node.type === 'ImportNamespaceSpecifier') {
        imports.add(node.local.name)
        if (!declared.has(node.local.name)) declared.set(node.local.name, node.local.loc.start.line)
      }
    })
    walk.ancestor(ast, {
      Identifier(node, _state, ancestors) {
        const parent = ancestors[ancestors.length - 2]
        if (isKeyPosition(node, parent)) return
        if (parent && (parent.type === 'ImportSpecifier' || parent.type === 'ImportDefaultSpecifier' || parent.type === 'ImportNamespaceSpecifier')) return
        if (parent && parent.type === 'ExportSpecifier' && parent.local === node) { // export {x} 是对 x 的引用
          if (!refs.has(node.name)) refs.set(node.name, node.loc.start.line)
          return
        }
        if (!refs.has(node.name)) refs.set(node.name, node.loc.start.line)
      },
    })
    const rel = `plugins/${id}/lib/${name}`
    const free = [...refs.keys()].filter((n) => !declared.has(n) && !globals.has(n))
    if (free.length) {
      bad += free.length
      console.log(`[${rel}] 未定义标识符 ${free.length} 个：`)
      for (const n of free) console.log(`    ${n}  (首现于 ${rel}:${refs.get(n)})`)
    }
    const unused = [...imports].filter((n) => !refs.has(n))
    for (const n of unused) {
      bad += 1
      console.log(`[${rel}] import 后未使用：${n}  (${rel}:${declared.get(n)})`)
    }
  }
}
console.log(bad ? `host half check FAILED（${bad} 处）` : 'host half check OK')
process.exit(bad ? 1 : 0)
