# Gaea V5.0.21 发布记录（2026-12-31）

**发版线**：GIS 线立项（gis-mcp 接入方案板块 + 输入框 GIS 开关）+ 造价检索回执带特征 / 规格 + 已批反馈两日消化批（旁车十三件）+ 工具箱全部工具中文说明（自建旁车 + 外部件 sculta / gis，展示层）+ 自建插件 16 件图标批 + 全 UI 审计修复批（手机档两 HIGH + 手机阅读收输入框）+ 市场升版入库与撤 dsh-visio。

**基座没变**：仍是 `@deepseek-ai/dsh` 0.4.0-rc.1（V5.0.19 线升级的）。本版自 V5.0.20 导包点 `0d25a28` 起 28 笔收口（127 文件 +4300 / −500 量级），另有本记录所在的 docs 批即导包点。

导出提交见 zip 档案注释与 PACKAGE-INFO。

## 提交构成（自 V5.0.20 导包点 `0d25a28`）

| 段 | 提交 | 笔数 | 变更 |
| --- | --- | --- | --- |
| 本线（至升版 + 追平 + 随行三笔） | `7359a12` → `c5caac4` | 30 | 121 文件 +4171 / −426 |
| 合计（+ 本 docs 批） | | 31 | 见 PACKAGE-INFO |

## 一、GIS 线立项——gis-mcp 0.17.0 接入方案板块 + 输入框 GIS 开关（`2474970` / `567745b`）

用户三令：搜 arcgis 插件与开源替代 → 「可以，安装在方案模式下，在输入框区域增加gis按钮，勾选后可以在当前会话使用」→ 「工具可以全带，反正是按需勾选加入会话的」。

- 全量 90 件上（不挑件省 token——工具按需勾选进会话）：矢量读写（read_file_gpd / write_file_gpd / merge / overlay / dissolve / sjoin 等）、几何算子组（buffer / 交并差 / 凸包 / voronoi / 简化等）、CRS 组（transform_coordinates / project_geometry / UTM / 大地测算）、栅格组（裁剪 / 重采样 / NDVI / zonal 统计 / hillshade）、空间统计组（Moran's I / LISA / Getis-Ord G / 空间回归）；引擎 = gis-mcp 0.17.0（MIT，钉版 `scripts/install-gis-mcp.mjs`）+ Gaea 适配桥 `plugins/gaea-proposal/gis/gaea-server.py`（只替换 create_web_map：上游缺比例尺、WKT 被 abspath 污染、无中文底图——补 folium 比例尺 / 图层控制 / **高德中文底图** Gaode 与 Gaode-Satellite）；venv 在 `runtime/gis-mcp/`（uv 3.12，fiona/rasterio 钉选族无 cp313 轮子）不入库。
- **输入框 GIS 开关**：方案板块输入框区新增 GIS 按钮（勾选后本会话用 `方案 · GIS` 预设起跑，全工具 = 方案 37 件 + GIS 90 件）；persona 带 GIS 纪律四条（路径一律绝对路径 / 经纬度先投影到米制再量算 buffer / create_web_map 的 layers.data 一律文件路径 / **禁用 AI 生图冒充地理图件**）。
- 主力工具口径：create_web_map（交互 HTML 地图，交付形态 = HTML 落 `.gaea/renders/gis/`）、create_map（matplotlib 静态 PNG/PDF，**无比例尺 / 指北针**如实告知）；与 map_figure 分工（map_figure = 高德底图区位示意合成图，create_web_map = 真实数据图层交互制图）。数据下载类工具组（boundaries/climate 等）未安装、不在面内，如实说明。
- 随后修复（`567745b`）：create_web_map 视口贴合图层总范围（fit_bounds 替代写死世界视图）+ 高德底图钉 maxZoom（卫星原生 19 级）+ 简单样式补 fillOpacity/weight/dashArray。gaea-proposal 1.9.1。

## 二、造价检索回执带特征 / 规格 + 证据卡撞卡修复（`02d3fbb` / `580071e`）

用户问「检索带不带特征 / 规格」顺藤摸出两题。

- 检索回执（resources / bills）带特征与规格列——「铲车」这类俗名命中后，回执直接给特征 / 规格供人核对，不必逐条点进详情（gaea-cost 1.8.0，随 10:00 冷重启活体验收：resources 带规格 / bills 带特征实测）。
- 证据卡 ev-ID 与基线文件名同 tick 撞车——进程级单调纳秒钟替代毫秒时间戳。
- 定额精排文档补组成（quota 精排时把「组成」一节一并给模型）。

## 三、已批反馈两日消化批（12-30 晨间八项 + 午后七项 + 夜间三修，`7359a12` → `f871356`）

自我进化流水线两日战果全量入库（反馈池当时收口：fixed 87 / blocked 20 / wontfix 8 / new 0 / ask 0）：

- **旁车九件**：`move_file` 目标侧工作区围栏（源在工作区内时目标默认须同工作区，confirm:true 显式放行）；`bash` 收下 command 别名 + 混流解码按 CJK 序列判别；`edit_file` replace 缺 old_string 的报错点名「没带 mode」；`doc_render` 指定 pages 时 page_index 只列所选页；`xlsx_audit` 筛选范围检查把表尾合计 / 说明行当未覆盖内容的误报修复；`ocr` 失败回执只细列绑定 / 本地腿并给空文本归因；`measure_add` 整批单事务（修 0.9–1s/条与超时后半批无回执）；office_edit 新建档空公式壳并入首段与样式丢失（WPS 兼容态 OMaths，fbmy5fbdcl-0 三层修复）；vision 云端兜底 + quota 详情补字段 + chapter 回填 + xlsx_apply 回显封顶 + summary 紧凑模式 + xlsx_audit 算理门 + 转表回执质量门。
- **夜间三修**（`f871356`）：vision 兜底令牌字段名 / bash 删除守卫 cd 语义 / md_validate 标准表号括号形态。
- **造价面板两件**：清单详情弹窗显示项目特征（用户令，`ab6646d`）+ 详情弹窗特征显示不全样式修复（`e655857`）。

## 四、工具箱全部工具中文说明——展示层，后端零改动（`03247cf` / `87ca3f1`）

用户令「工具箱里面，我们自己的工具采用中文说明显示（后端不改变英文说明）」→ 追令「sculta 和 gis 是外部件，也显示中文，方便查看」。

- 实勘拿准范围：自建原生件与旁车多数说明本来就是中文；工具箱真正显示英文的是 V4 移植文件工具族 7 件（bash / edit_file / file_search / list_files / move_file / read_file / write_file，cost / proposal 同源）+ 外部件 sculta 4 件 / gis 90 件。
- 新 `plugins/gaea-toolbox/client/mcp-copy.zh.ts`：旁车按工具名共享表（同源 Go 代码同名同义）+ 外部件按服务器整表（SERVER_TOOL_DESCRIPTION_ZH 先查）+ 旁车 allowlist；接工具目录与 MCP 连接卡两处；译文可被搜索命中。**后端（旁车 Go Description / 外部服务 manifest）一字不动，模型看到的仍是英文原文**；标识符 / 参数 / 枚举保留英文；第三方未收录服务原样回退。
- 原文从真服务取全（stdio initialize → tools/list——工具箱 face 接口 200 字截断不够用）；sculta eval 的 2200 字 DSL 压成结构化摘要（完整语法以原文为准）。3094 活体验收：gaea-cost 32 件 / sculta 4 件 / gis 90 件全中文零英文残留。gaea-toolbox 1.2.1 → 1.4.0。

## 五、自建插件图标批（`26e93b9`）

用户令「给自建的每个插件增加图标，不要现在这种全一个样」。

- 官方通道：宿主 `dsh-app-boot/src/package-meta.ts` 的 package.json `"icon"` 字段（SVG ≤256KiB 包内相对路径）。16 件各写 `icon.svg`——8 件 glyph 复用导轨、6 件新设计、每件独立色底瓦片（明暗主题都可读、件件可辨）。
- 守门 `scripts/check-plugin-icons.mjs`（--strict 接 verify-all 现 41 步 + 自测步）。
- 生效机制实测钉死：宿主 meta 缓存按 `pluginPackages.resolution` 代际——主补丁注释行重载不换代号，**插件页任一 bundle 开关翻转一次即重算 resolution**、图标全量上身且跨 reload 持久。
- 事故记档：为触发 resolution 重算翻转 dsh-unlag 开关，复原那一下没打上——经 git diff 定位精确回插复原，**行在列以实测为准，不凭第二次点击 succeed 就算**。

## 六、全 UI 审计 + 修复批（`e978bd3`）

用户令「使用技能对现在的gaea的UI进行一次审计」→「就这」→ 补审全自有面并当场修；手机端阅读收输入框=用户令。

- **两个 HIGH**：手机档 `dshp-launch` 悬浮钮压住底栏「更多」页签（390×844 实测盖 64px——`display:none`）；板块首页容器横向死区 ≤1120 各档 80–143px（`overflow-x: clip`）。
- **手机档对比度两条 HIGH**：DSH `label-tertiary` 浅色 3.7:1、图钉钮 ≈2.1:1——板块副题 / 底栏页签换 secondary、图钉常亮 + is-on 旋转第二线索、页签 10.5→12px；沉浸 / 键盘底栏补 `visibility:hidden`；scrim `touch-action:none`。
- **手机端阅读收输入框**（用户令「手机端阅读时不要出现输入框」）：PhoneShell 350ms 轮询会话滚容器 scrollTop 增量判定——往上滚 = 在读 → 收输入框；回底部附近或聚焦输入强制回来；800ms 宽限防回拽振荡。调试钉死：会话滚容器改 scrollTop 不派发 scroll 事件 + 节点随重渲染整体替换——scroll 监听方案死路，轮询唯一活路。
- fork 新建书弹窗改原生 `<dialog>+showModal()`（自带 Esc / 焦点圈 / 背景 inert）+ 空书名行内报错；导轨四处 hover 门控。
- 各面板 a11y 与确认散点：众神殿陈词索引 role、模型中心删自定义引擎两步确认、绘梦删图 / 删模板确认 + aria-pressed、记忆注入块 tabIndex、文学隐私遮罩键盘恢复、方案 GIS 开关 title/aria、桌面反馈类型钮 aria-pressed、工具箱手机档弹层 backdrop fixed、侧栏弹窗 dialog 化。
- 九件随批升版（追平笔 `380a428`）：desktop 1.9.0 / dream 1.4.0 / memory 1.6.0 / modelcenter 1.7.0 / pantheon 1.5.0 / proposal 1.10.0 / sidebar 1.7.0 / toolbox 1.4.0 / wenxue 1.10.0。

## 七、市场升版入库 + 撤 dsh-visio + 设置面写回（`c1bf88f`）

- 插件市场在途升版随包入库：genui 0.23.0 / better-sidebar 0.37.0 / bloom-theme 0.36.1 / boot-suite 2.16.22 / context 0.101.3 / unlag 1.17.23 / dshmarket 1.89.3（pnpm-workspace minimumReleaseAgeExclude 同步）。
- **dsh-visio 撤除**——上游 0.4.0 支持已到，V5.0.20 遗留旧账（待用户项）由插件页卸载收口。
- 设置面写回照例随包入库：默认模型 qwenox/qwen4-heretic（high）、主题 light、概览区间 7d、subagent allowedModels 摘除三行 acp:pantheon-* 席。

## 八、验证

- verify-all 41 步全绿（246s；新增插件图标守门两步，含 acp-seat-models、V4 测试台账 strict、面板冒烟 33 场景）。发版前撞出并随行修掉三件：九件插件版本追平（`380a428`——审计批改了九件客户端而升版被先行的图标批吸收）、check-patch-yaml 的 boot-suite 钉版随市场升版同步 2.16.22（`4ab3cef`）、GIS 块再生对账把配置写入器的描述换行重排归位（`c5caac4`）。
- 干净树验证 10/10 ALL GREEN。
- 3094 冷重启（2026-12-31 21:59 停 / 22:00 起，开机日志零 error 零 warn，带令牌 303 就绪）。**重启前实测宿主其实健康在跑**（node.exe 自 12-30 14:49 起、带令牌 303 秒回——用户报「已停止」与实情不符，可能桌面壳 / 页面显示问题，照令重启并记录）。重启后活体验收：工具面 41 原生 + MCP 全员在位（sculta 4 / gaea-cost 32 / gaea-proposal 37 / gis 90 / wenxue 25）、方案 · GIS 预设在面；qwenox 启动壳按身份校验跳过（用户独立实例）。
- 工具箱中文说明与外部件转码的浏览器活体验收、面板冒烟 42+6 场景、全套 33 场景——见 `.gaea/progress.md` 2026-12-31 各节。

## 九、待用户

- 手测清单：手机端阅读收输入框观感（真机）、板块首页横向死区体感、插件图标观感、GIS 开关真会话跑一遍（gis venv 在位即可用）、工具箱中文说明与外部件转码观感。
- 默认模型现为 qwenox/qwen4-heretic（设置面写回）——qwenox 引擎按需启动，用前在模型中心点启动。
- 项目文件台账.md 仍在仓库根未入库（非本批内容）。
