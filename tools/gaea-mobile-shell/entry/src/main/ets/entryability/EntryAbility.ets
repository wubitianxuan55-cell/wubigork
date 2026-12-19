import UIAbility from '@ohos.app.ability.UIAbility'
import AbilityConstant from '@ohos.app.ability.AbilityConstant'
import Want from '@ohos.app.ability.Want'
import window from '@ohos.window'
import abilityAccessCtrl, { Permissions } from '@ohos.abilityAccessCtrl'
import { BusinessError } from '@kit.BasicServicesKit'

const PERMS: Array<Permissions> = ['ohos.permission.CAMERA', 'ohos.permission.MICROPHONE']

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
  }

  onDestroy(): void {
  }

  onWindowStageCreate(windowStage: window.Window): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code !== 0) {
        return
      }
    })
    // 屏幕常亮（壳内使用 Gaea 期间不被熄屏打断）
    windowStage.getMainWindow((err, win) => {
      if (err.code !== 0) {
        return
      }
      win.setWindowKeepScreenOn(true, (keepErr) => {
      })
    })
    // 首次运行申请设备权限（相机/麦克风给网页的 onPermissionRequest 用）
    try {
      const manager = abilityAccessCtrl.createAtManager()
      manager.requestPermissionsFromUser(this.context, PERMS).then((result) => {
        result.permissions.forEach((p: Permissions) => {
        })
      }).catch((err: BusinessError) => {
      })
    } catch (e) {
    }
  }

  onWindowStageDestroy(): void {
  }

  onForeground(): void {
  }

  onBackground(): void {
  }
}
