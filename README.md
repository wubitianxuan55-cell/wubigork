# C:\AI\Gaea — Gaea V5 专属文件夹（2026-12-12 用户拍板）

Gaea V5 = 基于 DeepSeek Harness（DSH）插件化的下一代。基座是 DSH 官方开源仓库的克隆，
V5 的一切工作（分支、插件、gaea 旁车）从这里开始。**V4（`C:\AI\wubigrok`）与所有既有
DSH 安装完全隔离，互不影响。**

当前版本：**V5.0.1**。根目录 `C:\AI\Gaea` 是 V5 自己的 Git 仓库；上游
`deepseek-harness\` 克隆由 `.gitignore` 排除，保持上游 `origin` 与 checkout 原样。
**2026-12-12 起，`C:\AI\Gaea` 是后续开发主工作区；V4 固定保留在
`C:\AI\wubigrok`，不迁移、不覆盖。**

## 目录

```text
C:\AI\Gaea\
├── deepseek-harness\   DSH 官方 monorepo 克隆（origin=github.com/deepseek-ai/deepseek-harness，
│                       含 apps/desktop 桌面端；保持上游原样，V5 工作开分支做）
├── home\               V5 专属 DSH 数据家（DSH_HOME；首次运行自动初始化）
├── plugins\            Gaea V5 自维护插件（一级导航、面板、预设模型等）
├── scripts\            可复跑生成、Fork 与配置校验脚本
├── docs\               V5 规划、M0 证据与发布记录
├── start-v5-web.cmd    启动 V5 隔离 Web（双击或命令行）
├── start-v5-web.ps1    同上，PowerShell 版
└── README.md           本文件
```

`home` 下只有 `README-THIS-IS-V5-DSH-HOME.md` 和 `profiles\web` 的安装清单/补丁进入 Git；
会话、凭据、缓存、存储数据库和日志永不入库。

## 隔离契约

本机共四处 DSH，V5 与其余三处互不共享状态：

| 安装 | 程序位置 | 数据家 | Web 端口 |
|---|---|---|---|
| 官方桌面端 | `C:\Users\wubi\AppData\Local\Programs\DeepSeek Harness` | `C:\Users\wubi\.dsh` | 系统分配 |
| gaea 编程板块隔离栈 | `C:\AI\dsh` | `C:\AI\dsh\home` | 3091/3092 |
| 逆向参考快照（只读，不运行） | `C:\AI\re\deepseek-harness` | 无 | 无 |
| **Gaea V5** | `C:\AI\Gaea\deepseek-harness` | `C:\AI\Gaea\home` | **3094** |

环境契约（由启动器强制）：

- `DSH_HOME=C:\AI\Gaea\home` — V5 的会话/凭据/storages 全部落这里，绝不触碰 `~\.dsh`。
- `DSH_AGENTS_HOME=C:\AI\Gaea\home\agents` — 显式指定，避免扫描共享的
  `C:\Users\wubi\.agents`（官方桌面与技能安装共用处）。
- `DSH_BASE=<克隆>\node_modules\@deepseek-ai`（构建完成后自动设置）。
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

## 首次构建（在 `deepseek-harness\` 内）

```sh
pnpm install          # 仓库钉 pnpm@11.28.5，Node ^22.19 || >=24
pnpm run build        # 构建 lib + web + 桌面壳
.\..\start-v5-web.ps1 # 从仓根启动 V5 隔离 Web → http://127.0.0.1:3094
```

桌面端（V5 dev 方式）：`pnpm run dev:desktop`（须在设好 `DSH_HOME` 的同一终端里跑；
未打包构建不启用自动更新与强制更新策略，也不认领 `dsh://` 协议）。

## 与 V4 的关系

V4 主线在 `C:\AI\wubigrok`（装机位 `C:\AI\gaea-app`）照常维护；编程板块隔离栈
`C:\AI\dsh` 照常服务编程板块。三条线各自独立，互不部署、互不升级对方。
