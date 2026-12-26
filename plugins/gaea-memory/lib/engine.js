// engine.js — 本地检索引擎客户端：向量化（/v1/embeddings）与精排（/v1/rerank）。
//
// 「把检索改成我们的本地模型」的落点。模型与地址取自模型中心的绑定
// （$DSH_HOME/storages/gaea-modelcenter/{config.json,engines.json}，与 Go 旁车
// mcconfig 同一读法——消费方直接读这两份 JSON，不依赖宿主进程）：
//   capabilities.embed  → 引擎行 baseUrl + model
//   capabilities.rerank → 引擎行 baseUrl + model
//
// 只走本地引擎：绑定不是本机地址（127.0.0.1 / localhost / ::1）时两路都关，记忆
// 正文不出这台机器。GAEA_MEMORY_* 环境变量是显式逃生口（给了就不受本机限制）。
//
// 引擎没起、超时、出错：对应能力返回 null，调用方只走字面臂，不报错、不卡对话。
// 构造不碰网络；起没起、模型在不在，每次用时探测（/models，缓存 60 秒）。

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

// 本机地址判定：端口后接路径或串尾都算（裸地址 http://127.0.0.1:8080 曾因没有
// 尾斜杠被误判成非本机、引擎被关——2026-12-19 审计）
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/i
const PROBE_TTL_MS = 60000
const BIND_TTL_MS = 3000

/** 去掉末尾斜杠；没有 /v1 这一段的补上（Herdsman 等 OpenAI 兼容服务）。 */
export function normalizeBase(url) {
  let u = String(url ?? '').trim().replace(/\/+$/, '')
  if (u && !/\/v\d+[a-z0-9]*$/i.test(u)) u += '/v1'
  return u
}

export function isLoopback(url) {
  return LOOPBACK.test(String(url || ''))
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/**
 * 解析两路能力的当前绑定。返回 { embed, rerank }，每路是
 * { on, baseUrl, model, reason }。
 */
export function resolveBindings({ home, env = process.env, cache } = {}) {
  const now = Date.now()
  if (cache && cache.value && now - cache.at < BIND_TTL_MS) return cache.value
  const dir = path.join(home, 'storages', 'gaea-modelcenter')
  const config = existsSync(path.join(dir, 'config.json')) ? readJson(path.join(dir, 'config.json')) : null
  const enginesDoc = readJson(path.join(dir, 'engines.json'))
  const rows = (enginesDoc && (enginesDoc.engines || enginesDoc)) || {}
  const label = { embed: '向量', rerank: '精排' }
  const arm = (name, envUrl, envModel) => {
    const forcedUrl = String(envUrl || '').trim()
    const forcedModel = String(envModel || '').trim()
    if (forcedUrl) return { on: forcedModel !== '', baseUrl: normalizeBase(forcedUrl), model: forcedModel, reason: forcedModel ? '' : '环境变量给了地址但没给模型' }
    const cap = config && config.capabilities && config.capabilities[name]
    if (!cap || !cap.engine || !cap.model) return { on: false, baseUrl: '', model: '', reason: `模型中心未绑定${label[name]}能力` }
    const row = rows[cap.engine]
    if (!row) return { on: false, baseUrl: '', model: '', reason: `模型中心没有引擎 ${cap.engine}` }
    if (row.enabled === false) return { on: false, baseUrl: '', model: '', reason: `引擎 ${cap.engine} 已停用` }
    if (!String(row.baseUrl || '').trim()) return { on: false, baseUrl: '', model: '', reason: `引擎 ${cap.engine} 没有地址` }
    if (!isLoopback(row.baseUrl)) return { on: false, baseUrl: '', model: '', reason: '记忆只走本地引擎（绑定不是本机地址）' }
    return { on: true, baseUrl: normalizeBase(row.baseUrl), model: String(cap.model), reason: '' }
  }
  const value = {
    embed: arm('embed', env.GAEA_MEMORY_EMBED_URL, env.GAEA_MEMORY_EMBED_MODEL),
    rerank: arm('rerank', env.GAEA_MEMORY_RERANK_URL, env.GAEA_MEMORY_RERANK_MODEL),
  }
  if (cache) {
    cache.at = now
    cache.value = value
  }
  return value
}

/**
 * @param {object} [o]
 * @param {string} o.home $DSH_HOME
 * @param {typeof fetch} [o.fetchImpl]
 * @param {Record<string, string>} [o.env]
 */
export function createEngine({ home, fetchImpl = globalThis.fetch, env = process.env, log = console } = {}) {
  const bindCache = { at: 0, value: null }
  const probeCache = new Map()
  const lastError = { embed: '', rerank: '' }

  const bindings = () => resolveBindings({ home, env, cache: bindCache })

  async function listModels(baseUrl, timeoutMs) {
    const res = await fetchImpl(baseUrl + '/models', { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const body = await res.json()
    return ((body && body.data) || []).map((m) => m && m.id).filter(Boolean)
  }

  /** 绑定的模型在不在引擎的清单里（缓存 60 秒）。 */
  async function available(kind, timeoutMs = 1500) {
    const arm = bindings()[kind]
    if (!arm.on) return false
    const hit = probeCache.get(kind)
    if (hit && Date.now() - hit.at < PROBE_TTL_MS) return hit.ok
    let ok = false
    try {
      ok = (await listModels(arm.baseUrl, timeoutMs)).includes(arm.model)
    } catch {
      ok = false
    }
    probeCache.set(kind, { at: Date.now(), ok })
    return ok
  }

  /** 批量向量化；不可用返回 null。 */
  async function embed(texts, timeoutMs = 1500) {
    const arm = bindings().embed
    if (!arm.on || !texts.length) return null
    try {
      const res = await fetchImpl(arm.baseUrl + '/embeddings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: arm.model, input: texts }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const body = await res.json()
      const data = ((body && body.data) || []).slice().sort((a, b) => a.index - b.index)
      if (data.length !== texts.length) throw new Error('返回条数与输入不符')
      return data.map((d) => Float32Array.from(d.embedding))
    } catch (e) {
      lastError.embed = String((e && e.message) || e)
      log.warn(`[gaea-memory] 向量化不可用，本轮只走字面检索：${lastError.embed}`)
      return null
    }
  }

  /** 精排；不可用返回 null。返回 [{ index, score }]（分是交叉编码器的原始 logit，可负）。 */
  async function rerank(query, docs, timeoutMs = 2500) {
    const arm = bindings().rerank
    if (!arm.on || !docs.length) return null
    try {
      const res = await fetchImpl(arm.baseUrl + '/rerank', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: arm.model, query, documents: docs, top_n: docs.length }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const body = await res.json()
      const results = (body && body.results) || []
      if (!results.length) return null
      // 显式按分降序（2026-12-26）：此前依赖服务端的返回顺序，管线也按返回顺序输出——换个服务端
      //（llama-server / Herdsman 各自的排序细节）顺序一变，结果就跟着乱。
      return results
        .filter((r) => Number.isInteger(r.index) && r.index >= 0 && r.index < docs.length)
        .map((r) => ({ index: r.index, score: Number(r.relevance_score) || 0 }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
    } catch (e) {
      lastError.rerank = String((e && e.message) || e)
      log.warn(`[gaea-memory] 精排不可用，沿用融合名次：${lastError.rerank}`)
      return null
    }
  }

  /** 当前向量模型的标识（地址 + 模型）；向量按它归属，换绑定后旧向量自然作废。 */
  function vectorModel() {
    const arm = bindings().embed
    return arm.on ? `${arm.baseUrl}|${arm.model}` : ''
  }

  /** 面板状态面：两路能力各自的开/关、原因、模型与就绪情况。 */
  async function status() {
    const b = bindings()
    const out = {}
    for (const kind of ['embed', 'rerank']) {
      const a = b[kind]
      let ready = false
      let detail = ''
      if (a.on) {
        try {
          const ids = await listModels(a.baseUrl, 2500)
          ready = ids.includes(a.model)
          detail = ready ? '' : `引擎清单里没有模型 ${a.model}`
        } catch (e) {
          detail = '引擎未响应：' + String((e && e.message) || e)
        }
      }
      out[kind] = { on: a.on, ready, model: a.model, baseUrl: a.baseUrl, reason: a.reason || detail, lastError: lastError[kind] }
    }
    return out
  }

  return {
    bindings, available, embed, rerank, vectorModel, status,
    /** 清掉「引擎清单」的探测缓存（按需引擎刚被拉起后调：否则一分钟内仍按「没有」算）。 */
    forgetProbes: () => probeCache.clear(),
  }
}
