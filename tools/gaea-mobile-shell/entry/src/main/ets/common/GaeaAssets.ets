import fs from '@ohos.file.fs'
import http from '@ohos.net.http'
import hilog from '@ohos.hilog'
import util from '@ohos.util'
import web_webview from '@ohos.web.webview'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 界面包本地复用。背景（2026-12-20 蜂窝实测）：Gaea 页面的启动脚本被上游合并成两个
// 大包（约 12MB，隧道下 47 秒），走一次之后由 ArkWeb 按源缓存一年——但局域网地址与
// 外网隧道地址是两个不同的源，各存各的缓存。于是「在家（局域网）3 秒就更新好了的包，
// 出门第一次打开还要再经隧道下 47 秒」。
//
// 做法：壳在局域网上加载完页面后，把页面资源账本里的大包另行下载一份存进应用沙箱
// （键 = 路径 + 查询串，内外网同一个）；之后走外网启动时，同一个大包请求由壳直接
// 从沙箱供给页面（onInterceptRequest），零网络。局域网那一路不接管——照旧走网络与
// ArkWeb 缓存，开发期重建插件包后 DevTools 重载仍能拿到新内容（带着绕缓存请求头的
// 请求一律放行到网络，并丢掉本地副本，下次在局域网重新存）。同 URL 同字节数的静默
// 更新这两道都看不出来：副本另有新鲜期限兜底（RECHECK_MS），到期重下一次。

const COMBO_MARK: string = '/plugins/??'
const IMMUTABLE: string = 'public, max-age=31536000, immutable'
const JS_MIME: string = 'application/javascript'
const FONT_MIME: string = 'font/woff2'
// 随包字体在页面里的地址前缀（${origin}/__gaea_fonts/<key>.woff2，壳拦截后从 rawfile 供给）
export const FONT_MARK: string = '/__gaea_fonts/'
// 本地副本的新鲜期限：宿主重建后若路径与字节数都没变，账本看不出来——过期就重下一遍，
// 把「旧副本永遮新内容」的上限钉在期限上。只在局域网同步时走到（见 Index.scheduleAssetSync），
// 外网期间照旧本地直供。
const RECHECK_MS: number = 7 * 24 * 60 * 60 * 1000

// 页面资源账本里的一条：u = 路径 + 查询串（不含协议与主机），s = 解码后的字节数
export interface AssetRef {
  u: string
  s: number
}

interface AssetRow {
  key: string
  path: string
  size: number
  // 存进来的时刻（epoch ms）：新鲜期限用；旧账本行没有它，读进来按 0 = 立刻过期
  at: number
}

interface DownloadHeader {
  'Accept-Encoding': string
  Cookie?: string
}

export class GaeaAssets {
  // 随包字体（构建脚本把 fonts\<key>.woff2 拷进 rawfile\fonts\，缺哪个报错终止）
  static readonly FONT_KEYS: Array<string> = ['kai', 'song']

  private dir: string = ''
  private rows: Map<string, AssetRow> = new Map<string, AssetRow>()

  static open(filesDir: string): GaeaAssets {
    const assets: GaeaAssets = new GaeaAssets()
    assets.dir = filesDir + '/gaea-assets'
    try {
      if (!fs.accessSync(assets.dir)) {
        fs.mkdirSync(assets.dir)
      }
      if (fs.accessSync(assets.indexPath())) {
        const list = JSON.parse(fs.readTextSync(assets.indexPath())) as Array<AssetRow>
        for (const row of list) {
          if (typeof row.key === 'string' && typeof row.path === 'string' && typeof row.size === 'number') {
            const at: number = typeof row.at === 'number' ? row.at : 0
            assets.rows.set(row.key, { key: row.key, path: row.path, size: row.size, at: at } as AssetRow)
          }
        }
      }
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: index unreadable, starting empty')
      assets.rows.clear()
    }
    return assets
  }

  // 界面包请求的形状：/plugins/??a/client.js,b/client.js&rev=…（source map 不算）。整条地址
  // 与「路径 + 查询串」两种形态都要认——后者正是以 /plugins/?? 开头的
  static isCombo(url: string): boolean {
    return url.indexOf(COMBO_MARK) >= 0 && url.indexOf('.map') < 0
  }

  // 去掉协议与主机：内外网两个源共用同一个键
  static refOf(url: string): string {
    const at = url.indexOf(COMBO_MARK)
    return at > 0 ? url.slice(at) : ''
  }

  // 日志里的短名：只留版本号那一段
  static label(ref: string): string {
    const at = ref.lastIndexOf('rev=')
    return at > 0 ? ref.slice(at) : ref.slice(0, 24)
  }

  // 键不要求密码学强度：同一个包的地址逐字节相同才要相同、不同的包不撞即可。正反两个
  // 方向各算一遍 FNV-1a（32 位），拼成 16 位十六进制——不依赖系统加密框架。
  static keyOf(ref: string): string {
    const bytes: Uint8Array = new util.TextEncoder().encodeInto(ref)
    let forward: number = 0x811c9dc5
    let backward: number = 0x811c9dc5
    for (let i = 0; i < bytes.length; i++) {
      forward = Math.imul(forward ^ bytes[i], 0x01000193) >>> 0
      backward = Math.imul(backward ^ bytes[bytes.length - 1 - i], 0x01000193) >>> 0
    }
    return forward.toString(16).padStart(8, '0') + backward.toString(16).padStart(8, '0')
  }

  private indexPath(): string {
    return this.dir + '/index.json'
  }

  private persist(): void {
    try {
      const part: string = this.indexPath() + '.part'
      const fd: number = fs.openSync(part, fs.OpenMode.READ_WRITE | fs.OpenMode.CREATE | fs.OpenMode.TRUNC).fd
      try {
        fs.writeSync(fd, JSON.stringify(Array.from(this.rows.values())))
      } finally {
        fs.closeSync(fd)
      }
      if (fs.accessSync(this.indexPath())) {
        fs.unlinkSync(this.indexPath())
      }
      fs.renameSync(part, this.indexPath())
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: index write failed')
    }
  }

  // 清掉一份本地副本（之后走外网时会重新从网络取）
  forget(ref: string): void {
    const key: string = GaeaAssets.keyOf(ref)
    const row: AssetRow | undefined = this.rows.get(key)
    if (row === undefined) {
      return
    }
    this.rows.delete(key)
    try {
      if (fs.accessSync(row.path)) {
        fs.unlinkSync(row.path)
      }
    } catch (e) {
      // 文件删不掉不影响逻辑
    }
    this.persist()
  }

  // 全清：返回清掉的份数
  clear(): number {
    const count: number = this.rows.size
    for (const row of this.rows.values()) {
      try {
        if (fs.accessSync(row.path)) {
          fs.unlinkSync(row.path)
        }
      } catch (e) {
        // 同上
      }
    }
    this.rows.clear()
    this.persist()
    return count
  }

  describe(): string {
    let text: string = `${this.rows.size} stored`
    for (const row of this.rows.values()) {
      text += ` ${row.key.slice(0, 8)}:${row.size}`
    }
    return text
  }

  // 局域网上把页面账本里的大包存一份。返回新存的份数。页面上报的是「解码后字节数」，
  // 与本地副本的字节数一致就认为还是同一份，不重下——副本过了新鲜期限（RECHECK_MS）
  // 的除外：重下一遍，兜住「同 URL 同字节数换内容」这种账本看不出来的更新。
  async sync(refs: Array<AssetRef>, baseUrl: string): Promise<number> {
    let saved: number = 0
    const keep: Set<string> = new Set<string>()
    const client: http.HttpRequest = http.createHttp()
    try {
      for (const ref of refs) {
        const key: string = GaeaAssets.keyOf(ref.u)
        if (key === '') {
          continue
        }
        keep.add(key)
        const have: AssetRow | undefined = this.rows.get(key)
        if (have !== undefined && have.size === ref.s && Date.now() - have.at < RECHECK_MS) {
          continue
        }
        const url: string = baseUrl + ref.u
        // 单份失败不影响其余（网络抖动、磁盘满都只记一行）
        try {
          let cookie: string = ''
          try {
            cookie = web_webview.WebCookieManager.fetchCookieSync(url)
          } catch (e) {
            cookie = ''
          }
          const header: DownloadHeader = cookie.length > 0
            ? ({ 'Accept-Encoding': 'identity', Cookie: cookie } as DownloadHeader)
            : ({ 'Accept-Encoding': 'identity' } as DownloadHeader)
          const resp: http.HttpResponse = await client.request(url, {
            method: http.RequestMethod.GET,
            header: header,
            expectDataType: http.HttpDataType.ARRAY_BUFFER,
            connectTimeout: 8000,
            readTimeout: 240000,
            usingCache: false
          })
          if (resp.responseCode !== 200) {
            hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: download http %{public}d (%{public}s)', resp.responseCode, GaeaAssets.label(ref.u))
            continue
          }
          const body: ArrayBuffer = resp.result as ArrayBuffer
          const path: string = `${this.dir}/${key}.bin`
          const part: string = `${path}.part`
          const fd: number = fs.openSync(part, fs.OpenMode.READ_WRITE | fs.OpenMode.CREATE | fs.OpenMode.TRUNC).fd
          try {
            let written: number = 0
            while (written < body.byteLength) {
              // 第一笔整块写；只有没写完时才切出剩余部分（切一次拷一份，别每次都拷）
              written += fs.writeSync(fd, written === 0 ? body : body.slice(written))
            }
          } finally {
            fs.closeSync(fd)
          }
          try {
            if (fs.accessSync(path)) {
              fs.unlinkSync(path)
            }
          } catch (e) {
            // 旧文件删不掉时下面的 rename 会抛，由这一份的外层 try 记一行后继续
          }
          fs.renameSync(part, path)
          this.rows.set(key, { key: key, path: path, size: body.byteLength, at: Date.now() } as AssetRow)
          saved++
          hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: stored %{public}s (%{public}d bytes)', GaeaAssets.label(ref.u), body.byteLength)
        } catch (e) {
          hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: sync failed for %{public}s', GaeaAssets.label(ref.u))
        }
      }
    } finally {
      client.destroy()
    }
    // 不在当前清单里的旧包清掉
    for (const key of Array.from(this.rows.keys())) {
      if (!keep.has(key)) {
        const stale: AssetRow | undefined = this.rows.get(key)
        if (stale !== undefined) {
          try {
            if (fs.accessSync(stale.path)) {
              fs.unlinkSync(stale.path)
            }
          } catch (e) {
            // 同上
          }
        }
        this.rows.delete(key)
      }
    }
    this.persist()
    return saved
  }

  // 供页面用的响应：数据在定时器里异步填上（不卡 UI 线程——冷开时开机片正播着）
  response(ref: string): WebResourceResponse | null {
    const key: string = GaeaAssets.keyOf(ref)
    const row: AssetRow | undefined = this.rows.get(key)
    if (row === undefined) {
      return null
    }
    const response: WebResourceResponse = new WebResourceResponse()
    response.setResponseIsReady(false)
    const size: number = row.size
    setTimeout(() => {
      try {
        const file: fs.File = fs.openSync(row.path, fs.OpenMode.READ_ONLY)
        let buffer: ArrayBuffer
        try {
          // ReadOptions 的 offset 是文件位置、不是缓冲区偏移（buffer 总是从头写）；
          // 新开的 fd 从头一次 readSync 默认把整个 buffer 读满。旧代码把它当已读字节
          // 数推进循环，真出现部分读时第二轮会从错的文件位置重读并盖掉缓冲区头部，
          // 产出损坏的 JS——一次读完；读不满（副本比账本短 / 读了一半）就当不可信，
          // 走下面的 404 让页面回网络取
          buffer = new ArrayBuffer(size)
          const read: number = fs.readSync(file.fd, buffer)
          if (read !== size) {
            throw new Error('partial read ' + read + '/' + size)
          }
        } finally {
          fs.closeSync(file)
        }
        response.setResponseData(buffer)
        response.setResponseMimeType(JS_MIME)
        response.setResponseEncoding('utf-8')
        response.setResponseHeader([{ headerKey: 'Cache-Control', headerValue: IMMUTABLE }] as Array<Header>)
        response.setResponseCode(200)
        response.setReasonMessage('OK')
        hilog.info(LOG_DOMAIN, LOG_TAG, 'assets: served locally %{public}s (%{public}d bytes)', GaeaAssets.label(ref), size)
      } catch (e) {
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'assets: local copy unreadable, failing this request')
        response.setResponseCode(404)
        response.setReasonMessage('Not Found')
      }
      response.setResponseIsReady(true)
    }, 0)
    return response
  }

  static fontResponse(bytes: Uint8Array): WebResourceResponse {
    const response: WebResourceResponse = new WebResourceResponse()
    response.setResponseData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    response.setResponseMimeType(FONT_MIME)
    response.setResponseEncoding('utf-8')
    response.setResponseHeader([{ headerKey: 'Cache-Control', headerValue: IMMUTABLE }] as Array<Header>)
    response.setResponseCode(200)
    response.setReasonMessage('OK')
    return response
  }
}
