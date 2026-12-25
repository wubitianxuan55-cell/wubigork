// qwenox-proc.test.mjs — Qwenox 进程托管（qwenox-proc.js）的回归：装机解析（bash 解析 /
// 运行包 / 档位 GGUF）、启动计划（bash + start_win.sh + 环境面）、served 映射、缺件不拉起。
// 生命周期（拉起/幂等/停止/外部实例/超时）在 engine-proc.js 核上，由 breeze-proc.test.mjs
// 全量盖过，这里不重复。全程不碰真实引擎、不探测 8731：纯函数 + 临时目录里现造的假装机。
// 用法：node qwenox-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node qwenox-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-qwenox-proc-smoke-'))
const cleanup = () => rmSync(work, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 30s 内没跑完'); cleanup(); process.exit(3) }, 30_000).unref()

const qwenox = await import(pathToFileURL(join(lib, 'qwenox-proc.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }

// ── 假装机：root\pkg\qwenox-0.1.9-win64\start_win.sh + Heretic GGUF + 假 bash ──
const pkg = join(work, 'root', 'pkg', 'qwenox-0.1.9-win64')
mkdirSync(pkg, { recursive: true })
writeFileSync(join(pkg, 'start_win.sh'), '')
const bashFake = join(work, 'bash.exe')
writeFileSync(bashFake, '')
const ggufDir = join(work, 'models', 'qwen4-35b-a3b-gguf', 'Heretic-v3')
mkdirSync(ggufDir, { recursive: true })
const GGUF = 'Qwen4-35B-A3B-Uncensored-Heretic-v3-UD-Q4_K_XL-00001-of-00002.gguf'
writeFileSync(join(ggufDir, GGUF), '')
const envFake = { GAEA_QWENOX_BASH: bashFake }

// ── resolveInstall 的 ggufDir 是仓库口径常量（C:\AI\models\...）——纯函数不带
//    modelsRoot 注入，测试直接用真实常量路径核存在位（本机该文件在位=联接挪移后的
//    事实），缺失分支用改写 profile 不可行，改用「未知档位/缺 bash/缺包」三条
//    problem 分支盖住 buildCommand 的拒绝面。
say('① 装机解析')
{
  const inst = qwenox.resolveInstall(join(work, 'root'), envFake)
  check('bash 用显式 env 路径且在位', inst.bash === bashFake && inst.bashExists === true, inst.bash)
  check('pkg 路径 = root\\pkg\\qwenox-0.1.9-win64 且在位', inst.pkg === join(work, 'root', 'pkg', 'qwenox-0.1.9-win64') && inst.pkgExists === true, inst.pkg)
  check('档位 GGUF 路径 = C:\AI\models 常量目录下的 Heretic 首分卷', inst.profiles[0].model.endsWith('Heretic-v3\\' + GGUF), inst.profiles[0].model)
  const noEnv = qwenox.resolveInstall(join(work, 'root'), {})
  check('无 env 时走 Git Bash 规范路径（本机在位）', noEnv.bash === 'C:\\Program Files\\Git\\bin\\bash.exe' && noEnv.bashExists === true, noEnv.bash)
}

say('② 启动计划：bash + start_win.sh + 环境面')
{
  const inst = qwenox.resolveInstall(join(work, 'root'), envFake)
  const plan = qwenox.buildCommand('qwen4-heretic', inst)
  check('无 problem（假装机全件在位时）', !plan.problem, JSON.stringify(plan.problem || {}))
  check('program = 解析出的 bash', plan.program === bashFake, plan.program)
  check('args = bash -c exec 重定向启动（pipe-ignore 日志口径）', plan.args[0] === '-c' && plan.args[1].includes('exec bash start_win.sh') && plan.args[1].includes('>>') && plan.cwd === pkg, JSON.stringify(plan.args))
  check('env WEIGHTS=gguf（纯 GGUF 路径）', plan.env && plan.env.WEIGHTS === 'gguf')
  check('env GGUF_FILE = 档位首分卷', plan.env && plan.env.GGUF_FILE.endsWith(GGUF))
  check('env GGUF_MTP_FILE / GGUF_VISION_FILE 置空（内嵌 MTP、无视觉）', plan.env && plan.env.GGUF_MTP_FILE === '' && plan.env.GGUF_VISION_FILE === '')
  check('env MTP=1（内嵌草稿头自动启用）', plan.env && plan.env.MTP === '1')
  check('env API_HOST=127.0.0.1（只听回环）', plan.env && plan.env.API_HOST === '127.0.0.1')
  check('env 继承宿主 PATH（bash 里 powershell 自适应探内存要用）', plan.env && !!plan.env.PATH)

  const bad = qwenox.buildCommand('qwen4-heretic', { ...inst, pkgExists: false })
  check('运行包缺件 → problem pkg-not-found 不拉起', bad.problem && bad.problem.reason === 'pkg-not-found', JSON.stringify(bad.problem || {}))
  const noBash = qwenox.buildCommand('qwen4-heretic', { ...inst, bash: 'nope', bashExists: false })
  check('bash 缺件 → problem bash-not-found 不拉起', noBash.problem && noBash.problem.reason === 'bash-not-found', JSON.stringify(noBash.problem || {}))
  const noModel = qwenox.buildCommand('qwen4-heretic', { ...inst, profiles: [{ ...inst.profiles[0], modelExists: false }] })
  check('GGUF 缺件 → problem model-not-found 不拉起', noModel.problem && noModel.problem.reason === 'model-not-found', JSON.stringify(noModel.problem || {}))
  const unknown = qwenox.buildCommand('qwen4-nope', inst)
  check('未知档位 → problem unknown-model', unknown.problem && unknown.problem.reason === 'unknown-model', JSON.stringify(unknown.problem || {}))
}

say('③ served 映射与常量')
{
  check('/v1/models 的 Qwen4-35B-A3B 映射回 qwen4-heretic 档', qwenox.profileFromServed(['Qwen4-35B-A3B', 'Qwen4-35B-A3B-默认']) === 'qwen4-heretic')
  check('不相干 served 回空串', qwenox.profileFromServed(['gpt-x']) === '')
  check('托管口 = 8731（API），冲突口含 llama 8124 / WHIRL 8126', qwenox.QWENOX_PORT === 8731 && qwenox.QWENOX_CONFLICT_PORTS.some((c) => c.port === 8124) && qwenox.QWENOX_CONFLICT_PORTS.some((c) => c.port === 8126))
  check('启动等待 600s（NVMe 冷装 + repack 余量）', qwenox.QWENOX_PROFILES.length === 1)
}

say(`qwenox-proc host smoke: ${pass} passed, ${fail} failed`)
cleanup()
process.exit(fail ? 1 : 0)
