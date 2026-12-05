// 宿主路由（/sidebar/*）的真壳自检——前端半边。诊断口 GET /sidebar-host-probe 发来
// sidebar:host-probe 事件后，在真实 WebView2 页面里按阶段跑一遍传输清单，每段
// POST 回诊断口（no-cors 简单请求；等回执落地再跑下一段，宿主好逐段取信任闸快照）。
// 清单覆盖的都是单测的 httptest 覆盖不到的假设：Wails 资产服务收不收 POST 体、
// 整段缓冲的大响应逐字节无损吗、回环 WebSocket 页面连不连得上、HTML 预览令牌
// 能否带沙箱文档取到相对资源。信任闸本身的判定（沙箱请求被拒没有、靠的是不是
// Sec-Fetch-Site）在 Go 侧按快照断言——沙箱 iframe 的响应是 opaque 的，页面读不到。
// 根 App 挂载一次；无 Wails runtime（纯浏览器/测试）时静默跳过。
import { app } from '../lib/bridge'

interface ProbeChunk {
  size: number
  sha256: string
}

interface ProbeJob {
  id: string
  sessionId: string
  dir: string
  wsBaseUrl: string
  chunks: Record<string, ProbeChunk>
}

export interface ProbeCheck {
  name: string
  ok: boolean
  detail?: string
}

interface Sample {
  status: number
  text: string
}

type Sink = (item: ProbeCheck) => void

/** 诊断口固定在 127.0.0.1:18123（internal/app/app.go debugServerPort）。 */
const REPORT_URL = 'http://127.0.0.1:18123/sidebar-host-probe/report'
const SANDBOX_MARK = '__sidebarHostProbe'

function check(name: string, ok: boolean, detail?: string): ProbeCheck {
  return detail === undefined ? { name, ok } : { name, ok, detail }
}

function samePath(left: unknown, right: string): boolean {
  return typeof left === 'string' && left.replace(/\\/g, '/').toLowerCase() === right.replace(/\\/g, '/').toLowerCase()
}

/** htmlPath 是上游 encodeHtmlUrl 的路径部分：按分隔符切开逐段编码（Windows 盘符段保留）。 */
export function htmlPath(absolute: string): string {
  return absolute
    .split(/[\\/]/)
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/')
}

async function call(method: string, body: unknown): Promise<Sample> {
  const response = await fetch(`/sidebar/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: response.status, text: await response.text() }
}

function valueOf(sample: Sample): Record<string, unknown> {
  if (sample.status !== 200) return {}
  try {
    return (JSON.parse(sample.text).value ?? {}) as Record<string, unknown>
  } catch {
    return {}
  }
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** 让沙箱 iframe（opaque origin：Sec-Fetch-Site 恒 cross-site、无 Referer）发一次请求，
 * 等它回话。响应读不到（opaque），被闸拒了没有由宿主快照判定。 */
function sandboxRequest(url: string, init: { method: 'GET' | 'POST'; body?: string }): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe')
    iframe.setAttribute('sandbox', 'allow-scripts')
    iframe.style.display = 'none'
    // spec 以字面量进 <script>：先把 < 转成 \u003c，杜绝 </script> 提前断章。
    const spec = JSON.stringify({ url, method: init.method, body: init.body ?? null }).replace(/</g, '\\u003c')
    iframe.srcdoc = `<script>(async () => {
      const spec = ${spec};
      try {
        await fetch(spec.url, {
          method: spec.method,
          body: spec.body === null ? undefined : spec.body,
          headers: spec.body === null ? undefined : { 'content-type': 'text/plain' },
        });
        parent.postMessage({ ${SANDBOX_MARK}: true }, '*');
      } catch (error) {
        parent.postMessage({ ${SANDBOX_MARK}: true, error: String(error) }, '*');
      }
    })();</script>`
    let timer = 0
    const finish = (error?: string) => {
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      iframe.remove()
      if (error === undefined) resolve()
      else reject(new Error(`沙箱 iframe 请求没跑起来：${error}`))
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === 'object' && (event.data as Record<string, unknown>)[SANDBOX_MARK]) finish()
    }
    window.addEventListener('message', onMessage)
    timer = window.setTimeout(() => finish('5 秒未回话'), 5000)
    document.body.appendChild(iframe)
  })
}

function openSocket(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const fail = (message: string) => {
      window.clearTimeout(timer)
      socket.close()
      reject(new Error(`${message}（${url}）`))
    }
    const timer = window.setTimeout(() => fail('5 秒没连上'), 5000)
    socket.onopen = () => {
      window.clearTimeout(timer)
      resolve(socket)
    }
    socket.onerror = () => fail('握手出错')
  })
}

async function stageApi(job: ProbeJob, add: Sink): Promise<void> {
  const cwd = valueOf(await call('session.cwd', { sessionId: job.sessionId }))
  add(check('api: 同源 POST 的 JSON 体被读到（session.cwd 回登记的会话根）', samePath(cwd.cwd, job.dir), `cwd=${String(cwd.cwd)}`))
  const unregistered = await call('session.cwd', {
    sessionId: '__sidebar_probe_unregistered__',
    cwd: job.dir,
  })
  add(
    check(
      'workspace: 未登记会话即使自带 cwd 提示也被拒绝',
      unregistered.status === 403 && unregistered.text.includes('"forbidden"'),
      `status=${unregistered.status}`,
    ),
  )
  const escaped = await call('fs.read', {
    sessionId: job.sessionId,
    path: '..\\sidebar-probe-escape.txt',
  })
  add(
    check(
      'workspace: 词法越根路径回 403',
      escaped.status === 403 && escaped.text.includes('"forbidden"'),
      `status=${escaped.status}`,
    ),
  )

  const tree = await call('fs.tree', { sessionId: job.sessionId, path: job.dir, exclude: ['*.log'] })
  const names = ((valueOf(tree).entries ?? []) as Array<{ name: string }>).map((entry) => entry.name)
  add(
    check(
      'api: 请求体里的排除模式生效（fs.tree 滤掉 *.log，中文带空格名在列）',
      names.includes('a.txt') && names.includes('中文 名.txt') && !names.includes('b.log'),
      tree.status === 200 ? `entries=${names.join(' | ')}` : `status=${tree.status} ${tree.text.slice(0, 200)}`,
    ),
  )

  const draft = `${job.dir}\\draft.txt`
  const query = `sessionId=${encodeURIComponent(job.sessionId)}&path=${encodeURIComponent(draft)}`
  const written = await fetch(`/sidebar/write?${query}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: '草稿\r\n第二行',
  })
  const read = await call('fs.read', { sessionId: job.sessionId, path: draft })
  const content = valueOf(read).content
  add(
    check(
      'api: 原始路由 /sidebar/write 落盘后 fs.read 读回一致（含中文与 CRLF）',
      written.status === 200 && content === '草稿\r\n第二行',
      `write=${written.status} read=${read.status} content=${JSON.stringify(content ?? read.text.slice(0, 120))}`,
    ),
  )
}

async function stageFence(job: ProbeJob, add: Sink): Promise<void> {
  const query = `sessionId=${encodeURIComponent(job.sessionId)}&path=${encodeURIComponent(`${job.dir}\\a.txt`)}`
  const ranged = await fetch(`/sidebar/file?${query}`, { headers: { Range: 'bytes=0-3' } })
  add(
    check(
      'fence: /sidebar/file 的 Range 请求回 206 且正好 4 字节',
      ranged.status === 206 && (await ranged.text()) === '0123',
      `status=${ranged.status} content-range=${ranged.headers.get('content-range')}`,
    ),
  )
  // 同源 GET、主动不带 Referer（GET 本就不带 Origin）：这条请求没有任何可供回退分支
  // 判信任的信号。会透传 Fetch Metadata 的传输上，宿主凭 Sec-Fetch-Site: same-origin
  // 放行（读到文件）；不透传的传输上（生产壳的 Wails 资源服务）必须失败关闭（403）。
  // 两种都对，是哪一种由宿主按快照断言。本段最后两条请求固定为「这条 GET」
  // 「沙箱 POST」，宿主按此序取快照。
  const bare = await fetch(`/sidebar/file?${query}`, { referrerPolicy: 'no-referrer' })
  const bareBody = bare.status === 200 ? await bare.text() : ''
  add(
    check(
      'fence: 不带 Referer 的同源 GET——宿主看得到 Sec-Fetch-Site 就读到文件，看不到就 403（失败关闭）',
      bare.status === 403 || (bare.status === 200 && bareBody === '0123456789abcdef'),
      `status=${bare.status}`,
    ),
  )

  await sandboxRequest(`${location.origin}/sidebar/api/session.cwd`, {
    method: 'POST',
    body: JSON.stringify({ sessionId: job.sessionId }),
  })
  add(check('fence: 沙箱 iframe 的 POST 已发出（被闸拒与否看宿主快照）', true))
}

async function stageHtml(job: ProbeJob, add: Sink): Promise<void> {
  const pagePath = `/sidebar/html/${job.sessionId}/${htmlPath(job.dir)}/page.html`
  const first = await fetch(pagePath, { redirect: 'follow' })
  const body = await first.text()
  // 令牌 = HMAC-SHA256 截 12 字节的 base64url（internal/gaea/sidebarhost/host.go
  // previewToken），恒 16 字符。
  const tokenPattern = new RegExp(`^${location.origin}/sidebar/html/${job.sessionId}\\.[A-Za-z0-9_-]{16}/`)
  add(
    check(
      'html: 同源首次加载 302 到带令牌的地址，取回预览页',
      first.status === 200 && tokenPattern.test(first.url) && body.includes('./app.js'),
      `status=${first.status} url=${first.url.slice(0, 200)}`,
    ),
  )
  // 本段最后三条固定为：沙箱取带令牌的页面、带令牌的相对脚本、不带令牌的地址。
  await sandboxRequest(first.url, { method: 'GET' })
  await sandboxRequest(first.url.slice(0, first.url.lastIndexOf('/') + 1) + 'app.js', { method: 'GET' })
  add(check('html: 沙箱 iframe 取带令牌的页面与相对脚本的请求已发出（放行与否看宿主快照）', true))
  await sandboxRequest(`${location.origin}${pagePath}`, { method: 'GET' })
  add(check('html: 沙箱 iframe 取不带令牌的地址的请求已发出（应被闸拒）', true))
}

async function stageAssets(job: ProbeJob, add: Sink): Promise<void> {
  for (const [name, digest] of Object.entries(job.chunks)) {
    const head = await fetch(`/sidebar/bundle/${name}.js`, { method: 'HEAD' })
    const length = Number(head.headers.get('content-length'))
    add(
      check(
        `bundle: ${name}.js 的 HEAD 回体积与 ETag`,
        head.status === 200 && length === digest.size && head.headers.get('etag') !== null,
        `status=${head.status} length=${length} want=${digest.size} etag=${head.headers.get('etag')}`,
      ),
    )
  }
  const editor = job.chunks.editor
  if (editor !== undefined) {
    const response = await fetch('/sidebar/bundle/editor.js')
    const bytes = await response.arrayBuffer()
    const sha = await sha256Hex(bytes)
    add(
      check(
        'bundle: 最大懒块 editor.js 经资产服务取回逐字节一致（SHA-256）',
        response.status === 200 && bytes.byteLength === editor.size && sha === editor.sha256,
        `status=${response.status} bytes=${bytes.byteLength} sha256=${sha.slice(0, 16)}…`,
      ),
    )
  }
  const missing = await fetch('/sidebar/bundle/nope.js')
  add(check('bundle: 未登记的懒块名 404', missing.status === 404, `status=${missing.status}`))

  const plugin = await fetch('/vendor/dsh-better-sidebar/lib/client.js')
  const pluginBytes = (await plugin.arrayBuffer()).byteLength
  add(
    check(
      'plugin: 官方产物 client.js 随包可取（静态资产链）',
      plugin.status === 200 && pluginBytes > 1_000_000,
      `status=${plugin.status} bytes=${pluginBytes} type=${plugin.headers.get('content-type')}`,
    ),
  )
}

async function stageWs(job: ProbeJob, add: Sink): Promise<void> {
  const info = await app.GaeaSidebarHostInfo()
  add(
    check(
      'ws: 绑定 GaeaSidebarHostInfo 给出回环地址且与宿主一致',
      info?.wsBaseUrl !== undefined && info.wsBaseUrl !== '' && info.wsBaseUrl === job.wsBaseUrl,
      `binding=${info?.wsBaseUrl} host=${job.wsBaseUrl}`,
    ),
  )
  if (job.wsBaseUrl === '') return

  const agent = await openSocket(`${job.wsBaseUrl}/sidebar/ws/agent-opens`)
  agent.close()
  add(check('ws: 页面连得上回环 agent-opens（Origin 白名单放行）', true))

  const watch = await openSocket(`${job.wsBaseUrl}/sidebar/ws/fs-watch?sessionId=${encodeURIComponent(job.sessionId)}`)
  const frame = await new Promise<string | null>((resolve) => {
    watch.onmessage = (event) => resolve(String(event.data))
    watch.send(JSON.stringify({ op: 'watch', path: job.dir }))
    window.setTimeout(() => resolve(null), 4000)
  })
  watch.close()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = JSON.parse(frame ?? '{}') as Record<string, unknown>
  } catch {
    parsed = {}
  }
  add(check('ws: fs-watch 的 watch 帧回 {dir, ok}', parsed.ok === true && samePath(parsed.dir, job.dir), `frame=${frame ?? '（4 秒无帧）'}`))

  const closed = await new Promise<{ code: number; reason: string }>((resolve) => {
    const socket = new WebSocket(`${job.wsBaseUrl}/sidebar/ws/fs-watch`)
    socket.onclose = (event) => resolve({ code: event.code, reason: event.reason })
    socket.onerror = () => {}
    window.setTimeout(() => {
      socket.close()
      resolve({ code: -1, reason: '4 秒未被关闭' })
    }, 4000)
  })
  add(check('ws: fs-watch 缺 sessionId 被服务端 1008 关闭', closed.code === 1008, `code=${closed.code} reason=${closed.reason}`))
}

async function report(id: string, stage: string, checks: ProbeCheck[]): Promise<void> {
  await fetch(REPORT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ id, stage, checks }),
  })
}

/** 阶段顺序是宿主侧取快照的依据（fence / html 两段的尾部请求有约定），别调。 */
const STAGES: Array<[string, (job: ProbeJob, add: Sink) => Promise<void>]> = [
  ['api', stageApi],
  ['fence', stageFence],
  ['html', stageHtml],
  ['assets', stageAssets],
  ['ws', stageWs],
]

export async function runSidebarHostProbe(job: ProbeJob): Promise<void> {
  for (const [stage, run] of STAGES) {
    const checks: ProbeCheck[] = []
    // 断言边跑边收集：阶段中途抛错，已完成的断言照样回执。
    const add: Sink = (item) => checks.push(item)
    try {
      await run(job, add)
    } catch (error) {
      add(check(`${stage}: 阶段执行抛错`, false, String((error as Error)?.message ?? error)))
    }
    await report(job.id, stage, checks)
  }
  await report(job.id, 'done', [])
}

declare global {
  interface Window {
    __sidebarHostProbeMounted?: boolean
  }
}

/** 根 App 挂载一次；无 Wails runtime（纯浏览器/测试）时静默跳过。 */
export function mountSidebarHostProbe(): void {
  if (typeof window === 'undefined' || window.__sidebarHostProbeMounted) return
  const rt = (window as unknown as { runtime?: { EventsOn(name: string, fn: (data: unknown) => void): () => void } })
    .runtime
  if (typeof rt?.EventsOn !== 'function') return
  window.__sidebarHostProbeMounted = true
  rt.EventsOn('sidebar:host-probe', (data: unknown) => {
    const job = data as ProbeJob
    if (typeof job?.id !== 'string') return
    void runSidebarHostProbe(job).catch((error: unknown) => {
      // 任何失败都要落到 gaea.log：往外抛只会变成无人接的 rejection，诊断口干等到超时。
      const lfe = app.LogFrontendError
      if (typeof lfe === 'function') {
        void Promise.resolve()
          .then(() => lfe(`sidebar 宿主自检失败：${String((error as Error)?.message ?? error)}`))
          .catch(() => {})
      }
    })
  })
}
