# Gaea V5.0.8 发布记录（2026-12-17）

发布线自 V5.0.7 升到 V5.0.8。主题：**众神殿板块（异构四席圆桌议事台）+ 造价 025A 实测建议批 + 记忆写入门完全权限问答卡兜底 + 启动器日志按次命名**。

## 众神殿板块（新板块）

- **定位**：本机异构四席圆桌议事台（四席=codex(DeepSeek) / gaea(DeepSeek) / grok(Grok Build) / zcode(GLM)），人类主持、结构化纪要；语义层蒸馏自 V4 internal/pantheon（协议行 / 分歧台账 / 停机判据 / Verdict）
- **结构**：`plugins/gaea-pantheon` 单插件双激活（根级面板 RPC `/api/gaea-pantheon` + 预设 face:tool 工具面 `pantheon_*` 九件）；主持预设 `preset-pantheon` + 叶子预设 `preset-pantheon-gaea`（gaea 席子代理）；导轨第 10 条（panel 型板块）；档案=`home/storages/gaea-pantheon` 一场一目录纯文件（session.json + results/*.md）
- **能力**：三议事路径（圆桌接力 / 独立开场 / 互盲驳论——同轮可见性按路径）、三形态（圆桌会诊 / 定向质询 / 红队评审）、席位名单勾选、墙钟预算（≥90% 收口）、轮间决策门（moderation 落档即 paused，面板放行 + note gate）、席位 NEEDS INPUT 停车（壳层 ask-user 答题恢复）、用户点名提问、续议承接（父场 Verdict + open 台账注入简报）、导出 Markdown/JSON、签注 SHA256 绑定
- **席位通道现状**：codex ✅（config.toml 已接 DeepSeek）；gaea ✅（叶子预设子代理）；grok ⏳（Grok Build 引擎需 Electron 宿主，已留 xAI API 回落口 `GAEA_PANTHEON_GROK_API/KEY`）；zcode ⏳（上游 CLI 无头模式缺模型选择通道，适配器就位等上游）
- **真机验证**：三场端到端全过——首场缺席收口判据、三轮全流程（缓存逐轮命中 / 分歧台账 resolved 生命周期 / verdict / results md）、定向质询+圆桌接力+每轮停车场全链

## 造价 025A 实测建议批

- **旁车新口**：`cost_library action=quota_dump` 按专业一次导出全部定额+含量行 JSON 落盘（只读，替 025A 一轮 40+ 次的逐条轮询）；`measure` 支持 measures 数组批量（一次确认）；同码多档演练点名；`compare_bills` 基线可直给另一份三级树测算簿；recalc 占用预检与超时口径
- **人格/技能口径**：对齐口径升格为**真源五句**（范围 / 清单来源 / 定额标准 / 价格口径 / 数据源基准——请用户点名文件）；**库内数据被用户否定时切换锚定**（组价含量锚用户点名的工作簿，造价库降级为资源价参考，口径写入封面编制说明）；同码多档警示；注记 V5 化
- **文本同步**：四份 SKILL（cost-estimate / cost-estimation-playbook / soil-remediation-costing / cad-takeoff）、测算样表《使用说明书》、sidecar README、cordis.patch.yml 造价 persona（含记忆门新口径）

## 记忆写入门：完全权限会话不再拒写

- **问题**：remember 确认卡走宿主审批 seam，而 never（完全权限）会话宿主对审批恒拒答——插件只能拒绝写入，完全权限会话里 remember 成死路
- **修法**：审批 seam 到不了人时（never 策略 / 无审批服务 / 没人应答 / 抛错）回落 **`ctx.userQuestions` 问答确认卡**（`ask_user_question` 同一条通路，不受审批策略管；「确认 / 拒绝」选项，「其他」自答把用户答复带回给模型）；子代理发起的写入把卡挂到 live 根代理（userQuestions 拒收子代理）
- **红线不破**：两条通路都不通才拒绝写入——「未经确认不写」维持；`unattendedWrites=true` 免确认语义不变
- **验证**：host 冒烟 83 项（问答卡确认 / 拒绝 / 自答、子代理挂根、无通道拒、审批没人应答回落、unattended 七态）；3094 真机 `status.gate` 探针确认新代码加载

## 启动器：孤儿守护锁启动日志根因修复

- **现象**：`start-v5-app.ps1` 停宿主后拉起 4 轮秒败（「did not come up within budget」，重定向文件 mtime 纹丝不动）——2026-12-16 晚已发生 3 次、当时根因未明，2026-12-17 复发后钉死
- **根因**：旧代宿主的面板守护经继承链持有当年重定向到 `v5-app-launch.log` 的 stdout 句柄（拒绝写入者共享模式）；宿主换代无人清扫时守护成**隔代孤儿**（父进程已死，逃过重启清扫的「被停宿主子进程」过滤器），句柄跟它长期存活——之后每次启动 `cmd > log` 第一步打开日志即共享冲突、退出码 1，命令行根本没执行
- **修复（结构性杜绝）**：①启动器日志改按次命名 `v5-app-launch-<yyyyMMdd-HHmmss>.log(.err)`，保留最近 8 份——任何继承句柄永远锁不到下一次启动的日志；②重启清扫网（work\mem-eval\restart-3094.ps1）补「父进程已死的隔代守护」一类

## 提交清单（7be984b → e0516d4）

- `3bf4ba4` feat(pantheon)：众神殿板块——异构四席圆桌议事台（单插件承载）
- `5d9984d` feat(profile+pantheon)：众神殿两预设行 + 钉条守卫
- `65b6c4c` fix(pantheon)：对齐批真机修复——六件套
- `510a295` chore(pantheon)：导轨产物重建（众神殿 rail 项）+ profile lock（gaea-pantheon link）
- `c074458` feat(pantheon)：zcode 席种子会话解锁通道
- `62d84b8` feat(cost)：造价 025A 实测建议批——旁车新口九件与人格/技能口径同步
- `fb37e73` fix(memory)：完全权限会话不再拒写——确认卡回落问答通路
- `aa9a84d` fix(launcher)：启动日志按次命名——隔代孤儿守护的继承句柄锁不死新启动
- `e0516d4` chore(v5)：升版 V5.0.8——发布线两处+绘梦版本字样重建
- `be1dc01` fix(verify)：干净树面板清单补 gaea-pantheon（十个→十一个；2026-12-16 加神殿时漏了 clean-tree 自己的硬编码清单——打包记忆警告的「漏了不报错」缝，本轮干净树验证的 build 数字抓到）
- 本次 docs 提交的哈希见 zip 档案注释与 PACKAGE-INFO（导包点=最终 docs 批）

## 验证

- verify-all 全链全绿（11 面板重建 + 旁车 go test/vet/build + 四项静态检查 + 双冒烟，20 步 60s）
- 干净树验证 ALL GREEN 10/10（worktree 重装依赖 + go build 三旁车 + 十一个面板 build + 静态检查 + 双冒烟 + 3095 boot 探活）
- 记忆件：host 冒烟 83 项、面板冒烟 41 项 + 库打不开变体 4 项
- 真机 3094：众神殿三场端到端；记忆 `status.gate` 探针（2026-12-17 11:27 宿主，PID 13948）
- 启动器：清孤儿守护（先核父进程已死）后一次拉起成功，per-boot 日志对落盘

## 发版后补修（2026-12-17 晚）：造价 025 四标段修订轮建议批

全天 025 地块四标段工程量重算修订测算（20 轮修改、≥8 轮返工）复盘文档五维 21 项，逐条对照现状审计后文本批落地（`d5f52d9` fix(cost)）：

- **cost-estimate 新增「多轮修订与对照表」节**：对照基准启动钉死（中途切换=重大变更交用户拍板）、测算簿唯一事实源（派生面数字一律从簿现算）、对照表文字列禁手写（从簿对照列同步、坏了推翻重生成）、汇总文字禁手写数字、联动脚本每轮从簿现读、≥3 处关联修改禁逐个修补、关键数字变更标注 X→Y、README 启动即建、过程版归档、修订轮交付终检七项
- **脚本三红线**：openpyxl load→save 后必须立即 xlsx_recalc；insert_rows 禁正则修公式行号（照健康组模板重建）；delete_rows 不平移合并格（先 unmerge 再删后重建）
- **persona 两处**（对照基准句 + 修订轮纪律条）；**说明书四条铁律扩五条**（删行条并入合并格红线、新增保存后必须重算）
- **工具层六项审计不立项记档**：写入后自动 recalc 与 recalc 占用预检 025A 批（62d84b8）已落；合并格平移 xlsx_apply 路 excelize adjustMergeCells 已有（事故全在 openpyxl 脚本路）；对照表整页生成工具 / 写入排队 / data_only 时戳 / 已验证标记不做
- **生效**：当晚重启窗口（restart-3094 停宿主全清 → build.mjs 换 exe → 编排层起服务）；exe 内嵌新说明书 grep 核验、boot 日志 preset 行正常。工具层与记档细则见 `.gaea/progress.md` 同日条目
