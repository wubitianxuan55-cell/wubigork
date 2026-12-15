// check-panel-bundles.mjs — 面板 bundle 的未定义标识符静态检查（2026-12-13 审查补）。
//
// 面板用 esbuild 打包，不做类型检查：漏导入的图标、越出作用域的 ctx、漏解构的 prop
// 都能构建通过，直到浏览器里执行到那一行才 ReferenceError——整板白屏。本脚本把
// 这一类挡在验证链里：esbuild 会把模块内符号统一改名收进作用域，只有「自由标识符」
// 原样留着；其中既不属于任何声明、也不属于浏览器/JS 全局的，就是未定义标识符。
//
// 用法：node scripts\check-panel-bundles.mjs [插件 id…]（缺省查全部自建面板与侧栏 fork）
// 须在各面板 build.mjs 之后跑（查的是 lib/client.js）。
//
// 第二类（同一次跑）：面板从 UI 原语包取的名字在真包里有没有。冒烟台的原语是 Proxy
// 替身（任何名字都给个组件），所以「真包没有这个导出」构建和冒烟都放行，到浏览器里
// 才是 undefined（渲染时炸：Element type is invalid）。真包按 `exports.名字=` 逐个导出。
//
// 第三类（同一次跑，只查有内嵌件的包）：内嵌的第三方客户端源码对上游有没有漂移。
// gaea-desktop 的 client/bootvideo.client.js 内嵌 dsh-boot-video 的客户端工厂体（2026-12-13
// 并插件：市场件原包留在 profile 的 node_modules 当库、不再单列 bundle）。内嵌是一份
// 拷贝：上游升版不会自动跟进，内嵌件被手改过也没人知道——这里拿 profile 里装着的上游包
// 逐行比对 `//#region src/client.js … //#endregion` 的正文（去缩进后比：外壳换过，缩进
// 整体挪了一层）。上游包不在树里（没装 profile）时跳过。
//
// 局限（如实）：同名在别处有过声明的漏报（如漏解构的 prop 恰与别处局部量同名）。
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const gaeaRequire = createRequire(join(root, 'package.json'))
const acorn = gaeaRequire('acorn')
const walk = gaeaRequire('acorn-walk')

const DEFAULT_IDS = ['gaea-sidebar', 'gaea-cost', 'gaea-proposal', 'gaea-wenxue', 'gaea-modelcenter', 'gaea-dream', 'gaea-sidepanel', 'gaea-desktop', 'gaea-toolbox', 'gaea-memory']

// 真 UI 原语包的导出表（面板 bundle 的外部模块，冒烟里是替身）。
const PRIMITIVES = '@deepseek-ai/dsh-client-ui-primitives'
const primitivesFile = join(root, 'node_modules', '@deepseek-ai', 'dsh-client-ui-primitives', 'lib', 'client.js')
const primitiveExports = existsSync(primitivesFile)
  ? new Set([...readFileSync(primitivesFile, 'utf8').matchAll(/\bexports\.([A-Za-z0-9_$]+)=/g)].map((m) => m[1]))
  : null

const BROWSER_GLOBALS = new Set((
  'window document navigator localStorage sessionStorage fetch setTimeout clearTimeout setInterval clearInterval ' +
  'requestAnimationFrame cancelAnimationFrame requestIdleCallback console URL URLSearchParams Blob File FileReader ' +
  'FormData AbortController AbortSignal Headers Response Request TextEncoder TextDecoder performance queueMicrotask ' +
  'structuredClone crypto self top parent customElements CustomEvent Event MouseEvent KeyboardEvent PointerEvent ' +
  'WheelEvent FocusEvent InputEvent CompositionEvent DragEvent ClipboardEvent UIEvent HTMLElement HTMLInputElement ' +
  'HTMLTextAreaElement HTMLSelectElement HTMLButtonElement HTMLCanvasElement HTMLImageElement HTMLDivElement ' +
  'HTMLIFrameElement Node Element DocumentFragment DOMParser Image history location open close alert confirm ' +
  'prompt getComputedStyle matchMedia ResizeObserver IntersectionObserver MutationObserver DOMRect ' +
  'XMLHttpRequest WebSocket Worker postMessage caches indexedDB screen innerWidth innerHeight outerWidth ' +
  'outerHeight devicePixelRatio scrollX scrollY scrollTo scrollBy'
).split(/\s+/).filter(Boolean))

const globals = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER_GLOBALS])
for (const name of ['escape', 'unescape', 'Iterator', 'AsyncIterator', 'arguments', 'require', 'module', 'exports']) globals.add(name)

// isKeyPosition 该标识符是不是属性名/标签名/导出名（不是引用）。
const isKeyPosition = (node, parent) => {
  if (!parent) return false
  if ((parent.type === 'MemberExpression' || parent.type === 'PropertyDefinition' || parent.type === 'MethodDefinition') && parent.key === node && !parent.computed) return true
  if (parent.type === 'Property' && parent.key === node && !parent.computed && !parent.shorthand) return true
  if ((parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') && parent.label === node) return true
  if ((parent.type === 'ExportSpecifier' || parent.type === 'ImportSpecifier') && (parent.exported === node || parent.imported === node)) return true
  return false
}

let bad = 0
const ids = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_IDS
for (const id of ids) {
  const file = join(root, 'plugins', id, 'lib', 'client.js')
  if (!existsSync(file)) {
    bad += 1
    console.log(`[${id}] 缺 ${file}（先跑该插件的 build）`)
    continue
  }
  const code = readFileSync(file, 'utf8')
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true, locations: true })
  const declared = new Set()
  const refs = new Map() // name → 首次出现行
  // 绑定位置的标识符：变量声明 id / 函数参数 / catch 参数 / 函数与类声明的名字
  //（解构模式按绑定文法递归：对象模式的键名不算，值位才是绑定）
  const patternNames = (p) => {
    if (!p) return
    if (p.type === 'Identifier') { declared.add(p.name); return }
    if (p.type === 'ObjectPattern') { for (const prop of p.properties) patternNames(prop.type === 'RestElement' ? prop.argument : prop.value); return }
    if (p.type === 'ArrayPattern') { for (const el of p.elements) patternNames(el); return }
    if (p.type === 'AssignmentPattern') { patternNames(p.left); return }
    if (p.type === 'RestElement') { patternNames(p.argument); return }
  }
  walk.full(ast, (node) => {
    if (node.type === 'VariableDeclarator') patternNames(node.id)
    else if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) {
      if (node.id) declared.add(node.id.name)
      for (const p of node.params) patternNames(p)
    } else if (node.type === 'CatchClause') patternNames(node.param)
    else if (node.type === 'ClassDeclaration' && node.id) declared.add(node.id.name)
  })
  walk.ancestor(ast, {
    Identifier(node, _state, ancestors) {
      const parent = ancestors[ancestors.length - 2]
      if (isKeyPosition(node, parent)) return
      if (!refs.has(node.name)) refs.set(node.name, node.loc.start.line)
    },
  })
  const free = [...refs.keys()].filter((name) => !declared.has(name) && !globals.has(name)).sort((a, b) => refs.get(a) - refs.get(b))
  if (free.length) {
    bad += free.length
    console.log(`[${id}] 未定义标识符 ${free.length} 个：`)
    for (const name of free) console.log(`    ${name}  (首现于 plugins/${id}/lib/client.js:${refs.get(name)})`)
  } else {
    console.log(`[${id}] 未定义标识符：无`)
  }

  // 外部导出核对：`var X = require("@deepseek-ai/dsh-client-ui-primitives")` 之后取用的 `X.名字`
  const primVars = new Set()
  walk.full(ast, (node) => {
    if (node.type !== 'VariableDeclarator' || node.id.type !== 'Identifier' || !node.init) return
    const init = node.init
    if (init.type === 'CallExpression' && init.callee.type === 'Identifier' && init.callee.name === 'require' && init.arguments[0] && init.arguments[0].value === PRIMITIVES) {
      primVars.add(node.id.name)
    }
  })
  const used = new Map() // 导出名 → 首次出现行
  if (primVars.size) {
    walk.full(ast, (node) => {
      if (node.type !== 'MemberExpression' || node.computed || node.object.type !== 'Identifier' || !primVars.has(node.object.name) || node.property.type !== 'Identifier') return
      if (!used.has(node.property.name)) used.set(node.property.name, node.loc.start.line)
    })
  }
  const missing = primitiveExports ? [...used.keys()].filter((name) => !primitiveExports.has(name)) : []
  if (!primitiveExports) console.log(`[${id}] UI 原语包不在 ${primitivesFile}，导出核对跳过`)
  else if (missing.length) {
    bad += missing.length
    console.log(`[${id}] UI 原语包没有的导出 ${missing.length} 个（浏览器里是 undefined）：`)
    for (const name of missing) console.log(`    ${name}  (首现于 plugins/${id}/lib/client.js:${used.get(name)})`)
  } else if (used.size) console.log(`[${id}] UI 原语导出：取用 ${used.size} 个，都在`)
}

// 第三类：内嵌的第三方客户端源码对上游的漂移。
const EMBEDS = [
  { owner: 'gaea-desktop', file: 'client/bootvideo.client.js', pkg: 'dsh-boot-video' },
]
// 取 `//#region src/client.js` 到**最后一个** `//#endregion` 的正文（正文里还有一层嵌套
// 的 region），逐行去首尾空白。
const regionOf = (text) => {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((l) => l.includes('//#region src/client.js'))
  const end = lines.findLastIndex((l) => l.includes('//#endregion'))
  return start < 0 || end < start ? null : lines.slice(start, end + 1).map((l) => l.trim())
}
for (const e of EMBEDS.filter((x) => ids.includes(x.owner))) {
  const embedFile = join(root, 'plugins', e.owner, e.file)
  const upDir = join(root, 'home', 'profiles', 'web', 'node_modules', e.pkg)
  const upFile = join(upDir, 'lib', 'client.js')
  if (!existsSync(embedFile) || !existsSync(upFile)) {
    console.log(`[${e.owner}] ${e.pkg} 的上游包或内嵌件不在树里，内嵌漂移核对跳过`)
    continue
  }
  const embedText = readFileSync(embedFile, 'utf8')
  const upVersion = JSON.parse(readFileSync(join(upDir, 'package.json'), 'utf8')).version
  const mine = regionOf(embedText)
  const up = regionOf(readFileSync(upFile, 'utf8'))
  const issues = []
  if (!mine || !up) issues.push('取不到 //#region src/client.js … //#endregion 正文（上游或外壳改了结构）')
  else if (mine.length !== up.length || mine.some((l, i) => l !== up[i])) {
    const first = mine.length === up.length ? mine.findIndex((l, i) => l !== up[i]) : 0
    issues.push(`正文有漂移：内嵌 ${mine.length} 行 / 上游 v${upVersion} ${up.length} 行，首处差在正文第 ${first + 1} 行——内嵌「${(mine[first] || '').slice(0, 60)}」上游「${(up[first] || '').slice(0, 60)}」`)
  }
  if (!embedText.split(/\r?\n/).slice(0, 8).join('\n').includes('v' + upVersion)) issues.push(`头注写的上游版本与 profile 里装的 v${upVersion} 不符（上游升过版：复核差异后重做内嵌）`)
  if (issues.length) {
    bad += issues.length
    console.log(`[${e.owner}] 内嵌 ${e.pkg}：`)
    for (const s of issues) console.log(`    ${s}`)
  } else {
    console.log(`[${e.owner}] 内嵌 ${e.pkg} v${upVersion} 客户端工厂体：与上游逐行一致（${mine.length} 行）`)
  }
}
if (bad) {
  console.log(`panel bundle check FAILED（${bad} 处问题：未定义标识符 / 原语包没有的导出 / 内嵌件漂移）`)
  process.exit(1)
}
console.log('panel bundle check OK')
