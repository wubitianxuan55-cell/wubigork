#!/usr/bin/env node
// Probe toolbox for the Gaea desktop shell (Electron) -- ASCII only.
//
// Two debugging ports, both opt-in:
//   GAEA_SHELL_CDP_PORT (default 9333)  Chromium page debugging (renderer)
//   --inspect=<port> (default 9229)     Electron main process; with the CDP port set the shell also
//                                       exposes globalThis.__gaeaShellDebug (windows / close / show / quit)
//
//   node scripts/desktop-shell-probe.mjs launch [--cold <launcher.ps1>] [--no-url]
//       start the shell detached. --cold swaps the launcher (fake one -> cold-start path without
//       touching the real host). The token URL is read from home\run\web-url.txt and never printed.
//   node scripts/desktop-shell-probe.mjs status           windows + shell state (main process)
//   node scripts/desktop-shell-probe.mjs eval '<js>'       main-process expression (awaits promises)
//   node scripts/desktop-shell-probe.mjs page '<js>'       page expression via CDP (awaits promises)
//   node scripts/desktop-shell-probe.mjs shot <out.png>    page screenshot
//   node scripts/desktop-shell-probe.mjs quit              quit the shell, then verify the process is gone
//
// Debug ports are for development on this machine only: the normal build (Gaea.exe started by the
// launcher) opens none of them.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const CDP_PORT = process.env.GAEA_SHELL_CDP_PORT || '9333'
const INSPECT_PORT = process.env.GAEA_SHELL_INSPECT_PORT || '9229'
const exe = join(root, 'runtime', 'desktop-shell', 'Gaea.exe')
const [cmd, ...args] = process.argv.slice(2)

const print = (value) => console.log(redact(typeof value === 'string' ? value : JSON.stringify(value, null, 2)))

const redact = (text) => String(text).replace(/token=[A-Za-z0-9_-]+/g, 'token=<redacted>')

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl)
    const pending = new Map()
    let seq = 0
    const timer = setTimeout(() => { try { ws.close() } catch {} reject(new Error('ws connect timeout: is the shell running with the debug ports?')) }, 8000)
    ws.onopen = () => {
      clearTimeout(timer)
      resolve({
        send(method, params = {}, timeoutMs = 15000) {
          return new Promise((res, rej) => {
            const id = ++seq
            const t = setTimeout(() => { pending.delete(id); rej(new Error(method + ' timeout')) }, timeoutMs)
            pending.set(id, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } })
            ws.send(JSON.stringify({ id, method, params }))
          })
        },
        close() { try { ws.close() } catch {} },
      })
    }
    ws.onerror = () => { clearTimeout(timer); reject(new Error('cannot connect: is the shell running with the debug ports?')) }
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      const slot = pending.get(message.id)
      if (!slot) return
      pending.delete(message.id)
      if (message.error) slot.rej(new Error(message.error.message))
      else slot.res(message.result)
    }
  })
}

async function inspector() {
  const list = await (await fetch(`http://127.0.0.1:${INSPECT_PORT}/json/list`, { signal: AbortSignal.timeout(5000) })).json()
  const target = list.find((item) => item.webSocketDebuggerUrl)
  if (!target) throw new Error('no inspector target on ' + INSPECT_PORT)
  return connect(target.webSocketDebuggerUrl)
}

async function page() {
  const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, { signal: AbortSignal.timeout(5000) })).json()
  const target = list.find((item) => item.type === 'page' && /^(http:\/\/127\.0\.0\.1:\d+|file:)/.test(item.url))
  if (!target) throw new Error('no page target on ' + CDP_PORT)
  return connect(target.webSocketDebuggerUrl)
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
  return result.result.value
}

const handoffUrl = () => {
  const file = join(root, 'home', 'run', 'web-url.txt')
  if (!existsSync(file)) return null
  return readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => line.includes('token=')).pop() || null
}

async function alive(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) })
    return true
  } catch {
    return false
  }
}

const commands = {
  async launch() {
    if (!existsSync(exe)) throw new Error('shell not built: node tools/gaea-desktop-shell/build.mjs')
    const coldAt = args.indexOf('--cold')
    // The shell starts the launcher with the repo root (or GAEA_ROOT) as its working directory, so a
    // relative --cold path would miss: resolve it against the repo root and fail early if it is absent.
    const coldLauncher = coldAt === -1 ? null : resolve(root, args[coldAt + 1] || '')
    if (coldLauncher && !existsSync(coldLauncher)) throw new Error('cold launcher not found: ' + coldLauncher)
    // Default: isolated user data. To verify "the launcher hands its URL to a shell that is already
    // running" both must share one user data dir (Electron's single-instance lock is per user data),
    // so point GAEA_SHELL_USER_DATA at %APPDATA%\gaea-desktop-shell for that check.
    const userData = process.env.GAEA_SHELL_USER_DATA || join(root, 'work', 'desktop-shell-test', 'userdata')
    mkdirSync(userData, { recursive: true })
    const env = {
      ...process.env,
      GAEA_SHELL_CDP_PORT: CDP_PORT,
      GAEA_SHELL_USER_DATA: userData,
      ...(coldLauncher ? { GAEA_SHELL_LAUNCHER: coldLauncher } : {}),
    }
    const url = args.includes('--no-url') ? null : handoffUrl()
    const argv = [`--inspect=${INSPECT_PORT}`, ...(url ? [url] : [])]
    const child = spawn(exe, argv, { detached: true, stdio: 'ignore', env, cwd: root })
    child.unref()
    for (let i = 0; i < 40 && !(await alive(INSPECT_PORT)); i++) await new Promise((r) => setTimeout(r, 250))
    console.log(`launched pid ${child.pid} (${url ? 'handoff url' : 'no url'}${coldAt === -1 ? '' : ', cold launcher'})`)
  },
  async status() {
    const client = await inspector()
    try {
      const value = await evaluate(client, 'JSON.stringify({ windows: globalThis.__gaeaShellDebug ? globalThis.__gaeaShellDebug.windows() : null, state: globalThis.__gaeaShellDebug ? { onConnectingPage: globalThis.__gaeaShellDebug.state.onConnectingPage, booting: globalThis.__gaeaShellDebug.state.booting, quitting: globalThis.__gaeaShellDebug.state.quitting } : null, version: process.versions.electron })')
      console.log(redact(JSON.stringify(JSON.parse(value), null, 2)))
    } finally { client.close() }
  },
  // 求值只做一次（表达式可能带副作用），再按类型打印
  async eval() {
    const client = await inspector()
    try { print(await evaluate(client, args[0])) } finally { client.close() }
  },
  async page() {
    const client = await page()
    try { print(await evaluate(client, args[0])) } finally { client.close() }
  },
  async shot() {
    const client = await page()
    try {
      const { data } = await client.send('Page.captureScreenshot', { format: 'png' }, 20000)
      const out = args[0] || join(root, 'work', 'desktop-shell-test', 'shot.png')
      mkdirSync(dirname(out), { recursive: true })
      writeFileSync(out, Buffer.from(data, 'base64'))
      console.log('screenshot: ' + out)
    } finally { client.close() }
  },
  async quit() {
    const client = await inspector()
    client.send('Runtime.evaluate', { expression: 'globalThis.__gaeaShellDebug.quit()' }).catch(() => {})
    client.close()
    for (let i = 0; i < 40 && (await alive(INSPECT_PORT)); i++) await new Promise((r) => setTimeout(r, 250))
    console.log((await alive(INSPECT_PORT)) ? 'FAIL: inspector port still answering' : 'shell exited')
  },
}

if (!commands[cmd]) {
  console.error('usage: launch [--cold <launcher.ps1>] [--no-url] | status | eval <js> | page <js> | shot <out.png> | quit')
  process.exit(2)
}
commands[cmd]().catch((error) => { console.error('ERROR: ' + redact(error.message)); process.exit(1) })
