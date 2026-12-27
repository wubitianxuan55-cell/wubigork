// Gaea 桌面壳（Electron 薄壳）——主进程。
//
// 职责只有一类：给 Gaea 自己的 Web 界面一个归 Gaea 的原生窗口。页面就是 3094 上的那一份，
// 服务照旧由 scripts\start-v5-app.ps1 保障（手机壳的局域网 / 直连 / 隧道入口不受影响）。
//
// 纪律（守门 scripts\check-desktop-shell.mjs 按源码钉着）：
//   · 只加载 http://127.0.0.1:<port> 下的页面；外部 http(s) 交系统浏览器；其它协议拒绝
//   · 不直接起 dsh web、不杀任何进程——拉起服务只经启动器脚本（-NoOpen），壳退出只关窗口
//   · 带凭据的地址不落日志
//   · 渲染进程零 Node：nodeIntegration 关、contextIsolation 开、sandbox 开、不挂 preload
//   · 壳不开任何本地路由；壳 ↔ 页面只有 console（页面 → 壳）与注入式调用（壳 → 页面）
//
// 调试口（只给开发用）：GAEA_SHELL_CDP_PORT=<端口> 开 Chromium 远程调试；GAEA_SHELL_USER_DATA=<目录>
// 隔离用户数据；GAEA_ROOT 指定仓库根。调研与定案见 docs/gaea-desktop-app-research-2026-12-27.md。

import { app, BrowserWindow, Menu, Tray, dialog, nativeImage, nativeTheme, screen, session, shell } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_USER_MODEL_ID, LAUNCHER_TIMEOUT_MS, UA_MARK, shellConfig } from './config.js'
import { probeHost, quickResolve, runLauncher } from './host-ensure.js'
import { createLogger } from './logger.js'
import { createNotifyPolicy, openSessionScript, parseShellMessage } from './notify.js'
import { CLOSE_HIDE, CLOSE_QUIT, createSettingsStore } from './settings.js'
import { classifyNavigation, isAppUrl, redactUrl, redactText, shellAction } from './url-policy.js'
import { MIN_SIZE, createWindowStateStore, defaultBounds, sanitizeBounds } from './window-state.js'

const VERSION = 1
const config = shellConfig()
const log = createLogger(config.logFile)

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

// ---- 窗口 -------------------------------------------------------------------------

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
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1a1e' : '#f4f0f0',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webviewTag: false,
      // 窗口进托盘后页面照常跑：流式回答、桥的状态上报都不能被节流
      backgroundThrottling: false,
    },
  })
  state.creatingMainWindow = false
  // 任务栏身份归 Gaea：图标、固定到任务栏后的命令与名字（exe 本体文件名是 Gaea.exe）
  if (process.platform === 'win32') {
    win.setAppDetails({ appId: APP_USER_MODEL_ID, appIconPath: config.icon, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: 'Gaea' })
  }
  if (saved?.maximized) win.maximize()
  state.win = win

  win.once('ready-to-show', () => showWindow())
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

  hardenMainWindow(win)
  return win
}

function showWindow() {
  const win = state.win && !state.win.isDestroyed() ? state.win : createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function openSession(sessionId) {
  const win = state.win
  if (!win || win.isDestroyed() || typeof sessionId !== 'string' || sessionId === '') return
  if (!isAppUrl(win.webContents.getURL(), config.baseUrl)) return
  win.webContents.executeJavaScript(openSessionScript(sessionId), true).catch(() => {})
}

// ---- 连接：快路径 → 启动器 -------------------------------------------------------------

async function showConnecting(kind, detail = '') {
  const win = state.win && !state.win.isDestroyed() ? state.win : createWindow()
  state.onConnectingPage = true
  await win.loadFile(join(dirname(fileURLToPath(import.meta.url)), 'connecting.html'), {
    query: { state: kind, reason: redactText(detail).slice(0, 300), base: config.baseUrl, icon: config.iconPng },
  })
  if (!win.isVisible()) win.show()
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

// 一次连接：启动器给的地址 → 快路径（宿主在位且交接的凭据还活着）→ 启动器（唯一许可的起服务路径）
async function openGaea({ argvUrl = null } = {}) {
  if (state.booting) return
  state.booting = true
  try {
    let target = null
    if (argvUrl && isAppUrl(argvUrl, config.baseUrl) && (await probeHost(fetch, config.baseUrl))) {
      target = { url: argvUrl, via: '启动器交接' }
    }
    if (!target) target = await quickResolve({ fetchImpl: fetch, baseUrl: config.baseUrl, readTokenFile })
    if (!target) {
      log.info('宿主不在位或凭据已失效，交给启动器')
      if (!state.onConnectingPage) await showConnecting('starting')
      const run = await runLauncher({
        command: 'powershell.exe',
        args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', config.launcher, '-NoOpen'],
        cwd: config.root,
        baseUrl: config.baseUrl,
        timeoutMs: LAUNCHER_TIMEOUT_MS,
        log: (message) => log.info(message),
      })
      if (!run.url) throw Object.assign(new Error('启动器没有给出可用的 Gaea 地址'), { code: 'LAUNCHER_NO_URL' })
      target = { url: run.url, via: '启动器' }
    }
    state.reconnects = []
    await loadApp(target.url, target.via)
  } catch (error) {
    log.error(`连接失败（${error.code || 'ERR'}）：${redactText(error.message)}`)
    await showConnecting('failed', error.message)
  } finally {
    state.booting = false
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

// ---- 页面策略 ------------------------------------------------------------------------

function runShellAction(action) {
  if (action === 'retry') {
    state.reconnects = []
    void openGaea()
  } else if (action === 'open-browser') {
    void shell.openExternal(state.lastUrl && isAppUrl(state.lastUrl, config.baseUrl) ? state.lastUrl : config.baseUrl)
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
          autoHideMenuBar: true,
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

  // 页面 → 壳：手机壳那条 console 通道（busy / done / ask）
  wc.on('console-message', (event) => {
    const message = parseShellMessage(event.message)
    if (!message) return
    const present = isPresent()
    const { notify } = policy.observe(message, { present })
    relabelTray()
    if (!notify) return
    if (message.t === 'ask' && !present) state.win?.flashFrame(true)
    state.lastNotify = notify
    if (state.tray) {
      state.tray.displayBalloon({ iconType: 'custom', icon: nativeImage.createFromPath(config.iconPng).resize({ width: 48, height: 48 }), title: notify.title, content: notify.body })
    }
    log.info(`提醒（${notify.kind}）：${notify.body}`)
  })

  // 没有应用菜单也要有的几个键：开发者工具 / 重载 / 缩放 / 全屏（官方桌面打包版同样可用）
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.alt || input.meta) return
    const key = input.key.toLowerCase()
    const ctrl = input.control
    const shift = input.shift
    if (key === 'f12' || (ctrl && shift && key === 'i')) {
      wc.toggleDevTools()
    } else if (key === 'f11') {
      win.setFullScreen(!win.isFullScreen())
    } else if (ctrl && key === 'r') {
      shift ? wc.reloadIgnoringCache() : wc.reload()
    } else if (ctrl && !shift && key === '0') {
      wc.setZoomFactor(1)
    } else if (ctrl && !shift && (key === '=' || key === '+')) {
      wc.setZoomFactor(Math.min(3, Number((wc.getZoomFactor() + 0.1).toFixed(2))))
    } else if (ctrl && !shift && key === '-') {
      wc.setZoomFactor(Math.max(0.5, Number((wc.getZoomFactor() - 0.1).toFixed(2))))
    } else {
      return
    }
    event.preventDefault()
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

// ---- 托盘与关窗 ----------------------------------------------------------------------

function relabelTray() {
  if (!state.tray) return
  state.tray.setToolTip(policy.tooltip('Gaea'))
  const directQuit = settings.get().closeAction === CLOSE_QUIT
  state.tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开 Gaea', click: () => showWindow() },
    { label: '重新连接', click: () => { state.reconnects = []; void openGaea() } },
    { type: 'separator' },
    { label: '关闭窗口时直接退出', type: 'checkbox', checked: directQuit, click: (item) => { settings.set({ closeAction: item.checked ? CLOSE_QUIT : CLOSE_HIDE }) } },
    { type: 'separator' },
    { label: '退出 Gaea', click: () => quitShell() },
  ]))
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

const locked = app.requestSingleInstanceLock()
if (!locked) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    // 再点一次图标：找回窗口；若正停在失败页而这次带着地址，就照新地址再连
    const url = argv.find((arg) => isAppUrl(arg, config.baseUrl))
    log.info(`又一次启动：找回窗口${url ? `（带地址 ${redactUrl(url)}）` : ''}`)
    showWindow()
    if (url && state.onConnectingPage) void openGaea({ argvUrl: url })
  })
  app.on('before-quit', () => { state.quitting = true })
  app.on('window-all-closed', () => {
    if (state.quitting) return
    createWindow()
    void openGaea()
  })
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    log.info(`桌面壳启动（Electron ${process.versions.electron}，根 ${config.root}，${config.dev ? '开发态' : '打包态'}）`)
    // 开了调试口才有诊断句柄（主进程内，页面够不着）：给 scripts 里的量具查窗口状态、驱动关窗 / 退出
    if (process.env.GAEA_SHELL_CDP_PORT) {
      globalThis.__gaeaShellDebug = {
        state,
        windows: () => BrowserWindow.getAllWindows().map((win) => ({
          visible: win.isVisible(),
          focused: win.isFocused(),
          minimized: win.isMinimized(),
          maximized: win.isMaximized(),
          bounds: win.getBounds(),
          title: win.getTitle(),
          page: win.webContents.getURL().split('?')[0],
        })),
        close: () => state.win && state.win.close(),
        show: () => showWindow(),
        quit: () => quitShell(),
        openGaea: (options) => openGaea(options),
        closeOthers: () => BrowserWindow.getAllWindows().filter((win) => win !== state.win).forEach((win) => win.close()),
      }
    }
    setupSession()
    createWindow()
    createTray()
    const argvUrl = process.argv.slice(1).find((arg) => isAppUrl(arg, config.baseUrl))
    await openGaea({ argvUrl: argvUrl || null })
  }).catch((error) => {
    log.error(`启动失败：${redactText(error?.stack || error)}`)
    dialog.showErrorBox('Gaea 桌面壳启动失败', String(error?.message || error))
    app.exit(1)
  })
}
