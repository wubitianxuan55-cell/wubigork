// gaea-memory 宿主半边 — 记忆中枢（挂一级导轨「记忆库」）。
//
// 蓝本 = V4 记忆中枢 mnemo（一条记忆一个 Markdown 文件、目录即归属、remember /
// memory_search 两个工具、写入恒过确认）。V5 的三层归属（全局 / 模式 / 工作空间）
// 与可见范围见 lib/model.js；检索见 lib/search.js；本地向量与精排见 lib/engine.js。
//
// 注入口径（2026-12-15 定）：**常驻小索引 + 模型按需检索**。
//   常驻块  每个会话开头拼一次、会话内不变。挂的是 systemPrompt.context（运行期上下文
//           快照）而不是 systemPrompt.section：Gaea 业务人格是 complete:true 的整份系统
//           提示，宿主拼装后只保留那一份 section，别的 section 一律丢掉；上下文快照
//           不受影响（上游 time-context / skill-catalog 同一条路）。
//           内容 = 固化条目正文 + 三层索引行（标题 + 一句钩子 + 引用键）。
//   检索    只在模型调 memory_search 时发生，没有每轮自动召回。
//
// 写入门：remember 走宿主原生审批卡（ctx.approval.request），卡片带近邻提示。完全
// 权限会话（审批策略 never，宿主拒答一切审批）默认拒绝写入；config.unattendedWrites
// =true 才由插件自决放行（V4「未经确认不写」红线，默认不破）。
//
// 面板数据面：connection.fetch.register('/api/gaea-memory')，浏览器同源 POST
// {endpoint, payload}（gaea-toolbox 同款契约）。面板是管理面：不限可见范围。

import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createEngine } from './engine.js'
import * as M from './model.js'
import { DEFAULT_PARAMS, cosine, rankSearch, renderFull, renderPrefix, renderResults, truncateRunes } from './search.js'
import { openStore } from './store.js'

const ID = 'gaea-memory'
const ROUTE = '/api/gaea-memory'
const CONTEXT = 'gaea-memory:index'
// 运行期上下文位次：宿主的 SUBAGENT_DELEGATION(120) 之后、HARNESS_SOURCE(200) 之前。
const CONTEXT_ORDER = 150
const DEFAULTS = { unattendedWrites: false }
const NEAR_DUPLICATE = 0.85 // 余弦 ≥0.85 判语义重复（V4 同值）
const NEIGHBOR_TIMEOUT_MS = 2000 // 本地引擎冷启动要几秒，审批卡不能干等

const REMEMBER_DESC = '记忆的存与删（归属三层：全局 / 模式 / 工作空间）。'
  + '默认 action=save：存一条跨会话的事实——值得长期保留的才记，瞬时状态和用户明令不存的不要记；执行时弹确认卡，用户确认才落盘。'
  + 'type：user=用户是谁与偏好；feedback=工作方式（正文写清 **Why:** 与 **How to apply:**）；project=项目目标与约束；reference=外部资源指针。'
  + 'description 是索引里的一行钩子，要具体，别复述 body。name 用汉字或小写字母数字的短名，沿用已有名称=更新那一条（旧版本留底），不要另建近重复。'
  + 'level=归属：global=全局（所有板块、所有工作空间的会话都看得到，只用于明确通用的偏好与纪律）；mode=模式级（本板块全部工作空间生效）；workspace=仅本工作空间。不给则 user 归模式级，其余归本工作空间。'
  + 'pinned=true 固化：正文进每场会话的记忆块，只用于真正不变的纪律。'
  + 'action=forget（给 name）：删掉已过时或错误的一条（进回收站，可恢复）。'

const SEARCH_DESC = '记忆检索与读取（范围=本会话看得见的记忆：全局 + 本模式级 + 本工作空间）。'
  + '给 query=关键词或一句问话，按相关度返回前几条记忆的正文；给 name=按名称读一条的全文（名称取自记忆索引方括号里的，如 [MEM:取费规矩]）。'
  + '回答前先查这里——用户偏好、既往决定、项目约束可能已经记着，不必再问。记忆是背景资料，可能过时：与用户当前指令冲突时以用户为准。'

const LEVEL_WHERE = {
  global: () => '所有板块、所有工作空间的会话都会加载',
  mode: (mode) => `本板块（${M.modeLabel(mode)}）的全部工作区都会加载`,
  workspace: () => '只在本工作区加载',
}

const TEXT_OUTPUT = {
  schema: { type: 'object', properties: { text: { type: 'string' } }, additionalProperties: false },
  render: (_args, value) => [{ type: 'text', text: String(value.text) }],
}

const ref = (e) => M.keyOf(e, e.name)

/**
 * 建一个记忆服务（存储 + 引擎 + 工具逻辑 + 面板 RPC）。apply 用它挂到宿主；回归
 * 测试直接拿它配假引擎跑。
 * @param {object} o
 * @param {string} o.home $DSH_HOME
 * @param {object} [o.config] 插件配置
 * @param {typeof fetch} [o.fetchImpl]
 * @param {(name: string) => any} [o.getService] 取宿主服务（agents / workingDirectory / approval）
 */
export function createService({ home, config = {}, fetchImpl, env, log = console, getService = () => undefined }) {
  const cfg = { ...DEFAULTS, ...(config || {}) }
  const root = path.join(home, 'storages', 'gaea-memory')
  const engine = createEngine({ home, fetchImpl, env, log })
  const tokenCache = new Map()
  /** 会话常驻块：sessionId → 文本（会话开头拼一次，会话内不变）。 */
  const blocks = new Map()
  let store = null // ready 之后有值
  let live = () => {
    if (!store) throw new Error('记忆库还没打开')
    return store
  }

  const ready = openStore(root, { engine, log }).then((s) => {
    store = s
    log.log(`[gaea-memory] applied: root=${root} entries=${store.size} problems=${store.problems.length}`)
    store.backfill().catch(() => {})
    return s
  })

  // ── 会话归属 ───────────────────────────────────────────────────────────

  /** 沿 parentSession 上溯到根会话：子代理与父会话用同一份记忆。 */
  function rootSessionOf(session) {
    const agents = getService('agents')
    let cur = session
    const seen = new Set()
    for (let i = 0; i < 8; i++) {
      const pid = cur?.header?.parentSession
      if (!pid || seen.has(pid)) break
      seen.add(pid)
      const parent = agents && typeof agents.get === 'function' ? agents.get(pid) : undefined
      const ps = (parent && parent.session) || (parent && parent.header ? parent : null)
      if (!ps) break
      cur = ps
    }
    return cur
  }

  /**
   * 会话的当前目录：优先 workingDirectory 服务，回落 header.cwd。header.cwd 为空时
   * 直接判「无目录」——宿主 get() 在无投影时会回落启动目录，照单全收会把所有无 cwd
   * 会话并进同一个桶。
   */
  function currentCwdOf(session) {
    const headerCwd = typeof session?.header?.cwd === 'string' ? session.header.cwd.trim() : ''
    if (!headerCwd) return ''
    try {
      const svc = getService('workingDirectory')
      const v = svc && typeof svc.get === 'function' ? svc.get(session) : undefined
      if (typeof v === 'string' && v.trim()) return v.trim()
    } catch {
      // 服务形态异常：静默回落 header
    }
    return headerCwd
  }

  function scopeOf(session) {
    const rootSession = rootSessionOf(session)
    if (!rootSession?.header) return M.makeScope({})
    return M.makeScope({ mode: rootSession.header.agentPreset, wsPath: currentCwdOf(rootSession) })
  }

  // ── 近邻（存前查「几乎是同一条」）──────────────────────────────────────

  /**
   * 在候选里找与 draft 相近的在用条目：同名（别的归属目录）、同标题是确定性信号；
   * 其余靠本地向量的余弦。没有向量引擎时只剩前两种。判断在调用方，这里只给候选。
   */
  async function neighbors(draft, cands, excludeKey = '') {
    const out = []
    const pool = []
    const title = M.oneLine(draft.title).toLowerCase()
    for (const c of cands) {
      if (ref(c) === excludeKey) continue
      if (c.name === draft.name) out.push({ e: c, score: 1, sameName: true, exact: true })
      else if (title && M.oneLine(c.title).toLowerCase() === title) out.push({ e: c, score: 1, exact: true })
      else pool.push(c)
    }
    const model = engine.vectorModel()
    if (model && pool.length) {
      const vecs = await engine.embed([truncateRunes(M.entryText(draft), 1500)], NEIGHBOR_TIMEOUT_MS)
      const qv = vecs && vecs[0]
      if (qv) {
        for (const c of pool) {
          const v = store.vectorFor(c, model)
          const score = v ? cosine(qv, v) : 0
          if (score >= NEAR_DUPLICATE) out.push({ e: c, score })
        }
      }
    }
    out.sort((a, b) => Number(b.sameName) - Number(a.sameName) || Number(b.exact) - Number(a.exact) || b.score - a.score || (a.e.name < b.e.name ? -1 : 1))
    return out.slice(0, 3)
  }

  /** 落在 loc 的新条目可能和谁重复：全局条目对所有人可见，所以落任何层都要比；其余只比本模式的。 */
  const nearCandidates = (loc) => store.all().filter((e) => M.isLive(e) && (loc.level === 'global' || e.level === 'global' || e.mode === loc.mode))

  // ── 检索 ───────────────────────────────────────────────────────────────

  /** 混合检索：候选先补向量（至多两批），再走管线。trace 给了就记中间结果（诊断端点用）。 */
  async function rank(query, cands, maxHits, trace) {
    if (!cands.length) return []
    await store.ensureVectors(cands, { maxBatches: 2 })
    const model = engine.vectorModel()
    return rankSearch({
      query,
      cands,
      cache: tokenCache,
      wsNameOf: (e) => e.wsName || e.ws,
      vectorOf: (e) => store.vectorFor(e, model),
      embed: (text, ms) => engine.embed([text], ms).then((r) => (r ? r[0] : null)),
      rerank: engine.bindings().rerank.on ? (q, docs, ms) => engine.rerank(q, docs, ms) : null,
      params: maxHits ? { maxHits } : undefined,
      trace,
    })
  }

  /** 在会话可见集里检索（memory_search 工具用）。 */
  const searchVisible = (scope, query, opts) => rank(query, store.visible(scope, { includeInvalid: false }), opts?.maxHits)

  // ── 写入 ───────────────────────────────────────────────────────────────

  /**
   * 一次写入在落盘前定下的全部内容：归属位置、条目、是否更新已有条目、近邻。
   * 规则（V4 同款）：
   *   工具路径（不给 loc）：name 命中会话可见范围内已有的条目 → 就地更新那一条，归属
   *     跟旧条目；新条目 level 显式照办，不给则 user 归模式级、其余归本工作空间；
   *     会话没有模式时模式级落不下去 → 归全局；没有工作区时 → 归模式级。
   *   面板路径（给 loc）：归属就是 loc；同名只认落在同一位置的旧条目，别处的同名算撞名。
   */
  async function planSave(args, { scope, loc, origin = 'manual', sessionId = '' }) {
    const description = String(args.description ?? '').trim()
    const body = String(args.body ?? '').trim()
    if (!description || !body) {
      // 缺参回显收到的键：模型反复缺同一批键时，键面让它立刻看出哪个键没发出去。
      const missing = description ? 'body' : 'description'
      throw new Error(`${missing} is required（本次收到键：${Object.keys(args || {}).sort().join(', ')}——缺 ${missing} 没送达，多半没发出去或发进了别的键；description=索引里的一行钩子）`)
    }
    const type = M.normalizeType(args.type)
    let name = M.normalizeName(args.name)
    const prev = name ? (loc ? store.get(M.keyOf(loc, name)) : store.visibleGet(scope, name)) : null
    let target = loc
    if (!target) {
      let level = String(args.level ?? '').trim() === '' ? '' : M.normalizeLevel(args.level)
      if (prev) level = prev.level
      if (!level) level = type === 'user' ? 'mode' : 'workspace'
      if (level === 'mode' && !scope.mode) level = 'global'
      if (level === 'workspace' && !scope.ws) level = scope.mode ? 'mode' : 'global'
      target = level === 'global' ? M.locOf('global') : M.locOf(level, scope.mode, scope.ws)
    }
    if (!name) name = M.deriveName(args.title, description, body)
    const prevKey = prev ? ref(prev) : ''
    const conflicts = store.nameConflicts(target, name, prevKey)
    if (conflicts.length) {
      throw new Error(`没有保存：可见范围内已有同名记忆（${conflicts.map(ref).join('、')}）——换一个 name，或改为更新那一条`)
    }
    const entry = {
      name,
      title: String(args.title ?? '').trim(),
      summary: description,
      body,
      type,
      tags: prev && args.tags === undefined ? prev.tags : args.tags,
      pinned: prev && args.pinned === undefined ? prev.pinned : !!args.pinned,
      origin,
      session: M.oneLine(sessionId),
    }
    const near = await neighbors(entry, loc ? nearCandidates(target) : store.visible(scope, { includeInvalid: false }), prevKey)
    return { entry, target, prev, near }
  }

  /** 审批门：ask 策略走宿主审批卡；never 策略（完全权限）宿主拒答，默认拒绝写入。 */
  async function approve(exec, reason) {
    const approval = getService('approval')
    const session = exec.agent.session
    const policy = approval
      ? (typeof approval.overrideOf === 'function' ? approval.overrideOf(session) : undefined) ?? (approval.config && approval.config.policy) ?? 'ask'
      : 'ask'
    if (policy === 'never') {
      if (cfg.unattendedWrites) return { ok: true, how: 'unattended' }
      return {
        ok: false,
        text: '未保存：本会话是完全权限（审批策略 never），宿主不弹审批卡，而记忆写入必须经用户确认。请让用户在「记忆库」面板里手动保存，或把会话切到会询问的权限模式后再试。',
      }
    }
    if (!approval || typeof approval.request !== 'function') {
      return { ok: false, text: '未保存：宿主没有审批服务，记忆写入无法取得用户确认。' }
    }
    let outcome
    try {
      outcome = await approval.request({ agent: exec.agent, toolName: 'remember', callId: exec.callId, reason, signal: exec.signal })
    } catch {
      outcome = 'unavailable'
    }
    if (outcome === 'allowed-once') return { ok: true, how: 'allowed' }
    if (outcome === 'rejected') return { ok: false, text: '用户拒绝了这次记忆写入（未保存）。用户说了原因就按原因调整；不要原样重试。' }
    return { ok: false, text: `未保存：没有取得用户确认（${outcome}）。` }
  }

  /** 审批卡摘要：写入 / 更新哪条、落在哪一层、与哪条已有记忆高度相似。 */
  function approvalSubject(plan) {
    const { entry, target, prev, near } = plan
    const label = M.oneLine(entry.title) || entry.name || entry.summary
    const parts = [`${prev ? `更新记忆：${prev.name}` : '写入记忆：'}${label}`]
    if (entry.summary && entry.summary !== label) parts.push(entry.summary)
    parts.push(`类型 ${entry.type}`, M.LEVEL_LABEL[target.level] + (target.level === 'mode' ? `（${M.modeLabel(target.mode)}）` : ''))
    if (!prev && entry.pinned) parts.push('固化')
    for (const n of near) {
      parts.push(`⚠ 与已有记忆「${M.displayTitle(n.e)}」[${n.e.name}] 高度相似——确认=另存一条；想改那条请拒绝，并让模型沿用名称 ${n.e.name} 去更新`)
    }
    return parts.join(' · ')
  }

  /** remember 工具正文。 */
  async function remember(args, exec) {
    const session = exec.agent?.session
    if (!session) throw new Error('记忆工具拿不到发起调用的会话（exec.agent 缺失）')
    const scope = scopeOf(session)
    const action = String(args.action ?? 'save').trim().toLowerCase()
    if (action === 'forget') {
      const raw = String(args.name ?? '').trim()
      const e = store.visibleGet(scope, M.normalizeName(raw))
      if (!e) throw new Error(`记忆 ${JSON.stringify(raw)} 不存在（名称取自记忆索引的方括号；只读得到本会话可见范围内的记忆）`)
      const gate = await approve(exec, `删除记忆（进回收站，可恢复）：${M.displayTitle(e)} [${e.name}]`)
      if (!gate.ok) return gate.text
      await store.archive(ref(e))
      return `已删除记忆 "${e.name}"（进了回收站，可在记忆库面板恢复；之后的会话不再加载）。`
    }
    if (action !== 'save') throw new Error(`未知 action ${JSON.stringify(args.action)}（save / forget）`)
    const plan = await planSave(args, { scope, origin: 'agent', sessionId: String(session.id ?? '') })
    const gate = await approve(exec, approvalSubject(plan))
    if (!gate.ok) return gate.text
    const saved = await store.save(plan.target, plan.entry, { wsPath: scope.wsPath, wsName: scope.wsName })
    let text = `${plan.prev ? '已更新' : '已存'}记忆（"${saved.name}"；${LEVEL_WHERE[saved.level](saved.mode)}${saved.pinned ? '；固化，正文进每场会话的记忆块' : ''}）。`
    if (plan.near.length) {
      text += `\n注意：它与已有记忆高度相似：${plan.near.map((n) => `「${M.displayTitle(n.e)}」[${n.e.name}]`).join('、')}。内容重复的话，下次沿用那个名称保存就是更新那一条。`
    }
    return text
  }

  /** memory_search 工具正文。 */
  async function memorySearch(args, exec) {
    const session = exec.agent?.session
    if (!session) throw new Error('记忆工具拿不到发起调用的会话（exec.agent 缺失）')
    const scope = scopeOf(session)
    const rawName = String(args.name ?? '').trim()
    if (rawName) {
      const e = store.visibleGet(scope, M.normalizeName(rawName))
      if (!e) throw new Error(`记忆 ${JSON.stringify(rawName)} 不存在（名称取自记忆索引的方括号；只读得到本会话可见范围内的记忆）`)
      store.touch([ref(e)], 'read')
      return renderFull(e)
    }
    const query = String(args.query ?? '').trim()
    if (!query) throw new Error('query 与 name 至少给一个（query=关键词检索，name=按名读全文）')
    const hits = await searchVisible(scope, query, { maxHits: Math.min(Math.max(Number(args.limit) || 5, 1), 10) })
    store.touch(hits.map((h) => h.key), 'recall')
    return renderResults(hits)
  }

  // ── 会话常驻块 ─────────────────────────────────────────────────────────

  /** 给一个会话拼常驻块（会话开头一次）。文件有变动就先重扫（2 秒内不重复扫）。 */
  async function buildBlock(session) {
    if (!session) return { text: '', listed: 0, omitted: 0 }
    try {
      await store.syncIfStale()
      const scope = scopeOf(session)
      const r = renderPrefix({
        scope,
        entries: store.visible(scope),
        useCountOf: (e) => store.useOf(ref(e)).useCount,
      })
      blocks.set(String(session.id), r.text)
      return r
    } catch (err) {
      log.warn('[gaea-memory] 拼会话记忆块失败：' + String((err && err.message) || err))
      return { text: '', listed: 0, omitted: 0 }
    }
  }

  const blockOf = (session) => (session ? blocks.get(String(session.id)) || '' : '')
  const forgetBlock = (session) => {
    if (session) blocks.delete(String(session.id))
  }

  // ── 面板数据面 ─────────────────────────────────────────────────────────

  const wsPathOf = (e) => (e.level === 'workspace' ? store.workspacesOf(e.mode).find((w) => w.ws === e.ws)?.path || '' : '')

  function dto(e) {
    const u = store.useOf(ref(e))
    return {
      key: ref(e),
      name: e.name,
      title: M.displayTitle(e),
      summary: e.summary,
      type: e.type,
      typeLabel: M.TYPE_LABEL[e.type],
      pinned: !!e.pinned,
      tags: e.tags,
      origin: e.origin,
      status: M.statusOf(e),
      level: e.level,
      levelLabel: M.LEVEL_LABEL[e.level],
      mode: e.mode,
      modeLabel: e.mode ? M.modeLabel(e.mode) : '',
      ws: e.ws,
      wsName: e.level === 'workspace' ? e.wsName || e.ws : '',
      wsPath: wsPathOf(e),
      created: e.created,
      updated: e.updated,
      useCount: u.useCount,
      lastUsed: u.lastUsed,
      invalidReason: e.invalidReason,
      supersededBy: e.supersededBy,
      archivedAt: e.archivedAt,
      session: e.session,
    }
  }

  const withBody = (e) => ({ ...dto(e), body: e.body, path: e.path })
  const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d
  const need = (key) => {
    const e = store.get(String(key || ''))
    if (!e) throw new Error('记忆不存在：' + key)
    return e
  }

  /** 面板手写的落点：层级必填；模式层给模式；工作空间层给模式 + 工作区键或路径。 */
  function panelLoc(p) {
    const level = M.normalizeLevel(p.level)
    if (level === 'global') return { loc: M.locOf('global'), wsPath: '', wsName: '' }
    const mode = M.normalizeMode(p.mode)
    if (!mode) throw new Error('模式层与工作空间层必须指定模式')
    if (level === 'mode') return { loc: M.locOf('mode', mode), wsPath: '', wsName: '' }
    let ws = M.safeDirKey(p.ws) ? p.ws : ''
    const wsPath = String(p.wsPath || '').trim()
    let wsName = String(p.wsName || '').trim()
    if (!ws && wsPath) ws = M.workspaceKeyOf(wsPath)
    if (!ws) throw new Error('工作空间层必须指定工作空间（已有的工作区键，或一个路径）')
    if (!wsName) wsName = M.workspaceName(wsPath) || store.workspacesOf(mode).find((w) => w.ws === ws)?.name || ws
    return { loc: M.locOf('workspace', mode, ws), wsPath, wsName }
  }

  /** 「一个落在这个位置上的会话」的可见范围（面板手写时的按名更新、撞名口径）。 */
  const scopeForLoc = (loc) => (loc.level === 'global'
    ? M.makeScope({})
    : M.makeScope({ mode: loc.mode, wsPath: loc.level === 'workspace' ? store.workspacesOf(loc.mode).find((w) => w.ws === loc.ws)?.path || loc.ws : '' }))

  async function panelSave(p) {
    const { loc, wsPath, wsName } = panelLoc(p)
    const plan = await planSave(
      { ...p },
      { scope: scopeForLoc(loc), loc, origin: String(p.origin || '').trim().toLowerCase() === 'imported' ? 'imported' : 'manual' },
    )
    const near = plan.near.map((n) => ({ ...dto(n.e), score: round(n.score, 2), sameName: !!n.sameName }))
    // 与已有记忆高度相似：先不落盘，把选择交回面板（「仍存为新条」/「改为编辑那条」）。
    if (near.length && !p.force) return { saved: false, near, name: plan.entry.name, updating: plan.prev ? dto(plan.prev) : null }
    const saved = await store.save(plan.target, plan.entry, { wsPath, wsName })
    return { saved: true, entry: withBody(saved), near }
  }

  async function panelSearch(p) {
    const query = String(p.query ?? '').trim()
    if (!query) return { hits: [] }
    const cands = store.list({ level: p.level || undefined, mode: p.mode || undefined, ws: p.ws || undefined }).filter(M.isLive)
    const hits = await rank(query, cands, Math.min(Math.max(Number(p.limit) || 12, 1), 30))
    return { hits: hits.map((h) => ({ ...dto(h.e), score: round(h.score, 4), dense: round(h.dense, 2), coverage: round(h.coverage, 2), reranked: h.reranked })) }
  }

  /** 面板 RPC：{endpoint, payload} → 结果；出错抛 Error（外层包成 ok:false）。 */
  async function dispatch(endpoint, payload = {}) {
    switch (endpoint) {
      case 'inventory': {
        // 面板一打开 / 刷新就重扫：手改文件、别的会话写入都能看到。
        await store.sync()
        const b = engine.bindings()
        const liveEntries = store.all().filter((e) => !e.archivedAt)
        return {
          root,
          revision: store.revision,
          entries: store.all().map(dto),
          workspaces: store.workspacesOf(),
          problems: store.problems,
          modes: [...new Set([...Object.keys(M.MODE_LABEL), ...store.all().map((e) => e.mode).filter(Boolean)])].map((m) => ({ mode: m, label: M.modeLabel(m) })),
          engine: { embed: { on: b.embed.on, model: b.embed.model, reason: b.embed.reason }, rerank: { on: b.rerank.on, model: b.rerank.model, reason: b.rerank.reason } },
          pendingVectors: store.pendingVectors(liveEntries),
        }
      }
      case 'status': {
        const status = await engine.status()
        return { ...status, pendingVectors: store.pendingVectors(store.all().filter((e) => !e.archivedAt)) }
      }
      case 'read':
        return { entry: withBody(need(payload.key)) }
      case 'search':
        return panelSearch(payload)
      case 'explain': {
        // 检索诊断（管理面）：逐段给出字面分、向量余弦、精排原始分与保留结果——查「为什么
        // 没命中」、调阈值用。范围同 panelSearch（不限会话可见范围）。
        const query = String(payload.query ?? '').trim()
        const cands = store.list({ level: payload.level || undefined, mode: payload.mode || undefined, ws: payload.ws || undefined }).filter(M.isLive)
        const trace = {}
        const hits = await rank(query, cands, 30, trace)
        return { query, cands: cands.map(ref), trace, hits: hits.map((h) => h.key), params: { ...DEFAULT_PARAMS }, status: await engine.status() }
      }
      case 'save':
        return panelSave(payload)
      case 'update': {
        const e = need(payload.key)
        const patch = {}
        for (const k of ['title', 'summary', 'body', 'type']) if (payload[k] !== undefined) patch[k] = payload[k]
        if (payload.tags !== undefined) patch.tags = payload.tags
        if (!String(payload.body ?? e.body).trim()) throw new Error('正文不能为空')
        return { entry: withBody(await store.save(e, { ...e, ...patch })) }
      }
      case 'setStatus': {
        const e = need(payload.key)
        const action = String(payload.action || '')
        if (action === 'archive') await store.archive(ref(e))
        else if (action === 'unarchive') await store.unarchive(ref(e))
        else if (action === 'invalidate') await store.invalidate(ref(e), String(payload.reason || ''), String(payload.supersededBy || ''))
        else if (action === 'restore') await store.restore(ref(e))
        else throw new Error('未知 action：' + action + '（archive / unarchive / invalidate / restore）')
        return { entry: withBody(need(ref(e))) }
      }
      case 'setPinned':
        return { entry: withBody(await store.setPinned(need(payload.key), payload.pinned !== false)) }
      case 'move': {
        const e = need(payload.key)
        const { loc, wsPath, wsName } = panelLoc(payload)
        return { entry: withBody(await store.move(ref(e), loc, { wsPath, wsName })) }
      }
      case 'purge':
        await store.purge(String(payload.key || ''))
        return { purged: true }
      case 'rebuildVectors': {
        const liveEntries = store.all().filter((e) => !e.archivedAt)
        return { embedded: await store.ensureVectors(liveEntries, { maxBatches: 64 }), pending: store.pendingVectors(liveEntries) }
      }
      case 'preview': {
        // 「某个会话会看到什么」：按模式 + 工作区路径拼常驻块。核对隔离用。
        const scope = M.makeScope({ mode: payload.mode, wsPath: payload.wsPath || payload.ws })
        return { scope, text: renderPrefix({ scope, entries: store.visible(scope), useCountOf: () => 0 }).text, visible: store.visible(scope).map(dto) }
      }
      default:
        throw new Error('未知 endpoint: ' + String(endpoint))
    }
  }

  return {
    ID,
    ROUTE,
    cfg,
    root,
    engine,
    ready,
    scopeOf,
    buildBlock,
    blockOf,
    forgetBlock,
    searchVisible,
    remember,
    memorySearch,
    dispatch,
    get store() {
      return live()
    },
    close: () => {
      if (store) store.close()
      store = null
    },
  }
}

// ── 宿主接线 ─────────────────────────────────────────────────────────────

const REMEMBER_PARAMS = {
  action: { type: 'string', enum: ['save', 'forget'], description: 'save（默认）=存一条；forget=按 name 删一条（进回收站，可恢复）。' },
  level: { type: 'string', enum: M.LEVELS, description: '归属层级：global=全局；mode=模式级，本板块全部工作空间生效；workspace=仅本工作空间。不给=user 归模式级，其余归本工作空间。' },
  name: { type: 'string', description: '引用键：汉字或小写字母、数字、连字符的短名，如 "prefers-concise-answers" 或 "取费规矩"。沿用已有名称=更新那一条，不要另建近重复。不给则从标题或 description 派生。forget 时必填。' },
  title: { type: 'string', description: '简短的人读标题，显示在记忆索引里。不给则用 name。' },
  description: { type: 'string', description: '一行钩子，显示在索引里——未来会话读它来决定要不要打开这条记忆。要具体，别复述 body。' },
  type: { type: 'string', enum: M.TYPES, description: '分类：user=用户是谁与偏好；feedback=工作方式；project=项目目标与约束；reference=外部资源指针。' },
  tags: { type: 'array', items: { type: 'string' }, description: '标签，便于面板筛选。' },
  pinned: { type: 'boolean', description: '固化：正文进每场会话的记忆块。只用于真正不变的纪律；默认 false。' },
  body: { type: 'string', description: '事实本体（Markdown）。feedback 与 project 用 **Why:** 与 **How to apply:** 结构；日期写绝对日期，不写「今天」「最近」。' },
}

const SEARCH_PARAMS = {
  query: { type: 'string', description: '关键词或一句问话（一个或多个词）；与 name 二选一。' },
  name: { type: 'string', description: '记忆名称（索引里方括号中的那个，如 取费规矩）：给了就返回这条的全文。' },
  limit: { type: 'number', description: '检索最多返回几条（1–10，默认 5）。' },
}

export async function apply(ctx, config = {}) {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置：记忆库没有落点')
  const getService = (name) => {
    try {
      return ctx.get(name)
    } catch {
      return undefined
    }
  }
  const svc = createService({ home, config, getService })
  await svc.ready

  ctx.tools.register(defineTool({
    name: 'remember',
    description: REMEMBER_DESC,
    parameters: REMEMBER_PARAMS,
    output: TEXT_OUTPUT,
    execute: async (args, exec) => ({ text: await svc.remember(args, exec) }),
  }))
  ctx.tools.register(defineTool({
    name: 'memory_search',
    description: SEARCH_DESC,
    parameters: SEARCH_PARAMS,
    output: TEXT_OUTPUT,
    execute: async (args, exec) => ({ text: await svc.memorySearch(args, exec) }),
  }))

  // 会话常驻块：每个会话开头拼一次；这里只按会话取现成的文本。挂运行期上下文（不是
  // section——业务人格是 complete 整份提示，会丢掉别的 section）；required：关掉可选
  // 运行期上下文时记忆索引也要在。上游给 text 回调的 context 里带 agent（或 session）。
  ctx.effect(() => ctx.systemPrompt.context({
    name: CONTEXT,
    order: CONTEXT_ORDER,
    required: true,
    interpolate: false, // 记忆正文可能含 {{…}}，不参与提示词变量插值
    text: (context) => svc.blockOf(context?.session ?? context?.agent?.session),
  }), ID + ': context')

  // 已在场的会话（插件热重载、宿主后起）先补上；之后的会话在创建时拼。
  for (const agent of getService('agents')?.list?.() ?? []) void svc.buildBlock(agent?.session)
  // 返回 Promise：宿主会等它跑完再放行首个模型步，首步就带着记忆块。
  ctx.on('agent/created', (payload) => svc.buildBlock(payload?.agent?.session))
  ctx.on('agent/disposed', (payload) => svc.forgetBlock(payload?.agent?.session))

  ctx.effect(() => () => svc.close(), ID + ': store.close')

  const wire = (connection) => {
    if (typeof connection?.fetch?.register !== 'function') return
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
          const value = await svc.dispatch(String(body.endpoint || ''), body.payload || {})
          return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
        }
      },
    })
  }
  ctx.effect(() => {
    const connection = getService('connection')
    if (connection) wire(connection)
  }, ID + ': rpc')
  // connection 晚于本插件激活：ctx.inject 挂（gaea-toolbox 同款）
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? (typeof cctx.get === 'function' ? cctx.get('connection') : undefined)
    if (connection) wire(connection)
  })
}

export const inject = ['tools', 'systemPrompt']
