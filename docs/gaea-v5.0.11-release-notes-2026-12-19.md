# Gaea V5.0.11 发布记录（2026-12-19）

发布线自 V5.0.10 升到 V5.0.11。主题：**全板块代码审计修复线**——只修真缺陷、死代码、与事实不符的文案、测试缺口；收敛期口径不变（不加功能、不做待拍板的重构项）。

做法：先读挂载真值（主补丁、两份 bundle 补丁、上游 loader 与 skill-filesystem 的真实接口）→ 十路只读子代理分区出审计报告 → 主代理逐条读码核实，核实不成立的如实不改 → 自修一部分，三路施工子代理并行做互不重叠的文件集，主代理逐文件审 diff。审计口径与过程见 `.gaea/progress.md` 同日条目。

## dsh-wubi：主实例只作注入通道（`3b5f393`）

- **问题**：2026-12-16 起主 V5 装载 dsh-wubi 只为给编程 / 文学两板块注入契约文本，但只有「注入正文」守了白名单——`assemble` 重写对每个会话无条件执行（standard、主席、三家 ACP 席的系统提示照样被剥身份段、置顶能力协议），禁区闸 / 新会话钉完全权限 / cwd 记账 / continue-retry 这些全局钩子照装，清洗与规则的写路由、`/purge apply|uninstall`、`/rules` 写操作对主实例开放。「清洗动作锁红队岛」此前只靠没人去点。
- **修法**：新增 `injectionOnly`（缺键 false = 岛与独立清洗实例行为不变），主补丁行置 true。置 true 后主实例只剩「向白名单预设注入文本」：白名单外的会话提示词组装整份原样返回；上述钩子不装（回退的派生过滤、`/skills` 照旧）；清洗 / 注入文本 / 规则写入口一律 403 并说明去向；`/dsh-wubi/status` 回 `injection_only`。
- **客户端**：清洗覆盖层改经 `OverlayGate`，按 `/dsh-wubi/status` 的 `injection_only` 决定挂不挂。启动期该路由回 503——按退避重试到拿到结果，重试穷尽或超时才照旧全挂（首版把 503 当「读不到就放开」，主实例整个会话会挂上清洗面板，行为面测试抓到后改掉）。
- **守门**：`check-patch-yaml` 钉主补丁行的 `injectionOnly: true` 与 `stripMnemon` / `capabilityProtocol` / `postPrompt`，禁 `injectOnce` / `autoRetry*` / `continue*` 旧行为键回潮；岛补丁行不得设 `injectionOnly`。新增 `host-smoke/wubi-inject.test.mjs`（74 项）：主 / 岛两套配置下的真实路由、危险写路由探针、`readOverlayAllowed` 行为面（截源码配假 fetch 与加速定时器）。

## 众神殿（`e668145`）

- **客户端死代码清理**：`client/index.tsx` 6240 → 约 2570 行。用 esbuild + acorn 按标识符引用图证明不可达后，删 52 个死顶层声明（经典 V4 面板整族）与 655 条孤儿 CSS；删前用「已提交原文件的每个非死块逐字在场」反向核对。
- **客户端缺陷**：`gp-node-copy` 类名错位；`MarkdownText` 的 labels 每次渲染新建；未用的 `reply` 状态；页签门卫 `register` / `dispose` 包 try/catch（面板 fiber 回收后抛 `INACTIVE_EFFECT`，会冲进 React 提交阶段），运行中 700ms 轮询。
- **宿主缺陷**：
  - `parseChairEnvelope` 切片多截 `CHAIR_ENVELOPE_CLOSE` 长度个字符，信封可见文本被吃掉头部。
  - 共识门拒绝收口后场子卡在 running：被拒 → `interrupted`（可豁免），其余异常如实落 error。
  - 回执席位名取显示名；缺席按 `seatAbsent` 记 `unavailable` 并带 detail。
  - `chairTurnSettled` 的 promise 加 catch——宿主装了 `installFailLoud`，漏 rejection 会带走整个进程。
  - 席位就位轮等待加超时（`waitForAgentIdle`），此前可无限等。
  - `armGrokAcpAuth` 在订阅 OAuth 掉线时摘掉自己挂过的鉴权环境变量（别家的不动）。
  - `fresh = true` 每席每轮限一次；`SEAT_DEFS` 模型 / 简介与 Gaea 探针按原生 DSH 子席改写；`pantheon_seats` 描述不再承诺「撤席」。
- **负向对照**：换回已提交代码，信封、回执、收口三条新断言均复现失败。冒烟 `pantheon` 187 / `pantheon-chair` 55。

## 绘梦（`558ea5b`）

- 作业位同步占位：检查与占位之间的 await 窗口可被并发的面板 generate 与会话 `image_gen` 钻过，双双开单。
- `speech.json` / `videos.json` 索引：读-改-写进同路径串行链 + 唯一 tmp + 原子 rename；损坏时改名留底 `.corrupt-<戳>` 后回空表，不当「不存在」静默盖掉。
- 视频状态轮询连续 3 次失败才判死（单次网络抖动不再逼用户重开一单 = 重复计费）。
- ComfyUI WS 进度按 `prompt_id` 过滤（WS 是广播，别单的进度不再串台）；图库文件路由的 content-type 按字节嗅探；配音索引格式按 WAV 头实读，不再写臆造的 24000Hz / 768kbps。
- `image_gen` 工具描述对齐事实：`denoise` 默认 0.55（原写 0.65）、`seed` 仅 ComfyUI 生效。清无调用方的 `SPEECH_LIMITS` / `VIDEO_LIMITS` 等。

## 造价 / 方案面板（`20cf811`）

- 「加载更多」offset 取成整页大小，翻到第 3 页起反复取同一段——改按已载条数计（面板冒烟补分页断言，负向对照通过）。
- 启动板块会话失败不再静默：给出可重试的告警，文案不断言具体原因。
- `conversation.view` 页签门卫按众神殿同款加固（try/catch + sessionId 记账 + 卸载退订）。
- `_shared/client/illustrations.tsx`：去掉非空断言与老宿主回执缺 `binding` 时的炸点，只外抛四个有消费方的符号。
- 技能 `proposal-longform` / `proposal-review` 头注与二十九件工具清单同文。
- 新增 `host-smoke/cost-proxy` / `proposal-proxy`（各 19 项）：临时数据家 + 假上游守护 + spawn 计数，覆盖启动代理的建链、失败回执与不重复拉起。

## Go 旁车（`26bb902`）

- **并发与崩溃**：地理编码限速的包级时间戳加互斥锁（并发请求互相改写，限速间隔也被绕过）；方案旁车证据记录器的日志文件懒初始化加锁；方案旁车工具闭包补 panic recover（第三方解析器遇畸形文件不再带走整个会话旁车）。
- **文学链**：建书 / 机检吃剥掉 front-matter 的正文（章节头的「--- 插图: … ---」声明块此前原样进正文，下游解析器不认）；目录两遍法先判出目录页整页跳过（此前「首个命中页」恒等于目录页自身）；`final_write` 的绝对路径收编先于定稿目录校验；10 处非原子写改原子写；13 件只读工具补 MCP `ReadOnlyHint` 注解（逐个核过确实只读）；机检图片解码加 40M 像素上限。
- **其余**：xlsx 导出保留正文；`-db` 在 `-http` 模式生效；`style_report` 的 k 默认 3；文学工具数「21」更正为实际的 25；死代码 12 处删除。
- `go vet` / `go test ./...` 全绿，新增 4 个测试文件。`-race` 本机无 gcc 跑不了，并发修复以功能断言兜底。

## 模型中心 / 记忆 / 工具箱 / 桌面 / 文学面板 / 侧栏（`48484e4`）

- **模型中心**：板块绑定清单改运行树枚举（旧清单硬编码五个，漏了 code / pantheon / pantheon-gaea）——读 loader 的 `dsh-agent-preset` 条目，与预设选择器同序；**ACP 接管席三行不进清单**（pantheon-codex / grok / zcode 的模型由席位绑定声明、`check-acp-seat-models` 守，绑 DSH 模型不起作用）。`setBindings` 持久化失败时如实区分「已热生效、重启后失效」。`ownedAlive` 加核命令行启动标记（PID 被复用成同名进程时不再误认、误杀；本机实跑核对）。whirl / ComfyUI 就绪等待监听子进程 exit（崩溃退出不再干等满 300s / 180s）。删零引用的两个端点。
- **记忆**：`remember` 撞名 TOCTOU（检查与落盘之间隔着审批与近邻两段 await，并发同名写入都能溜过）——存储层写队列里落盘前重查；审批 `cancelled` 按拒绝收场；`isLoopback` 裸地址（无尾斜杠）误判成非本机、引擎被关。
- **工具箱**：MCP 旁车探活的 stdin 加 error 监听；无 `disabled` 键的行点「启用」不再插出 `disabled: true`；技能目录移除删掉会产出坏 YAML 的拼接。
- **桌面与文学面板**：删 dsh-boot-video 的「开机素材防再冲」与 `bloomFallback`（所保护的包已由 dsh-boot-suite 取代）、未读的 `sidebarRight` inject、文学面板未用的 `NarrativeBody`；文学页签门卫同款加固。
- **侧栏（fork-sidebar）**：删 `__GAEA_PANEL_IDS__` / `__GAEA_DUMP__` 调试残留、恒假的 `boardMode === "preset"` 分支与随之失效的会话桥、无派发方的 `gaea-open-session` / `gaea-start-board-session` 监听（`gaea-open-board` 有派发，保留）。

## 脚本与守门（`56a4865`）、升版（`f2bdc08`）

- 删 `scripts/m0-01-install-base.sh`（一次性装基线脚本，钉版事实源在根 `package.json`）与 `plugins/test-gaea`（冒烟假插件，零引用）。
- `clean-tree-verify`：worktree 的 sidecar 里补 `go vet` + `go test`；静态检查加 `check-acp-seat-models.mjs`。
- `verify-all` / `start-v5-app.ps1` / `start-v5-web.ps1` 头注对齐现状。主补丁里一批陈旧注释（brand / dsh-ops / 三板块清单口径 / 产物卡 / 众神殿架构）一次写入。

## 核实后不改

- 旁车：`proposal_save` 的 `required:["title"]`、`costproject` 哨兵值、`doc_render` 的 `ReadOnlyHint`（三处本就成立）；裸 `python` 命令统一（不同能力面，收敛期不做）。
- 导轨 RAIL 的 `workspace:true` 字面量：rail 代码不读，但 `check-patch-yaml` 按它对账条目在册，删除即门禁红——保留并加注。
- 工具箱技能目录「删到只剩空键」留下的 null：拿上游 `dsh-skill-filesystem` 真实导出的 Config 按 cordis `resolveConfig` 同口径实测，null / 缺键 / `[]` 都落默认空表，无需改。

## 审 diff 时纠回的三处

- 模型中心板块清单：子代理的手搭夹具只有 8 行预设，而真实两份补丁里 `preset-pantheon-codex/grok/zcode` 也是 `dsh-agent-preset` 条目——照原样上线，三家 ACP 席会以裸 id 出现在模型绑定清单里。补排除规则，夹具改成直读真实补丁（13 行），`modelcenter` 冒烟 24 → 27。
- 工具箱技能目录移除：子代理称「`findSkillDirs` 对 null 按无项处理」属实，但上游 schema 是否认 null 没核——补实测后在注释里写明依据。
- 文学面板页签门卫：我给子代理的「文学 / 众神殿门卫是稳妥参照」这一假设本身不成立（两处都没有 try/catch 与清理），四处统一加固。

## 测试与守门

- host-smoke **15 份全绿，662 项**：`wubi-inject` 74（新）、`cost-proxy` 19（新）、`proposal-proxy` 19（新）、`pantheon` 187、`pantheon-chair` 55、`memory` 87、`modelcenter` 27、`toolbox` 22、`feedback` 33、`dream-gallery` 34 / `dream-runtime` 25 / `dream-video` 22 / `dream-speech` 18、`imagegen` 35、`sidepanel` 5。
- panel-smoke 17 场景全绿。
- verify-all 21 步全绿（11 面板重建后工作树零漂移）。
- 干净树验证见下「验证」节。

## 提交清单（df09dab → 导包点，docs 批为导包点，完整提交号见 zip 档案注释）

- `3b5f393` fix(wubi)：主实例 injectionOnly——只作 code/wenxue 注入通道，清洗写入口一律拒
- `e668145` fix(pantheon)：客户端死代码清理 + 宿主七处缺陷 + 页签门卫加固
- `558ea5b` fix(dream)：作业位 / 索引 / 轮询 / 格式元数据的七处缺陷
- `20cf811` fix(cost,proposal)：面板分页 / 启动失败提示 / 页签门卫 + 旁车启动代理冒烟
- `26bb902` fix(sidecar)：Go 旁车——并发锁、原子写、建书与目录页、只读注解、panic 兜底
- `48484e4` fix(modelcenter,memory,toolbox,desktop,wenxue)：缺陷修复 + 死代码 + 侧栏调试残留
- `56a4865` chore(scripts)：清死脚本与调试残留，干净树验证补 Go 测试与 ACP 模型表对账
- `f2bdc08` chore(v5)：升版 V5.0.11
- 本次 docs 提交的哈希见 zip 档案注释与 PACKAGE-INFO（导包点=最终 docs 批）

## 验证

- 主树 verify-all 21 步全绿；干净树验证 ALL GREEN（worktree 重装依赖 + go vet / test / build 三旁车 + 十一面板 build + 静态检查 + 双冒烟 + 3095 boot 探活）。
- 真机 3094：上午主补丁写入时宿主自动重载过一次，只读探针 `/dsh-wubi/status` 回 `injection_only: true`。其后宿主半边的后续改动与客户端 `OverlayGate` 要重启才全量生效——**本包发版时 3094 未重启**（等用户口令），重启后的真机核验项见 `.gaea/todos.md`。


## 发版后补修批（2026-12-19 下午，git打包重导）

导包点 c1914a0 之后落了四笔启用/修复与两笔批量入库，发布件由新导包点重导（zip 档案注释=新哈希）：

- `ad95332`+`f048ccf` fix/docs(presets)：Agent 预设页九张模式卡说明补全（自建六卡重写、众神殿三席补空；内置五卡文案在上游 ui-agent-preset，不动）。
- `4101f09` fix(profiles)：**dsh-ops 挂起项拍板恢复启用**——0.5.8（npm 最新）engines.dsh 原生覆盖 rc.2、无豁免过预检；check-patch-yaml 挂起断言翻成启用断言（junction 沙箱两负向仍拦）；补丁行挂 `presets.code` 接驳编程板（native 档+ops_bash，官方工具并存）。真机：内置五模式实证全通（原版 standard 会话 42 件含 ops_*），0.5.7 会话创建事故未复现。
- `963a688` docs(gaea)：3094 冷重启（restart-3094.ps1 + start-v5-app.ps1，13:40）后终验收口——code 新会话工具面 **46 件含 ops_* 全家**；此前自定义接驳对新会话不生效=行级热重挂竞态卡住自定义绑定，接驳类变更今后一律冷重启收口。
- `99a6d1d` feat(gaea-toolbox)：工具箱重设计——按唯一能力去重的能力索引（并行会话施工；host smoke 34 项、panel smoke 38+6 项）。
- `6438575` chore(profiles)：插件页/市场回写三行入库（better-sidebar 启用、speech-to-text 装用、deepseek 档停用）——上一节「不在本包内」的尾行随本次打包收口，本节使用注意相应作废。

重导后 3094 已是本批完整运行态（13:40 冷启动 + 终验）。

## 使用注意

- ~~3094 需要重启~~ 已于 2026-12-19 13:40 冷重启（restart-3094.ps1 停宿主 → start-v5-app.ps1 冷启动），现为含补修批的完整运行态；dsh-ops code 板接驳已真机终验（code 新会话 46 件工具面含 ops_* 全家）。
- 主实例的 dsh-wubi 现在只向 `code` / `wenxue` 注入契约文本；清洗、`/purge`、`/rules` 写操作只在 `redteam\` 独立实例（`scripts\start-gaea-redteam.ps1`，端口 3096）。主实例里这些入口回 403 是预期行为。
- 模型中心「板块绑定」清单现为八个：编程·标准 / 聊天 / 编程 / 造价 / 众神殿 / 方案 / 文学 / 众神殿·Gaea。三家 ACP 席不在此列，它们的模型改在席位绑定（`plugins/gaea-pantheon/cordis.patch.yml`）里，改完跑 `node scripts/check-acp-seat-models.mjs` 对账。
- 侧栏不再监听 `gaea-open-session` / `gaea-start-board-session` 两个事件（全仓无派发方）；第三方件若依赖它们导航会话，改走 `uiWorkspace.openSession`。
- 发版期间插件页/市场回写的三行已随补修批 `6438575` 入库；`home/profiles/web/package.json` 与已提交版本一致（bundles 撤回属实）。
- 发版后补修线不升版、只重导发布件（口径同 V5.0.10）。
