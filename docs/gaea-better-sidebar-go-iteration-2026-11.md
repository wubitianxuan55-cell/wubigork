# gaea × DSH-better-sidebar：Go 增量复刻长期迭代与优化交接

> 状态：**活跃专项 / 唯一交接入口**（2026-11-12 建立）。
>
> 目标：在现有 gaea 上增量复刻 `DSH-better-sidebar` 中适合 gaea 的能力。
>
> 硬边界：**不重写 gaea**；保留既有会话、任务、Office、记忆、导航和整体 UI 架构；**侧聊服务明确不做**
> （**2026-12-05 用户令翻案**：右栏改挂官方插件，侧聊 / 终端 / 子代理三 tab 本批一起做，见 §6 X1 与 §10 D11）。
>
> 上游基线：`dsh-better-sidebar v0.33.0`，解析后 commit `0f4b87c49dc6ae4aef7371be0a78f9d277a7b4e0`（2026-11-24；参考克隆 `C:\AI\re\dsh-better-sidebar`）。
>
> 当前批次：**改道挂官方插件（2026-12-05 用户令）——第 1~3 步、多板块共宿主、4-1a、4-1b、4-2 与收口补刀已完成并装机**：Git 模型目录 / 钉选 / 提交说明、ZIP 归档、自定义协议外部打开、workflow 空表、产物「树中定位」、官方子代理树 / `subagents.live`、9 个 `sidechat.*`、侧聊 WS、子会话历史尾、登记会话根围栏、主区通用文本预览交官方编辑器均接通；当前方法面 **51 实现 / 2 降级 / 0 缓期**，绑定 668。提交 `8b64f3ce`，包 `gaea-better-sidebar-20261205-8b64f3ce`，真壳 27/27。剩余 teams 2 因 gaea 无共享任务板；终端另立 ConPTY 专项。细目见 §6 X1、§10 D11 与 §11 台账。
> 同日追加：产物卡片与面板布局已优化并随主树日常构建装机——常显路径、1-based 轮次、验收进度、固定更多操作、横向版本工具簇、460px 窄栏两行标题；宽栏产物两列，文件变更宽栏三组并排，产物/变更约 62/38 分区。输入框上方的旧交付停靠条已彻底删除。
> 同日再追加：右栏已补 DSH 式双格分栏与全屏，并安装 Office 0.2.0 / Audio 0.1.0 / Video 0.1.5。**2026-12-05 晚间按用户令再翻案**：DOCX / XLSX / PPTX 只走上游 Office 插件，Gaea 手写 Office 浏览回退已退役；增强 XLSX 的 ExcelJS OOXML 样式映射，PDF 改用浏览器原生 Blob 查看器。新装机版已实际复开带格式 XLSX，PDF 也已验收 294 页矢量文档。
> 同日收口包：整批提交 `a83f0f4b`，干净工作树前端 7058 modules / 38.56s、Wails 49.196s、payload 冒烟 200；包 `releases/gaea-sidebar-workbench-20261205-a83f0f4b/`，装机 PID 17416。payload/build/bin/装机位四件哈希一致，payload ZIP / source ZIP / `PACKAGE-INFO.md` / `SHA256SUMS` 已落盘。
> 上一批次：路线图 F/F2/F3/G1/G2 全清并入 main + 真机双实证 + 全仓验证扫全绿 + 右栏运行时扩展注册（2026-12-03）；右栏不再是静态枚举：内置 Tab 与运行时扩展统一进动态注册快照，外部 Tab/viewer 必须使用命名空间 id，文件数据仍只经宿主 Preview/Wails 围栏。
> W1 三选项（A/B/C）待拍板（决策备忘 `docs/gaea-w1-bottom-workbench-decision-2026-11.md`）；X1 维持产品门；发版门欠账（v4.530~543 十四版折段）考古表见 `docs/archive/gaea-day-log-2026-11-13.md` §13。

本文替代旧的 2026-09 滚动规划，作为后续新会话的恢复入口。旧文档
`docs/archive/gaea-dsh-better-sidebar-long-term-distill-plan-2026.md` 只保留历史调研和早期阶段台账，
不再据此判断当前完成度。

## 0. 新会话先做什么

### 0.1 必读顺序

| 顺序 | 文件 | 用途 |
|---|---|---|
| 1 | `.gaea/AGENTS.md` | 项目级强制约定、构建纪律和当前专项入口 |
| 2 | 本文 | 本专项目标、现状、路线、风险和交接协议 |
| 3 | `.gaea/progress.md` | 最近实际执行记录 |
| 4 | `.gaea/todos.md` | 尚未完成和等待拍板的事项 |
| 5 | `docs/gaea-build-guide.md` | 只有做构建、装机、打包、产物核验时才读，但必须读后执行 |

### 0.2 开工检查

新会话不要直接假设代码已提交，也不要从旧文章推断缺口。先执行：

```powershell
git status --short --branch
git log -5 --oneline --decorate
```

然后确认：

1. 当前功能基线已提交为 `f49ea150`；先确认 HEAD、分支和未提交改动，不 reset、不 checkout、不 stash。
2. 用户是否已指定下一批；未指定时按本文 §6 的顺序推进，不自行重开已拒绝项。
3. 是否只做文档、代码、构建或装机。构建与装机必须另走 `docs/gaea-build-guide.md`。
4. 主工作树若仍有平行测试优化改动（`.gitignore`、`frontend/package.json`、
   `frontend/src/test/setup.ts`、`frontend/vite.config.ts` 等），不得混入本专项提交或发布包。

### 0.3 事实优先级

发生冲突时按以下顺序判断：

1. 用户当前明确指令。
2. 当前源码、测试和 Git 工作树事实。
3. 本文与 `.gaea/progress.md`。
4. 上游源码、CHANGELOG 和设计文档。
5. 上游 README。
6. 旧规划与归档文档。

用户已确认过 README 不是完整能力事实源。回源时必须同时读
`src/`、`CHANGELOG.md`、`docs/plans/`；README 只用于安装说明和概览。

## 1. 目标、边界与产品原则

### 1.1 最终目标

把 better-sidebar 中经过验证的工作台能力重新设计为 gaea 的原生能力：

- Go 是文件系统、Git、上传、监听、并发与安全语义的权威层。
- React/TypeScript 负责树、编辑器、标签页、预览和交互反馈。
- Wails binding 是唯一桌面桥；前端通过现有 bridge、mock、spaceBindings 和生成绑定接线。
- 每批功能都能独立验收、独立回滚并进入长期维护。

### 1.2 明确不做

| 项 | 决策 |
|---|---|
| 从头重写 gaea | **不做** |
| 把 better-sidebar 的 Node/Cordis 宿主搬进 gaea | **不做** |
| 另起一套聊天、会话、任务、Office 或导航系统 | **不做** |
| 侧聊服务 / 侧边对话 | **不做**；除非用户未来明确翻案（**2026-12-05 已翻案**：用户令挂官方插件并把侧聊 / 终端 / 子代理三 tab 纳入本批，见 §6 X1） |
| 照搬上游无工作区围栏的 fs 路由 | **不做**；gaea 保持更严格围栏。2026-12-05 收口补刀已落实：桌面宿主只认显式登记会话根，切会话注销旧根；文件 / Git / 归档 / changes / subagents / sidechat / 外部 reveal 均做根内约束，文件目标另做词法 + realpath 双层校验 |
| 为了“像素一致”牺牲现有 Office 编辑和证据链 | **不做** |

### 1.3 借鉴方式

- 上游许可为 MIT，但仍按“机制重推导”处理：学习交互形状、状态机、边界与验收方法，不复制整套实现。
- 优先复用 gaea 已有组件、事件、store、diff、预览和任务能力。
- 新前端能力必须同时处理真机、旧后端回退、浏览器 mock 和测试契约。
- 大文件字节不经过无界 JS 桥；能走原生选择器就优先走原生选择器。

## 2. 当前事实基线

### 2.1 Git 状态

截至 2026-11-12 打包收口时：

- 当前分支：`main`，跟踪 `origin/main`。
- 功能提交：`f49ea1500026526b822c80be39cfb08d06026869`
  （`feat-office-dsh-better-sidebar-workbench`），父提交
  `daaa00654d1db7b1e0676bace326c878a1f83cae`。
- 功能提交共 80 个文件，`7,786 insertions / 374 deletions`。
- 本收口文档与包记录作为功能提交之后的独立文档提交，不与源码功能混写。
- 尚未 push；构建时 `main` 相对 `origin/main` ahead 1，包元数据提交后 ahead 2。
- 未覆盖 `C:\AI\gaea-app` 的正式安装版。
- 主工作树仍有不属于本专项的平行测试优化改动和未跟踪测试加速件；它们未进入
  `f49ea150`、独立构建树或发布包。既有 `releases/**` 未跟踪压缩包属于用户产物，不得清理。
- 本包记录位于 `releases/gaea-bettersidebar-20261112-f49ea150/`；ZIP/TAR 仅留磁盘，
  `PACKAGE-INFO.md` 与 `SHA256SUMS-f49ea150.txt` 入库。

### 2.2 上游基线

- 产品：`omdsh-dev/DSH-better-sidebar`
- 版本：`v0.33.0`
- 注解 tag 对象：`e04a946b16484fceb4d5b824c2e04ec951d8feee`
- 解析 commit：`0f4b87c49dc6ae4aef7371be0a78f9d277a7b4e0`
- 提交日期：2026-11-24
- 上游宿主基线：DSH `>=0.2.2-rc.3 <0.3.0`

从旧规划的 v0.18.0 到当前 v0.33.0，文件工作台新增或强化了：

- 批量列目录与只监听展开目录；
- Git 状态着色与目录汇总；
- 多选、Shift 范围选择、批量删除/ZIP 下载；
- 新建文件/文件夹、重命名、删除；
- 上传文件/文件夹、拖放上传与打包进度；
- 排除规则、目录链折叠、文件图标、双来源“打开方式”；
- 编辑器外部修改检测、EOL/编码保持、草稿保护；
- 5MB 单次读取边界、超大文件分页、JSONL 记录卡；
- Agent 会话文件变动、Git staged/unstaged、统一文件变动页和只读提交图。

上述只是本轮回源得到的能力地图，不代表 gaea 已完成。

### 2.3 当前质量与交付快照

功能提交前的 F1 验证记录：

- `frontend npm run build`：通过。
- 前端全量：**483 个测试文件 / 4301 个用例通过**。
- 定向 ESLint：通过。
- `go vet ./internal/gaea/workbench ./internal/app`：通过。
- Go 全量（排除语音环境相关两包）：通过。
- Wails 构建：成功。
- 正式路径冒烟：`/api/health` 200。
- `gofmt -l internal/gaea/workbench internal/app/gaea_workbench.go internal/app/gaea_workbench_test.go`：无输出。
- `git diff --check`：无空白错误，仅有 Windows 行尾转换 warning。

正式可交付构建来自仓内独立干净工作树
`.worktrees/pkg-f49ea150`，检出提交精确为 `f49ea1500026526b822c80be39cfb08d06026869`，
构建前 `git status --porcelain` 为空：

- 前端生产构建：`npm.cmd run build` 通过，Vite `20.38s`。
- Wails：`v2.13.0`，Go `1.26.10 windows/amd64`，ucrt64 GCC `16.1.0`，
  `CGO_ENABLED=1`、系统默认 TMP/TEMP；完整构建 `50.158s`，bindings 未跳过。
- exe：`gaea.exe`，`62,486,528` bytes，SHA256
  `986C89666AB1588D10E0881AAEBA8129B35EC62577034FA88C1A2155F419EE96`。
- 三只 DLL 由 `build/voice-dlls` 派发到 exe 同目录；哈希见包内
  `SHA256SUMS-f49ea150.txt`。
- 冒烟：同一四件套放入
  `releases/gaea-bettersidebar-20261112-f49ea150/payload/` 后，以绝对正式路径执行
  `scripts\smoke.ps1`；`/api/health` 200，`{"status":"ok"}`，PID 30100 已回收。

本次包产物：

| 文件 | 大小（bytes） | SHA256 |
|---|---:|---|
| `gaea-f49ea150-preview.zip` | 32,502,355 | `7038DDBE20F3B5A6821BE9D7140BF69257E9037940F3E6EAEB6C7D1E0E2A172A` |
| `gaea-f49ea150-source.tar.gz` | 39,080,619 | `776686C69D939C4DB8720531705C0CFEFCB6D62E6F5845B7222AE7F411C236FC` |

预览 ZIP 根目录只有 `gaea.exe` 与三只 DLL；源码包由
`git archive --format=tar.gz --prefix=gaea-f49ea150/ ... f49ea150` 生成，内容严格来自提交。
Wails 生成器仍打印既有 `Not found: time.Time`，并在构建后重写生成绑定；这属于已知生成物噪声，
本次 build 与 smoke 均成功。本机直接从 `.worktrees` 路径启动 exe 会被系统策略拦截，
因此包构建必须把同一 payload 放到 releases 正式路径后再冒烟。

F2.1 增量验证（2026-11-12，未再跑全量构建）：

- `gitStatusInk.test.ts` + `FileTree.test.tsx`：**2 文件 / 23 用例通过**。
- 相关 4 个文件的定向 ESLint：通过。
- 覆盖 Git X/Y 分类、冲突优先级、Windows 路径归一、未跟踪目录折叠、文件徽标与目录汇总点。

F2 全项增量验证（2026-11-12，未跑 Vite/Wails 构建）：

- Go：`filefilter`、`workbench` 定向测试通过；`internal/app` 的搜索/资料/工作台定向测试通过；三包 `go vet` 通过。
- 前端：FileTree、Composer、文件树偏好/紧凑/图标/Git 映射与 mock 契约共 **8 文件 / 53 用例通过**。
- `tsc -b --force`：通过。
- 相关前端文件定向 ESLint：通过。
- 绑定生成：`gen_bindings` 与 `wails generate module` 成功，方法数仍为 745。

F3 增量验证（2026-11-12，未跑 Vite/Wails 构建）：

- 前端 12 个相关测试文件 / **99 用例通过**。
- `tsc -b --force`：通过。
- 相关 23 个文件定向 ESLint：通过。
- 覆盖 JSONL 记录卡、Markdown 目录、相对/file/data 图片解析、超长 diff 行、脏稿关闭确认。

G1.1 增量验证（2026-11-12，未跑 Vite/Wails 构建）：

- `gitStatusStore`、GitPanel、FileTree 定向测试：**3 文件 / 29 用例通过**。
- `tsc -b --force`：通过。
- 6 个相关文件定向 ESLint：通过。
- 两组件同时订阅时只共享一个 in-flight `GaeaGitStatus`；Git 面板已增加“Git / 本轮文件”镜头。

G1.2 增量验证（2026-11-12）：

- Go App Git 定向测试：通过。
- `go vet ./internal/app`：通过。
- 覆盖父级仓库根发现、嵌套工作区相对路径归一、仓库外变更过滤、porcelain `-z` rename 目的路径解析、无提交分支名。

G1.3 增量验证（2026-11-12）：

- 统一树纯函数、树组件与 GitPanel 定向测试：**3 文件 / 12 用例通过**。
- `tsc -b --force`：通过。
- 2 个实现文件与 4 个相关测试/组件定向 ESLint：通过。

G1.4 增量验证（2026-11-12）：

- 统一树、统一树组件与 GitPanel 定向测试：**3 文件 / 14 用例通过**。
- `tsc -b --force`：通过。
- 相关实现/测试定向 ESLint：通过。

G1.5 增量验证（2026-11-12）：

- 统一树、统一树组件与 GitPanel 定向测试：**3 文件 / 16 用例通过**。
- `tsc -b --force`：通过。
- 统一树/GitPanel 实现与测试定向 ESLint：通过。

## 3. 当前架构与代码落点

```text
React FileTree / FilePreview / paneTabs
                │
                ▼
gaea/lib/bridge + spaceBindings + generated Wails bindings
                │
                ▼
internal/app/gaea_workbench.go（门面、原生对话框、事件）
                │
                ▼
internal/gaea/workbench（Go 权威）
  fs.go     list / create / rename / delete / export
  text.go   read / page / encoding / EOL / CAS write
  upload.go chunk upload / native import / rollback
  watch.go  expanded-dir fsnotify / debounce
```

### 3.1 后端文件

| 文件 | 职责 |
|---|---|
| `internal/gaea/workbench/fs.go` | 批量目录、符号链接分类、创建、重命名、永久删除、单文件导出、目录/多选 ZIP |
| `internal/gaea/workbench/text.go` | 5MB 可编辑读取、256KB 分页、编码/EOL 检测、mtime 乐观并发、原子写 |
| `internal/gaea/workbench/upload.go` | 3MB 分片上传、2GB 总预算、原生文件/文件夹导入、拒绝静默覆盖、失败回滚 |
| `internal/gaea/workbench/watch.go` | 精确监听展开目录、150ms 去抖、按受影响层级推送 |
| `internal/gaea/workbench/workbench_test.go` | 文件操作、路径围栏、编码/EOL、冲突、上传、导入、监听、ZIP 回归 |
| `internal/gaea/filefilter/exclude.go` | 默认噪音、用户 glob、路径锚定和 ** 通配；树、搜索、watcher 共用 |
| `internal/app/gaea_workbench.go` | Wails 门面、上传管理器/监听生命周期、原生选择器、保存对话框 |
| `internal/app/gaea_workbench_test.go` | 门面级 CRUD、分块上传、文本冲突与编码回归 |

### 3.2 前端文件

| 文件 | 本批变化 |
|---|---|
| `frontend/src/gaea/components/FileTree.tsx` | 批量列目录、展开目录实时刷新、多选/Shift、创建、重命名、永久删除、上传、ZIP、拖放、旧后端回退 |
| `frontend/src/gaea/components/ExplorerView.tsx` | 改名/删除向 pane tab 传播 |
| `frontend/src/gaea/lib/paneTabs.ts` | 文件名或目录子树改名时重定向已开 tab；删除时关闭对应子树 |
| `frontend/src/gaea/components/FilePreview.tsx` | 截断正文先完整读取再编辑、mtime 写回、5MB 保存、超大文本分页追加 |
| `frontend/src/gaea/lib/fileTreePrefs.ts` | 按工作区持久化用户排除规则与紧凑目录偏好 |
| `frontend/src/gaea/lib/fileTreeCompact.ts` | 单子目录链解析、深度封顶和缺失级预取前沿 |
| `frontend/src/gaea/lib/fileIcon.tsx` | 办公/代码/配置/压缩/图片/数据库文件类型图标 |
| `frontend/src/gaea/lib/jsonlRecords.ts` | JSONL 逐行解析、坏行保留、500 条/4000 字预览预算 |
| `frontend/src/gaea/components/JsonlPreview.tsx` | 记录卡/原文切换与无效行可见降级 |
| `frontend/src/gaea/lib/markdownOutline.ts` / `MarkdownToc.tsx` | Markdown 标题提取、浮动目录、滚动高亮与点击定位 |
| `frontend/src/gaea/lib/markdownImage.ts` | 相对路径、Windows drive、file URL 到工作区媒体路径解析 |
| `frontend/src/gaea/lib/editorDrafts.ts` | 多预览 owner 脏稿登记、关闭/导航确认与 beforeunload |
| `frontend/src/gaea/lib/gitStatusStore.ts` | Git 状态单一轮询源、in-flight 去重、focus/30s 刷新与 revision |
| `frontend/src/gaea/lib/unifiedChangesTree.ts` | Git 与 Agent 变更按路径合并、工作区路径归一、目录 rollup |
| `frontend/src/gaea/components/UnifiedChangesTree.tsx` | 目录树、Git 暂存/工作区徽标、Agent 次数徽标与文件打开 |
| `internal/app/gaea_git.go` | 父级仓库根发现、嵌套工作区状态归一/过滤、NUL porcelain 解析与硬化 Git 执行 |
| `frontend/src/gaea/lib/types/files.ts` | 工作台 Level/Entry/Mutation/Upload/Text/Page/Write 类型 |
| `frontend/src/gaea/lib/bridge/*`、`spaceBindings.ts` | 绑定注册、work 空间归属和运行时映射 |
| `frontend/src/gaea/lib/mock/*` | 浏览器 mock、签名与测试回退 |
| `frontend/wailsjs/go/app/OfficeB.*`、`models.ts` | Wails 生成绑定与模型 |

F1 新增 17 个 Wails 方法，绑定面由 728 变为 **745**。

### 3.3 F1 绑定清单

| 方法 | 作用 |
|---|---|
| `GaeaListDirBatch(paths)` | 一次请求批量列多个展开层 |
| `GaeaFileTreeWatch(paths)` | 用当前展开目录集合重建 watcher |
| `GaeaCreateWorkspaceFile(parent, name)` | 新建空文件 |
| `GaeaCreateWorkspaceFolder(parent, name)` | 新建目录 |
| `GaeaRenameWorkspacePath(rel, name)` | 同目录内重命名 |
| `GaeaDeleteWorkspacePaths(paths)` | 永久删除文件或目录 |
| `GaeaWorkspaceUploadBegin(dir, relativePath)` | 开始分片上传 |
| `GaeaWorkspaceUploadAppend(token, chunk)` | 追加一个可独立 base64 解码的分片 |
| `GaeaWorkspaceUploadFinish(token)` | 原子发布上传结果 |
| `GaeaWorkspaceUploadAbort(token)` | 取消并清理上传 |
| `GaeaPickWorkspaceUploadFiles(dir)` | 原生多文件选择并直接复制进工作区 |
| `GaeaPickWorkspaceUploadFolder(dir)` | 原生目录选择并递归复制进工作区 |
| `GaeaReadTextFile(rel)` | 返回完整可编辑正文、mtime、编码、EOL |
| `GaeaReadFilePage(rel, offset)` | 返回行对齐的分页正文 |
| `GaeaWriteWorkspaceFile(rel, content, expectedMtimeMs)` | CAS 保存并保持编码/EOL |
| `GaeaSaveWorkspacePathAs(rel)` | 文件另存；目录导出 ZIP |
| `GaeaSaveWorkspacePathsAs(paths)` | 多选导出 ZIP |

## 4. F1 已交付能力

### 4.1 文件树

- 展开目录层优先通过 `GaeaListDirBatch` 一次取回；旧后端或浏览器 mock 自动回退逐层读取。
- watcher 只监听当前可见/展开目录，不递归监听整棵工作区。
- 文件系统事件 150ms 去抖后只失效受影响层，再批量重列。
- 支持 Ctrl/Cmd 多选与 Shift 范围选择。
- 支持新建文件、新建文件夹、重命名和永久删除。
- 支持原生上传文件、原生上传文件夹和拖放上传。
- 支持单文件另存、目录 ZIP、多选 ZIP。
- 文件或目录改名后同步已打开 pane tab；删除后关闭对应文件 tab。
- 符号链接按目标分类展示；断链明确标记；遍历和写入不跟随符号链接逃出工作区。

### 4.2 文本编辑与预览

- 普通文本和 Markdown 可在预览内编辑。
- 原预览若被截断，进入编辑前会重新读取完整文本，避免把截断内容写回磁盘。
- 保存时携带打开时的 mtime；磁盘被外部改动则明确拒绝覆盖。
- 保持原文件的 UTF-8/BOM、UTF-16、GB18030 与 LF/CRLF/CR 语义。
- 5MB 内可编辑；超过上限进入 256KB 分页只读阅读。
- 保存使用原子写，避免半写文件。

### 4.3 上传导入

- 原生选择器路径由 Go 直接读取源文件，字节不经过 JS bridge。
- 拖放路径使用分片上传；前端每片 3MB，桥上不出现整文件大字符串。
- 上传总预算 2GB，同时最多 16 个会话，防止失控占盘/内存。
- 目标已存在时拒绝静默覆盖。
- 文件夹导入跳过符号链接，避免目录环和围栏外复制。
- 多文件复制中途失败时回滚本批已复制文件。

### 4.4 安全与一致性不变量

以下规则是后续所有批次的红线：

1. 所有输入路径先做工作区词法围栏，再验证父目录真实路径仍在工作区内。
2. 删除符号链接只删链接本身，不删目标。
3. 默认不递归跟随符号链接。
4. 不允许静默覆盖；冲突必须 fail-loud 或先由用户明确确认。
5. 文本保存必须带并发基线，不允许把外部改动无提示覆盖。
6. 大文件编辑有明确预算；超预算只读分页，不伪装可编辑。
7. 上传会话有总量、并发数和空闲 TTL 上限。
8. 监听集合必须随展开目录变化重建，并在退出时关闭。
9. 操作失败必须给用户可见错误，不能呈现假成功或假空目录。

## 5. 上游能力和 gaea 差距

状态说明：`✅` 已落地；`🟡` 有底座但不完整；`⬜` 未做；`⛔` 明确不做。

| 上游能力 | gaea 当前 | 后续批次 |
|---|---|---|
| 懒加载文件树、展开目录监听、批量列目录 | ✅ F1 | 维持 |
| 文件/目录新建、重命名、删除、ZIP | ✅ F1 | 维持 |
| 多选、Shift 范围选择、拖放/原生上传 | ✅ F1 | 维持 |
| 符号链接分类与断链标记 | ✅ F1，比上游更严格 | 维持 |
| Git 状态着色、目录变更汇总 | ✅ F2.1 代码候选 | 真机走查 |
| 排除规则（默认 + 用户 glob） | ✅ F2.2 代码候选 | 真机走查 |
| 单子目录链折叠 | ✅ F2.3 代码候选 | 真机走查 |
| 文件类型图标主题 | ✅ F2.4 代码候选 | 真机走查 |
| 双来源“打开方式” | ✅ F2.5 代码候选（系统默认程序 + 资源管理器） | 真机走查 |
| 编辑器语法高亮、保存、外部修改拦截 | ✅ CodeMirror 6 懒加载，六类语言映射+textarea 双层回落；mtime CAS | 维持 |
| 超大文件分页 | ✅ F1 | 维持 |
| EOL/编码保持 | ✅ F1 | 维持 |
| JSONL 记录卡和坏行降级 | ✅ F3 | 真机走查 |
| Markdown 浮动目录、本地图片 `data:`/`file:` 兼容 | ✅ F3 | 真机走查 |
| 长 diff 单行预算 | ✅ 2K 默认 / 20K 展开 | 维持 |
| 脏稿关闭/切页保护 | ✅ F3 关闭与导航确认 + beforeunload | 真机走查 |
| 会话内文件读写变动树 | 🟡 ChangesPanel 已有三态，尚未与文件页统一 | G1 |
| Git status/stage/unstage/discard/commit/log | 🟡 7 个最小绑定；已收前端单一源并补仓库根/嵌套工作区语义 | worktree/服务深化 |
| 统一 Git / 本轮文件变动页 | ✅ G1.5 统一树 + 来源筛选 + stage/unstage/discard + 行内 diff | worktree/服务深化 |
| Git 只读提交图 | ⬜ | G2，按价值决定 |
| 后台任务、子代理、强制终止 | ✅ gaea 已有并经历过蒸馏 | 只收口 |
| 底部双工作台、自由分栏 | ⬜ | W1，用户拍板 |
| 真实终端 | ⬜ | W1，用户拍板 |
| 插件注册服务和开始页接管 | ⬜ | X1，与 gaea 非插件架构不直接兼容 |
| 侧聊服务 | ⛔ | 不做 |

### 5.1 有意差异

| 项 | 上游 | gaea |
|---|---|---|
| 工作区围栏 | v0.23 起 fs 路由不再做包含性检查 | 保持严格工作区围栏 |
| 上传大小 | 文档口径为无固定上限的流式传输 | F1 采用 2GB 总预算 |
| 单次编辑 | 由编辑器和大文件策略决定 | 5MB 可编辑，超出分页只读 |
| 宿主 | DSH/Cordis 插件环境 | Wails 原生 Go + React |
| 侧聊 | beta 能力 | 用户明确不做 |

这些差异不是“欠蒸馏”，而是 gaea 的产品和安全选择。只有用户明确要求时才改。

## 6. 长期路线与批次验收

### F0：F1 收口与可恢复交付

优先级：最高。

当前状态：**✅ 2026-11-12 收口完成**。功能提交、独立干净工作树构建、正式路径冒烟、
预览包、源码包、哈希记录和长期记忆均已落地；仍待用户决定是否 push 以及是否覆盖正式安装版。

目标：

- 确认 F1 源码、绑定、mock 和测试一致。
- 最终重新执行前端构建与 Wails 构建，让 `models.ts` 由生成器重写，消除手工清理造成的大 diff。
- 以正式路径跑冒烟并记录最终 exe 哈希。
- 更新本文、`docs/README.md`、`.gaea/AGENTS.md`、`.gaea/progress.md`、`.gaea/todos.md`。
- 功能提交已由用户确认执行；push 与装机仍由用户另行决定。

退出标准：

- `gofmt`、`git diff --check` 干净；
- 前端定向测试与全量测试通过；
- Go 相关包与可执行环境下全量测试通过；
- Wails 构建和 `/api/health` 200；
- 绑定数、mock 签名、space 归属一致；
- 文档不再声称未完成能力已交付。

### F2：文件树完整度

优先级：高；风险低到中。

建议顺序：

1. **Git 状态着色（F2.1 ✅ 代码候选，2026-11-12）**：复用现有 `GaeaGitStatus`，文件行显示 X/Y 徽标和语义色，目录/根显示后代变更汇总点；只在挂载、30s、窗口聚焦、目录事件和本树写操作后刷新。纯函数 `lib/gitStatusInk.ts` 负责分类、路径归一、冲突优先级和目录聚合。剩余：桌面真机观感与高变更量性能走查。
2. **排除规则（F2.2 ✅ 代码候选）**：`internal/gaea/filefilter` 单源编译默认噪音与最多 64 条用户 glob；文件树、@ 文件名搜索和 watcher 共用。按工作区持久化，支持名称、相对路径、`*`、`?`、`**`；根行和标题栏齿轮可恢复。
3. **单子目录链折叠（F2.3 ✅ 代码候选）**：Go 增量探测“恰好一个可见非链接子目录”，前端合并为 `a/b/c` 单行，深度封顶 8；展开/收起整链，菜单操作尾目录，tab 仍用真实路径调解。
4. **文件类型图标（F2.4 ✅ 代码候选）**：Word/表格/PPT/PDF/图片/代码/配置/压缩/数据库独立图标，文件夹区分开合；复用 gaea 现有图标库。
5. **打开方式（F2.5 ✅ 代码候选）**：文件菜单“打开方式”子菜单提供系统默认程序与资源管理器定位；失败显示 toast，不再静默。

验收：

- 非 Git 仓库不轮询、不报错、不显示假状态；
- Git 状态变化后树与文件行在明确刷新窗口内更新；
- 排除规则对树、搜索、watcher、ZIP 行为有测试；
- 目录链折叠不破坏 reveal、rename、delete、open tab 调解；
- 对外部程序启动有失败提示且无黑窗。

### F3：预览与编辑器对齐

优先级：高；**代码候选已完成（2026-11-12）**。

范围：

1. CodeMirror 6 已覆盖当前文本/Markdown 编辑入口，Suspense 加载态和 ErrorBoundary 都回落 textarea；额外语言包不在本刀。
2. 脏稿登记按规范化路径支持多 owner；pane tab 关闭/切换与主区预览关闭/导航先确认，页面刷新/关闭有 `beforeunload`。
3. JSONL/NDJSON 逐行记录卡，合法行摘要可展开，坏行原样保留；上限 500 条、单条预览 4000 字符，可切原文。
4. Markdown 目录只提取代码围栏外的 ATX 标题，浮动吸顶、滚动高亮、点击定位；少于两个标题不占位。
5. 本地图片将相对/file URL 解析到当前 Markdown 目录并经 `AttachmentDataURL`（32MB 上限+可读根围栏）加载；`data:image`/远程图直接渲染。
6. 长 diff 单行默认只挂 2K 文本，可显式展开到 20K；超过 20K 的配对行不做字符 LCS，避免主线程卡死。

验收：

- 脏草稿不会因切 tab、关闭预览或页面刷新而无提示丢失；永久删除仍以用户删除确认为最终意图；
- JSONL 坏行不拖垮整个文件；
- 本地图片不突破工作区媒体围栏；
- 2MB 单行和高记录数 JSONL 有性能回归；
- 所有预览入口共享同一安全判定，不出现一份放宽、一份收紧。

### G1：统一文件变动与 Git 工作台

优先级：中高；**G1.1–G1.6 已完成共享状态、仓库根语义、统一树、快操作、行内 diff、worktree 只读展示与子进程预算收口**。

当前 `GaeaGit*` 最小集只能覆盖 status/diff/stage/unstage/discard/commit/log。G1.1 已完成：

- `gitStatusStore` 是全应用唯一 Git 状态轮询者：30s、窗口聚焦、订阅去重、in-flight 合并、非仓库错误快照；
- FileTree 的 Git ink 与 GitPanel 共用同一 status/revision，不再各自轮询；
- GitPanel 增加“Git / 本轮文件”双镜头；“本轮文件”直接复用 ChangesPanel 的写入/编辑/读取三态与证据链，不造第二套模型。
- GitPanel 再增加“统一”镜头：Git Status 与 SessionChange 按文件路径合并，按目录层级展示；叶节点同时显示暂存字母、工作区字母和 Agent 改动次数，点击即可打开文件。
- 统一树支持全部/Git/AI 来源筛选；文件行提供 stage、unstage 和两击 discard，动作直连既有 Git 绑定并在完成后刷新共享 status。
- 已跟踪文件可在统一行内展开 diff；同时有暂存和工作区改动时可切换两个侧面的差异，渲染继续复用 ChangesDiff。

后续仍必须先设计：

- 仓库根识别/嵌套工作区过滤已完成：状态始终从仓库根读取，再归一为当前工作区相对路径；工作区外变更不上树。
- **G1.6 已完成（2026-11-12，`7a544d37`+`205c5947`，已快进并入 main）**：①worktree 只读展示——`GaeaGitWorktrees` 绑定（`git worktree list --porcelain` 解析：主检出/linked/detached/bare/locked，isCurrent 与工作区 toplevel 等值判定），`GitStatus` 增 `isLinkedWorktree`/`mainWorktreePath`（`--absolute-git-dir` ≠ `--git-common-dir`），GitPanel 第四镜头「工作树」+ 头部 linked 标注 chip；②Git 子进程验收欠账收口——全部 git 调用走 `gitRunBudgeted`（读面 20s/8MB、写面 60s/1MB、diff 4MB 展示层截断标记），管道反压早停 + ctx 强杀兜底；③mock/签名/绑定名/legacy 四表同步，绑定 745→746。
- **G1.7 已完成（2026-11-13，分支 `feat/g1-git-display-strategy`）**：冲突/重命名/二进制展示策略收口——①Go `GitFileStatus` 增 `conflict`（六形态 U/AA/DD/AU/UA/DU/UD，与 gitStatusInk 同规则）与 `origPath`（porcelain -z rename 来源路径，走同一工作区过滤口径）；冲突文件 `staged=false`（不可提交，不进提交计数）；②GitPanel 冲突独立分组（首组+诚实提示「本面板不代解」，展开行给解决指引而非拉 combined diff）、重命名行显示 `← 原名`；③`buildGitDiff` 按前缀识别二进制输出为诚实占位「二进制文件：不提供文本 diff」（原先落「未能解析出 diff 内容」误导文案）；④gitStatusInk 冲突判定补齐六形态+吃 Go 侧 conflict 标记。
- **两个设计判定（本批固化）**：①gaea 全应用单一 workspace 锚（`ga.cfg.Workspace`），FileTree/Git/Agent 共用——上游「跟随会话进 linked worktree」会造成多面板基准分裂，**worktree「切换」= 工作区切换器，归 G2/W1 级产品门另立**，不做 add/remove/prune；②**Go Git 服务扩展不重做**——现有 `gaea_git.go` 391 行、硬化与测试齐全，缺的只是超时/预算（已收口）与 worktree 列表（已加），不搬家不重构。
- 后续：无 `git` 的更多能力级降级。
- 工作区变更、暂存区变更、Agent 本轮写入/编辑/读取三视角的数据来源和去重规则。
- 统一行内 diff 已完成；后续不再保留此欠账。
- stage/unstage/discard/commit 的动作边界和危险操作确认。
- 大 diff、二进制文件、重命名、删除、冲突、长行的展示策略。
- 何时需要重做 Git 服务、何时只需在现有 Go 包上扩展。

本批默认不做 push/pull/fetch；是否支持远端操作另立决策门。

验收：

- 工作区/Git/Agent 三个视角各自能解释“为什么这个文件在这里”；
- 任一文件状态只有一个可核对真相，不在多个面板算出不同结果；
- 删除、丢弃、提交均有可回滚或明确不可逆提示；
- Git 子进程有超时、输出预算、错误透传和隐藏窗口；
- 非 Git 仓库、空仓库、无提交 HEAD、重命名和二进制均有测试。

### G2：只读提交图

优先级：中；**✅ 已实现（2026-11-13，分支 `feat/g2-commit-graph`）**——G1 稳定（真仓测试+真机走查双实证）后按 §6 顺序推进。

已落地：

- `GaeaGitGraph(skip, limit, branch)`：分页提交（%P parents/%D 装饰）+ 本地分支清单；lane 拓扑由前端 `commitGraph.ts` 纯函数计算（先清位再布父：首父继承/次父外扩/折线并入/多根复用/截断父 through 到图底，MAX_LANES=8 钳制）。
- 分支筛选：下拉选本地分支按分支取历史，**只读不 checkout/fetch/push**；branch 名严格校验（拒选项注入/范围/reflog/.lock，中文放行）。
- `GaeaGitCommitDetail(hash)`：消息体/引用/parents + `diff-tree --root --numstat`（二进制 -1）+ 全量 unified diff（4MB 预算截断标记）；hash 只收十六进制；合并提交默认无 diff 诚实提示。
- CommitGraphView 第五镜头：SVG lane 行（dot/穿行/汇入，令牌配色零裸 hex）+装饰 chip+加载更多（--skip 续读去重）+详情展开复用 ChangesDiff。

不做（本批边界）：checkout、reflog/stash 视图、逐文件过滤 diff、lane 曲线美化（直线段诚实可读）。

### W1：底部工作台、分栏与终端

优先级：拍板后。**调研备忘已备（2026-11-13）：`docs/gaea-w1-bottom-workbench-decision-2026-11.md`**——Q2/Q3/Q4 已用上游事实与 gaea 现状回答（上游不拥有 PTY、宿主终端服务复杂度、gaea 任务中心单向 vs 终端双向、自建 ConPTY 为成本大头），三选项 A 不做/B 轻量无终端/C 全量含 PTY；**只剩 Q1（是否真的需要多 pane/多终端）待用户拍板**。

上游的底部工作台和真实终端会改变 gaea 主区结构，不能夹在文件工作台里顺手做。先回答：

1. 用户是否真的需要多 pane 和多终端？（→ 见决策备忘 §四/§五）
2. gaea 已有任务实时输出和强制终止，交互终端还缺什么？（→ 备忘 §二：双向输入/持久 shell 态/任意程序/TUI 保真）
3. 窄屏如何折叠？（→ 备忘 §二：上游折叠钮+bottomHeight，gaea 沿用 pane 折叠模式）
4. 终端是用户交互面还是 Agent 工具面？（→ 备忘 §二：上游=会话级用户交互面与 Agent exec 分立；gaea 同口径+workspace 围栏）

未拍板前只维持现有任务与浏览器面板。

### X1：插件服务与开始页接管

优先级：低。

上游的 `ctx.betterSidebar` 和插件开始页依赖 DSH 插件生态。gaea 没有同构插件市场，不应为了“蒸馏完整”引入一套模拟插件系统。只有出现真实第三方扩展需求时再评估。

**2026-12-05 改道（用户令，翻掉上面的「维持产品门」）**：右栏直接运行官方 `dsh-better-sidebar` 的 npm 构建产物
（UI 半，不 vendor 源码、不自己编译、后期不再逐版对齐界面），宿主半（文件 / Git / 终端 / 侧聊服务）由 gaea 的 Go
按同一份契约实现（`internal/gaea/sidebarhost`），门面在 `frontend/src/gaea/betterSidebar/`。与插件重叠的自研面退役
（文件树 / Git 面板 / 提交图 / 变更树 / 进度工具面）；**产物页按用户令暂时保留**；进度计划页删除（入口改去完整
工作台页）；代码 / 文本 / markdown / html / jsonl 交给插件编辑器。**2026-12-05 晚间翻案**：
DOCX / XLSX / PPTX 也默认交给上游 Office viewer，gaea 原生仅故障兜底；PDF 走浏览器原生
`application/pdf` Blob 查看器；图片仍由 gaea 自有预览。

进度：第 1 步门面、第 2 步 Go 宿主契约核心、第 3 步右栏接线与退役已落码并装机；4-1a 七个小方法、
4-1b 树中定位 / 子代理树、4-2 侧聊 / 子会话历史尾均已实现（未提交，见 §11）。**剩余第 4 步**：
仅 2 个 teams 方法因 gaea 无 Agent Teams 共享任务板而降级；归档、外部打开、`subagents.live` 与
sidechat 9 方法均已无缓期项，终端另立专项。

**2026-12-05 多板块共宿主补刀**：官方插件仍只激活一份，`betterSidebar/host.ts` 为每个板块登记一条 paneTabs 桥，
壳层用 `useBoardActive` 切换当前席位；办公 / 文学会话在控制器里分别加 `gaea:` / `wenxue:` 前缀，避免同一
`.jsonl` 会话串席。文学 `WorkspacePane` 已接入官方文件 / Git / 文本编辑器 / 子代理任务树，保留
Office / PDF / 图片预览与产物、浏览器、UI、插图面板；`paneTabs` 补 `openViewInstance` 与
`dsh-better-sidebar:*` 持久化净化。
该刀不改变第 4 步剩余契约面，也不含 Wails 重装与真机走查。

**第 4 步设计草案（2026-12-05 读上游 v0.33.0 `src/` 后的成本底数，待用户拍板；锚点指上游源码行）**

三张 tab 的宿主依赖不在一个量级，按成本排序：

| 块 | 上游要宿主做什么 | gaea 现状 | 判断 |
| --- | --- | --- | --- |
| 七个小方法 | `git.models` / `git.commit-model` / `git.suggest-message`（`client/api.ts:525-535`）、`archive.build` / `archive.status` + `GET /sidebar/archive`（`api.ts:710-742`）、`open.external`（`open-external.ts`）、`workflows.list`（`api.ts:597-604`） | 有模型目录、`archive/zip`、系统默认程序打开（`internal/core/fs.go:215`）；无提交说明生成、无工作流 | 直接做。模型用会话当前聊天模型，钉选取落插件设置；`workflows.list` 恒回空（上游注释：空是常态不是错误）；归档下载受资产服务整段缓冲约束（256MB 上限） |
| 子代理 tab | 会话树（子会话带 `parentId` / `origin:'subagent'`，`context-types.ts:164-174`）+ `subagents.live` 行（`SidebarChildLiveView`，`:211-224`）+ 子会话历史尾（`SidebarHistoryEntry`，`:192-196`，DSH 事件词表）+ 团队任务板（读走会话的 `agentTeam` 投影、写走 `teams.*`，`api.ts:225-236`、`context-types.ts:420-459`） | 有子代理运行时（`internal/gaea/agent/subagent_store.go` 的 `SubagentStore` / `SubagentRun` / `SubagentMeta`）；没有共享任务板 | **4-1b 已做**：run → 直属父级 catalog、行内 `id` / `parentId` / 时间戳、`subagents.live` 实时行、悬空 / 环安全收敛；`agentTeam.enabled:false`，任务板不画。**4-2 已做**：官方 `subagentchat` 资源落到 gaea `SubagentPaneChat`，提供子会话历史尾 |
| 侧聊 tab | `sidechat.start` = 用父会话完整日志分叉出子会话、挂父会话的预设与模型、注入边界提示（`sidechat-routes.ts:15-22, 786-980`）；界面按 DSH 会话日志词表画（`client/sidechat-transcript.ts` 认 14 种事件：`user/message`、`assistant/message`、`assistant/attempt`、`assistant/live-chunk`、`tool/call`、`tool/result`、`tool/ptc-dispatch`、`tool/ptc-dispatch-start`、`deliverables/presented`、`turn/start`、`turn/end`、`llm/retry`、`llm/retry-started`、`compaction/summary`）+ 排队 / 取消 / 释放 / 换模型 / 出队 + 推送 WS `/sidebar/ws/sidechat` + 图片准入（`sidechat-image-admission.ts`） | 有 `Controller.Fork`（`internal/gaea/control/controller_rewind.go:129`，但分叉后**接管**为当前会话）和后台子代理运行时；事件词表与 DSH 不同 | **4-2 已做**：持久 `sa_` 侧聊线程以父消息 seed，按线程串行 prompt，支持队列 / 取消 / 冷恢复 / route / 8k 事件尾 / WS 失效；历史翻译成 user/assistant/tool 核心行。图片准入与推理强度下发未接，composer 不显示假能力 |
| 终端 tab | 不是右栏页签：`terminal-bottom` 是 `bottomOnly`（`client/builtins/tabs.tsx:403-456`），住在插件自带、挂 `<body>` 的底部工作台（`client/index.tsx:351-373`、`Sidebar.tsx:708-771`）；插件不拥有进程，全程驱动宿主 `webTerminals` 服务（`client/terminal-client.ts:138-162`：`view` / `close` / `recover` + 快照帧 + 输入确认 + 进程恢复）；没有该服务时菜单行自动置灰（`tabs.tsx:436`） | **没有任何 PTY**（`go.mod` 无 pty 依赖，Go 侧无 ConPTY） | 单独立项：ConPTY 宿主 + WS 传输 + 屏幕快照 + 每会话配额 + `webTerminals` 门面 + 把底部工作台挂进 gaea 右栏；本质是任意命令执行入口，须先定围栏与鉴权 |

建议分批：4-1 = 七个小方法 + 产物页「树中定位」复原 + 子代理 tab；4-2 = 侧聊 tab；终端另立专项（本批终端菜单行保持上游自带的置灰态）。三张 tab 都要事件词表翻译，翻译器是 4-1 与 4-2 的共同地基。

**4-1a 已落地（2026-12-05）**：`git.models` 从 `GaeaModels()` 分组，`git.commit-model` 按
`pluginSettings.git.commitModel` → 当前激活路线解析；`git.suggest-message` 用 staged 优先的 diff、
12k 字符 prompt 与 30 秒硬超时，经 `ChatSimpleStreamWithOptions` 生成并清洗。归档走 stdlib
`archive/zip` + 临时文件，带 256MB 上限、10 分钟 TTL、下载一次删除与 lexical+realpath 双层围栏；
`open.external` 支持 reveal 与自定义协议 URL，拒绝 http/https/C0-C1 控制字符。`workflows.list` 继续
空表但改登记为 implemented。剩余 4-1b = 树中定位 / 子代理 tab。

**4-1b 已落地（2026-12-05）**：`GaeaSidebarPushOpen` 把办公 / 文学产物行与模型目录动作送进官方
`agent-opens`；`locate` 文件转父目录 `folder`，目录直接打开，宿主按会话根做围栏与 backlog 补发。
`GaeaSidebarSetSessionSubagents` 保存命名会话的 run 快照，`subagents.live` 返回运行态、实时文字与摘要；
官方会话行补齐 `id` 和 `{values,state,error}` 投影包装，catalog 按父级分层，contextui 仍保留旧平面目录模式。
当前方法面 42 实现 / 11 降级 / 0 缓期；子会话历史尾留 4-2。

**4-2 已落地（2026-12-05）**：`agent.SidechatRunner` 复用 TaskTool 持久子代理线程——空线程立即占
`sa_` ref，父消息作为 seed，后续 prompt 串行续写，支持队列 / 取消 / dispose / 冷恢复；
`sidechat.start/prompt/cancel/dispose/info/events/dequeue/models/model` 九个方法与
`/sidebar/ws/sidechat` 全部接通。app 侧以 sidecar 保存父会话、route、seed 数和首轮边界，
把 provider transcript 翻译为官方 user / assistant / tool 事件，并提供 8k 尾窗口与 pending。
官方 `subagentchat` 资源经 registry `get` 兼容面映射到 gaea 现有 `SubagentPaneChat`，
形成真正的子会话历史尾。当前 **51 实现 / 2 降级 / 0 缓期**，仅 teams 2 保留了“无共享任务板”的如实降级。

**收口补刀（2026-12-05）**：桌面宿主开启 `RequireRegisteredRoot`，未登记会话不再回落默认根或
客户端 `cwd` 提示；切会话通过 `GaeaSidebarRemoveSession` 注销旧席位。`resolveTarget` 在全部
文件路由上做词法根内检查 + 最近存在父级 realpath 检查，Git 仓库 / linked worktree 与外部 reveal
也只能落已登记根。主区通用文本 / 代码 / CSV / 无扩展名预览改开官方右栏编辑器；Markdown、
JSONL、HTML 专用阅读面与 Office / PDF / 图片、CAD / drawio、`.gsched.json` 保持原体验。

## 7. 每批工作的固定流程

### 7.1 开工

1. 读用户最新指令和本文。
2. `git status`，确认不是在他人在制改动上硬覆盖。
3. 回源固定 commit，读源码、CHANGELOG、对应设计文档。
4. 写清本批目标、非目标、验收标准和预计文件足迹。

### 7.2 设计

1. 先画数据流：UI → bridge → Go 权威 → 事件/返回值。
2. 先定失败语义和安全边界。
3. 判断能否复用现有类型/组件；尽量不新增第二套平行实现。
4. 有危险操作先定确认、回滚和日志。

### 7.3 实现

1. Go 核心与测试先行，再接 App 门面与绑定。
2. 更新 `spaceBindings`、bridge types、mock 和签名。
3. 用生成器更新 Wails 文件，不手改 `models.ts` 或绑定产物。
4. 前端保留真机、旧后端/mock 回退。
5. 新测试覆盖成功、失败、空态、并发和预算边界。

### 7.4 验收

最低组合：

```powershell
cd frontend
npm.cmd run build

cd ..
go test ./internal/gaea/workbench ./internal/app
go vet ./internal/gaea/workbench ./internal/app
```

此外按影响面补：

- Vitest 定向文件；
- 所需的全量 Vitest；
- Go 相关包全量；
- Wails 构建；
- 正式路径冒烟；
- `scripts/check-bindings-drift.ps1`；
- `node scripts/check-docs.mjs`；
- 真机 `/mock=1` 或桌面走查。

需要构建、打包或装机时，立即转到 `docs/gaea-build-guide.md`，不在本文临场发明命令。

### 7.5 收口

每批结束时更新：

- 本文 §2 当前基线、§5 差距表、§6 状态、§11 台账；
- `.gaea/progress.md`；
- `.gaea/todos.md`；
- `docs/README.md` 的一行状态；
- 若改变构建或通用纪律，再更新 `.gaea/AGENTS.md` 和构建指南。

## 8. 验收矩阵

| 层级 | 必测 |
|---|---|
| Go 核心 | 正常、拒绝、边界、并发、回滚、损坏输入 |
| App 门面 | 参数透传、错误透传、原生对话框取消、生命周期关闭 |
| 绑定 | 名称、参数、返回值、space 归属、mock 签名 |
| React 组件 | 加载/错误/空态、焦点、键盘、危险确认、旧后端回退 |
| 集成 | 文件改名/删除与 tab 联动；watcher 与缓存失效；上传后刷新 |
| 安全 | 路径穿越、符号链接、非法 Windows 名称、覆盖拒绝、HTML/媒体围栏 |
| 性能 | 批量请求、展开层数、长行、大 JSONL、长 diff、watcher 洪水去抖 |
| 产物 | 前端构建、Wails 构建、DLL 同目录、`/api/health` 200、SHA256 |

## 9. 已知问题、红项与风险

### 9.1 当前状态风险

1. **已提交并打包，但未 push、未装机**。新会话不得把本文当作已发布说明。
2. `frontend/wailsjs/go/models.ts` 会由 Wails 构建重新生成；生成器仍会写入空行尾随空白，属于已知生成物噪声，禁止手工清理后再声称是生成结果。
3. 本文记录的 exe 哈希只对应 `f49ea150` 的本次干净构建；后续任何代码或构建环境改动都要重建后再记录。
4. F1/F2/F3/G1 已有自动测试与正式路径冒烟，但仍需要桌面真机走查上传、拖放、ZIP、watcher、Git 快操作和行内 diff。
5. **2026-12-06 第二批（工作树候选）**：`changes.ops` 数据面、侧聊事件翻译、后台打开语义、子代理映射、存储键隔离、侧聊身份等已落码未提交（见 §11 末行），真机未走查。
6. **2026-12-06 有意差异**：产物「树中定位」是用户手势，直接调插件服务开父目录文件窗口，不经 agent-opens 推送——上游 `agentOpenTools` 偏好缺省关闭（`src/prefs-shared.ts:255`），会静默丢弃推送帧；模型发起的目录打开仍走推送并受该偏好约束。上游 `revealPaths` 在 0.33.0 无调用方，逐文件高亮仍做不到。
7. **2026-12-06 未映射**：任务页 Tokens 行（子代理 transcript 不记用量、主会话 usage 事件只按 main / subagent 拆成本不拆 token，需 Go 数据模型扩展，待拍板）；「在旁边打开」(`preferNewPane`) 暂按普通打开（无分栏落点）；`sessions.fork` / `jobs` / `openSubagent` 仍是产品决策。

### 9.2 与 F1 无关的既有红项

- `go test ./...` 整体失败只落在 `internal/voice/native` 和 `internal/voice/realtime`：
  运行时加载 ORT 1.17.1，而 Sherpa 要求 API 25/28。不是 workbench 回归。
- 绑定名称对齐检查通过，但脚本退出 1：
  - 存量死绑定 `EngineUpdateStatus`
  - 存量死绑定 `StrataModelStart`
- Wails 生成时提示 `Not found: time.Time`；当前构建与冒烟成功，但下次生成后应再次确认是否变化。
- `node scripts/check-docs.mjs` 当前存在多份既有未登记文档、悬空引用和 releases 计数漂移；本文必须登记，但不能把整体 checker 误报成绿。
- `.gaea/AGENTS.md` 接近 65536 bytes 预算，新增记忆要短，优先写入本文和 progress。

### 9.3 代码与产品风险

| 风险 | 处置 |
|---|---|
| 多面板各自轮询 Git，导致进程风暴与状态不一致 | G1 前先做单一状态源 |
| watcher 监听整棵大树导致句柄和事件洪水 | 只监听展开集合，保持去抖 |
| 前端仅隐藏排除项但后端仍扫描 | 排除规则必须在 Go 搜索/树/watcher 单源生效 |
| 大文件全量过 Wails bridge 卡死 | 保持分页、原生产物、字节预算 |
| 静默覆盖外部修改 | mtime CAS 不降级 |
| 模糊追问导致重新引入侧聊 | 本文 §1.2 为硬边界 |
| 重做 Git 时顺手改动 push/pull/fetch | 独立决策门，不夹带 |

## 10. 技术决策记录

| ID | 决策 |
|---|---|
| D01 | 在现有 gaea 上增量接线，不重建应用 |
| D02 | 侧聊服务不做 |
| D03 | Go 是文件、上传、监听和并发语义权威 |
| D04 | 保留工作区围栏，不照搬上游无围栏路由。**2026-12-05 已在新宿主完成**：`RequireRegisteredRoot` + 词法 / realpath 双层根内检查 + 切会话注销 |
| D05 | 上传优先原生选择器；拖放走分片 |
| D06 | 5MB 可编辑、256KB 分页；超过预算只读 |
| D07 | 文本保存使用 mtime CAS 和原子写 |
| D08 | 删除是永久删除，但前端必须明确警告并二次确认 |
| D09 | 底部工作台、终端、提交图分别受用户拍板门控 |
| D10 | 学 DSH「宿主拥有右栏、扩展只注册描述符」边界，但不引入 Cordis/DSH runtime；扩展仅拿 `registerTab/registerFileViewer`，不得直接拿 pane store、Wails bridge 或文件路由 |
| D11 | **2026-12-05（用户令）**：右栏 UI 半改挂官方 dsh-better-sidebar npm 产物（宿主门面，不引 Cordis 本体），宿主半由 Go 按同一契约实现；与插件重叠的自研面退役，后期不再自己对齐界面。侧聊 / 终端 / 子代理三 tab 纳入本批（翻 D02）。图片保留 gaea 自研预览，**产物页暂时保留**，进度计划页删除。**2026-12-05 晚间再翻案**：Office（DOCX/XLSX/PPTX）只挂上游 viewer，手写 Office 浏览回退退役，插件故障只报错/重试；PDF 走浏览器原生 viewer。D04（工作区围栏）已在新宿主落实，主区通用文本预览已交官方编辑器 |
| D12 | **2026-12-06（用户质疑后实测定案）**：右栏 XLSX 样式继续走 gaea 增强包（上游 Office 插件源码 0.1.2 `fbafdc6` + gaea ExcelJS 转换器；npm 0.2.0 无源码，与 0.1.2 全量对比仅 101 行压缩格式差异），**勿再因「上游在 DSH 里正常」推翻**——DSH 里带样式的表格由 DSH 核心 `@deepseek-ai/dsh-client-ui-sidebar-documentpreview`（FortuneSheet）绘制，官方 Office 插件转换器本身不出样式（`styles: {}`）。增强包回归（表尾丢行 / 通底合并展开 / 图表文件打不开 / 共享公式）已在 `C:\AI\re\dsh-plugin-better-sidebar-plugin-office` 分支 `gae/xlsx-style-fidelity` 修复；`sync-dsh-preview-plugins.mjs` 的 meta/NOTICE 以 `gaePatch` 如实声明「非 npm 原包」。显示 / 渲染类结论须先在真实软件里看 |

## 11. 迭代台账

每批新增一行，禁改历史结论；结论变化另加日期。

| 批次 | 日期 | 状态 | 内容 | 验证 |
|---|---|---|---|---|
| F1 | 2026-11-12 | 🟡 工作树候选 | Go 文件工作台、17 绑定、文件树 CRUD/多选/上传/ZIP/watch、文本 CAS 编辑与分页、tab 调解、mock/测试 | 前端 483/4301；Go 定向与可运行全量；Wails build；smoke 200；未提交/未装机 |
| F2.1 | 2026-11-12 | 🟡 工作树候选 | Git X/Y 文件徽标、语义色、目录/根汇总点、30s/聚焦/事件刷新；纯映射单测 | 定向 2 文件/23 用例；相关 ESLint；未跑构建与真机走查 |
| F2.2–F2.5 | 2026-11-12 | 🟡 工作树候选 | 默认/用户排除规则、@ 搜索与 watcher 同源；紧凑目录链；完整文件类型图标；打开方式子菜单 | 前端 8 文件/53 用例；Go 定向测试+vet；`tsc -b`；ESLint；绑定 745 重生成；未跑构建与真机走查 |
| F3 | 2026-11-12 | 🟡 工作树候选 | JSONL 记录卡、Markdown 浮动目录、本地图片解析、脏稿关闭/导航保护、2K/20K 长行 diff、CodeMirror 覆盖复核 | 前端 12 文件/99 用例；`tsc -b`；23 文件定向 ESLint；未跑构建与真机走查 |
| G1.1 | 2026-11-12 | 🟡 工作树候选 | Git 状态单一轮询源；FileTree/GitPanel 共用快照；Git / 本轮文件双镜头 | 定向 3 文件/29 用例；`tsc -b`；6 文件 ESLint；未跑构建与真机走查 |
| G1.2 | 2026-11-12 | 🟡 工作树候选 | 父级仓库根发现；嵌套工作区相对路径归一与外部变更过滤；porcelain -z rename/无提交分支解析 | App Git 定向测试；`go vet ./internal/app`；未跑构建与真机走查 |
| G1.3 | 2026-11-12 | 🟡 工作树候选 | 统一变更树：Git+Agent 路径合并、目录 rollup、来源徽标、文件打开 | 定向 3 文件/12 用例；`tsc -b`；定向 ESLint；未跑构建与真机走查 |
| G1.4 | 2026-11-12 | 🟡 工作树候选 | 统一树来源筛选（全部/Git/AI）+ stage/unstage/两击 discard 快操作 | 定向 3 文件/14 用例；`tsc -b`；定向 ESLint；未跑构建与真机走查 |
| G1.5 | 2026-11-12 | 🟡 工作树候选 | 统一树文件行内暂存/工作区 diff，双侧面可切换 | 定向 3 文件/16 用例；`tsc -b`；定向 ESLint；未跑构建与真机走查 |
| G1.6 | 2026-11-12 | ✅ 已并入 main（快进） | worktree 只读展示（`GaeaGitWorktrees` 绑定+GitStatus linked 标注+GitPanel 第四镜头「工作树」+头部 chip）+ Git 子进程超时/输出预算收口（读 20s/8MB、写 60s/1MB、diff 4MB 截断标记）+ 设计判定固化（切换=工作区切换器另立产品门；服务扩展不重做） | Go 定向 10 例+全包绿、vet 绿；`tsc -b`+Vite build 23.42s 绿；GitPanel 12 用例+mock 契约 19/19 绿；绑定 745→746 四表同步+drift OK；9 文件 ESLint 绿；未跑 Wails build 与真机走查 |
| G1.7 | 2026-11-13 | ✅ 已并入 main（快进 `277dc240`+`7b7f314d`） | 冲突/重命名/二进制展示策略收口：Go `GitFileStatus.conflict`（六形态）+`origPath`（-z rename 来源）+冲突 staged=false；GitPanel 冲突独立分组+不代解提示+展开行解决指引、rename `← 原名`；buildGitDiff 二进制诚实占位；gitStatusInk 六形态补齐 | Go 新 3 例（真仓 UU/rename 溯源/二进制 diff）+全包复跑绿；tsc+Vite 24.85s 绿；GitPanel 15 例（3 新）+ink+planDiff+契约 28+15 绿；7 文件 ESLint 绿；无新绑定（746 不变）；**真机走查已过（见 G1.8 行）** |
| G1.8 | 2026-11-13 | ✅ 已并入 main | ①空仓（无提交 HEAD）降级矩阵测试：status 报未诞生分支、log 诚实报错、unstage/diff --cached 按空树语义成功（git ≥2.26 实锤——首提交场景 reset/unstage/diff 天然正确）；②G1.6/G1.7 真机走查收官：沙箱夹具真仓（UU 冲突+rename+二进制+双 worktree）+`GAEA_WALKTHROUGH=1`+`GAEA_WEBVIEW_DEBUG=1` CDP 驱动实壳——冲突组置顶+计数+不代解提示、rename `← 原名`、暂存计数排除冲突、工作树镜头三行徽标/分支、linked chip 主检出态正确不亮，全断言绿零缺陷 | 空仓新 1 例绿；wails build 19.03s（c7f4 @ `7b7f314d`+G1.8 测试）；正式路径冒烟 200（payload releases/gaea-g17-g18-walkthrough-20261113/，exe 2fd2741b）；走查截图 .tmp/walk-2/3；走查壳已回收、沙箱已清场 |
| G2 | 2026-11-13 | ✅ 已并入 main（快进 `05dc2a91`+`c6f6d018`+`d8337d27`，真机走查 d048 后续提交） | 只读提交图：`GaeaGitGraph` 分页（parents/装饰/分支清单，branch 严格校验防注入）+`GaeaGitCommitDetail`（numstat 二进制 -1+4MB diff 预算+合并诚实空 diff+hash 十六进制校验）；前端 `commitGraph.ts` lane 纯函数（先清位再布父/MAX_LANES 钳制）+CommitGraphView 第五镜头（SVG lane/装饰 chip/分支筛选不 checkout/加载更多/详情展开复用 ChangesDiff）；绑定 746→748 | Go 新 2 例+app/workbench 全包 exit 0；tsc+Vite 24.01s；vitest 定向 30/30；11 文件 ESLint 零；drift 748 OK；**真机走查已过**：夹具仓（no-ff 合并+tag+rename+双 worktree）实壳断言全绿——6 行拓扑序/分支选项/tag 装饰/只读标注/合并「默认无 diff」提示/二进制占位/feature 筛选重拉 3 行精确；wails build 9.98s+冒烟 200（payload gaea-g2-walkthrough-20261113 exe a51323f4 留盘） |
| R1 | 2026-12-03 | 🟡 工作树候选 | 右栏运行时注册：内置 8 Tab 与运行时 Tab 统一快照；`registerTab` 支持排序/默认启用/命名空间冲突拒绝/幂等 disposer；`registerFileViewer` 支持扩展名优先级与宿主统一 `loadPreview`；`installWorkspaceExtension` 组合生命周期+半装回滚；动态隐藏 Tab 不回落首项。内置 UI/Go 文件权威不变 | `tsc -b --force` 0；定向 78 例（注册/扩展/右栏/pane/App 契约）绿；相关 ESLint 0；`npm run build` 绿；全量 vitest **502 文件 / 4787 例**绿；`git -c core.whitespace=cr-at-eol diff --check` 绿；待真机走查/提交 |
| UX-Context-Fleet | 2026-11-13 | ✅ 已提交并打包 `18fb5dcb` | 回源 dsh-context 0.84.1 对齐上下文与编队：Context 源码栅格、命令/事件/文件卡、仅对话输入；Agent 网络改编队卡片拓扑；右栏任务退役并迁移旧持久化值；全部未提交源码与截图入库 | 相关 161 例绿；`tsc -b`+前端 build 24.68s；docs 守卫绿；未提交快照 ZIP 526.8 MB / 源码 TAR 42.6 MB 及文件哈希记录；未做 Wails 构建/装机 |
| F0 | 2026-11-12 | ✅ 已提交并打包 | 功能提交 `f49ea150`；独立干净工作树构建；预览 ZIP + 提交源码 TAR + 包记录 + 长期记忆更新 | 前端 build/Vite 20.38s；Wails 50.158s；smoke 200；ZIP/TAR/四件套 SHA256 已核验；未 push/未装机 |
| 挂官方插件 1–3 | 2026-12-05 | 🟡 工作树候选（已装机未提交） | **改道**：门面（模块加载器 / cordis 子集 / 槽位 / 右栏控制器 / 会话 / 语言 / primitives 替身 73 名）+ 官方产物 0.33.0 五件入库与同步脚本；Go 宿主半 `internal/gaea/sidebarhost`（53 方法 = 34 实现 + 16 降级 + 3 缓期）挂 Wails 资产服务 `/sidebar/*`，浏览器信任闸 + HTML 预览令牌；右栏接线：paneTabs 仍是页签条状态源，`paneBridge` 与插件控制器双向对账，`PluginTabStack` 承载正文与标题 chip；退役自研面 22 文件；进度计划页删除、产物页保留；sync 脚本契约路由收窄后 meta 重生成 | `tsc -b` 0 / ESLint 0；全量 vitest 497/498 文件（4754/4755 例，唯一失败为未触碰文件、单跑绿的负载假红）；Go sidebarhost 包 + app 探针用例绿；wails build 32.6s、冒烟 200、INSTALL OK、四件哈希对账一致（exe `9C023E3D…`）；**真壳探针 25/25**（`C:\AI\re\dsh-better-sidebar\evidence\shell-probe-2026-12-05-step3-final.json`）；装机版走查（可访问性树）：欢迎卡无进度计划、点文件 = 插件文件页、点 md = 官方编辑器出正文、点 PDF = gaea 预览、加号菜单开 Git 页；未提交 / 未 push；目检项见 todos |
| 多板块共宿主 + 文学右栏 | 2026-12-05 | 🟡 工作树候选（未重装机） | 官方插件单实例；新增板块适配面与办公 / 文学板卡，host 按 `useBoardActive` 切 paneTabs 桥；控制器会话命名空间隔离；CAD / drawio 类型仅办公可见时登记；文学 `WorkspacePane` 接 `PluginTabStack` / `PluginTabChip`，文件 / Git / 代码文本走插件，Office / PDF / 图片与文学专属页保留；文学 `paneTabs` 补多实例页与命名空间净化；控制器最终认领类型反向校正扩展名预判 | `tsc -b` 0；改动文件 ESLint 0；定向 39 文件 / 291 例全绿（含办公 + 文学双板块真插件切换）；全量 vitest **499 文件 / 4762 例全绿**（274.67s）；`npm.cmd run build` 绿（7049 modules，30.33s）；未做 Wails / 装机 / 真机 |
| 4-1a 七个小方法 | 2026-12-05 | 🟡 工作树候选 | 模型目录/钉选/提交说明；stdlib ZIP 构建/状态/下载一次；reveal/自定义协议外部打开；workflow 空表；方法面 41 实现 / 12 降级 / 0 缓期 | `sidebarhost` 23 测试全绿 + vet 0；app CGO=0 编译 + `TestSidebar*` / `TestBindingsCompleteness` 绿；diff 卫生绿；未做 Wails / 装机 / 真机 |
| 4-1b 树中定位 + 子代理 tab | 2026-12-05 | 🟡 工作树候选 | 产物行 / `sidebar_open(directory)` → 官方 `agent-opens` 父目录文件窗口；官方子代理树 + 嵌套 per-parent catalog + `subagents.live` 实时行；行内 `id` / 投影包装修正；假团队板关闭；方法面 42 实现 / 11 降级 / 0 缓期 | `tsc -b` 0；目标 ESLint 0；真插件 + 映射 10/10、contextui 21/21；sidebarhost 全包 + vet 0；app `TestSidebar*` / `TestBindingsCompleteness` 绿；`npm.cmd run build` 7050 modules / 29.09s；diff check 绿；未做 Wails / 装机 / 真机；历史尾留 4-2 |
| 4-2 侧聊 + 子会话历史尾 | 2026-12-05 | 🟡 工作树候选 | TaskTool 持久 `sa_` 侧聊线程（空线程 / 父 seed / 串行 prompt / 队列 / 取消 / dispose / 冷恢复）；sidechat 9 方法与 WS 失效推送；sidecar route + 核心历史词表 + 8k 尾窗；官方 `subagentchat` 资源落到 gaea `SubagentPaneChat`；`Side:` 线程从父任务面过滤；方法面 51 实现 / 2 降级 / 0 缓期 | `tsc -b` 0；目标 ESLint 0；侧聊 / 历史尾前端 5 文件 52 例绿；`go test ./internal/gaea/agent ./internal/gaea/sidebarhost` 全绿；app 侧聊 / Sidebar / 绑定向定绿；`go vet` 三包 0；`npm.cmd run build` 7050 modules / 41.37s；绑定 667 与漂移检查绿；未做 Wails / 装机 / 真机；图片输入 / 推理强度下发未接 |
| 4-1 收口补刀 | 2026-12-05 | ✅ 已提交并装机 | `/sidebar/*` 只认登记根；切会话注销；文件 / Git / 归档 / changes / subagents / sidechat / reveal 根内围栏；词法 + realpath 防 symlink；主区通用文本预览交官方编辑器；绑定 668；方法面 51/2/0 | 提交 `8b64f3ce`；干净树前端 7051 modules / 38.64s + Wails 55.735s；payload 冒烟 200；装机 PID 43172；真壳 **27/27**，证据 `C:\AI\re\dsh-better-sidebar\evidence\shell-probe-2026-12-05-step4-4-2-8b64f3ce.json`；payload/build/bin/装机位四件哈希一致；包 `gaea-better-sidebar-20261205-8b64f3ce` |
| 上游参数桥 + 侧边卡片设置 | 2026-12-05 | ✅ 已随本轮装机 | 新增 `tabParams.ts`：paneTabs ⇄ 官方 `navigation.params` 双向镜像，保存 `nativeContentId`，恢复侧聊 threadId、diff、子代理与文件 line，未知 JSON 字段继续透传；槽位寻址同时认 `key / id` 且严格失败；设置新增全局「右侧面板」，直接渲染官方 `settings.section(.icon)`，管理弹层直达 | `tsc -b` 0；参数 / 槽位 / 设置 / 页面 6 文件 73/73；真实官方产物 boot + host 17/17；办公 / 文学右栏回归 14/14，合计 104/104；目标 ESLint 0；diff check 0；已随产物卡片批主树构建装机 PID 38172；真侧聊恢复与多板块切换实弹仍可继续观察 |
| GenUI 交互面板可见性收口 | 2026-12-05 | ✅ 已装机 | `panel:true` 首次自动展开，未闭合 replace 局部刷新；对话 chip 可点击、内联 UI 可固定；已有面板后续更新不抢前台；结构签名 stateKey + 清空联动 + 20 版撤销；复杂内容自动抬宽；动作消息 16k 上限且拒绝截断 | 20 文件 151/151；tsc / 目标 ESLint / docs / diff 全绿；前端 7058 modules / 38.87s；Wails 1m12.394s；smoke 200；装机 PID 30840；exe SHA256 `717C9F10…02D1`；真壳已目检交互面板页签与空态 |
| 产物卡片 + 面板布局 + 文件变更界面 | 2026-12-05 | ✅ 已装机 | 三列卡面（类型 / 正文 / 工具簇）；文件名与路径常显；轮次改 `backendTurnOf` 为 1-based；版本与“更多产物操作”横向；固定菜单承接定位 / 复制 / 外部打开 / 验收；窄于 460px 标题与操作分两行，340px 收起自动弹出文案；宽度到 700px 产物切两列、时间线跨列；文件变更横向筛选、写入/编辑/读取三组、常显路径，宽栏三组并排；合并面板产物 / 变更约 62/38；输入框上方旧 `DeliverablesDock` 及其组件 / 测试 / 样式已删除 | 相关 **63/63**；tsc / 目标 ESLint / diff 卫生 0；前端 7056 modules / 42.78s；Wails 1m37.225s；smoke 200；装机 PID **40464**；exe SHA256 `266AF636…2CC1`；build/bin 与装机位四件一致；in-app browser `?mock=1` 宽栏实跑并确认停靠条消失 |
| 右栏双格分栏 + 全屏 + DSH 预览插件 | 2026-12-05 | ✅ 已装机 | `primary / secondary` 两格，分栏移动当前页签、`focusedPane` 决定落点、右格末页自动合并；分隔条 20%–80%，拖拽与左右键 3%；分栏/比例/焦点/全屏持久化；宽度 <560px 禁分栏；全屏隐藏对话与主区、保留全局导航、关闭右栏退出；`PluginTabStack` 按 `onlyTabs` 分格挂载。DSH `web` profile 装 Office 0.2.0 / Audio 0.1.0 / Video 0.1.5 | 6 文件 **71/71**；tsc / 目标 ESLint 0；前端 7056 modules / 28.24s；Wails 1m55.245s；smoke 200；装机 PID **45992**；exe SHA256 `AC6E53B2…D6C0`；四件一致；真机实际切换双格与全屏 |
| Office / PDF 上游预览收口 | 2026-12-05 | ✅ 已装机 | Office 默认直挂上游 viewer，删除手动切换，原生仅故障兜底；增强 ExcelJS 样式映射覆盖字体、填充、边框、对齐、数字格式、行列尺寸、合并、隐藏表和冻结；PDF 经 `/sidebar/file` → `application/pdf` Blob → 浏览器原生 iframe；同步脚本离线锁定 `office.js` 与 ExcelJS 4.4.0 MIT 许可证 | 定向 **37/37**；tsc、前端/Wails 构建、smoke 通过；装机 PID **44580**；exe `AE8AA047…7091`；四件与 `C:\AI\gaea-app` 一致；真机目检带格式 XLSX 与 294 页 PDF |
| 手写 Office 浏览回退退役 | 2026-12-05 | ✅ 已重装机 | 办公主预览/右栏的 DOCX / XLSX / PPTX 只走 DSH viewer；删除 DocxPreview / XlsxPreview / PptxOutline / PptxEditPanel 接线及全部原生兜底状态，插件故障只显示错误与重试；PDF 原生查看保持独立 | 前端 7058 modules / 31.19s；Wails 42.372s；定向 **32/32**；tsc / 目标 ESLint / smoke 200；装机 PID **35900**；exe `C9D0D68A…F65D`；四件一致；新装机版实际复开带格式 XLSX |
| 右栏工作台打包 | 2026-12-05 | ✅ 已提交、独立打包并装机 | 提交 `a83f0f4b`；整批包含产物卡片、分栏/全屏、GenUI、参数桥、Office/Audio/Video 插件、Office 回退退役与 PDF 原生查看。资料库 / 文学独立 Office 入口仍保留 | clean worktree 前端 7058 modules / 38.56s；Wails 49.196s；smoke 200；全量前端首跑 4813/4817，4 处旧断言/外观契约修复后 clean 定向 **71/71**；Go sidebarhost 通过；装机 PID **17416**；包 `gaea-sidebar-workbench-20261205-a83f0f4b`，exe `681527CB…1D6F`；四件一致；6 条 SHA256SUMS 全 OK |

| 右栏梳理落地批 | 2026-12-06 | ✅ 已提交并装机 | 四笔 `9153eb4c` / `554bffbb` / `656c9012` / `442d113b`：二进制写保护（WriteText 拒写二进制 + `.doc/.xls/.pdf` 转换预览不给「编辑」）；`body[data-ds-dark-theme]` 应用级常驻；变更面板补四个办公写工具；子代理目录补 `createdAt`；office 增强包回归修复（表尾丢行 / 通底合并展开 314 万格 / 图表文件打不开 / 共享公式），meta/NOTICE 以 `gaePatch` 如实声明来源（D12） | 前端 7058 modules / 28.89s；Wails 63.4s；smoke 200；包 `gaea-sidebar-fixes-20261206-442d113b`，exe `869E83F0…E556`；装机 **INSTALL OK** PID **43176**；四件三方对账一致；SHA256SUMS 6 项全 OK。余 = 真机走查、push 待令 |
| 右栏梳理第二批·余项清账 | 2026-12-06 | ✅ 已提交、打包并装机（已 push） | 代码 `bb5e7716` + 记录 `7e58d93d`：`changes.ops` 接数据面（会话事件日志按字节偏移增量索引 + gaea→DSH 工具词表翻译，`EventSource` 接 `host.go`）；侧聊事件翻译升级（认领账、上游边界常量、turn / step、reasoning、`isError`、bash / edit / read 卡片、live 文本与推理、中止 / 失败）；控制器宿主面板面 + `revealIfOpened:false` 真实语义（后台任务页不顶替当前页，`preferNewPane` 暂按普通打开）；Menu 替身 submenu；子代理映射（`settledMs` 必填位、排队成员、主会话实时行随子代理快照 `root` 登记）；文学启用集独立键；侧聊 contentId 官方前缀 + 导航参数 / 身份回写 pane meta；任务页刷新与树中定位（用户手势直调插件服务，绕开缺省关闭的 `agentOpenTools`）接通 | `tsc -b` 0；ESLint 0；前端定向 **163 文件 / 1420 例**；`vite build` 37.51s；Go `sidebarhost` + `agent` 全包、app 定向绿，`go vet` 三包 0；干净树前端 40.17s + Wails 1m19.9s；冒烟 payload 路径 200；包 `gaea-sidebar-batch2-20261206-bb5e7716`（exe `E1B07C5E…D52F5C`），`build/bin` 已回写对账一致；**坑 = git 跟踪的 `build/voice-dlls` 还是 sherpa v2.0.2 旧件（go.mod 要 v2.0.3），payload 误取即 `0xC0000139`，须取 `build/bin` 的三件**；装机 **INSTALL OK** PID **16116**（08:36:51 > 构建时刻），四件三方对账一致；已 push。未做 = Tokens 行（需 Go 数据模型）、真分栏、`sessions.fork`；余 = 真机走查 |
| 插件专夹 plugins/ | 2026-12-06 | ✅ 已提交并 push | 用户令：gaea 直连的上游插件克隆放回工作空间、新建专夹统一存放、后续插件同此。三个克隆自 `C:\AI\re` 迁入仓内 **`plugins\`**（`dsh-context` @ `5d8f87c` / `dsh-genui` @ `dbc4d87` / office fork `gae/xlsx-style-fidelity` @ `751c37a`，git 树与 junction 完好，`C:\AI\re` 已清并在其 README §六第三批登记）；audio / video 预览插件是 npm 原包无克隆可搬。8 文件同步：三个 sync 脚本默认路径、两个 vendor meta、上游插件面板 clonePath、`.gitignore` `/plugins/`（不入库）、AGENTS.md 数据落盘规则补专夹例外（**后续新增插件克隆一律放 `plugins\`**） | `sync-dsh-preview-plugins --check` 过；docs 守卫过；`plugins/` 确认被忽略。坑 = 搬不动是前会话残留 vitest / pnpm 与另一会话持久 bash 链占锁；genui「失败」是原地改名已成功的误读；`taskkill //PID` 双斜杠。提交 `86bf4d8f` + 记录 `8bd1fc7a` |

## 12. 下一会话建议提示词

需要继续代码时，新会话可直接使用：

```text
先读 .gaea/AGENTS.md、.gaea/progress.md（首节）、.gaea/todos.md 和
docs/gaea-better-sidebar-go-iteration-2026-11.md（§10 的 D12、§11 末两行）。
2026-12-06 状态（装机 + 推送已过）：
① 右栏梳理落地批：已提交（四笔至 `442d113b`）、打包装机并 push
（包 `gaea-sidebar-fixes-20261206-442d113b`，装机 PID 43176，exe `869E83F0…E556`）。
② 右栏梳理第二批·余项清账：已提交（`bb5e7716` + 记录 `7e58d93d` / `08c73747`），
干净树打包 + 装机 + push 全过——包 `releases/gaea-sidebar-batch2-20261206-bb5e7716/`，
装机 **INSTALL OK** PID **16116**（exe `E1B07C5E…D52F5C`，四件三方对账一致），
origin/main → `8bd1fc7a`。内容：changes.ops 数据面、侧聊事件翻译、后台打开
不顶替当前页、Menu submenu、子代理映射（settledMs / 排队 / 根节点实时行）、
文学启用集独立键、侧聊 contentId 官方前缀 + 导航参数回写、任务页刷新与
树中定位接通。
③ 插件专夹 `plugins\` 已落地并 push（`86bf4d8f` + `8bd1fc7a`）：context /
genui / office fork 三克隆自 `C:\AI\re` 迁入仓内统一管理，后续新插件同此。
坑：git 跟踪的 `build/voice-dlls` 还是 sherpa v2.0.2（go.mod 要 v2.0.3），
干净树拼 payload 取 DLL 必须取主树 `build/bin`（下批可顺手把 voice-dlls 同步到 v2.0.3）。
XLSX 路线已定（D12）：增强包有效，勿翻；显示/渲染类结论先打开真实软件看。
下一步 = 真机走查（装机版 PID 16116 上即可看，两条清单）：
第二批：新子代理出现时任务页不顶替当前页且页签带未读点；任务页根节点显示主会话
实时行、排队成员显示运行中·准备中、运行中成员出 Duration；侧聊出回复 /
推理 / 工具卡片与失败态；产物「树中定位」开出所在目录的文件窗口；
Git 透镜与文件树右键的二级菜单可点；「变更」页签本轮透镜有数据。
第一批：.doc/.xls/.pdf 无「编辑」钮、深色下右栏样式、
AI 改 Office 文件后变更面板可见、`_task_list_adj.xlsx` 可开。
已知未做（见 progress 首节「余项」）：Tokens 行（子代理 transcript 不记用量，
需 Go 给 run meta 记用量，待拍板）、「在旁边打开」真分栏、sessions.fork。
先检查当前工作树；不自行重开已拒绝项；产物页是「暂时保留」，勿删。
提交 / push / 装机都等用户明确下令；本次只做 <批次号/功能>，
按文档的验收标准和构建纪律执行；完成后同步本文台账、progress、todos 和 docs 索引。
```

## 13. 维护纪律

1. 本文只记录当前权威状态，不堆积每日流水；日常细节进 `progress.md` 和 day-log。
2. 差距表每次回源或完成批次后更新，已做项不得继续留在欠账区。
3. 用户拍板变更必须写入 §1、§6 或 §10，不能只留在聊天中。
4. 若本文与旧规划冲突，以本文和当前代码为准。
5. 若新会话没有看到本文，优先修复 `.gaea/AGENTS.md` 的入口，而不是凭旧总结开工。
