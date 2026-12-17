// 四席定义与探针（2026-12-16 用户拍板：codex（DeepSeek）/ gaea（DeepSeek）/
// grok（Grok Build）/ zcode（GLM）——异构模型家族圆桌）。
//
// 通道（调研实测，本机全部落位）：
//   codex → codex-cli（npm 全局；~/.codex/config.toml 顶层 model_provider=deepseek）
//   gaea  → DSH 本尊：preset-pantheon-gaea 叶子预设子代理（主席 spawn，产出经
//           pantheon_record 落档；本文件只给定义与探针，不负责执行）
//   grok  → Grok Build（Cursor 魔改 Molten）引擎自起宿主 + 命名管道 RPC；spike
//           未通过前 unavailable，回落通道见 runner.js 的 grok 适配器注释
//   zcode → node + 桌面端内置 zcode.cjs（不在 PATH）

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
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
    blurb: '本会话的子代理（pantheon-gaea 叶子预设）：与主席同一引擎，只读边界、禁二次委派。',
  },
  {
    id: 'grok',
    name: 'Grok',
    title: 'Grok 席',
    model: 'Grok（Grok Build）',
    channel: 'grok',
    blurb: 'Grok Build 桌面应用的自起引擎宿主（命名管道）；通道未通时如实显示不可用。',
  },
  {
    id: 'zcode',
    name: 'ZCode',
    title: 'ZCode 席',
    model: 'GLM（ZCode CLI）',
    channel: 'cli',
    blurb: 'ZCode CLI（plan 模式，禁 Agent/Workflow 派生），GLM 家族视角。',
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
const zcodeBuiltinProvider = () => join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Programs', 'ZCode', 'resources', 'config', 'provider', 'zcode-builtin.json')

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
      const entry = zcodeEntryCandidates().find((p) => existsSync(p))
      if (!entry) return { available: false, reason: '未找到桌面端内置 zcode.cjs' }
      const node = resolveOnPath('node')
      if (!node) return { available: false, reason: '找到 zcode.cjs，但未找到 Node.js' }
      // 上游缺口（2026-12-17 实测 CLI 0.18.4）：无头 --prompt 需要会话级模型选择，
      // V4 的内置目录 env 覆盖被 CDN 目录权威判 stale、--model/--intent 旗标不存在。
      // 解锁：GAEA_PANTHEON_ZCODE_SEED_SESSION 给出 TUI 里 /model 建好的种子会话，
      // 席位每轮 --resume 它（同席跨轮续接语义）。
      const seed = String(process.env.GAEA_PANTHEON_ZCODE_SEED_SESSION || '').trim()
      if (seed && /^sess_[A-Za-z0-9_-]+$/.test(seed)) {
        return { available: true, detail: node + ' ' + entry + ' · 种子会话 ' + seed.slice(0, 14) + '…' }
      }
      return { available: false, reason: 'zcode CLI 无头模式缺模型选择通道（上游缺口）——在终端跑一次 zcode、/model 选 GLM 并发一句话，把会话 id（sess_…）配到 GAEA_PANTHEON_ZCODE_SEED_SESSION 即接入' }
    }
  }
  if (def.channel === 'grok') {
    // 通道状态由 runner.js 的 grok 适配器维护（spike 通过后在这里接探活）。
    return { available: false, reason: 'Grok Build 引擎通道未接通（spike 进行中）；可在设置里回落 xAI API 通道' }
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

export { isScript, zcodePersonalProvider, zcodeBuiltinProvider, tmpdir }
