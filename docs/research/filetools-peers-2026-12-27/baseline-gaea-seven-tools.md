# 基线——Gaea 旁车七件文件工具的现行形态（2026-12-27）

- 用途：同类调研对照表的「我们这一侧」。事实全部来自实测与源码，不是印象。
- 实测来源：在跑的新 exe（`runtime/bin/gaea-cost-sidecar.exe`，server 0.6.0；13:38 重建的映像）经 MCP stdio 直连问 `tools/list`，七件的 `description` + `inputSchema` 原样存在同目录 `gaea-cost-sidecar-filetools-schemas.json`。复现：`DSH_HOME=C:/AI/Gaea/home`，按 `scripts/mcp-smoke.mjs` 的信封发 `initialize`（protocolVersion 2025-06-18）→ `tools/list`，取 `read_file / edit_file / write_file / list_files / move_file / file_search / bash` 七件。
- 源码：`sidecar/internal/filetools/`（路径闸 `helpers.go`、围栏 `fences.go`、各工具同名文件）。行号以 2026-12-27 的工作树为准。
- 只在造价 / 方案两个预设开放（上游 read / read_image / write / edit / apply_patch / glob / grep / pwsh 八件在这两个预设里 `disabled`）；编程、文学、聊天预设不走这七件。

## 1. 参数面（`tools/list` 实测）

| 工具 | 必填 | 可选 | 标注 |
|---|---|---|---|
| `bash` | `cmd` | `cwd`、`timeout_ms` | 读写 |
| `read_file` | `path` | `offset`、`limit`、`line_numbers`、`section`、`byte_offset`、`max_bytes` | 只读 |
| `edit_file` | `path`、`new_string` | `mode`（replace / insert_before / insert_after / append_end）、`old_string`、`replace_all`、`expected_revision` | 读写 |
| `write_file` | `path`、`content` | `expected_revision`（sha256 或 `"absent"` 仅新建）、`allow_repeats` | 读写 |
| `list_files` | `path` | `pattern`、`include_dirs`、`workspace` | 只读 |
| `file_search` | `paths`、`query` | `max_hits`、`workspace` | 只读 |
| `move_file` | `source`、`destination` | `overwrite` | 读写 |

## 2. 各件的上限、默认与护栏（描述 + 源码）

### read_file（`readfile.go`）

- 行号前缀默认开（`   42→...`）；`offset` 0 起正向翻页，负值从文件尾起（`-30` = 末 30 行，绝对值 ≤ 10000）；`limit` 默认 2000、上限 10000。
- 单次输出封顶 96KB，尾标给续读 offset（`readfile.go:126` 的字节窗口、`:452` 的「恰多 1 行被 Scan 读走」续读修复）。
- `section`：Markdown 标题选择器（子串、不分大小写），整节结构化返回、行号精确，不采样；无命中时报错并列出全部标题与行号（一次调用即得目录）。
- `byte_offset` / `max_bytes`：解码后文本的字节窗口（默认 16384、上限 24576），专给超长单行；与 `offset` / `section` 互斥。单行超 1MB 不读，尾标指路（`readfile.go:589`，2026-11-28 黄甲反馈）。
- 编码：UTF-8 / GB18030 / UTF-16 探测后解码为 UTF-8（`encoding.go`）。
- 二进制（前 8KB 见 NUL）：`.pdf/.docx/.xlsx/.xls` 等起 markitdown 子进程转 Markdown（`:632` 起）；图片（png/jpg/jpeg/gif/webp/bmp/tiff）**不返回视觉内容**，回执指路 `ocr` / `vision` 工具（`:288`）；转不出的 PDF 指路 `format_convert`（自动 OCR）。
- 尾标 `[revision sha256:…]`（`:591`）——给 `edit_file` / `write_file` 的 CAS 用。
- **没有**：token 级上限（按字节不按 token）、图片直出、按扩展名拒读的二进制清单、「先读后改」强制。

### edit_file（`editfile.go`）

- 精确串替换；`old_string` 须非空且唯一（否则 `replace_all`）；找不到时报错点名最接近的候选行。
- `insert_before` / `insert_after` 以 `old_string` 为唯一锚点；`append_end` 追加文件末尾。
- `expected_revision`：CAS（与 read_file 尾标的 sha256 比，原始字节比对；不一致 = `REVISION_CONFLICT`）。**可选**，不传即旧行为。
- 编码（GB18030 / UTF-16）与权限保留；插入文本跟随文件行尾风格；二进制拒改（`:46` 的编码探测决定）。
- 经 JSON 入参、不过 shell（嵌套引号 / 反斜杠 / 字面 `\n` 原样到达）。
- **没有**：read-before-edit 强制、唯一性模糊匹配（如忽略空白差异）、多段一次改（一次调用只改一处或全替）。

### write_file（`writefile.go`）

- 整文件覆盖写；自动建父目录；覆盖已有文件时保留其编码。
- `expected_revision`：sha256 或 `"absent"`（仅新建，已存在即拒）。
- `allow_repeats`：相邻重复行退化输出默认硬拦（模型复读故障），歌词 / 台词复沓类须显式声明。
- POSIX 根锚定路径闸（`helpers.go:53` `resolvePath`：`/tmp`、`/foo` 在 Windows 宿主被拒，曾因静默解析到旁车启动根下出过并发互删事故；`/d/foo` MSYS 形态放行）。
- 写入走临时文件 + 原子替换（`atomic.go`），并发写有文件锁（`filelock.go`）。
- **没有**：append 模式（由 `edit_file append_end` 顶替）、文件大小上限声明。

### list_files（`listfiles.go`）

- `path` 下递归列目录与文件；目录以 `/` 结尾标出；文件带字节数。
- `pattern` 是相对 `path` 的 glob（`/` 分隔、不分大小写）：`图件/*.png` 单层、`图纸/明细/*.md` 多层、`**/*.png` 任意深度（零层也可中——2026-12-27 修复）、`方案/**` 整棵子树、不含 `/` 时按条目名任意深度匹配（`*assets*`）。
- `include_dirs` 默认 true，只影响目录、文件照列。
- 排序：目录在前、其后按路径字典序（`:148`）；输出封顶 500 项并写明「仅列前 500 项」。
- 符号链接与 Windows junction 列为「链接 → 目标」，**不跟随、不下降**（Go 1.26 WalkDir 里 junction 是 `ModeIrregular`，`:123`）；不可读子树静默跳过。
- **没有**：`.gitignore` 感知、噪音目录跳过（`.git` / `node_modules` 照走）、mtime 排序、按修改时间截断、隐藏文件开关。本机大量用 junction（`C:\AI\models` → E: 等），被列成「链接」不下钻是刻意行为，但对「列模型目录」这类请求会显得空。

### file_search（`filesearch.go`，2026-12-27 整件重写）

- 字面量、不分大小写；**不给正则**（正则指路 `bash grep`）。
- 文本（UTF-8 / GB18030 / UTF-16）直搜；`.docx` 转文本后搜；`.pdf` 走文本层（扫描件在回执里标「未搜」）；表格 / pptx / 二进制 / 超大文件跳过并在回执里点名；`.git` / `node_modules` 等噪音目录自动跳过。
- `max_hits` 默认 50；**确有更多命中时回执才写明**；不存在的路径点名、不静默丢。
- 输出带结构化行号与多文件汇总（相对 `bash grep` 的差异点）。
- **没有**：输出模式（仅文件名 / 计数 / 内容）、上下文行、多行匹配、`.gitignore` 感知、文件类型过滤参数。

### move_file（`movefile.go`）

- 移动 / 改名；自动建目标父目录；目标已存在即拒（除非 `overwrite`）；跨卷回退 copy + remove。
- 覆盖正式交付面的 Office 件（docx / xlsx / pptx）时，旧文件留快照到 `.gaea/versions/`（按原相对路径分目录、文件名 = 旧文件修改时间），回执给快照路径。
- 源在系统临时目录内允许移入工作区；会话目录围栏（`fences.go:121` `SessionDirFenceRule`）。
- **没有**：copy 工具（复制走 `bash cp`）、批量移动、移动前自动快照非 Office 件。

### bash（`bashtool.go` + `bashguard.go` + `jobobject_windows.go`）

- Git Bash；整条命令作一个 `cmd` 字符串；超 6000 字符自动落临时 `.sh` 执行（`longCommandScript`）。
- `cwd` 不给时在旁车启动根（宿主仓库根，不是会话工作区）执行——MCP stdio 拿不到会话工作区。
- `timeout_ms` 默认 300000、上限 600000；返回或超时都收整棵进程树（Windows Job Object，2026-12-27 修复——V4 原件的结构体尺寸是错的，从未生效过），所以后台子进程不跨调用存活。
- 输出：stdout + stderr 合并，写时封顶 128KB（头 16KB + 尾 112KB + 省略标记）；非 UTF-8 输出按 GB18030 解码。
- 退出码如实取 `ProcessState.ExitCode()`（旧版失败一律 exit=1）；管道被后台子进程拖到 `WaitDelay` 才收尾时头行写明。
- 递归删除硬闸（静态分类器，不是 OS 沙箱）：盘根 / 用户主目录本身 / cwd 及其祖先 / cwd 之内的任何目标一律拒不执行；带变量或通配的目标 fail-closed；非递归删字面文件放行。
- 未终结 heredoc（rc=0 但带 bash 的 end-of-file 警告）升级为硬失败，绝不报成功。
- **描述里明写**：`NO sandbox and NO write-scope confinement`——命令以本进程完整权限运行。
- **没有**：后台运行、按命令的权限规则、退出码 1 的良性白名单、按 token 的输出帽、落盘全文 + 预览。

## 3. 七件共用的横切面

- **围栏**（`fences.go`）：凭据目录段（`.ssh`、`.aws`、`.config/gcloud` 等精确段 + 段序列）、凭据文件名（精确表 + 后缀表：`.pem`、`id_rsa` 等）、会话目录（读写各有口径）。
- **路径口径**：显式 `workspace` / `cwd` > 同调用里的绝对路径推出 > 读退回旁车启动根；新文件落点推不出即拒；POSIX 根锚定路径一律拒。
- **CAS**：`read_file` 尾标给 sha256，`edit_file` / `write_file` 可选校验；不传则无保护。
- **编码**：读侧 UTF-8 / GB18030 / UTF-16 探测解码；写侧保留原编码；bash 输出 GB18030 兜底。
- **版本纪律**：七件随旁车版本走（cost 0.6.0 / proposal 0.2.0），源码归属在 `check-plugin-versions` 守门范围内（2026-12-27 起扩到旁车 Go 源）。

## 4. 活体在位核验（只读，2026-12-27 13:24 重启后）

- 量具：`node scripts/session-log-scan.mjs --since 2026-12-27T13:24:00+08:00 --roots-only` 找会话，`--id <子串> --json` 读 `request/header.tools`。
- 13:24 造价会话（丰宁皮革，2 轮）：工具 65 件、mcp 31（旁车 24 + COM 7）；13:26 方案会话（太化南厂，3 轮）：76 件、mcp 41（旁车 30 + COM 7 + sculta 4）。
- 旁车七件全部在位；上游 read / read_image / write / edit / apply_patch / glob / grep / pwsh 零残留。
