# Gaea 手机壳构建与装机手册（2026-12-19，mobile 阶段 5c）

自用鸿蒙壳：ArkTS + ArkUI `Web` 组件加载 Gaea。源码在 `tools/gaea-mobile-shell/`，
**命令行一条龙，不需要打开 DevEco Studio**——只借它的工具链（SDK / node / hvigor / JBR）。

## 前置（一次性）

1. **华为账号 + 开发者实名**（AGC 出证书与 Profile 的门槛）。
2. **DevEco Studio**：本机装在 `C:\Program Files\Huawei\DevEco Studio`（SDK = HarmonyOS
   26.0.1 / API 26）。装在别处就设环境变量 `DEVECO_HOME`。
3. **手机开发者模式 + USB 调试**：设置 › 关于本机 → 连点「版本号」7 次 → 设置 ›
   系统与更新 › 开发者选项 → 开「USB 调试」；连上电脑后手机上点「允许调试」。

## 构建

```
powershell -File scripts\build-mobile-shell.ps1
```

脚本自己带齐环境、跑 `hvigor assembleHap`，产物
`tools\gaea-mobile-shell\entry\build\default\outputs\default\entry-default-unsigned.hap`。
没有签名材料时到此为止，并如实报缺哪些。

## 签名（一次性；未签名的包真机装不上）

签名材料全在 `home\mobile\signing\`（git-ignored；密码随机生成、不回显、永不进仓库——
签名在构建之后用 `hap-sign-tool` 单独做，不往受版本控制的 `build-profile.json5` 里写）。

1. **生成调试密钥库 + CSR**：`powershell -File scripts\build-mobile-shell.ps1 -GenKey`
   → `key.p12`、`key.properties`、`certreq.csr`。本机 2026-12-19 已生成；已有材料时
   脚本会拒绝重跑。
2. **AGC 建应用**：AppGallery Connect → 我的项目 → 新建项目 → 添加应用（平台
   HarmonyOS，包名 `com.gaea.shell`）。
3. **调试证书**：AGC › 证书、APP ID 与 Profile › 证书管理 › 新增 › 调试证书 → 上传
   `certreq.csr` → 下载 `.cer`，存为 `home\mobile\signing\cert.cer`。
4. **取手机 UDID**：手机 USB 连上电脑 → `hdc list targets` 出序列号 →
   `hdc shell bm get -u` 出 UDID（hdc 在 DevEco 的 `sdk\default\openharmony\toolchains\`）。
5. **调试 Profile**：同页 › Profile 管理 › 新增 › 调试 Profile → 选第 3 步的证书、包名
   `com.gaea.shell`、设备列表填第 4 步的 UDID → 下载 `.p7b`，存为
   `home\mobile\signing\profile.p7b`。

调试 Profile 绑设备：**换手机 / 恢复出厂后 UDID 变了要重出 Profile**。证书与 Profile 各有
有效期（以 AGC 页面显示为准），过期后重出、重签即可，已装的应用不受影响。

## 出包与装机

```
powershell -File scripts\build-mobile-shell.ps1 -Publish -Install
```

- 构建 → 签名 → `entry-default-signed.hap`
- `-Publish`：把 `AppScope\app.json5` 的版本号写成 `home\mobile\shell\version.json`
  （壳的更新检测读它）
- `-Install`：手机连着就 `hdc install -r`（没设备会明说，不会装半截）

两个开关可单独用；都不带 = 只构建 + 签名。

## 更新壳

1. 改 `tools\gaea-mobile-shell\AppScope\app.json5` 的 `versionCode`（递增）与 `versionName`。
2. 跑上面那条 `-Publish -Install`。

壳在**局域网**内启动时探测宿主的 `/gaea-mobile/shell-version.json`，比已装包的
`versionCode` 高就弹窗提示。但鸿蒙不开放自签名调试应用的应用内安装，**装新包始终要在
电脑端跑这条命令**——「自动更新」= 自动检测 + 提示 + 电脑端一条命令。
web 层不需要任何更新机制：壳只加载宿主 URL，Gaea 更新即最新。

## 改地址

内外网地址是编译期常量，在 `entry\src\main\ets\common\GaeaNet.ets` 的 `ShellConfig`
（`lanBaseUrl` / `wanBaseUrl` / `probeTimeoutMs`），改完重出包。（早先手册写的
`rawfile\shell-config.json` 是死文件、代码从不读，已删。）

## 真机验收清单

1. 顶栏不被状态栏压住、底部输入框不被导航条压住（壳不扩展安全区——Gaea 前端不处理
   `safe-area-inset`）。
2. 输入框获得焦点弹出键盘后，仍在键盘上方可见。
3. 首次启动问一次相机/麦克风权限；拒绝后不再纠缠，网页真用到时再问。
4. 局域网内打开 → 直连 `http://192.168.2.24:3094/`；关 Wi-Fi（流量）→ 数秒内切
   `https://wubitianxuan.nat100.top/`；回 Wi-Fi → 切回。
5. 壳内 UA 带 `GaeaShell/1.0`，开机动画不播。
6. 返回键：网页后退；到头退出。屏幕常亮。
7. 文件选择走系统面板；图片上传与预览正常。
8. 流式输出长文不断流。
9. 壳更新检测：改 `versionCode` 重出包并装机，再 `-Publish` → 壳启动弹「发现壳更新」。

排障：`hdc shell hilog | grep GaeaShell`——选中的基底（lan / wan / none）、页面错误、
授权结果都落这个标签。
