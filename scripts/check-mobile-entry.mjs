// check-mobile-entry.mjs — 手机局域网入口的静态钉子（2026-12-19 计划阶段 1）。
// 钉四件事：
//   1. start-v5-web.ps1 的 spawn 行仍钉 --host 127.0.0.1（防被改成通配或按网卡绑定——
//      直接改绑会让启动器探活、面板守护与 web-url.txt 这些回环消费者失联）；
//   2. --trusted-host 只能来自 DSH_WEB_TRUSTED_HOSTS 的展开，不得在启动脚本里硬编码
//      具体 authority（信任清单必须每 boot 现算；natapp 域名后续进同一环境变量）；
//   3. start-v5-app.ps1 在起服务（spawn start-v5-web.ps1）之前设置 DSH_WEB_TRUSTED_HOSTS，
//      且清单只取物理网卡的 IPv4（-Physical 过滤，排除回环 / APIPA）；
//   4. setup-mobile-lan.ps1 的防火墙规则只放行专用网络 + 本地子网，且全程不碰 3096
//      （红队实例永不外露）。
// ps1 的扫描一律先剥掉整行注释再扫，避免文档性文字撞上代码断言。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
// 整行注释剥除（这些 ps1 没有行尾 # 注释的写法，integrity 足够）
const stripFullLineComments = (text) =>
  text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

let bad = 0
const fail = (msg) => { bad += 1; console.error('FAIL: ' + msg) }

// 1) 监听钉回环
const web = stripFullLineComments(read('start-v5-web.ps1'))
const spawnLines = web.split('\n').filter((l) => l.includes('node.exe') && / web /.test(l))
if (spawnLines.length === 0) fail('start-v5-web.ps1: dsh web spawn line not found')
for (const l of spawnLines) {
  if (!l.includes('--host 127.0.0.1')) fail('start-v5-web.ps1 spawn line no longer pins --host 127.0.0.1: ' + l.trim())
}

// 2) trusted-host 只经环境变量展开；不得硬编码 authority
if (!web.includes('--trusted-host')) fail('start-v5-web.ps1 lost the --trusted-host expansion')
if (!web.includes('DSH_WEB_TRUSTED_HOSTS')) fail('start-v5-web.ps1 lost DSH_WEB_TRUSTED_HOSTS')
for (const m of web.matchAll(/--trusted-host[ \t]+["']?([^@'"\s][^"'\s]*)/g)) {
  if (m[1] !== '$authority') fail('start-v5-web.ps1 hardcodes a trusted authority: ' + m[1])
}

// 3) 编排层先设清单再起服务（spawn 点取 Join-Path 引用脚本的那一行，不吃头部注释里的提及）
const app = stripFullLineComments(read(join('scripts', 'start-v5-app.ps1')))
const setPos = app.indexOf('$env:DSH_WEB_TRUSTED_HOSTS =')
if (setPos === -1) {
  fail('start-v5-app.ps1 does not set DSH_WEB_TRUSTED_HOSTS')
} else {
  const spawnRef = app.indexOf("Join-Path $root 'start-v5-web.ps1'")
  if (spawnRef !== -1 && setPos > spawnRef) fail('start-v5-app.ps1 sets DSH_WEB_TRUSTED_HOSTS after the spawn line')
}
if (!app.includes('Get-NetAdapter -Physical')) {
  fail('start-v5-app.ps1 trusted-host list must come from physical adapters only (-Physical)')
}

// 4) 传输层开口的边界：专用网络 + 本地子网；不碰红队端口；只建 per-NIC 转发行
//（2026-12-19 实测：通配 0.0.0.0 行的独占 socket 挡死宿主回环绑定 WSAEACCES 10013，
// iphlpsvc 空闲停机还会带走监听——通配路径已删，装机时顺带拉起 iphlpsvc）
const setup = stripFullLineComments(read(join('scripts', 'setup-mobile-lan.ps1')))
if (!/-RemoteAddress\s+LocalSubnet/.test(setup)) fail('setup-mobile-lan.ps1 firewall rule must scope RemoteAddress to LocalSubnet')
if (!/-Profile\s+Private/.test(setup)) fail('setup-mobile-lan.ps1 firewall rule must be Private-profile only')
if (/3096/.test(setup)) fail('setup-mobile-lan.ps1 must never touch the red-team port 3096')
if (/Add-PortProxy\s+'0\.0\.0\.0'/.test(setup)) fail('setup-mobile-lan.ps1 must never add a wildcard portproxy row (blocks the host loopback bind)')
if (!/Remove-AllPortProxies @\('0\.0\.0\.0'\)/.test(setup)) fail('setup-mobile-lan.ps1 must remove any legacy wildcard portproxy row on setup')
if (!/Start-Service -Name iphlpsvc/.test(setup)) fail('setup-mobile-lan.ps1 must start iphlpsvc when stopped (the portproxy listener dies with it)')

// 5) natapp 通道（阶段 3）：配置只允许住 home\mobile（/home/* 已 git-ignored，
//    authtoken 永不入库）；watchdog 存在且同样只认 home\mobile 的配置，全程不碰红队口。
const wdPath = join(root, 'scripts', 'natapp-watchdog.ps1')
let wd = ''
try { wd = stripFullLineComments(readFileSync(wdPath, 'utf8')) } catch { fail('scripts/natapp-watchdog.ps1 missing (natapp channel watchdog)') }
if (wd) {
  if (!/home\\mobile\\channel\.json/.test(wd)) fail('natapp-watchdog.ps1 must read the channel config from home\\mobile\\channel.json only')
  if (/3096/.test(wd)) fail('natapp-watchdog.ps1 must never touch the red-team port 3096')
}
{
  const appRaw = stripFullLineComments(readFileSync(join('scripts', 'start-v5-app.ps1'), 'utf8'))
  if (!appRaw.includes('home\\mobile\\channel.json')) fail('start-v5-app.ps1 must read the natapp channel config from home\\mobile\\channel.json only')
  if (!appRaw.includes('natapp-watchdog.ps1')) fail('start-v5-app.ps1 must spawn the natapp watchdog when the channel is enabled')
}

console.log(bad ? `mobile entry check FAILED（${bad} 处）` : 'mobile entry check OK')
process.exit(bad ? 1 : 0)
