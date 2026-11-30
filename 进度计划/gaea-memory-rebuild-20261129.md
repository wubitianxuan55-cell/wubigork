# gaea 记忆体系从零重建·计划与接续单（2026-11-29）

> 状态（2026-11-29 第五次会话·后半）：**已并回 main 并装机**。用户令「按照你的判断继续」后：本线记录提交 `bbe0ed5e` → 分支合 main `1eb80529`（外观线圆角契约对齐）→ **main 合并提交 `06e6df8a`** → 包 `gaea-memory-20261129-06e6df8a` 冒烟 200、装机 → 导入办公 52 条并整理归属 → 用户装机后反馈「记忆面板没有删除按钮」，修复 `6bb3e7bb` → 包 `gaea-memory-20261129-6bb3e7bb` 冒烟 200、装机（PID 42824，现役）；`bc7e66b0` 同步 wailsjs 生成物。**都未 push**（main 领先 origin/main 11 个提交）。界面走查留给用户；后端在真实数据副本上探针通过。下一包 = 人格状态机退役（§12；用户已令按我的判断走，四个待定点按我的建议定，见 §12.4）。
>
> 状态（2026-11-29 第五次会话·前半）：**包 1b「AI 反馈加强」全部落地，本地提交 `74a618a0`**（工作树 `mnemo-p1` 干净；分支 `feat/memory-rebuild` 在 `33441b2b` 之上，领先 origin/main 6 个提交，未推送）。用户本轮两条口径已落进代码与守卫（§5.4）：①反馈不是记忆，任何反馈内容不进上下文；②反馈不问用户，模型自己决定，系统负责提醒。**仍等用户令**的四件事不变：人格状态机退役（先过目 §12）、并回 main、干净树打包装机 + 真机走查、导入办公 52 条。用户数据零触碰。
>
> 状态（2026-11-29 第四次会话收口）：**包 1 全部落地：步 1、2 = `0893be2c`，步 3 + 4 + 5 = `a1c09a1a`；包 2 落地 = `9aa0d731`，收尾补测 = `33441b2b`**（分支 `feat/memory-rebuild`，本地未推送，领先 origin/main 5 个提交；包 1 界面按用户拍板的「脑舞台」重做）。工作树 `.worktrees/mnemo-p1` 干净。用户数据零触碰（没跑导入、没装机、没打包）。
> **本轮用户拍板**：「聊天板块增加记忆工具，人格相关代码全部退役」——我问过一次范围，用户选**连人格状态机一起拆、角色库保留**；约定本包绿了之后先出「会跟着消失的功能」清单（§12）给用户过目，再动状态机。清单已出，**等用户过目**。
> 调研事实源：`docs/gaea-memory-systems-survey-2026-11.md`（13 个系统的源码级核实，锚点 `C:\AI\re\<仓库>\…`）。
> 本单是这条线的唯一接续入口：每完成一步回写 §7 的状态；提交号、包名、PID 记在 §9。

## 0. 下个会话从这里开始

1. 先读本单（§0 全部、§3.9、§7、§9 末十行、§10）；再读仓库 `AGENTS.md` 的构建节与 `docs/gaea-build-guide.md`（强制）。
2. 主树状态：本线**已并回 main**（`06e6df8a`，合并提交，main 为第一父）。main 现役 = `bc7e66b0`（其后还有修复 `6bb3e7bb` 与生成物同步 `bc7e66b0`），装机位 = `6bb3e7bb`（PID 42824）。main 领先 origin/main 11 个提交，**都没 push**（push 等用户令）。大的改动继续在隔离工作树里做：`.worktrees/mnemo-p1`（分支 `feat/memory-rebuild`，已快进到 main；带 node_modules junction，删树前必须先摘）。本单已入库，直接在主树改。
   两个本地写的整理脚本在主树 `.tmp/`（不入库）：`curate_mnemo.go`（导入结果整理，默认干跑）、`probe_mnemo_real.go`（真实记忆根副本上的只读探针）、`walk_panel.mjs` / `walk_delete2.mjs` / `walk_hover.mjs`（无头 Edge 走查）。
3. **工作树里别 reset、别 stash、别 checkout**；`git stash list` 里那条 `zcode-aborted-run-2026-10-24` 不是本线的，别动。
4. 包 1、包 2、包 1b 已并回 main 并装机（提交号见 §9）。用户 11-29 令「按照你的判断继续」，原先等令的四件里**已办**：并回 main、干净树打包装机、导入办公 52 条（含归属整理，见 §9）。**正在办**：人格状态机退役（§12，按我的建议定四个待定点）。**仍等用户令**：push；界面真机走查（中枢五层 / 面板 / 聊天入口，留给用户）；旧数据清理（旧库备份件、`ai-feedback.jsonl`、`hermes.db` 旧表）。动代码前发一条消息报文件清单，不等回复继续做。**用户的三条口径对本线全程有效**：反馈不是记忆、不进上下文（§5.4）；反馈不问用户、模型自己决定、系统负责提醒（§5.4）；**破坏性操作要给明写的入口**——按钮就叫「删除」，不能只在点开详情后才找得到、也不能只藏在「更多」里（2026-11-29 装机后反馈，修复 `6bb3e7bb`）。
5. 界面继续改之前先读 `design-system/gaea/pages/memoryhub.md` 顶部的「脑舞台」条目（技能检索结论、信息架构、约束都在里面），再载入 `ui-ux-pro-max`。
6. **动用户数据的脚本一律默认干跑 + 显式暗号确认**（2026-11-29 教训，见 §9）：先拿临时目录跑通「确认零写入」，再对真实数据跑只读报告。
7. 在工作树里跑前端命令**不能走 pnpm**（`pnpm exec` 会因 node_modules 是 junction 而拒绝执行），直接调二进制：`node node_modules/typescript/bin/tsc -b`、`node node_modules/vitest/vitest.mjs run <路径>`、`node node_modules/eslint/bin/eslint.js <路径>`、`npm.cmd run build`。
8. **委派子代理有用量上限**：第四次会话前端清理委派出去，子代理做到一半因 5 小时用量上限失败；它做完的部分要自己逐项核（tsc、残留搜索、生成器无漂移、CSS 类引用），没做完的自己接。大块机械清理可以委派，但验收不能省。

### 0.1 现状一句话

新记忆系统（包 1 / 包 1b / 包 2）已并回 main 并装机（现役 `6bb3e7bb`，PID 42824）：后端、共享浏览件、中枢「脑舞台」、办公 / 文学 / 绘梦三处面板、聊天接入、AI 反馈加强全部在用户手里；办公在用记忆 52 条已导入并整理归属；删除入口按用户反馈改成明写的。没做的：人格状态机退役（§12，下一包）、push、界面真机走查（留给用户）、文档收口、包 3 清场。

### 0.2 还没做的事

| 事项 | 说明 |
|---|---|
| 人格状态机退役 | 用户已选「连人格状态机一起拆，角色库保留」，11-29 令「按照你的判断继续」。清单在 §12，四个待定点按 §12.4 里我的建议定；预期是大刀（引擎约八千行 + 语音 / 微信 / 聊天页 / 角色库弹窗的接缝） |
| 包 1b 反馈加强 | **已装机**：独立反馈库、上下文程序带、状态与去向、同签名聚合 + 疑似重复并入、批次交接、循环守卫提醒、点踩提醒、共享反馈面板；口径见 §5.4、细化决定见 §3.11。**未做**：聊天板块没有 `ai_feedback`（它的工具面不走 boot，见 §10-32）；建议随状态机退役那一刀一起做（都要动聊天引擎） |
| push | main 领先 origin/main 11 个提交，都未推送；等用户令 |
| 真机走查（界面，留给用户） | 中枢五层（网络 / 记忆 / 固化 / 反馈 / 资料）、召回框与点亮、念卡行尾删除图标、笔记卡、便签、待认领；办公 / 文学 / 绘梦三处面板；`remember` 确认卡；**聊天**：普通对话与角色对话各发几轮看逐字流式还在、右栏记忆入口、模型提出记忆后的便签卡、角色库「记忆」页。后端已在真实数据副本上探针（§9）。应用自带调试口（CDP 9333）在现役 WebView2 运行时下没开（`GAEA_WEBVIEW_DEBUG=1` 只写日志），我没法不接管鼠标键盘去驱动界面 |
| 文档收口 | `docs/MEMORY_ARCHITECTURE.md` 已有取代横幅，新架构文档未写；`docs/gaea-memory-isolation-design.md` / `DREAM_WRITE_POLICY.md` / `memory-eval-set.md` 待归档（`node scripts/check-docs.mjs`） |
| 包 3 清场 | 残余旧层（见 §10-27）与旧数据清理（经确认：`Hephaestus.db.bak-20261129-150250-pre-mnemo{,-wal,-shm}` 三个备份件、`ai-feedback.jsonl`、`hermes.db` 七张旧表、`wenxue-brain` 目录） |

### 0.3 这次的界面是什么样（给下次接手的人）

- **中枢 = 脑舞台**（用户三选一拍板）。没有左轨、状态条、检查器。神经网络铺满整页是首页本身；左上身份胶囊 + 一行状态 + 召回框，右上贴边小胶囊（向量 / 精排、资料计数、记忆开关、重建索引、记一条），右侧浮出笔记卡，底部停靠条五层：网络 / 记忆 / 固化 / 反馈 / 资料。别的层打开时场景退成底纹。
- **共享件** `frontend/src/components/memory/`：`MemoryBrowser`（召回框 + 筹片 + 念卡流｜笔记卡）、`EntryList`（念卡）、`EntryDetail`（笔记卡）、`EntryEditor`（便签 / 编辑）、`EntryExtras`（旧版本 / 相近）、`DocsPanel`（规则文档）、`BoardMemoryPanel`（板块面板 = 记忆｜规则文档｜反馈）、`UnclaimedPanel`（待认领搬迁）、`actions.ts`（操作表）、`capture.ts`（便签解析）。组件不 import 任何板块的桥：挂载方把本树的 `app` 当 `MemBridge` 传进来。
- **三处挂载**：办公 `gaea/components/MemoryPanel.tsx`、文学 `wenxue/components/WenxueMemoryPanel.tsx`（套 HubFrame，`hideTitle`）、绘梦 `components/imagegen/HuimengMemorySeat.tsx`（`pages/ImageGenPage.tsx` 轨道「工具」组的「记忆」tab，`docs={false}`）。板块面板默认只看「板块级 + 本工作区」（`dirs: ["", 当前目录键]`），可切「全部」。
- **中枢的层**：记忆（板块筹片：全部 / 办公 / 文学 / 绘梦 / 聊天（旧）；待认领是顶部可展开的一段；念卡点开浮出笔记卡）、固化（左：已固化；右：`DocsView` = 规则文档 + 技能结晶）、反馈（`AIFeedbackSection`）、资料（项目资料 / 数字生命 / 数据库）。
- **纯逻辑可单测**：`pages/memory-hub/logic.ts`（层、命中归一、节点 id）、`neuralLayout.ts`（排法、命中半径）、`components/memory/capture.ts`。

### 0.6 第二次会话的前端断点（存档：第三次会话已全部做完，留作核对清单）

已完成：

- `wails generate module` 已重跑，`frontend/wailsjs/go/app/MemoryB.d.ts|.js` 与 `models.ts` 已是新绑定面（真差异 9 个文件；其余 M 是 CRLF 幻影，用 `git diff --ignore-cr-at-eol --stat` 判）。重跑前仓根要先有 `dist/index.html` 占位（vite 的 outDir 是 `../dist`，已 gitignore），否则 embed 报 `pattern all:dist: no matching files`。
- 生成器三件已重导：`frontend/src/gaea/lib/bindingNames.ts`（663 名）、`legacyBindings.ts`（legacy 197 名 = 663 − 认领 466）、`mock/bindingSignatures.ts`。命令：仓根 `go run ./scripts/gen_bindings`（门面）、`-legacy-ts`、`-signatures-ts`、`-names`（输出重定向成 bindingNames.ts，tab 缩进 + 尾部 `] as const;`）。

未做，按序：

1. `frontend/src/gaea/lib/types/memory.ts` 重写：删旧类型（`MemoryView` / `MemoryFact` / `MemoryDoc` / `MemoryScope` / `MemoryArchive`、Lifecycle、Eval、Archived、Suggestion、Profile、HubOverview、Graph、SemanticGraph、Duplicate、`WenxueMemory*`、memhub 四件 `MemSourceView` / `MemEntry` / `MemFilter` / `MemPage` / `MemSummary`），换成 `WireShape<AppModels.Mem*>`（§0.3）；留 `Database*`、`UploadFileRow`、`SkillDistill*`、`SkillStatView`、`AIFeedbackItem`。
2. `gaea/lib/bridge/memory.ts`：`MemoryBindings` 接口按 §0.3 重写。统一检索的返回里 `brain` 组已改成 `memory`（`MemHitView[]`），相应类型与消费方一起改。
3. `gaea/lib/bridge/mappings.ts`：删 §0.4 的短名（去掉 `Gaea` 前缀），加 §0.3 的 23 个短名（`MemoryXxx: "GaeaMemoryXxx"`）。
4. `gaea/lib/spaceBindings.ts`：同步删加，保持 `键: "work",` 行格式（生成器逐行解析）；`spaceBindings.test.ts` 的数量锁跟着改。
5. `gaea/lib/mock/memory.ts`（浏览器 dev mock）按新面重写；`mock/contract.test.ts` 按新签名清单查。
6. 文学一侧同名件：`wenxue/lib/{types/memory.ts, bridge/wenxue.ts, bridge/mappings.ts, mock/memory.ts, spaceBindings.ts}` 删 `WenxueMemory*` / `WenxueRemember` 等旧绑定；`wenxue/lib/disabledDomains.ts` 的 `DISABLED_TOOL_NAMES` 删 `fact_*` 三件（与 Go 侧 `wenxue_tool_policy.go` 同源，有漂移守卫）；`wenxue/lib/bindingNames.ts` 是手工副本（本来就落后于生成器），`bindingSignatures.ts` / `legacyBindings.ts` 同理——建议直接照 gaea 那份重导。
7. `cd frontend && pnpm exec tsc -b`，按报错逐个处理消费面（已知清单见 §0.4）。
8. 界面（**先载入 `design` 技能**）：
   - 中枢 `pages/MemoryHubPage.tsx` + `pages/memory-hub/*`：新外壳（神经网络视觉 / 记忆 / 回收站 / 规则文档 / 反馈），汇总吃 `GaeaMemoryOverview`（带项目资料数、会话数、附件数）；删 `MergeDuplicatesPanel`、`ProfileFactModal`、`ProfileConflictBanner`、`gaea/components/memoryhub/GraphView.tsx`（旧 3D 图谱；神经网络视觉是新件，数据来自 `GaeaMemoryGraph`）。`WhisperExtras` 是聊天人格记忆，留到包 2 随聊天线处理（届时先出依赖清单）。
   - 办公面板 `gaea/components/MemoryPanel.tsx` → `components/memory/MemoryBrowser`（source=office）；删 `ArchivesSection`、`MorningBriefCard`（连测试）。
   - 文学面板 `wenxue/components/WenxueMemoryPanel.tsx`（连测试）→ `MemoryBrowser`（source=wenxue；隐藏作品服务端恒滤）。
   - 绘梦：新挂载点（source=huimeng，先留席位）。
   - `components/settings/categories.tsx` 的记忆设置项删改（`GaeaSetMemoryEnabled` 保留）；`gaea/lib/memoryPeek.ts`（连测试）删 `fact_add` 分支；`gaea/components/Message.test.tsx`、`boards/manifests.ts`、`boards/boardIcons.tsx`（连测试）按 tsc 报错改。
   - 五对逐字节相同的复制件（`FactCard` / `MemoryPeekModal` / `EmptyState` / `memoryPeek` / `factTypeLabel`，gaea 与 wenxue 各一份）删。
   - 共享组件 `components/memory/types.ts`：`MemEntry` 还带着 `space` / `kind` / persona 等旧字段（徽标用到 `entry.space`），新线格式没有 `space`——挂载时补或精简组件；`MemSourceKey` 改成四个板块键；`MemStatus` 去掉 `decaying`。
9. 门禁：`pnpm run build`、`pnpm test`、`pnpm lint`；再在仓根按构建指南 `wails build -s -ldflags "-s -w" -trimpath`，之后重导生成器三件并复核无漂移。

### 0.4 新绑定面（前端契约，`MemoryB` 门面，全部在 `internal/app/gaea_mnemo_bindings.go`）

短名 = 去 `Gaea` 前缀。线格式全部 camelCase（Go 结构体带 json 标签，`TestWireShapeGuard` 钉着）。

| 短名 | Go 签名 | 用途 |
|---|---|---|
| `MemorySources` | `() => MemSourceView[]` | 四个板块作为来源的可用性与在用数 |
| `MemoryEntries` | `(f: MemFilterView) => MemPageView` | 列表（分页；隐藏作品恒滤） |
| `MemoryEntry` | `(source, dir, name) => MemEntryDetailView` | 详情 + 旧版本 + 近邻 |
| `MemoryWorkspaces` | `(board) => MemWorkspaceView[]` | 归属目录清单（板块级 / 待认领 / 各工作区） |
| `MemoryRecall` | `(f, query, limit) => MemRecallView` | 混合检索（与逐轮召回同一条管线），带各臂归因与降级说明 |
| `MemoryGraph` | `(f, minSim, maxPer) => MemGraphView` | 神经网络视图：节点 + 向量相似连线 |
| `MemoryNeighbors` | `(draft: MemEntryView) => MemEntryView[]` | 存前查近邻 |
| `MemoryOverview` | `() => MemOverviewView` | 汇总：各板块计数、待认领、检索后端健康、项目资料数 / 会话数 / 附件数 |
| `MemoryStatus` | `() => MemStatusView` | 后端健康 + 各板块引擎会话（工作区、模式、可见数、最近召回轨迹） |
| `MemoryDocs` | `(board) => MemDocsView` | 规则文档与可写范围（引擎未就绪报错） |
| `MemorySave` | `(v: MemEntryView) => MemEntryView` | 新建 / 更新（界面手写直接存） |
| `MemoryRename` | `(source, dir, name, newName) => MemEntryView` | 改引用键 |
| `MemoryArchive` / `MemoryUnarchive` | `(source, dir, name) => void` | 回收站 |
| `MemoryInvalidate` / `MemoryRestore` | `(source, dir, name[, reason, supersededBy]) => void` | 失效 / 撤销失效 |
| `MemorySetPinned` | `(source, dir, name, pinned) => void` | 固化 |
| `MemoryPurge` | `(source, dir, name) => void` | 彻底删除（界面须先确认） |
| `MemoryMove` | `(source, fromDir, toDir, names, toPath) => void` | 换归属目录（撞名整批拒绝） |
| `MemoryDocAppend` / `MemoryDocWrite` | `(board, path, note|body) => string` | 规则文档追加 / 覆盖 |
| `MemoryRebuild` | `() => mnemo.SyncStats` | 清空派生索引后重建 |

类型（`AppModels.*`）：`MemSourceView`、`MemEntryView`、`MemFilterView`、`MemPageView`、`MemWorkspaceView`、`MemEntryDetailView`、`MemHitView`、`MemRecallView`、`MemBoardStatView`、`MemOverviewView`、`MemBoardSessionView`、`MemStatusView`、`MemDocView`、`MemDocScopeView`、`MemDocsView`、`MemGraphNodeView`、`MemGraphLinkView`、`MemGraphView`；另有 `mnemo.Health`、`mnemo.RecallTrace`、`mnemo.SyncStats`。

关键字段：

- `MemEntryView`：`source`（板块键 office / wenxue / huimeng / chat）、`id`（引用键 = 文件名）、`dir`（归属目录键；空 = 板块级）、`level`（board / workspace / unclaimed）、`status`（active / pinned / invalid / archived；详情里的旧版本为 history）、`workspace` / `workspaceName` / `workspaceCurrent` / `workspaceUnknown`、`mode` / `modeLabel`、`pinned`、`origin`、`useCount` / `lastUsedAt`、`invalidReason` / `supersededBy`、`archivedAt`，其余同共享组件。
- `MemFilterView`：`sources`（板块键数组，空 = 全部）、`workspace`（工作区路径或目录键）、`dirs`、`mode`、`status`、`type`、`query`（子串）、`ids`、`limit`（默认 200，上限 1000）、`offset`。
- `MemPageView`：`entries` / `total` / `limit` / `offset` / `truncated` / `notes`（空页也是 `[]`，不是 null）。
- `MemGraphView`：`nodes`（id = `板块|目录键|名称`、`group`、`current`…）/ `links`（`source` / `target` / `sim`）/ `semantic` / `note`。

### 0.5 已删的 46 个绑定与受影响的前端文件（第三次会话已全部处理完）

已删绑定（绑定名清单里的 46 个，外加本来就在零调用名单里的 `MainBrainChat`）：`BrainSearch` `MainBrainChat`；`GaeaFactBase` `GaeaFactBaseClear` `GaeaFactBasePromote`；`GaeaMemory` `GaeaRemember` `GaeaForget` `GaeaUpdateFact` `GaeaChangeFactType` `GaeaSaveDoc`；`GaeaMemoryArchivedList` `GaeaMemoryCleanupArchived` `GaeaMemoryUnarchiveBatch` `GaeaMemorySetRetentionDays` `GaeaMemoryLifecycle` `GaeaMemoryEvalRun` `GaeaMemoryFeedback` `GaeaMemoryMorningBrief` `GaeaMemoryDuplicates` `GaeaMemoryMerge` `GaeaMemorySuggestions` `GaeaMemorySummary` `GaeaMemoryHubOverview` `GaeaMemorySemanticGraph` `GaeaMemoryPin`；`GaeaAcceptMergeSuggestion` `GaeaAcceptSkillSuggestion`；`GaeaProfileList` `GaeaProfileSave` `GaeaProfileDelete` `GaeaProfileConflicts` `GaeaProfileResolveConflict`；`GaeaWenxueMemoryBrowse`；`WenxueMemory` `WenxueMemoryArchive` `WenxueMemoryArchivedList` `WenxueMemoryInvalidate` `WenxueMemoryPin` `WenxueMemoryRestoreInvalidate` `WenxueMemorySuggestions` `WenxueMemoryUnarchive` `WenxueRemember` `WenxueForget` `WenxueUpdateFact` `WenxueChangeFactType` `WenxueSaveDoc`。名字没变但签名变了：`GaeaMemorySources` / `GaeaMemoryEntries` / `GaeaMemoryRecall` / `GaeaMemoryGraph` / `GaeaMemoryUnarchive`。

引用了这些名字、要改或删的前端文件（30 个，另有生成物三件已重导）：

- `boards/boardIcons.tsx`、`boards/boardIcons.test.tsx`、`boards/manifests.ts`、`boards/manifests.test.ts`、`components/settings/categories.tsx`
- `gaea/components/Message.test.tsx`、`gaea/components/MorningBriefCard.tsx`、`gaea/components/MorningBriefCard.test.tsx`、`gaea/components/memoryhub/GraphView.tsx`
- `gaea/lib/bridge/mappings.ts`、`gaea/lib/bridge/memory.ts`、`gaea/lib/mock/memory.ts`、`gaea/lib/spaceBindings.ts`、`gaea/lib/spaceBindings.test.ts`、`gaea/lib/types/memory.ts`
- `gaea/lib/store.host.test.ts`、`gaea/lib/store.invalidate.test.ts`、`gaea/lib/store.t74.test.ts`、`gaea/lib/store.test.ts`
- `pages/MemoryHubPage.tsx`、`pages/memory-hub/MergeDuplicatesPanel.tsx`、`pages/memory-hub/OfficeArchivePanel.tsx`、`pages/memory-hub/ProfileFactModal.tsx`
- `wenxue/App.tsx`、`wenxue/components/WenxueMemoryPanel.tsx`、`wenxue/components/WenxueMemoryPanel.test.tsx`、`wenxue/lib/bridge/mappings.ts`、`wenxue/lib/bridge/wenxue.ts`、`wenxue/lib/mock/memory.ts`、`wenxue/lib/spaceBindings.ts`、`wenxue/lib/types/memory.ts`

（清单是按名字全字匹配搜出来的；只经类型间接受影响的文件不在里面，以 tsc 报错为准。）

### 0.7 门禁命令（复跑用；前端在工作树的 `frontend` 目录，直接调二进制，不走 pnpm）

```bash
node node_modules/typescript/bin/tsc -b                                  # 全前端含测试
node node_modules/vitest/vitest.mjs run src/components/memory src/pages/memory-hub src/pages/MemoryHubPage.test.tsx
node node_modules/vitest/vitest.mjs run                                  # 全量约 6 分钟：510 文件 4914 例
node node_modules/eslint/bin/eslint.js <改动文件…>
npm.cmd run build                                                        # tsc -b && vite build
# 仓根（PATH 前置主树 build/bin 与 ucrt64，系统默认 TMP/TEMP）：
wails build -s -ldflags "-s -w" -trimpath
go run ./scripts/gen_bindings -legacy-ts && go run ./scripts/gen_bindings -signatures-ts   # 之后 git diff --ignore-cr-at-eol 应无漂移
# 文学树的清单（生成器只落办公树）：node scripts/sync_wenxue_binding_lists.mjs（见 §9 第三次会话）
```

mock 走查（不装机）：`node node_modules/vite/bin/vite.js --port 5199 --strictPort false --host 127.0.0.1`，无头 Edge 另开调试口（别用 9333，那是用户在跑的壳），访问 `http://127.0.0.1:5199/?mock=1`（不带 `mock=1` 走 HTTP 桥，会报 RPC 404）。

### 0.8 后端收口时的验证命令（复跑用）

```bash
export PATH="/c/AI/wubigrok/build/bin:/c/Users/wubi/AppData/Local/Programs/Python/Python313:/c/msys64/ucrt64/bin:$PATH" CGO_ENABLED=1 CC=/c/msys64/ucrt64/bin/gcc.exe
go build ./internal/... && go vet ./internal/...          # main.go 的 embed 要先有仓根 dist/
STAGE="$LOCALAPPDATA/Temp/gaea-appstage-mnemo"; mkdir -p "$STAGE"
cp /c/AI/wubigrok/build/bin/{onnxruntime,sherpa-onnx-c-api,sherpa-onnx-cxx-api}.dll "$STAGE/"
go test -c -o "$STAGE/app.test.exe" ./internal/app/
node /c/AI/wubigrok/.tmp/run_app_shards.mjs "$(cygpath -w "$STAGE/app.test.exe")" 4 <新tag> 'C:\AI\wubigrok\.worktrees\mnemo-p1\internal\app'
go test -count=1 ./internal/gaea/...                      # voice/realtime、trajectory 各一例基线即红
golangci-lint run --new-from-rev=HEAD ./internal/...      # 全量跑会被 CRLF 与未启 cgo 的环境刷屏
```

`go test -exec scripts\cgo_test_dll_prep.cmd` 这个包装器会把 `-run` 里的 `|` 当管道吃掉，带或的用例过滤直接跑测试 exe。

## 1. 用户已拍板事项（2026-11-28）

| # | 决定 | 用户原话要点 |
|---|---|---|
| 1 | 旧记忆体系整体删除，从零重建 | 「gaea前期记忆体系全体删除，太混乱了。还不如从零开始搭建」 |
| 2 | 聊天、办公、文学、绘梦共用一套，暂时互不污染 | 「共用这套系统但暂时相互不污染」 |
| 3 | 检索不自己造，用本地模型的检索工具 | 「不要自己造轮子了，就用本地模型的检索工具。但只是建议，你自己判断」 |
| 4 | 调研必须读上游源码 | 「开源模型你去开源仓库拿到源码看」 |
| 5 | 聊天人格记忆退役 | 「人格记忆退役，前期已经证明失败」 |
| 6 | 编程板块暂不处理 | 「暂不处理」（Nebula 原样不动） |
| 7 | 旧数据只导入办公在用的 53 条 | 「只保留办公的53条导入新体系」 |
| 8 | 绘梦只留席位和管理面板 | 绘梦没有对话引擎，记忆暂无注入点 |
| 9 | 旧功能都不重建，中枢视觉重新做 | 「都不要，重新建立新的神经网络视觉」 |
| 10 | 方案 C（文件为真源 + 可重建索引）批准，下个会话开工 | 「很好，整理成文档和计划，我们下个会话开工」 |
| 11 | AI 反馈机制并入本线，加强完善 | 「模型的反馈机制，经过这几天的实际使用，用处很大，需要进一步加强完善，这个部分一起并入进来」 |
| 12 | 界面用技能重新设计，不要像数据库 | 「UI使用技能重新设计，不要搞成像数据库那种」（第三次会话中途） |
| 13 | 中枢布局走「脑舞台」 | 三选一（脑舞台 / 念流双栏 / 时间星河）里选了脑舞台：神经网络铺满整页，控件全是悬浮层，底部停靠条切层 |

仍然有效的红线（历次拍板，本线全程适用）：未经确认不写用户持久化数据；删大文件先列清单等确认；代码只落仓内 `.worktrees/`；界面简化不删功能（本线是用户明令删除旧体系，属例外，但「不重建清单」§6 已逐项过目）。

## 2. 背景：旧体系的病根与拆除面（实码 + 真实库探针）

- 约 5 万行：前端 2.5 万、`internal/gaea/memory` 1.2 万、应用层 0.9 万、聊天 0.5 万。
- 按「谁写的」分库，不按「关于什么」归属：办公事实与画像在 `Hephaestus.db`，图文脑是同一种表的另一个库文件，聊天 `hermes.db` 另一套表；自建 BM25、语义向量、三脑事实库、图谱、会话事实库各挂各的键。
- 归属靠路径反推：实盘办公 226 条，183 条对不回已知工作区。
- 写入门各板块各定：办公 `remember` 只在工位弹确认卡；会话事实、流水线验收、开机迁移不设门；画像写入绕过脱敏。
- 界面四份近似，5 对逐字节相同的复制文件，记忆绑定 60 多个（7 个无界面调用）。

**不能跟着删的共用件**：`Hephaestus.db` 整个文件（还托管方案库、文件向量、会话索引）；`internal/gaea/semantic`（文件检索、统一检索在用）；`internal/gaea/vecindex`（造价库）；`internal/gaea/sessionquery`（会话检索工具）；`internal/gaea/retrieval`（本地 embedding / 精排客户端，本线复用）；AI 反馈功能（§5，重新安家）；`spaces` 包。自建 BM25 只有旧记忆包在用，随拆。

## 3. 目标架构（方案 C）

### 3.1 形态

一条记忆 = 一个 Markdown 文件；**目录即归属**；索引是派生物，删掉可随时重建。

```
%APPDATA%\gaea\memory\
  office\ wenxue\ huimeng\ chat\     板块目录（键名）
    _board\                          板块级条目（该板块全部工作区生效）
    <工作区键>\                       工作区级条目
      _workspace.json                { path, name }  原始路径与名称
      MEMORY.md                      自动生成的索引（会话前缀用）
    _unclaimed\                      待认领（导入时对不回工作区的条目）
  _feedback\                         AI 反馈（§5）
  _index\index.db                    派生索引：文件指纹、向量、使用计数
```

- 工作区键沿用旧库的路径 slug 算法，导入时一一对应。
- 会话可见集 = 本板块 `_board\` ∪ 本工作区目录，再按模式过滤（通用 + 本模式）。跨板块没有任何查询入口。
- 规则文档（AGENTS.md 层级）保持文件、留在原位（办公 `%APPDATA%\gaea\`、文学原 `wenxue-brain\` 目录），加载逻辑原样搬进新包。

### 3.2 条目文件

```markdown
---
name: prefers-concise-answers      引用键 [MEM:name]，可见范围内唯一
title: …                           标题
summary: …                         一行钩子
type: feedback                     user | feedback | project | reference
mode:                              空=通用；cost | proposal
pinned: true                       固化：正文进会话前缀
tags: [a, b]
origin: agent                      manual | agent | imported
session: <来源会话 id>
created: 2026-11-29T00:00:00Z
updated: 2026-11-29T00:00:00Z
superseded_by:                     被谁取代（失效，不删除）
invalid_reason:
archived:                          归档时间
---
正文
```

frontmatter 只用 `键: 值` 行，不引 YAML 库。使用计数（次数、最近使用）记在索引里，不写回文件，免得每次引用都改文件。

### 3.3 检索管线（逐轮召回、`memory_search`、面板搜索共用）

1. 候选 = 会话可见集里未失效、未归档的条目。
2. 稠密臂：查询向量（本机 bge-m3 或 qwen3-embedding，超时约 1.5 秒），对候选向量逐个算余弦——**不上向量库**，进程内直接算。
3. 稀疏臂：中文字符二元组 + 英文词，停用二元组过滤。
4. 融合：RRF，k=60。
5. 精排：候选 ≥5 且本地精排可用时，取前 20 过交叉编码器（bge-reranker-v2-m3 或 qwen3-reranker），文本前拼日期。
6. 排除已在前缀里的固化条目；按名次贪心装预算，装不下跳过，全放不下给第一条。
7. 渲染成带 `[MEM:name]` 的行。

本地引擎没起时跳过第 2、5 步，只用字面匹配，不卡对话；面板如实显示「语义检索不可用」。

### 3.4 注入

- 会话开头拼一次前缀：规则文档 + 固化条目正文 + 索引行。按名称排序、不含时间戳，中途不变。
- 每轮在尾部召回。中途改动只进尾部提示，下一场会话才并入前缀。
- 回复里的 `[MEM:name]` 记一次使用；解析不到的键发出前剥掉。

### 3.5 写入门

- 只有两种来路：界面手写直接存；agent 经 `remember` 工具，**四个板块一律弹确认卡**。
- 落盘前脱敏（沿用现有四条正则）。
- 存之前查近邻，撞了让确认人选「更新那一条还是新增」；更新留旧版本。

### 3.6 工具与界面

- 工具仍是 `remember`（存 / 删）与 `memory_search`（检索 / 按名读），名字不变——各处登记表（spacetags、registrymap、compact、白名单）不用动。
- 浏览组件沿用今天写的 `frontend/src/components/memory/`（它只认「条目」，不绑具体库），挂中枢和各板块面板。
- 中枢：神经网络视觉 / 记忆 / 回收站 / 规则文档 / 反馈；原三个非记忆库（项目资料、数字生命、数据库）原样保留。

### 3.7 步 1 落地时的细化决定（2026-11-29，纯新增、未提交）

包 `internal/gaea/mnemo` 的文件：`mnemo.go`（条目 / 板块 / 位置）· `layout.go`（目录布局与工作区键）· `frontmatter.go`（`键: 值` 头）· `sanitize.go`（脱敏）· `store.go`（读写）· `similar.go`（存前查近邻）· `tokenize.go`（汉字二元组分词）· `index.go`（`_index\index.db`）· `search.go`（检索管线）· `session.go`（会话视图）· `docs.go`（规则文档）· `legacy.go`（旧库导入器）。

| # | 决定 | 出处 / 理由 |
|---|---|---|
| 1 | 稀疏臂 = 二元组 token 写进 FTS5，按 SQLite 内置 bm25 排序 | basic-memory 的 n-gram 列、mcp-memory-service 同类做法；不自己写打分公式。分词照 Nebula（汉字二元组 + 停用二元组过滤 + ≤4 字整词） |
| 2 | 每臂融合前截顶（ArmTop=30），RRF k=60 无权重 | Hindsight `fusion.py:8-26,29` |
| 3 | 稠密臂余弦下限 **0.50**；精排分下限 **0**（bge-reranker-v2-m3 原始 logit）；没有精排时字面臂命中要过命中率 **0.3**；每臂取 10、送精排前 10、有精排就精排 | **已校准**（2026-11-29 实弹：真实 52 条 × 57 道中文问句，49 正例全中、8 负例零误报；记录 `docs/gaea-mnemo-retrieval-calibration-2026-11.md`） |
| 4 | 召回行带正文（单行化；单条 400 字、整块 1000 字），不重复注摘要 | 摘要已在前缀索引里；Hindsight `fact_budget.py:43-87` 的装包法（全放不下保底给第一条） |
| 5 | `name` 允许汉字；没给名时从标题 / 摘要派生，再不行用内容哈希 | 中文标题不该退化成英文哈希；引用键 `[MEM:名称]` |
| 6 | 撞名口径：板块级与任一工作区不可同名；不同工作区可同名；同目录同名 = 按名更新 | 可见范围内引用键无歧义 |
| 7 | 正文完整进固化块的条目不再列索引；被截断 / 被挤出的仍列、仍可召回；溢出提示放不下时把已发射的挪回去腾位 | 同一条只列一遍；沿旧 `activation.go`（11-28 众神殿 action-2） |
| 8 | 更新留旧版本到 `_history\<名>\`，至多 20 版；固化 / 失效 / 归档是状态变更，不留版 | 内容变了才留 |
| 9 | 旧 `procedural` 导入为固化；旧 `kind` / `subject_key` / 空间维不保留 | 固化取代程序类；实盘 0 条 play 记忆 |
| 10 | 在用判定 = 未归档、未失效、未衰减（旧口径：最近活动 ≤60 天，固化恒在用） | 用户只点在用的那批 |
| 11 | 重跑导入幂等：已有同名跳过；上一轮落进待认领的桶，用户给出搬迁表后重跑即认领过去 | 不产生副本、不覆盖用户改过的条目 |
| 12 | 送精排的文本只取「日期 + 所属工作区 + 标题 + 摘要 + 正文开头」并截到 600 字；查询截 300 字、稠密查询截 500 字 | 本地精排约 1024 token，超长的长条目在批量请求里得 0 分而不是报错；工作区名当上下文（Hindsight 正文 + context 同款），救回「正文里不写项目名」的条目 |
| 13 | 精排分全在 ±1e-6 以内就当没精排（走融合名次 + 命中率兜底） | `qwen3-reranker-4b` 经本机引擎转出来是 1e-13 量级，按 0 的下限会放行所有候选 |
| 14 | 没配向量引擎的实例跑 `Sync` 不改动内容未变的索引行 | 否则会把别的实例算好的向量清空 |

### 3.8 步 3–5 落地时的细化决定（2026-11-29 第二次会话，未提交）

编号接着 §3.7。与原计划的出入集中在 15–22 条，待用户过目的在 §10-12/13。

| # | 决定 | 出处 / 理由 |
|---|---|---|
| 15 | 步 3/4/5 在编译上分不开，连着做，前后端一起绿了再提交一次 | 引擎一换，控制器手里的旧快照就没了，应用层绑定与前端必须同批改 |
| 16 | `memory_search` 改实例化工具（boot 构造、绑本引擎的记忆会话），不再走「工具调用 ctx 上的控制器钩子 → 进程级空间分槽」两级解析；兜底槽连同它的锁一并删除。`remember` 迁入 `tool/builtin`，同一模式 | 旧实现的兜底槽是「后建的引擎赢」，子代理查记忆会串仓；与 read_skill 刀2 同一结构性修复 |
| 17 | 工具自带确认卡摘要：新增可选接口 `tool.ApprovalSubjecter`，闸门生成摘要时先问注册表里的工具实例。`remember` 的卡片写明「写入 / 更新哪条、落在哪一层、与哪条已有记忆高度相似」，确认人据此选「另存一条」还是「拒绝并让模型去改那条」 | §3.5「撞了让确认人选」；摘要不再是只看参数的纯函数，也就不会跨引擎查错库 |
| 18 | `remember` 四板块恒确认：control 的恒确认集并进生效集，乐园的空集策略放不开它 | config 里 play 的空集本身没动，其余硬确认工具行为不变 |
| 19 | `remember` 参数：去掉 `kind` / `session` / `subject_key` / `promote`，新增 `level`（board / workspace）与 `pinned`，`scope`（general / mode）保留。`type=user` 默认落板块级，其余落本工作区；沿用已有名称 = 就地更新（落点与模式跟旧条目，固化与标签不因本次没给而丢）；`forget` = 归档进回收站 | §10 的两条默认；就地更新保证可见范围内引用键无歧义 |
| 20 | 面板新建条目没给目录时：已存在（先看当前工作区、再看板块级）就原地更新；新条目默认落当前工作区，指明 `level=board` 或板块没有工作区则落板块级 | 「记忆落本工作区」是最自然的默认 |
| 21 | 尾部提示的队列接线：boot 在控制器建好后 `executor.SetMemoryQueue(ctrl)` | 旧版从未接这一步，remember 写入后的提示实际到不了模型（读码发现的存量缺陷） |
| 22 | 删除面：`/dream`、`/distill` 斜杠命令与 `control/dream.go`；会话临时记忆与它的章节化差分（配置键 `section_diff` 从结构体摘除，toml 里留着不报错；`gaea/context/sections.go` 删）；流水线节点验收的记忆回写；三脑（`brain_*`、`main_brain`、`MainBrainChat`、`BrainSearch`）；会话事实三件工具与 `factbase` 包；画像（`GaeaProfile*`）；回答点踩事件 `GaeaMemoryFeedback` | 都不在「界面手写 / remember 确认卡」两种来路里，或在「不重建清单」内 |
| 23 | 脱敏从四条正则扩到七条：补 GitHub、Google、Slack 的 token 形态 | 测试里 `ghp_` 开头的密钥旧四条拦不住 |
| 24 | 记忆检索模型固定 bge-m3 + bge-reranker-v2-m3（`mnemo.NewLocal`）；地址跟随本地引擎，没有则取 `[retrieval]`。向量模型可被 `[retrieval].embed_model` 与环境变量 `HERDSMAN_EMBED_MODEL` 改写，精排只认 `HERDSMAN_RERANK_MODEL` | §10-10：阈值按这两个模型校准，`[retrieval].rerank_model` 换了刻度会失效 |
| 25 | 记忆库是桌面端进程级单例（`App.memoryStore()`），注入各板块引擎；boot 没拿到库时按 `[retrieval]` 自开一个并随控制器关闭。用户目录解析不了 = 没有记忆 | 不落野目录 |
| 26 | 面板写入后 `memoryChanged`：刷新该板块引擎的可见集并排一条尾部提示 | 下一轮召回立刻看得到，前缀不动 |
| 27 | 统一检索的 `brain` 组换成 `memory` 组（工位查办公板块、乐园查聊天板块；scope 缺省与非法值都按工位）。语义索引不再给办公记忆建向量，旧 kind=office 的行原样留着、检索面滤掉 | 记忆有自己的索引；旧数据不动 |
| 28 | 中枢里两个非记忆库的规模（项目资料数、会话数、附件数）并进 `GaeaMemoryOverview` | 首页不用多调一个绑定 |
| 29 | AI 反馈两绑定的路径改从配置取，文件位置不变 | 旧体系拆掉时保活；迁进 `_feedback` 留给包 1b |
| 30 | 文学隐藏作品的记忆在列表 / 检索 / 详情 / 连线里恒滤，写入口按不存在处理 | 清单与私密保护同一份 |
| 31 | mnemo 新增管理面（引擎热路径不引用）：`Store.Rename` / `SimilarPairs` / `Health`，`Session.Save` / `Archive` / `Invalidate` / `Neighbors` / `LastRecall`，召回轨迹 `RecallTrace` | 面板与神经网络视图用 |
| 32 | 范围取数给了对不回的工作区时返回空页（不是「全部归属」）；空页返回 `[]` 不是 null | 新绑定测试里逮到的两个真 bug |

### 3.9 第三次会话落地时的细化决定（2026-11-29，未提交→随包 1 提交）

编号接着 §3.8。与原计划的出入集中在 33–38 条，待用户过目的在 §10-19 起。

| # | 决定 | 出处 / 理由 |
|---|---|---|
| 33 | **界面按「脑舞台」重做**（用户三选一拍板）：神经网络铺满整页是首页本身，不是页签之一；控件全是悬浮层（左上身份 + 状态 + 召回框、右上贴边胶囊、右侧笔记卡、底部停靠条五层），没有左轨 / 状态条 / 检查器；记忆是念卡与笔记卡不是表格行，「记一条」是便签 | 用户令「UI 使用技能重新设计，不要搞成像数据库那种」；技能检索命中 Spatial UI / Organic 2.0 / Glassmorphism，配色落回 MASTER 令牌；全文见 `design-system/gaea/pages/memoryhub.md` 顶部条目 |
| 34 | 共享件不 import 任何板块的桥：定义 `MemBridge`（形状 = 23 个 `GaeaMemory*` 方法），挂载方把本树的 `app` 传进来；两棵树的方法同名同签名，结构兼容 | 办公与文学不再各写一份面板；`BoardMemoryPanel` 一个件挂三处 |
| 35 | 板块面板默认只看「板块级 + 本工作区」（`dirs: ["", 当前目录键]`），可切「全部」；新建默认落当前工作区 | 「记忆落本工作区」是最自然的默认（沿 §3.8-20） |
| 36 | 便签解析：第一行标题、紧接的 ≤80 字短句（后面空一行或到此为止）当摘要、其余正文；解析不出就整段当正文 | 一上来不是七格表单；类型 / 固化 / 落点是下面一排开关，引用键与标签收在「更多选项」（渐进披露） |
| 37 | 中枢四层的内容：记忆（板块筹片；待认领是顶部可展开的一段，不再是独立页）；固化（已固化 + 规则文档 + 技能结晶）；反馈；资料（三库）。回收站与失效并入记忆层的状态筹片 | 左轨十项收成五层 |
| 38 | **流程蒸馏（技能结晶）迁到中枢「固化」层**，原在办公记忆面板「建议」页 | 它不是记忆（Go 绑定 `GaeaSkillDistill*` 仍在）；按「不删功能」保活 |
| 39 | 3D 脑舞台 `MemoryAtlasStage` + 脑网格数据不删：中枢不再用它，但**语音板块的脑球**（`VoiceMemoryBrainLayer`）拿它当视觉底座 | 旧星图只是从中枢退役；`atlas.css` 改由语音层自己 import（原先靠中枢页面的全局 CSS 先加载） |
| 40 | 回答 👍/👎 改成注入回调 `onRate`（`Message` / `Transcript` 两棵树），落库由挂载方决定；包 1b 安家前办公与文学 App 不传，入口不显示 | **更正**：接续单写「`GaeaMemoryFeedback` 无界面在用」是错的——办公 `App.tsx` 一直给 `Transcript` 传 `onFeedback`；绑定价上个会话已删，这里把界面保住（§10-20） |
| 41 | 统一检索 `brain` 组 → `memory` 组在前端对齐：`types/search.ts` 两棵树、`SearchModal`、两份 mock、词条 `shell.search.brain` 改「长期记忆」 | 沿 §3.8-27 |
| 42 | 文学树绑定名单外科手术式同步，并落成可重复跑的 `scripts/sync_wenxue_binding_lists.mjs`：名单 = Go 全集 ∪ 文学树仍认领但 Go 门面已除名的 10 个欠账名字；legacy = 名单 − 认领集 | 整体重导会让文学树 drift 锁变红（10 个 A1① 除名的造价绑定文学树仍在用，是另一条线的事，§10-19） |
| 43 | 设置页「办公记忆」段改名「记忆」（聊天 / 办公 / 文学 / 绘梦共用一套），加一行检索后端真实状态与「重建索引」 | 记忆不再是办公专属 |
| 44 | 中枢的状态轮询 12 秒一次且只在板块在前台时 | 后端可用性探针有 60 秒缓存（`retrieval.Embedder.Available`），这一步很便宜 |
| 45 | 绘梦席位 = `pages/ImageGenPage.tsx` 轨道「工具」组的「记忆」tab → `HuimengMemorySeat`（`BoardMemoryPanel source=huimeng`，不给规则文档页） | 用户拍板「只留席位和管理面板」 |
| 46 | 网络排法是确定性的纯几何（`neuralLayout.ts`），不做物理模拟；条目少时按人均间距放大（上限 2.6 倍）；板块色走主题的 `--gaea-chart-*`（与关系图谱同一来源） | 条目少时不乱飘、条目多时不卡；五条记忆缩成一团是 mock 走查逮到的 |

### 3.10 包 2 落地时的细化决定（2026-11-29 第四次会话，提交 `9aa0d731`）

编号接着 §3.9。范围以用户本轮拍板为准：「聊天板块增加记忆工具，人格相关代码全部退役」——我问过一次，用户选「连人格状态机一起拆、角色库保留」；状态机本体先出清单（§12）过目再动，本包只拆人格**记忆**。

| # | 决定 | 出处 / 理由 |
|---|---|---|
| 47 | **角色 = 工作区**：mnemo 新增具名工作区（`Scope.WorkspaceKey` / `WorkspaceName`、`NamedWorkspaceKey`），目录键直接用角色键、`_workspace.json` 原样记角色键与展示名。普通对话 `plain` 与每个角色各一份，板块级条目全部角色可见，跨板块没有查询入口 | 「共用一套但互不污染」落在角色粒度；不折成绝对路径，折算结果与进程工作目录无关 |
| 48 | 引擎两个接缝：`Orchestrator.MemoryPrefix`（固化正文 + 索引，实例建成后注入一次，进 system 稳定段）与 `RecallMemory`（每轮召回进【本轮上下文】，返回本轮注入的记忆名给回合追踪）；`internal/whisper` 不 import mnemo | 与 `FTSSearch` 同一种注入方式，主包不增依赖 |
| 49 | **前缀重算**：`mnemo.Session.RebuildPrefix`（连同「已完整进前缀」的去重集原子替换）。聊天引擎实例是进程级长存的，面板改了记忆后 `chatMemRefresh` 重算并推给引擎，代价只是下一轮引擎前缀缓存失效一次；办公 / 文学不变（会话短，前缀到下一场才更新） | 不重算的话后来固化的条目要等重启才进前缀（测试逮到） |
| 50 | **remember 在聊天里永不直接执行**：`Remember.Draft` 把参数解析成待确认便签（不落盘），随回合结果 `memory_requests` 下发并落进消息 extra；用户在便签卡上按保存才写入（`MemorySave`，新条目来路照界面给的记为 agent）。每轮至多一条；`action=forget` 回「删除请走记忆面板」；参数不合法把原因回给模型重提 | 聊天没有办公那套硬确认闸；「未经确认不写」红线靠「存下才写」守住。回复长度与预算纪律都不变 |
| 51 | **流式直通 + 记忆工具续写**：允许联网时走原有有界工具循环（整轮缓冲）；联网关着时正文照常边收边发，流末才看有没有工具调用（原生 `tool_calls` + 文本形态标记），有就执行记忆工具、把结果接在 messages 后再流一轮，正文续在同一个回复上（至多续 2 轮） | 第一版把带记忆的回合也送进工具循环，逐字流式变成了整段一起蹦出（全量测试的取消用例挂到超时才暴露）。联网关是默认态，不能牺牲 |
| 52 | 微信 / 语音通道不暴露记忆工具（没有确认面）；只读的固化前缀与召回照常生效 | 写入只有「界面手写」与「界面上的便签」两条路 |
| 53 | 缓存的会话取用时核对：总开关关了、或绑在别的记忆库实例上（库被重开过）即作废重接（`chatMemStale` / `chatMemResync`）；接缝在回合锁内写，所以**取记忆工具必须在持回合锁之前**（持锁后再取会把自己锁死） | 全量测试逮到：进程级缓存的会话对着一个已关闭的库读写，`memory_search` 查不到刚存的条目 |
| 54 | 状态面：聊天按角色会话各一行（`label` / `workspacePath`），一个都没有时给一行未就绪占位；归属清单给每个可聊天角色补占位行（面板要能往本角色新建条目）。顺手修掉「绘梦的状态行误报办公会话」的既有问题（`boardCtrl` 对聊天 / 绘梦返回 nil） | 中枢与聊天面板都靠这两张表认「本角色」 |
| 55 | 随人格记忆一并退役的「挨着」功能：离线思绪（生成器在 HEAD 就没有生产调用方，只认记忆事实）、主动搭话的生日祝福分支（只认记忆事实里的生日，没有别的来源）。**保留**：勿扰 / 作息习惯（随 `companion_state` 的 JSON 走）、初次见面日期与 gaea 内置生日、角色库、聊天历史、回合追踪 | 只摘掉「读记忆」的那只手；这些功能本体归 §12（状态机清单）处置 |
| 56 | `hermes.db` 的七张记忆表不再建、不再读写（V1 / 2 / 4 / 5 / 8 / 10 / 11 / 14 / 15 里与记忆有关的语句摘除，迁移留空只升版本号）；存量库里的旧表与旧行原样保留，`ClearStructuredData` 不再清它们 | 清旧数据要用户另行确认；迁移链对旧库与新库都成立（旧库多出几张没人读的表） |
| 57 | 共享件 `BoardMemoryPanel` 增 `workspacePath`（按角色作用域认工作区与状态行），新建默认落当前工作区（显式给目录键）；`EntryEditor` 增 `kicker`，没有引用键的 entry 当新建不走改名 | 办公 / 文学行为不变；聊天没有「后端标的当前工作区」，要靠面板认本角色 |

### 3.11 包 1b 落地时的细化决定（2026-11-29 第五次会话）

编号接着 §3.10。范围以用户本轮两条令为准（§5.4）；待用户过目的在 §10-31 起。

| # | 决定 | 出处 / 理由 |
|---|---|---|
| 58 | 反馈库独立成包、独立成根：`internal/gaea/feedback` 重写为文件库（`feedback.go` 读写与状态、`similar.go` 签名与疑似重复、`batch.go` 批次文档、`legacy.go` 旧库导入），根 `<userDir>\feedback\` | 用户令「不能当记忆注入上下文」：与记忆库物理分离，记忆库在路径上够不着它 |
| 59 | 一条反馈一个 JSON 文件（不是 Markdown）+ 原子写；读时坏文件跳过、状态不认识按 new | 字段多（状态 / 去向 / 批次 / 出现次数 / 上下文），JSON 不用自写头解析；人读面是面板与批次文档 |
| 60 | `ai_feedback` 保留 `init()` 注册的全局件（CLI / TUI 宿主用，自开库、无归属），桌面端 boot 用带归属的实例替换；**只在全局件已过装配闸时替换**（启用名单 / 板块名单没放行的不能从这里绕回来） | 与 `read_skill` 实例化同一模式（§3.8-16）；尊重用户的工具启停 |
| 61 | 「最近失败」只在两种情况下附上：模型点名了工具（`tool` 参数），或反馈文本提到了那件工具；策略拦截（`blocked:` 纯文本）不算失败；越过大段真人消息之前的不算；系统插话（`[System note` / `[system` 起头的 user 消息）不隔断 | 别的调用留下的失败与这条反馈无关，不能当聚合依据；循环守卫的提示正是 user 角色的系统插话 |
| 62 | 自动聚合只认确定性证据（同工具 + 归一后同报错），且只并入未结条目；向量近邻不做自动合并，只做「疑似重复」建议（汉字二元组 + 英文词的 Jaccard ≥ 0.5） | 并错丢信息；已修复的条目再出现应另立一条 |
| 63 | 反馈落盘前过 `mnemo.Sanitize`（七条密钥形态） | 报错原文可能带 token |
| 64 | 旧库一次性导入：按行搬、坏行跳过、ID 保留、时间归一 UTC；库目录落标记 `_legacy-imported.json`，之后不再导 | 否则用户在新库删掉的旧条目下次开库又「复活」；旧文件只搬不删 |
| 65 | 批次登记即写：待分诊 → 处理中、记批次号；文档没保存时面板给「再存一次」 | 批次号要落在条目上才能按批次找回；不另设「撤销登记」 |
| 66 | 提醒放在循环守卫里、只附首条结果、每串失败一次（`Count == stormBreakThreshold`），常量 `feedbackReminder`；agent 包不引用 `feedback`，只按名字看注册表里有没有 `ai_feedback` | 用户令「要提醒他反馈」；引擎循环与反馈库零耦合 |
| 67 | 点踩提醒走 `Controller.QueueMemory`（既有的尾部提示队列），热路径文件零改动 | 那是「会话中途有事要告诉模型」的现成通道 |
| 68 | 板块面板的「反馈」页内建于 `BoardMemoryPanel`（`feedback?: ReactNode` 入参退役），页签角标 = 本板块未结数、为 0 不显示；三处挂载只传 `saveFeedbackFile` 与 `onOpenFeedbackAll` | 「各板块面板留入口」：一个件四处挂载，不再各写一份 |
| 69 | 跨板块入口：`events.ts` 新增 `OPEN_MEMORY_HUB_LAYER` 事件 + `MEMORY_HUB_LAYER_FLAG` 冷启标记 + `openMemoryHubLayer(layer)`；中枢已挂载时听事件、冷启时读标记 | `OPEN_STATS_DRAWER` 同款（keepAlive 下挂载效应不会再跑） |
| 70 | 评价提示词条改口：👍「感谢反馈」、👎「已收到，下一轮模型会自查这条回答」（去掉「已记录为」） | 评价不再落任何库，话要说实 |

## 4. 决定出处对照

| 决定 | 跟谁学 | 源码出处（`C:\AI\re\` 下） |
|---|---|---|
| 一条记忆一个文件，带 frontmatter；每个范围一份自动索引 | Claude Code、letta-code、basic-memory | `letta-code/src/agent/prompts/letta_root_memfs.md:28-30` |
| 归属 = 目录；空范围直接不匹配 | Nebula、basic-memory、Hindsight | `basic-memory/src/basic_memory/repository/search_scope.py:48-61`；`agent-memory/mcp-server.mjs:52-75` |
| 索引进前缀，正文按需，不带时间戳 | Letta、Claude Code、Manus | `letta-archive/letta/schemas/memory.py:143-173` |
| 固化条目正文进前缀 | Letta 核心记忆、Nebula 置顶 | `agent-memory/memory/dynamics.cjs:111` |
| 只有明确写入，不做自动抽取 | 调研共识第 1 条 | `mem0/mem0/configs/prompts.py:472,578`（反例） |
| 存前查近邻、更新留旧版 | LangMem、Memobase | `langmem/src/langmem/knowledge/extraction.py:991-1004,1102-1135` |
| 失效不删除，指向取代者 | Graphiti、mcp-memory-service、Hindsight | `graphiti/graphiti_core/utils/maintenance/edge_operations.py:795-832` |
| 写入规矩：绝对日期、不写今天/最近、保持中文 | Hindsight、Letta、MemOS | `hindsight/hindsight-api-slim/hindsight_api/engine/retain/fact_extraction.py:1069,1131`；`letta-archive/letta/prompts/system_prompts/sleeptime_v2.py:17` |
| 向量 + 中文字符二元组 → RRF（k=60）→ 本地精排 | Hindsight、Nebula、basic-memory | `…/engine/search/fusion.py:29,85`；`agent-memory/memory/tokenize.cjs:103-135` |
| 向量不上向量库 | MemOS 本地插件 | `MemOS/apps/memos-local-plugin/core/storage/vector.ts:9-12` |
| 预算裁剪 | Hindsight | `…/engine/fact_budget.py:43-87` |
| 使用痕迹与引用 | Kimi（回复带引用标识） | — |
| 神经网络视觉 | Nebula 星云面板（召回轨迹实时点亮） | — |

## 5. AI 反馈机制加强

### 5.1 现状（实码 + 实盘）

- `ai_feedback` 工具（2026-11-20 立项）：模型遇到工具不顺手、行为不对、缺能力、流程摩擦时主动提交，落 `<userDir>\ai-feedback.jsonl`，记忆面板「AI 反馈」区查看 / 勾选导出 md / 删除。
- 实盘：台账 6 条，全部来自 11-28 黄甲竣工报告会话，条条具体。11-27 批 20 条、黄甲批 6 条，最后变成 24 笔修复提交。
- 两个绑定（`GaeaAIFeedbackList` / `GaeaAIFeedbackDelete`）经 `gaeaCtrl().Memory().UserDir` 取路径——**挂在旧记忆包上，旧体系一拆就断**。

### 5.2 卡手处

1. 上下文靠模型自报：6 条里 4 条把板块标成 chat，实际是办公会话；没记工作区、会话、模型、gaea 版本、出错的工具。每批都要靠会话日志取证。
2. 没有状态与去向：修没修、哪笔提交修的，面板看不出来，只能在计划文档里手工记。
3. 重复上报不聚合。
4. 批次交接全靠手工导出，修完不回写。

### 5.3 设计

| 项 | 做法 | 出处 |
|---|---|---|
| 安家 | 反馈库迁到 `%APPDATA%\gaea\memory\_feedback\`，一条一个文件；中枢设一级「反馈」区，各板块面板留入口 | 与记忆同一种文件形态 |
| 自动带上下文 | 板块、工作区、会话 id、模型名、gaea 版本、最近一次失败的工具（名称 + 报错首行）由程序从会话上下文取，不再让模型填板块 | 新包的归属钥匙直接供给 |
| 状态与去向 | `status: new / triaging / fixed / wontfix / duplicate`；`resolution` 记提交号或说明；`merged_into` 指向被并入的条目 | `mcp-memory-service/src/mcp_memory_service/storage/mixins/retrieve.py:146-160` |
| 重复聚合 | 同（工具 + 报错签名）或向量近邻的条目合并计数，面板按次数排序 | `mcp-memory-service/src/mcp_memory_service/consolidation/base.py:37-52`（复发三次算已证实）；LangMem「persistent (frequently reinforced)」 |
| 批次交接 | 勾选生成「反馈批次」文件（含上下文与取证线索）落到 `进度计划\`，登记批次 id；修复会话结束把状态回写。批次文件只生成，**不自动注入** | 用户 11-28 拍板「交接卡不自动注入」；两批的现行做法 |
| 系统观察到的摩擦 | 同一工具同一报错签名一轮内连续失败 ≥3 次，弹确认卡问「要不要记成反馈」——确认才落库，标明系统记录 | gaea 自己的 loop guard；红线是不静默写 |
| 回答点踩 → 记忆修订 | 回答被点踩且引用了 `[MEM:…]` 时，面板提供「标记该记忆有问题」，走失效 / 修订确认 | LangMem「nothing false is remembered」 |
| 工具提示词 | 要求带「工具名 + 报错原文首行 + 期望」；严重度判据保留（实测有效） | 实盘 6 条 |

### 5.4 2026-11-29 第五次会话：落地口径（用户两条令，覆盖 §5.2 / §5.3 里的相反写法）

用户在本包开工时连发两条：

1. **「反馈为了靠模型运行中暴露问题方便后期优化迭代，不能当记忆注入上下文！」** —— 反馈是开发台账，不是记忆。任何反馈内容都不进模型上下文：不进会话前缀、不进召回、`memory_search` 查不到、批次文件只生成不自动注入、也不拿历史反馈「提醒」模型绕开已知坑。
2. **「反馈不用问我，模型自己决定，但要提醒他反馈」** —— 写入不设任何确认卡（§5.3 原「系统观察到的摩擦 → 弹确认卡问用户」作废）；提不提、提什么由模型判断；系统的职责是提醒它。

| 项 | 落地 | 与 §5.3 的出入 |
|---|---|---|
| 安家 | 独立库 `%APPDATA%\gaea\feedback\`（与记忆根 `memory\` 平级），一条一个 JSON 文件；旧库 `ai-feedback.jsonl` 开库时一次性导入（旧文件留着，标记文件防复活） | **不放 `memory\_feedback\`**：记忆库在路径上就够不着它；`mnemo` 不引用 `feedback` |
| 自动带上下文 | `ai_feedback` 实例化（`builtin.NewAIFeedback`，boot 注入、替换全局件）：板块 / 工作区 / 模型在装配期定下，会话 id 与「最近一次失败的工具 + 报错首行 + 本轮出现次数」从会话历史读（`LastFailure`）；gaea 版本由 app 注入；入参去掉 `board`，新增可选 `tool` | — |
| 不进上下文 | 守卫测试 `internal/gaea/feedback/isolation_test.go`：①结构——`mnemo` / `control` / `agent` / `whisper` 整目录与 `boot/sysprompt.go` 不得 import `feedback`；②行为——同一用户目录写 4 条反馈后，四板块的前缀 / 可见集 / 召回 / `memory_search` 全不含，另用一条真记忆做阳性对照 | 新增 |
| 状态与去向 | `status: new / triaging / fixed / wontfix / duplicate`；`resolution`（提交号或说明）；`mergedInto`；`batch` | 同 |
| 重复聚合 | 确定性聚合：同工具 + 归一后同报错（全角折半角、路径与数字折占位符、去空白）并入未结条目累计 `occurrences`，不另建；措辞不同的由 token 重合度列成「疑似重复」，面板一键并入 | **不用向量做自动合并**（并错丢信息） |
| 批次交接 | `GaeaAIFeedbackBatch(ids)`：登记批次号 `fb-batch-<日期>-<序号>`、待分诊改处理中、返回交接 Markdown（含上下文与取证线索），前端经 `saveExportBlob` 另存 | 文件落点由用户在另存框里选（默认建议 `进度计划\`） |
| 系统观察到的摩擦 | 循环守卫**首次越线**（同工具同报错连续 3 次）时，在首条结果后附一段提醒：是工具或 gaea 本身的问题就用 `ai_feedback` 提，用法问题不用提；工具面里没有 `ai_feedback` 就不提 | **不弹卡问用户** |
| 回答点踩 | `GaeaMemoryRate(board, rating, text)`：👎 且引用了 `[MEM:…]` → 给本板块引擎排一条尾部提示，下一轮提醒模型自查那几条记忆（要改仍走 `remember` 确认卡）；没引用记忆 → 提醒重看回答；👍 不产生提示。两棵树的 `App.tsx` 都接上了 `onRate` | **不弹窗让用户标失效**；提示文案不再写「已记录为」 |
| 工具提示词 | 描述写明「不用问用户，你自己判断」「不进任何会话上下文」；要求写清当时在做什么、工具名、报错首行、期望 | 同 |
| 界面 | 共享件 `components/memory/FeedbackPanel`（念卡 + 状态筹片 + 操作条），中枢「反馈」层与办公 / 文学 / 绘梦面板「反馈」页是同一件；板块面板只看本板块，带「去记忆中枢处理全部」 | 设计简报 `design-system/gaea/pages/memoryhub.md` 顶部「反馈层」条目 |

## 6. 不重建清单与保留清单

**不重建**（用户 11-28 过目）：自动衰减与到期归档、晨报、画像自动聚合与冲突裁决、记忆图谱与三脑事实库、旧星图、注入评测、重复项评审、会话事实库、按时间衰减的引用计数；记忆的 kind 三分类（语义 / 情景 / 程序）与 `subject_key`——固化条目取代程序类，其余由分类 + 标签 + 固化表达。

**原样保留**：`semantic`、`vecindex`、`sessionquery`、`retrieval`、`spaces`；`Hephaestus.db` 文件；规则文档文件；项目资料 / 数字生命 / 数据库三个库；编程板块 Nebula。

## 7. 分包分步

每包装机走查后再开下一包。

| 步 | 做什么 | 交付 | 验证 | 状态 |
|---|---|---|---|---|
| **包 1 核心** | | | | |
| 1 | 新包 `internal/gaea/mnemo`，纯新增：文件布局、读写、索引、检索、会话视图、规则文档、旧库导入器 | 包 + 单测 | 跨板块被拒、撞名、失效恢复、脱敏、引擎不可用时兜底、索引删后可重建 | **已完成·未提交**（2026-11-29，工作树 `mnemo-p1`）：12 个源文件 + 导入工具 `scripts/mnemo_import.go`；44 个单测、vet、golangci-lint（0 issues）、`-race` 全绿；落地时的细化决定见 §3.7 |
| 2 | 检索实弹校准 | 校准记录 `docs/gaea-mnemo-retrieval-calibration-2026-11.md` | 用真实条目 + 一组中文问句定 RRF 取数、相似度下限、精排候选数；命中率与单轮延迟实测 | **已完成·未提交**（2026-11-29）：真实 52 条 × 57 道问句 × 本地 bge-m3 + bge-reranker-v2-m3；出厂默认 49 正例全中、8 负例零误报、单轮中位 171 ms / p95 367 ms；校准中修掉 5 个问题（见记录 §七）；可选测试 `-tags calib` 可复跑 |
| 3 | 引擎切换（办公 + 文学两套引擎）：boot / control / agent 改走新包，两个工具，`remember` 恒确认 | 提交 | 引擎包测试；前缀确定性（同数据两次装配逐字节相同，召回与触达不改前缀）；工具面预算守卫 | **后端已完成·未提交**（2026-11-29）：boot / control / agent / tool 改走 mnemo 会话视图，两件工具实例化，`remember` 恒确认并自带确认卡摘要。验证：boot 新装配测试 8 例（前缀进系统提示词且两次装配逐字节相同、板块 / 工作区 / 运行模式三层隔离、总开关、实例化、库的生命周期）；control 新记忆接缝测试 7 例；agent 队列盖章；记忆相关测试 `-race` 干净；紧凑 schema 守卫、注册表地图守卫过。待做：真机前缀缓存探针（装机后） |
| 4 | 应用层与界面：新绑定；办公 / 文学面板换新组件；绘梦加面板；中枢新外壳 + 神经网络视觉；**AI 反馈迁入新记忆根保活** | 提交 | 绑定生成与计数锁、幽灵名守卫、契约测试；vitest / tsc / eslint；真机走查四处 | **后端已完成·未提交；前端进行中（断点见 §0.2）**（2026-11-29）：新绑定 23 个（`internal/app/gaea_mnemo_bindings.go`，契约见 §0.3）+ 测试 4 例；旧快照耦合的绑定随旧功能删除；AI 反馈保活（位置未迁）；门面与 wailsjs 已再生成。**第三次会话完成**：管线层两棵树（类型 / 桥 / 映射 / 分面表 / mock）换成 23 个新绑定；共享件 `components/memory/` 重做成念卡 + 笔记卡 + 便签；中枢按「脑舞台」重做（§3.9-33）；办公 / 文学 / 绘梦三处挂载；全前端门禁过 |
| 5 | 拆除办公 / 图文旧路径；导入办公在用 **52** 条（「53」查实 = 52 条记忆 + 1 篇规则文档，见 §10-6）；文档；干净树打包装机 | 包 | 导入报告；冒烟 200；真机前缀缓存探针 | **后端拆除面已完成·未提交**（2026-11-29）：四个旧 Go 包（`memory` / `memhub` / `bm25` / `factbase`）、应用层 19 个旧文件、三脑与会话事实工具已删；注册表地图（`docs/gaea-tool-registry-map-2026-11.md`）、生成器清单已同步。**第三次会话完成**：前端旧页面与旧组件全部删除（`pages/memory-hub` 旧件、办公 `ArchivesSection` / `MorningBriefCard` / `FactCard` / `SuggestionCard` / `DocEditor`、`GraphView` / `MemoryEvalSection` / `hub.css`、文学侧同名件、五对复制件里的四对；`EmptyState` 语音图表与技能结晶仍在用故保留）；注册表地图、生成器清单同步。**未做**：导入 52 条、新架构文档与旧文档归档、干净树打包装机、真机走查 |
| **包 1b 反馈加强** | | | | |
| 6 | §5.3 全部条目（按 §5.4 两条令修正后的口径） | 提交 | 上下文自动带的单测；状态流转；聚合；批次导出；循环守卫提醒；点踩提醒；隔离守卫 | **已落地·本地提交（未推送）**（2026-11-29 第五次会话）：口径与细化决定见 §5.4 / §3.11，验证见 §9。**未做**：聊天板块接 `ai_feedback`（§10-32）、真机走查、装机 |
| **包 2 聊天** | | | | |
| 7 | 旧人格记忆退役（先出依赖清单，挨着但不算人格记忆的先报再删）+ 聊天板块接入新系统 | 包 | whisper 全量测试 + 隔离测试 | **已完成·本地提交 `9aa0d731`（未推送）**（2026-11-29 第四次会话）：人格记忆整段拆除（引擎约 30 个文件、七张表的仓储与建表语句、12 个绑定、三条通道的自动写入）；聊天按角色 = 工作区接 mnemo，带 `memory_search` / `remember`（便签确认卡）。细化决定见 §3.10-47~57。验证：app 1314 例四分片全绿；whisper / mnemo / tool / boot / control / characterlib 绿；前端 tsc 0 错、vitest 全量 4874 例（1 例基线红 + 1 例并发抖动）、改动文件 eslint 0；改动行 golangci-lint 0；`wails build` 过。**人格状态机本体未动**（待 §12 清单过目） |
| **包 3 清场** | | | | |
| 8 | 残余旧层拆除、旧文档归档、旧数据清理（经确认） | 包 | 全量门禁 | 未开工 |

### 拆除清单（包 1 步 5；聊天部分留给包 2）

> 2026-11-29 第三次会话进度：Go 侧、前端两侧全部拆完；**只剩文档部分**（下表末行），归档与替换见 §0.2「文档收口」。

- Go 包：`internal/gaea/memory`（文档加载部分搬进新包后删）、`internal/gaea/memhub`、`internal/gaea/bm25`、`internal/gaea/factbase`。
- 引擎接缝：`boot/sysprompt.go`、`boot/boot.go` 记忆段；`control/input.go`、`controller_memory.go`、`controller.go` 引用触达；`agent/agent.go`、`execute_one.go` 的记忆队列与会话事实；`tool/builtin/memory_search.go` 重写。
- 应用层：`bindings_memory.go` 旧方法、`gaea_memhub.go`、`memory_hub.go`、`gaea_memory_*.go`（distill / eval / lifecycle / morning / meta / recall / suggestions / 两个 feedback）、`brain_*.go`、`memory_graph.go`、`gaea_factbase.go`、`gaea_dag.go` 的验收回写、`wenxue_chat.go` 的图文记忆绑定、`gaea_ui_meta.go` 的记忆绑定。
- 前端：`MemoryHubPage` 与 `pages/memory-hub/*`、`gaea/components/memoryhub/*`（旧星图与图谱）、办公 `MemoryPanel` / `ArchivesSection` / `MorningBriefCard`、图文 `WenxueMemoryPanel`、五对复制文件、设置里的 `OfficeMemorySection` 及对应测试。`MemCitationChip` 保留改接。
- 文档：`docs/MEMORY_ARCHITECTURE.md`、`docs/gaea-memory-isolation-design.md`、`docs/DREAM_WRITE_POLICY.md`、`docs/memory-eval-set.md`、`design-system/gaea/pages/memoryhub.md` 归档；新架构文档替换旧的。

## 8. 纪律与风险

**纪律**

- 检索不写打分公式：只用 RRF 和本地模型。
- 旧库只读、只搬不删：导入前整库备份，旧库文件原样留着，清理由用户另行确认。
- 注入面：前缀只在开头拼一次；热路径改动后必做前缀确定性测试和真机缓存探针。
- 每步测试绿了再下一步；app 包测试按既定分片并行，PATH 前置 build/bin 与真 Python。
- 主树压着别的线的未提交改动时，打包一律走干净树，装机的四件回写主树 `build/bin`。
- **会写用户数据的脚本 / 工具一律默认干跑**，真写要显式暗号；先拿临时目录确认零写入，再对真实数据跑只读报告（2026-11-29 教训：导入工具首版漏了干跑标志，见 §9）。

**风险**

- 文件形态在网盘同步或杀毒实时扫描下会慢——记忆根放 `%APPDATA%`，不放工作区。
- 本地引擎按需拉起，冷启动和僵尸态都有先例——召回不阻塞，面板如实显示。
- 检索阈值是估计值，步 2 才能定。
- 神经网络视觉的连线来自向量相似度，条目少时会很稀——先拿真实数据看效果再定形态。
- 拆除面大，会连带打破一批守卫和测试。

## 9. 进度台账

（提交号、包名、PID 续写于此。）

| 日期 | 事项 |
|---|---|
| 2026-11-28 | 旧体系盘底；调研三次纠偏后重做；14 个上游仓库克隆并登记 |
| 2026-11-29 | 八路审计全部核实（156 处锚点）；方案 C 获批；调研文档与本单落档；未动代码 |
| 2026-11-29 | **步 1 落地（未提交）**：工作树 `.worktrees/mnemo-p1`、分支 `feat/memory-rebuild` @206ec6dc。`internal/gaea/mnemo` 12 个源文件 + 导入工具 `scripts/mnemo_import.go`；40 个单测、`go vet`、golangci-lint（0 issues）、`go test -race` 全绿。测试逮到并修掉的真 bug：搬移撞名检查漏查目标目录（同名文件会被 rename 覆盖）、同目录同名更新被误判撞名、FTS 查询别名、工作区目录键大小写归并在 Windows 失效、未知头键写回丢失、固化块溢出挪位逻辑漏移植 |
| 2026-11-29 | **误操作与处置**：导入工具首版漏 `DryRun = !apply`，对真实旧库跑了一次**真导**——条目落进临时探针目录（已删），真实记忆根未被创建；在 `%APPDATA%\gaea\` 留下三个备份件 `Hephaestus.db.bak-20261129-011627-pre-mnemo{,-wal,-shm}`（与现役库 / WAL / SHM 哈希逐一相同的纯副本）→ 核对后已删，目录复原；旧库主文件哈希未变。脚本已修（干跑默认 + `-apply -yes 导入` 暗号）并复验零写入 |
| 2026-11-29 | **步 2 落地（未提交）**：校准夹具 `internal/gaea/mnemo/calib_test.go` + `calib_run_test.go`（构建标签 `calib`，旧库只复制到临时目录）+ 看明细的 `scripts/calib_inspect.py`；校准记录 `docs/gaea-mnemo-retrieval-calibration-2026-11.md`（已登记 `docs/README.md`，顶层 75 份）。`DefaultParams` 改为校准值（§3.7-3），新增 §3.7-12~14 三条实现。校准时的环境事实：本地精排 `bge-reranker-v2-m3` 上下文约 1024 token、原始 logit、冷启动约 4 秒热态约 40 ms；`bge-m3` 1024 维、约 22 ms；`qwen3-reranker-4b` 分数是 1e-13 量级不可用。步 1 的测试数由 40 增到 44 |
| 2026-11-29 | **步 1/2 提交为 `0893be2c`**（分支 `feat/memory-rebuild`，本地未推送）：动热路径前的干净基线 |
| 2026-11-29 | **步 3 + 步 4/5 的后端面落地（未提交）**：mnemo 补会话写入面与管理面（51 例）；boot / control / agent / tool 切到 mnemo 会话视图；应用层记忆库单例 + 23 个新绑定；四个旧 Go 包、应用层旧文件、三脑、会话事实工具删除；绑定门面、注册表地图、生成器清单再生成。验证：全仓 `go build` / `go vet` 过；app 1347 例四分片 57 秒全绿；引擎各包绿；改动行 golangci-lint 0 issue；记忆相关测试 `-race` 干净。范围外的红（在 `206ec6dc` 上开临时工作树复核过，同样红）：`trajectory` 的 `TestFoldDeliverablesGolden`、`voice/realtime` 的 `TestPipelineMultiTurnNoSnowball`；另有 control `refs_test.go:92` 测试桩的既有数据竞争（文件没动） |
| 2026-11-29 | **前端开工即停（未提交）**：`wails generate module` 重导 wailsjs（真差异 9 个文件）；`bindingNames.ts` / `legacyBindings.ts` / `mock/bindingSignatures.ts` 重导。停在 §0.2 第 1 步之前，手写管线与消费面都没动 |
| 2026-11-29 | **第三次会话：前端全部落地 + 界面按「脑舞台」重做**（中途用户令「UI 使用技能重新设计，不要搞成像数据库那种」，载入 `ui-ux-pro-max` 检索、三选一由用户选定脑舞台）。内容见 §3.9-33~46。验证：全前端 `tsc -b` 0 错；vitest 全量 510 文件 4914 例——4913 绿、1 例基线红（`gaea/appearance/architecture.test.ts`「降低透明度偏好…」，在 `HEAD` 开临时工作树复核同红，CRLF 检出所致，不在本线范围）；改动文件 ESLint 0 问题；`npm run build` + `wails build` 过（产物 61.7MB，sha256 `8d4e42b7…2250b1`）；生成器三件重导无漂移；无头 Edge 走 mock（`?mock=1`）走查中枢五层与办公 / 文学 / 绘梦三处面板，逮到并修掉 8 处真问题（见下方坑清单） |
| 2026-11-29 | **包 1 提交为 `a1c09a1a`**（分支 `feat/memory-rebuild`，本地未推送；354 文件，+14233 / −39227）。连同 `0893be2c`（步 1/2）整包就绪。`main` 此刻领先分叉点 `206ec6dc` 两个提交（编程线 `cb090d0c`、外观线 `62f1165a`，别的会话提交的），并回 main 待令（§10-21） |
| 2026-11-29 | **包 2 提交为 `9aa0d731`**（分支 `feat/memory-rebuild`，本地未推送，领先 origin/main 4 个提交；185 文件，+3103 / −17356）。工作树干净。构建产物 `build/bin/gaea.exe` 61,282,304 字节，sha256 `66ff729f…3883bb24`（工作树内构建，仅作门禁，没装机） |
| 2026-11-29 | **收尾补测 `33441b2b`**：聊天右栏「记忆」入口的组件测试（`ChatInspector.test.tsx` 4 例：普通对话 / 角色模式按角色键认会话行、没有会话行与开关关闭时如实说明、点开是共享面板且取数范围 = 板块级 + 本角色）。这是聊天记忆工具的主入口，此前只有类型检查覆盖 |
| 2026-11-29 | **第二次会话踩的坑**（下方清单） |
| 2026-11-29 | **第五次会话：包 1b「AI 反馈加强」落地，本地提交 `74a618a0`**（66 文件，+4007 / −896；分支 `feat/memory-rebuild`，未推送，领先 origin/main 6 个提交；工作树干净）。用户中途两条令（§5.4）；内容见 §5.4 与 §3.11-58~70。验证：全仓 `go build` / `go vet` 过；feedback 15 例（含隔离守卫 3 例），tool / builtin / agent / boot / control / mnemo 绿；app 1316 例四分片全绿（78 秒）；改动行 golangci-lint 0；前端 `tsc -b` 0 错、改动 36 文件 ESLint 0；vitest 全量 510 文件 4880 例——4878 绿、1 例基线红（`gaea/appearance/architecture.test.ts`）、1 例负载抖动（`ProposalLibraryPage` / `ContextView` 各出现过一次，单跑都绿，本提交未动）；`npm run build` + `wails build` 过（产物 61,372,928 字节，sha256 `cd6e8dac…`，仅作门禁未装机）；生成器三件重导无漂移；注册表地图已重导。提交前把 31 个改动文件的行尾归一回 LF（仓库 `core.autocrlf=false`、工作副本 CRLF 检出，直接 add 会混进整份假差异） |
| 2026-11-29 | **并回 main 与装机（用户令「按照你的判断继续」）**：本线记录提交 `bbe0ed5e`；分支合 main `1eb80529`（冲突 4 处：`memory-browser.css` 取重写后的念卡样式、三个已退役的旧中枢文件保持删除；合并后全量测试逮到外观线圆角契约对记忆中枢样式不成立——胶囊 999px 31 处、正圆控件 5 个，改成 10–16px 圆角矩形 / 圆点 30% / 图标钮 9px）；**main 合并提交 `06e6df8a`**。合并后的树：全仓 `go build` / `go vet`、各包测试、app 1316 例四分片全绿；`tsc -b` 0；相对 main 改动的 116 个源文件 ESLint 0；vitest 全量 511 文件 4888 例全绿。包 `gaea-memory-20261129-06e6df8a`（干净树 Vite 31.7s + Wails 57.7s，零漂移；payload 冒烟 200；exe sha256 `FEBD7285…BFCCFB`）→ `INSTALL OK`，PID 27984（15:03:03 > 构建 15:01:02，healthz 200）；包版四件回写 `build/bin` 三处一致。新版本第一次启动自动把旧 `ai-feedback.jsonl` 的 6 条导进了反馈库 |
| 2026-11-29 | **导入办公 52 条**：干跑报告 52 条（41 条落 9 个已知工作区 + 11 条待认领），前后比对确认零写入；真导 `-apply -yes 导入`（旧库旁自动留整库备份 `Hephaestus.db.bak-20261129-150250-pre-mnemo{,-wal,-shm}`）。**核对后发现并整理**（主树 `.tmp/curate_mnemo.go`，干跑默认，幂等）：黄甲项目 9–11 月的 17 条落在旧路径桶 `C--AI-bangong-黄甲`（那个目录现在只剩一个误建的 `nul` 文件），而现工作区是 `D:\新工作\bangong\黄甲` → 整批搬到现工作区（不搬的话会话里一条都看不到；旧系统按路径分桶，搬家之后本来就看不到）；`user-gaea-agents-path`（type=user）提到板块级；南岸 11 条认领到 `D:\新工作\2630沿江一公里\南岸`；`huangjia-project-schedule` 正文里的旧路径前缀改成现路径（文件在新位置存在，留旧版本）；`huangjia-delivery-path`（钉死、指向已不在的 `开工筹备计划.docx`）取消固化并标失效；腾空的旧桶目录删除。结果：板块级 1 + 10 个工作区共 51（在用 51、失效 1）。`construction-log-template-specs` 正文里还有一条死路径（`施工日志模版.docx`，新址没有），没动，留给用户判断 |
| 2026-11-29 | **真实数据探针**（主树 `.tmp/probe_mnemo_real.go`：把记忆根复制到临时目录再开会话，真实根只读）：bge-m3 与 bge-reranker-v2-m3 在线；黄甲工作区会话可见 18 条（含 1 条失效）、17 条进前缀、前缀 2911 字节、两次装配逐字节相同；真实问句召回「黄甲项目的目标值和工程量是多少」→ 4 条（337 ms）、「工期安排和开工日期」→ 3 条、「六价铬的修复标准」→ 3 条、「竣工报告编制要注意什么」→ 空（那条是方案模式记忆，通用会话里不出现，符合设计）；四次召回都不跨工作区 |
| 2026-11-29 | **装机后用户反馈「记忆面板没有删除按钮」→ 修复 `6bb3e7bb`**：删除功能没坏（日志无报错、磁盘无改动），入口被藏了起来（要点选后笔记卡上才有操作行，按钮叫「移入回收站」，彻底删除在「更多」里，列表上没有）。卡片行尾删除图标（念卡的兄弟节点，悬停 / 聚焦 / 选中时出现）、操作表 id=archive 标签改「删除」、回收站里「彻底删除」明写、空态文案补一句。记忆相关测试新增 3 例；无头 Edge 真实鼠标事件走查通过。包 `gaea-memory-20261129-6bb3e7bb`（Vite 22.4s + Wails 45.8s；冒烟 200；exe sha256 `BDE3A47B…28C399`）→ `INSTALL OK`，现役 PID 42824（15:37:42 > 构建 15:37:01）；包版四件回写 `build/bin`。顺带：main 上 `frontend/wailsjs` 自 `ab9ff676`（上下文线加 `GaeaContextHeaders`）起缺一处绑定，按 `d4815eac` 先例同步提交 `bc7e66b0` |
| 2026-11-29 | **装机后看到的既有现象（不在本线范围，报备）**：①每次启动日志都有一对 `[NewSessionError] 办公引擎未初始化`（旧版本同样有：前端抢在引擎装配前恢复会话）；②`[AttachmentDataURLError]` 若干条，路径是 `…\Temp\TestMediaSetImageBackend_…\…jpg`——绘梦历史里混进了**测试夹具写进真实库**的附件行（旧地雷「测试碰真实库」）；③现役 WebView2 运行时（158.0.4370.45）下，`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 里由 `main.go` 追加的麦克风放行 / 自动播放旗标**没有出现在浏览器进程命令行里**，语音对话的麦克风自动放行可能已失效，建议真机试一次语音；④同因，应用自带的 CDP 9333 调试口没开（`GAEA_WEBVIEW_DEBUG=1` 只写一条日志），我没法不接管鼠标键盘去驱动界面，界面走查留给用户 |

第二次会话的坑：

- `scripts\cgo_test_dll_prep.cmd` 这个 `go test -exec` 包装器会把 `-run` 里的 `|` 当管道吃掉：带「或」的用例过滤直接跑测试 exe，或用分片脚本（带包目录参数）。
- 这份检出是 CRLF 工作副本，`gofmt -l` 把所有文件都报出来；查格式用 `tr -d '\r' < f | gofmt -l`。生成的 `bindings_*.go` 本来就没过 gofmt。
- 本机 `grep` 是 ugrep，输出反斜杠路径，`read` 不加 `-r` 会吃掉反斜杠。
- 两百多个未提交文件的工作树上别做 `git stash` / `pop`（这次侥幸没丢）。
- `wails generate module` 要求仓根 `dist/` 里有文件（`main.go` 的 embed）。
- 核基线用临时工作树：`git worktree add --detach .worktrees/<名> <提交>`；删的时候 shell 别停在那个目录里，否则 `Permission denied`。
- Bash heredoc 与多行 `sed` 在这里不可靠，改代码一律用编辑工具。
- 用户的 gaea.exe 在跑（当时 PID 12912）：别动它；它不占这个工作树的 `build\bin`。

第三次会话的坑：

- **工作树里 `pnpm exec` / `pnpm test` 跑不了**：node_modules 是 junction，pnpm 报 `ERR_PNPM_UNSAFE_MODULES_DIR`（它没删东西，只是拒绝）。直接调二进制：`node node_modules/typescript/bin/tsc -b`、`node node_modules/vitest/vitest.mjs run …`、`node node_modules/eslint/bin/eslint.js …`、`npm.cmd run build`。
- **文学树不能照办公树整体重导绑定名单**：`wenxue/lib/bindingNames.ts` 是手工旧副本，留着 10 个已在 A1① 除名清单里的造价绑定（文学树仍在声明与消费）；整体重导会让 drift 锁「认领的名字必须在名单里」变红。用 `scripts/sync_wenxue_binding_lists.mjs`（名单 = Go 全集 ∪ 欠账名字）。
- **mock 走查必须带 `?mock=1`**：不带时浏览器 dev 走 HTTP 桥，页面如实报「RPC 404」。无头 Edge 另开调试口与独立 profile，别碰 9333（用户在跑的壳）。
- **按钮里不能再套按钮**：身份胶囊原来整颗是按钮，「待认领」小按钮套在里面，点一下冒泡触发外层的「回到网络」，层永远切不过去——测试当场逮到。拆成兄弟节点。
- **CSS 写在 jsdom 里也生效**：`MemoryBrowser.test` 里「返回列表」找不到，是因为 `.mb-icon-btn.mb-back { display: none }` 被 jsdom 的计算样式吃到了；顺带暴露真 bug——堆叠布局在宽容器下返回键也会被藏。规则补了 `[data-layout="stacked"]` 分支。
- **画布解析主题色别用正则**：`--gaea-chart-*` 可能是 `color()` / `oklch()`，`resolveThemeColorRGB` 只认 hex 与 rgb()，非强调色的板块会退化成灰点。改成 canvas 画一个像素读回来（`pixelRGB`）。
- jsdom 的 `navigator.language` 是 en-US，断言中文文案的测试要 `localStorage.setItem("gaea-lang", "zh")` 钉住。
- dev mock 是模块级可变状态：同一文件里前一个用例「固化」过的条目，后一个用例看到的还是固化态——断言别假设 mock 是只读的。
- Bash heredoc 会吃掉 `\\s` 这类反斜杠（JSON 步骤文件解析报 `Bad escaped character`）：含反斜杠的文件一律用编辑工具写。
- 临时工作树核基线：`git worktree remove` 报 `Permission denied` 时注册已被清掉、目录残留——先确认里头没有 junction（`find -type l`）再 `rm -rf`。

第四次会话的坑：

- **带工具的回合别默认送进「整轮缓冲」的循环**：聊天工具循环为了剥文本形态的工具调用，每轮正文先缓冲、解析完才外发。给聊天加记忆工具时第一版把「联网关 + 带记忆」也送了进去，逐字流式变成整段一起蹦出；全量测试里取消用例等不到首个 delta 挂到 300 秒才暴露。正解是流式直通、流末再处理工具调用（§3.10-51）。
- **进程级缓存的会话要核对它绑的库**：`chatMemories` 里的会话绑在创建时的记忆库实例上，库重开过（测试里用户目录会换）之后对着一个已关闭的库读写——`memory_search` 查不到刚存的条目。单跑绿、分片里红。取用时核对库实例（`chatMemStale`）。
- **测试里记忆相关的三个耦合点**：①进程级记忆库由本进程第一个碰到记忆的测试建起来，向量 / 精排地址是那个测试的假服务器，假后端给出乱分把字面命中筛掉——需要确定结果的测试用 `isolatedChatMemStore(t)`（隔离库、无向量 / 精排）；②`memoryEnabled()` 没有全局配置时读沙箱里的配置文件，别的测试存过零值配置就把记忆关了——`forceMemoryEnabledForTest(t)`；③假 LLM 服务器会同时收到向量请求，按请求体分流（`chatOnlyHandler`），别按请求次数分流。
- **`whisperState.app` 是跨域反向引用**：测试里手搭 `&App{whisperState: …}` 时要把 `ws.app` 接回去，否则 `chatMemoryOf` 判成过期。
- **接缝在回合锁内写，取用就只能在锁外**：`whisperChatCore` 里取记忆工具的那行要从锁内挪到 `LockTurn()` 之前，否则过期重接时自己锁死自己。
- **子代理会因用量上限中途失败**：前端清理委派出去，做到一半报 5 小时用量上限。它做完的部分要自己逐项核（tsc、残留搜索、生成器无漂移、被删 CSS 类有没有引用），没做完的自己接。见 §0-8。
- **Shell 里的 `TMP` / `TEMP` 是 MSYS 的 `/tmp`**：`wails build` 前用 `env -u TMP -u TEMP TMP=<系统 Temp> TEMP=<系统 Temp>` 还原（构建指南的坑），否则绑定生成子进程可能报 `Access is denied`。
- **CRLF 文件别 `gofmt -w`**：会整文件改行尾。查 `git show HEAD:<f> | tr -d '\r' | gofmt -l` 确认基线干净，再 `tr -d '\r' < f | gofmt > tmp && sed 's/$/\r/' tmp > f` 保住 CRLF。
- **git 的 `--diff-filter`**：改动文件清单要排掉已删除的再喂 eslint / tsc（`git diff --name-only --diff-filter=d HEAD`），否则「No files matching the pattern」。
- **测试事件经 JSON 往返**：终帧里的 `memory_requests` 在 Go 测试断言时是 `[]interface{}`，要先 Marshal / Unmarshal 还原；空切片才是 `[]`，nil 切片是 `null`。

第五次会话的坑：

- **提交前把改动文件的行尾归一回 LF**：仓库本地配置 `core.autocrlf=false`（系统级是 true，被仓库覆盖），工作树里大量前端文件是 CRLF 检出、库里是 LF。直接 `git add` 会把整份文件按 CRLF 写进提交——`git diff --cached --stat` 是 25000 多行假差异（六个 locale 文件各 4000 多行）。做法：`git reset` 后对 status 列出的文本文件逐个判「HEAD 版本是 LF（或新增）而工作副本带 CRLF」就转回 LF，再 add；判据是原始 `--stat` 与 `--ignore-cr-at-eol --stat` 的行数必须一致（`.tmp/normalize_eol.mjs`）。
- **同一个文件别并行发多个 Edit**：工具调用并行时落盘顺序不保证，后发的小插入会盖掉先发的删除（`FeedbackPanel` 里一段旧 effect「删了又回来」）。同文件的编辑一条一条来。
- **Bash heredoc 吃反斜杠又犯**：Python heredoc 里的 `"\\n"` 落到 Go 源码成了真换行（字符串没闭合）。改源码一律走编辑工具；批量替换写成 `.tmp/*.mjs` 脚本文件（Write 落盘），正文放 `.tmp/snip/` 纯文本片段里读，不在脚本里嵌模板字符串。
- **批量改 CRLF 文件**：两棵树的前端管线文件（桥 / 映射 / 分面表 / mock / locale / `App.tsx` / `events.ts`）检出是 CRLF。「归一成 LF 匹配 → 每处必须恰好命中 1 次否则不写 → 按原行尾写回」这套稳定（`.tmp/patch_feedback_*.mjs`、`.tmp/insert.mjs`）。
- **生成器三件有先后**：先改前端桥认领新绑定，再跑 `gen_bindings -legacy-ts`。桥还没认领时生成的 legacy 清单会把新名字当「没人要的」收进去，`drift.ts` 的重叠锁（锁四）就红。
- **签名归一会吃掉数字**：反馈签名把数字折成占位符——测试里用「报错0 / 1 / 2 / 3」造四条不同反馈，被聚合成一条。造不同签名要用不同的词。
- **`TestWireShapeGuard` 钉 json 标签**：绑定面可达的 struct（含入参 `feedback.Patch`）缺 json 标签就红——Wails 线上输出 PascalCase，前端读空。新 struct 一开始就带标签。
- **mock 契约锁钉形参个数**：mock 方法的声明形参必须与 Go 门面签名一样多，不用的参数写 `_xxx` 占位，不能省。
- **给共享面板加「挂载即取」的数据，会打到所有手写假桥**：`BoardMemoryPanel` 挂载时多取一次 `AIFeedbackList`，两处测试的假桥没有这个方法就 `TypeError`；页签数也从 1 变 2。改共享面板的挂载行为前，先搜 `getAllByRole('tab')` 与手写假桥。
- **`events.test.ts` 钉前端自定义事件数**：`FRONTEND_EVENTS` 加一项，计数锁要同批改（本次 7 → 8）。
- **全量 vitest 要独占机器跑**：首跑时同时跑着 Go 测试与构建，`ProposalLibraryPage` 一例超时红；空载复跑绿。
- **Windows 上 mnemo 索引库句柄不关，`t.TempDir()` 删不掉**：测试里 `mnemo.Open` 之后 `t.Cleanup(func() { _ = st.Close() })`。
- **`wails generate module` 的输出很长**（KnownStructs 一大行）：看结果用 `git diff --stat -- frontend/wailsjs`，别直接 tail。
- **`git diff --stat main` 在工作副本是 CRLF 时会虚高**：合并后看着相对 main 多出 1.3 万行「行尾噪音」，逐个核对后确认库里全是 LF（`git ls-files --eol | cut -c1-16 | sort | uniq -c`：整棵树只有 `docs/ADULT_MODE.md` 一个 CRLF），把工作副本转成 LF 后同一命令立刻回到真实行数。判断提交内容干不干净看 `git ls-files --eol` 和 `git diff --cached --numstat <ref>`（暂存后、工作副本已归一时），别看带工作副本的 stat。
- **PowerShell 内联命令里拼路径不可靠**（`Compress-Archive` 两次把 zip 写到了上一级目录、文件名还带着没展开的 `$NAME`）：路径一律写进 `.ps1` 文件再 `-File` 跑；bash 的 `mv` 清理自己写错的产物。
- **应用自带的 CDP 9333 调试口在现役 WebView2 运行时下没开**：`GAEA_WEBVIEW_DEBUG=1` 与 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 都不起作用（浏览器进程命令行里都没有）。不接管用户鼠标键盘时，界面只能走「无头 Edge + mock（`?mock=1`）」：主树 `node node_modules/vite/bin/vite.js --port 5199 --host 127.0.0.1` + 无头 Edge 另开调试口（9334）与独立 profile；悬停态要用 CDP `Input.dispatchMouseEvent` 真实鼠标事件才验得了（合成事件触发不了 `:hover`）；用完杀那一棵进程树（按 `remote-debugging-port` 过滤）并停 dev server。
- **用户正在用应用时别重启它**：排查「删不掉」那会儿只读日志和磁盘，不去拉调试口；要装修复版先看日志确认空闲（只剩微信轮询）再装。
- **导入工具的「已知工作区」只认路径**：工作区搬过家的条目会落回旧路径桶（旧目录只要还在就不算待认领）——导入后要按「现工作区能不能看到」再核一遍，不能只看导入报告的 52 条数字对不对。

## 10. 待确认与默认值

开工按默认值做，用户另有指示再改。

| # | 事项 | 默认 |
|---|---|---|
| 1 | 记忆根位置 | `%APPDATA%\gaea\memory\` |
| 2 | 「系统观察到的摩擦」要不要 | **要，但不问用户**（2026-11-29 用户令「反馈不用问我，模型自己决定，但要提醒他反馈」，推翻原「确认卡式」）：循环守卫首次越线时在对话尾部提醒模型，提不提由它定。已按此落地 |
| 3 | 反馈批次文件落点 | `进度计划\` |
| 4 | 旧库文件何时清理 | 包 1 装机走查后另行确认 |
| 5 | 文学脑那 1 条旧记忆 | 不导入（用户只点了办公那批） |
| 6 | 在用名单是 52 还是 53 | **52**。「活跃 53」是旧中枢汇总把 1 篇规则文档（`%APPDATA%\gaea\AGENTS.md`）当 active 条目计入（`memhub/summary.go` 对全部来源 `ByStatus++`；53 + 174 = 227 ≠ 226 也可佐证）。规则文档留在原位、由新包 `docs.go` 加载，不是导入项 |
| 7 | 待认领的 11 条（桶 `D--新工作-沿江一公里-南岸`）搬去哪 | 建议 `D:\新工作\2630沿江一公里\南岸`（目录在、11-20 最后修改、与条目写入时间吻合；旧路径 `D:\新工作\沿江一公里\南岸` 已不在）。真导时 `-alias` 指定，**需用户确认** **→ 2026-11-29 已按建议认领**到 `D:\新工作\2630沿江一公里\南岸`（目录在、11-20 最后修改；用户令「按照你的判断继续」后我定的，可再搬）。 |
| 8 | 步 1 代码是否现在提交到 `feat/memory-rebuild` | **已办**：第二次会话开工时提交为 `0893be2c`（本地未推送） |
| 9 | 旧 `procedural` 导入为固化（52 条里有 11 条） | 已按此实现；不想让它们进前缀可在导入后批量取消固化 |
| 10 | 记忆检索用哪个精排模型 | 固定 `bge-reranker-v2-m3`（阈值按它的 logit 刻度校准）。`qwen3-reranker-4b` 在本机引擎上分数是 1e-13 量级，代码里有刻度防护会自动当没精排；步 3 接线时记忆检索不跟随 `[retrieval]` 的精排模型改走别的 |
| 11 | 步 3（引擎切换，动注入热路径）何时开工 | **已办**：用户令「继续完成记忆中枢」后开工，后端面已落地（§7-3） |
| 12 | 流水线节点验收要不要保留「自动记一条交付记忆」 | **已删**——它是不经确认的自动写入，不在两种来路里。想保留的话建议做成验收确认卡上的可勾选项，要做请说 |
| 13 | 一并删掉的旧功能 | `/dream`、`/distill` 斜杠命令；会话临时记忆（`session=true` / 转正）；三脑与 `MainBrainChat`；会话事实三件工具；画像（`GaeaProfile*`）；回答点踩事件的落库绑定 `GaeaMemoryFeedback`（界面没删，改注入回调，见 §10-20）。都按「旧功能都不重建」处理（§3.8-22）；哪个要留请点名 |
| 14 | 语义索引里旧办公记忆的向量行（`semantic_vectors` kind=office） | 原样留着、检索面已滤掉、状态面不再报数；清不清归包 3 的旧数据清理，经确认再动 |
| 15 | 统一检索返回里的 `brain` 组改名为 `memory` | 已改（线格式变化，前端消费方随步 4 一起改） |
| 16 | 记忆检索的模型 | 固定 bge-m3 + bge-reranker-v2-m3（§3.8-24）；`[retrieval].rerank_model` 对记忆不生效，只认环境变量 `HERDSMAN_RERANK_MODEL` |
| 17 | 基线上就有的红 | `trajectory` 交付折叠金标、`voice/realtime` 多轮管道各一例，control `refs_test.go` 测试桩一处数据竞争——都不在本线范围；另开一刀还是先放着 |
| 18 | 包 1 的提交、push、装机 | **已办一半**：前后端一起绿了，本地提交为 `a1c09a1a`（连同 `0893be2c`）；push、干净树打包装机、导入 52 条仍等用户令 **→ 已办完**：并回 main `06e6df8a`、装机；只剩 push 等令。 |
| 19 | 文学树的绑定名单落后于生成器（既有漂移，本线只做了外科手术式同步） | 10 个已进 A1① 零调用除名清单的造价绑定（`GaeaCostBulkPrice*` / `GaeaCostQuotaFlywheel*` / `GaeaCostAuditScan` / `GaeaCostDedupeResources` / `GaeaSemanticIndexStatus` / `GaeaWorkcostProject*`）文学树的桥仍在声明、mock 与界面仍在消费。要不要给文学树的造价面单独清一刀，请定；不清的话名单里留着这 10 个欠账名字（`scripts/sync_wenxue_binding_lists.mjs` 已按此处理） |
| 20 | **更正**：回答 👍/👎 不是「无界面在用」 | 办公 `App.tsx` 一直给 `Transcript` 传 `onFeedback`，文学同样。上个会话删了它的落库绑定 `GaeaMemoryFeedback`。本次把界面保住并改成注入回调 `onRate`，两棵树的 App 暂不传（按钮不显示）。落库安家排在包 1b（点踩 → 标记该记忆有问题）。**想现在就恢复按钮**请说——需要先给点踩事件定一个去处 |
| 21 | 并回 main 的方式 | `main` 领先分叉点两个提交（编程线、外观线）。建议**变基**（保持线性；预期冲突点见 §0.2）。也可以合并。谁来动、何时动请定 **→ 已办**：分支先合 main（`1eb80529`，冲突 4 处），再以合并提交 `06e6df8a` 入 main（main 为第一父，仓内先例 `merge:` 口径）；没有变基。 |
| 22 | 流程蒸馏（技能结晶）的新位置 | 已迁到中枢「固化」层右侧（下方是规则文档）。原在办公记忆面板「建议」页。位置不合适请说 |
| 23 | 语音板块的 3D 脑球 | 继续用旧星图的 3D 脑舞台（`MemoryAtlasStage` + 脑网格数据，约 4 千行），只是中枢不再挂它。算不算「旧体系残余」请定；要拆的话语音脑球得换视觉底座 |
| 24 | 聊天旧人格记忆在中枢的只读面 | 记忆层「聊天（旧）」筹片：事实页 + 情节 / 纪念日（`WhisperExtras` 原样）。包 2 退役旧人格记忆时先出依赖清单 |
| 25 | 基线红 `gaea/appearance/architecture.test.ts`（CRLF 检出所致，`HEAD` 同红） | 不在本线范围；另开一刀还是先放着 |
| 26 | **人格状态机退役的范围** | 用户已选「连人格状态机一起拆，角色库保留」。清单在 §12（12.4 里有三个要定的点：语音情绪→音色、主动搭话、回复长度约束）；**等用户过目后动刀** **→ 2026-11-29 用户令「按照你的判断继续」**：四个待定点按 §12.4 里我的建议定，开工。 |
| 27 | 包 3 的残余旧层（代码面，动刀时一并清） | `internal/gaea/db/schema.go` 还在建旧办公记忆表（`facts` / `profile` / `knowledge` / `memory_events` / `mem_graph_*`，只有导入工具在读）；`MemoryConfig.ArchivedRetentionDays` 死配置；`semantic.Store.VectorsOf` 无调用方；`i18n.M.CmdForget` 无使用；`wenxue/lib` 两份签名清单里残留的旧名；`home.morningBrief.*` 无用词条；`frontend/src/data/codeAtlas.json` 里的旧包引用（重跑图谱生成器）；`MemoryAtlasStage` 3D 脑舞台（语音脑球在用、不带记忆数据）只是改名搬家候选 |
| 28 | 聊天便签卡重开话题后的状态 | 模型提出的便签随消息 extra 落库，用户存下之后重开话题，卡片会再出现一次（再存 = 按名更新同一条，无副作用）。要不要在存下时把 extra 里的便签清掉，请定；默认先放着 |
| 29 | 全量前端测试里 `SecurityPanel` 一例并发抖动 | 文件本次未动，单跑 3/3 绿；全量 509 文件并发下偶发红。不在本线范围，先放着 |
| 30 | 旧聊天记忆数据（`hermes.db` 七张表、`wenxue-brain` 目录、语义索引里 kind=office 的向量行） | 一律不动，清理前另列清单等确认 |
| 31 | 反馈库的位置 | 已按独立根 `%APPDATA%\gaea\feedback\` 落地（原定 `memory\_feedback\`，按用户令改）。要挪回记忆根下请说，隔离守卫要同步改 |
| 32 | 聊天板块要不要 `ai_feedback` | 现在没有：聊天引擎的工具面不走 boot（只有 `web_search` + 记忆两件），也没有循环守卫。要的话单独一刀（聊天工具面加一件 + 一个同类提醒点），请定 |
| 33 | 点踩提醒的覆盖面与时机 | 只接了办公与文学两条对话流（绘梦无对话；聊天走自己的界面，未接）。提醒在**下一轮**才到模型，不是即时；要即时得另开通道，请定 |
| 34 | 旧反馈库 `ai-feedback.jsonl` | 新库第一次打开时整份导入，旧文件原样留着。确认导入无缺后要不要删旧文件，请定 **→ 现状**：装机后新版本第一次启动已整份导入（6 条），旧文件留着；删不删等用户令。 |
| 35 | 批次交接文档的默认落点 | 另存框里自己选（建议 `进度计划\`）；要不要记住上次的目录，请定 |
| 36 | 前端全量测试里 `ProposalLibraryPage.test.tsx`「标题树读取失败如实显示并可重试」 | 全量并发下偶发超时红，单跑 23/23 绿；本线未动该文件。先放着 |

## 11. 相关文档

- 调研：`docs/gaea-memory-systems-survey-2026-11.md`
- 被取代的旧架构：`docs/MEMORY_ARCHITECTURE.md`
- 旧线对照：`docs/gaea-agent-memory-nebula-distill-2026-11.md`
- 上游克隆登记：`C:\AI\re\README.md` §三
- 构建唯一权威：`docs/gaea-build-guide.md`

## 12. 人格状态机退役·会跟着消失的功能（待用户过目，2026-11-29 第四次会话）

用户选的是「连人格状态机一起拆，角色库保留」。下面是我对过源码的清单：拆什么、留什么、哪些功能要改接。**过目之前不动状态机的代码。**

### 12.1 随状态机一起拆

| 功能 | 是什么 | 代码（`internal/whisper/`，另有注明的除外） |
|---|---|---|
| 事件解释 | 把每句话分类成赞美 / 脆弱 / 伤害 / 道歉 / 成人内容…，驱动情绪与关系 | `interpreter.go` |
| 情绪 | 亲密度 / 安全感 / 唤醒 / 支配四维 + 情绪标签 + 心境；角色模板的情绪融合 | `emotion.go`、`emotion_fusion.go`、`emotional_emergence.go` |
| 关系 | 信任度、阶段（陌生 → 熟悉 → 亲密）、裂痕、气氛 | `relationship.go` |
| 欲望栈 | 角色想聊的话题与紧迫度 | `desire.go` |
| 心理状态块 | 每轮拼进提示词的「心理状态 / 表达参数」与策略档位 | `psyche.go`、`strategy_gate.go`、`strategy_intensity.go` |
| 回复节奏与门控 | 连发 / 独白模式、silent / whisper / proactive 策略、「回复不超过 15 字」钳制 | `rhythm.go`、`orchestrator.go` |
| 成人模式节奏 | 强度预算与状态机（成人内容总开关本身另议，见 12.4） | `adult_mode.go` |
| 性格漂移 / 反差人格 | 每 20 轮性格数值漂移、隐藏人格渐变 | `orchestrator.go` |
| 重逢 | 隔了 1 / 24 / 72 小时后的情绪加成与「重逢冲击」提示 | `reunion.go` |
| 用户画像 | 按事件累积的用户画像 | `profiling_user.go` |
| 主动搭话 | 定时评估要不要主动发消息（频控、免打扰时段配置） | `companion_proactive.go`、`attention_budget.go`；应用层 `gaea_whisper_proactive.go` + 3 个绑定 + 前端事件 |
| 勿扰 / 作息习惯 | 从「别吵我 / 我要睡了」自动记习惯，供主动搭话避让 | `memory_habit.go`、`user_habits` 表 |
| 纪念日 / 生日 | 初次见面整百日 / 整月、gaea 内置生日 06-11、周年窗口 | `temporal_date.go`、`time_depth_calculator.go`、`special_date_detector.go`、`ackem_birthday.go` |
| 活动 / 在场推断 | 前台窗口场景、离线多久、生活场景分类 | `user_activity.go`、`user_presence.go`、`runtime_context.go` |
| 回合追踪 | 每轮 L0–L5 追踪落库与角色库「追踪」页 | `tracer.go`、`turn_traces` 表、`WhisperGetTraces` |
| 闲置的代理循环 | 生产里从不构造的桌面代理循环；`vector_search.go` 在引擎里已无调用方 | `agent_loop*.go`、`llm_client.go`、`vector_search.go`、`tool_def.go` |

### 12.2 保留（不是状态机）

- **角色库**：角色卡、性格维度、口吻 / 行为规则、立绘、音色、导入；`personality.go` 里的角色预设类型与 `BuildPresetVoiceGuide`（角色卡 → 系统提示词）。
- 产品身份守卫（`product_identity.go`：你是 gaea、不输出底层模型名）、交付合同（作品必须当场交付）、GenUI 规则、回复格式路由（`turn_plan_prompt.go`）。
- 聊天历史、会话内工作记忆、提示历史（前缀缓存）、分条气泡（`paced_stream.go`、`sentence_split.go`）。
- 微信助手的桌面代办（`desktop_*`、`confirm_service`、`delivery_coordinator`）、任务计划、OpenForU。
- **长期记忆**（包 2 刚接上的）：固化前缀 + 每轮召回 + `memory_search` / `remember`。

### 12.3 拆了之后要改接的地方

| 位置 | 现状 | 拆后 |
|---|---|---|
| 聊天回复的系统提示词 | 角色口吻 + 身份段 + 心理状态块 + 记忆前缀；动态上下文里有情绪 / 关系 / 节奏 | 角色口吻 + 产品身份守卫 + 记忆前缀 + 时间上下文（+ 格式要求）。回复长度只由模型和角色卡决定——「只回 45 字」「压成一句话」这类问题的根因随之消失，但也少了「刚认识话少」的渐进感 |
| 语音的人格回复 | 回合前后跑状态机；脑球按情绪着色 | 只剩「角色口吻 + 记忆」；脑球的情绪光效失去输入 |
| 朗读（TTS） | `tts_handler.go` 按情绪标签取语音参数（`emotion_voice_map.go`）；聊天页「按情绪选语气」 | 没有情绪标签：映射与选择器要么删，要么退化成固定值 |
| 微信助手 | 每轮跑状态机、按人格说话 | 只剩角色口吻 + 记忆（微信通道不暴露写入工具，记忆只读） |
| 角色库弹窗 | 状态 / 记忆 / 追踪三页 | 只剩「记忆」页（包 2 已换成共享面板） |
| 聊天页 | 角色条的情绪色、`emotion / aff / aro` 状态、欢迎页的情绪问候 | 随状态机删；右栏「记忆」入口与便签卡保留 |
| `hermes.db` | `companion_state`（整份状态）、`chat_history`、`turn_traces`、`user_habits` | 只剩 `chat_history`；其余表停止读写，旧行按旧数据清理另行确认 |

### 12.4 四个待定点（按我的建议定——2026-11-29 用户令「按照你的判断继续」；想改哪条说一声即可，都可逆）

1. **语音**：脑球的情绪光效、朗读按情绪调参数——删掉（音色与语气只认角色卡）还是换成别的输入？建议：删掉，按角色卡固定。
2. **主动搭话**：它靠情绪 / 关系 / 习惯决定开不开口，随状态机一起拆。想保留「定时主动发消息」得另给判据。建议：不保留。
3. **回复长度**：拆掉门控与钳制后不再限制。要「简短」之类的约束，写进角色卡。建议：照此。
4. **gaea 的人设文本**（创造者是 Jason、出身守卫、提到「父亲」时的反应，`canon*.go`）：这是写死在代码里的角色背景，不是状态机。建议：代码里的块拆掉，想留的内容写进 gaea 的角色卡。

待核（动刀前逐项对源码）：`adult_mode.go` 里口吻开关与节奏 FSM 的切分线；`openforu_*` / `task_plan_*` 与状态机有无耦合；`internal/app` 里状态字段的全部消费点（`whisper_handler.go` 的 `WhisperGetState`、`voice_v2_*`、`wx_agent.go`、`hermes_digitallife` 是否读情绪）。
