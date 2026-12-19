#!/usr/bin/env node
// Chrome DevTools Protocol client for the Gaea mobile shell's ArkWeb page (ASCII only).
//
// The shell opens the WebView debugging port in Debug builds only
// (EntryAbility: webview.WebviewController.setWebDebuggingAccess(BuildProfile.DEBUG)).
// Reach it over USB: scripts\mobile-shell-phone.ps1 forward   (hdc fport tcp:9222 -> webview_devtools_remote_<pid>)
// then talk to it with this file:
//
//   node scripts/mobile-shell-cdp.mjs targets
//   node scripts/mobile-shell-cdp.mjs eval '<js expression>'      awaits promises, prints JSON
//   node scripts/mobile-shell-cdp.mjs evalfile <script.js>         the file must be ONE expression, e.g. "(async () => {...})()"
//   node scripts/mobile-shell-cdp.mjs shot <out.png>              page-only screenshot (no native overlays, no keyboard)
//   node scripts/mobile-shell-cdp.mjs reload
//   node scripts/mobile-shell-cdp.mjs nav <url>                   browser-initiated navigation (no page initiator, no cross-site header)
//   node scripts/mobile-shell-cdp.mjs tap <x,y[;x,y...]>          real touch tap at CSS-pixel coordinates
//   node scripts/mobile-shell-cdp.mjs raw <Method> ['{"json":"params"}']
//
// Facts that cost an evening (2026-12-19):
// - the app's pid changes on every cold start -> re-run `forward` first; stale forwards on the
//   same port make every call fail with "fetch failed".
// - after a navigation the old page target id is dead: the WebSocket never opens and never
//   errors. connect() has an 8s timeout and every command a 15s one, so scripts fail fast.
// - resource sizes: performance ResourceTiming transferSize 0 = served from cache.
// - `nav` is the same fetch-site class as the shell's controller.loadUrl. A page-side
//   location.assign to the other base gets 403 from the upstream Sec-Fetch-Site fence.
import { readFileSync, writeFileSync } from 'node:fs'

const PORT = process.env.CDP_PORT || '9222'
const base = `http://127.0.0.1:${PORT}`
const [cmd, arg] = process.argv.slice(2)

async function listTargets() {
  const res = await fetch(`${base}/json`, { signal: AbortSignal.timeout(8000) })
  return await res.json()
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl)
    const pending = new Map()
    let seq = 0
    const timer = setTimeout(() => {
      try { ws.close() } catch {}
      reject(new Error('ws connect timeout (stale target? re-run mobile-shell-phone.ps1 forward): ' + wsUrl.slice(-24)))
    }, 8000)
    ws.onopen = () => {
      clearTimeout(timer)
      resolve({
        send(method, params = {}, timeoutMs = 15000) {
          return new Promise((res, rej) => {
            const id = ++seq
            const t = setTimeout(() => { pending.delete(id); rej(new Error(method + ' timeout')) }, timeoutMs)
            pending.set(id, {
              res: (v) => { clearTimeout(t); res(v) },
              rej: (e) => { clearTimeout(t); rej(e) }
            })
            ws.send(JSON.stringify({ id, method, params }))
          })
        },
        close() { ws.close() }
      })
    }
    ws.onerror = (e) => { clearTimeout(timer); reject(new Error('ws error ' + (e.message || ''))) }
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result)
      }
    }
  })
}

async function main() {
  const targets = await listTargets()
  if (cmd === 'targets') {
    for (const t of targets) console.log(`${t.type} | ${t.title} | ${t.url}`)
    return
  }
  const page = targets.find((t) => t.type === 'page' && t.url !== 'about:blank' && t.webSocketDebuggerUrl)
  if (!page) throw new Error('no page target (is the shell showing a page?)')
  const c = await connect(page.webSocketDebuggerUrl)
  try {
    if (cmd === 'eval' || cmd === 'evalfile') {
      const expression = cmd === 'eval' ? arg : readFileSync(arg, 'utf8')
      const r = await c.send('Runtime.evaluate', {
        expression: `(async () => { try { return { ok: JSON.parse(JSON.stringify(await (${expression}))) } } catch (e) { return { err: String(e && e.stack || e) } } })()`,
        awaitPromise: true, returnByValue: true
      })
      if (r.exceptionDetails) console.log('EXCEPTION ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text))
      else console.log(JSON.stringify(r.result.value, null, 1))
    } else if (cmd === 'shot') {
      const r = await c.send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(arg, Buffer.from(r.data, 'base64'))
      console.log('saved ' + arg)
    } else if (cmd === 'reload') {
      await c.send('Page.reload', { ignoreCache: false })
      console.log('reloaded')
    } else if (cmd === 'nav') {
      await c.send('Page.navigate', { url: arg })
      console.log('navigating ' + arg)
    } else if (cmd === 'raw') {
      // argv: node script raw <Method> <json>  (2026-12-20 fix: this read argv[5], so every
      // parameterised command went out with an empty params object and came back "Invalid parameters")
      const params = process.argv[4] ? JSON.parse(process.argv[4]) : {}
      const r = await c.send(arg, params, 20000)
      console.log(JSON.stringify(r))
    } else if (cmd === 'tap') {
      // Real touch tap at CSS-pixel coordinates: "x,y" (several: "x,y;x,y"). The page sees the
      // full touch -> pointer -> click pipeline; element.click() skips pointerdown and hit testing.
      for (const pair of String(arg || '').split(';')) {
        const [x, y] = pair.split(',').map(Number)
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('tap wants x,y in CSS pixels')
        await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await new Promise((resolve) => setTimeout(resolve, 60))
        await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await new Promise((resolve) => setTimeout(resolve, 350))
      }
      console.log('tapped ' + arg)
    } else if (!cmd || cmd === 'help') {
      console.log('usage: targets | eval <expr> | evalfile <file> | shot <out.png> | reload | nav <url> | tap x,y | raw <Method> [json]')
    } else {
      throw new Error('unknown command ' + cmd)
    }
  } finally {
    c.close()
  }
}

main().catch((e) => { console.error('FAIL ' + e.message); process.exit(1) })
