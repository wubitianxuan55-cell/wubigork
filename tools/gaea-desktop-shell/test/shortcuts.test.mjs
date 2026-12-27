import assert from 'node:assert/strict'
import test from 'node:test'
import { SHORTCUT_DESCRIPTION, describePlan, isLegacyWebShortcut, planShortcuts, shortcutDrift, shortcutSpecs, writeOperation } from '../src/shortcuts.js'

const context = {
  exe: 'C:\\AI\\Gaea\\runtime\\desktop-shell\\Gaea.exe',
  root: 'C:\\AI\\Gaea',
  icon: 'C:\\AI\\Gaea\\runtime\\desktop-shell\\resources\\gaea.ico',
  appUserModelId: 'com.gaea.desktop',
  desktop: 'C:\\Users\\wubi\\Desktop',
  programs: 'C:\\Users\\wubi\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs',
}
const specs = shortcutSpecs(context)

test('shortcuts: desktop and start menu entries both point at the shell exe with the app id', () => {
  assert.equal(specs.length, 2)
  assert.deepEqual(specs.map((spec) => spec.where), ['desktop', 'start-menu'])
  for (const spec of specs) {
    assert.equal(spec.options.target, context.exe)
    assert.equal(spec.options.cwd, context.root)
    assert.equal(spec.options.icon, context.icon)
    assert.equal(spec.options.iconIndex, 0)
    assert.equal(spec.options.appUserModelId, 'com.gaea.desktop')
    assert.equal(spec.options.description, SHORTCUT_DESCRIPTION)
  }
  assert.ok(specs[0].path.endsWith('\\Desktop\\Gaea.lnk'), specs[0].path)
  assert.ok(specs[1].path.endsWith('\\Programs\\Gaea.lnk'), specs[1].path)
})

test('shortcuts: drift is per field and case-insensitive on paths', () => {
  assert.deepEqual(shortcutDrift(null, specs[0].options), ['missing'])
  assert.deepEqual(shortcutDrift(specs[0].options, specs[0].options), [])
  assert.deepEqual(shortcutDrift({ ...specs[0].options, target: context.exe.toUpperCase() }, specs[0].options), [])
  assert.deepEqual(shortcutDrift({ ...specs[0].options, target: 'C:\\other\\Gaea.exe' }, specs[0].options), ['target'])
  // 旧式快捷方式没有应用身份标记 → 算走样（通知归属靠它）
  assert.deepEqual(shortcutDrift({ target: context.exe, cwd: context.root, icon: context.icon }, specs[0].options), ['appUserModelId'])
  assert.deepEqual(shortcutDrift({ ...specs[0].options, icon: context.icon, appUserModelId: '' }, specs[0].options), ['appUserModelId'])
})

test('shortcuts: plan says create when absent, ok when current, repair when drifted', () => {
  const disk = new Map()
  disk.set(specs[0].path, { ...specs[0].options })
  disk.set(specs[1].path, { ...specs[1].options, target: 'C:\\old\\Gaea.exe' })
  const read = (path) => { if (!disk.has(path)) throw new Error('ENOENT'); return disk.get(path) }
  const plan = planShortcuts({ specs, read })
  assert.deepEqual(plan.map((item) => [item.where, item.action]), [['desktop', 'ok'], ['start-menu', 'repair']])
  assert.deepEqual(plan[1].drift, ['target'])
  disk.delete(specs[0].path)
  assert.deepEqual(planShortcuts({ specs, read }).map((item) => item.action), ['create', 'repair'])
})

test('shortcuts: write operation is create for new files and update for drifted ones', () => {
  // Electron 的 replace / update 在文件不存在时直接失败（replace 不是「有则换无则建」），新建只能是 create
  assert.equal(writeOperation('create'), 'create')
  assert.equal(writeOperation('repair'), 'update')
  assert.equal(writeOperation('ok'), 'update')
})

test('shortcuts: only a PowerShell shortcut that runs the launcher counts as the old web entry', () => {
  assert.equal(isLegacyWebShortcut({ target: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', args: '-NoProfile -File "C:\\AI\\Gaea\\scripts\\start-v5-app.ps1"' }), true)
  assert.equal(isLegacyWebShortcut({ target: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', args: '-File C:\\AI\\Gaea\\scripts\\restart-3094.ps1' }), false)
  assert.equal(isLegacyWebShortcut({ target: 'C:\\AI\\Gaea\\runtime\\desktop-shell\\Gaea.exe', args: '' }), false)
  assert.equal(isLegacyWebShortcut({ target: 'C:\\Users\\wubi\\AppData\\Local\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe', args: '' }), false)
  assert.equal(isLegacyWebShortcut(null), false)
})

test('shortcuts: log line names what was made or rewritten, silent when nothing to do', () => {
  const base = { options: specs[0].options }
  assert.equal(describePlan([{ ...base, where: 'desktop', action: 'ok' }]), null)
  assert.equal(describePlan([{ ...base, where: 'desktop', action: 'create' }, { ...base, where: 'start-menu', action: 'repair' }]), '新建 desktop，按现位置重写 start-menu')
})
