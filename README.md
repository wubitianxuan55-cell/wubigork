# C:\AI\Gaea — Gaea V5 专属文件夹（2026-12-12 用户拍板）

Gaea V5 = 基于 DeepSeek Harness（DSH）插件化的下一代。基座是 DSH 官方开源仓库的克隆，
V5 的一切工作（分支、插件、gaea 旁车）从这里开始。**V4（`C:\AI\wubigrok`）与所有既有
DSH 安装完全隔离，互不影响。**

当前版本：**V5.0.24**（2027-01-02 发布线：附属程序升级批——基座 0.4.0-rc.1→rc.2 + 市场两件 + gis-mcp 0.18.0〔工具面 90→103〕+ sculta 0.6.0〔MIT〕+ Breeze v0.1.7 + llama.cpp v1.3.0〔生成 +7%～15%〕+ RapidOCR 兜底腿两代兼容 + 附属程序名册；发布记录 `docs\gaea-v5.0.24-release-notes-2027-01-02.md`。V5.0.23，2027-01-02：反馈白天批 15 条清零——长文链样式体系 v2〔模板 schema v2 + 样式引擎 + 内置预设「报告（规范字号版）」〕+ 新工具 docx_retypeset + longdoc_verify tables 门 + fig_inventory docx_media + 文学角色卡批；Qwenox 引擎升级接入 gaea-modelcenter 1.8.0；市场在途升版与设置面写回入库；发布记录 `docs\gaea-v5.0.23-release-notes-2027-01-02.md`。V5.0.20～V5.0.22（2026-12-29～2027-01-01）的 GIS 线、自我进化线大收口、左列官方化等见 `docs\` 同名发布记录；V5.0.19，2026-12-28：DSH 基座升级 + 桌面端薄壳；V5.0.18，2026-12-27：造价 / 方案文件工具切换 V4 同类——两预设屏蔽上游文件工具族与 pwsh、V4 同类工具族进旁车；工具移植审计补漏与 bash 加固；V4 测试随码移植与对账量具；四板块工具自测批 A / B；反馈池回写脚本；手机局域网入口改址。V5.0.17 未单独发版、内容并入本版〔夜间自进化首批——方案工具链 md_validate 机检扩充与图件台账；记忆检索引擎自持——向量 / 精排由模型中心按需托管、造价库混合检索接通；众神殿同室续议；文学写作契约进设置面板、书架删除书籍、新建书籍修复；模型中心「本地进程」一级导航〕；V5.0.16 为上一发布线〔2026-12-26：自我进化主线开篇 + 旁车内存批 + 工作文档第三次梳理，其补修批已并入 V5.0.17 线〕）。基座是 npm 发行的 `@deepseek-ai/dsh`（现钉
`0.4.0-rc.2`〔2027-01-02 自 0.4.0-rc.1 升级；rc.1 为 2026-12-28 自 0.3.0-rc.4 升级〕，装在根目录的 `node_modules`；克隆树在 tag `dsh-v0.4.0-rc.2`），不从克隆树构建。根目录 `C:\AI\Gaea` 是 V5 自己的 Git 仓库；上游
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
├── scripts\            侧栏 fork、全链验证、配置校验、冒烟与干净树验证脚本、手机壳构建装机与真机工具箱、发版脚本（`scripts\release\`：升版 / 出包 / 包自检）
├── tools\              gaea-mobile-shell 鸿蒙手机壳（含随包字体与竖屏开机片）、gaea-shell 桌面轻壳（保留在库，默认不启用）
├── docs\               V5 规划、基座升级执行单、V4 对齐清单、发布记录、发版流程与其历史补记、手册、工作空间文件地图
├── start-v5-web.cmd    启动 V5 隔离 Web（双击或命令行）
├── start-v5-web.ps1    同上，PowerShell 版
└── README.md           本文件
```

不入库的本机部分：`home\` 下的会话 / 凭据 / 存储 / 日志与手机端配置、`redteam\` 红队隔离实例、
`runtime\`、`releases\` 历次发布件、`work\` 过程件。哪些目录入库、过程件里哪些还在用，见
`docs\gaea-workspace-map-2026-12-20.md`。

发版打包与推送照 `docs\gaea-v5-release-process.md` 走（升版 / 出包 / 包自检脚本在 `scripts\release\`；各版实走补记在 `docs\gaea-v5-release-history.md`）。远端 `v4-origin` 自 2027-01-02 起只有 `main`：发版 = 导包点推 `main`，不再建远端版本分支。

桌面快捷方式走 `scripts\start-v5-app.ps1`：先保障 3094 的服务在跑，再用默认浏览器打开。

`home` 下进入 Git 的只有 `README-THIS-IS-V5-DSH-HOME.md`、`profiles\web` 的安装清单/补丁，以及一份
承重配置（根 `cordis.patch.yml` 板块绑定覆盖块，不含密钥）；会话、凭据、缓存、存储数据库和日志永不入库。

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

## 左栏与工作空间

- 一级导航固定为 56px 图标轨：顶部是 Gaea 标（点它回 Gaea 首页），入口：聊天、编程、造价、方案、
  文学、众神殿、绘梦、模型中心、工具箱、记忆库，以及 DSH 的插件、市场、自动化任务、上下文洞察和底部设置。
- 聊天、编程、造价、方案、文学、众神殿使用官方 `@deepseek-ai/dsh-client-ui-workspace` /
  `SidebarRoot`，不自行实现工作空间树、搜索、创建或会话操作。
- 聊天固定绑定官方 `default-workspace`，隐藏“添加工作区”，显示该工作区下的会话栏。
- 编程、造价、方案、文学、众神殿各自可拥有任意多个工作空间。归属以官方 `workspaceId` 为键，
  持久化在浏览器 `localStorage['gaea.board-workspaces.v1']`；目录名和路径不参与归属识别。
- 当前板块新建的工作空间自动归入当前板块；选择已有但未归属的工作空间时，按当前活动
  会话的官方工作区 ID 自动归档。板块首次没有工作空间时，会创建并打开一个默认工作空间。
- 每个工作区侧栏只显示当前板块的工作空间和其中会话，不串板。
- 绘梦、模型中心和首页不挂工作空间，进入时自动收起第二列。

## 安装与构建（在 `C:\AI\Gaea` 内）

```sh
npm install                          # 根目录：基座 @deepseek-ai/dsh，以及面板构建、检查要用的依赖
cd home\profiles\web && pnpm install && cd ..\..\..   # profile：上游与社区插件
node scripts\verify-all.mjs          # 重建十一个面板与三个旁车 exe（→ runtime\bin\）+ 全部检查与冒烟；日常改完跑这一条
.\start-v5-web.ps1                   # → http://127.0.0.1:3094
```

逐项检查与干净树验证（发布前）见 `.gaea\AGENTS.md`「构建与验证」。

便携 Node 在 `runtime\node-v24.24.0-win-x64\`，不在库里，换机器要自带。跨机器装机没有做
（2026-12-13 拍板只在本机使用）。

## 当前方向（2027-01-02 更新）

**手机端**（2026-12-19 立项）——自研鸿蒙薄壳
（`tools\gaea-mobile-shell`，现 1.6.0，装在 Mate 70 Pro+；安卓壳 `tools\gaea-android-shell` 1.5.2 并存）+ 局域网入口 / natapp 公网通道 +
Gaea 网页侧手机模式，手机上显示的就是 Gaea 自己的界面；手册 `docs\gaea-mobile-shell-build.md`。
2026-12-20 摘除了 `dsh-ops`（它的会话 bash 层对账会吃满宿主主线程，不要装回）。

**分工口径**（2027-01-02 用户令，后续会话都按此实行）：日常编码与测试交 GLM-5.3-Flash 子代理（`.zcode\agents\flash-coder.md` / `flash-explorer.md`，不入库），设计取舍与关键审查留 GLM-5.4 编排会话，跨模块需求先定方案再分步实现；编排会话对每份子代理回报用自己的夹具独立复核（「单测全绿」≠事实）。方案板块长文链样式体系 v2 已落地（模板 schema v2 + 内置预设「报告（规范字号版）」+ `docx_retypeset`），方案稿 `docs\gaea-selfevo-batch-2027-01-02-plan.md`。

收敛期已于 2026-12-25 告别（用户令），新主线=**自我进化**（模型自主反馈工具 `ai_feedback` + 夜间自动消化，
见 `docs\gaea-selfevo-night.md`）；收敛期里立的规矩沿用：按系统审计消除重复控制面、模糊上下文和
不合理耦合，新项先过「真实反复需求 / 上游能否原生完成 / 现有能力能否覆盖」三问。
红队清洗已分叉到独立 `redteam\` 实例（`scripts\start-gaea-redteam.ps1`，端口 3096）；主 V5
自 2026-12-16 起装载 `dsh-wubi` 但**只作编程与文学两板块的注入通道**（清洗三开关与三扳手全关，
`check-patch-yaml` 反向守门）；产物只保留 DSH 官方 `present` / changed-files / changes-review。详见
`docs\gaea-redteam-isolation-2026-12-15.md`、`docs\gaea-deliverables-official-only-2026-12-15.md`。

长期记忆已定稿（收敛期里用户明确放开的一项）：Gaea 唯一的记忆件是自建 `plugins\gaea-memory`
——记忆按「全局 / 模式 / 工作空间」三层硬隔离，一条记忆一个 Markdown 文件、目录即归属；
`remember` / `memory_search` 两个原生工具（写入恒过审批卡），检索走本机引擎（模型中心绑定的
向量与精排）；会话开头带常驻小索引、模型按需检索。一级导轨「记忆库」是管理面。
选型经过与设计见 `docs\gaea-memory-plugin-2026-12-16.md`。

## 与 V4 的关系

V4（`C:\AI\wubigrok`，装机位 `C:\AI\gaea-app`）只做维护，后期可能退役；新功能一律做在 V5
（2026-12-14 用户拍板）。编程板块隔离栈 `C:\AI\dsh` 照常服务 V4 的编程板块。

两边的造价库、方案库、角色库是各自独立的副本（2026-12-12 迁入 V5），现阶段不做同步；
书稿共用 `C:\AI\tuwen`。三条线互不部署、互不升级对方。
