# Gaea V5 长期记忆定稿：自建 `gaea-memory`（V4 记忆中枢蓝本）· 2026-12-15 → 12-16

> 本文取代 `archive/gaea-v5-memory-2026-12-13.md`（星云两件套接入记录，仅作沿革存档；2026-12-25 第三次梳理移入 docs/archive/）。

## 用户指令（原话，按时间）

1. 2026-12-15：「星云记忆插件删除，本软件只保留一个社区记忆插件，具体哪一个你评估判断」。
2. 看过试装件后的硬要求：「记忆应该分全局-模式（板块）-工作空间进行层级记录和隔离」。
3. 「如果没有，我们就参考做我们自己的，dsh-memento 把检索改成我们的本地模型是不是可以」。
4. 「你可以参考 V4 版的记忆中枢，包括工具」。
5. 对「前缀冻结 + 每轮按输入做尾部召回」的注入设计：「……是否合理？我总感觉不好」。

## 结论

**自建 `plugins\gaea-memory`，是 Gaea 唯一的长期记忆件。** 一条记忆一个 Markdown 文件、目录即归属（V4 mnemo 同款），工具 `remember` / `memory_search` 原生注册在宿主平面，检索走本机引擎（模型中心绑定的 bge-m3 向量 + bge-reranker-v2-m3 精排）。社区件里没有一件满足「全局 / 模式 / 工作空间三层硬隔离」，改别件的代码不如照 V4 蓝本自建——这是收敛期里用户明确放开的一项。

## 选型经过

| 件 | 形态 | 结论 | 依据 |
|---|---|---|---|
| `dsh-nebula-memory` + `nebula-memory-mcp`（星云，2026-12-13 接入） | 社区两件套：面板+引擎、stdio 六工具 | **撤** | `engines.dsh` 不认 0.3.0（靠两枚 pnpm patch + 豁免硬撑）；子库是 namespace 软隔离，没有「模式」这一维；宿主四工具 namespace 盲。现有数据只有 5 条验证锚点，无迁移负担 |
| `dsh-prime-memory`（2026-12-15 试装一天） | 社区单件，sqlite-vec + jieba，原生过 rc.2 兼容门 | **撤** | 没有模式维度，面板平铺——用户当场指出「记忆没有按模式隔离吗？……记忆面板怎么平铺在一块」 |
| `dsh-memento` | 社区单件，设计最好（提案确认、协议一致性好） | **只当对照件** | 不改代码就接不上真本地模型（`buildVectorRetriever` 钉死 `fake-hash`，`live.retriever` 是内部件，导出面挡住 `lib/`）；条目是无结构纯文本，面板平铺 |
| `dsh-mneme` | 社区单件 | 不用 | 归属是自动盖章的 scope 软隔离 |
| Hindsight / OpenViking / MemSearch / Mebular | 薄壳 + 外部服务 | 不用 | 纯本地工作台不要外部服务依赖 |
| **自建 `gaea-memory`** | V4 mnemo 蓝本 | **采用** | 三层硬隔离、本地模型检索、V4 同款工具与确认制，全部可控 |

评估工具与各件元数据在 `work\mem-eval\`（不入库）。memento 上唯一没承接的功能是「压缩后自动生成记忆提案」——V4 的用户决定是只走确认制，不算缺口，日后真需要再加。

## 设计

### 归属与可见范围（硬隔离）

| 层 | 落盘目录 | 谁看得到 |
|---|---|---|
| 全局 | `_global\<名>.md` | 所有会话 |
| 模式级 | `<模式>\_mode\<名>.md` | 该模式（= agent 预设：chat / standard / code / cost / proposal / wenxue / redteam…）的全部工作空间 |
| 工作空间 | `<模式>\<工作区键>\<名>.md`（同目录 `_workspace.json` 记原路径与展示名） | 该模式下该工作空间的会话 |

- 会话可见范围 = 全局 ∪ 本模式的模式级 ∪ 本模式本工作空间；无预设的会话只看得到全局。**工作空间层挂在模式之下**：同一目录在文学会话里看不到造价会话存的工作空间记忆。
- 工作区键 = 路径小写、`/\:` 换 `-`（如 `c--books-日本之家`）。子代理沿 `parentSession` 上溯到根会话取归属。
- 条目键 `[层级, 模式, 工作区, 名]` 以 `/` 相连，如 `mode/cost//取费口径`、`workspace/wenxue/c--books-日本之家/章节字数`。
- 记忆根：`home\storages\gaea-memory\`（不入库）。`_history\` 留旧版本，`_index\index.db` 只存派生物（向量与使用痕迹；条目不进库，删掉即重算）。备份 = 拷走整个目录。

### 一条记忆

Markdown 文件 = 文件头（name / title / summary / type / pinned / tags / origin / session / created / updated / 失效与归档字段）+ 正文。类型四种：`user`（用户是谁与偏好）、`feedback`（工作方式，正文带 Why / How to apply）、`project`、`reference`。状态由字段推导：在用 / 固化 / 失效（带原因与取代者）/ 回收站（可恢复）。

### 注入：常驻小索引 + 模型按需检索

用户对「每轮自动召回」的直觉是对的，定案不做。每个会话开头拼一次、会话内不变：

- 内容 = 固化条目正文（预算 1200 字、单条 400 字）+ 三层索引行「标题 [MEM:名]：一句钩子」（预算 3200 字，三层均摊，层内按类型 → 使用次数 → 名称排）+ 用法行。按名排序、不带时间戳，前缀缓存稳定。
- **挂的是 `systemPrompt.context`（运行期上下文快照），不是 `systemPrompt.section`**：Gaea 业务人格是 `complete: true` 的整份系统提示，宿主拼装后只保留那一份 section、其余全丢；上下文快照不受影响（上游 time-context / skill-catalog 同一条路）。真机上先踩到——模型汇报「系统提示未附记忆索引」——才改过来。`required: true`，关掉可选运行期上下文时索引也在。
- 检索只在模型调 `memory_search` 时发生。没有引用卡片 UI，所以不要求模型写 `[MEM:]` 引用。

### 检索管线（`lib\search.js`）

字面臂（汉字二元组 bm25，V4 分词口径）+ 稠密臂（本机 bge-m3，余弦 ≥ 0.50 取前 10）→ RRF（k=60）→ 本机 bge-reranker-v2-m3 精排（送前 10，文档带日期与工作区前缀，600 字上限）→ 兜底（没有精排时字面臂命中要过覆盖率 0.3）。默认返回 5 条，带正文（600 字）与低权威声明。

- **精排略偏负不否决强相似**（`denseRescue: 0.60`）：精排分 < 0 但向量余弦 ≥ 0.60 的候选保留。真机实测「回答太长怎么办」对「回复要简洁」余弦 0.63、精排 −2.39——按 V4 的 `minRerank: 0` 会被丢掉，而按需检索漏掉比多给一条代价大。
- 引擎没起 / 超时 / 出错：对应能力返回空，只走字面臂，不报错不卡对话（查询向量 1.5s、精排 2.5s 超时）。
- **只走本机引擎**：绑定地址不是 127.0.0.1 / localhost / ::1 时两路都关，记忆正文不出这台机器。显式逃生口 `GAEA_MEMORY_EMBED_URL/_MODEL`、`GAEA_MEMORY_RERANK_URL/_MODEL`。
- 阈值是 V4 2026-11-29 的实弹校准值加本轮少量实测，样本量小；日后按真实命中情况复校。

### 写入：`remember` 恒过确认卡

- 工具路径：弹宿主原生审批卡（卡面写「写入记忆：名 · 摘要 · 类型 · 层级」，近邻提示一并上卡），用户放行才落盘。审批 seam 到不了人时——完全权限会话（审批策略 never，宿主对审批恒拒答）、没有审批服务、审批没人应答（unavailable）或审批本身抛错——**回落 `ctx.userQuestions` 弹问答确认卡**（`ask_user_question` 同一条通路，不受审批策略管；子代理发起时把卡挂到 live 根代理的根会话上，因为 userQuestions 拒收子代理；选项「确认 / 拒绝」，「其他」自答会把用户的话带回给模型）；两条通路都不通才拒绝写入。`config.unattendedWrites: true` 时 never 会话由插件自决放行（无人值守）——V4「未经确认不写」的红线始终不破。（2026-12-17 修订：原设计里 never 会话一律拒绝，实际把 remember 在完全权限会话里弄成了死路，当日改回落问答卡。）
- 默认层级：`user` 归模式级，其余归本工作空间；会话没有模式时归全局，没有工作区时归模式级。
- 沿用已有 `name` = 就地更新那一条（旧版本留底）；新条目撞上**可见范围内**的同名条目则拒绝并说明。存前查近邻（余弦 ≥ 0.85、同名 / 同标题）：工具路径提示在卡面与回执里，面板路径把「仍存为新条 / 改为编辑那条」交回用户。
- 落盘前脱敏（Bearer / sk- / GitHub / AIza / Slack / AKIA、`--runtime-key` / `--api-key` 命令行形式、`api_key|token|secret|password` 赋值 → `[REDACTED_SECRET]`）。
- `action: forget` 进回收站，可恢复；彻底删除只在回收站里、两步确认，连留底一起清，空目录随手收走。

### 面板「记忆库」（一级导轨）

管理面，不限会话可见范围。信息架构取 V4 记忆中枢三件：念卡（标题 + 一句钩子 + 来路，左侧层级色线，固化带图钉、失效虚线褪色、回收站整体淡下去）、笔记卡（正文当文章读，编辑 / 固化 / 标为失效 / 移动归属 / 回收站）、便签（第一行标题、第二句摘要、其余正文；类型 / 固化 / 落点）。底部「会话视角」可预览任意「模式 × 工作空间」的会话开头会带上的记忆块——核对隔离用。

2026-12-16 UI 重设计为「三栏档案阅读台」：左栏收拢馆藏计数、全部 / 已固化 / 已失效筛选与本地引擎状态；中栏用连续索引呈现三层目录或检索结果，打开条目不再把列表撑开；右栏专做阅读、编辑、便签与会话视角。正文仍存 Markdown，阅读台用不拼 HTML 的轻量 React 排版显示标题、粗体、列表、引用与代码块。保留全部既有 RPC 与操作口径，补了 `/` 聚焦检索、无结果 / 无筛选结果状态和中窄宽度下从右侧滑出的阅读抽屉；宽、中、手机三段均以 DSH 主题令牌适配亮暗主题。

### 五个人格的记忆纪律

chat / code / cost / proposal / wenxue 的 persona 各带一条：记忆分三层硬隔离、会话开头带索引；涉及用户偏好与既往决定先 `memory_search`；值得长期保留的事实用 `remember` 存（弹确认卡）；瞬时状态与当次任务的中间结论不算记忆。文学保留「不把短期剧情状态写进记忆」。

## 验证

- 宿主冒烟 `scripts\host-smoke\memory.test.mjs` **83 项**：三层归属与隔离矩阵、常驻块（含 `context.agent` 形态）、检索与 denseRescue、审批门（放行 / 拒绝 / 完全权限问答卡五态 + 无通道拒 + 审批没人应答回落 + unattendedWrites）、脱敏、撞名、近邻、回收站、移动归属、文件头往返、导入来路、空壳收走、只走本机引擎。面板冒烟 `scripts\panel-smoke\memory.mjs` **41 项 + 库打不开变体 4 项**。`check-patch-yaml.mjs` 反向守门：星云与 prime 不得以任何形态回到 patch、workspace 豁免清单、锁文件与各 persona。
- 2026-12-16 UI 重设计后，真机 3094 数据在 1440×1000、900×900、375×812 三档实拍走查，并对照 DSH 深 / 浅令牌检查；`memory.mjs` 41 项与错误变体 4 项保持全绿，`check-panel-bundles.mjs` 通过。
- 真机 3094（2026-12-15 夜 → 12-16 凌晨，四轮）：导轨「记忆库」可开；面板三层落点各存一条；造价会话里 `remember` 弹卡 → 放行 → 落 `cost\_mode\`；葫芦岛项目工作空间的新会话汇报三层块「全局 1 / 模式级·造价 1 / 本工作空间 1」；`memory_search` 三种问法全中；`preview` 接口按「模式 × 工作空间」七种组合核对隔离；聊天板块（无业务预设）只看得到全局条目。
- 真机抓到并修掉的两处（冒烟里看不出来）：常驻块被 complete 人格丢掉（section → context）；精排阈值吃掉强相似召回（denseRescue）。
- 一处**假警报（自己的）**：用 Git Bash 的 `curl -d` 带中文查询打 `/api/gaea-memory`，命令行中文被按系统代码页转码，到宿主已是乱码——`explain` 端点显示查询分词为空、同标题查询余弦只有 0.37，才定位到是探测手段的问题。此后线上探测一律把查询写在脚本文件里（UTF-8），不经 shell 参数。

## 旧数据处置

- 星云：`home\memory-nebula-data` 只有 5 条验证锚点，原样留着不入库。
- prime：`home\memory` 整目录归档到 `work\mem-eval\prime-data-2026-12-15\`（不入库），数据家里不再留。其中只有一条来自真实工作的沉淀——《日本之家》分章并行重写 SOP——按「导入」来路收进文学模式级（`wenxue\_mode\小说分章并行重写.md`，面板可改可删）；其余是测试锚点与机器自写的通用守则，不迁。
- 验证用的三条测试记忆已彻底删除，线上库目前只有上面那一条。

## 运维口径

- 模型中心把「向量 / 精排」能力绑到本机引擎即生效；没绑时面板状态条如实显示「模型中心未绑定向量能力」，检索退化为纯字面。
- 改 `plugins\gaea-memory\lib\*.js` 随补丁文件内容变化的热重载换新（先用只在新代码里才有的只读特征确认）；人格与预设行改动必须重启 3094。
- 诊断：`POST /api/gaea-memory {"endpoint":"explain","payload":{"query":"…"}}` 逐候选给出字面分、余弦、精排原始分与保留结果（查「为什么没命中」、调阈值用；面板暂无入口）；`status` 回包带 `gate.unattendedWrites`（写入门口径，也是新代码是否已加载的只读探针）。
- 探测要走 cookie：先用 `home\run\web-url.txt` 的令牌 URL 取 cookie，再带 cookie 请求；令牌不回显。

## 顺带核实

`dsh-ops` 被插件页 / 并行线从 0.5.7 升到了 0.5.8，`engines.dsh` 原生覆盖 `0.3.0-rc.2`，宿主兼容性预检不再拦它（`check-patch-yaml.mjs` 的断言已从「必须被拒」改成「无需豁免」）。它在补丁里仍是挂起（`disabled: true`）——2026-12-14 的事故根因在 0.5.7，0.5.8 没有真机验证过，启不启用由用户定。


## 排障：记忆块有没有进上下文（2026-12-26 第二轮审计补）

判「记忆块没进上下文」之前按顺序走三步，别跳到「监听器没收到」：

1. **先核这个会话的范围里有没有可见记忆**：`node scripts/host-call.mjs gaea-memory preview`，载荷给 `{"mode":"<预设>","wsPath":"<会话目录>"}`（带中文的路径落 JSON 文件用 `@` 引用）。`text` 为空、`visible` 为空 = 三层隔离按设计工作（该模式 / 工作空间一条都没存），不是缺陷。2026-12-26 上午在 standard 预设 + 仓库根上自己踩过一回——池里 16 条全是模式级 / 工作空间级，standard 范围里本来就一条都看不见。
2. **再看会话日志**：`node scripts/session-log-scan.mjs --since <日期> --id <会话 id 子串>`。记忆块只认 `user/message` 里 `source.kind === 'runtime-context'` 那一条的正文有没有 `## 记忆`；`request/header` 的工具描述里也有「记忆索引」「[MEM:」字样，那不是块（当天上午的假阳性就是搜到了它）。
3. **范围里有、日志里没有，才是缺陷**。正面样本：`node scripts/route-probe.mjs <provider> <model> "<一句问话>" --preset code --json`，code 模式有两条模式级记忆，首轮 `runtime-context` 必带块。

**挂点事实（更正 2026-12-23 的旧结论）**：`agent/created`、`agent/disposed` 用普通 `ctx.on` 就收得到——上游 dsh-agent 的载体是 `scopeTarget(agent, agent)`，agent 是普通对象不是 cordis Service，载体上没有服务隔离过滤，profile 根上的插件不带 scope 标签一律放行（上游 cua 件同款）。12-23 记的「插件收不到」是误诊，当天据此加的 `{ global: true }` 已撤。四个挂点各管一段：`agent/created`（新建 / 恢复 / 清空 / 压缩，返回的 Promise 被 announce 逐个 await，首个模型步之前拼好）· `agent-preset/selected`（活体切预设：空白草稿被别的板块认领时 `presets.select` 作用在已存在的 agent 上，不走 `agent/created`；事件在 setup 里落日志，可能早于 agent 进登记簿，所以分四拍轮询）· `systemPrompt.context`（只按会话取现成文本）· 插件加载时对在场会话补播。

**会话的现行预设**：`scopeOf` 取 `agentPresets.presetForSession`（上游投影 = 创建时 header + 之后每条 `agent-preset/selected`），不单看 header——header 记的是创建时的预设且不可变，板块草稿被聊天认领后只有日志在变（本机带选档事件的根会话九成 header ≠ 现行）。此前读 header：被认领的会话一直按原板块模式取可见范围。回归 `memory.test.mjs`「被认领的草稿按现行预设取范围」一条（负向对照：改回读 header 即红）。


## 检索引擎自持（2026-12-26 晚；用户令「向量与精排改成我们自己按需挂载，不再借用 herdsman」→ 定案「把 Herdsman 的两个模型拷贝过来，我们自己接管，其它的都删除」）

- **来历**：向量 / 精排两路能力此前绑在 Herdsman（localhost:8080），它起落无常；它不在时记忆检索悄悄退化成纯字面。
- **现状**：模型中心自持托管 `plugins/gaea-modelcenter/lib/embed-proc.js`——两个 llama-server 进程（向量 8741、精排 8742，与 Llama 对话引擎共用 `C:\AI\gaea-OCR\uocr2-llama\bin\llama-server.exe`），**按需拉起、空闲 10 分钟自停、起不来熔断 5 分钟**，默认不常驻。模型 = Herdsman 的原件 `bge-m3-Q4_K_M.gguf` / `bge-reranker-v2-m3-Q4_K_M.gguf`（从 `C:\ProgramData\herdsman\models` 拷到 `C:\AI\models\{bge-m3,bge-reranker-v2-m3}\`），模型 id 不变，`DEFAULT_PARAMS` 的阈值照 2026-12-16 的标定。
- **接线**：注册表种子两行 `embed-local` / `rerank-local`（engines.js）；启动时一次性把能力绑定从 `herdsman` 迁到这两行并把注册表落盘（`index.js` 的 `migrateOnDemandBindings`；用户另选了远端引擎的不动；Go 旁车照旧读 `config.json` + `engines.json`）；宿主服务 `gaeaLocalEngines`（`ensure(kind,{waitMs})` / `wake(kinds,opts)` / `status(kind)`）；端点 `localEnginesStatus` / `localEngineStart` / `localEngineStop` / `localEngineEnsure`；面板「本地进程」页新增「向量与精排（按需）」卡（启停 / 刷新 / 空闲倒计时 / 熔断提示）。
- **记忆插件**：检索前唤醒两件并至多等 8 秒（`WAKE_WAIT_MS`），等不及或熔断就走字面臂、拉起在后台继续；引擎没用上时 `memory_search` 的输出如实注明「本次 X 引擎未就绪，结果可能不全」，面板 `search` 回包带 `arms`；存前查近邻时后台拉起不等；精排结果**显式按分降序**（此前依赖服务端返回顺序）；`rerankDocCap` 600 → 1500（原先的 600 是 Herdsman 那条约 1024 token 的限制；同一问句集上 bge 精排的范围首位命中 50/55 → 54/55，Q4_K_M 与 FP16 同），`rerankTimeoutMs` 2500 → 4000。
- **实测（宿主外实跑 `createEmbedEngines` + 记忆插件真实客户端，真模型真端口）**：两件并行冷启动 4.1 秒；单条查询向量化 22 ms；3 条 × 1500 字补向量 174 ms；精排 3 篇 1500 字 246 ms；两件常驻合计约 1.3 GB；真实 `/metrics` 的三个量可解析；用完即停。
- **选型经过（试测件已全删，共约 35 GB）**：Qwen3-Embedding-0.6B / 4B、Qwen3-Reranker-0.6B / 4B、Nemotron-3.5-Embed-8B（镜像限速只下了大半，未测完即按用户令停）、zoowork-instinct-reranker-4b（本地转 GGUF 后实测：范围首位命中 53/55 对 bge 的 54/55，弃权能力与 bge 相当——两者都只在同一条真正相关的条目上给高分；但单对约 3.6–4.3 秒，比 bge 慢 30 倍以上，Qwen3.5 的线性注意力在这套推理后端上是逐 token 递推）。向量三件的整库召回在噪声级，放进全流程完全打平；精排 bge 既最快又最好。
- **顺带修掉的四处竞态**（`engine-proc.js` / `embed-proc.js`，回归钉出；追踪开关 `GAEA_ENGINE_PROC_TRACE=<文件>`）：① 上一次「停止」还在收尾（杀进程 / 等端口释放要一两秒）时的新「启动」先等它结束——否则旧停止的端口兜底杀会杀掉刚起的新实例（空闲自停撞上下一次检索）；多次停止串行。② 空闲巡检不重入、每次等待后核对看护对象还是同一个——两轮巡检叠加着都判空闲时，后一次的端口兜底杀会杀到中间新起的实例。③ 拉起结果带代次：拉起途中被「停止」，晚到的失败不再误开 5 分钟熔断、晚到的成功不再把看护挂回已停的实例。④ 空闲自停只停看护的那一个实例——自有实例只杀登记的 PID（`stop({ ownedOnly: true })`，不走端口兜底），外部实例才按端口停且监听者换了就不动；修前一份过期的看护到空闲线时会按端口把别的管理器新起的实例杀掉（回归约三成概率复现，追踪抓到）。
- **回归**：`scripts/host-smoke/embed-proc.test.mjs` 108 项（假引擎 + 临时端口，含模型中心接线、会话建立唤醒、下列竞态与旁车唤醒口一节）、`memory.test.mjs` 96 项（新增唤醒 / 降级注明 / 唤醒服务缺失或出错 / 精排显式排序）；gaea-memory 1.3.0、gaea-modelcenter 1.4.0（唤醒口随后的面板批次升 1.5.0）。
- **方案库 / 造价库两条旁车链（用户追问「数据库、方案库位置的检索有没有同步跟进」→「继续，把事情做完」后全部接通，2026-12-26 深夜）**：
  - **旁车主动唤醒**：Go 旁车没有宿主 RPC 的凭据，叫不醒引擎——宿主的按需托管在回环上另开一个**唤醒口** `127.0.0.1:8740`（`embed-proc.js` 的 `createWakeServer`，插件 apply 时 `openWake()`、卸载即关、端口被占重试几轮后降级为不开）：一行 `wake embed` / `wake rerank` / `wake embed,rerank`，回 `OK`（已在跑或正在拉起）/ `LATER`（熔断中）/ `FAIL`（起不来）/ `ERR bad-request`；无鉴权（回环 + 仅限「把本机引擎叫醒」）。旁车侧 `sidecar/internal/retrieval/wake.go`：`Embedder` / `Reranker` 的 `Available` / `Embed` / `Rerank` 发请求前 `ensureLocal`——引擎口没在听才叫、在听但模型还在加载（llama-server 端口先开模型后就绪，就绪前 503）只等不叫、回执 `LATER` / `FAIL` 不干等，至多等 8 秒；远端地址不走这条。两头端口常量由 embed-proc 回归钉一致。造价 / 方案会话建立时的后台唤醒仍保留（让第一发就是热的）。环境变量两头都可关（`GAEA_EMBED_WAKE_PORT` / `GAEA_LOCAL_ENGINE_WAKE_PORT` = 0）。
  - **一条早就存在的断点（活体才抓到）**：上游 MCP 客户端拉子进程时抹掉全部 `DSH_*` 环境变量（`dsh-subprocess` 的 `scrubbedParentEnv`），而旁车读模型中心绑定靠的正是 `$DSH_HOME`——**宿主拉起的旁车里绑定一直是空的**：方案库语义检索在生产里从没生效过（一直是关键词路，日志里也不报）。`mcconfig.modelCenterDir` 现按「显式 `DSH_HOME` → 显式 `GAEA_MODEL_CENTER_DIR` → 按装机布局推（旁车 exe 在 `<仓库>/runtime/bin/`，数据家在 `<仓库>/home/`）」取。副作用（正向）：`vision` / OCR 这两条同样读 `mcconfig` 的腿在宿主拉起的旁车里此前也读不到绑定，现在读得到（当前视觉绑的是 Herdsman 本机模型，OCR 未绑）。
  - **造价库混合检索接线**（`sidecar/semantic.go`；管线 / 索引器 / 写入打脏标记 V4 起就在，只是 `main.go` 把四个依赖传了 nil）：`workcost.NewSearcher(store, vecindex.Open(dbh), sem.embedder, sem.reranker)`——embedder / reranker 每次检索、每轮索引按模型中心的现行绑定惰性取（面板里换绑定即时生效）；后台索引器每个旁车进程各跑一份（stdio 旁车 + 面板 HTTP 面；对账幂等，最坏是首次建索引重复劳动），`vecindex.Indexer.SetModel` 让索引器跟绑定走（标签 = 引擎地址|模型，变了整库重嵌）；索引器取模型改在锁外（取值函数里会反过来 `SetModel`）。真库首次建索引 2199 条 27.5 秒（定额 600 / 工料机 671 / 清单 928）。
  - **相关度门槛**（接线实测钉出的真缺陷）：接通后「铲车」这种库里没有的叫法会端出一排挖掘机 / 汽车吊 / 洒水车当〈语义〉命中（精排分 −0.07 ~ −4.8；bge-m3 不认这个俗名——V4 注释原话「行话缩写向量模型认不出，认得出标准说法」，这类靠库里的别名表），而原来的纯关键词口径给的是「无匹配 + 换叫法」。现在带分数的精排（`workcost.ScoredReranker`）给**只有向量路命中**的候选设门槛 `searchRerankFloor = 0`（bge 精排的分是 logit，低于 0 = 看着像其实不是）；融合序最靠前的都没过线时尾部里只有向量路命中的整体让路；字面命中的不受限；只实现不带分数的精排口时保持 V4 口径。真库实测：「铲车」无匹配且回执写明语义也找过；「混凝土罐车」前两名是混凝土搅拌运输车；「吊车」前六名是汽车吊 25t；「挖机」挖掘机排前、字面命中的不带语义标。
  - **回执改真话**：`cost_project` 的工具描述 / schema / 无匹配文案 / 图例四处此前写着「无同义语义召回」，现在交代语义召回在、引擎未就绪时注明本回只有字面（`workcost.WithVecNote` 把向量路结果回调挂在 ctx 上，并发调用各看各的）；四个造价技能里同类的 5 处旧说法一并改。
  - **Go 回归**：`retrieval/wake_test.go` 11 项、`mcconfig_test.go` 2 项、`vecindex/indexer_test.go` 4 项、`workcost/search_vec_test.go` 6 项（真库临时件 + 真索引器：没索引 / 没模型如实让路、建完索引同义说法召回、写入打脏标记被索引器追上、按调用回调不串、门槛三种）、`costtools/costproject_vec_test.go` 4 项、`semantic_test.go` 3 项（绑定惰性 / 精排适配 / 绑定→假引擎→后台索引→语义召回整条链）。
- **活体（2026-12-26 23:34 冷重启之后）**：启动日志「向量 / 精排绑定迁到本地按需引擎：embed：herdsman/bge-m3 → embed-local/bge-m3；rerank：…」；`config.json` 两路改指 `embed-local` / `rerank-local`，`engines.json` 落了两行；唤醒口 8740 由宿主在听；记忆面板检索 `arms = {dense:true, rerank:true}`；造价旁车在照宿主口径抹掉 `DSH_*` 的环境下跑：引擎睡着时第一发「混凝土罐车」6.5 秒（两件冷启动 + 就绪等待）出语义命中、第二发 0.78 秒；方案旁车同口径 `proposal_search` 回「hybrid · 已本地精排」；显式停止 `localEngineStop` 两件各 1.6 秒；**空闲自停实测**：最后一次请求 23:46:15，23:56:05 两件都已自停（端口无监听、0 个 llama-server）；之后冷态记忆面板检索 4.4 秒出结果且 `arms` 两臂为真，热态 0.21 秒。**附带发现**：Herdsman 自己的 bge-m3 当时起不来（`model bge-m3 failed file verification`，其模型文件 8 月以来未动）——迁移前那段时间记忆检索的向量 / 精排两臂实际上是断的。
- **重启前的两件运维事实（记档）**：① 当晚 3094 上在跑的宿主是 16:30:38 起的，比 `web-url.txt` 记令牌的那次启动（16:28）晚两分钟——手里那份启动令牌对现行宿主无效，`host-call` 一律 401；编排层的令牌验活会判它失效、走「停旧换新」。② 这台机器 Git Bash 的 `cut -c` 按字节切，切在汉字中间会让整段输出被当成本地代码页解码成乱码——看中文输出用按字符截断的办法（`node` 脚本）。
- **评测教训（记档防再犯，过程件未入库、已清）**：全流程量具曾把「实测余弦」直接当文档向量传进管线，管线里余弦恒等于 1——所有候选都过向量臂门槛、也都满足高相似兜底，「负例 12/12 全放行、参数怎么调都消不掉」是这个量具假象，追了很久；评测集还把一条真正相关的命中错标成负例（「日本之家的润色进度」在别的书工作区里命中模式级的重写 SOP）。量具先拿已知会出数的样本自检，管线级结论以直接模型分数为准。
