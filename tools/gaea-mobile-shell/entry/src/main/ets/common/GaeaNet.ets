import http from '@ohos.net.http'

// 内外网自动切换（照 OA 案例 auto 语义）：优先局域网，2.5s 超时即切外网。
// 探测对象用 gaea-desktop 的匿名图标路由——任何 HTTP 应答（200/401）都算
// 「宿主活着」，连接层失败才算不可达。
export interface GaeaBase {
  kind: string
  url: string
}

export class ShellConfig {
  lanBaseUrl: string = 'http://192.168.2.24:3094'
  wanBaseUrl: string = 'https://wubitianxuan.nat100.top'
  probeTimeoutMs: number = 2500
  builtinVersionCode: number = 1
}

export class GaeaNet {
  static async probe(url: string, timeoutMs: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const client = http.createHttp()
      let settled = false
      const done = (ok: boolean) => {
        if (!settled) {
          settled = true
          client.destroy()
          resolve(ok)
        }
      }
      const timer = setTimeout(() => done(false), timeoutMs)
      client.request(url + '/gaea-desktop/icon-256.png', {
        method: http.RequestMethod.HEAD,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        usingCache: false
      }, (err, data) => {
        clearTimeout(timer)
        done(!err && data.responseCode > 0)
      })
    })
  }

  static async pickBase(cfg: ShellConfig): Promise<GaeaBase> {
    const lanOk = await GaeaNet.probe(cfg.lanBaseUrl, cfg.probeTimeoutMs)
    if (lanOk) {
      return { kind: 'lan', url: cfg.lanBaseUrl }
    }
    const wanOk = await GaeaNet.probe(cfg.wanBaseUrl, cfg.probeTimeoutMs)
    if (wanOk) {
      return { kind: 'wan', url: cfg.wanBaseUrl }
    }
    // 两边都不通：仍指向局域网（错误页面比空屏信息多）
    return { kind: 'none', url: cfg.lanBaseUrl }
  }
}
