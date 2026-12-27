// 壳的地址策略（纯函数，不依赖 electron）。
//
// 纪律：只有 Gaea 自己的回环源算「应用内」——壳只加载 http://127.0.0.1:<port> 下的页面；
// 其余 http(s) 地址（登录页、外链、window.open）一律交系统浏览器，不把 Gaea 窗口顶掉；
// 其它协议一律拒绝。手机壳的局域网 / 直连 / 隧道三个基底不进桌面壳：那是出门的路，
// 桌面壳永远在本机、永远走回环（与启动器同一口径）。

// 连接页按钮发出的「动作地址」的路径前缀（壳在离手前截下，不会真发到宿主）
export const SHELL_ACTION_PATH = '/__gaea_shell__/'

export function appOrigin(baseUrl) {
  try {
    return new URL(baseUrl).origin
  } catch {
    return null
  }
}

function parse(url) {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

// 应用内地址：与 baseUrl 同源（协议 + 主机 + 端口都相同），且不带用户名密码
export function isAppUrl(url, baseUrl) {
  const u = parse(url)
  if (!u) return false
  if (u.username !== '' || u.password !== '') return false
  const origin = appOrigin(baseUrl)
  return origin !== null && u.origin === origin && (u.protocol === 'http:' || u.protocol === 'https:')
}

// 连接页按钮发出的动作地址 → 'retry' | 'open-browser' | null
export function shellAction(url, baseUrl) {
  if (!isAppUrl(url, baseUrl)) return null
  const u = parse(url)
  if (!u.pathname.startsWith(SHELL_ACTION_PATH)) return null
  const action = u.pathname.slice(SHELL_ACTION_PATH.length)
  return action === 'retry' || action === 'open-browser' ? action : null
}

// 导航分类
export function classifyNavigation(url, baseUrl) {
  const u = parse(url)
  if (!u) return 'deny'
  if (isAppUrl(url, baseUrl)) return 'app'
  if (u.protocol === 'http:' || u.protocol === 'https:') return 'external'
  return 'deny'
}

// 带凭据的地址永不落日志：只留协议 + 主机 + 路径
export function redactUrl(url) {
  const u = parse(url)
  if (!u) return '<invalid url>'
  return `${u.protocol}//${u.host}${u.pathname}`
}

// 日志里出现的错误文本也可能带着地址：把 token= 后面的值抹掉
export function redactText(text) {
  return String(text).replace(/token=[A-Za-z0-9_-]+/g, 'token=<redacted>')
}
