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
// 写入门：remember 恒过确认。优先宿主原生审批卡（ctx.approval.request，带审计对，
// 卡面带近邻提示）；审批 seam 到不了人时——完全权限会话（审批策略 never，宿主对审批
// 恒拒答）、没有审批服务、或审批没人应答——回落 ctx.userQuestions 弹问答确认卡
// （ask_user_question 同一条通路，不受审批策略管；子代理发起时挂 live 根代理发问）。
// 两条通路都不通才拒绝写入——V4「未经确认不写」红线不破。config.unattendedWrites=true
// 时 never 会话由插件自决放行（无人值守）。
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
const WAKE_WAIT_MS = 8000 // 检索前等按需引擎拉起的上限：两件并行冷启动约 3–5 秒；等不及走字面臂
const CONFIRM_LABEL = '确认' // 问答确认卡的放行项
const REJECT_LABEL = '拒绝' // 问答确认卡的拒绝项
const REJECT_TEXT = '用户拒绝了这次记忆写入（未保存）。用户说了原因就按原因调整；不要原样重试。'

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
   * live 根代理：ctx.userQuestions 只接受根代理（子代理调用抛 DELEGATED_CALLER），
   * 确认卡要挂在人看得见的根会话上发问。agents 服务给不出（形态不符 / 已不在册）就
   * 返回 undefined，调用方拿发起代理硬试，错误如实回给模型。
   */
  function rootAgentOf(session) {
    const agents = getService('agents')
    if (!agents || typeof agents.get !== 'function') return undefined
    const root = rootSessionOf(session)
    const agent = root ? agents.get(root.id) : undefined
    return agent && agent.session ? agent : undefined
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

  /**
   * 会话的现行预设。读上游 agentPresets 服务的投影（创建时的 header + 之后每条
   * agent-preset/selected），不单看 header：header 记的是「创建时的预设」且不可变，空白草稿
   * 被别的板块认领后只有日志在变（上游 agent-preset-registry/session.ts：「Reconstruction
   * reads the agentPreset Session projection, never the header alone」）。本机日志里带选档
   * 事件的根会话九成 header ≠ 现行（板块草稿被聊天认领是常态）。此前直接读 header，认领后
   * 的会话一直按原板块模式取可见范围（2026-12-26 审计）。取不到服务回落 header。
   */
  function presetOf(session) {
    try {
      const svc = getService('agentPresets')
      const v = svc && typeof svc.presetForSession === 'function' ? svc.presetForSession(session) : undefined
      if (typeof v === 'string' && v) return v
    } catch { /* 服务形态异常：回落 header */ }
    return typeof session?.header?.agentPreset === 'string' ? session.header.agentPreset : undefined
  }

  function scopeOf(session) {
    const rootSession = rootSessionOf(session)
    if (!rootSession?.header) return M.makeScope({})
    return M.makeScope({ mode: presetOf(rootSession), wsPath: currentCwdOf(rootSession) })
  }

  // ── 近邻（存前查「几乎是同一条」）──────────────────────────────────────

  /**
   * 在候选里找与 draft 相近的在用条目：同名（别的归属目录）、同标题是确定性信号；
   * 其余靠本地向量的余弦。没有向量引擎时只剩前两种。判断在调用方，这里只给候选。
   */
  async function neighbors(draft, cands, excludeKey = '') {
    const out = []
    const pool = []
    // 存前查重要用向量：按需引擎睡着时先在后台拉起（不等）——用户看完确认卡时它多半已就绪
    void wakeEngines(0)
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

  /**
   * 唤醒按需引擎（模型中心托管的向量 / 精排，2026-12-26：不再借用 Herdsman）：检索前调。引擎已在跑立即
   * 返回；没在跑就拉起并至多等 waitMs。等不及、起不来（熔断）都不影响检索——走字面臂，拉起在后台继续，
   * 下一次检索就快了。刚拉起就清掉引擎的清单探测缓存（否则一分钟内仍按「没有」算）。
   */
  async function wakeEngines(waitMs) {
    const onDemand = getService('gaeaLocalEngines')
    if (!onDemand || typeof onDemand.wake !== 'function') return
    try {
      const r = await onDemand.wake(['embed', 'rerank'], { waitMs })
      if (r.some((x) => x.ok)) engine.forgetProbes()
    } catch { /* 唤醒只是加速：失败不影响检索 */ }
  }

  /** 这次检索用上了哪几路（诊断与降级提示用）。 */
  const armsOf = (trace) => ({ dense: !!(trace && trace.embedded), rerank: !!(trace && Array.isArray(trace.rerank) && trace.rerank.length) })

  /** 两路引擎没全用上时如实告诉模型：这次不全是混合检索，结果可能不全。 */
  function degradeNote(trace) {
    const used = armsOf(trace)
    if (used.dense && used.rerank) return ''
    const missing = [used.dense ? '' : '向量', used.rerank ? '' : '精排'].filter(Boolean).join('与')
    return `\n\n（注：本次${missing}引擎未就绪，结果可能不全——稍后重试，或到模型中心「引擎管理」页启动${missing}引擎。）`
  }

  /** 混合检索：先唤醒按需引擎，候选补向量（至多两批），再走管线。trace 给了就记中间结果（诊断端点用）。 */
  async function rank(query, cands, maxHits, trace) {
    if (!cands.length) return []
    await wakeEngines(WAKE_WAIT_MS)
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
  const searchVisible = (scope, query, opts) => rank(query, store.visible(scope, { includeInvalid: false }), opts?.maxHits, opts?.trace)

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

  /**
   * 审批门。优先宿主原生审批卡（ctx.approval.request，带审计对；ask 策略）。审批 seam
   * 到不了人时——never 策略（完全权限，宿主对审批恒拒答）、没有审批服务、审批没人应答
   * （unavailable）或审批本身抛错——回落 ctx.userQuestions 弹问答确认卡，两条通路都不通
   * 才拒绝写入（红线：未经确认不写）。unattendedWrites=true 时 never 会话自决放行。
   */
  async function approve(exec, reason) {
    const approval = getService('approval')
    const session = exec.agent.session
    const policy = approval
      ? (typeof approval.overrideOf === 'function' ? approval.overrideOf(session) : undefined) ?? (approval.config && approval.config.policy) ?? 'ask'
      : 'ask'
    if (policy === 'never' && cfg.unattendedWrites) return { ok: true, how: 'unattended' }
    if (approval && typeof approval.request === 'function' && policy !== 'never') {
      try {
        const outcome = await approval.request({ agent: exec.agent, toolName: 'remember', callId: exec.callId, reason, signal: exec.signal })
        if (outcome === 'allowed-once') return { ok: true, how: 'allowed' }
        // cancelled = 用户把审批卡关了/中止了，已表态——不再弹第二张问答卡（2026-12-19 审计）
        if (outcome === 'rejected' || outcome === 'cancelled') return { ok: false, text: REJECT_TEXT }
        // unavailable（没有应答方）与别的非裁决态：问答通路再给一次机会
      } catch {
        // 审批 seam 抛错（回合外等）：同样回落问答通路
      }
    }
    return confirmViaQuestions(exec, reason)
  }

  /** 问答确认卡（ctx.userQuestions）：never 策略与审批 seam 不通时的兜底门。 */
  async function confirmViaQuestions(exec, reason) {
    const uq = getService('userQuestions')
    if (!uq || typeof uq.ask !== 'function') {
      return {
        ok: false,
        text: '未保存：宿主给不出任何可用的确认通道（审批与问答界面都不在），而记忆写入必须经用户确认。'
          + '无人值守场景可把 gaea-memory 的 unattendedWrites 配置成 true 改为免确认写入。',
      }
    }
    // userQuestions 只收根代理：子代理发起的写入把确认卡挂到 live 根代理（人看得见的根会话）。
    const agent = rootAgentOf(exec.agent.session) ?? exec.agent
    try {
      const answer = await uq.ask({
        agent,
        signal: exec.signal,
        questions: [{
          id: 'gaea-memory:confirm',
          question: '确认这次记忆库操作？',
          header: '记忆库',
          detail: reason,
          options: [
            { label: CONFIRM_LABEL, description: '放行这次记忆操作' },
            { label: REJECT_LABEL, description: '不落盘；要说明原因可选「其他」作答' },
          ],
        }],
      })
      const picked = answer && Array.isArray(answer.answers) ? answer.answers[0] : null
      if (picked && Array.isArray(picked.selected) && picked.selected.includes(CONFIRM_LABEL)) return { ok: true, how: 'question' }
      const custom = picked && typeof picked.custom === 'string' ? truncateRunes(M.oneLine(picked.custom), 200).trim() : ''
      if (custom) return { ok: false, text: `未保存：用户没有放行，在确认卡上答复：「${custom}」。按答复调整；不要原样重试。` }
      return { ok: false, text: REJECT_TEXT }
    } catch (e) {
      const code = e && e.code ? String(e.code) : ''
      if (code === 'ASK_ABORTED' || (exec.signal && exec.signal.aborted)) return { ok: false, text: '未保存：确认卡被中止，没有取得用户确认。' }
      return { ok: false, text: `未保存：确认卡没能送达用户（${code || String((e && e.message) || e)}）。无人值守场景可把 gaea-memory 的 unattendedWrites 配置成 true。` }
    }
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
    const trace = {}
    // 2026-12-27 文学场极限测试（fbmy5frv3z③）：limit 传 0 / 11 此前静默接受——钳到
    // 1–10 之后如实注明，模型才知道回来的条数不是它要的。
    const asked = Number(args.limit)
    const limit = Math.min(Math.max(asked || 5, 1), 10)
    const clampNote = Number.isFinite(asked) && asked !== limit
      ? `\n\n（注：limit=${JSON.stringify(args.limit)} 超出 1–10，本次按 ${limit} 条处理。）`
      : ''
    const hits = await searchVisible(scope, query, { maxHits: limit, trace })
    store.touch(hits.map((h) => h.key), 'recall')
    return renderResults(hits) + degradeNote(trace) + clampNote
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
    const trace = {}
    const hits = await rank(query, cands, Math.min(Math.max(Number(p.limit) || 12, 1), 30), trace)
    return { hits: hits.map((h) => ({ ...dto(h.e), score: round(h.score, 4), dense: round(h.dense, 2), coverage: round(h.coverage, 2), reranked: h.reranked })), arms: armsOf(trace) }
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
        return { ...status, pendingVectors: store.pendingVectors(store.all().filter((e) => !e.archivedAt)), gate: { unattendedWrites: !!cfg.unattendedWrites } }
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
  // 运行期上下文时记忆索引也要在。上游 assembleContextFor 恒给 context.session
  //（dsh-agent 的 assemble/refreshContext 两处调用都带），text 只认 session——
  // 旧的 context.agent 兜底分支上游到不了，删（2026-12-19 审计）。
  ctx.effect(() => ctx.systemPrompt.context({
    name: CONTEXT,
    order: CONTEXT_ORDER,
    required: true,
    interpolate: false, // 记忆正文可能含 {{…}}，不参与提示词变量插值
    text: (context) => svc.blockOf(context?.session),
  }), ID + ': context')

  // 已在场的会话（插件热重载、宿主后起）先补上；之后的会话在创建时拼。
  for (const agent of getService('agents')?.list?.() ?? []) void svc.buildBlock(agent?.session)
  // 普通挂法即可（2026-12-26 审计勘误，撤回当天早些时候加的 { global: true }）：agent/created、
  // agent/disposed 的载体是 scopeTarget(agent, agent)，过滤只看「监听器有没有别的 agent 的
  // scope 标签」——agent 是普通对象不是 cordis Service，载体上没有服务隔离过滤；挂在
  // profile 根上的插件不带标签，一律收得到（上游 cua 件给每个新 agent 挂工具就是这个挂法；
  // 12-22～12-25 的会话日志里，没有 agent-preset/selected 事件的新建会话与子代理会话，首轮
  // runtime-context 照样带记忆块）。12-23 progress 记的「插件 ctx.on 收不到」是误诊，当次另有
  // 缘故（同一节就记着 fiber 因缺 inject 声明整支 failed、profile 读盘被炸两起），不是派发
  // 机制。announce 走 ctx.serial，逐个 await 监听器，在交出 agent 之前——这里返回 Promise
  // 即「首个模型步之前拼好」。buildBlock / forgetBlock 自带兜错，不会让 agent 创建失败。
  ctx.on('agent/created', (payload) => svc.buildBlock(payload?.agent?.session))
  // 活体切预设（agent/created 覆盖不到的那条路）：presets.select 作用在已存在的空白 agent
  // 上，不发 agent/created，只落 agent-preset/selected；现行预设变了可见范围（模式）也变，
  // 要重拼。该事件在 setup 里落日志，可能早于 agent 进 agents 登记簿——分几拍轮询等发布。
  // buildBlock 幂等（2 秒内不重复扫）。
  ctx.on('agent-preset/selected', (sessionId) => {
    void (async () => {
      for (const delay of [0, 300, 1000, 2500]) {
        await new Promise((r) => setTimeout(r, delay))
        try {
          const agent = ctx.get('agents')?.get?.(sessionId)
          if (agent?.session) { void svc.buildBlock(agent.session); return }
        } catch { /* 单事件失败不拦会话创建 */ }
      }
    })()
  })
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
