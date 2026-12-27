# Gaea V5 与 V4 的功能对齐清单（先对齐，再优化）

> **2026-12-15 后续拍板（覆盖本文件的产物规划）**：产物只保留 DSH 官方 `present` / changed-files / changes-review；原“产物页四件”及自建产物页已全部撤下，见 `docs/gaea-deliverables-official-only-2026-12-15.md`。下文涉及产物页/验收/打包/回滚的完成记录仅作历史。

> **口径**（用户 2026-12-14）：V5 是主线，V4 只做维护、后期可能退役；「同时继续完成 V4 功能的移植，先对齐后再优化」。
> **底数**：V4 的工具面以 `C:\AI\wubigrok\docs\gaea-tool-registry-map-2026-11.md`（123 行工具）为准，板块以系统性规划 §2.1 的 14 个为准；V5 以 2026-12-14 的树（`V5.0.3`）为准。
> **这是一份活清单**：做完一项就改状态。标「待核」的是写清单时没有逐一验证的，动手前先核。对齐做完之前不做优化、不做界面重设计。

图例：✅ 已对齐 ｜ 🟡 部分（能用，比 V4 少一截） ｜ ❌ 缺 ｜ ➖ 拍板不做 ｜ ❓ 待核

## 一、工具面（按族）

| 族 | V4 工具 | V5 现状 | 状态 | 说明 |
|---|---|---|---|---|
| 造价库 | `cost_project`、`cost_project_apply`、`cost_audit`、`cost_library` | 旁车 `mcp__gaea-cost__*` | ✅ | |
| 表格 | `xlsx_apply`、`xlsx_recalc`、`xlsx_audit` | 旁车 | ✅ | |
| 表格 | `xlsx_profile` | — | ➖ | M2.7 拍板不迁，模型自己规划操作集 |
| 读图 | `cad_ask` | 旁车轻形态 | ✅ | 2026-12-14：确定性解析在；视觉问答已接（ask=true，passRate 选图 + 高清 6000px 重渲 + 识图绑定同链）；PDF 仍未开（拍板过轻形态） |
| 方案库 | `proposal_save`、`search`、`read`、`update`、`delete`、`export` | 旁车 `mcp__gaea-proposal__*` | ✅ | |
| 长文编制 | `longdoc_manifest`、`longdoc_build`、`longdoc_verify` | 旁车 | ✅ | ink 门改为 docx 直入 |
| 图面 | `chart_gen`、`diagram_gen`、`site_plan` | 旁车 `diagtools` | ✅ | |
| 图面 | `echart_render` | — | ➖ | 依赖 Wails 壳；`chart_gen` 升为主口 |
| 文学 | `wenxue_*`（21 个） | 旁车 `mcp__wenxue__*` | ✅ | |
| 生图 | `image_gen` | `gaea-dream` 工具面，只挂文学预设 | 🟡 | 方案预设要不要开（配图）待拍板 |
| **文档真编辑** | `docx_apply`、`pptx_apply` | 旁车 officetools（方案+造价） | ✅ | 2026-12-14：修订制替换/accept、pptx 页级替换；证据卡可回滚 |
| **文档生成** | `office_generate`（Word、PPT、组价表、测算说明） | longdocs 导出链薄壳 | ✅ | 2026-12-14：内核随 M3.4 已在，本次补工具壳 |
| **格式转换** | `format_convert`（WPS 优先、扫描件在线 OCR） | 旁车 officetools | ✅ | 2026-12-14：三路转换逐字迁；persona 口径已改 |
| **OCR** | `ocr` | 旁车 officetools（uocr2 本地腿 + herdsman HTTP 腿） | ✅ | 2026-12-14：四腿编排逐字迁；模型中心 vision 绑定消费缝留 env（GAEA_OCR_ENGINE） |
| **版式渲染** | `doc_render` | 旁车 officetools（LibreOffice+poppler） | ✅ | 2026-12-14：total_pages+page_index；persona 页数口径已改实测 |
| **机检** | `md_validate` | 旁车 officetools（方案+造价+文学三旁车） | ✅ | 2026-12-14：文学多代理撞号是 V4 原用例，文学旁车也挂 |
| **Office / WPS 实时编辑档** | `office_open`、`office_read`、`office_edit`、`office_save`、`office_close`、`office_batch`、`office_render`、`office_selection` | COM 七件 probe 过才注册（方案+造价）+ office_batch 同步简化版 | ✅ | 2026-12-14：COM 实为七件（batch 是无头批转，非 COM）；helper（C# 10039 行）编译链实弹过；batch 因旁车无任务中心改同步（单批≤50），唯一行为偏离 |
| **本地识图** | `vision` | 旁车 officetools（方案+造价，internal/vision） | ✅ | 2026-12-14：消费模型中心「识图」绑定（沙箱实弹 herdsman-hybrid 真答图）；云端引擎 Key 缝=宿主内存不可读（绑云端 401 如实回传），本地引擎免鉴权主用 |
| **语义检索** | `semantic_search` | proposal_search 语义/混合路（retrieval 接通） | ✅ | 2026-12-14：embed/rerank 绑定→SemanticSource 注入 HybridSearch，未绑=关键词路如实退化；沙箱实弹零重叠词按语义命中 0.53。V4 的「工作区文件」semantic_search（semantic_vectors kind=file）是另一面，V5 无该文件索引系统，未迁 |
| 命令行 | `bash`、`bash_output`、`kill_shell`、`wait` | pwsh | 🟡→✅ | dsh-ops 0.5.7 不支持宿主 0.3.0，挂起；上游出适配版才恢复 bash。**2026-12-27：造价/方案两预设改走旁车 bash（Git Bash，Job Object 进程树收尾 + 递归删除硬闸），上游 pwsh 屏蔽**；其余预设不动。见 `docs/gaea-v4-tool-parity-2026-12-27.md` |
| 浏览器操控 | `browser_*`（12 个） | rc.2 无官方/社区会话件 | ➖ | 2026-12-14 定：**无现成件不自研**（用户拍板「采用社区插件」）。读网页走 DSH 原生（网页搜索与获取）；交互面由 ui-cua 驱动真实浏览器兜底；官方沙箱页签（ui-sidebar-browser）仅 Desktop 档，web 档 opt-in 需服务端半边未验证——官方/市场出了专用件再装 |
| 电脑操控 | `computer_*`（6 个）、`screen_capture` | rc.2 内置插件「自动电脑操作」（官方 ui-cua） | ✅ | 2026-12-14 官方开关开启（DSH 自写 `ui-cua enabled` 一行，零手搓），会话实弹 `cua_run_code` 在位；按应用授权卡把关、系统鼠标键盘接管默认关（每次会话另批）；截图任务配识图绑定（herdsman-hybrid） |
| 通用文件 | `read_file`、`write_file`、`edit_file`、`ls`、`grep`、`move_file` | DSH 原生 `read`、`write`、`edit`、`apply_patch`、`glob`、`grep` | 🟡→✅ | 通用读取只认 UTF-8（旁车工具内已有 GB18030 解码）；V4 的凭据围栏没迁。**2026-12-27：造价/方案两预设切回 V4 同类七件 read_file / edit_file / write_file / list_files / move_file / file_search / bash（旁车 `internal/filetools`），上游五件 + glob/grep 屏蔽；凭据围栏与会话件围栏随包迁入（凭据围栏只在读面，V4 同口径）**。其余预设仍用上游件 |
| 回滚与证据卡 | 证据卡 + 基线回滚 | 旁车工具与表格三件套有证据卡；DSH 原生 `write` / `edit` 的改动只有对比、不能回滚 | 🟡 | |
| 子代理 | `task`、`interrupt_agent`、`send_message`、`subagent_list`、`read_subagent_result` | `subagent`、`subagent_fork`、`subagent-control` | ✅ | 2026-12-15 六道闸逐闸核实（子代理侦察，V4 侧无「六道闸」原文、按 task.go/subagent_limit.go 实读归纳）：①并发=DSH maxActiveSubagents 缺省 8 全程快拒（V4 缺省 3 顶层排队），机制等价；②深度=DSH depthLimit 更严（缺省 1=不可嵌套 vs V4 缺省 3，V5 patch 未配 maxDepth——拍板扁平亦可但须显式记档）；③白名单/只读=组合级 agentPreset 替代逐调用收窄（V4 模型面早已退役该入参，模型可达路径打平）；④写路径 containment=task 路径部分保住、DAG 波次写互斥 V5 无等价（workflow 靠指引约束）；⑤权限继承=DSH 结构性更强（子代理 approvalPolicy 强制 never+血缘校验，无审批口可洗白）；⑥步数帽=DSH 无回合数上限（仅输出 token 帽+中断）。**净回退一件**：V5 patch 写死 `interrupt: false` 关掉 interrupt_agent——2026-12-15 拍板**维持现状不迁**：DSH 上游的并发上限/深度限制/审批强制 never/权属校验就是子代理防护机制本身，V4 的闸是它自研引擎的补丁，不往 V5 patch 里搬（含 maxDepth/maxActiveSubagents 均不动，维持上游缺省） |
| 技能 | `read_skill`、`run_skill` | `skill` + `skill-filesystem` | ✅ | 形态不同：V4 在子会话里跑技能 |
| 计划与确认 | `exit_plan_mode`、`todo_write`、`ask`、`request_permission` | `plan-mode`、`todo_write`、`ask_user_question`、`user-approval` | ✅ | |
| 联网 | `web_search`、`web_fetch` | DSH 原生 | ✅ | 网页抓取是整页转 Markdown，V4 是正文主提取 |
| 会话检索 | `session_search` | `session-query` | ❓ | DSH 里默认关闭，V5 的预设清单里没见这一行 |
| GenUI | `genui_validate` | 社区插件 dsh-genui | ✅ | |
| 长期记忆 | `remember`、`memory_search`、`recall_archived` | 自建 `gaea-memory`（原生 `remember` / `memory_search` + 一级导轨「记忆库」面板；全局 / 模式 / 工作空间三层硬隔离） | ✅ | 2026-12-16 定稿自建（V4 mnemo 蓝本）：星云与试装一天的 prime 都不满足三层隔离，见 `gaea-memory-plugin-2026-12-16.md`。`recall_archived` 未单独承接——回收站条目在面板恢复后才读得到；V4 的每轮自动召回按用户直觉不做（常驻小索引 + 按需检索） |
| 交付 | `present`、产物登记 | DSH `present` 交付卡 + changed-files 回合尾卡 + changes-review 页签 | ✅ | 2026-12-15 产物页四件（版本时间线/验收驳回/打包/证据回滚）落地后**当晚按用户拍板撤下**，只保留 DSH 官方交付面（见 `gaea-deliverables-official-only-2026-12-15.md`）。官方面粒度=**回合**，恢复面只认 git；非 git 工作区的旁车证据快照只作写操作内部回滚数据，不再以产物 UI/API 暴露；V4 的事件日志折叠登记表未迁 |
| 翻译等小件 | `translate_text`、`routine_llm` | — | ❓ | 规划里是「待定」 |
| 开发台账 | `ai_feedback` | gaea-feedback（应用级反馈） | ➖ | 语义不同，V4 的台账不迁 |
| 随运行时退役 | `complete_step`、`discover_tools`、`install_skill`、`quarantine_list`、`read_spill`、`summarize_file`、`sidebar_open` | DSH 原生对应能力 | ➖ | |

## 二、板块与界面层

| 板块 | V4 有 | V5 现状 | 状态 | 备注 |
|---|---|---|---|---|
| 一级导航与工作空间 | 板块轨，每板独立的工作空间集合 | `gaea-sidebar`（fork 官方侧栏）+ 官方工作空间 | ✅ ❓ | 板块归属映射存在浏览器 `localStorage`（待办里有「迁到正式 storage」一条） |
| 品牌与开机动画 | 标、名、主题、开机片 | `gaea-desktop` + dsh-boot-video | ✅ | |
| 聊天 | whisper（情绪、数字生命）、本地语音、话题 / 版本 / 导出 | DSH chat 预设 + Gaea 提示词 | ➖ | whisper 与本地语音拍板不迁；会话能力走 DSH 原生 |
| 编程 | DSH 隔离栈（0.2.3-alpha.4）、红队模式（REA 7.1.0 MCP 285 工具 + redteam-worker 子会话预设）、dsh-wubi 2.2.0（清洗/演练台） | 编程专属预设 `preset-code`（2026-12-15）+ 红队模式两预设（REA V5 自备树）+ dsh-wubi 2.3.0（清洗对齐 rc.2：61 绿） | ✅ | 2026-12-15 迁入（见 progress 同日条目）。架构差异如实：V4 编程走独立隔离栈（3091，清洗只影响编程）；V5=主实例 + 模式切换，清洗是宿主全局策略（用户拍板接受）。红队会话端到端待首场演练走查 | |
| 造价数据库 | 库面板、证据卡、飞轮与批量调价的界面入口、`xlsxpreview` | 三页签面板、证据卡精简版、产物页签 | 🟡 ❓ | 飞轮与批量调价的界面入口、`xlsxpreview` 没迁，是否还需要待核 |
| 方案库 | 库面板、三路检索、图片内容寻址 | 面板、关键词检索、产物页签 | 🟡 | 语义那一路没接 |
| 文学 | 书架 / 阅读 / 角色 / 设定 / 日志 / 插图、隐私保护、LAN 手机阅读、沉浸阅读工作区、人物关系拓扑图 | 五页签、插图页签、本章插图、关系谱、阅读偏好与续读、隐私保护（2026-12-15：书籍隐藏/失焦遮罩/首页匿名化，纯面板层） | 🟡 | 隐私保护已对齐面板面（PIN 锁与手机阅读经用户拍板不做；目录 FILE_ATTRIBUTE_HIDDEN、服务端过滤、建书自动隐藏不迁——不走旁车，见 progress 2026-12-15）。阅读器与关系图两边是各自实现，逐项差异待核 |
| 绘梦 | 文生图、图生图、ComfyUI、GLM、抠图、扩图 | 文生图、图生图、ComfyUI、LoRA、模板库、图库 | 🟡 | 抠图、扩图、文生视频、识图没迁 |
| 模型中心 | 本地引擎管理、推荐位、量化、运行监测 | 板块绑定、能力包、引擎管理（十类引擎，WHIRL 托管） | 🟡 ❓ | llama / strata 托管没做；运行监测面板没有单独做，是否需要待核 |
| 长期记忆 | 记忆中枢 | nebula-memory | ✅ | |
| 反馈 | AI 反馈库 | gaea-feedback | ➖ | |
| 三语界面 | zh、en、zh-TW | 中文单语 | ❓ | 规划把双语词典列为迁移税，是否要做待定 |
| 众神殿、进度计划、微信助手、工位与乐园、任务收件箱、技能蒸馏 | — | — | ➖ | 拍板不做；众神殿挂名 |

## 三、数据

- 造价库、方案库、角色库是 2026-12-12 迁入 V5 的副本。此后两边**各自独立**（2026-12-14 拍板），不做同步。到 2026-12-14 实测两份造价库逐表一致，V4 侧最后一次改动是 12-09。
- 书稿两边共用 `C:\AI\tuwen`，不在两边同时开同一本书。
- V4 的会话记录不带进 V5。

## 四、建议的对齐顺序（可改）

1. ~~文档工具族~~ **✅ 2026-12-14 完成**（第一节 7 个文档工具 + 实时编辑档 8 件整族迁入，内核约 9k 行 + 工具层；WPS COM 链=探测注册+helper 编译实弹，真窗口编辑待用户走查）。
   - **侦察结论（2026-12-14，只读）**：V4 实现分两档。① 无头 OOXML 手术管线（纯 Go 零 Python）：`gaea_docx_edit.go`(195 行)+`docx_script_caps.go`(125)、`gaea_pptx.go`(423)+`gaea_pptx_edit.go`(96)、`gaea_ocr.go`(241)+进度件、`gaea_pdf.go`（doc_render/format_convert=LibreOffice `soffice --headless`，V5 旁车 xlsx_recalc 已有同款依赖底座）、office_generate 与 md_validate 落点待精确定位；② COM 实时编辑档 8 件：`office_com_tools.go`(1609)+`internal/office/comhelper`(~1360 行 + 内嵌 OfficeHelper.cs)——**COM 操作在 Go 运行时编译的 C# helper 里做**（Windows 自带 csc.exe，源码 sha256 缓存，编译约 1 秒），helper 由 Go spawn，探测可用才注册（本机无 Office/WPS 则整族不出现）。两个闸门事实本机已核：csc.exe 在（.NET Framework v4.0.30319）；KWPS/Kwps/Kwpp/Word/PowerPoint COM 全部注册在。剩余风险只剩「DSH spawn 的旁车里 spawn helper 做 COM」一层，由首件落地时的探针套件（comhelper.ProbeSuiteAvailable）实证。建议首件=无头档 `docx_apply`（最小、纯 Go、与 xlsx_apply 同构 confirm 闸），COM 档随后整族搬（要为 V5 设计 [office_com] 设置缝）。
2. ~~本地识图 `vision`、`cad_ask` 的视觉问答、方案语义检索~~ **✅ 2026-12-14 完成**（三件全挂模型中心能力包绑定的旁车消费端；embed/rerank 绑定默认空——用户在模型中心绑上即亮）。
3. ~~产物页四件~~ **✅ 2026-12-15 完成**（版本时间线=观测账本+证据卡两层、验收/驳回标记=工作区 registry.json 三态、打包下载=零依赖 zip 落 .gaea/exports、证据卡列表与回滚=journal 文件卡基线恢复带守卫；V4 的会话事件日志折叠登记表与双通道复核不迁——V5 无对应事件流/复核机制，登记面用观测账本替代，见 progress 同日条目）。
4. ~~文学隐私保护~~ **✅ 2026-12-15 完成**（纯面板层三件：书籍隐藏/失焦自动遮罩/首页匿名化；**PIN 锁与手机阅读经用户拍板不做**，手机阅读等社区件；目录隐藏属性/服务端过滤/建书自动隐藏系旁车面，随「不走旁车」拍板不迁）。~~编程专属模式+红队模式+wubi 插件~~ **✅ 2026-12-15 完成**（用户点名校插队：preset-code + 红队两预设 + REA 自备 285 工具 + dsh-wubi 2.3.0 清洗对齐 rc.2；隔离栈形态本身不迁——V5 用主实例+模式切换替代，见 progress 同日条目）。阅读器与关系图按第一节的差异逐项核。V4 工作树里那版 3D 关系图没提交，等 V4 侧收尾后再移植。
5. 第一节标 ❓ 的逐项核实，再定做不做。
6. ~~浏览器与电脑操控~~ **✅ 2026-12-14 完成**：电脑操控=官方内置件启用（实弹在位）；浏览器操控=无现成件不自研，等官方/市场（结论入册）。

## 五、待核清单

- V4 子代理的六道闸在 DSH 里是否保得住。
- `session-query` 要不要在预设里打开。
- `translate_text`、`routine_llm` 还要不要。
- 造价的飞轮、批量调价界面入口与 `xlsxpreview` 还要不要。
- 模型中心的运行监测面板要不要单独做。
- Gaea 自有面板要不要补英文词典。
- 文学阅读器与关系图相对 V4（2026-12-11）的逐项差异。
