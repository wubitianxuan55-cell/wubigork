// check-acp-seat-models.mjs — 众神殿 Grok 席：预设声明的模型表 ↔ 引擎目录，以及鉴权是否
// 真能送达引擎。两头都对上，席位才开口。
//
// 背景（2026-12-18 真机，Grok 席连续缺席）：vendored dsh-acp-agent 直接拉 `grok agent
// serve`，子进程继承宿主 env；~/.grok/auth.json 是 external 模式，裸起的 grok 自报
// Not signed in。未鉴权的 grok 无权刷新 ~/.grok/models_cache.json 的目录缓存，
// session/new 一直吐旧目录（当时只有 grok-4.6 / 4.5）——预设声明的 grok-4.7 被接管
// 对账拒掉（follow.ts 把声明表第一个模型写成会话的模型选择，selection.ts 拿引擎报告
// 对账：报告覆盖声明表）；模型对上了也开口即 401「no auth context」。
//
// 所以这里用席位在产线上的同一份 env（seats.js armGrokAcpAuth：订阅 OAuth 在位就带上
// 外接鉴权助手）去问引擎「你提供哪些模型」，再与声明表对账：
//   - 声明的默认模型（model）不在引擎报告里 → FAIL（每一轮都会被拒）；
//   - 订阅 OAuth 在位但令牌被 cli-chat-proxy 拒绝 / 助手命令串跑不通 → FAIL（开口即 401）；
//   - 声明表里有引擎目录没有的模型、上下文窗口与引擎报告不一致 → WARN（陈旧行，不挡）。
// 只发 initialize + session/new，不发 prompt，不花令牌；令牌只做一次 /v1/user 身份核验
// （与 vendored 配额胶囊同一个只读接口），不落盘不打印。
// 引擎未安装 → SKIP；未登录订阅 OAuth 且 CLI 自有登录可用 → 只对账模型表。
//
// 用法：node scripts/check-acp-seat-models.mjs            （verify-all 全链与 --checks 都跑）
// 被检树的根 = 脚本所在仓库根（GAEA_ROOT 可改指别的树）；探测代码固定取脚本所在仓库的
// vendored 包。目前只查模型目录由外部引擎拥有的席位（grok：Grok CLI 说了算）；codex /
// zcode 走本仓库自带的桥，模型表由桥自己定义，不查（zcode 的 app-server 与桌面端共享
// ~/.zcode/v2，验证脚本不去碰它）。
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GrokServeTransport } from '../plugins/@goodjin2/dsh-acp-agent/lib/src/transport.js'
import { AcpClient } from '../plugins/@goodjin2/dsh-acp-agent/lib/src/client.js'
import { grokDialect } from '../plugins/@goodjin2/dsh-acp-agent/lib/src/dialects/grok.js'

const scriptRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = (process.env.GAEA_ROOT || scriptRoot).replace(/\\/g, '/')
// 席位的鉴权判定读 $DSH_HOME/xai-oauth.json：被检树自带 home 时按生产口径指过去
if (!String(process.env.DSH_HOME || '').trim() && fs.existsSync(join(root, 'home', 'xai-oauth.json'))) process.env.DSH_HOME = join(root, 'home').replace(/\\/g, '/')
const { armGrokAcpAuth } = await import('../plugins/gaea-pantheon/lib/pantheon/seats.js')
const require = createRequire(join(scriptRoot, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))
const yaml = require('yaml')
// `!!js` 标签只取原文不求值（同 check-patch-yaml）
const parseYaml = (text) => yaml.parse(text, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })
const baseIdOf = (id) => (id.lastIndexOf('[') > 0 && id.endsWith(']') ? id.slice(0, id.lastIndexOf('[')) : id)

// 每个外部引擎：怎么起、怎么读报告
const ENGINES = {
  grok: {
    label: 'Grok CLI',
    async open(command, env) {
      const transport = await GrokServeTransport.create({ command, ...(env ? { env } : {}) })
      return new AcpClient(transport, grokDialect)
    },
    report(reply) {
      const models = reply?.models
      const available = Array.isArray(models?.availableModels) ? models.availableModels : []
      return {
        current: typeof models?.currentModelId === 'string' ? models.currentModelId : undefined,
        models: grokDialect.readModels(reply).map((m) => ({ id: m.id, contextWindow: available.find((a) => a?.modelId === m.id)?._meta?.totalContextTokens })),
      }
    },
  },
}

/** 鉴权核验：助手命令串按席位的方式经 shell 跑得通、交出令牌，且令牌被 cli-chat-proxy 认。
 *  返回 { armed, env, ok, warn, notes[] } */
async function auditAuth() {
  const probeEnv = { ...process.env }
  const armed = armGrokAcpAuth(probeEnv)
  const notes = []
  if (!armed) return { armed: false, env: undefined, ok: true, notes: ['订阅 OAuth 不在位：按 CLI 自有登录裸起（与席位同路）'] }
  const command = probeEnv.GROK_AUTH_PROVIDER_COMMAND
  // 命令串里出现引号就是错：CLI 经 shell 执行，Windows 上引号被原样转义后 cmd 认不出命令
  if (/"/.test(command)) return { armed: true, env: probeEnv, ok: false, notes: ['FAIL: 外接鉴权助手命令串带引号——CLI 经 shell 执行时引号被原样转义，必然「不是内部或外部命令」'] }
  // 按 CLI 的方式把整条命令串交给 shell（Windows 走 cmd，原样传参；其他平台走 sh）
  const run = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + command + '"'], { encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true })
    : spawnSync('sh', ['-c', command], { encoding: 'utf8' })
  const token = String(run.stdout || '').trim()
  if (run.status !== 0 || !token) {
    return { armed: true, env: probeEnv, ok: false, notes: ['FAIL: 外接鉴权助手没有交出令牌（退出码 ' + run.status + (run.stderr ? '；' + String(run.stderr).trim().slice(0, 160) : '') + '）——订阅 OAuth 文件里没有可用 access：到 设置 → 模型提供方 → xAI 重新登录'] }
  }
  try {
    const res = await fetch('https://cli-chat-proxy.grok.com/v1/user?include=subscription', {
      headers: { authorization: 'Bearer ' + token, accept: 'application/json', 'x-grok-client-identifier': 'xai-grok-cli' },
      signal: AbortSignal.timeout(20000),
    })
    if (res.status === 200) return { armed: true, env: probeEnv, ok: true, notes: ['订阅 OAuth 在位：外接鉴权助手随 env 送入（与席位同一条路），命令串经 shell 跑通，令牌经 cli-chat-proxy 身份核验通过'] }
    return { armed: true, env: probeEnv, ok: false, notes: ['FAIL: 订阅令牌被 cli-chat-proxy 拒绝（HTTP ' + res.status + '）——席位开口即 401；到 设置 → 模型提供方 → xAI 重新登录'] }
  } catch (error) {
    return { armed: true, env: probeEnv, ok: true, warn: true, notes: ['WARN: 令牌身份核验没发出去（' + String(error?.message || error).slice(0, 120) + '）——只对账模型表'] }
  }
}

const patchFile = join(root, 'plugins/gaea-pantheon/cordis.patch.yml')
const doc = parseYaml(fs.readFileSync(patchFile, 'utf8'))
const ins = doc.find((entry) => entry.insert)
const bindings = (ins?.insert || []).flatMap((preset) => (preset.config?.plugins || [])
  .filter((plugin) => plugin.name === '@goodjin2/dsh-acp-agent' && ENGINES[plugin.config?.agent])
  .map((plugin) => ({ presetId: preset.config.id, config: plugin.config })))

let failed = false
for (const { presetId, config } of bindings) {
  const engine = ENGINES[config.agent]
  const declared = config.models || []
  const declaredIds = declared.map((m) => baseIdOf(String(m.id)))
  console.log(`acp seat model audit: ${presetId} (${engine.label}) via ${config.command}`)
  if (!fs.existsSync(config.command)) {
    console.log('  SKIP: 引擎未安装——本机该席不可用，无从对账')
    continue
  }
  const auth = await auditAuth()
  for (const note of auth.notes) console.log('  ' + note)
  if (!auth.ok) failed = true
  const cacheFile = join(homedir(), '.grok', 'models_cache.json')
  try {
    const cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
    const ageMin = Math.round((Date.now() - Date.parse(cache.fetched_at)) / 60000)
    console.log(`  目录缓存 ~/.grok/models_cache.json: 抓取于 ${String(cache.fetched_at).slice(0, 19)}Z（${ageMin} 分钟前，auth=${cache.auth_method}）`)
  } catch { /* 没有缓存文件：引擎会在首次已鉴权运行时抓目录 */ }
  let client
  try {
    client = await engine.open(config.command, auth.env)
    const reply = await Promise.race([
      (async () => {
        await client.request('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } })
        client.notify('initialized', {})
        return client.request('session/new', { cwd: root, mcpServers: [] })
      })(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('引擎 45 秒内没有应答 session/new')), 45000)),
    ])
    const report = engine.report(reply)
    const served = report.models.map((m) => baseIdOf(m.id))
    console.log(`  引擎报告: current=${report.current || '-'} available=${served.join(', ') || '(无)'} context=${report.models.map((m) => m.contextWindow || '-').join(', ')}`)
    console.log(`  预设声明: model=${config.model || '-'} models=${declaredIds.join(', ') || '(无)'} context=${declared.map((m) => m.contextWindow).join(', ') || '-'}`)
    const missingDefault = config.model && !served.includes(baseIdOf(String(config.model)))
    if (missingDefault) {
      failed = true
      console.error(`  FAIL: ${presetId} 的默认模型 ${config.model} 不在引擎报告的目录里（引擎报告：${served.join('、') || '无'}）——接管时它会被写成会话的模型选择，每一轮都被拒（席位连续缺席）。成因二选一：席位没有鉴权上下文（引擎不刷新目录缓存，见上面的鉴权行）；或声明表与引擎目录不一致（改 plugins/gaea-pantheon/cordis.patch.yml 里该预设的 model / models，改后重启宿主）。`)
    }
    const stale = declaredIds.filter((id) => !served.includes(id))
    if (stale.length) console.log(`  WARN: 声明表里引擎目录没有的模型（陈旧行）: ${stale.join(', ')}`)
    for (const m of report.models) {
      const row = declared.find((x) => baseIdOf(String(x.id)) === baseIdOf(m.id))
      if (row && m.contextWindow && row.contextWindow !== m.contextWindow) console.log(`  WARN: ${m.id} 上下文窗口声明 ${row.contextWindow}，引擎报告 ${m.contextWindow}`)
    }
    if (!missingDefault) console.log(auth.warn ? '  OK（有 WARN）' : '  OK')
  } catch (error) {
    const message = String(error?.message || error)
    if (/没有应答/.test(message)) {
      // 起了却不应答：席位在产线上同样会卡死，这是要修的故障，不是环境态
      failed = true
      console.error(`  FAIL: ${presetId} 的引擎起了但 45 秒内不应答 session/new（${message.slice(0, 200)}）`)
    } else {
      // 未登录 / 鉴权失败 / 起不来：环境态，如实 SKIP，不当配置漂移
      console.log(`  SKIP: 引擎没有完成 session/new（${message.slice(0, 300)}）——常见于未登录或引擎启动失败；请核对席位探针`)
    }
  } finally {
    try { client?.close() } catch { /* 已关 */ }
  }
}
if (!bindings.length) console.log('acp seat model audit: 预设里没有外部引擎席位，无事可对')
process.exit(failed ? 1 : 0)
