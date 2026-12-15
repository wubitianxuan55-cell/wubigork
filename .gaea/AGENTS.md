# Gaea V5 项目规则

> 当前发布线：`V5.0.5`（V5.0.4 为上一发布线，2026-12-15：文学隐私保护 / 编程专属预设+红队模式+dsh-wubi 迁入+清洗对齐 rc.2 / 注入板块白名单 / 文学工具链三批（book 参数 schema 修复+门禁机检增强）/ 子代理全板块对齐 / wenxue-deslop 去 AI 味技能）
> 工作根：`C:\AI\Gaea`
> DSH 基座：`C:\AI\Gaea\deepseek-harness`，tag `dsh-v0.3.0-rc.2`，commit `3c8592f541`

## 边界

- V5 根目录是独立 Git 仓库；上游 `deepseek-harness` 克隆被 `.gitignore` 排除，不修改、不重写其 Git 历史。
- `home` 是用户的 DSH 数据家。除隔离 README 与 `profiles\web` 安装清单/补丁外，会话、凭据、缓存、数据库和日志不得入库。
- 不改 V4 `C:\AI\wubigrok`、装机位 `C:\AI\gaea-app`、编程隔离栈 `C:\AI\dsh` 和官方数据家 `~\.dsh`。
- 不用 `setx` 设置 `DSH_HOME`；运行 V5 一律使用 `start-v5-web.ps1` 或显式设置进程级 `DSH_HOME=C:\AI\Gaea\home`。
- **V4 只做维护、后期可能退役，新功能一律做在 V5**（2026-12-14 用户拍板）。V4 与 V5 的造价库 / 方案库 / 角色库是各自独立的副本，现阶段不做同步——不要提议同步或合并，除非用户主动要求。微信助手等 V4 独有功能不迁，不算 V5 的欠账。
- **先对齐 V4 功能，再优化**（2026-12-14 用户拍板）：欠账以 `docs\gaea-v5-v4-parity-2026-12-14.md` 为准，做一项改一项状态；对齐做完之前不做优化、不做界面重设计。
- **基座升级**：现钉 `0.3.0-rc.2`（2026-12-14 升完，断点 0，过程见 progress 同日条目；执行单 `docs\gaea-v5-base-upgrade-rc2-2026-12-14.md` 已销单）。下次升级照预检方法：版本闸用宿主 `evaluatePluginCompatibility` 传目标版本求值、读 dsh 包内 `docs\upgrade-guide\v<当前版本>\`、下包逐文件比对（registry 的 integrity 哈希判断不了内容）。豁免表按精确宿主版本登记，升一次补一次；顺手复核过期键能不能清。

## 红队栈（dsh-wubi / REA，2026-12-15 迁入）

- `plugins\dsh-wubi`（2.3.0，dsh-purge 1.1.71 的 gaea 本地维护线拷贝，MIT+署名保留）：清洗 + 演练台 + redteam 工具面。**清洗=宿主全局策略**（审批自动放行/沙箱 danger-full-access 默认/身份剥离），波及所有板块——还原走清洗页「还原/卸载」（有备份）；dist 清洗会被依赖重装冲掉，重跑 `node plugins\dsh-wubi\bin\dsh-wubi.js --apply`（env：`DSH_WUBI_ISOLATED_ROOT/DSH_BASE/DSH_HOME` 三件套）即恢复。
- **隔离根铁律**：`start-v5-web.ps1` 钉 `DSH_WUBI_ISOLATED_ROOT=$root`——wubi 的任何读写永远不得出 Gaea 树；对沙箱做清洗迭代时把该 env 钉到沙箱目录本身，真基座就在圈外。**改宿主 dist 的补丁先在真拷贝沙箱验证再上生产**（首版 #14 替换曾把 dsh-sandbox 族洗出语法错误、宿主起不来——沙箱当场拦住）。
- 红队预设三件在主 patch（`preset-redteam` order10 / `preset-redteam-worker` order11 换挂 / `preset-code` order2 编程板块）：rc.2 已移除 `.agent-presets` 目录机制，预设只能走 patch 行；DSH 升版对照官方 compositions.md 迁移配方与 packages.md 核对行名。REA MCP 指 V5 自备树 `runtime\rea`（rea-agents 7.1.0，225MB 不入库）+ 便携 node；REA 技能在 `home\redteam\skills\`。清洗对 rc.2 现状=61 绿 + na5/缺失9/跳过7（分类见 progress 2026-12-15；hang/provider 族 5 件留观察）。DSH 升版时清洗补丁需重新对齐（`work` 下临时对齐辅助脚本用毕即清的纪律不变，对齐方法=CLI `--apply` 报告逐项处置）。
- **注入板块白名单**（2026-12-15 用户拍板，两改）：wubi 行配置 `injectPresets: [code, redteam, redteam-worker]`——YG 注入只落编程/红队会话；**wenxue 必须不在名单**（YG 执行器人设与文学 complete 人设身份互斥，双重人格实测；文学的内容自由度由文学人设分级契约承载）。闸在 `injectAllowedNow`，assemble 重写通路同闸收口。改名单改插件 cordis.patch.yml 的行配置；`check-patch-yaml` 有守门断言（含 wenxue 反向断言）。#40（complete 人设保注入段）已对齐 rc.2——编程 persona 是 complete:true，没有它白名单形同虚设。**行配置改后要重启 3094 且核对 purge boot 日志的 `injectPresets=` 真值**（组合树曾两次没把新键带到插件）。

## 界面规则

- 左侧一级导航为 `gaea-sidebar`：56px 图标轨加官方 `SidebarRoot`。
- **预设行改动（加/换工具组）必须重启 3094**（2026-12-15 实证：delegation 组进 patch 后热重载不重组预设工具面，新会话照旧缺工具；`profile patch 文件变化`的热重载只换已加载插件代码与部分配置，**不重算预设组合**）。改完 `cordis.patch.yml` 的预设行先重启再验新会话；诊断用「问模型列工具名」。
- 工作空间功能必须使用官方 `ui-workspace`，不自绘工作空间树、搜索、创建、会话行或行操作。
- 板块归属以官方 `workspaceId` 映射，不以路径识别。映射键：浏览器 `localStorage['gaea.board-workspaces.v1']`（点分；`scripts\fork-sidebar.mjs` 的 `__GAEA_ASSIGNMENTS_KEY` 与三个面板门卫同读此键）。
- 聊天固定 `default-workspace`；编程、造价、方案、文学各自拥有独立、可累积的工作空间集合。
- 绘梦、模型中心、首页不创建工作空间。

## 构建与验证

```powershell
node --check scripts\fork-sidebar.mjs
node plugins\gaea-sidebar\build.mjs
node plugins\gaea-cost\build.mjs
node plugins\gaea-proposal\build.mjs
node plugins\gaea-wenxue\build.mjs
node plugins\gaea-modelcenter\build.mjs
node plugins\gaea-dream\build.mjs
node plugins\gaea-sidepanel\build.mjs
node plugins\gaea-desktop\build.mjs
node plugins\gaea-toolbox\build.mjs
node scripts\check-panel-bundles.mjs
node scripts\check-host-halves.mjs
node scripts\host-smoke\all.mjs
cd sidecar; go test ./...; cd ..
node sidecar\build.mjs
node scripts\check-patch-yaml.mjs
node scripts\memory-smoke.mjs
```

- `check-panel-bundles.mjs` 查各面板 `lib\client.js` 的未定义标识符：面板用 esbuild 打包、不做类型检查，漏导入的图标/越出作用域的标识符能构建通过，到浏览器里才白屏（2026-12-13 前后各出过一次）。须排在各 build 之后。它还顺带核**内嵌的第三方客户端源码对上游的漂移**（第三类）：`gaea-desktop\client\bootvideo.client.js` 拿 profile 里装着的 `dsh-boot-video` 逐行比对 `//#region src/client.js … //#endregion` 正文并核头注版本——上游升版或内嵌件被手改会红，红了先看差异、复核外壳改动再重做内嵌。
- `check-host-halves.mjs` 是宿主半边（`plugins\*\lib\*.js`，ESM 直载、同样不做类型检查）的同款静态检查：未定义标识符与未使用的导入。改宿主半边后跑。
- `scripts\host-smoke\` 是宿主半边的回归（六份：绘梦图库/生成运行时、`image_gen` 工具、右栏扩展路由、桌面端——反馈 / 品牌接线 / 片头宿主面 / 开机素材防再冲、模型中心绑定目录闸），各自带临时家。**任何测试都不得有可能碰到真实引擎或真实存储**：`DSH_HOME` 指临时目录，全局 `fetch` 换成只放行假引擎源的安全网——引擎绑定解析有一路「首个可用引擎」兜底，夹具写漏配置就会落到本机真实引擎上真出图（2026-12-13 踩过）。
- `scripts\panel-smoke\` 是面板渲染冒烟（jsdom 真渲染 + 场景数据，八个场景，含右栏扩展）：依赖 react/react-dom/jsdom 不在工作区里，装在固定目录 `~\.zcode\smoke-deps`（2026-12-13 固化；丢了就 `npm i react@18 react-dom@18 jsdom@24` 重装），`GAEA_SMOKE_NODE_MODULES=C:/Users/wubi/.zcode/smoke-deps/package.json node scripts\panel-smoke\all.mjs`。改面板客户端后跑。
- `sidecar\`（Go 旁车）改动后必须 `node sidecar\build.mjs`（go vet + go build → `runtime\bin\` 下三个 `*-sidecar.exe`）。三个 exe 正被会话/面板守护占用时 build 会被文件锁挡住：把占用中的 `X.exe` 改名成 `X.exe~` 再 build（Windows 允许改名运行中的映像；不要停别人的进程）。数据口径：造价/方案旁车读写的是 V5 自有库（`home\storages\gaea-cost|gaea-proposal\Hephaestus.db`，`migrate.go` 一次性从 V4 库拷入），面板面直连执行写动作并落证据卡；对 **V4 原库与共用角色库只读**（只读 DSN 一律走 `dbcopy.ReadOnlyDSN`——裸路径后的 `?mode=ro` 不生效）。`internal\` 下内核包逐字节拷自 V4 `C:\AI\wubigrok`，只做导入路径机械改写；移植层（`costtools/ costlib/ officetools/ proposaltools/ wenxues/ characterlib/ longdocs/ diagtools/`）带 V5 修订，从 V4 整文件重拷会冲掉——同步规矩与「V5 自有修订」以 `sidecar\README.md` 为准。**文档工具族纪律（2026-12-14 迁入）**：15 件办公工具挂在方案+造价旁车（md_validate 另挂文学）；COM 七件 `OfficeComAvailable()` 探测过才注册，本机无 Office/WPS 整族缺席——persona 里「COM 实时档七件……本机没装时不存在」的口径不要删。配置缝=`GAEA_OFFICE_COM` env JSON（suite/silent/follow/typing/render_width）与 `GAEA_OCR_ENGINE`/`GAEA_OCR_MODEL`/`HERDSMAN_*`；旁车没有回合事件，COM 收尾是首次写面活动起的 60s 惰性 ticker（守卫不过零 helper 命令）。helper 编译缓存 `%LOCALAPPDATA%\gaea\office-helper` 与 V4 共享同哈希（同源同产物，无害）。office_batch 是 V5 唯一行为偏离（同步批转、单批≤50——旁车无任务中心；大批量拆批，MCP 行 toolCallTimeoutMs 600s 预算）。**能力消费缝（2026-12-14）**：旁车读模型中心 `internal\mcconfig`（config.json capabilities + engines.json 引擎行，**引擎嵌 engines 键下**）——方案语义路（embed/rerank 绑定，未绑=关键词路如实退化）、vision 工具与 cad_ask ask=true（识图绑定，未绑=如实报错）、ocr 腿1（绑定优先 env 兜底）。云端引擎 Key 在宿主内存，旁车拿不到=401 如实回传；绑定本地引擎（herdsman）是主用法。
- 三个旁车 MCP 行的 `toolCallTimeoutMs` 是 600000，不要调回宿主缺省的 60s：旁车的长活自带预算（longdocs 的 python-docx 导出 300s，整册实测曾贴着 120s），调低了 `book_build` / `longdoc_build` / `proposal_export` 会在宿主侧先超时。超时按 `MCP_TIMEOUT` 归类、不算连接故障，旁车进程不停、活照干，但结果回不到会话。`gaea-test` 那两行是测试服务器，与此无关。

- `gaea-sidebar\build.mjs` 必须委托 `scripts\fork-sidebar.mjs`，不得用旧 spike `client\index.tsx` 覆盖正式 bundle。**导航壳不要并进别的包**（2026-12-13 实证翻车：desktop+sidebar 拼一份 client.js 双注册，真机左栏消失后还原；loader 队列层面其实全量 drain 多注册，真因未定位——疑似双注册的 ownerId 指向已不存在的包条目 realm 建不起来，定位前别重试）。**合并他人客户端的实证可行形态=单注册+工厂体内嵌**：对方 factory 体原样抽成 ES 模块，本包注册时以 loader require 求值取 exports、apply 代调（开机动画 dsh-boot-video 即此形态，真机过验；市场件原包留在 node_modules 当库零改动，bundles 清单不再列它、宿主面由 gaea-desktop apply 动态激活）。loader 的 require 就是 bundle 外层 IIFE 的形参，源码里直接用、不走 window 中转。
- **并入一件就把它的失败面一起并进来**（2026-12-14 合并审计）：合并前各件独立注册、一家求值失败只死自己；并入后客户端只有一个外层 try、宿主只有一个 `apply`。所以——内嵌件的工厂求值要包在它自己的 try 里（失败只丢它自己并 `console.error` 留痕）；宿主半边的旁务（如开机素材防再冲）要在调用点兜底告警，不能让它抛错打断 `apply`、把品牌 / 反馈 / 片头一起带走；异步落到 ctx 上的激活要带回收标记（作用域回收后晚到的 `ctx.effect` / `ctx.on` / `ctx.inject` 会被 cordis 以 `INACTIVE_EFFECT` 拒掉）。**「注册到了」不等于「通了」**：冒烟要把写出去的地址（页面头链接、清单图标、API 路径）拿去路由表里对、再真调一遍 handler——图标链接写成没人应答的 `./gaea-icon-256.png`，「路由注册到了」的断言一直绿，标签页图标却 404 了两天。**冒烟台的 ctx 桩没有真 cordis 的属性访问闸**：没 inject 的服务属性在真 ctx 上一读就抛（`cannot get property … without inject`），桩上却读得到——服务缺席的分支要专门造场景测，取服务只走 `ctx.get`。
- `plugins\_shared\client\` 是跨面板共享视图（插图 `illustrations.tsx`、产物 `artifacts.tsx`）：不成包、不进 node_modules，由文学库/造价库/方案库/右栏扩展四个 bundle 各自相对路径引入。**改它之后四个 bundle 都要重 build**（冒烟跑的是 `lib\client.js`，漏 build 会拿旧包得出「已修好」的假结论）。
- `plugins` + chr(92) + 'gaea-toolbox' + chr(92) + '`（工具箱管理面板，2026-12-14）：一级导轨「工具箱」→ 三工作区（工具目录/技能目录/MCP 行管理）。数据面=patch 文件行块走读 + MCP 行 stdio 探活（spawn 握手 tools/list，并发 3、9s 超时）；写链=profile patch 受控行编辑（mcp 行 disabled 增删、技能 customSkillDirs 字面路径行增删），行锚定+原子写，「登记配置、新会话生效」语义；agent-memory 行 M7 守卫钉定不开放启停。**面板进一级导轨的三件缺一不可**：fork-sidebar 的 RAIL+__GAEA_BOARD_META+saved-board 白名单三处加项、profile package.json 依赖+bundles、插件自身 panellist 登记（`slots.register({name:'sidebar.panellist', id, order, label}, Icon)`——只注册 main 槽时 panelIds 缺席、导轨点击落空，2026-12-14 实测）。冒烟=panel-smoke/toolbox.mjs（20 断言）。
- 插图与产物（M6）的接线口径：
  - `gaea-sidepanel`（右栏「产物」「插图」「记忆星云」页签 + 会话头入口 + 宿主路由 `/api/gaea-sidepanel/artifacts*`）是根级包：`home\profiles\web\package.json` 的 `dependencies` 与 `dsh.profile.bundles` 各一行、`pnpm-lock.yaml` importer 一条、`node_modules` 下目录联接——四处缺一则重启后不加载。**新加的包要重启 3094 才加载**（补丁热重载只换已加载插件的代码；已加载包的 `lib\index.js` 改动随补丁文件**内容**变化的热重载换新——只 `touch` 改 mtime 不触发，换没换先用只在 新代码里才有的只读特征确认，别假定）。
  - **宿主路由命名空间必须在 `/api` 前缀下**：`connection.fetch.register` 的所有路由由 webServer 上唯一的 `/api` 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection `API_PATH`），挂在别的命名空间（如最初的 `/gaea/gapi`）进不了分发器，webServer 直接回空 404（2026-12-13 真机实证；宿主冒烟的 connection 桩暴露不了这一点）。要走 `/gaea/*` 命名空间就得挂 webServer 层（gaea-cost 同款，代理旁车守护时才值得）。
  - 会话 `image_gen` 不挂根级——`tools` 是 agent 作用域服务，根级拿不到。2026-12-13 并插件后工具面并入 `gaea-dream`：预设 `plugins` 清单行写 `- id: gaea-dream / name: gaea-dream / config: { face: tool }`（`face: tool` 走会话工具面，缺省/根级走面板面——`lib\imagegen.js`，与绘梦面板共用 `lib\runtime.js` 同一条生成链、同一个作业位）。要给别的预设开生图，照抄这行即可；**工具面必须把注入作用域的 ctx 原样交给 `registerImageGenTool`**——生成链靠 `ctx.get('credentials')` 取模型中心贴的引擎 Key，包一层裸对象 Key 就永远取不到、要 Key 的云端引擎一律 401（2026-12-13 合并时踩过，本地引擎不要 Key 所以真机没暴露；`host-smoke\imagegen.test.mjs` 现在走 `apply()` 接线 + 要 Key 的假引擎守着）；**能力绑定停在不在线的引擎上工具会连打三次 fetch failed**（模型中心能力包里把生图切回在位引擎即可）。
  - `present`（产物交付卡）三个板块预设都挂；`check-patch-yaml.mjs` 守着这几行与文学 persona 的「image_gen 已开通」口径。
  - 文学插图的数据面在文学旁车 HTTP 面（`/api/gallery`、`/api/chapter-images`、`/api/image`、`/api/illustration/bind|save`），面板守护进程跑的是 exe——改了旁车要重启 3094，面板才连得上新路由。
- `home\profiles\web\cordis.patch.yml` 中 `ui-sidebar` 与 `logo-swap` 必须禁用；`dshmarket` 可能回写该文件，发布前重跑补丁校验。
- **`dsh-ops` 在宿主 0.3.0 上必须保持挂起，且不得给版本豁免**（2026-12-14 真机事故：用户报「新建会话失败」）：它的 `engines.dsh` 是 `>=0.2.2-rc.1 <0.2.3-0 || 0.2.3-alpha.2`，npm 最新 0.5.7 至今未适配 0.3.0。一旦启用，每个新会话都创建失败（`gateway/internal: failed to create session: AggregateError: Publication lifecycle cleanup failed`，出自 dsh-ops `lib\publication\registrar.js`），只留下三条头记录、没有 `model/selection` 的残缺会话。事发经过=`compatibility.json` 里有 `dsh-ops@0.5.7` 豁免，插件页回写的尾部行 `- id: dsh-ops / disabled: false` 盖掉了前面的挂起行（**同 id 多行时后行覆盖前行，扫尾部的回写行**）。**豁免已摘**：没有豁免时宿主自己的兼容性预检会把该行强制 disabled（stderr 落 `disabling profile plugin row "dsh-ops"`），插件页点了启用也生效不了——别再豁免它；上游出了 `engines.dsh` 含 0.3.0 的适配版才恢复。
- **按预设绑定的模型 id 必须是对话路由目录里在位的档**（`llm.isModelInCatalog`）：core 路由接受未列目录的模型 id、`agent.model.select()` 不报错，但钉了目录外模型的新会话会落到「请选择模型」发不出消息。2026-12-14 实例：DeepSeek 账号目录把 `deepseek-chat` 换成了 `deepseek-v4-pro`（现有 `deepseek-flash` / `deepseek-v4-pro`），钉旧 id 的 chat / 方案 / gaea-test 绑定全成死绑定。三道闸：`gaea-modelcenter\lib\preset-bind.js` 绑定前过目录闸（不在目录→跳过并只告警一次，会话留在全局默认模型上）；模型中心 `getBindings` 回 `issues`（面板行内告警 + 实时路由条 ⚠）、`setBindings` 当场拒判得了的无效绑定（路由未注册 / 目录读不出 / 目录为空判不了，不拦）；`check-patch-yaml.mjs` 查三处不得钉 `RETIRED_MODEL_IDS`。再遇到模型下线：往该表加一行、把数据改指在位模型（改 `plugins\gaea-modelcenter\cordis.patch.yml` 的缺省绑定与 home 覆盖块）。
- `scripts\check-patch-yaml.mjs` 是补丁层与接线的守门（预设行 / persona 口径 / present / agent-memory / dsh-ops 挂起 / 绑定不钉已下线模型 id / 豁免表不含 dsh-ops，末段用宿主 `evaluatePluginCompatibility` 对真实文件求值）。被检树按脚本所在仓库根取（2026-12-14 前写死 `C:/AI/Gaea`，干净树验证在 worktree 里跑等于验主树），`GAEA_ROOT` 可改指别的树做沙箱负向测试。**插件页 / 插件市场回写补丁文件之后、动过绑定或豁免表之后都要跑它**——dsh-ops 那次它本来就能拦，只是没人跑。
- 长期记忆（M7，社区件）接线口径：`dsh-nebula-memory`（面板+引擎）与 `nebula-memory-mcp`（会话侧六工具）两包、两枚 pnpm patch（`patches\`——跨家串库防护钉 8899、`namespace:""` 空串出口、**宿主四工具扁平 parameters 改正规 JSON Schema**——裸注册路径不经过 defineTool 归一化，扁平形状流到 xAI 会被 strict 校验 400 拒收）+ `compatibility.json` 版本豁免；五预设各一行 `agent-memory`，业务三预设 `NEBULA_DEFAULT_NAMESPACE` 子库，数据在 `home\memory-nebula-data`（不入库，`home\memory-nebula.json` 钉口，**`"tools": false` 关掉宿主四工具**——它们 namespace 盲、写面板引擎的根默认库，业务会话的记忆会漏进个人库；会话侧只留 namespace 感知的 `mcp__agent-memory__*`）。**新 bundle 要重启 3094**；上游升级时两枚 patch、豁免与 `tools:false` 要按新版本复核重做。
- `sidebar.panellist` 槽（官方左栏面板行）在 V5 **没有渲染方**（`ui-sidebar` 已禁用换 `gaea-sidebar`）：社区件把侧栏入口注册到该槽时入口不落，要在自家 UI（如右栏 `sidebarRightTabs`）给它一个家（记忆星云页签即此来由）。
- 发布包只从 Git 提交导出；不得把 `home` 用户数据、`work` 证据、运行时或依赖目录打进源码包。

## 本机安装与干净树验证

- **本机安装**（用户拍板：只在本机使用，桌面快捷方式 + 独立窗口壳；官方桌面端探查结论=Electron 完整产品、DSH_HOME 可继承但品牌与自带 dsh 版本不可控，放弃注入路线）：
  - 桌面 `Gaea.lnk` → `scripts\start-v5-app.ps1`（服务保障：TCP+HTTP 双重探活，TCP 单独会骗——垂死监听还能 accept；自启服务优先读本启动日志的新 token，复用已运行服务走 `home\run\web-url.txt` 交接，再回退扫 `home\logs\v5-*.log` 最新 token）。
  - **窗口打开 = 默认浏览器**（用户二次拍板 2026-12-13：桌面壳弃用——启动器只保障服务后 `Start-Process $url`；带 token URL 免配对）。页面内品牌由 `plugins\gaea-desktop` 一件承担（favicon/apple-touch/manifest 三链接换 Gaea + 标题后缀→Gaea + 主输入框 120px；2026-12-13 并插件后 brand-gaea/gaea-titlebar/gaea-feedback 三件已并入它，不再单独存在），浏览器里即生效。
  - 桌面壳 `tools\gaea-shell\`（WebView2 轻壳）**保留在库但默认不启用**：`node tools\gaea-shell\build.mjs` 可出 `runtime\bin\gaea-shell.exe`（启动器已不再调它；想要独立窗口时手动启动 `gaea-shell.exe <url>`，图标/标题同样归 Gaea）。ico/png 由 `scripts\make-gaea-ico.mjs` 从 gaea-desktop 内嵌 PNG 提取生成（png 同源落 `runtime\gaea-icon.png`）。
  - **PWA 链**（浏览器/已安装入口）：`plugins\gaea-desktop` 接管 `/manifest.webmanifest`（Gaea 名字+图标，standalone）+ `/gaea-desktop/icon-256.png` 图标路由 + `tapIndex` 改写页面头（manifest/apple-touch-icon/favicon 全换 Gaea），客户端半边把标题后缀「DeepSeek Harness」→「Gaea」（字面量烘焙在官方前端包里，只能客户端替换）。Edge「安装此站点为应用」一次即得 Gaea 图标入口。
  - 改 brand logo / 换端口后：重生成 ico/png、重跑壳 build、快捷方式不用动；启动器不杀服务——停服务用 `netstat` 找 3094 的 PID 再 taskkill。
  - 社区件探查结论（不再装回）：`dsh-pwa-icon`（零权限，manifest 抢占+图标）可用但 dsh 版本闸需豁免且与我们的插件职责重叠；`@lukstei/dsh-client-pwa` 宿主半边在 0.3.0 直接 TypeError；`@liuzw/dsh-pwa-ui` 的 WCO 胶水与我们的 manifest 路由互相冲突。官方桌面注入 DSH_HOME 的路线已实证放弃（首启初始化不完整+品牌不可控+自带 dsh 版本写 home 有污染风险）。
- **干净树验证**：`node scripts\clean-tree-verify.mjs`（--keep 保留现场）——git worktree（HEAD）→ 拷便携 Node → 根 npm install → **worktree profile 的 `link:C:/AI/Gaea/plugins/` 改写为相对路径**（否则插件代码解析回主树，验证不干净）+ 旁车 exe 路径改本树 → pnpm install → go build 三 exe + 品牌资产（ico/png）+ 壳 exe → 八面板 build → 三静态检查 → 双冒烟 → boot 冒烟（3095 探活 401）。已知边界：worktree nebula 引擎若被触发会探到主实例 8899（boot 不开面板无碍）。（旧 brand-gaea `file:` tgz 边界已随 2026-12-13 并插件消失。）
