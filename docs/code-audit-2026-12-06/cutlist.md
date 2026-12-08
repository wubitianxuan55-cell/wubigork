# 刀单与台账（自动生成）

> 由 `machine/tools/cutlist.mjs` 从 `units/*.json` 与 `status.json` 渲染，**不手改**。
> 改处置只改 `status.json`，然后 `node docs/code-audit-2026-12-06/machine/tools/cutlist.mjs .`。
> 台账截至提交 `9e15a8da`。条目明细：`node docs/code-audit-2026-12-06/machine/tools/audit-show.mjs . <单元ID> <序号>`。

## 一、P0 台账

| 条目 | 目标 | 处置 | 提交 | 备注 |
|---|---|---|---|---|
| AI1-01 | SaveEngine 空值口径不一，清空模型清单静默无效 | 已修 | `a2736a64` | 新增 SetEngineModels，档位目录退役后清空模型清单 |
| AP2-01 | 清空人格对话只清内存，下一轮从库全量恢复 | 证伪 | — | 文本对话不走 whisper 编排器：前端对 Whisper 聊天绑定零调用（人格话题走普通流式+人格注入），「清空后下一轮带着旧上下文」的文本场景不成立。whisper 编排器仍被语音 V2 回合、主动问候、微信 Agent 使用——清空对话不重置伴聊状态属轻语情绪系统的产品口径（09-25 拍板池），不在本轮。 |
| AP3-01 | office_close 守卫失败仍按 save=false 关闭 | 已修 | `2bb5774a` | office_close 确认不了「有没有未保存修改」时不关闭 |
| AP3-02 | layout 门检查全跳过仍报「✓ 全部通过」 | 已修 | `20e5806a` | layout 门硬检面没执行不再报「全部通过」 |
| AP3-03 | 导出清单与 summary 两条算价链，系数行对不上 | 已修 | `915d3c94` | 清单导出与 summary 并成一条算价链 |
| AP4-01 | semantic_search 默认档声称查办公记忆，实际只查工作区文件 | 待拍板 D11 | — | — |
| AP5-01 | 无限制档由代码摘除唯一恒守线并注入破甲契约 | 不属本轮 | — | 成人向无限制档的恒守线/破甲契约是产品内容口径（11-15 用户拍板的既定裁决，口径锚 ADULT_MODE.md），不是代码质量问题，不进刀单。 |
| FE4-01 | plot 多序列调色板令牌三份桥均未声明 | 已修 | `a8b9ea2c` | genui 适配层令牌桥补 8 个 --dsw-static-*（值照上游）；同步脚本加令牌审计。读这组令牌的还有 charts.tsx / basic.tsx，范围比报告的宽 |
| FE5-01 | 审批级别 UI 先翻转后吞错，显示与引擎实况脱节 | 已修 | `1f9de4e5` | 权限条只读引擎实况（store meta.permLevel） |
| FE5-02 | 隐藏态下办公 App 快捷键与 Esc 仍生效 | 已修 | `cd6e273e` | 隐藏态下办公 App 快捷键与 Esc 不再生效 |
| FE6-01 | 设置页切人格不广播，常驻聊天页不跟随 | 已修 | `93e176f0` | 切人格经 persistPersonality 广播 |
| FE8-01 | 「设置路径」嵌在 disabled 按钮内，点击被吞 | 已修 | `31f2fef9` | 「设置路径」不再嵌在 disabled 按钮里 |
| FE9-01 | Load 失败后仍放行编辑，缓存/示例工程覆盖工程文件 | 已修 | `084d8674` | 装载失败后只读，状态栏给「重新装载」 |
| FE11-01 | 录音设备选择未接线：V2 开麦不读所选麦克风 | 已修 | `41387243` | 开麦首档约束带所选 deviceId，设备不在落阶梯并提示；未真麦实弹 |
| GA1-01 | 预执行协程裸读会话切片，与主循环写并发 | 已修 | `10f952aa` | 预执行协程改取会话快照 |
| GA2-01 | bash 早期返回分支关 Job 句柄，杀掉宣称仍在跑的进程 | 待拍板 D8 | — | — |
| GA3-01 | proposal 两件生产漏绑 workDir | 已修 | `b1a1aaf5` | proposal_update / proposal_export 补绑工作区 |
| GA3-02 | web_search 工具丢弃 DEGRADED 状态 | 待拍板 D7 | — | — |
| GA4-01 | PermissionRequest 钩子事件永远装不进来 | 待拍板 D6 | — | — |
| GA4-02 | MCP 目录缓存命中后 tool_timeout_sec 静默失效 | 已修 | `d301a796` | MCP 目录缓存命中后 tool_timeout_sec 仍生效 |
| GA4-03 | 追认 hardAsk 动作：批了卡不放行，提示说会放行 | 已修 | `78fdf467` | 逐条确认类条目的按钮改标「确认并移除」并说明不放行；没按原方案置灰——重放审批卡是清掉这类条目的唯一通道，置灰等于销不掉 |
| GA5-01 | 读表导入重提工料机不带价，现行价被清零 | 已修 | `7dc9a637` | 读表导入重提工料机没给的字段继承既有行 |
| GA7-01 | 回写钩子的Save落到桌面端不读的./gaea.toml | 已修 | `a322714a` | 宿主接管加载时回写恒写用户配置 |
| GA8-01 | 洞察页每会话只统计最后 1 个请求 | 已修 | `cbb0c00e` | 洞察页统计每个会话的全部请求 |
| GA9-01 | UIA 元素缓存所有权矛盾，二次观察即 UAF | 已修 | `3ddebedb` | computer_state 二次观察崩溃（UIA 元素缓存悬垂指针） |
| OF1-01 | sort/copy_range 把文本型数字格写成数值 | 已修 | `41e8cc87` | sort / copy_range / clone_rows 按源格类型写回 |
| PN1-01 | 终态落盘失败被吞，界面报完成而磁盘仍 running | 已修 | `ae49a8ab` | 会话落盘失败上屏（17 处丢弃清零） |
| PN1-02 | 并行轮无锁写共享 history，汇总段裸读会话 | 已修 | `f99c3b5e` | 并行轮三处数据竞争；internal/pantheon 进本机 -race 门 |
| SC1-01 | 助手管理器删除后索引指针错位改错人 | 已修 | `d4073166` | 助手索引表在增删后重建 |

## 二、待拍板（按主题归并）

### D1 · DAG 流水线域整链去留

- **条目**：`AP4-02` `FE2-01` `GA10-01` `GA1-09`
- **事实**：规划工具 dag_plan 11-25 下线（68 个真实办公会话零调用）、唯一宿主 TasksWorkbench 11-13 删除、DagPanel 全仓零挂载；现存 Go 1681 行 + 测试 1880 行、前端 1448 行 + 测试 584 行、13 个 GaeaDag* 绑定、[dag] 配置段、task 的 8 个退役参数。注释仍写「运行面保留」，与现状矛盾。
- **建议**：退役。这是 11-13 / 11-18 / 11-25 三次「干净退役」决定的收尾，不是新删功能。
- **默认**：等你一句话；同意后 Go 包、绑定、面板、配置段、task 退役参数分五刀提交

### D2 · 任务取消 / 重试 / 输出四个绑定

- **条目**：`AP4-03`
- **事实**：GaeaTaskCancel / Kill / Retry / Output 全仓零调用；tasks.Manager 只剩 file_index 与 office_batch 两个 kind，批量任务跑起来后用户停不了、失败了不能重试、看不到输出。
- **建议**：先删四个死绑定并改掉过期注释（不丢任何现有功能）；「批量任务可取消」是补界面，属新功能，另立项。
- **默认**：删绑定 + 改注释

### D3 · 办公版角色库的「小说项目」分支

- **条目**：`AP6-05` `FE6-06` `FE7-03` `SC1-10`
- **事实**：appStore.projectPath 全前端无写入方，办公侧 hasProject 恒 false：角色库顶部常驻「当前未打开小说项目」横幅，「从当前小说导入」「同步到当前小说」两个按钮恒灰，移出项目分支永不出现。活路径只剩「加入小说」（选一本书，把角色写进它的 characters.json）。文学树自己的角色中枢测试里钉着「不调 ImportProject / SyncProject」红线。project 内核已清到只剩建项目与 characters / worldview 读写（21078ae2）；建项目仍落 outline.json / foreshadows.json / chapters/ 空脚手架，随本项一并定。
- **建议**：保留「加入小说」，清掉「当前小说项目」死枝（横幅、两个恒灰按钮、三组处理函数、组件三个 props）与后端 8 个零调用绑定。
- **默认**：保留加入小说 + 清死枝

### D4 · PPT / DOCX / XLSX 原生编辑入口

- **条目**：`FE2-02`
- **事实**：12-05 a83f0f4b 右栏改走上游插件预览后，PptxEditPanel（v4.156「pptx 真编辑」面板，469 行）零挂载；DocxPreview / XlsxPreview 在办公树里也只剩记忆中枢的预览弹窗一条侧门。框选即改、修订接受拒绝、单元格直编这些调 gaea 自家绑定的入口，工作台里已无路径。
- **建议**：在上游插件预览的头部留一个「原生编辑」入口切回自家面板——简化界面不等于删功能。若你确认上游插件已承接 AI 编辑，则改为删这三个面板及其绑定。
- **默认**：保留入口（等令）

### D5 · 追认 hardAsk 动作是否真放行

- **条目**：`GA4-03`
- **事实**：提示语已改（3cdea96c）。剩下一个口径问题：hardAsk（造价库、记忆写入、proposal、装技能、电脑操控按键）的追认现在是「只销账不放行」。
- **建议**：维持逐条确认，不引入一次性 grant。界面已如实标注（78fdf467：逐条确认类条目的按钮改「确认并移除」并说明不放行）；原方案的置灰没做——重放审批卡是清掉这类条目的唯一通道。
- **默认**：不放行（界面已如实标注；只剩要不要加一次性放行）

### D6 · PermissionRequest 钩子事件

- **条目**：`GA4-01`
- **事实**：事件常量、阻断判定、两处调用都在，但装载白名单里没有它——settings.json 里配了也永远不触发。
- **建议**：删。runner.go 自述参数改写「暂时原样放行」，功能从未成型；留一半比没有更误导。
- **默认**：删（等令）

### D7 · web_search 的降级状态怎么透给模型

- **条目**：`GA3-02`
- **事实**：检索核会算出 DEGRADED 与原因，办公工具只取结果数组，状态被丢——主源超时退到 bing-only、或覆盖门判定词面不相干时，模型照常当「实时检索结果」引用。
- **建议**：(a) 非 OK 时在 JSON 数组尾追加一个 {source:"_meta", state, reason} 对象，数组外形不变。
- **默认**：(a)

### D8 · bash 长跑进程被 Job 句柄连带杀掉

- **条目**：`GA2-01`
- **事实**：读码结论（未做运行时复现）：命中「进程仍在后台运行」的早期返回分支，return 时 defer 关掉 KILL_ON_JOB_CLOSE 的 Job 句柄，整棵进程树被内核终止，回执却说还在跑。
- **建议**：先写一个真实进程的复现实验；复现即修——早期返回时把进程登记进 jobs 管理器，句柄随 job 生命周期关闭，回执形态不变。
- **默认**：先复现，复现即修

### D9 · 微信抓包常驻

- **条目**：`AI1-03`
- **事实**：协议探明期的一次性抓包基建在 Server 构造时无条件开启：qr_status 抓的是含 BotToken 的成功响应全文，inbound_media 追加整批消息原文，文件无轮转无上限，凭据明文长期留在 %LocalAppData%\gaea\wx_capture.jsonl。
- **建议**：默认关（CapturePath 为空即整体 no-op），qr_status 一类直接删；排障需要时显式配置路径才开。
- **默认**：默认关（等令）

### D10 · 文学 PIN 锁的保护面

- **条目**：`AP5-09`
- **事实**：wenxuePrivacyIsLocked 全仓一个调用方（只把书单里的隐藏书名字置空）。文件树、读文、预览、图册、切书、引擎启动时自动恢复当前书会话，都不查隐藏或锁定；现书恒保留。
- **建议**：按文件头自述的语义补齐：锁定态下这些入口共用一道读闸，收掉「现书恒保留」例外。
- **默认**：补齐（等令）

### D11 · semantic_search 默认档名不副实

- **条目**：`AP4-01`
- **事实**：工具描述说默认在办公记忆里查，实际两档查的都是同一份工作区文件索引（11-29 记忆重建后这份索引里已没有记忆）。模型被问「上次那个项目怎么定的」只会拿到文件命中或空。
- **建议**：(b) 默认档接 mnemo.Search（与 GaeaUnifiedSearch 的 memory 组同源），file 档保留。
- **默认**：(b)（等令）

### D12 · 数据库迁移做基线合并

- **条目**：`GA6-03`
- **事实**：47 段迁移没有「现行结构」基线，新装从 V2 全量回放；其中 16 段建的 21 张表（cost_* 13 张、knowledge_history、memory_events、mem_graph_* 等）已无读写方。
- **建议**：做：新库走基线（V48，只含 26 张活表现行 DDL），旧库继续走原链；旧库里的死表不 DROP。
- **默认**：做（等令）

### D13 · 办公↔文学双树做到哪一步

- **条目**：`FE10-07` `FE10-08` `FE10-09` `FE10-04`
- **事实**：前端 296 对文件 59377 行：186 件代码等价（152 件逐字节相同）、40 件真分叉、31 件文学独有；另有 12 处办公修复没镜像到文学树（漏同步）。后端 25 对孪生函数：16 对只差一个根解析函数，3 对已漂移。
- **建议**：按计划默认：本战役做漂移守卫 + 后端孪生收敛 + 补齐漏同步；前端整树收敛先出设计方案给你过目。
- **默认**：守卫 + 后端收敛 + 补漏同步；前端出方案

### D14 · 办公工作区包住图文根时，书稿会进办公索引

- **条目**：`AP5-17`
- **事实**：办公文件索引与关键词检索只扫办公工作区，命中的是相对路径；图文根是固定目录 C:\AI\tuwen。两边不重叠时互不相干。但办公工作区是可以随便选的——选成 C:\AI，或选成某本书的目录，书稿就会以相对路径进办公索引，统一搜索搜得到。原「tuwen 命中摘除」过滤对相对路径恒放行，从来没有挡过这种情况（5207bbc5 已删）。
- **建议**：在索引入口按绝对路径排除图文根：fileIndexTaskHandler 拿到扫描结果后丢掉落在图文根内的文件，wssearch 同口径。十几行，加一条「工作区 = C:\AI 时书稿不进索引」的用例。代价：若你确实想把一本书的目录当办公工作区搜，文件搜索会对它返回空——这与「跨板块搜索永远不吐 tuwen」的既定口径一致。
- **默认**：做（等令）；不做也行，现状只是把一直存在的口子说清楚了

### D15 · 设置页总览里引擎卡的「管理」按钮点了没有反应

- **条目**：`FE6-18`
- **事实**：「管理」按钮调的是动作通道里的 setCategory（切模型中心左 rail 分区）。但总览区（OverviewSection）只挂在设置页宿主里（设置 → 模型 → 概览），那里的 setCategory 是空函数——按钮在设置页里点了什么都不发生。代码层已证实，没在真实窗口里点过。同一组件底部「管理引擎与模型 / 配置功能绑定」两个按钮因 showActions 恒为 false，在生产里从不渲染。清 FE6-18 时顺着 setCategory 的消费方查出来的，审计原条目没抓到。
- **建议**：二选一。① 让「管理」跳到模型中心的「引擎管理」分区：沿用 OPEN_TOOL_FLAG 那套 sessionStorage 补开标记加 NAVIGATE 事件，约 20 行，按钮从此有用。② 撤掉这个按钮与 showActions 分支，setCategory 退出动作通道，分区状态完全归模型中心页，净减约 20 行。我倾向 ①：卡片上有「管理」是合理引导，引擎管理确实存在于模型中心。
- **默认**：等令；不动也不影响别的

### D16 · 审批写侧口径统一（GA4-06 后半）：追认放行并回 argv 族是否成立

- **条目**：`GA4-06`
- **事实**：放行写入分散三处且口径不一：卡片放行授 argv 前缀族、追认放行一条 bash 只授逐字串、ApproveDenied 裸写。读侧已单源（22cdd925）；写侧统一意味着追认过的命令此后按 argv 前缀族放行——授权面变宽，属授权语义变更不属重复清理。hardAsk 名单四处（hardAskTools/alwaysHardAsk/Options.HardAskTools/Gate.AlwaysAsk）收敛为 tool 接口方法也在这半。
- **建议**：倾向统一到 argv 族（追认本意就是「这类命令以后别再问我」），但授权面变宽须用户点头；不想放宽就保留逐字串并写明两口径差异。
- **默认**：等你一句话；同意后写侧收进 Grant 单源 + hardAsk 接口化分两刀提交

## 三、已排刀单（已逐条对源码复核）

### W1

| 刀 | 目标 | 文件 | 风险 | 验收 | 条目 | 提交 |
|---|---|---|---|---|---|---|
| W1-01 | plot 多序列调色板：genui 令牌桥补齐 8 个 --dsw-static-* | frontend/src/genui/adapter/dswTokens.css；scripts/sync-dsh-genui.mjs（加令牌审计）；新增 vitest | 只动适配层与同步脚本，vendor 不改；值照上游 standalone-theme.ts | 桥声明覆盖 vendor 内全部不带回退值的 --dsw-* 读取；审计脚本对人为删除一处声明必须变红 | `FE4-01` | `a8b9ea2c` |
| W1-02 | 生图链三个死参数与两条不可达分支 | internal/app/image_handler.go（clientOverride / backendOverride / saveDir、generateFreeImageProvenanced 包装）；相关过期注释；imagehub_binding_ledger_test.go | 低；sourceBoard 恒为 imagegen 保留，台账登记行为不变 | 图像相关 go test 绿；生成回执字段金样不变 | `AP6-02` | `be30433a` |
| W1-03 | 播放诊断 tap 默认关 | frontend/public/voice-worklets/sinkProcessor.js；voice/runtime/useVoiceChatV2.ts；voice/worklets.test.ts | 语音发版门：装机前须真麦烟测；默认路径少一条/秒 postMessage 与每 500ms 一次磁盘写 | worklet 默认 tapOn=false；?voicediag=1 时才生成 tap 文件名；相关 vitest 绿 | `FE11-04` | `93184345` |
| W1-04 | 追认按钮对逐条确认类条目如实标注 | frontend/src/gaea/components/DeniedActionsDock.tsx 及测试 | 纯界面诚实化，不改后端口径 | 逐条确认类条目的按钮文案为「确认并移除」并带说明；不置灰——重放审批卡是清掉这类条目的唯一通道；其余条目照旧 | `GA4-03` | `78fdf467` |
| W1-05 | 删办公设置写通道的 12 个死绑定 | internal/app/gaea_ui_extra.go；scripts/gen_bindings 登记表；bindings_office.go（再生）；前端 bindingNames / mappings / legacyBindings / mock / bindingSignatures / spaceBindings；types/settings.ts、types/updater.ts、bridge/model.ts | 绑定面 668→656，绑定漂移闸与 mock 签名锁须同批；SettingsView.Providers 有读取方（OfficePanel.tsx:124）保留 | TestBindingsCompleteness、check-bindings-drift、knip、tsc、设置页 vitest 全绿 | `AP1-01` `AP4-05` | `887b21dc` |
| W1-06 | 旧星图残留：节点层、atlasTypes / atlasConfig、atlas.css 死样式 | frontend/src/gaea/components/memoryhub/MemoryAtlasStage.tsx、atlasTypes.ts、atlasConfig.ts、atlas.css；voice/components/VoiceMemoryBrainLayer.tsx | 语音脑球的视觉回归——须在真实软件里看一眼 | css-dead 复扫 atlas.css 零引用类清零；指针事件不再对空数组做命中测试；tsc / vitest 绿 | `FE3-01` | `07473621` |
| W1-07 | 小说退役残留：project 包死面 + scene / snapshot / style 整包 + types 死符号 | internal/project/{project_stores,plan_store,finalize_store,story_spine_store}.go 等；internal/scene、internal/snapshot、internal/style；internal/types（12 个文件整删，另 3 个只留落盘形状） | 编译器兜底；internal/style 整包零引用同批处理 | go build ./... / go vet / go test 绿；go-deppkgs 复扫无零使用方包 | `SC1-02` `SC1-03` | `21078ae2` |
| W1-08 | core/modes.go 与三个死类型；maturecraft 四个写作区段 | internal/core/modes.go、types.go；internal/maturecraft/maturecraft.go | ListSkills 绑定有活调用方，internal/skill 包保留 | 两包 go test 绿；包头注释同步 | `SC1-08` `SC1-09` | `7cbcb1da / 078d53ed` |

### W2

| 刀 | 目标 | 文件 | 风险 | 验收 | 条目 | 提交 |
|---|---|---|---|---|---|---|
| W2-01 | 角色保存后台台词语音重生成从不触发 | internal/app/characterlib_handler.go；voice_line_audio_test.go | 唤醒一条一直休眠的行为：改台词 / 音色 / 性别后后台合成一次（合成走桩的接线用例钉住） | 新建不重生成；只改名不重生成；改台词按新键重生成并落盘 | `AP6-04` | `60eced84` |
| W2-02 | 检索入口 5 个零调用绑定壳 | internal/app/gaea_summarize.go（整删）、gaea_file_index.go、gaea_semantic_search.go、gaea_workspace_search.go；前端两树映射 / 接口 / mock | low；semantic_search 工具与测试直接走实现函数；索引自动维护不变 | 绑定面 656→651；漂移闸一致；mock UnifiedSearch 样例不变 | `AP4-08` | `ec3b29bd` |
| W2-03a | 文学树 8 个零调用绑定退役 | internal/app/wenxue_chat.go、wenxue_workspace.go；文学树映射 / 接口 / 认领 / mock | low；WenxuePinMaterial 降为未导出（建书自动固定仍调）；Commands / SlashArgs 经共享 Composer 注入是活的，保留 | 绑定面 651→643；tsc / 漂移闸绿 | `AP5-08` | `2c0bfbc7` |
| W2-04 | provider 多后端时代的死件 | internal/gaea/provider/retry.go（整删）、provider.go | low；注册表里生产只剩 bridge 一个 kind | go build / vet / provider 包测试绿；6 文件 +6 / −918 | `GA7-06` | `a2fabab2` |
| W2-05 | TCCA 只写不读的整链：指标账本、Fork、明细环、会话状态与编辑观察者 | internal/gaea/context/{metrics,fork,store_file}.go（整删）、flow.go、manager.go；cache/runtime.go；agent/{agent,agent_config,tool_dispatch,execute_one}.go；boot/boot.go | 中：动的是上下文内核与派发器；L2 两种格式逐字节金样先行，删前删后一致 | internal/gaea/... 全树测试绿；三处反向变异均逮住；18 文件 +75 / −1653 | `GA10-03` | `4a8ba1cb` |
| W2-06 | 文学树 33 个零引用文件（旧 Composer 整条依赖链） | frontend/src/wenxue/{components/composer,hooks,components,lib} 下 33 个文件 + ComposerAttachmentBar.uploads.test.tsx | low；29 个全仓零 import，其余 4 个只被这批死件自己引用 | 从两个真实入口重算可达性复核；tsc / knip / vitest（30 文件 216 例）绿；34 文件 −3024 | `FE10-05` | `36a112cc` |
| W2-07 | 死绑定守卫的盲区（文学树三份名单副本喂出来的假命中） | scripts/check-bindings-drift.ps1 | low；只动守卫，不删绑定 | 修前报 StrataModelStop 假复活、在册死 0；修后在册死 10 名且无清册提示；反向两处（去一条登记→红；塞一个活名→请清册） | `FE1-01` | `d8a88c8f` |
| W2-08 | 办公树 7 个零挂载孤儿文件 + d3-force 直依赖 | components/{ChatPanel,RelationGraph,SkillModal}、gaea/lib/workspaceExtension.ts、utils/{bookSearchHistory,text}.ts 及测试；package.json、pnpm-lock.yaml、eslint.config.js、utils/theme.ts、gaea/lib/sidebarRegistry.ts、test/logicEnvFiles.ts | low；components/ChatPanel.tsx 与在用的 settings/ChatPanel.tsx 同名，别误判 | tsc / eslint 全量 / knip / frontend-e-check / vitest（34 文件 239 例）/ vite 构建绿；pnpm install --frozen-lockfile 过；20 文件 −2254 | `FE11-07` `FE5-16` | `92c64f18` |
| W2-09 | 内核零调用符号批：九个单元点名的死函数、死导出与未接线层 | internal/gaea/proc/{session,headtail,priority_windows}.go、internal/gaea/textsim/（整包）、internal/office/aliases.go 整删；agent、tool/builtin、computer、command、attachment、strutil、telemetry、workcost 各删若干符号 | low；逐个全仓查过消费方；测试改调实现，不删用例 | go build / vet / golangci 绿；受影响包测试绿；41 文件 +84 / −999 | `GA1-12` `GA3-15` `GA2-15` `GA9-19` `GA10-07` `GA10-08` `GA10-18` `GA5-16` `OF1-13` | `75ff5819` |
| W2-10 | 检索与记忆包的死导出：semantic 四个方法、db.WithTransaction、StatusLabel、包级 FormatHits | internal/gaea/semantic、db、feedback、sessionquery | low | 四包测试绿；5 文件 +3 / −144 | `GA6-06` | `7a7fea2f` |
| W2-11 | stdio MCP 服务器连上即死（审计条目之外的真缺陷）+ 死入口 StartAll 删除 | internal/gaea/plugin/{catalog,plugin}.go、plugin_test.go | 中：动的是插件宿主的启动路径。进程 / 连接的寿命绑父 ctx，只有握手与目录拉取用启动超时 | 回归测试 TestStartAvailableStdioSurvivesStartup（启动返回后持续调工具 2 秒）；把寿命绑回超时 ctx 即红；TestStdioEndToEnd -count=12 绿；4 文件 +72 / −172 | `GA4-12` | `29e509a0` |
| W2-12 | 任务调度器纯死码：三个退役 Kind 常量、只建不用的全局信号量、预留字段、遮蔽内建的 min | internal/gaea/tasks/tasks.go、internal/app/gaea_tasks.go 与五个测试文件 | low；不改行为 | tasks 包全量测试、app 包任务相关七个用例绿；7 文件 +58 / −65 | `GA4-14` | `3b0987a1` |
| W2-13 | 拆文件遗留的孤儿注释归位；Controller.Submit 零调用删除 | internal/gaea/control（六个文件，controller_submit.go 改名 controller_slash.go）、sandbox、config/config.go、skill/skill.go | low；纯注释 + 删一个无调用方的方法 | control / sandbox / config / skill 四包测试绿；11 文件 +29 / −80 | `GA4-19` | `1411dec4` |
| W2-14 | guardian 评审证据包的上下文分源恒为空：删 ctxFrags 通路与 T6 碎片契约 | internal/gaea/guardian/{evidence,review}.go；internal/gaea/context/fragment.go 与测试（整删）；config/config.go 注释 | 中：授权评审器。生产路径逐字节不变；顺带修参数回放截断切出半个 UTF-8 字符 | guardian / context / control / config 四包测试绿；新用例五个变异全逮住；6 文件 +110 / −394 | `GA10-13` | `34bc4142` |
| W2-15a | 成批补注释留下的重复行与错位注释 | internal/app/gaea_handler.go、internal/chat/store.go | 纯注释；审计点名的七处里五处已随 W1 的刀删除 | chat 包测试绿；2 文件 +3 / −4 | `AP4-16` `SC1-20` | `3d062c3a` |
| W2-15b | 统一搜索的 tuwen 过滤是空转——删除，改成把路径契约钉在用例上 | internal/app/wenxue_privacy.go、gaea_unified_search.go 与三个测试文件 | 统一检索输出逐字节不变；隐私相关，遗留转 D14 | app 包整包 golangci 0 issues；TestWorkspaceSearchHits / WenxuePrivacy* / UnifiedSearch* 绿；Scan 改绝对路径的变异被逮住；5 文件 +22 / −79 | `AP5-17` | `5207bbc5` |
| W2-15c | 未绑定的死方法：轻语引擎选择器、旧 TTS 桩；摘除名单 54 个僵尸名 | internal/app/whisper_handler.go、tts_handler.go、chat_search_adapter.go、local_engine_proc.go 与测试；internal/whisper/orchestrator.go；scripts/gen_bindings/main.go 与重出的 bindings_completeness_test.go | WhisperGetState 返回少一个恒为空串的 engineID 键（前端无读取方）；绑定面 643 不变 | app / whisper / gen_bindings 三处 vet 与 lint 0 issues；whisper 全树测试绿；app 包六组用例绿；11 文件 +58 / −328 | `AP2-12` | `908b0f45` |
| W2-15d | voice 根包只剩一个活函数——情绪参数预设表下沉 tts，根包删除 | internal/tts/emotion_params.go（新）；internal/voice 根包五个文件整删、一个测试搬进 tts；internal/app/tts_handler.go | GaeaTTSVoiceParams 输出不变；语音管线未动 | tts、voice/native、voice/realtime 测试绿；app 与 tts 包 lint 0 issues；8 文件 +61 / −474 | `AI1-11` | `dbcda565` |
| W2-16a | window.go.app.App 手写类型面砍到 5 个在用名；文学树两份零导入签名清单与三个死导出删除 | frontend/src/types/wails.d.ts、types/index.ts（整删）；wenxue/lib/bindingSignatures.ts 与 wenxue/lib/mock/bindingSignatures.ts（整删）；wenxue 的 taskActivity / deliverables/shared / DrawerHeader；scripts/check-bindings-drift.ps1 | low；类型与死文件，无运行时变化 | tsc / eslint / knip 绿；vitest 142 例绿；check-bindings-drift、frontend-e-check、check-docs 绿；8 文件 +27 / −1779 | `FE1-06` `FE1-07` `FE10-19` | `12b4dc30` |
| W2-16b | sync-dsh-genui 五处陈旧指路；两棵树五处零散死码与过期断言 | scripts/sync-dsh-genui.mjs；两棵树的 Transcript.tsx / SubagentThread.tsx / Sidebar.tsx 与三个测试文件 | low；行为不变 | node --check / check-docs 绿；tsc / eslint 绿；vitest 10 文件 153 例绿；共 10 文件 +49 / −69 | `FE4-16` `FE2-20` | `82821e29 / 03fa7cb2` |
| W2-16c | 主题 effect 里 21 个全仓零引用的 CSS 变量停写；ThemeTokens 去掉 7 个再无读取方的字段 | frontend/src/App.tsx、theme/tokens.ts、gaea/appearance/architecture.test.ts | low；每次切主题少 21 次 setProperty，界面不变 | tsc / eslint / knip 绿；vitest theme / appearance / appStore 五个文件 123 例绿；3 文件 +5 / −40 | `FE5-12` | `3e37a23d` |
| W2-16d | hook 返回值里无人消费的部分清掉；办公侧栏会话表不再截到前 10 条 | gaea/hooks/useSessionManager.ts 与测试、useSidebar.ts、useBridgeWatch.ts、app/useSessionHandlers.ts；wenxue 的同名三个文件与 hooks/useSessionManager.ts | 中低：含一处行为修复（侧栏会话表不再截断）；useBridgeWatch 断连不再触发根组件重渲染 | tsc / eslint / knip 绿；vitest 11 文件 105 例绿；两处变异（恢复截断、去掉删除后的乐观更新）被逮住；9 文件 +53 / −97 | `FE5-16` | `825ae9de` |
| W2-16e | 模型中心统计抽屉死插销与不可达分区值清掉；useEngineState 不再收 category | pages/ModelCenterPage.tsx、modelcenter 的 context / useModelCenterBundle / utils / ModelSettingsProvider / StatsSection、hooks/useStatsState.ts、hooks/useEngineState.ts、events.ts、RuntimePage.tsx 与五个测试文件 | low；调用统计轮询固定 30s，延迟刷新不再随切分区重排。遗留 D15 | tsc / eslint / knip / frontend-e-check 绿；vitest 27 文件 200 例绿；延迟刷新三处变异被逮住；14 文件 +95 / −149 | `FE6-18` | `3602c9f6` |
| W2-16f | 配对码输入框上没接线的「重新校验」按钮撤掉，提示写明输入后自动校验 | pages/WeixinPage.tsx 与测试 | low；可见变化 = 少一个从来没起过作用的按钮、提示多一句说明 | 新用例改前红改后绿；WeixinPage 19 例绿；tsc / eslint 绿；2 文件 +24 / −2 | `FE6-11` | `4f307681` |
| W2-17a | 文学侧栏样式表 22 个零引用类与三处同名死规则删除 | wenxue-sidebar / wenxue-ui / wenxue-lingxi-skin / wenxue-conversation.css；gaea 的 office-sidebar / office-lingxi-skin / office-conversation.css 各一条 | low；删的全是零引用规则 | 规则级对账：只少了点到死类的选择器；vitest CSS 相关 131 例绿；npm run build 过；7 文件 +2 / −581 | `FE10-15` | `07fae365` |
| W2-17b | 三个库页样式表里 6 个零引用类删除 | components/imagegen/imagegen.css、pages/cost-database.css、pages/proposal-library.css | low | 规则级对账过；vitest CSS 相关 131 例绿；npm run build 过；3 文件 −69 | `FE7-20` | `47328723` |
| W2-17c | 语音台上一版界面的 3 个死类删除（两份样式表各一份） | voice/voiceV2.css、chat-signal-redesign.css | low；@keyframes vc2-bar-pulse 连带删，全仓再无引用 | 规则级对账过；vitest CSS 相关 131 例绿；npm run build 过；2 文件 −95 | `FE11-15` | `7cb5ef49` |
| W2-17d | 聊天页三代皮肤里的上一版语音台与欢迎框装饰规则删除 | chat-workspace.css、chat-board.css、chat-signal-redesign.css | low；删的 68 个类整词零引用，7 + 2 个 @keyframes 连带删 | 规则级对账过；vitest ChatPage / components/chat 14 文件 118 例绿；npm run build 过；3 文件 +10 / −1778 | `FE5-11` `FE6-08` | `76f875d5` |
| W2-17e | 进度计划样式表 13 个退役界面的死类删除（主表与斑马层各一份） | schedule/schedule.css、schedule/sched-zebra.css、sched-zebra.css.test.ts | low；删了一条把死类钉成契约的断言 | 规则级对账过；vitest schedule 86 文件 1203 例绿；npm run build 过；3 文件 +2 / −163 | `FE9-10` | `dd7d9ccf` |
| W2-17f | 众神殿样式表 87 个旧版界面的死类删除 | pages/pantheon.css | low；重复选择器合并与拆文件转 W3 / W4 | 规则级严格对账：1739 条原样保留 + 5 条摘选择器 + 227 条整删，无误删无新增；89 条注释没丢；vitest PantheonPage 86 例绿；npm run build 过；1 文件 +114 / −1772 | `FE8-13` | `3224bff9` |
| W2-17g | 同步脚本只拷用得上的上游样式并生成 vendorStyles.ts；三份死样式出 vendor | scripts/sync-dsh-context.mjs；contextui/vendor/UPSTREAM.json、vendorStyles.ts、README.md；vendor 下的 contextPanel / jump / settings.css 删除 | low；vendor 是只读区，改动全经同步脚本，重跑无新增变化 | tsc -p tsconfig.contextui.json、tsc -b、eslint 绿；vitest contextui 44 例绿；npm run build、frontend-e-check、check-docs 绿；7 文件 +123 / −399 | `FE4-09` | `746f349e` |
| W2-17h | 11 份样式表里规则之间的连续空行折叠（纯空白） | wenxue 五份、gaea 两份、chat-board、pantheon、character-detail、changesdiff-tok | 无；只动节点间空白 | 规则级对账 11 份全过；vitest CSS 相关 196 例绿；npm run build 过；11 文件 −981 |  | `c0f014e4` |

### W3

| 刀 | 目标 | 文件 | 风险 | 验收 | 条目 | 提交 |
|---|---|---|---|---|---|---|
| W3-01 | 引擎可路由谓词五处手抄抽单源 engineRoutable | internal/app/model_router.go、chat_engine_preflight.go、wenxue_engine_preflight.go、model_router_test.go | 低中：离线过滤藏在谓词里，改一处即全局生效（此前漏改预检那处 = 离线模式聊天仍走云端的隐私回归） | 契约测试六例 + 挖离线子句变异被逮；app 包相关测试组绿；golangci 0 issues；4 文件 +39 / −11 | `AP1-03` | `faf45675` |
| W3-02 | assistants.json 改原子写；坏档先隔离备份再报错 | internal/assistant/manager.go、manager_test.go | 低；写中断电不再留半个文件，坏档不再被静默覆盖成空表 | 坏档用例（隔离 + save 后备份不被动）；assistant 包全量绿；golangci 0 issues；2 文件 +51 / −1 | `SC1-05` | `d7d0e891` |
| W3-03 | MPP 字节原语越界返零；ParseMpp 入口 recover | internal/schedule/mpp.go、mpp_rows.go、mpp_test.go | 低；恶意/损坏 .mpp 不再以 Go panic 原文抛给用户 | 原语越界用例 + 2013+ 布局短行合成用例；拆 mppI16 边界的变异 panic 红；schedule 全包绿；golangci 0 issues；3 文件 +121 / −6 | `SC1-06` | `c0d72b08` |
| W3-04 | Resource.MaxUnits 改指针三态——显式 0 不再被保存抹成缺省 1 | internal/schedule/types.go、ops.go、project.go、mpp.go 与四个测试文件 | 低；确定性丢用户输入修复；前端零改动（?? 1 读数不变） | 往返测试钉 maxUnits:0 落键；指针改回裸值编译期即红；schedule 全包绿；golangci 0 issues；8 文件 +68 / −16 | `SC1-07` | `e96dd337` |
| W3-05 | sidebarhost 路径判定收口 wspath 单源——目录联接逃逸的围栏口子顺带堵上 | internal/gaea/sidebarhost/{paths,ops,fs,archive,git,host,subagents}.go、workspace_fence_test.go | 中低：动的是 fail-closed 围栏本体；审计推断的口子属实并有真实联接用例（mklink /J）钉住 | 联接逃逸用例改后拒；archive 缺失路径的 fs-error 契约用例绿；sidebarhost 全包绿；golangci 0 issues；8 文件 +58 / −70 | `GA9-03` | `7035c30e` |
| W3-06 | GenUI 必填表改由 vendor schema 生成（27→56 型）；chart 改 data/series 至少其一；type 白名单正则补数字 | scripts/sync-dsh-genui.mjs；internal/gaea/genui/{limits,validate,examples,limits_sync_test,validate_test}.go；frontend/src/genui/vendor.meta.json | 中低：校验器行为变化（30 个类型的缺必填现在会被拦）——这是修复本意，模型会收到带示例的报错 | 逐 type 对账测试 + 行为钉子（series-only 过 / 全缺拦 / image 缺 src 拦）；双向变异被逮；生成物 gofmt-clean；genui 全包绿；golangci 0 issues；7 文件 +254 / −42 | `GA8-04` `GA8-08` | `2650b153` |

### W1 里等拍板的条目

| 条目 | 级 | 量 | 目标 | 文件:行 | 拍板 |
|---|---|---|---|---|---|
| `AI1-03` | P1 | S | 微信抓包窗口常驻：bot_token 明文落盘 | internal/channels/weixin/capture.go:78-80 | D9 |
| `AP1-07` | P2 | S | 诊断口 18123 无开关常驻生产二进制 | internal/app/app.go:668-738 |  |
| `AP3-16` | P2 | M | 造价退役后残留：行类表头、兼容参数、B 码检查 | internal/app/gaea_cost_library_export.go:309 |  |
| `AP4-02` | P1 | M | DAG 流水线整域已无生产入口，注释仍称运行面保留 | internal/app/gaea_handler.go:988-990 | D1 |
| `AP4-03` | P1 | M | 持久任务调度器取消/重试/输出四绑定无任何调用方 | internal/app/gaea_tasks.go:141-142 | D2 |
| `AP5-09` | P1 | M | PIN 锁只门禁书单名，读口与图册不查 | internal/app/wenxue_privacy.go:64-71 | D10 |
| `AP6-05` | P1 | M | 7 个零引用角色库绑定全挂在当前小说项目 | internal/app/characterlib_handler.go:170-588 | D3 |
| `FE2-01` | P1 | M | DagPanel 与 AgentTree 零挂载成孤儿组件 | frontend/src/gaea/components/DagPanel.tsx:60-658 | D1 |
| `FE2-02` | P1 | M | PptxEditPanel 被摘挂，PPT 编辑入口断线 | frontend/src/gaea/components/PptxOutline.tsx:43-44 | D4 |
| `FE3-07` | P2 | S | 工具页静态兜底清单过期且不标注 | frontend/src/gaea/components/capabilities/ToolsSection.tsx:395-422 |  |
| `FE6-06` | P1 | M | 角色库常驻小说项目横幅与死分支 | frontend/src/pages/CharacterLibraryPage.tsx:341-343 | D3 |
| `FE7-03` | P1 | M | 角色库「小说项目」分支在办公侧恒为死枝 | frontend/src/components/characterlib/CharacterCard.tsx:171-180 | D3 |
| `FE7-16` | P2 | S | 内置角色「隐藏」是单向门，没有恢复入口 | frontend/src/components/characterlib/CharacterCard.tsx:191-194 |  |
| `FE9-12` | P2 | S | 功能区占位与名不副实按钮（日历/按纸张/说明） | frontend/src/pages/SchedulePage.tsx:1246,1354,1467-1472 |  |
| `FE11-13` | P2 | S | AI 伴侣「性别」单选只写不读 | frontend/src/components/settings/ChatPanel.tsx:91-92 |  |
| `GA1-09` | P1 | M | task 8 个退役参数拖着约 250 行死分支 | internal/gaea/agent/task.go:460-465 | D1 |
| `GA2-14` | P2 | S | play 空间标签零工具，分类塌成 work/shared | internal/gaea/tool/builtin/spacetags.go:121-173 |  |
| `GA4-13` | P2 | S | /compact 是空操作却回「compacted」 | internal/gaea/control/controller_submit.go:77-98 |  |
| `GA6-03` | P1 | L | 47 段迁移里 16 段只建或改零引用表，新装也全量回放 | internal/gaea/db/database.go:126-153 | D12 |
| `GA7-12` | P2 | S | .mcp.json与项目gaea.toml合并桌面端走不到 | internal/gaea/config/config.go:1199-1203 |  |
| `GA10-01` | P1 | M | dag 域整链死：包、绑定、DagPanel 均无入口 | internal/gaea/dag/dag.go:1-3 | D1 |
| `OF1-18` | P2 | S | OCR 引擎链脚手架只剩一个引擎 | internal/docmd/ocr.go:388-390 |  |
| `PN1-14` | P2 | S | 只读口径五处并存，ReadOnly 字段零消费 | internal/pantheon/manager.go:437-441 |  |
| `SC1-10` | P1 | M | 角色库↔小说项目桥接层前端已无调用 | internal/characterlib/store.go:645-693 | D3 |
| `WH1-08` | P2 | S | HabitsRepo 与 user_habits 表成孤儿 | internal/whisper/db/repos/habits.go:20-168 |  |
| `WH1-15` | P2 | S | 追踪页「命中」恒为 0：L3/L5 字段生产侧从不写入 | frontend/src/components/WhisperTracePanel.tsx:120 |  |

### W1 里已免拍板但还没排进刀的条目

- `AI1-15` OAuth 登录 URL 与提示打到进程 stdout
- `AP2-10` Strata 退役档位分支残留，冷启动门恒假
- `FE1-16` spaceBindings 有 27 行孤儿注释
- `FE2-16` 工作台样式残留退役工具面板 4 个死类
- `FE3-16` 记忆词典 32 个词条零引用
- `FE4-14` LF 钉子指向已删除的 genui/limits.ts
- `FE5-09` AppAPI 82 法里 60 法的 Go 绑定已不存在
- `FE5-10` index.css 约 180 行死样式含悬空选择器组
- `FE9-13` 状态栏右键菜单是僵尸界面：两项永久禁用
- `FE9-18` api.ts 过渡强转接口残留，绕过 bridge 类型
- `FE10-16` DocxPreview 只读门控后留下约 500 行死编辑链
- `FE11-10` 语音健康卡「语音识别」恒显示失败：V1 残留
- `GA5-15` 退役兜底残留：4 个零调用死符号
- `GA6-07` 注释把 _feedback 画在记忆根下，与红线前提相反
- `GA7-09` 残留已退役的voice_chat_llm与Realtime键
- `GA7-18` 退役功能注释残留：CodeGraph/LSP与悬空注释
- `GA8-09` genui 注释指向已删文件，真相源说法自相矛盾

## 四、W2–W5 候选（进波前逐条复核；✓ = 已对源码复核）

只列 P1。P2 / P3 在各单元 JSON 里，进波时随 P1 一并过筛。

### W2（P1 11 条）

| 条目 | 决策 | 量 | 目标 | 文件:行 | 复核 |
|---|---|---|---|---|---|
| `AP1-02` | 免拍板 | S | 引擎模型目录清空分支从不生效 | internal/app/managed_engine_catalog.go:119-144 | ✓ 已修 `a2736a64` |
| `AP4-08` | 免拍板 | S | 检索入口 5 个零引用绑定，GaeaSummarizeFile 整条链已死 | internal/app/gaea_summarize.go:25,48 | ✓ 已修 `ec3b29bd` |
| `AP5-08` | 免拍板 | M | 10 个零引用文学绑定可退役（3 件与办公同死） | internal/app/wenxue_workspace.go:1265-1708 | ✓ 已修 `2c0bfbc7` |
| `AP6-04` | 免拍板 | S | CharacterSave 台词重生成分支恒不触发 | internal/app/characterlib_handler.go:121-136 | ✓ 已修 `60eced84` |
| `FE1-01` | 免拍板 | S | 死绑定守卫被文学树名单喂饱，182 名零检出 | scripts/check-bindings-drift.ps1:103-105 | ✓ 已修 `d8a88c8f` |
| `FE1-02` | 需拍板 | M | 认领面 49 个零调用绑定无守卫，按空间成族 | frontend/src/gaea/lib/bridge/model.ts:16-18 | 待拍板  |
| `FE10-05` | 免拍板 | S | 文学树 33 个零引用文件共 3019 行 | frontend/src/wenxue/components/composer/ComposerToolbar.tsx:1-240 | ✓ 已修 `36a112cc` |
| `GA7-06` | 免拍板 | S | provider包多后端时代死件约330行零调用 | internal/gaea/provider/retry.go:1-3 | ✓ 已修 `a2fabab2` |
| `GA10-03` | 免拍板 | M | TCCA 内核半数仅测试在养，注释称控制器在用 | internal/gaea/cache/runtime.go:282-283 | ✓ 已修 `4a8ba1cb` |
| `SC1-04` | 免拍板 | S | internal/style 整包零使用方（已核实） | internal/style/profile.go:49-65 | ✓ 已修 `21078ae2` |
| `WH1-04` | 需拍板 | M | 桌面 Agent 子系统 13 文件整块未接线 | internal/whisper/agent_loop_runner.go:17, 57-60 | 待拍板  |

### W3（P1 46 条）

| 条目 | 决策 | 量 | 目标 | 文件:行 | 复核 |
|---|---|---|---|---|---|
| `AI1-02` | 免拍板 | M | 引擎思考缺省策略四散，流式漏斗漏 Qwen4 | internal/ai/client_stream.go:55-56 | 进波前复核 |
| `AP1-03` | 免拍板 | S | 引擎可路由谓词手抄 4 份 | internal/app/model_router.go:27,34,50-55 | ✓ 已修 `faf45675` |
| `AP1-04` | 免拍板 | M | feature 键枚举手抄 7 份 | internal/app/feature_model_handler.go:19-68 | 进波前复核 |
| `AP1-05` | 需拍板 | M | 模型条目 7 种形态、能力判定 4 套口径 | internal/app/gaea_herdsman_health.go:30-37 | 待拍板  |
| `AP2-04` | 需拍板 | L | 五个引擎启停四套写法，抽托管进程骨架 | internal/app/qwen35_proc.go:255-408 | 待拍板  |
| `AP2-05` | 免拍板 | M | 流式直通循环与 answeredBy 在两文件各一份 | internal/app/whisper_handler.go:477-550 | 进波前复核 |
| `AP4-07` | 需拍板 | L | 同一进程两套 git 命令封装：gaea_git.go 与 sidebarhost | internal/app/gaea_git.go:766,773 | 待拍板  |
| `AP6-01` | 免拍板 | S | xlsx 重算收尾两份口径，两类重算失败被静默 | internal/app/gaea_xlsx_edit.go:439-453 | ✓ 已修 `b9f513fe` |
| `FE1-03` | 免拍板 | L | 兼容代理与 bridge 代理双入口并存 | frontend/src/gaea/lib/bridge/http.ts:53-54 | ✓ 已修 `9e15a8da` |
| `FE2-05` | 免拍板 | M | 预览弹窗是 FilePreview 的漂移副本 | frontend/src/gaea/components/FilePreviewModal.tsx:27-31 | 进波前复核 |
| `FE3-02` | 免拍板 | M | 工具面板五份手写分类表并存且已漂移 | frontend/src/gaea/components/capabilities/ToolsSection.tsx:27-223 | 进波前复核 |
| `FE4-02` | 免拍板 | M | primitives 替身两套实现，空实现仍在服役 | frontend/src/gaea/contextui/shim/primitives.tsx:353-355 | 进波前复核 |
| `FE5-06` | 免拍板 | M | 办公令牌两处定义，525 个 !important 抢层叠 | frontend/src/gaea/appearance/components.css:39-41 | 进波前复核 |
| `FE6-05` | 免拍板 | M | 同一份趋势数据两套 SVG 图表实现 | frontend/src/pages/RuntimePage.tsx:255-257 | 进波前复核 |
| `FE6-07` | 免拍板 | L | 对话页 CSS 三层叠写，40 个选择器写三遍 | frontend/src/chat-workspace.css:667-669 | 进波前复核 |
| `FE7-04` | 需拍板 | M | 「重新生成」入口绕过门禁并丢角色参考 | frontend/src/hooks/useImageGenQueue.ts:256-275 | 待拍板  |
| `FE8-02` | 免拍板 | S | 直播事件缺 CallRef，Attempt 封口失效 | frontend/src/pages/PantheonPage.tsx:437-540 | ✓ 已修 `6adbce88` |
| `FE9-07` | 免拍板 | S | CPM 入参五种写法，AOA 与 what-if 口径漂移 | frontend/src/schedule/whatif.ts:41-67 | ✓ 已修 `4c64a3df` |
| `FE10-12` | 免拍板 | M | 角色与设定两中枢复制粘贴同一套文档中枢骨架 | frontend/src/wenxue/components/WenxueCharacterHub.tsx:234-1023 | 进波前复核 |
| `GA1-07` | 免拍板 | M | 子代理运行三套类型定义，meta 写模板手抄 6 处 | internal/gaea/agent/subagent_store.go:478-530 | 进波前复核 |
| `GA2-03` | 需拍板 | M | 写路径闸四层并行口径，空根 fail 方向相反 | internal/gaea/tool/builtin/confine.go:62-91 | 待拍板  |
| `GA2-05` | 免拍板 | M | 失败两套出口：40 处失败信封走 result | internal/gaea/tool/envelope.go:66-77 | 进波前复核 |
| `GA3-04` | 免拍板 | M | Python 出图样板三份+crosslink 退化副本 | internal/gaea/tool/builtin/site_plan.go:488-543 | 进波前复核 |
| `GA3-06` | 免拍板 | M | SSRF 守卫拨号段四份且已漂移 | internal/gaea/tool/builtin/webfetch.go:113-146 | ✓ 已修 `6137f7dd` |
| `GA4-06` | 免拍板 | M | 会话放行判定写三遍，hardAsk 名单四处维护 | internal/gaea/control/controller_approval.go:270,567,585 | 进波前复核 |
| `GA4-08` | 需拍板 | M | bash 命令分类三张表：闸门用最粗的，两张是死码 | internal/gaea/permission/bash_readonly.go:40-48 | 待拍板  |
| `GA4-10` | 需拍板 | M | 技能发现四套根目录规则，frontmatter 解析三份 | internal/skill/skill.go:33-50,121 | 待拍板  |
| `GA5-02` | 免拍板 | M | 工料机落库决策三份拷贝，兜底已漂移 | internal/gaea/workcost/importstage.go:1310-1512 | 进波前复核 |
| `GA5-08` | 需拍板 | M | 三类行「没给字段」兜底互相矛盾 | internal/gaea/workcost/importstage.go:415-721 | 待拍板  |
| `GA7-02` | 需拍板 | M | 同包两个Save两种渲染器写同一份config.toml | internal/gaea/config/save.go:19-29 | 待拍板  |
| `GA7-05` | 免拍板 | L | internal/config一个键登记五处，已漂移出坏键 | internal/config/config_load.go:294-296 | 进波前复核 |
| `GA8-02` | 免拍板 | M | 事件日志 payload 结构手抄五份，无共享契约 | internal/gaea/contextview/fold.go:1354-1356 | 进波前复核 |
| `GA8-03` | 免拍板 | M | 方案库派生索引靠五个写入口手工同步 | internal/gaea/proposal/proposal.go:373-379 | 进波前复核 |
| `GA8-04` | 免拍板 | S | GenUI 必填字段手抄 vendor，已漂移三处 | internal/gaea/genui/validate.go:349-370 | ✓ 已修 `2650b153` |
| `GA9-02` | 需拍板 | M | git 九个方法绕过会话工作区围栏 | internal/gaea/sidebarhost/git.go:68,168,209,483,556 | 待拍板  |
| `GA9-03` | 免拍板 | S | 路径包含与 realpath 绕开 wspath 单源 | internal/gaea/sidebarhost/paths.go:50-88,128-146 | ✓ 已修 `7035c30e` |
| `GA9-04` | 免拍板 | M | 排除 glob 引擎与噪声目录表各写第二份 | internal/gaea/sidebarhost/exclude.go:51-190 | 进波前复核 |
| `GA9-05` | 需拍板 | M | 文本编码探测与回写两套，同文件两种判定 | internal/gaea/sidebarhost/textenc.go:48-71,239-335 | 待拍板  |
| `GA10-02` | 需拍板 | M | 后端 i18n 词典恒英文，83% 字段是 CLI 残留 | internal/gaea/i18n/i18n.go:186-188 | 待拍板  |
| `OF1-02` | 免拍板 | M | docmd 外呼进程四种写法，超时与树杀不一 | internal/docmd/ocr.go:343-345 | 进波前复核 |
| `OF1-05` | 免拍板 | M | opCells 与 opHandlers 平行维护写入范围 | internal/office/xlsxedit/xlsxedit.go:324-339 | 进波前复核 |
| `OF1-06` | 需拍板 | M | docx→Markdown 三条路由各写一套回退阶梯 | internal/docmd/wps.go:578-580 | 待拍板  |
| `PN1-06` | 免拍板 | M | CLI 席输出流三套识别器各认一遍事件形状 | internal/pantheon/runner.go:359-851 | 进波前复核 |
| `SC1-05` | 免拍板 | S | 助手配置非原子写，坏档后回落空表再覆盖 | internal/assistant/manager.go:277-280 | ✓ 已修 `d7d0e891` |
| `SC1-06` | 免拍板 | S | MPP 解析越界读 panic，字节原语无边界检查 | internal/schedule/mpp.go:258-284 | ✓ 已修 `c0d72b08` |
| `SC1-07` | 免拍板 | S | MaxUnits=0 每次保存被抹成缺省 1 | internal/schedule/types.go:121 | ✓ 已修 `e96dd337` |

### W4（P1 96 条）

| 条目 | 决策 | 量 | 目标 | 文件:行 | 复核 |
|---|---|---|---|---|---|
| `AP2-02` | 免拍板 | L | whisper 核心函数 472 行，文件混装 | internal/app/whisper_handler.go:216-687 | 进波前复核 |
| `AP2-03` | 免拍板 | L | 流式主函数 275 行，事件帧手写 31 处 | internal/app/chat_service.go:716-990 | 进波前复核 |
| `AP2-06` | 需拍板 | M | length 截断与无 DONE 断流都当正常完成 | internal/app/chat_service.go:849-853 | 待拍板  |
| `AP2-07` | 免拍板 | S | Strata 启动无互斥，登记表 Job 句柄可误关 | internal/app/local_engine_proc.go:128-150 | 进波前复核 |
| `AP2-08` | 免拍板 | S | getCPUUsage 包级状态无锁，多路并发真竞态 | internal/app/image_comfyui_proc.go:466-514 | 进波前复核 |
| `AP2-09` | 免拍板 | S | Breeze 流播断流无 done 也按完成收尾 | internal/app/breeze_stream_handler.go:184-188 | 进波前复核 |
| `AP3-04` | 免拍板 | S | 吞 BillQuotaLinks 错：按清单量算钱、丢系数 | internal/app/office_cost_tools.go:495-501 | 进波前复核 |
| `AP3-05` | 免拍板 | M | 写路径非原子：save_items 两步写、删除逐条循环 | internal/app/office_cost_tools.go:1056-1082 | 进波前复核 |
| `AP3-06` | 免拍板 | S | 靠中文报错子串判「不存在」，域包无哨兵 | internal/app/office_cost_tools.go:40-42 | 进波前复核 |
| `AP3-07` | 需拍板 | M | 绑定面把库错误压成空列表，与空库同形 | internal/app/gaea_workcost.go:101-105 | 待拍板  |
| `AP3-08` | 免拍板 | S | dict_delete 被引用时顶着「✅ 已完成」返回 | internal/app/office_cost_library_tools.go:2614-2620 | 进波前复核 |
| `AP3-09` | 免拍板 | S | 导入回执吞库错误：写「清单 0 行」的成功回执 | internal/app/office_cost_library_tools.go:1029-1174 | 进波前复核 |
| `AP3-10` | 免拍板 | L | cost_library 2708 行混八类职责，可整块下沉 | internal/app/office_cost_library_tools.go:112-200 | 进波前复核 |
| `AP3-11` | 免拍板 | M | 四个造价大函数：回执渲染占六到八成 | internal/app/office_cost_tools.go:1140-1475 | 进波前复核 |
| `AP3-12` | 需拍板 | M | COM「当前文档」是进程级全局，跨会话串档 | internal/app/office_com_tools.go:102-132 | 待拍板  |
| `AP3-13` | 需拍板 | L | 造价数据形状多套并行，转换散在工具里 | internal/app/office_cost_library_tools.go:216-255 | 待拍板  |
| `AP4-04` | 免拍板 | M | gaea_ui_extra.go 1600 行并排七类互不相干职责 | internal/app/gaea_ui_extra.go:113-421 | 进波前复核 |
| `AP4-06` | 免拍板 | L | 包级单例 ga 承载办公引擎全部运行态并被图文共用 | internal/app/gaea_handler.go:33 | 进波前复核 |
| `AP5-03` | 免拍板 | S | wenxue_style_report 声明只读却能写盘 | internal/app/wenxue_tools.go:2226,2309-2320 | 进波前复核 |
| `AP5-07` | 免拍板 | L | wenxue_tools.go 约 1900 行纯逻辑下沉域包 | internal/app/wenxue_tools.go:126-2343 | 进波前复核 |
| `AP6-03` | 免拍板 | M | getCPUUsage 无锁共享状态，多路并发调用 | internal/app/image_comfyui_proc.go:466-514 | 进波前复核 |
| `FE1-04` | 免拍板 | M | AppFacade 索引签名让任何方法名通过类型检查 | frontend/src/types/wails.d.ts:130 | 进波前复核 |
| `FE2-03` | 免拍板 | L | XlsxPreview 单函数 805 行 25 个状态 | frontend/src/gaea/components/XlsxPreview.tsx:24-828 | 进波前复核 |
| `FE2-04` | 免拍板 | L | Transcript 六类关注点挤一个 1287 行文件 | frontend/src/gaea/components/Transcript.tsx:46-1253 | 进波前复核 |
| `FE3-04` | 免拍板 | M | MindStage 单函数 664 行、20 个 state | frontend/src/pages/MemoryHubPage.tsx:93-757 | 进波前复核 |
| `FE3-05` | 需拍板 | L | 浏览件与反馈/资料层仍是列表+检查器骨架 | frontend/src/components/memory/MemoryBrowser.tsx:430-532 | 待拍板  |
| `FE3-06` | 需拍板 | S | 反馈「并入」一键生效不可撤销且目标隐式 | frontend/src/components/memory/FeedbackPanel.tsx:205-211 | 待拍板  |
| `FE4-03` | 免拍板 | S | context vendor 完整性无守卫，补丁静默生效 | scripts/sync-dsh-context.mjs:67-76 | 进波前复核 |
| `FE4-04` | 免拍板 | M | genui vendor 登记表只有提交号和文件数 | frontend/src/genui/vendor.meta.json:1-7 | 进波前复核 |
| `FE5-03` | 免拍板 | L | App.tsx 单组件 1180 行混 14 类职责 | frontend/src/gaea/App.tsx:99-101 | 进波前复核 |
| `FE5-04` | 免拍板 | M | 三份源码字符串断言把 App.tsx 文本钉死，阻断拆分 | frontend/src/gaea/App.palette.test.ts:33-34 | 进波前复核 |
| `FE5-05` | 免拍板 | M | 共享内核劈在 gaea/lib 与顶层两棵树，双向循环引用 | frontend/src/gaea/hooks/useBridgeWatch.ts:5-5 | 进波前复核 |
| `FE5-07` | 免拍板 | S | 思考深度回退分支把步数上限写成 0 并持久化 | frontend/src/gaea/hooks/useModeManager.ts:28-30 | 进波前复核 |
| `FE6-02` | 免拍板 | S | 朗读态在起播瞬间清零，防重入失效 | frontend/src/pages/ChatPage.tsx:619-621 | 进波前复核 |
| `FE6-03` | 免拍板 | L | RuntimePage 一个文件装六类关注点 | frontend/src/pages/RuntimePage.tsx:825-827 | 进波前复核 |
| `FE6-04` | 免拍板 | L | WeixinPage 单组件 827 行、32 个状态 | frontend/src/pages/WeixinPage.tsx:217-219 | 进波前复核 |
| `FE7-01` | 免拍板 | L | 方案库页单组件 1704 行，56 个状态 6 个浮层 | frontend/src/pages/ProposalLibraryPage.tsx:117-1704 | 进波前复核 |
| `FE7-02` | 免拍板 | L | 造价库页单组件 1190 行，三级筛选靠三元分派 | frontend/src/pages/CostLibraryPage.tsx:258-1448 | 进波前复核 |
| `FE8-03` | 需拍板 | M | error 事件只记一行，运行态默认视图看不到 | frontend/src/pages/pantheon/PantheonRecord.tsx:2613-2625 | 待拍板  |
| `FE8-04` | 免拍板 | M | Record 单文件 3991 行装 16 个组件 | frontend/src/pages/pantheon/PantheonRecord.tsx:1-3991 | 进波前复核 |
| `FE8-05` | 免拍板 | L | 主组件 1810 行，派生链与 JSX 同体 | frontend/src/pages/pantheon/PantheonRecord.tsx:2182-3991 | 进波前复核 |
| `FE8-06` | 免拍板 | M | PantheonPage 事件流、轮询、会话动作同在一组件 | frontend/src/pages/PantheonPage.tsx:330-991 | 进波前复核 |
| `FE8-07` | 免拍板 | M | 每个 agent_delta 触发整页重渲染与时间线重建 | frontend/src/pages/PantheonPage.tsx:343-1228 | 进波前复核 |
| `FE8-08` | 需拍板 | M | gaps、coverage、对齐判定落盘但前端不读 | frontend/src/pages/pantheon/PantheonRecord.tsx:136-138 | 待拍板  |
| `FE9-02` | 需拍板 | S | 保存失败态切工程不冲刷，未落盘编辑丢弃 | frontend/src/schedule/store.ts:975-982 | 待拍板  |
| `FE9-03` | 免拍板 | S | 工程管理失败只写 syncError，状态栏不显示 | frontend/src/pages/SchedulePage.tsx:1615-1619 | 进波前复核 |
| `FE9-04` | 需拍板 | S | 「载入示例工程」无确认覆盖当前工程文件 | frontend/src/pages/SchedulePage.tsx:694 | 待拍板  |
| `FE9-05` | 免拍板 | L | 页面组件 1500 行：命令、导入、七页签混装 | frontend/src/pages/SchedulePage.tsx:145-1644 | 进波前复核 |
| `FE9-06` | 免拍板 | M | store.ts 五职责混装，且与 api.ts 循环依赖 | frontend/src/schedule/store.ts:96-316 | 进波前复核 |
| `FE10-10` | 免拍板 | L | App() 单函数 1162 行、16 个 effect | frontend/src/wenxue/App.tsx:113-1275 | 进波前复核 |
| `FE10-11` | 需拍板 | L | FileTree() 单函数 1153 行，办公已删的孤儿件 | frontend/src/wenxue/components/FileTree.tsx:210-1363 | 待拍板  |
| `FE11-02` | 免拍板 | L | useVoiceChatV2 单钩子 802 行：五职合一 | frontend/src/voice/runtime/useVoiceChatV2.ts:122-123 | 进波前复核 |
| `FE11-03` | 免拍板 | M | 办公设置两处整份写回，常驻页签下互相覆盖 | frontend/src/components/settings/ContextPrefsPanel.tsx:186 | 进波前复核 |
| `GA1-02` | 免拍板 | L | runDirect 518 行，回合状态散在两处 | internal/gaea/agent/agent_run.go:25-542 | 进波前复核 |
| `GA1-03` | 免拍板 | L | executeOne 413 行线性叠十余类关注点，另抄闸门 | internal/gaea/agent/execute_one.go:35-447 | 进波前复核 |
| `GA1-04` | 免拍板 | M | task.go 1899 行装了子代理的 9 类职责 | internal/gaea/agent/task.go:1-1899 | 进波前复核 |
| `GA1-05` | 免拍板 | M | agent.go 1175 行混住 God 类型与孤儿注释 | internal/gaea/agent/agent.go:719-1057 | 进波前复核 |
| `GA1-06` | 免拍板 | M | 四个进程级可变单例承载子代理句柄与 store | internal/gaea/agent/task.go:1606-1617 | 进波前复核 |
| `GA1-08` | 免拍板 | S | 续跑与追问排队期 meta 仍是旧终态，wait 读到假完成 | internal/gaea/agent/subagent_store.go:512-515 | 进波前复核 |
| `GA1-10` | 免拍板 | M | 一把 turnMu 护六类状态，轮级与会话级混住 | internal/gaea/agent/agent_run.go:90-99 | 进波前复核 |
| `GA2-02` | 免拍板 | L | 拆 bash.Execute：525 行 11 类关注点 | internal/gaea/tool/builtin/bash.go:393-917 | 进波前复核 |
| `GA2-04` | 需拍板 | M | RegistryMap 手维护表漂移 9 类，机读列可改生成 | internal/gaea/tool/registrymap.go:43-186 | 待拍板  |
| `GA2-06` | 免拍板 | M | readFile.Execute 322 行混四种读模式 | internal/gaea/tool/builtin/readfile.go:199-520 | 进波前复核 |
| `GA3-03` | 免拍板 | M | 两套装配路径无守卫（全局注册+手工清单） | internal/gaea/tool/builtin/workspace.go:43-72 | 进波前复核 |
| `GA3-05` | 免拍板 | M | diagram_gen 千行 Python 塞 Go 字符串 | internal/gaea/tool/builtin/diagram_gen.go:230-1285 | 进波前复核 |
| `GA4-04` | 免拍板 | L | Controller 仍是 60 字段上帝对象，回合装配三份 | internal/gaea/control/controller.go:45-208 | 进波前复核 |
| `GA4-05` | 免拍板 | M | 审批层手解析造价库/方案库/进度库参数 530 行 | internal/gaea/control/controller_approval.go:21-170,286-305,949-1187 | 进波前复核 |
| `GA4-07` | 需拍板 | S | yolo 档清空 deny 规则，hardAsk 工具从不查 deny | internal/gaea/control/controller_step.go:77-78 | 待拍板  |
| `GA4-11` | 免拍板 | M | 追认重放用 Background，promptMu 不感知取消 | internal/gaea/control/controller_approval.go:578-579,850-853 | 进波前复核 |
| `GA5-03` | 免拍板 | S | 提交定额含量行先删后插不在事务里 | internal/gaea/workcost/importstage.go:1522-1523 | 进波前复核 |
| `GA5-04` | 需拍板 | L | ApplyProjectBundle 380 行四段无事务 | internal/gaea/workcost/projectapply.go:123-502 | 待拍板  |
| `GA5-05` | 免拍板 | M | store.go 是四聚合混装的上帝仓储 | internal/gaea/workcost/store.go:1-1297 | 进波前复核 |
| `GA5-06` | 免拍板 | M | importstage.go 混装暂存/勾稽/回读/提交 | internal/gaea/workcost/importstage.go:1-1553 | 进波前复核 |
| `GA5-07` | 需拍板 | L | classify 304 行四层内联；规矩硬编码清单 | internal/gaea/workcost/classify.go:413-716 | 待拍板  |
| `GA5-09` | 免拍板 | S | ApplyProjectBundle 吞错续走与清单半写 | internal/gaea/workcost/projectapply.go:423-467 | 进波前复核 |
| `GA6-01` | 免拍板 | S | 脱敏只护三个字段：名称先折名后脱敏、标签从不脱敏 | internal/gaea/mnemo/store.go:344-362 | 进波前复核 |
| `GA6-02` | 免拍板 | S | 全文索引按行数判失效，文件改了 FTS 不跟 | internal/gaea/semantic/fts.go:26-35 | 进波前复核 |
| `GA7-03` | 免拍板 | M | 渲染器只写7段，文本补丁按位次配对会复写重复条目 | internal/gaea/config/render_preserve.go:332-335 | 进波前复核 |
| `GA7-04` | 免拍板 | M | Load()返回共享活配置，回写钩子无锁直改 | internal/gaea/config/config.go:1187-1190 | 进波前复核 |
| `GA7-07` | 免拍板 | M | funcMu锁包装被应用层裸写绕过，形同虚设 | internal/config/config_features.go:35-37 | 进波前复核 |
| `GA8-05` | 免拍板 | M | Save 359 行，录入全流程压在一个函数 | internal/gaea/proposal/proposal.go:278 | 进波前复核 |
| `GA8-06` | 免拍板 | M | fold.go 1422 行、folding 65 个字段 | internal/gaea/contextview/fold.go:415-420 | 进波前复核 |
| `GA9-06` | 免拍板 | M | host.go 1326 行混六类职责 | internal/gaea/sidebarhost/host.go:1-1326 | 进波前复核 |
| `GA9-07` | 免拍板 | S | FocusWindow 吞错，按键可落到任意前台窗口 | internal/gaea/computer/input_windows.go:213-217 | 进波前复核 |
| `GA10-04` | 免拍板 | M | 恢复回滚对 home 配置失效并吞 Rename 错 | internal/gaea/backup/backup.go:655-657 | 进波前复核 |
| `GA10-05` | 需拍板 | S | 启动路径丢弃解密错误，API Key 静默变空串 | internal/app/app.go:462-464 | 待拍板  |
| `OF1-03` | 免拍板 | S | adjustRowRefs 改写公式里的字符串字面量 | internal/office/xlsxedit/xlsxedit.go:613-615 | 进波前复核 |
| `OF1-04` | 免拍板 | M | docxedit 重建 run 时丢弃非文本子元素 | internal/office/docxedit/docxedit.go:574-576 | 进波前复核 |
| `PN1-03` | 免拍板 | M | manager.go 3547 行混装七类职责 | internal/pantheon/manager.go:1-3547 | 进波前复核 |
| `PN1-04` | 免拍板 | M | run() 561 行 119 分支，一轮逻辑靠两个闭包 | internal/pantheon/manager.go:1149-1709 | 进波前复核 |
| `PN1-05` | 免拍板 | S | 在册 flaky 根因：墙钟断言+锁内 fsync | internal/pantheon/parallel_test.go:31-63 | 进波前复核 |
| `PN1-07` | 需拍板 | L | session.json 全量重写+全量重读，事件无限增长 | internal/pantheon/store.go:39-112 | 待拍板  |
| `WH1-01` | 免拍板 | L | PreLLMTurn 402 行，两个月涨 77 行 | internal/whisper/orchestrator.go:161-562 | 进波前复核 |
| `WH1-02` | 免拍板 | S | 包级 aff 窗口跨会话串台且无锁 | internal/whisper/strategy_gate.go:19-27 | 进波前复核 |
| `WH1-03` | 需拍板 | S | 勿扰习惯三处失真：不指定时长即过期、不跨午夜 | internal/whisper/orchestrator.go:219-237 | 待拍板  |
| `WH1-05` | 需拍板 | M | 回合状态分裂：9 个 FSM 字段不落盘 | internal/whisper/orchestrator.go:77-93 | 待拍板  |

### W5（P1 15 条）

| 条目 | 决策 | 量 | 目标 | 文件:行 | 复核 |
|---|---|---|---|---|---|
| `AP5-02` | 免拍板 | S | 预览 OCR 进度发到办公通道，文学前端收不到 | internal/app/wenxue_workspace.go:1517-1519 | 进波前复核 |
| `AP5-04` | 免拍板 | M | 文学 docx 导出漏同步三项且模板闸查办公根 | internal/app/wenxue_workspace.go:768,1926 | 进波前复核 |
| `AP5-05` | 免拍板 | L | 孪生对一期：16 对只差根解析函数，抽参数化内核 | internal/app/wenxue_workspace.go:909-1247 | 进波前复核 |
| `AP5-06` | 免拍板 | M | 孪生对二期：3 对已漂移，先补齐再收敛 | internal/app/wenxue_workspace.go:1849-1931 | 进波前复核 |
| `FE3-03` | 免拍板 | L | 能力面板办公↔文学两棵树，办公侧 board 参数已死 | frontend/src/gaea/components/capabilities/CapabilitiesInline.tsx:19-21 | 进波前复核 |
| `FE10-01` | 免拍板 | M | 漏同步：插话收据与 OCR 进度卡整链缺失 | frontend/src/wenxue/lib/types/wire.ts:15-28 | 进波前复核 |
| `FE10-02` | 免拍板 | S | 漏同步：paneTabs 五处状态机修复未同步 | frontend/src/wenxue/lib/paneTabs.ts:219-382 | 进波前复核 |
| `FE10-03` | 免拍板 | M | 漏同步清单：其余六处办公修复未镜像 | frontend/src/wenxue/app/useSessionHandlers.ts:56-68 | 进波前复核 |
| `FE10-04` | 需拍板 | M | 办公已退役的树内文件树与 Git 面板文学仍注册在用 | frontend/src/wenxue/lib/sidebarRegistry.ts:88-121 | 待拍板 D13 |
| `FE10-06` | 免拍板 | S | recentFiles 双模块缓存互相不可见且后写覆盖 | frontend/src/wenxue/lib/recentFiles.ts:25-70 | 进波前复核 |
| `FE10-07` | 需拍板 | S | 三档分类底数：186 件代码等价可直接共享 | frontend/src/wenxue/components/SubagentThread.tsx:1-820 | 待拍板 D13 |
| `FE10-08` | 需拍板 | L | 实质分叉清单：40 件里 28 件是真分叉 | frontend/src/wenxue/components/Sidebar.tsx:533-1218 | 待拍板 D13 |
| `FE10-09` | 需拍板 | L | 单例件 26 份与纯件接线件归属清单 | frontend/src/wenxue/lib/store/controller.ts:38-45 | 待拍板 D13 |
| `FE11-05` | 免拍板 | S | 文学壳与办公壳共用同一份无门控键盘监听 | frontend/src/wenxue/app/useAppKeyboard.ts:1-2 | ✓ 已修 `cd6e273e` |
| `GA4-09` | 免拍板 | S | 技能脚本查找双树漂移：文学侧仍跑旧 Codex 脚本 | internal/app/wenxue_workspace.go:1970-1985 | 进波前复核 |

## 五、各波计数

| 波 | P0 | P1 | P2 | P3 | P1 免拍板 | P1 需拍板 |
|---|---|---|---|---|---|---|
| W1 | 6 | 22 | 27 | 5 | 10 | 13 |
| W2 | 2 | 11 | 41 | 10 | 9 | 2 |
| W3 | 8 | 46 | 144 | 25 | 33 | 13 |
| W4 | 13 | 96 | 102 | 10 | 77 | 19 |
| W5 | 0 | 15 | 10 | 0 | 11 | 4 |

按处置：

- P0 不属本轮：1
- P0 已修：23
- P0 待拍板：4
- P0 证伪：1
- P1 免拍板：139
- P1 需拍板：51
- P2 免拍板：250
- P2 需拍板：74
- P3 免拍板：47
- P3 需拍板：3
