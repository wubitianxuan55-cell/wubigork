# Gaea V5.0.6 发布记录（2026-12-16）

基座不变：DSH `0.3.0-rc.2`。本线自 `V5.0.5` 开，三笔提交（feat `2e73652` + fix `2e9b956` + docs，完整提交号见
zip 档案注释与 `PACKAGE-INFO.md`）。这一版的主题是**系统收敛**：长期记忆定稿为自建件，同时把红队、产物面、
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
