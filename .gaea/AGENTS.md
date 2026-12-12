# Gaea V5 项目规则

> 当前发布线：`V5.0.2`（V5.0.1 为上一发布线，含 M2 造价与 M3 方案/M4 文学前段）
> 工作根：`C:\AI\Gaea`
> DSH 基座：`C:\AI\Gaea\deepseek-harness`，tag `dsh-v0.3.0-alpha.1`，commit `741a7ae1a5`

## 边界

- V5 根目录是独立 Git 仓库；上游 `deepseek-harness` 克隆被 `.gitignore` 排除，不修改、不重写其 Git 历史。
- `home` 是用户的 DSH 数据家。除隔离 README 与 `profiles\web` 安装清单/补丁外，会话、凭据、缓存、数据库和日志不得入库。
- 不改 V4 `C:\AI\wubigrok`、装机位 `C:\AI\gaea-app`、编程隔离栈 `C:\AI\dsh` 和官方数据家 `~\.dsh`。
- 不用 `setx` 设置 `DSH_HOME`；运行 V5 一律使用 `start-v5-web.ps1` 或显式设置进程级 `DSH_HOME=C:\AI\Gaea\home`。

## 界面规则

- 左侧一级导航为 `gaea-sidebar`：56px 图标轨加官方 `SidebarRoot`。
- 工作空间功能必须使用官方 `ui-workspace`，不自绘工作空间树、搜索、创建、会话行或行操作。
- 板块归属以官方 `workspaceId` 映射，不以路径识别。映射键：浏览器 `localStorage['gaea-board-workspaces.v1']`。
- 聊天固定 `default-workspace`；编程、造价、方案、文学各自拥有独立、可累积的工作空间集合。
- 绘梦、模型中心、首页不创建工作空间。

## 构建与验证

```powershell
node --check scripts\fork-sidebar.mjs
node plugins\gaea-sidebar\build.mjs
node --check plugins\gaea-sidebar\lib\client.js
node plugins\gaea-cost\build.mjs
node --check plugins\gaea-cost\lib\client.js
node sidecar\build.mjs
node scripts\check-patch-yaml.mjs
```

- `sidecar\`（Go 旁车）改动后必须 `node sidecar\build.mjs`（go vet + go build → `runtime\bin\gaea-cost-sidecar.exe`）。旁车对库**绝对只读**（mode=ro、不迁移）；`internal\` 下代码逐字节拷自 V4 `C:\AI\wubigrok`，只做导入路径机械改写，同步规矩见 `sidecar\README.md`。

- `gaea-sidebar\build.mjs` 必须委托 `scripts\fork-sidebar.mjs`，不得用旧 spike `client\index.tsx` 覆盖正式 bundle。
- `home\profiles\web\cordis.patch.yml` 中 `ui-sidebar` 与 `logo-swap` 必须禁用；`dshmarket` 可能回写该文件，发布前重跑补丁校验。
- 发布包只从 Git 提交导出；不得把 `home` 用户数据、`work` 证据、运行时或依赖目录打进源码包。
