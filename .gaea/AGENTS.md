# Gaea V5 项目规则

> 当前发布线：`V5.0.2`（V5.0.1 为上一发布线，含 M2 造价与 M3 方案/M4 文学前段）
> 工作根：`C:\AI\Gaea`
> DSH 基座：`C:\AI\Gaea\deepseek-harness`，tag `dsh-v0.3.0-alpha.1`，commit `741a7ae1a5`

## 边界

- V5 根目录是独立 Git 仓库；上游 `deepseek-harness` 克隆被 `.gitignore` 排除，不修改、不重写其 Git 历史。
- `home` 是用户的 DSH 数据家。除隔离 README 与 `profiles\web` 安装清单/补丁外，会话、凭据、缓存、数据库和日志不得入库。
- 不改 V4 `C:\AI\wubigrok`、装机位 `C:\AI\gaea-app`、编程隔离栈 `C:\AI\dsh` 和官方数据家 `~\.dsh`。
- 不用 `setx` 设置 `DSH_HOME`；运行 V5 一律使用 `start-v5-web.ps1` 或显式设置进程级 `DSH_HOME=C:\AI\Gaea\home`。

## 界面规则

- 左侧一级导航为 `gaea-sidebar`：56px 图标轨加官方 `SidebarRoot`。
- 工作空间功能必须使用官方 `ui-workspace`，不自绘工作空间树、搜索、创建、会话行或行操作。
- 板块归属以官方 `workspaceId` 映射，不以路径识别。映射键：浏览器 `localStorage['gaea.board-workspaces.v1']`（点分；`scripts\fork-sidebar.mjs` 的 `__GAEA_ASSIGNMENTS_KEY` 与三个面板门卫同读此键）。
- 聊天固定 `default-workspace`；编程、造价、方案、文学各自拥有独立、可累积的工作空间集合。
- 绘梦、模型中心、首页不创建工作空间。

## 构建与验证

```powershell
node --check scripts\fork-sidebar.mjs
node plugins\gaea-sidebar\build.mjs
node plugins\gaea-cost\build.mjs
node plugins\gaea-proposal\build.mjs
node plugins\gaea-wenxue\build.mjs
node plugins\gaea-modelcenter\build.mjs
node plugins\gaea-dream\build.mjs
node plugins\gaea-sidepanel\build.mjs
node scripts\check-panel-bundles.mjs
node scripts\check-host-halves.mjs
node scripts\host-smoke\all.mjs
cd sidecar; go test ./...; cd ..
node sidecar\build.mjs
node scripts\check-patch-yaml.mjs
node scripts\memory-smoke.mjs
```

- `check-panel-bundles.mjs` 查各面板 `lib\client.js` 的未定义标识符：面板用 esbuild 打包、不做类型检查，漏导入的图标/越出作用域的标识符能构建通过，到浏览器里才白屏（2026-12-13 前后各出过一次）。须排在各 build 之后。
- `check-host-halves.mjs` 是宿主半边（`plugins\*\lib\*.js`，ESM 直载、同样不做类型检查）的同款静态检查：未定义标识符与未使用的导入。改宿主半边后跑。
- `scripts\host-smoke\` 是宿主半边的回归（四份：绘梦图库/生成运行时、`image_gen` 工具、右栏扩展路由），各自带临时家。**任何测试都不得有可能碰到真实引擎或真实存储**：`DSH_HOME` 指临时目录，全局 `fetch` 换成只放行假引擎源的安全网——引擎绑定解析有一路「首个可用引擎」兜底，夹具写漏配置就会落到本机真实引擎上真出图（2026-12-13 踩过）。
- `scripts\panel-smoke\` 是面板渲染冒烟（jsdom 真渲染 + 场景数据，八个场景，含右栏扩展）：依赖 react/react-dom/jsdom 不在工作区里，装在固定目录 `~\.zcode\smoke-deps`（2026-12-13 固化；丢了就 `npm i react@18 react-dom@18 jsdom@24` 重装），`GAEA_SMOKE_NODE_MODULES=C:/Users/wubi/.zcode/smoke-deps/package.json node scripts\panel-smoke\all.mjs`。改面板客户端后跑。
- `sidecar\`（Go 旁车）改动后必须 `node sidecar\build.mjs`（go vet + go build → `runtime\bin\` 下三个 `*-sidecar.exe`）。三个 exe 正被会话/面板守护占用时 build 会被文件锁挡住：把占用中的 `X.exe` 改名成 `X.exe~` 再 build（Windows 允许改名运行中的映像；不要停别人的进程）。数据口径：造价/方案旁车读写的是 V5 自有库（`home\storages\gaea-cost|gaea-proposal\Hephaestus.db`，`migrate.go` 一次性从 V4 库拷入），面板面直连执行写动作并落证据卡；对 **V4 原库与共用角色库只读**（只读 DSN 一律走 `dbcopy.ReadOnlyDSN`——裸路径后的 `?mode=ro` 不生效）。`internal\` 下内核包逐字节拷自 V4 `C:\AI\wubigrok`，只做导入路径机械改写；移植层（`costtools/ costlib/ officetools/ proposaltools/ wenxues/ characterlib/ longdocs/ diagtools/`）带 V5 修订，从 V4 整文件重拷会冲掉——同步规矩与「V5 自有修订」以 `sidecar\README.md` 为准。
- 三个旁车 MCP 行的 `toolCallTimeoutMs` 是 600000，不要调回宿主缺省的 60s：旁车的长活自带预算（longdocs 的 python-docx 导出 300s，整册实测曾贴着 120s），调低了 `book_build` / `longdoc_build` / `proposal_export` 会在宿主侧先超时。超时按 `MCP_TIMEOUT` 归类、不算连接故障，旁车进程不停、活照干，但结果回不到会话。`gaea-test` 那两行是测试服务器，与此无关。

- `gaea-sidebar\build.mjs` 必须委托 `scripts\fork-sidebar.mjs`，不得用旧 spike `client\index.tsx` 覆盖正式 bundle。
- `plugins\_shared\client\` 是跨面板共享视图（插图 `illustrations.tsx`、产物 `artifacts.tsx`）：不成包、不进 node_modules，由文学库/造价库/方案库/右栏扩展四个 bundle 各自相对路径引入。**改它之后四个 bundle 都要重 build**（冒烟跑的是 `lib\client.js`，漏 build 会拿旧包得出「已修好」的假结论）。
- 插图与产物（M6）的接线口径：
  - `gaea-sidepanel`（右栏「产物」「插图」「记忆星云」页签 + 会话头入口 + 宿主路由 `/api/gaea-sidepanel/artifacts*`）是根级包：`home\profiles\web\package.json` 的 `dependencies` 与 `dsh.profile.bundles` 各一行、`pnpm-lock.yaml` importer 一条、`node_modules` 下目录联接——四处缺一则重启后不加载。**新加的包要重启 3094 才加载**（补丁热重载只换已加载插件的代码；已加载包的 lib\index.js 改动同样要重启）。
  - **宿主路由命名空间必须在 `/api` 前缀下**：`connection.fetch.register` 的所有路由由 webServer 上唯一的 `/api` 前缀共享 handler 按 pathname 精确查表分发（dsh-client-connection `API_PATH`），挂在别的命名空间（如最初的 `/gaea/gapi`）进不了分发器，webServer 直接回空 404（2026-12-13 真机实证；宿主冒烟的 connection 桩暴露不了这一点）。要走 `/gaea/*` 命名空间就得挂 webServer 层（gaea-cost 同款，代理旁车守护时才值得）。
  - `gaea-imagegen`（会话 `image_gen`）不挂根级——`tools` 是 agent 作用域服务，根级拿不到；挂在预设的 `plugins` 清单里（现仅 `preset-wenxue`）。生图链是绘梦的 `lib\runtime.js`，与绘梦面板共用一个作业位；**能力绑定停在不在线的引擎上工具会连打三次 fetch failed**（模型中心能力包里把生图切回在位引擎即可）。
  - `present`（产物交付卡）三个板块预设都挂；`check-patch-yaml.mjs` 守着这几行与文学 persona 的「image_gen 已开通」口径。
  - 文学插图的数据面在文学旁车 HTTP 面（`/api/gallery`、`/api/chapter-images`、`/api/image`、`/api/illustration/bind|save`），面板守护进程跑的是 exe——改了旁车要重启 3094，面板才连得上新路由。
- `home\profiles\web\cordis.patch.yml` 中 `ui-sidebar` 与 `logo-swap` 必须禁用；`dshmarket` 可能回写该文件，发布前重跑补丁校验。
- 长期记忆（M7，社区件）接线口径：`dsh-nebula-memory`（面板+引擎）与 `nebula-memory-mcp`（会话侧六工具）两包、两枚 pnpm patch（`patches\`——跨家串库防护钉 8899、`namespace:""` 空串出口、**宿主四工具扁平 parameters 改正规 JSON Schema**——裸注册路径不经过 defineTool 归一化，扁平形状流到 xAI 会被 strict 校验 400 拒收）+ `compatibility.json` 版本豁免；五预设各一行 `agent-memory`，业务三预设 `NEBULA_DEFAULT_NAMESPACE` 子库，数据在 `home\memory-nebula-data`（不入库，`home\memory-nebula.json` 钉口，**`"tools": false` 关掉宿主四工具**——它们 namespace 盲、写面板引擎的根默认库，业务会话的记忆会漏进个人库；会话侧只留 namespace 感知的 `mcp__agent-memory__*`）。**新 bundle 要重启 3094**；上游升级时两枚 patch、豁免与 `tools:false` 要按新版本复核重做。
- `sidebar.panellist` 槽（官方左栏面板行）在 V5 **没有渲染方**（`ui-sidebar` 已禁用换 `gaea-sidebar`）：社区件把侧栏入口注册到该槽时入口不落，要在自家 UI（如右栏 `sidebarRightTabs`）给它一个家（记忆星云页签即此来由）。
- 发布包只从 Git 提交导出；不得把 `home` 用户数据、`work` 证据、运行时或依赖目录打进源码包。

## 本机安装与干净树验证

- **本机安装**（用户拍板：只在本机使用，桌面快捷方式 + 独立窗口壳；官方桌面端探查结论=Electron 完整产品、DSH_HOME 可继承但品牌与自带 dsh 版本不可控，放弃注入路线）：
  - 桌面 `Gaea.lnk` → `scripts\start-v5-app.ps1`（服务保障：TCP+HTTP 双重探活，TCP 单独会骗——垂死监听还能 accept；自启服务优先读本启动日志的新 token，复用已运行服务走 `home\run\web-url.txt` 交接，再回退扫 `home\logs\v5-*.log` 最新 token）。
  - **窗口壳 `runtime\bin\gaea-shell.exe`**（自建 WebView2 轻壳，`tools\gaea-shell\`）：标题/任务栏图标/Alt+Tab 全归 Gaea（图标经 go-winres 嵌 exe，资源 ID 1 = `IconId`）；WebView2 数据固定在 `runtime\shell-webview-data`（开机动画等 localStorage 偏好跨启动持久——壳里选一次片头即可）。壳退出不停服务。**回退链**：无壳 exe → Edge `--app`（专用 profile `runtime\edge-profile`）→ Chrome → 默认浏览器。
  - 构建：`node tools\gaea-shell\build.mjs`（go-winres 嵌 `runtime\gaea.ico` + go build -H windowsgui）；ico/png 由 `scripts\make-gaea-ico.mjs` 从 brand-gaea 内嵌 PNG 生成（png 同源落 `runtime\gaea-icon.png`，PWA manifest 也用它）。已收录进干净树验证步骤 6。
  - **PWA 链**（浏览器/已安装入口）：`plugins\gaea-desktop` 接管 `/manifest.webmanifest`（Gaea 名字+图标，standalone）+ `/gaea-desktop/icon-256.png` 图标路由 + `tapIndex` 改写页面头（manifest/apple-touch-icon/favicon 全换 Gaea）；`plugins\gaea-titlebar` 把标题后缀「DeepSeek Harness」→「Gaea」（字面量烘焙在官方前端包里，只能客户端替换）。Edge「安装此站点为应用」一次即得 Gaea 图标入口。
  - 改 brand logo / 换端口后：重生成 ico/png、重跑壳 build、快捷方式不用动；启动器不杀服务——停服务用 `netstat` 找 3094 的 PID 再 taskkill。
  - 社区件探查结论（不再装回）：`dsh-pwa-icon`（零权限，manifest 抢占+图标）可用但 dsh 版本闸需豁免且与我们的插件职责重叠；`@lukstei/dsh-client-pwa` 宿主半边在 0.3.0 直接 TypeError；`@liuzw/dsh-pwa-ui` 的 WCO 胶水与我们的 manifest 路由互相冲突。官方桌面注入 DSH_HOME 的路线已实证放弃（首启初始化不完整+品牌不可控+自带 dsh 版本写 home 有污染风险）。
- **干净树验证**：`node scripts\clean-tree-verify.mjs`（--keep 保留现场）——git worktree（HEAD）→ 拷便携 Node → 根 npm install → **worktree profile 的 `link:C:/AI/Gaea/plugins/` 改写为相对路径**（否则插件代码解析回主树，验证不干净）+ 旁车 exe 路径改本树 → pnpm install → go build 三 exe + 品牌资产（ico/png）+ 壳 exe → 八面板 build → 三静态检查 → 双冒烟 → boot 冒烟（3095 探活 401）。已知边界：brand-gaea `file:` 依赖仍指主树绝对 tgz；worktree nebula 引擎若被触发会探到主实例 8899（boot 不开面板无碍）。
