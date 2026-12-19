# Gaea V5 工作区

此目录是 Gaea V5 后续开发的**主工作区**：

- V5 根仓库：`C:\AI\Gaea`
- 当前分支：`V5.0.12`（2026-12-19 自 V5.0.11 开：**手机端主线**——鸿蒙薄壳 `tools\gaea-mobile-shell\` + natapp 公网隧道 + 手机布局，状态见下「当前交接」；V5.0.11 为上一发布线，**全板块代码审计修复线**——dsh-wubi 主实例 `injectionOnly: true`（只作 code/wenxue 注入通道，清洗写入口一律拒）；众神殿客户端死代码清理（6240→约 2570 行）+ 宿主七处缺陷；绘梦作业位 / 索引 / 轮询 / 格式元数据七处；造价/方案面板分页与启动提示；Go 旁车并发锁、原子写、建书 front-matter、目录页跳过、13 件只读注解、panic 兜底；模型中心板块绑定清单改运行树枚举、记忆 remember 撞名 TOCTOU、工具箱 / 桌面 / 文学面板 / 侧栏缺陷与死代码；host smoke 12→15 份。V5.0.10 为上一发布线：众神殿主席改上游 Goal 自主主持（取消轮次上限、圆桌栏杆、技能 `pantheon-chair`）、Grok 席鉴权根因修复（`armGrokAcpAuth`）与模型表对账 `check-acp-seat-models`、ZCode 席原生 ACP 接管、开机套件 `dsh-boot-suite` 接入、三板块/主席预设对齐标准清单（`check-patch-yaml` 守门「standard 全集 − 刻意不挂」））
- V5 远端：`v4-origin`
- DSH 基座：`C:\AI\Gaea\deepseek-harness`，上游 tag `dsh-v0.3.0-rc.2`

V4 不在本目录，固定保留在：

- V4 源码仓库：`C:\AI\wubigrok`
- V4 装机位：`C:\AI\gaea-app`
- V4 编程隔离栈：`C:\AI\dsh`

详细长期规则见 `.gaea/AGENTS.md`，进度与待办见 `.gaea/progress.md` 和 `.gaea/todos.md`。
迁移记录见 `docs/workspace-migration-2026-12-12.md`。

**当前交接（2026-12-19 深夜，手机端 5c 鸿蒙壳——构建已通，待签名材料与真机；下个会话先读）**：手机端主线一路打到阶段 5c，分支 `V5.0.12`。已收口：阶段 0/1（局域网入口：per-NIC portproxy+每 boot 信任清单；通配 portproxy 挡宿主回环绑定 WSAEACCES 10013 已实锤转 per-NIC-only）/2（真机首测三类问题修复+全板块走查零缺陷）/3（natapp 公网隧道 `https://wubitianxuan.nat100.top/` 验收全绿；签名 cookie 无 Secure 的取舍已记——对外只发 https 地址）/4 首批（文学头部三行网格+composer 72px 档+工具箱模型中心整页滚动+私密弹窗贴边+阅读室单列，is-info-collapsed 特异性与容器查询不作用于容器自身两课已记）/5a（PWA manifest 三色值+192/512 图标）。用户令移动端不播开机动画：gaea-desktop 页面头 UA 门（手机 UA 预写 daily 标记，12.5MB 视频手机永不请求），桌面保持原配 session 模式。「速度太慢」量化钉死=nat100 隧道限速 2-2.3Mbps 咬首载约 45s（缓存 immutable 一年；每次更新后 B 包重拉 9.15MiB 约 40s）。模拟器迭代环建成（JDK17 `C:\AI\jdk-17`+Android SDK `C:\AI\android-sdk`+AVD gaea-phone）。natapp 纳管入库（`home\mobile\channel.json`+`scripts\natapp-watchdog.ps1`+就绪探测；配置住 `home\mobile\` 不入库；客户端 natapp.exe v3.0.6 在 `home\mobile\natapp\`）。**5c 现状**：鸿蒙壳 CLI 构建已打通（卡点根因=根 `build-profile.json5` 放错层：`bundleName`/`runtimeOS` 在 app 层、`targets` 在 product 层，与 `compatibleSdkVersion` 写法无关；取值 `"5.0.0(12)"` + `modelVersion "5.0.0"`；`module.json5` 补 `pages` 等；壳源码首次过 ArkTS 编译并收口五处——先设 UA 再首载、`netLost` 监听、删死 rawfile、版本号读已装包、**不扩展安全区**（Gaea 前端不处理 safe-area-inset）——加授权桥）。一条命令：`scripts\build-mobile-shell.ps1`（`-GenKey`/`-Publish`/`-Install`，带齐 DevEco 的 SDK/node/JBR）；未签名包 `entry-default-unsigned.hap` 已产出。调试密钥库+CSR 已在 `home\mobile\signing\`（git-ignored）。宿主侧撤了无人消费的匿名 HAP 下载路由、修 HEAD 带正文并补冒烟；手册 `docs\gaea-mobile-shell-build.md` 已重写为命令行一条龙。**AGC 已办**：应用 Gaea（`com.gaea.shell`，APP ID 6917624889706165930）与调试证书 `gaea-shell-debug`（2027-12-19 到期）已建，`cert.cer` 已核验落 `home\mobile\signing\`。**只差手机 UDID**：手机被 Windows 认到但只是 MTP、无调试接口（USB 调试未生效或锁屏被挂起），已请用户解锁核对；通了即 `hdc shell bm get -u`→AGC 设备页添加→调试 Profile→`profile.p7b` 落位→`build-mobile-shell.ps1 -Publish -Install`→真机验收九条（手册；头两条=安全区与键盘）。**3094 未重启**：宿主半边两处改动要重启才生效，须用户口令。华为官网登录态在 IAB（AGC 同账号直接进）。natapp 隧道凭据在 `home\mobile\natapp\config.ini`（不入库）。并行会话在同树施工，提交按路径精确暂存。详见 progress 顶节与 todos「阶段 5c」行。

**上一交接（2026-12-19，V5.0.11 全板块代码审计修复线）**：本线是收敛期里的代码级审计（真缺陷 / 死代码 / 与事实不符的文案 / 测试缺口；不加功能、不做待拍板重构），发布记录 `docs/gaea-v5.0.11-release-notes-2026-12-19.md`，过程见 `.gaea/progress.md` 顶节。要点：① 主实例 dsh-wubi 只作注入通道（`injectionOnly: true`，`check-patch-yaml` 钉键），清洗钩子与写入口只在 `redteam\` 独立实例；② `conversation.view` 页签门卫在众神殿 / 造价 / 方案 / 文学四个面板统一加固（register / dispose 包 try/catch——fiber 回收后抛 `INACTIVE_EFFECT`；按 sessionId 记账、门卫卸载退订）；③ 模型中心「板块绑定」清单的事实源是运行树预设条目（与预设选择器同序，ACP 接管席三行不进），冒烟夹具直读真实两份补丁；④ 侧栏事件桥只剩 `gaea-open-board`（`gaea-open-session` / `gaea-start-board-session` 监听无派发方已删；面板起会话=自调 `uiWorkspace.createNamed` + `openSession`，或 `workspace.startSession`）；⑤ **3094 尚未重启**——主补丁写入时宿主自动重载过一次（`/dsh-wubi/status` 已回 `injection_only: true`），其后宿主半边的后续改动与客户端 OverlayGate 要重启才全量生效，重启须用户口令；⑥ 发版期间运行中的插件页 / 市场回写了 profile（主补丁末尾追加 better-sidebar / speech-to-text 三行；`package.json` 的 bundles 一度加了语音输入、朗读两件，随后被撤回），**三行留在工作树未入包**，下次打包先看这两份文件的 diff。下批候选仍是：DSH 轮级重试、schemaVersion/rounds[]、四席多轮/停车/重启全剧本（经典 V4 面板死代码已清）。

**更早交接（2026-12-18 深夜，众神殿 Goal 驱动终态，架构口径仍有效）**：众神殿根 Session 是独立主席/主对话（`pantheon`，不兼任席位，模型=Gaea 自己的 DeepSeek 原生档），Gaea/Codex/Grok/ZCode 全是根的真实 Child Session（Gaea `pantheon-gaea` 原生预设，只做 opening/discussion；其余三席 vendored `dsh-acp-agent` ACP 接管）。**主席持上游 Goal 自主主持到收口**（`@deepseek-ai/dsh-goal` + `goal-round-driver`；宿主不冒充用户向主席发消息，不自写续跑循环）；**会议没有轮次上限**，何时收口由主席判断，会议流程与圆桌规则写在技能 `pantheon-chair`（人设、工具描述同文），宿主在工具边界立栏杆（全员圆桌/一圈点完才小结/先小结再收口）；`untilConsensus` 未达一致的出口是用户豁免（面板「带缺口收口」/ `waive`）。Grok 席跑 grok-4.7，鉴权经 `seats.js armGrokAcpAuth` 送给 ACP 子进程（根因=裸起的 grok 没有鉴权上下文、目录缓存不刷新；别照旧目录降模型），`scripts/check-acp-seat-models.mjs` 守模型表与鉴权两头。当时验证：host smoke 12 份、panel smoke 17/17、3094 真机 `pan_mxt4d1zcdxtl`（真实 UI 开场，四席两轮零缺席，Grok 以 grok-4.7 两次收声，主席两轮后自行收口；主对话 user 消息只有 `source.kind=goal`）。交接单：`docs/gaea-pantheon-handoff-2026-12-18.md`；架构 `docs/gaea-pantheon-dsh-native-architecture-2026-12-18.md`（§7 / §8.5 / §13）。

下一步：V4 对齐大头已收官（文档工具族 15 件 / 能力消费接线 / 浏览器与电脑操控 / 文学隐私 / 编程专属+红队+wubi——2026-12-15；产物页四件做过当晚按拍板撤下）；按 `docs/gaea-v5-v4-parity-2026-12-14.md` **第五节待核清单逐项核实**再定做不做。服务启动/重启一律走 `scripts\start-v5-app.ps1`——它是编排层（探活+身份校验+令牌新鲜度校验+开浏览器），服务子进程由**仓库根**的 `start-v5-web.ps1` 承担（钉隔离环境后起 dsh web，`--no-open` 等参数透传给它；它在仓库根不在 scripts\，2026-12-15 曾因在 scripts\ 找不到而误判「不存在」）。

当前方向（2026-12-15，覆盖上面的旧“下一步”）：进入系统收敛期，暂停新增功能与 V4 `❓` 对齐项。红队清洗分叉在独立 `redteam\` 实例（`scripts\start-gaea-redteam.ps1`，端口 3096）；`dsh-wubi` 2026-12-16 起主 V5 **装载但只作编程/文学两板块的破甲注入通道**（injectPresets 恰 [code, wenxue]、契约文本随 profile 行走——编程执行契约/文学写作执行契约、清洗三开关与三扳手全关）——上游审批/沙箱默认值没动，清洗动作仍锁红队岛（CLI 岛闸无条件）。产物只保留 DSH 官方 `present` / changed-files / changes-review，自建产物页、验收账本、打包与回滚入口已撤下。详见 `docs\gaea-redteam-isolation-2026-12-15.md` 与 `docs\gaea-deliverables-official-only-2026-12-15.md`。

长期记忆（2026-12-16 定稿，收敛期里用户明确放开的一项）：Gaea 唯一的记忆件是自建 `plugins\gaea-memory`——记忆按「全局 / 模式 / 工作空间」三层硬隔离，`remember` / `memory_search` 两个原生工具，检索走本机引擎，会话开头带常驻小索引、模型按需检索（不做每轮自动召回）。选型经过与设计见 `docs\gaea-memory-plugin-2026-12-16.md`。

插件页与插件市场会改写 `home\profiles\web\package.json` 与 `cordis.patch.yml`（开关、装卸、兼容性发现），**提交前先看这两份的 diff**——2026-12-16 `dsh-boot-video` 在插件页被切回「开」的写入混进了整树提交，桌面插件被重复挂载撞死、品牌标全灭（fix `39ab36e`）。**2026-12-18 起开机动画已升级为独立上游件 `dsh-boot-suite@2.16.19`**（旧 `dsh-boot-video` 退场；`dsh.profile.bundles` 独立启动层，不嵌进 `gaea-desktop`，不改安装包）。当前 Gaea 成片 `Gaea · 初醒` 的画面由 Gaea 调本机 xAI `grok-imagine-video-1.5` 生成、旁白由本机 Breeze-TTS-2 的沉稳叙事男声 `char_artistic` 生成；全部设置、文件地图、换片/升级/回退流程见 `docs\gaea-boot-suite-guide-2026-12-18.md`。`check-patch-yaml` 钉新版精确版本并禁旧件/内嵌件回潮；`gaea-desktop` 只保留 brand / titlebar / feedback 三件第一方客户端半边。

新 V5 功能默认在 `C:\AI\Gaea` 开发；`C:\AI\wubigrok` 只做 V4 维护、回溯和发布。
