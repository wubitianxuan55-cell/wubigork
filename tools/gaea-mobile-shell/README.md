# Gaea 手机壳（HarmonyOS ArkTS，阶段 5c）

纯血鸿蒙（HarmonyOS NEXT）自用壳：ArkUI `Web` 组件加载 Gaea。功能最小集：

- **开机片随包**（壳自己的开场）：冷开原生播 `rawfile\boot-film.mp4`（构建时从宿主当前
  开机动画模板同步），不走网络；播完页面还没好就停末帧等，首载有结果且播完才淡出
  揭幕，点一下立即揭幕。网页那套开机动画在壳里不播：`javaScriptOnDocumentStart` 在
  页面任何脚本之前把 dsh-boot-suite 首屏兜底脚本要读的两个「已播」标记写进存储。
  根因：网页每播一次就从网络重拉 12.5MB 的视频（媒体分段请求不走磁盘缓存），过隧道
  约 50 秒；真机实测冷开整页线传因此从 13.8MB 降到 1.01MB。
- **内外网自动切换**（照 OA 案例 auto 语义）：启动探局域网（HEAD 宿主匿名图标路由，
  2.5s 超时）优先，不通切外网隧道。`netAvailable` 与 `netLost` 两种网络事件都监听、
  去抖后重探测——离开 Wi-Fi 回落流量、回到 Wi-Fi 都能热切；叠在一起的探测只认最后
  一次的结果。切换走 `controller.loadUrl`（应用发起的导航，不带上游围栏会拒的跨站标记）。
- **自定义 UA**：先设 UA 再首载，追加 `GaeaShell/1.0`（后缀只让壳在日志与宿主日志里
  可辨认）。
- **不扩展安全区**：Gaea 前端不处理 `safe-area-inset`（2026-12-19 实测两份样式表零
  命中），沉浸到状态栏/导航条底下会压住顶栏与输入框。键盘避让走 ArkUI 默认路径
  （网页视口高度压到键盘上方；真机实测 743→457，输入框可见）。屏幕常亮。
- **返回键**：先收键盘；网页历史可后退则后退，否则回桌面。
- **文件选择 / 相机麦克风**：`onShowFileSelector` 走系统面板。设备权限声明 + 首启问
  一次（Preferences 记账，拒了不纠缠）；网页申请设备时经 `GaeaPerm` 先补系统权限，
  再把用户放行的那部分回授网页。
- **壳更新检测**：局域网下探测宿主 `/gaea-mobile/shell-version.json`——比已装包的真实
  `versionCode`（`bundleManager` 读，不另维护常量）高、或宿主当前开机片的指纹与包里的
  对不上，即弹窗提示。鸿蒙不开放自签名调试应用的应用内安装，更新=检测 + 提示 +
  电脑端重装（`scripts\build-mobile-shell.ps1 -Publish -Install`）。web 层永远随宿主更新。
- **Debug 包开 DevTools 调试口**（`BuildProfile.DEBUG` 才开，Release 包不开）：电脑端经
  DevTools 协议直接量壳内页面。
- **真机测试走工具箱**：`scripts\mobile-shell-phone.ps1`（看壳日志、冷开取证、自己开关
  Wi-Fi 测热切、量页面、截图、按键）+ `scripts\mobile-shell-cdp.mjs`，用法见手册
  「真机工具箱」；看壳日志前先 `quiet`（原因见手册排障）。

**构建、签名、装机、更新全程命令行**，见 `docs/gaea-mobile-shell-build.md`；
脚本是 `scripts\build-mobile-shell.ps1`（带齐 DevEco 的 SDK / node / JBR 环境；构建前
同步开机片）。地址等编译期常量在 `common/GaeaNet.ets` 的 `ShellConfig`。

源码 `entry/src/main/ets/`：

- `pages/Index.ets` 主页面（Web 组件、开机片层、网络事件、返回键、授权桥、开机片抑制脚本）
- `common/GaeaNet.ets` 内外网探测、`ShellConfig`
- `common/GaeaFilm.ets` 随包开机片的信息（`rawfile\boot-film.json`，构建脚本写出）
- `common/GaeaPerm.ets` 系统权限申请
- `common/GaeaUpdater.ets` 壳更新检测
- `entryability/EntryAbility.ets` 开调试口、读开机片信息、首启预申请设备权限、常亮

编译约束（2026-12-19 踩过）：`$rawfile('…')` 写成字面量时编译器会校验资源存在，而开机片
是构建时生成的、宿主没有可随包的片子时不存在——所以 `Index.ets` 里用常量转引
（`$rawfile(FILM_RAWFILE)`），工程在没片子的机器上也能构建。

服务端配套（gaea-desktop 宿主半边，一条匿名路由）：

- `GET /gaea-mobile/shell-version.json` → `home/mobile/shell/version.json`
  （`-Publish` 从 `AppScope/app.json5` 与随包开机片写出，含 `splashRev`；缺失 404）。
- 不提供 HAP 下载——壳装不了下载到的包，匿名面只留版本清单这一条
  （`scripts/host-smoke/feedback.test.mjs` 钉住）。
