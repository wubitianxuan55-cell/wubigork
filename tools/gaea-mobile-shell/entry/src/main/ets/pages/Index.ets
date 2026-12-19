import web_webview from '@ohos.web.webview'
import connection from '@ohos.net.connection'
import { GaeaBase, GaeaNet, ShellConfig } from '../common/GaeaNet'
import { GaeaUpdater } from '../common/GaeaUpdater'

// Gaea 手机壳主页面：ArkUI Web 组件加载 Gaea。返回键走网页历史；网络
// 变化时重探测内外网并热切。
@Entry
@Component
struct Index {
  @State targetUrl: string = ''
  @State onLan: boolean = false
  @State loadedOnce: boolean = false
  controller: web_webview.WebviewController = new web_webview.WebviewController()
  private cfg: ShellConfig = new ShellConfig()
  private netConn: connection.NetConnection | null = null

  aboutToAppear(): void {
    GaeaNet.pickBase(this.cfg).then((base: GaeaBase) => {
      this.onLan = base.kind === 'lan'
      this.targetUrl = base.url
      if (base.kind === 'lan') {
        GaeaUpdater.check(this.cfg, base.url)
      }
    })
    // 网络变化（进出 Wi-Fi）重探测，必要时热切基底
    this.netConn = connection.createNetConnection()
    this.netConn.on('netAvailable', () => {
      GaeaNet.pickBase(this.cfg).then((base: GaeaBase) => {
        if (base.url !== this.targetUrl) {
          this.onLan = base.kind === 'lan'
          this.targetUrl = base.url
          this.controller.loadUrl(base.url)
        }
      })
    })
    this.netConn.register(() => {
    })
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

  build() {
    Column() {
      if (this.targetUrl !== '') {
        Web({ src: this.targetUrl, controller: this.controller })
          .domStorageAccess(true)
          .javaScriptAccess(true)
          .zoomAccess(false)
          .onlineImageAccess(true)
          .databaseAccess(true)
          .mediaPlayGestureAccess(true)
          .width('100%')
          .height('100%')
          .expandSafeArea([SafeAreaType.SYSTEM, SafeAreaType.KEYBOARD], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
          .onControllerAttached(() => {
            // 自定义 UA：宿主侧 UA 门据此对壳禁播开机动画
            const ua = this.controller.getUserAgent()
            this.controller.setCustomUserAgent(ua + ' GaeaShell/1.0')
          })
          .onPageEnd(() => {
            this.loadedOnce = true
          })
          .onShowFileSelector((event) => {
            // 文件选择走系统面板（返回 false = 默认行为）
            return false
          })
          .onPermissionRequest((event) => {
            // 相机/麦克风授权给网页（系统权限已在 EntryAbility 首启申请）
            event.request.grant(event.request.getAccessibleResource())
            return true
          })
      } else {
        Column({ space: 12 }) {
          LoadingProgress().width(48).height(48).color('#3399cc')
          Text('正在连接 Gaea…').fontSize(14).fontColor('#666666')
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#f4f0f0')
  }
}
