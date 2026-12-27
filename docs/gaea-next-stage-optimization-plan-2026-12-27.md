# Gaea 下一阶段优化计划（2026-12-27）

- **输入**：2026-12-27 下午四场工具自测（方案 4 份、文学 3 份、编程 3 份、造价 3 份，共 13 份报告）、整理台账 `work/tooltest-2026-12-27/findings.md`（逐条核实记录）、同类产品调研取证稿 `docs/research/filetools-peers-2026-12-27/`。
- **核实纪律**：报告是测试会话里的模型写的。进本计划的每条都按会话日志 / 源码重核过；报告点名的 8 个 high 里 **4 个不是报告说的那个问题**（fork=测试在首轮进行中调的；429=三个测试场同抢一个智谱账户；send_message TRANSPORT=续轮回落到没启动的默认模型引擎；workflow null=子代理没调 structured_output 或死于 429）。
- **执行口径**：批次 A / B 我方代码，本计划落盘后即开工；批次 C 是配置与产品决定，列默认建议、等用户一句话；批次 D 上游 / 社区件，出脱敏稿等用户过目；批次 E 是调研蒸馏，按总结文档取舍。**3094 重启等用户口令。**

## 一、我方缺陷与改进（批次 A：阻断与契约）

| # | 项 | 核实的事实 | 修法 | 验收 |
|---|---|---|---|---|
| A1 | `office_generate format=pptx` 缺 `create_pptx.py` | V5 只内嵌 `create_docx.py`；V4 原件 `wubigrok\internal\app\bundled\pptx\create_pptx.py`，移植漏件 | 内嵌 + 登记 `bundledSkillScripts`；V4 测试随码移 | `office_generate format=pptx` 出件；单测覆盖内嵌表 |
| A2 | COM 实时档七件围栏全判「工作区外」、默认落点写进安装目录 | 工作区根 = `SetOfficeComWorkRoot(workRoot)` 启动时定死（=宿主仓库根），不随调用更新 | 七件改走每次调用的锚：显式 `workspace` > 同调用绝对路径 `InferWorkspace` > 推不出即拒；围栏、默认落点（`交互文件/`）、渲染落点同锚 | 太化南厂 / 丰宁工作区内文件能开；仓库根不再长 `交互文件/` |
| A3 | `cost_library` 契约 | `quota_dump` 在枚举却报未知 action；回执指路的 `rollback` 不在枚举；`measure_add` / `dict_*` / `import_commit` 不认 `dry_run`；`save_items` 名称不一致报成「单位不一致」；`measure` 缺 `name` 报内部错误 | 枚举 / 实现 / 回执三方对齐；`dry_run` 要么生效要么点名不支持；报错指出真正不一致的字段；缺参走参数校验 | 五条各一条单测 |
| A4 | 回执契约一组 | 越界参数静默钳制（`read_file limit` / `chart_gen` 尺寸与 dpi / `map_figure zoom` / `proposal_search limit` / `doc_render dpi` / `memory_search limit` / `style_report k`）；`file_search` 早停口径；同类硬伤逐条全打（`longdoc_verify layout` 99 条空白页列两遍、`md_validate images` 200 条同一缺失）；`office_selection` 无活动文档文案；`cad_ask` 对 docx 的报错自相矛盾；`xlsx_recalc` 传 docx 空转 60 秒才报「被占用」；`format_convert pages=1-501` 不拦、无 output 回灌 130 万字符；`ocr` 大图 94 秒后报「引擎不可用」；`cost_project items` 对不存在的项目报「暂无清单行」 | 钳制回执加「已钳制 X→Y」；早停回执写「已扫描 N 个、达 max_hits 停止」；同类硬伤聚合 + 明细落文件；非 xlsx 毫秒级拒；页数上限真拦；超阈值文本结果必须给 output（否则落盘只回路径与摘要）；OCR 按真实原因分类并快速失败 | 逐项有单测或活体复核 |
| A5 | 文学旁车小缺陷一组 | `quality_check` 孤儿卡拿显示名全串匹配；不存在的书 `ok:true`（不验目录存在）；`briefing timelineTail=0` 回落 20；`chapter_write min>max` 不报配置矛盾；`tail_chars=-1` 静默忽略；`style_report k` 越界；`baseline` 字段实为差值；`character_import` 报原始 SQL | 去括号备注取主名；入口验书目录；0=不附；配置矛盾即拒；越界即拒或 notice；改名；改文案 | `wenxue_v4_tools_test.go` 补用例 |
| A6 | 文件工具两处 | `write_file` 短行 30 连重复漏拦、体检报 0%；`edit_file` 不带 revision 并发写无提示 | 退化检测把短行纳入；描述点明「并行写同一文件必带 expected_revision」 | 单测 |
| A7 | `md_validate` 机检 | headings 要求「编号段数 == 标题级别」且不做起始层级偏移、「1.」带句点当两段；行首恰为「表 N-N」的那行里的引用被判未引用；不认中文序号跳号 | 起始层级偏移；句点编号；题注行判定排除行内引用；中文序号 | 单测带负向对照 |
| A8 | 宿主半边文案三处 | `image_gen` 失败只回 `fetch failed`；编程预设【工具面说明】点名未装配的 `tool_document` / `exit_plan_mode`；造价预设写「没有〈语义〉召回」而检索会返回〈语义〉命中 | 回执区分未配置 / 未启动并带引擎名；说明标「按需装配」或删；删掉与实现不符的说法 | 热重载后活体核 |

## 二、性能（批次 B）

| # | 项 | 核实的事实 | 修法 | 目标 |
|---|---|---|---|---|
| B1 | `xlsx_apply` 吞吐 | **每次调用后隐式跑一遍 LibreOffice 重算**（`notes.go:17` `xlsxAfterEditNotes` → `xlsxedit.Recalc`）——1.1 MB 簿写 20 格 23 秒的主因；op 上限 20 写死（`xlsxedit.go:243`）且未文档化 | 隐式重算改 opt-in（`recalc=true`；重算另有 `xlsx_recalc` 这道门）；上限提到 200 并写进描述；加 `ops_file`；各 op 字段表进描述 / help | 200 个 op ≤ 30 秒；20 格不再触发重算 |
| B2 | `office_batch` 6.6 秒/份 | 逐文件拉 soffice（`officebatch.go:102`） | 一次 soffice 调用转多文件；回执写明收到几个路径 | 20 份 ≤ 20 秒 |
| B3 | `file_search` 全工作区 168.5 秒 | 逐个读扫描件 PDF 文字层才知道没有；串行 | 「无文字层」判定按（路径、大小、mtime）缓存；多文件并行扫描；默认跳过 `.gaea/renders`、`.gaea/versions` 等工具产物目录 | 常用词 ≤ 3 秒 |
| B4 | `format_convert` PDF→md | 造价场 3.9 秒/页、方案场 206 毫秒/页——两份 PDF 走的路径不同，**待核**是哪条（文字层直抽 / OCR） | 文字型直接抽文本层、无文字层才 OCR；多页并行 | ≤ 0.5 秒/页 |
| B5 | `xlsx_audit` 31 秒、`longdoc_verify provenance` 125.6 秒、LibreOffice 任务并发无吞吐收益 | 实测属实，未逐行核 | 审计并入重算同一遍或流式读；provenance 多模式一次扫描；LibreOffice 任务显式排队、回执带排队时长 | 按造价场建议第 8 节基线 |
| B6 | 工具回执带耗时 | 三场都靠时间戳夹逼测速 | 旁车回执统一带 `elapsed_ms`（先做重活：recalc / audit / render / convert / search） | 回执可见 |

## 三、配置与产品（批次 C：等用户一句话，括号内是我的默认建议）

| # | 项 | 事实 | 选项 |
|---|---|---|---|
| C1 | 默认权限面 | 主补丁 `permission` 行 `defaultPreset: danger-full-access`（沙箱关、审批 never、无注释），近两天 89 个根会话全在此档；上游有 Windows 文件沙箱（`dsh-pwsh-sandbox` 在装） | 保持全访问，但让模型知道当前档位（建议）；或编程预设改 `workspace-write`——改前先实测沙箱下我们的工具链 |
| C2 | 子代理额度 8 | 「安全并发 2–3」是三个测试场同抢一个账户时的数，不是系统属性；上游已有 5 次退避重试 | 保持 8，技能写「按账户速率、并行 ≤3 路」（建议）；或下调额度 |
| C3 | 旁车拿不到会话工作区 | rc.2 / rc.4 的 mcp-client 无 roots、上游拉子进程抹 `DSH_*` | 先走旁车侧全面走锚（= A2，建议）；宿主侧在 MCP 调用里带工作区要动上游，作为上游 issue |
| C4 | pwsh 每次约 450 毫秒冷启动、块内串行 | 上游自带常驻版 `tool-pwsh-persistent@0.3.0-rc.4` 在装没挂 | 试挂常驻版（需冷重启验证） |
| C5 | 文学会话挂着 Visio 四件 + cua | 与 wenxue-workbench 技能「不装配办公域工具」的声明矛盾 | 按板块裁剪工具面 |
| C6 | `move_file` 目标侧无工作区围栏 | 测试把工作区文件移到了桌面；`bash` / `write_file` 同样不受工作区限制——与全访问档一致 | 不加围栏，回执提示「已移出工作区」（建议）；或写类工具统一限工作区 |
| C7 | 能力自检 | 缺脚本 / 未绑定引擎都要调了才知道 | `gaea doctor` 式自检：LibreOffice、WPS / Office、OCR、识图绑定、Python 模块、内嵌脚本清单 |

## 四、上游 / 社区件（批次 D：出脱敏稿，发前用户过目）

- **上游 glob 的 cwd 锚定缺陷**（勘误「中文路径缺陷族」）：带目录段的 pattern 相对会话目录锚定，`path` ≠ 会话目录时恒回空，ASCII 目录名同病，master 当日未修。编程 / 文学 / 聊天预设仍受影响。量具 `scripts/upstream-glob-anchor-repro.mjs`。
- **dsh-visio@1.24.16**：`connect_styled` 的 `allow_cross_shapes` 放行分支不校验 `user_approved`（**安全闸，优先**）；schema 与实现三处不一致（`points` 可选却强制、`set_end_direction` 的 direction、`guide` 的 which）；page 越界静默、零尺寸静默、dpi 区间未声明；写操作返回整页形状列表；`.bak` 无上限累积。
- **dsh-tool-workflow**：`agent()` 失败只回 null 不带原因；容量不足抛 WorkflowError 终止整个脚本（与描述「抛错的 thunk 归 null」不符）；无并发上限参数。
- **dsh-tool-subagent**：`send_message` 唤醒的续轮回落到根会话最初的模型选择，不沿用子会话模型。
- **dsh-tool-goal**：描述里的「需人类请求」「最小轮数」门禁与实现不符（可配项只有 `blockedAfterConsecutiveRounds`）。
- **tool-fs-search grep** 无总字节帽（250 条 × 600 字节 ≈ 139KB 进上下文）；**tool-schedule** DTSTART 漏 `T` 的报错指向；**MCP 资源工具**发现不了服务器名、-32601 直接透传；**dsh-genui** 字符串 spec 描述说会失败实测被接受；`sidebar_open` 排队与投递无法区分；`cua.listApps` 的 displayName 是 exe 路径；`write` 隐式建父目录未说明。

## 五、不做（核实后不是缺陷）

- `subagent_fork`「未继承」——在根会话首轮进行中调的，上游文档写明不继承进行中的轮次。
- `send_message` TRANSPORT / `workflow` 大面积 null / 「安全并发 2–3」——环境与测试设计：默认模型指向没启动的引擎、提示词「不要调用任何工具」与 `structured_output` 冲突、三个测试场同抢一个账户。
- `.invalid` 域名报 ECONNRESET——本机 TUN 的形态。
- `vision` / `image_gen` 引擎不可用——默认不跑，用前在模型中心启动。

## 六、调研蒸馏（批次 E：取舍见 `docs/gaea-filetools-peer-survey-2026-12-27.md`）

进 A / B 的：钳制与截断明示（Claude Code 的 PARTIAL 提示）、同类问题折叠（chart_gen 范式）、回执带耗时（三场共同诉求）、大结果落盘 + 预览（opencode / Crush / Goose 的 spill）、越界即拒（ wenxue-workbench 原则）、LF 视图匹配 / 行尾保持（已有）。候选举例：`edit_file` 的 `dry_run`（官方 filesystem server）、读文件按 token 封顶、并行写同一文件的互斥提示、Windows 保留设备名 / 尾点尾空格特检、回收站删除。

## 七、实施顺序与生效方式

1. A1 → A2 → B1 → B2 → B3（旁车 Go；重建 exe，冷重启生效）
2. A3 → A4 → A6 → A7 → A5（旁车 Go 小修，带单测）
3. A8 + C1 的「让模型知道档位」+ C2 的技能口径（主补丁 / 技能；热重载或冷重启）
4. B4 → B5 → B6（性能，逐项量测）
5. 批次 D 的脱敏稿；批次 C 等用户定后做
6. 收尾：`verify-all`、三 exe 重建、提交、progress / todos、发布记录并入 V5.0.17

每批提交前跑 `go vet ./...` 与所涉包的 `go test`；活体项（COM 围栏、pptx、xlsx_apply、office_batch、file_search）冷重启后复核。
