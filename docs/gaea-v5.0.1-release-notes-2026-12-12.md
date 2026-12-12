# Gaea V5.0.1 发布记录

发布日期：2026-12-12

## 基线

- DSH 基座：`dsh-v0.3.0-alpha.1`
- 上游 commit：`741a7ae1a5`
- V5 分支：`V5.0.1`
- V5 根仓库：`C:\AI\Gaea`

## 交付内容

- Gaea 一级导航 fork：56px 板块轨、官方 `SidebarRoot`、DSH 工具入口和设置区。
- 一级导航移除重复首页图标，其余功能入口使用 20px 可辨别线性图标。
- 聊天固定官方 `default-workspace`，显示官方会话栏。
- 编程、造价、方案、文学各自拥有独立工作空间集合，可继续累积多个工作空间。
- 工作空间按官方 `workspaceId` 归属，不依赖目录名；新工作空间和已有未归属工作空间支持自动归档。
- 当前板块只显示自己的工作空间和会话。
- 绘梦、模型中心、首页不显示工作空间列。
- `gaea-cost` 内部会话列退役，统一使用官方工作区侧栏。
- 造价数据库化为项目/定额/工料机/日志四工作面，详情宽版并排、不覆盖表格。
- 方案库化为方案清单/折叠标题树/阅读窗三栏档案架，支持检索分面、表格、图片、同题和索引日志。
- 方案板块入口与造价一致，直接进入 `proposal` 预设的标准新会话首页。
- 文学板块入口进入 `wenxue` 预设的标准新会话首页；文学库提供书架、阅读、角色、设定、日志五个独立面板。
- 本地角色卡与共用角色库统一为人物档案卡，长内容按节折叠；角色列表不再携带 Base64 立绘。
- 新会话欢迎页使用“GAEA与你同行”和 V4 欢迎语。
- profile 禁用冲突的官方侧栏与 logo-swap。

## 验证

- `node --check scripts\fork-sidebar.mjs`
- `node plugins\gaea-sidebar\build.mjs`
- `node --check plugins\gaea-sidebar\lib\client.js`
- `node plugins\gaea-cost\build.mjs`
- `node --check plugins\gaea-cost\lib\client.js`
- `node scripts\check-patch-yaml.mjs`
- Playwright 实机：聊天、编程、造价、方案、文学、模型中心切换；工作空间隔离；会话折叠；宽屏与窄栏自动收起。

## 打包规则

从 `V5.0.1` 分支的 Git 提交执行 `git archive` 生成源码包。源码包不得包含：

- `deepseek-harness\` 上游克隆
- `home` 中的凭据、会话、数据库、缓存和日志
- `node_modules`、`runtime`、`work`、`dist`、`build`
- 本地视频、音频和其他未登记证据
