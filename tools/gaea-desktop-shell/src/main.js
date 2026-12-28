// Gaea 桌面壳（Electron 薄壳）——主进程。
//
// 职责只有一类：给 Gaea 自己的 Web 界面一个归 Gaea 的原生窗口。页面就是 3094 上的那一份，
// 服务照旧由 scripts\start-v5-app.ps1 保障（手机壳的局域网 / 直连 / 隧道入口不受影响）。
//
// 纪律（守门 scripts\check-desktop-shell.mjs 按源码钉着）：
//   · 只加载 http://127.0.0.1:<port> 下的页面；外部 http(s) 交系统浏览器；其它协议拒绝
//   · 不直接起 dsh web、不杀任何进程——拉起服务只经启动器脚本（-NoOpen），壳退出只关窗口
//   · 带凭据的地址不落日志
//   · 渲染进程零 Node：nodeIntegration 关、contextIsolation 开、sandbox 开；只挂一个沙箱 preload，
//     它向页面世界只暴露官方那份 __DSH_HOST_PATHS__（拖入文件给真实路径），且只对 Gaea 自己的页面
//   · 壳不开任何本地路由；壳 ↔ 页面只有 console（页面 → 壳）与注入式调用（壳 → 页面）
//   · Windows 集成（gaea:// 协议、任务栏跳转列表、开机自启、桌面与开始菜单快捷方式）只在打包态登记，
//     开发态不碰系统
//
// 调试口（只给开发用）：GAEA_SHELL_CDP_PORT=<端口> 开 Chromium 远程调试；GAEA_SHELL_USER_DATA=<目录>
// 隔离用户数据；GAEA_ROOT 指定仓库根。调研与定案见 docs/gaea-desktop-app-research-2026-12-27.md。

import { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, nativeTheme, powerMonitor, screen, session, shell, Notification } from 'electron'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boardById, deepLinkOf, jumpListGroups, parseDeepLink } from './boards.js'
import { APP_USER_MODEL_ID, LAUNCHER_TIMEOUT_MS, UA_MARK, shellConfig } from './config.js'
import { CAPTION_CHANNELS, CAPTION_HEIGHT, captionColor, captionFallback } from './caption.js'
import { FIND_CHANNELS, FIND_EMPTY_RESULT, normalizeFindQuery } from './find.js'
import { probeHost, quickResolve, runLauncher } from './host-ensure.js'
import { createHostWatch, HOST_WATCH_INTERVAL_MS, HOST_WATCH_MISSES } from './host-watch.js'
import { createLogger } from './logger.js'
import { createNotifyPolicy, openBoardScript, openSessionScript, parseShellMessage } from './notify.js'
import { CLOSE_HIDE, CLOSE_QUIT, createSettingsStore } from './settings.js'
import { describePlan, isLegacyWebShortcut, planShortcuts, shortcutSpecs, writeOperation } from './shortcuts.js'
import { isStale, parseBuildManifest, relaunchArgs, sourceMtime } from './stale.js'
import { classifyNavigation, isAppUrl, redactUrl, redactText, shellAction } from './url-policy.js'
import { MIN_SIZE, createWindowStateStore, defaultBounds, sanitizeBounds } from './window-state.js'

const VERSION = 1
const config = shellConfig()
const log = createLogger(config.logFile)
// 登录 Windows 时被自启拉起：窗口不出，服务在后台起好，通知报一声就绪
const AUTOSTART = process.argv.includes('--autostart')
// Gaea.exe --install-shortcuts [--force]：只建 / 修快捷方式就退出，不开窗口
const INSTALL_SHORTCUTS = process.argv.includes('--install-shortcuts')
const here = dirname(fileURLToPath(import.meta.url))
const onWindows = process.platform === 'win32'

// 用户数据固定在 %APPDATA%\gaea-desktop-shell（cookie、窗口位置、壳设置）；测试用 GAEA_SHELL_USER_DATA 隔离
app.setPath('userData', process.env.GAEA_SHELL_USER_DATA || join(app.getPath('appData'), 'gaea-desktop-shell'))
if (process.env.GAEA_SHELL_CDP_PORT) app.commandLine.appendSwitch('remote-debugging-port', process.env.GAEA_SHELL_CDP_PORT)
app.setAppUserModelId(APP_USER_MODEL_ID)
// UA 末尾加桌面壳的标记：网页侧的壳桥据此装提醒通道（手机界面只认视口，宽窗不会误入）
app.userAgentFallback = `${app.userAgentFallback} ${UA_MARK}/${VERSION}`

const state = {
  win: null,
  tray: null,
  quitting: false,
  booting: false,
  onConnectingPage: false,
  lastNotify: null,
  closePromptOpen: false,
  reconnects: [],
  reconnectTimer: null,
  boundsTimer: null,
  creatingMainWindow: false,
  // 自启的壳：reveal 为 false 期间窗口不出（连接页也不出），直到有人要窗口（点托盘 / 再启动一次 / 深链）
  reveal: !AUTOSTART,
  readyNotified: false,
  // 页面还没就位时收到的「进入某板块」：等页面接得住再发
  pendingBoard: null,
  stale: null,
  find: { open: false, text: '', matches: 0, active: 0 },
  // 页面报上来的标题栏覆盖条颜色；null = 还没报，用系统主题兜底
  caption: null,
}

const windowState = createWindowStateStore({
  file: join(app.getPath('userData'), 'window-state.json'),
  readFile: (file) => readFileSync(file, 'utf8'),
  writeFile: (file, text) => writeFileSync(file, text, 'utf8'),
})
const settings = createSettingsStore({
  file: join(app.getPath('userData'), 'shell-settings.json'),
  readFile: (file) => readFileSync(file, 'utf8'),
  writeFile: (file, text) => writeFileSync(file, text, 'utf8'),
})
const policy = createNotifyPolicy()

const readTokenFile = () => {
  try {
    return readFileSync(config.tokenFile, 'utf8')
  } catch {
    return ''
  }
}

// ---- 系统通知 -------------------------------------------------------------------------

function balloonIcon() {
  return nativeImage.createFromPath(config.iconPng).resize({ width: 48, height: 48 })
}

// 系统通知，官方桌面 update-attention.ts 同款写法：先问 isSupported，挂 click / close / failed。
// Windows 上通知的归属（名字、图标、点了算谁）看开始菜单里带应用身份标记的快捷方式——见「快捷方式」节。
// 发不出来就退回托盘气泡。
const liveToasts = new Set()
function toast({ title, body, silent = false, onClick = null }) {
  if (Notification.isSupported()) {
    try {
      const notification = new Notification({ title, body, icon: balloonIcon(), silent, timeoutType: 'default' })
      liveToasts.add(notification)
      const release = () => liveToasts.delete(notification)
      notification.once('show', release)
      notification.once('close', release)
      notification.once('click', () => { release(); if (onClick) onClick() })
      notification.once('failed', (_event, error) => {
        release()
        log.warn(`通知没能发出，改用托盘气泡：${redactText(String(error))}`)
        state.tray?.displayBalloon({ iconType: 'custom', icon: balloonIcon(), title, content: body, silent })
      })
      notification.show()
      return
    } catch (error) {
      log.warn(`通知不可用，改用托盘气泡：${redactText(error.message)}`)
    }
  }
  state.tray?.displayBalloon({ iconType: 'custom', icon: balloonIcon(), title, content: body, silent })
}

// ---- 会话层：权限按源放行、下载落保存对话框 ---------------------------------------

// 只放行 Gaea 自己页面要用的这几样；其余（定位、USB、屏捕获……）一律拒
const ALLOWED_PERMISSIONS = new Set([
  'media',
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'fullscreen',
  'pointerLock',
])

function permissionAllowed(permission, origin) {
  return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(origin, config.baseUrl)
}

function setupSession() {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    // 麦克风在 WebView / Electron 里默认被拒（V4 壳踩过）：语音输入要它，只对应用内页面放行
    const origin = details?.securityOrigin || details?.requestingUrl || webContents.getURL()
    const allowed = permissionAllowed(permission, origin)
    if (!allowed) log.warn(`拒绝权限请求 ${permission} <- ${redactUrl(origin)}`)
    callback(allowed)
  })
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => permissionAllowed(permission, requestingOrigin))
  // 下载与浏览器同款：弹保存对话框（不悄悄落 Downloads）
  ses.on('will-download', (event, item) => {
    item.setSaveDialogOptions({ title: '保存', defaultPath: join(app.getPath('downloads'), item.getFilename()) })
    item.once('done', (_event, result) => log.info(`下载${result === 'completed' ? '完成' : '未完成（' + result + '）'}：${item.getFilename()}`))
  })
}

// ---- 窗口 -----------------------------------------------------------------------------

function trayImage() {
  const source = nativeImage.createFromPath(config.iconPng)
  const image = nativeImage.createEmpty()
  for (const [scaleFactor, size] of [[1, 16], [1.5, 24], [2, 32]]) {
    image.addRepresentation({ scaleFactor, buffer: source.resize({ width: size, height: size }).toPNG() })
  }
  return image
}

function workAreas() {
  return screen.getAllDisplays().map((display) => display.workArea)
}

// 标题栏覆盖条（系统的最小化 / 最大化 / 关闭）：页面报色之前用系统主题兜底
function applyCaption() {
  const win = state.win
  if (!win || win.isDestroyed()) return
  const { color, symbol } = state.caption || captionFallback(nativeTheme.shouldUseDarkColors)
  try {
    win.setTitleBarOverlay({ color, symbolColor: symbol })
  } catch {
    // 不支持覆盖条的平台
  }
}

function createWindow() {
  const saved = windowState.load()
  const bounds = sanitizeBounds(saved?.bounds, workAreas()) || defaultBounds(screen.getPrimaryDisplay().workArea)
  state.creatingMainWindow = true
  const win = new BrowserWindow({
    ...bounds,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    icon: config.icon,
    title: 'Gaea',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1a1e' : '#f4f0f0',
    // 官方桌面同款：不要原生标题栏，网页自己的标题栏条承担拖拽（上游 AppFrame 认 data-windows-titlebar），
    // 系统按钮以覆盖条压在右上角、底色跟页面主题走
    ...(onWindows ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { height: CAPTION_HEIGHT, color: captionFallback(nativeTheme.shouldUseDarkColors).color, symbolColor: captionFallback(nativeTheme.shouldUseDarkColors).symbol },
    } : {}),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
      // 沙箱 preload：只给 Gaea 自己的页面暴露官方那份 __DSH_HOST_PATHS__（拖入文件 → @路径引用），
      // 其余（页内查找条、标题栏条上的按钮）在隔离世界里。应用源经 additionalArguments 给它判「是不是自己人」
      preload: join(here, 'preload.cjs'),
      additionalArguments: [`--gaea-app-origin=${config.baseUrl}`],
      // 窗口进托盘后页面照常跑：流式回答、桥的状态上报都不能被节流
      backgroundThrottling: false,
    },
  })
  state.creatingMainWindow = false
  // 任务栏身份归 Gaea：图标、固定到任务栏后的命令与名字（exe 本体文件名是 Gaea.exe）
  if (onWindows) {
    win.setAppDetails({ appId: APP_USER_MODEL_ID, appIconPath: config.icon, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Gaea' })
  }
  if (saved?.maximized) win.maximize()
  state.win = win

  // 自启拉起的壳：服务连上也不出窗口，留在托盘
  win.once('ready-to-show', () => {
    if (state.reveal) showWindow()
  })
  win.on('close', (event) => {
    if (state.quitting) return
    event.preventDefault()
    void requestClose()
  })
  win.on('focus', () => {
    win.flashFrame(false)
    policy.resetPending()
    relabelTray()
  })
  const remember = () => {
    clearTimeout(state.boundsTimer)
    state.boundsTimer = setTimeout(() => {
      if (!win.isDestroyed() && !win.isMaximized() && !win.isMinimized()) {
        windowState.save({ bounds: win.getBounds(), maximized: false })
      }
    }, 400)
  }
  win.on('resize', remember)
  win.on('move', remember)
  const rememberMaximized = () => windowState.save({ bounds: win.getNormalBounds(), maximized: win.isMaximized() })
  win.on('maximize', rememberMaximized)
  win.on('unmaximize', rememberMaximized)
  win.on('hide', rememberMaximized)
  // 窗口收走时查找条一并收走（高亮清掉），免得回来时还悬在页面上
  win.on('hide', closeFind)
  // 全屏时覆盖条与让位都取消：网页侧靠 data-fullscreen 认（官方 preload 的 syncWindowFullscreen 同款）
  win.on('enter-full-screen', () => win.webContents.send(CAPTION_CHANNELS.fullscreen, true))
  win.on('leave-full-screen', () => win.webContents.send(CAPTION_CHANNELS.fullscreen, false))

  hardenMainWindow(win)
  return win
}

function showWindow() {
  state.reveal = true
  const win = state.win && !state.win.isDestroyed() ? state.win : createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// 壳 → 页面：点提醒回到那个会话（手机壳同一条）
function openSession(sessionId) {
  const win = state.win
  if (!win || win.isDestroyed() || typeof sessionId !== 'string' || sessionId === '') return
  if (!isAppUrl(win.webContents.getURL(), config.baseUrl)) return
  win.webContents.executeJavaScript(openSessionScript(sessionId), true).catch(() => {})
}

// 壳 → 页面（要回执的）：脚本自己返回 true = 页面接住了。页面刚加载完时壳桥可能还没装上，等它一会儿。
async function sendPageCommand(script, { tries = 20, intervalMs = 500 } = {}) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const win = state.win
    if (!win || win.isDestroyed()) return false
    if (isAppUrl(win.webContents.getURL(), config.baseUrl)) {
      try {
        if (await win.webContents.executeJavaScript(script, true)) return true
      } catch {
        // 页面在跳转：下一拍再试
      }
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return false
}

// ---- 连接：快路径 → 启动器 -------------------------------------------------------------

async function showConnecting(kind, detail = '', { reveal = true } = {}) {
  const win = state.win && !state.win.isDestroyed() ? state.win : createWindow()
  state.onConnectingPage = true
  await win.loadFile(join(here, 'connecting.html'), {
    query: { state: kind, reason: redactText(detail).slice(0, 300), base: config.baseUrl, icon: config.iconPng },
  })
  // 失败页一定给人看（藏着错误没有出路）；「正在启动」页只在要窗口时才出
  if (reveal && !win.isVisible()) win.show()
}

async function loadApp(url, via) {
  const win = state.win && !state.win.isDestroyed() ? state.win : createWindow()
  state.onConnectingPage = false
  state.lastUrl = url
  try {
    await win.loadURL(url)
  } catch (error) {
    // 页面自己跳转会让 loadURL 以 ERR_ABORTED 收尾，不是失败
    if (!/ERR_ABORTED/.test(String(error?.message || ''))) throw error
  }
  log.info(`已连接（${via}）${redactUrl(url)}`)
}

// 现成的地址：启动器交接的 → 快路径（宿主在位且交接的凭据还活着）；都没有返回 null（要起服务）
async function resolveTarget(argvUrl) {
  if (argvUrl && isAppUrl(argvUrl, config.baseUrl) && (await probeHost(fetch, config.baseUrl))) {
    return { url: argvUrl, via: '启动器交接' }
  }
  return quickResolve({ fetchImpl: fetch, baseUrl: config.baseUrl, readTokenFile })
}

// 起服务的唯一许可路径：启动器脚本 -NoOpen，只打印一行 GAEA_URL=
async function launchViaLauncher() {
  const run = await runLauncher({
    command: 'powershell.exe',
    args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', config.launcher, '-NoOpen'],
    cwd: config.root,
    baseUrl: config.baseUrl,
    timeoutMs: LAUNCHER_TIMEOUT_MS,
    log: (message) => log.info(message),
  })
  if (!run.url) throw Object.assign(new Error('启动器没有给出可用的 Gaea 地址'), { code: 'LAUNCHER_NO_URL' })
  return { url: run.url, via: '启动器' }
}

// 一次连接：现成地址 → 启动器
async function openGaea({ argvUrl = null } = {}) {
  if (state.booting) return
  state.booting = true
  try {
    let target = await resolveTarget(argvUrl)
    if (!target) {
      log.info('宿主不在位或凭据已失效，交给启动器')
      if (!state.onConnectingPage) await showConnecting('starting', '', { reveal: state.reveal })
      target = await launchViaLauncher()
    }
    await loadApp(target.url, target.via)
    // 页面真加载成了才清重连计数（2026-12-28：此前清在 loadApp 之前——启动器给了地址、页面却加载失败时
    // 计数已经归零，「两分钟三次」形同虚设，加载失败 → 重连 → 启动器 → 再失败会无限转下去）
    state.reconnects = []
    // 页面就位前收到的「进入某板块」在这里补发（此时 booting 仍为 true，不能再走 deliverBoard——它会再推迟一次）
    if (state.pendingBoard) {
      const pending = state.pendingBoard
      state.pendingBoard = null
      if (!(await sendPageCommand(openBoardScript(pending)))) log.warn(`页面没接住「进入${boardById(pending)?.label ?? pending}」的指令（壳桥未就位）`)
    }
    if (AUTOSTART && !state.reveal && !state.readyNotified) {
      state.readyNotified = true
      log.info('自启就绪：窗口留在托盘')
      toast({ title: 'Gaea', body: '已在后台就绪：点托盘图标打开窗口', silent: true, onClick: () => showWindow() })
    }
  } catch (error) {
    log.error(`连接失败（${error.code || 'ERR'}）：${redactText(error.message)}`)
    state.reveal = true
    await showConnecting('failed', error.message)
  } finally {
    state.booting = false
  }
}

// 在浏览器中打开：浏览器没有壳的 cookie，要一条带凭据的交接地址（与启动器交给浏览器的是同一条）。
// 现成地址直接给；宿主不在位也照样走启动器——那条路本来就是为浏览器准备的。
async function openInBrowser() {
  try {
    const target = (await resolveTarget(null)) || (log.info('宿主不在位，交给启动器'), await launchViaLauncher())
    await shell.openExternal(target.url)
    log.info(`已在浏览器中打开（${target.via}）`)
  } catch (error) {
    log.error(`在浏览器中打开失败（${error.code || 'ERR'}）：${redactText(error.message)}`)
    dialog.showErrorBox('Gaea', `在浏览器中打开失败：${redactText(error.message)}`)
  }
}

// 页面自己报 401/403（宿主重启过、旧 cookie 失效）或根本连不上：重新交接一次。
// 两分钟内至多自动重连三次——再多次就停在失败页，不让人看着它空转。
function scheduleReconnect(delay) {
  const now = Date.now()
  state.reconnects = state.reconnects.filter((at) => now - at < 120000)
  if (state.reconnects.length >= 3) {
    log.warn('两分钟内自动重连已达三次，停止自动重连（托盘「重新连接」或失败页「重试」可手动再来）')
    return
  }
  state.reconnects.push(now)
  clearTimeout(state.reconnectTimer)
  state.reconnectTimer = setTimeout(() => void openGaea(), delay)
}

// 宿主存活守望（2026-12-28）：页面在位而宿主整个没了，页面里的网关断开不触发 did-fail-load，
// 此前壳只会停在离线页。守望连续几次探不到宿主就走上面那条重新交接——宿主不在位时 openGaea
// 会交给启动器把它拉回来。只在应用页面就位时守望：启动中、连接页 / 失败页、退出中都不算。
const hostWatch = createHostWatch({
  probe: () => probeHost(fetch, config.baseUrl),
  isActive: () => !state.booting && !state.onConnectingPage && !state.quitting && !!state.lastUrl,
  onLost: () => {
    log.warn(`宿主连续 ${HOST_WATCH_MISSES} 次不应答（约 ${Math.round((HOST_WATCH_INTERVAL_MS * HOST_WATCH_MISSES) / 1000)} 秒）：页面在、宿主没了，重新交接`)
    scheduleReconnect(0)
  },
})

// ---- 深链：gaea:// 与任务栏跳转列表 ------------------------------------------------------
//
// gaea://open            找回窗口
// gaea://board/<id>      找回窗口并进入那个板块（任务栏跳转列表、托盘「进入板块」同一条路）：
//                        壳让页面发 gaea-open-board 事件，与在首页点卡片完全同一条路。

function handleDeepLink(link) {
  if (!link) return
  showWindow()
  if (link.kind === 'board') void deliverBoard(link.id)
}

async function deliverBoard(id) {
  const board = boardById(id)
  if (!board) return
  // 页面还没就位：记下，openGaea 连上后补发
  if (state.booting || state.onConnectingPage) {
    state.pendingBoard = board.id
    return
  }
  if (!(await sendPageCommand(openBoardScript(board.id)))) {
    log.warn(`页面没接住「进入${board.label}」的指令（壳桥未就位）`)
  }
}

// ---- 页内查找 ------------------------------------------------------------------------
//
// Electron 不带浏览器自带的查找条。走菜单加速键而不是 before-input-event：加速键只在页面自己没有
// 处理这个键时才触发——上游侧栏的源码预览（编辑器）自己占着 Ctrl+F 做「文件内查找」，归它；其余地方归壳。
// 查找条画在 preload 的隔离世界里，这里只做 findInPage 与计数。

function isMainSender(event) {
  const wc = state.win && !state.win.isDestroyed() ? state.win.webContents : null
  if (!wc || event.sender !== wc || !event.senderFrame) return false
  return event.senderFrame === wc.mainFrame || event.senderFrame.routingId === wc.mainFrame.routingId
}

function stopFind(wc) {
  try {
    wc.stopFindInPage('clearSelection')
  } catch {
    // 没有在进行的查找
  }
}

function closeFind() {
  const wc = state.win && !state.win.isDestroyed() ? state.win.webContents : null
  if (!wc) return
  stopFind(wc)
  wc.send(FIND_CHANNELS.close)
}

function openFind() {
  const win = state.win
  if (!win || win.isDestroyed() || !win.isVisible()) return
  win.webContents.send(FIND_CHANNELS.open)
}

function stepFind(forward) {
  if (!state.find.open) return
  state.win?.webContents.send(forward ? FIND_CHANNELS.next : FIND_CHANNELS.prev)
}

// preload → 主进程的几条 IPC：只认主窗口的主框架（登录弹窗那种子窗口发不了）
function setupShellIpc() {
  ipcMain.handle(FIND_CHANNELS.search, (event, raw) => {
    if (!isMainSender(event)) return Promise.resolve(FIND_EMPTY_RESULT)
    const wc = event.sender
    const query = normalizeFindQuery(raw)
    if (query.text === '') {
      stopFind(wc)
      return Promise.resolve(FIND_EMPTY_RESULT)
    }
    return wc.findInPage(query.text, { forward: query.forward, findNext: query.findNext, matchCase: query.matchCase })
      .then((result) => ({ matches: result.matches, activeMatchOrdinal: result.activeMatchOrdinal }))
  })
  ipcMain.on(FIND_CHANNELS.stop, (event) => {
    if (isMainSender(event)) stopFind(event.sender)
  })
  ipcMain.on(FIND_CHANNELS.state, (event, payload) => {
    if (isMainSender(event) && payload && typeof payload === 'object') {
      state.find = { open: payload.open === true, text: String(payload.text ?? ''), matches: Number(payload.matches) || 0, active: Number(payload.active) || 0 }
    }
  })
  ipcMain.on(CAPTION_CHANNELS.color, (event, payload) => {
    if (!isMainSender(event) || !payload || typeof payload !== 'object') return
    const color = captionColor(payload.color)
    const symbol = captionColor(payload.symbol)
    if (!color || !symbol) return
    state.caption = { color, symbol }
    applyCaption()
  })
  ipcMain.on(CAPTION_CHANNELS.browser, (event) => {
    if (isMainSender(event)) void openInBrowser()
  })
}

// 没有可见菜单栏也要有的几个键：官方桌面同款，一组不可见的顶层项登记加速键（Alt 叫不出菜单栏）。
function buildAppMenu() {
  const zoom = (factor) => state.win && !state.win.isDestroyed() && state.win.webContents.setZoomFactor(factor)
  const currentZoom = () => (state.win && !state.win.isDestroyed() ? state.win.webContents.getZoomFactor() : 1)
  const zoomIn = () => zoom(Math.min(3, Number((currentZoom() + 0.1).toFixed(2))))
  const zoomOut = () => zoom(Math.max(0.5, Number((currentZoom() - 0.1).toFixed(2))))
  const devtools = () => state.win?.webContents.toggleDevTools()
  const toggleFullscreen = () => state.win && state.win.setFullScreen(!state.win.isFullScreen())
  // 顶层项不可见，加速键照常生效（官方 Windows 菜单就是这么登记 F12 的）
  return Menu.buildFromTemplate([
    { label: '页内查找…', visible: false, accelerator: 'CmdOrCtrl+F', click: openFind },
    { label: '查找下一个', visible: false, accelerator: 'F3', click: () => stepFind(true) },
    { label: '查找上一个', visible: false, accelerator: 'Shift+F3', click: () => stepFind(false) },
    { label: '重新加载', visible: false, accelerator: 'CmdOrCtrl+R', click: () => state.win?.webContents.reload() },
    { label: '强制重新加载', visible: false, accelerator: 'CmdOrCtrl+Shift+R', click: () => state.win?.webContents.reloadIgnoringCache() },
    { label: '放大', visible: false, accelerator: 'CmdOrCtrl+=', click: zoomIn },
    { label: '放大（小键盘）', visible: false, accelerator: 'CmdOrCtrl+Add', click: zoomIn },
    { label: '缩小', visible: false, accelerator: 'CmdOrCtrl+-', click: zoomOut },
    { label: '缩小（小键盘）', visible: false, accelerator: 'CmdOrCtrl+Subtract', click: zoomOut },
    { label: '实际大小', visible: false, accelerator: 'CmdOrCtrl+0', click: () => zoom(1) },
    { label: '实际大小（小键盘）', visible: false, accelerator: 'CmdOrCtrl+Numpad0', click: () => zoom(1) },
    { label: '切换全屏', visible: false, accelerator: 'F11', click: toggleFullscreen },
    { label: '开发者工具', visible: false, accelerator: 'Ctrl+Shift+I', click: devtools },
    { label: '开发者工具', visible: false, accelerator: 'F12', click: devtools },
  ])
}

// ---- 页面策略 ------------------------------------------------------------------------

function runShellAction(action) {
  if (action === 'retry') {
    state.reconnects = []
    void openGaea()
  } else if (action === 'open-browser') {
    void openInBrowser()
  }
}

// 只有登录流程会开 about:blank 弹窗（上游 ui-settings-account browser-login）：放行成子窗口并同样加固。
// 其余 window.open / target=_blank：外部 http(s) 交系统浏览器，其它拒绝——不开第二个 Gaea 窗口。
function windowOpenHandler() {
  return (details) => {
    const url = details.url
    const action = shellAction(url, config.baseUrl)
    if (action) {
      runShellAction(action)
      return { action: 'deny' }
    }
    if (url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1a1e' : '#ffffff',
          webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false },
        },
      }
    }
    if (classifyNavigation(url, config.baseUrl) === 'external') void shell.openExternal(url)
    else log.warn(`拒绝开窗：${redactUrl(url)}`)
    return { action: 'deny' }
  }
}

function isPresent() {
  const win = state.win
  return Boolean(win && !win.isDestroyed() && win.isVisible() && win.isFocused() && !state.onConnectingPage)
}

function hardenMainWindow(win) {
  const wc = win.webContents

  wc.setWindowOpenHandler(windowOpenHandler())
  wc.on('will-navigate', (details) => {
    const action = shellAction(details.url, config.baseUrl)
    if (action) {
      details.preventDefault()
      runShellAction(action)
      return
    }
    const kind = classifyNavigation(details.url, config.baseUrl)
    if (kind === 'app') return
    details.preventDefault()
    if (kind === 'external') void shell.openExternal(details.url)
  })
  wc.on('did-navigate', (_event, url, httpStatus) => {
    if (!isAppUrl(url, config.baseUrl)) return
    if (httpStatus === 401 || httpStatus === 403) {
      log.warn(`页面回 ${httpStatus}：凭据已失效，重新交接`)
      scheduleReconnect(1500)
    }
  })
  // 换文档：preload 的查找条随旧文档一起没了，计数归零；覆盖条颜色先回兜底，等新页面报
  wc.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
    if (!isMainFrame || isInPlace) return
    state.find = { open: false, text: '', matches: 0, active: 0 }
    state.caption = null
    applyCaption()
  })
  wc.on('did-fail-load', (_event, errorCode, errorDescription, url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return
    if (!isAppUrl(url, config.baseUrl)) return
    log.warn(`页面加载失败 ${errorCode} ${errorDescription}：${redactUrl(url)}`)
    scheduleReconnect(800)
  })
  wc.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    log.error(`渲染进程退出（${details.reason}，退出码 ${details.exitCode}），一秒后重载`)
    setTimeout(() => {
      if (state.win && !state.win.isDestroyed()) void openGaea()
    }, 1000)
  })
  wc.on('found-in-page', (_event, result) => {
    wc.send(FIND_CHANNELS.result, { matches: result.matches, activeMatchOrdinal: result.activeMatchOrdinal })
  })

  // 页面 → 壳：手机壳那条 console 通道（busy / done / ask）
  wc.on('console-message', (event) => {
    const message = parseShellMessage(event.message)
    if (!message) return
    const present = isPresent()
    const { notify } = policy.observe(message, { present })
    relabelTray()
    if (!notify || !settings.get().notify) return
    if (message.t === 'ask' && !present) state.win?.flashFrame(true)
    state.lastNotify = notify
    // 点通知回来：找回窗口并打开那个会话
    toast({ title: notify.title, body: notify.body, onClick: () => { showWindow(); openSession(notify.sessionId) } })
    log.info(`提醒（${notify.kind}）：${notify.body}`)
  })
}

// 任何页面都不许挂 <webview>（侧栏内嵌浏览器是官方桌面靠 Electron webview 做的增强项，薄壳不开）
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault())
})

// 子窗口（登录弹窗）：只许 http(s)，不许再开窗。主窗口在 createWindow 里另行加固。
app.on('browser-window-created', (_event, win) => {
  if (state.creatingMainWindow) return
  const wc = win.webContents
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-navigate', (details) => {
    if (details.url === 'about:blank' || /^https?:\/\//i.test(details.url)) return
    details.preventDefault()
  })
})

// ---- 快捷方式：桌面 + 开始菜单，都带应用身份标记 ----------------------------------------------
//
// 2026-12-27 之前桌面上的 gaea.lnk 指向 PowerShell 启动器（网页端的入口）。现在两条快捷方式都直接指向壳
// （壳自己会经启动器把服务拉起来），并带 AppUserModelID = com.gaea.desktop：
//   · 开始菜单那条是 Windows 系统通知的归属依据（名字、图标、点了算谁）；
//   · 桌面那条就是双击的入口。
// Electron 的 shell.writeShortcutLink 能直接写这个标记，所以由壳自己建：打包态首次启动自动补建、
// 挪了位置自动重写；Gaea.exe --install-shortcuts 手动来一次（scripts\install-gaea-shortcut.ps1 调它）。

function ensureShortcuts({ force = false } = {}) {
  if (config.dev || !onWindows) return null
  const specs = shortcutSpecs({
    exe: process.execPath,
    root: config.root,
    icon: config.icon,
    appUserModelId: APP_USER_MODEL_ID,
    desktop: app.getPath('desktop'),
    programs: join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  })
  const read = (path) => shell.readShortcutLink(path)
  // 旧入口（指向 PowerShell 启动器的网页端快捷方式，文件名大小写不拘）：先删再建，名字才落得成 Gaea.lnk
  for (const spec of specs) {
    let current = null
    try {
      current = read(spec.path)
    } catch {
      current = null
    }
    if (isLegacyWebShortcut(current)) rmSync(spec.path, { force: true })
  }
  const plan = planShortcuts({ specs, read })
  if (!force && plan.every((item) => item.action === 'ok')) return null
  for (const item of plan) {
    mkdirSync(dirname(item.path), { recursive: true })
    if (!shell.writeShortcutLink(item.path, writeOperation(item.action), item.options)) throw new Error(`写快捷方式失败：${item.path}`)
  }
  const summary = describePlan(plan) ?? '已是最新'
  log.info(`快捷方式：${summary}`)
  return summary
}

// ---- Windows 集成：协议、跳转列表、开机自启（只在打包态） ---------------------------------

const AUTOSTART_ARGS = ['--autostart']
const LOGIN_ITEM_NAME = 'Gaea'

// gaea:// 协议与任务栏跳转列表都指向本壳的可执行文件；每次启动登记一遍，壳挪了位置也跟着对
function installIntegration() {
  if (config.dev || !onWindows) return
  try {
    if (app.setAsDefaultProtocolClient('gaea', process.execPath)) log.info('已登记 gaea:// 协议')
  } catch (error) {
    log.warn(`gaea:// 协议登记失败：${redactText(error.message)}`)
  }
  try {
    app.setJumpList(jumpListGroups({ program: process.execPath, iconPath: config.icon }))
  } catch (error) {
    log.warn(`任务栏跳转列表设置失败：${redactText(error.message)}`)
  }
}

function autostartEnabled() {
  try {
    return app.getLoginItemSettings({ path: process.execPath, args: AUTOSTART_ARGS, name: LOGIN_ITEM_NAME }).openAtLogin === true
  } catch {
    return false
  }
}

function setAutostart(on) {
  try {
    app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: AUTOSTART_ARGS, name: LOGIN_ITEM_NAME, enabled: true })
    log.info(`开机自启已${on ? '开' : '关'}`)
  } catch (error) {
    log.error(`开机自启设置失败：${redactText(error.message)}`)
    dialog.showErrorBox('开机自启设置失败', String(error.message))
  }
  relabelTray()
}

// ---- 壳版本检测与重建 ------------------------------------------------------------------
//
// 壳是从仓库出到 runtime\desktop-shell 的：仓库更新后、重新构建前，跑着的是旧壳。
// 判据在 stale.js；这里只负责读 version.json、提醒、以及一键重建后重启。

function checkStale() {
  if (config.dev) return null
  try {
    const manifest = parseBuildManifest(readFileSync(join(dirname(process.execPath), 'version.json'), 'utf8'))
    if (!manifest) return null
    const source = sourceMtime(join(config.root, 'tools', 'gaea-desktop-shell'))
    return { stale: isStale(source, manifest.builtAt), version: manifest.version, builtAt: manifest.builtAt, newest: source.file }
  } catch (error) {
    log.warn(`壳版本检测没做成：${redactText(error.message)}`)
    return null
  }
}

async function rebuildShell() {
  const script = join(config.root, 'tools', 'gaea-desktop-shell', 'build.mjs')
  log.info('重建桌面壳…')
  const outcome = await new Promise((resolve) => {
    let output = ''
    const collect = (chunk) => { output = (output + String(chunk)).slice(-6000) }
    const child = spawn('node', [script], { cwd: config.root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.on('error', (error) => resolve({ error: error.message, output }))
    child.on('close', (code) => resolve({ code, output }))
  })
  if (outcome.error || outcome.code !== 0) {
    const reason = outcome.error || `退出码 ${outcome.code}`
    log.error(`重建桌面壳失败（${reason}）：\n${redactText(outcome.output)}`)
    dialog.showErrorBox('重建桌面壳失败', `${reason}\n\n${redactText(outcome.output)}`)
    return
  }
  log.info(`重建完成，重启壳（${relaunchArgs(process.argv).join(' ') || '不带参数'}）`)
  app.relaunch({ args: relaunchArgs(process.argv) })
  quitShell()
}

// 上次重建时被运行中的壳占着、改名让路的文件（<名>~）：此刻没人占得了，清掉
function cleanupRenamed() {
  if (config.dev) return
  const dir = dirname(process.execPath)
  if (!existsSync(dir)) return
  let removed = 0
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('~')) continue
    try {
      rmSync(join(dir, name), { force: true })
      removed += 1
    } catch {
      // 还有占用的，下次启动再清
    }
  }
  if (removed > 0) log.info(`清掉 ${removed} 个上次重建让路的旧文件`)
}

// ---- 托盘与关窗 ----------------------------------------------------------------------

function relabelTray() {
  if (!state.tray) return
  state.tray.setToolTip(policy.tooltip('Gaea'))
  const shellSettings = settings.get()
  const enterBoard = {
    label: '进入板块',
    submenu: jumpListGroups({ program: process.execPath, iconPath: config.icon })
      .flatMap((group) => group.items)
      .map((item) => ({ label: item.title, click: () => handleDeepLink(parseDeepLink(item.args[0])) })),
  }
  state.tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 Gaea', click: () => showWindow() },
    enterBoard,
    { label: '在浏览器中打开', click: () => void openInBrowser() },
    { label: '重新连接', click: () => { state.reconnects = []; void openGaea() } },
    { type: 'separator' },
    { label: '任务提醒', type: 'checkbox', checked: shellSettings.notify, click: (item) => { settings.set({ notify: item.checked }) } },
    { label: '登录 Windows 后自动启动 Gaea', type: 'checkbox', checked: autostartEnabled(), enabled: !config.dev, click: (item) => setAutostart(item.checked) },
    { label: '关闭窗口时直接退出', type: 'checkbox', checked: shellSettings.closeAction === CLOSE_QUIT, click: (item) => { settings.set({ closeAction: item.checked ? CLOSE_QUIT : CLOSE_HIDE }) } },
    { label: state.stale?.stale ? '重建桌面壳（源码有更新）' : '重建桌面壳', enabled: !config.dev, click: () => void rebuildShell() },
    { label: '创建桌面与开始菜单快捷方式', enabled: !config.dev, click: () => menuShortcuts() },
    { type: 'separator' },
    { label: '退出 Gaea', click: () => quitShell() },
  ]))
}

function menuShortcuts() {
  try {
    const summary = ensureShortcuts()
    toast({ title: 'Gaea', body: summary && summary !== '已是最新' ? `快捷方式：${summary}` : '桌面与开始菜单的快捷方式已是最新', silent: true })
  } catch (error) {
    dialog.showErrorBox('快捷方式', String(error.message))
  }
}

function createTray() {
  const tray = new Tray(trayImage())
  tray.on('click', () => showWindow())
  tray.on('balloon-click', () => {
    showWindow()
    if (state.lastNotify) openSession(state.lastNotify.sessionId)
  })
  tray.on('double-click', () => showWindow())
  state.tray = tray
  relabelTray()
}

function hideWindow() {
  if (state.win && !state.win.isDestroyed()) state.win.hide()
}

function quitShell() {
  state.quitting = true
  hostWatch.stop()
  clearTimeout(state.reconnectTimer)
  clearTimeout(state.boundsTimer)
  if (state.tray) {
    state.tray.destroy()
    state.tray = null
  }
  if (state.win && !state.win.isDestroyed()) state.win.destroy()
  app.quit()
}

// 关窗行为（蒸馏官方桌面 + 社区关闭开关）：首次问一次，可记住；托盘菜单随时能改。
async function requestClose() {
  if (!state.tray || state.onConnectingPage) {
    quitShell()
    return
  }
  if (state.closePromptOpen) return
  const action = settings.get().closeAction
  if (action === CLOSE_HIDE) {
    hideWindow()
    return
  }
  if (action === CLOSE_QUIT) {
    quitShell()
    return
  }
  state.closePromptOpen = true
  try {
    const { response, checkboxChecked } = await dialog.showMessageBox(state.win, {
      type: 'info',
      title: 'Gaea',
      message: '关闭窗口后 Gaea 怎么办？',
      detail: '隐藏到托盘：正在运行的任务不会中断，可从系统托盘重新打开窗口。两种选择都不会停止后台服务。',
      buttons: ['隐藏到托盘', '退出 Gaea', '取消'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      checkboxLabel: '记住我的选择',
      checkboxChecked: false,
    })
    if (checkboxChecked) settings.set({ closeAction: response === 0 ? CLOSE_HIDE : response === 1 ? CLOSE_QUIT : 'ask' })
    if (response === 0) hideWindow()
    else if (response === 1) quitShell()
  } catch (error) {
    log.warn(`关窗确认没能弹出，按隐藏处理：${redactText(error.message)}`)
    hideWindow()
  } finally {
    state.closePromptOpen = false
  }
}

// ---- 装配 ------------------------------------------------------------------------------

if (INSTALL_SHORTCUTS) {
  // 只建 / 修快捷方式就退出：不走单实例（壳开着的时候也能用），不开窗口
  app.whenReady().then(() => {
    try {
      const summary = ensureShortcuts({ force: process.argv.includes('--force') })
      console.log(summary || 'shortcuts: up to date')
      app.exit(0)
    } catch (error) {
      console.error(String(error.message))
      app.exit(1)
    }
  })
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // 再启动一次（桌面快捷方式、跳转列表、gaea:// 链接）：带着深链就按深链办，否则找回窗口；
  // 若正停在失败页而这次带着地址，就照新地址再连。正在退出时来的（重建后重启的瞬间）不理。
  app.on('second-instance', (_event, argv) => {
    if (state.quitting) return
    const url = argv.find((arg) => isAppUrl(arg, config.baseUrl))
    const link = argv.map(parseDeepLink).find(Boolean) || null
    log.info(`又一次启动：${link ? (link.kind === 'open' ? 'gaea://open' : deepLinkOf(link.id)) : '找回窗口'}${url ? `（带地址 ${redactUrl(url)}）` : ''}`)
    if (link) {
      handleDeepLink(link)
      return
    }
    showWindow()
    if (url && state.onConnectingPage) void openGaea({ argvUrl: url })
  })
  app.on('open-url', (event, url) => {
    const link = parseDeepLink(url)
    if (!link) return
    event.preventDefault()
    handleDeepLink(link)
  })
  app.on('before-quit', () => { state.quitting = true })
  app.on('window-all-closed', () => {
    if (state.quitting) return
    createWindow()
    void openGaea()
  })
  nativeTheme.on('updated', applyCaption)
  // 系统唤醒后回环网络栈与宿主都可能要一两拍才应答：宿主守望重新计数，不拿唤醒瞬间的失败凑数
  powerMonitor.on('resume', () => hostWatch.reset())
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(buildAppMenu())
    log.info(`桌面壳启动（Electron ${process.versions.electron}，根 ${config.root}，${config.dev ? '开发态' : '打包态'}${AUTOSTART ? '，自启' : ''}）`)
    cleanupRenamed()
    hostWatch.start()
    // 开了调试口才有诊断句柄（主进程内，页面够不着）：给 scripts 里的量具查窗口状态、驱动关窗 / 退出 / 查找
    if (process.env.GAEA_SHELL_CDP_PORT) {
      globalThis.__gaeaShellDebug = {
        state,
        hostWatch,
        windows: () => BrowserWindow.getAllWindows().map((win) => ({
          visible: win.isVisible(),
          focused: win.isFocused(),
          minimized: win.isMinimized(),
          maximized: win.isMaximized(),
          fullscreen: win.isFullScreen(),
          bounds: win.getBounds(),
          title: win.getTitle(),
          page: win.webContents.getURL().split('?')[0],
        })),
        close: () => state.win && state.win.close(),
        show: () => showWindow(),
        hide: () => hideWindow(),
        quit: () => quitShell(),
        openGaea: (options) => openGaea(options),
        openBrowser: () => openInBrowser(),
        closeOthers: () => BrowserWindow.getAllWindows().filter((win) => win !== state.win).forEach((win) => win.close()),
        find: () => {
          openFind()
          return { ...state.find }
        },
        deepLink: (url) => {
          handleDeepLink(parseDeepLink(url))
          return true
        },
        autostart: () => autostartEnabled(),
        stale: () => state.stale,
        shortcuts: (options) => ensureShortcuts(options),
        toast: (body) => { toast({ title: 'Gaea', body: String(body), onClick: () => showWindow() }); return liveToasts.size },
        relaunch: () => {
          app.relaunch({ args: relaunchArgs(process.argv) })
          quitShell()
        },
      }
    }
    setupSession()
    setupShellIpc()
    createWindow()
    createTray()
    installIntegration()
    // 正式用户数据下才自动建快捷方式（测试用隔离数据目录，不碰桌面与开始菜单）
    if (!process.env.GAEA_SHELL_USER_DATA) {
      try {
        ensureShortcuts()
      } catch (error) {
        log.warn(`快捷方式没建成：${redactText(error.message)}`)
      }
    }
    state.stale = checkStale()
    if (state.stale?.stale) {
      log.warn(`壳比源码旧（运行 ${state.stale.version}，出包 ${state.stale.builtAt}，最新改动 ${state.stale.newest}）`)
      toast({ title: '桌面壳有新版本待构建', body: '仓库里的壳源码比当前运行的新。托盘菜单「重建桌面壳」一键更新。', onClick: () => showWindow() })
    }
    relabelTray()
    // 启动参数里带着深链（协议唤起、跳转列表）：连上后进入那个板块
    const link = process.argv.slice(1).map(parseDeepLink).find(Boolean) || null
    if (link) state.reveal = true
    await openGaea()
    if (link) handleDeepLink(link)
  }).catch((error) => {
    log.error(`启动失败：${redactText(error?.stack || error)}`)
    dialog.showErrorBox('Gaea 桌面壳启动失败', String(error?.message || error))
    app.exit(1)
  })
}
