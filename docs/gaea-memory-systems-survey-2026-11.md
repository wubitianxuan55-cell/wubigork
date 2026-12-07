# gaea 记忆体系从零重建·上游调研（2026-11-28/29）

> 状态：**调研收官**。结论已并入 `进度计划/gaea-memory-rebuild-20261129.md`（下个会话开工）。
> 方法：14 个上游仓库浅克隆到 `C:\AI\re\`（已登记其 `README.md` §三 B 区，保留 `.git`），按「存储 / 写入 / 检索 / 维护 / 隔离 / 本地与中文」六问逐仓库读**源码**；八路子代理并行审计，**承重锚点由主会话逐条打开源码核实**（§六）。README、官方文档、网页摘要只作线索，不作证据。
> 来由：用户 2026-11-28 令「参考市面上和 github 上的记忆系统」。第一版只抓了三份 README 摘要就被否（「你又在自己闭门造车」「开源模型你去开源仓库拿到源码看」），本文是重做后的结果。

本文所有源码锚点都在 `C:\AI\re\<仓库目录>\` 下，写作 `<仓库>/路径:行号`。

## 一、结论先行：跨系统的六条共识

1. **写入分两派。** 自动抽取派（mem0、Graphiti、Hindsight、MemOS、MemMachine、Cognee、Memobase）每次写都调 1~3 次 LLM，合并再调；明确写入派（Letta、LangMem、Nebula、mcp-memory-service、basic-memory，以及 ChatGPT、Claude、Kimi 三个产品）由人或 agent 明确地写，并给用户看、删、开关。2026 年的横向实测论文结论是保守抽取优于逐轮精细提取。gaea 自己两次失败的（auto-dream、人格记忆）都属于自动抽取。
2. **检索人人都是混合**：稠密 + 稀疏。融合最常见的是 RRF，常数 k=60（Hindsight、mcp-memory-service、MemMachine）；各家手调的加权和（Nebula 0.55/0.30/0.15、mem0、mcp-memory-service 0.3/0.7）互不相同，没有共识。
3. **精排不是默认项。** 只有 Hindsight 默认开本地交叉编码器；mem0、mcp-memory-service、basic-memory 默认关，Graphiti 默认用 LLM 做打分。
4. **只增不改会出事。** mem0 让模型标矛盾链接却把链接字段丢掉，矛盾并存无标记。解法各家不同、方向一致：失效不删除，新旧判定放在代码里而不是让模型比日期（Graphiti、Hindsight、mcp-memory-service）。
5. **中文是全场弱项。** 默认英文向量模型、按空白分词、实体抽取只认首字母大写。做得好的只有 Nebula（字符二元组）、basic-memory（应用侧 n-gram 列）、MemOS 本地插件（trigram 全文 + 两字通道）。
6. **上下文里常驻一份小的，其余按需取。** Letta 记忆块、Claude Code 索引前 200 行、letta-code 根索引 + 子目录延迟读、Supermemory 客户端每轮冻结；改记忆都是下一轮或下次会话才生效。

## 二、逐系统核实事实

### 2.1 Hindsight（`hindsight/` @c828c7e，MIT）

引擎在 `hindsight/hindsight-api-slim/hindsight_api/`，下文 `E/` 指 其下的 `engine/`。

- 形态：Python ≥3.11 + PostgreSQL/pgvector，asyncpg 裸 SQL、无 ORM。事实表 `memory_units` 的 `fact_type IN ('world','experience','observation')`（`alembic/versions/o1a2b3c4d5e6_oracle_baseline.py:133`）；连接表 `memory_links`（temporal / semantic / entity / causes 等，`:233`）；`mental_models` 存的是 reflect 的答案。
- 召回：每种事实类型并行四路——语义（余弦，下限 0.3）、关键词（`ts_rank_cd` + `to_tsquery`，**不是真 BM25**）、图扩展、时间（识别到日期窗才跑）；融合 **RRF k=60、无权重**（`E/search/fusion.py:29,85`）；精排默认本地交叉编码器 `hindsight-ai/hs-rerank-1`，文本前拼 `[Date: …]`（`E/search/reranking.py:483-495`），候选上限 300；终分 = 精排分 × 时近 × 时间 × 证据数三个 boost（`E/search/reranking.py:307-311`）。
- 预算裁剪（`E/fact_budget.py:43-87`）：按名次贪心装 token，装不下的跳过继续；全装不下也把第一条整条返回——源码注释：「返回空与『没有这条记忆』无法区分」。
- 写入：LLM 抽事实，提示词「Be SELECTIVE」「Would this be useful to recall in 6 months?」「相对时间一律写成绝对日期」（`E/retain/fact_extraction.py:1090,1205,1131`）；**语言锁**「Write every fact in the same language and script as the input text. Never translate.」（`E/retain/fact_extraction.py:1069`，注释说某模型 10 次里 10 次把日文译成英文）。抽取模式含 `verbatim`（只抽元数据、原文照存，`:1229-1248`）与 `chunks`（**不调 LLM**，`:3617-3622`）；实体归并不用 LLM。
- 合并成 observations（`E/consolidation/prompts.py:112-162`）：一条 observation 是「一个主体一个侧面」的一句话；LLM 给每条事实标 `momentary|lasting`、对已有 observation 的作用 `unrelated|repeats|changes|ends`；**时间先后由代码算好再喂给模型**（「stated after this fact」标记），「The most recently stated value is the current one」「Never calculate」；余弦 ≥0.97 触发 1 对 1 的 LLM「合并还是保留」；每次 retain 后自动跑（默认开，`config.py:2207-2208`）。
- 失效：硬删走级联；`invalidate` 移入失效表、可还原（`E/memories/pg/writes.py:432-467`）。
- 隔离：`bank_id NOT NULL`，各召回路都带（`E/sql/postgresql.py:342,449`）；但单条删除的 DELETE 不带 bank（`E/memories/pg/engine_curation.py:52`）。
- 中文：查询分词 = 去标点 + 小写 + 按空白切（`E/search/retrieval.py:28-34`），不带空格的中文查询成**一个 token**；要 `pgroonga` 或 `pg_search` + jieba/lindera 才行。默认向量模型偏英文（`config.py:1463-1468`）。LLM 可指 ollama/lmstudio/llamacpp 或任意 OpenAI 兼容地址。
- 接口：REST、MCP（按 bank）、生成的 Go SDK（`hindsight/hindsight-clients/go/api_memory.go:1914,2054,2210`）。

### 2.2 mem0（`mem0/` @cae3d8c，2.2.1，Apache-2.0）

包在 `mem0/mem0/`，下文 `M/` 指它。

- 写路径 = LLM 抽取、**只 ADD**：`M/configs/prompts.py:472`「Your sole operation is ADD」；`:578`「When in doubt, extract… The deduplication system downstream will handle true duplicates」。提示词 `:699` 要求标 Contradiction 链接，但 `M/memory/main.py:1017-1040` 只读 `text` 与 `attributed_to`，`linked_memory_ids` 被丢弃。下游去重只做 MD5 精确匹配。
- 写前取已有记忆：整段对话向量化检索 top 10，UUID 映射成整数防幻觉（`M/memory/main.py:934-955`）；提示词里的「Recently Extracted Memories」段从不传参。
- 检索（`M/memory/main.py:1652-1692`、`M/utils/scoring.py:94-139`）：稠密过取 `max(4k,60)`；关键词臂只有支持它的向量库才有；候选**只来自稠密臂**；融合 = 加法 `semantic + bm25 + entity`，先过语义阈值（默认 0.1）再归一；`top_k=20`、`rerank=False` 默认，精排在截断之后。
- `UPDATE/DELETE` 只在手工 `update()/delete()`（`M/memory/main.py:2100,2132`）；`DEFAULT_UPDATE_MEMORY_PROMPT` 无人调用（死代码）。
- 隔离：payload 顶层字段 + 向量库原生过滤；`user_id/agent_id/run_id` 至少给一个（`M/memory/main.py:1471-1475`）；按 id 的 get/update/delete 不校验归属。
- 留底表 `history`（SQLite，`M/memory/storage.py:108-120`：old_memory / new_memory / event / is_deleted）；过期 `expiration_date` 读时惰性隐藏（`M/memory/main.py:442-451`）。
- 中文：`use_input_language` 默认 False 且没传（`M/configs/prompts.py:1026`、`M/memory/main.py:950-955`）→ 抽取不锁语言；实体抽取要求首字母大写、丢 ≤2 字（`M/utils/entity_extraction.py:446,483`）→ 中文基本拿不到实体加成。
- 本地：`openai_base_url`（或 ollama/lmstudio/vllm）可指本地；默认 PostHog 遥测开。

### 2.3 Graphiti（`graphiti/` @343a7bb，graphiti-core 0.32.1，Apache-2.0）

路径前缀 `graphiti/graphiti_core/`。

- 实体边**双时态**：`edges.py:236-256` `valid_at`（事实成立时）/ `invalid_at`（事实失效时）/ `expired_at`（系统标记失效的事务时间）/ `reference_time`；原始情节存 `EpisodicNode.content`。
- 失效不删除：`utils/maintenance/edge_operations.py:795-832`——新旧有效期不重叠则跳过；旧边更早成立则 `旧边.invalid_at = 新边.valid_at`、`expired_at=now`。提示词硬规矩 `prompts/dedupe_edges.py:49`「NEVER mark facts as contradicted unless the new fact explicitly makes the old fact false」。
- 写路径必走 LLM：每条情节至少 2 次（抽实体、抽关系）+ 每条新边最多再 3 次；源码注释「recommended to run this method as a background process」（`graphiti.py:1710`）；`add_episode` 没有无 LLM 路径。去重是阶梯式：精确名 → MinHash → 剩下的才给 LLM（`utils/maintenance/node_operations.py:946-956`）。
- 检索（`search/search.py:290-318`、`search/search_utils.py:1550-1557`）：BM25（Neo4j Lucene 全文）+ 余弦（阈值 0.6）+ BFS（≤3 跳、不分名次）三路并行各取 2×limit；**RRF k=1、0 起排名、无权重**。默认精排器是 LLM logprob 分类器 `gpt-4.1-mini`，每条候选一次调用（`cross_encoder/openai_reranker_client.py:31`）；本地替代 `BAAI/bge-reranker-v2-m3`（`cross_encoder/bge_reranker_client.py:33`）。上下文带日期：`search/search_helpers.py:27-32` `{fact, valid_at, invalid_at|'Present'}`。
- 隔离：`group_id` 只是属性，调用方传 `group_ids` 才过滤，传 `None` 搜全图、传列表跨组（`search/search_utils.py:217-219`）。
- 中文：模糊去重把非 ASCII 全剥掉（`utils/maintenance/dedup_helpers.py:46-50`）→ 中文名直接进 LLM。

### 2.4 Letta

**现行仓库 `letta-code/` @52a3bb3（Apache-2.0，TypeScript）**

- 记忆是 `~/.letta/agents/<id>/memory` 下一个 **git 仓库**：根目录 `MEMORY.md` 是索引、其余根 Markdown 是核心记忆、子目录含 `MEMORY.md` 才算记忆（`src/agent/prompts/letta_root_memfs.md:28-30`）。
- **只读已提交的状态**进系统提示（`src/backend/local/system-prompt-compilation.ts:86-121`）；子目录以 `<deferred-memory>` 索引列出，agent 用 `memory` 工具按需读。
- **「改记忆不改变本轮行为」**——下一次重编译才生效（`src/agent/prompts/letta_root_memfs.md:58`）。
- 上限在 git 预提交钩子里强制：目录深 2、单文件 2 万字符、核心记忆 6.5 万字符（`src/memory-constraints.ts:308-314`）。
- 反思（`/dream` = `/reflect`）在独立 worktree 分支上做、再合并，默认压缩事件触发或每 25 步（`src/cli/helpers/memory-reminder.ts:12,48-53`）；提示词「Resolve contradictions by updating stale memory at the source, deduplicate repeated facts, and avoid storing one-off task state」（`src/cli/helpers/reflection-prompt.ts:18`）。
- 源码里没找到对记忆文件的向量检索（混合检索只用于聊天记录）。

**归档服务器 `letta-archive/` @56ba9c2（`archive` 分支，Apache-2.0）**

- 记忆块 = 常驻上下文的结构化段落，`Block` 列含 description / label / value / limit / read_only / version（乐观锁）（`letta/orm/block.py:38-58`），默认上限 10 万字符（`letta/constants.py:435`）。
- 渲染成 `<memory_blocks>…`，每块带 `<description>`、`<metadata>`（chars_current、chars_limit、read_only）、`<value>`（`letta/schemas/memory.py:143-173`）——**把预算当元数据给模型看**。
- 编辑工具 `core_memory_append/replace`（`letta/services/tool_executor/core_tool_executor.py:319-344`）：只读块拒绝、替换要求旧文能找到、返回新值；异常转成 `status="error"` 的工具结果喂回模型。
- 缺陷：上限从不强制（`letta/services/block_manager.py:811-827` 文档串说会抛 ValueError、函数体只赋值）；留痕表有、写入函数无人调用。
- 归档段落 `Passage`（文本 + 向量 + tags JSON，`letta/orm/passage.py:21-40`）按组织隔离查询；标签过滤在 SQL 取完之后才做（`letta/services/agent_manager.py:2507-2527`，源码里留着 TODO）。
- 后台「睡眠期」每 N 轮跑一次（`letta/groups/sleeptime_multi_agent_v4.py:140-146`），提示词：**不写 today/recently，写具体日期**；「be selective… but also aim to have high recall」（`letta/prompts/system_prompts/sleeptime_v2.py:17,25`）。

### 2.5 LangMem（`langmem/` @4beb9c3，MIT）

源在 `langmem/src/langmem/`。

- 存储交给 LangGraph 的 BaseStore：`namespace` 元组 + `key` + JSON `value`；默认命名空间 `("memories", "{langgraph_user_id}")`（`src/langmem/knowledge/extraction.py:848`、`src/langmem/utils.py:73-91`）。
- **先取后改**：写入前先检索已有记忆（模型写的查询，或对最近 1/2/4… 条消息的「扩张窗口」，`src/langmem/utils.py:103-119`），按分留前 5 条（`src/langmem/knowledge/extraction.py:991-1004`）；模型按 `json_doc_id` 对已有条目打补丁、`RemoveDoc` 表示删除（`:283-288`）；**只写变了的那几条**（`:1102-1135`）；id 由命名空间 + 键做 uuid5 稳定派生（`:936-938`）。
- 提示词（`src/langmem/knowledge/extraction.py:194-206`）：「Attend to novel information that deviates from existing memories」「Consolidate and compress redundant memories… maximize SNR」「Prioritize retention of surprising (pattern deviation) and persistent (frequently reinforced) information… Prefer dense, complete memories over overlapping ones」。
- 热路径 = `manage_memory` 工具（`src/langmem/knowledge/tools.py:29-34`）；后台 = `MemoryStoreManager` + 可选整理阶段；工厂里 `enable_deletes` 默认 False。
- 所谓语义 / 情景 / 程序三类**只是提示词里的一句话**，代码里没有对应类型。

### 2.6 Nebula Memory（`agent-memory/` @2cf732f，MIT）

零依赖 Node，编程板块在用（DSH 插件 v2.0.4）。

- 四臂融合是**加权和**：`memory/recall.cjs:342-352` `actRaw = max(activation, graph)`，`base = 词法·lexNorm + 激活·actNorm + 时近·recency`（`server.js:600` 注释写明 0.55/0.30/0.15）；再 MMR（token 集 Jaccard，`memory/recall.cjs:356-386`）。RRF（k=60，`server.js:605-621`）**只**用于本地与 Hindsight 两来源合并。README 的「四臂 RRF」不准确。
- MCP 的 `recall`（`mcp-server.mjs:183-185`）走旧公式 `tfidf · decay · (0.5 + importance) · graphFactor · dormantFactor`（`memory/store.cjs:939-950`），不经过四臂。
- 中文 = **字符二元组**（`memory/tokenize.cjs:103-135`：CJK 串全部 bigram + 停用二元组过滤 + ≤4 字整词 + 单字兜底）；无拼音、无分词词典。
- 遗忘：`R = exp(−Δt/S)`，S 默认 1 天、夹在 [0.05, 3650]，重要度 ≥1 恒 1（`memory/dynamics.cjs:92-113`）；召回后 `S' = S·(1 + 1.5(1 − R))`（`:145-160`）。
- 写路径零 LLM；去重 = 同 kind 的 TF-IDF 余弦 > 0.92（`memory/store.cjs:2223-2243`）。
- 隔离 = MCP `namespace` → `DATA_DIR/__ns__/<name>`（`mcp-server.mjs:52-75`），各库独立实例、互不可查。

### 2.7 mcp-memory-service（`mcp-memory-service/` @6847d59，v13.1.0，Apache-2.0）

路径前缀 `mcp-memory-service/src/mcp_memory_service/`。

- 纯 SQLite：`memories` 表（`content_hash` 唯一、tags 逗号串、metadata JSON、`deleted_at` 软删，`storage/mixins/migrations.py:420-434`）+ FTS5 **trigram** 分词（触发器同步，`:70-99`）+ sqlite-vec `vec0` 表（cosine，`store` 作分区键，`:511-516`）。向量单独存，不与正文同行。
- 混合检索默认加权平均：`0.3·关键词 + 0.7·语义`（`storage/mixins/hybrid.py:116`）；关键词分 = `x/(1+x)`，`x = −bm25_rank`（`:27-28`）；语义分 = `max(0, 1 − 距离/2)`（`storage/mixins/retrieve.py:237`）；另可选 RRF（k=60，两路同时命中 +0.1）。查询只保留 ≥3 字符的词（`storage/mixins/hybrid.py:63`）→ 两字中文词只能靠整句短语兜底。
- 写入不调 LLM：sha256 精确去重；24 小时内余弦 ≥0.85 语义去重（`reject|supersede`），≥0.97 视为近乎相同（`storage/semantic_dedup.py:24-25,145-148`）。被取代的行写 `superseded_by/superseded_at`，默认检索里隐藏，`as_of` 可查某时刻的当时值（`storage/mixins/retrieve.py:146-160`）。
- 整理（默认关，不用 LLM）：相关性 → 聚类 → 关联 → 压缩 → 遗忘（`consolidation/consolidator.py:709-745`）；只硬删重复与过期临时笔记，其余归档或压缩（`consolidation/forgetting.py:363-376`）；保护靠标签 `{critical, important, reference, permanent}`、复发三次的「已证实的坑」（`consolidation/base.py:37-52`）。矛盾检测默认关，只按相似度带 0.4~0.75 判。
- 隔离：`store` 分区；BM25 不认分区，结果再过一道过滤，**出错时返回空而不是漏出别的分区**（fail-closed，`storage/mixins/hybrid.py:218-243`）。默认向量模型英文向（all-MiniLM-L6-v2）。

### 2.8 basic-memory（`basic-memory/` @ffac6ff，**AGPL-3.0**，只能学机制不能搬代码）

路径前缀 `basic-memory/src/basic_memory/`。

- Markdown 文件是真源：frontmatter + 正文里的「观察」（`[类别] 文本` 列表项）与「关系」（`类型 [[目标]] (上下文)`）解析进 SQLite；文件变了重同步，派生行在「代际围栏」内整批重写（`repository/observation_repository.py:122-145`）。
- FTS5 `unicode61` + `script_ngrams` 列（中日韩等无空格文字的一元组 + 二元组在应用侧算好写进去，`models/search.py:137-168`、`repository/script_ngrams.py:20-47`）——**英文分词器下做中文全文检索的可行办法**。
- 混合融合：`max(向量, 全文) + 0.3·min(向量, 全文)`（`repository/search_reader.py:83,373`）；全文分 = |bm25| / 最大值；标题列权重 ×5（`repository/sqlite_search_query.py:257`）；向量分不重新归一（注释：整体都弱时归一会放大弱匹配）；零命中时放宽成 OR 重试（`:622-629`）。
- 向量：sqlite-vec，`project_id` 作分区键（注释：小项目不再被大邻居挤掉，`models/search.py:310-327`）。
- 隔离：`ProjectScope` 编译成 `列 IN (...)`，**空范围直接 `1 = 0`**（`repository/search_scope.py:15,48-61`）。
- 没有遗忘、取代、固化；默认向量模型 bge-small-en-v1.5（英文）。

### 2.9 MemOS（`MemOS/` @3a16e5f，核心 Apache-2.0 Python；本地插件 `MemOS/apps/memos-local-plugin` MIT、Node ≥22）

- 核心：记忆项 = `TextualMemoryItem{id, memory, metadata}`，向量是图库节点属性；**每 100 秒及每次新增后重新聚类**（MiniBatch KMeans，簇 10~20 个）并用 LLM 写主题摘要节点当父节点（`src/memos/memories/textual/tree_text_memory/organize/reorganizer.py:158-171`）——持续烧 LLM。
- 写入去重：余弦 ≥0.80 的前 5 个邻居交给 LLM 判 `contradictory / redundant / independent`（`…/organize/handler.py:23-74`）；合并 = 新建合并节点、**两条输入都归档**并连 `MERGED_TO` 边、继承其边（`…/organize/handler.py:151-190`）——不覆盖、留血缘。
- 抽取提示词（`src/memos/templates/mem_reader_prompts.py:1-20`）：相对时间写绝对日期、**区分事件时间与发言时间**、不确定就写明、代词还原全名、**第三人称**。
- 中文：核心用 jieba 分词（`src/memos/memories/textual/tree.py:283-293`）。
- 本地插件（纯 SQLite）：trigram FTS5 + **两字中文查询走单独的二元组 LIKE 通道**（`core/storage/migrations/001-initial.sql:342-357`、`core/storage/keyword.ts:154-181`）；向量 = 行里 float32 BLOB、**JS 暴力余弦**，源码注释「We *intentionally* don't rely on sqlite-wasm or vss」「~1M × 384 in <50ms」，单次扫描上限 5000 行（`core/storage/vector.ts:9-12,209`）；排序 = 各通道 RRF + 加成（`core/retrieval/ranker.ts:170-181,399-438`）。
- 隔离：立方体 id 当 `user_name` 进 Cypher WHERE（`src/memos/graph_dbs/neo4j.py:164-165`）；未见按立方体的授权校验。

### 2.10 MemMachine（`memmachine/` @088e222，Apache-2.0）

路径前缀 `memmachine/packages/server/src/memmachine_server/`。

- 三类记忆：工作记忆 = 每会话双端队列 + 滚动摘要，容量 64000 字符（`episodic_memory/short_term_memory/short_term_memory.py:82-86,221-239`）；情景记忆 = `Episode{…}`，整条或逐句切成 `Derivative` 节点、以 `DERIVED_FROM` 边挂在情节下（`episodic_memory/declarative_memory/data_types.py:21-33`、`declarative_memory.py:94-97,228-256`）；画像 = `SemanticFeature{set_id, category, tag, feature_name, value, metadata{citations}}`（`semantic_memory/semantic_model.py:70-85`）。
- 画像写入：后台任务，攒 5 条消息或 5 分钟触发（`semantic_memory/semantic_memory.py:98-103`）；提示词「A profile is a two-level key-value store」「Entries should be atomic」「Do not delete anything unless a user asks you to」（`semantic_memory/util/semantic_prompt_template.py:12-19,147`）；同一 tag 攒到 20 条做一次整理，合并结果带 `citations` 指回旧条目，「memories are deleted by default」（`:176-193`）。
- 情节检索：向量搜 Derivative → 沿边回到情节 → 按时间戳前后扩窗 → 精排整段窗口（`declarative_memory.py:346-352,398-402`）；多精排器用 RRF k=60 合并（`common/reranker/rrf_hybrid_reranker.py:21`）。没有时间衰减。
- 隔离：`session_key = f"{org_id}/{project_id}"`（`server/api_v2/service.py:43-45`）；更细的 user/agent/session 维度只是调用方传的 filter，不强制。

### 2.11 Memobase（`memobase/` @358c16b，Apache-2.0）

路径前缀 `memobase/src/server/api/memobase_server/`。

- 模型 = **结构化用户画像**：`UserProfile.content`（TEXT）+ `attributes`（JSONB：topic / sub_topic），不带向量（`models/database.py:417-431`）；允许模型自建主题（`prompts/extract_profile.py:52`）。
- 写入 = 缓冲，超 1024 token 才冲（`controllers/buffer.py:83-86`）；`buffer_flush_interval` 只定义无人读——没有按空闲时间冲。每次冲至少 3 次 LLM。
- 合并提示词（`prompts/merge_profile_yolo.py:6-9,117,119`）：每条新信息三选一「直接加 / 改现有 / 丢弃」；「更新后的备忘不超过 5 句」「保留新旧里的时间标注」；抽取时把已有画像以「User Before Topics」列出、值截到 5 个 token（`controllers/modal/chat/utils.py:71-76`）。
- 存储 Postgres + pgvector + Redis，无 SQLite。安全缺陷：未设 `ACCESS_TOKEN` 时根令牌校验恒真（`api_layer/middleware.py:178-182`）。

### 2.12 Cognee（`cognee/` @dbc515b，Apache-2.0）

源在 `cognee/cognee/`。

- 管线：切块（不调 LLM）→ 抽图 + 摘要（每块 2 次 LLM）。提示词「Do not add outside knowledge」（`infrastructure/llm/prompts/generate_graph_prompt.txt:6`）；**时间戳当节点**（区间 `<start>/<end>`，「Keep only the precision stated」，`:21-30`）。
- 默认全嵌入式：sqlite + lancedb + ladybug。BM25 在 Python 里对**全部切块**现算（`modules/retrieval/bm25_retriever.py:88-103`）；融合 RRF，k 自适应 `max(30, min(60, 20 + 2k))`（`modules/retrieval/hybrid/ranking.py:31,59-60`）；**没有交叉编码器精排**。
- 权限：检索先过 `authorized_search`，ACL 表 = 主体 × 权限 × 数据集（`modules/users/models/ACL.py:8-18`）。
- 双时态：**没有**——`valid_at/invalid_at` 只作为边属性存着，注释说「等双时态检索落地」（`modules/migration/cogx.py:281-284`）。

### 2.13 Supermemory（`supermemory/` @f348038）：引擎不开源

- 自托管说明页（`apps` 内的 `self-hosting/overview.mdx:20,65`）写明「the downloadable self-hosted server binary is built from a separate, non-public codebase」「The server binary is not open source」，免费档上限 1 万文档；仓库零二进制；`OPENAI_BASE_URL` 等配置只在说明里出现。事实抽取、画像生成、混合检索、矛盾消解全部无从审。
- 仓库里只有 SDK / MCP / 工具层：召回 = 画像与检索并行，画像**每轮对话只取一次**、每轮冻结成字节相同的块（`packages/tools/src/shared/turn-memory.ts:115,205`，3 秒预算）。

## 三、厂商产品做法（官方帮助/文档页，抓取于 2026-11-28）

| 产品 | 做法 |
|---|---|
| ChatGPT | 「已保存记忆」（显式 + 有用即存）与「引用聊天记录」分开；不每轮检索，只在可能有用时取；项目内记忆不出项目；临时对话不写；用户可看 / 改 / 删 |
| Claude 记忆工具 | 客户端侧文件式 `/memories`，view / create / str_replace / insert / delete / rename；建议落盘前脱敏、限大小、过期清理 |
| Claude Code | `MEMORY.md` 索引（前 200 行或 25KB 随会话加载）+ 一事一文件按需读，**没有向量检索**；分类 user / feedback / project / reference |
| Kimi 记忆空间 | 显式 + 隐式；**新会话开启后才整理**（非逐轮）；可开关 / 查看 / 单删 / 清空 / 导入导出；用到记忆的回复末尾带引用标识 |
| Manus | KV 缓存命中率是第一指标；前缀稳定（系统提示不带时间戳）、只追加、掩码不删除 |

## 四、论文要点

- **《Are We Ready For An Agent-Native Memory System?》（arXiv 2606.24775）**：记忆 = ⟨表示/存储, 抽取, 检索/路由, 维护⟩；横测 12 个系统，「没有一种架构处处占优」；保守、保覆盖的抽取优于逐轮 LLM 精细提取（后者伤多跳）；稠密 + 稀疏均衡融合最好；只增不改的库长期崩，需要生命周期管理与保守合并。
- **LongMemEval（ICLR 2025）**：商用助手与长上下文模型掉 30%；改进 = 会话分解、事实增强的键扩展、时间感知查询扩展。

## 五、本机检索工具现状（2026-11-28 实测）

- 现成客户端 `internal/gaea/retrieval`：Embedder（OpenAI 兼容 `/v1/embeddings`）与 Reranker（`/v1/rerank`），端点取自本地引擎配置，方案库、造价库在用。
- 本地引擎 `127.0.0.1:8080` 在运行，装有 `bge-m3`、`bge-reranker-v2-m3`、`qwen3-embedding-4b`、`qwen3-reranker-4b`。
- Hindsight 这台机器上**没装**（只有一份技能说明文档）。

## 六、核实记录与更正

| 仓库 | 我打开核对的锚点数 | 更正 |
|---|---|---|
| agent-memory | 8 | — |
| mem0 | 11 | 子代理称「包根是 `mem0/`」，实际是 `mem0/mem0/` |
| graphiti | 12 | 提示词路径少了 `prompts/` 一层 |
| hindsight | 13 | 「图查询的 CTE 不带 bank 条件」只看到开头，记作部分核实 |
| mcp-memory-service | 14 | — |
| basic-memory | 12 | — |
| letta-archive / letta-code | 12 / 10 | `letta-ai/letta` 主分支只有 12 个文档、零源码，改读 `archive` 分支与 `letta-code` |
| langmem | 12 | 没有 `libs/` 目录，源在 `src/langmem/` |
| memobase | 9 | — |
| cognee | 9 | 路径少了包目录 `cognee/` 一层 |
| supermemory | 10 | — |
| MemOS | 13 | — |
| memmachine | 11 | — |

合计 156 处，全部与源码一致。子代理报告里我没逐行打开的常数与细节不进本文。

## 七、来源

- 论文：<https://arxiv.org/html/2606.24775v1>、<https://arxiv.org/abs/2410.10813>
- 产品与官方文档：<https://help.openai.com/en/articles/8590148-memory-faq>、<https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool>、<https://code.claude.com/docs/en/memory>、<https://www.kimi.com/help/features/memory-space>、<https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus>
- Hindsight：<https://hindsight.vectorize.io/developer/installation>、<https://hindsight.vectorize.io/developer/observations>
- 行业综述（厂商视角，仅作线索）：<https://www.maximem.ai/blog/best-ai-agent-memory-platforms-2026>
- 旧线对照：`docs/gaea-agent-memory-nebula-distill-2026-11.md`（Nebula 四臂蒸馏）；被取代的旧架构 `docs/archive/MEMORY_ARCHITECTURE.md`
