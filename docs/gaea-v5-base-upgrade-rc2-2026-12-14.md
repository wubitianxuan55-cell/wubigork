# Gaea V5 基座升级执行单：`0.3.0-alpha.1` → `0.3.0-rc.2`

> **状态**：✅ 已完成（2026-12-14 晚，分支 `V5.0.4`，断点 0，全链绿；过程与实证见 `.gaea/progress.md` 同日条目）。
> 用户拍板（2026-12-14）：「下个会话直接升级到 rc.2」。
> 本文留档：预检方法（「预检方法」节）下次升级照做；「要改的地方」「演练步骤」两节作为 rc 后续升版的模板。V4 功能对齐不在本文，见 `gaea-v5-v4-parity-2026-12-14.md`。

## 结论

- 预期断点：**0 处 Gaea 代码**。要动的是钉版、两条版本豁免、一处写死版本号的断言，外加锁文件与 fork 产物随构建重建。
- 只读预检覆盖不到的三样，靠演练验证：没按名字引用的 30 多个平台包的整体行为、社区插件在 rc 上的运行时表现（版本闸只看声明）、浏览器里的实际界面。

## 拍板

| 日期 | 内容 |
|---|---|
| 2026-12-14 | 下个会话直接升级到 `0.3.0-rc.2`（npm `next` 标签，2026-12-14 发布）。npm `latest` 是 `0.3.0-rc.1`。 |

## 预检记录（2026-12-14）

V5 现钉 `0.3.0-alpha.1`（2026-12-11 发布）。下表两个候选版本都量了。

| 检查项 | alpha.1 → rc.1 | alpha.1 → rc.2 |
|---|---|---|
| 官方升级指南登记的变更 | rewind 移除 | 另加 Computer Use 旧 bundle 退役（rc.2 之后预告 `cua-native-cleanup`） |
| Gaea 是否涉及 | 否（源码里没有 rewind 引用） | 否（清单里没有 Computer Use 的 bundle） |
| 63 个相关上游包逐文件比对 | 56 个逐字节一致 | 49 个逐字节一致 |
| 其余包的实际变化 | HoverCard 悬停行为、版本戳、文档 | 另加 app-boot 的 Computer Use profile 迁移、yaml 改为外部依赖、注释里的文档路径改名 |
| fork 目标 `dsh-client-ui-sidebar/lib/client.js` | 只差版本戳 | 只差版本戳 |
| `dsh-app-boot` 导出面 | 与 alpha.1 相同 | 58 个导出无增减，`evaluatePluginCompatibility`、`prepareProfileEntries` 签名不变 |
| Cordis 核心与插件加载器 | alpha.4 → 正式版，代码相同 | 同左 |
| 会话库（`dsh-session-persistence-sqlite`、`dsh-session-store`） | 相同 | 相同，没有单向迁移 |
| 官方预设（`dsh-web-app`） | 相同 | 只新增 `cua.patch.yml`，standard / chat 未变 |
| 版本闸（宿主自己的判定） | 仅 dsh-ops 真被挡；GenUI、nebula-memory 因豁免表写死旧版本号被挡 | 同左 |

「63 个相关上游包」= Gaea 源码按名字引用到的 57 个 `@deepseek-ai/*` 包，加 6 个平台包（会话库、会话投影、bundle 登记、home 路径、HMR）。`@deepseek-ai/dsh` 主包的直接依赖共 97 个。

### 预检方法（下次升级照做，都是只读）

1. **版本闸**：`import` 根 `node_modules/@deepseek-ai/dsh-app-boot/lib/index.js`，调 `evaluatePluginCompatibility(manifest, compatibilityJson, '目标版本')`——第三个参数可以传假想的宿主版本。豁免表按**精确宿主版本号**登记，升一次就要给每条豁免补新版本号。
2. **官方破坏性变更**：读 `@deepseek-ai/dsh` 包内 `docs/upgrade-guide/v<当前版本>/` 下的专题目录（`guide.zh.md`）。目录名的含义是「从这个版本升上来要看」。
3. **内容比对**：把相关包两个版本的 tarball 下下来逐文件比。registry 的 `dist.integrity` 判断不了内容——monorepo 锁步升版，每个包的哈希都变。预期噪音：注释里的文档路径改名、`localBuildVersion()` 里的版本戳。
4. **fork 目标单独看**：`scripts/fork-sidebar.mjs` 每处补丁都校验锚点，上游产物一变构建就抛 `… anchor not found`，不会悄悄产出坏包。

本机坑：Node 里 `execFileSync('tar', …)` 传 `C:\…` 路径会被 GNU tar 当成远程主机（`Cannot connect to C`），`-C` 的相对路径按进程 cwd 解——解包直接在 Git Bash 里用 `/c/…` 路径跑 tar，比对交给 Python 脚本文件；registry 下载偶发 HTTP 000，重试即可。

## 要改的地方

| 文件 | 改什么 |
|---|---|
| `package.json` | `"@deepseek-ai/dsh": "0.3.0-alpha.1"` → `"0.3.0-rc.2"` |
| `home/profiles/web/compatibility.json` | `@changfenhuang/dsh-genui@0.18.0`、`dsh-nebula-memory@2.11.5` 两条豁免的数组里加 `"0.3.0-rc.2"`。**dsh-ops 不得豁免。** 另两条（`dshmarket@1.88.0`、`dsh-xai-oauth@0.1.5`）的键早就不对现装版本，现装版本自身声明已覆盖 0.3.0，可以顺手清掉——清之前用 `check-patch-yaml.mjs` 的判定复核 |
| `scripts/check-patch-yaml.mjs` | 第 294 行的豁免断言写死了 `'0.3.0-alpha.1'`（第 287 行注释也提到）→ 改 rc.2 |
| `scripts/m0-01-install-base.sh` | 第 32 行的钉版（**该脚本已于 2026-12-19 审计删除**：它只是「装基座 + 钉版」的一次性安装脚本，钉版事实源在根 `package.json`，脚本留着只会再漂一处；下次升版此行无物可改） |
| `home/profiles/web/cordis.patch.yml` | 第 100 行注释：preset-standard 复刻自 alpha.1 的 `standard.patch.yml`。rc.2 的官方预设没变，升级后复核一次再改注释 |
| `plugins/gaea-desktop/client/index.tsx` | 第 11 行注释里的「0.3.0-alpha.1 实证」 |
| `package-lock.json`、`home/profiles/web/pnpm-lock.yaml` | 重装生成 |
| `plugins/gaea-sidebar/lib/client.js` | fork 重建（`fork-sidebar.mjs` 读新产物重新打补丁） |
| `.gaea/AGENTS.md` 头注、`AGENTS.md` | 基座 tag 的记载 |
| `deepseek-harness/` | 只读参照用的上游克隆，仍在 tag `dsh-v0.3.0-alpha.1`。升级后切到 `dsh-v0.3.0-rc.2`，不改它的历史 |

## 演练步骤

0. **开工前**先看 `git status`。2026-12-14 20:16 `dshmarket` 自更新到 1.88.2，改了 `home/profiles/web/` 下的 `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`，当时未提交——先提交或确认它，再往下走。
1. 从 `V5.0.3` 开新分支（发版惯例是新版本开新分支，版本号由用户定）。
2. 在分支上改上表的钉版、豁免、断言三处，**提交**。`clean-tree-verify.mjs` 是从 HEAD 开 worktree 的，改动不提交验不到。
3. `node scripts/clean-tree-verify.mjs --keep`。十步：worktree → 根 `npm install`（装 rc.2）→ profile 依赖改写 → `pnpm install` → go build 与 ico、壳 → 八面板 build（含 fork 重建）→ 三项静态检查 → 面板与宿主冒烟 → 3095 boot 探活。失败就留在 worktree 里修，修完重跑。
   - 预期要先看的两处：`pnpm install` 时 `dsh-nebula-memory@2.11.5`、`nebula-memory-mcp@1.4.6` 的两枚 patch 要仍能贴上（它们按插件版本登记，与宿主版本无关）；`check-patch-yaml.mjs` 末段用宿主自己的判定对 dsh-ops 求值，rc.2 上应仍判「不豁免的不兼容」。
4. 全绿后在 `--keep` 留下的 worktree 现场做浏览器走查。启动方式参照 `clean-tree-verify.mjs` 第 10 步的环境变量，端口 3095。走：左栏与七个板块入口、模型中心三个工作区、四个库面板、右栏页签、反馈页签、开机片、每个预设新建会话并确认绑定到模型。
5. **切换主树**：根 `npm install` + profile `pnpm install` → 八面板 build → 三项静态检查 → 双冒烟 → **重启 3094**（挑没有会话在跑的时候）→ 浏览器复走第 4 步 → 看日志确认 `disabling profile plugin row "dsh-ops"` 仍在、GenUI 与记忆插件激活无告警。
6. **记账**：把断点数和修复时长记进 `.gaea/progress.md`。长期计划 §5 的止损线是「连续两次 DSH 升级，Gaea 插件的修复都超过一周」，这是第一次量。
7. 按发版流程发版（升版三处、重建三包、两批提交、干净树验证、导包、推送）。

## 回退

把钉版改回 `0.3.0-alpha.1` 重装即可。会话库包两个版本逐字节相同，没有单向迁移。rc.2 在 app-boot 里新增的 profile 迁移步骤只在清单含 Computer Use 旧 bundle 时动作，V5 的清单里没有。
