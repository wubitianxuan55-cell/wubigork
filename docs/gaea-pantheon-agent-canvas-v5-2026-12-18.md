# 众神殿 V5：Agent Canvas

> 2026-12-18 后续两轮收敛：本文件初版的“自建议题栏”“自绘右侧完整会话”“独立
> Composer 页”均已被方案 A 最终形态取代。导航由 DSH 原生工作空间栏承担；新建会话直接用
> `agentPreset: pantheon`（众神模式），席位设置挂在原生输入框下方，开始后留在原生对话；
> 右侧使用 better-sidebar 原生任务拓扑与官方 `subagentchat`；顶部 `conversation.view`
> 新增 order 31 的「众神殿」页签，按轮展示各席正式 Markdown 陈词与主席小结（`gp5-arguments`）。
> 根 Session 是独立主席/主对话，不兼任席位，拥有 `pantheon_*` 专属工具与 `pantheon-chair`
> 技能并亲自完成轮间小结/终局；Gaea 只是 `pantheon-gaea` 参会子席，不代行主席职责。
> 仍在运行的 V5 资产是执行拓扑、轮次轨道、人工控制、收口溯源与逐轮论证阅读。权威口径见
> `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`。

## 定位

众神殿 V5 不再是 V4 议事档案系统的视觉翻版，而是 DSH 框架下的多 Agent 执行工作台。

一个议题由三件持续存在的东西构成：

1. 实时执行拓扑；
2. 可进入的 Agent 完整会话；
3. 轮次与人工控制轨道。

## 页面

- **左侧导航（已更新）**：改由 DSH 原生工作空间栏显示工作空间、原生会话树与板块归属；初版自建议题栏不再挂载。
- **Home**：议题卡片、Agent 在位状态、状态筛选与搜索。
- **Composer**：轻量建立议题，配置议题卷、工作空间、Agent、主席、轮次与停车/共识条件。
- **Issue Canvas**：议题输入 → Agent 节点 → 汇总/裁决的横向执行流；底部轮次轨道可回放历史。
- **右侧原生栏（已更新）**：父会话首次派生子席时自动打开 better-sidebar 原生任务拓扑；点节点「查看转录」进入官方 `subagentchat` 真实 Child Session，含模型选择、工具过程与 composer。V5 席位节点也走同一官方右栏资源。

旧 V4 的独立档案栏、神殿金主题、五页签和详情抽屉不再挂载。

## 状态表达

- 活跃节点显示真实 `live.phase`、正在运行的工具和耗时，相关连线流动。
- 失败尝试、保留异议、等待输入、轮间停车与中断恢复均有独立视觉状态。
- 回放历史轮时隐藏未来 live 状态与后续结论，只显示该轮真实发言。
- 收口后拓扑保留为决策溯源图：Verdict、覆盖度、保留分歧、签注与任意 Agent 会话仍可追溯。

## 数据

- `contribution.purpose` / `failedRuns[].purpose` 区分开场、讨论、轮间小结与终局汇总。
- `live.phaseCode` / `live.purpose` 支撑实时轮准确落入会话。
- `contribution.trace` / `live.trace` / `failedRuns[].trace` 为过程事件，只记录可观察动作，不记录隐藏思维正文。

## 响应式与可访问性

- 宽屏：主画布与右侧 Agent 会话并排。
- 窄屏：会话升级为全屏工作层，仍可返回主画布。
- 状态使用文字 + SVG 图标 + 颜色三重编码；支持焦点环、reduced-motion、aria-live 与会话搜索。

## 验证

- V5 panel smoke：主场景 22、实时场景 9、错误态 3、原生拓扑联动 8。
- 全 panel：17 场景全绿。
- 全 host：9 份，众神殿 160 项。
- `verify-all.mjs --checks`：6 步全绿。
