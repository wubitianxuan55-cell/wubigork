import web_webview from '@ohos.web.webview'
import connection from '@ohos.net.connection'
import hilog from '@ohos.hilog'
import common from '@ohos.app.ability.common'
import { GaeaBase, GaeaNet, LOG_DOMAIN, LOG_TAG, ShellConfig } from '../common/GaeaNet'
import { GaeaUpdater } from '../common/GaeaUpdater'
import { GaeaPerm } from '../common/GaeaPerm'

// Gaea 手机壳主页面：ArkUI Web 组件加载 Gaea。返回键走网页历史；网络
// 变化时重探测内外网并热切。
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

  aboutToAppear(): void {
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
        GaeaUpdater.check(base.url, GaeaUpdater.installedVersionCode())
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

  build() {
    Stack() {
      Web({ src: '', controller: this.controller })
        .domStorageAccess(true)
        .javaScriptAccess(true)
        .zoomAccess(false)
        .onlineImageAccess(true)
        .databaseAccess(true)
        .mediaPlayGestureAccess(true)
        .backgroundColor(THEME_COLOR)
        .width('100%')
        .height('100%')
        .onControllerAttached(() => {
          // 先改 UA、再首载：壳身份后缀对 controller 发起的每一次导航都生效
          this.controller.setCustomUserAgent(this.controller.getUserAgent() + UA_SUFFIX)
          this.attached = true
          if (this.currentUrl !== '') {
            this.open(this.currentUrl)
          }
        })
        .onPageBegin(() => {
          // 网页自己接管画面，撤遮罩
          this.loading = false
        })
        .onErrorReceive((event: OnErrorReceiveEvent) => {
          // 主文档加载失败：撤遮罩，露出 ArkWeb 的错误页
          hilog.warn(LOG_DOMAIN, LOG_TAG, 'page error %{public}d %{public}s: %{public}s', event.error.getErrorCode(), event.error.getErrorInfo(), event.request.getRequestUrl())
          this.loading = false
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
    }
    .width('100%')
    .height('100%')
  }
}
