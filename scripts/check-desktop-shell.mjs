// check-desktop-shell.mjs — 桌面壳（tools\gaea-desktop-shell，Electron 薄壳）的静态钉子（2026-12-27）。
// 钉四组：
//   1. 启动器接线：-NoOpen 只打印 GAEA_URL=；壳在位才开壳、-Browser 强制浏览器、浏览器兜底不删；
//   2. 壳的安全面：渲染进程零 Node、只认回环源、外部 http(s) 交系统浏览器、权限按源放行、不开本地路由；
//   3. 壳不碰宿主生命周期：不直接起 dsh web、不杀任何进程，拉起服务只经启动器 -NoOpen；
//   4. 壳 ↔ 网页的标记契约：壳 UA 带 GaeaDesktop、桥同时认 GaeaShell / GaeaDesktop、随包字体只认 GaeaShell。
// 另核出包清单：src\ 下的每个文件都在 build.mjs 的 SOURCE_FILES 里（漏一个 = 打出来的壳少一个模块）。
//
//   node scripts\check-desktop-shell.mjs              报告
//   node scripts\check-desktop-shell.mjs --self-test  负向自测：每条钉子都能被对应的改坏触发
// ps1 的扫描先剥掉整行注释（文档性文字不该撞断言）。
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(join(root, file), 'utf8')
const stripComments = (text) => text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n')
// 去掉行尾的 // 注释与块注释：源码里的说明文字（「不杀进程」）不该撞断言
const stripJsComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+\/\/.*$/gm, '')

const SHELL = 'tools/gaea-desktop-shell'
const main = stripJsComments(read(`${SHELL}/src/main.js`))
const policy = stripJsComments(read(`${SHELL}/src/url-policy.js`))
const ensure = stripJsComments(read(`${SHELL}/src/host-ensure.js`))
const config = stripJsComments(read(`${SHELL}/src/config.js`))
const launcher = stripComments(read('scripts/start-v5-app.ps1'))
const build = read(`${SHELL}/build.mjs`)

const CHECKS = [
  // ---- 1. 启动器接线 ----
  { id: 'launcher-noopen', group: '启动器', text: () => launcher,
    ok: (t) => /\[switch\]\$NoOpen/.test(t) && /if \(\$NoOpen\) \{\s*Write-Output \('GAEA_URL=' \+ \$url\)\s*return\s*\}/.test(t),
    fail: 'start-v5-app.ps1 必须有 -NoOpen：只打印一行 GAEA_URL=<url> 就返回（壳的启动保障读它）' },
  { id: 'launcher-shell-gated', group: '启动器', text: () => launcher,
    ok: (t) => /if \(-not \$Browser -and \(Test-Path \$shellExe\)\) \{\s*Start-Process -FilePath \$shellExe/.test(t) && /Join-Path \$root 'runtime\\desktop-shell\\Gaea\.exe'/.test(t),
    fail: 'start-v5-app.ps1 开壳必须同时满足：没带 -Browser 且 runtime\\desktop-shell\\Gaea.exe 在位' },
  { id: 'launcher-browser-fallback', group: '启动器', text: () => launcher,
    ok: (t) => { const lines = t.split('\n').filter((l) => l.trim() !== ''); return /Start-Process -FilePath \$url \| Out-Null/.test(lines[lines.length - 1]) },
    fail: 'start-v5-app.ps1 最后一条有效语句必须是 Start-Process $url（浏览器兜底不删）' },
  { id: 'launcher-no-old-shell', group: '启动器', text: () => launcher,
    ok: (t) => !/gaea-shell\.exe|tools\\gaea-shell/.test(t),
    fail: 'start-v5-app.ps1 不得再引用 12-13 的旧裸壳（tools\\gaea-shell，已由桌面壳取代）' },

  // ---- 2. 安全面 ----
  { id: 'renderer-no-node', group: '安全面', text: () => main,
    ok: (t) => /nodeIntegration: false/.test(t) && /contextIsolation: true/.test(t) && /sandbox: true/.test(t) && /webviewTag: false/.test(t)
      && !/nodeIntegration: true|contextIsolation: false|webSecurity: false|webviewTag: true|sandbox: false/.test(t),
    fail: '壳的渲染进程必须零 Node：nodeIntegration 关、contextIsolation 开、sandbox 开、webview 关' },
  { id: 'loopback-only', group: '安全面', text: () => config + policy,
    ok: (t) => /baseUrl: `http:\/\/127\.0\.0\.1:\$\{port\}`/.test(t) && /u\.origin === origin/.test(t) && !/0\.0\.0\.0|localhost/.test(t),
    fail: '壳只认 http://127.0.0.1:<port> 回环源（与启动器同口径），不得放宽到 localhost 或通配' },
  { id: 'external-to-browser', group: '安全面', text: () => main,
    ok: (t) => /setWindowOpenHandler\(/.test(t) && /action: 'deny'/.test(t)
      && /shell\.openExternal\(state\.lastUrl && isAppUrl\(state\.lastUrl, config\.baseUrl\) \? state\.lastUrl : config\.baseUrl\)/.test(t)
      && /classifyNavigation\(url, config\.baseUrl\) === 'external'\) void shell\.openExternal\(url\)/.test(t)
      && /if \(kind === 'external'\) void shell\.openExternal\(details\.url\)/.test(t),
    fail: '外部 http(s) 必须交系统浏览器：失败页的「在浏览器中打开」、开窗、页内跳转三处都要 shell.openExternal，其余一律 deny' },
  { id: 'permissions-scoped', group: '安全面', text: () => main,
    ok: (t) => /setPermissionRequestHandler\(/.test(t) && /setPermissionCheckHandler\(/.test(t) && /ALLOWED_PERMISSIONS\.has\(permission\) && isAppUrl\(origin, config\.baseUrl\)/.test(t),
    fail: '权限按源放行：请求与检查两个 handler 都要有，且必须是「白名单内 + 应用内源」' },
  { id: 'no-local-routes', group: '安全面', text: () => main + ensure + policy + config,
    ok: (t) => !/protocol\.handle\(|\.listen\(|createServer\(|\.registerSchemesAsPrivileged\(/.test(t),
    fail: '壳不开任何本地路由 / 服务（壳 ↔ 页面只走 console 与注入式调用）' },

  // ---- 3. 不碰宿主生命周期 ----
  { id: 'no-kill-no-host', group: '宿主边界', text: () => main + ensure + config,
    ok: (t) => !/taskkill|Stop-Process|process\.kill\(|\.kill\(/.test(t.replace(/child\.kill\(\)/g, '')) && !/bin\.js|dsh(\.cmd)?\s+web|start-v5-web/.test(t),
    fail: '壳不杀任何进程（超时只结束启动器自己）、不直接起 dsh web：拉起服务只经启动器脚本' },
  { id: 'launcher-only-path', group: '宿主边界', text: () => main + config,
    ok: (t) => /'powershell\.exe',\s*args: \['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', config\.launcher, '-NoOpen'\]/.test(t)
      && /launcher: env\.GAEA_SHELL_LAUNCHER \|\| join\(root, 'scripts', 'start-v5-app\.ps1'\)/.test(t),
    fail: '拉起服务的唯一路径 = powershell -File <scripts\\start-v5-app.ps1> -NoOpen（测试替换口 GAEA_SHELL_LAUNCHER 只许换这一个值）' },
  { id: 'token-redacted', group: '宿主边界', text: () => main,
    ok: (t) => !/\$\{url\}|\$\{details\.url\}|\$\{target\.url\}/.test(t.replace(/redactUrl\([^)]*\)/g, 'R')) && /redactText\(detail\)/.test(t),
    fail: '带凭据的地址不落日志：页面 / 日志里出现的 url 一律经 redactUrl / redactText' },

  // ---- 4. 标记契约 ----
  { id: 'ua-mark', group: '标记契约', text: () => config,
    ok: (t) => /export const UA_MARK = 'GaeaDesktop'/.test(t) && /app\.userAgentFallback = `\$\{app\.userAgentFallback\} \$\{UA_MARK\}\/\$\{VERSION\}`/.test(main),
    fail: '桌面壳的 UA 标记是 GaeaDesktop，且必须接在默认 UA 末尾（网页侧桥据此装提醒通道）' },
  { id: 'bridge-marks', group: '标记契约', text: () => read('plugins/gaea-desktop/client/mobile/shellBridge.ts'),
    ok: (t) => /const UA_MARKS = \['GaeaShell', 'GaeaDesktop'\]/.test(t) && /UA_MARKS\.some\(\(mark\) => ua\.indexOf\(mark\) >= 0\)/.test(t),
    fail: 'shellBridge.ts 必须同时认 GaeaShell（手机壳）与 GaeaDesktop（桌面壳）' },
  { id: 'fonts-mobile-only', group: '标记契约', text: () => read('plugins/gaea-wenxue/client/index.tsx'),
    ok: (t) => /const SHELL_UA_MARK = 'GaeaShell'/.test(t),
    fail: '随包字体仍只认 GaeaShell（桌面壳不供给字体）——别把它放宽到 GaeaDesktop' },

  // ---- 出包清单 ----
  { id: 'build-manifest', group: '出包', text: () => build,
    ok: (t) => {
      const block = /const SOURCE_FILES = \[([\s\S]*?)\]/.exec(t)
      if (!block) return false
      const files = readdirSync(join(root, SHELL, 'src')).sort()
      const listed = [...block[1].matchAll(/'(src\/[^']+)'/g)].map((m) => m[1].slice(4)).sort()
      return files.length === listed.length && files.every((file, i) => file === listed[i])
    },
    fail: 'build.mjs 的 SOURCE_FILES 必须列出 src\\ 下的全部文件（多一个少一个都红）' },
]

// 负向自测：每条钉子配一个「改坏」，确认钉子会红
const BREAKS = {
  'launcher-noopen': (t) => t.replace(/if \(\$NoOpen\) \{[\s\S]*?\n\}/, "if ($NoOpen) { Start-Process -FilePath $url | Out-Null; return }"),
  'launcher-shell-gated': (t) => t.replace('if (-not $Browser -and (Test-Path $shellExe)) {', 'if ($true) {'),
  'launcher-browser-fallback': (t) => t.replace('Start-Process -FilePath $url | Out-Null', 'Write-Output $url'),
  'launcher-no-old-shell': (t) => t + "\n$shellExe = Join-Path $root 'runtime\\bin\\gaea-shell.exe'",
  'renderer-no-node': (t) => t.replace('nodeIntegration: false', 'nodeIntegration: true'),
  'loopback-only': (t) => t.replace('u.origin === origin', "(u.hostname === 'localhost' || u.origin === origin)"),
  'external-to-browser': (t) => t.replace("if (kind === 'external') void shell.openExternal(details.url)", "if (kind === 'external') return"),
  'permissions-scoped': (t) => t.replace("return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(origin, config.baseUrl)", 'return true'),
  'no-local-routes': (t) => t + '\napp.protocol.handle("gaea", () => {})\n',
  'no-kill-no-host': (t) => t + "\nspawn('node', ['node_modules/@deepseek-ai/dsh/lib/bin.js', 'web'])\n",
  'launcher-only-path': (t) => t.replace("config.launcher, '-NoOpen']", "config.launcher]"),
  'token-redacted': (t) => t.replace("log.info(`已连接（${via}）${redactUrl(url)}`)", 'log.info(`已连接 ${url}`)'),
  'ua-mark': (t) => t.replace("export const UA_MARK = 'GaeaDesktop'", "export const UA_MARK = 'GaeaShell'"),
  'bridge-marks': (t) => t.replace("const UA_MARKS = ['GaeaShell', 'GaeaDesktop']", "const UA_MARKS = ['GaeaShell']"),
  'fonts-mobile-only': (t) => t.replace("const SHELL_UA_MARK = 'GaeaShell'", "const SHELL_UA_MARK = 'GaeaDesktop'"),
  'build-manifest': (t) => t.replace("'src/settings.js', ", ''),
}

let bad = 0
const fail = (message) => { bad += 1; console.error('FAIL: ' + message) }

if (process.argv.includes('--self-test')) {
  for (const check of CHECKS) {
    const original = check.text()
    if (!check.ok(original)) { fail(`自测前提不成立：${check.id} 在当前源码上就不是绿的（先修源码再自测）`); continue }
    const mutate = BREAKS[check.id]
    if (typeof mutate !== 'function') { fail(`自测缺改坏用例：${check.id}`); continue }
    const mutated = mutate(original)
    if (mutated === original) { fail(`自测改坏没生效（锚点找不到）：${check.id}`); continue }
    if (check.ok(mutated)) fail(`自测：${check.id} 改坏后仍是绿的——钉子没牙`)
  }
  console.log(bad ? `desktop shell guard self-test FAILED（${bad}）` : `desktop shell guard self-test OK（${CHECKS.length} 条钉子逐条改坏全中）`)
  process.exit(bad ? 1 : 0)
}

const groups = new Set()
for (const check of CHECKS) {
  let alive = true
  try { alive = check.ok(check.text()) } catch { alive = false }
  if (!alive) { fail(check.fail); groups.add(check.group) }
}
console.log(bad ? `desktop shell guard FAILED（${bad}/${CHECKS.length}）` : `desktop shell guard OK（${CHECKS.length} 条：启动器接线 / 安全面 / 宿主边界 / 标记契约 / 出包清单）`)
process.exit(bad ? 1 : 0)
