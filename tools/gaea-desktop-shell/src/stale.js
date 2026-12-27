// 壳版本检测与重启参数（纯逻辑，不依赖 electron）。
//
// 壳是从仓库里的 tools\gaea-desktop-shell 出到 runtime\desktop-shell\ 的：仓库更新之后、重新构建之前，
// 运行中的壳是旧的。判据 = 壳源码（src\ 全部文件 + build.mjs + package.json）里最新的修改时间
// 是否晚于出包时写的 version.json 的 builtAt。

import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const STALE_SLACK_MS = 1000

export function parseBuildManifest(text) {
  try {
    const manifest = JSON.parse(text)
    if (!manifest || typeof manifest !== 'object') return null
    return typeof manifest.version === 'string' && typeof manifest.builtAt === 'string'
      ? { version: manifest.version, builtAt: manifest.builtAt }
      : null
  } catch {
    return null
  }
}

// 壳源码目录里最新的修改时间；一个文件都读不到时 mtimeMs = 0（调用方据此不报）
export function sourceMtime(dir, { readdir = readdirSync, stat = statSync } = {}) {
  let newest = { mtimeMs: 0, file: null }
  const visit = (relative) => {
    let mtimeMs
    try {
      mtimeMs = stat(join(dir, relative)).mtimeMs
    } catch {
      return
    }
    if (mtimeMs > newest.mtimeMs) newest = { mtimeMs, file: relative }
  }
  for (const name of ['build.mjs', 'package.json']) visit(name)
  let names = []
  try {
    names = readdir(join(dir, 'src'))
  } catch {
    names = []
  }
  for (const name of names) visit(join('src', name))
  return newest
}

export function isStale(source, builtAt, slackMs = STALE_SLACK_MS) {
  const built = Date.parse(builtAt)
  if (!(source?.mtimeMs > 0) || !Number.isFinite(built)) return false
  return source.mtimeMs > built + slackMs
}

// 重建后重启自己：调试口与启动器交接的地址都不带走，只保留 --autostart（自启的壳重启后仍留在托盘）
export function relaunchArgs(argv) {
  return argv.filter((arg) => arg === '--autostart')
}
