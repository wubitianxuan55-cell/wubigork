#!/usr/bin/env node
// check-patch-yaml-selfhost-neg.mjs — check-patch-yaml.mjs 里两段守门块的负向自测：把守门块
// 原文从守门脚本里切出来，接上内存里按用例改过的补丁文本，逐用例子进程跑，核对退出码与
// FAIL 行。
//
//   自托管路由块（标记「自托管对话路由必须自带凭据」）十三个用例：原样 / 摘头 ×2 / 头值为空 /
//   头名不对 / cf-aig-authorization / 路由行整条删掉 ×3 / 声明思考线格式却没有 reasoningEfforts ×2。
//   chat allow 对账块（标记「Gaea 根级工具 ↔ chat 预设 allow 对账」；切到 for (const [label, plugins]
//   之前，连带其后的「聊天无文件工具」对账块一起跑）七个用例：原样 / allow 缺 ai_feedback /
//   豁免表里留着已进 allow 的工具 / allow 点名了 write / 预设里挂了 tool-fs 行 / 挂了 MCP 行——
//   后三条是 gaea-workspace「聊天不建树」的前提（2026-12-26 文件树重设计）。
//   文件工具口径块两段（标记「技能与内嵌说明书的旧工具口径」到「自托管对话路由」之前，连带注册
//   对齐块）六个用例（2026-12-27 审计）：原样 / 造价技能带 read_file→read / 方案技能带
//   edit_file → 会话编辑工具 / 内嵌说明书带 move_file 未开通 / 技能带「用 pwsh 跑」/ 造价 main.go
//   少注册一件——这六个旧口径当天在七个技能与内嵌说明书里同时在场，persona 改了、没人守这里。
//   0.4.0 升级钉块（标记「DSH 0.4.0-rc.1 升级钉的两类」到「按预设绑模型」之前）七个用例
//   （2026-12-28 升 DSH 0.4.0-rc.1）：原样 / 主补丁 workflowEngine 隔离回潮 / 挂回 tool-ralph 行 /
//   自建 bundle 补丁引用 dsh-workflow-ptc / 摘掉 product-analytics 的关闭 / 标题模型改成
//   auxiliary / 标题行整条删掉。
//
//   node scripts/check-patch-yaml-selfhost-neg.mjs
//
// 为什么不搭沙箱树（2026-12-22 的事故）：守门脚本支持 GAEA_ROOT 指向沙箱做负向测试，
// `work\tmp-ops-neg\build-sandbox.ps1` 用联接 / 硬链接搭那棵树。当天我往沙箱里换 node_modules
// 覆盖层，脚本带着错误继续跑、透过联接把**真目录**里 dsh-boot-suite 的 package.json 原地覆盖了
// ——pnpm 把包文件硬链接到全局 store，store 里那份同一 inode 一起坏（已按 store 文件名即 SHA512
// 取回原件逐字节复原）。联接搭的树里，任何写操作都可能落到真目录；这两个守门块只读一份补丁
// 文本与各插件源码，根本不需要树——切块在内存里跑，零落盘。守门块靠首行标记定位，标记改了
// 这个脚本会当场报错。
//
// 2026-12-26 审计：本脚本写完后从没被任何链调用（verify-all 不跑它），用例 F 的正则停在
// 12-22 之前——whirl 路由行其后加了 reasoningEfforts 块，F 只删掉半行、剩下半截让 YAML 解析崩，
// 烂了四天没人知道。现已接进 verify-all（check-patch-yaml 之后），用例随守门块同步维护。
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/')
const script = readFileSync(join(root, 'scripts/check-patch-yaml.mjs'), 'utf8')
const real = readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8')

const slice = (startMarker, endMarker) => {
  const a = script.indexOf(startMarker)
  const b = script.indexOf(endMarker, a)
  if (a < 0 || b < 0) throw new Error(`守门块没找到（标记改了，同步改本脚本）：${startMarker} → ${endMarker}`)
  return script.slice(a, b)
}
const selfhostBlock = slice('// ── 自托管对话路由必须自带凭据', "console.log('patch check OK')")
const chatAllowBlock = slice('// ── Gaea 根级工具 ↔ chat 预设 allow 对账', 'for (const [label, plugins] of [')
// 2026-12-27 审计新增的两块：技能/内嵌说明书的旧工具口径 + 两旁车文件工具注册对齐。它们读的是
// root 下的技能目录、内嵌说明书与两个 main.go——用例在系统临时目录里搭最小树（真写文件、
// 不用联接：联接树里写东西会落到真目录，2026-12-22 事故在册）。
const fileToolsBlock = slice('// 技能与内嵌说明书的旧工具口径', '// ── 自托管对话路由必须自带凭据')
// 2026-12-28 升 DSH 0.4.0-rc.1 新增的升级钉块：workflow / ralph 零引用 + 产品遥测两行关闭 +
// 标题模型 primary。块只读 fs / join / root / doc——用例给临时树（W3 在树里放一份带退役件的自建
// bundle 补丁）与按用例改过的补丁文本。
const upgradeBlock = slice('// DSH 0.4.0-rc.1 升级钉的两类', '// 按预设绑模型（v0.3 宿主级')

const WH = "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          Authorization: 'Bearer local'\n"
const HD = "        baseURL: 'http://127.0.0.1:8080/v1'\n        headers:\n          Authorization: 'Bearer local'\n"
// whirl 模型条目的 reasoningEfforts 块（到下一行路由 llama 之前）——用例 G 摘它
const WHIRL_RE = "            reasoningEfforts:\n              off:\n              low: low\n              high: high\n              max: max\n            compat:\n              thinkingFormat: qwen-chat-template\n    - id: llm-pi-ai-llama\n"
const LLAMA_HEAD = '    - id: llm-pi-ai-llama\n'
const QWENOX_HEAD = '    - id: llm-pi-ai-qwenox\n'
const must = (text, needle) => { if (!text.includes(needle)) throw new Error('补丁里找不到锚点（路由行改了，同步改本脚本）：' + needle.slice(0, 50)) }
for (const needle of [WH, HD, WHIRL_RE, LLAMA_HEAD, QWENOX_HEAD, '    - id: llm-pi-ai-whirl\n']) must(real, needle)
/** 删掉以 head 开头、到 nextHead 之前（不含）的整条路由行。 */
const dropRow = (text, head, nextHead) => {
  const a = text.indexOf(head)
  const b = text.indexOf(nextHead, a)
  if (a < 0 || b < 0) throw new Error('整条删路由行失败：' + head.trim())
  return text.slice(0, a) + text.slice(b)
}

// ── 自托管路由块 ──────────────────────────────────────────────────────────
const selfhostCases = [
  ['原样（每条都带头）', real, 0, 'self-hosted routes: llm-pi-ai-herdsman'],
  ['A 摘掉 whirl 的头', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['B 摘掉 herdsman 的头', real.replace(HD, "        baseURL: 'http://127.0.0.1:8080/v1'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-herdsman 没有凭据'],
  ['C 头值为空串', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          Authorization: ''\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['D 头名不对（X-Auth）', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          X-Auth: 'Bearer local'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['E cf-aig-authorization 也算', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          cf-aig-authorization: 'Bearer local'\n"), 0, 'self-hosted routes:'],
  ['F whirl 路由行整条删掉', dropRow(real, '    - id: llm-pi-ai-whirl\n', LLAMA_HEAD), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 不在 insert'],
  ['G1 llama 路由行整条删掉', dropRow(real, LLAMA_HEAD, QWENOX_HEAD), 1, 'FAIL: 自托管路由 llm-pi-ai-llama 不在 insert'],
  ['G2 qwenox 路由行整条删掉', real.replace(new RegExp(QWENOX_HEAD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?(?=\\n- id: llm-pi-ai-glm)'), ''), 1, 'FAIL: 自托管路由 llm-pi-ai-qwenox 不在 insert'],
  // 声明了思考线格式却没有 reasoningEfforts = 62ce6f0 事故形态（绑定带推理档被宿主拒）
  ['H1 whirl 声明 thinkingFormat 却没有 reasoningEfforts', real.replace(WHIRL_RE, "            compat:\n              thinkingFormat: qwen-chat-template\n    - id: llm-pi-ai-llama\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 的模型 qwen35_whirl 声明了 thinkingFormat=qwen-chat-template 却没有 reasoningEfforts'],
]
// llama 的 qwen4 条目：摘掉它的 reasoningEfforts（它紧挨着下一条路由 qwenox 的行首）
{
  const llamaQwen4Re = "            reasoningEfforts:\n              off:\n              low: low\n              high: high\n              max: max\n            compat:\n              thinkingFormat: qwen-chat-template\n    - id: llm-pi-ai-qwenox\n"
  must(real, llamaQwen4Re)
  selfhostCases.push(['H2 llama 的 qwen4 条目声明 thinkingFormat 却没有 reasoningEfforts', real.replace(llamaQwen4Re, "            compat:\n              thinkingFormat: qwen-chat-template\n    - id: llm-pi-ai-qwenox\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-llama 的模型 qwen4 声明了 thinkingFormat=qwen-chat-template 却没有 reasoningEfforts'])
}

// ── chat allow 对账块 ─────────────────────────────────────────────────────
// 用例文件多给三样：fs、root、chatPresetRow（守门块只读它们）。
const chatPrelude = [
  "import fs from 'node:fs'",
  "import { join } from 'node:path'",
  `const root = ${JSON.stringify(root)}`,
]
const allowRowOf = "const allowRow = (chatPresetRow?.config?.plugins || []).find((p) => p.id === 'tool-registry-native')"
const chatCases = [
  ['J 原样（根级工具都在 allow 里）', chatAllowBlock, real, 0, 'chat allow 对账：根级工具'],
  ['K allow 缺 ai_feedback', chatAllowBlock, real.replace(', render_ui, ai_feedback ]', ', render_ui ]'), 1, 'FAIL: chat 预设 tool-registry-native 的 allow 缺 Gaea 根级工具'],
  ['L allow 缺 remember', chatAllowBlock, real.replace('[ web_search, web_fetch, memory_search, remember, render_ui, ai_feedback ]', '[ web_search, web_fetch, memory_search, render_ui, ai_feedback ]'), 1, 'remember〔gaea-memory/lib/index.js〕'],
  ['M 豁免表留着已进 allow 的工具', chatAllowBlock.replace('const CHAT_ALLOW_EXEMPT = {', "const CHAT_ALLOW_EXEMPT = { remember: ' stale ',"), real, 1, 'FAIL: CHAT_ALLOW_EXEMPT 里的工具已在 chat allow 里，豁免表该删：remember'],
]
must(real, ', render_ui, ai_feedback ]')
must(chatAllowBlock, allowRowOf)
// 只改 chat 预设那一段（chat 是补丁里第一个预设行，到 preset-standard 之前）。
const CHAT_HEAD = '    id: chat\n'
const CHAT_END = '- id: preset-standard\n'
const inChat = (text, fn) => {
  const a = text.indexOf(CHAT_HEAD)
  const b = text.indexOf(CHAT_END, a)
  if (a < 0 || b < 0) throw new Error('chat 预设段的锚点变了（同步改本脚本）：' + CHAT_HEAD + CHAT_END)
  return text.slice(0, a) + fn(text.slice(a, b)) + text.slice(b)
}
const CHAT_COMPACTION = '      - id: compaction\n        name: cordis:group\n'
must(real.slice(real.indexOf(CHAT_HEAD), real.indexOf(CHAT_END)), CHAT_COMPACTION)
const noFileBlock = '// ── 聊天无文件工具 ↔ gaea-workspace「聊天不建树」对账'
must(chatAllowBlock, noFileBlock)
chatCases.push(
  ['N allow 点名了 write（聊天有文件工具了）', chatAllowBlock, inChat(real, (s) => s.replace(', render_ui, ai_feedback ]', ', render_ui, ai_feedback, write ]')), 1, 'FAIL: chat 预设挂上了文件类工具（write）'],
  ['O chat 预设挂了 tool-fs 行', chatAllowBlock, inChat(real, (s) => s.replace(CHAT_COMPACTION, "      - id: tool-fs\n        name: '@deepseek-ai/dsh-tool-fs'\n" + CHAT_COMPACTION)), 1, 'FAIL: chat 预设挂上了文件类工具（tool-fs）'],
  ['P chat 预设挂了 MCP 行', chatAllowBlock, inChat(real, (s) => s.replace(CHAT_COMPACTION, "      - id: mcp-x\n        name: '@deepseek-ai/dsh-mcp-client'\n" + CHAT_COMPACTION)), 1, 'FAIL: chat 预设挂上了文件类工具（mcp-x）'],
)

// ── 文件工具口径块（2026-12-27 审计）：六个用例 ──
const realCostMain = readFileSync(join(root, 'sidecar/main.go'), 'utf8')
const realPropMain = readFileSync(join(root, 'sidecar/cmd/gaea-proposal/main.go'), 'utf8')
const cleanSkill = '# demo\n\n文件工具走旁车 read_file / write_file\n'
const fileToolCases = [
  ['Q 原样（技能与说明书无旧口径、注册七件对齐）', {}, 0, 'file-tools registration: cost 与 proposal 同为七件'],
  ['R 造价技能带 read_file→read', { cost: 'read_file→read、write_file→write\n' }, 1, '带旧工具口径'],
  ['S 方案技能带 edit_file → 会话编辑工具', { prop: 'edit_file → 会话编辑工具（edit / write）\n' }, 1, '带旧工具口径'],
  ['T 内嵌说明书带 move_file 未开通', { manual: 'move_file 未开通\n' }, 1, '带旧工具口径'],
  ['U 技能带「用 pwsh 跑」', { cost: '用 pwsh 跑 python\n' }, 1, '带旧工具口径'],
  ['V 造价 main.go 少注册一件', { costMain: realCostMain.replace(/filetools\.NewFileSearchTool\(workRoot\)[^\n]*\n/, '') }, 1, 'FAIL: sidecar/main.go 的文件工具注册与七件清单不一致'],
]

// ── 0.4.0 升级钉块（2026-12-28 升 DSH 0.4.0-rc.1）：七个用例 ──
// 只动主补丁里 preset-standard 行之前的位置与末尾三行覆盖（标题 / 两行遥测）。
const STD_HEAD = '- id: preset-standard\n'
const TELEMETRY_OFF = '- id: product-analytics\n  disabled: true\n'
const TITLE_PRIMARY = '- id: auxiliary-model-session-title\n  config:\n    model: primary\n'
for (const needle of [STD_HEAD, TELEMETRY_OFF, TITLE_PRIMARY]) must(real, needle)
const upgradeCases = [
  ['W0 原样（零退役引用 · 遥测关闭 · 标题 primary）', real, {}, 0, '0.4.0 升级钉：'],
  ['W1 主补丁里 workflowEngine 隔离回潮', real.replace(STD_HEAD, "- id: stray-group\n  name: cordis:group\n  group: true\n  isolate:\n    workflowEngine: true\n" + STD_HEAD), {}, 1, '仍引用已退役的 workflow / ralph 件或 workflowEngine 隔离'],
  ['W2 主补丁里挂回 tool-ralph 行', real.replace(STD_HEAD, "- id: tool-ralph\n  name: '@deepseek-ai/dsh-tool-ralph'\n" + STD_HEAD), {}, 1, '@deepseek-ai/dsh-tool-ralph'],
  ['W3 自建 bundle 补丁里引用 dsh-workflow-ptc', real, { 'plugins/gaea-x/cordis.patch.yml': "- id: x\n  name: '@deepseek-ai/dsh-workflow-ptc'\n" }, 1, 'plugins/gaea-x/cordis.patch.yml 仍引用已退役的 workflow / ralph 件'],
  ['W4 摘掉 product-analytics 的关闭', real.replace(TELEMETRY_OFF, '- id: product-analytics\n'), {}, 1, 'product-analytics 必须显式 disabled: true'],
  ['W5 标题模型改成 automatic', real.replace(TITLE_PRIMARY, '- id: auxiliary-model-session-title\n  config:\n    model: auxiliary\n'), {}, 1, 'auxiliary-model-session-title 必须钉 config.model: primary'],
  ['W6 标题行整条删掉', real.replace(TITLE_PRIMARY, ''), {}, 1, 'auxiliary-model-session-title 必须钉 config.model: primary'],
]

// 用例文件只落系统临时目录（没有联接），跑完即删。
const work = mkdtempSync(join(tmpdir(), 'gaea-selfhost-neg-'))
let bad = 0
const run = (name, lines, wantExit, wantText) => {
  const file = join(work, 'case.mjs')
  writeFileSync(file, lines.join('\n'))
  const r = spawnSync(process.execPath, [file], { encoding: 'utf8' })
  const out = (r.stdout || '') + (r.stderr || '')
  const hit = r.status === wantExit && out.includes(wantText)
  const last = out.trim().split('\n').filter(Boolean).slice(-1)[0] || `(no output, exit ${r.status})`
  console.log(`${hit ? 'PASS' : 'FAIL'}  ${name}  exit=${r.status}  | ${last.slice(0, 160)}`)
  if (!hit) bad += 1
}
try {
  for (const [name, patch, wantExit, wantText] of selfhostCases) {
    run(name, [
      "import { createRequire } from 'node:module'",
      `const require = createRequire(${JSON.stringify(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))})`,
      "const yaml = require('yaml')",
      `const doc = yaml.parse(${JSON.stringify(patch)}, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })`,
      "const ins = doc.find((e) => e.insert)",
      selfhostBlock,
    ], wantExit, wantText)
  }
  for (const [name, block, patch, wantExit, wantText] of chatCases) {
    run(name, [
      "import { createRequire } from 'node:module'",
      ...chatPrelude,
      `const require = createRequire(${JSON.stringify(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))})`,
      "const yaml = require('yaml')",
      `const doc = yaml.parse(${JSON.stringify(patch)}, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })`,
      "const chatPresetRow = doc.find((e) => e.id === 'preset-chat')",
      block,
    ], wantExit, wantText)
  }
  for (const [name, over, wantExit, wantText] of fileToolCases) {
    const tree = mkdtempSync(join(work, 'ft-'))
    const put = (rel, text) => {
      mkdirSync(dirname(join(tree, rel)), { recursive: true })
      writeFileSync(join(tree, rel), text)
    }
    put('plugins/gaea-cost/skills/demo/SKILL.md', over.cost ?? cleanSkill)
    put('plugins/gaea-proposal/skills/demo/SKILL.md', over.prop ?? '# demo\n\n旁车七件\n')
    put('sidecar/internal/costlib/assets/成本测算表-使用说明书.md', over.manual ?? '# 说明书\n')
    put('sidecar/main.go', over.costMain ?? realCostMain)
    put('sidecar/cmd/gaea-proposal/main.go', realPropMain)
    run(name, [
      "import fs from 'node:fs'",
      "import { join } from 'node:path'",
      `const root = ${JSON.stringify(tree.split('\\').join('/'))}`,
      fileToolsBlock,
    ], wantExit, wantText)
  }
  for (const [name, patch, over, wantExit, wantText] of upgradeCases) {
    const tree = mkdtempSync(join(work, 'up-'))
    const put = (rel, text) => {
      mkdirSync(dirname(join(tree, rel)), { recursive: true })
      writeFileSync(join(tree, rel), text)
    }
    put('home/profiles/web/cordis.patch.yml', patch)
    // 块会 readdir plugins/（主树里恒在）：临时树补一个空目录，免得用例死在 ENOENT 上
    mkdirSync(join(tree, 'plugins'), { recursive: true })
    for (const [rel, text] of Object.entries(over)) put(rel, text)
    run(name, [
      "import fs from 'node:fs'",
      "import { createRequire } from 'node:module'",
      "import { join } from 'node:path'",
      `const require = createRequire(${JSON.stringify(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))})`,
      "const yaml = require('yaml')",
      `const root = ${JSON.stringify(tree.split('\\').join('/'))}`,
      `const doc = yaml.parse(fs.readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8'), { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })`,
      upgradeBlock,
    ], wantExit, wantText)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
const total = selfhostCases.length + chatCases.length + fileToolCases.length + upgradeCases.length
console.log(bad ? `patch guard negative: ${bad} case(s) FAILED` : `patch guard negative: ${total} passed`)
process.exit(bad ? 1 : 0)
