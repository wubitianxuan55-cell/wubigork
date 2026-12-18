// 四席定义与探针（2026-12-16 用户拍板：codex（DeepSeek）/ gaea（DeepSeek）/
// grok（Grok Build）/ zcode（GLM）——异构模型家族圆桌）。
//
// 通道（调研实测，本机全部落位）：
//   codex → codex-cli（npm 全局；~/.codex/config.toml 顶层 model_provider=deepseek）
//   gaea  → DSH 本尊：preset-pantheon-gaea 叶子预设子代理（主席 spawn，产出经
//           pantheon_record 落档；本文件只给定义与探针，不负责执行）
//   grok  → 官方 Grok Build CLI（xai-org/grok-build，与桌面应用同款 agent harness，
//           装在 ~/.grok/bin）：headless --prompt-file + --output-format json + --resume；
//           鉴权 CLI 登录 / 订阅 OAuth 令牌复用 / XAI_API_KEY，回落通道见 runner.js
//   zcode → 双通道：种子会话（GAEA_PANTHEON_ZCODE_SEED_SESSION）走 node + 桌面端内置
//           zcode.cjs（不在 PATH）每轮 --resume；否则 GLM 直连（Z.ai anthropic-messages，
//           Key 复用桌面端 ZCode 的 builtin:zai 或 env GAEA_PANTHEON_ZCODE_API_KEY）。

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { homedir, tmpdir } from 'node:os'

export const SEAT_DEFS = [
  {
    id: 'codex',
    name: 'Codex',
    title: 'Codex 席',
    model: 'DeepSeek（codex-cli）',
    channel: 'cli',
    blurb: 'OpenAI Codex CLI，走本机 ~/.codex 配置的 DeepSeek 引擎；workspace-write 沙箱限每场专属 seatwork 目录，共享材料只读。',
  },
  {
    id: 'gaea',
    name: 'Gaea',
    title: 'Gaea 席',
    model: 'DeepSeek（DSH 本尊）',
    channel: 'subagent',
    blurb: '本会话的子代理（pantheon-gaea 席位模式）：与主席同一引擎，议事人设 + 全套工作工具（核验取证用），一席一实体、禁二次委派。',
  },
  {
    id: 'grok',
    name: 'Grok',
    title: 'Grok 席',
    model: 'Grok（Grok Build CLI）',
    channel: 'grok',
    blurb: '官方 Grok Build agent harness CLI（与桌面应用同源，xai-org/grok-build）：headless 单轮 --output-format json、--resume 跨轮续接、plan 模式只读、--no-subagents 禁派生。鉴权复用桌面端 xAI 订阅 OAuth 令牌（dsh-xai-oauth 自动续期）或 CLI 自有登录。',
  },
  {
    id: 'zcode',
    name: 'ZCode',
    title: 'ZCode 席',
    model: 'GLM（ZCode CLI / GLM 直连）',
    channel: 'cli',
    blurb: 'GLM 家族视角，双通道：配种子会话（GAEA_PANTHEON_ZCODE_SEED_SESSION）走 ZCode CLI 真代理续接；否则 GLM 直连（复用桌面端 ZCode 已配的 GLM Key，或 env GAEA_PANTHEON_ZCODE_API_KEY）。上游 CLI 0.18.4 无头选模是缺口，探针如实呈现当前通道。',
  },
]

export const seatDef = (id) => SEAT_DEFS.find((s) => s.id === String(id || '').trim())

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

/** grok CLI 鉴权态（只读本地，不发请求）：CLI 自有登录 → 订阅 OAuth 文件（dsh-xai-oauth
 * 60s 巡检续期，JWT scope 带 grok-cli:access，与桌面同源）→ XAI_API_KEY。都没有返回 null。 */
export function grokAuthState() {
  try {
    if (existsSync(grokCliAuthFile())) return { via: 'cli-login' }
  } catch { /* 忽略 */ }
  const tokenFile = xaiOAuthTokenFile()
  if (tokenFile) {
    try {
      const token = JSON.parse(readFileSync(tokenFile, 'utf8'))?.credential?.access
      if (typeof token === 'string' && token) return { via: 'subscription-oauth', tokenFile }
    } catch { /* 损坏文件按未配置处理 */ }
  }
  if (String(process.env.XAI_API_KEY || '').trim()) return { via: 'api-key' }
  return null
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
  if (def.channel === 'subagent') return { available: true, detail: def.model }
  if (def.channel === 'cli') {
    if (def.id === 'codex') {
      const exe = resolveOnPath('codex')
      if (!exe) return { available: false, reason: '未找到 codex 命令（npm 全局）' }
      const version = probeOnce(exe, ['--version'])
      return { available: true, detail: exe + (version ? ' · ' + version : '') }
    }
    if (def.id === 'zcode') {
      // 双通道探针（只做存在性探测，不发模型请求）：
      //   ① CLI：种子会话在位 → ZCode CLI 真代理（每轮 --resume 种子会话，跨轮续接）；
      //   ② 直连：GLM Key 可发现（env 或桌面端 builtin:zai）→ anthropic-messages 直供 GLM。
      // 两者都没有才如实不可用。上游背景：CLI 0.18.4 无头选模是硬缺口（standalone
      // Provider Registry 恒空，2026-12-17 探针 work/zc-probe2–9 存档）。
      const seed = zcodeSeedSession()
      if (seed) {
        const node = resolveOnPath('node')
        const entry = zcodeEntryCandidates().find((p) => existsSync(p))
        if (node && entry) return { available: true, detail: node + ' ' + entry + ' · CLI 种子会话 ' + seed.slice(0, 14) + '…' }
      }
      const api = zcodeApiConfig()
      if (api) return { available: true, detail: 'GLM 直连 · ' + api.model + ' · ' + api.base }
      return {
        available: false,
        reason: 'zcode 席双通道都未就绪：① CLI 路需种子会话（终端跑一次 zcode、/model 选 GLM 发一句话，把 sess_… 配到 GAEA_PANTHEON_ZCODE_SEED_SESSION）；② GLM 直连路需 Key（GAEA_PANTHEON_ZCODE_API_KEY，或在桌面端 ZCode 里配好 Z.ai/GLM 引擎自动发现）',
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

export { isScript, zcodePersonalProvider, zcodeBuiltinProvider, zcodeCliProviderConfig, zcodeSeedSession, tmpdir }
