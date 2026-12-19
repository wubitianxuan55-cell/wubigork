# Gaea 手机壳构建与装机手册（2026-12-19，mobile 阶段 5c）

自用鸿蒙壳：ArkTS + ArkUI `Web` 组件加载 Gaea。源码在 `tools/gaea-mobile-shell/`，
**命令行一条龙，不需要打开 DevEco Studio**——只借它的工具链（SDK / node / hvigor / JBR）。

壳自己带开机片（随包，不走网络）、内外网自动热切、UA 追加 `GaeaShell/1.0`。

## 前置（一次性）

1. **华为账号 + 开发者实名**（AGC 出证书与 Profile 的门槛）。
2. **DevEco Studio**：本机装在 `C:\Program Files\Huawei\DevEco Studio`（SDK = HarmonyOS
   26.0.1 / API 26）。装在别处就设环境变量 `DEVECO_HOME`。
3. **手机开发者模式 + USB 调试**：设置 › 关于本机 → 连点「版本号」7 次 → 设置 ›
   系统与更新 › 开发者选项 → 开「USB 调试」；连上电脑后手机上点「允许调试」。
   - 手机只被认成 MTP / HiSuite、hdc 列不出设备：看设备管理器有没有「HDC Interface」
     带感叹号（代码 28 = 没驱动）。官方修法：右键 › 更新驱动 › 浏览 › 从磁盘列表里
     选 › 取消勾选「显示兼容硬件」› 选 **WinUSB Device**。2026-12-19 本机这样好的。
   - hdc 命令没输出、`hdc kill` 报无权限：多半是华为手机助手（HiSuite）起过一个
     **管理员权限的孤儿 hdc 服务端**占着 127.0.0.1:8900。别去杀它，客户端指过去就行：
     `hdc -s 127.0.0.1:8900 …`；跑本手册的脚本前设 `OHOS_HDC_SERVER_PORT=8900`
     （脚本里的 `hdc list targets` / `hdc install` 就都走这个服务端）。
   - `hdc list targets` 里的 COM3 / COM4 是本机蓝牙串口，不是手机。

## 构建

```
powershell -File scripts\build-mobile-shell.ps1
```

脚本自己带齐环境、先同步开机片、跑 `hvigor assembleHap`，产物
`tools\gaea-mobile-shell\entry\build\default\outputs\default\entry-default-unsigned.hap`。
没有签名材料时到此为止，并如实报缺哪些。

**开机片是构建时同步的**（见下「开机片」一节）：脚本读宿主当前的开机动画模板，把视频
拷成 `rawfile\boot-film.mp4` 并写出 `boot-film.json`，这两个文件是生成件、不入库；
宿主当前模板不是纯单视频（代码绘制的分幕、两幕）或宿主关了开机动画时，包里不带片子，
壳就不播开场，构建照常通过。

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
- `-Publish`：把 `AppScope\app.json5` 的版本号、连同这次随包的开机片指纹写成
  `home\mobile\shell\version.json`（壳的更新检测读它）
- `-Install`：手机连着就 `hdc install -r`（没设备会明说，不会装半截）

两个开关可单独用；都不带 = 只构建 + 签名。

## 开机片（壳自己的开场，不走网络）

网页那套开机动画在手机上一播就要从网络重拉视频——媒体分段请求不走磁盘缓存，
2026-12-19 真机实测每次冷开 12.5MB 照拉（过隧道约 50 秒），两处一起解决：

- **壳本地播**：冷开时原生 `Video` 全屏播 `rawfile\boot-film.mp4`（黑底居中、带声），
  与网页模板的「黑底 + 视频」两层等价。播完页面还没好（隧道首载要几十秒）就停住末帧
  等并显示进度；首载有结果且片子播完，600ms 淡出揭幕；**点一下屏幕立即揭幕**。
  只在冷开播（等价于宿主的 session 模式），回前台、内外网热切重载都不重播。
- **网页那套在手机上不播**：壳在文档开始加载时（页面任何脚本之前）把 dsh-boot-suite
  首屏兜底脚本要读的两个「已播」标记写进存储，它读到即整体跳过——所以壳里网络上
  永远不出现这片子（`javaScriptOnDocumentStart`）。宿主侧另有一道按 UA 的门
  （`plugins/gaea-desktop/lib/index.js` 的 `mobileGuard`）管的是手机浏览器 / PWA。

**片子的事实源仍是宿主**：`home/dsh-startup.json` 的 `template` →
`home/startup-templates/<id>/template.json` → 其中唯一的 video 层的 `src`。在宿主设置里
换了片之后重跑 `scripts\build-mobile-shell.ps1 -Publish -Install`；没重出包之前，壳在
局域网启动时会并入「发现壳更新」弹窗提示宿主换了开机片（`shell-version.json` 的
`splashRev` 与包里的指纹对不上即提示）。

## 更新壳

1. 改 `tools\gaea-mobile-shell\AppScope\app.json5` 的 `versionCode`（递增）与 `versionName`。
2. 跑上面那条 `-Publish -Install`。

壳在**局域网**内启动时探测宿主的 `/gaea-mobile/shell-version.json`：比已装包的
`versionCode` 高、或宿主当前开机片的指纹（`splashRev`）与包里的对不上，就弹窗提示。
但鸿蒙不开放自签名调试应用的应用内安装，**装新包始终要在电脑端跑这条命令**——
「自动更新」= 自动检测 + 提示 + 电脑端一条命令。web 层不需要任何更新机制：壳只加载
宿主 URL，Gaea 更新即最新。

## 改地址

内外网地址是编译期常量，在 `entry\src\main\ets\common\GaeaNet.ets` 的 `ShellConfig`
（`lanBaseUrl` / `wanBaseUrl` / `probeTimeoutMs`），改完重出包。开机片抑制脚本也读这两个
地址（只对这两个基底写「已播」标记），所以地址只此一处。

## 真机验收（2026-12-19，Mate 70 Pro+ / HarmonyOS 7.0.0.111，壳 1.1.0）

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 顶栏不被状态栏压住、输入框不被导航条压住 | ✓ | 系统截图：网页与开机片都在安全区内 |
| 2 | 弹出键盘后输入框仍在键盘上方可见 | ✓ | 键盘弹出时网页视口 743→457，输入框底边 239、发送键底边 291 |
| 3 | 首启问一次相机/麦克风权限 | ✓ | 首载日志 `device perms pre-request granted: CAMERA,MICROPHONE`，此后不再问 |
| 4a | 局域网直连 | ✓ | 日志 `base -> lan`（Wi-Fi 开着冷开，52ms 探到局域网）；热切回局域网后页面 2.9 秒加载完 |
| 4b | 外网通道可用 | ✓ | 壳内经隧道挂载，首载约 43 秒（B 包 9.1MB 走线、A 包命中缓存），开机片 0 字节；缓存热了以后冷开只走线约 1.0MB、3 秒可用 |
| 4b′ | 隧道满载、首载迟迟不来 | ✓ | 用户真机截图（22:17，蜂窝）：片子播完停住末帧，下方转圈 +「正在连接 Gaea…」，不黑屏；页面一就绪自动揭幕（点一下可立即揭幕） |
| 4c | 关/开 Wi-Fi 自动热切 | ✓ | 两个方向都用工具箱实测（`wifi -Wanted off` / `on`）：关 → 约 4 秒 `base -> wan`（22:46:38）；开 → 约 5 秒 `base -> lan`（22:46:59），3.2 秒后页面就绪。壳被从多任务划掉后再开关 Wi-Fi 不会切（进程已不在），要冷开才重新选网 |
| 4d | 蜂窝下冷开 | ✓ | 探局域网超时（约 3.4 秒）后 `base -> wan`（22:33:30、22:35:19、22:37:06 三次） |
| 5 | UA 带 `GaeaShell/1.0`；壳里开机片不走网络 | ✓ | 页面内实测 UA 与 `__DSH_STARTUP_SKIP__=true`；冷开整页线传 1.01MB（此前 13.8MB，片子+配音 0） |
| — | 壳自己的开机片 | ✓ | 冷开原生播放、播完揭幕、点一下跳过（日志 `boot film reveal: tapped`） |
| 6 | 返回键：先收键盘，到头回桌面 | ✓ | `uitest uiInput keyEvent Back` 三次逐步确认 |
| — | 屏幕常亮 | ✓ | 电源服务 SCREEN 运行锁：壳在前台 1 把（`windowLock_<窗口号>`）、停掉 0 把 |
| 7 | 文件选择走系统面板 | ✓ | 「+」→「文件」→ 系统「选择上传」→ 系统文件选择器（底部标「仅访问所选文件」） |
| — | 图片上传与预览 | **待手测** | 需选个人文件 |
| 8 | 流式输出长文不断流 | **待手测** | 要花模型额度 |
| 9 | 壳更新检测 | ✓ | 把清单 `splashRev` 改成对不上的值冷开，弹「发现壳更新」；恢复后日志 `shell update check: up to date` |

两点观察（都不是壳的缺陷，记下备查）：板块内切页不入网页历史，所以返回键从新会话页
直接回桌面而不是先回首页（前端路由的历史策略）；页面左上角有一截 `/>` 残字，是运行时
注入到 body 开头的一个裸文本节点（桌面端被应用根节点盖住看不见，手机布局露了出来，
上游/前端侧问题，来源未查）。

## 真机工具箱（不用再手敲 hdc）

`scripts\mobile-shell-phone.ps1` 包了一层 hdc（子命令清单见文件头，跑 `help` 也打印），
`scripts\mobile-shell-cdp.mjs` 是 Chrome DevTools 协议客户端（量壳内页面的只读量具）。
手机要连着、`OHOS_HDC_SERVER_PORT=8900`（或 `-Server 127.0.0.1:8900`）；页面类子命令要壳在跑。

| 要做什么 | 命令 |
|---|---|
| 手机连上了吗、装的是哪版壳 | `targets` |
| 看壳自己的日志（选网、揭幕、更新检测、热切…） | 先 `quiet` 一次，再 `log [-Tail 200]` |
| 冷开一次，只打印这次启动的日志 | `coldstart [-Wait 16]` |
| 自己开关 Wi-Fi（测热切） | `wifi -Wanted on` / `wifi -Wanted off`（自动打印壳随后打出的行）；`wifistate` |
| 量壳内页面（资源账本、视口、UA…） | `eval -Eval "<表达式>"`；长的写成一个表达式放文件：`evalfile -File f.js`。现成的加载账本探针：`evalfile -File scripts\mobile-shell-probes\load-timing.js`（首字节、load、走线量、大资源、缓存命中） |
| 清 WebView 缓存（制造真正的首载） | `cache` |
| 截图 / 有没有通话界面 | `shot [-Path x.jpeg]` / `callui` |
| 按键、点击 | `back`、`click -X <x> -Y <y>`（1316×2832 物理像素） |
| 常亮有没有生效 | `keepscreen` |
| 拉到前台 / 强停 | `start` / `stop` |

例：`powershell -File scripts\mobile-shell-phone.ps1 -Server 127.0.0.1:8900 coldstart -Wait 16`。
测热切一条命令一个方向：`wifi -Wanted off` 应打出 `base -> wan`，`wifi -Wanted on` 应打出
`base -> lan`（先 `quiet`，否则早的行会被冲掉）。截图只许在壳前台拍，通话界面与个人文件
列表一律不看不留（`callui` 是像素探针，拍完即删）。

## 排障

取证方法上的坑今晚都查到了根因，已固化进工具箱；这里记原因，免得再摸索一遍。

- **日志取证 = 先 `quiet` 再倒缓冲；别调缓冲，也别流式。** ArkWeb 的 chromium 调试日志
  （域 `0x04510` / `0x04511`）以约 110KB/s 灌满 hilog 的 app 缓冲——**16MB 只够 2.5 分钟**
  （实测 22:28:30→22:30:55），所以「`hilog -G 16M` 再 `hilog -x`」对冷开取证不管用，
  默认 256K 更是一分钟就滚掉。`quiet` 把这两个域压到 WARN（`hilog -b W -D 0x04510` /
  `-D 0x04511`；重启即失，`unquiet` 还原），之后缓冲一分钟只涨约 30 行，壳的行留得住。
  流式（`hilog` 不带 `-x`、重定向到文件）也不行：hdc.exe 的 stdout 被重定向后是整块缓冲，
  对照实验里一个每分钟必出一行的源 140 秒落盘 0 字节。另两个老坑仍在：`hilog -r` 清缓冲
  异步落地（清完立刻启动应用会抹掉头几秒）；进程限流会丢行（`hilog -Q pidoff`，完事
  `pidon`）。
- **`log` 默认只给末 20 行。** 做增量对比（动作前 N 行、之后多出哪几行）要带 `-Tail 200`，
  否则永远 20 行，看起来像「没有新行」。
- **控制中心盖着时页面慢 5 倍。** 自己下拉控制中心后不收起，壳处于非活动态，网页 JS 被
  系统降速（实测热切回局域网后首个接口调用第 10.6 秒才发出；面板收起后 1.8 秒）。量加载
  耗时前先确认焦点窗口是 `shell0`（`SCBDropdownPanel` 是控制中心）。收起用返回键
  （`uitest uiInput keyEvent Back`，不会穿到网页）；上滑只会滚动面板。
- **Wi-Fi 自控的原理**（`wifi` 子命令）：从状态栏右上角下拉（`uitest uiInput swipe 1180 25
  1180 1500 800`）→ 截图读 WLAN 钮圆点的颜色（物理像素 798,574，蓝=开）决定点不点 →
  返回键收起 → 等 `ifconfig wlan0` 出现/消失地址 → 打印壳的新日志行。坐标是这台
  Mate 70 Pro+ 当前控制中心布局的，改过布局要重新截图定位；手机熄屏或锁屏时手势进不去。
- **壳的进程每次冷开都换**：DevTools 转发要重做（`forward` 先清掉本端口上的旧转发——旧
  转发不清，每次调用都是 `fetch failed`）；页面导航后旧的 WebSocket 地址作废，连接要设超时
  （cdp 脚本里是连接 8 秒、每条命令 15 秒）。
- **直接量壳内页面**（Debug 包才开）：`forward` 后 `node scripts\mobile-shell-cdp.mjs …`
  （求值、页面截图、重载、`Page.navigate`、任意协议命令）。资源账本 `transferSize` 为 0 =
  命中缓存。
- **常亮有没有生效**：窗口转储（`hidumper -s WindowManagerService -a -a`）里那一列 Flag
  **不含**常亮位，别拿它判断；看 `hidumper -s PowerManagerService -a -a` 的 `SCREEN:`
  计数，壳在前台时为 1、停掉为 0（`keepscreen`）。
- **返回键注入**：`uitest uiInput keyEvent Back`；`uinput -K -d 2` / `-u 2` 分两次进程发
  不生效。
- **上游的请求来源围栏**：从局域网页面里用 `location.assign` 跳到隧道域名会拿到
  403 `forbidden`（`Sec-Fetch-Site: cross-site`，上游 `dsh-client-connection` 的
  `isTrustedApiRequest`）。壳的热切走 `controller.loadUrl`（应用发起，不带跨站标记）
  不中招；在页面里做跨域名导航的测试别用 `location.assign`，用 DevTools 的 `Page.navigate`。
