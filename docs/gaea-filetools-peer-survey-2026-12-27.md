# 文件工具同类调研结论（2026-12-27）

用户令「现在正在测试，你先进行一轮同类产品调研」。范围按「同类 agent 产品的文件工具族（读 / 改 / 写 / 列 / 搜 / 命令行 + 安全护栏）」定：对照 Gaea 旁车七件（`read_file` / `edit_file` / `write_file` / `list_files` / `file_search` / `move_file` / `bash`，只在造价 / 方案两预设开放）找差距、蒸馏优点。**本文只做取舍，不动代码**；立项与否见文末「蒸馏清单」。

## 0. 材料与可信度

取证稿在 `docs/research/filetools-peers-2026-12-27/`（内部件，含真实会话证据，不是对外稿）：

| 取证稿 | 覆盖 | 主代理抽核 |
| --- | --- | --- |
| `baseline-gaea-seven-tools.md` | 七件现行形态（`tools/list` 实测 + 源码） | 全部（实测与读码） |
| `claude-code.md` | Claude Code 内置工具族 | 六条关键原话 ✓ |
| `dsh-upstream-fs-tools.md` | DSH 上游 rc.4 文件栈（含 glob 根因勘误） | 读源码 + 复现量具 12 组 ✓ |
| `mcp-file-servers-windows-cjk.md` | MCP filesystem / Desktop Commander / Serena + Windows·CJK 工程事实 | 官方文档原句 ✓ |
| `codex-gemini-cli.md` | Codex CLI、Gemini CLI | 本次四条 ✓（Gemini glob 的 `path.join(searchDir, pattern)` + `cwd: searchDir`；Gemini `detectOmissionPlaceholders` 与 `'rest of methods'` 模式；Codex「Remaining child processes stop when the foreground command exits.」与「Use the native Windows sandbox by default.」），其余未抽核 |
| `open-source-cli-harnesses.md` | opencode / Aider / Goose / Crush / Kimi CLI / Qwen Code | 一条 ✓（opencode 文档 edit「the old text must match exactly once unless `replaceAll` is true」）；**两条源码级引语未抽核**（edit 的空白 / 弯引号兜底梯、前台超时转后台——原源路径当日重抓 404），本文不单独立据 |
| `editor-agents.md` | Cline / Roo Code / Cursor（文档已迁 Grok Build）/ Zed / Continue / Windsurf→Devin / Trae / Amp | 未抽核（引语带源码文件路径，可按稿内代号复核） |

三条调研途中钉出的工程事实：① 上游 glob 的「中文路径缺陷」实为 **cwd 锚定缺陷**（rg 的 cwd = 会话目录、带目录段的 pattern 按 cwd 锚定，`path` ≠ 会话目录即恒空；纯 ASCII 同样零命中），量具 `scripts/upstream-glob-anchor-repro.mjs`；② 旁车 `list_files` 的 pattern 相对 `path` 匹配，语义本来就是对的，Gemini 的做法与我们同路；③ Node glob 库的「中文路径列不出」通常是反斜杠转义与路径格式问题，不是 CJK 字符本身。

## 1. 横向对照：各维度上同行怎么做、我们怎样

**读取**。同行共识是「行号 + 分页 + 单次上限 + 超限告诉模型下一步」：Claude Code 按 token（≥25,000）分页并给 offset/limit 与改用 Grep 两条出路，Cline / opencode 是 2,000 行 + 48–50KB 双帽且「截断提示钉在头尾」，DSH 上游尾标给确切续读 offset。我们：`read_file` 行号前缀、`offset` 正负翻页、96KB 字节帽、标题锚定节读、超长单行字节窗口、GB18030 / UTF-16 解码——**分页与续读这一档不弱于任何一家，编码一档强于多数**（Claude Code、opencode 直接拒非 UTF-8）。差在：上限按字节不按 token；图片不直出（指路 `ocr` / `vision`，这是刻意分工）。

**编辑**。同行的三条主线：唯一匹配硬闸（全员）；匹配失败后的**兜底梯**（Aider 前导空白容忍 + `...` 展开、Crush 空白归一、Roo 带窗模糊匹配）；失败回执带**自修正材料**（Aider「Did you mean」+「REPLACE 已在文件里」、opencode / Crush 的 miss 诊断）。先读后改：Claude Code 强制、Crush / Qwen 把「读过但被外部改动」做成硬错误。行尾：Cline 明做（读是 LF-only、编辑归一到文件自身 EOL，源码注释），opencode / Crush 是同类做法（未抽核）。我们：精确串替换、找不到时点名最接近候选行号、可选 CAS（`expected_revision`）、编码与行尾保持、insert / append 模式。**CAS 与编码保持领先**；差在：没有「new_string 已在文件里 → 可能已应用过」检测，失败回执只给候选不给下一步；CAS 是可选项、不带就没有任何保护。

**写入**。同行对「模型自己把内容丢了」都有第二信号：Gemini 的 `detectOmissionPlaceholders`（「rest of methods」「unchanged code」这类占位直接拒），Roo 用必填 `line_count` 查模型端截断。我们：`write_file` 有相邻重复行 + 短行的退化内容拦截（`allow_repeats` 放行）、`"absent"` 仅新建、临时文件 + 原子替换。**重复行一档已有**；差在：省略占位符一档没有。

**列目录与搜索**。Claude Code 的 Grep 有三种输出模式（仅文件名 / 内容 / 计数）与 multiline，尊重 `.gitignore`，Glob 按修改时间排序、超限带截断标记；DSH 上游 glob 超限落 spill 文件；opencode（文档口径）把 grep / glob 的审批资源定为 pattern 而非路径。我们：`list_files` 语义正确（相对 `path`、`**` 递归、junction 不跟随），`file_search` 字面量直搜 + docx / pdf 转文本 + 自动跳过噪音目录 + 行号汇总。**中文与编码一档是同行普遍空白**（多数只做 BOM 嗅探）。差在：`list_files` 不跳 `.git` / `node_modules`、没有 depth；`file_search` 没有输出模式与上下文行、不给正则（指路 bash grep 是刻意的）。

**命令行**。同行的四个共同件：前台超时上限 2–10 分钟；**大输出落盘 + 只回预览与路径**（Claude Code、opencode、Goose、DSH 上游 pwsh 的 spill 全是这一套）；退出码语义（Claude Code 把 grep / find / diff 的 exit 1 认作正常）；进程树收尾（DSH 上游、Codex 都是 Job Object，Codex 文档明写「前台命令退出即收子进程树」）。进阶件：前台超时**转后台**而不是杀（opencode / Crush / DSH 上游 pwsh `promoteOnTimeout`）。我们：Git Bash、超时收整棵进程树（Job Object，2026-12-27 修好）、128KB 写时封顶保头尾、递归删除硬闸、退出码如实。**进程树与危险删除两档已到位**（硬闸是多数同行没有的内置件）。差在：截断只给头尾、不落盘全文；grep 的 exit 1 没有注记；没有后台。

**护栏**。Codex 的权限 profile 默认红线（`.git` / `.aws` 只读、`**/*.env` deny、网络默认关）；Kimi CLI 的 `is_sensitive_file` 直接拒读凭据类文件；Crush 双向闸（读出脱敏、写入明文密钥拒）；Roo 把「工作区外读写」做成显式子开关且默认关。我们：凭据围栏在**读面**（目录段 + 文件名精确表 + 后缀表）、会话目录围栏、POSIX 根路径闸；`bash` 描述明写 `NO sandbox`（V5 默认权限面，用户拍板）。**读面围栏已有**；差在：写侧没有明文密钥检测。

**可撤销**。Claude Code 每轮 prompt 自动 checkpoint（诚实声明 Bash 副作用不追踪）；Gemini / Roo 用影子 git 仓做可撤销写（不碰项目自己的 git）；恢复都只回文件不动对话。我们：只有 `move_file` 覆盖正式交付面 Office 件时留快照到 `.gaea/versions/`。**这一档是空白**。

**回执形态**。Cline「截断提示与恢复指引一体出」、opencode 读失败给 did-you-mean。我们：2026-12-27 自测批已做「⚠ 参数已钳制」、同类硬伤聚合 + 明细落文件、三旁车回执带耗时、`read_file` 尾标注明下一步。**这一档刚补齐，不弱**。

## 2. 差距分档

**已有且不弱（不再做）**：分页续读与编码保持、CAS、进程树收尾、递归删除硬闸、读面凭据围栏、回执钳制提示、`list_files` 的锚定语义、噪音目录跳过（`file_search` 侧）。

**真缺口（按收益 / 成本排序）**：

1. **编辑失败回执缺「自修正材料」**——多家共识里最便宜的一条；我们只报候选行号。
2. **截断不落盘**——bash / 搜索输出超帽只给头尾，同行一律落盘给路径。
3. **省略占位符拦截缺位**——退化内容只拦重复行。
4. **`file_search` 没有输出模式与上下文行**；**`list_files` 不跳噪音目录、没有 depth**。
5. **读后被外部改动无任何提示**——CAS 可选，不带就是裸写。
6. **工具描述层几句缺位**——bash 是 Git Bash（重定向写 `/dev/null`、别用 cmd 语法）；grep / find 的 exit 1 属正常。
7. **写侧明文密钥检测**、**通用 checkpoint**——两条大的，见待拍板。

## 3. 蒸馏清单

### 做（建议立一批「文件工具蒸馏批」，全在旁车 Go，造价 / 方案两预设受益）

| # | 条目 | 做法 | 依据 |
| --- | --- | --- | --- |
| D1 | `edit_file` 失败回执自修正材料 | 找不到时除候选行外加两句：`new_string` 已在文件里 → 「可能已应用过，请回读确认」；命中多处 → 「加更多上下文或改用 `replace_all`」。同一路径连续 3 次失败加「换写法」提示 | Aider / opencode / Crush / Cline |
| D2 | 省略占位符拦截 | `write_file` 的 `content` 与 `edit_file` 的 `new_string` 命中「...」「rest of …」「余下同上」类占位即拒并指路补全 | Gemini `omissionPlaceholderDetector`、Roo `line_count` |
| D3 | 大输出落盘 + 路径 | `bash` 输出超帽时全文落临时文件、回执给路径与头尾预览；`file_search` 达 `max_hits` 同款 | Claude Code / opencode / Goose / DSH 上游 spill |
| D4 | 搜索与列目录的小件 | `file_search` 加 `mode`（files / count / content）与 `context_lines`；`list_files` 默认跳 `.git` / `node_modules`（与 `file_search` 同一张表）+ 可选 `depth` | Claude Code Grep 三模式、MCP filesystem `directory_tree` |
| D5 | 读后被改动的提示（提示级，不拦） | 旁车进程内记「上次读到的 revision」，`edit_file` / `write_file` 不带 `expected_revision` 时比对当前 sha，变了在回执加「文件在读后已被改动」 | Crush / Qwen 的 mtime 对账、DSH 上游可插拔策略 |
| D6 | 退出码与方言两句 | `bash` 回执对 grep / rg / find / diff / test 的 exit 1 注「无匹配属正常」；描述补一句 Git Bash 语法与 `/dev/null` 重定向 | Claude Code 良性白名单、Kimi / Goose / Qwen 的 Windows 专项 |

### 不做（与既有拍板冲突，或我们本来就更强）

- **写域 roots confine**（Roo / Cursor 的工作区外开关）：V5 写域口径已拍板「绝对路径直通，只留会话件围栏」——不重提。
- **非 UTF-8 拒改**（Claude Code / opencode）：我们做编码保持，是更强的能力，不退。
- **后台任务 / 常驻 shell / 前台超时转后台**：旁车是 MCP stdio 无跨调用状态；要后台走宿主侧（上游有 tool-jobs；换挂常驻 pwsh 是批次 C 待用户项）。
- **图片直出**：`read_file` 指路 `ocr` / `vision` 是刻意分工。
- **token 级上限**：旁车不知模型的 tokenizer，字节帽保守即可。
- **回收站**：删除只经 `bash rm`（有硬闸）与 `move_file`，量小，不立项。
- **工具描述 eval 反馈环**：已有 `ai_feedback` + 夜间自进化，不另建。

### 待拍板（涉及用户决定，不自行处置）

1. **写侧明文密钥拦截**（Kimi / Crush）：读面围栏已有；写侧要拦就得定模式表，造价 / 方案文档里「密码：」「账号：」字段多，误伤面要先量。
2. **通用 checkpoint / 影子 git**（Claude Code / Gemini / Roo）：现在的 `.gaea/versions/` 只管 Office 件覆盖；做通用的要定范围（整个工作空间还是只在 `交互文件/`）、保留份数、与 `.gaea/versions` 的关系。
3. **read-before-edit 强制**：D5 先做提示级；要不要升成硬错误看提示级的活体反馈。
4. **默认权限面 / 沙箱**：Codex 式「默认红线清单」归批次 C「全 V5 默认权限面保持还是编程预设改 `workspace-write`」那一项，不在这里另开。

## 4. 上游侧（不在本清单内，已有去处）

- 上游 glob 的 cwd 锚定缺陷：其余预设（编程 / 文学 / 聊天）同病，处置待用户；对外报障稿在 `docs/upstream-issues-drafts-2026-12-27.md`（U1）。
- 上游 read / edit / glob 的功能缺口（续读 / 尾读、候选行号、不列目录）：切换决定不变，旁车七件在我们手里。
