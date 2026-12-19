import abilityAccessCtrl, { PermissionRequestResult, Permissions } from '@ohos.abilityAccessCtrl'
import common from '@ohos.app.ability.common'

// 网页授权桥：Web 组件 onPermissionRequest 拿到的资源名（Web 的
// ProtectedResourceType）与系统权限名同名——ohos.permission.CAMERA /
// ohos.permission.MICROPHONE——所以直接透传申请，再把用户放行的那部分回授网页。
// 已授权的权限此调用即刻返回、不弹窗；首启预申请时被拒的，这里是唯一的补救
// 路径（网页真正用到相机/麦克风的那一刻再问一次）。
export class GaeaPerm {
  static async request(ctx: common.UIAbilityContext, permissions: string[]): Promise<string[]> {
    if (permissions.length === 0) {
      return []
    }
    try {
      const result: PermissionRequestResult =
        await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(ctx, permissions as Permissions[])
      const granted: string[] = []
      // authResults 与 permissions 同序，0 = 用户放行
      for (let i = 0; i < result.authResults.length; i++) {
        if (result.authResults[i] === 0) {
          granted.push(result.permissions[i])
        }
      }
      return granted
    } catch (e) {
      return []
    }
  }
}
