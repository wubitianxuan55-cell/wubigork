// detached-spawn.test.mjs — 启动器脱离 Job 回归（scripts/detached-spawn.ps1，2026-12-28）。
// 背景：ZCode 的 Bash 工具把命令跑在 JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE 的 Job 里且禁 breakaway，
// 启动器用 Start-Process 拉起的宿主 / 旁车 / 看门狗都继承这个 Job，ZCode 一退出就静默全死
// （08:51 事故：无 stderr、无事件、无退出行）。修法 = 调用者在 kill-on-close Job 里时经 WMI
// Win32_Process.Create 建进程（由 WmiPrvSE 创建，在 Job 之外），环境整表显式传递，失败回退 Start-Process。
//
// 本测试真的起进程：探针脚本自报「所在最内层 Job 的 LimitFlags」与一个环境变量，经文件回传。
//   1. Test-KillOnJobClose 回布尔，并记录本环境实况；
//   2. 在 kill-on-close Job 里跑（ZCode Bash 下跑 verify-all 即此态）：Start-Detached 的探针
//      LimitFlags 不含 0x2000（逃出去了）、确实走了 WMI；环境变量传到、工作目录对；
//      两路返回对象都带数字 .Id 且不是数组（状态行不进输出流）；
//   3. 量具有牙（对照）：同态下 -NoWmi 强制 Start-Process，探针 LimitFlags 必含 0x2000
//      ——探针要是分不出 0x2000 与否，第 2 条的「通过」就什么也没证明；
//   4. 回退有路：WMI 拒建（不存在的绝对路径）时打出 falling back、再走到 Start-Process
//      （此处因文件不存在而抛——证明没被 WMI 的失败静默吞掉）；
//   5. 静态守门：start-v5-app.ps1 里不再有裸 Start-Process，四处 spawn 一律经 Start-Detached。
// 在 Job 外跑（手动终端）时第 2b/2g/3 的 Job 相关断言按实况放宽并如实打印，其余照常。
// 用法：node scripts/host-smoke/detached-spawn.test.mjs
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')
const lib = join(root, 'scripts', 'detached-spawn.ps1')
const launcher = join(root, 'scripts', 'start-v5-app.ps1')
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

const tmp = mkdtempSync(join(tmpdir(), 'gaea-detached-'))
const probe = join(tmp, 'probe.ps1')
// 探针：自报最内层 Job 的 LimitFlags（与 detached-spawn.ps1 同一结构）+ 一个环境变量，经文件回传。
// WMI 起的进程有隐藏控制台、stdout 不回流，所以走文件。
writeFileSync(probe, String.raw`param([string]$Out)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct B { public long a, b; public uint LimitFlags; public UIntPtr c, d; public uint e; public UIntPtr f; public uint g, h; }
  [StructLayout(LayoutKind.Sequential)] public struct I { public ulong r1,r2,r3,r4,r5,r6; }
  [StructLayout(LayoutKind.Sequential)] public struct E { public B Basic; public I Io; public UIntPtr m1,m2,m3,m4; }
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr h, int cls, out E info, int cb, out int ret);
  public static string Flags() { E i; int r; if (!QueryInformationJobObject(IntPtr.Zero, 9, out i, Marshal.SizeOf(typeof(E)), out r)) return "nojob"; return "0x" + i.Basic.LimitFlags.ToString("X"); }
}
"@
('flags=' + [P]::Flags() + ' env=' + $env:GAEA_SPAWN_PROBE + ' cwd=' + (Get-Location).ProviderPath) | Out-File -Encoding utf8 $Out
`)

const run = (body) => {
  const script = join(tmp, 'step.ps1')
  writeFileSync(script, ["$ErrorActionPreference = 'Stop'", `. '${lib}'`, ...body].join('\r\n'))
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { encoding: 'utf8', timeout: 90000 })
  return { out: r.stdout || '', err: r.stderr || '', status: r.status }
}
const waitFile = (file, ms = 30000) => {
  const until = Date.now() + ms
  while (Date.now() < until) {
    if (existsSync(file)) return readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    sleep(300)
  }
  return null
}
const flagsOf = (text) => {
  const t = String(text || '')
  const m = /flags=(0x[0-9A-Fa-f]+)/.exec(t)
  return { text: t, kill: !!m && (parseInt(m[1], 16) & 0x2000) !== 0, env: /env=handed-over\b/.test(t), cwd: /cwd=C:\\AI\\Gaea\b/.test(t), flags: m ? m[1] : '?' }
}
const psProbeArgs = (outFile) => `-NoProfile -ExecutionPolicy Bypass -File "${probe}" -Out "${outFile}"`
const first = (s, n = 400) => String(s || '').slice(0, n).replace(/\s+/g, ' ')

try {
  // 1. 探测函数回布尔 + 记录本环境实况
  const t1 = run(["'killOnClose=' + (Test-KillOnJobClose)"])
  const inKillJob = /killOnClose=True/.test(t1.out)
  check('1 Test-KillOnJobClose 回布尔', /killOnClose=(True|False)/.test(t1.out), first(t1.out + t1.err))
  console.log(`      （本环境：${inKillJob ? '在 kill-on-close Job 里（agent 工具的 shell）' : '不在 kill-on-close Job 里（普通终端）'}）`)

  // 2. Start-Detached：逃出 Job + 环境传递 + 返回形状
  const out2 = join(tmp, 'detached.txt')
  const t2 = run([
    "$env:GAEA_SPAWN_PROBE = 'handed-over'",
    `$r = Start-Detached -Exe 'powershell.exe' -Arguments '${psProbeArgs(out2)}' -WorkDir 'C:\\AI\\Gaea'`,
    "'id=' + $r.Id",
    "'isArray=' + ($r -is [array])",
  ])
  const f2 = flagsOf(waitFile(out2))
  check('2a 探针经 Start-Detached 起来了', !!f2.text, first(t2.out + t2.err))
  if (inKillJob) {
    check('2b 在 kill-on-close Job 里：探针不在该 Job（LimitFlags 不含 0x2000）', !!f2.text && !f2.kill, `flags=${f2.flags}`)
    check('2g 在 kill-on-close Job 里确实走了 WMI', /detached spawn via WMI/.test(t2.out), first(t2.out))
  } else {
    console.log(`      （放宽：本环境本就不在 kill-on-close Job 里，探针 LimitFlags=${f2.flags}）`)
  }
  check('2c 环境整表传递（调用者设的变量到了子进程）', f2.env, first(f2.text))
  check('2d 工作目录按 -WorkDir', f2.cwd, first(f2.text))
  check('2e 返回对象带数字 .Id', /id=\d+/.test(t2.out), first(t2.out + t2.err))
  check('2f 状态行不进输出流：返回值不是数组', /isArray=False/.test(t2.out), first(t2.out))

  // 3. 对照：-NoWmi 强制 Start-Process → 探针留在 kill-on-close Job 里（量具有牙）
  const out3 = join(tmp, 'nowmi.txt')
  run([
    "$env:GAEA_SPAWN_PROBE = 'handed-over'",
    `$null = Start-Detached -Exe 'powershell.exe' -Arguments '${psProbeArgs(out3)}' -WorkDir 'C:\\AI\\Gaea' -NoWmi`,
  ])
  const f3 = flagsOf(waitFile(out3))
  if (inKillJob) check('3 量具有牙：-NoWmi（裸 Start-Process）的探针留在 kill-on-close Job（LimitFlags 含 0x2000）', f3.kill, `flags=${f3.flags}`)
  else check('3 Job 外：-NoWmi 路径照常起进程', !!f3.text, first(f3.text))

  // 4. 回退有路：WMI 拒建 → falling back → Start-Process（不存在的文件 → 抛）
  const t4 = run([
    "try { $null = Start-Detached -Exe 'C:\\AI\\Gaea\\no-such-dir\\no-such.exe' -Arguments ''; 'NO_THROW' } catch { 'THREW: ' + $_.Exception.Message.Split([char]10)[0] }",
  ])
  if (inKillJob) check('4a 在 kill-on-close Job 里：WMI 拒建后打出 falling back', /falling back to Start-Process/.test(t4.out), first(t4.out + t4.err))
  check('4b 回退后真的走到 Start-Process（文件不存在 → 抛，而不是静默返回）', /THREW:/.test(t4.out) && !/NO_THROW/.test(t4.out), first(t4.out + t4.err))

  // 5. 静态守门：启动器里没有裸 Start-Process（只允许在 detached-spawn.ps1 的回退行）。
  //    逐行测、只看行内 # 之前的部分（\s 会吃换行，带 m 标志的 ^\s* 会跨行误并，首轮就少数了一处）。
  const codePart = (line) => line.split('#')[0]
  const srcLines = readFileSync(launcher, 'utf8').split(/\r?\n/)
  const bare = srcLines.map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => /\bStart-Process\b/.test(codePart(line)))
  check('5a start-v5-app.ps1 里没有裸 Start-Process（spawn 一律经 Start-Detached）', bare.length === 0, bare.map((b) => `${b.n}: ${b.line.trim()}`).join(' | '))
  check('5b start-v5-app.ps1 dot-source 了 detached-spawn.ps1', /^\s*\. \(Join-Path \$root 'scripts\\detached-spawn\.ps1'\)/m.test(srcLines.join('\n')))
  const spawns = srcLines.filter((line) => /\bStart-Detached\b/.test(codePart(line))).length
  check('5c 六处 spawn 都走 Start-Detached（宿主包装 / natapp 客户端 / 看门狗 / caddy / 开壳 / 开浏览器）', spawns >= 6, `code sites: ${spawns}`)
  const srcLib = readFileSync(lib, 'utf8').split(/\r?\n/)
  const libBare = srcLib.map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => /\bStart-Process\b/.test(codePart(line)) && !/\bWrite-Host\b/.test(line))
  check('5d detached-spawn.ps1 里的 Start-Process 只在回退那一处', libBare.length === 1 && /Start-Process @plain/.test(libBare[0].line), libBare.map((b) => `${b.n}: ${b.line.trim()}`).join(' | '))
  check('5e 启动器仍是纯 ASCII（ps1 BOM 规矩）', !/[^\x00-\x7F]/.test(srcLines.join('\n')) && !/[^\x00-\x7F]/.test(srcLib.join('\n')))
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`detached-spawn: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
