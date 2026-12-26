# Gaea V5.0.16 发布记录（2026-12-26）

**发版线**：自我进化主线开篇 + 旁车内存批 + 输入框恢复上游 + 文档第三次梳理。
自 V5.0.15（2026-12-23）以来的全部提交收口发版；**本线同时是「收敛期告别」（2026-12-25 用户令）后的第一条功能线**。

## 自我进化主线（M1+M2+M3 只读半边，当日立项当日落地）

- **采集**：新插件 `plugins/gaea-feedback`——`ai_feedback` 工具，父/子代理全预设可用；对象域 `target`（tool/skill/prompt/plugin/mcp/ui/workflow/model/other）+ `targetName` 两维定位，`kind` 含建议增/减/改；签名去重（同对象+归一化报错首行并入计数）、七条密钥形态脱敏、8KiB 体量闸、原子写、ID 形态闸；上下文程序附带不信模型自报（预设/会话/**根会话**，子代理沿 parentSession 上溯）。V4 `ai_feedback` 蒸馏 + 两条红线照守：**反馈不是记忆永不进模型上下文**（不挂 systemPrompt 不回灌）、**提不提模型自主**（不问用户不走确认卡）。状态机 `new/triaging/fixed/wontfix/blocked/ask`——`ask`=夜间代理拿不准留白天问用户（2026-12-25 用户令）。
- **消化**：ZCode 自动化「Gaea 自我进化·夜间反馈消化（每天00:30）」按 `docs/gaea-selfevo-night.md` runbook 跑。**口径（2026-12-25 用户纠偏）**：流程底线（开工前检/验证门/提交纪律/红线）严守，每条反馈修不修由夜间代理自主判断——真伪 + 值不值得两道关（与既定拍板冲突/收益不配成本 → wontfix 带理由；大改高风险 → blocked；拿不准 → ask 留白天问，理由进 resolution 面板可见）。提交落 `selfevo/<日期>` 本地分支（路径精确暂存），**永不 push、永不重启 3094**，合入主线由用户晨间下令。
- **监督面**：记忆板块新增「自我进化反馈」节（gaea-memory 客户端展示位 + gaea-feedback 只读路由 `/api/gaea-selfevo`：pool/reports/report）——夜间代理回写条目 JSON 与晨报文件，面板展开/刷新现读即见，零缓存零同步层。
- **首夜实弹（2026-12-26 00:30）**：3/3 消化——书架缓存修复（见下，fixed）；旁车孤儿 blocked（根因钉死宿主侧：热重载不关旧 stdio 管道，sidecar EOF 自退正常实测 exit=0，待白天拍板上游方向）；文学会话拿反馈通道当书稿记事本 wontfix（工具描述待补「只提工程/产品反馈」，白天做）。

## Go 旁车内存批（用户驱动「提高响应速度，减少内存使用」）

- 新包 `sidecar/internal/memcap`：进程内堆软顶 24MB + GC 目标 50（GOMEMLIMIT/GOGC 环境变量在场让位），三个 main（cost/proposal/wenxue）统一接线；cost+proposal SQLite 页缓存 8MB→2MB/连接、连接池 4→2。
- 实测：闲态 23.9–26.6MB → 15.6–18MB；带载 73MB 属负载水位非泄漏（帽住的是膨胀上限）。
- **判定留档**：Rust 重写与内置化两问均不立项——账本实测 95% 等待在 soffice 子进程冷启与外部 OCR（语言层零瓶颈，旁车启动 16ms），内置化会把重活请回 Node 宿主（dsh-ops 事故模式）；真正的速度杠杆是 soffice 常驻托管（待拍板第二批）。

## 书架接口缓存（夜间首跑修复，85cfda6）

- `GET /api/shelf` 每请求全量扫描坐实（p50 81ms / p90 1590ms 双峰），加 15s TTL 缓存 + 并发未命中排队合并，空根不缓存自愈新书可见性。活体实测 **1590ms → 2ms 量级**。

## 输入框恢复上游 DSH 样式（用户令）

- 撤 gaea-desktop 观感批的桌面规则（≥701px 强制 composer `min-height: 120px`），输入框回上游自然高度（52px）。手机档 72px 与 `data-gaea-phone` 重塑（12-19/12-22 手机线拍板件）不动。

## 工作空间文档第三次梳理

- 新增 `docs/archive/`：11 份零活引用文档移入（立项期设计单八份、被取代的 memory-2026-12-13、众神殿终稿后失引用两份）；两处活指路随迁改带 archive/ 前缀；docs 顶层 47→36。work/ 引荐扫描后仅归档纯台账件。详见 `docs/gaea-workspace-map-2026-12-20.md`「第三次整理」。

## profiles 在途回写（chore(profiles)，点名）

- `gaea-feedback` link + bundles 行（自进化采集件挂载）；依赖升级 dsh-genui 0.22.0 / dsh-bloom-theme 0.35.3 / dsh-context 0.100.0 与 exclude 调整（并行会话在途）；主补丁 wenxue 绑定改 **qwenox/qwen4-heretic**（用户设置面改，reasoningEffort high）与 dsh-context 0.100.0 行；主补丁注释行含自进化热重载扳机记录。

## 验证

- 单元：`scripts/host-smoke/gaea-feedback.test.mjs` 42/42（挂入 host-smoke 计划）；sidecar `go vet ./...` + `go test ./...` 全绿（新增 `TestShelfCacheMergesBursts`）。
- 面板冒烟：21 场景全套绿（memory 场景 47→54 断言）。
- 真机：探针 `scripts/gaea-feedback-probe.mjs` 主/子代理两档 + 活体去重 occ=2；IAB 面板渲染 + 截图；书架缓存活体 2ms。
- verify-all 22 步 123s、干净树 10/10（发版当日实跑，记录在 `.gaea/progress.md` 12-26 晨节；本行原写「见下节」而全文无此节——2026-12-26 勘误）。

## 已知未决（留白天拍板，不阻塞发版）

1. 旁车孤儿根因在上游 dsh-mcp-client（重载不关旧 stdio 管道）：向上游提 issue 或走宿主补丁线；
2. `ai_feedback` 工具描述补「只提 Gaea 工程/产品反馈」一句（重载扳机在主补丁注释行，随手做）；
3. soffice 常驻托管（响应速度第二批：recalc/doc_render 5–8s → 亚秒，模型中心第四张卡按需启停）待拍板。

## 勘误（2026-12-26 第二轮审计核对，原文保留、以本节为准）

- **监督面路由**不止三个端点：`/api/gaea-selfevo` 随 7c87f8b 入库的是 pool / reports / report / archive / restore / delete 六个动作 + 归档根 `archive/model|reports`；记忆面板有「已归档」页签、批量彻底删除、晨报勾选列表（`panel-smoke/memory.mjs`）。当时发布记录与交接只写了三个、这批零记录。
- **SQLite「2MB×2 连接」只对旁车 MCP 面**（`sidecar/main.go` 与 `cmd/gaea-proposal/main.go`）：两份面板 HTTP 面（`sidecar/httpface.go`、`cmd/gaea-proposal/httpface.go`）仍是 8MB×4（懒拉、按首击才起），hephaestus 的 `internal/db/database.go` 也是旧口径。
- **归档份数**：`docs/archive/` 11 份 = 立项期设计单 **8** 份 + 被取代的 memory 一份 + 失引用两份（原文写「七份」，算不平；`docs/gaea-workspace-map-2026-12-20.md` 同步更正）。
- **验证数字**：「gaea-feedback 42/42」「memory 场景 54 断言」是中间状态的数——随同一提交入库的测试文件当时已有 53 个断言点、memory 场景约 74 个；审计后的实跑值见 `.gaea/progress.md` 12-26 节。
- **已知未决 2**（工具描述补「只提 Gaea 自身的工程/产品问题」）发版当日没做，2026-12-26 审计已做（随 `plugins/gaea-feedback` 修复批入库）。
