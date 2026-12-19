import web_webview from '@ohos.web.webview'
import connection from '@ohos.net.connection'
import hilog from '@ohos.hilog'
import common from '@ohos.app.ability.common'
import { BusinessError } from '@kit.BasicServicesKit'
import { GaeaBase, GaeaNet, LOG_DOMAIN, LOG_TAG, ShellConfig } from '../common/GaeaNet'
import { GaeaUpdater } from '../common/GaeaUpdater'
import { GaeaPerm } from '../common/GaeaPerm'
import { FilmInfo, GaeaFilm } from '../common/GaeaFilm'

// Gaea 手机壳主页面：ArkUI Web 组件加载 Gaea。返回键走网页历史；网络
// 变化时重探测内外网并热切。冷开先播壳自己的开机片（随包，不走网络），
// 页面首载有结果且片子播完才淡出揭幕。
//
// 安全区：不扩展。Gaea 前端不处理 safe-area-inset（2026-12-19 实测两份样式表
// 零命中、viewport 无 viewport-fit=cover），沉浸到状态栏/导航条底下会把顶栏和
// 输入框压住。Web 排在系统安全区内，键盘避让走 ArkUI 默认路径（整页 Web 上抬
// 必越顶 → 压缩高度，布局视口随之缩到键盘上方）。

// 壳身份后缀，接在 ArkWeb 默认 UA 之后。默认 UA 已含 OpenHarmony——宿主的手机
// UA 门据此禁播开机动画，后缀只让壳在日志里可辨认。
const UA_SUFFIX: string = ' GaeaShell/1.0'
// 网络切换瞬间会连发事件，等栈稳一下再探
const REPROBE_DELAY_MS: number = 1000
// 启动遮罩底色，与页面底色、PWA 清单 background_color 同源
const THEME_COLOR: string = '#f4f0f0'
// 页面加载完落一行壳内真实环境：布局或开机动画不对时先看这一行
const DIAG_SCRIPT: string = "JSON.stringify({ua:navigator.userAgent,w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,viewport:(document.querySelector('meta[name=viewport]')||{}).content})"
// 开机片溶入 / 揭幕时长，与网页模板的转场 600ms 对齐
const FILM_FADE_MS: number = 600
// 随包开机片的 rawfile 文件名。刻意不走字面量 $rawfile('boot-film.mp4')：编译器会
// 校验字面量指向的资源存在并报错，而这个文件是构建脚本按宿主当前模板生成的——
// 宿主没有可随包的片子时它就不存在，工程仍须能构建（那时 GaeaFilm.bundled()
// 为 null，下面那一支根本不渲染，这个引用不会被求值）。
const FILM_RAWFILE: string = 'boot-film.mp4'
// 开机片三态：Playing 播放中 → Holding 播完了、停末帧等页面 → Gone 已揭幕
enum FilmStage {
  Playing = 0,
  Holding = 1,
  Gone = 2
}

@Entry
@Component
struct Index {
  // 首屏网页提交前盖一层「正在连接」；onPageBegin / 主文档出错即撤
  @State loading: boolean = true
  controller: web_webview.WebviewController = new web_webview.WebviewController()
  private cfg: ShellConfig = new ShellConfig()
  private netConn: connection.NetConnection | null = null
  private attached: boolean = false
  private currentUrl: string = ''
  private probeSeq: number = 0
  private reprobeTimer: number = -1
  // 开机片：随包才有（GaeaFilm.bundled()）；pageSettled = 首载有结果（加载完或出错）
  @State filmStage: FilmStage = FilmStage.Gone
  @State filmOpacity: number = 0
  private film: FilmInfo | null = null
  private pageSettled: boolean = false
  private filmEnded: boolean = false
  private revealTimer: number = -1

  aboutToAppear(): void {
    this.film = GaeaFilm.bundled()
    if (this.film !== null) {
      this.filmStage = FilmStage.Playing
    }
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
    // 网页历史可后退则后退（不退出壳）；到头了走系统默认（退出）
    try {
      if (this.controller.accessBackward()) {
        this.controller.backward()
        return true
      }
    } catch (e) {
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
    GaeaNet.pickBase(this.cfg).then((base: GaeaBase) => {
      if (seq !== this.probeSeq || base.url === this.currentUrl) {
        return
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'base -> %{public}s %{public}s', base.kind, base.url)
      this.currentUrl = base.url
      this.open(base.url)
      if (base.kind === 'lan') {
        GaeaUpdater.check(this.getUIContext(), base.url, GaeaUpdater.installedVersionCode(), this.film === null ? '' : this.film.rev)
      }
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

  private settlePage(): void {
    // 只认首载的结果；之后的热切重载与开机片无关
    if (this.pageSettled) {
      return
    }
    this.pageSettled = true
    if (this.filmEnded) {
      this.reveal('page loaded')
    }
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
    }, FILM_FADE_MS + 40)
  }

  private splashSuppressScripts(): Array<ScriptItem> {
    // 壳自己播开机片，网页那套在壳里就不该再播：文档一开始加载就把 dsh-boot-suite
    // 首屏兜底脚本要读的两个「已播」标记写进存储（session 模式看 sessionStorage
    // 的 :shown，daily 模式看 localStorage 的 :day），它随后读到即整体跳过。这样
    // 12.5MB 的片子在壳里永远不上网络，也不依赖宿主那道 UA 门是否已生效（那道门
    // 管的是手机浏览器 / PWA）。只认壳自己的两个基底地址；规则给全通配。
    const script: string = "(function(){try{var o=location.origin;if(o==='" + this.cfg.lanBaseUrl + "'||o==='" + this.cfg.wanBaseUrl + "'){localStorage.setItem('dsh-startup-screen:day',new Date().toISOString().slice(0,10));sessionStorage.setItem('dsh-startup-screen:shown','1')}}catch(e){}})()"
    const item: ScriptItem = { script: script, scriptRules: ['*'] }
    const list: Array<ScriptItem> = [item]
    return list
  }

  build() {
    Stack() {
      Web({ src: '', controller: this.controller })
        .domStorageAccess(true)
        .javaScriptAccess(true)
        .javaScriptOnDocumentStart(this.splashSuppressScripts())
        .zoomAccess(false)
        .onlineImageAccess(true)
        .databaseAccess(true)
        .mediaPlayGestureAccess(true)
        .backgroundColor(THEME_COLOR)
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
          // 网页自己接管画面，撤遮罩
          this.loading = false
        })
        .onPageEnd(() => {
          this.settlePage()
          this.controller.runJavaScript(DIAG_SCRIPT).then((env: string) => {
            hilog.info(LOG_DOMAIN, LOG_TAG, 'page env %{public}s', env)
          }).catch((err: BusinessError) => {
            hilog.warn(LOG_DOMAIN, LOG_TAG, 'page env failed: %{public}s', err.message)
          })
        })
        .onErrorReceive((event: OnErrorReceiveEvent) => {
          // 主文档加载失败：撤遮罩，露出 ArkWeb 的错误页；开机片也不必再等
          hilog.warn(LOG_DOMAIN, LOG_TAG, 'page error %{public}d %{public}s: %{public}s', event.error.getErrorCode(), event.error.getErrorInfo(), event.request.getRequestUrl())
          this.loading = false
          this.settlePage()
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
          LoadingProgress().width(48).height(48).color('#3399cc')
          Text('正在连接 Gaea…').fontSize(14).fontColor('#666666')
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .backgroundColor(THEME_COLOR)
      }
      if (this.filmStage !== FilmStage.Gone) {
        // 壳自己的开机片：黑底 + 居中的片子（与网页模板的「黑底 + 视频」两层等价）。
        // 只在包里带了片子时才进这一支；播完后组件留在树上，停的是末帧。
        Stack({ alignContent: Alignment.Bottom }) {
          Video({ src: $rawfile(FILM_RAWFILE) })
            .width('100%')
            .height('100%')
            .objectFit(ImageFit.Contain)
            .autoPlay(true)
            .controls(false)
            .loop(false)
            .onStart(() => {
              hilog.info(LOG_DOMAIN, LOG_TAG, 'boot film start: rev %{public}s, %{public}d ms', this.film === null ? '' : this.film.rev, this.film === null ? 0 : this.film.durationMs)
              this.getUIContext().animateTo({ duration: FILM_FADE_MS, curve: Curve.EaseOut }, () => {
                this.filmOpacity = 1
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
        .backgroundColor('#000000')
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
