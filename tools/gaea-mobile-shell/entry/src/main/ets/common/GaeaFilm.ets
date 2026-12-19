import common from '@ohos.app.ability.common'

// 壳自己的开机片：手机专属竖屏片（9:16，H.264+AAC，带旁白），随包 rawfile\boot-film.mp4，
// 冷开原生播一遍。片子走 Gaea 自己的绘梦 xAI 视频链生成（同桌面成片《Gaea · 初醒》的做法，
// 见 docs/gaea-boot-suite-guide-2026-12-18.md），入库在 tools/gaea-mobile-shell/boot/，
// 构建脚本拷进 rawfile（rawfile 里的拷贝是生成件、不入库）。手机端不再同步宿主桌面开机
// 模板：手机片只在重出包时才会换，versionCode 递增已覆盖更新提示。
//
// 网页那套开机动画在手机上不播（gaea-desktop 页面头按 UA 预写「已播」、壳里另在文档
// 开始加载时预写）——网页每播一次就从网络重拉一次十几 MB 的片子（媒体分段请求不走
// 磁盘缓存），过隧道要几十秒。
export interface FilmInfo {
  rev: string
}

// 系统导航条配色：开机片阶段压到与片底一致的近黑（浅色内容）；页面就绪后由 Index
// 按页面明暗切换（暗色页深底浅字、浅色页浅底深字）。
export const NAV_BOOT_BG: string = '#05050A'
export const NAV_BOOT_CONTENT: string = '#F2F0F7'
export const NAV_PAGE_DARK_BG: string = '#16121F'
export const NAV_PAGE_DARK_CONTENT: string = '#F2F0F7'
export const NAV_PAGE_LIGHT_BG: string = '#F4F0F0'
export const NAV_PAGE_LIGHT_CONTENT: string = '#201A2E'

export class GaeaFilm {
  private static bundledInfo: FilmInfo | null = null

  // EntryAbility.onCreate 调一次（AbilityContext 在那里现成），页面随后直接读
  static load(ctx: common.Context): void {
    GaeaFilm.bundledInfo = GaeaFilm.read(ctx)
  }

  // 信息读不出来（理论上不会：构建脚本没拷到片子会直接报错终止）：null = 不播开场
  static bundled(): FilmInfo | null {
    return GaeaFilm.bundledInfo
  }

  private static read(ctx: common.Context): FilmInfo | null {
    try {
      const raw: Uint8Array = ctx.resourceManager.getRawFileContentSync('boot-film.json')
      // 清单只有 ASCII 字段（指纹），逐字节拼即可
      let text: string = ''
      for (let i = 0; i < raw.length; i++) {
        text += String.fromCharCode(raw[i])
      }
      const info = JSON.parse(text) as FilmInfo
      if (typeof info.rev !== 'string' || info.rev === '') {
        return null
      }
      return info
    } catch (e) {
      return null
    }
  }
}
