// embed-proc.js — 本地向量 / 精排引擎（llama-server 托管）：按需拉起、空闲自停、失败熔断。
//
// 来历（2026-12-26，用户令「向量与精排改成我们自己按需挂载吧，不再借用 herdsman 了」）：记忆检索与
// 方案语义检索的向量 / 精排此前绑在 Herdsman（8080）——它起落无常（当晚一小时内三次探测两落一起），
// 它不在时记忆检索悄悄退化成纯字面（真实库 26 问 10 空）。现由模型中心自持：两个 llama-server
// 进程（向量 8741、精排 8742；与对话引擎 Llama 8124 同一份二进制），要用时拉起、闲了自停，默认不常驻。
//
// 口径：
//   - 装机：二进制与 Llama 对话引擎共用 llama-server.exe（缺省 C:\AI\gaea-OCR\uocr2-llama\bin，认
//     GAEA_LLAMA_ROOT / GAEA_LLAMA_BIN；GAEA_EMBED_LLAMA_ROOT / GAEA_EMBED_BIN 优先）；模型统一根
//     C:\AI\models（GAEA_EMBED_MODELS 覆写，其次 GAEA_LLAMA_MODELS），每件一个目录。
//   - 按需：ensure(kind, { waitMs }) 是消费方（记忆检索 / 面板检索 / 方案会话开场）的唯一入口——已在跑
//     立即返回；没在跑就拉起并至多等 waitMs；等不及的调用方按「引擎不可用」走字面臂，拉起在后台继续
//     （下一次检索就快了）。同一时刻同一种只拉起一份，并发 ensure 并进同一次。
//   - 熔断：拉起失败（缺件 / 进程退出 / 超时）后 backoffMs 内 ensure 直接回失败——不然引擎起不来时
//     每次检索都要先干等一轮。面板显式「启动」不受熔断限制（用户点了就再试）。
//   - 空闲自停：每 tickMs 读一次引擎自己的 /metrics（llama-server 的 Prometheus 度量——覆盖所有消费方，
//     含 Go 旁车：旁车的请求宿主看不到，引擎看得到）；prompt_tokens_total 不变且无在途 / 排队请求满
//     idleMs 就停。度量读不到（外部实例没开 --metrics）时不下判断、不停。面板显式启动的同样受管。
//   - 与对话引擎不互斥：两件合计约 2 GB，不进 35B 级对话引擎的内存互斥卫。
//   - 进程 detached、生命周期核在 engine-proc.js（幂等 / 就绪等待 / 两级停止）：宿主重启不连坐，
//     重启后它成了「外部实例」，仍能停、仍被空闲策略接管。
//   - 唤醒口（2026-12-26 晚补）：Go 旁车（造价库 / 方案库的语义检索在旁车进程里）没有宿主 RPC 的
//     凭据，叫不醒引擎——引擎空闲自停后，长会话里的旁车检索会一直退回关键词。宿主在本机回环另开
//     一个 TCP 口（WAKE_PORT）：本地进程写一行「wake embed,rerank」就把对应引擎拉起来。无鉴权——
//     回环 + 能做的仅限「把本机引擎叫醒」，与本机任何进程自己起一个进程同一信任级。旁车侧同号常量在
//     sidecar/internal/retrieval/wake.go（回归钉两头一致）。
import { accessSync, constants as fsConstants } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngineProc, tcpUp } from './engine-proc.js'

export const EMBED_PORT = 8741
export const RERANK_PORT = 8742
export const WAKE_PORT = 8740 // 旁车唤醒口（createWakeServer）；0 / null = 不开
export const KINDS = ['embed', 'rerank']
export const IDLE_MS_DEFAULT = 10 * 60 * 1000
export const FAIL_BACKOFF_MS = 5 * 60 * 1000
export const START_WAIT_MS = 120 * 1000
export const ENSURE_WAIT_MS_DEFAULT = 20 * 1000
export const ENGINE_IDS = { embed: 'embed-local', rerank: 'rerank-local' } // 模型中心注册表里的引擎行 id（能力绑定用）
const PROBE_TIMEOUT_MS = 1500
const TICK_MS_DEFAULT = 30 * 1000

export const MODELS_ROOT_DEFAULT = 'C:\\AI\\models'
export const LLAMA_ROOT_DEFAULT = 'C:\\AI\\gaea-OCR\\uocr2-llama'

/**
 * 两种引擎各服一个模型。id = 引擎 --alias = 能力绑定里的 model = 方量表里的模型标签。
 *
 * 模型 = Herdsman 此前给记忆检索供的那一对的原件（2026-12-26 用户令「把 Herdsman 的两个模型拷贝过来，
 * 我们自己接管」）：两份 Q4_K_M GGUF 从 C:/ProgramData/herdsman/models 拷到 C:/AI/models，模型 id 不变
 * （bge-m3 / bge-reranker-v2-m3），记忆插件 2026-12-16 标定的阈值照用。同批对测过 Qwen3-Embedding /
 * Qwen3-Reranker（0.6B / 4B）、Nemotron-3.5-Embed-8B、zoowork-instinct-reranker-4b：向量打平、精排 bge
 * 既最快又最好，试测件已全删。经过见 docs/gaea-memory-plugin-2026-12-16.md「检索引擎自持」节。
 *   ctx   向量：一次补向量请求 16 条 × 1500 字（约 1.8 万 token）要装得下，BERT 类无 KV 缓存，给 32768；
 *         精排：查询 + 单篇至多约 1400 token，8192 够用。
 *   ubatch 物理批 4096：向量化一批一条槽，兼顾吞吐与计算缓冲内存。
 */
export const LOCAL_MODELS = {
  embed: { id: 'bge-m3', label: 'BGE-M3 向量', dir: 'bge-m3', file: 'bge-m3-Q4_K_M.gguf', mode: '--embedding', pooling: 'cls', ctx: 32768, ubatch: 4096, dim: 1024 },
  rerank: { id: 'bge-reranker-v2-m3', label: 'BGE 精排', dir: 'bge-reranker-v2-m3', file: 'bge-reranker-v2-m3-Q4_K_M.gguf', mode: '--rerank', pooling: 'rank', ctx: 8192, ubatch: 4096 },
}

/** 注册表里的两行（engines.js 种子从这里取，模型 id 与别名同源）。 */
export function localEngineSeeds() {
  return {
    [ENGINE_IDS.embed]: {
      baseUrl: `http://127.0.0.1:${EMBED_PORT}/v1`, defaultModel: LOCAL_MODELS.embed.id,
      models: [{ id: LOCAL_MODELS.embed.id, kind: 'embedding', name: LOCAL_MODELS.embed.label }],
    },
    [ENGINE_IDS.rerank]: {
      baseUrl: `http://127.0.0.1:${RERANK_PORT}/v1`, defaultModel: LOCAL_MODELS.rerank.id,
      models: [{ id: LOCAL_MODELS.rerank.id, kind: 'rerank', name: LOCAL_MODELS.rerank.label }],
    },
  }
}

/**
 * 唤醒口的请求行解析（纯函数，测试直接调）：「wake embed」「wake embed,rerank」；认不出返回 null。
 * @param {string} line - 一行请求（不含换行）。
 */
export function parseWakeLine(line) {
  const m = /^\s*wake\s+([a-z,\s]+)$/i.exec(String(line || ''))
  if (!m) return null
  const kinds = [...new Set(m[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))]
  return kinds.length && kinds.every((k) => KINDS.includes(k)) ? kinds : null
}

/**
 * 旁车唤醒口：回环上的一个行协议 TCP 服务，一行「wake <kind[,kind]>」回一行并处理：
 *   OK     受理（已在跑，或正在后台拉起——旁车按自己的预算等就绪）
 *   LATER  熔断中（引擎刚起不来，backoffMs 内不再试）——旁车不必干等
 *   FAIL   起不来（缺件等）——同上
 *   ERR bad-request  认不出的请求行
 * 端口被占（上一个宿主代的口还没释放 / 被别的程序占了）时 resolve 成 port=0 的空壳：功能降级为
 * 「旁车叫不醒」，不影响引擎本身。
 * @param {(kind: string, opts: object) => Promise<object>} ensure - ensure(kind, { waitMs: 0 })。
 * @param {object} [o]
 * @param {number} [o.port] 监听端口（0 = 不开；测试传已挑好的空闲端口）。
 * @param {Console} [o.log]
 * @returns {Promise<{ port: number, close: () => Promise<void> }>}
 */
export function createWakeServer({ ensure, port = WAKE_PORT, log = console } = {}) {
  if (!port || port <= 0) return Promise.resolve({ port: 0, close: async () => {} })
  return new Promise((resolve) => {
    const sockets = new Set()
    const server = createServer((socket) => {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
      socket.on('error', () => {})
      socket.setTimeout(5000, () => socket.destroy()) // 只写半行就断的连接不许挂着
      let buf = ''
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8')
        const nl = buf.indexOf('\n')
        if (nl < 0) {
          if (Buffer.byteLength(buf) > 256) socket.end('ERR bad-request\n')
          return
        }
        const line = buf.slice(0, nl)
        buf = ''
        const kinds = parseWakeLine(line)
        if (!kinds) {
          socket.end('ERR bad-request\n')
          return
        }
        Promise.all(kinds.map((kind) => ensure(kind, { waitMs: 0 }).catch((e) => ({ ok: false, reason: 'error', error: message(e) }))))
          .then((results) => {
            const refused = results.filter((r) => !r.ok && r.reason !== 'starting')
            const reply = !refused.length ? 'OK' : refused.some((r) => r.breaker) ? 'LATER' : 'FAIL'
            if (socket.writable) socket.end(`${reply}\n`)
          })
          .catch((e) => {
            log.warn?.(`[gaea-modelcenter] 唤醒口处理出错：${message(e)}`)
            if (socket.writable) socket.end('FAIL\n')
          })
      })
    })
    server.on('error', (err) => {
      log.warn?.(`[gaea-modelcenter] 向量 / 精排唤醒口 ${port} 没开起来（旁车将无法主动唤醒引擎）：${message(err)}`)
      resolve({ port: 0, close: async () => {} })
    })
    server.listen(port, '127.0.0.1', () => {
      resolve({ port, close: () => new Promise((done) => { for (const s of sockets) s.destroy(); server.close(() => done()) }) })
    })
  })
}

function exists(file) {
  if (!file) return false
  try {
    accessSync(file, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

/** 唤醒口端口：显式参数 > 环境变量 GAEA_EMBED_WAKE_PORT（0 = 不开；测试与多实例用）> 缺省 WAKE_PORT。 */
function wakePortOf(explicit, env) {
  if (explicit !== undefined && explicit !== null) return Number(explicit) || 0
  const raw = String(env.GAEA_EMBED_WAKE_PORT ?? '').trim()
  if (raw !== '') return Number(raw) || 0
  return WAKE_PORT
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const message = (e) => String((e && e.message) || e)

export const logFileOf = (kind) => join(tmpdir(), 'gaea-voice-v2', `llama-${kind}-server.exe.log`)

/**
 * 装机解析（纯函数，测试直接调）：二进制、模型 GGUF 与它们在不在。
 * @param kind - 'embed' | 'rerank'
 * @param env - 环境变量（覆写优先）。
 * @param o - { modelsRoot, llamaRoot } 测试用的缺省根。
 */
export function resolveInstall(kind, env = process.env, { modelsRoot, llamaRoot } = {}) {
  const spec = LOCAL_MODELS[kind]
  const root = String(env.GAEA_EMBED_LLAMA_ROOT || env.GAEA_LLAMA_ROOT || '').trim() || llamaRoot || LLAMA_ROOT_DEFAULT
  const binDir = join(root, 'bin')
  const bin = String(env.GAEA_EMBED_BIN || env.GAEA_LLAMA_BIN || '').trim() || join(binDir, 'llama-server.exe')
  const mRoot = String(env.GAEA_EMBED_MODELS || env.GAEA_LLAMA_MODELS || '').trim() || modelsRoot || MODELS_ROOT_DEFAULT
  const model = join(mRoot, spec.dir, spec.file)
  return { kind, id: spec.id, label: spec.label, root, binDir, bin, binExists: exists(bin), model, modelExists: exists(model), log: logFileOf(kind) }
}

/**
 * 启动计划（纯函数，测试直接调）：只监听回环、单槽、带度量端点（空闲自停靠它）。缺件给原因不拉起。
 * @param kind - 'embed' | 'rerank'
 * @param paths - resolveInstall 的返回。
 * @param port - 监听端口。
 */
export function buildCommand(kind, paths, port) {
  const spec = LOCAL_MODELS[kind]
  if (!paths.binExists) return { problem: { reason: 'bin-not-found', error: `llama-server.exe 缺失（${paths.bin}）` }, paths }
  if (!paths.modelExists) return { problem: { reason: 'model-not-found', error: `${spec.label} 的 GGUF 缺失（${paths.model}）` }, paths }
  const args = [
    '-m', paths.model, spec.mode, '--pooling', spec.pooling,
    '--host', '127.0.0.1', '--port', String(port), '-ngl', '99',
    '-c', String(spec.ctx), '-np', '1', '-b', String(spec.ubatch), '-ub', String(spec.ubatch),
    '--alias', spec.id, '--metrics',
  ]
  return { program: paths.bin, args, cwd: join(paths.root, 'bin'), paths }
}

/** llama-server 的 /metrics 文本里空闲判定要的三个量；一行都认不出返回 null（不下判断）。 */
export function parseMetrics(text) {
  let seen = false
  const out = { promptTokens: 0, processing: 0, deferred: 0 }
  for (const raw of String(text || '').split('\n')) {
    const m = /^llamacpp:(prompt_tokens_total|requests_processing|requests_deferred)(?:\{[^}]*\})?\s+(\S+)/.exec(raw.trim())
    if (!m) continue
    const v = Number(m[2])
    if (!Number.isFinite(v)) continue
    seen = true
    if (m[1] === 'prompt_tokens_total') out.promptTokens = v
    else if (m[1] === 'requests_processing') out.processing = v
    else out.deferred = v
  }
  return seen ? out : null
}

/**
 * 建两个本地引擎的托管实例与「按需」调度。
 * @param {object} [o]
 * @param {Record<string, string>} [o.env]
 * @param {{ embed?: number, rerank?: number }} [o.ports] 测试用临时端口
 * @param {number} [o.idleMs] 空闲多久自停
 * @param {number} [o.tickMs] 空闲巡检间隔
 * @param {typeof fetch} [o.fetchImpl]
 * @param {RegExp} [o.processName] 登记进程的进程名（测试用假引擎时换）
 * @param {(plan: object) => { program: string, args: string[], cwd?: string }} [o.launch] 把启动计划换成
 *   可执行形态（测试用假引擎：node 脚本）；缺省原样
 * @param {number|null} [o.wakePort] 旁车唤醒口（openWake 时监听；null / 0 = 不开）。
 * @param {Console} [o.log]
 */
export function createEmbedEngines(o = {}) {
  const {
    env = process.env, ports = {}, idleMs = IDLE_MS_DEFAULT, tickMs = TICK_MS_DEFAULT, fetchImpl = globalThis.fetch,
    processName = /llama-server\.exe/i, launch = (plan) => plan, log = console,
    startWaitMs = START_WAIT_MS, backoffMs = FAIL_BACKOFF_MS, pollMs = 1000, wakePort,
  } = o
  const wake = { port: wakePortOf(wakePort, env) }
  // 端口：显式参数 > 环境变量（GAEA_EMBED_PORT / GAEA_RERANK_PORT，测试与多实例用）> 缺省
  const portOf = (kind) => {
    const given = kind === 'embed' ? ports.embed : ports.rerank
    if (given !== undefined && given !== null) return given
    const fromEnv = Number(env[kind === 'embed' ? 'GAEA_EMBED_PORT' : 'GAEA_RERANK_PORT']) || 0
    return fromEnv || (kind === 'embed' ? EMBED_PORT : RERANK_PORT)
  }
  const labelOf = (kind) => LOCAL_MODELS[kind].label
  const activity = {} // kind → { tokens, at, pid }：在跑的引擎最近一次有请求的时刻 + 看护的那个实例（端口监听者 PID）
  const breaker = {} // kind → { until, reason, error }
  const lastError = {}
  const pending = {} // kind → 在途拉起
  const gen = { embed: 0, rerank: 0 } // 每次停止递增：停止之前发起的拉起，晚到的结果一律过时不记账
  let timer = null
  let ticking = false
  let wakeSrv = null // 旁车唤醒口（openWake 之后才有）

  const getJson = (port, pathname, timeoutMs = PROBE_TIMEOUT_MS) =>
    fetchImpl(`http://127.0.0.1:${port}${pathname}`, { signal: AbortSignal.timeout(timeoutMs) }).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
  const getText = (port, pathname, timeoutMs = PROBE_TIMEOUT_MS) =>
    fetchImpl(`http://127.0.0.1:${port}${pathname}`, { signal: AbortSignal.timeout(timeoutMs) }).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.text()
    })

  /** 就绪事实：/health 应答 ok（模型加载完才 200）且 /v1/models 列得出模型。 */
  async function probeOnce(kind) {
    const port = portOf(kind)
    const health = await getJson(port, '/health')
    if (!health || health.status !== 'ok') return null
    const doc = await getJson(port, '/v1/models')
    const served = ((doc && doc.data) || []).map((m) => m && m.id).filter(Boolean)
    if (!served.length) return null
    const id = LOCAL_MODELS[kind].id
    return { served, model: served.includes(id) ? id : served[0] }
  }

  const procs = {}
  for (const kind of KINDS) {
    const spec = LOCAL_MODELS[kind]
    const port = portOf(kind)
    procs[kind] = createEngineProc({
      id: kind,
      label: spec.label,
      port,
      processName,
      // 登记进程的身份：模式旗面 + 别名 + 端口——与同一份二进制跑的对话引擎（8124，别名是档位名）区分开
      cmdlineMarks: [spec.mode, '--alias', spec.id, String(port)],
      paths: () => resolveInstall(kind, env),
      command: () => launch(buildCommand(kind, resolveInstall(kind, env), port)),
      probe: () => probeOnce(kind),
      logFile: logFileOf(kind),
      startWaitMs,
      pollMs,
    })
  }

  function arm() {
    if (timer) return
    timer = setInterval(() => { void tick() }, tickMs)
    timer.unref?.()
  }
  function disarm() {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  /** 引擎在跑：记下「此刻有活动」，并把空闲巡检挂上。 */
  function noteActivity(kind) {
    const prev = activity[kind]
    activity[kind] = { tokens: prev ? prev.tokens : null, at: Date.now() }
    arm()
  }

  /**
   * 空闲巡检：读引擎自己的度量，计数不动且无在途请求满 idleMs 就停。
   * 不重入、每次等待后核对看护对象还是同一个（2026-12-26 回归钉出）：tick 是异步的，两次 tick 叠加
   * 着都判「空闲」时都去 stop()，后一次的端口兜底杀会杀到中间新起的实例；显式停止 / 重新拉起换了
   * 看护对象后，手里攥着旧对象的这一轮必须作废。
   */
  async function tick() {
    if (ticking) return
    ticking = true
    try {
      let watching = false
      for (const kind of KINDS) {
        const a = activity[kind]
        if (!a) continue
        const port = portOf(kind)
        let m = null
        try {
          m = parseMetrics(await getText(port, '/metrics'))
        } catch {
          m = null
        }
        if (activity[kind] !== a) continue
        if (!m) {
          // 读不到度量：实例没了就撤看护；还在（外部实例没开度量）就不下判断
          const alive = await tcpUp(port)
          if (activity[kind] !== a) continue
          if (!alive) delete activity[kind]
          else watching = true
          continue
        }
        watching = true
        if (a.tokens === null || m.promptTokens !== a.tokens || m.processing > 0 || m.deferred > 0) {
          a.tokens = m.promptTokens
          a.at = Date.now()
          if (a.inst === undefined) {
            // 记下看护的是哪个实例：自有的（有登记 PID）还是外部的（宿主重启后接手的）
            const st = await procs[kind].status()
            if (activity[kind] !== a) continue
            a.inst = st.owned ? 'owned' : 'external'
            a.pid = st.owned ? st.pid : undefined
          }
        } else if (Date.now() - a.at >= idleMs) {
          delete activity[kind]
          const r = await idleStop(kind, a)
          if (r === 'retry') {
            if (!activity[kind]) activity[kind] = a
            continue
          }
          if (r === 'skip') continue
          if (r.ok) log.log(`[gaea-modelcenter] ${labelOf(kind)}引擎空闲 ${Math.round(idleMs / 60000)} 分钟，已自动停止`)
          else log.warn(`[gaea-modelcenter] ${labelOf(kind)}引擎空闲自停失败：${r.error || ''}`)
        }
      }
      if (!watching) disarm()
    } finally {
      ticking = false
    }
  }

  /**
   * 空闲自停：只停刚才在看的那一个实例（2026-12-26 追踪钉出）。看护可能比它看的实例活得久——实例被显式
   * 停掉、端口上换成了新起的实例——stop() 的端口兜底杀会杀到新的那个。所以：
   *   自有实例：只停登记的那个进程，不走端口兜底；登记的不是看护记下的那个（中间停过又起了新的）就不动。
   *   外部实例：没有登记可核，只能按端口停；端口上的监听者换了就不动；查不到监听者（netstat 偶发失败）
   *   这轮不下判断，下一轮再判——宁可多留一会儿，不许该停不停。
   *   这会儿又有人来用（看护被重新挂上）的一律不动。
   * @returns stop() 的回执，或 'skip' / 'retry'
   */
  async function idleStop(kind, a) {
    if (a.inst === 'owned') {
      if (procs[kind].ownedPid() !== a.pid) return 'skip'
      return procs[kind].stop({ ownedOnly: true })
    }
    const now = await procs[kind].listenerPid()
    if (now === null) return 'retry'
    if (a.pid === undefined) {
      a.pid = now
      return 'retry'
    }
    if (now !== a.pid || activity[kind]) return 'skip'
    return procs[kind].stop()
  }

  /** 拉起（并发去重）；成败都记账——失败进熔断。停止之后才到的结果过时，不记账（见 gen）。 */
  function launchOnce(kind) {
    if (!pending[kind]) {
      const myGen = gen[kind]
      pending[kind] = procs[kind]
        .start()
        .then((r) => {
          if (myGen !== gen[kind]) {
            // 拉起途中被「停止」：这次拉起的成败都不算数——失败会误开熔断 5 分钟，成功会把看护挂回
            // 一个已被停掉的实例（那份过期的看护到空闲线时会按端口杀掉后来新起的实例）
            return { ok: false, started: false, reason: 'cancelled', error: `${labelOf(kind)}引擎的拉起已被「停止」取消`, cancelled: true }
          }
          if (r.ok) {
            delete breaker[kind]
            lastError[kind] = ''
            noteActivity(kind)
          } else {
            breaker[kind] = { until: Date.now() + backoffMs, reason: r.reason || 'failed', error: r.error || r.reason || '' }
            lastError[kind] = r.error || r.reason || ''
            log.warn(`[gaea-modelcenter] ${labelOf(kind)}引擎拉起失败（${Math.round(backoffMs / 60000)} 分钟内不再重试）：${lastError[kind]}`)
          }
          return r
        })
        .catch((e) => {
          breaker[kind] = { until: Date.now() + backoffMs, reason: 'error', error: message(e) }
          lastError[kind] = message(e)
          return { ok: false, started: false, reason: 'error', error: message(e) }
        })
        .finally(() => {
          delete pending[kind]
        })
    }
    return pending[kind]
  }

  /**
   * 按需拉起并等就绪。已在跑立即回 ok；waitMs 内等不到回 timeout（拉起继续在后台）；熔断期内直接回失败。
   * @returns {Promise<{ ok: boolean, kind: string, reason: string, error?: string, waitedMs?: number }>}
   */
  async function ensure(kind, { waitMs = ENSURE_WAIT_MS_DEFAULT } = {}) {
    if (!KINDS.includes(kind)) return { ok: false, kind, reason: 'unknown-kind', error: `未知的引擎种类 ${kind}（embed / rerank）` }
    const br = breaker[kind]
    if (br && br.until > Date.now()) {
      return { ok: false, kind, reason: br.reason, error: br.error, breaker: true, retryInMs: br.until - Date.now() }
    }
    const began = Date.now()
    const budget = Math.max(0, Number(waitMs) || 0)
    const idleText = `${labelOf(kind)}引擎 ${Math.round(budget / 1000)} 秒内未就绪（仍在后台加载，稍后再检索即可用）`
    let st = await procs[kind].status()
    if (st.ready) {
      noteActivity(kind)
      return { ok: true, kind, reason: 'running', waitedMs: 0, external: !st.owned }
    }
    // 端口有监听但没就绪 = 有实例正在加载（外部实例；本宿主的在途拉起走下面去重的那条）：只等不拉
    if (st.tcp && !pending[kind]) {
      let listening = true
      while (budget > 0) {
        await sleep(Math.min(500, Math.max(50, began + budget - Date.now())))
        st = await procs[kind].status()
        if (st.ready) {
          noteActivity(kind)
          return { ok: true, kind, reason: 'running', started: false, external: true, waitedMs: Date.now() - began }
        }
        if (!st.tcp) { listening = false; break } // 监听没了（上个实例正在退出 / 外部实例死了）：按没在跑拉起
        if (Date.now() - began >= budget) break
      }
      if (listening) return { ok: false, kind, reason: 'starting', error: idleText }
    }
    if (!budget) {
      void launchOnce(kind)
      return { ok: false, kind, reason: 'starting', error: `${labelOf(kind)}引擎正在后台拉起` }
    }
    // 冷启动可能比预算慢（模型大 / 盘冷）：预算用完就放调用方走降级，拉起在后台继续
    const outcome = await Promise.race([launchOnce(kind), sleep(budget).then(() => null)])
    if (outcome === null) return { ok: false, kind, reason: 'timeout', error: idleText }
    if (outcome.ok) {
      delete breaker[kind]
      return { ...outcome, kind, waitedMs: outcome.waitedMs ?? Date.now() - began }
    }
    return { ...outcome, kind }
  }

  async function status(kind) {
    const s = await procs[kind].status()
    const a = activity[kind] || null
    const br = breaker[kind] || null
    // 引擎在跑但本宿主没在看护里（宿主重启后接手的外部实例）：接上看护，空闲策略照常
    if (s.ready && !a) noteActivity(kind)
    return {
      ...s,
      kind,
      model: LOCAL_MODELS[kind].id,
      autoStop: true,
      idleMs,
      idleForMs: s.ready ? Date.now() - (activity[kind]?.at || Date.now()) : 0,
      breaker: br ? { open: br.until > Date.now(), reason: br.reason, error: br.error, retryInMs: Math.max(0, br.until - Date.now()) } : null,
      lastError: lastError[kind] || '',
      starting: !!pending[kind],
    }
  }

  return {
    portOf,
    /** 唤醒口的配置端口（0 = 不开；环境变量 / 显式参数可关）。实际监听结果看 openWake()。 */
    wakePort: wake.port,
    ensure,
    /** 一次唤醒多种（并发）；返回各 ensure 的结果数组。 */
    wake: (kinds, opts) => Promise.all((Array.isArray(kinds) ? kinds : [kinds]).map((k) => ensure(k, opts))),
    status,
    /** 面板显式启动：不受熔断限制（用户点了就再试）。 */
    async start(kind) {
      delete breaker[kind]
      return { ...(await launchOnce(kind)), kind }
    },
    async stop(kind) {
      delete activity[kind]
      delete breaker[kind]
      gen[kind]++ // 在途拉起的结果从此过时
      return procs[kind].stop()
    },
    /**
     * 开旁车唤醒口（幂等；插件 apply 时调）。端口被占时重试几轮——上一个宿主代的口可能晚几百毫秒
     * 才释放；仍不行就回 port=0（旁车叫不醒，引擎照常可用）。
     * @returns {Promise<{ port: number }>}
     */
    async openWake() {
      if (wakeSrv) return { port: wakeSrv.port }
      for (let attempt = 0; attempt < 6; attempt++) {
        wakeSrv = await createWakeServer({ ensure, port: wake.port, log })
        if (wakeSrv.port) return { port: wakeSrv.port }
        await sleep(400)
      }
      wakeSrv = null
      return { port: 0 }
    },
    dispose: async () => {
      disarm()
      const srv = wakeSrv
      wakeSrv = null
      if (srv) await srv.close()
    },
  }
}
