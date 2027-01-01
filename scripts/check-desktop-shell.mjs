// check-desktop-shell.mjs — 桌面壳（tools\gaea-desktop-shell，Electron 薄壳）的静态钉子（2026-12-27）。
// 钉七组：
//   1. 启动器接线：-NoOpen 只打印 GAEA_URL=；壳在位才开壳、-Browser 强制浏览器、浏览器兜底不删；
//      六处 spawn 一律经 Start-Detached（agent 工具的 shell 跑在 kill-on-close Job 里时经 WMI 建到 Job 外，2026-12-28）；
//   2. 壳的安全面：渲染进程零 Node、只认回环源、外部 http(s) 交系统浏览器、权限按源放行、不开本地路由、
//      preload 只向页面世界暴露官方那份 __DSH_HOST_PATHS__ 且只对 Gaea 自己的页面、每条 IPC 都验发送方；
//   3. 壳不碰宿主生命周期：不直接起 dsh web、不杀任何进程，拉起服务只经启动器 -NoOpen；重建只跑 build.mjs；
//      页面在位而宿主没了时壳会守望到并重新交接（host-watch 接线 + 默认口径）；
//   4. 壳 ↔ 网页的标记契约：壳 UA 带 GaeaDesktop、桥同时认 GaeaShell / GaeaDesktop、随包字体只认 GaeaShell、
//      进板块走 gaea-open-board、两端的板块目录一致；
//      左列交还官方 ui-sidebar（2027-01-01）：profile 补丁不再停用它、gaea-sidebar 不注册 sidebar 槽、
//      导航条是 shell.overlay 的悬浮导轨、板块行为（筛选 / 预设 / 归属 / 建书）钉 gaea-sidebar/client 源码；
//   5. 官方桌面同款：无原生标题栏 + 覆盖条（高度取官方常量）、快捷键走不可见菜单项、系统通知的写法、不打 data-platform；
//   6. Windows 集成只在打包态：协议 / 跳转列表 / 自启 / 快捷方式；快捷方式带应用身份标记，旧网页入口只认启动器那一种；
//   7. 出包清单：src\ 下的每个文件都在 build.mjs 的 SOURCE_FILES 里，exe 图标经 rcedit 换上。
//
//   node scripts\check-desktop-shell.mjs              报告
//   node scripts\check-desktop-shell.mjs --self-test  负向自测：每条钉子都能被对应的改坏触发
// ps1 的扫描先剥掉整行注释；js 剥掉注释（文档性文字不该撞断言）。
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(join(root, file), 'utf8')
const stripComments = (text) => text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n')
// 去掉行尾的 // 注释与块注释：源码里的说明文字（「不杀进程」）不该撞断言
const stripJsComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+\/\/.*$/gm, '')
const count = (text, pattern) => (text.match(pattern) || []).length

const SHELL = 'tools/gaea-desktop-shell'
const main = stripJsComments(read(`${SHELL}/src/main.js`))
const preload = stripJsComments(read(`${SHELL}/src/preload.cjs`))
const policy = stripJsComments(read(`${SHELL}/src/url-policy.js`))
const ensure = stripJsComments(read(`${SHELL}/src/host-ensure.js`))
const hostWatch = stripJsComments(read(`${SHELL}/src/host-watch.js`))
const config = stripJsComments(read(`${SHELL}/src/config.js`))
const caption = stripJsComments(read(`${SHELL}/src/caption.js`))
const shortcuts = stripJsComments(read(`${SHELL}/src/shortcuts.js`))
const boards = stripJsComments(read(`${SHELL}/src/boards.js`))
const launcher = stripComments(read('scripts/start-v5-app.ps1'))
// 启动器的 spawn 库（2026-12-28）：detached-spawn.ps1，启动器 dot-source 它
const detached = stripComments(read('scripts/detached-spawn.ps1'))
const build = read(`${SHELL}/build.mjs`)
const shellPkg = read(`${SHELL}/package.json`)
const bridge = read('plugins/gaea-desktop/client/mobile/shellBridge.ts')
const boardHomes = read('plugins/gaea-desktop/client/boardHomes.tsx')
// gaea-sidebar 的客户端源码（2027-01-01 起左列交还官方 ui-sidebar，本包只剩悬浮导轨 + 板块行为层；
// client/ 下的源码经 build.mjs 打成 lib/client.js）。钉子钉源码、不钉生成物——2027-01-01 前这里是
// scripts/fork-sidebar.mjs 对官方压缩包做字符串手术的 fork，钉子全钉在压缩产物上，基座每升一次都要
// 重新找锚点。index.tsx = 登记；boards.ts = 板块目录与状态；rail.tsx = 悬浮导轨 + 板块行为；
// policy.ts = 新会话按板块预设 + 工作区首建；chip.tsx = 新会话行旁的板块标签。
const sidebarSrc = (file) => stripJsComments(read(`plugins/gaea-sidebar/client/${file}`))
const sbIndex = sidebarSrc('index.tsx')
const sbBoards = sidebarSrc('boards.ts')
const sbRail = sidebarSrc('rail.tsx')
const sbPolicy = sidebarSrc('policy.ts')
const sbChip = sidebarSrc('chip.tsx')
const sbMenu = sidebarSrc('menu.tsx')
const sidebarPkg = JSON.parse(read('plugins/gaea-sidebar/package.json'))
// profile 补丁（剥掉注释行）：官方 ui-sidebar 必须在场
const profilePatch = stripComments(read('home/profiles/web/cordis.patch.yml'))
// 工作区归属面板（gaea-desktop 客户端）与它的三处入口：归属键 / 事件名要和左列行为层逐字一致
const assignPanel = read('plugins/gaea-desktop/client/workspaceAssign.tsx') + read('plugins/gaea-desktop/client/index.tsx') + read(`${SHELL}/src/boards.js`)
// 归属的读写方（2026-12-28 起真源在宿主、各端共用）：共享客户端模块 + gaea-desktop 宿主半边的路由，
// 以及经它读写的众神殿 / 造价 / 方案客户端
const assignShared = read('plugins/_shared/client/boardAssignments.ts')
const desktopHost = read('plugins/gaea-desktop/lib/index.js')
const pantheonClient = read('plugins/gaea-pantheon/client/index.tsx')
const costClient = read('plugins/gaea-cost/client/index.tsx')
const proposalClient = read('plugins/gaea-proposal/client/index.tsx')
// 板块首页本体（gaea-desktop client/boardHome.tsx）：点板块不再新建会话
const boardHome = read('plugins/gaea-desktop/client/boardHome.tsx')

const CHECKS = [
  // ---- 1. 启动器接线 ----
  { id: 'launcher-noopen', group: '启动器', text: () => launcher,
    ok: (t) => /\[switch\]\$NoOpen/.test(t) && /if \(\$NoOpen\) \{\s*Write-Output \('GAEA_URL=' \+ \$url\)\s*return\s*\}/.test(t),
    fail: 'start-v5-app.ps1 必须有 -NoOpen：只打印一行 GAEA_URL=<url> 就返回（壳的启动保障读它）' },
  { id: 'launcher-shell-gated', group: '启动器', text: () => launcher,
    ok: (t) => /if \(-not \$Browser -and \(Test-Path \$shellExe\)\) \{\s*Start-Detached -Exe \$shellExe -Arguments [^\n]*-Visible/.test(t) && /Join-Path \$root 'runtime\\desktop-shell\\Gaea\.exe'/.test(t),
    fail: 'start-v5-app.ps1 开壳必须同时满足：没带 -Browser 且 runtime\\desktop-shell\\Gaea.exe 在位（窗口可见、经 Start-Detached 脱离调用者的 Job）' },
  { id: 'launcher-browser-fallback', group: '启动器', text: () => launcher,
    ok: (t) => { const lines = t.split('\n').filter((l) => l.trim() !== ''); return /Start-Detached -Exe 'cmd\.exe' -Arguments \('\/c start "" "' \+ \$url \+ '"'\) -WorkDir \$root \| Out-Null/.test(lines[lines.length - 1]) },
    fail: 'start-v5-app.ps1 最后一条有效语句必须是打开浏览器（经 cmd START + Start-Detached，URL 带引号；浏览器兜底不删）' },
  { id: 'launcher-no-old-shell', group: '启动器', text: () => launcher,
    ok: (t) => !/gaea-shell\.exe|tools\\gaea-shell/.test(t),
    fail: 'start-v5-app.ps1 不得再引用 12-13 的旧裸壳（tools\\gaea-shell，已由桌面壳取代）' },
  { id: 'launcher-detached-spawn', group: '启动器', text: () => launcher + '\n<<<DETACHED>>>\n' + detached,
    ok: (t) => {
      const [l, d] = t.split('\n<<<DETACHED>>>\n')
      const code = (s) => String(s || '').split('\n').map((x) => x.split('#')[0]).join('\n')
      const L = code(l), D = code(d)
      const spawnSites = (L.match(/\bStart-Detached\b/g) || []).length
      const launcherBare = L.split('\n').filter((x) => /\bStart-Process\b/.test(x))
      const libBare = D.split('\n').filter((x) => /\bStart-Process\b/.test(x) && !/\bWrite-Host\b/.test(x))
      return /^\s*\. \(Join-Path \$root 'scripts\\detached-spawn\.ps1'\)/m.test(L)
        && launcherBare.length === 0 && spawnSites >= 6
        && libBare.length === 1 && /Start-Process @plain/.test(libBare[0])
        && /Win32_Process/.test(D) && /KillOnJobClose/.test(D) && /0x2000/.test(D)
    },
    fail: 'start-v5-app.ps1 的六处 spawn（宿主包装 / natapp 客户端 / 看门狗 / caddy / 开壳 / 开浏览器）必须一律经 Start-Detached（detached-spawn.ps1：kill-on-close Job 里走 WMI、环境整表传、失败回退 Start-Process）；裸 Start-Process 只许出现在回退那一处——2026-12-28 宿主随拉起它的 Job 被静默终止' },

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
      && /if \(action === 'open-browser'\) \{\s*void openInBrowser\(\)/.test(t) && /await shell\.openExternal\(target\.url\)/.test(t)
      && /classifyNavigation\(url, config\.baseUrl\) === 'external'\) void shell\.openExternal\(url\)/.test(t)
      && /if \(kind === 'external'\) void shell\.openExternal\(details\.url\)/.test(t),
    fail: '外部 http(s) 必须交系统浏览器：失败页的「在浏览器中打开」（经启动器交接地址）、开窗、页内跳转三处都要 shell.openExternal，其余一律 deny' },
  { id: 'permissions-scoped', group: '安全面', text: () => main,
    ok: (t) => /setPermissionRequestHandler\(/.test(t) && /setPermissionCheckHandler\(/.test(t) && /ALLOWED_PERMISSIONS\.has\(permission\) && isAppUrl\(origin, config\.baseUrl\)/.test(t),
    fail: '权限按源放行：请求与检查两个 handler 都要有，且必须是「白名单内 + 应用内源」' },
  { id: 'no-local-routes', group: '安全面', text: () => main + ensure + policy + config,
    ok: (t) => !/protocol\.handle\(|\.listen\(|createServer\(|\.registerSchemesAsPrivileged\(/.test(t),
    fail: '壳不开任何本地路由 / 服务（壳 ↔ 页面只走 console 与注入式调用）' },
  { id: 'preload-sandboxed', group: '安全面', text: () => main,
    ok: (t) => count(t, /preload:/g) === 1 && /preload: join\(here, 'preload\.cjs'\)/.test(t)
      && /sandbox: true,\s*webviewTag: false,[\s\S]{0,400}preload: join\(here, 'preload\.cjs'\)/.test(t),
    fail: '主窗口只挂这一个沙箱 preload，且它与 nodeIntegration 关 / contextIsolation 开 / sandbox 开写在一起；子窗口（登录弹窗）不挂' },
  { id: 'preload-minimal-bridge', group: '安全面', text: () => preload,
    ok: (t) => count(t, /exposeInMainWorld\(/g) === 1
      && /if \(onShellPage\(\)\) \{\s*contextBridge\.exposeInMainWorld\('__DSH_HOST_PATHS__', Object\.freeze\(\{[\s\S]*?\}\)\)/.test(t)
      && /pathFor: \(file\) => \{\s*try \{\s*return webUtils\.getPathForFile\(file\) \|\| ''/.test(t)
      && !/contextBridge\.exposeInMainWorld\('__DSH_HOST_PATHS__', Object\.freeze\(\{[^}]*ipcRenderer/.test(t)
      && /const onShellPage = \(\) => location\.protocol === 'file:' \|\| \(appOrigin !== '' && location\.origin === appOrigin\)/.test(t),
    fail: 'preload 向页面世界只暴露官方那份 __DSH_HOST_PATHS__（pathFor = webUtils.getPathForFile），只对 Gaea 自己的页面暴露；其余一律留在隔离世界' },
  { id: 'ipc-sender-checked', group: '安全面', text: () => main,
    ok: (t) => {
      // 预加载的每一处 ipcMain 处理器，第一句话都得验发送方（主窗口主框架）；从传入文本现算，负向自测才改得动
      const handlers = t.split(/ipcMain\.(?:handle|on)\(/).slice(1)
      return handlers.length >= 4 && handlers.every((handler) => /^[\s\S]{0,220}?isMainSender\(event\)/.test(handler))
    },
    fail: '每一条 ipcMain 处理器的第一句话都必须验发送方 isMainSender(event)（主窗口的主框架），否则登录弹窗那种子窗口也发得进来' },

  // ---- 3. 不碰宿主生命周期 ----
  { id: 'no-kill-no-host', group: '宿主边界', text: () => main + ensure + config,
    ok: (t) => !/taskkill|Stop-Process|process\.kill\(|\.kill\(/.test(t.replace(/child\.kill\(\)/g, '')) && !/bin\.js|dsh(\.cmd)?\s+web|start-v5-web/.test(t),
    fail: '壳不杀任何进程（超时只结束启动器自己）、不直接起 dsh web：拉起服务只经启动器脚本' },
  { id: 'launcher-only-path', group: '宿主边界', text: () => main + config,
    ok: (t) => /'powershell\.exe',\s*args: \['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', config\.launcher, '-NoOpen'\]/.test(t)
      && /launcher: env\.GAEA_SHELL_LAUNCHER \|\| join\(root, 'scripts', 'start-v5-app\.ps1'\)/.test(t),
    fail: '拉起服务的唯一路径 = powershell -File <scripts\\start-v5-app.ps1> -NoOpen（测试替换口 GAEA_SHELL_LAUNCHER 只许换这一个值）' },
  { id: 'rebuild-is-build-script', group: '宿主边界', text: () => main,
    ok: (t) => /const script = join\(config\.root, 'tools', 'gaea-desktop-shell', 'build\.mjs'\)/.test(t) && /spawn\('node', \[script\], \{ cwd: config\.root, windowsHide: true/.test(t),
    fail: '托盘的「重建桌面壳」只许跑仓库里的 tools\\gaea-desktop-shell\\build.mjs，不另起别的' },
  { id: 'host-watch-wired', group: '宿主边界', text: () => main + hostWatch,
    ok: (t) => /import \{ createHostWatch[,}]/.test(t)
      && /const hostWatch = createHostWatch\(\{\s*probe: \(\) => probeHost\(fetch, config\.baseUrl\),\s*isActive: \(\) => !state\.booting && !state\.onConnectingPage && !state\.quitting && !!state\.lastUrl,\s*onLost: \(\) => \{[\s\S]{0,500}scheduleReconnect\(0\)/.test(t)
      && /powerMonitor\.on\('resume', \(\) => hostWatch\.reset\(\)\)/.test(t)
      && /hostWatch\.start\(\)/.test(t) && /hostWatch\.stop\(\)/.test(t)
      && /HOST_WATCH_INTERVAL_MS = 15_000/.test(t) && /HOST_WATCH_MISSES = 3/.test(t),
    fail: '壳要守望宿主：页面在位时每 15 秒探一次、连续 3 次（约 45 秒，避开一次正常重启的停机窗口）不应答就重新交接（scheduleReconnect(0)）；就绪判定含 booting / 连接页 / 退出中三道闸；唤醒重置；装配处 start、quitShell 里 stop——2026-12-28 宿主没了壳在离线页停了一小时' },
  { id: 'reconnect-cap-after-load', group: '宿主边界', text: () => main,
    ok: (t) => /await loadApp\(target\.url, target\.via\)\s*state\.reconnects = \[\]/.test(t) && !/state\.reconnects = \[\]\s*await loadApp\(target\.url/.test(t),
    fail: '重连计数（两分钟三次）只能在页面真加载成之后清（loadApp 之后）：清在之前的话，启动器给了地址而页面加载失败时会无限转——2026-12-28 宿主守望活体验证里转了 11 次' },
  { id: 'token-redacted', group: '宿主边界', text: () => main,
    ok: (t) => !/\$\{url\}|\$\{details\.url\}|\$\{target\.url\}/.test(t.replace(/redactUrl\([^)]*\)/g, 'R')) && /redactText\(detail\)/.test(t),
    fail: '带凭据的地址不落日志：页面 / 日志里出现的 url 一律经 redactUrl / redactText' },

  // ---- 4. 标记契约 ----
  { id: 'ua-mark', group: '标记契约', text: () => config,
    ok: (t) => /export const UA_MARK = 'GaeaDesktop'/.test(t) && /app\.userAgentFallback = `\$\{app\.userAgentFallback\} \$\{UA_MARK\}\/\$\{VERSION\}`/.test(main),
    fail: '桌面壳的 UA 标记是 GaeaDesktop，且必须接在默认 UA 末尾（网页侧桥据此装提醒通道）' },
  { id: 'bridge-marks', group: '标记契约', text: () => bridge,
    ok: (t) => /const UA_MARKS = \['GaeaShell', 'GaeaDesktop'\]/.test(t) && /UA_MARKS\.some\(\(mark\) => ua\.indexOf\(mark\) >= 0\)/.test(t),
    fail: 'shellBridge.ts 必须同时认 GaeaShell（手机壳）与 GaeaDesktop（桌面壳）' },
  { id: 'fonts-mobile-only', group: '标记契约', text: () => read('plugins/gaea-wenxue/client/index.tsx'),
    ok: (t) => /const SHELL_UA_MARK = 'GaeaShell'/.test(t),
    fail: '随包字体仍只认 GaeaShell（桌面壳不供给字体）——别把它放宽到 GaeaDesktop' },
  { id: 'bridge-board-command', group: '标记契约', text: () => bridge,
    ok: (t) => /import \{ LAUNCHER_BOARDS \} from '\.\.\/boardHomes\.tsx'/.test(t) && /if \(message\.t === 'board'\) \{\s*openBoard\(message\.id\)/.test(t)
      && /window\.dispatchEvent\(new CustomEvent\('gaea-open-board', \{ detail: \{ label: board\.label \} \}\)\)/.test(t),
    fail: '壳的「进入板块」（{ t: \'board\', id }）必须走首页那条 gaea-open-board 事件，id 只认 LAUNCHER_BOARDS 里的' },
  { id: 'boards-match-web', group: '标记契约', text: () => boards,
    ok: (t) => {
      const shellBoards = [...t.matchAll(/\{ id: '([a-z]+)', label: '([^']+)', group: '(\w+)' \}/g)].map((m) => ({ id: m[1], label: m[2], group: m[3] }))
      const webBlock = /export const LAUNCHER_BOARDS: LauncherBoard\[\] = \[([\s\S]*?)\n\]/.exec(boardHomes)
      if (!webBlock || shellBoards.length === 0) return false
      const webBoards = [...webBlock[1].matchAll(/id: '(\w+)',\s*label: '([^']+)',[\s\S]*?group: '(\w+)'/g)].map((m) => ({ id: m[1], label: m[2], group: m[3] }))
      return shellBoards.length === webBoards.length && shellBoards.every((board) => webBoards.some((web) => web.id === board.id && web.label === board.label && web.group === board.group))
    },
    fail: '壳的板块目录（src\\boards.js）必须与网页首页目录 LAUNCHER_BOARDS 逐项一致（id / 名称 / 分组）——跳转列表与 gaea:// 靠它对上' },

  // ---- 4b. 左列与导轨（2027-01-01 用户令「左侧面板改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」）----
  { id: 'official-sidebar-restored', group: '左列与导轨', text: () => profilePatch + '\n<<<PKG>>>\n' + sbIndex,
    ok: (t) => {
      const [patch, index] = t.split('\n<<<PKG>>>\n')
      const inject = sidebarPkg.dsh?.client?.inject || []
      // 补丁里 ui-sidebar 的条目（若有）不得带 disabled
      const noDisable = ![...patch.matchAll(/- id: ui-sidebar[ \t]*$/gm)].some((m) => /disabled/.test(patch.slice(m.index, m.index + 300).split(/\n- /)[0]))
      // gaea-sidebar 只许挂两个官方子槽——新会话行的 hoc 槽 sidebar.session.action 与「更多」
      // 菜单的行槽 sidebar.panellist.actions（官方 ui-entry-customization 登记在先，list 槽按
      // id 分格、各行其格，不占官方的格）；sidebar 壳槽仍由官方包独占（子槽名全局唯一，双声明
      // =required 插件激活失败卡启动）
      const slotNames = index.match(/name: 'sidebar[^']*'|inject\('sidebar[^']*'/g) || []
      return noDisable && inject.includes('@deepseek-ai/dsh-client-ui-sidebar')
        && slotNames.every((s) => /'sidebar\.(session\.action|panellist\.actions)'/.test(s))
    },
    fail: '左列是官方 ui-sidebar 原样（2027-01-01 用户令）：profile 补丁不得再停用 ui-sidebar；gaea-sidebar 的 dsh.client.inject 必须带官方 ui-sidebar 包（等它先就位），且只许挂 sidebar.session.action / sidebar.panellist.actions 两个官方子槽——sidebar 壳槽由官方包独占，双声明会让 required 插件激活失败卡启动' },
  { id: 'rail-floating-overlay', group: '左列与导轨', text: () => sbIndex + '\n<<<RAIL>>>\n' + sbRail,
    ok: (t) => {
      const [, rail] = t.split('\n<<<RAIL>>>\n')
      return /ctx\.slots\.inject\('shell\.overlay', \(\) =>\s*ctx\.slots\.register\(\{ name: 'shell\.overlay', id: 'gaea-rail' \}, function GaeaRail\(props: Record<string, unknown>\) \{\s*return <RailDock \{\.\.\.props\} ctx=\{ctx\} \/>\s*\}\)/.test(t)
        && /<div data-gaea-rail-dock="" style=\{\{ position: 'absolute', inset: 0, pointerEvents: 'none' \}\}>/.test(rail)
        && /<div data-gaea-rail-hover="" aria-hidden="true" style=\{\{ position: 'absolute', left: 0, top, bottom: 0, width: 10, pointerEvents: 'auto' \}\} \/>/.test(rail)
        && /const top = 'var\(--dsh-frame-top-clearance, 0px\)'/.test(rail)
        && /transform: 'translateX\(-103%\)'/.test(rail) && /transition: 'transform 220ms cubic-bezier\(\.22,\.78,\.22,1\) 300ms'/.test(rail)
        && /\[data-gaea-rail-dock\]:hover \[data-gaea-rail\]\{transform:translateX\(0\)!important;/.test(rail)
        && /@media \(max-width:767px\)\{\[data-gaea-rail-dock\]\{display:none!important;\}\}/.test(rail)
        // 官方左列的栅格不许再被改：收起宽度是上游布局的事（fork 时代把首列改 0px 的观察器随 fork 退场）
        && !/gridTemplateColumns|--dsh-windows-sidebar-width/.test(rail)
    },
    fail: '导航条是独立于左列的悬浮导轨（用户令）：登记进上游布局的壳层槽 shell.overlay（追加条目 gaea-rail）；条目组件必须把槽系统注入的标准属性（useWorkspaces / useSessions / usePanelInfo）原样转发给 RailDock——漏转会拿到空快照、树过滤器把全部行藏光（2027-01-01 活体首验抓到）；默认藏在视口左缘外、左缘 10px 触发带悬停弹入、顶边让出 --dsh-frame-top-clearance、手机档不画；不许再改官方左列的栅格' },
  { id: 'board-chip', group: '左列与导轨', text: () => sbIndex + '\n<<<CHIP>>>\n' + sbChip,
    ok: (t) => {
      const [, chip] = t.split('\n<<<CHIP>>>\n')
      return /ctx\.slots\.inject\('sidebar\.session\.action', \(\) =>\s*ctx\.slots\.register\(\{ name: 'sidebar\.session\.action', id: 'gaea-board-chip' \}, BoardSessionAction\),?\s*\)/.test(t)
        && /\{props\.children\}/.test(chip) && /const wide = !!props\.wide/.test(chip) && /\{wide \? \(/.test(chip)
        && /data-gaea-board-chip=""[\s\S]*?data-gaea-board=\{board\}[\s\S]*?title=\{`当前板块：\$\{board\}`\}/.test(chip)
    },
    fail: '新会话行旁要标得出当前板块（新会话按板块预设建档）：挂官方 ui-sidebar 的 hoc 槽 sidebar.session.action（id gaea-board-chip）；占位者必须原样渲染官方的新会话钮（children——丢了它官方钮就没了），收起态（wide=false）不画标签' },
  { id: 'more-menu-boards', group: '左列与导轨', text: () => sbIndex + '\n<<<MENU>>>\n' + sbMenu,
    ok: (t) => {
      const [, menu] = t.split('\n<<<MENU>>>\n')
      return /ctx\.slots\.inject\('sidebar\.panellist\.actions', \(\) =>\s*ctx\.slots\.register\(\{ name: 'sidebar\.panellist\.actions', id: 'gaea-boards', order: -10 \}, BoardMenuActions\)/.test(t)
        && /import \{ BOARD_META, BOARD_OPEN_EVENT, RAIL \} from '\.\/boards\.ts'/.test(menu)
        && /window\.dispatchEvent\(new CustomEvent\(BOARD_OPEN_EVENT, \{ detail: \{ label \} \}\)\)/.test(menu)
        && /typeof props\.onDismiss === 'function'\) props\.onDismiss\(\)/.test(menu)
    },
    fail: '官方侧栏「更多」菜单里要有导轨的各板块行（2027-01-01 用户令）：挂 list 槽 sidebar.panellist.actions（id gaea-boards，order -10 排官方 ui-entry-customization 行之前）；菜单行不另写执行路径——点击先 onDismiss 收菜单、再派 gaea-open-board 事件由导轨的监听执行 openBoard（与板块首页卡片 / 手机底栏 / 壳桥同一契约）；当前态工作区型看板块状态、面板型看 owner entries 的 active' },
  { id: 'panel-list-rail-only', group: '左列与导轨', text: () => sbRail + '\n<<<BOARDS>>>\n' + sbBoards,
    ok: (t) => {
      const seed = /const RAIL_ONLY_PANELS = \[([^\]]*)\]/.exec(t)
      if (!seed) return false
      const only = seed[1].split(',').map((x) => x.replace(/'/g, '').trim())
      const expected = ['Gaea 首页', '文学', '绘梦', '众神殿', '模型中心', '工具箱', '记忆库', '工作区归属']
      const dsh = /export const DSH: RailEntry\[\] = \[([\s\S]*?)\n\]/.exec(t)
      const dshLabels = dsh ? [...dsh[1].matchAll(/label: '([^']+)'/g)].map((m) => m[1]) : []
      return only.length === expected.length && expected.every((label) => only.includes(label))
        && dshLabels.join(',') === '插件,插件市场,自动化任务,上下文洞察'
        // 造价数据库 / 方案库两块主区面板留在官方面板清单里（2026-12-29 用户令的数据库直达）
        && ['造价数据库', '方案库', ...dshLabels].every((label) => !only.includes(label))
        // 摘行选择器锚在「nav 的直接子 div 的直接子钮」+ 面板行专有的 aria-describedby：上游改了行结构最坏是重新露出，不会多藏
        && t.includes('[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="${label}"]){display:none!important;}')
        && !/\[class\*="_frame"\] nav( > div)?\{display:none!important;\}/.test(t)
        && /\{DSH\.map\(\(entry\) => \(\s*<RailButton key=\{entry\.id\} itemKey=\{entry\.id\} label=\{entry\.label\} active=\{activePanelId === entry\.id\} onClick=\{\(\) => selectPanel\(entry\.id\)\}>/.test(t)
    },
    fail: '官方面板清单（工作区树上方）照旧列 插件 / 插件市场 / 自动化任务 / 上下文洞察 与 造价数据库 / 方案库；入口在悬浮导轨上的 8 个 Gaea 面板从清单里摘掉（2026-12-27 用户令的口径不变）——官方侧栏没有「默认不钉」的口子，只能按 RAIL_ONLY_PANELS 逐个摘，选择器必须锚在面板行上（不许整列藏）；DSH 四件在悬浮导轨上并列一份' },
  { id: 'session-policy', group: '左列与导轨', text: () => sbPolicy + '\n<<<BOARDS>>>\n' + sbBoards + '\n<<<INDEX>>>\n' + sbIndex,
    ok: (t) => /export const inject = \['slots', 'layout', 'uiWorkspace'\]/.test(t)
      && /ctx\.effect\(\(\) => installSessionPolicy\(ctx\), 'gaea-sidebar: board session policy'\)/.test(t)
      && /const CORDIS_ORIGINAL = Symbol\.for\('cordis\.original'\)/.test(t) && /const raw = uiWorkspace && uiWorkspace\[CORDIS_ORIGINAL\]/.test(t)
      && /const meta = BOARD_META\[getBoard\(\)\]/.test(t)
      && /if \(options && options\.agentPreset\) \{\s*orig\.call\(this, workspaceId, options\)\s*return\s*\}/.test(t)
      && /if \(!meta \|\| !meta\.preset \|\| meta\.mode !== 'workspace'\) \{\s*orig\.call\(this, workspaceId, options\)\s*return\s*\}/.test(t)
      && /orig\.call\(self, target, \{ \.\.\.\(options \|\| \{\}\), agentPreset: meta\.preset \}\)/.test(t)
      && /if \(!api\.synced\(\)\) await Promise\.resolve\(api\.whenSynced\(\)\)\.catch\(\(\) => \{\}\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: \{ \[wid\]: \[meta\.label\] \}, settle: \[wid\] \}\)/.test(t)
      && /wrapped\.__gaeaBoardPolicy = true/.test(t) && /if \(orig\.__gaeaBoardPolicy\) return \(\) => \{\}/.test(t)
      && /if \(target\.startSession !== wrapped\) return\s*if \(own\) target\.startSession = orig\s*else delete target\.startSession/.test(t)
      && ['聊天:chat', '编程:code', '造价:cost', '方案:proposal', '文学:wenxue', '众神殿:pantheon'].every((pair) => {
        const [label, preset] = pair.split(':')
        return t.includes(`'${label}': { label: '${label}', mode: 'workspace'`) && new RegExp(`'${label}': \\{ label: '${label}', mode: 'workspace'[^\\n]*preset: '${preset}'`).test(t)
      }),
    fail: '板块内新建会话按板块预设建档（聊天=chat / 编程=code / 造价=cost / 方案=proposal / 文学=wenxue / 众神殿=pantheon）：策略落在 uiWorkspace.startSession 一处收口（官方新会话钮 / 快捷键 / 树行「在 X 中新建会话」全汇到它），装在 cordis 可追踪代理的本体上（Symbol.for(\'cordis.original\')，挂代理上装不住）；显式带 agentPreset 的调用与面板型板块原样放行；判断「板块有没有工作区」前先等归属跟宿主对过（否则凭空再建一个板块默认工作区）；首建的板块工作区要带着 settle 归入；卸载还原原方法。inject 必须等 layout / uiWorkspace 就位' },
  { id: 'tree-filter', group: '左列与导轨', text: () => sbRail,
    ok: (t) => /styleEl\.setAttribute\('data-gaea-tree-filter', ''\)/.test(t)
      && /const boardRestricted = \(\(BOARD_META\[currentBoard\] \|\| \{\}\)\.mode \|\| 'panel'\) === 'workspace'/.test(t)
      && /if \(hiddenList\.includes\(title\)\) hiddenWids\.add\(wid\)/.test(t)
      && /np === 'c:\/ai\/tuwen' \|\| np\.startsWith\('c:\/ai\/tuwen\/'\) \|\| title === '文学' \|\| \(assignments\[w\.workspaceId\] \|\| \[\]\)\.includes\('文学'\)\) lit\.add\(wid\)/.test(t)
      && /const boardHide = boardRestricted && !boardAllowedWids\.has\(rowWid\)/.test(t)
      && /document\.querySelectorAll\('\[data-row-key\^="workspace:"\],\[data-row-key\^="session:"\],\[data-row-key\^="overflow:"\]'\)/.test(t)
      && /known\.forEach\(\(hide, key\) => \{ if \(hide\) css \+= '\[data-row-key="' \+ key \+ '"\]\{display:none!important\}' \}\)/.test(t)
      && !/row\.style\.display/.test(t)
      && /function scheduleFrame\(run: \(\) => void\): \(\) => void \{[\s\S]*?const frame = requestAnimationFrame\(go\)\s*const timer = setTimeout\(go, 200\)/.test(t)
      && (t.match(/scheduleFrame\(/g) || []).length === 3
      && /observer\.observe\(document\.body, \{ childList: true, subtree: true, attributes: true, attributeFilter: \['data-row-key', 'aria-selected'\] \}\)/.test(t)
      && /const assignmentsKey = JSON\.stringify\(assignments\)/.test(t)
      && /\}, \[board, assignmentsKey, allowedWorkspaceKey, allowedSessionKey\]\)/.test(t),
    fail: '工作空间树的板块筛选必须保留（用户令）：常驻 <style>（data-gaea-tree-filter）按官方树的 data-row-key 生成 display:none 规则——行一挂载就被既有规则盖住，官方树重绘冲不掉；工作区型板块只列归入当前板块的（文学另纳入书库根），面板型不限制；隐私隐藏清单任何板块都摘；重算不能只挂 rAF——不绘制的页面里 rAF 不跑（2027-01-01 活体：内置浏览器窗格里「未分组」行露出来），必须有 scheduleFrame 的短定时器兜底；归属表变了要按内容键重算' },
  { id: 'rail-board-behavior', group: '左列与导轨', text: () => sbRail + '\n<<<BOARDS>>>\n' + sbBoards,
    ok: (t) => {
      const [, boards] = t.split('\n<<<BOARDS>>>\n')
      const railIds = [...(/export const RAIL: RailEntry\[\] = \[([\s\S]*?)\n\]/.exec(boards) || [, ''])[1].matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1])
      const map = /export const PANEL_BOARD_MAP: Record<string, string> = \{([\s\S]*?)\n\}/.exec(boards)
      const mapped = map ? [...map[1].matchAll(/^\s*'?([\w-]+)'?: '/gm)].map((m) => m[1]) : []
      return railIds.length > 0 && railIds.every((id) => mapped.includes(id))
        && /const label = PANEL_BOARD_MAP\[activePanelId\]\s*if \(!label \|\| label === getBoard\(\)\) return/.test(t)
        && /useEffect\(\(\) => \{\s*if \(boardExpandedRef\.current === board\) return\s*boardExpandedRef\.current = board\s*if \(collapsed\) toggleSidebarRef\.current\(\)/.test(t)
        && /if \(boardMeta\.fixedWorkspace\) document\.documentElement\.setAttribute\('data-gaea-fixed-board', ''\)/.test(t)
        && /html\[data-gaea-fixed-board\] \[data-sidebar-workspace-header\] button\[aria-label="添加工作区"\]\{display:none!important;\}/.test(t)
        && /window\.addEventListener\(BOARD_OPEN_EVENT, onOpen\)/.test(t)
        && /if \(!button \|\| getBoard\(\) !== '文学' \|\| !button\.closest\(SIDEBAR_COLUMN\)\) return/.test(t)
        && /createBookWorkspace\(ctx, clean\)/.test(t)
        && /void commitBoardAssignments\(\{ assign: \{ \[wid\]: \['文学'\] \}, settle: \[wid\] \}\)/.test(t)
        && /void uiWorkspace\.openWorkspace\(wid, undefined, \{ agentPreset: preset \}\)/.test(t)
        && /openWorkspace\(wid, 'wenxue'\)/.test(t)
        && /w\.__gaeaBoardCreateWorkspace = async \(label: string\) => \{[\s\S]*?createBoardWorkspace\(ctx, label\)/.test(t)
    },
    fail: '板块行为层：活动面板变到已知板块面板时反推板块写回（PANEL_BOARD_MAP 必须覆盖导轨全部 id——2026-12-31 用户报「更多里切板块，工作空间没跟着切」）；进板块时左列收起就展开一次（同板块内手动收起不打扰）；固定工作区的板块（聊天）给 html 打 data-gaea-fixed-board、列里不提供「添加工作区」；gaea-open-board 事件照旧接；文学「添加工作区」只接管官方树头部那一枚（对话起始页工作区选择器里的同名项走官方流程）、新建书强制建在 C:\\AI\\tuwen 下、归入文学并带 wenxue 预设打开；板块首页的「新建工作区」经 window.__gaeaBoardCreateWorkspace' },
  { id: 'shell-min-width', group: '左列与导轨', text: () => read(`${SHELL}/src/window-state.js`),
    ok: (t) => /export const MIN_SIZE = \{ width: 1024, height: 600 \}/.test(t),
    fail: '桌面壳最小宽度必须是 1024：上游布局 SIDEBAR_AUTO_COLLAPSE = 1024，窗口窄过它整个侧栏连同导轨会被收进抽屉' },
  { id: 'workspace-assign-panel', group: '左列与导轨', text: () => sbBoards + sbRail + assignPanel + assignShared,
    ok: (t) => /\{ id: 'gaea-assign', label: '工作区归属', icon: GLYPHS\.assign \}/.test(t)
      && /'工作区归属': \{ label: '工作区归属', mode: 'panel', icon: GLYPHS\.assign \}/.test(t)
      && /export const ASSIGN_STORAGE_KEY = 'gaea\.board-workspaces\.v1'/.test(t)
      && /ASSIGN_CHANGED_EVENT = 'gaea-board-assignments-changed'/.test(t)
      && /import \{ boardAssignments, commitBoardAssignments, useBoardAssignments \} from '\.\.\/\.\.\/_shared\/client\/boardAssignments\.ts'/.test(t)
      && /const store: AssignStore = useBoardAssignments\(\)/.test(t)
      && /ctx\.slots\.register\(\{ name: 'main', key: ASSIGN_PANEL_ID \}, WorkspaceAssignPanel\)/.test(t)
      && /\{ name: 'sidebar\.panellist', id: ASSIGN_PANEL_ID, order: \d+, label: '工作区归属' \}/.test(t)
      && /\{ id: 'assign', label: '工作区归属', group: 'studio' \}/.test(t)
      && !/data-gaea-assign-(toggle|select|option|menu)/.test(t),
    fail: '工作区归属是主区面板（用户令「像工具箱这种一样做成一个面板」）：悬浮导轨有 gaea-assign 入口与板块元数据、gaea-desktop 登记 main 槽 + panellist、壳的跳转列表有同一项；面板与左列行为层必须读写同一份归属（_shared/client/boardAssignments.ts）并广播同一个事件名，列头弹窗不许回潮' },
  { id: 'workspace-assign-settled', group: '归属各端共用', text: () => sbRail + sbPolicy + assignShared + assignPanel + pantheonClient + costClient + proposalClient,
    ok: (t) => /void commitBoardAssignments\(\{ assign: additions, settle: items\.map\(\(w\) => w\.workspaceId\) \}\)/.test(t)
      && /const settle: string\[\] = \[\]/.test(t) && /settle\.push\(id\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: additions, settle \}\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: \{ \[wid\]: \[board\] \}, settle: \[wid\] \}\)/.test(t)
      && /if \(wid\) void commitBoardAssignments\(\{ assign: \{ \[wid\]: \[label\] \}, settle: \[wid\] \}\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: \{ \[wid\]: \['文学'\] \}, settle: \[wid\] \}\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: \{ \[target\]: cur\.concat\(\[meta\.label\]\) \}, settle: \[target\] \}\)/.test(t)
      && /void commitBoardAssignments\(\{ assign: \{ \[wid\]: \[meta\.label\] \}, settle: \[wid\] \}\)/.test(t)
      && /settled: store\.settled \}\)\)/.test(t)
      && /commitBoardAssignments\(\{ assign: \{ \[workspaceId\]: next \}, settle: \[workspaceId\] \}\)/.test(t)
      && /commitBoardAssignments\(\{ assign, settle \}\)/.test(t)
      // 自动归入只碰「没归属、也没定过」的：读表里的 settled 必须参与三处判断
      && /&& !snapshot\.settled\[w\.workspaceId\]\) additions\[w\.workspaceId\] = \[owner\]/.test(t)
      && /&& !snapshot\.settled\[id\]\) \{\s*additions\[id\] = \[board\]/.test(t)
      && /if \(snapshot\.settled\[wid\]\) return/.test(t)
      // 2026-12-28：归属的读写一律经共享模块，插件客户端不许再直接摸 localStorage 的那个键
      && !/localStorage\.(getItem|setItem)\('gaea\.board-workspaces\.v1'/.test(t),
    fail: '归属键里的 settled（哪些工作区的归属已定过）必须跟着每次写入走：左列行为层的三处自动归入 / 首建 / 新建书、新会话策略的两处、共享模块的本地缓存、工作区归属面板、众神殿客户端都要带上，自动归入只认没定过的工作区——漏一处，用户取消掉的归属重启就被扫回当前板块（2026-12-27 用户抓到）；读写归属只走 _shared/client/boardAssignments.ts' },
  // ---- 4c. 归属各端共用（2026-12-28 用户令）----
  { id: 'board-assignments-hosted', group: '归属各端共用', text: () => desktopHost + assignShared + sbRail + sbPolicy + sbIndex + pantheonClient + costClient + proposalClient,
    ok: (t) => /const ASSIGN_ROUTE = '\/api\/gaea-board-assignments'/.test(t)
      && /connection\.fetch\.register\(\{ path: ASSIGN_ROUTE, methods: \['GET', 'POST'\], requestBody: 'buffered', fetch: \(request\) => handleBoardAssignments\(request\) \}\)/.test(t)
      && /'storages', 'gaea-desktop', 'board-assignments\.json'/.test(t)
      && /await writeFile\(tmp, JSON\.stringify\(\{ version: 2, assignments: store\.assignments, settled: store\.settled, updatedAt: store\.updatedAt \}\)/.test(t)
      && /await rename\(tmp, file\)/.test(t) && /ctx\.effect\(\(\) => registerAssignRoutes\(ctx\), 'gaea-desktop: board assignments route'\)/.test(t)
      && /const ASSIGN_API = '\/api\/gaea-board-assignments'/.test(t) && /export const ASSIGN_GLOBAL_KEY = '__gaeaBoardAssignments'/.test(t)
      && /request\('POST', \{ import: legacy \}\)/.test(t) && /window\.setInterval\(onForeground, REFRESH_MS\)/.test(t)
      && /typeof data\.assignments !== 'object'/.test(t)
      && /import \{ boardAssignments, commitBoardAssignments, useBoardAssignments \} from '\.\.\/\.\.\/_shared\/client\/boardAssignments\.ts'/.test(t)
      && /import \{ boardAssignments, commitBoardAssignments \} from '\.\.\/\.\.\/_shared\/client\/boardAssignments\.ts'/.test(t)
      && /import \{ boardAssignments \} from '\.\.\/\.\.\/_shared\/client\/boardAssignments\.ts'/.test(t)
      && /commitBoardAssignments, readBoardAssignments/.test(pantheonClient),
    fail: '归属的真源在宿主（用户令「归属要各端共用」）：gaea-desktop 宿主半边登记 GET+POST /api/gaea-board-assignments（tmp+rename 落 home/storages/gaea-desktop/board-assignments.json）；共享客户端模块 _shared/client/boardAssignments.ts 经它读写（启动时把本配置旧数据 import 进去、回包不是归属表当路由不在）；gaea-sidebar 的登记 / 导轨 / 新会话策略三件都只从共享模块读写归属' },
  { id: 'board-assign-sync-gate', group: '归属各端共用', text: () => sbRail + sbPolicy + assignShared + pantheonClient,
    ok: (t) => /const assignReady = boardAssignments\(\)\.synced\(\)/.test(t)
      && /useLayoutEffect\(\(\) => \{\s*if \(assignmentsSeeded\.current\) return\s*if \(!assignReady\) return/.test(t)
      && /useLayoutEffect\(\(\) => \{\s*if \(!assignReady\) return\s*const ids = new Set\(items\.map\(\(w\) => w\.workspaceId\)\)/.test(t)
      && /useLayoutEffect\(\(\) => \{\s*if \(!assignReady\) return\s*if \(boardMode !== 'workspace' \|\| boardMeta\.fixedWorkspace \|\| !currentWorkspace\) return/.test(t)
      && (t.match(/if \(!assignReady\) return/g) || []).length === 3
      && /\}, \[items, assignReady\]\)/.test(t) && /\}, \[items, board, boardMode, assignReady\]\)/.test(t)
      && /\}, \[board, boardMode, currentWorkspace\?\.workspaceId, assignReady\]\)/.test(t)
      && /if \(!api\.synced\(\)\) await Promise\.resolve\(api\.whenSynced\(\)\)\.catch\(\(\) => \{\}\)/.test(t)
      && /synced\(\): boolean/.test(t) && /whenSynced\(\): Promise<void>/.test(t)
      && /synced: \(\) => attempted/.test(t)
      && /const next = adopt\(await request\('GET'\)\)\s+markSynced\(\)/.test(t)
      && /const next = adopt\(await request\('POST', change\)\)\s+markSynced\(\)/.test(t)
      && /if \(unavailable\(error\)\) markSynced\(\)/.test(t)
      // markSynced() 的调用点一个都不能少：拉到整表、路由不在、写入落定、写入被拒后的回拉、迁移拿到整表 / 路由不在
      && (t.match(/markSynced\(\)/g) || []).length === 7
      && /export const whenBoardAssignmentsSynced = \(\): Promise<void> => boardAssignments\(\)\.whenSynced\(\)/.test(t)
      && /const assignPantheonWorkspaces = \(workspaceIds: string\[\]\): Promise<void> => \{\s+const ids = [^\n]+\n\s+if \(!ids\.length\) return Promise\.resolve\(\)\s+return whenBoardAssignmentsSynced\(\)\s+\.then\(\(\) => \{\s+const store = readBoardAssignments\(\)/.test(t),
    fail: '归属的「读表 → 决定写什么」必须等共享模块跟宿主对过第一次（synced() / whenSynced()）：本地缓存为空的端（全新浏览器配置、清过缓存的手机壳）这之前读到的是空表——左列的三个自动归入 effect、新会话策略判断「板块有没有工作区」、众神殿起会话前的兜底归入都要等；共享模块在取回整表 / 确认路由不在时才标 synced（2026-12-28 实测：清了缓存的测试页面加载 12 秒后共享表里 13 个工作区全在「文学」名下）' },
  { id: 'board-click-no-session', group: '左列与导轨', text: () => sbRail + '\n<<<PART>>>\n' + sbBoards + '\n<<<PART>>>\n' + stripJsComments(read('plugins/gaea-desktop/client/index.tsx')) + '\n<<<PART>>>\n' + stripJsComments(boardHome) + '\n<<<PART>>>\n' + stripJsComments(costClient) + '\n<<<PART>>>\n' + stripJsComments(proposalClient),
    ok: (t) => {
      const [rail, boards, desktopIndex, home, cost, proposal] = t.split('\n<<<PART>>>\n')
      const open = /openBoardRef\.current = \(entry\) => \{([\s\S]*?)\n  \}/.exec(rail)
      if (!open) return false
      const literalColor = (css) => /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\(|(?<![-\w])(?:white|black|red|blue|green|yellow|orange|purple|pink|gray|grey)(?![-\w])/i.test(css)
      const cssOf = (src) => /const CSS = `([\s\S]*?)`/.exec(src)?.[1] || ''
      return /export const BOARD_HOME_IDS: ReadonlySet<string> = new Set\(\['chat', 'code', 'gaea-cost', 'gaea-proposal'\]\)/.test(boards)
        && /if \(mode !== 'workspace'\) \{ selectPanel\(entry\.id\); return \}/.test(open[1])
        && /selectPanel\(BOARD_HOME_IDS\.has\(entry\.id\) \? 'gaea-board-home' : entry\.id\)/.test(open[1])
        && !/startSession\(|openWorkspace\(|toggleSidebar|createBoardWorkspace\(|setCollapsed/.test(open[1])
        && /const target = RAIL\.find\(\(b\) => b\.label === label\)\s*if \(target\) \{ openBoardRef\.current\(target\); return \}/.test(rail)
        && /ctx\.slots\.register\(\{ name: 'main', key: BOARD_HOME_PANEL_ID \}, BoardHomePanel\)/.test(desktopIndex)
        && /export const BOARD_HOME_LABELS = \['聊天', '编程', '造价', '方案'\] as const/.test(home)
        && /BOARD_PRESET: Record<string, string> = \{ 聊天: 'chat', 编程: 'code', 造价: 'cost', 方案: 'proposal' \}/.test(home)
        && !literalColor(cssOf(home)) && !literalColor(cssOf(rail))
        // 造价 / 方案的启动器面板（一挂出来就起会话）已撤：客户端里不留组件。
        // 数据库主区面板（2026-12-29 用户令「首页增加各自的数据库入口」）合法登记 main + panellist——
        // 面板 id、复用的库组件与首页直达钮钉死
        && !/\bCostLaunch\b|\bstartCostConversation\b/.test(cost)
        && !/\bProposalLaunch\b|\bstartProposalConversation\b/.test(proposal)
        && /key: COST_DB_PANEL_ID \}, CostPanel\)/.test(cost)
        && /id: COST_DB_PANEL_ID, order: 60, label: '造价数据库'/.test(cost)
        && /key: PROPOSAL_DB_PANEL_ID \}, ProposalPanel\)/.test(proposal)
        && /id: PROPOSAL_DB_PANEL_ID, order: 61, label: '方案库'/.test(proposal)
        && /data-gaea-board-home-db/.test(home)
        && /造价: \{ id: 'gaea-cost-db'/.test(home)
        && /方案: \{ id: 'gaea-proposal-db'/.test(home)
    },
    fail: '点板块不再新建会话、切到各自板块的首页（用户令）：导轨的 openBoard 只切板块 + selectPanel（会话型的 聊天 / 编程 / 造价 / 方案 开 gaea-board-home，其余开自带面板），不许再开工作区、起会话、折叠 / 展开左列；板块本体在 gaea-desktop client/boardHome.tsx（main 槽 gaea-board-home），颜色只许走主题令牌（板块首页与导轨都是）；造价 / 方案的启动器面板不许回潮；数据库入口 = 各库插件的主区面板（gaea-cost-db / gaea-proposal-db）+ 首页直达钮（data-gaea-board-home-db）' },

  // ---- 5. 官方桌面同款 ----
  { id: 'caption-official', group: '官方对齐', text: () => main + preload + caption,
    ok: (t) => /titleBarStyle: 'hidden'/.test(t) && /titleBarOverlay: \{ height: CAPTION_HEIGHT, color:/.test(t)
      && /root\.dataset\.windowsTitlebar = ''/.test(t) && /root\.style\.setProperty\('--dsh-windows-titlebar-height', CAPTION_HEIGHT\)/.test(t)
      && /export const CAPTION_HEIGHT = 40/.test(t),
    fail: '标题栏照官方桌面：原生标题栏隐藏 + 覆盖条；preload 打 data-windows-titlebar 与 --dsh-windows-titlebar-height（上游 AppFrame 据此让位）；高度 40 = 官方 WINDOWS_TITLEBAR_HEIGHT' },
  { id: 'no-platform-mark', group: '官方对齐', text: () => preload,
    ok: (t) => !/dataset\.platform|data-platform/.test(t),
    fail: 'preload 不得打 data-platform：它会让上游快捷键系统切到桌面运行时、等薄壳没有的原生键盘契约（dshDesktop.keyboard）' },
  { id: 'menu-hidden-accelerators', group: '官方对齐', text: () => main,
    ok: (t) => {
      // 菜单里每个带加速键的项都必须不可见（官方 Windows 菜单的登记方式；可见项会让 Alt 叫出菜单栏）
      const items = t.match(/\{[^{}]*accelerator:[^{}]*\}/g) || []
      return items.length >= 10 && items.every((item) => /visible: false/.test(item))
        && /accelerator: 'CmdOrCtrl\+F'/.test(t) && !/before-input-event/.test(t)
    },
    fail: '快捷键（含 Ctrl+F 页内查找）只能登记在不可见的菜单项上：可见菜单栏在无标题栏窗口里按 Alt 会把内容挤下去；before-input-event 会抢走页面自己处理的键（源码预览的 Ctrl+F）' },
  { id: 'toast-official-pattern', group: '官方对齐', text: () => main,
    ok: (t) => /if \(Notification\.isSupported\(\)\) \{/.test(t) && /new Notification\(\{ title, body, icon: balloonIcon\(\), silent, timeoutType: 'default' \}\)/.test(t)
      && /notification\.once\('click', \(\) => \{ release\(\); if \(onClick\) onClick\(\) \}\)/.test(t) && /notification\.once\('failed',/.test(t),
    fail: '系统通知照官方 update-attention.ts 的写法：先问 isSupported、挂 click 与 failed，发不出去退回托盘气泡' },

  // ---- 6. Windows 集成只在打包态 ----
  { id: 'integration-packaged-only', group: 'Windows 集成', text: () => main,
    ok: (t) => count(t, /if \(config\.dev \|\| !onWindows\) return/g) >= 2 && count(t, /enabled: !config\.dev/g) >= 3
      && /if \(!process\.env\.GAEA_SHELL_USER_DATA\) \{\s*try \{\s*ensureShortcuts\(\)/.test(t),
    fail: '协议 / 跳转列表 / 自启 / 快捷方式只在打包态登记；隔离用户数据（测试）下不自动建快捷方式；托盘里这几项在开发态置灰' },
  { id: 'shortcuts-aumid', group: 'Windows 集成', text: () => main + shortcuts,
    ok: (t) => /appUserModelId: APP_USER_MODEL_ID,\s*desktop: app\.getPath\('desktop'\)/.test(t) && /shell\.writeShortcutLink\(item\.path, writeOperation\(item\.action\), item\.options\)/.test(t)
      && /if \(isLegacyWebShortcut\(current\)\) rmSync\(spec\.path, \{ force: true \}\)/.test(t)
      && /return target\.includes\('powershell'\) && args\.includes\('start-v5-app\.ps1'\)/.test(t),
    fail: '桌面与开始菜单快捷方式都指向壳并带 AppUserModelID（系统通知归属靠它）；只删「PowerShell 跑启动器」那一种旧网页入口，别的快捷方式不碰' },

  // ---- 7. 出包清单 ----
  { id: 'build-manifest', group: '出包', text: () => build,
    ok: (t) => {
      const block = /const SOURCE_FILES = \[([\s\S]*?)\]/.exec(t)
      if (!block) return false
      const files = readdirSync(join(root, SHELL, 'src')).sort()
      const listed = [...block[1].matchAll(/'(src\/[^']+)'/g)].map((m) => m[1].slice(4)).sort()
      return files.length === listed.length && files.every((file, i) => file === listed[i])
    },
    fail: 'build.mjs 的 SOURCE_FILES 必须列出 src\\ 下的全部文件（多一个少一个都红）' },
  { id: 'build-rcedit', group: '出包', text: () => build + shellPkg,
    ok: (t) => /await rcedit\(exePath, \{[\s\S]{0,200}icon: iconIco,/.test(t) && /"rcedit": "\^5\.0\.2"/.test(t),
    fail: '出包必须用 rcedit 给 Gaea.exe 换上品牌图标与版本信息（资源管理器里的文件图标看它）；rcedit 是出包依赖' },
]

// 负向自测：每条钉子配一个「改坏」，确认钉子会红
const BREAKS = {
  'launcher-noopen': (t) => t.replace(/if \(\$NoOpen\) \{[\s\S]*?\n\}/, "if ($NoOpen) { Start-Process -FilePath $url | Out-Null; return }"),
  'launcher-shell-gated': (t) => t.replace('if (-not $Browser -and (Test-Path $shellExe)) {', 'if ($true) {'),
  'launcher-browser-fallback': (t) => t.replace("Start-Detached -Exe 'cmd.exe' -Arguments ('/c start \"\" \"' + $url + '\"') -WorkDir $root | Out-Null", 'Write-Output $url'),
  'launcher-no-old-shell': (t) => t + "\n$shellExe = Join-Path $root 'runtime\\bin\\gaea-shell.exe'",
  'launcher-detached-spawn': (t) => t.replace("Start-Detached -Exe 'cmd.exe' -Arguments $wrapper -WorkDir $root", "Start-Process -FilePath 'cmd.exe' -ArgumentList $wrapper -WindowStyle Hidden -PassThru"),
  'renderer-no-node': (t) => t.replace('nodeIntegration: false', 'nodeIntegration: true'),
  'loopback-only': (t) => t.replace('u.origin === origin', "(u.hostname === 'localhost' || u.origin === origin)"),
  'external-to-browser': (t) => t.replace("if (kind === 'external') void shell.openExternal(details.url)", "if (kind === 'external') return"),
  'permissions-scoped': (t) => t.replace('return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(origin, config.baseUrl)', 'return true'),
  'no-local-routes': (t) => t + '\napp.protocol.handle("gaea", () => {})\n',
  'preload-sandboxed': (t) => t.replace("preload: join(here, 'preload.cjs'),", "preload: join(here, 'other.cjs'),"),
  'preload-minimal-bridge': (t) => t.replace("contextBridge.exposeInMainWorld('__DSH_HOST_PATHS__', Object.freeze({", "contextBridge.exposeInMainWorld('__DSH_HOST_PATHS__', Object.freeze({ send: ipcRenderer.send.bind(ipcRenderer),"),
  'ipc-sender-checked': (t) => t.replace("ipcMain.on(CAPTION_CHANNELS.browser, (event) => {\n    if (isMainSender(event)) void openInBrowser()", "ipcMain.on(CAPTION_CHANNELS.browser, (event) => {\n    void openInBrowser()"),
  'no-kill-no-host': (t) => t + "\nspawn('node', ['node_modules/@deepseek-ai/dsh/lib/bin.js', 'web'])\n",
  'launcher-only-path': (t) => t.replace("config.launcher, '-NoOpen']", 'config.launcher]'),
  'rebuild-is-build-script': (t) => t.replace("const script = join(config.root, 'tools', 'gaea-desktop-shell', 'build.mjs')", "const script = join(config.root, 'scripts', 'start-v5-web.ps1')"),
  'host-watch-wired': (t) => t.replace('hostWatch.start()', ''),
  'reconnect-cap-after-load': (t) => t.replace(/await loadApp\(target\.url, target\.via\)\s*state\.reconnects = \[\]/, 'state.reconnects = []\n    await loadApp(target.url, target.via)'),
  'token-redacted': (t) => t.replace('log.info(`已连接（${via}）${redactUrl(url)}`)', 'log.info(`已连接 ${url}`)'),
  'ua-mark': (t) => t.replace("export const UA_MARK = 'GaeaDesktop'", "export const UA_MARK = 'GaeaShell'"),
  'bridge-marks': (t) => t.replace("const UA_MARKS = ['GaeaShell', 'GaeaDesktop']", "const UA_MARKS = ['GaeaShell']"),
  'fonts-mobile-only': (t) => t.replace("const SHELL_UA_MARK = 'GaeaShell'", "const SHELL_UA_MARK = 'GaeaDesktop'"),
  'bridge-board-command': (t) => t.replace("window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label: board.label } }))", 'location.hash = board.id'),
  'boards-match-web': (t) => t.replace("label: '造价', group: 'core'", "label: '成本', group: 'core'"),
  'official-sidebar-restored': [
    (t) => t.replace(/^- id: logo-swap/m, '- id: ui-sidebar\n  disabled: true\n- id: logo-swap'),
    (t) => t + "\nctx.slots.register({ name: 'sidebar', id: 'gaea-evil' }, X)",
    (t) => t + "\nctx.slots.register({ name: 'sidebar.workspaces', id: 'gaea-evil' }, X)",
  ],
  'more-menu-boards': [
    (t) => t.replace("id: 'gaea-boards', order: -10", "id: 'gaea-boards'"),
    (t) => t.replace('window.dispatchEvent(new CustomEvent(BOARD_OPEN_EVENT, { detail: { label } }))', 'location.hash = label'),
    (t) => t.replace("typeof props.onDismiss === 'function') props.onDismiss()", "typeof props.onDismiss === 'function') void 0"),
  ],
  'rail-floating-overlay': [
    // 2027-01-01 活体首验：包装组件没转发标准属性 → 导轨拿到空快照 → 树里所有工作区行被藏光
    (t) => t.replace('<RailDock {...props} ctx={ctx} />', '<RailDock ctx={ctx} />'),
    (t) => t.replace('[data-gaea-rail-dock]:hover [data-gaea-rail]{transform:translateX(0)!important;', ''),
    (t) => t.replace('@media (max-width:767px){[data-gaea-rail-dock]{display:none!important;}}', ''),
  ],
  'board-chip': [
    (t) => t.replace('{props.children}', ''),
    (t) => t.replace('const wide = !!props.wide', 'const wide = true'),
  ],
  'panel-list-rail-only': [
    (t) => t.replace("const RAIL_ONLY_PANELS = ['Gaea 首页',", "const RAIL_ONLY_PANELS = ['插件', 'Gaea 首页',"),
    (t) => t.replace('[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="${label}"]){display:none!important;}', '[class*="_frame"] nav > div{display:none!important;}'),
  ],
  'session-policy': [
    (t) => t.replace(/if \(options && options\.agentPreset\) \{[\s\S]*?\}/, ''),
    (t) => t.replace("export const inject = ['slots', 'layout', 'uiWorkspace']", "export const inject = ['slots', 'layout']"),
    (t) => t.replace("preset: 'code'", "preset: 'standard'"),
  ],
  'tree-filter': [
    // rAF 兜底拿掉：不绘制的页面里重算永远等不到（2026-01-01 活体：内置浏览器窗格里「未分组」行露出来）
    (t) => t.replace('const timer = setTimeout(go, 200)', 'const timer = 0'),
    (t) => t.replace('const boardHide = boardRestricted && !boardAllowedWids.has(rowWid)', 'const boardHide = false'),
    (t) => t.replace("css += '[data-row-key=\"' + key + '\"]{display:none!important}'", "row.style.display = 'none'"),
  ],
  'rail-board-behavior': [
    (t) => t.replace(/if \(!button \|\| getBoard\(\) !== '文学' \|\| !button\.closest\(SIDEBAR_COLUMN\)\) return/, 'if (!button) return'),
    (t) => t.replace(/const label = PANEL_BOARD_MAP\[activePanelId\]\s*if \(!label \|\| label === getBoard\(\)\) return/, 'const label = PANEL_BOARD_MAP[activePanelId]'),
    (t) => t.replace("  'gaea-memory': '记忆库',\n", ''),
  ],
  'shell-min-width': (t) => t.replace('width: 1024, height: 600', 'width: 900, height: 600'),
  'workspace-assign-panel': [
    (t) => t.replace("ASSIGN_STORAGE_KEY = 'gaea.board-workspaces.v1'", "ASSIGN_STORAGE_KEY = 'gaea.board-workspaces.v3'"),
    (t) => t.replace("{ id: 'gaea-assign', label: '工作区归属', icon: GLYPHS.assign },", ''),
  ],
  'workspace-assign-settled': [
    (t) => t.replace('settle: [workspaceId] })', 'settle: [] })'),
    (t) => t.replace(/void commitBoardAssignments\(\{ assign: additions, settle: items\.map\(\(w\) => w\.workspaceId\) \}\)/, 'void commitBoardAssignments({ assign: additions })'),
  ],
  'board-assignments-hosted': (t) => t.replace("methods: ['GET', 'POST'], requestBody: 'buffered', fetch: (request) => handleBoardAssignments(request)", "methods: ['POST'], requestBody: 'buffered', fetch: (request) => handleBoardAssignments(request)"),
  'board-assign-sync-gate': [
    (t) => t.replace(/if \(assignmentsSeeded\.current\) return\s*if \(!assignReady\) return/, 'if (assignmentsSeeded.current) return'),
    (t) => t.replace(/useLayoutEffect\(\(\) => \{\s*if \(!assignReady\) return(\s*const ids = new Set\()/, 'useLayoutEffect(() => {$1'),
    (t) => t.replace(/useLayoutEffect\(\(\) => \{\s*if \(!assignReady\) return(\s*if \(boardMode !== 'workspace')/, 'useLayoutEffect(() => {$1'),
    (t) => t.replace(/if \(!api\.synced\(\)\) await Promise\.resolve\(api\.whenSynced\(\)\)\.catch\(\(\) => \{\}\)/, ''),
    (t) => t.replace(/\}, \[items, board, boardMode, assignReady\]\)/, '}, [items, board, boardMode])'),
    (t) => t.replace('synced: () => attempted', 'synced: () => true'),
    (t) => t.replace(/const next = adopt\(await request\('GET'\)\)\s+markSynced\(\)/g, "const next = adopt(await request('GET'))"),
    (t) => t.replace(/const next = adopt\(await request\('POST', change\)\)\s+markSynced\(\)/, "const next = adopt(await request('POST', change))"),
    (t) => t.replace(/return whenBoardAssignmentsSynced\(\)\s+\.then\(\(\) => \{\s+const store = readBoardAssignments\(\)/, 'return Promise.resolve().then(() => { const store = readBoardAssignments()'),
  ],
  'board-click-no-session': [
    (t) => t.replace("selectPanel(BOARD_HOME_IDS.has(entry.id) ? 'gaea-board-home' : entry.id)", 'selectPanel(entry.id)'),
    (t) => t.replace('.gbm-new {', '.gbm-new { color: #123456;'),
    (t) => t.replace('setBoard(entry.label, first ? dirName(first.path) : null, first ? first.workspaceId : null)', 'setBoard(entry.label, first ? dirName(first.path) : null, first ? first.workspaceId : null); toggleSidebar()'),
  ],
  'caption-official': (t) => t.replace("titleBarStyle: 'hidden'", "titleBarStyle: 'default'"),
  'no-platform-mark': (t) => t.replace("root.dataset.windowsTitlebar = ''", "root.dataset.windowsTitlebar = ''; root.dataset.platform = 'win32'"),
  'menu-hidden-accelerators': (t) => t.replace("{ label: '页内查找…', visible: false, accelerator: 'CmdOrCtrl+F'", "{ label: '页内查找…', accelerator: 'CmdOrCtrl+F'"),
  'toast-official-pattern': (t) => t.replace("notification.once('failed', (", "notification.on('never', ("),
  'integration-packaged-only': (t) => t.replace("label: '登录 Windows 后自动启动 Gaea', type: 'checkbox', checked: autostartEnabled(), enabled: !config.dev,", "label: '登录 Windows 后自动启动 Gaea', type: 'checkbox', checked: autostartEnabled(),"),
  'shortcuts-aumid': (t) => t.replace("return target.includes('powershell') && args.includes('start-v5-app.ps1')", "return true"),
  'build-manifest': (t) => t.replace("'src/settings.js', ", ''),
  'build-rcedit': (t) => t.replace('"rcedit": "^5.0.2"', '"rcedit": "^3.1.0"'),
}

let bad = 0
const fail = (message) => { bad += 1; console.error('FAIL: ' + message) }

if (process.argv.includes('--self-test')) {
  for (const check of CHECKS) {
    const original = check.text()
    if (!check.ok(original)) { fail(`自测前提不成立：${check.id} 在当前源码上就不是绿的（先修源码再自测）`); continue }
    const mutate = BREAKS[check.id]
    const mutates = typeof mutate === 'function' ? [mutate] : Array.isArray(mutate) ? mutate : []
    if (!mutates.length) { fail(`自测缺改坏用例：${check.id}`); continue }
    // 一条钉子可以配多个改坏用例（每个钉点各改坏一次），每个用例都必须让钉子变红
    mutates.forEach((mutateOne, index) => {
      const mutated = mutateOne(original)
      if (mutated === original) { fail(`自测改坏没生效（锚点找不到）：${check.id} #${index + 1}`); return }
      if (check.ok(mutated)) fail(`自测：${check.id} #${index + 1} 改坏后仍是绿的——钉子没牙`)
    })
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
console.log(bad ? `desktop shell guard FAILED（${bad}/${CHECKS.length}）` : `desktop shell guard OK（${CHECKS.length} 条：启动器接线 / 安全面 / 宿主边界 / 标记契约 / 左列与导轨 / 归属各端共用 / 官方对齐 / Windows 集成 / 出包清单）`)
process.exit(bad ? 1 : 0)
