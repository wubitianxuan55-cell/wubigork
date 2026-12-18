# 众神殿前端重做与立题卷配置记录（2026-12-18）

实现提交：`ada7af63c7b6e8558aa35697d9704f5e8ad2373a`

本次以 V4 众神殿为参照，重做 V5 的档案栏、议事主厅、圆桌纪要、席位抽屉和立题卷，并补齐工作空间、主席与发言顺序配置。改变集中在 `plugins/gaea-pantheon` 及其测试；不改变 `present`、changed-files、changes-review 等 DSH 官方产物边界。

## 信息架构与视觉

- **双区壳**：280px 档案栏 + 主厅。档案栏包含品牌、开议题、席位数、状态筛选、搜索、场次列表和四席探针。
- **欢迎页**：首屏只保留立题主行动、四席在位预览和三步议事流程；空态、加载骨架和错误态都有就地说明。
- **场次页**：编辑式标题、议题卷、统计事实、议程进度、五页签；圆桌直播 / 席位 / 台账与回执 / 纪要保留全部既有 RPC 能力。
- **系统配色**：客户端源码不再含任何十六进制或 rgb/rgba 色值。品牌、文字、边框、表面、状态色、席位身份色全部映射到 DSH 语义令牌；切换系统主题时同步变化。
- **响应式**：390 / 768 / 1092 宽度实测无横向溢出；1092 保留侧栏，窄屏档案栏收为顶区，拓扑自动回落为线性节点卡。

## 折叠与命中区

- 档案栏可折叠为 72px 图标轨，折叠状态记入 `localStorage['gaea.pantheon.rail-collapsed.v1']`；折叠态保留开议题、历史场次快捷和四席状态圆牌。
- 圆桌直播按轮分组，默认仅展开最新一轮；历史轮可独立展开和收起。
- 长完成发言默认显示两行预览，提供「展开全文 / 收起」；流式发言始终展开。
- 席位抽屉轨迹按轮折叠，仅最新轮默认展开。
- 席位墙整张卡片是单一交互目标，正文、指标、空白均可打开抽屉；支持 Enter / Space，不再要求精准点标题或箭头。
- 席位抽屉使用 `createPortal(..., document.body)` 的视口级浮层，修复主区滚动导致抽屉头部跑出屏幕的问题。

## 立题卷重排

- **顶部**：全宽工作空间栏，列出 `uiWorkspace` 中真实工作区，众神殿已赋牌项优先。
- **主体两张等高主面板**：
  - 左卷直接展开核心议题、背景与约束、成功标准、材料、停车与收口；补充议题简报不再折叠。
  - 右卷承载参会席位、主席、发言顺序、议事形态 / 路径、轮数、墙钟预算。
- 议题使用多行文本框；操作栏位于双面板之后的正常文档流，保留配置摘要、取消、建档并开场（12-18 晚改版：按钮由「建档并唤主席」更名——同日拍板后端自驱编排后不再有主席会话，建档即开跑，详见 .gaea/progress.md 当日节）。
- 工作空间选择会传入 `start` payload，并用于 `createNamed` 创建 `preset-pantheon` 会话；续跑、放行、续议沿用原工作空间。
- 主席只能从本场已选参会席中选择，默认 Codex（未选时取首位）。
- 发言顺序可上移 / 下移；宿主对名册去重但保留用户顺序，并将顺序写入场次档案和席位提示词。

## 宿主语义

- `start` 新增 `chairman`、`workspaceId`、`workspaceTitle` 入档。
- CLI 席担任主席时，`pantheon_seat_run(phase=moderation, seat=config.chairman)` 由该席引擎执行轮间汇总并以 `chairman` 贡献落档；非所选主席会被拒绝代写。
- Gaea 担任主席时，通过 `pantheon_brief(role=chair, phase=moderation)` 生成主席提示词，子代理产出后由 `pantheon_record(seat=chairman, phase=moderation)` 落档；brief 轮次标记防止旧路径绕过。
- 主持预设文案改为「主持运行时」，不再冒充参会主席；旧场次无 `config.chairman` 时保持兼容。
- 发言顺序和主席写入席位简报；`brief.js` 增 `assembleChairPrompt`。

## 验证

- `node scripts/verify-all.mjs`：20 步全绿（59s）。
- 面板冒烟：主场景 58 项、live 10 项、error 4 项全绿。
- 宿主冒烟：85 项全绿，覆盖名册顺序、主席与工作空间入档、主席真实汇总落档及非主席拒绝代写。
- `check-patch-yaml.mjs` 通过；客户端硬编码色值扫描为 0。

## 变更文件

- `plugins/gaea-pantheon/client/index.tsx`
- `plugins/gaea-pantheon/lib/client.js`
- `plugins/gaea-pantheon/lib/index.js`
- `plugins/gaea-pantheon/lib/pantheon/brief.js`
- `plugins/gaea-pantheon/lib/pantheon/store.js`
- `home/profiles/web/cordis.patch.yml`
- `scripts/check-patch-yaml.mjs`
- `scripts/host-smoke/pantheon.test.mjs`
- `scripts/panel-smoke/pantheon.mjs`
- `scripts/panel-smoke/run.mjs`
- `.gaea/progress.md`

## 生效与打包

- 前端 bundle 已重建，刷新页面可加载新界面。
- 主持预设文案在 `home/profiles/web/cordis.patch.yml`，重启 3094 后的新会话完整采用「主持运行时 + 所选主席」流程。
- 源码包由最终 docs 提交通过 `git archive` 导出至 `releases/V5.0.8/20261218-pantheon/`；包内说明见同目录 `PACKAGE-INFO.md` 与 `SHA256SUMS`。
- 未纳入本次提交的用户工作树文件：`home/cordis.patch.yml` 的模型绑定改动、`.gaea/renders/`。
