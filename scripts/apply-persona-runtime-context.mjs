#!/usr/bin/env node
// apply-persona-runtime-context.mjs — 一次性落主补丁四处改动（2026-12-27 四板块自测批 A8 + C1），
// 落盘即触发热重载（约 2 秒）——所以单独成脚本：qwenox 或按需向量 / 精排引擎在跑时别落
//（重载清宿主的引擎托管登记：按需拉起的 bge 两个会失去登记、不再空闲自停），等它们停了
// 或用户下令冷重启时先跑本脚本再重启。幂等：已落过就原样退出。
//
//   node scripts/apply-persona-runtime-context.mjs            落盘
//   node scripts/apply-persona-runtime-context.mjs --dry-run  只打印将要改的四处，不写
//
// 改什么（根因与依据见 docs/gaea-next-stage-optimization-plan-2026-12-27.md 的 A8 / C1 与
// .gaea/progress.md 2026-12-27 节）：
//   ① code / cost / proposal / wenxue 四个带工具的板块预设，persona 的
//      includeRuntimeContext: false → true。上游 persona 件据此 suppressRuntimeContext()，
//      把该预设作用域全部「可选」运行时上下文整批掐掉——沙箱档位
//      （Current DSH file policy）与审批策略两句说明此前在 Gaea 板块会话里全丢（真实会话
//      日志核实：只有原生 standard 预设的会话带这两句）。官方 chat / minimal 是无工具预设才
//      这么配；chat 与众神殿不动。
//   ② 编程预设【V5·工具面说明】按实测装配面的真实工具名重写（原按插件 id 写的
//      tool_pwsh / tool_fs / tool_web / tool_cordis / tool_document 都不是工具名；
//      exit_plan_mode 不在工具面），并补一句权限档位怎么读。
//   ③ 造价预设「没有〈语义〉同义召回」改为混合检索的现行口径（2026-12-26 已接向量 + 精排）。
import { tmpdir } from 'node:os'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const file = join(root, 'home', 'profiles', 'web', 'cordis.patch.yml')
const dry = process.argv.includes('--dry-run')
let s = readFileSync(file, 'utf8')
const changes = []

function once(label, from, to) {
  const n = s.split(from).length - 1
  if (n !== 1) {
    if (n === 0 && s.includes(to)) {
      changes.push(`（已落）${label}`)
      return
    }
    throw new Error(`${label}：锚点出现 ${n} 次（应为 1）——主补丁结构与写脚本时不同，先人工核对`)
  }
  s = s.replace(from, to)
  changes.push(`已改：${label}`)
}

// ② 编程预设工具面说明
once('编程预设【V5·工具面说明】',
  '【V5·工具面说明】本会话是 Gaea 编程板块。命令行 tool_pwsh（Windows；非 Windows 为 tool_bash）、文件 tool_fs 与检索 tool_fs_search、后台作业 tool_jobs / 定时 tool_schedule、网页 tool_web（fetch 开）、插件面 tool_cordis、产物交付卡 present、文档 tool_document、技能 skill、子代理族 subagent / subagent_fork / workflow（复杂任务可派发）、提问 ask_user_question、任务清单 todo_write、目标 goal、计划模式（plan-mode 组，审批流走 exit_plan_mode）、',
  '【V5·工具面说明】本会话是 Gaea 编程板块。工具按组认（以下是 2026-12-27 实测装配面的真实工具名，一律以本回合实际装配的 schema 为准）：命令行 pwsh（Windows；非 Windows 为 bash），后台作业 job_list / job_output / job_kill，定时 schedule_create / schedule_edit / schedule_list / schedule_view；文件 read / write / edit / apply_patch / read_image，检索 glob / grep；网页 web_fetch / web_search；插件面 cordis_inspect / plugin_manager；右侧栏界面文档 render_ui / validate_dsh_ui / sidebar_open（把交互界面画进会话右栏，不是办公文档）；技能 skill；子代理族 subagent / subagent_fork / workflow（复杂任务可派发），list_agents / wait_agent / send_message 看进度传话、list_subagent_models 选子代理模型；ask_user_question 提问；todo_write 任务清单；goal 族 create_goal / update_goal / get_goal；present 产物交付卡；remember / memory_search 记忆、ai_feedback 工程反馈。计划模式由用户在界面上切换会话模式才进入，不是常驻工具——平时立计划用 todo_write 或把计划写进回复。Visio 四件（visio_draw / visio_connect / visio_export / visio_view）、电脑操控 cua_run_code 等上游扩展按会话装配。【权限】现行档位看运行时上下文里的 Current DSH file policy 与 Approval 两句（默认 danger-full-access：文件沙箱不限制、不弹审批）——没有审批兜底时，删除 / 覆盖 / 推送这类不可逆动作先把范围说清、用户点头再做。')

// ③ 造价预设检索口径
once('造价预设检索口径',
  '与 V4 不同，本版本关键词检索只走字面匹配路（编码精确优先、名称或规格含词即召回），没有〈语义〉同义召回。',
  '关键词检索是混合路——编码精确优先，名称 / 规格含词的字面命中，加上本机向量近义召回与精排（引擎按需拉起、会话建立时后台预热，头一回检索可能多等几秒；没绑定引擎时只有字面路）；行话俗名（「铲车」这类库里没有的叫法）向量模型不认，用规范名或库里已有的叫法。')

// ① 四个带工具的板块预设：运行时上下文放开
const NOTE = [
  '              # 2026-12-27：上游 persona 的 includeRuntimeContext=false 会掐掉本预设作用域',
  '              # 全部「可选」运行时上下文——沙箱档位与审批策略两句说明此前在 Gaea 板块',
  '              # 会话里全丢（自测批 C1）。官方 chat / minimal 是无工具预设才这么配；带工具',
  '              # 跑的板块预设一律 true（chat / 众神殿不动）。',
  '              includeRuntimeContext: true',
].join('\n')
for (const pid of ['code', 'cost', 'proposal', 'wenxue']) {
  const at = s.indexOf(`        id: ${pid}\n`)
  if (at < 0) throw new Error(`找不到预设 id: ${pid}`)
  const line = '              includeRuntimeContext: false\n'
  // 只在本预设自己的范围内找（到下一个预设的 id 行为止）——全文件找会在已落后摸到别家
  // 的 false 行，或因一条不剩而误报「结构变了」。
  const next = s.indexOf('\n        id: ', at + 1)
  const end = next < 0 ? s.length : Math.min(next, at + 60000)
  const block = s.slice(at, end)
  if (block.includes(NOTE)) {
    if (block.includes(line)) throw new Error(`预设 ${pid} 既落了 includeRuntimeContext: true 又留着 false（结构变了）`)
    changes.push(`（已落）预设 ${pid}`)
    continue
  }
  const rel = block.indexOf(line)
  if (rel < 0) throw new Error(`预设 ${pid} 的 persona 里找不到 includeRuntimeContext: false（结构变了）`)
  const i = at + rel
  s = s.slice(0, i) + NOTE + '\n' + s.slice(i + line.length)
  changes.push(`已改：预设 ${pid} 的 includeRuntimeContext → true`)
}

console.log(changes.join('\n'))
if (dry) {
  const preview = join(tmpdir(), 'gaea-cordis.patch.preview.yml')
  writeFileSync(preview, s)
  console.log(`--dry-run：没写主补丁；预览落 ${preview}`)
} else {
  writeFileSync(file, s) // 一次性写盘 = 一次热重载
  console.log('已写主补丁（约 2 秒后热重载）——接着核：宿主探活 401、三个旁车进程还在、boot 日志无报错。')
}
