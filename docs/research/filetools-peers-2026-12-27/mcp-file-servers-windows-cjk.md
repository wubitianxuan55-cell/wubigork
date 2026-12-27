# MCP 文件工具服务器 × Windows / CJK 工程事实——取证稿

- 调研日：2026-12-27。
- 取证：一路只读子代理读各项目源码 / README 与微软、ripgrep、Node 官方文档；主代理抽核了其中 10 条（标 ✓：官方 filesystem server 六个常量与原话、Desktop Commander 三处原话、ripgrep GUIDE 三句、Codex Windows 沙箱三档、Job Object 两句），其余为子代理摘录、未逐条复核。
- 用途：`docs/gaea-filetools-peer-survey-2026-12-27.md` 的对照材料之一。

## A. MCP 文件工具服务器

### A1. 官方 filesystem server（modelcontextprotocol/servers，`src/filesystem`，TypeScript）

1. 工具全集：`read_text_file`（`head` / `tail` 行数，互斥）、`read_media_file`（base64，按扩展名推 MIME）、`read_multiple_files`（单文件失败不中断批）、`write_file` / `append_file`（"No newline is added"）、`edit_file`（`edits:[{oldText,newText}]` 多段一次改 + `dryRun`：先算 git 式 diff 预览）、`create_directory`、`list_directory`（`[DIR]` / `[FILE]` 标记）、`list_directory_with_sizes`（sortBy）、`directory_tree`（`depth` + `excludePatterns`）、`move_file`（源是 symlink 拒动、目标必须不存在）、`copy_file`（保留权限 / mtime、永不覆盖）、`search_files`（文件名 glob + `excludePatterns`）、`get_file_info`、`list_allowed_directories`、`delete_file` / `delete_directory`（目录仅限空，**无递归删除**）。—— https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem
2. ✓ `export const MAX_TEXT_READ_BYTES = 4 * 1024 * 1024;`（注释：单次整读上限，给 SDK stdio 10 MiB 断连阈值留余量）；✓ `const BINARY_CHECK_BYTES = 8000;`（git 口径的 NUL 采样）。—— `src/filesystem/lib.ts`
3. ✓ head / tail：`const LINE_READ_CHUNK_SIZE = 64 * 1024;` 定位读 + `StringDecoder` 保证多字节 UTF-8 跨块不断裂，CRLF 跨块也能剥 `\r`。
4. 编码 **UTF-8 only**：✓ `decodeForEdit` 对非 UTF-8 直接拒改——`Cannot edit ${filePath}: the file is not valid UTF-8 text. `（续句子代理记为 "No changes were made."，未核）；edit 匹配忽略 LF / CRLF 差异、整行 fallback 忽略首尾空白，失配时报带行号的最近区域。
5. 路径安全：✓ `const MAX_SYMLINK_HOPS = 64;`；✓ `export const FS_CALL_TIMEOUT_MS = 15_000;`（`realpathWithTimeout` 用它——解析超时的路径不准入）；逐跳 realpath 每跳验 `isInside(realTarget)`；错误信息不透出 realpath。Windows 特检：NTFS ADS 冒号拒绝、保留设备名 `CON|PRN|AUX|NUL|COM1-9|LPT1-9`（含上标 ¹²³）、尾点尾空格拒绝、UNC 根分隔符边界。—— `lib.ts`、`path-validation.ts`
6. 删除语义如实："Permanently delete one file; there is no trash and no undo."，需客户端 elicitation 确认（`--allow-unconfirmed-delete` 可关）。
7. Python 版官方 filesystem server：未查到（官方仓现为 TS-only）。

### A2. Desktop Commander（wonderwhy-er/DesktopCommanderMCP）

1. `read_file`：`offset` / `length` 行区间分页，默认每次 1000 行（`config.fileReadLineLimit ?? 1000`），读超时 3 分钟；目录读提示改用 `list_directory`。
2. `edit_block`：`old_string` / `new_string` + `expected_replacements`——✓ 数量不符即拒：`Expected ${expectedReplacements} occurrences but found ${count} in ${filePath}. Double check and make sure you understand all occurencies and if you want to replace all ${count} occurrences, set expected_replacements to ${count}.`；✓ 模糊匹配 `const FUZZY_THRESHOLD = 0.7;`（`fuzzySearch.js` 另文件，子代理记其依赖 `fastest-levenshtein`，未核）；**模糊命中只报告不代写**——✓ `To replace this text, use the exact text found in the file.`；✓ 匹配前 `normalizeLineEndings(block.search, fileLineEnding)`。写超 `config.fileWriteLineLimit ?? 50` 行有闸。—— `src/tools/edit.ts`
3. 编码探测：未查到（package.json 无 chardet / iconv；`read_file` 固定 utf8，GBK / Shift-JIS 不支持）。
4. 长时命令会话化：`terminalManager` 按 PID 键控会话；环形缓冲（超出明示 "earliest lines were evicted"）；`read_process_output` 的 offset 语义（0 = 自上次以来的新输出、正 = 绝对、负 = tail）；命令黑名单 `checkCommandDetailed`；超时经 `terminateProcessTree` 杀树再等管道关闭 1 秒。—— `src/tools/improved-process-tools.ts`、`process.ts`

### A3. Serena（oraios/serena，MCP + LSP）

- 思路：MCP 服务器 + LSP（multilspy，40+ 语言），符号级工具——`get_symbols_overview` / `find_symbol` / `find_referencing_symbols` / `replace_symbol_body` / `insert_after|before_symbol` / safe delete；文本兜底层 `replace_content`（regex / literal）、`search_for_pattern`、`read_file`、`list_dir`、`find_file`、`execute_shell_command`。价值在代码语义操作，非代码场景仍靠宿主内置工具。

### A4. 其它

- g0t4/mcp-server-commands：单工具 `run_process`，`command_line`（shell 解释）或 `argv`（直启）互斥 + stdin 管脚本。
- mark3labs/mcp-filesystem-server（Go）：read / write / copy / move / delete / **modify_file（正则替换）**、tree（depth + symlink 选项）、search_within_files；路径穿越校验 + symlink 解析；无分页、无备份。
- j0hanz/filesystem-mcp：14 工具含 **undo**（30 分钟窗口可撤，跳过此后已变更的文件）；原子写（临时文件 + rename）；RE2 搜索、.gitignore 感知、**密钥文件拦截**（.env / keys / credentials）、dryRun 预览。
- openai/mcpfs 是反向思路（把 MCP 服务器挂成只读文件系统），不是文件工具服务器。

## B. Windows + CJK 工程事实

### B1. ripgrep 与编码

- ✓ 默认 `--encoding auto` 只做 BOM 嗅探："To handle the UTF-16 case, ripgrep will do something called "BOM sniffing" by default."，带 BOM 的 UTF-16 文件开箱可搜。
- ✓ 非 ASCII 兼容编码搜不到的原因："Files are generally just a bundle of bytes. There is no reliable way to know their encoding."；GBK 必须 `-E gbk`。
- ✓ `-E` 的语义："ripgrep will assume all files searched are the encoding specified (unless the file has a BOM)"。
- Windows 中文 issues：#1011（GBK 乱码，绕法 `rg -Egbk`）、#2510（PowerShell 管道中文乱码）、#1364（非 UTF-8 中文路径乱码）。文件名 CJK 专属 bug：未查到。—— https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md

### B2. Node glob 库与中文路径

- node-glob："Please only use forward-slashes in glob expressions"，反斜杠永远当转义符；`windowsPathsNoEscape` 才把 `\` 全当分隔符。—— https://github.com/isaacs/node-glob
- fast-glob："Always use forward-slashes in glob expressions"；UNC 不能直接做 pattern，只能做 `cwd`。fast-glob 仓内 chinese / unicode / cjk issue 检索 0 条——「中文路径列不出文件」的根因通常是反斜杠转义与路径格式，不是 CJK 字符本身。—— https://github.com/mrmlnc/fast-glob
- **旁证（主代理，同日）**：上游 DSH glob 的「中文路径」失败已复现为 cwd 锚定缺陷，与中文无关——见 `dsh-upstream-fs-tools.md` §5。

### B3. 进程树收尾

- ✓ Job Object："if the job has the JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE flag specified, closing the last job object handle terminates all associated processes and then destroys the job object itself."；✓ "After a process is associated with a job, by default any child processes it creates using CreateProcess are also associated with the job."；嵌套 job 需 Windows 8+；专设 "Managing a Process Tree that Uses Job Objects" 一节。—— https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
- `taskkill /t`：官方口径只有 "/t Ends the specified process and any child processes started by it"；中间进程已退导致孙进程收不进树的局限官方未明示。
- `GenerateConsoleCtrlEvent`：CTRL_C "cannot be limited to a specific process group"；只有 CTRL_BREAK 可定向进程组，且只有同一控制台的进程收得到。
- Node tree-kill：Windows 用 `taskkill /pid PID /T /F`；POSIX 信号在 Windows 上不可用。
- msys-2.0.dll fork：Cygwin FAQ 证实 fork 是模拟（内存映像必须精确复制），BLODA / 杀软会让 fork 失败。

### B4. Windows 沙箱

- ✓ Codex（https://developers.openai.com/codex/windows → 308 跳转到 learn.chatgpt.com/docs/windows/windows-sandbox）：三档——**mxc** "The recommended sandbox on compatible Windows devices. Uses native process isolation without administrator-approved setup"（Windows 11 24H2 build 26100.9278 / 25H2）、**elevated** "The preferred legacy fallback when MXC is unavailable or disabled. Requires administrator-approved setup."、**unelevated** "runs commands with a restricted Windows token derived from your current user"、"doesn't support denied read paths."；口径 "Use the native Windows sandbox by default."
- openai/windows-sandbox 开源仓：未查到（0 结果）。
- Claude Code："Bash sandboxing runs on macOS, Linux, and WSL2."——Windows 原生不支持。

### B5. 回收站

- `SHFileOperation` 不设 `FOF_ALLOWUNDO` 就是永久删；Vista 起被 `IFileOperation` 取代。—— https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shfileoperationa
- send2trash（Windows 用原生 IFileOperation）、`trash`（npm，Windows 用 `recycle-bin` 包）、Rust `trash-rs`（5.4.2 是终版，不再修）、Electron `shell.trashItem`。
- Go 侧：标准库无回收站 API，须直接调 `SHFileOperationW` / COM `IFileOperation`（本条为主代理补充的 API 事实，未引第三方实现）。

### B6. 控制台编码

- 代码页：936 = GB2312（简体中文 ANSI / OEM），65001 = UTF-8，54936 = GB18030；微软明示 "ANSI code pages can be different on different computers ... applications should use Unicode"。
- Node 子进程：异步 exec / execFile "By default, Node.js will decode the output as UTF-8"；GBK 输出按 UTF-8 解码必乱码。Go `cmd.Output()` 返回原始字节，解码责任在调用方。

### B7. 路径长度与保留名

- MAX_PATH 260（含终结 NUL）；`\\?\` 前缀关掉路径解析、上限约 32,767；长路径开关 = 注册表 `LongPathsEnabled` + 应用 manifest `longPathAware` 双条件。
- 保留名 CON / PRN / AUX / NUL / COM1-9 / LPT1-9（含上标 ¹²³），"Also avoid these names followed immediately by an extension; for example, NUL.txt"；"Do not end a file or directory name with a space or a period."；"Do not assume case sensitivity"。

## 值得借鉴的做法（子代理归纳，取舍见总结文档）

1. `edit_file` 的 `dryRun`：先给 git 式 diff 预览再落笔（A1）。
2. 非 UTF-8 文件拒绝编辑并明说未改动，而不是写坏文件（A1）。
3. 多段编辑一次调用（`edits:[…]`）而不是一次一处（A1）。
4. `directory_tree` 的 `depth` + `excludePatterns`（A1）。
5. 符号链接准入：逐跳 realpath + 64 跳上限 + 解析超时不准入；Windows 保留设备名 / ADS / 尾点尾空格特检（A1）。
6. 删除前确认 + 文案如实声明「没有回收站、不可撤销」（A1）。
7. `expected_replacements` 数量校验；模糊命中只报告差异不代写，逼模型回读精确原文（A2）。
8. 长输出会话化：offset 语义（0 = 增量、负 = tail）+ 缓冲逐出明示（A2）。
9. undo 撤销窗口 + 「跳过此后已变更的文件」（A4）。
10. 密钥文件写入路径前置拦截（A4）。
11. 文本搜索学 ripgrep：BOM 嗅探管 UTF-16、非 ASCII 兼容编码显式指定、不懈码猜测（B1）——与旁车「探测解码」是两种取舍，见总结文档。
12. Job Object 的 KILL_ON_JOB_CLOSE 是唯一兜得住「父进程先死」孤儿树的机制，taskkill /T 与 CTRL_C 都做不到（B3）——旁车 bash 2026-12-27 已按此修好。

## 明确未查到

官方 Python filesystem server；Desktop Commander 的非 UTF-8 编码探测；fast-glob 的 CJK 专属 issue；taskkill /T 孙进程局限的官方条目；msys 父 PID 失真的官方条目；openai/windows-sandbox 开源仓。
