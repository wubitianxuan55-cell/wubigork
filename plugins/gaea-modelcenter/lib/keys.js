// keys.js — 引擎 Key 的宿主存取：走 DSH 官方凭据缝（ctx.credentials 引用半边，
// dsh-credentials 模块文档口径：settings/面板只持有「环境变量名引用」，真实
// 值由凭据 provider 管理；describe 只回 configured/writable/masked，永不见值）。
//
// 引用名约定：GAEA_MC_KEY_<引擎ID大写，-→_>（如 GAEA_MC_KEY_DEEPSEEK、
// GAEA_MC_KEY_CUSTOM_MY_ENGINE）。provider 侧的存储落 DSH 凭据体系
// （home/.credentials.yaml 一类，由官方 provider 管理），插件不自己落盘 Key。
//
// 必须走 ctx.credentials（web 宿主挂了官方 provider）；无服务时 resolve 回落
// 启动环境（dsh-credentials 的 resolveCredentialRef 同款降级），describe 恒 false。

const REF_PREFIX = 'GAEA_MC_KEY_'

export function refFor(engineId) {
  const name = REF_PREFIX + String(engineId).toUpperCase().replace(/-/g, '_')
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`引擎 ${engineId} 无法映射为凭据引用名`)
  return name
}

function credentialsOf(ctx) {
  return ctx.get('credentials')
}

export async function setKey(ctx, engineId, value) {
  const v = String(value || '').trim()
  const credentials = credentialsOf(ctx)
  const ref = refFor(engineId)
  if (!credentials || typeof credentials.set !== 'function') {
    throw new Error('宿主凭据服务不可用（ctx.credentials 未挂载），无法保存 Key')
  }
  if (!v) {
    await credentials.unset(ref)
    return
  }
  await credentials.set(ref, v)
}

export async function clearKey(ctx, engineId) {
  const credentials = credentialsOf(ctx)
  if (!credentials || typeof credentials.unset !== 'function') return
  await credentials.unset(refFor(engineId))
}

export async function hasKey(ctx, engineId) {
  const credentials = credentialsOf(ctx)
  if (!credentials || typeof credentials.describe !== 'function') return false
  try {
    const info = await credentials.describe(refFor(engineId))
    return !!info.configured
  } catch {
    return false
  }
}

export async function getKey(ctx, engineId) {
  const credentials = credentialsOf(ctx)
  if (!credentials || typeof credentials.resolve !== 'function') return ''
  try {
    const resolved = await credentials.resolve(refFor(engineId))
    return (resolved && resolved.value) || ''
  } catch {
    return ''
  }
}

// keyStatuses 面板用的布尔表（never 回值）。
export async function keyStatuses(ctx, engineIds) {
  const out = {}
  for (const id of engineIds) out[id] = await hasKey(ctx, id)
  return out
}
