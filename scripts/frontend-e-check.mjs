#!/usr/bin/env node
/**
 * gaea 前端 E 系列回归守卫（无前端测试框架时的静态不变式检查）。
 *  - E16: QUICK_REPLIES 常量化必须在模块顶层（合并后指向 ChatPage，不得插进组件体内）
 *  - E22: 降级态必须禁用 AI 控制台自定义入场动画
 *  - E23: WebView2 rAF 帧率降级（main.tsx 检测 + index.css antd motion 禁用）
 *  - E24: 记忆中枢网络视图挂载 + 3D 脑舞台的 three 依赖声明（缺依赖会白屏）
 *  - E25: 聊天×轻语合并不变量（单一入口 ChatSend / localStorage 迁移 / 菜单无独立轻语 /
 *         QUICK_REPLIES 单源）
 *  - E26: 壳层空间切换=纯导航（1B 拍板 2026-09-10：switchSpace 零桥接，不打断在跑的活）
 *  - E27: Go 绑定面变参禁令（v4.237 定论：Wails v2.13 变参绑定不可用——unmarshal/reflect 双口径矛盾，静默坏死）
 *
 * 任一检查失败 → 非零退出，CI 拦截。
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = false;
const ok = (msg) => console.log(`   PASS ${msg}`);
const bad = (msg) => {
  failed = true;
  console.error(`   FAIL ${msg}`);
};

// 读不到文件记一条带路径的 FAIL 并返回空串，不让异常打断整份守卫。
// 2026-11-29 记忆中枢重做删了 GraphView.tsx，E24 的 readFileSync 直接 ENOENT 崩溃，
// E25–E27 跟着不跑，ci.ps1 的这一步自此失败；各批只跑定向门禁，没人撞上。
const read = (rel) => {
  try {
    return readFileSync(path.join(root, rel), "utf8");
  } catch (err) {
    bad(`守卫读取失败：${rel} 不存在或不可读（${err.code ?? err.message}）——文件移动或删除时须同步更新本守卫`);
    return "";
  }
};

const section = (name) => console.log(`\n[${name}]`);

// E16: QUICK_REPLIES 模块顶层（拆分后位于 ChatComposer，ChatPage 导入）
section("E16 QUICK_REPLIES 常量化位置");
{
  const src = read("frontend/src/components/chat/ChatComposer.tsx");
  const declIdx = src.indexOf("const QUICK_REPLIES = [");
  // v4.366：组件改为 const ChatComposerInner 声明 + 文件尾 React.memo 导出
  const compIdx = Math.max(src.indexOf("export const ChatComposer:"), src.indexOf("const ChatComposerInner: React.FC"));
  if (declIdx < 0) bad("ChatComposer.tsx 找不到 QUICK_REPLIES 声明");
  else ok("QUICK_REPLIES 声明存在");
  if (compIdx < 0) bad("ChatComposer.tsx 找不到组件声明（无法校验作用域）");
  else if (declIdx >= 0 && declIdx > compIdx) {
    bad("QUICK_REPLIES 声明在组件之后——可能被插回组件体内");
  } else if (declIdx >= 0) {
    ok(`QUICK_REPLIES 在组件声明之前（模块顶层，行 ${src.slice(0, declIdx).split("\n").length}）`);
  }
}

// E22: 降级态禁用 AI 控制台入场动画
section("E22 AI 控制台降级动画");
{
  const css = read("frontend/src/index.css");
  if (css.includes("html.gaea-raf-degraded .ai-console-panel")) {
    ok("gaea-raf-degraded 覆盖 .ai-console-panel");
  } else {
    bad("index.css 缺少 .ai-console-panel 降级规则（控制台可能卡在入场首帧）");
  }
}

// E23: WebView2 rAF 帧率降级
section("E23 rAF 帧率降级");
{
  const ts = read("frontend/src/main.tsx");
  const css = read("frontend/src/index.css");
  const hasDetect =
    ts.includes("gaea-raf-degraded") &&
    ts.includes("window.setTimeout(() => cb(start + 16), 16)") &&
    ts.includes("fps < 30");
  if (hasDetect) ok("main.tsx rAF 帧率检测 + setTimeout 模拟降级存在");
  else bad("main.tsx 缺少 rAF 降级探测/模拟（下拉可能打不开）");

  const hasEnter =
    css.includes("html.gaea-raf-degraded [class*='ant-slide-up-enter']") &&
    css.includes("animation: none !important");
  const hasLeave =
    css.includes("html.gaea-raf-degraded [class*='ant-slide-up-leave']") &&
    css.includes("display: none !important");
  if (hasEnter) ok("antd 弹层 enter 动画已禁用（立即显示）");
  else bad("index.css 缺少 antd 弹层 enter 降级规则");
  if (hasLeave) ok("antd 弹层 leave 动画已禁用（立即隐藏）");
  else bad("index.css 缺少 antd 弹层 leave 降级规则");
}

// E24: 记忆中枢网络视图挂载 + 3D 脑舞台依赖
// 沿革：GraphView 曾用 3d-force-graph（误装底层库会白屏），本节原守它的初始化写法。
// 2026-11-29 记忆中枢按「脑舞台」重做后：中枢网络视图是 Canvas 2D 的 NeuralView
// （pages/memory-hub）；3D 活体脑是 MemoryAtlasStage（three.js），供语音板块的
// VoiceMemoryBrainLayer 使用。不变量不变：视图挂载不得丢，3D 依赖必须声明。
section("E24 记忆中枢网络视图挂载 + 3D 脑舞台依赖");
{
  const mhp = read("frontend/src/pages/MemoryHubPage.tsx");
  const atlas = read("frontend/src/gaea/components/memoryhub/MemoryAtlasStage.tsx");
  const brain = read("frontend/src/voice/components/VoiceMemoryBrainLayer.tsx");
  const pkg = read("frontend/package.json");
  if (mhp.includes('from "./memory-hub/NeuralView"')) ok("MemoryHubPage 已挂载 NeuralView（神经网络视图）");
  else bad("MemoryHubPage 未引用 ./memory-hub/NeuralView（中枢网络视图丢失）");
  if (atlas.includes('import * as THREE from "three"') && brain.includes("MemoryAtlasStage")) {
    ok("MemoryAtlasStage 使用 three，VoiceMemoryBrainLayer 已挂载");
  } else {
    bad("3D 脑舞台接线异常（MemoryAtlasStage 应 import three，VoiceMemoryBrainLayer 应挂载它）");
  }
  if (pkg.includes('"three":')) ok("package.json 声明 three 依赖");
  else bad("package.json 缺少 three 依赖（MemoryAtlasStage 会白屏）");
}

// E25: 聊天×轻语合并不变量
section("E25 聊天×轻语合并");
{
  const chatPage = read("frontend/src/pages/ChatPage.tsx");
  const stream = read("frontend/src/hooks/useChatStream.ts");
  const utils = read("frontend/src/pages/chat/utils.ts");
  const layout = read("frontend/src/layouts/MainLayout.tsx");
  const models = read("frontend/wailsjs/go/models.ts");
  const bindings = read("frontend/wailsjs/go/app/ChatB.d.ts");

  // 统一入口沿革：v4.174 聊天×轻语合并后为非流式 app.ChatSend；2026-11-01（3a9eac08
  // 语音日全线合流）起发送改走流式入口 ChatStreamPlain / ChatStreamPersona（分支
  // 重发走 ChatStreamPlainAt / ChatRegenerate），ChatSend 前端已无调用方。此后本节
  // 一直按旧入口判红，没人跑全量 ci.ps1 所以五周没被发现。
  // 不变量不变：聊天发送只经 bridge 的流式入口，不直调 wailsjs，也不回落非流式旧入口。
  const streamEntries = [
    "app.ChatStreamPlain(", "app.ChatStreamPersona(", "app.ChatStreamPlainAt(", "app.ChatRegenerate(",
  ];
  const legacyEntries = ["app.ChatSend(", "App.ChatSend(", "app.Chat(", "wailsApp("];
  const missing = streamEntries.filter((k) => !stream.includes(k));
  const legacy = legacyEntries.filter((k) => stream.includes(k));
  if (missing.length === 0 && legacy.length === 0) {
    ok("useChatStream 发送走统一流式入口（ChatStreamPlain / ChatStreamPersona 及分支重发两入口）");
  } else {
    bad(
      `useChatStream 聊天入口异常（流式入口缺失：${missing.join(" ") || "无"}；` +
        `旧入口或直调命中：${legacy.join(" ") || "无"}）`,
    );
  }

  if (
    (utils.includes("app.ChatImportTopic(") || utils.includes("App.ChatImportTopic(")) &&
    utils.includes("localStorage.removeItem(")
  ) {
    ok("旧 localStorage 话题迁移 chat.db 存在且清理本地键");
  } else {
    bad("chat/utils 缺少 localStorage → ChatImportTopic 迁移路径");
  }

  // QUICK_REPLIES 单源在 ChatComposer（E16 守其声明位置）；ChatPage 只导入、不另声明。
  if (
    chatPage.includes("import { ChatComposer, QUICK_REPLIES } from '../components/chat/ChatComposer'") &&
    !chatPage.includes("const QUICK_REPLIES")
  ) {
    ok("ChatPage 从 ChatComposer 导入 QUICK_REPLIES（单源）");
  } else {
    bad("ChatPage 应从 ChatComposer 导入 QUICK_REPLIES 且不另声明（单源不变量）");
  }

  if (layout.includes("'whisper'")) bad("MainLayout 仍残留独立 whisper 页面入口");
  else ok("MainLayout 已移除独立轻语页面入口");

  if (models.includes("preview: string") && models.includes("export class ChatMessageInput")) {
    ok("chat.Topic.preview + ChatMessageInput 绑定已生成");
  } else {
    bad("wailsjs 绑定缺少 chat.Topic.preview / ChatMessageInput（需 wails generate module）");
  }

  if (bindings.includes("ChatImportTopic") && bindings.includes("ChatTopicSetMode")) {
    ok("ChatImportTopic / ChatTopicSetMode 绑定已生成");
  } else {
    bad("wailsjs 绑定缺少 ChatImportTopic / ChatTopicSetMode");
  }
}

// E26: 壳层空间切换=纯导航（不变量沿革：1B 拍板 2026-09-10「switchSpace 零桥接」；
// 2026-10-26/27 一级导航合一+空间切换钮退役（0d883cd5/c834489a）后机制改为
// navigateBoard 导航隐式切空间——不变量不变：切空间只动数据面状态，不得触引擎。
// 引擎空间唯一写入口=办公侧栏 SpaceChip 的 GaeaSpaceActivate，不在此处。）
section("E26 空间切换零桥接");
{
  const layout = read("frontend/src/layouts/MainLayout.tsx");
  const start = layout.indexOf("const navigateBoard = useCallback");
  const end = start === -1 ? -1 : layout.indexOf("}, [", start);
  if (start === -1 || end === -1 || end <= start) {
    bad("MainLayout 找不到 navigateBoard 定义（结构变更，须人工复核 E26 守卫口径）");
  } else {
    const body = layout.slice(start, end);
    const forbidden = ["app.", "wailsApp(", "GaeaSpaceActivate", "noteSpaceActivated", ".Cancel(", "GaeaSend"];
    const hit = forbidden.filter((k) => body.includes(k));
    if (hit.length) bad(`navigateBoard 含引擎/桥接调用（违反空间切换纯导航不变量）: ${hit.join(", ")}`);
    else ok("navigateBoard 零桥接——壳层切换纯导航（导航隐式切空间），不打断在跑的活");
  }
}

// E27: Go 绑定面变参禁令（v4.237 三刀定论：Wails v2.13 对 ...T 绑定，
// ParseArgs 按 []T 反序列化、reflect.Call 按 In(0)=T 校验——双口径矛盾，
// 任何传参形态要么立即报错要么回调永不送达（静默坏死数周）。
// 绑定门面（internal/app/bindings_*.go）一律禁用变参参数；
// 核心层（internal/gaea/**）可保留变参，由门面单参透传。）
section("E27 Go 绑定面变参禁令");
{
  const bindDir = path.join(root, "internal", "app");
  const files = readdirSync(bindDir).filter((f) => /^bindings_.*\.go$/.test(f));
  const hits = [];
  for (const f of files) {
    const lines = readFileSync(path.join(bindDir, f), "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (/^\s*func \(\w+ \*\w+\) \w+\(.*\.\.\./.test(line)) {
        hits.push(`${f}:${i + 1} ${line.trim().slice(0, 70)}`);
      }
    });
  }
  if (hits.length) {
    for (const h of hits) bad(`变参绑定（Wails v2.13 不可用，改单参透传）: ${h}`);
  } else {
    ok("绑定面无变参参数（GaeaTaskList/GaeaAgentNetwork 族已单参化）");
  }
}

console.log("");
if (failed) {
  console.error("前端 E 系列回归守卫失败：请修复后重试。");
  process.exit(1);
}
console.log("前端 E 系列回归守卫 OK");
