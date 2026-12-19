// 四席定义与探针（2026-12-16 用户拍板：codex（DeepSeek）/ gaea（DeepSeek）/
// grok（Grok Build）/ zcode（GLM）——异构模型家族圆桌）。
//
// 通道（2026-12-18 深夜终态；2026-12-19 审计改口径）：
//   常态：四席都是主席根会话的真实 Child Session（index.js ensureSeatSession）——
//     gaea  → 原生 DSH 预设 pantheon-gaea（模型随模型中心对该预设的绑定）；
//     codex / grok / zcode → 预设 pantheon-codex / pantheon-grok / pantheon-zcode，由
//           vendored dsh-acp-agent 以 ACP 接管各自的官方引擎（codex、grok agent serve、
//           社区桥 zcode-acp-server 驱动的官方 app-server）。
//   兜底：主席连续失联 / 用户选宿主自驱时，宿主自驱线（runner.js）按 CLI 单轮驱动同一批
//     引擎——codex CLI、`dsh headless`、grok CLI 无头面、zcode ACP/旧种子 CLI；本文件的
//     探针按「引擎在不在、鉴权通不通」判，对两层通道都只是存在性探测，不发模型请求。

import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

export const SEAT_DEFS = [
  {
    id: 'codex',
    name: 'Codex',
    title: 'Codex 席',
    model: 'DeepSeek（Codex 引擎）',
    channel: 'cli',
    blurb: 'OpenAI Codex 引擎（本机 ~/.codex 配置的 DeepSeek），经 ACP 接管成真实 DSH 子席，工具为 Codex 原生工具（agent-full-access：Codex 自有工具需完全权限才能实际执行）。',
  },
  {
    id: 'gaea',
    name: 'Gaea',
    title: 'Gaea 席',
    model: 'DSH 原生模型',
    channel: 'dsh',
    blurb: 'DSH 原生子席（预设 pantheon-gaea）：以 DSH 原生 Agent 身份参加，用 DSH 原生工具取证，只做开场与讨论陈词，不承担主持、小结与收口；模型取模型中心对该预设的绑定。',
  },
  {
    id: 'grok',
    name: 'Grok',
    title: 'Grok 席',
    model: 'Grok（Grok Build）',
    channel: 'grok',
    blurb: '官方 Grok Build agent harness（与桌面应用同源，xai-org/grok-build），经 ACP（grok agent serve）接管成真实 DSH 子席，工具为 Grok 原生工具。鉴权：桌面端 xAI 订阅 OAuth 令牌（dsh-xai-oauth 自动续期，进席时送给子进程）或 CLI 自有登录或 XAI_API_KEY。',
  },
  {
    id: 'zcode',
    name: 'ZCode',
    title: 'ZCode 席',
    model: 'GLM（ZCode）',
    channel: 'cli',
    blurb: 'ZCode 引擎（GLM 家族视角）：社区桥 zcode-acp-server 驱动官方 app-server，经 ACP 接管成真实 DSH 子席——保留 ZCode 原生会话、工具、技能与跨轮续接，并复用桌面端已授权的模型。',
  },
]

export const seatDef = (id) => SEAT_DEFS.find((s) => s.id === String(id || '').trim())

/** 独立主席（主对话 / 根 Session）：不属于 SEAT_DEFS，不参加参会席位名册。 */
export const CHAIRMAN_DEF = {
  id: 'chairman',
  name: '众神殿主席',
  title: '独立主席 · 主对话',
  model: 'DSH 独立主席',
  channel: 'chair',
  blurb: '独立主席根会话：承载用户主对话、轮间小结、编排派工与终局汇总；不兼任任何参会席位。',
}

/** DeepSeek API key（gaea 席引擎通道）：env GAEA_PANTHEON_GAEA_KEY 覆盖 →
 * ~/.codex/config.toml [model_providers.deepseek] 的 experimental_bearer_token
 * （codex 席引擎同款 key——zcode 席读桌面端 zai key 同构先例）。 */
export const deepseekApiKey = () => {
  const env = String(process.env.GAEA_PANTHEON_GAEA_KEY || '').trim()
  if (env) return env
  try {
    const cfgPath = join(homedir(), '.codex', 'config.toml')
    if (!existsSync(cfgPath)) return ''
    const m = /experimental_bearer_token\s*=\s*"([^"]+)"/.exec(readFileSync(cfgPath, 'utf8'))
    return m ? m[1].trim() : ''
  } catch { return '' }
}

export const deepseekKeySource = () => (String(process.env.GAEA_PANTHEON_GAEA_KEY || '').trim() ? 'env GAEA_PANTHEON_GAEA_KEY' : '~/.codex/config.toml（codex 席引擎同款）')

/** dsh CLI 入口定位（gaea 席通道）：DSH_BASE 环境变量（start-v5-web.ps1 钉）优先，
 * 仓库相对路径兜底（插件装在 <仓库>/plugins/gaea-pantheon/lib/pantheon/ 本文件）。
 * 放本文件避免与 runner.js 的 seats 反向依赖成环。 */
export const dshBin = () => {
  const out = []
  const base = String(process.env.DSH_BASE || '').trim()
  if (base) out.push(join(base, 'dsh', 'lib', 'bin.js'))
  try {
    const here = fileURLToPath(import.meta.url)
    // seats.js 在 <仓库>/plugins/gaea-pantheon/lib/pantheon/ ——四层 dirname 到 plugins/
    const pluginsDir = dirname(dirname(dirname(dirname(here))))
    out.push(join(pluginsDir, '..', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'))
  } catch { /* 非 ESM 环境（打包形态） */ }
  return out.find((p) => existsSync(p)) || ''
}

// ── Windows 命令解析（Go exec.LookPath 的 Node 版）──
// 按 PATH × PATHEXT 找真实可执行文件；.cmd/.bat 不能被 Node 直接 spawn（EINVAL），
// 调用方拿到扩展名后自行包 cmd /c。

export function resolveOnPath(command) {
  const exts = String(process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').map((e) => e.trim().toLowerCase()).filter(Boolean)
  const dirs = String(process.env.PATH || '').split(delimiter).map((d) => d.trim()).filter(Boolean)
  for (const dir of dirs) {
    // PATHEXT 优先：npm 全局目录里 codex 的 sh 脚本（无扩展名）与 codex.cmd 同存，
    // 裸名先命中会在 spawn 时 EINVAL——Go LookPath 同样只认 PATHEXT。
    for (const ext of exts.concat([''])) {
      const p = join(dir, command + ext)
      try {
        if (existsSync(p)) return p
      } catch { /* 忽略不可读目录 */ }
    }
  }
  return ''
}

const isScript = (p) => /\.cmd$/i.test(p) || /\.bat$/i.test(p)

export const zcodeEntryCandidates = () => [
  join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'ZCode', 'resources', 'glm', 'zcode.cjs'),
]

/** ZCode 传输选择：auto=原生 ACP 优先、缺件才降级；api 是测试/应急直连口。 */
export const zcodeTransport = () => {
  const mode = String(process.env.GAEA_PANTHEON_ZCODE_TRANSPORT || 'auto').trim().toLowerCase()
  return ['auto', 'acp', 'api'].includes(mode) ? mode : 'auto'
}

/** ZCode 数据根。GAEA_PANTHEON_ZCODE_HOME 只供隔离测试/备用桌面家覆盖。 */
export const zcodeHome = () => {
  const explicit = String(process.env.GAEA_PANTHEON_ZCODE_HOME || '').trim()
  if (explicit) return explicit
  if (String(process.env.ZCODE_HOME || '').trim()) return String(process.env.ZCODE_HOME).trim()
  const base = String(process.env.ZCODE_DATA_BASE_DIR || '').trim()
  return base ? join(base, '.zcode') : join(homedir(), '.zcode')
}

const readJsonSafe = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}

/** 只读桌面设置里与授权家族/连接种类有关的非敏感字段；不读 Key。 */
export function zcodeDesktopSettings() {
  const doc = readJsonSafe(join(zcodeHome(), 'v2', 'setting.json')) || {}
  return {
    providerFamilyDomain: typeof doc.providerFamilyDomain === 'string' ? doc.providerFamilyDomain : '',
    modelProviderFamilySelectedKeys: doc.modelProviderFamilySelectedKeys && typeof doc.modelProviderFamilySelectedKeys === 'object' ? doc.modelProviderFamilySelectedKeys : {},
    providerFamilyConnectionSelections: doc.providerFamilyConnectionSelections && typeof doc.providerFamilyConnectionSelections === 'object' ? doc.providerFamilyConnectionSelections : {},
  }
}

const splitModelRef = (value) => {
  const raw = String(value || '').trim()
  const slash = Math.max(raw.lastIndexOf('\\'), raw.lastIndexOf('/'))
  if (slash <= 0 || slash >= raw.length - 1) return null
  return { providerId: raw.slice(0, slash), modelId: raw.slice(slash + 1) }
}

/**
 * 从桌面设置推断“用户真正登录/授权的那条账号线”，避免 ZCode 0.18.4
 * session/new 默认落到无余额的 start-plan（2026-12-18 本机实测 1005）。
 * 返回值全是候选，真正可用性仍以 app-server 返回的 model options 为准。
 */
export function zcodePreferredModel(settings = zcodeDesktopSettings(), env = process.env) {
  const rawModel = String(env.GAEA_PANTHEON_ZCODE_MODEL || '').trim()
  const rawProvider = String(env.GAEA_PANTHEON_ZCODE_PROVIDER || '').trim()
  const full = splitModelRef(rawModel)
  const providers = []
  const add = (value) => {
    const id = String(value || '').trim()
    if (id && !providers.includes(id)) providers.push(id)
  }
  add(full?.providerId || rawProvider)
  const selected = settings.providerFamilyConnectionSelections || {}
  const selectedKeys = settings.modelProviderFamilySelectedKeys || {}
  const families = []
  for (const family of [
    settings.providerFamilyDomain,
    ...Object.keys(selectedKeys),
    ...Object.keys(selected),
  ]) {
    const f = String(family || '').trim().toLowerCase()
    if ((f === 'zai' || f === 'bigmodel') && !families.includes(f)) families.push(f)
  }
  for (const family of families) {
    let kind = String(selected[family]?.kind || '').trim()
    if (!kind) {
      const key = String(selectedKeys[family] || '')
      kind = /start-plan/i.test(key) ? 'start-plan' : /individual/i.test(key) ? 'individual-coding-plan' : ''
    }
    if (kind === 'coding-plan') kind = 'individual-coding-plan'
    if (kind) add(`account:${family}-${kind}`)
  }
  return {
    providerId: providers[0] || '',
    providers,
    modelId: full?.modelId || (rawModel && !full ? rawModel : ''),
    explicit: Boolean(full || rawProvider || rawModel),
    providerExplicit: Boolean(full?.providerId || rawProvider),
  }
}

/** 自动选档默认：用户 2026-12-18 指定 BigModel Individual 的 GLM-5.3-Flash。 */
export const ZCODE_ACP_DEFAULT_MODEL = 'GLM-5.3-Flash'
const defaultModelOrder = [ZCODE_ACP_DEFAULT_MODEL, 'GLM-5.4', 'GLM-5.3', 'GLM-5.2', 'GLM-5-Turbo']

/**
 * 把偏好落到 ACP `model` config option 的真实 value（providerId\modelId）。
 * 显式指定但不在菜单里会报错，不静默换模型；自动推断不到时保持桌面当前档。
 */
export function zcodeAcpModelTarget(options, preference = {}, current = '') {
  const list = (Array.isArray(options) ? options : [])
    .map((o) => ({ value: String(o?.value || ''), name: String(o?.name || '') }))
    .filter((o) => o.value)
  if (!list.length) return ''
  const requested = String(preference.modelId || '').trim().toLowerCase()
  const providers = [...new Set([
    ...(preference.providerId ? [preference.providerId] : []),
    ...(Array.isArray(preference.providers) ? preference.providers : []),
  ].filter(Boolean))]
  for (const providerId of providers) {
    const subset = list.filter((o) => splitModelRef(o.value)?.providerId === providerId)
    if (!subset.length) continue
    if (requested) {
      const exact = subset.find((o) => splitModelRef(o.value)?.modelId.toLowerCase() === requested)
      if (exact) return exact.value
      continue
    }
    for (const id of defaultModelOrder) {
      const hit = subset.find((o) => splitModelRef(o.value)?.modelId.toLowerCase() === id.toLowerCase())
      if (hit) return hit.value
    }
    return subset[0].value
  }
  if (requested && !preference.providerExplicit) {
    const any = list.filter((o) => splitModelRef(o.value)?.modelId.toLowerCase() === requested)
    if (any.length === 1) return any[0].value
  }
  if (!preference.explicit) return current && list.some((o) => o.value === current) ? current : list[0].value
  const wanted = [
    preference.providerId || preference.providers?.[0] || '',
    preference.modelId || '',
  ].filter(Boolean).join('\\')
  throw new Error('ZCode 模型不可用：请求 ' + (wanted || '(空)') + '；当前桌面授权菜单提供 ' + list.map((o) => o.name || o.value).join(' / '))
}

/** 社区 zcode-acp-server 入口（声明在根 package.json，按 Node 常规解析）。 */
export const zcodeAcpEntry = () => {
  const override = String(process.env.GAEA_PANTHEON_ZCODE_ACP_BIN || '').trim()
  if (override) {
    try { return existsSync(override) ? override : '' } catch { return '' }
  }
  try {
    const entry = createRequire(import.meta.url).resolve('zcode-acp-server')
    return existsSync(entry) ? entry : ''
  } catch { return '' }
}

const zcodeDesktopBin = () => {
  const override = String(process.env.GAEA_PANTHEON_ZCODE_BIN || '').trim()
  const candidates = override ? [override, ...zcodeEntryCandidates()] : zcodeEntryCandidates()
  for (const p of candidates) {
    try { if (p && existsSync(p)) return p } catch { /* 忽略不可读路径 */ }
  }
  return ''
}

/**
 * 原生 ACP 通道的就绪态（只读文件，不启动模型、不花额度）。
 * `available` 只代表桥 + 桌面 zcode.cjs 在位；鉴权/额度仍由真实首轮给出。
 */
export function zcodeAcpState() {
  const transport = zcodeTransport()
  if (transport === 'api') return { available: false, transport, reason: 'GAEA_PANTHEON_ZCODE_TRANSPORT=api：已切换到旧 GLM 直连' }
  const entry = zcodeAcpEntry()
  if (!entry) return { available: false, transport, reason: '缺社区桥 zcode-acp-server（根依赖未安装；执行 npm install）' }
  const zcodeBin = zcodeDesktopBin()
  if (!zcodeBin) return { available: false, transport, reason: '找到 zcode-acp-server，但未找到桌面端 zcode.cjs；可配 GAEA_PANTHEON_ZCODE_BIN' }
  let version = ''
  try { version = String(readJsonSafe(join(dirname(entry), '..', 'package.json'))?.version || '') } catch { /* 入口覆盖件可无版本 */ }
  const preference = zcodePreferredModel()
  const target = preference.providerId
    ? preference.providerId + '\\' + (preference.modelId || ZCODE_ACP_DEFAULT_MODEL)
    : (preference.modelId || '按桌面授权自动选择')
  return {
    available: true,
    transport,
    mode: 'zcode-acp',
    entry,
    zcodeBin,
    home: zcodeHome(),
    version,
    preference,
    detail: (version ? 'zcode-acp ' + version : 'zcode-acp') + ' · 原生 app-server / yolo / 原生工具 · ' + target,
  }
}

/** 启动社区桥的闭集环境；模型选择走 session/set_config_option，不落写桌面配置。 */
export function zcodeAcpSpawnEnv(state) {
  const env = {
    ...process.env,
    ZCODE_ACP_RUNTIME: 'node',
    ZCODE_ACP_COMPILE: '0',
    ZCODE_ACP_PIN_DEFAULT_MODEL: '1',
    // 2026-12-18 用户令「zcode 取消 plan 模式」：yolo（不受限）与 DSH 原生席位桥同档。
    ZCODE_ACP_MODE: 'yolo',
    ZCODE_ACP_SHOW_COMPLETION_STATUS: '0',
    ZCODE_ACP_LANG: 'zh',
    ZCODE_ACP_DEBUG: '0',
    ZCODE_BIN: state.zcodeBin,
    ZCODE_NODE: process.execPath,
  }
  const explicitHome = String(process.env.GAEA_PANTHEON_ZCODE_HOME || '').trim()
  if (explicitHome) env.ZCODE_HOME = explicitHome
  delete env.ZCODE_BASE_URL
  delete env.ZCODE_PROVIDER
  delete env.ZCODE_MODEL
  const disallowed = new Set(String(process.env.ZCODE_DISALLOWED_TOOLS || '').split(/[,\s]+/).filter(Boolean))
  disallowed.add('Agent')
  disallowed.add('Workflow')
  env.ZCODE_DISALLOWED_TOOLS = [...disallowed].join(' ')
  return env
}

const zcodePersonalProvider = () => join(homedir(), '.zcode', 'v2', 'provider_config.json')
// ── grok 席（官方 Grok Build CLI，2026-12-18 打通）──
// CLI 随官方安装器落 ~/.grok/bin/grok.exe（安装器会把该目录加进用户 PATH，但宿主进程的
// PATH 是启动时快照——直连候选路径优先，PATH 兜底）。
const grokExeCandidate = () => join(homedir(), '.grok', 'bin', 'grok.exe')
// CLI 自有登录态文件；GAEA_PANTHEON_GROK_AUTH_FILE 可指备用路径（测试靠它隔离真机登录态）。
const grokCliAuthFile = () => {
  const override = String(process.env.GAEA_PANTHEON_GROK_AUTH_FILE || '').trim()
  return override || join(homedir(), '.grok', 'auth.json')
}
const xaiOAuthTokenFile = () => {
  const home = String(process.env.DSH_HOME || '').trim()
  return home ? join(home, 'xai-oauth.json') : ''
}

/** grok CLI 鉴权态（只读本地，不发请求）。优先级（2026-12-18 真机 401 后修正）：
 * ① 订阅 OAuth 文件（dsh-xai-oauth 60s 巡检续期、未过期——与桌面同源，外接助手
 *   GROK_AUTH_PROVIDER_COMMAND 喂令牌）；② CLI 自有登录（auth.json 里 auth_mode
 *   非 external 的才算真登录态——external 是外接鉴权模式，裸跑必 401
 *   「no auth context」）；③ XAI_API_KEY。都没有返回 null。 */
export function grokAuthState() {
  const tokenFile = xaiOAuthTokenFile()
  if (tokenFile) {
    try {
      const cred = JSON.parse(readFileSync(tokenFile, 'utf8'))?.credential
      const token = cred && cred.access
      const expires = Number(cred && cred.expires) || 0
      if (typeof token === 'string' && token && expires > Date.now() + 60 * 1000) return { via: 'subscription-oauth', tokenFile }
    } catch { /* 损坏文件按未配置处理 */ }
  }
  try {
    const auth = JSON.parse(readFileSync(grokCliAuthFile(), 'utf8'))
    const entry = auth && typeof auth === 'object' ? Object.values(auth)[0] : null
    if (entry && typeof entry === 'object' && entry.auth_mode !== 'external') return { via: 'cli-login' }
  } catch { /* 忽略 */ }
  if (String(process.env.XAI_API_KEY || '').trim()) return { via: 'api-key' }
  return null
}

// Grok CLI 外接鉴权助手（GROK_AUTH_PROVIDER_COMMAND）：读 dsh-xai-oauth 的令牌文件
// （$DSH_HOME/xai-oauth.json 的 credential.access），把访问令牌原样打到 stdout，读不到
// 退出码 3。席位的两条通道共用同一份逻辑：无头单轮（runner.js grokCommand）与原生
// ACP 席（armGrokAcpAuth）。
const grokAuthHelperFile = () => fileURLToPath(new URL('./grok-auth-helper.mjs', import.meta.url))
const windowsPowerShell = () => {
  const root = String(process.env.SystemRoot || '').trim()
  return root ? join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell'
}
/**
 * 助手命令串。CLI 把它交给 shell 执行，命令串里不能有需要转义的东西：
 *   · Windows：CLI 经 cmd 执行——引号被原样转义后 cmd 认不出命令（2026-12-18 实测
 *     「不是内部或外部命令」），路径带空格同样没救。所以走 PowerShell 的
 *     -EncodedCommand：整段脚本以 base64 传递，命令串里只剩 exe 路径和一串 base64；
 *     令牌文件路径写在脚本内部，含空格、中文都不怕，也不依赖 node 路径与 PATH。
 *   · 其他平台：node 跑随包的 grok-auth-helper.mjs（sh 的引号正常生效）。
 */
export const grokAuthHelperCommand = (tokenFile) => {
  if (process.platform === 'win32') {
    const file = String(tokenFile).replace(/'/g, "''")
    const script = [
      "$ErrorActionPreference = 'Stop'",
      "try { $t = (Get-Content -Raw -LiteralPath '" + file + "' | ConvertFrom-Json).credential.access } catch { exit 3 }",
      'if ([string]::IsNullOrEmpty($t)) { exit 3 }',
      '[Console]::Out.Write($t)',
    ].join('; ')
    return windowsPowerShell() + ' -NoProfile -NonInteractive -EncodedCommand ' + Buffer.from(script, 'utf16le').toString('base64')
  }
  return ['node', grokAuthHelperFile(), tokenFile].map((p) => "'" + String(p).replace(/'/g, "'\\''") + "'").join(' ')
}

/**
 * 给原生 ACP 的 Grok 席备好鉴权上下文（2026-12-18 真机排障）。
 *
 * vendored dsh-acp-agent 直接拉 `grok agent serve`，子进程继承宿主 process.env，预设行
 * 没法逐次给 env；而 ~/.grok/auth.json 一旦被外接鉴权写成 external 模式，裸起的 grok
 * 就没有鉴权上下文（自报 Not signed in）：既无权刷新 ~/.grok/models_cache.json 的目录
 * 缓存——session/new 一直吐旧目录，预设声明的模型被接管对账拒掉——开口也是 401
 * 「no auth context」。订阅 OAuth 在位时，把与无头通道（runner.js grokCommand）同一份
 * 外接鉴权助手挂进宿主进程 env：判定同 grokAuthState，探针说「在位」席就真的能开口。
 * 只在订阅 OAuth 可用时设置，不动别的鉴权态。
 */
// 上一次由本函数挂进 env 的命令串：只摘自己挂的那一份，不碰别的鉴权态。
let armedGrokProviderCommand = ''

export function armGrokAcpAuth(env = process.env) {
  const auth = grokAuthState()
  const wanted = auth && auth.via === 'subscription-oauth' ? grokAuthHelperCommand(auth.tokenFile) : ''
  if (!wanted) {
    // 订阅 OAuth 掉线（过期未续 / 用户解绑）：宿主 env 里若还留着上一次的助手，Grok 子进程
    // 会抱着一份指向过期令牌的提供方去起（开口即 no auth context），而不是回落 CLI 自有
    // 登录 / XAI_API_KEY——这里把它摘掉（2026-12-19 审计：此前挂上后从不摘）。
    if (armedGrokProviderCommand && env.GROK_AUTH_PROVIDER_COMMAND === armedGrokProviderCommand) {
      delete env.GROK_AUTH_PROVIDER_COMMAND
      delete env.GROK_AUTH_TOKEN_TTL
    }
    armedGrokProviderCommand = ''
    return false
  }
  env.GROK_AUTH_PROVIDER_COMMAND = wanted
  env.GROK_AUTH_TOKEN_TTL = '300'
  armedGrokProviderCommand = wanted
  return true
}

export const grokExe = () => {
  const direct = grokExeCandidate()
  try {
    if (existsSync(direct)) return direct
  } catch { /* 忽略 */ }
  return resolveOnPath('grok')
}
const zcodeBuiltinProvider = () => join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'ZCode', 'resources', 'config', 'provider', 'zcode-builtin.json')
// 桌面端 ZCode 的 CLI provider 配置（builtin:zai 等引擎连接就存在这里）——GLM 直连的
// 默认 Key 源。GAEA_PANTHEON_ZCODE_CLI_CONFIG 可指备用配置（测试也靠它隔离真机状态）。
const zcodeCliProviderConfig = () => {
  const override = String(process.env.GAEA_PANTHEON_ZCODE_CLI_CONFIG || '').trim()
  return override || join(homedir(), '.zcode', 'v2', 'config.json')
}
const zcodeSeedSession = () => {
  const seed = String(process.env.GAEA_PANTHEON_ZCODE_SEED_SESSION || '').trim()
  return /^sess_[A-Za-z0-9_-]+$/.test(seed) ? seed : ''
}

/**
 * GLM 直连配置（不发任何网络请求，只读本地）：env 优先，回落读桌面端 ZCode 的
 * ~/.zcode/v2/config.json 里 builtin:zai 的 Key/端点。拿不齐返回 null。
 */
export function zcodeApiConfig() {
  let base = String(process.env.GAEA_PANTHEON_ZCODE_API || '').trim().replace(/\/+$/, '')
  let key = String(process.env.GAEA_PANTHEON_ZCODE_API_KEY || '').trim()
  if (!key || !base) {
    try {
      const p = zcodeCliProviderConfig()
      if (existsSync(p)) {
        const zai = JSON.parse(readFileSync(p, 'utf8'))?.provider?.['builtin:zai']
        if (zai?.options?.apiKey && !key) key = String(zai.options.apiKey).trim()
        if (zai?.options?.baseURL && !base) base = String(zai.options.baseURL).trim().replace(/\/+$/, '')
      }
    } catch { /* 损坏配置按未配置处理 */ }
  }
  const model = String(process.env.GAEA_PANTHEON_ZCODE_MODEL || 'GLM-5.3-Flash').trim()
  return base && key ? { base, key, model } : null
}

function probeOnce(file, args, timeoutMs = 15000) {
  try {
    const r = spawnSync(file, args, { encoding: 'utf8', timeout: timeoutMs, windowsHide: true, shell: false })
    const out = String(r.stdout || '').trim()
    if (r.status === 0 && out) return out.split('\n')[0].trim().slice(0, 80)
    return ''
  } catch {
    return ''
  }
}

/**
 * 探针：每席的可用性。返回 { available, detail, version? }。
 * 只做存在性/版本探测，不发任何模型请求（V4 probeSeats 口径）。
 */
export async function probeSeat(id) {
  const def = seatDef(id)
  if (!def) return { available: false, reason: '未知席位：' + id }
  if (def.channel === 'dsh') {
    // gaea 席探针（2026-12-19 审计改口径）：常态下 Gaea 是根的真实 Child Session
    //（预设 pantheon-gaea，模型随模型中心绑定），不依赖 dsh CLI 与 DeepSeek key——此前按
    // headless 通道判「未找到 dsh CLI / 无 key」，会把一个能开口的原生席标成离线、开场
    // 名册直接缺度。`dsh headless` 只是宿主自驱兜底线（runner.js）的通道，就绪与否只进
    // detail。不发模型请求——存在性探测。
    const bin = dshBin()
    const fallback = bin && deepseekApiKey()
      ? '；宿主自驱兜底线就绪（dsh headless · DeepSeek key，' + deepseekKeySource() + '）'
      : '；宿主自驱兜底线未就绪（需 dsh CLI 与 DeepSeek key）'
    return { available: true, detail: '原生 DSH 子席 · 预设 pantheon-gaea · 模型随模型中心绑定' + fallback }
  }
  if (def.channel === 'cli') {
    if (def.id === 'codex') {
      const exe = resolveOnPath('codex')
      if (!exe) return { available: false, reason: '未找到 codex 命令（npm 全局）' }
      const version = probeOnce(exe, ['--version'])
      return { available: true, detail: exe + (version ? ' · ' + version : '') }
    }
    if (def.id === 'zcode') {
      // 首选原生 ACP：只检查桥与桌面 zcode.cjs 是否在位，不发模型请求、不耗额度。
      // auto 模式下桥缺件才回落旧种子 CLI / GLM 直连；后者无会话无工具，详情明确标降级。
      const transport = zcodeTransport()
      if (transport !== 'api') {
        const acp = zcodeAcpState()
        if (acp.available) return { available: true, detail: acp.detail }
        if (transport === 'acp') return { available: false, reason: acp.reason }
      }
      const seed = zcodeSeedSession()
      if (seed) {
        const node = resolveOnPath('node')
        const entry = zcodeEntryCandidates().find((p) => existsSync(p))
        if (node && entry) return { available: true, detail: node + ' ' + entry + ' · 降级 CLI 种子会话 ' + seed.slice(0, 14) + '…' }
      }
      const api = zcodeApiConfig()
      if (api) return { available: true, detail: '降级 GLM 直连（无 ZCode 会话/工具）· ' + api.model + ' · ' + api.base }
      return {
        available: false,
        reason: 'zcode 席未就绪：① 原生 ACP 需根依赖 zcode-acp-server + 桌面端 zcode.cjs；② 旧降级路需种子会话或 GLM Key（GAEA_PANTHEON_ZCODE_API_KEY / 桌面端 builtin:zai）',
      }
    }
  }
  if (def.channel === 'grok') {
    // 官方 Grok Build CLI 通道（2026-12-18 打通）：桌面同款 agent harness 的官方无头面。
    // 探针只做存在性/鉴权探测，不发模型请求。回落通道（xAI API）由 runner 维护。
    const exe = grokExe()
    if (!exe) return { available: false, reason: '未找到 grok CLI（官方安装：irm https://x.ai/cli/install.ps1 | iex，装在 ~/.grok/bin）' }
    const version = probeOnce(exe, ['--version'])
    const auth = grokAuthState()
    if (!auth) {
      return {
        available: false,
        reason: 'grok CLI 在位但未鉴权——在终端跑一次 grok 完成浏览器登录，或先在 Gaea 设置→模型提供方→xAI 完成订阅 OAuth（自动复用），或配 XAI_API_KEY',
      }
    }
    const viaLabel = auth.via === 'cli-login' ? 'CLI 登录' : auth.via === 'subscription-oauth' ? '订阅 OAuth（桌面端令牌复用）' : 'XAI_API_KEY'
    return { available: true, detail: exe + (version ? ' · ' + version : '') + ' · ' + viaLabel }
  }
  return { available: false, reason: '未知通道' }
}

export async function probeAllSeats() {
  const rows = await Promise.all(SEAT_DEFS.map(async (d) => {
    const st = await probeSeat(d.id)
    return { id: d.id, name: d.name, title: d.title, model: d.model, channel: d.channel, blurb: d.blurb, ...st }
  }))
  return rows
}

export { isScript, zcodePersonalProvider, zcodeBuiltinProvider, zcodeCliProviderConfig, zcodeSeedSession }
