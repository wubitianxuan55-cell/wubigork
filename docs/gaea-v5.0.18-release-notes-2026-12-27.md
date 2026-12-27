# Gaea V5.0.18 发布记录（2026-12-27）

**发版线**：文件工具切换 + 工具移植审计补漏 + V4 测试随码移植 + 四板块工具自测批 + 反馈池回写。

**V5.0.17 没有单独出包**：那条线升了版（`5fafbf8`）之后继续施工、没有走打包，内容全部并入本版。本包自远端上一包 V5.0.16 的头 `5d18082` 起的全部提交收口发版——**V5.0.16 午后补修批（本地重导过、从未推送）也是这一次才第一次出包**。基座不变：`@deepseek-ai/dsh` 0.3.0-rc.4（`22a53e17f6`）。

导出提交见 zip 档案注释与 PACKAGE-INFO；本记录所在的 docs 批即导包点。

> **导出后补记（2026-12-27 晚重导，不升版）**：首包 `989741b`（1503 项）之后只补纯文档——编辑器型 agent 取证稿一笔（`6e96d86`）+ 调研结论稿 `docs/gaea-filetools-peer-survey-2026-12-27.md` 与交接记账一笔；四件按新 tip 重导，远端头同步换新，产品代码零变化。

> **导包点之后（2026-12-28 晨，不升版、不重导）**：用户令「git提交和推送」，远端分支 `V5.0.18` 从导包点 `97d5768` 继续前进——桌面端薄壳四批（Electron 薄壳、左列定案、工作区归属面板、点板块不建会话 + 板块首页 + 归属各端共用）、空白会话清理量具与随行的文档、profile 四件的现行配置（插件市场升级 `dsh-context` 0.101.0 / `dsh-xai-oauth` 0.1.8、主题偏好 `system`）。**发布四件没有重导，仍是导包点 `97d5768` 的**；下一版发版时再收口。

## 提交构成（自 `5d18082`）

| 段 | 提交区间 | 笔数 | 变更 |
| --- | --- | --- | --- |
| V5.0.16 午后补修批（首次出包） | `34a3454` → `940fdca` | 23 | 142 文件 +8003 / −1448 |
| V5.0.17 线（未单独出包） | `22e9021` → `5fafbf8`（升版） | 16 | 105 文件 +7879 / −782 |
| V5.0.18 线 | `1726e88` → `dfa9ea6`（升版） | 33 | 365 文件 +60233 / −671 |
| 合计（至升版提交） | | 72 | 525 文件 +75952 / −2738 |

V5.0.18 线的 33 笔里含五笔纯文档（`502e6c9` 自测批记账、`8300372` / `f950243` 上游 issue 脱敏稿、`709d8d0` / `795863e` 调研取证稿）与升版 `dfa9ea6`。另有本记录所在的 docs 批；导出后另补两笔纯文档（取证稿 + 结论稿与交接），见文首补记。

## 一、V5.0.16 午后补修批——第一次出包

2026-12-26 午后按补修线先例重导过四件、没有推送（远端 `V5.0.16` 头停在 `5d18082`）。逐项见 `docs/gaea-v5.0.16-release-notes-2026-12-26.md`「补修批」节，三块：

- **第二轮全板块审计修复**（13 笔 + 收尾 3 笔，`34a3454` → `6e5aa75`）：gaea-feedback 以盘为真源与脱敏补漏、chat 预设 allow 补 `ai_feedback`、模型中心本地引擎互斥卫矩阵、三个插件同病的「模式读创建时 header」真缺陷（改取上游投影 `agentPresets.presetForSession`）、旁车批 A / B、面板与壳、技能文本、验证接线（`host-call.mjs` / `session-log-scan.mjs`）。
- **记忆索引量具**（`d1415c5`）：`scripts/memory-index-check.mjs`，开发机工具，不入产品行为。
- **各模式预设文件树重设计**（规范块 v6，`796d5ef` → `cd265f6`）：造价 / 方案两棵树按各自工作方式分层，聊天退役、`standard` 改按编程；全文 `docs/gaea-workspace-file-conventions-2026-12-23.md`。

## 二、V5.0.17 线（`22e9021` → `8160368`；升版 `5fafbf8`，未单独出包）

### 记忆检索引擎自持（`1016563` / `da57232`；记录 `dac6a54` / `fc88c73`）

用户令「向量与精排改成我们自己按需挂载，不再借用 herdsman」。

- 向量 8741 / 精排 8742 两个 llama-server 由模型中心托管（`plugins/gaea-modelcenter/lib/embed-proc.js`）：按需拉起、空闲 10 分钟自停、起不来熔断 5 分钟、默认不常驻；模型仍是 bge-m3 / bge-reranker-v2-m3 的 Q4_K_M 原件。
- 旁车唤醒口 `127.0.0.1:8740`（`sidecar/internal/retrieval/wake.go`：发请求前自己叫醒，至多 8 秒）。
- **老断点**：上游 MCP 客户端拉子进程时抹掉全部 `DSH_*`，宿主拉起的旁车里 `$DSH_HOME` 一直是空的——方案库语义检索在生产里从没生效过；`mcconfig` 现按装机布局兜底。
- 造价库混合检索接通（`sidecar/semantic.go`：惰性绑定 + 后台索引器 + 换绑定重嵌）并带相关度门槛（只有向量路命中的候选、精排分低于 0 不算命中）。
- 记忆插件检索前唤醒两件；精排显式按分降序；`rerankDocCap` 600 → 1500。
- 2026-12-26 23:34 冷重启活体生效。

### 夜间自进化首批（`25795d9` / `8d67503`）——方案工具链

ZCode 夜间自动化消化反馈池的头两批产出（12-26 夜 / 12-27 晨），`selfevo` 分支已并入主线：

- `md_validate` 新增 words / images / headings / 题注顺序 / index_audit 机检，`allow_tone`、`bad_words` / `required` 参数；引用误报护栏（范围列举、三层来源图号、量词）；tone 词表摘行业正式术语。
- 新工具 `fig_inventory`（图件台账：题注 × 引用逐图对账）。
- `format_convert` 对无标题 PDF 的回执指路 `proposal_save detect_headings`。

### 众神殿同室续议（`18dee59`）

用户报「结论出来以后想在此基础上续议论下一个问题，结果无法继续」。`pantheon_session_continue`：主席根与四席的席位会话不变，父场终局与未闭合分歧进新场简报；一个根对应多场后的三条护栏；技能与面板同步。pantheon 工具面 9 → 10 件。

### 文学与模型中心并行批（`4f6d1be` / `d7669c5` / `3099dad`；台账 `7f4a463`）

- 文学写作契约进设置面板（两段可编辑，真源 `storages/gaea-wenxue/prompts.json`，已有会话下一条消息即生效）。
- 书架删除书籍（删整棵目录树；带内容的书要逐字输入书名）。
- 文学「新建书籍」打开失败修复（`createBookWorkspace` 回 workspaceId 字符串 + 带 wenxue 预设打开）。
- 模型中心「本地进程」升一级导航（按用途分区的运行台页）。

### 其它

- 方案 / 编程预设接本地 3D 引擎 Sculta v0.5.1 + 方案预设开生图（`22e9021`）。
- 自建插件版本纪律：`version` 随变更走 + `check-plugin-versions` 守门接 verify-all，一次性追平 16 件（`54212e7`）。
- 插件市场升级四件随包（`8160368`，见「随包配置现状」）。

## 三、文件工具切换与审计补漏（V5.0.18 线）

### 文件工具切换（`1726e88` / `ba777f4`；用户令）

- 造价 / 方案两预设屏蔽上游文件工具族与 pwsh：`tool-fs`（read / edit / write / glob）与 `tool-pwsh` 行 `disabled`；其后活体 dump 发现同 bundle 的 glob / grep 漏网，补屏蔽 `tool-fs-search`。其它预设（standard / code / wenxue / redteam）不动。
- 新包 `sidecar/internal/filetools`：V4 同类工具移植，注册进造价 / 方案两旁车——`read_file` / `edit_file` / `write_file` / `list_files` / `bash` / `move_file` / `file_search` 七件。
- A 组收尾（`3b8d91f` / `a7fd7cb` / `fbc6a06`）：`edit_file` 新增 mode（insert_before / insert_after / append_end）；`list_files` 对齐上游 glob 的 `**` 递归语义；`md_validate` 跳号附建议顺移映射。
- E / F 组（`67d7bfc`）：`move_file`（跨卷回退、占用预检、覆盖前留 `.gaea/versions` 快照）；`file_search` 跨目录检索；PDF → md 图片页码溯源（`-assets/sources.json`）。
- V4 剩余工具全量对比 `docs/gaea-v4-tool-parity-2026-12-27.md`。

### 审计补漏（`a073d82` / `c10577b` / `ceb2f59` / `ee905ea`；用户令「查缺补漏」）

审计结论：移植代码逐字保真，缺口在真缺陷、口径漂移、守门盲区——全部已修。

- 七件文件工具：统一 `resolvePath`（POSIX 根路径闸）；`read_file` off-by-one 与 96KB 封顶；`edit_file` CAS 改比原始字节；`list_files` 匹配内核重写；`file_search` 整件重写兑现描述；**bash 加固**（Job Object 进程树收尾 + 递归删除硬闸）。
- 文档工具族：`format_convert` PDF 页码溯源改走 `PDFPageTexts`（此前恒报第 1 页）；`md_validate` checks 白名单、renumber_map 只在真跳号时出；`fig_inventory` 图引目标解析；OCR 腿模型无匹配时如实报错。
- 文学旁车相对 `..` 穿越闸（`chapter_write` 等四个写入点，收在 `wxResolve`）。
- 口径收口：七个技能与内嵌说明书、旁车回执不再指已屏蔽的 read / write / pwsh；persona 七件描述按实现重写。

### V4 测试随码移植（`4e95001` / `58aa4d0`；用户令）

- 规矩：V4 测试函数名原样保留、断言按 V5 现行行为（差异逐处注明依据）、移不了的逐条登记。
- 对账量具 `scripts/v4-test-inventory.mjs` + 台账守门 `scripts/v4-test-ledger.mjs`（`--strict` 接 verify-all，budget 0）。
- 结果：V4 测试 1213 条、已移植 1016（84%）、缺且无处置 0。

### 随测试钉出的真缺陷

1. **V4 的 Job Object 从未生效过**：原件结构体布局错（80/160 ≠ 64/144），`SetInformationJobObject` 恒报 `ERROR_BAD_LENGTH`；本件按 winnt.h 修正并加编译期尺寸断言。
2. 文学旁车 `chapter_write` 等四个写入点对相对 `..` 穿越不拒。
3. OCR 腿模型列表无匹配时空打端点。
4. 根包 `TestSemanticChainEndToEnd` 并发竞态。

## 四、四板块工具自测批 A / B（`b15e713` → `16f63f1`）+ 反馈池回写（`c32510b`）

用户令「等造价板块测试回来，所有文档，整理成下一阶段的优化计划并开始实现」→ 计划 `docs/gaea-next-stage-optimization-plan-2026-12-27.md`（A 阻断与契约 8 / B 性能 6 / C 配置与产品 7 / D 上游件 / E 调研蒸馏）。**A1–A8、B1–B6 全部落地**，C 只做了不改配置的两条。全文 `sidecar/README.md`「四板块工具自测批 A / B」节。

**行为变化四条（要记住）**：

1. `xlsx_apply` **默认不再隐式重算**——要重算带 `recalc:true`；op 上限 20 → 200，新增 `ops_file`。回执提示依赖公式的缓存值待刷新。
2. COM 实时档七件走**每次调用的工作区锚**（显式 `workspace` > 同调用绝对路径推出 > 推不出即拒）。此前任何会话的路径都「在工作区外」、默认落点写进安装目录。
3. `format_convert` PDF → md 读空 / 乱码时先让 pdftotext 读文字层；WPS 优先不变，WPS 没成直接用这层文字、不再落在线 OCR。
4. `file_search` 默认跳过 `.gaea/renders` 与 `.gaea/versions`。

其余：

- `office_batch` 单次 soffice 转多文件，超 50 明确报错；OCR 大图 94 秒后假「不可用」的根因是 uocr2 输出流循环，检测到即中止。
- `format_convert` pages 上限 500 真拦、大结果自动落盘只回路径与预览；`doc_render` dpi 越界钳制提示。
- 回执契约：越界参数静默钳制 → 回执加「⚠ 参数已钳制」；同类硬伤聚合 + 明细落文件；三旁车 ≥100 毫秒的回执统一带耗时。
- `xlsx_audit` 去重复整表解析（3 万公式簿 6.85 → 4.24 秒）并修合并格 / 字号两处误报。
- `md_validate` headings 机检重写（起始层级偏移、中文序号体系等）；`cost_library` 契约对齐（动作枚举 / 实现 / 回执三方）。
- 文学旁车一组小缺陷；内嵌 `create_pptx.py`（`office_generate format=pptx` 此前报找不到脚本）。
- 宿主：`image_gen` 失败回执带引擎信息；`memory_search` 钳制提示。
- **C1**：四个带工具的预设（code / cost / proposal / wenxue）`includeRuntimeContext` 改 true——沙箱档位与审批策略两句说明此前在 Gaea 板块会话里全丢。编程【工具面说明】按真实工具名重写，造价检索口径更正，两技能补子代理并行纪律。
- 造价三技能与使用说明书口径同步（`990a890`）；旁车三插件升版（`16f63f1`）。
- 反馈池回写脚本 `scripts/gaea-feedback-resolve.mjs`（状态迁移白名单、占位缺值拒写、原子写；自测 10 项接 verify-all）。

**实测（17:43 冷重启后活体）**：427 页 PDF → md 2.3 秒 / 58 万字（修前 20 页 78.6 秒走在线 OCR）；`xlsx_apply` 写 20 格 34 毫秒（修前 23 秒）；`file_search` 全工作区 12 毫秒（修前 168.5 秒）；样表 `xlsx_audit` 零告警。

## 五、手机端改址（`2a2f20e` / `c59d83d`）

开发机地址 192.168.100.24 → 192.168.2.71。两壳常量改址；鸿蒙壳 1.6.1 / 1000010、安卓壳 1.5.3 / 1000013 已出包（发布件在 `home/mobile/shell`，git-ignored）；手册补「改地址」四步与顺序（宿主重启必须先于发壳）。直连基底留着的口径与代价量化记档。

## 六、文档

- 上游 / 社区件 issue 脱敏稿 `docs/upstream-issues-drafts-2026-12-27.md`（`8300372`）：DeepSeek Harness 官方十条 + dsh-visio 六条；真实路径 / 项目名零出现，发前待用户过目。
- 文件工具同类调研取证稿 `docs/research/filetools-peers-2026-12-27/`（七份：`795863e` 四份 + Codex / Gemini CLI `53fb3dd` + 开源 agent CLI 六件 `fad13e7` + 编辑器型 agent 八件 `6e96d86`；内部取证件、不是对外件）与上游 glob「cwd 锚定」缺陷复现量具 `scripts/upstream-glob-anchor-repro.mjs`。
- **调研结论稿** `docs/gaea-filetools-peer-survey-2026-12-27.md`：七份取证稿对照旁车七件现行形态——横向对照八个维度、差距分档、蒸馏清单（做 6 条〔建议立「文件工具蒸馏批」，待用户令〕/ 不做 7 条 / 待拍板 4 条）。

## 七、随包配置现状（点名）

- **插件市场升级四件**（`8160368`）：dsh-boot-suite 2.16.21 / dsh-bloom-theme 0.36.0 / dsh-context 0.100.1 / 新装 dsh-visio 1.24.16（visio 四件分组工具）。
- **全局默认模型**：主补丁 `agent-default-model` = `zai-coding-cn/glm-5.4`（reasoningEffort max，用户经设置面写入）。
- **板块绑定**（`home/cordis.patch.yml`，模型中心「板块绑定」页写入）：chat → `xai/grok-4.7`（high）；code → `deepseek-account/deepseek-flash`；cost / proposal / pantheon → `deepseek-account/deepseek-flash`（high）；standard / pantheon-gaea → `zai-coding-cn/glm-5.3-flash`；wenxue → `qwenox/qwen4-heretic`（本地引擎，默认不跑、用前在模型中心点启动）。
- **自建插件版本**：gaea-cost 1.4.0 / gaea-proposal 1.4.0 / gaea-wenxue 1.6.0 / gaea-dream 1.3.3 / gaea-pantheon 1.4.2 / gaea-memory 1.3.1 / gaea-modelcenter 1.6.0 / gaea-sidebar 1.3.1 / dsh-wubi 2.5.0。
- **不在包里的装机件**：旁车与 Sculta 二进制（`runtime/bin`，由构建脚本与 `scripts/install-sculta.mjs` 产出）；本机引擎模型、签名材料、`home/storages` 数据。

## 验证

- 主树全量 `verify-all` 32 步全绿；版本守门「该升未升 0 件」；V4 测试台账 1213 / 已移植 1016 / 缺且无处置 0。
- 干净树验证 10/10 ALL GREEN（提交树 `dfa9ea6`：重装依赖、重建旁车与十一面板、静态五项、面板 + 宿主冒烟、3095 boot 冒烟；约 6 分钟）。
- 自测批：`go vet` 清、`go test ./...` 33 包 ok、25 个变异体全杀、十笔提交逐笔单独检出可构建。
- 审计补漏批：整仓 `go test` 并发两轮全绿；stdio 直连新 exe 探针（`list_files **/*.md`、bash exit=3、`rm -rf` 被闸）。

## 使用注意

1. **本机 3094 已于 2026-12-27 18:30 冷重启（用户令，发版途中）**：旁车换上 18:20 的构建（Go 源与本包 `sidecar` 相同，与 17:37 映像字节数逐一相同）；ACP 席 `clientInfo` 的 5.0.18 随冷重启带上（席连接时才对外报、开机日志不打印版本）。停机约 26 秒，开机日志零 error；qwenox 是独立实例、不受重启影响。
2. 造价 / 方案会话里上游 read / edit / write / glob / grep 与 pwsh 已屏蔽，改用旁车同名工具（`mcp__gaea-cost__*` / `mcp__gaea-proposal__*`）；其余预设的上游 glob「cwd 锚定」缺陷同在，处置待用户。
3. COM 七件不带 `workspace` 推不出即拒；`xlsx_apply` 默认不重算。
4. 手机端：更新卡装鸿蒙壳 1.6.1，在家 Wi-Fi 上重新配对；地址是 DHCP 分配，根治靠路由器静态绑定；IPv6 关闭期间证书续期续不了（窗口 2027-02-19 起、证书 03-21 到期）。
5. **`verify-all` 的旁车构建在 exe 被占用时会把三枚 exe 改名 `.exe~` 再重建**（已改名的不还原）——本次留下的三份已随 18:30 冷重启删掉；以后同样要等 3094 重启后才能删。

## 已知未决（待用户，不阻塞发版）

1. 批次 C 四件：全 V5 默认权限面保持还是编程预设改 `workspace-write`；换挂上游常驻 pwsh；文学会话工具面裁不裁；`move_file` 围栏。
2. 上游 / 社区件 issue 脱敏稿发不发、署名账号。
3. 仓库根空残留（`方案/`、`造价/`、`交互文件/`、`项目文件台账.md`）清不清。
4. fbmy5fbdcl-0（WPS 新建文档占位段）等 WPS 空闲复现——驱动 WPS / Office COM 之前先看 `office_read status`。
5. 「文件工具蒸馏批」六条（见调研结论稿）做不做。
6. V5.0.17 分支留在本地未推送（内容全在本包里），要不要单独推由用户定。
