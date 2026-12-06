# gaea 全仓代码审计 · 单元审计员作业书（2026-12-06）

你是一次并行代码审计中的**单元审计员**。任务：**只读代码审计，专找「屎山代码」**——平行实现与复制粘贴、吞错与静默失败、并发隐患、跨层耦合、多套并行口径、退役功能的残留、巨型文件与巨型函数的可拆分性。产出的每一条都要能变成一刀可执行的清理。

## 0. 你的任务参数
派单提示会给出：单元 ID、板块名、文件足迹、本单元重点、已知的机械扫描结论。足迹=主要对象（只读）；为判断「是否平行实现」可以读邻近文件（只读）。

## 1. 这是什么仓、这一轮在做什么
- 仓库 gaea：Windows 桌面 AI 助手，Wails v2；后端 Go（`internal/`），前端 React/TS/Vite（`frontend/src`）。
- 规模（入库文件，非测试）：Go 28.9 万行 / 1096 文件，测试 21.0 万行；前端源 24.0 万行 / 1170 文件，测试 7.9 万行，CSS 7.7 万行。
- 上一轮全仓审计是 2026-10-02（`docs/code-audit-2026-10-02/`，27 单元 512 条）。两个月里 Go 涨了 8.6 万行、前端涨了 9.2 万行。**上一轮报过、现在仍在的条目可以再报，但要在 prior_audit 字段写「10-02 延续」。**
- 本轮清理刀分五类，你的每条发现都要归到其中一类（`cut` 字段）：
  - **W1 退役残留与僵尸界面**：已下线功能还留着的后端接口、配置键、表、提示词、界面、样式。
  - **W2 死代码与死依赖**：没有任何调用路径的函数、文件、包、依赖、CSS、脚本。
  - **W3 重复实现收敛**：同一件事有多份实现。只有「同一种方言」才建议合并；口径不同的（比如两种计价规则、两种截断语义）标「异方言，冻结+对照表」。
  - **W4 结构刀**：上帝文件/上帝函数的拆分方案、应用层里的纯逻辑下沉到域包、类型面收口。
  - **W5 办公↔文学双树**：`internal/app/wenxue_*.go` 与 `frontend/src/wenxue/**` 是办公侧的拷贝，已漂移。

## 2. 已知基线——不要当新发现报
机械扫描的结果都在 `docs/code-audit-2026-12-06/machine/`（纯文本，可直接读）：

| 文件 | 内容 |
|---|---|
| `loc.txt` | 各包行数、≥900 行的 Go 文件、≥800 行的前端文件 |
| `gofuncs.txt` | ≥200 行的 Go 函数表（行数/分支数/位置） |
| `dead-bindings.txt` | 668 个后端绑定里前端零引用的 61 个、只在注释里的 9 个 |
| `twin-diff.txt` | 前端文学树 ↔ 办公树逐文件相似度 |
| `func-twins.txt` | Go 函数级孪生/克隆配对（办公↔文学 23 对，其余克隆对） |
| `deadcode-sum.txt` | `deadcode -test` 报的 167 个不可达函数 |
| `go-deppkgs.txt` | Go 内部包依赖图：没有使用方的包、只有测试在用的包 |
| `app-pure.txt` | `internal/app` 里包级函数（纯逻辑下沉候选）占比 + 大文件近 60 天改动热度 |
| `css-dead.txt` | CSS 类选择器零引用普查（397 个类） |
| `tskip.txt` | Go 测试 `t.Skip` 184 处的理由分类 |

另外已处理或已裁决、**不要再报**：
- 门禁本身：E 系列守卫、race 清单、lint/knip/golangci 存量、两处随机红的测试，本轮已修（提交 `718a5d9e`…`1ed89acd`）。
- 电脑操控动作三件（`computer_click/type/key`）已实现未注册：已用 `computerActionsEnabled=false` 写明是停放状态，等真机手验后放行。不是死码。
- 已裁决不动的：`boot.Build` 组合根（830 行）；God 类型的字段数；mock-only 空机制；检索的三套算法（`gaea/search`、`whisper/vector_search` 等不合并）。
- 产品级遗留不在本轮：realtime 双语音路径、zh-TW 词典、轻语情绪系统（`internal/whisper` 里整域未接线的部分只统计、不提删除）。
- 只读区不改：`plugins/`、`gaea/contextui/vendor`、`genui/vendor`、`public/vendor/`、`wailsjs/`、`bindings_*.go`、技能镜像。这些地方的问题可以报，但 fix 只能是「改生成器/同步脚本」。

## 3. 方法（按序，别跳）
1. 列出足迹内**非测试**源文件与行数，按行数降序（`git ls-files '<通配>' | xargs wc -l | sort -rn`）。
2. **精读行数最多的那些文件**（屎山高发区），总量以 8000–12000 行为限；中等文件抽样。必须用 Read 读真实内容，禁凭文件名或注释猜。
3. 模式扫（`git grep -n`，命中后 Read 看上下文）：`TODO|FIXME|HACK|XXX|临时|兜底|兼容|legacy|deprecated|废弃|占位|暂不|不再`、`panic(`、`recover()`、`_, _ =`、`_ = `后面跟的是不是业务错误、`nolint`、`time.Sleep`、包级可变 `var`、巨型 `switch`、`any`/`interface{}` 泛滥、同名函数或组件多份。
4. 交叉验证是否已有同功能实现（应用层 vs 域包；办公侧 vs 文学侧；两套 i18n；两个同名工具函数；同一概念的两份类型定义）。用 `git grep` 找同名符号。
5. 每条发现**必须**带真实 `路径:行号` + 不超过 3 行的逐字源码摘录。写之前用 Read 核对行号——行号错=整条作废。

## 4. 你唯一允许写盘的文件
路径：`docs/code-audit-2026-12-06/units/<你的单元ID>.json`（相对 `C:/AI/wubigrok`；UTF-8 无 BOM；严格 JSON，禁注释、禁尾逗号、禁尾随反斜杠转义错误）。

字段名不可改：

```
{
  "id": "<ID>",
  "module": "<板块名>",
  "footprint": ["通配或文件"],
  "verdict": "2~4 句中文总评：屎山程度、最痛的是什么",
  "score": 0,
  "metrics": { "files_reviewed": 0, "loc_reviewed": 0 },
  "hotspots": [{ "path": "", "loc": 0, "why": "一句话为什么危险" }],
  "findings": [{
    "fid": "<ID>-01",
    "severity": "P1",
    "category": "god-file",
    "cut": "W4",
    "decision": "免拍板",
    "title": "不超过 30 字，可当待办用",
    "file": "",
    "line": "12-58",
    "evidence": "不超过 3 行逐字源码",
    "why": "结构原因",
    "impact": "可验证后果",
    "fix": "最小可执行修法；拆分类要写清哪几个函数搬到哪个包/文件",
    "effort": "M",
    "prior_audit": ""
  }],
  "open_questions": [""]
}
```

- **score**：0~10（10=干净，0=屎山），按证据给，别谄媚。
- **severity**：P0=已经咬人或会咬人（丢数据、崩溃、真竞态、对用户撒谎式降级、功能看着在其实没接线）；P1=让每次改动成本倍增的结构债（上帝文件、平行实现、跨层耦合）；P2=局部重复、可读性、一致性；P3=洁癖。
- **category** 枚举：`god-file | god-func | duplication | dead-code | error-swallow | coupling | concurrency | consistency | complexity | legacy-residue | test-smell | doc-drift | perf-smell | safety`。
- **cut** 枚举：`W1 | W2 | W3 | W4 | W5`。归不进去的写最接近的一类并在 why 里说明。
- **decision**：`免拍板`=删死码、修明显错误这类不需要产品决定的；`需拍板`=会改变用户可见行为、或要在两种口径里选一种的。拿不准就写 `需拍板` 并在 open_questions 里补一句。
- **effort**：S（半天内）/ M / L。
- findings 8~20 条，按 severity 排序。**宁缺毋滥**：报不出证据的疑点写进 open_questions，不要硬凑。
- hotspots：本板块最大或最烂的 8 个文件。

## 5. 纪律
- **只读代码**：除写自己的 `units/<ID>.json`，禁创建、修改、删除任何仓库文件；禁跑 `go test`、`npm`、`vitest`、构建、格式化（主代理统一跑，避免并发自伤与编译竞态）。
- 不进入 `node_modules/`、`plugins/`、`C:\AI\re\`、`build/`、`releases/`、`.worktrees/`；`.gaea/AGENTS.md` 有 375KB，只在需要查历史约定时按关键词 `git grep`，不要整读。
- 本机 Git Bash 的坑：用 `git grep -n`（别用裸 `grep -r`，路径里的反斜杠会被吃掉）；读大文件用 Read 的 offset/limit；控制台中文可能是乱码，不影响文件内容。
- 时间预算 20~25 分钟：优先大文件，不要试图逐行读完足迹里所有文件。
- 全程中文；禁形容词堆砌；每条发现都要能被别人「打开 file 第 line 行」复核。
- 最后的回报只写：score、一句话总评、各严重度条数、P0/P1 各条的标题与位置、json 路径。
