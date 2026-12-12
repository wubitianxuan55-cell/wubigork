# Gaea V5 待办

| 状态 | 任务 |
|---|---|
| ✅ | 工作区迁移：V5 主开发切到 `C:\AI\Gaea`；V4 固定保留 `C:\AI\wubigrok` |
| ✅ | V5.0.1 左栏：官方工作区、板块独立集合、聊天固定工作区、会话栏与显示隔离 |
| ✅ | 为未归属的已有工作空间补一个显式“归属板块”操作；归属模型升级为多板块共用（`workspaceId -> 板块数组`，存储 v2，兼容读取 v1） |
| ✅ | M2.1 造价读链：`sidecar/` Go 旁车（cost_project 只读七 action）、造价预设+persona、preset-model 绑定、板块=预设（造价板块新会话即造价预设） |
| ✅ | V5 造价库落位与数据迁移：`home/storages/gaea-cost/Hephaestus.db`（schema 复刻 V47），`-migrate-from` 实迁 12 表 8079 行、对数逐位一致；旁车改指 V5 库 |
| ✅ | M2.2 写路径：cost_project_apply + cost_audit 写 V5 库；confirm 写入闸（默认预演，用户确认才落库）；写前硬闸全保留；副本库实机验证全过 |
| ✅ | M2.3 cost_library 全量移植（~30 action：维护/字典/导入链/样表/借定额/飞轮/去重/机检明细），costlib 子包 ~5500 行，confirm 闸双组（强制演练/拒到 confirm），副本库单进程导入链实机验证全过 |
| ⏳ | M2.4 cad_ask 读图（倾向：旁车解析+渲染 PNG，会话模型读图；届时拍板） |
| ⏳ | M2.5 造价库真面板：宿主路由 `/gaea/api/*` + 旁车 HTTP 面（三级树浏览） |
| ⏳ | M2.6 证据卡/回滚插件（V4 evidence 继承 + content hash/版本改造）+ 真实案卷端到端过关 |
| ⏳ | 评估把 `workspaceId -> 板块数组` 从 `localStorage` 迁到 V5 宿主的正式 storage 路由 |
| ⏳ | 工作空间改名、移动、跨板块转移的官方动作回归 |
| ⏳ | 方案 / 文学预设与面板（M3/M4，含板块=预设接线） |
| ⏳ | 绘梦、模型中心真实面板（M5） |
| ⏳ | V5 桌面安装包与干净树构建/冒烟流程 |
