// 生成每个审计单元的「机械底数摘要」：docs/code-audit-2026-12-06/machine/units/<ID>.txt
// 用法：node unit-briefs.mjs <仓根>
// 数据来源：同目录上一级的机械扫描结果 + gofuncs.json（gofuncscan 的输出，未入库，需要时重跑）。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const outDir = join(root, "docs/code-audit-2026-12-06/machine/units");
mkdirSync(outDir, { recursive: true });
const read = (f) => readFileSync(join(root, "docs/code-audit-2026-12-06/machine", f), "utf8");
const A = "internal/app/";
const U = [
  { id: "AP1", name: "应用层·主干·装配·路由·引擎目录", re: [new RegExp(`^${A}(app\\.go|app_shutdown|logging|module_|nonnil|debug_probes|app_info|stats_handler|runtime_monitor|advanced_config_ui|websearch_settings|auth_handler|intent_|model_router|modelcatalog|gaea_route_|chat_engine_preflight|gaea_local_services|gaea_background_notice|guardian_caller|project_|chat_handler|office_handler|play_guardrails|managed_engine_|engine_update_check|feature_model_handler|model_engine_handler|local_engine_proc|herdsman_|gaea_herdsman|gpu_perf|imagegen_pressure|imagehub_|bundled_skills)`)] },
  { id: "AP2", name: "应用层·对话·语音·引擎进程", re: [new RegExp(`^${A}(chat_|whisper_|tts_|voice_|breeze_|strata_proc|whirl_proc|qwen35_proc|image_comfyui_proc|pantheon_|shelf)`.replace("chat_", "chat_"))] },
  { id: "AP3", name: "应用层·办公·造价·长文档·编程·微信", re: [new RegExp(`^${A}(office_|gaea_cost_|gaea_workcost|xlsx_|docx_script_caps|guides|gaea_schedule|gaea_cad|programming_web|wx_|weixin_)`)] },
  { id: "AP4", name: "应用层·办公代理界面·会话·子代理·交付·检索", re: [new RegExp(`^${A}(board/|board_|gaea_benchmark|gaea_browser|gaea_dag|gaea_data_backup|gaea_database|gaea_deliverable|gaea_export|gaea_feedback|gaea_file_index|gaea_git|gaea_handler|gaea_journal|gaea_lint|gaea_listdir|gaea_office_batch|gaea_pinned|gaea_preview|gaea_proposal|gaea_resync|gaea_retrieval|gaea_routine_llm|gaea_search_clients|gaea_semantic_search|gaea_session_title|gaea_skill|gaea_spaces|gaea_specialist|gaea_stream_probe|gaea_subagent|gaea_summarize|gaea_task|gaea_templates|gaea_tools|gaea_ui|gaea_unified_search|gaea_usage_overview|gaea_verify|gaea_whisper_proactive|gaea_workbench|gaea_workspace|gaea_xlsx_chart|sidebar_)`)] },
  { id: "AP5", name: "应用层·文学（办公侧的孪生拷贝）", re: [/^internal\/app\/wenxue_/] },
  { id: "AP6", name: "应用层·文档工具·图像·角色库·记忆绑定", re: [new RegExp(`^${A}(gaea_pptx|gaea_xlsx_edit|gaea_docx_edit|gaea_crosslink|gaea_diagram|gaea_pdf|gaea_ocr|gaea_vision|gaea_translate|gaea_image_director|image_|characterlib_|character_|ocr_model|gaea_mnemo)`)] },
  { id: "GA1", name: "代理内核 gaea/agent · 会话 · 轨迹", re: [/^internal\/gaea\/(agent|trajectory)\//] },
  { id: "GA2", name: "工具内核与文件/命令类工具", re: [/^internal\/gaea\/tool\/[^/]+\.go$/, /^internal\/gaea\/tool\/builtin\/(bash|readonly_command|readfile|writefile|editfile|grep|movefile|bgjobs|shellstate|confine|filelock|completestep|ls|workspace|revision|readskill|readspill|hide_window|spacetags|errcode|encoding_helpers|quarantine_list|credential_fence|sessiondir_fence|compact|todo|remember|memory_search|retrieval_clients|sidebar_open|readspill|write_scope)/] },
  { id: "GA3", name: "生成类与领域类工具", re: [/^internal\/gaea\/tool\/builtin\/(diagram_gen|proposal_|schedule_tools|md_validate|webfetch|websearch|browser_|computer_tools|chart_gen|site_plan|format_convert|echart_render|figure_layout|docrender|pyresolve|cad_ask|aifeedback|screenshot|vision|genui_validate|png_phys)/] },
  { id: "GA4", name: "控制面·任务·工作台·技能·插件·钩子·权限·沙箱", re: [/^internal\/gaea\/(control|tasks|workbench|skill|plugin|hook|permission|sandbox)\//] },
  { id: "GA5", name: "造价域 gaea/workcost", re: [/^internal\/gaea\/workcost\//] },
  { id: "GA6", name: "记忆与检索", re: [/^internal\/gaea\/(mnemo|search|semantic|feedback|sessionquery|wssearch|db|retrieval|vecindex)\//] },
  { id: "GA7", name: "配置·装配·供应商", re: [/^internal\/gaea\/(config|boot|provider)\//, /^internal\/config\//] },
  { id: "GA8", name: "上下文视图·方案库·GenUI 校验", re: [/^internal\/gaea\/(contextview|proposal|genui|echartbridge)\//] },
  { id: "GA9", name: "右栏宿主·浏览器·电脑操控", re: [/^internal\/gaea\/(sidebarhost|browser|computer)\//] },
  { id: "GA10", name: "gaea 基础设施小包", re: [/^internal\/gaea\/(archive|attachment|backup|billing|cad|cache|command|context|dag|event|evidence|filefilter|fileindex|fileutil|filewatch|frontmatter|guardian|i18n|jobs|largefile|nilutil|outputstyle|pins|proc|secure|spaces|spill|strutil|telemetry|textsim|vision|wspath)\//] },
  { id: "WH1", name: "轻语域 internal/whisper", re: [/^internal\/whisper\//] },
  { id: "PN1", name: "众神殿 internal/pantheon", re: [/^internal\/pantheon\//] },
  { id: "OF1", name: "办公文档编辑与转换 internal/office + docmd", re: [/^internal\/(office|docmd)\//] },
  { id: "SC1", name: "进度·项目·角色库·旧小说时代小包与类型", re: [/^internal\/(schedule|project|characterlib|chat|scene|maturecraft|skill|taskinbox|core|assistant|style|snapshot|types)\//] },
  { id: "AI1", name: "模型客户端·引擎适配·语音运行时·网络·认证", re: [/^internal\/(ai|modelengine|voice|tts|herdsman|channels|netclient|auth|httpbridge|util|screen|ocr|prompt|intent|routesuggest|skilldistill|skillstats)\//] },
  { id: "FE1", name: "前端·桥接·mock·绑定登记表·legacy api", fe: true, re: [/^frontend\/src\/gaea\/lib\/(bridge|mock)\//, /^frontend\/src\/gaea\/lib\/(bindingNames|legacyBindings|spaceBindings|mappings|drift)\.ts$/, /^frontend\/src\/types\/wails\.d\.ts$/, /^frontend\/src\/api\//, /^frontend\/src\/wenxue\/lib\/(bridge|mock)\//, /^frontend\/src\/wenxue\/lib\/(bindingNames|spaceBindings|bindingSignatures)\.ts$/] },
  { id: "FE2", name: "前端·办公对话流与工作区组件", fe: true, re: [/^frontend\/src\/gaea\/components\/(?!memoryhub\/|capabilities\/)/] },
  { id: "FE3", name: "前端·记忆中枢·能力面板·记忆浏览", fe: true, re: [/^frontend\/src\/gaea\/components\/(memoryhub|capabilities)\//, /^frontend\/src\/components\/memory\//, /^frontend\/src\/pages\/(memory-hub\/|MemoryHubPage)/] },
  { id: "FE4", name: "前端·右栏宿主·上下文界面与 GenUI 接缝（不含 vendor）", fe: true, re: [/^frontend\/src\/gaea\/betterSidebar\//, /^frontend\/src\/gaea\/contextui\/(?!vendor\/)/, /^frontend\/src\/genui\/(?!vendor\/)/] },
  { id: "FE5", name: "前端·办公应用层（App·hooks·store·lib 工具）与壳层样式", fe: true, re: [/^frontend\/src\/gaea\/(App\.tsx|app\/|hooks\/|locales\/|appearance\/|icons\.ts|events\.ts|[a-zA-Z-]+\.css)/, /^frontend\/src\/gaea\/lib\/(?!bridge\/|mock\/|bindingNames|legacyBindings|spaceBindings|mappings|drift)/, /^frontend\/src\/((hooks|stores|utils|lib|layouts|boards|theme|v3|data|types|test|components\/boot)\/|[^/]+\.(css|tsx?)$)/] },
  { id: "FE6", name: "前端·对话页·运行监测·微信·编程·设置页·模型中心·角色库页", fe: true, re: [/^frontend\/src\/pages\/((Chat|Runtime|Weixin|Settings|Programming|ModelCenter|CharacterLibrary|Gaea)Page|runtime|weixin|wxFocus|settings|chat\/|chat-|programming|modelcenter|character-library)/, /^frontend\/src\/(chat-board|chat-workspace|chat-signal-redesign)\.css$/] },
  { id: "FE11", name: "前端·语音运行时·设置面板·顶层共用组件", fe: true, re: [/^frontend\/src\/components\/(settings|chat|boot|evidence|RelationGraph)\//, /^frontend\/src\/components\/[^/]+\.(tsx|ts|css)$/, /^frontend\/src\/voice\//] },
  { id: "FE7", name: "前端·方案库·造价库·生图·角色库", fe: true, re: [/^frontend\/src\/pages\/((ProposalLibrary|CostLibrary|ImageGen)Page|proposal-library|cost-library|cost-database)/, /^frontend\/src\/components\/(imagegen|characterlib)\//] },
  { id: "FE8", name: "前端·众神殿", fe: true, re: [/^frontend\/src\/pages\/(PantheonPage|pantheon)/] },
  { id: "FE9", name: "前端·进度计划模块", fe: true, re: [/^frontend\/src\/schedule\//, /^frontend\/src\/pages\/(SchedulePage|schedule)/] },
  { id: "FE10", name: "前端·文学树（办公前端的整树拷贝）", fe: true, re: [/^frontend\/src\/wenxue\/(?!lib\/(bridge|mock)\/|lib\/(bindingNames|spaceBindings|bindingSignatures)\.ts$)/, /^frontend\/src\/pages\/WenxuePage/] },
];

const all = execFileSync("git", ["ls-files", "-z", "internal", "frontend/src", "scripts"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  .split("\0").filter((f) => f && !/_test\.go$|\.test\.(ts|tsx)$|\.d\.ts$/.test(f) && !f.includes("/vendor/") && !/\/bindings_[^/]*\.go$/.test(f) && /\.(go|ts|tsx|css)$/.test(f));
const size = new Map();
for (const f of all) size.set(f, readFileSync(join(root, f), "utf8").split("\n").length);

const gof = existsSync(join(root, "../gaea-audit/gofuncs.json")) || existsSync("C:/Users/wubi/AppData/Local/Temp/gaea-audit/gofuncs.json")
  ? JSON.parse(readFileSync("C:/Users/wubi/AppData/Local/Temp/gaea-audit/gofuncs.json", "utf8")) : [];
const dead = read("deadcode-sum.txt").split("\n").filter((l) => /^internal\/|^scripts\//.test(l));
const dep = read("go-deppkgs.txt").split("\n");
const twins = read("func-twins.txt").split("\n").filter((l) => /^\s*\d+%\t/.test(l));
const twinDiff = read("twin-diff.txt").split("\n").filter((l => /^\s*\d+%\t/.test(l)));
const css = read("css-dead.txt").split("\n");
const pure = read("app-pure.txt").split("\n").filter((l => /^\d+\t\(\d+ 个包级函数/.test(l)));
const bindings = read("dead-bindings.txt").split("\n");
const covered = new Set();
let uncovered = [];
for (const u of U) {
  const files = all.filter((f) => u.re.some((r) => r.test(f)));
  files.forEach((f) => covered.add(f));
  const loc = files.reduce((a, f) => a + size.get(f), 0);
  const top = files.sort((a, b) => size.get(b) - size.get(a)).slice(0, 25).map((f) => `${size.get(f)} ${f}`);
  const inU = (f) => u.re.some((r) => r.test(f.replace(/\\/g, "/")));
  const big = gof.filter((x) => x.nlines >= 150 && inU(x.file)).sort((a, b) => b.nlines - a.nlines).map((x) => `${x.nlines} 行/分支 ${x.branches} ${x.file}:${x.line} ${x.recv ? "(" + x.recv + ")." : ""}${x.name}`);
  const dl = dead.filter((l) => inU(l));
  const dp = dep.filter((l) => /^internal\//.test(l) && inU(l.split("\t")[0]));
  const tw = twins.filter((l) => { const m = l.match(/(internal\/[^ ]+):(\d+)/g) || []; return m.some((s) => inU(s.replace(/:\d+$/, ""))); });
  const td = u.fe ? twinDiff.filter((l) => inU("frontend/src/wenxue/" + l.split("\t")[2])) : [];
  const cs = u.fe ? css.filter((l) => /^[a-z]/.test(l) && l.includes(" 行\t") && inU("frontend/src/" + l.split("\t")[0])) : [];
  const pu = pure.filter((l) => inU(l.split("\t")[2] || ""));
  const bd = u.fe ? bindings.filter((l) => /^(## |Breeze|Character|Chat|Delete|Engine|Gaea|Get|Open|Strata|Update|Voice|Wenxue|Whirl)/.test(l)).slice(0, 80) : [];
  const out = [
    `单元 ${u.id} · ${u.name}`,
    `足迹：${u.re.map((r) => r.source.replace(/\(\?![^)]*\)/g, "(排除…)")).join("  |  ")}`,
    `非测试源文件 ${files.length} 个，共 ${loc} 行`,
    "",
    "## 最大的 25 个文件（行数 路径）",
    ...top,
    "",
    `## ≥150 行的函数（${big.length} 个）`,
    ...big.slice(0, 40),
    "",
    `## deadcode 报的不可达函数（${dl.length} 条）`,
    ...dl,
    "",
    "## 包依赖图里的条目",
    ...dp,
    "",
    `## Go 函数级孪生/克隆对（涉及本单元的，${tw.length} 对）`,
    ...tw,
  ];
  if (u.fe) {
    out.push("", `## 文学树 ↔ 办公树配对（本单元文件，相似度升序，前 60）`, ...td.slice(0, 60));
    out.push("", "## CSS 零引用（本单元）", ...cs, ...css.filter((l) => l.startsWith("第一方 CSS")));
    out.push("", "## 绑定面普查摘要", ...bd);
  }
  if (pu.length) out.push("", "## internal/app 包级函数（纯逻辑下沉候选）", ...pu);
  out.push("", "## 全局：绑定面普查与改动热度见 machine/dead-bindings.txt、machine/app-pure.txt");
  writeFileSync(join(outDir, `${u.id}.txt`), out.join("\n") + "\n");
  console.log(`${u.id}\t${files.length} 文件\t${loc} 行\t大函数 ${big.length}\tdeadcode ${dl.length}`);
}
uncovered = all.filter((f) => !covered.has(f) && !f.startsWith("scripts/")).sort((a, b) => size.get(b) - size.get(a));
writeFileSync(join(outDir, "_REST.txt"), ["未归入任何单元的非测试源文件（行数 路径）", ...uncovered.map((f) => `${size.get(f)} ${f}`)].join("\n") + "\n");
const loc = uncovered.reduce((a, f) => a + size.get(f), 0);
console.log(`\n未归入任何单元的文件 ${uncovered.length} 个 ${loc} 行`);
const byDir = new Map();
for (const f of uncovered) {
  const d = f.split("/").slice(0, f.startsWith("internal/") ? 3 : 2).join("/");
  byDir.set(d, (byDir.get(d) || 0) + size.get(f));
}
for (const [d, n] of [...byDir].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${n}\t${d}`);
