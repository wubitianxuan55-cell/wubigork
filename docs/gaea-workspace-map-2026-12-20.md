# Gaea V5 工作空间文件地图（2026-12-20 梳理）

用户令「梳理整理工作空间文件」时做的一次全盘梳理：仓库根下每个目录是仓库的一部分、是本机
数据、还是过程件；过程件里哪些还被引用不能动、哪些已归档可以整体删。发版口径不变——
**发布包只从 Git 提交导出**（`make-release.py` 的 zip 自检钉着），`home` 用户数据、`work`
过程件、运行时与依赖目录都不入包。

## 仓库根（`C:\AI\Gaea`）

| 目录 / 文件 | 入库 | 是什么 | 注意 |
|---|---|---|---|
| `plugins\` | ✓ | Gaea 自维护插件：宿主半边 `lib\index.js` 与客户端半边 `lib\client.js`（构建件，随源码入库） | 改客户端源码后从仓库根跑该插件的 `build.mjs` |
| `sidecar\` | ✓ | Go 旁车：造价 / 方案 / 文学三个 MCP 服务与面板守护的源码 | 构建出的 `exe` 不入库；只读审计别给 go 命令加 `-mod=mod` |
| `scripts\` | ✓ | 侧栏 fork、守门、冒烟、干净树验证、手机壳构建装机、真机工具箱、宿主 CPU 剖析 | — |
| `tools\` | ✓ | `gaea-mobile-shell\`（鸿蒙壳，含随包字体与竖屏开机片的入库件）、`gaea-shell\`（桌面轻壳，保留但默认不启用） | 壳的 `build\`、`oh_modules\`、`.hvigor\` 与拷进 rawfile 的生成件不入库 |
| `docs\` | ✓ | 规划、执行单、手册、发布记录、本文件 | — |
| `.gaea\` | 部分 | 项目规则 `AGENTS.md`、`progress.md`、`todos.md` 入库；`renders\`（旁车渲染出的业务件）是用户数据不入库 | — |
| `home\` | 极少 | DSH 数据家。入库的只有 `README-THIS-IS-V5-DSH-HOME.md`、`profiles\web` 的安装清单 / 补丁 / 锁 / 豁免表、根 `cordis.patch.yml`（板块绑定覆盖块） | 会话、凭据、库、存储、日志都不入库。`home\mobile\`（natapp 配置、签名材料）与 `home\run\web-url.txt`（带令牌）是本机敏感件，任何输出都别打印 |
| `deepseek-harness\` | ✗ | 上游 monorepo 克隆，只读参照 | 不在里面构建、不改它的历史 |
| `runtime\` | ✗ | 便携 Node、图标等运行时 | — |
| `redteam\` | ✗ | 红队隔离实例（独立宿主 + 数据家，端口 3096） | 永不外露 |
| `releases\` | ✗ | 历次发布件，每版一个目录四件（zip / 发布记录副本 / PACKAGE-INFO / SHA256SUMS） | V5.0.1 另有一套带提交号的 zip + sha256，2026-12-20 从顶层归入该目录 |
| `work\` | ✗ | 过程件与工具，见下节 | — |
| `node_modules\` | ✗ | 根依赖 | — |
| `.worktrees\` | ✗ | 干净树验证的临时工作树（跑完自清） | — |
| `.zcode\` | ✗ | 会话配置 | — |
| `logs\` | ✗ | 旁车在仓库根下运行时写的调用日志（`gaea-cost`、`gaea-wenxue` 的 `calls-<日期>.jsonl`） | 测试跑一次就再生，留着无害 |
| `start-v5-web.ps1` / `.cmd` | ✓ | 起服务；编排层是 `scripts\start-v5-app.ps1`（先探活复用、带令牌验活） | 启动 / 重启一律走编排层 |
| `AGENTS.md`、`README.md` | ✓ | 交接与总览 | — |

## `work\`（过程件，不入库）

2026-12-20 梳理后，顶层只剩**仍被引用的工具与证据**。2026-12-12 到 12-18 无人引用的探针、
一次性脚本、旧日志共 131 项移进了 `work\_archive\2026-12-20\`（按主题分九个子目录：
`brand-and-first-days-2026-12-12_13`、`zcode-seat-probes`、`grok-seat`、
`pantheon-oneoff-scripts`、`patch-stage-2026-12-17`、`ui-previews-2026-12-14_16`、
`refs-and-quarantine`、`m0-smoke-2026-12-12`、`logs`）——**只移动未删除**，确认不要了可
整目录删。

| 顶层项 | 是什么 | 被谁引用 |
|---|---|---|
| `mem-eval\` | 运维与发版工具：`restart-3094.ps1`（身份校验停宿主）、`make-release.py`（导包四件）、`find-lock.ps1`（谁锁了文件）、`stop-leftover-test-hosts.ps1`、`verify-3094.ps1`、`list-dsh-web.ps1` 等；另含 12-15 记忆件选型的评测数据 | 手册、progress、记忆 |
| `audit-2026-12-19\` | V5.0.11 代码审计的升版与补丁分块暂存脚本 | progress、记忆 |
| `tmp-ops-neg\` | dsh-ops 沙箱负向测试的现场；`tools-face.mjs` / `decode-session.mjs` 是会话日志解码器（dsh-ops 已摘除，解码器还有用） | 记忆（日志取证法） |
| `tmp-mobile\` | 手机线装机实测脚本与模拟器截图 | progress |
| `zc-reprobe-1218\`、`zc-acp-probe.mjs` | ZCode 席 ACP 探针与复测现场 | progress、记忆 |
| `catalog.json` | dsh 插件市场目录快照（6.6MB） | progress、记忆 |
| `pantheon-debug\`、`goal-audit\`、`pantheon-dsh-spike\`、`pantheon-results-backup-20261218\` | 众神殿排障取证、Goal 驱动审计、DSH 原生迁移验证现场、结果备份 | progress、迁移计划、记忆 |
| `mobile-research-2026-12-19\`、`mobile-redesign-2026-12-19\`、`mobile-fonts-2026-12-20\` | 手机线三个阶段的证据与本轮工具（后者含 dsh-ops 对账循环的 CPU 剖析 `host-profile.json`） | 手机计划与调研文档、progress |
| `brand\` | 品牌源件：`gaea-mark-2048.png`（标的高清源）、2026-12-12 手搓开机片的素材 | M0 证据文档、progress |
| `scratch\` | 发版与图标期的零散脚本 | progress、记忆 |
| `v5-board-scoped-cost.png` | M0 证据截图 | M0 证据文档 |

**`work\` 里不留敏感件**：2026-12-20 删掉了 12-18 废弃路线留下的 `zcode-cred-secret.bin` 与
`zcode-seat-home\`（内含 `cred-secret.bin`）——凭据只该在 OS 凭据库与 `home\` 的受控位置。
同时摘掉了指向 `plugins\dsh-wubi` 的遗留 junction：**递归删除会顺着 junction 追进真插件
目录**，清理前先看有没有 reparse point（`pantheon-dsh-spike\` 里现在还有两个）。

## `home\logs\`

启动器按次写 `v5-app-launch-<时间戳>.log(.err)`、只留最近 8 份；`natapp-watch-*.log` 由看门狗
自留 4 份。2026-12-20 清掉了旧启动器与手工重启留下的 `startup-2026-12-1*.log`、
`v5-restart-*.log`、`v5-app-launch.log(.err)` 共 47 份（启动令牌每次启动换新，旧日志里的早已
失效，只是没必要留着）。

## 下次整理照做

1. 盘点：`node work\mobile-fonts-2026-12-20\tools\work-inventory.cjs work <out.tsv>`；
2. 引用：`node work\mobile-fonts-2026-12-20\tools\work-refs.cjs . <记忆目录>`——被仓库文件或
   记忆引用的顶层项原地不动；
3. 其余移进 `work\_archive\<日期>\<主题>\`，只移动不删除；空目录、零字节缓存、凭据残留、
   过期日志直接删；
4. junction 只摘链接（`cmd /c rmdir`），删目录前先查里面有没有链接。
