#!/usr/bin/env node
// Probe toolbox for the Gaea desktop shell (Electron) -- ASCII only.
//
// Two debugging ports, both opt-in:
//   GAEA_SHELL_CDP_PORT (default 9333)  Chromium page debugging (renderer)
//   --inspect=<port> (default 9229)     Electron main process; with the CDP port set the shell also
//                                       exposes globalThis.__gaeaShellDebug (windows / close / show / quit)
//
//   node scripts/desktop-shell-probe.mjs launch [--cold <launcher.ps1>] [--no-url] [--autostart]
//       start the shell detached. --cold swaps the launcher (fake one -> cold-start path without
//       touching the real host). The token URL is read from home\run\web-url.txt and never printed.
//       --autostart boots it like a login autostart: no window, stays in the tray (for long unattended probes).
//   node scripts/desktop-shell-probe.mjs status           windows + shell state (main process)
//   node scripts/desktop-shell-probe.mjs eval '<js>'       main-process expression (awaits promises)
//   node scripts/desktop-shell-probe.mjs page '<js>'       page expression via CDP (awaits promises)
//   node scripts/desktop-shell-probe.mjs shot <out.png>    page screenshot
//   node scripts/desktop-shell-probe.mjs key <ctrl+shift+f3>  real key event (ctrl / shift / alt modifiers)
//   node scripts/desktop-shell-probe.mjs click <x> <y>           real mouse click at page coordinates
//   node scripts/desktop-shell-probe.mjs hover <x> <y> [waitMs]   real mouse move without a click (hover-revealed UI: the floating rail)
//   node scripts/desktop-shell-probe.mjs type <text>        insert text into the focused element
//   node scripts/desktop-shell-probe.mjs drag <x> <y> <file...>  drop local files onto the page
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

// key 命令认的键：名字 → DOM 的 key / code 与 Windows 虚拟键码
const KEYS = {
  a: { key: 'a', code: 'KeyA', codeNum: 65, text: 'a' },
  f: { key: 'f', code: 'KeyF', codeNum: 70, text: 'f' },
  r: { key: 'r', code: 'KeyR', codeNum: 82, text: 'r' },
  i: { key: 'i', code: 'KeyI', codeNum: 73, text: 'i' },
  f3: { key: 'F3', code: 'F3', codeNum: 114 },
  f11: { key: 'F11', code: 'F11', codeNum: 122 },
  f12: { key: 'F12', code: 'F12', codeNum: 123 },
  escape: { key: 'Escape', code: 'Escape', codeNum: 27 },
  enter: { key: 'Enter', code: 'Enter', codeNum: 13, text: '\r' },
  tab: { key: 'Tab', code: 'Tab', codeNum: 9 },
}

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
    // --autostart: the shell boots like it does at login -- no window comes up, it stays in the tray.
    // For long unattended probes (host-watch runs minutes) so the probe window never gets in the user's way.
    const argv = [`--inspect=${INSPECT_PORT}`, ...(args.includes('--autostart') ? ['--autostart'] : []), ...(url ? [url] : [])]
    const child = spawn(exe, argv, { detached: true, stdio: 'ignore', env, cwd: root })
    child.unref()
    for (let i = 0; i < 40 && !(await alive(INSPECT_PORT)); i++) await new Promise((r) => setTimeout(r, 250))
    console.log(`launched pid ${child.pid} (${url ? 'handoff url' : 'no url'}${coldAt === -1 ? '' : ', cold launcher'}${args.includes('--autostart') ? ', autostart (no window)' : ''})`)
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
  // 合成按键走 Chromium 的输入管线，到得了页面和 preload 的输入框；但它不触发菜单加速键
  // （实测：Ctrl+F / F11 / Ctrl+Shift+I 经 CDP 都不触发菜单，而向窗口投递的 WM_KEYDOWN 按 F11 能全屏）。
  // 加速键用 scripts\desktop-shell-windows.ps1 -PostKey 验裸键（投递的按键带不了 Ctrl / Shift）。
  async key() {
    const combo = String(args[0] || '').toLowerCase()
    const parts = combo.split('+')
    const name = parts.pop()
    const key = KEYS[name]
    if (!key) throw new Error(`unknown key "${name}" (known: ${Object.keys(KEYS).join(' ')})`)
    const modifiers = (parts.includes('ctrl') ? 2 : 0) | (parts.includes('shift') ? 8 : 0) | (parts.includes('alt') ? 1 : 0)
    const base = { key: key.key, code: key.code, windowsVirtualKeyCode: key.codeNum, nativeVirtualKeyCode: key.codeNum, modifiers }
    const client = await page()
    try {
      // 可打印键带 text，才会让输入框收到字符；Enter 带 \r
      const printable = key.text && modifiers === 0 ? { text: key.text, unmodifiedText: key.text } : {}
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...printable })
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
      console.log(`key: ${combo}`)
    } finally { client.close() }
  },
  // 真实点击：有些状态只能靠点击拿回来（查找条的输入框被页面的选择区抢走焦点之后，再 focus() 是不管用的）
  async click() {
    const x = Number(args[0])
    const y = Number(args[1])
    const client = await page()
    try {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
      console.log(`click: ${x},${y}`)
    } finally { client.close() }
  },
  // 真指针悬停：悬浮导轨这类「左缘 10px 悬停弹入」的件只认真鼠标移动，页面里 JS 派发的 mouseover 不算；
  // click 会顺带按下，验悬停弹入 / 移开收回要用这个。
  async hover() {
    const x = Number(args[0])
    const y = Number(args[1])
    const waitMs = Number(args[2] || 0)
    const client = await page()
    try {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs))
      console.log(`hover: ${x},${y}`)
    } finally { client.close() }
  },
  // 往当前焦点元素里输入一段文字（查找条的输入框是 closed shadow root，页面世界够不着，只能走输入管线）
  async type() {
    const text = String(args[0] ?? '')
    const client = await page()
    try {
      await client.send('Input.insertText', { text })
      console.log(`typed: ${text.length} chars`)
    } finally { client.close() }
  },
  // 模拟把本机文件拖进页面：需要配合 page 命令先在页面上挂监听捕获 dataTransfer.files
  async drag() {
    const x = Number(args[0])
    const y = Number(args[1])
    const files = args.slice(2)
    const data = { items: [], files, dragOperationsMask: 1 }
    const client = await page()
    try {
      for (const type of ['dragEnter', 'dragOver', 'drop']) {
        await client.send('Input.dispatchDragEvent', { type, x, y, data })
      }
      console.log(`drag: ${files.length} file(s) dropped at ${x},${y}`)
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
  console.error('usage: launch [--cold <launcher.ps1>] [--no-url] | status | eval <js> | page <js> | shot <out.png> | key <combo> | click <x> <y> | type <text> | drag <x> <y> <file...> | quit')
  process.exit(2)
}
commands[cmd]().catch((error) => { console.error('ERROR: ' + redact(error.message)); process.exit(1) })
