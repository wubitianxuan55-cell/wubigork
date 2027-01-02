# gaea-sidecar — Gaea V5 造价旁车（Go / MCP stdio）

V4 造价域引擎的 V5 旁车形态：一个 exe，经 MCP stdio 按 `serverName=gaea-cost`
把工具挂进 DSH 会话（工具全名 `mcp__gaea-cost__<tool>`）。系统规划
`docs/gaea-v5-system-plan-2026-12-12.md` §3.10 定的落点。

## M2.1 范围

- `cost_project` 只读统一读口（projects/items/summary/quotas/quota/resources/bills）
- 检索：起初只有关键词路（向量依赖传 nil）；**2026-12-26 起接通混合路**——编码精确 →
  关键词 → 向量 → 融合 → 精排（`semantic.go`：惰性读模型中心绑定、引擎按需叫醒；没绑定 /
  引擎起不来时退化关键词路，回执如实注明）

## M2.2 范围（2026-12-12）

- `cost_project_apply` 写入口（create_project / update_rates / save_items），从 V4
  逐字移植（含写前硬闸：同批编码唯一、计量标准身份契约、工程量>0、定额存在性、
  行行挂定额、整批拒绝）。
- **confirm 写入闸（V5 对 V4 的唯一行为偏离，原因：DSH 当前权限预设对 MCP 工具
  自动放行，V4 的 PersistWrite 审批 + hardAsk 确认卡在宿主侧不兜底）**：三个
  action 默认预演（完整写前校验、不落库、回预演回执），`confirm:true` 才正式写；
  persona 顶部说明写明「预演 → 用户确认 → confirm」纪律。
- `cost_audit` 只读确定性机检（行级硬检 + 资源悬空修法骨架 + 数据指纹 + 跨项目
  查漏 + 规格档/跨地区信息项），MCP 注解 readOnlyHint=false/true 如实标注。
- 服务模式改**读写**打开（V5 库为 V5 自有数据）；schema 版本不对仍拒绝服务。
- 副本库验证记录：预演/confirm/硬闸拦截/写入 2 行/#31 id 续号/audit 全绿/写后
  现算 410,800.00，生产 V5 库零写入（副本已删）。

## V5 造价库（2026-12-12 用户拍板：V5 重新复刻打造、数据迁移）

V5 自建造价库落在 **`home/storages/gaea-cost/Hephaestus.db`**（DSH 数据家内，
不入库），schema 复刻 V4 迁移链（V1..V47）。服务不再读 V4 AppData 库——
两库自迁移时刻起各自独立演化，V4 原库不动、只读可查。

```bash
# 建库（全新 schema）
runtime/bin/gaea-cost-sidecar.exe -provision
# 从 V4 迁移 gf_* 数据（拷贝后逐表对数 + foreign_key_check，任一不过即失败）
runtime/bin/gaea-cost-sidecar.exe -migrate-from "C:\Users\wubi\AppData\Roaming\gaea\Hephaestus.db"
```

迁移口径：只搬源库 `sqlite_master` 里全部 `gf_*` 表（造价域边界=表名前缀；
V4 旧面 `cost_*` 与其余域不迁），逐列 `INSERT OR REPLACE`、单表事务，同步
`sqlite_sequence` 水位保 AUTOINCREMENT 续号。2026-12-12 实迁 12 表 8079 行，
#22 现算汇总与 V4 库读数逐位一致（人材机直接费 2,684,838.64 / 管理费 134,241.93）。

路径解析链：`-db` → `GAEA_COST_DB` → `$DSH_HOME/storages/gaea-cost/Hephaestus.db`；
都不设即报错退出（不回退 V4 路径）。

## 来源与同步规矩

`internal/` 下的内核包（`db/ strutil/ vecindex/ workcost/ wspath/ fileutil/
retrieval/ proposal/ docmd/ xlsxedit/`）逐字节拷贝自 V4 仓库 `C:\AI\wubigrok`
（2026-12-12），仅做机械改动；其余是移植层或 V5 自有包，见下表与「V5 自有修订」。
2026-12-13 逐文件复核：导入路径与行尾归一后内核包全部一致，唯一声明偏离是
`proposal/assets.go`（见表）。机械改动：

1. 导入路径重写 `github.com/gaea/gaea/internal/gaea/X` → `gaea-sidecar/internal/X`
2. 只拷非 `_test.go` 文件；`workcost/testdata` 未拷（`retrieval` 包 M3.1 起已拷，
   供方案语义缝后续接线；当时仅测试引用故未拷）

| sidecar 目录 | V4 来源 |
|---|---|
| `internal/db/` | `internal/gaea/db/`（schema 47 版迁移链 + `schema_version.go` 旁车新增） |
| `internal/strutil/` | `internal/gaea/strutil/`（含 embed 的 `output_budget.json`） |
| `internal/vecindex/` | `internal/gaea/vecindex/`（workcost 的向量索引 + 后台索引器；2026-12-26 起造价 main / 面板面各跑一份索引器，`Indexer.SetModel` 随绑定换标签整库重嵌） |
| `internal/workcost/` | `internal/gaea/workcost/`（领域内核，只依赖 db 句柄） |
| `internal/costtools/` | 移植层：V4 `internal/app/office_cost_tools.go` 的 cost_project + 帮手函数，重接线 `hubWorkcostStore/costSearcher` → 注入的 `store/searcher` |
| `internal/wspath/` | `internal/gaea/wspath/`（当前唯一引用方=`officetools` 的 COM 实时档工具） |
| `internal/fileutil/` | `internal/gaea/fileutil/`（`encoding/` M3.1 前随办公编辑链已拷；顶层 `atomic.go`、`corrupt.go` 同源） |
| `internal/retrieval/` | `internal/gaea/retrieval/`（M3.1 拷入 embed/rerank 本地客户端；2026-12-26 加 `wake.go`：回环引擎没在听时经宿主唤醒口〔127.0.0.1:8740，一行 `wake <kind>`〕叫醒；方案 main 注入 `SemanticSource`，模型中心绑定 embed/rerank 后启用语义路，未绑=关键词路如实退化） |
| `internal/proposal/` | `internal/gaea/proposal/`（M3.1，方案库引擎；导入路径改写两处：wspath、retrieval。**一处声明偏离**在 `assets.go`：图片读口径按 V5 P1-①，相对路径 Clean 后允许 `../` 指向来源目录外的兄弟目录、绝对路径直通，不再要求落在来源目录内；其余 8 文件与 V4 一致） |
| `internal/diagtools/` | 移植层（M3.3）：V4 `builtin/{diagram_gen,chart_gen,site_plan,figure_layout,pyresolve}.go` 图件三件，机械改写=包名/导入/tool.WrapText→裸串/hideBashWindow→proc.HideWindow/resolveIn→P1-① 口径；echart_render 未迁（Wails 壳依赖），描述内 echart_render/vision 指引改 V5 口径 |
| `internal/docmd/` | `internal/docmd/`（M3.4，20 文件：md/docx/pdf 解析渲染、soffice/wps 链、OCR；仅 proc 导入改写） |
| `internal/longdocs/` | 移植层（M3.4）：V4 `internal/app/{office_longdoc_tools,office_longdoc_verify,gaea_export,docx_script_caps,bundled_skills,gaea_pdf,gaea_pptx}` 长文三件+交付导出链，App 接收器剥离/gaeaCwd→包级 workRoot/spaces.ExportsDir→workRoot/.gaea/exports；ink 门加 docx 直入（内部渲染，doc_render 工具未迁）；manifest init/set 与 build 落 confirm 闸 |
| `internal/wenxues/` | 移植层（M4.1）：V4 `internal/app/{wenxue_tools,wenxue_book_build,wenxue_funnel,wenxue_gallery,wenxue_chapter_images,wenxue_numeral}.go` 文学 24 工具 + md_validate 共 25 件（含图件/数字帮手；2026-12-19 对账更新），wenxueWorkspace→包级 workRoot（书=文学会话工作区）、builtin 会话围栏本地复刻、charlib 缝、book_build 走 longdocs 交付链（confirm 闸）；image_gen/ocr 装配面（wenxueBaseTools）不迁 |
| `internal/characterlib/` | **只读瘦客户端**（M4.1，声明偏离）：V4 本体 1568 行不整体搬（依赖 types/whisper/assistant 拉链过宽），按同名列序/同签名复刻 Get/FindByName/List；库只读不回写（V4 同红线），写入仍由 V4 维护、V5 经 -migrate-charlib-from 整库快照同步 |
| `internal/proposaltools/` | 移植层（M3.1）：V4 `builtin/proposal_tools.go` + `proposal_maintain_tools.go` 六工具，重接线见包头注释（store 注入/语义缝 nil/路径 P1-① 口径/confirm 闸双组/未开通工具指引改写） |
| `internal/xlsxedit/` | `internal/office/xlsxedit/`（随办公编辑链拷入；仅 fileutil/proc 导入改写，8 文件与 V4 一致） |
| `internal/officetools/`（2026-12-14 增量） | 移植层：V4 办公工具族 15 件——无头八件（docx_apply/pptx_apply/office_generate/format_convert/doc_render/md_validate/ocr/office_batch）+ COM 七件（office_open/read/edit/render/save/close/selection）；缝与偏离见下「文档工具族（2026-12-14）」节 |
| `internal/filetools/` | **V5 新包**（2026-12-27）：造价/方案屏蔽上游 read/edit/write/glob/grep/pwsh 后的文件工具族七件 read_file / edit_file / write_file / list_files / move_file / file_search / bash，两旁车同组注册。read_file / edit_file / write_file / move_file 逐字移植 V4 `builtin/` 对应件（CAS、文件锁、原子写、编码保持、三档行匹配、跨卷回退、占用预检）；list_files / bash / file_search 新写（bash 蒸馏 V4 的 Job Object 进程树收尾、有界输出、递归删除硬闸、heredoc 截断检测）。当日审计修订见下「V5 自有修订（2026-12-27）」 |
| `internal/panelface/` | **V5 自有**：面板 HTTP 面的回环地址硬闸（`RequireLoopback`）与请求 Guard（三个面板守护共用） |
| `internal/docxedit/` | `internal/office/docxedit/`（2026-12-14 文档工具族：docx 修订制手术 ApplyTrackedReplace/AcceptChanges/RejectChanges，含测试） |
| `internal/ooxml/` | `internal/office/ooxml/`（docxedit 底座：OOXML 解包打包与 run 级操作，含测试） |
| `internal/pptxedit/` | `internal/office/pptxedit/`（pptx run 级替换 rPr 原字节继承 + LocateText，含测试） |
| `internal/anchor/` | `internal/office/anchor/`（内容 revision 锚 Rev1——doc_render 渲染缓存键） |
| `internal/omml/` | `internal/office/omml/`（WPS 公式预转 math 腿：ops 里 $…$/$$…$$ 直转 OMML，fail-soft） |
| `internal/comhelper/` | `internal/office/comhelper/`（COM 实时档 helper：内嵌 OfficeHelper.cs 运行时经 csc 编译、行协议 client、WPS/Office 注册表探测；缓存根 %LOCALAPPDATA%\gaea\office-helper 与 V4 共享同哈希） |
| `internal/ocr/` | `internal/ocr/`（Herdsman OCR/文档解析 HTTP 客户端 /v1/ocr 与 /v1/documents/parse；netclient 一处缝换普通 http.Client） |
| `internal/mcconfig/` | **V5 自有**（2026-12-14 能力消费接线）：模型中心共享配置读取器——config.json 七路能力绑定 + engines.json 引擎行（engines 嵌套键），vision/ocr/semantic/cad_ask 四处共用 |
| `internal/vision/` | `internal/gaea/vision/`（本地识图：OpenAI 兼容 chat/completions + base64 image_url，识别链逐字；运行时解析缝=模型中心「识图」绑定 mcconfig.EngineForCapability，未绑定如实报错；含 httptest 测试） |

V4 侧这些文件变更时**人工同步**：重拷 + 重放同样的机械改动 + `costtools/`、
`proposaltools/` 逻辑比对。V4 仓库保持只读，V5 不反向改它。移植层（`costtools/`
`costlib/` `officetools/` `proposaltools/` `wenxues/` `characterlib/` `longdocs/`
`diagtools/`）带 V5 修订：从 V4 整文件重拷会冲掉，重拷前先对照包头的 V5 注记与
下面这节。

**2026-12-16 用户拍板：内核包逐字节一致约束解除**——V5 可直接在 workcost /
docmd / xlsxedit 等内核包上做优化迭代（025A 实测优化批起）；每处变更带包头
「V5 修订」注记并记入下方「V5 自有修订」，V4→V5 再同步从「重拷 + 重放机械改动」
改为**逻辑比对**（对照包头注记逐处合入）。物理上两仓本来就是独立拷贝（V4 原件在
C:\AI\wubigrok，V5 副本在 sidecar/internal，2026-12-12 拷入），V5 改动不触碰
V4 源码树与 V4 库。

### V5 自有修订（2026-12-13 审查）

- `internal/panelface/`：面板 HTTP 面只绑回环地址 + 请求 Guard。
- `internal/dbcopy/`：`ReadOnlyDSN`（`mode=ro` 只认 `file:` 前缀 DSN，裸路径后不生效）、`SameFile`。
- `internal/characterlib/`：只读 DSN；全列 `COALESCE`（迁移补列出的 NULL 不再让整行读取报错）；`Close()`。
- `internal/wenxues/`：写族书锚检查（多书书库下不给 `book` 即拒）、工具调用串行 + panic 兜底、
  `timeline_append` 读失败即中止并原子写。
- `cmd/gaea-wenxue/migrate.go`：源库与目标库是同一文件即拒；快照先落临时库，对账/补列后才换入，
  旧目标改名 `.bak-<时间戳>`。
- `cmd/*/httpface.go`：面板 HTTP 面（造价/方案/文学），V5 独有。

### V5 自有修订（2026-12-16 025A 实测优化批）

025A 轮（太化南厂成本测算重编，10 轮实测 3 轮数据源口径返工）的逐条审计落地，
逐条审计结论见当轮会话记录；同步文本批（预设行 / 四技能 / 使用说明书）同批改：

- `costtools/costproject.go`：检索口径文案与实际一致（字面 + 别名展开，删〈语义〉
  宣称——工具描述 / schema / 无匹配文案 / clViaNote 图例四处）；quotas /
  resources 无匹配给词面相近候选（检索词切字片多路查询并集 Top 5，本文件自实现）。
  （2026-12-26 向量 / 精排接线后这四处改回：重新交代语义召回在、引擎未就绪时回执注明只走了字面。）
- `workcost/intake.go`：同名归并含量 diff 上限 6→10（多档定额的小额差异易截断，
  演练回执的同名归并段是差异的唯一显形处）。
- `docmd/office.go`：xlsx→md 一行格子全空不再输出成空表行；表头随首个非空行前移
  （025A 的 1216 清单转 md 152KB 大半是空行噪声）。
- `xlsxedit/recalc.go`：固定 60s 超时改 `GAEA_RECALC_TIMEOUT` 可配（10~600，
  缺省 60；600 与旁车 MCP 行 toolCallTimeoutMs 预算对齐）。
- `xlsxedit`（xlsxedit.go Op + apply_one.go）：新 op `set_row_outline`（行大纲
  折叠分级 level 1~7 + hidden 收起/展开；excelize 无清除大纲的公开 API，改分级
  换 level 重设——分级折叠不再整簿脚本重写工作簿，excelize 保存丢公式缓存值的
  老坑由 xlsx_apply 保存后自动重算兜住）。
- `officetools/recalc.go`：~$ 锁文件占用预检（命中直接报占用根因，不进重算）+
  超时回执点名占用并指引 GAEA_RECALC_TIMEOUT。
- `costlib`：`quota_dump` 新 action（按专业导出全部定额+含量行 JSON——025A 一轮
  44 次逐条 quota 轮询的替代）；measure_add 批量 `measures` 数组（一次确认）；
  compare_bills 的 baseline 支持直接给另一份三级树测算簿（两簿清单对清单）；
  import_project 演练新增「同码多档」点名（同码不同清单含量不同，落库后档覆盖
  前档此前无显形）+ 拒收预告补借码提示（measure_borrowed）。
- 同步文本批：cost 预设行（库被否定锚定分支 / 五句确认含数据源基准 / 记忆空
  fallback→工作区口径卡）、四技能 + 使用说明书文首注记按当前工具面重写（xlsx
  三件 / format_convert / COM office_edit 均已开通；move_file 未开通→write 绝对
  路径正名）、同码多档警示入 cost-estimate 易错点、十项口径表加第 11 项
  「含量真源」。

### V5 自有修订（2026-12-23 丰宁 2632 实测反馈批）

《软件使用反馈与优化建议_20261223.md》（丰宁皮革土壤修复项目 R1–R16 多轮
编制与重审的一线反馈）逐条代码审计后落地；前两轮（025A / 025 修订轮）已否
项照旧维持。工具层五处 + 文本批：

- `xlsxedit`（Op + apply_one.go）：六个版式原语 op——`copy_row_style`（按原型
  行整段刷样式，可 copyHeight/copyOutline 连行高与大纲级别）、`set_print_area`
  （内置定义名 `_xlnm.Print_Area`，range="auto" 按实际内容范围）、
  `set_auto_filter`、`set_data_validation`（list 下拉 / decimal·whole 区间，
  追加式）、`set_row_height`、`set_sheet_props`（OutlineSummaryBelow 折叠方向）。
  反馈 A1/A2 的主修：R14/R15 为刷版式被迫 openpyxl 整簿脚本，样式错位残留
  静默损坏三色规范——此后版式修复全走 op 原语。
- `xlsxedit/structure.go`（新）：三级树结构体检引擎——A 列序号连续性
  （清单 n / 定额 n.b / 明细 n.b.k）、疑似缺序号、大纲级别×行型（1/2/3）、
  行型内样式与原型行（众数样式 ID）比对、折叠初始态；`officetools/audit.go`
  渲染「结构体检」段（每类给总数 + 样例行）。
- `officetools/audit.go`：版面段扩成深检——打印区/筛选/数据校验覆盖实际内容
  范围（模板扩行停在旧行数）、合并格压数据区、wrap 长文本行高估算、数字格式
  把 (0,1) 小数显示成 0（`#,##0` 显示 0.05 的坑，反馈 B3 的「人眼半边」）；
  反馈 D1 主修。
- `workcost`（workbook_recon.go + projectimport_sheets.go）：演练对账新增
  「换算系数×单位族」红牌（期望系数 = 清单基数 ÷ 定额基数，偏离 ≥5 倍点名并
  按缓存值估金额影响——反馈 B4 主修，丰宁 100m² 填 F=1 错 600 万）与
  「量纲不同族」确认（m³ 挂 m² 一类，B5 部分）；清单表按名称关键词识别
  「暂列金额/暂估价/计日工/总承包服务费」备查行，自动跳过不进清单直接费
  （反馈 B2 主修，7 行暂列报对账差 319 万）。
- `costlib`（pricered.go 新 + library.go + schema.go）：演练回执「缺价红牌」
  独立段（0 价从对账不平拆出，按受影响清单合价排榜、带消耗量——反馈 A3
  主修）；`export_receipt=true` 演练全量清单落 `.gaea/work/receipts/*.json`
  （反馈 B1 主修，终端逐段 12 条截断的出路）。
- `docmd/render.go` + `officetools/docrender.go`：pages 支持多段一次调用
  （"1-3,10,46"，逐段 pdftoppm、去重合并）；渲染前只清本请求区间的旧页 PNG
  （同 rev 共享目录的并行/连发调用不再互踩——反馈 E2 的 page not found
  根因修复；全档渲染与 longdocs 语义不变）。
- 同步文本批：cost-estimate（工具面注记重写 / 0 价红牌纪律 / 系数守恒补机检 /
  单资源定额人工口径必确认 / 信息价 CSV 清洗入库路径 / 备查行口径 / 修订纪律
  加「版式只走原语」/ 两道门加红牌项 / 费率显示格式更正）、playbook（工具面 /
  两道门 / 版面先行）、soil-remediation-costing（询价待办改红牌口径）、cost
  预设行工具面句、使用说明书（样式复制改指 copy_row_style / 交付门清单加
  结构体检行）。

  审计更正反馈一处与事实不符：费率解析读 `RawCellValue` 存储值、显示格式从不
  参与（0.00015 吃零的历史决策）——「改 0.00% 才识别」的真实修因是重算出了
  缓存值；显示成 0 只骗人眼，由版面深检的「数字格式吞小数」项管住。

  记档不立项（含前两轮已否维持）：价格状态/置信度 schema 字段（共享 schema
  迁移牵 V4，待拍板）、综合单价统计离群黄牌（噪声面先看系数规则实战）、
  名称语义错套 INFO（intake same/near/param 已有体系）、单资源人工缺失机检
  （纪律条已入技能）、语义检索接线（预留位在、接 embedding 规模大——2026-12-26 已接，见 M2.1 节）、信息价
  内置数据集与单位换算（数据工程；bulk_price/import 链可承载用户已爬 CSV）、
  项目级快照/检查点与 scorecard（操作级证据卡+文件基线已全覆盖）、~~move_file
  （025A 已否）~~（2026-12-27 已移植进文件工具族，见「V5 自有修订（2026-12-27）」）、
  记忆确认卡（025A 已有出路）。

### V5 自有修订（2026-12-24 太化南厂 2631 基坑支护实测反馈批）

《软件使用不足与优化建议-20261224（基坑支护工艺专项方案）》是一次真实编制
（10 自绘图、3 轮版式返工、口径清理）的一线反馈，逐条对照代码与调用日志
（`home/logs/gaea-proposal/calls-*.jsonl`）后落地。工具层五处：

- `wspath/resolve.go`：会话工作区锚原语——`InferWorkspace`（绝对路径向上推：
  含 `.gaea` 且带工作区特征之一，排除用户主目录）、`CallAnchor`（同一次调用里
  从指定参数推工作区，多会话共用单例不留粘滞）。根因：旁车是宿主开机拉起的
  常驻单例（rc.4 的 mcp-client 无 roots），启动根=宿主根 `C:\AI\Gaea`，旧口径
  「相对路径锚启动根」把交付物静默写到了宿主根（当晚 22:44:43 的调用即此）。
- `officetools`：路径基 `pathBase`——读=锚 > 启动根 > 原样；**新文件落点=相对
  路径且推不出工作区即拒**（`ErrNoWorkspace`，回执给改法）。doc_render 页图落
  文档所在工作区的 `.gaea/renders/`（推不出才落启动根），回执带 `source` /
  `renders_dir`；office_generate 带 `workspace`、模板说明与回执绝对路径；
  md_validate 新增 `tone` 组（内部口吻词，与 provenance 共用 `LdvTonePatterns`，
  不点名不跑）。`docx_apply` 等原地改路径仍按启动根（读语义，记档）。
- `longdocs`：内置模板加 `技术方案（正式）`/`技术方案（精简）`
  （`BuiltinDocxTemplates`，作 `normalize_template` 缺省层）；登记模板目录跟
  会话工作区（`.gaea/templates/docx/`，报错列出找过的目录）；相对 output_path
  须带工作区锚；`title_in_body`（文档标题不再拼成一级标题：有封面只上封面、
  无封面作正文首行）；回执带整册绝对路径与每张图的落纸读数 `images_detail`
  （像素 / 原生尺寸 / 插入宽度 / 有效 ppi / 缩放，`FormatImageMetrics` 给 ⚠）；
  manifest 章节加 `words_range`、回执写字数口径（只数汉字）；provenance 改
  **逐段扫描**（块间不拼接——旧版把上节末「回填完成」与下节标题拼出「成本」
  假命中）、命中带位置（第 N 段 / 表 K·行 M）与上下文、`allow` 白名单（短语级
  / 语境级）、否定语境按分句、ASCII 词边界、`tone=true` 内部口吻词扫描。
- 内嵌 `create_docx.py`：两档模板与 `--print-schema` / `--check-template`
  （字段级校验，错模板 exit 3 不再带病出档）；`--title-in-body`；表格——编码/
  数字格整格不折行、小表（≤15 行）整表同页、表后衬底空段只留「后接另一张表」
  与「全文末块」（此前每表必加，叠上章标题另起页就是只有页码的空白页）；图满
  版心（模板 `imageWidth: text`，以有效分辨率 ≥150ppi 为限）；`images_detail`。
- `diagtools`：diagram_gen 缺省不画图内标题（`show_title=true` 才画，title 仍作
  .drawio 页名——与正文题注双标题的根治）、节点折行数字量纲片段（「-9.0 m」）
  整体不拆、回执带每节点折行结果与图中文本清单；chart_gen / diagram_gen 回执
  带 `print_scale`（按 16.6cm 版心插入后的图内最小字号），跌破 6.5pt 并入警告。
- 连带：`wenxue_book_build` 显式带书库根当工作区锚（相对落点新规的回归，全量
  测试抓到）。`docmd.PDFWord` 补 Y 坐标（分页实测量具用）。
- 测试：`bundled_docx_layout_live_test.go`——LibreOffice 真渲染 + pdftotext
  词框量「表尾离页底余量」，场景按 k/r/d 三道步长铺满页底区间；每个测试自带
  余量断言，场景集没覆盖到触发位置时直接报「量具没有牙」（旧版 16 个偶数场景
  恰好全跨过一行宽的触发窗口，负向自测不红才发现）。

  对报告的更正：doc_render「绝对路径也找不到」是误判（文件被写到了宿主根）；
  diagram_gen 分列的触发条件是画布高宽比不是节点数；chart_gen 回执原有静态
  落纸提示；md_validate 原本没有任何词表检查。

  记档不立项：任意 docx 的目录页码原地重写（待拍板）、自绘图通用自检脚本模板
  与文本压线检测（5.3——文本与线条交叉有意不报）、图签模板（5.4）、provenance
  对插图自动 OCR（6.2 第 4 条，技能仍要求按图中文本清单人工核）、tone 命中的
  替换建议（6.3）、diagram_gen 节点 >9 的紧凑布局（5.2 第 3 条，技能改为先
  拆图或改横向）。

### V5 自有修订（2026-12-27 文件工具切换 + 审计补漏批）

用户令两道：「对各个的工具移植和优化进行一轮审计，查缺补漏」「V4 的工具测试
有没有一起移过来，要一起移植过来」。移植代码逐字保真，审计钉出的是三类：
真缺陷一批、面向模型的口径漂移、守门盲区。逐件：

- **路径口径**（七件统一）：`resolvePath`——显式 workspace > 同调用绝对路径推出
  > 旁车启动根；POSIX 根锚定路径（`/tmp/x`）在 Windows 宿主直接拒并给改法
  （此前只有 write_file 有这道闸）；MSYS `/d/x` 翻盘符。旁车拿不到会话工作区
  （rc.4 mcp-client 无 roots），相对路径一律落在启动根=宿主仓库根，所以
  Description / Schema / persona 都要求绝对路径。
- `read_file`：off-by-one（limit=10 显示 1–10 行且带续读提示，第 11 行不丢）；
  编码采样按 UTF-8 边界裁剪（256KB 采样点劈开多字节字符会被误判成乱码）；输出
  96KB 封顶（正向截头给续读 offset、尾窗保尾部、单行超长行内截断）；schema
  写明默认 2000 / 上限 10000 / 封顶。
- `edit_file`：CAS 改比**原始字节**的 sha256（此前比解码后内容——GB18030 /
  UTF-16 文件的 revision 永远对不上）；二进制件拒改；`insert_before` /
  `insert_after` 锚点须唯一（不支持 replace_all）；插入内容随文件行尾；回执按
  mode 如实（此前 insert 的回执冒充 replace）。
- `write_file`：删掉从未实现的 `overwrite` 参数与「same-turn stale guard」文案。
- `move_file`：源与目标都过 `resolvePath` 与会话件围栏；快照豁免口径
  （`.gaea/work/` 段、`_draft` / `_probe` 段、名含 probe / test / tmp / draft /
  草稿 / 临时）。
- `list_files`：匹配内核重写（glob→正则，不分大小写）——`include_dirs` 只管
  目录列不列；多级目录 pattern 可用；`**` 只是通路不当命中；不含斜杠的
  pattern 按**条目名**任意深度匹配；末尾 `/` = 整棵子树；中段 `**` 零段可匹配
  （`a/**/b` ≡ `a/b`）；junction / 符号链接标「链接」不跟随（Windows junction
  在 Go 1.26 的 WalkDir 里是 `ModeIrregular` 不是 `ModeSymlink`）。纯语义表在
  `listfiles_matcher_test.go`，目录树回归在 `listfiles_test.go`。
- `file_search`：整件重写兑现描述——UTF-8 / GB18030 / UTF-16 解码直搜、.docx /
  .pdf 转文本（转文本命中带 `⟨docx 转文本 L行号⟩`）、xlsx / pptx / 二进制 /
  超 16MB 跳过并点名、96MB 调用级预算、凭据围栏 + 会话件围栏、路径不存在点名、
  「还有更多命中」只在真多探到一条时报。只做字面量匹配（要正则用 bash grep）。
- `bash`（V4 加固面移植）：Job Object 进程树收尾（超时与正常返回都不残留
  后台子进程；`cmd.WaitDelay` 封顶后台子进程握着管道的等待）、输出写时封顶
  128KB 保头尾（头尾各回退 UTF-8 边界、GB18030 兜底）、递归删除硬闸
  （`bashguard.go`，V4 `bash_delete.go` 逐字移植——盘符根 / 用户目录本身 / cwd
  及其祖先 / cwd 内的 rm -rf 一律拒）、heredoc 截断升格硬失败、退出码如实、
  长命令转临时脚本用后即删。**V4 的 Job Object 从未生效过**：原件结构体布局错
  （80/160≠64/144），`SetInformationJobObject` 恒报 `ERROR_BAD_LENGTH`；本件按
  winnt.h 修正并加编译期尺寸断言 + 运行期回归（对长度成功、错长度必报 24）。
  当天第一版修正又多塞了一个不存在的字段，并把同一个 24 误读成「本机被安全
  软件整机拦」——24 就是长度不对，探针用同一个错结构体自然处处 24；经过记在
  `jobobject_windows.go` 文件头，防再犯。
- **文档工具族**：`format_convert` 的 PDF 页码溯源改走 `docmd.PDFPageTexts`
  （此前恒报第 1 页），pdftotext 缺失时 page 全 null 并如实回执；`md_validate`
  的 `renumber_map` 只在真跳号时出（此前顺移映射毁掉合法编号）、`checks` 是
  白名单、`index_audit` 可单跑、范围引用认「至 / ～」、点号编号体系的题注跳过
  并注记、baseline key 去行号；`fig_inventory` 图引双向取最近题注，图引目标
  解析与 md_validate 同一套（剥 title / 角括号 / URL 解码）。
- **口径与守门**：七个技能、内嵌说明书、两处旁车回执不再指上游 read / write /
  pwsh；`check-patch-yaml` 新增技能旧口径扫描与两个 main.go 的 filetools 注册
  清单对齐（负向自测 24 条）；`check-plugin-versions` 的源码归属扩到旁车 Go 源
  （`go list -deps`）；gaea-cost / gaea-proposal 1.3.0、gaea-wenxue 1.5.0。
- **V4 测试随码移植**（用户令）：对账量具 `scripts/v4-test-inventory.mjs`（按
  测试函数名，文件名可变）+ 台账 `scripts/v4-test-ledger.mjs`（主文件
  `sidecar/v4-test-ledger.json`，分片 `v4-test-ledger.d/<包>.json` 供并行施工各写
  各的；`--strict` 接 verify-all——「缺且无处置」超过 budget 即红）。处置三档：
  `na`（V5 无对应物 / 有意改变）、`blocked`（该移但此刻移不了）、`renamed`。
  规矩与流程见 `.gaea/AGENTS.md`「移植 V4 代码」条。

### M6 插图（2026-12-13，文学旁车 HTTP 面）

`cmd/gaea-wenxue/httpface.go` 新增五路由（面板守护 `-http`）：

| 路由 | 作用 |
| --- | --- |
| `GET /api/gallery?book=` | 图册清单（与 `image_gen` / 粘贴图同源：`.gaea/uploads` + 书内其他目录的图片）+ 挂接目标清单（章节、定稿各列，带 `stage`） |
| `GET /api/chapter-images?book=&chapter=` | 章节关联视图（front-matter 声明优先，文件名「第N章」自动配对兜底——与图文工具同一解析） |
| `GET /api/image?book=&rel=` | 图片字节（`<img src>` 直取）。可见域与图册同一口径，另核一次真实路径（书目录里的符号链接/目录联指向书外不跟）；不落 HTTP 日志（图册一屏几十张，落账只会刷成取图流水） |
| `POST /api/illustration/bind` | `{book, chapter, rels}`：整表替换章节文件头 front-matter 的 `插图:` 清单（空表=撤声明）；只动插图键，其余键与正文逐字不动，原子写 |
| `POST /api/illustration/save` | `{book, number, name, dataUrl}`：存进 `<书>/插图/`；给了章号且文件名不带「第N章」时补前缀（落盘即自动配对） |

`internal/wenxues/` 的对应修订（`wenxue_gallery.go`、`wenxue_chapter_images.go`，V4 拷贝件上动刀）：

- 图册清单体按根目录参数化（`ExportGalleryItems`）；`ExportImageVisible` 抽出可见域判定。
- **解析缺陷修复 ×2（V4 带过来的）**：① front-matter 块模式原先一直开到块结束，`人物:` 这类后置键的
  清单项会被当成插图收进来（阅读页出破图）——改为顶格换键即收清单；② 带 BOM 的文件头认不出 `---`
  起始线（U+FEFF 不算空白）——先剥 BOM 再认。
- 新增清单回写 `ExportSetChapterIllustrations`（CRLF/BOM 沿用，无 front-matter 时在文件头补一块）。
- `internal/panelface/`：`MaxBody` 导出（各面自己读请求体时按同一个数回「超过上限」，别各定各的）。

## 文档工具族（2026-12-14，V4 对齐整族迁入）

V4 文档工具族 15 件进 V5：**无头 OOXML 八件**挂方案+造价两旁车（md_validate 另挂文学旁车——它的 V4 用例正是多代理并行编章撞号机检），**COM 实时档七件**挂方案+造价（`officeComAvailable()` 探测过才注册，本机无 Office/WPS 整族缺席）。

- **无头八件**：docx_apply（修订制替换/accept）、pptx_apply（run 级 rPr 继承）、office_generate（壳，内核=longdocs.ExportDeliverable 同一条导出链）、format_convert/doc_render/md_validate（V4 builtin 三件整文件迁，`codedError` U1 错误码层剥掉、文案逐字保留；resolveIn 锚 workRoot）、ocr（V4 四腿编排逐字——腿序 GAEA_OCR_LEG_ORDER fail-closed；引擎缝=模型中心 engines.json 的 herdsman 行 + GAEA_OCR_ENGINE/GAEA_OCR_MODEL env；uocr2 本地腿=docmd 既有）、office_batch（**V5 唯一行为偏离**：V4 走持久任务中心异步提交；旁车无任务中心，改同步批转，单批上限 200→50——旁车 MCP 行 toolCallTimeoutMs 600s 预算内）。
- **COM 七件**：office_com_tools.go + settle + selection 整文件迁；缝四处——①gaeaCwd/ga.cfg → `GAEA_OFFICE_COM` env JSON（suite/silent/follow/typing/render_width，缺省=上游 DEFAULTS）+ **工作区锚走每次调用**（2026-12-27 A2：V4 的 gaeaCwd 是每会话进程的工作目录，V5 旁车是常驻单例拿不到它——此前拿启动根 `SetOfficeComWorkRoot`〔=宿主仓库根〕当围栏根，任何会话的文档都「在工作区外」、交互稿落进 Gaea 安装目录；现在七件的 path/doc 解析一律 `officeComResolvePath(args, raw)`：显式 `workspace` > 同调用绝对路径推出〔InferWorkspace〕，相对路径与「交互文件」默认落点无锚即拒，不回落启动根；七件 schema 声明可选 `workspace`，透传 helper 前摘掉；渲染产物与证据卡 target 按文档所在工作区走，`officeComWorkRoot` 只剩散件的渲染兜底落位）；②ContextualTool 的 SessionID 维度不迁（旁车是常驻单例、同时服务多个会话——told 记账用常量键、currentDoc 是进程级状态，会话级隔离在 V5 没有前提）；③TurnDone 收尾 → 常驻惰性 ticker（首次写面活动起 60s 一拍，守卫不过零 helper 命令，语义同「绝不 ping helper」）；④office_save/settle 证据卡 → V5 evidence.Recorder（`SetOfficeComEvidence` 注入，Record 形状可回滚对账）。前端 gaea-event 事件不迁（旁车无前端通道）。
- **内嵌 Office 构建脚本**（2026-12-27 A1）：V5 移植时只带了 `create_docx.py`，`office_generate format=pptx` 在任何工作区都报「未找到 create_pptx.py」（方案 / 造价两场自测各撞一次）——V4 原件 `bundled/pptx/create_pptx.py` 逐字节拷进 `internal/longdocs/bundled/`、登记进内嵌映射（2027-01-02 起为目录映射 `bundledSkillDirs`：`docx/scripts → bundled/docx`、`pptx/scripts → bundled/pptx`，物化按整目录换址、成套落盘），与 docx 同一套查找序（工作区播种副本 → 内嵌物化 → `~/.gaea/skills`）；V4 的 `TestBundledSkillScriptsInSync` / `TestFindSkillScriptBundledBeatsForeignMirror` pptx 断言移植回来，新增 pptx 端到端冒烟。
- **验证**（2026-12-14）：go test 全绿（内核测试随迁 docxedit/ooxml/pptxedit + 工具层新写 docfamily_test.go——往返/校验/归一/settle 解析/选区排版/settings env/BUSY 透传/save 证据卡/md_validate 机检/batch 桩）；comhelper 全新缓存真编译 493ms 实弹（csc+10039 行 C#）；三 exe 重建后 stdio 冒烟工具面 27/23/22（方案/造价/文学）全在、COM 七件 probe 注册实登；沙箱写链真跑——office_generate docx（python 链 37KB）→ docx_apply 修订写入→accept 清除 → md_validate 真 docx 机检 → doc_render 真 LibreOffice 渲染（page_index 首行已是替换后文本，整链闭环）→ 负向两件如实拒绝。
- persona 口径三处随开（造价/方案/文学「未开通」清单收缩 + 工具面计数），`check-patch-yaml.mjs` 钉条+负向守卫同步（已开通族不得再列进「未开通」）。

## 地图底图图件（2026-12-14，map_figure）

**蒸馏自社区件**：liuxing7954/dsh-plugin-genui（Apache-2.0；上游 anh-chu/paseo-plugin-genui）——用户指路「解决方案模式国内地图底图绘制平面图的难题」。吸收的机制：高德标准中文瓦片直连（免 key，`webrd0{1-4}.is.autonavi.com/appmaptile?...style=8`，CDN (x+y)%4 轮换，中国范围判定 73~135.5E/17.5~54.5N，空白瓦片 <512B 视为未命中切 OSM 兜底）+ Web Mercator slippy 数学 + Photon（OSM）地名定位（1.1s 限速+邻近偏置）。V5 落地形态=**方案旁车 `map_figure` 工具**（纯 Go 合成 PNG，无 python 依赖；freetype+simhei 中文标注；route 顺序连线；瓦片磁盘缓存 7 天）。上游的对话内交互地图（拖拽/缩放组件）不迁——旁车出定稿图件进方案。沙箱实弹：太原三点交通连线 1400x700、24 张真瓦片合成（图面路网/地名/高速全中文清晰）。

## 能力消费接线（2026-12-14，模型中心绑定的旁车消费端）

V5 模型中心能力包（config.json 七路绑定）的旁车消费面三件：
- **方案语义路**：capabilities.embed/rerank → retrieval 客户端 → `proposaltools.SemanticSource`（main 注入；任一路未绑定=缺省 nil=纯关键词路，绑上即亮——embed 管语义召回、rerank 管精排，向量模型一致性由 `proposal_embed_meta` 自守，换模即如实降级）。沙箱实弹：query 与库存零关键词重叠按语义命中（相似度 0.53，hybrid）。
- **vision 工具**（方案+造价）：capabilities.vision → internal/vision（chat/completions 视觉端点）。沙箱实弹：herdsman-hybrid 真答图。
- **cad_ask ask=true**（造价）：图框 PNG 按 passRate 选优 → 高清 6000px 重渲 → vision 同链问答；答案只作交叉核对，数量口径恒为确定性解析。
- ocr 腿 1 升级：模型中心 ocr 绑定优先（此前仅 env 缝）；engines.json 读法修正（引擎嵌 engines 键下——此前读顶层恒空，herdsman 腿从未亮过，本次修复）。
- APIKey 缝：云端引擎的 Key 在宿主内存，旁车不可读——绑云端识图/embed 引擎会拿到 401 如实回传；本地引擎（herdsman）免鉴权照常。

## 方案域（M3.1，第二个 exe）

`gaea-proposal-sidecar.exe`（`cmd/gaea-proposal/`，同模块双 main）：MCP stdio
`serverName=gaea-proposal`，六工具 proposal_save / proposal_search /
proposal_read / proposal_update / proposal_delete / proposal_export。

- V5 方案库：`$DSH_HOME/storages/gaea-proposal/Hephaestus.db`（同一条 V1..V47
  迁移链建库，方案域边界=表名前缀 `proposal%` 六基表；FTS5 影子表不拷，虚拟表
  带 rowid 专拷——检索 JOIN f.rowid=小节 id）；托管图片 `<库目录>/proposal-assets/`。
- 迁移：`-migrate-proposal-from <V4 库>`（表对数 + 图片逐文件对账 +
  foreign_key_check）。2026-12-12 实迁 6 表 7687 行 + 图片 497 个 118.4 MB。
- confirm 闸（V5 唯一行为偏离，同造价）：proposal_save 强制演练组（未 confirm
  一律出演练回执）、proposal_update/delete 拒到 confirm（update 给改动面预演）、
  proposal_export 文件发放不闸；读口不闸。
- 语义缝未接（SemanticSource=nil）：纯关键词路；段落切块/向量表随迁移带过，
  M5 接 retrieval 客户端后自动补齐。
- 文学域（M4.1）：第三个 exe `gaea-wenxue-sidecar.exe`（cmd/gaea-wenxue，25 工具（wenxues 24 件 + md_validate；2026-12-19 对账），
  serverName=wenxue）；书=文学会话工作区（GAEA_WENXUE_WORKDIR → DSH_HOME → cwd），
  书籍内容零 DB；角色库 `GAEA_WENXUE_CHARLIB_DB` →
  `$DSH_HOME/storages/gaea-wenxue/characterlib.db`，迁移 `-migrate-charlib-from`
  （VACUUM INTO 快照 + portraits 整树 + V4 V2/V3 幂等列补齐 + 逐表/逐文件对账）；
  book_build 的 OutputPath 校验与 longdocs 共锚书根。
- 长文三件（M3.4）：longdoc_manifest / longdoc_build / longdoc_verify；交付链
  create_docx.py 随 exe 内嵌物化（%LOCALAPPDATA%\gaea\builtin-skills），TOC 两遍法
  需本机 LibreOffice+poppler（缺则如实报错）；证据卡落会话工作区 journal。
- 图件三件（M3.3）：diagram_gen / chart_gen / site_plan（matplotlib，本机 python
  在机即用；部署机缺则如实报错），只落工作区文件不闸；site_plan 底图硬闸保留。

## 四板块工具自测批 A / B（2026-12-27，九笔代码提交 b15e713…16f63f1，17:43 冷重启生效）

计划与逐条事实：`docs/gaea-next-stage-optimization-plan-2026-12-27.md`；反馈池处置：`home/storages/gaea-selfevo/reports/2026-12-27-day.md`。
**行为变化（模型与技能要跟的口径）**：

- **`xlsx_apply` 默认不再隐式重算**（B1，`officetools/notes.go` + `xlsxedit`）：此前每次调用后跑一遍 LibreOffice 重算——1.1 MB 簿写 20 格 23 秒的主因。要重算显式 `recalc:true`；默认回执提示「依赖公式的缓存值待刷新，读值 / 对账 / 交付前跑 xlsx_recalc」。op 上限 20 → 200；新增 `ops_file`（JSON 文件，条数多或脚本生成时用）；各 op 字段表进描述。`xlsx_recalc` 对非 .xlsx/.xlsm 打开即毫秒级拒（`xlsxedit.CheckWorkbook`；此前空转 60 秒还报「被占用」）。
- **COM 七件走每次调用的工作区锚**（A2，`office_com_tools.go`）：工作区根 = 显式 `workspace` > 同调用绝对路径 `InferWorkspace` > 推不出即拒；围栏、默认落点（`交互文件/`）、渲染落点同锚。`SetOfficeComWorkRoot` 只剩测试在用——旁车是宿主开机拉起的常驻单例，启动根不是任何会话的工作区。
- **`office_batch` 单次 soffice 多文件**（B2，`docmd/soffice.go` `ConvertToPdfBatch`）：同基名分轮、坏文件单独归因、进程级出错二分定位；回执写「收到 N 个路径」，超 50 明确报错不再静默截断。
- **`format_convert` PDF→md 第二读法**（B4，`docmd/pdftext.go` `pdfTextLayerPoppler`）：自写提取只认 `(…)Tj` / `[…]TJ`——Word / LibreOffice / WPS 导出的文字型 PDF 是十六进制字形串 + ToUnicode，整本读空后被当扫描件送 WPS 在线 OCR（按页计费）。读空 / 乱码时先让 pdftotext 读（生产经 codex-runtimes 三级查找），干净就接着走 WPS 优先（2026-11-26 拍板不变，表格是真表格），**WPS 没成直接用这层文字，不再落在线 / 本地 OCR**；只接受 pdftotext 自己读干净的结果（泰文这类 legitimately soft 的件行为不变）。真实 427 页 12.5 MB：整本 1.93 秒、58 万字。`pages` 超 500 页上限真拦；无 output 的大结果自动落盘只回路径与预览。
- **OCR 快速失败**（A4，`docmd/ocr_uocr2.go`）：uocr2 引擎输出流陷入循环是「大图 94 秒后报引擎不可用」的根因——流上检测到重复尾巴即中止、报真实原因。
- **`file_search` 提速**（B3，`filetools/filesearch.go`）：全工作区 168.5 秒 → 12 毫秒。「无文字层」判定按（路径、大小、mtime）缓存；多文件并行；默认跳过 `.gaea/renders` 与 `.gaea/versions`（要搜就把路径显式写进 paths）；回执写「已检索 N 个文件、候选共 M 个、达 max_hits 早停」。
- **回执契约**（A4 / B6）：越界参数钳制时加「⚠ 参数已钳制 X→Y」（read_file limit / max_bytes、chart_gen、map_figure、proposal_search、doc_render、cad_ask）；三旁车分发层给 ≥100 毫秒的回执带耗时（`internal/xlog.WithElapsed`：JSON 回执插 `elapsed_ms`，其它回执末尾「（耗时 …）」）；同类硬伤聚合 + 明细落文件（longdoc_verify layout 空白页、md_validate images）。chart_gen waterfall 负值标签放柱底下方。
- **`xlsx_audit`**（B5）：版面深检并入同一遍 GetRows（不再全量加载两遍）；**wrap 行高检改按合并范围与字号量**（`audit_wrap_merged_test.go`）——此前只按锚点单列量宽、按 11 号字估行高，内置样表封面（B:J 横向合并的 8 / 9 号字说明行）原样过审就带 8 条误报。可用宽 = 各合并列宽之和、纵向合并可用高 = 各行高之和、可用宽按「缺省字号 / 格内字号」折算、行高 ≈ 字号 × 1.318；短标签在窄列里折行照检（此前「≤24 显示位不检」）。
- **`md_validate` headings 机检重写**（A7，`md_validate_headings_test.go`）：起始层级偏移（H1 无编号标题 + H2 起一级编号）、「1.」尾句点算一段、题注行的行内引用不再判未引用、点分章嵌套硬伤、中文序号体系（「一、」「第X章」「（一）」「（1）」）跳号 / 重号只出提示。
- **`cost_library` 契约**（A3，`costlib/v5_action_contract_test.go`）：枚举 / 实现 / 回执三方对齐；`measure_add` / `dict_*` / `import_commit` 认 `dry_run`；`save_items` 报真正不一致的字段；缺 `name` 走参数校验。
- **文学旁车一组**（A5，`wenxues/wenxue_toolfix_20261227_test.go`）：孤儿卡去括号备注取主名、入口验书目录、`briefing timelineTail=0` 不附、越界即拒、`baseline` → `baselineDelta`、charlib 不可用时人话短因。
- **内嵌 `create_pptx.py`**（A1，`longdocs/bundled/pptx/`）：V5 移植漏件，`office_generate format=pptx` 此前在任何工作区都报缺脚本。

**验证口径**：关键逻辑做变异检查（改坏一处 → 对应测试必须变红 → 还原；本批可数的 25 个变异体全杀：md_validate 标题 11 / 文学旁车 4 / PDF 第二读法 4 / 瀑布图标签 1 / 审计 wrap 5）；活体走「临时旁车 + MCP stdio」——与宿主拉起的是同一份 exe，但要照宿主的真实口径给 `DSH_HOME`，且验 `format_convert` 时关 WPS 通道（`GAEA_WPS_PDF=0`）免得验证去花用户的在线额度。`xlsx_audit` 的误报判定用 LibreOffice 把样表封面真渲染出来看过。

## 检索回执带特征 / 规格 + 证据卡撞卡修复（2026-12-30，用户问「检索带不带特征/规格」顺藤摸出）

- **`cost_project` 三个读口的行带截断文本**（`costtools/costproject.go`，gaea-cost 1.8.0）：这些字段本来就参与检索（关键词 LIKE + 向量文档），但回执行此前不回显——搜到了行却看不到「是不是本项目的工况 / 是哪一档规格」。**`bills` 跨项目清单检索每行带 `特征=`（截 80 rune，与 bill_template 特征样例同口径）**；**`items` 项目清单列表每行带 `特征=`（截 60 rune）**；**`resources` 工料机检索每行带 `规格=`（截 60 rune），无匹配时的词面相近候选行同**。真库依据：同标题不同规格常见（「ALC隔墙板安装」7 种规格、「30厚花岗岩铺贴」3 种）；特征均值 76 字节、最长 573 字节——截断防回执膨胀，完整原文在 xlsx 交付表与面板详情弹窗（1.7.3）。空字段不带段。**定额不涉及**：gf_quotas 没有工作内容字段（工作内容按 GB50500 挂计量库项目，`cost_library action=measure` 的回执本就全文带「项目特征 / 工程量计算规则 / 工作内容」）。
- **定额精排文档补组成**（`workcost/search.go`）：`kindSpec.text` 加 store 参数——定额的精排文档此前传空、组成资源名缺席（嵌入索引有、精排模型看不到，`idx_gf_quota_items_quota` 索引查询取回）；现在精排文档与嵌入索引同一份正文口径（`QuotaIndexDoc` 含「组成：」）。
- **证据卡撞卡修复**（`evidence/evidence.go`，随批钉出）：本机 `time.Now` 步进实测约 0.5ms（探针 20 万次连取 5 次重复值），ev-ID 与基线文件名此前裸用 `UnixNano`——**撞卡发生在两个 Recorder 实例之间**（apply / cost_library / panel 各持自己的 Recorder 写同一目录）：`TestAuditRegression` 偶发 FAIL I 两种形态实证——同 id 的回滚卡与 update_rates 卡撞车 → 查找取文件序第一条 →「不可回滚」；同 id 的 save_resource 卡与 update_rates 卡撞车 → 回执「已回滚 工料机」而费率没动（err=nil）。修法=**进程级单调纳秒钟 `evNanos()`**（同 tick 后续 +1），ev-ID 与基线文件名统一走它——基线文件同名会互相覆盖、回滚会回放错快照，同根因一并堵上。跨进程不设防（生产里同一 workRoot 的证据写只发生在旁车一个进程）。回归：逐张连写 / 并发 16 连写 / 跨实例后续写全数不同 ID + 基线文件同名互覆盖。**其余裸用 `UnixNano` 当身份的（officetools `xlsx-%d.before`、comhelper / cadask 临时名）同模式，本批不动、记档**。
- 量具坑：`TestAuditRegression` 的失败随批内时序漂移换步（I / N 两处）、单跑 `--run` 时全绿——**跑全包并行批才暴露**；探针脚手架在 `work/tmp-nanoprobe`（一次性，不入库）。

## 长文链样式体系 v2 + 文学角色卡批（2027-01-02 反馈批，15 条 new 白天消化；方案稿 `docs/gaea-selfevo-batch-2027-01-02-plan.md`）

分工口径（用户令）：设计取舍与关键审查 = 编排会话（GLM-5.4），日常编码与测试 = GLM-5.3-Flash 子代理按落盘派单执行；编排会话对每份回报独立复核（子代理报告 ≠ 事实——本批两处真缺陷都是复核时用自己的夹具抓出来的，见「活体审出」）。

- **模板 schema v2 + 样式引擎**（`longdocs/bundled/docx/docx_style_engine.py`，新）：登记模板新增可选块 `body / tableNote / table / figure / toc / sections / cover / header / footer / metadata` 与 `fontLatin`，`numbering` 增对象形态 `{levels, unnumbered}`，`headings` 扩到 5 级；**不写新块的旧模板产物逐字节零漂移**（三份黄金件 bid / formal / plain_off 只差 docProps/core.xml，允许项）。写了块才进「样式层模式」：正文/表格文字/表头/题注/插图/目录各级/封面各行/页眉页脚都是具名样式，run 不带直接格式。模板规格单一出口 `create_docx.py --template-spec <内置名|模板文件>`（Go 侧 `docxTemplateSpec` 同款调用，不在 Go 里镜像内置模板表）。新内置预设「报告（规范字号版）」：A4、宋体小四、1.5 倍行距、首行缩进 2 字、黑体 16/14/12/10.5/10.5、Times New Roman 西文、表头 D9E2F3、目录四级、三节版式（封面无页眉页脚 / 目录罗马页码 / 正文「第 N 页」从 1 起）、摘要与附录不编号。校验新增：`sections.cover.header/footer=true` 报字段级错误（封面节固定无页眉页脚）。
- **生成器新能力**（`create_docx.py`，写了对应块才生效）：`####`/`#####` 出四/五级标题；**连续多行独占行图引 = 图组同排**（每张按版心等分的槽宽居中并排、间隙 `figure.groupGapCm`，题注写图组下一行；每图 `wp:inline` 显式 `dist=0` + 居中式制表位定槽——python-docx 1.2.0 不写 dist 属性，LibreOffice 给缺省环绕距离 0.32cm/侧，不写就折行）；行内 `<red>待补内容</red>` 渲染红字占位（未闭合记 warning）；`numbering.unnumbered` 命中的 H1 及其后下级保留字面不编号；回执加 `image_groups` 与 `warnings`。
- **`longdoc_verify`**：新 `action=tables` 表格完整性门（docx 逐表逐行逐格 ↔ 渲染 PDF 文字层，去空白二元组覆盖率 ≥0.85 在 / <0.5 缺；整行可判定格全缺 = 缺行硬伤 fail，缺格 warn；合并格只计一次；`pdf` 参数免重渲染）——黄甲 84MB 实册 99 表 1058 行 17.8 秒 0 误报；`action=book` 加红字占位读数（FF0000 run 计数与前 8 处位置）。
- **`docx_retypeset`（新工具，`docxretypeset.go` + `bundled/docx/docx_retypeset.py`）**：既有 docx 初稿一次规范成正式版式——标题层级识别（styleId / 样式名 / outlineLvl）、字面编号剥离转联动多级编号、题注重建 SEQ 域（跳号撞号硬错不静默重排）、表格挂表格样式、旧静态目录区整体替换为 TOC 域 + 两遍法实测页码（匹配核心 `locateTocEntries` 与 longdoc_build 共用）、单节稿按模板分三节。**内容保全硬闸**：落盘前自检正文段落 / 表格逐格 / inline drawing 数与媒体哈希，任一缺失不落产物（退出码 2）。源稿永不覆盖（产物=源稿在 Go 与脚本双闸拒）、`dry_run` 只出结构报告、`confirm` 不真按 dry_run 走；认不出标题层级的稿子不猜（退出码 3 列疑似行）。黄甲初稿副本实跑：标题 254 / 表 99（格 4737）/ 插图 108 / 目录 212 条实测回填 / 分节 1→3，内容保全三项全等。
- **`fig_inventory mode=docx_media`**（`officetools/fig_inventory_docx.go`）：paths 全为 .docx 时出内嵌媒体逐图台账——所在标题路径 / 题注 / 真实 ppi（像素 ÷ 落纸英寸）/ 与图件目录的同源比对（dHash 9×8）/ 重复图；`export_dir` 落原图与 `ledger.csv/json`。只读标注按「能写」保守给（`ReadOnly()=false`）；解包单件上限 1 GiB（压缩炸弹闸）。
- **文学旁车**（`wenxues/`）：新工具 `wenxue_character_patch`（expectedRevision + old/new 片段增量修订角色卡，同 chapter_patch）；`wenxue_character_write` 加 `content_path`（可传 `.gaea/work` 草稿路径免整篇内联）与 `min_hanzi/max_hanzi` 字数硬门禁，`required` 收窄为 `name`；`wenxue_count` 与 `chapter_write` / `character_write` 的 `dry_run` 回执带 `paragraphStats` 分段 Top（压字数先看哪几段最胖）；`wenxue_character_read/list` 与 `chapter_list` 回执带 `hanzi`（汉字口径 = unicode.Han，`words` 仍是含标点的非空白字符数）；`wenxue_quality_check` 加「引号体例」组（「」与“”混用，`书籍信息.md` 写「对白引号：弯引号/角引号」声明全书基准）与角色卡骨架别名（外貌≡皮囊/容貌/形象等，`书籍信息.md` 写「角色卡骨架：」行可整书定制节清单）；`chapter_patch` 的 revision 报错回显完整 64 位值。
- **活体审出并修死（单测五包全绿、真渲染才暴露）**：① `doc.add_section()` 新节不带页眉页脚引用，python-docx 写 `sec.footer.paragraphs[0]` 会**回落写进前一节的部件**——封面出现页脚、一份页脚两个 PAGE 域（「1第 1 页」）；`write_header_footer` 写哪节先让哪节拥有自己的部件（`is_linked_to_previous=False`，`first_section=False` 时）。② 默认模板 `TOC Heading` basedOn Heading1，样式级编号被目录标题继承——渲染成「第1章 目 录」并吃掉章计数器（正文首章变「第2章」）；TOC Heading 样式写 numId=0。③ 默认模板 Heading N 的 rFonts 同时带 `*Theme` 与显式字体、Word/WPS/LO 都是主题属性优先——标题渲染成 MS-Gothic + Calibri + 缺字回退字体混排，文字层被拆行连目录页码都量不到；样式层模式删四个 `*Theme` 属性，编号层写 rPr（字体/加粗/字号随该级标题，斜体恒关——内置 Heading 4 带斜体）。④ 内置 Caption 自带主题蓝 4F81BD——样式层模式题注渲染成蓝字；颜色恒黑、加粗随 `caption.bold`。⑤ 量页核心 `measureTocEntries` 的目录页判据「单页命中过半」在短册上把挤着一半标题的正文页误标成目录页（条目永远「—」、其余条目显示页码还算错）——改成「命中 ≥1 且过半命中带点线引导符」（ASCII 点串或省略号都认；多页目录的续页反而认得更准），回执把没量到的条目如实报数。⑥ 图组折行（见上）。⑦ `docx_retypeset` 的封面节载体倒着找「可删空段」，封面与目录间那个空段带分页符被判不可删，结果找到封面文字**之前**（封面文字落进目录节、封面节只剩一张空白页）——载体只认紧邻收口元素的那一个（带分页符的空段也算，分页痕迹清掉），否则新插。⑧ retypeset 深拷贝出来的 sectPr 带着源稿页眉页脚引用，目录节与正文节共用源稿那一份、页脚被追加成「第 3 页3第 3 页」——页眉页脚一律建全新部件再直改引用 r:id（python-docx 的 `is_linked_to_previous` True→False 舞步在共享 rel 上会塌到同一份部件，实测不可用）；源稿页眉文字保留进新部件。验证口径：LibreOffice 真渲染 + PyMuPDF 量 span 字体 / 图框 / 页首尾文本，黄金件零漂移；回归 `longdoc_tocpage_dense_test.go`（密挤正文页、目录续页）、`bundled_docx_preset_live_test.go`、`docxretypeset_*_test.go`（夹具活体只认 `GAEA_RETYPESET_FIXTURE` 显式指定，默认 Skip——不拿用户文档当常驻活体）。
- **记录档不立项**：附录表自动补题注（属内容生成，蓝本工具的可选项）；xai 403 = xAI 内容过滤拒书稿内容（子会话日志原始响应 `"I'm sorry, I can't help with that request."`），上游把 403 一律映射成 `AUTH` 才误导——非 Gaea 缺陷，上游误标留档。

## 配置

| 项 | 含义 | 缺省 |
|---|---|---|
| `-db` 启动参数 | V5 造价库路径（最高优先） | — |
| `GAEA_COST_DB` | 同上 | — |
| `DSH_HOME` | 库缺省落位 `$DSH_HOME/storages/gaea-cost/` | — |
| `GAEA_PROPOSAL_DB` | V5 方案库路径（方案 exe） | `$DSH_HOME/storages/gaea-proposal/` |
| `GAEA_PROPOSAL_WORKDIR` | 方案工具文件参数相对路径兜底根 | `DSH_HOME` → cwd |

## 构建与冒烟

```bash
node sidecar/build.mjs                          # go vet + go build → runtime/bin/gaea-cost-sidecar.exe
node scripts/mcp-smoke.mjs                      # initialize → tools/list → tools/call projects
node scripts/mcp-smoke.mjs "" '{"action":"summary","project_id":22}'   # 现算汇总
```

冒烟与迁移都用 `GAEA_COST_DB` 或 `-db` 指库；不设时要求 `DSH_HOME`。

## 后续增量

- M2.4：CAD 解析渲染（cad_ask 拆分形态）
- ~~语义检索：接入 `vecindex` + embedding 客户端~~（2026-12-26 已接：`semantic.go` + 模型中心按需托管的 bge-m3 / bge-reranker-v2-m3）
- UsageHint loop-guard（MCP 无对应钩子，现由 action=help 兜底）按需再评估
