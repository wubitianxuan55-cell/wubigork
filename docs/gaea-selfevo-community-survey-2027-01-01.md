# 社区自我进化件调研——对照 Gaea 进化插件线（2027-01-01）

> 背景：用户令「已经在迭代优化了……参考调研社区其它自我进化插件」。口径按长期规矩（community-plugins-first）：立项前盘三处（官方内置件→社区件与市场→V4 资产），没有现成件也不自研，不采用的件也要出蒸馏清单。本轮盘了 **DSH 生态市场（npm）×3、Claude Code 插件生态 ×3、开源进化框架 ×3、学术源流 ×3**。

## 一、DSH 生态（同基座！npm 目录可直接装）

### 1. `dsh-continual-harness`（jasen215，MIT，0.3.4，23 测试文件/287 用例）——最接近的同类件，DSH 原生

「continual harness self-evolution」：agent 持续沉淀与精修可复用的 prompt notes / memories / skill contracts / subagent specs，小步证据化编辑 + 自动精修门 + 回滚。受 PrimeIntellect **prime-agent** 启发。

- **ESP 协议**（Experience Solidification Protocol）：`harness_state.json` 四类条目（prompt/memory/skill/subagent，id/kind/version/content/updatedAt）+ 追加制 `refinements.jsonl` 历史 + `harness/refined` 事件；任何 DSH 插件可经协议读写，本包是参考实现。**注意：它把经验每步注入模型上下文（digest 去重、按相关度排序、每类上限 6 条）——这在我们线里是 gaea-memory 的位置；gaea-feedback 守的是 V4 红线「反馈不是记忆永不进上下文」，采集与注入分属两件，我们不合并。**
- **治理三闸**：影响最小化（update/delete 必须一行 reason；`maxEntryGrowth` 0.5 单次提交增长上限）、合法性硬拒（`base_system_prompt` 与 protected 条目不可改；local 精修期间 global 只读）、必要性软门（被评审否掉的计划根本不落盘）。每次提交可按 id 回滚。
- **显式 A/B 基准**（最精的部分）：冻结用例 → **参照快照必须在改动前采**（改后采则 delta 不可证明）→ 候选=参照+恰好那一次精修（漂移/多改的候选直接拒，`benchmark:run:candidate-delta`）→ 两侧跑同样冻结用例 → **裁决由代码算**（score.ts，passThreshold 60 / 零回归容忍 / 失败格上限 0），不是模型说了算。
- **自动精修驱动**：每 25 轮 / 压缩结束触发，20 分钟冷却 + 重入卫；`requireGlobalApproval` 保守模式可选；skill 类默认受自动路径保护（protectedKinds），落盘为真 SKILL.md 束带出处元数据。
- 挂载一行（npm 包 + dsh.bundle），peer 范围卡兼容门。

### 2. `ocsi-dsh`（abogartz，0.1.8）——`opencode-self-improvement` 的 DSH 外接适配器

opencode-self-improvement 家族（另有 Pi / oh-my-pi 适配器）。其 **Darwin Mode**：「冻结模型，进化 harness——变异 agent harness 的 policy，每个孩子跑在沙箱里，只有确定神谕（deterministic oracle）上打赢父代的孩子才被晋升」——DGM 模式的产品化。

### 3. `dsh-mnemon` / `dsh-mnemon-source-skills`——DSH 记忆件（记忆侧，非进化循环；我们的对应物 gaea-memory 已覆盖）

## 二、Claude Code 插件生态

### 4. `kolezka/self-improvement-loop`（MIT）——后台评审 + 人审台

后台评审会话 → 找反复出现的教训 → **起草技能/钩子/规则/子代理的改动供人审**（web 控制台/原生面板看 diff、采纳或拒绝，「Keep what helps. Reject what doesn't」）；`learned/` 本地仓；**工件使用追踪 + 反馈评分，会标记失火的钩子**（教训有没有真在起作用，可观测）。

### 5. SkillRefit——技能从纠错中学习，`/lessons` 命令看它学到了什么

### 6. `rasputinkaiser/self-improvement-plugin`——「Memory Fabric」：自校验、记忆健康检查、把既有教训匹配到新任务

（社区共识实践：团队级教训进仓库内 CLAUDE.md/AGENTS.md，个人级进本地文件，机器特定项进自动记忆——与我们 lessons.md（本机）/runbook（入库）双层同构。dev.to 六个月实战总结三条——「状态文件胜过状态库、工具 allowlist 当安全机制、子代理返回值当数据」——三条我们都已在守。）

## 三、开源进化框架（重型机械，参考不搬）

### 7. DGM / Darwin Gödel Machine（Sakana，jennyzzt/dgm 开源）——agent 改自己的代码，**变体档案库 + 经验实证验证**（SWE-bench 打分），开放式探索保留「垫脚石」不走纯爬山。SWE-bench 20%→50%。
### 8. OpenEvolve（AlphaEvolve 开源实现）——LLM 变异 + 评估器打分 + MAP-Elites/岛屿种群 + 程序档案库。
### 9. 学术源流：Voyager（技能库生长）、ExpeL（成败轨迹都提 insight）、Reflexion（失败反思入 episodic 缓冲重试）。

## 四、蒸馏结论

**我们独有的、社区没有的**：夜间消化 runbook（两道关+验证门+分支纪律）、晨报/白天问状态机、用户裁决回流（daytimeAnswer→new）、条目级签名去重与脱敏、密钥脱敏红线「反馈不是记忆」。社区件要么是会话内自动精修（continual-harness 的 driver——2026-12-25 用户定谳「用 ZCode 自动化，不在 Gaea 内造」，且会话中改 harness 干扰进行中任务），要么是人审台（kolezka——我们的晨报+面板同构），要么是无用户的自动进化研究环（DGM/OpenEvolve——有客观神谕才有意义，我们单机无 SWE-bench 类 oracle）。

**本批已采纳（落 runbook，2027-01-01）**：
1. **评估器说话**（DGM/OpenEvolve/continual-harness 共同点）：resolution 必须带可复跑的验证命令原样，不只写「通过」→ runbook §1.4 + 自动化 prompt。
2. **基线先于改动**（continual-harness benchmark 的 capture-reference 纪律）：修前先固定复现基线，修后同命令复跑 → runbook §1.2。
3. **增长上限与命中回写**（maxEntryGrowth / kolezka usage 追踪）：lessons.md >30 条白天合并淘汰；教训 cue 命中在晨报写明 → runbook §1.6。
4. **对象域=harness 组件模型**（ESP 四类 + harness² 八件套并集）：ai_feedback target 扩 guardrail/memory/subagent/script 四位，工具描述教对号入座 → 本批已落（122 断言全绿）。

**明确不搬（记档防重提）**：
1. **运行时经验注入层**（ESP projection 每步注入）——那是 gaea-memory 的位置；反馈进上下文踩 V4 红线。
2. **会话内自动精修驱动**（turn-interval/compaction gate）——消费端已定谳 ZCode 夜间自动化；会话中自改 harness 干扰任务。
3. **A/B 基准引擎全件**（冻结用例库/快照/格子执行器）——夜间修复的 oracle 就是各域测试门 + 可复跑命令；单机自建用例库成本不配。
4. **沙箱孩子+神谕晋升**（Darwin Mode / DGM 全环）——无客观基准分数，晋升判据会退化成自我报告。
5. **`/lessons` 用户面板**（SkillRefit）——候选未立项：lessons.md 现只有夜间先验一个读方；要暴露给用户时在记忆面板「自我进化反馈」节加一节即可（待用户要）。

**同构印证（不改，记账）**：盘真源=文件（core.js 坏文件跳过 ≈ storage corruption degradation）；全局写入留人审（晨报合并口令在用户手里 ≈ requireGlobalApproval 保守档）；git selfevo/* 分支 ≈ 回滚按 id（我们按提交号）；wontfix/blocked 永不删除 ≈ DGM 档案库保留垫脚石。
