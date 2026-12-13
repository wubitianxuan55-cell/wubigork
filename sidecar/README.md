# gaea-sidecar — Gaea V5 造价旁车（Go / MCP stdio）

V4 造价域引擎的 V5 旁车形态：一个 exe，经 MCP stdio 按 `serverName=gaea-cost`
把工具挂进 DSH 会话（工具全名 `mcp__gaea-cost__<tool>`）。系统规划
`docs/gaea-v5-system-plan-2026-12-12.md` §3.10 定的落点。

## M2.1 范围

- `cost_project` 只读统一读口（projects/items/summary/quotas/quota/resources/bills）
- 检索：关键词路（向量依赖传 nil，`workcost.NewSearcher` 天然退化）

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
| `internal/vecindex/` | `internal/gaea/vecindex/`（当前未接线，语义检索时启用） |
| `internal/workcost/` | `internal/gaea/workcost/`（领域内核，只依赖 db 句柄） |
| `internal/costtools/` | 移植层：V4 `internal/app/office_cost_tools.go` 的 cost_project + 帮手函数，重接线 `hubWorkcostStore/costSearcher` → 注入的 `store/searcher` |
| `internal/wspath/` | `internal/gaea/wspath/`（M3.1，方案资产 Within 用） |
| `internal/fileutil/` | `internal/gaea/fileutil/`（`encoding/` M3.1 前随办公编辑链已拷；顶层 `atomic.go`、`corrupt.go` 同源） |
| `internal/retrieval/` | `internal/gaea/retrieval/`（M3.1：embed/rerank 本地客户端；方案语义缝后续接线） |
| `internal/proposal/` | `internal/gaea/proposal/`（M3.1，方案库引擎；导入路径改写两处：wspath、retrieval。**一处声明偏离**在 `assets.go`：图片读口径按 V5 P1-①，相对路径 Clean 后允许 `../` 指向来源目录外的兄弟目录、绝对路径直通，不再要求落在来源目录内；其余 8 文件与 V4 一致） |
| `internal/diagtools/` | 移植层（M3.3）：V4 `builtin/{diagram_gen,chart_gen,site_plan,figure_layout,pyresolve}.go` 图件三件，机械改写=包名/导入/tool.WrapText→裸串/hideBashWindow→proc.HideWindow/resolveIn→P1-① 口径；echart_render 未迁（Wails 壳依赖），描述内 echart_render/vision 指引改 V5 口径 |
| `internal/docmd/` | `internal/docmd/`（M3.4，20 文件：md/docx/pdf 解析渲染、soffice/wps 链、OCR；仅 proc 导入改写） |
| `internal/longdocs/` | 移植层（M3.4）：V4 `internal/app/{office_longdoc_tools,office_longdoc_verify,gaea_export,docx_script_caps,bundled_skills,gaea_pdf,gaea_pptx}` 长文三件+交付导出链，App 接收器剥离/gaeaCwd→包级 workRoot/spaces.ExportsDir→workRoot/.gaea/exports；ink 门加 docx 直入（内部渲染，doc_render 工具未迁）；manifest init/set 与 build 落 confirm 闸 |
| `internal/wenxues/` | 移植层（M4.1）：V4 `internal/app/{wenxue_tools,wenxue_book_build,wenxue_funnel,wenxue_gallery,wenxue_chapter_images,wenxue_numeral}.go` 文学 21 工具（含图件/数字/漏斗帮手），wenxueWorkspace→包级 workRoot（书=文学会话工作区）、builtin 会话围栏本地复刻、charlib 缝、book_build 走 longdocs 交付链（confirm 闸）；image_gen/ocr 装配面（wenxueBaseTools）不迁 |
| `internal/characterlib/` | **只读瘦客户端**（M4.1，声明偏离）：V4 本体 1568 行不整体搬（依赖 types/whisper/assistant 拉链过宽），按同名列序/同签名复刻 Get/FindByName/List；库只读不回写（V4 同红线），写入仍由 V4 维护、V5 经 -migrate-charlib-from 整库快照同步 |
| `internal/proposaltools/` | 移植层（M3.1）：V4 `builtin/proposal_tools.go` + `proposal_maintain_tools.go` 六工具，重接线见包头注释（store 注入/语义缝 nil/路径 P1-① 口径/confirm 闸双组/未开通工具指引改写） |
| `internal/xlsxedit/` | `internal/office/xlsxedit/`（随办公编辑链拷入；仅 fileutil/proc 导入改写，8 文件与 V4 一致） |
| `internal/panelface/` | **V5 自有**：面板 HTTP 面的回环地址硬闸（`RequireLoopback`）与请求 Guard（三个面板守护共用） |

V4 侧这些文件变更时**人工同步**：重拷 + 重放同样的机械改动 + `costtools/`、
`proposaltools/` 逻辑比对。V4 仓库保持只读，V5 不反向改它。移植层（`costtools/`
`costlib/` `officetools/` `proposaltools/` `wenxues/` `characterlib/` `longdocs/`
`diagtools/`）带 V5 修订：从 V4 整文件重拷会冲掉，重拷前先对照包头的 V5 注记与
下面这节。

### V5 自有修订（2026-12-13 审查）

- `internal/panelface/`：面板 HTTP 面只绑回环地址 + 请求 Guard。
- `internal/dbcopy/`：`ReadOnlyDSN`（`mode=ro` 只认 `file:` 前缀 DSN，裸路径后不生效）、`SameFile`。
- `internal/characterlib/`：只读 DSN；全列 `COALESCE`（迁移补列出的 NULL 不再让整行读取报错）；`Close()`。
- `internal/wenxues/`：写族书锚检查（多书书库下不给 `book` 即拒）、工具调用串行 + panic 兜底、
  `timeline_append` 读失败即中止并原子写。
- `cmd/gaea-wenxue/migrate.go`：源库与目标库是同一文件即拒；快照先落临时库，对账/补列后才换入，
  旧目标改名 `.bak-<时间戳>`。
- `cmd/*/httpface.go`：面板 HTTP 面（造价/方案/文学），V5 独有。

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
- 文学域（M4.1）：第三个 exe `gaea-wenxue-sidecar.exe`（cmd/gaea-wenxue，21 工具，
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
- 语义检索：接入 `vecindex` + embedding 客户端（依赖本地 bge-m3 服务）
- UsageHint loop-guard（MCP 无对应钩子，现由 action=help 兜底）按需再评估
