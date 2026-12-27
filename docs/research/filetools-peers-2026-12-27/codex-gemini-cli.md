# Codex CLI 与 Gemini CLI 文件工具族——取证稿

- 调研日：2026-12-27
- 取证：一路只读子代理，WebSearch / WebFetch 通读官方文档（learn.chatgpt.com＝OpenAI Codex 文档现址）与两家官方 GitHub 仓库 docs + 源码（main 分支当日快照）。本机无 gh，个别源码原文未能直抓（下文标注）。无主代理抽核标记，主代理可按代号逐条重抓复核。用途：`docs/gaea-filetools-peer-survey-2026-12-27.md` 的对照材料之一（与 claude-code.md 同批）。
- 版本锚：Codex＝openai/codex main 分支 2026-12-27 快照与 learn.chatgpt.com 当日页面；Gemini CLI＝google-gemini/gemini-cli main 分支同日快照，文档出现「`--checkpointing` 旗标在 0.11.0 版移除」，口径 ≥ v0.11.0

来源代号：

- Codex：[REF] 命令参考 https://learn.chatgpt.com/docs/developer-commands ｜ [PERM] 权限 https://learn.chatgpt.com/docs/permissions ｜ [CFG] 配置参考 https://learn.chatgpt.com/docs/config-file/config-reference ｜ [ADV] 高级配置 https://learn.chatgpt.com/docs/config-file/config-advanced ｜ [WS] Windows 沙箱 https://learn.chatgpt.com/codex/windows/windows-sandbox ｜ [APG] apply_patch 指南 https://developers.openai.com/api/docs/guides/tools-apply-patch ｜ [APS] 解析器源码 https://github.com/openai/codex/blob/main/codex-rs/apply-patch/src/parser.rs ｜ [PRM] agent 系统提示 https://github.com/openai/codex/blob/main/codex-rs/core/gpt-5.2-codex_prompt.md ｜ [CLID] CLI 用法页 https://learn.chatgpt.com/docs/codex/cli
- Gemini 文档：[IDX] 工具总览 https://google-gemini.github.io/gemini-cli/docs/tools/ ｜ [FS] docs/tools/file-system.md ｜ [SHD] docs/tools/shell.md ｜ [CKPT] docs/cli/checkpointing.md ｜ [SET] docs/cli/settings.md
- Gemini 源码（前缀均 `https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/`）：[RF] tools/read-file.ts ｜ [WF] tools/write-file.ts ｜ [ED] tools/edit.ts ｜ [GB] tools/glob.ts ｜ [SH] tools/shell.ts ｜ [RMF] tools/read-many-files.ts ｜ [OPD] tools/omissionPlaceholderDetector.ts ｜ [FU] utils/fileUtils.ts ｜ [CT] utils/constants.ts ｜ [TN] tools/tool-names.ts

## 一、OpenAI Codex CLI（openai/codex，Rust 核心 codex-rs）

定位：OpenAI 的本地终端编码 agent——「Codex CLI is a coding agent from OpenAI that runs locally on your computer.」（github.com/openai/codex README）

### 1. 工具清单与参数

- **没有专用的 read / list / glob / grep 文件工具**——读、列、搜全走 shell，提示词引导 rg：「prefer using `rg` or `rg --files` respectively because `rg` is much faster than alternatives like `grep`」（[PRM]）。无分页 / glob 参数一说。
- 内置工具按 config 项（[CFG]）：shell 执行（`features.shell_tool`「Enable command execution tools (stable; on by default)」）、apply_patch（编辑）、`features.view_image`「Enable the built-in view_image tool for opening local images. Defaults to true.」、`tools.web_search`。
- 命令执行两件套 exec_command / write_stdin：`features.unified_exec`「Use resumable command execution (stable; enabled on all platforms)」（[CFG]）；两工具名见 openai/codex issue #42717 标题与社区转述，官方描述原文未抓到。

### 2. 读取限制

- 无 read 工具 → 行数 / token / 字节上限、长行、二进制 / PDF / 图片 / 非 UTF-8 官方均无口径：未查到。全局相关仅 `[history] max_bytes = 104857600`（[ADV]）与 `project_doc_max_bytes`（[CFG]）。

### 3. 编辑语义（apply_patch，V4A 格式）

- 唯一编辑工具 apply_patch：「Try to use apply_patch for single file edits」；生成件与脚本化批量改不用（[PRM]）。
- 语法（[APS]）：`*** Begin Patch` … `*** End Patch`；`*** Add File: <名>`；`*** Update File: <名>`；`*** Move to: <新名>`；hunk 头 `@@` 或 `@@ 上下文行`；变更行 `(+ | - | 空格) 文本`；`*** End of File` 锚文件尾。
- hunk 语义（[APS] 原文）：上下文行「usually a class, method, or function definition」；old_lines「must occur strictly after `change_context`」；多 chunk「should be in order」——后一个 chunk 的上下文必须出现在文件更后面。
- 失败回执：`"Invalid patch: {message}"` / `"Invalid patch hunk on line {line_number}: {message}"`（[APS]）；API 侧示例 `"Error: Invalid Context:\n@@ def fib(n):"`，失败回 `status: "failed"` 带「a helpful `output` string so the model can recover」（[APG]）。
- replace_all / 并发冲突检测（revision / hash）/ hunk 部分应用：未查到——整体应用语义，无 CAS。

### 4. 写入

- 新建＝Add File 写全量；落盘过沙箱围栏。隐式建父目录、「退化内容」拦截：未查到。大结果落盘只有 `--output-last-message, -o`「Write the assistant's final message to a file. Useful for downstream scripting.」（[REF]）——只落最终答复。

### 5. 列目录与搜索

- 无专用工具：全靠 `ls` / `rg --files` / `rg`（[PRM]）。glob 语义（`**` 解法、相对谁锚定）、搜索输出帽、二进制跳过、编码处理都在 shell 命令层：未查到。

### 6. 移动 / 改名 / 删除

- apply_patch 内建 `*** Delete File:` 与 `*** Move to:`（[APS]），改名同一次补丁内完成，均过沙箱围栏。回收站：未查到。

### 7. 命令行执行

- 一键式 spawn 为基；`unified_exec` 后 exec_command 起命令、write_stdin 送输入 / 轮询输出＝常驻可续会话；企业托管可禁 write_stdin（[CFG]）。
- Windows shell：原生 PowerShell——「The app can run natively in PowerShell with a Windows sandbox, instead of requiring WSL or a virtual machine」（[WS]）。
- 进程树收尾：「Remaining child processes stop when the foreground command exits.」（[WS]）。
- 护栏：`--ask-for-approval`（on-request | never）；「untrusted is unsupported, and on-failure is deprecated」（[CFG]）；`--yolo`「Run every command without approvals or sandboxing. Only use inside an externally hardened environment.」（[REF]）。输出帽 / 超时具体数字：未查到。

### 8. 安全护栏

- 三档沙箱：`--sandbox`＝read-only / workspace-write / danger-full-access「Select the sandbox policy for model-generated shell commands」（[REF]）；现行 profile 口径：「`:workspace` allows writes inside the active workspace roots and system temp directories」「`:danger-full-access` removes local sandbox restrictions」（[PERM]）。
- 围栏精调：`workspace_roots` 逐路径规则，如 `"." = "write"`、`"**/*.env" = "deny"`；tmpdir 默认随 :workspace 给、可单独 deny（[PERM]）。
- 凭据保护：:workspace 下「the workspace root's `.git`, `.agents`, `.codex`, and `.aws` paths read-only unless you explicitly override those rules」；网络默认关（`network.enabled` 默认 false），不开代理则「Commands have direct, unrestricted network access」（[PERM]）。
- Windows 实现：MXC（Microsoft Execution Containers）进程隔离、「without administrator-approved setup, additional Windows accounts, or local firewall rules」，要 Win11 24H2（26100.9278）/ 25H2；elevated 后备用专用低权沙箱用户＋防火墙规则；unelevated 受限 token＋ACL、隔离更弱。
- 官方自认盲区：deny-glob 进程启动时快照——「a long-running shell ... can read a matching .env file created after it started」（[PERM]）。
- checkpoint / 回滚：无内置；官方建议 git：「Create Git checkpoints before and after a task so you can revert changes.」（[CLID]）。
- 环境变量脱敏：`shell_environment_policy` 现行口径——「ignore_default_excludes defaults to true, so Codex doesn't automatically remove variable names containing KEY, SECRET, or TOKEN」（[ADV]），与社区旧说法相反，以现行页为准。

### 9. 回执形态

- `codex exec --json`「Print newline-delimited JSON events instead of formatted text.」（[REF]）；TUI 实时流。截断 / 钳制提示语：未查到。

## 二、Google Gemini CLI（google-gemini/gemini-cli，TypeScript）

### 1. 工具清单与参数

- 文件族七个（内部名 → 展示名，[TN]）：read_file → ReadFile、write_file → WriteFile、edit → Edit、ls → ReadFolder、glob → FindFiles、grep → SearchText、read_many_files → ReadManyFiles；另有 run_shell_command、web_fetch、google_web_search 等（[IDX]）。旧名 search_file_content 是 grep 遗留别名。
- 文档页标题用另一组名（list_directory / grep_search / replace），与源码名不同步——以源码名为准（[FS][TN]）。
- read_file：file_path 必填。文档写 offset（「Start line for text files (0-based)」）/ limit（[FS]），main 分支源码已是 start_line / end_line，注释「1-based」「inclusive」（[RF]）——**文档滞后于源码**。
- edit：file_path + old_string + new_string + allow_multiple；另有 instruction（语义描述）与 modified_by_user / ai_proposed_content（[ED]）。
- glob：pattern / dir_path / case_sensitive（默认 false）/ respect_git_ignore（默认 true）/ respect_gemini_ignore（默认 true）（[GB]）。shell：command / description / dir_path / is_background（[SHD]）。

### 2. 读取限制

- 常量（[CT] 原文）：`DEFAULT_MAX_LINES_TEXT_FILE = 2000`；`MAX_LINE_LENGTH_TEXT_FILE = 2000`；`MAX_FILE_SIZE_MB = 20`；`MAX_STORED_TOOL_OUTPUT_BYTES = 64 * 1024`。
- 超限表现（[RF][FU]）：LLM 内容前加「Status: Showing lines ${start}-${end} of ${total} total lines.」和「Action:」指路再调 `start_line: ${end + 1}`；显示串「Read lines a-b of N from <path>」；长行加「... [truncated]」。
- 二进制 / 媒体：图片、音频、PDF、视频转 inlineData base64；二进制给「Cannot display content of binary file: <path>」；SVG 超 1MB 跳过、以内当文本读（[FU]）。
- 编码：BOM 探测 UTF-8/16/32 并剥 BOM，「Falls back to utf8 when no BOM is present」，坏码点变 U+FFFD（[FU]）。GB18030 等中文编码：未查到——无 BOM 的 GB18030 按 UTF-8 读会乱。
- 越界两道 `validatePathAccess`，拒绝时 `PATH_NOT_IN_WORKSPACE`（[RF]）。

### 3. 编辑语义

- 锚点：old_string 字面精确匹配，默认恰好一次：「By default, the tool expects to find and replace exactly ONE occurrence of `old_string`」（[FS]）。多处报「Failed to edit, expected 1 occurrence but found ${occurrences}.」并提示 allow_multiple；零匹配报「Could not find an exact match for 'old_string'...」；新文件用空 old_string 创建（[ED]）。
- **四级替换梯**（[ED]）：① 精确（CRLF 归一、按原行尾还原）② flexible（整行块、空白不敏感）③ tokenized 正则（`^([ \t]*)${pattern}`、`\s*` 连接）④ fuzzy（Levenshtein，`FUZZY_MATCH_THRESHOLD = 0.1`，`old_string.length < 10` 跳过）。
- LLM 自纠：失败后 FixLLMEditWithInstruction 重读盘上内容、比 hash 再试；JSON 族（.json/.ipynb/.jsonc/.json5）跳过（[ED]）。
- 并发：同路径编辑与写 `withPathLock` 串行化（[ED][WF]）。读后改：**工具层不强制**（[ED] 无 read-before-edit 校验），靠确认框 diff + 自纠 hash 兜底——与 Claude Code 硬闸不同。
- replace_all：有，`allow_multiple: true`。

### 4. 写入

- write_file：「Writes content to a specified file, overwriting it if it exists or creating it if not.」「Requires manual user approval.」（[FS]）；确认框给 unified diff（[WF]）。
- 隐式建父目录：写前检查、失败 `mkdir(dirName, { recursive: true })`（[WF]）。
- **退化内容拦截**：写前跑 `detectOmissionPlaceholders(params.content)`，命中直接拒：「`content` contains an omission placeholder (for example 'rest of methods ...'). Provide complete file content.」（[WF]）。检测规则（[OPD]）：行内含 `...` 且前缀命中白名单——「"rest of", "rest of method", "rest of methods", "rest of code", "unchanged code", "unchanged method", "unchanged methods"」（可包 (...) 或 // 注释），`...` 后只许还有点号。
- 其它：CRLF 保留；写完附 diff 上下文「so the agent can skip a verification read」（[WF]）。大结果落盘：存储层帽 64KB（[CT]）。

### 5. 列目录与搜索

- **glob 锚定**（[GB]，直接回应我们的痛点）：`path.join(searchDir, pattern)`、glob 以 `cwd: searchDir` 跑——**pattern 相对 path 参数锚定**；dir_path 未给时在「all workspace directories」各跑一遍，带目录段的 pattern 天然可用。
- 排序：24 小时内改动的排最前（mtime 新到旧），其余字母序——「sorted with the most recently modified files first」（[FS]）；输出带匹配数与忽略数（[GB]）。
- 默认排除：「Ignores common nuisance directories like `node_modules` and `.git` by default」（[FS]）；git/gemini ignore 默认尊重；symlink 用 canonical path 去重（[GB]）。
- grep：pattern + path + include glob 过滤；「Uses `git grep` if available in a Git repository for speed」，否则系统 grep 或 JS 搜索；输出「file paths (relative to the search directory) and line number」（[FS]）。
- list_directory：dir_path + ignore（glob 排除）+ file_filtering_options（[FS]）。输出帽：未查到。
- read_many_files：include glob 数组 + exclude；文件数与总字节无帽；图片 / PDF / 音频必须显式点名（通配不算）；超限文件加「[WARNING: This file was truncated. ...]」（[RMF]）。

### 6. 移动 / 改名 / 删除

- 工具面无 move / rm 类专用工具（未查到等价物）——靠 shell；checkpointing 兜底恢复。回收站：未查到。

### 7. 命令行执行

- Windows：「execute with `powershell.exe -NoProfile -Command`」；其余「with `bash -c`」（[SHD]）。一键式 spawn、无常驻会话；可选 `tools.shell.enableInteractiveShell`「Use node-pty for an interactive shell experience.」（[SET]）。
- 后台：is_background「Whether to move the process to the background immediately after starting.」（[SHD]）；POSIX 用 `trap 'jobs -p'` 收后台 PID；**Windows 跳过**——`if (isWindows) { return command; }`（[SH]）。
- 超时：**不活动超时**（每次输出重置），「Command was automatically cancelled because it exceeded the timeout of ... minutes without output.」（[SH]）。
- 输出钳制：实时缓冲 `LIVE_OUTPUT_MAX_BUFFER_CHARS = 100_000`；二进制流替换「[Binary output detected. Halting stream...]」；显示层 `tools.truncateToolOutputThreshold` 默认 40000 字符（[SH][SET]）。
- 护栏：命令替换默认拦——「Command substitution detected in shell command.」（backticks、$()、<()、>()、PowerShell @()/$()，可按策略放行）；YOLO 下也强制确认 untrusted flags 与改过的构建文件；「Proceed Always」生成 commandPrefix 白名单，有污染或构建文件风险时不落白名单；Policy Engine 用 commandRegex 定规则（[SH][SHD]）。

### 8. 安全护栏

- 工作区围栏：全部文件工具「operate within a `rootDirectory` (the current working directory or workspace root) for security」（[FS]）；越界报 PATH_NOT_IN_WORKSPACE。
- 审批：`general.defaultApprovalMode`——「'default' prompts for approval, 'auto_edit' auto-approves edit tools」；YOLO「can only be enabled via command line (--yolo or --approval-mode=yolo)」（[SET]）。
- checkpointing（默认关）：「automatically saves a snapshot of your project's state before any file modifications are made by AI-powered tools」，在你批准改动文件的工具时打快照；`general.checkpointing.enabled: true` 开；「The `--checkpointing` command-line flag was removed in version 0.11.0.」；`/restore` 可整体回退；实现是「a special, shadow Git repository」放 `~/.gemini/history/<project_hash>`，「does **not** interfere with your own project's Git repository」（[CKPT]）。
- 沙箱：「isolates the model and its changes from your environment to reduce potential risk」（[IDX]），默认不开。凭据 / 敏感路径专项保护：未查到。

### 9. 回执形态

- 截断三件套：行级「Status: Showing lines X-Y of N total lines.」＋「Action:」指路（[RF]）；字符级「Output too large. Showing first ... and last ... characters. For full output see: ...」（[FU]）。glob / grep 回执带匹配数与忽略数；写 / 改确认框带 unified diff；耗时口径：未查到。

## 三、蒸馏候选

1. **write_file 的省略占位符拦截**（Gemini）——「rest of methods ...」这类偷懒内容直接拒绝并指路补全，「退化内容拦截」的现成实现；我们 write_file / edit_file 没有这道闸。
2. **glob 的 pattern 锚定法**（Gemini）——`path.join(searchDir, pattern)`、glob 以搜索目录为 cwd，pattern 相对 path 参数锚定；正是我们 file_search「pattern 锚会话 cwd、搜索根另给、带目录段恒回空」痛点的正解。
3. **edit 的四级替换梯**（Gemini）——精确 → 空白不敏感 → 正则 → 模糊（0.1 阈值）逐级自救、报错带实际出现次数；锚点小偏差不一票否决，省一整轮往返。
4. **apply_patch 的有序多 hunk 单事务格式**（Codex）——一次调用改多处、`@@` 上下文行定位、失败报「Invalid patch hunk on line N」；比单点 replace 表达力高一档，失败整体不落盘。
5. **unified_exec 常驻会话**（Codex）——exec_command 起、write_stdin 喂 / 轮询，「stable; enabled on all platforms」且托管环境可关；bash 常驻省冷启动的官方样板。
6. **Windows 前台命令退出即收子进程树**（Codex）——「Remaining child processes stop when the foreground command exits.」；我们 bash 杀树失效批的对照实现。
7. **shadow git repo 做可撤销写**（Gemini）——快照进 `~/.gemini/history/<hash>` 影子仓、不碰项目自己的 git、`/restore` 一键回；比工作区拷贝更轻。
8. **权限 profile 的默认红线清单**（Codex）——.git / .agents / .codex / .aws 默认只读、`"**/*.env" = "deny"` 示范、网络默认关；工作区围栏默认值可直接抄。
