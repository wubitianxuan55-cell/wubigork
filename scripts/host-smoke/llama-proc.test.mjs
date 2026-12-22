// llama-proc.test.mjs — Llama 进程托管（llama-proc.js）的回归：装机解析、两档启动计划
//（V4 llamaServerArgs 逐条迁移的旗面）、档位映射、缺件不拉起。生命周期（拉起/幂等/停止/
// 外部实例/超时）在 engine-proc.js 核上，由 breeze-proc.test.mjs 全量盖过，这里不重复。
// 全程不碰真实引擎、不探测 8124：纯函数 + 临时目录里现造的假装机。
// 用法：node llama-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node llama-proc.test.mjs <plugins/gaea-modelcenter/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-llama-proc-smoke-'))
const cleanup = () => rmSync(work, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 30s 内没跑完'); cleanup(); process.exit(3) }, 30_000).unref()

const llama = await import(pathToFileURL(join(lib, 'llama-proc.js')).href)

let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }

// ── 假装机：bin\llama-server.exe + 两档的 GGUF / mmproj / draft ──
const modelsRoot = join(work, 'models')
const binDir = join(work, 'llama-root', 'bin')
mkdirSync(binDir, { recursive: true })
writeFileSync(join(binDir, 'llama-server.exe'), '')
for (const [rel, name] of [
  ['qwen35-uncensored', 'Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P-MTP-r2-whirlfix2.gguf'],
  ['qwen35-uncensored', 'mmproj-Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-f16.gguf'],
  ['qwen4-35b-a3b-gguf\\HauhauCS-Aggressive', 'Qwen4-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf'],
  ['qwen4-35b-a3b-gguf\\HauhauCS-Aggressive', 'mmproj-Qwen4-35B-A3B-Uncensored-HauhauCS-Aggressive-f16.gguf'],
]) {
  const dir = join(modelsRoot, rel)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, name), '')
}

say('① 装机解析：bin 与两档的模型 / mmproj / draft')
{
  const inst = llama.resolveInstall(join(work, 'llama-root'), {}, modelsRoot)
  check('exe 在 bin\\ 下且在位', inst.bin === join(binDir, 'llama-server.exe') && inst.binExists === true, inst.bin)
  check('modelsRoot 原样带回', inst.modelsRoot === modelsRoot)
  const q35 = inst.profiles.find((p) => p.id === 'qwen35')
  const q4 = inst.profiles.find((p) => p.id === 'qwen4')
  check('qwen35：模型在位、mmproj 在位、无外挂 draft（MTP 内嵌）', q35.modelExists === true && q35.mmproj !== null && q35.draft === null, JSON.stringify(q35))
  check('qwen4 无限制版：单文件 GGUF 与 mmproj 在位、无外挂 draft（MTP 头内嵌）', q4.modelExists === true && q4.mmproj !== null && q4.draft === null, JSON.stringify(q4))
  check('档位模型路径落在模型根下', q35.model.startsWith(modelsRoot) && q4.model.startsWith(modelsRoot), `${q35.model}`)

  const none = llama.resolveInstall(join(work, 'nope'), {}, modelsRoot)
  check('没装：exe 标缺失、两档模型仍按路径报（统一模型根独立于装机根）', none.binExists === false && none.profiles.every((p) => p.modelExists === true), JSON.stringify(none.profiles.map((p) => p.modelExists)))

  const noModels = llama.resolveInstall(join(work, 'llama-root'), {}, join(work, 'absent'))
  check('模型根缺失：modelExists 全 false，mmproj/draft 降级 null', noModels.profiles.every((p) => p.modelExists === false && p.mmproj === null && p.draft === null), JSON.stringify(noModels.profiles))

  const explicit = llama.resolveInstall(join(work, 'llama-root'), { GAEA_LLAMA_BIN: join(binDir, 'other.exe') }, modelsRoot)
  check('GAEA_LLAMA_BIN 覆写确切 exe', explicit.bin === join(binDir, 'other.exe') && explicit.binExists === false)
}

say('② 启动计划：qwen35（V4 现役口径）')
{
  const inst = llama.resolveInstall(join(work, 'llama-root'), {}, modelsRoot)
  const plan = llama.buildCommand('qwen35', inst)
  const a = plan.args || []
  const idx = (k) => a.indexOf(k)
  check('程序 = llama-server.exe，cwd = bin 目录（DLL 同驻）', plan.program === inst.bin && plan.cwd === inst.binDir, plan.cwd)
  check('回环监听 8124 + --jinja + -ngl 99', idx('--port') >= 0 && a[idx('--port') + 1] === '8124' && a.includes('--jinja') && a[idx('-ngl') + 1] === '99', JSON.stringify(a))
  check('-m 指向档位 GGUF', a[idx('-m') + 1] === inst.profiles.find((p) => p.id === 'qwen35').model)
  check('ctx 32768 + --reasoning off（服务级关思考）+ -np 1 + --cache-reuse 256', a[idx('--ctx-size') + 1] === '32768' && a[idx('--reasoning') + 1] === 'off' && a[idx('-np') + 1] === '1' && a[idx('--cache-reuse') + 1] === '256')
  check('本机 A/B 赢家旗面：-cram 0 + -ub/-b 2048（UMA 上关 RAM 缓存 + PP 提速）', a[idx('-cram') + 1] === '0' && a[idx('-ub') + 1] === '2048' && a[idx('-b') + 1] === '2048')
  check('--alias qwen35（路由模型 id = --alias）', a[idx('--alias') + 1] === 'qwen35')
  check('spec：--spec-type draft-mtp + --spec-draft-n-max 3，无 -md（无外挂 draft）', a[idx('--spec-type') + 1] === 'draft-mtp' && a[idx('--spec-draft-n-max') + 1] === '3' && !a.includes('-md'))
  check('mmproj 识图编码器随档位带上', a[idx('--mmproj') + 1] === inst.profiles.find((p) => p.id === 'qwen35').mmproj)
  check('不带 --reasoning-format（服务端 auto 解析）与采样旗面（档位未配）', !a.includes('--reasoning-format') && !a.includes('--top-k'))
}

say('③ 启动计划：qwen4（无限制版，思考原生档）')
{
  const inst = llama.resolveInstall(join(work, 'llama-root'), {}, modelsRoot)
  const plan = llama.buildCommand('qwen4', inst)
  const a = plan.args || []
  const idx = (k) => a.indexOf(k)
  const q4 = inst.profiles.find((p) => p.id === 'qwen4')
  check('ctx 131072 + --reasoning auto（思考原生）', a[idx('--ctx-size') + 1] === '131072' && a[idx('--reasoning') + 1] === 'auto')
  check('--reasoning-format deepseek（思考进 reasoning_content）', a[idx('--reasoning-format') + 1] === 'deepseek')
  check('内嵌 MTP：--spec-type draft-mtp + 深度 2（README 通用档），无 -md / --spec-draft-ngl', a[idx('--spec-type') + 1] === 'draft-mtp' && a[idx('--spec-draft-n-max') + 1] === '2' && !a.includes('-md') && !a.includes('--spec-draft-ngl'))
  check('官方思考套件采样旗面原样附加', a.includes('--temp') && a[idx('--top-k') + 1] === '20' && a[idx('--min-p') + 1] === '0.0' && a[idx('--presence-penalty') + 1] === '0.0')
  check('--alias qwen4 + 无限制版 mmproj', a[idx('--alias') + 1] === 'qwen4' && a[idx('--mmproj') + 1] === q4.mmproj)
}

say('④ 缺件与未知档位：给原因不拉起')
{
  const inst = llama.resolveInstall(join(work, 'llama-root'), {}, modelsRoot)
  const noBin = llama.buildCommand('qwen35', { ...inst, binExists: false })
  check('exe 缺失：bin-not-found', noBin.problem?.reason === 'bin-not-found', JSON.stringify(noBin.problem))
  const noModel = llama.buildCommand('qwen35', { ...inst, profiles: inst.profiles.map((p) => p.id === 'qwen35' ? { ...p, modelExists: false } : p) })
  check('档位 GGUF 缺失：model-not-found 且点名路径', noModel.problem?.reason === 'model-not-found' && noModel.problem.error.includes('qwen35'), JSON.stringify(noModel.problem))
  const unknown = llama.buildCommand('qwen5', inst)
  check('未知档位：unknown-model，列出可选', unknown.problem?.reason === 'unknown-model' && unknown.problem.error.includes('qwen35/qwen4'), JSON.stringify(unknown.problem))
}

say('⑤ served id → 档位映射')
{
  check('alias 命中 qwen35', llama.profileFromServed(['qwen35']) === 'qwen35')
  check('alias 命中 qwen4', llama.profileFromServed(['qwen4']) === 'qwen4')
  check('未设 alias 时的 GGUF 路径按文件名归档位', llama.profileFromServed(['C:\\AI\\models\\qwen35-uncensored\\Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive-Q4_K_P-MTP-r2-whirlfix2.gguf']) === 'qwen35')
  check('认不出的 served id 回空串（状态里如实显示）', llama.profileFromServed(['mystery']) === '')
  check('空 served 回空串', llama.profileFromServed([]) === '')
}

cleanup()
console.log(`llama-proc host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
