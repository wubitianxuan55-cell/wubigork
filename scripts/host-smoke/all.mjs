// all.mjs — 宿主半边回归一次跑全：各测试自带临时家（DSH_HOME 指临时目录）、
// 假引擎源 + fetch 安全网（只放行假源），不碰真实存储与真实引擎。
//
// 用法：node scripts\host-smoke\all.mjs
// 须在对应插件 build 之后跑（测的是 plugins/*/lib）。
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const gaeaRoot = join(here, '..', '..')
const PLAN = [
  ['dream-gallery.test.mjs', 'plugins/gaea-dream/lib'],
  ['dream-assets.test.mjs', 'plugins/gaea-dream/lib'],
  ['dream-runtime.test.mjs', 'plugins/gaea-dream/lib'],
  ['dream-video.test.mjs', 'plugins/gaea-dream/lib'],
  ['dream-speech.test.mjs', 'plugins/gaea-dream/lib'],
  ['imagegen.test.mjs', 'plugins/gaea-dream/lib'],
  ['sidepanel.test.mjs', 'plugins/gaea-sidepanel/lib'],
  ['feedback.test.mjs', 'plugins/gaea-desktop/lib'],
  // 2026-12-28：工作区归属各端共用的宿主路由（GET / POST 读-改-写口径、越界整单拒、坏文件挪开、缺家 503）
  ['board-assignments.test.mjs', 'plugins/gaea-desktop/lib'],
  ['modelcenter.test.mjs', 'plugins/gaea-modelcenter/lib'],
  ['toolbox.test.mjs', 'plugins/gaea-toolbox/lib'],
  ['memory.test.mjs', 'plugins/gaea-memory/lib'],
  ['gaea-feedback.test.mjs', 'plugins/gaea-feedback/lib'],
  ['pantheon.test.mjs', 'plugins/gaea-pantheon/lib'],
  ['pantheon-chair.test.mjs', 'plugins/gaea-pantheon/lib'],
  ['wubi-inject.test.mjs', 'plugins/dsh-wubi/lib'],
  ['cost-proxy.test.mjs', 'plugins/gaea-cost/lib'],
  ['proposal-proxy.test.mjs', 'plugins/gaea-proposal/lib'],
  ['speech-bridge.test.mjs', 'plugins/gaea-speech/lib'],
  ['breeze-proc.test.mjs', 'plugins/gaea-modelcenter/lib'],
  // llama / qwenox 两份 2026-12-25 落地时只手跑过、没接进本表（verify-all 从没跑过它们）；
  // 2026-12-26 审计补接。
  ['llama-proc.test.mjs', 'plugins/gaea-modelcenter/lib'],
  ['qwenox-proc.test.mjs', 'plugins/gaea-modelcenter/lib'],
  // 2026-12-26 审计：三个对话引擎的内存互斥卫（WHIRL 这一侧此前没有卫）+ 在途登记 +
  // engine-proc 此前没盖到的四条分支（stopOnTimeout:false / spawn 异步 error / 两种 starting /
  // stop 与 start 同窗）。全程假引擎，真引擎开着也能跑。
  ['engine-guards.test.mjs', 'plugins/gaea-modelcenter/lib'],
  // 2026-12-26：向量 / 精排按需引擎托管（embed-proc.js：按需拉起 / 等不及放行 / 外部实例 / 熔断 /
  // 空闲自停 / 巡检不重入 / 停止收尾中重启）+ 模型中心接线（注册表两行、能力绑定迁移、端点）。全程假引擎。
  ['embed-proc.test.mjs', 'plugins/gaea-modelcenter/lib'],
  ['workspace-scaffold.test.mjs', 'plugins/gaea-workspace/lib'],
  ['wenxue-progress.test.mjs', 'plugins/gaea-wenxue/lib'], // 2026-12-26 审计：/gaea/wapi/progress 全链此前零自动化测试
  ['wenxue-prompts.test.mjs', 'plugins/gaea-wenxue/lib'], // 2026-12-26：文学写作契约设置面（/gaea/wapi/contract + 提示变量 + wubi 覆盖读取器）
]
let failed = 0
const summaries = []
for (const [file, lib] of PLAN) {
  const r = spawnSync(process.execPath, [join(here, file), join(gaeaRoot, lib)], { encoding: 'utf8', cwd: gaeaRoot, timeout: 120000 })
  const out = (r.stdout || '') + (r.stderr || '')
  const summary = (out.split(/\r?\n/).find((line) => /passed, \d+ failed/.test(line)) || `（未产出结果，退出码 ${r.status}）`).trim()
  summaries.push(`[${file}] ${summary}`)
  if (r.status !== 0) {
    failed += 1
    console.log(`FAIL ${file}\n` + out.split(/\r?\n/).filter((line) => /FAIL|WATCHDOG/.test(line)).slice(0, 40).join('\n'))
  }
}
for (const line of summaries) console.log(line)
console.log(failed ? `host smoke FAILED（${failed}/${PLAN.length}）` : `host smoke OK（${PLAN.length} 份）`)
process.exit(failed ? 1 : 0)
