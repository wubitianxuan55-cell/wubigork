# Gaea 手机壳构建与装机手册（2026-12-19，mobile 阶段 5c）

自用鸿蒙壳：ArkTS + ArkUI `Web` 组件加载 Gaea。源码在 `tools/gaea-mobile-shell/`，
按 DevEco Studio 标准工程结构给出（差一个 DevEco 新建工程的壳文件）。

## 前置（一次性，全部要本人操作）

1. **华为账号**（手机上通常已有）。
2. **注册开发者 + 实名**：`developer.harmonyos.com` → 注册/登录 → 个人实名认证
   （免费档够用；自动调试签名走这条）。
3. **装 DevEco Studio**：华为开发者官网下载（Windows 版，约 3GB），安装时
   登录华为账号；首次启动让它补齐 HarmonyOS SDK。
4. **手机开开发者模式**：设置 › 关于本机 → 连点「版本号」7 次 → 设置 ›
   系统与更新 › 开发者选项 → 开「USB 调试」。

## 构建

1. DevEco Studio → File › New › Create Project → **Empty Ability**（ArkTS，
   Stage 模型）→ 工程名随意（如 `GaeaShell`），Bundle name 保持默认。
2. 把 `tools/gaea-mobile-shell/` 下的文件**按同路径覆盖**进新工程：
   - `entry/src/main/module.json5`（覆盖；注意保留 DevEco 生成的
     `startIcon`/`start_window_background` 资源引用，资源文件在
     `entry/src/main/resources/base/media/` 由工程自带）
   - `entry/src/main/ets/entryability/EntryAbility.ets`
   - `entry/src/main/ets/pages/Index.ets`
   - `entry/src/main/ets/common/GaeaNet.ets`、`GaeaUpdater.ets`
   - `entry/src/main/resources/rawfile/shell-config.json`（新建 rawfile 目录）
   - `entry/src/main/resources/base/profile/main_pages.json`
   - `entry/src/main/resources/base/element/string.json`（合并进已有文件）
3. 内外网地址改这里：`shell-config.json` 的 `lanBaseUrl` / `wanBaseUrl`
   （当前值=本机局域网 IP 与 natapp 隧道域名；DHCP 换址后改这里重发版）。
4. **签名**：File › Project Structure › Signing Configs → 勾
   「Automatically generate signature」→ 选登录的华为账号 → OK（自动调试
   证书，免费；约 3 个月过期，过期重签即可，不影响已装应用）。
5. **Build HAP**：Build › Build App(s)/Hap(s) › Build Hap(s)。

## 装机（两种）

- **USB**：手机连电脑 → DevEco 直接 Run（或 `hdc install <路径>/entry-default-signed.hap`）。
- **局域网自更新**：构建产物 HAP 复制为
  `C:\AI\Gaea\home\mobile\shell\gaea-shell.hap`，并改
  `home\mobile\shell\version.json` 的 `versionCode`（整数递增）。壳在局域网
  时探测到更高版本会弹窗提醒，此时电脑端 `hdc install` 重装完成更新
  （鸿蒙对自签名调试应用不开放应用内安装，自动更新=检测+提示+重装）。

> web 层**不需要**任何更新机制：壳只加载宿主 URL，Gaea 更新即最新。

## 验收清单

1. 首启申请相机/麦克风权限（给网页用）。
2. 局域网内打开 → 直连 `http://192.168.2.24:3094/`；关 Wi-Fi（流量）→
   自动切 `https://wubitianxuan.nat100.top/`；回 Wi-Fi → 自动切回。
3. 壳内 UA 带 `GaeaShell/1.0` 且含 OpenHarmony/HuaweiBrowser——宿主 UA 门
   据此禁播开机动画（与浏览器版一致）。
4. 返回键：网页后退；到头退出。屏幕常亮。全屏（顶底安全区贴合）。
5. 独立窗口（无浏览器地址栏）——这本来就是原生壳，天然满足（PWA 路线的
   独立窗口待验点在这里不复存在）。
