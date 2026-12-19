import common from '@ohos.app.ability.common'

// 壳自己的开机片：随包 rawfile\boot-film.mp4，冷开原生播一遍。网页那套开机动画
// 在手机上不播（gaea-desktop 页面头按 UA 预写「已播」）——网页每播一次就从网络
// 重拉一次 12.5MB 的片子（媒体分段请求不走磁盘缓存），过隧道约 50 秒。
//
// 片子是构建时从宿主当前开机模板同步进来的（scripts\build-mobile-shell.ps1），
// 信息写在 rawfile\boot-film.json；宿主当前模板不是纯单视频、或宿主关了开机
// 动画时包里不带片子，壳就不播开场。
export interface FilmInfo {
  rev: string
  durationMs: number
}

export class GaeaFilm {
  private static bundledInfo: FilmInfo | null = null

  // EntryAbility.onCreate 调一次（AbilityContext 在那里现成），页面随后直接读
  static load(ctx: common.Context): void {
    GaeaFilm.bundledInfo = GaeaFilm.read(ctx)
  }

  // 包里不带片子 / 信息读不出来：null = 不播开场
  static bundled(): FilmInfo | null {
    return GaeaFilm.bundledInfo
  }

  private static read(ctx: common.Context): FilmInfo | null {
    try {
      const raw: Uint8Array = ctx.resourceManager.getRawFileContentSync('boot-film.json')
      // 清单只有 ASCII 字段（指纹、模板 id、时长），逐字节拼即可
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
