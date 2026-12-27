import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import {
  launcherArgs, parseLauncherUrl, probeHost, quickResolve, readTokenUrl, runLauncher, tokenAlive,
} from '../src/host-ensure.js'

const BASE = 'http://127.0.0.1:3094'
const PNG = new Uint8Array(44876)
const TOKEN_URL = `${BASE}/?token=abc_-123`
const COOKIE = 'dsh-auth-x=v1.abc; Path=/; HttpOnly; SameSite=Strict'

// 假宿主：按路径回固定应答；记下每次请求方便断言
function fakeHost({ icon = [200, PNG], token = [303, COOKIE], root = { with: 200, without: 401 } } = {}) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), cookie: init.headers?.Cookie || null })
    const { pathname, search } = new URL(url)
    if (pathname === '/gaea-desktop/icon-256.png') {
      const [status, body] = icon
      return new Response(body, { status })
    }
    if (search.includes('token=')) {
      const [status, setCookie] = token
      return new Response(null, { status, headers: setCookie ? [['set-cookie', setCookie]] : [] })
    }
    return new Response(null, { status: init.headers?.Cookie ? root.with : root.without })
  }
  return { fetchImpl, calls }
}

test('宿主在位判据与启动器同口径：图标路由 200 且 >100 字节', async () => {
  assert.equal(await probeHost(fakeHost().fetchImpl, BASE), true)
  assert.equal(await probeHost(fakeHost({ icon: [200, new Uint8Array(100)] }).fetchImpl, BASE), false)
  assert.equal(await probeHost(fakeHost({ icon: [404, PNG] }).fetchImpl, BASE), false)
  assert.equal(await probeHost(fakeHost({ icon: [500, PNG] }).fetchImpl, BASE), false)
  assert.equal(await probeHost(async () => { throw new Error('ECONNREFUSED') }, BASE), false)
})

test('凭据判活：token 地址发了 cookie，且带着它能进根页面', async () => {
  assert.equal(await tokenAlive(fakeHost().fetchImpl, BASE, TOKEN_URL), true)
  const host = fakeHost({ root: { with: 401, without: 401 } })
  assert.equal(await tokenAlive(host.fetchImpl, BASE, TOKEN_URL), false)
  assert.equal(await tokenAlive(fakeHost({ token: [303, null] }).fetchImpl, BASE, TOKEN_URL), false)
  assert.equal(await tokenAlive(fakeHost({ token: [200, null] }).fetchImpl, BASE, TOKEN_URL), true)
  assert.equal(await tokenAlive(async () => { throw new Error('timeout') }, BASE, TOKEN_URL), false)
})

test('凭据判活第二步带的是 Set-Cookie 里那一对', async () => {
  const host = fakeHost()
  await tokenAlive(host.fetchImpl, BASE, TOKEN_URL)
  assert.deepEqual(host.calls.map((call) => [call.url, call.cookie]), [
    [TOKEN_URL, null],
    [`${BASE}/`, 'dsh-auth-x=v1.abc'],
  ])
})

test('读交接文件：取最后一个带 token 的地址，CRLF 也行', () => {
  const text = `http://127.0.0.1:3094/?token=old_one\r\nnoise\r\n${TOKEN_URL}\r\n`
  assert.equal(readTokenUrl(text), TOKEN_URL)
  assert.equal(readTokenUrl('no token here'), null)
  assert.equal(readTokenUrl(''), null)
  assert.equal(readTokenUrl(null), null)
})

test('解析启动器输出：最后一个 GAEA_URL= 行，且必须是应用内地址', () => {
  const out = `mobile trusted hosts: 192.168.2.71\r\nGAEA_URL=http://127.0.0.1:3094/?token=first\r\nGAEA_URL=${TOKEN_URL}\r\n`
  assert.equal(parseLauncherUrl(out, BASE), TOKEN_URL)
  assert.equal(parseLauncherUrl('GAEA_URL=https://evil.example/?token=x', BASE), null)
  assert.equal(parseLauncherUrl('nothing', BASE), null)
  assert.equal(parseLauncherUrl(null, BASE), null)
})

test('启动器参数：-NoOpen，壳自己开窗口', () => {
  assert.deepEqual(launcherArgs('C:\\AI\\Gaea\\scripts\\start-v5-app.ps1'), [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\AI\\Gaea\\scripts\\start-v5-app.ps1', '-NoOpen',
  ])
})

// 假启动器进程：按脚本回放 stdout / stderr / 退出码
function fakeSpawn(script) {
  return () => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.killed = false
    child.kill = () => { child.killed = true }
    setTimeout(() => {
      for (const [channel, text] of script.out || []) child[channel].emit('data', Buffer.from(text))
      if (script.error) child.emit('error', new Error(script.error))
      else child.emit('close', script.code ?? 0)
    }, 5)
    return child
  }
}

test('启动器成功：拿到应用内地址', async () => {
  const result = await runLauncher({ command: 'powershell.exe', args: [], cwd: '.', baseUrl: BASE, timeoutMs: 1000, spawnImpl: fakeSpawn({ out: [['stdout', `noise\nGAEA_URL=${TOKEN_URL}\n`]] }) })
  assert.equal(result.url, TOKEN_URL)
})

test('启动器非零退出：带上 stderr 最后一行', async () => {
  await assert.rejects(
    runLauncher({ command: 'powershell.exe', args: [], cwd: '.', baseUrl: BASE, timeoutMs: 1000, spawnImpl: fakeSpawn({ code: 1, out: [['stderr', 'line\nGaea V5 did not come up on 3094\n']] }) }),
    (error) => error.code === 'LAUNCHER_FAILED' && /did not come up on 3094/.test(error.message),
  )
})

test('启动器给了应用外的地址：按没给处理（调用方拒绝加载）', async () => {
  const result = await runLauncher({ command: 'powershell.exe', args: [], cwd: '.', baseUrl: BASE, timeoutMs: 1000, spawnImpl: fakeSpawn({ out: [['stdout', 'GAEA_URL=https://evil.example/\n']] }) })
  assert.equal(result.url, null)
})

test('启动器超时：只结束启动器进程', async () => {
  const spawned = []
  const impl = () => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.killed = false
    child.kill = () => { child.killed = true }
    spawned.push(child)
    return child
  }
  await assert.rejects(
    runLauncher({ command: 'powershell.exe', args: [], cwd: '.', timeoutMs: 20, spawnImpl: impl }),
    (error) => error.code === 'LAUNCHER_TIMEOUT',
  )
  assert.equal(spawned[0].killed, true)
})

test('启动器起不来：报 LAUNCHER_SPAWN', async () => {
  await assert.rejects(
    runLauncher({ command: 'powershell.exe', args: [], cwd: '.', baseUrl: BASE, timeoutMs: 1000, spawnImpl: () => { throw new Error('ENOENT') } }),
    (error) => error.code === 'LAUNCHER_SPAWN' && /ENOENT/.test(error.message),
  )
})

test('快路径：宿主在位 + 交接凭据活着 → 直接用；任一环不成立 → 交给启动器', async () => {
  const alive = fakeHost()
  assert.deepEqual(await quickResolve({ fetchImpl: alive.fetchImpl, baseUrl: BASE, readTokenFile: () => TOKEN_URL }), { url: TOKEN_URL, via: 'token' })

  const down = fakeHost({ icon: [404, PNG] })
  assert.equal(await quickResolve({ fetchImpl: down.fetchImpl, baseUrl: BASE, readTokenFile: () => TOKEN_URL }), null)
  assert.equal(down.calls.length, 1, '宿主不在位就不该去碰交接文件')

  const stale = fakeHost({ root: { with: 401, without: 401 } })
  assert.equal(await quickResolve({ fetchImpl: stale.fetchImpl, baseUrl: BASE, readTokenFile: () => TOKEN_URL }), null)

  assert.equal(await quickResolve({ fetchImpl: alive.fetchImpl, baseUrl: BASE, readTokenFile: () => 'no token' }), null)
  assert.equal(await quickResolve({ fetchImpl: alive.fetchImpl, baseUrl: BASE, readTokenFile: () => 'http://127.0.0.1:3095/?token=x' }), null)
})
