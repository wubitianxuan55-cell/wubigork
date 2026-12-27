import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_PORT, SHELL_PREFIX, UA_MARK, isDevExec, resolvePort, resolveRoot, shellConfig } from '../src/config.js'

// 仓库根按本文件位置算，不依赖当前目录（verify-all 从仓库根跑、单独跑在工具目录）
const repoRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..')

test('端口与启动器同口径：DSH_WEB_PORT，缺省 3094；非法值回落', () => {
  assert.equal(resolvePort({}), DEFAULT_PORT)
  assert.equal(resolvePort({ DSH_WEB_PORT: '3095' }), 3095)
  assert.equal(resolvePort({ DSH_WEB_PORT: 'abc' }), DEFAULT_PORT)
  assert.equal(resolvePort({ DSH_WEB_PORT: '0' }), DEFAULT_PORT)
  assert.equal(resolvePort({ DSH_WEB_PORT: '70000' }), DEFAULT_PORT)
})

test('仓库根：GAEA_ROOT 优先', () => {
  assert.equal(resolveRoot('C:\\x\\electron.exe', { GAEA_ROOT: 'C:\\AI\\Gaea' }), 'C:\\AI\\Gaea')
})

test('仓库根：从 exe 往上找到带启动器的那一层（打包态离根三层，别少算）', () => {
  const root = repoRoot
  assert.equal(resolveRoot(join(root, 'runtime', 'desktop-shell', 'Gaea.exe'), {}), root)
  assert.equal(resolveRoot(join(root, 'tools', 'gaea-desktop-shell', 'node_modules', 'electron', 'dist', 'electron.exe'), {}), root)
})

test('开发态认 electron.exe，打包态是 Gaea.exe', () => {
  assert.equal(isDevExec('C:\\a\\node_modules\\electron\\dist\\electron.exe'), true)
  assert.equal(isDevExec('C:\\a\\runtime\\desktop-shell\\Gaea.exe'), false)
})

test('路径全部由仓库根推出；壳的 UA 标记与手机壳不同', () => {
  const config = shellConfig({ root: 'C:\\AI\\Gaea', env: {}, resourcesPath: 'C:\\AI\\Gaea\\runtime\\desktop-shell\\resources' })
  assert.equal(config.baseUrl, 'http://127.0.0.1:3094')
  assert.equal(config.tokenFile, 'C:\\AI\\Gaea\\home\\run\\web-url.txt')
  assert.equal(config.launcher, 'C:\\AI\\Gaea\\scripts\\start-v5-app.ps1')
  assert.equal(config.logFile, 'C:\\AI\\Gaea\\home\\logs\\desktop-shell.log')
  assert.equal(shellConfig({ root: 'C:\\AI\\Gaea', env: { GAEA_SHELL_LAUNCHER: 'C:\\t\\fake.ps1' } }).launcher, 'C:\\t\\fake.ps1', '测试可替换启动器')
  assert.equal(UA_MARK, 'GaeaDesktop')
  assert.equal(SHELL_PREFIX, 'GaeaShell:b:', '与手机壳同一条 console 通道')
})
