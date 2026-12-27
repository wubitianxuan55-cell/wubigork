// 宿主保障（纯逻辑、依赖注入；不 import electron）。
//
// 壳不直接起 dsh web、不杀任何进程——拉起服务只经启动器脚本 scripts\start-v5-app.ps1 -NoOpen
// （它管复用 / 重启 / 120 秒就绪预算 / 手机通道保活，并打印一行 GAEA_URL=<带凭据地址>）。
// 能不起启动器就不起：先做毫秒级的快路径——
//   probe  GET <base>/gaea-desktop/icon-256.png  → 200 且 >100 字节 = Gaea V5 在位（与启动器同一判据）
//   token  home\run\web-url.txt 最后一行带 token= 的地址，凭据还活着才用
// 凭据判活要带 cookie：实测 token 地址回 303 + Set-Cookie（30 天签名 cookie），不带回 cookie 跟到根路径
// 是 401。所以两步走——取 Set-Cookie，再带着它请求根路径，200 才算活着。

import { spawn } from 'node:child_process'
import { isAppUrl } from './url-policy.js'

export const LAUNCHER_URL_PREFIX = 'GAEA_URL='
const TOKEN_RE = /http:\/\/[^\s]*token=[A-Za-z0-9_-]+/

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

export async function probeHost(fetchImpl, baseUrl, timeoutMs = 2500) {
  try {
    const res = await fetchImpl(`${baseUrl}/gaea-desktop/icon-256.png`, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    })
    if (res.status !== 200) return false
    return (await res.arrayBuffer()).byteLength > 100
  } catch {
    return false
  }
}

export function cookieOf(res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  for (const cookie of list) {
    const pair = cookie.split(';')[0]
    if (pair.includes('=')) return pair
  }
  return null
}

// 凭据判活：token 地址肯发 cookie，且这份 cookie 能进根页面
export async function tokenAlive(fetchImpl, baseUrl, tokenUrl) {
  try {
    const first = await fetchImpl(tokenUrl, { signal: AbortSignal.timeout(4000), redirect: 'manual' })
    if (first.status === 200) return true
    const cookie = cookieOf(first)
    if (!cookie) return false
    const second = await fetchImpl(`${baseUrl}/`, {
      signal: AbortSignal.timeout(4000),
      headers: { Cookie: cookie },
      redirect: 'manual',
    })
    return second.status === 200
  } catch {
    return false
  }
}

// 取文件里最后一个带 token 的地址（与启动器 Read-TokenUrl 同口径）
export function readTokenUrl(text) {
  let hit = null
  for (const line of String(text || '').split(/\r?\n/)) {
    const match = TOKEN_RE.exec(line)
    if (match) hit = match[0]
  }
  return hit
}

export function launcherArgs(launcher) {
  return ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', launcher, '-NoOpen']
}

// 启动器输出里最后一个 GAEA_URL= 行；地址必须是应用内地址（壳不加载别处）
export function parseLauncherUrl(stdout, baseUrl) {
  let url = null
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.startsWith(LAUNCHER_URL_PREFIX)) url = trimmed.slice(LAUNCHER_URL_PREFIX.length)
  }
  if (!url) return null
  return isAppUrl(url, baseUrl) ? url : null
}

export function runLauncher({ command, args, cwd, baseUrl, timeoutMs, spawnImpl = spawn, log = () => {} }) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawnImpl(command, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      reject(fail('LAUNCHER_SPAWN', `启动器起不来：${error.message}`))
      return
    }
    let out = ''
    let err = ''
    let settled = false
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(value)
    }
    const timer = setTimeout(() => {
      log(`启动器超时（${timeoutMs} 毫秒），只结束启动器进程，服务照跑`)
      child.kill()
      finish(reject, fail('LAUNCHER_TIMEOUT', '启动器超时：Gaea 没能在预算内就绪'))
    }, timeoutMs)
    child.stdout.on('data', (chunk) => { out += chunk.toString('utf8') })
    child.stderr.on('data', (chunk) => { err += chunk.toString('utf8') })
    child.on('error', (error) => finish(reject, fail('LAUNCHER_SPAWN', `启动器起不来：${error.message}`)))
    child.on('close', (code) => {
      if (code === 0) {
        finish(resolve, { url: parseLauncherUrl(out, baseUrl), stdout: out })
      } else {
        finish(reject, fail('LAUNCHER_FAILED', `启动器以退出码 ${code} 结束：${err.trim().split(/\r?\n/).pop() || '无错误输出'}`))
      }
    })
  })
}

// 快路径：宿主在位且交接的凭据还活着 → 直接给出地址；任何一步不成立都返回 null，交给启动器
export async function quickResolve({ fetchImpl, baseUrl, readTokenFile }) {
  if (!(await probeHost(fetchImpl, baseUrl))) return null
  const tokenUrl = readTokenUrl(readTokenFile())
  if (!tokenUrl || !isAppUrl(tokenUrl, baseUrl)) return null
  return (await tokenAlive(fetchImpl, baseUrl, tokenUrl)) ? { url: tokenUrl, via: 'token' } : null
}
