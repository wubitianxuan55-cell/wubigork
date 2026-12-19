import http from '@ohos.net.http'
import { BusinessError } from '@kit.BasicServicesKit'

// 内外网自动切换（照 OA 案例 auto 语义）：优先局域网，探测超时即切外网。
// 探测对象用 gaea-desktop 的匿名图标路由——任何 HTTP 应答（200/401）都算
// 「宿主活着」，连接层失败才算不可达。

// hilog 域号与标签（真机排障：hdc shell hilog | grep GaeaShell）
export const LOG_DOMAIN: number = 0x0000
export const LOG_TAG: string = 'GaeaShell'

// 宿主侧匿名图标路由（gaea-desktop 注册，免登录）
const PROBE_PATH: string = '/gaea-desktop/icon-256.png'

export interface GaeaBase {
  kind: string
  url: string
}

// 地址是编译期常量，改这里重出包（原先的 rawfile/shell-config.json 从没被代码
// 读过，是死文件，已删——别再照旧手册去改它）。
export class ShellConfig {
  lanBaseUrl: string = 'http://192.168.2.24:3094'
  wanBaseUrl: string = 'https://wubitianxuan.nat100.top'
  probeTimeoutMs: number = 2500
}

export class GaeaNet {
  static probe(url: string, timeoutMs: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const client = http.createHttp()
      let settled = false
      const done = (ok: boolean): void => {
        if (!settled) {
          settled = true
          client.destroy()
          resolve(ok)
        }
      }
      // 网络栈自己的超时之外再兜一道闸：探测的语义是「到点没回音就算不通」
      const timer = setTimeout(() => done(false), timeoutMs)
      client.request(url + PROBE_PATH, {
        method: http.RequestMethod.HEAD,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        usingCache: false
      }, (err: BusinessError, data: http.HttpResponse): void => {
        clearTimeout(timer)
        done(!err && data.responseCode > 0)
      })
    })
  }

  static async pickBase(cfg: ShellConfig): Promise<GaeaBase> {
    const lanOk = await GaeaNet.probe(cfg.lanBaseUrl, cfg.probeTimeoutMs)
    if (lanOk) {
      return { kind: 'lan', url: cfg.lanBaseUrl } as GaeaBase
    }
    const wanOk = await GaeaNet.probe(cfg.wanBaseUrl, cfg.probeTimeoutMs)
    if (wanOk) {
      return { kind: 'wan', url: cfg.wanBaseUrl } as GaeaBase
    }
    // 两边都不通：仍指向局域网（ArkWeb 的错误页比空屏信息多）
    return { kind: 'none', url: cfg.lanBaseUrl } as GaeaBase
  }
}
