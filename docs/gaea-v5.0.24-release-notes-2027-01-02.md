# Gaea V5.0.24 发布记录（2027-01-02）

> 自 V5.0.23 导包点 `5557c1f` 起 **10 笔**收口发版（含升版与本文档批；提交构成见 zip 档案注释与 PACKAGE-INFO）。主线=**附属程序升级批**（用户令「继续优化完善，迭代 gaea，先把附属程序升级到官方最新版，记得使用子代理」）：DSH 基座 0.4.0-rc.1 → rc.2、市场两件升版、gis-mcp 0.18.0（工具面 90 → 103）、sculta 0.6.0（MIT）、Breeze-TTS-2 v0.1.7、llama.cpp v1.3.0 换装、RapidOCR 兜底腿两代 API 兼容，以及**附属程序名册**（机器名册 + 一键体检 + 人读版，用户令「把这里附属程序做成名册，方便后续更新」）。同版收进仓库清理（旧版本分支 25 条、空台账、图标中间件）与发版流程两条新规矩。分工：GLM-5.3-Flash 子代理做只读检索与编码，GLM-5.4 审 diff、定取舍、亲自 bench。

## 一、基座 DSH 0.4.0-rc.1 → 0.4.0-rc.2（`09ac3a7`）

- 小步版：74 包里 64 个仅版本号、1 个逐字节一致、4 个内容有变——`dsh` 只多两篇 upgrade-guide；`dsh-client-ui-chat` 是 turn-tail 内部整理、槽位名不变；`dsh-client-ui-settings-general` 源码零差异；`dsh-client-ui-sidebar` 的标题栏样式从 `:global([data-windows-titlebar])` 改挂根元素类、触发信号不变（撤掉的 `--dsh-windows-menu-start` 全局规则 Gaea 零消费）。客户端三包 diff 逐文件亲审。
- 官方 standard 预设逐字节一致（主补丁镜像不动）；存储两包零 schema 迁移；版本闸 web 29 件 + redteam 全 OK、**零豁免**（dsh-visio 死豁免键摘除，`compatibility.json` → `{}`）；上游唯一正式变更 = POSIX 新建文本文件 0600 → 0644（Windows 无感）。
- 随改：`dsh-upgrade-precheck.mjs` 的 `PINNED_DSH`、`make-release.py` 的 `BASELINE`、dsh-wubi 2.5.3（`dshTarget`）、三份文档锚点；harness 参照克隆切 `dsh-v0.4.0-rc.2`（29eacede0）。
- 桌面壳左列两态（rc.2 改了官方侧栏标题栏样式的挂法）：探针壳标题栏模式实拍——展开 / 收起 / 再展开正常，左缘真指针悬停导轨弹入；正式壳未碰。

## 二、市场插件与外部 MCP（`09ac3a7` / `1faa72c`）

- codex-acp 2.17.0 → **2.18.0**、dshmarket 1.89.3 → **1.89.4**（`minimumReleaseAgeExclude` 追加新版）；ACP initialize 握手通，`check-acp-seat-models` OK。
- gis-mcp 0.17.0 → **0.18.0**：工具面 90 → **103**（地形 6 / 地统计 4 / 栅格 2 / 矢量 1，消失 0，共有 90 件描述零变化）；`create_web_map` 上游未动，适配桥三条理由仍成立；scipy 转核心依赖（钉 <1.14），克里金两件要 `[geostatistics]`（pykrige 随装、功能烟测过）。GIS 预设文案按实数重生成、守门钉「全量 103 件 / gis-mcp 0.18.0」与两组新工具、工具箱中文说明补 13 件（GIS 表 90 → 103 键）、方案 GIS 开关 tooltip 103 件。**`tools/list` 的 description 被上游 `descriptions.py` 目录文案覆写**——适配桥 docstring 不出现在工具面，模型靠 persona 文案知道高德底图与比例尺。
- sculta 0.5.1 → **0.6.0**（许可改 MIT）：安装脚本换版本与官方验签哈希（cli / server 两张 zip），主补丁三处注释随改。
- Breeze-TTS-2.cpp v0.1.6 → **v0.1.7**（装机位，仓库零改动）：官方 zip 并排部署、36 条声线随迁，v0.1.6 留作回退；首帧 390–529ms / RTF 0.80–0.82 与 v0.1.6 同档，breeze-proc 冒烟 31 项过。

## 三、llama.cpp b13598 → v1.3.0（构建 b13865）（`1220d4b`；装机位换件，代码零行为改动）

- **bench 结论**（qwen4 档三轮反向交替、8125 独立口只杀自己起的 PID）：生成 67.7 对 63.5 tok/s（+6.6%，三轮都紧）、代码生成 67.9 对 58.8（+15%）、首块 4066 对 4256ms；预填稳态持平到略快（互不重叠提示的后两段 +8%），**启动后头几枪预填慢 9%～27%（预热期）**；思考开关（`--reasoning auto` 默认纯 text、显式开进 `reasoning_content`）、视觉链路、MTP 全对。
- **向量 / 精排新旧逐位一致**：bge-m3 余弦矩阵差 0、bge-reranker 分差 0、排序相同，暖态延迟持平（向量 55ms / 精排 40ms）——记忆检索 2026-12-16 标定的阈值不动。
- 换装法：装机位 `C:\AI\gaea-OCR\uocr2-llama\bin` 换名 `bin-1.2.0-b13598` 留回退位、官方 Vulkan 包落 `bin`、预置目录删；对话 8124 / 向量 8741 / 精排 8742 三引擎共用这一个 exe，代码里的缺省路径不动。生产路径 qwen35 / embed / rerank 经模型中心起停验证通过，引擎验完即停。`gaea-modelcenter` 1.8.1（头注释随改）。
- 量具教训（已进名册升法）：预填预热曲线的提示必须互不重叠——`--cache-reuse` 按 256-token 块移位复用，轮转同一段文本量出来后五枪只算了 4 个 token；TG 认 256-token 整枪、三轮都紧才算真差，PP 认稳态不看启动后头几枪。

## 四、RapidOCR 兜底腿两代 API 兼容（`ea55552`）

- 两路子代理说法打架，PyPI JSON 直查裁决：`rapidocr-onnxruntime` 发行名终点 1.4.4 **存在**但钉 `python<3.13`，本机系统 Python 3.13.14 装不上（pip 视角可装最高 = 现装 1.2.3）→ 不升包；后继 `rapidocr` 2.x / 3.x 换导入名与返回形状，迁移要改 Go 侧探测且与现装 opencv-python 双装冲突 → 不迁（名册档 C）。
- 调用脚本改为兼容两代返回形状（对象代 / `[box, text, score]` 元组代；1.2.3 真跑 + rapidocr 3.10.1 `pip --target` 隔离实测，系统 site-packages 零改动）；8 条替身用例 + 实弹门 `GAEA_OFFICE_LIVE=1 go test -run TestRunRapidOCR_LiveRealPackage`。
- **三旁车现在跑的仍是 12:07 映像**（14:03 重启时盘上就是它，早于本提交）：对现装 1.2.3 两版代码同口径，下次冷重启换上。

## 五、附属程序名册（`39ae887`，用户令「把这里附属程序做成名册，方便后续更新」）

- `scripts/vendor-roster.json`（41 件 11 类：落点、钉版位置、官方源、档位、一句话升法）+ `scripts/vendor-roster.mjs`（一键体检：现钉 vs 官方最新，`--offline / --only / --json / --md`，A / B 档落后即退出码 1）+ `docs/gaea-vendor-roster.md`（档位口径 / 各类升法 / 不动件理由 / 快照 / 升级记录只增不改 / 维护规矩）。用户令「附属程序升级到官方最新版」从此 = 先跑体检 → 按档位逐件处理 → 升完回写记录；新接外部件同批入册。
- **「已最新」与「不归我们升」分开写**：sherpa-onnx-node 现钉 1.13.8 落后上游 npm（2.0.4），但它是上游语音 bundle 的依赖、版本由上游钉死（档 N）——初稿把它记进「已最新」，对体检表的「差距」列时勘正（五处文字）。
- 体检快照：A 档全部一致；B 档 llama.cpp 换装后一致；C 档 go / electron / uv 落后记档不升。GitHub 匿名 API 限额 60 次 / 小时（代理出口共享更易用尽），用尽时 GitHub 源显示「查不到」、整点重置后重跑。

## 六、主树切换与验证

- **停机 14:01:48 → 14:03:24（约 1 分 36 秒；用户令「可以了」）**：qwenoxStop → 维护锁 → `restart-3094.ps1` 身份校验停 → 根 npm install → 两枚安装树补丁重贴 → profile pnpm → sculta 部署 → GIS venv 换名 → 起宿主 → qwenoxStart → 红队岛同升。验收：只一份 launch 日志、零 error / warn、GIS stdio 活体 103 件、codex-acp 握手通、`check-acp-seat-models` OK、页面 303。
- **停机序列四条坑钉进名册与记忆**：`--package-lock-only` 之后真装先删 `node_modules/.package-lock.json`（否则 npm 信隐藏锁、报 up to date in 1s 不装）；两枚安装树补丁在**真装之后**贴（真装会冲掉）；真装后根锁文件翻 17 个 `"peer": true` 标记（纯元数据）按本机现状入库（`da21cc6`）；Go 源有改动时停宿主后先重建三枚旁车 exe（本批漏了，留下上面的旁车欠账）。
- **验证（升版 `5b4284c` 后）**：主树 `verify-all` **42 步全绿**（256 秒，含 `acp-seat-models`——梯子开着）；干净树 `clean-tree-verify` **ALL GREEN 10/10**（15:07–15:15，含 3095 boot 探活，现场自清零残留）。升版前：切换后全量 verify-all 42 步全绿；换装 llama.cpp 后 `llama-proc` / `embed-proc` 冒烟 30 / 108 项过。全链约 4 分钟 / 6 分钟均为常态。
- 版本守门 `--strict` 0 红贯穿全程。

## 七、仓库清理与流程规矩（`da21cc6` / `1220d4b`）

- 本地旧版本分支 25 条（`V5.0.1`～`V5.0.22` + 三条 `selfevo/*`）全部已并入主线，`git branch -d` 删；本地只留 `main`、`V5.0.23`、`V5.0.24`。仓库根空台账模板 `项目文件台账.md`（12-30 测试会话播种）与 `gaea-desktop/assets/*.rgba`（12-31 图标管线中间件，代码零引用）删除；旧 GIS venv 回退位 `runtime/gis-mcp/.venv-0.17.0.old`（799 MB）在发版验证通过后删除。工作树首次完全干净。
- 发版流程文档补两条：发版收口后本地只留 `main` 与在施版本分支；本地件不入库也不常驻 `git status`（看清是空壳 / 可再生的当场删）。探针脚本 `desktop-shell-probe.mjs` 补 `hover` 命令（纯 mouseMoved，验悬浮导轨悬停弹入）。
- progress 里被吞的「12:17 冷重启」节标题恢复（上一记录批插入顶节时标题级替换连吞节标题的老毛病）。

## 八、随包配置现状（本机现状入库）

- 装机清单同上一版口径：`home/profiles/web/{package.json,cordis.patch.yml,pnpm-lock.yaml,pnpm-workspace.yaml,compatibility.json}` + `home/cordis.patch.yml`，不含密钥。本批升的 codex-acp 2.18.0 / dshmarket 1.89.4 已在清单里，`compatibility.json` 为 `{}`。
- 根锁文件含真装后的 `peer` 标记（`da21cc6`）；`@deepseek-ai/dsh` 钉 0.4.0-rc.2。
- 3094 现状：2027-01-02 14:03 冷重启后在跑基座 rc.2 + 市场两件 + gis-mcp 0.18.0 + sculta 0.6.0；升版提交在重启之后——**ACP clientInfo 要等下一次冷重启才报 5.0.24**。

## 九、待用户

- **下次冷重启 3094 时自动换上**：三旁车换含 RapidOCR 兼容的新 exe、ACP clientInfo 报 5.0.24、清三份 `.exe~`（被运行中的旁车持有）。三件都不为此单独重启。
- qwenox 此刻停着（llama.cpp bench 之前已是停止态，未代为启动）；要用在模型中心点启动。
- llama.cpp 新版启动后头几枪预填偏慢是预热期，不是故障；回退 = `C:\AI\gaea-OCR\uocr2-llama\bin` 与 `bin-1.2.0-b13598` 换名。
- 桌面壳左列两态探针壳已实拍无异常，正式壳顺眼看一下即可。
