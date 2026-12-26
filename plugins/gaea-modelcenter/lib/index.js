// gaea-modelcenter host half (M5, 纯宿主——社区插件形态，无旁车)。
//
// 唯一通道：connection.fetch.register('/api/gaea-modelcenter')，浏览器同源
// POST {endpoint, payload}（dsh-skill-mcp-center / dsh-sider-task-reviewer
// 同款）。三域：
//
// ① 板块绑定：按预设绑模型（preset-model 并入后就是本包条目的 config.bindings）。写= ctx.loader.update 热生效
//    （config 整对象替换——cordis-plugin-include applyEntryPatches 的
//    target[key]=value 语义）+ home 层 $DSH_HOME/cordis.patch.yml 顶格覆盖块
//    持久化（重启仍生效；该层在所有 bundle/profile 层之后应用）。模型候选=
//    ctx.llm.listProviders()/listModels()/resolveModelInfo()——与原生「模型」
//    设置页同源（系统规划 §3.11）。绑定目录体检（lib 下 bindingIssues）：
//    getBindings 回 issues、setBindings 拒判得了的无效绑定。
// ② 引擎注册表：引擎种子（V4 modelengine 预置子集 + MiMo/ComfyUI 收编，清单以 lib/engines.js
//    的 SEED_ORDER 为准），存储 $DSH_HOME/storages/gaea-modelcenter/engines.json；
//    Key 走 ctx.credentials（lib/keys.js），面板只回 configured 布尔。
// ③ 能力包绑定：七路能力 engine+model（lib/caps.js，config.json），消费方
//    （portraitgen 等）直接读文件。
// ④ 按需托管的向量 / 精排引擎（lib/embed-proc.js，2026-12-26）：两个 llama-server 进程，记忆检索与
//    方案 / 造价语义检索用时拉起、闲了自停；embed / rerank 两路能力缺省指向它们（index.js
//    migrateOnDemandBindings）。消费方经 ctx.get('gaeaLocalEngines').ensure / wake 唤醒；Go 旁车
//    经回环唤醒口（WAKE_PORT，一行 wake <kind>）。
//
// 与 V4 的偏离（声明）：健康巡检不自动跑（周期真实请求耗云端配额），面板
// 测试按钮按需探；本地引擎进程托管以 dispatch 里成组的 *Status / *Start / *Stop 端点为准
// （生命周期核在 lib/engine-proc.js，各引擎一份 lib/*-proc.js；跨引擎内存互斥卫同在那
// 里——三个 35B 级对话引擎两份同驻会顶满物理内存），没有托管的本地引擎只探活；
// 统计/测评/成本归因不迁。
// 2026-12-13 并插件：preset-model（按预设绑模型）并入本包（lib/preset-bind.js，
// bindings 在本包 bundle patch 行的 config）。
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'

import { createEngineStore, testEngine, probeLocal, nowStamp } from './engines.js'
import { createCapabilityStore, CAPABILITY_NAMES } from './caps.js'
import { bindPresets } from './preset-bind.js'
import * as keys from './keys.js'
import * as xai from './xai-oauth.js'
import * as whirl from './whirl-proc.js'
import * as comfy from './comfyui-proc.js'
import * as breeze from './breeze-proc.js'
import * as llama from './llama-proc.js'
import * as qwenox from './qwenox-proc.js'
import { createEmbedEngines, ENGINE_IDS, KINDS, LOCAL_MODELS } from './embed-proc.js'

export const name = 'gaea-modelcenter'

const ROUTE = '/api/gaea-modelcenter'
const EFFORTS = ['off', 'low', 'high', 'max']
const BUILTIN_KEY_ENGINES = ['xai', 'deepseek', 'glm', 'opencode-go', 'mimo']

let engineStore = null
let capStore = null
let storeReady = null
let localEngineSet = null

// 向量 / 精排按需引擎（宿主内单例；插件重载时随 apply 重建，在跑的引擎进程是 detached 的，新实例接手看护）
const localEngines = () => localEngineSet || (localEngineSet = createEmbedEngines())
// 引擎注册表里哪一行是哪种按需引擎：'' = 不是按需行
const managedKindOf = (e) => (e && e.managed ? (e.id === ENGINE_IDS.embed ? 'embed' : e.id === ENGINE_IDS.rerank ? 'rerank' : '') : '')
const managedHint = (kind) =>
  `${LOCAL_MODELS[kind].label}引擎未运行——它是按需引擎：记忆检索时自动拉起，或到「引擎管理 → 本地进程」点启动`
// 语义检索跑在 Go 旁车里的板块（方案库）：它们的会话一建立就后台唤醒向量与精排
const SIDE_CAR_SEMANTIC_PRESETS = new Set(['cost', 'proposal'])

function storeDir() {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) return null
  return join(home, 'storages', 'gaea-modelcenter')
}

function ensureStores(ctx) {
  if (!storeReady) {
    storeReady = (async () => {
      const dir = storeDir()
      if (!dir) throw new Error('DSH_HOME 未设置，模型中心无存储根')
      engineStore = createEngineStore(dir)
      capStore = createCapabilityStore(dir)
      await engineStore.load()
      await capStore.load()
      return { engineStore, capStore }
    })()
    storeReady.catch(() => {
      storeReady = null
    })
  }
  return storeReady
}

// 向量 / 精排能力绑定迁到本地按需引擎（2026-12-26 用户令「向量与精排改成我们自己按需挂载，不再借用
// herdsman」）：此前两路缺省绑在 Herdsman（8080，起落无常），它不在时记忆检索悄悄退化成纯字面
// （真实库 26 问 10 空）。绑在 herdsman 上或从没绑过的两路改指本地行；用户另选了别的引擎（远端向量
// 服务）的不动。本地行的模型 id 由代码定（换模型后对齐）。每次启动都对一遍（幂等），并顺手把注册表
// 落盘——Go 旁车按 engines.json 的引擎行找地址，等不到下一次面板保存。
async function migrateOnDemandBindings() {
  const { engineStore: engines, capStore: caps } = await ensureStores()
  const current = caps.list()
  const moves = []
  for (const kind of KINDS) {
    const cur = current[kind] || {}
    const want = { engine: ENGINE_IDS[kind], model: LOCAL_MODELS[kind].id }
    if (cur.engine === 'herdsman' || !cur.engine) {
      if (cur.engine !== want.engine || cur.model !== want.model) {
        await caps.set(kind, want.engine, want.model)
        moves.push(`${kind}：${cur.engine ? `${cur.engine}/${cur.model || '?'}` : '未绑定'} → ${want.engine}/${want.model}`)
      }
    } else if (cur.engine === want.engine && cur.model !== want.model) {
      await caps.set(kind, want.engine, want.model)
      moves.push(`${kind}：模型对齐 → ${want.model}`)
    }
  }
  await engines.flush()
  if (moves.length) console.log(`[gaea-modelcenter] 向量 / 精排绑定迁到本地按需引擎：${moves.join('；')}`)
  return moves
}

// ── ① 板块绑定 ──────────────────────────────────────────────────

function findEntryId(ctx, id) {
  const loader = ctx.loader
  if (!loader || typeof loader.entries !== 'function') return null
  let bare = null
  for (const entry of loader.entries()) {
    if (entry.id === id) return entry.id
    if (typeof entry.id === 'string' && entry.id.endsWith(':' + id)) bare = entry.id
  }
  return bare
}

// entryConfigOf 取条目生效配置：运行时树（loader.entries()）上配置在
// entry.options.config（cordis-plugin-loader Entry 类口径），fiber 上的
// .config 是兜底。
function entryConfigOf(entry) {
  return (entry && entry.options && entry.options.config) || entry.config || {}
}

// 板块清单的事实源是运行树里的预设条目（主补丁与 gaea-pantheon 补丁的
// preset-* 行，插件名 @deepseek-ai/dsh-agent-preset），不再硬编码五个——
// code / pantheon / pantheon-gaea 上线后旧清单漏了它们（2026-12-19 审计）。
// disabled 条目（红队两行）不进清单；展示名照 fork-sidebar 板块口径，
// 同板块多预设用后缀区分；没见过的预设亮它自己声明的 name，没有就亮 id。
const PRESET_LABELS = {
  chat: '聊天',
  standard: '编程·标准',
  code: '编程',
  cost: '造价',
  proposal: '方案',
  wenxue: '文学',
  pantheon: '众神殿',
  'pantheon-gaea': '众神殿·Gaea',
}

// ACP 接管席（pantheon-codex / grok / zcode）也是 dsh-agent-preset 条目，但预设
// 插件清单里只有 vendored dsh-acp-agent 的席位绑定：模型由席位绑定声明、
// scripts/check-acp-seat-models.mjs 守，给它们绑 DSH 模型不起作用——不进清单
//（2026-12-19 审计复核补：手搭夹具漏了这三行，真实运行树会把裸 id 亮出来）。
function isAcpSeatPreset(options) {
  const plugins = options.config && Array.isArray(options.config.plugins) ? options.config.plugins : []
  return plugins.some((p) => p && typeof p.name === 'string' && /(?:^|\/)dsh-acp-agent$/.test(p.name))
}

function discoverBoards(ctx) {
  const loader = ctx.loader
  if (!loader || typeof loader.entries !== 'function') return []
  const out = []
  for (const entry of loader.entries()) {
    const options = (entry && entry.options) || {}
    const m = /^preset-([A-Za-z0-9_-]+)$/.exec(typeof options.id === 'string' ? options.id : '')
    if (!m || options.name !== '@deepseek-ai/dsh-agent-preset') continue
    // entry.disabled 是 loader Entry 的 getter（含父链）；裸 options.disabled 兜底
    if (entry.disabled || options.disabled) continue
    if (isAcpSeatPreset(options)) continue
    const cfg = options.config || {}
    const declared = typeof cfg.name === 'string' ? cfg.name.trim() : ''
    const order = Number.isFinite(cfg.order) ? cfg.order : Number.MAX_SAFE_INTEGER
    out.push({ board: PRESET_LABELS[m[1]] || declared || m[1], preset: m[1], order })
  }
  // 与预设选择器同序（声明 order 升序，同序按预设 id），不依赖 loader 的遍历顺序
  return out
    .sort((a, b) => a.order - b.order || (a.preset < b.preset ? -1 : a.preset > b.preset ? 1 : 0))
    .map(({ board, preset }) => ({ board, preset }))
}

function readBindings(ctx) {
  const id = findEntryId(ctx, 'gaea-modelcenter')
  if (!id) return {}
  for (const entry of ctx.loader.entries()) {
    if (entry.id === id) {
      const cfg = entryConfigOf(entry)
      return cfg.bindings && typeof cfg.bindings === 'object' ? cfg.bindings : {}
    }
  }
  return {}
}

function readDefaultModel(ctx) {
  const id = findEntryId(ctx, 'agent-default-model')
  if (!id) return null
  for (const entry of ctx.loader.entries()) {
    if (entry.id === id) {
      const cfg = entryConfigOf(entry)
      return { provider: cfg.provider || '', model: cfg.model || '' }
    }
  }
  return null
}

function validateBindings(bindings) {
  if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) {
    throw new Error('bindings 必须是对象')
  }
  const out = {}
  for (const [preset, row] of Object.entries(bindings)) {
    if (!/^[A-Za-z0-9_-]+$/.test(preset)) throw new Error(`非法预设 id: ${preset}`)
    if (row === null || row === undefined) continue // 删除行=直接省略
    const provider = String(row.provider || '').trim()
    const model = String(row.model || '').trim()
    if (!provider || !model) throw new Error(`预设 ${preset} 缺 provider/model`)
    const entry = { provider, model }
    if (row.reasoningEffort !== undefined && row.reasoningEffort !== null && row.reasoningEffort !== '') {
      const effort = String(row.reasoningEffort)
      if (!EFFORTS.includes(effort)) throw new Error(`预设 ${preset} 推理档非法: ${effort}（可选 ${EFFORTS.join('/')}）`)
      entry.reasoningEffort = effort
    }
    out[preset] = entry
  }
  return out
}

function yamlValue(v) {
  return /^[A-Za-z0-9_.-]+$/.test(v) ? v : JSON.stringify(v)
}

function serializeBindingsBlock(bindings) {
  const lines = ['- id: gaea-modelcenter', '  # gaea-modelcenter 面板写入：按预设绑模型（config 整对象覆盖 bundle/profile 层）', '  config:', '    bindings:']
  const presets = Object.keys(bindings).sort()
  if (presets.length === 0) lines.push('      {}')
  for (const preset of presets) {
    const row = bindings[preset]
    lines.push(`      ${preset}:`)
    lines.push(`        provider: ${yamlValue(row.provider)}`)
    lines.push(`        model: ${yamlValue(row.model)}`)
    if (row.reasoningEffort) lines.push(`        reasoningEffort: ${yamlValue(row.reasoningEffort)}`)
  }
  return lines
}

function removeTopLevelBlock(lines, id) {
  const head = new RegExp(`^- id: ?['"]?${id}['"]?\\s*(?:#.*)?$`)
  for (let i = 0; i < lines.length; i++) {
    if (!head.test(lines[i] || '')) continue
    let end = i + 1
    while (end < lines.length) {
      const text = lines[end] || ''
      if (text.trim() !== '') {
        const own = text.length - text.trimStart().length
        if (own === 0) break // 顶格 = 下一块
      }
      end++
    }
    while (end > i + 1 && (lines[end - 1] || '').trim() === '') end--
    lines.splice(i, end - i)
    return true
  }
  return false
}

// home 层覆盖块另有官方 config-editor 在写（它持同一把写者锁）：读-改-写整段进锁，
// 提交用原子替换——不覆盖对方的改动，也不让宿主 watcher 读到半截文件。
async function writeHomeOverride(bindings) {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置，无法持久化绑定')
  const file = join(home, 'cordis.patch.yml')
  try {
    await withFileLock(file, async () => {
      let text = null
      try {
        text = await readFile(file, 'utf8')
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
      await writeFileAtomic(file, renderHomeOverride(text, bindings), { mode: 0o600 })
    })
  } catch (e) {
    if (e && e.code === 'FILE_LOCK_TIMEOUT') {
      throw new Error('绑定文件正被其他写者占用（插件页回写中）；请稍后重试')
    }
    throw e
  }
  return file
}

function renderHomeOverride(text, bindings) {
  const emptyBindings = Object.keys(bindings).length === 0
  const eol = text !== null && text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text === null ? [] : text.split(/\r?\n/)
  removeTopLevelBlock(lines, 'gaea-modelcenter')
  if (!emptyBindings) {
    const block = serializeBindingsBlock(bindings)
    while (lines.length > 0 && (lines[lines.length - 1] || '').trim() === '') lines.pop()
    if (lines.length > 0) lines.push('')
    lines.push(...block, '')
  }
  return lines.join(eol)
}

async function catalogGroups(ctx) {
  const llm = ctx.get('llm')
  const providers = llm && typeof llm.listProviders === 'function' ? llm.listProviders() : []
  const canList = llm && typeof llm.listModels === 'function'
  const groups = await Promise.all(providers.map(async (provider) => {
    const id = typeof provider === 'string' ? provider : provider.id
    const name = typeof provider === 'string' ? provider : (provider.displayName || provider.name || provider.id)
    if (!id) return null
    let models = []
    try {
      if (canList) {
        const listed = await llm.listModels(id)
        models = (listed || []).map((m) => {
          const mid = typeof m === 'string' ? m : m.id
          return { id: mid, label: (typeof m === 'object' && (m.displayName || m.label || m.name)) || mid }
        }).filter((m) => m.id)
      }
    } catch (e) {
      return { id, name, models: [], error: String((e && e.message) || e) }
    }
    return { id, name, models }
  }))
  return groups.filter((g) => g && (g.models.length > 0 || g.error))
}

// bindingIssues 绑定目录体检（2026-12-14）：逐行问 llm.isModelInCatalog。只有
// 「路由在册 + 目录读得出 + 目录里没有这个模型」判为 not-in-catalog（写链上可拒）；
// 路由未注册 / 目录读不出 / 目录为空都判不了，只回告警不拦（本地引擎离线时常见）。
// 由来：DeepSeek 账号目录把 deepseek-chat 换成 deepseek-v4-pro，钉旧 id 的绑定
// select() 不报错、新会话却落到「请选择模型」——core 路由接受未列目录的模型 id，
// 宿主不替我们拦。preset 为 DEFAULT_PRESET 的行查的是全局默认模型（agent-default-model）。
const DEFAULT_PRESET = '(default)'

async function bindingIssues(ctx, bindings, defaultModel) {
  const llm = ctx.get('llm')
  const rows = [
    ...Object.entries(bindings || {}).map(([preset, row]) => ({ preset, row })),
    ...(defaultModel && defaultModel.provider && defaultModel.model ? [{ preset: DEFAULT_PRESET, row: defaultModel }] : []),
  ].filter(({ row }) => row && row.provider && row.model)
  if (!llm || typeof llm.isModelInCatalog !== 'function' || rows.length === 0) return []
  let registered = []
  try {
    registered = (llm.listProviders() || []).map((p) => (typeof p === 'string' ? p : p.id))
  } catch {
    return []
  }
  const issues = []
  for (const { preset, row } of rows) {
    const base = { preset, provider: row.provider, model: row.model }
    if (!registered.includes(row.provider)) {
      issues.push({ ...base, kind: 'provider-unregistered', candidates: [] })
      continue
    }
    let inCatalog
    try {
      inCatalog = await llm.isModelInCatalog(row.provider, row.model)
    } catch (e) {
      issues.push({ ...base, kind: 'catalog-error', candidates: [], detail: String((e && e.message) || e) })
      continue
    }
    if (inCatalog) continue
    let candidates = []
    try {
      candidates = (await llm.listModels(row.provider)).map((m) => m.id).filter(Boolean)
    } catch { /* 候选拿不到就空着，判定不受影响 */ }
    issues.push({ ...base, kind: candidates.length ? 'not-in-catalog' : 'catalog-empty', candidates })
  }
  return issues
}

const issueText = (issue) =>
  `预设 ${issue.preset} 的 ${issue.provider}/${issue.model} 不在当前模型目录`
  + (issue.candidates.length ? `（现有：${issue.candidates.join(', ')}）` : '')

// ── ②③ 引擎与能力端点 ───────────────────────────────────────────

// engineCredential 引擎取 Key 的统一口：xAI 走订阅 OAuth（dsh-xai-oauth 插件
// 注入 XAI_OAUTH_TOKEN）/手贴 Key/env 兜底链（lib/xai-oauth.js），其余引擎走
// keys.js 单引用。
async function engineCredential(ctx, engineId) {
  if (engineId === 'xai') {
    const resolved = await xai.resolveXaiCredential(ctx)
    return resolved.key
  }
  return keys.getKey(ctx, engineId)
}

async function dispatch(ctx, body) {
  const endpoint = body && body.endpoint
  const payload = (body && body.payload) || {}

  // -- 绑定 --
  if (endpoint === 'getBindings') {
    const bindings = readBindings(ctx)
    const defaultModel = readDefaultModel(ctx)
    // 体检失败不拖垮读链：目录服务暂时不可用时 issues 为空，面板按无告警渲染。
    let issues = []
    try {
      issues = await bindingIssues(ctx, bindings, defaultModel)
    } catch { /* 同上 */ }
    return {
      bindings,
      defaultModel,
      issues,
      boards: discoverBoards(ctx),
    }
  }
  if (endpoint === 'setBindings') {
    const bindings = validateBindings(payload.bindings)
    const id = findEntryId(ctx, 'gaea-modelcenter')
    if (!id) throw new Error('gaea-modelcenter 条目不在运行树中（插件未挂载？）')
    // 目录闸：判得了的无效绑定当场拒——存进去的新会话会钉在发不出消息的模型上。
    const dead = (await bindingIssues(ctx, bindings, null)).filter((issue) => issue.kind === 'not-in-catalog')
    if (dead.length > 0) throw new Error(`绑定未保存：${dead.map(issueText).join('；')}。请改选在位模型。`)
    // 热生效：config 整对象替换触发 ordinary update（dispose→重挂载，
    // ctx.on 监听器由 cordis 自动回收重建）。
    await ctx.loader.update(id, { config: { bindings } })
    // 热生效与持久化是两步：持久化失败时热生效已发生，报错必须如实区分——
    // 旧文案笼统说「未保存」会让人以为这次保存全没落上（2026-12-19 审计）。
    try {
      const file = await writeHomeOverride(bindings)
      return { bindings, homePatch: file }
    } catch (e) {
      throw new Error(`绑定已热生效（当前运行中的宿主新会话即用新绑定），但持久化失败：${String((e && e.message) || e)}——重启后失效，请稍后重试保存。`)
    }
  }
  if (endpoint === 'getModels') {
    return { providers: await catalogGroups(ctx) }
  }

  // -- 引擎 --
  const { engineStore: store } = await ensureStores(ctx)
  if (endpoint === 'listEngines') {
    return { engines: store.list() }
  }
  // routeCatalogOf 路由感知目录（2026-12-13 补，用户报「模型一览没有 DeepSeek」）：
  // 直连 Key 未配置但对话路由在线（deepseek-account 等）时，目录取路由档——
  // 账号/订阅路由的模型就是该引擎实际可用的模型；kind 按 ClassifyModelKind 补。
  const routeCatalogOf = async (id, engineRow) => {
    try {
      const { hasKey } = await import('./keys.js')
      const { classifyModelKind } = await import('./engines.js')
      if (await hasKey(ctx, id)) return null // 有直连 Key：目录走真探测
      if (engineRow && engineRow.type === 'xai') return null // xai 订阅 token 直连测试本身能拉全目录
      const providers = await catalogGroups(ctx)
      const route = providers.find((p) => p.id === id || p.id === id + '-account')
      if (!route || route.models.length === 0) return null
      const type = engineRow ? engineRow.type : id
      return route.models.map((m) => ({ id: m.id, kind: classifyModelKind(type, m.id), name: m.id }))
    } catch {
      return null
    }
  }
  if (endpoint === 'testEngine') {
    const id = String(payload.id || '')
    const apiKeyFor = (eid) => engineCredential(ctx, eid)
    // 路由感知测试（2026-12-13 补，用户报 DeepSeek 连接失败）：直连 Key 未配置
    // 但对话路由（ctx.llm.listProviders，账号插件/订阅注入）在线时，引擎经该
    // 路由真实可用——测试即回「经路由连通」态，不再裸探 api（无 Key 必 401，
    // 且账号体系是 platform.deepseek.com + x-dsh-auth-token 独立协议，不宜在
    // 面板复刻）。有直连 Key 仍走真探测（测的是 Key 与地址本身）。
    const { hasKey } = await import('./keys.js')
    const { localEngineDown } = await import('./engines.js')
    // 按需托管的向量 / 精排：没在跑时「测试连接」顺手拉起——测的是真实可用性，不是一句 fetch failed。
    const managedKind = managedKindOf(store.get(id))
    if (managedKind) {
      const r = await localEngines().ensure(managedKind, { waitMs: 30_000 })
      if (!r.ok) {
        const failed = { id, connected: false, modelCount: 0, error: r.error || managedHint(managedKind), lastChecked: nowStamp(), latencyMs: 0 }
        await store.setStatus(id, failed)
        throw Object.assign(new Error(failed.error), { status: failed })
      }
    }
    let route = null
    try {
      const hasDirect = await hasKey(ctx, id)
      if (!hasDirect) {
        const providers = await catalogGroups(ctx)
        route = providers.find((p) => p.id === id || p.id === id + '-account') || null
      }
    } catch { /* 路由探测失败：落到直连测试，错误如实 */ }
    if (route && route.models.length > 0) {
      const engineRow = store.get(id)
      // 本地引擎的路由是纯配置、恒在册——路由在线不等于引擎在线（2026-12-26 审计：此前四张
      // 自托管卡引擎停着也回「经路由连通」，假状态还落进 engines.json）。先探端口；没在听就
      // 如实落失败态并上抛，不落到直连测试（无 Key 必败，报出来的还是一句 fetch failed）。
      const down = await localEngineDown(engineRow)
      if (down) {
        const failed = { id, connected: false, modelCount: 0, error: down, lastChecked: nowStamp(), latencyMs: 0 }
        await store.setStatus(id, failed)
        throw Object.assign(new Error(down), { status: failed })
      }
      const status = {
        id, connected: true, modelCount: route.models.length,
        via: `route:${route.id}`, lastChecked: nowStamp(), latencyMs: 0,
      }
      // 目录同拍回填（用户报「模型一览没有 DeepSeek」）：路由档即该引擎
      // 实际可用模型，落 engines.json 供模型目录/绑定下拉消费。
      const catalog = await routeCatalogOf(id, engineRow)
      if (catalog && catalog.length) await store.setModels(id, catalog)
      await store.setStatus(id, status)
      return { status }
    }
    // testEngine 抛错时带 .status（失败态已落卡）——原样上抛让面板显示错误。
    const status = await testEngine(store, id, apiKeyFor)
    return { status }
  }
  if (endpoint === 'refreshEngine') {
    const id = String(payload.id || '')
    const e = store.get(id)
    if (!e) throw new Error(`引擎 ${id} 不存在`)
    const { fetchModels, localEngineDown } = await import('./engines.js')
    // 按需引擎没在跑：如实报（刷新目录是轻操作，不顺手拉起；拉起走「测试连接」或检索时的唤醒）
    const managedKind = managedKindOf(e)
    if (managedKind && !(await localEngines().status(managedKind)).ready) throw new Error(managedHint(managedKind))
    // 路由感知刷目录：直连 Key 未配置且路由在线 → 目录取路由档（同 testEngine）。本地引擎
    // 没在听时如实报、不动已存的目录（路由档是声明模型，引擎没跑拉不到真目录）。
    const routeModels = await routeCatalogOf(id, e)
    if (routeModels && routeModels.length) {
      const down = await localEngineDown(e)
      if (down) throw new Error(down)
      await store.setModels(id, routeModels)
      return { count: routeModels.length, models: routeModels, via: 'route' }
    }
    const apiKey = await engineCredential(ctx, id)
    const models = await fetchModels(e, apiKey)
    await store.setModels(id, models)
    return { count: models.length, models }
  }
  if (endpoint === 'saveEngine') {
    await store.savePatch(payload)
    return { ok: true }
  }
  // updateCustomEngine / setDefaultModel 两端点已删（2026-12-19 审计）：面板与
  // 冒烟零引用的死 RPC（改地址走 saveEngine、默认模型走 agent-default-model 条目）。
  if (endpoint === 'addCustomEngine') {
    const id = await store.addCustom(payload)
    if (payload.apiKey) await keys.setKey(ctx, id, String(payload.apiKey))
    return { id }
  }
  if (endpoint === 'removeCustomEngine') {
    const id = String(payload.id || '')
    await store.removeCustom(id)
    await keys.clearKey(ctx, id)
    return { ok: true }
  }

  // -- Key --
  if (endpoint === 'xaiAuthStatus') {
    return await xai.xaiAuthStatus(ctx, storeDir())
  }
  if (endpoint === 'listKeys') {
    const { engineStore: s } = await ensureStores(ctx)
    const ids = [...BUILTIN_KEY_ENGINES, ...s.list().filter((e) => e.type === 'custom').map((e) => e.id)]
    return { keys: await keys.keyStatuses(ctx, ids) }
  }
  if (endpoint === 'setKey') {
    await keys.setKey(ctx, String(payload.engine || ''), String(payload.key || ''))
    return { ok: true }
  }

  // -- 能力包 --
  const { capStore: caps } = await ensureStores(ctx)
  if (endpoint === 'listCapabilities') {
    return { capabilities: caps.list(), names: CAPABILITY_NAMES }
  }
  if (endpoint === 'setCapability') {
    await caps.set(String(payload.capability || ''), payload.engine, payload.model)
    return { capabilities: caps.list() }
  }

  // -- 本地探活 --
  if (endpoint === 'probeLocal') {
    return { local: await probeLocal(store) }
  }

  // -- 本地引擎进程托管（whirl / comfyui / breeze / llama / qwenox 各三端点；strata 同构待迁） --
  if (endpoint === 'whirlStatus') {
    return await whirl.whirlStatus()
  }
  if (endpoint === 'whirlStart') {
    return await whirl.whirlStart(payload.profile)
  }
  if (endpoint === 'whirlStop') {
    return await whirl.whirlStop()
  }

  // -- ComfyUI 进程托管（whirl 同构；绘梦 ComfyUI 链的引擎位） --
  if (endpoint === 'comfyStatus') {
    return await comfy.comfyStatus()
  }
  if (endpoint === 'comfyStart') {
    return await comfy.comfyStart()
  }
  if (endpoint === 'comfyStop') {
    return await comfy.comfyStop()
  }

  // -- Breeze 进程托管（朗读 / 绘梦配音的本机语音引擎；默认不跑，面板启停） --
  if (endpoint === 'breezeStatus') {
    return await breeze.breezeStatus()
  }
  if (endpoint === 'breezeStart') {
    return await breeze.breezeStart()
  }
  if (endpoint === 'breezeStop') {
    return await breeze.breezeStop()
  }

  // -- Llama 进程托管（2026-12-22 接入：engine-proc 核上首个新档，V4 qwen35_proc 口径） --
  if (endpoint === 'llamaStatus') {
    return await llama.llamaStatus()
  }
  if (endpoint === 'llamaStart') {
    return await llama.llamaStart(payload.profile)
  }
  if (endpoint === 'llamaStop') {
    return await llama.llamaStop()
  }

  // -- Qwenox 进程托管（2026-12-25 接入：fork 运行包经 bash start_win.sh，双端口） --
  if (endpoint === 'qwenoxStatus') {
    return await qwenox.qwenoxStatus()
  }
  if (endpoint === 'qwenoxStart') {
    return await qwenox.qwenoxStart(payload.profile)
  }
  if (endpoint === 'qwenoxStop') {
    return await qwenox.qwenoxStop()
  }

  // -- 向量 / 精排按需引擎（lib/embed-proc.js：按需拉起、空闲自停、失败熔断；与对话引擎不互斥） --
  if (endpoint === 'localEnginesStatus') {
    const engines = await Promise.all(KINDS.map((k) => localEngines().status(k)))
    return { engines }
  }
  if (endpoint === 'localEngineEnsure') {
    // 消费方（面板检索预览等）用：{ kind, waitMs } → ensure 结果（ok=false 时带 reason / error，调用方走字面臂）
    const kind = String(payload.kind || '')
    if (!KINDS.includes(kind)) throw new Error(`未知的引擎种类 ${kind}（embed / rerank）`)
    return await localEngines().ensure(kind, { waitMs: Math.max(0, Number(payload.waitMs) || 0) })
  }
  if (endpoint === 'localEngineStart') {
    const kind = String(payload.kind || '')
    if (!KINDS.includes(kind)) throw new Error(`未知的引擎种类 ${kind}（embed / rerank）`)
    return await localEngines().start(kind)
  }
  if (endpoint === 'localEngineStop') {
    const kind = String(payload.kind || '')
    if (!KINDS.includes(kind)) throw new Error(`未知的引擎种类 ${kind}（embed / rerank）`)
    return await localEngines().stop(kind)
  }

  throw new Error(`未知端点: ${endpoint}`)
}

function registerRpc(ctx) {
  const wire = (connection) => {
    if (connection && typeof connection.fetch?.register === 'function') {
      connection.fetch.register({
        path: ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async (request) => {
          let body
          try {
            body = await request.json()
          } catch {
            return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: 'request body must be JSON' } }), { headers: { 'content-type': 'application/json' } })
          }
          try {
            const value = await dispatch(ctx, body)
            return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
          } catch (e) {
            return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
          }
        },
      })
      return
    }
    if (connection && typeof connection.rpc?.handle === 'function') {
      connection.rpc.handle('/gaea-modelcenter', (endpoint, payload) => dispatch(ctx, { endpoint, payload }))
    }
  }
  // connection 晚于本插件激活：ctx.inject 挂（skill-mcp-center 同款）。
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? cctx.get?.('connection')
    if (connection) wire(connection)
  })
}

export const inject = ['loader']

export function apply(ctx, config) {
  ctx.effect(() => registerRpc(ctx), 'gaea-modelcenter: bindings rpc')
  void ensureStores(ctx)
    .then(migrateOnDemandBindings)
    .catch((e) => {
      console.warn('[gaea-modelcenter] store init failed:', e?.message || e)
    })
  // 向量 / 精排按需引擎：消费方的唯一入口是服务 gaeaLocalEngines（记忆插件检索前 ensure / wake）。
  // 服务随本插件的 fiber 提供、回收即撤。
  const onDemand = localEngines()
  if (typeof ctx.provide === 'function') {
    ctx.provide('gaeaLocalEngines', {
      ensure: (kind, opts) => onDemand.ensure(kind, opts),
      wake: (kinds, opts) => onDemand.wake(kinds, opts),
      status: (kind) => onDemand.status(kind),
      kinds: KINDS,
      ids: ENGINE_IDS,
      models: LOCAL_MODELS,
    })
  }
  // 旁车唤醒口：Go 旁车（造价库 / 方案库的语义检索）发请求前往回环 WAKE_PORT 写一行就叫醒引擎——
  // 引擎空闲自停后，长会话里的旁车检索不必等下一次会话建立才恢复语义路。测试可用环境变量关掉。
  if (onDemand.wakePort > 0) {
    onDemand.openWake().then((r) => {
      if (!r.port) console.warn('[gaea-modelcenter] 向量 / 精排唤醒口未开：旁车在引擎睡着时只能走关键词路')
    })
  }
  // 造价 / 方案会话一建立就在后台唤醒两件引擎：这两个板块的语义检索在 Go 旁车里，等它第一次用才
  // 叫醒就晚几秒（旁车自己也会经唤醒口叫，见上）。空白会话后来被这两个板块认领的（agent-preset/selected）
  // 同样算。现行预设读上游投影，不单看创建时的 header（2026-12-26）。
  ctx.on('agent/created', (payload) => wakeForSideCar(payload?.agent?.session))
  ctx.on('agent-preset/selected', (_sessionId, preset) => {
    if (SIDE_CAR_SEMANTIC_PRESETS.has(String(preset || ''))) void onDemand.wake(KINDS, { waitMs: 0 })
  })
  function wakeForSideCar(session) {
    if (!session) return
    let preset = ''
    try {
      preset = String(ctx.get('agentPresets')?.presetForSession?.(session) || '')
    } catch {
      preset = ''
    }
    if (SIDE_CAR_SEMANTIC_PRESETS.has(preset)) void onDemand.wake(KINDS, { waitMs: 0 })
  }
  ctx.effect(() => () => {
    void onDemand.dispose()
    if (localEngineSet === onDemand) localEngineSet = null
  }, 'gaea-modelcenter: on-demand engines')
  // 按预设绑模型（原 preset-model 插件，2026-12-13 并入）：config.bindings 在本包
  // 的 bundle patch 行配置（lib/preset-bind.js）。
  if (config && config.bindings) bindPresets(ctx, config)
}

// homedir 目前未用（存储根一律 DSH_HOME）；保留导入会引 lint 噪音——显式标注。
void homedir
