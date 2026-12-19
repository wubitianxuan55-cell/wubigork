import http from '@ohos.net.http'
import promptAction from '@ohos.promptAction'
import { ShellConfig } from './GaeaNet'

// 壳更新（局域网限定）：探测宿主 shell-version.json，发现更高 versionCode
// 即弹窗提示。鸿蒙对自签名调试应用不开放应用内安装权限，故「自动更新」
// = 检测 + 提示 + 电脑端 hdc/DevEco 重装；web 层永远随宿主更新（壳只加载
// URL），无需壳内热更。
export interface ShellVersion {
  versionCode: number
  versionName: string
  fileName: string
}

export class GaeaUpdater {
  static async check(cfg: ShellConfig, lanBaseUrl: string): Promise<void> {
    try {
      const client = http.createHttp()
      const url = lanBaseUrl + '/gaea-mobile/shell-version.json'
      client.request(url, { method: http.RequestMethod.GET, connectTimeout: 3000, readTimeout: 3000 },
        (err, data) => {
          client.destroy()
          if (err || data.responseCode !== 200) {
            return
          }
          try {
            const parsed: ShellVersion = JSON.parse(data.result as string) as ShellVersion
            if ((parsed.versionCode ?? 0) > cfg.builtinVersionCode) {
              promptAction.showDialog({
                title: '发现壳更新',
                message: '新版本 v' + parsed.versionCode + '（' + (parsed.versionName ?? '') +
                  '）。请回到电脑端，用 DevEco Studio 或 hdc 重装新的 HAP 完成更新。',
                buttons: [{ text: '知道了', color: '#3399cc' }]
              }).catch(() => {
              })
            }
          } catch (e) {
            // 清单格式不对：忽略
          }
        })
    } catch (e) {
      // 网络不可用：忽略
    }
  }
}
