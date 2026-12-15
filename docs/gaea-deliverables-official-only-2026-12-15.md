# 产物只保留官方交付面（2026-12-15）

## 决定

用户拍板：Gaea 不再维护自己的产物中心。所有面向用户的产物展示、回合交付和变更评审走 DSH 官方能力：

- `present`：模型明确交付文件时的回合内交付卡。
- changed-files：回合尾的变更文件列表。
- changes-review：右栏按 hunk 审阅变更。
- 正文文件链接：继续由官方会话/文件查看器承载。

## 本次撤下

- `gaea-sidepanel` 的“产物”页签类型、正文组件、造价/方案会话头产物入口，以及七条 `/api/gaea-sidepanel/artifacts*` 产物路由。
- `artifacts-store.js`（验收/驳回、观测 hash、版本流水）、`evidence-journal.js`（产物页证据卡读取与恢复）、`zip.js`（自建打包）。
- `_shared/client/artifacts.tsx` 与 `artifacts-timeline.tsx`。
- `gaea-cost`、`gaea-proposal` 内的“产物”页签、预览函数与产物共享视图依赖。
- 对应宿主/面板冒烟改为反向守门：不得再注册 `gaea-artifacts`、产物正文或产物路由。

## 保留

- `gaea-sidepanel` 仍承载文学“插图”页签。（本文成文时它还挂着“记忆星云”页签；星云当晚撤下，记忆库自 2026-12-16 起是独立面板 `plugins\gaea-memory`，不在这里。）
- 官方 `present` 仍挂在业务预设；官方 changed-files / changes-review 不修改。
- 旁车 `evidence.Recorder` 与 Office/Excel 写入前的基线快照保留为工具内部的安全回滚资料；它们不再通过 Gaea 产物 UI 或 HTTP API 暴露。
- 已写入用户工作区的 `.gaea/work/artifacts` 等历史文件不主动删除；新代码不再读取或写入它们。

## 验证

- 重建 `gaea-sidepanel`、`gaea-cost`、`gaea-proposal` 三个客户端 bundle；生成文件中不再含 `gaea-artifacts`、`ArtifactsView` 或产物 API 地址。
- `panel-smoke` 11 个场景全过；`host-smoke` 7 份全过，其中 sidepanel 回归 5 项专门确认产物账本、证据页与 zip 文件不存在、宿主 apply 注册 0 条路由。
- 主 V5 重启 3094 后生效；无需重启旁车进程（本次未改旁车协议或证据写入）。
