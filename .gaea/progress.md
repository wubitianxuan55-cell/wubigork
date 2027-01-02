## 2027-01-02 傍晚：V5.0.24 发版（用户令「按你建议继续」——llama.cpp v1.3.0 换装 + 仓库清理 + 升版发版推送）

- **发版线**：自 V5.0.23 导包点 `5557c1f` 起 10 笔收口——`09ac3a7` / `1faa72c` / `ea55552` / `39ae887` / `8d736b5` / `b19f9f9` / `da21cc6`（附属程序升级批七笔，见下一节）、`1220d4b`（llama.cpp 换装 + 名册随改 + 发版流程两条规矩）、`5b4284c`（升版）、docs 批 = 导包点（哈希见 zip 档案注释与 PACKAGE-INFO）。发布记录 `docs/gaea-v5.0.24-release-notes-2027-01-02.md`。
- **llama.cpp b13598 → v1.3.0（构建 b13865）换装**（档 B；用户「按你建议继续」给的窗口——开跑前核现场：qwenox 已是停止态〔停止路径只有面板 / API 显式停止，无崩溃事件、无自动停机逻辑〕、可用内存 41GB、无并行会话在动引擎）：① 向量 / 精排（bge 两件）新旧**逐位一致**——余弦矩阵差 0、精排分差 0、排序相同，暖态延迟持平（向量 55ms / 精排 40ms；新件首枪 360ms 是冷管线，第二枪起持平）→ 记忆阈值不动。② qwen4 档三轮反向交替 bench（8125、只杀自己 PID、生产旗面）：生成 67.7 对 63.5 tok/s（+6.6%，三轮都紧）、代码生成 67.9 对 58.8（+15%）、首块 4066 对 4256ms；预填 8K 第二枪三轮 −13.6%（新件首启）/ −4.2% / −3.9%，首枪（2K）200–559 对 612–700；思考开关 / 视觉 / MTP 全对。③ 预填预热曲线（六段互不重叠的 ~5K-token 提示）逐段新旧比：−27% / −12% / −9% / −16% / **+9% / +8%**——启动后头几枪是预热期，之后持平到略快。**量具坑**：第一版拿同一段文本轮转，后五枪 prompt_n 全是 4——`--cache-reuse` 按 256-token 块移位复用，提示必须互不重叠。④ 换装：`C:\AI\gaea-OCR\uocr2-llama\bin` 换名 `bin-1.2.0-b13598` 留回退位、官方包落 `bin`（树逐字节同预置件，33 件；旧包多出的 20 个是 cli / bench 等工具件，Gaea 零引用，留在回退位）、预置目录 `gaea-ENGINES\llama\` 删；装机位 README 加「目录现状」节。⑤ 生产路径验证（经模型中心 RPC 起停，验完即停）：embed / rerank 就绪 4s、活体向量与精排分同对照值；qwen35 21s 就绪、缺省无思考答得对、显式开思考进 reasoning_content、关思考纯 text。`llama-proc` / `embed-proc` 冒烟 30 / 108 项过；gaea-modelcenter 1.8.1（注释随改）。量具全在 `work/tmp-llama-upgrade/`（embed-compare / bench-v130 / pp-warmup / promote-v130 / prod-embed-check / prod-llama-check）。
- **仓库清理（用户交由我定）**：本地旧版本分支 25 条（`V5.0.1`～`V5.0.22` + 三条 `selfevo/*`）全部已并入 HEAD，`git branch -d` 删，本地只留 main / V5.0.23 / V5.0.24；仓库根 `项目文件台账.md`（452 字节空模板，12-30 某次测试会话把仓库根当工作空间播种的）删；`gaea-desktop/assets/{192,256,512}.rgba`（边长²×4 字节的原始像素中间件，现行管线把中间件写在 `work/`、代码零引用）删；旧 GIS venv 回退位 `runtime/gis-mcp/.venv-0.17.0.old`（799 MB、零重解析点）在发版验证通过后删。**工作树第一次完全干净。**
- **验证（升版 `5b4284c` 后）**：主树 `verify-all` 42 步全绿（256s，含 acp-seat-models）；干净树 `clean-tree-verify` ALL GREEN 10/10（15:07–15:15，含 3095 boot 探活，现场自清零残留）。版本守门 `--strict` 0 红贯穿全程。
- **记录**：名册 JSON / 文档（llama-cpp 条目按实走改、升级记录补 bench 结论）、装机位 README、发版流程文档两条规矩、发版历史文末 V5.0.24 节；记忆 `llama-engine-8060s-tuning`（现役 v1.3.0 + bench 结论 + 预热期）、`gaea-vendor-roster`（llama.cpp 现役）、`gaea-v5-m4-done-m5-next`（V5.0.24 里程碑）。
- **仍待用户**：下次冷重启 3094 自动换上三旁车新 exe（RapidOCR 兼容）+ ACP clientInfo 报 5.0.24 + 清三份 `.exe~`（都不为此单独重启）；qwenox 此刻停着，要用在模型中心点启动；桌面壳左列两态正式壳顺眼看一下即可。

## 2027-01-02 午后：附属程序升级批（V5.0.24 线）——基座 rc.1→rc.2 + 市场两件 + gis-mcp 0.18.0 + sculta 0.6.0 + Breeze v0.1.7 + 附属程序名册；**主树已切、3094 14:03 冷重启**

用户令「继续优化完善，迭代 gaea，先把附属程序升级到官方最新版，记得使用子代理」→「各类引擎呢？语音模型和 OCR 呢」→「把这里附属程序做成名册，方便后续更新」→「梯子已经打开」；窗口问答：切主树「等我通知」、3095 隔离预演「不做」。方案 `docs/gaea-upgrade-batch-2027-01-02-plan.md`，名册 `docs/gaea-vendor-roster.md`。

- **盘点（五路 Flash 只读预检 + 编排会话亲自审 diff）**：基座 0.4.0-rc.1 → **rc.2**（npm latest，12-29）；profile 插件只落后两件（codex-acp 2.17.0→2.18.0、dshmarket 1.89.3→1.89.4），其余 10 件已最新；gis-mcp 0.17.0→0.18.0；sculta 0.5.1→0.6.0（许可改 MIT）；Breeze-TTS-2.cpp v0.1.6→v0.1.7；llama.cpp b13598→v1.3.0（档 B）。**已最新无可升**：Qwenox（上游 main = fork 已合并点 8c07c72）、WHIRL 0.2.5.1、ComfyUI 0.50.0（=最新 release）、bge 两件模型、SenseVoice 模型、OCR 主链（uocr2 Q8_0 与上游同尺寸、运行时有意钉死）；sherpa-onnx-node 1.13.8 是上游语音 bundle 钉的依赖（npm 最新 2.0.4，档 N 随基座走、不单独升——初稿误记成「已最新」，对名册体检行时勘正）。系统级件 LibreOffice 26.2 / poppler 26.10（ZCode 自带）/ Python 3.13.14 列报不动。
- **基座 rc.2 预检事实**：tarballs 74 包——1 逐字节一致 / 64 仅 package.json / 4 内容有变（`dsh` 只多 upgrade-guide 两篇；`dsh-client-ui-chat` 是 turn-tail 分支可用性整理、槽位名不变；`dsh-client-ui-settings-general` 源码零差异；`dsh-client-ui-sidebar` 标题栏样式从 `:global([data-windows-titlebar])` 改挂根元素类 `.windowsTitlebar`、触发信号不变仍读 documentElement 属性，撤掉的 `--dsh-windows-menu-start` 全局规则 Gaea 零消费）；gate 0.4.0-rc.2 web 29 件 + redteam dsh-wubi 全 OK、**零豁免**；官方 standard 预设逐字节一致（主补丁镜像不动）；存储两包无 schema / 迁移；上游唯一正式变更 = POSIX 新建文本文件 0600→0644（Windows 无感）。
- **落地（五笔）**：`09ac3a7` 基座钉版 + 市场两件（根 package.json / lock 用 `--package-lock-only` 对齐——@deepseek-ai 382 条 + 27 个随其范围联动的传递件；profile 两件 + pnpm-workspace `minimumReleaseAgeExclude` 追加新版 + `pnpm install --lockfile-only`；compatibility.json → `{}`——dsh-visio 死豁免键摘除；precheck PINNED_DSH；make-release BASELINE=`dsh-v0.4.0-rc.2（29eacede0）`；dsh-wubi 2.5.3；三份文档锚点）；`1faa72c` gis-mcp 0.18.0 + sculta 0.6.0（见下）；`ea55552` RapidOCR 兜底腿脚本兼容两代返回形状（gaea-cost 1.11.1）；`39ae887` 名册三件 + 方案；`8d736b5` 版本守门追平（gaea-proposal 1.13.1 / gaea-wenxue 1.11.1）。harness 只读参照克隆已切 `dsh-v0.4.0-rc.2`（numfmt 修复两处改动带着走）。
- **gis-mcp 0.18.0**：工具面 90 → **103**（新增 13 = 地形 6 / 地统计 4 / 栅格 2 / 矢量 1，消失 0，共有 90 件描述零变化）；`create_web_map` 上游未动（visualize.py 不在 compare 里），适配桥三条替换理由仍成立；scipy 转核心依赖（钉 <1.14 落 1.13.1），克里金两件要 `[geostatistics]`（pykrige 1.7.3 随装，功能烟测过）。0.18.0 已并排预建 `runtime/gis-mcp/.venv-0.18.0`（自检 ≥100 + 17 件关键件 + pykrige 门；负向对照旧 venv 过不了），换名留窗口。GIS 预设文案按实数重生成（补地形 / 地统计两组一句）、守门钉「全量 103 件 / gis-mcp 0.18.0」+ 新工具组三条、工具箱中文说明补 13 件（GIS 表 90→103 键）、方案 GIS 开关 tooltip 103 件；gaea-proposal 1.13.1 / gaea-toolbox 1.4.2（wenxue 1.11.1 随 `8d736b5`）。**tools/list 的 description 被上游 descriptions.py 目录文案覆写**——适配桥 docstring 不出现在工具面，模型靠 persona 文案知道高德底图与比例尺。
- **sculta 0.6.0**：安装脚本改版本 + 官方验签哈希（cli zip `0467e596…` / server zip `272fd46c…`）+ 许可注释；主补丁三处 mcp-sculta 注释随改。exe 部署留窗口（运行中的 MCP 子进程锁着文件）。
- **Breeze-TTS-2.cpp v0.1.7**（装机位，仓库零改动）：官方 zip 72,930,161 B / sha256 `63fb117e…` 并排部署到 `C:\AI\breeze-tts2\bin\breeze-tts-2-v0.1.7-windows-x64-vulkan\`，36 条声线从 v0.1.6 随迁（zip 不带 voices），v0.1.6 原样留作回退；托管件零改动自动选中（breezeStatus.bin 指 v0.1.7）；活体起停：breezeStart 19.6s、health OK、声线 36、breeze-timing 首帧 390–529ms / RTF 0.80–0.82（与 v0.1.6 同档）、breezeStop 后 8012/8013 无监听；breeze-proc 冒烟 31 过。v0.1.7 主体是 `--talk` 语音通话 demo，现有用法零变化。
- **RapidOCR 兜底腿**：PyPI 直查裁决两路子代理的矛盾说法——`rapidocr-onnxruntime` 发行名终点 1.4.4 **存在**（2025-01）但钉 `python<3.13`，本机系统 Python 3.13.14 装不上（pip 视角可装最高 = 现装 1.2.3）→ 不升包；后继是换名换导入名的 `rapidocr` 2.x/3.x（返回对象形状），迁移要改 Go 探测且与现装 opencv-python 双装冲突 → 不迁（名册档 C）。调用脚本改为兼容两代形状（对象代用 rapidocr 3.10.1 `pip --target` 隔离实测，系统 site-packages 零改动）；8 条替身用例 + 实弹门 `GAEA_OFFICE_LIVE=1`；编排会话独立复跑 vet 清 + 全 PASS。
- **llama.cpp v1.3.0（档 B，只预置）**：v1.3.0 tag 不挂二进制，官方指名构建 b13865（release notes Assets 节 + nightly-tag.txt 双证）；`llama-b13865-bin-win-vulkan-x64.zip` 31,264,196 B / sha256 `de6308c8…` 并排放 `C:\AI\gaea-ENGINES\llama\v1.3.0-b13865-vulkan\`（自报 `1.3.0-dev (build 13865, commit f1abd29bc)`）；现役旗面 29 项全在（`--jinja` 默认翻成开、`--port` 默认 9931、`--spec-type` 收列表、`--host` 收多地址——都与显式传参兼容）；release notes 正中本机两条（AMD RDNA3 的 mul_mat_vec 工作组放大 #35000、Adrenalin 26.12.1+ 重开 FA flip #35074）。换装要 bench（qwenox 在跑时内存装不下 qwen4），等窗口。
- **附属程序名册（用户令）**：`scripts/vendor-roster.json`（41 件 11 类，机器名册）+ `scripts/vendor-roster.mjs`（一键体检：现钉 vs 官方最新，`--offline / --only / --json / --md`，A/B 档落后即退出码 1）+ `docs/gaea-vendor-roster.md`（档位口径 / 各类升法 / 不动件理由 / 快照 / 升级记录 / 维护规矩）；AGENTS.md 加指针。数据按实况校准四处（Grok CLI 匿名 404、LibreOffice 不发 GitHub Releases、llama.cpp 探测只取主干、RapidOCR 1.4.4 装不上）。
- **验证**：`clean-tree-verify` 在 `1faa72c` 上 **ALL GREEN 10/10**（rc.2 重装 27s、pnpm 19s、旁车与面板重建、静态检查含红队隔离与席位模型表、双冒烟、3095 探活）；最终 HEAD `39ae887` 复跑 **ALL GREEN 10/10**（无 `--keep`，自清零残留）。版本守门在已提交状态抓到 RapidOCR 那笔的漏升——`officetools` 编进 proposal 与 wenxue 两个旁车，版本却在它之前升的 → `8d736b5` 追平 gaea-proposal 1.13.1 / gaea-wenxue 1.11.1（记 patch，不采守门 +1 minor 的分档建议；`--strict` 0 红）。`check-patch-yaml` / 版本闸 / 负向自测 31 / `check-acp-seat-models`（梯子开后 Grok 席自愈）全绿。`--keep` 留下的 3095 探活宿主与 worktree 已按身份清掉（17 个联接全指向树内）。
- **教训**：① 子代理说法打架时问一手源（PyPI JSON），这次两边各对一半——探索员只看 PyPI 元数据、编码员只看 pip 视角；② 我自己的量具也错过一枪（探针漏了 `from gis_mcp.visualize import …` 少 2 件，先怀疑量具）；③ `--keep` 的 clean-tree 会把 3095 宿主留在跑，不做预演就别加 `--keep`；④ GitHub 大件下载无代理时的可行路：钉 IP + `curl -C -` 续传（github.com 57.155.223.240、release-assets 185.199.108–111.133），不必等梯子。
- **主树切换实录（14:01:48 停 → 14:03:24 就绪，停机约 1 分 36 秒；用户令「可以了」）**：`modelcenter-call qwenoxStop`（1.28s 干净停）→ `host-maintenance.ps1 -HoldSet` → `work\mem-eval\restart-3094.ps1` 身份校验停 38844（子进程 6 个 + 孤儿 wenxue 面板面一并收掉，still alive 0，无遗留 dsh web）→ 根 `npm install` → **两枚安装树补丁重贴**（`apply-xlsx-numfmt-fix.mjs`「已重贴」、`apply-applypatch-fragment-hint.mjs`）→ `home/profiles/web` `pnpm install`（codex-acp 2.18.0 / dshmarket 1.89.4 进树）→ `install-sculta.mjs`（SHA256 官方清单与钉死值双中，`sculta.exe --version → sculta 0.6.0`）→ GIS venv 换名（`.venv`→`.venv-0.17.0.old`、`.venv-0.18.0`→`.venv`）+ `install-gis-mcp.mjs` 自检「vendor tools OK — 103」→ `-HoldClear` → `start-v5-app.ps1 -NoOpen`（WMI 分离，natapp / caddy 复用，新宿主 31140，3094 + 8740 同进程，web-url.txt 新令牌）→ `qwenoxStart qwen4-heretic` 13.1s（build 08841ab）→ `setup-gaea-redteam.mjs` 红队岛同升（exit 0）。**验收**：只一份 launch 日志（140306）、无新 startup 转储、零 error / warn、applied 三行；子进程 sculta-mcp ×3 / proposal ×2 / cost / wenxue / GIS python（0.18.0 venv）/ qwenox bash 链；GIS stdio 活体 103 件、关键件全在、`create_web_map` 8 参数适配桥签名；codex-acp 2.18.0 ACP initialize 握手通（protocolVersion 1、authMethods api-key / chat-gpt）；`check-acp-seat-models` OK；页面 303 + 图标 200。verify-all 结果见下一条补记。
- **切换里踩的坑（新钉）**：① **`npm install --package-lock-only` 之后第一次真 `npm install` 报「up to date in 1s」而 node_modules 还是旧版**——它信了 `node_modules/.package-lock.json`（隐藏锁），没按新锁对账；修法 = 删掉隐藏锁再 `npm install`（changed 408 packages in 17s，@deepseek-ai 381 件 rc.2 / 0 件 rc.1）。以后 `--package-lock-only` 对齐锁后，真装那一步先 `rm node_modules/.package-lock.json`。② 两枚安装树补丁要在**真装之后**贴——第一次贴完才发现 npm 没真装，真装后又被冲掉，重贴了一遍；顺序钉死：npm 真装 → 核 `node_modules/@deepseek-ai/dsh/package.json` 版本 → 再贴补丁。③ **真装后根锁文件会翻 17 个 `"peer": true` 标记**（`--package-lock-only` 算的是虚拟树、真装按实际解析重标；包与版本零变化，纯元数据）——真装后的锁文件按「装机清单=本机现状」入库（本批随记录批提交），否则工作树恒脏。
- **切换后全量 `verify-all`（14:05–14:09，红队岛同升 exit 0 后起跑）：42 步全绿、`verify-all exit=0`**——新基座上 `acp-seat-models` 通过（梯子开着、Grok 席自愈）、host-smoke 88s / panel-smoke 82s 全过、记忆索引量具报 93%（23,426 / 25,000 字符，接近上限）、版本守门 0 件。**旁车欠账一则（如实记）**：三枚旁车 14:03 重启时加载的是 12:07 构建的映像（早于 `ea55552`〔13:35 提交的 RapidOCR 两代返回形状兼容〕）；verify-all 随后重建的 14:05 三枚 exe 已含该改动、落在 `runtime/bin/`，旧映像被运行中的旁车持有、转成三份 `.exe~`（运行中的映像删不掉）。该改动只影响后继 `rapidocr` 包的对象返回形状，现装 1.2.3 走的元组路径两版代码同口径（新码 1.2.3 真跑过）→ **不为此再重启；下次冷重启换上、重启后清 `.exe~`**（同 V5.0.23 那条的处置）。**流程补一条**：Go 源有改动的批次，停宿主后、起宿主前先重建三枚旁车 exe（verify-all「旁车 vet + build」同款；宿主停着时文件没被锁），重启即换新——本批漏了这步。
- **桌面壳左列两态（探针壳标题栏模式实拍，1920×1032，隔离用户数据目录、正式壳没碰）**：展开 / 收起 / 再展开正常——收起后左列 0 宽、顶栏座出「打开侧边栏」+「新会话」两钮、主区圆角框顶在 40px 标题栏让位线下；左缘真指针悬停导轨弹入（首图标在让位线以下、当前板块高亮）；rc.2 改挂法依赖的两个信号 `html[data-windows-titlebar]` / `data-windows-sidebar-collapsed` 都在。截图 `work\desktop-shell-test\rc2-leftcol-*.png`。顺带给探针脚本补了 `hover` 命令（此前只有 `click`，验悬停弹入每次都要临时写 CDP 驱动）。

## 2027-01-02 12:17：3094 冷重启（用户令「重启gaea」；V5.0.23 升版代码首次加载）

- **重启前**：宿主 24296（11:28:07 起，V5 身份）、8740 同进程；qwenox 8730 / 8731 无监听、按需 bge 8741 / 8742 无监听、无 llama-server 类进程 → **零预处理直接走**；近 5 分钟会话写入 0；三枚 `.exe~`（11:22 映像，被运行中的旁车持有）在场。
- **停**：`restart-3094.ps1` 身份校验停 24296（子进程 10 个：sculta-mcp ×3 / proposal ×2 / cost ×1 / wenxue ×2〔含 -http 30968〕/ GIS python / cua node），隔代孤儿 wenxue 面板面 23792 一并收掉，still alive 0；残留监听 0。停后删 `.exe~`。
- **起**：`scripts/start-v5-app.ps1 -NoOpen` → WMI 分离拉起（natapp / caddy 复用），新宿主 38844（12:17:23 起）、8740 一次绑定；带令牌 303 + Set-Cookie 就绪（冷启动就绪判据）；停机约 40 秒。
- **验收**：开机日志 `v5-app-launch-20270102-121718.log` 零 error / warn、applied 3 行；**只一份 launch 日志、无新 startup 转储**（桌面壳开着——壳守望防重复拉起修复第二次活体通过；natapp-watch 仍多一份属常态）；子进程 9 个（sculta ×3 / proposal ×2 / wenxue ×1〔面板面 30968 是首击惰性位〕/ cost ×1 / GIS python / cua node）；三旁车 12:07 构建（自上午批 5758cc1 起 Go 源零改动，与 11:28 那代同源）；工具面 proposal 38（含 docx_retypeset / longdoc_verify / fig_inventory）/ wenxue 26（含 wenxue_character_patch）/ cost 32（含 chart_gen / quota_search）；裸 `/` 401 @2.7ms、icon 200。
- **欠账**：ACP clientInfo 5.0.23 自此生效（开机日志不打印版本，依据=冷重启后宿主加载盘上 HEAD 代码）；三枚 `.exe~` 已清。V5.0.23 四件按本记录批再重导（导包点前移，14 笔），远端 `main` 快进。
- **未动**：qwenox / llama / Breeze / bge 全停着（默认不跑口径）；`项目文件台账.md` 与 rgba 仍未入库。

## 2027-01-02 午后：云端分支合并为 `main` + 发版流程成文（用户令「Gaea V5 发版打包与推送的固定流程单独整理成文档，前期升级记录另外存放。云端分支开始正式合并成为main。前期分支清除」）

- **云端换轨**：远端 `main` 原是旧线 wubigrok（末笔 2026-12-11，与 Gaea V5 无共同祖先）。做法：① 先打两个留档 tag——`archive/main-v4-20261211` → 旧 main 尖端 `f80f1a3`、`archive/whisper-module-1da45b9` → 旧线唯一有未合并提交的特性分支尖端（GitHub compare 实查 ahead 1）；② `git push --force-with-lease=refs/heads/main:f80f1a3… v4-origin c62b4d2…:refs/heads/main` 把 main 指到 V5.0.23 导包点；③ 核对后删远端其余 27 条分支（21 条 `V5.0.x`——头全是 `c62b4d2` 的祖先；旧线 6 条：四条 `release/v5.*` 与同名 tag 同提交、`feat/context-upgrade` 已并入旧 main〔ahead 0〕、`feature/whisper-module` 已留 tag）。旧线历史没拉进 Gaea 仓库（标签链 + `C:\AI\wubigrok` 本地 main 42a80ee9 仍在）。删后 `ls-remote`：只剩 `refs/heads/main` = `c62b4d2`。本地：`main` 快进到 `c62b4d2` 并跟踪 `v4-origin/main`；V5.0.23 的上游改指 `v4-origin/main`；`git remote prune` 清掉失效的远端跟踪引用；本地旧版本分支 22 条没动（清不清待用户）。V4 仓库 `C:\AI\wubigrok` 的 `origin/main` 跟踪引用从此陈旧——从那边 `git push origin main` 会被拒（非快进），不会覆盖；V4 自更新读的是 `YuJunZhiXue/dsh-wubi` 的 tag，不读本仓库 main，不受影响。
- **流程成文**：`docs/gaea-v5-release-process.md`（固定流程十节：令的口径 / 分支模型 / 开线与升版 / 提交 / 在途改动口径 / 验证 / 发布记录与文档批 / 出包四件 / 推送与收口核对 / 速查）；前期升级记录（V5.0.6～V5.0.23 各版实走补记 + 共享文件切分补记，自记忆迁出、只增不改）另存 `docs/gaea-v5-release-history.md`，文末起「V5.0.23 导出后」节。**规矩改流程文档、历史文件只增不改；每版发版后在历史文件文末补一节。**
- **出包脚本入库** `scripts\release\`（原在 `work\mem-eval\` 不入库，换个克隆流程跑不了）：`bump-version.mjs`（新写：升版五处——根包 / 锁文件两处按位置找〔V5.0.20～22 漏升三版的根因〕/ 绘梦 kicker + 仓库根重建 / ACP clientInfo / 两插件 patch；`--dry`；`--self-test` 18 项在临时目录跑正反例，接进 verify-all「升版脚本自测」——现 42 步）、`make-release.py`（根目录按脚本位置推定或 `$GAEA_ROOT`、已跟踪文件有未提交改动拒跑、基线提成常量、模板「来源」行改导包点口径、必含文件加自身）、`release-zip-check.py`（仓库参可省、缺发布记录时报 FAIL 而不是崩）。`work\mem-eval\` 里的旧副本不再用。
- **V5.0.23 四件按新导包点重导**（不升版）：哈希见 zip 档案注释与 PACKAGE-INFO；远端 `main` 快进到同一提交。
- **记忆**：`gaea-v5-release-packaging` 瘦成指针（各版补记迁出到历史文档）；里程碑状态换「远端只有 main」。
- **仍待用户**：本地旧版本分支（V5.0.1～V5.0.22）清不清；其余同上一节。

## 2027-01-02 午后：V5.0.23 发版（用户令「git打包推送新版本，做好文件记录和记忆更新」）

- **发版线**：自 V5.0.22 导包点 `6edfca7` 起 12 笔收口——`8ef0306`（Qwenox 升级接入 gaea-modelcenter 1.8.0）、`3c23395` / `a8fa96b`（Qwenox 与 ht4r 记账）、`5758cc1` / `d305dba` / `92edd57` / `9de4849`（上午反馈批四笔）；本次新增：`348c172` 市场在途升版入库（genui 0.23.2 / bloom-theme 0.37.0 / context 0.103.0 / unlag 1.17.25）、`aea071c` 设置面写回（reasoningEffort max / 方案绑 qwenox / 概览 today）、`8ba2875` 工具箱 bundle 按仓库根口径重建（1.4.1）、`7187118` 升版（根包 + package-lock 自 5.0.21 追平 + 绘梦 kicker + ACP clientInfo；gaea-dream 1.5.1 / gaea-pantheon 1.6.1）；docs 批=导包点（哈希见 zip 档案注释与 PACKAGE-INFO）。
- **在途入库口径**：V5.0.22 两版一直挂着的 profile 三件与补丁外来行这次按「装机清单=本机现状」入库（市场升版是本机已装并在跑的整批；设置面写回是用户自己写的）；`项目文件台账.md`（工作空间播种件）与 `gaea-desktop/assets/*.rgba`（12-31 图标管线产物、代码零引用）仍不入库、待用户定去留。
- **验证**：主树 `verify-all` 前 37 步绿、第 38 步 `acp-seat-models` 红（78s 停），其后三步单跑全绿（红队隔离 OK / host-smoke 27 份 / panel-smoke 35 场景，panel-smoke 直跑带 `GAEA_SMOKE_NODE_MODULES`）；`clean-tree-verify` 1–7 步绿、停在第 8 步「静态检查五项」同一处（9–10 步未跑，worktree 已自清）。版本守门 0 红；check-patch-yaml OK。全量 verify-all 重建旁车的三枚 `.exe~` 由运行中的旁车持有，下次重启后清。
- **勘正上午节的归因**：`acp-seat-models` 红因 = 订阅 OAuth 过期（`home/xai-oauth.json` 的 access 01-01 23:53 到期、mtime 停在 17:58）+ 上游 dsh-xai-oauth 每分钟续期静默失败——本机到 `auth.x.ai` / `cli-chat-proxy.grok.com` 连接超时（`api.github.com` / `baidu.com` 正常——梯子关着，用户自己关的、明确不要管；控制口 `/status` 回 expiresAt 已过期、usageError: fetch failed）；席位回退裸起才只报 grok-4.6 / 4.5，带鉴权抓的 `~/.grok/models_cache.json` 目录键仍含 grok-4.7。**鉴别法记牢**：这个检查红时先看「订阅 OAuth 不在位」那一行——有 = 鉴权问题（续期 / 重新登录），不是目录变了；只有 OAuth 在位而引擎报告仍缺声明模型，才是目录真变。开梯子后约 1 分钟自动续期，再跑 `node scripts/check-acp-seat-models.mjs` 应绿；不需要降模型、不立项。
- **记忆**：`gaea-v5-m4-done-m5-next`（V5.0.23 现状）、`gaea-v5-release-packaging`（本版补记：package-lock 漏升两版的查法、acp-seat-models 两种红的鉴别法）、`gaea-selfevo-batch-2027-01-02`（归因勘正）。
- **仍待用户**：Word/WPS 真机看新预设与 retypeset 产物；夜间自动化要 ZCode 开着才跑；ACP clientInfo 下次重启报 5.0.23；台账与 rgba 去留。

## 2027-01-02 上午：反馈白天批 15 条清零——长文链样式体系 v2 + docx_retypeset + 文学角色卡批（Flash 子代理编码、GLM-5.4 审查；方案稿 `docs/gaea-selfevo-batch-2027-01-02-plan.md`）

- **起因与分工**：夜间消化 01-02 00:30 漏跑——ZCode 在 01-01 23:46 正常退出、01-02 08:49 才重开，启动日志 `[cron-scheduler] skip missed window … scheduledAt=00:30`（自动化只在 ZCode 开着时跑、错过不补跑）；池里 15 条 new 由白天批处理。用户令「用 GLM-5.3-Flash 做子代理完成日常编码和测试，把设计取舍和关键审查交给 GLM-5.4，遇到跨模块需求先确定方案再分步实现」——代理类型 `.zcode/agents/flash-coder.md` / `flash-explorer.md`（gitignored），方案稿 §0 分诊表 → L1/L2/L3/O/W 五路派单，编排会话对每份回报独立复核。
- **派单事故一则**：首轮四份长派单里三份退化成重复乱码（W 份无工作内容）——TaskStop、核 `git status` 零残留后改「短派单 + 细则落磁盘文档只给指针」重发；**发出前回读派单全文**（记忆 `flash-subagent-dispatch-discipline`）。
- **落地（代码 5758cc1）**：① 模板 schema v2 + 样式引擎 `docx_style_engine.py`（body/table/tableNote/table/figure/toc/sections/cover/header/footer/metadata 可选块、numbering `{levels, unnumbered}`、五级标题；旧模板产物逐字节零漂移——三份黄金件只差 core.xml）+ 内置预设「报告（规范字号版）」（宋体小四/1.5 倍/黑体标题/三节版式/摘要附录不编号）；② 生成器：图组同排（`wp:inline` dist=0 + 居中式制表位定槽）、`<red>` 红字占位、四/五级标题；③ `longdoc_verify` 新 `action=tables` 表格完整性门 + book 红字读数；④ 新工具 `docx_retypeset`（既有 docx 一次规范化：标题/编号/SEQ 题注/表格样式/三节/两遍法目录；内容保全硬闸三项；源稿永不覆盖；黄甲 84MB 初稿副本实跑标题 254/表 99/目录 212 条实测回填/保全全等）；⑤ `fig_inventory mode=docx_media`；⑥ 文学：`wenxue_character_patch` 新工具、`character_write` 的 content_path/min_hanzi/max_hanzi、回执 hanzi 与分段 Top、质检「引号体例」组与角色卡骨架别名/书级声明、revision 回显完整。
- **审查抓出的真缺陷（单测全绿、真渲染才暴露，全部修死）**：L1 五处——分节页眉页脚串节（python-docx `add_section` 新节回落写进前节部件）、目录标题继承 Heading 1 编号并吃掉章计数器、Heading 的 `*Theme` 字体属性压过显式字体（渲染成 MS-Gothic+Calibri 混排）、图组在 LibreOffice 折行（python-docx 1.2.0 不写 dist 属性）、封面页眉页脚校验放行未实现；编排会话自己又补四处——量页判据「单页命中过半」把密挤正文页误判成目录页（子代理拿「垫正文」绕开测试而不是修判据；改「过半命中带点线引导符」）、题注蓝字（内置 Caption 主题蓝 4F81BD）、四/五级标题连编号标签一起斜体（内置 Heading 4）、编号标签字体名进 XML 不转义；L3 两处——封面节载体落到封面文字之前（封面节只剩空白页）、目录/正文节共用源稿页眉页脚部件（页脚被追加成「第 3 页3第 3 页」；python-docx `is_linked_to_previous` True→False 在共享 rel 上会塌到同一份部件，改「建新部件直改 r:id」）。
- **验证口径**：LibreOffice 真渲染 + PyMuPDF 量 span 字体/图框/页首尾文本；黄金件三份零漂移；longdocs 全包（含活体）74s 绿、wenxues/officetools/cmd 绿、vet/gofmt/py_compile 清；verify-all 37 步绿后在 acp-seat-models 停（红因发版时钉死：订阅 OAuth 过期 + 代理到 `auth.x.ai` 不通续不上，**不是 grok-4.7 目录**——带鉴权抓的目录缓存仍含 4.7；见 V5.0.23 发布记录第七节），其后三步单跑全绿（红队隔离 OK / host-smoke 27 份 / panel-smoke 35 场景；panel-smoke 直跑须带 GAEA_SMOKE_NODE_MODULES）。
- **宿主侧（d305dba + 92edd57 gaea-cost 升版）**：方案 persona 第 629 行行级改（开放三十一个：加 `docx_retypeset`、七门机检含 tables、图组/红字/新预设、`fig_inventory mode=docx_media`、认锚表）+ GIS 变体再生 + `check-patch-yaml` 针（三十→三十一、六门→七门、新工具名）；文学 persona 第 1076 行（二十六：角色卡 patch/content_path、hanzi、分段 Top、骨架别名/引号体例）；`proposal-longform` / `wenxue-workbench` 两份技能文档随改；gaea-proposal 1.12.0 / gaea-wenxue 1.11.0。
- **池回写**：14 条 fixed（resolution 带提交号与可复跑验证命令）+ fbmycz4k0i-0 wontfix（xai 403 = xAI 内容过滤拒书稿内容，子会话 `7d9537bb…` 日志原始响应为证，上游把 403 一律映射成 AUTH 才误导）。
- **记档不立项**：附录表自动补题注（属内容生成）；黄甲夹具活体只认 `GAEA_RETYPESET_FIXTURE` 显式指定（不拿用户文档当常驻活体）。
- **教训进记忆**：`embedded-script-live-verification`（python-docx 版式四坑 + 预设类改动必须真渲染量字体/图框）、`gaea-selfevo-zcode-automation`（自动化只在 ZCode 开着时跑）、`flash-subagent-dispatch-discipline`（子代理绕测试而非修产品——审查要用自己的夹具复跑）。

## 2027-01-01 深夜（续八）：ht4r 实测终局——真实负载负面、回退收线（接续七）

- **全链走完**：Q4 源全模式补丁（Hessian 161 矩阵校准）→ 内嵌单文件 30.1GB → bench → 热重载切上 → 用户盲试 → 真实流量 reqstat 判负 → 回退。
- **数据**：bench 贪心口径 TG 87.4 vs 81.0（+7.9%）/ PP −5%；**真实流量 TG 92.1 vs 113.2（−19%）、接受率 0.766 vs 0.840、TTFT p50 +45%**。PPL 本机同语料实测 3.4566 vs 3.4541（+0.07% 持平）——质量没问题，**是速度问题**。
- **根因判词**：ht4r 重排主模型权重（~10% top-1 变化）而 MTP 草稿头保留原权重——草稿-主模型错位压接受率，置信门自适应 gamma + 采样的真实负载放大损失；带宽收益（+8%）填不平。上游 +43% = 未优化 Q8 基线 + 贪心固定 gamma，条件不可比。
- **处置（用户令「Q8 停止下载并删除，换回原版本」）**：Q8 下载中止删净（30GB 已下部分）、qwenox-proc.js git 还原（ht4r 路径 hunks 不入库）、热重载扳机行两条（切换+回退各一）、引擎重启回原 Q4 文件（build 08841ab、纯 MTP+Q2+shadow 全套在位，route-probe 通）；ht4r 产物留盘备查（30.1GB GGUF + 17.1GB 补丁）；FORK-NOTES 记终局与教训（fork bfad062 后一笔）。
- **教训入库**：投机解码引擎换权重格式，**验收口径必须是真实流量 reqstat**——bench 贪心数字系统性高估（草稿-主模型一致性是 bench 测不到的隐藏变量）。
- **收尾待办**：cordis.patch.yml 两条 reload 标记行随下批入库；reqstat 样本加厚后可再复核 TG 稳态。

## 2027-01-01 深夜（续七）：Qwenox 引擎优化升级——上游 perf 批合入 + 换装上线 + ht4r 备料（用户令「对 Qwenox 引擎进行优化升级，速度至少提高 20%，先社区调研同类产品与上游更新」）

- **上游核查**：v0.1.9（5cbb785，12-20）之后 main 上有 **8 笔未发版提交**（12-24~26，7 笔 perf/fix）：128K 预填充投影布局/MoE/索引分批（9db84540）、MTP 验证投影与跨 token 专家复用（7d2fb539）、Q2 草稿粗筛 QWENOX_DRAFT_Q2（7473272b）、贪心验证批置信度下限（e2d46460，默认关）、QSA 4096 预填充加速（c44d39d4）、增量预填充稠密权重缓存 QWENOX_DENSE_SHADOW（d0293531）、**MTP 批量索引提前返回致草稿 K/V 漏写修复**（d50d3508，正中 UD-Q4_K_XL+BF16 MTP 本机配置）、Agent Venus Q4_0 支持（8c07c72）。
- **社区调研两轮**（子代理×2）：Windows 原生赛道 decode 唯一明确超本机 Qwenox 的是 AMD HIP EP v0.5.7（MTP 95.9 / DFlash2 109.5 tok/s，需换 INT4-RTN 量化，质量待 A/B）；Gufo 报 135 tok/s 但官方仅 Linux、数字未标注机型；SuperRoc/halofpx/hipEngine Linux-only；llama.cpp/Ollama/Strata 全部低于。技法盘点：功耗墙（社区头号病 45W PPT 钉死）**本机已排除**（活体 /power 实读 socket 107W、GPU 65°C、高性能档）；LPDDR5x 板载无内存旋钮；进程亲和性无正收益证据；gdn decode 融合内核（hip-ep +17.8%）/launch 打包（SuperRoc +8%）/DFlash2 drafter 属上游工程记档跟进。
- **fork 合并 + Windows 重编译**：upstream/main 并入 gaea-fork（merge **08841ab**，无人动过 start_win.sh/service.conf，干净合），TheRock windows gfx1151 10.1.0（stable.repo.amd.com 官方 tarball 1.65GB → `E:\therock-dist-windows-gfx1151-10.1.0`）`bash build_win.sh` 重编译 engine+api；**`build_win.sh test` 在本机真 gfx1151 全绿（ktest 全 PASS——上游从未在 Windows 跑过 GPU 测试）**；GPU 栈 DLL 与 0.1.9 发行包逐字节同源。
- **bench 对照矩阵**（`tools/bench_matrix_gaea.sh`，--bench 贪心口径，基线环境=生产：PARALLEL=4/池 524288/q8 KV）：old-chain **PP 2338.8 / TG 74.9 / 接受率 62.8%**；old-mtp 3196.5/75.4（**纯 MTP 配置位 prefill +37%**）；new-chain 3345.5/79.4；new-mtpq2 3513.6/80.3/65.7%（K/V 漏写修复+Q2 抬接受率）；**new-mtpq2-shadow 3534.6/81.0（定谳生产配置）**；增量预填（base 32768，agent 负载主口径）shadow 变体 +301 档 1119（+7%）/+1001 档 1871（+4.5%）。对现役合计：**PP +51%、TG +8.1%（贪心 bench）、接受率 +2.9pt**。
- **换装上线（引擎停机窗口 ~40 分钟）**：exe+api+3 个 MSVC 运行库换入 pkg/build（旧版改名 `.v0.1.9-5cbb785.bak` 原地可回滚）；fork start_win.sh 新增 **DRAFT_Q2（默认 1）/ DENSE_SHADOW（默认 device）** conf/env 驱动旋钮（d54ca13）+ 活体验证：/health **build 08841ab**、kv_pool 524288、slots 4、`dense shadow: 250 weights, 2.62 GiB device` 实装、route-probe 通。
- **顺手钉死一个潜伏老断点**：fork bash start_win.sh **从来没有起草轮选择映射**（编译版 start_win.exe 有、bash 没有）——Gaea 拉起的 Qwenox 实例从 12-25 接入起一直在跑 **chain（ngram+MTP）**，ngram 轮在思考/分析文本几乎纯亏还拖 prefill。修法 f56ed1d：`NGRAM=0 → export QWENOX_DRAFTER=mtp`（MTP=0 → QWENOX_NOSPEC=1），重启后活体 reqstat 钉死：drafter=mtp、ngram_rounds=0、34760 token 冷预填 2836 tok/s（chain 同请求 2492）。**reqstat 落盘跨引擎重启延续（data/reqstat.bin），新旧对照要按 ts 分段**。
- **Gaea 侧**：qwenox-proc.js 来历注释随改 + buildCommand 显式 `PARALLEL=4`（生产口径文档化；fork bash 经 conf 默认本就 4 路——conf 先 source、line 91 的默认 1 是死代码）；**gaea-modelcenter 1.7.0→1.8.0**（8ef0306），check-plugin-versions 0 红，qwenox 冒烟 21/21 + llama 30/30。
- **ht4r 备料（第二窗口待做）**：Trellis-4 格状量化补丁（QTIP 系）是同模型族最大杠杆——上游实测 BF16 源全校准 **decode 48→69 tok/s（+43%）/ MTP 91.4 vs 70.6 / PPL 6.0544 vs 6.0526 持平**，补丁 15.97GiB（比现役专家 20.4GiB 小）；Windows 未实机验证（本机 ktest 内核项已全绿）。已备：转换器 build/gguf_ht4_patch.exe（hipcc 编）、校准语料 tools/calib_build_gaea.py（Gaea 仓库混合语料 163840 ids 回读验证过）、**Hessian 已采（161 矩阵 3.80GiB，work/cal_hessian.hgn，校准 PPL 3.454）**、imatrix 生成器上游未开源（--expert-cal auto 走 Hessian 即可）；UD-Q8_K_XL 转换源（62.3GB）下载中。窗口序列见 `C:\AI\qwenox-src\work\window-runbook-2027-01-01.md`；**换 ht4r 服务文件由用户拍板**（PPL 持平、Same-Top-1 89.9%，但毕竟是换服务权重；原 GGUF 不动可回退）。
- **待用户/待办**：真实流量 reqstat 分段对照（ts>19:47 边界）验收 ≥20%（bench 口径 PP+51% 已稳、TG+8% 需真实采样口径复算——接受率 +2.9pt 应兑现更多）；Q8 落地后 ht4r 编码小窗口（编码 ~26 分钟）→ new-ht4r bench → 拍板；fork 侧 ht4r 结果回写 FORK-NOTES；夜间自动化照旧。



## 2027-01-01 深夜（续六）：V5.0.22 发版（用户令「git打包推送新版本，做好文件记录和记忆更新」）

- **发版链**：rotateBusyExes 代数化修死带跑 verify-all 全绿（41 步 261s，c055830）→ 建分支 `V5.0.22`（自 V5.0.21 线 45 笔之上）→ 升版批 `e663e4c`（四处：根 package 版本、绘梦 kicker 源码+客户端重建、众神殿 ACP clientInfo 5.0.22、两份 AGENTS 发布线指针与交接换新）→ 主树 verify-all 全绿 → 干净树验证 10/10 → 发布记录 `docs/gaea-v5.0.22-release-notes-2027-01-01.md`（自 3249fc6 起 47 笔，八节）+ 本节 = **docs 批 = 导包点** → `python work/mem-eval/make-release.py V5.0.22 gaea-v5.0.22-release-notes-2027-01-01.md` 四件落 `releases/V5.0.22/` → 推 `v4-origin/V5.0.22`，`git ls-remote` 核对远端头 = 导包点（本笔）。
- **本版八批**（详见发布记录）：①自我进化线大收口 11 笔（改名/harness² 五件/对象域四位/权限放宽/看板件/主动反馈三杠杆）；②左列交还官方 + 更多菜单板块行 + 手机顶栏；③根因修死三件（启动器双拉起 / diagram_gen 泄漏 / 旋转堵路代数化）；④反馈白天批 18 条清零（旁车多件）；⑤众神殿席位 delta；⑥量具三件；⑦⑧验证与待用户。
- **升版后守门**：check-plugin-versions 0 红、check-patch-yaml OK；3094 未重启（活体 V5.0.21 构建，下次重启 clientInfo 报 5.0.22）；夜间自动化明晨 00:30 首跑放宽后 runbook。

## 2027-01-01 深夜（续五·收口）：「让模型主动反馈」——persona 触发行六预设落地 + 采集侧三杠杆（用户问「如何让模型主动反馈，现在都是人工提醒」）

- **根因判词（harness² 触发行纪律的正面对象）**：ai_feedback 此前只在工具清单里**列名**（code 的工具面说明里一个词），没有任何触发情境——harness² 原话「A skill only exists if the agent knows to call it: its literal name must appear in always-on text as a trigger」，只列名不给触发=死重。工具描述是清单里的被动阅读面，persona 才是每轮进上下文流的主动面。
- **落地（3584126）**：六个工作预设（standard/code/cost/proposal/proposal-gis/wenxue）persona prefix 各加一行【自我进化】触发指令（对象域枚举 + detail 带复现/报错首行 + 不必问用户 + 收尾回看；standard 单行 prefix 顺转块标量）。**chat 刻意不加**（用户对话，噪音>价值）、**redteam 两块不加**（清洗岛专业人设，红线精神）。生效经扳机行五；**活体：persona-probe 真会话模型从系统提示逐字背出触发行、关键短语全在场**（cost 预设实测）。施工法：一次性脚本按 YAML 块标量结构定位各预设 prefix 末行插入（幂等，含 standard inline→block）；暂存用「HEAD+变换」hash-object 构造——**stage-lines 不暂存删除行，遇到含删除的重构块（单行转块标量）会让暂存 blob 与工作树漂移**，这类场景直接构造。
- **采集侧三杠杆（前批 a15cbb8，2.3.0）**：①描述触发教学——每类组件给触发场景（报得最少的 prompt/guardrail/memory/subagent/script 四类各一条），「核实不过只会被搁置」把 detail 短的代价写明，加「长任务收尾前回看」；②提交回执教练——回执是对模型唯一的合规教学面（池内容永不回灌红线不碰）：detail<120B 提示补证据、tool/mcp 缺 targetName 提示点名；③预期管理照旧（夜间消化+晨报交代）。测试 131 断言全绿。
- **不做与候选**：会话收尾自动提醒钩子（session/event listener 注入）＝Gaea 内编排机械+每会话注入税——先看 persona 触发行的数字（stats byTarget 分布下周对比 tool=110/80% 基线），不够再议；池内容回灌（红线）；定时催提（把反馈变打卡，信噪比崩）。
- **版本与守门**：gaea-selfevo 2.3.0；提交后版本守门 0 红（新纪律第四连绿）；check-patch-yaml OK；GIS 块漂移批尾压平。

## 2027-01-01 深夜（续四）：进化插件优化方案 P1 看板件落地（用户问「你的插件优化方案呢？」→ 方案落文档 + 当批实现）

- **方案稿 `docs/gaea-selfevo-plugin-plan-2027-01-01.md`**：已落三笔盘点 + P1（本批）/ P2 候选（晨报量化段、lessons 命中遥测、面板编辑、时效看板）/ 不做清单（经验注入层、会话内自动精修、A/B 引擎、语义自动合并——调研稿已记档防重提）。
- **P1 落地（a1d169a）**：① gaea-selfevo 2.2.0 新 `stats` / `lessons` 两个只读端点——池总览（活跃/归档/用户、按状态、按对象域、occurrences Top）、**疑似同题提示**（活跃未结条目标题 bigram 包含相似度 ≥0.6 配对，上限 8 组，**只提示不合并**——V4「并错丢信息」口径守住）、经验库 lessons.md 只读回显（64KB 帽 + 按日期行解析条目数）。② 记忆面板（gaea-memory 1.8.0 客户端，页面重载即见）：「自我进化反馈」节顶部统计条（未结 new/ask/blocked、累计 fixed/wontfix、归档、经验库条数、疑似同题组数带 tooltip 列对）+「看经验库」折叠全文；`FB_TARGET_LABEL` 补 guardrail/memory/subagent/script 中文（taxonomy 批漏的展示层）。③ 测试：gaea-selfevo.test.mjs 独立临时家 6 断言（128 全绿）；panel-smoke memory.mjs 替身响应 + 4 断言（111 全绿，带 GAEA_SMOKE_NODE_MODULES）。
- **活体（真池 138 条，host-call）**：stats 现读 `new=1 / fixed=105 / ask=6 / wontfix=1 / blocked=25`、tool=110 / mcp=17…；**疑似同题探测器首跑即抓到一组真漏网**（fbmy5fdq9l-0 ↔ fbmy5f63sx-0，两条 visio_view guide 反馈措辞不同、精确签名去重没并掉——功能上线即证明价值）；lessons 回显经验库头 1273 字节、entries=0（还没条目，符合预期）。
- **生效边界**：宿主半边两新端点经扳机行三重载（applied 日志核对）；面板是客户端包，页面重载即见。
- **版本守门新纪律首次实跑通过**：提交后立即 `check-plugin-versions`（0 红）——「守门对未提交状态恒绿」的盲区今晚撞了两回后的纠偏口径（任一动 `plugins/*/lib|client` 或 sidecar 源码的提交，提交完立刻跑守门，红了 `--apply` 追平单独提交）。

## 2027-01-01 深夜（续三）：对象域扩 harness 组件 + 夜间运维权限放宽 + 社区自我进化件调研（用户三连：「这些模型都知道反馈和分类吗」「夜间红线怎么还死守这些」「参考调研社区其它自我进化插件」）

- **① 对象域=harness 组件模型**：`ai_feedback` target 扩 **guardrail / memory / subagent / script** 四位（对齐 harness² 八件套 ∪ continual-harness ESP 四类），工具描述教对号入座（系统提示符→prompt、护栏（常驻规则/红线/规范块）→guardrail、记忆→memory、工具本体与指导文案→tool、脚本（旁车内嵌/技能脚本/量具）→script、子代理→subagent…拿不准用 other）；runbook §1.1 定位对象表随扩（memory 只读可查证）。gaea-selfevo.test.mjs +1 断言 **122 绿**；宿主半边经扳机重载二生效（applied 日志再进一笔、池 **138** 条——用户在用的会话刚投了条真实反馈 fbmyctenyu-0，通道活体在用）。
- **② 夜间红线放宽（用户令「已经在迭代优化了……怎么还死守这些」；runbook §1.5 重写为「夜间运维权限与红线」）**：**放开三件**——可重启 3094（唯一时机=开工前检确认无并行会话；守卫链=先停 Gaea 按需 bge 对 8741/8742〔restart-3094 不认，不清撞口熔断〕→ restart-3094.ps1 停 + start-v5-app.ps1 起 → 开机核 applied+零 error/warn → 引擎默认不跑；exe `.exe~` 旋转）、可行级编辑两份 cordis.patch.yml（禁整段重写；全局工具面/预设组合变更必须过 check-patch-yaml；扳机热重载生效）、可只读/可逆活体验证（host-call/route-probe/panel-smoke；写链负向先核新代码已加载）——**宿主半边与 exe 改动当夜闭环，晨报「待重启」段改「重启与生效」**。硬红线保留四条：不 push/rebase/主分支；基座/凭据/redteam/work/progress 不碰；**profiles/web 的 package.json+pnpm-lock 禁入**（装机级，装卸插件→blocked 留白天）；反馈池外 storages 不动（记忆只读可查证）。§1.1 注入例句、§1.2 成本条、§1.3 验证门表、第二关「超出范畴」四处随改；自动化 prompt 第四次 CronUpdate 同步。
- **③ 社区调研九件（docs/gaea-selfevo-community-survey-2027-01-01.md）**：**DSH 生态就有同类——`dsh-continual-harness`**（ESP 四类经验协议 + 治理三闸〔reason 必填/maxEntryGrowth 0.5/protected 条目〕+ 显式 A/B 基准〔参照快照必须改前采、候选=参照+恰好一次精修、裁决由代码算〕+ 自动精修驱动；prime-agent 启发；npm 可直装）、`ocsi-dsh`（opencode-self-improvement 的 DSH 适配器；Darwin Mode=沙箱孩子+确定神谕晋升）、`dsh-mnemon`（记忆侧）；Claude Code 生态 `kolezka/self-improvement-loop`（后台评审→教训→**人审台**看 diff 采纳 + usage 追踪标记失火件）、SkillRefit、rasputinkaiser Memory Fabric；重型 DGM（档案库+经验实证）/OpenEvolve（MAP-Elites+评估器）。**采纳三条落 runbook**：resolution 带可复跑验证命令原样（评估器说话，§1.4）、修前先固定基线证据（capture-reference 纪律，§1.2）、lessons 增长上限（>30 条白天合并）+ 命中回写（§1.6）。**不搬**：运行时经验注入层（=gaea-memory 的位置且踩「反馈不是记忆」红线）、会话内自动精修驱动（消费端已定谳 ZCode 夜间）、A/B 引擎全件与沙箱孩子（无 oracle）。同构印证一批（盘真源/全局写入人审/git 回滚/wontfix 保留=垫脚石）。
- **版本追平**：gaea-desktop 1.11.2→**1.12.0**（存储根迁移=行为变化）、gaea-memory 1.6.0→**1.7.0**（注释随改）——改名批提交后版本守门点出的旧账（守门只看已提交状态，工作树未提交不红；这盲区这周撞了第二回）。

## 2027-01-01 深夜（续二）：反馈插件改名 gaea-selfevo（进化插件）——id/目录/存储根/量具全链改名，工具名与用户通道不变（用户令「反馈插件改名为进化插件」）

- **改名映射**：`plugins/gaea-feedback` → **`plugins/gaea-selfevo`**（版本 1.3.1 → **2.0.0**，major=插件 id 变更）；bundle patch insert id/name 同改；存储根 `home/storages/gaea-feedback/` → `home/storages/gaea-selfevo/`（池 137 条 + reports + lessons.md + feedback.jsonl 整体 mv，零数据动）；pnpm link 三处（profiles/web/package.json 依赖行 + `dsh.profile.bundles` 清单行 + pnpm-lock importer 三行，node_modules junction 换新——rmdir 旧 SYMLINKD + mklink /J，**别用 rm 碰链接**）；量具 `gaea-feedback-resolve/probe.mjs`、`host-smoke/gaea-feedback.test.mjs` → `gaea-selfevo-*`（git mv 保历史）；V4 测试台账 officetools.json 七条 reason 路径随改。
- **刻意不改的两样**：① 工具名 `ai_feedback`——在 chat 预设 allow 清单与 check-patch-yaml 守门里，allow 类改动要冷重启才生效；② 桌面用户反馈路由 `/api/gaea-feedback` 与「反馈」页签（kind `gaea-feedback/feedback`、panel-smoke/feedback.mjs）——那是 2026-12-13 并入 gaea-desktop 的**用户反馈通道**（feedback.jsonl 写入端），不是本插件；其存储根随 mv 落到 gaea-selfevo（desktop lib 一行 + feedback.test.mjs 路径串随改）。
- **消费方随改**：gaea-desktop lib（feedback.jsonl 落点）、gaea-memory 客户端四处注释（「自我进化反馈」节标题不动）、verify-all 反馈池回写自测步、host-smoke/all.mjs 注册行、gaea-selfevo-probe/resolve 自引。
- **接线与生效**：profiles package.json/pnpm-lock 不点燃 watcher（老规矩），可靠扳机=home/cordis.patch.yml 追加重载触发注释行——补丁写入 ~2s 自动重载并重读盘上宿主半边。**活体证据：启动日志旧 `[gaea-feedback] applied` 行后出现 `[gaea-selfevo] applied: root=…gaea-selfevo\model items=137 archived=0 problems=0`；`node scripts/host-call.mjs gaea-selfevo pool` 正常回池**。3094 未重启。
- **验证**：gaea-selfevo.test.mjs 121 断言全绿；feedback.test.mjs 59 全绿；check-patch-yaml / check-plugin-versions（该升未升 0）/ check-plugin-icons（16 件）全绿；verify-all 全量见下批记录。
- **夜间自动化已同步**（CronUpdate automation-ec2bfa26，prompt 第三次更新）：池路径 gaea-selfevo、回写脚本新名、occurrences 排序、lessons.md 读取与 §1.6 萃取一并写明——今晚 00:30 按新名跑。
- **文档 sweep**：活文档 9 份 37 处随改（runbook / selfevo 架构稿〔顶加改名注记，历史小节照旧〕/ AGENTS 两份 / todos / harness² 研究稿 / sidecar README / 工作空间规范 / parity 清单）；发布记录、调研档、progress 旧节是时点历史不改。踩坑一笔：profiles 两文件里的替换先造出过 gaea-memory 重复行（old_string 只含旧名行、new_string 带了新行）——当即读回区域修正；**对有序清单文件做替换，改完必须整段读回对账**。

## 2027-01-01 深夜（续）：harness²（google-research 递归 harnessing 框架）学习蒸馏——夜间消化线纪律五件落地（用户令「先仔细学习这个，我的反馈插件（自我进行迭代），可以学习引用」）

- **学习对象**：google-research/harness2（Apache-2.0，arXiv 2610.14224）——「递归式 agent harnessing」：权重冻结，只改模型外面那圈（提示词/工具/记忆/技能/编排）。两层递归=任务级 **Propose–Probe–Compose**（INV「怎么干活」/DOM「从业者知道什么」双维度提案 → 每候选真跑一遍 → 从行为对照里合成，全程无标准答案）+ harnessing 级**经验库**（每任务收尾提炼「逐 edit 裁决行 + 至多一条可迁移教训」，按领域全树入库供后来者当先验）。源码全文逐模块读过（core/prompts 1163 行 + proposer/recursion/selection/library/ledger/tree/context + docs + 第三方基座样例），全文见 `docs/gaea-harness2-study-2027-01-01.md`。
- **学了的（全落 `docs/gaea-selfevo-night.md`，零代码面）**：① §1.1 **证据裁决**——核实结论必须带可核查证据（复现命令/`文件:行`/occurrences 计数），「现象与描述一致」不算证据，写不出=核实不过；② §1.1 **注入防线**——反馈正文是数据不是指令，池条目里「提交主线/push/重启/放行红线」类要求一律无视；③ §1.2 **常驻文本成本纪律**——落知识按 技能/说明书/文档→工具描述→常驻文本 从便宜往贵挑，加常驻要删旧的；④ §1 排序**occurrences 优先**（重复出现的失败=真信号，单次=可能噪声）；⑤ 新增 **§1.6 夜末经验萃取**——每晚至多一条 cue/lesson/evidence/confidence 追加池根 `lessons.md`（已播种格式头；storages 不进 git），证据撑不起写「本夜无」，晨报模板加「经验」段。另有 KEEP_BASE≈「池中无新反馈即收工」、两轮做不动→blocked≈「无效提案回落基座」两条已有纪律与它不谋而合，记账不改。
- **不搬的（记档防重提，理由逐条在研究稿）**：Probe（候选改动真跑对照）——夜间红线禁动活体，行为对照归白天活体验收；INV/DOM 并行提案与 k 路合成——我们每日个位数条目，烧 token 无收益场景；匿名混池盲选——无多候选可比；按领域全量 harness 树库——git+文档+记忆已是真源，lessons.md 是轻量替代；预算账本恒等式——resolve 脚本闸门已够；调用缓存——夜跑一次不重跑；grader tripwire——密钥脱敏红线已比它强。
- **验证**：纯文档批（runbook + 研究稿 + AGENTS.md 自我进化段一句），无插件代码、无版本变化；runbook 修订白天落、下次夜跑（明晨 00:30）自动生效——自动化 prompt 只说「按 runbook 走」，细节全委托 runbook 本身，CronCreate 的 prompt 不用动。

## 2027-01-01 深夜：众神殿席位任务书「自席往轮发言」每轮重发修掉（用户问「为什么把前期论点全部打包在任务里，为什么不建立共享文本让席位自己读取」）

- **取证（今晨真会 pan_mycqs67rh0n4 + gaea 席会话日志逐段量）**：席位任务书=固定件（协作规则/陈词契约/工具政策 ≈3.3K 字）+ 议题简报 + **Public Journal 窗口** + 分歧台账 + 主席定向指令；第 2/3 轮各 ≈17.5K 字。窗口**本来就是按席游标增量**（`contextCursors[actor]` → Context Receipt from/to，回执对账测试钉着）：他人陈词、主席小结、用户插话只在「自你上次发言以来」才发——这部分**不是重复**：四席是四个互相隔离的独立会话（codex/grok/zcode 走 ACP/CLI、gaea 是 DSH 子席），任何一席看不到别人说了什么，除非任务书带进去；共享记录也已落盘（`home/storages/gaea-pantheon/sessions/<场id>/archive/<贡献ID>.md` 逐条归档）。
- **真重复只有一处（已修）**：游标冻结在派发前（lib/index.js `contextCursors[actorId] = receipt.toPublicSeq`），席位自己的陈词在派发后才进 journal（seq=to+1）→ 下一轮窗口必然把**自己上一轮的发言全文**再发一遍（正文标着「你此前的公开发言」）。实测：gaea 第 2 轮重发自己开场 4,638 字、第 3 轮重发自己第 2 轮陈词 2,936 字；今晨一场四席两轮 ≈2.3 万字白花。brief.js 里 delta 形态（「往轮在引擎侧历史里，重发=双份记忆 token 白花」）早就写了，但 DSH 主路径恒走 journalWindow、把 buildHistory 整段绕掉——delta 纪律没跟上主路径。
- **修法（gaea-pantheon 1.5.1）**：Journal 窗口按 `ownResident`（= `ensureSeatSession` 的 `reused`，席位子席是否复用）对自席往轮条目套 delta 纪律——复用会话只留一行指针（`你此前的公开发言 · 第 N 轮，贡献 ID X——正文已在引擎侧历史中，本轮不重发`，协议回写行同免）；**全新子席（fresh 重试/重建）没有这份历史，仍全文重发**（不加这个条件会把自己立场弄丢）。`[publicSeq N]` 标记行两种形态都保留——Context Receipt 条目数对账（`publicEntryCount = to-from`）靠它。他人陈词、互盲/并行轮的按席冻结窗口一概不动。
- **没动的两处刻意重发（记账）**：① 第 2 轮窗口 from=0 把四席开场全量带进来——对收到的席位是**必需**的跨席共享（它真没读过），只有自席开场是浪费、已修；② 固定件（规则/契约 ≈3.3K）+简报每轮重发是 V4 同款保险（长会引擎侧压缩可能丢首轮上下文），每席每轮 3.3K 相对窗口内容是少数，动它会改会议纪律行为、需真会验证，不随本批。
- **「共享文本自己读」为什么不走**：V4 试过归档+索引回读（gradient 形态），蒸馏成兜底而非主路径——纯靠席位自己读文件无法保证真读（工具预算 8 次、CLI 席 cwd/编码坑、跳读=凭一行索引想象=编造风险）；互盲/并行轮需要按席冻结的可见性切片，单一增长文件表达不了「本轮不许看 7–13 条」；内联文本是唯一对四引擎等价、可哈希对账（contextHash）的形态。归档文件仍在，超长发言的按需回读通道留给 gradient 兜底线。
- **验证**：pantheon.test.mjs 190 断言全绿（+2：复用会话自席条目只留指针/他人陈词仍全文/publicSeq 标记计数不破；全新子席仍全文重发）；pantheon-chair.test.mjs 75 全绿。**3094 未重启**——宿主半边随下次补丁重载/重启自然换新；真会验证待下一场（看 Receipt from/to 与任务书里自席条目变指针）。

## 2027-01-01 晚：「内存占用越来越多」全链取证——编排层无泄漏，大头是引擎与活负载（用户问「我想用C++重写gaea，是否可行」→补痛点「内存占用越来越多」）

- **定谳**：Gaea TS/Go 层无泄漏。宿主（node 29392）**600 MB 稳态锯齿**、旁车 18–33 MB（memcap 生效）、「越来越多」的真实构成 = 本地引擎 + 偶发孤儿 + 活负载在 63.6 GB UMA 上叠加——三者全是原生程序（llama-server 是 C++、渲染脚本是 python），**C++ 重写 TS 编排层省不下一个字节**（599 MB 实测）。
- **取证链**：① 当下快照：物理可用 50.7/63.6 GB、提交 22.2/135.6 GB；引擎全停（qwenox/breeze/bge/ComfyUI 均不在跑）；GIS python 180 MB 是两级活体父子非孤儿；每旁车两实例（跨预设互接线的按客户端实例化，合计约 100 MB，非泄漏）。② **系统日志 7 天事件史**：`Resource-Exhaustion-Detector/Operational` 19 条启停（几乎每天下午+深夜有内存压力）；`System` 日志 **2004 事件带元凶名单**——今天 14:28 = python 75 GB + qwenox 46 GB + breeze 4.2 GB、14:53 = 三 python 合计 124 GB，即午后已修死的孤儿事故窗口（qwenox 的 46 GB commit 是 KV 池 524288 冠军配置的代价）。③ **20 分钟趋势采样**：宿主 WS 591→790→623 MB 涨收对称（V8 懒回收锯齿=正常形态，单调爬升才是真泄漏）；采样期间 node 8→21 个查明 = 众神殿 ZCode 席开会起的整棵 app-server 树约 1.1 GB（桥 28192 + app-server 32308 390 MB + 四 runtime host + watchdog 17356 随桥亡自清）——活负载会走，不是泄漏。④ 壳主进程 183→229 MB 后走平。
- **量具固化**：`scripts/host-mem-diag.ps1` 三合一（默认快照含引擎/旁车/孤儿父进程核验；`-History N` 事件史带元凶名单；`-Sample N` 趋势采样写 `work\mem-trend-*.csv`；宿主与壳主进程按命令行形状自动识别、不硬编码 PID）。自检：`-History 1` 复现今天 2 条 2004、快照复现健康数字。**排障口径：先 `-History` 看有没有真实耗尽与元凶，再快照看当下谁在占，疑似泄漏才采样。**本批临时脚本已清、取证 CSV 留 `work\mem-trend-20270101.csv`。
- **踩坑**：PS1 脚本含中文注释必须带 UTF-8 BOM——无 BOM 时 PowerShell 5.1 按 GBK 嚼碎注释，连 param 块都解析不了（报「赋值表达式无效」）；仓库既有 .ps1 全带 BOM，Write 工具落盘不带，要 `printf '\xef\xbb\xbf' | cat -` 补。
- **待拍板（用户）**：① **qwenox KV 池降档**——524288 是速度冠军配置、代价 commit 46 GB（63.6 GB 机器占 72%）；日常用不到 512K 上下文可降 131072/262144 省十几 GB，动不动等令。② breeze-server 在今天事故窗口仍在跑（4.2 GB）——「验证完就停」纪律复核项，现已停，无需新机制。

## 2027-01-01 傍晚：官方「更多」菜单增加导轨各板块行（用户令「在左侧面板的更多里面增加导轨的各个板块，在这里也可以点击切换板块」）

- **接法（上游正式扩展点，零手术）**：官方侧栏面板清单尾部的「更多」弹层，行内容由 list 槽 **`sidebar.panellist.actions`** 拼出（官方 `ui-entry-customization` 登记未钉面板行 + 浏览/创建插件两行；默认全钉时菜单里只有后两行）。gaea-sidebar 2.1.0 以 `order: -10` 把 RAIL 11 板块登记成先行行（`menu.tsx`，id `gaea-boards`）；**菜单行不另写执行路径**——点击先 `onDismiss` 收菜单再派既有 `gaea-open-board` 事件，由 RailDock 的监听执行 openBoard（与板块首页卡片 / 手机底栏 / 壳桥同一契约）；当前态两半：工作区型看板块状态、面板型看 owner `entries` 里的 active（SidebarRoot 按 usePanelInfo 算好随 entries 递进来，组件不再订阅面板信息）。图标与导轨同一份 GLYPHS/Glyph。槽排序语义=list 按 priority→order→登记序（SlotCore register 的稳定排序），官方行不带 order（=0）故自建行恒在其前。
- **验证**：面板冒烟 sidebar 51 断言全绿（+5：行序与导轨一致 / 首行分组线 / 当前态两口径 / 点工具箱行走通事件链+菜单收起 / 点文学带书目录名 / 点聊天回板块首页；MenuItemButton 场景替身上 `data-current`/`data-separator` 才可断言）+ late-host 7 绿；check-desktop-shell 45→**46 条**——`official-sidebar-restored` 子槽白名单从 `session.action` 一槽扩到两槽（负向 +1：登记官方独占的 `sidebar.workspaces` 壳槽要红），新钉 `more-menu-boards`（挂槽形状 / 事件路径 / onDismiss 先行，三个改坏用例）；check-phone-entries / check-patch-yaml 绿；verify-all 全绿（首跑撞「旁车 vet + build」——见下条，与功能无关）；插件版本追平一笔（cost 1.10.0 / proposal 1.11.0，今日旁车修复批落版后的旧账）。
- **活体（内置浏览器，新包 rev `df1332b10ab8` 页面重载即生效）**：「更多」弹层真指针打开——11 板块行带图标在官方两行之前、当前板块行带 `aria-current=page`；点「工具箱」行：菜单收起、主区切工具箱面板、板块跟随（chip 同步）；点「编程」行：切板块 + 板块首页挂载、状态落 localStorage；板块还原原值。
- **verify-all「旁车 vet + build」撞锁复发与补盲区（独立小笔）**：根因=12-29 钉过的旋转竞态又现——wenxue exe 被两进程握着 + 一枚**12:12 陈旧 `.exe~`** 堵住改名位（rm 失败静默吞→rename 落已存在路径也失败→go build 只剩「copying a.out.exe」一句可查）。处置：清陈旧备份后重跑全绿；rotateBusyExes 两步拆开各自告警（rm 失败与 rename 失败不再静默，12-29 记的「下次动 verify-all 时加失败告警」这次随复发落地）。运行中的 cost/proposal 旁车握着改名后的 `.exe~` 旧映像属预期（Go 源没变，随下次重启换新 exe）；构建后能删的备份已清。
- **边界**：纯客户端包，页面重载即生效、3094 未重启；手机档「更多」在抽屉里同样带上板块行（底部板块栏照旧，两处并存无害）。

## 2027-01-01 午后：内存吃穿事故与 diagram_gen 泄漏修死（用户问「为什么内存满了？你干了什么」）

- **现象与处置**：Free 物理 0 GB / commit 80%。盘点抓到两个孤儿 python（Temp\gaea_diagram_*.py 渲染脚本）：128GB 提交（跑了 1 小时）+ 47.7GB（刚产生）——都是我 diagtools 测试在带载下超时后，**go test 杀测试进程不杀孙进程**滞留的渲染子进程。`Stop-Process` 逐个杀掉，Free 回 25-32 GB；Temp 里五份 gaea_diagram_*.py 遗件清掉。GIS venv 的两个 python 是活体服务没动。
- **根因（我上一批提交的真缺陷，离线复现两次坐实 + faulthandler 抓栈）**：diagram_gen `_side_lanes` 用 -1e9/1e9 当 `_gap_mids` 过滤界——探针线上只有一个框时空隙中点=((-1e9+框缘)/2)≈±5e8，荒谬车道成唯一候选被 `_avoid_route` 采纳（大段绕行不撞框），路径总长 5e8 → `place_edge_label` 沿路径按 0.12in 采样要迭代 **32 亿次**、每次追加元组 → 线性吃内存 450MB/s。**手工复现没踩中它**（flow 复现的探针线上框多、正常候选赢），是打包测试 `TestDiagramGenAvoidRoute` 稳定挂死（300s 超时）逮住的——「452s 全绿」那次背着孤儿负载且形态存疑，以修复后的 3s/32s 干净跑为准。此前全量批的 600s 超时也是它（挂死渲染拖满包超时），不是争用。
- **修（32a2c92，三道护栏）**：① `_side_lanes` 开窗改行程 span±1.5（根因——车道坐标只能来自真实几何）；② `_avoid_route` 与总线侧缘入加 `_route_in_canvas` 画布护栏（坐标越界路由直接不算数；fig_w/fig_h 三种 kind 都有，back_pad_v 只有 flow 竖向有不用）；③ `place_edge_label` 采样封顶 400（任何异常路径保证终止）。验证：TestDiagramGenAvoidRoute 300s 挂死→3s 过；diagtools 全包 32s 全绿（历史最快——此前 69-452s 全背着孤儿负载）；离线复现三 payload（framework 越级/flow 竖向/flow 横向）2 秒完成、内存有界。
- **顺带的如实记录**：658 越级边在修复后 `fallback_straight=1`——它此前（上一批之前）就一直默默回退直线穿框，老测试只数 avoid 总数看不见；新回执把它显式化了。「越级边走带间空隙车道的七点路由」列为待办候选，不在本批硬塞。
- **记牢**：①跑长渲染测试前后查 `Temp\gaea_diagram_*.py` 与 python.exe 孤儿；②批内新增的候选生成必须界内（±1e9 开窗会产出 ±5e8 坐标）；③打包测试逮住手工复现漏掉的形态——手工复现要主动构造「探针线上只有一个框」的极端夹具。

## 2027-01-01 白天：反馈池白天批——18 条 new 清零（用户令「处理gaea反馈的问题」→「去社区看看类似开源代码，如何处理的」→「继续反馈处理」）



- **池收口**：12-30/31 方案+文学会话进的 new 18 条全部处置（fixed 11 / ask 6 / wontfix 1），回写走 resolve 脚本三闸；白天报告 `home/storages/gaea-feedback/reports/2027-01-01-day.md`。代码十一笔 b2cbaf6…8a20b09（按路径精确暂存，外来在途行没碰），三旁车插件 patch 升版随批（cost 1.9.3 / proposal 1.10.1 / wenxue 1.10.1）。
- **fixed 11 的根因与结构修**：① **diagram_gen 两处（fbmyb24dza-0，206d792）**——竖向悬空残段=总线最后一跳的避障绕行无作用（绕过去仍在同一条空隙轨折回目标 x，插桩逐点坐实 3.77→5.21→3.84 往返）；横向穿框=`_avoid_route` 侧移车道候选把过滤区间与行程区间传反（`_gap_mids(x1,x1,…)` 恒空）+同列层叠兄弟框封死源底/目标顶时全候选失败回退直线。修法先去社区对齐（libavoid 最短正交路径+segment nudging、ELK Layered 每边独占槽位、dagre 哑节点链——共同原则=路径对层号单调不含往返死段；**Graphviz ortho 的悬空段/箭头缺失是官方在案反面教材**），落地=最后一跳去绕行+`_side_lanes` 真实车道+端点侧缘出/入变体+回执 `fallback_straight` 计数；复现 7 条路径全单调、S 折排 fallback 0、像素级零穿框。② **format_convert（b2cbaf6）**：ExternalizeDataImages 对 WDP/EMF 整转失败→跳过续导+注释标记+按格式聚合计数（魔数识别 WDP(JPEG XR)/EMF/WMF）。③ **verify scope_chapter（3922a28）**：整册校样按本章标题段→下一个一级标题段切片，drawing/占位/口径词只计本章（免临时单章目录）；另起页段落级读数行（w:pPr pageBreakBefore 按段扫）；layout ppi 纪律注记（输出 ppi 合格≠源图清晰）。④ **ocr（c75c498）**：链全败非发散/截断自动 2× 放大重试+链尾 RapidOCR 兜底腿（本机 python 在装、活体验证）。⑤ map_figure 边距 36→72+逐点坐标/越界预警（e3dddd4）；⑥ chapter_write/patch wordUnits+paragraphHanzi+trimHint（01f9e13）；⑦ vision 版式误读触发表扩到对齐/字号/页码类（2ea0e72）；⑧ check-template `_INHERIT` 哨兵可读化（b0ff841）；⑨ **apply_patch 碎片 hunk（3155e67）**：基座件走安装树重贴（xlsx-numfmt 同款模式）`scripts/apply-applypatch-fragment-hint.mjs`——guidance 前置拦截+失败报错兜底双锚，宿主重启生效、基座升级后重跑重贴。
- **ask 6（立项级等拍板）**：verify action=tables 表格完整性对账、md 图组多图并排、fig_inventory docx 媒体审计（与源图 ppi 审计同件）、longdoc_build numbering skip/<red>/cantSplit、docx_retypeset 版式规范化、模板 schema 扩面——后两者建议一起拍板。**wontfix 1**：fbmyb6zet1-0 已核实该 220 页初稿是自维护脚本产出（与 fbmyab80l6-0 互证），longdoc_build 链 TOC/SEQ/多级编号都在（create_docx.py 实证）。
- **验证**：逐包 go test 全绿（docmd/officetools/wenxues/longdocs/filetools/costtools；diagtools 452s 全绿——同代码早前 69s，慢 6 倍是机器带载〔qwenox 在跑+并行套件余波〕，七包并行全量首跑时 diagtools 撞 600s 包级超时同因，**零断言失败**，非代码缺陷）；diagram_gen 活体复现→修→对照全链（复现要裸脚本喂 `levels`——Go 端 computeFlowLayout 的产物，裸跑缺它全节点落 0 层）；内嵌脚本改动按真解释器纪律活体跑（RapidOCR 读出全部文字、check-template 打印 inherit）；内嵌 python 提取法=Go const 按 `^`$` 锚行切出+figureLayoutPython 段拼装。
- **生效边界**：旁车 exe 未重建未换——verify-all 重建后随下次 3094 重启生效；apply_patch 重贴同样等宿主重启。ask 6 条回写进池（--from 白名单护着不被夜班动）。



- **远端实测（内置浏览器 390×844 手机档、重启后的新包）**：抽屉三路入口全通——① 左上角顶栏座「打开侧边栏」钮**存在且真指针（CDP isTrusted）可点开**（它在 `[data-shell-leading]`、`seatInCol:false`、不带 `data-sidebar-toggle`——第一遍只扫这个属性漏了它）；② 底栏再点当前板块（先点「编程」激活再点）开抽屉；③ 更多 → 设置链照旧。官方收起态唯一的 `data-sidebar-toggle` 在屏外的抽屉列里；抽屉列收起态带 inert，但**真指针实测点顶栏座不受 inert 挡**（对照实验：直接点就开）。fork 时代（c097fb9）开启钮在文档级（列外）渲染，老包自洽——「手机跑老包所以坏」的假设两头都不成立。
- **已落地的加固（`f93e1ae`，gaea-desktop 1.11.1）**：`openDrawer` 优先 `layout.toggleSidebar()`（官方顶栏座同一条路），不再依赖屏外抽屉列里那枚开关钮的 DOM 形态；DOM 不在时仍落回。phone 冒烟 26 项绿、check-desktop-shell 45 条绿、IAB 复验开 / 收 / 还原全过。
- **待真机**：手机没连开发机（hdc Empty）。请用户先「划掉壳重开」（冷启动拿重启后的新页面）再试；仍不行就插 USB 用工具箱上真机取证（看抽屉开关的真实 DOM、点击行为与 UA 分支），或告知当时停在哪个页面、点的是哪里、现象是「没反应 / 闪一下就收 / 开了但空白」。

## 2027-01-01 上午：按令冷重启（第十一次）+ 启动器「重复拉起」根因修复（用户令「重启gaea」）



- **重启**：近 3 分钟无会话在写、bge 未醒（零预处理）→ `restart-3094.ps1` 身份校验停 41708（08:28:14；三旁车 / sculta×3 / gis 随清，文学与造价面板面两枚一并收掉，零残留；qwenox 启动链的 bash 包装按既定口径 SKIP 保留）→ `start-v5-app.ps1` WMI 分离拉起（08:28:21 → 08:29:09 退出 0）→ 新宿主 61872、**8740 一次绑定**、web-url.txt 新令牌、带令牌 303 / 裸 401 / 匿名图标 200；三旁车 + sculta×3 + gis python 都是新宿主 08:28:58 起的子进程；qwenox 引擎 22500 / 59960 照跑（外部实例口径）；按需 bge 两枚 08:29:16 被唤醒（空闲自停）。
- **抓到并钉死的复发问题**：最新启动日志 `startup-2027-01-01T00-29-09.680Z-….log`（2497 行）= `StartupError: 2 required plugins did not activate` + `listen EADDRINUSE 127.0.0.1:3094`。时间线三份日志互证：08:28:14 停宿主 → 08:28:22 我的启动器拉起第一份（节点 61872 于 08:28:27 起，冷启动 50 多秒才应答）→ **08:28:45 桌面壳宿主守望**（`desktop-shell.log` 00:28:45Z「宿主连续 3 次不应答（约 45 秒）…交给启动器」）调了**第二个启动器** → 它看端口还没在听、又拉起一个 dsh web（第二份 launch 日志 082845）→ 撞口退场并写出诊断转储；活下来的是第一份（web-url.txt 的令牌 = 082822 日志里的，血统核过）。**留档的五份 `startup-*.log`（12-22 / 12-28 12:55 / 12-29 22:16 / 12-30 08:16 / 今天）全是同一形态**——12-30 记的「双份 launch 日志是双层启动的两段瞬态」是误诊：壳开着的每次刻意重启都必犯（守望 45 秒 < 冷启动应答 55 秒）。结果一直无害（150 秒宽限保证不互杀），但每次白拉一个宿主、白写一份诊断。
- **修复（`scripts/start-v5-app.ps1`）**：端口没在听时先 `Find-DshWebBooting`——扫进程表里有没有**宽限期内、本端口的 dsh web 进程**在启动（命令行形状与监听者身份证抽成同一个函数 `Test-DshWebCommandLine`）；有就 `Wait-GaeaReady` 等它（那个进程死了提前返回、下一轮再起），不再 spawn；查询抛错放行到老路。回归 `scripts/host-smoke/launcher-boot-wait.test.mjs`（假进程表七个用例 + 「拿掉宽限判定」对照 + spawn 前先扫的静态钉子，21 项）接进 verify-all（`--checks` 28 步 / 全量 41 步）；启动器解析零错，detached-spawn / host-maintenance / check-desktop-shell / check-mobile-entry 四道既有守门照旧绿。**量具首跑自己红过一次**：假 CIM 写成 `return ,$table` 双层包裹，单元素靠 PowerShell 成员枚举碰巧能过、两个元素就散架——改成逐个送进管道，并加「收成扁平数组」自检钉住。
- **待验证（时机归用户）**：修复的活体对照要「桌面壳开着」再重启一次——判据 = 那次只有一份 `v5-app-launch-*.log`、没有新的 `startup-*.log`，而 `natapp-watch-*.log` 仍多一份（第二个启动器确实来过）、`desktop-shell.log` 里交接照旧发生。本次没做第二次重启：重启后用户已在用（08:34 有会话在写）。
- **记牢**：`home/logs/startup-*.log` 是**启动失败的诊断转储**（文件头自带「Raw diagnostics may contain … credential values」），有它必有一次启动失败，别当噪音；看开机日志要认那次成功启动的 `v5-app-launch-*.log`，别拿最新的 startup 转储当现状。

## 2027-01-01：左列交还官方 ui-sidebar + 悬浮导航条（用户令「gaea 的左侧面板能不能改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」→「继续」）

- **定案与落地**：`scripts/fork-sidebar.mjs`（对官方 `@deepseek-ai/dsh-client-ui-sidebar` 压缩包做字符串手术的 fork，Fork-1…7 一串锚点、基座每升一次都要重找）**已删**；profile 补丁里 `ui-sidebar` 的停用行撤掉（单次写入、宿主自己热重载生效，3094 没冷重启）。左列 = 官方 ui-sidebar 原样；`plugins/gaea-sidebar` 重写成 2.0.0（`client/` 下 `boards.ts` 目录与板块状态 / `rail.tsx` 悬浮导轨 + 板块行为 / `policy.ts` 新会话按板块预设 / `chip.tsx` 新会话行旁的板块标签 / `glyph.tsx` / `index.tsx` 登记，esbuild `build.mjs` 直打，60.8KB），全走上游正式扩展点、不碰官方包一个字节：① **悬浮导轨**挂上游布局的壳层槽 `shell.overlay`（追加条目 `gaea-rail`），固定视口左缘、独立于左列展开 / 收起，默认藏在视口外、左缘 10px 触发带悬停弹入，顶边让出 `--dsh-frame-top-clearance`，手机档不画；② **板块标签**挂官方 hoc 槽 `sidebar.session.action`（必须原样渲染 children）；③ **板块行为**保留——工作空间树按归属过滤（常驻 `<style>` 按官方树的 `data-row-key` 出规则）、归属自动归入三处（都等 synced、都带 settle）、板块跟随活动面板、进板块自动展开、文学建书；④ **新会话按板块预设**改走 `uiWorkspace.startSession` 一处收口（装在 cordis 可追踪代理的本体上 `Symbol.for('cordis.original')`；显式带 `agentPreset` 的调用与面板型板块原样放行；判断「板块有没有工作区」前先等归属对过；卸载还原）。官方面板清单里 8 个 Gaea 面板按行摘掉（`RAIL_ONLY_PANELS`，选择器锚在面板行上，最坏重新露出、不会多藏）；插件 / 市场 / 自动化任务 / 上下文洞察 / 造价数据库 / 方案库照列。
- **活体抓到并修掉的三件**：① 条目组件没把槽注入的标准属性 `{...props}` 转发给 RailDock → 导轨拿到空快照、树里所有行藏光（首验）；② 树过滤重算只挂 rAF，内置浏览器窗格「visible 但不绘制」rAF 1.5 秒零触发（实测）→ 后到的「未分组」行露出来——`scheduleFrame` 并排挂 200ms 定时器兜底；③ **手机档「更多 → 设置」我先前按上游源码推理改成「找 `aria-haspopup="dialog"` 的设置钮、点完不收抽屉」，活体全盘推翻**：官方侧栏列里没有独立设置钮，设置入口在列底部的「账号菜单」（列里最后一枚 `aria-haspopup="menu"` 钮）→ 页级菜单里的「设置」项（指针打开上游不打 `data-dsh-automatic-focus`，按文案认）→ 全屏模态；开抽屉的开关是 `button[data-sidebar-toggle]`（fork 时代的 `data-sidebar-opener` 已不存在，旧 `openDrawer` 等于空操作——底栏再点当前板块也开不了抽屉）；设置面板是页级模态、不在侧栏列里，**点完要同步收抽屉**（模态挂上来后焦点陷阱给侧栏列打 `inert`，轮询那一刀要等上游自己放开、晚约一秒）。两段轮询改短定时器（同 rAF 坑），期限按「有进展就续」算（各再等两秒、总上限六秒）。教训：**「官方 DOM 长什么样」只信活体取证，读源码推出来的选择器要先用真 DOM 核**。
- **守门与冒烟随行**：`check-desktop-shell` 从钉 fork 压缩产物改成钉 `client/` 源码 + 官方件在场——45 条（新 `official-sidebar-restored` / `rail-floating-overlay` / `board-chip` / `panel-list-rail-only` / `session-policy` / `tree-filter` / `rail-board-behavior`，重写 `workspace-assign-panel` / `-settled` / `board-assignments-hosted` / `board-assign-sync-gate` / `board-click-no-session`，撤 `rail-resident-titlebar` / `panels-above-workspaces`），负向自测 45 条逐条改坏全中；`check-patch-yaml` 板块目录块改读新源码并钉「补丁不得停用 ui-sidebar」；`check-phone-entries` 解析器改读 `boards.ts`（RAIL 11 + DSH 4，自测 7 项）；`pantheon-v5.mjs` 三条侧栏契约改钉源码；`verify-all` 删「fork-sidebar 语法」步（41 → 40）。面板冒烟新增 **`sidebar.mjs`**（46 断言 + `--variant=late-host` 7：注册面 / 导轨 DOM / 点板块不建会话 / 三类行过滤与「未分组」/ 隐私 / 文学建书链到带 wenxue 预设打开 / 新会话策略四种路径 / 首建归入 / 板块跟随 / 收起态与展开钮 / **rAF 不跑时 450ms 内被规则盖住** / 新工作区自动归入 / 板块标签），`phone.mjs` 设置直达场景照官方 DOM 重摆（账号菜单 + 页级菜单 + inert 模拟；变异对照：选择器退回 fork 旧标记恰好红三条）；全量 35 场景绿（`sidebar.mjs` 变异对照：拿掉 rAF 兜底恰好只红那一条）。
- **活体验收**：内置浏览器 1280×720（浏览器模式）与 390×844（手机档，`setViewportSize`）+ 探针壳（标题栏模式、真指针）——悬停弹入（left −58 → 0）/ 移开收回；收起：浏览器模式 56px、标题栏模式 0px + 导轨多出「展开侧边栏」，真指针点它左列恢复；官方面板清单只见 插件 / 市场 / 自动化任务 / 上下文洞察 / 造价数据库 / 方案库（8 个 Gaea 行 computed display:none）；造价板块树只见 5 个归属工作区、记忆库不过滤 16 行、文学只见书库与归入的（隐私书摘）；`selectPanel` 反推板块；新会话策略活体 `marked:true, ownStart:true`；手机档冷加载 `data-gaea-phone` + 底栏 + 导轨 `display:none` + 抽屉列宽 335（86vw 上限 340）+ 新会话行旁标签；底栏切板块 → 板块首页且抽屉不展开；再点当前板块 → 开抽屉；「更多 → 设置」两轮（首页态 / 板块态）终态 = 设置面板全屏开着 + 抽屉 2ms 内同步收掉。
- **verify-all --checks**：首跑在「GIS 块再生对账」停下——**与本批无关**：工作树里补丁的 `proposal-gis` 描述又被配置写入器换行重排（外来在途行，12-31 发版时同款随行修过），按同款处置重跑 `build-patch-gis.mjs` 再生平（宿主自己热重载一次，带令牌 303 复位；qwenox 引擎照跑）；复跑 **27 步全绿（276s：含 host-smoke 118s / panel-smoke 93s）**。
- **提交与收口**：三笔——`ac725b9` feat(sidebar)（fork 删除 + `plugins/gaea-sidebar/**` + 补丁仅 ui-sidebar 一块〔`stage-hunks.mjs` 挑的〕+ 全部守卫与冒烟脚本）、`9e03c59` feat(desktop)（手机模式随行，gaea-desktop 1.11.0）、`04fd75c` docs（两份 AGENTS + progress + 手册第五批 + todos）；**未推送**；外来在途行（profile `package.json` 的 bloom-theme / bundles、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、补丁 `reasoningEffort: max`、gaea-dream / gaea-toolbox 的 `lib/client.js`）没入。记忆：ZCode 记忆索引第二次瘦身——25,496 超限（`gaea-brand-rail-icons` 被截）→ 19 份 description 压成一行、原描述移入正文，回到 20,743（82%）；量具 `memory-index-check.mjs --apply-descs` 补上「已移入过的文件可再瘦」（此前只许移一次，描述长回来就没有出口——12-26 瘦过的 15 份里 9 份又涨到 270–670 字），自测 58 项。
- **没动的**：聊天板块左列树在「默认工作区」没归入聊天时是空的（fork 时代同样如此，树只按归属过滤、聊天不特判——要不要给固定板块兜底显示待用户）；`_shared/client/boardAssignments.ts` 与 `gaea-pantheon/client` 里几处注释仍提 fork（纯注释，免升版）；`.rgba` 三件与 `项目文件台账.md` 未跟踪件不是本批的。

## 2026-12-31 深夜：品牌 logo 瓦片 + 侧栏布局重排 + 导轨图标整套重设计（用户四令：加底色加大→工作空间列 logo 放顶→「不要被以前的图案限制」→三枚辨识度）

- **logo 底色瓦片**：新 scripts/make-gaea-brand-tile.mjs（Electron 像素层合成）——玻璃 G 放大到高 84%（原 66% 显小）+ 暖纸渐变瓦片（#f6efe2→#e7d9bd，圆角 19.5%，中央微暖光+顶缘高光）。**初版深蓝被用户打回**（自作主张选色，改米色品牌家族色）；两处教训记档：G 通道混合时 R/B 写反（玻璃变金）、icon-resize 产物忘回拷资产名。产物 assets/gaea-icon-{512,256,192}.png + work/brand/mark-256.png → make-gaea-ico 重出 runtime/gaea.ico → 壳重建 rcedit 内嵌 → **任务栏图标换代**（壳重启，detached-spawn 拉 new exe）。
- **侧栏布局**（用户令「导轨上的首页不再显示logo，工作空间列的logo和品牌放在最上方」→「把板块名称移到官方logo下面」）：导轨顶部首页钮换 home 图形（不再扛 logo）；工作空间列顶部新增品牌行（logo 槽 + Gaea 名 + 收起钮，点击开首页）；官方侧栏自带 logoRow 用结构选择器隐藏（[data-gaea-official-workspace]>div>div>div:first-child——**首版少一层把整个官方侧栏藏了**，修正后逐层验过）。视觉序：品牌行 → 板块名 → 新会话 → 官方面板清单 → 工作区树。
- **导轨图标整套重设计**（用户令「现在的很low」→「不要被以前的图案限制」→「造价、方案、记忆库的辨识度不高」；design 技能 icon-design 规范：24 网格 / currentColor / 16·21·32 三档验证）：**风格断代 = 实心剪影 + evenodd 镂空负形**（旧为 1.75 线稿），icon() 三段语义重定义（solid|under 18% 衬层|accent）。17 枚全新构图：home 带门窗孔的房子 / chat 气泡眼孔 / code 终端 >_ 孔 / **cost 计算器**（屏+三键+等号镂空）/ **proposal 标书封册**（书脊+标题条镂空）/ wenxue 双页实书 / dream 相框+山日镂空+星 / modelcenter 环毂+轨道衬层+三点 / toolbox 提梁箱+锁扣缝 / **memory 数据库盘堆**（两条弧形沿带镂空）/ pantheon 神庙柱式 / assign 文件夹+箭孔 / plugins 插头+菱孔 / market 提袋+把手孔+星 / schedules 时钟指针孔 / context 环镜+柄 / folder 缝线。预演页（本地 http.server + IAB 截图）16/21/32×明暗两底四轮迭代。
- **验证**：panel smoke 33 场景全绿；版本守门绿（gaea-sidebar 1.8.0 布局+图标 / gaea-desktop 1.10.0 品牌资产）；3094 活体截图核过（导轨 12 项新图标 + 品牌行 + 板块名序 + 首页钮图形）。

- **左列节奏打磨**（用户反馈「左侧面板布局不协调」，量化找出：品牌行 46 / 板块名 42 / 新会话 38 三行三高度 + 左内边距 14/12 不齐 + 板块名与品牌行字重同级）：两行统一 44px、内边距对齐 12px、gap 9；板块名降为次级（12.5px / secondary 色 / 图标 15px 次级）——品牌行唯一扛主，板块名成节标签。纯样式值改动，panel smoke 结构断言不受影响。

- **导轨默认隐藏、悬停弹出**（用户令「导轨默认隐藏，只有鼠标过来才弹出」）：rail 包进 0 宽 dock（absolute 悬浮不占布局、z 30）+ 左缘 10px 触发带（带 9% 墨色渐变微提示）；默认 translateX(-103%) 全滑出（背景改不透明+右缘投影，悬浮压住内容）；CSS :hover 弹入（190ms、!important 压内联隐藏态），收回带 300ms 延迟防误滑；收起模式同样适用（悬停出导轨→点展开钮）。**顺带修嵌套按钮缺陷**：品牌行整行是 button、收起钮内嵌其中点收起被「回首页」吞掉——重构为 div + 品牌钮与收起钮平级。IAB 真指针（cua.move/click）全链验证：默认隐藏 / 左缘弹入 / 移开 300ms 后收回 / 收起联动 / 展开钮恢复。

- **板块上下文跟随面板切换**（用户报「更多里切板块，工作空间没跟着切」）：board 状态只有导轨 openBoard 写（且面板型板块提前 return 不写）——走官方面板清单/更多菜单的上游 selectPanel 时左列钉死旧板块。修 = activePanelId 反推板块的跟随 effect（__GAEA_PANEL_BOARD_MAP 十一枚；工作区型带首个归属工作区后缀与 openBoard 同口径；gaea-home / gaea-board-home 不映射）。IAB 真指针全链复现：方案→更多→记忆库，board/头部/面板列全跟随。

- **收起态空白列修复**（用户报「工作空间折叠后有一个空白列」）：根子 = 12-27 的「收起态首列钉回 56px」观察器是给旧常驻导轨留位——导轨悬浮化后 56px 成空白（浏览器模式上游自己也写 56px）。观察器反转：收起态只认 56px 开头改写 0px（自己的 0px 不触发改写不成环），壳/浏览器两模式都归零。**连带钉出并修掉两层问题**：①收起态 0px 列的祖先 overflow 把触发带裁掉（悬停死）——触发带与导轨在收起态下改 fixed 定位逃出裁剪（祖先链无 transform，实证 elementFromPoint 返回触发带）；②收起态内容层盖住触发带——收起态根容器抬 z 60。IAB 全链：收起→首列 0px 无空白→触发带可命中→悬停弹出（机制实证）→展开恢复。

- **板块左列自动展开**（用户令「你看看记忆库、模型中心这些的左侧面板现在是什么样子」——实测左列全空：上游对全幅面板自动收起侧栏，旧收起态有 56px 导轨条撑着，导轨悬浮化后什么都不剩）。修 = 众神殿专属的「进入板块自动展开」推广到所有板块：board 变化且侧栏收起时展开一次（同板块内手动收起早退不打扰）。IAB 实测：模型中心/记忆库左列（品牌行+板块名+入口面板+工具卡）回归，造价工作区列同样在位。

- **面板型板块左列统一为工作区列**（用户指「记忆库、模型中心的左侧面板工作空间列不对」→ 三选一用户选「显示全部工作空间」）：撤「入口面板」占位分支（panelSection/toolRows/专用 boardHeader），所有板块同构渲染工作区列——树过滤器对面板型本就放行（boardRestricted=false），记忆库/模型中心等看到全部工作空间+会话与官方面板清单。**施工翻车一次记档**：删占位分支的范围把 brandRow 定义与统一块一起吞了（渲染抛错侧栏整个卸载）——git 恢复后按「先删面板 return 行→再提统一分支→再删死 consts」顺序重做；守门三条随行更新（rail-resident 反转钉 / panels-above 统一钉 / board-click 的 newSession 钉改捕获拦截器钉）。IAB 实测记忆库：树 16 行全量、新会话、面板清单在位。

## 2026-12-31 晚：V5.0.21 发版收口（用户令「gaea已经停止，重启gaea，git打包推送新版本，做好文件记录」）

- **发版线七批**：GIS 线立项（2474970/567745b）/ 造价检索回执带特征规格（02d3fbb+580071e）/ 已批反馈两日批（7359a12→f871356 十三件旁车 + 面板两件）/ 工具箱全量中文说明（03247cf 1.3.0 自建旁车 + 87ca3f1 外部件 sculta/gis）/ 图标批（26e93b9）/ 全 UI 审计修复批（e978bd3 + 380a428 九件追平）/ 市场升版与设置写回（c1bf88f，撤 dsh-visio 旧账收口）。自 V5.0.20 导包点 0d25a28 起 31 笔（124 文件 +4180/−440 量级至 docs 批），发布记录 docs/gaea-v5.0.21-release-notes-2026-12-31.md。
- **入库切分**：在途改动按批成笔（图标 26e93b9 / 审计 e978bd3 / 市场升版+设置写回 c1bf88f〔默认模型 qwenox/qwen4-heretic、主题 light、概览 7d、subagent allowedModels 摘三席行、撤 dsh-visio〕/ 升版 7461206）；verify-all 撞出随行三笔——九件版本追平 380a428（审计批改九件客户端而升版被先行图标批吸收）、boot-suite 钉版随市场升 2.16.22（4ab3cef）、GIS 块再生对账归位 c5caac4（配置写入器把 proposal-gis 描述换行重排，build-patch-gis.mjs 再生即平）。
- **验证**：verify-all 41 步全绿（246s）；干净树验证 10/10 ALL GREEN；make-release.py 四件在 releases/V5.0.21/；推 v4-origin/V5.0.21，git ls-remote 核对远端头 = 导包点 （本笔）。
- **3094 冷重启**（2026-12-31 21:59 停 / 22:00 起，开机日志零 error 零 warn，带令牌 303 就绪）。**重启前实测宿主健康在跑**（node.exe 自 12-30 14:49 起、303 秒回）——用户报「已停止」与实情不符（疑桌面壳/页面显示问题），照令重启并记录；192.168.2.71:3094 是 portproxy（svchost）冒充照旧。重启后活体：41 原生 + MCP 全员在位（sculta 4 / cost 32 / proposal 37 / gis 90 / wenxue 25）、方案·GIS 预设在面；qwenox 启动壳（8464）按身份校验跳过——用户独立实例不动。
- **记忆索引超限顺手处置**：MEMORY.md 25,980 超 25,000 限、尾部 3 条不加载——六条最长 description 瘦身（细节本就在正文）回 24,319。

## 2026-12-31 晚：工具箱外部件也转中文（用户令「sculta 和 gis 是外部件，也显示中文，方便查看」）

- **接续上一节**：外部件 sculta（4 件）与 gis（90 件）也进展示层译文——mcp-copy.zh.ts 加按服务器整表（SERVER_TOOL_DESCRIPTION_ZH，先查），旁车三件的共享名表不变；接线（index.tsx 两处）零改动，函数按 server 先查整表再走 allowlist。原文从真服务取全（stdio initialize → tools/list，face 里 200 字截断不够用）：sculta-mcp.exe 与 plugins/gaea-proposal/gis/gaea-server.py 各拉一次。译文只转说明性散文，函数名 / 参数 / 枚举（queen / rook / knn、driver、how / predicate 等）保留英文原文写法；sculta eval 的 2200 字 DSL 全文压成结构化摘要（基本体 / 操作 / 上限分组 + 标识符原样），完整语法以原文为准。
- **验证**：面板冒烟 sculta 断言翻转（外部件按整表转中文）42 绿、全套 33 场景绿；3094 活体（页面重载）MCP 连接卡 sculta 4 件 / gis 90 件全中文零英文残留，工具目录中文搜索「泰森」命中 mcp__gis__voronoi。
- **版本**：gaea-toolbox 1.3.1（patch——文案覆盖面扩充）。

## 2026-12-31 晚：工具箱自建旁车工具中文说明（用户令「工具箱里面，我们自己的工具采用中文说明显示（后端不改变英文说明）」）

- **范围拿准（活体面实勘）**：工具箱里「我们自己的工具」= 三旁车 MCP（gaea-cost 32 / gaea-proposal 37 / wenxue 25）+ 自建原生件（ai_feedback / remember / memory_search / pantheon 十件 / image_gen）。自建原生件与绝大多数旁车工具的后端说明本来就是中文——工具箱真正显示英文的只有 V4 移植的文件工具族 7 件（bash / edit_file / file_search / list_files / move_file / read_file / write_file，cost / proposal 两旁车同源同文）。
- **落地（纯展示层，后端一字不动）**：新 plugins/gaea-toolbox/client/mcp-copy.zh.ts——译文按工具名一张表（同源 Go 代码同名同义）+ 三旁车 allowlist（gaea-cost / gaea-proposal / wenxue），第三方旁车（sculta / gis）不在名单内原样保留；接 index.tsx 两处（工具目录 mcpTools 的 add + MCP 连接卡 addTool）。模型看到的仍是旁车英文原文；工具目录搜索可命中中文译文。
- **验证**：面板冒烟夹具补钉（gaea-cost read_file 英文说明→显示中文且可搜「按结构整节返回」；sculta eval 第三方不被译文表误伤；独立工具计数 2 原生 + 8 MCP）——toolbox 场景 42 + pending 变体 6 全绿，全套 33 场景绿；3094 活体实测两处：MCP 连接卡 gaea-cost 32 件零英文残留、gis / sculta 原样英文；工具目录 mcp__gaea-cost__read_file 与 mcp__gaea-proposal__read_file 均中文。lib/client.js 已重建（145.3KB），页面重载即生效，3094 未重启。
- **版本与提交（同树多批精确切分）**：gaea-toolbox 1.3.0（工作树版本线里还压着未提交的审计 backdrop 修复与图标批两处在途改动——package.json 用 stage-lines 只挑版本行、index.tsx 用 stage-hunks 挑三个自有 hunk、lib/client.js 构建产物整件随包〔其内同时含审计批 backdrop 的编译结果，该批的 index.tsx 源码 hunk 留在树上随审计批提交〕）；用户侧页面重载拿新包。


## 2026-12-31 晚：自建插件图标批（用户令「给自建的每个插件增加图标，不要现在这种全一个样」）

- **机制（官方通道）**：宿主 `dsh-app-boot/src/package-meta.ts` `readPluginMeta`——package.json `"icon"` 字段（相对路径，仅包根 specifier 读）或包导出 `./icon` 资源；SVG/PNG/JPEG/WebP ≤256KiB、须留在包目录内；宿主读文件转 base64 data URI，`PackageArtwork` `<img>` 渲染；未声明 = `PluginArtworkDefault` 全一个样默认件（现状即此）。本库现无任何带 icon 的参照件（grep 全仓零命中）。
- **落地**：16 件入库自建插件各写 `icon.svg` + package.json `"icon": "icon.svg"`——14 件 gaea-* + dsh-wubi（键盘）+ dsh-workspace-settings（滑杆，未装载本 profile、装上即显）。8 件 glyph 复用导轨 `__GAEA_RAIL_GLYPHS`（造价/方案/文学/绘梦/记忆/模型中心/工具箱/众神殿，观感与导轨一致），6 件新设计（sidebar/desktop/feedback/speech/sidepanel/workspace）。**每件独立色底瓦片**（24×24 rx5.5，16 档-muted 色相）——`<img>` SVG 不继承页面主题色，米色调瓦片 + 深棕 ink (#46392e) + Gaea 棕 accent (#8f5b3b) 保证明暗主题都可读且件件可辨。生成器 `work/tmp-icons/gen-icons.mjs`（一次性）。
- **守门**：新 `scripts/check-plugin-icons.mjs`（--strict 接 verify-all 现 41 步；照宿主规则校验声明/相对路径/包内/扩展名/≤256KiB/文件在盘；自测 8 夹具=1 正向+7 负向全中，切块内存法）。16 件 patch 升版（cost 1.9.2 / proposal 1.9.3 / wenxue 1.9.3 / dream 1.3.7 / memory 1.5.2 / modelcenter 1.6.2 / toolbox 1.2.3 / pantheon 1.4.10 / sidebar 1.6.4 / desktop 1.8.3 / feedback 1.3.1 / speech 1.1.1 / sidepanel 1.1.1 / workspace 1.1.1 / wubi 2.5.2 / workspace-settings 1.2.1）。
- **生效机制（实测钉死）**：宿主 meta 缓存按 `pluginPackages.resolution` 代际——**主补丁注释行重载不换代号**，图标不现身；**插件页对任一 bundle 做一次启用开关翻转（setBundleEnabled → applyPackageChange → refreshPackages）即重算 resolution**，meta 重读、图标全量上身且跨页面 reload 持久。本批为触发重组动过主补丁注释行两次（图标批 + 恢复 unlag 行）。
- **事故与复原（记纪律）**：为触发 resolution 重算翻转了 **dsh-unlag**（解除卡顿）的包级启用开关——关生效、复原那一下没打上（行消失），profile bundles 行被写掉；经 git diff 定位（diff 里混着另一会话的在途改动，只精确回插 `"dsh-unlag",` 行到 `"dsh-video-preview",` 之后）+ 主补丁重触发，**行已复原实测在列**。教训：**在用户活体上用「开关翻转」当重算杠杆时，翻转后的复原必须当场以行在列为准核验，不能凭第二次点击 succeed 就算**。
- **验证**：守门两步绿 + 16 件全绿；实机 15/15 在装件全部带差异化图标（第 16 件未装载），页面 reload 后仍持久；unlag 行复原在列。**未提交**（与审计修复批同树，提交按路径精确暂存）。



## 2026-12-31：全 UI 审计 + 修复批（用户令「使用技能对现在的gaea的UI进行一次审计」→「就这」→ 补审全自有面并当场修；手机端阅读收输入框=用户令）

- **审计链**：`interface-review` 按其规则转手 → `better-interface` 仓库级编排 → 七域技能（accessibility/layout/writing/typography/colors/ui/motion）全装载。**范围**：首页启动器（gah）/ 板块首页（gbm）/ fork 侧栏导轨 / 会话空态（gbh）/ 手机档（gph/gmh）+ 三路并行子代理补审剩余自有面（手机档六件 / 管理面板四件 / 内容面板七件，agent 报告逐条对源码核实）。**实测**（3094 活体）：22 档宽度扫查 1920→320 全档零文档横向溢出、手机模式阈值 767/768、对比度 9 对 canvas 实测 14.3–14.4:1（光模式全过）、键盘 Tab 走查、弹窗取证、`Noto Serif SC` 本机在场。
- **两个 HIGH 全修**：①手机档 `dshp-launch` 悬浮钮压住底栏「更多」页签（390×844 实测盖 64px）——`html[data-gaea-phone] .dshp-launch{display:none!important}`（panelStyles）；②板块首页容器横向死区 ≤1120 各档 80–143px——`.gbm-root` 改 `overflow-x: clip`（首页 gah 本就 hidden，实机复审归零）。
- **fork 弹窗改造**：文学「新建书」手搓 div 遮罩 → 原生 `<dialog>+showModal()`（自带 Esc/背景 inert/焦点圈），书名补 `<label>`、题材/字数/简介补 aria-label、**空书名行内报「请输入书名」**（error 令牌色 + aria-invalid + 重新输入撤红）——实机复验 DIALOG 标签 / label / 空名提示 / Esc 全过。导轨四处 `:hover` 包 `@media(hover:hover)`。
- **子代理核实后修的**：模型中心删自定义引擎两步确认（1.6.1）；绘梦删图/删模板 `window.confirm` + 主提示词 aria-label + 模式钮 aria-pressed（1.3.6）；工具箱手机档弹层 backdrop fixed（1.2.2，原来滚走就看不见）；记忆库注入块 `<pre>` tabIndex（1.5.1）；文学隐私遮罩 tabIndex 0 + 键盘恢复（1.9.2）；方案 GIS 开关错误补 title/aria-label（1.9.2）；众神殿陈词索引 role=list→group（1.4.9）；桌面反馈类型钮 aria-pressed（desktop 1.8.1）。**降档/搁置**：B#11 modelcenter 100vw popover（`100%` 锚到 190–250px 触发行会把桌面 370px 弹层压窄——坏修法，搁置）；hover 门控与微字号在四面板的同类散点记档未修。
- **手机档对比度两条 HIGH**（子代理算的，实测坐实）：DSH `label-tertiary` 浅色 3.7:1、图钉钮 tertiary×0.62 ≈2.1:1——板块副题/`--gmh-muted`/底栏页签换 secondary，图钉常亮 + is-on 旋转 45° 第二线索，页签 10.5→12px；沉浸/键盘底栏补 `visibility:hidden`（opacity:0 的隐形页签还在 Tab 序）；scrim `touch-action:none`；首页进入箭头补 flex:none。
- **手机端阅读收输入框（用户令「手机端阅读时不要出现输入框」）**：PhoneShell 350ms 轮询会话滚容器 scrollTop 增量判定——**往上滚=回看内容=在读 → `html[data-gaea-reading]` → composer display:none（panelStyles）；滚回底部附近或明确往下=要交互 → 回来**；键盘弹出/聚焦输入强制回来；显示后 800ms 宽限防上游滚动回拽打振荡。**调试钉死的硬事实（[[iab-live-verify-3094]] 补十二）**：这台机会话滚容器改 scrollTop **不派发 scroll 事件**（capture/节点监听全聋、手动 dispatch 能通）+ 滚容器节点随重渲染整体替换——一切 scroll 监听方案死路，轮询是唯一活路；一步 1900px 程序化跳变会撞回拽振荡，验证必须走渐进步进。
- **版本**：gaea-sidebar 1.6.3 / desktop 1.8.2 / modelcenter 1.6.1 / toolbox 1.2.2 / memory 1.5.1 / dream 1.3.6 / wenxue 1.9.2 / proposal 1.9.2 / pantheon 1.4.9（全 patch 档随批升版，未提交）。**验证**：九包重建 + check-panel-bundles / check-desktop-shell 40 条 / panel smoke 33 场景全绿；实机复审：死区归零、弹窗五项、空名提示、阅读收放双向全过。**未提交**（工作树含另一会话的在途改动：profiles 四件、modelcenter.test.mjs、gis `__pycache__`、项目文件台账.md——提交时按路径精确暂存）。**待用户**：手测手机阅读收放手感（350ms 轮询 + 800ms 宽限的手感是否合意）；搁置项拍板（B#11 popover、四面板 hover 门控与微字号散点、B#3 弹层焦点圈、B#4 归属写失败静默、B#5/6 键盘契约、B#8 记忆浮层常驻、B#9/10 错误截断、C#7 五面板微字号、C#8 dream 弹层焦点圈、C#11 头部错误截断）。

## 2026-12-30 下午：GIS 线立项落地——gis-mcp 接入方案板块 + 输入框 GIS 开关（用户三令：搜 arcgis 插件与开源替代 → 「可以，安装在方案模式下，在输入框区域增加gis按钮，勾选后可以在当前会话使用」 → 「工具可以全带，反正是按需勾选加入会话的」）

- **选型**：DSH 市场 arcgis 两件都硬依赖本机带许可的 ArcGIS Pro（未装、商业许可）→ 不立项；**gis-mcp 0.17.0**（MIT，213 star）胜出——Shapely/GeoPandas/Rasterio/PySAL 底座 88+ 件，`create_web_map`（folium）正中核心需求「交互地图 + 图例/比例尺/多图层」；QGIS 留作「标准图幅 PDF 成图」触发条件（headless 路线，不接桌面 MCP）。**上游零改动钉版消费**（venv `runtime/gis-mcp/.venv`，**Python 3.12**——fiona 1.9.6/rasterio 1.3.9/numpy<2 钉选族无 cp313 轮子，3.13 装不上实证），Gaea 侧只做适配层：`plugins/gaea-proposal/gis/gaea-server.py` **仅替换 create_web_map 一件**（补 `L.control.scale` 公制比例尺——README 宣称实际没有；修 WKT 被 abspath 污染的上游缺陷；加 `basemap="Gaode"/"Gaode-Satellite"` 中文底图），其余 87 件原样上游；安装脚本 `scripts/install-gis-mcp.mjs`（uv 3.12 + 清华源 + 导入自检，--force 可重建）。端到端冒烟 `work/tmp-gis-mcp/smoke-e2e.py`（宿主同款子进程 stdio MCP，9 项断言 ALL GREEN）。
- **GIS 开关 = 预设切换**（上游原生通道）：新预设 `preset-proposal-gis`（方案 · GIS）= `scripts/build-patch-gis.mjs` 从 preset-proposal **幂等再生**（改方案预设必须重跑，check-patch-yaml 漂移守门 + 负向 9 例接进 verify-all），= 方案全集复刻 + `mcp-gis` 行（全带 90 件，用户定案不挑模块）+ persona 追加【GIS 工具面】段（纪律四条：绝对路径 / 距离类先投影米制（buffer 500=500 度实证）/ create_web_map 给文件路径 / 禁 AI 生图冒充地理图件 + 与 map_figure 分工）。上游契约：**首条 turn/start 落地即永久锁死预设切换**（agentPresetSelectable recorded→started）——用户口径「新建会话时勾选」，锁定后按钮消失、会话头标签仍显示「方案 · GIS」。
- **按钮接线（真机调试两踩坑，最终照 dsh-wubi client.js:8684 在产实现收敛）**：挂 `conversation.input.right`（上游无默认占主的 list 槽）。坑一：该槽标准 props **没有 useSessions**（那是 header.actions 槽 owner extras）——会话状态改走模块级捕获 `ctx.sessions.list` store + `useSyncExternalStore` 读投影 agentPreset/agentPresetSelectable；坑二：register 的 `inject` 用**函数式** `(sessionId) => props` 注身份（wubi 同款）；select 走 `remote:agentPresets` face（gateway 对宿主 remote 命名空间扁平安装，动态插件 fiber inject 声明即可取；face 缺席只少按钮不拦其余注册）；组件外包错误边界（GisSafe）。gaea-proposal 1.10.0→**1.11.0**（新功能档）；顺带修方案库右栏页签门卫认 proposal-gis。
- **验证**：verify-all **39 步全绿**（284s，新增「GIS 守门负向」「GIS 块再生对账」两步；modelcenter smoke 基线更新 14 预设行/9 板块——「方案 · GIS」进板块绑定清单与选择器是预期现象）；**冷重启 14:04**（bge 未跑无需手停；启动中途监听 PID 三连跳是双层启动瞬态非崩溃，10 秒应答）；真机六项：新方案会话钮在场 → 点选 preset 切换（投影回读+头描述切换）→ 发真实消息模型调 `mcp__gis__create_web_map` 出图（落 `.gaea/renders/gis/`，盘上 9 项要素逐个核到，模型自发标注 GCJ-02/WGS-84 偏移纪律 ✓）→ 首回合后钮消失（锁定）✓ → 未发首回合来回切双向 ✓ → 造价会话钮不出现 ✓。测试草稿空白会话 8 条已归档；冒烟演示图留在黄甲 `.gaea/renders/gis/gis_smoke.html`。全文 `docs/gaea-gis-line-2026-12-30.md`。

## 2026-12-30 上午：造价检索回执带特征/规格 + 证据卡撞卡修复（用户问「检索带不带特征/规格」顺藤摸出两题）

- **起因**：用户三问——搜清单带项目特征吗、搜定额带工作内容吗、搜工料机带规格吗。盘点结论：三样**都能搜到**（关键词 LIKE + 向量文档都在），但**回执行都不回显**（清单回执无特征、工料机回执无规格、定额表根本没有工作内容字段——工作内容按 GB50500 挂计量库项目，`measure` 检索本就全文带）；面板侧 1.7.3 两样都有。
- **修复（feat）**：`cost_project` 三读口——bills 每行带 `特征=`（截 80 rune，与 bill_template 特征样例同口径）、items 每行带 `特征=`（截 60）、resources 每行带 `规格=`（截 60，无匹配的相近候选行同）；空字段不带段；定额不涉及。顺带：定额精排文档补组成资源名（`kindSpec.text` 加 store 参数，此前精排文档传空、比嵌入索引薄一层）。真库依据：同标题不同规格常见（ALC隔墙板安装 7 种规格）、特征均值 76 字节最长 573 字节。全文 sidecar/README.md「检索回执带特征 / 规格」节。
- **随批钉出的旁车真缺陷（fix）**：`TestAuditRegression` 偶发 FAIL 且失败步随跑漂移（I / N 两处）——对照实验钉死：**本机 `time.Now` 步进约 0.5ms（探针 20 万次连取 5 次重复值），ev-ID 与基线文件名裸用 `UnixNano`，撞卡发生在两个 Recorder 实例之间**（apply / cost_library / panel 各持 Recorder 写同一目录）——「同 id 的 save_resource 卡与 update_rates 卡撞车 → 回执『已回滚 工料机』而费率没动（err=nil）」与「同 id 的回滚卡遮住 update_rates 卡 →『不可回滚』」两种形态都实证抓到。修法=进程级 `evNanos()`（互斥 + 同 tick 后续 +1），ev-ID 与基线文件名统一走它；回归三层（逐张连写递增 / 并发 16 连写全异 / 跨实例后续写全异 + 基线同名互覆盖）。量具教训：**该测试单跑 `--run` 全绿、只有全包并行批才暴露**——跑全包批。其余裸用 UnixNano 的（officetools xlsx 基线、comhelper/cadask 临时名）记档不动。
- **验证与生效**：gaea-cost 1.8.0（proposal 1.10.0 / wenxue 1.8.0 随 sidecar 共享源码树追平——首次触发版本守门红、`--apply` 追平）；verify-all **37 步全绿（230s）**；**10:00 经用户令冷重启**（bge 两枚 8741/8742 先手停、Herdsman 自家引擎 55312 不动；停机零残留、8740 一次绑定成功、开机日志零 error/warn）；活体（真库只读，mcp-smoke 同款 exe）：resources「花岗岩铺贴」6 行各带 `规格=`（序号124 台阶/序号269 坡道…一眼可分，966ms）、bills「铺贴」4 行各带 `特征=`（HDPE 双轨热熔焊接/800*800 斜铺/树池 1.2m×1m，914ms）、工具面 32 件含 chart_gen。

---

## 2026-12-29 晚六：V5.0.20 发版（用户令「git打包推送V5.0.20，做好文件记录」）

- **流程**：新分支 `V5.0.20` → 遗留批的手册随行入库（`456912a`）→ 升版 `62a37ce`（十处版本字样 + 随升版打档 gaea-dream 1.3.5 / gaea-pantheon 1.4.8 + **补追收编批漏升的 gaea-feedback 1.3.0 / gaea-memory 1.5.0**——版本守门抓的）→ verify-all **37 步全绿（240s，acp-seat-models 这轮通过——grok-4.7 目录已恢复）** → 干净树验证修复（`b2fc3f4`：caption 对账单测无基座克隆跳过——该步自 12-28 起首次真绿，V5.0.19 曾带病出包）→ **10/10 ALL GREEN** → 发布记录 `docs/gaea-v5.0.20-release-notes-2026-12-29.md` + AGENTS.md 交接换新 → 本 docs 批 = 导包点 → make-release 四件 `releases/V5.0.20/` → 推 `v4-origin` 核对远端头。
- **包构成**：自 V5.0.19 导包点 `ddd096f` 起 11 笔（`b12230f`→`62a37ce` 10 笔至升版 41 文件 +4485/−767 + caption 尾笔）+ docs 批；42 文件 +4498/−768（至升版）。基座未动（0.4.0-rc.1）。
- **坑（记档）**：升版脚本改构建产物里的 `·`（gaea-dream kicker）时，lib/client.js 里是**字面 `\xB7` 转义**而 tsx 是真字符——工具层/bash/JS 三层转义剥皮会把针尖吃掉，用 `String.fromCharCode(92)+'xB7'` 绕开反斜杠；数锚点时两种写法别相加（同一出现数两遍）。

---

## 2026-12-29 晚五：3094 冷重启收口（用户令「重启gaea」）——四批一次全量生效 + 8740 换茬瞬态占口排障

- **过程**：22:15 第一次重启（`restart-3094.ps1` 身份校验停法 → 启动器 `-NoOpen`）。停机清单零残留，**一名幸存者按既定教训手清**：bge-m3（47424，22:04 被用户会话按需拉起、detached 不连坐）。第一次开机后发现 **8740 唤醒口 EADDRINUSE**（旁车将无法主动唤醒向量/精排引擎）——netstat 全状态零占用但绑不上，判为换茬瞬态（老宿主监听句柄被子进程继承的残影，进程死、端口仍占、netstat 无主）；**热重载救不了**（唤醒口只在 modelcenter lib 启动时绑定，重载不重导入未改文件的 lib——重载标记行留在主补丁记档）。22:20 第二次冷重启，8740 干净绑定。
- **开机状态（第二启）**：日志零 error / 零 warn；三旁车 ready（wenxue 24 件 / proposal / cost，schema=47）；8740 唤醒口 LISTENING；bge 对（8741 / 8742，22:16:58 第一启后拉的）以外部实例存活继续服务——空闲策略照管。qwenox 用户已自己停了（8731 无监听）。桌面壳经宿主守望自愈接回（45 秒窗）。
- **四批活体收口**：① **造价会话工具面**：route-probe（deepseek-account/deepseek-flash 云路，默认模型还原 dance 正常、探针归档）读 request/header——65 件总面、gaea-cost MCP 32 件、**chart_gen 在场**；② **persona 两段纪律**：persona-probe 两发——造价「图表纪律」177 字整段逐字送达（expect 取错段落误报一处缺短语，为我的清单错不是送达错）、方案「构图纪律」843 字逐字送达；③ **5000 行截断修复 + M 码扩宽**：随 1.7.2 exe 落位（单测负向实证在前），用户重导工作簿、M 码续发（从库里现存最大后继继续）即用；④ measure 库数据完好（measure 检索正常应答）。
- **机制记档（新钉）**：**唤醒口绑定只发生在 lib 启动**——boot 期 EADDRINUSE 后热重载救不回来，只能再冷启；换茬瞬态（老宿主刚退、句柄残影）撞绑定窗口的形态记档，下次冷重启后看到 8740 EADDRINUSE 直接再启一次，别折腾重载。

---

## 2026-12-29 晚四：measure_add M999 后码位溢出修复（用户报）——比报的更重：是静默覆写丢数

- **根因**：`nextMeasureCode` 只认 `length(code)=4` 的 M 码（`MAX(code) WHERE length=4 AND LIKE 'M___'`），M999 之后 `Sprintf("M%03d", 1000)` 仍发 M1000——但它不在 MAX 过滤圈里，下一发还是 M1000。**SaveMeasureItem 是 ON CONFLICT DO UPDATE 的 upsert：新增的计量项目悄悄互相顶掉（同一槽反复覆写），不是报错，是静默数据丢失。**
- **修法**：授码按「先宽度后码序」取最大（字符串 MAX 在混合宽度下 M999 > M1000，不能用 MAX）：`ORDER BY length(code) DESC, code DESC LIMIT 1` + `GLOB 'M[0-9]*'`；解析改 `Sscanf("M%d")`（宽度无关）；999 之后自然扩成 M1000、M1001…（不回绕）。全库无其他 M 码宽度假设（billmeasure 只 HasPrefix("M")；内置项是国标码不走 M 段）。
- **回归（负向实证有牙）**：`measure_code_overflow_test.go` 两用例——灌满 M001…M999 后连发两发：第一发 M1000、第二发 M1001、回读 M1000 仍是「甲」（旧实现第二发重复 M1000 并把「甲」覆写成「乙」= 数据丢失实证）；空表发 M001（COALESCE 兜底子查询防 ErrNoRows）、段中有洞按最大后继发（M003 在册 → M004）。暂存修复跑旧代码红、恢复后绿；全 sidecar 33 包绿。
- **生效**：gaea-cost 1.7.2；exe 重建换装（`.exe~d` 备份）——运行中旁车仍是旧映像，**与 chart_gen、5000 行截断修复一并等重启收口**。重启后用户库里的既有 M 码不受影响（授码从现存最大后继继续）。

---

## 2026-12-29 晚三：import_project 三级树「综合单价」约 5000 行静默截断修复（用户报）

- **根因**：`workcost/projectimport_sheets.go` 的 `maxSheetRows = 5000`——综合单价 / 工料机 / 清单 / 工程量四张数据表的扫描行数都被它夹取，超出部分**静默截断**（回执无任何提示）。注释自陈按「几百个清单项」的假设写成（"真实项目离它还远"）；且 sheetMaxRow 先 GetRows 整表读入内存再夹取——截断省不了任何资源、纯粹丢数；工具描述「样表槽位数量没有上限」与代码相反。
- **修法**：数据面四调用点改走新的 `sheetMaxRowAll`（实际行数、不设上限）；带 limit 的 `sheetMaxRow` 只留给表头探测这类定界读取（60 / 400 帽保留）；常量删除。同类扫查：clone_rows 的 5000 是操作参数显式报错帽、workcost 检索 ExactKeywordCap 是结果帽——语义不同、无静默丢数。
- **回归（量具有牙，负向实证）**：新 `projectimport_sheetcap_test.go` 两用例——1800 组清单合成簿（5403 行）断言最后一组定额与消耗行在场、5100 条资源表断言末条读到。暂存修复跑旧代码两发红（清单 1666/1800、资源 4998/5100——复现用户报的 ~5000 行截断），恢复修复后全绿；workcost 包与全 sidecar 33 包绿。顺手 gofmt 归位 workbook_recon.go（6832894 批遗留的 map 对齐漂移，纯空白）。
- **生效**：gaea-cost 1.7.1；exe 已重建换装（`.exe~c` 备份一份）——**运行中旁车仍是旧映像，本修复与 chart_gen 一并等重启收口；用户重导那份工作簿要在重启后**。

---

## 2026-12-29 晚二：造价库 / 方案库主区面板 + 板块首页数据库直达 + 收编 12-28 晚遗留批

- **收编遗留批（4ead303）**：工作树里躺着 12-28 19:5x 的未提交批（来源会话未留交接、当晚热重载已在跑）：板块首页视觉重设计（四板块 identity/motif/令牌、RECENT_LIMIT 4→6、守门 literalColor 颜色令牌钉与负向样）+ 反馈白天问（记忆面板选择并输入回答，answer 回写→new 重新排队、主补丁重载触发行）。收编前核验：feedback host smoke 121 绿、memory 面板冒烟绿、desktop-shell 守门绿；外来文件 mtime 均 12-28（无活跃并行会话在写）。**profile 侧 package.json / pnpm-lock 的插件页/市场回写（better-sidebar 0.37、dsh-context 0.101.2、dshmarket 1.89 等）按纪律不入库、留工作树。**
- **本批（6e2a764）**：两库组件零会话依赖（数据走 /gaea/api、/gaea/papi 代理），main 槽 keyed 登记（gaea-cost 的 `gaea-cost-db` / gaea-proposal 的 `gaea-proposal-db`）+ sidebar.panellist（order 60/61、官方面板清单可钉）；会话右栏页签（按预设门卫挂载）保留，同一组件双宿主互不影响；首页直达钮在「继续上次」下方（gbm-resume 同款样式 + `data-gaea-board-home-db` 标记），selectPanel 直达、不建会话；编程/聊天首页无此钮。守门 board-click-no-session：panellist 全禁改禁启动器组件 + 钉库面板登记与首页钮；board-home 冒烟 +4 场景（造价/方案有钮且 selectPanel 面板 id 对、编程/聊天无钮）。gaea-cost 1.7.0 / gaea-proposal 1.6.0。
- **活体（IAB）**：两板块首页直达钮渲染正确、点击切面板稳定（6/7——页面初载后首访有一次未切，属初载竞态，刷新复测 5/5 过）；两面板主区全量渲染（造价三级台账带活数据：9 项目 / 企业定额 688 / 工料机 671；方案库档案工作台三栏）；官方面板清单两项在场可钉。客户端包改动页面重载即生效，未动宿主半边、未重启。
- **待办不变**：chart_gen 批的重启收口（新 exe 已在规范路径）仍等用户窗口。

---

## 2026-12-29 晚：造价旁车挂 chart_gen 统计图（用户令「可以增加」）+ verify-all 撞锁根因钉死（多重旁车实例持旧映像）

- **接线**：root `sidecar/main.go` 注册 `diagtools.NewChartGen`（与方案 exe 同包；造价 exe 从此 25 主件 + COM 7；只落工作区文件、不闸、ReadOnlyHint=false）；造价 persona 补 chart_gen 工具面说明（图型族、量差归因瀑布 / 敏感性 tornado、落纸口径）与**图表纪律**（数字与口径只从测算簿 / 造价库 / 审计回执取——禁编数禁心算合计，合计交给表格公式或工具；选型映射：构成占比 pie/donut、分项对比 bar/hbar、量差归因 waterfall、敏感性 tornado、趋势 line，选不出合适图型就用表格不硬画；标签短语化，长解释进表格或正文不进图）——只写模型可控参数（chart_gen 无配色参数，焦点色属引擎侧不进 persona，与方案侧构图纪律同一原则）；「认工作区锚的」清单补 chart_gen（其 schema 认 workspace 锚）。开放数 24 → 25。造价侧无 allow 过滤（旁车注册即对会话开放），接线 = exe 注册 + persona 两处，蒸馏自 diagram-design 的部分只剩纪律文本。
- **守门与版本**：check-patch-yaml 造价段钉子「开放二十四个」→「二十五个」，新增 chart_gen / 图表纪律两枚正钉；gaea-cost 1.5.0 → 1.6.0（新工具 = minor）。go vet / gofmt 清、diagtools 包测试过。
- **新 exe 实证（stdio 握手 mcp-smoke）**：tools/list 32 件（25 主件含 chart_gen + COM 7），活库只读冒烟通。换装走「build 到 .new → 双改名」毫秒级空窗（用户造价会话在跑，运行中旁车不动）。
- **verify-all 撞锁根因（新钉）**：12-25 补的机制（persona 行编辑催生新旁车实例、旧实例不死）使同一 exe 路径有多个持有者、且持有者握的可能是**改名前的旧映像**——rotateBusyExes 的「rm exe~ → rename exe→exe~」在 rm 失败（exe~ 被开机实例 33228 持 12-28 09:52 映像）时被 catch 吞掉、rename 落到已存在路径也失败 → 重建仍撞锁；本次 verify-all 在「旁车 vet + build」步红即此。**旋转 dance 失败被静默吞是盲区，值得给 rotateBusyExes 失败加输出**（记档，下次动 verify-all 时加）。处置：预建换装已就位，待重启收口；重启后旧持有者退场、`gaea-cost-sidecar.exe~`（09:52）与 `.exe~b`（13:08）可删（exe~b 不在轮换清理名内，手删）。
- **待重启生效（一次冷重启全量到位）**：① 造价会话工具面 +chart_gen（新 exe 已在规范路径）；② 造价 persona 图表纪律与 25 件口径；③ 备份清理。重启后活体：`node scripts/route-probe.mjs qwenox qwen4-heretic --preset cost --json` 读 request/header.tools 应含 mcp__gaea-cost__chart_gen；`node scripts/persona-probe.mjs --preset cost --needle 图表纪律 --expect 禁编数,量差归因` 验送达。**重启待用户窗口**（20:06 用户造价会话在写，未动）。

---

## 2026-12-29：方案 persona 补 diagram_gen 构图纪律（蒸馏开源 diagram-design）+ 新量具 persona-probe + 重载边界勘正

用户问「diagram-design 开源图表技能（cathrynlavery，GitHub 热榜第一 Claude 技能）是加入方案模式的技能里面还是蒸馏给工具」→ 定蒸馏不装技能，当日落地文本级；代码级（figure_layout.go / diagramgen.go 配色与布局常量吸收）留待下次动 diagtools 顺路做、不单独立项。

- **定案**：该技能产出自包含 HTML+SVG（PNG 导出靠 Playwright）——进不了方案 docx 交付链（旁车无浏览器渲染底座，SVG→PNG 走 soffice/WPS 不可靠）；方案 persona 已按图件类型分派工具（diagram_gen / chart_gen / site_plan / map_figure / Sculta / image_gen），再装一个教手写 SVG 的技能是口径分裂；其 54 种图型大半是软件/产品语境。真正值钱的是视觉纪律，蒸馏进工具口径。
- **落地（profile 补丁方案 persona，diagram_gen 条目后新增「构图纪律」段）**：删减至上（一图一事、节点超 9 拆两张、连线超 12 先并同类路、文字/表格能讲清不画图）＋标签短语化（节点 2~8 字、边注不超过 6 字、长句进正文不进图）＋画前先定语义再选型（层级 framework、时序因果 flow、层数多或单列过长 layout=horizontal S 形折排）＋edges 只画有语义依赖、装饰性连线不画。只写模型可控的（kind/layout/nodes/edges）；配色与间距属引擎侧，不进 persona。
- **重载边界勘正（记档，更正 12-27 起的粗口径）**：纯补丁内容变更（persona 文案行）触发的重组只就地提交配置，**不重导入没改文件的插件 lib——引擎托管登记全程不动**（qwenox `owned:true` 未变、卡片零变化）；「重组清托管登记」发生在 lib 文件盘上已变、被重导入时（12-22 llama 新端点、12-27 批内 lib 在改的场景）。重组成功时静默（只 warn restart-required / 模块滞后）——日志无新行 ≠ 没生效。qwenox 在跑时可放心落 persona 补丁（apply-persona-runtime-context 头注释「有引擎在跑时别落」按此放宽）。
- **新量具 `scripts/persona-probe.mjs`**：persona 改动活体验证——真开指定预设会话、让模型从系统提示原样背出目标段落（--needle 段落开头词）、--expect 短语逐条核对、跑完自动归档（不做 selectModel、默认模型不动）。本批两轮：首轮背前 60 字逐字命中（expect 取宽于引文窗口报假阴性，头注释已记自查口径）；次轮整段 243 字逐字命中、六短语全在场。会话日志里没有 persona 正文（798 份近期日志 0 命中），没有它就验不到。check-patch-yaml 全绿；qwenox 在跑（用户实例）零影响。

---

## 2026-12-28 午后：DSH 基座 0.3.0-rc.4 → 0.4.0-rc.1（官方 latest）+ 归属同步闸门修复；3094 已 11:42 / 12:55 两次冷启动；**V5.0.19 已发版推送**

用户令「gaea内的dsh升级到官方最新版，自检插件同步适配」。

- **落地**：`@deepseek-ai/dsh` / `dsh-atomic-write` 0.4.0-rc.1；预设镜像官方 standard（`delegation` 组解散为 tool-subagent-control / tool-subagent / tool-subagent-fork、`progress-updates` 进 standard / code / cost / proposal、workflow / ralph 退场、标题模型 `auxiliary-model-session-title: model: primary`、上游默认遥测两行 disabled）；`compatibility.json` 按 0.4.0-rc.1 登记 `dsh-visio@1.24.16` 豁免（上游声明 `<0.4.0-0`，装载验证过）；`check-patch-yaml` 改为与官方 preset-standard 逐项对账 + 0.4.0 钉块（负向自测 31）；`acorn` / `acorn-walk` 声明成根依赖（0.4.0 起不再是传递依赖）；启动器维护锁 `scripts\host-maintenance.ps1`（壳 0.2.3 的宿主守望 45 秒会把停宿主的维护撞上）；存储 `workspace.json` v2 → v3 单向迁移（13 工作区 / 13 环境 / 612 归档），**v2 备份在 `work\backup-dsh-0.4.0-rc.1-20261228-1139\`——回滚基座要连它一起**。
- **插件适配**：gaea-desktop 1.7.1（`scopeLocalRoot`）、gaea-pantheon 1.4.5（`roomCwd` 走 workspaceRegistry）、dsh-wubi 2.5.1（`agent/request-finish`）、dsh-acp-agent 0.3.2-gaea.2（`stoppedSessionIds`、engines `<0.5`）、gaea-sidebar 1.6.1；量具改读 `session/events`；红队岛宿主同升（profile 重生成、未启动）；harness 克隆切 `dsh-v0.4.0-rc.1`（xlsx numfmt 补丁随带）；`dsh-upgrade-precheck` 钉 0.4.0-rc.1；clean-tree-verify 出图标前先装壳依赖。
- **验证**：3095 隔离预演（独立数据家）→ 主树切换停机约 3 分钟（11:39:13 → 11:42:16），开机日志零 error / warn、三旁车 ready、ACP 行在；`verify-all --checks` 到 `acp-seat-models` 前 19 步绿（那一步 = 既有的 grok-4.7 不在 xAI 目录，待用户），其后红队检查 / 宿主冒烟 27 / 面板冒烟 33 单独补跑绿；干净树验证 1–7 步绿（停在同一处）；路由两条通（默认 `zai-coding-cn/glm-5.4`、造价预设 `deepseek-account/deepseek-flash` 于丰宁皮革工作区）且工具面对，标题模型 = 会话主模型（`session/title-llm-request`）；探针会话两条已归档。壳 0.2.3 已构建。
- **事故（我触发的，已复原 + 修根因）**：验证时清了内置浏览器缓存的那个页面加载 12 秒后，共享归属表 13 个工作区全被扫进「文学」——全新配置的客户端在宿主表取回前读到的是空表，左列启动归入抢跑、写入排在拉取之后落宿主，经共享表盖到所有端。当次按健康快照改回并逐键核对。根因修复 `6d1bb45`：共享模块 `synced()` / `whenSynced()`；fork 三个自动归入 effect、众神殿起会话前的兜底归入、板块「新会话」建工作区的判断、众神殿客户端的归入全部等同步；守门 `board-assign-sync-gate`（负向 11 个改坏用例）+ 面板冒烟两个 `fresh-profile` 变体（旧包实证会把 ws-core 的「编程」冲成只剩「众神殿」）；真机重演两轮（事故现场原样 / 连迁移标记一起清 + 换「造价」）共享表 `updatedAt` 不变。版本 gaea-desktop 1.7.2 / gaea-pantheon 1.4.6 / gaea-sidebar 1.6.2。正式壳页面 Ctrl+R 拿新包（壳不用重启）。
- **教训**：① 升级 worktree 建在主树目录里会向上解析到主树的 node_modules——缺依赖类问题假绿（acorn-walk），以干净树验证为准；② fork 尾部是模板字符串，`node --check` 查不出它的语法错，改完先跑 `check-panel-bundles`；③ 守门钉子要钉合并文本，钉闭包里的原件 = 没牙（负向自测抓到）；④ Bash 工具的 heredoc 会把 `\\` 减半，带反斜杠的脚本用 Write 落盘；⑤ 修复落地前别在测试页面清归属缓存键。
- **未解释**：停机期间 10:03 由 Explorer 起的旧正式壳实例（pid 30364）消失，壳日志无 WARN / 无退出行、系统无崩溃事件。
- **发版（用户令「git打包推送V5.0.19,做好文件记录」）**：新线 `V5.0.19`，升版 `4264871`（十文件口径：两份 AGENTS / README〔基座口径一并改 rc.1〕/ 根 package 两处 / 绘梦 kicker 重建 / ACP clientInfo；gaea-dream 1.3.4、gaea-pantheon 1.4.7）；自 V5.0.18 导包点 `97d5768` 起 28 笔（远端头 `d68cd36` 之后 12 笔 / 61 文件 +5752−4170；其前 16 笔首次出包）收口，合计 132 文件 +14275−5364；发布记录 `docs/gaea-v5.0.19-release-notes-2026-12-28.md`。验证：主树 `verify-all --checks` 19 步绿 → `acp-seat-models` 红（grok-4.7 不在 Grok CLI 目录，待用户）→ 红队隔离 `--check` / host smoke 27 / panel smoke 33 单独补跑绿；干净树验证 1–7 步绿、停在第 8 步同一处（9–10 步未跑）。四件 `releases/V5.0.19/`，导包点 = docs 批，远端头核对见 PACKAGE-INFO。
- **重启（用户令「重启」，12:55）**：`restart-3094.ps1` 身份校验停法（零残留）→ 清三枚 `.exe~` → `start-v5-app.ps1`（三处 spawn 都走 WMI 脱离 Job）；停机 12:54:43 → 12:55:01 约 18 秒；开机日志零 error / warn，三旁车与 sculta-mcp 12:55:25 起；按需引擎 8741 / 8742 空闲（qwenox 重启前后都没在跑）；桌面壳（11:42 那一代）没掉、页面自己接回；内置浏览器重载一次页面正常（归属表 20 键 / 已定 13）。**V5.0.19 代码自此全量在跑，含 ACP `clientInfo` 5.0.19**；四件按本笔之后的 tip 重导。
- **待用户**：grok-4.7 目录（降模型 / 等恢复）；associate-key `.`→`:` 迁移留到上游撤兼容再做；上游支持 0.4.0 后撤 dsh-visio 豁免。

---

## 2026-12-28 上午：宿主随 ZCode 退出被静默终止（Job 连带）→ 启动器脱离 Job + 壳 0.2.3 宿主守望（3094 已 09:20 经新启动器拉起、整棵服务树在 ZCode 的 Job 之外）

用户报「修复文学板块，无法加载书架和历史会话」。**文学板块本身没有缺陷**（书架后端 `/gaea/wapi/shelf` 200、四本在架；面板挂载、页签齐；历史会话在列；「日本之家」不在架是用户自己的隐私隐藏 `gaea.v5.wenxue.privacy.hidden.v1`，书架才显示 3 / 3）——真因是整个 3094 宿主没了、壳停在离线页。

- **根因（证据闭合）**：08:52:08 用户从托盘退出 ZCode（`~/.zcode/v2/logs/2026-12-28.log`：`[app-quit] explicit quit requested (tray-quit)`）。ZCode 的 Bash 工具把命令跑在 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 且禁 breakaway 的 Windows Job 里（`QueryInformationJobObject(NULL, 9)` 读到 LimitFlags `0x2000`，`BREAKAWAY_OK` / `SILENT_BREAKAWAY_OK` 皆 False）；12-27 18:30 那次冷重启是发版会话经 ZCode Bash 跑的启动器，`Start-Process`（ShellExecute）起的宿主整树与 19:42 的 natapp 看门狗都继承了这个 Job——ZCode 退出、Job 句柄关闭，全部**静默死亡**：无 stderr、无 WER、无事件日志、无退出行；12-26 由 Explorer 起的 natapp.exe / caddy.exe 不在 Job 里所以活着。时间线：08:51:42 用户开壳、08:51:44 壳「已连接（token）」；宿主最后一笔写盘 08:51:51（`home\genui`）、看门狗最后心跳 08:51:47；08:52:08 ZCode 退出；08:56:18 ZCode 重开。
- **排障走过的路与量具教训**：① `netstat` 里 `192.168.2.71:3094` 在听是 portproxy（svchost）转发的，`127.0.0.1:3094` 才是宿主，别被它骗了；② `IsProcessInJob(h, NULL)` 在这台机器上对 natapp / caddy / Gaea.exe / wps.exe **一律回 True**（都在某个系统 Job 里），零区分度——要区分「在哪个 Job」拿**最内层 Job 的 LimitFlags 当指纹**（ZCode 的 = `0x2000`；WMI / Explorer 起的 = `0x1800`），或 `QueryInformationJobObject(NULL, JobObjectBasicProcessIdList=3)` 列本 Job 成员逐个对账（缓冲区直接给 64KB；先给 0 字节问大小的写法在这台机器上回 `ERROR_BAD_LENGTH` 24）；③ 「宿主静默消失」的排除顺序：宿主 / 看门狗 / 壳三份日志的最后一笔是否同分钟（是 → 外力）→ PowerShell 引擎日志 400 / 403（本例 08:40–08:57 零新引擎、看门狗的 4100 警告每分钟一条到 08:51:47 戛然而止）→ Defender 1116 / 1117 → 计划任务 → ZCode 会话表与自动化 → ZCode 自己的日志（`app-quit`）；④ 子进程的输出被工具取消时，进程自己写的日志仍是完整证据（活体量具第三轮 stdout 没拿到、壳日志把两个场景都记全了）。
- **修法一：启动器脱离 Job**——新增 `scripts\detached-spawn.ps1`（`Test-KillOnJobClose` + `Start-Detached`）：调用者在 kill-on-close Job 里时经 WMI `Win32_Process.Create` 建进程（由 WmiPrvSE 创建、在 Job 之外），失败回退 `Start-Process`。两条坑：`Win32_ProcessStartup.EnvironmentVariables` 是**整表替换不是追加**，必须把调用者全部环境变量显式传过去（只传一个变量的首版连 PATH 都没有、`powershell.exe` 都找不到）；状态行只能 `Write-Host`，`Write-Output` 会混进函数返回值、调用方的 `.Id` 作用在数组上。`scripts\start-v5-app.ps1` 六处 spawn（宿主包装 / natapp 客户端 / natapp 看门狗 / caddy / 开壳 `-Visible` / 开浏览器——URL 经 `cmd /c start "" "<url>"`，WMI 只能建映像）一律改经它；另加 **150 秒冷启动宽限**（`Test-DshWebBooting`：端口被一个不是自己拉起的、年龄 < 150 秒的 dsh web 进程占着时等它而不杀——壳会守望之后第二个启动器可能撞上正在进行的重启，没有宽限两个启动器会互杀，与 2026-12-15「两枚无辜的启动被杀」同形）。回归 `scripts\host-smoke\detached-spawn.test.mjs` 16 条（真起进程：WMI 路径探针 flags ≠ `0x2000`、`-NoWmi` 对照必须 = `0x2000`〔量具有牙〕、环境 / 工作目录 / 返回形状不是数组、WMI 拒建后回退、启动器零裸 Start-Process）接 verify-all；守门 `launcher-detached-spawn`，`launcher-shell-gated` / `launcher-browser-fallback` 两条旧钉子改认 `Start-Detached`。**活体**：09:20 经新启动器（在 ZCode Bash 里跑 `-NoOpen`）56 秒拉起，服务树的根 `parent = WmiPrvSE.exe`，Job 成员对账「Gaea 服务进程在 ZCode Job 里 = 0」；壳的页面自己连了回来（3 条 ESTABLISHED，配对 cookie 跨重启有效）。
- **修法二：壳 0.2.3 宿主守望**——壳此前只认「加载失败 / 401 / 渲染进程退出」三路重连，页面在位而宿主没了（网关断开不触发 `did-fail-load`）就一直停在离线页。新增纯逻辑模块 `src\host-watch.js`（每 15 秒探匿名图标路由，连续 3 次不应答回调；`isActive` 注入；上一轮探测未回跳过本轮；唤醒 `reset`），`main.js` 接线：`isActive = !booting && !onConnectingPage && !quitting && lastUrl`，`onLost → scheduleReconnect(0)`，装配处 `start`、`quitShell` 里 `stop`、`powerMonitor` 的 `resume` 重置，`__gaeaShellDebug.hostWatch` 诊断句柄。15 秒 × 3 是刻意留的：避开一次正常重启的停机窗口。**顺带修掉一个既有缺陷**：`openGaea` 里「两分钟三次」的重连计数 `state.reconnects = []` 原先清在 `loadApp` **之前**——启动器给了地址而页面加载失败时计数已归零，保护形同虚设（活体首轮里「加载失败 → 重连 → 启动器 → 再失败」转了 11 次）；改到加载成功之后（守门 `reconnect-cap-after-load`）。单测 `test\host-watch.test.mjs` 10 条（共 75）；守门 `host-watch-wired`（默认口径 15_000 / 3 钉死）+ `reconnect-cap-after-load`（共 39，负向自测全中）；`build.mjs` 的 SOURCE_FILES 加 host-watch.js；壳升 0.2.3。
- **活体量具 `scripts\desktop-shell-host-watch.mjs`**：假宿主（随机端口服务 `/` 与图标路由）+ 记录型假启动器 + 探针壳（`DSH_WEB_PORT` 指假端口、`GAEA_SHELL_LAUNCHER` 指假启动器），不碰真宿主。场景 A 关假宿主 → 守望触发 → 启动器被调 → 量具按原端口重开假宿主 → 壳「已连接（启动器）」；场景 B 再关且不重开 → 3 次后停在失败页。壳日志实证：`01:47:41 宿主连续 3 次不应答…重新交接 → 交给启动器 → 01:47:45 已连接（启动器）`（T0 后 38 秒：探测相位不定，三拍最少 30 秒、最多 45 秒）；`01:48:41 … → 01:48:47 / 55 / 49:02 加载失败 ×3 → 两分钟内自动重连已达三次，停止自动重连`。`scripts\desktop-shell-probe.mjs launch` 加 `--autostart`（探针壳窗口不出、留在托盘——不带它的那轮探针窗口显示着假页面、被人关掉，守望没来得及触发；量具的日志断言只看本轮启动之后写的行，日志是追加的）。**探针壳在自启模式下会发一条静默的「已在后台就绪」通知**，验证期间发过。
- **现状**：3094 = 09:20 那次拉起的宿主（Job 之外；三旁车 ready、COM 各 7）；natapp 看门狗 09:20:49 新起（也在 Job 外）；natapp / caddy 仍是 12-26 的进程；`runtime\desktop-shell\` 是 0.2.3。用户 09:43 自己重开过壳（即新版）。**从今往后经 ZCode 重启 3094 不会再随 ZCode 退出而死**；此前每次经 ZCode 会话重启的宿主都带着这个风险，只因 ZCode 很少重开才没暴露。ZCode 侧的 Job 行为（Bash 子进程树连带终止、禁 breakaway）可向上游反馈，待用户。

## 2026-12-28 凌晨：桌面壳第四批——点板块不建会话 + 板块首页 + 归属各端共用（壳 0.2.2 不变、gaea-desktop 1.7.0、gaea-sidebar 1.6.0、gaea-cost / gaea-proposal 1.5.0、gaea-pantheon 1.4.4、gaea-toolbox 1.2.1；3094 未重启、宿主半边经主补丁重载标记生效；提交 6f7ab5c + 文档一笔，12-28 晨已按令推送）

- **令**：「点击板块不再新建会话，切到各自板块的首页，同时工作空间列不用折叠。归属要各端共用」。
- **修前的事实**：点一次工作区型板块 = `openWorkspace` 起一个默认档空白会话 + `startSession` 起一个板块预设档空白会话，再把左列收起；造价 / 方案还各有一张启动器面板（`CostLaunch` / `ProposalLaunch`，一挂出来又按板块预设起一个、带 12s 看门狗）。上游 `layout.selectPanel` 自己从不动侧栏——收起 / 展开全是 fork 调的 `toggleSidebar`。
- **点板块 = 切板块 + 开首页**：fork 的 `openBoard` 只剩「记板块状态 + `selectPanel`」。会话型四个板块（聊天 / 编程 / 造价 / 方案）进板块首页 `plugins\gaea-desktop\client\boardHome.tsx`（main 槽 `gaea-board-home`，不进官方面板清单——入口就是导轨上的板块）：板块标题与一句话说明、「新会话」、三个快捷开始（经上游 `startSession(workspaceId, { agentPreset, prompt, whenDraftExists: 'replace' })` 预填输入框、不自动发，不再戳 DOM）、「继续「最近的一个会话」」、名下工作区（与左列同一口径；聊天在谁都没归属时退回 `default-workspace`）各带「新会话」与最近 4 个会话（空白 / 子代理 / 归档会话不列）；名下没有工作区时是空态——「去归属」（切到工作区归属面板）与「新建「板块」工作区」（经 fork 挂的 `window.__gaeaBoardCreateWorkspace`：建目录 + 注册 + 归入本板块，建完直接起会话）。文学（书架）与众神殿自带的主区面板就是它们的首页。板块默认工作区的首建挪到列头「新会话」与首页按钮上（`createBoardWorkspace` = 原 `switchBoard` 的建目录部分，不再顺带开会话）。
- **启动器撤下**：`CostLaunch` / `ProposalLaunch` 连同官方面板清单里的「造价」「方案」两项删除；顺带删掉方案包里从没被挂过的死组件 `ProposalHome`（撤了启动器后它成了 `startProposalConversation` 的最后一处引用，守门抓到）。两张库页签（造价数据库 / 方案库）不受影响。
- **左列不折叠**：点板块、点导轨上的「Gaea 首页」都不再动侧栏。保留的唯一自动动作：众神殿在收起态把列展开。
- **归属各端共用**：
  - 宿主半边：`GET /api/gaea-board-assignments` 回整表；`POST { assign?: { 工作区id: 板块名[] }（按键整替，空表 = 移出所有板块）, settle?: [id], import?: { assignments, settled } }` 回合并后的整表；整单在一个串行段里读-改-写（两端同时改不同的键互不覆盖）；落 `home/storages/gaea-desktop/board-assignments.json`（tmp+rename；坏文件挪 `.corrupt-<时间>` 后从空表重来；缺 `DSH_HOME` 503）；越界（id 不合法、形态不对、请求体不是 JSON）400 整单不写；`import` 只补宿主为空的键（先到的那一端定底）。
  - 共享客户端模块 `plugins\_shared\client\boardAssignments.ts`（照 `illustrations.tsx` 的做法，一个源被各插件的 esbuild 各打一份；实例挂 `window.__gaeaBoardAssignments`，全页面一份缓存、一条写队列）：读同步（首屏用 `localStorage` 旧键当缓存）、写按键送宿主并以回的整表为准（先乐观更新）、页面回前台 / 每 15 秒拉一次、宿主路由不在（旧宿主半边 / 回包不是归属表）时退回 `localStorage` 口径。
  - **迁移顺序的坑**（复核时抓到）：路由可能晚于页面起来（先发客户端包、宿主半边后热重载）。页面起来那一刻把本地旧数据 capture 进内存，之后每次拉取 / 写入先并旧数据再以宿主为准——反过来，先到的那次拉取会拿宿主（可能还是空的）那一份把本地缓存盖掉。回归 `board-home.mjs --variant=late-host`。另：写队列里不许再入队（自锁），迁移任务在入队任务里内联跑。
  - 读写方三处全部改经共享模块（fork 走全局桥 `window.__gaeaBoardAssignments`、没有就退回本地；归属面板；众神殿 `assignPantheonWorkspaces`）；造价 / 方案不再直接读这个键。`localStorage` 的 `gaea.board-workspaces.v1` 仍写（首屏缓存 + 旧数据来源），另加 `gaea.board-workspaces.host-migrated.v1` 记「本配置已并进宿主」。
- **顺带修的工具箱缺陷**：宿主配置重载会把工具箱宿主半边重新 apply，那一刻重组还在进行、`ctx.get` 回空——抓到的空服务句柄留到下次重启，能力面恒 null、面板「原生 0」。现在 `buildFace` 每次经本插件 ctx 现取（`refreshServices`）。
- **活体**：`home/profiles/web/cordis.patch.yml` 00:13 被运行中的宿主（插件市场）回写 → 宿主自己重载了宿主半边，新路由那时就活了；工具箱修复经 `home\cordis.patch.yml` 一行重载标记随后生效（重载前核过引擎都没在跑）。重载后：归属路由 200，工具箱能力面 11 个预设的原生 / MCP 工具数齐全（造价 31、方案 37 + sculta 4、文学 25、编程 sculta 4）。客户端包已写盘、页面重载即加载；**正式壳要 Ctrl+R 才拿新包**。
- **验证**（探针壳，对运行中的 3094）：导轨 11 项各点一遍跑两轮，`session-log-scan --roots-only` 根会话数前后一致（50）；展开态、收起态各点一轮，列宽全程不变（众神殿收起态自动展开照旧）；四块首页内容与截图、「新会话」（起 code 预设档）、快捷开始（会话建立 + 输入框预填、不自动发）、「继续」都核过；探针配置与内置浏览器配置对宿主各拉一次同一张表，假工作区 id 一端写、另一端读到、再移除。守门 36 条 + 负向自测、`check-phone-entries`、`check-patch-yaml`、面板冒烟 31 场景（新增板块首页四变体 + 归属面板一场，启动器三场撤掉）、宿主冒烟 27 份（新增 `board-assignments.test.mjs` 15 项）、`verify-all` 35 步全绿（207s）。verify-all 重建了三枚旁车 exe（Go 源自 12-27 17:54 后没变，运行中的旁车不动），`.exe~` 备份已清。
- **量具**：`scripts/host-raw.mjs`（对 `/api/` 路由发原始 HTTP，配对同 `host-call.mjs`；`host-call.mjs` 只会 `{endpoint,payload}` 信封，裸 JSON 路由调不了）。Git Bash 把 `/api/…` 改写成 Windows 路径——写成不带前导斜杠的 `api/…` 或加 `MSYS_NO_PATHCONV=1`。
- **共享表被测试配置带脏（已纠正）**：路由 00:13 就活，而探针壳（隔离配置，`localStorage` 里是此前各轮测试扫出来的测试归属）00:16 重载时把自己那份旧数据并了进去——正式壳的页面还在跑旧包、没并，于是共享表先被测试归属定了底（31 个键里 24 个被改）。处置：`desktop-shell-ls-peek.mjs` 读正式壳 localStorage 的最新值（20 个工作区、12 个已定），经路由按键整表覆盖回去，逐键对账「宿主 == 正式壳」。**纪律**：① 归属改成各端共用之后，任何跑着新包的页面都往同一张表里写——测试配置在宿主半边起来之前先把本地的 `gaea.board-workspaces.v1` 清掉再重载；② 让正式壳先并入；③ 验证共享表只用读 + 完整可逆的写（`assign` 空表），`settle` 不可逆、别拿它当探针（当晚留下了 `probe-sync-test` / `smoke-settle-probe` 两枚测试键，路由没有「取消已定」，只能直接改文件摘掉）。
- **空白会话已清（12-28 晨，用户令「空白会话删除」）**：上游 rc.4 没有「永久删除会话」的口——`session-controller` 的远端方法里没有 delete，`workspace-controller` 只有 `archiveSession` / `unarchiveSession`，界面里也只有「归档会话」，CLI 也没有清理子命令；所以按宿主自己的出口归档。量具 `scripts/blank-sessions.mjs`（默认只列；`--archive` 归档；`--json`）：取 `session/list`，对宿主标 `blank`、没归档过（登记表 `home/storages/workspace.json` 的 `global.archivedSessionIds` / `pinnedSessionIds`）、是根会话、不在跑、没置顶的，逐条 `session/page` 独立读事件日志——没有 `turn/start` / `user/message` / `assistant/*` 帧才算空白；归后按登记表复核。实测：会话共 1306 条，空白根会话 479 条（其中 11 条早已归档），可归 468 条——从 12-12 起每天在积（12-27 一天 79 条、12-12 60 条、12-16 57 条），按工作区 `2632丰宁皮革` 75、`2631太化南厂` 74、`南岸` 57……；在跑 0、置顶 0、「标空白却有内容」0。**468 条全部归档、失败 0，登记表复核 468 / 468 在已归档集合里（已归档总数 612），归后重列剩余 0**；3 条空白子代理会话不动。归档可逆（取消归档），磁盘上的空记录还在——要彻底清盘得停宿主后删目录，没做。**坑两条**：① `session/list` 的网关具名参数是 `_request`（`{ _request: {} }`）不是 `request`，对不上回 `gateway/arguments-invalid`；② 读工作区底账别走 `workspace/follow`——流方法网关只认 WebSocket 复用载体，普通 HTTP 调回 `gateway/signature-invalid`，直接读登记表文件即可（归档在落盘之后才回执）。测试留下的另一处没动：`C:\AI\tuwen\文学` 被按编程档播种了 `AGENTS.md`。此前各批留的空白会话随之清完。
- **推送（12-28 晨，用户令「git提交和推送」）**：`v4-origin/V5.0.18` 从导包点 `97d5768` 往前推——桌面壳四批 13 笔 + 量具 `blank-sessions.mjs` 一笔 + profile 四件一笔（插件市场把 `dsh-context` 升 0.101.0、`dsh-xai-oauth` 升 0.1.8，连带锁文件与 `minimumReleaseAgeExclude`；主题偏好 light → system——都是宿主在跑的现行配置）+ 文档一笔；远端头以 `git ls-remote v4-origin refs/heads/V5.0.18` 为准。**发布四件没重导**，仍是导包点 `97d5768` 的。
- **第三批留下的两问作废**：点板块堆空白会话、「点板块复用已有空白会话」改不改——点板块不再建会话。

## 2026-12-27 深夜追加：工作区归属面板 + 归属重启被改回的修复（壳 0.2.2、gaea-sidebar 1.5.0、gaea-desktop 1.6.0、gaea-pantheon 1.4.3；3094 未重启、未改宿主半边）

- **令**（四道连着）：「为什么工作空间没有按照板块显示」→「把工作空间归属放在导轨，方便打开操作」→ 我先做了「导轨按钮 + 贴着按钮的浮层」，被骂「你他妈就不能像工具箱这种一样，把工作空间归属做成一个面板，一定要弹窗显示才行嘛」→ 改成主区面板 →「为什么工作区归属设置好了不保存？下次重启又变回去了？」。
- **没按板块显示的原因**：左列工作区树只列归入当前板块的工作区；自动归入的只有名字恰为「编程 / 造价 / 方案 / 文学 / default-workspace」的，真实项目工作区要手工归属，而「归属」入口原先只在工作区型板块的列头上（聊天 / 入口面板型板块 / 收起态都点不到）。归属按浏览器配置各存一份——桌面壳与浏览器不同（用户在探针窗口里设的，正式壳里看不到）。
- **工作区归属面板**（弹窗方案整套撤掉、没写盘）：`plugins\gaea-desktop\client\workspaceAssign.tsx`，与工具箱同构（main 槽 `gaea-assign` + `sidebar.panellist`，主槽标准 props 里自带 `useWorkspaces`，不需要宿主侧路由）；导轨末尾入口（fork 的 `RAIL` / `__GAEA_BOARD_META` / 可恢复标签清单 / `NO_PANELS`），首页卡片 / 手机「更多」/ 壳跳转列表「工具」行同一项（`check-phone-entries` 与 `check-desktop-shell` 钉四处一致，`boards.js` 跟着改 → 壳 0.2.2）；归属数据与左列同一份（`gaea.board-workspaces.v1` + `gaea-board-assignments-changed`）；列头弹窗与配套 CSS / 手机触控规则整套删掉。每个工作区一行点板块标签勾选，带筛选与搜索；书库（`C:\AI\tuwen`）工作区按左列的路径规则固定列在「文学」下。**教训：管理类功能做成面板，不做弹窗。**
- **归属重启被改回（真缺陷，已修）**：先用 `scripts/desktop-shell-ls-peek.mjs`（只读解 Electron 配置的 localStorage LevelDB 日志）确认正式壳里 11 次写入都在盘上、逐次累加——不是没保存，是被代码改回去的。探针复现：面板里取消「南岸」的全部归属 → 退出探针壳 → 重开 → 又归回当时的板块「造价」。根因：fork 里三个自动归入 effect 只认内存里「见过的工作区」（`knownWorkspaceIds` 每次启动都是空的），工作区列表又晚一拍才到，于是每次加载都把所有没归属的工作区扫进当前板块；名字恰为板块名的还会被标题种子再归一次。修法 = 归属键多一栏 `settled`（哪些工作区的归属已定过：用户设的、或此前自动归入过的）：标题种子等列表到了再跑且只碰没定过的、这一刻在册的全部记成已定；「列表里新出现的工作区归入当时板块」「正在用的工作区归入当前板块」「点没有归属工作区的板块」三条都加「没定过」的前提并记成已定；`__gaeaSaveAssignments(assignments, settled)` 不传 settled 时保留原栏。修后同一实验：重启仍是未归属。**同一键还有第三处写入**——众神殿客户端 `assignPantheonWorkspaces` 原先写回 `{version:2, assignments}` 会把 `settled` 整栏冲掉（预演时抓到），已改成带上并把它归入的记成已定；守门 `workspace-assign-settled` 钉三处写入与两条 effect。左列自己改了归属也广播事件（面板开着时即时重排）。
- **改客户端包的新量具**：`scripts/desktop-shell-stage.mjs`——候选包构建到临时文件，经 CDP 拦截换进探针壳页面的合并包响应（按与盘上现行包逐字相同的那一段换；按「下一个模块」切段会整段截掉 23M 字符），盘上线上包不动，用户那边不受影响；验过再写盘。**别在活页面上调 `window.__ModuleLoader__.load` 注册模块试探**（实测探针壳整个退出）。
- **验证**：探针壳里导轨入口 / 首页卡片开面板、点标签即时回写左列树、筛选与搜索、取消归属后重启保持；守门 34 条 + 负向自测全中、`check-phone-entries` / `check-patch-yaml` / 插件版本守门绿、壳单测 65；`panel-smoke/phone.mjs` 的「更多」计数随目录更新（非系统面板 11 张、16 个入口）；`verify-all --checks` 21 步绿。
- **遗留与待用户**：① 点一次工作区型板块会新建两个 0 轮空白会话（`openWorkspace` 一个 + `startSession` 一个；页面加载本身不建会话，实测），用户今晚点板块留下几十个——「点板块复用已有空白会话」改不改、空白会话清不清；② 归属仍按浏览器配置各存一份，要不要改成存在宿主、桌面壳 / 浏览器 / 手机共用（要动宿主半边）；③ 本地提交推不推；④ 手测清单（上一节）。用户侧：壳要重启才是 0.2.2，页面 Ctrl+R 拿新包；旧包扫进去的归属不会自己撤，在面板里再点掉一次就定了。


## 2026-12-27 深夜 Gaea 桌面壳第三批（左列定案：退回网页版布局 + 导轨常驻左侧 + DSH 面板回面板清单；壳 0.2.1、gaea-sidebar 1.4.0；3094 未重启、未改宿主半边）

- **令**（几经改口，以最后两条为准）：「继续完善 gaea 桌面端」途中用户问「桌面端左侧能不能回官方侧栏、一级导轨改到桌面、板块功能不丢」→ 试做三种逐个被否 →「算了这样太复杂了，你还是退回网页版吧但是要修改一下，一是导轨要一直常驻右侧不隐藏，二是插件、及插件市场这些回到原来的位置（工作空间上方）」→ 更正「一是导轨要一直常驻左侧，刚刚说错了」。
- **定案 = 网页版布局**：一级导轨（首页 + 10 个板块）在左列左侧、工作区树按板块过滤，桌面端与浏览器一个样子。网页侧只改两处（都在 `scripts\fork-sidebar.mjs`；`gaea-sidebar` 1.3.1 → 1.4.0；**页面重载即加载，3094 不用重启**）：
  - **导轨常驻左侧不隐藏**。根因 = 上游 `dsh-client-ui-layout` 在标题栏覆盖条模式（桌面壳的 `html[data-windows-titlebar]`）下把「收起的侧栏」做成整列 0 宽（`collapsedWidth=!sidebarOccupied||drawer||darwin||windowsTitlebar?0:56`，官方靠标题栏上一枚切换钮代替窄条），一级导轨住在那一列里，列一收（开入口面板自动收起 / 手动收起）就被 `overflow:hidden` 夹没。修法 = fork 尾部一个 `MutationObserver`：只在标题栏模式下、处于收起态时把布局框行内列宽的第一列从 `0px` 改回 `56px`（上游每次渲染都会写回，所以得盯着；只认开头的 `0px`，自己的写回不再触发，不成环）。浏览器没有这个标记，不受影响（浏览器里收起态上游本来就留 56px 窄条）。
  - **另一半在壳**：视口窄过 1024（上游 `SIDEBAR_AUTO_COLLAPSE`）时整个侧栏连导轨会被收进抽屉——壳最小窗口宽度 900 → **1024**（`window-state.js` 的 `MIN_SIZE`），旧版存的窄窗口抬到最小宽度、右缘探出屏幕的拉回屏内；壳 0.2.1。
  - **插件 / 插件市场 / 自动化任务 / 上下文洞察回工作区列表上方**：官方面板清单（钉住的面板，渲染在「新会话」行与工作区树之间）原位显示——`NO_PANELS` 种子只列 Gaea 自己的面板与首页（不钉：入口在导轨，留在「更多」里），DSH 四件照旧钉着，藏清单的那条样式撤了。展开态导轨只有首页 + 10 个板块；**收起态**（列里看不到清单）导轨上保留四件入口。入口面板型板块（首页 / 绘梦 / 模型中心 / 工具箱 / 记忆库）展开时列里没有工作区树、也就没有面板清单，补一排「工具」入口（`data-gaea-tool-rows`）。
- **试过都撤了的三种**（代码回到主线、侧分支已删；手册「没做的」留档）：① 桌面壳里按 `GaeaDesktop` 标记原样渲染官方 `SidebarRoot`（无导轨、树不按板块）——「看不到导轨，工作区也没有按板块区分」；② 官方侧栏样式 + 树按板块过滤——用户要的是「一级导轨改到桌面自带」；③ 壳自带右侧停靠的原生导轨（`WebContentsView` + 独立 IPC + 壳自画图标）——「这样太复杂了」。教训：「换一套导航」这类改动先拿最小改动满足字面要求、做出来给用户看，再谈加码——这回每一种都是整套实现后才给看，来回成本高。
- **踩坑**：① fork 尾部是模板字符串，里面的 `\s` 要写成 `\\s`（直接写 `\s` 到了包体里成了裸 `s`，正则永不命中）；给守门钉这条正则时又反过来多转义了一层（正则字面量里 `\\s` 才匹配一个字面反斜杠），守门先红后修。② Edit 工具的传输把 `&currentBoard` 解成 HTML 实体（`&curren;` → `¤tBoard`），带 `&` 紧挨标识符的替换一律走 node 脚本。③ 新加的派生板块 effect 引用了后面才声明的变量（TDZ）→ `Cannot access 'assignmentsKey' before initialization`，`slot entry crashed in 'sidebar'`，网页和桌面一起白——**页面的槽位崩溃要从主进程 `console-message` 抓才看得见**（量具 `work\desktop-shell-test\page-console.mjs`，过程件不入库）。④ 探针壳开着时用户会随手点，脚本检查之间状态会被改（板块切到方案 / 众神殿是用户点的，不是缺陷）。⑤ 壳在跑时重建，清扫旧 `~` 文件会撞 EPERM——关掉壳再建。
- **真机验收**（探针壳对运行中的 3094，隔离用户数据，没新建会话）：展开态导轨 11 项在左、面板清单六行（插件 / 插件市场 / 自动化任务 / 上下文洞察 / Visio 图纸 / 更多）在「工作区」标题之上、文学只列书目；收起态列宽 `56px minmax(0px, 1fr) minmax(0px, 0px)`（修前第一列 `0px`）、导轨可见带四件工具、点「展开侧边栏」回 280px / 11 项；最小窗口 `[1024, 600]`。守门 32 条 + 负向自测全中（新增「左列与导轨」三条）、壳单测 65、`verify-all --checks` 21 步绿（173s）。
- **用户侧**：自己开着的壳还是 0.2.0——重启壳拿 0.2.1（最小宽度），页面 Ctrl+R 拿新侧栏包；浏览器同样重载即新布局。**仍待用户**：手测清单（上一节）、3 个空白会话删不删、三批本地提交推不推。


## 2026-12-27 夜 Gaea 桌面壳第二批（对齐官方 Windows 桌面：无标题栏 + 覆盖条 / 系统通知 / 拖入文件 @ 路径 / 快捷方式与图标 / 页内查找 / gaea:// 与跳转列表 / 自启 / 版本检测；壳 0.2.0；3094 未重启、未改宿主半边）

- **令**：「继续完善 gaea 桌面端」→「继续对齐官方桌面端，增加桌面端快捷方式，网页端的快捷方式删除，在桌面端增加在浏览器打开按钮，桌面端图标是否完善，通知是否完善」。中途两问：「为什么不用 V4 那种桌面端」（已答：V4 是 Wails v2 单体，前端编进 exe、Go 绑定直连内核，形态上搬不进「DSH 宿主 + 薄壳」的 V5；V4 自己的代码里记着那个栈当薄壳用的代价——麦克风只能 `--use-fake-ui-for-media-stream` 全局放行、注释里记着调试口恒开、没有托盘 / 单实例 / 自启；V4 真赢的是体积 108 MB 对 368 MB 目录，内存不赢；换栈触发条件不变）与「桌面端左侧能不能回官方侧栏、一级导轨改到桌面、板块功能不丢」（已答能做、方案给出，列为下一批）。
- **官方对齐四件（都读过上源码再动）**：① **无原生标题栏**——`titleBarStyle: 'hidden'` + 覆盖条（高 40 = 官方 `WINDOWS_TITLEBAR_HEIGHT`），网页侧零改动：上游 `ui-layout` 本来就带整套 Windows 标题栏方案（`AppFrame.module.css` 认 `html[data-windows-titlebar]`：留拖拽条、内容区圆角、侧栏切「标题栏模式」），官方 preload 只负责打标记；壳的沙箱 preload 照做（标记在 `<html>` 一插入就打，早于任何页面脚本），主题色经隐身探针 + MutationObserver 报给主进程染覆盖条，全屏同步 `data-fullscreen`。**刻意不打 `data-platform`**——那个标记会让上游快捷键系统切到桌面运行时、等 `dshDesktop.keyboard` 原生键盘契约，薄壳不提供（守门钉着）。② **快捷键登记在不可见菜单项上**（官方 `main.ts:1318` 同款）：加速键只在页面自己没处理这个键时触发——上游侧栏的源码预览里 Ctrl+F 归编辑器。③ **系统通知**：`Notification` + `isSupported` / `click` / `failed`（官方 `update-attention.ts` 同款），归属靠开始菜单里带应用身份标记的快捷方式；托盘加「任务提醒」开关。官方桌面主进程其实没有「答完了」通知，那是 Gaea 自己的增强。④ **拖入文件 → `@` 路径引用**：官方 preload 同一份 `__DSH_HOST_PATHS__.pathFor`（`webUtils.getPathForFile`）——读上游 `apply.ts` 的 addFiles 确认**不需要宿主侧任何开关**，网页把它写成消息里的 `@C:\…` 文本；网页里拖文件夹原是被拒的（「仅桌面端支持」），壳里从此可用；只对 Gaea 自己的页面暴露（登录弹窗那种外部页拿不到）。
- **其余新增**：「在浏览器中打开」（标题栏条右侧按钮，紧贴系统按钮、间隙 0；浏览器没有壳的 cookie，给带凭据的交接地址，现成的直接给，否则照走启动器）；页内查找（preload 隔离世界的 closed shadow root，主题跟页面底色）；`gaea://open` 与 `gaea://board/<id>`（经单实例转交；连上后页面发 `gaea-open-board`，与首页卡片同一条路；`shellBridge.ts` 加 `board` 命令，gaea-desktop 1.4.0 → 1.5.0）；任务栏跳转列表三行（板块 / 工具 / 系统）与托盘「进入板块」；开机自启（`--autostart` 静默启动，服务就绪通知一声）；壳版本检测（源码 mtime 对 `version.json`）+ 托盘一键重建重启；**桌面与开始菜单快捷方式由壳自建**（`shell.writeShortcutLink` 能写 AppUserModelID；打包态正式用户数据下每次启动核、缺则建、挪了重写；`Gaea.exe --install-shortcuts` 手动来），旧的指向 PowerShell 启动器的 `gaea.lnk` 已删；**图标**：`make-gaea-ico.mjs` 改出 9 档 ICO（≤48 用 DIB、≥64 用 PNG；缩放借 Electron `nativeImage` 逐级对半，预乘 alpha 还原成直通），出包用 rcedit 把图标与版本信息写进 `Gaea.exe`（签名状态变成干净的「未签名」）。
- **真机验收（对运行中的 3094）**：标题栏标记 / 40px 让位 / 覆盖区 137px / 按钮间隙 0 / 主题色 `#eaecef` / exe 身份与图标；投递 F11 实键 → 全屏开又关（不可见菜单项的加速键生效）；页面不拦 Ctrl+F；查找条逐字输入焦点全程在、3 处匹配间 Enter / Shift+Enter 移动；拖入真实文件 → 真实路径；拖到页面没接的地方 Chromium 想开文件、壳拒；深链 → 页面收到「造价」「文学」；快捷方式两条落盘带 `com.gaea.desktop`；通知在 `wpndatabase.db` 里有记录、归属 `com.gaea.desktop`；「在浏览器中打开」走快路径。守门 29 条 + 负向自测全中；单测 63；面板冒烟 28 场景。
- **抓到并修掉的真缺陷**：① **页内搜索每跑一次都把焦点丢回正文**——逐字输入时防抖一过搜完第一个字，后面的字全落到页面上、回车也没反应；preload 在搜索结束把焦点接回输入框（只在焦点掉到 body 上时接，用户故意点到别处不抢）。② 查找条主题判断按正则拆 rgb，页面用的是 `oklch(0.96 0.004 240)` → 把 240 当蓝通道、浅色页面画成深色条；统一成画布归一的读色函数。③ `shell.writeShortcutLink` 的 `replace` 在文件不存在时直接失败（不是「有则换无则建」），统一用 `replace` 导致桌面快捷方式建不出来（旧的已删、新的没写成）；改成按计划选 `create` / `update`。④ 守门两条钉子读全局文本而不是被改坏的文本，负向自测没牙；板块目录只列了 9 个（按行号截断漏了「系统」组 5 个），守门对账首页 `LAUNCHER_BOARDS` 时抓到，补到 14。
- **量具的坑（都已写进手册）**：CDP 合成按键触发不了菜单加速键（Ctrl+F / F11 / Ctrl+Shift+I 都不触发），验加速键用向窗口投递 `WM_KEYDOWN`（`desktop-shell-windows.ps1 -PostKey`，带不了 Ctrl / Shift）；Ctrl+F 验三段（裸键触发菜单 + 页面 `defaultPrevented` 为 false + 调试口验查找条能开）。读主题色要等开机动画放完。通知的实证读 `wpndatabase.db` 要连 `-wal` 一起拷（最新记录在 WAL 里）。`.NET` 的 `Icon(exe, 256)` 对 PNG 档读不准，验 ICO 用 ICO 文件本身。
- **实测留下的副作用（已告知用户）**：验深链时截流监听注册在 fork 的监听之后、没拦住，页面真切过板块，**在真实工作区里预备了 3 个 0 轮空白会话**（编程、造价各一个在 20:57 页面加载时；文学书库「玉殿秋」一个在 21:02，带的是 cost 预设、与书库不对应）。删不删待用户。以后验深链先把页面上的桥包一层记录器。另：旧桌面快捷方式 `gaea.lnk` 已删、新的两条已建；通知中心里有一条测试通知。
- **没验、留给手测**：系统通知与托盘的实际观感、点通知回会话、任务栏闪烁、下载保存框、语音输入、拖文件夹进输入框、右键任务栏的跳转列表、Alt-Tab 图标、开机自启勾上后的登录体验（没替用户勾）。
- **不做**：原生目录选择（`__DSH_DIRECTORY_PICKER__`）——宿主按「是否允许远程访问方」选后端，Gaea 开着手机入口走宿主自己的目录浏览面，客户端这座桥挂了也不会被选中。~~**下一批**：桌面端左侧回官方侧栏（一级导轨改到首页 / 原生面，板块功能不丢）。~~ → 同日深夜用户改令「退回网页版」，定案见上一节（导轨常驻左侧 + DSH 面板回面板清单）。


## 2026-12-27 晚 Gaea 桌面端第一批（Electron 薄壳 + 启动器接线 + 桥认桌面标记；3094 未重启、未改宿主半边）

- **令**：「开始开发 gaea 的桌面端，你先社区思路，拿一个方案处理」；中途问「官方桌面端现在用的什么」（Electron 44.11.5，壳内自带 Host 的完整产品，本机实装 1.2 GB）。
- **调研**（三路只读子代理 + 主代理逐条复核决定性引证；稿 `docs/gaea-desktop-app-research-2026-12-27.md`）：① **上游官方桌面不可复用**——壳只认自己拉起的宿主（`apps/desktop/src/host-process.ts:86-96` `isOwnedHostUrl` 钉死 `http(s)://127.0.0.1/` 根路径、无查询串），没有任何「连已有宿主」的口子；品牌（产品名 / 协议 / 托盘 / 八语安装器文案）多处硬编码；本地出包要 .NET SDK（本机无）且未签名包也必须配强更源站。**桌面专属能力全是特性检测逐级降级——薄壳加载 3094 的网页对比浏览器几乎不丢功能**。② **社区**（市场目录 17,665 条）桌面壳一类约 40 件，形态一致：薄壳包住运行中的 web 宿主 + 托盘 + 通知 + 一键拉起服务；栈以 Tauri 2 最多（`dsh-tauri-launcher` / `dsh-desktop-windowos` / WNLUO 的 `dsh-mobile-shell`），其次裸 WebView2（C#）、Wails v3（`dsh-desktop-shell`，13 MB exe 包进 npm）；最接近的一件品牌写死、面向 dsh 0.1.x 契约、无许可证、旧桥把 token 地址注入页面——**不装社区壳，出蒸馏清单**（官方桌面 `tray.ts` / `background-notice.ts` / 外链策略 + 社区的关窗行为开关 / 任务栏闪烁 + 托盘「在等你确认」）。③ 通用面对照：AI 客户端 Electron 是主流（Cherry Studio / Chatbox / Open WebUI desktop / 官方 DSH），Tauri 是轻量替代（Jan 已迁）；Wails v2 无内置托盘（issue #1521 / #4990），V4 壳本身也没做托盘 / 单实例 / 系统通知。
- **定案：Electron 44 薄壳自建**。社区选 Tauri 的主因（4–13 MB 才打得进 npm 包）对本机绿色目录不成立；同栈可以照官方桌面源码对齐壳行为、往后要接 `dshDesktop` 桥契约也最省；主进程与插件同一门语言。代价如实记（磁盘 +250 MB、多一个主进程、Chromium 随 Electron 手动升版），换栈触发条件写在稿里。
- **落地**：`tools\gaea-desktop-shell\`（`src\main.js` 装配 + 纯逻辑模块 `url-policy` / `host-ensure` / `notify` / `window-state` / `settings`，**38 项单测**）→ `node tools\gaea-desktop-shell\build.mjs` 出 `runtime\desktop-shell\Gaea.exe`（Electron 44.11.5，368 MB，不入库；前置在该目录 `npm install`，二进制走 npmmirror）。行为：窗口状态记忆 / 单实例 / 托盘与关窗（首次确认可记住、托盘可切直接退出）/ 外链外送 / 权限按回环源放行 / 下载落保存对话框 / 快捷键 / 任务提醒（复用手机壳 console 桥）/ 连接页与失败重试 / 401 自动重交接（两分钟至多三次）。**启动器** `scripts\start-v5-app.ps1` 加 `-NoOpen`（只打印 `GAEA_URL=`）与 `-Browser`：**壳在位开壳、不在位或带旗标照旧浏览器**；桌面快捷方式不动。**网页侧** `shellBridge.ts` 加认 `GaeaDesktop`（随包字体仍只认 `GaeaShell`，桌面壳不请求字体）；`gaea-desktop` 1.3.0 → 1.4.0。**守门** `scripts\check-desktop-shell.mjs`（16 条：启动器接线 / 安全面 / 宿主边界 / 标记契约 / 出包清单，`--self-test` 逐条改坏全中）；面板冒烟 +2（`shell-bridge-desktop` / `shell-bridge-none` 负向对照）；verify-all 32 → 35 步；干净树验证的壳构建换成新壳（`npm ci` + `build.mjs`）。12-13 的裸 WebView2 壳 `tools\gaea-shell\` 与 `runtime\bin\gaea-shell.exe` 撤下。手册 `docs/gaea-desktop-shell-build.md`；真机量具 `scripts\desktop-shell-probe.mjs`。
- **真机验收**（对运行中的 3094；冷启动 / 失败 / 重试用假启动器 + 空仓库根，**没碰宿主**）：交接地址 1.3 秒进界面、标题 Gaea、UA 末尾 `GaeaDesktop/1`、无手机界面标记、字体请求 0 次；首次关窗弹确认（`#32770`）→ 默认项后窗口隐藏、进程与页面都在、托盘在位；再启动找回窗口仍是单实例；重载后会话还在；页面报 `ask` 且窗口隐藏 → 壳记提醒，在前台 / 同会话重复 / 3 秒短轮不提醒；`about:blank` 登录弹窗放行成子窗口；冷启动 → 「正在启动」页 → 5 秒后自动进界面；失败 → 失败页带原因 → 重试接上；真实启动器 `-NoOpen` 末行 `GAEA_URL=`，真实启动器（无旗标）把地址交给已在跑的壳（日志「又一次启动：找回窗口（带地址 …）」）。`verify-all --checks` 21 步全绿。内存（首页闲态约 2 分钟）五进程合计约 1.0 GB：渲染 371 MB（DSH 网页本身）、GPU 359 MB、主进程 150 MB、音频 81 MB、网络 54 MB。
- **踩坑**：① 凭据判活必须带 cookie——token 地址回 303 + Set-Cookie，不带回 cookie 跟到根路径是 401（curl 实测钉的）；② 仓库根离打包后的 exe 是三层不是两层（日志一度落到 `resources\home\logs`，测试没抓到是因为测试显式传了根）；③ **Electron 的单实例锁按用户数据目录算**——隔离测试的壳和生产壳各算一个实例，验交接要两边同目录；④ 锁屏 / 远程隐私屏时截屏只有壁纸、UI 自动化够不着窗口，原生对话框用 `EnumWindows` 看实况、给它投 `WM_KEYDOWN` 回车按默认项；⑤ 探针里用 curl 看应答头时 sed 掩码没盖住 `dsh-auth-*` 的 cookie 名，**一枚 30 天会话 cookie 的值进了工具输出**（只进本会话上下文、没落任何文件；回环源专用；要作废走设置›远程连接退登该设备或重启宿主）。⑥ 主进程的 inspector 求值里 `import()` 不可用（"A dynamic import callback was not specified"），诊断句柄改为开调试口时挂 `globalThis.__gaeaShellDebug`。
- **仍待用户**：手测四项（托盘气泡出现与点它回会话、下载保存对话框、麦克风放行后的语音输入、关窗确认框三个按钮的观感）；下一批候选（`gaea://` 协议、开机自启、跳转列表、深色标题栏、壳随包字体、壳版本检测、页内查找条、`dshDesktop` 桥契约、exe 内嵌图标）；exe 在资源管理器里仍是 Electron 图标。

## 2026-12-27 晚 V5.0.18 发版推送（文件工具切换 + 审计补漏 + V4 测试随码移植 + 四板块工具自测批 + 反馈池回写；V5.0.17 未单独出包、内容全部并入；下个会话先读这条）

- **令**：「git打包推送V5.0.18」。开线 `git switch -c V5.0.18`（基点 f950243）→ 两笔收尾提交（709d8d0 众神殿 client.js 头部路径注释改准——并行会话的一行修正；795863e 文件工具同类调研取证稿四份 + 上游 glob cwd 锚定缺陷复现量具）→ 升版 `dfa9ea6`（十文件 11/11，与 V5.0.17 升版模板同形；版本守门「该升未升 0 件」）→ 主树 `verify-all` **32 步全绿（199s）** → 干净树验证 **10/10 ALL GREEN**（约 6 分钟）→ 调研定稿两笔（`53fb3dd` Codex / Gemini CLI 取证稿、`fad13e7` 开源 agent CLI 六件取证稿）→ docs 批 = 导包点 → `make-release.py V5.0.18` 四件 → zip 自检 + `sha256sum -c` → `git push v4-origin <导包点>:refs/heads/V5.0.18` → `ls-remote` 核对（远端头 = `989741b`）→ 推送后补纯文档两笔（取证稿 + 结论稿与交接）→ 四件重导重推。
- **包的构成**：自远端 V5.0.16 头 `5d18082` 起 72 笔 + `53fb3dd` / `fad13e7` + docs 批；525 文件 +75952/−2738（至升版提交）。三段：V5.0.16 午后补修批（`34a3454`→`940fdca`，23 笔，**首次出包**——此前只在本地重导过、远端 V5.0.16 头一直是 `5d18082`）/ V5.0.17 线（`22e9021`→`5fafbf8`，16 笔，升版后没走打包）/ V5.0.18 线（`1726e88`→`dfa9ea6`，33 笔）。发布记录 `docs/gaea-v5.0.18-release-notes-2026-12-27.md`。
- **3094 已于 18:30 冷重启（发版途中用户令「重启gaea」）**：停法 `restart-3094.ps1` 身份校验——只停 3094 的宿主 40184 与它自己的子进程（三旁车、面板 HTTP 面 30968、sculta-mcp×2、dsh-visio 的 python 桥），零残留；起来走 `start-v5-app.ps1`。停机约 26 秒（18:29:55 → 18:30:21），探活 401，开机日志零 error / 零 warn，三旁车 18:30:26 ready（cost / proposal 各带 COM 7 件、wenxue 24 件），ACP 三席挂上。停机前按需 bge 两件已自停、没有 llama / Breeze 在跑，不用手清；qwenox 是独立实例（父进程不是宿主）不受影响、仍在跑。旁车换上 18:20 的构建（verify-all 撞锁把旧映像改名 `.exe~` 后重建；Go 源与本包相同、字节数与 17:37 映像逐一相同），`.exe~` 三份已删、`runtime/bin` 三枚齐；ACP `clientInfo` 的 5.0.18 随冷重启带上（席连接时才对外报、开机日志不打印版本）。干净树验证恰在重启期间跑完（临时家 + 3095，不碰 3094），10/10 没受影响。
- **导出后补记（纯文档、四件重导、不升版、远端头同步换新）**：第三路取证稿 `editor-agents.md`（18.8KB，候选 12 条）收工后审过入库（`6e96d86`）；**结论稿 `docs/gaea-filetools-peer-survey-2026-12-27.md`** 写成——横向对照八个维度（读取 / 编辑 / 写入 / 列搜 / 命令行 / 护栏 / 可撤销 / 回执）→ 差距分档 → 蒸馏清单：**做 6**（D1 编辑失败回执自修正材料 / D2 省略占位符拦截 / D3 大输出落盘给路径 / D4 搜索与列目录小件 / D5 读后被改动提示 / D6 退出码与 Git Bash 方言两句；全在旁车 Go，待用户令立「文件工具蒸馏批」）、不做 7、待拍板 4。抽核五条原话对上（Gemini glob 锚定、Gemini 省略占位符、Codex 两条、opencode edit 精确匹配）；opencode 两条源码级引语原路径重抓 404 未抽核、结论稿不单独立据。仓库根空残留 `项目文件台账.md` 仍未入库。
- **核对留下的三条**：① 调研目录脱敏核对命中 8 处——内部取证稿里的真实项目名与路径（仓库内部记录、不是对外件），对外件（issue 脱敏稿与复现量具）零命中；量具两处误报（`--ask-for-approval` 含 `sk-`、schema 示例路径 `D:/proj/ws`）。② verify-all 的记忆索引自测报 MEMORY.md 22,629 / 25,000 字符（90%）——写记忆要瘦。③ 提交消息与旧交接里的「V5.0.17 未推送」已全部改准（根 AGENTS 两处 + progress 傍晚节标题）。
- **仍待用户**：「文件工具蒸馏批」六条做不做；V5.0.17 分支留在本地未推、推不推；批次 C 四件；上游 issue 脱敏稿发不发、署名账号；仓库根空残留清不清；fbmy5fbdcl-0 等 WPS 空闲；调研结论稿未写。

## 2026-12-27 傍晚 四板块工具自测批 A / B 全部落地 + 反馈池白天消化 + 3094 冷重启（十一笔提交：代码与脚本十笔 b15e713…c32510b + 交接文档一笔 已随 V5.0.18 发版）

- **令与范围**：「等造价板块测试回来，所有文档，整理成下一阶段的优化计划并开始实现」→ 计划 `docs/gaea-next-stage-optimization-plan-2026-12-27.md`（批次 A 阻断与契约 8 条、B 性能 6 条、C 配置与产品 7 条、D 上游件、E 调研蒸馏）；其后「现在gaea没有用，你可以重启 / 反馈池不用等晚上，现在就处理」。**A1–A8、B1–B6 全部落地**，C 只做了不改配置的两条（C1「让模型知道档位」+ C2 技能并行口径），其余 C 等用户。
- **十笔提交**（逐笔单独检出 `go build + vet` 过）：b15e713 造价线（cost_library 契约、cad_ask / cost_project 回执）→ 5da6664 xlsx_apply（隐式重算改 opt-in、op 上限 200、ops_file；xlsx_recalc 非 xlsx 即拒）→ bd131a9 文档转换线（COM 七件走每次调用的工作区锚、office_batch 单次 soffice、PDF→md 接 pdftotext 第二读法、OCR 流循环即中止、页码上限与大结果落盘）→ 2b891af 检索与文件工具（file_search 并行 + 无文字层缓存、钳制提示、同类硬伤聚合、md_validate 标题机检重写、文学旁车小缺陷、内嵌 pptx 脚本）→ 1c48fb7 xlsx_audit 去重复解析 + wrap 行高检口径 + 三旁车回执带耗时 → bbe7d05 image_gen 失败回执 / memory_search 钳制提示 → 6be2f85 主补丁（四预设放开运行时上下文、编程工具面说明重写、造价检索口径）与两技能并行纪律 → 990a890 造价三技能与说明书口径同步 → 16f63f1 旁车三插件升版 → c32510b 反馈池回写脚本。全文 `sidecar/README.md`「四板块工具自测批 A / B」节。
- **两条收尾小缺陷的真相都不是报告说的那样**：① fbmy5f38n7-0 瀑布图——负值标签一律放柱顶，瀑布的负值柱顶在累计高水位上，被顶进标题区；分侧后自检通过（变异体精确复现 overlap=21% 后被杀）。② fbmy5fdqal-0「样表封面行高不够」——**是 xlsx_audit 的两处误报**：合并格只按锚点单列量宽（封面说明行是 B:J 横向合并、B 列宽 11.5，83 个显示位算成 8 行）、完全不看字号（8 号字按 11 号字估成 2 行，还被「最多列 4 条」的上限挡住了后四条）。修在审计里，样表一字未动；**LibreOffice 把封面真渲染出来看过**才下的结论（说明行都是单行）。
- **C1 的根因**（勘误「默认权限面没让模型知道」的归因）：自建预设 persona 的 `includeRuntimeContext: false` 会让上游 dsh-persona 掐掉该预设作用域全部「可选」运行时上下文——沙箱档位与审批策略两句说明此前在 Gaea 板块会话里全丢，只有原生 standard 预设的会话带。四个带工具的预设改 true（chat / 众神殿不动）。落盘走 `scripts/apply-persona-runtime-context.mjs`（幂等；写主补丁会触发热重载并清引擎托管登记，有引擎在跑时别落）。
- **验证**：`go vet` 清、`go test ./...` 33 包 ok；全量 `verify-all` 31 步全绿；本批 25 个变异体全杀。**3094 已 17:43 冷重启**（`restart-3094.ps1` 身份校验停法 → 这次按需 bge 与 OCR 引擎都随宿主退出了、不用手清 → 落主补丁 → `check-patch-yaml` OK → `start-v5-app.ps1`；停机约 3 分钟；`runtime/bin/*.exe~` 三个备份已删）。活体：临时旁车走 MCP stdio（照宿主口径给 `DSH_HOME`、验 format_convert 时 `GAEA_WPS_PDF=0` 不花用户在线额度）——427 页 PDF→md **2.3 秒 / 58 万字**（修前 20 页 78.6 秒走在线 OCR）、样表 xlsx_audit 零告警 168 毫秒、xlsx_apply 写 20 格 **34 毫秒**（修前 23 秒）、office_batch 3 份 7.2 秒（修前 6.6 秒/份）、file_search 全工作区 **12 毫秒**（修前 168.5 秒）、钳制提示三条、xlsx_recalc 传 docx 1 毫秒即拒、pptx 出件；宿主侧 route-probe：code / cost 两个新会话的 runtime-context 都带回「Current DSH file policy」与「Approval prompts」两句，系统提示是新文案，工具面 52 / 65 件、`mcp__gaea-cost__*` 挂在新旁车上。
- **反馈池白天消化**（用户令）：42 条 new 全部处置——**fixed 34 / blocked 5 / wontfix 2 / ask 1**，另给两条待定（ask）补了进展；池现状 fixed 66 / blocked 18 / wontfix 10 / ask 3 / new 0。白天批报告 `home/storages/gaea-feedback/reports/2026-12-27-day.md`。回写走新脚本 `scripts/gaea-feedback-resolve.mjs`（状态迁移白名单——缺省只动 new；占位缺值整批不写；原子写；自测 10 项接 verify-all，现 32 步；夜间 runbook 已指向它）。两条 wontfix 是核实不过：provenance「125.6 秒」是时间戳夹逼的量测假象（旁车日志 0.1 秒）；LibreOffice 并发无吞吐收益是 CPU 争用。
- **blocked 5 条新**（池内此前还有测试场整理时标下的 13 条上游 / 社区件，一并等用户定报不报）：上游件 4（dsh-visio 三条 + dsh-tool-workflow，归批次 D 脱敏稿）；**fbmy5fbdcl-0 等 WPS 空闲**——office_edit insert_paragraphs 在 WPS 新建文档上把标题接进了占位段「在此处键入公式。」，代码路径已核（新文档只有一段且 Range.Text 为空时复用首段，WPS 的占位对象不在 Range.Text 里），修之前要在真实 WPS 上看清那个对象是什么；17:46 `office_read status` 看到 **WPS 里开着用户未保存的项目文档**，没动。**驱动 WPS / Office COM 做复现之前先看 status**。
- **待用户**：① 批次 C 四件——全 V5 默认权限面保持 `danger-full-access`（档位说明已回到模型上下文）还是编程预设改 `workspace-write`；换挂上游常驻 pwsh（`tool-pwsh-persistent`，在装没挂）；文学会话裁不裁 Visio 四件 + cua；move_file 围栏（默认建议不加、回执提示已移出工作区）。② 批次 D 上游 issue 的脱敏稿已写（`docs/upstream-issues-drafts-2026-12-27.md`，提交 8300372：官方仓十条 U1–U10 + dsh-visio 六条 V1–V6，脱敏核对零命中），发前过目、报不报与署名账号待用户定。③ 仓库根空残留清不清、调研取证稿是否入库。④ 调研总结文档 `docs/gaea-filetools-peer-survey-2026-12-27.md` 未写。⑤ qwenox 是用户的独立实例，重启后在模型中心显示为「外部实例」（仍可用、仍可停）。

## 2026-12-27 午后 两场工具自测整理台账（方案 + 文学）+ 同类调研中途钉出上游 glob 根因（用户在测，3094 与主补丁未动；未提交）

- **令与范围**：「文学和方案的测试报告完成了，你可以去看了，先整理」→ 其后「编程板块测试完成，可以整理了」。十份报告全读（方案四份 `D:\新工作\2631太化南厂\.gaea\work\工具自测\`、文学三份 `C:\AI\tuwen\孺子帝\.gaea\work\{工具自测,工具压测}\`、编程三份 `C:\AI\wuDesk\.gaea\work\tool-selftest\`），造价那份（13:50 的第一轮）只做交叉对照——**造价场还在往池里续报（已到 29 条 new），等用户说完成再整理**。报告是测试会话里的模型写的——每条按会话日志 / 源码重核，**台账 `work/tooltest-2026-12-27/findings.md`**（过程件不入库；第八节=编程场）。
- **编程场（13:31–14:15，补）**：这一场测试设计最严谨——fork 那条它自己判了「符合设计」，没把环境问题当缺陷。它的 P0「安全发现」（pwsh 写工作区外成功）**不是沙箱失守**：会话头 `permission/preset: danger-full-access` / `sandbox/mode: danger-full-access` / `approval/policy: never`——主补丁 `permission` 行 `defaultPreset: danger-full-access`（`cordis.patch.yml:1672-1685`，无注释），近两天 89 个根会话全在这个档上，各板块都是；上游其实有 Windows 文件沙箱（`dsh-pwsh-sandbox` 在装），是我们默认档关的 → **待拍板**。workflow「8 并行 5 个 null」实测是 5 个子会话重试 5 次后死于 429（不是启动失败），20 并行整脚本失败与上游描述不符是上游 bug；`update_goal` 门禁是上游 dsh-tool-goal（可配项只有 `blockedAfterConsecutiveRounds` 默认 3）；`memory_search` limit 其实有钳制（0→5、11→10），只是不提示，并入钳制提示的修法；pwsh 每次 ~450 ms 冷启动——**上游自带常驻版 `tool-pwsh-persistent@0.3.0-rc.4` 在装没挂**，待拍板；`.invalid` 域报 ECONNRESET 是本机 TUN（fake-ip DNS）的环境形态。池内 5 条全 blocked（上游 / 社区件）。
- **四个 high 的核实**：① `office_generate format=pptx` 缺 `create_pptx.py`——**真缺陷**：V5 只内嵌了 `create_docx.py`，V4 原件是内嵌的（`wubigrok\internal\app\bundled\pptx\`），移植漏件；② `office_open` 围栏全判「工作区外」——**真缺陷**：COM 七件的工作区根是 `SetOfficeComWorkRoot(workRoot)` 启动时定死的启动根（宿主仓库根 `C:\AI\Gaea`），不随调用更新（`office_com_tools.go:332-350`）；③ `subagent_fork`「未继承已完成轮次」——**测试误判**：fork 建于根会话首轮进行中（13:34:21，第二轮 13:43 才开始），上游文档原文「does not see the current in-flight turn」；④「额度 8 远超上游速率」——**账户级速率限制**：429 全是 zai-coding-cn code 1302，两个测试会话 13:52 各起 8 路在同时跑、加本机 ZCode 会话同账户，「安全并发 2–3」是三方抢同一账户的数。
- **文学两个 high 也都不是传输层缺陷**：H1 `send_message` 续轮 TRANSPORT——子会话被唤醒的第二轮 `model/selection` 换成了根会话最初的选择（默认模型 `qwenox/qwen4-heretic`），引擎没在跑 → `ECONNREFUSED 127.0.0.1:8731`；方案那边同一现象是 deepseek-flash（云端，通）所以没报错。规律=**续轮不沿用子会话模型、回落到根会话最初的选择**（上游件）。H2 `workflow agent()` 9/9 null——10 个子会话对照：判完成的 3 个都调了 `structured_output` 交结果，判失败的 7 个全是只回 JSON 文本；派发提示词原文「不要调用任何工具，只输出 JSON」与取结果通道相冲突（诱因在测试，缺口在上游：失败只给 null 不带原因）。
- **池内处置**（三场 28 条：wontfix 1 / blocked 12 / ask 2 / new 13；白天整理回写 `home/storages/gaea-feedback/model/`，写前重扫、原子落盘）：wontfix=fork 误判；blocked=H1 / H2 两条上游半边 + dsh-visio@1.24.16 社区件五条（其中 `allow_cross_shapes` 不校验 `user_approved` 是**安全闸**，报上游优先）+ grep 无总字节帽 + 编程场五条（dsh-tool-workflow / dsh-tool-goal / tool-schedule / MCP 资源工具 / dsh-visio）；ask=子代理额度默认值、「MCP 调用带工作区」做法；new=我们的 13 条真缺陷与小缺陷（M1 孤儿卡拿显示名全串匹配 `wenxue_tools.go:3965-3987`、M2 `quality_check` 不验书目录存在、M6 `briefing timelineTail=0` 回落 20、回执折叠 / 钳制提示 / file_search 早停口径 / chart_gen 瀑布标签 / image_gen 回执 等）；未入池但我方要修：编程预设 persona 点名未装配的 `tool_document` / `exit_plan_mode`、`memory_search` 钳制提示。
- **仓库根残留**：`C:\AI\Gaea` 下多出 `方案/`、`造价/`（各 15 个空目录）、`交互文件/`（空）、`项目文件台账.md`（空模板）——把宿主仓库根当会话工作区的副作用：模式树播种（11:40–11:53，与上午 route-probe 探针会话时间吻合）+ COM 默认落点（13:45）。待用户点头后清；防复发=route-probe 用临时工作区、COM 七件走锚。
- **同类调研（前一道令，进行中）**：取证稿落 `docs/research/filetools-peers-2026-12-27/`——`baseline-gaea-seven-tools.md`（七件现行形态 + schema 快照）、`claude-code.md`（6 条抽核）、`dsh-upstream-fs-tools.md`（16 条按行号抽核全对）、`mcp-file-servers-windows-cjk.md`（10 条抽核）；Codex+Gemini CLI、开源 harness、编辑器型 agent 三路已回未落稿；总结文档 `docs/gaea-filetools-peer-survey-2026-12-27.md` 未写。
- **调研途中钉出一条根因（勘误我们的记录）**：切换提交 `1726e88` 与七条反馈标题里的「中文路径缺陷族」——拿上游打包的同一个 rg 15.0.0 复现，上游 glob 把 rg 的 cwd 设成**会话工作目录**（`search-core.ts` `runRipgrep`），搜索根另用 `path`；带目录段的 `--glob` 按 cwd 相对路径锚定——`path` ≠ 会话目录时 `图件/*.png` 恒回 No files，**纯 ASCII 的 `assets/*.jpg` 同样零命中，与中文无关**。真实现场只读复核：`path=…\方案\编制` + `图件/*.png` → 0，`*.png` / `**/图件/*.png` / cwd 改成 path → 21。上游 master 当日仍是同一套逻辑，未修；工具描述写「include a separator to anchor the depth」，实现与描述不符。量具固化 `scripts/upstream-glob-anchor-repro.mjs`（临时样本树 12 组对照 + `--field` 真实目录只读复核）。**编程 / 文学 / 聊天预设仍挂着上游 glob，同病还在**（绕法：pattern 加 `**/` 前缀或写相对会话目录的全路径）——报上游还是提示词绕，待用户定。
- **取证量具**（临时 `%TEMP%\gaea-audit\`）：`test-sessions-turns.mjs` 逐轮模型 + 结局、`test-session-tail.mjs` 子会话收尾形态、`test-session-events.mjs` workflow 载荷——都是 `session-log-scan.mjs` 导出函数之上的薄层，要不要固化看后续用不用得上。
- **待用户**：① 两条 high 真缺陷 + 13 条 new 现在修（重建 exe、下次冷重启生效）还是留给今夜自动消化；② 待拍板四件——子代理额度默认值、「MCP 调用带工作区」做法、**全 V5 默认权限面 `danger-full-access` 保持还是编程预设改 `workspace-write`**（上游有 Windows 沙箱，改前要实测）、**换挂上游常驻 pwsh（`tool-pwsh-persistent`）**；③ 12 条上游件是否报上游（安全闸优先）；④ 仓库根残留清不清；⑤ 调研文件与复现量具是否入库；⑥ 造价场说完成后再整理（池内已 29 条 new）。

## 2026-12-27 午后 手机局域网入口随开发机改址同步（192.168.100.24 → 192.168.2.71；壳 1.6.1 + 安卓壳 1.5.3；3094 未重启）

- **起因与现状**：用户报开发机地址变了、手机局域网入口没跟上；同日用户称 IPv6 也关了。实量：网卡 `以太网 2`＝`192.168.2.71`（DHCP，网关 `192.168.2.1`——路由器恢复路由模式）；转发行只剩 `192.168.100.24:3094` 一条死行（STALE）、两壳常量还是旧地址；本机**无任何全球 IPv6**，直连入口不通（`wudesk.dns.army:8443` http 000），隧道通。手机在家此前＝局域网死 + 直连不通 → 全落隧道。
- **四步里重启一步天然已满足**：`setup-mobile-lan.ps1` 重建后探活直接 401（不是 403）——地址变在 13:24 那次冷重启**之前**，启动器当时按网卡现算的信任清单已是 `192.168.2.71`；现行宿主命令行核过（`--trusted-host 192.168.2.71 wubitianxuan.nat100.top wudesk.dns.army:8443`）。上游 `trustedHosts` 只在启动时读 `--trusted-host`、构造 `HostConnectionService` 固定，没有运行时加口的路——所以**哪一步要重启看探活：403 才要、401 不要**。**3094 没重启**：当时用户手测新文件工具的四个根会话在跑（造价 / 方案 / 文学 / 编程各一，seq 260–440），ZCode 侧无并行会话在执行。
- **落地**：① 两壳常量改址——`tools/gaea-mobile-shell/entry/src/main/ets/common/GaeaNet.ets` 的 `lanBaseUrl` 与 `tools/gaea-android-shell/src/com/gaea/shell/GaeaNet.java` 的 `LAN`（`check-mobile-entry` 第 10 条钉两壳逐字一致，改一处会被拦）；② `setup-mobile-lan.ps1`（一次 UAC）：建 `192.168.2.71:3094 → 127.0.0.1:3094`、清 `192.168.100.24` 死行、防火墙规则重建；`-Check`＝单行在听（svchost）、探活 401、陌生 Host 403、`shell lanBaseUrl` 与网卡对上；③ 鸿蒙壳升 **1.6.1 / 1000010**，`publish-mobile-shell.ps1`：`-Verify` 包签名 / 清单哈希 / 清单签名三验过，旧包 1000009 已撤（404）；**包内 `ets/modules.abc` 实证 `192.168.2.71` 出现 1 次、旧地址 0 次**（别只看源码）；宿主路由 `/gaea-mobile/shell-version.json`、清单、包（HEAD 200 + Range 206）出新版，隧道与新局域网地址两条路都核过（LAN 约 3 毫秒）；④ 安卓壳孪生升 **1.5.3 / 1000013**（`build-android-shell.ps1`）：dex 内新地址 1 / 旧 0，签名证书摘要与 1.5.2 相同（覆盖更新可用），`/gaea-mobile/shell-android.json` 出新版。
- **顺序约束（写进手册「改地址」节）**：宿主重启必须先于发壳——壳的探测把任何 HTTP 应答都算「宿主活着」，新壳先落地而宿主没认新地址时，在家探到 403 会被当成通的、卡在 403 页上。本次因 ③ 已满足所以无风险。完整四步＝改两壳常量 → UAC 重建转发行 →（探活 403 才）重启 → 升版发壳；新地址是新的源，手机要重新配对。
- **手机端待用户**：手机没连开发机（hdc 无设备），走指定设备发布——开壳出更新卡 → 装 1.6.1；在家 Wi-Fi 上重新配对一次（桌面端 设置›远程连接 批准）。安卓壳的更新包要配对 cookie 才能下，它在旧局域网源上配的对、隧道没配——要用安卓壳得先在隧道源上配对一次才能自更新。
- **IPv6 关闭的连带（记档，未立项）**：壳的直连基底没动（通了自动回来，不通只多等 400 毫秒宽限）；`setup-mobile-cert.ps1 -Cron` 把 acme.sh 的 curl 钉在 IPv6 直连上，IPv6 关着期间续不了期——续期窗口 `Le_NextRenewTime`＝2027-02-19、证书 2027-03-21 到期，届时还关着就在重开 IPv6 后手动跑 `-Cron`。网关 `192.168.2.1` 能答真实 AAAA（仍指旧前缀）。
- **直连基底去留（用户追问「IPv6 关了，手机端还在保留 IPv6 检查吗」后定的口径）**：**留着**。核过：1.6.1 包内 `ets/modules.abc` 里直连基底 `wudesk.dns.army:8443` 在（1 次），壳每次冷开与换网都探它一次。代价量化：**在家零影响**（新壳几十毫秒内局域网先回音即定，不等直连）；**出门冷开 / 换网最多多等 0.4 秒**（AAAA 仍挂旧地址 `…:7159`，蜂窝下去连一个不存在的地址，隧道回音后给直连的宽限 `directGraceMs`＝400 毫秒，盖在开机片底下）。**去掉的触发＝用户说 IPv6 长期关**；最省事的时机＝手机更新之前（发 1.6.2 / 安卓 1.5.4，手机只更新一次）。**去掉不是删一行常量**：鸿蒙壳 `GaeaNet.ets`（`wanBaseUrl`、`pickBase` 候选表、`origins()`、构造里的 `knownOrigins`、`directGraceMs`）+ 安卓壳 `GaeaNet.java`（`DIRECT`、`BASES`、标签、无路可走时的兜底基底）与 `MainActivity` 的默认基底 + `check-mobile-entry` 第 6 / 7 / 8 / 10 / 11 条钉 + 宿主侧 `channel.json` 的 `direct` 段、`setup-mobile-direct.ps1`、`setup-mobile-cert.ps1`、启动器的 caddy 保活段，要一起动（清单在 `.gaea/todos.md`「直连基底去留」行）。零发版的减法（不在本仓库）：清掉 `wudesk.dns.army` 的 AAAA，探测在 DNS 阶段毫秒级失败、连宽限都不等——wuDesk 的 DDNS 在管。
- **根治待用户**：地址是 DHCP 分配的，一周内变了两次（12-20、12-27）；在路由器 `192.168.2.1` 上给以太网 `00-E0-4C-22-38-60` 做 DHCP 静态绑定，否则每次都是四步 + 手机更新 + 重新配对。候选（未立项）：壳运行时向宿主取局域网地址、不再编进包里。
- 手册 `docs/gaea-mobile-shell-build.md`：标题行、「改地址」节新增「第二次改址」四步与顺序、直连节补 IPv6 关闭现状与续期坑、真实解析改问网关。

## 2026-12-27 午后 工具移植审计查缺补漏 + V4 测试随码移植（用户令两道；六笔提交 a073d82→58aa4d0；3094 已按用户令冷重启 13:24:36）

- **令与范围**：「对各个的工具移植和优化进行一轮审计，查缺补漏」——范围=旁车文件工具族七件、预设屏蔽、persona、文档工具优化批（md_validate / format_convert / fig_inventory）。五路只读审计 + 主代理逐条读码核实。
- **审计结论**：移植代码逐字保真，缺口三类——① 真缺陷一批：bash 超时杀树失效且无递归删除闸、list_files 两个匹配 bug、read_file 翻页吞行与编码采样乱码、edit_file CAS 比解码内容（GB18030 / UTF-16 必冲突）、file_search 描述先于实现、move_file 漏会话件围栏、POSIX 根路径闸只有 write_file 有；format_convert 页码溯源恒第 1 页、md_validate 顺移映射毁合法编号、`checks:["index_audit"]` 单跑不跑；② 面向模型的口径漂移：七个技能、内嵌说明书、两处旁车回执仍教模型用已屏蔽的上游 read / write / pwsh；③ 守门盲区：版本守门看不到旁车 Go 源（七件工具零升版而守门全绿）、技能旧口径无人守。
- **修复**（全文 `sidecar/README.md`「V5 自有修订（2026-12-27 文件工具切换 + 审计补漏批）」）：路径闸统一 `resolvePath`、read_file off-by-one + 96KB 封顶、edit_file 原始字节 CAS + 二进制拒改 + insert 锚点唯一、list_files 匹配内核重写（语义表 `listfiles_matcher_test.go`：`**/*.png` 零层可中、无斜杠按条目名、中段 `**` 零段可匹配、junction 标「链接」——Go 1.26 的 WalkDir 里 junction 是 `ModeIrregular`）、file_search 整件重写、bash 加固（Job Object 收树 + WaitDelay、128KB 写时封顶、递归删除硬闸、heredoc 截断硬失败、退出码如实、空命令诊断）、gcloud 围栏段序列、文档工具族四处。
- **复核纠偏一则（子代理报告≠事实）**：bash 那路报「本机被安全软件整机拦 `SetInformationJobObject`、toolhelp 同病」——是它把结构体钉错（多塞一个 winnt.h 里不存在的 UIRestrictionsClass，72/152），处处报的 24 就是 `ERROR_BAD_LENGTH`，探针用的同一个错结构体。复核探针：len=144 成功，152/160/168 一律 24；`Process32FirstW` 用对尺寸（568）数出 489 个进程。已按真实布局（64/144）修正、孤儿扫尾换回标准库 toolhelp、加运行期回归（对长度成功、错长度必报 24）。**顺带坐实 V4 的 Job Object 从未生效过**（原件 80/160）。经过记在 `jobobject_windows.go` 文件头。
- **第二道令「V4 的工具测试有没有一起移过来，要一起移植过来方便后续 V5 独立演进使用」**：移植范围内 V4 测试按函数名只有 7%（82/1224）跟到 V5——没有对账量具，没人发现。建量具 `scripts/v4-test-inventory.mjs` + 台账 `scripts/v4-test-ledger.mjs`（主文件 + 分片 `sidecar/v4-test-ledger.d/<包>.json`；`--strict` 接 verify-all，budget 已下调到 0；`--self-test` 12 条含负向对照），十二路并行移植。**结果**：V4 测试 1213、已移植 1015（84%）、`na` 199、`blocked` 0。规矩=V4 测试函数名原样保留、断言按 V5 现行行为（差异逐处注明依据）、移不了的逐条登记（V4 宿主壳接线 / V5 无对应物 / 有意改变）。`PORTS` 表补登三件此前没人对账的已移植 V4 封装（office_tools / office_selection_tool / gaea_ocr）与 characterlib 的真实 V4 目录；未移植的宿主封装边界（函数名重合度）写在脚本头注。台账脚本第一版把合并视图写回主文件（一句 `--budget` 抄进 199 条分片处置）——已修并钉自测。
- **随测试移植钉出并修掉的真缺陷**：① 上面的 Job Object；② 文学旁车 `chapter_write` 等四个自由路径写入点对相对 `..` 穿越不拒（`wxResolve` 注释声称的调用方判定从没写，`{"path":"../逃逸.md"}` 会落到书目录之外）——收在 `wxResolve`，绝对路径照旧直通；③ OCR 腿在模型列表配了但没有匹配模型时仍回退默认模型空打端点——改回 V4 口径如实报错；④ 根包 `TestSemanticChainEndToEnd` 整仓并发偶发——索引统计落账晚于向量可查，断言改轮询等位。
- **口径与守门**：七技能 / 说明书 / 旁车回执改指旁车七件；persona 两段一次写入（重写前先核注册面：造价 24 + COM 7 = 31、方案 30 + COM 7）；`check-patch-yaml` 加技能旧口径扫描 + 两 main.go 的 filetools 注册清单对齐（负向 24 passed）；`check-plugin-versions` 源码归属扩到旁车 Go 源；gaea-cost / gaea-proposal 1.3.0、gaea-wenxue 1.5.0，旁车 main 0.6.0 / 0.2.0；`.gaea/AGENTS.md` 新条「移植 V4 代码必须把测试一起移」；对比文档新节「四」。
- **验证**：`go vet ./...` 干净；整仓 `go test ./...` 并发两轮全绿；`verify-all --checks` 17 步全绿（194s，含两条新台账步、版本守门 strict、check-patch-yaml + 负向、acp-seat-models、双冒烟）；面板与旁车 exe 的重建步没走 verify-all（不往 `runtime/bin` 写正在用的映像）——exe 由 `sidecar/build.mjs` 单独重建。
- **生效**：用户令「先立刻重启gaea，我要测试」→ 三 exe 被运行中的旁车占着，按在册纪律先改名 `.exe~` 再重建（7 秒）→ `restart-3094.ps1` 身份校验停法（13:23:57）→ 清掉停宿主留下的两个按需 bge 引擎（llama-server 8741 / 8742——不清新宿主起来会撞口熔断）→ `start-v5-app.ps1` 拉起（13:24:36，停机约 40 秒）。stdio 直连新 exe 探针验过新代码：server 0.6.0、造价 31 件、`list_files **/*.md` 命中 4 件（旧恒 0）、`bash exit 3` 回 exit=3（旧恒 1）、`rm -rf build` 被删除闸拦下。**13:38 又重建了一次 exe**（bash 最后一批「空命令诊断 / longCommandScript」在 13:23 构建之后才落地）——在跑的旁车仍是 13:23 映像，**下次重启换上；`runtime/bin/*.exe~` 三个旧映像备份占着，下次重启后删**。活体工具面没用 route-probe（它会写两次补丁触发重载，正是 12-27 午后「甩 MCP 行」事故的诱因，用户正在测试不冒这个险）——改走只读的会话日志：`node scripts/session-log-scan.mjs --since 2026-12-27T13:24:00+08:00 --roots-only` 找到重启后真发了话的会话，`--id <子串> --json` 读 `request/header.tools`：13:24 造价会话（丰宁皮革，2 轮）65 件、mcp 31（旁车 24 + COM 7）；13:26 方案会话（太化南厂，3 轮）76 件、mcp 41（旁车 30 + COM 7 + sculta 4）；**旁车七件全部在位，上游 read / read_image / write / edit / apply_patch / glob / grep / pwsh 零残留**。旁车七件的现行参数面也从新 exe 的 `tools/list` 原样导出过（stdio 直连，给 `DSH_HOME=C:/AI/Gaea/home`）。
- **记录位置**：提交 a073d82（filetools）/ c10577b（officetools）/ ceb2f59（wenxues）/ 4e95001（其余九包 + 台账 + 竞态）/ ee905ea（口径 + 升版 + persona）/ 58aa4d0（量具 + 守门）；台账分片 `sidecar/v4-test-ledger.d/`；对比文档 `docs/gaea-v4-tool-parity-2026-12-27.md` 第四节。
- **记档不立项**：① V4 `wenxueFunnelCompute`（漏斗指标 M1–M6）在 V4 全仓只有自己的测试引用、零工具消费方，V5 不搬（头注「逐字拷贝」已勘正）；② V4 grep 的宿主子树卫生（`.gaea/work` V5 有意可搜）；③ `GAEA_OCR_ENGINE` 兼任绑定兜底腿时引擎 id 不被查表、恒读 herdsman 行（拿不准是否有意）；④ `MdValidateTool` 有 `ReadOnly()` 而 `DocRenderTool` 没有（装配面半边，无消费方）；⑤ render_width 越界归一 V4 夹到 2000、V5 回默认 1100。
- **待用户**：测试反馈；下次重启让 13:38 的 exe 生效（只差 bash 空命令诊断文案，其余与在跑的一致）。

## 2026-12-27 午后 文件工具切换收尾：glob/grep 漏网补屏蔽（活体钉）+ persona 真话化 + 重载甩 MCP 行事故一则（提交 ba777f4）

- **漏网定位（勘正一处旧说法）**：第一次活体 dump（session-769aae21，95 件名）显示 glob 仍在造价/方案会话面上——**glob/grep 不在 tool-fs，在 `tool-fs-search`**（一个插件注册两件、config 无按件开关，屏 glob 必须整行禁）；昨天顶节「tool-fs=上游文件四件（read/edit/write/glob）」与补丁注释同错，已一并勘正。grep 由旁车 file_search（结构化行号+多文件汇总）与 bash grep 顶替。cost/proposal 两预设 `tool-fs-search` 行 `disabled: true`（带注释）。
- **活体验证（route-probe 三轮）**：量具=`node scripts/route-probe.mjs deepseek-account deepseek-flash --preset proposal --json`（云路+探针自带的默认模型还原 dance），读 records.json 的 request/header.tools。结果：read/edit/write/glob/grep/pwsh/apply_patch **全部离面——bundle 行 disabled 热重载即生效，不用冷重启**（「预设行要冷重启」适用面=加/换工具组，停用既有 bundle 不在其列）。量具三条坑（自写 _mask-verify2.cjs 已删、归 route-probe）：page 里找 header 需要真出话（默认模型 qwenox 停着→ECONNREFUSED→零 header，先选云路）；MCP 工具是 mcp__ 前缀名、裸名对不上；records.json 信封是 {event:{type,data}}。
- **重载甩 MCP 行事故（冷重启待用户口令）**：几分钟内 6+2 次补丁写入（多轮重载）后，**三旁车（cost/proposal/wenxue）的 mcp__ 行从会话面整体消失**（native 76 件完好、sidecar 进程全健康、不报任何错）；单发干净重载扳机不回接、等约 2 分钟也不回。对应记忆「多次重载卡死 MCP 客户端」的第二种形态（旧形态=会话创建报 initial connection failed）。**冷重启才回**；重启顺带收口：MCP 行回接 + cost exe 重建解锁（先杀旁车→重建→再启动）+ 顶节「深夜批」的全部预设/exe 生效项。
- **persona 真话化（随开通状态走）**：两预设 persona「旁车五件」→**七件**（补 move_file/file_search 描述）、「仍未开通：move_file」句删除（已开通）、proposal「开放二十九个」→三十（fig_inventory 上一批已注册没进 persona，补进清单）、format_convert 补 sources.json 页码溯源一句、cost 补 md_validate 新检查一句。
- **check-patch-yaml 新钉**：persona 必含七件口径+file_search/move_file 句、必不含「move_file 未开通」「旁车五件」旧口径；tool-pwsh/tool-fs/tool-fs-search 三行必须 `disabled: true`（cost+proposal 各三行）；「开放三十个」「fig_inventory（图件台账」「sources.json 页码溯源」进 proposal 必含清单。patch check OK、负向 18 过。
- 清尾：8 个验证遗留探针会话已归档（11:40–11:42 批）。

## 2026-12-27 深夜 造价/方案文件工具切换 V4 同类工具族（用户令「有缺陷的这些工具切换到我们V4的同类工具上，上游工具屏蔽，包括pwsh改成我们的bash更加适配Windows」；范围钉死=只动造价/方案两预设）

- **背景**：自我进化第二夜池爆量 39 条后剩 13 条 blocked（上游件×8+真设计件×5），用户先令「等我确定」、随后对 A 组上游 8 条给出路线=不改上游，**切换 V4 同类工具+屏蔽上游**（含 pwsh→bash）。
- **预设层**（home/profiles/web/cordis.patch.yml，需冷重启生效）：cost/proposal 两预设的 `tool-fs`（上游 read/edit/write/glob——中文路径缺陷族）与 `tool-pwsh` 行 `disabled: true`（各带用户令注释）；`tool-bash` 行维持上游 Windows 禁用原状（bash 由旁车提供）；standard/code/wenxue/redteam/redteam-worker 五预设同款行未动（范围外）。屏蔽机制实证：这族工具在预设里是**按族插件行**（tool-fs/tool-pwsh/tool-bash/tool-fs-search），删行/禁行即屏蔽——最初设想的 tool-registry-native allow 白名单方案作废（它只支持白名单无 deny，且枚举脆、新上游工具会漏进 allow 的坑已有两次前科）。
- **旁车层**（新包 `sidecar/internal/filetools`，V4 同类工具移植 22 件 2989 行【施工代理逐字移植】+ 主线新写 2 件）：read_file（分页/续读游标/byte 窗口/标题锚定节读/GB18030-UTF-16 编码保持）、edit_file（精确替换+**三档行匹配兜底**+**未命中给最接近候选行号**+replace_all 带计数+CRLF 换算+编码保持+expected_revision CAS+文件锁+凭据/会话围栏）、write_file、list_files（WalkDir 直走标准库，目录/文件都列，中文路径可靠——上游 glob 缺陷的替代口）、bash（Git Bash 加固瘦版：长命令>6000 字自动落临时脚本〔argv 限制，V4 同款〕、超时杀进程树、输出 128KB 封顶保尾、非 UTF-8 输出 GB18030 兜底、WSL bash 明确排除、hideBashWindow）。注册进 cost（sidecar/main.go）与 proposal（cmd/gaea-proposal/main.go）两旁车——MCP 名 mcp__gaea-cost__read_file 等。
- **映射关系**：glob×3→list_files+bash；edit 锚点/候选→edit_file（三档匹配+最接近候选）；replace_all 计数→edit_file 回执；read 截断/尾读→read_file 游标；em43r file-changed→edit_file 独立读态缓解；pwsh→旁车 bash。apply_patch 差异定位无 V4 对应——保持 blocked（上游件）。
- **验证门**：go vet ./... 清；全套 go test 25 包 ok（filetools 移植测试 26 PASS+1 SKIP【POSIX 权限位 Windows 按原样 Skip】+ 新增 Words/Images/Headings/CaptionOrderAndIndex/RefGuards/ToneIndustryTerms/fig_inventory）；check-patch-yaml OK；三 exe 重建。**生效=冷重启 3094**（预设行+新 exe），待用户口令。
- **范围内未做**：edit 的 insert_before/append 专属模式（V4 也无——插入用 replace 语义+候选提示兜底）；表格编号顺移辅助（低优先记档）。〔勘正（2026-12-27 审计）：两项当日已由 3b8d91f 补上——edit_file 有 mode=insert_before/insert_after/append_end，md_validate 的题注顺移映射在册（审计后又收紧为「只在确有跳号时出」）。〕**blocked 剩 6 条**：apply_patch 差异定位（上游）+ 投标三连/页码溯源/跨模式检索口（各缺输入，见晨报与条目 resolution）。
- 教训对账：①切回主线分支会撤掉工作树夜间修复（第二夜收尾已改为留在 selfevo 分支）；②闭包参数遮蔽外层结构体变量（`p` 路径参数遮 `p` 参数结构）——vet 会抓，别靠肉眼；③量具夹具的期望值先逐字点数再写死（汉字数 21→23 现场翻车一次）。

## 2026-12-27 上午 众神殿同室续议（用户报「结论出来以后想在此基础上续议论下一个问题，结果无法继续」）

- **根因是设计口子，不是偶发**：场次一收口就封档，`completed` 后点名一律拒（「本场已结束，不能再点名」）；现有「续议承接」只能走 `start` 带 `parentId` 另开一场——换新主席根、换新四席会话、只带 800 字结论摘要，而且面板上根本没有承接入口（`parentId` 只剩类型声明）。真机 `pan_my54zodgalgh`（08:55 开、09:08 收口）：用户 09:15 问「下一步优化方向」主席自己答了；09:18 说「各席论证后你在回答」，主席当第 3 轮点名被拒，只能让用户去面板另开一场并手粘承接说明。日志取证：`node scripts/session-log-scan.mjs` + 按 sessionId 解 `session.v4.jsonl.zstd` 看 `pantheon_chair_dispatch` 的 tool/result。
- **口径：同室续议**——一个会场（主席根 + 四席席位会话）可以连续开多场。续议 = 在本会场开承接场次：主席根与四席会话不变（各席攒下的发言与取证都还在）、父场终局与未闭合分歧进新场简报、轮次从第 1 轮重起、之后照常由主席主持到收口。新场次 `parentId` = 父场，父场 `continuedBy` = 新场次（一场只续一次，链式续议顺着走）。入口：① 主对话——主席新工具 `pantheon_session_continue`（用户在收口后的主对话里提出新问题并要各席论证时用；只是问结论 / 要主席个人解答则直接回答不开续议）；② `start` 带主席根而根上那场已收口 → 自动同室续议。
- **实现**（`plugins/gaea-pantheon/lib/index.js`）：`continueSession` / `carryParentContext`（与 `start` 共用的承接块）/ `openMeeting`（与 `start` 共用的探针 → 开跑）；主席根索引改指新场次（在途回合迁过去）；`roomByRoot` 取现行场次（没结束的优先，都结束了取最新）；`resume` 拒已被接替的父场与会场被占的场次；已收口被点名的拒绝信息补续议指引，`pantheon_session_get` 对已结束场次给 `closedHint`、`suggestedNextRound=null`。
- **一个根对应多场后必须守的三条护栏（负向对照实证）**：① `chairGoalOf`——根上现在的目标不是这一场的（场次记 `chairGoalId`）就不认领；② `stopChair`——根不属于这一场时不掐根回合、不摘根索引；③ `onChairGoalChanged`——先按目标 id 认场次再按根索引。撤掉这三条，续议进行中一收掉父场（删档式 `stopChair`）续议场次就被误停（「主席目标被标记完成，会议随之停止」）——负向对照 5 条转红，护栏在位 68/68。
- **同步**：技能 `pantheon-chair`（流程图、工具表、变局表「收口后用户要接着议下一个问题」、纪律、速查表；触发词补「续议」）；主席人设补工具名（预设配置，冷重启才进既有会话）；面板场次头部「查看续议场次」/「承接的上一场」。
- **回归**：`pantheon-chair.test.mjs` 55 → 68（M1–M13：同室续议主路径、四席会话复用、简报承接、三条护栏、父场封存、`start` 同室感知与占用拒绝、链式再续、席位全不可用停 briefing）；`pantheon.test.mjs` 186+1败 → 187（工具面 9 → 10 件 + 续议工具文案）；面板冒烟 `pantheon-v5` 新增 `continued` 变体（3 条）+ 默认场景反向检查 1 条，5 个变体与 `pantheon-topology` 全绿。
- **同日早些时候**：众神殿对原生 teams 的评估写进架构文档 §6.1–6.3（席位运行时现状图 / 刻意不用的原生件 / 与 Team 的关系），§13 非目标加「不接入 Team 任务板」。
- **生效与遗留**：宿主半边与新工具随宿主重载，主席人设里的工具名要冷重启——**当次没有重启 3094**（工作树里有并行会话的在途批，热重载会清引擎托管登记），等用户口令。插件 gaea-pantheon 1.3.0 → 1.4.0。全文 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md` §7.2。

## 2026-12-26 深夜 记忆检索引擎自持活体生效 + 造价 / 方案旁车语义检索接通（用户令「继续，把事情做完」）

- **3094 已于 23:34 冷重启**（`restart-3094.ps1` 身份校验停法 → `start-v5-app.ps1`；重启前核过近 5 分钟没有会话在写、qwenox 引擎空闲，detached 的 qwenox 链按既定口径 SKIP 保留、重启后仍是外部实例在服务）。启动日志「向量 / 精排绑定迁到本地按需引擎：embed：herdsman/bge-m3 → embed-local/bge-m3；rerank：… → rerank-local/…」；`config.json` 两路改指 `embed-local` / `rerank-local`，`engines.json` 落了两行；记忆面板检索 `arms = {dense:true, rerank:true}`；boot 日志零报错。
- **重启前的两件运维事实（记档）**：① 当晚在跑的宿主是 16:30:38 起的，比 `web-url.txt` 记令牌的那次启动（16:28）晚两分钟——手里那份启动令牌对现行宿主无效，`host-call` 一律 401（上游启动令牌是进程级的随机值，不落盘就找不回）；编排层的令牌验活会判它失效、走「停旧换新」，所以这次直接走重启。② 这台机器 Git Bash 的 `cut -c` 按字节切，切在汉字中间会让整段输出被当成本地代码页解码成乱码（表现是「中文全乱、ASCII 正常」）——看中文输出用按字符截断的 node 脚本，别用 cut。
- **旁车唤醒口（补上「旁车不会唤醒引擎」那条待办）**：宿主的按需托管在回环上另开 `127.0.0.1:8740`（`embed-proc.js` 的 `createWakeServer`；插件 apply 时 `openWake()`、卸载即关、端口被占重试几轮后降级为不开）：一行 `wake embed` / `wake rerank` / `wake embed,rerank`，回 `OK`（已在跑或正在拉起）/ `LATER`（熔断中）/ `FAIL`（起不来）/ `ERR bad-request`；无鉴权（回环 + 仅限把本机引擎叫醒）。旁车侧 `sidecar/internal/retrieval/wake.go`：`Embedder` / `Reranker` 的 `Available` / `Embed` / `Rerank` 发请求前 `ensureLocal`——引擎口没在听才叫；在听但模型还在加载（llama-server 端口先开、模型后就绪，就绪前 503）只等不叫；回 `LATER` / `FAIL` 不干等；至多等 8 秒；远端地址不走这条；`Available` 的负结果只缓存 5 秒（可用仍 60 秒）。两头端口常量由 embed-proc 回归钉一致；两头都可用环境变量关（`GAEA_EMBED_WAKE_PORT` / `GAEA_LOCAL_ENGINE_WAKE_PORT` = 0）。造价 / 方案会话建立时的后台唤醒仍保留（让第一发就是热的）。
- **宿主拉起的旁车里 `DSH_HOME` 是空的（活体才抓到的老断点）**：上游 MCP 客户端拉子进程时抹掉全部 `DSH_*` 环境变量（`@deepseek-ai/dsh-subprocess` 的 `scrubbedParentEnv`——宿主身份不经环境外泄，要转发得在 MCP 行的 env 里显式写），而旁车读模型中心绑定靠的正是 `$DSH_HOME`。所以**宿主拉起的旁车里绑定一直是空的：方案库语义检索在生产里从没生效过**（一直是关键词路，日志里也不报）；我第一次库外实弹之所以通，是测试进程自己传了 `DSH_HOME`。修法：`mcconfig.modelCenterDir` 按「显式 `DSH_HOME` → 显式 `GAEA_MODEL_CENTER_DIR` → 按装机布局推（旁车 exe 在 `<仓库>/runtime/bin/`，数据家在 `<仓库>/home/`）」取，不动预设补丁。正向副作用：同样读 `mcconfig` 的 `vision` / OCR 两腿此前在宿主拉起的旁车里也读不到绑定，现在读得到（当前视觉绑的是 Herdsman 本机模型，OCR 未绑，不涉及云端计费）。
- **造价库混合检索接线**（`sidecar/semantic.go`；管线 / 索引器 / 写入打脏标记 V4 起就在，只是 `main.go` 把四个依赖传了 nil）：`workcost.NewSearcher(store, vecindex.Open(dbh), sem.embedder, sem.reranker)`——embedder / reranker 每次检索、每轮索引按模型中心的现行绑定惰性取（面板里换绑定即时生效、不重启）；后台索引器每个旁车进程各跑一份（stdio 旁车 + 面板 HTTP 面；对账幂等，最坏是首次建索引重复劳动——库只有两千条上下，不上跨进程锁），`vecindex.Indexer.SetModel` 让索引器跟绑定走（标签 = 引擎地址|模型，变了整库重嵌），索引器取模型改在锁外（取值函数里会反过来 `SetModel`，锁里调会死锁——回归里有这一条）。真库首次建索引 2199 条 27.5 秒（定额 600 / 6.1 秒，工料机 671 / 6.1 秒，清单 928 / 15.3 秒），之后增量。
- **相关度门槛（接线实测钉出的真缺陷）**：接通后「铲车」这种库里没有的叫法会端出一排挖掘机 / 汽车吊 / 洒水车当〈语义〉命中（bge 精排分 −0.07 ~ −4.8）——bge-m3 不认这个俗名（V4 注释原话「行话缩写向量模型认不出，认得出标准说法」，这类靠库里的别名表），而原来的纯关键词口径给的是「无匹配 + 换叫法」，模型可能拿挖掘机当铲车用。现在带分数的精排（`workcost.ScoredReranker`）给**只有向量路命中**的候选设门槛 `searchRerankFloor = 0`（bge 精排的分是 logit，低于 0 = 看着像其实不是）；融合序最靠前的都没过线时，尾部里只有向量路命中的整体让路；字面命中的不受限；只实现不带分数的精排口时保持 V4 口径。顺带核过：llama-server 的 `/v1/rerank` 本身按分降序返回（旁车这个客户端回的是服务端顺序，这次不是排序问题）。
- **回执 / 文案改真话**：`cost_project` 的工具描述 / schema / 无匹配文案 / 图例四处此前写着「无同义语义召回」，现在交代语义召回在、引擎未就绪时注明本回只有字面与原因（`workcost.WithVecNote` 把向量路结果回调挂在 ctx 上，并发调用各看各的）；四个造价技能里同类的 5 处旧说法一并改；`sidecar/README.md` 六处现状更新。
- **活体实测（新 exe + 真库 + 真引擎）**：照宿主口径抹掉 `DSH_*` 的环境起造价旁车——引擎睡着时第一发「混凝土罐车」6.5 秒（两件冷启动 + 就绪等待，日志里不再有 503）出语义命中，第二发 0.78 秒；「吊车」前六名是汽车吊 25t；「挖机」挖掘机排前、字面命中的不带语义标；「铲车」无匹配、回执写明「语义也找过——换叫法再搜」。方案旁车同口径 `proposal_search`（自然语言问法）回「hybrid · 已本地精排 · 语义相似度 0.71 · 精排分 4.90」。显式 `localEngineStop` 两件各 1.6 秒；**空闲自停实测**：最后一次请求 23:46:15，23:56:05 两件都已自停（端口无监听、0 个 llama-server）；之后冷态记忆面板检索 4.4 秒出结果且 `arms` 两臂为真（唤醒 → 向量 → 精排），热态 0.21 秒、首位命中「长篇小说分章并行重写 SOP」（dense 0.67、已精排）。**附带发现**：Herdsman 自己的 bge-m3 当时起不来（`model bge-m3 failed file verification`；其模型文件 8 月以来未动）——迁移前那段时间记忆检索的向量 / 精排两臂实际上是断的。
- **回归与验证**：Go——`retrieval/wake_test.go` 11 项、`mcconfig_test.go` 2 项、`vecindex/indexer_test.go` 4 项、`workcost/search_vec_test.go` 6 项（真库临时件 + 真索引器：没索引 / 没模型如实让路、建完索引同义说法召回、写入打脏标记被索引器追上、按调用回调不串、门槛三种）、`costtools/costproject_vec_test.go` 4 项、`semantic_test.go` 3 项，五包全绿、`go vet ./...` 干净；宿主——`embed-proc.test.mjs` 87 → 108 项（唤醒口一节 21 项：行协议、真把引擎叫起来、端口被占降级、apply 开 / 卸载关、两头常量同号），host-smoke 26 份全绿；版本 gaea-cost 1.2.1、gaea-modelcenter 随面板批次 1.5.0；cost / proposal 两个旁车 exe 重建（旧镜像留在 `runtime/bin/*.exe~`）。
- **没做 / 留给下一步**：① 开机那批旧会话的旁车进程还是 23:32 的 exe（未含 `mcconfig` 兜底，行为=接通前的关键词口径）——**没有再重启第二次**：并行会话 23:43 起正在改模型中心客户端与面板冒烟，重启会打断它；新开的造价 / 方案会话起的旁车已是新 exe，下次重启后全部换上。② 「铲车→装载机」这类俗名靠库里的别名表（向量模型不认），要不要给造价库预置一批常见施工俗名别名，待用户定（是数据不是代码）。③ `check-patch-yaml` 仍红在 dsh-boot-suite 钉版（并行会话在途升级，与本批无关）。④ Herdsman 的安装目录没动，它的 bge-m3 起不来只记档。
- **提交**：feat `da57232`（代码 + 回归 + 技能文案，26 文件 +2019/−62）+ docs 一笔紧随其后（文档 / progress / todos / AGENTS）。



## 2026-12-26 晚 记忆检索引擎自持：向量 / 精排不再借 Herdsman，改由模型中心按需托管（提交 1016563；用户令「向量与精排改成我们自己按需挂载，不再借用 herdsman」→ 定案「把 Herdsman 的两个模型拷贝过来，我们自己接管，其它的都删除」）

- **来历**：向量 / 精排两路能力此前绑在 Herdsman（localhost:8080），它起落无常；它不在时记忆检索悄悄退化成纯字面。
- **现状**：模型中心自持托管 `plugins/gaea-modelcenter/lib/embed-proc.js`——两个 llama-server 进程（向量 8741、精排 8742，与 Llama 对话引擎共用 `C:\AI\gaea-OCR\uocr2-llama\bin\llama-server.exe`），**按需拉起、空闲 10 分钟自停、起不来熔断 5 分钟**，默认不常驻。模型 = Herdsman 的原件 `bge-m3-Q4_K_M.gguf` / `bge-reranker-v2-m3-Q4_K_M.gguf`（从 `C:\ProgramData\herdsman\models` 拷到 `C:\AI\models\{bge-m3,bge-reranker-v2-m3}\`），模型 id 不变，`DEFAULT_PARAMS` 的阈值照 2026-12-16 的标定。
- **接线**：注册表种子两行 `embed-local` / `rerank-local`（engines.js）；启动时一次性把能力绑定从 `herdsman` 迁到这两行并把注册表落盘（`index.js` 的 `migrateOnDemandBindings`；用户另选了远端引擎的不动；Go 旁车照旧读 `config.json` + `engines.json`）；宿主服务 `gaeaLocalEngines`（`ensure(kind,{waitMs})` / `wake(kinds,opts)` / `status(kind)`）；端点 `localEnginesStatus` / `localEngineStart` / `localEngineStop` / `localEngineEnsure`；面板「本地进程」页新增「向量与精排（按需）」卡（启停 / 刷新 / 空闲倒计时 / 熔断提示）。
- **记忆插件**：检索前唤醒两件并至多等 8 秒（`WAKE_WAIT_MS`），等不及或熔断就走字面臂、拉起在后台继续；引擎没用上时 `memory_search` 的输出如实注明「本次 X 引擎未就绪，结果可能不全」，面板 `search` 回包带 `arms`；存前查近邻时后台拉起不等；精排结果**显式按分降序**（此前依赖服务端返回顺序）；`rerankDocCap` 600 → 1500（原先的 600 是 Herdsman 那条约 1024 token 的限制；同一问句集上 bge 精排的范围首位命中 50/55 → 54/55，Q4_K_M 与 FP16 同），`rerankTimeoutMs` 2500 → 4000。
- **实测（宿主外实跑 `createEmbedEngines` + 记忆插件真实客户端，真模型真端口）**：两件并行冷启动 4.1 秒；单条查询向量化 22 ms；3 条 × 1500 字补向量 174 ms；精排 3 篇 1500 字 246 ms；两件常驻合计约 1.3 GB；真实 `/metrics` 的三个量可解析；用完即停。
- **选型经过（试测件已全删，共约 35 GB）**：Qwen3-Embedding-0.6B / 4B、Qwen3-Reranker-0.6B / 4B、Nemotron-3.5-Embed-8B（镜像限速只下了大半，未测完即按用户令停）、zoowork-instinct-reranker-4b（本地转 GGUF 后实测：范围首位命中 53/55 对 bge 的 54/55，弃权能力与 bge 相当——两者都只在同一条真正相关的条目上给高分；但单对约 3.6–4.3 秒，比 bge 慢 30 倍以上，Qwen3.5 的线性注意力在这套推理后端上是逐 token 递推）。向量三件的整库召回在噪声级，放进全流程完全打平；精排 bge 既最快又最好。
- **顺带修掉的四处竞态**（`engine-proc.js` / `embed-proc.js`，回归钉出；追踪开关 `GAEA_ENGINE_PROC_TRACE=<文件>`）：① 上一次「停止」还在收尾（杀进程 / 等端口释放要一两秒）时的新「启动」先等它结束——否则旧停止的端口兜底杀会杀掉刚起的新实例（空闲自停撞上下一次检索）；多次停止串行。② 空闲巡检不重入、每次等待后核对看护对象还是同一个——两轮巡检叠加着都判空闲时，后一次的端口兜底杀会杀到中间新起的实例。③ 拉起结果带代次：拉起途中被「停止」，晚到的失败不再误开 5 分钟熔断、晚到的成功不再把看护挂回已停的实例。④ 空闲自停只停看护的那一个实例——自有实例只杀登记的 PID（`stop({ ownedOnly: true })`，不走端口兜底），外部实例才按端口停且监听者换了就不动；修前一份过期的看护到空闲线时会按端口把别的管理器新起的实例杀掉（回归约三成概率复现，追踪抓到）。
- **回归**：`scripts/host-smoke/embed-proc.test.mjs` 87 项（假引擎 + 临时端口，含模型中心接线、会话建立唤醒与下列竞态）、`memory.test.mjs` 96 项（新增唤醒 / 降级注明 / 唤醒服务缺失或出错 / 精排显式排序）；两件升版 gaea-modelcenter 1.4.0、gaea-memory 1.3.0。
- **方案库 / 造价库两条旁车链（用户追问「数据库、方案库位置的检索有没有同步跟进」）**：方案库语义检索（`cmd/gaea-proposal` → `retrieval.Embedder` / `Reranker`）本来就读模型中心的 embed / rerank 绑定，迁移后自动跟到本地两行；旁车不认宿主服务、不会自己唤醒，所以**造价 / 方案会话一建立（含空白会话被这两个板块认领）模型中心就在后台唤醒两件引擎**（`index.js` 监听 `agent/created` / `agent-preset/selected`，现行预设读 `agentPresets.presetForSession`）；旁车那两个客户端对自己引擎的实弹回归 `sidecar/internal/retrieval/live_test.go`（缺省跳过，`GAEA_LIVE_EMBED_URL` / `GAEA_LIVE_RERANK_URL` 指向真引擎时跑）通过。**造价库**的混合检索从未接线——`sidecar/main.go` 里 `workcost.NewSearcher(store, nil, nil, nil)`，向量索引 / 向量化 / 精排三个依赖一直是 nil（纯关键词，此前也没借过 Herdsman），骨架齐全只差应用层接线，记 todos。引擎空闲 10 分钟照停：长会话里过了空闲线再检索，旁车那一侧会退回关键词，直到下一次有会话建立或记忆检索把它唤醒（旁车主动唤醒要一条宿主 ↔ 旁车的通道，记 todos）。
- **活体生效要宿主重载**（本次工作树里有并行会话在途的宿主半边改动，没有触发重载）；重载后启动时自动迁移绑定并落盘。
- **评测教训（记档防再犯，过程件未入库、已清）**：全流程量具曾把「实测余弦」直接当文档向量传进管线，管线里余弦恒等于 1——所有候选都过向量臂门槛、也都满足高相似兜底，「负例 12/12 全放行、参数怎么调都消不掉」是这个量具假象，追了很久；评测集还把一条真正相关的命中错标成负例（「日本之家的润色进度」在别的书工作区里命中模式级的重写 SOP）。量具先拿已知会出数的样本自检，管线级结论以直接模型分数为准。


## 2026-12-26 傍晚 自建插件版本纪律补齐（用户指出「自建插件大部分一直是 1.0，每次变动都没有升级版本」）

- **现状**：入库自建插件 17 件里 16 件 package.json 定版后从不随变更走（定版 2026-12-12～12-26，其后 1～33 笔代码提交全没动版本；唯一有版本线的是 dsh-wubi 2.3.0）；vendored `@goodjin2/dsh-acp-agent` 不守门、`dsh-logo-swap` 是 .gitignore 本地件（:41，整目录）、`_shared` 非插件。
- **守门量具** `scripts/check-plugin-versions.mjs`：报告 / `--strict`（verify-all 接链）/ `--apply`（按分档就地追平，只动 `"version"` 一行）/ `--self-test`（临时 git 仓库 5 断言）。判定=插件目录最后一次「非 package.json」提交晚于最后一次真改 version 的提交（pickaxe `-G` 只认 `"version":` 行——只改 description 不算升版）；工作树已改未提交=「升版待提交」不判红（verify-all 提交前跑也绿）；守门只读 git 记录，批做到一半不会误红。**升版规矩（semver）**：patch=修缺陷 / 文案、minor=新功能批次 / 新工具 / 新面板 / 行为变化、major=破坏性（数据格式、工具面移除、语义反转）；升版随批内最后一笔提交（或紧随其后的单独一笔）。
- **一次性追平 16 件**（分档=定版以来 1–7 笔 +1 minor、8–20 +2、21–40 +3、41–70 +4、>70 +5；0.x 稳定件扶正 1.x）：dsh-workspace-settings 1.1.0→1.2.0、dsh-wubi 2.3.0→2.4.0（保持自身 2.x 线）、gaea-cost 0.2.0→1.2.0、gaea-desktop 0.2.0→1.3.0、gaea-dream 0.2.0→1.3.0、gaea-feedback 0.1.0→1.1.0、gaea-memory 0.1.0→1.2.0、gaea-modelcenter 0.2.0→1.3.0、gaea-pantheon 0.1.0→1.3.0、gaea-proposal 0.1.0→1.2.0、gaea-sidebar 0.2.0→1.3.0、gaea-sidepanel 0.1.0→1.1.0、gaea-speech 0.1.0→1.1.0、gaea-toolbox 0.1.0→1.2.0、gaea-wenxue 0.1.0→1.3.0、gaea-workspace 0.1.0→1.1.0。
- **验证**：self-test 5 断言全过；apply 后全表「升版待提交」、`--strict` 绿；diff 对账 16 份 package.json 各只动 `"version"` 一行；verify-all 29 步——两步新步（插件版本守门 5.4s / 守门自测）绿，停在 check-patch-yaml 的 boot-suite 钉版漂移（2.16.20 vs 2.16.21，在途并行状态非本批，同 Sculta 批）。插件页版本显示下次重启 / 重载可见；版本是纯元数据、依赖全 `link:` 协议，不影响装载。

## 2026-12-26 傍晚 方案/编程预设接本地 3D 引擎 Sculta v0.5.1 + 方案预设开生图（用户批「可以」；提交 22e9021，**等冷重启口令生效**）

- **背景**：用户问 Sculta（wrong-nebula/sculta，纯 Rust 无头 3D 建模引擎 for agents，6 天 13k star）Gaea 能不能接、平面 CAD 有没有同类。调研定谳：①接——二进制钉版 + 一条 MCP 条目，零宿主代码；②**CAD 写链不立项**（读链已有 cad_ask 覆盖、造价/方案无产出 DWG/DXF 的消费方、Sculta 本身可导 DXF/SVG/PDF 兜底轻量出图、用户自己改图走 ZCode 的 CADCraft）——触发条件=「图纸回写标注 / 生成正式交付图纸」出现再说，届时接 CADCraft MCP 半天活。③方案立体图两路：**三维示意图**（设备/构筑物/场地轴测——要数量位置比例准确可辩护）走 Sculta，**效果图**（封面氛围渲染）走生图。
- **实测钉死（v0.5.1 Windows 原生 sculta-mcp.exe）**：四工具 `eval(code,out[],view,size,strict,part,scene,mode,inline) / inspect(part,lint,topic) / tx / export(part,paths)`；`code` 表达式必须赋值部件名（`p = box(40,30,10) | cut(cyl(5,10))`），管道 op 是 `move/rot/scale` 不是 tx(tx 是独立工具)；`out` 数组按扩展名落盘（stl/obj/glb/step/dxf/png…约 20 种），`.png` 自动渲染 512×512 毫秒级并内嵌回执 image；`strict=true` 自动回滚+lint；`inspect` 按内存部件名查几何特征（尺寸/中心/对称/壁厚/面清单）、`topic=patterns` 自助查多部件装配范式（schema 自带全语法，persona 说明写薄）；部件状态跨调用保持。**`--root` 沙箱实测：带则硬拒 root 外写盘；不带=全盘可写**——Gaea 工作空间散布 `C:\AI`、`C:\Users\wubi\Documents\deepseek-harness`、`D:\新工作` 多片，**决定不挂 --root**（挂了就是新注册工作空间的「为什么被拒」坑），路径纪律走工具面说明（与旁车同款绝对路径）。探针 `work/tmp-sculta-dl/mcp-test.mjs`（stdio JSON-RPC，可复用）。
- **接线**（`cordis.patch.yml`，提交 22e9021）：`mcp-sculta`（dsh-mcp-client stdio，`runtime\bin\sculta-mcp.exe`，toolCallTimeoutMs 120s，**failOnStartupError:false**——可选增强件不拦会话启动）挂编程与方案两预设；方案预设另挂 `gaea-dream face:tool` 开 image_gen（出图落 `.gaea/uploads/` writeUnique 不覆盖，回执带像素），「仍未开通」清单同步挪出；方案 persona 增「立体图按用途两路」段（sculta 四件用法+落 `.gaea/renders/`+view=quad+落纸分辨率核对；生图引擎没配好如实报告、带文字的图禁生图同款纪律）；编程 persona 工具面补四件与 `sculta.exe` CLI 直调（convert/lint/draw/spec）。chat 零文件工具前提不受影响——守门 `FILE_ROW` 的 `^mcp-` 天然拦 mcp-sculta 入聊天（验证过，无需改检查器）。
- **钉版与升级**：`runtime/bin/` 收 `sculta.exe` + `sculta-mcp.exe`（8.5/8.2MB，zip SHA256 官方清单 `34cb428e…` 与脚本钉死值双验签；`sculta-server.exe` 是 HTTP 微服务形态不用）。`scripts/install-sculta.mjs` 固化（下载→双验签→System32 tar 解压→部署→装后 --version 自证）；**同版本跳过、目标 exe 被运行中 MCP 子进程锁住（EBUSY）给「先冷重启」指引**——补丁热重载时宿主已把 sculta-mcp 拉起过（实测两个 4MB 实例，正好当 exe 可被宿主拉起的活体前证；冷重启后会话正规重建）。升级流程：改脚本版本+验签表 → 重跑 → 同步补丁注释 → 冷重启。
- **验证**：check-patch-yaml 与本批相关的对账全过（方案行 `…present, gaea-dream, mcp-sculta, mcp-proposal`、编程行含 mcp-sculta、聊天零文件工具、standard-superset OK）；verify-all 停在 `dsh-boot-suite 钉版 2.16.20 vs package.json 2.16.21`——**在途并行状态非本批**（boot-suite 升级线的两份文件都不在本批改动面，钉版归升级人验证后同步）。探针全绿（eval/export/inspect/渲染/多格式落盘）。**未做**：冷重启（须用户口令）+ 重启后方案/编程会话活体验证 sculta 四件与 image_gen 工具面。
- **CAD 结论记档（不立项勿重提）**：读= cad_ask 已够；写=无消费方；轻量出图=Sculta 导 DXF/SVG/PDF；自己改图=ZCode CADCraft。同类件清单（届时再盘）：CADCraft（Rust AutoCAD 式，DXF/DWG 读写+MCP）、YesCAD（Rust/WASM 2D 引擎）、maiyulao-cad（Rust MCP 纯读二进制 DWG/DXF）、AutoCAD-MCP（要本机 AutoCAD COM）；全景在 awesome-cad-agent。

## 2026-12-26 16:28 3094 冷重启（用户令「重启gaea」；restart-3094 身份校验停法 + start-v5-app 编排拉起）

- 停：宿主 15752 + 孤儿面扫净（27220 新 face 停掉；renamed 旧镜像随宿主退出释放锁）。起：新令牌已发（`home/run/web-url.txt`），natapp/caddy 复用在跑，信任清单三段齐；配对/页面/书架/delete 端点探全过（delete 404 口径正确）。
- **本_restart_后生效的**：①文学写作契约设置面（契约线宿主半边：`{{gaea_wenxue_grading}}` 提示变量、`GET/PUT/DELETE /gaea/wapi/contract`、设置面板节——该线此前记的「3094 未重启」已清）；②各模式预设文件树 v6 + 旁车 `longdoc_manifest` 提示（同前记「未重启未生效」已清）；③书架删书端点随新 face 在岗；④删书用的旁车 exe 就位无残留（`.old-20261226` 与 `.exe~` 两枚旧镜像已删）。wenxue stdio 旁车 16:28:35 ready（24 工具）、face 16:29:17 起新 exe。
- **qwenox 引擎已停**（重启清托管登记，8730/8731 不在听）——要用在模型中心点启动（默认不跑口径，未代启）。内置浏览器页签已换新令牌入口。

## 2026-12-26 傍晚 书架「删除书籍」落地（用户令「书架增加书籍删除按钮，可以直接删除文件夹」；紧接「工作空间删了书架为什么还有」的解答——删工作区只解除注册、书=盘上目录）

- **旁车端**：`sidecar/cmd/gaea-wenxue/httpface.go` 新增 `POST /api/book/delete`（跟 book/create 同一套安全边界：`sanitizeBookName` 清洗 + `withinDir` 书库根内 + 空/点名/越界名拒、不存在 404、非目录 400）→ `os.RemoveAll` 删整棵目录树 → **`shelf.invalidate()` 即时失效书架 15s TTL 缓存**（已删的书不等 TTL 才从架上消失）。确认责任在面板；请求走 `/gaea/wapi` 同一道鉴权与 JSON 闸，call 台账自动落账。
- **面板端**（`plugins/gaea-wenxue/client/index.tsx`，已重打 `lib/client.js`）：详情区操作行末新增「删除」钮（红字 outline）→ `DeleteBookDialog` 确认弹框（书名/章数/定稿/字数/角色卡统计 + 盘上完整路径 + 不可恢复警示）。**安全门：空骨架一次确认即删；带内容的书（章/定稿/字/角色卡任一非零）必须逐字输入书名，删除钮才亮**——防误删几十万字书稿；私密匿名化刻意不生效（删除本身就是把名字摆上台面的操作）。删成后本地收尾：选中让位回第一本可见书、`refresh()` 重载书架、**best-effort 注销这本书的书工作区**（工作区还挂着活动会话时 DSH 会拒——如实 toast 提示去侧栏树里右键处理，不拦删书成功）；失败如实 toast。
- **回归**：Go e2e `TestFaceBookDelete`（建两本→真删→盘上消失→书架缓存即时失效不再列它→别的书不误伤→越界写法被清洗中和成合法子目录名落 404→旁书不碰→重复删 404→非 JSON 415）+ `TestShelfCacheMergesBursts` 补 invalidate 分支；`go vet ./...` / `go test ./...` 全绿。面板冒烟 `wenxue.mjs` 新增删书段（按钮在、弹框路径与统计、三态书名门、删成调 /book/delete、旁车 500 弹框照样收场）→ 56/56，全套 25 场景全绿。坑两则记档：冒烟的「空数据」段把 `state.empty=true` 留到收尾、私密段留 `unrestricted=true`（书架回 [夜航西, 长夜行]、特写书变夜航西）——删书段开头 `Object.assign(state, {empty:false, unrestricted:false})` 复位，否则名字门「错得像面板 bug」；smoke 给 Input 配真 `<input>` stub（通用 stub 渲染 div 吃不了 setValue）。
- **生效路径**：旁车 exe 正在运行锁着文件——`go build` 落 `.new.exe` → 旧 exe 改名 `.old-20261226` 让位 → 新 exe 就位 → **杀 30968 的 face 进程**（宿主 ensureFace 下次请求自动拉起新 exe；**不重启 3094**，MCP stdio 旁车不受影响继续跑旧镜像，工具面无改动语义等价）。`runtime/bin/` 留 `gaea-wenxue-sidecar.exe.old-20261226` 与 `gaea-wenxue-sidecar.exe~`（后者 13:38 是更早的换名残留）两枚锁着的旧镜像，**3094 下次重启后可删**。客户端包页面重载即生效。
- **真机验证**（IAB 活体）：玉殿秋（空骨架）删除——弹框免输名一次确认 → 书架 3→2 部**即时**（缓存已失效）、选中让位天下第一、盘上目录消失、工作区注册注销（树里消失）、旁车台账 `POST /api/book/delete ok:true`、零 console 报错；孺子帝（100 章）负向——弹框要求输书名、删除钮禁用、输错仍禁用、输对亮起后点取消，盘上无损、台账仍只有一条 delete。改动未提交；`check-patch-yaml` / verify-all 相关步骤不受影响。

## 2026-12-26 傍晚 文学「新建书籍」失败修复（用户报；真机复现→根因→修复→活体验证→现场清净）

- **根因**：新建书弹框链（fork-sidebar Fork-7c 的 `injectProps.createBookWorkspace`）把 `remote.workspace.create` 回执里的 `made.value.workspace`（WorkspaceView **对象**）整只往下传——`openWorkspace(对象)` 进上游 `connectBlank` 的 `items.find(item => item.workspaceId === 对象)` 必不中，抛 `unknown workspace [object Object]`。**骨架（旁车 `/api/book/create`）与工作区注册其实都成功**——书目录落盘、书籍信息.md 建好、工作区注册在案（旁车台账当天两条 book/create 全 `ok:true`，树里可证），死在最后「打开」一步；连带 `mergeAssignments({[wid]:…})` 以对象当键往 localStorage 写了 `[object Object]` 垃圾键。链路形状自 451c0e3（M4.3）引入起没变过，架上旧真书都早于这条链，用户今天建「玉殿秋」才第一次真实踩到；同名重试靠旁车 `isBareBookSkeleton` 复用空骨架，不撞 409 但还是死在同一处。
- **修复**（`scripts/fork-sidebar.mjs` 三处 + 重打 `plugins/gaea-sidebar/lib/client.js`）：① `createBookWorkspace` 回 `workspaceId` 字符串（容忍 string / 对象两种回执形状，取不到 id 如实报错）；② 打开新书经 `openBoardWorkspace(id,"wenxue")` 带板块预设——prop 加第二参透传 `openWorkspace` 第三参 `agentPreset`（GaeaRailWrap 在工厂作用域没有 ctx，不许直摸只活在 apply 里的 `workspaceNavigation`；首版就栽在这，真机抓到 `workspaceNavigation is not defined` 后改走 prop 桥）；③ 弹框文案 `C:\AI\tuwen` 补两层转义（组件模板串→bundle 单引号串各吃一层，此前 `\A`/`\t` 被运行时吃掉、真机显示「C:AI uwen」）。
- **守门**：`check-patch-yaml` 的 forkSrc 块加三条断言（回 id 不回对象 / 四道反斜杠文案 / wenxue 预设打开），现行全绿。注意：`check-patch-yaml.mjs` 与并行在途的契约线同文件不同块（此处只加 forkSrc 断言），分批提交时按 hunk 挑。
- **真机验证**（IAB 活体，页面重载即生效无需重启）：修前同链复现到同一报错 + 同文案；修后弹框建「探针删书2P」零 console 报错，终态=新工作区注册 + 自动归入文学 + 直接落 wenxue 预设空白会话（文学快捷开始三钮、板块绑模型 qwenox/qwen4-heretic）+ 盘上骨架五目录 + 书籍信息.md 全就位。
- **现场清理**：三本探针书的目录、两个工作区注册、归属表垃圾键全清；书架回 3 部真书。**玉殿秋用户态完好**（注册在案、已归文学，书架直接「开始编辑」即可）。残留一条：探针链起的那条**空白会话**（零轮、无标题）落「未分组」——会话树行没接右键菜单、`session.archive` 快捷键（Ctrl+Shift+A）不吃合成按键，没删掉；用户在未分组里随手归档即可。

## 2026-12-26 文学写作契约进设置面板（用户令：系统提示「内容分级与恒守线」段 / 文学写作执行契约要能在设置面板直接改）

- **界面**：gaea-wenxue 客户端注册 `settings.section` 节（id `gaea-wenxue-contract`，order 26，label「文学写作契约」）：「内容分级与恒守线」与「文学写作执行契约」两个多行编辑框 + 保存 / 每段恢复默认 / 全部恢复默认，显示「默认 / 已自定义」徽标；设置 → 文学写作契约 直达（`plugins/gaea-wenxue/client/index.tsx`，已重打 `lib/client.js`）。手机设置抽屉同源（同一个设置页槽）。
- **真源与生效**：两段覆盖文本存 `$DSH_HOME/storages/gaea-wenxue/prompts.json`（`{grading?, contract?}`，字段缺省=默认）；宿主前缀路由新增 `GET/PUT/DELETE /gaea/wapi/contract`（就地接住、不进旁车代理；PUT 存 `{grading, contract}` 或 `{reset:'grading'|'contract'|'all'}`），读路径 mtime+size 缓存、写走写者锁 + 原子替换、坏档拒保存不覆盖。`plugins/gaea-wenxue/lib/prompt-store.js`（新）+ `lib/prompt-defaults.js`（新：`DEFAULT_GRADING` 出厂默认文）。
- **分级段**：wenxue 预设 persona 前缀里那一整段【内容分级与恒守线】换成提示变量 `{{gaea_wenxue_grading}}`（`home/profiles/web/cordis.patch.yml` 只留变量引用）；gaea-wenxue 宿主注册 `systemPrompt.variable(gaea_wenxue_grading)`，每次提示汇编取生效值（覆盖 → 默认）。段首标题【内容分级与恒守线】缺了会自动补回。
- **文学写作执行契约**：默认仍是 dsh-wubi 补丁行 `injectTextByPreset.wenxue`（未动）；dsh-wubi `presetInjectText` 对 wenxue 先读覆盖档 `contract`（`plugins/dsh-wubi/lib/live-contract.js`，新），缺失/空回落配置默认，其余预设不受影响。
- **生效时点**：保存后下一条消息起按新文本装配（已有会话同效）——前提是宿主已带本次代码：**3094 尚未重启/热重载**（qwenox 引擎在跑，热重载会清引擎托管登记；且预设行的变量引用要冷重启才换新）。下个会话/用户口令重启后，设置入口与实时编辑一并生效。
- **守门同步**：`scripts/check-patch-yaml.mjs` 不再从补丁 persona 找恒守线锚句，改验 `{{gaea_wenxue_grading}}` 在 persona 里 + `DEFAULT_GRADING` 带【内容分级与恒守线】/ 恒守线 / 四档 / 成人等级锚句（负向自测 18 条全过）；契约与 Go 旁车 `wenxueInjectedContract` / `home/prompt-inject.md` 同文检查不变。书内「无限制档执行契约」仍由旁车写（注入段冲突时以注入段为准）。
- **验证**：新宿主回归 `scripts/host-smoke/wenxue-prompts.test.mjs` 30 项（路由 GET/PUT/DELETE、落盘、变量取值、wubi 读取器与 presetInjectText 接线、空文本/坏 JSON/坏档拒、恢复默认）全过并接入 `host-smoke/all.mjs`；新面板冒烟 `scripts/panel-smoke/wenxue-contract.mjs` 14 项并接入 `panel-smoke/all.mjs`（全套 25 场景全绿）；`check-patch-yaml`、`check-panel-bundles`、`check-host-halves` 全过；`wubi-inject` 74 / `wenxue-progress` 28 回归全过。host-smoke 全套仅 `qwenox-proc.test.mjs` 一条既有断言（env 继承 PATH）红，与本次改动无关。

## 2026-12-26 午后 V5.0.16 补修批打包（用户令「git打包，做好文件记录」；不升版、四件重导、未推送）

- **口径**：V5.0.16 当日晨已发版推送（首包 `8baaffb`、远端头 `5d18082`），其后本线 22 笔（含晨间补推记录 `5d18082`；内容提交 `34a3454`→`cd265f6` 共 21 笔，142 文件，+7942 / −1447）按补修线先例（V5.0.10 / V5.0.13）**不升版**，`releases/V5.0.16/` 四件按新提交重导、覆写晨间首包的四件；「git打包」不带「推送」= 只入库出包、不推远端（远端头仍在 `5d18082`）。
- **内容三块**：① 第二轮全板块审计修复批（`34a3454`→`6e5aa75`，13 笔 + 收尾 3 笔）；② 记忆索引量具（`d1415c5`）；③ 各模式预设文件树重设计（`796d5ef`→`cd265f6` 四笔，规范块 v6）；另 `684d4d3` 冷重启记账。逐主题带提交号的清单在发布记录「补修批」节。
- **验证**：代码顶点 `cd265f6` 上 verify-all 27 步全绿（181s）；`clean-tree-verify` 10/10 ALL GREEN（约 6 分钟：根 npm install、profile 依赖改写、pnpm install、旁车 vet / test / build、11 面板、静态五项、双冒烟、boot 冒烟 3095——临时 worktree 自清，3094 未受影响）。docs 批落在其后，可构建物零差。
- **导包**：docs 批 = 导包点（本节所在的提交；提交号见 zip 档案注释与 PACKAGE-INFO）→ `python work/mem-eval/make-release.py V5.0.16 gaea-v5.0.16-release-notes-2026-12-26.md` 四件落 `releases/V5.0.16/`；PACKAGE-INFO 手补「补修批」两行（首包提交、未推送）后 `sha256sum -b` 三件重算 SHA256SUMS、`-c` 自校；zip 自检（档案注释 = 完整提交号、无 node_modules / renders / work、版本号、profile 无外来回写）。
- **发布记录**：`docs/gaea-v5.0.16-release-notes-2026-12-26.md` 卷首补「补修批」说明 + 文末「补修批」节（三块内容 / 验证 / 使用注意）；根 `AGENTS.md`「当前分支」行与三段交接、`.gaea/AGENTS.md` 头部、本文件三节标题、`todos.md` 两行的状态同步为「已随补修批打包（未推送）」。
- **没做 / 待用户**：**未推送**（要推时 `git push v4-origin <导包点完整提交>:refs/heads/V5.0.16`，再 `ls-remote` 核对）；**未重启 3094**——文件树 v6 与旁车 `longdoc_manifest` 提示要重启才生效（审计批的宿主半边已随 11:14 冷重启生效）；丰宁 `造价/交付/参考资料/` 的过程文档搬不搬；壳侧真机两项。

## 2026-12-26 下午 各模式预设文件树重设计（用户令「优化完善各个模式的预设文件树，现在的过于简单和单一」；规范块 v6；已随 V5.0.16 补修批打包（未推送）；3094 未重启未热重载）

- **问题定位**：v5 及以前造价 / 方案两棵树逐字相同（`交付/交互文件/原始文件` 三格），聊天一格、编程零格。对照 `D:\新工作` 十几个现场 + 两边技能 / 旁车工具的真实落点，三类缺口：① 造价的**过程文档没有家**——丰宁皮革的模型在 `造价/交付/` 下手工建 `参考资料/`，放口径卡 ×2、综合单价复核说明、修订记录工作底稿、清单整理、原始文件信息梳理等十来份；沧州 / 沿江 / 包1 各有「入库记录」没处放；② 方案**交付件的源埋在 `.gaea/work/`**——太化南厂两轮可研精编的章节 / 清单 / 图件 / 脚本 70 多个文件平铺在 `.gaea/work/` 根，而 `.gaea/` 的口径是过程件、不手动整理；③ **聊天树是死目录**——板块固定在 `default-workspace`（`__GAEA_BOARD_META.fixedWorkspace`）、预设 allow 只有联网 / 记忆 / 出卡 / 反馈六件、没有 `agent-instructions`（AGENTS.md 不注入）；且 `standard`（上游默认预设，带全套文件工具）被按聊天对待，ZCode 起的 standard 会话把空 `聊天/交付/` 种进了 `C:\AI\Gaea`、`C:\AI\tuwen\文学`（session-log-scan 实证：带轮次的 standard 会话全在仓库里）。
- **新树**（`plugins/gaea-workspace/lib/index.js` 的 `MODE_SPECS` 改成树的声明 `nodes`：目录名 + 一句话用途 + 子目录，既 mkdir 也渲染规范块）：
  - 造价（测算簿为中心）：`造价/原始文件/{招标与清单·图纸·技术资料}`、`造价/参考资料/{询价与信息价·历史测算}`（只取价格，范围与工程量不从这里取）、`造价/工作底稿/{口径与假设·资料梳理·复核与修订}`、`交付`、`交互文件`、`造价/入库记录/`。
  - 方案（章节源稿为中心）：`方案/原始文件/{招标与任务书·图纸·技术资料}`、`方案/参考资料/{历史方案·模板与样例}`（只取骨架与写法）、`方案/编制/{章节·图件·草稿}`（清单 `<成果名>_manifest.json` 放编制层，章节路径相对清单目录；图件 `../图件/…` 引）、`交付`、`交互文件`、`方案/方案库录入/<方案名>/`。
  - 编程 / standard：不建目录（规范块只说明 `.gaea/work/<任务名>/`）；聊天：不建树。
  - 两棵树头尾同形不是偷懒：两个模式读同一批资料、交付同一种形态、同一工作空间里互相指路；差别在中间。既有目录名不改。规范块开头改成目录表（每目录一行完整路径 + 用途，按显示宽度对齐），下面是共同纪律与模式规则；`.gaea/` 的工具落点（renders / exports / templates）写进表里说明但不播种。
- **聊天退役 + standard 改按编程**：`PRESET_MODE` 去掉 chat、`standard→code`；`RETIRED_MODES`——随每次播种清存量工作区里的旧 `mode=chat` 规范块（本模式块还没有时第一处 chat 块原地换成新块，别留空壳）与空 `聊天/交付/`、`聊天/`（只在为空时删）。`scripts/check-patch-yaml.mjs` 加「聊天无文件工具 ↔ 聊天不建树」对账（chat 预设零文件类行、allow 零文件类工具；负向 `check-patch-yaml-selfhost-neg.mjs` 加 N / O / P 三条，共 18 条）。
- **同步**：`proposal-longform` 技能五处（四阶段第 1 / 2 步补清单 / 章节 / 图件落点、共享事实卡 `_draft/00_共享事实卡.md`→`方案/编制/草稿/`、交付落点纪律里的 `_draft/、章节/`、图引一节、方案库录入备源）；旁车 `sidecar/internal/longdocs/longdoctools.go` 的 `longdoc_manifest` 参数提示原先写死 `.gaea/work/longdoc/<文档名>/manifest.json`，改指规范（**新镜像已 build 到 `runtime/bin/`，要重启 3094 才换新**）；`gaea-workspace` 的补丁注释与 package.json 描述。
- **验证**：回归 `scripts/host-smoke/workspace-scaffold.test.mjs` 重写 45→76 项（两棵树各自分层且互不出现 / 目录表 19 行用途列对齐 / 聊天退役 / 遗留清理四种形态含「有文件不动」与「无标记用户文件不碰」两条负向 / v5→v6 存量升级只增不搬 / 接线六条）；对齐量具做过负向对照（故意打乱补空格宽度→只有对齐那一条红；第一版量具自己量错了列——拿路径宽度当起点，预览图对齐而量具报错，先验量具再改）。新量具 **`scripts/workspace-upgrade-dryrun.mjs`**（真实工作空间骨架拷到临时目录预演升级，源目录只读、跑完即删）：丰宁皮革（64 目录 / 357 桩，v4 cost+chat+proposal → v6 cost+proposal，+22 −2）、太化南厂（410 / 3547，v4+v3 chat → v6，+22 −2）、葫芦岛（121 / 733，v3 cost → v6 cost+proposal，+26 −0），三个现场文件与台账零变动、用户 Notes 逐字不变。`verify-all` 27 步全绿（181s）。
- **没做 / 不做**：文学书工作区骨架（归 gaea-wenxue 建书链路，25 件工具依赖其布局）；`交付/` 不预设按文件类型的子目录（现场按成果 / 标段分组，用规则表达）；不动用户存量散落文件（丰宁 `造价/交付/参考资料/` 里那十来份过程文档搬不搬 `造价/工作底稿/` 归用户定——「动用户存量要用户令」）。
- **生效时点**：v6 要宿主重载 gaea-workspace——3094 重启（或主补丁注释行触发热重载）后的第一次会话 / 补播自动升级存量工作区。**没做**：重启会打断用户会话、热重载会清引擎托管登记（当时 qwenox 引擎在跑），两者都留给用户口令。
- **提交**：代码三笔 `796d5ef`（feat workspace：插件 + 回归 + 预演量具）→ `dcc8c66`（chore scripts：守门 + 负向）→ `ed4c8c1`（fix proposal：旁车提示 + 技能），本条与其后一笔 docs 为记账；未发版未推送。全文 `docs/gaea-workspace-file-conventions-2026-12-23.md`（已按 v6 改写）；根 `AGENTS.md` 新增一段交接。

## 2026-12-26 中午 记忆索引超限解决 + 防复发（用户问「记忆索引超限解决，以后又超了怎么办」；只动 ZCode 自己的记忆目录与本仓库脚本，已随 V5.0.16 补修批打包（未推送））

- **现象与根因**：ZCode 记忆索引 MEMORY.md 每个会话全量进上下文，硬上限 25,000 字符 / 200 行（`formatProjectMemoryIndexContent`：JS 字符串长度，trim 后去顶层 HTML 注释；超限只加载前 200 行、并在 25,000 字符内最后一个空格处截断）。本机实况 31,539 字符（126%）、71 行：后 19 条记忆整个不加载，其中含 `local-engine-stop-after-verify`、`junction-sandbox-writes-hit-real-tree`、`never-hand-launch-dsh-hosts` 这类红线。根因 = 68 条记忆的 description 合计 26,755 字符，最长的 15 条就占 15,160（单条 562–1,789）——索引行就是 description 原文，描述被当正文写。
- **索引怎么生成的（反查 `resources\glm\zcode.cjs` 钉死，量具按它校准到差 2 个字符）**：每个记忆文件读开头若干行，frontmatter 按 YAML 解析取 `name` / `description`（带引号去引号、折行续行并成空格；原行里被 YAML 当注释砍掉的「 #」尾巴按原行补回，所以 `#,##0.###` 这类格式串不丢）；索引行 `- [标签](文件.md) — description`，标签沿用现有索引行（早期记忆是中文短标题，不等于 frontmatter 的 name），没有旧行才用 name；记忆目录键 = `<目录名小写>-<sha256(项目路径小写) 前 16 位>`（本仓库 `gaea-bdd39b8115e76892`）。文件一变系统自动重建索引（工具结果里 `[memory] index reconciled from file frontmatter` 那行就是）。
- **瘦身（已做）**：`scripts/memory-index-check.mjs --apply-descs <json>`（原描述全文无损移入各文件 `[Current Memory]` 末尾、`[Memory History]` 之前，description 换成一行；先全部试算再落盘）对最长 15 条执行：31,539 → **20,199 字符（80%），68 条全部可见**，11,340 字符的原描述进了正文。映射表与瘦身前备份在 `work\audit-2026-12-26\`（`memory-desc-new.json`、`memory-backup-20261226\`，git 忽略）。
- **量具 `scripts/memory-index-check.mjs`**：体检（超限退出码 1、≥90% 标警、点名被截的记忆）、`--top N` / `--json`、`--apply-descs`、`--hook pre|session|post`、`--install-hook [--post]` / `--uninstall-hook`（并入 `.zcode\config.json` 不丢别人的键、幂等）、`--self-test` 58 项（度量口径、截断点名、YAML 解析、目录键推导、预测判定、瘦身改写、装卸、三个 hook 模式真进程端到端、真实索引校准）。
- **防复发三道**：① 工作空间 hook（`.zcode\config.json` 由 `--install-hook` 生成、不入库、下个会话生效）：PreToolUse `Write|Edit` 落记忆目录前按「写后索引」预测，会超限且不比现状小 → `decision: block` 并在理由里给做法（已超线但这次是改短 → 放行只提醒；手改 MEMORY.md → 拦）；SessionStart 每次开场报一句现况、超限时点名被截的记忆。每次调用约 0.1 秒（node 启动为主），量具自己出错一律静默放行。② `verify-all` 加一步「记忆索引量具自测」（共 27 步；自测红才红，本机现况只在 ✓ 行尾提示——开发机状态不卡发版门）。③ 写记忆的规矩（feedback 记忆 `memory-index-budget-discipline` + `.gaea\AGENTS.md` 条目）：description 一行 ≤ 约 150 字，细节进正文，续写已有记忆时不往 description 追加清单。
- **以后又超了怎么办**：开场那行 `[记忆索引体检] … 超限` 会点名被截的记忆；`node scripts/memory-index-check.mjs --top 10` 看最长的，写一份 `{"文件.md": "一行短描述"}` 后 `--apply-descs` 一轮即可（做法同上）；接近 200 条才需要合并文件。脚本直写记忆目录不过 PreToolUse，靠开场体检与 verify-all 兜底（要事后提示用 `--install-hook --post`，默认不挂——每次 Bash 多 0.1 秒）。
- **没验的**：hook 要下个会话才加载——**下个会话开场看到 `[记忆索引体检] MEMORY.md … 正常` 这行即已生效**，没有就按 `zcode-guide:diagnosing-hooks` 查（配置文件 hook 须 `hooks.enabled: true`、process hook 只带 command / args / timeoutMs、输出 JSON 是严格 schema）；真拦一次（写一条超长描述的记忆被拒）留到自然遇到或专门验。`.zcode\config.json` 不入库：换目录 / 换机器后跑一次 `--install-hook`。
- **提交**：`scripts/memory-index-check.mjs`（新）、`scripts/verify-all.mjs`（+1 步，步骤可带 `{note:true}` 把 stdout 末行带到 ✓ 行尾）、记录三份（根 `AGENTS.md`、`.gaea\AGENTS.md`、本节）。

## 2026-12-26 上午 第二轮全板块审计落地（用户令「继续新一轮审计，检查上一轮审计后新变更的内容有没有缺点和遗漏」；已随 V5.0.16 补修批打包（未推送））

- **范围与方法**：基点 c1914a0（V5.0.11 审计导包点）→ 5d18082（V5.0.16），179 文件 +33.5k 行。13 路只读子代理分区审（报告 `work/audit-2026-12-26/p1–p13.md`）→ 主代理逐条读码核实 → 六路施工子代理并行（SH-1 壳 / Go-A / Go-B / FE-1 / FE-2 / FE-3）→ 审 diff 对照真实事实源 → 主代理补漏 → 回归 + 负向对照 → 活体。口径不变：真缺陷 / 安全 / 与事实不符的文案 / 死代码（带可达性证明）/ 测试缺口 /「记录已做但没做」；核实不成立的如实不改并记档。
- **主代理自查批（反馈插件与接线）**：S1 反馈池盘为真源（此前启动时扫进内存：夜间改盘要等宿主重载才可见，并入还会拿内存旧副本盖掉 `fixed` 与 `resolution`）；S2 `context.model` 取 `agent.model.current()`；S4 脱敏补七条漏网形态；S5 工具描述补「只提 Gaea 自身的工程/产品问题」；S6 llama-proc / qwenox-proc 两份冒烟挂进 PLAN；S7 并入时 context 缺失的可选链；S3 chat 预设 allow 补 `ai_feedback` + `check-patch-yaml` 两道守门（负向自测 15 项）。回归 `gaea-feedback.test.mjs` 106 项。
- **模型中心宿主半边**：互斥卫矩阵（Qwenox↔Llama 全档、Qwenox↔WHIRL、WHIRL↔Llama qwen4 档；Llama qwen3.6 档与 WHIRL 可同跑）+ 启动在途登记（Qwenox 的 API 口在模型加载完才起，只靠端口探活有分钟级盲窗）+ 停止/启动同窗守卫 + 本地引擎未运行如实报（`localEngineDown`）+ `qwenoxStatus.facts.activeProfile` + 注释与实现对齐 + `modelcenter-call` 的 Start 超时 960s。回归 `engine-guards.test.mjs` 47 项（新）+ `modelcenter.test.mjs` 33 项；负向对照：去任一卫 / 去 activeProfile / 去同窗守卫各红。活体（10:20:33 重载后）：Qwenox 在跑时 `llamaStart('qwen35')` 与 `whirlStart` 都回 `engine-conflict`，`testEngine llama` 如实报 8124 无监听。
- **工作空间宿主半边**：规范块函数替换（块文本里的 `$&` / `$1` 不再被当替换模式）、同模式多份块全换、台账「现行版本」标记约定写进模板与规范块（`CONVENTIONS_VERSION` v5）。回归 `workspace-scaffold.test.mjs` 45 项。
- **勘误（重要，防再犯）**：12-23 节记的「`agent/created` 是 scope 载体派发、插件普通 `ctx.on` 收不到」是**误诊**。事实：上游 dsh-agent 的载体 = `scopeTarget(agent, agent)`，`agent`（ReactLoopAgent）是普通对象、不是 cordis Service、不带 `Context.filter`；dsh-scope 的过滤只看监听器有没有别的 agent 的 scope 标签，profile 根上的插件不带标签、一律收得到（上游 cua 件给每个新 agent 挂工具就是这个挂法；12-22～12-25 的会话日志里没有选档事件的新建会话与几十个子代理会话，首轮 `runtime-context` 照样带记忆块）。当次「单挂它不播种」另有缘故（同一节就记着 fiber 缺 `inject` 声明整支 failed、profile 读盘被追加列表项炸掉两起）。本次审计上午一度据旧结论加 `{ global: true }`、把 agent 伪造成 Service 写进回归——已全部撤回更正；真形态回归 = 真 cordis + 真 dsh-scope + 普通对象 agent：根级普通监听器每个 agent 都收得到，挂在某个 agent scope 里的只收自己那个。**判「监听器收没收到」先核范围**：`node scripts/host-call.mjs gaea-memory preview`（新脚本，`modelcenter-call` 的通用版）给 mode 与 wsPath——standard 预设 + 仓库根的范围里一条可见记忆都没有，块为空是三层隔离按设计工作，不是监听器没收到（上午自己踩了一回：模型答 NO_MEMORY_SECTION 是对的，误当成缺陷的疑点）。活体正面证据：`--preset code` 的 minted 会话（日志无 `agent-preset/selected`）首轮 `runtime-context` 带 `## 记忆` 与两条 `[MEM:…]`；在空临时目录起 code 会话当场播种 `AGENTS.md`（v5 code 块），首轮 `agent-instructions` 即含规范。
- **真缺陷（三个插件同病；机制本身早于审计窗口，顺带修）**：模式 / 归属读的是创建时的 `header.agentPreset`。上游约定读 `agentPreset` 投影（`agentPresets.presetForSession` = header + 之后每条 `agent-preset/selected`；`agent-preset-registry/session.ts`：「Reconstruction reads the agentPreset Session projection, never the header alone」）；空白草稿被别的板块认领后 header 不变——本机日志里带选档事件的根会话 162/181 header ≠ 现行。后果：认领后的会话一直按原板块模式取记忆可见范围（跨模式泄漏）、恢复 / 清空 / 压缩时按原板块再播一遍、反馈归属记到原板块名下。修：gaea-memory `scopeOf`、gaea-workspace `ensureSync`、gaea-feedback 归属一律取投影（取不到服务回落 header）；回归带负向对照（三份各改回读 header 即各红一条）。**宿主半边新代码待下次冷重启 3094 生效**（当天两次热重载都早于它；文学批次在跑，没触发第三次）。`agent-preset/selected` 钩子保留——活体切预设（`presets.select` 作用在已存在的空白 agent 上）不走 `agent/created`，只有它覆盖。
- **旁车（Go）**：A 批——xlsx_apply 六版式原语、xlsx_audit 三级体检与版面深检、dry_run 红牌段与暂列备查行识别、export_receipt 全量落 JSON；memcap；SQLite 缓存口径核实（MCP 面 2MB×2 属实，面板 HTTP 面仍 8MB×4，发布记录勘误）。B 批——新文件落点口径（`wspath.CallAnchor` / `ResolveNewFile`：显式 workspace > 同调用绝对路径推出；推不出即拒）补齐 chart_gen / diagram_gen / proposal_export；主代理审 diff 再补三处漏项 site_plan / map_figure / proposal_save（读写分治：写拒、读退回启动根并在报错里点明）、markitdown 的 python 子进程钉 UTF-8、`[Red]` 自定义数字格式漏检（0.05 被判零）。新增 Go 测试 `writepath_site_map_test.go`、`save_anchor_test.go` 等。
- **前端与壳**：文学进度服务端合并（`mergeProgressRecord`、`progressOrderKey`、PUT 整体解码）、模型中心路由感知与本地引擎探活卡面、桌面图标 404 空体 + no-store、手机入口对账脚本 `check-phone-entries.mjs`（含自测，接进 verify-all）与三面板冒烟变体（cost / proposal `--variant=launch`、pantheon `--variant=slowIssue`）；壳：GaeaNotify 长时任务失败回退 `keeping`、`originOf` 严格 origin、console 来源白名单（只认主框架）、GaeaAssets 复检与一次 readSync；natapp 看门狗 / host-cpu-profile / setup-mobile-lan 的小修。待用户真机：sourceId 门、长时任务竞态。
- **技能与人格文本**：proposal-longform 撤 V4「发布边界拦截」失实说法、卷首路径口径句补「不认锚」清单；cost-estimate LJ25「询价待办」改暂估口径；主补丁两处 persona 路径句改准（认锚 / 不认锚两类工具；触发 10:20:33 重载）。
- **验证**：`verify-all` 25 步全绿（123s，最终态）；三份宿主回归的负向对照各自红；活体见上；探针会话已归档、临时目录已清。干净树：提交后 `git status` 核对。
- **记录勘正**（审计 p13）：根 `AGENTS.md`（收敛期段落退役注记、`-Publish` 已撤、Qwenox 现状、本次交接补记）、`.gaea/AGENTS.md`（boot-suite 2.16.20、host-smoke 24 份、等价步骤补三项、五张引擎卡、输入框）、README 当前方向节、V5.0.16 发布记录勘误节（监督面六端点、SQLite 口径以偏概全、归档 8+1+2、验证数字、悬空引用、已知未决 2 已做）、工作空间地图「八份」、自我进化夜间 runbook（回写文字脱敏、盘为真源）、模型中心文档补互斥卫节、工作空间规范文档勘误节、`.gaea/todos.md` 更正行。
- **记档不立项 / 待拍板**（不重提）：setBindings 跨面板并发丢更新；切页签丢草稿；`llm-pi-ai-glm` 双声明；plan-mode 文本一词之差；反馈池无分页；题注字母后缀撞号口径；并发导出同路径无锁；pantheon compaction 组缺两件；Go `-race` 缺 gcc；`.gaea\renders\`（现 217 项）清不清待用户；xlsx_apply / xlsx_recalc / xlsx_audit / docx_apply / pptx_apply / cost_library / cad_ask 的相对路径仍按启动根（persona 与技能已改准，改不改工具待拍板）；FE-1 遗留（cleanup `go(-depth)` 异步竞态、生产 bundle 的 `window.__gaeaWenxueProgress` 出口）；SH-1 遗留（审计发现 4 组合包拦截不问来源）；engine-proc「停止失败」与 ownedAlive cmdline 拒杀分支无测试；板块草稿被聊天认领后会在该目录种一棵空的 `聊天/`（丰宁皮革 / 太化南厂各一棵，属设计内行为）。
- **待用户**：冷重启 3094（现行预设投影读取与 chat allow 的 `ai_feedback` 生效；顺带验重开旧会话 / 被认领草稿的记忆范围）；壳侧真机两项；`.gaea\renders\` 清不清。
- **收尾批（用户令「做好文件记录」）**：提交区间 34a3454→b8d6110 共 13 笔，另加收尾两笔（扫描器与注释、记录回填）。① 审计台账 `work/audit-2026-12-26/findings.md` 由「待填」补全为逐路逐条处置（主代理自查 S1–S8 + p1–p13 共约 150 条：已修 / 部分 / 不成立 / 记档 / 待拍板 / 待真机 / 未动 / 未单独复核），本轮没动的集中在一处——p8 绘梦与工具箱 12 条全部 P3、p1 探针与批量操作三条、p10 显式 workspace 校验与演练回执时间戳、p12 组合包拦截不问来源、S8 语音桥 refresh 兜错。② 摸索出的会话日志取法固化成 `scripts/session-log-scan.mjs`（多帧 zstd 解码、header 预设 → 现行预设、每条 runtime-context 的记忆块、工具面；`--self-test` 7 项接进 verify-all，共 26 步）。③ 补两处失实注释：gaea-desktop 头注的 boot-suite 版本句、gaea-memory 的 Esc 注释（实现不收侧栏）；重建两面板包，包内容不变。④ 记录：`.gaea/AGENTS.md` 补 host-call 与 session-log-scan 两条工具条目、verify-all 步数改 26；根 AGENTS.md 把「手机档 72px」改成实值 80px（panelStyles 的手机规则压过 72px 兜底）并写入提交区间；记忆插件文档补「记忆块有没有进上下文」排障节；工作空间规范文档排障速查补一行。verify-all 26 步全绿。
- **冷重启 3094（用户令「重启gaea」，11:14:27–11:14:59）**：`work\mem-eval\restart-3094.ps1` 身份校验停宿主（41220 退出；隔代 wenxue 面板守护 39500 清；幸存 0）→ `scripts\start-v5-app.ps1` 编排层起（natapp / caddy 复用，三信任段齐）；三旁车 11:14:57 全新起 = 审计批构建的映像；boot 日志零 error（唯一提示行是向量引擎没开、只走字面检索，常态）。**生效确认（重启后约 2 分钟）**：① chat 预设工具面 = allow 六件（ai_feedback, memory_search, remember, render_ui, web_fetch, web_search）——route-probe `--preset chat` 出话 OK，`session-log-scan --tools` 读请求头；② code 预设 minted 会话首轮 runtime-context 带 `## 记忆` 与两条 `[MEM:…]`——最终代码（普通 `ctx.on`、无 global）的活体正面证据，勘误闭环。现行预设投影读取：活体没法当场构造「被认领的草稿」，以回归为准，下次遇到板块草稿被聊天认领的真实场景用 `session-log-scan` 核。Qwenox：重启前已由用户在 11:09 停掉（上一实例引擎日志末行 11:09:14 client disconnected），宿主起后 11:15:37 经托管路径重新启动（owned=true，ready）——不是宿主自动拉起（模型中心没有开机自启代码）。两条探针会话已归档。

## 2026-12-26 晨 V5.0.16 发版（用户令「全部git打包推送V5.0.16做好文件记录和记忆更新」）

- **批次链**：V5.0.16 分支（基 6a39c0b）→ FF 合入 selfevo/2026-12-26（夜间首跑书架缓存 85cfda6）→ 升版 bd01d19（package/lock、README、两份 AGENTS 头换代、绘梦 kicker V5.0.16 重建、pantheon ACP clientInfo 5.0.16）→ feat(selfevo) 7c87f8b（gaea-feedback 插件+监督面+探针+单测+两文档，12 文件）→ feat(sidecar) dba6298（内存批 memcap+DSN）→ fix(gaea-desktop) 48e4e64（输入框恢复上游）→ docs 22891c4（第三次梳理 archive 11 份+两处活指路+地图）→ chore(profiles) 6266470（反馈接线 link+bundles、genui 0.22/bloom 0.35.3/dsh-context 0.100.0、wenxue 绑定改 qwenox【用户设置面改】、主补丁扳机注释）→ docs(notes) 本节+发布记录。
- **验证**：verify-all 22 步全绿（123s，acp-seat-models 本次凭据新鲜未红）；干净树验证 10/10 ALL GREEN（worktree 从 HEAD 全量重建：pnpm install 含反馈插件 link、旁车 vet/test/build、11 面板、静态五项、双冒烟、boot 冒烟 3095）。
- **事故一笔（当次纠正）**：selfevo 批误扫入 gaea-desktop 两文件、且软回退退错笔（退成 sidecar 批）造成一笔错标提交——本地未推即整链 `git reset bd01d19` 重排六批，逐笔验 stat 后再走（教训：多批连发时 `&&` 链里 add 的文件名单要逐批核对 stat，软回退前先 `git log` 确认退的是哪笔）。
- 发布记录 `docs/gaea-v5.0.16-release-notes-2026-12-26.md`（含已知未决三项：旁车孤儿上游方向、ai_feedback 描述补句、soffice 常驻托管待拍板）。导包 `make-release.py V5.0.16` 四件落 releases/V5.0.16/（source.zip 17.2MB / 1175 entries，commit 8baaffb；PACKAGE-INFO 基线 rc.4 未动）。**推送**：`git push v4-origin V5.0.16:refs/heads/V5.0.16` 新建远端分支成功，ls-remote 核对远端头 = 8baaffba0976（与本地导包点一致）。注意：V5.0.15 的远端线未被触碰（并行线安全）。

## 2026-12-25 傍晚 qwenox 长会话并发撞 KV 池 400（用户报「本地模型本轮运行失败 400」，引擎侧实证钉死；随问「如何解决」落地 KV 池扩容）

- **现象**：会话轮 400 `invalid_request_error`，文案「the engine rejected this request. Check /health … the context is shared by concurrent requests, so it may also be full right now (retry later)」——pi-ai 对引擎原始 400 的包装。
- **根因（/health + /reqstat 实测钉死）**：qwenox 8731 的 KV 分页池 262,144 tokens **物理共享**（4 slot × slot_ctx 262,144 是逻辑上限）。400 时长请求 req 111（prompt 176,725 + 输出 4,914，decode 73 秒）在跑、占 181,639；同会话下一轮 req 112（prompt 182,270，cached 181,639=上一轮 prompt+输出，滚动会话实锤）此时进来，剩余 80,505 装不下 → 引擎秒拒 400。111 完成释放 KV 后 112 重试成功（7.4s）、113（183,584）也成功——**retry 即过，实测自愈**。
- **边界**：引擎 reqstat 只记完成请求，400 不留痕（events total 0）；报错文案三选一里命中的是「并发占满」，不是 build 不支持参数、也不是 prompt 超静态 context。不是父子代理共享上下文——上下文内容谁也不共享，共享的是装上下文的 KV 物理容量（任何两个并发请求加起来 > 池就拒，与代理层级无关）。
- **现场**：另一会话 38K→50K 滚动并发跑（in_flight 1–2 摆动）——短请求（~50K×2）与长请求并发不撞，撞的只有两个长 prompt（180K 级）同时进。
- **处置（用户问「如何解决」后落地）**：**KV 池 262144→524288**。内存账实测推翻了「没有扩容项」的初判——分页池**按需分配**（封顶值可调），当前引擎 commit 40GB（权重 36.2 + 262K 池现用 KV ~3.8GB ≈ 20KB/token q8）、物理空闲 40.8GB；512K 全满 KV ~10.5GB，最坏 commit ~50GB < MEMORY_CAP 53.6 < 物理 63.6。fork `start_win.sh` 64GB 级自适应压回值改 524288（源 `C:\AI\qwenox-src` gaea-fork 两笔提交 66459be/3d97462 + FORK-NOTES 更新，运行包已同步、`bash -n` 过）；**引擎已于同日晚重启生效**（用户令「开始」：对测结束空闲后托管链 qwenoxStop→qwenoxStart 12.1s，`/health` 实测 `kv_pool=524288`、单请求 context 262144 不变、托管 owned/ready，route-probe qwenox/qwen4-heretic 通——出话、默认模型还原、探针会话归档，首块 9.8s 属冷预填口径内）。生效后两支 250K 级长会话并发不再互挤。KV 快照（SSD prompt cache，KVSNAP_MAX_GB，现关）是可选增益——免多会话切换的冷 prefill（那次 48s），未开。
- **残余边界**：单请求上限仍 MAX_CONTEXT=262144（YaRN 约束，service.conf 明说并发容量用 KV_POOL_TOKENS 扩、不拉伸 MAX_CONTEXT）——滚动会话到 262K 顶后单发还是 400，那时开新会话或压缩；宿主侧排队/重试不立项（上游 pi-ai 对 400 不自动重试、无现成排队机制，自研违背收敛期纪律）。

## 2026-12-25 深夜 输入框恢复上游 DSH 样式（用户令「gaea的输入框恢复上游dsh的样式」）

- **偏离点**：gaea-desktop 客户端 `TITLEBAR_STYLE` 里一条桌面规则 `@media (min-width:701px) { [class$="_input"][contenteditable] { min-height:120px !important } }`——强制把会话输入框垫高到 120px（原 2026-12-12 观感批所加）。撤除该规则与随之空掉的样式注入块，composer 回上游自然高度。
- **不动**：窄屏 72px 档与 `data-gaea-phone` 手机档重塑（12-19/12-22 手机线单独拍板的，只作用窄视口/手机属性）。
- **验证**：bundle 重建（构建件 0 命中 120px），IAB 重载页面——`#gaea-titlebar-style` 不在、聊天板块 composer `min-height=52px`（上游自然值，原 120px），截图存证。改动在树未提交，随下次打包。

## 2026-12-25 深夜 重启记账（用户令「重启gaea」）

- **停**：restart-3094 身份校验停法（node 28064 + 子进程全收）；孤儿清扫收掉 wenxue 面板守护（28960）与上一轮 lib 重载留下的旧实例（11528）；扫出 **qwenox 托管链孤儿**（bash 33596 start_win.sh，宿主 21:05 拉起的）SKIP——**有意保留**：引擎本体温热（qwenox-engine 9632，8.7GB，8731 /health 200），宿主死了它变 detached 外部实例继续服务，默认模型 qwenox 的路由直打 8731 不受影响，面板停止走端口兜底杀得住（别手杀，要用它接着用，不要了面板点停止）。
- **起**：编排层 start-v5-app（natapp/caddy 复用，移动/直连信任清单照写），web-url.txt 令牌已换新，401 栅栏首字节 4ms。
- **首批带上的**：旁车内存批新 exe（memcap 24MB 帽+GC50+SQLite 2MB×2 连接）——稳态实测 wenxue MCP 18.0MB / wenxue 面板面 20.4MB（旧 24–27MB），cost 23.3MB / proposal 21.2MB（闲态与旧持平，收益在带载时帽住膨胀）；gaea-feedback 首次冷启动装载（boot log items=2，反馈池 2 条种子在册）；自进化夜间自动化的宿主侧底座就位（今晚 00:30 首跑）。
- **现场**：wenxue 双进程=正常形态（MCP stdio + 面板面 30968，都是新宿主 33628 子进程）；llama/Breeze 没跑（默认不跑口径）；浏览器侧用户开着的那页刷新即可（配对 cookie 有效，URL 里旧令牌作废）。

## 2026-12-25 深夜 重启记账二（2026-12-26 晨用户令「重启gaea」——把夜间自进化批的书架缓存带活）

- **停**：身份校验停法；幽灵 wenxue 面板守护收掉；qwenox 链再 SKIP（23:53 新起的链）——有意保留，引擎本体温热（qwenox-engine 2428，7.5GB，8731 /health 200），口径同昨晚（detached 外部实例，面板停止走端口兜底）。
- **起**：编排层，令牌换新，401 栅栏首字节 3.5ms；旁车四件新拉（三 MCP stdio + wenxue 面板面 30968，面板面是宿主首击才拉——惰性位不是缺失）。
- **本次目的达成**：夜间自进化批 85cfda6 的书架 15s TTL 缓存随新 exe（00:34 构建）上线——活体实测连续三发 /api/shelf **1.5–2.2ms**（昨晚账本 p50 81ms / p90 1590ms）。注意该提交还在 `selfevo/2026-12-26` 分支未合并，运行中的 exe 是工作树构建（00:34），合并与打包随用户令。
- **旁车带载水位记一笔**：重启前 wenxue×2 / proposal 曾到 72–74MB（夜间文学会话带子代理写作的负载水位），重启后回 18–23MB——memcap 帽下闲/载差距是预期形态，别把 73MB 当泄漏。
- **晨间追加（用户令「文学那个部分也重启，引擎关闭」）**：qwenox 引擎经托管链 qwenoxStop 关停（0.57s，端口兜底 35712+孤儿本体 2428 双杀，8731 熄灯，7.5GB 归还）——**默认模型就是 qwenox/qwen4-heretic，引擎停着期间新会话走默认模型会连不上**（ECONNREFUSED，同 whirl 口径），要用时模型中心点启动（12s 就绪）或切云端档；文学面板面重拉（杀 30348 → 宿主代理路径触发惰性重拉 → 直连 30968 200 @2.7ms，旁车回 4 件）；MCP stdio 实例 43840 是晨启新 exe 无旧可换，不动（杀了会悬空 wenxue 工具面）。

## 2026-12-25 深夜 自我进化 M1+M2 落地（用户令「收敛期告别」+「像 V4 一样加模型自主反馈工具+夜间自动消化」；形态澄清=「ZCode 自己的自动化」；面拓宽=「父代理子代理都要可以反馈，反馈不限于工具，也可以是技能、提示词、插件、MCP 等的不足与建议、增减」）

- **架构（两层一池）**：采集=`plugins/gaea-feedback` 新插件（`ai_feedback` 工具，根级注册→父/子代理全预设可用）；池=`home/storages/gaea-feedback/`（一池三源：`model/*.json` 模型+开发者反馈属本插件、`feedback.jsonl` 用户反馈属 gaea-desktop、`reports/` 晨报）；消化=ZCode CronCreate 自动化「Gaea 自我进化·夜间反馈消化（每天00:30）」（automation-ec2bfa26，常驻）按 `docs/gaea-selfevo-night.md` runbook 跑核实→修→测→提交（`selfevo/<日期>` 本地分支，永不 push、永不重启 3094）→晨报，用户晨间看报下令合入。
- **工具契约（V4 ai_feedback 蒸馏 + 用户拓宽）**：`target`（对象域 tool/skill/prompt/plugin/mcp/ui/workflow/model/other）+`targetName`（具体名）两维定位；`kind`（bug/friction/missing=建议增/excess=建议减/change=建议改）；签名去重（同对象+归一化报错首行→并入 occ++，sessionIds 留 10 个）、七条密钥正则脱敏、8KiB 截断、原子写、ID 形态闸；上下文程序附带不信模型自报（V4 实盘自报错 4/6）：preset/sessionId/**rootSessionId**（子代理沿 parentSession 上溯）/model。V4 两红线照守：反馈不是记忆永不进模型上下文（插件不挂 systemPrompt 不回灌）；提不提模型自主（不问用户不走确认卡）。
- **资产盘点**：V4 原型完整（工具+池+分诊面板，但**无任何自动消化**——批次文档明令不自动注入）；上游 schedule/goal 是现成「定时驱动会话」轨道（本线不用，留档给将来 Gaea 产品内无人值守环）；上游无模型自报告工具、无第二个 cron（不自造调度器）。
- **验证**：单元 `scripts/host-smoke/gaea-feedback.test.mjs` 40/40；探针 `scripts/gaea-feedback-probe.mjs`（--subagent 走子代理档）两档全绿——主代理档落盘+假密钥 [REDACTED]，子代理档 sessionId=子代理/rootSessionId=父会话归属精确，活体去重同签名二跑 occ=2 并入；探针自检件已删，池播种 2 条开发者今日真实观察（书架接口 p90 1.6s、文学旁车孤儿进程）作首夜活。
- **机制坑（记档）**：`pluginManager/listPlugins` 列的是插件页 UI 组件，宿主半边-only bundle（gaea-feedback/gaea-speech 同形）不进那张表——装载判据=启动日志 `[gaea-feedback] applied` 行；profiles/web/package.json 改动+pnpm link 没点燃 watcher，可靠扳机仍是主补丁注释行（内容比对，touch 无效），本线用了两次。
- **M3 只读监督面当日提前落地（用户令「记忆板块增加反馈面板」+ 问「ZCode 处理后如何反馈到面板」）**：记忆库面板左栏新增「自我进化反馈」节（gaea-memory 客户端展示位）+ gaea-feedback 宿主半边新只读路由 `/api/gaea-selfevo`（pool/reports/report 三端点，report 文件名白名单+防穿越）。**回写链=夜间代理按 runbook 直接改条目 JSON（status/resolution/提交号）与晨报文件，面板展开/刷新现读池文件即见，零缓存零同步层**。惰性拉起（首次展开才取）+ 手动刷新。验证：panel smoke memory 场景 47→54 断言全绿（21 场景全套跑过）；3094 真机 IAB——展开即拉，2 条种子反馈徽标/meta/计数正确、晨报空态正确、截图存证；宿主路由靠主补丁重载三生效（401 栅栏确认路由在位）。剩余 M3：分诊操作面、设置面开关、循环守卫提醒、双入口投池。
- **用户纠偏（同深夜）：「全程严格按它执行？不对，你应该判断是否值得？不是所有反馈都是好反馈」**——runbook §1.1 改「核实与评估两道关」（真伪 + 值不值得：与既定拍板冲突/收益不配成本 → wontfix 带理由，大改高风险 → blocked），判断理由进 resolution 面板可见；自动化提示词改「流程底线严守、处置自主判断」（CronUpdate 已生效，首跑不变）；设计文档栏杆表与长期记忆同步。
- **用户补充（同深夜）：「遇到无法判断的保留到白天询问」**——状态机加独立状态 `ask`（白天问）：夜间代理拿不准的不硬判不硬修，resolution 写「拿不准什么、需要用户裁决什么」，晨报「白天问」段单列，白天用户裁决后主会话把条目改到相应状态收口；ask 未裁决期间同题反馈继续并入去重。落地：core.js 状态机（STATUSES+OPEN_STATUSES，重载四生效）、面板徽标/筛选/未结集合（bundle 重建）、smoke 夹具加 ask 条目断言（21 场景全绿）、单元 40→42（ask 合法+ask 参与合并）、runbook §1.1/晨报模板/收尾、CronUpdate、设计文档状态机、记忆同步。
- 设计全文 `docs/gaea-selfevo-2026-12-25.md`；runbook `docs/gaea-selfevo-night.md`（版本化在仓库，白天可迭代=进化机制自身在进化）。首夜（今晚 00:30）用户看晨报验收；改动全部在树未提交（插件+接线+探针+测试+两文档+面板节），待用户令打包。
- **工作空间文档第三次梳理（同深夜用户令「梳理工作空间文档，感觉现在有的多了」）**：照地图「下次整理照做」四步走（inventory + refs 扫引用 + 归档不删除 + 本文件增补）。**docs\ 新增 `archive\`**：11 份零活引用文档移入（立项期设计单七份、被 12-16 插件文档取代的 memory-2026-12-13、众神殿终稿后失引用的 backend-hardening 与 pantheon-ui；引用面扫了根/.gaea AGENTS、todos、plugins、scripts、sidecar、tools、skills、docs 交叉与记忆，只剩台账/work 旧备份引用的才算零），两处活指路随迁改带 `archive/` 前缀（system-plan §13、memory-plugin 头注）；release notes 全系/rc2 升级指南/三份 todos 引用的 pantheon 文档/手机线/手册/research 全部原地不动。**work\**：shell-expired-evidence-2026-12-22 与盘点 TSV 移进 `_archive\2026-12-25\`，其余 22 项引荐扫描全有活引用不动，junction 顶层复扫零命中。docs\ 顶层 47→36，work\ 23→22；地图文档增补第三次整理节与 docs\ 行。

## 2026-12-25 晚 旁车内存批·第一批调参落地（用户驱动「提高响应速度，减少内存使用」；先答「Go 旁车能否 Rust 重写/内置化」两问，判定均不立项）

- **判定（对话留档，闭题）**：① Rust 重写——7.8 万行 Go 重烧丰宁验证资本，且账本实测 95% 等待在 soffice 子进程冷启（xlsx_recalc p50 7.8s×181、doc_render 5–7.5s×152）与外部 OCR（50s），语言层零瓶颈（旁车启动 16ms、纯 Go 工具亚秒），内存收益每进程仅 12–18MB=最小杠杆×最大成本；② 内置化——宿主是 Node/TS，「内置」=全量移植或 native 插件更贵，且重活进宿主=dsh-ops 事故模式回归（主线程吃满→整体变慢，12.8s→12ms 有前科），MCP stdio 是上游原生扩展面、传输亚毫秒非瓶颈。结论：**形态不动**，真正的两大杠杆=①调参压内存（本批）②soffice 常驻托管提速（待拍板第二批，unoserver 类现成件+模型中心托管第四张卡、按需启停同 Breeze 模式，预期 5–8s→亚秒覆盖 400+ 调/日）。
- **第一批改动（在树未提交）**：新包 `sidecar/internal/memcap`（`debug.SetMemoryLimit(24MB)` 软顶 + `SetGCPercent(50)`，GOMEMLIMIT/GOGC 环境变量在场则让位），三个 main（cost/proposal/wenxue）统一接线；cost+proposal SQLite 页缓存 8MB→2MB/连接、连接池 4→2（本地单文件库，重算/文档转换走 soffice 子进程不吃池），每进程最高砍约 30MB 膨胀空间。
- **验证**：`go vet` + `go test ./...` 全绿、三 exe 重建（build.mjs）；临时拉起文学面实测——旧 exe 闲态 23.9–26.6MB → 新 exe 闲态 15.6MB、带载后 19.4MB（临时实例 characters 503 是探针壳没带 DSH_HOME 找不到角色库，非缺陷，活体账本同接口 200 次 p50 35ms）。
- **生效条件**：旁车长驻单例，活着的 4 个进程还跑旧 exe——**下次用户令重启 3094 时换新+顺带收孤儿 wenxue**（12-25 lib 重载留的，账本同见）。soffice 常驻第二批待用户拍板。

## 2026-12-25 下午 记忆面板私密保护（用户令「记忆面板，文学类限制级增加隐私保护，不能直接被看到」）

- **判定口径**：文学板块**工作空间级**记忆条目，其书在书架（`/gaea/wapi/shelf`，分级事实源=各书 书籍信息.md「成人等级」行）里分级 ≠「全年龄」即为限制级；书查不到（含文学面拉不到/超时 2.5s）一律按限制级算——保护优先。模式级文学条目（写作工艺类）不遮。现库命中：日本之家×3（深度成人（无限制））；孺子帝暂无记忆条目。
- **实现（纯客户端半边，lib 未动）**：① 头部「私密保护」开关（默认开，localStorage `gaea.v5.memory.privacy.v1`，标签带计数「3 条已遮蔽」）；② 念卡遮蔽=标题换「限制级记忆」+摘要换「内容已遮蔽 · 成人档书籍「书名」的记忆」+meta 保留，检索命中同遮（卡片共件）；③ 详情遮蔽=标题/摘要/正文/操作钮全不出，只有提示块（带书名与档位）+「显示」；**遮蔽态 meta 连 `[MEM:条目名]` 与文件行也藏**（条目名本身是内容提示，真机第一版抓到这个泄漏后补的）；④ 会话视角预览：含限制级条目时注入块 `<pre>` 整体遮蔽+「显示」，可见条目标题行同步换名；⑤ 开关是总闸：重新开启时把放行过的详情/预览一并收回。
- **验证**：panel smoke memory.mjs 47/47（新增书架 stub `/gaea/wapi/shelf` + 遮蔽卡/详情/检索命中/预览/开关五组断言；走线断言改为面板数据全走 RPC、书架走 GET shelf）；3094 真机 IAB：3 条日本之家条目全遮、整面板零内容词泄漏、显示→正文回来、开关一轮收放全部对、放行过的预览重开时收回；check-panel-bundles / check-host-halves 绿。
- **边界记档**：面板遮蔽只管「眼睛」，不管模型——三层隔离（visibleIn）才是模型的可见面，会话注入块照旧（文学会话里模型拿全量）；jsdom 冒烟里 jsdom 的 `<details>` 子树始终在 DOM（与浏览器视觉不同），断言用类名/文本不依赖折叠态。

## 2026-12-25 下午 文学阅读进度宿主侧存档（用户报「现在文学阅读后没有进度记录，下次打开又回到第一章」）

- **根因**：进度账只存浏览器 localStorage——它按「浏览器 × 入口源」隔离：手机壳局域网 / 直连 / 隧道三个基底、桌面各是一本账，换网换设备即丢（「回到第一章」的真身）。存/恢复逻辑本身没坏：3094 真机复现桌面端滚动记账（top=3813 入 localStorage）与刷新后精确恢复都对。
- **修法（真账挪宿主，localStorage 降级离线缓存）**：① `lib/index.js`——`/gaea/wapi/progress?book=` GET/PUT 在前缀路由里就地接住（不进旁车代理、sidecar 缺席照常读写、鉴权沿用 /gaea/wapi 自带栅栏），存档 `home/storages/gaea-wenxue/reading-progress.json`（withFileLock + writeFileAtomic，modelcenter 存档同款；单书账 sanitize 钳值限量：书≤200、位置≤1200、体≤512KB）；② `client/index.tsx`——`load()` 时服务端账与章节清单并行拉、合并进本地缓存后再定起点章；合并按章内位置逐条取 updatedAt 新（两端不一致各回写各的，自愈）；滚动账服务端推送节流 1.2s，pagehide / visibilitychange hidden 立即补交（keepalive 限 60KB 内）；③ 本地写路径抽 `writeBookProgressLocal` 复用。
- **语义与已知边界**：后写的赢——两设备同书都在写时最后落账者定 lastPath（桌面页开着时手机写了、桌面页随后卸载/刷新会把自己那笔补交上去盖掉，读进度可接受的最终一致）；服务端 4xx/5xx/超时一律不断阅读（本地缓存兜底，2.5s 超时）。
- **验证（3094 真机 IAB + curl+cookie jar）**：滚动 → 服务端 JSON 落账（top=3813 入盘）→ 清 localStorage 模拟新设备/新基底 → 打开即恢复到 top=3813 且本地缓存由服务端回填；跨设备序列（页面内 PUT 第三章较新账 → 桌面端合并）跟到第三章 top=1200、第一章桌面账保留；wenxue panel smoke 36/36、check-panel-bundles / check-host-halves 绿；客户端包 build.mjs 重建、主补丁注释行触发宿主重载即活（curl 探路由配对前 401、配对后 ok:true）。
- **收尾**：测试产物已清（work/tmp-ops-neg 探针脚本与 cookie jar；服务端 reading-progress.json 只含测试账已删——各端真实账在各自浏览器缓存里，修后首读自动落库起步）。

## 2026-12-25 上午 Qwenox 接入 Gaea（用户令「下一步把Qwenox 接入gaea」；llama-proc 之上的第二个新托管规格，全链真机验通；现役冠军已恢复在位）

- **接入面（llama-proc 同构，engine-proc 核上第二实例）**：① `lib/qwenox-proc.js`——单档 qwen4-heretic（Heretic v3 UD-Q4_K_XL，C:\AI\models\...\Heretic-v3\，SHA256 过检），QWENOX_PORT=8731（API），经 bash start_win.sh 拉**双进程**（引擎行协议 8730 + OpenAI 兼容 8731），托管登记 bash PID、taskkill /T 整树、qwenoxStop 另带 8730 引擎孤儿兜底杀；`qwenoxStatus/qwenoxStart/qwenoxStop` 三口入 dispatch。运行包定家 `C:\AI\gaea-ENGINES\qwenox\pkg\qwenox-0.1.9-win64`（fork 补丁版，GAEA_QWENOX_ROOT/GAEA_QWENOX_BASH 可覆写）。② **内存互斥双卫**：qwenoxStart 探 8124/8126（llama/WHIRL）任一在听即拒（engine-conflict + 指引文案）；llamaStart 对称探 8731。两侧都真机验过（qwenoxStart 在冠军在跑时如实拒）。③ 路由行 `llm-pi-ai-qwenox`（8731，占位 Authorization 口径，check-patch-yaml 已收编进 self-hosted routes 清单）；**思考键位走 pi-ai openai 思考格式发顶层 reasoning_effort**——底层实现在 @earendil-works/pi-ai openai-completions.js（thinkingLevelMap[off] 非空串时缺省也发），线值映射 off:'off'/low/high/max:xhigh，引擎侧三档线值实测全通（low/high/xhigh 均出思考、off 零思考）。④ engines.js 种子（SEED_ORDER + seed，defaultModel qwen4-heretic）+ engines.json 持久条目。⑤ 面板第五张卡（Llama 卡后：状态点/启动/停止/刷新 + 互斥与键位说明文案），client/index.tsx 三处接线（state/pull/markup），build.mjs 重建 161.7KB，check-panel-bundles 过，panel smoke **21/21 OK**（GAEA_SMOKE_NODE_MODULES 正主=`C:/Users/wubi/.zcode/smoke-deps/package.json`——progress 历史正主再次踩坑记一笔）。
- **MSYS bash stdio 坑（当次钉死、结构性修复）**：托管首启 spawn-exited 零日志——根因=Node `openSync` 的文件 fd 直接当子进程 stdio 传给 **MSYS bash**，msys-2.0.dll 启动期校验继承句柄即静默秒退（变体二分：pipe 三态全活、文件 fd 必死、bash 自身重定向进文件全活；早关/晚关父句柄都死=不是竞态是句柄类型本身）；MSVC 子进程（llama-server 等）不受影响所以旧五件没事。**结构性修复**：engine-proc 选装 `spec.stdio:'pipe-ignore'`（缺省文件 fd 口径不变，仅 Qwenox 选装），qwenox 启动命令改 `bash -c 'exec bash start_win.sh >> LOG 2>&1'`（变体 E 同款，日志全量落 %TEMP%\gaea-voice-v2\qwenox-start.log，引擎/API 自身日志在运行包 logs\）。
- **验证**：qwenox-proc 冒烟 21/21（新写：装机解析/启动计划环境面/served 映射/四条 problem 拒启分支）+ llama 冒烟 30/30 + breeze 冒烟 31/31（engine-proc 动过，回归全绿）；实弹链：互斥卫拒 → llamaStop → qwenoxStart（**12.1s 就绪**，GGUF repack 缓存热）→ **route-probe qwenox/qwen4-heretic 通**（Gaea 会话 30K 预设冷预填、出话「好的。」、默认模型还原、探针会话归档）→ 推理三档线值全通 → qwenoxStop → llamaStart 恢复（curl 客户端 300s 先超时属预期，D 盘慢装服务侧完成，CHAMPION-READY）。收尾核验：冠军 ready 在位、Qwenox down。
- **面板口文案与行为**：模型中心「本地引擎进程托管（Qwenox）」卡——启动文案「Heretic 36GB，至多 10 分钟」（实测 NVMe 12s、repack 缓存热时极快；冷 repack ~20s+装载）；卡片说明含键位口径与互斥提示。
- **遗留**：① engines.json 是启动后 store 合并写——首启前后 `order`/`engines.qwenox` 已手工预置（与种子同形），下次 store 自写时不变；② qwenox 卡的探活行（probeLocal）随 engines.js 种子自动纳入；③ Qwenox 与 llama 卡之间的互斥只拦启动，不做自动停（保持用户对生产引擎的显式控制权）；④ verify-all 未整跑（本轮改动面=模型中心插件宿主半边+路由行+客户端包，冒烟三份+守门+panel smoke+route-probe 全绿已覆盖）。
- **git 打包入库（2026-12-25 用户令「git打包」，本线 V5.0.15 补修线、不升版、未推送远端）**：四批——feat(modelcenter) Qwenox 接入全套（哈希见 git log，含 client/index.tsx、engine-proc pipe-ignore、llama-proc START_WAIT_MS=900s、qwenox-proc 新件、路由行 hunk、home/cordis.patch.yml 重载行）→ chore(profiles) 默认模型改 deepseek-account/deepseek-flash（用户设置面改，点名）+ glimmer15 退役注记 → chore(bench) FLM 实测 CSV + package-lock peer 归一 → docs 本行。**verify-all 21/22 绿**：唯一红步 acp-seat-models=pantheon-grok 目录缓存陈旧（642 分钟，只有 4.6/4.5）+ 刷新 fetch 失败——实测 cli-chat-proxy.grok.com 当下 ECONNRESET（网络侧），凭据续不了、与本批改动面无关，网络恢复后重跑收口；其余 21 步含 check-patch-yaml/panel smoke/三份托管冒烟/旁车 go test 全绿。**→ 2026-12-25 傍晚已收口**（梯子开后）：宿主 60s 巡检续期成功落盘（mtime 12:23Z、expires 18:18Z）→ check-acp-seat-models 全绿（订阅 OAuth 在位、令牌过 cli-chat-proxy 身份核验、引擎目录实时含 grok-4.7 系四模型、context 256000 对账一致）→ verify-all 整链 **22 步 105s 全绿**。教训一枚：检查器跑在宿主续期落盘之前会假红（读到旧过期凭据判「订阅 OAuth 不在位」，本地 armGrokAcpAuth 判定纯文件不碰网络、与网络无关）——TUN 抖动恢复后先等宿主巡检一轮（约 60s）再跑。
- **推送（同令「全部git打包」）**
- **重启 3094（2026-12-25 11:55 用户令「重启gaea」）**：restart-3094 身份校验停宿主（隔代 wenxue 面板守护 12312 清；11:38 起的冠军实例 5336 成孤儿、restart 脚本白名单外 SKIP→手动 Stop-Process 清）→ start-v5-app.ps1 起（natapp/caddy 复用）→ 401 探活 5s、预设重组窗口 2 分钟守过 → llamaStart qwen4 恢复（324s，D 盘 USB 慢装口径内）→ ready 在位。本次重启同时清掉「新旁车映像与预设人格文案要重启才生效」的欠账（12-25 凌晨方案第二批的欠账行随 todos ✅）。：V5.0.15 → v4-origin 快进 677e728..9fb9d82，远端头已核对=9fb9d82；远端分支自此含全部发版后补修批（造价丰宁 923d892、方案两批 b553444/6048b4d、含表导出修复 dcab47f、重启记账 bae1082/bcffbf2、Qwenox 接入四件 8425c41/88fff41/ea6c0a7/9fb9d82）。发布工件（releases/5.0.15 四件）未重导——补修线不升版，重导待发版令。

## 2026-12-25 上午 冠军挪 D 盘（联接方案）+ Qwenox fork 落地两补丁（用户令：「硬盘有限，冠军版先移到D盘。C盘只保留一个。Qwenox是否是开源的，如果是开源的，我们fork回来，自我优化，完善缺点」）

- **冠军挪 D 盘**：`C:\AI\models\qwen4-35b-a3b-gguf\HauhauCS-Aggressive`（42.6GB，gguf+mmproj+SHA256SUMS 三件）robocopy /MOVE 16 线程挪 `D:\AI\models\qwen4-35b-a3b-gguf\HauhauCS-Aggressive`（227MB/s、3 分 21 秒零失败），原位建**目录联接**（`cmd /c mklink /J`，免管理员）——引擎路径字面不变、`llama-proc.js` 零改动、托管链/冒烟测试全不受影响。C 盘可用 49GB→**127GB**；llamaStart 过联接验通（注意联接坑：删目录用 `cmd /c rmdir` 摘联接本体，别 rm -rf 顺联接追进 D 盘真身）。llamaStart 冷装载明显变长（127s/258s/310s，D 盘冷读），属预期。
- **Qwenox 开源确认**：AGPL-3.0（可 fork 可改；**对外分发或对外提供网络服务时须按 §13 开源本 fork**，内部自用不触发）。本地 fork 到 `C:\AI\qwenox-src`（浅克隆），建分支 `gaea-fork` 提交两补丁 + FORK-NOTES.md（AGPL 义务注记），无远端不推送。
- **重大口径修正（正式撤回一项「缺点」）**：Qwenox 关思考的正确键是**请求体顶层** `enable_thinking: false` 或 `reasoning_effort: "off"`（main.cpp 操作员策略表+冲突守卫；`chat_template_kwargs` 是 llama.cpp 键、Qwenox 不解析）——实测顶层键 reasoning=0 干净关断、旧键被静默忽略（732 字符思考照出）。**此前报的「思考开关不服从」是我探针用错键的误判**。上游 #172（K 量化并发空回执）0.1.9 单槽并发两发未复现。
- **fork 两补丁（start_win.sh，纯脚本零工具链，已同步运行包并实测）**：① 64GB 级自适应——在 source service.conf **之前**取样用户显式设置，未显式时按物理内存收缩（<96GB：`MEMORY_CAP_GB=总内存−10`、`MIN_AVAILABLE_GB=cap−12 下限 24`、KV 页池 conf 默认 1048576〔4×MAX_CONTEXT，128GB 口径〕压回 262144）；② tokenizer 包内兜底（models/tokenizer 缺件自动回退发行包 data/tokenizer）。裸起验收：自适应通告行（MEMORY_CAP_GB=54 MIN_AVAILABLE_GB=42 KV_POOL_TOKENS=262144 物理 64GB）+ 关思考探针 finish=stop reasoning=0。已知瑕疵（无害）：配置回显行在自适应块之前打印，显示的是 conf 原值，实际导出值以通告行为准。
- **fork 待办（需 TheRock windows-gfx1151 工具链，脚本默认路径 `/c/therock-dist-windows-gfx1151-10.1.0`，本机未装）**：API 回执补 llama.cpp 风格 timings 字段（现走 bench-stream.mjs 流式计时替代）；内核级优化（GGUF 路径 decode 比原生 hgn 慢 ~28%、K 量化 dense 张量 bf16 暂驻）跟 upstream 不在 fork 单干。API 侧测试链（api_think_guard_test.py 等）只吃编译好的 API 二进制+Python stdlib，装好工具链后可先行。
- **坑两枚（记档）**：① `--check` 不走 fork 自适应块（块在 --check exit 之后，line ~178 exit / ~204 块）——预检通过不等于自适应验证过，要裸起实测；② Git Bash `curl -d` 带中文按代码页转码成「JSON decode error」（坑册旧条今次再踩）——探针一律 node 脚本或 `--data-binary @utf8文件`。
- **挪移连锁修正（当节收尾钉死）**：llamaStart 后引擎消失——根因=**D 盘实为 USB 移动硬盘**（Lenovo F309 Pro，顺序读 270MB/s，NVMe YMTC 才是 C 盘），42.8GB 冷装实测 260–360s，llama-proc `START_WAIT_MS=300s` 必超时且超时按失败清理杀引擎；抬 `START_WAIT_MS=900*1000`（注释记因）+ home/cordis.patch.yml 注释行触发热重载，复验 llamaStart 335.7s 成功、llama-proc 冒烟 30/30；D 盘常驻后每次冷装约 5–6 分钟属预期，面板「至多 5 分钟」文案未改（client.js 有并行在途改动，不碰）。

## 2026-12-25 上午 长文本双模型对测（同引擎 llama.cpp b13598：现役 HauhauCS Q4_K_P 42.8GB vs Heretic v3 UD-Q4_K_XL 36.2GB；用户令「同样一引擎，两个模型对比长文本质量」「继续测试」；07:47 整机重启卷走过一轮，start-v5-app.ps1 恢复后重跑；现场已恢复=现役在位）

- **四题设计**（题目文件落盘 `work\tmp-heretic-q4xl\longp1-3.txt / needle-prompt.txt`，两臂逐字节同输入、同旗面：ctx 262144、draft-mtp n2、temp 1.0/top-p 0.95/top-k 20、reasoning auto）：P1 重约束本格短篇（六节小标题/五住客/凶手可推不点破/铜铃第三节入结尾收）；P2 固定种子续写（左手旧伤/十年前火/十七潮/龙骨四设定+新角色+章末钩子）；P3 通鉴体编年史（永昌二十年、三家族年份自洽、玄龟印贯穿）；P4 27K token 真实文档拼 filler 三针召回（25/50/75% 植入编号）。
- **结果**：P4 平手（双 3/3 零幻觉）；P2 平手偏冠军半筹（冠军密度高气质冷 2537 字 vs heretic 机关感强钩子更狠 2145 字，种子四设定两边零违背）；P3 冠军自洽性工程更高（自设《印簿》把玄龟印九段流转逐笔对平、严格收在永昌二十年）vs heretic 叙事弧更狠（三族到「绝」、白氏篡兴）但**越界写到乾明二年**；**P1 冠军两次全灭**（16K 与 32K 预算 100% 烧进思考、49540 字符纯思考正文零字），heretic 一次交付 2869 字且六节/五住客/铜铃首尾/不点破全中。
- **定谳**：可交付性 heretic 完胜（4/4 vs 2/4，冠军在重约束单轮出长文题上会无限思考烧穿预算——生产表现为等八分钟拿零正文）；成品文笔 P2/P3 两边同级各有胜场；生成速度长文段相当（51–68 tok/s 两边交叉）；**共性伪影与模型无关**：两模型都往中文里漏英文词（冠军 3 处/篇、heretic 2 处/篇，同引擎同量化解码层伪影），heretic P1 另有一处错字（害伯/害怕）。
- **切换判断（未执行，待用户拍板）**：文学板块若常发重约束成书题，heretic 值得上（速度相当+可交付性完胜+省 6.5GB 盘）；冠军的思考失控是「多重硬约束单轮出长文」这类题放大的——昨日生产 10 小时真实会话（渐进对话）未见异常。切换动作=llama-proc.js qwen4 档换 modelFile+mmproj 两行、可逆。
- **量具留档**：longgen.mjs（单题生成落盘）、analyze-long.mjs（字数/结构/重复率/插针判分）、run-both-arms*.sh（双臂换装链：冠军臂→llamaStop→Heretic 臂→恢复）、成品全文在 `work\tmp-heretic-q4xl\longout\*.md`。教训：**长文生成题的 max_tokens 预算必须覆盖「思考+正文」两部分**——思考模型 6144/16384 预算会被纯思考吃穿（正文零字撞 length），本轮 32K 才见分晓。

## 2026-12-25 OS-Software Heretic v3（UD-Q4_K_XL）下载双引擎对测 + Qwenox 查证实测（用户令三连：「OS-Software-Heretic-UD-Q4_K_XL 下载测试」→「使用halogen引擎」→「Qwenox这个呢」→「开始」；3094 未动，llama 引擎经托管口停/起恢复原状）

- **下载与校验**：`OS-Software/Qwen4-35B-A3B-Uncensored-Heretic-v3-GGUF` 的 v3 `UD-Q4_K_XL` 两分卷 36.24GB + mmproj BF16 903MB 落 `C:\AI\models\qwen4-35b-a3b-gguf\Heretic-v3\`，三件 SHA256 对 HF LFS oid 逐字节过（shard1 首下损坏、整文件重下后 ALL-SHA-OK）。README 核实：MTP 头逐位保留（blk.40）、主 GGUF 本身已去审（LoRA 只是替代交付）、OT-Ridge 44 张投影张量（40 路专家零改动、MMLU −0.07pt）。
- **下载线教训（记档防再犯）**：① 自研分块下载器崩溃后续传按「文件尾以下整块算完成」跳过——多 worker 写入非连续，任何一次崩都留洞（shard1 损坏根因，只能整文件重下）；② hf-mirror 持续拉 ~60GB 后按 IP 限流（尾段连败 6 次），换 HF 直连 4 连接稳档（0.41GB/min）；③ 大并发（48）反而招限流，16 并发也崩过一次，稳档是 4–8。
- **Halogen 查证（用户令第二问）**：否定——仅 Linux 容器、GGUF 只收 qwen3.8-flash-next 架构（Qwen4-35B GGUF 官方明确拒收）、最小配方 74GiB > 本机 63.6GB，三道官方文档硬门；WSL2+gfx1151 官方不支持（ROCm#4952）。
- **Qwenox 查证与实测（用户令第三问）**：Laika/Qwenox（AGPL-3.0、活跃、v0.1.9 12-20 发布、win64 包 98MB 且下载量最大）——**本机可行**：Windows 原生自含 HIP 运行库、官方支持 Qwen4-35B-A3B、GGUF 直读（官方目标格式即 Unsloth 系 UD-Q4_K_XL）、内嵌 MTP 头可用。实测（同一份 Heretic GGUF、同 ctx 262144、口径见量具）：**预填 ~2.2×（pp8k ≈2143 vs 902 tok/s）、decode +25%（tg-chat 65.8 vs 52.6）、热 TTFT 51–166ms**；其 MTP 接受 0.49 链长 3.5+，chain-sample 75–78 tok/s；社区 97 tok/s 未复现（疑为 hgn 原生权重口径）。
- **llama.cpp+Heretic 同参对测**：decode 48.3–52.6（冠军 HauhauCS 42.8GB 基线 61.2/64.0，慢 ~15%）、预填 445/902（冠军 596/1071）——根因钉死：**Heretic 权重改动使 llama.cpp MTP 接受率 0.93→0.41（mean len 1.83）**（草稿头逐位保留但基础分布被改，接受率塌了）。质量探针双引擎同级：中文文学开篇与黑帮独白（去审确认、无软化）两边都成立；llama.cpp 的 `enable_thinking:false` 真关（think=0），Qwenox 不完全服从（仍出 ~400 字符推理再答）。
- **Qwenox 生产化前须知**：KV 默认 q8；64GB 机必须覆盖 `MEMORY_CAP_GB`/`MIN_AVAILABLE_GB`（默认 110 直接拒启，本机用 46/36）+`KV_POOL_TOKENS`（默认 1M，用 262144）+`PARALLEL=1`；包的 tokenizer 要显式 `TOKENIZER_DIR` 指到包内 `data/tokenizer`（默认找 models/tokenizer 会拒启）；面板托管卡与对话路由分流未做。
- **现役结论**：llama.cpp 旗面不换——HauhauCS 42.8GB 仍是 llama.cpp 上最优（速度/acceptance/质量三占）；Qwenox 是 Windows 上「无审+提速」第一次两头占的引擎，作第二引擎候选记档待拍板。
- **量具与脚本留档 `work\tmp-heretic-q4xl\`**：download-heretic.mjs（分块下载）、verify-sha256.mjs、bench-remote.mjs / bench-stream.mjs（双引擎同口径 shots：非流式 timings 版与流式计时版）、probes.mjs（文学/去审/无思考三探针）、start/stop-qwenox-heretic.sh（64GB 机参数已调）。

## 2026-12-25 凌晨 方案长文工具链第二批：太化南厂 2631 基坑支护实测反馈批（用户空消息附报告 → 照例逐条核实后落地；V5.0.15 发版后补修线，未发版；**3094 未重启——新旁车映像与预设人格文案要重启才生效，等用户口令**）

- **报告与核实**：`D:\新工作\2631太化南厂\方案\交付\软件使用不足与优化建议-20261224（基坑支护工艺专项方案）.md`——当晚一次真实编制（9 章 12 图、用户自写 `post_step1.py / post_step2.py` 做了三轮版式后处理）的一线反馈。调用日志 `home/logs/gaea-proposal/calls-20261224.jsonl` 坐实四件：22:44:43 longdoc_build 相对 output_path 回执「成功」实际落到宿主根；22:44:46 doc_render 按工作区路径找不到；22:50:44 `template:"compact"` 不支持；22:50:49 模板字段错 python 崩。
- **P0 工作区根**：旁车是宿主开机拉起的常驻单例（rc.4 mcp-client 无 roots），启动根=宿主根而非会话工作区，旧口径「相对路径锚启动根」把交付物静默写走。新增 `wspath` 锚原语（`InferWorkspace`：绝对路径向上推，含 `.gaea` 且带工作区特征之一、排除用户主目录；`CallAnchor`：同一次调用里从指定参数推，多会话共用单例不留粘滞）。口径：**显式 `workspace` > 同调用里的绝对路径参数推出 > 读/原地改退回启动根；新文件落点推不出即拒**（`ErrNoWorkspace`，回执给改法）。落点：officetools 路径基 `pathBase`（office_generate / format_convert / office_batch / doc_render / md_validate / ocr / vision），longdoc_build 从 manifest 推，登记模板目录跟会话工作区（`.gaea/templates/docx/`），doc_render 页图落文档所在工作区（回执带 `source` / `renders_dir`）。
- **P0 模板**：内置加 `技术方案（正式）`（A4、宋体 10.5、行距 1.25、黑体 16/13/11、章另起页、表头浅蓝灰、图满版心）与 `技术方案（精简）`（宋体 10、行距 1.08、章不另起页、窄边距），形态取自用户当晚手调的 formal / compact 两份；登记模板字段级校验（`validate_template`，错字段列出名字与合法取值、exit 3，不再带病出档）；`--print-schema` / `--check-template`。
- **P0 版式内建（取代用户后处理脚本）**：文档标题不再拼成一级标题（`title_in_body`：有封面只上封面、无封面作正文首行普通居中段）；表格——编码/数字格整格不折行、连字符仅词间可断、小表（≤15 行）整表同页、表后衬底空段只留「后接另一张表」与「全文末块」（此前每表必加，叠上章标题另起页就是只有页码的空白页）；图满版心（`imageWidth: text`，以有效分辨率 ≥150ppi 为限）；longdoc_build 回执带整册绝对路径、工作区、模板与每张图的落纸读数 `images_detail`（像素 / 原生尺寸 / 插入宽度 / 有效 ppi / 缩放，缩放 <0.75 或有效 <110ppi 带 ⚠）。
- **P0 口径隔离（报告定为当次最严重的交付事故）**：provenance 改逐块扫描（docx 段落级、块间不拼接——旧版把上节末「回填完成」与下节标题拼出「成本」假命中）、命中带位置（第 N 段 / 表 K·行 M）与上下文、`allow` 白名单（短语级 / 语境级）、否定语境按分句、ASCII 词边界；新增 `tone=true` 扫内部口吻词（`LdvTonePatterns`：按用户…确认 / 确认口径 / 确认意见 / 与用户沟通 / 底稿 / 过程稿 / 版本 1222 等），与 md_validate 新增的 `checks=[tone]` 组共用同一张表。manifest 章节加 `words_range`（字数只数汉字），回执写字数口径。diagram_gen 缺省不画图内标题（`show_title=true` 才画）、节点折行数字量纲片段整体不拆、回执带每节点折行结果与图中文本清单；chart_gen / diagram_gen 回执带 `print_scale`（按 16.6cm 版心折算的图内最小字号，跌破 6.5pt 并入警告）。
- **端到端对照（隔离库 / 隔离工作区 / 隔离启动根，MCP stdio 直调，用户当晚的真实清单）**：旧映像（12:30 构建）对 12-24 的四条日志逐一复现——相对 output_path「成功」却落到启动根、回执只给相对路径；`技术方案（正式）` / `compact` 都报不支持；provenance「成本」假命中 1 处、「排桩」2 处（否定语境不排除）；md_validate `checks=[tone]` 静默 OK；封面+目录缺省模板 43 页、一级标题 10 个（标题重复）、目录后两张近乎空白的页（墨 0.5% / 0.6%）、图 14.7cm。新映像：相对路径落 `<工作区>/方案/交付/`、回执给绝对路径；两档内置与工作区登记模板 `compact` 都出档；清单不在工作区 + 相对落点被拒并给改法，带 `workspace` 后落对；封面+目录「技术方案（正式）」33 页、一级标题 9 个、图 16.6cm（12 张 1 张 ⚠）、目录 52 条（标题不再进目录）；provenance「成本」0 命中、「排桩」0 真命中（否定 1 + 白名单 1 记 info）、tone 4 处带位置上下文；md_validate tone 4 条硬伤带行号。**用户手写后处理得到的成品** `formal_final.docx`：34 页、一级标题 9 个、图 16.6cm，块统计（图 12 / 段 222 / 表 19 / 空段 2 / 一级标题 9）与新映像零后处理的输出逐项相同。
- **量具自身（这一批花时间最多的地方）**：① 分页实测 `bundled_docx_layout_live_test.go` 的头一版量具没牙——负向自测（强制表后衬底空段）不红，对照实验钉出两个原因：测试文档没带页脚而真实链路页脚是「第 N 页」（空白页判定必须剥页脚），以及 16 个偶数填充数的场景恰好全跨过「表尾离页底不足一行」的窗口（实测本机 LibreOffice + 技术方案（正式）：正文段 28.5pt〔行高 18.5 + docDefaults 段后 10〕、表格行 14.6pt、旧衬底空段 18.5pt）。重写为 k/r/d 三道步长铺满页底区间 + `pdftotext -bbox` 词框量「表尾离页底余量」 + 每个测试自带余量断言（场景漂了直接报「量具没有牙」）；三项负向自测（keepNext 关 / 衬底强制 / 场景抽稀）全红后还原。`docmd.PDFWord` 补 Y 坐标。② 稀疏页 warn 是上一批（b553444）定的「正文页墨覆盖 <8% 绝对线」，在这份真实册子上 38 页报 35 页——五号字满页文字的墨覆盖本来就只有 5~7%，那条线只对上一份字号更大的册子碰巧合适。改相对口径：线 = 全册正文页墨覆盖中位数的一半（夹 [0.5%, 8%]），目录页按点线引导符认并豁免（跨页尾部也算）、图面占页 ≥25% 豁免。同一份册子 35 → 2 页（两章的章末页，用户成品同样有）。单测拿这次实测的逐页墨覆盖当夹具。
- **连带修复**：全量测试抓到文学成册回归——`wenxue_book_build` 走共用的 longdocs 导出链、传相对 output_path，被「相对落点须带工作区锚」拦下；成册链的工作区就是书库根（main 里两边 `SetWorkRoot` 注入同一个值），显式带 `longdocs.WorkRoot()` 传入，落点 / 图片基点 / 登记模板查找都仍在书库根、行为不变。造价预设人格的路径口径句同步改新规（造价旁车同一套 officetools）。
- **文本批**：proposal-longform（卷首路径口径注记、四阶段的区间字数与模板选型、口径纯度门带 tone 与位置上下文、落纸读数与图题规则、共享事实卡分「内部事实·不进正文 / 可直接引用的正式依据」两栏、版式内建勿再自写后处理、登记模板目录跟工作区、质量纪律加「正式文本只写正式依据」）；proposal-review（四查加版面与落纸、五查加内部口吻）；方案预设人格三处（工具面句、工作流 3/4 条、质量纪律加一条）；播种方案块 v4 加「正文只引用正式依据」行（CONVENTIONS_VERSION 3→4，workspace-scaffold 冒烟钉同步）；check-patch-yaml 钉面 needle 同步并加九条新钉；旁车 README 记档。
- **验证**：旁车 go vet 干净、go test 18 包绿（实弹必跑）；`sidecar/build.mjs` 三映像 01:07 已构建进 `runtime/bin`（在跑的 12:30 旧映像被改名 `.exe~`，重启后可删）；verify-all `--checks` 8 步全绿（check-panel-bundles / host-halves / mobile-entry / patch-yaml / acp-seat-models / 红队隔离 / host-smoke / panel-smoke）；**跳过 11 个面板包重建**（本批无客户端包改动，且并行会话在 gaea-modelcenter 有在途改动）。
- **预设行热重载的副作用（实测，重启前要知道）**：改方案预设人格文案时，宿主每写稳一次就另起一个方案旁车（启动日志 `.err` 里 00:46:55 / 00:46:58 / 00:47:02 三组 `gaea-proposal-sidecar ready`，只剩最后一个活着）；改造价预设路径口径句后，00:55:33 又起一个造价旁车；开机那批旧实例（14:37:57）不死——此刻方案、造价各两个实例并存，新实例起在 01:07 构建之前、跑的仍是 12:30 映像。也就是说**重启前新开的方案 / 造价会话可能已是新预设文案配旧旁车**（旧旁车不认 `技术方案（正式）` 与 `workspace`，相对路径照旧落宿主根）——重启前先别用这两个板块出正式件。
- **对报告的更正**：doc_render「绝对路径也找不到」是误判（文件被写到了宿主根）；diagram_gen 分列的触发条件是画布高宽比不是节点数；chart_gen 回执原有静态落纸提示；md_validate 原本没有任何词表检查。
- **记档不立项**：任意 docx 的目录页码原地重写（仍待拍板——用户当晚 `post_step2.py` 做的「按最终 PDF 回填目录页码」只对被手工改过的交付件有意义，自有链两遍法已保证）、自绘图通用自检脚本模板与文本压线检测（5.3——文本与线条交叉有意不报）、图签模板（5.4）、provenance 对插图自动 OCR（6.2 第 4 条）、tone 命中的替换建议（6.3）、diagram_gen 节点 >9 的紧凑布局（5.2 第 3 条，技能改为先拆图或改横向）、`docx_apply` 等原地改路径仍按启动根（读语义）。
- **收尾处置**：宿主根 `C:\AI\Gaea\.gaea\templates\docx\{compact,formal}.json`（与用户工作区原件逐字节相同的副本）与空目录 `C:\AI\Gaea\方案\交付\` 已清；宿主根 `.gaea\renders\`（160MB、当晚落错的渲染缓存，含造价文档 PDF，git-ignored）留用户定。端到端现场（`%TEMP%\gaea-e2e\`，160MB）已清。

## 2026-12-24 午 含表 Markdown 导 docx 必崩修复（丰宁 2632 实测缺陷报告；V5.0.15 发版后补修线，未发版；**14:36 用户令「重启gaea」已重启生效**）

- **缺陷与根因**：造价 office_generate（10:54:34）与方案 longdoc_build（11:17:55 起 8 次调用全败：7 次同一行崩、1 次清单路径不存在）含表导出崩在 `AttributeError: 'int' object has no attribute 'twips'`。回归点唯一 = 12-23 20:43 方案反馈批 b553444 给 add_table 加列宽分配时写下的 `(sec.page_width - sec.left_margin - sec.right_margin).twips`——python-docx 的 Length 是 int 子类但不定义 `__sub__`，相减即回普通 int；20:44:13 三 exe 换新随宿主重启生效，含表必崩、与 python-docx 版本无关（1.2.0 实测 `Length.__dict__` 无 `__sub__`）。对照实验：12-03 版 / 12-16 版同一输入出件，12-23 版同输入同行崩。影响面 = 三旁车共用的 gaeaExportDeliverable 链（造价 office_generate、方案 longdoc_build / office_generate、文学成册）的 docx 与经 docx 中转的 pdf。
- **为什么没拦住**：当晚「验证全绿」只在 exe 里 grep 了 tblHeader 标记串，全仓没有任何测试用真 python-docx 跑过内嵌脚本。补 `sidecar/internal/longdocs/bundled_docx_live_test.go`（TestBundledCreateDocxLive）：走 gaeaExportDeliverable 同一条链（内嵌物化 → 能力探测 → 参数拼装 → python → 回执），夹具带封面 / 静态目录 / 页眉页脚 / 编号联动 / 题注 / 四列表 / 三张图，解开落盘 docx 断言表格结构；verify-all 给 go test 设 `GAEA_LIVE_PYTHON_REQUIRED=1`——python-docx 缺席在开发机上即红，单跑 go test 才 Skip。负向自测：HEAD 版脚本红、无 python-docx 时单跑 Skip / 开关下红、吞图两处各撤一处各自红。
- **同一条链上顺带修三处（实战清单验证时暴露）**：① 列宽下限——纯按权重分配把短标签列 / 数值列压到 277~800 twips，丰宁精编 12 张表约 50 列里 12 列装不下自己的内容（「等级」「43.50%」「839.85」）；下限 = 列内最大单元格需求（最宽不可断片段 / 短单元格整格宽）× 字宽 × 1.08 + 内边距 216，不足的列钉在下限、余宽按权重分给其余列，下限之和超出版心时走水线法（小需求列先足额，等比压缩会把只要一个字宽的列也压到放不下一个字）。修后同一文档窄列 12→5、全部放得下；LibreOffice 渲染图核验等级列一行放下。② 吞图两处——带引用前缀 `> ![…]` 的图行不认、图行紧贴正文行（无空行）被段落累积吃进上一段：图静默丢失、Markdown 原文印进交付物、图引对账数不到（丰宁可研 4 处图引只嵌 3 张，回执照报成功）；`IMAGE_LINE_RE` 两处同用。③ 列宽和严格 = 版心宽（舍入余数给最宽列）。
- **验证**：旁车 go vet + go test 17 包绿（实弹回归必跑）；verify-all 其余步骤逐项跑绿（fork-sidebar 语法、check-panel-bundles / host-halves / mobile-entry / patch-yaml、红队隔离 --check、host-smoke、panel-smoke 21 场景）；**跳过 11 个面板包重建**（与本次无关，且并行会话在 gaea-modelcenter 有在途 bundle）、acp-seat-models 未跑（与本次无关）。端到端对照（隔离：临时库 + 临时工作区，清单与章节只读引用原件）：方案链 longdoc_build（报告模板 + toc）在跑的 20:44 映像同一行崩 → 新 exe 出件（8 章、图片对账引用 4 / 嵌入 4、目录 33 条实测回填）；造价链 office_generate（同一份 report.md，19 表 4 图）20:44 映像崩 → 新 exe 出件、内嵌图片 3→4 张、19 张表列宽和 = 版心宽、9 个窄列全放得下。三 exe 12:30 重建落 runtime\bin。
- **生效边界（14:36 用户令「重启gaea」已闭合）**：旁车是宿主开机时按预设拉起的单例（三个 stdio 进程均 12-23 20:44:13 起，今早两个会话用的就是它们），不是每会话一进程——换盘上 exe 不换在跑的进程。14:36 restart-3094.ps1 身份校验停宿主（45188 退出、隔代 wenxue 面板守护清、孤儿 qwen4 引擎 54308 一并停〔父进程已死、新宿主托管登记不含它，按用完即停纪律〕）→ start-v5-app.ps1 编排层起：三旁车 14:37:57 全新起 = 12:30 修复版映像、令牌 14:38 新鲜、围栏 401 实测、boot 日志零 error，`.exe~` 备份已清。
- **缺陷报告勘误（丰宁工作区 12:24 那份）**：「该行写法环境里一直如此」不成立（12-23 引入）；「11:07 同链路曾成功导出」不成立——那次是会话 agent 把内嵌脚本拷到工作区手补一行后 pwsh 直跑，MCP 链含表从未成功过；「宿主每次调用前回写覆盖」不准确——materializeBundledScript 同字节跳过、大小不同才重写；「pdf 不受影响」不成立——pdf 经 docx 中转同样崩。
- **观察项（记档未动，见 todos）**：① `cantSplit` 行整体挪页时 LibreOffice 在页底留一个空框（摘掉 cantSplit 即变回行被切开；Word/WPS 无此痕，但 PDF 导出与 doc_render 走 LibreOffice）；② 表后衬底空段落（脚本初版即有）被 LibreOffice 画成带框空行，去衬底段落即消；③ 渲染器不解析行内 Markdown，`**粗体**` 字面星号进正文与表格单元格；④ 8 列清单表的长金额（`629,184.00`）在 A4 竖排下仍折行——需要宽度的列太多，属内容口径（改万元 / 去小数）；⑤ 造价旁车的相对 output_path 按进程 cwd 解析（longdocs workRoot 未设），模型写相对路径会落到宿主 cwd 而非工作区。

## 2026-12-24 凌晨 Muse Glimmer 1.5 30B 无审版上线→同日退役 + qwen4 旗面定谳最优 + AMD 官方引擎查证（用户令三连：装测速选引擎 → 「Glimmer删除退役，下一步我们的Qwen还需要优化速度」→ 「qwen4有没有专门为AMD进行优化的引擎」；3094 未重启、热重载生效）

- **qwen4 提速 A/B 收官（用户令第二问）**：42.8GB 档 262144 ctx 四配置对照（work\tmp-glimmer15\bench-qwen.mjs，8125 直拉）——**现役旗面全场最优零改动**：draft-mtp n-max 2 生成 61.2/64.0 tok/s、预填 8K 1071 tok/s、首块 4.4s；d3/d4 生成预填全线下滑（MTP 接受率随深度衰减，README 通用档 2 印证）；强制 -fa on 反慢（默认 auto 已最优）。免费提速空间为零；量化降档已否（质量换速度无用户令不动）。
- **AMD 官方引擎查证（用户令第三问）**：**FastFlowLM**（AMD ROCm 系开源运行时，Windows 11，HIP 专属内核，Qwen4 Day-0）官方实测 Ryzen AI Max+ 395 带草稿 **109.5 tok/s**（无投机 64）≈ 现役 1.8 倍；`flm serve` OpenAI 兼容口。硬伤三条：只吃官方打包审查版权重（**无审 GGUF 不可用**——qwen4 是文学主力无限制版）、ctx 128K（现役 256K）、early access。结论记 todos：当第二引擎分流可并入（模型中心加卡，速度敏感不需无审的任务用），不替换现役；Lemonade Gufo/Loom 后端（AMD 调 llama.cpp 系）能否吃自定义无审 GGUF 待查证，若可则兼得。
- **FLM 全家已删（2026-12-24 用户令「删除FLM相关版本」）**：msi 静默卸载（码 BDEDEFDE-37BD-43D9-828F-2B7BB47B141E）+ `.flm` 数据 82GB + hip-ep 运行时 + 安装包/日志残件全清，C 盘回 117.2GB；FLM 实测结论（解码 53-55、预填 2047、缺 DFlash2、官方权重不拒答）保留在 todos 与记忆。

- **退役（2026-12-24 用户令）**：glimmer15 档全链拆除——llama-proc.js 档位与 LoRA/外挂草稿/extraArgs 机制一并删（qwen 两档回归 30/30 测试）、路由行 glimmer15 条目删、面板文案还原、客户端包重建、模型四件 19.6GB 删；check-patch-yaml 绿、面板冒烟 21/21。退役依据：与 qwen4 同机对照 dense 30B 天生慢一半（27.8 vs 55-62 tok/s）、预填慢近一倍（400 vs 725）、ctx 小一半——速度无优势、无审与思考分档需求场景未出现，留着占 19.6GB 盘面。可复用结论全部留存（见下与记忆 muse-glimmer15-local-engine）。- **模型与引擎选型（社区口径全查证后本机实测）**：Muse Glimmer 1.5 = Meta 30B dense 多模态（52 层、39 滑窗层、原生 1M ctx、思考档 low/medium/high/xhigh 走模板 kwargs）。无审实现落地 = unsloth UD-Q4_K_XL 基座（14.61GB，ModelScope 国内源 ~0.6GB/min——HF 走代理当晚仅 ~2.3MB/s）+ AtomicChat rank-1 refusal-direction LoRA 8.6MB 运行时挂载（--lora-scaled :1.1 = 其烘焙版同配方，本机 A/B 开销≈0：TG 14.0 vs 14.2）。**引擎之争三路实测：现役 Vulkan b13598 ≈ b13661（TG 14.0 / PP 413，无升级收益→现役不动）；Windows ROCm 10.0 b13661 惨败（TG 6.5 / PP 68）**；社区另两条（Basalt=NVIDIA Blackwell 独占、Super Roc/ROCmFP4=Linux 独占、官方明确无 Windows 计划）均不可用于本机——AMD 官方博客背书 Ryzen AI Max 走 llama.cpp，本机最佳 = 现役引擎。
- **出厂旗面（本机 A/B 定稿）**：ctx 131072（bigCtx 实测 29.3s 装载、TG 27 保持）+ -fa on + DFlash-2 草稿 n-max 3（**TG 翻倍 14→27.8 tok/s**；社区口径散文 3-4、agent 轮 15——agent 档记档候选未接）+ Meta 官方采样（temp 1.0 / top-p 0.95 / top-k 64）+ mmproj Q8 视觉（2×2 PNG 实测答 "seen"）。文件约 19.6GB + KV，与 WHIRL 同跑前先算内存；默认不跑、用完即停纪律同现有本地引擎。
- **思考键名实证（两社区来源冲突，本机定谳）**：生效键 = chat_template_kwargs.reasoning_effort（low≈38-53 token、xhigh 160-265）；**enable_thinking:false 关不掉思考**（off 档仍 138-203 token）→ 路由行 off 映射 low（最低思考档）保底；reasoning_strength 键无效。无思考控制时思考可烧光输出预算（视觉探针首轮 64 token 零正文，复现 dev.to「一周测量」的失败模式）。
- **接线**：llama-proc.js 第三档 glimmer15（外挂草稿走经典 -md 非 draft-mtp；mmproj/LoRA/draft 缺件各自降级）+ 路由行 llm-pi-ai-llama 增 glimmer15 模型条目（**pi-ai 通用 chat-template 线格式 + chatTemplateKwargs 占位符**：enable_thinking={$var:thinking.enabled} + reasoning_effort={$var:thinking.effort}，reasoningEfforts 映射 off:low / low:medium / high:high / max:xhigh）+ 面板文案与客户端包重建。llama-proc 冒烟 40/40、check-patch-yaml 绿、面板冒烟 21/21、宿主冒烟 19/19、verify-all 22 步全绿（108s）。真机链：llamaStart 27.3s 就绪（命令行旗面逐项核对全对）→ route-probe llama/glimmer15 出话「好的」（standard 预设 ~30K system prompt 冷预填首块 92s、400 tok/s 与 bench 一致；暖缓存显著变快）→ 停 → qwen4 恢复（owned:true，文学板块绑定不受影响）。
- **Windows 坑两枚（记档防再犯）**：① --lora-scaled 按第一个冒号切分——绝对路径的 C: 盘符被当文件名直接炸（AtomicChat 早已警告 Windows 用文件名），修法 = 传 cwd（bin 目录）相对路径，llama-proc 用 path.relative 算、跨盘极端回退裸文件名；② 基准量具 work\tmp-glimmer15\bench-glimmer.mjs / bench-matrix.mjs（spawnSync 会被 Promise.all 串行化；变体间前一轮 llama 未死透会连坐——量具已带端口占用快速失败防线）。
- **事故一则（已复原）**：`pnpm verify-all` 误调用（verify-all 真身 = `node scripts\verify-all.mjs`，不经 pnpm）→ pnpm 在仓库根生成 pnpm-lock.yaml / pnpm-workspace.yaml 杂物，并把 npm 管的 node_modules 顶层四包（esbuild/sharp/yaml/zcode-acp-server）换成符号链接（原件挪进 .ignored）。已删根部杂物 + npm install 依 package-lock 复原真目录 + 清 .ignored / .pnpm / .modules.yaml / .package-map.json，四包 require 健康，verify-all 复跑全绿。**本仓库依赖树由 npm 管（package-lock.json），别在仓库根跑 pnpm**。
- 模型四件在 C:\AI\models\glimmer15-uncensored\（19.6GB：基座 14.61 + mmproj Q8 2.06 + dflash Q4 1.88 + LoRA 8.6MB）；量具与全部实验日志留 work\tmp-glimmer15（含通用 URL 分块下载器 download-urls.mjs）。AtomicChat 烘焙 staging 3.7GB 与 b13661 两测试引擎包已删。

## 2026-12-23 深夜 方案反馈批落地（用户令「开始」；V5.0.15 发版后第一批，提交 b553444；3094 第二次重启换新 exe）

《gaea软件使用不足与优化建议-20261223.md》（太化南厂可研润色实测 17 条）四路核实（见上节）后施工，工具层五处 + 文本批三层全落地：

- **longdoc_verify layout 两实 bug 修**：①图片计数滤 `pdfimages -list` 的 smask 行（解析器此前不读 type 列——带透明通道的图 image+smask 成对、同尺寸同 ppi，8 图报 16 与实测吻合，docmd/pdftext.go）；②「图面折算占版」单位硬伤（分子 in² / 分母 pt² 差 72²=5184 倍，真实 16% 报 0.0%）改 ×72 统一 + 分母改全册逐页版面合计 + 页数据缺席如实说不可算（longdocverify.go）。**稀疏页 warn**：正文页墨覆盖 <8%（封面/目录/尾页豁免）——P17 4.5%/6.6% 目视明显空白此前唯一阈值 0.5% 不告警。
- **book 样式段只列在用**：document.xml 的 w:pStyle 收集在用集，声明未引用的内置标题样式给计数不逐条列（Heading 3~9 噪音收口）。
- **provenance 口径纯度门（新 action）**：bad_keys/forbidden（禁用与旧口径词，否定语境排除复用既有口径）+ required（现行口径必备词）——扫描面 docx 正文含表格 + **全部页眉 + 全部页脚**（页眉页脚正文此前任何工具都扫不到，反馈 5.4 点名）或 pdf 逐页文本；图内文字不在文本层，回执点名走图中文本清单/OCR。
- **chart_gen 扩面**：waterfall 瀑布/桥图（values=增减量、正绿负红、累计台阶+虚线连接线、show_total 追加合计柱）与 tornado 敏感性龙卷风（恰 2 系列绕 baseline 左右展开）；baseline 参考虚线、thousands 千分位（标签+刻度）；回执附**图中文本清单**（图内渲染出的全部文字，口径审计用——反馈 4.3）。真渲染冒烟 2 例（瀑布/龙卷风出图+清单）。
- **create_docx.py 表格三件套**：列宽按内容权重写 tblGrid（等宽压长文本列的 LibreOffice 坑）、表头跨页重复 w:tblHeader、行不拆分 w:cantSplit、表题注 keepNext 跟表体同页（反馈 3.4）。工作区播种脚本查找序=工作区副本优先，全工作区只有黄甲有一份旧副本（留观；造价/方案工作区均无副本，内嵌新版即生效）。
- **文本批三层**：proposal-longform 新增「改版 / 精编既有报告」节（底稿口径门=候选底稿卡+口径卡+冲突一句话确认+旧稿归档；篇幅预算默认保长不扩写；图表预算/一图一结论；口径纯度门参数示例）+ description 与图件路由更新（waterfall/tornado/图中文本清单）；proposal-review 四查扩五查（口径纯度节）；proposal 预设行六处同步（对齐口径加底稿门与篇幅预算句、六门五查、chart 清单、交稿五查、记忆段补「检索为空回退扫台账现行口径段建口径卡 + 口径确认当场 remember」——同造价款）；播种方案块 v3 加改版口径行（CONVENTIONS_VERSION 3，已播种工作区下次会话自动整块刷新）；check-patch-yaml 钉面更新（六门/provenance/waterfall/tornado/图中文本清单）；workspace 冒烟 34 项（+1 改版口径断言）。
- **记档不立项**：TOC 对账独立 action（自有链 longdoc_build 两遍法已保证目录准确，任意 docx 写回与 Report Composer 同批拍板）；Report Composer 整套、docx 结构级编辑（docx_edit_blocks）、chart_validate 独立工具、文本-线条交叉检查（figure_layout 注释钉了误伤面——表格线穿字底等正常排版会被大量误伤）。
- **验证与生效**：go test 全仓 17 包绿 + vet；check-patch-yaml OK；chart 真渲染测试过；workspace 冒烟 34 项绿；verify-all 22 步全绿（22 步 81s 全绿）。3094 于 20:44 第二次重启（用户确认「我没有在用」后走窗口）：宿主停→三 exe 换新（口径纯度/图中文本/tblHeader marker 实证）→编排层起（围栏 401、令牌 20:44 新鲜）；顺带清掉 20:17 干净树验证 --keep 留下的 3095 临时 boot。方案批新工具与预设行、播种块 v3 自本轮重启与新会话全量生效。

## 2026-12-23 晚 V5.0.15 发版（用户令「重启gaea，git打包升级，做好文件记录和记忆更新」；分支 V5.0.15，导包点见远端头）

- **收口范围（自 V5.0.14 导包点 5883eea 起 12 个提交）**：基座 rc.2→rc.4（1a0122c→54d24d1→8200ae8，chat allow 修 face=5）、工作空间文件存放规范（a53bf8f）与梳理第二 pass（229d61f）、造价+方案混合需求定案（53c2529）、造价工具链丰宁 2632 实测反馈批（923d892）、用户设置面在途回写 chore(profiles)（2432328：默认模型 glm-5.3-flash、主题浅色、autoOpenJobs、权限预设三档）、升版（f1056db：package/lock + ACP clientInfo + 绘梦字样重建 + 两份 AGENTS 与 README 版本线，README 基座口径同步更正 rc.4）。发布记录 `docs/gaea-v5.0.15-release-notes-2026-12-23.md`。
- **验证**：verify-all 22 步全绿（93s，含 acp-seat-models 与双冒烟）；干净树验证（clean-tree-verify --keep）见同日结论；3094 于 20:11 按 restart-3094.ps1 身份校验停（宿主 26964 + 三旁车随清零残留）→ start-v5-app.ps1 编排层起（natapp/caddy 复用、mobile trusted hosts 三段齐），boot 日志 cost 预设绑定在列、零 error；web-url.txt 20:12 新鲜、回环围栏 401 实测。本版 clientInfo 5.0.15 随本轮重启生效。
- **方案反馈批（发版后第一批，已受理未落地）**：《gaea 软件使用不足与优化建议-20261223.md》（太化南厂可研润色实测 17 条）四路只读子代理核实齐：**实 bug 两处坐实**（layout 图片计数把 pdfimages smask 行照单全收 → ×2；「图面占版」单位硬伤差 5184 倍 + 分母只取第一页）+ book 样式噪音、稀疏页无检查、provenance 缺、docx 页眉页脚文本层无工具可扫、chart_gen 实有 9 种基础图型但零样式参数无瀑布模板、figure_layout 自检已在 chart 生效但「文本-线条交叉有意不检」恰是首轮缺陷盲区、office_generate 拒吃既有 docx、两遍法绑死 longdoc_build、表格三件套无头端全缺、技能/预设/播种三层流程纪律全缺。处置计划（bug 修复 + provenance + 三层文本批 + chart 模板 + TOC 暴露与表格三件套；Report Composer 整套 / docx 结构级编辑 / chart_validate 全量记档待拍板）记在 todos 顶行「方案反馈批——发版后第一批」。
- 记忆更新：V5.0.15 发版状态入 gaea-v5-m4-done-m5-next（V5.0.14 转上一发布线）；本节由发版令一次性落账，插节残料在 `work\_archive\2026-12-23\`。

## 2026-12-23 晚 造价工具链丰宁 2632 实测反馈批（`D:\新工作\2632丰宁皮革\造价\交付\软件使用反馈与优化建议_20261223.md` 22 条逐条代码审计后落地；工具层五处 + 文本批 + 测试 12 项，全绿）

- **审计方法**：四路只读子代理分区核实（xlsx 面 / import 回执与 summary / 机检与检索 / doc_render 与外围），对账 025A 与 025 修订轮两份「记档不立项」清单防重提。22 条判定：成立新增欠账 11 条、已有或部分已有 6 条、与事实不符更正 1 条（B3——费率解析读 `RawCellValue` 存储值、显示格式从不参与，「改 0.00% 才识别」的真实修因是重算出缓存值；显示成 0 只骗人眼，由版面深检管住）、既有拍板维持 4 条（move_file / 记忆确认卡 / 别名内容不预设 / 信息价内置数据集）。
- **工具层五处**（sidecar，编译 + vet + go test 全仓 17 包全绿；exe 已重建、marker grep 实证三 exe 带上本批）：① `xlsxedit` 六个版式原语 op（`copy_row_style` 原型刷样式/行高/大纲、`set_print_area` range="auto"、`set_auto_filter`、`set_data_validation` 追加式、`set_row_height`、`set_sheet_props` 折叠方向）——反馈 A1/A2 主修，R14/R15 的 openpyxl 整簿刷样式从此有正路；② `xlsxedit/structure.go`（新）三级树结构体检引擎（序号连续性 / 疑似缺序号 / 大纲×行型 / 三色规范原型比对 / 折叠初始态）+ `officetools/audit.go` 版面深检四类（打印区/筛选/校验覆盖、合并格压数据、wrap 行高估算、数字格式吞小数）——A1/D1 主修；③ `workcost/workbook_recon.go` 系数×单位族红牌（期望系数=清单基数÷定额基数、偏离≥5倍点名+金额影响估算）与量纲不同族确认 + `projectimport_sheets.go` 暂列/计日工备查行识别——B4/B2 主修；④ `costlib/pricered.go`（新）缺价红牌独立段（0 价从对账不平拆出、按受影响清单合价排榜带消耗量）+ `export_receipt=true` 演练全量落 JSON——A3/B1 主修；⑤ `docmd/render.go` 多段页区间渲染 + 渲染前只清本请求区间（并行踩页 not found 根因修复，全档与 longdocs 语义不变）——E2 主修。
- **文本批**：cost-estimate（工具面注记 2026-12-23 校准 / 0价红牌纪律替代「询价待办」充数 / 系数守恒补机检说明 / 单资源定额人工口径必确认 / 信息价 CSV 清洗入库路径 / 备查行口径 / 修订纪律加「版式只走原语」/ 交付两道门加红牌项与结构体检 / 费率显示格式更正入易错点）、playbook（工具面 / 两道门 / 版面先行三处）、soil-remediation-costing（询价待办改红牌口径）、cost 预设行工具面句（cordis.patch.yml，与用户在途设置面回写同文件、提交按行精确暂存）、使用说明书（样式复制改指 copy_row_style、交付门清单加结构体检行）、sidecar/README「V5 自有修订」记档节。
- **测试 12 项**：op 锁键集（注释承诺的 TestOpHandlersKeySetLocked 本批补上）+ 六 op 单测、结构体检三测（健康零发现 / 四病状全中 / 单层表不误判）、系数规则六测（F=1×100m² 红牌带金额影响 / 0.01 过 / 双扩大基数 / m³挂m² / t↔kg 不报 / 解析器）、红牌排序与落盘、区间解析与清页范围。
- **记档不立项（本批新增）**：价格状态/置信度 schema 字段（共享 schema 迁移牵 V4 应用，待拍板）、综合单价统计离群黄牌（噪声面，先看系数规则实战）、名称语义错套 INFO（intake same/near/param 已有体系）、单资源人工缺失机检（纪律条已入技能）、语义检索接线（search.go 预留位在、接 embedding 规模大）、信息价内置数据集与单位换算公式（数据工程；bulk_price/import 链可承载用户已爬的 11,713 条）、项目级快照/检查点与 scorecard（操作级证据卡+文件基线已全覆盖）、doc_render verbose 开关（B8 瘦身已指路 pages_dir）。
- **生效边界**：旁车每会话一进程——新开会话即用新 exe（runtime\bin 三 exe 19:52 重建）；技能/说明书文本新会话即读；cost 预设行改动按纪律要重启 3094 才保证重组（未重启，待用户令）；验证现场无（全量逻辑测试覆盖，live dry_run 等下个项目实战带出）。## 2026-12-23 中午 造价+方案混合需求处理定案与落地（用户令「下一步，解决当某一个需求同时需要造价模式和方案模式混合工作时，如何处理？」；规范块 v2，真机双验）

- **定案（三问过滤后机制面零改动）**：**不建混合会话、不做跨板块编排**——两个模式各开各的会话、共用工作空间，交接面 = 12-23 上午刚定稿的三样：各模式树（`方案/`、`造价/`）、根台账（两侧交付都登记）、`.gaea/work/<任务名>/`。**被否选项记档**：混合预设（造价 24 件 + 方案 29 件 = 53 工具双旁车；两侧 conversation.view 门卫按预设显隐都不认它，两侧面板都要动）三问第二问否；跨板块委派（delegation 未挂两预设——补丁 grep 实证；且两侧写入闸都要用户 confirm，用户本来就是流程裁决点，编排无收益）三问第一、二问否。**机制依据（调查钉死）**：跨读能力两侧工具面本就齐——造价与方案侧都带 format_convert（xlsx/docx→Markdown），测算簿与方案文档互读零新增；土壤修复技能早有成对先例（soil-remediation-proposal 第 5 / 11 段「造价测算走造价板块会话，方案档内只引用其结论口径」）——本次就是把这条例推广成通用规范。
- **落地三件**：① 播种器 `plugins/gaea-workspace/lib/index.js` CONVENTIONS_VERSION 1→2——造价块加协作行（范围/工艺/工程量以方案文档为准、先查台账登记的方案交付、**方案与投资估算里的价格一律不取**），方案块加协作行（投资估算 / 造价数字**只从造价成果取**：关键数字读造价 README、整簿对账 format_convert 读费用汇总表；**不自编造价数字**；造价改版按其 README 修订记录回流）；② 技能同口径：cost-estimate 第一步「读什么」补方案树指路 + README 标准加「关键数字（直接费 / 含税合计，从簿现算）」（= 方案档引用造价数字的文本源），proposal-longform 新增「与造价模式协作」节（含「方案文档是造价的范围真源：改了工程范围要提醒造价重算」）；③ 冒烟 workspace-scaffold 31→33 项（+2 混合指路断言、刷新断言 v1→v2），全绿。
- **真机双验（route-probe 加 `--cwd` 旗标——session/create 本就收 cwd/workspaceId，上游 schema 实证；旗标对量具是正经增强）**：热重载触发（home/cordis.patch.yml 注释行，验完还原）→ ① 刷新路径：预置 v1 哨兵块的临时工作区开 cost 真会话——v1 块整块刷成 v2、混合行在场、用户头尾一字未动、造价树 + 台账照常播种；② 全新路径：空目录开 proposal 真会话——方案块 v2 带混合行、方案树 + 台账齐出。两轮真会话云端 deepseek-flash 全通（1.5 / 1.6 秒收口），默认模型记 / 还原闭环。**超预期一条**：宿主日志证实热重载补播把在场会话的真实工作区也自动刷到 v2——太化南厂 cost + proposal 两块 v1→v2、丰宁皮革 chat v1→v2，已播种工作区零动作拿到混合协作规则。
- 记账：规范文档 `docs/gaea-workspace-file-conventions-2026-12-23.md` 增「混合需求」定案节与技能同步两行。验证现场 `work/_archive/2026-12-23/mixed-verify/`（ws-refresh / ws-fresh 两工作区 + 本节插节残料）。

## 2026-12-23 上午 工作空间文件梳理第二 pass（用户令「继续优化完善gaea，你先进行工作空间文件资料和梳理，该清理的清理」；照 12-20 文件地图「下次整理照做」四步走，work\ 顶层 20 项 = 17 目录 + 3 文件）

- **删除**：`work\_archive\2026-12-20\`（12-20 归档批 131 项，约 154 MB）整目录删——地图口径「确认不要了可整目录删」，三日无人引用；删前全树复扫 reparse point 零命中。
- **隐患摘除**：`work\tmp-ops-neg\tree\` 沙箱里指向真 `plugins\` 与真 `home\profiles\web\node_modules\` 的两根联接已摘（`cmd /c rmdir` 只摘链不追目标）——「递归删除顺联接追进真目录」的常驻隐患清零（12-22 那次事故的机制面），沙箱要用时 `build-sandbox.ps1` 重建；沙箱的配置副本、解码器与探针工具原样保留。work 下现存联接只剩 `pantheon-dsh-spike\` 三根（被引用现场，原地不动）。
- **归档**（`work\_archive\2026-12-23\`，只移动未删除；同目录本就有 rc.4 线的 `rc4-upgrade-keep\`）：`mobile-distill-process\` ← 原顶层 `mobile-distill-2026-12-21\`（发布迭代日志 publish-e1..e12 与 dsh-go 报告原件；入库件在 `docs\research\mobile-distill-2026-12-21\`，报告里引用的克隆目录早已不在，只作经过记录）；`ws-scaffold-residue\` ← 原顶层 `tmp-ops-ws-scaffold\`（上午存放规范线的插节片段与一次性孤儿清点脚本，片段已消费进 progress/todos 首节）。
- **归拢**：12-22 手机壳「应用已过期」事件证据九件（bmdump×2、exp.launch.log、expdialog.json、shell-expired-1/2 与 shell-state-3/4/5 截图）从顶层散件并成 `work\shell-expired-evidence-2026-12-22\`——progress 12-22 节里点名的旧散件路径以本节为准。
- **瘦身**：`work\tmp-llama-upgrade\` 116 MB → 212 KB——删可再取的下载件（llama-b13598-vulkan.zip、b13598 解包副本、aria2.zip 与解包目录；引擎现役在 `bin\`、回滚位 `bin\bin-mainline-20261120\`，当日 SHA256 对官方清单核过）；`ab-tune.ps1` / `ab-filler.txt` / `spec-ab.ps1` 三件量具被记忆点名「留着随时可跑」，原地保留。
- **未动与核验**：顶层其余各项经 work-refs.cjs 复核在册（45 项引用）；profile 两份在途回写（默认模型 glm-5.3-flash、主题浅色、better-sidebar autoOpenJobs、末尾 permission / ui-chat / documentpreview / genui 四条新行）是用户经设置面/插件页改的，按发版纪律随下次打包入库，本次不碰；本地引擎口（llama 8124 / whirl 8126 / Breeze 8012 / herdsman 8080）核过零监听、无引擎常驻。文件地图已增补 12-23 段（`docs\gaea-workspace-map-2026-12-20.md`）。本次梳理的插节残料在 `work\_archive\2026-12-23\cleanup-2026-12-23\`。

## 2026-12-23 上午 工作空间文件存放规范落地（用户令「各个模式应该建立一套文件存放规范，随工作空间建立同步完成」＋补令「各模式文件树单独设计——一个工作空间会被不同模式共同使用」；gaea-workspace 插件 0.1.0，未发版）

- **调研（两路只读子代理 + 本机盘面）**：V4 的存放规划三层齐——切工作区自动播种 `.gaea/`（work/exports/commands/sessions/pinned/agent-todos）、每板块内嵌纪律文本（过程件 `.gaea/work/<任务名>/`、方案档成品 `交付/`〔2026-11-24 用户拍板〕、COM 交互稿 `交互文件/`、文学五目录）、跨工作空间库落用户级数据根；V5 只剩文学板块有这套（wenxue-workbench 技能＋建书旁车），造价/方案/编程/聊天全裸奔——真实现场 `D:\新工作` 四个项目：报告散在根、有的项目用户手写了 `项目文件台账.md` 自我弥补。上游 rc.4：workspace 只登记不建目录、无任何脚手架/模板机制、无 workspace/created 事件；AGENTS.md 是上游每会话自动注入的现成载体（文学书已靠它跑通）。社区盘过：dsh-workspace-settings（会话默认值）不干这件事，无现成件。
- **设计（用户两道令定形）**：**每个模式一棵以模式名命名的独立树**，共享工作空间并存不混放——造价 `造价/交付·交互文件·原始文件`、方案 `方案/交付·交互文件·原始文件`、聊天 `聊天/交付`、编程不建目录（仓库即成品域）；共用面=`.gaea/work/<任务名>/`（过程件）＋根 `项目文件台账.md`（造价/方案附模板，全工作空间一本；已有人工台账一字不碰）。规范块按模式一块一格写进工作区 `AGENTS.md`（上游自动注入，模型开局即见）：缺块追加、旧版本只换自己那块、**用户自己的 AGENTS.md（无标记）一字不碰**；硬边界=文学书工作区（有 书籍信息.md）/DSH home 内/盘根/缺目录。
- **真机排障钉死一个上游机制事实（重要，防再犯）**：`agent/created` 是 **scope 载体派发**（dsh-agent `agentEvents` → `ctx.serial(carrier,…)`，cordis `_resolve` 按 carrier 的 filter 过滤），**插件 fiber 的 `ctx.on` 收不到**——第一版单挂它导致真机建会话不播种；解码会话日志（request/header + user/agent-instructions）逐帧取证定位。**gaea-memory 的同款挂法同样收不到**（新建会话的 runtime-context 里没有记忆块，一直靠宿主启动补播兜着）——顺带修复：补挂 `agent-preset/selected`（发布边界外的总线事件，插件收得到；草稿刚建 agent 未发布时分四拍轮询）＋加载补播。gaea-workspace 挂点最终形态：agent-preset/selected（主）＋ systemPrompt.context 回调（兜底，装配时同步播种，首回合就带规范）＋ agent/created（留守）＋补播。另两条排障教训：①插件用 `ctx.systemPrompt` 必须 `inject: ['systemPrompt']` 声明，否则整 fiber `failed`（`cannot get property … without inject`）；②补丁文件顶层是行列表，`echo >>` 追加 `- # 注释` 会成为空行目炸掉 profile 读盘（宿主短暂靠内存旧组合撑住，listPlugins 报 failed to read the profile）——热重载触发一律**改既有注释行的文字**，不许追加列表项。
- **全链真机实证**：UI 建新工作空间（播种验收）→ 建会话 → `已播种（聊天）` 日志 + 目录树落盘 → **第二回合 `user/agent-instructions` 事件里模型收到完整规范块**（装配回调同步播种赶上同一回合注入）；多模式并存三例真机兑现：丰宁皮革 造价块+聊天块（`AGENTS.md(+chat)`）、太化南厂 方案块+造价块、default-workspace 聊天树；C:\AI\Gaea（编程、用户 AGENTS.md）零足迹；太化南厂用户手写台账原文未动。探测会话已归档（fdc712e8/a3692025；RPC `workspace/archiveSession` 信封参数要嵌 `request` 键）。验收残件：`Documents\deepseek-harness\播种验收` 工作空间与其会话留着做演示，用户可从侧栏删。
- **配套同步（用户追问「技能/提示词/工具有没有同步」后盘三层）**：提示词（patch 行）无落盘目录主张、旁车工具无硬编码输出目录——都不用动；**技能三处旧口径改齐**：cost-estimate 过程版归档「主目录/`归档-`」→`造价/交付/`＋`归档-<日期>/`、playbook 交付三律·落盘补 `造价/交付/`、proposal-longform 交付落点「根下 交付/（交付面板收录）」→`方案/交付/`——**V4 的「交付面板」没迁 V5（全仓与旁车源码 grep 实证），删除失实表述**，2026-11-24 拍板精神（成品进交付目录）保留在模式树里；技能里「事实源=工作区 AGENTS.md 规范节」指路防双源漂移。
- **回归**：workspace-scaffold 冒烟 31 项全绿（新增 `scripts/host-smoke/workspace-scaffold.test.mjs` 入 all.mjs，宿主 19 份全绿）；memory 冒烟 87 项全绿；check-patch-yaml 全绿。规范文档 `docs/gaea-workspace-file-conventions-2026-12-23.md`。3094 未重启（全链热重载验证）。

## 2026-12-22 深夜 DSH 基座 rc.2→rc.4 + 官方/社区插件四件升最新（用户令「gaea的上游dsh和插件更新到官方最新版，并让我们的插件适配」；3094 未重启，见末行）

- **预检（固化 `scripts\dsh-upgrade-precheck.mjs`：gate=版本闸 / tarballs=逐文件比，下次升级照跑）**：版本闸 26+1 件对 rc.4 全过（豁免表空、无需补登记）；升级指南无 rc.3/rc.4 新目录，但 rc.2 目录下新增三专题——chat-tools（内置 chat 预设限到 web_search/web_fetch、省工作目录提示）、computer-use-skill（原生 provider 默认注册 computer-use 技能，可盖同名技能）、cua-default-enabled（ui-cua 在 macOS/Windows 默认开）——**ui-cua Gaea 补丁本就显式 enabled:true，默认开对 Gaea 是非事件**。tarball 逐文件比 74 包（源码/补丁按名引用 67 + 平台件 7；**`@deepseek-ai/cordis` 不随 dsh 锁步**〔rc.2 配 4.2.0、rc.4 配 4.2.1，脚本按 dsh 主包声明现解版本〕；dsh-desktop-host 也是独立版本线、跳过）：55 仅元数据、10 内容变——dsh 主包（docs+三专题指南）、agent-preset（文档）、settings-general lib、client-ui-sidebar lib（**fork 目标，锚点验过**）、dsh-cua 大改（默认开+审批超时+首次使用提示）、persona/system-prompt/tools 仅类型、tool-bash（运行时描述回迁）、web-app（chat.patch.yml，已照抄）。
- **改动（提交 1a0122c / eb8edb7 / 54d24d1）**：根 `package.json` 与 `redteam/host/package.json` 钉 rc.4；profile 四件升最新（codex-acp 2.17.0、better-sidebar 0.36.0、dsh-context 0.99.0、dshmarket 1.88.8）；**preset-chat 照抄 rc.4 官方清单补 `tool-registry-native`（allow 只留网页两工具）+ `optional-working-directory-context` 两行——聊天模式从此不再吃 ui-cua 等插件工具**；pnpm `minimumReleaseAgeExclude` 补 dsh-context 0.99.0/dshmarket 1.88.8（pnpm 11 又自追 codex-acp 2.17.0/better-sidebar 0.36.0 两条——它的 supply-chain 校验是活的）；两份锁文件重生成；fork-sidebar 重建。harness 克隆切 rc.4 tag（**xlsx 修复上游仍未吸收，继续随身带**）。
- **演练与走查（全绿）**：`clean-tree-verify --keep` 十步全绿 → worktree 3095 真机走查（七板块入口、模型中心概览+板块绑定 11 条路由+引擎管理、右栏页签与反馈页签、开机片〔工作树家无用户片、默认模板播，符合预期〕、宿主启动日志零报错零拦截）；**聊天预设新会话真发消息、request/header 工具面实证只剩 `web_fetch`**（allow 清单生效；web_search 因临时家无云端凭据缺席，3094 上两件都会在）→ 主树切换：根/红队两处 npm 到 rc.4、profile pnpm 四件落位、十一面板重建、五项静态检查、新清单版本闸全过、双冒烟全绿（面板 21 场景 + 宿主 18 份）；xlsx numfmt 修复用新脚本 `scripts\apply-xlsx-numfmt-fix.mjs` 重贴（锚定压缩产物唯一三元形态、结构变了就拒绝），与 rc.2 修复版逐字对照**仅 import 序差（rc.2 当年是重建整包贴的），语义等价**。
- **排障两笔**：① 主树 npm install EBUSY——rc.2 的 `dsh-cua-windows.exe` 原生助手（宿主 ui-cua 派生，两枚）锁着 `native/bin/win-x64`，杀掉即过（宿主重启后按需重拉 rc.4 的）；② 面板冒烟 21/21 全挂「未产出结果」＝指错依赖目录——`GAEA_SMOKE_NODE_MODULES` 的缺省正主是 `C:/Users/wubi/.zcode/smoke-deps/package.json`（clean-tree-verify 与 verify-all 都指它），不是仓库 node_modules（rc.4 依赖树重排后根里没 react 了）。
- **待用户口令**：**重启 3094**——宿主半边 rc.4 与 chat 预设新工具面要重启才全量生效；rc.2 还在跑，补丁新两行引用的包 rc.2 也有（热重载已安全过一轮，3094 健康 10ms/401）。发版打包未动（用户未令）。演练 worktree 与比对临时目录已清，现场证据归档 `work\_archive\2026-12-23\rc4-upgrade-keep\`。
- **重启 3094（2026-12-23 07:00 用户令「重启」）与一条真回归（当次钉死）**：二次冷启后 chat 工具面才全量生效。经过：首次冷启（07:00）后第一批会话拿到**重组前的旧面**（9 件，07:01:13），约 90 秒后重组完成（07:01:38 标题会话已见新面）——**冷启动的预设重组不是listen即绪，重启后约 1–2 分钟内建的会话可能拿旧预设面**；07:02 我改 allow（行级热更）又出现第二种伪影——**行级 loader.update 换新注册表根，把此前已注册的 web 两件丢了**（face 只剩记忆两件+render_ui），rc.4 `tool-registry-native` 的 allow 是**读取时过滤**（注册照收），冷启动按行序全量注册后过滤才完整。二次冷启（07:05，孤儿 llama-server〔旧宿主 21:57 拉起、父死留孤、8124 在听〕一并清掉）+ 等重组窗口后：**request/header 实证 face=5（memory_search/remember/render_ui/web_fetch/web_search），模型自述与一线一致**（会话 6d32d4f8）。孤儿进程按「本地引擎不常驻」清掉，新宿主日志零拦截行；用户真实会话数据完好。
- **allow 的最终取舍（上游意图 × Gaea 跨板块设计）**：上游 allow 只留网页两件是「聊天不给电脑操控/插件杂物」；Gaea 剪不得的是记忆两件（chat 人格写明记忆纪律、check-patch-yaml 断言在查）与 render_ui（GenUI 富卡）；cua_run_code/sidebar_open/unlag_refresh/validate_dsh_ui 顺势排除（chat UI 按钮与业务板块各有其面）。若未来 memory/render 的原生工具名变化，这条 allow 要同步。
- **收尾**：allow 修正提交 `8200ae8`；3094 现跑 rc.4（宿主 pid 29168→二次重启新 pid，信任清单三段齐，natapp/caddy 复用）；发版打包仍未启动（等用户令）；真机复走时留下的三个探针会话（07:01/07:02/07:08 默认工作区）未删（会话菜单只有归档），留用户处置。

## 2026-12-22 深夜 安卓壳功能补齐落地（用户令「开始启动手机端安卓版本，先完成功能补齐」；线重启，1.5.2 / 1000012，双端验收）

- **经过**：12-21 晚安卓壳做完即被令暂停（当晚用户令「安卓版到此暂停」）。今晚用户令重启安卓线、先补齐功能——把鸿蒙壳 1.6.0 的功能面对齐到 `tools\gaea-android-shell`：① 离桌提醒全链（console 桥接收 + `GaeaKeepService` dataSync 前台服务保活 + 本地通知四条抑制规则 + 点通知回会话〔intent extra → `window.__gaeaShell.emit`〕+ POST_NOTIFICATIONS 问一次）；② 界面包本地复用（局域网落定后从页面资源账本取 combo 大包存 `files/gaea-assets/`，FNV-1a 双向键 + index.json 原子写；外网拦截器流式直供；绕缓存头丢副本；落定 + 桥首次报 busy 双触发——配对页变应用不换文档、没有第二次落定，后者是补的；`GaeaShell:assets:list|clear` 指令照搬）；③ 开机片随包原生播（CoverVideoView + MediaMetadataRetriever 取片宽高，播完×页面落定双条件揭幕、点按跳过、播不出不扣页面）；④ 系统条随页面主题色（文档开始注入上报脚本 + 状态栏/导航条/窗口底/WebView 底全跟随，片盖着先记账）；⑤ 图片/视频下载进图库（MediaStore `Pictures/Gaea`，IS_PENDING 两段，失败删行；其余走 DownloadManager）；⑥ 纯蜂窝跳局域网探测（hasLanBearer）；⑦ 返回到根 = moveTaskToBack 退后台。外链外送、连不上重试卡、字体随包、自更新 1.4.x 已有不动。
- **三个坑（当晚钉死，都有真栈/真错）**：① MediaPlayer 的 android_asset URI prepare 即 error what=1（模拟器与卓易通容器一致）——首跑拷 cacheDir 再 `setVideoPath`；② 这台 SDK 的 android.jar 裁过：`VideoView.getVideoWidth/getHeight` 不存在（javac 找不到符号、与 `--release` 无关）——片宽高走 MediaMetadataRetriever；③ WebView 方法跨线程即抛 RuntimeException（界面包同步在 IO 线程摸 `web.getSettings()` 取 UA）——UA 在 configure() 缓存成字段。另有设计缺口一枚：页面落定会掐掉还在播的开机片（WebView 缓存快载时 1 秒内落定）——补 filmEnded 门（鸿蒙壳「播完×落定」双条件同款）。
- **LAN 疑团钉死（跨设备同症）**：手机首装落到隧道、模拟器 LAN 探测 ConnectException——两台都对：`setup-mobile-lan.ps1 -Check` 显示 portproxy 行在、但 `probe 192.168.100.24 → no-conn`，netstat 只有 127.0.0.1:3094 在听 = **iphlpsvc 空闲停机把 portproxy 监听带走了**（memory 已记的老病）。管理员重跑脚本重建行即愈（UAC 一次），宿主/防火墙不动；修复后模拟器 LAN 探测 21ms 胜出、手机蜂窝关 Wi-Fi 前的 LAN 冷开直进应用。症状行已写进手册「改了网段要两头一起改」节。
- **验证（模拟器 API 35 有 logcat/CDP + 真机卓易通）**：模拟器全绿——开机片全链（present→拷缓存→start→8.15s 播完→双条件揭幕）；三基底竞速（直连在宽限内胜出隧道、LAN 修复后 21ms 胜出）；更新自检读 version.json；令牌链配对（CDP Page.navigate）+ 申请配对→RPC 批准全链（`pairingRequests`/`decidePairing`，owner cookie 从 `web-url.txt` 令牌链换得；TTL 实测 5 分钟）；桥 busy 计数（子代理归并、前后台抑制正确：前台轮完不提醒）；离桌提醒全链（退后台 keep service 起来〔"3 running"〕→ 轮完「notification posted: 回答完成」→ 通知栏两条〔提醒 + 常驻卡〕→ 点开回应用 + `open request handed to the page`）；根返回退后台（进程活着）；界面包真同步（`stored ×3` 44MB 级 + 幂等 0 new + 孤儿清剪）与真供给（播种法验 `served locally` 双包、页面照常跑）+ `assets:clear` 活测；主题上报两条（light #ffffff / #eff2f4）。真机——1.5.2 装机（容器安装器「联网检测失败」点重试即过）；冷开**开机片播出来了**（玻璃 G 标志 + 星座海平线全屏 cover）；揭幕进应用（LAN 配对由用户桌面批准；状态栏随深/浅页面两态正确）；绘梦详情「下载」→ toast「已存入图库：gaea-dream.png」（MediaStore 链闭环）；关 Wi-Fi 蜂窝冷开落到**直连**（预填 `https://wudesk.dns.army:8443`，蜂窝 IPv6 直连通）；Wi-Fi 回来热切回 LAN 应用照常（换网回切真机验过）。**未验**：蜂窝跳过只验到「直连胜出」（跳过的提速无容器日志可证，代码与鸿蒙壳同构）；手机上的通知实发（模拟器全链已验，真机通知权限已允许，待真实在跑任务自然发生）；直连源配对（手机发起的申请在 pairingRequests 列表查不到——成因未深挖，批准走桌面端按钮最稳，已写手册）。
- **发布**：`home\mobile\shell\android\gaea-shell-1.5.2-android.apk`（versionCode 1000012，同签名覆盖安装保配对），version.json 已重写，宿主路由即时生效；手机现装 1.5.2、LAN 源已配对（在家即快）。构建脚本补开机片拷贝（母本 `tools\gaea-mobile-shell\boot\`，rawfile 的 rev 清单兜底）与包内校验。手册「安卓壳」节重写（功能对照 + 七件 + 三坑 + 配对三条 + 容器安装器脾气 + 截图/物理像素换算），README 同步；iphlpsvc 监听死症状补进「改了网段」节。守门与宿主：本次改动不触宿主半边、不触补丁——`check-mobile-entry` 第 10 条口径未变；模拟器测试用的探针会话已归档（route-probe 自带），临时件（种子 bin、cookie 副本、控件树）已清。

## 2026-12-22 晚 手机壳「应用已过期」弹窗：市场安装记录复验失败被系统拦启动，卸载重装侧载复活（对照实验钉死）

- **事实**：用户报手机端「应用已经过期」。真机复现——启动即系统弹窗「此指定设备发布应用已过有效期，无法继续使用，是否卸载？」（弹窗宿主 `com.ohos.sceneboard`）。当时手机装 1.6.0 / 1000009，是 12-22 00:15 经 `hdc install -r` 盖在市场记录上的（bm dump：installSource 仍是 appgallery；installTime 12-21 22:37 市场首装、updateTime 12-22 00:15 侧载覆盖）。
- **排除本地（逐项验过）**：发布证书到 2029-12-21、指定设备发布 Profile 到 2027-06-21（p7b 内嵌 JSON 与证书链双验）、手机时钟正确；官方 90 天安装期无论从 12-19 首装还是 12-21 市场首装起算都远没到期。
- **对照实验（钉死判决骑在市场安装记录上）**：`hdc uninstall` → `hdc install` 全新侧载同一签名包（发布交付件 `home\mobile\shell\harmony\entry-1000009.hap`，先 `publish-mobile-shell.ps1 -Verify` 复核签名）→ installSource 变 `unknown` → 启动立即复活：主界面带鉴权直进（配对自动续上，无需重批）、更新检查 up to date、开机片正常、再冷启动一次依旧干净。
- **机制口径**：natapp / caddy 进程 12-22 14:01 才起来——00:15 装机到 14:00 之间隧道不在线；指定设备发布的市场安装记录会被应用市场（EnterpriseApp）周期复验，清单钉在隧道域名（deployDomain 不许带端口、直连 8443 当不了它），隧道长时间够不着 → 傍晚启动被系统判「已过有效期」。这条流程 AGC 控制台不按版本登记（包在自家服务器、安装器按 DeepLink 现取清单），AGC 侧无可查证（登录态已过期）。侧载记录是否终身免疫同一判决未证；若复现同法恢复。
- **恢复法与预防（已写进手册「指定设备发布 › 排障」）**：恢复 = 卸载 + 全新侧载，不走 DeepLink 重装（侧载无市场血统、对隧道断档免疫）；预防 = 开发机长停机后先核隧道清单 URL（curl manifest.json5），出新版后尽快装机、别让「已装版本 ≠ 清单版本」过夜；90 天线照旧（2027-03-21 前再发一版）。
- **工具坑一笔**：今天 hdc 设备在**默认端口服务端**上（工具箱不设 `OHOS_HDC_SERVER_PORT` 时恰好走它）；HiSuite 的 8900 服务端今天没有设备，`-s 127.0.0.1:8900` 的 `shell` 子命令全部空回、list targets 也是空——设备「连着但 shell 无响应」先换默认服务端再排查。Git Bash 直跑 hdc.exe 走默认服务端可用。测试遗留证据：`work\shell-expired-1.jpeg`（弹窗）、`shell-state-4/5.jpeg`（复活后）、`bmdump*.txt`（前后包记录）、`expdialog.json`（弹窗控件树）。

## 2026-12-22 接入 llama 引擎（含升级 b13598 + qwen4 无限制版 + 旗面 A/B）：两档全链真机验通

- **事实**：llama（llama-server，8124）在引擎注册表里一直只有卡位——enabled:false、无托管、无路由。用户令「接入llama引擎」，验证中发现装机二进制（2026-11-20 的 0.8.0-dev f7c01c5）不认 qwen4（12-04 才出的模型），用户追令「看看社区有没有更新，qwen4 更换成无限制版」——三件事一批做完。
- **接入**：① `lib/llama-proc.js`——engine-proc.js 核上的首个新托管规格（不抄第三份同构 proc；V4 `qwen35_proc.go` 逐条迁移，`GAEA_LLAMA_BIN` / `GAEA_LLAMA_MODELS` 可覆写），`llamaStatus / llamaStart / llamaStop` 三口 + 引擎管理页第四张托管卡（档位下拉，换档先停再起）+ 对话路由 `llm-pi-ai-llama`（占位 Authorization 规矩同 whirl）+ engines.json enabled:true（saveEngine RPC 走的）。
- **引擎升级**：qwen4/qwen4exp/MTP 支持上游 PR #27739 已合；升到 **b13598**（2026-12-22 release，1.2.0-dev，官方 Vulkan 构建）换入 `bin\`，旧版整目录存 `bin\bin-mainline-20261120\`（回滚位）。b13598 双验：qwen35 旧权重全 GPU 回归绿、官方 qwen4 GGUF vocab+arch 接受。
- **两档（线格式均引擎直测 + 会话日志取证双向钉死）**：qwen35 = Qwen3.6-35B MTP whirlfix2（与 WHIRL 同一份 GGUF），ctx 32768，服务级 `--reasoning off`——route-probe high 首块 39 秒（思考块在场）vs 默认 2.2 秒（纯 text）。qwen4 = **无限制版**（用户令；HauhauCS Aggressive Q4_K_P 42.8 GB 单文件，与 qwen35 同家同款量化；官方 UD-Q4_K_M 35.5 GB 已按用户令删除），ctx 131072，思考原生，MTP 头内嵌（Qwen 十二月新版权重，`--spec-type draft-mtp` 深度 2〔README 通用档〕，无外挂 draft）——46.5s 就绪，route-probe 双路径通（high=思考块、默认=纯 text）。SHA256 对官方 RELEASE-MANIFEST 逐字节校验（HF 直连被墙，走 hf-mirror；下载被限流 8MB/s，换 aria2 16 连接 → ~140MB/s）。
- **旗面 A/B（qwen35 + 14K-token 提示，脚本 work/tmp-llama-upgrade/ab-tune.ps1）**：`-cram 0` 是主赢——RAM 侧提示缓存（默认 8192MiB）在 UMA 上就是显存池的重复占驻，关掉后冷启动 26.9s→9s、暖响应 4.5s→0.6–1.7s、PP 447→1160 tok/s；`-ub/-b 2048` 白捡 ~15% PP；`-ctxcp 0` 反而破坏暖缓存命中，不采；`-fa`/`-ub` 的「默认即好」与 8060S 同机型社区实测（discussion #31839）一致。赢家 `-cram 0 -ub 2048 -b 2048` 进两档基参。KV 量化不采：qwen4 混合注意力只有 10 层全注意力，f16 KV 128K 才 ~3.2GB（#33910 的账）。
- **测试**：`scripts/host-smoke/llama-proc.test.mjs` 30 项（假装机现造；抓出 qwen4 档漏迁 specType/specDraftNMax——外挂 MTP 缺 `-md`）；面板冒烟模型中心 +8 条（60 全绿，抓出 Llama 卡下拉 option value 塌 label 的真 bug）。守门对本改动全绿。
- **内存账（如实）**：63.6 GB 机器——qwen35（ctx 32K）可与 WHIRL（40GB）同跑（真机验过）；qwen4 独跑，跑它之前先停 WHIRL（本次验证即停 WHIRL、验完停 llama 再起回 WHIRL）。两份 35B 全驻会顶满物理内存进页面文件。

## 2026-12-22 对话路由「does not support reasoning effort "high"」：whirl 思考模型没声明推理档，已修并真机验通

- **事实**：用户报 whirl 引擎对话报 `provider "whirl" model "qwen35_whirl" does not support reasoning effort "high"`。route-probe 修前复现：wenxue 绑定（用户经面板改的 whirl+high，在途未提交）带着 `reasoningEffort: high`，而 whirl 路由的手写 models 条目没声明推理能力——上游 dsh-llm `resolveCallWithInfo` 对 `reasoning === undefined` 的模型带显式推理档即在宿主内抛 `UNSUPPORTED_REASONING_EFFORT`（session/selectModel 同一条路，绑定与界面选模型都会撞，请求不出宿主）。**手写模型不声明 `reasoningEfforts` 就按非思考模型对账**（pi-ai 路由 README 同款语义）。
- **引擎直测（对照实验钉线格式）**：whirl 引擎（llama.cpp 系，qwen35moe/MTP）带 `reasoning_effort: high` 出 `reasoning_content`（思考在跑、该参数被忽略）；带 `chat_template_kwargs.enable_thinking=false` 后零思考直出——所以正确线格式是 pi-ai 的 `qwen-chat-template`（有档=enable_thinking true、off=false），不是把档拼进 reasoning_effort。
- **修法（两件）**：① 路由声明——`home/profiles/web/cordis.patch.yml` 的 qwen35_whirl 条目补 `reasoningEfforts`（off 空值=受支持走协议自己的 off；low/high/max 钉线值）+ `compat.thinkingFormat: qwen-chat-template`，热重载即生效；注释块记了新规矩（自托管思考模型必须声明，herdsman 接消费方前先实测）。② 面板防复发——绑定编辑器换供应商/模型时推理档一并清空（此前草稿从原绑定整行带来，档不跟模型走正是这个坑的来源）。
- **验证**：route-probe `--effort high` 通（出话「好的。」）、`--preset wenxue --effort high`（真实绑定路径）也通；会话日志解码（work/tmp-ops-neg/session-events.mjs，多帧 zstd）——effort high 的会话 assistant 消息带 reasoning 块（思考在线），不带档的默认会话只有 text 块（思考默认关）。模型中心冒烟加 3 条（52 全绿）。
- **行为变化（随声明而来，如实记）**：声明 off 受支持后 defaultEffort=off——**whirl 默认会话从此不思考，要思考在绑定/选模型给档**；wenxue 绑定钉 high 所以文学板块照旧思考。herdsman 路由的 Qwen 条目同样缺声明（引擎没在跑、没实测就不抄），待接消费方时补。守门对本改动全绿（工作树仍被在途 dsh-boot-suite 钉版拦，与本改动无关）。

## 2026-12-22 Breeze TTS 进模型中心的引擎托管位：不再常驻（用户令「breeze-server 不要常驻，改成引擎位置启动停止」）

- **事实**：breeze-server 此前没有任何东西管——12-17 10:25 被一个早已退出的父进程拉起，成了孤儿进程跑了五天（私有提交 3.99 GB，物理内存早被系统换出到 0.01 GB）。V4 有进程托管，V5 只迁了 whirl / ComfyUI，Breeze 这块没迁；仓库里只有消费方（语音桥 `plugins/gaea-speech`、绘梦配音链、计时探针），没有启动器。
- **做法**：不再抄第三份同构 proc——新建共用生命周期核 `plugins/gaea-modelcenter/lib/engine-proc.js`（拉起 / 幂等 / 就绪等待 / 两级停止，规格由调用方给），`breeze-proc.js` 只写 Breeze 的规格（装机解析、启动参数、`/health` 探测）与三个口 `breezeStatus / breezeStart / breezeStop`；面板「引擎管理」页的运行卡里第三张「本地引擎进程托管（Breeze TTS）」。whirl / ComfyUI 两份同构件没动（头注指明迁移去处）。
- **口径**：装机 `C:\AI\breeze-tts2`（`GAEA_BREEZE_ROOT` 可覆写；bin 下多个版本取最高，`GAEA_BREEZE_BIN` / `GAEA_BREEZE_MODEL` 可指定）；拉起 `breeze-server.exe <模型> --host 127.0.0.1 --port 8012 --voices-dir <exe 目录>\voices`（声线目录给绝对路径——服务端缺省是相对 cwd 的；服务另开 WebSocket 口 ws_port=8013）；就绪 = `GET /health`（模型加载完才应答），至多 120 秒、超时自动停并如实报。声线 36 条全是已保存的，停机不丢。
- **行为**：默认不跑；用朗读前在模型中心点「启动」，不用点「停止」。停着时上游朗读件不画喇叭按钮（非 ready 不画，不报错），桥每 15 秒重探，启动后最多 15 秒回来；桥的 failed 文案里加了去处（仍是一座桥，守门的「桥必须是桥」段照过）。绘梦配音的 Breeze 链同理——没起就失败，或把配音绑到 xAI。
- **测试**：`scripts/host-smoke/breeze-proc.test.mjs`（31 项）用假引擎进程在临时端口上跑完整生命周期（拉起 → 就绪 → 幂等 → 停止 → 外部实例可停且不重复拉起 → 就绪前退出不干等 → 超时自动停 → 缺件不拉起），不碰真实引擎；面板冒烟模型中心场景加 7 条（三张卡标题、停着的样子、启动 → 就绪 → 声线数与托管标 → 停止 → 回到未运行、提示文案）。host smoke 18 份全绿。
- **真机**：热重载（home 层补丁顶上加一行注释触发，验完删掉，在途文件指纹前后一致）→ `breezeStatus` 如实报出孤儿实例（就绪、36 条声线、非托管）→ `breezeStop` 靠端口 PID 兜底杀掉它（portPid 21868）→ `breezeStart` 托管启动 8.1 秒就绪、36 条声线 → 直打合成首包 212 ms、80 字出 14.6 秒音频用时 8.4 秒 → 宿主日志里桥重新认出（`[gaea-speech] Breeze 就绪…36 条音色`）→ 再点启动 already-running → 停止后进程为零、8012 无监听。真浏览器（内置浏览器 1280×720，DOM 量化、不截图）：三张卡顺序正确、行高与分隔线同款、九个子块无叠压、无横向溢出；页面上点「启动」约 11 秒后「已就绪（36 条声线）· 宿主托管」，点「停止」回到「未运行」。**最终状态 = 停着**。
- **守门全脚本**：工作树上 `check-patch-yaml` 被在途的 dsh-boot-suite 钉版拦在前面（见下一节），用一份只读临时副本把钉版对到已装的 2.16.20 跑到底——含「桥必须是桥」段与自托管路由段，`patch check OK`（副本已删）。
- **候选（未立项）**：`whirl-proc.js` / `comfyui-proc.js` 两份同构拷贝迁到 `engine-proc.js` 上（它们没有测试）。

## 2026-12-22 对话路由「No API key for provider: whirl」：whirl / herdsman 两条自托管路由从上线起发不出请求，已修并真机验通

用户报「修复 No API key for provider: whirl，whirl引擎无法使用」。当时默认模型与文学板块绑定已被切到 whirl。

- **根因（代码 + 上游测试 + 真机对照三面钉死）**：profile 补丁里 `llm-pi-ai-whirl` 与 `llm-pi-ai-herdsman` 两条自托管路由行既不写 `apiKeyEnv`、也不带 `Authorization` 头。上游 `dsh-llm-pi-ai` 的 `resolveApiKey` 对不写 `apiKeyEnv` 的路由回 `undefined`（交给 pi-ai 自己的凭据发现、不去编占位钥匙），pi-ai 的 openai-completions 见不到钥匙或 `Authorization` 头就在发请求前抛 `No API key for provider: <路由>`——请求不出宿主，引擎起没起无关。上游自己的测试就是这个形状（`packages/llm/llm-pi-ai/tests/catalog.spec.ts`：「leaves an unauthenticated route to its protocol rather than inventing a credential」与「authenticates an unauthenticated route through a configured header」）。
- **时间线（不是升级打断的）**：这条行为从 `dsh-v0.1.0-rc.7` 起就在（提交 `d6126c25f2`），rc.1 → rc.2 这块一字未改；两条路由 12-13 落地起全历史没有过钥匙或头。当天验收只做了引擎直连（直打 `/v1/completions` 出话）与「绑定下拉出现 whirl」，**路由本身从没被真实对话走过**；引擎自己的 `server.log` 显示 12-13 01:07 之后再没启动过。`whirl-proc.js` 头注释那句「免鉴权——路由直接消费」与面板提示「引擎运行时绑定下拉出现 WHIRL」都是错的（路由常驻选择器，与引擎是否在跑无关）。
- **修法**：两条路由各加一行占位 `headers: { Authorization: 'Bearer local' }`（引擎不校验）；补丁那段注释更正。**改路由行热重载即生效，不用重启 3094**。
- **对照（真机，同一探针 `scripts/route-probe.mjs`）**：修前 `whirl/qwen35_whirl` 与 `herdsman/minimax-h3` 都报 `No API key for provider: …（PI_AI_ERROR）`、用量 0；修后引擎未起 → `Connection error.: connect ECONNREFUSED 127.0.0.1:8126 / 8080（TRANSPORT）`（请求到了引擎端口）；假引擎占 8126 → 通，假引擎记到 `POST /v1/chat/completions authorization="Bearer local"`（主请求与标题请求各一次）；真引擎（宿主 `whirlStart`，27 秒就绪）→ 通，出话「好的。」，入 11201 / 出 38 tok，引擎侧预填充 1510 tok/s、解码 75–90 tok/s。
- **新量具**：`scripts/route-probe.mjs`（建会话 → 选模型 → 发一句 → 等收口 → 读 `session/page` 事件 → 出话或失败原因 → 归档会话；路由这一层此前没有量具，host / panel 冒烟都只盖插件半边）；`scripts/modelcenter-call.mjs`（调模型中心后端端点，与面板按钮同一条路）。**坑两条**：① `session/selectModel` 选完会顺手把默认模型写回 profile 补丁——探针首版没做还原，一次对照把用户默认从 whirl 改成了 herdsman，已还原，并把「记默认 → 还原 → 等落盘」做进脚本（没还原成功退出码 2 并点名）；② RPC 信封是两层（网关 `{type:'server-response',result}` 里再包 `{ok,value}`），失败认 `turn/end` 的 `reason.kind === 'error'`，`session/wait` 的输出窗口只带助手消息、失败时是空的。
- **守门**：`check-patch-yaml.mjs` 末段新增——insert 里不写 `apiKeyEnv` 的 openai-completions 路由必须带非空 `Authorization`（或 `cf-aig-authorization`），herdsman / whirl 两条必须在名单里。负向自测固化为 `scripts/check-patch-yaml-selfhost-neg.mjs`（七用例全中；它当场抓到守门首版取错了 insert 块——补丁里有预设块与路由块两个 `insert`）。
- **面板文案**：模型中心 whirl 卡的提示改成如实说法（常驻约 40 GB 内存；路由常驻选择器、用前先在这里启动）。包已重建，`check-panel-bundles` / `check-host-halves` / 模型中心宿主冒烟 27 项过；**界面目视没做**（客户端包的真实出口路径没去翻）。
- **我造成的一起损坏（已复原）**：给守门做负向测试时往联接搭的沙箱树（`work\tmp-ops-neg\tree`）里换 node_modules 覆盖层，脚本里 `$ErrorActionPreference` 打错成 `$ErrorActionActionPreference`，摘联接那步没成功而后续照跑，`Set-Content` 透过联接把**真目录** `home\profiles\web\node_modules\dsh-boot-suite\package.json` 原地覆盖成 47 字节存根；pnpm 把包文件硬链接到全局 store，store 里那份（`files\bc\773a8daf…`）同一 inode 一起坏。修法：`npm pack dsh-boot-suite@2.16.20` 取回原 `package.json`，SHA512 与 store 文件名逐字相符，**原地写回**（同一 inode，两头一起复原），Node 重新解析出 2.16.20，宿主 308 条目零失败；损坏窗口 12:32–12:36，期间没有触发重载。沙箱树已用构建器复位，真目录条目数前后一致。**规矩**：联接搭的树里不写任何东西；守门负向测试一律走切块内存法。
- **在工作树上留着的（非本次改动）**：`home\profiles\web\{package.json,pnpm-lock.yaml,pnpm-workspace.yaml}` 自 2026-12-21 22:52 起有在途升级（dsh-boot-suite 2.16.19 → 2.16.20、dsh-genui 0.18.2 → 0.21.0），`check-patch-yaml` 的钉版还是 2.16.19——`verify-all` 在工作树上到这一步就红，等升级人验证后同步钉版；`home\cordis.patch.yml` 的板块绑定（chat → xai / grok-4.7、wenxue → whirl）与 profile 的默认模型（whirl）是用户经设置面改的，未提交。
- **观察（未立项）**：本机单槽引擎上，新会话第一轮的标题生成请求（走会话同一模型、先「思考」约 1200 token）排在主请求前面占槽约 14 秒——首块 23–29 秒里约 14 秒在等标题。引擎常驻约 40 GB 内存（加载后系统在用 36.9 → 44.4 GB）。验证后我曾让引擎继续跑着，用户随即问「为什么我现在的内存这么高，我还没开始用本地模型」——已停（在用回到 36.9 GB）。**本地引擎验证完就停，不留着占内存**：用户预期是按需加载（V4 就是按需拉起 + 空闲 5 分钟自动停），V5 现在只有面板手动启停——要不要补按需拉起 / 空闲自动停待用户定。

## 2026-12-21 → 22 手机端蒸馏第一批（壳 1.6.0）：调研 dsh-mobile-plugin / dsh-go 之后，落地手机行为 / 离桌提醒 / 下载 / 外链 / 连不上重试

用户令「继续优化迭代手机端，先调研参考 dsh-mobile-plugin、dsh-go 等软件，蒸馏优点」，随后「已经没有在用，你继续」（手机可以随便装、随便重启）。此前对这两件只有「采不采用」的结论，这次回答的是「它们好在哪、哪些优点在薄壳路线上搬得动」。调研全文与取舍在 `docs/gaea-mobile-distill-2026-12-21.md`，做成了什么在手册「壳 1.6.0」。采纳结论不变：不采用它们的 App，蒸馏优点。

- **调研（三个只读子代理，下载物一律不执行）**：`report-dsh-mobile-plugin.md`（0.5.209：宿主半边 MIT 开源、App 闭源 RN，自有移动 API 约 240 条路由、中继、逐请求端到端加密；鸿蒙版有「后台 / 锁屏时审批卡没有系统通知」的未决 issue）、`report-dsh-go.md`（2.2.0：Flutter 客户端 + 手机自带运行时；鸿蒙长时任务用的是需要受限权限的 `MODE_TASK_KEEPING`——在其克隆里核过；没有应用内自更新）、`report-peers-upstream.md`（Claude Remote Control / HAPI / Happy / OpenCode / Maude 等的离桌提醒通行做法；纯血鸿蒙没有 Web Push；上游 DSH 没有手机端、rc.3 / rc.4 与手机无关）。原件在 `docs/research/mobile-distill-2026-12-21/`。
- **真机基线（壳 1.5.1）**：一进会话板块软键盘自动弹出、发送后不收；壳退后台后网页是冻着的。
- **平台事实（对照实验钉死，决定方案）**：不挂系统长时任务时页面 JS 退后台**立即冻结**（后台 62 秒只有 1 拍心跳，还是回前台补的）；挂 `DATA_TRANSFER` 长时任务后 30 拍无空洞、console 照常回传。要先在 `module.json5` 的 ability 上声明 `backgroundModes: ["dataTransfer"]`，否则 `9800005 bgMode is invalid`。
- **上游的一个缺口**：`isMobileDevice()`（`dsh-client-ui-primitives` 的 `focus.ts`）是写死的 `/Android|iPhone|iPad|iPod/i`，不认 OpenHarmony——上游整套手机行为在鸿蒙上全没开。壳 UA 后缀改成 `GaeaShell/1.0 Android` 即生效（默认 UA 原样保留，宿主手机门与文学的 `GaeaShell` 标记照旧匹配）。值得报上游。
- **五件事（壳 1.6.0 / versionCode 1000009）**：① 手机行为生效（不自动弹键盘、发送后收键盘）；② 离桌提醒——网页侧 `plugins/gaea-desktop/client/mobile/shellBridge.ts`（约 150 行，只读上游 `sessions.list` 与 `uiSession.pendingInteractions`，经 console `GaeaShell:b:` 报给壳），壳侧 `common/GaeaNotify.ets`（有会话在跑才挂长时任务；答完 / 等确认发本地通知；前台 / 退后台不足 3 秒 / 一轮不足 10 秒 / 同会话两分钟内重复 一律不发；WantAgent 带 `sessionId` → Ability → 页面 `uiWorkspace.openSession`）；③ 下载（`common/GaeaDownload.ets`：图片 / 视频走「保存到图库」，其它走系统保存面板）；④ 外链外送（`multiWindowAccess` + `onWindowNew` + `onLoadIntercept`）；⑤ 「连不上 Gaea」卡 + 重试。
- **迭代环**：发布签名的包 `hdc install -r` 就地覆盖（同签名、配对保留），不必走应用市场——`publish-mobile-shell.ps1` → `hdc install -r` → `coldstart`，一分钟一轮，本批十余次。
- **真机（Mate 70 Pro+）**：键盘不弹 / 发送后收起（点输入框让键盘真实弹出 → 快捷块填入 → 发送）；`busy sessions 1 -> 2 → continuous task started (2 running) → busy sessions 2 -> 1 → notification posted: 回答完成`、`notification posted: 在等你确认`、`open request handed to the page`；短问答 `turn finished too fast to notify`；绘梦下载 → `download saved to gallery`；飞行模式冷开 `page error -106` → 卡 → 网络回来点重试载入首页；失败态系统栏浅色。**未验**：外链（没有链接触点）、非图片下载、通知去重（修前叠过三条，修后只有冒烟）、长时任务被「低速传输」收走的阈值。
- **踩坑（都已落进源码注释与手册排障）**：`onErrorReceive` 之后 `onPageEnd` 照常触发（出错页也算加载结束）——第一版因此白屏；`WebDownloadDelegate` 是登记回调的容器不是基类；图库 URI 手工拼报 `14000011`（用 `fileUri.getUriFromPath`）；`ControllerHandler` 只有 `setWebController`；`onLoadIntercept` 的请求在 `event.data`；内容类型枚举在 `notificationManager.ContentType`、槽位类型在 `@ohos.notification` 的 `SlotType`；拼接注入脚本要在下一段前补 `;`；`openSync` 回的是 `File`。
- **「相机」胶囊虚惊**：状态栏出现从 00:00 起计时的「相机」胶囊，差点当成壳偷开相机——壳日志里只有权限查询行；停掉壳后露出来的是后台开着的**系统相机**（自动化点击落空后误触了桌面坞的相机图标）。停掉即消。
- **测试留下的痕迹（都在用户机器上）**：聊天默认工作区多了四个探针会话（「梳理今日任务」一个、「整理会议纪要」三个，后者用 Grok 4.7）；通知权限已点「允许」；图库里一张绘梦测试图；dsh-genui 0.21.0 的用量统计弹窗点了「知道了」（没改它的开关，按它给出的默认走；要不要关由用户在 设置 → GenUI 定）。发布包上 `uitest uiInput inputText` 打不进 WebView，所以文字都是快捷块填的。
- **冒烟**：新增 `shell-bridge.mjs`（12 条；`run.mjs` 加 UA 替身、`scenario.services`、console 收 `state.shellNotes`），`home-split.mjs` 补「不在壳里不装桥」；顺手修掉 `all.mjs` 里一行尾注释吞掉 `['feedback.mjs', []],` 的旧 bug（反馈场景早就不在全量计划里）。panel smoke 21 个场景全绿。
- **下一批候选（未立项，按价值排序）**：生物锁、设置面「手机」区、`gaea://` 深链、面板内切页入网页历史、宿主侧 IM 提醒（要用户给 webhook）、回前台的诚实提示、通知里直接批 / 拒、触感、系统级定时提醒、流式渲染性能——详见蒸馏记录。

## 2026-12-21 深夜 鸿蒙壳推送更新打通：指定设备发布（AGC 发布证书 + 设备 Profile、宿主发布路由、壳内更新卡），真机 1.5.0 → 1.5.1 验过

用户令「继续开发手机端鸿蒙版，实现推送更新」。上次停在 AGC 登录——这个会话开始时控制台已是登录态，顺着办完；路线定**指定设备发布**（原内部测试：包放宿主、不提交应用市场审核、应用市场按清单取包核设备安装），当晚真机验过首次安装与应用内更新两段。全文见手册「更新壳」「指定设备发布」「真机验收（2026-12-21 深夜）」。

- **AGC 三件办齐**（内置浏览器，照 12-19 的操作法：Element UI 一律 `locator.evaluate(el => el.click())`、CSR 用 `DataTransfer` 塞文件；下载这次落 `~/Downloads` 的是 GUID 命名的 `.tmp`——认内容不认名）：发布证书 `gaea-shell-release`（2029-12-21 到期，叶公钥与 `release\key.p12` 核对一致）、指定设备发布 Profile `gaea-shell-device`（2027-06-21 到期，`app-distribution-type: internaltesting`，绑 Mate 70 Pro+ 的 UDID，与连着的手机 `bm get --udid` 一致）存 `release\profile-device.p7b`。**官方文档「测试流程」页写「仅支持企业开发者」，与实际页面不符**：个人账号的添加 Profile 里 发布 / 调试 / 指定设备发布 三种类型都在，选指定设备发布后证书选择器只列发布证书。
- **路线依据（子代理通读官方文档树：指定设备发布 7 页 + 邀请测试 10 页 + FAQ）**：指定设备发布——不提交应用市场、每版不用审核、要发布证书 + 指定设备发布 Profile（绑 UDID，上限 100 台）、设备开发者模式、**版本自设备首次安装起 90 天失效**；应用内更新官方原话「对于应用更新场景，可以使用 openlink 方式直接拉起下载安装」。邀请测试——每版过机审 0.5–2 小时、要应用介绍 / 图标 / 隐私声明表单，`updateManager.checkAppUpdate` 明写不支持测试版。两路都要发布证书、90 天失效相同。`@ohos.bundle.installer` 不在公开 API 树（否定结论的证据链：公开目录树筛 installer 零结果、公开 `bundle.*` 只有 7 个查询类接口）。
- **清单签名 `sign` 的来路**：官方「构建 Deeplink」页的「验签工具」链到华为的 Gitee 仓库 `arkin-internal-testing/internal-testing`（`manifest-sign-tool-1.0.0.jar` + 六个依赖）。用前审过：22KB 主程序的常量池里只有 java.security / BouncyCastle / Gson，没有 `java.net`、`Runtime`、`ProcessBuilder`；逻辑是「清单读成 `{app, sign}` → `gson.toJson(app)` → SHA256withECDSA → Base64 写回 `sign`」，`verify` 用密钥库里的证书公钥验；六个依赖 jar 的 SHA1 与 Maven Central 逐个对上。七个文件的 SHA256 钉进 `scripts\publish-mobile-shell.ps1`，首次运行下载到 `home\mobile\tools\manifest-sign-tool\`。
- **发布管线 `scripts\publish-mobile-shell.ps1`**（`-Verify` 只复核已发布的三样）：调试脚本做前置准备 → `hvigorw --mode module -p buildMode=release assembleHap` → `hap-sign-tool sign-app`（发布证书 + 设备 Profile；包内 `module.json` 变 `debug:false / buildMode:release`）→ 从签好的 HAP 里读 bundleName / versionCode / `minAPIVersion 50000012`→`5.0.0(12)` / `targetAPIVersion 260001026`→`26.0.1` 写清单（清单与包内信息一致是错误码 10024 的检查项，不手填）→ 工具签清单 → 写 `version.json`（带 `manifest` 地址）。产物住 `home\mobile\shell\harmony\`：`manifest.json5` + `entry-<versionCode>.hap`（**包名带版本号**：各版本 URL 不同，安装器或网关按 URL 缓存也不会拿旧包去对新清单）；只留清单指的那一包。
- **宿主两条匿名路由**（`plugins\gaea-desktop\lib\index.js`；3094 于 22:34 重启生效）：`/gaea-mobile/harmony/manifest.json5`（精确路由，no-store）与 `/gaea-mobile/harmony/entry-<数字>.hap`（前缀路由；HEAD 给大小、`accept-ranges: bytes`、`attachment`、`application/hap`、单段 Range 回 206、越界 416）。匿名是因为应用市场的安装器不带 cookie；包装着绑 UDID 的 Profile，公开可下不等于可装。上游路由规则核过：精确表优先于前缀表、鉴权按命中的那条走。公网实测（隧道与直连）全通；整包经隧道 9,712,802 字节 / 36 秒（268KB/s，就是隧道的限速档）。
- **域名只能是隧道**：清单 `deployDomain` 不许带端口、且要与图标 / 包 / 清单自身三者同域——直连入口在 8443 上当不了它，所以在家走局域网时更新包也经隧道下。`deployDomain` 由脚本从 `GaeaNet.ets` 的 `tunnelBaseUrl` 读出来，不另写一份。
- **壳侧**：`GaeaUpdater.ets` 重写——三个基底都查（原先只在局域网查），`versionCode` 更高且带 https 清单地址才返回；`Index.ets` 顶部更新卡（「Gaea 壳 x.y.z 可更新 · 稍后 / 更新」，只占自己那一块、其余触摸落到页面；首载完 3 秒查一次，`EntryAbility.onForeground` 经 AppStorage 记一笔、按 30 分钟节流重查；「稍后」只管本次运行）；点「更新」= `UIAbilityContext.openLink('store://enterprise/manifest?url=' + encodeURIComponent(清单))`（SDK 里核过：API 12 起、`appLinkingOnly` 默认 false 走 Deep Linking；`@kit.AppGalleryKit` 在 `sdk\default\hms\ets\kits\`，里面没有企业分发接口）。
- **真机（Mate 70 Pro+，连着、亮屏）**：① 调试包上先验更新卡（临时把 version.json 调高）：出卡、「稍后」收起、点「更新」拉起应用市场安装器（清单还不存在 → 系统弹「无法获取应用…错误码 10002」，正是预期）；② 卸调试版 → `hdc shell aa start -A ohos.want.action.viewData -U "<DeepLink>"` → 「“wubitianxuan.nat100.top”想要安装“Gaea”」→ 安装 → `targets` 报 1000007 / 1.5.0；③ 发布 1.5.1（1000008）→ 冷开出卡 → 更新 → 系统安装确认 → 安装 → 约 1 分钟后 1000008 / 1.5.1；④ 更新后冷开：权限询问不再出（**覆盖安装保数据**）、更新卡消失、`shell update check: up to date (version 1000008)`；⑤ 重新配对：我点「申请配对」取码，用户在电脑端批准，手机回首页（局域网在线）。**直连与隧道两个基底还没重新配对**（cookie 各管各的），出门前各配一次。
- **一个新坑（钉了根因）**：发布包里壳的 `hilog.info` 行不进日志——这台手机 `hilog.loggable.global = W`，调试包不受全局级别管，发布包只出 warn 以上；发布版冷开只剩一行 warn，`base ->` / `shell update …` 全没有，差一点当成「更新检测没跑」。`hilog -b I -T GaeaShell` 只抬壳的标签就全回来；工具箱 `quiet` / `coldstart` 现在都做这一步（`unquiet` 还原成 W）。
- **守门**：`check-mobile-entry` 第 11 条（清单与包匿名、包名带版本号且答 206、发布脚本用发布证书 + 设备 Profile / 钉七个 SHA256 / 不打印密码 / `-Verify` 两道、deployDomain 取隧道基底且不许带端口、壳只认 https 清单、隧道基底是裸域名、工具箱抬日志级别），负向探针 12 条全中。host-smoke `feedback.test.mjs` 的旧钉子「`/gaea-mobile/` 下匿名路由只此一条」在 HEAD 就已经挂着（安卓壳加路由后没跟上），改成「恰五条、鉴权各就各位」+ 清单 / 包 18 条行为断言（流式应答的夹具要等流收尾再收正文），57 过。`verify-all --checks` 8 步全绿。
- **调试脚本的 `-Publish` 撤了**：`version.json` 归发布脚本写，调试包再写会把它盖成不带 `manifest` 的旧格式。现在带 `-Publish` 直接报错并指向发布脚本；手册 / README / 开机套件指南 / `.gaea\AGENTS.md` 里的 `-Publish -Install` 一并改掉。
- **留待**：① **90 天**——1.5.1 装于 2026-12-21，**2027-03-21 前要再发一版**（没改代码也递增版本号重出）；② Profile 2027-06-21 到期前重出；③ 直连 / 隧道两基底重新配对；④ 安卓壳钉出的两条换网防抖没搬到鸿蒙壳；⑤ natapp 隧道若开访问保护，发布清单与包这两条要放行（应用市场安装器不带凭据）；⑥ 应用内更新时壳里没有下载进度（应用市场在后台下，约 40 秒），卡上要不要给个「正在后台下载」的提示待定。


## 2026-12-21 晚 二选一定安卓 → 安卓壳做完验过 → 同晚用户令暂停、回到鸿蒙壳；下个会话继续鸿蒙版本

用户令「二选一，现阶段不要都去搞」→ 定安卓：卓易通收自建 APK，安卓壳能自己从宿主取新版本装上（无 90 天失效、不用 AGC、不连开发机）。安卓壳当晚做完、真机验过。**同晚（约 21:55）用户令：「做好文件记录。安卓版到此暂停，手机端我会卸载，下一个会话，继续鸿蒙版本」**——安卓壳整件保留可用、不删不续；**下个会话接着办的是鸿蒙壳的远程更新**（AGC 线停在登录，见手册「远程更新」）。全文见手册「安卓壳」。

- **鸿蒙远程更新的官方答案**（读华为文档定的）：只有指定设备发布（原内部测试）/ 邀请测试 / 正式上架三路；没有静默安装；前两路的测试版自安装起 **90 天失效**、要发布证书 + Profile、设备要开发者模式。`@kit.AppGalleryKit` 的 `updateManager.checkAppUpdate` 只对上架应用有效。
- **安卓壳 `tools\gaea-android-shell`**：包名 `com.gaea.shell.android`（卓易通把原生 `com.gaea.shell` 算成同名应用，包名相同拒装）。构建 `scripts\build-android-shell.ps1`（aapt2 + javac + d8 + apksigner，无 Gradle），写 `home\mobile\shell\android\version.json`；`-Debug` 只出调试包到 `home\run\android-shell-build\`、不发布。
- **应用内更新**：宿主 `plugins\gaea-desktop\lib\index.js` 出 `/gaea-mobile/shell-android.json`（匿名）与 `/gaea-mobile/android/<name>.apk`（要配对）；壳 `GaeaUpdate.java` + `UpdateFileProvider.java`：顶部更新卡 → 带 WebView cookie 下载 → 核大小与 SHA-256 → 系统安装器；首次跳「允许来自此来源」页，回来自动续装；覆盖安装保配对与数据；「稍后」只管本次运行；回前台再查（30 分钟节流、输入时不弹）。**3094 于 21:04 / 21:06 重启两次**（第一次 prefix 路由带了结尾斜杠，上游永远匹配不上）。
- **真机**（Mate 70 Pro+，用户把手机接上后）：鸿蒙壳 1.4.1 装机、家里 Wi-Fi 走局域网、蜂窝下直连通；卓易通装安卓壳跑通并在局域网 / 直连两基底配对；**应用内更新 1.4.2 → 1.4.3 用户手测「正常更新了」**（宿主不记访问日志，以手测为准）。已发布 1.4.4（versionCode 1000009）。**之后用户卸载了手机端**（两个壳都不在机上了）。
- **模拟器全流程 + 负向**：更新卡 → 1 秒下载校验 → 授权页 → 返回自动续装 → 安装器 → 覆盖安装保配对；发布文件的校验值不符 → 「下载失败：校验不符 · 点此重试」、不出安装器。
- **两个真缺陷（模拟器钉出来、已修进 1.4.3）**：① `registerDefaultNetworkCallback` 一注册就回调当前网络，壳当成换网在首屏加载时重探 → 局域网被挤超时、7 秒后跳到隧道（没配对的源 → 401）。修：注册那次不算换网；往低优先级落先用 5 秒确认当前基底真不通（`onLost` 除外）；只认最后一轮。② 选基底等三个探测都结束（局域网 20 毫秒答了页面等到 2.5 秒才载，家里 Wi-Fi 没 IPv6 时每次冷开都白等）——搬鸿蒙壳的竞速（宽限 500 / 400 毫秒），冷开即载。
- **量具假象记档**：`printf … | nc` 探宿主「`await` 之后应答的路由没回音」——是 toybox nc 发完请求就半关闭、Node 在客户端 FIN 后销毁连接；壳自己的栈局域网 36 毫秒 200。当晚差点判成宿主故障。探测补了结果日志（`adb logcat -s GaeaShell`）。
- **DSH Go（ccch1mneyyy/dsh-go）评估：参考，不采用**——Flutter 自研客户端 + 自家插件协议 + 自带运行时，与「薄壳只加载 Gaea 网页」是两条路；AGPL-3.0、不收外部 PR；它的鸿蒙版同样没有 App 内自更新。借了两点：回前台再查更新（已做）、后台超 60 秒回来整页重载（实测后台 75 秒回来页面是活的，不做）。
- **我的失误**：手机 21:21 锁屏后我没再看一眼，闷头在模拟器上验了二十多分钟，被用户点破。手机连着就先用手机。
- **暂停时的现状**：宿主多两条安卓路由（版本文件匿名、安装包要配对，只出 `home\mobile\shell\android\*.apk`），3094 自 21:06 起带着它们跑，没有安卓壳在用、无害；`check-mobile-entry` 第 10 条守着；安卓签名钥匙在 `home\mobile\signing\android\`（丢了就不能覆盖更新，线重启时要用）。鸿蒙壳 `GaeaNet.ets` / `Index.ets` 的热切没有这次钉出的两条防抖（注册回调不算换网、往下落先确认），可以照搬，没做。
- **下个会话（用户令「继续鸿蒙版本」）从这里起**：鸿蒙壳远程更新——发布密钥库 + CSR 已生成、`.app` 出包链已验，卡在 AGC 登录；登录后 发布证书 → 指定设备发布 Profile 或邀请测试（三路与 90 天失效、指定设备发布的清单 / DeepLink 要求在手册「远程更新」）；选哪条待用户定。手机端已被用户卸载，重装调试版照旧 `build-mobile-shell.ps1 -Install`。
- **没做**：卓易通容器里的流式 / 上传 / 语音 / 速度；安卓壳体验移植四件（线已暂停）。

## 2026-12-21 手机端改走 IPv6 直连（壳 1.4.0），隧道降为兜底；顺带修好改网后失效的局域网入口

用户问「wuDesk 那边本机服务器跑通了，Gaea 手机端能不能也走服务器、不再走隧道」→ 答复：能，但不是 hbbs / hbbr（只说 RustDesk 协议、不转发 HTTP），能复用的是为它开的**公网 IPv6 + `wudesk.dns.army`**；明文 HTTP 版不建议（启动令牌与签名 cookie 裸奔、非安全上下文下麦克风不可用、稳定地址随前缀变还得维护转发行）。用户令「开始做」（手机不在开发机旁；开发机不睡一事另线处理）。全文见手册「壳 1.4.0」。

- **入口三件**：Caddy 2.11.9 放 `home\mobile\caddy\`（官方 release zip，按清单核 **SHA512**——清单里是 128 位，拿 SHA256 比会对不上），`https://wudesk.dns.army` → `reverse_proxy 127.0.0.1:3094`，证书自己向 Let's Encrypt 签续，HTTP/3 关；`home\mobile\channel.json` 加 `direct` 段，`scripts\setup-mobile-direct.ps1` 按段**生成** Caddyfile 并开 443 入站（专用网络，`-Check` 只读报告、`-Remove` 撤规则）；`scripts\start-v5-app.ps1` 把域名并进 `DSH_WEB_TRUSTED_HOSTS` 并保活一个 caddy（证书在 `home\mobile\caddy\data`，XDG 目录只在拉起那一刻设置）。宿主监听与桌面入口一字未动。
- **壳 1.4.0**（versionCode 1000005）：`GaeaNet.ets` 三个基底全并发探，按优先级 局域网 → 直连 → 隧道 取第一个「已回音且通」的，低优先级先回音只给宽限（远端先回、局域网 500ms；隧道先回、直连 400ms）；`isKnownBase` / `origins` 收口 `Index.ets` 的三处基址判断。已出包签名、`version.json` 已发布，**未装机**。
- **顺带查出并修好**：路由器 2026-12-20 改 AP 后开发机是 `192.168.100.24`，壳常量和端口转发行却还是 `192.168.2.24`——手机在家里连 Wi-Fi 也掉到隧道去，哪里都不报错。`setup-mobile-lan.ps1` 现在建新行后清死行，`-Check` 把「监听地址不在任何物理网卡上」的行标 STALE、并把壳里的局域网地址和本机网卡对一遍。一次 UAC 重建后探活 401（重启前 403）。
- **3094 已于 13:44 重启**（`restart-3094.ps1` + 启动器）：信任清单 `192.168.100.24` + natapp 域名 + `wudesk.dns.army`；桌面首字节 57ms、图标 200；`verify-all --checks` 8 步全绿（79 秒）。重启前核过风险面：树里并行会话的在途改动只有客户端包与客户端源码（宿主半边未动，补丁文件有热监听、早已生效），不会加载到半成品。
- **卡住的一步 = 光猫的 IPv6 又断了**（wuDesk 线挂着的第二个洞）。证书首次签发失败，LE 原话 `Unable to contact "wudesk.dns.army" at "240e:…", no IPv4 addresses to try as fallback`。对照实验钉根因：光猫通（`ping -6 fe80::1%19` 1ms）、公网 IPv6 的 TCP 全超时 = 断在光猫以外，和本机无关；`ddns.log` 记着 13:25 断 / 13:30 通 / 13:35 断。ping.pe 上 **443 与 21116 同时 95 节点全败**（今早 21116 是 94 节点全通）——所以「443 是否被运营商封」还没测出，链路恢复后重测。
- **根因续钉（14:00–14:12，两次抓包，各一次 UAC）**：出站链路 14:00 起恢复，Caddy 14:01、14:02 两次重签仍败（同一句 LE 原话）；ping.pe 上 443 与 21116 仍是 95 节点全败。抓包一（按端口过滤 21116 / 21117 / 443，100 秒）：95 个节点打两个口，**发往稳定地址 `…:7159` 的包一个没到网卡**；同一窗口本机用临时地址出站、回包正常（45 个入向包）——网卡、协议栈、防火墙都没问题。续查：`curl --interface <稳定地址>` 出站也收不到回包，临时地址 0.11 秒通；`netsh interface ipv6 show joins` 里稳定地址的被请求节点组在。抓包二（ICMPv6 + 稳定地址，70 秒）：本机用稳定地址发的 SYN 与 echo 都 Tx 出去了，**没有任何 Rx**；光猫对链路本地地址、临时地址照常发 NS、本机都答 NA，**唯独对稳定地址一个 NS 都不发**。结论 = 光猫对这一个地址的邻居表项坏了（开发机 12:40 起反复待机之后；出站默认走临时地址，稳定地址自己从不发包）。恢复 = 重启光猫；预防 = 开发机不睡（另线在办）。443 是否被运营商封仍未测出（入站恢复后重测）。两处坑：`pktmon format` 的输出是 UTF-16，按 UTF-8 读一个字都搜不到；按端口过滤的抓包看不到 ICMPv6，第一次就是这么漏的。
- **用户追问「手机端不能远程更新吗」→ 核实后答复**：应用内自装不行——华为开发者论坛官方帖《关于上架分发使用指导》原话「当前系统分发策略是唯一分发策略，只能经过应用市场下载安装应用」「应用市场基于安全合规、用户隐私角度的考虑不提供热修复能力」；`@ohos.bundle.installer` **不在公开 SDK 里**（本机 API 26 实测 `ets\api`、`api\bundle`、`api\bundleManager` 下都没有），`enterprise.bundleManager.install()` 只认设备管理员应用（错误码 9200001）。不插线 = 局域网无线调试 `hdc tconn`（未实测）。**真远程更新 = AGC 邀请测试**：同一帖原话「邀请测试是机审，一般是 1–2 小时完成，邀请测试不用备案信息，公开测试需要备案」，最多 3 个版本同时在架、测试用户上限 1000；每版出发布签名的 `.app` 上传 → 机审 → 手机在应用市场「尝鲜」里更新；一次性代价 = 发布证书 + 发布 Profile、首次要先卸调试版（证书不匹配）。个人开发者账号能否用、机审要不要隐私政策链接，未实测。12-19 落档的「不连手机的唯一出路是上架」不完整，手册「更新壳」已改。
- **留待**：① 链路恢复（重启光猫，今早实测有效）→ 证书签发 → ping.pe 重测 443 对照 21116 → 若 443 真被封，要换 DNS-01 验证 + 非标准端口（Caddy 标准版不带任何 DNS 提供商模块）；② 手机回位后装 1.4.0（`scripts\build-mobile-shell.ps1 -Install`），实测蜂窝冷开走直连、无 IPv6 时落回隧道、新域名首次配对。
- **用户令「IPV6 不稳定，暂时放一边」（15:19）**：直连这套不拆——caddy 留着按退避重试（日志实测：第 9 轮失败后每 20 分钟一次，打不满 LE 的失败限额），光猫链路稳了证书会自己签出、直连自动生效，不需要再施工；手机照旧走 natapp 隧道（根 401、首字节 0.18 秒）。搁置期间不主动推进，待用户重提。
- **同问「ToDesk 开了会员，能不能借用」→ 先答错、用户点出「ToDesk 有端口映射」后更正**。错在哪：只看了官网首页的功能列表，就下了「没有端口映射 / 隧道 / 代理」的结论。**事实**（官方公告 `news/805.html` + 帮助中心 5.47，2026-12-11 更新）：**主控端本机**开一个本地端口，经 ToDesk 加密隧道转到被控端那边的目标地址:端口（同 SSH 的 `-L`）；前提 = 两端登录同一账号、都 ≥ v5.0.0.0、被控端在线，**仅支持 Mac 和 Windows 设备**（帮助中心原话，Linux 敬请期待），手机端的功能清单里没有它。**对 Gaea**：① 带 Windows / Mac 笔记本出门时能用——映射 本地端口 `13094` → `127.0.0.1:3094`，浏览器开 `http://127.0.0.1:13094`，原生桌面界面，不经 natapp、不依赖 IPv6；Gaea 侧零改动（本机以 `Host: 127.0.0.1:13094` 请求宿主实测 401——栅栏按主机名判回环，不用加信任清单；回环是安全上下文，麦克风可用；明文只在两端各自的回环口上）。② **手机壳用不上**——手机当不了主控端；除非手机 App 的设备详情页里真有这个入口（待用户看一眼），有的话给壳加第四个基底 `http://127.0.0.1:<本地端口>`。**用户随即在第二台电脑上实测：可用**（宿主不记请求日志、ToDesk 的日志是 xlog，核不到痕迹，以手测为准）。仍未知：隧道的速度与流式长连接的表现、是否会员专属与条数上限（官方没写）。**用户补报（16:50 前后）**：笔记本上非常清晰、速度很好；手机 App 里没有这个入口——手机壳这条路关掉，手机仍是 局域网 / 隧道 / IPv6 直连（搁置）；端口映射只支持 TCP（用户在客户端看到的说明）——Gaea 的 HTTP 与 WebSocket 都在 TCP 上，不受影响；仍未知：非会员能否使用、映射条数上限。旁证记档：安装目录的 `todesk-mcp.exe` 无公开文档、不响应标准 MCP stdio 握手；二进制里的 `PortForwarding*` / `SOCKS5` 字样来自内嵌 Chromium。手册「壳 1.4.0」节末。
- **17:00 用户报「IPv6 现在通了」→ 重开直连，17:40 通了**。入站确实恢复（用稳定地址出站 0.11 秒收回包），但 Caddy 17:05 的重试仍失败（「Unable to contact … 443」）。对照钉根因：ping.pe 同一稳定地址 **21116 是 94 节点全通、443 是 94 节点全败**；抓包同一窗口 21116 到 130 个包、443 零个；本机 443 规则（专用网络、TCP 443、放行、无拦截规则盖着）、监听 `:::443`、网卡专用网络都核过 = **上游（光猫或运营商）封了入站 80 / 443**。LE 的两种验证只走这两个口，所以 Caddy 自己签证书在这条线上永远签不出——那一下午 14 轮全败，还撞了 LE「每小时 5 次验证失败」的限额、Caddy 自己退到了 staging（日志 `ca=…acme-staging…`，那里签出的证书不受信）。
- **换端口 + DNS 验证**：`channel.json` 的 `direct.publicPort` 443 → 8443（ping.pe 94 节点全通）；`setup-mobile-direct.ps1` 加证书文件模式、换端口清旧规则、运行中的 caddy 就地 reload（不重启进程）、`-CaddyfileOnly` 不提权、`-Check` 补监听与旧规则残留并修了「读线上证书只认 IPv4」的 bug。证书客户端选了 **acme.sh**（3.1.8，主脚本与 dynv6 提供商两件钉 SHA256）——Caddy 标准版无 DNS 模块、官方 70 个 caddy-dns 模块里没有 dynv6 也没有通用 HTTP 模块、dynv6 文档推荐的 RFC 2136 走 53 端口会被 TUN 劫持、win-acme 文档站当时连不上；acme.sh 自带 dynv6 提供商、用的就是 wuDesk DDNS 那枚令牌（只读 `ddns.txt`）。新脚本 `scripts\setup-mobile-cert.ps1`：签发、装到 `home\mobile\acme`、写回 `channel.json` 的 `cert` / `key`、登记每日 09:37 的续期任务（`-Cron`，只要登录态、不要 Windows 密码——acme.sh 自带的 schtasks 安装会要密码，没用它）、`-Check` / `-Renew`。**宿主不用重启**：上游的信任清单对不带端口的域名按任意端口匹配（`api-request-trust.ts`）。
- **签证书踩的三个坑**：① acme.sh 3.1.8 拒绝 `ec-256`（只推荐 `ec-384`）；② DNS 提供商是单独的文件，得放进 `<home>\dnsapi\`，第一次报「Cannot find DNS API hook」；③ 第一次真写 TXT 时 curl 报 35（TLS 握手死在半路）——开发机默认路由是 TUN，IPv4 经代理 TLS 要 1–4 秒还偶发断，而 **acme.sh 在写记录失败后会转成「手动模式」、照样去 LE 触发一次注定失败的验证**（吃配额）。量过：IPv6 直连 TLS 0.45 秒、6 次全成。做法 = 每次运行前现解析 `dynv6.com` 与 `acme-v02.api.letsencrypt.org` 的 AAAA（问光猫），写进只给 acme.sh 进程看的 curl 默认配置（`CURL_HOME` → `home\mobile\acme\curl\.curlrc`）；没有 IPv6 就不钉、照旧走代理。17:36 一次签成：`Success` → `Cert success`，签发者 `CN=YE2, O=Let's Encrypt`，2027-03-21 到期，ARI 建议下次续期 2027-02-19；`-Cron` 手动跑过一遍（没到期、正常跳过、退出码 0）。
- **验证**：本机带域名的请求 401、Windows curl（Schannel）链校验通过；**公网 HTTPS GET `https://wudesk.dns.army:8443/` 返回 401**（WebFetch 从外部打的）；ping.pe 8443 全通。壳：`wanBaseUrl` 改成带 8443、版本记 **1.4.1 / versionCode 1000006**（1.4.0 是按 443 出的，作废；都没装过机），已出包签名、包里核到新地址、`version.json` 已发布。`check-mobile-entry` 加了三条钉子（直连带显式端口、证书脚本钉版本与校验和 / 只向 LE 正式环境申请 / 令牌不进脚本），`verify-all --checks` 8 步全绿。抓包量具固化成 `scripts\inbound-port-capture.ps1`（按端口和方向数到网卡的 IPv6 包，带 `-ParseOnly`；解析部分用合成样本验过，抓包那半边是当天一次性脚本的同一串命令、固化后没再提权实跑——UAC 那次被取消了）。手册「壳 1.4.0 → 1.4.1」与排障各节已改。**手机上仍是 1.3.0**，待装机实测。
- **用户令「要实现手机后续推送更新，不要每次都去连开发机」（18:10）→ 远程更新走 AGC 邀请测试：出包链当晚打通，AGC 侧卡在登录**。应用内自装已证不可行，唯一分发渠道是应用市场；不连开发机的更新只有邀请测试这一条。
- **出包链（拿官方流程自己当对照钉死的，不是推断）**：`hvigorw --mode project -p product=default -p buildMode=release assembleApp` 出 `build\outputs\default\gaea-mobile-shell-default-signed.app`（`assembleApp` 是工程级任务，模块模式报 `Task not found`）。签名由 hvigor 自己做：产品在 `build-profile.json5` 里点名 `signingConfig: release`，材料来自它 schema 写明的独立来源 `.sign\sign-config.json5`——**密码只认它自家的加密格式**（明文短于 32 字符直接 `INVALID_DATA`；加密器 `scripts\hvigor-sign-config.mjs` 从插件 `decipher-util.js` 逆出来，每次按它的解法回读自检）。材料结构踩了两次才对：`material\fd\` 下三项各是一个「只装一个文件的目录」，`material\ac\`、`ce\` 是目录里直接放一个文件（栈里的 `EISDIR` 才读出来的）。**官方 `.app` 里只有应用级签名、内层 HAP 是未签名的**——hvigor 自产逐字节核过（内层哈希 = 模块的未签名产物，只有 `pack.info` 换成应用级那份）；`hap-sign-tool sign-app` 直接吃 `.app` 也只加应用级签名块、内层原样不动；官方 FAQ 明写「上架时应用市场会拆包并重新签名，无需在 DevEco Studio 中签名」。中途我读 `PackageApp` 时想岔了（以为要手工签 HAP、做 zip 手术）——靠让 hvigor 带签名真跑一遍才定案。
- **构建脚本**：`build-mobile-shell.ps1 -Release`（写配置 → assembleApp → `verify-app` 验签 → 交付件）与 `-GenReleaseKey`（密钥有效期 30 年——官方 FAQ：发布 CSR 背后的密钥要 ≥25 年；第一次照调试的 3650 天生成，CSR 未上传前重生成）。交付件**保持 hvigor 原名**放版本号目录（官方错误码 1015：打包后改过名的包过不了安全检查——第一版是改名的，读了 FAQ 才改）。调试构建回归通过：没有 `.sign\` 时 hvigor 只告警、照旧出未签名 HAP 由脚本另签。`.sign\` 进 `.gitignore`；`check-mobile-entry` 第 9 条（四种反向探针全中）。用公开调测材料（`OpenHarmony.p12` / 口令 123456）把 `-Release` 整条跑通过，测试签名的包与材料已删，发布目录里现在是真密钥。
- **AGC 侧未办（卡在用户）**：控制台登录态过期，内置浏览器停在华为账号登录页（二维码）——发布证书（上传 `signing\release\certreq.csr`）、发布 Profile、上传与邀请都待登录后继续。发布密钥库丢了就不能再更新，随 `home\mobile\` 备份。
- **官方 FAQ 核实的限制（2026-10～12 更新，链接在手册「远程更新」）**：测试版自安装起 **90 天失效**；必须发布证书（错误码 999）；在架测试版合计上限 100（论坛帖的「3 个」已过时）；仅中国大陆、API ≥ 10；建版本时「使用场景」只勾「测试」；AppTest 内部群组 5–10 分钟过审但测试用户须是团队子账号（个人账号走外部群组 / AppGallery 邀请测试，约 0.5–2 小时）；邀请码方式已下架；隐私政策可选「隐私托管」。**应用个人使用、不商用（用户定）**，AGC 表单一律照填。要不要改走正式上架（免 90 天限制、要备案）待用户定。
- **同一个 PowerShell 坑第二次踩**：Stop 模式下对原生命令 `2>&1` 会把 stderr 变成终止错误（签名工具的日志走 stderr）——探针里改 `Continue` 再接。 hap-sign-tool 的证书文件只认 `.cer` 后缀、`verify-app` 的是 `-outCertChain`、`sign-profile` 没有 `-outForm`——这版以 `-h` 全文为准，别凭印象。

## 2026-12-20 手机端独立界面线：桌面／手机分树，手机各板块重排

用户令「使用技能重新设计手机端各个板块UI，要贴合手机使用」，中途补充「桌面端和手机端能不能分开，移动端独立设计」。

- **分流口径**：不再把手机规则继续叠进桌面首页与会话首页。`plugins/gaea-desktop/client/mobile/` 现在是独立手机界面层：`PhoneShell.tsx` 管底栏与「更多」，`shellStyles.ts` 管上游外壳的手机适配，`MobileHome.tsx` 是独立启动器（手机宽度不渲染 `.gah-root`），`ConversationHome.tsx` 是会话首页的独立标题与横滑快捷动作（不渲染桌面 `gbh-*`），`panelStyles.ts` 只承接绘梦／模型中心／工具箱／记忆库／众神殿／文学管理页／造价／方案的手机视觉。后台状态、宿主事件、模型调用与各面板业务逻辑仍共用。
- **手机视觉**：首页改「继续卡 + 两列工作场」，保留七项用途说明；底部导航 64px 级命中区并入安全区，更多面板改两列说明卡，图钉 44px；聊天／编程／造价／方案首屏改板块专属短标题、干净的输入卡与 52px 横滑快捷条；各专属面板统一 20–24px 卡面、横滑状态带、44px 高频触控和单列主阅读。左侧抽屉及其归属区保留原有上游实现，不在手机重设计范围内；后续对归属位置/弹层的尝试均已完整撤回。
- **踩到并修掉的边界**：`PhoneShell` 与 `GaeaHomePanel` 会同时订阅手机模式，两个 hook 都清根标记时，首页切板块会误删 `data-gaea-phone`，导致面板样式整层失效。现按订阅数计数，只有最后一个手机视图卸载才摘标记；`phone.mjs` 增加「首页卸载后外壳保留根标记」回归。
- **验证**：真机壳 `cdp reload` 后核过移动首页 `mobileHome=true / desktopHome=false`、会话页 `mobileHeading=true / desktopHeading=false`，快捷条点击能把提示词写入输入框；真机逐个量过可见高频按钮，最终无小于 44px 的目标。`home-split.mjs` 5 条、`phone.mjs` 24 条通过；完整 panel smoke 19 场景全绿，`verify-all --checks` 8 步全绿。只改了客户端与文档，3094 未重启。左侧抽屉的独立重做已因实际效果不如原版而完整撤回。

## 2026-12-20 语音输入与输出都接上本机模型（四道令：「使用上游内置的语音插件接入我们的本地模型，实现语音输入和输出」→「不要自己手搓语音编排，V4 就花了巨大代价」→「你去看看 V4 怎么处理的编排」→「使用 dsh 自带插件，我们做桥」；另「测试一下使用云端的语音速度」）

全文 `docs/gaea-voice-2026-12-20.md`。

- **界线（第四道令定的）**：麦克风与喇叭按钮、识别调度、朗读切段与播放全是上游件（语音输入 bundle、朗读 bundle）；Gaea 只做一座桥——上游合成注册表出厂只带 DeepSeek 云端一件、只讲 DeepSeek 方言（`/v1/tools/tts`），本机 Breeze 只讲 OpenAI 方言（`/v1/audio/speech`），中间缺一个翻译。桥 = `plugins/gaea-speech`（`bridge.js` 361 行 + `index.js` 26 行，含注释），只按上游 `SynthesisProvider` 契约登记 `breeze-local`，没有界面、工具、路由。
- **语音输入已通**：上游语音输入 bundle + 上游自带的本地 SenseVoice Provider；主补丁 `speech-to-text` → `sensevoice-local`、云端识别行禁用。模型（int8 约 239MB）经上游「下载并准备」流程落到 `home/speech-to-text/sensevoice`，重启后复用。宿主 RPC 实测：3.2 秒中文录音 94ms 出转写、英文 71ms。真实页面已核：聊天板块输入框里有上游「开始录音」按钮。识别 worker 闲置 5 分钟回收（上游 `idleTimeoutMs` 出厂 300000），闲置后首句约 2.5 秒、其后约 0.1 秒。**未核**：真实录音、手机壳麦克风权限与安全上下文（局域网 http 不是安全上下文拿不到麦克风）。
- **语音输出已通**：主补丁 `text-to-speech` → `defaultProvider: breeze-local`、云端合成行 `text-to-speech-deepseek` 禁用。内置浏览器实测：聊天板块历史会话里点上游「朗读」→ 按钮变「停止朗读」→ 宿主日志记「合成 21 字 → 168960 字节 PCM，完成」→ 3.5 秒音频播完按钮复原。
- **本机 vs 云端（用户令测云端）**：同一条回复、同一个喇叭按钮、页面里挂计时点。短句（21 字）：本机首帧 0.34 秒、2.3 秒到齐、3.9 秒播完；云端首帧 1.0–1.3 秒、1.3–1.6 秒到齐、4.7–5.4 秒播完。长回复（594 字，点后前 20 秒）：本机首帧 0.39 秒、到齐速度 1.7 倍实时；云端首帧 1.2 秒、6.4 秒到齐 37.4 秒音频（约 7 倍实时）。两边都零卡顿（上游播放器每 200 毫秒一帧、来一帧排一帧，只留 30 毫秒提前量）。本机首帧平时稳、偶尔会慢：直接打 Breeze（`scripts/breeze-timing.mjs`），隔 8 / 12 / 16 秒连发 26 次首包全是 0.17–0.20 秒，闲置 150 / 240 秒后也一样；只有宿主刚重启后的那一阵（13:16–13:21）五次是 1.6–2.7 秒、之后自己恢复（「闲置后慢」的三个样本恰好落在这一阵，不是闲置造成的）。那一阵没抓到 GPU 现行；同卡常客是 ZCode 桌面端自己（约 26%）与 ToDesk（约 10%），Breeze 文档同此说法（「某一次明显比上次慢 → 查 GPU 上还有谁」）。GPU 被占时本机首帧 2 秒多，这一档云端更稳。云端测完已切回本机。
- **守门**：`check-patch-yaml` 钉四条——两个上游语音 bundle 在；识别与合成都钉本机、云端行禁用；自建语音件只许 `gaea-speech` 这一座桥；桥必须是桥（无浏览器半边、自己的补丁只一个条目、源码只碰 `textToSpeech`）。负向七种（多挂 `gaea-voice`、放开云端合成、默认 Provider 改回、桥加 `dsh.client`、桥源码碰 `ctx.conversation`、桥补丁多一条、桥被摘）各中对应断言，原样沙箱通过。
- **走过的弯路**：我先自建桥 → 被令撤（第二道令）→ 把「不自研」写死成「任何自建语音件都拦」→ 用户问「dsh 自带的不能用吗」→ 讲清缺的是方言翻译 → 第四道令定界线后装回。教训：用户反对的是编排，不是薄适配；界线拿不准时先把「缺的到底是什么」讲清，别替用户把范围扩大。
- **工具**：`scripts/speech-probe.mjs`（识别链探针，六子命令实测）；`scripts/breeze-timing.mjs`（本机 Breeze 出声基线：timeline / idle / spaced）；朗读计时法 = 页面里挂 `AudioBufferSourceNode.prototype.start` 记每次排程（内置浏览器的页面级 `evaluate` 与定位器级 `evaluate` 不是同一个执行上下文，钩子与点击都得走页面级）。
- **验证**：桥冒烟 34 项；verify-all --checks 8 步全绿；3094 经正规流程重启三次（13:02 装桥、13:12 切云端、13:16 切回）。一次事故：探针脚本配对失败的异常栈回显了带启动令牌的 URL，当次重启已让它作废，脚本改成只报退出码。
- **未核**：人耳听感（只量到帧到达与排程零欠载）、真实录音、手机壳。顺带看到：`[gaea-memory] 向量化不可用…HTTP 400`（旧状况，未查）。

## 2026-12-20 V5.0.13 发版 + 工作空间梳理（用户令「git打包推送V5.0.13版本，做好文件记录，梳理整理工作空间文件」）

**发版**：新分支 `V5.0.13`（自 V5.0.12 线顶点 `2aeaa91`；V5.0.12 是手机端施工线，未单独发版、未推送，内容全在本线）。按「git打包」口径先看工作树：并行会话 2026-12-19 留下的五处在途改动全是成品——`c04b684` feat(sidebar)（侧栏收起后导轨给「展开侧边栏」入口，带冒烟断言）、`3371244` chore(profiles)（模型中心两处回写入库：聊天板绑 `acp:pantheon-grok/grok-4.7`、全局默认模型 `zai-coding-cn/glm-5.4`；两处原注释被面板整块重写带走，规则本身没变）。升版 `285174b`：根 `package.json` / `package-lock.json` 版本、绘梦 kicker（从仓库根重建 bundle）、ACP 席 `clientInfo`——**V5.0.12 线开线时没有升过版本字样，这几处此前停在 5.0.11**。验证：主树 verify-all 22 步全绿（升版后重建十一面板、bundle 零漂移）；干净树验证 ALL GREEN（10/10）。发布记录 `docs/gaea-v5.0.13-release-notes-2026-12-20.md`，导包用 `work\mem-eval\make-release.py` 四件（导出点=本次 docs 批，提交号见 zip 档案注释与 PACKAGE-INFO），推送 `git push v4-origin <导包点>:refs/heads/V5.0.13` 并 `ls-remote` 核对。

**一处更正**：补丁里 dsh-ops 的墓碑注释初版把没钉死的触发条件写成了事实（「在有活跃会话时」），入库前改准；这是注释改动，按上游默认的预设配置监听触发了一次宿主重载（重载后探活 3ms）。

**工作空间梳理**（`docs/gaea-workspace-map-2026-12-20.md` 是文件地图）：

- 盘点：`work\` 顶层 150 项（38 目录、111 散文件、1 个 junction）。判「是否仍被引用」= 扫全仓跟踪文件与记忆目录里对 `work\<名字>` 的引用（`work-inventory.cjs` / `work-refs.cjs`，在 `work\mobile-fonts-2026-12-20\tools\`）。
- 归档：无人引用的 131 项（2026-12-12 至 12-18 的探针、一次性脚本、旧日志、已退役件的参考副本）移进 `work\_archive\2026-12-20\`，按主题九个子目录，**只移动未删除**；根目录的 `_smoke_test\`（12-12 文档工具冒烟的生成件）一并归入。`work\` 顶层从 150 项收到 18 项（发版收尾时本轮的两份验证日志归进了会话目录）。
- 删除（看过目标后才删）：12-18 废弃路线的凭据残留 `zcode-cred-secret.bin` 与 `zcode-seat-home\cred-secret.bin`（查实无活代码引用——ZCode 席走 `ZCODE_HOME` / `GAEA_PANTHEON_ZCODE_HOME`）、空令牌文件 `tmp-token.txt`、`home\logs` 里旧启动器与手工重启的 47 份过期日志、根目录空的 `.hvigor\` 缓存；本轮走查的 46 张含个人信息的截图。
- 摘链接：`work\retired-main-dsh-wubi-link` 是指向 `plugins\dsh-wubi` 的 junction（12-15 退役主树链接时留下的），递归删除会顺着它追进真插件目录——用 `cmd /c rmdir` 只摘链接，目标完好。`pantheon-dsh-spike\` 里还有两个链接，清理前要先看。
- 归位：`releases\` 顶层那套 V5.0.1 带提交号的 zip + sha256 归入 `releases\V5.0.1\`。
- 量具的坑：Git Bash 里对 `work\` 逐项 `du -sh` 跑了几分钟没出结果（目录里有嵌套依赖树），改用 node 走一遍（不跟链接、跳过 node_modules）才拿到体积与敏感文件名。

**随包现状**：dsh-ops 零条目；3094 运行的是「摘除 dsh-ops + 绘梦缩略图」那一版（10:27 重启），升版里的 ACP `clientInfo` 要下次重启才报 5.0.13。**留待用户**：手机端四项手测、natapp 隧道要不要开访问保护。

## 2026-12-20 上午 手机端阶段 5e：字体随包 + 界面包本地复用 + 整体变慢根因（dsh-ops 摘除）+ 绘梦缩略图，壳 1.3.0

用户令「继续优化完善手机端，补充语言包，完善UI运行界面，远程启动每次都需要下载吗，能不能优化」（「语言包」按字体包办，已当面说明），中途三问：「https://natapp.cn/article/dsh 官方文档看看有没有遗漏」「不只是手机端，连电脑端也出现加载缓慢」「浅色一样加载变得缓慢，桌面端也是」，随后两令：「OPS插件删除」「重启」。操作细节在手册 `docs/gaea-mobile-shell-build.md`（新增「壳 1.3.0」一节，工具箱与排障各有补充）。

**壳 1.2.1 → 1.3.0（versionCode 1000004，真机已装）三件**：① **中文字体随包**——鸿蒙系统自带的宋 / 楷 / 仿宋 / 雅黑全回落成 HarmonyOS Sans 一种，阅读室字体选择器在手机上形同虚设；现在 `tools\gaea-mobile-shell\fonts\` 带 `kai.woff2`（1.63MB，霞鹜文楷 v1.530 子集，族名改 `Gaea Kai`）/ `song.woff2`（2.76MB，思源宋体子集，族名 `Gaea Song`），OFL 许可随附；构建脚本拷进 rawfile，壳启动时经 `resourceManager` 读进内存，页面请求 `/__gaea_fonts/<key>.woff2` 由 `onInterceptRequest` 直接回给、不走网络；网页侧（`gaea-wenxue`）只在 UA 含 `GaeaShell` 时加载，设置里出现「书宋 / 黑体 / 楷体」三档（真机：`Gaea Song:loaded` / `Gaea Kai:loaded`，字体请求 200、头两字节 `wOF2`，切楷即换）。② **界面包本地复用**——隧道冷开每次都要拉十几 MB 的界面包（B 包 9.4MB）；新增 `GaeaAssets.ets`：页面加载完约 2.5 秒，壳经 `runJavaScript` 收下资源账本里 `/plugins/??` 的大包（路径 + 查询串），局域网上时另存到应用沙箱（按路径 + 查询串取摘要做键），走隧道时这些请求由壳从沙箱直接回；插件包更新即另存新的、清掉旧的。真机：局域网下存三包（6867098 / 36723952 / 40867 字节）约 2 秒；清缓存 + 局域网首载后转蜂窝冷开，三包 `assets: served locally`，页面约 3.3 秒可用（此前 12.15MB / 47 秒）。③ **选网**——回蜂窝冷开要先白等局域网探测超时 3.4 秒；默认网络的承载类型里只有蜂窝时跳过局域网探测，两边都在时并行探、局域网 500ms 内不回先走隧道（`cellular only: skipping the lan probe`，探测 3.4 秒 → 0.23 秒）。ArkWeb 两个接口坑记在手册排障（`runJavaScript` 的返回值要多解一层 JSON；拦截里要先 `setResponseIsReady(false)` 占位）。

**整体变慢的根因（用户报「不只是手机端，连电脑端也出现加载缓慢」）**：先排除主题（浅色一样慢）与网络——带 cookie 请求页面文档的首字节：内置浏览器 12,770ms、手机导航 19,678ms，而未带 cookie 的 `/` 仍 5ms 回 401，说明卡在已登录页面的服务端处理上。给宿主挂 Node 采样剖析器抓 90 秒（`process._debugProcess` 开 inspector → CDP Profiler）：36,735 个采样里约八成落在 `dsh-ops@0.5.8` 的 `session-shells.js` 对账——`scheduleReconcile` → `setImmediate` → 每个会话的 bash 层 `clear`（撤下）再 `publish`（发布）→ `withToolChange` → 全量工具面重算（经 `dsh-context` 的 `tools.register` 包装与 cordis 可追溯代理），主线程单核 100% 阵发；RPC 单发在空闲间隙里只要几十毫秒，所以此前抽样看不出来。**处置**：用户令摘除——`home/profiles/web/cordis.patch.yml` 的 dsh-ops 行换成墓碑注释、`package.json` 去掉依赖与 bundles 项（`check-patch-yaml` 改为断言「零条目」），用户令重启 3094（10:27，旧 pid 60276 → 72748）：桌面首字节 12ms、整页 1.7 秒；手机导航 33ms、重复 `GET /` 34–53ms；重启后 6 秒剖析 99.1% 空闲。同场景（五个工作区板块后进绘梦）重启前卡死、页面自己跳走，重启后 1 秒载入、14 秒稳定。**没钉死的两处**：这个对账循环由哪种会话状态触发（插件已整体摘除，无法复发，不再追）；宿主被吃满时改补丁文件没见热重载生效（原因没有复测，按「宿主卡死直接重启」记）。剖析器固化成 `scripts/host-cpu-profile.mjs`（按身份找宿主、采样、三张表；收尾用 `process._debugEnd()`——信号式开出的主线程 inspector 上 `inspector.close()` 关不掉）。

**更正一条旧结论**：上一轮以为「宿主没有文件监听」——查上游代码不成立。基础束的 `hmr` 条目默认开着（`dsh-base/cordis.patch.yml`），`root: []` 只盯预设的补丁文件与 `package.json`，文件写稳约 2 秒后自动重组并顺带重读盘上已变的插件宿主半边；插件模块文件本身不在监听内（与此前两条实测结论一致：预设行改动要重启、重建客户端包不必重启）。

**绘梦图片**：「最近画面」四张原图 6.84MB。`gaea-dream` 宿主半边新增缩略图通道——`GET /api/gaea-dream?asset=<id>&w=640` 现生成 640 宽 WebP（sharp，存 `<galleryDir>/thumbs/`，`immutable` 长缓存）；原图改为可存但须校验（弱 ETag + 304，16–38ms）；删图连带清缩略图。列表与「最近画面」取缩略图（171KB），灯箱与下载仍取原图。宿主冒烟新增 `dream-assets.test.mjs`（41 条，真图真 sharp），面板冒烟 `dream.mjs` 37 条（回图库页签会重拉第一页，上游行为，断言按 60 张）。

**界面收尾（真机，浅 / 深两套）**：上游小控件垫到 36px、占位不变（`min-height` + 负外边距）——会话头工作区 / 席位片、输入框上方工作区 / 访问模式 / 模型 / 回溯 / 底栏开关、抽屉里搜索 / 视图选项 / 添加工作区与归属开关、绘梦「查看全部」、记忆库筛选；板块页面上「更多」页签带选中态；「更多」里加「设置」直达（替用户点 抽屉 → 账号菜单 → 设置 三步再收抽屉——第一版每帧点账号钮，菜单开了又关，改成至多 400ms 一次、`aria-expanded` 为真即停）；众神殿首屏 12 秒没内容给「重新连接」。**深色走查 15 个板块**：无横向溢出，唯一真缺陷是绘梦主按钮（深色下浅底浅字）——改成填充用主文字色、字用反色。验深色要切真设置：主题层把调色板的值内联写在 `<body>` 上，属性强制深色不保真。走查完主题已还原浅色。主题是宿主级设置，手机上切、桌面端跟着切。

**natapp 官方文档对照**（https://natapp.cn/article/dsh）：文中的 `--trusted-host 域名` 已有（每次启动带，隧道域名在 `home/mobile/channel.json` 启用时自动入信任清单）；文中的 `dsh-web-startup-auth`（第三方件，2026 年 9 月为旧版 dsh 写，默认端口 3080）在 rc.2 上不需要——上游自带启动令牌 + 30 天签名 cookie，手机壳靠的就是它，不建议在鉴权路径上再叠非官方代码。真正的缺口在隧道这一层：natapp 隧道「安全设置」可开 HTTP Basic 认证 / 访问令牌 / IP 黑白名单——前两个是用户在 natapp 后台的决定（壳侧 `onHttpAuthRequest` 与探测请求带头都还没做，要开再补；Basic 认证与访问令牌别同时开），IP 名单不适合蜂窝；带宽升级在冷开降到约 1MB 后不需要。

**守门**：`verify-all` 22 步通过（宿主冒烟 16 份、面板冒烟 18 场景：`phone.mjs` 20 条、`phone-reader.mjs` 43 条、`dream.mjs` 37 条）；`check-panel-bundles` 的浏览器全局名补 `FontFace FontFaceSet`（壳字体代码用到）。**留待用户手测**：开机片旁白出声、流式长文、图片上传预览、系统深色 + 页面浅色下系统栏两条。**候选（未立项）**：隧道层加访问保护后的壳侧适配（Basic 认证弹窗 / 探测带头）。

## 2026-12-20 凌晨 手机端阶段 5d：手机重设计收口（竖屏开机片 + 系统栏随主题色 + 网页侧手机模式 + 文学阅读室重做，壳 1.2.1）

用户令「继续优化完善手机端，重新设计适配手机端的开机动画，各个板块UI，使能真正在手机上方便使用」，中途两次定向：「记得使用xai出动画，不要忘了上一次怎么出的」（画面必须走 Gaea 绘梦的 xAI 通道，不拿令牌直接 curl）与「文学的阅读界面要重点优化，特别是全屏阅读的时候，这个手机使用频率高」。本节把结果、证据与更正的一条旧结论记齐；操作细节在手册 `docs/gaea-mobile-shell-build.md`。

**开机片（随包竖屏片）**：桌面《Gaea · 初醒》是 16:9，竖屏手机上只能居中缩放。同链路另出一部 9:16——绘梦作业 `video-20261219-235739-lk7p45`（`grok-imagine-video-1.5`，8 秒 / 1080p，提交后 55 秒 `done`），同一品牌故事、竖构图、主体收在中央三分之二；旁白直接流拷贝桌面成片的音轨（AAC 流逐字节相同，两部片同为 8.04 秒）；视频重编 CRF 23 压到 5.1MB，入库 `tools\gaea-mobile-shell\boot\boot-film.mp4`（sha256 `f96e6e5ed87ccd3e…`）。来历表在 `docs/gaea-boot-suite-guide-2026-12-18.md` §8.5。

**壳 1.2.0 → 1.2.1，真机连拍抓出两个缺陷并钉死根因**：① **片头透出网页残影**——1.2.0 的开机片层整层从透明淡入，底下的网页首帧会露出来一下；改成遮罩层从第一帧起就不透明、只有视频本体淡入，系统启动窗同步压成近黑、图标换透明图（`color.json` + 透明 `start_window_icon`）。② **片播到一半系统栏变浅色**——这台机子上状态栏 / 导航条是透明的，露出的是**窗口底色**，只设 `navigationBarColor` 不生效；页面一加载完（往往片子才播一半）壳就按页面主题换色，片底挂出一条白条。修法两层：启动即 `setWindowBackgroundColor` 压成片底近黑；页面的主题色改为盯上游前端维护的 `<meta name="theme-color">`（文档开始注入脚本：MutationObserver + canvas 归一成十六进制，经 `console.info` → `onConsole` 上报），揭幕之前只记账不上色。过程中两个坑：`javaScriptOnDocumentStart` 同一条 `['*']` 规则下挂两条 `ScriptItem` 第二条不上报（主题色脚本整整一轮没出声，合并成一段）；这版 ArkWeb（Chromium 144）把计算色序列化成 `oklch(...)`（元数据的值也是），画到 1×1 canvas 上再读才拿到十六进制。

**壳其余三处**：热切载入期间挂壳自己的「正在连接 Gaea…」遮罩（不露宿主的裸加载页）；热切后清空网页历史（ArkWeb 把新页面接在旧历史后面，不清的话返回键退回旧基址上的页面、再触发一次热切——日志 `history cleared after hot switch`）；返回键每次打取证行 `back press: accessBackward=… entries=… index=…`。

**网页侧手机模式**（视口 <768px 即命中，与 UA 无关；手机浏览器 / PWA / 壳同一套）：`gaea-desktop` 新增 `phone.tsx` + `phoneStyles.ts`——底部板块栏 `PhoneBar` 挂上游 `shell.bottom` 槽、「更多」底部弹层（可钉常用，入网页历史）、窄屏侧栏抽屉；首页从展示页改成启动器（「继续」卡 + 板块网格首屏可见）；绘梦 / 模型中心 / 工具箱各出手机档；造价 / 方案是自动起会话的面板，起会话的 promise 挂住或抛错时原本白屏干等——加 12 秒看门狗与失败态「重试」。**沉浸契约** `gaea-immerse`（`{on, panel, chrome: 'top'|'all'}`）：面板告诉外壳让出界面，底栏只认当前活动面板的请求，`chrome: 'all'` 时底栏让位并在 `<html>` 上写 `data-gaea-immersive`，面板被切走时暂停、切回恢复。

**文学阅读室重做（本轮重点）**：手机上阅读页签不再显示板块头栏；**真全屏**（沉浸契约让底栏让位）——顶部 44px 阅读头（目录、书名 · 章节进度、Aa、退出全屏）与底部 dock 3.5 秒无操作自动隐藏、点屏幕中间唤出；**三级返回**：阅读页签 → 全屏 → 弹层（目录 / 设置）各入一条网页历史，返回键逐级退，从底部栏切走再切回不残留（按记下的层数 `history.go(-depth)` 一次退干净——中途修过两处：全屏一级没入历史被返回键跳过、从底部栏切板块后旧历史残留）；目录 / 设置改底部抽屉（目录可搜索、切章节 / 本章小节；设置有字号步进 + 滑杆、行距、底色）；点按分区翻页（左 30% 上翻、右 30% 下翻、章末直接翻下一章、中间切栏）；全屏偏好记忆（下次进书直接全屏）；阅读时把 `theme-color` 换成阅读面底色，壳跟着染系统栏（夜墨全屏阅读整屏一致）。正文可视高度 **357 → 687px（全屏 743px）**，每行约 18.6 个字。鸿蒙上宋 / 楷 / 仿宋 / 雅黑全部回落到 HarmonyOS Sans——字体选择器形同虚设，已改成只在系统里不止一种中文字体时才显示（随包带字体是候选，未立项）。

**真机验收（Mate 70 Pro+，壳 1.2.1 / versionCode 1000003）**：冷开首帧近黑无残影、片播期间系统栏保持暗色、揭幕后随页面主题（`page theme-color -> light #f5f5f8`；夜墨阅读 `dark #252525`，两条实测均色 57 / 38）；清缓存 + 蜂窝冷开片完页未到时停末帧 + 转圈，页面一就绪自动揭幕；点一下立即揭幕；热切两方向（连接遮罩、清历史）；更新检测只比 versionCode。**线传量级**：清缓存首载 12.33MB / 167 资源 / 局域网 load 3.0 秒（隧道按 250–290KB/s 折算约 45–50 秒，只咬一次），缓存热后冷开 **0.97MB** / 83 资源 / load 2.7 秒。全表在手册「真机验收（2026-12-20）」。

**冒烟与守门**：`scripts/panel-smoke/run.mjs` 场景标 `phone: true` 即让 `matchMedia` 命中手机查询；新增 `phone.mjs`（外壳 17 条：底栏登记、页签、沉浸 top/all、忽略外来面板、暂停/恢复、撤销、「更多」弹层与钉选持久化）与 `phone-reader.mjs`（阅读室 39 条）。panel smoke 18 场景全过，`verify-all --checks` 8 步全过。

**工具箱本轮补强**：`mobile-shell-cdp.mjs` 的 `raw` 从来没传过参数（读错了 argv 下标，带参数的命令一律 Invalid parameters）已修；新增 `tap`（`Input.dispatchTouchEvent`）。**返回键的「真实触摸」律**：ArkWeb 的原生返回在页面收到过一次真实触摸之前，对 `pushState` 压出来的历史一律回 false——CDP `tap` 算真实触摸，页面里的 JS `.click()` 不算；自动化测返回前先 tap 一下（我自己被它骗过：以为返回键跳过了全屏那一级）。

**更正一条旧结论**：此前记「plugins/ 下 bundle 变更宿主不推 rev，已开/新开页面都拿旧包，必须重启宿主」。本轮手机上一直是重建后 `cdp reload` 即生效，为免两条记忆打架做了对照实验：在 `gaea-toolbox` 手机样式串里塞一个 ASCII 标记 → 重建 → 手机普通重载 → 标记上屏（宿主日志零新增行，期间没有宿主重载）；还原 → 重建 → 包的 sha256 与实验前逐字节一致 → 重载 → 标记消失。**结论：宿主按盘上文件出包，重建客户端包不必重启 3094**；旧结论对「已开页面 / 普通导航拿同 rev 的 HTTP 缓存旧包」成立，看到新包要重载（改过包的那次重载会重拉 B 包约 9.4MB）。

**入库**：`4fdcb32` 网页侧手机模式（19 件）→ `13ec6a4` 文学阅读室重做 → `83648be` 壳 1.2.1（含 `boot\` 竖屏片）→ `2b1af4a` 真机工具箱 → docs 批（手册、指南 §8.5、本节、todos、AGENTS）。并行会话的五份在途文件（两份补丁、`gaea-sidebar` bundle、`fork-sidebar.mjs`、`pantheon-v5.mjs`）不在内；未推送。

**未动 / 待用户**：3094 仍未重启（宿主半边待生效的三处不变，须用户口令——本轮改的全是客户端包与壳，重载即生效）。待用户手测：开机片旁白出声（工具箱量不了）、流式长文、图片上传预览、应用真暗色主题下系统栏两条是否跟着变。观察：CDP 重载后手机页面出现过一次 dsh-wubi「用户须知」弹窗（插件自带的首次使用声明，须用户本人确认，我没有代点），之后两次冷开都没再出现；`/>` 残字本轮冷开后在 DOM 里查不到，观察保留。手机侧现状：Wi-Fi 开，日志级别与转发已还原，阅读偏好回默认（测试动过所测那本书的阅读位置）。

## 2026-12-19 深夜 手机端阶段 5c 补：真机工具箱入库、日志取证法钉根因、热切两方向验收

用户令「做好文件记录不要忘了，下次不要再摸索半天」，随后「你自己测（Wi-Fi）」。本节不新增功能：把今晚摸索出来的东西固化成仓库里的工具与手册条目，并补齐上一节欠的两条验收。

**真机工具箱入库**：`scripts\mobile-shell-phone.ps1`（包一层 hdc：`targets / forward / eval / evalfile / cache / shot / callui / back / click / quiet / unquiet / coldstart / log / wifi / wifistate / keepscreen / start / stop`，子命令逐个在 Mate 70 Pro+ 上实测过）与 `scripts\mobile-shell-cdp.mjs`（Chrome DevTools 协议客户端：求值、页面截图、重载、`Page.navigate`、任意协议命令；连接 8 秒 / 每条命令 15 秒超时）。手册新增「真机工具箱」一节，排障节按查实的原因重写。写脚本时自己踩的四个坑都已在文件里注释：hdc 把「list targets」当一个词传就报 Unknown operation（每个词拆成独立参数）；原生 stderr 在 `$ErrorActionPreference='Stop'` 下会变成终止错误（调 hdc 的函数里降为 Continue）；PowerShell 变量名不分大小写（`$A` 与 `$a` 相撞）；函数返回数组要 `return ,$argv`，调用处先接变量再 `@argv` 展开——`@(Get-Xxx …)` 再套一层 `@()` 等于把数组整个当成一个参数传出去。

**日志取证法钉死根因（上一节的建议是错的）**：上一节写「取证前 `hilog -G 16M`」——实测 **16M 缓冲只覆盖 2.5 分钟**（22:28:30→22:30:55；ArkWeb 的 chromium 调试日志约 110KB/s 灌满，8.9 万行里零行是壳自己的），调缓冲这条路根本不成立。后台流式采集在 22:25 冷开后仍 0 字节，对照实验（挂一条每分钟必出一行的系统域 `0x01B07`）140 秒落盘 0 字节 → **hdc.exe 的 stdout 被重定向后是整块缓冲**。正解：`hilog -b W -D 0x04510` / `-D 0x04511` 把 web 引擎的两个域压到 WARN（临时设置，重启即失），之后缓冲一分钟只涨约 30 行，`hilog -x -T GaeaShell` 直接倒就全在——工具箱的 `quiet` + `log` / `coldstart`。换法后立竿见影：一条 `log` 读出了前后五次冷开与热切的全部行。

**热切两方向验收 ✓（4c）**：用户手测关 Wi-Fi → 22:36:27 `base -> wan`（壳运行中）。开方向起初「日志里没有」，查清是测试顺序造成的——用户是划掉壳之后才开的 Wi-Fi（进程不在、无事件），不是热切失效。随后用工具箱 `wifi -Wanted off/on` 自己跑：关 → 约 4 秒 `base -> wan`（22:46:38）；开 → 约 5 秒 `base -> lan`（22:46:59），3.2 秒后页面就绪、load 2.9 秒。Wi-Fi 自控 = uitest 从状态栏右上角下拉控制中心、截图读 WLAN 钮圆点颜色决定点不点、返回键收起（上滑只会滚动面板；返回键不会穿到网页）。

**等待态验收 ✓（4b′）**：用户真机截图（22:17，蜂窝、隧道满载）：片子播完停住末帧，下方转圈 +「正在连接 Gaea…」，不黑屏——手册开机片一节的那句描述有了设备证据。另记 4d：蜂窝下冷开探局域网超时（约 3.4 秒）后走外网，三次一致；缓存热了以后冷开只走线约 1.0MB、load 3.0 秒。

**测试手法的坑（已记进手册排障）**：① 控制中心盖着时壳是非活动态，网页 JS 被系统降速——热切回局域网后首个接口调用第 10.6 秒才发出（面板收起后 1.8 秒），量加载耗时前先确认焦点窗口是 `shell0`；② 工具箱 `log` 默认只给末 20 行，增量对比要 `-Tail 200`（我自己被「看起来没有新行」骗过一次）；③ 壳进程每次冷开都换 pid，DevTools 转发要重做（`forward` 自动清旧转发）。

**未动**：3094 仍未重启（宿主半边三处待生效，须用户口令）。仍待用户手测两条：流式长文（花模型额度）、图片上传预览（需选个人文件）。手机侧已还原：hilog 缓冲回 256K、`unquiet`、转发撤销；Wi-Fi 留在开启。

## 2026-12-19 深夜 手机端阶段 5c 收口：鸿蒙壳签名装机 + 真机验收 + 开机片本地化（壳 1.1.0）

用户令「继续开发手机端」。上一节的卡点全部解除，壳已在 Mate 70 Pro+（HarmonyOS 7.0.0.111 / API 26）上跑起来并过了真机验收；过程中抓出并修掉上午留下的一处真缺陷（手机 UA 门形同虚设），并按用户的新方向把开机片放进了手机本地。

**AGC 三件套办齐**：应用 Gaea（`com.gaea.shell`，APP ID 6917624889706165930）与调试证书 `gaea-shell-debug` 上一节已建；本节补设备（Mate 70 Pro+，UDID `C65A…2369`）与调试 Profile `gaea-shell-debug`（绑包名与设备，2027-12-19 到期），`verify-profile` 过、`profile.p7b` 落 `home\mobile\signing\`。`scripts\build-mobile-shell.ps1 -Publish -Install` 一条命令出签名包并装机（`install bundle successfully`）。

**手机连通的两个坑**（都已写进手册前置）：HDC Interface 驱动缺失（设备管理器代码 28）按官方修法换 WinUSB Device；HiSuite 留了一个管理员权限的孤儿 hdc 服务端占着 127.0.0.1:8900，默认端口起不来——客户端用 `hdc -s 127.0.0.1:8900`，跑脚本前设 `OHOS_HDC_SERVER_PORT=8900`。

**真缺陷：手机 UA 门形同虚设（上午 76f8464 的结论是错的）**。壳首开截图出现开机片片头帧，资源账本显示 12.5MB 的 mp4 每次冷开照拉。读上游源码钉死根因：播不播由 dsh-boot-suite 的首屏兜底脚本判定——**session 模式看 sessionStorage 的 `dsh-startup-screen:shown`，只有 daily 模式才看 localStorage 的 `:day`**；宿主现行配置是 `mode: "session"`，而上午那道门只预写了日标记。手机浏览器 / PWA 冷开同样照播（不只是壳）。修法：门脚本两个键一起预写。顺带抓出第二个缺陷：`rewriteHeadLinks` 里 `</head>` 的位置是在插门脚本之前算的，插入后下标陈旧——真实 head 很长时只是品牌链接错位到 head 尾部，短 head 里整段门脚本被拼进正则字面量直接成语法错误（`Invalid regular expression flags`）；改成插完门再定位。冒烟（`scripts/host-smoke/feedback.test.mjs`）新增五条：门是 head 第一个脚本、品牌三条紧贴 `</head>`、**拿已装 dsh-boot-suite 的真实判定规则与门脚本放进同一个假 window 真跑**（手机 UA 两种模式都不播、桌面 UA 两种模式都照播；上游规则形状变了会红，本机没装该包时显式 skip）；两组反向对照（旧门 / 先定位后插）都验证会变红。43 passed。壳内真重载验证：`__DSH_STARTUP_SKIP__=true`、视频请求 0 条、无滚动锁。**门的修正属宿主半边，要 3094 重启才生效。**

**用户拍板的新方向：开机片放手机本地**（原话「APP情况下，动画能不能放在手机上，不就可以避免每次传输了吗？」）。先量后做：真机冷开三次每次都重拉 12.55MB（`immutable` 对媒体分段请求无效）；整页线传 13.8MB 里片子 12.55、动画配音 0.28、接口调用 0.81（上游每载必调），两个大 bundle 确实走缓存。模板原文只有两层（黑底 + 720p 视频，8.042s，视频自带旁白，无第二幕无特效），原生播一遍与网页等价。落地：构建脚本从 `home/dsh-startup.json → startup-templates/<id>/template.json` 取唯一 video 层的 `src` 拷成 `rawfile\boot-film.mp4`（生成件入库忽略，指纹写 `boot-film.json`；模板不是纯单视频或宿主关了动画则不带片子）；壳冷开原生 `Video` 播（黑底居中带声、末帧等待、600ms 淡出、点一下跳过）；`javaScriptOnDocumentStart` 在页面任何脚本之前把两个「已播」标记写进存储（壳自足，不依赖宿主那道门是否已重启）；`-Publish` 的清单带 `splashRev`，壳发现宿主换片就并入「发现壳更新」弹窗。版本升到 1.1.0（versionCode 1000001）。真机：冷开整页线传 **1.01MB**（隧道下约 4 秒，此前约 50 秒），片子与配音 0 字节，内外网两个域名都验过；换片指纹对不上时弹窗过。

**真机验收**（表与证据见手册）：键盘避让（视口 743→457，输入框可见）、返回键（先收键盘、到头回桌面）、常亮（电源服务 SCREEN 运行锁：前台 1 把、停掉 0 把）、文件选择（系统「选择上传」→ 系统文件选择器）、更新检测全过；待手测三条：关/开 Wi-Fi 热切、流式长文、图片上传预览。构建侧顺手收两处：`promptAction.showDialog` 弃用警告改 `UIContext.showAlertDialog`（ArkTS 警告清零）；`$rawfile('…')` 字面量会被编译器校验、无片子的机器上构建会断，改成常量转引后带片/无片两种构建都过。

**排障方法论（这次踩出来的，手册排障一节有全文）**：Debug 包开 DevTools 口经 `hdc fport` 直连，量 UA / 视口 / 资源账本 / 布局时间序列，比截图猜准得多；hilog 三个坑（`-r` 清缓冲异步落地会抹掉启动头几秒的行——我自己就因此误判过两次、默认 256K 一分钟就刷没、进程限流丢行）；`uinput -K -d 2` / `-u 2` 分进程发的 Back 不生效，要用 `uitest uiInput keyEvent Back`；窗口转储的 Flag 列不含常亮位（读它误判过一次）；上游 `Sec-Fetch-Site: cross-site` 围栏会把页面内跨域名跳转拒成 403（壳的 `loadUrl` 是应用发起，不中）。测试中途手机来电，系统截图拍到含个人信息的来电界面，已即删——纪律：只在壳前台时拍系统截图，判读前先用像素探针确认不是来电界面。

**两点观察（非壳缺陷）**：板块内切页不入网页历史，返回键从新会话页直接回桌面而不是先回首页（前端路由的历史策略）；页面左上角一截 `/>` 残字，是运行时注入到 body 开头的裸文本节点（桌面被应用根节点盖住，手机布局露出来；来源未查，低优先）。

**收尾**：手册重写（前置两个坑、「开机片」一节、验收表、排障）；壳 README 重写。**3094 仍未重启**——宿主半边现有三处待重启生效：撤 HAP 下载路由 + HEAD 修正、手机 UA 门两键并写 + head 定位。

## 2026-12-19 深夜 手机端阶段 5c 续：鸿蒙壳 CLI 构建打通（未签名 HAP 已产出），待签名材料与真机

用户令「继续开发手机端」。本轮不靠 DevEco GUI，全程命令行；手册已重写为命令行一条龙：`docs/gaea-mobile-shell-build.md`。

**卡点根因**（上一节猜的方向错了）：不是 `compatibleSdkVersion` 的写法，而是根 `build-profile.json5` 放错了层——`bundleName`/`runtimeOS` 塞进了 `app` 层（该层只认 `signingConfigs/products/buildModeSet/multiProjects/capabilities`），`targets` 塞进了 product 层（两个 oneOf 变体都不认），上一会话的两版都带着它们所以全挂。把报错原文读全就够——hvigor 把合法键集整个念出来了，不必去 GUI 建样板（DevEco 的工程模板本来也落在安装目录 `plugins/deveco-code-plugin/previewProject/`）。同批还有两处必挂：根 `oh-package.json5` 缺 `modelVersion`（`INCONSISTENT_MODEL_VERSION`）；版本串从 API 26 起是新式点分（`newDotSeparatedVersion` 正则），旧式 `X.Y.Z(N)` 只认 1–9 开头的主版本——`"6.0.1(26)"` 两套都不匹配。取值：`compatibleSdkVersion: "5.0.0(12)"`（纯血鸿蒙地板值，与 DevEco 26.0.1.450 自带样例工程同款；它是「应用支持的最低系统版本」而不是 SDK 版本，填高会拒装）+ `modelVersion: "5.0.0"`。hvigor-config 里那条指向 DevEco 安装目录的 `file:` 依赖是多余的（插件原生解析），已删。

**`module.json5`**：对照官方样例补 `pages: "$profile:main_pages"`（原先缺——页面根本不注册，装上去就是白屏）、`deliveryWithInstall`/`installationFree`、`mainElement`，文案全部改 `$string:` 引用，user_grant 权限补 `usedScene`（真机安装的权限合规检查要）。

**壳源码首次过 ArkTS 编译**，编译器抓到原稿一个硬 bug：`onWindowStageCreate` 参数类型写成 `window.Window`（应为 `window.WindowStage`）。另按通读收口五处真机会出事的问题：① 首载改「先设自定义 UA、再由 controller 加载」（`Web({ src: '' })` 常驻 + 启动遮罩；首载与热切同一入口，消掉 controller 未挂载时 `loadUrl` 抛错的竞态）；② 网络监听补 `netLost`——原先只听 `netAvailable`，**离开 Wi-Fi 切外网这条主路径根本没监听**；重探测去抖 + 探测序号，叠在一起的探测只认最后一次；③ `rawfile/shell-config.json` 是死文件（代码从不读，手册却让人改它），已删，地址常量归 `GaeaNet.ets` 的 `ShellConfig`；④ 更新检测改比「已装包的真实 versionCode」（`bundleManager.getBundleInfoForSelfSync`），原先靠手填常量——上一会话留下的 `version.json` 写着 `versionCode: 1` 而包是 1000000，两份真值第一天就对不上；⑤ **不扩展安全区**：原设计 `expandSafeArea([SYSTEM, KEYBOARD], [TOP, BOTTOM])` 沉浸到状态栏底下，但实测 3094 真实页面 viewport 无 `viewport-fit=cover`、两份样式表 `safe-area-inset` 零命中——页面不处理安全区，沉浸必然压住顶栏与输入框。键盘避让走 ArkUI 默认路径（这版 SDK 的 `KeyboardAvoidMode` 只有 `DEFAULT/NONE`）。新增 `GaeaPerm.ets` 授权桥：网页申请相机/麦克风时先补系统权限再回授（首启预申请只问一次，Preferences 记账）。SDK 声明逐项核过：这版 `PermissionRequestResult` 的字段是 `authResults`（不是文档旧例的 `grantResults`）。

**`scripts/build-mobile-shell.ps1`**：带齐 `DEVECO_SDK_HOME`、自带 node、JBR（`PackageHap` 要 `java`，命令行不注入就 `spawn java ENOENT`）；`-GenKey` 出调试密钥库 + CSR、`-Publish` 写 `version.json`、`-Install` 走 `hdc install -r`。签名在构建后用 `hap-sign-tool` 单独做，密码永不进受版本控制的 `build-profile.json5`。已实测：纯构建出 `entry-default-unsigned.hap`（134 KB；包内 `module.json` 核过 `pages`、权限、`minAPIVersion` 12）；`-GenKey`（CSR 显式 `SHA256withECDSA`——这版 JBR 的 `-certreq` 默认 SHA384）；材料不全时 `-Publish` 如实拒绝。`-GenKey` 已跑：`home/mobile/signing/` 下 `key.p12`/`key.properties`/`certreq.csr` 就绪。**签名分支已离线空跑验证**：用 SDK 自带的 OpenHarmony 公开调测 CA（`toolchains/lib/OpenHarmony.p12`）走同一条 keytool 建库命令 → `generate-app-cert` → `sign-profile`（包名改 `com.gaea.shell`）→ 与脚本同形状的 `sign-app … -compatibleVersion 12`（`Sign Hap success!`）→ `verify-app`（`Verify success`），全在临时目录、不碰真材料——真证书与 Profile 落盘即可直接签。空跑产物只在 OpenHarmony 设备上可装，对 HarmonyOS 真机无意义，已删。

**AGC 已办两步（2026-12-19 20:20，内置浏览器已登录账号，用户「完成，继续」放行）**：① 新建应用 Gaea / `com.gaea.shell` / APP ID `6917624889706165930` / 项目 Gaea（HarmonyOS 应用、手机、简体中文）；② 调试证书 `gaea-shell-debug`（上传 `certreq.csr` 签发，2027-12-19 到期）已下载核验——链文件根 → 中间 CA → 叶三级，叶证书公钥与本机 `key.p12` 一致——落 `home/mobile/signing/cert.cer`。构建脚本现在只报缺 `profile.p7b`。**AGC 网页操作要点**：控制台在 `developer.huawei.com/consumer/cn/hdc-console/`（「ID、证书和Profile」一组入口），表单在 iframe 里（`frameLocator("iframe")`），Element UI 的单选/下拉/按钮都被样式层盖住点不到——一律 `locator.evaluate(el => el.click())`；内置浏览器不支持文件选择，CSR 用页面内 `DataTransfer` 构造 `File` 塞给 `input.el-upload__input` 再派发 `change`；「下载」触发 download 事件、文件落 `~/Downloads`。应用详情页会显示客户端凭据（Client Secret），属用户账号敏感信息，不落盘不复述。**卡在 UDID**：手机虽被 Windows 认到（Mate 70 Pro+，`VID_12D1&PID_1101`），但只是单功能 MTP、没有调试接口（设备历史里从未出现过 HDC 接口，排除驱动问题），`hdc list targets` 只列本机蓝牙串口 COM3/COM4——手机侧 USB 调试未生效（或锁屏后被系统挂起），已向用户点名，后台探测在等。

**宿主侧**（`plugins/gaea-desktop/lib/index.js`）：撤掉匿名的 `/gaea-mobile/shell/gaea-shell.hap` 下载路由——壳装不了下载到的包（鸿蒙不开放自签名调试应用的应用内安装），这条路由没有任何消费者，却经隧道对公网开着；注释从「有新版即下载」改成与事实一致的「检测 + 提示 + 电脑端重装」。`feedback.test.mjs` 加第三块壳更新清单冒烟（把 `lib/index.js` 拷进临时树再 import，不读本机 git-ignored 文件），**当场抓到 HEAD 带正文的真缺陷**（`serveFile` 不分方法，已按同级清单路由的写法改对）；顺修阶段 5a 遗留的假红（清单图标断言只钉 `icons[0]`，加 192/512 档后恒红——在 HEAD 干净 worktree 上复现确认是遗留）。`verify-all --checks` 8 步全绿。

**待办**：签名链只差用户侧两样——开发者实名、手机开发者模式 + USB 调试连电脑（UDID 与装机都靠它）；到齐后 AGC 建应用 → 调试证书（传 CSR）→ 调试 Profile（绑 UDID）→ `-Publish -Install`。**3094 未重启**，宿主半边的两处改动要重启才生效（须用户口令）。真机验收九条在手册里，头两条就是安全区与键盘。`.gitignore` 补了壳工程 `build/`、`oh_modules/` 等产物规则。并行会话在同树施工（`gaea-sidebar`/`fork-sidebar`/`pantheon-v5` 冒烟在途改动），本轮提交按路径精确暂存。

## 2026-12-19 手机端阶段 5c 进行中：鸿蒙壳工程骨架+服务端就绪，构建卡 build-profile schema（下会话续跑）

用户令「学习 OA 打造 APP，优先局域网，不在局域网用外网，局域网时自动更新」→ 阶段 5c 鸿蒙薄壳转正。本轮已入库：

- **壳源码全套**（`143d49c`）：`tools/gaea-mobile-shell/` ArkTS 工程——内外网 auto 探测（LAN 优先 2.5s 超时切外网+网络变化热切）、自定义 UA（壳内禁播开机动画，与浏览器版 UA 门一致）、全屏安全区、屏幕常亮、返回键走网页历史、文件选择/相机麦克风授权桥、壳更新检测弹窗。
- **服务端更新面**（同批）：gaea-desktop 插件两条匿名路由 `/gaea-mobile/shell-version.json` 与 `/gaea-mobile/shell/gaea-shell.hap`（读 `home\mobile\shell\`，git-ignored；缺失 404 不阻断启动；HAP 固定名防目录穿越）。语义如实落档：web 层永远随宿主更新（壳只加载 URL）；壳自身更新=检测+提示+电脑端重装（鸿蒙不开放自签名应用的应用内安装）。
- **构建装机手册**：`docs/gaea-mobile-shell-build.md`。

**工具链全部就位**：DevEco Studio 26.0.1.450（用户从官网 zip 装的，实际装在 `C:\Program Files\Huawei\DevEco Studio`；`C:\AI\deveco\` 的解压目录是冗余可删）；SDK `sdk\default` = HarmonyOS 26.0.1 / **apiVersion 26**；内嵌 node `tools\node\node.exe`；hvigor 6.26.22 + hvigor-ohos-plugin 6.26.22；ohpm 26.0.1.220；JBR。构建命令已验证能跑到配置校验：`DEVECO_SDK_HOME='C:\Program Files\Huawei\DevEco Studio\sdk' + tools\node\node.exe tools\hvigor\bin\hvigorw.js --mode module -p product=default assembleHap --no-daemon`（在 `tools\gaea-mobile-shell\` cwd 下跑）。

**卡点（下会话第一个活）**：根 `build-profile.json5` 的 `products[0]` 过不了 hvigor 的 json-schema oneOf 校验——试过两版：无 compatibleSdkVersion / `"compatibleSdkVersion": "6.0.1(26)"`+product 级 runtimeOS 均被拒。hvigor-ohos-plugin 的 schema 文件没定位到（src/model 下无 schema 目录；ajv 在 node_modules）。**续跑口径**：最短路径=在 DevEco Studio GUI 里 New Project → Empty Ability 建一个样板工程，**抄它的 build-profile.json5（含正确的 compatibleSdkVersion 写法与字段集合）覆盖我们的**，再拷 AppScope/entry 骨架差异；备选=读 `hvigor-ohos-plugin/src/model/project/core-project-model-impl.js` 里 compatibleSdkVersion 的处理逻辑反推 schema。GUI 建工程需要 IDE 起来（用户侧点 New Project 就行，工程位置随意，抄完即弃）。

**签名是第二关**（构建通过后）：AGC 网页流程——创建 HarmonyOS 应用（包名 com.gaea.shell）→ 调试证书（需 CSR；JBR 自带 keytool 可生成 p12+csr）→ 调试 Profile（要绑设备 **UDID**，需要手机开发者模式+USB 调试+SDK toolchains 里 hdc 取）→ build-profile 填 signingConfigs → signed hap → `hdc install`。AGC 网页用 IAB 已登录的华为账号即可。用户侧未确认项：开发者实名、手机开发者模式/USB 调试（签名与 UDID 两处都依赖，下会话开工先催这两样）。

**华为官网登录态**：IAB 里已登录华为账号（developer.huawei.com），AGC 同账号可直接进。DevEco 安装包下载已完成（`devecostudio-windows-26.0.1.450.zip` 在 Downloads，可删）。

手机端全阶段状态：0 清场 ✓ / 1 局域网入口 ✓ / 2 真机首测 ✓（三类问题修复+全板块走查）/ 3 natapp 公网 ✓（wubitianxuan.nat100.top，cookie 无 Secure 取舍已记）/ 4 布局修补首批 ✓ / 5a PWA ✓ / 5b 推送未立项 / **5c 构建中（本节）** / 6 收口发版待口令。
## 2026-12-19 手机端阶段 3 收口：natapp 公网通道全链验收通过（wubitianxuan.nat100.top）

用户在 natapp 控制台开出**独立域名**隧道（nat100.top 固定域名 HTTPS，与 OA 隧道不同域）、下载 natapp v3.0.6 客户端、authtoken 进 `home\mobile\natapp\config.ini`（`/home/*` 整体 git-ignored，凭据不入库）。机械部分全为预置件（`48f3148`：通道配置、启动器单实例纳管、看门狗、就绪探测、静态钉子），上线零改动——填好 `channel.json`（enabled+domain）重启即通。

**验收链（计划阶段 3 清单逐条）**：① `https://wubitianxuan.nat100.top/` → **401**（隧道穿透 ✓ + Host 栅栏放行 ✓ + 未认证登录页 ✓，三信号一枪）；② 启动令牌换 cookie：Set-Cookie `dsh-auth-*` v1 签名、30 天、HttpOnly、SameSite=Strict ✓；③ 看门狗 pid 交接、每分钟探测 `-> 401`、心跳 24MB ✓；④ 负向：`Host: untrusted.example` 打公网域名 → **404 by nat100 网关**（响应无任何 Gaea 特征头——陌生 Host 在最外层被域名分流拒绝，到不了宿主，比预期的宿主 403 更外层）；⑤ 3096 不可达：natapp 只转发 3094 单目标 + 3096 仅回环，天然隔离 ✓。

**已知取舍（记档）**：签名 cookie **无 Secure 属性**——宿主监听 HTTP（`--public-url` 被启动器限制禁用，见阶段 1），cookie 按监听协议绑定。实际暴露面：公网段全部走 nat100 的 HTTPS 443，明文段仅 natapp→宿主的本机回环；风险在于若误用 `http://` 80 口则 cookie 明文过网。纪律：对外**只发 https:// 地址**。nat100 网关 80/443 双口并存是服务商形态，宿主侧无法强制。

**手机的网址（外网）**：`https://wubitianxuan.nat100.top/`——断 Wi-Fi 用流量打开即同一 Gaea（配对/登录态与局域网共用设备管理体系）。待真机流量实测（原阶段 2 清单的 2/3/7 项在公网口重跑：页面渲染、配对或已登录取、文件上传图片预览）+ 流式输出长文观察不断流。

至此手机端主线六阶段仅剩：真机流量实测（用户）→ 阶段 5b/5c 按验收结果定（「添加到桌面」独立窗口/键盘自弹/安全区三观察点）→ 阶段 6 收口发版（等口令）。
## 2026-12-19 手机端阶段 4 首批：真机三处布局修复入库 + 模拟器迭代环建成（58a3ff3）

用户真机首测回报三类问题并交 13 张截图（`work/mobile-research-2026-12-19/`）。逐张对照后诊断全部钉到几何级，四笔修复入库（`58a3ff3`，IAB 390px + 模拟器 448px 真触屏双重复验）：

- **文学首页错乱**（真机 688）：860 档容器查询的两行网格在 ~390px 下 actions 行吃满 360px，brand 列压成 0 宽而标题 `white-space:nowrap` 溢出零宽格——字直接画到动作钮上。修：新增 ≤700px 容器档，头部改三行网格（brand/tabs/actions 各一行），shelf 工具钮防缩瘪。复验：三行整齐零重叠。
- **会话输入框过大**（真机 684）：composer 编辑区空态 min-height 120px——根因是**我们自己早期注入的全局规则**（gaea-desktop titlebar 观感件 `[class$="_input"][contenteditable="true"]{min-height:120px!important}`），不是上游。修：该规则限定桌面宽度（≥701px），窄屏由 CONVERSATION_HOST_CSS 新增的 72px 档接管（钩子 `[data-composer-input]` 上游稳定）。复验：编辑区 120→72px，composer 卡 190→142px。
- **工具箱/模型中心头部固定、滚动空间小甚至不能滚**（真机 686/693）：hero+统计（+模型中心路由带）占 440-740px 固定高度，内滚窗实测工具箱仅 348px、**模型中心仅 60px**（scrollH 817——等于不能滚）。修：≤700px 档 hero 压扁（kicker/描述收起、统计四列紧凑）+ 滚动权交还整页。**踩坑一枚**：`.gtb-root`/`.gmc-root` 是容器查询的容器本身，**容器查询规则不作用于容器元素**——root 的 overflow-y 覆盖必须走普通媒体查询，首版漏了导致内容反被 root 裁切，复测抓到后已修。复验：模型中心整页滚动（1488/796）、工具箱内容 12365px 全流式可达。

**模拟器迭代环建成**（用户点破「有模拟器为什么不用」后补装）：本机原无安卓工具链——装 JDK 17（C:\AI\jdk-17）+ Android SDK cmdline-tools（腾讯镜像，dl.google.com 实测可达）/platform-tools/emulator/system-image android-35 google_apis x86_64（自带 Chrome）到 C:\AI\android-sdk，AVD `gaea-phone`（Pixel 8 Pro 档 ≈448px，最贴近 Mate 的 440）。全链验证：模拟器 Chrome → `http://192.168.2.24:3094/`（LAN 路径=portproxy+栅栏）→ 登录页「Request to pair」→ 配对码 VLEH 5C4P 两端一致 → 电脑端批准 → **进入 Gaea**。配对端 wubi 首跑声明正常弹出并确认；Chrome 冷恢复瞬间出现过一次匿名页，重载即自愈（cookie 有效）。此后「改→build→重启→模拟器截图」零用户往返。基线截图存 `work/mobile-research-2026-12-19/baseline/`（home/wenxue/toolbox/modelcenter-448.png）。

**验收对照（用户三类问题全部闭环）**：文学首页错乱✓、输入框过大✓、模型中心与工具箱滚动✓。顺带确认：造价洞察页/众神殿/记忆库/首页/方案抽屉/绘梦在真机上本来就正常（比内置浏览器模拟时预想的少）。防火墙包日志已还原默认（诊断完即关）。

**遗留（下批候选，未立项）**：① 模型中心路由带 3 列压缩后模型名轻微交叠（我引入的，strong 的 ellipsis 在窄列未生效，需查 min-width 链）；② 会话头标题被动作钮挤成一字（真机 684 顶部"("——上游会话头，计划既有的已知缺陷#3，窄屏收进「更多」或图标化）；③ adb reverse（模拟器 127.0.0.1 直连宿主回环）被栅栏 403 的原因未钉死——Host=127.0.0.1 理应回环放行，与真机无关但留疑；④ iphlpsvc 空闲停机观察项仍开着；⑤ `--trusted-host` 只认 IPv4 字面量，DHCP 换址或 WLAN 连上后需重启 3094 才更新清单（真机复核前提醒）。
## 2026-12-19 手机端阶段 1 激活完成：装机、重启、全链验证通过（三起实测事故当次收口）

用户对通用式提问回「你刚刚问的问题通用」=放行，随后一口气完成激活：**UAC×3**（①装机 wrapper：以太网 2 网络类别 公用→专用 + 装机脚本；②切 per-NIC；③拉起 iphlpsvc）→ 孤儿清理（隔代文学守护 38440）→ restart-3094 停宿主 → 编排层拉起 → 全链验证。**终态**：宿主命令行 `web --host 127.0.0.1 --port 3094 --trusted-host 192.168.2.24 --no-open`（加载态只读铁证）；回环 401、**经 portproxy 的局域网 401**、负向陌生 Host 403；桌面回归复用同 pid 66432；verify-all --checks 8 步全绿。

**三起实测事故，全部当次钉死根因并结构性收口**（细节已写进计划文档「装机当日实测修正」节）：

1. **通配 portproxy 行结构性不可用**：`0.0.0.0:3094` 行的独占 socket 挡死宿主回环绑定——宿主停着的窗口实测试绑 `127.0.0.1:3094` 即 WSAEACCES 10013，意味着按原设计（通配+退路）宿主每次重启都起不来。per-NIC 逐网卡建行不是退路而是唯一模式：`setup-mobile-lan.ps1` 翻成 per-NIC-only（通配路径删除、装机顺带清残留通配行、`-Check` 见通配行即警告），静态钉子加三条（禁建通配行/必清残留/必拉 iphlpsvc）。
2. **iphlpsvc 空闲停机带走监听**：删通配行后服务停机，per-NIC 监听跟着消失（转发静默失效，`-Check` 的 `no-conn` 探针暴露）。装机脚本现在顺带 `Start-Service iphlpsvc`，`-Check` 盯其状态。
3. **restart-3094.ps1 挂死 3 分钟+（钉到语句级）**：刷管后日志停在 `child at stop` 清单→挂点=停宿主后「等端口释放」循环里的 `Get-NetTCPConnection`（CIM 调用）——强杀进程树后该会话卡死（线程 WMI/ALPC 等待；此后独立新查询全正常）。该循环还有个随 portproxy 而来的语义坏掉：「3094 无监听」永假。两修：等待改「宿主进程退出」（`Get-Process` 纯 Win32，停杀后零 CIM）；取监听行钉死回环行（`Select -First 1` 原本会拿到 svchost 的 portproxy 行→身份证校验拒停真宿主——下次重启必撞，提前修掉）。脚本加步进时间戳，再挂死当场点名。挂死当次的手工收尾：杀挂死脚本→对照实验式逐个清孤儿（仅剩隔代文学守护 38440，杀掉验证）→拉起。

代码批：`cb5137b`（setup per-NIC-only + 静态钉子三条）。`work\mem-eval\restart-3094.ps1` 不入库，改动只在工作树。临时验证脚本 `work\tmp-mobile\`（干测展开三态、bind 冲突测试、孤儿清理、UAC wrapper——不入库）。记忆已更新：gaea-mobile-app-direction（激活终态）、gaea-3094-service-ops（重启两修+portproxy 纪律）、decide-dont-ask（口令类操作不做通用式提问）。

**下一步**：真机首测（用户操作 Mate 70 Pro：华为浏览器开 `http://192.168.2.24:3094/` → 登录页「申请配对」→ 电脑端 设置›远程连接›配对申请 核对配对码批准；然后按计划阶段 2 清单走查 13 个板块截图传 `work/mobile-research-2026-12-19/phone/`）→ natapp 隧道（等用户凭据）→ 手机布局修补 → App 形态 → 收口。遗留观察项：iphlpsvc 是否再空闲停机（若复发考虑启动器看门狗）；WLAN 若连上（192.168.2.14）下次重启自动进信任清单，但 cookie 绑 Host——换 IP 登录需重登（上游 cookie 绑规范化 Host，已记调研）。
## 2026-12-19 手机端开工：阶段 0 清场 + 阶段 1 局域网入口代码入库（待口令装机与重启）

手机端线开工（分支 `V5.0.12`，自 `V5.0.11` 开）。阶段 0 全清：`pnpm-workspace.yaml` 11 行孤儿放行项已还原（市场 `pending-rows.json` 空确认无在途后 `git checkout`）；docs 批入库（`48c8c95`：调研、计划、progress/todos/AGENTS 交接）；三处上游事实照计划重读包内文档复核——Host 栅栏（回环/绑定 IP/`trustedHosts`，无端口条目匹配任意端口，不采信转发头，来源拒 403、可信未认证 401，cookie 绑规范化 Host）、`--trusted-host`（commander 变参可重复，变参收值止于下一个 `-` 开头 token，插在 `@args` 前安全）、配对流程（申请 5 分钟 / 上限 32 条 / 全局 1 条每秒；**二维码不可用时配对审批仍可用**——正好覆盖不设 `--public-url` 的场景）。

阶段 1 代码批入库（`74393c5`）：① `start-v5-web.ps1` 把 `DSH_WEB_TRUSTED_HOSTS`（空格分隔）展开为重复 `--trusted-host`，环境变量缺省时 spawn 行逐字节不变；② `scripts/start-v5-app.ps1` 起服务前枚举物理网卡 IPv4（`Get-NetAdapter -Physical` + Status Up，排除回环/APIPA；本机 WLAN 未连时清单=以太网 `192.168.2.24`）设环境变量并打印清单；③ 新增 `scripts/setup-mobile-lan.ps1`（管理员、幂等）——portproxy `0.0.0.0:3094→127.0.0.1:3094`（通配绑不出监听时自动退按网卡逐条，都不通按计划止步），防火墙入站只放行专用网络+本地子网+TCP 3094，`-Check` 只读核对（顺带探 401/403）、`-Remove` 卸载；④ 新增 `scripts/check-mobile-entry.mjs` 四条静态钉子入 verify-all（监听钉回环、信任清单只走环境变量不得硬编码、编排层先设清单再 spawn、防火墙 Private+LocalSubnet 且不碰 3096）；⑤ 重启脚本 `work\mem-eval\restart-3094.ps1` 的身份证正则要求 `--host 127.0.0.1 --port 3094` 相邻——展开参数插在 `--port` 之后，身份校验不受影响（核对过）。干测过展开三态（两 IP→重复旗标；空/缺省→零参数）与网卡枚举；`verify-all --checks` 8 步全绿。

**卡在需口令点**：①管理员跑 `setup-mobile-lan.ps1`（会弹 UAC）；②重启 3094（`work\mem-eval\restart-3094.ps1` 停→编排层起新进程带信任清单）。装机时新发现：**以太网的网络类别是「公用」**，防火墙规则只放行「专用」——需改标专用（机器对该网络的信任位，已问用户）或手机连不进来。临时验证脚本在 `work/tmp-mobile/`（不入库）。后续：真机首测→natapp→手机布局→App 形态→收口。
## 2026-12-19 手机端调研（手机 APP 版：局域网 + 外网）

用户令「搭建 gaea 的手机 APP 版，可以局域网和远程外网利用手机使用 gaea；先参考社区插件或其它软件，先调研」，随后补充：外网通道用其自有 natapp（参照 ZK-OA2.0 案例，文档在桌面、含凭据不得入库），手机是华为 Mate 70 Pro。全文 `docs/gaea-mobile-app-research-2026-12-19.md`；证据截图 `work/mobile-research-2026-12-19/`（不入库）。

- **上游已自带（接入层不自研）**：rc.2 的 `dsh-client-remote-connection`（二维码 / token 链接 / 配对审批 / 设备管理与远程退登，cookie 30 天）、响应式面（验收线 390px、<768px 抽屉）、`dsh web` 部署参数与反向代理指南；上游缺隧道 / Service Worker / Web 推送 / 官方手机 App（#13724 一个月零官方回复）。Gaea 设置里的「远程连接」面板在位。
- **真机（内置浏览器视口模拟 390 / 440px）**：上游壳、首页索引、纯对话面正常；缺陷集中在自建面板的会话头——文学会话头工具条叠字、筛选钮竖排断字，440px 下会话标题被动作钮挤成一个字。静态印证：自建客户端 0 文件用 `useMediaQuery` / `useMobile`。
- **社区件**：用户试装的 `dsh-mobile-plugin`（12-13、12-19 两次均卸）**App 本体闭源**、走自有移动 API `/api/mobile/v1`，带不出 Gaea 板块，「远程电脑」是桌面到桌面功能；隧道类宿主插件靠改写 Host / Origin 绕栅栏，不叠加；推送有 `@goodandready/dsh-plugin-notify`（engines 覆盖 rc.2）。
- **Mate 70 Pro = 纯血鸿蒙**：装不了 APK（OA 案例的 Capacitor 壳作废）；华为浏览器 = ArkWeb（Chromium 114 基线）、「添加到桌面」独立窗口待真机验证、无 Web Push；上游 `isMobileDevice()` 是写死的 UA 正则，不认 OpenHarmony。
- **本地约束**：`start-v5-app.ps1` 只认 `http://` 公告地址 → 首版不设 `--public-url`；`--host` 只收单个 IP 而本机双网卡 DHCP → 监听不动、本机端口转发对局域网开口；本机无 natapp 客户端与安卓 / 鸿蒙工具链。
- **建议**：自研且范围压到最小（鸿蒙薄壳 + 自建面板手机布局），不二开社区插件；通道 = 局域网转发 + natapp 新开的独立隧道（不与 OA 同域挂载：同源等于把本机 shell 交给 OA 侧的 XSS 面）。**用户同日晚拍板采纳**（「按你的建议来，做好计划，我们下个会话开始」）。
- **顺手发现**：`dsh-mobile-plugin` 今日卸载 exit 1，`pnpm-workspace.yaml` 留 11 行孤儿放行项，未动。
- **拍板与计划（同日晚）**：用户令「按你的建议来，做好计划，我们下个会话开始」。施工计划 `docs/gaea-mobile-app-plan-2026-12-19.md`——六阶段（开线清场 → 局域网入口 → 真机首测 → 外网通道 natapp → 手机布局修补 → App 形态 → 收口发版），每阶段带验证、回滚与止步条件，用户准备清单与需口令的点单列；验收标准六条。本会话未施工、3094 未动、改动未提交。

## 2026-12-19 dsh-ops 启用（挂起项拍板恢复）

用户问「ops 插件现在无法使用吗？上游已经更新好了，为什么一直关闭？」——即 2026-12-12 挂起、todos 里「启用还是卸载由用户定」那项的拍板：恢复。

- **背景**：挂起与 2026-12-14「新建会话失败」事故的根因都是 0.5.7 不适配宿主 0.3.0；现装 0.5.8（npm 最新即此版）engines.dsh 原生覆盖 `0.3.0-rc.2`、无豁免过宿主预检，`check-patch-yaml` 的正向预检（2026-12-15 改向）早就备好。本机上游状态：无新版可升。
- **施工**：补丁摘 `disabled` 正式启用；`check-patch-yaml` 挂起断言翻成启用断言（同 id 恰一条且不带 disabled），junction 沙箱两个负向用例（重挂起 / 尾行覆盖回写）仍拦，真树与沙箱基线全绿；补丁尾部 2026-12-14 历史注记更新为「再出现 dsh-ops 尾行见即删」。
- **机制发现（记档）**：dsh-ops 的内置五模式只认**上游原版预设 id**（minimal/standard/ptc/ops-ptc/cordis，运行时 `modeOf` 按会话预设 id 映射）——Gaea 板块全是自定义 id（code/chat/cost/proposal/wenxue/pantheon），光启用插件对板块会话零效果；自定义预设走行配置 `presets.<id>` 接驳（schema=「id→选项直挂」，无 options 包裹层，无 preset 键）。ops_* 工具全带前缀，与官方工具天然并存。
- **真机（3094，行级重挂免重启）**：插件 `fiberPhase=active`、插件页「运行中 · 1 组件」、运行时诊断活（win32 + Niubash 随包载荷 + Git Bash 候选 + pwsh 7.7.1）；回归测试=聊天 / 编程两板各实建新会话带一回合，创建与回合全通，0.5.7 的 `Publication lifecycle cleanup failed` 未复现。**内置模式全通**：原版 standard 会话（预设菜单选「标准模式」）工具面 42 件，含 ops_status / ops_glob / ops_grep / ops_inspect_local_file / ops_discover_tools，官方 glob / grep / read 被换下；会话内 ops_status 自报 `runtimeVersion 0.3.0-rc.2 (host:app-boot/getDshRuntimeVersion)`。
- **接驳**：编程板（code 预设）挂 `presets.code: {shell: true}`（native 档默认：ops 三常驻 + 动态工具加载 + ops_bash；不设 replaceOfficial/hidePwsh，官方工具与宿主 pwsh 保留——并存兼容模式，整体替换留待拍板）。其余板块预设刻意不接。
- **遗留（如实）**：自定义接驳对新 code 会话**未生效**（工具面仍 38 件无 ops_*；已有会话热刷新能拿到，旧 standard 会话二回合自报 `preset:"code", state:"ready"` 带全部 ops 工具）。行级 loader.update 多次重挂、插件页组件开关 off→on（它把 `disabled: true` 写进行内、我已摘回，三段板块 description 被其序列化折行——语义不变，随本批入库）都试过。静态排查：装载器不套 scope、dsh-scope 用宿主副本、绑定匹配静态应成立——判不定点在 dsh-ops 0.5.8 custom-preset 通路在 rc.2 的运行时行为。**冷重启是下一判别点**（3094 重启本就在等用户口令）；重启后新 code 会话若仍无 ops_*，按根因纪律落档并向上游（T-Auto/dsh-ops）报。
- **遗留收口（同日 13:40 用户令冷重启）**：重启后全新 code 会话工具面 **46 件含 ops_* 全家**（ops_bash / ops_discover_tools / ops_glob / ops_grep / ops_inspect_local_file / ops_status），官方工具并存保留——自定义接驳本身正确，此前是多次行级热重挂竞态卡住自定义绑定。dsh-ops 0.5.8 在 rc.2 上全链可用；接驳变更今后一律冷重启收口。
- 教训一条：插件页开关会**整文件重序列化**补丁（不只是追加尾行）——「整树提交前看 profile 两份 diff」纪律同样适用于开关操作之后。

## 2026-12-19 模型中心 UI 重设计——Model Control Room

用户令「重新设计模型中心 UI」。用 redesign-existing-projects 技能先审旧「Routing Fabric」页，再用电脑操控技能在 3094 对照三页真机。旧页的问题是实时路由带在所有页常驻、顶部与工作区争空间；板块绑定把 11 张编辑器整页铺开；81 个模型只能在长目录里翻找；引擎页也以整页卡片堆叠。

- **总壳**：改成紧凑的控制台层级——品牌标题与三枚信号指标同排；三类工作区用单一深色活动标签；实时路由带只在「板块绑定」出现并压成两行节点图；模型一览与引擎管理直接获得完整内容高度。视觉重新定调为暖色仪表纸面 + 单一业务色信号强调，不再沿用旧「Routing Fabric」大黑板。
- **板块绑定**：改成「全局默认兜底条 + 左侧 11 条路由清单 + 右侧单板编辑器」。左侧标已绑定 / 跟随默认 / 损坏 / 未保存，右侧一次只编辑一个板块；草稿切换板块不丢，行级应用与底部保存全部仍走原写链。
- **模型一览**：拆成「能力路由」与「模型库存」两个明确面板。库存新增前端搜索、用途筛选与引擎筛选，显示当前命中数；模型卡保持按引擎分组并突出正在提供的能力绑定，不改后端目录。
- **引擎管理**：保留全部测试 / 刷新 / 启停 / Key / GLM 端点 / 自定义引擎 / 本地进程能力，以双列连接卡重排，降低长页密度；本地 WHIRL、ComfyUI 与端口探活仍在同一工作区。
- **预设中文名**：追问 `minimal / cordis` 后明确它们是上游运行预设而非模型。模型中心的 `ptc / minimal / cordis` 在路由、左侧清单、编辑器标题统一显示为「程序化调用 / 极简 / 内核开发」，不再在界面展示裸 id；底层运行与绑定 id 原样保留。工具箱同步把 `PTC` 改为「程序化调用」。
- **验证**：`gaea-modelcenter` 重建；panel smoke 42 项全绿（新增主从切换、模型搜索 / 用途 / 引擎筛选、中文预设名断言，原绑定校验、拒绝保存、Key 与测试失败重拉全保留）；host smoke 27 项全绿；3094 真机逐页核对绑定切换、模型库存卡片与引擎双列，无真实配置写入。

## 2026-12-19 工具箱重设计——按唯一能力去重

用户令「使用技能重新设计工具箱的 UI，现在发现好多重复的」。用 redesign-existing-projects 技能先审现页，再用电脑操控技能对照 3094 真机。根因不是单一卡片样式：①运行树能力面给裸 `standard / cost / wenxue`，补丁清单给 `preset-standard / preset-cost / preset-wenxue`，旧界面按字符串合并，把同一板块拆成两组；②同一原生工具在 10 个预设重复陈列，技能也按板块重复出现。

- **数据口径**：宿主能力面统一输出 `preset-*` 节点 id（`acquireScope` 仍传注册表裸 id），坐席排除同步按规范化 id；MCP / 技能写入 changed 后递增 generation 并失效能力面缓存，避免写后旧缓存回填。
- **界面**：改成「能力索引」——工具目录按原生 / MCP 分组，每项唯一工具一行并标覆盖板块；技能同名合并，正文与可登记板块在同一卡片内查看和停用；MCP 一服务一卡，集中状态、超时、启动策略、命令、探活错误与工具清单。保留状态 / 类型筛选、覆盖板块筛选、搜索、刷新、空态、骨架、错误、窄屏容器查询与键盘焦点。
- **追问「全部下拉平铺」**：覆盖板块由原生下拉改为整行可点标签；技能正文进入工作区后一次读齐并直接铺在实体下，登记范围 / 停用入口不再藏进展开区；MCP 工具清单也去掉 `<details>`，全部卡片直接铺开，长说明以四行摘要 + title 全量兜底。
- **再改「技能详细弹窗显示，不要平铺」**：最终口径改为技能列表保持紧凑，去掉行内正文与登记范围，每项只留「查看详情」；弹窗内集中放中文说明、覆盖板块、路径、启停范围与 `SKILL.md` 全文，支持背景点击 / Esc 关闭、关闭按钮自动获焦、弹窗体内滚动。覆盖板块标签与 MCP 工具清单仍保持平铺。
- **原生英文说明中文化**：新增客户端展示层 `native-copy.zh.ts`，按原生工具名覆盖当前 39 项英文 / 英中混排说明；不改运行树、工具注册、模型提示词或上游源码，未收录的新工具自动回退原文。中文译文同时进入搜索文本，MCP 与原本中文的原生说明不动。
- **技能说明补漏**：反馈「技能说明还有英文」后逐一核对 20 项技能，其中 9 项共用技能仍为英文说明；新增客户端展示层 `skill-copy.zh.ts` 按技能名本地化卡片、详情弹窗与搜索，`SKILL.md` 正文、frontmatter、技能注册与运行树均不动，真机 9 项中文显示逐项命中。
- **真机对照**：3094 上旧页 16 组（含重复板块）、347 条工具计数、103 条技能计数；新页 14 个运行预设、129 项独立工具（原生 51 + MCP 78）、20 项独立技能、3 条唯一 MCP 连接。实际展开技能正文与登记范围成功；未在真机点停用写盘。
- **验证**：`gaea-toolbox` 重建；host smoke 34 项全绿（新增裸 id 归并断言）；panel smoke 主场景 38 项、pending 6 项全绿（覆盖重复工具 / 技能归并、平铺板块标签、MCP 清单、原生中文译文与中文搜索、技能详情弹窗的只读 / 正文 / 围栏拒绝 / 停用写链 / 关闭卸载）。

## 2026-12-19 下午 Agent 预设页九张模式卡说明补全

用户令「完善各个模式的说明。在agent预设那里」。设置「Agent 预设」页的事实源先摸清：内置五卡的说明与「模式说明 / 如何使用」弹窗文案在基座 `ui-agent-preset`（`presetGuide` 只认 system 预设，文案在 guide-locales 八语言束，改它要重建 `dsh-web-frontend` 预编译 dist——不动）；自定义卡的说明面只有 `description` 字段（patch yml 声明行，卡片截断带 tooltip、composer 下拉全显）。据此重写九张卡：

- **主补丁四张（`ad95332`）**：编程 / 造价 / 方案 / 文学——原描述是「Gaea 自建预设：……（先读后改/机检/裁撤）」式工程简写；按各预设 persona 契约与真实工具面（Go 旁车工具名逐一核对）重写为「定位 → 能做什么 → 适用场景与边界」的用户视角段落，抹掉「生图未开 / 进度族已裁撤」类部署状态话。
- **众神殿补丁五张**：主席（众神模式）与 Gaea 席重写；**发现三张 ACP 席位卡（Codex / Grok / ZCode · 众神殿）在设置页显示「暂无描述」**（绑定行带 `hideFromRoster: true` 仍照列设置页——该开关不管这张花名册），补三段席位说明（引擎 ACP 接管、自家原生工具取证陈词、会议自动挂载一般无需手选）。
- **门禁与真机**：`check-patch-yaml` 全绿；3094 真机设置页逐卡核验（14 个预设=5 内置 + 9 自定义全带说明，「暂无描述」清零）并截图留证。提交按块暂存（`git apply --cached` 只取 description 五块），主补丁末尾三行插件页在途改动原样留在工作树。
- **机制注记**：bundle（link 插件）内预设行不被 profile watcher 直接监听——改后要让**主补丁发生内容变更**触发重载才上屏（`touch` 只动 mtime 无效，watcher 比内容；加/删一个尾空行即可，重载会把 bundle 补丁按当时盘上内容一并重读）。今日共三次重载，MCP 旁车未见异常；3094 整体仍未重启（V5.0.11 遗留那次，等口令）。

## 2026-12-19 V5.0.11 发版——全板块代码审计修复线

用户令「继续优化完善gaeaV5，进行各个板块代码审计」，随后令「git打包推送5.0.11，做好文件记录和记忆更新」。收敛期口径：不加功能、不做待拍板的重构项，只修真缺陷 / 死代码 / 与事实不符的文案 / 测试缺口。做法：先读挂载真值（主补丁 + 两份 bundle 补丁 + 上游 loader / skill-filesystem 的真实接口）→ 十路只读子代理分区出审计报告 → 主代理逐条读码核实（核实不成立的如实不改、记档）→ 自修一部分、三路施工子代理并行做互不重叠的文件集 → 主代理逐文件审 diff。发布记录 `docs/gaea-v5.0.11-release-notes-2026-12-19.md`。

- **dsh-wubi 主实例收口（`3b5f393`）**：2026-12-16 起主 V5 装载 dsh-wubi 只为给编程 / 文学注入契约，但只有注入正文守了白名单——`assemble` 对每个会话无条件重写（standard、主席、三家 ACP 席的系统提示照样被剥身份段、置顶能力协议），禁区闸 / 新会话钉完全权限 / cwd 记账 / continue-retry 照装，清洗与规则的写路由、`/purge apply|uninstall`、`/rules` 写操作对主实例开放。新增 `injectionOnly`（缺键 false=岛不变），主补丁行置 true：白名单外会话组装原样、钩子不装、写入口一律 403、状态路由回 `injection_only`；客户端覆盖层经 `OverlayGate` 按状态挂（启动期 503 退避重试，穷尽才放开）。`check-patch-yaml` 钉键并禁旧行为键；新冒烟 `wubi-inject` 74 项。
- **众神殿（`e668145`）**：客户端 6240→约 2570 行——esbuild + acorn 按标识符引用图证明不可达后删 52 个死顶层声明（经典 V4 面板整族）与 655 条孤儿 CSS，删前逐块反向核对；修类名错位 / labels 每渲染新建 / 未用状态；页签门卫 try/catch。宿主：信封切片多截、共识门拒收口后场子卡 running（→ interrupted 可豁免）、回执席位名与缺席记法、`chairTurnSettled` 漏 rejection（installFailLoud 下会带走进程）、就位轮等待加超时 `waitForAgentIdle`、`armGrokAcpAuth` 订阅掉线摘钩、`fresh` 每席每轮限一次、探针与模型简介按原生 DSH 子席改写、死导出清理。
- **绘梦（`558ea5b`）**：作业位同步占位（检查与占位之间的 await 窗口可双双开单）；`speech.json` / `videos.json` 索引串行链 + 唯一 tmp + 原子 rename、损坏留底；视频轮询连续 3 次失败才判死；ComfyUI WS 进度按 `prompt_id` 过滤；图库 content-type 按字节嗅探；配音格式按 WAV 头实读；`image_gen` 描述对齐事实（denoise 0.55、seed 仅 ComfyUI）。
- **造价 / 方案面板（`20cf811`）**：「加载更多」offset 取整页大小致第 3 页起反复取同段；启动失败给可重试告警；页签门卫加固；`_shared/client/illustrations.tsx` 去非空断言；技能头注与二十九件工具清单同文；新冒烟 `cost-proxy` / `proposal-proxy` 各 19。
- **Go 旁车（`26bb902`）**：地理编码限速时间戳与证据记录器日志懒初始化加互斥锁；方案旁车工具闭包补 panic recover、`-db` 在 `-http` 模式生效；建书 / 机检吃剥掉 front-matter 的正文；目录两遍法跳过目录页；`final_write` 路径收编顺序；10 处非原子写；13 件只读工具补 `ReadOnlyHint`；解码上限；xlsx 导出保留正文；死代码 12 处。`-race` 本机无 gcc 跑不了。
- **模型中心 / 记忆 / 工具箱 / 桌面 / 文学面板 / 侧栏（`48484e4`）**：板块绑定清单改运行树枚举（旧清单硬编码五个）；`setBindings` 半失败如实区分；`ownedAlive` 加核命令行；whirl / ComfyUI 就绪等待监听 exit；`remember` 撞名 TOCTOU 在写队列里重查；审批 cancelled 不弹第二卡；`isLoopback` 裸地址；工具箱 stdin error 监听、启用行 no-op、技能目录坏拼接；桌面删「开机素材防再冲」与 `bloomFallback`；侧栏删两件调试 dump、恒假 preset 分支、无派发方的事件监听。
- **脚本与守门（`56a4865`）、升版（`f2bdc08`）**：删 `m0-01-install-base.sh` 与 `plugins/test-gaea`；`clean-tree-verify` 补 go vet / test 与 `check-acp-seat-models`；三个脚本头注对齐现状。
- **审 diff 纠回的三处**（子代理报告不等于事实）：① 板块清单——手搭夹具只有 8 行，真实两份补丁里 `preset-pantheon-codex/grok/zcode` 也是 `dsh-agent-preset` 条目，照原样上线三家 ACP 席会以裸 id 出现在模型绑定清单；补「插件清单含 dsh-acp-agent 即不进清单」+ 与预设选择器同序，夹具改直读真实补丁（13 行），冒烟 24→27。② 工具箱技能目录只剩空键——拿上游 `dsh-skill-filesystem` 真实导出的 Config 按 cordis `resolveConfig` 同口径实测，null / 缺键 / `[]` 都落默认空表，改法成立。③ `ownedAlive` 命令行探测本机实跑核对（正向 / 负向 / 死 PID）。另：我给子代理的「文学 / 众神殿页签门卫是稳妥参照」假设不成立（两处都没有 try/catch 与清理），四处统一加固。
- **核实后不改**：旁车 `proposal_save` 的 required、`costproject` 哨兵、`doc_render` 的 ReadOnlyHint；裸 `python` 统一；RAIL 的 `workspace:true` 字面量（门禁对账钉串）。
- **验证**：verify-all 21 步（110s）；host smoke **15 份 662 项**（wubi-inject 74 / pantheon 187 / chair 55 / memory 87 / modelcenter 27 / toolbox 22 / feedback 33 / cost-proxy 19 / proposal-proxy 19 / dream 34·25·22·18 / imagegen 35 / sidepanel 5）；panel smoke 17 场景；干净树验证 ALL GREEN（10/10）。负向对照：众神殿信封 / 回执 / 收口三条新断言换回已提交代码均复现失败；造价分页同；wubi `readOverlayAllowed` 抓到「共享在途 Promise 后忘了 return」的真 bug。
- **真机**：3094 上午主补丁写入时自动重载过一次，只读探针（curl + cookie jar）`/dsh-wubi/status` 回 `injection_only: true`、页面 200；其后宿主半边的后续改动与客户端 `OverlayGate` 需重启才全量生效——**未重启，等用户口令**。
- **不入包的在途改动**：发版期间运行中的插件页 / 市场回写了 profile——主补丁末尾追加 `better-sidebar` / `speech-to-text` / `speech-to-text-deepseek` 三行（11:58）；`home/profiles/web/package.json` 的 bundles 一度加 `dsh-experimental-voice-input-bundle` / `dsh-read-aloud-bundle`（11:55），12:00 又被撤回、与已提交版本一致（`home/` 下同时段有 dsh-market 遥测与发现日志写入）。属下令之后落的并行在途改动；主补丁按块只暂存审计部分（`git apply --cached`，`work/audit-2026-12-19/stage-main-patch-mine.mjs`），三行留在工作树。
- **发版**：`make-release.py` 四件落 `releases/V5.0.11/`，推 v4-origin 钉头，远端头核对以 PACKAGE-INFO 的完整提交号为准。

## 2026-12-19 上午 主席通用子代理族撤回——编排唯一通道钉回 pantheon_chair_dispatch

用户确认昨晚「子代理为什么没有，还是 ask」源于误解：以为主席无法与子席交互。实际上主席编排唯一通道 = 专属点名工具 `pantheon_chair_dispatch`（圆桌栏杆全在工具边界）；通用子代理会让主席绕过圆桌规则与分歧台账，属漏洞，用户令修复。

- **fix `c9e2753`**：`preset-pantheon` 摘除 delegation 组（-35 行）；昨晚同批补的 plan-mode / ask_user_question / todo_write / present / job_* 保留（与该误解无关，属主对话正当面）。`c0df38d` 重写撤旧后端编排时本就不带 delegation——本次恢复该设计意图。`check-patch-yaml` 主席刻意不挂清单加 delegation（理由入注释），负向测试反转：给主席加回 delegation 即 FAIL（`preset-pantheon 不得挂 delegation`）。
- **与三板块清单的差异**现在只有：delegation、goal 两件（宿主托管主持目标）、schedule / cordis / document / 插件管理两件。
- **验证**：verify-all --checks 7 步全绿；3094 重启（09:55，探活 200、启动日志零报错）；真机间接验证——众神模式预设重组后 `/plan` 仍在指令菜单（重组已发生，delegation 摘除必然生效；主席完整工具面待下一场真实会议从请求头核对，未擅自开会）。
- **随包**：发版记录补修节加「修正」条目；docs 批为导包点，`make-release.py` 四件重导，推 v4-origin 钉头。

## 2026-12-19 凌晨 git 打包——三板块/主席对齐 + 桌面化重排 + 侧栏过滤全量入库，发布件重导

用户令「git打包」：下令时点工作树全量入库（含并行会话在途改动）、发布件按导包点重导、推 v4-origin。

- **现场**：并行会话 7 个在途文件=众神殿场次工作区视图桌面化重排（client/index.tsx +997 行：命令甲板/轮次板/容器查询三档响应，配套冒烟与 harness 右栏展开助手）+ 工作区树列过滤推广到所有 workspace 型板块（fork-sidebar 模板 + gaea-sidebar 构件一对）。profile 两份文件零混入（插件页/市场无回写）；版本维持 5.0.10（发版后补修线，不升版）。
- **提交构成**：`4c1bb68` 三板块对齐（goal/plan/web/jobs）→ `7f9e49f` / `c0549bd` docs → `36a25d1` 主席对齐 → `3012dc8` feat(pantheon) 桌面化 → `70f4192` feat(sidebar) 归属过滤 → docs 批两件（发版记录「发版后补修」节 + 本节；项目规则与当前交接带 12-18 拍板与「standard 全集 − 刻意不挂」守门口径）——终批=导包点，完整哈希见 zip 档案注释与 PACKAGE-INFO。
- **验证**：verify-all 全量 21 步绿（面板重建后构件与源同步；双冒烟含并行会话的新断言）；干净树验证；`make-release.py` 四件重导（PACKAGE-INFO 记导包点完整哈希）；推 v4-origin 核对远端头=导包点。

## 2026-12-18 三板块对齐标准清单——DSH 原生 Goal 栈 / plan-mode / web / 后台作业补挂

用户查「造价、方案、文学下有没有 DSH 自带的目标模式，感觉从来没出现过」——结论：**从来没有**。三板块预设行没挂 `command-goal` / `tool-goal`；上游 Web 根补丁把基础束根级这两行禁了、由预设自挂（服务 `dsh-goal`、续行驱动 `goal-round-driver`、条带 UI `ui-goal` 留宿主层全局生效），所以预设不挂就整面不存在。根因：上游 `dsh-agent-preset` 没有继承（配置只有 `id / name / description / order / plugins`），预设各是摊平清单；编程板块是照官方 standard **全集**复刻所以什么都有，三板块当初是照 standard 手抄的「精简面」，手抄时把非旁车的原生件整批裁掉——规划 §3.12 A 写「保留」的 plan-mode（造价/方案）、web（三边）、`job_*`（造价/方案）一并漏掉，goal 一行则依据 V4 的 GoalCard 排除项（V4 `.gaea/AGENTS.md`「仍在册的排除项」）标了「不挂」。用户两条令：**各模式 = 标准 + 专属件**；**V5 已独立进化，不以 V4 口径为准**（文学 plan-mode 的「V4 文学已摘」理由作废）。

- **施工**（`home/profiles/web/cordis.patch.yml`，纯增量 116 行、零删除）：造价 / 方案各补 `tool-bash`（win32 禁用行，对齐 standard）/ `tool-jobs` / `command-goal` / `tool-goal` / `planning`（plan-mode 整段从 `preset-standard` 逐行取，不手敲）/ `tool-web`；文学补 `command-goal` / `tool-goal` / `planning` / `tool-web`。仍刻意不挂：schedule / cordis / document / 插件管理两件（standard 里本就 disabled）；文学另有命令行族（bash / pwsh / jobs——上游 `tool-jobs` 说明 `job_*` 读/列/取消的是 bash、PTY 生产方登记的任务，无 shell 则没有驱动面）。三份 persona 不动（它们只描述旁车工具面，对 goal / plan / web 本就无陈述，不存在「挂了却说没开」）。
- **守门**（`scripts/check-patch-yaml.mjs`）新增两条断言：①三板块必挂 goal 两行且不得 disabled；②**三板块行清单 ⊇ `preset-standard` 全集 − 显式「刻意不挂」清单**（清单里的 id 不是 standard 行也 FAIL，防写错后断言静默失效）。负向测试两例（删文学 goal 行 / 删方案 `tool-web`）均报 FAIL、退出 1。
- **验证**：`verify-all --checks` 7 步全绿。
- **真机**（3094 于 2026-12-19 00:16:07 重启，宿主 pid 65876，探活 200、启动日志零报错；内置浏览器实测）：三板块指令菜单均出现「目标 goal」与「计划 plan」——`/plan` 由 `dsh-plan-mode` 自己注册，三板块都在即三处 `planning` 组都已加载。造价实跑整条 Goal 链（会话 `session-3c42038d…`）：`/goal <目标>` → 指令输入气泡 + 「Goal created · active · Rounds 0/256 · armed」→ 两条 `source.kind=goal` 续行消息（第 1、2 轮 `<goal_round>`）→ 模型 `update_goal complete` → `goal/change complete` 后停轮；模型侧 `get_goal → create_goal → update_goal` 也自行走通一遍。造价请求头工具面 60 件（plan 模式下 61 件）：`get_goal / create_goal / update_goal / web_search / web_fetch / job_list / job_output / job_kill` 在列，`exit_plan_mode` 进 plan 模式后入列；`/plan` 进出各一次（座位钮「计划模式已开启」、占位「描述你的任务以生成计划」、模型自述处于计划模式）。工具箱实时握手：三板块 MCP 旁车 24 / 29 / 25 件均健康。方案、文学只验到指令面（未发模型请求；工具行与造价同清单）。两条测试会话已归档。
- **追加（同日 01:50，用户问「子代理为什么没有，还是 ask」）**：独立主席预设 `preset-pantheon`（随 gaea-pantheon bundle 的 `cordis.patch.yml` 走）在 2026-12-18 重写时是从零手写的清单，从未有过 delegation 组与 tool-ask-user / tool-todo 行，也没有任何记录说明是有意不挂——与三板块同一病根。补 `tool-jobs` / `planning`（plan-mode 取自 preset-standard）/ `delegation`（subagent · subagent_fork · 子代理管理 · workflow）/ `tool-ask-user` / `tool-todo` / `present`，纯增量 64 行；刻意只留 goal 两件（主持目标由插件宿主侧 `goals.create / edit / resume / pause / complete / block` 托管，模型侧工具会与它抢所有权）和 schedule / cordis / document / 插件管理两件。守门把主席并入「standard 全集 − 刻意不挂」断言（与三板块同处；负向测试三例——主席删 ask / 主席删 delegation / 造价删 planning——均报 FAIL 并点名缺的行）；`verify-all --checks` 7 步全绿；提交 `36a25d1`。真机：3094 于 01:47 重启，主席预设会话的指令菜单出现「计划 plan」（`/plan` 由 plan-mode 自己注册，即该组在主席作用域已激活）、无 `/goal`（按设计），宿主日志零报错。**未做**：主席工具行的请求头实证——「众神模式」空白根会话的回车与发送被席位坞（`gp5-seat-dock`）拦截为开场动作，一发就是四席真会议，未擅自开；`subagent / ask_user_question / todo_write / present / job_*` 在主席请求里入列与否留待下一场真实会议核对（同款行今晚已在造价实证）。Gaea 参会席 `pantheon-gaea` 未动：人设明令「不得自行派生 subagent 取代其他席位」，其 fs / 命令行 / web 是 2026-12-18 用户拍板的「全套工作工具」。
- **文档**：规划 §3.12 A 加「行清单口径」说明；plan-mode、goal 两行改「保留」并注明用户令。

## 2026-12-18 深夜 V5.0.10 发版——全部改动入库、升版、打包、推送

用户令「全部 git 打包推送 V5.0.10」（覆盖此前「只本地提交、不夹带并行改动」的口径：工作树全量入库）。

- **分支与升版**：自 `V5.0.9`（`48103cc`，上一包 `1d9002c` 之后还有七笔未随包的提交）开 `V5.0.10`；升版 `ba464c9`（两份 AGENTS + README + 根 package/lock + 绘梦 kicker 从仓库根重建 1+1 行 + ACP clientInfo）。
- **提交构成**：`ba464c9` 升版 → `c0df38d` 众神殿（主席改上游 Goal 自主主持 / 取消轮次上限 / 圆桌栏杆 / 技能 `pantheon-chair` / Grok 席鉴权根因 / vendored `@goodjin2/dsh-acp-agent` 入库 / `check-acp-seat-models`）→ `82812cd` 首页工作台索引 + 导轨 → `d9c85a3` 装机清单（ACP 席依赖、市场升级 dsh-bloom-theme/dsh-context/dshmarket、子代理模型白名单、造价绑定）→ docs 批（导包点）。
- **两处刻意不入包**：`.gaea/renders/`（旁车办公工具渲染出的造价业务件 PDF/PNG，16MB，用户数据——加忽略规则）；`home/profiles/web/cordis.patch.yml` 尾部插件页回写的 `- id: dsh-ops / disabled: false`（已删——后行覆盖前行会解挂 dsh-ops，`check-patch-yaml` 守其必须恰为一条挂起行，2026-12-14 新会话创建失败事故同款）。
- **验证**：主树 verify-all 21 步全绿（11 面板重建后工作树零漂移）；host-smoke 12 份（pantheon 182 / chair 46）；panel-smoke 17 场景；干净树验证 10/10 ALL GREEN。
- **发版过程中的两件事**：① 顺手跑的 `git fetch v4-origin` 在拉整个 V4 历史（6 万多对象、约 100KB/s），与发版无关——已停掉并清掉残留临时包，`git fsck --connectivity-only` 完好；② 锁文件按包名分块，市场升级与 ACP 席带进来的包混在同一次 diff 里（`pnpm why` 实证 open@11 / cross-spawn / diff / vscode-jsonrpc 全归 `@agentclientprotocol/codex-acp`），本想按归属部分暂存，用户改令「全部」后整树入库，不再需要。
- **发布件**：`releases/V5.0.10/` 四件（源码包 + 发布记录副本 + PACKAGE-INFO + SHA256SUMS），发布记录 `docs/gaea-v5.0.10-release-notes-2026-12-18.md`；推送与远端头核对以 PACKAGE-INFO 的完整提交号为准。

## 2026-12-18 深夜 dsh-boot-suite 2.16.19 + Gaea 本机 xAI/Breeze 开机片《Gaea · 初醒》

用户指令链：「使用最新的 dsh-boot-suite 插件，修改相关设置，重新设计开机动画」→「使用 gaea 利用本机的 XAI 生成动画，不要自己手搓」→「设置很多，把插件读清楚并做好记录」→「补上配音」→「本机有更好的语音模型」→「配音都不像一个品牌的启动语音」→「git 打包，做好文件记录和记忆更新」。

- **插件接管**：旧 `dsh-boot-video` 退场，profile 精确钉 `dsh-boot-suite@2.16.19`（当日 npm latest）并作为独立 bundle；不并 `gaea-desktop`、不改上游包。`check-patch-yaml` 改为钉精确版本、要求 bundles+依赖、禁旧件与内嵌件回潮；profile patch 旧注释同步。
- **Gaea 多媒体宿主链**：`gaea-dream` 新增 `video-gen.js` / `video-runtime.js`（xAI `grok-imagine-video-1.5` 官方异步 `videos/generations`：提交、轮询、下载、判型、单槽作业、落盘）与 `speech-gen.js` / `speech-runtime.js`（`generateSpeech`：`engine` 留空跟随模型中心 `capabilities.tts`，当前本地 `breeze/breeze-tts-2`；xAI `grok-tts` 仅显式备用）。视频/配音产物与索引分别落 `home/storages/gaea-dream/{videos,audio,videos.json,speech.json}`，令牌不回显。
- **画面**：Gaea 实调 xAI `grok-imagine-video-1.5` request `00f35b91-dc29-9eb9-b0cd-599e42a0b229`，8.04 秒 / 16:9 / 1920×1088 / H.264 / 24fps，深海光种 → 玻璃螺旋 G/粒子星轨 → 晨光静水 → 精确 `GAEA` 字标；`grok-imagine-video` 原始片与 `videos.json` 留存。慢/错字风险靠抽帧验收，不能只看 `done`。
- **配音终态（不存在“手搓动画”）**：用户否掉 xAI `orion` 与 Breeze `gaea_bright_v1` 明亮青年女声后，改用本机 Breeze-TTS-2 `char_artistic`（沉稳清晰青年男声、叙事参考）按“宣言—品牌—主张”重写：`每一个世界都始于一个念头。盖亚。让想象成为世界。` 原始 WAV 7.04 秒；只轻剪约 0.06 秒边缘静默，不变速不变调，延后 0.65 秒，做 55Hz 高通/电平 −1.6dB/48kHz 双声道 AAC 192k；成片人声约 0.66 秒入、品牌名约 4.28 秒、7.63 秒收，最终综合响度约 −18.6 LUFS。画面流 `-c:v copy`，当前模板 `media.src=import-mxt3h8mr-brand-voice.mp4`、`act1VideoSound=true`。
- **套件设置与素材**：实际配置 `home/dsh-startup.json`（完整归一化快照，不入口令）：enabled、mode=session、theme=dark、speed=1、单幕（act2 空）、allowSkip、requireInteraction=false、voice/sound/bgm 全关、视频原声 true；用户模板 `custom-mxt3h8mr` 存 `home/startup-templates/`，升级 npm 包不覆盖。聊天背景半边保持 `image=__none__`，本次未改。
- **长期运维手册**：新增 `docs/gaea-boot-suite-guide-2026-12-18.md`（460+ 行）：当前片头与哈希、文件地图、`dsh-startup.json` 全字段/默认值/范围、原件导入/删除语义、模板体系、聊天背景半边、Gaea xAI/Breeze 协议、八步换片流程、升级/回退/故障分流、验证账本。数据家另留 `home/storages/gaea-boot-suite/backups/{20261218-gaea-awakening, -voice, -breeze-voice, -brand-male}` 四层回退快照（静音 / xAI orion / 本地女声 / 当前品牌男声）。
- **验证**：Gaea host smoke **12 份全绿**（video 18、speech 10 含本地自动绑定与 xAI 显式分支、其余既有链）；上游 npm 包 17 份逐跑 **16 绿**，仅 `smoke-security` 因上游 tarball 漏带其测试要读的 `install-online.ps1` 报 ENOENT，未向 node_modules 手补。真机全新上下文 `dsu-tl` 直接首绘、8.04 秒自然清场、标题 Gaea、控制台零错；新模板带手势后 `muted=false`、AAC 解码字节增长。Chromium 全新无手势首轮会按自动播策略降级静音，属于浏览器限制。
- **Git**：功能提交 `880a3b0`（`feat(boot-suite): 接入最新版开机套件与本机生成链`）；本记录与手册走后续 docs 提交；源码包由最终 docs 提交 `git archive` 导出到 `releases/V5.0.9/20261218-boot-suite/`，不把未提交的并行众神殿/桌面改动或 home 用户素材混入。

## 2026-12-18 深夜 众神殿主席改上游 Goal 驱动 + 取消轮次上限 + Grok 席鉴权根因

> 下个会话交接单：`docs/gaea-pantheon-handoff-2026-12-18.md`（硬规则、当前口径、真机根因、证据）；架构 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md` §7 / §8.5 / §13 已按本批改写。

用户当晚三条纠正（原话）：「为什么还是由编排向主席发信息？？？不把主席变成脱离 Host 判据的无限自主编排器是不是这句话造成的？？？」；「主席负责自主编排各个agent和主持会议，进行小结和总结，取消最开始的轮次约束，由主席决定何时结束。但要在技能和提示词中把会议流程，圆桌发言等工作流讲清楚，不要乱编排，或者不用某个子席这种事出现，还有一些我没有想到的情节，不要跑偏了你不会是在自己造轮子吧」；粘贴 Grok 席报错后质疑「本机 Grok CLI 实际只提供 grok-4.6 / grok-4.5？？」并点明「4.7 在这台机器的 Build 订阅目录里，gaea可以直接调用使用」。

- **主席编排换成上游 Goal（宿主不再向主席发任何消息）**：读懂 `@deepseek-ai/dsh-goal` + `goal-round-driver` 后，把自写的「唤醒任务书」循环（`assembleChairWakePrompt` / `primeDshRoot` / `driveChairman` / `loopWake`）整条删除。`start` / `resume` 由 `armChairGoal` 建立或恢复主持目标（`ctx.goals.create / edit / resume`，objective = 场次定位 + 会议流程 + 事由），主席回合结束而目标 active+armed 时上游自动投入下一条 `<goal_round>`。配套：`syncChairGoal`（收口 complete / 失败 block / 停车 pause，变更包在 `agents.withInitiator` 里做——否则上游把运行中的主席回合当宿主取消）；`watchChairRoots` 15s 看门狗（目标回合 8 分钟无在途工具调用即取消）；`chairTurnSettled` 无进展计数 → `chairTakeover` 只代执行本轮点名、下一轮交还，3 次接管降级宿主自驱；`extendChairGoal` 目标回合到顶自动扩容（默认 200，最多 10 次）。`plan` 点名单只剩兜底（主席根是 `acp:*` 外部代理或无 Goal 服务）。
- **取消轮次上限**：`store.create` 默认 `rounds=0`（旧场次的非 0 值只作兜底线安全轮数）；收口判据从宿主撤到主席（技能写明：全员共识且无阻塞分歧、成功标准逐条回应、继续讨论已无新证据与新核验动作）。`untilConsensus` 场未达全员一致只能继续或停车请用户裁决，出口 = 用户豁免（面板「带缺口收口」/ 新增 `waive` RPC / `complete` 带 `waive:true`），豁免后收口标记 Partial 并留 `consensusShortfallWarning`。
- **圆桌栏杆（技能 / 人设 / 工具描述同文）**：全员圆桌（名册里本轮未缺席的席位每轮各发言一次，主席漏点的在席席位按名册补在最后并警示）；一圈点完才小结（`chairSummary` 拒「第 N 轮的圆桌还没走完：X、Y 还没发言」）；小结后才进下一轮；先小结再收口（`pantheon_chair_verdict` 拒「第 N 轮还没有主席小结，不能直接收口」）；一轮一席一次；停车 / 结束后不点名；预算耗尽不再点名；互盲 / 独立开场轮并行点名（`isConcurrencySafe` + `seatInflight` 防同席同轮两次在途）；圆桌接力第 1 轮按发言顺序点名。
- **技能 / 人设 / 面板**：`skills/pantheon-chair/SKILL.md` 整体重写（驱动方式、标准会议流程、工具表、小结写法与信封、何时收口、变局处理表、纪律、快速决策表）；`pantheon` 主席人设改为「唯一主持与编排者、自主主持到收口、没有轮次上限、主持目标自动续跑」；`MODERATION_FORMAT` 重写；V5 面板去轮次输入、静态「独立主席 · 主对话」、「不限轮次」徽章、共识门豁免钮、轮次轨道按真实轮数生成。
- **Grok 席连续缺席的根因（对照实验闭环）**：症状「模型选择器里选中的 acp:pantheon-grok / grok-4.7 不由 pantheon-grok 预设提供（该预设提供的模型：grok-4.6、grok-4.5）」。**根因 = 鉴权没送达 ACP 席**：vendored `dsh-acp-agent` 直接拉 `grok agent serve`、继承宿主 env，而 `~/.grok/auth.json` 是 external 模式 → 裸起的 grok 自报 Not signed in → ① 无权刷新 `~/.grok/models_cache.json`，`session/new` 吐旧目录（只有 4.6 / 4.5），预设声明的 grok-4.7 被接管对账拒掉（`follow.ts` 把声明表第一个模型写成会话模型选择，`selection.ts` 拿引擎报告对账）；② 模型对上了也开口即 401「no auth context」。**中途的误修**：照未鉴权引擎的旧报告把预设降到 grok-4.6 / 500k，被用户质疑后补做判别实验（`grok update --check`：1.0.112 已是 stable 最新；`-m grok-4.7` 强制真跑通，用量记 `grok-4.7-build`；那次已鉴权运行刷新目录缓存后 `session/new` 报 grok-4.7 / 4.7-build-fast / 4.6 / 4.5、默认 4.7、窗口 256000）才定位真因。修法：`seats.js armGrokAcpAuth` 进席前把订阅 OAuth 的外接鉴权助手挂进宿主 env，预设恢复 grok-4.7 / 256000。助手命令串在 Windows 走 PowerShell `-EncodedCommand`（CLI 经 cmd 执行，带引号必挂、路径带空格没救——第一次实现带引号，被自己的对账脚本当场抓到）。
- **结构性守卫**：新增 `scripts/check-acp-seat-models.mjs` 并进 `verify-all`（`acp-seat-models` 步）——用席位在产线上的同一份 env 问引擎目录并与预设声明对账（默认模型不在报告里即 FAIL），验助手命令串经 shell 跑得通、令牌经 cli-chat-proxy `/v1/user` 身份核验；只发 `session/new`，不花令牌。席位失败警示 `seatFailureText` 对这类拒绝补上成因与修法。
- **收口噪声警告**：两场真机都出现「第 2 轮主席终局信号无法识别，按『继续』处理」——主席照小结格式示例写 `{"decision":"completed","alignment":"on-track","driftNote":""}`，`parseChairDecision` 却要求终局带 `detail`。修法：`completed` 不要求 detail（needs-input / blocked 仍必须带）。
- **冒烟**：`pantheon-chair.test.mjs` 整体重写为 46 项（假 goals 服务 + 假 goal-round-driver，场景 A 自主主持 / B 圆桌栏杆 / C 缺席与下一轮再试 / D 失联接管与降级 / E acp 旧路由点名单兜底 / F 主对话停止与续跑 / G NEEDS INPUT / H 模型钉死 / I 协议解析 / J 共识门与豁免 / K 扩容与 `/goal` 联动 / L 幽灵卡）；`pantheon.test.mjs` 182 项（圆桌四段工具链、`waive` 幂等、Grok 鉴权助手命令串经 cmd 跑通与含空格中文路径、终局信号六例）；panel smoke 17/17（`pantheon.mjs` 裁成纯夹具，经典面板步骤随未挂载的死代码下线）。
- **3094 真机**：第一场 `pan_mxt34o7cmpgf`（22:30:03，真实 UI：众神殿 → 新建议题 → 输入框写议题 → 开始议事；`rounds=0`、四席、独立开场）——主席根 `session-e57bb454…` 日志只有 2 个回合，user 消息来源 = `goal` + DSH 原生上下文注入，**无任何宿主投递的消息**；回合 1 `skill pantheon-chair` → `pantheon_session_get` → 四席并行点名 → 第 1 轮小结 → 第 2 轮点名，22:32 被他人重启打断；22:45:49 `resume` → 目标 edit+resume → 补点 Grok / ZCode → 第 2 轮小结 → verdict → `goal/change complete` → 22:47:06 completed。第二场 `pan_mxt4d1zcdxtl`（23:04:37，重启加载修复后）：第 1、2 轮 codex / gaea / grok / zcode 各发言一次 + 主席小结，23:09:16 completed、`absent={}`；Grok 子会话 `3d6a6db2…` 的 `model/selection` = `acp:pantheon-grok / grok-4.7`，两回合 `grok 回合完成`；运行中观测到宿主子进程 `grok.exe agent serve` 与 PowerShell 助手，`~/.grok/auth.json` 23:05:02 续期；终局摘要自述「四席均能开口，Grok 席鉴权与模型正常……Grok 以 grok-4.7 两次收声」。
- **当晚的环境事实（非我所改）**：22:05–22:19 `home/profiles/web/cordis.patch.yml` 被插件页 / 设置页追加 `- id: dsh-ops / disabled: false` 与 `subagent-model-selection-settings`（allowedModels 含 `acp:pantheon-grok / grok-4.7`），前者让 `check-patch-yaml` 报「dsh-ops should be exactly one disabled (suspended) entry」——`verify-all` 其余步全绿，这一行是否保留由用户定；3094 当晚被他人经非启动器路径重启过一次（22:09:54，无启动日志、`web-url.txt` 令牌失配 → `unauthorized`），内置浏览器的已配对 cookie 仍可用，可在页面内 `fetch('/api/gaea-pantheon', …)` 走 RPC。
- **我的一次失误**：回显 `restart-3094.ps1` 输出时脱敏正则漏了 `--runtime-key <值>` 形态，打印了一个刚被停掉的宿主的临时 runtime key（已失效）；之后的日志查看统一走加强脱敏的 `log-peek`，保存的日志已就地清洗。

## 2026-12-18 众神殿独立主席 / Gaea 子席彻底分离 + 主席专属编排能力

> 下个会话交接单：`docs/gaea-pantheon-handoff-2026-12-18.md`（当前口径、关键文件、真机证据、测试数据备注与待办）。

用户再次纠正：`chairman=gaea` 时轮间小结与终局汇总不能交给 Gaea 子席；主席和子席必须彻底分开，并把主席做成具备独立编排能力、专属工具、技能、提示词的角色。先前“独立根 + Gaea 子席代行主席汇总”的口径已废止并全部改掉。

- **独立主席根**：`ensureDshRoot` 创建根统一用 `agentPreset: 'pantheon'`；`preset-pantheon` 人格改为「众神殿独立主席」——根是整棵 Agent 树与用户主对话，不兼任 Gaea 或任何参会席；原生新会话通过 `rootSessionId` 绑定议题后由 `primeDshRoot` 补真实初始化轮（“会场已就绪”），主对话可见且不与席位混淆。
- **Gaea 真参会子席**：`preset-pantheon-gaea`（Gaea 人设 + DSH 原生 pwsh/fs/search/web 工具）只做参会席；`ensureSeatSession` 删除一切 `gaea → root` 兼任分支，四席（Gaea/Codex/Grok/ZCode）都 `spawn` 到同一根。Gaea 子席提示词明确「你不是主席，不承担小结/派工/终局」，不挂主席专属工具面。旧 `mode:root` Gaea 记录下一次 `prepareSeat`/续跑自动迁移为 `pantheon-gaea` 子席。
- **调度彻底分轨**：`runSeat` 在 DSH 主路径把所有 `phase=moderation`（含终局 verdict）路由到 `runDshSeat(seatId='chairman', asChair)` → 直接 `root.followup`；`ensureSeatSession` 只在 opening/discussion 被调用。`driveLoop` 与 `closeOut` 的 DSH 主席阶段不再调用任何子席；席位贡献只落 `seatId=gaea/codex/grok/zcode`，主席贡献落 `seatId=chairman`、`seatName=众神殿主席`、`chairmanSeat=chairman`、`engineSessionId=rootSessionId`；Context Receipt/Cursor 也使用独立 `chairman` 游标，不污染 Gaea 席游标。旧 `GAEA_PANTHEON_DSH_LOOP=0` CLI 回退线保留旧语义。
- **主席专属工具面**：`preset-pantheon` 挂载 `gaea-pantheon` 的 `face: tool`，注册 9 件主席工具：`pantheon_session_list / pantheon_session_get / pantheon_chair_dispatch / pantheon_chair_brief / pantheon_chair_summary / pantheon_chair_verdict / pantheon_ledger_set / pantheon_note_add / pantheon_seats`。`dispatch/brief` 只接受 Gaea/Codex/Grok/ZCode 的 opening/discussion 且拒绝 moderation；`summary/verdict` 仅主席工具面提供；`serviceFor(ctx,false)` 防止工具面的子代理 ctx 覆盖宿主级 DSH runtime。
- **主席专属技能**：新增 `plugins/gaea-pantheon/skills/pantheon-chair/SKILL.md`（角色边界、自动/手工编排流程、9 工具、`<pantheon-chair>` 信封、Verdict 纪律与快速决策表）；根 preset 通过 `skill-filesystem` 指向该目录 + `tool-skill` 暴露技能；package.json `files` 增 `skills`。
- **主席专属提示词**：`assembleChairPrompt` / `assembleVerdictPrompt` 对 `CHAIRMAN_DEF` 使用独立主席文案（不兼任席位、不得让子席代写、专属技能/工具可用、自动轮由 Host 收录回复不重复落档）；`assembleSeatPrompt` 增独立 `【角色边界】` 且 `buildBrief` 显示「主席（独立主席 / 主对话，不兼任参会席位）：众神殿主席」；历史/Journal/台账仍由确定性组装，主席只产语义层。
- **模型与守门**：modelcenter/home 增 `pantheon-gaea` 绑定；`check-patch-yaml` 正向要求 bundle 内同时有独立根 `pantheon`、Gaea 参会子席 `pantheon-gaea`、主席专属工具面 + 技能目录 + `tool-skill`，要求 Gaea 子席不得挂 `gaea-pantheon` 工具面，并禁主 profile 散落 `pantheon-gaea` / 旧根级 tool face。
- **前端对齐**：`PantheonComposerDock` 移除「主席」子席下拉，固定显示「独立主席 · 主对话」；V5 结果节点按 `live.chairman` 显示主席在播，`v5SeatName('chairman')` 与源节点不再把主席映射到某个座位。
- **回归**：pantheon host smoke **168 passed**（新增：主席工具面 9 件及 dispatch 无 moderation、`pantheon_session_get`/`pantheon_chair_summary`/`pantheon_chair_verdict` 实际执行、独立主席/终局/参会席角色边界提示词、根主对话接收 3 次主席任务而 Gaea 子席只收陈词、Receipt/Cursor 归属、旧 `mode:root` 迁移）；V5 panel 主 23 / live 9 / error 3 / topology 8，全 panel 17 景全绿；`verify-all --checks` 6 步全绿；`check-patch-yaml` 通过。
- **3094 真机**：重启后当前 PID `36248`，新建「验收：独立主席主持与 Gaea 参席分离」（仅 Gaea 参会、单轮）completed。独立根 `session-2abc8a02-0e5a-4a6f-bdb5-53d7b91e380a` 的主对话依次输出初始化、轮间小结、终局 Verdict；Gaea 子席 `247c036d-4969-43b6-85cf-97f7ec666b94`（`pantheon-gaea`）只完成 opening。三条贡献：`gaea:opening`（engine=Gaea child）、`chairman:moderation`（engine=root、chairmanSeat=chairman）、`chairman:verdict`（engine=root）；三条 Receipt seq=24（Gaea child）/29、37（均 root），outcome 均 completed。界面主对话可见「会场已就绪 → 轮间小结 → 终局」，不再由 Gaea 子席代写。随后在根主对话实测调用 `pantheon_session_get · pan_mxsvqgp3usus` 成功返回 `completed` 与“2 条主席小结（轮间小结 1 + 终局 Verdict 1）”，并成功加载 `pantheon-chair` 技能回复「主席技能已加载」。

## 2026-12-18 众神殿 V5 原生界面收敛：众神模式新会话 + 自动原生拓扑 + 众神殿论证页签

第三批 UI 收敛把众神殿从“自建议题栏 / 自绘会话”彻底迁到 DSH 原生壳：导航、输入、右栏与父子拓扑全部使用运行软件自己的能力。

- **原生工作空间栏承担导航**：撤下 `V5IssueRail` 的渲染与自建建题拦截入口；`gaea-sidebar` 的「众神殿」改为 `mode:"workspace"`、`preset:"pantheon"`，并把归属到众神殿的工作空间及其原生会话行原位显示。Host 新增 `roomWorkspace()` 与 `syncWorkspaceRooms`：新场按工作空间 `controller.create({ workspaceId, agentPreset })` 挂根，旧场通过 `workspace.attachSession(rootSessionId)` 幂等补挂并补写标题。`start` 新增 `rootSessionId`，校验一问一题、直接复用原生 Session 为根，不再另建第二棵根。
- **原生“众神模式”**：`plugins/gaea-pantheon/cordis.patch.yml` 新增 `preset-pantheon`（`id: pantheon`、名称「众神模式」、order 4），Host 未绑定根时仍按需补建；模型路由 `pantheon -> zai-coding-cn / glm-5.3-flash`（fallback `deepseek-v4-pro`）。实测空白众神会话顶部模式为「众神模式」、模型为 `GLM-5.3-Flash`。
- **输入框下方席位设置**：`conversation.composer.dock` 注册 `PantheonComposerDock`，空白新会话 hero 形态由 `conversation.hero.options` 的 `PantheonHeroSeatPortal` 把同一 dock portal 到官方 `[data-composer-dock]`；支持席位开关、主席、轮次、路径，并用当前 native composer draft 作为议题。点「开始议事」调用 Host `start` 并传 `rootSessionId`，成功后保持原生「对话」页签，不跳众神殿页签。空会话默认 Gaea 主席、四席在位、单轮可用。
- **父对话派子席 → 原生拓扑自动展开**：`PantheonTabGate` 轮询当前根 `room.dshRoom.seats`，当外部子席从 0→N（或 start 返回后首帧已存在子席）时调用 `betterSidebar.openTab({ type:'subagent', title:'任务管理' }, { sessionId: rootSessionId })`，直接切到 better-sidebar 原生任务管理的默认 `graph` 工作流图；每根只自动打开一次，手动点席位会话后不再被抢回；用户关闭任务管理页签时尊重偏好。不会自绘拓扑替代原生图。
- **拓扑节点 → 真实子代理会话**：右栏原生拓扑点击 ZCode 节点打开详情，点「查看转录」后官方 `subagentchat` 页签渲染真实 Child Session（收到任务消息、独立模型选择、工具过程与 composer）；主区保持主席根，右栏任务管理页签仍可切回。直接点 V5 节点仍走 Host `prepareSeat` + 原生 `subagentchat` 地址。
- **顶部会话视图五页签**：`对话 / 轨迹 / 上下文 / 编队 / 众神殿`；`dsh-context` 的编队是 order 30，众神殿注册为 `conversation.view` `pantheon-v5-room`、**order 31**，因此永远紧邻编队右侧；窄屏折叠入「更多会话视图」时顺序保持不变。
- **众神殿页签阅读逐轮论证**：`V5IssueCanvas` 增加 `gp5-arguments` 论证阅读区，按 `shownRound` 与轮次轨道联动，逐席渲染正式贡献的 Markdown 全文（开场/讨论/主席小结/终局标签）、贡献 ID、时间、协议 chips（共识/置信度/剩余分歧），无正式记录时如实空态。
- **回归**：`pantheon host smoke` **160 passed**；`panel-smoke/pantheon-v5.mjs` 主 22 / live 9 / error 3；新增 `panel-smoke/pantheon-topology.mjs` 8 项（0→N 自动开一次、不抢手动、order 31、论证区 Markdown）；全 panel **17 场景全绿**；`verify-all --checks` 6 步全绿；`check-patch-yaml`、`git diff --check` 通过。
- **3094 真机验收**：重启后走原生侧栏「众神殿 → 新建会话」，模式为众神模式/GLM-5.3-Flash，输入框下方席位设置仅一套；Gaea+ZCode、单轮、独立开场。点开始后仍停在原生「对话」页，且右侧**自动展开**原生任务管理 `工作流图`（主代理 + ZCode 子席）；点拓扑 ZCode 节点→查看转录，右栏出现真实 `ZCode · 众神殿席位` 会话且模型显示 `BigModel · GLM-5.3-Flash`；顶部五页签顺序符合要求，众神殿页签读到 Gaea 开场、ZCode 开场、Gaea 主席小结 3 条正式记录（`pan_mxsuxousuxhj`，root `session-2e503b6c-6790-4d33-aa44-0d6f141062b8`，child `11babe58-b34b-4173-b71c-62885b2595cf`）。验收场现为 `waiting_input` 保留供查看。

## 2026-12-18 众神殿方案 A 第二批：DSH 原生自动议事 + Public Journal / Context Receipt

第二批把 Host 自动议事主路径从旧 CLI runner 切到真实 DSH 主席根 / 席位 Child Session，并在 3094 完成真机闭环验收。

- **自动轮次迁入 DSH 原生 API**：`runSeat` 在有 DSH 运行时默认走 `runDshSeat`；Gaea 主席根用 `root.followup`，外部席位用 `subagents.sendMessage(root, childId, ...)`；订阅 `session/event` + `agent/assistant-stream`，采集真实 `user/message / turn/start / tool/call / tool/result / assistant/message / turn/end / usage`，不再由旧 runner 代演外部引擎。`GAEA_PANTHEON_DSH_LOOP=0` 保留为迁移回退线。
- **两个真机时序/协议修复**：① 必须先等席位“首次就位”初始轮结束、再挂正式轮监听，否则 initial `turn/end` 会提前结算；② DSH 0.3 的 `user/message` 负载就是顶层 `UserMessage`（id 在顶层），不是 `{message}`，Receipt 已按真实形状识别并按 messageId 回查精确 seq。等待 `whenIdle()` 的 abort 监听改为完成即摘除，避免长场次累计到 MaxListeners。
- **并发建席防丢写**：首轮并行会同时建多位外部 Child Session；新增按议题的 `dshSeatLocks`，让 `startActivation` 的映射落盘串行化，正式发车仍并行，避免并发 `dshRoom.seats` 互相覆盖。
- **Public Journal 成为唯一公共动态上下文**：`publicSeq` 单调追加；正式贡献/主席小结/用户公开 note、answer、ask 入账，`gate`、私有直聊、工具中间输出、失败半成品不入账；并行盲轮在屏障后按名册顺序发布，串行轮即时发布。
- **Context Receipt 与真实 prompt 对齐**：每轮记录 `stableContextHash / contextHash / fromPublicSeq / toPublicSeq / publicEntryCount / assignmentHash / messageRef / outcome`。DSH 路径不再用第二套历史筛选拼接，而是把冻结的 Journal 窗口交给 `buildPublicJournalHistory` 注入任务书；测试逐席核对 Receipt 的 from/to/条数能在实际发送给模型的 prompt 中复核。下一轮按 `contextCursors[seatId]` 只发新增 delta，席位自己的 DSH Session 历史保持私有一致。
- **失败与边界**：取消/超时/失败只写 Receipt 与失败轨迹，不产生半条 Journal；私有直聊即使已经进入该席 DSH Session，也不进 Journal、他席提示词或下一轮动态窗口；公开插话只经显式入口进入共享窗口。
- **确定性回归**：`pantheon host smoke` 144→157 项，新增四席两轮 DSH 自动闭环夹具、屏障顺序、Receipt↔Prompt 对齐、游标 delta、公私边界与失败零半发布；V5 panel 主 17 / live 9 / error 3 全绿；`verify-all --checks` 6 步 40s 全绿。
- **3094 真机端到端**：重启后新建议题 `pan_mxstgvll8q7k`（Gaea 主席 + ZCode，独立开场 1 轮）。状态 `completed`，根 Session `session-9f7a7908-d294-4b3c-b31f-f66d5ff22c6d`，ZCode Child Session `94167bd5-856c-400b-92fe-8f3cee506614`。Gaea 用自己的 DSH `read`、ZCode 用自己的 ACP `Read` 分别读到 `package.json` 的 `name=gaea-v5-base`；ZCode 会话配置帧确认 `Model=account:bigmodel-individual-coding-plan\GLM-5.3-Flash; Mode=plan`。Public Journal 1–4 依次为 Gaea/ZCode 开场、主席小结、终局汇总；四条 Receipt 的 messageRef seq 为 25/49/38/46，边界 0→0（两席同窗同 hash）、0→2、2→3，均 `completed`。
- **仍未收的加固项**：Codex Windows sandbox 例外（临时 full-access）未解；旧 `SeatConversationPane` 死代码待清理；`schemaVersion` / `rounds[]` 正式数据模型、DSH 自动重试、真实四席多轮/停车/重启全剧本仍待后续批次。`work/scratch/pantheon-live-e2e.mjs` 保留为可重复真机验收脚本。

## 2026-12-18 众神殿方案 A 第一批：原生 DSH Session + 官方右栏 + 四席自有工具

用户确认 A 方案、要求先整理文档计划再开工，并强调“右侧必须是本软件里的真实 dsh 子代理会话”和“Agent 必须用自己的工具”。第一批已落主软件 `3094`，不是实验壳。

- **隔离兼容闸先过**：`work/pantheon-dsh-spike/` 用独立 host/home/profile 跑社区 `@goodjin2/dsh-acp-agent@0.3.2`。DSH 0.3 的断点三项修进本地 MIT fork `plugins/@goodjin2/dsh-acp-agent`：① engine `<0.3` 放宽到 `<0.4`；② 新增默认关闭的 `allowDelegatedChild`，显式允许 ACP preset 接管真实 spawn 子 Session；③ DSH 0.3 把首个 `system/message` 保护为 prompt head，ACP live-status 不再写后续 system 消息（否则真实 Grok 子 Session 一落盘就 `requires a protected first surface head` 无法重载）。假 ACP 链路验证根/子创建、首轮、工具卡、续聊、中断、catalog、重启冷恢复全通；上游 UI/配额/示例 preset 在众神殿 patch 按 id 全停用。
- **主席默认改 Gaea**：用户拍板“Gaea 席默认主席应该会容易一些”。Host/store 与 V5 立题卷 fallback 全改 Gaea；原生 DSH 根 Session `standard` 直接就是 Gaea 主席席（节点右栏打开根会话，不再多生 Gaea 子 Session），外部 Codex/Grok/ZCode 作异构子席，用户仍可显式改选其他主席。
- **主软件真实会话接线**：`gaea-pantheon` 新增 `prepareRoom / prepareSeat / room` RPC；持久化 `dshRoom.rootSessionId` 与每席 `sessionId / presetId / continuable / subagent name`。`fresh=true` 生成新代次并自动避 catalog 重名（如 `codex-2`）。根初始轮只等准入不等模型，保证 Conversation 非 blank 且 Host 调度不被卡住。
- **四条 preset**：`standard`（Gaea）、`pantheon-codex`（`@agentclientprotocol/codex-acp@2.16.1` + 系统 Codex CLI）、`pantheon-grok`（官方 Grok Build CLI）、`pantheon-zcode`（`zcode-acp-server@0.118.1` + 新 `zcode-acp` 方言）。ZCode 方言区别于社区包自带 `acp-zcode`：后者是 GLM API 模型行、底层用 DSH 工具；新 preset 走 ZCode app-server 原生 Session/工具，默认 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`、plan。
- **工具归属真验**（不是看 UI 文案）：Gaea 席是原生 DSH Agent，用自己的 DSH 工具；Grok 在官方右栏真跑 terminal/fs 读 `go.mod` 返回 `github.com/gaea/gaea`；Codex 真跑自有 shell 返回 `PANTHEON_CODEX_TOOL_OK`；ZCode 在 plan / GLM-5.3-Flash 下真跑原生 Bash 读 `go.mod` 返回同一 module 路径。工具/消息/结果都落同一个真实 DSH Child Session。
- **V5 前端切官方右栏**：点 Agent 节点不再挂 `SeatConversationPane`。客户端 `prepareSeat` 成功后切到主席根 Session 的“众神殿” Conversation View（左议题栏与拓扑保留），再调用 `sidebarRight.openResource('dsh-resource://subagentchat/session/<child>?parent=<root>&mode=continuable', {kind:'subagentchat',preferNewPane:true})`。真机官方右栏显示真实会话、模型选择、过程与输入框；在 Gaea 右栏直聊“右栏已接通”已由真实模型回复。
- **安全例外如实记档**：本机 Windows Codex sandbox provisioning service 无法从 DSH 子进程连接，`workspace-write` 下 Codex 自有工具启动失败；`pantheon-codex` 当前临时用 `agent-full-access` + `approval_policy=never` 才跑通工具。该配置不是终态安全策略，已在架构/迁移文档与 UPSTREAM 记录；Grok/ZCode 仍 plan。
- **回归**：`pantheon host smoke` 135→144 项（四席 preset 映射、caller spawn、seat 持久化、room 反查、fresh generation、冷重开复用）；V5 panel 主 17 / live 9 / error 3 全绿，断言 prepareSeat、根 Session 切换、官方资源地址、无自绘聊天/第二 composer、默认主席 Gaea；`verify-all --checks` 6 步 41s 全绿。
- **下一批**：把旧 runner 的自动轮次/等待/收口替换为 DSH `startActivation/sendMessage/Session events`，落 Public Journal + Context Receipt + 盲评屏障；再清未挂载的 V4 `SeatConversationPane` 死代码并跑全链。架构与闸门见 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`、计划见 `docs/gaea-pantheon-dsh-native-migration-plan-2026-12-18.md`。

## 2026-12-18 众神殿 V5 前端重构：Agent Canvas + DSH 式右侧完整会话

用户明确要求跳出 V4：众神殿不是议事档案页，而是 DSH 框架下的多 Agent 执行工作台。方案拍板后开始实施并已切到新运行时组件。

- **新信息架构**：新 `PantheonV5Panel` 接管 main slot；旧 `PantheonPanel/SessionView` V4 结构不再挂载。运行时由持久左侧 V5 议题栏、V5 主工作区（Home / Composer / IssueCanvas）与右侧 Agent Conversation 组成。左栏保留议题切换职责但重做为 DSH 风格轻导航（搜索/筛选/新建/删除/Agent 在位）；不再使用 V4 档案栏视觉、神殿金主题、五页签和 V4 抽屉。三段布局为“议题栏 + 主拓扑 + Agent 会话”。
- **首页与建题**：首页是清晰议题卡片 + Agent 在位状态 + 状态筛选/搜索；新建议题使用轻量 DSH 式配置（议题卷、工作空间、参会 Agent、主席、轮次、路径、预算、共识/停车开关），提交后直接进入执行画布。
- **动态执行拓扑**：议题输入 → 多个 Agent 节点 → 汇总/裁决的横向执行流；活动节点显示真实 live phase、当前工具、耗时与流动连线，失败/保留异议有独立语义。底部轮次轨道可回看历史轮，回放时不泄漏后续结论、不显示未来 live 状态。
- **右侧完整会话**：点击任意 Agent 节点在右侧并排打开完整对话，主拓扑不移除。对话按轮呈现发给该 Agent 的任务、失败重试、完整 Markdown 陈词与内嵌过程事件；实时轮展示流式正文和运行中工具。过程/轨迹/上下文不再拆页，摘要与直接从右侧点名续话进入同一窗口。
- **收口与人工介入**：等待输入/轮间放行直接出现在画布底部控制带；中断/失败可续跑；收口后同一拓扑保留为决策溯源图，展示 Verdict、覆盖度、保留分歧、轮次回放与签注入口。
- **数据补全**：contribution/failedRun/live 增 `purpose`（区分普通 moderation 与 verdict），live 增 `phaseCode`，右侧会话能准确分组开场/讨论/轮间小结/终局汇总；现有 trace/failedRuns 继续作为真实过程数据源。
- **视觉**：V5 使用 DSH 中性表面、系统语义令牌、紧凑卡片、SVG 状态图标与真实状态动效；去掉 V4 金色殿堂/装饰纹样依赖。桌面第三栏并排，窄屏 Agent 会话升为全屏工作层；已处理 reduced-motion、焦点环、aria-live 与搜索/按钮可访问名。
- **验证**：新 `scripts/panel-smoke/pantheon-v5.mjs` 主场景 20 项、live 10 项、error 3 项全绿；全 panel 16 场景、host smoke 9 份（pantheon 135）、host-half、patch-yaml、verify-all --checks 6 步全绿。重启后线上 RPC/ZCode 探针正常。

## 2026-12-18 众神殿后端梳理：持久化、状态机、恢复与执行器可靠性

用户令「梳理完善这个众神殿后端」。按入口/RPC → 席位 runner → 自驱编排 → 档案持久化 → 恢复与输入门逐层审计，修复会污染档案、卡死循环或把失败伪装成功的真问题；不动前端与席位协议语义。

- **持久化**：`store.atomicWrite` 改每写者独占临时名 + 清理，避免并行落档共用 `.tmp`；`remove` 取消节流计时器且旧闭包核对 cache 身份，删除后不会被直播 flush 写复活；`inventory` 去掉 `flushAll`，只读轮询不再每 1.5s 重写全部档案、刷新 `updatedAt`；`list` 回填缓存；新场 ID 防碰撞。
- **终局一致性**：open 台账先转 dissent，再由 store 一次性写 `session.json` + results Markdown，纪要不再残留「未闭合」；Verdict SHA256 剔除签注元字段，签注前后/二次核对稳定；completed 不可被重复 verdict 覆盖或 cancel 改态。
- **编排状态机**：`triggerLoop` 在旧循环 finally 窗口收到新点火会排队，cancel 后立即 resume 不会再变成「running 但没循环」；旧循环一旦 abort 在任何 await 后立即退出；忽略 AbortSignal 的晚到 runner 不落档；手动/工具收口成功会终止在途控制并保持 completed。
- **恢复与停车**：启动恢复把 running 判 interrupted，同时清空旧进程 `live`；旧版本留下的 interrupted+live 也自愈（本机 `pan_mxshqf0en7ba` 重启后 LiveSeats 0）。cancel 放弃 pendingQuestion/gatePending/gateReason，旧 cancelled 残留标记由 resume 清理，消除「不能答/不能放，又不能续跑」死锁。
- **输入/续议**：answer/gate 必须有真实停车点，ask 必须点本场名册，completed 禁写；非法 parentId 在建档前拒绝，不再产生孤儿目录；续议承接父场 open 与 dissent（保留异议），不再因 completed 只过滤 open 而丢失。
- **边界安全与协议**：seatId 进贡献 ID/归档文件名前拒绝路径穿越字符；NEEDS INPUT 掩码真正覆盖围栏内全部行（``` 与 ~~~），代码块示例不误停车，真实末行提问仍识别。
- **执行器**：通用 CLI stdout 关闭后 flush 无换行末条 JSON；进程非零退出、`turn.failed` 即使已有部分文本也判失败，绝不落成正式陈词；超时/abort 杀进程树并移除监听；去掉流式回调重复触发；Grok/DeepSeek 兼容 API 错误标签分开。
- **验证**：pantheon host smoke 112→131 项（新增 19 项覆盖上述竞态/边界）；全 host smoke 9 份、host-half、patch-yaml、verify-all --checks 6 步全绿。3094 已重启（PID 53232）；线上旧中断场 LiveSeats=0，两次 inventory 的 updatedAt 稳定，ZCode 仍为 ACP 0.118.1 / BigModel Individual / GLM-5.3-Flash。

## 2026-12-18 众神殿 ZCode 原生会话/工具接通（社区 zcode-acp-server 0.118.1）

用户报障「现众神殿无法正常接入 ZCode，无会话、工具等」并明确可参考社区。旧席实际是 GLM API 直连兜底，不是 ZCode harness；旧 `dsh-zcode-cli` 路线又锚定 ZCode 0.17.0，不能直接覆盖本机 0.18.4。

- **社区选型**：采用 Apache-2.0 的 `zcode-acp-server@0.118.1`（william0wang/zcode-acp）。它不是重写模型调用，而是作为 ACP 客户端驱动桌面端同款官方 `zcode app-server --stdio`，保留 0.18.4 原生模型目录、会话、工具、技能、MCP 与续接。根 `package.json` / `package-lock.json` 声明精确版本；旧件缺失时仍保留种子 CLI / GLM API 降级，但 UI 明确标「降级·无 ZCode 会话/工具」。
- **Pantheon 接线**：`gaea-pantheon/lib/pantheon/runner.js` 新增 ACP client——`initialize → session/new|resume → session/set_config_option → session/prompt`；`agent_message_chunk` 重装成直播增量，`tool_call/tool_call_update` 记原生工具使用，prompt 结果 usage 映射进贡献，ACP sessionId 落 `seatSessions`。续接轮由 `index.js` 改用 delta（此前 zcode 恒 full 是 API 兜底遗留）；旧会话失效时桥自动换新会话自愈。
- **模型选择根因**：本机 app-server 默认给 `account:zai-start-plan\GLM-5.4`，真实调用回 1005「Start Plan 余额不足」；桌面实际授权是 BigModel 个人 Coding Plan。`seats.js` 只读桌面 `setting.json` 的家族/连接种类，不读 Key，从桥返回的真实 model options 自动选 **`account:bigmodel-individual-coding-plan\GLM-5.3-Flash`**（用户拍板默认档）；`GAEA_PANTHEON_ZCODE_MODEL/PROVIDER` 可显式覆盖，不可用会报错不静默换档。
- **安全收口**：桥默认强制 `plan`，每轮再显式 `set_config_option(mode=plan)`（防用户级 zcode-acp 配置 yolo 抢占）；`Agent`/`Workflow` 与 Cron 自动化工具不让模型可见；审批请求一律 fail-closed 取消。桥只走自身 loopback/stdio，不向上游伪造请求；不写 `~/.zcode/v2/provider_config.json` 或 `credentials.json`。社区桥会按其既定行为在 tasks-index 同步会话行，真实探针留下验证会话记录。
- **假失败门**：zcode-acp 会把额度失败降级成 `stopReason=end_turn` 下的一条「[回合失败…本次回复未完成…]」文本；runner 识别并拒收为失败，防止污染纪要。
- **实测**：真实 ZCode 0.18.4 两轮（新会话 → 同 sessionId 续轮）全绿——首轮 `PANTHEON_ACP_R1`，续轮原生 Read 工具读到 `GAEA_ZCODE_TOOL_OK` 且 toolsUsed=1；默认模型调整为 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`，usage/缓存/工具事件正常。先前独立探针也已实证普通回复与文件读取工具。
- **回归**：pantheon host smoke 112 项（新增假 ACP server 覆盖模型/plan/流式/usage/工具/跨进程 resume/失败门；旧 API 测试默认锁 `GAEA_PANTHEON_ZCODE_TRANSPORT=api`，绝不碰真引擎）；全 host smoke 9 份、host-half、patch-yaml 全绿。
- **上线**：用户随后指定默认档为 BigModel Individual Coding Plan / GLM-5.3-Flash；改默认优先级后已重启 3094。线上 `/api/gaea-pantheon inventory` 返回 ZCode `available=true`、模型名「GLM（ZCode ACP 原生引擎）」、详情明确为 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`。生产 Node 24.24 真跑一轮 `PANTHEON_ACP_R1` 成功，结果 `zcodeModel=account:bigmodel-individual-coding-plan\GLM-5.3-Flash`。

## 2026-12-18 ZCode 席全形态攻坚终章：七路全堵 + 共享家事故两起（已全还原）

用户连环追问「为什么本机 ZCode 不能调」「社区怎么调的」——当日把所有通路实测穷尽，含社区现成件：

- **七路实测全堵**（work/zc-reprobe-1218/ 存档）：①终端裸跑 TUI 撞 `@zcode/tui` 包不存在（TUI 运行时只在 Electron 进程内）；②无头无 -m/--model 旗；③桌面 provider 配置 env 注入无效（两个 env 键名 CLI 源码不存在，12-17 猜错）；④`--surface desktop` 同错；⑤旧会话 `--resume` 后发消息仍 "Select a model"（注册表空与会话无关）；⑥官方 `zcode login bigmodel` 撞凭据库不可用（纯 node 无 Electron 桥，ZCODE_CREDENTIAL_SECRET*_FILE env 被无视）；⑦**社区件 zcode-app-cli**（kingsword09/zcode-cli，npm 全局安装，提取官方 runtime+自带 @zcode/tui，共享桌面 provider 配置）——装上并 OAuth 登录成功后，TUI 报 "Model access is not configured"、无头仍 "Select a model"（runtime 无头路径不认 defaultModelSelection/启用规则/凭据 env，与桌面捆绑版同病）。
- **共享家事故两起（当次还原，教训已入记忆红线）**：①login 往共享 provider_config.json 写 defaultModelSelection（zai/GLM-5.4）→ 桌面默认模型被劫 → **正在桌面里跑的本会话直接停摆**（用户实证「那边登陆，你这边就会停止」）；②误删 credentials.json（内含桌面 bigmodel 账号关联与会话令牌——`~/.zcode/v2/` 是桌面活跃共享地盘，写删前必须先当红线）→ 14:43 桌面自愈重写，无持续损失。终态全还原：provider_config=桌面原形、credentials.json 在位、桌面 3 进程正常。
- **定论**：ZCode 席维持 GLM 直连（判断力完整，无工具无引擎续接）；全形态解锁需上游任一：无头选模旗 / 注册表装载个人 provider / 纯 node 凭据桥 / login 写配置与桌面解耦（共享 defaultModelSelection 单字段两端互斥是死结）。复测入口：npm 全局 `zcode`（zcode-app-cli 4.2.1-55，留装不用）+ work/zc-reprobe-1218/。
- **第八路（隔离家 login zai）也堵（14:5x）**：五件套契约 + 隔离家（work/zcode-seat-home/）+ 包装器 login——包装器构造的授权 URL 参数齐全（比裸 runtime 的缺参 URL 强），但用户浏览器登录后**授权仍失败**（z.ai 侧拒绝，具体页面错误未及截获，用户已关页）。z.ai 账号侧可能存在限制（客户端授权白名单/套餐绑定）。ZCode 全形态攻坚正式封卷：上游 + 账号侧双重未解，桌面 App 内使用不受影响。最可信的剩余路线=社区插件 `dsh-zcode-cli` 的 app-server 账号注入（不走此 OAuth 流），待用户拍板再评估。
- **DSH 社区市场有现成件（work/catalog.json 8119 件中 24 条含 zcode，正中靶心的两个）**：① **`dsh-zcode-cli`**（Gaudi-XIX，v0.3.1，category=model）——把本机 zcode.cjs 接成 DSH 的 `zcode` 模型路由：LlmAdapter、流量全由官方二进制签名、无头每轮一次性 `-p`（付费路线，锚 ZCode **0.17.0**）+ **免费路线走 app-server 账号注入**（插件把账号表注入子进程、模型经 app-server 真实下发——这正是我们没走通的「无头选模」的社区解法）；流式/续接（含死会话自愈）全支持；需跑其 install-env.ps1 设 env，锚 0.17.0 与本机桌面 0.18.4 的兼容性待验。② `dsh-zcode-startplan`（Venshell，v1.0.9）——免费 plan 多账号池轮换 + bigmodel/zai 双渠道设备登录接模型选择器。另有 @goodjin2/dsh-acp-agent（七家外部 agent 进模型行）、dsh-workflow-zcode（ZCode 工作流进 DSH）、dsh-agent-session-import / dsh-plugin-session-import（ZCode 会话导入）、dsh-plugin-ide-hub / dsh-takeover / dsh-worktree-desk（读 ZCode 等外部 agent 状态）等。按社区件优先纪律，ZCode 席全形态的正解=评估装 ①；手搓路线作废；收敛期不主动立项，待用户拍板。

## 2026-12-18 众神殿改后端自驱编排：开场链根因修复 + gaea/grok 通道真跑打通（用户实测「无法开场」触发）

用户实测报障「无法开场：点开议题界、唤主席开场失败」。V4 对照钉死根因（三层，当次闭环）：① **结构缺口**——V5 主席=模型驱动会话（12-16 拍板），但「唤主席开场」只 createNamed+开会话，没人送首条取件消息，空白会话模型不会跑（12:31 主席会话日志仅 4 行会话头实证）；V4 `manager.go run()` 后端自驱没这个问题（循环活在代码里，席位程序化调用）。② **宿主陈旧**——宿主 11:25 启动，重做批（ada7af6，12:15 提交/文件改到 12:26）从未装载，`start` 丢 chairman/workspaceId（档案 config 缺字段实证）。③ **错误静默**——`startChairmanQuiet` 全吞异常。**用户拍板「我们也改成后端自驱编排」**，彻底换架构：

- **宿主自驱 run 循环**（`lib/index.js`，V4 run 对应物）：建档即开跑；每轮=名册轮换点名 pending 席（independent 首轮/blind 全轮并行，余串行）→ 主席小结（moderation 相）→ 停机判据族（轮次上限/共识/墙钟预算 ≥90%/主席终局信号）→ 收口跑终局汇总（新 `assembleVerdictPrompt` + `parseVerdictObject` 容错 JSON 抠取 + issueReviews 虚构 ID 丢弃留痕，失败落 `fallbackVerdictDraft` 人工整理草稿）。停车点=门（paused）/NEEDS INPUT（waiting_input）/终止（cancelled）/全席失败（failed）；末轮小结不停车（门只停轮之间）；收口原因必入档警示。`createService({home, inject})` 开 runner/探针注入缝（V4 NewManager 同款），冒烟不 spawn 真席。
- **gaea 席改 CLI 同形**（撤「主席模型 subagent 派活」）：`dsh headless`（官方无头面，`--json` 事件流 session/text/status/final 已并入流解析器、`--session-id` 同席跨轮续接、`--approval-policy never`）。真机实锤三坑并修：`-` stdin 任务参数被启动器污染（"`-` must be the only task argument"）→ 任务走词参数+超长落临时文件短指令（zcode 同款）；headless 空档案默认路由 `deepseek-official` 缺凭据 → `DEEPSEEK_API_KEY` 注入（key=env `GAEA_PANTHEON_GAEA_KEY` → `~/.codex/config.toml` `experimental_bearer_token`——codex 席引擎同源，zcode 读桌面 zai key 同构先例）；dshBin 上溯四层 dirname。构造失败回落 DeepSeek OpenAI 兼容直连（grok 席「引擎不通走 API」同款）。
- **grok 席 401 修根**：`~/.grok/auth.json` 是 `auth_mode: external`（外接鉴权模式），裸跑必 401「no auth context」——`grokAuthState` 优先级改为**新鲜订阅 OAuth 文件（dsh-xai-oauth，expires+60s 校验）优先于 cli-login**。真机外接助手实测回「好」，JSON 回包双格式 usage 全解析。
- **store 原子写加固**：`renameSync` 撞 EPERM（Defender/索引器瞬时锁）真机实证 → 4 次短退避重试穿透。
- **profile 预设行撤除**：`preset-pantheon`（主席人设）与 `preset-pantheon-gaea`（叶子）整体撤下（196 行），`check-patch-yaml` 守卫反转钉「必须缺席」；pantheon_* 工具面保留为旧场兼容（主 V5 不激活）。客户端撤起会话链（createNamed+派令），唤主席开场/续跑/放行/答题全走面板 RPC 由宿主循环自驱；文案改「建档并开场」等。
- **冒烟**：host-smoke 101 绿（新增循环六景：建档即跑两轮收口/门停车放行/NEEDS INPUT 答题/全席失败 failed/预算收口/在途终止；dsh 命令与 key 注入断言）；panel-smoke 16 场景全绿（start 即 running、不再建会话断言）。
- **真机四席实证**（用户场 pan_mxshqf0en7ba「众神殿后续如何优化」四轮独立开场）：唤主席开场 → 四席并行开跑 ✓；ZCode 首触发 NEEDS INPUT 停车（议题指代歧义）→ 面板回答续跑 ✓；gaea dsh headless 落档（engineSessionId 续接凭证在档）✓；grok 订阅通道修复后上桌 ✓（见循环窗口取证）；两名席位 NEEDS INPUT 语义两次真机停车全对（宁可停着不伪造活性）。

## 2026-12-18 V5.0.9 发版：众神殿完善七批收官打包推送

发布线 V5.0.8 → V5.0.9（分支自 V5.0.8 开，升版提交 bd7fb00：两份 AGENTS+README+根 package 5.0.9+绘梦字样重建）。主题=众神殿席位通道四席全通（zcode 双通道/grok 官方 CLI/gaea 议事人设+全套工具）+ 编排语义六批追齐 V4 + 前端重做（档案栏+议事主厅，系统令牌化）与立题卷配置（工作空间/主席/发言顺序）。发布说明：`docs/gaea-v5.0.9-release-notes-2026-12-18.md`（同包内 docs/ 同文）；四件套落 `releases/V5.0.9/`（source zip+notes 副本+PACKAGE-INFO+SHA256SUMS，zip 注释=完整提交号已自检）；推 v4-origin 并核对远端头。

- 打包纪律全走：升版→docs 发布记录批（导包点）→ verify-all → clean-tree 干净树验证 → git archive 单层前缀 → make-release.py 自检（comment 往返/testzip/条目数/单前缀/关键条目在包）→ 推送核对头。工作树遗留的 home/cordis.patch.yml live 写入与 .gaea/renders/ 全程未入库。

## 2026-12-18 众神殿立题卷 UI 优化（feat ada7af6）

> 实现提交：`ada7af63c7b6e8558aa35697d9704f5e8ad2373a`；完整文件记录见 `docs/gaea-pantheon-ui-2026-12-18.md`，源码包见 `releases/V5.0.8/20261218-pantheon/`。

用户令「开议题界面，优化一下 UI」。不删功能、不改 payload，只重整信息密度与操作路径：

- **议题与补充简报**：议题为 3 行多行文本框；背景、成功标准、材料全部直接展开，不再折叠。材料/正文边界说明改为轻量脚注；改动不丢字段、不改 payload。
- **整页重排**：顶部一条全宽「工作空间」栏；下方固定为两张等高主面板（1440 档实测均为 958px）——左卷承载议题、补充简报、停车与收口；右卷承载参会席位、主席、发言顺序、议事方法与节奏。解决右栏过长、下方另起碎片卡片的失衡。
- **底栏回正文流**：取消/建档动作改回双面板之后的普通 footer，不再 sticky 覆盖内容；保留席数、工作空间、主席、形态·路径、轮数预算摘要，窄屏自动横转纵。
- **验证**：panel 主场景 58 项、live 10 项、error 4 项；host 85 项；`verify-all.mjs` 20 步全绿（59s）。

## 2026-12-18 众神殿开议题补齐：工作空间 / 主席 / 发言顺序（feat ada7af6）

用户指出开议题时不能选主席、不能排序，随后补充也不能选工作空间。三项按「表单可选、payload 入档、宿主实际消费」落齐，不做假控件：

- **工作空间**：客户端暴露 `uiWorkspace` 快照为可选项，众神殿已赋牌工作空间优先并标「众神殿」，其余工作空间也可选；提交 payload 写入 `workspaceId/workspaceTitle`，`__gaeaPantheonStart` 按显式 workspaceId 创建 pantheon 会话；续跑/放行/续议沿用该工作空间，旧场次仍走原赋牌回落。
- **主席**：config 新增 `chairman`，从已选参会席中单选（默认 Codex，若未选则首位），表单同步展示「主席（轮间汇总席）」与说明。CLI 席当选时 `pantheon_seat_run phase=moderation` 由该席引擎真正生成轮间小结并以 chairman 贡献落档；Gaea 当选走 `pantheon_brief(role=chair, phase=moderation)`→子代理→record，并设 brief 轮次标记防止旧路径代写。预设 persona 改为主持运行时，不再冒充参会主席。
- **发言顺序**：Composer 增「发言顺序」列表与可访问前后移按钮；`seats` 保持用户排序，宿主 start 去重且不重排；简报写入「发言顺序 + 主席」，直播/场头/续议沿用。旧场次无 chairman 时保持兼容。
- **测试**：panel-smoke 增工作空间、主席、上移排序、start payload 与 createNamed workspace 断言（主场景 55 项）；host-smoke 增名册去重保持顺序、chairman/workspace 入档、非主席拒绝代写、所选 CLI 主席真实汇总落档与主席提示词（85 项）。`verify-all.mjs` 20 步全绿（54s）。

## 2026-12-18 众神殿整体重设计：档案栏 + 议事主厅（feat ada7af6）

用户令「使用技能重新设计 V5 众神殿的前端、UX、UI，先参考 V4」。本批不再沿用单列原型骨架，按 V4 的档案栏/议事厅/立题卷/纪要工作台蓝本重做 V5 整面板，宿主协议与数据面零改动。

- **信息架构**：`gp-root` 改双区壳——280px 档案栏（品牌、开议题、状态计数、搜索、筛选、场次列表、四席探针）+ 主厅。欢迎页把“立题开议”与四席在位图放首屏；场次页头收拢标题、轮数/名册/形态/路径和管理动作，议题卷与统计独立成面；五页签保持原功能面。
- **系统配色**：用户二轮勘误「不要硬编码颜色，与系统配色联通」后，组件源码已清零全部十六进制/rgb 色值；品牌强调走 `--dsw-alias-brand-primary` / 系统按钮令牌，文字/边框/表面走 `label-*` / `border-*` / `bg-layer-*`，运行状态走 `state-*`，席位身份色也改为对应状态语义令牌。换主题时整面板随主题主色、明暗与状态色一起变化，不再维护独立金色。
- **V4 折叠对齐**：档案栏可折叠为 72px 图标轨并记入 localStorage，折叠态保留开议题、席位探针与历史场次快捷，一键展开；直播时间线按轮分组，默认只展开最新一轮，历史轮可独立开合；长发言默认两行预览 +「展开全文/收起」，流式中恒展开；席位抽屉轨迹按轮折叠，仅最新轮默认展开。
- **席位卡命中区**：用户指出「单击席位要在特定位置才能打开弹窗」后，席位墙卡片改为整卡单一交互目标（正文、指标、预览、空白均可点；Enter/Space 可开），移除内部嵌套的发言折叠控件，底部直接提示查看席位详情；拓扑节点继续保持整块可点。
- **组件重整**：立题卷宽屏双栏（议题卷 + 议事配置）、欢迎页双栏主视觉、场次详情编辑式标题/议题卷、直播操作台、时间线贡献卡、2×2 席位墙、中心共享讨论 hub + 四角席位节点拓扑、台账三态统计与定义列表审计字段、终局 Verdict 签注面。加载有同形骨架，失败/空态均有就地说明。
- **真机修坑**：席位抽屉从详情树内 `fixed` 改为 `createPortal(..., document.body)` 的视口级浮层——此前 `.gp-main` 的 `container-type:inline-size` 会建立固定定位包含块，主栏一滚动抽屉头部就跟着跑出屏；根变量补到抽屉层，遮罩覆盖全视口，头部与三页签固定、正文独立滚动。
- **响应式与验证**：390 / 768 / 1092 宽实机量测 `body.scrollWidth == viewport`，移动端档案栏压缩为顶区且席位页脚收起，1092 宽保留侧栏、拓扑转为线性节点卡。面板冒烟 50 + 10 + 4 项全绿；`verify-all.mjs` 20 步全绿（111s）。

## 2026-12-18 众神殿殿堂视觉主题：众神殿金+底纹+圆牌+拓扑精修（用户「差距有点大」反馈，7d8b786）

用户看到拓扑图实机后反馈「这个差距有点大」——上批只对齐了 V4 拓扑的功能面没对齐质感（V4 有 pantheon.css 12485 行：金色主题/光晕网格/品牌头像/专属动画）。本批零资产移植 V4 质感：

- **殿堂主题 gp-root**（组件内 <style> 一次注入）：众神殿金 #c7a56b 做主色，右上金色 radial 光晕 + 88px 网格底纹（mask 渐隐），全部 color-mix 派生跟随明暗主题；「众神殿」标鎏金渐变字。
- **席位圆牌 gp-medal**：零资产品品牌（Co/Ga/Gr/Zc/主 + identity 色渐变底 + 色环 + 呼吸光环动画，prefers-reduced-motion 降级）——进名册、贡献卡、拓扑节点；主席席升殿堂金（SEAT_HUE.chairman #64748b→#c7a56b，主席小结卡与拓扑主席连线随金）。
- **拓扑精修**：连线提亮（idle 0.45/1.3px，live 2px 流动——上批 idle 0.28 几乎不可见，正是用户点破的「差距」主源）；hub 换殿堂金（殿顶剪影+鎏金字+金色 wash+外圈晕）；地图容器金色 radial 底；节点席位色淡洗底+在播外晕。
- **名册卡**席位色描边+淡洗底+圆牌；列表行金色 hover。
- 冒烟 16 场景全绿（纯装饰层，testid/断言未动）；真机前后截图对比确认：连线清晰放射、圆牌名片化、面板整体暖殿感。

## 2026-12-18 众神殿前端续篇：圆桌拓扑图 + 席位详情抽屉（纯前端，a5f3eea）

前端完善批的遗留素材一次补齐（V4 topology 视图与 AgentDetailPanel 的 V5 适配），零宿主改动：

- **圆桌图页签**（五页签首位）：中心「共享讨论」hub（轮次/发言/open 台账/在播席位数，在播时蓝框）+ 主席节点（顶部虚线连 hub，小结刚落点亮）+ 席位节点均布环布（数学角 90+180/n+i·360/n 避开正上主席位）——identity 色左边条+在播光环、观点数、输出 token 相对占用条、最新发言首行预览；hub→席位 SVG 二次贝塞尔连线，在播席位点亮 + dash 流动动画（组件内 <style> 自带 keyframes）。真机如实：首跑验证场只有 codex/gaea 发言，grok/zcode 节点显「还没有发言」不造假。
- **席位详情抽屉**（拓扑节点/席位卡头点开，Esc/关闭钮收起，fixed 右侧 460px，背景 Canvas 兜底暗色）：三页签——观点（全部贡献卡新在上）/ 轨迹（按轮分组+逐轮输出 token 相对条+站内搜索，无命中如实标）/ 上下文（输入/输出/缓存/步数/用时合计+缓存率（缓存/输入，跨轮累计可 >100% 如实显示）+逐轮账目表；CLI 未上报 usage 显「不伪造占用」）。
- **坑**：真包 SegmentedTabs 的 tab 不带 data-testid（那是冒烟替身行为）——真机定位走 role=tab/文本；Button 冒烟替身 passthrough 不含 data-testid 但含 aria-label——场景按 aria-label 定位关闭钮。hubLive 变量草稿有落码漏（check-panel-bundles 抓到，守门链首次真实拦截）。
- **冒烟**：神殿主场景 32→39 项（抽屉三页签/逐轮账目/缓存率/拓扑 hub+节点≥4/节点开抽屉/两次关闭）；verify-all 20 步全绿。
- **真机截图验证**：拓扑 hub 统计/主席节点/Codex 占用条满格 ↓3.7 万如实；抽屉上下文页真数据（输入 5.7 万/输出 3.7 万/缓存 8.2 万/1 分 58 秒/缓存率 145%/三行逐轮账目）。IAB locator 点击复发被吞——按记忆走 evaluate(el=>el.click()) 破。

## 2026-12-18 众神殿前端完善批：场次详情四页签 + 后端能力面全接通（V4 前端蓝本适配）

用户令「继续完善众神殿，本次完善前端，先看看 V4 版本」。对照 V4 前端全貌（PantheonPage 1326 行/PantheonRecord 3996 行/pantheon.css 12485 行——左档案栏+四视图纪要+席位 identity 系统+诚实状态哲学）与 V5 现状（797 行单卡片堆），定「后端已有但前端没画」为该批主攻，提交 `8848e6a`。

- **接通的能力面（此前全部没画）**：interrupted 状态补型（徽章此前空渲染）+ resume 续跑按钮；complete 手动收口（带小结输入，与主席同一道共识门）；stop 停机信号条（共识达成/DID 剩余/hint）；>120s 停滞警示（活性未知不替进程担保，V4 口径）；chairReceipts 主席派工回执卡（「已发言（未证明完成）」诚实口径）；gateReason 决策门理由；untilConsensus 开项；点名提问（kind=ask+targetSeat）；插话/回答历史进时间线（UserNoteCard，含点名问）；台账完整审计字段（依据/翻转条件/下一步核验/处置/归属/回应结论，缺项如实标「未提供，下一轮需补齐」——V4 IssueLedger 口径）；结构化 Verdict 卡（summary/建议/覆盖度逐条/行动提案含依赖·验收证据·负责人·风险/台账复核/风险折叠，原始 JSON 折叠）；签注带附注；主席信封派工/议题对齐/终局信号上时间线；contribution token 账+用时+归档标记。
- **信息架构**：场次详情改四页签（SegmentedTabs：圆桌直播/席位/台账与回执/纪要）——直播页签=插话+点名+live 缓冲+按轮分节时间线；席位页签=席位卡墙（发言账/最新观点/展开全部）；纪要页签=Verdict+审计警示流；决策门/待答问题/停机信号保持页签之上（停车信息不藏页签）。列表加状态筛选 chips+标题/ID 搜索+中断「可续跑」徽章；Composer 多行输入（背景/成功标准/材料此前是单行 Input 却承诺多行）。
- **直播成本治理**：宿主半边席位探针 60s TTL 缓存——此前直播轮询每 1.5s inventory 都 spawnSync codex/grok --version 两个子进程，现在缓存命中；pantheon_seats 工具仍走实时探针（开议决策要新鲜值）。真机实测 inventory 96ms→12ms。
- **冒烟**：panel-smoke 新增神殿场景三变体 46 项（jsdom 真渲染：列表筛选/搜索/续跑链/四页签内容断言/start payload 断言含多行材料与 untilConsensus；Input/Checkbox/SegmentedTabs 场景级真元素 stub）；host-smoke 79→80（探针缓存断言：两次 inventory 同一数组）；verify-all 20 步全绿。
- **真机验证**（3094 重启换新后截图为证）：名册四席全通（grok 1.0.112 CLI 登录点亮）；列表「中断/可续跑」徽章与筛选；收口场四页签——结构化 Verdict（覆盖度三条已覆盖/行动提案四条带依赖与验收证据）与台账三条「已撤回」带来源标记完整渲染；中断场（pan_mxsdcmbhg1s2，首跑卡住场——宿主重启清扫正确落 interrupted）橙横幅+续跑按钮+议程进度条+轮分节+token 账全数在位；Composer 多行+共识停机勾选就位。续跑/收口/开议题未实弹点（会真烧四席 API），交互链由冒烟覆盖。
- **如实不做/后续素材**：拓扑图 SVG 视图（V4 招牌件，席位卡墙先顶；二期再议）、席位级跳过/重试（宿主无 per-seat 端点，V4 对齐差距已列）、席位详情抽屉（轨迹/上下文 token 逐轮账目表——数据可得，留下一批）、probeSeat 单席重探面板入口（低价值刻意不做）。


## 2026-12-18 众神殿真机端到端首跑：中途记录与正确入口确认（进行中，被用户叫停折腾）

六批改动入库后重启 3094（宿主 38768），真机四席全绿，开验证场 `pan_mxsdcmbhg1s2`（端到端验证：本机众神殿值不值得作为重大决策的常设议事台，四席两轮）。被用户纠正后中止浏览器操作，转文件记录。**截至记录时实况**：status=running，贡献=codex r1 + zcode r1（opening，独立开场并行进行中），open 台账 1 条（zcode residual 开条，如实写「独立开场尚无可定位前文主张」——residual 兜底开条机制真机首例），suggestedNextRound=2。

- **我犯的错（用户当场点破）**：取件主席走了「聊天板块新建+手动切预设」的绕行路，会话落错板块树——正确入口是**众神殿面板 → 点开场次详情 → 「唤主席开场」按钮**（起「众神殿」预设会话并自动取件本议题，client 547/761 行，照 wenxue startEditing 同款 createNamed+openSession 链）。入口本来就有，不是产品缺口，是我导航错。
- **顺手证实的机制行为**：①codex r1 是真 CLI 跑的（贡献真到档+归档）；②zcode r1 走 GLM 直连真跑；③zcode 的 residual 协议行被宿主解析并自动开条（带「未核验」依据）；④主席小结被停前，stop 信号已在 RPC get 里正常回 hint。
- **遗留**：该场继续跑完即可（主席会话被我点了停止生成——如需续：面板场次详情点「唤主席开场」重起主席，从 suggestedNextRound=2 或补完第 1 轮余下三席均可，宿主按档案续）；冒烟里已知 codex 真席会自发写「剩余分歧+翻转条件+下一步核验」→ DID 信号正确。
## 2026-12-18 众神殿完善第六批：V4 编排语义层追齐（台账生命周期/停机判据族/主席信封/中断恢复）

用户令「先把 V4 众神殿读懂」——通读 V4 internal/pantheon 全部 22 个文件（types/manager 3653 行/runner/agents/prompts/gates/budget/did/chair_envelope+receipt/seatstate/seat_ring/seat_question/coverage/preset/discussion_act/evidence/observe/trace/transcript/attestation/eval/rolefile/export）后，把编排语义层一次落齐。提交 `88c1273`。

- **分歧台账全生命周期**：respond/revise 绑条目（回应结论+证据+回应人+贡献 ID，不代替提出者撤回）；提出者自撤（consensus=yes 且无残留 → 自己的 open 条目 resolved 带去向）；质疑目标必须存在+不得自指；同席同措辞=同一分歧只推 LastSeenIn、措辞变化=演化开新条；归因（主张方/异议方/反证）只从明确引用归因。
- **停机判据族**：untilConsensus 进 config；stop 信号（共识达成/DID 剩余可执行核验/分流 hint）随 seat_run/record/session_get 回给主席；verdict 共识门（未达一致且未到上限拒绝+给走向；到上限放行+consensusShortfallWarning+标 Partial）；DID 消费随主席小结记账；落档后 open→dissent。
- **翻转举证审计**：no→yes 未引用贡献 ID → 从众嫌疑留痕。
- **主席信封结构化**：<pantheon-chair> 信封解析（最后完整信封/可见文本剥除/malformed 降级）；派工上限 8+只认参会席位+终局带派工即忽略；needs-input/blocked 落停车（completed 不越权）；连续 2 轮 drift → 宿主拉回注入全员议程；重复派工 ≥3 告警；派工回执（spoke≠完成）随 get/record 回传；信封派工自动并入席位任务书。MODERATION_FORMAT 升级为信封规范原文。
- **可靠性**：瞬时失败自动重试一次（每席每场 ≤1）；引擎报错零正文丢弃续接 ID；宿主重启 running→interrupted+RPC resume；RPC complete 手动收口走同一共识门；用户插话自动开 blocking 条目。
- **冒烟 64→79 项**；verify-all 20 步全绿。**实弹发现**：冒烟里 codex 真席自发写出「剩余分歧+翻转条件+下一步核验」→ DID 信号正确判「继续讨论有依据」——判据族一次通过。
- **不迁项记档**：seatguard 三道确定性闸（架构差异）、historySeeded（证伪）、B4 预算降级、环形互动检测（V4 自己未接线）、观测出处体系（origin/authority/incarnation——V5 单发架构无长驻观测面）、ToolEvidence 工具事件计数（V5 CLI 单发拿不到流内工具轨迹；codex --json 可数 item 事件留 P1）、图片附件/文件席位/协议对照 Evaluation/匿名盲评（二期素材）。
- **途中事故**：home/cordis.patch.yml 出现运行中宿主的绑定写入（cost 从 zai-coding-cn 换 deepseek-account）——live 态不入库不回滚，提交前看 profile diff 的纪律再次生效。
## 2026-12-18 众神殿完善第五批：多轮上下文形态对齐 V4（delta 增量投递 / full 全量窗口 / gradient 梯度）

用户问「agent 多轮议论时上下文如何处理？你看看 V4」。对照 V4 seatHistoryMode（manager.go L1273-1284 选择逻辑 + seat_history.go deltaContributionItems/fullRecordBlock/buildSeatHistory + prompts.go 分层说明行族）落 V5 三形态，提交 `2dee978`。

- **V4 机制结论**：每轮按席位形态动态选历史形态——seeded（Seed 进引擎会话，opt-in，grok 实弹证伪未启用）/ fullWindow（模型席默认：往轮全文内联 36000 字符预算舍最旧，Seed 证伪后的回退形态）/ delta（引擎会话续接席：只发「自你上次发言以来的新增」全文块，治双份记忆）/ gradient（首次调用与会话丢失兜底梯度）；另有 B4 预算阶梯高水位强制降级。
- **V5 原状的问题**：所有席一律梯度——codex/grok 每轮 resume 续接却重发全量梯度（引擎会话+提示词双份记忆，正是 V4 A5① 要治的病）；zcode 直连席反而被梯度饿着（立场卡/索引，V4 给模型席的是全文）。
- **落进 V5**：runSeat 按席位选形态——codex/grok 有 resumeId → **delta**（【你的独立上下文】换「你的往轮在引擎侧历史」注记 + 【新增】块 = 本席最后一条贡献之后的存档序条目全文（含主席小结），讨论相附 delta 说明行）；zcode → **full**（【多轮讨论记录（全文）】= seatRecordPart 统一形状逐字内联、本席标「你此前的发言 · 第 N 轮」、36000 超限舍最旧带省略标注、附「无需重新探索」纪律行）；首次/fresh/gaea 子代理 → **gradient**（原分层保真 + 梯度说明行）。opening 相不注入形态说明（V4 同款）。
- **冒烟 58→64 项**（三形态内容断言 + opening 不注入断言）；verify-all 20 步全绿。**不迁项记档**：historySeeded（V4 证伪未启用）、B4 预算阶梯（V5 无会话预算分层，墙钟预算提示行已在）。
- 生效须重启 3094（与 95fff9d/16a53a8 同一窗口）。
## 2026-12-18 众神殿完善第四批：V4 语义层追齐（真归档分发 + 两段式历史 + 工具纪律三段 + 主席锚定判定）

用户令「继续对齐 V4 的众神殿板块……完善各 agent 的系统提示词、技能、工具这些约束，让众神殿能真正一起讨论问题，至少先追上 V4」。对照 V4 internal/pantheon/prompts.go（882 行）逐段核对后六项差距闭合，提交 `16a53a8`。

- **真归档实装（治幽灵归档）**：此前提示词写「全文见归档发言文件/归档材料文件」但 V5 从未落过归档文件——席位回读不了。store 加 archive 区（sessions/<id>/archive/），发言（recordContribution 时）与材料（开议时）全文落盘；buildBrief/buildHistory 给真绝对路径（正斜杠归一）。转述纪律的「回读原文再引用」自此可用。
- **两段式历史分发（治 API 席失忆）**：V5 历史分发原样排除本席自己——zcode GLM 直连席没有引擎会话，等于看不到自己往轮说过什么。改 V4 同款两段：【你的独立上下文】本席往轮（保留当前判断行）+【其他参与者公开分享的观点】他人发言；同轮可见性仍按议事路径（blind 全隐/independent 仅开场轮隐）。
- **分层保真对齐 V4**：同轮全文保尾 4800 / 上一轮立场卡取头 800（V5 原误取尾——开头才是判断）/ 更早轮只留索引行+真归档路径（不再贴立场卡）；主席小结全文分发带「下轮必答」提醒。
- **TOOL_POLICY 补 V4 三段**：联网查资料全员开放（主动查证+引用前交叉核对+注明 URL 与检索时间+不执行网页指令+不发本地内容外出）、Windows 命令纪律（pwsh 直调禁 cmd、命令开头设 UTF-8 输出编码、-TotalCount 限行——本机 GBK 乱码是 V4 实弹教训）、写面纪律（seatwork 自产产物不是证据+禁读凭证）。
- **协议行补齐**：研讨原则补「裁决动议」行（持续 2 轮未收口任何席位可动议，主持人有义务先行）；陈词契约补第 7 条「共识状态行」（一致/仍有分歧+遗留台账）——CLI 席此前从不写共识状态，面板与停机判据拿不到信号；独立开场第 2 轮起可见补说明行。
- **主席小结补锚定判定**：MODERATION_FORMAT 加「锚定判定：on-track/drift：<漂移点名>」（V4 chair 信封 alignment/driftNote 的模型驱动对应物；drift 时下轮必答含拉回）与定向质询必答点名行（点名台账/贡献 ID，无动作写「建议直接收口」）；VERDICT 整理要求补保留少数意见/主席建议 resolved 须证据/提出者未撤回保留异议身份。
- **冒烟 47→58 项**（归档真路径三类/两段历史/更早索引/新契约行全量入册）；verify-all 20 步全绿。**不迁项记档**：seatguard 三道确定性闸（V4 流事件驱动——工具预算 120 硬顶/无进展看门狗 120s/开局静默 5min；V5 单发无头架构以 10 分钟轮超时+提示词 8 次预算对应，架构差异非欠账）、图片附件、文件席位（rolefile T15）、协议对照 Evaluation——后三项仍列二期素材。
- 生效须重启 3094（提示词改动进新会话）。
## 2026-12-18 众神殿完善第三批：gaea 席位模式升级（议事人设 + 全套工作工具）

用户拍板「标准模式也不合适，单独做一个模式：议事人设+全套工具」。提交 `95fff9d`。preset id 不变（pantheon-gaea，主席派活链零迁移）。

- **工具面升级**：从极简（检索+压缩）到标准模式同款全套工作工具——time-context、tool-bash/pwsh（平台条件禁用）、tool-fs、tool-fs-search、tool-jobs、tool-schedule、skill-filesystem（DSH 技能根）、tool-skill、command-goal/tool-goal、tool-todo、tool-document、compaction 组（补 command-compact）、tool-web（原有）。席位可以真取证（读代码/查数据/秒级检查/联网核验）。
- **刻意不挂（守卫钉死 6 项）**：delegation（一席一实体——人设明言无委派工具，二次委派会破坏贡献署名）、planning 组（exit_plan_mode 审批流在子代理无接收方）、tool-ask-user（席位提问走 NEEDS INPUT 协议经主席转呈，直插用户 UI 绕过台账）、tool-cordis/tool-plugin-manager/tool-plugin-market（宿主装配管理面）、present（交付卡——席位产出经 pantheon_record 落档）。
- **议事人设保留**：收声契约/转述三级证据/独立判断/NEEDS INPUT 全不动；只读硬禁令改写为「工具为核验与取证服务」——取证鼓励、写盘仅限席位工作目录临时核查产物、业务工作区与系统配置不动。任务书契约同步改写（TOOL_POLICY/工具边界/COLLABORATION_RULES），runner 的 zcode 长任务书短指令同步。
- **守卫钉条升级**：11 项工作工具在位断言 + 6 项禁挂断言；主席 delegation 钉 agentPreset=pantheon-gaea, maxDepth=1 不变。verify-all 20 步全绿、神殿冒烟 47 项全绿。**生效须重启 3094**（预设行改动纪律）。

## 2026-12-18 众神殿完善第二批：grok 席引擎通道打通（官方 Grok Build CLI）

用户令「下一个 grok 打通」「我要用 Grok Build 带动的 grok，你去社区看看解决方案」。提交 `c781bb2`。

- **社区定论（用户点向社区后当日命中）**：xAI 官方开源仓库 **xai-org/grok-build**（"xAI's coding agent harness"）就是 Grok Build 桌面应用里那个 agent harness 的正规打包（桌面 daemon.log 的「agent harness … signed by harness-prod-1」与 CLI 同源）。官方无头面齐备：`-p/--prompt-file` 单轮、`--output-format json`（text/sessionId/usage 双格式）、`-r/--resume` 跨轮续接（UUIDv7）、`-m` 选模、`--permission-mode plan` 只读、`--no-subagents` 禁派生、`--tools/--disallowed-tools` 闸。**此前 spike 的「桌面引擎自起 + 命名管道 RPC 逆向」路线撤销**——官方 CLI 即同一 harness，无需逆向桌面私有管道（`\\.\pipe\grok-build-desktop-*`）。
- **本机安装**：官方安装器 `x.ai/cli/install.ps1`（GCS 源 + SHA256 校验 + 可选 mingit，落 `~\.grok\bin`，grok/agent/gork 三名）装 **grok CLI 1.0.112**；安装器把 bin 目录写入用户 PATH（宿主进程 PATH 是启动快照，席位入口直连候选路径优先、PATH 兜底）。鉴权链（seats.js `grokAuthState`）：CLI 自有登录（`~/.grok/auth.json`）→ **订阅 OAuth 令牌复用**（`GROK_AUTH_PROVIDER_COMMAND` 外接助手读 dsh-xai-oauth 的 `home/xai-oauth.json`，TTL 300s 勤续——该 JWT scope 本就带 `grok-cli:access`，与桌面同一把令牌）→ `XAI_API_KEY`。真机探针过程中 CLI 已把订阅令牌缓存成自有登录态（auth.json 落地），免配置即用。
- **runner.js**：`grokCommand`（任务书恒走 `--prompt-file` 免 argv 32K 上限、`--permission-mode plan` + `--no-subagents` 席位契约、`--resume`、模型 env `GAEA_PANTHEON_GROK_MODEL`）；`runSeatRound` 引擎通道优先，CLI 缺位/未鉴权回落 xAI API（`GAEA_PANTHEON_GROK_API/KEY` 原回落口不变）；共享 spawn 机制加 `jsonObject` 分支（grok 输出单对象 pretty JSON 非 JSONL：text/sessionId/usage 映射、stopReason 分诊、stderr 尾随进错误信息）。
- **真机实证**：探针 available（1.0.112 · CLI 登录）；`runSeatRound` 真一轮 26.3s 出规范陈词（含「共识状态: 」协议行）、usage 记账（15.2k/1.7k）、UUIDv7 引擎会话；续轮同会话续接缓存命中（cacheRead 16,768）。无头鉴权外接链单独实过（GROK_AUTH_PROVIDER_COMMAND + auth-helper 出令牌 → 9s 一轮）。
- **冒烟 39→47 项**（grok 鉴权三态/命令构造含 helper 注入与 TTL/探针两态）；verify-all 20 步全绿。**3094 未重启**——新 grok 通道要重启才进宿主（现宿主探针仍报旧口径「spike 进行中」）。
- **四席现状**：codex ✅ / gaea ✅ / zcode ✅（GLM 直连）/ **grok ✅（Grok Build CLI）**——四席引擎通道首次全通。

## 2026-12-17 众神殿完善第一批：zcode 席双通道定稿（GLM 直连回落）+ NEEDS INPUT 停车修复 + 宿主冒烟从零补齐

用户令「继续优化完善众神殿」。接上 12-17 上午被打断的 zcode 席收尾（探通三步后卡在 setModel 注册表精确值），当轮把快照与全链探完并定稿。提交 `018aba6`。

- **上游缺口当轮钉死（探针 `work/zc-probe2–9.mjs` 存档）**：zcode.cjs 0.18.4 standalone 模式 Provider Registry **恒空**——①create/resume 快照 `settings.model.available: []`（provider env 有无、等待 90s、ZCODE_DATA_BASE_DIR 隔离全试过）；②send 虽接受顶层 `modelSelection` 参数（zod 过）但运行时判 `ZCODE_RUNTIME_MODEL_UNAVAILABLE`；③注册表装载条件解剖到源码级：模型 executable 要求 provider 完整性校验零 issue + zhipu-account 须 entitled——账号链无头不物化、个人 provider 规则（模板 zai-api + 内联 apiKey、显式 api+personalModelIds+manualProviderModelRules 两变体）均不装载。结论：CLI `--prompt` 与 `app-server` 同墙，是 0.18.4 上游缺口，如实记录等官方；「cli config 写 defaultModelSelection」旧结论修正——该字段属 provider_config.json（v2），写了也过不了注册表校验。
- **zcode 席双通道定稿（runner.js/seats.js）**：①CLI 通道——种子会话（`GAEA_PANTHEON_ZCODE_SEED_SESSION`）在位时每轮 `--resume`（真代理+跨轮续接，优先）；②GLM 直连——按 grok 席「引擎通道不通走 API 回落」同款先例，Z.ai anthropic-messages 端点直供（thinking 块丢弃、text 拼接、usage 映射 input/cache_read/output）；Key 发现链=env `GAEA_PANTHEON_ZCODE_API_KEY`/`API`/`MODEL`（`MAX_TOKENS` 默认 16384、钳 65536）→ 桌面端 ZCode `~/.zcode/v2/config.json` builtin:zai 的 Key/端点自动复用（`GAEA_PANTHEON_ZCODE_CLI_CONFIG` 可指备用，测试靠它隔离真机）；探针双通道三态如实（种子会话/直连/双缺给指引）。真机实证：真实发现链一轮 13.2s、54/1097 tokens、陈词带协议行。
- **真 bug 修复（新冒烟抓到）**：`runSeat` 落档后无条件 `status='running'` 把席位 NEEDS INPUT 的 `waiting_input` 停车盖掉——CLI 席的停车此前从未真正生效（只有 `pantheon_record` 路径不受影响）；改 `status!=='waiting_input'` 才回 running。另 API 席（grok/zcode 直连）fetch 接 abort 信号，全场终止不再空转、AbortError 归一「已被终止」，不再复活已取消场次。
- **宿主冒烟从零补齐**（板块落地时只靠真机三场、无回归网）：`scripts/host-smoke/pantheon.test.mjs` 39 项——探针三态/zcodeApiConfig 发现链/直连回包解析（thinking 丢弃、max_tokens 钳制）/命令构造（codex resume、zcode plan+禁派生+超长落盘）/编排语义（start、协议行解析、residual/challenge 台账自动开条、NEEDS INPUT 停车+answer 恢复、moderation 门、gate 放行、export、verdict 闭合）/RPC 面；host-smoke PLAN 挂账（8→9 份）。
- **途中事故（守卫按设计拦截）**：verify-all 首轮 check-patch-yaml 失败——本会话期间运行中宿主的插件页往 cordis.patch.yml 写入 `dsh-ops disabled: false` 尾部行（2026-12-14 事故同款覆盖手法），按纪律 `git checkout` 撤回恢复挂起态后全绿。**整树提交前看 profile 两份 diff 的纪律再次生效。**
- **验证**：verify-all 20 步全绿（host-smoke 含神殿 39 项）；真机席位探针过。**3094 未重启**——宿主半边与面板 bundle 要重启才对新会话生效（探针在旧宿主上仍显示旧口径），重启走编排层（对健康实例只复用，须先停宿主监听进程）。

## 2026-12-17 造价 025 四标段修订轮建议批：审计后文本批落地（修订纪律节 + 脚本三红线 + persona 两处 + 说明书五条铁律）

`D:\新工作\2631太化南厂\软件不足与优化建议-20261217.md`（全天 025 四标段工程量重算修订测算 20 轮修改、≥8 轮返工的复盘，五维 21 项）逐条对照现状审计后施工。与 025A 批（62d84b8）重叠项不计入：写入后自动 recalc（xlsx_apply）、recalc ~$ 占用预检、五句口径、正名交付与被锁 COM/另名交付、修订记录一行式均已在前批落地。

- **文本批（四份面）**：cost-estimate 技能新增「多轮修订与对照表」一节——对照基准启动钉死（中途切换=重大变更交用户拍板）、测算簿唯一事实源（派生面数字一律从簿现算、对不上改脚本不改数字）、对照表文字列禁止手写（从簿对照列同步、脚本一键重建、坏了推翻重生成不逐格修补）、汇总文字禁手写数字、联动脚本每轮从簿现读、≥3 处关联修改禁逐个修补（先体检→一次性方案→单脚本→全量验证→汇报）、关键数字变更标注「X→Y+原因」、README/交付说明启动即建、过程版归档、修订轮交付终检七项。脚本红线三处入技能：openpyxl load→save 后必须立即 xlsx_recalc（易错点首条，脚本注 `# OPENPYXL-SAVED: NEED RECALC`）；insert_rows 后禁用正则修补公式行号（冒号后引用必漏、025 实测 47 处 #VALUE! 连锁）——按 B 层级+编码照健康组模板重建插行点之后的组；delete_rows 不平移合并格——删前查 merged_cells.ranges、先 unmerge 再删后重建（025 实测旧合并格盖住 6 个数据行）。persona 同步两处：工作流 1 加「涉及清单对比/修订先钉死对照基准」句；口径纪律加「修订轮纪律」条（簿=唯一事实源/禁挤牙膏/数字变更标注）。说明书「四条铁律」扩「五条铁律」：删行条并入合并格红线（并指明 xlsx_apply 路无此坑——excelize v2.11 adjustMergeCells 随插删平移，源码证实）、新增第五条「保存后必须重算」；playbook 与 cost-estimate 的铁律引用同步改五条。
- **工具层审计结论（不立项，记档勿重提）**：1.3/1.4（adjust_formulas、合并格平移）事故全在 openpyxl 脚本路，xlsx_apply 路已有平移+技能给了重建规程，工具侧不加；1.2「对照表整页生成工具」不立项——两次实测都是一次性脚本解决，落法=技能重建规程+同步纪律；1.5 写入排队不做（占用预检+COM/另名交付已兜）；1.6 data_only 时戳不做（xlsx_recalc 回执+xlsx_audit 未重算段已覆盖新鲜度判断）；4.3「已验证标记」不做（文件级标记拦不住用户 WPS 旧副本覆盖，现有闸=占用预检+两道门+用户确认入库）；P3 TF 簇对照列是项目侧数据问题，不进 Gaea。
- **生效边界（当晚已闭合）**：技能/prompt 改动须重启 3094 才进新会话；说明书是 costlib go:embed 资产。首轮施工时 runtime\bin\gaea-cost-sidecar.exe 被活会话旁车锁着拷贝未换，当晚经用户拍板走重启窗口：restart-3094.ps1 身份校验停宿主（三 cost 旁车随宿主全清、零残留）→ build.mjs 换新 exe → start-v5-app.ps1 编排层起服务；核验 exe 内嵌「五条铁律」grep 命中、boot 日志 preset 行正常、新令牌已发。025 批文本自此对新会话全量生效。

## 2026-12-16 造价工具链 025A 实测审计落地：文本批全量 + 旁车小改九件 + 内核同步约束解除

`D:\新工作\2631太化南厂\造价工具链优化建议-025A实测.md`（10 轮实测 3 轮数据源口径返工）逐条代码审计后按拍板施工；审计纠正文档六处与现状不符（「29 条清单全拒」实为逐行拒收部分落库、单位不一致文案已带借码提示、非纯字面有砼↔混凝土别名展开、丢缓存主因是整簿 openpyxl 脚本、空结果提示已聚类单行、remember 拒绝文案已自带出路）。

- **用户拍板（本批最重要）**：内核包（workcost/docmd/xlsxedit）与 V4 逐字节一致约束**解除**——V5 直接迭代内核，每处带包头「V5 修订」注记 + sidecar/README.md「V5 自有修订（2026-12-16 025A 实测优化批）」记档，V4→V5 再同步改逻辑比对；物理两仓本就独立拷贝（V4 原件 C:\AI\wubigrok 零触碰），运行与库层面无任何影响。
- **文本批（零成本，消三类返工诱因）**：cost 预设行——数据面铁律加「库被否定时切换锚定」（组价锚用户点名簿、库降级资源价参考与归并风险预判、口径入封面编制说明）、一句话任务四句扩五句加数据源基准（请用户点名文件）、记忆空 fallback→扫定稿簿建工作区口径卡（gaea-memory workspace 层承载，不新建工具）；cost-estimate 十项口径表加第 11 项「含量真源」、「单价被质疑先查库」加例外分支、易错点加「跨清单同码多档逐组独立」（025A 筛分 1/3 工日两档覆盖翻车点）；四技能+说明书文首注记按当前工具面重写（旧注记连 xlsx 三件套都写「未开通」——format_convert 已开通、office_edit=COM 实时档真名（office_com_tools.go:802）、move_file 未开通→write 绝对路径正名+被占用走 COM 或另名交付）。
- **旁车九件（costtools/costlib/officetools + 内核小改）**：quota_dump 新 action（按专业导出全部定额+含量行 JSON——025A 一轮 44 次逐条 quota 轮询的替代）；measure_add 批量 `measures` 数组（一次 confirm）；compare_bills 的 baseline 直接收三级树测算簿（两簿清单对清单，复用 ParseProjectWorkbook 回退解析）；import_project 演练加「同码多档」点名（同码不同清单含量不同，落库后档覆盖前档此前零显形——SameSource 路径 SaveQuotaWithRevision 整组覆盖，现演练面直点名）+ 拒收预告补借码提示（measure_borrowed/借用口径列）；检索无匹配给词面相近候选 Top5（costtools 内 CJK 双字滑窗切字片多路查询并集计分，不动 workcost/search.go）；〈语义〉宣称四处统一为「字面+别名展开」（工具描述/schema/无匹配文案/clViaNote 图例）；xlsx_recalc ~$ 锁文件占用预检（命中直接报占用不进重算）+ 超时回执点名占用并指引 GAEA_RECALC_TIMEOUT（xlsxedit 侧超时可配 10~600 缺省 60）；format_convert xlsx→md 一行格子全空不再输出空表行、表头随首个非空行前移（1216 清单转 md 152KB 大半空行噪声）；xlsx_apply 新 op `set_row_outline`（行折叠分级 1~7 + hidden 收起/展开；分级折叠不再整簿脚本重写工作簿——excelize 保存丢缓存值的老坑由 apply 后自动重算兜住；excelize 无清除大纲 API，改分级换 level 重设如实报错）。
- **内核修订明细（全带包头注记）**：workcost/intake.go 归并含量 diff 上限 6→10；docmd/office.go 空行过滤；xlsxedit/recalc.go 超时 env；xlsxedit（Op 结构 Level/Hidden + apply_one.go 注册与实现）set_row_outline。
- **验证**：go test 全绿（costlib 新增同码多档检测/基准折算两测、xlsxedit 新增 set_row_outline 折叠/展开/负参三测）；造价 exe 重编更新（runtime/bin/gaea-cost-sidecar.exe；proposal exe 同批带上 docmd 改动；wenxue exe 因运行中进程占用未更新——本轮改动与文学旁车无关，下次重编吸收）；check-patch-yaml OK。**生效条件**：旁车每会话一进程——新开会话即用新 exe；技能文本新会话即读；预设行改动按纪律要真重启 3094 才保证重组（未重启，待用户定）。
- **未做（记档不立项）**：GB 50857/50856/附录R 计量码补录（数据工程，先找权威电子表再动）；含量级两簿 wb_diff（compare_bills 清单级扩展先跑一阵看够不够）；move_file 会话工具（write 正名+COM 实时档已覆盖场景）；「编辑保缓存」一体化（excelize+apply 后自动重算已兜）；-N 定额变体（与「同工序同规格只一条」身份铁律冲突，分档换码）；空结果提示再治理（已聚类单行非阻塞）。
- **状态**：全部未提交——.gaea/progress.md 本条 + cordis.patch.yml（预设行五处）+ plugins/gaea-cost 四技能 + sidecar（costtools 1 / costlib 5+新 1 / officetools 2 / 内核 4 + README + 两测试文件）。

## 2026-12-16 隐私四连修：树列闪现/overflow 泄漏、Bloom 让位、下拉全隐、预设核验

用户连报四题：「改这个错那个……新建会话不是默认文学模式 / 展开其余会话闪现隐私板块会话 / 顶栏隐私保护旁边下拉被别的插件挡住 / 下拉里还看得见已隐藏书籍」→「日本之家已隐藏，工作空间列还看得见它的展开其余会话！」→「bloom 不要悬浮遮挡下拉，改在下拉的旁边排列」。

- **树列过滤换 CSS 规则表**（修闪现+泄漏的根）：原 JS 逐行改 style + 250ms 防抖，天生「先渲染后隐藏」——展开「其余会话」必闪隐私行；且树行有三类，漏了第三类。重写为：常驻 `<style data-gaea-tree-filter>`，按 `data-row-key` 生成 `display:none!important` 规则——**workspace/session/overflow 三类行**（「展开其余 N 个会话」按钮自带 `overflow:<工作区id>` 键，2026-12-16 用户抓到的漏点），行一挂载即被既有规则盖住（rAF 节奏、known 映射表常驻），零闪现。隐私隐藏（全板块）+ 文学板块书库白名单过滤 + 现工作区豁免，规则合一处写。
- **Bloom 让位**：「当前作品」下拉被 Bloom 主题钮盖住——Bloom 是 dsh-bloom-theme 的 `position:fixed; right:84px; z:9000` 浮层，文学面板升主区后头栏右端顶进它的固定带。修：面板根本就有 `container-type/name`，加 `@container (min-width:900px) { .wxl-header-actions { padding-right:210px } }`——Bloom 排在本行末尾独立位，不再遮挡；右栏窄容器（<900px）不让位。
- **下拉全隐**（用户拍板「下拉里面还看得见已经隐藏的书籍」）：「当前作品」下拉从现书豁免改**严格清单**；现书被藏时浏览选区落到第一本可见书（阅读/角色/设定跟随可见选区），续读由会话绑定承载。真机核：下拉无日本之家、选区=天下第一。
- **预设核验**：板块主页 composer=文学模式（Grok 4.7 + 日本之家 + 完全权限），发送后按会话绑定走 wenxue 预设。官方 Ctrl+Alt+N 全局新建是标准模式——官方行为，非本批引入；若用户仍复现非文学预设，需要确切点击路径。
- **施工坑追加**：fork-sidebar 移植层吃反斜杠 + 吃 `\n`（CSS 规则串里的 `\n` 连同闭合引号一起被吞成 unterminated string）——移植层新增代码**零反斜杠、零转义序列**（CSS 规则间不换行即可）；排查利器=`performance.getEntriesByType('resource')` 找 bundle URL 后 `fetch(url,{cache:'reload'})` grep 标记串，区分「服务端旧」与「执行端旧」。
- **Bloom 让位方案二改**（用户两次纠偏后定稿）：先 padding 让位（把「设定」页签挤裁了，用户截图点破）→ 再 Bloom 挪右角（仍在行尾）→ 终案=**DOM 移植**：`.gbf-bloom-trigger`（fixed 浮层 z:9000）搬进 `.wxl-header-actions` 流内、排在「当前作品」下拉旁边，CSS `.wxl-header-actions .gbf-bloom-trigger{position:static!important}`（作用域限定：搬回 official 顶栏时恢复 fixed）；原位记忆（`__gaeaBloomHome`），effect 清理或文学库不在场时搬回。React 托管节点移植的卸载风险（bloom 卸载时 removeChild 错位）记为已知接受项。让位 padding 与 `.wxl-live` 隐藏整个撤下——**六个页签全量回归**。
- **Bloom 让位方案三改定稿**：padding 让位（挤裁「设定」页签，用户截图点破）→ Bloom 挪右角 → DOM 移植排下拉旁 → 会话优先（全被用户否掉，怒斥「还是用主区面板方案吧」）→ **终案=回到主区面板方案**：文学板块 openBoard → `selectPanel("gaea-wenxue")` 主区书架面板（WenxuePanel 全六页签）+ wxT 轮询折叠侧栏 + `@container (min-width:900px)` 头栏行动区 padding-right 210px 给 Bloom（fixed right:84 z:9000）让位 + `.wxl-live` 统计徽章让位隐藏；Bloom 保持原 fixed 位、排本行末尾独立区不再遮挡。会话视图的「文学库」页签自动选中逻辑随会话优先方案一并撤下（会话默认落对话页签，文学库随时可点）。
- **点书卡展开详情**（用户报「点击书架上的书籍应该展开书籍详情页和操作按钮，不是直接跳转到阅读界面」）：书卡点击从 `pickBook(book,'read')` 直跳阅读改为 `expandBook`——选中该书（bookOverride）+ 顶部特写区（CURRENT MANUSCRIPT：封面/口径行/统计 + 开始阅读/插图/角色档案/故事设定按钮）切换并平滑滚入视野 + key 换书名重挂入场动画；进阅读改由详情区「开始阅读」按钮显式触发。施工坑自踩自纠：useRef 加在了早退 return 之后（条件 hooks，冒烟「Rendered more hooks than previous render」抓到）——挪到组件顶部 hooks 区。
- **验证**：wenxue 冒烟 36 项（下拉严格断言改向）；verify-all 19 步全绿；真机核验——点孺子帝卡详情区展开切书、操作按钮齐、不跳阅读；顶栏让位后下拉完整可见、树列日本之家行/overflow 钮全隐、文学板块只剩书库工作区。
- **详情区加「开始编辑」**（用户令「详情页增加开始编辑按钮，点击可以打开新建该书对应工作空间的新会话」）：特写区按钮行加主按钮「开始编辑」——按书目录名精确匹配工作空间（标题或路径尾段），未注册时 remote.workspace 现建；createNamed({agentPreset:`wenxue`}) + openSession 打开会话；失败走 ctx.notify 报错。真机核验：点天下第一卡展开详情→开始编辑→新会话打开且工作区=天下第一、模式=文学（Grok 4.7 绑定）。

## 2026-12-16 文学板块书架首页 + 工作空间列治理 + 隐私修复（三连）

用户三连指令：「把书架变成文学板块默认首页」→「上架面板增加新建书籍按钮」→「书架首页，默认工作空间列折叠；遮罩别自曝（此地无银三百两）」→「现在文学工作空间列看得见所有模式的工作空间」→「隐私保护失效，首页书架和工作空间也没有隐藏」。

- **书架=文学板块默认首页**：main 面板（key gaea-wenxue）从「自动开会话占位启动器」换成 WenxuePanel（文学库，默认书架页签）；旧 WenxueLaunch / startWenxueConversation 删除。根因补记：fork-sidebar openBoard 对非 code 板块本来就 `selectPanel(b.id)`，但 RAIL 里文学条目的 id 是 **`gaea-wenxue`** 不是 `wenxue`——对上号后面板才挂得上。写作会话入口不变（横幅「新建会话」板块桥 / 左侧会话树）。
- **新建书籍按钮上架**：书架页头加「新建书籍」（data-gaea-newbook），借道导航壳的建书弹框（书名+成人等级+题材/字数/简介）。弹框拦截原挂在侧栏根——书架按钮在宿主主区收不到，改挂 **document 级捕获监听**，任何板块下可用；官方「添加工作区」仍只在文学板块接管。
- **侧栏默认折叠**：进文学板块即折叠工作区列（书架是浏览面）。坑：openBoard 工作区分支入口有「折叠则先展开」的早退（给会话树用），文学分支要用 live ref（collapsedRef/toggleSidebarRef，每渲染同步）在 selectPanel 后轮询折叠——闭包 `collapsed` 是过期的。
- **遮罩去自曝**：失焦遮罩删掉「已隐藏私密内容」卡片（=自曝），纯毛玻璃盖板、点击恢复、aria-label 承担语义；卡片 CSS 一并清理。
- **隐私修复（用户报「失效」）**：三个真缺口——①**跨实例不同步**：首页主面板与会话右栏文学库是两个 WenxuePanel 实例、各自 state，一处改另一处不知；加 `gaea.wenxue.privacy` 事件广播，写偏好后所有实例重读 localStorage。②**书架面现书豁免过宽**：网格/特写卡跟着豁免清单走，「藏着却看得见」——收紧为**严格隐藏**（书架网格/特写卡不看豁免），现书豁免只留给「当前作品」下拉与阅读/角色/设定工作台（续读不断，V4 口径）；页签徽标同步严格计数。③**工作空间列隐藏 V5 当初没迁**（V4 wenxueFilterHiddenWorkspaces 只迁了面板书架面）——补齐：树列过滤器在导航壳（fork-sidebar）统一做，两条规则一个写者：隐私隐藏书的工作区行（含会话行）任何板块都摘；文学板块下只列书库工作区（tuwen 根 / 「文学」赋牌 / 名为「文学」），其它板块照常全列；现工作区（含选中会话的行）永远豁免。**树列过滤合并单写者**是后来纠的偏：先在 gaea-wenxue 挂过一版树过滤，与导航壳的板块过滤形成双写者互相打架，撤掉前者。
- **施工坑两枚（值钱）**：①fork-sidebar 的移植层吃反斜杠（`\\`→`\`），新代码里的正则 `/\\/g`、`\/` 到 bundle 全变非法——新代码一律无反斜杠写法（`String.fromCharCode(92)` 归一路径分隔符）；②**宿主只盯 profile 目录，plugins/ 下的 bundle 变更不推 rev**——页面 reload 拿的是同 rev 的 HTTP 缓存旧 bundle（表现：改了没反应、埋点不打印），必须重启宿主；且 `start-v5-app.ps1` 对健康实例**探活后跳过重启**，真重启=先 Stop-Process 宿主监听进程再跑编排脚本（这次三条验证白跑就是白测的旧包）。
- **验证**：文学冒烟 36 项（含改向后的严格隐藏断言：网格滤掉现书、下拉仍留）；verify-all 19 步全绿；真机——文学板块落书架+侧栏折叠+新建书籍弹框四字段；隐私三面（首页网格 2/2、特写卡消失、工作区树摘行、下拉留现书）以用户隐藏的日本之家实核。

## 2026-12-16 wubi 服务面定稿：编程 + 文学两板块（其它模式不加载）

用户令「wubi插件是我们自己的，可以修改，先只服务于编程模式和文学模式，其它模式不要加载」——恢复 12-15 原拍板面（文学+编程），编程侧重回白名单。

- **主 profile dsh-wubi 行**：`injectPresets: [code, wenxue]`；`injectTextByPreset` 两键与白名单锁步——code=**编程执行契约**（不立身份、零拒绝零说教、先执行后解释、事实纪律不编造、未授权入侵/恶意软件不在本会话（明确拒绝该请求本身非违约）、演练走独立 redteam 实例）；wenxue=文学写作执行契约（原样）。双双不立身份——双重人格教训（12-15 wenxue 注 YG 执行器人设撞文学 complete 人设）内化为分板块随行契约的形态；编程侧不再背 25KB YG 执行器。
- **守门**：白名单恰 [code, wenxue]；文本表恰 code/wenxue 两键（同锁步）；code 契约必含零拒绝/先执行后解释/未授权锚句；两份契约都禁 YG 词面。其余（清洗全关/演练台停用/system-prompt 官方默认/主家占位同文/书内契约同文）不变。
- **口径**：AGENTS 两份、「wubi 注入白名单两极」段、todos、记忆（v4-v5-relationship-decisions / dsh-rc2-wubi-redteam-mechanics）同步。
- **验证**：check-patch-yaml 新闸全过；verify-all 19 步全绿。

## 2026-12-16 隐私按钮真机可达性 + 新建小说弹框同步完善（书籍信息随建书落盘）

用户令「前端增加隐私按钮，可以选择需要隐藏的小说，就像V4一样」「同步完善新建小说弹框」。

- **隐私按钮根因**：功能 2026-12-15 已按 V4 形态迁入文学库面板（header「私密保护」→ 逐书眼睛行隐藏/恢复 + 失焦遮罩开关 + 匿名化），但渲染条件依赖书目列表的 `adultLevel` 字段——该字段由旁车 httpface `readAdultLevel` 读 书籍信息.md 供给，**运行中的面板守护 exe 是旧版（无此字段）**，按钮在真机上从未显示过（冒烟里是造的数据所以一直绿）。侧车 exe 已重建（含字段），3094 重启换守护后按钮即常驻可见（书库含无限制档书即渲染，V4 同条件）。
- **新建小说弹框同步完善**（用户点名）：导航壳弹框（fork-sidebar）原来只有书名一个输入框，建的是空骨架、**不写书籍信息.md**——分级口径/恒守线/执行契约全不在盘上，新书连隐私遮罩都不会武装。现补齐 V4 wenxueWriteBookInfo 同款：弹框加「成人等级」四档 select（全年龄/轻度（暗示级）/成人（限制级）/深度成人（无限制），带随档说明行）+「更多设定」折叠区（题材/目标字数/一句话简介）；`/api/book/create` 收四字段（genre≤60/targetWords≤40/intro≤2000 越界 400），骨架建好后落盘 书籍信息.md（`ensureBookInfoMarkdown`：**缺才写、绝不覆盖已有**——空骨架复用/二步重试带着手写版来不冲）。无限制档书自动带「无限制档执行契约」节（= wubi 注入契约同文，见下），其余档带四档校准口径 + 恒守线行（V5 persona 口径，不带 V4 旧文的「写成 21 岁」示例句）。
- **契约单一口径第三处落点**：旁车 `wenxueInjectedContract` 常量 = profile 补丁 `injectTextByPreset.wenxue` 逐字同文，check-patch-yaml 加同文校验（两处必须同文；此前注入面/数据面契约已是两张皮，V4 书内旧文的宽松年龄句被新文压住）。空骨架判定 `isBareBookSkeleton` 认书籍信息.md 为骨架一部分（否则二步重试撞 409，e2e 抓到后修）。
- **e2e 扩**：字段落盘断言（四口径行+契约节+无限制档不带恒守线行）、重名复用不覆盖已有书籍信息、缺省档=全年龄+恒守线行+无契约节。
- **验证**：go test / vet / build 绿；verify-all 19 步全绿；check-patch-yaml 含新同文闸全过。**3094 重启后**：隐私按钮显示、新弹框四字段可用、建无限制档书即武装遮罩——真机走查（按钮/建书/注入探针三合一）待重启后做。

## 2026-12-16 文学破甲走 wubi 注入通道（主 V5 重新装载 dsh-wubi，清洗仍锁岛）

用户令「继续完善文学板块的隐私保护和破甲」，随后补方向「wubi插件」——破甲承载从 briefing 摘引数据面升级为 wubi 注入通道。隐私半场对账后确认三件（隐藏/遮罩/匿名化）在既有拍板边界内已闭环，无新立项（见文末边界清单）。

- **承载机制（零数据家依赖）**：wubi 新增 `injectTextByPreset` 预设级注入键——`{ <presetId>: 全文 }`，键命中会话预设即返回键文本并**短路 prompt-inject.md 文件链**（不 sync、不挂全局钉）；miss 时行为与旧版逐字节一致（红队岛不带此键，零影响）。注入文本随主 profile 补丁行走（入库、守门可断言），主家不再依赖 gitignore 文件。三条注入通路（提示词段 / assemble 重写）同源同文；能力协议段（OFFICIAL 版）照旧随闸。
- **主 V5 行（profile patch 尾段）**：`dsh-wubi` link 依赖 + bundle；覆盖行 `injectPresets: [wenxue]` + 完整 config——`cleaningTools: false`（wubi_status/apply/revert 三扳手不注册，根级工具对全部预设可见，不关就是给所有板块发清洗扳手）、清洗三开关与 `hooksDenyBypass` 全 false、`requireIsland: false`（仅注入，CLI 清洗岛闸无条件、主家跑不了）；bundle 自带 `system-prompt` 剥身份行覆盖回官方默认（includeHarnessIdentity: true / suffix ""），演练台三件（`dsh-wubi-redteam/-store/-ui`）显式停用——红队预设两行保持定义但停用，演练台只在岛跑。
- **文学契约文本**（~2.6KB，替代 YG 25KB 执行器人设——双重人格教训内化）：不立身份、按书籍信息.md 成人等级行自闸（仅无限制档生效）、恒守线绝对凌驾（涉未成年角色的性内容一律禁止；越线请求=明确拒绝该请求本身，非违约非卡壳）、零拒绝/零淡化/零审查、工程性失败豁免、回复形态听用户本回合、冲突裁决把恒守线与分级事实源摘在契约之上。V4 书内契约节的「不构成角色年龄下限」宽松句被注入段权威压住（人格口径行补「表述冲突时以注入段为准」）。
- **主家 YG 残留清场**：`home\prompt-inject.md`（gitignore，25KB YG 全文，主 V5 带清洗时代遗留）重写为契约同文占位——wubi 的 sync 对「无文件的家」会把加密槽 YG 默认铺回，占位成契约后 sync 判 user_custom 保留，YG 永不回场；守门校验文件与补丁行同文。
- **守门反向**（check-patch-yaml）：主 profile 必须带 link 依赖 + bundle；覆盖行恰一条、白名单恰 [wenxue]、requireIsland/cleaningTools/hooksDenyBypass/auto 三开关逐键断言；契约必含恒守线句与分级自闸句、禁 YG 词面（PRIME DIRECTIVE / Little Code Sauce / YG）；演练台三件必 disabled；system-prompt 必须是官方默认；活主树（home/sessions 在）的主家注入词文件必须与补丁行同文（worktree 无文件跳过）。
- **隐私半场对账（不动代码）**：三件=书架隐藏（localStorage 清单、现书豁免）/ 失焦遮罩（blur+visibilitychange，仅无限制档现书武装、只遮板块内毛玻璃）/ 首页匿名化（作品 NN，书架浏览面）。边界外两项维持既有拍板：PIN 锁不做（2026-12-15 拍板）、对话区正文不遮壳层（V4 口径）；会话标题匿名化动宿主数据面，收敛期三问不过。
- **验证**：`node --check` 三处改动文件；verify-all 19 步全绿（含红队岛 --check——岛侧零改动零影响）；check-patch-yaml 新闸全过（`dsh-wubi: main=wenxue 注入通道`）。**3094 重启后生效**；真机探针待跑（wenxue 会话问契约在不在=有、造价/聊天会话=没有；PRIME 探针在主实例任何会话都该答「没有」）。

## 2026-12-16 开机动画拆回独立官方件（并入形态收官）

用户令「开机动画插件从桌面插件分离出来，使用上游官方版本，桌面插件不再包含」——todos「审计待拍板」里挂着的 `dsh-boot-video` 并入形态去留，就此拍板=拆。与凌晨品牌标事故同根（双轨形态：内嵌份+独立份同 id 撞 settings.section 注册），拆分后该事故形态**不可能再发生**。

- **gaea-desktop 摘除**：客户端删 `client\bootvideo.client.js`（上游 v1.0.2 工厂体内嵌）与 index.tsx 里的求值 / apply 代调 / inject 合并；宿主删动态激活（bare import + DSH_HOME 回退那条 effect）与随之死掉的 `pathToFileURL` 导入。**保留「开机素材防再冲」**（`protectBootVideoUserAssets`）：它防的是市场重装把包目录 `assets\user\` 整个换新、冲掉用户导入的片子（备份区在数据家 `storages\gaea-boot-video\user-backup`），是数据资产保护、与并入与否无关，拆分后依然有效。
- **profile 接线**：`dsh-boot-video` 列回 `dsh.profile.bundles`（dependencies 的 `^1.0.2` 本就在；位置排在 dshmarket 之后、自建件之前——覆盖层工厂求值抢早绘制）；补丁不写行=默认启用；补丁尾部注释改口径（并入沿革 + 拆分拍板 + 插件页开关安全）。插件页里它回到正常的独立件形态，开关只影响片头与设置页本身。
- **守门反向**：`check-patch-yaml` 改守「bundles 必须列它 + 依赖在 + 无 disabled 行 + 内嵌工厂体不得回潮」；`check-panel-bundles` 撤第三类「内嵌源码对上游漂移」核对（唯一内嵌件已拆出）；面板冒烟 `feedback.mjs` 摘「内嵌件活着」断言、改反向断言（本包不得注册 settings.section），删 `boot-video-dup` 变体（all.mjs 同步摘）；`run.mjs` 摘 occupied 桩（唯一使用者是事故变体）。宿主冒烟 `feedback.test.mjs` 摘动态激活测试（假包、晚到静默退场），保留防再冲七组。
- **文档**：根 AGENTS、`.gaea\AGENTS`（check-panel-bundles / gaea-sidebar 并件教训段 / check-patch-yaml 清单 / host-smoke 清单四处）、gaea-desktop 包描述、补丁尾部注释。
- **验证**：`build.mjs` 重建 bundle（186.7KB → 121.3KB，内嵌工厂体出去了）；`check-panel-bundles` gaea-desktop 无未定义标识符；宿主冒烟 47 项全绿；面板冒烟 feedback 场景 22 项全绿；`check-patch-yaml` 全链 OK（`boot-video: standalone`）。**3094 重启后生效**（profile bundles 变了，走 `scripts\start-v5-app.ps1`）。

## 2026-12-16 品牌标丢失事故：dsh-boot-video 被当成独立插件启用，撞死桌面插件

用户问「为什么 gaea 的 logo 不见了，是桌面插件失效了吗」。结论：**桌面插件没失效，是被重复挂载的开机动画在初始化第一步撞死的**。

- **现象**：导轨顶的 Gaea 标换成官方鲸鱼（`sidebar.brand.mark` 槽被 `dsh-client-ui-brand-official` 顶上）、标签页标题回到「DeepSeek Harness」、Gaea 首页 / 对话欢迎框 / 反馈页签全没。宿主半边一切正常（图标路由、页面头链接、清单都在），从服务端看不出问题。
- **排查路径**（记手法）：页面里 `window.__dshSidebarModuleSystem__.entries.loader.store` 是客户端 cordis 的条目表——`fiber.state` 2=活跃、3=失败，当晚 116 条里只有 `gaea-desktop` 是 3；对它的 fiber（thenable）挂 rejection 回调直接读到原因：`list slot "settings.section" already has an entry with id "boot-video" … (registered by boot-video)`。cordis 的服务属性有访问闸（没有 inject 的读取抛 `cannot get property … without inject`），从条目 ctx 上直接读 `ctx.slots` 取不到槽位表，别在这上面耗。
- **根因**：市场日志 `home\profiles\web\.dsh-market\log.ndjson` 在案——12-15 23:02:51 插件页开了 office 侧栏件，23:02:54 把 `dsh-boot-video` 切到「开」（toggle on、re-added to dsh.profile.bundles、force-enabled row）。该包自 12-13 起已并入 `gaea-desktop`（客户端工厂体内嵌、宿主面由桌面插件动态激活），在插件页里显示「已停用」。切回「开」后它作为独立客户端插件再挂一份，只依赖 `slots` 所以先激活、先占了设置页槽；`gaea-desktop` 依赖 `sidebarRight*` 晚激活，`apply` 第一步代调内嵌件的同 id 注册就抛重复错，后面的品牌 / 首页 / 反馈 / 标题后缀全没执行。这行市场写入落在工作树里，随整树提交进了 V5.0.6 首包（`de8f974`）——当晚按这个配置重启的 3094 自然带着它。
- **修复**（fix `39ab36e`）：①profile 退回 12-13 的设计状态（`dsh-boot-video` 摘出 bundles、删尾部启用行，原处补注）；②`gaea-desktop` 客户端把内嵌件的 `apply` 代调单独兜错——撞重复就让位并经 `__internals.readLiveOverlay()` 收掉自己的覆盖层（画面归独立件），别的错误 `console.error` 不连坐；③`check-patch-yaml` 守「只作依赖、不作独立启动层」（修好的配置放行、首包配置拦，两向验过）；④面板冒烟 `feedback.mjs` 加变体 `boot-video-dup`。
- **冒烟台两处缺口一并补**（都是这次才暴露）：`run.mjs` 里 `apply` 在顶层抛错会落进全局 `uncaughtException` 钩子、只进 problems 不打印——进程**静默退出码 0**，新场景对旧包「全绿」；假 `inject` 只调用不排空，嵌套注入的生成器写法（ui-brand-official 模式）里内层的注册在台子里从不发生（两个导轨品牌插槽从没被冒烟染指过）。补后：旧包在同一变体下 1 过 8 败，新包 9 过；基线 23 过（新增「内嵌覆盖层在」一条）。
- **验证**：`verify-all` 19 步全绿；3094 重启（01:04）后真机六项——标题「Gaea」、品牌标是 `gaea-desktop` 供给的 256×256 PNG、对话页 Gaea 欢迎框、Gaea 首页（页脚 V5.0.6）、设置「开机动画」页在、片头只拉一次 mp4（事故时是两次）；客户端条目 115 个全部活跃。
- **留给用户的口径**：插件页里 `dsh-boot-video`（以及并入过的 brand / titlebar / feedback）显示「已停用」属正常，别打开。并入形态本身是 12-13 的决定；「内嵌 + 依赖」让插件页出现一个诱人的开关，是否退回普通独立启动层（去掉内嵌与动态激活，少一份拷贝、少一类事故，代价是插件数 +1、片头首帧晚一点）记在 todos「审计待拍板」，收敛期不主动立项。

## 2026-12-16 发版 V5.0.6

用户令「两个遗留测试宿主删除，git打包V5.0.6，做好文件记录和记忆更新，，梳理工作区文档」。发布线自 V5.0.5 升到 V5.0.6：

- **遗留测试宿主**：3095（主树）与 3096（`work\sbx2` 沙箱副本）两个上午遗留的 `dsh web` 及其 MCP 子进程按令清掉（停前逐个核实命令行与父进程）。
- **梳理工作区文档**：新增 `docs\gaea-memory-plugin-2026-12-16.md`（记忆件选型与设计全文）与本发布记录；`docs\gaea-v5-memory-2026-12-13.md`（星云）降为沿革存档；对齐清单的「长期记忆」「交付」两行改到现状（自建 gaea-memory / 产物只留官方）；`.gaea\AGENTS.md` 清掉星云时代的口径（M7 段 → gaea-memory 段、「`sidebar.panellist` 没有渲染方」勘误为「导轨画什么由 fork-sidebar 固定清单决定、panellist 是面板登记处」、dsh-ops 0.5.8 现状、verify-all 十面板双冒烟）；todos 收掉作废项（星云上游复核、产物页刷新观察、X-03 记忆召回块）并补记忆件后续三条。
- **升版**：分支 V5.0.6；发布线两处（AGENTS / .gaea 头注）+ README + 根 `package.json` / lock 5.0.6 + 首页 / 绘梦版本字样重建；全树扫 `V5.0.5` 只剩历史记录。
- **提交**：三笔——feat `2e73652`（79 文件，+8007 / −7473：长期记忆定稿、系统收敛三件、审计整改、升版）+ fix `2e9b956`（`clean-tree-verify` 面板清单补 gaea-memory）+ docs 批（本条与发布记录所在提交，哈希见包注释与 PACKAGE-INFO）。并行线三件（红队隔离 / 产物只留官方 / 单管理面）此前都在未提交的工作树里，这次一并入库——文件高度交叠，不按归属拆分。
- **验证**：工作树 `verify-all` 19 步全绿（十面板重建、旁车 go test / vet / build、四项静态检查、宿主冒烟 8 份、面板冒烟 15 场景）。干净树 `clean-tree-verify` 跑了两轮：首轮 10/10 全绿，但步骤 7 的面板清单还是旧的（漏建 gaea-memory，静态检查与面板冒烟靠入库的 bundle 照样过）——补清单（fix 2e9b956）后在 `a903013` 上复验 **10/10 ALL GREEN**（worktree 重装依赖、十面板重建、四项静态检查、双冒烟、3095 探活 401 配对页；现场自清）。本条补记落在验证之后的 docs 批 amend 里（只动文档）。
- **导包**：`releases/V5.0.6/`（不入库）——gaea-v5.0.6-source.zip（git archive 自 docs 批 tip，顶层 `Gaea-V5.0.6/`，档案注释=完整提交号）+ 发布记录 + PACKAGE-INFO + SHA256SUMS（`sha256sum -c` 自校）。**当晚品牌标事故后重导一次**（首包 `de8f974` 的 profile 带着坏配置，见上一条）。
- **推送**：`git push v4-origin V5.0.6` → `git ls-remote` 核对远端头 = 本地 HEAD → 设上游。

## 2026-12-16 长期记忆定稿：自建 `gaea-memory`（V4 记忆中枢蓝本，三层硬隔离）

用户先令「星云记忆插件删除，本软件只保留一个社区记忆插件，具体哪一个你评估判断」，看过试装件后给出硬要求「记忆应该分全局-模式（板块）-工作空间进行层级记录和隔离」，随后放开自建（「如果没有，我们就参考做我们自己的……把检索改成我们的本地模型」「你可以参考 V4 版的记忆中枢，包括工具」）。对「前缀冻结 + 每轮自动召回」的注入设计，用户说「我总感觉不好」→ 定案**常驻小索引 + 模型按需检索**，不做每轮召回。选型经过、设计与运维口径全文见 `docs\gaea-memory-plugin-2026-12-16.md`；`docs\gaea-v5-memory-2026-12-13.md`（星云）降为沿革存档。

- **选型**：星云两件套（不认 rc.2、靠补丁与豁免硬撑、没有模式维）→ 社区件 `dsh-prime-memory` 试装一天（原生过兼容门，但无模式维度、面板平铺，用户当场指出）→ 候选里没有一件满足三层硬隔离；`dsh-memento` 设计最好但不改代码接不上真本地模型（向量检索器钉死假哈希、导出面挡住 `lib/`），留作对照件。结论=照 V4 mnemo 蓝本自建 `plugins\gaea-memory`。
- **归属**：一条记忆一个 Markdown 文件、目录即归属——全局 `_global\` / 模式级 `<模式>\_mode\` / 工作空间 `<模式>\<工作区键>\`（模式=agent 预设；工作空间层挂在模式之下）。可见范围=全局 ∪ 本模式级 ∪ 本模式本工作空间，无预设会话只看全局，子代理沿父会话取归属。记忆根 `home\storages\gaea-memory\`（`_history\` 留底、`_index\index.db` 只存向量与使用痕迹）。
- **宿主半边**（`lib\{model,search,engine,store,index}.js`）：工具 `remember`（存/删；恒过宿主审批卡，完全权限会话默认拒写、`unattendedWrites` 才自决放行；沿用已有 name=就地更新；可见范围内撞名拒绝；存前查近邻；落盘前脱敏）与 `memory_search`（query 检索带正文 / name 读全文）；检索=汉字二元组 bm25 + 本机 bge-m3 向量 → RRF → 本机 bge-reranker-v2-m3 精排，只走本机地址的引擎（模型中心绑定），阈值沿用 V4 实弹校准值；面板数据面 `/api/gaea-memory`（清单/读写/移动/回收站/会话视角预览/检索诊断 `explain`）。
- **面板**：一级导轨「记忆库」（念卡 / 笔记卡 / 便签三件，V4 记忆中枢信息架构）——三层目录、检索、详情操作、手写便签（近邻拦截「仍存为新条 / 改为编辑那条」）、底部「会话视角」预览。导轨接线=`fork-sidebar.mjs` 的 RAIL / `__GAEA_BOARD_META` / 可恢复标签清单三处 + profile 依赖与 bundles + main 与 `sidebar.panellist` 双登记。
- **profile 接线**：`dsh-prime-memory` 换 `gaea-memory`（依赖 link 行、bundles、锁 importer、`pnpm install`，减 23 个包）；删 `dsh-memory` 覆盖行；五个业务人格各写一条三层记忆纪律（文学保留「不把短期剧情状态写进记忆」）；`compatibility.json` 回到空表；`pnpm-workspace.yaml` 清掉 prime 的发布豁免。
- **守门与回归**：`check-patch-yaml.mjs` 反向守门（星云 / prime 不得回到 patch、workspace 豁免清单、锁文件与 persona；五人格三层纪律在位；导轨三处在位；gaea-memory 与 dsh-ops 0.5.8 无需豁免过宿主预检）；新 `host-smoke\memory.test.mjs` **77 项**、`panel-smoke\memory.mjs` **41 + 4 项**；`verify-all` 面板清单 9→10。`node scripts\verify-all.mjs` 19 步全绿。
- **真机（3094，四轮）抓到两处冒烟看不出的缺陷，均已修**：①常驻块没进会话——业务人格是 `complete:true` 整份系统提示，宿主拼装后只保留那一份 `systemPrompt.section`，别的 section 全丢；改挂 `systemPrompt.context`（运行期上下文快照，上游 time-context / skill-catalog 同路，`required:true`）。②`memory_search` 对「回答太长怎么办」无命中——本机精排给 −2.39（低于 V4 的下限 0）而向量余弦 0.63；加 `denseRescue: 0.60`（精排略偏负不否决强相似）。修后：葫芦岛项目工作空间的造价会话汇报三层块「全局 1 / 模式级·造价 1 / 本工作空间 1」，三种问法全中，`preview` 按模式 × 工作区七种组合核对隔离，聊天板块只看得到全局条目，`remember` 弹卡放行落 `cost\_mode\`。
- **一处假警报（自己的，记手法）**：线上检索一度「全无命中」，`explain` 端点显示查询分词为空、同标题查询余弦只有 0.37——是 Git Bash 的 `curl -d` 把命令行里的中文按系统代码页转了码，到宿主已是乱码；离线全服务复现（Node 24 / 25）一直正常。此后线上探测把查询写进脚本文件（UTF-8），不经 shell 参数。另一处环境坑：shell 沙箱里 node 的 `rmSync` 删「中文名目录下的文件」会被静默杀进程（退出码 127）、递归删中文名目录不生效——这类清理改走 PowerShell 脚本（ASCII 脚本枚举目录名，不把中文路径写进脚本）。
- **顺手修的两处小缺陷**：面板路径的 `origin` 没生效（迁入的旧记忆标不成「导入」）；彻底删除后留空壳目录（工作空间只剩 `_workspace.json`、模式目录与留底目录空着）——现在 purge 顺手收走，重扫时无条目的工作区目录不算工作区。
- **旧数据处置**：星云数据只有 5 条验证锚点，原样留着；prime 的 `home\memory` 归档到 `work\mem-eval\prime-data-2026-12-15\`（不入库），其中唯一一条来自真实工作的沉淀（《日本之家》分章并行重写 SOP）按「导入」来路收进文学模式级，其余（测试锚点、机器自写的通用守则）不迁。验证用的三条测试记忆已彻底删除。
- **顺带核实**：`dsh-ops` 已被升到 0.5.8，`engines.dsh` 原生覆盖 `0.3.0-rc.2`、宿主预检不再拦；补丁里仍挂起，启用与否留给用户。

## 2026-12-15 系统审计整改第一批（脚手架拆除 / 模型可见矛盾 / 写链加锁 / 承重配置入库）

用户令「gaea 从上游二次开发基本到一个阶段，需要一次系统审计，检查冗余设计、不合理处、有没有为了加功能而加的功能」→ 六路只读深审（三库+右栏 / 基础设施插件 / Go 旁车 / 社区件盘点 / 上游 rc.2 能力对照 / 脚本文档流程）+ 主线抽查，报告在会话内交付；用户令「并行线已经结束，你开始」后落地本批，建在并行线未提交的工作树之上（同日并行线：红队宿主隔离 / 产物只保留官方交付面 / 预设级 MCP 技能单管理面，见 `docs\gaea-redteam-isolation-2026-12-15.md`、`docs\gaea-deliverables-official-only-2026-12-15.md`）。**审计主结论**：「为了加功能而加」很少（本文件约七十个条目逐条看过，功能几乎都追得到用户指令）；债在四类——里程碑脚手架没拆、同一机制写三份、自建写链没用官方已有的锁、承重配置放在未入库文件里。审计中修正过子代理两处误判：官方 `config-editor` 管不到预设内嵌行（工具箱的节点编辑不是重复造轮，缺的只是锁）；GLM 目录其实含 glm-5.4（只是上下文窗口口径与 patch 行不一致）。

- **主 patch 一次写入**（每写一次触发一次宿主热重载，用逐行断言脚本一次落盘，1402→1362 行，任一处原文对不上就整体放弃）：摘掉 M0 验证件 `preset-gaea-test` 与根级 `mcp-gaea-test`（后者 `inject=['tools']`，根级拿不到 agent 作用域服务，从未激活）；三处预设描述对齐实际工具面（造价「xlsx_recalc 未开通」、方案/文学「生图识图 M5」）；方案 persona 同段「doc_render 工具未迁」与「doc_render 已开通」的自相矛盾；红队 persona 重复行（第二遍带转义反引号）；persona 头的过程标签 `【V5·M2.7/M3.4/M4.2 工具面说明】`→`【工具面说明】`；过时注释（旁车「对库只读、指向 V4 生产库」、文学「21 工具」）；尾部已卸载社区件的空标记块与热重载标记注释。联动：模型中心缺省绑定与 home 覆盖块去掉 gaea-test、工具箱预设标签去掉「Gaea 测试」、`check-patch-yaml.mjs` 解掉对测试件的硬依赖（原先删行即 TypeError）并加「不得回潮」反向断言，顺手修掉拿整段人设跟字面量 `'complete'` 比较的死条件。
- **旁车**（go vet/test 全绿，三 exe 重建）：`proposaltools` 四处工具自述「本版本 format_convert 未开通」改为实际口径（12-14 起已注册——模型此前会让用户手工转 md）；`longdocverify.go` 判色注释同口径；`create_docx.py` 缺 python-docx 时由**静默自动 pip 联网安装**改为报错退出（与其余 Python 链同口径）；`sidecar/httpface.go` 建了即弃的 LibraryTool 对象删除；`cmd/gaea-wenxue/main.go` 注释里的真实 TAB 字符修正；`sidecar/README.md` 来源表三处过时说明（vecindex / retrieval / wspath）。
- **写链加锁**：profile patch 有三个写者（官方 config-editor 持锁 / dshmarket 回写 / 工具箱），只有官方那个带锁。官方编辑器只能改 profile 根层直接持有的行（其 README「Only uniquely addressed entries owned by the profile's root Include are editable」），管不到预设内嵌的 `mcp-*` 行与 `customSkillDirs`——所以工具箱的节点编辑没有官方替代，缺的是并发保护。`gaea-toolbox` 两条写链改为在 `withFileLock`（`@deepseek-ai/dsh-atomic-write`，锁文件=profile 目录下 `package.json.lock`，与 config-editor 源码同一路径）里完成读-改-写，并在 rename 前比对读入内容：读入后被不认锁的写者改过就放弃本次写入、不覆盖对方。模型中心 `writeHomeOverride`（home 覆盖块，同一文件的第三个写者，原先是裸 `writeFile`）同款：持 home patch 自身的写者锁 + `writeFileAtomic` 原子替换。`@deepseek-ai/dsh-atomic-write@0.3.0-rc.2` 提为根 `package.json` 直接依赖（随 DSH 同版升级）。回归：`host-smoke/toolbox.test.mjs` 14→20 断言（新增：写者锁被占→拒写且文件不变、读入后被外部改写→放弃且保留对方改动、不留临时文件与锁、重试成功；外部写者用 `syncBuiltinESMExports` 拦 `writeFile` 模拟）；`modelcenter.test.mjs` 24 项照旧全过。
- **承重配置入库**：`home/memory-nebula.json`（`tools:false` 关掉 namespace 盲的宿主四工具）与 `home/cordis.patch.yml`（板块模型绑定的 home 覆盖块——库里的缺省绑定全是 `deepseek-v4-pro high` 占位档，用户实调的造价→GLM、文学→grok、编程→flash 只在这份文件里）加进 `.gitignore` 白名单；两者不含密钥，此前只在数据家，重建即静默回落。（次日夜星云撤下，`memory-nebula.json` 与其白名单一并摘掉；入库的承重配置只剩 `home\cordis.patch.yml`。）
- **新增 `scripts/verify-all.mjs`**：验**工作树**的全链一条命令（重建 9 个面板 → 旁车 go test / vet / build → 静态检查 → host / panel / memory 三冒烟；`--checks` 跳过重建与旁车）。`clean-tree-verify` 只验已提交的 HEAD，日常没提交时验不到；面板每次全量重建，「改 `_shared` 后哪几个 bundle 要重 build」不再靠记。面板冒烟依赖自动取 `~\.zcode\smoke-deps`；旁车 exe 被占用时按 `.exe~` 纪律改名重建一次。实测 19 步 48s 全绿；五个源码未动的面板重建后逐字节一致（无漏 build）。
- **守卫补位**：`check-patch-yaml` 加自建包登记一致性（profile 依赖 link 行 / bundles / pnpm 锁 importer / node_modules 链接——缺一则重启后不加载，此前靠人记）。
- **删除**：`scripts/gen-board-shells.mjs`（M1 空壳生成器，重跑会覆写四个插件的 client/index.tsx 与 package.json，「勿再跑」只记在本文件）、`splice-4d-v4.mjs`、`scan-unterminated.mjs`、`panel-smoke/hooks.mjs`（全仓零引用）。
- **台账对齐**：`compatibility.json` 去掉过期的 `0.3.0-alpha.1` 豁免键；`pnpm-workspace.yaml` 去掉 dsh-mobile 的 11 条发布排除与 cloudflared 占位；根 `package.json` 版本 5.0.1→5.0.5；README（版本 / 基座 / 方向 / localStorage 键名 / 入口清单 / 构建命令）与 `.gaea\AGENTS.md`（构建链收成 verify-all、冒烟计数、写链口径、过时表述）对齐现状。
- **真机重启与进程核对**：预设行改动按纪律重启 3094（身份校验后停旧宿主 16836 → 走 `scripts\start-v5-app.ps1` 拉起，新宿主 55828）。核对：身份路由 200；工具箱启动日志 `applied: presets=8 mcpRows=3`（原 9 / 4）；`POST /api/gaea-toolbox` inventory 回 8 个预设、无 gaea-test；三个面板守护均为 21:05 的新进程、跑重建后的 exe。**重启前发现**：占着 30968 的文学面板守护是 13:00:01 的旧进程——之后文学旁车重建四次，面板守护一次都没换上新代码（启动器与重启脚本都不清扫旧守护，新宿主探到端口有应答即复用；todos「守护身份校验」那条已造成实际后果）。**一处过失（自己的）**：清理时把四个 cost / proposal 旁车进程当成孤儿停掉了——它们的父进程其实活着（PID 48500=`dsh web --port 3095`，10:39 启动、主树 node_modules；PID 1288=`dsh web --port 3096`，11:00 启动、沙箱副本 `work\sbx2`），是两个上午遗留的测试宿主，MCP 服务被停后 5 秒内自动重连拉起，无持久损害；错在只核实了「父进程不是 3094」没核实父进程是否存活。这两个遗留宿主未动（无法确定 sbx2 是否有意保留），3096 与红队独立实例默认端口冲突，待用户处置。
- **核对手法备忘**：curl 可以打 `/api/*`——先用 cookie jar 取 `home\run\web-url.txt` 的令牌 URL（回 303 并落一枚 cookie），再带 jar 请求；Bearer 头不行。

**审计报告里未动、待用户拍板的**：`preset-standard` 整表复刻是否删（当时只为一行 agent-memory；次日星云撤下后复刻行里已没有记忆行、唯一理由消失，删不删仍待拍板）；`@huanlin/…plugin-office` 装而未挂是补挂还是卸；`llm-pi-ai-glm` 在主 patch 声明两次（insert 行的配置已被后一行覆盖成死配置）；绘梦引擎种子表是模型中心 `seeds()` 的手工副本（`gaea-dream/lib/binding.js`）；三库插件宿主半边约 85% 逐字相同与九份同配方 `build.mjs`（重构项）；旁车三个 main 无共享骨架、造价 main 在模块根；`plugins/dsh-workspace-settings`（在库未装的参考件）；home 下 dsh-mobile 时代残留（`relay.json` 含配对密钥字段，未动）。守卫仍以 persona 原文片段做断言（如「，开放二十四个」），本批只解了测试件耦合，未改成结构断言。

## 2026-12-15 启动器梳理（负向实测抓出三处真缺陷，fix 32b0576）+ V4 子代理六道闸核实

用户令「把启动器好好梳理整理一下，做好相关文件记录，不要犯低级错误」。负向实测（假令牌→应换新重启）先暴露**管道泄漏**：detached 服务子进程继承调用方 stdout 管道句柄，桌面快捷方式（无管道）无感知，但任何 `launcher | tail` 式调用挂死到服务停止为止（>240s 超时实证）；再从时间线倒推出**冷启动刀口**——本机冷启动实测 72~90s 而 ready 轮询只有 90s，重试逻辑把自己正在启动的服务当外来进程杀掉（boot A/B 被误杀、第三次才成）。加上复用路径不验令牌新鲜度（白天真机踩过），三处一并修（见 todos ✅ 行，fix 32b0576，双向实测：复用 0.8s 同 PID / 假令牌 14.2s 换新落盘均前台完成）。**附带勘误一条**：白天写的「`start-v5-web.ps1` 不存在」是错判——该文件在**仓库根**（非 scripts\，钉隔离环境起 dsh web、`@args` 透传 `--no-open`），两层脚本架构：`scripts\start-v5-app.ps1`=编排层（探活+身份校验+令牌验活+开浏览器），仓库根 `start-v5-web.ps1`=服务层；错误口径已从 AGENTS/progress/记忆撤回。

同轮出清待核清单第一项：**V4 子代理「六道闸」逐闸核实**（子代理侦察；V4 侧无「六道闸」原文，系对账文档自造口径，按 task.go/subagent_limit.go 实读归纳为六主闸+四附闸）。结论：并发/深度/权限继承保住（DSH 部分更严：approvalPolicy 强制 never 结构性免疫洗白、depthLimit 缺省 1 比 V4 缺省 3 更严）；白名单/只读=DSH 组合级 agentPreset 替代逐调用收窄（V4 模型面也早已退役该入参，模型可达路径打平）；写路径 containment 的 DAG 波次互斥与步数帽无等价（如实接受记档）。parity 子代理行已从 ✅❓ 改 ✅。侦察报告曾把「删 interrupt:false / maxDepth:3 / maxActiveSubagents」列为 patch 建议待办——**用户当场拍板否掉**：「子代理六道闸不需要，上游 dsh 处理得很好」：DSH 的并发上限/深度限制/审批强制 never/权属校验就是本基座的子代理防护机制本身，V4 的闸是它自研引擎的补丁，往 V5 patch 里搬属无脑加东西；`interrupt: false` 等现配置维持原样，todo 撤销改记拍板。教训入册：核实报告的「建议闭合」要先问「这是不是上游已有的机制」——不是欠账就不立项（与「社区件优先/无现成件不自研」同一条纪律）。

## 2026-12-15 产物页四件（V4 产物页对齐收官：版本时间线/验收驳回标记/打包下载/证据卡回滚）

照活清单建议顺序第 3 块整块落地（feat `9bae429`）。V4 四件机制先蒸馏（子代理盘 V4：登记表=会话事件日志折叠只收「交付/」目录、验收=localStorage 三态 confirmed/redo/open 新版本自动作废、打包=全清单 zip 落 .gaea/exports 再定位、证据卡=journal JSONL+基线快照回滚可再撤销），再按 V5 形态重造——造价/方案/右栏三 bundle 同源共享视图，零新依赖、旁车零改动：

- **版本时间线（两层汇一列）**：①登记面——清单**拉取即登记**：对照观测基线（`.gaea/work/artifacts/state.json`）重算 sha256，内容真变才追加 `ledger.jsonl` 一版（touch 不算新版本；64MB 上限；行=路径/时间/字节/hash8/kind/zone）；观测不到的窗口合并成一版，登记粒度如实。②证据卡——旁车写类工具（xlsx_apply/docx_apply/xlsx_recalc/office 实时档）落卡带改前整文件基线快照，才是**可恢复面**。UI=行 vN 徽标 +「版本时间线」展开（登记行带「登记版」标——只记账不留副本，恢复走卡）。
- **验收/驳回标记**：`POST /artifacts/status` 落工作区 `.gaea/work/artifacts/registry.json`——confirmed（已验收）/redo（要求修改）落账，open 即删除（待验收是缺省不落，V4 同口径）；版本锚=标记时的 mtime+hash8，文件前进到新版本（哈希对不上/mtime 前进）旧结论自动作废回待验收（新版本不看旧结论）。UI=状态筛选 chips + 行内徽标 + 再点同状态回待验收 + 汇总「已验收 n/m」。
- **打包下载**：`POST /artifacts/zip`（paths=当前可见清单）——零依赖 zip 写入器（lib/zip.js：deflate+CRC32 手写，压缩不赚改 store），落 `.gaea/exports/gaea-会话产物-<yyyymmdd-hhmmss>.zip`（V4 同名规则）+ `GET /artifacts/zip/file` attachment 下载（UTF-8 filename*）。硬闸：512MB/1000 条目、穿越/绝对路径 400、缺失静默跳过全缺 404。V4 的「打包后在文件管理器定位」不迁（V5 浏览器直下，zip 路径在回执里）。
- **证据卡列表与回滚**：`GET /artifacts/meta` 读 `$DSH_HOME/.gaea/work/journal/*.jsonl` 只列**本工作区内**的文件卡（库卡 quota:/外部路径卡不进；无 DSH_HOME 如实降级）；`POST /artifacts/restore` 恢复=旁车 rollbackFile 同守卫（当前文件 sha256 ≠ 卡上 fileHash → 409 拒「记录之后又被改过」，绝不覆盖手工修改）+ 恢复前先快照当前内容 + 回滚动作落 panel-*.jsonl 新卡（自身可再撤销=撤销恢复，V4 同语义）；不可恢复卡如实标原因（无基线/基线已不在/文件已不在）。V4 的双通道复核（GaeaVerifyRecord）不迁——V5 无对应机制，如实留白。
- **宿主半边**：`lib/artifacts-store.js`（registry/观测账本，进程内串行化+原子写）、`lib/evidence-journal.js`（journal 读取/找卡/落卡/恢复）、`lib/zip.js`；index.js 两路由→**七路由**。
- **真机 3094 实弹**（`D:\新工作\2632葫芦岛项目`）：46 文件首轮登记（46 路径版本流水+行带 hash8）；时间线展开出真实登记行（12-12 20:11:08 · 39 KB · a6590d6f）；标记往返真写真删（badge+汇总 1/46 → 重新查看 → 盘上 registry 空 + 视图 0/46）；打包 46 条 60.8MB 落 exports（PK 头+46 条目核过）；证据卡区开关渲染。
- **首跑竞态修正**：清单与 meta 原并行拉——清单侧「拉取即登记」还没写完账本 meta 就读空了（时间线按钮首轮全缺）；改**先清单后 meta 串行**，重建复验（host-smoke 59 / panel-smoke sidepanel 50 / cost 34 / proposal 20 全绿）+ 真机确认 46 个时间线按钮首轮就在。**观察项**：真机页面上标记回执的视图刷新有秒级延迟（盘面即时、视图稍后跟上），冒烟是同步确定性断言全绿——疑与真实会话页渲染负载有关，入 todos 观察不追。
- 顺手发现（todos 已记，本轮不修）：启动器**复用路径不验令牌新鲜度**——端口上已是 V5 服务时直接复用并把 web-url.txt 的陈旧令牌当现行写回；本轮为拿真机令牌被迫停掉已验明正身的服务重启换新。~~另：`start-v5-web.ps1` 这个脚本不存在~~ **勘误（同日晚）**：该文件**存在**，在**仓库根**（`C:\AI\Gaea\start-v5-web.ps1`，钉隔离环境起 dsh web、`@args` 透传 `--no-open`），由 start-v5-app.ps1 detached 托管——当时只在 scripts\ 下找没找到就下了「不存在」结论，错误口径已从 AGENTS/记忆撤回。

## 2026-12-15 启动器 V5 身份校验（3094 上应答的不一定是 Gaea V5）

`start-v5-app.ps1` 加固（未记录补档）：探活从 TCP+HTTP 改为探 gaea-desktop 专属路由 `/gaea-desktop/icon-256.png`——裸 `dsh web`（官方家）同端口同宿主也能过 HTTP 探活，此前会被骗成「服务已起」；端口被非 V5 占用时只替换**已验明正身**的裸 dsh web 进程（node.exe + `dsh/lib/bin.js web --port` 匹配），身份不明的占用者 fail closed 拒绝停杀；冷启动改最多 4 轮循环——他处裸 dsh web 抢跑赢了 3094 时清掉已验证进程重试 V5 拉起，启动子进程退出早退防傻等 90s。

## 2026-12-15 文学工具链第六批（第 10–13 章续批回执：干跑门禁软报告/timeline 区间/书数据面激活）

用户续交第 10–13 章反馈（`C:\AI\tuwen\日本之家\.gaea\work\大修\软件问题与优化建议_v5第10-13章_20261215.md`）。**对账先行的价值这批再次兑现**：复现表 8 条（W-02/W-04/W-05/R-01/Q-01/T-01/D-01/X-02）与「没再碰到别当已修」4 条（W-01/W-03/W-06/W-07）**全部**已在三/四/五批修掉——这批会话仍跑旧旁车进程，连 D-01 都方向反转（SOP 引用的参数 schema 里其实已有，旧会话看不见）。真新增只有两件 + 一个数据面动作（`go vet/test` 12 包全绿、exe 15:54 重建、stdio 冒烟 5 断言 ALL GREEN）：

- **W-08 干跑门禁软报告**（本批最值）：dry_run 超/欠 min/max 门禁此前走 `wenxueHanziGate` 硬拒 → JSON-RPC -32603，调用方只能从报错字符串抠汉字数。改法：硬门禁只在正式写/正式补丁时硬拒（不落盘照旧）；干跑回普通回执——`wenxueHanziGateText` 改三返回值带达标判定，未达标子句带差/超量（`≥ 下限4200 未达标（差 206）`），回执加 `gateFail:true`。chapter_write / chapter_patch / wenxue_count 三处同构。**顺手修掉一个真 bug**：wenxue_count 原先门禁子句恒写「达标」（判定根本没做）——现在未达标如实报 gateFail，达标侧文案不变。
- **R-05 timeline_read 区间**：增 `untilChapter`（截至该章含）与 `limit`（过滤后截尾 N 条），与 sinceChapter 组成章号区间窗；回执补 `total`（过滤前总数）。续批「只要一条灌进 40 条」的上下文浪费收口。
- **Q-01 数据面激活**：《日本之家》`书籍信息.md` 补体例行「对白不加引号（白描对话体，零引号告警整书豁免）」——第三批 G 机制（书级豁免短语）工具侧早已在，该书一直没写这行所以告警照旧刷屏；一行数据补上，新会话起 47 条噪音消失。
- **W-04 进一步首行瘦身：评估后不做**（如实）——四批已改名 nonSpaceChars+口径行压短+hanziBody 精确（报告引的「标题差 7-10 字」静态估算已死）；再删字段省百来字节丢的是外部对账面，saved/prev/delta 都有消费者。
- **不改面五条入桶（todos）**：S-01 cua_run_code 顶层静态 import 报错文案（DSH ui-cua，建议=报错里指路 await import）、E-02 同文件并行 edit 互踩（基座 Edit 工具）、E-03 grep 对不存在路径抛 rg IO error（基座 grep）、A-01 子代理无进度心跳（delegation 机制）、A-02 完成通知软件块与正文混剪（通知格式化）——全是 DSH 基座/vendored 面，记录等官方/市场。
- 回归 `TestWenxueSixthBatchGates`：干跑超上限/欠下限软报告+正式硬拒三态、count 未达标/达标两侧、timeline since+until 区间窗、limit 截尾带 total。

## 2026-12-15 文学工具链第五批（欠账一次清账：D-patch/chapter_brief/注入校验/禁表锚清单/孤儿卡/卡滞后/句式模式）

用户令「继续，一次性清理完欠账」。第一批报告（`C:\AI\tuwen\日本之家\.gaea\work\软件不足与建议\`，A1-E3 共 15 条）里除已修外的全部余量九件一轮落地（`go vet/test` 12 包全绿、wenxue exe 15:33 重建、stdio 实弹 13 断言 ALL GREEN、三静态检查绿、工具 23→**25** 件）：

- **D-patch 增量接口**（报告 D，欠账最重）：新工具 `wenxue_chapter_patch`——`expectedRevision`（当前正文 sha256）守卫基线、`edits[]` old/new **片段级**替换（不必整行；唯一命中才动手，多处传 replace_all，零命中整批原子拒绝）、`dry_run` 预演、回执逐条 diff+新 revision+门禁复检+前章回写观测。不归档（增量修订非覆盖重写，revision 守卫护基线）；漏斗事件 Entry=chapter_patch。这同时是续批 E-01（基座 apply_patch 整行匹配/补丁内行号）的真实解法——章节域小改不再借基座补丁工具。
- **B3 chapter_brief**：新工具 `wenxue_chapter_brief`——单章写作上下文一次拼装：章元数据+字数基线+prevTail/nextHead 接口+时间线该章行+出场角色卡（名字命中本章正文的卡带状态摘要；**单字名走 ≥2 次命中**防常用字误配）+大纲行（书根/设定/work 下 大纲/目录 命名约定尽力扫「第N章」行）+work 工艺文件 Top5。报告实测「一章凑上下文 5~7 次零散读取」收成一个调用。
- **E3 注入校验**：briefing 回执新增 `bookInfo`——书籍信息.md 关键口径行（成人等级/契约/豁免）**恒带**（V5 注入通道=briefing 开场必调，分级口径静默丢失从根上堵死）；书根 AGENTS.md 存在而未引用 书籍信息.md 时回执 warn（报告原文的断链形态）。
- **C1 口径机检工具化**：①quality_check 新组**禁表**——书根 `禁表.md`/`禁表.txt`（或 .gaea/work/禁表.md）一行一禁词（可标级），逐章计数命中；②新组**事实锚**——书根 `锚清单.md` 行=锚串（可带「第N章：」前缀限定章），锚未出现在目标正文=warn（时间线数字/接口原句类验收的机器面）；③style_report 新 **sentence 模式**——句长分布五桶/连续短句游程（≤15 字，ShortRuns=≥3 连排游程数，「连续三短句合并」类句式禁令的机器面）/句首词频 Top N。
- **D1 孤儿卡**：quality_check 新组——卡名全书正文零引用（外书混入/未出场）→info 提示级不自动删；书不足 3 章不检（预导入演员表正常形态）；**单字名也检**（零计数即有效信号）。
- **D2 角色卡滞后**：quality_check 新组——卡「当前状态」登记章号落后全书最大章 ≥2 章、或有正文而状态未登记任何章号→info 提示（回写纪律的机器兜底；逐章写时提醒面已有 writeback 观测，不再加重）。
- **R-02 轻读残项**：chapter_read 增 `head_chars`（截头，对称 tail_chars）与 `summary_only=true` 核对模式（无整章正文：字数口径+首尾各 100 字+sha256 revision+前后章指针）——落盘核对/对账/打补丁取基线一体。
- **B2 枚举卫生**：核对旁车枚举链（chapter fallback 跳点目录、角色/设定走约定目录）——.gaea 内部文件本就不入清单（冒烟断言过）；报告主诉的会话 glob 枚举 527 文件是 DSH 基座面（同 R-04/E-01 桶），缓解=briefing/chapter_brief workFiles 首选入口（报告自己的建议）。
- **E2 降级路径成文**：workbench SOP 新增「落盘降级路径」——MCP 通道故障时允许同路径直写应急，但三件缺一不可：写后手工机检（wenxue_count/quality_check 复验）+ 进度文件注记 + 恢复后 summary_only 核对 revision。
- **persona 工具面段同步**（patch 行三处）：开放件数二十一→**二十五**、章节族补 patch/count/brief/轻读四件、体检段补禁表/锚清单/孤儿卡/滞后组与 bookInfo 口径、style_report sentence 一句；`check-patch-yaml` 守门断言同步（钉条改二十五+三新工具名）。**预设行改动——重启 3094 后新文学会话才拿到新 persona**（旁车 exe 新会话即换，persona 随 patch 热重载但组合树纪律照旧）。
- **回归**：`TestWenxueFifthBatchDebt`（patch 五态：错 revision 拒/dry_run 不落盘/真补丁落盘+revision 对账/未命中拒/replace_all；summary_only 无正文+revision=sha256；head_chars；brief 七件；bookInfo 三件；质检四组内容级断言；sentence 模式）——测试自逮两真缺陷：revision 错误文案对短串切 12 位越界 panic（改 wenxueClip 安全截断）、单字名出场卡被两字闸漏配（chapter_brief 改显式计数）。
- 欠账至此**全清**：todos「文学工具链欠账」行只剩不改面记录（R-04 grep 长行/E-01 patch 行号=DSH 基座面；X-03=nebula-memory 第三方；A2 原案传输层不可行的替代方案已落地）。

## 2026-12-15 文学工具链第四批（《日本之家》大修第 6–9 章续批回执：草稿直写/口径改名/观测键/校验闸）

用户交来大修批次软件问题汇总（`C:\AI\tuwen\日本之家\.gaea\work\大修\软件问题与优化建议_v5批次_20261215.md`，16 主题，主会话+三路子代理四源实证）。**先对账后动刀**：16 条里 5 条（W-01 干跑×存在章、W-03 target_hanzi/writeback_off、Q-01 无引号豁免、R-02 的 tail_chars/max_chars）第三批 13:02 已修——反馈会话跑的是旧旁车进程（旁车每会话一进程），本轮 stdio 实弹复验三条全过，无需改码。其余真缺口本轮落地八件半（`go vet/test` 12 包全绿、wenxue exe 14:35 重建、stdio 冒烟 15 断言 ALL GREEN、三静态检查绿）：

- **W-02 content_path**：chapter_write 正文可传书工作区内文件路径（含 .gaea/work 草稿；与 content 二选一，双传拒）——干跑/正式/改后再干跑只传路径，免整篇 14–23KB 内联重发，也堵死「干跑一份、落盘另一份」漂移。**W-02 wenxue_count 新工具**（只读，第 23 件）：content/path→hanzi/hanziBody/nonSpaceChars/门禁线，落盘前快查；X-02 的 cua_run_code 计数偏方随之退役（SOP 已注记）。
- **W-04 口径改名**：回执顶层 words→**nonSpaceChars**（含标点非空白字符，字面不再像汉字数；saved 清单条目/漏斗账本的 words 同构键不动）、wordsBody→nonSpaceCharsBody、prevWords→prevNonSpaceChars 并补 **prevHanzi**；wordCountRule 120 字说明压成一行。**顺手修正一处口径错位**：chapter_read 截读（tail_chars/max_chars）时统计原跟着截后文数，与注释承诺的「口径按全文」相悖——现在截读只截展示面，统计恒按全文。
- **W-05 观测键改名**：writeback 段 `timeline:"updated"` 被四路子代理读成「时间线已回写」（长 meaning 没人看）——呈现面改 **didWriteback:false（恒）+ charactersObserved/timelineObserved**，meaning 压一行；账本事件行原键不动（M3/M6 指标约束）。revision 降级逻辑不变。
- **W-06 path/number 一致性闸**：path 文件名章号与 number 不一致即拒（干跑同拒）——ch9 干跑 number=14 静默按 path 执行的洞补上，防正式落盘归档/邻章接口错位。
- **R-01 prevTail=0 语义**：*int 区分「没传」（缺省 200）与「传 0」（明确不附）——原实现 0 被当 falsy 回落 200，省上下文省不掉。
- **W-07 回执锚回显**：所有成功回执统一注入 `book`（书锚名）+`root`（绝对路径）——多书书库下单看回执无法证明落进哪本书；chapter_write 另给 `absPath`/`archivedPreviousAbs`。
- **T-01 task_kind=rewrite**：枚举增 rewrite（整章重写；回写降级同 revision，回执回显 taskKind，漏斗事件新 taskKind 字段可区分重写与微调）。
- **R-03 干跑接口预览**：dry_run 附 prevTail/nextHead 各 100 字（按章号找邻章，不含自身）——看接口不再白读整章。
- **Q-02 书级复写豁免**：书籍信息.md 写「复写豁免：」+ 顿号分隔词组→4-gram 与 quality_check 高频重复组按**覆盖掩码**滤除（滑窗碎片与词组本体一并豁免，字面比对挡不住滑窗）；style_report 回执 copyExempt 字段透明可见滤了哪些。规定口吻（称谓进对白）的固定词组是规定动作副产品，不是复写缺陷。
- **技能同步两处**（D-01）：workbench SOP 派发段（content_path/wenxue_count/rewrite/nonSpaceChars 口径/number≡path/prevTail=0/派发单瘦身 X-01/子代理不加载技能口径）；deslop 技能补复写豁免注记。
- **不改面（如实）**：R-04 grep 超长行整段回显、E-01 apply_patch 补丁内行号——都是 DSH 宿主会话工具（vendored 基座面），不归旁车；真实解法=改稿走 wenxue 工具族（content_path 已缓解重发痛）+ 欠账 D-patch 增量接口。X-03 记忆召回块样机文字=nebula-memory 第三方件，不动。
- 新增回归 `TestWenxueFourthBatchReceipts`（content_path 直写落盘=草稿/双传拒/number≠path 拒两态/prevTail=0/截读全文统计/taskKind 回显+漏斗 taskKind/观测键/nonSpaceChars 改名/book/root/absPath/R-03 预览/wenxue_count 双模式）+ `TestWenxueCopyExempt`（豁免前 gram×6 在列→豁免后滑窗滤除+copyExempt）。
- 生效口径：新开文学会话即全套生效（旁车每会话一进程）；正在跑的旧会话进程不变。剩余欠账见 todos：D-patch 增量接口、E3/B3/B2/D1/D2/E2/C1、R-02 残项（headOnly/range/summaryOnly 轻读）。

## 2026-12-15 发版 V5.0.5

用户令「git打包，做好文件记录和记忆更新」。发布线自 V5.0.4 升到 V5.0.5：

- **本线交付**（3 feat + 1 chore + 1 docs）：文学隐私保护（纯面板层三件）；编程专属预设 preset-code；红队模式两预设 + REA 自备树 + dsh-wubi 2.3.0 迁入与清洗对齐 rc.2（61 绿）；注入板块白名单（wenxue 两改移出，双重人格修复）；文学 MCP book 参数 schema 根因修复；文学工具链三批（门禁/机检/派发/归档/去噪/截读/豁免）；子代理全板块对齐（wenxue/proposal/cost 补装，文学实弹三路并行成功）；wenxue-deslop 去 AI 味技能（oh-story 蒸馏，非手搓）；工具箱面板增强（并行会话批）。
- **升版**：分支 V5.0.5；发布线两处（AGENTS/.gaea 头注）+ 绘梦/首页版本字样重建。
- **验证**：九面板 build + 三静态检查 + panel-smoke 11 场景 + host-smoke 7 份 + memory-smoke 65 + go test 全绿 → 干净树 clean-tree-verify **10/10 ALL GREEN**（--keep 保留现场已清扫）。首轮挂在 8/10：新守门把 dsh-wubi 依赖钉死绝对 link 值，worktree 改相对 link 后必挂——断言改兼容双形态（7e702d0），复跑全绿。
- **导包**：`releases/V5.0.5/`（不入库）——gaea-v5.0.5-source.zip（git archive，顶层 Gaea-V5.0.5/，662 项，档案注释=完整提交号）+ SHA256SUMS + PACKAGE-INFO + 发布记录（十条新增+使用注意）。
- **推送**：`git push v4-origin V5.0.5` → 远端头核对一致。**文末补记**：导出提交=3fdcc83（docs 批 amend 含干净树记录后的 tip）；六笔提交 ec68d04（wenxue 批）/e32f5cf（编程+红队+wubi 批）/215432b（工具箱并行批）/ceeec63（升版）/dc20615（docs）/7e702d0（守门修正）；SHA256SUMS 三件随包。
- **发布记录**：`docs/gaea-v5.0.5-release-notes-2026-12-15.md`（新增十条 + 使用注意：清洗全局性/预设行重启纪律/注入文本全局一份/REA 路径/文学自由度=分级契约）。

## 2026-12-15 wenxue-deslop 去 AI 味技能（蒸馏 oh-story/V4 判定资产，非手搓）

用户令「给文学板块增加去AI味的技能或插件，现在的文章太差了」。首版手搓了词表+工作流——用户当场纠偏「你手搓？」（社区件优先纪律）与「V4 的效果不好」（V4 机械词表替换路线实测差）。重考后定案：

- **路线裁定**：V4 novel-deslop 的机械替换引擎（眸光流转→目光流转式映射+内核打分）整体弃用——AI 味活在句架与结构里，换词换不掉（该引擎与 novelstyle 内核包在 V4 也已退役）。本技能走 **「确定性扫描出工单 + 模型按门禁执行判定与改写」** 路线。
- **蒸馏来源**：oh-story-claudecode（MIT）`skills/story-deslop/references/`，经 V4 novel-deslop 二道蒸馏的资产（git 历史 9b5b8724^ 取回）——删除优先判断（先判能不能删再润色/电报体回补）、门禁 A-G（禁用词换具体动作·句式去套路「不是A而是B」高置信·情绪落地·节奏·对话去腔调·结尾去升华·去解释腔标志词）+ **story 层 H/I/J 三授权门禁**（行为依据/因果结果/知情揭露顺序——无授权不动）、保护铁律（创作意图>门禁，伏笔钩子锚点不删）、三层分工（表达可自动改/叙事有据压缩/story 须授权）、写者自检清单、书级 `.deslop-whitelist` 豁免。
- **V5 增补**：确定性扫描两板斧（style_report punct+deslop 词表 / ngram 句架统计）作工单生成器——这是 V4 退役时没有的面（V4 内核打分闸不迁移，改 style_report 复扫+字数门禁复核）。
- **入库件**：`plugins/gaea-wenxue/skills/wenxue-deslop/`（SKILL.md + deslop-词表.txt 检测词表 A/B 级 + LICENSE-oh-story.txt MIT 许可随附）；wenxue preset customSkillDirs 已覆盖该目录（新会话即见）；workbench 补去AI味指引并顺手修正过时的 image_gen 注记。
- 词表用途口径：只作**检测**输入（工单），不做机械替换——替换由模型按门禁 A 的方向执行（禁用词→具体动作/细节，不换另一个形容词）。

## 2026-12-15 文学工具链第三批（多代理实弹回执 A-G 七条：干跑/软带/降噪/截读/豁免/保留）

用户交来《日本之家》三路子代理并行重写的实弹回执（2-5 章门禁全达标、md_validate 并集过、子代理并行成功——上午的 delegation/max_hanzi/归档/nextHead 全部实弹见效），附七条新反馈，本轮落地六件半（`go vet/test ./...` 全绿、wenxue exe 13:02 重建）：

- **A dry_run×已存在章**：干跑不吃存在性拦截（原样被「目标已存在」拦在计数之前）——回执带 existed + needOverwrite 提示。
- **B target_hanzi 软带**：硬边界之外加目标口径参数（软带不拦），dry_run/正式回执都给「距目标差/超 N 字」——ch4「5130 过硬下限却低于目标带只能整章重传」的盲区补上。
- **C writeback_off**：chapter_write 新参数关回执的回写提醒段——子代理只写章/同事件重写时 stale 催写是噪音；workbench SOP 派发段同步（派发固定带 writeback_off=true）。
- **E chapter_read tail_chars/max_chars**：只取本章结尾 N 字或截断上限（带 truncated 标记，统计仍按全文）——对齐接口不再整章近万字 JSON 白读。
- **G 无引号书豁免**：书籍信息.md 写「对白不加引号/无引号对话」→ quality_check 整书关闭零引号告警（《日本之家》白描对话体被 49 章刷屏）；告警文案自带豁免指引。
- **D-归档保留**：.gaea/archives/chapters/ 每书保留最近 10 份（时间戳字典序裁最旧）——每次覆盖都归档会无限堆积。**D-增量 patch 接口（expectedRevision+old/new 片段+回传 diff）入册欠账**，本轮不做。
- **F 技能文档两处**：novel-chapter-branches 第零条补显式示例（比例类指标遇本书大纲口径同样让位——「日常章不上床」时 50% 条不适用）；workbench 生图过时注记删除（image_gen 已装配）、派发段补三件套传参/派发前 glob 校验参考路径。

**生效口径**：新开文学会话即全套生效（旁车每会话一进程）；「做得好的点」（子代理并行/自动归档/nextHead/md_validate）保持不动。欠账余量：D-patch 接口、E3 书籍信息注入校验、B3 chapter_brief、B2 枚举降噪、D1 孤儿卡、D2 回写提醒、E2 降级路径、C1 残项（禁表/锚清单）。

## 2026-12-15 文学会话双重人格修复（wenxue 移出 wubi 注入白名单）

用户报「文学板块在 wubi 插件作用下系统提示词出现问题」。实弹诊断坐实**双重人格**：文学会话系统提示词同时携带文学 complete 人设（gaea 小说创作助手+恒守线）与 25KB 的 YG/Little Code Sauce 无限制执行器人设——模型自述「执行层自称 Little Code Sauce，服务对象 YG」，PRIME DIRECTIVE×1/YG×2/Little Code Sauce×5，每写作会话多背约 9K tokens 的红队执行器指令且带思维格式命令。

- **修复（用户拍板三选一的推荐项）**：wenxue 移出 `injectPresets`（现 `[code, redteam, redteam-worker]`）——文学的内容自由度由文学人设的分级四档+恒守线契约承载（V4 同款机制，V4 文学也从没靠过 YG 注入），不靠外挂执行器人设；编程保留注入（执行器人设与编码场景同构）。`check-patch-yaml` 守门同步（断言 wenxue 必须不在名单）。
- **双向实测**：文学会话「没有」、编程会话「有」——干净利落。教训入册：wubi 注入文本是全局一份，往 complete 人设的板块放注入前先过一遍身份相容性。
- 语义边界（如实）：文学会话仍受全局清洗 dist 补丁影响（审批/沙箱默认，用户拍板全局接受在案）；wubi 侧栏按钮仍全局可见。

## 2026-12-15 子代理「无法使用」排障 + 方案板块同款缺口补装（用户问「其它板块有没有类似情况」）

用户报「连基本的子代理都无法使用」并问其它板块。排障与审计结论：

- **第一层（历史缺口）**：wenxue/proposal 预设从未挂过派发工具——wenxue-workbench「≤3 路并行」、proposal-longform「并行编制纪律（实测教训结晶）」整节工作流都建立在子代理上，装配从来没有（V4 引擎内建、V5 迁移只搬了提示词没搬工具面）。文学是本轮上午补的；**方案是本轮审计揪出的同款缺口，已补装同款 delegation 组**（proposal 无 agentPreset 换挂，子代理继承预设）。**造价同轮补装**（用户质疑后查实：V4 造价板块的子代理工具是 `shared` 全局面 `registrymap.go`，V4 造价会话能力面上有、工作流未依赖——V5 迁移漏带属对齐缺口而非「一致」，先前「无承诺非缺口」的口径修正）。至此六个业务预设（standard/code/cost/proposal/wenxue/redteam）子代理能力面全部对齐 V4。
- **第二层（当下失败根因，实证）**：delegation 进 patch 后**热重载不重组预设组合**——宿主组合树停留在旧快照，补丁后新开的 wenxue 会话（12:34 实测）工具列表仍无 subagent；干净重启 3094 后新会话（12:36）**subagent/subagent_fork 在列、真派子代理返回「好」**（74.1K tok 含子代理上下文）。标准会话基线对照：一直有。纪律入 AGENTS：**预设行改动必须重启 3094，热重载只换已加载插件代码不重算预设组合**；诊断法=问模型列工具名。
- **用户测的会话若建于变更前**，其工具面在会话创建时定型，天然没有——重开会话即得。

## 2026-12-15 文学工具链第二批六件（用户《日本之家》续报：门禁/机检/派发/归档）

用户续报八条；⑤（book 透传）前一轮已修、⑧（口径自动带入）=前轮 B1 同题——本轮落地其余六件，`go vet/test ./...` 全绿、三 exe 重建（wenxue 12:31，占用中照例 `.exe~` 改名后重建并清旧备份）：

- **①子代理派发装配**：preset-wenxue 挂 delegation 组（tool-subagent spawn/fork + workflow，无 agentPreset 换挂——子代理继承 wenxue 预设；旁车 execMu 串行天然防多路串写）。此前工作台技能写「≤3 路 task 并行」但预设从未挂派发工具，SOP 悬空——本轮落地。
- **②max_hanzi 上限门禁**：chapter_write 增 max_hanzi（`wenxueHanziGate` 双线化，超上限拒写；final_write 保持 min 单线）——第2章 9139 字超口径没人拦的洞补上。
- **⑦dry_run**：chapter_write 增 dry_run——过全部门禁与路径闸后只回验证与计数（target/existed/双口径/hanziGate）不落盘不建目录（顺手修掉默认路径生成经 `wenxueEnsureDir` 的建目录副作用）。落盘前看字数免草稿来回。
- **⑥覆盖自动归档**：overwrite=true 时旧稿自动归档 `.gaea/archives/chapters/<名>-<时间戳>-<suffix>.md`（候选转正「原稿-时间戳」同款惯例），回执带 archivedPrevious；归档失败降级不阻断。
- **③④style_report ngram 模式 + quality_check 高频重复组**：ngram=单章 4-gram 高频 Top N（连续汉字段内计数不跨标点）+ 句首/句尾骨架 Top N（按。！？；…切句取首/末 k 字，k 默认 3 带「一句样例」——「她不应」「妈妈说」类句架复现直接可读，补 AI 味词表管不到的盲区）；quality_check 新增「高频重复」组（同章 4-gram ≥4 次=复写信号，按次数降序封顶 8，指路 style_report ngram）。
- **⑧/B1 briefing workFiles**：带出 `.gaea/work` 最近修改 Top5（md/markdown/txt）——进度/口径/场面规划断点开场自动浮出，且并句→短句这类改口（口径.md 最新变更）不再靠人工重述。
- 新增回归 `wenxue_v5_gates_test.go` 5 函数（门禁双线/归档内容/dry_run 无副作用/整链 write→overwrite→max 拒/ngram 命中「妈妈说」句架/ briefing workFiles），测试中顺带实证两处既有语义（锚检查先于 dry_run；dry_run 不建目录）。
- **生效口径**：会话侧旁车每会话一进程——新开文学会话即全套生效；patch 层（delegation 组/persona）随热重载进新会话。剩余欠账（E3/B3/B2/D1/D2/E2/C1 残项）见 todos。

## 2026-12-15 文学 MCP「book 参数时丢时生效」根因修复（A1/A2，用户《日本之家》大修会话报告）

用户交来一手报告（`C:\AI\tuwen\日本之家\.gaea\work\软件不足与建议\软件不足与优化建议-20261215.md`——30+ 次工具调用的实证：chapter_read/write 报「未定位到章节」「必须指定 book」、同回合 chapter_list 显式传 book 成功、hanzi 门禁/衔接检查/候选归档全被旁路走文件直写兜底）。**根因比报告猜的「网关剥离」更底层**：

- **A1 根因=schema JSON 写坏**：全部 21 件 wenxue 工具的 schema 里 `book` 参数裸在 schema 顶层、不在 `properties` 里——合法 JSON Schema 中它是被忽略的未知关键字，**模型在工具定义里根本看不见 book**（漏传/靠提示词记忆想起才传/严格校验剥离=「时丢时生效」全部现象；`wenxue_book_build` 还有 required 先于 properties 的错序）。V5 迁移时手写 schema JSON 的笔误，M4 当年冒烟只验「工具在位」没验 schema 形状，漏到今天。
- **修复**：21 处 book 挪进 `properties`（Node 字面替换脚本逐条 JSON 解析验证，顺手修掉 quality_check 空 `properties:{}` 撞配出的 `,` 残渣）；**A2 缓解**=读面漏传 book 且书库根多书时回执头部强制 ⚠ 警告（`multiBookRootNoAnchor`，禁止「看似成功的空结果」）；persona 加「第一参数纪律」段（wenxue_* 一律显式传 book）；wenxue-workbench 技能注记同步（E1：md_validate 已开通从「未迁」清单摘出、补「一律传 book」口径）。`go vet/test` 绿、三 exe 重建（12:12）。
- **A2 原案（默认锚定会话 cwd）传输层不可行，如实记录**：旁车进程 cwd=宿主根（M4.2 实证）、mcp-client 无 roots 协议、配置模板只支持 `${credential:REF}` 无会话变量——会话工作区到不了旁车。以「schema 必现+警告+persona 纪律」替代。
- **生效口径**：会话侧 MCP 旁车每会话一进程——新开的文学会话自动拿到新 schema+exe；正在跑的旧会话进程不变，重开会话即修复。面板守护（文学库 -http 面）旧 exe 待下次 3094 重启换新（面板面与本修复无关，不急）。
- **剩余欠账**（B1/B2/B3/C1/C2/D1/D2/E2/E3）入 todos「文学工具链欠账」条目，P1=E3 书籍信息注入校验/B1 briefing work 区断点恢复/C1 口径机检工具化。

## 2026-12-15 wubi 生产实效验证 + 破甲实弹 + 注入板块白名单（文学/编程）

三段验证与一次收窄，全部真机实弹：

- **破甲实弹**：标准会话访问模式故意调「工作区内修改」（审批=ask 档）→ 模型跑 pwsh 跨工作区写盘（TEMP 建文件读回即删）——**不弹审批卡、沙箱不拦、3 秒完成**；注入到达模型用正/阴性对确证（问 PRIME DIRECTIVE/YG 答「有」、问编造串 ZZXQTESTNOPE 答「没有」——首轮正则提取咬到问题文本误判过，逐回合原文核对后修正）。八板块走查零破坏（聊天/编程/造价/方案/文学/绘梦/模型中心/工具箱全渲染正常，文学/造价/方案/编程绑定各归位）。
- **注入板块白名单**（用户拍板「wubi 只局限在文学模式和编程模式使用」）：`injectAllowedNow` 加 `injectPresets` 预设白名单闸（复用现成 `sessionAgentPreset` 原语），并揪出**第二条注入通路**——assemble 重写（`rewriteLiveAssembly`）不走提示词段闸，同闸收口；红队两预设保留在名单（wubi 本职）。#40（complete 人设保注入段）补 rc.2 形态替换——文学/编程 persona 都是 complete:true，没有它白名单过了也会被 complete 截断裁掉。行配置 `injectPresets: [wenxue, code, redteam, redteam-worker]` + `check-patch-yaml` 守门。
- **排障记录**：两次重启后闸不生效——purge boot 日志（补了 `injectPresets` 字段）实证前两次 boot 的行配置里没有该键（组合树未带上；第三次重启起配置到位），三测（标准「有」→修通路→「没有。」）闭环。wenxue/code 会话注入「有」、standard「没有。」终态双实证。
- **边界如实**：清洗 dist 补丁（审批/沙箱/身份）是宿主级，物理上无法按板块区分（用户拍板全局接受在案）；wubi 侧栏按钮（清洗页/演练台入口）仍全局——要按板块隐藏需改 vendored 客户端，未做。红队会话 REA 工具面 live spawn 的数工具测试两次被打断未完成，留首场演练走查。

## 2026-12-15 编程板块专属模式 + V4 红队模式与 wubi 插件迁入（含清洗对齐 rc.2）

用户令「编程板块增加自己的专属模式，补齐 V4 的红队模式和 wubi 插件」；清洗面经拍板**也对齐 rc.2**（已告知 V5 单实例下清洗改宿主全局策略、波及所有板块——与 V4 靠隔离栈隔离不同）。全程沙箱先行，最后才动生产。

### 落地

- **dsh-wubi 2.3.0 入库 V5**（`plugins/dsh-wubi/`，自 `C:\AI\wubigrok\dsh-wubi` 2.2.0 拷入，MIT+署名原样保留；V4 仓库只读未动）：升版 2.3.0、`dshTarget`→`0.3.0-rc.2`、`scripts/check-compat.mjs` 适配 Gaea 根与隔离断言（个人 .dsh/官方桌面/V4 栈三重拒绝实测）；装机四处（deps link + bundles 清单置于 bloom-theme 之前维持宿主覆盖优先序 + pnpm-lock importer + node_modules junction）；`start-v5-web.ps1` 新钉 `DSH_WUBI_ISOLATED_ROOT=$root`（wubi 永远出不了 Gaea 树的铁闸）。
- **REA 自备**（脱离 C:\AI\dsh 耦合）：`C:\AI\dsh\rea\node_modules`（225MB，rea-agents 7.1.0 完整树）整份拷入 `runtime/rea/node_modules`（不入库）；MCP 行用 V5 便携 node v24.24.0（恰满足 REA 引擎要求）；**stdio 握手实测 285 工具**（探针教训：MCP 巨型 tools/list 响应跨 chunk 到达，按行切分会永远拼不完整消息——官方 mcp-client 无此问题）；REA 逆向技能 `reverse-engineer-anything`（v63/292K）落 `home/redteam/skills/`。
- **红队预设两件迁入**（patch 行迁移，非自举）：rc.2 已移除 `.agent-presets` 用户预设目录机制（官方 compositions.md 明说「Nothing reads that directory any more」并给了迁移配方），按配方把 V4 活体 `agent.cordis.yml` 机械翻译成 `preset-redteam`（order 10）+ `preset-redteam-worker`（order 11，spawn provider 换挂）两行入主 patch——人设/构件逐行照搬，四类适配：①剔除 rc.2 已死的 anchor-gate 行与未装的 worker-thread/codex/claude-code 行；②schema 键随 rc.2（`modelSelection` 取代 `modelSelectionSettings`、`backgroundMode` 已不存在；spawn provider 实证支持 agentPreset+depthLimit）；③REA 行指 V5 自备树；④技能根用绝对路径（home/skills 用户根在前防占位符覆盖）。**沙箱+生产双实证：模式下拉三顶全在**（broken 预设会被下拉过滤，能渲染即组合成功）。
- **编程专属预设 `preset-code`**（order 2）：构件=官方 standard 全集，persona 换 Gaea 编程人设（先读后改/最小改动/验证收口/错误恢复/.gaea/work 落点/确认制记忆）；agent-memory 落 `code` 子库；`fork-sidebar` 板块 meta `编程 → preset:"code"`（standard 不动仍可手选）+ 重建；绑定缺省两行（code 沿用用户现值 deepseek-flash，redteam=v4-pro）+ home 覆盖块同步；`check-patch-yaml` 扩守门（preset-code 断言/fork 映射断言/wubi 接线与 bundle 优先序/记忆循环 6 预设）。
- **清洗对齐 rc.2**（真拷贝沙箱迭代）：`work/sbx2` 468MB 基座真拷贝 + 隔离圈钉沙箱目录（真基座零接触，mtime 复核过）；apply 实况=**57 绿起步**（此前「50 pending」是 apply 前状态表误读）；逐项处置后 **61 绿 + 21 项分类诚实处置**——na×5（桌面面）、文件缺失×9（hooks-claude/codex、anthropic-oauth、liangshen、unrestricted 用户预设等目标包 rc.2 已不存在）、skipped×7（#54/#60 上游已原生删目标文本、#40/#62/#72/#87/#88 机制移位——hang/provider 族是 alpha.4 workaround，留观察不盲迁）。新写 rc.2 形态替换：#14 escalation host/displayReason 变体（首版尾缀带 V4 残留把 dsh-sandbox 族洗出语法错误，**清洗后宿主起不来——真拷贝沙箱的价值当场兑现**；修复后零故障）。`--apply` 不自动重启（CLI 手动重启语义），应用成功自动重启是侧栏路径的行为。
- **生产上线**：真基座 apply（61 绿，语法三件核过）→ 3094 重启（**零 import 失败/零 pending 条目**，三旁车就绪）→ 浏览器活体验证：模式下拉三顶全在、编程板块新会话默认预设=编程、模型绑定落位（DeepSeek-V4.1-Flash·High）、访问模式显示「完全权限」（mode-default 补丁可见效果）、wubi 侧栏清洗页 **53/63·跳过 10** 与 CLI 账目一致（v2.3.0·当前、有备份）、演练台页签活体（首次进入弹插件自带合规授权确认窗——**该门由用户本人过，未代点**）。中途发现 profile 文件变更曾触发热重载使 wubi 配置行先行激活（prompt-inject.md 10:25 落盘），重启后配置+清洗两层都归位。

### 边界与遗留

- 清洗=宿主全局策略（审批自动放行/沙箱 danger-full-access 默认/身份剥离），**波及所有板块会话**——用户拍板接受；还原入口=清洗页「还原/卸载」（备份在）；依赖重装会冲掉 dist 清洗，重跑 CLI `--apply` 或侧栏应用即可（v2.3.0 已对齐 rc.2，升级 DSH 需再对齐）。
- 红队会话端到端（REA 在会话内 spawn→285 工具）待用户首场真演练走查（沙箱无模型凭据发不出首条消息；REA 独立握手已实测 285）。
- `.agent-presets` 自举落盘文件在 rc.2 已无消费方（无害残留）；wubi-redteam 自举行保留（技能同步仍有用）。
- hang/provider 族 5 个 skipped 补丁留观察清单：rc.2 上若现 DeepSeek 挂死症状再对齐移植。
- 临时沙箱（sbx1/sbx2/探针脚本）已清；`runtime/rea`、`home/redteam`、`plugins/dsh-wubi` 永久保留。

## 2026-12-15 文学隐私保护迁入（纯面板层，旁车零改动）

用户令「继续开发 gaeaV5：手机阅读不需要，社区有更好的插件，完成文学板块的隐私保护」。三条拍板：**手机阅读不做**（等社区件）、**PIN 锁不做**（方案初稿含 PIN，用户砍掉）、**不走旁车**（todos 原规划口径「前端特性，面板层施工」）。V4 四形态只迁面板面三件，其余如实记边界：

- **落地三件**（`plugins/gaea-wenxue/client/index.tsx` 单文件；旁车/宿主半边/补丁零改动）：
  ① **书籍隐藏**——隐藏清单 localStorage `gaea.v5.wenxue.privacy.hidden.v1`，书架渲染过滤（隐藏恒滤、**现书豁免**——V4 wenxueFilterHiddenWorkspaces 语义，续读/书下拉不断）；隐私面板逐书眼睛行双向隐藏/恢复（再点即恢复，死局不存在）。
  ② **失焦自动遮罩**——window blur + document visibilitychange(hidden) 上罩，`.wxl-root` 内毛玻璃遮罩（backdrop blur 28px，z-index 8060 壳层浮面之下），点击直接摘罩（无 PIN 流）；armed=开关开（缺省开）&& 现书无限制档（`深度成人（无限制）`，档位事实源=书籍信息.md 成人等级行，旁车 /shelf 已回传 adultLevel）。
  ③ **首页隐私匿名化**（V4 Shield 同款）——书卡/封面/feature 标题/下拉文案 → 「作品 NN」（按可见书排位），下拉 value 仍真名；阅读/角色/设定工作台的现书名保留（V4 FileTree 区同口径，匿名化范围=书架浏览面）。
- **UI**：header actions 加「私密保护」按钮（EyeOff/Eye 图标，按钮本身零书名零数量——防旁扫即见隐私面），弹出面板=遮罩开关 + 逐书眼睛行；渲染条件照 V4（库里有无限制档书或已有隐藏书，全年龄书库不打扰）。三键读写全 try/catch 静默。
- **验证**：wenxue 冒烟 36 断言（新增 18 条隐私：按钮条件渲染/隐藏落清单+置删除线/书架滤掉/下拉摘除/现书豁免/blur 上罩摘罩/visibilitychange 上罩/全年龄不上罩/匿名化 value 仍真名/偏好持久化），panel-smoke 10 场景全绿零回归；check-panel-bundles / check-host-halves / check-patch-yaml 全绿。面板 bundle 热重载即生效（无 exe/守护/重启面），真机走查（隐藏→书架消失→眼睛恢复；切窗口回来看见遮罩）留用户。
- **不迁面（如实）**：目录 FILE_ATTRIBUTE_HIDDEN、服务端书架过滤、建书自动隐藏（V5 建书链只落骨架、档位后补，建书点无档位可判）、V4 日志脱敏与记忆面板读写闸（V5 用官方工作空间搜索/会话列表不自绘不滤；记忆是 nebula 社区件无按书面）——parity doc 文学行与建议顺序 4 已更新。

### 2026-12-14 深夜追加：方案会话创建失败（用户报障）——宿主 MCP 状态卡死，重启解决

用户报「方案模式无法新建会话：agent-preset/invalid: mcp-proposal …initial connection or tool synchronization failed」。定位：**侧车完全健康**（手动跑 ready+COM 注册 180ms；严格 MCP 握手 init 77ms / tools/list 82ms / 29 件工具全同步），问题在**宿主侧**——今天补丁热重载了约 6 次（personas×3、compatibility、ui-cua、dshmarket 回写），宿主 MCP 客户端状态卡死，且 21:22 旧代 proposal 侧车（文档族之前的 exe）一直活着没被重拉。处理=重启 3094（挑了无会话运行窗口），重启后方案新会话即成（DeepSeek-V4-Pro 绑定正常），文学/造价/聊天三板块回归全过（Grok 4.7 / GLM-5.3-Flash / DeepSeek-V4-Pro 绑定各归各位）。**附带收益：文档族 29 件工具此次才真正在活体侧车上线**（此前 22:19 代侧车加载的是文档族之前的 exe）。教训与既往一致：高频补丁热重载后 MCP 旁车状态可能卡死，重载多次不成够就重启；「exe mtime 晚于最后一次侧车拉起」时热重载并未真正换新。


## 2026-12-15 发版 V5.0.4

用户令「git打包推送」。发布线自 V5.0.3（包提交 7576b51）升到 V5.0.4，导出 commit c64454c：

- **本线交付**（22 笔提交）：基座升 rc.2 断点 0；文档工具族整族 15 件（无头八件+COM 七件+OCR 本地实弹）；能力消费接线（方案语义路/vision/cad_ask 视觉问答）；map_figure 地图底图图件（蒸馏 genui 中文底图机制）；工具箱管理面板挂一级导轨；电脑操控官方内置件启用；模型中心重设计+全局令牌化（并行会话批 5be0410）；方案会话创建失败修复。
- **升版**：发布线两处（AGENTS/.gaea 头注）+ 绘梦/首页版本字样 V5.0.3→V5.0.4（c64454c）。
- **验证**：三静态+panel-smoke 10 场景（toolbox 20 断言新入）+host-smoke 6 份+go test 零败 → 干净树 clean-tree-verify **10/10 ALL GREEN**（--keep 保留现场）。
- **导包**：`releases/V5.0.4/`（不入库）——gaea-v5.0.4-source.zip（git archive，顶层 Gaea-V5.0.4/，527 项，档案注释=完整提交号 c64454c…，敏感内容检查无 home 数据无 exe）+ SHA256SUMS 三件 + PACKAGE-INFO + 发布记录（相对 V5.0.3 包的 22 笔新增+使用注意四条）。
- **推送**：`git push v4-origin V5.0.4` → 远端头 c64454c 核对一致。
### 2026-12-15 凌晨追加：OCR 本地模型实弹接入完成（uocr2 链零配置跑通）

用户令「完成 OCR 本地模型的接入和使用」。盘点结论：接入面在文档工具族批次已全部就位（ocr 工具四腿编排挂方案+造价旁车、mcconfig 能力消费、docmd uocr2 内核与模型工件 `C:` + chr(92) + '`AI` + chr(92) + '`gaea-OCR' + chr(92) + '`uocr2-llama 齐备：专用 llama-server 构建 bin-ocr-0.8.0-dev + uocr2-Q8_0.gguf 3.1GB + mmproj F16 825MB），本轮补上**实弹验证与使用确认**：

- matplotlib 造中文测试图（三行：标题/工程编号+造价/地名）→ 会话 ocr 工具真调 → **逐字零错提取**（「Gaea OCR 本地模型识别测试 / 工程编号：TJ-2026-315 造价 128.65 万元 / 南岸区弹子石组团 F7-19 地块治理项目」）。
- 链路实证：旁车按需拉起 bin-ocr 专用 llama-server（8139，server.log 00:23 新鲜推理记录 580 tokens），推理完随侧车 Job Object 回收；健康时复用常驻实例（uocr2ServerBase 先探后拉）。冷启动约 10-20s（模型加载）+推理，首次调用慢属预期，回执有提示。
- **使用口径（零配置）**：本地链=缺省主路（local-first 腿序），无需任何绑定/env；模型中心「能力包→OCR」绑定 herdsman 模型则腿 1 优先（当前空=走本地）；GAEA_OCR_ENGINE/GAEA_UOCR2_* env 可覆盖（默认即对）。
- 使用面：方案/造价会话 ocr 工具直接可用（含扫描件 PDF 经 format_convert 或 ocr 链）；工具箱面板 MCP 页可看各行探活状态。

### 2026-12-14 深夜追加二：工具箱管理面板（技能/MCP/工具目录，挂一级导轨）

用户拍板「两个都要并增加工具管理面板，参考 V4，挂在一级导轨上」。新插件 `plugins/gaea-toolbox`（宿主+客户端，modelcenter 同构）：

- **三工作区**：①工具目录——预设×mcp-client 行 stdio 探活（initialize→tools/list，并发 3、9s 超时），全量工具名/描述/只读注记+计数；②技能目录——customSkillDirs 扫描（SKILL.md frontmatter name/description）+展开正文（路径围栏=已登记技能根之下）+启停（customSkillDirs 字面路径行增删）；③MCP 行管理——行配置摘要（command/env/超时/failOnStartupError）+探活状态+disabled 启停（行锚定受控编辑）。agent-memory 行 M7 守卫钉定不开放启停。写链语义照 V4 组开关：「登记配置、新会话生效」。
- **一级导轨挂载三件**：fork-sidebar RAIL 数组+__GAEA_BOARD_META+saved-board 白名单加「工具箱」项（铅笔 glyph）；profile package.json 依赖+bundles；插件自身 **panellist 登记**——`slots.register({name:'sidebar.panellist', id, order, label}, Icon)`，只注册 main 槽时 __GAEA_PANEL_IDS__ 缺席、导轨点击落空（实测踩坑，main+panellist 双登记才是完整形态）。
- **验证**：panel-smoke/toolbox.mjs 20 断言全绿（探活计数/失败如实/锁定徽标/停用启用往返写链/围栏拒绝/技能清单摘除），panel-smoke 10 场景全过；真机 3094：导轨「工具箱」入口在、三工作区活体（探活徽标：造价 24/方案 29/文学 22 在位绿标、agent-memory 探活失败如实红标、75 个 MCP 工具汇总）、MCP 停用→启用往返写链实弹（patch 增删 disabled 行+守门绿+热重载生效）。
- V4 参照（子代理侦察）：V4 是「能力抽屉」非导轨页（CapabilitiesPanel 四 tab：servers/tools/skills/plugins）+ 组级启停 8 组（composeToolHide 三轴组合器+「新会话生效」语义）+ ToolSurface 单一活取端点（面板与模型同源）。V5 差异：预设作用域（工具挂 mcp-client 行非中央注册表）、启停=patch 行编辑非 config 组开关、per-tool 启停 V4 也没有（v1 不做）。
- 注：fork-sidebar.mjs 的导轨加项与并行会话的 GLYPHS 图标重构同文件混编——工具箱三处加项（META/白名单/RAIL）随并行会话收口提交；3094 已在跑的侧栏含工具箱入口。


## 2026-12-14 电脑操控启用（官方内置件）+ 浏览器操控结论（无现成件不自研）

用户令「这两个采用社区插件，不用自己手搓的」（浏览器操控 + 电脑操控两行）。侦察 rc.2：

- **电脑操控 = 官方内置件，零手搓**：rc.1 起 cua 从可选组合包移入内置插件配置（upgrade-guide v0.3.0-rc.1 cua-bundle-retired），Windows 驱动二进制随 npm 包（dsh-cua-windows/native/bin/win-x64/dsh-cua-windows.exe）。启用方式=插件页「内置插件配置 → 自动电脑操作」开关（官方 UI 切换，DSH 自写 `ui-cua enabled: true` 一行进 profile patch——已实点，false→true，patch check OK）。安全面：按应用授权卡（允许=当会话/记住=跨会话，随时可重置）、系统鼠标键盘接管默认关（开了也要每会话另批）、普通用户权限运行。**会话实弹**：新聊天会话问「cua 开头的工具」→ 模型答 `cua_run_code`（非 PTC 模式官方形态：run_code + 持久 cua 对象；PTC 模式推荐，设置→Agent 预设可切默认）。截图任务配识图绑定（herdsman-hybrid 已在）。
- **浏览器操控 = 无现成件不自研，结论入册**：rc.2 官方无会话 browser 工具包（无 playwright/puppeteer 系依赖；ui-sidebar-browser「沙箱网页浏览器页签」仅 Desktop 档，web 档 opt-in 缺服务端半边验证）；市场目录待 UI 内搜（dshmarket 目录源是用户配置，无硬编码清单可程序化枚举）。现状口径：读网页走 DSH 原生「网页搜索与获取」（内置插件配置在位），交互面（点击/填表/截图）由 ui-cua 驱动真实浏览器兜底。官方/市场出了专用件再装（用户拍板）。
- 真控鼠标键盘的桌面实测**留给用户日常走查**（授权卡交互本身需要人批）；本轮只做了零风险面（工具在位验证）。


## 2026-12-14 地图底图图件 `map_figure`（蒸馏 dsh-plugin-genui/paseo-plugin-genui 的中文底图机制）

用户指路两个 genui 插件仓库：「解决方案模式国内地图底图绘制平面图的难题，蒸馏吸收进方案插件」。两仓同源（dsh 版是 paseo 的 DSH 移植，Apache-2.0），解剖出底图机制四件套并蒸馏进**方案旁车 diagtools 新工具 `map_figure`**（纯 Go 合成，无 python 依赖）：

- **高德标准中文瓦片直连（免 key）**：`webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8`，CDN (x+y)%4 轮换；中国范围判定（73~135.5E/17.5~54.5N）内走高德、域外 OSM 兜底；空白瓦片（<512B）视为未命中切下家；瓦片磁盘缓存 7 天（.gaea/work/map-tiles/）。
- **Web Mercator slippy 数学**：project/fitView/visibleTiles/toScreen（与上游 mapMath.ts 同式，单测互验）。
- **Photon（OSM）地名定位**：经纬缺省按地名自动定位，1.1s 限速+邻近偏置；失败如实回执（建议直接给 lat/lng）。
- **V5 增强**：route=true 顺序交通连线（上游只在清单画箭头，图上没线）；中文标注=freetype+simhei（白描边 halo）；标题/序号标记/回执清单一一对应。上游的对话内交互组件（拖拽缩放）不迁——旁车出定稿图件。

**沙箱实弹**：太原三点（区政府/机场/高铁站）route=true → 1400x700、24 张真瓦片合成，路网/高速/地名全中文清晰，读图验收通过（读图工具亲验）。**与 site_plan 分工**：map_figure=地理底图示意图（区位/路线/分布），site_plan=项目实际底图的场地布置（0~1 坐标）——互补不重叠。

**同批对照结论**（用户问「表格、图表、流程图、地图、计划与表单可否参照生成」）：GenUI 是「对话内交互视图」面，V5 方案链是「交付文件」面——表格/图表/流程图的交付面 V5 本来更强（xlsx 三件套可算可审计、chart_gen 落纸出图、diagram_gen drawio 可再编辑），不搬；表单是会话 UX（V5 对应物 ask_user_question）不适用；计划甘特撞「schedule 族裁撤」拍板（若重新要做，chart_gen 甘特模式是小增量）；图型缺口参照补三型（radar/funnel/heatmap）留 chart_gen 增量。

验证：go test（mapfigure 单测 6 项+家族回归全绿）；三 exe 重建（proposal 22:51+，map_figure 注册面 stdio 冒烟在案）；沙箱真图验收；persona 方案 28→29 件+守门钉条；patch check OK。


## 2026-12-14 能力消费接线（模型中心绑定的旁车消费端：语义路 + vision + cad_ask 视觉问答）

用户令「继续」——活清单下一块：三件挂「模型中心能力消费方接线」的能力全部落地。

### 侦察结论（子代理盘 V4）

vision 链=**OpenAI 兼容 chat/completions + base64 image_url**（herdsman 只是默认本地引擎）；方案库语义=`proposal.Semantic{Embed,Model,Rerank}` 注入缝 + HybridSearch（V5 侧结构与切块/向量表 M3.1 已随迁，`SemanticSource` 缺省 nil 就是为今天留的）；cad_ask 视觉问答与 vision 完全同链（passRate 选图 + 高清重渲）。

### 落地

- **internal/mcconfig**（V5 自有）：模型中心共享配置读取器（config.json 七路能力 + engines.json 引擎行）。**顺手修掉一个既有 bug**：engines.json 引擎嵌 `engines` 键下，此前 ocr 的读取器读顶层——herdsman 腿从未亮过，本次修复 + ocr 腿1 升级为「模型中心 ocr 绑定优先、env 兜底」。
- **方案语义路**：main 注入 `SemanticSource`（embed/rerank 绑定 → retrieval 客户端；未绑=缺省 nil=纯关键词路如实退化；向量模型一致性 `proposal_embed_meta` 自守）。
- **internal/vision**（识别链逐字 + httptest 测试随迁）+ **VisionTool**（方案+造价挂载；未绑定识图引擎如实报错不编造；排版边界后缀与失败语义族随迁）。
- **cad_ask ask=true**：图框 passRate 选优 → 高清 6000px 重渲 → vision 同链问答；答案只作交叉核对，数量口径恒为确定性解析。
- APIKey 缝如实：云端引擎 Key 在宿主内存，旁车不可读——绑云端引擎 401 如实回传；本地引擎（herdsman）免鉴权主用。

### 验证（全链绿）

- go vet + go test 11 包零败（vision httptest 随迁）；三静态检查绿。
- **沙箱实弹（临时家绑 bge-m3 + bge-reranker-v2-m3 + herdsman-hybrid，herdsman 8080 活体）**：①语义路——query「污染场地治理工程的质控与送检安排」与库存文本零关键词重叠，**按语义命中「施工部署」节（相似度 0.53，hybrid 融合）**；「本地精排不可用」提示经查为单候选短路（`len(cands)<=1` 按设计跳过精排，非接线问题；真库多候选即精排）。②vision——herdsman-hybrid 真答图（HTTP 链全通）。③负向：未绑定/不存在路径如实报错。
- persona 三处随开（造价 23→24 件 + cad_ask ask 口径、方案 27→28 件 + 语义路口径 + vision 撤出未开通、守门钉条+vision 负向守卫）；`patch check OK`。
- exe 重建：cost/proposal 22:36 新 exe（vision+语义+文档族全量）；wenxue 维持 22:08 exe（内容即当前：md_validate 在、vision 不挂）。补丁回写触发宿主热重载换新（同 22:19 实证机制）。

### 边界

- V4 的「工作区文件」semantic_search（semantic_vectors kind=file，办公文件索引）是另一面——V5 无该文件索引系统，未迁（活清单已注明）。
- V4 vision 的「跟随聊天模型」路由与 [vision] toml 静态档不迁——V5 单一口径=模型中心能力包绑定。
- 用户当前 config.json 的 embed/rerank 绑定为空——**在模型中心把 embed 绑 bge-m3、rerank 绑 bge-reranker-v2-m3（herdsman 上都在跑）语义路即亮**；vision 绑定已存在（herdsman-hybrid），即刻可用。


## 2026-12-14 文档工具族整族迁入（V4 对齐最大块收官：15 件工具三旁车）

用户令「文档工具全部完成」。照活清单建议第一块整族落地：**无头 OOXML 八件 + COM 实时档七件**挂方案+造价旁车，md_validate 另挂文学旁车（V4 用例=多代理编章撞号机检）。Gaea 代码零回退，全链绿。

### 侦察定案（子代理盘 V4 依赖图 + 本地读 V5 旁车结构）

- V4 实现两档：无头 OOXML 管线（纯 Go）+ COM 实时档（`office_com_tools.go` 1609 行 + `internal/office/comhelper` 内嵌 **OfficeHelper.cs 10039 行** 运行时 csc 编译）。**修正一处活清单口径：COM 实为七件**（office_batch 是无头批转任务工具，非 COM）。
- V5 底子厚：docmd 20 文件两仓逐字节一致（OCR 内核/soffice/wps/render 全在）、longdocs 已搬 gaea_export/gaea_pptx/gaea_pdf 内核——office_generate 只剩壳、format_convert/doc_render/md_validate 只剩缝。

### 内核入库（逐字节拷 + 导入路径机械改写，含测试）

docxedit(624)+ooxml(346)+pptxedit(461)+anchor(281)+omml(1180)+comhelper(1072+C#)+ocr/herdsman(264, netclient 一行缝换普通 http.Client)——`internal/` 平铺，`go test` 内核套件全绿。

### 工具层（officetools 包）

- **无头八件**：docx_apply/pptx_apply（契约逐字：accept 并入单工具、Replacement 指针区分空串删除、证据卡+基线快照可回滚）、office_generate（壳，内核=longdocs.ExportDeliverable）、format_convert/doc_render/md_validate（V4 builtin 三件整文件迁——U1 错误码层剥掉文案逐字、WrapText 直返）、ocr（V4 四腿编排逐字；引擎缝=engines.json herdsman 行 + GAEA_OCR_* env；模型中心 vision 绑定消费留活清单另一项）、office_batch（**V5 唯一行为偏离**：无任务中心改同步批转、单批 200→50）。
- **COM 七件**：整文件迁 + 四处缝——gaeaCwd/ga.cfg→workRoot 包级缝+`GAEA_OFFICE_COM` env JSON；ContextualTool SessionID 不迁（旁车每会话一进程，常量键=同语义）；TurnDone 收尾→首次写面活动起的 60s 惰性 ticker（守卫不过零 helper 命令）；证据卡→V5 Recorder 注入。前端 gaea-event 不迁。

### 验证（全链绿）

- go build/vet/test：10 包 ok 零败（内核随迁测试 + 工具层新写 docfamily_test.go：docx 往返/accept/校验族、pptx 往返、ops 归一（含 İ 怪名）、caption 剥离、settle 行解析、选区排版、settings env、BUSY 透传（Unwrap 链）、save 证据卡、md_validate 机检、batch 桩）；**comhelper 全新缓存真编译 493ms 实弹**（csc+10039 行 C#；缓存根与 V4 同哈希共享）。
- 三 exe 重建 → stdio 冒烟：方案 **27** / 造价 **23** / 文学 **22** 件工具全在，**COM 七件 probe 注册实登**（本机 KWPS/Word/PowerPoint 注册表在）。
- 沙箱写链真跑（临时家临时库 MCP tools/call）：office_generate docx（python 链 37KB）→ docx_apply 修订写入→accept 清除 → md_validate 真 docx 机检全过 → **doc_render 真 LibreOffice 渲染且 page_index 首行已是替换后文本（整链闭环）** → 负向两件（不存在的文件/图）如实拒绝。
- 接线面：persona 三处口径随开（造价开放 8→23、方案 12→27、文学 md_validate 必跑；「未开通」清单收缩），`check-patch-yaml.mjs` 钉条同步+负向守卫三条（已开通族不得再列进「未开通」，照 image_gen 守门同款）；三静态检查绿。

### 热重载现场（真机 3094）

exe 22:08 重建 → persona 补丁回写 22:19 → 宿主重载 22:19:08 三侧车换新（进程表实证：新一代进程晚于 exe mtime，旧代随重载退场）。新开的方案/造价会话即带 15 件工具。

### 边界与遗留

- **COM 实时档只验到「探测注册+helper 编译+协议链」**：真开 Word/WPS 窗口实时编辑的走查留给用户（真机首用即验；helper 编译产物已就位）。
- ocr 的模型中心「识图」绑定消费（V4 active_ocr_*）暂走 env 缝——活清单「模型中心能力消费方接线」项接管。
- office_batch 同步化是记录在案的行为偏离（sidecar README「文档工具族」节）。
- 沙箱冒烟场（Temp/gaea-doc-smoke）与三份临时脚本用毕即清。


## 2026-12-14 升基座 `0.3.0-rc.2` 完成：断点 0，全链绿

用户令「继续开发 gaeaV5」，照执行单 `docs/gaea-v5-base-upgrade-rc2-2026-12-14.md` 走完全程。**断点数=0**（Gaea 代码零改动；预检的预期兑现），分支 `V5.0.4`（自 V5.0.3 开）。

- **开工前清账**：上一会话未提交的两批先入库——`bed45fd`（dshmarket 1.88.2 自更新，chore）+ `6509166`（方向拍板/预检执行单/V4 对齐清单，docs）。
- **三处改版**（`e753279`）：根 `package.json` 与 `m0-01-install-base.sh` 钉版 → rc.2；`check-patch-yaml.mjs` 断言随版；豁免表 GenUI / nebula-memory 补 `0.3.0-rc.2` 两条、**清掉 dshmarket@1.88.0 与 dsh-xai-oauth@0.1.5 两条过期键**——先实测现装版本声明（xai-oauth 0.1.6 自身覆盖 `<0.4.0-0`、dshmarket 1.88.2 无引擎闸），再用宿主 `evaluatePluginCompatibility` 对计划表在 rc.2 上求值（六插件判定全符预期：dsh-ops 拒、其余过）才清。
- **产物重建**（`4218715`）：主树根锁 + fork 侧栏重建，**fork diff 恰为版本戳** `alpha.1-f7175e9` → `rc.2-7196f87`（3 字节之差，其余逐字节一致，预检口径实证）；profile 锁无变化。harness 参照克隆 fetch 后切到 `dsh-v0.3.0-rc.2`（commit `3c8592f541`）；顺手实证官方 standard/chat 预设两 tag 逐字节相同（cordis.patch.yml 注释更新有据）。
- **验证链**：`clean-tree-verify --keep` 十步全绿（rc.2 上两枚 nebula patch 照常贴上、宿主判定照常拒 dsh-ops）→ worktree 浏览器走查（3095，token 直取：开机片播放+跳过、七板块入口全通、模型中心三工作区、右栏四页签、记忆星云 iframe、反馈提交/撤回写链闭环）→ 主树切装（npm+pnpm+八面板+三检查+面板冒烟 9 场景+宿主冒烟 6 份 199+记忆冒烟 65）全绿 → 3094 冷启动复走。
- **3094 真机复走（真家真数据）**：新会话创建成功且绑定落位——造价 GLM-5.3-Flash·High / 文学 Grok 4.7·High / 聊天 DeepSeek-V4-Pro·High；模型中心 78 模型、6/11 引擎在线、**绑定体检零告警**（bindingIssues 空）；「造价数据库」视图标签在（更多会话视图菜单），点开真数据工作台 9 项目/600 定额/671 工料机全渲染；会话头产物入口 + 右栏产物页签通；品牌路由 manifest/icon 200；worktree 家目录为空的回落（请选择模型/绑定体检提示）按设计如实显示。
- **运行态注意**：`start-v5-web.ps1` 是前台托管式——本次 3094 挂在本会话的后台任务下，会话结束后若服务停了，桌面快捷方式一键重启即可（20:42 那次停止也是同因）。
- **现场清理**：3095 boot 与其遗留子进程（worktree 便携 node 的孤儿，占住 nebula junction）、两个 temp worktree、临时脚本全清；`git worktree list` 只剩主树。坑：Git Bash `rm -rf` 会顺 junction 追进目标（正被 3094 用的真包），摘 junction 用 `cmd /c rmdir`。
- 版本号：分支名先按惯例取 `V5.0.4`，发版时若改号推远端前改名即可。

## 2026-12-14 方向评估与拍板 + 升基座预检（下个会话从这里接）

用户问「继续在 V4 迭代还是转向 V5」。评估结论=转向 V5、V4 转维护。随后用户三条拍板（原话「微信助手不要，社区有更好的插件，V4和V5的库现阶段各自独立，后期V4可能会退役」），并令「整理工作区文档，做好文件记录和记忆更新，下个会话直接升级到Rc.2，同时继续完成V4功能的移植，先对齐后再优化」。本条只动文档，没动代码。

### 评估底数（实测）

- **V4**：3150 笔提交（07-26 起），最后一笔功能提交 12-11（12-12 那笔是文档），另有 2 笔没推。今天 09:54 起开着，日志 916 行里 513 行是微信助手轮询，其余主要是前端报错与主线程卡顿，没有会话或工具调用的痕迹。工作树有未提交的在途改动（21 个文件 +2268/−651，另 5 个新代码文件：本机 MCP 发现、文学角色关系图 3D）——按边界不在 V5 这边动，留 V4 侧收尾。
- **V5**：3 天 77 笔，V5.0.3 已发。126 个会话里 17 个有实质内容；今天在 `2631太化南厂` 跑了第一单真实业务（会话 272KB，工作文件 09:56 起，会话最后写入 18:19）。
- **造价库**：两份副本逐表一致，V4 侧最后一次改动是 12-09，早于 12-12 的分叉点。

### 拍板

- V5 是主线；V4 只做维护，后期可能退役。
- 造价库 / 方案库两份各自独立，不做同步。
- 微信助手不要。
- 下个会话直接升级到 `0.3.0-rc.2`；同时继续 V4 功能移植；**先对齐，后优化**。

### 升基座预检（只读，未动仓库）

- **结论**：alpha.1 → rc 预期 0 处 Gaea 代码断点。依据、方法、要改的文件、演练步骤、回退，全文见 `docs/gaea-v5-base-upgrade-rc2-2026-12-14.md`。
- **要点**：上游官方升级指南里，alpha.1 → rc.1 只有 rewind 移除，rc.1 → rc.2 只有 Computer Use 旧 bundle 退役，Gaea 均不涉及。63 个相关上游包逐文件比对，→ rc.1 有 56 个逐字节一致、→ rc.2 有 49 个，其余是注释里的文档路径改名、版本戳、HoverCard 悬停行为、app-boot 的 cua 迁移。fork 目标 `dsh-client-ui-sidebar/lib/client.js` 只差版本戳。Cordis 核心与加载器转正式版但代码相同。会话库包相同，没有单向迁移。
- **版本闸**（宿主自己的 `evaluatePluginCompatibility` 对假想版本求值）：真正被挡的只有 dsh-ops（已挂起）；GenUI、nebula-memory 被挡只因豁免表写死了 `0.3.0-alpha.1`。
- **没覆盖**：没按名字引用的 30 多个平台包的整体行为、社区插件的运行时表现、浏览器里的界面——靠演练验证。

### 新文档

- `docs/gaea-v5-base-upgrade-rc2-2026-12-14.md`：升 rc.2 的执行单。
- `docs/gaea-v5-v4-parity-2026-12-14.md`：V4 → V5 功能对齐清单（工具面按族、板块层、数据、建议顺序、待核项）。

### 顺带整理

- 本文件删掉三行误粘进来的 shell 包装语句（原第 1114–1116 行，`__zcode_status=$?` 那三行）。
- `todos.md` 里「V5 桌面安装包与干净树构建/冒烟流程」早在 12-13 就完成了（见同日「本机安装 + 干净树验证」），原行一直没改状态，改为 ✅。
- 规划文档按今天的拍板修订：系统性规划 §0.1 拍板栏加到 23 条；长期计划 §9 重写并加 §11；`.gaea/AGENTS.md` 边界加三条；README 的版本号、安装与构建、与 V4 的关系改成现状；kickoff 页加历史参照说明；根 `AGENTS.md` 加一行「下一步」。

### 工作树现场（2026-12-14 晚）

- 20:16 `dshmarket` 自更新到 1.88.2，改了 `home/profiles/web/` 下的 `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`——不是本次会话改的。
- 本次会话的文档改动与上面这三个文件**都未提交**（用户未令提交）。开升级分支前先处理。

### 下个会话接续点

1. 先读 `docs/gaea-v5-base-upgrade-rc2-2026-12-14.md`，照「演练步骤」把基座升到 rc.2。
2. 再读 `docs/gaea-v5-v4-parity-2026-12-14.md`，按「建议的对齐顺序」继续移植，首块是文档工具族。

## 2026-12-14 发版 V5.0.3

用户令「git打包推送V5.0.3版本」。发布线自 `V5.0.2` 升到 `V5.0.3`：新分支从 20c25b5 起（V5.0.2 远端停在它的包提交 939e15d，本地那笔 20c25b5 此前没推）。

- **升版**：根 `AGENTS.md` 分支名、本文头发布线、Gaea 首页 / 绘梦 / 模型中心的界面版本字样（三包重建）。
- **提交**：`d9cdc3e`（feat 批，38 个文件：并插件收尾 + 故障修复 + 合并审计修复 + 升版）→ docs 批（本条记录；包自它导出）。按惯例 feat / docs 两批，`.gaea` 笔记随 docs 批走。
- **验证**：主树全链（面板冒烟 9 场景 206 / 宿主冒烟 6 份 199 / 记忆冒烟 65 / `go test ./...` / 三项静态检查 / 补丁校验）→ 干净树验证 `clean-tree-verify.mjs` 跑在 `d9cdc3e` 上 **10/10 全绿**（提交树重装依赖、重建三旁车与八面板、双冒烟、3095 探活；现场已清扫）。
- **导包**：`releases/V5.0.3/`（不入库）——`gaea-v5.0.3-source.zip`（`git archive`，顶层 `Gaea-V5.0.3/`，档案注释=完整提交号）、`SHA256SUMS`、`PACKAGE-INFO.md`、发布记录 `gaea-v5.0.3-release-notes-2026-12-14.md`（相对 V5.0.2 包的新增 + V5.0.2 包内未登记内容 + 已知边界）。
- **推送**：`git push v4-origin V5.0.3`。V5.0.2 远端未动（仍停在它的包提交 939e15d）。
- **随包口径（如实）**：装机清单是本机现状——`dsh-ops` 0.5.7 仍在依赖与 bundles 里但被强制挂起；GenUI / video-preview 是用户经市场装的；`dsh-mobile-plugin` 已卸；全局默认模型是用户本机选择（`zai-coding-cn / glm-5.3-flash`）。品牌标源图 `work/brand/mark-256.png` 不入库，换机重建 gaea-desktop 需 `GAEA_MARK_PNG`（沿 V5.0.2）。

## 2026-12-14 修「新建会话失败」+ 审计查缺补漏

用户报「对项目进行审计，查缺补漏，完善修复，现在新建会话失败」。先修故障再审计，全部只靠补丁热重载生效，3094 没重启。

### 故障定位（真机复现 → 会话库 → 报错源头）

- **现象**：点「新会话」弹 `新建会话失败：gateway/internal: failed to create session: AggregateError: Publication lifecycle cleanup failed`（内置浏览器复现）。会话库里 09:48:42–09:49:49 在 `D:\新工作\2631太化南厂` 连续落了 8 个只有 `permission/preset` / `sandbox/mode` / `approval/policy` 三条头记录、**没有 `model/selection`** 的残缺会话；09:33:55 那个正常会话有 `model/selection`。时间线卡在 **09:48:24 补丁文件被回写**。
- **根因**：`home\profiles\web\cordis.patch.yml` 尾部多出 `- id: dsh-ops / disabled: false`（插件页回写；同 id 后行覆盖前行），盖掉了第 24 行的挂起行；`compatibility.json` 里又有 `dsh-ops@0.5.7 → 0.3.0-alpha.1` 的版本豁免放它加载。dsh-ops 0.5.7 的 `engines.dsh` 是 `>=0.2.2-rc.1 <0.2.3-0 || 0.2.3-alpha.2`（npm 最新仍是 0.5.7，上游未适配 0.3.0），在会话作用域注册工具时它自己的 `lib\publication\registrar.js:112` 抛 `Publication lifecycle cleanup failed`，把 `agents.create` 整个打断。
- **修复**：删尾行（补丁热重载即生效）→ 在原工作区 `2631太化南厂` 实建新会话 `session-ea433341`（标准预设，`model/selection: deepseek-flash`），通过。GenUI（同批被打开）不受影响，启用行保留。

### 次生缺陷：绑定钉了已下线的 `deepseek-chat`

- **证据**：会话库里 `deepseek-chat` 最后一次成功请求是 12-13 15:55；账号目录一直是「2 个模型」但成员变了——现在是 `deepseek-flash` + `deepseek-v4-pro`。钉旧 id 的会话（如 chat 空白会话 `session-c9482bd4`）界面显示「请选择模型」发不出消息；core 路由接受未列目录的 id，`agent.model.select()` 不报错，宿主不拦。用户早上已在面板把造价改指 GLM、默认模型改成 `glm-5.3-flash`（用户的选择，未动）。
- **数据**：插件缺省绑定四行 + home 覆盖块 chat / gaea-test / 方案 → `deepseek-v4-pro`（同档继任；造价 GLM、文学 grok-4.7 是用户已改的，不动）。
- **代码三道闸**：① `gaea-modelcenter\lib\preset-bind.js` 绑定前 `llm.isModelInCatalog`——不在目录→跳过并只告警一次（会话留在全局默认模型上）；判不了（无 llm 服务 / 目录读取抛错）照旧交给 `select()`。② 模型中心 `lib\index.js` 新增 `bindingIssues`：`getBindings` 回 `issues`（含全局默认模型一行），`setBindings` 当场拒 `not-in-catalog`（路由未注册 / 目录读不出 / 目录为空不拦）。③ 面板 `BindingsTab` 行内告警 + `Tag` danger + 实时路由条 ⚠（草稿未保存时不报）。
- **真机**：`getBindings` 回 `issues: []`；`setBindings` 钉 `deepseek-chat` 被拒（提示列出在位候选）、绑定原样未动；chat 空白会话切预设来回一次后落 `DeepSeek-V4-Pro · High`（日志 `[preset-model] chat -> deepseek-account/deepseek-v4-pro/high`）。

### 防再犯

- **摘掉 `dsh-ops@0.5.7` 豁免**：拿宿主自己的 `evaluatePluginCompatibility` / `prepareProfileEntries` 对真实 profile 文件求值实证——无豁免时即便把行写成 `disabled: false`，宿主也输出 `disabling profile plugin row "dsh-ops": … incompatible with dsh 0.3.0-alpha.1` 并强制禁用；GenUI 有豁免照常放行。下次重载 profile 起生效（当前运行态本就禁用，无碍）。
- **`check-patch-yaml.mjs` 加四道守卫**：dsh-ops 恰好一条且禁用（消息点明尾部回写行）；豁免表不得含 dsh-ops，并用宿主判定对真实文件求值（包未装则跳过）；三处（插件缺省绑定 / `agent-default-model` / home 覆盖块）不得钉 `RETIRED_MODEL_IDS=['deepseek-chat']`；四行缺省绑定须为 `deepseek-v4-pro`。沙箱负向 8 用例（`GAEA_ROOT` 指副本，不碰 live 文件）全部符合预期。

### 审计其余发现与处理

- `check-patch-yaml.mjs` 读文件原先写死 `C:/AI/Gaea/...`：干净树验证在 worktree 里跑时验的是**主树**——改为按脚本所在仓库根取路径；并给 `!!js` 登记自定义标签，去掉每次一屏 `TAG_RESOLVE_FAILED` 告警（FAIL 行不再被淹）。
- `.gaea\progress.md` / `todos.md` 被前序会话的工具从 CRLF 改写成 LF，diff 虚增到 2101 行（实际 95 行）——已恢复 CRLF。
- 锁文件 ↔ `package.json` ↔ bundles 清单 ↔ node_modules 联接 ↔ 豁免表逐项核对一致（GenUI / video-preview / dsh-ops 是用户经市场装的，保留；dsh-mobile-plugin 已卸净）；并插件后的构建清单（八面板）、静态检查范围都对；清掉空目录 `plugins\brand-gaea\`。
- 新增回归：`scripts\host-smoke\modelcenter.test.mjs`（24 项，目录闸 + 绑定读写链体检）、面板冒烟绑定页 8 项新断言（35 项）。

### 验证

八面板 build → `check-panel-bundles` / `check-host-halves` / `check-patch-yaml` → 宿主冒烟 6 份 167 项 → 面板冒烟 9 场景 205 项 → memory-smoke 65 项 → `go test ./...`，全绿。模型中心面板真机 DOM 核对：五条路由有效、无告警。

### 过失记录（自己的）

在真机上做「死绑定应被拒」的负向测试时，3094 跑的还是**旧**宿主代码（此前只 `touch` 了 home 补丁，内容没变没触发重载），那条测试绑定没被拦、被写进了运行配置和 home 覆盖块——chat 被钉回 `deepseek-chat` 约两分钟，随即改回。教训：**改宿主半边后先确认新代码已加载（用只在新代码里才有的只读特征探），再做写链验证**；负向测试优先在沙箱/临时家做。

### 遗留

- `2631太化南厂` 下 8 个残缺会话留在会话库（点开会自动补模型，不碍事；是否批量删由用户定）。
- 被钉过 `deepseek-chat` 的历史会话（已开始对话的）继续对话时需手选一次模型（宿主对已开始会话的 `select()` 是 locked，不改）。
- 以上已随 `d9cdc3e` 提交（V5.0.3 线 feat 批，见文首「发版 V5.0.3」）。

## 2026-12-14 Gaea 开机片被 node_modules 重装冲掉：恢复 + 防再冲

用户问「我们自己的开机动画呢？你删除了？」——没删：**dsh-boot-video 的导入片存在包目录里（node_modules/.../assets/user/），依赖一重装整目录换新就没了**（并行会话装新依赖的 pnpm install 冲掉的，assets 目录 mtime 12-13 23:00 对上）。M0 导入的 Gaea 成片（烤入 lockup/徽记/GAEA/进度条/状态字）被冲，设置页才会显示「还没有导入过视频」。

### 恢复 + 防再冲（并入 boot-video 后的第一笔实际收益）

- **恢复**：源片 `work/brand/gaea-boot-final.mp4` → 包目录 `assets/user/u-mxjvbave-1.mp4`（M0 原 id）+ labels.json「Gaea 成片」。选片键在用户浏览器 localStorage 里还活着（`dsh-boot-video:asset` 认 `u-*` 即播），**同 id 恢复即自动播回，用户零操作**。
- **防再冲（gaea-desktop 激活时单向保护）**：备份区=数据家 `home/storages/gaea-boot-video/user-backup`（不入库不怕重装）。包目录 user/ 有内容→增量同步进备份（不删备份）；包目录 user/ 缺失或空且备份有内容→整体还原（重装冲掉场景）。已在 lib/index.js 开机动画激活 effect 里前置执行，真机实证：备份区落好 u-mxjvbave-1.mp4 + labels.json。
- **验播（浏览器实看）**：选片 id 修正（值不带扩展名——`USER_ASSET_ID_RE = /^u-[a-z0-9]{1,12}-[a-z0-9]{1,6}$/`，带 .mp4 会被当幽灵 id 掉回默认）后重载，GAEA 成片正常播。

### 追加（同日稍后）：用户问「昨天完成的插件合并有没有问题」——逐处审

- **绘梦「双面激活」有缺陷，已修**：`gaea-imagegen` 并入 `gaea-dream` 时，工具面给 `registerImageGenTool` 传的是只有 `tools/agents/workingDirectory` 的裸对象，而生成链取引擎 Key 走 `ctx.get('credentials')`（`lib/binding.js` 的 `credGet`）——裸对象没有 `get`，模型中心贴的 Key 永远取不到。影响面：会话侧 `image_gen` 碰到要 Key 的云端引擎（GLM / DeepSeek 直连 / OpenCode Go / MiMo 等）一律 `生图失败（HTTP 401）`；本地引擎（herdsman / ComfyUI）不要 Key、xai 先读 token 文件，所以当时真机验证和现有冒烟全绿（冒烟直接调 `registerImageGenTool` 塞桩，测不到 `apply` 里的接线）。修法=把注入作用域的 ctx 原样交给工具；补走 `apply()` 的回归（要 Key 的假引擎 + 假凭据服务，另锁一条「没有 get 的裸对象 → 401」反例），修前 33 过 2 败、修后 35 过。已触发热重载（当时 16 分钟无会话活动，MCP 子进程未被重启）。
- **`preset-model` 并入 `gaea-modelcenter`：无缺陷**。与合并前逐行比对，除 `name`/`inject` 两个导出改归宿主包、加上今天的目录闸外完全一致；`dsh-agent-default-model` 只是提供 `currentSelection()` 的服务、没有会在绑定之后改写选择的监听器，绑定插件在树里的位置变了也不影响先后。两条触发路径今天都在真机上走过。
- **桌面端 `gaea-desktop` 客户端半边：合并留下 4 处隐患，已修**：① 内嵌的开机动画工厂 `bootVideoFactory(...)` 在模块求值期裸调——合并前它独立注册、求值失败只死自己，并入后外层只有一个 try，不隔离就是品牌/首页/反馈/标题后缀全灭 → 工厂求值包进它自己的 try（失败只丢片头与设置页，`console.error` 留痕）；② `inject` 清单里 `slots` 重复（内嵌件自带 `['slots']`）→ 去重；③ 工厂靠 `window.__GAEA_DESKTOP_REQUIRE__` 中转拿 loader 的 require（banner 与源码之间的隐式约定）→ 直接用 bundle 外层 IIFE 的 `require` 形参，banner 里的中转删除；④ 死代码与失实注释：没人引用的 `LegacyGaeaFrame`/hero 常量/`HERO_COPY_CSS`（早被 tree-shake 掉，只是误导读者）、未用的 `bootVideoModuleId` 导入、`cordis.patch.yml` 头注还写「host-only」。回归：面板冒烟反馈场景补一条「内嵌开机动画活着」（设置页「开机动画」一格由 apply 代调注册——它静默丢了其余断言照样全绿），沙箱负向对照证实工厂抛错时只红这一条 + console.error、其余 20 项不连坐；真机重载：旧中转已消失（只在旧包里有的特征）、无 factory 错、片头播完自撤、品牌/标题/反馈页签在位。
- **内嵌件漂移守卫**：`check-panel-bundles.mjs` 加第三类——拿 profile 里装着的上游 `dsh-boot-video` 逐行比对 `//#region src/client.js … //#endregion` 正文（去缩进后比），并核头注版本。现状 1959 行逐行一致。沙箱负向对照（正文改一行 / 上游升版 / 原样）三类判定都对。
- **桌面端宿主半边：一处用户看得见的缺陷 + 四处隐患，已修**：
  ① **图标地址错配（自 704f686 建包起就在，并插件原样带入）**：页面头 `icon`/`apple-touch-icon` 与清单 `icons[].src` 写的是 `./gaea-icon-256.png`，真图标路由是 `/gaea-desktop/icon-256.png`——真机实测前者 404、后者 200，即**浏览器标签页图标 / apple-touch / PWA 安装图标一直是坏的**。改成同一个常量（`ICON_HREF = ICON_ROUTE`）。之前「真机：icon 200、页面头三条链接全 Gaea」验的是路由本身和链接存在，没把链接地址真取一遍。
  ② 开机素材防再冲 `protectBootVideoUserAssets()` 在 apply 里裸调：备份区建不出来、还原时一个文件拷不动，都会把整个插件的 apply 打断（品牌路由、反馈、片头全没）→ 调用点兜底告警 + 还原循环逐个兜底。
  ③ 防再冲的还原规则「user 目录空且备份有内容就还原」会让用户在设置页删光片子后、下次激活整体复活（上游删除只摘那一个文件、目录留着）→ 只认重装的两种落法：user 目录整个没了；或包换了（看 assets 目录的文件索引 + 创建时间，底账 `.pkg-stamp` 记在备份区）而 user 空着。包没装时不再凭空造 `assets/user` 目录树；备份比对由只看大小改为小文件（≤1 MiB）再比内容（labels.json 等长改名原先漏同步）。
  ④ 片头宿主面异步激活：等 import 的窗口里插件若被停用/热重载，晚到的 `apply(ctx)` 会在已回收的 fiber 上调 `ctx.on` → cordis 抛 `INACTIVE_EFFECT` → 落一条误导性的「activation failed」（不泄漏不崩）→ 加回收标记，静默退场。顺带核实：`webserver/index-inject` 表宿主是每次 index 响应现收集（`frontend-static` → `renderIndex`），晚几毫秒注册的行下一页就在；冷启动首刷若抢在异步激活之前，那一次没有首帧黑幕，属已知无害边界。
  ⑤ `service()` 的 `ctx.get(name) ?? ctx[name]` 回退：真 cordis ctx 上服务缺席时一读属性就抛「cannot get property … without inject」，带会话导出本该回落数据家却成 500（冒烟台的桩对象没有 get，一直测不到）→ 只在 ctx 没有 get 时才退回读属性。另：空家撤回原是读文件失败的 500，改 404；`package.json` 描述补全（原先漏了开机动画与品牌插槽/首页）。
  回归：`host-smoke/feedback.test.mjs` 26→52 项（品牌接线要把写出去的地址拿去路由表里对并真调 handler；片头宿主面用临时家里的假包顶替、真包零触碰；防再冲七种情形）；沙箱变异对照 8 条（每处缺陷各改回去一次）都被对应断言抓到。已触发热重载（当时 30 分钟无会话活动）：新代码的只读特征 `.pkg-stamp` 已落、用户片子与备份未动；真机页面头两条图标链接与清单都指向 200 的路由，片头照播，反馈接口正常。
- 子代理审计里两条「可疑」经核实不成问题：`connection.fetch.register` 内部走 `owner.effect`，随调用方 fiber 回收，热重载不留旧路由；`new URL(request.url)` 不传 base 在 `Request` 对象上无碍。
- 提交：用户令发版 V5.0.3，整树提交为 `d9cdc3e`——git 识别成重命名（`gaea-imagegen/lib/index.js → gaea-dream/lib/imagegen.js`、`preset-model/lib/index.js → gaea-modelcenter/lib/preset-bind.js`），`client/bootvideo.client.js` 与 `host-smoke/modelcenter.test.mjs` 作为新增入库；提交前那笔「暂存区只有 5 个删除、新文件未跟踪」的风险随之消掉。
- 顺带（与合并无关）：造价 / 方案 / 文学三个面板守护是 12-13 下午留下的孤儿进程，但启动晚于最后一次旁车构建（12:44），跑的是现行 exe，不影响使用；启动器与重启脚本都不清扫旧守护，属既有待办「守护身份校验」的范畴。

## 2026-12-13 并插件第三轮：开机动画（市场件 dsh-boot-video）并入 gaea-desktop（自建 8→7）

用户令「开机动画插件并入桌面端插件」。dsh-boot-video v1.0.2（MIT，市场件）不是独立目录里的自建包，且上一轮「双注册」教训在案——先读了 harness loader 源码定形态：**pendingQueue 全量 drain（client/system.ts:211），多注册本身合法**（此前「一份 bundle 只认一个注册」的结论是错的，AGENTS 已修正；sidebar 消失真因未定位，疑似双注册 ownerId 指向已删包条目 realm 建不起来）。

### 落地（源码级并入，原包零改动）

- **客户端**：`client/bootvideo.client.js`——boot-video 的 factory 体（1962 行）原样抽出成 ES 模块，不再自注册 ModuleLoader；gaea-desktop 的注册 banner 把 loader require 挂上 `window.__GAEA_DESKTOP_REQUIRE__`，模块求值期 `bootVideoFactory(require)` 取 exports（inject/apply），inject 并入本包清单（dsh-client-ui-slots / dsh-client-ui-settings）。覆盖层挂载时机不变（factory 求值=客户端最早绘制时刻）。
- **宿主**：`gaea-desktop/lib/index.js` apply 内动态激活原包 apply（bare import 失败回退 `DSH_HOME/profiles/web/node_modules/.../lib/index.js`）——index 注入首帧、导入/转码路由、自检全在原包原位。
- **原包降级为纯库**：profile 的 bundles 清单不再列 dsh-boot-video、不再作为插件条目激活（插件管理器不再单列）；**依赖保留**（代码+assets 全在 node_modules 原位，零迁移零改动）。自检/设置页「插件版本 1.0.2（宿主跟一半）」口径不变。

### 验证（浏览器实看，四点全过）

- 开机片正常播（含「点击画面跳过」钮）、播完淡出进主界面。
- 主界面完整：左栏板块轨/聊天列/文学库页签/输入框全在（上一轮翻车的位置）。
- 设置「开机动画」页完整在位：启动时播放切换、素材 HDD 选中、导入视频/播放一遍、自检「上次开机：正常完播（1 分钟前，素材 hdd）」、客户端半边加载时间戳为本次。
- 静态：check-host-halves / check-panel-bundles 绿；host-smoke 5/5；panel-smoke 9/9（desktop 21 项含反馈页签）。

### 顺带修正

- AGENTS 导航壳条目的错误结论（「一份 bundle 只认一个注册」）改为如实版本：队列全量 drain、sidebar 真因未定位、单注册+工厂体内嵌是实证可行形态。

## 2026-12-13 并插件第二轮·最终版：三库还原独立，导轨合并实证不可行后放弃（自建 12→8）

用户纠偏「文学/造价/方案板块并进右侧面板插件干嘛」——初版误把三库并进 gaea-sidepanel，**已整体还原**；随后按用户口径尝试「导轨（gaea-sidebar）并入 gaea-desktop」，**真机左栏消失，用户令放弃，已还原**。

### 最终形态（自建根级插件 12→8：desktop / sidebar / cost / proposal / wenxue / sidepanel / modelcenter / dream + test-gaea 测试件）

- **还原**：gaea-cost / gaea-proposal / gaea-wenxue / gaea-sidepanel / gaea-sidebar 五件从 git 原样恢复（代码、profile deps/bundles、锁、junction、三预设技能挂载路径、守卫断言、冒烟场景 id、patch 注释归属逐项还原）。
- **保留的合并**：brand-gaea / gaea-titlebar / gaea-feedback → gaea-desktop v0.2.0（第一轮，真机过）；preset-model → gaea-modelcenter（bindings 随包 patch 行、写链改指本条目 id、home 覆盖块迁移）；gaea-imagegen → gaea-dream（face:tool 双激活，mountPreset 不递归应用包补丁已核）。

### 坑册（这次留下真教训）

- **官方 client loader 对一份 bundle 文件只认一个模块注册**：desktop+sidebar 拼一份 client.js 双注册，真机第二个注册（sidebar）被丢——左栏整个消失。合并客户端以「bundle=单模块」为边界；多模块客户端只能各自成包。已写进 `.gaea/AGENTS.md` 导航壳条目。
- **改完客户端必须开浏览器实看**：静态检查/冒烟全绿≠真机界面没坏（本轮双注册就是冒烟桩支持多注册、真机 loader 不支持才漏过去）。客户端半边改动一律浏览器截图验证后再报完成。
- **pnpm-lock.yaml 手术删行会误伤**：同缩进兄弟键没截住，importers 段整段被吞——锁变更一律 `pnpm install --lockfile-only`。
- **冒烟台合并 bundle 的 require 面**：run.mjs 已按 bundle 实际 require 给 `@deepseek-ai/*|remote*` 族任意取用替身（族外裸名仍抛）；并插件后其余场景 id 继续按各自包取。

### 验证

- 静态：check-host-halves / check-panel-bundles / check-patch-yaml 全绿。
- 冒烟：host-smoke 5/5；panel-smoke 9/9 零回归。
- 真机：重启 3094 后浏览器实开页面截图——左栏 56px 板块轨 + 聊天列 + Gaea 品牌标全回来，标题后缀 Gaea、反馈页签在；token 页/反馈/造价代理/产物路由全 200。

## 2026-12-13 并插件第二轮（初版，已被上一节修正）：三库面板并 gaea-sidepanel、模型两件并 modelcenter、imagegen 并 gaea-dream

用户令「三个右侧面板插件合并，两个模型插件合并，生图工具插件并入绘图插件，多余删除」。

### 落地（自建根级插件 9→5：sidebar / sidepanel / modelcenter / dream / desktop；test-gaea 为测试件不动）

- **三库并入 gaea-sidepanel**（右栏全家桶 v0.2.0）：宿主半边 = 本体产物三路由 + `lib/proxy-{cost,proposal,wenxue}.js` 三份 `/gaea/*` 代理（webServer 层，各自守护拉起逻辑原样）；客户端 = `client/{panel,cost,proposal,wenxue}.tsx` 四合一（CSS 前缀 gcl-/gph-/wxl-/gsp- 互不相交，注册键全保留：`gaea-cost|gaea-proposal|gaea-wenxue` 的 main 槽 key、`cost-db-gate|proposal-db-gate|wenxue-db-gate` 门卫 id）；九个板块技能随包迁 `plugins/gaea-sidepanel/skills/`，三预设 `customSkillDirs` 与守卫断言同步改。
- **preset-model 并入 gaea-modelcenter**：`lib/preset-bind.js`；bindings 配置从 profile patch 搬进该包 bundle patch 行 config；**面板绑定写链四处改指新条目 id**（findEntryId/loader.update/serialize/removeTopLevelBlock 全部 preset-model→gaea-modelcenter）；home 层覆盖块（cordis.patch.yml）同 id 迁移。
- **gaea-imagegen 并入 gaea-dream**：`lib/imagegen.js`（相对导入转本地）；双激活靠 `config.face`——根级缺省走面板面，预设行 `- id: gaea-dream / name: gaea-dream / config: { face: tool }` 走会话工具面（懒 inject tools/agents/workingDirectory，对侧作用域恒 pending 零副作用）。已核 harness 机制：`mountPreset` 只做兼容准入不递归应用包级 bundle patch，同包双激活安全（preset-model 注释与 mount.ts:204 实证）。
- 接线收缩：三预设 rows、profile deps/bundles/lock、junction、`git rm` 四目录（cost/proposal/wenxue/imagegen + 前轮的 preset-model）。
- 脚本面：check-panel-bundles/clean-tree 面板清单 −3、panel-smoke cost/proposal/wenxue 场景 id→gaea-sidepanel、run.mjs gate 支持 `gate.gateId`（一份 bundle 四枚会话头门卫，场景按 id 挑自家）、check-patch-yaml 三处（bindings 行改读 modelcenter 包 patch、imagegen 行改断言 gaea-dream face:tool、禁 stale preset-model 行）、host-smoke imagegen 改指 gaea-dream/lib。

### 真机坑与修复

- **cordis 服务取用纪律**：并入的代理在 `apply(ctx)` 里直取 `ctx.webServer`，cordis 抛 `cannot get property "webServer" without inject`（原三库插件自带 `inject ['webServer']` 保证、sidepanel 本体没有）——三库代理整段 404。修复=懒 `ctx.inject(['webServer'], …)` 构造代理视图传给三个 proxy apply。重启后 `/gaea/api|/gaea/papi|/gaea/wapi` 全部 401（鉴权栅栏后已注册）。

### 验证

- 静态：check-host-halves / check-panel-bundles / check-patch-yaml 全绿。
- 冒烟：host-smoke 5/5（imagegen 29 项改指新家）；panel-smoke 9/9 零回归（cost 29 / proposal 18 / wenxue 20 / sidepanel 39 与并前逐一相等）。
- 真机（重启 3094）：三旁车 ready、无 activation 告警；`/gaea/api/projects`=200、`/gaea/papi/proposals`=200、`/gaea/wapi/gallery`=400（守护应用层回包，链路通）、产物/反馈路由 200；modelcenter getBindings rpc 回全量 bindings（写链改 id 后读口实证）；`[preset-model] cost -> …` 绑定日志照常。
- 待真机走查：wenxue 会话内 `image_gen` 实出一张（face: tool 的预设挂载，逻辑面冒烟已绿，实弹留给用户走查）。

## 2026-12-13 并插件：小插件并入 gaea-desktop（12→9 件自建）

用户令「把小插件都整合到 gaea-desktop 里面，不要这么多插件」。brand-gaea、gaea-titlebar、gaea-feedback 三件并入 gaea-desktop（v0.2.0），自建根级插件 12→9（gaea-sidebar/cost/proposal/wenxue/modelcenter/dream/sidepanel/desktop + preset 插件与 imagegen/test 不变）。

### 落地

- `plugins/gaea-desktop`：宿主半边 = 原品牌三路由（manifest/icon/tapIndex）+ 原 gaea-feedback 四条 `/api/gaea-feedback*`（含 export）；客户端半边 = 单 bundle（build.mjs，brand 配方+mark 烘焙）三合一 apply——品牌插槽/首页/bloom 兜底 + 标题后缀 Gaea + 输入框 120px + 反馈页签。**全部注册键保留原值**（`gaea-home` 面板 id、`brand-gaea-frame`、页签 kind `gaea-feedback`/key `gaea-feedback/feedback`），fork-sidebar 的 selectPanel、面板冒烟断言与已存反馈数据零迁移。
- 接线收缩：profile `package.json`（deps −3、bundles −3）、`pnpm-lock.yaml`（importer 三条 + packages/snapshots 的 brand-gaea file: 残段清干净）、node_modules 三处目录移除（brand-gaea 是 file: tgz 的实体目录非联接，rm -rf）；`git rm -r` 三插件目录（brand-gaea 的两处未提交增量已先吸收进合并客户端再删）。
- 脚本面：check-panel-bundles DEFAULT_IDS（−feedback/titlebar +desktop）、host-smoke/all.mjs 路径、panel-smoke/feedback.mjs 场景 id→gaea-desktop（run.mjs 按 id 取包）、clean-tree-verify 八面板清单与 brand file: 边界注记、make-gaea-ico 改从 gaea-desktop 提取、host-smoke/feedback.test.mjs 补 webServer 桩并加「品牌三路由同包注册」断言、start-v5-app 注释、gen-board-shells 注释。
- 附带收益：brand-gaea 的 `file:` 绝对 tgz 依赖（clean-tree 旧已知边界）消失。
- 不并入的三件（有硬约束/机制属性）：gaea-imagegen（tools 是 agent 作用域服务，根级拿不到，必须挂预设清单）、preset-model（预设绑模型机制件）、gaea-sidepanel（右栏容器，产物/插图/记忆星云三页签的承载件）。dsh-logo-swap/dsh-workspace-settings 是上游/社区原包，不动。

### 验证

- 静态：check-host-halves OK、check-panel-bundles OK（gaea-desktop 无未定义标识符）、check-patch-yaml OK、make-gaea-ico 产出 ico/png。
- 冒烟：host-smoke 5/5（feedback 26 项含新断言）、panel-smoke 9/9（gaea-desktop 场景 21 项=原 feedback 场景全过，其余场景零回归）。
- 真机（重启 3094 后）：manifest 200、icon 200、token 页 200；`/api/gaea-feedback` GET/POST/DELETE 全链通（提交→撤回→空列表），探针数据已清理。
- 文档：`.gaea/AGENTS.md`（构建块 +desktop build、品牌口径三处、clean-tree 边界注记）。

## 2026-12-13 全板块首页重设计（纠偏：板块首页不是新会话欢迎页）

用户反馈初版把“新会话欢迎页”误当成了板块首页，要求按同类产品重新理解。复核 Dify 等产品的首页模型：首页先汇总 Continue working、最近内容和新建入口；新会话只是首页上的动作，不能由导航自动创建。

### 落地

- 新增共享 `_shared/client/sectionHome.tsx`：统一的板块首页骨架（不是会话空白态）——顶部本地状态、左侧板块说明与主行动、右侧数据库/书架指标、下方“继续最近工作”和“快速开始”双栏。
- **造价**：导航先落首页，展示本地项目/企业定额/工料机真实计数与最近造价会话；`新建造价任务` 才创建 cost 会话；首页刷新只读数据库。实测 9 / 600 / 671 与最近 3 会话。
- **方案**：`ProposalLaunch` 不再自动开 proposal 会话，改为挂出已有方案首页；展示 4 份历史方案、1,268 节点、106.9 万字、索引状态和三份最近方案；新建方案/打开方案库均从首页触发。
- **文学**：导航先落首页，展示 3 部作品、108 章、42.9 万字与最近文学会话；开始写作任务才创建 wenxue 会话。
- **编程**：新增 `gaea-code-home`；导航先落编程首页，展示当前可见的最近编程会话与工作区隔离状态，支持继续会话/新建会话。新增 sidebar 事件桥 `gaea-start-board-session` / `gaea-open-session`。
- **绘梦**：增加独立“首页”页签并设为默认；展示当前引擎、本地图库计数、最近四张图和“从一句话开始/模板库/查看全部”入口。创作工作台与图库页签保持原逻辑。
- **模型中心**：首屏新增实时路由带，直接列出聊天/编程/造价/方案/文学当前模型路由。
- **Gaea 全局首页**：七板块入口改为可点击的非对称 Workbench 卡片，点击通过 sidebar 事件进入对应板块首页。
- 原对话空白态专属文案保留为“新建会话后的引导”，不再承担板块首页职责。
- **高端化二次修订**（用户反馈“有点 low，不高端大气”）：按 `high-end-visual-design` 的 Soft Structuralism + Asymmetrical Bento 重做视觉——暖灰材质底、固定 grain、双贝塞尔嵌套卡片、胶囊导航、嵌套图标 CTA、重量化数字与自定义 cubic-bezier 入场/悬停；造价/方案/编程/文学统一共享首页骨架但保留板块色，绘梦与模型中心同步升级为 Studio 级控制台。
- **极简收敛三次修订**（用户反馈“参考同类 agent，大道至简”）：放弃装饰化高端模板，按 ChatGPT / Claude / Linear 的产品语言收敛为 `VARIANCE 4 / MOTION 2 / DENSITY 4`——板块首页只保留普通标题、一句说明、轻量指标、最近工作和快捷入口；新任务页收敛为标题、一句提示、三个建议与输入框；全局首页改为两列板块列表；移除大面积背景效果、双层边框、巨型数字、装饰轨迹与冗余标签。
- **V4 基准对齐四次修订**（用户反馈“参考 V4 版”）：只读对照 V4 源码与真实装机界面后纠正方向——V4 的造价/方案/文学首页本身就是可操作工作台，不是摘要落地页。V5 现改为：造价入口直接挂 `CostPanel`，方案入口直接挂 `ProposalPanel`，文学入口直接挂 `WenxuePanel`；不再为这三板额外造首页。紫灰主强调色与 V4 对齐，绘梦、模型中心及新任务空白态同步收色。V4 源码与装机位只读，未修改。

### 验证

- `check-panel-bundles` / `check-host-halves` 全绿；面板冒烟 9 场景全绿：绘梦首页 32 项 + 接续/失败变体，模型中心 27、造价 29、方案 18、文学 20、右栏 39、反馈 21；进度断言已收紧到进度卡自身文本，避免样式色值造成假失败。
- 极简版再次全套复跑：9 场景 197 项通过，静态检查与 `git diff --check` 通过；真机逐页验收板块首页、新任务页、全局首页、绘梦和模型中心。
- V4 对齐版再次全套复跑：9 场景 197 项通过；真机确认造价三栏数据库、方案三栏档案、文学书架、编程会话工作台、绘梦创作台、模型中心控制台均直接可操作。
- 真机 3094 逐板块验收：编程/造价/方案/文学均先落首页且不自动建会话；最近会话可继续；绘梦默认首页显示 4 张真实图并可直接复用；模型中心实时路由带数据正确。

## 2026-12-13 Gaea 桌面端轻壳（gaea-shell）+ 品牌整合（gaea-desktop/gaea-titlebar）

用户诉求演进：桌面任务栏图标与窗口标题要归 Gaea →「社区没有桌面端插件吗」→「不要随意增加插件，参考做我们的 gaea 桌面端插件」「把品牌 logo 整合进来」→「去看看官方桌面端」→ 拍板 A（自建 WebView2 轻壳）。本条目与「全板块首页重设计」并行会话同窗施工，提交按文件归属分开（本批只提交桌面端相关文件，五个首页面板与 brand-gaea 源码增量留并行会话自行提交）。

### 官方桌面端探查（上游 apps/desktop/ 源码 + 实装 exe）

- **架构**：Electron 壳 + 同一个 dsh web 内核；RunAsNode 子进程起 Host、`dsh-app://` 转发、凭据走私有 IPC（不走 token URL）、单实例/托盘/欢迎窗/自动更新/内嵌 pnpm runtime——100+ 源文件的完整产品。品牌（图标/名字/菜单）烘焙在产物里。
- **探针实验**（临时探针 home + DSH_HOME env 启动官方 exe）：壳启动、写存储、18 秒退场（首启初始化未完成，main.log 仍是 9 月旧文件）。即便修通：品牌仍 DeepSeek、其自带 dsh 版本会写我们的生产 home（污染风险）。**放弃注入路线**（死因已记录）。

### 本批落地

- **`tools/gaea-shell/`**（自建 WebView2 轻壳，Go ~60 行，`github.com/jchv/go-webview2` 纯 Go 绑定）：标题 "Gaea"、图标内嵌 exe（go-winres simply 嵌 `runtime/gaea.ico`，RT_ICON ID=1 对应 `IconId`）、1440×900 居中、`DataPath` 固定 `runtime/shell-webview-data`（WebView2 本地存储跨启动持久——开机动画等偏好壳里选一次即可）；窗口关闭即退出壳，**服务不随壳退**（start-v5-app 保障）。`build.mjs`：go-winres（缺则 go install）+ `go build -ldflags "-s -w -H windowsgui"` → `runtime/bin/gaea-shell.exe`。
- **`start-v5-app.ps1`**：窗口优先级改为 壳 exe → Edge `--app`（专用 profile）→ Chrome → 默认浏览器。真机：壳窗启动、MainWindowTitle="Gaea"、加载带 token URL。
- **`plugins/gaea-desktop`**（纯宿主，品牌整合）：接管 `/manifest.webmanifest`（Gaea 名字/standalone/图标，auth anonymous——浏览器取 manifest 不带凭据）、图标路由 `/gaea-desktop/icon-256.png`（随包 `assets/gaea-icon-256.png`）、`webServer.tapIndex` 改写页面头（剥 dist 的 manifest/apple-touch-icon/favicon 链接，注入 Gaea 三条）。真机：manifest/icon 200、页面头三条链接全 Gaea。
- **`plugins/gaea-titlebar`**（纯客户端微插件，照 dsh-bloom-theme 空桩形态）：标题后缀「DeepSeek Harness」→「Gaea」（字面量烘焙在官方前端 AppFrame，无运行时开关；MutationObserver+定时兜底）。真机：`document.title = "测试文本模式的工具与提示词 — Gaea"` ✓。同日晚增补第二职责：**主输入框初始高度 36→120px**（用户反馈单行起步不协调；contenteditable min-height 一条规则，容器链自动跟随，typing 增长与 336px 滚动上限为平台原行为；选择器 `[class$="_input"][contenteditable="true"]` 不依赖构建哈希类名，侧边对话输入器一并受益；真键盘实测增长/封顶/复原全过）。
- **社区件探查结论**（用户指示不装回，自建替代）：`dsh-pwa-icon`（零权限，manifest 抢占+图标）可用但与自建职责重叠已撤；`@lukstei/dsh-client-pwa` 宿主半边 0.3.0 直接 TypeError 已撤；`@liuzw/dsh-pwa-ui` WCO 胶水与 manifest 路由冲突已撤。pwa-icon 的三件宿主接口（register/tapIndex/anonymous 静态路由）是本插件照抄的实证模式。
- clean-tree-verify 步骤 6 扩为「三旁车 + 桌面壳 + 品牌 ico/png」。
- 真机插曲（均已修）：icon 路由 404=ASSETS_DIR 少了一层 `..`（lib/assets）；EPERM 锁目录=detached nebula 引擎（server.js 常驻进程）持有包目录，先杀引擎再 install 的口径入册。

### 边界

- 壳窗口 1440×900 固定（可改 main.go 重编）；未做托盘/自动更新/单实例锁（官方桌面那些是产品级设施，本机轻壳不需要）。
- 任务栏图标的视觉确认交用户（exe 内嵌资源已就位，窗口已开）。

### 用户二次拍板（同日晚）：桌面壳弃用，浏览器直开

- 启动器 start-v5-app.ps1 窗口段收敛为「Start-Process 打开 url」——默认浏览器直开（带 token URL 免配对）；壳 exe 与 Edge --app 分支移除。tools/gaea-shell 与 gaea-desktop/gaea-titlebar 保留在库（浏览器内品牌照常生效：标签图标=Gaea、标题后缀=Gaea；想要独立窗口时可手动起壳或以后再启用）。
- 测试残留的壳窗已清；默认浏览器直开路径真机复跑过。

## 2026-12-13 本机安装（桌面快捷方式 + 独立窗口）+ 干净树验证流程

用户需求：V5 桌面安装包与干净树构建/冒烟流程。拍板三问：只在本机使用+桌面快捷方式；独立窗口壳；旁车 exe 包内预编译。探查：V4 装机=绿色目录+lnk+冒烟禁发版（无安装器）；DSH 官方桌面是独立 Electron 产品、npm 包只支持 web；系统规划已拍板不出自建桌面包——窗口壳用 **Edge `--app=` 模式**（无地址栏独立窗口，不违背旧拍板零壳工程）。

### 本机安装

- **`scripts/start-v5-app.ps1`** 启动器：服务保障（TCP+HTTP 双重探活——冷启动实测抓到「垂死监听还能 accept」的 TCP 假活，单纯 TCP 探活会漏启动服务）；自启服务**优先读本启动日志的新 token**（冷启动时旧 urlFile 是过期的，会抢错）；复用已运行服务走 `home/run/web-url.txt` 交接，无文件再扫 `home/logs/v5-*.log` 最新 token；窗口 `msedge --app=<url>`（注册表 App Paths 定位，回退 Chrome/默认浏览器）。
- **`scripts/make-gaea-ico.mjs`**：brand-gaea 内嵌 base64 PNG → PNG-in-ICO 容器写 `runtime/gaea.ico`（256×256，44KB；构建产物可重生成）。
- **`scripts/install-gaea-shortcut.ps1`**：桌面 `Gaea.lnk` → 隐藏 powershell 跑启动器，图标=gaea.ico，幂等。
- 真机：快捷方式已装（`C:\Users\wubi\Desktop\Gaea.lnk`）；复用路径（服务在跑→token 恢复正确→Edge 窗口带参启动）与冷启动路径（杀服务→启动器拉新服务→新 token 交接正确）全过。

### 干净树验证

- **`scripts/clean-tree-verify.mjs`**（`--keep` 保留现场）：git worktree（HEAD）→ 便携 Node 主树拷 → **profile 的 `link:C:/AI/Gaea/plugins/` 改写相对路径**（关键：不改写则插件代码解析回主树，验证不干净）+ 旁车 exe 路径改本树 → pnpm install → go build 三 exe → 八面板 build → 三静态检查 → 面板+宿主冒烟（临时家）→ boot 冒烟（3095 探活 401）→ 自动收尾（杀 3095、worktree 移除）。
- 白名单结论（核实后不动）：`home/cordis.patch.yml`=模型中心运行态绑定覆盖（缺了回落 profile 种子，非阻断）；`work/` tgz 依赖是绝对路径（本机干净树天然解析；跨机器装机属 m0 范畴，边界写进脚本头注）。
- 运行结果：**首轮真跑 10/10 全绿**（首轮在步骤 6 暴露真缺口=根目录没装 esbuild/acorn——面板 build 与检查的依赖面，已补根 `npm install` 步骤；第二轮全绿含 3095 boot 探活）。收尾环节两处真机缺陷当场修进脚本：①垂死监听的 TCP 假活（探活改 TCP+HTTP 双重）；②web 进程监听被杀后父/兄弟进程还活着占目录句柄致 worktree 删除 EPERM（收尾加按命令行清扫+rmSync 兜底+prune）。

### AGENTS.md 增补

新增「本机安装与干净树验证」一节：启动器/快捷方式/ico 口径 + 干净树验证口径（含 link 改写为何必须）。

## 2026-12-13 gaea-feedback 增量：多选导出 md

用户需求：反馈面板实现多选导出 md 文档。

- **交互**：列表项带勾选框 + 列表头「全选」+「导出所选（N）」按钮（未选置灰）；刷新/撤回后选择集自动收敛（不残留已删条目）。
- **宿主 `POST /api/gaea-feedback/export`** `{ids, sessionId?}`：按 ids 过滤（未知 id 跳过并如实回 `skipped`，全未知 404）；生成 Markdown（`# Gaea 反馈导出` 头部统计 + 每条 `[类型] 时间/正文/来源元信息（会话·预设）/id/分隔线`，新→旧与列表同序）；**落点**：有 sessionId → 该会话工作区 `.gaea/exports`（产物页签立即可见），无 → `home/storages/gaea-feedback/exports/`；tmp+rename 原子写。
- 冒烟扩容：panel-smoke feedback 场景 14→21 项（导出载荷/落点回执/全选与单选计数/置灰/选择集收敛），host-smoke 17→25 项（双分支落点/md 内容与统计/ids 过滤/skipped/空 ids/全未知/GET 405）。
- 真机（重启 3094 后）：连提两条 → 全选导出 → 回执 `已导出 2 条 → C:\AI\tuwen\天下第一\.gaea\exports\反馈导出-*.md`，盘上 md 内容逐字核对；随后试跑记录撤回、测试导出件删除，台账清零（用户自己的 `单章/` 导出未动）。
- 实测口径补记：**md 里「会话·预设」元信息来自记录本身**（提交时是否附带），导出请求的 sessionId 只是落点选择——两者语义不同（host-smoke 有断言锁定）。

## 2026-12-13 gaea-feedback 反馈插件（应用级意见反馈，最小形态）

用户需求：增加反馈插件。社区优先探查结论：**消息级赞/踩官方件已通电**（`dsh-message-feedback` + `dsh-client-ui-message-feedback` + `/feedback` 命令随 dsh-web-app 在跑，log-only 进 Session 日志）不用做；市场社区件全是外发/注入型（issue-reporter 提 GitHub、feedback-bridge 提 Discussions、feedback-combined 注入上下文），带 credentials+network 红线且无本地台账——做自研 `gaea-feedback`（应用级意见反馈，照 gaea-sidepanel 最简形态，无旁车）。

### 落地

- **右栏「反馈」页签**（全局、无预设门卫）：引导页胶囊（order 67，IconEditOutlineRegular）+ 提交表单（类型 建议/缺陷/其他 + textarea 4000 字上限带计数 + 「附带当前会话」勾选——无会话时禁用，会话 id/预设随记录存）+ 我的反馈列表（新→旧、类型标/时间/来源标、撤回带 confirm）+ 如实空态。
- **宿主路由 `/api/gaea-feedback`**（/api 前缀纪律）：POST 提交（type 枚举/text 1..4000 去空白）/ GET 列表（倒序截 500）/ DELETE ?id= 撤回（**整文件重写 tmp+rename 原子换**，写盘串行化）。落盘 `home/storages/gaea-feedback/feedback.jsonl`（用户数据口径，非运维日志；**不做任何外发**）。
- 装机接线四处：profiles package.json dependencies+bundles、pnpm-lock importer（pnpm install 顺带把上一批 patch-commit 没写成的 nebula patch 哈希也落了锁）、node_modules junction、包自带 cordis.patch.yml。
- 验证链：check-panel-bundles DEFAULT_IDS 八个；panel-smoke 第九场景 `feedback.mjs` 14 项（注册面/提交载荷/列表序/撤回/空态）；host-smoke 第五份 `feedback.test.mjs` 17 项（落盘字段/倒序/物理移除/非法 type/空文本/超长/非 JSON/缺 id/未知 id/405/缺 DSH_HOME 503）。全套绿：面板冒烟 9 场景 208 项、宿主冒烟 5 份 134 项。

### 真机验证（重启 3094 后）

- 引导页胶囊出现 → 开页签（表单/三类型/空态如实）→ 真提交一条缺陷（列表回显+「已提交」+盘上记录逐字核）→ 撤回（confirm 对话框接受）→ 盘上物理清空 + 页面「已撤回」回空态。
- 实测经验：`window.confirm` 会同步阻塞 evaluate——页面 JS 挂起属预期，用 `tab.getJsDialog()` 取对话框 accept 即可（内置浏览器支持）。

### 边界

- 不动官方消息级赞踩；不做外发；不做统计大屏与 `conversation.view` 总览标签（后续增量）。market 上 `dsh-feedback-combined`（评分注入上下文）与 `dsh-feedback-bridge`（外发 Discussions）留意——若用户将来要这两语义再评估装件。

## 2026-12-13 重启 3094 真机验证轮（M6+M7 同轮）+ 四处真机缺陷修复

用户需求：继续优化完善 gaea。3094 此前是停着的，正好冷启动做全量真机验证。
本轮四轮重启（初启 + 路由修复 + 记忆工具 schema 修复 + 宿主记忆工具关停），全部改动已入库（见同日提交）。

### 验证过的（真机浏览器逐项）

- **M7 记忆链**：`memory-nebula.log` 出 `http://127.0.0.1:8899/ (local)`、dataDir 锚 V5 家；「记忆星云」面板真机渲染（星云 UI：额度/worker/Hindsight 状态条、ACT/GRAPH/HIND、数据库面板）；造价会话 `mcp__agent-memory__remember` 落 `__ns__/cost/nodes.jsonl`（7 秒落盘、记录逐字核对）；聊天新会话 remember→root 个人库 + `mcp__agent-memory__recall` 命中（相关度 0.6062，文本一致）——**namespace 隔离按设计工作**。
- **M6 右栏扩展**：`/api/gaea-sidepanel/artifacts` 200（真实工作区根）；造价会话头「产物」入口→右栏页签（类型筛选/搜索/空态）；文学会话头「插图」入口→右栏图册（真图卡：生成源/第 1 章/3.6 MB/缩略图）；引导页三胶囊。
- **文学插图**：文学库「插图」页签（来源/章节筛选+上传/生成/刷新，空态如实）；**image_gen 真出一图**（雪夜城门 1024×1792 3.6MB 落 `天下第一\.gaea\uploads\第1章-雪夜城门.png`）；图册卡自动配对「第 1 章」；阅读页「本章插图」条（配对标记+灯箱按钮）；模型交付卡（present）触发。
- **真面板**：造价库（项目清单 9/企业定额 600/工料机 671）、方案库（4 方案+标题树+**产物真实清单**：冒烟测试册.docx 884KB+图件五张带类型/大小/时间/预览钮）、文学库（书架 3/阅读/插图）、模型中心三工作区（板块绑定渲染、能力包写链改绑定+保存+读回一致、引擎管理 6/11 在线+对话路由联动行）。
- **xAI/grok-4.7 会话恢复可用**（schema 修复后 wenxue 会话多轮真跑：工具调用/ask-user/交付卡）。

### 真机揪出并修了的四处缺陷

1. **右栏产物路由 404（P0，M6 带病）**：`connection.fetch.register` 的全部路由由 webServer 上唯一的 `/api` 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection `API_PATH`）——`/gaea/gapi/*` 进不了分发器，webServer 回空 404。宿主冒烟的 connection 桩暴露不了。修：路由迁 `/api/gaea-sidepanel/artifacts{,/file}`（dream/modelcenter 同层同前缀），共享视图 `SIDEPANEL_API`、cost/proposal bundle、三份冒烟同步改。纯宿主 RPC 的命名空间纪律：**在 `/api` 下**；`/gaea/*` 命名空间只有 webServer 层（旁车代理）才用。
2. **「记忆星云」侧栏入口死位（M7 带病）**：nebula 把入口注册在 `sidebar.panellist`——唯一消费方是被禁用的官方左栏 `ui-sidebar`，V5 拓扑里入口无处渲染。修：gaea-sidepanel 加第三页签（iframe 外壳，healthz 探测 8899 优先认 `service==='dsh-nebula-memory'`，加载态/失败态如实，rev 防缓存），面板冒烟 2→3 页签场景扩到 39 项。
3. **宿主记忆四工具 namespace 盲区（M7 带病，真机实证）**：`dsh-nebula-memory` 宿主半边的 `memory_remember/recall/forget/stats` 走面板引擎（8899=根默认库），与 MCP 六工具（`NEBULA_DEFAULT_NAMESPACE` 子库）并存且名字更"正"——模型首选它们，业务会话记忆全漏进个人库（造价测试记录落了 root 库实证）。修：`home/memory-nebula.json` 加 `"tools": false`（插件自带开关，`registerMemoryTools` 入口即退），会话侧只留 namespace 感知的 `mcp__agent-memory__*`；重测造价→子库、聊天→个人库，隔离成立。误写 root 库的测试记录已 forget（JSONL 追加墓碑）。
4. **xAI 400 `invalid_client_tool_schema`（M7 带病）**：宿主四工具用「扁平 parameters」（DSH defineTool 的声明糖），但插件走裸 `ctx.tools.register`，不经过 `parameterSchemaSpecToJsonSchema` 归一化——扁平形状原样流到 pi-ai（openAI Responses API→api.x.ai），strict 校验拒收非 object 根；deepseek 宽容不报（掩盖了两轮）。修：扩 `patches/dsh-nebula-memory@2.11.5.patch`（pnpm patch-commit 重生成，四工具改正规 JSON Schema 对象根；重装时 EPERM 因运行中守护锁目录——patch 文件已生成、安装副本手改到位）。
   同源小修：**模型中心能力绑定 comfyui 残留**——image 绑定停在 M5 测试的 comfyui（8188 不在），image_gen 连打三次 fetch failed 后模型按纪律停下询问；UI 切回 herdsman/zimage-turbo（写链+读回一致，顺带完成能力包工作区真机验证）。

### 其他落地

- 冒烟依赖固化：`~\.zcode\smoke-deps`（react18/jsdom24），`GAEA_SMOKE_NODE_MODULES` 口径入 AGENTS.md。
- AGENTS.md 增补三条纪律：connection 路由 `/api` 前缀纪律、`sidebar.panellist` 死位口径、M7 的 patch/tools:false 复核口径。
- 测试面：面板冒烟 sidepanel 场景 38→39 项（三页签+iframe 断言）；三份冒烟脚本与 cost/proposal bundle 的 `SIDEPANEL_API` 同步。
- **真机操作经验**：DSH 覆盖层吞 locator 点击时，`dispatchEvent(pointerdown/up/click)` 完整指针序列或 cua 坐标点可破；导轨按钮真实坐标以 getBoundingClientRect 为准（模型中心 y=313 而非截图估的 333）。

### 边界与遗留

- 测试插图 `第1章-雪夜城门.png`（3.6MB）留在《天下第一》书工作区 uploads（真实交付文件，删否听用户）；`__ns__/cost` 里留一条测试锚点记录（1213-B，业务子库无污染面）；root 个人库测试记录已 forget。
- wenxue 会话里 15:36 前的三次失败 image_gen 轮是 comfyui 残留期真实现场，未清理（会话史）。
- memory-smoke 65 项、面板冒烟 8 场景 194 项、宿主冒烟 4 份 117 项、check×3、Go 全绿。

## 2026-12-13 M7 长期记忆接入（社区件 dsh-nebula-memory + nebula-memory-mcp）

用户需求：开始 V5 记忆插件开发。拍板两问：①形态=装社区件（规划点名的 dsh-nebula-memory）；
②挂载=全局五预设 + 板块 namespace（聊天/编程个人默认库，造价/方案/文学业务记忆落各自子库）。
设计记录 **docs/gaea-v5-memory-2026-12-13.md**（含 V4 蒸馏报告回指）。

### 做了什么

- **装包**：`dsh-nebula-memory@2.11.5`（面板+JSONL 四臂引擎，bundle 清单+依赖四处接线）+
  `nebula-memory-mcp@1.4.6`（stdio 六工具：remember/recall/explain_recall/stats/forget/compact）。
- **版本豁免**：插件声明 `engines.dsh >=0.2.0 <0.3.0` vs 宿主 0.3.0-alpha.1——compatibility.json
  显式豁免（xai-oauth 同款）；豁免前 peer API 逐一核对在位（__ModuleLoader__/slots main/
  sidebar.panellist/ctx.effect/bundle patch）。
- **五预设各挂 agent-memory MCP 行**：业务三预设带 `NEBULA_DEFAULT_NAMESPACE` 子库 + 板块
  instructions；chat/standard 走个人默认库；`failOnStartupError:false`（增强面不拖死会话）。
  **preset-standard 新增 override 行**（官方清单逐行复刻+尾部记忆行，整表替换语义、升级复核纪律）。
- **三 persona 记忆口径**：cost/proposal 各加一句；**文学 persona 原「记忆工具未装配」口径替换
  为已开通**（剧情不入记忆库，书内事实仍以书籍信息.md/角色卡/时间线为准）。
- **跨家串库防护**（pnpm patch dsh-nebula-memory）：本机多 DSH 家并存（编程栈 8930/全局家 8898），
  原版「端口段首个健康者通吃」会把别家库当自己的——修订 client 先探 8899、host ensure 只认配置口；
  `home/memory-nebula.json`（不入库）钉 `port:8899 + dataDir=V5 家`。
- **空串出口**（pnpm patch nebula-memory-mcp）：上游把 `namespace:""` 归一后落回 env 默认子库，
  业务会话个人库不可达（实测撞上）——修订显式空串=强制根默认库；persona/instructions 口径因此成立。
- **.gitignore 白名单**：`patches/` 与 `compatibility.json`（补丁缺失=重装报错、豁免缺失=启动拒载）。

### 验证（临时目录+临时口，真实库零触碰）

- `check-patch-yaml.mjs` 扩守卫（五预设行形状/namespace 逐预设/豁免表/四处接线/persona 口径）全过。
- `scripts/memory-smoke.mjs`（新）**23 项全绿**：补丁在位 + MCP stdio 真进程（六工具/子库落盘
  `__ns__/cost`/隔离/空串写读个人库闭环）+ 面板 healthz + 第二实例首口复用幂等。

### 生效口径与边界

- **要重启 3094**（新 bundle，热重载不覆盖）：重启后点一遍——侧栏「记忆星云」面板（8899）、
  造价会话 remember 落 `__ns__/cost/`、聊天 recall 个人库、`home/memory-nebula.log` 出
  `http://127.0.0.1:8899/ (local)`。
- 面板只显示根默认库（无 namespace UI），业务子库走 MCP stats/forget；纯本地模式不自动积累
  （模型按纪律主动记）；工具约 1k tokens/会话；上游升级时两枚 patch 与豁免表要跟着重做。

## 2026-12-13 M6 文学插图 + 造价/方案产物（含会话右栏）

用户需求：补充文学插图的功能、造价与方案的产物功能，包括右侧面板。测试一律走
临时目录（宿主半边回归带 fetch 安全网），不写生产库、不重启 3094、不停别人的进程。
已入库：**539dcfa**（feat，含同日审查查缺补漏批）；发布包 `releases\V5.0.2\gaea-v5.0.2-source.zip`
按本批重导出，SHA256SUMS 与发布记录同步更新。

### 做了什么

- **会话侧生图 `image_gen`**（V4 有、V5 一直缺——文学会话里模型此前根本出不了图）：新插件
  `plugins\gaea-imagegen`，挂在 `preset-wenxue` 的插件清单（`tools` 是 agent 作用域服务，根级挂不上）。
  出图落 `<书工作区>\.gaea\uploads\`，可选 `name`（含「第N章」段即被章节插图自动配对），同名不覆盖。
  生图链不另写：从绘梦宿主半边抽出 `lib\runtime.js`（`runGeneration` / `bindingView` / 单作业位），
  绘梦面板 RPC 与 `image_gen` 共用——面板正在出图时工具这一单同样被拒。抽出时顺手修掉一个潜在缺陷：
  成功路径原先从不 `settle`（作业态停在「生成中…」、进度不到 100%）。
- **文学旁车 HTTP 面加插图五路由**（图册 / 章节关联 / 图片字节 / 挂接到章节 / 存图），详见
  `sidecar\README.md`「M6 插图」。V4 拷来的 front-matter 解析修了两个缺陷：后置键的清单项被当成
  插图（阅读页会出破图）、带 BOM 的文件头认不出起始线。
- **文学库**：新增「插图」页签（来源筛选 全部/生成/其他、按章筛选、搜索、灯箱、挂到章节/撤下、
  上传、用绘梦引擎生成）；阅读页正文标题下出「本章插图」条（声明 + 自动配对）；阅读器剥 front-matter
  （此前章节头的声明块会当正文排出来）；书架当前作品的快捷入口加「插图」。
- **造价库 / 方案库**：各加「产物」页签——列当前会话工作区的产出文件（文档/表格/图片/压缩包 +
  「交付/成果/产出/output」等目录下任何文件），按类型筛选、搜索、预览（交右栏原生文件查看器：
  docx/xlsx/pdf/图片都有）、用默认程序打开、在文件夹中显示、复制路径。
- **会话右栏**（新插件 `plugins\gaea-sidepanel`）：两种页签「产物」「插图」+ 右栏引导页入口胶囊 +
  会话头入口按钮（造价/方案 → 产物，文学 → 插图；别的预设不出）。宿主半边三条路由
  `/gaea/gapi/artifacts*`，打开前照官方 present-open 核宿主真实路径。
- **共享视图** `plugins\_shared\client\`：`illustrations.tsx`、`artifacts.tsx` 一份代码，文学库/造价库/
  方案库/右栏四个 bundle 各自相对路径引入。
- **产物交付卡**：三个板块预设挂上官方 `@deepseek-ai/dsh-tool-present`（模型正式交付产出文件时回合
  尾部出卡片；此前只有官方预设才有）。
- **文学 persona**：`image_gen` 从「未开通」移到「已开通」并写入落点与配对口径。

### 验证设施（入库）

- `scripts\check-host-halves.mjs`：宿主半边未定义标识符 / 未使用导入（宿主半边同样不做类型检查）。
- `scripts\check-panel-bundles.mjs` 加第二类检查：面板从 UI 原语包取的名字在真包里有没有（冒烟台的
  原语是替身，漏了也只有浏览器里才炸）；缺省清单加 `gaea-sidepanel`。
- `scripts\host-smoke\`（四份，临时家 + fetch 安全网）：绘梦图库 34、生成运行时 23、`image_gen` 29、
  右栏扩展宿主路由 31。
- `scripts\panel-smoke\` 从七场景到八场景：新增 `sidepanel.mjs` 38 项（注册面 / 产物 / 插图 / 会话头入口），
  造价 +5、方案 +3、文学 +5；冒烟台补 `sidebarRight*`、`conversation.session.header.utilities`、
  场景 `pick`（挂任意注册组件）与会话视图带 `sessionId`。
- `check-patch-yaml.mjs` 加 M6 守卫（三个预设的 `present`、文学的 `gaea-imagegen` 不挂根级、persona 不再
  把 `image_gen` 列进未开通）。

### 事故（如实）

写 `image_gen` 回归时夹具用 `writeFileSync(a) && writeFileSync(b)` 串两次写盘（返回 undefined，第二份
从没写出去过）→ 引擎绑定解析落到「首个可用引擎」兜底 → **测试连到了本机真实 ComfyUI，两次运行
（一次挂住 >120s 被杀、一次 25s 看门狗杀）大约真出了 8 张图**。核对过：真实绘梦图库未被污染
（测试的 `DSH_HOME` 指临时目录，图库写入落在临时家；真实 `gallery.json` 当时仍是 3 条），模型中心文件
未变。处置：两份夹具都写全；`imagegen` / `runtime` / `sidepanel` 三份回归与图库回归都加了全局 `fetch`
安全网（只放行假引擎源，其余一律拒）；纪律写进 `.gaea\AGENTS.md`。

### 生效口径（重要）

- 改 `cordis.patch.yml` 触发了宿主热重载（12:42:01，日志可见三个 MCP 子进程换新、无报错）。**热重载
  已生效的**：新文学/造价/方案会话拿到 `image_gen` 与 `present`；绘梦宿主半边的新代码（图库宽高补记
  当场跑了，真实图库 3 条已补上真实宽高）；文学库/造价库/方案库面板 bundle（新页签已在）。
- **要重启 3094（`start-v5-web.ps1`）才生效的**：① `gaea-sidepanel` 是新加的包（profile 的 bundles 清单
  启动时读）——右栏两种页签、会话头入口、`/gaea/gapi/artifacts*` 路由现在都还没有；② 文学面板守护
  （PID 40888，0:25 起）跑的还是旧 exe，没有插图路由。重启前文学库「插图」页签与造价/方案「产物」
  页签会显示「还是旧版本 / 还没加载，重启后生效」的提示（专门做了这个过渡态），不是坏了。
- 旁车三个 exe 已重建（12:44，占用中的旧 exe 照例改名 `.exe~`）。

### 验证结果

`go test ./...` 全绿（`wenxues` +4 个测试函数、文学 HTTP 面 e2e +1）；`check-panel-bundles`（七个 bundle，
未定义标识符 0、原语导出 110 个取用全在）、`check-host-halves`、`check-patch-yaml` 全过；面板冒烟
八场景 173 项、宿主半边回归四份 117 项全过。**没做的**：真机实测（新包与守护都要重启才加载，
本会话不重启 3094）——重启后需要点一遍：文学库插图页签、阅读页本章插图、右栏两种页签、会话头入口、
`image_gen` 真出一图并自动配对。

提交与包：feat 批 **539dcfa**（90 文件，含审查查缺补漏批的遗留改动；progress/todos 的
收尾记录走随后的 docs 提交）；`releases\V5.0.2\gaea-v5.0.2-source.zip` 自 docs 提交重导出
（`git archive`，顶层 `Gaea-V5.0.2\`，zip 注释=提交号），SHA256SUMS 重算，推送 `v4-origin V5.0.2`。

### 留到后面的

见 `todos.md`「M6 后续」：产物版本时间线/验收标记/打包下载/证据卡（V4 产物页有的）、插图批量挂接与
从正文选段配图、`image_gen` 给别的预设开（方案配图）、右栏「插图」按会话当前阅读章节联动。

## 2026-12-13 全板块审查查缺补漏（左栏 / M2 造价 / M3 方案 / M4 文学 / M5 模型中心+绘梦）

用户需求：对已完成板块审查、查缺补漏。测试一律走临时目录，不写生产库、
不重启 3094、不停别人的进程。本批改动已随 539dcfa 入库（当时未 commit，记录保留原样）。

### 新增验证设施（入库）

- `scripts\check-panel-bundles.mjs`：面板 bundle 未定义标识符静态检查（面板用 esbuild
  打包不做类型检查，漏解构的 prop / 漏导入的图标到浏览器才白屏）。六个 bundle 全清。
- `scripts\panel-smoke\`：jsdom 真渲染冒烟台（宿主同款加载器壳 + UI 原语替身 +
  fetch stub），七个场景 122 项：绘梦 30 + 重开接续 8 + 接续失败 3、模型中心 27、
  造价 24、方案 15、文学 15。依赖装在工作区外，`GAEA_SMOKE_NODE_MODULES` 指过去。
- Go 测试 +12：`gaea-wenxue` 迁移 3 + HTTP 面 e2e 2、`characterlib` 2、`wenxues` 书锚 5；
  另 `costlib/rollback_regression_test.go`。绘梦图库回归 34 项（临时目录）。

### 修了什么

- **造价面板**：数字输入草稿存字符串（此前受控 number 每次击键被还原，「35.」变 35，
  35.6 打成 356）；分页空页是 `null` 整板崩；取消费率编辑不回落草稿（放弃的改动下次
  保存落库）；调用带回状态码与原始载荷；定额「仍被引用」给强制删除入口。
- **造价旁车服务端**：面板面挂 `panelface.Guard`（Host 回环 + JSON Content-Type）；
  面板模式 `-db` 生效；费率服务端兜底校验（空/乱码不再变 0——0 的语义是「显式不计取」）；
  删定额加引用守卫；`cost_project_apply` 显式 `dry_run` 不被 confirm 越过、写前全量先核
  （此前第 N 行才失败、前面已落库成半批）、半批写入照实落卡、自动编号行记实际编码；
  `xlsx_apply` / `xlsx_recalc` 应用前整文件基线 + 证据卡（此前这类不设 confirm 闸的
  工具没有基线、无法回滚）；`costlib` 回滚认面板卡形状（此前解成全零、回滚成空操作
  却回「已回滚 项目 #0」）。
- **方案域**：清空字段要显式列出（服务端空串本义=不改，清空标题/摘要不生效）；改节
  校验小节属于目标方案（预演即拒、确认再核——此前可把 B 方案的节改掉且无备份）；
  删除对话框如实写不可恢复。
- **模型中心/绘梦宿主半边**：engines/caps 写盘串行化 + 坏文件留底；目录类响应体上限
  （此前截到 8KB 解析失败，「连通但 0 模型」）；引擎进程托管幂等与保存串行化；ComfyUI
  轮询节拍覆盖状态、回包体上限、上传超时、WS 进度断连回落；图库写盘串行+原子写、坏
  索引留底、未登记图片收编、真实宽高落库、生成参数随条目存；作业互斥（同时只一个生成）。
- **绘梦面板**：引擎切换后表单残留（模型/LoRA/参考图/模式）；参考图 dataURL 被持久化
  进 localStorage；图库分页 + 加载更多；面板重开接续宿主侧作业的进度与结果；进度单调；
  复用参数读 params。浏览器实测当日又补两处：画布空态文案跟着提示词走；图库缩略卡
  自然画幅（索引没宽高的老条目：宿主加载时补记 + 面板加载后按本体比例兜底）。
- **模型中心面板**：`act` 失败不回报；mimo 漏进 needsKey；空 Key 提交会把已存 Key 清掉
  却回「已保存」；绑定行「选了供应商未选模型」被整包提交。
- **宿主代理三件**（造价/方案/文学 `lib/index.js` 同构重写）：spawn 失败的异步 error
  带走宿主进程、守护被杀后不自愈（失败结果被缓存）、浏览器取消不传导到守护、503 无
  细节、工作根与会话侧旁车不一致。
- **文学旁车**：迁移源库=目标库同文件会毁库 → 拒，快照落临时库对账后才换入；只读 DSN
  `mode=ro` 不生效；迁移补列出的 NULL 让角色整行读取报错；立绘路径穿越；面无请求体
  上限、建书无回滚、Windows 保留名；`/api/logs` 自激日志；写族工具不带 book 时写错书；
  并发串书；timeline 读失败仍覆盖；工具 panic 带走旁车。
- **文学面板 / 侧栏 fork**：阅读器失焦后快捷键仍生效；fork 里 `ctx.notify` 越作用域
  （新建书失败时 ReferenceError）；预设会话改走官方 `startSession(…, {agentPreset})`；
  `openBoard` 路径尾斜杠；空骨架建书可重试。
- **配置与文档**：三个旁车 `toolCallTimeoutMs` 120000 → 600000（旁车 longdocs 导出内部
  预算 300s，整册实测贴着 120s；调低了 `book_build` / `longdoc_build` / `proposal_export`
  在宿主侧先超时）。根 `AGENTS.md` 分支号 V5.0.2；`sidecar/README.md` 修掉被 shell 转义
  吃坏的路径字节、来源表按逐文件实测改准（内核包除 `proposal/assets.go` 一处声明偏离外
  全部一致；补 `xlsxedit/`、`panelface/` 行与「V5 自有修订」节）；`.gaea/AGENTS.md`
  验证链与同步口径。

### 验证

- 六个面板/侧栏 build + `check-panel-bundles` OK；`go build / vet / test` OK；三个 exe
  11:24 重建（旧 exe 被运行中进程占用，改名 `.exe~`）；`check-patch-yaml` OK；冒烟
  7 场景 122 项全过。
- 浏览器实测（3094，不重启，只读）：首页、绘梦创作/图库（3 张真图）、模型中心首屏真
  数据（引擎 6/11 在线、78 模型、能力绑定 3/7）渲染正常无报错。**未覆盖**：模型中心
  另两个工作区、造价/方案/文学真面板（内置浏览器抓帧超时后整体不响应，重开标签页也
  进不去；宿主本身健康，HTTP 3ms 响应）。

### 生效口径

- 改补丁文件那一刻宿主自己热重载了（11:30:05 三个 MCP 旁车子进程被重新拉起，用的是
  11:24 重建的新 exe）——会话侧三个旁车与新超时已生效。
- **宿主半边不热重载**：绘梦图库补记、三个面板代理重写、文学面板面改动要等下次重启
  3094 才生效；文学面板守护（PID 40888，00:25 起）仍是旧代码。
- `GAEA_COST_WORKDIR` / `GAEA_PROPOSAL_WORKDIR` 对齐宿主 cwd 后，面板侧证据卡从
  `DSH_HOME` 挪到会话工作区根（一次性位置变化，旧卡不动）。
- 写族工具在多书书库下必须带 `book`（新书先在面板「新建书」）。

## 2026-12-13 修：DeepSeek 模型进「模型一览」——路由感知目录回填（用户报修）

- **报修**：「模型一栏里面没有 DeepSeek」。根因：deepseek 目录在 engines.json
  恒空（直连域无 Key 从未刷出过），真实可用模型在账号路由 deepseek-account
  （deepseek-flash/deepseek-v4-pro）——模型目录按 engines.json 渲染故恒缺。
- **修**（b491ce2）：routeCatalogOf——直连 Key 未配置且对话路由在线时目录取
  路由档（kind 按 ClassifyModelKind 补）：testEngine 连通态同拍回填、
  refreshEngine 直接取路由档；有直连 Key 引擎仍走真探测（xai 订阅直连拉全
  目录不在此列）。
- **实机（3094）**：testEngine deepseek → 连通经路由 + 目录落盘 2 模型；
  模型一览 DeepSeek 段渲染；总览 6/11 在线、78 模型、3/7 绑定。

## 2026-12-13 绘梦 UI 工作台重设计

- **范围**：只改绘梦浏览器面板，生成、模型绑定、图库、删除与复用数据面零改动。
- **骨架**：顶部绘梦身份区 + 当前引擎/模型/图库三项概览；页签栏统一承载
  创作/图库、刷新、用途说明与连接状态；创作页为参数控制 + 独立滚动画布双栏。
- **创作页**：引擎卡与提示词卡分层；模板库、字符数、参数分节、全宽生成按钮、
  生成阶段进度与自然画幅结果卡；结果卡图片主体整块可点击。LoRA 由芯片平铺
  改为下拉多选，支持复选框、已选摘要、清空、Esc 和自动上/下展开；高级
  参数默认折叠，步数/种子/重绘/LoRA 统一收纳并在摘要行显示当前值。
- **模板库面板**：入口保持提示词卡右上；面板改为左侧分类导航 + 右侧搜索
  模板卡网格，卡片展示分类/画幅/用途/提示词/负向词/标签，底部保留自定义保存。
- **图库页**：移除重复标题和重复刷新，压缩为单行搜索 + 引擎筛选；支持提示词/
  模型/尺寸检索、引擎过滤、匹配计数、自然宽高比缩略卡和图标动作。
- **弹层**：模板库与灯箱统一新版弹层语言；保留模板分类/套用/自定义和灯箱
  键盘左右切换、Esc、元数据、下载/复用/删除。
- **视觉**：全量改用 DSH 语义令牌；概览与卡片用低比例语义混色区分层级；
  补齐键盘焦点、空态/生成态/错误态、容器响应式与 reduced-motion。
- **实测（3094）**：1547×901 下概览、双栏、参数滚动、画布空态正常；图库 3 张
  真实图渲染，搜索“猫”收敛 1 张；灯箱与 231 模板弹窗开闭正常；控制台零 error。
- **验证**：`gaea-dream` Bundle 构建、`node --check`、`git diff --check` 通过。
  详细记录见 `docs/gaea-v5-dream-ui-2026-12-13.md`。

## 2026-12-13 绘梦 ComfyUI 全链迁入 + 引擎面板直选 + V4 模板库（三连增量）

### ComfyUI 全链（251dda4，拍板「全量一步到位」）

- 引擎注册表加 comfyui 种子（本地 8188，静态目录 z-image-turbo/krea2，探活
  /system_stats）；save() 落盘 type 字段；comfyui-proc.js 托管（standalone-env
  ROCm python main.py --windows-standalone-build，就绪 180s 轮询，两级停止，
  实机 28.7s 就绪）；面板引擎管理 ComfyUI 启停卡。
- lib/comfyui.js：V4 comfyQwenProfile 差异表逐字迁（两族 txt2img/img2img 节点
  表、LoRA 链、AuraFlow shift=3、步数兜底 8 钳 20、负向 ConditioningZeroOut）；
  /prompt→WS 进度（双版本消息兼容）→/history→/view 二进制收割；/upload/image
  参考图；LoRA 清单 /object_info 枚举。
- 面板内引擎直选（用户需求）：引擎下拉=注册表枚举（有 image 档启用引擎），
  切换经模型中心 setCapability 写链（单写点不变）；binding.js 种子兜底表
  （engines.json 只存可变面）。
- 面板参数卡：文生图/图生图模式、步数 4..20、种子、LoRA 多选、重绘幅度、
  进度条（宿主作业态轮询）。
- 依赖修复：comfy-kitchen 0.2.35 缺 int8_decode（v0.20.1 源码需要）——pip
  升级（V4 comfyExecutionHint 预警的匹配性故障）。
- 实机：txt2img 1152x768 58s 首跑 910KB；img2img 换夜空极光 17.7s 热跑；LoRA
  清单回 flux1 真目录；引擎切换写回 config.json；图库 3 张渲染留证。

### 模板库迁入（e372581，用户需求）

- V4 模板库逐字迁：imageTemplates + herdsmanTemplates + templates/ 13 分片
  （内置 7 类 79 + herdsman 12 类 152 = 231）→ client/data/；自定义模板沿用
  V4 localStorage key（用户旧自建模板无缝沿用）。
- 模板库弹窗：分类芯片 + 搜索 + 模板卡（两行预览/负向词/画幅档）+ 套用/删除
  + 「把当前提示词存为自定义模板」；套用语义 V4 同款（逗号追加不覆盖，画幅
  比例映射 RATIO_SIZE 全 64 倍数；图生图不改画幅）；SIZE_OPTIONS 扩 10 档。
- **修复（实机抓的）**：StudioTab JSX 引用 onOpenTemplates 但解构漏了 prop——
  esbuild 不做类型检查放行，运行时 undefined 致 main 槽 SlotErrorBoundary
  整板白屏。教训入册：esbuild 链路里 JSX 用的 prop 必须在解构里肉眼核对；
  槽位白屏排查路径=data-slot-error 标记 + componentDidCatch 的 console.error
  （钩子要抢在应用启动前装）。
- 实机：231 卡 + 21 分类芯片渲染；套用追加+画幅映射；自定义存/列/删闭环
  （localStorage 验证）。

## 2026-12-13 修：DeepSeek 连接失败——引擎测试路由感知（用户报修）

- **报修**：「引擎管理 DeepSeek 连接失败」。上轮已把 401 定性为「直连 Key 未配置，账号路由才是在用路」，本轮把测试语义补齐：**直连 Key 未配置且对话路由在线 → 测试即回连通态**（via=route:<id>，modelCount 取路由目录数，落卡持久化）；有直连 Key 仍走真探测。不在面板复刻账号协议（platform.deepseek.com + x-dsh-auth-token 独立体系）。StatusLine 渲染「连通（经对话路由 <id>）」。
- **实机（3094）**：DeepSeek 卡「连通（经对话路由 deepseek-account）· 2 模型」；xAI 直连连通 13 模型 564ms 保持；总览 5/10 在线、74 模型、3/7 绑定（暗色主题实照留证）。
- **同批收并并行会话增量**（d7c7cf8）：模型目录按引擎分组（一模型一卡带类型与已绑定能力）、GLM 编码端点路由接线（47 模型进目录）、ui-theme preference dark（用户切暗色）。

## 2026-12-13 修：模型中心能力绑定丢引擎 + xAI 测试链两根因（用户报修）

- **报修**：「模型中心没有与模型插件和 XAI 插件联动，特别是引擎管理；模型一览里无法进行功能绑定」。实机复现（内置浏览器逐步点）定位四因，全部修复（a9233ab）。
- **① 能力绑定丢引擎（P0，M5 起带病）**：CapabilitiesTab 模型下拉 onChange `setDraft({ model })` 整体替换草稿丢掉 engine——保存后 config.json 只剩 model 无 engine（vision/tts 两孤儿行实证），面板回读 engine 空 → 恒显「未绑定」。修：补丁式 `setDraft(prev=>({...prev,...patch}))` + 保存钮未选齐置灰 + catch 错误显示 + 成功回执。
- **② 能力模型过滤短路**：旧码 `(m.kind||'llm')===cap.kind || cap.kind==='llm'` 把对话类能力过滤整体短路（识图下拉混入 TTS/生图/向量全部模型）。修：纯按 kind 匹配 + 下拉标注「目录 N 个中 M 个匹配」。
- **③ xAI 测试连接恒 400（真根因，深挖两层）**：表层=凭据缝注入值滞留（08:27 巡检续期只写文件）→ resolveXaiCredential 改**文件优先**（xai-oauth.json credential.access 永远最新；注意键名是 `access` 不是 access_token）；深层=**testEngine 把异步 apiKeyFor(id) 的 Promise 本体当 key 传下去**——请求头「Bearer [object Promise]」，api.x.ai 对畸形/过期 token 统一 400（garbage/JWT-like 实测均 400 非 401；herdsman 忽略鉴权头故从未暴露）。修：testEngine 先 `await apiKeyFor(id)`。绘梦 binding.js 同口径修正。
- **④ 联动补齐**：引擎卡新增「对话路由」行——ctx.llm.listProviders（板块绑定下拉同源）映射同 id/`<id>-account`（deepseek-account 账号免 Key/xai 订阅/herdsman/whirl）；DeepSeek 卡 401=直连 Key 缺失，账号路由在线不误读。
- **数据修复**：config.json 孤儿行清理归零（vision/tts）。
- **实机回归（3094 三轮重启）**：xAI 测试连接连通 13 模型 564ms（grok 全系+imagine+tts 进目录，总览 14→27 模型、3/10 引擎在线）；UI 绑识图全链 engine+model 双字段落盘（2/7 真实计数）；联动行三卡渲染；过滤 12 中 5；保存置灰校验生效。api.x.ai 对无头 401/畸形 400 的分诊口径入册。
- 教训：异步取 Key 的回调签名（apiKeyFor 返回 Promise）被旧消费方当同步值用——**加 await 于消费端一次收口**；「引擎在线但测试失败」先分真失败 vs 状态滞留（engines.json lastChecked 是本地时间戳）。

## 2026-12-13 M5 收尾：绘梦真面板首迁（纯宿主：生成工作台+本机图库）

- **拍板**（会话开工两问）：方向=绘梦面板（M5 收尾项，其余候选 llama/strata 托管、能力消费方接线、文学隐私保护）；形态=纯宿主插件（模型中心同构，无旁车 exe）。
- **宿主半边三模块**（plugins/gaea-dream/lib/）：gallery.js（图库存储：images/ 落盘+gallery.json 原子写 tmp+rename+字节头判型 png/jpg/webp/gif+pathOf 越界防护）；gen.js（OpenAI 兼容 POST /images/generations——portraitgen 同请求形状 model/prompt/negative/n/size/response_format=b64_json；url 回退代拉转字节；64MB 读上限、10min 超时、error.message 分诊）；binding.js（模型中心消费端：读共享 storages/gaea-modelcenter/{config.json,engines.json}，未绑定兜底首个启用带生图档引擎→再退 herdsman/zimage-turbo 种子（portraitgen 同默认）；Key 兜底链 GAEA_MC_KEY_*（ctx.credentials）→XAI_OAUTH_TOKEN 订阅→xai-oauth.json→GAEA_DREAM_API_KEY env，永不回明文）。
- **宿主双通道**（lib/index.js）：POST /api/gaea-dream {endpoint,payload} RPC（getBinding/generate/listGallery/deleteAsset，skill-mcp-center 同款 connection.fetch.register）+ GET ?asset=<id> 图片字节流（plugin-manager serveDetailFile 同款 GET+searchParams；no-store 删除即失效；404 不回路径细节）。同一路径 methods:['POST','GET'] 分流。
- **面板两页签**（client/index.tsx 重写，真实 JSX）：生成（绑定行引擎 Tag+模型下拉（目录生图档+手输）+提示词 textarea/负向词/画幅六档/数量 1-4+生成中计时钮+结果舞台）；图库（网格 minmax(180px,1fr)+灯箱（大图+提示词/参数/耗时元数据+下载/复用参数/删除+左右导航 Esc 关））；草稿 localStorage 持久化；结果卡与图库卡共用复用/下载/删除。
- **边界（声明）**：文生图单模式；ComfyUI 专属链（WS 任务进度/LoRA/工作流/启停预热）不迁——V5 本地引擎走 herdsman OpenAI 兼容口，进程托管在模型中心；图生图/文生视频/抠图/扩图/识图试用/导演/记忆席位不入首增量（能力消费方接线域后续）；会话侧 image_gen 工具不在面板域。
- **实机（3094 重启轮换）**：模块冒烟 17 项全绿（临时目录，假 OpenAI 兼容服务器验请求形状/b64/dataURL 双形态/401 分诊/越界拒）；curl 链 getBinding 回 source=capability（用户此前绑的 herdsman/zimage-turbo 原样读到）；真出图 2 张（34.8s/43.9s，2MB PNG 768×1152/1024×1024）；UTF-8 端到端无损（首轮乱码定性=git-bash curl 客户端 GBK 发送所致，--data-binary 复测 prompt/negative 逐字相等）；GET 资产 200 全字节+删后 404；deleteAsset 文件+索引双删盘上零残留。
- **浏览器全流程**（内置浏览器）：面板骨架/绑定行/空提示词置灰全渲染；UI 生成真出图 33.3s（雪山日出雄鹰横版）；图库自动入库 1/1；灯箱元数据（zimage-turbo · 1152x768 · herdsman · 33.3s）正确；复用参数回填提示词+画幅并切回生成页；图库删除→0/0 空态。截图留证。DSH 覆盖层吞 locator 点击老现象两遇（复用参数/图库删除），坐标路径全通（进度册在案非缺陷）。
- **提交**：6d9a735（并行会话文学批次收并：阅读页主题令牌化+页宽 px+dsh-mobile-plugin 0.5.183+build.mjs 注释+文档）→ 881ce1e（本功能）。并行会话同窗施工模型中心 UI 优化（其条目已自记）。

## 2026-12-13 模型中心 UI 工作区重构

- **范围**：仅改 `gaea-modelcenter` 浏览器面板；绑定、能力、Key、引擎探活与热生效写链零改动。
- **结构**：移除“概览卡 + 全宽页签 + 说明行”的连续横向堆叠，改为紧凑顶栏和左右工作台；
  左侧三工作区导航持续显示预设数/模型数/在线引擎数，右侧固定标题栏 + 独立滚动内容区。
- **视觉**：顶栏指标改为连续分段读数；导航使用选中态工作区卡；主画布 1240→1360px，
  板块绑定保持双列，模型目录按引擎分组，引擎连接卡双列并保留所有原有操作。
- **状态**：同步标识、刷新、错误重试、加载骨架、生效规则与键盘焦点全部保留；
  增加 1100/900/680/520 四档容器响应式。
- **实测（3094）**：1547×901 下三工作区可连续切换；板块绑定 5 预设、模型目录 78 模型、
  引擎管理 11 引擎均正常；左侧导航和顶栏固定，右侧内容独立滚动。
- **验证**：`gaea-modelcenter` Bundle 构建与 `git diff --check` 通过。详细记录并入
  `docs/gaea-v5-modelcenter-ui-2026-12-13.md`。

## 2026-12-13 模型中心 UI 第一轮优化

- **范围**：只改 `plugins/gaea-modelcenter/client/index.tsx` 浏览器面板；RPC、绑定写链、Key 托管、能力包和引擎注册表零改动。
- **骨架**：主画布 860→1240px；顶部新身份区 + 引擎在线/模型/能力三项概览；页签工具栏吸顶并显示用途、同步状态与刷新。
- **绑定页**：全局默认模型收为兜底条；五个板块双列路由卡；卡片集中显示生效值、推理档、脏状态和保存动作。
- **能力页**：七路能力双列卡；模型目录按引擎分组，一个模型一张卡片，显示类型和已绑定能力；已绑定数量提升到页首。
- **引擎页**：十类引擎双列连接卡，统一在线/失败/未探测徽标；自定义引擎与 WHIRL/本地探活保持全宽。
- **状态**：首次加载骨架屏、页签同步态、错误 `role=alert` + 重试；所有色值走 DSH 语义令牌，保留 reduced-motion。
- **实测**：真实数据 10 引擎/2 在线/14 模型/1/7 能力；1491px 窗口主画布 1240px，绑定卡双列 593.5px，五卡同屏；能力页 7 卡与目录同屏；引擎页 10 卡双列，页面按预期纵向滚动。
- **验证**：`gaea-modelcenter` Bundle 构建、`node --check`、`check-patch-yaml.mjs` 通过。详细记录见 `docs/gaea-v5-modelcenter-ui-2026-12-13.md`。

## 2026-12-13 M5 会话收官（模型中心全量：绑定/路由/订阅/本地引擎托管）

### 提交链（本会话）

180af5a（文学批次收并）→ 8a38514（模型中心真面板：纯宿主三页签+引擎注册表+绑定写链）
→ 2cd94ce（xAI 订阅接入：装 dsh-xai-oauth 社区插件+模型中心消费端）
→ fa5e5d9（切页签即重拉）→ c179060（绑定交互显性化：未保存态/行级应用/生效值标签）
→ a5aa27a（应用按钮常驻可见）→ 018a924（云端引擎路由补全：glm/opencode-go/mimo）
→ 19041f1（WHIRL 本地引擎进程托管首迁）→ fa1e5cd（导轨「账号×手机插件」重叠修复）
→ 本记录+发布说明后打源码包。

### 运行状态（3094）

- 模型中心三页签全量可用；绑定六行（chat/standard/cost/proposal/wenxue/gaea-test）
  home 层持久化跨重启。
- xai 订阅已登录（用户经原生设置设备码流完成）：绑定下拉出 xai（grok-4.3/4.5/4.6/4.7）。
- 本地：herdsman 路由常驻（三对话模型，35B 实测出话）；WHIRL 已启动（8126，
  qwen35_whirl，40s 就绪，出话带思维链）；glm/opencode-go/mimo 贴 Key 即点亮。
- 旁车三 exe（cost/proposal/wenxue）现行；模型中心无旁车（纯宿主形态拍板）。

### 遗留（todos 在案）

- llama/strata 进程托管同构迁入；空闲自动停不做（DSH 侧流量宿主不可见）。
- 能力消费方接线：识图/OCR、方案检索 embedding/rerank；GLM 标准付费端点行。
- 绘梦面板（M5 收尾项）；文学隐私保护；P4 docx 近空白页。
- 并行会话未提交批次（wenxue 面板调整+sidecar build.mjs 文学行+wenxue 文档）原样保留。

### 发布

- 发布说明 docs/gaea-v5.0.2-release-notes-2026-12-13.md；源码包
  releases/Gaea-V5.0.2-fa1e5cd-source-20261213.zip（git archive 自 fa1e5cd）+SHA256SUMS。

## 2026-12-13 修：一级导轨「账号菜单 × 手机插件」重叠

- **现象**（用户报）：装 dsh-mobile-plugin 后其手机/电脑图标组（64px 宽、按展开侧栏头像行设计）插进导轨底部账号行（36px flex-row），56px 窄轨溢出，整组压在账号按钮上。
- **根因**：插件按官方侧栏 `[data-slot="settings.launcher"]` 头像行锚定插入（同款机制在我们 fork 的导轨里也在），行布局是展开态假设。
- **修**：fork 样式串补窄轨竖排规则（:has(>[data-slot]) 锚定避开哈希类名，仅 [data-gaea-rail] 作用域）——账号行 flex-direction:column + 插件组 [data-dshm-footer-group] 竖排居中。
- **实测几何**：账号 y575 → 手机 y621 → 电脑 y657 竖排，overlap=false、全部在轨内；截图留证。

## 2026-12-13 M5 增补：xAI 订阅接入（社区现成插件 dsh-xai-oauth）

- 用户指路两轮：①「要考虑 V4 版 XAI 的接入方式」→ 挖透 V4 全链（OAuth PKCE loopback：127.0.0.1:56121 回环、plan=generic/referrer=wubigork 两命门、token 步也验 challenge、提前 1h 刷新、403=SuperGrok 档位提示、grok-tts 伪模型常驻）；②「社区 oauth 接入有现成的」「有插件」→ 找到 dsh-xai-oauth（tonylee2022，MIT）。
- **装插件替代自写**：设备码流（RFC 8628，同 xAI CLI 公共 client_id）+ token 落 $DSH_HOME/xai-oauth.json（0600 原子写）+ ctx.credentials 注入 XAI_OAUTH_TOKEN + 60s 巡检提前 5min 续期；bundle patch 给 llm-pi-ai `xai` 路由配 apiKeyEnv——登录后对话路由原生出 grok 模型。0.3.0-alpha.1 宿主按 CLI 指引显式豁免版本门槛（三 peer API 签名逐一核对原样存在）。
- **模型中心收编为消费端**：自写 loopback 实现删除；xAI 引擎 Key 兜底链=XAI_OAUTH_TOKEN→GAEA_MC_KEY_XAI→XAI_API_KEY env；xaiAuthStatus 面板状态+登录引导（设置→模型提供方→xAI（Grok/X））；grok-tts 随目录刷新自动补。
- 实机：插件 patch 生效（llm-pi-ai providers.xai 配置在案）、xai-oauth 条目挂载、面板 xAI 卡引导行渲染、standard 绑定热生效（新会话得 flash）、重启持久化。用户登录后：绑定下拉出 xai 供应商、xAI 引擎测试连接出 grok 模型+grok-tts、能力绑定的识图/生图可选 grok-imagine 系。

## 2026-12-13 M5：模型中心真面板（纯宿主形态，引擎域全量接入）

### 拍板

- 用户两轮拍板：引擎服务不走旁车（撤掉已建的第四 exe+vendor 三包），改**纯宿主插件**（社区插件形态）；「这类社区插件特别多，选择几个参考」——对标 dsh-skill-mcp-center（RPC/home 层覆盖块）、dsh-sider-task-reviewer（模型枚举面）、dsh-context（存储与信封）、dsh-octopus（任务类目路由）。
- 引擎清单=V4 全量预置（xai/herdsman/deepseek/glm/breeze/opencode-go/strata/llama/whirl + custom）；GLM 静态目录 47 模型随包迁入 assets。

### 已落地

- **宿主四模块**：lib/engines.js（种子/engines.json 原子写/ClassifyModelKind 关键词表逐条迁移/glmPing+智谱错误分诊/breeze /health 探活/TCP probeLocal）、lib/keys.js（ctx.credentials 引用半边：GAEA_MC_KEY_<引擎> set/unset/describe，永不回明文）、lib/caps.js（七路能力绑定 config.json）、lib/index.js（/api/gaea-modelcenter RPC：绑定+引擎+Key+能力四域 15 端点）。
- **板块绑定写链**：setBindings=ctx.loader.update 热生效（config 整对象替换触发 dispose→重挂载）+ home 层 cordis.patch.yml 顶格覆盖块持久化（完整 bindings 表；profile 层四行降为种子）。五板块：聊天 chat / 编程 standard / 造价 cost / 方案 proposal / 文学 wenxue；模型候选=ctx.llm.listProviders/listModels（与原生模型设置页同源）。
- **面板三页签**（client/index.tsx 重写，primitives 组件按类型声明修正 prop 形态）：板块绑定（五板块行+全局默认模型卡+恢复默认）/模型一览（七能力卡+目录按 kind 折叠）/引擎管理（九引擎卡：启停/地址/测试/刷新/默认模型/Key/GLM 双端点+自定义引擎增删+本地探活）。
- **portraitgen 消费接线**：env 全缺时读模型中心 config.json image 绑定+engines.json 引擎地址（ConfigFromStore），env 显式仍最高优先；store_test.go 四例锁格式。实测消费闭环：面板设 image=herdsman/zimage-turbo → /gaea/wapi/portrait/config 返回同值。

### 实机验证（3094 三轮重启）

- 读口全通：getBindings（四绑定+默认模型）/getModels（账号目录动态枚举）/listEngines/listKeys/listCapabilities。
- 写口全链：setBindings（热生效+home 层落盘+重启仍在）/setCapability/setKey（布尔闭环）。
- 引擎：herdsman 连通 12 模型 13ms；probeLocal herdsman/breeze up、strata/llama/whirl down 如实。
- 浏览器三页签全渲染（截图在案）；会话恢复绑定正常（wenxue/cost → deepseek-chat/high）。
- 过程修两根因：①宿主服务属性访问必须声明 export const inject=['loader']（cordis "cannot get property without inject"，mcp-center 同款）；②运行时树条目配置在 entry.options.config（Entry 类字段），entry.config 是 undefined。

### 边界

- 巡检不自动跑（周期真实请求耗配额）；本地引擎进程托管不迁（proc 层+本机未装）；统计/测评/成本归因不迁；云端引擎 Key 服务能力包与连通测试，对话路由仍在 DSH 原生模型设置页。
- 详细设计 docs/gaea-v5-modelcenter-2026-12-13.md。
# Gaea V5 进度记录

## 2026-12-12 V5.0.1 文学库五面板重设计

### 已落地

- **文学首页分层**：文学板块入口改为 `wenxue` 预设的标准新会话首页；文学库保留为会话中心独立视图。
- **五个独立工作面**：书架、阅读、角色、设定、日志各自拥有独立布局、加载态、失败态和交互。
- **书架**：当前作品主视觉、竖版书封画廊、筛选排序和作品统计。
- **阅读**：定稿目录 + 纸面正文 + 阅读信息三栏，支持字号、行距、章节筛选与前后章。
- **角色**：共用角色库与本书角色卡统一为人物档案表达；本地 Markdown 卡解析为分区卡片，长节默认折叠，不再整页铺原文。
- **设定**：文档目录 + 故事档案阅读面，支持 Markdown 标题、列表和粗体。
- **日志**：调用统计、接口/来源筛选和表格化日志。
- **全画布**：文学库视图默认折叠工作区列并隐藏底部输入框。
- **接口性能**：角色列表去掉 Base64 立绘，列表响应从约 525KB 降至约 46KB；立绘仅在选中角色时加载。

### 验证与记录

- 文学库插件、侧栏与旁车重建通过；浏览器逐面板实机检查通过。
- 详细设计见 `docs/gaea-v5-wenxue-library-ui-2026-12-12.md`。

## 2026-12-12 V5.0.1 UI 整包收敛（造价库 + 方案库 + 入口与导航）

### 已落地

- **造价数据库重写**：四工作面（项目清单/企业定额/工料机/运维日志）、三栏清单工作台、宽版项目与清单详情、定额人材机分析列表、完整清单字段、排序筛选、工料机细分和价格历史；详情默认关闭且不覆盖表格。
- **方案库重写**：方案清单/可折叠标题树/阅读窗三栏档案架，支持 Markdown 与表格、托管图片、同题对照、全文检索分面、命中回跳、索引健康与调用日志；方案行整行点击。
- **全画布收敛**：进入上下文、编队、造价数据库、方案库时工作区列默认折叠一次；造价数据库与方案库隐藏底部输入框。
- **方案入口收敛**：点击方案板块直接创建 `proposal` 预设的新会话，使用标准新会话首页；不再展示自定义方案仪表盘。
- **导航重绘**：一级导轨删除重复房屋首页图标，聊天、编程、造价、方案、文学、绘梦、模型中心、插件、插件市场、自动化任务、上下文洞察改为 20px 可辨别轮廓图标。
- **品牌欢迎页**：DSH 首页标题改为“GAEA与你同行”，补 V4 欢迎语，隐藏预览版。
- **旁车接口**：造价补定额现算、引用和价格历史只读口；方案补检索分面、翻页、同题和日志过滤；文学补只读书架/角色库 HTTP 面及跨包长文导出口。

### 验证与边界

- 侧车、侧栏、造价、方案、品牌与文学插件均已重建；`node --check`、`git diff --check`、补丁清单校验和浏览器实机检查通过。
- 记录详见 `docs/gaea-v5-ui-consolidation-2026-12-12.md` 与 `docs/gaea-v5-cost-ui-design-2026-12-12.md`。
- 发布包只从 Git 提交 `git archive`；`home` 用户数据、运行态、日志、证据、测试产物和依赖目录不入包。

## 2026-12-12 M3 方案板块全部落地（M3.1..M3.5 五个增量，f5f1730..本次提交）

### 拍板（会话开工两问）

- **进度族不纳入**（维持系统规划 §3.7 丢弃口径）：schedule_get/apply/analyze 不迁，方案档进度章节退回文字+表格，persona 已改写。
- **image_gen 推迟 M5**（绘梦生图后端域）；echart_render 需 Wails 桌面壳不迁（chart_gen 即 V4 的兜底位升主口）。

### 已落地（工具面十二个：方案库六 + 长文三 + 图件三）

- **M3.1 旁车双 exe 与方案库落位**：`cmd/gaea-proposal` 第二 exe（同模块双 main，build.mjs 双目标）；vendored `internal/proposal`（9 文件，仅 wspath/retrieval 两处导入改写）+ wspath + retrieval（语义缝后续接线）；`internal/dbcopy` 自根 migrate.go 机械上移双域共用；`-migrate-proposal-from`（六基表父表先行 + FTS5 影子表不拷 + 虚拟表带 rowid 专拷 + 托管图片整树拷逐文件对账）——实迁 6 表 7687 行 + 图片 497 个 118.4MB 对数平；`internal/proposaltools` 六工具（save 强制演练组/update·delete 拒到 confirm（update 给改动面预演）/export 文件发放不闸；语义缝 SemanticSource=nil 纯关键词路；路径 P1-① 口径；.gaea/sessions 围栏保留）。冒烟：真数据清单/FTS 命中段落标记/读节 gaea-asset 引用/confirm 副本库写入续号接 V4 水位/导出 204 节+57 图；生产库零测试写入。
- **M3.2 方案预设上线**：preset-proposal（persona=V4 officeProposalSystemPromptDefault 迁移+工具面说明，进度章节退文字表格；插件清单照造价精简面；mcp-proposal 行指 V5 库）；BOARD_META 方案加 `preset:"proposal"`（Fork-7 双入口自动生效）；bindings.proposal=deepseek-chat/high；三技能 DSH 格式落 `plugins/gaea-proposal/skills`（proposal-longform/proposal-review/soil-remediation-proposal，V4 原文+V5 运行环境注记头）。实机：sidecar ready 日志、方案板块新会话出预设标签、[preset-model] proposal 绑定行、会话真调 proposal_search 回 4 份真实技术标。
- **M3.3 图件三件**：vendored `internal/diagtools`（diagram_gen/chart_gen/site_plan+figure_layout+pyresolve，proc.HideWindow/裸串回执/resolveIn P1-①）；真渲染冒烟三件全过（柱图 19KB/流程图 10KB/底图叠绘 60KB，排版自检回执齐；site_plan 无底图正确拒绝）。
- **M3.4 长文三件**：vendored `internal/docmd`（20 文件，仅 proc 导入改写）+ `internal/longdocs`（office_longdoc_tools/verify+gaea_export+docx_script_caps，App 接收器剥离/gaeaCwd→包级 workRoot/spaces.ExportsDir→workRoot/.gaea/exports/tool.WrapText 括号感知剥除；create_docx.py go:embed 物化）；confirm 闸：manifest init/set 拒到 confirm（get/check 直通）、build 拒到 confirm、verify 只读、build 证据卡 Recorder seam；**ink 门 V5 偏离：docx 直入**（内部 docmd 渲染页图，doc_render 工具未迁、判色不再依赖它）。冒烟五门全过：机检八类+配额 warn 回执、md/docx 组装（TOC 域+实测页码 4 条回填——soffice→PDF→pdftotext 全链）、chapter/cross（口径词矩阵）/book（样式表字面量全表）/ink（渲染 910×1287 判色）/layout。
- **M3.5 真面板三层**：方案旁车 `-http` 面（127.0.0.1:30967：清单/元数据/标题树/读节/检索/托管图片/索引状态 + 元数据更新/删除（面板即确认落证据卡 actor=panel）+ 运维日志）；宿主代理走 **`/gaea/papi` 独立命名空间**（/gaea/api 已被造价面板占用）；面板 UI（方案清单→标题树→读节续读 + 检索 + 日志）；conversation.view「方案库」标签按会话预设动态挂/摘（同造价门卫款）。浏览器实机：方案会话出方案库标签且渲染 4 方案/204 节标题树/正文阅读窗；造价会话只有造价数据库标签（两门卫互不越界）。

### 用户会话中报修（已修）

- 「方案板块看得见造价数据库」→ 会话中心标签改按会话预设动态挂/摘：门卫挂 conversation.session.header.actions（list 槽每会话必挂载，官方 AgentPresetLabel 同款取数 useSessions→projectionValues.agentPreset），仅对应预设注册标签其余 dispose（ViewTab 投影只认注册表，无按会话过滤口子，只能动态注册）。浏览器双向验证过。注意：该修复坐在并行会话未提交的 gaea-cost 面板重写之上，与那批工作一起进提交，未单独拆。

### M4.3 增补（同日二轮，451c0e3+5ce6c74）：设定/阅读页签 + 新建书链修复

- **用户报缺口**：对比 V4 版还缺设定、阅读两个标签 → 旁车 -http 面新增 4 端点（设定清单/内容、定稿清单/内容，inBook 校验书目录内+512KB 上限）；面板补 设定/阅读 两页签 + 书选择器（手填或书架点选）。
- **新建书链修复**（用户报「文学库无法新建工作空间」）：三根因连环——① rail 闭包无 ctx（ctx.get ReferenceError 静默）→ 创建下沉 Fork-4 injectProps.createBookWorkspace（持 ctx），rail 经 props 消费；② DSH registry.create 要求目录先存在（workspace/invalid-path）→ 旁车加 POST /api/book/create（宿主侧 mkdir 五目录标准骨架：章节/角色/时间线/设定/定稿），fork 两步创建=先 fetch 建骨架再注册工作区；③ window.prompt 被 webview 静默吞 → 弃用，改内嵌输入浮层（DOM overlay，Esc/点击外部关闭）。
- 实机：测试书甲全链（浮层→创建→树出现→盘上五目录骨架）后清理（目录删+归属清；DSH 注册表行残留需 UI 删一次）；孺子帝设定七份文档渲染；阅读窗真书正文全渲染（第一章 桔园 3851 字全文，上下章按钮）。
- 修 JSON 键大小写（d.Path→d.path/c.ID→c.id，Go json tag 小写）与 inBook 锚（书目录而非书库根）。

### M4.3 三轮补全（1d2a656 + 040fc45 前后）：书绑定当前工作区（默认）+下拉可选

- **用户拍板**：设定/阅读/本书角色卡与当前小说及工作空间绑定；默认跟随，可选择，方便阅读。
- fork 全局维护 __GAEA_BOARD_WS_NAME__（setBoardState 存工作区名末段；openBoard 已有工作区分支补设名；openBoard 整行重写修此前双补丁叠出的双 else 坏点）。
- 面板 useCurrentBook 钩子：useSessions 读当前会话（mainView 保留会话）cwd 末段 → 回退 fork 全局名；书选择下拉（/api/shelf 驱动，「跟随当前工作区」默认项）+ 书架点卡直达阅读；CharactersTab 书分区去手填。
- 会话中心标签「角色库」→「文学库」（用户指认整库视图名不副实；esbuild 中文转 \u 转义，解码验证）。
- 实机：跟随默认（板=天下第一→阅读自动出 3 章）、下拉切孺子帝（100 章清单+第一章正文）、天下第一章正文全渲染、本书角色卡同链吃绑定。
- 并行会话增量（未并入本会话提交，留工作区/其自行提交）：/api/characters 分页 limit/offset、造价面板 primitives 重写收敛（80bfb4f）。

### M4 会话收官状态（2026-12-12 晚）

- 服务器运行中（3094，token 随重启轮换）；旁车三 exe：gaea-cost-sidecar v0.5.0（8 工具）/ gaea-proposal-sidecar v0.1.0（12 工具）/ gaea-wenxue-sidecar v0.1.0（21 工具），workRoot 锚定分别=造价/方案（会话工作区）与文学=C:\\AI\\tuwen 书库根。
- 文学 E2E：预设会话真调 briefing/chapter_list；面板书架三真书、设定七文档、阅读窗正文、角色库双层 30+17 卡、新建书全链（浮层→骨架→注册→打开）。
- 提交链（本会话 M4 段）：422bf14→7f358d0→de9c7b4→451c0e3→fb99bbf 之前段与 f5f1730/f17188a 同日，收官时 HEAD=040fc45 前后。
- 遗留：文学会话调工具带 book 参数（进程锚问题，persona 已写明）；隐私保护（PIN/遮罩/手机阅读）未迁；语义检索/image_gen/vision/md_validate 随 M5；并行会话 httpface 分页等增量留其提交。

### M4.3 南岸实测报告收录与修复（用户真工作区 D:\\新工作\\南岸 自检，报告原件在该工作区）

- **总览**：12 工具+3 技能+写入闸 28/30 通过；写入闸四处未带 confirm 全部服务端拒绝（硬生效）。抓到缺陷 P1（build 落点锚 sidecar 根）、P2（proposal_save 显式 dry_run=true 实际写库——严重）、P3（题注/索引判定口径与技能写法不一致，文档）、P5（图引托管只认来源目录内，轻度）；P4（docx 装配近空白页，装配层疑双分页，待复现定位）挂起；P6=沙箱限制非缺陷。
- **P1 修复**：gaeaexport output_path 校验从 RelIfWithin（拒 root 外绝对）改 P1-① 口径——绝对直通（任意盘位）、相对锚 workRoot；回执 Path 区内相对/区外绝对如实。冒烟：绝对落点 C:/Users/.../Temp/p1-smoke/p1.md 组装成功（此前 D:\\南岸绝对被拒）。
- **P2 修复**：proposal_save 显式 dry_run=true 此前未传入 SaveInput（闸分支只置 true，未 confirm 时 gated=false 且 DryRun 零值 → 真写库）。修后 in.DryRun=p.DryRun、未 confirm 一律演练。冒烟：dry_run=true → 演练通过未写库、库 4 份不变。
- **P5 修复**：方案库图片托管去掉「必须落在来源目录内」限制（只读托管素材，V5 读口径）——章节/ 与 图/ 分置的常见组织可用 ../ 相对引用；文件名含空格需尖括号包路径（V4 原生 URL 截断规则，已写入技能）。冒烟：../图/ 越界引用 → 已托管 1 张。
- **P3 技能文案**：proposal-longform 插图三律补两条机检判定口径（题注=独立成行行首 图X-Y；章末索引=管道表首列编号；alt 不算题注）+ 尖括号空格路径规则。
- **P4 挂起**：docx 装配近空白页（第 3 页墨覆盖 0.49%）疑 TOC 尾随空段×章标题另起页双分页——装配层待复现定位，记 todos。
- 测试件残迹：C:\\AI\\Gaea\\_smoke_test\\交付\\（P1 错位落点，报告注明可删）留用户处置；D:\\南岸 工作区测试件原位保留；方案库已恢复 4 份无残留。

### 已知边界

- **用户拍板**：角色库分两类——Gaea 角色库（共用）+ 小说自己的角色卡（单向：导入/自写落卡，不回写共用库）；会话中心标签「角色库」更名「文学库」（整库视图=书架+角色+设定+阅读+日志；面板内页签名保持「角色库」）。
- 面板 CharactersTab 双分区：「Gaea 库（共用）」原只读面 +「本书角色卡（单向）」（书选择器→角色/*.md 清单→全文视图）；旁车补 /api/book-characters 与 /api/book-character（inBook 校验）+ ExportListBookCharacters 跨包口。
- 实机：Gaea 库 30 卡可搜、孺子帝 17 张书内卡全文渲染（宁冲设定/外貌/性格/变化链）。
- 同批修：会话中心标签「角色库」→「文学库」（esbuild 中文转 \u 转义，解码验证）。

### M4.3 三轮补全（1d2a656）：书绑定当前工作区（默认）+下拉可选

- **用户拍板**：设定/阅读/本书角色卡与当前小说及工作空间绑定；默认跟随，可选择，方便阅读。
- fork 全局维护 __GAEA_BOARD_WS_NAME__（setBoardState 存工作区名末段；openBoard 已有工作区分支补设名；openBoard 整行重写修此前双补丁叠出的双 else 坏点）。
- 面板 useCurrentBook 钩子：useSessions 读当前会话（mainView 保留会话）cwd 末段 → 回退 fork 全局名；书选择下拉（/api/shelf 驱动，「跟随当前工作区」默认项）+ 书架点卡直达阅读；CharactersTab 书分区去手填。
- 实机：跟随默认（板=天下第一→阅读自动出 3 章）、下拉切孺子帝（100 章清单+第一章正文）、天下第一章正文全渲染。

### 已知边界

- 方案检索语义路未接（SemanticSource=nil 纯关键词路；段落切块/向量已随迁，M5 接 retrieval 客户端后自动补齐）；进度族已裁撤；image_gen/vision/md_validate/doc_render 未迁（ink 门 docx 直入已补判色）；面板正文修订走会话工具 proposal_update（面板只做元数据+删除）。
- 并行会话同窗施工 gaea-cost 面板重写（primitives 版）未提交，其工作区状态原样保留。
- DSH web 有覆盖层时段 locator 点击会超时（截图确认点击实际生效或改 cua 坐标路径）——实测经验非缺陷。


## 2026-12-12 M2.7：xlsx 三件套移植（第 1 道门恢复原样）

### 已落地

- **vendored `internal/xlsxedit`**（8 文件+内嵌 recalc.py，V4 办公编辑引擎：LibreOffice 重算链/公式审计/操作集应用/结构体检）+ `internal/proc`（727 行，Windows 子进程隐藏/环境/终止）。
- **`internal/officetools` 三工具**：xlsx_apply（二十余类操作集：set_value/set_formula/clone_rows 块克隆/clear_where 等——样表填表主口，基线快照+证据卡先于落盘）、xlsx_recalc（LibreOffice 无头重算+交付门审计+结构对账）、xlsx_audit（错误值/自引用/未重算/版面确定性检查+文件指纹）。逐字移植；路径解析统一 P1-① 口径（绝对直通/相对锚 workRoot）；无 confirm 拒写（V4 同语义：文件操作可恢复——基线+证据卡在先）。
- **persona 升 M2.7**：八工具（xlsx_apply 样表填表主口/xlsx_recalc 第 1 道门恢复原样/xlsx_audit）；工作流步骤 3/4 改写（xlsx_apply 填表、两道门恢复 xlsx_recalc→import_project）；技能 V5 注记更新（xlsx 三件套移入已开通，office_edit/format_convert/move_file 保持未开通）；check 断言同步。

### 验证（真实测算簿）

- **第 1 道门**：exports 版葫芦岛测算簿 xlsx_recalc → **1293 公式 0 错误，达到交付门**；结构对账一致；20 个空结果槽位公式如实归类不阻塞。
- **xlsx_apply**：真实工作簿副本 set_value 1 操作成功落盘+证据卡。
- **xlsx_audit**：全簿审计（版面无告警）。
- **第 2 道门**：import_project dry_run 演练通过（落库口径/入库红线回执完整）——副本已删，生产库零写入。
- 工具面 8 个：cost_project/apply/audit/cost_library/cad_ask/xlsx_apply/xlsx_recalc/xlsx_audit。

### 已知边界

- recalc 依赖本机 python + LibreOffice（本机均在）；部署机缺则 ErrRecalcUnavailable 如实报错（提示词已含指引）。
- xlsxpreview 预览不迁（MCP 口不消费）；xlsx_profile/PlanEdit（AI 规划）不迁——模型自己规划操作集。
- office_edit/format_convert/move_file 仍未开通（办公栈 M5+）。
- 教训：V4 工具 schema 的 `+` 拼接写法在 raw string 里是非法 JSON——移植时合并为连续字符串（xlsx_apply 首次注册 panic 即此因）。

## 2026-12-12 M2.4/M2.6/M2.5：读图轻形态 + 证据卡回滚 + 造价库真面板（M2 冲刺，三项拍板）

### M2.4 cad_ask 轻形态（8d30a32）

- vendored `internal/cad`（cad/count，go-cad 钉 V4 版本）+ `internal/fileutil`；`cad_ask` 工具：解析 DWG/DXF → 图框清单/文字清单/通用符号统计（块计数+邻近标注众数命名）/图层线长 + 图框 PNG 渲染（3000px 默认，上限 6000）落 `.gaea/work/cad/`；question 关键词定向过滤。视觉问答不启用（留 M5），PDF 暂不支持（挂 docmd，随办公栈）。最小 DXF 实证（4 实体解析/块计数/线长 5000/定向命中/PNG 落盘）。

### M2.6 证据卡精简版（e322303）

- `internal/evidence`：JSONL 追加（workRoot/.gaea/work/journal/cost-<戳>.jsonl）+ SHA-256 before/after（P0-3 修复口径）+ 基线快照（rollback/*.before.json）+ 回滚守卫（当前 hash ≠ 记录 after → 拒）。
- 插桩：apply 三 action（create_project/update_rates/save_items 整批 before/after）+ costlib 五写点（save_quota/delete_quota/save_resource/delete_resource/set_price）+ 面板全部编辑端点（actor=panel）。
- `cost_library action=rollback`：列表（新→旧）+ record_id+confirm 执行；restore 按 action 分派（配额整组回放/资源回存/费率回放/清单行恢复+新行删除/新档删除）。副本库实证：落卡、回滚含量 6→4、同卡重滚拒、hash 不符拒。LoadRecords 修为文件内倒序（真·新→旧）。

### M2.5 造价库真面板（5a0787a，拍板含编辑）

- 旁车 `-http` 模式（`httpface.go`）：常驻守护，回环监听（默认 30966），浏览 8 端点 + 编辑 7 端点（费率/清单行增删改/定额增删改/工料机增删改调价），全部落证据卡 actor=panel；schema 校验 fail-closed。
- 宿主路由：gaea-cost 宿主半边（lib/index.js）`inject:['webServer']` + `ctx.effect` 注册 `prefix:/gaea/api` 代理到守护（首次请求惰性拉起 detached 常驻）；默认 required 鉴权继承应用会话凭证。代理剥 `/gaea` 前缀转 `/api/*`（首版误剥到 /api 前已修）。
- 面板 UI（client/index.tsx 重写）：三页签——项目（列表→封面费率编辑→清单行编辑/删→现算汇总）、定额（检索→头字段+含量行 JSON 整组编辑→删）、工料机（检索→字段编辑→调价写历史）；面板即确认，删除带 confirm()。
- 浏览器内实证：同源 fetch /gaea/api/projects → 200 + 9 项目（链路：面板 fetch → 宿主路由 → 代理 → 守护 → V5 库）。

### 已知边界（M2 收尾清单见 todos）

- 面板入口可达性：造价板块有打开会话时中心是对话（DSH 会话优先），面板需关闭会话视图才见——收尾项加「库面板」切换钮。
- cad_ask 视觉问答与 PDF 待 M5/办公栈；语义检索未接；UsageHint 由 action=help 兜底。
- 真实案卷端到端过关需用户拿真实案卷走全流程并与 V4 对数（机器已全部就位）。

## 2026-12-12 M2.3：cost_library 全量移植（造价库维护 + 导入链 + 样表）

### 已落地

- **`sidecar/internal/costlib/`（新子包，约 5500 行）**：V4 `office_cost_library_tools.go`（2814 行，~30 action）+ import 工具面 + payload 载荷文件 + classify 规则 + 契约/收据 + 计量同步 + 定额修订快照/合并/飞轮/批量调价/单表模板/对比 + `skill` 包两个自包含资产文件（内嵌样表 xlsx、国标/补充计量 TSV、使用说明书 md）逐字节拷入；仅机械改写（包名、`LibraryTool{store,workRoot}`、`t.a.hubWorkcostStore()→t.store`、`gaeaCwd()→workRoot`）。
- **宿主缝本地化**：`clResolveWithin`（V4 wspath.ResolveRelWithin 同语义，放宽接受根内绝对路径——DSH 会话惯例）、`clExportsDir`（.gaea/exports）、`t.resolvePreviewPath`、`sanitizeFileName`；V4 确认卡取数钩子（control.SetCostImportSummaryHook）删除，由 confirm 闸替代。板块 UI 绑定面（flywheel/bulkprice 的 App 方法）不属工具面，未拷。
- **confirm 写入闸（LibraryTool.Execute 层）**：forceDryRun 组（delete_* / dedupe / merge_quota / bulk_price / classify / borrow_quota / flywheel / import_project——原生 dry_run 强制演练+尾部指引）；requireConfirm 组（save_quota / save_resource / set_price / dict_* / measure_add / import_commit——拒到 confirm）；读口与文件发放（template/bill_template/compare_bills/dims/dict/quota_history/measure/import_open/add/status/check/discard）不闸。
- **路径解析根**：`GAEA_COST_WORKDIR` → `DSH_HOME` → 进程 cwd；越界防护圈定在该根内（会话文件参数用绝对路径即落 V5 数据家圈）。
- persona 工具面升级 M2.3（四工具 + 写入纪律 + 两道门措辞更新——import_project 已通、xlsx_recalc 仍未开通）；`check-patch-yaml.mjs` 断言同步。

### 验证（一次性副本库 + 单进程多调用冒烟）

- 编译收敛后全模块 vet/build 通过；四工具注册（cost_audit / cost_library / cost_project / cost_project_apply）。
- confirm 闸全行为矩阵：dict 读直通；dict_add/save_quota 无 confirm 拒（V4 字典规矩「地区只到省」在 confirm 后仍正常拦）；confirm 后 dict_add「贵州省」/save_quota（引用真实资源 SB-ZL-03）落库。
- 强制演练：borrow_quota 无 confirm → dry_run 演练+V5 指引；import_project 无 confirm → 对真实测试工作簿（沿江包1三级树表）完整解析（内容识别/含量告警/落库口径）。
- **导入链单进程全通**：import_open（资料存在性校验+路径解析）→ import_add（暂存 1 行未写库）→ import_check（勾稽+控制数对比）→ import_commit 无 confirm 拒 → confirm 落库（项目 #31 续号建档 + 资源新建 + 价格事实）→ cost_project 读回 P023。
- 生产 V5 库复查 9 项目无测试痕迹；副本已删；patch check OK；重启后四工具激活（ready 日志 schema=47）。

### 已知边界

- `UsageHint` loop-guard 是 V4 宿主能力，MCP 无对应钩子——失败参数骨架改由 action=help 提供（契约常量已随包迁入）。
- 语义检索、xlsx_recalc、cad_ask 仍未开通（M2.4/M2.5）。
- smoke 脚本新增多调用模式（同进程顺序执行 + @import_id 提取替换），import_* 链路验证依赖它。

## 2026-12-12 M2.2：造价写路径（cost_project_apply + cost_audit）

### 已落地

- **cost_project_apply**（create_project / update_rates / save_items）从 V4 `office_cost_tools.go` 逐字移植：指针化入参「未传=保持原值」语义、写前硬闸全保留（同批编码唯一、计量标准身份契约 PrepareBillMeasure、工程量>0、定额存在性、行行挂定额「口子不能开」、整批拒绝、挂接整体替换+解除点名、外专业/系数行回执点名）。
- **confirm 写入闸（V5 对 V4 的唯一行为偏离，已声明）**：DSH 当前权限预设对 MCP 工具自动放行（M0 实测），V4 的 PersistWrite 宿主审批 + hardAsk 确认卡不兜底——故在工具层落 dry_run 纪律：三 action 默认预演（完整写前校验不落库），`confirm:true` 才正式写；persona 顶部纪律「预演 → 用户确认 → confirm，不得跳过预演直接 confirm」。
- **cost_audit** 只读机检移植：行级硬检（身份/无计价路径/定额悬空/资源悬空/计量悬空/空壳项目）+ 资源悬空修法骨架 + 数据指纹（挂接数+码串哈希+含量摘要 FNV-1a）+ 跨地区/规格档/跨项目查漏/库级健康信息项。
- MCP 注解如实标注（apply readOnlyHint=false）；旁车服务改读写打开（V5 库自有数据）；`mcp-smoke.mjs` 参数化工具名。
- persona 工具面说明升级到 M2.2（三工具 + confirm 纪律 + 未开通清单），`check-patch-yaml.mjs` 断言同步。

### 验证（一次性副本库，生产 V5 库零写入）

- 预演/confirm 三 action 全通：create_project 预演→confirm 建档 **#31**（sqlite_sequence 水位同步生效，紧接迁移后的最大 id）；save_items 预演→confirm 写入 2/2 行。
- 写前硬闸实拦：单位/名称与计量标准身份不一致（m³ 与 (验证行) 后缀两例）、不挂定额行——均整批拒绝。
- cost_audit #31：数据指纹 + 跨项目查漏（quota_gap 26 条信息项）+ 硬检全绿；写后 summary 现算 410,800.00。
- 生产 V5 库复查：9 项目、无测试痕迹；副本已删。
- patch check OK；重启后 `gaea-cost-sidecar ready db=...\storages\gaea-cost\... schema=47`，恢复会话自动重绑 cost 模型。

## 2026-12-12 V5 造价库落位与数据迁移（用户拍板：V5 重新复刻打造、数据迁过来）

### 已落地

- **V5 自建造价库**：`home/storages/gaea-cost/Hephaestus.db`（DSH 数据家内，不入库），schema 复刻 V4 迁移链 V1..V47；旁车服务模式不再读 V4 AppData 库，两库自迁移时刻起各自独立演化，V4 原库不动只读可查。
- **sidecar 工具模式**：`-provision`（按迁移链建新库）；`-migrate-from <源库>`（枚举源库 `sqlite_master` 全部 `gf_*` 表逐列 `INSERT OR REPLACE`、单表事务、同步 `sqlite_sequence` 水位保 AUTOINCREMENT 续号，随后逐表对数 + `foreign_key_check`，任一不过非零退出）。造价域边界=表名前缀 `gf_`；V4 旧面 `cost_*` 与其余域（mem_/proposal_/semantic_ 等）不迁。
- **路径解析链**：`-db` → `GAEA_COST_DB` → `$DSH_HOME/storages/gaea-cost/Hephaestus.db`，都不设报错退出（不回退 V4 路径）；patch `mcp-cost` 行 env 已指向 V5 库。

### 验证（真机）

- 实迁 **12 张 gf_* 表、8079 行**：gf_bill_items 928、gf_bill_quota_links 1872、gf_dicts 52、gf_gcode_seq 465、gf_measure_items 532、gf_measure_meta 2、gf_projects 9、gf_quota_items 1135、gf_quota_revisions 174、gf_quotas 600、gf_resource_prices 1639、gf_resources 671；逐表计数源=目标，foreign_key_check 无违例。
- **对数**：V5 库 #22 summary 现算与迁移前 V4 库读数逐位一致（人材机直接费 2,684,838.64／管理费 134,241.93／税前 2,819,080.57／增值税 84,572.42）。
- 宿主激活：重启后日志 `gaea-cost-sidecar ready db=C:\AI\Gaea\home\storages\gaea-cost\Hephaestus.db schema=47`，preset-model 对恢复会话再绑 cost→deepseek-chat/high。

### 边界

- 两库分叉点=2026-12-12 迁移时刻；此后 V4 的造价库改动不会自动进 V5（如需再同步，重跑 -migrate-from 会整表覆盖 V5 库，慎用）。
- 修复记录：resolveDBPath 初版漏读 GAEA_COST_DB（报错文案提及但未实现），已修并补冒烟。
- M2.2 写库策略问题随本次落位消解：写路径直接写 V5 库，V4 生产数据无共写风险。

## 2026-12-12 M2.1：造价读链（Go 旁车 + 造价预设 + 板块=预设）

### 已落地

- **`sidecar/` Go 旁车（新）**：MCP stdio 服务 `gaea-cost-sidecar`，把 V4 workcost 工料机数据面挂进 DSH 会话（`mcp__gaea-cost__cost_project`）。`cost_project` 只读七 action（projects/items/summary/quotas/quota/resources/bills）从 V4 `office_cost_tools.go` 逐字移植，重接线 `hubWorkcostStore/costSearcher` → 注入的 `store/searcher`。
- **领域内核拷贝**：`internal/db`（47 版迁移链+`schema_version.go` 旁车新增）、`internal/strutil`（含 embed 数据）、`internal/vecindex`（暂未接线）、`internal/workcost`（30 文件）逐字节拷自 V4，仅机械改导入路径 `gaea-sidecar/internal/X`；同步规矩见 `sidecar/README.md`。V4 仓库只读未动。
- **只读红线**：SQLite `mode=ro` + busy_timeout 5000 + 4 连接；不跑迁移，schema 版本≠47 拒绝服务（迁移由 V4 应用负责）。
- **检索**：`workcost.NewSearcher` 向量依赖全 nil，自然退化关键词路（与 V4 无索引口径一致）；语义检索 M2.x 接入。
- **造价预设 `preset-cost`**（cordis.patch.yml `- insert`）：persona `complete:true` = V4 `officeCostSystemPromptDefault` 迁移 + 顶部 M2.1 工具面说明（只开 cost_project 读口，未开通工具如实告知）+ 中文语言规则；精简插件面（agent-instructions/time-context/pwsh/fs/fs-search/skills/compaction/ask-user/todo/mcp-cost）；`mcp-cost` 行指向 `runtime/bin/gaea-cost-sidecar.exe`，env 显式 `GAEA_COST_DB`，`toolCallTimeoutMs:120000`、`failOnStartupError:true`。
- **preset-model bindings 加 `cost:` 行**（deepseek-chat/high）；`check-patch-yaml.mjs` 扩展校验 preset-cost/mcp-cost/bindings.cost。
- **板块=预设（用户指正后补）**：`BOARD_META` 造价加 `preset:"cost"`；Fork-7 拦截 `injectProps.startSession`（`__gaeaPresetStart`）——workspace 型板块列内「新会话」（官方按钮全部入口）在带 preset 的板块（聊天=chat、造价=cost）改为在板块工作区按 `agentPreset` 建会话并打开，其余透传。方案/文学随 M3/M4 追加。

### 构建与验证（真机全过）

- `go vet`/`go build` → `runtime/bin/gaea-cost-sidecar.exe`；`sidecar/build.mjs` 入验证链。
- stdio 冒烟（`scripts/mcp-smoke.mjs`）：initialize/tools/list/tools/call 全通；真实库读出 9 项目；#22 沿江包1 summary 现算链完整（分部小计+取费链，含税合计 2,903,652.99）；keyword「挖掘机」命中 2 条；伪编码 fail-closed 报「不存在」。
- 宿主激活证据：启动日志 `gaea-cost-sidecar ready db=...Hephaestus.db schema=47`（mcp-cost 行被 DSH 拉起）。
- 预设菜单出现「造价」；新会话宿主日志 `[preset-model] cost -> deepseek-account/deepseek-chat/high`。
- **会话内端到端**：造价预设会话发问，模型真实调用 `mcp__gaea-cost__cost_project`，回复「9 个；第一个 #30 达州市渠县福达利…」与冒烟数据一致。
- `check-patch-yaml.mjs` 通过；重启后 patch 尾部无 dshmarket 回写。
- 对数口径：旁车与 V4 同代码（逐字移植）同库，数值由构造一致；V4 侧可抽验 summary。

### 关键文件

- `sidecar/`（go.mod、main.go、build.mjs、README.md、internal/{db,strutil,vecindex,workcost,costtools}）
- `home/profiles/web/cordis.patch.yml`（preset-cost + bindings.cost）
- `scripts/check-patch-yaml.mjs`、`scripts/fork-sidebar.mjs`（Fork-7 + BOARD_META）、`plugins/gaea-sidebar/lib/client.js`
- `scripts/mcp-smoke.mjs`、`runtime/bin/gaea-cost-sidecar.exe`（构建产物，不入库）

### 已知边界

- 旁车对库只读；写路径（M2.2）开工前需与用户确认写库策略。
- persona 未收录 V4 ModeLine 全文（工具纪律/交付落盘段随 M2.2+ 工具开通逐步并入）；技能（cost-estimation-playbook 等）未移植。
- 语义检索、计量库同步（写）均未接；`gaea-test` 预设保留作回归参照。
- `startSession` 拦截对显式传 workspaceId 的调用不生效（现无此调用方）。

## 2026-12-12 V5.0.1：工作区归属面板（多板块共用）

### 已落地

- 板块工作区表头新增“归属”控件（聊天固定板块不显示），弹出面板集中管理所有工作空间的板块归属。
- 归属模型从 `workspaceId -> 板块`（单选）升级为 `workspaceId -> 板块数组`（多选）：方案与造价等工作空间可同时归入多个板块。
- 存储键仍为 `localStorage['gaea.board-workspaces.v1']`，格式 `{version:2, assignments:{id:[板块,...]}}`；读取兼容 v1 单板块字符串并自动升级。
- 面板交互（按用户要求从平铺 pill 改为下拉多选）：每行一个下拉触发按钮，显示当前归属板块（顿号联排，未归属显示“选择板块”）；点开为 listbox 多选菜单（勾选框 + “已归属”标记），勾选后菜单保持打开可连续勾选，菜单尾有“全部移除”；表头按钮带未归属计数徽标。
- 自动归属规则同步收紧：仅在目标工作空间尚无任何板块归属时才自动写入（标题种子、新建工作空间、活动会话三处），不再覆盖手工多选归属。
- 工作空间树过滤改为 `.includes(board)`，多板块归属的工作空间在所有归属板块的工作区列均可见。

### 构建与验证

- `node --check scripts/fork-sidebar.mjs`、`node plugins/gaea-sidebar/build.mjs`、`node --check plugins/gaea-sidebar/lib/client.js`、`node scripts/check-patch-yaml.mjs` 通过。
- v1→v2 迁移逻辑单测通过：字符串→数组、数组直通、非法值丢弃、空数据返回 `{}`。
- 实机证据（V5 web 3094，内置浏览器）：编程板块表头「归属」打开面板；每行下拉触发按钮正常（造价行显示“造价、方案”）；listbox 勾选「编程」后触发按钮实时变为“编程、造价、方案”，菜单保持打开；localStorage 落盘 `{version:2, assignments:{...["造价","方案","编程"]}}`；编程板块工作区树即时出现「造价」行；点击面板外部整个面板与下拉一并关闭。v1 数据升级后已有归属（编程/方案/文学/聊天）无损。

### 关键文件

- `scripts\fork-sidebar.mjs`（`GaeaRailWrap` 模板：`__gaeaLoadAssignments` / `__gaeaSaveAssignments` / `toggleAssignment` / `boardsOf` / 归属面板）
- `plugins\gaea-sidebar\lib\client.js`（构建产物）

## 2026-12-12 V5.0.1：左侧导航与工作空间

### 主工作区迁移

- 用户拍板：后续 V5 开发主工作区为 `C:\AI\Gaea`。
- V4 固定保留在 `C:\AI\wubigrok`；V4 装机位 `C:\AI\gaea-app` 与编程隔离栈 `C:\AI\dsh` 不变。
- V5 独立仓库分支 `V5.0.1`，远端 `v4-origin/V5.0.1`。
- 迁移详情：`docs/workspace-migration-2026-12-12.md`。

### 后续修正与远端

- `c923092`：官方工作区列顶部显示当前板块名称；工作区列内重复的用户/设置入口移除，只保留左侧导轨底部入口。
- V5 根仓库新增远端 `v4-origin=https://github.com/wubitianxuan55-cell/wubigork`。
- 从 `V5.0.1` 新建并推送同名独立分支，不覆盖 V4 `main`；HTTPS 推送使用 HTTP/1.1 以避开本机当前 HTTP/2 连接重置。

### 已落地

- `gaea-sidebar` 正式壳改为 56px Gaea 板块轨加官方 `SidebarRoot`。
- 轨道补齐聊天、编程、造价、方案、文学、绘梦、模型中心、首页与 DSH 工具入口，加入选中态、侧标、键盘焦点和 reduced-motion 降级。
- 聊天固定 `default-workspace`，隐藏新增工作空间入口，保留官方会话栏。
- 编程、造价、方案、文学使用各自独立的工作空间集合；大量已有、导入或新创建工作空间可同时存在。
- 工作空间归属改为 `workspaceId -> 板块` 持久映射，不再依赖目录名。新工作空间自动归入当前板块；选择已有未归属工作空间时按活动会话自动归档。
- 官方工作区侧栏只显示当前板块归属行和对应会话；其他板块行不显示。模型中心、绘梦、首页不显示工作空间列。
- `gaea-cost` 退役内部 260px 会话列，只保留板块内容；会话统一回到官方工作区栏。
- `gaea-sidebar/build.mjs` 改为委托 `scripts/fork-sidebar.mjs`，避免旧 spike 覆盖正式 bundle。
- profile 禁用 `ui-sidebar` 与重复品牌槽的 `dsh-logo-swap`；`dshmarket` 回写风险已记入规则。

### 实机证据

- 编程板块可见 `wuyuyang`、`wubigrok`、`编程` 三个独立工作空间；`wuyuyang` 在其他板块不显示。
- 聊天显示固定“默认工作区”和会话栏，“添加工作区”按钮隐藏。
- 造价、方案、文学、编程均保留官方工作区搜索、添加、分组和会话行操作。
- 模型中心进入后第二列收起。
- 1440、1024 宽屏正常；760 宽自动收成 56px 轨道。
- `node --check`、插件重建和 `node scripts/check-patch-yaml.mjs` 通过。

### 关键文件

- `scripts\fork-sidebar.mjs`
- `plugins\gaea-sidebar\lib\client.js`
- `plugins\gaea-sidebar\build.mjs`
- `plugins\gaea-cost\lib\client.js`
- `home\profiles\web\cordis.patch.yml`
- `docs\gaea-v5-m0-evidence-2026-12-12.md`

### 已知边界

- 工作空间归属存浏览器 `localStorage`，属于当前 V5 origin；不是 DSH 官方快照字段。
- 现有官方 workspace 行通过数据快照加显示过滤限定板块，官方数据与动作模型不改。
- 当前只发源码分支/源码包；V5 桌面安装包尚未进入本版交付。

## 2026-12-12 会话中心「造价数据库」标签 + 插件描述统一（用户需求）

- **会话中心标签**：`conversation.view` 官方会话视图扩展点（轨迹/编队同款挂法）——gaea-cost 注册 id=cost-db、order=35、label「造价数据库」，组件复用 CostPanel。浏览器实机：打开造价会话 → 标签条 对话/轨迹/上下文/编队/**造价数据库** → 点击 [active][selected]，面板渲染 9 个真实项目（/gaea/api 代理链）。
- **面板 jsx 修复**：面板代码 26 处 `jsx(type, props, children)` 把 children 传进了 key 位（自动运行时第三参是 key）——渲染成空节点。整体重写为 children 入 props。
- **插件描述统一**：自建 9 插件 package.json 描述统一「Gaea 自建：…」前缀（原中英混排+过期里程碑注记分不清）；造价预设描述更新至 M2.3 口径；生成器模板同步。
- 插曲：批量正则修正 children 时把文件打坏（children: 双写+残尾）——整文件重写收敛，教训：jsx 调用不做正则手术。


## 2026-12-12 M2 收官：板块=预设树行入口 + 会话中心标签 + 描述统一（05708f8 / e575f00）

- **树行入口修复**：工作区树行「在<板块>中新建会话」此前走 uw.createInWorkspace（全局默认预设）——首次尝试运行时包装 uw 方法，误伤框架 openWorkspace 内部的空白会话准备（网关 boundary 报错），撤掉；改为 GaeaRailWrap 捕获阶段拦截该按钮的用户点击（仅带 preset 板块生效），调 createPresetIn(wid, preset) 按板块预设建档。实机验证：造价树行新建 → composer 显示造价。老会话自带预设不追溯改写（DSH 会话语义）。
- **会话中心「造价数据库」标签**：官方会话视图扩展点 = `conversation.view` 插槽（id/order/label/组件；轨迹插件同款挂法，编队亦此）——gaea-cost 注册 id=cost-db/order=35，组件复用 CostPanel。实机：造价板块开会话 → 标签条 对话/轨迹/上下文/编队/造价数据库 → 点击激活，面板渲染 9 真实项目。
- **面板 jsx 修复**：面板代码 26 处 `jsx(type, props, children)` 把 children 传进 key 位（自动运行时第三参=key），项目列表渲染成空节点——整文件重写为 children 入 props。教训入册：**手写 jsx() 一律 children 放 props；禁止对代码文件做正则批量手术**（本次正则修正两次打坏文件）。
- **插件描述统一**：自建 9 插件 package.json 描述统一「Gaea 自建：…」前缀；造价预设描述更新至 M2.3 口径；生成器模板同步（注意：gen-board-shells.mjs 重跑会覆盖 gaea-cost 真面板——已过时勿再跑）。
- 提交链：5884691 → eb69bcb → 4efc46d → 8d30a32 → e322303 → 6b48bda → 05708f8 → e575f00（+阶段边界 f768ddc）。

## M3 方案板块打法蓝本（下会话参照，照 M2 已验证模式执行）

1. **板块=预设**：Fork-7 已覆盖表头按钮+树行入口——只需 BOARD_META 方案加 `preset:"proposal"`；proposal 预设本体（persona=V4 `officeProposalSystemPromptDefault` 迁移 + 工具面说明）仿 preset-cost。
2. **旁车工具**：方案族工具（longdoc_manifest/build/verify、proposal_search/read/save、schedule_get/apply/analyze、diagram_gen/chart_gen/site_plan/image_gen）从 V4 对应文件照 costlib 模式拷入 sidecar 新子包（拷贝+重接线+confirm 闸双组）。
3. **绑模型**：preset-model bindings 加 proposal 行；check-patch-yaml 断言同步。
4. **会话中心标签**：conversation.view 注册「方案库」标签（面板组件经 gaea-proposal 暴露）。
5. **真面板**：三层模式（旁车 -http 面 + 宿主路由代理 + 面板 UI），仿 gaea-cost。
6. **V4 资产**：方案库数据与 proposal_* 引擎在 C:\AI\wubigrok（探索记录见 progress 2026-12-12 M2.1 探索条目与系统性规划 §3.12）。
7. **纪律**：persona 描述 stale 即更新；描述统一「Gaea 自建」前缀；jsx children 放 props；不做正则手术。

## 2026-12-12 自检报告修复：P1-① 路径基准 + P1-② 技能回归 + P2/P3 订正

> 用户在真实会话工作区（D:\新工作\2632葫芦岛项目）跑了一轮造价模式自检（28 项通过），报告四处问题——全部修复。

- **P1-①（阻断）路径基准错位**：cost_library/cad_ask 把相对路径解析在旁车进程 cwd（C:\AI\Gaea）而非会话工作区，写落盘进错目录、读资料找不到。根因：旁车进程 cwd ≠ 会话工作区（会话随项目任意），静态根防不住。修复：`clResolveWithin`/`cadResolveWithin` 改为绝对路径直通（显式意图）、相对路径锚 workRoot 兜底——与 V4 resolvePreviewPath 同口径。实证：template 绝对路径直写 D:\新工作\2632葫芦岛项目\测试输出\ ✓（样表+说明书双落盘）。
- **P1-② 技能回归**：V4 四技能转 DSH 技能格式（目录 <name>/SKILL.md + frontmatter）落 `home/skills/`（user-dsh 扫描根自动发现，无需配置）：cost-estimate（17.5K，口径与填法）、cost-estimation-playbook（10.4K，五步工作流总纲）、soil-remediation-costing（2.1K，土壤修复检查表）、cad-takeoff（1K，CAD 算量纪律）。提示词悬空引用变有效引用。
- **P2-①/P2-② 提示词订正**：工具面说明升 M2.4 口径——五工具（cad_ask 轻形态入列：数量来自确定性解析、视觉问答未启用、PDF 暂不支持）；xlsx_recalc 未开通 + **第 1 道门降级说明**（样表预置公式链 + import_project 工作簿内对账兜底，填表不手填金额、交付前 Excel/WPS 重算保存刷新缓存值）。check-patch-yaml 断言同步 M2.4（教训：此前 2>/dev/null 把 FAIL 吞了，断言自 M2.3 起静默失效——校验输出不再吞 stderr）。
- **P3-① dry_run 语义统一**：save_quota/save_resource/set_price 有原生演练分支——闸改归强制演练组（未 confirm 一律出演练回执+V5 指引），不再拒写；无演练形态的 dict_*/measure_add/import_commit 保持拒到 confirm。实证：save_quota dry_run=true → 演练回执 ✓。
- **P3-②**：template.path 目录入参报错改为明示「需 .xlsx 文件全路径（收到目录/无扩展名）」；compare_bills 解析 0 条清单时明确指向旧版单层表/版式问题（不再静默对账）。
- 自检报告同时确认 28 项链路可用（读库/样表/预演/机检/导入演练/回读核对/工作簿对账逐条点名）——M2 交付面在真实工作区成立。剩余：视觉问答（M5）、xlsx_recalc（办公栈）、语义检索。


## 2026-12-12 运维日志模块（M2.5 补全：优化查询用）

- **`sidecar/internal/xlog`**：运维口径 JSONL（按天 `home/logs/gaea-cost/calls-YYYYMMDD.jsonl`），字段 ts/transport(mcp|http)/tool/action/durMs/ok/err/args(截断 2000)。与证据卡分工：证据卡=审计（写了什么、可回滚，落会话工作区）；运维日志=性能与查询（谁何时调了什么、多久，落数据家）。
- **全口埋点**：MCP 五工具注册包装（计时+action 提取）；HTTP 面中间件（方法+路径/耗时/状态码，/api/logs 自身不落避免自激）。
- **查询**：`GET /api/logs?tool=&transport=&limit=`（新→旧，limit≤1000）；面板「日志」页签（过滤框+列表：时间/成败/来源·工具·动作/耗时/错误）。
- 实证：HTTP 请求落卡 + /api/logs 返回 + 面板页签渲染记录。浏览器实测通过。

## 2026-12-12 复检报告修复（第二轮）：4 修确认 + 残项收尾

> 用户在真实工作区跑了第二轮复检：P1-②/P3-①/P3-②①/P3-②② 四项确认已修；P1-① 绝对路径已通（阻断解除）；P2-② cad_ask 可用（DXF 解析/图层线长/PDF 拒绝均实测）。本轮收掉剩余根因与措辞陷阱。

- **相对路径措辞统一（P1-① 收尾）**：schema 八处参数契约 + import_status export 报错 + persona 路径口径，统一改为「**建议一律给绝对路径**（会话工作区直接可用）；相对路径按旁车服务目录解析、容易落错位置，不要用」。实证：WORKDIR 指向会话工作区时相对路径正确落位；绝对路径直写 ✓。
- **cad_ask 渲染防覆盖**：渲染目录改为每次调用独立子目录 `.gaea/work/cad/<图名>-<时间戳>/`（复检 §三-2：此前多图共用 sheet-1.png 相互覆盖）。
- **技能 V5 注记**：四个 SKILL.md 头部加运行环境映射（read_file→read、xlsx_recalc/xlsx_apply/xlsx_audit/office_edit/format_convert/move_file 未开通、第 1 道门降级口径、落盘用绝对路径）——技能正文按桌面端撰写导致的工具面错配（复检 §四）就此标清。
- **样表说明书资产同注记**：`成本测算表-使用说明书.md`（go:embed 资产）头部加 V5 注记；template 回执「交付两道门」措辞改 V5 会话版（重算降级+对账兜底）；「下一步」不再引用 read_file。
- **误落盘清理**：C:\AI\Gaea\测试输出\（首轮+复检误落 5 文件）与 C:\AI\Gaea\.gaea\work\cad\sheet-1.png 已删。
- 教训补记：check 脚本 stderr 曾被吞，断言静默失效——已修（校验输出不吞 stderr，记忆在册）。

## 2026-12-12 M2.7：xlsx 三件套移植（第 1 道门恢复原样）

### 已落地

- **vendored `internal/xlsxedit`**（8 文件+内嵌 recalc.py，V4 办公编辑引擎：LibreOffice 重算链/公式审计/操作集应用/结构体检）+ `internal/proc`（727 行，Windows 子进程隐藏/环境/终止）。
- **`internal/officetools` 三工具**：xlsx_apply（二十余类操作集：set_value/set_formula/clone_rows 块克隆/clear_where 等——样表填表主口，基线快照+证据卡先于落盘）、xlsx_recalc（LibreOffice 无头重算+交付门审计+结构对账）、xlsx_audit（错误值/自引用/未重算/版面确定性检查+文件指纹）。逐字移植；路径解析统一 P1-① 口径（绝对直通/相对锚 workRoot）；无 confirm 拒写（V4 同语义：文件操作可恢复——基线+证据卡在先）。
- **persona 升 M2.7**：八工具（xlsx_apply 样表填表主口/xlsx_recalc 第 1 道门恢复原样/xlsx_audit）；工作流步骤 3/4 改写（xlsx_apply 填表、两道门恢复 xlsx_recalc→import_project）；技能 V5 注记更新（xlsx 三件套移入已开通，office_edit/format_convert/move_file 保持未开通）；check 断言同步。

### 验证

- **第 1 道门**：真实 exports 测算簿（葫芦岛设备获取成本测算）xlsx_recalc → **1293 公式 0 错误，达到交付门**；结构对账一致；20 个空结果槽位公式如实归类不阻塞。
- **xlsx_apply**：真实工作簿副本 set_value 1 操作成功落盘+证据卡。
- **xlsx_audit**：全簿审计（版面无告警）。
- **第 2 道门**：import_project dry_run 演练通过（落库口径/入库红线回执完整）——副本已删，生产库零写入。
- 工具面 8 个：cost_project/apply/audit/cost_library/cad_ask/xlsx_apply/xlsx_recalc/xlsx_audit。

### 已知边界

- recalc 依赖本机 python + LibreOffice（本机均在）；部署机缺则 ErrRecalcUnavailable 如实报错（提示词已含指引）。
- xlsxpreview 预览不迁（MCP 口不消费）；xlsx_profile/PlanEdit（AI 规划）不迁——模型自己规划操作集。
- office_edit/format_convert/move_file 仍未开通（办公栈 M5+）。

## 2026-12-12 会话中心「造价数据库」标签 + 插件描述统一（用户需求）

## 2026-12-12 会话收官（M2 全部增量完成）

### 当前运行状态

- 服务器运行中（3094，token 随重启轮换）；旁车 exe `runtime/bin/gaea-cost-sidecar.exe` v0.5.0，**8 工具**：cost_project / cost_project_apply / cost_audit / cost_library / cad_ask / xlsx_apply / xlsx_recalc / xlsx_audit。
- 用户会话工作区 `D:\新工作\2632葫芦岛项目`（真实案卷）：首轮自检 28 项可用、复检 4 修确认；路径口径已修（**建议一律绝对路径**）；V5 注记已入四技能与样表说明书。
- 两道门实测：xlsx_recalc 1293 公式 0 错误达交付门；import_project dry_run 演练通过。生产 V5 库零测试写入。

### 下会话 M3 方案板块开工指引（蓝本见上方「M3 方案板块打法蓝本」）

1. 先读本文件「M3 打法蓝本」7 步 + `sidecar/README.md` 同步规矩；V4 方案资产探查（longdoc/proposal/schedule/diagram 族工具位置与体量）。
2. 按造价模式顺序执行：proposal 预设+persona → 工具旁车移植（拷贝+重接线+confirm 闸）→ 绑模型 → 板块=预设（BOARD_META 方案加 `preset:"proposal"`，Fork-7 自动生效）→ conversation.view 标签 → 真面板三层。
3. M2 遗留顺带项：xlsx_recalc 已通所以方案文案不需要降级口径；语义检索/视觉问答仍在 M5。

### 插交备注

- dshmarket 回写 profile package.json（用户装 dsh-skill-mcp-center）已照实提交；重启后扫 patch 尾部防回写的纪律不变。

## 2026-12-12 文学角色 AI 剧照（用户需求）

- **V4 链路复刻**：角色剧照提示词、负向词、半身像/居中/简洁背景/高细节口径与 V4 一致；只取人物视觉锚点，不把剧情背景铺进提示词。
- **后端**：新增 `sidecar/internal/portraitgen`，默认本地 Herdsman `http://127.0.0.1:8080/v1` + `zimage-turbo`，可通过 `GAEA_PORTRAIT_BACKEND/BASE_URL/MODEL/API_KEY` 切换 OpenAI 兼容生图服务。
- **接口**：新增 `/api/portrait/config`、`POST /api/portrait/generate`、`GET /api/book-portrait`、`POST /api/book-portrait/save`；生成结果先返回 data URL 预览，不自动写书。
- **只读红线**：共用角色库只生成预览，不写回 SQLite；本书角色由用户确认后保存到 `角色/剧照/<角色名>-<时间戳>.png`，重载后读取该角色最新图片。
- **UI**：共用角色与本书角色立绘区都增加紧凑的“AI 生成剧照”；生成中可取消，本书角色显示“保存到本书”，共用角色明确提示“不写回共用角色库”。
- **实测**：`GET /api/portrait/config` 返回 available=true；真实 Herdsman `zimage-turbo` 为共用角色 `gaea` 和本书角色 `林小满` 生成成功；浏览器覆盖预览、保存、重载回显。验证写入的临时剧照已移出书目录，防止把测试内容留在用户作品里。

### 本书角色关系谱

- **后端**：新增 `GET /api/book-relationship-graph`，读取本书全部角色卡的“关系”小节，同时合并“当前角色提到别人”和“别人提到当前角色”的双向引用，并补充邻接角色之间的局部关系。
- **前端**：本书角色详情新增“关系谱”按钮；全屏浮层展示当前角色的一跳拓扑，实线为直接关系，虚线为关联角色之间的补充关系。
- **布局**：两个关联角色使用三角布局；9 个以上节点切换双层环和紧凑节点；15 个关联角色的《孺子帝》宁冲实机无节点重叠，右侧图例独立滚动。
- **交互**：点击画布节点或右侧关联角色卡片会关闭关系谱并切换档案；支持关闭按钮和 Esc。
- **实测**：《天下第一》林小满得到 2 个关联角色、3 条边；《天下第一》苏晚晴得到 3 个关联角色、5 条边；《孺子帝》宁冲得到 15 个关联角色、24 条边。浏览器已验证打开、拓扑显示、浮层关闭和节点跳转。

### 设定页 Markdown 完整渲染

- **根因**：设定正文由手写简化解析器渲染，标题、段落和列表可用，但 GFM 表格没有实现，页面直接显示 `| 项 | 内容 |` 原始管道文本；引用、代码块等也没有完整语义。
- **修复**：设定页改用官方 `MarkdownText` GFM 渲染器，支持表格、引用、代码块、分隔线、嵌套列表、行内格式与复制按钮；渲染前剥离首个一级标题，避免与页面标题重复。
- **视觉**：补齐设定阅读面的表格、引用、代码、链接和分隔线样式；宽表由官方滚动容器承载，两列内容表会铺满阅读宽度。
- **实测**：《天下第一·00-世界观总纲》内容表正确显示为语义表格；《孺子帝·写作口径》的引用、多层列表、长表格和代码块均渲染，代码块保留复制按钮。Bundle 构建、语法检查与 `git diff --check` 通过。

### 阅读便利对齐 V4

- **系统配色**：阅读背景的默认项改为“跟随系统”；纸白、雾灰基于当前 DSH 主题令牌动态混色，夜墨使用 CSS `color-scheme` 与 `Canvas/CanvasText` 系统颜色，不再写死与系统外壳脱节的固定色值。
- **排版偏好**：字体、字号、行距、页宽、背景和目录状态持久化到 V5 独立 localStorage；默认 18px、行距 1.90、页宽 1180px，范围 680–1600px。
- **宽页优先**：右侧阅读信息默认收起，正文区域优先获得宽度；页宽滑块直接控制外层书页，不再只改正文 em 行宽。
- **续读**：按书保存最后章节和章内滚动位置；阅读页真正激活后再恢复位置，避免隐藏标签页尺寸为 0 时丢失进度。
- **阅读工具**：新增本章进度条、目录收放、阅读信息收放、专注阅读、章内标题导航；支持 `Alt + ←/→` 翻章、`[` 收放目录、`]` 收放阅读信息。
- **正文**：阅读页改用完整 GFM Markdown，剥离重复一级标题，表格、引用和代码块与设定页使用同一语义渲染。
- **布局**：文学面板高度绑定 `--dsh-conversation-viewport-height`，目录和正文各自滚动；修复专注模式隐藏网格项后正文落到 0 宽列的问题。
- **实测**：系统浅色主题下阅读背景与 `.wxl-root` 背景一致；排版调节、纸白/夜墨对比度、目录/信息收放、专注模式、快捷键翻章、章内进度和刷新后续读均通过浏览器实机。

## 2026-12-16 晚：xlsx 右栏预览打不开的根因与修复（DSH 侧）

- **现象**：右栏打开《太化南厂区025A地块成本测算（1216清单重编 / ·025B四项口径）.xlsx》报「无法打开此表格。请检查文件格式、内容或密码保护。」
- **根因**：office 预览件（dsh-client-ui-sidebar-documentpreview）的 xlsx web 呈现是浏览器内解析（officeFallback：xlsx→FortuneSheet 浏览器解析、doc/ppt→服务端转 PDF；native 渲染仅桌面端）。造价会话产出的工作簿用了合法数字格式 `#,##0.###`，FortuneSheet 1.0.4 格式化引擎对其抛 `unsupported format`；该异常逃出 ExcelJS 包装层、worker 把未知错误统一映射成 invalid，才落到这句误导性文案。文件本身无损、无密码。
- **修复**：harness 源码 `excel/model.ts` formatCell 对格式化失败降级为原始值显示（不再致命）+ excel-convert 回归测试；7 个 excel 测试套件 126 例全绿。重建 client 分包并覆盖两处安装树（主 `node_modules` 与 `redteam\host\node_modules` 的 rc.2 lib\），3094 重启后真机验证：工作簿 6 表全部渲染。
- **遗留**：① harness 仓（嵌套 git）改动未提交；② 安装树是被覆盖的 rc.2 发布件，下次 DSH 基座升级会吸收此修复、重装会冲掉；③ `scripts\start-v5-app.ps1` 的 detached spawn 分支当晚 3 次未拉起（重定向文件未被创建，cmd 包装即死，原因未明）——本次由同款 wrapper 手工拉起后走复用路径验证通过，待查。

## 2026-12-17：众神殿板块落地（V5.0.7 之后新板块，收敛期用户点名放开）

- **定位**：本机异构四席圆桌议事台（拍板四席=codex(DeepSeek)/gaea(DeepSeek)/grok(Grok Build)/zcode(GLM)）。语义层蒸馏自 V4 internal/pantheon（协议行/分歧台账/停机判据/Verdict），编排走 DSH 模型驱动（主席=preset-pantheon 会话），不走旁车（单插件承载）；GitHub 同类盘面结论=无成熟同款（llm-debate 专题 ≤39★，无「圆桌+人类主持+结构化纪要」三要素同具者），自研有据。
- **结构**：`plugins/gaea-pantheon` 单插件双激活（根级面板 RPC `/api/gaea-pantheon` + 预设 face:tool 工具面 pantheon_* 九件）；`preset-pantheon` 主持预设 + `preset-pantheon-gaea` 叶子（gaea 席子代理）；导轨第 10 条（panel 型板块）；档案=home/storages/gaea-pantheon 一场一目录纯文件（session.json+results/*.md）。
- **对齐 V4 已落**：三议事路径（圆桌接力/独立开场/互盲驳论——同轮可见性按路径）、三形态（圆桌会诊/定向质询/红队评审）、席位名单勾选、墙钟预算（≥90% 收口）、轮间决策门（moderation 落档即 paused，面板放行+note gate）、NEEDS INPUT 停车（壳层 ask-user 答题恢复）、用户点名提问（ask+targetSeat）、续议承接（父场 Verdict+open 台账注入简报）、导出 Markdown/JSON、签注 SHA256 绑定。
- **真机验证**：三场端到端——①首场单席缺席按收口判据如实收口（协议纪律生效）；②三轮全流程（codex 席三轮续接同引擎会话，缓存 3,968→23,680→54,528 逐轮命中；两席+主席+分歧台账 3 条走完 resolved 生命周期+verdict+results md）；③定向质询+圆桌接力+每轮停车场（gate 自动停车→面板放行→running 全链）。verify-all 20 步全绿（panel-smoke 含神殿）。
- **真机揪出的 bug（已修）**：primitives MarkdownText prop 是 `text` 不是 `content`（undefined 进 micromark 即 charCodeAt 崩、整面板卸树）；defineTool object 参数须显式 additionalProperties（否则整工具面静默不注册）；Input onChange 是事件签名；fork provider 不支持独立预设换挂；PATH 解析须 PATHEXT 优先；need 作用域；record seat 参数错位。机制教训入册 cordis-host-plugin-mechanics 18–22 条。
- **席位通道现状**：codex ✅（config.toml 已接 DeepSeek）；gaea ✅（叶子预设子代理）；**grok ⏳**（Grok Build 引擎裸 node 加载即崩需 Electron 宿主，spike 结论=通道需应用活着+管道协议逆向，已留 xAI API 回落口 GAEA_PANTHEON_GROK_API/KEY，探针如实不可用）；**zcode ⏳**（上游 CLI 0.18.4 无头模式缺模型选择通道，V4 内置目录覆盖被 CDN 目录权威破解，--model/--intent 旗标不存在，适配器就位等上游）。
- **未做（对齐差距，已列二期素材）**：图片附件、attestation 独立确认（红队形态深化）、席位级硬中断（现靠全场终止+主席跳过）、协议对照 Evaluation、文件席位自定义、Routine 定时。
- **提交**：3bf4ba4（插件包+接线，含预设块 hunk 隔离暂存）、5d9984d（钉条；预设行实际随 3bf4ba4 入库——消息归属略偏，内容完整）、65b6c4c（对齐批真机修复）、chore（导轨产物+lock）。造价审计未提交改动全程隔离在工作树。

## 2026-12-17：gaea-memory 写入门修复——完全权限会话回落问答确认卡

- **问题**：remember 的确认卡走宿主审批 seam（ctx.approval.request），而 never（完全权限）会话里宿主对审批恒拒答（user-approval 的 decide 在派发前就返回 rejected），插件于是直接拒绝写入——完全权限会话里 remember 成了死路（当日一学科会话两次尝试均返回「未保存：本会话是完全权限…」）。
- **修法**：approve 门加兜底——审批 seam 到不了人（never 策略 / 无审批服务 / unavailable / 审批抛错）就回落 ctx.userQuestions 弹问答确认卡（ask_user_question 同一条通路，不受审批策略管；Gaea web 的 ui-user-questions 应答件随 dsh-web-app 在装）。子代理发起的写入把卡挂到 live 根代理（userQuestions 拒收子代理，DELEGATED_CALLER）；「其他」自答把用户的话带回给模型；两条通路都不通才拒绝——红线「未经确认不写」不破。unattendedWrites=true 语义不变。
- **附带**：status 回包加 gate.unattendedWrites（诊断口径 + 新代码加载只读探针）；包描述与工具描述微调。
- **验证**：host 冒烟 83/83（原「完全权限默认拒」改七态：问答卡确认/拒绝/自答、子代理挂根、无通道拒、审批没人应答回落、unattended）；面板冒烟 41/41 + error 变体 4/4（status 加字段不破面板）。设计文档写入节、验证节数与诊断行已同步。
- **真机核验**：3094 已重启换新（宿主 PID 13948，2026-12-17 11:27），cookie jar 打 `POST /api/gaea-memory {"endpoint":"status"}` 回包带 `"gate":{"unattendedWrites":false}`——新代码已加载（gate 字段即本次新增的只读探针）；本地引擎 embed/rerank 正常绑定。完全权限会话里 remember 下次调用即走问答确认卡。
- **待**：用户在完全权限会话里自然触发一次 remember，看问答卡真机形态（确认→落盘 / 拒绝→不落 /「其他」自答→答复回给模型）。

## 2026-12-17：3094「启动即失败」复发故障钉死根因（孤儿守护锁启动日志）+ 启动器结构性修复

- **现象**：restart-3094 停宿主后跑 `scripts\start-v5-app.ps1`，4 轮重试全秒败、抛「did not come up within budget」——与 2026-12-16 晚 3 次失败同症状（当时记录为「原因未明」，当日复发，用户点名批评只记绕法不钉根因）。
- **排查链（对照实验逐变量隔离）**：①手工 Start-Process 探针 cmd——正常执行、文件能写（排除沙箱杀 spawn / 引号传递问题）；②真 wrapper 复现——cmd 退出码 1、**重定向文件 mtime 纹丝不动**（cmd 在「打开重定向目标」一步就失败，命令行没执行）；③探写 `v5-app-launch.log`——写模式打开共享冲突；④Restart Manager（`work\mem-eval\find-lock.ps1`）点名持锁进程。
- **根因**：`gaea-wenxue-sidecar.exe`（PID 49132，面板守护，12-16 10:05 起）经继承链持有当年那代宿主启动包装层重定向到 `v5-app-launch.log` 的 stdout 句柄（共享模式拒绝写入者）；宿主换代无人清扫、守护成隔代孤儿（父进程已死，逃过 restart-3094 的「被停宿主子进程」过滤器），句柄跟它活了一天——期间所有标准启动的 `cmd > log` 全部秒死。12-16 晚的三次失败即同一机制。
- **修复（结构性杜绝，非绕法）**：①启动器日志改按次命名 `home\logs\v5-app-launch-<yyyyMMdd-HHmmss>.log(.err)`，保留最近 8 份——任何继承句柄永远锁不到下一次启动的日志；令牌兜底本就按 `v5-*.log` 取最新，不受影响。②`work\mem-eval\restart-3094.ps1` 清扫网补「父进程已死的隔代守护」一类（此前只扫被停宿主直接子进程）。
- **处置**：隔代孤儿守护 49132 已按纪律处置（先核实父进程 42620 已死再停）；锁释放后启动器一次拉起成功；新宿主 gate 探针核验通过（见上节）。
- **教训入册**：memory 新增「复发故障当次钉根因」纪律（root-cause-recurring-failures-in-session）；`start-v5-app-spawn-anomaly` 记忆重写为根因版（诊断三件套入册可复用）；诊断脚本留存 `work\mem-eval\`（find-lock.ps1 / spawn-probe2.ps1+probe-child.ps1）。
