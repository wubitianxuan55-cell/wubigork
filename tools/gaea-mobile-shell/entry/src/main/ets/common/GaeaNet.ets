import http from '@ohos.net.http'
import connection from '@ohos.net.connection'
import hilog from '@ohos.hilog'
import { BusinessError } from '@kit.BasicServicesKit'

// 内外网自动切换（照 OA 案例 auto 语义）：优先局域网，不通才走外网。
// 探测对象用 gaea-desktop 的匿名图标路由——任何 HTTP 应答（200/401）都算
// 「宿主活着」，连接层失败才算不可达。
//
// 2026-12-20 改成两步（蜂窝下冷开实测白等 3.4 秒才切外网）：
// ① 当前默认网络是纯蜂窝时，局域网地址根本不可达——不探，直接探外网；
// ② 有 Wi-Fi / 有线时两边并行探：局域网先回音就用局域网；外网先回音时只给
//    局域网一小段宽限（家里通常 50 毫秒内回音），到点还没回音就用外网，
//    不再等满一个探测超时。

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
  // 外网先回音之后，留给局域网的宽限
  lanGraceMs: number = 500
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

  // 当前默认网络能不能通到局域网地址：承载类型里有 Wi-Fi / 以太网 / 蓝牙才算可能，
  // 纯蜂窝（或探不到承载类型）——探不到时按老办法两边都探，宁可慢也不误判
  static hasLanBearer(): boolean {
    try {
      const net: connection.NetHandle = connection.getDefaultNetSync()
      const caps: connection.NetCapabilities = connection.getNetCapabilitiesSync(net)
      return caps.bearerTypes.some((type: number): boolean => type !== connection.NetBearType.BEARER_CELLULAR)
    } catch (e) {
      return true
    }
  }

  static async pickBase(cfg: ShellConfig): Promise<GaeaBase> {
    if (!GaeaNet.hasLanBearer()) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'cellular only: skipping the lan probe')
      const wanOk = await GaeaNet.probe(cfg.wanBaseUrl, cfg.probeTimeoutMs)
      if (wanOk) {
        return { kind: 'wan', url: cfg.wanBaseUrl } as GaeaBase
      }
      return { kind: 'none', url: cfg.lanBaseUrl } as GaeaBase
    }
    return GaeaNet.raceBase(cfg)
  }

  // 两边并行探，局域网优先
  static raceBase(cfg: ShellConfig): Promise<GaeaBase> {
    return new Promise<GaeaBase>((resolve) => {
      let settled = false
      let lanAnswered = false
      const finish = (base: GaeaBase): void => {
        if (!settled) {
          settled = true
          resolve(base)
        }
      }
      GaeaNet.probe(cfg.lanBaseUrl, cfg.probeTimeoutMs).then((ok: boolean) => {
        lanAnswered = true
        if (ok) {
          finish({ kind: 'lan', url: cfg.lanBaseUrl } as GaeaBase)
        }
      })
      GaeaNet.probe(cfg.wanBaseUrl, cfg.probeTimeoutMs).then((ok: boolean) => {
        if (ok) {
          setTimeout(() => {
            if (!lanAnswered) {
              finish({ kind: 'wan', url: cfg.wanBaseUrl } as GaeaBase)
            }
          }, cfg.lanGraceMs)
        }
      })
      // 两边都没回音：仍指向局域网（ArkWeb 的错误页比空屏信息多）
      setTimeout(() => {
        finish({ kind: 'none', url: cfg.lanBaseUrl } as GaeaBase)
      }, cfg.probeTimeoutMs + cfg.lanGraceMs + 800)
    })
  }
}
