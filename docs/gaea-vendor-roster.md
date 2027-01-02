# Gaea 附属程序名册（2027-01-02 立）

Gaea 自己的代码之外、运行时依赖的**一切外部件**都在这里：基座、市场插件、外部 MCP、本地推理引擎、模型、语音与 OCR、席位引擎、vendored 上游源、工具链、文档链随带件、手机端入口件。目的只有一个——**下次升级不用再从头摸索**。

- **机器名册**：`scripts/vendor-roster.json`（每件的落点、钉版位置、官方源、档位）。
- **一键体检**：`node scripts/vendor-roster.mjs` —— 现钉 vs 官方最新，落后即退出码 1。`--offline` 只列现钉；`--only dsh,gis-mcp` 看几件；`--json` 机器可读；`--md` 出表（贴进本文「现钉一览」）。GitHub 匿名 API 限额 60 次 / 小时，用尽时 GitHub 源的件显示「查不到」（不是事实），整点重置后重跑即可。
- 用户令「附属程序升级到官方最新版」时：先跑体检 → 按本文档位逐件处理 → 升完在「升级记录」加一行并把 JSON 的 `updated` 改掉。

## 一、档位口径

| 档 | 含义 | 处理 |
|---|---|---|
| **A** | 可直接升：有验证口径，至多一次宿主重启 | 按各类升法做，验完即收 |
| **B** | 需停机窗口或用户拍板：引擎 bench、真实流量验收、与在跑引擎内存互斥 | 量出差距、准备好并排件，等用户给窗口 |
| **C** | 有意钉死或不动 | 理由写在名册 `tierNote`；翻案要有新事实 |
| **N** | 随别的件走 / 外部服务 | 体检只记录，不处理 |

两条通用规矩：① 引擎默认不跑（`local-engine-stop-after-verify`），验证完就停；② 升级 = 换件 + 真实验证，**单测绿不算验完**，引擎类要 bench / 真实流量，文档链要真渲染。

## 二、各类升法

### 基座（`dsh`）
固定流程见 `.gaea/AGENTS.md`「基座升级」条与 `docs/gaea-v5-base-upgrade-rc2-2026-12-14.md`「预检方法」：
1. `node scripts/dsh-upgrade-precheck.mjs tarballs <现钉> <目标>` + `gate <目标>`（版本闸、逐文件比；豁免表按精确宿主版本登记）。
2. 改钉：根 `package.json` 两行 → `npm install --package-lock-only` 对齐锁 → `scripts/dsh-upgrade-precheck.mjs` 的 `PINNED_DSH` → `scripts/release/make-release.py` 的 `BASELINE`（tag + 克隆提交号）→ `plugins/dsh-wubi/package.json` 的 `dshTarget` → 三份文档锚点（`AGENTS.md` / `.gaea/AGENTS.md` / `README.md`）→ `deepseek-harness/` 克隆切同名 tag（克隆里 xlsx numfmt 修复的两处改动带着走）。
3. 官方 standard 预设有变时镜像对账主补丁（`check-patch-yaml.mjs` 会拿新版官方清单验收）；接口适配层（dsh-acp-agent / dsh-wubi continue-retry / gaea-desktop / gaea-pantheon）按上游 upgrade-guide 复核。
4. 独立 worktree 干净树验证（`clean-tree-verify.mjs`，从 HEAD 开；不做预演别加 `--keep`）→ 等窗口停机切主树，**顺序钉死（2027-01-02 实走）**：`host-maintenance.ps1 -HoldSet` → `restart-3094.ps1` 身份校验停 → **先删 `node_modules/.package-lock.json`** → 根 `npm install` 真装（`--package-lock-only` 对齐过锁之后不删隐藏锁，它会报 up to date in 1s 而不装）→ 核 `node_modules/@deepseek-ai/dsh/package.json` 版本 → 再贴 `apply-xlsx-numfmt-fix.mjs` + `apply-applypatch-fragment-hint.mjs`（真装会把补丁冲掉，顺序不能反）→ 真装后的根锁文件会翻十几个 `"peer": true` 标记（纯元数据）按本机现状入库 → profile `pnpm install` → **Go 源有改动时先重建三枚旁车 exe**（宿主停着文件才没被锁；漏了这步运行中的旁车会比盘上旧一代）→ `-HoldClear` → `start-v5-app.ps1` 重启 3094 → `setup-gaea-redteam.mjs` 红队岛同升 → verify-all。3095 隔离预演不是默认步（要手起宿主先问用户）。

### profile 插件（市场与社区件）
1. 改 `home/profiles/web/package.json` 钉版 → `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` **追加**新版（累积清单，不替换）→ `cd home/profiles/web && pnpm install --lockfile-only` 对齐锁（宿主在跑也安全）。
2. `check-patch-yaml.mjs` 钉着版本的（boot-suite、genui 等）同步改钉；负向自测 `check-patch-yaml-selfhost-neg.mjs` 里拿注释原文当切片锚的，注释改了锚要跟着改。
3. 停机窗口 `pnpm install`（真装）→ 冷重启 → 市场页 / 插件页 / 该件的真机路径。也可以走市场界面升（「装机清单=本机现状」入库），事后核锁文件一致。
4. codex-acp 升后加验 `node scripts/check-acp-seat-models.mjs` 与 Codex 席一次真实对话。

### 外部 MCP 与工具件
- **gis-mcp**：`scripts/install-gis-mcp.mjs` 改 PIN → 并排预建 `runtime/gis-mcp/.venv-<新版>`（`uv venv --python 3.12` + 清华源）→ 用新 venv 起 `plugins/gaea-proposal/gis/gaea-server.py` 做 stdio `tools/list` 清点（件数、新增、`create_web_map` 仍是适配桥版）→ 改 `scripts/build-patch-gis.mjs` 文案并重生成 GIS 块 → `check-patch-yaml.mjs` 的件数 / 版本钉 → `plugins/gaea-toolbox/client/mcp-copy.zh.ts` 补新工具中文说明 → `plugins/gaea-proposal/client/index.tsx` 的开关 tooltip 件数 → 停机窗口换名（`.venv` → `.venv-<旧版>.old`，`.venv-<新版>` → `.venv`）→ 跑安装脚本自检 → 宿主拉起后核工具面。适配桥替换 `create_web_map` 的三条理由（比例尺 / WKT abspath 污染 / 中文底图）每次升版复核是否仍成立。
- **sculta**：取 release 附带的 `sculta-windows-x86_64.sha256` → 改 `scripts/install-sculta.mjs`（版本 + 两张哈希表 + 许可注释）→ 主补丁三处 `mcp-sculta` 注释（其中一处由 `build-patch-gis.mjs` 再生）→ 停机窗口跑安装脚本（exe 被运行中的 MCP 子进程锁着）→ 重启后 `sculta.exe --version`。

### 本地推理引擎
- **llama.cpp**（档 B）：对话 8124 / 嵌入 8741 / 精排 8742 共用一个 exe，装机位 `C:/AI/gaea-OCR/uocr2-llama/bin/`（代码里的缺省路径不动）。官方 Windows Vulkan 包先并排放 `C:/AI/gaea-ENGINES/llama/<版本>/` → 新版 `--help` 逐条核现役旗面（`--reasoning` / `--reasoning-format` / `--spec-type draft-mtp` / `-cram` / `-ub`）→ 窗口里 bench（8125 独立口，只杀自己起的 PID；qwenox 在跑时内存装不下 qwen4 的 bench）：量具在 `work/tmp-llama-upgrade/`——`embed-compare.mjs`（向量 / 精排逐位对照，小模型不占内存可先跑）、`bench-v130.mjs`（对话档三轮交替）、`pp-warmup.mjs`（预填预热曲线；**提示必须互不重叠**——`--cache-reuse` 会按 256-token 块移位复用，轮转同一段文本量出来全是 4 个 token）→ 定谳换装：`bin` 换名 `bin-<旧版>-<构建号>` 留回退位、新包落 `bin`、删预置目录 → 生产路径起停 qwen35 / embed / rerank（`prod-llama-check.mjs` / `prod-embed-check.mjs`）。读数纪律：TG 认 256-token 整枪（三轮都紧才算真差）、PP 认稳态不看启动后头几枪。
- **Qwenox**（档 B）：`C:/AI/qwenox-src`（fork，gaea-fork 分支）合并上游 main → TheRock 工具链重编 → 换 2 exe + 3 DLL（旧件改名 `.bak` 原地留）→ 停机 bench 矩阵 → `qwenoxStart` → `route-probe` → **真实流量 reqstat 分段对照**（bench 贪心系统性高估）。重启时机由用户通知。
- **WHIRL**（档 B）：整目录换 → `modelcenter-call whirlStart` → `route-probe whirl` → `whirlStop`；约 40 GB，与 qwenox 不能同跑。
- **Breeze-TTS-2**（档 A）：官方 zip 并排放 `C:/AI/breeze-tts2/bin/breeze-tts-2-v<新版>-windows-x64-vulkan/` → 把旧目录的 `voices/` 整个复制过去（已保存声线在 exe 旁）→ `modelcenter-call breezeStatus` 认新版 → `breezeStart` → `/health`、`/v1/voices` 条数、`scripts/breeze-timing.mjs` → `host-smoke/breeze-proc.test.mjs` → `breezeStop`。
- **ComfyUI**（档 A，只在落后 release 时）：引擎停着时 git pull 到 release tag（standalone-env 不动）→ `comfyuiStart` → 绘梦一张图 → 停。

### 语音与 OCR
- **语音识别**：sherpa-onnx 与 SenseVoice 模型都由上游语音 bundle 钉死，随基座走（档 N）。
- **语音合成**：Breeze（见上）。
- **OCR 主链**（档 C）：llama.cpp 主线 + `unlimited-ocr2.patch` 自建构建（`C:/AI/gaea-OCR/uocr2-llama/bin-ocr-0.8.0-dev`），模型 `uocr2-Q8_0.gguf`；`sidecar/internal/docmd/ocr_uocr2.go` 钉着目录与文件名。主线没吸收 unlimited-ocr2，换运行时 = 重打补丁重编 + 全量 OCR 回归，不动。
- **RapidOCR 兜底腿**（档 C）：现装 `rapidocr-onnxruntime` 1.2.3。该发行名的终点 1.4.4（2025-01）钉 `python<3.13`，本机系统 Python 3.13 装不上——pip 视角可装的最高就是 1.2.3（2027-01-02 核实）。后继 `rapidocr` 2.x / 3.x 换了导入名与返回形状（对象），迁移要改 Go 侧探测（`sidecar/internal/officetools/ocrrapid.go` 现在探 `import rapidocr_onnxruntime`）并与系统 Python 里现装的 `opencv-python` 双装冲突——兜底腿收益小，有需要再迁。调用脚本已兼容两代返回形状；实弹门 `GAEA_OFFICE_LIVE=1 go test -run TestRunRapidOCR_LiveRealPackage`。

### 众神殿席位引擎与 vendored 件
- **Grok Build CLI**：自更新；升后 `check-acp-seat-models.mjs`（梯子关着时 Grok 席缺席是预期内的，不排查）。
- **@goodjin2/dsh-acp-agent**（档 B）：vendored + gaea 补丁；上游发版时下载新版，对照 `UPSTREAM.md` 逐条重贴补丁 → `host-smoke` pantheon 回归 → 版本号 `-gaea.N` 递增。

### 工具链 / 文档链 / 手机端
- Node 便携运行时、Go、Electron、uv、LibreOffice、系统 Python、poppler：系统级或只在有安全修复时升；LibreOffice 升版必过黄金件三份零漂移 + longdocs 全包活体。poppler 是 ZCode 自带件，不归 Gaea。
- Caddy 换 exe 后 `setup-mobile-direct.ps1` 就地 reload；acme.sh 升级换 `setup-mobile-cert.ps1` 的版本与两件 SHA256 并跑 `-Check`；natapp 闭源自更新，不动。

## 三、不动件与理由（翻案要新事实）

- Qwenox 上游 main 与 fork 合并点相同、WHIRL 与 ComfyUI 等于最新 release、bge 两件模型上游无更新无继任（阈值按现模型标定）、SenseVoice 模型上游 2024-07 后无更新、OCR 模型 Q8_0 与上游同尺寸——**已是最新**，无可升。
- sherpa-onnx-node：现钉 1.13.8 **落后**上游 npm（2.0.4），但它是上游语音 bundle 的依赖、版本由上游钉死——档 N，随基座走、不单独升；体检表里这行显示「落后」是预期内的（「已最新」与「不归我们升」是两回事）。
- 模型本体（Heretic v3 / 冠军版 / qwen35）不是「程序」，换权重 = 换模型；ht4r 重排格式已按真实流量判负。
- RapidOCR 兜底腿：发行名终点 1.4.4 钉 `python<3.13`、本机装不上（可装最高即现装 1.2.3），后继是换包迁移（见上），不迁。
- LibreOffice / poppler / 系统 Python：系统级件，收益小、渲染回归成本高。

## 四、现钉一览（快照）

> 以 `node scripts/vendor-roster.mjs` 的实时输出为准；下表是落册当天的快照。

快照生成：2027-01-02 14:30（主树切换后；`node scripts/vendor-roster.mjs --md` 原样输出）。

> 换装补记（15:00）：llama.cpp 已换装 v1.3.0——上表 `llama-cpp` 行的「1.2.0 / 落后」是换装前快照，现钉 1.3.0（`--only llama-cpp` 现钉读数 1.3.0）；出包时 GitHub 匿名限额未重置、整表未重生成，下次体检以实时输出为准。

| 件 | 现钉 | 最新 | 差距 | 档 |
| --- | --- | --- | --- | --- |
| dsh | 0.4.0-rc.2 | 0.4.0-rc.2 | 一致 | A |
| sherpa-onnx-node | 1.13.8 | 2.0.4 | 落后 | N |
| codex-acp | 2.18.0 | 2.18.0 | 一致 | A |
| dshmarket | 1.89.4 | 1.89.4 | 一致 | A |
| dsh-genui | 0.23.2 | 0.23.2 | 一致 | A |
| dsh-boot-suite | 2.16.22 | 2.16.22 | 一致 | A |
| dsh-bloom-theme | 0.37.0 | 0.37.0 | 一致 | A |
| dsh-context | 0.103.0 | 0.103.0 | 一致 | A |
| dsh-unlag | 1.17.25 | 1.17.25 | 一致 | A |
| dsh-better-sidebar | 0.37.0 | 0.37.0 | 一致 | A |
| dsh-video-preview | 0.1.5 | 0.1.5 | 一致 | A |
| dsh-xai-oauth | ^0.1.8 | 0.1.8 | 一致 | A |
| gis-mcp | 0.18.0 | 0.18.0 | 一致 | A |
| sculta | 0.6.0 | 0.6.0 | 一致 | A |
| llama-cpp | 1.2.0 | 1.3.0 | 落后 | B |
| qwenox | 0.1.9 08841ab | 0.1.9 | 一致 | B |
| whirl | 0.2.5.1 | 0.2.5.1 | 一致 | B |
| breeze-tts | 0.1.7 | 0.1.7 | 一致 | A |
| comfyui | 0.50.0 | 0.50.0 | 一致 | A |
| strata | C:/AI/gaea-ENGINES/strata（strata-windows-x64-hip.zip + pre-0 | 上游地址待补 | — | C |
| model-qwen4-heretic | C:/AI/models/qwen4-35b-a3b-gguf/Heretic-v3/（两分卷 36.2 GB + mm | 2026-12-11 | 见日期 | C |
| model-qwen4-champion | E:/AI/models/qwen4-35b-a3b-gguf/HauhauCS-Aggressive/（经 C:/AI | 权重仓以模型目录 README 为准 | — | C |
| model-qwen35 | C:/AI/models/qwen35-uncensored/（…MTP-r2-whirlfix2.gguf 26.8  | 权重仓以模型目录 README 为准 | — | C |
| model-bge | C:/AI/models/bge-m3/ 与 C:/AI/models/bge-reranker-v2-m3/（原件自  | 2024-06-24 | 见日期 | C |
| sensevoice-model | 2365baeacb507f821a0c8120fcee3d484dba7a07 | 2024-07-18 | 见日期 | N |
| uocr2-model | C:/AI/gaea-OCR/uocr2-llama/uocr2-Q8_0.gguf（3,134,027,072 B） | 2026-12-28 | 见日期 | C |
| uocr2-runtime | 0.8.0-dev (build 1, commit f7c01c5) | 跟主线无意义（补丁针对 b11980） | — | C |
| rapidocr | 1.2.3 | PyPI 1.4.4 要 python<3.13，本机装不上；pip 视角可装最高 1.2.3 | — | C |
| herdsman-ocr | 外部服务，无本机版本 | 取决于 Herdsman 服务端 | — | N |
| grok-cli | 1.0.122 | 上游仓匿名 API 404，随其自更新 | — | A |
| acp-agent | 0.3.2-gaea.2 | 0.3.2 | 一致 | B |
| node-portable | 24.24.0 | 24.24.0 | 一致 | C |
| go | 1.26.5 | 1.27.5 | 落后 | C |
| electron | 44.11.5 | 45.8.3 | 落后 | C |
| uv | 0.11.31 | 0.14.0 | 落后 | C |
| libreoffice | 26.2.7.1 | 看 libreoffice.org 下载页（不发 GitHub Releases） | — | C |
| python-system | 3.13.14 | 看 python.org；只跟补丁版 | — | C |
| poppler | 26.10.0 | 随 ZCode | — | C |
| caddy | 2.11.9 | 2.11.9 | 一致 | A |
| acme-sh | 3.1.8 | 3.1.8 | 一致 | A |
| natapp | home/mobile/natapp/natapp.exe（闭源） | 闭源，自更新 | — | C |

## 五、升级记录（只增不改）

- **2027-01-02**：基座 0.4.0-rc.1 → **0.4.0-rc.2**（小步版：74 包里 64 个只差版本号、官方 standard 预设逐字节一致、存储零迁移、版本闸零豁免；dsh-visio 死豁免键摘除；dsh-wubi 2.5.3）；codex-acp 2.17.0 → **2.18.0**；dshmarket 1.89.3 → **1.89.4**；gis-mcp 0.17.0 → **0.18.0**（工具面 90 → 103，`[geostatistics]` 随装）；sculta 0.5.1 → **0.6.0**（许可改 MIT）；Breeze-TTS-2.cpp v0.1.6 → **v0.1.7**。RapidOCR 兜底腿核实发行名终点 1.4.4 钉 `python<3.13`、本机 3.13 装不上（可装最高即现装 1.2.3）、不升，调用脚本改为兼容后继 `rapidocr` 的对象返回形状（1.2.3 真跑 + rapidocr 3.10.1 隔离实测）。llama.cpp b13598 → **v1.3.0（b13865）已换装**：29 项旗面全在；向量 / 精排新旧**逐位一致**（余弦差 0、精排分差 0、暖态延迟持平）→ 记忆检索阈值不动；qwen4 档三轮交替 bench——生成 67.7 对 63.5 tok/s（+6.6%，三轮都紧）、代码生成 +15%、首块 4066 对 4256ms；预填稳态持平到略快（互不重叠提示的后两段 +8%），**启动后头几枪预填慢 9%～27%（预热期）**；功能面（思考开关 / 视觉 / MTP）全对。换装 = `bin` 换名 `bin-1.2.0-b13598` 留回退位、新包落 `bin`、预置目录删；生产路径 qwen35 / embed / rerank 起停验证通过；`gaea-modelcenter` 1.8.1（注释随改）。体检快照另见 uv 0.11.31 → 0.14.0（档 C，系统工具链，记一句不升）；sherpa-onnx-node 1.13.8 落后上游 npm 2.0.4 属档 N 预期内（随上游语音 bundle 钉）。名册与体检脚本本日立。方案与过程：`docs/gaea-upgrade-batch-2027-01-02-plan.md`、`.gaea/progress.md` 同日节。

## 六、维护规矩

- 新接一件外部程序（新插件、新 MCP、新引擎、新工具链件）：**同一批**加进 `scripts/vendor-roster.json`（id、category、name、purpose、tier + tierNote、detect、latest、pins、upgrade），并在本文对应小节补一句升法。
- 升完任何一件：本文「升级记录」加一行（日期、旧 → 新、一句话变更与验证口径），JSON 的 `updated` 改日期。
- 体检报落后：A 档照升法做；B 档量差距、备好并排件后报用户定窗口；C / N 档记一句即可。
- `detect` 读不到现钉 = 名册写错或件被挪了，先改名册再谈升级。
