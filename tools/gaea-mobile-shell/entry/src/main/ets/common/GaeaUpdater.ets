import http from '@ohos.net.http'
import promptAction from '@ohos.promptAction'
import bundleManager from '@ohos.bundle.bundleManager'
import hilog from '@ohos.hilog'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 壳更新检测（局域网限定）：探测宿主 shell-version.json，发现比本机已装包
// 更高的 versionCode 即弹窗提示。鸿蒙对自签名调试应用不开放应用内安装，故
// 「自动更新」= 检测 + 提示 + 电脑端 hdc/DevEco 重装；web 层永远随宿主更新
// （壳只加载 URL），无需壳内热更。

// 宿主侧匿名路由（gaea-desktop 注册），读 home\mobile\shell\version.json
const VERSION_PATH: string = '/gaea-mobile/shell-version.json'

export interface ShellVersion {
  versionCode: number
  versionName?: string
}

export class GaeaUpdater {
  // 本机已装包的真实版本号（= AppScope/app.json5 的 versionCode）。拿它比对，
  // 而不是另维护一个手填常量——两份真值迟早对不上。取不到返回 0 = 不检测。
  static installedVersionCode(): number {
    try {
      return bundleManager.getBundleInfoForSelfSync(bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT).versionCode
    } catch (e) {
      return 0
    }
  }

  static async check(lanBaseUrl: string, installedCode: number): Promise<void> {
    if (installedCode <= 0) {
      return
    }
    const client = http.createHttp()
    try {
      const res = await client.request(lanBaseUrl + VERSION_PATH, {
        method: http.RequestMethod.GET,
        connectTimeout: 3000,
        readTimeout: 3000,
        usingCache: false
      })
      if (res.responseCode !== 200) {
        return
      }
      const info = JSON.parse(res.result as string) as ShellVersion
      if (typeof info.versionCode !== 'number' || info.versionCode <= installedCode) {
        return
      }
      const name: string = info.versionName === undefined || info.versionName === '' ? 'v' + info.versionCode : info.versionName
      hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update available: %{public}s (%{public}d > %{public}d)', name, info.versionCode, installedCode)
      await promptAction.showDialog({
        title: '发现壳更新',
        message: '新版本 ' + name + ' 已就绪。请回到电脑端，用 hdc 或 DevEco Studio 重装新的 HAP 完成更新。',
        buttons: [{ text: '知道了', color: '#3399cc' }]
      })
    } catch (e) {
      // 网络不可用 / 清单格式不对 / 弹窗失败：忽略，下次探测再查
    } finally {
      client.destroy()
    }
  }
}
