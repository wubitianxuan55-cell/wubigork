# C:\AI\Gaea — Gaea V5 专属文件夹（2026-12-12 用户拍板）

Gaea V5 = 基于 DeepSeek Harness（DSH）插件化的下一代。基座是 DSH 官方开源仓库的克隆，
V5 的一切工作（分支、插件、gaea 旁车）从这里开始。**V4（`C:\AI\wubigrok`）与所有既有
DSH 安装完全隔离，互不影响。**

当前版本：**V5.0.3**（2026-12-14 发布线）。基座是 npm 发行的 `@deepseek-ai/dsh`（现钉
`0.3.0-alpha.1`，装在根目录的 `node_modules`），不从克隆树构建。根目录 `C:\AI\Gaea` 是 V5 自己的 Git 仓库；上游
`deepseek-harness\` 克隆由 `.gitignore` 排除，保持上游 `origin` 与 checkout 原样，只作只读参照。
**2026-12-12 起，`C:\AI\Gaea` 是后续开发主工作区；V4 固定保留在
`C:\AI\wubigrok`，不迁移、不覆盖。**

## 目录

```text
C:\AI\Gaea\
├── deepseek-harness\   DSH 官方 monorepo 克隆（origin=github.com/deepseek-ai/deepseek-harness），
│                       只作只读参照：不在里面构建，不改它的历史
├── home\               V5 专属 DSH 数据家（DSH_HOME；会话、凭据、库、日志都不入库）
├── plugins\            Gaea V5 自维护插件（每个包分宿主半边与客户端半边）
├── sidecar\            Go 旁车：造价 / 方案 / 文学三个 MCP 服务与面板守护的源码
├── scripts\            可复跑生成、fork、配置校验、冒烟与干净树验证脚本
├── tools\              gaea-shell 轻壳（保留在库，默认不启用）
├── docs\               V5 规划、基座升级执行单、V4 对齐清单、发布记录
├── start-v5-web.cmd    启动 V5 隔离 Web（双击或命令行）
├── start-v5-web.ps1    同上，PowerShell 版
└── README.md           本文件
```

桌面快捷方式走 `scripts\start-v5-app.ps1`：先保障 3094 的服务在跑，再用默认浏览器打开。

`home` 下只有 `README-THIS-IS-V5-DSH-HOME.md` 和 `profiles\web` 的安装清单/补丁进入 Git；
会话、凭据、缓存、存储数据库和日志永不入库。

## 隔离契约

本机共四处 DSH，V5 与其余三处互不共享状态：

| 安装 | 程序位置 | 数据家 | Web 端口 |
|---|---|---|---|
| 官方桌面端 | `C:\Users\wubi\AppData\Local\Programs\DeepSeek Harness` | `C:\Users\wubi\.dsh` | 系统分配 |
| gaea 编程板块隔离栈 | `C:\AI\dsh` | `C:\AI\dsh\home` | 3091/3092 |
| 逆向参考快照（只读，不运行） | `C:\AI\re\deepseek-harness` | 无 | 无 |
| **Gaea V5** | `C:\AI\Gaea`（npm 基座在根 `node_modules\@deepseek-ai`；`deepseek-harness\` 只是只读参照） | `C:\AI\Gaea\home` | **3094** |

环境契约（由 `start-v5-web.ps1` 设置）：

- `DSH_HOME=C:\AI\Gaea\home` — V5 的会话/凭据/storages 全部落这里，绝不触碰 `~\.dsh`。
- `DSH_AGENTS_HOME=C:\AI\Gaea\home\agents` — 显式指定，避免扫描共享的
  `C:\Users\wubi\.agents`（官方桌面与技能安装共用处）。
- `DSH_BASE=C:\AI\Gaea\node_modules\@deepseek-ai` — 基座包的位置；启动器跑的是
  `node_modules\@deepseek-ai\dsh\lib\bin.js`。
- 端口 3094 固定绑定 `127.0.0.1`（`DSH_WEB_PORT` 可覆盖）；与 3080（官方默认）、
  3091/3092（编程板块）错开。

铁律：

1. **不带 `DSH_HOME` 不许跑 dsh**——裸跑会回落 `C:\Users\wubi\.dsh`（官方桌面数据家）。
2. 不用 `setx` 写机器级 `DSH_HOME`/`DSH_BASE`；隔离只按进程生效。
3. V5 的任何安装包/构建产物不得注册 `dsh://` 协议处理器（官方桌面端已占用；
   未打包的 dev 桌面不注册，保持 dev 方式跑）。
4. 克隆树保持上游原样（origin 不动、不打散提交）；V5 改动一律开分支。

## V5.0.1 左栏与工作空间

- 一级导航固定为 56px 图标轨，入口：聊天、编程、造价、方案、文学、绘梦、模型中心、
  Gaea 首页，以及 DSH 的插件、市场、自动化任务、上下文和底部设置。
- 聊天、编程、造价、方案、文学使用官方 `@deepseek-ai/dsh-client-ui-workspace` /
  `SidebarRoot`，不自行实现工作空间树、搜索、创建或会话操作。
- 聊天固定绑定官方 `default-workspace`，隐藏“添加工作区”，显示该工作区下的会话栏。
- 编程、造价、方案、文学各自可拥有任意多个工作空间。归属以官方 `workspaceId` 为键，
  持久化在浏览器 `localStorage['gaea-board-workspaces.v1']`；目录名和路径不参与归属识别。
- 当前板块新建的工作空间自动归入当前板块；选择已有但未归属的工作空间时，按当前活动
  会话的官方工作区 ID 自动归档。板块首次没有工作空间时，会创建并打开一个默认工作空间。
- 每个工作区侧栏只显示当前板块的工作空间和其中会话，不串板。
- 绘梦、模型中心和首页不挂工作空间，进入时自动收起第二列。

## 安装与构建（在 `C:\AI\Gaea` 内）

```sh
npm install                          # 根目录：基座 @deepseek-ai/dsh，以及面板构建、检查要用的依赖
cd home\profiles\web && pnpm install && cd ..\..\..   # profile：上游与社区插件
node sidecar\build.mjs               # 三个旁车 exe → runtime\bin\
node plugins\<面板>\build.mjs        # 八个面板；清单与随后的检查见 .gaea\AGENTS.md「构建与验证」
.\start-v5-web.ps1                   # → http://127.0.0.1:3094
```

便携 Node 在 `runtime\node-v24.24.0-win-x64\`，不在库里，换机器要自带。跨机器装机没有做
（2026-12-13 拍板只在本机使用）。

## 下一步（2026-12-14 定）

1. 把基座从 `0.3.0-alpha.1` 升到 `0.3.0-rc.2`，执行单 `docs\gaea-v5-base-upgrade-rc2-2026-12-14.md`。
2. 按 `docs\gaea-v5-v4-parity-2026-12-14.md` 继续对齐 V4 的功能。先对齐，后优化。

## 与 V4 的关系

V4（`C:\AI\wubigrok`，装机位 `C:\AI\gaea-app`）只做维护，后期可能退役；新功能一律做在 V5
（2026-12-14 用户拍板）。编程板块隔离栈 `C:\AI\dsh` 照常服务 V4 的编程板块。

两边的造价库、方案库、角色库是各自独立的副本（2026-12-12 迁入 V5），现阶段不做同步；
书稿共用 `C:\AI\tuwen`。三条线互不部署、互不升级对方。
