# Gaea V5 长期记忆接入（社区件 dsh-nebula-memory + nebula-memory-mcp）· 2026-12-13

> **已被取代（2026-12-16）**：星云两件套于 2026-12-15 按用户令撤下（件不认 rc.2、靠补丁与豁免硬撑，
> 且没有「模式」这一维，满足不了三层隔离）。现行记忆件是自建 `plugins\gaea-memory`，见
> `gaea-memory-plugin-2026-12-16.md`。本文只作沿革存档，其中的接线步骤、patch 与 `memory-nebula.json`
> 口径均已失效。

## 拍板

- **形态=装社区件**：规划（`gaea-v5-system-plan-2026-12-12.md`）点名「市场插件 dsh-nebula-memory
  是现成候选」；V4 时代 2026-11-22 已在编程隔离栈（`C:\AI\dsh\home`）装过 v1.3.8 并全链实弹验证
  （蒸馏报告 `wubigrok:docs/gaea-agent-memory-nebula-distill-2026-11.md` 在档）。
- **挂载=全局五预设 + 板块 namespace**：聊天/编程走个人默认库；造价/方案/文学业务记忆
  落各自子库（`__ns__/cost|proposal|wenxue`）。

## 装了什么

| 面 | 包/版本 | 说明 |
|---|---|---|
| 面板+引擎 | `dsh-nebula-memory@2.11.5` | 零依赖 JSONL 四臂召回（词法/激活/图扩散/置顶，FSRS 衰减、0.92 去重、巩固聚类、中文 bigram 分词）；面板「记忆星云」＝官方 `main` 槽 + `sidebar.panellist` 槽的 iframe 壳，页面由宿主半边拉起的零依赖 server.js 提供（8899） |
| 会话侧 MCP | `nebula-memory-mcp@1.4.6` | stdio 六工具：remember / recall（strategy=lex/graph/hybrid + explain）/ stats / forget / compact / explain_recall |

引擎机制深挖（file:line 锚）与四臂/动力学/巩固细节见 V4 蒸馏报告，本文不重复。

## 接线（四处 + patch 行）

1. `home/profiles/web/package.json`：dependencies 两行 + `dsh.profile.bundles` 加 `dsh-nebula-memory`；
   pnpm-lock importer、node_modules 落位（pnpm install 完成）。
2. `home/profiles/web/compatibility.json`：`"dsh-nebula-memory@2.11.5": ["0.3.0-alpha.1"]`——插件声明
   `engines.dsh >=0.2.0-0 <0.3.0-0`，宿主 0.3.0-alpha.1 按 CLI 指引显式豁免（同 dsh-xai-oauth 先例）。
   **豁免前 peer API 已逐一核对在位**：`__ModuleLoader__.load`（dsh-context/dsh-mobile-plugin 同款在用）、
   `ctx.slots.inject('main')`（ui-conversation/ui-schedule/ui-plugin-manager 同款）、
   `sidebar.panellist`（ui-sidebar 消费、gaea fork 未触碰）、`ctx.effect`（gaea 各宿主半边在用）、
   bundle patch 机制（xai-oauth 实证）。
3. `home/profiles/web/cordis.patch.yml`：
   - **五预设各挂一行 `agent-memory`（serverName: agent-memory）**：runtime node 直指
     `node_modules/nebula-memory-mcp/mcp-server.mjs`；env 同一 `NEBULA_DATA_DIR`（双面同源）+
     `NEBULA_WATCH_EXTERNAL_WRITES=1`（MCP 与面板两进程，recall 前增量吸收对方写入）；
     `failOnStartupError: false`（记忆属增强面，起不来不拖死会话）。
   - **namespace**：preset-cost/proposal/wenxue 三行带 `NEBULA_DEFAULT_NAMESPACE=cost|proposal|wenxue`
     + 各自 `NEBULA_MCP_INSTRUCTIONS`（业务纪律：默认落本板块子库、跨板块个人库传 `namespace=""`、
     一记忆一事实、入库结论过门后再记）；chat/standard 两行不带（个人默认库）。
   - **preset-standard 新增 override 行**：官方 standard.patch.yml 清单逐行复刻（dsh-v0.3.0-alpha.1 tag）
     + 尾部 agent-memory 行——整表替换语义，DSH 升级时对照原清单复核（同 preset-chat 纪律）。
   - **三个业务 persona 各加一句记忆纪律**；文学 persona 原「记忆工具未装配…不建跨会话记忆」
     口径替换为「长期记忆已开通…剧情不入记忆库」。
4. **V5 家配置 `home/memory-nebula.json`（不入库）**：`{"port": 8899, "dataDir": "C:\\AI\\Gaea\\home\\memory-nebula-data"}`
   ——宿主半边 `resolveHome()` 用 `DSH_HOME`（V5 运行即指本家），数据天然落 V5 家，边界合规。

## 两枚 pnpm patch（patches/ 入库，pnpm-workspace.yaml patchedDependencies 指向）

1. **`dsh-nebula-memory@2.11.5.patch`——跨家串库防护**。原版「端口段首个健康者通吃」：本机多个
   DSH 家并存（编程栈钉 8930、全局 `~/.dsh` 默认 8898）时，别家 nebula 一旦在跑，V5 的宿主
   ensure() 会把别家服务当自己的复用（不 spawn、面板指向别家库）——S1.2 隔离红线同款问题。
   修订两处：client `PORTS = [8899, ...原段]`（先探本家配置口）；host `ensure()` 只探 `ports[0]`。
   服务端 2.11.x 本就「只认配置端口、EADDRINUSE 拒启不换口」，与此配套。
2. **`nebula-memory-mcp@1.4.6.patch`——空串出口**。上游 `resolveNamespace` 把 `""` 归一成 null
   后**落回 env 默认子库**：业务预设挂 DEFAULT_NAMESPACE 时个人默认库永远不可达（实测撞上）。
   修订：显式传空串 = 强制根默认库。persona/instructions 的「namespace="" 查个人库」口径因此成立。

## `.gitignore` 白名单扩充

`patches/` 与 `compatibility.json` 原被 `/home/profiles/web/*` 挡住——补丁文件缺失=重装直接报错，
豁免表缺失=启动拒绝加载，两者属「安装清单/补丁」白名单（边界规则明示允许入库）。

## 验证（本机，临时目录+临时口，真实库零触碰）

- `scripts/check-patch-yaml.mjs` 扩守卫：五预设 agent-memory 行（DATA_DIR 同源/WATCH 写死/
  namespace 逐预设核对/failOnStartupError=false/node+nebula-memory-mcp 命令形状）+ standard 复刻锚
  （delegation 组在）+ profile 四处接线（bundle+双依赖）+ 豁免表在位 + 三 persona 记忆口径 +
  wenxue 不再写「记忆工具未装配」。**全过**。
- `scripts/memory-smoke.mjs`（新，23 项全绿）：A 补丁与接线在位；B MCP stdio 真进程
  （initialize v1.4.6 / 六工具 / strategy 枚举 / remember→cost 子库落盘 `__ns__/cost` / 默认命名空间
  召回命中 / `namespace=""` 不串库 / 空串写读个人库闭环 / stats）；C 面板 healthz（临时口随机）
  + 第二实例首口复用幂等。
- `pnpm install` 供给链校验过（342 条 lockfile 策略）。

## 生效口径

- **要重启 3094 才生效**：`dsh-nebula-memory` 是新加 bundle（bundles 清单启动时读）——右栏/
  侧栏「记忆星云」入口与面板服务、五预设的 agent-memory 工具重启后才有；补丁热重载不覆盖新包。
- 重启后真机点一遍：① 侧栏「记忆星云」入口 → 面板出星云可视化（8899）；② 造价会话说一句
  「记住这个口径」→ 模型调 `mcp__agent-memory__remember` → `home/memory-nebula-data/__ns__/cost/`
  落行；③ 聊天会话 recall 个人库命中；④ `home/memory-nebula.log` 出现 `http://127.0.0.1:8899/ (local)`。

## 已知边界

- 面板只显示根默认库（2.11.5 面板无 namespace UI）：业务三子库走 MCP stats/forget 查看，面板星云
  画的是个人库。
- 纯本地模式不自动积累：模型按 instructions/persona 纪律主动 remember；Hindsight 叠加层未配
  （`hindsightDir` 留空=local 模式）。
- MCP 与面板双进程同库：面板侧 2.11.1+ 有增量吸收；MCP 侧开 `NEBULA_WATCH_EXTERNAL_WRITES=1`。
- 工具约 1k tokens/会话（六工具 schema+instructions），五板块全量承担。
- 上游活跃（发版隔三差五）：升级时两枚 patch 需按新版本重做（pnpm patch 流程），`engines.dsh`
  若仍 <0.3.0 需在 compatibility.json 加新版本豁免。
