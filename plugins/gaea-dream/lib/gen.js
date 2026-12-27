// gen.js — 绘梦生成链（宿主内，OpenAI 兼容 /images/generations）。
//
// 请求形状与 portraitgen（sidecar/internal/portraitgen/client.go，herdsman
// zimage-turbo 实测链）一致：{model, prompt, negative?, n, size?,
// response_format:'b64_json'}；返回条目 b64_json 直解，url 则代拉转字节
// （短时效 URL 不透传面板）。错误体取 error.message（智谱/OpenAI 兼容形态），
// 读上限 64MB、超时 10 分钟（本地大模型出图慢）。
const GEN_TIMEOUT_MS = 10 * 60 * 1000
const MAX_RESPONSE_BYTES = 64 * 1024 * 1024

const SIZE_RE = /^\d{3,4}x\d{3,4}$/

export function normalizeSize(size) {
  const s = String(size || '').trim().toLowerCase()
  if (!s || s === 'auto' || s === 'default') return ''
  if (!SIZE_RE.test(s)) throw new Error(`画幅参数无效: ${size}（应为 宽x高，如 1024x1024）`)
  const [w, h] = s.split('x').map(Number)
  if (w < 128 || w > 4096 || h < 128 || h > 4096) throw new Error(`画幅超出范围: ${s}（宽高各 128..4096）`)
  return s
}

export function normalizeCount(count) {
  const n = Math.floor(Number(count) || 1)
  if (n < 1 || n > 4) throw new Error('数量应为 1..4')
  return n
}

async function fetchToBuffer(url, timeoutMs) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: ctl.signal })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const buf = Buffer.from(await resp.arrayBuffer())
    if (buf.length > MAX_RESPONSE_BYTES) throw new Error('图片超过 64MB 读上限')
    return buf
  } finally {
    clearTimeout(timer)
  }
}

// generateImage 单次请求出图（n 张），返回 [{buffer, mime?}]（mime 由调用方
// 落盘时按字节判型，这里不重复判）。
export async function generateImage({ baseUrl, apiKey, model, prompt, negative = '', size = '', n = 1 }) {
  const base = String(baseUrl || '').replace(/\/+$/, '')
  if (!base) throw new Error('生图引擎地址为空——请到模型中心绑定或配置引擎地址')
  if (!model) throw new Error('生图模型未指定')
  const p = String(prompt || '').trim()
  if (!p) throw new Error('提示词不能为空')

  const body = {
    model,
    prompt: p,
    n,
    response_format: 'b64_json',
  }
  const neg = String(negative || '').trim()
  if (neg) body.negative = neg // portraitgen 同字段（herdsman 私有扩展，云端引擎忽略）
  const sz = normalizeSize(size)
  if (sz) body.size = sz

  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), GEN_TIMEOUT_MS)
  try {
    let resp
    try {
      resp = await fetch(base + '/images/generations', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(body),
        signal: ctl.signal,
      })
    } catch (e) {
      // 带上底层原因码（ECONNREFUSED / ENOTFOUND / 超时…）——Node 的 fetch 只给一句
      // 「fetch failed」，分不清引擎没启动还是地址错（2026-12-27 文学场自测 fbmy5f63tb-0）。
      const cause = e && e.cause && (e.cause.code || e.cause.message)
      throw new Error(`生图请求失败: ${String((e && e.message) || e)}${cause ? `（${cause}）` : ''}`, { cause: e })
    }
    // 2026-12-27：超时定时器此前只在成功路径的 finally 里清——连接失败从上面那个
    // catch 直接抛出，10 分钟的定时器就一直挂着（宿主里每失败一次漏一个；单测里
    // 进程因此退不出去）。
    const raw = Buffer.from(await resp.arrayBuffer())
    if (raw.length > MAX_RESPONSE_BYTES) throw new Error('响应超过 64MB 读上限')
    if (resp.status !== 200) {
      let msg = ''
      try {
        const errDoc = JSON.parse(raw.toString('utf8'))
        msg = (errDoc && errDoc.error && errDoc.error.message) || ''
      } catch { /* 保持空 */ }
      throw new Error(`生图失败（HTTP ${resp.status}）${msg ? `: ${msg}` : ''}`)
    }
    let doc
    try {
      doc = JSON.parse(raw.toString('utf8'))
    } catch {
      throw new Error('生图响应解析失败（非 JSON）')
    }
    const rows = Array.isArray(doc && doc.data) ? doc.data : []
    if (rows.length === 0) throw new Error('生图返回为空')
    const out = []
    for (const row of rows) {
      const b64 = typeof row.b64_json === 'string' ? row.b64_json.trim() : ''
      if (b64.startsWith('data:image/')) {
        const comma = b64.indexOf(',')
        if (comma > 0) {
          out.push(Buffer.from(b64.slice(comma + 1), 'base64'))
          continue
        }
      }
      if (b64) {
        out.push(Buffer.from(b64, 'base64'))
        continue
      }
      const u = typeof row.url === 'string' ? row.url.trim() : ''
      if (u) {
        out.push(await fetchToBuffer(u, GEN_TIMEOUT_MS))
        continue
      }
      throw new Error('生图返回条目既无 b64_json 也无 url')
    }
    return out
  } finally {
    clearTimeout(timer)
  }
}
