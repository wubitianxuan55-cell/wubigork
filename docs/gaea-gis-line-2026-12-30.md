# Gaea GIS 线（2026-12-30 立项落地）：gis-mcp 接入 + 输入框 GIS 开关

## 这条线是什么

方案板块的 GIS 制图能力：**在交互地图上做带图例 / 比例尺 / 多图层排版的绘图与出图**（用户 2026-12-30 定的核心需求），由**输入框区域的「GIS」按钮**按会话启用。开源件 gis-mcp（MIT）钉版消费、上游零改动；Gaea 侧只做适配桥与接线。

## 选型经过（为什么不是 ArcGIS / QGIS）

- DSH 插件市场 arcgis 关键词两件（`dsh-arcgis-pro-bridge` 3 star / `dsh-arcgispro` 0 star）**都硬依赖本机装有带许可的 ArcGIS Pro**——本机未装、许可商业，不立项。
- **gis-mcp**（github.com/mahdin75/gis-mcp，0.17.0，213 star）选型胜出：MIT 全免费、Shapely/GeoPandas/Rasterio/PySAL/PyProj 底座、88+ 件工具覆盖矢量/栅格/坐标/统计，`create_web_map`（folium）正是核心需求的形态。
- QGIS（print layout 排版级成图最强）不装：需求三要素 folium 已覆盖其二，QGIS 留作将来「标准图幅 PDF 成图」的触发条件（届时 headless qgis_process 路线，不接桌面 MCP）。
- 调研结论原文见会话记录（DSH 市场检索 + 各仓库 README 对照，2026-12-30）。

## 安装（本机一次性，产物不入库）

```powershell
node scripts/install-gis-mcp.mjs [--force]
```

- venv 在 `runtime\gis-mcp\.venv`（uv venv **Python 3.12**——gis-mcp 0.17.0 的钉选族 fiona 1.9.6 / rasterio 1.3.9 / numpy<2 **没有 cp313 轮子**，本机 Python 3.13 装不上，2026-12-30 实证；uv 走本机已装的 uv-managed 3.12.13，不下载）。
- 依赖：`gis-mcp[visualize]==0.17.0`（folium + pydeck）+ matplotlib（create_map 需要，visualize extra 不带）。镜像钉清华源（本机 PyPI 直连被掐 SSL EOF）。
- 数据下载类工具组（boundaries/climate/ecology/movement/satellite/landcover，约 9 件）的 extra **没装、不在工具面**，需要时再补装并在安装脚本加钉。

## 接线（全部入库）

| 件 | 位置 | 说明 |
|---|---|---|
| 适配桥入口 | `plugins/gaea-proposal/gis/gaea-server.py` | 全量装载 gis-mcp（与上游 main.py 同款顺序），**仅替换 `create_web_map` 一件**，其余 87 件原样上游；stdio 服务 |
| MCP 行 | 主补丁 `mcp-gis`（preset-proposal-gis 内） | command=venv python.exe，args=gaea-server.py，toolCallTimeoutMs 300s，failOnStartupError **false**（venv 缺失不拦会话） |
| GIS 预设 | 主补丁 `preset-proposal-gis`（方案 · GIS） | 由 `scripts/build-patch-gis.mjs` 从 preset-proposal **幂等再生**——手改无效；= 方案全集复刻 + mcp-gis 行 + persona 追加【GIS 工具面】段 |
| GIS 按钮 | `plugins/gaea-proposal/client/index.tsx` GisToggle | 挂 `conversation.input.right`（提交按钮前） |
| 安装脚本 | `scripts/install-gis-mcp.mjs` | venv + 钉版 + 导入自检（≥85 件 + 关键件在场） |
| 守门 | `scripts/check-patch-yaml.mjs` GIS 块 + `check-patch-yaml-gis-neg.mjs`（verify-all 两步） | 钉两预设行清单一致（除 mcp-gis）、persona 包含关系、mcp-gis 行形状；负向 9 例 |

## GIS 开关的语义（上游契约，不要改方向）

- **开关 = 预设切换**：`remote.agentPresets.select(sessionId, 'proposal'|'proposal-gis')`（与 ui-agent-preset seat-store 同通道）。新预设出现在预设选择器里是正常现象（板块绑定清单/选择器多一行「方案 · GIS」，modelcenter smoke 基线已更新到 9 板块 14 预设行）。
- **锁定窗口**：会话带预设建档 → 头条 `turn/start` 落地即永久锁死（agentPresetSelectable `recorded`→`started`，`select()` 抛 `agent-preset/locked`）——**只有首回合发出前能开关**。用户口径：新建会话时勾选，不做中途切换；锁定后按钮消失，当前预设看会话头标签。
- **接线纪律（2026-12-30 真机调试两踩坑，照 dsh-wubi client.js:8684 在产实现收敛）**：① `conversation.input.right` 槽的 register `inject` 用**函数式** `(sessionId) => ({ ... })`；② 该槽标准 props **没有 `useSessions`**（那是 header.actions 槽 owner 自带 extras）——会话状态走模块级捕获的 `ctx.sessions.list` store（`useSyncExternalStore` 订阅）读投影 `agentPreset` / `agentPresetSelectable`；③ `remote:agentPresets` face 由 gateway 客户端对宿主 remote 命名空间扁平安装，动态插件 fiber inject 声明即可取；④ 组件外面包错误边界（GisSafe），槽组件抛错不许冲进输入条。

## 适配桥替换 create_web_map 的三点（上游缺陷实证，升级上游后可撤）

1. **比例尺**：README 宣称 scale bars，实际 HTML 没有 `L.control.scale`——替换件在渲染后从 HTML 反查 folium 地图变量名（`var map_<hex> = L.map`）注入公制比例尺脚本。
2. **WKT 被 abspath 污染**：上游对 layers.data 字符串先 `os.path.abspath` 再判断，WKT 串被拼路径后 ParseException——替换件先试文件扩展名、否则直接 `wkt.loads`；persona 口径仍统一「给 .geojson/.shp 文件绝对路径」。
3. **高德中文底图**：`basemap="Gaode"`（路网）/ `"Gaode-Satellite"`（影像），xyzservices 内置 TileProvider 直传 folium；缺省仍 OpenStreetMap。

另一记档：上游 `buffer` 等距离类工具按 **CRS 原生单位**工作——经纬度下 buffer 500 = 500 度，persona 纪律②要求先投影到米制再量算（第一次冒烟实证抓到，量具有牙）。

## 真机验收（2026-12-30，3094 冷重启后）

- 新方案会话：GIS 钮在（权限档与模型选择器之间）→ 点选 `aria-pressed` true、会话头描述切「方案工作台 + GIS 制图…全量 90 件」→ 发一条真实消息，模型经宿主 MCP 管道调 `mcp__gis__create_web_map` 出图，产物落会话工作区 `.gaea/renders/gis/`，盘上逐项核到：高德底图 URL / `L.control.scale` 公制 / `L.control.layers` / 图例两条中文 / MiniMap / 标题（9/9）。模型还主动标注了 GCJ-02（高德）与 WGS-84（数据）偏移纪律 ✓。
- 首回合发出后按钮消失（锁定）✓；未发首回合来回切双向 ✓；造价会话按钮不出现 ✓。
- verify-all **39 步全绿**（284s；新增「GIS 守门负向」与「GIS 块再生对账」两步；modelcenter smoke 基线更新 14 预设行 / 9 板块）。
- 端到端冒烟量具：`work/tmp-gis-mcp/smoke-e2e.py`（按宿主同款口径起适配桥子进程走 stdio MCP，9 项断言）。

## 界限与不做

- **上游代码零改动**：venv 钉版消费 + 一件替换的适配层。哪天上游补齐比例尺/高德，删替换件即回退原版。
- 工具面**全带 90 件**（2026-12-30 用户令「反正是按需勾选加入会话的」），不做模块级挑件；`GIS_MCP_MODULES` 机制保留在服务端，将来嫌重可经 persona/启动参数再收。
- 静态 `create_map`（matplotlib）**没有比例尺/指北针**——排版级 PDF 成图需求如实告知，触发条件到了再评估 QGIS headless，不预装。
- AI 生图（image_gen）**禁冒充地理图件**（persona 纪律④）；`map_figure`（区位/路线示意）与 `create_web_map`（真实数据图层交互制图）分工写进 persona。
- 制图交付的坐标系提醒：高德底图 GCJ-02、数据多 WGS-84，正式制图先纠偏（首轮真机模型已自发标注）。
