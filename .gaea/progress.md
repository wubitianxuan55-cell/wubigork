# Gaea V5 进度记录

## 2026-12-12 V5.0.1：左侧导航与工作空间

### 主工作区迁移

- 用户拍板：后续 V5 开发主工作区为 `C:\AI\Gaea`。
- V4 固定保留在 `C:\AI\wubigrok`；V4 装机位 `C:\AI\gaea-app` 与编程隔离栈 `C:\AI\dsh` 不变。
- V5 独立仓库分支 `V5.0.1`，远端 `v4-origin/V5.0.1`。
- 迁移详情：`docs/workspace-migration-2026-12-12.md`。

### 后续修正与远端

- `c923092`：官方工作区列顶部显示当前板块名称；工作区列内重复的用户/设置入口移除，只保留左侧导轨底部入口。
- V5 根仓库新增远端 `v4-origin=https://github.com/wubitianxuan55-cell/wubigork`。
- 从 `V5.0.1` 新建并推送同名独立分支，不覆盖 V4 `main`；HTTPS 推送使用 HTTP/1.1 以避开本机当前 HTTP/2 连接重置。

### 已落地

- `gaea-sidebar` 正式壳改为 56px Gaea 板块轨加官方 `SidebarRoot`。
- 轨道补齐聊天、编程、造价、方案、文学、绘梦、模型中心、首页与 DSH 工具入口，加入选中态、侧标、键盘焦点和 reduced-motion 降级。
- 聊天固定 `default-workspace`，隐藏新增工作空间入口，保留官方会话栏。
- 编程、造价、方案、文学使用各自独立的工作空间集合；大量已有、导入或新创建工作空间可同时存在。
- 工作空间归属改为 `workspaceId -> 板块` 持久映射，不再依赖目录名。新工作空间自动归入当前板块；选择已有未归属工作空间时按活动会话自动归档。
- 官方工作区侧栏只显示当前板块归属行和对应会话；其他板块行不显示。模型中心、绘梦、首页不显示工作空间列。
- `gaea-cost` 退役内部 260px 会话列，只保留板块内容；会话统一回到官方工作区栏。
- `gaea-sidebar/build.mjs` 改为委托 `scripts/fork-sidebar.mjs`，避免旧 spike 覆盖正式 bundle。
- profile 禁用 `ui-sidebar` 与重复品牌槽的 `dsh-logo-swap`；`dshmarket` 回写风险已记入规则。

### 实机证据

- 编程板块可见 `wuyuyang`、`wubigrok`、`编程` 三个独立工作空间；`wuyuyang` 在其他板块不显示。
- 聊天显示固定“默认工作区”和会话栏，“添加工作区”按钮隐藏。
- 造价、方案、文学、编程均保留官方工作区搜索、添加、分组和会话行操作。
- 模型中心进入后第二列收起。
- 1440、1024 宽屏正常；760 宽自动收成 56px 轨道。
- `node --check`、插件重建和 `node scripts/check-patch-yaml.mjs` 通过。

### 关键文件

- `scripts\fork-sidebar.mjs`
- `plugins\gaea-sidebar\lib\client.js`
- `plugins\gaea-sidebar\build.mjs`
- `plugins\gaea-cost\lib\client.js`
- `home\profiles\web\cordis.patch.yml`
- `docs\gaea-v5-m0-evidence-2026-12-12.md`

### 已知边界

- 工作空间归属存浏览器 `localStorage`，属于当前 V5 origin；不是 DSH 官方快照字段。
- 现有官方 workspace 行通过数据快照加显示过滤限定板块，官方数据与动作模型不改。
- 当前只发源码分支/源码包；V5 桌面安装包尚未进入本版交付。
