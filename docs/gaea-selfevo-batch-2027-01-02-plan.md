# 反馈批 2027-01-02：分诊、方案与分步实现

> 消费对象：反馈池 `home/storages/gaea-selfevo/model/` 里 15 条 `status=new`（2027-01-02 08:49 盘点）。
> 两簇来源：**方案簇** 6 条来自黄甲完工报告项目（2026-12-30/31 提交，用户 01-01 白天已批「同意建议，继续处理」）；**文学簇** 9 条来自《原罪》重写夜（2027-01-01，qwenox 按 persona 触发行主动提交）。
> 分工口径（用户令）：设计取舍与关键审查 = GLM-5.4（编排会话）；日常编码与测试 = GLM-5.3-Flash 工作会话；跨模块需求先定方案再分步实现——本文即方案。
> 夜间消化 01-02 00:30 **漏跑**（自动化 `lastRunAt` 停在 01-01 00:30、无晨报；下次 01-03 00:30），所以这批由白天批处理。

## 0. 分诊表

| # | id | 对象 | 严重度 | 核实结论 | 处置 | 工作流 |
|---|---|---|---|---|---|---|
| 1 | fbmya7t2iq-0 | longdoc_verify layout | medium | 属实：layout 只查空白页/越界/ppi/稀疏页，渲染后整行丢失不在任何门内 | 做：新 `action=tables` | L2 |
| 2 | fbmyab70br-0 | longdoc_build 图组 | medium | 属实：图引逐行成块，连续多图=多幅通栏 | 做：连续图引行=同排图组（不新增 md 语法） | L1 |
| 3 | fbmyab70ca-0 | fig_inventory docx 输入 | medium | 属实：`.docx` 现只经转 md 扫题注，媒体清单/显示尺寸/归属章节读不到 | 做：`mode=docx_media` | O |
| 4 | fbmyab80l6-0 | longdoc_build 编号/红字/表格 | medium | 属实：所有一级标题都被编「第N章」；无行内标记；表格参数不可配 | 做：numbering.unnumbered + `<red>` + table 块 | L1 |
| 5 | fbmyb6zf7d-0 | docx_retypeset（新） | medium | 属实：现有 docx 件只改字（docx_apply）或 COM 实时档 | 做：`docx_retypeset` 工具 | L3 |
| 6 | fbmyb6zf88-0 | 格式模板 schema | medium | 属实：标题只到 3 级、无 body/table/toc/sections/cover；①`--check-template` 可读性已修（b0ff841） | 做：schema v2 + 内置预设「报告（规范字号版）」 | L1 |
| 7 | fbmyctenyu-0 | wenxue_quality_check 引号体例 | low | 属实：标题体例组只查文件名标题与零引号章 | 做：「引号体例」组 | W |
| 8 | fbmycwtqx5-0 | wenxue_count / chapter_write dry_run 分段字数 | medium | 属实：逐段统计 `wenxueParagraphHanzi` 已有，只挂正式回执与 chapter_patch 回执 | 做：count 与 dry_run 回执补分段 Top | W |
| 9 | fbmycz4k0i-0 | subagent xai/grok-4.7 403 | medium | **非鉴权**：子会话 `7d9537bb…` 日志原始响应 `xai API error (403): "I'm sorry, I can't help with that request."`——xAI 内容过滤拒了书稿内容；上游把 403 一律映射成 `code: AUTH` 才误导 | wontfix（非 Gaea 缺陷）+ 上游误标留档 | — |
| 10 | fbmyd6ihkf-0 | character_write 回执 hanzi | low | 属实：回执 `words`=`wenxueCountWords`（含标点），无 hanzi | 做：并入 W1 | W |
| 11 | fbmyd6xamp-0 | character_patch 缺失 | medium | 属实：角色卡只有整卡覆写 | 做：新工具 `wenxue_character_patch` | W |
| 12 | fbmyd7wvsh-0 | quality_check 角色卡骨架硬认「外貌」 | low | 属实：`wenxueCardSections` 六节硬编码、`## ` 全等匹配 | 做：别名 + 书籍信息.md 声明 | W |
| 13 | fbmyd89szx-0 | character_list 无 hanzi | medium | 属实，且 `chapter_list` 同样只有 words（反馈以为它有） | 做：两个 list 都加 hanzi | W |
| 14 | fbmyd89t0e-0 | character_write 无 content_path | medium | 属实 | 做：并入 W2 | W |
| 15 | fbmydb3900-0 | chapter_patch 报错截断 revision | low | 属实：`wenxueClip(…, 12)` 截 64 位 sha256 | 做：回显完整值 | W |

核实取证留档：文学簇逐项行号原文见编排会话工作稿（Flash 检索会话「Flash 核实·文学簇」，2027-01-02）；方案簇对照 `create_docx.py` 全文、`longdoctools.go` / `longdocverify.go` / `fig_inventory.go` 与黄甲项目自带的排版工具（`D:\新工作\bangong\黄甲\工具\报告排版规范化\`——用户自己 12-31 写的 `reformat.py` + `styles_def.py` + README，是本批样式体系的事实蓝本；只读参考，不入库）。

---

## 1. 方案簇：长文链样式体系（跨模块定案）

### 1.1 现状（事实）

- `create_docx.py`（内嵌，1685 行）= Markdown → docx 生成器。模板 schema v1 字段：font / headingFont / fontSize / lineSpacing / pageSize / marginsCm / tableFill / headings（1~3 级）/ numbering（false 或 ≤3 层格式数组）/ caption / coverStyle / headerBorder / headerText / footerText / bid / imageWidth。不认识的字段报错。
- 标题编号 = 样式层多级列表（Heading1~3 链接 abstractNum），**所有一级标题都进编号序列**，只有与文档标题同文的首个 H1 用段落级 `numId=0` 摘出。
- 正文段落只设行距；run 逐个写直接格式（字体/字号/颜色），没有具名段落样式。表格恒 `Table Grid` + 表头底色 + `cantSplit` + 小表（≤15 行）同页 + 表头 keepNext，列宽按内容权重自动分配。
- 题注 = SEQ 域 + 书签，图题在图下、表题在表上 keepNext；目录 = TOC 域（`\o "1-2"`）带两遍法实测缓存；单节；封面 standard / bid 两形态。
- 内嵌脚本物化是**单文件**的：`bundledSkillScripts` 按 `rel → embed 路径` 一对一，物化到 `%LOCALAPPDATA%\gaea\builtin-skills\<sha6>\docx\scripts\<脚本>`。
- 两遍法目录在 Go 侧：`longdocTocHeadingRe = ^#{1,2}`（只收 H1/H2）→ `measureTocEntries` 渲染取页。
- `longdoc_verify` 六门里没有任何一门口查「docx 里的表行在渲染 PDF 里还在不在」。
- `fig_inventory` 对 `.docx` 输入只走 `mdvLoadText`（转 md 后扫题注/图引）。

### 1.2 定案

**单一事实源 = 格式模板 JSON（schema v2）。** 三件消费同一份模板：`longdoc_build`（从 md 生成）、`docx_retypeset`（把既有 docx 规范化）、`longdoc_verify`（读数对账）。模板表达得足够全，就不再需要「生成器一套、后处理脚本一套」两套事实源。

- **不采用「样板 docx 当模板（直接导入 styles.xml+numbering.xml）」**：样板导入要再配一张「语义块 → 样式 id」映射表，且分节/页眉页脚/页码格式不在 styles.xml 里，导入面收不住；留作后续「样板 → 模板 JSON 转换器」的口子（本批不做）。
- **全部新块可选、缺省即现行行为**：不写新块的旧模板与七张内置模板，产物不变（只有 docProps 清掉 python-docx 残留这一处例外）。文学成册 `wenxue_book_build` 走同一链，不受影响。
- **样式落样式层，不落 run 直接格式**：写了 v2 块的文档，正文/表格文字/表头/题注/插图/封面/目录各级都是具名样式（Word/WPS 样式窗格里可改可复用）；run 不带字体字号直接格式。旧路径（无块）保持 run 直接格式。
- **图组不新增 Markdown 语法**：连续图引行（中间无空行、无题注行、无其他块）= 同一图组、同排并排；要分成两幅图就空一行或插题注行。每张照片仍是独立 `![]()` 引用——`md_validate` / `longdoc_manifest` 的图引存在性与计数、`fig_inventory` 逐张台账全部照旧成立，「图题数 vs 照片张数」天然可分；原图各自内嵌，不拼版不重采样。

### 1.3 schema v2 新增字段（全部可选）

| 字段 | 形态 | 写了之后 |
|---|---|---|
| `fontLatin` | string | 西文字体（w:ascii / w:hAnsi）；东亚字体仍是 `font` |
| `body` | `{size?, font?, fontLatin?, firstLineIndentChars (0~4，缺省 2), align (both\|left\|center，缺省 both), spaceBefore (0), spaceAfter (0)}` | 建「报告正文」样式（styleId `ReportBody`）；普通段落/列表/代码段以它为底 |
| `headings` 的 `"4"`、`"5"` | 同 1~3 | 四/五级标题；md `####`→4 级、`#####` 及更深→5 级（**解析恒如此**，没写 4/5 时按 3 级字号递减出缺省） |
| `numbering` 对象形态 | `{"levels": […≤5 层], "unnumbered": ["摘要", "附录"]}` | 旧形态不变（`false`=字面；数组=只给格式）。`unnumbered` 按**剥前缀后的标题文本前缀匹配**；命中的 H1 及其后直到下一个「被编号的 H1」之前的所有下级标题都不编号、保留字面（章计数器不前进）；静态目录条目的编号照同一规则算 |
| `tableNote` | `{font?, size (缺省正文字号−3), color (262626), spaceBefore (3), spaceAfter (9), prefixes? (["注：","注:"])}` | 段首命中前缀的段落用「表注」样式（不缩进） |
| `table` | `{styleName? ("报告表格"), font?, fontLatin?, fontSize (9), lineSpacing (1.08), headerBold (true), headerAlign ("center"), cellAlign ("left"), vAlign ("center"), cellPadding [上,左,下,右] twips (40,85,40,85), borders {top,left,bottom,right,insideH,insideV: [八分之一磅, 颜色]}, headerBottomBorder [8,"000000"], headerFill (取 tableFill), cantSplit (true), keepTogetherRows (15), colWidths: [{header:[…表头各列], cm:[…]}]}` | 建表格样式 + 「表格文字」「表格表头」段落样式；`colWidths` 按**表头各列文字序列全等**匹配，命中的表用给定列宽，未命中的照内容权重自动分配并在回执 warnings 里点名 |
| `figure` | `{spaceBefore (6), spaceAfter (2), groupGapCm (0.25)}` | 「报告插图」段落样式（居中、与题注同页）；图组间隙 |
| `toc` | `{levels (2；1~5), size?, font?, boldLevel1 (true), indentPerLevelCm (0.74), title ("目 录"), titleFont?, titleSize (正文字号+4)}` | Go 侧按 `levels` 抽目录条目；TOC 域 `\o "1-N"`；`TOC1~N` 样式（点线制表位对齐版心右缘） |
| `sections` | `{cover:{header(false),footer(false)}, toc:{pageNumbers ("upperRoman"\|"lowerRoman"\|"decimal"\|"none"), restart (true)}, body:{pageNumbers ("decimal"), restart (true), footer ("第 {page} 页")}}` | 封面+目录都生成时出三节版式：封面节无页眉页脚、目录节罗马页码、正文节阿拉伯页码从 1 起（`w:pgNumType`）；两遍法回填的目录页码按**显示页码**（物理页 − 正文起始页 + 1） |
| `cover` | `{title:{font,size,bold}, subtitle:{…}, author:{…}, date?:{…}, showDate? (false)}` | standard 封面各行走具名样式 |
| `header` / `footer` | `{size, color, align (left\|center\|right), font?}` | 页眉页脚样式（现行缺省：正文字号−2、灰 606060、居中）；`headerBorder` 增接受对象 `{sz, color}` |
| `metadata` | `{title?, subject?, creator?, keywords?, description?}` | 写 docProps/core.xml。**无论写不写，生成器都清掉 python-docx 缺省残留**（author / last_modified_by = "python-docx"） |
| `<red>…</red>`（行内标记，非模板字段） | — | 正文/列表/表格单元格里渲染成 FF0000 run（占位红字）；未闭合的 `<red>` 进 warnings |

校验照 v1 纪律：字段级人话报错，不认识的字段点名。`--print-schema` 文档与示例随 v2 更新；`--check-template` 打印归一后的 v2 规格。

**内置预设「报告（规范字号版）」**（`BUILTIN_TEMPLATES` 新键，数值取自黄甲 `styles_def.py`）：正文宋体 + Times New Roman 小四 12pt、1.5 倍行距、首行缩进 2 字符、两端对齐；H1~H5 黑体加粗 16/14/12/10.5/10.5（H5 宋体加粗），段前 12/12/10/8/6、段后 12/6/4/3/3；编号 `%1 / %1.%2 / … 五层`，`unnumbered` = 摘要/目录/参考文献/致谢/附录；题注黑体+TNR 小五 9pt 居中（图题段前 3 段后 12，表题段前 9 段后 3 且 keepNext）；表注宋体 9pt 色 262626；表格：宋体+TNR 9pt、行距 1.08、上下外框 1.5pt 黑、左右外框与内线 0.5pt（内线灰 595959）、首行底纹 D9E2F3 加粗下边线 1pt、单元格边距 40/85 twips、vAlign 居中；插图段前 6 段后 2 居中 keepNext；目录收 1~4 级、五号 10.5pt（一级加粗）、每级缩进 0.74cm；三节版式（封面无页眉页脚 / 目录 upperRoman / 正文 decimal 从 1 起、页脚「第 {page} 页」）；页眉宋体 9pt 灰 595959 右对齐 + 0.5pt 下框线 A6A6A6；封面 黑体 24/26/18 + 宋体 15 加粗/14；A4、页边距 2.4/2.2/2.5/2.3、图满版心。`docxExtFlags` 加这个模板名的探测行；`longdoc_build` 的 `template` 参数说明列上它。

### 1.4 文件布局与内嵌物化

- 内嵌目录 `sidecar/internal/longdocs/bundled/docx/` 改为三件：
  - `docx_style_engine.py`（新，纯库无 CLI）：模板 v2 的 `validate_template` / `normalize_template`、具名样式/多级编号/表格样式/分节与页码格式/TOC 域与缓存/题注 SEQ/页眉页脚的构建函数、`<red>` 行内 run 切分。生成器与 retypeset 共用。
  - `create_docx.py`（改）：md → docx 生成器；import 上述库（同目录），import 失败给人话（「内嵌脚本未成套物化」）。
  - `docx_retypeset.py`（新，CLI）：既有 docx 规范化。
- Go 物化改造（`seams.go`）：`bundledSkillScripts` 从「单文件映射」改为「目录映射」（`docx/scripts` → `bundled/docx`、`pptx/scripts` → `bundled/pptx`），把目录下**全部常规文件**物化进同一缓存目录 `<cache>/<sha6(按文件名排序的全部文件名+字节)>/<rel 目录>/`；`FindCreateDocxScript()` 签名不变，新增 `FindDocxRetypesetScript()`。工作区播种副本优先的查找序不变。
- 模板规格的单一出口：`create_docx.py --template-spec <内置名|模板文件>` 打印归一后的 v2 规格 JSON。Go 侧（`longdoc_build` 的目录条目抽取、页码偏移）要读 `toc.levels` / `sections` 时调它，不在 Go 里镜像内置模板表。

### 1.5 生成器改造点（`create_docx.py`，写了对应块才生效）

1. 解析：`####`→heading4、`#####`+→heading5；连续图引行 → `imagegroup` 块（单张仍是 `image` 块，旧行为不动）。
2. 编号：`unnumbered` 集与「未编号 H1 的下级一并不编号」传播；多级编号层数随 `levels`（≤5）；静态目录条目 `decorate_toc_entries` 同口径。
3. 行内：段落/列表/表格单元格文本里的 `<red>…</red>` → FF0000 run；REF 域逻辑照旧。
4. 样式层：`body` / `table` / `tableNote` / `figure` / `toc` / `cover` / `header` / `footer` 各块出现时建具名样式并让块走样式；表格 `colWidths` 表头签名匹配。
5. 分节：`sections` + 封面 + 目录 → 三节；`w:pgNumType` 的 fmt/start 按块写；页眉页脚按节 `linkToPrevious=false` 各自写。
6. 图组：同一段落里 N 张 inline picture（`run.add_picture`），每张槽宽 = (版心宽 − 间隙×(N−1)) / N，再受「原生宽度」与「有效分辨率 ≥150ppi 不放大」两条上限约束；后随题注行时图组段 keepNext；每张图照旧记一条落纸读数（带 `group` 序号）。
7. 回执：新增 `image_groups`（组数）、`warnings`（未命中列宽签名的表、未闭合 `<red>`、无题注的图组等）；`images` 仍是内嵌张数。
8. docProps：清 python-docx 残留；`metadata` 块有则写。
9. Go 接线（`gaeaexport.go` / `longdoctools.go`）：`docxScriptReceipt` 读 `image_groups`，回执图片对账行加「图组 G 组并排」；目录条目正则按 `toc.levels`；三节版式下两遍法页码换算成显示页码。

### 1.6 `docx_retypeset`（A5）——既有 docx 版式规范化

**定位**：把「普通初稿 docx」一次性规范成样式分离、域可更新的正式报告排版，**不改任何正文语义与数据**。来源不限（长文链生成、python-docx 系生成、WPS/Word 导出的单节稿）。源稿永不覆盖，产物另存。

**工具面**（Go 注册在 longdocs，MCP 名 `docx_retypeset`）：

- `path`（必填，源 docx）、`output_path`（必填，不得等于源；已存在须 `overwrite=true`）、`template`（内置名或登记模板名；缺省「报告（规范字号版）」）、`toc`（缺省 true：识别到目录区就重建 TOC 域并两遍法回填页码）、`dry_run`（只出结构报告不写文件）、`confirm`（V5 写入闸）、`keep_bold`（缺省 false：清直接格式时是否保留加粗）、`unnumbered`（追加不编号标题前缀）、`cover_map`（封面行→角色显式指定：`{"<行序号或行文>":"title|type|draft|org|date"}`）、`metadata`、`workspace`。

**识别规则**（确定性，逐条进结构报告；蓝本=黄甲 README §4）：

1. 标题：段落样式 styleId `Heading1~5` 或中文稿的 `1~5`，或样式名 `heading n` / `标题 n` → n 级；直接 `outlineLvl` 兜底。源稿一个标题都认不出时**不猜**——报告里列出文本形态像标题的行，提示用长文链重出或人工套标题样式后重跑。
2. 编号：字面前缀 `1 / 1.1 / …` 剥离转联动多级编号；`unnumbered`（模板里的 + 调用追加的）命中的 H1 及其后下级保留字面（同 1.3）。模板 `numbering=false` 则全字面。
3. 题注：`^(图|表)\s*([0-9A-Z]+)[-–—]\s*([0-9]+)([A-Za-z])?\s+(.+)$` → 图题注/表题注，重建为 SEQ 域题注（序列名编码章号，与生成器同款）；章内序号不连续/撞号 → 硬错退出（列出位置），不静默重排。
4. 插图：含 `w:drawing`（inline）的段落 → 报告插图样式；锚定浮动图/文本框不动并计入「未支持」。
5. 表注：`注：` / `注:` 开头 → 表注样式。
6. 预留位：以 `【` 开头的段落逐字节不动。
7. 正文：其余非空段落 → 报告正文；清 run 直接格式（字体/字号/加粗等），**彩色文字只保留颜色**（红色待补标注保色）。
8. 表格：全部表 → 模板表格样式；首行表头、其余表格文字；去表头单元格直接底纹（由表格样式首行条件提供）；单元格 vAlign 居中；清单元格 run 直接格式（保色）。封面区内的表不动。
9. 空段：正文区（第一个标题之后）无样式无图的空段清除；相邻两表之间与文末表后各留一个（表合并约束 / body 须以段落收尾）。
10. 目录区：正文里匹配 `目 录 / 目录 / 目  录` 的段落为目录标题；其前为封面区、其后到第一个 H1 之间为旧目录区（整体替换为 TOC 域 + 缓存条目）。
11. 封面：目录标题之前（无目录则第一个 H1 之前）的非空行为封面区；按首 run 字号就近映射到模板 `cover` 各行样式（显式 `cover_map` 优先）。
12. 分节：**源稿恰为单节**且识别到目录区时，按模板 `sections` 出三节（封面节/目录节的节载体 = 目录前最后一个空段 / 旧目录区最后一个空段）；源稿已多节 → 分节与页眉页脚结构不动，只把页眉页脚段落交样式。
13. 文档属性：清 python-docx 残留，`metadata` 有则写。`settings.xml` 补 `themeFontLang eastAsia=zh-CN`；**不写 `updateFields`**（两遍法缓存已准，免去 Word 打开时的更新域弹问；F9 / 打印预览可全联动重算）。
14. 不做：附录表自动补题注（属内容生成，蓝本工具的可选项，本批不搬）。

**两遍法目录**（Go 编排，一次调用完成）：pass-1（页码占位、出 `toc_entries`）→ `docmd.ConvertToPdfFile` → `docmd.PDFPageTexts` → 定位每条首个命中页（复用 `measureTocEntries` 的匹配核心与目录页自匹配防护，抽成共用函数）→ 三节版式换算显示页码 → pass-2 从**源稿**重跑带页码。渲染链不可用 → 退回裸 TOC 域并在回执如实标注（与 `longdoc_build` 同口径）。

**内容保全对账**（pass-2 内自检，硬闸）：源稿与产物的正文段落文本（未编号标题按同一剥前缀口径比、题注按去空白后全等比）、表格逐格文本、inline drawing 数与媒体哈希——三项逐一对账；任一缺失 → 不落产物、非零退出、报告列前 20 处差异。

**回执**：产物绝对路径、模板、各角色计数（标题按级/正文段/图题注/表题注/表/插图/表注/清除空段/预留位保留/未支持项）、目录模式与实测页码条数、分节数、内容保全结果、sha256（Go 自算）、后续验证提示（`doc_render` / `longdoc_verify book·layout·provenance`）。

### 1.7 `longdoc_verify` 两处

- **新 `action=tables`（表格完整性门，A1）**：输入 docx（`path`；可选 `pdf` 免渲染）。从 `document.xml` 逐表逐行逐格取文本（gridSpan/vMerge 合并格只计一次），与渲染 PDF 文字层对账。口径：去全部空白后做**字符二元组覆盖率**（对表格内多行单元格被 pdftotext 逐行交错、单元格内折行都稳）——覆盖率 ≥0.85 判在、<0.5 判缺、其间判不确定；行内「可判定格」（归一后 ≥4 字）全部判缺 = **缺行**（硬伤），部分判缺 = 缺格（warn），无可判定格的行不计。回执：docx 表数/行数、可判定行数、缺行清单（表 K·行 M + 格文预览）、缺格清单；缺行 >0 → fail。
- **`action=book` 加红字读数**：`w:color w:val="FF0000"` 的 run 计数与位置（前 8 处「第N段」），>0 出 `[warn] 红字占位残留 N 处——交付前清零`。

### 1.8 `fig_inventory` 的 `mode=docx_media`（A3）

- `paths` 全为 .docx、`mode="docx_media"`（缺省 `md` = 现行台账不变）。可选 `export_dir`（导出原图 + `ledger.csv` / `ledger.json`）、`section`（只导出/只列标题路径命中该前缀的图）、`match_dir`（同源图库目录）。
- 逐个正文内联图（文档序）一行：序号 / 媒体文件 / 格式 / 原始像素 / 显示尺寸 cm（`wp:extent`）/ **真 ppi**（原始像素 ÷ 落纸英寸）/ 所在标题路径 / 上下文（前后非空段各 ≤24 字）/ 前后最近题注（`图X-Y` / `表X-Y`）/ SHA256（前 12 位）/ 同媒体被引用次数 / 所在段落内图片数（>1 = 图组）。
- 另列：未被正文引用的媒体（页眉 logo、封面图、未使用件）；矢量/不支持读像素的格式（EMF/WMF/WDP）像素记「矢量/未知」、显示尺寸照给。
- `match_dir`：可解码格式（PNG/JPEG/GIF）算 dHash（9×8），汉明距离 ≤10 记同源并标「有高清同源（源 N×M）/ 仅缩略图 / 无同源」；不可解码格式标「不支持比对」。
- 全部只读（除 `export_dir` 的落盘），回执照现行「Markdown 表 + 提示句」。

### 1.9 分步实现与验收口径

| 步 | 内容 | 验收 |
|---|---|---|
| L1 | Go 目录物化 + `docx_style_engine.py` + 生成器 1.5 全部 + Go 接线 + 内置预设 | 旧模板零漂移（无块模板：styles 里无 `ReportBody/TableText/FigCaption`、段落无 `pStyle=ReportBody`、`####` 改判 4 级除外）；预设：真 python 跑出 4/5 级标题、unnumbered、三节与 `pgNumType`、TOC `\o "1-4"`、表格样式与签名列宽、红字 run、图组一段三图；`go test ./internal/longdocs/...` 全绿；`GAEA_LIVE_PYTHON_REQUIRED=1` 实弹全绿 |
| L2 | `longdoc_verify` tables 门 + book 红字读数 | 造一张「渲染后缺 13 行」的样张：真渲染后 tables 门报缺行；完好样张 0 缺行；多行单元格大表不误报；`go test` 全绿 |
| L3 | `docx_retypeset.py` + Go 工具 + 注册 + 守门随行 | 黄甲完工报告初稿**副本**上实跑：结构报告计数对得上蓝本验收记录、内容保全三项全等、目录页码两遍法回填； dry_run 不写文件；输出=源被拒；工具面守门/中文说明表随行 |
| O | `fig_inventory` docx_media | 用带页眉 logo + 多章内嵌图的 docx 样本：逐图行字段齐、未引用媒体单列、真 ppi 算对、按节导出只出该节、dHash 同源命中；`mode` 缺省路径回归不变 |
| 收 | 审查（编排会话）：逐路读 diff、真渲染活体、`verify-all`、版本追平、回写池、提交、重启 3094 活体 | 见 §4 |

---

## 2. 文学簇（`sidecar/internal/wenxues/`，工作流 W）

- **W1 hanzi 口径统一**（#10 #13 #11 回执半边）：`wenxue_character_write` 回执加 `hanzi` / `hanziBody`（并加与 `words` 同值的 `nonSpaceChars`，口径名对齐 `wordCountRule`）；`wenxue_character_read` 加 `hanzi` / `hanziBody` / `revision`（sha256，同 chapter_read）；`wenxue_character_list` 与 `wenxue_chapter_list` 每项加 `hanzi`（`words` 保留）；`wenxue_character_write` 加 `min_hanzi` / `max_hanzi`（硬门禁，语义同 chapter_write：不过线拒写、min>max 拒）与 `dry_run`，回执 `hanziGate` / `gateFail` 同款。描述文案同步。
- **W2 content_path**（#14）：`wenxue_character_write` 加 `content_path`，围栏照 chapter_write（书工作区内相对路径含 `.gaea/work`；绝对路径收编为相对；工作区外拒；与 content 二选一）。顺带补一致性缺口：chapter_write / character_write 的 `content_path` 源文件命中会话件围栏（`.gaea/sessions/`）一律拒（读族入口已有同款围栏，这条路径漏了）。
- **W3 `wenxue_character_patch`**（#11）：新工具，参数 `book, name, path?, expectedRevision(必填), edits(1~20 × {old, new, replace_all?}), dry_run, min_hanzi, max_hanzi`；语义照 `wenxue_chapter_patch`（revision 不符拒、old 必须恰好命中一次除非 replace_all、原子写）；回执 `{path, name, applied, hanzi, hanziBody, nonSpaceChars, revision(新), wordCountRule}`。注册进 `WenxueExtraTools()`。persona「开放二十五个」与 `check-patch-yaml` 针 → 由编排会话改（补丁文件不在工作会话的许可范围）。
- **W4 分段字数**（#8）：`wenxue_count` 回执加 `paragraphStats: {count, top:[{seg, hanzi, nonSpaceChars, share, preview}]}`（按空行切段，复用 `wenxueParagraphHanzi`；`top_paragraphs` 参数 0~50 缺省 10，按 hanzi 降序）；`wenxue_chapter_write` dry_run 回执补与正式回执同款的分段字段 + Top。
- **W5 quality_check 两组**（#7 #12）：①「引号体例」组（warn）：逐章数 `「」`/`“”`（及 `『』`/`‘’`），书基准 = `书籍信息.md` 声明行（`对白引号：弯引号` / `对白引号：角引号`）否则按章多数派；与基准不一致且少数派 ≥5 处、或本章两种各 ≥5 处 → 条目；`对白不加引号` 豁免的书跳过。②角色卡骨架：内置别名组（外貌≡皮囊/容貌/形象、性格≡性格与算计/性格特点、当前状态≡状态/当前进度）+ 书级声明 `书籍信息.md` 的 `角色卡骨架：A、B、C…` 行覆盖节清单；命中任一别名即算有节；`character_write` 描述里的建议小节随改。
- **W6 revision 全量回显**（#15）：`wenxue_chapter_patch` 的 expectedRevision 不符报错里磁盘值与传入值都回显完整 64 位（只改这一处；其余 `wenxueClip` 调用点不动）。
- 验收：每项带正/负向用例；`go vet` + `go test ./internal/wenxues/... ./cmd/gaea-wenxue/...` 全绿。

## 3. 不做 / 留档

- #9 xai 403：wontfix。这本书的子代理用 glm / qwenox / deepseek；`subagent-model-selection-settings` 里的 xai 条目不动。上游件：403 带拒绝正文被映射成 `AUTH`（`dsh-llm-pi-ai` 的 xai 错误分类）与「list_subagent_models 不预检鉴权/可用性」两条并入上游 issue 脱敏稿待办。
- 样板 docx 导入、附录表自动补题注、`>` 引用块样式：记档不立项。

## 4. 收口

回写池走 `scripts/gaea-selfevo-resolve.mjs`（resolution 写判断理由、提交号、可复跑的验证命令）；提交按路径精确暂存（工作树里有别人的在途行：profile 三件、`gaea-toolbox/lib/client.js`、`项目文件台账.md`、`gaea-desktop/assets/*.rgba`）；插件版本随批追平（gaea-proposal / gaea-wenxue 连旁车源码一起算）；3094 冷重启后活体验收（工具面、真渲染、retypeset 实跑）。
