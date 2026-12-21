// run.mjs — 面板冒烟台：在 jsdom 里真渲染面板（宿主同款加载器壳 + stub 的 UI
// 原语 + stub fetch），跑完 effect 后由场景模块做交互与断言。
// 用法：node scripts/panel-smoke/run.mjs <scenario.mjs> [--variant=<名>]
//   （工作区根取本文件所在仓库；通常用 all.mjs 一次跑全）
// 场景模块默认导出：
//   id                                  插件 id（lib/client.js 的加载器 id）
//   gate（可选）                        { preset, sessionId }：造价/方案/文学的真面板经门卫挂出
//   stubs（可选）                       个别 UI 原件的替身（函数收 React）
//   pick（可选）                        (registered, { variant }) → { Comp, props }：挂别的组件而不是
//                                       main（右栏页签正文、会话头按钮）；与 gate 同用时 props 并在
//                                       会话属性之后
//   variants（可选）                    { <名>: { seedState, steps } }
//   phone（可选）                      true = 按手机视口渲染（视口 max-width 查询回真；state.layoutService 可切活动面板）
//   respond(route, body, state, query)  → { value }（{ok,value} 信封）| { body, status? }（平铺回包）
//                                       | { wait }（闸住请求）| undefined（默认空值）
//   steps({ t, click, setValue, setSelect, qa, byText, text, calls, state, window, act, sleep })
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pathToFileURL } from 'node:url'

const [scenarioPath] = process.argv.slice(2)
const gaeaRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
// 依赖位置：react / react-dom / jsdom 不在工作区依赖里（宿主自带），装到工作区之外的
// 任意目录（npm i react@18 react-dom@18 jsdom@24），用环境变量 GAEA_SMOKE_NODE_MODULES
// 指到那份 package.json——不给仓库加 devDependency。
if (!process.env.GAEA_SMOKE_NODE_MODULES) {
  console.log('缺 GAEA_SMOKE_NODE_MODULES（冒烟依赖目录的 package.json 路径；见本文件头注）')
  process.exit(2)
}
const nm = createRequire(process.env.GAEA_SMOKE_NODE_MODULES)
const React = nm('react')
const { JSDOM, VirtualConsole } = nm('jsdom')
// react-dom 要等 jsdom 就位后再载入：它载入时探测 document 的 oninput 支持，探测不到
// 就退回 IE 时代的轮询路径，文本框的 onChange 在 jsdom 里永远不会触发。
let createRoot = null
let act = null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
globalThis.IS_REACT_ACT_ENVIRONMENT = true // 不置 true 时 act 不等异步回调（只告警后放行）

const scenario = (await import(pathToFileURL(scenarioPath).href)).default
// --variant=<名>：场景的变体（预置 state + 另一套步骤），如「挂载时宿主侧作业在跑」
const variantArg = process.argv.find((a) => a.startsWith('--variant='))
const variant = variantArg ? (scenario.variants && scenario.variants[variantArg.slice(10)]) : null
if (variantArg && !variant) { console.log('场景没有这个变体: ' + variantArg); process.exit(2) }

const problems = [] // 渲染/运行期异常
const warns = []    // console.warn
const vc = new VirtualConsole()
vc.on('jsdomError', (e) => {
  const m = String((e && ((e.detail && e.detail.stack) || e.stack || e.message)) || e)
  if (!/Not implemented/.test(m)) problems.push('jsdomError: ' + m)
})
vc.on('error', (...args) => problems.push('console.error: ' + args.map((a) => (a && a.stack) || String(a)).join(' ')))
vc.on('warn', (...args) => warns.push('console.warn: ' + args.map((a) => (a && a.stack) || String(a)).join(' ')))
// 页面 → 鸿蒙壳的 console 消息（主题色上报、任务提醒桥）：在 jsdom 的虚拟控制台上收，
// 场景经 state.shellNotes 读——壳不在场时这些消息别处没人听（GaeaShell:x: 探针是壳自己注入的，这里不会有）
const shellNotes = []
vc.on('info', (...args) => {
  const first = String(args[0])
  if (first.indexOf('GaeaShell:') === 0) shellNotes.push(first)
})

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:3094/', pretendToBeVisual: true, virtualConsole: vc, runScripts: 'dangerously',
})
const { window } = dom
// 场景声明 userAgent = 把页面 UA 换成它（按 UA 装的件——如壳的任务提醒桥——才有得测）
if (typeof scenario.userAgent === 'string') {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => scenario.userAgent })
}
// Node 25 自带若干只读 getter 全局（window/navigator/localStorage…取值是 undefined）：
// 这些一律改指 jsdom 窗口；其余 Node 没有的全局按名补（惰性取 window 上的）。
const OVERRIDE = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'location', 'history', 'screen', 'self', 'top', 'parent']
for (const key of OVERRIDE) {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] })
}
for (const key of Object.getOwnPropertyNames(window)) {
  if (key in globalThis) continue
  try { Object.defineProperty(globalThis, key, { configurable: true, get: () => window[key] }) } catch { /* 只读的跳过 */ }
}
// 场景声明 phone: true = 按手机视口渲染（视口宽度的 max-width 查询回真，面板自判的手机模式
// 才会启用）；默认桌面。
const PHONE_MEDIA = /max-width:\s*7[0-9]{2}px/
window.matchMedia = (query) => ({ matches: scenario.phone === true && PHONE_MEDIA.test(String(query)), media: String(query), addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } })
for (const name of ['ResizeObserver', 'IntersectionObserver']) {
  if (!window[name]) window[name] = class { observe() {} unobserve() {} disconnect() {} }
}
window.scrollTo = () => {}
// jsdom 也没实现元素级滚动：给空实现（真浏览器里都有），面板里按元素滚动的代码不至于在台子里炸
if (!window.Element.prototype.scrollIntoView) window.Element.prototype.scrollIntoView = function () {}
if (!window.Element.prototype.scrollBy) window.Element.prototype.scrollBy = function () {}
// jsdom 窗口缺的现代浏览器全局：从 Node 主上下文借（真浏览器里都有，缺了会把
// 面板自己的 bug 和台子的缺口混在一起）。
for (const name of ['structuredClone', 'queueMicrotask', 'TextEncoder', 'TextDecoder', 'performance', 'crypto', 'atob', 'btoa']) {
  if (!(name in window) && name in globalThis) {
    try { Object.defineProperty(window, name, { configurable: true, writable: true, value: globalThis[name] }) } catch { /* 只读的跳过 */ }
  }
}
if (window.AbortSignal && !window.AbortSignal.timeout && globalThis.AbortSignal) {
  window.AbortSignal.timeout = globalThis.AbortSignal.timeout.bind(globalThis.AbortSignal)
}
process.on('uncaughtException', (e) => { problems.push('uncaughtException: ' + ((e && e.stack) || e)) })
process.on('unhandledRejection', (e) => { problems.push('unhandledRejection: ' + ((e && e.stack) || e)) })

createRoot = nm('react-dom/client').createRoot
act = nm('react-dom/test-utils').act

const calls = []
const state = Object.assign({}, (variant && variant.seedState) || {})
window.fetch = async (url, init = {}) => {
  const route = String(url).split('?')[0]
  let body = null
  if (init && typeof init.body === 'string') { try { body = JSON.parse(init.body) } catch { body = { _raw: init.body } } }
  calls.push({ route, body, method: (init && init.method) || 'GET' })
  let parsed = {}
  try { parsed = Object.fromEntries(new URL(String(url), 'http://127.0.0.1:3094').searchParams) } catch { /* 相对路径之外的形态忽略 */ }
  const handler = (scenario.respond && scenario.respond(route, body, state, parsed)) || {}
  if (handler.delay) await sleep(handler.delay)
  if (handler.wait) await handler.wait // 场景用 promise 闸住这次请求（测进行中状态）
  // body：场景直接给 JSON 文档（造价/方案/文学面是 {ok,字段…} 平铺，不走 {ok,value} 信封）
  if (handler.body) {
    const status = handler.status || 200
    return { ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => handler.body, text: async () => JSON.stringify(handler.body) }
  }
  if (handler.raw) return handler.raw
  const status = handler.status || 200
  const doc = { ok: handler.ok !== false, value: handler.value, ...(handler.error ? { error: handler.error } : {}) }
  return {
    ok: status >= 200 && status < 300, // 宿主口径：业务失败也回 HTTP 200 + {ok:false}（场景显式给 status 才改状态码）
    status,
    headers: { get: () => 'application/json' },
    json: async () => doc,
    text: async () => JSON.stringify(doc),
  }
}
globalThis.fetch = window.fetch // bundle 实际跑在 Node 主上下文（见下），两处都指到 stub

// UI 原语 stub：任何导出都给一个能渲染 children 的组件（Icon 类渲染占位 <i>）；
// Button 给真 <button>（带 disabled/onClick，场景才能点）；场景可用 stubs 覆盖个别组件。
const passthrough = (props, ...keys) => Object.fromEntries(keys.filter((k) => props && props[k] !== undefined).map((k) => [k, props[k]]))
const stubs = new Map()
const scenarioStubs = typeof scenario.stubs === 'function' ? scenario.stubs(React) : scenario.stubs
function stubOf(name) {
  if (stubs.has(name)) return stubs.get(name)
  let value
  if (scenarioStubs && scenarioStubs[name]) value = scenarioStubs[name]
  else if (/^Icon/.test(name)) {
    value = (props) => React.createElement('i', { 'data-stub': name })
  } else if (name === 'Button') {
    value = React.forwardRef(function StubButton(props, ref) {
      return React.createElement('button', { type: 'button', ref, 'data-stub': name, ...passthrough(props, 'disabled', 'onClick', 'title', 'aria-label') }, ...React.Children.toArray(props.children))
    })
  } else if (name === 'Modal') {
    // 对话框：标题/描述出成文本，footer（确认/取消钮所在）也渲染出来
    value = React.forwardRef(function StubModal(props, ref) {
      const p = props || {}
      return React.createElement('div', { 'data-stub': name, ref, role: 'dialog', 'aria-label': p.title },
        p.title ? React.createElement('div', { 'data-stub': 'Modal-title' }, p.title) : null,
        p.description ? React.createElement('div', { 'data-stub': 'Modal-desc' }, p.description) : null,
        ...React.Children.toArray(p.children),
        p.footer !== undefined && p.footer !== null ? React.createElement('div', { 'data-stub': 'Modal-footer' }, p.footer) : null)
    })
  } else {
    value = React.forwardRef(function Stub(props, ref) {
      const { children, value, footer } = props || {}
      return React.createElement('div', { 'data-stub': name, ref, ...passthrough(props, 'onClick', 'title', 'aria-label') },
        ...React.Children.toArray(children),
        footer !== undefined && footer !== null ? React.createElement('div', { 'data-stub': name + '-footer' }, footer) : null,
        value !== undefined && value !== null && value !== '' ? React.createElement('span', { 'data-value': String(value) }, String(value)) : null)
    })
  }
  stubs.set(name, value)
  return value
}
const primitives = new Proxy({}, { get: (_t, name) => (name === '__esModule' ? true : stubOf(String(name))), has: () => true })

const bundle = readFileSync(join(gaeaRoot, 'plugins', scenario.id, 'lib', 'client.js'), 'utf8')
const externals = {
  react: React,
  'react/jsx-runtime': nm('react/jsx-runtime'),
  'react-dom': nm('react-dom'),
  'react-dom/client': nm('react-dom/client'),
  '@deepseek-ai/dsh-client-ui-primitives': primitives,
}
// 一份 bundle 可能 require 多个基座件族的外部模块：对 bundle 实际 require 面里的
// 基座件族「任意取用」替身；这些族之外的未知裸名仍然抛（漏注入安全网保留）。基座件
// （dsh-client-store、dsh-client-ui-slots/client 等）在官方 loader 里原生供给、
// 不需要包声明，所以不按 package.json 清单走。
const bundleRequires = [...bundle.matchAll(/require\((["'])([^"']+)\1\)/g)].map((m) => m[2])
const anythingProxy = () => new Proxy(function () {}, {
  get: (_t, k) => (k === '__esModule' ? true : anythingProxy()),
  apply: () => anythingProxy(),
})
for (const name of new Set(bundleRequires)) {
  if (!(name in externals) && /^(remote(\.[\w.]+)?|@deepseek-ai\/.+)$/.test(name)) {
    externals[name] = anythingProxy()
  }
}
const mods = {}
window.__ModuleLoader__ = {
  load: ({ id, factory }) => {
    mods[id] = factory((name) => {
      if (name in externals) return externals[name]
      throw new Error('冒烟台未提供的外部模块: ' + name)
    })
  },
}
window.eval(bundle)
const factoryError = window[`__${scenario.id.replace(/-/g, '_').toUpperCase()}_ERROR__`]
if (factoryError) problems.push('factory error: ' + factoryError)

const entry = mods[scenario.id]
if (!entry || typeof entry.apply !== 'function') problems.push('入口缺 apply()')

const registered = []
// 右栏服务 stub：openTabIn / openResource 记进 state，场景断言「开了哪种页签 / 什么地址」。
state.sidebarOpens = []
state.betterOpens = []
const sidebarRight = {
  mounted: { getSnapshot: () => state.sidebarRightSession },
  openTabIn: (sessionId, kind, options) => { state.sidebarOpens.push({ sessionId, kind, options }) },
  openTab: (kind, options) => { state.sidebarOpens.push({ kind, options }) },
  openResource: (address, options) => { state.sidebarOpens.push({ address, options }) },
  isExpanded: () => state.sidebarRightExpanded === true,
  toggleExpanded: () => {
    state.sidebarRightExpanded = state.sidebarRightExpanded !== true
    state.sidebarRightToggles = (state.sidebarRightToggles || 0) + 1
  },
}
const betterSidebar = {
  isTabEnabled: (id) => !(id === 'subagent' && state.subagentTabEnabled === false),
  openTab: (seed, scope) => { state.betterOpens.push({ seed, scope }) },
}
// 活动面板的快照与订阅：手机层（gaea-desktop PhoneBar）靠它判断哪个面板在前台
const panelListeners = new Set()
const layout = {
  selectPanel: (id) => {
    state.layoutPanel = id
    if (id === null && state.openedSession) state.sidebarRightSession = state.openedSession
    for (const fn of panelListeners) fn()
  },
  panelInfo: {
    getSnapshot: () => ({ activePanelId: state.layoutPanel || '' }),
    subscribe: (fn) => { panelListeners.add(fn); return () => panelListeners.delete(fn) },
  },
}
state.layoutService = layout
const scenarioUiWorkspace = typeof scenario.uiWorkspace === 'function' ? scenario.uiWorkspace(state) : scenario.uiWorkspace
if (entry && typeof entry.apply === 'function') {
  // apply 在顶层抛错原本落进下面的 uncaughtException 钩子、只进 problems 不打印——进程
  // 静默退出码 0，场景「全绿」（2026-12-16 补：当晚桌面插件就是这样死的，台子没抓到）。
  try {
    entry.apply({
      slots: {
        // 宿主的 inject 支持「嵌套注入」的生成器写法（ui-brand-official 模式：外层回调是
        // function*，逐层 yield 内层的注册）。台子照此把迭代器排空——2026-12-16 前只调用
        // 不排空，嵌套里的注册在台子里从不发生（gaea-desktop 的两个导轨品牌插槽就是）。
        // 同 id 重复注册按宿主 SlotCore 的口径抛错（register 原样把异常顶上来）。
        inject: (_slot, fn) => {
          const it = fn()
          if (it && typeof it.next === 'function') { for (let r = it.next(); !r.done; r = it.next()); }
        },
        register: (meta, Comp) => {
          registered.push({ ...meta, Comp }); return () => {}
        },
      },
      // cordis 副作用登记：立即执行、丢弃卸载器（冒烟只关心注册到了什么）
      effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
      sidebarRightTabs: { register: (def) => { registered.push({ ...def, tabType: true }); return () => {} } },
      sidebarRight,
      get: (name) => (name === 'sidebarRight' ? sidebarRight
        : name === 'betterSidebar' ? betterSidebar
          : name === 'uiWorkspace' ? scenarioUiWorkspace
            : name === 'layout' ? layout
              // 场景声明 services = 额外的客户端服务替身（按名取；没声明的名字是 undefined）
              : scenario.services && Object.hasOwn(scenario.services, name) ? scenario.services[name] : undefined),
    })
  } catch (e) {
    problems.push('apply threw: ' + ((e && e.stack) || e))
  }
}
const main = registered.find((r) => r.name === 'main')
// 注册面交给场景断言（右栏页签类型/正文、会话头入口这类「注册到了没有」的面）
state.registered = registered.map((r) => ({ name: r.name, id: r.id, key: r.key, kind: r.kind, priority: r.priority, order: r.order, label: typeof r.label === 'function' ? r.label() : r.label, tabType: r.tabType === true, guide: r.guide, inject: r.inject }))
const mount = window.document.getElementById('root')
// 页面报给壳的 console 消息（同一个数组，后续收到的场景也看得到）
state.shellNotes = shellNotes

let pass = 0
let fail = 0
const t = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra ? `— ${String(extra).slice(0, 400)}` : '') } }

const qa = (sel) => [...window.document.querySelectorAll(sel)]
const byText = (sel, text) => qa(sel).find((el) => (el.textContent || '').includes(text))
const text = () => mount.textContent || ''
const click = async (el) => {
  if (!el) throw new Error('click 目标不存在')
  await act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })) })
  await act(async () => { await sleep(20) })
}
const setValue = async (el, value) => {
  if (!el) throw new Error('输入目标不存在')
  await act(async () => {
    const proto = el instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}

// setSelect 原生下拉改值：绕开 React 的值跟踪器（走原型 setter），再派发 change
const setSelect = async (el, value) => {
  if (!el) throw new Error('下拉目标不存在')
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(el, value)
    el.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  await act(async () => { await sleep(20) })
}

// 场景声明 gate：造价/方案/文学的真面板不是 main 槽（main 是启动器），而是门卫
//（会话头动作槽）按会话预设动态挂到 conversation.view 的那张标签。先挂门卫让它
// 完成注册，再取注册到的 conversation.view 组件当渲染对象。
let mainComp = main && main.Comp
// 场景声明 pick：从注册表里挑别的组件来挂（右栏页签正文、会话头按钮这类不是 main
// 的入口），并给挂载 props——会话槽位的属性（sessionId/useSessions/hooks）由场景
// 按真实槽位的形状给。
let mountProps = {}
if (typeof scenario.pick === 'function') {
  const picked = scenario.pick(registered, { variant: variant ? variantArg : null, React }) || {}
  if (picked.Comp) mainComp = picked.Comp
  mountProps = picked.props || {}
}
if (scenario.gate) {
  const sessionId = scenario.gate.sessionId || 's1'
  // 并插件后（2026-12-13）四份客户端共用一个 bundle，头动作门卫同挂四枚——
  // 场景用 gate.gateId 指定自家门卫，不指就取第一枚（单插件时代行为）。
  const gateReg = registered.find((r) => r.name === 'conversation.session.header.actions'
    && (!scenario.gate.gateId || r.id === scenario.gate.gateId))
  const sessionState = { byId: { [sessionId]: { projectionValues: { agentPreset: scenario.gate.preset }, ...(scenario.gate.session || {}) } } }
  if (gateReg) {
    const holder = window.document.createElement('div')
    window.document.body.appendChild(holder)
    const gateRoot = createRoot(holder)
    await act(async () => { gateRoot.render(React.createElement(gateReg.Comp, { sessionId, useSessions: (sel) => sel(sessionState) })) })
  }
  state.registered = registered.map((r) => ({ name: r.name, id: r.id, key: r.key, kind: r.kind, priority: r.priority, order: r.order, label: typeof r.label === 'function' ? r.label() : r.label, tabType: r.tabType === true, guide: r.guide, inject: r.inject }))
  const view = registered.find((r) => r.name === 'conversation.view')
  t('门卫注册了会话视图标签', !!view, registered.map((r) => r.name + ':' + (r.id || r.key || '')).join(' | '))
  mainComp = view && view.Comp
  // 会话中心视图是 session 作用域槽位：真机带着 sessionId 来（「产物」页签靠它归档）。
  mountProps = { sessionId, useSessions: (sel) => sel(sessionState), ...mountProps }
}

const root = createRoot(mount)
try {
  // apply 抛过错时可能没有可挂的入口：不再拿 undefined 去渲染（那会把真问题淹在 React 的报错里）。
  if (mainComp) await act(async () => { root.render(React.createElement(mainComp, mountProps)) })
  await act(async () => { await sleep(60) })
  if (variant ? variant.steps : scenario.steps) await (variant ? variant.steps : scenario.steps)({ t, click, setValue, setSelect, qa, byText, text, calls, state, window, act, sleep })
} catch (e) {
  problems.push('scenario threw: ' + ((e && e.stack) || e))
}

t('挂载点有内容', (mount.textContent || '').trim().length > 0, (mount.innerHTML || '').slice(0, 200))
const uniqProblems = [...new Set(problems)]
const uniqWarns = [...new Set(warns)]
t('无运行期异常 / console.error', uniqProblems.length === 0, uniqProblems.join('\n      '))
for (const p of uniqProblems) console.log('      · ' + p.split('\n').slice(0, 4).join('\n        '))
for (const w of uniqWarns.slice(0, 8)) console.log('      (warn) ' + w.slice(0, 300))

console.log(`\n[${scenario.id}] ${pass} passed, ${fail} failed；fetch 调用 ${calls.length} 次`)
process.exit(fail ? 1 : 0)
