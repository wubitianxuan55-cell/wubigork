// 宿主自检前端半边的单测：钉住「阶段顺序 + 沙箱请求次序 + 回执都打到诊断口」这条
// 宿主侧取信任闸快照所依赖的约定。真机结论以 /sidebar-host-probe 的输出为准，这里
// 只保证探针自己没写歪（阶段尾部请求错位 = 宿主快照张冠李戴）。
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { htmlPath, mountSidebarHostProbe, runSidebarHostProbe, type ProbeCheck } from './hostProbe'

const SESSION = '__sidebar_probe__'
const DIR = 'C:\\Users\\probe\\AppData\\Local\\Temp\\gaea-sidebar-probe-1'
const WS = 'ws://127.0.0.1:4321'
// 令牌是 HMAC 截 12 字节的 base64url，恒 16 字符（页面侧正则钉的就是这个长度）。
const TOKEN = 'AbCdEf0123456789'
// jsdom 的 location.origin 不是 wails.localhost：带令牌的地址跟着页面 origin 拼。
const TOKENIZED = `${location.origin}/sidebar/html/${SESSION}.${TOKEN}/${htmlPath(DIR)}/page.html`
const EDITOR = 'console.log("editor chunk");\n'
const EDITOR_SHA = createHash('sha256').update(EDITOR).digest('hex')
const TERMINAL = 'terminal'
const SIZES: Record<string, number> = { editor: Buffer.byteLength(EDITOR), [TERMINAL]: TERMINAL.length }
const REPORT = 'http://127.0.0.1:18123/sidebar-host-probe/report'

interface Call {
  path: string
  method: string
  init: RequestInit | undefined
}

const calls: Call[] = []
const sandboxCalls: Array<{ method: string; path: string }> = []
const reports: Array<{ id: string; stage: string; checks: ProbeCheck[] }> = []

function where(url: string): string {
  // 页面内的请求是相对地址，统一按壳页面的 origin 解析。
  const parsed = new URL(url, 'http://wails.localhost')
  return parsed.pathname + parsed.search
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}

function forbidden(): Response {
  return new Response(JSON.stringify({ ok: false, error: { code: 'forbidden', message: 'forbidden' } }), {
    status: 403,
    headers: { 'content-type': 'application/json' },
  })
}

let failNext: string | undefined
// 假宿主看不看得到 Sec-Fetch-Site：false = 生产壳形状（不透传，不带 Referer 的同源
// GET 失败关闭回 403）；true = 会透传的传输（凭 same-origin 放行回 200）。
let bareVouched: boolean

function installFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const path = where(url)
      const method = init?.method ?? 'GET'
      if (url.startsWith(REPORT)) {
        reports.push(JSON.parse(String(init?.body)))
        return new Response(null, { status: 204 })
      }
      calls.push({ path, method, init })
      if (failNext !== undefined && path.includes(failNext)) {
        failNext = undefined
        throw new TypeError('Failed to fetch')
      }
      if (method === 'POST' && path.startsWith('/sidebar/api/')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        switch (path.slice('/sidebar/api/'.length)) {
          case 'session.cwd':
            if (String(body.sessionId) === '__sidebar_probe_unregistered__') return forbidden()
            return json({ ok: true, value: { sessionId: body.sessionId, cwd: DIR } })
          case 'fs.tree':
            return json({ ok: true, value: { path: body.path, entries: [{ name: 'a.txt' }, { name: '中文 名.txt' }], truncated: false } })
          case 'fs.read':
            if (String(body.path ?? '').startsWith('..')) return forbidden()
            return json({ ok: true, value: { kind: 'text', content: '草稿\r\n第二行' } })
        }
      }
      if (method === 'POST' && path.startsWith('/sidebar/write?')) return json({ ok: true, value: { ok: true, mtimeMs: 1 } })
      if (path.startsWith('/sidebar/file?')) {
        if (new Headers(init?.headers).has('range')) return new Response('0123', { status: 206 })
        if (init?.referrerPolicy === 'no-referrer' && !bareVouched) {
          return new Response(JSON.stringify({ ok: false, error: { code: 'forbidden', message: 'forbidden' } }), { status: 403 })
        }
        return new Response('0123456789abcdef', { status: 200 })
      }
      if (path.startsWith('/sidebar/html/')) {
        return {
          status: 200,
          url: TOKENIZED,
          text: async () => '<p id="t">hello</p><script src="./app.js"></script>',
        } as unknown as Response
      }
      if (method === 'HEAD') {
        const name = /\/sidebar\/bundle\/([a-z]+)\.js/.exec(path)?.[1] ?? ''
        return new Response(null, { status: 200, headers: { 'content-length': String(SIZES[name]), etag: '"abc123"' } })
      }
      if (path === '/sidebar/bundle/editor.js') return new Response(EDITOR)
      if (path === '/sidebar/bundle/nope.js') return new Response('', { status: 404 })
      if (path === '/vendor/dsh-better-sidebar/lib/client.js') {
        return new Response('x'.repeat(1_200_000), { headers: { 'content-type': 'text/javascript' } })
      }
      throw new Error(`未预期的请求 ${method} ${path}`)
    }),
  )
}

/** jsdom 不执行 srcdoc：换成真 iframe 元素 + 实例级 srcdoc setter，按 spec 字面量
 * 把沙箱文档的请求照发（走同一个 fetch 桩），再像真沙箱那样回话。 */
function installFakeSandbox(): void {
  const create = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const element = create(tag as keyof HTMLElementTagNameMap)
    if (tag.toLowerCase() !== 'iframe') return element
    Object.defineProperty(element, 'srcdoc', {
      set(html: string) {
        const match = /const spec = (\{.*?\});/s.exec(String(html))
        if (match === null) throw new Error('srcdoc 里找不到 spec 字面量')
        const spec = JSON.parse(match[1]) as { url: string; method: string; body: string | null }
        sandboxCalls.push({ method: spec.method, path: where(spec.url) })
        void fetch(spec.url, { method: spec.method, body: spec.body ?? undefined })
          .catch(() => {})
          .then(() => window.postMessage({ __sidebarHostProbe: true }, '*'))
      },
      get: () => '',
    })
    return element
  }) as typeof document.createElement)
}

class FakeSocket {
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(readonly url: string) {
    // 只有 fs-watch 缺 sessionId 才被服务端关；agent-opens 本来就不带。
    if (url.includes('/fs-watch') && !url.includes('sessionId=')) {
      setTimeout(() => this.onclose?.({ code: 1008, reason: 'sessionId is required' }), 0)
      return
    }
    setTimeout(() => this.onopen?.(), 0)
  }

  send(frame: string): void {
    const parsed = JSON.parse(frame) as { op: string; path: string }
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ dir: parsed.path, ok: true }) }), 0)
  }

  close(): void {
    setTimeout(() => this.onclose?.({ code: 1000, reason: '' }), 0)
  }
}

const JOB = {
  id: 'sp-1',
  sessionId: SESSION,
  dir: DIR,
  wsBaseUrl: WS,
  chunks: {
    editor: { size: Buffer.byteLength(EDITOR), sha256: EDITOR_SHA },
    [TERMINAL]: { size: TERMINAL.length, sha256: 'terminal-sha' },
  },
}

beforeEach(() => {
  calls.length = 0
  sandboxCalls.length = 0
  reports.length = 0
  failNext = undefined
  bareVouched = false
  installFetch()
  installFakeSandbox()
  vi.stubGlobal('WebSocket', FakeSocket)
  Object.assign(window, {
    go: { app: { OfficeB: { GaeaSidebarHostInfo: async () => ({ wsBaseUrl: WS }) } } },
    __sidebarHostProbeMounted: undefined,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('sidebar 宿主自检（前端半边）', () => {
  it('htmlPath 按上游口径逐段编码，盘符段保留', () => {
    expect(htmlPath('C:\\a b\\中文\\page.html')).toBe('C%3A/a%20b/%E4%B8%AD%E6%96%87/page.html')
    expect(htmlPath('/home/probe/x.html')).toBe('home/probe/x.html')
  })

  it('按阶段顺序回执，清单全绿，沙箱请求次序符合宿主取快照的约定', async () => {
    await runSidebarHostProbe(JOB)

    expect(reports.map((report) => report.stage)).toEqual(['api', 'fence', 'html', 'assets', 'ws', 'done'])
    expect(reports.every((report) => report.id === 'sp-1')).toBe(true)
    const failed = reports.flatMap((report) => report.checks).filter((check) => !check.ok)
    expect(failed.map((check) => `${check.name} → ${check.detail}`)).toEqual([])

    // fence 段：一条不带 Referer 的同源 GET，随后沙箱 POST。
    const bare = calls.filter((call) => call.path.startsWith('/sidebar/file?') && call.init?.referrerPolicy === 'no-referrer')
    expect(bare).toHaveLength(1)
    // html 段：沙箱依次取带令牌的页面、带令牌的相对脚本、不带令牌的地址。
    expect(sandboxCalls).toEqual([
      { method: 'POST', path: '/sidebar/api/session.cwd' },
      { method: 'GET', path: where(TOKENIZED) },
      { method: 'GET', path: where(TOKENIZED).replace('page.html', 'app.js') },
      { method: 'GET', path: `/sidebar/html/${SESSION}/${htmlPath(DIR)}/page.html` },
    ])
  })

  it('某阶段抛错只记一条失败断言，后续阶段照常回执', async () => {
    failNext = '/sidebar/api/fs.tree'
    await runSidebarHostProbe(JOB)

    expect(reports.map((report) => report.stage)).toEqual(['api', 'fence', 'html', 'assets', 'ws', 'done'])
    const api = reports[0]?.checks ?? []
    expect(api.map((check) => check.name)).toEqual([
      'api: 同源 POST 的 JSON 体被读到（session.cwd 回登记的会话根）',
      'workspace: 未登记会话即使自带 cwd 提示也被拒绝',
      'workspace: 词法越根路径回 403',
      'api: 阶段执行抛错',
    ])
    expect(api[3]?.ok).toBe(false)
    expect(api[3]?.detail).toContain('Failed to fetch')
    expect(reports.slice(1, -1).flatMap((report) => report.checks).every((check) => check.ok)).toBe(true)
  })

  it('不带 Referer 的同源 GET：生产壳形状回 403（失败关闭），会透传 Sec-Fetch-Site 的传输回 200，都算过', async () => {
    await runSidebarHostProbe(JOB)
    const failClosed = reports[1]?.checks ?? []
    expect(failClosed.map((check) => check.ok)).toEqual([true, true, true])
    expect(failClosed[1]?.detail).toBe('status=403')

    reports.length = 0
    calls.length = 0
    sandboxCalls.length = 0
    bareVouched = true
    await runSidebarHostProbe(JOB)
    const vouched = reports[1]?.checks ?? []
    expect(vouched.map((check) => check.ok)).toEqual([true, true, true])
    expect(vouched[1]?.detail).toBe('status=200')
  })

  it('挂载幂等：只订阅一次，形状不符的事件被忽略', () => {
    let handler: ((data: unknown) => void) | undefined
    const eventsOn = vi.fn((name: string, fn: (data: unknown) => void) => {
      if (name === 'sidebar:host-probe') handler = fn
      return vi.fn()
    })
    Object.assign(window, { runtime: { EventsOn: eventsOn } })

    mountSidebarHostProbe()
    mountSidebarHostProbe()
    expect(eventsOn).toHaveBeenCalledTimes(1)

    handler?.({ nope: true })
    handler?.('not a job')
    expect(calls).toHaveLength(0)
    expect(reports).toHaveLength(0)
  })
})
