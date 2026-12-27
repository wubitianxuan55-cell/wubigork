// 常量与路径解析。壳的落点纪律在这里定：仓库根按可执行文件位置反推，不写死盘符。
//
// 打包态：<root>\runtime\desktop-shell\Gaea.exe（exe 往上两级）
// 开发态：<root>\tools\gaea-desktop-shell\ 下 npm start（本文件往上两级）
// 测试 / 排障：GAEA_ROOT 环境变量直接指定。

import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// 桌面壳在 UA 里的标记。网页侧的壳桥（plugins\gaea-desktop\client\mobile\shellBridge.ts）
// 同时认 GaeaShell（手机壳）与 GaeaDesktop（这里）；随包字体只认 GaeaShell——桌面壳不请求字体，
// 别把标记改成 GaeaShell。
export const UA_MARK = 'GaeaDesktop'
export const APP_USER_MODEL_ID = 'com.gaea.desktop'
// 与手机壳同一条 console 通道：页面 → 壳走前缀为 GaeaShell:b: 的 console.info
export const SHELL_PREFIX = 'GaeaShell:b:'
export const DEFAULT_PORT = 3094
// 冷启动实测 72–90 秒（start-v5-app.ps1 注释）；启动器自带 120 秒就绪预算 × 至多 4 次尝试
export const LAUNCHER_TIMEOUT_MS = 300000

const here = dirname(fileURLToPath(import.meta.url))

export function isDevExec(execPath = process.execPath) {
  return basename(execPath).toLowerCase() === 'electron.exe'
}

export function resolveRoot(execPath = process.execPath, env = process.env) {
  if (env.GAEA_ROOT) return env.GAEA_ROOT
  // 从可执行文件（开发态是源码目录）往上找带启动器的那一层：打包态 exe 在 runtimedesktop-shell 下、离根三层
  const has = (dir) => existsSync(join(dir, 'scripts', 'start-v5-app.ps1'))
  const walk = (start, depth) => {
    let dir = start
    for (let i = 0; i < depth; i += 1) {
      if (has(dir)) return dir
      const parent = dirname(dir)
      if (parent === dir) break
      dir = parent
    }
    return null
  }
  return walk(dirname(execPath), 4) || walk(here, 6) || dirname(dirname(execPath))
}

export function resolvePort(env = process.env) {
  const parsed = Number(env.DSH_WEB_PORT)
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : DEFAULT_PORT
}

export function shellConfig({ root = resolveRoot(), env = process.env, resourcesPath = process.resourcesPath || '' } = {}) {
  const port = resolvePort(env)
  const dev = isDevExec()
  const runtimeIcon = join(root, 'runtime', 'gaea.ico')
  const packagedIcon = join(resourcesPath, 'gaea.ico')
  const runtimeIconPng = join(root, 'runtime', 'gaea-icon.png')
  const packagedIconPng = join(resourcesPath, 'gaea-icon.png')
  return {
    root,
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    dev,
    tokenFile: join(root, 'home', 'run', 'web-url.txt'),
    // GAEA_SHELL_LAUNCHER 只给测试用：换成假启动器就能在不碰真实宿主的前提下走冷启动路径
    launcher: env.GAEA_SHELL_LAUNCHER || join(root, 'scripts', 'start-v5-app.ps1'),
    logFile: join(root, 'home', 'logs', 'desktop-shell.log'),
    // 打包态图标随壳出在 resources\ 下；开发态直接用 runtime\ 里的品牌 ico / png
    icon: !dev && existsSync(packagedIcon) ? packagedIcon : runtimeIcon,
    iconPng: !dev && existsSync(packagedIconPng) ? packagedIconPng : runtimeIconPng,
  }
}
