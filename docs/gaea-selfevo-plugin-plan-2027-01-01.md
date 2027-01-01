# 进化插件（gaea-selfevo）优化方案——2027-01-01

> 用户问「你的插件优化方案呢？」。前三批（harness² 蒸馏 / 改名 / 红线放宽 + 社区调研）动的多是流程纪律与 taxonomy，插件本体只改了名与对象域——本方案把学习成果落成插件自己的工程。来源=harness² 研究、社区九件调研（同基座 dsh-continual-harness 最重）、现行池 138 条的真实形态。

## 已落（本轮三笔，ad2d8a8 / 248cdd9 / a090c5d+5d79a21）

- 对象域=harness 组件模型（+guardrail/memory/subagent/script，描述教分类）；改名 gaea-selfevo 2.x；夜间运维权限放宽（可重启/行级改补丁/活体验证）；runbook 纪律五件 + 社区采纳三条（可复跑验证命令 / 基线先于改动 / lessons 增长上限与命中回写）。

## P1（本批实现——监督面从「流水账」升级为「看板」）

1. **`stats` 端点**：池总览（活跃/归档/用户条数、按状态、按对象域、occurrences Top、**疑似同题组**）。疑似同题=活跃未结条目标题 bigram 相似度配对（阈值 0.6，上限 8 组）——**只提示不合并**（V4 口径「向量自动并错丢信息」守住，合并永远在夜间代理/用户手里）。
2. **`lessons` 端点**：经验库 lessons.md 只读回显（64KB 帽）——SkillRefit `/lessons` 蒸馏，「夜间经验」第一次有监督面。
3. **面板（记忆板块·自我进化反馈节）**：顶部统计条（未结 new/ask/blocked、累计 fixed/wontfix、归档数、经验库条数、疑似同题提示）+「经验库」折叠小节；`FB_TARGET_LABEL` 补新四位中文（护栏/记忆/子代理/脚本—— taxonomy 批漏的客户端展示）。
4. 测试与版本：端点断言进 gaea-selfevo.test.mjs；gaea-selfevo 2.2.0、gaea-memory 1.8.0。

## P2（候选，未立项——要做的等令）

- **晨报生成器**：`stats` 喂晨报「给白天的话」的量化段（夜间代理组装，不改插件）。
- **经验库命中遥测**：lessons cue 命中回写已有晨报口径；再往要做结构化 telemetry（continual-harness 的 usage.events.jsonl 形态）——等有真实痛点再立项。
- **`/lessons` 面板编辑**（白天批合并同族时直接在面板改 lessons.md）——写链进 storages，走 gaea-selfevo 宿主半边新增受控行。
- **反馈→修复时效看板**（fixed 平均耗时、ask 积压天数）——数据都在 updatedAt 里，纯展示件。

## 不做（记档防重提，全文见 docs/gaea-selfevo-community-survey-2027-01-01.md）

- 运行时经验注入层（每步把经验喂进上下文）——那是 gaea-memory 的位置；反馈进上下文踩 V4 红线「反馈不是记忆永不进上下文」。
- 会话内自动精修驱动（turn-interval/compaction gate）——消费端已定谳 ZCode 夜间自动化；会话中自改 harness 干扰进行中任务。
- A/B 基准引擎全件与沙箱孩子晋升（Darwin Mode/DGM 全环）——夜间修复的 oracle 就是各域测试门 + 可复跑验证命令；单机无客观基准分数，自建用例库成本不配。
- 语义自动合并去重——并错丢信息，只做「疑似同题」提示。

## 验证口径（P1 批）

gaea-selfevo.test.mjs（stats/lessons 端点断言）→ gaea-memory 客户端 esbuild 重建 + panel-smoke memory 场景（带 `GAEA_SMOKE_NODE_MODULES`）→ 扳机重载后 `host-call gaea-selfevo stats` / `lessons` 真池活体 → check-plugin-versions（**提交后立即再跑**——守门对未提交状态恒绿的盲区今晚已撞两回）→ verify-all 全量（先重跑 build-patch-gis 压 GIS 漂移）。
