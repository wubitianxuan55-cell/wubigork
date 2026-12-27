# 编辑器型 agent 的文件工具族与护栏——取证稿

- 调研日：2026-12-27（当日现行官方文档 / 官方仓库 main 口径）
- 取证：一路只读子代理，只用官方文档站与官方 GitHub 仓库（源码读 raw 文件）；关键数字与原话摘英文原句，没查到的写「未查到」。闭源件（Cursor、Windsurf、Trae、Amp）仅文档口径。用途：`docs/gaea-filetools-peer-survey-2026-12-27.md` 的对照材料之一，体例同 `claude-code.md`。
- 注意：当日两个文档域名迁移——Cursor 文档 `cursor.com/docs` 308 跳 `docs.grok.com/build`（自称 Grok Build）；Windsurf 文档 308 跳 `docs.devin.ai`（Cascade 成 Devin Desktop legacy 代理）。

来源代号：[CD] Cline 文档 https://docs.cline.bot ｜ [CS] Cline 仓库源码 github.com/cline/cline（main，2026-12-27：`sdk/packages/core/src/extensions/tools/` 下 `definitions.ts` 与 `executors/{output-limits,file-read,editor,search,bash}.ts`、`sdk/packages/shared/src/parse/shell.ts`、`apps/vscode/src/core/prompts/responses.ts`）｜ [RD] Roo Code 文档 https://roocodeinc.github.io/Roo-Code ｜ [GK] Cursor / Grok Build 文档 https://docs.grok.com/build ｜ [ZD] Zed 文档 https://zed.dev/docs/ai/ ｜ [CT] Continue 文档 https://docs.continue.dev ｜ [DD] Windsurf→Devin 文档 https://docs.devin.ai ｜ [TD] Trae（docs.trae.ai SPA 正文抓取失败，仅站点目录 + 官方博客）｜ [AMP] Amp 文档 https://ampcode.com/docs ｜ [XG] 社区口径，仅标注

## 1. Cline

- **两套工具面**：官方工具参考页列 SDK 化九件（`read_files` / `search_codebase` / `run_commands` / `apply_patch` / `editor` / `skills` 等），编辑工具按模型路由："A session offers `editor` or `apply_patch`, never both. By default, Act mode offers `apply_patch` to GPT and Codex models … and `editor` to other models; Plan mode offers neither." [CD]；发行中的 VSCode 扩展仍是经典套（read_file / write_to_file / replace_in_file…），`responses.ts` 有失败恢复指引——"After 3+ failures, be very directive — stop trying write_to_file entirely" [CS]
- **读取帽（源码实数）**：`read_files` "Each read returns at most 2,000 lines / ~48k characters; longer files report their total line count, page through them with start_line/end_line …"；"Binary files that are not image and large files are not supported."。常量（`output-limits.ts`）：`MAX_READ_LINES=2_000`、`MAX_LINE_CHARS=2_000`、读/搜/命令输出帽各 `48_000` 字符、超出中间省略；设计原话 "Truncation notices always live in the preserved head/tail of an entry, never in the elided middle."（provider 构包还会再截一刀，提示留在两端才能存活）；文件上限默认 10MB、无区间扫描上限 50,000 行 [CS]
- **编辑语义**：EOL 归一（读是 LF-only，编辑归一到文件自身 EOL，否则混行尾并破坏后续精确匹配，`executors/editor.ts` 注释）；唯一匹配硬闸，0 次报 "No replacement performed: text not found in <path>."、多次报 "… multiple occurrences of text found in <path>."（都明说「未发生替换」）[CS]
- **搜索与终端**：先探测 ripgrep，用 `rg --json`（stdout 缓冲帽 10MB），不可用退化为自研 regex 遍历；shell 默认 `platform === "win32" ? "powershell" : "/bin/bash"`，按 shell 族（powershell / cmd / wsl / posix）定 spawn 参数与模型提示 [CS]
- **审批**：auto-approve 九开关（Read/Edit project files + "all files" 扩展档、Execute safe/all commands、browser、MCP、通知），"Auto Approve is evaluated per tool call"；命令风险由模型自标 `requires_approval`；自动批准命令跑满 30 秒发系统通知；YOLO——"YOLO mode disables all safety checks." [CD]
- **checkpoint**：影子 git，每次工具调用后一快照；"Checkpoints capture everything, including files not tracked by Git."；恢复三档 Restore Files / Task Only / Files & Task；Compare 走编辑器 diff [CD]
- **边界**：CLI 侧 "The CLI has no allow or deny list for shell commands. To block commands, use a `PreToolUse` hook"；工作区信任 `CLINE_TRUST_WORKSPACE`；MCP 配置与内置工具同面加载 [CD]

## 2. Roo Code

- **新老两代并存**：新代 `search_replace`——"replaces exactly one uniquely-identified occurrence per call"、"Exact string matching (no regex or fuzzy matching)"、多命中即错（"intentional safety design"）；对比 `edit` 工具 "Replaces first occurrence by default (unless replace_all: true)" [RD]
- **write_to_file**：`line_count` 必填（"The number of lines in the file, including empty lines"），缺/错时 "reverts any diff view changes and returns an error suggesting alternative tools"；截断检测 "Detects potential content truncation by comparing with provided line count"；写前走 diff 视图人工审 [RD]
- **read_file**：`offset`/`limit`（默认 2000 行）+ `slice` / `indentation` 两模式；多文件 `args` 带多条 `line_range`；超大文件 "Returns a 100KB preview for quick inspection"；截断提示 "Showing only X of Y total lines. Use line_range …"；可抽 PDF/DOCX/XLSX/IPYNB 文本；不支持二进制回 `<binary_file format="ext">Binary file - content not displayed</binary_file>` [RD]
- **apply_diff**：SEARCH/REPLACE 块 + `:start_line:` 必填、`:end_line:` 可选；模糊匹配（Levenshtein，按行号 hint 窗口 middle-out 搜，`BUFFER_LINES` 默认 40，阈值 "typically 0.8-1.0"）；一次多块 [RD]
- **终端**：只有 `command` + 可选 `cwd`；跑受管终端（"VS Code's shellIntegration API"）、复用既有终端；输出逐行实时（100ms 节流、剥 ANSI）；命令经 "shell-quote parsing" 验证、拦危险子 shell 模式；输出帽与超时未查到 [RD]
- **审批 / 模式**：auto-approve 八类各标风险（Read Medium / Edit High / Execute High / MCP Medium-High 等）；读写各带 "Include files outside workspace" 子开关（默认关）；命令 allow/deny 双前缀表——"Deny rules take precedence … (longest-prefix wins)"，防危险替换（`${var@P}`、zsh `=(...)`）。模式限权：Ask 只读不执行命令、Architect "restricted edit (markdown files only)"、Orchestrator 无直工具靠 `new_task` 派发 [RD]
- **.rooignore**（语法同 .gitignore、自动重载、自身永远忽略）：`read_file`/`write_to_file`/`apply_diff` 硬拦（报错模板 "Access to [file_path] is blocked by the .rooignore file settings …"）；`execute_command` 只拦预定义读文件命令（cat、grep 等），"custom scripts or uncommon utilities may slip through"；明说 "does not create a system-level sandbox" [RD]
- **checkpoint**：影子 git，独立于项目自身 git 配置；"Checkpoints are recorded when tasks begin and before file modifications. They are not automatically created before command execution."；恢复 = 对影子仓库 checkpoint commit 做 hard reset 再把全部文件拷回工作区，分 Files Only / Files & Task（后者删对话、需确认）；内置排除（node_modules、dist、.env 等）写进影子仓库 `.git/info/exclude`；尊重 .gitignore 与 LFS，`.rooignore` 忽略的文件照样快照；嵌套 git 仓库整体禁用；恢复会覆盖未保存改动 [RD]

## 3. Cursor（文档已迁至 Grok Build 名下）

- **工具面（仅文档口径）**：搜索 / 读文件（含图片给视觉模型）/ 编辑 / shell / 浏览器 / 生图 / 提问 / Web / Fetch Rules，"no limit on the number of tool calls Agent can make during a task."；编辑机制文档只有 "Suggest edits to files and apply them automatically"；search/replace 块、`reapply` 工具、读文件 250 行分块均只见社区转写 / 论坛帖——官方文档未查到 [GK + XG]
- **搜索**：内置 "Instant Grep"——"a custom search engine that outperforms `ripgrep` on large codebases"、"supports full regex and word-boundary matching"，索引在本机、"does not upload file paths or code to build a search index"；另有 Explore 子代理（更快模型、并行搜索、只回摘要）[GK]
- **三档 Run Modes**：Auto-review（推荐；allowlist 内直跑，其余先沙箱，沙箱外交 LLM 分类器；"Auto-review is not a security boundary."）/ Allowlist / Run Everything（零弹窗、无沙箱无分类器）；老 "Ask Every Time" v3.5 弃用 [GK]
- **permissions.json**（`~/.cursor/` + `<workspace>/.cursor/`，字段级数组合并）：终端前缀语义 "case-sensitive and uses prefix semantics: `git` matches `git status` but not `gitk`"；`npm:install*` 用 `:` 分隔基命令与参数 glob；MCP allowlist 是 `server:tool`、每段可 `*`；`allow_instructions`/`block_instructions` 自然语言「引导」分类器（匹配后 "still go through the safety check"）[GK]
- **沙箱**：macOS "uses Seatbelt through `sandbox-exec`"；Linux "uses Landlock and seccomp"（kernel 6.2+，否则 "falls back to asking for approval"）；受保护路径含 `.git/config`、`.git/hooks` 等；网络默认 Blocked、按 sandbox.json 放行 [GK]
- **读权限 v3.23+ 两档**：System（默认，工作区外读不批）或 Workspace（"Anything outside needs your approval unless it's on your Read Allowlist"）；文件删除（"including `rm` commands"）等三类保护永远弹批 [GK]
- **Restore Checkpoint**：时间线里点任意 checkpoint 可预览当时文件再恢复；"Restoring a checkpoint reverts files only; it does not remove messages from the conversation."；checkpoint "stored locally and separate from Git"；创建时机 "automatically creates them before making significant changes, capturing the state of all modified files" [GK]

## 4. Zed（Agent Panel）

- **工具清单**：读/搜 `read_file`、`list_directory`、`find_path`（glob）、`grep`（regex 全项目搜）、`diagnostics`、`fetch`、`search_web`（仅 Zed Pro）；写 `edit_file`（"Edits files by replacing specific text with new content"）、`write_file`（整写）、`copy_path`、`create_directory`、`delete_path`（递归删带确认）、`move_path`；`terminal`——"creating a new shell process for each invocation"；另有 `skill`、`spawn_agent`。"The exact tool list can vary by Agent Profile, selected model provider, and Zed version."；参数 schema、截断/二进制细节官方未给 [ZD]
- **审批两层拆分**：Profile 管「哪些工具存在」——内置 `Write` / `Ask`（read-only）/ `Minimal`（"uses no project tools"），自定义 profile 是每工具布尔 JSON；"If a tool is not available in the active profile, the Zed Agent cannot use it."。Tool Permissions 管「怎么批」——v0.224+ `agent.tool_permissions`：`default: "confirm"/"allow"/"deny"` + `always_allow`/`always_deny`/`always_confirm` 模式表（Rust regex），优先级 "Built-in security rules … Cannot be overridden." > deny > confirm > allow > 工具 default > 全局 default [ZD]
- **内置不可覆盖规则**（terminal）：拦 `/`、`~`、`$HOME`、`.`、`..` 的递归删除及通配变体，覆盖 "any flag combination (e.g., `-fr`, `-rfv`, `--recursive --force`)" [ZD]
- **项目内编辑默认不弹批**："a `"confirm"` default does not prompt for files inside the project"——靠 review 面；项目外（Zed 设置目录、`.agents/skills/`、出项目的符号链接）才弹 [ZD]
- **diff review 面**："You can accept or reject each individual change hunk, or the whole set of changes made by the agent."（多 buffer Review Changes 页签）；`agent.single_file_review` 内联进文件；terminal 可加 OS 级沙箱 [ZD]

## 5. Continue

- **工具面**：只读（Plan/Agent 共用）read_file、ls、glob_search、grep_search、fetch_url_content、search_web、view_diff、view_repo_map、view_subdirectory、codebase_tool；Agent 追加 `create_new_file`、`edit_existing_file`、`run_terminal_command`（"Run commands from the workspace root"）、`create_rule_block`。编辑表示、读文件上限、终端帽与超时：未查到 [CT]
- **每工具三档政策**：**Ask First**（默认，弹 Cancel/Continue）、**Automatic**（"Automatically call the tool without requesting permission"）、**Excluded**（"Do not send the tool to the model"）；提醒 "Be careful setting tools to 'automatic' if their behavior is not read-only."；"Tool policies are stored locally per user." [CT]
- **规则文件** `.continue/rules/*.md`（frontmatter：`globs` / `regex` / `description` / `alwaysApply`）；`globs` 命中即注入该规则；"Rules are not included in autocomplete or apply." [CT]

## 6. Windsurf（Cascade 已成 legacy）

- `docs.windsurf.com` 全站 308 到 `docs.devin.ai`；"Devin Desktop no longer starts new Cascade conversations and no longer opens old ones"，新会话走 Devin Local [DD]
- 双模式：Code mode 可改代码库、Chat mode 只答问题（原句见 desktop/cascade.md）；工具帽 "By default, Cascade can make up to 40 invocations per prompt"（`continue` 计新 credit；`devin.autoContinue` 默认 40、0/负值开无限续跑）；工具类目 "Search, Analyze, MCP, and the terminal"；逐件工具名与读写细节未查到（旧 docs.windsurf.com 页面随迁移下线）[DD]
- `.devinignore`（legacy `.codeiumignore`）："will prevent Cascade from viewing, editing or creating files inside of the paths designated"；企业可配全局 ignore [DD]
- Worktree：`~/.windsurf/worktrees/<repo_name>` 每会话一棵、每工作区上限 20、清最旧；不含 .env 等未入库文件（给 `post_setup_worktree` hook 复制）；回滚一次性——"Reverts are currently irreversible, so be careful!" [DD]
- 终端 allow / ask / deny（Devin CLI 语法如 `Exec(git status)`）："Deny rules have the highest priority."；无规则覆盖的命令 "follows the session mode"（Code 先问；Smart 档由快模型自动放行其判为安全的命令；Bypass 直跑）；审批卡四选：跑一次 / 本会话放行 / 永久写进规则 / "edit the command before approving it"；组织护栏 "Organization deny and ask rules take priority over a member's own rules and over Bypass Permissions." [DD]

## 7. Trae

- 官方 docs 站为客户端渲染 SPA，正文抓取失败；本节为「站点目录（官方页面元数据）+ 官方博客全文」口径，工具逐件参数未查到 [TD]
- 产品合并公告："TraeCode and TraeWork is merged into the all-new TRAE"；docs 目录可见 `agent-overview`、`built-in-agent`、`auto-run-and-security`、`permission-and-approval`、`custom-permission-mode-configuration-reference`（小节含 "File system access permission"、"Network access permission" 等）[TD]
- 命令执行三档（官方博客，Settings → Conversation Flow → Auto-run）：① 沙箱 + allowlist（默认推荐）；② Manual run（每条确认）；③ Auto Run——"All commands execute automatically outside the sandbox."（docs 页搜索摘要口径称其 "bypasses all security checks"）[TD]
- 沙箱（beta，macOS 与远程 Linux；Windows 在开发）：文件系统隔离——"granting read and write access only to your project directory, temporary directory, and common dependency directories"；越界可 Skip / 沙箱外跑 / 加 allowlist；shell 拦截越界 `rm`/`rmdir`，支持 "PowerShell, bash, git-bash, zsh, and fish" [TD]
- IDE 编辑自动应用：官方社媒宣布 Auto Accept（2025-10）；checkpoint / 回滚：未查到 [TD]

## 8. Amp

- 审批模型（招牌）："By default, Amp does not ask for approval before running tools."；管控只有一条路："Use a custom plugin to control tool use"（企业可把策略插件分发为全局 workspace plugin）[AMP]
- 设置键：`amp.tools.disable`（"Disable specific tools by name. Use `builtin:toolname` …"）、`amp.mcpPermissions`（"Allow or block MCP servers that match a pattern …"）、`amp.mcpTrustedServers`、`amp.dangerouslyAllowAll`（键名出现、无描述）[AMP]
- 安全提示："Untrusted repositories, MCP servers, and other external inputs can influence what Amp does"——建议对不可信源用策略插件或隔离环境 [AMP]
- 工具清单不给文档页："You can see Amp's builtin tools by running `amp tools list` in the CLI."；文档只讲 Task 子代理（独立上下文窗、只读角色）与 Painter 生图；工具参数、截断、编辑表示、checkpoint/rewind：未查到 [AMP]

## 横向观察与蒸馏候选

1. **截断提示钉在头尾而不是省略处**（Cline，`output-limits.ts` 注释明说理由：provider 构包还会中间再截一刀）。Gaea 旁车回执如会被模型端二次截断，直接照搬。
2. **输出帽与恢复指引一体出**（Cline 中间省略附 "Refine the command (grep, head, tail) …"；Roo "Use line_range if you need to read more lines"）。帽不只是数字，附「下一步怎么办」。
3. **写文件带第二信号校验**（Roo `write_to_file` 必填 `line_count` 并用它检测模型端截断）。用独立于内容的信号查「模型自己丢了内容」。
4. **连续失败换路脚本**（Cline："After 3+ failures … stop trying write_to_file entirely"，改走「先建骨架再增量、每次 50–100 行」）。失败升级策略比单纯重报错更能止损。
5. **唯一性硬闸 + 报错写明后果**（Roo 多命中即错、称 "intentional safety design"；Cline 报错以 "No replacement performed:" 开头）。Gaea edit_file 的 CAS 语义同路，报错措辞可对齐。
6. **行号 hint + 带窗模糊匹配**（Roo `apply_diff`：`:start_line:` 必填 + Levenshtein + 40 行窗口 + 0.8–1.0 阈值）。容忍锚点小漂移，是纯精确串替换的升级方向。
7. **可用性与审批拆两层**（Zed：profile 决定工具在不在，tool_permissions 决定批不批）。Gaea 的模式预设 + 审批可往这个形状收。
8. **项目内编辑不弹批、靠 hunk 级 review 兜底**（Zed confirm 档对项目内文件不提示 + 可逐 hunk 接受/拒绝）。审批压力转移到 diff review。
9. **deny > confirm > allow > default 优先级 + 不可覆盖内置规则**（Zed 把 `rm -rf /` 家族做成 "Cannot be overridden"；Roo deny 最长前缀优先 + 危险替换防护）。
10. **工作区外作为独立子开关**（Roo 读写各有 "Include files outside workspace" 且默认关；Cursor 读权限 System/Workspace 两档）。把「能不能出工作区」做成显式审批维度。
11. **checkpoint 排除用 git 自己的机制**（Roo 写进影子仓库 `.git/info/exclude`；`.rooignore` 忽略的文件照样快照，防「回滚把规则也滚掉」）；恢复拆文件/任务三档是 Cline / Roo / Cursor 共识（都只回文件不动对话）。
12. **终端审批卡带「改完再跑」**（Devin Desktop："edit the command before approving it"）。批之前让用户改一条命令，比拒绝重输省一轮。
