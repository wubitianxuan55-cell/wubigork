# Gaea V5.0.9 发布记录（2026-12-18）

发布线自 V5.0.8 升到 V5.0.9。主题：**众神殿完善七批——席位通道四席全通 + V4 语义层/编排语义层追齐 + 前端重做（档案栏 + 议事主厅）与立题卷配置**。

## 席位通道：四席全通

- **zcode 席双通道定稿**（`018aba6`）：种子会话（env `GAEA_PANTHEON_ZCODE_SEED_SESSION`）每轮 `--resume` 优先；无种子走 GLM 直连回落（Z.ai anthropic-messages，Key 自动复用桌面端 builtin:zai，env 可覆盖）；上游 CLI 0.18.4 standalone 注册表恒空是上游缺口（等官方不追）。同批修：NEEDS INPUT 停车被 runSeat 落档后无条件 `status='running'` 盖掉的真 bug（改 `status!=='waiting_input'`）+ API 席接 abort 信号
- **grok 席打通**（`c781bb2`）：官方 Grok Build CLI（桌面同款 agent harness）——`--prompt-file` + `--permission-mode plan` + `--no-subagents` + `--output-format json` 单对象 + `--resume` UUIDv7 跨轮续接；spike 的「引擎需 Electron 宿主+管道逆向」路线撤销
- **gaea 席位模式升级**（`95fff9d`，用户三段拍板）：叶子预设就地升「议事人设 + 全套工作工具」（fs/fs-search/pwsh/jobs/schedule/skills/goal/todo/document/web/compaction），只读硬禁令改「工具为核验与取证服务」；守卫钉死不挂清单（delegation/planning/tool-ask-user/宿主管理面/present）与 check-patch-yaml 禁挂断言在位

## 编排语义六批追齐 V4（通读 V4 internal/pantheon 全 22 文件后逐批落）

- **V4 语义层**（`16a53a8`）：真归档实装（sessions/<id>/archive/ 发言+材料全文落盘，「全文见文件」是真路径）；两段式历史分发（【你的独立上下文】+【其他参与者公开观点】，治 API 席失忆）；分层保真（同轮保尾 4800/上轮立场卡取头 800/更早索引）；TOOL_POLICY 三段（联网查证纪律/Windows pwsh UTF-8 纪律/自产产物不是证据）；裁决动议行+共识状态行；主席锚定判定（on-track/drift）与定向质询必答点名
- **多轮上下文三形态**（`2dee978`）：codex/grok 续接席走 delta（只发「自你上次发言以来的新增」）；zcode 直连席走 full（往轮逐字内联 36000 预算舍最旧）；首次/fresh/gaea 子代理走 gradient；opening 相不注入形态说明
- **V4 编排语义层**（`88c1273`）：分歧台账全生命周期（respond/revise 绑条目、提出者自撤、质疑目标校验+自指拒、同席同措辞=同一分歧只推 LastSeenIn、明确引用归因）；停机判据族（untilConsensus 进 config、stop 信号随工具回主席、verdict 共识门未达一致且未到上限拒绝+到上限放行标 Partial、DID 消费记账、落档 open→dissent）；翻转举证审计（no→yes 无引用=从众嫌疑留痕）；主席信封结构化（<pantheon-chair> 最后完整信封纪律、连续 2 轮 drift 宿主拉回、派工上限 8+回执 spoke≠完成）；可靠性（瞬时失败同轮自动重试≤1、引擎报错零正文丢续接 ID、宿主重启 running→interrupted+RPC resume、RPC complete 用户收口走同一共识门、用户插话自动开 blocking 条目）
- **端到端首跑**（`99c9af3`）：真机四席验证场实跑记录；钉死「主席取件正确入口=面板场次详情唤主席开场」（聊天板块新建+手动切预设会落错板块树）

## 前端完善批三连（后被整体重做吸收演进）

- **能力面接通**（`8848e6a`）：interrupted 补型+resume 续跑+complete 手动收口；stop 停机信号条+停滞警示；主席派工回执；台账完整审计字段（缺项标「未提供，下一轮需补齐」）；结构化 Verdict；点名提问（ask+targetSeat）；插话历史进时间线；Composer 多行+untilConsensus；列表筛选+搜索；席位探针 60s TTL 缓存（直播轮询不再每 1.5s spawnSync codex/grok --version）
- **拓扑图+席位抽屉**（`a5f3eea`）：中心共享讨论 hub+席位环布 SVG 贝塞尔拓扑；席位详情抽屉（观点/轨迹/上下文逐轮 token 账）
- **殿堂视觉**（`7d8b786`）：众神殿金+光晕网格底纹+席位圆牌——**随后按用户勘误演进为系统配色令牌化（见下），不再维护独立金色**

## 前端整体重做与立题卷配置（`ada7af6`，宿主协议与数据面零改动）

- **信息架构**：`gp-root` 双区壳——280px 档案栏（品牌/开议题/状态计数/搜索/筛选/场次列表/四席探针，可折叠为 72px 图标轨记 localStorage）+ 议事主厅（欢迎页立题+四席在位图、场次页头、五页签保持原功能面）；直播时间线按轮分组默认只展开最新轮；长发言两行预览+展开全文；席位卡整卡单一交互目标；席位抽屉改 `createPortal` 视口级浮层（治 `container-type:inline-size` 固定定位包含块坑）
- **系统配色**：用户勘误「不要硬编码颜色」后组件源码清零全部十六进制/rgb——品牌走 `--dsw-alias-brand-primary`，文字/边框/表面走 label-*/border-*/bg-layer-*，状态走 state-*；换主题整面板随动
- **立题卷配置（不做假控件）**：工作空间（uiWorkspace 快照可选、已赋牌优先标「众神殿」，payload 写 workspaceId/Title，续跑/放行/续议沿用）；主席（config.chairman 从参会席单选——CLI 席当选时 `pantheon_seat_run phase=moderation` 由该席引擎真出轮间小结、gaea 当选走 `pantheon_brief(role=chair)`→子代理→record，旧场次兼容）；发言顺序（可访问前后移，宿主 start 去重不重排，简报写入顺序+主席）
- **立题卷 UI**：议题 3 行多行框、背景/成功标准/材料直接展开；全宽工作空间栏+等高双主面板（左议题卷右议事配置）；底栏回正文流

## 测试与守门

- host-smoke：79→85 项（名册去重保序/chairman·workspace 入档/非主席拒代写/所选 CLI 主席真汇总/主席提示词等新增断言）
- panel-smoke：神殿主场景 58 项 + live 10 + error 4（工作空间/主席/排序/start payload/createNamed workspace 断言；Input/Checkbox/SegmentedTabs 场景级真元素 stub）
- verify-all 20 步全绿；clean-tree 干净树验证独立面板清单在位

## 提交清单（4e82a8a → bd7fb00，docs 批为导包点，完整提交号见 zip 档案注释）

- `018aba6` feat(pantheon)：zcode 席双通道定稿 + NEEDS INPUT 停车修复 + 冒烟补齐
- `c781bb2` feat(pantheon)：grok 席引擎通道打通（官方 Grok Build CLI）
- `95fff9d` feat(pantheon)：gaea 席位模式升级（议事人设+全套工作工具）
- `16a53a8` feat(pantheon)：V4 语义层追齐（真归档/两段式历史/工具纪律三段/锚定判定）
- `2dee978` feat(pantheon)：多轮上下文三形态（delta/full/gradient）
- `88c1273` feat(pantheon)：V4 编排语义层（台账生命周期/停机判据族/主席信封/中断恢复）
- `99c9af3` docs(pantheon)：端到端首跑中途记录与正确入口
- `8848e6a` / `a5f3eea` / `7d8b786` feat(pantheon)：前端完善三连（能力面接通/拓扑+抽屉/殿堂视觉）
- `ada7af6` feat(pantheon)：重做议事台与立题卷配置（档案栏+议事主厅/工作空间/主席/发言顺序）
- `bd7fb00` chore(v5)：升版 V5.0.9（六批+三连各自带 docs 入账提交，此处不逐列）
- 本次 docs 提交的哈希见 zip 档案注释与 PACKAGE-INFO（导包点=最终 docs 批）

## 验证

- verify-all 全链全绿（11 面板重建 + 旁车 go test/vet/build + 静态检查 + 双冒烟）
- 干净树验证 ALL GREEN（worktree 重装依赖 + go build 三旁车 + 十一面板 build + 静态检查 + 双冒烟 + 3095 boot 探活）
- 真机 3094：四席探针全绿（grok 1.0.112 CLI 登录点亮）；结构化 Verdict/台账审计/拓扑/席位抽屉截图核验
- 已知边界：席位级跳过/重试未做（宿主无 per-seat 端点）；图片附件/attestation 独立确认/协议对照 Evaluation/文件席位/Routine 仍列二期素材
