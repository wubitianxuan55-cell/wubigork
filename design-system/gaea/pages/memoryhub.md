# gaea 3.0 板块蓝图 · memoryhub 记忆中枢

## 2026-11-29 · 反馈层（AI 反馈加强；包 1b）

> - 触发：用户 11-29 两条口径——「反馈为了靠模型运行中暴露问题方便后期优化迭代，不能当记忆注入上下文」「反馈不用问我，模型自己决定，但要提醒他反馈」。
> - 性质：反馈是开发台账，不是记忆。独立库 `<userDir>\feedback\`（与记忆根 `memory\` 平级），一条一个文件；任何反馈内容不进会话前缀 / 召回 / `memory_search`，批次文件只生成不自动注入。写入不问用户；循环守卫首次越线（同工具同报错连续 3 次）时在对话尾部提醒模型，提不提由它定。
> - 技能检索（`ui-ux-pro-max --domain ux`）：采用「批量操作 = 勾选 + 操作条」「删除前确认」「成功给简短提示」「状态不得只靠颜色」「角标用 aria 原子播报」「筹片单行不折行」。
> - 信息架构（内容即界面，不做表格）：
>   - **顶部一句人话**：说明这是什么、不进上下文；板块面板里另给「去记忆中枢处理全部」的文字钮。
>   - **状态筹片**：未结 / 已修复 / 不做 / 全部（带计数），单选圆片；中枢里另有一排板块筹片（全部板块 / 办公 / 文学 / 聊天 / 绘梦 / 未识别）。
>   - **疑似重复**：一条淡底提示带，逐对给「并入前者 / 不是重复」。
>   - **操作条**：全选、生成批次（n）、并入选中、删除选中（两步确认）。
>   - **念卡**：标题（点开看原文）+「出现 N 次」小圆片 + 状态文字（带状态点）；一行来路（板块 · 工作区末段 · 模型 · 版本 · 日期，旧库导入 / 板块自报如实标注）；相关工具与报错首行；操作是安静的文字钮（标为已修复 / 标为不做 / 重开 / 删除），去向（提交号或说明）是行内小输入框。
>   - **状态靠形态**：左侧细线——待分诊实线强调色、处理中虚线、已修复绿色、不做灰色并整体淡下去；颜色之外恒有文字。
> - 一套件四处挂载：`components/memory/FeedbackPanel`（+ `feedback.css`）在中枢「反馈」层与办公 / 文学 / 绘梦面板的「反馈」页是同一件，板块面板只多一个 `board` 过滤；跨板块入口走 `events.ts` 的 `openMemoryHubLayer("feedback")`（事件 + 冷启标记，`OPEN_STATS_DRAWER` 同款）。
> - 约束遵守：只用主题令牌；键盘可达（筹片与文字钮都是原生按钮）；`prefers-reduced-motion` 下卡片无过渡；通知 `role=status` 原子播报。
> - 圆角契约（并回 main 时对齐，2026-11-29）：外观线在 `src/gaea/appearance/conformance.test.ts` 钉了「字面圆角 ≤ 20px、控件不得是正圆」。本页与共享件里的胶囊 `999px` 全部改成按控件高度取 10 / 12 / 14 / 16px 的圆角矩形，圆点与旋钮 `50%` → `30%`，方形图标钮 → `9px`；下文的「胶囊」「圆片」按此理解。
> - 主要文件：`frontend/src/components/memory/{FeedbackPanel.tsx,feedback.css,FeedbackPanel.test.tsx}`、`BoardMemoryPanel.tsx`、`pages/MemoryHubPage.tsx`、`events.ts`、`internal/gaea/feedback/*`、`internal/gaea/tool/builtin/aifeedback*.go`。
> - 验证：`tsc -b` 全绿；面板组件测试 6 例；Go 侧反馈库 12 例 + 隔离守卫 3 例（结构 + 行为 + 阳性对照）。真机走查待装机。

## 2026-11-29 · 脑舞台（记忆体系从零重建；界面按技能重做）

> - 触发：用户令「gaea 前期记忆体系全体删除，从零搭建一套记忆系统」，并指明「重新建立新的神经网络视觉」「UI 使用技能重新设计，不要搞成像数据库那种」。三选一（脑舞台 / 念流双栏 / 时间星河）用户选**脑舞台**。
> - 覆盖面：本条覆盖下面所有历史条目（星图、3D 脑网格、左轨 + 三栏的库页外壳都已退役）。
> - 技能检索（`ui-ux-pro-max`，命中与未命中分列）：
>   - 命中且采用：`Spatial UI (VisionOS)`（磨砂玻璃悬浮层、景深、聚焦）、`Biomimetic / Organic 2.0`（呼吸、活的、canvas 生成）、`Glassmorphism`（半透明叠层）；UX 条目「尊重减少动态」「语义化 HTML」「窄宽度文字不裁切」「可聚焦的错误摘要」。
>   - 未命中（不采用）：`--design-system` 两次返回的都是落地页模式（功能展示页 / FAQ 落地页）；产品模式库、React 栈查询 0 结果。配色与字体一律落回 `MASTER.md` 的令牌体系，不引入新色板。
> - 信息架构（「场景优先，悬浮层而非栏」）：
>   - **场景**：神经网络铺满整页当底，是首页本身而不是页签之一。板块 = 脑区，工作区（归属分组）= 簇，一条记忆 = 一个光点，连线 = 后端算出的向量相似度（`GaeaMemoryGraph`）。最近一次召回命中的光点亮起；召回框输入后命中的光点也亮。
>   - **左上**：身份胶囊（名字点回网络）+ 一行人话状态（在用 N 条 · 待认领 n · 最近更新）+ 召回框。
>   - **右上**：一排贴边小胶囊——向量 / 精排可用性（点亮 = 可用，文字同报模型名）、资料计数、记忆开关（文字「开 / 关」）、重建索引、「记一条」。
>   - **右侧**：点光点或念卡浮出笔记卡。
>   - **底部**：停靠条五层——网络 / 记忆 / 固化 / 反馈 / 资料。
> - 四个浮层：记忆（按板块筹片收窄的念卡流；待认领以可展开的一段嵌在顶部；「聊天（旧）」是旧人格记忆的只读面）、固化（左：已固化记忆；右：规则文档 + 技能结晶）、反馈（AI 反馈）、资料（项目资料 / 数字生命 / 数据库）。别的层打开时场景退成底纹（淡化 + 轻虚化 + 不可点）。
> - 内容即界面（不是数据库）：
>   - **念卡**：标题、摘要钩子、一行来路（板块 · 工作区 · 模式），左侧一条板块色细线；状态靠形态——固化带图钉、失效虚线褪色、回收整体淡下去，不挂徽章排。
>   - **笔记卡**：来路一行人话（`办公记忆 · 2630合并沧州 · 当前 · 造价`）、标题、钩子、正文当文章读（Markdown，经挂载方的渲染器）、行迹一行（用过几次 · 最近一次 · 怎么来的）；没有键值表。操作是安静的文字钮，彻底删除收在「更多」里。
>   - **便签**（记一条）：只有一个输入框——第一行是标题、紧接的短句是摘要、其余是正文；类型 / 固化 / 落点是下面一排小开关，引用键与标签收在「更多选项」。存前查近邻，近邻摆在便签下面（「改为编辑那条」/「仍存为新条」）。
>   - **筹片**：筛选是一排单选小圆片（在用 / 已失效 / 回收站；类型；模式），不是下拉。
> - 排法（`pages/memory-hub/neuralLayout.ts`，确定性、不做物理模拟）：节点按「板块 + 归属分组」聚簇 → 簇心按黄金角从画布中心散开、大簇靠里 → 簇内再按黄金角排、起点角由节点 id 的哈希定。半径 = 使用次数（对数）+ 固化。画布只占安全区（上让悬浮条、下让停靠条与图例）。
> - 一套件四处挂载：`components/memory/`（`MemoryBrowser` / `EntryEditor` / `EntryDetail` / `DocsPanel` / `BoardMemoryPanel` / `UnclaimedPanel`）是办公、文学、绘梦、中枢共用的件；中枢不渲染左轨与检查器栏。
> - 约束遵守：只用主题令牌（15 套主题随动）、文字落在实底面（玻璃只做短标签容器）、状态三重传达（点色 + 文字 + 形态）、键盘可达（`/` 召回、Esc 收起、念卡流方向键、画布 role=img + 念卡流作等价替代）、`prefers-reduced-motion` 全静止、30fps 上限 + 页面不可见 / 板块不在前台停画、DPR ≤ 2。
> - 数据诚实：只有真实条目成为光点；没有向量引擎时只有节点并标注；读取失败显示原因与重试。
> - 主要文件：`frontend/src/pages/MemoryHubPage.tsx`、`pages/memory-hub/{NeuralView,neuralLayout,logic,HubSearch,DocsView,WhisperFacts}.tsx|ts`、`pages/memory-hub/mind.css`、`frontend/src/components/memory/*`、`frontend/src/components/memory/memory-browser.css`。
> - 验证：`tsc -b` 全绿；vitest 中枢 15 例、浏览件 14 例、纯逻辑 20 例（布局确定性、落点不出画布、命中半径、便签解析、操作表、命中归一）；改动文件 ESLint 0 问题。真机走查待装机（见 `进度计划/gaea-memory-rebuild-20261129.md` §7）。

> 以下为历史条目（均已退役，留作考古）。

## 2026-11-08 · 真 3D 脑网格（three.js）

> - 触发：用户指出「不像左右脑」「放大点击看不到记忆」，明确要求「换真正的 3D 脑网格」。
> - 网格：NIH 3D `3DPX-021161`「Detailed Human Brain Model」（Johnson J，CC BY 4.0）的 X3D，离线解析 **18,511 顶点 / 26,265 三角面**；保留真实脑回、纵裂、颞叶/小脑，不再用 2D 掩膜或 SDF 椭球。
> - 渲染：`MemoryAtlasStage` 改为 **three.js WebGL**——Fresnel 发光脑壳 + 唯一棱线框 + 18.5k 顶点粒子 + 820 条沿网格边随机游走的脑回纤维；左金右紫按真实 x 分半球；3D 平台、轨道环、双色光晕、星点、光柱同一场景。GPU 渲染，1600×1000 rAF ≈57fps；DPR ≤1.5、页面不可见停画。
> - 视角/交互：拖拽 360° 旋转、滚轮缩放、自动慢转、重置回正视；three Raycaster 命中真实 `GraphNode` 精灵（真实 `GraphLink` 连线），拖动阈值区分旋转与点击；默认正视与放大后点击都能打开 `.hub-detail-title`，悬浮 tooltip 跟随。
> - 懒加载：three + 网格数据经 `React.lazy` 独立 chunk（`MemoryAtlasStage`），首屏页面壳不背 3D；GraphView 的 `3d-force-graph` 仍是独立 chunk。显示设置内署名 NIH 3D / Johnson J / CC BY 4.0。
> - 数据诚实：网格/纤维只是脑形氛围层，只有真实 `GraphNode` 成为可点击大光点，链路来自真实 `GraphLink`；图谱失败时保留氛围态，右栏显式报错。
> - 主要文件：`frontend/src/gaea/components/memoryhub/MemoryAtlasStage.tsx`、`brainMeshData.ts`（离线采样网格 + CC BY 署名）、`atlasConfig.ts`、`atlas.css`、`frontend/src/pages/MemoryHubPage.tsx`。
> - 验证：`tsc -b`、改动文件 ESLint、`vitest` MemoryHubPage 5 例 + memoryhub 164 例、`vite build`；CDP `?mock=1` 实拍正视/重置/放大，默认与放大后点击均打开详情。

> 以下 2026-11-07 条目为当时 Canvas 2D 掩膜版记录；中央脑形已由本条的 three.js 真实 3D 网格取代。

## 2026-11-07 · Living Constellation 星图观测台

> - 触发：用户给出「双脑星云 + 全息平台」参考图，要求记忆中枢达到同款 UI 效果。
> - 入口：总览改为全幅活体星图（左索引 / 中双脑 / 右记忆流 / 底控制），库页收进同一观测台的玻璃抽屉，左索引常驻可切换。
> - 星图：`MemoryAtlasStage` 以 CC0 正视脑图（freesvg #152745）离线采样 200×200 的脑形/脑沟掩膜与距离场厚度，Canvas 2D 实时投影约 3 万粒子：左金右紫、脑沟亮线、体内粒子、真实节点亮星与真实关系弧、轨道环、全息平台与光柱。左右半球上方有 HEMISPHERE HUD（事实/知识/办公 vs 自我/画像/聊天），脑形来自真实正视脑图而非椭球近似。
> - 点击修复：画布事件从 viewport 坐标换算成 canvas 局部坐标（`clientX - rect.left`）再做命中测试；此前漏减 rect，点击/悬浮整体偏移，放大后尤其点不中。现在默认视角和滚轮放大后点星都能打开右侧详情，22px 命中半径。
> - 视角：脑形掩膜需要正视轮廓，自动旋转改为 -0.08~0.26 rad 的缓慢摆动（拖拽 ±0.38 rad），保留前后粒子视差与 3D 平台，又不把脑转成侧片。
> - 数据诚实：粒子/脑沟只是脑形氛围层；只有真实 `GraphNode` 才成为可点击亮星，链路来自真实 `GraphLink`。图谱失败时星图停在氛围态，右栏显式报错并重试，不伪造条目。
> - 索引：标题/统计/三脑检索/九库索引/构成条；窄高屏按断点收起构成与装饰段，保证九库全部可达。
> - 记忆流：类型 tabs + 按关联度排序的记忆条目；点条目在星图上点亮对应星辰并展开 Inspector；检索命中沿用 `.hub-hit` 键盘语义与文件预览/@引用。
> - 控制：暂停流览、旋转视角、重置视角、显示设置（轨道环/星尘/自动旋转）；`prefers-reduced-motion`/设置里的减少动态默认冻结星图，仍允许手动继续。
> - 性能：30fps 绘制上限、DPR ≤1.5、页面不可见/容器折叠停画；1600×1000 实测 rAF ≈42fps（脑形粒子抽稀后）。场景几何一次构建，数据变化只重排节点。
> - 响应式：≤1440 / ≤1240 / ≤1040 / ≤900 宽度与 ≤900 / ≤800 / ≤760 高度断点；1366×768、1280×800 实拍无截断。
> - 验证：`tsc -b`、`vite build`、ESLint（改动文件）、`vitest MemoryHubPage` 5 例、GraphView/mock contract 18 例；浏览器实拍总览/检索/命中详情/库页/图谱/离线态/设置面板，默认与放大后的画布点星均打开详情。
> - 主要文件：`frontend/src/pages/MemoryHubPage.tsx`、`frontend/src/gaea/components/memoryhub/MemoryAtlasStage.tsx`、`frontend/src/gaea/components/memoryhub/brainMask.ts`（CC0 脑图采样数据）、`frontend/src/gaea/components/memoryhub/atlas.css`。

## 2026-10-31 · Memory Atlas 重设计

> - 触发：用户要求“使用技能重新设计记忆中枢 UI”，随后确认“书房/庭院是过时的东西了”。
> - 流程：按 `redesign-existing-projects` 完成 Scan → Diagnose → Fix；保留既有 React / Ant Design / CSS 令牌栈与全部数据绑定。
> - 入口：品牌化头部合并本地索引状态、三脑检索、工位/乐园/全部范围与最近更新；旧 40px 工具条退役。
> - 索引：左轨按“记忆集合 / 探索与存档”分组，领域色只承担知识类型识别，主体仍使用单一主题强调色。
> - 主区：总览与完整图谱共享三栏关系舞台；空记忆、加载、连接失败、重试均有独立状态；完整图谱筛选随事实源收敛，窄窗口使用两行工具条。
> - Inspector：未选中条目时展示索引总数、五库分布、检索范围和最近更新，库行可直接进入对应视图；选中节点/命中后切换为详情。
> - 主题：3D WebGL 画布改为透明，背景统一由 `hub.css` 使用主题令牌绘制，避免亮暗切换残影；领域节点色仍由图谱语义单一来源提供。
> - 术语：检索范围与全局空间入口统一为“工位 / 乐园”；“书房 / 庭院 / 书斋 / 闲庭”在这些入口退役。
> - 响应式：1092px 三栏、≤980px Inspector 浮层、≤820px 纵向布局；键盘焦点、按下反馈、reduced-motion 全覆盖。
> - 验证：`npm run build`、ESLint、8 个测试文件 30 例通过；本地浏览器检查亮暗主题、检索失败、空态和库页切换。Vite 预览未连接 Go 内核时，图谱按连接失败态诚实展示。
> - 主要文件：`frontend/src/pages/MemoryHubPage.tsx`、`frontend/src/gaea/components/memoryhub/GraphView.tsx`、`frontend/src/gaea/components/memoryhub/hub.css`、`frontend/src/gaea/lib/useSpaceScope.ts`。

> 覆盖 MASTER。实施参考 docs/2026-08-15-gaea3-ui-design-system.md。

## 现状（facts）
- 页面：MemoryHubPage + components/memoryhub/*（KnowledgePanel/CostLibraryView/ProfileLibrary/
  OfficeMemoryLibrary/MaterialsLibrary/WhisperMemoryLibrary/GraphView/DigitalLifeLibrary）
- 8 库聚合：知识/成本/画像/办公记忆/项目资料/聊天记忆/记忆图谱/数字生命；分类 Tab 导航
- 图谱：3d-force-graph（GraphView）；检索：统一检索入口（关键词+语义两组）

## 目标态
- **视觉性格：Memory Atlas**——数据密集但信息分层；图谱是视觉主角，入口、索引与 Inspector 共同解释“记忆如何组织”。
- 分类 Tab：antd tabs 主色 ink-bar + 玻璃容器；
  - 各库列表：实底卡行（名称 + 摘要 + 时间戳小字），hover `--color-surface-container-high`；
  - 库级 KPI 条（条数/分类）走主色数字。
- 记忆图谱（GraphView）：
  - 节点色按类型（成本/知识/办公/画像）从主题色板派生 + 图例；
  - 节点 hover 高亮 + 详情 Modal（`--radius-xl` 玻璃）；
  - 三元组/关系线用 `--color-border` + 主色强调。
- 检索：单框两组（关键词/语义）切换，结果行命中高亮 `--color-primary-container`。
- 数字生命：只读库，卡片式（角色/关系/时间线），克制呈现。

## 落地清单
- [x] Tab/列表行/KPI 令牌化；图谱节点色板主题派生 + 图例
- [x] 详情 Modal 玻璃化；检索命中高亮统一
- [x] 总览升级为图谱主导的 Memory Atlas；补齐加载/空/失败/重试状态
- [x] 3D 画布透明化，亮暗主题背景单源
- [x] Inspector 空态升级为可操作库分布
- [x] 空间术语统一为工位/乐园

## 验收
- 12 主题下图谱节点/边可区分（色+图例+悬浮标签）；列表焦点环可见。
