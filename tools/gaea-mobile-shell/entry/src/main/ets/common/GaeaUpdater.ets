import http from '@ohos.net.http'
import bundleManager from '@ohos.bundle.bundleManager'
import hilog from '@ohos.hilog'
import { common, OpenLinkOptions } from '@kit.AbilityKit'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 壳更新：探测宿主的版本清单，比本机已装包的 versionCode 高就挂更新卡；点「更新」
// 拉起应用市场的「指定设备发布」安装流程（原内部测试：包放在宿主上、清单里给出包
// 地址与哈希，应用市场核过设备后取包安装——鸿蒙不开放应用内自装，第三方应用只能
// 经应用市场装）。web 层永远随宿主更新（壳只加载 URL），这里只管壳自己那部分。
//
// 宿主侧两条匿名路由（gaea-desktop 注册）：
//   /gaea-mobile/shell-version.json            {versionCode, versionName, manifest}，由
//                                               scripts\build-mobile-shell.ps1 写出
//   manifest 指向的发布清单（json5）与 .app 包   同在宿主上，应用市场不带 cookie 来取

// 宿主侧匿名路由，三个基底（局域网 / 直连 / 隧道）同源
const VERSION_PATH: string = '/gaea-mobile/shell-version.json'
// 应用市场「指定设备发布」的入口：Deep Link，参数是发布清单的地址
const STORE_LINK_PREFIX: string = 'store://enterprise/manifest?url='

export interface ShellVersion {
  versionCode: number
  versionName?: string
  // 发布清单的 https 地址；没有它就只是「有新版本」而装不了
  manifest?: string
}

export interface ShellUpdate {
  versionCode: number
  versionName: string
  manifest: string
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

  // 探一次宿主的版本清单：比已装包新、且宿主给出了发布清单，就返回它；否则 null
  // （没有新版本、宿主不可达、清单格式不对都是 null，各记一行）
  static async check(baseUrl: string, installedCode: number): Promise<ShellUpdate | null> {
    if (installedCode <= 0) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check skipped: no installed version code')
      return null
    }
    const client = http.createHttp()
    try {
      const res = await client.request(baseUrl + VERSION_PATH, {
        method: http.RequestMethod.GET,
        connectTimeout: 4000,
        readTimeout: 6000,
        usingCache: false
      })
      if (res.responseCode !== 200) {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check: manifest http %{public}d, skipped', res.responseCode)
        return null
      }
      const info = JSON.parse(res.result as string) as ShellVersion
      const newer: boolean = typeof info.versionCode === 'number' && info.versionCode > installedCode
      if (!newer) {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update check: up to date (version %{public}d)', installedCode)
        return null
      }
      const name: string = info.versionName === undefined || info.versionName === '' ? 'v' + info.versionCode : info.versionName
      const manifest: string = typeof info.manifest === 'string' ? info.manifest : ''
      if (!manifest.startsWith('https://')) {
        // 宿主还没发布带清单的版本（或发布文件是旧的）：有新版本号也装不了
        hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update %{public}d is newer but has no distribution manifest', info.versionCode)
        return null
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update available: version %{public}d > %{public}d', info.versionCode, installedCode)
      return { versionCode: info.versionCode, versionName: name, manifest: manifest } as ShellUpdate
    } catch (e) {
      // 网络不可用 / 清单格式不对：忽略，下次探测再查
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'shell update check failed: %{public}s', JSON.stringify(e))
      return null
    } finally {
      client.destroy()
    }
  }

  // 拉起应用市场的指定设备发布安装流程（用户在应用市场里确认安装；装的是同签名的
  // 高版本，覆盖安装，壳的数据与配对都保留）
  static async openInstaller(context: common.UIAbilityContext, manifest: string): Promise<void> {
    const link: string = STORE_LINK_PREFIX + encodeURIComponent(manifest)
    // appLinkingOnly=false：store:// 是 Deep Linking 不是 App Linking，没有隐式匹配的
    // 应用时回落到系统选择器（而不是直接失败）
    await context.openLink(link, { appLinkingOnly: false } as OpenLinkOptions)
    hilog.info(LOG_DOMAIN, LOG_TAG, 'shell update: store opened for %{public}s', manifest)
  }
}
