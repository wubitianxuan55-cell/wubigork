# Claude Code 内置工具族——取证稿

- 调研日：2026-12-27（现行官方文档口径）
- 取证：一路只读子代理通读官方文档与工程博客；主代理对其中六条关键数字 / 原话做了独立抽核（标 ✓ 的是主代理用 WebFetch 重抓官方页、与原句逐字对上的；其余为子代理摘录、未逐条复核）
- 用途：`docs/gaea-filetools-peer-survey-2026-12-27.md` 的对照材料之一

来源代号：[T] 工具参考 https://code.claude.com/docs/en/tools ｜ [EV] 环境变量 https://code.claude.com/docs/en/env-vars ｜ [P] 权限 https://code.claude.com/docs/en/permissions ｜ [SET] 设置 https://code.claude.com/docs/en/settings ｜ [S] 沙箱 https://code.claude.com/docs/en/sandboxing ｜ [H] hooks https://code.claude.com/docs/en/hooks ｜ [C] checkpoint https://code.claude.com/docs/en/checkpointing ｜ [SU] 安装 / Windows https://code.claude.com/docs/en/setup ｜ [WT] 工程博客·写工具 https://www.anthropic.com/engineering/writing-tools-for-agents ｜ [CE] 工程博客·上下文工程 https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents ｜ [BP] 最佳实践 https://code.claude.com/docs/en/best-practices

## 1. 工具清单与参数

- 内置工具 60+ 个：Read / Edit / Write / Glob / Grep / Bash / PowerShell / NotebookEdit / Agent / AskUserQuestion / WebFetch / WebSearch / Monitor / REPL / TodoWrite / Task* / EnterWorktree / ExitWorktree / ScheduleWakeup / EndConversation 等；已移除 SendFeedback（2026-12-07）、TaskOutput（v2.1.277，改用 Read 读输出文件）—— [T]
- Bash：`run_in_background: true`、`timeout`（毫秒，受默认 / 上限环境变量约束）—— [T]
- Read：路径 + `offset`/`limit` 分页；v2.1.296+ 有 `allow_large: true`（一次读完或读长行段，按剩余上下文窗口量）—— [T]
- Edit：`old_string`/`new_string` 精确串替换，`replace_all: true` 全替 —— [T]
- Grep：三种输出模式 `files_with_matches`（默认）/ `content` / `count`；`multiline: true` 跨行 —— [T]
- NotebookEdit：`replace`（默认）/ `insert` / `delete`，按 `cell_id` 定位 —— [T]
- Agent：`tools`/`disallowedTools` 都不填=继承；disallowed 优先 —— [T]

## 2. 读取限制（Read）

- ✓ 返回内容自带行号：「The Read tool takes a file path and returns the contents with line numbers.」
- ✓ 单次「One Read call returns up to a token limit. To change the limit, set the `CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS`」（该限「is at least 25,000 tokens」）—— [T][EV]
- ✓ 超限两种行为：返回首页并带「a `PARTIAL view` notice saying how much of the file it received」，或「an error telling it to read a portion with `offset` and `limit`, or to search for specific content with Grep instead」—— [T]
- ✓ 图片：「Images: PNG, JPEG, GIF, and WebP files are returned as visual content that Claude can see, not as raw bytes.」；「Read refuses an image file larger than 128 MB」—— [T]
- ✓ PDF：短的整读；「For PDFs longer than 10 pages, it reads in ranges with a `pages` parameter」（一次至多 20 页），需 poppler `pdftoppm` —— [T]
- ✓ 二进制：「Read refuses a file whose extension it treats as binary, such as `.xlsx`, `.parquet`, `.heic`, or `.zip`.」—— [T]
- 固定行数默认值（旧版 2000 行）、行宽截断规则：现行文档未查到；非 UTF-8 文件的 Read 行为：未查到（官方只写了 Edit / Write 侧）

## 3. 编辑语义

- ✓ 先读后改：「Claude reads the file in the current conversation before editing it, and a read cut short with a `PARTIAL view` notice doesn't count.」；Opus 4.6 / Haiku 4.5 及更早模型一律强制；更新的模型在「读了也不会弹权限确认」时才可跳过；单文件、无管道的 `cat`/`nl`/`head`/`tail`/`sed -n 'X,Yp'`/grep 族查看可满足 read-before-edit —— [T]
- ✓ 唯一匹配：「`old_string` must appear exactly once. When it appears more than once, Claude either supplies a longer string … or sets `replace_all: true` to replace them all.」—— [T]
- ✓ 非 UTF-8：「The Edit, Write, and NotebookEdit tools refuse to change a file that isn't valid UTF-8」（带 UTF-16 BOM 可放行；Windows-1252、Shift-JIS、二进制拒改）；非 UTF-8 场景官方引导走 Bash 原地改 —— [T]
- Write：覆盖已存在文件同样先读；新文件豁免 —— [T]
- 文件被外部修改后的 mtime 校验、CRLF / 缩进保持策略：官方文档未查到

## 4. Glob / Grep

- ✓ 「Grep is built on ripgrep and uses ripgrep's regex syntax.」；「Grep respects `.gitignore`, so gitignored files are skipped. To search a gitignored file, Claude passes its path directly.」—— [T]
- ✓ 「Glob doesn't respect `.gitignore` by default, so it finds gitignored files alongside tracked ones.」（可用 `CLAUDE_CODE_GLOB_NO_IGNORE=false` 切换）—— [T]
- ✓ Glob 结果：「Results are sorted by modification time and capped. If the cap is hit, Claude sees a truncation flag」（上限具体数字未查到）—— [T]
- ✓ Grep 输出模式：「`files_with_matches`: file paths only, no line content. This is the default.」；「`count`: number of matching lines per file, followed by a total across all matching files.」—— [T]
- head_limit 默认值、二进制跳过、超时：现行文档未查到
- 现文档写 macOS / Linux / WSL 上 Glob 与 Grep **默认缺席**，由 Bash 内嵌 `bfs`/`ugrep` 用 `find`/`grep` 顶替；可用 `--tools` 恢复 —— [T]

## 5. Bash

- ✓ 超时：前台默认「two minutes out of the box」（`BASH_DEFAULT_TIMEOUT_MS`），上限「ten minutes out of the box」（`BASH_MAX_TIMEOUT_MS`）—— [EV]；后台命令 30 分钟、至多 2 小时 —— [T]
- ✓ 输出：成功「Inline up to roughly 30,000 characters by default.」（`BASH_MAX_OUTPUT_LENGTH` 30,000 默认、最大 150,000）；失败「Inline up to roughly 10,000 characters. Past that, a head-and-tail excerpt of that size, with no file path」；输出超 5 GB 杀进程；输出文件 64 MiB 后截断、预览 2,000 字符 —— [T][EV]
- ✓ 退出码：「A command that exits 1 counts as a valid result for the Bash tool only when Claude Code recognizes exit code 1 as a benign outcome for that command: `grep`, `rg`, `egrep`, `fgrep`, `find`, `diff`, `test`, and `[`」—— [T]
- 持久性：`cd` 仅当前台命令退出 0 且落在工作目录内才延续；环境变量不延续；后台命令的 cd 永不生效 —— [T]
- 内置「不许 rm -rf」硬拦：未查到；官方路径是 permission 规则 + hooks 示例（hooks 文档示例输出 "Destructive command blocked by hook"）—— [P][H]
- Windows：「You can run Claude Code natively on Windows or inside WSL」；Git for Windows「optional」——没装则 shell 命令走 PowerShell 工具；Bash/Monitor 工具需要 Git Bash；PowerShell 工具 Windows 自动启用 —— [SU][T]
- Linux/WSL 可用 `CLAUDE_CODE_TOOL_MEMORY_LIMIT`（如 `4G`）设 Bash 工具 cgroup 内存帽 —— [T]

## 6. 沙箱与护栏

- 沙箱默认关；先过权限、再受沙箱限（"Permissions decide whether the command runs… Sandboxing limits the command while it runs."）；写限启动目录 + 临时目录，读宽（"commands can read most of your files, including many credentials"）；覆盖 Bash/PowerShell/Monitor，子进程与子代理继承；**内置 Read/Edit/Write 不进沙箱、只走 permission 规则** —— [S]
- ✓ 平台：「Bash sandboxing runs on macOS, Linux, and WSL2.」；原生 Windows「On Windows, sandboxing is not supported」—— [S][SU]（macOS Seatbelt / Linux bubblewrap 的机制名官方文档未点名）
- 明示非安全边界：「Bash sandboxing isn't a security boundary.」—— [S]
- 权限模式：`default` / `acceptEdits`（自动接受文件编辑与 mkdir/touch/mv/cp）/ `plan` / `auto`（后台分类器校验）/ `dontAsk` / `bypassPermissions` —— [P]
- 规则语法：`Bash(npm run build)`、`Bash(git commit *)`、`Edit(docs/**)`、`Read(./.env)`、`WebFetch(domain:*.example.com)`；路径锚点 `//`（盘根）`~/`（home）/`（settings 来源）—— [P][SET]
- hooks：PreToolUse「Can block it」——exit code 2 阻断，或 JSON `permissionDecision: "deny"`；可经 `updatedInput` 改写工具入参；「The hook can deny the call, but staying silent doesn't approve it.」—— [H]
- checkpoints：每个开轮的 prompt 自动快照；保留「the 100 most recent checkpoints」；`/rewind` 回滚；**Bash 副作用不追踪**：「A file that only Bash commands changed isn't tracked and stays as it is.」—— [C][BP]

## 7. 工具描述与上下文管理的官方经验

- 描述当新人入职文档写：「think of how you would describe your tool to a new hire on your team」；「Even small refinements to tool descriptions can yield dramatic improvements」—— [WT]
- 专用工具优于通用包装：做 `search_logs`（只回相关行）而不是 `read_logs`；「building a few thoughtful tools targeting specific high-impact workflows」—— [WT]
- 截断与省 token：「Combine pagination, range selection, filtering, and/or truncation with sensible default parameter values.」；「Claude Code caps tool responses at 25,000 tokens by default.」；DETAILED/CONCISE `ResponseFormat` 枚举 —— [WT]
- 上下文工程：「Tool result clearing」是「One of the safest lightest touch forms of compaction」；子代理只回 1,000–2,000 token 蒸馏摘要 —— [CE]
- CLAUDE.md「loads into every session, which means every line in it takes a little of Claude's attention」（建议 <200 行）—— [BP]

## 值得借鉴的做法（子代理归纳，取舍见总结文档）

1. 读文件给行号并按 token 上限分页，超限时明确告知已读比例并给出 offset/limit 与改用搜索两条出路（§2）。
2. 编辑器类工具强制 read-before-edit，且接受「刚用 Bash 看过同一文件」作为已读凭证（§3）。
3. Edit/Write 硬拒非 UTF-8 并把非 UTF-8 修改引导到 Bash（§3）。
4. 权限规则按「工具 + 参数」建模（`Bash(git push *)`、`Edit(docs/**)`、`Read(./.env)`）（§6）。
5. PreToolUse 同时支持阻断与改写入参（§6）。
6. 每轮 prompt 自动 checkpoint，但诚实声明 Bash 副作用不追踪（§6）。
7. Bash 输出截断用 head-and-tail 双端摘录并落盘全文，失败输出另设更小阈值（§5）。
8. 只读性命令的退出码语义白名单（grep/find/diff 的 exit 1 不算失败）（§5）。
9. 工具描述按新人入职文档打磨，用 eval 反馈环迭代描述（§7）。
10. 工具结果统一 token 帽 + 分页 / 过滤 / 截断 + 可选详略档（§7）。
11. 工具结果清理作为最安全的上下文压缩形态（§7）。
12. 沙箱明示「不是安全边界」；内置读写工具与 shell 沙箱分开治理（§6）。
