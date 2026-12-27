// 桌面快捷方式与开始菜单快捷方式（纯逻辑，不依赖 electron）。
//
// 两条快捷方式都指向壳自己（Gaea.exe），都带应用身份标记（AppUserModelID = com.gaea.desktop）：
//   · 开始菜单那一条是 Windows 系统通知的归属依据——没有它，通知要么不出现，要么挂着别人的名字和图标；
//   · 桌面那一条就是用户双击的那个入口（2026-12-27 之前指向 PowerShell 启动器，那是网页端的入口）。
// Electron 的 shell.writeShortcutLink 能直接写这个标记，所以由壳自己建（Gaea.exe --install-shortcuts，
// 以及打包态首次启动时自动补建）；壳挪了位置就照新位置重写。
// 这里的函数只管「要写成什么样、现有的算不算对」，读写由调用方注入。

import { join } from 'node:path'

export const SHORTCUT_NAME = 'Gaea.lnk'
export const SHORTCUT_DESCRIPTION = 'Gaea 桌面端'

// programs = 当前用户开始菜单的 Programs 目录
export function shortcutSpecs({ exe, root, icon, appUserModelId, desktop, programs }) {
  const options = { target: exe, cwd: root, description: SHORTCUT_DESCRIPTION, icon, iconIndex: 0, appUserModelId }
  return [
    { where: 'desktop', path: join(desktop, SHORTCUT_NAME), options },
    { where: 'start-menu', path: join(programs, SHORTCUT_NAME), options },
  ]
}

// 现有快捷方式与应写内容逐字段比：target / cwd / icon / appUserModelId 任一不同就算走样
export function shortcutDrift(current, options) {
  if (!current || typeof current !== 'object') return ['missing']
  return ['target', 'cwd', 'icon', 'appUserModelId'].filter((field) => {
    const want = options[field] ?? ''
    const have = current[field] ?? ''
    return String(want).toLowerCase() !== String(have).toLowerCase()
  })
}

// read(path) → 现有快捷方式对象，不存在返回 null；写不写由返回的 plan 说话
export function planShortcuts({ specs, read }) {
  return specs.map((spec) => {
    let current = null
    try {
      current = read(spec.path)
    } catch {
      current = null
    }
    if (current === null) return { ...spec, action: 'create' }
    const drift = shortcutDrift(current, spec.options)
    return { ...spec, action: drift.length === 0 ? 'ok' : 'repair', drift }
  })
}

// 旧版入口：指向 PowerShell 启动器的网页端快捷方式（文件名大小写不限）。认「目标含 powershell 且参数里有
// start-v5-app.ps1」，别的一概不动。
export function isLegacyWebShortcut(current) {
  if (!current || typeof current !== 'object') return false
  const target = String(current.target ?? '').toLowerCase()
  const args = String(current.args ?? '').toLowerCase()
  return target.includes('powershell') && args.includes('start-v5-app.ps1')
}

// 写快捷方式用哪种操作：Electron 的 shell.writeShortcutLink 里 update / replace 都要求文件已在（replace 不是「有则换无则建」，
// 文件不存在直接失败——2026-12-27 实测），所以新建只能用 create，走样的（文件在）用 update。
export function writeOperation(action) {
  return action === 'create' ? 'create' : 'update'
}

// 汇总一句日志
export function describePlan(plan) {
  const made = plan.filter((item) => item.action === 'create').map((item) => item.where)
  const repaired = plan.filter((item) => item.action === 'repair').map((item) => item.where)
  if (made.length === 0 && repaired.length === 0) return null
  return [...made.map((where) => `新建 ${where}`), ...repaired.map((where) => `按现位置重写 ${where}`)].join('，')
}

