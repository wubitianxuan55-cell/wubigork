# Gaea 桌面壳手册（2026-12-27 建；壳 0.1.0）

调研、方案定案与蒸馏清单见 `docs/gaea-desktop-app-research-2026-12-27.md`。本文只管操作：构建、接线、行为、工具箱、守门、验收与排障。

壳是 **Electron 44 薄壳**（`tools\gaea-desktop-shell\`）：只给 Gaea 自己的 Web 界面一个归 Gaea 的原生窗口。页面就是 3094 上的那一份，服务照旧由 `scripts\start-v5-app.ps1` 保障；手机壳的局域网 / 直连 / 隧道入口不受影响。**壳不重新打包 dsh、不做第二个宿主、退出不停服务。**

## 前置（一次性）

```powershell
cd C:\AI\Gaea\tools\gaea-desktop-shell
npm install            # 锁 Electron 44.11.5 并写 package-lock.json
```

- Node 在仓库根已有；不需要 Rust / Go / .NET。
- **Electron 包不带 postinstall**：二进制（约 330 MB）是它第一次被调用时按需下载的（走 `.npmrc` 里的 npmmirror，`@electron/get` 有缓存）。`npm install` / `npm ci` 之后 `node_modules\electron\dist` 还不存在是正常的——`build.mjs` 会先核、缺了就调它自己的 `install.js`。干净树验证走的就是这条路（实测 `npm ci` → `build.mjs` 一气呵成）。
- 品牌图标来自 `runtime\gaea.ico` 与 `runtime\gaea-icon.png`（`scripts\make-gaea-ico.mjs` 从 gaea-desktop 内嵌 PNG 提取；构建时缺会自动生成）。

## 构建

```powershell
node tools\gaea-desktop-shell\build.mjs
```

产物 `runtime\desktop-shell\`（不入库，368 MB）：`Gaea.exe`（electron.exe 改名）、`resources\app\`（壳源码）、`resources\gaea.ico` / `gaea-icon.png`、`version.json`。壳在运行时重建不停进程：被占用的文件改名 `<名>~` 让路，下次构建自动清。

`runtime\desktop-shell\Gaea.exe` 就是启动器的开关——**在位时启动器开壳，不在位时照旧开浏览器**。

## 启动器接线（桌面快捷方式不动）

`Gaea.lnk` 仍指向 `scripts\start-v5-app.ps1`。启动器最后一行改成了三选一：

| 情形 | 行为 |
|---|---|
| 壳在位、没带旗标 | `Start-Process Gaea.exe "<带 token 的 URL>"`；壳已在跑则只是找回窗口 |
| 壳不在位（没构建）或带 `-Browser` | 默认浏览器直开（和以前一样） |
| 带 `-NoOpen` | 不开窗口，打印一行 `GAEA_URL=<url>` 就返回（壳自己的启动保障读它） |

想要回浏览器入口：给快捷方式加 `-Browser`，或删掉 `runtime\desktop-shell\`。

## 壳的行为（第一批）

- **连接**：先走毫秒级快路径（探 `/gaea-desktop/icon-256.png` → 读 `home\run\web-url.txt` → 带它发的 cookie 再请求根路径，200 才算凭据活着），不成就交给启动器 `-NoOpen`。启动器跑的时候窗口停在本地「正在启动 Gaea…」页，好了自动进界面；启动器失败停在「连不上 Gaea」页，带原因与「重试 / 在浏览器中打开」。
- **页面报 401/403 或连不上**（宿主重启过、旧 cookie 失效）：自动重新交接一次，两分钟内至多三次，再多次停在失败页等人点。
- **窗口**：默认 1440×900 居中、最小 900×600；位置 / 大小 / 最大化状态记在 `%APPDATA%\gaea-desktop-shell\window-state.json`，位置落到所有屏之外时回默认。
- **单实例**：再点一次图标只是找回窗口（Electron 的单实例锁按用户数据目录算）。
- **关窗**：默认先问「隐藏到托盘 / 退出 Gaea / 取消」，可勾「记住我的选择」；托盘菜单有「关闭窗口时直接退出」开关。两种选择都**不停服务**。
- **托盘**：全程常驻，单击找回窗口；菜单「打开 Gaea / 重新连接 / 关闭窗口时直接退出 / 退出 Gaea」；悬停提示带「N 个会话在跑 / 在等你确认」。
- **任务提醒**（复用手机壳那条桥）：窗口藏着或没焦点时，一轮答完 / 开始等确认 → 托盘气泡 + 等确认时任务栏闪烁；点气泡回到那个会话。窗口在前台、一轮不足 10 秒、同会话两分钟内重复都不吵。
- **外链**：`window.open` 与页内跳转的外部 http(s) 一律交系统浏览器，其余协议拒绝；只有登录流程的 `about:blank` 弹窗放行成子窗口（同样加固）。侧栏内嵌浏览器（`<webview>`）不开。
- **权限按源放行**：麦克风、剪贴板读写、通知、全屏、指针锁只给 `http://127.0.0.1:<port>` 的页面，其余一律拒。
- **下载**：与浏览器同款弹保存对话框。
- **快捷键**：F12 / Ctrl+Shift+I 开发者工具、Ctrl+R 重载（Ctrl+Shift+R 忽略缓存）、Ctrl+0 / +/- 缩放、F11 全屏。
- **窗口进托盘后页面照常跑**（不节流）：流式回答、桥的状态上报不断。

## 真机工具箱（`scripts\desktop-shell-probe.mjs`）

调试口都是选配的，正常从快捷方式启动的壳一个都不开。

```powershell
node scripts\desktop-shell-probe.mjs launch [--cold <假启动器.ps1>] [--no-url]   # 带调试口起壳（隔离用户数据）
node scripts\desktop-shell-probe.mjs status          # 窗口与壳状态（主进程）
node scripts\desktop-shell-probe.mjs eval '<js>'     # 主进程表达式；有 globalThis.__gaeaShellDebug（windows / close / show / quit / closeOthers）
node scripts\desktop-shell-probe.mjs page '<js>'     # 页面表达式（CDP）
node scripts\desktop-shell-probe.mjs shot <out.png>  # 页面截图
node scripts\desktop-shell-probe.mjs quit            # 退出并核实进程已清
```

- 调试口：`GAEA_SHELL_CDP_PORT`（默认 9333，页面）与 `--inspect=<端口>`（默认 9229，主进程）。探针的 `launch` 两个都带上。
- `--cold` 用 `GAEA_SHELL_LAUNCHER` 换掉启动器脚本——**验冷启动 / 失败 / 重试路径不用碰真实宿主**。仓库里带了一个假启动器 `scripts\desktop-shell-fake-launcher.ps1`（等 5 秒后交出真实交接地址；`FAKE_LAUNCHER_FAIL_ONCE=1` 时第一次失败）。冷启动这样验：先把 `GAEA_ROOT` 指到一个空目录（快路径找不到交接文件才会落到启动器），再 `launch --no-url --cold scripts\desktop-shell-fake-launcher.ps1`。
- 验「启动器把地址交给已在跑的壳」要让两边用同一个用户数据目录：`GAEA_SHELL_USER_DATA=%APPDATA%\gaea-desktop-shell`。
- 桌面锁屏或远程隐私屏时**截屏只有壁纸**（连别的窗口都拍不到），UI 自动化也够不着窗口；要看原生窗口用 `scripts\desktop-shell-windows.ps1 -List`（`EnumWindows` 列出壳的全部顶层窗口），要按关窗确认框的默认项用 `-List -DialogEnter`（给 `#32770` 对话框投回车），`-DialogClose` 是取消。

## 守门与测试（都在 verify-all 里）

- `node scripts\check-desktop-shell.mjs`：16 条静态钉子——启动器接线（`-NoOpen` / 壳在位才开壳 / 浏览器兜底不删 / 不引旧裸壳）、安全面（渲染进程零 Node / 只认回环源 / 外链三处外送 / 权限按源 / 不开本地路由）、宿主边界（不杀进程、不直接起 dsh web、拉起服务只经启动器 `-NoOpen`、凭据不落日志）、标记契约（壳 UA `GaeaDesktop`、桥同时认两个标记、字体只认 `GaeaShell`）、出包清单（`src\` 全部文件都在 `build.mjs` 的 `SOURCE_FILES` 里）。`--self-test` 逐条改坏，确认钉子有牙。
- `node --test "tools/gaea-desktop-shell/test/*.test.mjs"`：38 项纯逻辑单测（地址策略 / 宿主保障 / 提醒判据 / 窗口状态 / 设置 / 路径），不依赖 Electron。
- 面板冒烟 `shell-bridge-desktop.mjs`（桌面 UA 装桥）与 `shell-bridge-none.mjs`（无标记不装，负向对照）。
- 干净树验证：`npm ci` 装锁定的 Electron → `build.mjs` 出包 → 守门 + 自测 + 单测。

## 真机验收记录（2026-12-27，壳 0.1.0 / Electron 44.11.5，对运行中的 3094）

| 项 | 结果 |
|---|---|
| 启动器交接地址 → 页面 | 启动到已连接 1.3 秒；窗口标题 Gaea、页面 `http://127.0.0.1:3094/` |
| 页面事实 | UA 末尾 `GaeaDesktop/1`；`Gaea/0.1.0 Chrome/152 Electron/44.11.5`；无手机界面标记；随包字体请求 0 次；左侧导轨与品牌标正常（截图核过） |
| 首次关窗 | 弹「关闭窗口后 Gaea 怎么办？」（`#32770`，居中于主窗口）；按默认项 → 窗口隐藏、进程与页面都在、托盘在位 |
| 单实例 | 再启动一次 → 窗口找回并聚焦，仍是一个壳 |
| 重载 | `location.reload()` 后仍在应用页（30 天 cookie 持久在用户数据目录） |
| 通知桥 | 页面报 `ask` 且窗口隐藏 → 壳记提醒（托盘气泡 + 任务栏闪烁）；窗口在前台 / 同会话重复 / 3 秒短轮 → 不提醒 |
| 登录弹窗 | `window.open('about:blank')` 放行成子窗口，主窗口不被顶掉 |
| 冷启动路径（假启动器） | 快路径落空 → 「正在启动」页 → 5 秒后自动进界面 |
| 失败与重试（假启动器） | 启动器退出码 1 → 失败页带原因 → 点「重试」第二次接上 |
| 真实启动器 `-NoOpen` | 末行 `GAEA_URL=<地址>`，前面照常打印通道状态 |
| 真实启动器 → 已在跑的壳 | 日志「又一次启动：找回窗口（带地址 …）」，窗口可见，仍是一个壳 |
| 内存（首页闲态约 2 分钟） | 五个进程合计约 1.0 GB：渲染 371 MB（DSH 网页本身，浏览器标签同量级）、GPU 359 MB、主进程 150 MB、音频 81 MB、网络 54 MB |

**没验、留给手测**：托盘气泡出现与点它回会话、任务栏闪烁的实际观感、下载保存对话框、麦克风权限放行后的语音输入、真实关窗确认框里的三个按钮文字、exe 在资源管理器里的图标（仍是 Electron 的）。

## 排障

- **点快捷方式开的还是浏览器**：`runtime\desktop-shell\Gaea.exe` 不在——先 `node tools\gaea-desktop-shell\build.mjs`；或快捷方式带了 `-Browser`。
- **窗口停在「连不上 Gaea」**：看原因框；`home\logs\desktop-shell.log` 有同一时间的错误码（`LAUNCHER_TIMEOUT` / `LAUNCHER_FAILED` / `LAUNCHER_NO_URL`）。服务侧的日志是 `home\logs\v5-app-launch-*.log`。
- **停在「正在启动」很久**：冷启动实测 72–90 秒；壳给启动器的预算是 300 秒，超时只结束启动器自己，服务照跑。
- **页面白屏或行为古怪**：F12 看控制台；Ctrl+Shift+R 硬重载。壳只加载回环页面，问题多半在网页侧——同一地址在浏览器里对照一下。
- **找不到窗口**：托盘单击；位置落在屏外时下次启动会自动回默认。
- **要回到纯浏览器入口**：见「启动器接线」。

## 没做的 / 下一批候选

`gaea://` 协议唤起、开机自启开关、跳转列表（按板块新会话）、深色标题栏随主题、壳随包字体（阅读室楷 / 宋两档）、壳版本检测（宿主匿名路由，同手机壳契约）、页内查找条（Electron 没有浏览器自带的 Ctrl+F）、`dshDesktop` 桥契约（解锁原生目录选择与 `@` 路径引用）、exe 内嵌图标（`rcedit`）、退出时可选「并停止服务」。
