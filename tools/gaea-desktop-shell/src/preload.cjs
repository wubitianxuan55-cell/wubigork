// Gaea 桌面壳 preload（沙箱 + contextIsolation；CommonJS——沙箱 preload 不认 ESM）。
//
// 页面世界只多一样东西：__DSH_HOST_PATHS__.pathFor(file)。这是官方桌面 preload 里同一份契约
// （apps/desktop/src/preload-app.ts）：拖进 / 选进输入框的文件给出它在宿主机上的真实路径，网页据此把
// 它写成 @路径 引用而不是上传字节（packages/client/ui-conversation/src/client/apply.ts 的 addFiles）。
// 网页在没有这座桥时：拖文件夹直接拒（「仅桌面端支持」），非图片文件走上传。页面自己用字节构造的
// File 没有路径，拿到空串，照旧上传。只有 Gaea 自己的页面（或壳的本地页）才暴露——登录弹窗那种
// 外部页拿不到。
//
// 其余都在隔离世界里，页面看不到：
//   · Windows 标题栏条（官方桌面 preload 同款）：打 html[data-windows-titlebar] 标记并给
//     --dsh-windows-titlebar-height，上游 AppFrame 据此在顶上留出拖拽条、给系统按钮让位；页面主题色
//     报给主进程去染覆盖条；全屏状态同步成 data-fullscreen。不学官方打 data-platform——那个标记会让
//     上游快捷键系统切到「桌面运行时」、等原生键盘契约（dshDesktop.keyboard），薄壳不提供。
//   · 标题栏条右侧的「在浏览器中打开」按钮。
//   · 页内查找条：Electron 不带浏览器自带的查找条，壳的菜单加速键（Ctrl+F / F3 / Shift+F3，只在页面
//     自己没处理这个键时触发）经 IPC 让这里画出查找条，输入再经 IPC 交给主进程 findInPage。

const { contextBridge, ipcRenderer, webUtils } = require('electron')

const ORIGIN_ARG = '--gaea-app-origin='
const appOrigin = (process.argv || [])
  .filter((arg) => arg.startsWith(ORIGIN_ARG))
  .map((arg) => arg.slice(ORIGIN_ARG.length))
  .pop() || ''
// 壳的本地页（connecting.html）是 file:；Gaea 自己的页面是 http://127.0.0.1:<port>（主进程经 additionalArguments 给）
const onShellPage = () => location.protocol === 'file:' || (appOrigin !== '' && location.origin === appOrigin)

if (onShellPage()) {
  contextBridge.exposeInMainWorld('__DSH_HOST_PATHS__', Object.freeze({
    pathFor: (file) => {
      try {
        return webUtils.getPathForFile(file) || ''
      } catch {
        return ''
      }
    },
  }))
}

// ---- Windows 标题栏条 ------------------------------------------------------------------

const CAPTION = { color: 'gaea:caption:color', fullscreen: 'gaea:caption:fullscreen', browser: 'gaea:browser' }
// 与主进程的覆盖条同高（官方 windows-layout.ts 的 WINDOWS_TITLEBAR_HEIGHT）
const CAPTION_HEIGHT = '40px'
// 拿不到系统按钮覆盖区尺寸时的保守估计：三枚按钮在 100% 缩放下约 138px
const CAPTION_CONTROLS_FALLBACK = 140

// 标记越早越好：上游 AppFrame 渲染时读它决定标题栏让位。preload 跑的时候 <html> 往往还没解析出来，
// 所以盯 document 的子节点变化——解析器一插入 <html> 就打标记，早于任何页面脚本。
function markCaption() {
  const root = document.documentElement
  if (!root) return false
  root.dataset.windowsTitlebar = ''
  root.style.setProperty('--dsh-windows-titlebar-height', CAPTION_HEIGHT)
  return true
}

let captionHost = null

// 覆盖条上的系统按钮占多宽（CSS 像素）：网页侧的 Window Controls Overlay 报的是「没被按钮占的区」
function captionControlsWidth() {
  try {
    const wco = navigator.windowControlsOverlay
    if (wco && wco.visible === true) {
      const rect = wco.getTitlebarAreaRect()
      if (rect && Number.isFinite(rect.x)) return Math.max(0, window.innerWidth - rect.x - rect.width)
    }
  } catch {
    // 拿不到就按估计值
  }
  return CAPTION_CONTROLS_FALLBACK
}

function updateCaptionButton() {
  if (!captionHost) return
  // 全屏时覆盖条没了、让位也取消，按钮悬在正文上就多余了
  const fullscreen = document.documentElement?.hasAttribute('data-fullscreen') === true
  captionHost.style.display = fullscreen ? 'none' : 'flex'
  captionHost.style.right = `${captionControlsWidth()}px`
}

function buildCaptionButton() {
  const host = document.createElement('div')
  host.setAttribute('data-gaea-caption', '')
  // 标题栏条是拖窗口的地方：按钮自己声明 no-drag 才点得到
  host.style.cssText = 'position:fixed;top:0;height:40px;z-index:2147483647;-webkit-app-region:no-drag;align-items:center;padding:0 6px 0 2px;'
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `<style>
    button { display: grid; place-items: center; width: 30px; height: 26px; padding: 0; border: 0; border-radius: 6px;
      background: transparent; color: inherit; cursor: pointer; font: inherit; }
    button:hover { background: rgba(127, 127, 127, .22); }
    button:active { background: rgba(127, 127, 127, .34); }
    svg { width: 16px; height: 16px; display: block; }
  </style>
    <button type="button" title="在浏览器中打开" aria-label="在浏览器中打开">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6.5 3.5H4.2A1.7 1.7 0 0 0 2.5 5.2v6.6a1.7 1.7 0 0 0 1.7 1.7h6.6a1.7 1.7 0 0 0 1.7-1.7V9.5" />
        <path d="M9.5 2.5h4v4M13.2 2.8 7.5 8.5" />
      </svg>
    </button>`
  root.querySelector('button').addEventListener('click', () => ipcRenderer.send(CAPTION.browser))
  document.documentElement.appendChild(host)
  captionHost = host
  try {
    navigator.windowControlsOverlay?.addEventListener('geometrychange', updateCaptionButton)
  } catch {
    // 没有覆盖区事件：窗口尺寸变化时重算就够了
  }
  window.addEventListener('resize', updateCaptionButton)
  updateCaptionButton()
}

// 读元素某属性的计算颜色并归一成 { red, green, blue, alpha }：页面用的是现代 CSS 颜色（oklch(... 之类），
// 正则拆不动——写进 1×1 画布再读回来，交给 Chromium 换算。读不了返回 null。
let colorCanvas = null
function readColor(element, property) {
  try {
    if (!colorCanvas) {
      colorCanvas = document.createElement('canvas')
      colorCanvas.width = colorCanvas.height = 1
      colorCanvas._context = colorCanvas.getContext('2d', { willReadFrequently: true })
    }
    const context = colorCanvas._context
    if (!context) return null
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = 'rgba(0, 0, 0, 0)'
    context.fillStyle = getComputedStyle(element).getPropertyValue(property)
    context.fillRect(0, 0, 1, 1)
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
    return { red, green, blue, alpha }
  } catch {
    return null
  }
}

const rgbaText = (parts) => (parts ? `rgba(${parts.red}, ${parts.green}, ${parts.blue}, ${parts.alpha / 255})` : '')

// 覆盖条的底色与符号色跟页面主题走（官方 preload-windows.ts 同款）：一个隐身的探针元素挂上主题变量，
// 读计算值；主题一变（body 的深浅色标记、样式表增减）就重报一次。本地连接页没有那套变量，退回正文底色。
function installCaptionColors() {
  const probe = document.createElement('span')
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;background-color:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary)'
  let previous = ''
  const send = () => {
    if (!document.body) return
    if (probe.parentElement === null) document.body.appendChild(probe)
    const probed = readColor(probe, 'background-color')
    const fill = probed && probed.alpha > 0 ? probed : readColor(document.body, 'background-color')
    const symbol = readColor(probe, 'color')
    const current = `${rgbaText(fill)}|${rgbaText(symbol)}`
    if (current === previous) return
    previous = current
    if (symbol && captionHost) captionHost.style.color = rgbaText(symbol)
    ipcRenderer.send(CAPTION.color, { color: rgbaText(fill), symbol: rgbaText(symbol) })
  }
  const observer = new MutationObserver(send)
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'style', 'class'] })
  observer.observe(document.head, { childList: true, subtree: true, characterData: true })
  document.head.addEventListener('load', send, true)
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true })
  send()
}

// ---- 页内查找条 -----------------------------------------------------------------------

const FIND = {
  open: 'gaea:find:open',
  close: 'gaea:find:close',
  next: 'gaea:find:next',
  prev: 'gaea:find:prev',
  result: 'gaea:find:result',
  search: 'gaea:find:search',
  stop: 'gaea:find:stop',
  state: 'gaea:find:state',
}
const INPUT_DEBOUNCE_MS = 150
const FIND_STYLE = `
:host { position: fixed; top: 48px; right: 20px; z-index: 2147483647; font: 13px/1.4 "Segoe UI", "Microsoft YaHei", system-ui, sans-serif; }
.bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 8px; background: #ffffff; color: #201f22;
  box-shadow: 0 6px 24px rgba(0, 0, 0, .22), 0 0 0 1px rgba(0, 0, 0, .08); }
:host([data-dark]) .bar { background: #262328; color: #ece8ea; box-shadow: 0 6px 24px rgba(0, 0, 0, .5), 0 0 0 1px rgba(255, 255, 255, .1); }
input { width: 200px; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; }
.count { min-width: 52px; text-align: center; color: #6b6670; font-variant-numeric: tabular-nums; white-space: nowrap; }
:host([data-dark]) .count { color: #a8a2ab; }
.count[data-none] { color: #c0392b; }
button { border: 0; background: transparent; color: inherit; cursor: pointer; border-radius: 4px; padding: 2px 6px; font: inherit; }
button:hover { background: rgba(127, 127, 127, .2); }
button[aria-pressed="true"] { background: rgba(127, 127, 127, .32); font-weight: 600; }
`

const find = { open: false, text: '', matchCase: false, matches: 0, active: 0, timer: null, host: null, input: null, count: null, caseButton: null }

function reportState() {
  ipcRenderer.send(FIND.state, { open: find.open, text: find.text, matches: find.matches, active: find.active })
}

// 主题跟页面底色：正文背景是深色就用深色（应用自己的深浅色可以和系统不一致，所以不读 prefers-color-scheme）。
// 正文底色透明时看根元素。颜色经画布归一（见 readColor）。
function pageIsDark() {
  const body = readColor(document.body, 'background-color')
  const color = body && body.alpha > 0 ? body : readColor(document.documentElement, 'background-color')
  if (!color) return false
  return 0.2126 * color.red + 0.7152 * color.green + 0.0722 * color.blue < 128
}

function buildBar() {
  const host = document.createElement('div')
  host.setAttribute('data-gaea-find', '')
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `<style>${FIND_STYLE}</style>
    <div class="bar" role="search">
      <input type="text" placeholder="页内查找" spellcheck="false" aria-label="页内查找" />
      <span class="count"></span>
      <button type="button" class="case" title="区分大小写" aria-pressed="false">Aa</button>
      <button type="button" class="close" title="关闭 (Esc)">&#215;</button>
    </div>`
  const input = root.querySelector('input')
  const count = root.querySelector('.count')
  const caseButton = root.querySelector('.case')
  input.addEventListener('input', () => {
    find.text = input.value
    clearTimeout(find.timer)
    find.timer = setTimeout(() => runSearch(false, true), INPUT_DEBOUNCE_MS)
  })
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      clearTimeout(find.timer)
      runSearch(true, !event.shiftKey)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeBar()
    }
  })
  caseButton.addEventListener('click', () => {
    find.matchCase = !find.matchCase
    caseButton.setAttribute('aria-pressed', String(find.matchCase))
    clearTimeout(find.timer)
    runSearch(false, true)
  })
  root.querySelector('.close').addEventListener('click', () => closeBar())
  Object.assign(find, { host, input, count, caseButton })
}

// findInPage 每跑一次都会把焦点丢回正文（它要把匹配处选上）：不接回来的话，防抖一过搜完第一个字，
// 后面的字就全落到页面上去了，回车翻页也没反应。只在焦点掉到 body 上时才接——用户故意点到页面
// 别的元素上（焦点在那儿）时不抢。
function refocusIfDropped() {
  if (!find.open || !find.input) return
  const active = document.activeElement
  if (active === find.host || active === find.input) return
  if (active !== document.body && active !== document.documentElement && active !== null) return
  find.input.focus({ preventScroll: true })
}

function renderCount(result) {
  if (!find.open) return
  if (result && Number.isFinite(result.matches)) {
    find.matches = result.matches
    find.active = result.activeMatchOrdinal || 0
  }
  find.count.textContent = find.text === '' ? '' : `${find.matches > 0 ? find.active : 0} / ${find.matches}`
  find.count.toggleAttribute('data-none', find.text !== '' && find.matches === 0)
  refocusIfDropped()
  reportState()
}

function runSearch(findNext, forward) {
  if (!find.open) return
  clearTimeout(find.timer)
  ipcRenderer.invoke(FIND.search, { text: find.text, forward, findNext, matchCase: find.matchCase }).then((result) => { refocusIfDropped(); renderCount(result) }, () => renderCount(null))
}

function openBar() {
  if (!document.documentElement) return
  if (!find.host) buildBar()
  find.host.toggleAttribute('data-dark', pageIsDark())
  if (find.host.isConnected === false) document.documentElement.appendChild(find.host)
  find.open = true
  find.input.focus()
  find.input.select()
  // 已有关键字：重新高亮并回到第一个匹配
  if (find.text !== '') runSearch(false, true)
  reportState()
}

function closeBar() {
  if (!find.open) return
  find.open = false
  clearTimeout(find.timer)
  ipcRenderer.send(FIND.stop)
  if (find.host && find.host.isConnected) find.host.remove()
  reportState()
}

if (onShellPage()) {
  if (!markCaption()) {
    const captionObserver = new MutationObserver(() => {
      if (markCaption()) captionObserver.disconnect()
    })
    captionObserver.observe(document, { childList: true })
  }
  const ready = () => {
    buildCaptionButton()
    installCaptionColors()
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', ready, { once: true })
  else ready()
  ipcRenderer.on(CAPTION.fullscreen, (_event, fullscreen) => {
    const root = document.documentElement
    if (root) {
      if (fullscreen) root.dataset.fullscreen = 'true'
      else delete root.dataset.fullscreen
    }
    updateCaptionButton()
  })
  ipcRenderer.on(FIND.open, () => openBar())
  ipcRenderer.on(FIND.close, () => closeBar())
  ipcRenderer.on(FIND.next, () => { if (find.open) runSearch(true, true) })
  ipcRenderer.on(FIND.prev, () => { if (find.open) runSearch(true, false) })
  ipcRenderer.on(FIND.result, (_event, result) => renderCount(result))
  window.addEventListener('pagehide', () => { if (find.open) { find.open = false; reportState() } })
}
