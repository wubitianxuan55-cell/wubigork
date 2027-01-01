// launcher-boot-wait.test.mjs — 启动器「等在启动的宿主、不拉第二个」回归（scripts/start-v5-app.ps1，2027-01-01）。
// 背景：桌面壳的宿主守望在宿主消失约 45 秒后调启动器；而冷启动要 40-60 秒激活插件才绑定端口——
// 壳开着的每次刻意重启，第二个启动器都落在「端口还没在听」的窗口里，于是又拉起一个 dsh web，
// 撞口 EADDRINUSE、写出 2497 行的 startup-*.log 诊断后退场（desktop-shell.log 00:28:45Z 实证；
// 留档的五份 startup-*.log 从 12-22 起全是这个形态）。修法 = 端口没在听时先扫一遍进程表：
// 有宽限期内、本端口的 dsh web 进程在启动就等它（Wait-GaeaReady），不再 spawn。
//
//   1. 从启动器源码抽出 Test-DshWebCommandLine / Find-DshWebBooting，在 PowerShell 里以假的进程表
//      （覆写 Get-CimInstance）跑七个用例：年轻的在启动进程 → 回 pid；两个 → 回最新；过宽限 → 0；
//      别的端口 → 0；同名不同程序 → 0；CIM 抛错 → 0（放行到老路）；命令行形状（正斜杠 / 引号 / 无端口）。
//   2. 静态钉子：spawn 之前先过 Find-DshWebBooting，等的那支打「waiting for it instead of starting
//      another」并 Wait-GaeaReady；Test-DshWebProcess 的形状判定走同一个函数。
//   3. 量具有牙（对照）：把宽限判定那一行拿掉再跑同一张假进程表，「过宽限 → 0」必须变红。
// 不起任何进程、不碰 3094。用法：node scripts/host-smoke/launcher-boot-wait.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')
const launcher = join(root, 'scripts', 'start-v5-app.ps1')
let pass = 0, fail = 0
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ', name) } else { fail++; console.log('  FAIL', name, extra) } }

const src = readFileSync(launcher, 'utf8')
const fnText = (name, text = src) => {
  const m = new RegExp('^function ' + name + '\\([\\s\\S]*?^\\}', 'm').exec(text)
  if (!m) throw new Error('start-v5-app.ps1 里找不到函数 ' + name)
  return m[0]
}

// 假进程表：与 CIM 回的对象同形（ProcessId / Name / CommandLine / CreationDate）。
const DSH = 'C:\\AI\\Gaea\\node_modules\\@deepseek-ai/dsh/lib/bin.js'
const cases = {
  young: { ProcessId: 4242, Name: 'node.exe', CommandLine: `"node.exe" "${DSH}" web --host 127.0.0.1 --port 3094 --no-open`, age: 30 },
  younger: { ProcessId: 5252, Name: 'node.exe', CommandLine: `node ${DSH} web --host 127.0.0.1 --port 3094`, age: 5 },
  old: { ProcessId: 6262, Name: 'node.exe', CommandLine: `${DSH} web --host 127.0.0.1 --port 3094`, age: 400 },
  otherPort: { ProcessId: 7272, Name: 'node.exe', CommandLine: `${DSH} web --host 127.0.0.1 --port 3095`, age: 10 },
  notNode: { ProcessId: 8282, Name: 'python.exe', CommandLine: `${DSH} web --host 127.0.0.1 --port 3094`, age: 10 },
}
const obj = (c) => `[pscustomobject]@{ ProcessId = ${c.ProcessId}; Name = '${c.Name}'; CommandLine = '${c.CommandLine.replace(/"/g, '')}'; CreationDate = (Get-Date).AddSeconds(-${c.age}) }`

const harness = (text, mutate = (t) => t) => {
  const find = mutate(fnText('Find-DshWebBooting', text))
  const shape = fnText('Test-DshWebCommandLine', text)
  return [
    "$ErrorActionPreference = 'Stop'",
    '$bootGraceSeconds = 150',
    shape,
    find,
    // 假的 CIM 查询：像真 cmdlet 一样把进程逐个送进管道（别写成 return ,$table——那样外面 @() 收到的是
    // 「一个内含数组的元素」，单元素时靠成员枚举碰巧能过、两个元素就散架，2027-01-01 首跑 2b 就这么红的）
    'function Get-CimInstance { param($ClassName, [string]$Filter, $ErrorAction) if ($script:throwNow) { throw "simulated CIM failure" }; $script:table }',
    `$script:table = @(${obj(cases.young)}, ${obj(cases.younger)}); $flat = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue)`,
    // 形状判定（不碰进程表）
    `$a = Test-DshWebCommandLine '"node.exe" "${DSH}" web --host 127.0.0.1 --port 3094' 3094`,
    `$b = Test-DshWebCommandLine '${DSH} web --host 127.0.0.1 --port 3095' 3094`,
    `$c = Test-DshWebCommandLine '' 3094`,
    `$d = Test-DshWebCommandLine '${DSH} web --host 127.0.0.1' 3094`,
    `$e = Test-DshWebCommandLine 'node C:\\x\\other.js web --port 3094' 3094`,
    // 进程表用例
    `$script:table = @(${obj(cases.young)}); $r1 = Find-DshWebBooting 3094`,
    `$script:table = @(${obj(cases.young)}, ${obj(cases.younger)}); $r2 = Find-DshWebBooting 3094`,
    `$script:table = @(${obj(cases.old)}, ${obj(cases.otherPort)}); $r3 = Find-DshWebBooting 3094`,
    `$script:table = @(${obj(cases.notNode)}); $r4 = Find-DshWebBooting 3094`,
    '$script:throwNow = $true; $r5 = Find-DshWebBooting 3094; $script:throwNow = $false',
    '$script:table = @(); $r6 = Find-DshWebBooting 3094',
    // 对照用：老进程单独在表里（变异体拿掉宽限判定后它会被当成在启动）
    `$script:table = @(${obj(cases.old)}); $r7 = Find-DshWebBooting 3094`,
    "\"a=$a b=$b c=$c d=$d e=$e r1=$r1 r2=$r2 r3=$r3 r4=$r4 r5=$r5 r6=$r6 r7=$r7 flat=$($flat.Count) flatType=\" + $flat[0].GetType().Name",
  ].join('\r\n')
}

const runPs = (scriptText) => {
  const tmp = mkdtempSync(join(tmpdir(), 'gaea-bootwait-'))
  try {
    const file = join(tmp, 'h.ps1')
    writeFileSync(file, scriptText)
    if (/[^\x00-\x7F]/.test(scriptText)) throw new Error('生成的 PowerShell 脚本必须纯 ASCII')
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { encoding: 'utf8', timeout: 60000 })
    const out = (r.stdout || '') + (r.stderr || '')
    const kv = {}
    for (const m of out.matchAll(/\b(a|b|c|d|e|r\d)=(\S+)/g)) kv[m[1]] = m[2]
    const flat = /flat=(\d+) flatType=(\w+)/.exec(out)
    return { kv, out, status: r.status, flat }
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

console.log('launcher-boot-wait.test.mjs')
const good = runPs(harness(src))
check('生成的脚本在 PowerShell 里跑通并回读结果', good.status === 0 && Object.keys(good.kv).length === 12, good.out.split(/\r?\n/).slice(-4).join(' | '))
check('0 假进程表与真 CIM 同形：两个进程收成扁平数组、元素是进程对象（否则下面的 0 / pid 都不作数）', !!good.flat && good.flat[1] === '2' && good.flat[2] === 'PSCustomObject', good.flat && good.flat[0])
const T = (k) => good.kv[k] === 'True', F = (k) => good.kv[k] === 'False'
check('1a 命令行形状：带引号 + 正斜杠的本端口 dsh web 认得', T('a'), good.kv.a)
check('1b 别的端口不认', F('b'), good.kv.b)
check('1c 空命令行不认', F('c'), good.kv.c)
check('1d 没写 --port 的 dsh web 按本端口对待（与监听者身份证同口径）', T('d'), good.kv.d)
check('1e 别的脚本不认', F('e'), good.kv.e)
check('2a 宽限内的在启动进程 → 回它的 pid', good.kv.r1 === '4242', good.kv.r1)
check('2b 两个都在启动 → 回最新的那个', good.kv.r2 === '5252', good.kv.r2)
check('2c 过了宽限的、别的端口的 → 0（走老路：该替换就替换、该起就起）', good.kv.r3 === '0', good.kv.r3)
check('2d 同名命令行但不是 node.exe → 0', good.kv.r4 === '0', good.kv.r4)
check('2e 进程表查询抛错 → 0（放行，不挡启动）', good.kv.r5 === '0', good.kv.r5)
check('2f 表里没有 dsh web → 0', good.kv.r6 === '0', good.kv.r6)
check('2g 单独一个过了宽限的老进程 → 0', good.kv.r7 === '0', good.kv.r7)

// 3. 对照：拿掉宽限判定，同一个老进程就被当成在启动
const mutated = runPs(harness(src, (t) => t.replace(/if \(-not \$proc\.CreationDate -or \$proc\.CreationDate -le \$cut\) \{ continue \}/, '')))
check('3 量具有牙：拿掉宽限判定后「过宽限 → 0」变红（老进程被当成在启动）', mutated.kv.r7 === '6262' && mutated.kv.r1 === '4242', mutated.out.split(/\r?\n/).slice(-2).join(' | '))

// 4. 静态钉子：spawn 之前先扫在启动的宿主；等的那支不 spawn；形状判定只有一个出处
const loopStart = src.indexOf('if (-not (Test-PortOpen $port)) {')
const spawnAt = src.indexOf("$childPid = (Start-Detached -Exe 'cmd.exe' -Arguments $wrapper -WorkDir $root).Id")
const guard = src.slice(loopStart, spawnAt)
check('4a spawn 之前先 Find-DshWebBooting', loopStart > 0 && spawnAt > loopStart && /\$bootingPid = Find-DshWebBooting \(\[int\]\$port\)/.test(guard))
check('4b 等的那支：打出 waiting for it instead of starting another，并 Wait-GaeaReady 等它就绪', /waiting for it instead of starting another/.test(guard) && /if \(Wait-GaeaReady \$port \$bootingPid\) \{ break \}/.test(guard))
check('4c 等不到就 continue 进下一轮（那一轮端口没在听、也没人在启动，才真起）', /\{ break \}\r?\n\s+continue\r?\n\s+\}/.test(guard))
check('4d Test-DshWebProcess 的形状判定走 Test-DshWebCommandLine（监听者与在启动者同一个身份证）', /return \(Test-DshWebCommandLine \(\[string\]\$proc\.CommandLine\) \$p\)/.test(fnText('Test-DshWebProcess')) && /Test-DshWebCommandLine \(\[string\]\$proc\.CommandLine\) \$p/.test(fnText('Find-DshWebBooting')))
check('4e Find-DshWebBooting 失败放行到 0', /catch \{ return 0 \}/.test(fnText('Find-DshWebBooting')))
check('4f 启动器仍是纯 ASCII', !/[^\x00-\x7F]/.test(src))

console.log(`  ${pass} passed, ${fail} failed`)
process.exitCode = fail ? 1 : 0
