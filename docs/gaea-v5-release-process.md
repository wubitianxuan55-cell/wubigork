# Gaea V5 发版打包与推送——固定流程

> 现行口径，2027-01-02 起实行。本文只写「现在怎么做」；每一版发版时踩过的坑与规矩的来历在 `docs\gaea-v5-release-history.md`（前期升级记录），两者不一致时以本文为准。
> 发版用的三个脚本已入库：`scripts\release\bump-version.mjs`（升版）、`scripts\release\make-release.py`（出包）、`scripts\release\release-zip-check.py`（包自检）。

## 一、令的口径

| 用户说 | 做什么 |
| --- | --- |
| 「git打包推送新版本 / 发版 V5.0.N」 | 开新版本线并升版 → 在途改动入库 → 验证 → 文档批 → 出四件 → 推远端 `main` |
| 「git打包推送 V5.0.N」（带版本号） | 同上，版本号按令 |
| 「git打包」（不带推送） | 只入库、出四件，**不推远端**；已在发版线上时是补修线——不升版、四件按新提交重导、发布记录加「补修批」节、PACKAGE-INFO 写明「未推送」与推送命令 |
| 「全部打包」 | 下令时点工作树**全量**入库（含并行会话的在途改动、设置面写回、市场升版）；下令之后才落的在途改动不入包、也不去动 |
| 同令带「重启 gaea」 | 先升版再重启，开机即报新版本（ACP clientInfo） |

- 新版本号 = 新发布线；已发版线上追加修复不另开版本号，只重导。
- 发版不重启 3094。升版提交之后才重启的，clientInfo 要等下一次冷重启才报新版本——记进「待用户」，不为它再重启一次。

## 二、分支模型（2027-01-02 起）

- **远端只有 `main`**。远端名 `v4-origin`（`github.com/wubitianxuan55-cell/wubigork`），发版 = 把导包点推到 `main`。
- **本地按版本线施工**：`git switch -c V5.0.<N+1> main`（从上一线的导包点切出），日常提交落在版本分支；发版时本地 `main` 快进到导包点再推。
- 推送命令（钉住导包点，不受并行会话随后落的提交影响）：

  ```sh
  git branch -f main <导包点完整提交>
  git push v4-origin <导包点完整提交>:refs/heads/main
  git ls-remote v4-origin refs/heads/main     # 必须等于本地 HEAD
  git branch --set-upstream-to=v4-origin/main main
  ```

- 推送被拒（non-fast-forward）= 远端 `main` 被别处动过，先查明再动，**不带 `--force`**。
- 发版不需要 `git fetch`（只用 `ls-remote` / `push`）。远端旧线（wubigrok）的历史留在标签链上，不拉进本地仓库。
- V5 线不建 tag。远端仅有的两个非版本 tag 是 2027-01-02 换轨时的留档，不要动：`archive/main-v4-20261211`（旧 `main` 尖端）、`archive/whisper-module-1da45b9`（旧线唯一有未合并提交的特性分支尖端）。
- 旧模型（每版一条远端分支 `V5.0.N`）已终止，经过见 `docs\gaea-v5-release-history.md`「V5.0.23 导出后」。本地的旧版本分支（`V5.0.1` ～ `V5.0.22` 与三条 `selfevo/*`）已于 2027-01-02 清掉（全部已并入主线）。**发版收口后本地只留 `main` 与在施版本分支**：旧版本分支用 `git branch -d` 删（只删得掉已并入的，未并入的自然留下）。

## 三、开线与升版

1. 开线前先看工作树：`git status --short`，在途改动按第五节分类。
2. `git switch -c V5.0.<N+1> main`。
3. 全树扫旧版本号残留（历史笔记与旧发布记录里的不算）：

   ```sh
   git grep "5.0.<上一版>" -- . ":!docs/gaea-v5.0.*-release-notes-*" ":!.gaea/progress.md"
   ```

4. 代码侧五处用脚本升（锚点计数不符整批不写盘；先 `--dry` 看清单再真跑）：

   ```sh
   node scripts/release/bump-version.mjs V5.0.<N> --dry
   node scripts/release/bump-version.mjs V5.0.<N>
   ```

   改的是：根 `package.json`、根 `package-lock.json` 两处（按位置找——V5.0.20～22 三版漏升过它）、绘梦 kicker（并从**仓库根**重建 gaea-dream）、众神殿 ACP `clientInfo`、`gaea-dream` / `gaea-pantheon` 两个插件的 patch 升版（插件版本守门会把升版提交判红，不升不行）。
5. 散文侧手改（脚本跑完会打印同一份清单）：根 `AGENTS.md`「当前分支」行与「当前交接」段、`.gaea\AGENTS.md` 头部「当前发布线」、`README.md`「当前版本」段（V5.0.20～22 漏更过三版）与「当前方向」日期、`.gaea\progress.md` 发版节。
6. 升版提交单独一笔（`chore(v5): 升版 V5.0.<N>`），提交后立即 `node scripts/check-plugin-versions.mjs`——版本守门只看已提交状态，红了 `--apply` 追平再补一笔。

## 四、提交

- 顺序：feat / fix / chore 按主题分批 → 升版 → 验证 → 文档批（= 导包点）。代码全部提交之后再跑验证；验证之后落的纯文档提交不使验证失效，不必重跑。
- 提交消息用 UTF-8 文件落盘再 `git commit -F <文件>`（免 shell 转义与命令行长度上限），不带署名尾注。
- **每批 `git add` 的名单与本批意图逐一核对，提交后看 `git show --stat HEAD` 的文件清单**；回退前先 `git log --oneline -3` 确认退的是哪一笔。本地未推送时整链重排用 `git reset <好基点>`（mixed），不用 `--soft HEAD~1` 逐笔猜。
- 整树提交前先看 `home\profiles\web\{package.json,cordis.patch.yml}` 与 `home\cordis.patch.yml` 的 diff——插件页 / 设置面 / 市场的回写会混进来；它们属于「本机现状」，按第五节口径入库或在发布记录点名，不默默夹带。
- 共享文件只提交自己的部分：不同块用 `node scripts/stage-hunks.mjs <文件> [块号…]`；同一个块里混着别人的行用 `node scripts/stage-lines.mjs <文件> <关键字> [--dry]`（中文关键字走 `--needles-file <UTF-8 文件>`）；整节散文（progress 新节）用 `git hash-object -w --stdin` 把「HEAD 原文 + 本节」写进 blob 再 `git update-index --cacheinfo`。
- 锁文件（`pnpm-lock.yaml`）不能按行 / 按 hunk 拆归属，市场升级与别的批混在同一次 diff 时整件随批，消息里点名。
- 构建产物（`lib\client.js`）捆着两批的编译结果时整件随包并在消息里点名；别为凑「产物 = 源码」去重建工作树里的 bundle。
- 动过 `home\cordis.patch.yml` 之后：`node scripts/check-patch-yaml.mjs`；GIS 块漂移（配置写入器把方案预设长描述重排）就重跑 `node scripts/build-patch-gis.mjs` 压平，`--check` 核对。

## 五、在途改动的入库口径

- 下令时点的在途改动先分类：并行会话的**成品**代码 → 按主题 feat 批；用户经设置面写的绑定 / 默认模型 / 推理档、插件市场的升版 → `chore(profile)` 入库，发布记录「随包配置现状」点名（装机清单 = 本机现状）；**半成品**（还在改写、mtime 在变的文件）不入包也不去动；本地件（测试会话在仓库根播种的空台账、图标管线中间件之类）不入库——看清是空壳 / 可再生的当场删掉，别让它们常驻 `git status`（2027-01-02 清掉了仓库根的 `项目文件台账.md` 与 `gaea-desktop\assets\*.rgba`）。
- 插件页整块重写会带走贴在旁边的注释——规则由 `check-patch-yaml` 守着，别手补注释（补丁文件任何内容变更都会触发宿主重算，补了下次回写又被带走）。动过补丁后探活一次宿主。
- 子代理在途的取证稿不入包：定稿的逐份审过再单独提交，其余发版后补一笔。

## 六、验证

- **主树** `node scripts/verify-all.mjs`：验的是眼前这棵工作树，现 42 步（十一面板重建 → 旁车 go test / vet + build → 静态检查与各守门的自测 → `acp-seat-models` → 红队隔离 / host-smoke / panel-smoke），全链约 4 分钟是常态。后台跑、日志落文件后看真行；管道 `| tail` 会吞真实退出码；别传未知参数（没有 `--help`，传了等于再跑一遍全量）。`--checks` 只跳过开头三步，省不了几分钟。
- **`acp-seat-models` 红**：先看输出里有没有「订阅 OAuth 不在位」——有 = 鉴权问题（梯子关着 / xAI 订阅过期），**不是模型目录变了**（席位回退裸起才只报 grok-4.6 / 4.5）。用户自己关梯子时这红是预期内的：不排查、不进待办，发版门照下面的口径走。用户说梯子开着它还红，才按 `docs\gaea-v5-release-history.md` V5.0.23 补记③的鉴别法查。
- 发版门在该步红时的走法：verify-all 停在该步，其后三步单独补跑——

  ```sh
  node scripts/setup-gaea-redteam.mjs --check
  node scripts/host-smoke/all.mjs
  GAEA_SMOKE_NODE_MODULES=C:/Users/wubi/.zcode/smoke-deps/package.json node scripts/panel-smoke/all.mjs
  ```

- **干净树** `node scripts/clean-tree-verify.mjs`：验的是已提交的 HEAD（worktree 重装依赖、重建旁车与面板、静态检查、冒烟、3095 探活），10 步约 6 分钟，后台跑，现场自清、不碰 3094。`acp-seat-models` 红时它会停在第 8 步「静态检查五项」的同一处，第 9–10 步不再跑。
- 两套验证别和别的冒烟并行跑（互相拖慢）；等待用后台任务的完成通知，不反复轮询。
- verify-all 重建旁车时，被运行中旁车占用的 exe 会改名 `.exe~` 再重建（良性）；跑完 `ls runtime/bin/*.exe~` 点一眼，下次重启 3094 后清。
- 发布记录「验证」节**如实写停在哪**，不写成全绿。

## 七、发布记录与文档批（= 导包点）

- 发布记录 `docs\gaea-v5.0.<N>-release-notes-<日期>.md`，结构：卷首（自上一包导包点起的提交数与主题）→ 各批内容 → 随包配置现状 → 验证 → 待用户。提交数按**上一包的导包点**算：

  ```sh
  git rev-list --count <上一导包点>..HEAD
  git diff --shortstat <上一导包点>..HEAD
  ```

  上一包导包点看 `releases\<上一版>\PACKAGE-INFO.md` 的完整提交号。文档批自己的哈希写「见 zip 档案注释与 PACKAGE-INFO」。
- 两份 AGENTS 的发布线段、README「当前版本」、`.gaea\progress.md` 发版节一并改；改发布线指针用一次性脚本（锚点计数不符整批不写盘），上一次的样板在 `work\mem-eval\release-docs-v5.0.23.mjs`。
- 文档批提交 = **导包点**。导包之后又动了笔记：补一笔文档提交，四件按新提交重导、重推（远端头 = zip 提交）。

## 八、出包四件

```sh
python scripts/release/make-release.py V5.0.<N> gaea-v5.0.<N>-release-notes-<日期>.md
python -I -X utf8 scripts/release/release-zip-check.py V5.0.<N> gaea-v5.0.<N>-release-notes-<日期>.md <片段> @<片段文件>
```

- `make-release.py`：版本参必须带 V 前缀、发布记录参带 `.md`；已跟踪文件有未提交改动时拒跑（包从 HEAD 导出，会与眼前的工作树不一致）；重导会用模板覆写 PACKAGE-INFO。产物在 `releases\V5.0.<N>\`（不入库，`.gitignore` 的 `/releases/`）：`gaea-v5.0.<n>-source.zip`（`git archive HEAD`，档案注释 = 完整提交号）、发布记录副本、`PACKAGE-INFO.md`、`SHA256SUMS`。
- `release-zip-check.py` 查九条（档案注释 = HEAD、完整性、单层前缀、无 node_modules / renders / work、必含文件、发布记录含指定片段、`package.json` 版本、包内主补丁 = HEAD 版、零 `dsh-ops` 真行）。中文片段走 UTF-8 片段文件（一行一个），别经 shell 参数。
- PACKAGE-INFO 在推送**之后**手写四行：并入说明（自上一导包点的提交构成）、推送状态（命令与核对结果）、验证口径（停在哪、为什么）、生效提醒（3094 现状、随包配置、不在包里的本地件）。基座行是 `make-release.py` 里的 `BASELINE` 常量，基座升级后改它。
- 手改 PACKAGE-INFO 之后重算校验并自校：

  ```sh
  cd releases/V5.0.<N> && sha256sum -b gaea-v5.0.<n>-source.zip gaea-v5.0.<n>-release-notes-<日期>.md PACKAGE-INFO.md > SHA256SUMS && sha256sum -c SHA256SUMS
  ```

- 包内容红线：只从提交导出；不含 `node_modules`、`releases`、用户数据（`home` 的数据目录）、`work` 证据目录、`.gaea\renders`；随包的装机清单只有 `home\profiles\web\{package.json,cordis.patch.yml,pnpm-lock.yaml,pnpm-workspace.yaml,compatibility.json}` 与 `home\cordis.patch.yml`，不含密钥。
- 看包体积用原样 `ls -la`（`| cut` 会把字节数列切碎）；读导包产物等脚本收尾再读（在跑的脚本会读到旧内容）。

## 九、推送与收口核对

1. `git status --short`：只剩已知不入库的本地件。
2. 推 `main` 并核对（第二节的四条命令）。
3. `cd releases\V5.0.<N> && sha256sum -c SHA256SUMS`。
4. 3094 探活（发版不该碰它；`curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3094/` 回 401 即在位）。
5. `ls runtime/bin/*.exe~` 点一眼。
6. 记忆与交接：里程碑状态条目换新版；本版新坑写进 `docs\gaea-v5-release-history.md` 文末（每版一节：日期 / 用户令 / 导包点 / 当次新坑 / 定下的规矩），**规矩本身改本文**，历史文件只增不改。

## 十、速查（出过错的地方）

- 升版：锁文件两处与 README「当前版本」曾连漏三版——交给 `bump-version.mjs` + 它打印的散文清单；开线前的 `git grep` 旧版本号别省。
- 出包：裸版本号会按 `releases\5.0.N` + 错前缀出包；发布记录参不带 `.md` 找不到文件；重导覆写 PACKAGE-INFO，手写行要补回再重算 SHA。
- 验证：`clean-tree-verify` 自建旁车与面板清单（它有自己的硬编码清单，加自建面板要同步 `verify-all.mjs` 的 PANELS、`clean-tree-verify.mjs` 第 7 步、`check-panel-bundles.mjs` 的 DEFAULT_IDS、两份冒烟的 PLAN）；单测引用不入库的外部文件时要带缺席跳过。
- 提交：多批连发时 add 名单夹带邻批文件、`--soft HEAD~1` 退错笔——各出过一次，见第四节的纪律。
- 子代理回报不等于事实：发版途中收编的批次，每份回报用自己的夹具独立复核后再入库。
