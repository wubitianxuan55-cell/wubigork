// host-maintenance.test.mjs — 启动器维护锁回归（scripts/host-maintenance.ps1 + start-v5-app.ps1，
// 2026-12-28）。背景：桌面壳 0.2.3 的宿主守望在宿主消失约 45 秒后调启动器把它拉回来
//（tools\gaea-desktop-shell\src\host-watch.js）。基座升级这类要停宿主十来分钟的维护，没有这道锁
// 就会被启动器撞在装了一半的树上。锁 = home\run\host-maintenance.lock 在场，启动器在第一次探测
// 之前 exit 3。
//   1. 判定函数：无锁 → 空（含不存在盘符的根，不抛）；有锁 → 路径 + 首行理由；空文件 → 理由为空；
//      同名目录不算锁；dot-source 不冲掉调用方同名变量（第一版 param($Root) 把启动器的 $root 冲空）；
//   2. 命令行：-HoldSet 建锁（状态 exit 3）→ -HoldClear 清锁（状态 exit 0）；两者同给 → exit 2 且锁还在；
//   3. 启动器集成：启动器与两份库拷进临时树、放锁 → 启动器 exit 3、打印 held、不打印 GAEA_URL；
//   4. 量具有牙：同树清掉锁 → 启动器不再打印 held（指向死端口、临时树里没有 start-v5-web.ps1，
//      走完就绪预算后失败退出——全程碰不到真宿主）；
//   5. 静态：启动器在主循环之前就调 Get-HostMaintenanceHold 并 exit 3。
// 用法：node scripts/host-smoke/host-maintenance.test.mjs
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')
const helper = join(root, 'scripts', 'host-maintenance.ps1')
const launcher = join(root, 'scripts', 'start-v5-app.ps1')
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

const ps = (args, env = {}, timeout = 60000) => {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { encoding: 'utf8', timeout, env: { ...process.env, ...env } })
  return { out: `${r.stdout || ''}${r.stderr || ''}`, status: r.status }
}
// 一个确定没人听的回环端口（第 3 / 4 条的启动器都指过去）
const freePort = () => new Promise((resolve) => {
  const srv = createServer()
  srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)) })
})
const tmp = mkdtempSync(join(tmpdir(), 'gaea-host-maintenance-'))
try {
  const tree = join(tmp, 'tree').replace(/\\/g, '/')
  // 判定函数按字符串拼接锁路径：根给成反斜杠形态，与测试自己拼的期望路径逐字一致
  const treeWin = join(tmp, 'tree')
  const runDir = join(tree, 'home', 'run')
  mkdirSync(runDir, { recursive: true })

  // ── 1. 判定函数 ──
  const step = join(tmp, 'step.ps1')
  writeFileSync(step, [
    "$ErrorActionPreference = 'Stop'",
    "$root = 'sentinel-root'; $port = 'sentinel-port'; $url = 'sentinel-url'",
    `. '${helper.replace(/\\/g, '/')}' -HoldRoot '${treeWin}'`,
    ...[
      // 不存在盘符上的根：Join-Path 会在这里抛，判定函数必须不受影响
      "('none-is-null=' + ($null -eq (Get-HostMaintenanceHoldAt 'Q:\\no-such-root-gaea-test')))",
      "('dir-is-null=' + ($null -eq (Get-HostMaintenanceHoldAt 'C:\\no-such-dir-gaea-test')))",
      "('no-clobber=' + (($root -eq 'sentinel-root') -and ($port -eq 'sentinel-port') -and ($url -eq 'sentinel-url')))",
      // 锁路径由本测试自己拼（dot-source 进来的脚本有它自己的脚本作用域，$script: 变量调用方看不到）
      `$lockPath = '${join(treeWin, 'home', 'run', 'host-maintenance.lock')}'`,
      "Set-Content -LiteralPath $lockPath -Value @('DSH base upgrade', 'second line') -Encoding UTF8",
      "$h = Get-HostMaintenanceHold",
      "('held-path-ok=' + ($h.Path -eq $lockPath))",
      "('held-reason=' + $h.Reason)",
      "Set-Content -LiteralPath $lockPath -Value '' -Encoding UTF8",
      "('empty-reason-is-empty=' + ((Get-HostMaintenanceHold).Reason -eq ''))",
      "Remove-Item -LiteralPath $lockPath -Force",
      "New-Item -ItemType Directory -Path $lockPath -Force | Out-Null",
      "('dir-is-not-hold=' + ($null -eq (Get-HostMaintenanceHold)))",
    ],
  ].join('\r\n'))
  const out1 = ps(['-File', step]).out
  check('1a 无锁（含不存在盘符 / 目录的根）→ 空，不抛', /none-is-null=True/.test(out1) && /dir-is-null=True/.test(out1), out1.slice(0, 300))
  check('1b dot-source 不冲掉调用方的 $root / $port / $url', /no-clobber=True/.test(out1), out1.slice(0, 300))
  check('1c 有锁 → 路径对、理由取首行', /held-path-ok=True/.test(out1) && /held-reason=DSH base upgrade/.test(out1), out1.slice(0, 300))
  check('1d 空文件 → 理由为空', /empty-reason-is-empty=True/.test(out1), out1.slice(0, 300))
  check('1e 同名目录不算锁', /dir-is-not-hold=True/.test(out1), out1.slice(0, 300))

  // ── 2. 命令行 ──
  rmSync(join(runDir, 'host-maintenance.lock'), { recursive: true, force: true })
  const status = () => ps(['-File', helper, '-HoldRoot', tree])
  const status0 = status()
  check('2a 无锁状态 exit 0', status0.status === 0 && /no maintenance hold/.test(status0.out), `exit ${status0.status} ${status0.out.slice(0, 200)}`)
  const set = ps(['-File', helper, '-HoldRoot', tree, '-HoldSet', '-HoldReason', 'DSH base upgrade'])
  const status1 = status()
  check('2b -HoldSet 建锁后状态 exit 3 且带理由', set.status === 3 && status1.status === 3 && /DSH base upgrade/.test(status1.out), `set exit ${set.status}, status exit ${status1.status} ${status1.out.slice(0, 200)}`)
  const both = ps(['-File', helper, '-HoldRoot', tree, '-HoldSet', '-HoldClear'])
  check('2c -HoldSet 与 -HoldClear 同给 → exit 2 且锁还在', both.status === 2 && status().status === 3, `exit ${both.status} ${both.out.slice(0, 200)}`)
  const clear = ps(['-File', helper, '-HoldRoot', tree, '-HoldClear'])
  check('2d -HoldClear 后 exit 0、锁没了', clear.status === 0 && status().status === 0, clear.out.slice(0, 200))

  // ── 3 / 4. 启动器集成（临时树里的拷贝；死端口） ──
  const port = await freePort()
  mkdirSync(join(tree, 'scripts'), { recursive: true })
  for (const name of ['start-v5-app.ps1', 'detached-spawn.ps1', 'host-maintenance.ps1']) copyFileSync(join(root, 'scripts', name), join(tree, 'scripts', name))
  const runLauncher = () => ps(['-File', join(tree, 'scripts', 'start-v5-app.ps1'), '-NoOpen'], { DSH_WEB_PORT: String(port) }, 120000)
  ps(['-File', helper, '-HoldRoot', tree, '-HoldSet', '-HoldReason', 'integration'])
  const t0 = Date.now()
  const held = runLauncher()
  check(`3a 有锁 → 启动器 exit 3、打印 held、不打印 GAEA_URL（${((Date.now() - t0) / 1000).toFixed(1)}s）`,
    held.status === 3 && /host start held:/.test(held.out) && /integration/.test(held.out) && !/GAEA_URL=/.test(held.out),
    `exit ${held.status} ${held.out.replace(/\?token=\S+/g, '?token=<redacted>').slice(0, 300)}`)
  ps(['-File', helper, '-HoldRoot', tree, '-HoldClear'])
  const t1 = Date.now()
  const notHeld = runLauncher()
  check(`4 量具有牙：清锁后启动器不再 held（exit ${notHeld.status}，${((Date.now() - t1) / 1000).toFixed(1)}s，走到就绪预算才失败）`,
    notHeld.status !== 3 && !/host start held:/.test(notHeld.out) && /did not come up/.test(notHeld.out) && !/GAEA_URL=/.test(notHeld.out),
    notHeld.out.replace(/\?token=\S+/g, '?token=<redacted>').slice(0, 300))

  // ── 5. 静态：锁在主循环之前 ──
  const text = readFileSync(launcher, 'utf8').split('\n').map((line) => line.split('#')[0]).join('\n')
  const at = (needle) => text.indexOf(needle)
  check('5a 启动器 dot-source host-maintenance.ps1', at(". (Join-Path $root 'scripts\\host-maintenance.ps1')") >= 0)
  const holdAt = at('$hold = Get-HostMaintenanceHold')
  check('5b 判定与 exit 3 都在第一次探测与主循环之前',
    holdAt >= 0 && /if \(\$hold\) \{\s*Write-Output \('host start held: '[^\n]*\n\s*exit 3\s*\}/.test(text)
    && holdAt < at('for ($attempt = 1;') && text.indexOf('exit 3', holdAt) < at('for ($attempt = 1;')
    && !/Start-Detached/.test(text.slice(0, holdAt)))
} finally {
  try { rmSync(tmp, { recursive: true, force: true }) } catch { /* 临时目录清理不影响结论 */ }
}
console.log(`host maintenance: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
