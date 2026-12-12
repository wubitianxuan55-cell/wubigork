# Gaea V5 待办

| 状态 | 任务 |
|---|---|
| ✅ | 工作区迁移：V5 主开发切到 `C:\AI\Gaea`；V4 固定保留 `C:\AI\wubigrok` |
| ✅ | V5.0.1 左栏：官方工作区、板块独立集合、聊天固定工作区、会话栏与显示隔离 |
| ✅ | 为未归属的已有工作空间补一个显式“归属板块”操作；归属模型升级为多板块共用（`workspaceId -> 板块数组`，存储 v2，兼容读取 v1） |
| ✅ | M2.1 造价读链：`sidecar/` Go 旁车（cost_project 只读七 action）、造价预设+persona、preset-model 绑定、板块=预设（造价板块新会话即造价预设；表头按钮与树行「在<板块>中新建会话」双入口均已接预设，老会话自带预设不自动改——DSH 会话语义，composer 可手动切） |
| ✅ | V5 造价库落位与数据迁移：`home/storages/gaea-cost/Hephaestus.db`（schema 复刻 V47），`-migrate-from` 实迁 12 表 8079 行、对数逐位一致；旁车改指 V5 库 |
| ✅ | M2.2 写路径：cost_project_apply + cost_audit 写 V5 库；confirm 写入闸（默认预演，用户确认才落库）；写前硬闸全保留；副本库实机验证全过 |
| ✅ | M2.3 cost_library 全量移植（~30 action：维护/字典/导入链/样表/借定额/飞轮/去重/机检明细），costlib 子包 ~5500 行，confirm 闸双组（强制演练/拒到 confirm），副本库单进程导入链实机验证全过 |
| ✅ | M2.4 cad_ask 轻形态（拍板：旁车确定性解析 DWG/DXF——块计数/文字/图层线长+图框 PNG 渲染；视觉问答留 M5；PDF 随办公栈）副本 DXF 实证 |
| ✅ | M2.6 证据卡精简版（旁车内置，拍板）：JSONL + SHA256 守卫 + 基线回滚 `cost_library action=rollback`，副本库实证（落卡/回滚 6→4/双守卫拒绝） |
| ✅ | M2.5 造价库真面板（拍板含编辑）：旁车 `-http` 面（浏览+编辑端点，actor=panel 落证据卡）+ 宿主 `/gaea/api` 代理路由（inject webServer，守护惰性拉起）+ 面板 UI 三页签（项目/定额/工料机，含费率/清单行/含量 JSON/调价编辑）；浏览器内 API 链 200 实证 |
| ✅ | M2.5 收尾：会话中心「造价数据库」标签（`conversation.view` 官方扩展点，编队旁边）+ 面板 jsx children 修复 + 自建插件描述统一「Gaea 自建」前缀；浏览器实机验证（标签激活、9 项目渲染） |
| ✅ | 自检报告修复：P1-① 路径绝对直通（P1-② 四技能回归、P2 提示词 M2.4 订正、P3 dry_run 闸细化同批）；复检报告确认 4 修 + 残项收尾（路径措辞统一建议绝对路径、cad 渲染防覆盖、技能/说明书 V5 注记） |
| ✅ | M2.7 xlsx 三件套移植：xlsx_apply（样表填表主口）/ xlsx_recalc（LibreOffice 重算，第 1 道门恢复原样）/ xlsx_audit（交付门审计），真实测算簿 1293 公式 0 错误实证；运维日志模块（xlog JSONL + /api/logs + 面板日志页签） |
| ⏳ | M2 收官：真实案卷端到端过关（用户拿真实案卷走 读图→测算→两道门→入库→audit→rollback 演练，结果与 V4 对数） |
| ⏳ | 评估把 `workspaceId -> 板块数组` 从 `localStorage` 迁到 V5 宿主的正式 storage 路由 |
| ⏳ | 工作空间改名、移动、跨板块转移的官方动作回归 |
| ✅ | **M3 方案板块全部落地**（拍板：进度族不纳入、image_gen 推迟 M5）：M3.1 双 exe+方案库迁移 6 表 7687 行+图片 497+六工具 confirm 闸；M3.2 preset-proposal+板块=预设+绑模型+三技能；M3.3 图件三件真渲染冒烟；M3.4 长文三件+docmd+交付链五门冒烟（ink 门 docx 直入）；M3.5 真面板三层（/gaea/papi）+方案库标签按预设门卫；「造价数据库」标签改按会话预设显隐（修方案板块可见问题） |
| ⏳ | **M4 文学板块**（照 M2/M3 已验证模式：preset-wenxue+21 工具旁车+角色库面板） |
| ⏳ | 绘梦、模型中心真实面板（M5） |
| ⏳ | V5 桌面安装包与干净树构建/冒烟流程 |
