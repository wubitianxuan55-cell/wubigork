# Gaea 手机壳（HarmonyOS ArkTS，阶段 5c）

纯血鸿蒙（HarmonyOS NEXT）自用壳：ArkUI `Web` 组件加载 Gaea。功能最小集：

- **内外网自动切换**（照 OA 案例 auto 语义）：启动探局域网（HEAD 图标路由，
  2.5s 超时）优先，不通切外网隧道；网络变化时重探测回切。
- **自定义 UA**：追加 `GaeaShell/1.0`（宿主侧 UA 门因此对壳同样禁播开机动画）。
- **全屏安全区**：`expandSafeArea` 顶底；**屏幕常亮**。
- **返回键走网页历史**：可后退则后退，否则默认退出。
- **文件选择 / 相机麦克风**：`onShowFileSelector` 走系统面板；设备权限
  声明 + 首次运行时申请。
- **壳更新**：局域网下探测宿主 `/gaea-mobile/shell-version.json`，发现新版
  弹窗提示。web 层永远随宿主更新（壳只加载 URL，天然最新）；壳自身因鸿蒙
  对自签名调试应用不开放应用内安装，更新=检测+提示+电脑端 hdc/DevEco 重装。

源码按 DevEco Studio 标准工程结构给出；**构建步骤（含 DevEco 安装、开发者
实名、自动签名、hdc 装机）见 `docs/gaea-mobile-shell-build.md`**。

服务端配套（已在 gaea-desktop 插件内）：
- `GET /gaea-mobile/shell-version.json` → `home/mobile/shell/version.json`
- `GET /gaea-mobile/shell/gaea-shell.hap` → `home/mobile/shell/gaea-shell.hap`
（均匿名；`home\mobile\shell\` 在 git-ignored 的 `/home/*` 下，不入库）
