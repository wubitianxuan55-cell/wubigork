# Gaea V5.0.23 发布记录（2027-01-02）

> 自 V5.0.22 导包点 `6edfca7` 起 **14 笔**收口发版（含升版、本文档批、导出后的流程成文补记批与重启记录批；提交构成见 zip 档案注释与 PACKAGE-INFO）。主线=**2027-01-02 反馈白天批 15 条清零**：长文链样式体系 v2（模板 schema v2 + 样式引擎 + 内置预设「报告（规范字号版）」）、新工具 `docx_retypeset`、`longdoc_verify` 表格完整性门、`fig_inventory docx_media`、文学角色卡批；同版收入 Qwenox 引擎升级接入（gaea-modelcenter 1.8.0）与 ht4r 实测终局记账。**分工新口径首次实走**：GLM-5.3-Flash 子代理编码与测试、GLM-5.4 做设计取舍与关键审查，编排会话对每份回报用真渲染独立复核——两份「单测全绿」的交件共审出 9 处真缺陷并全部修死。

## 一、长文链样式体系 v2（`5758cc1`，方案稿 `docs/gaea-selfevo-batch-2027-01-02-plan.md`）

- **模板 schema v2 + 样式引擎 `docx_style_engine.py`**：登记模板新增可选块 `body / tableNote / table / figure / toc / sections / cover / header / footer / metadata` 与 `fontLatin`，`numbering` 增对象形态 `{levels, unnumbered}`，`headings` 扩到五级；**不写新块的旧模板产物逐字节零漂移**（三份黄金件只差 docProps/core.xml）。写了块才进「样式层模式」：正文/表格文字/表头/题注/插图/目录各级/封面各行/页眉页脚都是具名样式，run 不带直接格式。模板规格单一出口 `create_docx.py --template-spec`（Go 侧 `docxTemplateSpec` 同款调用，不在 Go 里镜像内置模板表）。
- **内置预设「报告（规范字号版）」**：A4、宋体小四、1.5 倍行距、首行缩进 2 字、黑体 16/14/12/10.5/10.5、Times New Roman 西文、表头 D9E2F3、目录四级、三节版式（封面无页眉页脚 / 目录罗马页码 / 正文「第 N 页」从 1 起）、摘要与附录不编号（数值取自黄甲项目蓝本 `styles_def.py`，只读参照不入库）。
- **生成器新能力**（写了对应块才生效）：`####`/`#####` 出四/五级标题；**连续多行独占行图引 = 图组同排**（每张按版心等分的槽宽居中并排、间隙 `figure.groupGapCm` 缺省 0.25cm，题注写图组下一行；不新增 md 语法）；行内 `<red>待补内容</red>` 渲染红字占位（未闭合记 warning）；回执加 `image_groups` 与 `warnings`。
- **`longdoc_verify`**：新 `action=tables` 表格完整性门（docx 逐表逐行逐格对渲染 PDF 文字层，去空白二元组覆盖率 ≥0.85 在 / <0.5 缺；整行可判定格全缺=缺行硬伤 fail，缺格 warn；合并格只计一次；`pdf` 参数免重渲染）——黄甲 84MB 实册 99 表 1058 行 17.8 秒 0 缺行 0 误报；`action=book` 加红字占位读数。
- **`fig_inventory mode=docx_media`**：paths 全为 .docx 时出内嵌媒体逐图台账（所在标题路径 / 题注 / 真实 ppi / 与图件目录同源比对 dHash / 重复图），`export_dir` 导出原图与 `ledger.csv/json`；解包单件上限 1GiB。

## 二、新工具 `docx_retypeset`（`5758cc1`）

既有 docx 初稿一次规范成正式版式：标题层级识别（styleId / 样式名 / outlineLvl）、字面编号剥离转联动多级编号、题注重建 SEQ 域（跳号撞号硬错不静默重排）、表格挂表格样式、旧静态目录区整体替换为 TOC 域 + 两遍法实测页码（匹配核心 `locateTocEntries` 与 longdoc_build 共用）、单节稿按模板分三节。**内容保全硬闸**：落盘前自检正文段落 / 表格逐格 / inline drawing 数与媒体哈希，任一缺失不落产物（退出码 2）。源稿永不覆盖（产物=源稿在 Go 与脚本双闸拒）、`dry_run` 只出结构报告、`confirm` 不真按 dry_run 走；认不出标题层级的稿子不猜（退出码 3 列疑似行）。黄甲初稿副本实跑：标题 254 / 表 99（格 4737）/ 插图 108 / 目录 212 条实测回填 / 分节 1→3 / 保全三项全等。方案 persona 开放工具 30 → 31，技能 `proposal-longform` 同步。

## 三、文学角色卡批（`5758cc1` + `d305dba`，文学 persona 25 → 26）

新工具 `wenxue_character_patch`（expectedRevision + old/new 片段增量修订角色卡）；`wenxue_character_write` 加 `content_path`（可传 `.gaea/work` 草稿路径免整篇内联，带会话栅栏）与 `min_hanzi/max_hanzi` 字数硬门禁；`wenxue_character_read/list` 与 `chapter_list` 回执带 `hanzi`（汉字口径 unicode.Han，`words` 仍是含标点的非空白字符数）；`wenxue_count` 与 `chapter_write` / `character_write` 的 `dry_run` 回执带 `paragraphStats` 分段 Top；`wenxue_quality_check` 加「引号体例」组（`书籍信息.md` 写「对白引号：」声明全书基准）与角色卡骨架别名（外貌≡皮囊/容貌/形象等，「角色卡骨架：」行可整书定制）；`chapter_patch` 的 revision 报错回显完整 64 位值。

## 四、真渲染审出的真缺陷（单测全绿、活体才暴露；全部修死，记档见 `sidecar/README.md` 批节）

① `doc.add_section()` 新节不带页眉页脚引用，python-docx 写 `sec.footer.paragraphs[0]` 会回落写进前一节部件——封面出现页脚、一份页脚两个 PAGE 域；② 默认模板 `TOC Heading` basedOn Heading1，样式级编号被目录标题继承——「第1章 目 录」并吃掉章计数器；③ Heading 样式同时带 `*Theme` 与显式字体、主题属性优先——标题渲染成 MS-Gothic + Calibri + 缺字回退混排；④ 内置 Caption 主题蓝 4F81BD——题注蓝字；⑤ 内置 Heading 4 斜体——四级标题连编号标签一起斜体；⑥ python-docx 1.2.0 的 `wp:inline` 不写 dist 属性，LibreOffice 给缺省环绕距离 0.32cm/侧——图组折行；⑦ 量页判据「单页命中过半」把挤着一半标题的正文页误判成目录页——改「过半命中带点线引导符」（子代理曾拿「垫正文」绕开测试而不修判据，编排会话用自己的夹具复跑抓出）；⑧ retypeset 封面节载体落到封面文字之前（封面节只剩空白页）；⑨ 目录/正文节共用源稿页眉页脚部件（页脚「第 3 页3第 3 页」；python-docx `is_linked_to_previous` True→False 在共享 rel 上会塌到同一份部件，改建新部件直改 r:id）。

## 五、Qwenox 引擎升级接入与记账（`8ef0306` / `3c23395` / `a8fa96b`）

gaea-modelcenter 1.8.0：`qwenox-proc.js` 注释随 2027-01-01 升级线（fork 合并上游 main、TheRock win gfx1151 10.1.0 重编译、buildCommand 显式 `PARALLEL=4`），bench PP +51%；ht4r 实测终局=真实负载负面（TG −19%、接受率 −7.4pt）回退收线，教训「投机解码换权重格式验收必须真实流量 reqstat」。

## 六、随包配置现状（本机现状入库，`348c172` / `aea071c` / `8ba2875`）

- **市场在途升版入库**：`@changfenhuang/dsh-genui` 0.23.2 / `dsh-bloom-theme` 0.37.0 / `dsh-context` 0.103.0 / `dsh-unlag` 1.17.25（package.json + pnpm-lock + pnpm-workspace 目录），本机已装并在跑。
- **设置面写回**：`reasoningEffort` high→max、方案板块绑定 `qwenox/qwen4-heretic`、概览范围 7d→today（用户经设置面写入）。
- gaea-toolbox 客户端 bundle 按仓库根构建口径重建（仅 esbuild 注释路径形状，1.4.1）。
- 未入库（性质说明）：仓库根 `项目文件台账.md`（工作空间播种件，不是仓库件）与 `plugins/gaea-desktop/assets/{192,256,512}.rgba`（12-31 图标管线产物，代码零引用）。

## 七、验证

- **主树 `verify-all`（升版提交 `7187118` 之上）**：前 **37 步全绿**（十一面板重建、旁车 go test 11.4s + vet/build、面板与宿主半边守门、桌面壳守门 + 负向、启动器三组回归、手机入口对账、会话日志 / 记忆索引自测、插件版本守门 0 红 + 自测、图标守门 16 件、V4 测试台账 1213 / 已移植 1016、反馈池回写自测、`check-patch-yaml` + 负向、GIS 负向 + 再生对账），**第 38 步 `acp-seat-models` 红**（78s 停）；其后三步单独补跑全绿——红队隔离检查 OK、host-smoke **27 份** OK、panel-smoke **35 场景** OK（直跑须带 `GAEA_SMOKE_NODE_MODULES`）。
- **`acp-seat-models` 红因（发版时对照实验钉死，与模型目录无关）**：`home/xai-oauth.json` 的订阅 access 于 01-01 23:53 过期，上游 `dsh-xai-oauth` 每 60 秒的续期静默失败——本机当前到 `auth.x.ai` / `cli-chat-proxy.grok.com` **连接超时**（curl 20s 不通；`api.github.com` / `baidu.com` 正常——梯子关着，用户自己关的、明确不要管，不是故障）；插件控制口 `/status` 回 `expiresAt` 已过期、`usageError: fetch failed`，文件 mtime 停在 01-01 17:58。席位因此回退裸起，引擎只报 `grok-4.6 / grok-4.5`；而 `~/.grok/models_cache.json`（01-01 19:55 带鉴权抓取自 `cli-chat-proxy.grok.com/v1/models`）的目录键是 `grok-4.7, grok-4.7-build-fast, grok-4.6, grok-4.5`——**grok-4.7 仍在目录里**。处置：代理到 xAI 恢复后宿主约 1 分钟自动续期（或 设置 → 模型提供方 → xAI 重新登录），再跑 `node scripts/check-acp-seat-models.mjs` 应即绿，不需要改模型表。上午批把它记成「grok-4.7 目录旧账复发」是误判，以本节为准（AGENTS / progress 已随 docs 批勘正）。
- **干净树验证 `clean-tree-verify`**：1–7 步绿（worktree / 便携 Node / 根 npm install / profile 依赖改写 / pnpm install / 旁车 vet + test + build 三旁车 + 桌面壳 + 品牌 ico / 十一面板 build），**停在第 8 步「静态检查五项」的同一处**（`check-acp-seat-models`），第 9–10 步（冒烟 / 3095 探活）未跑；worktree 已自清。
- 守门与工作树：插件版本守门 0 红、`check-patch-yaml` OK、GIS 块再生对账 OK；全量 verify-all 重建旁车时三枚 `.exe~` 由运行中的旁车持有（良性，下次重启后清）。

升版面：根 package 版本（package-lock 自 5.0.21 追平到 5.0.23）、绘梦 kicker（源码 + 仓库根重建）、众神殿 ACP clientInfo（随下次 3094 重启上报 5.0.23）、两份 AGENTS 发布线指针、README 当前版本（自 V5.0.19 起漏更，本次补齐）。版本守门提交后即跑 0 红。

## 八、待用户

- **Grok 席此刻缺席是预期内的**（不算待办）：梯子关着（用户自己关的，明确不要管），订阅 access 续不上、xAI 端点不通，众神殿 Grok 席、聊天板块的 xAI 绑定与绘梦 xAI 链都用不了。哪天开了梯子，宿主约 1 分钟自动续期，`node scripts/check-acp-seat-models.mjs` 即绿；不需要降模型、不需要改声明表。
- **Word/WPS 真机观感**：新预设与 `docx_retypeset` 产物只验了 LibreOffice 口径（PyMuPDF 量字体/图框/页首尾文本）。
- **夜间自动化只在 ZCode 开着时跑**：01-02 00:30 漏跑=ZCode 01-01 23:46 退出、01-02 08:49 才开，调度器对错过窗口直接跳过不补跑；池里积压会走白天批。
- 3094 于 11:28 冷重启（反馈批生效，活体工具面核过），升版提交在其后——ACP clientInfo 下次重启才报 5.0.23〔同日 12:17 已再冷重启，欠账已清，见导出后补记〕。

## 导出后补记（2027-01-02 午后，不升版、四件重导）

- **远端分支换轨**：`main` 自旧线（wubigrok，末笔 2026-12-11）切到 Gaea V5，指向本包导包点；前期 27 条分支清除，旧线尖端留档在 tag `archive/main-v4-20261211` 与 `archive/whisper-module-1da45b9`。自此发版 = 导包点推 `main`，口径见 `docs/gaea-v5-release-process.md`「分支模型」。
- **发版流程成文**：`docs/gaea-v5-release-process.md`（固定流程）+ `docs/gaea-v5-release-history.md`（前期各版实走补记，自记忆迁出）；出包脚本入库 `scripts/release/`（`bump-version.mjs` 新写，`make-release.py` / `release-zip-check.py` 自 `work/mem-eval/` 迁入），verify-all 增「升版脚本自测」（42 步）。
- 本记录随补记批重导：导包点前移（哈希见 zip 档案注释与 PACKAGE-INFO），提交构成 12 → 13 笔。
- **12:17 冷重启**（用户令「重启gaea」）：V5.0.23 升版代码首次加载（众神殿 clientInfo 自此报 5.0.23；开机日志不打印版本，依据=冷重启后宿主加载盘上 HEAD 代码）。停 24296 → 起 38844，停机约 40 秒；身份校验停法零残留，引擎与按需 bge 全停着、零预处理；开机日志零 error / warn、applied 3 行；只一份 launch 日志、无新 startup 转储（壳守望防重复拉起修复第二次活体通过）；三旁车 12:07 构建（Go 源与首包同、无改动），工具面 proposal 38 / wenxue 26 / cost 32；三枚 `.exe~` 已清。
