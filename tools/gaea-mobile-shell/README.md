# Gaea 手机壳（HarmonyOS ArkTS，阶段 5c）

纯血鸿蒙（HarmonyOS NEXT）自用壳：ArkUI `Web` 组件加载 Gaea。功能最小集：

- **内外网自动切换**（照 OA 案例 auto 语义）：启动探局域网（HEAD 宿主匿名图标路由，
  2.5s 超时）优先，不通切外网隧道。`netAvailable` 与 `netLost` 两种网络事件都监听、
  去抖后重探测——离开 Wi-Fi 回落流量、回到 Wi-Fi 都能热切；叠在一起的探测只认最后
  一次的结果。
- **自定义 UA**：先设 UA 再首载，追加 `GaeaShell/1.0`。ArkWeb 默认 UA 已含
  OpenHarmony，宿主的 UA 门据此禁播开机动画；后缀只是让壳在日志里可辨认。
- **不扩展安全区**：Gaea 前端不处理 `safe-area-inset`（2026-12-19 实测两份样式表零
  命中），沉浸到状态栏/导航条底下会压住顶栏与输入框。键盘避让走 ArkUI 默认路径。
  屏幕常亮。
- **返回键走网页历史**：可后退则后退，否则默认退出。
- **文件选择 / 相机麦克风**：`onShowFileSelector` 走系统面板。设备权限声明 + 首启问
  一次（Preferences 记账，拒了不纠缠）；网页申请设备时经 `GaeaPerm` 先补系统权限，
  再把用户放行的那部分回授网页。
- **壳更新检测**：局域网下探测宿主 `/gaea-mobile/shell-version.json`，比已装包的真实
  `versionCode`（`bundleManager` 读，不另维护常量）高即弹窗提示。鸿蒙不开放自签名
  调试应用的应用内安装，更新=检测 + 提示 + 电脑端重装
  （`scripts\build-mobile-shell.ps1 -Publish -Install`）。web 层永远随宿主更新。

**构建、签名、装机、更新全程命令行**，见 `docs/gaea-mobile-shell-build.md`；
脚本是 `scripts\build-mobile-shell.ps1`（带齐 DevEco 的 SDK / node / JBR 环境）。地址等
编译期常量在 `common/GaeaNet.ets` 的 `ShellConfig`。

源码 `entry/src/main/ets/`：

- `pages/Index.ets` 主页面（Web 组件、网络事件、返回键、授权桥）
- `common/GaeaNet.ets` 内外网探测、`ShellConfig`
- `common/GaeaPerm.ets` 系统权限申请
- `common/GaeaUpdater.ets` 壳更新检测

服务端配套（gaea-desktop 宿主半边，一条匿名路由）：

- `GET /gaea-mobile/shell-version.json` → `home/mobile/shell/version.json`
  （`-Publish` 从 `AppScope/app.json5` 写出；缺失 404）。
- 不提供 HAP 下载——壳装不了下载到的包，匿名面只留版本清单这一条
  （`scripts/host-smoke/feedback.test.mjs` 钉住）。
