# Gaea V5 M0 验证证据（2026-12-12，随做随记）

> 依据 `gaea-v5-longterm-plan-2026-12-12.md` §4 九条。每条记「过/不过/未测」与证据。
> 环境：npm 基座 `@deepseek-ai/dsh@0.3.0-alpha.1`（389 包 737M）+ 私有 Node v24.24.0（`C:\AI\Gaea\runtime`），
> 数据家 `C:\AI\Gaea\home`，web 127.0.0.1:3094，启动器 `start-v5-web.cmd|.ps1`（ASCII、无 BOM）。
> V4 隔离核对：官方 `~\.dsh` 最新改动停在今早 09:04（V5 启动之前），全程未碰。

## 起手三步

1. **装基座 ✅** npm 装 dsh 0.3.0-alpha.1（dist-tags alpha），启动器改指
   `node_modules\@deepseek-ai\dsh\lib\bin.js`（原指克隆树，已改）。
2. **上游插件 ✅（11 件全装上）**

   | 插件 | 版本 | 声明范围 | 装法 |
   |---|---|---|---|
   | dsh-ops | 0.5.7 | `>=0.2.2-rc.1 <0.2.3-0 \|\| 0.2.3-alpha.2` | 精确豁免 |
   | dsh-boot-video | 1.0.2 | `>=0.2.0-rc.1` | 直装 |
   | dsh-bloom-theme | 0.33.0 | `>=0.2.2-rc.1` | 直装 |
   | dsh-context | 0.93.0 | （同 V4 挂载版） | 直装 |
   | @changfenhuang/dsh-genui | 0.18.0 | `^0.2.x…` | 精确豁免 |
   | dsh-better-sidebar | 0.33.0→**0.34.0-alpha.4** | `>=0.2.3-alpha.4 <0.3.0` | 0.33 硬断，换 0.34-alpha |
   | @huanlin/…-audio | 0.1.0 | — | 直装（client 半部随 webRuntime 延迟激活） |
   | dsh-video-preview | 0.1.5 | — | 直装 |
   | @huanlin/…-office | 0.2.0 | — | 直装（V4 挂的是 gaea 重建 fork 0.1.2-gae.1，XLSX 样式增强未迁，后补） |
   | dshmarket | 1.88.0 | 依赖 dsh-settings `^…0.2.3-alpha.1` | 精确豁免 |
   | brand-gaea | 0.2.0 | 自研 | tgz |

   trajectory 是 DSH 原生 client 源码 vendor，V5 基座自带，无需装。
3. **最小 Gaea 插件 ✅ brand-gaea 0.2.0**（源码 `C:\AI\Gaea\plugins\brand-gaea`，esbuild CJS + `__ModuleLoader__` 包裹；profile 以 `file:` tgz 装入）。

## 九条现状

| # | 假设 | 状态 | 证据 |
|---|---|---|---|
| 1 | 导航面板零垫片跑通、令牌不打架 | **过** | 「Gaea 首页」在侧栏 panellist，点开面板渲染正常，样式只走 `--dsw-alias-*`（截图存会话 artifacts） |
| 2 | MCP 双通道 | **过（实测）** | 自建 MCP stdio 测试服（`work/mcp-test/server.mjs`，test_echo/test_slow/test_secret）挂进自定义预设行 → 会话工具面出现 `mcp__gaea-test__*`；test_echo 回流原文 `echo: gaea-mcp-ok`（1 轮 2 步 1 秒）；test_secret 走审批管线、当前「工作区内修改」模式下自动放行；**test_slow(75s) 在 toolCallTimeoutMs=120000 下成功返回**（默认 60s 必超时→超时可调实证） |
| 3 | 预设工具互不可见 | **过（机制实证）** | standard 会话 32 个核心工具**无** mcp__*；gaea-test 预设会话**只有** MCP 工具（无 read/edit/bash）——预设=插件行清单=工具面，两预设互斥不漏 |
| 4 | 升小版本量断点 | **已量 1 例** | better-sidebar 0.33.0 在 0.3.0-alpha.1 硬断（import `dsh-session/surface`，exports 已删）→ 上游 0.34.0-alpha.4（2026-12-07 发）已修，换装即绿。宿主版本闸把 `engines.dsh` 不含 0.3.0-alpha.1 的插件拒在门外，走 `dsh plugin allow-version … --accept-risk` 精确豁免（dshmarket/genui 走过；dsh-ops 挂起） |
| 5 | Windows 成色 | **部分+挂起** | dsh-ops 0.5.7 未适配 0.3.0-alpha.1（市场/npm 最新即此版），**用户拍板：等上游更新，暂挂**；启用后仅 ops_status 管理工具注入 standard，ops_bash 未注入；命令行暂由 DSH 自带 pwsh 顶上 |
| 6 | dsh-boot-video 首帧 | **过** | Gaea 成片（烤入 lockup/徽记/GAEA/进度条/状态字，3.4MB H.264+AAC）导入 assets/user 并选片，刷新后首帧盖加载卡，实机帧确认（配方见下「开机片烤标/进度」节） |
| 7 | brand-gaea 四插槽 | **过** | 实机截图：侧栏标+名=Gaea（0.3.0 起为 V4 真标）、hero 大标=Gaea（官方鱼被顶掉）、hero.frame 恒等 HOC 占住；「探索未至之境」及全屏渲染无恙 |
| 8 | 预设绑模型 | **过（restore 路径实测）** | 自研 `preset-model` 插件（`C:\AI\Gaea\plugins\preset-model`）：serial `agent/created` → `ctx.get('agentPresets').presetForSession(session)` 读预设 → 查绑定 → `ctx.llm.resolveCallConfig` 校验 → `agent.model.select`（会话级不动全局默认；sessionController.selectModel 会 saveSelection 改全局默认，不能用）。**宿主日志实锤 `gaea-test -> deepseek-account/deepseek-chat/high`（restore 会话开机即绑，跨三次重启稳定复现）**，standard 会话不受影响。设计参考社区：dsh-workspace-settings（agent/created+空白判定+尊重手选）、dsh-plan-act-models（preStep 锁模型竞态、append 栈重入、settings 镜像）。**待验残留**：composer 切预设路径（新建会话菜单选预设再发首条消息）——presetForSession 走投影缓存有滞后（实测 agent/created 时刻读到旧预设），已改 100ms×20 轮询；该路径 UI 自动化多轮未走通（坐标点击逐轮死法不同），留一次人工两击验证或 M1 用 workspace-settings 的 first-request-override 模式根治 |
| 9 | 旁车真实耗时 | **过（底数）** | echo 回合全程 1 秒（含模型+管线+MCP）；75s 慢调用按配置精确返回——管道开销相对可忽略，长活按 toolCallTimeoutMs 配 |

## 第三方 client 插件契约（0.3.0-alpha.1 实测，自研插件三坑）

1. **`__ModuleLoader__` 包裹必须三级闭合 `}})`**：`load({ id, factory: (require) => { … } })`
   要同时闭箭头函数、对象字面量、调用括号。少一个 `}` → 整个脚本语法错误 →
   注册静默失败，行为=「插件在 boot 图有行、factory 永不执行、控制台外无任何报错」。
   修法：出包后跑 `node --check lib/client.js`。
2. **`conversation.hero.frame` 是 `hoc` 型 slot**：填充件收 `children` 且必须渲染
   （`return props.children ?? null`）。渲染 null = 整个会话体变 null = 白屏。
3. **包级 `dsh.client.inject` 非必需**：slot 声明等待由 `ctx.slots.inject(slot, cb)` 自理；
   `inject: []` + `immediately: true`（dsh-logo-swap 形态）即可。panel/main/panellist
   同理。构建 external 列表：`react`、`react/jsx-runtime`、`react-dom`、`@deepseek-ai/*`
   全部留 require 给模块系统解析（react/jsx-runtime 由 ui-react 行提供）。

其余机制事实：client bundle 供给形如 `plugins/??<id>/client.js&rev=<内容哈希>`；
`window.__ModuleLoader__` 装载 facade（mode/pendingQueue/load/create）；
profile 的 `dsh.profile.bundles` 是 client 组合名册，`dsh plugin add` 只在实际物化
（added≥1）时追加行；重复 remove/add 可强制物化。

## 开机片烤标/进度（12-12 下午，按拍板「标和进度烤进片子」）

- **配方**（可复跑，全部在 `C:\AI\Gaea\work\brand\`）：
  1. `video-raw.mp4`（V4 bootpack 原片，1600×900 6.04s 无 HUD）+ `score.wav` + `mark.png`（640）从 V4 只读拷出。
  2. `render.html` = V4 `BootSplash.tsx`/`bootHud.ts`/`boot-splash.css` 的 DOM 层逐字移植（曲线 8 组、lockup/徽记+轨道环/GAEA 字/进度条/状态字「正在启动 · 连接智能世界…」、字体栈 Segoe UI/Cascadia），页面里叠在 `<video>` 上，暴露 `window.__step(t)` 供外部逐帧驱动（seek+写帧）。
  3. `serve.mjs` 起本地静态服务（**必须带 HTTP Range/206 支持**，见坑），1600×900 视口 24fps 逐帧截图 → `frames/f%04d.png`（146 帧）。
  4. `ffmpeg -framerate 24 -i frames/f%04d.png -i score.wav -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -movflags +faststart` → `gaea-boot-final.mp4`（3.4MB ≤15MB）。
  5. 覆盖 `dsh-boot-video/assets/user/u-mxjvbave-1.mp4`（labels.json 已登记「Gaea 成片」）；选片键=`localStorage['dsh-boot-video:asset']`（客户端读，认 `u-*` 即播），`dsh-boot-video:start-delay=0` 已设。
- **实机验证绿**：刷新后 ~2.2s 帧 = 日出背景 + lockup + 徽记 + GAEA + 进度条 ~40% + 状态字（截图存 artifacts）。
- **坑**：本地静态服务不支持 HTTP Range 时，Chromium 对整文件 200 响应 **seek 不出帧**（视频区全黑，DOM HUD 正常）——截图法烤片必踩；serve 必须回 206。
- **brand-gaea 0.3.0**：真标已烘入（V4 `build/brand/gaea-mark-2048.png` 缩 256 → base64 经 build.mjs 生成 `client/mark.ts`），侧栏/hero/面板图标全换真标。

## M0-4 插件机制补充事实（12-12 下午实测）

- **MCP 工具必须挂进预设的 plugins 行**：全局组合里挂 `@deepseek-ai/dsh-mcp-client` 行只会让插件激活，工具不进 agent；把同形行写进 `@deepseek-ai/dsh-agent-preset` 的 `config.plugins` 才出现在会话（工具名 `mcp__<serverName>__<tool>`，附 list/read MCP resource 四件）。
- **自定义预设**：profile patch `- insert: [{ id: preset-gaea-test, name: '@deepseek-ai/dsh-agent-preset', config: { id, name, description, order, plugins: [...] } }]` 即注册，选择器立即可见（本机现挂 `gaea-test`：persona+time-context+MCP 行）。
- **dsh-ops 挂载行**：dshmarket 写的 `- id: dsh-ops / disabled: true` 就是它的挂载行——删行=卸载、改 disabled=false=启用。dshmarket 兼容性发现只写一次，删后不回写。0.5.7 在 0.3.0-alpha.1 上仅注入 `ops_status` 管理工具，ops_bash 等待上游适配（用户拍板挂起）。
- **审批**：MCP 工具走 DSH 工具管线（审批/取消/记录），「工作区内修改」访问模式下自动放行；更严权限预设下的审批卡留待 M1 走查。

## 坑与发现


1. **pnpm 构建脚本批准门**：protobufjs postinstall 未批准 → `pnpm add` 直接失败
   （ERR_PNPM_IGNORED_BUILDS）；profile `pnpm-workspace.yaml` 里出现
   `allowBuilds: protobufjs: set this to true or false` 占位符，须显式写成 `false`。
2. **better-sidebar 官方 latest 0.33.0 不支持 0.3.0**，0.34.0-alpha 线（`<0.3.0` semver
   上含 0.3.0-alpha.1）可用；升版节奏里盯 0.34.0 正式发。
3. **dshmarket 会改写 profile patch 层**：boot 时往 `cordis.patch.yml` 写
   `- id: dsh-ops / disabled: true`（其兼容性发现机制，`.dsh-market/` 下有 journal）。
   V5 用 dsh-ops 前须删掉这条 disable 或在 dshmarket 里重新启用。
4. 同名同版本号重发包，供给内容可能滞旧（rev 键控）——**改 bundle 必须升版本号**。
5. dev 循环：改 `plugins/<pkg>` → `npm version patch` + `npm pack` → `dsh plugin remove+add` →
   重启 web。`link:` 模式亦可（logo-swap 即此装法），但 remove/add 才保证名册更新。

## 下个会话接续点（2026-12-12 收工时写；已被文末 M1 段的新接续点取代）
按长期计划 §5 止损标准：无翻盘点，**M0 判过，下个会话进 M1**。

进 M1 前的两件小事：
1. **绑模型 composer 路径两击验证**（人工）：V5 里 新建会话 → 预设选「Gaea 测试」→ 发一条消息 →
   模型钮应变 V4-Pro（deepseek-chat）。没变也不拦 M1——根治方案=照 dsh-workspace-settings 的
   first-request-override 模式（首请求监听器改写模型），M1 做 preset-model 设置卡时一并做。
2. dshmarket 兼容性发现会往 profile cordis.patch.yml 写 disable 行（dsh-ops 已写回一次，genui/office
   面板开关显示已停用）——每次重启后扫一眼 patch 尾部，被写回就摘掉对应行。

**本机现场**：V5 web 在 3094 跑着（本会话进程，会话结束即停；重启=`C:\AI\Gaea\start-v5-web.cmd`）。
已装插件 12 件（含 brand-gaea 0.3.0、preset-model 0.1.0、dsh-logo-swap）；自定义预设 `gaea-test`
（persona+time-context+MCP 测试服行）；MCP 测试服=`work/mcp-test/server.mjs`；开机片=
`dsh-boot-video/assets/user/u-mxjvbave-1.mp4`（选片键 localStorage `dsh-boot-video:asset`）。
烤片可复跑配方与素材在 `work/brand/`。

## 参考社区插件（用户 12-12 提供，已克隆 `plugins/dsh-logo-swap`）

- **dsh-logo-swap**（charce526，MIT）：`sidebar.brand.mark/name` + `conversation.hero.brand.mark`
  + `settings.section` 四槽，priority -1 影子注册；welcome 标语 TreeWalker 替换；
  favicon/预览徽章 CSS 注入；link: 安装实跑绿（我们的 hero 空白白屏就是对照它修的）。
  V5 品牌若走配置化（用户自换图），可直接用它，brand-gaea 只剩导航面板职责。
- **dsh-remove-deepseek-logo**（dlgrv，MIT）：三槽空占位+安全网 CSS，测到 0.2.2-rc.5。

## 开工两句拍板（已确认）

- CAD：保留，并入造价预设（cad_ask 走旁车）。
- 系统提示词：四个预设都重做，聊天预设在内（DSH 自带 chat 插件清单照用，
  persona `complete: true` 换 Gaea 提示词）。

## M1 能打开（2026-12-12 晚续会话，全部实机验证）

**M1 终账：全清。** 过关标准四项全达成——侧栏是 Gaea 的标和名字 ✓、开机播 Gaea 的片子 ✓、
六个导航入口都在（聊天=原生 chat + 造价/方案/文学/绘梦/模型中心五壳）✓。基座仍钉
0.3.0-alpha.1（npm alpha 标签无更新，本期无可升版本；M0 已做过一次升级演练）。

### 绑模型 composer 路径根修（M0 残留闭环，preset-model v0.3）

根因三层，逐层实证：

1. **触发点错**：新会话在点击「新建会话」时就创建 agent 并发唯一一次 `agent/created`
   （此刻预设还是默认）；composer 切预设走 `agentPresets.select()` → `recompose()`
   （`packages/preset/agent-preset-registry/src/index.ts:404`，同一 agent 重绑组合），
   **不重发 agent/created**。会话日志铁证：`agent-preset/selected` 在 seq3，
   首请求仍走全局默认。v0.1 的 2 秒轮询修不了「事件发生在选择之前」。
2. **v0.2 行方案撞 0.3.0 新墙**：照社区 omd-mode 改成预设组合行、`agent/request`
   瀑布 next() 后改写 provider/model——0.3.0 agent-loop 明拒：
   `agent/request proposed "deepseek-account/deepseek-chat" after step preparation fixed
   "deepseek-account/deepseek-flash"; use agent.model.select() before step preparation`
   （`packages/core/agent-loop/src/agent.ts:618`）。omd-dsh 0.1.9 的瀑布改写在本基座
   同样会翻车（社区件也在追这个变化）。
3. **v0.3 定案（宿主级 + 切预设事件触发）**：`agent-preset/selected` 是宿主事件
   （`packages/preset/agent-preset-registry/src/index.ts:78`，日志落记录时 emit，
   事件自带 presetId，无投影缓存竞态）；live agent 用 `ctx.get('agents').get(sessionId)`
   解析（照社区 dsh-workspace-settings 的 reapplyPresetOnSelection）。动作只有
   `agent.model.select()`（同步落 model/selection）。**坑：该监听器在 session append
   发布边界内被同步调用，此时再 append 会被重入守卫拒**
   （`packages/core/session-store/src/index.ts:469` "session append cannot reenter…"）
   ——必须 `setImmediate` 让一拍。restore/startup 路径保留 agent/created+轮询兜底
   （M0 实锤过）。

验收（真机会话 session-25282332）：切预设后 **2ms** `model/selection
{deepseek-account, deepseek-chat, high}` 落账；`request/header` 实锤
`deepseek-chat/high`（非默认 flash）；turn completed。**残留（M5 设置卡顺带）**：
composer 模型钮对空白会话显示「请选择模型」——底层 selection 正确，纯显示层滞后。

### 五个导航面板壳（gaea-modelcenter 0.1.0 + gaea-cost/proposal/wenxue/dream 0.1.0）

机制=brand-gaea 已验证形态：根级 `main` keyed slot + `sidebar.panellist` 同 id 图标
（order：造价40/方案41/文学42/绘梦43/首页50/模型中心51，装完自动钉选）、
`__ModuleLoader__.load` 包裹、`--dsw-alias-*` 令牌（bg-layer-1/border-l2/label 三族，
bloom 主题实机过）。四壳由 `scripts/gen-board-shells.mjs` 批量生成（模板两处括号坑已修）。
**客户端插件第④坑：模块必须 `export const inject = ['slots']`**——漏导出则 ctx.slots
undefined、apply 静默失败（`__XXX_ERROR__` 标记只罩 factory 段罩不到 apply 段，
症状=侧栏无入口且 marker=1、error=null）。

### 聊天预设提示词（M1 最后一刀）

`preset-chat` 按 id 覆盖=**整表替换子插件清单**（`agent-preset-registry/README.md:101`，
不与内置未来变更自动合并——升级时须对照原清单复核）。清单照抄
`dsh-web-app/presets/chat.patch.yml`（persona/latest-reminder/tool-web/compaction 四行），
仅 persona.prefix 换 Gaea 身份（complete:true 整份替换）。提示词出处：身份=V4
`internal/gaea/config/config_paths.go:21-22` 身份段去办公范围；语言=V4 LanguagePolicy
（`:88-90`）压缩；对话态度/联网纪律=新写。实弹验（session-94ab938d）：system 单段=
gaea（盖亚）身份原文、「该助手为DeepSeek」消失、tool-web 行在。

### 模型中心的社区参考盘（用户问「上游没有参考插件吗」，catalog 8119 件筛过）

- **dsh-laci-engine 0.3.1**=最近的一件（Windows 本地模型调度控制台：引擎/模型导入、
  显存预估、加载关闭、OpenAI 兼容网关、侧栏入口），但声明 `>=0.2.0 <0.3.0` 不含本基座
  （与 dsh-ops 同处境）——**M5 做本地引擎卡时先 allow-version 豁免实测**，能用就少写代码。
- dsh-router-core / @arcaneorion/dsh-model-channel-manager：路由/渠道面板，职责与
  DSH 原生模型设置页重叠（V5 定案路由/密钥/模型目录用原生），只作形态参考。
- 预设模型卡：无现成面板（绑定动作=preset-model 自研已生效）；能力包模型卡：无对应件（Gaea 特有）。

### 下个会话接续点（M1 收工时写）

**M1 全清，下个会话进 M2 造价**
（长期计划 §3：造价预设与提示词、造价库面板、造价族 +
cad_ask + 表格 + 文档工具走旁车、预设绑模型（已就绪）、回滚与证据卡；过关=真实做一个
案卷含读图，结果与 V4 对得上）。本机现场：

### 一级导航 gaea-sidebar（fork 官方产物，2026-12-12 深夜，用户令「像 V4 一样单独做一级导航+左右布局」）

**路线定案（用户拍板）**：不走「DSH 钉选面板承载一级导航」的规划 §5 旧约束——直接 fork 官方
`@deepseek-ai/dsh-client-ui-sidebar` 0.3.0-alpha.1 的**构建产物**（lib/client.js 45KB 自包含：
JS+内嵌 CSS+类名映射+locale 全在，npm 包还带 src/ 源码与 sourcemap），改 id 为 gaea-sidebar、
外科手术补丁。官方 npm 包零改动，profile patch 层禁用 `ui-sidebar` 行。机械可复跑：
`scripts/fork-sidebar.mjs`（读官方产物→打补丁→写 plugins/gaea-sidebar/lib/client.js）。

**已落地（全部实机验证，截图在会话）**：
- 图标轨独立一列（56px）：G 标/新会话/聊天/造价/方案/文学/绘梦/模型中心/更多 ☰
- 官方列宽模式隐藏面板行（CSS 定向 `.hHd-Xa_panelList`，data-gaea-wide 容器作用域），
  二列=新会话+工作区会话树+账号
- DSH 四面板（plugins FIXED 永显/dsh-market/schedules/dsh-context）+ gaea-home 默认
  unpinned 进「更多」菜单（补丁 NO_PANELS 种子；pins 是纯内存态，种子即默认）
- 聊天入口：`uiWorkspace.createNamed({workspaceId, agentPreset:'chat'})`+`openSession`，
  点轨道聊天图标即建即开聊天会话（空白复用换预设，服务端语义与 composer 同）
- 轨道图标点按=layout.selectPanel 切面板 ✓

**关键机制与坑（四条，血泪）**：
1. 子槽名全局唯一：两份注册声明同名子槽=required 插件激活失败卡整个启动
   （"slot X is already declared"）。所以必须 patch 禁用官方行，fork 独占声明。
2. **注册顺序**：壳/官方谁先注册的 generator 先跑；官方生成器往「未声明槽」注册填充
   会抛错死掉→连锁（面板清单声明链断、面板 id 全空）。壳必须先注册（声明内层槽），
   官方后填。——但这条随最终方案作废，见 3。
3. **内层槽间接路线不通**：retarget 官方注册到自造槽名后，官方组件在该槽下拿不到
   sidebar 家族的 runtime props（useShortcuts/usePanelInfo 等）→渲染抛错。
   **终案=组件级包装**：注册调用处 `,SidebarRoot)` 换 `,GaeaRailWrap)`，同槽同 props，
   Wrap 宽模式渲染 [自制图标轨 | jsx(SidebarRoot, {...props, width-56})]，收起模式
   原样放行官方自己的 56px 轨。零 props 蒸馏，官方行为全保留。
4. 宿主 stderr 有一条不点名的「1 entry did not activate」——功能全可用，来源未明
   （遗留项，可在插件面板诊断里定位）。

**遗留（M2 正账，非阻塞）**：轨道图标无 active 高亮（usePanelInfo 待接）；收起态走官方
56px 轨（含 unpinned 后的板图标）未走查；settings 入口在轨上缺位；宿主未点名激活警告待定位。

### Fork-5：轨道打磨（2026-12-12 深夜续，用户五点指令全落地）

用户令：按一级切工作区 / 轨道去新建会话 / 工作区上方显示当前板块 / 轨道不加宽（56px 保持，
用户否了加宽）/ 更多全挂出；追加指令：一级导航增加编程（DSH 标准预设即编程，无自建面板，
点击只切工作区）。全部实机验证（编程/造价两板走查）：

- **板=工作区**：每板一个目录 `Documents\deepseek-harness\<板名>`（编程/造价/方案/文学/绘梦，
  **装机脚本须预建**——web 端 `directoryPicker.createDirectory` 报 directory-picker/unavailable
  （capability:native，原生能力只有桌面壳有）；目录存在后 `workspaces.create({path})` 注册 +
  `openWorkspace(id)` 切换，树顶即当前板组）。轨道点击=switchBoard（找不到就注册）+setBoard
  标签+开面板（编程/聊天无面板只切）。
- **远端命名空间**：`remote.workspace`（create/rename/archive…）、`remote.directoryPicker`
  （createDirectory/list/pick）是独立 inject id，要写进 dsh.client.inject 才激活；
  ctx.get('remote') 顶层没有这些命名空间（那是连接机）。createDirectory 结果必须检查
  （web 端必失败如上）；面板清单探针/服务方法探针（window.__GAEA_DUMP__/__GAEA_TRACE__）
  是调试主力。
- **轨道终形态**：G 标 → 聊天/编程/造价/方案/文学/绘梦/模型中心/首页 → 分隔线 →
  插件/插件市场/自动化任务/上下文洞察；无新建会话（列2 头部有）、无更多菜单。
- 二列头部「当前板块：X」标签（GaeaBoardLabel，模块级 store），工作区节上方。
### Fork-6：每板专属面板（同日深夜再续，用户令「一个板块一个专属左侧面板，不要共用」+「增加编程」+「轨道不加宽」）

**架构再进一步**：共用树彻底退役。侧栏=纯 56px 图标轨（G 标/聊天/编程/造价/方案/文学/绘梦/
模型中心/首页 + 分隔 + DSH 四件 + 底部 settings 座位缩放渲染）；**每板一个专属 main 面板，
自带本板会话栏**（试点=gaea-cost 0.2.0：sessions 服务按板工作区路径后缀过滤 + openSession
+ createNamed 本板新建；空态/有会话两态实机过）。轨道点击时序：switchBoard（切工作区）
落定后再 selectPanel（开板面板），否则工作区首页盖掉面板。共享树的 monkey-patch 过滤
（workspaces.list getSnapshot 补丁）随官方列退役而失去对象——**retarget/过滤两套 hack 全废**。

**编程板**：DSH 标准预设即编程（无自建面板），轨道点击只切「编程」工作区。

**本会话语法错误三连的教训**（fork 补丁字符串的转义地狱）：单引号补丁串里 `"\\\\"` 才是
合法输出 `\"`（写 `"\\"` 生成 `\"` = 未终止字符串）；`}));` 改写时丢括号 ×2；esbuild
transform 给精确行列（node --check 只给 32KB 截断日志）。

**M2 挂账更新**：①板面板复制到其余板（方案/文学/绘梦=复制 gaea-cost 模式；聊天/编程=
无面板只切工作区，其会话暂无处显示——需给它们也配极简面板或接受）；②轨道 active 高亮；
③收起态；④settings 座位缩放渲染粗糙待调；⑤宿主未点名激活警告。

### Fork-7：左侧面板统一（2026-12-12，本会话）

**口径纠偏（用户两次拍板）**：不是每个一级板块都需要工作区；需要工作区时只用官方
`ui-workspace` / `SidebarRoot`，不自绘工作区、会话树、搜索或会话操作。

**改动**：`scripts/fork-sidebar.mjs` 生成「56px 板块轨 + 按板块模式决定第二列」。
轨道补齐编程入口，所有轨道项有选中态、2px 侧标、hover/focus 与 reduced-motion 降级。
聊天、编程、造价、方案、文学是工作区型板块。聊天固定使用 `default-workspace`，隐藏
“添加工作区”，只显示该固定工作区及其官方会话栏。其余四板各自拥有独立、可累积的
工作空间集合。归属不再依赖目录名：以官方 `workspaceId` 为键持久化
`workspaceId -> 板块` 到 `localStorage['gaea.board-workspaces.v1']`。当前板块通过官方
入口新建的工作空间自动归入当前板块，目录可任意位置、改名或移动；首次接管旧数据时仅按
工作空间标题做一次迁移；选择已有未归属工作空间时，按当前活动会话的 cwd 找到官方
`workspaceId` 并自动归档。若某板块尚无工作空间，首次进入会创建一个默认工作空间，因此
每个工作区型板块至少拥有一个、之后继续增加多个。第二列直接渲染官方 `SidebarRoot`，完整
保留官方工作区创建/切换、会话搜索、分组和行操作；只在官方 UI 的数据行上按归属显隐，
不改写官方数据与动作模型。绘梦、模型中心、首页不创建工作区，进入时自动收成 56px 轨道。

**去重**：`gaea-cost` 的 260px 自带会话栏退役，只保留主内容并重建
`plugins/gaea-cost/lib/client.js`。profile patch 同时禁用与 `brand-gaea` 抢品牌槽的
`dsh-logo-swap`，重启后复核重复注册告警。

**验证**：`node --check scripts/fork-sidebar.mjs`、`node --check
plugins/gaea-sidebar/lib/client.js`、`node plugins/gaea-cost/build.mjs`、
`node scripts/check-patch-yaml.mjs` 全过。Playwright 实机走查：聊天固定显示
「默认工作区 + 会话栏」，添加工作区入口隐藏；造价/方案/文学/编程均自动展开官方工作区，
工作区树、搜索、添加工作区、会话分组与行操作存在；可见树分别只剩
「造价 + 新会话」「方案 + 新会话」「文学 + 新会话」，不串板。编程实机存在
`wuyuyang`、`wubigrok`、`编程` 三个独立工作空间；移除 `wuyuyang` 硬编码后刷新仍保留
归属，证明 `workspaceId` 持久化生效。聊天侧栏显示默认工作区 12 个会话中的 5 个，
“展开其余 7 个会话”为官方折叠控件。对应主面板与轨道选中态同步。模型中心进入后第二列
收起，自绘 `[data-gaea-board-column]` 在工作区板块不出现；页面无新增脚本错误。
造价隔离截图：
`C:\AI\Gaea\work\v5-board-scoped-cost.png`。

### 下个会话接续点（M1 收工时写）

- V5 web：`C:\AI\Gaea\start-v5-web.cmd`（DSH_HOME=home，127.0.0.1:3094）。
- profile `web` 装插件 18 件（原 12 + 六个 Gaea 面板/壳含 gaea-sidebar，全 link/file 装
  `C:\AI\Gaea\plugins\`，pnpm 管依赖）；patch 层 10 条（含 ui-sidebar / logo-swap 禁用），改后跑
  `scripts/check-patch-yaml.mjs` 校验。
- 预设清单：standard/chat（persona 已换 Gaea）/PTC/极简/创造 + gaea-test（M0 测试残留，
  M2 造价预设进来时可删）。
- **每次重启后扫 patch 尾部**：dshmarket 会回写 disable 行（本次会话已摘一次，
  dsh-ops 的 disabled: true 是有意挂起，别误摘）。
- 浏览器自动化配方：面板/新建会话按钮带持续动画（newSessionLabelMask 等），
  Playwright 点击会超时——用 evaluate 取 getBoundingClientRect 中心 + `tab.cua.click` 坐标点。
  开机动画每次刷新都会播，操作前等它过或按 Esc。
- Gaea 面板源码：`plugins/gaea-{modelcenter,cost,proposal,wenxue,dream}`，改后各自跑
  `build.mjs` + `node --check lib/client.js`，link 安装免重打包，重启 web 生效。
- M5 挂池：dsh-laci-engine 豁免实测（本地引擎卡）；composer 模型钮显示滞后修复。
