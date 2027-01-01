// gaea-selfevo 宿主半边 — 模型自主反馈通道（2026-12-25，V4 ai_feedback 蒸馏；
// 2027-01-01 由反馈插件 gaea-feedback 改名，工具名与桌面用户反馈路由不随改）。
//
// 「收敛期告别」后自我进化主线的采集件：会话模型（父代理与子代理都可用——工具是
// 根级注册，全部预设含子代理预设都在工具面里）发现缺陷、摩擦、缺失能力、建议增删改
// 时自主调用 ai_feedback 提交；反馈进 home/storages/gaea-selfevo/model/（一条一
// JSON），由 ZCode 夜间自动化按 docs/gaea-selfevo-night.md 消化（核实→修→测→提交
// →晨报）。
//
// 两条 V4 定调红线照守：
//   1. 反馈不是记忆——永不注入任何模型上下文：本插件不挂 systemPrompt、不读池回灌；
//   2. 提不提由模型自主决定——不问用户、不走确认卡（提交是零副作用写自家存储）。
//
// 对象域不限于工具（2026-12-25 用户令）：技能 / 提示词 / 插件 / MCP / 界面 / 工作流 /
// 模型皆可反馈，性质含建议增（missing）/减（excess）/改（change）。定位两维：
// target（对象域）+ targetName（具体名，如 remember、pantheon-chair、gaea-memory、
// mcp__gaea-cost__cost_project）。
//
// 上下文程序附带、不信模型自报（V4 实盘：模型自报板块 6 条错 4 条）：预设、调用会话
// id、根会话 id（子代理沿 parentSession 上溯）、模型，全部插件侧取。

import { defineTool } from '@deepseek-ai/dsh-tools'
import { openStore, prepareDraft, isKnownId, TARGETS, KINDS } from './core.js'
import fs from 'node:fs'
import path from 'node:path'

const ID = 'gaea-selfevo'
const SELFEVO_ROUTE = '/api/gaea-selfevo'

const FEEDBACK_DESC = '向 Gaea 开发者提交一条自主反馈（自我进化流水线的进料口）。什么时候提交由你自己判断：'
  + '工具/技能/提示词/插件/MCP/界面/工作流/模型行为出了 bug、做起来别扭、缺一个应有能力、'
  + '某个能力多余该删、某个默认值该改——就提交一条，不必询问用户，也不要为寻常小事刷屏'
  + '（同一问题重复提交会被自动合并计数）。'
  // 2026-12-26：首夜两批文学会话把这里当书稿记事本（角色卡排期、时间线回写协调），
  // 夜间代理只能 wontfix——把「什么算反馈」的边界写进描述。
  + '只提 Gaea 自身的工程/产品问题。手头任务里的内容协调（书稿情节与角色设定、资料对账、'
  + '业务判断等）不是反馈——在你自己的工作步骤里处理，不要记到这里。'
  // 2027-01-01「提高模型的反馈」批：①触发教学——工具描述是随清单常驻的唯一教学面（每会话已付费），
  // 给每类一个触发场景，把报得最少的四类（prompt/guardrail/memory/subagent）带出来；
  // ②证据要求写明后果（核实不过=wontfix，模型才知道 detail 短的代价）；
  // ③收尾回看提示（摩擦在任务途中蒸发是漏报主因）。
  + '对象域 target 按 harness 组件对号入座，常见触发：提示词/人设与实际行为矛盾→prompt；'
  + '常驻规则缺失、过时或被无视（AGENTS 规范块、红线文本这类每轮都生效的约束）→guardrail；'
  + '记住/检索/注入行为不对→memory；工具报错、参数别扭、指导文案误导→tool；技能缺触发或步骤缺→skill；'
  + '该脚本化的重复手工操作→script；子代理委派丢上下文或回传不全→subagent；插件→plugin；MCP 旁车与服务→mcp；'
  + '界面/面板→ui；工作流→workflow；模型行为→model。拿不准就用 other，别硬塞。'
  + 'targetName=具体对象名（如 remember、pantheon-chair、gaea-memory、mcp__gaea-cost__cost_project），能点名就点名。'
  + 'kind=性质：bug=缺陷/friction=摩擦/missing=建议增/excess=建议减/change=建议改/other。'
  + '提高消化速度：detail 带复现步骤、触发场景或报错首行，建议类写理由与预期收益——'
  + '证据写不清的反馈夜里核实不过，只会被搁置。'
  + '长任务收尾前回看一遍这轮的摩擦，有值得记的就提交；父代理与子代理都可以（子代理自动带根会话归属）。'
  + '提交后继续手头工作——反馈不会收到即时回复，它进夜间消化流水线，由开发者代理核实、修复并在次日晨报交代。'

const FEEDBACK_PARAMS = {
  title: { type: 'string', description: '一句话标题（≤120 字），人读的索引行。' },
  detail: { type: 'string', description: '正文：现象、复现或触发场景、期望与实际的差距；建议类写理由与预期收益。≤8KiB，超出截断。' },
  target: { type: 'string', enum: TARGETS, description: '对象域：tool=工具；skill=技能；prompt=提示词/人设；plugin=插件；mcp=MCP 旁车与服务；ui=界面/面板；workflow=工作流/流程；model=模型行为；other。不给=other。' },
  targetName: { type: 'string', description: '具体对象名（工具名/技能名/插件名/MCP 服务名/预设名），定位用；泛泛而谈可不填。' },
  kind: { type: 'string', enum: KINDS, description: '性质：bug=缺陷；friction=摩擦（能用但别扭）；missing=建议增；excess=建议减；change=建议改；other。不给=other。' },
  severity: { type: 'string', enum: ['low', 'medium', 'high'], description: '严重度：high=挡路/出错；medium=明显碍事；low=锦上添花。不给=medium。' },
}

const TEXT_OUTPUT = {
  schema: { type: 'object', properties: { text: { type: 'string' } }, additionalProperties: false },
  render: (_args, value) => [{ type: 'text', text: String(value.text) }],
}

/**
 * 建一个反馈服务（池 + 提交逻辑）。apply 用它挂到宿主；回归测试直接拿它跑。
 * @param {object} o
 * @param {string} o.home $DSH_HOME
 * @param {(name: string) => any} [o.getService] 取宿主服务（agents）
 * @param {console} [o.log]
 */
export function createService({ home, log = console, getService = () => undefined }) {
  const feedbackRoot = path.join(home, 'storages', 'gaea-selfevo')
  const root = path.join(feedbackRoot, 'model')
  const archiveRoot = path.join(feedbackRoot, 'archive', 'model')
  let store = null
  const ready = Promise.resolve().then(() => {
    store = openStore(root, log, { archiveRoot })
    log.log(`[gaea-selfevo] applied: root=${root} items=${store.size} archived=${store.archivedSize} problems=${store.problems.length}`)
    return store
  })
  const live = () => {
    if (!store) throw new Error('反馈池还没打开')
    return store
  }

  /** 沿 parentSession 上溯到根会话 id（子代理提交时归属到父会话；gaea-memory 同款走法）。 */
  function rootSessionIdOf(session) {
    const agents = getService('agents')
    let cur = session
    let last = ''
    const seen = new Set()
    for (let i = 0; i < 8; i++) {
      last = cur?.header?.sessionId || cur?.id || last
      const pid = cur?.header?.parentSession
      if (!pid || seen.has(pid)) break
      seen.add(pid)
      const parent = agents && typeof agents.get === 'function' ? agents.get(pid) : undefined
      const ps = (parent && parent.session) || (parent && parent.header ? parent : null)
      if (!ps) break
      cur = ps
    }
    return last
  }

  /**
   * 会话的现行预设（归属用）：读上游 agentPresets 投影——创建时的 header + 之后每条
   * agent-preset/selected。空白草稿被别的板块认领后 header 不改（上游 agent-preset-registry/
   * session.ts：「Reconstruction reads the agentPreset Session projection, never the header
   * alone」），只读 header 会把聊天会话的反馈记到原板块名下（2026-12-26 审计）。取不到回落 header。
   */
  function presetOf(session) {
    try {
      const svc = getService('agentPresets')
      const v = svc && typeof svc.presetForSession === 'function' ? svc.presetForSession(session) : undefined
      if (typeof v === 'string' && v) return v
    } catch { /* 回落 header */ }
    return String(session?.header?.agentPreset || '')
  }

  /** 模型提交入口。返回给模型看的确认文本。 */
  async function submit(args, exec) {
    const session = exec?.agent?.session
    if (!session) throw new Error('反馈工具拿不到发起调用的会话（exec.agent 缺失）')
    const header = session?.header || {}
    // 模型：SessionHeader 没有 model 字段（上游 core/session 的类型只有 id/cwd/parentSession/
    // agentPreset 等），当前选择在 agent.model.current()（上游 core/agent 的 Model 契约）。
    // 此前读 header.model——池里每一条的 context.model 都是空串（2026-12-26 审计）。
    let model = ''
    try {
      const selection = exec?.agent?.model?.current?.()
      if (selection && selection.provider && selection.model) model = `${selection.provider}/${selection.model}`
    } catch { /* 取不到就留空：上下文是附带信息，不拦提交 */ }
    const context = {
      origin: 'model',
      preset: presetOf(session),
      sessionId: String(header.sessionId || session.id || ''),
      rootSessionId: rootSessionIdOf(session),
      model,
    }
    const prep = prepareDraft(args, context)
    if (prep.error) return prep.error
    const { item, merged } = live().add(prep.draft)
    if (merged) {
      return `已并入既有反馈 ${item.id}「${item.title}」（第 ${item.occurrences} 次出现）。同题不再单开新条，继续手头工作即可。`
    }
    // 回执教练（2027-01-01「提高模型的反馈」批）：提交回执是对模型的唯一合规教学面——
    // 池内容永不回灌（红线「反馈不是记忆」），但「这条可以写得更好」是工具自己的输出，
    // 不碰红线。只挑两处最常见的质量问题提示，不做打分不做拦截。
    const hints = []
    if (Buffer.byteLength(item.detail, 'utf8') < 120) hints.push('detail 偏短：补复现步骤、触发场景或报错首行，夜间核实会快得多')
    if (!item.targetName && (item.target === 'tool' || item.target === 'mcp')) hints.push('targetName 留空：点名具体对象名能直接定位')
    const coached = hints.length ? `（提交教练：${hints.join('；')}）` : ''
    return `已记录 ${item.id}「${item.title}」（target=${item.target}${item.targetName ? `:${item.targetName}` : ''} kind=${item.kind} severity=${item.severity}）。进夜间消化队列，次日晨报交代，无需等待。${coached}`
  }

  return { root, ready, submit, store: () => live(), close: () => store?.close() }
}

// ── 宿主接线 ─────────────────────────────────────────────────────────────

export async function apply(ctx, config = {}) {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) throw new Error('DSH_HOME 未设置：反馈池没有落点')
  const getService = (name) => {
    try {
      return ctx.get(name)
    } catch {
      return undefined
    }
  }
  const svc = createService({ home, getService, log: console })
  await svc.ready

  ctx.tools.register(defineTool({
    name: 'ai_feedback',
    description: FEEDBACK_DESC,
    parameters: FEEDBACK_PARAMS,
    output: TEXT_OUTPUT,
    execute: async (args, exec) => ({ text: await svc.submit(args, exec) }),
  }))
  // 红线：本插件不挂 systemPrompt、不注册任何上下文/注入——反馈永不进模型上下文。

  // ── 面板数据面（记忆板块「反馈与晨报」抽屉走这里）────────────────────
  // 夜间消化链继续直接回写活跃池 JSON 与 reports/*.md；归档移入同根 archive/，
  // 不再参与去重合并与夜间消化。条目每次都从盘上重扫（core.openStore 的 reload），
  // 晨报与 feedback.jsonl 本来就是现读——这里没有任何缓存层。
  // 七个端点（2026-12-25 首版三个只读 + 同日夜间前补的三个整理动作 + 白天回答）：
  //   pool    → { items: 活跃 + 已归档反馈, user: { count, recent } }
  //   reports → { list: [{name,size,mtime,archived}] }
  //   report  {name} → { name, text }（活跃或归档晨报）
  //   archive / restore / delete {targets:[{type:'feedback',id}|{type:'report',name}]}
  //   answer  {id, decision, text} → 把「白天问」的用户决定追加进 resolution 并重新排队
  //   stats   → 池总览（活跃/归档/用户、按状态、按对象域、occurrences Top、疑似同题组、经验库条数）
  //   lessons → 经验库 lessons.md 只读回显（64KB 帽，Nightly §1.6 萃取件的监督面）
  const fbRoot = path.join(home, 'storages', 'gaea-selfevo')
  const reportsDir = path.join(fbRoot, 'reports')
  const archivedReportsDir = path.join(fbRoot, 'archive', 'reports')
  const REPORT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.md$/
  const reportName = (value) => {
    const name = String(value || '')
    if (!REPORT_NAME_RE.test(name) || name.includes('..')) throw new Error('坏晨报文件名')
    return name
  }
  const reportPath = (name, archived = false) => path.join(archived ? archivedReportsDir : reportsDir, name)
  const listReportsIn = (dir, archived) => {
    try {
      return fs.readdirSync(dir).filter((n) => REPORT_NAME_RE.test(n)).map((n) => {
        const st = fs.statSync(path.join(dir, n))
        return { name: n, size: st.size, mtime: st.mtimeMs, archived }
      })
    } catch {
      return []
    }
  }
  const findReport = (name) => {
    if (fs.existsSync(reportPath(name))) return { file: reportPath(name), archived: false }
    if (fs.existsSync(reportPath(name, true))) return { file: reportPath(name, true), archived: true }
    return null
  }
  const readJsonl = (file) => {
    let rows = []
    try {
      rows = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
        try { return JSON.parse(l) } catch { return null }
      }).filter(Boolean)
    } catch { /* 文件还没有 */ }
    return rows
  }
  const normalizeTargets = (payload) => {
    if (!Array.isArray(payload.targets)) throw new Error('targets 必须是数组')
    if (payload.targets.length === 0) throw new Error('未选择任何反馈或晨报')
    if (payload.targets.length > 500) throw new Error('一次最多操作 500 项')
    return payload.targets.map((target) => {
      if (target && target.type === 'feedback') {
        const id = String(target.id || '')
        if (!isKnownId(id)) throw new Error('坏反馈 id')
        return { type: 'feedback', id }
      }
      if (target && target.type === 'report') return { type: 'report', name: reportName(target.name) }
      throw new Error('未知操作对象')
    })
  }
  const mutateTargets = (action, payload) => {
    const targets = normalizeTargets(payload)
    const changed = []
    const missing = []
    for (const target of targets) {
      let hit = false
      if (target.type === 'feedback') {
        const store = svc.store()
        if (action === 'archive') hit = Boolean(store.archive(target.id))
        else if (action === 'restore') hit = Boolean(store.restore(target.id))
        else hit = store.remove(target.id)
      } else {
        const active = reportPath(target.name)
        const archived = reportPath(target.name, true)
        const hasActive = fs.existsSync(active)
        const hasArchived = fs.existsSync(archived)
        if (action === 'archive' && hasActive) {
          if (hasArchived) throw new Error(`归档中已有同名晨报: ${target.name}`)
          fs.mkdirSync(archivedReportsDir, { recursive: true })
          fs.renameSync(active, archived)
          hit = true
        } else if (action === 'restore' && hasArchived) {
          if (hasActive) throw new Error(`活跃晨报已有同名文件: ${target.name}`)
          fs.mkdirSync(reportsDir, { recursive: true })
          fs.renameSync(archived, active)
          hit = true
        } else if (action === 'delete' && (hasActive || hasArchived)) {
          fs.unlinkSync(hasActive ? active : archived)
          hit = true
        }
      }
      if (hit) changed.push(target)
      else missing.push(target)
    }
    return { changed: changed.length, missing: missing.length }
  }
  // ── stats / lessons（P1 看板件，2027-01-01；方案 docs/gaea-selfevo-plugin-plan-2027-01-01.md）──
  /** 标题 bigram 包含相似度（inter/min），疑似同题提示用——只提示不合并（V4 口径「并错丢信息」）。 */
  const titleGrams = (title) => {
    const s = String(title || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
    const grams = new Set()
    for (let i = 0; i < s.length - 1; i++) grams.add(s.slice(i, i + 2))
    return grams
  }
  const readLessons = () => {
    const file = path.join(fbRoot, 'lessons.md')
    try {
      const st = fs.statSync(file)
      return { text: fs.readFileSync(file, 'utf8').slice(0, 64 * 1024), mtimeMs: st.mtimeMs, bytes: st.size }
    } catch {
      return { text: '', mtimeMs: 0, bytes: 0 }
    }
  }
  const lessonsEntryCount = (text) => (String(text).match(/^- \[\d{4}-\d{2}-\d{2}\]/gm) || []).length

  const dispatchSelfevo = async (endpoint, payload = {}) => {
    if (endpoint === 'pool') {
      const store = svc.store()
      const userRows = readJsonl(path.join(fbRoot, 'feedback.jsonl'))
      const recent = userRows.slice(-50).reverse().map((r) => ({
        ts: String(r.ts || r.time || ''),
        type: String(r.type || ''),
        text: String(r.text || '').slice(0, 240),
        preset: String(r.preset || ''),
        sessionId: String(r.sessionId || ''),
      }))
      const items = [...store.list(), ...store.listArchived()]
        .sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)))
      return { items, user: { count: userRows.length, recent } }
    }
    if (endpoint === 'reports') {
      const list = [...listReportsIn(reportsDir, false), ...listReportsIn(archivedReportsDir, true)]
        .sort((a, b) => b.mtime - a.mtime)
        .slice(0, 120)
      return { list }
    }
    if (endpoint === 'report') {
      const name = reportName(payload.name)
      const found = findReport(name)
      if (!found) throw new Error('晨报不存在: ' + name)
      const text = fs.readFileSync(found.file, 'utf8').slice(0, 256 * 1024)
      return { name, text }
    }
    if (endpoint === 'answer') {
      const id = String(payload.id || '')
      if (!isKnownId(id)) throw new Error('坏反馈 id')
      const result = svc.store().answer(id, payload)
      if (!result.ok) throw new Error(result.error || '回答提交失败')
      return { item: result.item }
    }
    if (endpoint === 'archive' || endpoint === 'restore' || endpoint === 'delete') {
      return mutateTargets(endpoint, payload)
    }
    if (endpoint === 'stats') {
      const store = svc.store()
      const active = store.list()
      const byStatus = {}
      const byTarget = {}
      for (const it of active) {
        byStatus[it.status] = (byStatus[it.status] || 0) + 1
        byTarget[it.target] = (byTarget[it.target] || 0) + 1
      }
      for (const it of store.listArchived()) {
        byStatus[it.status] = (byStatus[it.status] || 0) + 1
      }
      const topOccurrences = active.filter((it) => (it.occurrences || 1) > 1)
        .sort((a, b) => (b.occurrences || 1) - (a.occurrences || 1))
        .slice(0, 5)
        .map((it) => ({ id: it.id, title: it.title, occurrences: it.occurrences }))
      // 疑似同题：活跃未结条目两两配对，只提示不合并——合并永远在夜间代理/用户手里。
      const open = active.filter((it) => ['new', 'triaging', 'blocked', 'ask'].includes(it.status))
      const grams = open.map((it) => ({ it, g: titleGrams(it.title) }))
      const dupes = []
      for (let i = 0; i < grams.length && dupes.length < 8; i++) {
        for (let j = i + 1; j < grams.length && dupes.length < 8; j++) {
          const A = grams[i].g
          const B = grams[j].g
          const min = Math.min(A.size, B.size)
          if (!min) continue
          let inter = 0
          for (const g of A) if (B.has(g)) inter++
          if (inter / min >= 0.6) dupes.push({ a: grams[i].it.id, b: grams[j].it.id, titles: [grams[i].it.title, grams[j].it.title] })
        }
      }
      return {
        totals: { active: active.length, archived: store.archivedSize, user: readJsonl(path.join(fbRoot, 'feedback.jsonl')).length },
        byStatus,
        byTarget,
        topOccurrences,
        lessons: lessonsEntryCount(readLessons().text),
        dupes,
      }
    }
    if (endpoint === 'lessons') {
      const lessons = readLessons()
      return { text: lessons.text, mtimeMs: lessons.mtimeMs, bytes: lessons.bytes, entries: lessonsEntryCount(lessons.text) }
    }
    throw new Error('未知 endpoint: ' + String(endpoint))
  }
  // 同一条精确路由注册两次宿主会抛「exact Fetch route … is already registered」
  //（上游 rpc-host registerFetchRoute）。下面两条挂法在 connection 已在场时会先后各跑一次：
  // 用一个标记保证只挂一条——热重载时 connection 常常已在场。
  let wired = false
  const wireSelfevo = (connection) => {
    if (wired || typeof connection?.fetch?.register !== 'function') return
    wired = true
    connection.fetch.register({
      path: SELFEVO_ROUTE,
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
          const value = await dispatchSelfevo(String(body.endpoint || ''), body.payload || {})
          return new Response(JSON.stringify({ ok: true, value }), { headers: { 'content-type': 'application/json' } })
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: { code: 'internal', message: String((e && e.message) || e) } }), { headers: { 'content-type': 'application/json' } })
        }
      },
    })
  }

  ctx.effect(() => () => svc.close(), ID + ': store.close')
  ctx.effect(() => {
    const connection = getService('connection')
    if (connection) wireSelfevo(connection)
  }, ID + ': rpc')
  // connection 晚于本插件激活：ctx.inject 挂（gaea-memory / gaea-toolbox 同款）
  ctx.inject(['connection'], (cctx) => {
    const connection = cctx.connection ?? (typeof cctx.get === 'function' ? cctx.get('connection') : undefined)
    if (connection) wireSelfevo(connection)
  })
}

export const inject = ['tools']
