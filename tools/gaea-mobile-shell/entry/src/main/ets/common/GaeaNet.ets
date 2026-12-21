import http from '@ohos.net.http'
import connection from '@ohos.net.connection'
import hilog from '@ohos.hilog'
import { BusinessError } from '@kit.BasicServicesKit'

// 三个基底按优先级选：局域网 → 直连 → 隧道。全部并发起探，谁先回音、且比它高的
// 都已回音就用谁；低优先级先回音时只给高优先级一小段宽限（Candidate.graceMs）。
// 探测对象用 gaea-desktop 的匿名图标路由——任何 HTTP 应答（200/401）都算
// 「宿主活着」，连接层失败才算不可达。
//
//   局域网  开发机的内网地址（2026-12-20 路由器改 AP 后是 192.168.100.24，光猫上
//           做了静态绑定）。当前默认网络是纯蜂窝时不探——根本不可达（实测白等）。
//   直连    开发机的公网 IPv6 + 动态域名，家里自己开的入口，HTTPS 由开发机上的
//           Caddy 终止（2026-12-21 起）。所在网络得有 IPv6：手机蜂窝基本都有，
//           外面的 Wi-Fi 很多没有。不再经第三方，也不吃隧道的限速。
//   隧道    natapp 固定域名隧道（IPv4）。直连不通时的兜底：所在网络没有 IPv6、
//           或光猫的 IPv6 悄悄断掉时自动落回。

// hilog 域号与标签（真机排障：hdc shell hilog | grep GaeaShell）
export const LOG_DOMAIN: number = 0x0000
export const LOG_TAG: string = 'GaeaShell'

// 宿主侧匿名图标路由（gaea-desktop 注册，免登录）
const PROBE_PATH: string = '/gaea-desktop/icon-256.png'

export interface GaeaBase {
  // lan | direct | tunnel；none = 都不通（仍指向局域网：ArkWeb 的错误页比空屏信息多）
  kind: string
  url: string
}

// 一个探测候选；数组下标即优先级
interface Candidate {
  kind: string
  url: string
  // 它先回音之后，留给每个更高优先级候选的宽限
  graceMs: number
}

// 地址是编译期常量，改这里重出包（原先的 rawfile/shell-config.json 从没被代码
// 读过，是死文件，已删——别再照旧手册去改它）。
export class ShellConfig {
  lanBaseUrl: string = 'http://192.168.100.24:3094'
  // 带端口：这条线路上游封了入站的 80 / 443（2026-12-21 抓包钉死），非标准端口放行；
  // 端口要与 home\mobile\channel.json 里 direct.publicPort 一致
  wanBaseUrl: string = 'https://wudesk.dns.army:8443'
  tunnelBaseUrl: string = 'https://wubitianxuan.nat100.top'
  probeTimeoutMs: number = 2500
  // 远端先回音之后，留给局域网的宽限（家里通常 50 毫秒内回音）
  lanGraceMs: number = 500
  // 隧道先回音之后，留给直连的宽限（直连的链路快一个量级，值得多等这一下）
  directGraceMs: number = 400

  // 请求是不是发给我们自己的三个基底之一
  isKnownBase(url: string): boolean {
    return url.startsWith(this.lanBaseUrl) || url.startsWith(this.wanBaseUrl) || url.startsWith(this.tunnelBaseUrl)
  }

  // 三个基底的 origin 列表（页面脚本里比对 location.origin 用）
  origins(): Array<string> {
    const list: Array<string> = [this.lanBaseUrl, this.wanBaseUrl, this.tunnelBaseUrl]
    return list
  }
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

  static pickBase(cfg: ShellConfig): Promise<GaeaBase> {
    return new Promise<GaeaBase>((resolve) => {
      const hasLan: boolean = GaeaNet.hasLanBearer()
      if (!hasLan) {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'cellular only: skipping the lan probe')
      }
      const candidates: Array<Candidate> = [
        { kind: 'lan', url: cfg.lanBaseUrl, graceMs: 0 } as Candidate,
        { kind: 'direct', url: cfg.wanBaseUrl, graceMs: cfg.lanGraceMs } as Candidate,
        { kind: 'tunnel', url: cfg.tunnelBaseUrl, graceMs: cfg.directGraceMs } as Candidate
      ]
      const probes: Array<Promise<boolean>> = [
        hasLan ? GaeaNet.probe(cfg.lanBaseUrl, cfg.probeTimeoutMs) : Promise.resolve(false),
        GaeaNet.probe(cfg.wanBaseUrl, cfg.probeTimeoutMs),
        GaeaNet.probe(cfg.tunnelBaseUrl, cfg.probeTimeoutMs)
      ]
      // 与 candidates 同下标：-1 还没回音，0 不通，1 通
      const state: Array<number> = [-1, -1, -1]
      const timers: Array<number> = []
      let settled = false
      const finish = (base: GaeaBase): void => {
        if (settled) {
          return
        }
        settled = true
        for (const t of timers) {
          clearTimeout(t)
        }
        resolve(base)
      }
      // 从高往低找第一个「通」的候选；比它高的必须都已回音
      const evaluate = (): void => {
        if (settled) {
          return
        }
        for (let i = 0; i < candidates.length; i++) {
          if (state[i] === -1) {
            return
          }
          if (state[i] === 1) {
            hilog.info(LOG_DOMAIN, LOG_TAG, 'base race won by %{public}s (%{public}s)', candidates[i].kind, candidates[i].url)
            finish({ kind: candidates[i].kind, url: candidates[i].url } as GaeaBase)
            return
          }
        }
        finish({ kind: 'none', url: cfg.lanBaseUrl } as GaeaBase)
      }
      const onAnswer = (index: number, ok: boolean): void => {
        if (settled || state[index] !== -1) {
          return
        }
        state[index] = ok ? 1 : 0
        if (ok) {
          // 比它高的还没回音：各给自己的宽限，到点记为不通
          for (let h = 0; h < index; h++) {
            const hi: number = h
            if (state[hi] === -1) {
              timers.push(setTimeout(() => {
                if (state[hi] === -1) {
                  state[hi] = 0
                }
                evaluate()
              }, candidates[hi].graceMs))
            }
          }
        }
        evaluate()
      }
      for (let i = 0; i < probes.length; i++) {
        const at: number = i
        probes[i].then((ok: boolean): void => {
          onAnswer(at, ok)
        })
      }
      // 总闸：万一哪个探测既不回音也不超时
      timers.push(setTimeout(() => {
        finish({ kind: 'none', url: cfg.lanBaseUrl } as GaeaBase)
      }, cfg.probeTimeoutMs + cfg.lanGraceMs + 800))
    })
  }
}
