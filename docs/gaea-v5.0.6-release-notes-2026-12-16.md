# Gaea V5.0.6 发布记录（2026-12-16）

基座不变：DSH `0.3.0-rc.2`。本线自 `V5.0.5` 开：feat `2e73652` + fix `2e9b956` + docs `de8f974`（首包），
随后补修 fix `39ab36e`（品牌标丢失，见第 7 项）与本记录所在的 docs 批（完整提交号见 zip 档案注释与
`PACKAGE-INFO.md`）。这一版的主题是**系统收敛**：长期记忆定稿为自建件，同时把红队、产物面、
管理面三处收口，并落地系统审计整改。

## 相对 V5.0.5 包的新增与变更

1. **长期记忆定稿：自建 `plugins\gaea-memory`**（Gaea 唯一的记忆件）。记忆按「全局 / 模式 / 工作空间」
   三层**硬隔离**——一条记忆一个 Markdown 文件、目录即归属；会话只看得到全局 + 本模式级 + 本模式本工作
   空间。原生工具 `remember`（存 / 删，恒过宿主审批卡；完全权限会话默认拒写）与 `memory_search`
   （字面 bm25 + 本机 bge-m3 向量 → RRF → 本机 bge-reranker-v2-m3 精排）。会话开头带常驻小索引
   （固化正文 + 三层索引行，挂运行期上下文快照），模型按需检索，不做每轮自动召回。一级导轨新增
   「记忆库」面板（念卡 / 笔记卡 / 便签 + 会话视角预览）。设计与选型经过见
   `gaea-memory-plugin-2026-12-16.md`。
2. **撤下星云两件套**（`dsh-nebula-memory` + `nebula-memory-mcp`）与试装一天的 `dsh-prime-memory`：
   profile 依赖 / bundles / 两枚 pnpm patch / 兼容豁免全部清掉，`compatibility.json` 回到空表；右栏不再有
   「记忆星云」页签。五个业务人格各带一条三层记忆纪律。
3. **红队宿主隔离**：主 V5 不再加载 `dsh-wubi`，也不允许宿主清洗，恢复上游审批 / 沙箱默认值；红队改走
   `redteam\` 独立实例（`scripts\setup-gaea-redteam.mjs` + `scripts\start-gaea-redteam.ps1`，端口 3096，
   island marker + 双重拒洗守门）。见 `gaea-redteam-isolation-2026-12-15.md`。
4. **产物只保留 DSH 官方交付面**（`present` / changed-files / changes-review）：自建产物页、验收账本、
   打包与回滚入口、七条 `/api/gaea-sidepanel/artifacts*` 路由全部撤下。见
   `gaea-deliverables-official-only-2026-12-15.md`。
5. **预设级 MCP / 技能单管理面**：社区 `@max-null/dsh-skill-mcp-center` 移除，`gaea-toolbox` 是唯一入口
   （YAML AST 节点定位 + 源码 range 最小修改 + 官方写者锁）。
6. **系统审计整改**：摘掉 M0 测试预设与根级死行、模型可见的矛盾文案；工具箱 / 模型中心写链加官方写者锁；
   承重配置 `home\cordis.patch.yml`（板块模型绑定的 home 覆盖块）入库；新增 `scripts\verify-all.mjs`
   （验工作树全链）与自建包登记一致性守门；四个一次性脚本删除；`create_docx.py` 缺 python-docx 时改为
   报错而不是静默联网 pip。
7. **品牌标丢失补修**（发版后当晚，fix `39ab36e`）：首包（`de8f974` 导出）带着一处坏配置——2026-12-15
   23:02 插件页把市场件 `dsh-boot-video` 切回「开」，市场把它加回了 `dsh.profile.bundles` 并在补丁尾部
   强写启用行，这行写入随整树提交进了包。该包自 2026-12-13 起已并入 `gaea-desktop`（客户端工厂体内嵌、
   宿主面由桌面插件动态激活），独立再挂一份会让桌面插件初始化抛重复注册——导轨顶的品牌标 / 标题
   后缀 / Gaea 首页 / 反馈页签全灭。修复：profile 退回「只作依赖」；桌面插件客户端给内嵌件的 `apply`
   单独兜错（撞上就让位并收掉自己的覆盖层）；`check-patch-yaml` 守「不得作独立启动层」；面板冒烟加
   回归变体 `boot-video-dup`，并补两处台子缺口（`apply` 顶层抛错被吞成静默通过、假 `inject` 不排空
   生成器）。3094 真机重启后六项全回。

## 使用注意

- **记忆是空库起步**：只有一条迁入的「长篇小说分章并行重写 SOP」（文学模式级，来路「导入」，面板可改可删）。
  模型要存记忆会弹确认卡；想让某条纪律每场会话都带，在「记忆库」里点「固化」。
- **检索依赖本机引擎**：在模型中心把「向量 / 精排」能力绑到本机引擎（现绑 herdsman 的 bge-m3 与
  bge-reranker-v2-m3）。没绑或引擎没起时自动退化为纯字面检索，不报错；绑定不是本机地址时两路都关
  （记忆正文不出这台机器）。
- **记忆块不会出现在 `complete` 人格的 section 里**：它挂的是运行期上下文快照（上游 time-context /
  skill-catalog 同一条路）。改业务人格时不要把记忆纪律写成依赖某个 system prompt 段落。
- **线上探测别用 Git Bash 的 `curl -d` 带中文**：命令行中文会按系统代码页转码，到宿主是乱码；把查询写进
  脚本文件再发。诊断端点 `POST /api/gaea-memory {"endpoint":"explain","payload":{"query":"…"}}`。
- **红队**：主 V5 已不带清洗；要用红队从 `scripts\start-gaea-redteam.ps1` 起独立实例（3096），首次由用户
  独立登录与配置授权环境。
- **产物**：只有 DSH 官方三面；工作区里的历史 `.gaea/work/artifacts` 文件不主动删除，新代码不再读写。
- **`dsh-ops`** 已被升到 0.5.8（原生覆盖 `0.3.0-rc.2`，宿主预检不再拦），补丁里仍是挂起——2026-12-14 的
  「新建会话失败」事故根因在 0.5.7，0.5.8 没有真机验证过，启不启用由用户定。
- **预设行 / 补丁行改动后必须重启 3094**；新加的包（gaea-memory）同样要重启才加载。
- **插件页里 `dsh-boot-video` 显示「已停用」是正常的，别打开**：它已并入 `gaea-desktop`，打开=重复挂载
  （客户端现已兜住、不再连坐品牌，但片头会出双份）。并入过的 brand / titlebar / feedback 三件同理，
  都不单独存在。插件页 / 插件市场动过开关之后，`home\profiles\web\package.json` 与 `cordis.patch.yml`
  会被改写——提交前先看这两份的 diff。
- **用首包（`de8f974` 导出的 zip）装机的要换成本次重导的包**：首包的 profile 带着上面那行坏配置，
  重启后导轨顶是官方鲸鱼、标题是 DeepSeek Harness。
