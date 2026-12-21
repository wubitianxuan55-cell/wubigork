import hilog from '@ohos.hilog'
import web_webview from '@ohos.web.webview'
import { BusinessError } from '@kit.BasicServicesKit'
import { common } from '@kit.AbilityKit'
import { fileIo, fileUri, picker } from '@kit.CoreFileKit'
import { photoAccessHelper } from '@kit.MediaLibraryKit'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 网页里的下载由壳接管（2026-12-21）。不接的话 ArkWeb 对 <a download> / Content-Disposition:
// attachment 一声不响——绘梦存图、文档工具族的成稿点「下载」什么都不会发生。
//
// 流程：onBeforeDownload 把文件落到应用缓存目录 → 下完弹系统面板让用户选去向：
//   图片 / 视频   「保存到图库」系统对话框（photoAccessHelper 的安全控件，免权限）
//   其它文件      系统文件保存面板（DocumentViewPicker），面板给一个空文件，壳把内容写进去
// 这版 SDK 的 WebDownloadDelegate 是「登记回调」的容器（new 出来往上挂四个回调），不是拿来继承的
class GaeaDownloadDelegate {
  private readonly ctx: common.UIAbilityContext

  constructor(ctx: common.UIAbilityContext) {
    this.ctx = ctx
  }

  bind(delegate: web_webview.WebDownloadDelegate): void {
    delegate.onBeforeDownload((item: web_webview.WebDownloadItem): void => {
      this.before(item)
    })
    delegate.onDownloadUpdated((item: web_webview.WebDownloadItem): void => {
    })
    delegate.onDownloadFinish((item: web_webview.WebDownloadItem): void => {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'download finished: %{public}d bytes', item.getReceivedBytes())
      GaeaDownloads.save(this.ctx, item.getFullPath(), item.getMimeType(), item.getSuggestedFileName())
    })
    delegate.onDownloadFailed((item: web_webview.WebDownloadItem): void => {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'download failed: %{public}d %{public}s', item.getLastErrorCode(), item.getUrl())
    })
  }

  private before(item: web_webview.WebDownloadItem): void {
    const dir: string = this.ctx.cacheDir + '/download'
    try {
      if (!fileIo.accessSync(dir)) {
        fileIo.mkdirSync(dir)
      }
    } catch (e) {
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'download dir unavailable: %{public}s', JSON.stringify(e))
    }
    const target: string = dir + '/' + GaeaDownloads.safeName(item.getSuggestedFileName(), item.getUrl())
    hilog.info(LOG_DOMAIN, LOG_TAG, 'download start: %{public}s (%{public}s, %{public}d bytes)', target,
      item.getMimeType(), item.getTotalBytes())
    item.start(target)
  }
}

export class GaeaDownloads {
  static install(ctx: common.UIAbilityContext): void {
    const delegate: web_webview.WebDownloadDelegate = new web_webview.WebDownloadDelegate()
    new GaeaDownloadDelegate(ctx).bind(delegate)
    web_webview.WebDownloadManager.setDownloadDelegate(delegate)
  }

  // 建议文件名里可能带路径分隔符（或干脆是空的）：只留最后一段，空了用「下载」+ 扩展名
  static safeName(suggested: string, url: string): string {
    let name: string = suggested
    const cut: number = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'))
    if (cut >= 0) {
      name = name.slice(cut + 1)
    }
    name = name.replace(/[\u0000-\u001f<>:"|?*]/g, '_').trim()
    if (name !== '' && name !== '.' && name !== '..') {
      return name
    }
    let tail: string = url.slice(url.lastIndexOf('/') + 1).split('?')[0].split('#')[0]
    const dot: number = tail.lastIndexOf('.')
    return tail !== '' && dot >= 0 ? '下载' + tail.slice(dot) : '下载'
  }

  static async save(ctx: common.UIAbilityContext, path: string, mime: string, name: string): Promise<void> {
    try {
      if (mime.indexOf('image/') === 0 || mime.indexOf('video/') === 0) {
        await GaeaDownloads.toGallery(ctx, path, mime, name)
        return
      }
      await GaeaDownloads.toDocuments(ctx, path, name)
    } catch (e) {
      // 用户在面板里点了取消也走到这里：记一行就算了
      hilog.info(LOG_DOMAIN, LOG_TAG, 'download not saved (cancelled or failed): %{public}s', JSON.stringify(e))
    }
  }

  private static async toGallery(ctx: common.UIAbilityContext, path: string, mime: string, name: string): Promise<void> {
    const helper: photoAccessHelper.PhotoAccessHelper = photoAccessHelper.getPhotoAccessHelper(ctx)
    const dot: number = name.lastIndexOf('.')
    const config: photoAccessHelper.PhotoCreationConfig = {
      title: dot > 0 ? name.slice(0, dot) : name,
      fileNameExtension: dot > 0 && dot < name.length - 1 ? name.slice(dot + 1) : (mime.indexOf('video/') === 0 ? 'mp4' : 'png'),
      photoType: mime.indexOf('video/') === 0 ? photoAccessHelper.PhotoType.VIDEO : photoAccessHelper.PhotoType.IMAGE
    }
    // 源文件 URI 不能手工拼（`file://` + 沙箱路径缺包名那一段，系统报 14000011 内部错——
    // 2026-12-22 真机）：用接口拿
    const uris: Array<string> = await helper.showAssetsCreationDialog([fileUri.getUriFromPath(path)], [config])
    hilog.info(LOG_DOMAIN, LOG_TAG, 'download saved to gallery: %{public}s', uris.join(','))
  }

  private static async toDocuments(ctx: common.UIAbilityContext, path: string, name: string): Promise<void> {
    const documentPicker: picker.DocumentViewPicker = new picker.DocumentViewPicker(ctx)
    const option: picker.DocumentSaveOptions = { newFileNames: [name] } as picker.DocumentSaveOptions
    const saved: Array<string> = await documentPicker.save(option)
    if (saved.length === 0 || saved[0] === '') {
      return
    }
    // 面板只给出目标位置（一个空文件），内容要自己写进去（openSync 回的是 File 对象，拷贝吃它的 fd）
    const source: fileIo.File = fileIo.openSync(path, fileIo.OpenMode.READ_ONLY)
    const target: fileIo.File = fileIo.openSync(saved[0], fileIo.OpenMode.READ_WRITE | fileIo.OpenMode.TRUNC)
    try {
      fileIo.copyFileSync(source.fd, target.fd)
    } finally {
      fileIo.closeSync(source.fd)
      fileIo.closeSync(target.fd)
    }
    hilog.info(LOG_DOMAIN, LOG_TAG, 'download saved to documents: %{public}s', saved[0])
  }
}
