# drawio 蒸馏报告（2026-11-29）

> 事实源锚定：本文全部 file:line 锚点来自本机留存的源码文件
> `C:\AI\re\drawio\evidence\raw\`（raw.githubusercontent 拉取，未改一字），
> 基线 drawio dev=`44dc33fb1ec64c9675b4346e667191a4e0de24de`（2026-11-25）、
> mxgraph master=`ff141aab158417bd866e2dfebd06c61d40773cd2`。已核/未核分列，
> 未核面如实标注。

## 一、上游定位

drawio（jgraph/drawio）= 纯前端 JavaScript 绘图编辑器，无服务端渲染
（README 自述 "JavaScript, client-side editor"；主包 `app.min.js` 约 10MB，
桌面版只是 Electron 壳）。核心结论：**模型产结构化数据，像素归确定性代码**
——与 gaea 方案档图件质量批（1c3e2033，diagram_gen 量字定框）同构，
drawio 领先在「布局算法」与「避障布线」两块。

## 二、架构四层（已核）

| 层 | 实现 | 锚点 |
|---|---|---|
| 数据模型 | 一切图=mxGraphModel XML；元素=cell（节点/边），带几何+样式字符串+父子分组；.drawio 文件=该 XML deflate+base64 压缩（`js/deflate/`）；读写经 mxCodec（EditorUi.applyMermaidSwimlaneRouting 内 `new mxCodec(doc).decode(...)` / `new mxCodec().encode(model)` 实证往返，EditorUi.js:17853-17875） | EditorUi.js:17853-17875 |
| 渲染 | mxGraph 把 cell 画成 SVG/DOM；形状库=stencil XML（`js/stencils.min.js` 3.9MB + `shapes-14-6-5.min.js` 1.5MB，仓库 js/ 目录清单实证） | 仓库目录清单 |
| 布局/布线 | 全算法零 AI：ELK 管线（js/elk/drawio-elk.min.js 923KB）+ libavoid 避障布线（js/libavoid-js/，LGPL C++→Emscripten wasm2js 纯 JS）+ mxGraph 自带 Sugiyama（mxgraph 源码） | LibavoidRouting.js:1-43；ElkLayout.js:1-18 |
| 导出 | 客户端 export.js（2732 行）：SVG→canvas→PNG/PDF，页面级 SVG 管线（EditorUi.exportSvg；export.js:1244-1429 图片转 SVG 子树/内联 style） | export.js:1244-1429 |

仓库分层（js/ 目录清单已核）：`diagramly/`（应用层，EditorUi.js 49186 行）+
`grapheditor/`（编辑器层）+ 三个自包含 bundle：`js/elk/drawio-elk.min.js`、
`js/mermaid/drawio-mermaid.min.js`（1.09MB）、`js/libavoid-js/`（bundle+core+LICENSE）。

## 三、逐面蒸馏

### 1. 分层布局：ELK 管线（已核编辑器绑定，bundle 本体未核——minified）

管线（ElkLayout.js:1-18 头注释）：`mxGraph → ELK JSON → ELK 布局 → mxGraph 变更回写`。
ElkLayout 类（构造/execute/Adapter/Applier/懒加载）在 bundle 内，与 drawio-mcp 共用；
diagramly/ElkLayout.js 只挂编辑器 UI（Layout 菜单 + 每算法配置对话框：
nodeSpacing / layeringStrategy / edgeRouting / edgeStyle / corners / resizeNodes /
选区作根）。
算法四选一：`layered / mrtree / force / radial`（ElkLayout.js:47 注释）。

### 2. mxGraph 自带 Sugiyama 四阶段（已核 mxgraph 源码）

mxHierarchicalLayout.js（851 行）四阶段（:809-851）：

1. **cycleStage** — mxMinimumCycleRemover（:809-813，108 行）：DFS 断环（gaea diagram_gen 已有同款 splitBackEdges）；
2. **layeringStage** — model.initialRank()+fixRanks()（:820-824）：最长路径分层（gaea 已有）；
3. **crossingStage** — mxMedianHybridCrossingReduction（:831-835，675 行）：上下行交替扫，每节点取邻居位置**加权中位数**（weightedMedian :470，medianValues.sort :556）→ 层内重排消交叉 —— **gaea 缺**；
4. **placementStage** — mxCoordinateAssignment（:842-851，1743 行）：按邻居中位数定 x（medianPos :498 / rankMedianPosition :529 / medianXValue :741），度数大的节点**优先级高**先定（calculatedWeightedValue :705），rankCoordinates :817 统一排 —— **gaea 缺**（现在是贪心居中）。

→ 蒸馏价值最高的单点：3+4 两阶段移植进 diagram_gen 的 Python（概念上各约 200 行）。

### 3. 避障正交布线：libavoid（已核 adapter + core + 构建工艺）

- **职责边界**（LibavoidRouting.js:1-6）：libavoid 只布线不动节点——每个顶点=障碍矩形，重算边的绕行路径，拐点写回边的 waypoints。
- **构建工艺**（libavoid-js/README.md，全读）：libavoid C++（Adaptagrams，LGPL-2.1）经 Emscripten `-sWASM=0`（wasm2js）+ `-sDYNAMIC_EXECUTION=0` + `-sWASM_ASYNC_COMPILATION=0` 编成**纯 JS、同步初始化、CSP 全兼容**单文件（572KB）；异常自由构建（C++ throw 会杀死整个会话的路由，故把 VPSC 内部 throw/catch 改写为显式控制流 + `-DNDEBUG`）。
- **core 与 editor 分离**（README Artifacts 表）：`libavoid-routing.js`（1633 行，手写，`globalThis.AvoidRouting`：computeRoutes + 纯几何帮手 constraintForPoint/jettyStub/filterEnclosing/insideAny/dirForPoint/clamp01）= **canonical source**，drawio-mcp 逐字 vendor；`LibavoidRouting.js`（4463 行）= 编辑器绑定（mxGraph 模型访问/事件/预览/样式），不进核心。
- **核心参数**（LibavoidRouting.js:47-61）：shapeBufferDistance=16px（障碍间隙）、idealNudgingDistance=14px；`independentRouting` 开关：单次多边 solve（有 edge-edge nudging 分离平行边，快，但同对节点竞争边不确定）vs 逐边独立 solve（确定性好，无 nudging）。
- **活体自动重布**（LibavoidRouting.js:12-36 + EditorUi.js:24763-24770）：边样式旗 `libavoidRouting=1` → 监听**图事件**（CELLS_ADDED/CONNECTED/MOVED/RESIZED，不监听 model CHANGE——防 undo/redo 回放与远端变更重入）→ solve 停靠到 BEFORE_UNDO（等容器子布局写完再布，防止跟 layout 打架）→ setGeometry 写回（model 级变更不重触发图事件，无重入）；手动编辑 waypoint 即清旗（用户手点赢）。
- **mermaid 泳道后布线**（EditorUi.js:17805-17890 applyMermaidSwimlaneRouting）：mermaid 导入只给节点网格位+未布线正交边 → 离屏隐藏 Graph decode → LibavoidRouting.routeCells → encode 回 XML——**「粗排节点+算法布线」二级管线**的直接范本。

### 4. mermaid 文本导入（已核闸门与后处理；转换器本体未核——minified）

`js/mermaid/drawio-mermaid.min.js`（1.09MB）发布 `mxMermaidToDrawio`；能力闸门
`EditorUi.isMermaidSupported`（EditorUi.js:277-290，检查 structuredClone + parseText
而非只查桥存在，防 stale bundle 退化）；泳道图导入后走 libavoid 后布线（见上）。
即：**mermaid 做语法解析与语义图，drawio 做工程化渲染与布线**——文本→图
靠解析器不靠生成模型。

### 5. 许可红线（已核 README 原文）

- drawio 代码 Apache 2.0；**stencil/图标库附加条款：不得作为软件资产用于/分发进 Atlassian 产品或其市场生态**（含 AI 以其图标为参照/训练产出的图像）；端用户图导出不受限。
- libavoid = **LGPL-2.1**：gaea 是闭源商业桌面——**算法思想可重实现，不得逐字 vendor**；drawio 的 libavoid.min.js 产物同样不能直接搬。
- mxGraph（jgraph/mxgraph）Apache 2.0，布局算法源码可自由参考移植。

## 四、gaea 可落地项（分级，待拍板）

| 级 | 项 | 落点 | 说明 |
|---|---|---|---|
| P1 | ① 交叉消减+坐标精排 | diagram_gen Python 脚本 | 移植 mxMedianHybridCrossingReduction（加权中位数交替扫）+ mxCoordinateAssignment（中位数定位+度数优先）两阶段，替换现在的贪心居中；分支/汇合图质量直接对标 drawio |
| P1 | ② 避障正交布线 | diagram_gen（flow 模式连线）+ site_plan（动线） | 重实现 libavoid 核心思路（Python：顶点=障碍矩形+buffer、端点 jetty stub、曼哈顿绕行、平行边 nudging 分离）；动线图不再压分区 |
| P2 | ③ .drawio 导出 | diagram_gen/site_plan 加 output=*.drawio | 产 mxGraphModel XML（cells+style+几何），用户可在 drawio 桌面版人工精修——「AI 粗排+人工精修」工作流，零渲染成本拿 drawio 全部编辑力 |
| P3 | ④ 事件/管线设计模式 | 参考 | 图事件 vs 模型事件分离防重入、solve 停靠 BEFORE_UNDO、core/editor 分离+canonical source——gaea 前端图示面将来复用 |
| 不做 | Emscripten bundle 工艺 | — | gaea 是 Python 渲染管线，无 CSP/wasm 诉求；WASM 化无收益 |
| 不做 | stencil 形状库 | — | 附加条款+视觉素材用 gaea 生图红线（feedback-use-gaea-imagegen-for-visuals） |

## 五、证据索引

`C:\AI\re\drawio\evidence\raw\`（全部 raw.githubusercontent 原文留存）：
EditorUi.js（49186 行）、LibavoidRouting.js（4463）、libavoid-routing.js（1633）、
libavoid-js-README.md、ElkLayout.js（1028）、export.js（2732）、
mxHierarchicalLayout.js（851）、mxSwimlaneLayout.js（933）、
mxMedianHybridCrossingReduction.js（675）、mxCoordinateAssignment.js（1743）、
mxMinimumCycleRemover.js（108）。

`C:\AI\re\drawio\work\drawio-dev.tar.gz`：dev 快照下载（网络受限，git clone
15 分钟 40MB 未完成已中止；tarball 替代，SHA 以 44dc33fb 登记）。

**未核面（如实）**：drawio-elk.min.js / drawio-mermaid.min.js / libavoid.min.js
三个 bundle 本体（minified，未读）；stencil XML 体系细节；viewer/lightbox 面；
桌面版 Electron 壳。均与 gaea 落地项无依赖关系。
