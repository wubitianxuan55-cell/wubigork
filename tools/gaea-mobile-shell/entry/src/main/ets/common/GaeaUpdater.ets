import http from '@ohos.net.http'
import bundleManager from '@ohos.bundle.bundleManager'
import hilog from '@ohos.hilog'
import { UIContext } from '@kit.ArkUI'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 壳更新检测（局域网限定）：探测宿主 shell-version.json，发现比本机已装包
// 更高的 versionCode、或宿主换了开机片而壳里还是旧片，即弹窗提示。鸿蒙对
// 自签名调试应用不开放应用内安装，故「自动更新」= 检测 + 提示 + 电脑端
// hdc/DevEco 重装；web 层永远随宿主更新（壳只加载 URL），无需壳内热更。

// 宿主侧匿名路由（gaea-desktop 注册），读 home\mobile\shell\version.json
const VERSION_PATH: string = '/gaea-mobile/shell-version.json'

export interface ShellVersion {
  versionCode: number
  versionName?: string
  // 宿主当前开机片的指纹（'' = 宿主没配可随包的片子）
  splashRev?: string
}

export class GaeaUpdater {
  // 本机已装包的真实版本号（= AppScope/app.json5 的 versionCode）。拿它比对，
  // 而不是另维护一个手填常量——两份真值迟早对不上。取不到返回 0 = 不检测。
  static installedVersionCode(): number {
    try {
      return bundleManager.getBundleInfoForSelfSync(bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT).versionCode
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'installed version code unavailable: %{public}s', JSON.stringify(e))
      return 0
    }
  }

  // ui = 页面的 UIContext（弹窗要走它，promptAction.showDialog 已弃用）；
  // installedCode = 本机已装包的版本号；bundledFilmRev = 包里开机片的指纹（'' = 没带）
  static async check(ui: UIContext, lanBaseUrl: string, installedCode: number, bundledFilmRev: string): Promise<void> {
    if (installedCode <= 0) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check skipped: no installed version code')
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
        hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check: manifest http %{public}d, skipped', res.responseCode)
        return
      }
      const info = JSON.parse(res.result as string) as ShellVersion
      const newer: boolean = typeof info.versionCode === 'number' && info.versionCode > installedCode
      // 宿主换了开机片而壳里对不上：同一个提示口——片子随包走，换片要在电脑端重出包
      const filmStale: boolean = typeof info.splashRev === 'string' && info.splashRev !== '' && info.splashRev !== bundledFilmRev
      const hostFilm: string = info.splashRev === undefined ? '' : info.splashRev
      if (!newer && !filmStale) {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check: up to date (version %{public}d, film %{public}s)', installedCode, bundledFilmRev)
        return
      }
      let message: string = '宿主的开机片有更新。请回到电脑端重跑 scripts\\build-mobile-shell.ps1 -Publish -Install 更新壳。'
      if (newer) {
        const name: string = info.versionName === undefined || info.versionName === '' ? 'v' + info.versionCode : info.versionName
        message = '新版本 ' + name + ' 已就绪。请回到电脑端，用 hdc 或 DevEco Studio 重装新的 HAP 完成更新。'
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update available: version %{public}d > %{public}d, host film %{public}s vs bundled %{public}s', info.versionCode, installedCode, hostFilm, bundledFilmRev)
      ui.showAlertDialog({
        title: '发现壳更新',
        message: message,
        confirm: {
          value: '知道了',
          fontColor: '#3399cc',
          action: () => {
          }
        }
      })
    } catch (e) {
      // 网络不可用 / 清单格式不对 / 弹窗失败：忽略，下次探测再查
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'shell update check failed: %{public}s', JSON.stringify(e))
    } finally {
      client.destroy()
    }
  }
}
