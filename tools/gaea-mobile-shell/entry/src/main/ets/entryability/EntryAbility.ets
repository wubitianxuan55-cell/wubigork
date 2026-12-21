import UIAbility from '@ohos.app.ability.UIAbility'
import AbilityConstant from '@ohos.app.ability.AbilityConstant'
import Want from '@ohos.app.ability.Want'
import window from '@ohos.window'
import hilog from '@ohos.hilog'
import preferences from '@ohos.data.preferences'
import common from '@ohos.app.ability.common'
import web_webview from '@ohos.web.webview'
import { BusinessError } from '@kit.BasicServicesKit'
import { DEBUG } from 'BuildProfile'
import { GaeaPerm } from '../common/GaeaPerm'
import { GaeaFilm, NAV_BOOT_BG, NAV_BOOT_CONTENT } from '../common/GaeaFilm'
import { LOG_DOMAIN, LOG_TAG } from '../common/GaeaNet'

// 首启预申请设备权限（相机/麦克风给网页用）：之后网页里的拍照/语音输入经由
// onPermissionRequest 直接放行。只在首次启动问一次——用户拒了就不纠缠，真用到
// 时由 GaeaPerm 在网页申请的那一刻再问。这一步被拒不致命。
const PRE_REQUEST: string[] = ['ohos.permission.CAMERA', 'ohos.permission.MICROPHONE']
const PREF_NAME: string = 'gaea_shell'
const KEY_PRE_REQUESTED: string = 'device_perms_requested'

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    // DevTools 调试口只开在 Debug 包：电脑端 hdc fport 接上后直接量壳内页面
    // （UA、视口、布局、网络请求）。Release 包不开——开着等于 USB 可调试网页。
    web_webview.WebviewController.setWebDebuggingAccess(DEBUG)
    // 随包开机片的信息先读进来，页面一挂就能决定播不播开场
    GaeaFilm.load(this.context)
  }

  onDestroy(): void {
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code !== 0) {
        hilog.error(LOG_DOMAIN, LOG_TAG, 'loadContent failed: %{public}s', JSON.stringify(err))
        return
      }
      this.preRequestOnce(this.context)
    })
    windowStage.getMainWindow().then((win: window.Window) => {
      // 屏幕常亮（壳内使用 Gaea 期间不被熄屏打断）
      win.setWindowKeepScreenOn(true).catch((err: BusinessError) => {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'setWindowKeepScreenOn failed: %{public}s', err.message)
      })
      // 导航条先压成开机片的近黑片底；页面就绪后由 Index 按页面明暗切换。
      // 窗口底色同步压暗：这台机子上状态栏 / 导航条是透明的，露出的是窗口底色——只设
      // navigationBarColor 不生效，开机片播着的时候上下两条仍是系统默认的白底
      // （2026-12-20 真机实测）
      win.setWindowBackgroundColor(NAV_BOOT_BG)
      win.setWindowSystemBarProperties({
        navigationBarColor: NAV_BOOT_BG,
        navigationBarContentColor: NAV_BOOT_CONTENT
      }).catch((err: BusinessError) => {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'setWindowSystemBarProperties failed: %{public}s', err.message)
      })
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'getMainWindow failed: %{public}s', err.message)
    })
  }

  onWindowStageDestroy(): void {
  }

  onForeground(): void {
    // 回前台记一笔：页面据此（按间隔节流）重查壳更新——见 Index 的 foregroundTick
    const tick: number | undefined = AppStorage.get<number>('gaeaForegroundTick')
    AppStorage.setOrCreate('gaeaForegroundTick', (tick === undefined ? 0 : tick) + 1)
  }

  onBackground(): void {
  }

  private preRequestOnce(ctx: common.UIAbilityContext): void {
    let store: preferences.Preferences
    try {
      store = preferences.getPreferencesSync(ctx, { name: PREF_NAME })
    } catch (e) {
      return
    }
    try {
      if (store.getSync(KEY_PRE_REQUESTED, false) === true) {
        return
      }
      // 先落「问过了」再问：弹窗期间进程被杀，也不至于此后每次启动都纠缠
      store.putSync(KEY_PRE_REQUESTED, true)
      store.flushSync()
    } catch (e) {
      return
    }
    GaeaPerm.request(ctx, PRE_REQUEST).then((granted: string[]) => {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'device perms pre-request granted: %{public}s', granted.join(','))
    })
  }
}
