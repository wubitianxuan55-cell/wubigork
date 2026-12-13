// xai-oauth.js — V5 模型中心的 xAI 凭据消费端。
//
// OAuth 登录本体不在此实现：社区现成插件 dsh-xai-oauth（MIT，tonylee2022）
// 负责 xAI 订阅（SuperGrok / X Premium）的设备码（RFC 8628）授权、token 持久
// （$DSH_HOME/xai-oauth.json，0600 原子写）与 60s 巡检续期（提前 5 分钟），
// 并把当前 access token 注入 DSH 凭据缝 `XAI_OAUTH_TOKEN`；其 bundle patch
// 给 llm-pi-ai 的 `xai` 路由配 apiKeyEnv: XAI_OAUTH_TOKEN——对话路由原生可用。
// 登录入口在 DSH 原生设置页（模型提供方 → xAI（Grok/X））。
//
// 本模块只做模型中心引擎域的消费与展示：
//   resolveXaiCredential 兜底链：XAI_OAUTH_TOKEN（订阅 OAuth，插件托管）
//     → GAEA_MC_KEY_XAI（面板手贴 API Key）
//     → XAI_API_KEY env。
//   xaiAuthStatus 面板状态：subscription-oauth / api-key / env / none
//     + 过期时间（读插件 token 文件的 credential.expires，非敏感）。
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const REF_SUBSCRIPTION = 'XAI_OAUTH_TOKEN' // dsh-xai-oauth 插件注入
const REF_MANUAL = 'GAEA_MC_KEY_XAI' // 面板手贴 API Key（keys.js 同缝）

function credentialsOf(ctx) {
  return ctx.get('credentials')
}

async function credGet(ctx, ref) {
  const credentials = credentialsOf(ctx)
  if (!credentials || typeof credentials.resolve !== 'function') return ''
  try {
    const resolved = await credentials.resolve(ref)
    return (resolved && resolved.value) || ''
  } catch {
    return ''
  }
}

// subscriptionExpiry 读插件的 token 文件元数据（只取 expires 做展示，不外传
// token）。dsh-xai-oauth 写在 $DSH_HOME/xai-oauth.json（resolveDshHome 根），
// 本插件存储在其下两级 storages/gaea-modelcenter/，故向上两级。
async function subscriptionExpiry(storeDir) {
  try {
    const raw = await readFile(join(storeDir, '..', '..', 'xai-oauth.json'), 'utf8')
    const doc = JSON.parse(raw)
    const expires = doc && doc.credential && typeof doc.credential.expires === 'number' ? doc.credential.expires : null
    return expires && expires > 0 ? new Date(expires).toISOString() : null
  } catch {
    return null
  }
}

// resolveXaiCredential xAI 引擎取 Key 的统一入口（engines 的 apiKeyFor 用）。
//
// 读取顺序（2026-12-13 修：订阅 token 以插件文件为第一源）：
//   1. $DSH_HOME/xai-oauth.json 的 credential.access —— dsh-xai-oauth 的
//      60s 巡检续期直接写此文件（0600 原子写），永远最新；凭据缝的注入值
//      实测可能滞留启动时的旧 token（巡检刷新后 seam 未同步），用它请求
//      api.x.ai 回 400（其网关对过期/畸形 token 统一 400，非 401）。
//   2. XAI_OAUTH_TOKEN 凭据缝（插件启动时注入；文件不可读时兜底）。
//   3. GAEA_MC_KEY_XAI（面板手贴 API Key）。
//   4. XAI_API_KEY env。
export async function resolveXaiCredential(ctx) {
  const home = (process.env.DSH_HOME || '').trim()
  if (home) {
    try {
      const doc = JSON.parse(await readFile(join(home, 'xai-oauth.json'), 'utf8'))
      const token = doc && doc.credential && doc.credential.access
      if (typeof token === 'string' && token) return { key: token, via: 'subscription-oauth' }
    } catch { /* 未登录或文件不可读：走缝 */ }
  }
  const credentials = credentialsOf(ctx)
  const subscription = credentials ? await credGet(ctx, REF_SUBSCRIPTION) : ''
  if (subscription) return { key: subscription, via: 'subscription-oauth' }
  const manual = await credGet(ctx, REF_MANUAL)
  if (manual) return { key: manual, via: 'api-key' }
  const envKey = String(process.env.XAI_API_KEY || '').trim()
  if (envKey) return { key: envKey, via: 'env' }
  return { key: '', via: 'none' }
}

// xaiAuthStatus 面板展示用（永不回 token 值）。
export async function xaiAuthStatus(ctx, storeDir) {
  const via = await resolveXaiCredential(ctx)
  const expiresAt = via.via === 'subscription-oauth' ? await subscriptionExpiry(storeDir) : null
  return {
    mode: via.via === 'subscription-oauth' ? 'subscription-oauth' : via.via === 'api-key' ? 'api-key' : via.via === 'env' ? 'env' : 'none',
    expiresAt,
    // 登录入口在原生设置页：设置 → 模型提供方 → xAI（Grok/X）（dsh-xai-oauth）
    loginHint: '设置 → 模型提供方 → xAI（Grok/X）使用 SuperGrok / X Premium 订阅登录',
  }
}
