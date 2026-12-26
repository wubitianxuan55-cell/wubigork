import web_webview from '@ohos.web.webview'
import connection from '@ohos.net.connection'
import hilog from '@ohos.hilog'
import window from '@ohos.window'
import common from '@ohos.app.ability.common'
import { BusinessError } from '@kit.BasicServicesKit'
import { OpenLinkOptions } from '@kit.AbilityKit'
import { GaeaBase, GaeaNet, LOG_DOMAIN, LOG_TAG, ShellConfig } from '../common/GaeaNet'
import { AssetRef, FONT_MARK, GaeaAssets } from '../common/GaeaAssets'
import { GaeaUpdater, ShellUpdate } from '../common/GaeaUpdater'
import { GaeaPerm } from '../common/GaeaPerm'
import { GaeaNotify } from '../common/GaeaNotify'
import { GaeaDownloads } from '../common/GaeaDownload'
import { FilmInfo, GaeaFilm, NAV_PAGE_DARK_BG, NAV_PAGE_DARK_CONTENT, NAV_PAGE_LIGHT_BG, NAV_PAGE_LIGHT_CONTENT } from '../common/GaeaFilm'

// Gaea 手机壳主页面：ArkUI Web 组件加载 Gaea。返回键走网页历史；网络
// 变化时重探测内外网并热切。冷开先全屏播壳自己的竖屏开机片（随包，不走
// 网络），页面首载有结果且片子播完才淡出揭幕；页面就绪后导航条改随页面
// 明暗。
//
// 随包资源统一走 onInterceptRequest 供给页面（零网络）：界面包（局域网上存过，
// 外网启动时本地供给，见 GaeaAssets）与中文字体（rawfile\fonts）。
//
// 安全区：不扩展。Gaea 前端不处理 safe-area-inset（2026-12-19 实测两份样式表
// 零命中、viewport 无 viewport-fit=cover），沉浸到状态栏/导航条底下会把顶栏和
// 输入框压住。Web 排在系统安全区内，键盘避让走 ArkUI 默认路径（整页 Web 上抬
// 必越顶 → 压缩高度，布局视口随之缩到键盘上方）。

// 壳身份后缀，接在 ArkWeb 默认 UA 之后。默认 UA 已含 OpenHarmony——宿主的手机
// UA 门据此禁播开机动画，后缀只让壳在日志里可辨认。
//
// 「Android」一枚是给上游前端看的（2026-12-21 真机钉死）：上游的手机判定
// isMobileDevice() 是写死的 UA 正则 /Android|iPhone|iPad|iPod/i，不认 OpenHarmony，
// 鸿蒙上整套「手机行为」都不开——输入条自动聚焦（一进会话板块软键盘就弹出来）、
// 发送后不收键盘（答正文被挤在输入条上面那一条里）、模型选择器走桌面档。默认 UA
// 原样保留（OpenHarmony 在前），宿主的门两头都认。
const UA_SUFFIX: string = ' GaeaShell/1.0 Android'
// 网络切换瞬间会连发事件，等栈稳一下再探
const REPROBE_DELAY_MS: number = 1000
// Web 组件首绘前的底色，与 PWA 清单 background_color 同源（开机遮罩已改随片底走暗色）
const THEME_COLOR: string = '#f4f0f0'
// 开机遮罩底色，与竖屏片的近黑片底同源：冷开第一帧就是它，没有浅色闪屏，
// 竖屏片全屏铺满时也不会显出可察觉的黑边
const BOOT_BG: string = '#05050A'
// 页面加载完落一行壳内真实环境：布局或开机动画不对时先看这一行
const DIAG_SCRIPT: string = "JSON.stringify({ua:navigator.userAgent,w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,viewport:(document.querySelector('meta[name=viewport]')||{}).content})"
// 页面明暗的判定：dsh 前端暗色模式下 body 带 data-ds-dark-theme 标记。
// 导航条配色据此在页面就绪后切到与页面一致。
const PAGE_DARK_SCRIPT: string = "String(document.body.hasAttribute('data-ds-dark-theme'))"
// 页面主题色上报（文档一开始就注入）：上游前端自己维护 <meta name="theme-color">（随应用
// 明暗更新，阅读室在手机上也会把它换成阅读底色）。盯住它的出现与取值变化，换成 sRGB
// 十六进制并算明暗，经 console 报给壳（onConsole）——系统状态栏 / 导航条在页面加载之后
// 继续跟随明暗（应用切深色、阅读室切夜墨）。只观察 <head>：探针节点挂在 body 上，观察
// 整棵树的话探针自己就会再触发一轮。字符串里不出现反斜杠。
const THEME_REPORT_SCRIPT: string = "(function(){var last='';var cv=document.createElement('canvas');cv.width=1;cv.height=1;var cx=cv.getContext('2d');function h(n){return('0'+n.toString(16)).slice(-2)}function probe(){try{var m=document.querySelector('meta[name=theme-color]');if(!m||!m.content||!cx)return;cx.clearRect(0,0,1,1);cx.fillStyle='#000';cx.fillStyle=m.content;cx.fillRect(0,0,1,1);var p=cx.getImageData(0,0,1,1).data;if(p[3]<250)return;var lum=(0.2126*p[0]+0.7152*p[1]+0.0722*p[2])/255;var out='#'+h(p[0])+h(p[1])+h(p[2])+(lum<0.5?'|d':'|l');if(out!==last){last=out;console.info('GaeaShell:theme:'+out)}}catch(e){}}function arm(){var o=new MutationObserver(probe);o.observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});probe()}if(document.head){arm()}else{document.addEventListener('DOMContentLoaded',arm)}})()"
// 上报消息前缀；消息体 = #rrggbb|d 或 #rrggbb|l
const THEME_PREFIX: string = 'GaeaShell:theme:'
// 页面 → 壳 的任务提醒桥（gaea-desktop client/mobile/shellBridge.ts）：消息体是一行 JSON。
// 页面只在壳里装这座桥，所以桌面浏览器 / 手机浏览器那边永远没有消息过来。
const BRIDGE_PREFIX: string = 'GaeaShell:b:'
// busy = 在跑的会话数；done = 一轮答完（ms = 这一轮跑了多久，-1 = 未知）；ask = 开始等审批 / 提问
interface BridgeMessage {
  t?: string
  n?: number
  id?: string
  title?: string
  ms?: number
}
// 页面可见性 / 网络事件探针：定排障用（「回前台页面是灰的」一类问题先看这几行）。字符串里不出现反斜杠。
// 开头的分号不能省：它接在主题上报那段（以 `})()` 结尾的表达式语句）后面，不加就是「拿探针
// 当参数去调用前一段的返回值」，抛 TypeError、探针一行都不出（2026-12-21 真机踩到）。
const PROBE_PREFIX: string = 'GaeaShell:x:'
const PROBE_SCRIPT: string = ";(function(){var say=function(t){console.info('GaeaShell:x:'+t)};document.addEventListener('visibilitychange',function(){say('vis '+document.visibilityState)});window.addEventListener('pagehide',function(){say('evt pagehide')});window.addEventListener('pageshow',function(e){say('evt pageshow '+(e.persisted?'persisted':'fresh'))});window.addEventListener('online',function(){say('net online')});window.addEventListener('offline',function(){say('net offline')})})()"
// 开机片溶入 / 揭幕时长，与网页模板的转场 600ms 对齐
const FILM_FADE_MS: number = 600
// 随包开机片的 rawfile 文件名。刻意不走字面量 $rawfile('boot-film.mp4')：编译器会
// 校验字面量指向的资源存在并报错，而这个文件是构建脚本从 boot\boot-film.mp4 拷进
// 来的生成件——绕过构建脚本直接手跑 hvigor 时它可能还没被拷出来，工程仍须能
// 构建（那时 GaeaFilm.bundled() 为 null，下面那一支根本不渲染，这个引用不会被求值）。
const FILM_RAWFILE: string = 'boot-film.mp4'
// 页面资源账本里的界面包（路径 + 查询串、解码后字节数）：局域网上据此把大包另存一份
const ASSET_LIST_SCRIPT: string = "JSON.stringify(performance.getEntriesByType('resource').filter(function(r){return r.name.indexOf('/plugins/??')>0&&r.name.indexOf('.map')<0}).map(function(r){var i=r.name.indexOf('/plugins/??');return {u:r.name.slice(i),s:r.decodedBodySize}}))"
// 页面加载完等一会儿再存界面包（先让首屏跑完）
const ASSET_SYNC_DELAY_MS: number = 2500
// 页面 → 壳的界面包指令前缀：GaeaShell:assets:list | clear（工具箱经 CDP 发 console.info）
const ASSET_PREFIX: string = 'GaeaShell:assets:'
// 随包字体从 rawfile 读进来的最长等待：读不出来（没带字体）照常起页面
const FONTS_WAIT_MS: number = 1500
// 首载完等一会儿再查壳更新（别跟首屏抢网络）；回前台重查的最短间隔
const UPDATE_CHECK_DELAY_MS: number = 3000
const UPDATE_RECHECK_MS: number = 30 * 60 * 1000
// 开机片三态：Playing 播放中 → Holding 播完了、停末帧等页面 → Gone 已揭幕
enum FilmStage {
  Playing = 0,
  Holding = 1,
  Gone = 2
}

// 系统栏一组配色（状态栏 / 导航条共用）
class BarsColors {
  bg: string = ''
  content: string = ''
}

@Entry
@Component
struct Index {
  // 首屏网页提交前盖一层「正在连接」；onPageBegin / 主文档出错即撤
  @State loading: boolean = true
  // Web 组件首绘底色：起步与 PWA 清单同源，页面就绪后跟随页面明暗（applyPageNavBar）
  @State webBg: string = THEME_COLOR
  controller: web_webview.WebviewController = new web_webview.WebviewController()
  private cfg: ShellConfig = new ShellConfig()
  private netConn: connection.NetConnection | null = null
  private attached: boolean = false
  private currentUrl: string = ''
  private probeSeq: number = 0
  private reprobeTimer: number = -1
  // 开机片：随包才有（GaeaFilm.bundled()）；pageSettled = 首载有结果（加载完或出错）
  @State filmStage: FilmStage = FilmStage.Gone
  // 遮罩不透明度：起步就是 1——片底从冷开第一帧起常驻不透明，底下网页的残影
  // 不会透出来；只有揭幕时才淡到 0。视频本体另由 videoOpacity 在 onStart 淡入
  @State filmOpacity: number = 1
  @State videoOpacity: number = 0
  private film: FilmInfo | null = null
  private pageSettled: boolean = false
  private filmEnded: boolean = false
  private revealTimer: number = -1
  // 内外网热切的那次载入还没出结果（出结果即清网页历史）
  private hotSwitch: boolean = false
  // 开机片播着时记下的页面系统栏配色（揭幕时再上）
  private pendingBars: BarsColors | null = null
  // 界面包本地副本（应用沙箱），见 GaeaAssets
  private assets: GaeaAssets | null = null
  // 随包字体的字节内容（key = kai / song …），页面经拦截入口取用
  private fontBytes: Map<string, Uint8Array> = new Map<string, Uint8Array>()
  // 字体读进来了（或等不到）才起页面：拦截入口要能第一时间供给
  private fontsReady: Promise<void> = Promise.resolve()
  // 壳更新卡（见 GaeaUpdater）：宿主公布了更高的 versionCode 且带发布清单时挂上；
  // 「稍后」只管本次运行（同一版本号不再挂，冷开或换版本才会再出）
  @State update: ShellUpdate | null = null
  @State updateBusy: boolean = false
  private updateCheckedAt: number = 0
  private updateDismissed: number = 0
  // 回前台时 EntryAbility 记一笔（AppStorage），这里据此节流重查
  @StorageLink('gaeaForegroundTick') @Watch('onForegroundTick') foregroundTick: number = 0
  // 点通知回来要打开的会话（EntryAbility 记进 AppStorage；页面就绪后交给网页）
  @StorageLink('gaeaOpenSession') openSession: string = ''
  @StorageLink('gaeaOpenTick') @Watch('onOpenTick') openTick: number = 0
  // 主文档加载失败（宿主休眠 / 断网 / 基底换了）：盖一张「连不上 Gaea」卡给重试，
  // 而不是把内核的错误页直接怼在脸上
  @State unreachable: boolean = false
  @State unreachableDetail: string = ''

  aboutToAppear(): void {
    this.film = GaeaFilm.bundled()
    if (this.film !== null) {
      this.filmStage = FilmStage.Playing
    }
    const host = this.getUIContext().getHostContext()
    if (host !== undefined) {
      this.assets = GaeaAssets.open((host as common.UIAbilityContext).filesDir)
      // 网页里的下载由壳接管（绘梦存图 / 文档成稿）
      GaeaDownloads.install(host as common.UIAbilityContext)
    }
    this.fontsReady = this.loadShellFonts(host === undefined ? null : host as common.UIAbilityContext)
    this.applyBase()
    const conn: connection.NetConnection = connection.createNetConnection()
    this.netConn = conn
    // 进出 Wi-Fi 各对应一种事件：netAvailable 只报「有网来」，离开 Wi-Fi 回落
    // 流量是 netLost——两种都监听才做得到内外网热切。
    conn.on('netAvailable', () => {
      this.scheduleReprobe()
    })
    conn.on('netLost', () => {
      this.scheduleReprobe()
    })
    conn.register(() => {
    })
  }

  aboutToDisappear(): void {
    this.cancelReprobe()
    if (this.revealTimer !== -1) {
      clearTimeout(this.revealTimer)
      this.revealTimer = -1
    }
    const conn = this.netConn
    if (conn !== null) {
      conn.unregister(() => {
      })
    }
  }

  onBackPress(): boolean {
    // 网页历史可后退则后退（不退出壳）；到头了走系统默认（退到后台）。每次都落一行
    // 取证：返回键「没反应 / 直接退后台」时先看 accessBackward 与壳侧历史条数对不对得上
    // 网页里的 history.length。已知机制（2026-12-20 真机钉死）：页面自加载以来没收到过
    // 真实触摸时，accessBackward 对 pushState 压出来的历史一律 false（JS 点击不算触摸），
    // 所以自动化测返回键前必须先真实点一下页面；真实使用不受影响。
    try {
      const canBack: boolean = this.controller.accessBackward()
      let detail: string = ' entries=?'
      try {
        const entries = this.controller.getBackForwardEntries()
        detail = ` entries=${entries.size} index=${entries.currentIndex}`
      } catch (e) {
        // 取不到条数不影响后退
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'back press: accessBackward=%{public}s%{public}s', String(canBack), detail)
      if (canBack) {
        this.controller.backward()
        return true
      }
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'back press failed: %{public}s', JSON.stringify(e))
    }
    return false
  }

  private cancelReprobe(): void {
    if (this.reprobeTimer !== -1) {
      clearTimeout(this.reprobeTimer)
      this.reprobeTimer = -1
    }
  }

  private scheduleReprobe(): void {
    this.cancelReprobe()
    this.reprobeTimer = setTimeout(() => {
      this.reprobeTimer = -1
      this.applyBase()
    }, REPROBE_DELAY_MS)
  }

  private applyBase(): void {
    // 只认最后一次探测的结果：重探测叠在一起时，晚到的旧结果不许覆盖新的
    const seq: number = ++this.probeSeq
    this.fontsReady.then((): Promise<GaeaBase> => GaeaNet.pickBase(this.cfg)).then((base: GaeaBase) => {
      if (seq !== this.probeSeq) {
        return
      }
      if (base.url === this.currentUrl) {
        // 基底没变但上一载是失败的（点了重试 / 网络回来了）：同一地址再载一次
        if (this.unreachable) {
          this.loading = true
          this.open(base.url)
        }
        return
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'base -> %{public}s %{public}s', base.kind, base.url)
      // 已经载过页面再换基址 = 内外网热切：这次载入在历史栈上叠一条新记录，旧基址那条
      // 页面留着的话，返回键会退回它（那时多半已不可达）。载完即清（见 settlePage）
      if (this.currentUrl !== '') {
        this.hotSwitch = true
        // 热切载入期间挂壳自己的「正在连接 Gaea…」：宿主裸加载页（HARNESS · Loading
        // plugins…）要出几十秒（隧道冷载约 48 秒），不该让它顶在前面
        this.loading = true
      }
      this.currentUrl = base.url
      this.open(base.url)
    })
  }

  // 壳更新：查当前基底上的版本清单，比已装包新就挂更新卡。首载完查一次，回前台
  // 按间隔重查；查不到（没新版本 / 宿主不可达 / 清单没带发布地址）什么都不显示。
  private checkForUpdate(reason: string): void {
    if (!this.pageSettled || this.currentUrl === '') {
      // 页面还没起来：首载完那次会查
      return
    }
    const now: number = Date.now()
    if (reason === 'foreground' && this.updateCheckedAt !== 0 && now - this.updateCheckedAt < UPDATE_RECHECK_MS) {
      return
    }
    this.updateCheckedAt = now
    const base: string = this.currentUrl
    GaeaUpdater.check(base, GaeaUpdater.installedVersionCode()).then((found: ShellUpdate | null) => {
      // 查的这会儿换了基址、已经挂着卡、或者这一版被「稍后」过：不动
      if (found === null || base !== this.currentUrl || this.update !== null || found.versionCode === this.updateDismissed) {
        return
      }
      this.update = found
    })
  }

  private onForegroundTick(): void {
    this.checkForUpdate('foreground')
  }

  private onOpenTick(): void {
    this.deliverOpenRequest()
  }

  // 点通知回来要打开的会话：页面就绪后才交得出（冷开时页面要好几秒才起来）
  private deliverOpenRequest(): void {
    if (!this.pageSettled || !this.attached || this.openSession === '') {
      return
    }
    const sessionId: string = this.openSession
    this.openSession = ''
    const script: string = 'window.__gaeaShell&&window.__gaeaShell.emit({t:"open",sessionId:' + JSON.stringify(sessionId) + '})'
    this.controller.runJavaScript(script).then((): void => {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'open request handed to the page')
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'open request not delivered: %{public}s', err.message)
    })
  }

  // 桥消息（通知 / 长时任务）的来源校验。这版 SDK 的 ConsoleMessage 拿不到框架信息
  // （只有 getMessage / getSourceId / getLineNumber / getMessageLevel），能用的最近
  // 信号是 sourceId——发出这条消息的脚本的源文件地址。站外页 / 跨源 iframe 里的脚本
  // 报上来的 sourceId 指向别处，一律不认；文档一开始注入的脚本与 CDP（工具箱）发的
  // console 调用没有源文件地址（空 / about:blank），放行。自家页面自己的脚本借桥发令
  // 壳侧挡不住（那属于页面消毒的范畴），这层门挡的是「站外脚本借桥发令」。
  // 待真机验：注入脚本与 bundle 里 shellBridge 的消息，sourceId 在真机上的实际取值。
  private trustedConsoleSource(sourceId: string): boolean {
    if (sourceId === '' || sourceId === 'about:blank') {
      return true
    }
    return this.cfg.isKnownBase(sourceId)
  }

  // 网页 → 壳 的任务提醒桥（见 BRIDGE_PREFIX）
  private onBridgeMessage(body: string): void {
    let message: BridgeMessage
    try {
      message = JSON.parse(body) as BridgeMessage
    } catch (e) {
      return
    }
    const host = this.getUIContext().getHostContext()
    if (host === undefined) {
      return
    }
    if (message.t === 'busy' && typeof message.n === 'number') {
      GaeaNotify.setBusy(message.n)
      return
    }
    if ((message.t === 'done' || message.t === 'ask') && typeof message.id === 'string' && message.id !== '') {
      const title: string = typeof message.title === 'string' ? message.title : ''
      const turnMs: number = typeof message.ms === 'number' ? message.ms : -1
      GaeaNotify.event(host as common.UIAbilityContext, message.t, message.id, title, turnMs)
    }
  }

  // 「连不上 Gaea」卡上的重试：重探基底并重载（同一基底也重载，所以先清 currentUrl）
  private retryLoad(): void {
    this.unreachable = false
    this.loading = true
    this.currentUrl = ''
    this.applyBase()
  }

  // 站外地址：http(s) 且不是我们自己的三个基底
  private isExternal(url: string): boolean {
    return (url.indexOf('http://') === 0 || url.indexOf('https://') === 0) && !this.cfg.isKnownBase(url)
  }

  // 外链交给系统浏览器：壳里只有 Gaea 一个视图，不让别的网站把它顶掉
  private openInSystemBrowser(url: string): void {
    const host = this.getUIContext().getHostContext()
    if (host === undefined) {
      return
    }
    (host as common.UIAbilityContext).openLink(url, { appLinkingOnly: false } as OpenLinkOptions).then((): void => {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'external link opened in the system browser: %{public}s', url)
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'external link not opened: %{public}d %{public}s', err.code, err.message)
    })
  }

  // 新窗口（target=_blank / window.open）：壳不开第二个窗口——这版 SDK 的 ControllerHandler
  // 只有 setWebController，不绑控制器弹窗就不会被创建。站外地址交给系统浏览器，站内的在
  // 当前视图里打开。依赖弹窗回传的网页流程（OAuth 弹窗登录）在壳里因此不成立：账号登录在
  // 桌面端做。
  private onNewWindow(event: OnWindowNewEvent): void {
    const url: string = event.targetUrl
    if (this.isExternal(url)) {
      this.openInSystemBrowser(url)
      return
    }
    if (url !== '' && url !== 'about:blank') {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'in-app window opened in place: %{public}s', url)
      this.controller.loadUrl(url)
    }
  }

  // 当前视图里的整页站外跳转（不带 target=_blank 的外链）同样交给系统浏览器。
  // 重定向不拦——登录回跳一类流程靠它走完
  private interceptLoad(event: OnLoadInterceptEvent): boolean {
    try {
      const request: WebResourceRequest = event.data
      if (request.isMainFrame() && !request.isRedirect() && this.isExternal(request.getRequestUrl())) {
        this.openInSystemBrowser(request.getRequestUrl())
        return true
      }
    } catch (e) {
      // 判不了就照常加载
    }
    return false
  }

  private dismissUpdate(): void {
    const update: ShellUpdate | null = this.update
    if (update === null) {
      return
    }
    hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update card dismissed (version %{public}d)', update.versionCode)
    this.updateDismissed = update.versionCode
    this.update = null
  }

  private installUpdate(): void {
    // 拉起应用市场的指定设备发布安装流程；应用市场在前面装（同签名高版本=覆盖安装，
    // 壳的数据与配对都保留），装完壳会被系统重启
    const update: ShellUpdate | null = this.update
    const host = this.getUIContext().getHostContext()
    if (update === null || host === undefined || this.updateBusy) {
      return
    }
    this.updateBusy = true
    GaeaUpdater.openInstaller(host as common.UIAbilityContext, update.manifest).then((): void => {
      this.updateBusy = false
    }).catch((err: BusinessError) => {
      // 没有能接这个链接的应用市场（16000001 / 16000019）：卡留着，再点还能试
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'shell update: the store did not open: %{public}d %{public}s', err.code, err.message)
      this.updateBusy = false
    })
  }

  private loadShellFonts(host: common.UIAbilityContext | null): Promise<void> {
    // 随包字体逐个读进内存（几个 MB）；读不到的那个记一行就算了，页面会用系统字体兜底。
    // 整体有时限：rawfile 读取卡住也不许挡着起页面。
    if (host === null) {
      return Promise.resolve()
    }
    const loads: Array<Promise<void>> = GaeaAssets.FONT_KEYS.map((key: string): Promise<void> => {
      return host.resourceManager.getRawFileContent(`fonts/${key}.woff2`).then((bytes: Uint8Array): void => {
        this.fontBytes.set(key, bytes)
        hilog.info(LOG_DOMAIN, LOG_TAG, 'bundled font %{public}s (%{public}d bytes)', key, bytes.byteLength)
      }).catch((err: BusinessError): void => {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'bundled font %{public}s is not in the package', key)
      })
    })
    const timeout: Promise<void> = new Promise<void>((resolve: () => void) => {
      setTimeout(() => {
        resolve()
      }, FONTS_WAIT_MS)
    })
    return Promise.race([Promise.all(loads).then((): void => {
    }), timeout])
  }

  private interceptRequest(event: OnInterceptRequestEvent): WebResourceResponse | null {
    // 回 null = 照常走网络
    try {
      const url: string = event.request.getRequestUrl()
      // ① 随包字体：页面请求 ${基底}/__gaea_fonts/<key>.woff2，直接从内存里的 rawfile 内容供给
      //（键不带扩展名——FONT_KEYS 是 kai / song）
      const fontAt: number = url.indexOf(FONT_MARK)
      if (fontAt > 0 && this.cfg.isKnownBase(url)) {
        let fontKey: string = url.slice(fontAt + FONT_MARK.length)
        const dot: number = fontKey.indexOf('.')
        if (dot > 0) {
          fontKey = fontKey.slice(0, dot)
        }
        const bytes: Uint8Array | undefined = this.fontBytes.get(fontKey)
        return bytes === undefined ? null : GaeaAssets.fontResponse(bytes)
      }
      // ② 界面包：只在走外网（直连或隧道）时接管；局域网那一路照旧走网络与 ArkWeb 缓存
      const assets: GaeaAssets | null = this.assets
      if (assets === null || this.currentUrl === this.cfg.lanBaseUrl || !GaeaAssets.isCombo(url)) {
        return null
      }
      const ref: string = GaeaAssets.refOf(url)
      // 带着绕缓存请求头的请求（DevTools 重载）：放行到网络拿新内容，并丢掉本地副本——
      // 下次在局域网上重新存。否则「同一地址、内容已变」的更新（宿主没重算版本号）会被
      // 本地副本一直挡着。
      for (const header of event.request.getRequestHeader()) {
        const name: string = header.headerKey.toLowerCase()
        const value: string = header.headerValue.toLowerCase()
        const bypass: boolean = (name === 'cache-control' && (value.indexOf('no-cache') >= 0 || value.indexOf('max-age=0') >= 0)) ||
          (name === 'pragma' && value.indexOf('no-cache') >= 0)
        if (bypass) {
          assets.forget(ref)
          hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: %{public}s asked past the cache, local copy dropped', GaeaAssets.label(ref))
          return null
        }
      }
      return assets.response(ref)
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'intercept failed: %{public}s', JSON.stringify(e))
      return null
    }
  }

  private scheduleAssetSync(): void {
    // 只在局域网上存：外网那份等它自己从网络下（隧道下另下一遍不划算）
    if (this.assets === null || this.currentUrl !== this.cfg.lanBaseUrl) {
      return
    }
    const base: string = this.currentUrl
    setTimeout(() => {
      this.syncAssets(base)
    }, ASSET_SYNC_DELAY_MS)
  }

  private syncAssets(base: string): void {
    const assets: GaeaAssets | null = this.assets
    if (assets === null || base !== this.currentUrl) {
      return
    }
    this.controller.runJavaScript(ASSET_LIST_SCRIPT).then((raw: string) => {
      const refs: Array<AssetRef> = []
      // runJavaScript 回来的是结果值的 JSON 序列化：脚本本身返回字符串，所以要解两层
      // （2026-12-20 真机：只解一层得到的是字符串，被当成「账本里没有包」静默跳过）
      let parsed: Array<AssetRef> | string = JSON.parse(raw) as Array<AssetRef> | string
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed) as Array<AssetRef>
      }
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item !== null && item !== undefined && typeof item.u === 'string' && typeof item.s === 'number' &&
            GaeaAssets.isCombo(item.u) && item.u.length < 4096 && item.s > 0) {
            refs.push({ u: item.u, s: item.s } as AssetRef)
          }
        }
      }
      if (refs.length === 0) {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: the page ledger reports no combo scripts')
        return
      }
      return assets.sync(refs, base).then((saved: number) => {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: sync done, %{public}d new (%{public}s)', saved, assets.describe())
      })
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: sync skipped: %{public}s', err.message)
    })
  }

  private open(url: string): void {
    // 首载与热切同一入口。controller 未挂载时 loadUrl 会抛——此时 URL 已记在
    // currentUrl，由 onControllerAttached 补载。
    if (!this.attached) {
      return
    }
    try {
      this.controller.loadUrl(url)
    } catch (e) {
      hilog.error(LOG_DOMAIN, LOG_TAG, 'loadUrl failed: %{public}s', url)
    }
  }

  private settlePage(failed: boolean): void {
    this.clearHistoryAfterHotSwitch()
    if (failed) {
      // 失败的那一载：开机片不必再等（露出「连不上」卡）；要打开的会话留着，等下一载成功再交。
      // 「连不上」卡是浅色的：系统栏按浅色上（片还没揭完就先记着，揭幕时再上）
      this.pageSettled = true
      this.setNavBar(NAV_PAGE_LIGHT_BG, NAV_PAGE_LIGHT_CONTENT)
      if (this.filmEnded) {
        this.reveal('page failed')
      }
      return
    }
    this.unreachable = false
    this.scheduleAssetSync()
    // 网页已经能收消息了：把攒着的「打开这个会话」交出去（点通知回来 / 冷开时带来的）
    this.deliverOpenRequest()
    this.applyPageNavBar()
    if (!this.pageSettled) {
      this.pageSettled = true
      // 本地通知要用户在系统弹窗里点一次「允许」：首次页面就绪时问一次（见 GaeaNotify）
      const host = this.getUIContext().getHostContext()
      if (host !== undefined) {
        GaeaNotify.requestOnce(host as common.UIAbilityContext)
      }
      setTimeout(() => {
        this.checkForUpdate('page loaded')
      }, UPDATE_CHECK_DELAY_MS)
      if (this.filmEnded) {
        this.reveal('page loaded')
      }
    }
  }

  private clearHistoryAfterHotSwitch(): void {
    // 热切那次载入有结果（加载完或出错）后清网页历史：旧基址的页面不再留在返回栈上
    if (!this.hotSwitch) {
      return
    }
    this.hotSwitch = false
    this.loading = false
    try {
      this.controller.clearHistory()
      hilog.info(LOG_DOMAIN, LOG_TAG, 'history cleared after hot switch')
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'clearHistory failed: %{public}s', JSON.stringify(e))
    }
  }

  private applyPageNavBar(): void {
    // 页面就绪后导航条跟随页面明暗（冷开时 EntryAbility 已把它压成片底的近黑）。
    // 暗色页的判定是 body 上的 data-ds-dark-theme；探不到就保持开机时的近黑。
    this.controller.runJavaScript(PAGE_DARK_SCRIPT).then((v: string) => {
      // 出错页的 body 没有暗色标记，按浅色处理（ArkWeb 错误页本身就是浅色的）
      const dark: boolean = v.indexOf('true') >= 0
      const bg: string = dark ? NAV_PAGE_DARK_BG : NAV_PAGE_LIGHT_BG
      const content: string = dark ? NAV_PAGE_DARK_CONTENT : NAV_PAGE_LIGHT_CONTENT
      hilog.info(LOG_DOMAIN, LOG_TAG, 'page nav bar -> %{public}s', dark ? 'dark' : 'light')
      this.setNavBar(bg, content)
      // Web 组件首绘底色同步跟页面明暗：之后内外网热切重载时，新页面画出来之前
      // 不会闪一下与页面相反的底色
      this.webBg = bg
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'page theme probe failed: %{public}s', err.message)
    })
  }

  private setNavBar(bg: string, content: string): void {
    // 开机片还在播就先记账：页面加载完时片子往往才播到一半，这会儿就换成页面的浅色，
    // 暗色片底下面会挂一条白条（2026-12-20 真机：末段帧导航条均色 228）。揭幕时再上。
    if (this.filmStage !== FilmStage.Gone) {
      this.pendingBars = { bg: bg, content: content }
      return
    }
    this.paintSystemBars(bg, content)
  }

  private paintSystemBars(bg: string, content: string): void {
    const host = this.getUIContext().getHostContext()
    if (host === undefined) {
      return
    }
    window.getLastWindow(host as common.UIAbilityContext).then((win: window.Window) => {
      // 状态栏与导航条同底同字色。状态栏区域盖不到网页，露出的是窗口底色——一并同步，
      // 夜墨阅读时上下才不会各留一条白边
      win.setWindowSystemBarProperties({
        statusBarColor: bg,
        statusBarContentColor: content,
        navigationBarColor: bg,
        navigationBarContentColor: content
      }).catch((err: BusinessError) => {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'setWindowSystemBarProperties failed: %{public}s', err.message)
      })
      win.setWindowBackgroundColor(bg)
      this.webBg = bg
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'getLastWindow failed: %{public}s', err.message)
    })
  }

  private onPageConsole(event: OnConsoleEvent): boolean {
    // 页面主题色上报（见 THEME_REPORT_SCRIPT）：状态栏 / 导航条跟随。回 true = 不再进 hilog
    const message: string = event.message.getMessage()
    if (message.startsWith(BRIDGE_PREFIX)) {
      // 桥消息驱动通知与长时任务，只信自家基底上的脚本发来的（见 trustedConsoleSource）
      if (this.trustedConsoleSource(event.message.getSourceId())) {
        this.onBridgeMessage(message.slice(BRIDGE_PREFIX.length))
      } else {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'bridge message from a foreign source dropped: %{public}s', event.message.getSourceId())
      }
      return true
    }
    if (message.startsWith(PROBE_PREFIX)) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'page %{public}s', message.slice(PROBE_PREFIX.length))
      return true
    }
    if (message.startsWith(ASSET_PREFIX)) {
      // 界面包副本的查看 / 清空（工具箱经 CDP 发 console.info；清了之后外网启动重新从网络取）
      const assets: GaeaAssets | null = this.assets
      if (assets !== null) {
        const before: string = assets.describe()
        if (message.slice(ASSET_PREFIX.length) === 'clear') {
          hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: cleared %{public}d (%{public}s before)', assets.clear(), before)
        } else {
          hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: %{public}s', before)
        }
      }
      return true
    }
    if (!message.startsWith(THEME_PREFIX)) {
      return false
    }
    const body: string = message.slice(THEME_PREFIX.length)
    const bar: number = body.indexOf('|')
    if (bar !== 7 || !body.startsWith('#')) {
      return true
    }
    const bg: string = body.slice(0, bar)
    const dark: boolean = body.slice(bar + 1) === 'd'
    hilog.info(LOG_DOMAIN, LOG_TAG, 'page theme-color -> %{public}s %{public}s', dark ? 'dark' : 'light', bg)
    this.setNavBar(bg, dark ? NAV_PAGE_DARK_CONTENT : NAV_PAGE_LIGHT_CONTENT)
    return true
  }

  private onFilmEnded(): void {
    this.filmEnded = true
    if (this.pageSettled) {
      this.reveal('film ended')
    } else {
      // 片子播完了页面还没好（隧道首载要几十秒）：停住末帧等，角上给个进度
      this.filmStage = FilmStage.Holding
    }
  }

  private reveal(reason: string): void {
    // 揭幕只做一次：淡出后把开机片整层摘掉（点一下 = 立即揭幕）
    if (this.filmStage === FilmStage.Gone || this.revealTimer !== -1) {
      return
    }
    hilog.info(LOG_DOMAIN, LOG_TAG, 'boot film reveal: %{public}s (page settled=%{public}s)', reason, this.pageSettled)
    this.getUIContext().animateTo({ duration: FILM_FADE_MS, curve: Curve.EaseIn }, () => {
      this.filmOpacity = 0
    })
    this.revealTimer = setTimeout(() => {
      this.revealTimer = -1
      this.filmStage = FilmStage.Gone
      // 片子播着的时候记下的页面主题，现在才上
      const pending: BarsColors | null = this.pendingBars
      this.pendingBars = null
      if (pending !== null) {
        this.paintSystemBars(pending.bg, pending.content)
      }
    }, FILM_FADE_MS + 40)
  }

  private splashSuppressScripts(): Array<ScriptItem> {
    // 壳自己播开机片，网页那套在壳里就不该再播：文档一开始加载就把 dsh-boot-suite
    // 首屏兜底脚本要读的两个「已播」标记写进存储（session 模式看 sessionStorage
    // 的 :shown，daily 模式看 localStorage 的 :day），它随后读到即整体跳过。这样
    // 片子在壳里永远不上网络（媒体分段请求不走磁盘缓存），也不依赖宿主那道 UA 门
    // 是否已生效（那道门管的是手机浏览器 / PWA）。只认壳自己的三个基底地址；规则
    // 给全通配。
    const origins: Array<string> = this.cfg.origins().map((base: string): string => "o==='" + base + "'")
    const script: string = "(function(){var o=location.origin;if(" + origins.join('||') + "){try{localStorage.setItem('dsh-startup-screen:day',new Date().toISOString().slice(0,10));sessionStorage.setItem('dsh-startup-screen:shown','1')}catch(e){}" + THEME_REPORT_SCRIPT + PROBE_SCRIPT + "}})()"
    // 两段（禁播 + 主题色上报）合成一条：同一条通配规则下只挂一个 ScriptItem
    // （2026-12-20 真机：拆成两条时第二条不上报）
    const item: ScriptItem = { script: script, scriptRules: ['*'] }
    const list: Array<ScriptItem> = [item]
    return list
  }

  build() {
    // 顶对齐只为壳更新卡：其余子组件都是满幅的，对齐方式对它们没有影响
    Stack({ alignContent: Alignment.Top }) {
      Web({ src: '', controller: this.controller })
        .domStorageAccess(true)
        .javaScriptAccess(true)
        .javaScriptOnDocumentStart(this.splashSuppressScripts())
        .multiWindowAccess(true)
        .onWindowNew((event: OnWindowNewEvent) => {
          this.onNewWindow(event)
        })
        .onLoadIntercept((event: OnLoadInterceptEvent): boolean => this.interceptLoad(event))
        .onInterceptRequest((event: OnInterceptRequestEvent): WebResourceResponse | null => this.interceptRequest(event))
        .onConsole((event: OnConsoleEvent) => this.onPageConsole(event))
        .zoomAccess(false)
        .onlineImageAccess(true)
        .databaseAccess(true)
        .mediaPlayGestureAccess(true)
        .backgroundColor(this.webBg)
        .width('100%')
        .height('100%')
        .onControllerAttached(() => {
          // 先改 UA、再首载：壳身份后缀对 controller 发起的每一次导航都生效
          const baseUa: string = this.controller.getUserAgent()
          hilog.info(LOG_DOMAIN, LOG_TAG, 'webview default ua %{public}s', baseUa)
          this.controller.setCustomUserAgent(baseUa + UA_SUFFIX)
          this.attached = true
          if (this.currentUrl !== '') {
            this.open(this.currentUrl)
          }
        })
        .onPageBegin(() => {
          // 新的一载开始：上一载的失败态作废（重试 / 网络回来后的重载都从这里翻篇）
          this.unreachable = false
          // 网页自己接管画面，撤遮罩；热切载入除外（等到有结果，见 clearHistoryAfterHotSwitch）
          if (!this.hotSwitch) {
            this.loading = false
          }
        })
        .onPageEnd(() => {
          // 主文档加载失败时 onErrorReceive 之后 onPageEnd 照样会触发（错误页也算一次
          // 「加载结束」）：失败态还在就按失败收尾，别把它当成功清掉——否则屏幕上只剩
          // 一片空白，没有「连不上」卡（2026-12-22 飞行模式冷开踩到）
          this.settlePage(this.unreachable)
          this.controller.runJavaScript(DIAG_SCRIPT).then((env: string) => {
            hilog.info(LOG_DOMAIN, LOG_TAG, 'page env %{public}s', env)
          }).catch((err: BusinessError) => {
            hilog.warn(LOG_DOMAIN, LOG_TAG, 'page env failed: %{public}s', err.message)
          })
        })
        .onErrorReceive((event: OnErrorReceiveEvent) => {
          // 主文档加载失败：撤遮罩、盖「连不上」卡（内核的错误页压在卡底下）；开机片也不必再等。
          // SDK 文档明说这个回调对子资源（图片 / XHR）的错误同样触发——收尾只认主框架：
          // 子资源失败不许提前立 pageSettled，否则首载成功的通知授权弹窗与壳更新首查被跳过、
          // 开机片提前揭幕
          hilog.warn(LOG_DOMAIN, LOG_TAG, 'page error %{public}d %{public}s: %{public}s', event.error.getErrorCode(), event.error.getErrorInfo(), event.request.getRequestUrl())
          if (!event.request.isMainFrame()) {
            return
          }
          this.loading = false
          this.unreachable = true
          this.unreachableDetail = '错误 ' + event.error.getErrorCode().toString() + ' · ' + this.currentUrl
          this.settlePage(true)
        })
        .onShowFileSelector((event: OnShowFileSelectorEvent) => {
          // 返回 false = 走系统文件选择面板
          return false
        })
        .onPermissionRequest((event: OnPermissionRequestEvent) => {
          // 网页要相机/麦克风：先确保系统权限到手（已授权则即刻返回、不弹窗），
          // 再把放行的那部分回授网页，其余拒绝
          const host = this.getUIContext().getHostContext()
          if (host === undefined) {
            event.request.deny()
            return
          }
          GaeaPerm.request(host as common.UIAbilityContext, event.request.getAccessibleResource()).then((granted: string[]) => {
            if (granted.length > 0) {
              event.request.grant(granted)
            } else {
              event.request.deny()
            }
          })
        })
      if (this.loading) {
        Column({ space: 12 }) {
          LoadingProgress().width(48).height(48).color('#cccccc')
          Text('正在连接 Gaea…').fontSize(14).fontColor('#cccccc')
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .backgroundColor(BOOT_BG)
      }
      if (this.update !== null) {
        // 壳更新卡：盖在页面顶部，只占自己那一块（卡以外的触摸照常落到页面）；
        // 半透明深底浅字，明暗两种页面底色上都读得清
        Row({ space: 8 }) {
          Text('Gaea 壳 ' + this.update.versionName + ' 可更新')
            .fontSize(13)
            .fontColor('#f2f2f2')
            .layoutWeight(1)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
          Button('稍后')
            .height(30)
            .fontSize(13)
            .fontColor('#d0d0d0')
            .backgroundColor(Color.Transparent)
            .onClick(() => {
              this.dismissUpdate()
            })
          Button(this.updateBusy ? '正在打开…' : '更新')
            .height(30)
            .fontSize(13)
            .enabled(!this.updateBusy)
            .onClick(() => {
              this.installUpdate()
            })
        }
        .width('92%')
        .padding({ left: 14, right: 6, top: 6, bottom: 6 })
        .borderRadius(14)
        .backgroundColor('#d91f1f26')
        .alignItems(VerticalAlign.Center)
        .margin({ top: 6 })
      }
      if (this.unreachable) {
        // 「连不上 Gaea」卡：只占自己那一块（卡以外的触摸落到底下压着的内核错误页）。
        // 浅底深字——内核错误页本身就是浅色的
        Column({ space: 10 }) {
          Text('连不上 Gaea').fontSize(18).fontWeight(FontWeight.Medium).fontColor('#1f1f1f')
          Text('开发机可能休眠或断网了，换到能连上的网络后再试。')
            .fontSize(13)
            .fontColor('#5c5c5c')
            .textAlign(TextAlign.Center)
          Text(this.unreachableDetail)
            .fontSize(11)
            .fontColor('#8a8a8a')
            .maxLines(2)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
          Button('重试')
            .height(38)
            .fontSize(14)
            .onClick(() => {
              this.retryLoad()
            })
        }
        .width('84%')
        .padding({ left: 22, right: 22, top: 20, bottom: 20 })
        .borderRadius(20)
        .backgroundColor('#ffffff')
        .alignItems(HorizontalAlign.Center)
        .margin({ top: 140 })
      }
      if (this.filmStage !== FilmStage.Gone) {
        // 壳自己的开机片：手机专属竖屏片全屏铺满（Cover——屏幕约 9:19.4，9:16 的
        // 片子左右各裁一点，构图时已留安全边），片底近黑、遮罩同色，冷开没有浅色
        // 闪屏也不显黑边。只在包里带了片子时才进这一支；播完后组件留在树上，停的是末帧。
        Stack({ alignContent: Alignment.Bottom }) {
          Video({ src: $rawfile(FILM_RAWFILE) })
            .width('100%')
            .height('100%')
            .objectFit(ImageFit.Cover)
            .opacity(this.videoOpacity)
            .autoPlay(true)
            .controls(false)
            .loop(false)
            .onStart(() => {
              hilog.info(LOG_DOMAIN, LOG_TAG, 'boot film start: rev %{public}s', this.film === null ? '' : this.film.rev)
              this.getUIContext().animateTo({ duration: FILM_FADE_MS, curve: Curve.EaseOut }, () => {
                this.videoOpacity = 1
              })
            })
            .onFinish(() => {
              this.onFilmEnded()
            })
            .onError(() => {
              hilog.warn(LOG_DOMAIN, LOG_TAG, 'boot film failed to play, revealing the page')
              this.reveal('film error')
            })
          if (this.filmStage === FilmStage.Holding) {
            Column({ space: 10 }) {
              LoadingProgress().width(36).height(36).color('#cccccc')
              Text('正在连接 Gaea…').fontSize(13).fontColor('#cccccc')
            }
            .margin({ bottom: 120 })
          }
        }
        .width('100%')
        .height('100%')
        .backgroundColor(BOOT_BG)
        .opacity(this.filmOpacity)
        .onClick(() => {
          this.reveal('tapped')
        })
      }
    }
    .width('100%')
    .height('100%')
  }
}
