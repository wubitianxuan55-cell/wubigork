#!/usr/bin/env node
// 预演候选客户端包（桌面壳探针配套）：经 CDP 拦截，把候选模块换进探针壳页面的合并包响应里，
// 盘上的线上包不动——用户的壳和浏览器照旧跑旧包，验过了再写盘。
//
//   node scripts/desktop-shell-stage.mjs gaea-sidebar=<候选包> gaea-desktop=<候选包> …
//
// 候选包照常构建到临时文件（fork 脚本 / build.mjs 的输出另存一份，别直接写进 plugins\*\lib）。
// 换法：把合并包响应里与盘上现行包逐字相同的那一段换成候选包——合并包里各家的包格式不一
// （官方 backtick 模板 / esbuild 源码态），不能按「下一个模块」切段（试过，整段截掉 23M 字符）。
// 只在探针壳（调试口 9333）上用；用户的正式壳没有调试口，本来也够不着。
//
// 别在活页面上调 window.__ModuleLoader__.load 注册模块来试探（2026-12-27 实测：注册后探针壳整个退出）。
import { readFileSync } from 'node:fs'

const CDP = process.env.GAEA_SHELL_CDP_PORT || '9333'
// 合并包里各模块首尾的空白与单独的 sourceMappingURL 注释不算模块正文
const normalize = (text) => text.replace(/^\s+/, '').replace(/\/\/# sourceMappingURL=[^\n]*\s*$/, '').replace(/\s+$/, '')
const candidates = process.argv.slice(2).map((arg) => {
  const [id, file] = arg.split('=')
  if (!id || !file) throw new Error(`参数写成 <插件id>=<候选包路径>：${arg}`)
  const candidate = normalize(readFileSync(file, 'utf8'))
  const current = normalize(readFileSync(`plugins/${id}/lib/client.js`, 'utf8'))
  const marks = [`window.__ModuleLoader__.load({ id: '${id}'`, `window.__ModuleLoader__.load({id:\`${id}\``]
  if (!marks.some((mark) => candidate.startsWith(mark))) throw new Error(`${id}: 候选包不是以它自己的模块登记开头的`)
  return { id, candidate, current }
})
if (!candidates.length) throw new Error('用法：node scripts/desktop-shell-stage.mjs <插件id>=<候选包> …')

const list = await (await fetch(`http://127.0.0.1:${CDP}/json/list`, { signal: AbortSignal.timeout(5000) })).json()
const target = list.find((item) => item.type === 'page' && /^http:\/\/127\.0\.0\.1:\d+/.test(item.url))
if (!target) throw new Error('no page target on ' + CDP + '（探针壳起了吗：node scripts/desktop-shell-probe.mjs launch）')

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('ws error')) })
let seq = 0
const pending = new Map()
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq
  const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timeout')) }, 60000)
  pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value) }, reject: (error) => { clearTimeout(timer); reject(error) } })
  ws.send(JSON.stringify({ id, method, params }))
})
const swapped = new Set()
let passed = 0
ws.onmessage = async (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    const slot = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) slot.reject(new Error(message.error.message)); else slot.resolve(message.result)
    return
  }
  if (message.method !== 'Fetch.requestPaused') return
  const { requestId, responseStatusCode } = message.params
  try {
    if (responseStatusCode !== 200) { passed++; await send('Fetch.continueRequest', { requestId }); return }
    const { body, base64Encoded } = await send('Fetch.getResponseBody', { requestId })
    const text = base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body
    let merged = text
    for (const { id, candidate, current } of candidates) {
      const count = merged.split(current).length - 1
      if (count === 1) {
        merged = merged.replace(current, () => candidate)
        swapped.add(id)
      } else if (merged.includes(candidate)) {
        swapped.add(id + '(already)')
      } else if (text.includes(id)) {
        console.log(`${id}: 合并包里有它，但和盘上现行包不逐字相同（命中 ${count} 处）——没动`)
      }
    }
    if (merged === text) { passed++; await send('Fetch.continueRequest', { requestId }); return }
    await send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [
        { name: 'content-type', value: 'application/javascript; charset=utf-8' },
        { name: 'cache-control', value: 'no-store' },
      ],
      body: Buffer.from(merged, 'utf8').toString('base64'),
    })
  } catch (error) {
    console.log('intercept error: ' + error.message)
    await send('Fetch.continueRequest', { requestId }).catch(() => {})
  }
}

await send('Fetch.enable', { patterns: [{ urlPattern: '*://127.0.0.1:3094/plugins/??*', requestStage: 'Response' }] })
await send('Page.reload', { ignoreCache: true })
let ready = false
for (let i = 0; i < 80 && !ready; i++) {
  await new Promise((resolve) => setTimeout(resolve, 500))
  try {
    const state = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true })
    const rail = await send('Runtime.evaluate', { expression: '!!document.querySelector(\'[data-gaea-rail]\')', returnByValue: true })
    ready = state.result.value === 'complete' && rail.result.value === true
  } catch { /* 页面重载中，求值失败正常 */ }
}
await send('Fetch.disable').catch(() => {})
ws.close()
const missing = candidates.filter(({ id }) => !swapped.has(id)).map(({ id }) => id)
console.log(`staged: 换进 [${[...swapped].join(', ')}]，放行 ${passed} 个响应，页面就绪 ${ready}${missing.length ? `；没换上：${missing.join(', ')}` : ''}`)
if (missing.length || !ready) process.exit(1)
