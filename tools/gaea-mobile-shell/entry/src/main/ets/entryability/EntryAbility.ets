import UIAbility from '@ohos.app.ability.UIAbility'
import AbilityConstant from '@ohos.app.ability.AbilityConstant'
import Want from '@ohos.app.ability.Want'
import window from '@ohos.window'
import hilog from '@ohos.hilog'
import preferences from '@ohos.data.preferences'
import common from '@ohos.app.ability.common'
import { BusinessError } from '@kit.BasicServicesKit'
import { GaeaPerm } from '../common/GaeaPerm'
import { LOG_DOMAIN, LOG_TAG } from '../common/GaeaNet'

// 首启预申请设备权限（相机/麦克风给网页用）：之后网页里的拍照/语音输入经由
// onPermissionRequest 直接放行。只在首次启动问一次——用户拒了就不纠缠，真用到
// 时由 GaeaPerm 在网页申请的那一刻再问。这一步被拒不致命。
const PRE_REQUEST: string[] = ['ohos.permission.CAMERA', 'ohos.permission.MICROPHONE']
const PREF_NAME: string = 'gaea_shell'
const KEY_PRE_REQUESTED: string = 'device_perms_requested'

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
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
    }).catch((err: BusinessError) => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'getMainWindow failed: %{public}s', err.message)
    })
  }

  onWindowStageDestroy(): void {
  }

  onForeground(): void {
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
