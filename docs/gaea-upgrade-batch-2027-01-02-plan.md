# Gaea 附属程序升级批方案（2027-01-02）

用户令「继续优化完善，迭代 gaea，先把附属程序升级到官方最新版，记得使用子代理」+ 追问「各类引擎呢？语音模型和 OCR 呢」。
分工：编排会话（GLM-5.4）做盘点分诊、钉版与补丁类改动、关键审查、提交、重启与活体验收；GLM-5.3-Flash 子代理做编码、测试、预建与只读检索。

## 一、盘点结论（2027-01-02 实查，证据见各节）

| 件 | 现钉 | 官方最新 | 判定 |
|---|---|---|---|
| DSH 基座 `@deepseek-ai/dsh` | 0.4.0-rc.1（2026-12-26） | **0.4.0-rc.2**（2026-12-29，npm `latest`） | 升（档 A） |
| `@agentclientprotocol/codex-acp` | 2.17.0 | 2.18.0（12-24） | 升（档 A） |
| `dshmarket` | 1.89.3 | 1.89.4（12-31） | 升（档 A） |
| 其余 10 件 profile 插件 | — | 已最新 | 不动 |
| gis-mcp（PyPI） | 0.17.0 | 0.18.0（12-31） | 升（档 A） |
| sculta | 0.5.1 | 0.6.0（12-28，改 MIT） | 升（档 A） |
| Breeze-TTS-2.cpp | v0.1.6 | v0.1.7（11-08） | 升（档 A） |
| RapidOCR（OCR 兜底腿，`rapidocr-onnxruntime`） | 1.2.3（本机 Python 3.13 可装的最高版） | 1.4.4（发行名终点，钉 `python<3.13`，本机装不上）；后继 = 换名的 `rapidocr` 3.10.1 | 不迁（档 C）：换导入名要改 Go 探测、与系统 opencv 双装冲突；调用脚本兼容两代形状 |
| llama.cpp（对话 8124 + 嵌入 8741 + 精排 8742 共用 exe） | b13598（1.2.0-dev） | v1.3.0（12-31，+299 commits） | **需窗口**（档 B）：A/B 旗面要停 qwenox 腾内存 |
| Qwenox 引擎 | 0.1.9 / fork 08841ab | 上游 main = 8c07c72（已合并） | 已最新，不动 |
| WHIRL | 0.2.5.1 | 0.2.5.1 | 已最新，不动 |
| ComfyUI | 0.50.0 | 0.50.0（=最新 release） | 不动 |
| bge-m3 / bge-reranker-v2-m3 | 2024 原件 | 上游无更新、无继任 | 不动（阈值按现模型标定） |
| STT：sherpa-onnx 1.13.8 + SenseVoice（钉 revision） | 1.13.8 | 上游 npm 最新 2.0.4；模型 2024-07 后无更新 | 运行时由上游语音 bundle 钉死（档 N，随基座走、不单独升；初稿误记「已最新」，对名册体检行时勘正）；模型已最新，不动 |
| OCR 主链：llama.cpp f7c01c5 + 补丁，uocr2 Q8_0 | 有意钉死 | 模型 Q8_0 与上游同尺寸；主线无 unlimited-ocr2 支持 | 不动 |
| LibreOffice 26.2.7.1 / poppler 26.10 / Python 3.13.14 | 系统级件 | 26.8.4 / 26.12 / 3.13.18 | 不动（档 C）：不在仓库钉版内、收益小、渲染回归成本高；poppler 是 ZCode 自带件 |

## 二、基座 rc.1 → rc.2 的事实（预检，只读）

- `dsh-upgrade-precheck tarballs 0.4.0-rc.1 0.4.0-rc.2`：74 包——逐字节一致 1、仅 package.json 变 64、内容有变 4（`dsh`〔只多 upgrade-guide 两篇〕、`dsh-client-ui-chat`、`dsh-client-ui-settings-general`、`dsh-client-ui-sidebar`）。5 个下载失败包是 0.3.0 线退役件，预期噪音。
- `gate 0.4.0-rc.2`：web 29 件 + redteam dsh-wubi 全 OK，退出码 0，**零豁免需求**。
- 官方 standard 预设（`dsh-web-app/presets/standard.patch.yml`）两版逐字节一致 → 主补丁镜像不动。
- 存储：`dsh-session-persistence-sqlite` / `dsh-session-store` 两版只差版本钉号，无 schema / 迁移 → 不需要像 rc.1 那样备份迁移。
- 上游唯一正式变更说明：POSIX 新建文本文件权限 0600 → 0644（Windows 无感）。
- 客户端三包 diff 审读结论：侧栏标题栏样式从 `:global([data-windows-titlebar])` 改挂根元素类 `.windowsTitlebar`（触发信号不变，仍读 `document.documentElement` 的属性）；撤掉的 `--dsh-windows-menu-start` 全局规则 Gaea 零消费；chat 包是 turn-tail 分支可用性的内部整理，槽位名不变；settings-general 源码零差异。

## 三、档 A 分步（每步验收）

### 步骤 1 开线
`git switch -c V5.0.24 main`。工作树里的 `home/profiles/web/cordis.patch.yml` 外来漂移（proposal-gis 描述被配置写入器折行）由步骤 4 重生成抚平。

### 步骤 2 钉版与文案（编排会话）
- 根 `package.json`：`@deepseek-ai/dsh` / `@deepseek-ai/dsh-atomic-write` → `0.4.0-rc.2`；`redteam/host/package.json` 同两行。
- `home/profiles/web/package.json`：codex-acp `2.18.0`、dshmarket `1.89.4`；`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 追加两版。
- `home/profiles/web/compatibility.json` → `{}`（dsh-visio 已随 V5.0.21 撤下，豁免是死键；rc.2 零豁免需求）。
- `scripts/dsh-upgrade-precheck.mjs` `PINNED_DSH`；`scripts/release/make-release.py` `BASELINE`（tag + harness 克隆 commit）；`plugins/dsh-wubi/package.json` 的 `dshTarget` 与描述。
- `scripts/check-patch-yaml.mjs` 的 rc.1 升级钉注释保留原文（「DSH 0.4.0-rc.1 升级钉的两类」是历史事实，rc.2 没新增钉类）；负向自测的切片锚因此不动。
- 文档锚点：`AGENTS.md`、`.gaea/AGENTS.md`、`README.md` 的基座口径。
- 验收：`node scripts/check-patch-yaml.mjs` 绿；`node scripts/dsh-upgrade-precheck.mjs gate` 绿。

### 步骤 3 外部件（Flash 子代理，按包并行）
- **C1 RapidOCR 兜底腿**（`sidecar/internal/officetools/ocrrapid.go`）：`rapidOCRScript` 兼容两代返回形状（1.2.x 元组 / 后继 `rapidocr` 的对象），真解释器对 1.2.3 真跑、对 rapidocr 3.10.1 隔离实测（`pip --target` 临时目录，系统 site-packages 零改动）；回归带负向对照；系统 Python 不动（发行名止于 1.2.3）。
- **C2 GIS 预建**：`runtime/gis-mcp/.venv-0.18.0` 并排预建（`gis-mcp[visualize,geostatistics]==0.18.0` + matplotlib），适配桥可导入、工具面清点（预期 90 → 103）、克里金两件可用；`scripts/install-gis-mcp.mjs` 改 PIN、注释、自检阈值。
- **C3 GIS 中文展示层**：`plugins/gaea-toolbox/client/mcp-copy.zh.ts` 补 13 件新工具的中文说明（照 C2 清点结果）。
- **C4 Breeze v0.1.7**：并排安装 + 声线目录随迁 + 托管链起停验收（已派）。
- **sculta 0.6.0**（编排会话）：`scripts/install-sculta.mjs` 改版本、哈希、许可注释；补丁两处 `mcp-sculta` 注释随改；exe 部署在停机窗口（运行中的 MCP 子进程锁着文件）。
- **GIS 预设文案**（编排会话）：`scripts/build-patch-gis.mjs` 的「0.17.0 / 90 件 / 87 件」按 C2 实数重写并补新增工具组一句 → 重生成主补丁 GIS 块。

### 步骤 4 提交 → 干净树验证
精确暂存本批文件后提交；`node scripts/clean-tree-verify.mjs --keep` 十步（worktree 重装 rc.2、profile pnpm install、重建、静态检查、冒烟、3095 探活）。红了在主树改、再提交、重跑。

### 步骤 5 3095 隔离预演
在 `--keep` 留下的 worktree 起 3095（独立数据家）：桌面壳标题栏模式的左列展开 / 收起、聊天 turn-tail、GIS 开关与工具面、各预设新会话绑定模型。

### 步骤 6 主树切换（停机窗口，等无活跃会话）
1. `qwenoxStop`（托管链）→ `restart-3094.ps1` 身份校验停法 → `scripts/host-maintenance.ps1 -HoldSet`。
2. 根 `npm install`（rc.2）→ profile `pnpm install` → `node scripts/install-sculta.mjs` → GIS venv 换名（`.venv` → `.venv-0.17.0.old`，`.venv-0.18.0` → `.venv`）→ `deepseek-harness` 克隆切 `dsh-v0.4.0-rc.2` + `scripts/apply-xlsx-numfmt-fix.mjs` → `scripts/setup-gaea-redteam.mjs`（红队岛同升）。
3. `-HoldClear` → `scripts/start-v5-app.ps1 -NoOpen` → `qwenoxStart`。
4. 验收：开机日志零 error / warn、三旁车 ready、`verify-all`（`acp-seat-models` 在梯子关着时红是预期内的，其后三步单跑）、活体：宿主版本 rc.2、GIS 工具面 103、sculta `--version` 0.6.0、市场页两插件新版、桌面壳左列两态、codex 席 `check-acp-seat-models`、朗读链。

### 步骤 7 记录
`.gaea/progress.md` 本批节、`AGENTS.md` 交接、记忆（基座钉版与升基座口径、本批定谳）。

## 四、档 B（llama.cpp v1.3.0，等窗口）
三处共用一个 exe；v1.3.0 动了 server API（disk-cache / 统一 KV 抢占）与 BPE 预分词器，现役旗面 `--reasoning / --reasoning-format / --spec-type draft-mtp / -cram / -ub` 要对新版 `--help` 逐条复核；A/B 要停 qwenox 腾内存（qwenox 36GB + qwen4 51GB > 63.6GB）。本批只做：下载官方 Windows Vulkan 包并排放到 `C:\AI\gaea-ENGINES\llama\<版本>\`、旗面对照表；换装（`GAEA_LLAMA_BIN`）与 bench 等用户给窗口。

## 五、回退
- 基座：钉回 rc.1 重装（存储零迁移，无备份依赖）。
- 插件：`package.json` 钉回 + `pnpm install`。
- gis-mcp：venv 换名改回。sculta：脚本钉回 0.5.1 重跑。Breeze：删 v0.1.7 目录（托管件回落 v0.1.6）。
- RapidOCR：没换包；脚本兼容两代，`git revert` 即回。
