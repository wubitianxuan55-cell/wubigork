# DSH 上游基座（dsh-v0.3.0-rc.4）文件工具族——取证稿

- 调研日：2026-12-27；源码 `C:\AI\Gaea\deepseek-harness`，tag `dsh-v0.3.0-rc.4`（HEAD `22a53e17f`），全程只读；「上游 master」一节用 raw.githubusercontent.com 当日核对。
- 取证：一路只读子代理通读源码；主代理对 16 条关键事实按行号逐条抽核（标 ✓），其余为子代理摘录、未逐条复核。
- 用途：`docs/gaea-filetools-peer-survey-2026-12-27.md` 的对照材料之一；也是 2026-12-27 文件工具切换的「上游现状图」。

来源代号：[RD] `packages/fs/tool-fs/src/read.ts` + `read-render.ts` ｜ [FO] `packages/util/file-operations/src/index.ts` ｜ [OP] `packages/fs/fs-observation-policy/src/index.ts` ｜ [PT] `packages/fs-patch/src/{parse,apply}.ts` + `packages/fs/tool-fs/src/patch/preflight.ts` ｜ [SC] `packages/fs/tool-fs-search/src/{glob,grep,search-core}.ts` ｜ [SB] `packages/fs/fs-sandbox/src/containment.ts` ｜ [PW] `packages/tool-pwsh*/src/*` + `pwsh-local/src/index.ts` ｜ [RG] `packages/util/ripgrep/src/index.ts`

## 1. read（上游）

- ✓ 默认且最大 2000 行：`export const READ_LIMIT = 2000` —— [RD] `read.ts:16`
- ✓ `offset` 是 1 起的**行号**（旁车 read_file 是 0 起），默认 1 —— [RD] `read.ts:105`
- ✓ 单行截断 2000 字符、总字节 50KiB：`READ_MAX_LINE_LENGTH = 2000` / `READ_MAX_BYTES = 50 * 1024` —— [RD] `read-render.ts:11,14`
- ✓ 截断提示：`(Output capped. Showing lines ${outcome.offset}-${endLine}. Use offset=${endLine + 1} to continue.)` / `(Showing lines A-B of N. Use offset=B+1 to continue.)` / `(End of file - total N lines)`；行格式 `${line.number}: ${text}` —— [RD] `read-render.ts:174-183`
  - **与反馈池的对账**：fbmy4empfy-0 说「read 截断静默、不给续读 offset」——rc.4 源码的尾标是带续读 offset 的（上两行原文），反馈描述的现场与 rc.4 源码对不上，原因未核（当时跑的构建是否即 rc.4 未查）；「offset 越界直接报 out of range、读不了末尾 N 行」与源码相符（`read-render.ts:102`，子代理摘录）。
- ≥10MiB 流式读、逐块解码 —— [RD] `read.ts:22`、`fs-local/src/fsio.ts:153`
- ✓ 编码只认 UTF-8：`new TextDecoder('utf-8', { fatal: true })`，前 8192 字节见 NUL 即 `binary file`；**无 BOM 写回、无 UTF-16 / GBK 探测**——UTF-16 文件因 NUL 被判二进制 —— [FO] `index.ts:313-323`
- read_image 仅 PNG / JPEG / WebP / GIF（扩展名 + 魔数，大图降采样，须模型声明 image 输入）；PDF 读取未查到 —— [RD] `read-image.ts:30-36,292-297`
- read-target：resolve + 单次 stat + 必须普通文件，并向 `fs/observed` 发 present / absent 观察 —— [RD] `read-target.ts:20-53`

**对旁车七件的含义**：read 的语义（行号窗口 / 续读 / 字节帽）与旁车 read_file 同构；上游把「只认 UTF-8」做成硬规则，旁车做的是编码探测 + 保持——在中文 Windows 现场（GB18030 / UTF-16 的招标文件、台账）这是切换的主要收益之一。

## 2. edit（上游）

- ✓ 字面匹配、大小写敏感、**无空白容差**，双方先 CRLF→LF 归一：`const oldString = normalize(edit.oldString)` … `content.split(oldString).join(normalize(edit.newString))` —— [FO] `index.ts:425-434`
- ✓ 多命中且未 `replace_all`：`old_string matched ${matches} times in "${display}"; provide a more specific old_string or set replace_all to true`（`FS_AMBIGUOUS_EDIT`）；零命中：`old_string was not found in "${display}"`（`FS_EDIT_NOT_FOUND`）—— **不报最接近候选、不报替换处数**（反馈 fbmy4drjjz-0 / fbmy4drusu-0 属实）—— [FO] `index.ts:430-433`
- ✓ CRLF 风格按前 4096 字节采样判定、写回还原 —— [FO] `index.ts:302-310`
- ✓ 先读要求**不是工具层硬规则**：默认无条件编辑；由独立插件 `fs-observation-policy` 监听 `fs/edit-intent` 才强制：`${verb} requires reading "${target.displayPath}" first`（`FS_NOT_OBSERVED`）；版本基元 `dev:ino:size:mtimeNs:ctimeNs` —— [FO] `read.ts:126-130` 注释、[OP] `index.ts:91,256`
- 不可解码文件整文件 fatal 解码，非 UTF-8 / NUL 即 `FS_NOT_TEXT` —— [FO] `index.ts:319`

**对旁车七件的含义**：匹配强度与旁车 edit_file 相当（旁车多三档行匹配兜底 + 最接近候选行 + 替换计数 + insert / append 模式 + 编码保持）；「先读后改 + 版本校验」上游靠外挂策略插件，旁车是可选 CAS——同一思路的两种落法。

## 3. apply_patch（上游独有，旁车无对应件）

- ✓ V4A 格式，移植自 OpenAI Codex rust-v0.158.0 parser —— [PT] `parse.ts:2,9-15`
- `@@ context` 锚是**单行**上下文，从单调游标起顺序搜索；`*** End of File` 只搜尾部候选 —— [PT] `apply.ts:72-79,36-41`
- ✓ 四级模糊匹配（大小写仍敏感）：`const MATCH_PASSES = [(value) => value, (v) => trimWhitespace(v, false), (v) => trimWhitespace(v, true), normalizePunctuation]`（原样 → 去尾空白 → 去两端空白 → 标点归一）—— [PT] `apply.ts:29-34`
- ✓ 失败不落盘、报首个失配 hunk：`cannot patch "${target}": hunk at patch line ${n} (${stage}) does not match — ${preview}` —— [PT] `preflight.ts:116-125`
- preflight = 只读模拟全部操作（存在性 / 普通文件 / 未读保护 / 符号链接源拒 / 二进制 / 逐 hunk 匹配），任一拒收整包不执行；开始后顺序执行、**失败不回滚** —— [PT] `preflight.ts:90-134`、`apply-patch.ts:24-27`

**对旁车七件的含义**：「全包预检 + 模糊锚匹配」是上游独有强项；代价是 V4A 格式对模型输出的格式纪律要求高（错一格整包拒）。切换批里「apply_patch 差异定位」那条反馈仍是 blocked。

## 4. write（上游）

- 默认无条件原子 create-or-overwrite；同样靠观察策略插件产出 `createIfAbsent` / `replaceIfVersion` CAS 意图 —— [RD] `write.ts:4-6,118-120`
- 原子发布：同级暂存目录 `.name.pid.uuid.tmpdir` + Windows `ReplaceFileW`（保留目标 ACL / DACL）—— [FO] `fs-local/src/fsio.ts:34-45`、`fs-local/src/win32.ts:117-134`
- 父目录递归创建 —— [FO] `index.ts:476`；「先读再覆写」仅系统提示引导（`write.ts:69`），非强制。

## 5. glob / grep（上游）——**含一条根因勘误**

- ✓ 底层是打包的 ripgrep（`@vscode/ripgrep`，本机 ripgrep 15.0.0），argv 直传、无 shell；一律加 `--no-config` 防 `RIPGREP_CONFIG_PATH` 注入预处理器 —— [RG] `index.ts:14-41`
- ✓ glob argv：`--files --glob=<pattern> --sort=modified --no-ignore --hidden` + 每个 VCS 目录两条否定 glob；默认上限 100（注释写「matching Claude Code's default GlobTool result limit」），超限全量落 spill 文件 —— [SC] `glob.ts:26,113-129,399`
- ✓ grep：`--json --regexp=… --glob=… -- path`，默认尊重 .gitignore；上限 250、单行预览 2000 字节（UTF-8 边界保齐）—— [SC] `grep.ts:30,36,121-126`
- ✓ 退出码：0 / 1 都算正常；rg 退出 2 且有结果 = 部分搜索，保留结果并附 `(Incomplete result: ripgrep reported an error for part of this search, so some results are missing.)` —— [SC] `search-core.ts:166-173,179`
- ✓ 原始 stdout 帽 20MB（`RAW_OUTPUT_MAX_BYTES = 20_000_000`）、超帽整体报 `SEARCH_RAW_OUTPUT_OVERFLOW`；工具超时默认 30 秒 —— [SC] `search-core.ts:39,46`
- 非 UTF-8 文件名解码为 U+FFFD —— [RG] `index.ts:55-57`
- ✓ 剪枝白名单：pattern 含 `/` 且目录段全匹配 `/^[\w .-]+$/` 才做剪枝，中文目录段跳过剪枝（只降性能）—— [SC] `glob.ts:105-106`

### 根因勘误：「中文路径缺陷」实为 cwd 锚定缺陷（2026-12-27 钉死）

- **现场**（反馈池 `home/storages/gaea-feedback/model/fbmy4em0f7-0.json`、`fbmy4empfn-0.json`）：`glob(path="D:\新工作\2632丰宁皮革\方案\编制", pattern="图件/*.png")` 与 `"图件/*"` 均回 No files found，目录实有 21 张图；同会话 `pattern="53c25df6….jpg"`（无目录段）正常命中。
- **上游机制**：✓ `runRipgrep` 把 rg 的 **cwd 设成会话工作目录**（`const workdir = exec.agent === undefined ? process.cwd() : await ctx.workingDirectory.ensure(exec.agent, exec.signal)`，`search-core.ts:297-299`），搜索根另用 `path` 当位置参数（`glob.ts:376` `input.path === undefined ? '.' : toWorkdirRelative(input.path, run.workdir)`）。
- **ripgrep 规则**（实测，rg 15.0.0 / Windows）：带中段斜杠的 `--glob` 是锚定 glob（官方 GUIDE 只有「Globs are interpreted in exactly the same way as `.gitignore` patterns.」一句，锚定相对谁未明文），**按 rg 进程 cwd 的相对路径整段匹配，不是相对搜索根**。
- **复现**（量具 `scripts/upstream-glob-anchor-repro.mjs`，12 组对照全合预期；真实目录 `--field` 模式复核）：

  | rg 的 cwd | path | pattern | 命中 |
  |---|---|---|---|
  | 会话工作目录 `D:\新工作\2632丰宁皮革` | `…\方案\编制` | `图件/*.png` | **0**（现场原样） |
  | 同上 | 同上 | `*.png` | 21 |
  | 同上 | 同上 | `**/图件/*.png` | 21（绕法） |
  | 同上 | 同上 | `方案/编制/图件/*.png` | 21（绕法） |
  | `…\方案\编制`（= path） | `.` | `图件/*.png` | 21 |

  临时样本树里**纯 ASCII 目录段 `assets/*.jpg` 同样零命中**——与中文无关；「中文路径」只是现场工作区恰好全中文的巧合。
- **上游修没修**：2026-12-27 核对 master——`runRipgrep` 仍 `cwd: workdir`（会话目录），`glob.ts` 仍把 `input.path` 当位置参数、无「把 cwd 设成搜索根」的代码。**未修**。
- **描述与实现对账**（主代理读 `glob.ts:337-340`）：工具描述写 pattern「include a separator to anchor the depth」、`path` 写「Directory to search in. Defaults to the session workspace」——对模型的承诺是「带斜杠即相对搜索目录定深」，实现却在 `path` 给了别的目录时仍按会话目录锚定。属实现缺陷（不是描述问题）；只有 `path` 恰为会话工作目录时两者一致。
- **修法（给上游的最小改动）**：给了 `path` 时以解析后的搜索根为 cwd、位置参数改 `.`（或把用户 pattern 换算成相对会话目录的全路径）；剪枝白名单不认中文只影响性能，可一并改成 `\` 转义 + 任意非 `/` 段。
- **对我们的含义**：① 2026-12-27 切换提交（`1726e88`）说明与七条反馈标题里的「中文路径缺陷族」应读作「上游 glob 的 cwd 锚定缺陷 + read / edit / glob 的功能缺口」——切换决定不变（缺口是真的、旁车七件在我们手里），但对外表述与后续向上游报障要用真根因；② 旁车 `list_files` 的 pattern 相对 `path` 匹配，语义是对的；③ 其它预设（编程 / 文学 / 聊天）仍挂着上游 glob——**同病仍在**：只要 `path` ≠ 会话工作目录且 pattern 带目录段就恒空，提示词层面的绕法是 pattern 加 `**/` 前缀或写相对会话目录的全路径。

## 6. 沙箱与写域（上游）

- ✓ `isPathUnder`：先词法前缀比较（Windows 上不分大小写：`caseSensitive = process.platform !== 'win32'`），不一致时回退为逐级 stat 比 `dev:ino` 身份（识别 8.3 短名 / 大小写别名）—— [SB] `containment.ts:56-76`
- `fs-local` 的 cwd 只是解析默认值、不是边界（`fs-local/src/index.ts:52-57` 注释）
- exec-host：文件操作经 `ctx.execHosts` 跑在文件所在机器的常驻执行宿主上；每笔变更携带 sandbox policy，由 daemon 侧文件卫兵在碰文件前拒（`FS_SANDBOX_DENIED`）；读不受限；按 `handle\0realpath` 串行化变更锁 —— `fs-exec-host/src/index.ts:1-13,100-113,152`、`fs-local/src/index.ts:91-135`
- **缺省态是本机无界直写**：观察策略、沙箱、exec-host 三层均可缺省。

## 7. tool-pwsh（上游，Windows 上顶替 bash）

- 每次调用新起 `pwsh -NoLogo -NoProfile -NonInteractive -Command <命令>`（命令是单个 argv 元素）—— [PW] `pwsh-local/src/index.ts:193-199`
- 每条命令前钉 UTF-8（针对 PS5.1 的 OEM 代码页乱码）：`[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)` —— [PW] `pwsh-local/src/index.ts:40-49`
- ✓ 默认超时 120s、上限 600s、单流内存尾 64KB、宽限 3s：`timeoutMs: 120_000 / maxTimeoutMs: 600_000 / maxOutputBytes: 64_000` —— [PW] `pwsh-local/src/index.ts:126-134`
- 截断保尾部并注 `[output truncated; full output: <spillPath>]` —— [PW] `tool-pwsh/src/render.ts:19-22`
- 后台：`run_in_background` 进 `ctx.jobs` 注册表；**前台超时默认转后台**（`promoteOnTimeout` 默认 true）—— [PW] `tool-pwsh/src/index.ts:63-71`、`background.ts:56-67`
- 进程树收尾：Win32 Job Object + 进程表遍历 children-first taskkill —— [PW] `subprocess/win32-process/src/index.ts`、`subprocess-local/src/windows-inspector.ts:42-53`
- persistent 版：owner 级 PTY 常驻 shell（跨调用保留 cwd / env），默认超时 300s、输出 16000 字符 —— [PW] `tool-pwsh-persistent/src/index.ts:455-483,58-62`

## 8. 上游测试覆盖（Windows 与非 ASCII）

- Windows 用例存在但**零中文路径用例**：`fs-local/tests/win32.spec.ts`、`filesystem.spec.ts`、`fsio.spec.ts`、`patch-mutations.spec.ts`、`fs-exec-host/tests/{edit-cases,exec-host}.spec.ts`、`tool-fs-search/tests/tools.spec.ts:887`（`it.skipIf(process.platform === 'win32')`）。
- 非 ASCII 唯一一例是内容而非路径：`fs-local/tests/filesystem.spec.ts:692-699`（CJK 内容按 UTF-8 字节算预算）。
- glob 的「path ≠ cwd + 带目录段 pattern」场景有没有测试：未核（按根因推断没有，否则早红）。

## 值得借鉴的做法（子代理归纳 + 主代理补充，取舍见总结文档）

1. read 截断尾标给**下一步的确切 offset**，三种结局各有文案（截断 / 未完 / 到尾）（§1）。
2. 先读后改 + 版本基元（dev:ino:size:mtimeNs:ctimeNs）做成**可插拔策略插件**，默认不强制、要强制装一件（§2）。
3. apply_patch 的全包只读预检（任一拒收整包不执行）+ 四级模糊锚匹配（§3）。
4. 原子发布用同级暂存目录 + `ReplaceFileW` 保留目标 ACL（§4）。
5. rg 调用加 `--no-config` 防 `RIPGREP_CONFIG_PATH` 注入预处理器；结果超限落 spill 文件而不是截断丢（§5）。
6. rg 退出码三分（0 / 1 正常、2 且有结果 = 部分搜索，保留结果并注明不完整）（§5）。
7. glob 结果按修改时间排序、上限 100（§5）。
8. 写域约束分三层且可缺省（观察策略 / 沙箱 / exec-host 卫兵）（§6）。
9. pwsh 前台超时默认转后台 + 输出截断保尾部并给 spill 全文路径（§7）。
10. 每条命令前钉控制台 UTF-8，根治 PS5.1 OEM 乱码（§7）。
