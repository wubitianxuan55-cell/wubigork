// all.mjs — 自建面板渲染冒烟一次跑全：在 jsdom 里真渲染各面板（宿主同款加载器壳，
// UI 原语用 stub，fetch 用场景数据），按场景点页签/填表/确认并断言。抓的是
// 「构建通过、浏览器里执行到才炸」的那一类（未定义标识符、漏解构 prop、null 列表）。
//
// 用法：GAEA_SMOKE_NODE_MODULES=<依赖目录>/package.json node scripts\panel-smoke\all.mjs
// 依赖目录：工作区之外任意目录里 npm i react@18 react-dom@18 jsdom@24（见 run.mjs 头注）。
// 须在各面板 build.mjs 之后跑（渲染的是 lib/client.js）。
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const PLAN = [
  ['dream.mjs', []], ['dream.mjs', ['--variant=resume']], ['dream.mjs', ['--variant=resume-fail']],
  // 众神殿议题慢载入（占位 → 露「重新连接」→ 点后画布出）；造价 / 方案的启动器变体
  // （--variant=launch）随启动器面板于 2026-12-28 撤下，板块首页的三个变体在 board-home.mjs
  ['modelcenter.mjs', []], ['toolbox.mjs', []], ['toolbox.mjs', ['--variant=pending']],
  ['cost.mjs', []],
  ['proposal.mjs', []],
  ['wenxue.mjs', []], ['sidepanel.mjs', []],
  ['wenxue-contract.mjs', []], // 2026-12-26：设置面板「文学写作契约」节（读默认 → 保存 → 恢复本段默认）
  ['feedback.mjs', []],
  ['board-home.mjs', []], ['board-home.mjs', ['--variant=empty']], ['board-home.mjs', ['--variant=offline']], ['board-home.mjs', ['--variant=late-host']], // 2026-12-28：点板块不再新建会话——板块首页的挂载 / 三个动作 / 空态 / 宿主路由不在时的本地口径 / 路由晚于页面起来时旧数据不被冲掉
  ['board-home.mjs', ['--variant=fresh-profile']], // 2026-12-28：全新配置对着健康宿主表——第一次同步做完之前 synced() 为假、不发任何按键写入
  ['assign-panel.mjs', []], // 2026-12-28：归属各端共用——归属面板经宿主路由读写、别的端改了跟着重画
  ['home-split.mjs', []], ['phone.mjs', []], ['phone-reader.mjs', []], // 手机模式：独立首页树、外壳层（底栏 / 沉浸申请 / 「更多 → 设置」直达）与文学阅读室手机形态
  // 2027-01-01 左列交还官方 ui-sidebar：悬浮导轨 + 板块行为层（注册面 / 点板块 / 树过滤 / 隐私 / 建书链 / 新会话策略 / 板块跟随 / 收起态 / rAF 兜底 / 自动归入）；
  // late-host = 宿主归属路由晚到时第一次同步前不归入、新会话策略不凭空建工作区
  ['sidebar.mjs', []], ['sidebar.mjs', ['--variant=late-host']],
  ['shell-bridge.mjs', []], // 壳的任务提醒桥：在跑数 / 答完 / 等确认的报文序列与点通知回来的打开动作
  // 2026-12-27 桌面壳：同一座桥认 GaeaDesktop 标记；没有壳标记的普通浏览器不装（负向对照）
  ['shell-bridge-desktop.mjs', []], ['shell-bridge-none.mjs', []],
  ['memory.mjs', []], ['memory.mjs', ['--variant=error']],
  ['pantheon-v5.mjs', []], ['pantheon-v5.mjs', ['--variant=live']], ['pantheon-v5.mjs', ['--variant=error']], ['pantheon-v5.mjs', ['--variant=slowIssue']],
  ['pantheon-v5.mjs', ['--variant=continued']], // 2026-12-27：同室续议（父场 → 续议场次 → 回父场的跳转）
  ['pantheon-v5.mjs', ['--variant=fresh-profile']], // 2026-12-28：全新配置下众神殿的归入等共享模块同步完再读表（并进原有归属，不冲掉）
  ['pantheon-topology.mjs', []],
]
let failed = 0
const summaries = []
for (const [scenario, extra] of PLAN) {
  const r = spawnSync(process.execPath, [join(here, 'run.mjs'), join(here, scenario), ...extra], { encoding: 'utf8' })
  const out = (r.stdout || '') + (r.stderr || '')
  const summary = (out.split(/\r?\n/).find((line) => /passed, \d+ failed/.test(line)) || `（未产出结果，退出码 ${r.status}）`).trim()
  summaries.push(summary)
  if (r.status !== 0) {
    failed += 1
    console.log(`FAIL ${scenario} ${extra.join(' ') || ''}\n` + out.split(/\r?\n/).filter((line) => /FAIL|·|^\s+at /.test(line)).slice(0, 40).join('\n'))
  }
}
for (const line of summaries) console.log(line)
console.log(failed ? `panel smoke FAILED（${failed}/${PLAN.length} 个场景）` : `panel smoke OK（${PLAN.length} 个场景）`)
process.exit(failed ? 1 : 0)
