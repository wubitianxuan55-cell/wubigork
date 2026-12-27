# Gaea 手机壳构建与装机手册（2026-12-19 建；2026-12-27 更新到壳 1.6.1）

自用鸿蒙壳：ArkTS + ArkUI `Web` 组件加载 Gaea。源码在 `tools/gaea-mobile-shell/`，
**命令行一条龙，不需要打开 DevEco Studio**——只借它的工具链（SDK / node / hvigor / JBR）。

壳自己带竖屏开机片（随包，不走网络）、内外网自动热切、UA 追加 `GaeaShell/1.0 Android`
（`Android` 是给上游的手机行为认的，见「壳 1.6.0」）、系统状态栏 / 导航条跟页面主题色走；
退后台之后有会话在跑时挂系统长时任务，「答完了 / 在等你确认」发系统通知，点通知直达
会话。网页那一侧另有一套手机模式（底部栏、沉浸式阅读），见下「网页侧的手机模式」一节。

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

脚本自己带齐环境、先把 `boot\boot-film.mp4` 拷进 rawfile、跑 `hvigor assembleHap`，产物
`tools\gaea-mobile-shell\entry\build\default\outputs\default\entry-default-unsigned.hap`。
没有签名材料时到此为止，并如实报缺哪些。

**开机片是构建时拷入的**（见下「开机片」一节）：脚本把入库的
`tools\gaea-mobile-shell\boot\boot-film.mp4` 拷成 `rawfile\boot-film.mp4` 并写出
`boot-film.json`（内容指纹），这两个文件是生成件、不入库；`boot\` 下没有片子会
直接报错终止（手机片是必需资产，不再有「不带片子照常出包」的分支）。

## 签名（一次性；未签名的包真机装不上）

签名材料全在 `home\mobile\signing\`（git-ignored；密码随机生成、不回显、永不进仓库）。
三套用法、同一条密钥线（调试一把、发布一把）：

| | 调试（数据线装机） | 指定设备发布（手机自己更新） | 邀请测试 / 上架（AGC） |
|---|---|---|---|
| 目录 | `home\mobile\signing\` | `home\mobile\signing\release\` | `home\mobile\signing\release\` |
| 密钥库 + CSR | `-GenKey` | `-GenReleaseKey`（密钥 30 年：AGC 要求发布 CSR 背后的密钥 ≥25 年） | 同左 |
| AGC 证书 | 调试证书 `cert.cer`（1 年） | 发布证书 `release\cert.cer`（3 年） | 同左 |
| AGC Profile | 调试 Profile `profile.p7b`，绑手机 UDID | **指定设备发布 Profile** `release\profile-device.p7b`，绑手机 UDID | 发布 Profile `release\profile.p7b`，不绑设备 |
| 谁来签 | 构建之后脚本用 `hap-sign-tool` 另签 HAP | `publish-mobile-shell.ps1` 用 `hap-sign-tool` 签 HAP | hvigor 自己签（`-Release`），签的是 `.app` |
| 怎么到手机 | `build-mobile-shell.ps1 -Install` | 应用市场按发布清单取包（见「更新壳」） | 上传 AGC |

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
6. **发布材料**（2026-12-21 办齐）：`build-mobile-shell.ps1 -GenReleaseKey` → `release\key.p12`、
   `key.properties`、`certreq.csr`。AGC 同一页新增**发布证书**（上传这份 CSR → 下载存
   `release\cert.cer`；本机叫 `gaea-shell-release`，2029-12-21 到期）；再新增 Profile，类型选
   **「指定设备发布」**、选这张发布证书、包名 `com.gaea.shell`、勾上手机 → 下载存
   `release\profile-device.p7b`（本机叫 `gaea-shell-device`，2027-06-21 到期，绑 Mate 70 Pro+）。
   官方文档「测试流程」页写着该功能「仅支持企业开发者」，**与实际页面不符**——个人账号的
   类型里就有「指定设备发布」，当晚建成了。要改走 AGC 邀请测试时另建一枚类型「发布」的
   Profile 存 `release\profile.p7b`。发布证书与发布类 Profile 只能配对使用，和调试那套不能混。

发布密钥库**丢了就不能再更新**（证书必须出自同一份 `.p12`），随 `home\mobile\` 一起备份。
调试 Profile 绑设备：**换手机 / 恢复出厂后 UDID 变了要重出 Profile**（指定设备发布 Profile 同理，
AGC 的 Profile 行上「编辑设备」可改绑）。证书与 Profile 各有有效期（以 AGC 页面显示为准），
过期后重出、重签即可，已装的应用不受影响。

## 出包与装机

```
powershell -File scripts\build-mobile-shell.ps1 -Install
```

- 构建 → 签名 → `entry-default-signed.hap`
- `-Install`：手机连着就 `hdc install -r`（没设备会明说，不会装半截）
- 不带开关 = 只构建 + 签名

这是**调试包**的路（数据线）。手机日常用的发布版不在这里出：升版后跑
`scripts\publish-mobile-shell.ps1`，壳自己从宿主取更新（见「更新壳」）。`-Publish` 已撤
（2026-12-21）：`version.json` 归发布脚本写，调试包再写会把发布脚本的产物盖掉。

**AGC 用的 `.app`（邀请测试 / 上架才用；指定设备发布不需要）**：

```
powershell -File scripts\build-mobile-shell.ps1 -Release
```

发布材料（上面第 6 步）齐了才跑得通，约 15 秒：

- **hvigor 自己签**：脚本先调 `scripts\hvigor-sign-config.mjs` 把 `signing\release\` 的材料写成
  `tools\gaea-mobile-shell\.sign\sign-config.json5`（不入库；密码换成 hvigor 只认的加密格式，
  写完按 hvigor 的解法回读自检一遍），再 `hvigorw --mode project -p buildMode=release
  assembleApp`，最后 `hap-sign-tool verify-app` 验签。交付件在
  `home\mobile\shell\gaea-shell-<版本>-<versionCode>\gaea-mobile-shell-default-signed.app`——
  **文件名保持 hvigor 给的原样**（AGC 错误码 1015：打包后改过名的包过不了安全检查，
  版本靠目录名区分）。出完包脚本就删 `.sign\`。
- **`.app` 里只有应用级签名，里面的 HAP 是未签名的——设计如此，别补**：hvigor 自己
  `Build App(s)` 的产物逐字节核过一样；`hap-sign-tool sign-app` 直接吃 `.app` 也只加应用级
  签名块、内层原样不动；官方 FAQ 写明「上架时应用市场会拆包并重新签名，无需在 DevEco
  Studio 中签名」。官方口径也是「发布证书对 APP 签名、调试证书对 HAP 签名」。
- **密码为什么不进 `build-profile.json5`**：hvigor 这版（6.26）的签名密码只认它自家的加密
  格式（明文短于 32 字符直接 `INVALID_DATA`），而 `.sign\sign-config.json5` 是它 schema 里
  写明的「独立签名配置来源、优先级高于 build-profile.json5」。`build-profile.json5` 里只留
  一行 `"signingConfig": "release"` 点名；没有 `.sign\` 时 hvigor 只告警、跳过签名，
  调试流程照旧（回归跑过）。加密器的算法是从插件源码
  `hvigor-ohos-plugin\src\utils\decipher-util.js` 逆出来的，DevEco 升级后若签名报
  `KEY_PASSWORD_VALID_FAILED` / `SIGNING_FAILED_…`，先对着那份源码重核 `material\` 的结构。
- `-Release` 会把模块目录里的 `entry-default-signed.hap` 换成发布签名的那份；之后要 hdc
  装调试包，重跑一次不带开关的构建（约 10 秒）就换回来。

## 开机片（手机专属竖屏片，随包、不走网络）

网页那套开机动画在手机上一播就要从网络重拉视频——媒体分段请求不走磁盘缓存，
2026-12-19 真机实测每次冷开 12.5MB 照拉（过隧道约 50 秒）。手机端因此不再复用桌面
那部 16:9 的《Gaea · 初醒》（横片在竖屏手机上只能居中缩放，上下大片黑边），而是
为手机单独出的一部竖屏片：

- **片子的来源**：与桌面成片《Gaea · 初醒》同一套链路——画面走 Gaea 绘梦作业位调
  本机 xAI `grok-imagine-video-1.5`，旁白走本机 Breeze-TTS-2 的 `char_artistic`
  沉稳叙事男声（生成、混音、落盘的流程见 `docs\gaea-boot-suite-guide-2026-12-18.md`），
  规格差别只是：**9:16 竖屏、H.264 + AAC、约 5–8 秒、带旁白**，构图把主体放在
  中央安全区（手机约 9:19.4，全屏铺满时左右各裁掉一点）。
- **入库与出包**：片子入库在 `tools\gaea-mobile-shell\boot\boot-film.mp4`；构建时
  脚本把它拷成 `rawfile\boot-film.mp4`（生成件、不入库）并写出 `boot-film.json`
  （内容指纹，壳在片子开播时打进日志）。`boot\` 下没有片子构建直接报错。
- **壳怎么播**：冷开原生 `Video` 全屏 `ImageFit.Cover` 铺满、带声。遮罩层从第一帧起
  就不透明、底色与片底同为近黑 `#05050A`，只有视频本体在起播时淡入（1.2.0 是整层从
  透明淡入，底下网页的残影会透出来一下，2026-12-20 真机连拍抓到后改掉）；系统启动窗
  也压成同一近黑、图标换成透明图——冷开没有浅色闪屏。播完页面还没好（隧道首载约
  50 秒）就停住末帧等并显示进度（转圈 +「正在连接 Gaea…」）；片子播完且首载有结果，
  600ms 淡出揭幕（日志 `boot film reveal: film ended (page settled=…)`）；**点一下屏幕
  立即揭幕**（`boot film reveal: tapped`）。只在冷开播（等价于宿主的 session 模式），
  回前台、内外网热切重载都不重播。
- **系统状态栏 / 导航条跟页面主题色**（1.2.1）：这台机子上两条系统栏是透明的，露出的
  是**窗口底色**——只设 `navigationBarColor` 不生效（1.2.0/1.2.1 实测片播期间上下两条
  都是系统默认白底）。现在启动即把窗口底色压成片底近黑；上游前端自己维护
  `<meta name="theme-color">`（随应用明暗更新），壳在文档开始注入一段脚本盯住它，经
  console 把「#rrggbb|明/暗」报给壳（`onConsole`），壳据此同步状态栏、导航条与窗口底色
  （日志 `page theme-color -> dark|light #…`）。揭幕之前页面主题只记账不上色（页面加载完
  往往片子才播一半，这会儿换浅色会在片底挂一条白条）。文学阅读室在手机上阅读时把这个
  元数据换成阅读面的实际底色——夜墨全屏阅读整屏一致是暗的，离开阅读还原。首载结束
  那行 `page nav bar -> dark|light` 仍保留（看 `body` 的 `data-ds-dark-theme`）。
- **网页那套在手机上不播**：壳在文档开始加载时（页面任何脚本之前）把 dsh-boot-suite
  首屏兜底脚本要读的两个「已播」标记写进存储，它读到即整体跳过——所以壳里网络上
  永远不出现这片子（`javaScriptOnDocumentStart`）。宿主侧另有一道按 UA 的门
  （`plugins/gaea-desktop/lib/index.js` 的 `mobileGuard`）管的是手机浏览器 / PWA。
  注入脚本是**一条** `ScriptItem`：同一条通配规则（`['*']`）下挂两条时第二条不上报
  （2026-12-20 实测，主题色上报脚本整整一轮没出声）——禁播与上报合成了一段。

**换片**：生成一部新的竖屏片 → 覆盖 `boot\boot-film.mp4` → 递增
`AppScope\app.json5` 的 `versionCode` → 跑 `scripts\publish-mobile-shell.ps1`。
手机片随包走、只随壳更新，没有独立的热更或指纹对账（清单里没有开机片字段）。

## 更新壳

手机上的壳是**发布版**（发布证书 + 指定设备发布 Profile 签），更新不连线、不提交应用市场审核：

1. 改 `tools\gaea-mobile-shell\AppScope\app.json5` 的 `versionCode`（递增，必改——已装的只认
   更高的 versionCode）与 `versionName`。
2. `powershell -File scripts\publish-mobile-shell.ps1`（约 30 秒：调试脚本做前置准备 → 出 release
   HAP → 签 → 从签好的包里读版本信息写发布清单 → 签清单 → 写 `version.json`）。
   `-Verify` 只复核已发布的三样（包签名 / 清单里的哈希 / 清单签名），不改任何东西。
3. 手机上下一次冷开、或隔 30 分钟以上回前台时，壳顶部挂出「Gaea 壳 x.y.z 可更新 · 稍后 / 更新」；
   点「更新」→ 系统问「是否允许安装应用？」→「安装」→ 应用市场经隧道取包（9.7MB 约 40 秒）
   → 覆盖安装，**数据与配对保留**。2026-12-21 真机实证：1.5.0 → 1.5.1，装完冷开权限询问不再出、
   更新卡消失、日志 `shell update check: up to date (version 1000008)`。

web 层不需要任何更新机制：壳只加载宿主 URL，Gaea 更新即最新；要换壳的只有原生部分
（地址、字体、开机片、拦截与选网逻辑），密集开发期之外很少。开机片随包走，换片 = 换包。

调试包（数据线 `build-mobile-shell.ps1 -Install`）与发布版签名不同，**不能互相覆盖**：手机上装着
发布版时要换回调试包，得先卸载（数据与配对清掉）。

### 指定设备发布（鸿蒙壳的推送更新；2026-12-21 打通并真机验过）

鸿蒙不开放第三方应用的应用内自装，唯一的分发渠道是应用市场；「指定设备发布」（原「内部测试」）
是华为留给企业内部分发的官方口子：**包放在自己的服务器上、不用提交应用市场审核**，应用市场
只负责按清单取包、核设备、装上。官方原话「对于应用更新场景，可以使用 openlink 方式直接拉起
下载安装」。

**一次性准备（已办齐）**

- AGC（`developer.huawei.com/consumer/cn/hdc-console/`）：发布证书 `gaea-shell-release`
  （2029-12-21 到期）、指定设备发布 Profile `gaea-shell-device`（2027-06-21 到期，绑 Mate 70 Pro+
  的 UDID `C65A…2369`），设备登记在「ID、证书和Profile › 设备」。Profile 到期前重出一张存成
  `release\profile-device.p7b`、再发一版即可。
- 材料：`home\mobile\signing\release\`（发布密钥库丢了就不能再更新，随 `home\mobile\` 备份）。
- 清单签名工具 `manifest-sign-tool` 1.0.0：官方「构建 Deeplink 实现下载应用」页把「验签工具」
  链到华为的 Gitee 仓库 `arkin-internal-testing/internal-testing`。`publish-mobile-shell.ps1`
  首次运行时把它下到 `home\mobile\tools\manifest-sign-tool\`，七个文件逐个钉 SHA256。读过后再用：
  22KB 主程序只做「取清单 `app` 段 → Gson 压缩序列化 → SHA256withECDSA → Base64 写进 `sign`」，
  字节码里没有联网与起进程的代码；六个依赖是与 Maven Central 对过 SHA1 的原版开源件。

**每版的走向**

1. 宿主两条**匿名**路由（`plugins\gaea-desktop\lib\index.js`，文件住 `home\mobile\shell\harmony\`）：
   `/gaea-mobile/harmony/manifest.json5`（发布清单）与 `/gaea-mobile/harmony/entry-<versionCode>.hap`
   （答 HEAD 给大小、答 Range 回 206——官方的服务器要求）。匿名是因为应用市场的安装器不带
   cookie；包装着绑了 UDID 的 Profile，公开可下不等于可装。包名带版本号：各版本 URL 不同，
   安装器或网关按 URL 缓存也不会拿旧包去对新清单（那是错误码 10020）。
2. **域名只能是隧道** `wubitianxuan.nat100.top`：清单的 `deployDomain` 不许带端口，且要与图标、
   包、清单自身三者同域——直连入口在 8443 上，当不了它。所以手机在家走局域网时，更新包也是
   经隧道下的（约 268KB/s，9.7MB 约 40 秒）；清单与包在三个基底上同源。
3. 清单里的包名 / `versionCode` / `minAPIVersion` 都要与包内 `module.json` 一致（错误码 10024），
   脚本一律从签好的 HAP 里读回来写：`minAPIVersion 50000012` ↔ `5.0.0(12)`、
   `targetAPIVersion 260001026` ↔ `26.0.1`（API 20 起版本串是新式点分）。
4. 壳：`GaeaUpdater.ets` 在当前基底上查 `/gaea-mobile/shell-version.json`，`versionCode` 比已装
   的高且带 `manifest` 地址就挂更新卡（`Index.ets`：首载完 3 秒查一次，回前台按 30 分钟节流
   重查，「稍后」只管本次运行）。点「更新」=
   `UIAbilityContext.openLink('store://enterprise/manifest?url=' + encodeURIComponent(清单地址))`。
   没有能接这个链接的应用市场时卡留着，再点还能试。

**首次装到手机 / 从调试版换过来（只有这一次要线）**

卸载调试版（`hdc uninstall com.gaea.shell`——数据与配对清掉）→ 拉起安装器（与壳内 `openLink`
同一个隐式 Want）：

```
hdc shell aa start -A ohos.want.action.viewData -U "store://enterprise/manifest?url=https%3A%2F%2Fwubitianxuan.nat100.top%2Fgaea-mobile%2Fharmony%2Fmanifest.json5"
```

（或在华为浏览器里点一个 `window.open(该链接)` 的页面——只认华为浏览器、只认点击触发。）
系统弹「“wubitianxuan.nat100.top”想要安装“Gaea”」→「安装」→ 桌面「正在下载」→ 装好。
之后打开要**重新配对**（每个基底各一次：局域网 / 直连 / 隧道的 cookie 各管各的）。

**限制（官方 FAQ）**

- **版本自设备首次安装起 90 天失效**（过期后应用打不开；重发一版即可）。1.5.1 装于
  2026-12-21 → **2027-03-21 前要再发一版**（没改代码也得递增版本号重出）。
- 设备要开着**开发者模式**（没开应用起不来）；登记设备上限 100 台；仅分发中国大陆；
  只支持 HAP 与应用内 HSP。

**排障**：壳日志里找 `shell update …` 行（见「真机工具箱」）；应用市场的提示对错误码——
10002 清单取不到（先 `curl https://wubitianxuan.nat100.top/gaea-mobile/harmony/manifest.json5`，
再 `publish-mobile-shell.ps1 -Verify`）、10000 DeepLink 的域名与 `deployDomain` 不一致、
10019 清单签名与包的签名密钥不一致、10020 包哈希不符（多半是下载不完整，重试）、
10021 证书不对或设备不在 Profile 里、10024 清单与包内信息不一致。全表在官方
「指定设备发布 › 错误码」页。

**「应用已过期」弹窗（2026-12-22 个案，对照实验钉死的机制与恢复法）**：启动被系统弹窗拦下
——「此指定设备发布应用已过有效期，无法继续使用，是否卸载？」（弹窗宿主 `com.ohos.sceneboard`）。
当日事实：装的 1.6.0 是 12-22 00:15 经 `hdc install -r` 盖在市场记录上的（installSource 仍是
appgallery），本地发布证书（2029-12-21）、Profile（2027-06-21）、手机时钟全部有效——判决与
本地材料无关；而 natapp / caddy 进程 12-22 14:01 才起来，00:15 装机后到 14:00 之间**隧道不在
线**，21:35 一开应用就中弹。判决骑在**市场安装记录**上（对照实验：卸载 → `hdc install` 全新
侧载同一签名包，installSource 变 `unknown`，立即复活；更新检查、冷启动、开机片全绿，且无需
重新配对）。机制口径：指定设备发布的市场安装记录会被应用市场（EnterpriseApp）周期复验，清单
钉在隧道域名上，隧道长时间够不着清单记录就可能被判「已过有效期」；官方的 90 天安装期是另一
条独立的线（2027-03-21 前照旧要再发一版）。**恢复法 = 卸载 + 全新侧载**（`hdc uninstall
com.gaea.shell` → `hdc install home\mobile\shell\harmony\entry-<code>.hap`），不要走 DeepLink
重装——侧载记录没有市场血统，对隧道断档免疫（是否终身免疫未证，若复现同法再恢复）；侧载后
当前基底的配对自动续上，直连 / 隧道基底要各重配一次。**预防**：整条推送更新线硬依赖隧道域名
可达（`deployDomain` 不许带端口、直连 8443 当不了它），开发机长停机后再开机，先核
`curl https://wubitianxuan.nat100.top/gaea-mobile/harmony/manifest.json5` 通不通；出新版后尽快
把手机装上新版，别让「已装版本 ≠ 清单版本」过夜。

**没走的两条（备查）**：AGC 邀请测试——每版上传 `.app`（`build-mobile-shell.ps1 -Release`）过机审
（约 0.5–2 小时），要应用介绍 / 图标 / 隐私声明一整套表单，测试用户在应用市场「尝鲜」里装；
正式上架——免 90 天限制但要备案。两者同样要发布证书；`@kit.AppGalleryKit` 的
`updateManager.checkAppUpdate` 官方写明不支持测试版，只对上架应用有效。

官方文档：「上架分发与运营 › 上架 › 指定设备发布（原内部测试）」七页——
[业务介绍](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-overview-0000002253054942)、
[测试流程](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-guide-0000002295325149)、
[准备打包所需配置文件](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-prepare-0000002262046566)、
[编译打包应用](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-build-app-0000002295372093)、
[构建 Deeplink 实现下载应用](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-release-app-0000002260691994)、
[错误码](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-errorcode-0000002295325157)、
[FAQ](https://developer.huawei.com/consumer/cn/doc/doccenter-submission/agc-help-internal-test-faq-0000002295372101)；
[申请指定设备发布 Profile](https://developer.huawei.com/consumer/cn/doc/doccenter-getting-started/agc-help-internaltest-profile-0000002283260129)。
邀请测试侧：[邀请测试创建与使用](https://developer.huawei.com/consumer/cn/doc/doccenter-dev-faq/appgallery-kit-faq-0001)、
[应用测试及上架发布全流程](https://developer.huawei.com/consumer/cn/doc/doccenter-dev-faq/appgallery-kit-faq-0024)、
[隐私协议弹窗与托管](https://developer.huawei.com/consumer/cn/doc/doccenter-dev-faq/appgallery-kit-faq-0027)、
[应用内版本更新 FAQ](https://developer.huawei.com/consumer/cn/doc/harmonyos-faqs/appgallery-kit-faq-0006)。

## 安卓壳（2026-12-21 做完当晚暂停；2026-12-22 用户令重启，功能补齐已随 1.5.2 落地）

**经过**：用户令「安卓版好还是鸿蒙版好，二选一，现阶段不要都去搞」→ 定安卓——华为手机上卓易通收
自建 APK，装得上也跑得起来（Mate 70 Pro+ 实证），而安卓壳能**自己从宿主取新版本装上**：没有 90 天
失效、不用 AGC、不连开发机。安卓壳当晚做完、真机验过；同晚用户令「安卓版到此暂停」。
**2026-12-22 用户令「开始启动手机端安卓版本，先完成功能补齐」→ 线重启**，当晚把鸿蒙壳 1.6.0 的
功能面对齐到安卓壳（1.5.0 → 1.5.2 / versionCode 1000012），模拟器（API 35，有 adb/logcat/CDP）
与真机（卓易通容器）双端验收，手机现装 1.5.2。鸿蒙壳仍是手机端发布线（指定设备发布那条路），
安卓壳是**免审核自更新**的另一条腿，两壳并存、源码分居 `tools\` 下两目录，字体 / 图标 / 开机片
共用鸿蒙壳侧的母本，构建时拷入。

安卓壳是一个 WebView 加几个小类，无 Gradle、无 AndroidX。
包名故意是 `com.gaea.shell.android`、Java 包仍是 `com.gaea.shell`——卓易通把原生的 `com.gaea.shell`
算成同名应用，包名相同时拒装（「相同包名、不同签名」，真机 2026-12-21）。

**与鸿蒙壳的对照（1.5.2 起）**：选基底同一套竞速（局域网 → 直连 → 隧道，先到者用、给更高优先级
一小段宽限：远端先回给局域网 500ms、隧道先回给直连 400ms）+ 纯蜂窝跳局域网探测；换网重探防抖
（见下）；随包宋 / 楷字体；开机片（随包 mp4 原生播，页面落定×片子播完双条件揭幕，点按跳过）；
系统条随页面主题色（theme-color 经 console 上报）；界面包本地复用（局域网存副本、外网冷开零网络
供给）；离桌提醒全链（console 桥 → dataSync 前台服务保活 → 本地通知 → 点通知回会话）；图片 / 视频
下载进图库（MediaStore，其余走系统 DownloadManager）；外链外送；「连不上」卡与重试；返回到根 =
退后台不退出。**没有**的：读书室返回键的特殊处理（Android 返回键天然吃 pushState 历史，不需要）、
宿主 UA 门预写「已播」之外的网页开机动画抑制（安卓 UA 本来就命中宿主 head 内联脚本那道门）。


### 构建与发布一版

1. 改 `tools\gaea-android-shell\AndroidManifest.xml` 的 `android:versionCode`（递增）与 `android:versionName`。
2. `powershell -File scripts\build-android-shell.ps1` → `home\mobile\shell\android\gaea-shell-<versionName>.apk`，
   并重写同目录的 `version.json`（`{versionCode, versionName, apk, sha256, size, builtAt}`，只留最近两版）。
   **发布即生效，宿主不用重启**（路由按请求读盘）。签名钥匙在 `home\mobile\signing\android\`（不入库）——
   **丢了就再也不能覆盖更新**，随 `home\mobile\` 备份。
3. 手机上的壳下次冷开就看到。`-Debug` 只出调试包到 `home\run\android-shell-build\`，**不进发布目录**
   （调试包可被 adb 接管，不该成为推给手机的更新）。

`check-mobile-entry` 第 10 条钉着这些（包名与鸿蒙不同、三基底两壳一致、宿主路由的匿名 / 配对边界、
构建脚本写 `version.json`、调试包不发布）。

### 壳 1.5.0 → 1.5.2（2026-12-22）：功能补齐七件与三个坑

**七件**（对齐鸿蒙壳 1.6.0）：

1. **离桌提醒全链**——网页侧桥（`gaea-desktop/client/mobile/shellBridge.ts`，认 UA 里的
   `GaeaShell`，安卓壳 1.4.x 起就带着所以消息早就在发）→ 壳侧 `GaeaNotify`：busy / done / ask
   三种 console 消息；有会话在跑才在退后台时拉起 `GaeaKeepService`（dataSync 前台服务，进程不
   冻结、页面照常上报）；done / ask 发本地通知（一轮 <10 秒不提醒、退后台 <3 秒不提醒、同一会话
   ask 间隔 ≥2 分钟、在场一律不发——与鸿蒙壳同四条抑制规则）；点通知经 intent extra
   `gaea.sessionId` → `window.__gaeaShell.emit({t:'open'})` 打开那个会话。POST_NOTIFICATIONS
   首载问一次（SharedPreferences 记「问过了」）。busy 计数把子代理归并到根（页面侧做的）。
2. **界面包本地复用**——`/plugins/??` 组合大包（两份 ~44MB）在局域网落定后从页面资源账本
   （`performance.getEntriesByType('resource')`）取路径 + 解码字节数，带 cookie 下载存
   `files/gaea-assets/`（键 = 路径+查询串的 FNV-1a 双向 16 位十六进制，`Math.imul` 同余语义；
   index.json 原子写）；外网两基底上同一请求由拦截器从副本流式直供（带绕缓存头的请求放行并丢
   副本）。同步触发两处：落定后 2.5 秒 + **桥首次报 busy 时**（配对页变应用不换文档、没有第二次
   落定，1.5.2 补的）。`GaeaShell:assets:list|clear` console 指令照搬（工具箱经 CDP 用）。
3. **开机片**——随包 `assets/boot-film.mp4`（构建脚本从 `tools\gaea-mobile-shell\boot\` 母本拷入，
   附 rev 清单）；首跑拷到 cacheDir 再播（见坑 1）；CoverVideoView 按 MediaMetadataRetriever 读的
   片宽高做 cover 缩放（父裁边）；播完 × 页面落定双条件揭幕（600ms 淡出），点按即揭，播不出来
   不扣页面。
4. **系统条随页面主题色**——文档开始注入 theme-color 上报脚本（与鸿蒙壳同一段，防双挂加了
   window 哨兵），`#rrggbb|d/l` 经 console 回壳 → `setStatusBarColor/setNavigationBarColor` +
   明暗图标 flag + 窗口底色 / WebView 底色同色（夜墨阅读不露白边）。开机片盖着时先记账、揭幕再上
   （鸿蒙壳同款规矩）。
5. **图库下载**——DownloadListener 里 image/* / video/*（mime 或扩展名）走自有下载（cookie +
   identity）→ MediaStore insert（`Pictures/Gaea`、`Movies/Gaea`，IS_PENDING 两段提交，失败删行，
   API 29+ 免权限）+ toast「已存入图库」；其余照旧系统 DownloadManager；API <29 一律 DownloadManager。
6. **纯蜂窝跳局域网探测**——`hasLanBearer`：默认网络带 Wi-Fi / 以太网承载才探 LAN（探不到按老办法
   两边都探），鸿蒙壳 3.4s→0.23s 同源。
7. **返回到根 = 退后台**——`moveTaskToBack`，进程与页面保留（鸿蒙壳同款）。

**三个坑（1.5.2 当晚钉死，都是编译期/运行期直接抛的）**：

- **MediaPlayer 的 android_asset URI 播不了**：`VideoView.setVideoURI(file:///android_asset/…)`
  prepare 即 error what=1，模拟器与卓易通容器一致。修法 = 首跑把 assets 里的 mp4 拷到 cacheDir
  （长度对上就复用）再 `setVideoPath`。
- **这台 SDK 的 android.jar 是裁过的**：`VideoView.getVideoWidth/getHeight` 不存在（javac 找不到
  符号，与 `--release` 无关）。片宽高改用 MediaMetadataRetriever 读（读不到按 9:16 兜底）。
- **WebView 方法跨线程即抛**：`web.getSettings()` 在 IO 线程调（界面包同步取 UA）直接
  RuntimeException「All WebView methods must be called on the same thread」。UA 在 configure() 时
  缓存成字段，后台线程只读字段。

**配对三条（2026-12-22 真机 + 模拟器钉的）**：

- 配对申请的 TTL 是 **5 分钟**（`expiresInMs`），配对页会自动提交申请（按钮从「申请配对」变
  「重新申请」）。
- **批准最可靠的路 = 桌面端设置 → 远程连接的批准按钮**。`remoteConnection/pairingRequests` +
  `remoteConnection/decidePairing {id, decision:'allow'}`（owner cookie，令牌链 `web-url.txt` 换的）
  在模拟器上通（申请 15 秒内批掉）；手机上发起的申请在列表里**时常查不到**（成因未深挖）——别依赖
  RPC 批手机。
- 每个基底是独立源、各配各的（LAN / 直连 / 隧道三份 cookie）。装新壳/清数据后，手机在家 Wi-Fi
  冷开会落到 LAN 配对页；蜂窝冷开落到直连配对页。

**容器安装器的脾气**：「智能查验应用依赖环境…」要联网查华为，失败报「无法安装 · 联网检测失败」
——点「重试」就过（2026-12-22 实测）；「安装成功」页不一定自动拉起，点「打开」或回桌面点图标。
安装三步（包 → 继续安装 → 打开）都能用 `uitest dumpLayout` 读到 `android.widget.Button` 节点后
`mobile-shell-phone.ps1 click` 驱动；**截图是缩放图（~928 宽），点击坐标必须是物理像素
（1316×2832），按 1.418 换算**。

### 应用内更新怎么走

宿主侧（`plugins\gaea-desktop\lib\index.js` 的 `registerShellRoutes`）出两条路由：

- `GET /gaea-mobile/shell-android.json`——**匿名**，只有版本号；
- `GET /gaea-mobile/android/<name>.apk`——**要配对 cookie**（默认鉴权）。只出 `home\mobile\shell\android`
  顶层的 `*.apk`，条目名只许 `[A-Za-z0-9._-]+\.apk`。prefix 路由的 `path` **不能带结尾斜杠**
  （上游 `startsWith(prefix + '/')`，带了斜杠永远匹配不上——2026-12-21 踩过，重启两次才钉死）。

壳侧（`GaeaUpdate.java` + `UpdateFileProvider.java` + `MainActivity`）：

1. 页面载入后查一次版本文件；回前台再查（30 分钟节流；输入法弹着不弹）。有更新 = 顶部一条
   「Gaea 壳有新版本 x · 点此更新」+「稍后」。「稍后」只管本次运行，下次冷开再提醒。
2. 点更新 → 用 WebView 在当前基底的 cookie 下载 → 比对发布的大小与 SHA-256（不符就删、显示
   「下载失败：… · 点此重试」，不出安装器）→ 交系统安装器（经只读的 `UpdateFileProvider`）。
3. 首次会先跳系统的「允许来自此来源」页；授权后回到壳**自动接着装**，已校验的包不重复下载。
   授权更新后仍在。安装器问「要更新此应用吗」→ 点「更新」（安卓没有第三方应用的静默安装）→
   装完系统停在「App installed · Open」，点 Open 回到 Gaea：**配对与数据都保住**。

**验证记录**：模拟器（API 35）2026-12-21 全流程 + 负向（校验不符拒装）+ 覆盖安装保配对；真机
Mate 70 Pro+ 卓易通容器里 1.4.2 → 1.4.3 应用内更新**用户手测通过**（宿主不记访问日志，以手测为准）。
已发布 1.4.4（versionCode 1000009）。

### 第一次装到手机（只有这一次要线）

手机上原有的 1.4.1 没有更新代码，要手动装一版带更新的，之后全走应用内更新：

```
hdc file send C:\AI\Gaea\home\mobile\shell\android\<包>.apk /storage/media/100/local/files/Docs/<包>.apk
hdc shell aa start -a MainAbility -b com.huawei.hmos.filemanager      # 文件管理 › 我的手机，点包 › 继续安装
```

（Git Bash 下 `hdc file send` 的源路径必须是 Windows 绝对路径，设备路径前加 `MSYS_NO_PATHCONV=1`。）

### 真机上测卓易通里的安卓壳

容器里没有 adb：只有截图 + `uitest dumpLayout`（能看见 `android.widget.*` 节点）。桌面图标带「卓」
角标的那个 Gaea 是安卓壳（另一个是鸿蒙壳）。要冷开就 `aa force-stop com.droi.tong` 再点图标。容器里的
logcat 没取到过（没验 hilog 里有没有）。模拟器上有 adb：`adb logcat -s GaeaShell` 出每次探测的结果
（状态码或异常 + 耗时）与更新检查（`update check: published N, installed M`）；调试包才有 WebView
DevTools（`adb forward tcp:9224 localabstract:webview_devtools_remote_<pid>`，配 `scripts\mobile-shell-cdp.mjs`
加 `CDP_PORT`；登录用 `raw Page.navigate` 打开启动令牌链接——别用 `nav`，它会把带令牌的地址回显）。

### 换网防抖（2026-12-21 模拟器钉出来的）

Android 的 `registerDefaultNetworkCallback` **一注册就立刻回调一次当前网络**，壳原先把它当换网、
在页面加载时再探一轮：此时局域网被首屏 12MB 挤到超时（2.5 秒）、隧道却答了 → 7 秒后从局域网跳到
隧道（另一个源、没配对 → 401）。现在：注册时那次不算换网；重探后**往低优先级落**（局域网 → 隧道）
必须先用 5 秒再确认当前基底真不通（`onLost` 除外——网络都没了没什么可确认的）；往上回（回家连上
Wi-Fi）立刻切；叠在一起的几轮只认最后一轮。另：选基底原先等三个探测都结束（局域网 20 毫秒就答了，
页面却等到 2.5 秒才载，家里 Wi-Fi 没 IPv6 时每次冷开都白等）——换成鸿蒙壳那套竞速后冷开即载。
鸿蒙壳 `GaeaNet.ets` / `Index.ets` 的热切没有「往下落先确认」这一条，也没动——这两条可以照搬过去。

### 别用 `printf … | nc` 探宿主

发完请求 stdin 到 EOF，toybox `nc` 会把自己的写端关掉（半关闭）；Node 的 HTTP 服务端在客户端 FIN
到达、而应答还没写出时会直接销毁连接——于是「同步应答的路由有回音、`await` 之后才应答的路由
没回音」。当晚差点据此判成宿主故障。要测就用真实客户端（壳自己的栈、curl）。

### 没做的：回来整页重载

DSH Go 的 WebView 在后台超 60 秒回来会整页重载（它是 SSH 转发端口会变的场景）。这里实测后台
75 秒回来页面是活的（点板块照常加载实时数据，上游客户端自己重连），盲目重载只会丢页面里的状态——不做。

## 改地址

三个基底都是编译期常量，在 `entry\src\main\ets\common\GaeaNet.ets` 的 `ShellConfig`
（`lanBaseUrl` / `wanBaseUrl`＝直连 / `tunnelBaseUrl`＝隧道 / `probeTimeoutMs` /
`lanGraceMs` / `directGraceMs`），改完重出包。开机片抑制脚本、随包字体拦截、界面包接管
读的是同一份（`isKnownBase` / `origins`），所以地址只此一处。两条公网基底必须是
`https://`——`check-mobile-entry` 守着：明文会把启动令牌和签名 cookie 裸露出去，非安全
上下文下麦克风也不可用。

**改了网段要两头一起改。** 2026-12-20 路由器改 AP、开发机从 `192.168.2.24` 变成
`192.168.100.24`，壳里的常量和端口转发行却还是旧地址——手机在家里连 Wi-Fi 也掉到隧道
去了，而且哪里都不报错，直到 12-21 才查出来。现在 `scripts\setup-mobile-lan.ps1 -Check`
会把「监听地址已不在任何物理网卡上」的转发行标成 STALE，并把壳里的局域网地址和本机网卡
对一遍；修法 = 管理员重跑 `setup-mobile-lan.ps1`（建新行、清死行）+ 重启宿主（信任清单）
+ 重出包装机。**行还在、`-Check` 末尾 `probe 192.168.100.24 → no-conn` 也是病**：iphlpsvc
空闲停机把 portproxy 监听带走了（2026-12-22 实测——手机安卓壳与模拟器同晚双双「LAN 探不到」
落到隧道/直连，`netstat` 里只剩 127.0.0.1:3094 在听）；管理员重跑本脚本重建行即恢复，宿主与
防火墙都不用动。

**第二次改址（2026-12-27）：开发机变成 `192.168.2.71`**（路由器恢复路由模式，网关 `192.168.2.1`；
地址是 DHCP 分配的，路由器上不做静态绑定就还会变）。完整一套四步，顺序别乱：① 两个壳的
常量一起改——`GaeaNet.ets` 的 `lanBaseUrl` 与安卓壳 `GaeaNet.java` 的 `LAN`，`check-mobile-entry`
钉着两壳逐字一致；② 管理员跑 `setup-mobile-lan.ps1`（建新行、清死行）；③ 宿主重启（信任清单
每次启动现算）——`-Check` 的局域网探活回 403 就是还没带着新地址启动，回 401 说明上一次重启
已经在地址变了之后、这步可省（本次就是：13:24 的重启已把 `192.168.2.71` 算了进去）；④ 升版发壳
（鸿蒙 `publish-mobile-shell.ps1`、安卓 `build-android-shell.ps1`）。**③ 必须在 ④ 之前**：壳的
探测把任何 HTTP 应答都算「宿主活着」，新壳先落地而宿主还没认新地址时，在家探到的是 403，
会被当成通的、卡在 403 页上。发包后核两样再算完：`unzip -p <hap> ets/modules.abc | grep -a -c
'<新地址>'`（包里编进去的确实是新地址）与宿主路由吐的版本号。新地址是新的源，手机上要重新
配对一次。本次出的是鸿蒙 1.6.1 / 1000010 与安卓 1.5.3 / 1000013。**根治是在路由器上给开发机
网卡做 DHCP 静态绑定**（以太网 `00-E0-4C-22-38-60`）——否则每变一次就是这四步加手机更新、
重新配对。

## 壳 1.4.0 → 1.4.1（2026-12-21）：IPv6 直连，隧道降为兜底

**直连地址是 `https://wudesk.dns.army:8443`**——带端口，因为这条线路的上游封了入站的
80 / 443（光猫或运营商，见「证书」一节）；证书走 DNS 验证签。1.4.0 是按 443 出的包（从没
装过机），1.4.1 才是带 8443 的。

用户令：手机端不再走 natapp 隧道，改走 wuDesk 那条路。wuDesk 的「服务器」（hbbs /
hbbr）只说 RustDesk 自己的协议，不给 HTTP 转发；能复用的是为它开的**公网 IPv6 +
`wudesk.dns.army`**（dynv6 动态域名；Gaea 依赖它哪几样见下一段，排障见文末。光猫与路由器
怎么改的属于 wuDesk 那条线的经过，记在 `C:\AI\wuDesk\docs\REMOTE-ACCESS.md`——**不在本
仓库**，那边的树重置后可能消失，所以这里只留速查、不依赖它）。家里的公网 IPv4
走不通（光猫 WAN 是运营商内网），所以直连只有 IPv6 这一条：**所在网络得有 IPv6**——手机
蜂窝基本都有，外面的 Wi-Fi 很多没有，所以隧道留着当兜底。

**2026-12-27 起开发机的 IPv6 关了**（用户关的，路由恢复之后）：本机没有全球 IPv6 地址，直连
入口不通，出门只剩隧道。壳里的直连基底没动——IPv6 回来就自动接上，不通时只让远端冷开多等
一个 400 毫秒的直连宽限。**去留口径（同日定）**：留着——在家零影响（局域网几十毫秒先回音
即定），出门冷开 / 换网最多多等 0.4 秒（AAAA 仍挂旧地址，`directGraceMs`＝400）；IPv6 长期关
才去掉，手机更新之前发新版则只更新一次。**去掉不是删一行常量**：两壳的基底表与候选表、
`check-mobile-entry` 第 6 / 7 / 8 / 10 / 11 条钉、宿主侧 `direct` 段 / `setup-mobile-direct.ps1` /
`setup-mobile-cert.ps1` / 启动器的 caddy 保活段要一起动（清单在 `.gaea/todos.md`「直连基底
去留」行）。零发版的减法：清掉域名的 AAAA 记录，探测在 DNS 阶段就失败、连宽限都不等
（那是 wuDesk 的 DDNS 在管）。**连带的一件事**：`setup-mobile-cert.ps1 -Cron` 把 acme.sh 的 curl
钉在 IPv6 直连上（DNS-01 要写 dynv6），IPv6 关着期间续不了期——续期窗口 2027-02-19 起、
证书 2027-03-21 到期，到时候还关着就在重开 IPv6 后手动跑一次 `-Cron`（或 `-Renew`）。

**Gaea 依赖这条路线的哪几样**（速查）：光猫（华为 HS8145V5）开 IPv6——地址 SLAAC、前缀
DHCPv6-PD，**光猫重拨后前缀会变**；路由器改桥接 / AP，全屋一个网段（当时开发机的局域网
地址是 `192.168.100.24`；**2026-12-27 路由器恢复路由模式后是 `192.168.2.71`、网关 `192.168.2.1`**，
见「改地址」）。开发机的公网 IPv6 有两个：**稳定地址**（尾段 `…:7159`，域名
指的就是它）和一个随机后缀的临时地址（出站默认走它，别拿它配东西）。域名的 AAAA 由
计划任务 `wuDesk DDNS` 每 5 分钟对一遍（脚本 `C:\AI\wuDesk\tools\ddns.ps1`，日志
`C:\dev\rustdesk-server\data\ddns.log`；令牌只在该目录的 `ddns.txt`，不抄进任何文档）。
域名信任、Caddy、防火墙这三件在 Gaea 这边，见下面「入口怎么搭」。另：这台开发机上
Heysocks 的 TUN 劫持了全部 DNS（查不到 AAAA），要看真实解析只问网关 `192.168.2.1`
（2026-12-27 实测答真实 AAAA；路由器改 AP 那阵是问光猫 `192.168.100.1`，仅 UDP）或走 DoH。

**为什么是 HTTPS 直连而不是明文。** 原隧道是 `https://`（natapp 固定域名 HTTPS 隧道，
证书也是 Let's Encrypt 签的，所以手机 ArkWeb 信任这家 CA 已有实证）。明文版一件新东西都
不用装，但不划算：启动令牌和 30 天签名 cookie 明文上公网（宿主带 shell 工具）；非安全
上下文下麦克风不可用，手机端语音输入直接废；稳定地址随前缀变，端口转发行还得跟着维护。

**入口怎么搭**（宿主监听与桌面入口都不动）：

1. **Caddy 2.11.9**，放 `home\mobile\caddy\caddy.exe`（不入库；官方 release 的
   `caddy_2.11.9_windows_amd64.zip`，`caddy_2.11.9_checksums.txt` 里是 **SHA512**——
   拿 SHA256 去比会对不上，下到的包是
   `98753d5d4265…09b06871`）。站点 `https://wudesk.dns.army:8443` → `reverse_proxy
   127.0.0.1:3094`：响应流式透传、WebSocket 透传，Host 头原样交给宿主（宿主的信任清单对
   「不带端口的域名」按任意端口匹配——上游源码 `api-request-trust.ts`——所以 443 换成 8443
   **不用重启宿主**）；HTTP/3 关掉（防火墙只开 TCP，开了只会让客户端白试一次）。
   **证书不由 Caddy 自己签**：`direct` 段点名了证书文件，Caddy 只读文件（下一件）。
2. **`home\mobile\channel.json` 加 `direct` 段**（`domain` / `publicPort` / `bin` /
   `config`，后来证书脚本又写入 `cert` / `key`），与 natapp 那几项同住一个文件。
   `scripts\setup-mobile-direct.ps1`（管理员，幂等）按它**生成** `Caddyfile` 并建入站规则
   「Gaea V5 mobile direct (TCP 8443)」（专用网络、任意来源——从外面只有公网 IPv6 进得来；
   换端口时旧端口的规则一并清掉），运行中的 caddy 就地 reload、不重启；`-Check` 是只读
   报告（Caddy、Caddyfile 是否与生成器一致、防火墙与旧规则残留、端口监听、本机 IPv6、
   域名解析、证书文件与线上证书、探活），`-CaddyfileOnly` 只重生成并 reload（不动防火墙、
   不提权，证书脚本用的是它），`-Remove` 撤规则。不要手改 Caddyfile：重跑脚本就会覆盖。
3. **证书：DNS 验证**（`scripts\setup-mobile-cert.ps1`，不提权）。Caddy 自己的 ACME 在这条
   线路上走不通——Let's Encrypt 的两种验证只连 80 / 443，而这两个口在上游被封
   （2026-12-21 抓包：同一窗口里 21116 到了 130 个包、443 一个没到，本机防火墙规则、
   监听、Caddy 都核过是好的）；Caddy 标准版又没有任何 DNS 模块。所以用 **acme.sh** 走
   DNS-01：它的 dynv6 提供商是现成件，用的就是 wuDesk DDNS 任务那枚 HTTP 令牌
   （`C:\dev\rustdesk-server\data\ddns.txt`，脚本只读不抄；acme.sh 自己会把令牌存进
   `home\mobile\acme\account.conf`——不入库，同等敏感）。主脚本与提供商两个文件都钉在
   3.1.8、校 SHA256（`b605e8d6…`、`6dbf8e68…`），一起放在 `home\mobile\acme\`（不入库），
   由 Git Bash 跑。签出来的证书（Let's Encrypt 正式环境，EC P-384，90 天）复制到
   `home\mobile\acme\wudesk.dns.army.fullchain.cer` / `.key`，续期后 acme.sh 自己
   `caddy reload`；每日 09:37 的计划任务「Gaea V5 mobile certificate (acme.sh)」跑
   `setup-mobile-cert.ps1 -Cron`（只在登录状态下跑，不要 Windows 密码）。`-Check` 看证书、
   任务、日志并带上入口检查，`-Renew` 立刻续。
4. **`scripts\start-v5-app.ps1`**：`direct` 段的域名（带端口）进 `DSH_WEB_TRUSTED_HOSTS`
   （和局域网地址、natapp 域名是同一份清单），并保活一个 caddy。XDG 目录只在拉起那一刻
   设置、随即还原，宿主子进程看不到。没开 `direct` 或没有 `direct` 段 = 什么都不发生。

**壳怎么选**（`GaeaNet.ets`）：三个基底同时起探，按优先级 局域网 → 直连 → 隧道 取
「已回音且通」的第一个；低优先级先回音时只给高优先级一小段宽限（远端先回、局域网
500ms，隧道先回、直连 400ms）。纯蜂窝下不探局域网。日志行从 `base -> wan …` 变成
`base -> direct …` / `base -> tunnel …` / `base -> lan …`，前面另有一行
`base race won by <谁>`。直连那一行应打出 `base -> direct https://wudesk.dns.army:8443`。

**首次要配对**：`wudesk.dns.army` 是另一个源，手机第一次打开要输一次启动令牌
（`home\run\web-url.txt`），之后 30 天签名 cookie 与隧道那份各算各的。

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 局域网入口重建 | ✓ | `setup-mobile-lan.ps1 -Check`：只剩 `192.168.100.24:3094` 一行，探活 401（重启前 403）；`192.168.2.24` 死行已清 |
| 2 | 信任清单 | ✓ | 启动器输出 `mobile trusted hosts: 192.168.100.24` 与 `direct channel: https://wudesk.dns.army (trusted host added)`；桌面首字节 57ms、图标 200 |
| 3 | 守门 | ✓ | `check-mobile-entry` 加三条钉子（直连通道的开口边界与配置位置、公网两条基底必须 https 且直连带显式端口、证书脚本钉版本与校验和 / 只向 LE 正式环境申请 / 令牌不进脚本） |
| 4 | 出包 | ✓ 未装机 | 壳 1.4.1 / versionCode 1000006 已签名（包里核到 `wudesk.dns.army:8443`）；`version.json` 已发布。1.4.0 是按 443 出的，作废 |
| 5 | 证书签发 | ✓ | **Caddy 自己的 ACME 签不出来**：LE 原话 `Unable to contact "wudesk.dns.army" at "240e:…", no IPv4 addresses to try as fallback`，14:01–17:33 试了十几轮全败，中途撞了 LE 的失败限额、Caddy 自己退到了测试环境（staging，签出来也不受信）。改走 DNS-01：17:36 acme.sh 写 TXT → 17:37 `Success` → `Cert success`；签发者 `CN=YE2, O=Let's Encrypt`，2027-03-21 到期，ARI 建议下次续期 2027-02-19 |
| 6 | 外网可达 | ✓（8443） | 443 被封在上游：ping.pe 打 443 是 94 节点全败、同一地址的 21116 是 94 节点全通；抓包同一窗口 21116 到 130 包、443 零包，本机防火墙规则（专用网络、TCP 443、放行、无拦截规则盖着）、监听 `:::443`、网卡专用网络都核过。换 8443：ping.pe 94 节点 93–94 通；公网 HTTPS GET `https://wudesk.dns.army:8443/` 返回 401（过栅栏、待配对）。下午「出站通、入站全断」那次是光猫的邻居表项坏了（见排障），与这次是两回事 |
| 7 | 蜂窝冷开走直连 | 待（手机不在） | 应打出 `base -> direct https://wudesk.dns.army:8443` |
| 8 | 没有 IPv6 时落回隧道 | 待（手机不在） | 无 IPv6 网络下冷开应打出 `base -> tunnel …` |
| 9 | 首次配对、流式、上传、语音输入 | 待（手机不在） | 配对一次后逐项手测 |

经过：15:19 用户令搁置（「IPV6 不稳定，暂时放一边」）；17:00 用户报「IPv6 现在通了」后
重开——入站确实好了（稳定地址出站 0.11 秒收回包），但 443 仍不通，于是查到上游封口，
换端口、改 DNS 验证，17:40 通了。**手机上仍是 1.3.0**，1.4.1 待装机。

### 出门带 Windows / Mac 笔记本时：ToDesk 端口映射

用户点出「ToDesk 有端口映射」（我先只看了官网首页的功能列表，答了「没有」，错）。官方
公告（`todesk.com/news/805.html`）与帮助中心 5.47 的口径：**主控端本机**开一个本地端口，
经 ToDesk 的加密隧道转到被控端那边的目标地址:端口（同 SSH 的 `-L`）。前提：两端登录同一
账号、都 ≥ v5.0.0.0、被控端在线，**仅支持 Mac 和 Windows 设备**（帮助中心原话，Linux
「敬请期待」）；手机端的功能清单里没有它。

- **笔记本上**：ToDesk → 设备列表 → 开发机 → 右侧「端口映射」→ 添加映射（本地端口
  `13094`、目标地址 `127.0.0.1`、目标端口 `3094`）→ 开启，状态「已连接」后浏览器开
  `http://127.0.0.1:13094`，首次输一次启动令牌。得到的是原生桌面界面，不经过 natapp、
  不依赖 IPv6，**Gaea 侧零改动**：宿主的请求栅栏按主机名判回环——在本机直接以
  `Host: 127.0.0.1:13094` 请求宿主实测 401（放行、待鉴权），不用加信任清单；回环是安全
  上下文，麦克风可用；明文只存在于两端各自的回环口上，中间由 ToDesk 隧道加密。
  **2026-12-21 用户在第二台电脑上实测可用**（宿主不记请求日志、ToDesk 的日志是 xlog，
  核不到痕迹，以手测为准）：用户评价画面非常清晰、速度很好——**这是出门时最好的一条
  路**，不经过 natapp、不依赖 IPv6。
- **手机上**：用不上。手机当不了主控端，2026-12-21 用户在手机 App 里核过，没有这个
  入口。手机壳的路仍是 局域网 / 隧道 / IPv6 直连。
- **只映射 TCP**（用户在客户端看到的说明）：Gaea 用到的 HTTP 与 WebSocket 都在 TCP 上，
  不受影响；HTTP/3（QUIC，走 UDP）本来就没开。仍未知：非会员能不能用、映射条数上限
  ——官方公告与帮助文档都没写。

## 壳 1.6.0（2026-12-22）：蒸馏 dsh-mobile-plugin / dsh-go 之后的第一批

来源是用户令「先调研参考 dsh-mobile-plugin、dsh-go 等软件，蒸馏优点」。调研结论、取舍与
下一批候选都在 `docs/gaea-mobile-distill-2026-12-21.md`，这里只记做成了什么、怎么验的。
版本 1.6.0 / versionCode 1000009，手机上现装的就是它（`hdc install -r` 装的），宿主发布
路由上的也是它。五件事：**手机行为生效、离桌提醒、下载有着落、外链外送、连不上有重试**。

### 迭代环：发布签名的包可以直接 `hdc install -r`

指定设备发布的包与手机上现装的签名相同，`hdc install -r` 就地覆盖，**配对、授权、本地
界面包都保留**，不必走应用市场。改一次壳代码的验证环因此是一分钟：

```
powershell -File scripts\publish-mobile-shell.ps1      # 出包 + 签名 + 写清单（versionCode 不动）
hdc -s 127.0.0.1:8900 install -r home\mobile\shell\harmony\entry-<versionCode>.hap
powershell -File scripts\mobile-shell-phone.ps1 -Server 127.0.0.1:8900 coldstart
```

迭代期间不升 versionCode 也行：壳的更新检测拿自己的 versionCode 对路由上的 `version.json`，
相同就是 `shell update check: up to date`；正式发一版给别人 / 留档时再升。调试包
（`build-mobile-shell.ps1 -Install`）签名不同，**盖不住发布版**——现装的是发布版，要用
调试口（DevTools / `eval` / `cdp`）就先卸再装调试包。发布包没有调试口，验证靠 `log`
+ `shot` + `uitest click`；**`uitest uiInput inputText` 打不进 WebView**，发布包上没法
自动打字，发消息用首页快捷块（它把提示词填进输入框，再点发送键）。

### UA：让上游的手机行为在鸿蒙上生效

上游 `isMobileDevice()`（`dsh-client-ui-primitives` 的 `focus.ts`）是写死的
`/Android|iPhone|iPad|iPod/i`，不认 OpenHarmony——它管着一整套手机行为：输入条不自动
聚焦、发送后收键盘、模型选择器的手机档、展开钮……鸿蒙上此前全没开（基线：一进会话
板块键盘就弹出来，答完正文被挤在输入条上面那一条里）。壳的 UA 后缀从 `GaeaShell/1.0`
改成 **`GaeaShell/1.0 Android`**（默认 UA 原样保留），上游整套行为即生效。宿主的手机门
（`/Android|iPhone|iPad|iPod|Mobile|OpenHarmony|HuaweiBrowser/i`）与文学板块认的
`GaeaShell` 标记都照旧匹配。这条缺口值得报上游；上游认了 HarmonyOS 之后，补的 `Android`
可以撤。

### 离桌提醒：退后台之后「答完了 / 在等你确认」发系统通知

**平台事实（对照实验钉的）**：壳一退后台，页面 JS **立即冻结**——不挂系统长时任务时
后台 62 秒里只有 1 拍心跳，还是回前台那一瞬补的；挂上 `DATA_TRANSFER` 长时任务后 30 拍
无空洞，页面照常运行、console 照常回传。所以整套提醒是围着「有没有会话在跑」转的：

- **网页侧的桥**（`plugins/gaea-desktop/client/mobile/shellBridge.ts`，约 150 行，UA 带
  `GaeaShell` 才装）：只读上游现成的两个客户端服务——`sessions.list`（每行带 `running`，
  子代理在跑算根会话在跑，防「假完成」）与 `uiSession.pendingInteractions`。在跑数变化、
  一轮答完、开始等确认，经 `console.info('GaeaShell:b:' + JSON)` 报给壳（与主题色上报
  同一条路）。没有任何自建的宿主接口。
- **壳侧**（`common/GaeaNotify.ets`）：页面报在跑数 > 0 时退后台才挂长时任务，在跑数归零
  1.5 秒后摘、回前台即摘——没任务时照常冻结，不占系统资源。答完 / 等确认的事件到了发一条
  本地通知，WantAgent 带 `sessionId` → `EntryAbility.onNewWant` → `AppStorage`
  （`gaeaOpenSession` / `gaeaOpenTick`）→ 页面就绪时 `window.__gaeaShell.emit({t:'open',
  sessionId})` → 桥调上游 `uiWorkspace.openSession`。冷开时带来的请求等页面就绪再交。
- **不吵**（同类手机端的通行做法）：前台一律不发；退后台不足 3 秒发生的不发；一轮不足
  10 秒的「答完」不发；同一会话的「等确认」两分钟内只报一次；通知 id 按「类型 + 会话」
  固定，同类再来的原地更新那一条。
- **授权**：本地通知要用户在系统弹窗里点一次「允许」。首次页面就绪时问一次（preferences
  `gaea_shell` 的 `notify_asked`），拒了不再纠缠、其余照常。授权状态是这台手机的既有设置，
  重装包不会重问。
- 长时任务挂上时系统通知栏常驻一条「Gaea 正在后台运行」，系统画的，摘任务即消失。

要动的三处声明（缺一处都不成）：`module.json5` 的 ability 上 `backgroundModes:
["dataTransfer"]`——不声明 `startBackgroundRunning` 报 **`9800005 bgMode is invalid`**；
权限 `ohos.permission.KEEP_BACKGROUND_RUNNING`；`startBackgroundRunning` 的 WantAgent。
长时任务被系统「低速传输」判定提前收走的阈值没量过（见蒸馏记录「未核实」）：几分钟没有
流量的工具轮可能等不到提醒，届时不报、不出错。

### 下载有着落

不接的话 ArkWeb 对 `<a download>` / `Content-Disposition: attachment` 一声不响。壳接管
`web_webview.WebDownloadManager.setDownloadDelegate`（`common/GaeaDownload.ets`）：文件先落
应用缓存目录，下完弹系统面板选去向——图片 / 视频走「保存到图库」安全控件（免权限），其它
文件走系统文件保存面板。这版 SDK 的三个坑（编译器 / 真机纠的偏，注释都在源码里）：
`WebDownloadDelegate` 是「登记回调」的容器，`new` 出来往四个回调上挂，不是拿来继承的；
图库的源文件 URI 不能手工拼（`file://` + 沙箱路径缺包名那一段，系统报 `14000011`），用
`fileUri.getUriFromPath`；`fileIo.openSync` 回的是 `File` 对象，拷贝吃它的 `.fd`。

### 外链外送，不把 Gaea 页面顶掉

`multiWindowAccess(true)` + `onWindowNew`：站外地址交给系统浏览器
（`openLink`），同源的非空新窗口在当前视图里开；`onLoadIntercept` 把当前视图里的整页站外
跳转同样外送（重定向不拦）。两个坑：这版 SDK 的 `ControllerHandler` 只有
`setWebController`，不绑控制器 = 弹窗根本不建，所以没有「拒掉弹窗」可写；`onLoadIntercept`
的事件里请求在 `event.data`（`WebResourceRequest`），不是 `event.request`。
**依赖弹窗回传的网页登录（OAuth 弹窗）在壳里因此不成立**——账号登录在桌面端做。外链
逻辑已编译、同源加载回归无异常，**真机没有现成的链接触点，没点过**。

### 「连不上 Gaea」卡

主文档加载失败（三个基底都探不通时落到局域网地址，或探通了又断）不再停在开机片上干等：
盖一张浅色卡——「连不上 Gaea / 开发机可能休眠或断网了，换到能连上的网络后再试。」加错误
码与地址，一个「重试」（重探基底并重载）。攒着的「打开这个会话」请求留着，等下一载成功
再交；系统栏在失败态上浅色，与卡面一致。

**教训（第一版白屏的原因）**：`onErrorReceive` 之后 `onPageEnd` **照常触发**——ArkWeb 的
出错页也算「加载结束」。先记失败、后当成功收尾，就把失败态盖掉了。现在 `onPageBegin`
清标记、`onErrorReceive`（主文档）置标记、`onPageEnd` 带着标记收尾（`settlePage(failed)`）。

### 真机验收（2026-12-22 凌晨，壳 1.6.0 / versionCode 1000009）

Mate 70 Pro+ / HarmonyOS 7.0.0.111，发布包。证据行取自壳日志（先 `quiet` 再 `coldstart` /
`log -Tail 200`）与 `shot`。

| 项 | 结果 | 证据 |
|---|---|---|
| 进会话板块不自动弹键盘 | ✓ | 壳 1.5.1 上进「聊天」键盘即弹；1.6.0 上不弹 |
| 发送后收键盘 | ✓ | 先点输入框让键盘真实弹出（截图里键盘占下半幅）→ 点快捷块「整理会议纪要」（填进输入框）→ 点发送：键盘收起，回答在整幅屏里流（`busy sessions 2 -> 3`） |
| 退后台期间一轮答完发通知 | ✓ | `busy sessions 1 -> 2` → `continuous task started (2 running)` → `busy sessions 2 -> 1` → `notification posted: 回答完成 (…)` |
| 开始等确认发通知 | ✓ | `notification posted: 在等你确认 (…)`，通知栏点开是该会话名 |
| 点通知直达会话 | ✓ | `open request handed to the page`，屏幕落在那一轮的回答上 |
| 通知授权 | ✓ | 首次页面就绪弹系统「允许 Gaea 发送通知」，点允许后出声（此后不再问） |
| 短问答不提醒 | ✓ | `turn finished too fast to notify (… ms)` |
| 同一会话的等待不重复 | 修后未复验 | 修前 23 秒里叠了三条同名通知；修后（两分钟窗口 + 固定 id）只有冒烟，真机没再触发多步审批 |
| 下载到图库 | ✓ | 绘梦点「下载」→ `download start: … (image/png, … bytes)` → `download saved to gallery`，图库里有一张测试图 |
| 非图片下载（系统保存面板） | 未验 | 没有现成入口可点 |
| 连不上卡 + 重试 | ✓ | 飞行模式冷开：`page error -106 ERR_INTERNET_DISCONNECTED: http://192.168.100.24:3094/` → 卡；关飞行模式点「重试」→ `page evt pageshow fresh`、`page nav bar -> light`、`assets: sync done`、首页载入 |
| 失败态系统栏浅色 | ✓ | 同上那张卡，状态栏深色图标 / 导航条浅底 |
| 外链 | 未验 | 见上 |
| 冒烟与守门 | ✓ | panel smoke 21 个场景全过（新增 `shell-bridge.mjs` 12 条；`home-split.mjs` 补「不在壳里不装桥」一条）；`verify-all --checks` 全绿 |

## 真机验收（2026-12-21 深夜，壳 1.5.0 → 1.5.1：指定设备发布 = 不连线的更新）

Mate 70 Pro+ / HarmonyOS 7.0.0.111，开发者模式开着。证据行取自壳日志（`coldstart` / `log`）与
`mobile-shell-phone.ps1 targets` / `shot`。

| 项 | 结果 | 证据 |
|---|---|---|
| 壳内 DeepLink 能拉起应用市场的安装器 | ✓ | 清单还不存在时点「更新」：系统弹「无法获取应用 — 下载来源验证失败（错误码 10002）」，壳日志 `shell update: store opened for …` |
| 首次安装（先卸调试版） | ✓ | `aa start -A ohos.want.action.viewData -U …` → 「“wubitianxuan.nat100.top”想要安装“Gaea”」→「安装」→ 桌面「正在下载」→ 约 1 分钟后 `targets` 报 `versionCode=1000007 versionName=1.5.0` |
| 发布版冷开 | ✓ | 配对页（卸载清了数据）+ 首次启动的权限询问（1/2 相机、2/2 麦克风）；`base -> lan`、`shell update check: up to date (version 1000007)` |
| 更新卡 | ✓ | 发 1.5.1 后冷开：`shell update available: version 1000008 > 1000007`，页面顶部「Gaea 壳 1.5.1 可更新 · 稍后 / 更新」，卡以外区域照常可点 |
| 「稍后」 | ✓ | `shell update card dismissed (version …)`，卡消失，本次运行不再出 |
| 应用内更新 | ✓ | 点「更新」→ 系统安装确认（盖在壳上）→「安装」→ 后台下载、约 1分钟后 `targets` 报 `versionCode=1000008 versionName=1.5.1` |
| 覆盖安装保数据 | ✓ | 更新后冷开不再出权限询问；`shell update check: up to date (version 1000008)`；更新卡消失 |
| 公网路由（应用市场走的那条） | ✓ | 隧道与直连：清单 200；包 HEAD 200（`content-length` / `accept-ranges: bytes` / `attachment` / `application/hap`）；`range: bytes=0-2000` → 206 + `content-range`；整包经隧道 9,712,802 字节 / 36 秒 |
| 负向 | ✓ | 带结尾斜杠 / 子目录 / 无版本号的 `entry.hap` / `../key.p12` / `manifest.json5.bak` 一律 404；包 POST 404、清单 POST 405；Range 越界 416 |
| 守门 | ✓ | `check-mobile-entry` 第 11 条（负向探针 12 条全中）；host-smoke `feedback.test.mjs` 57 过（壳更新面 18 条）；`verify-all --checks` 8 步全绿 |

**发布包的日志比调试包少一级**：这台手机 `hilog.loggable.global = W`，调试包不受它管，发布包
的 info 行被系统丢掉——更新检测、选网、揭幕这些取证行全在 info 级。工具箱的 `quiet` 与
`coldstart` 现在会把壳标签抬到 info（`hilog -b I -T GaeaShell`，重启即失，`unquiet` 还原）。

## 真机验收（2026-12-19，Mate 70 Pro+ / HarmonyOS 7.0.0.111，壳 1.1.0）

下表是 1.1.0（随包片=宿主桌面模板的 16:9 横片、居中 Contain 播放、清单带
`splashRev`）的历史记录；1.2.0 起换成手机专属竖屏片并重做了系统栏配色，片子、
更新检测、线传几行已在下面的 1.2.1 表里重验，其余各行沿用。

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
直接回桌面而不是先回首页（前端路由的历史策略）——2026-12-20 起文学阅读室自己入了
历史、返回键三级退出（见下节），其余板块内切页仍如此；页面左上角有一截 `/>` 残字，
是运行时注入到 body 开头的一个裸文本节点（桌面端被应用根节点盖住看不见，手机布局
露了出来，上游/前端侧问题，来源未查；2026-12-20 冷开后的页面里已查不到这个节点，
观察保留）。

## 真机验收（2026-12-20，壳 1.2.1：竖屏开机片 + 系统栏随主题色）

1.2.0 的竖屏片当天上真机后连出两个缺陷（片头透出网页残影、片播到一半系统栏变浅色），
1.2.1 修掉并逐项验收（Mate 70 Pro+ / HarmonyOS 7.0.0.111，versionCode 1000003）。
工具箱用法见下节。

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 冷开竖屏片铺满、首帧无残影 | ✓ | 冷开连拍（起播后 12 秒内 22 帧）：首帧是系统启动窗的近黑底、无图标；约 800ms 起只有片子在淡入，没有网页残影、没有浅色闪屏；9:16 的片铺满 9:19.4 的屏，主体不被裁 |
| 2 | 片子开播、指纹对账 | ✓ | `boot film start: rev f96e6e5ed87ccd3e`，与 `boot-film.json` 一致。旁白出声工具箱量不了，**要人听一次** |
| 3 | 点一下立即揭幕 | ✓ | 冷开 2 秒后点击：`boot film reveal: tapped (page settled=false)`，淡出后落在页面 |
| 4 | 片完页未到：停末帧等 | ✓ | 清缓存 + 蜂窝冷开（01:12:32 片起、01:13:24 页面载完）：片播完后到载完之间的七帧系统截图都是末帧 + 转圈「正在连接 Gaea…」，状态栏暗底白字；页面一就绪自动揭幕 |
| 5 | 只在冷开播 | ✓ | 关/开 Wi-Fi 热切两个方向之后日志里都没有新的 `boot film start` |
| 6 | 系统栏随主题色 | ✓ | 修前片播到 2.5 秒上下两条变浅色（整帧底边均色 228）；修后片播期间两条保持暗色，揭幕后 `page theme-color -> light #f5f5f8`（浅底深字）；夜墨全屏阅读 `page theme-color -> dark #252525`，两条实测均色 57 / 38；退出阅读还原 |
| 7 | 更新检测只比 versionCode | ✓ | 清单已无 `splashRev`；相等时 `shell update check: up to date (version 1000003)` |
| 8 | 冷开整页线传 | ✓ | 加载账本探针（局域网）：**清缓存首载 12.33MB**、167 个资源、load 3.0 秒（B 包 9.39MB + 网关束 1.90MB 走线，片子与配音 0 字节）；**缓存热后冷开 0.97MB**、83 个资源、load 2.7 秒。隧道按 250–290KB/s 折算首载约 45–50 秒，只咬一次 |
| 9 | 热切载入期间不露裸加载页 | ✓ | 关 Wi-Fi 触发 `base -> wan` 后的四帧：壳自己的暗底转圈「正在连接 Gaea…」，载完即撤 |
| 10 | 热切后返回键不回旧基址 | ✓ | 热切两个方向后日志 `history cleared after hot switch`；再按返回 `back press: accessBackward=false entries=1 index=0`（历史已清，直接回桌面、状态保留） |
| 11 | 键盘避让 / 常亮 / 文件选择 / 权限 / 先收键盘再回桌面 | 沿用 1.1.0 | 机制未动，本轮未重验 |
| 12 | 图片上传预览、流式长文 | **待手测** | 要选个人文件 / 花模型额度 |
| 13 | 应用真暗色主题下的系统栏 | **待手测** | 壳这侧的通路已由第 6 行的夜墨验过；应用级暗色要手动切一次主题，看两条是否跟着变 |

每次按返回键壳都打一行取证：`back press: accessBackward=<网页能否后退> entries=<历史条数>
index=<当前位置>`——`true` 时交给网页后退，`false` 时把应用压后台（状态保留）。

补记（2026-12-20，走查时顺带验的）：把 Gaea 设置里的外观切到深色（页面的主题，不是
系统主题），壳日志 `page theme-color -> dark #18181b`，系统截图里状态栏 / 导航条两条
都是深底白字；切回浅色还原。第 13 行说的应用级暗色（系统深色 + 页面浅色）仍要手动切
一次系统主题看。

## 壳 1.3.0（2026-12-20）：字体随包、界面包本地复用、选网

1.2.1 上真机后剩三件：鸿蒙上中文字体全回落成一种、走隧道冷开每次都要拉十几 MB、
回到蜂窝时还要先等局域网探测超时。1.3.0（versionCode 1000004）逐件处理：

- **字体随包**：`tools\gaea-mobile-shell\fonts\` 的 `kai.woff2` / `song.woff2`（霞鹜文楷、
  思源宋体的子集，来历与许可见该目录 README）由构建脚本拷进 rawfile。壳启动时读进
  内存，网页请求 `/__gaea_fonts/<key>.woff2` 时由 `onInterceptRequest` 直接回给，不走
  网络。网页侧阅读室只在 UA 含 `GaeaShell` 时加载它们，设置里的字体行于是出现
  「书宋 / 黑体 / 楷体」三档（系统字体在这一档叫「黑体」）。
- **界面包本地复用**：页面加载完约 2.5 秒，壳把资源账本里 `/plugins/??` 的大包（路径 +
  查询串）收下来；在局域网上时用 `http` 另存一份到应用沙箱（按路径 + 查询串取摘要
  做键），之后走隧道冷开，这些请求由壳直接从沙箱回、不过隧道。插件包一更新（查询串
  里的版本号变了）就另存新的、清掉旧的。
- **选网**：默认网络只有蜂窝时跳过局域网探测，直接探隧道；两边都在时并行探，局域网
  500ms 内不回就先走隧道。
- **页面 → 壳的指令**（`console.info`，DevTools 里发或页面里调）：`GaeaShell:assets:list`
  打印沙箱里的包清单；`GaeaShell:assets:clear` 清空；`GaeaShell:theme:#rrggbb|d`
  （或 `|l`）让壳按这个色染系统栏（排障用，页面自己上报主题色走的是同一通道）。

| # | 项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 随包字体加载 | ✓ | 冷开日志 `bundled font kai (1632152 bytes)` / `song (2760360 bytes)`；页面里 `Gaea Song:loaded`、`Gaea Kai:loaded`；字体请求 200 `font/woff2`、头两字节 `wOF2`；设置里三档可选，默认宋、切楷即换 |
| 2 | 界面包另存 | ✓ | 局域网 `cdp reload` 后日志 `assets: stored locally`（三包 6867098 / 36723952 / 40867 字节），约 2 秒存完 |
| 3 | 隧道冷开不再拉大包 | ✓ | 清缓存 + 局域网首载之后转蜂窝冷开：三个界面包 `assets: served locally`，页面约 3.3 秒可用（此前 12.15MB / 47 秒） |
| 4 | 蜂窝下不等局域网 | ✓ | `cellular only: skipping the lan probe`；探测 3.4 秒 → 0.23 秒 |
| 5 | 绘梦列表取缩略图 | ✓ | 「最近画面」四张 6.84MB → 171KB（640 宽 WebP，宿主现生成后读盘）；原图改为可存但须校验，再校验回 304（16–38ms）；灯箱与下载仍取原图 |

说明：局域网与隧道是两个源，各有一份 HTTP 缓存——清缓存只清当前基址那一份，换基址
后的首载仍走线；界面包另存就是为了这一步。

## 网页侧的手机模式（Gaea 页面在手机上的适配）

壳只是个薄壳，手机上好不好用取决于网页这一侧。判定只看视口：**宽度 <768px 即手机模式**
（`plugins/gaea-desktop/client/mobile/media.ts` 的 `PHONE_QUERY`），与 UA 无关——手机浏览器、
PWA、壳、桌面上的窄窗口走的是同一套。代码分三处：

- **独立手机层**（`gaea-desktop/client/mobile/`）：桌面和手机共用板块目录、宿主服务与
  事件入口，但界面树分开。手机宽度下，`GaeaHomePanel` 直接渲染 `MobileHome`，不挂
  桌面 `.gah-root`；会话首页由 `MobileConversationHeading` /
  `MobileConversationActions` 单独渲染，桌面仍用原来的 `gbh-*`。管理面板保留同一份
  状态与数据逻辑，只由 `panelStyles.ts` 的手机视觉层接管，不再往桌面主样式里叠改。
- **外壳**（`mobile/PhoneShell.tsx` + `shellStyles.ts`）：底部板块栏 `PhoneBar`
  挂在上游 `shell.bottom` 槽——首页 + 各板块一排页签，「更多」是底部弹层（常用板块可
  钉上去，钉的选择落本地存储）；弹层开合入网页历史，返回键关。窄屏侧栏是抽屉，顶栏
  座、会话页头各有手机档。
- **首页**（`mobile/MobileHome.tsx`）：手机专属启动器——「继续」卡承担唯一主操作，
  七个工作场改两列大入口并保留用途说明，工具与设置收在下方；它不加载桌面首页样式。
- **各面板自己的手机档**：绘梦（标识左对齐、最近画面两列、动作钮 44px、列表取缩略图）、
  模型中心（路由带改横滑卡片、工作区页签三等分吸顶）、工具箱（头部收一行、页签吸顶）、
  造价 / 方案（起会话的 promise 挂住或抛错时 12 秒内转失败态给「重试」，不再白屏干等）、
  众神殿（首屏 12 秒还没出内容给「重新连接」）、文学（见下）。
- **触控目标**（2026-12-20 真机逐个量过）：上游自带的小控件在手机模式下垫到 36px 高、
  占位不变（`min-height` + 负外边距，挤不歪原排版）——会话头的工作区 / 席位两个片、
  输入框上方的工作区 / 访问模式 / 模型 / 回溯 / 底栏开关，抽屉里的搜索 / 视图选项 /
  添加工作区（36×36）与归属开关（32px）；绘梦「查看全部」钮 36px；记忆库筛选钮横排
  36px。板块页面上底栏的「更多」页签带选中态（板块都收在它里面）。
- **「更多」里的「设置」直达**：手机上没有常驻侧栏，设置藏在 抽屉 → 账号菜单 → 设置
  三步里；「更多」面板的「系统」行加了一个「设置」，替用户把这三步点完再收抽屉。

**沉浸契约**（面板告诉外壳「把界面让出来」）：面板在 `window` 上派发 `gaea-immerse`，
`detail = { on: true|false, panel: '<面板 id>', chrome: 'top'|'all' }`。底部栏只认**当前
活动面板**发来的请求：`chrome: 'all'` 时底栏让位（高度归零、不可点），并在 `<html>` 上写
`data-gaea-immersive="all"`——外壳样式据此收起左侧导轨、取消主面板顶部留白；
`chrome: 'top'` 只做后者。面板被从底部栏切走时请求暂停、切回时恢复；`on: false` 撤销。
别的面板冒用面板 id 不会被理。

冒烟：`scripts/panel-smoke/home-split.mjs`（桌面／手机树分流 6 条，含「不在壳里不装任务提醒桥」）、`phone.mjs`（外壳 24 条）、`phone-reader.mjs`（阅读室 43 条）、`shell-bridge.mjs`（壳的任务提醒桥 12 条：场景声明 UA 与两个客户端服务的替身，断言 console 报文序列与点通知回来的打开动作）；
`run.mjs` 里场景标 `phone: true` 即让 `matchMedia` 命中手机查询。改了网页侧的插件后
这样上手机验：跑该插件的 `build.mjs` 重建 → 手机壳里 `cdp reload`——**不用重启 3094**
（宿主按盘上文件出包；2026-12-20 用一行样式标记做了两个方向的对照，重建后一次普通
重载即生效，宿主日志零新增行。已开着的页面不会自己换包，要重载才拿得到）。

### 文学阅读室（手机上用得最多的一块）

- **进法**：书架点书卡 → 详情里「开始编辑」→ 进阅读页签。手机上阅读页签不显示板块
  头栏，屏幕只给正文；回书架靠系统返回键或底部栏。
- **三级返回**：阅读页签 → 全屏 → 弹层（目录 / 设置），每一级入一条网页历史——弹层
  开着按返回先关弹层，全屏时按返回退全屏，再按回书架。从底部栏直接切到别的板块再
  切回来不会残留历史（离开阅读时按记下的层数一次退干净）。
- **全屏**：顶部一条 44px 的阅读头（目录、书名 · 第几章 · 本章进度、Aa、退出全屏）和
  底部 dock 3.5 秒无操作自动隐藏，点屏幕中间唤出 / 收起。进了全屏会记住，下次打开
  书直接全屏（`gaea.v5.wenxue.reading.phoneFocus.v1`）。
- **点按分区**：左 30% 上翻一屏（章首不动，不回上一章）、右 30% 下翻一屏（章末直接翻
  下一章）、中间 40% 切换栏的显隐；手指按在选中文字上的那次点按不翻页。
- **弹层**（底部抽屉）：目录——书名、「书架」、搜索、章节 / 本章小节切换；设置——
  字号步进 + 滑杆、行距、底色、字体。字体行只在能用的中文字体不止一种时出现：鸿蒙
  系统自带的宋 / 楷 / 仿宋 / 雅黑全回落成 HarmonyOS Sans 一种，所以在壳外这一行不出现；
  壳 1.3.0 起随包带宋 / 楷两套子集（见上节），壳里于是有「书宋 / 黑体 / 楷体」三档。
- **底部 dock**（非全屏时）：上一章 / A− 字号 A+ / 下一章。
- **系统栏**：阅读时把页面的 `theme-color` 元数据换成阅读面底色，壳跟着把状态栏 /
  导航条染成同色（夜墨全屏阅读整屏一致），退出阅读还原。
- **量级**：正文可视高度 357px → 687px（全屏 743px），每行约 18.6 个字。

## 真机工具箱（不用再手敲 hdc）

`scripts\mobile-shell-phone.ps1` 包了一层 hdc（子命令清单见文件头，跑 `help` 也打印），
`scripts\mobile-shell-cdp.mjs` 是 Chrome DevTools 协议客户端（量壳内页面的只读量具）。
手机要连着、`OHOS_HDC_SERVER_PORT=8900`（或 `-Server 127.0.0.1:8900`）；页面类子命令要壳在跑。

| 要做什么 | 命令 |
|---|---|
| 手机连上了吗、装的是哪版壳 | `targets` |
| 看壳自己的日志（选网、揭幕、更新检测、热切…） | 先 `quiet` 一次，再 `log [-Tail 200]`（发布包的 info 行默认被系统丢掉——`quiet` / `coldstart` 会把壳标签抬到 info，见排障第二条） |
| 冷开一次，只打印这次启动的日志 | `coldstart [-Wait 16]` |
| 自己开关 Wi-Fi（测热切） | `wifi -Wanted on` / `wifi -Wanted off`（自动打印壳随后打出的行）；`wifistate` |
| 量壳内页面（资源账本、视口、UA…） | `eval -Eval "<表达式>"`；长的写成一个表达式放文件：`evalfile -File f.js`。现成的加载账本探针：`evalfile -File scripts\mobile-shell-probes\load-timing.js`（首字节、load、走线量、大资源、缓存命中） |
| 清 WebView 缓存（制造真正的首载） | `cache` |
| 截图 / 有没有通话界面 | `shot [-Path x.jpeg]` / `callui`（`-Path` 只给相对路径，如 `work\x.jpeg`——带盘符的绝对路径会被 hdc 拼坏） |
| 按键、点击 | `back`、`click -X <x> -Y <y>`（1316×2832 物理像素）；按返回后看日志里的 `back press: …` 取证行 |
| 直接驱动壳内页面（重载、触摸、截图、任意协议命令） | 先 `forward`，再 `node scripts\mobile-shell-cdp.mjs` + `reload` / `tap x,y` / `shot out.png` / `nav <url>` / `raw <Method> [json]` / `evalfile <file>`。`tap` 是真实触摸——测返回键前先点一下（见排障）；测完 `unforward` 撤掉转发 |
| 常亮有没有生效 | `keepscreen` |
| 拉到前台 / 强停 | `start` / `stop` |
| 改了壳代码后装机验证 | `scripts\publish-mobile-shell.ps1` → `hdc -s 127.0.0.1:8900 install -r home\mobile\shell\harmony\entry-<versionCode>.hap` → `coldstart`（发布签名的包同签名覆盖，配对保留；见「壳 1.6.0 → 迭代环」）。发布包上 `uitest uiInput inputText` 打不进网页，验证靠 `log` + `shot` + `click` |
| 后台提醒取证 | 发完消息把壳压后台（`back` 到历史根，或 `uitest uiInput keyEvent Home`），等 `log -Tail 200` 里出 `continuous task started` / `notification posted: …`；`start` 回来看落点 |
| 给新文档预置脚本、或连着观察一阵 | `cdp` 每条命令各开一个连接，带状态的协议命令（如 `Page.addScriptToEvaluateOnNewDocument`）落不到下一条——自己写个单会话脚本：一次连接里 `Page.enable → addScript → reload → 采集`（连 8 秒、每条命令 15 秒超时照抄 `mobile-shell-cdp.mjs`） |
| 宿主是不是被吃满了（桌面和手机一起慢） | `node scripts/host-cpu-profile.mjs 60`（见排障首条） |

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
- **发布包的 info 行默认不进日志。** 这台手机 `hilog.loggable.global = W`：调试包不受全局
  级别管，发布包（指定设备发布签的那种）的 info 行被系统丢掉，只剩 warn 以上——2026-12-21
  发布版冷开只看到一行 `assets: the page ledger reports no combo scripts`，`base ->` /
  `shell update …` 全没有，差一点当成「更新检测没跑」。`hilog -b I -T GaeaShell` 只把壳的
  标签抬到 info 就全回来了；工具箱的 `quiet` 与 `coldstart` 都会做这一步（重启即失，`unquiet`
  还原成 W）。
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
- **返回键要先有一下真实触摸**：ArkWeb 的原生返回（`accessBackward()`）在页面收到过一次
  真实触摸之前，对 `pushState` 压出来的历史一律回 `false`——于是按键直接把应用压后台，
  看起来像「返回键跳过了全屏 / 弹层那一级」。CDP 的 `tap` 是真实触摸，页面里的 JS
  `.click()` 不算。自动化测返回：先 `cdp tap` 一下屏幕再按。到了历史根上按返回同样是
  压后台（状态保留），不是退出；这时 CDP 调用会超时，`start` 拉回前台、重做 `forward`。
- **热切后要清历史**：热切是 `loadUrl` 整页加载，ArkWeb 把新页面接在旧历史后面——不清
  的话返回键会退回旧基址上的页面（再触发一次热切，来回打转）。壳在页面稳定后
  `clearHistory()`，日志 `history cleared after hot switch`。
- **注入脚本一条规则只认一条**：`javaScriptOnDocumentStart` 的 `['*']` 规则下挂两条
  `ScriptItem`，第二条不上报——主题色脚本整整一轮没出声就是这个原因，现在与禁播脚本
  合成了一段。
- **计算后的颜色是 `oklch(...)`**：这版 ArkWeb（Chromium 144）把 `getComputedStyle` 的
  颜色序列化成 `oklch(…)`，上游 `theme-color` 元数据的值也是它；要十六进制就把颜色画到
  1×1 的 canvas 上再读回来。
- **`reload` 不是冷开**：CDP 重载不重播开机片、不重选网，但会重新走一遍加载（缓存热时
  约 1MB；刚重建过插件包时 B 包约 9.4MB 会重拉）。改网页侧的包就靠它上手机，不用重启
  宿主，也不用重装壳。
- **`wifi` 子命令的耗时不等于热切耗时**：它自己要走完下拉控制中心、截图、点钮、等接口
  几步；量热切快慢看壳日志行的时间戳。
- **宿主整体变慢（桌面和手机一起慢、面板转圈、页面自己跳板块）**：先量页面文档的首
  字节——带 cookie 请求一次，正常几十毫秒；到了秒级就是宿主主线程被吃满，不是网络，
  也不是主题。接着跑 `node scripts/host-cpu-profile.mjs 60`（按身份找到 3094 宿主，经
  inspector 挂 Node 采样剖析器，只采样不暂停；输出按包 / 按函数 / 最热调用栈三张表，
  收尾让宿主自己关掉调试口）。2026-12-20 那次：八成采样落在 `dsh-ops` 的会话 bash 层
  对账——每轮把各会话的 bash 层撤下再发布，连带全量工具面重算，单核 100% 阵发；桌面
  首字节 12.8 秒、手机 19.7 秒，摘除该插件并重启后是 12ms / 33ms。两个容易误判的点：
  RPC 单发在空闲间隙里只要几十毫秒，不代表宿主没卡；宿主被吃满时连 inspector 的求值
  都会超时，那时直接重启，别指望热重载。
- **改了补丁文件要不要重启**：上游默认开着预设配置的监听（基础束的 `hmr` 条目：只盯
  预设的补丁文件与 `package.json`，`root: []` 不盯插件模块文件）——文件写稳约 2 秒后
  宿主自己重读补丁并重组，日志里有整树重载的行，重组时顺带重读盘上已变的插件宿主半边
  （换不掉的模块打 `changed modules keep running their previous code until a restart`）。
  所以装卸插件行可以等它自己重载；预设接驳类的改动重载后有过绑定卡住的先例，那类
  一律冷重启。宿主已被吃满时这条监听靠不住（当天改了补丁没见重载，日志也已轮转，
  原因没有复测）。
- **CDP 调用超时先分三种**：页面在后台或熄屏（壳被压后台、锁屏）→ `start` 拉回前台再
  `forward`；宿主被吃满（见上）→ 先修宿主；求值本身跑太久（`Runtime.evaluate` 15 秒
  上限）→ 探针别阻塞，结果写到 `window.__x`，下一拍再读。
- **`raw` 是一条命令一个连接**：只在本连接内有效的协议状态（如
  `Page.addScriptToEvaluateOnNewDocument`）留不到下一条调用；要预置脚本或连着观察，写
  单会话脚本（见工具箱表）。
- **在途请求没有资源账本条目**：`performance.getEntriesByType('resource')` 只记已完成的
  请求——面板卡在加载时账本里看不到它的接口调用，别据此判「没发请求」。
- **主题是宿主级设置**：深 / 浅色存在宿主（`html[data-ds-theme-source]` 标来源）；在手机
  上切一次，桌面端跟着切，走查完要还原。验深色要切真设置——主题层把调色板的值内联
  写在 `<body>` 上，只给元素加 `data-ds-dark-theme` 属性得不到真深色（底色还是浅的）。
- **ArkWeb 两个接口坑**（做界面包本地供给时踩的）：`controller.runJavaScript()` 的返回值
  是结果值的 JSON 序列化——脚本自己返回字符串时要解两层；`onInterceptRequest` 里先
  `setResponseIsReady(false)` 占位、数据备好后再 `setResponseIsReady(true)`，不然请求
  一直挂着。
- **直连不通按这个顺序查**：① `powershell -File scripts\setup-mobile-cert.ps1 -Check`（证书
  文件与线上证书、续期任务，再带上入口检查：caddy 在不在、Caddyfile 是否与生成器一致、
  防火墙与旧规则残留、8443 有没有监听、本机公网 IPv6、域名解析到哪、本机探活）→ ② 光猫
  以外的 IPv6 通不通：先 `ping -6 fe80::1%19`（光猫），再
  `curl.exe -g -6 -m 6 https://[2400:3200::1]/`——**前者通、后者不通 = 断在光猫以外，和
  本机无关**；`C:\dev\rustdesk-server\data\ddns.log` 的 `ipv6 beyond the ONT` 行有
  时间线。重启光猫能恢复（2026-12-21 早上实测）。别拿 ping 判 IPv6（电信对 ICMPv6
  限速，这台 Windows 默认也不回 IPv6 回显）→ ③ 外网到底连不连得上：内置浏览器开
  `https://tcp.ping.pe/wudesk.dns.army:8443`，十几秒后数 `successful` / `failed`；同一
  地址的 `:21116` 作对照（链路正常时 94 节点全通）→ ④ 对照口通、8443 不通，分不清是本机
  拦的还是上游封的：管理员跑 `scripts\inbound-port-capture.ps1 -Ports 8443,21116
  -Seconds 60`（一次 UAC），启动后立刻从外网打这两个口，它按端口和方向数到网卡的 IPv6
  包——**Rx 为 0 = 包根本没到，上游封的**（`-ParseOnly` 可以重新汇总一份旧抓包）→
  ⑤ 本机探活回 403 = 宿主的信任清单里没有这个域名（启动器每 boot 现算，重启宿主才会
  带上；不带端口的域名按任意端口匹配，换了端口不用重启）。
- **Caddy 自己签不出证书是必然的**，别再往那边查：LE 的两种验证只连 80 / 443，这条线路
  上游封了这两个口。Caddy 日志 `home\logs\caddy-<时间>.log.err` 里的 `Unable to contact
  "wudesk.dns.army" at "240e:…", no IPv4 addresses to try as fallback` = 验证节点连不进来；
  TLS-ALPN 与 HTTP-01 倒在同一句话上，看着像两次失败，其实是一个原因。失败多了 Caddy 会
  撞 LE 的限额（同一域名每小时 5 次验证失败）并自己退到测试环境（日志里
  `ca=…acme-staging…`——那里签出来的证书不受信）。现在证书走 DNS 验证，Caddy 只读文件，
  `home\mobile\caddy\data\caddy\acme\` 下那两个账号目录是那一下午的残留，没用、也无害。
- **证书侧看 `scripts\setup-mobile-cert.ps1 -Check`**：证书到期日、续期任务上次 / 下次
  运行、`acme.sh.log` 末尾。acme.sh 的输出都在 `home\logs\acme-<时间>.log`（手动）与
  `acme-cron.log`（每日任务）。两个坑：① **写 TXT 那一步经代理不稳**——开发机的默认路由是
  TUN（假 IP、IPv4 走代理），第一次签就有一笔 TLS 握手死在半路（curl 35），而 acme.sh
  在写记录失败后会转成「手动模式」、照样去 LE 触发一次注定失败的验证（吃掉一次配额）。
  所以脚本每次运行前把 `dynv6.com` 和 `acme-v02.api.letsencrypt.org` 的真实 AAAA 现解析
  出来，写进只给 acme.sh 进程看的 curl 默认配置（`CURL_HOME` →
  `home\mobile\acme\curl\.curlrc`）——IPv6 不经代理，TLS 0.45 秒、6 次全成；没有 IPv6 路
  时不钉、照旧走代理，只是慢。② acme.sh 3.1.8 只接受 `--keylength ec-384`（`ec-256` 要
  `--force`）；DNS 提供商是单独的文件，要和主脚本一起放进 `home\mobile\acme\dnsapi\`。
- **出站通、入站全端口不通**（2026-12-21 下午钉的；比早上「出入都不通」更隐蔽，
  `ddns.log` 的「过不过得了光猫」只量出站，照不出来）。三步对照：①
  `curl.exe -g -6 -k -m 6 --interface <稳定地址> https://[2400:3200::1]/` 与不带
  `--interface` 各来一次——临时地址通、稳定地址不通，就是这一个地址收不到包；②
  `netsh interface ipv6 show joins '以太网 2'` 看稳定地址的被请求节点组（`ff02::1:ff…`）
  在不在——在，本机就该收得到探测；③ 管理员抓包看光猫问没问：
  `pktmon filter add -t ICMPv6` 与 `pktmon filter add -i <稳定地址>` →
  `pktmon start --etw --pkt-size 256 --file-name x.etl` → 期间用稳定地址出站一次 →
  `pktmon stop` → `pktmon format x.etl -o x.txt`（**x.txt 是 UTF-16，按 UTF-8 读会一个字
  都搜不到**）。本机 Tx 出去了、一个 Rx 都没有、光猫对别的地址照常发 NS 而唯独对稳定地址
  一个不发 = 光猫的邻居表项坏了 → 重启光猫；预防 = 开发机不睡。只按端口过滤
  （`-p 443`）的抓包看不到 ICMPv6，第一次就是这么漏掉的。
- **为什么证书客户端是 acme.sh，而不是给 Caddy 加 DNS 模块**（2026-12-21 查过，免得重查）：
  Caddy 标准版不带任何 DNS 提供商模块（`caddy list-modules` 里没有 `dns.providers.*`）；
  官方 `caddy-dns` 的 70 个模块里没有 dynv6、也没有通用 HTTP 模块；dynv6 文档推荐的
  RFC 2136 动态更新（Caddy 有 `rfc2136` 模块）走 53 端口，会被开发机的 TUN 劫持，且要
  用户在 dynv6 网页上另建 TSIG 密钥。acme.sh 自带 dynv6 提供商、走 HTTP API、用的就是现有
  令牌，不需要任何自写适配代码。RFC 2136 那条路留作备选：哪天开发机不再挂 TUN，换
  xcaddy 自编译的 Caddy 就能让 Caddy 自己管证书。
- **加载失败后一片空白、「连不上」卡不出来**（壳 1.6.0 第一版的白屏）：`onErrorReceive`
  之后 `onPageEnd` **照常触发**——ArkWeb 的出错页也算「加载结束」，后到的成功收尾把
  失败态盖掉了。主文档加载成没成要自己记账（`onPageBegin` 清、`onErrorReceive` 置、
  `onPageEnd` 带着标记收尾），别拿「`onPageEnd` 来了」当加载成功。
- **退后台之后页面不动、通知不来**：壳没挂长时任务时页面 JS 退后台即冻（对照实验：
  后台 62 秒 1 拍心跳，还是回前台补的；挂 `DATA_TRANSFER` 长时任务后 30 拍无空洞）。壳只在
  页面报「有会话在跑」时才挂——日志该有 `continuous task started (N running)`；没有就看
  `busy sessions` 有没有大于 0。`continuous task not started: … 9800005` =
  `module.json5` 的 ability 没声明 `backgroundModes`。`notifications not enabled: …
  1600004` = 用户没给通知权限（只在首次页面就绪问一次，之后去系统设置里开）。
- **状态栏出现带计时的「相机 / 麦克风」胶囊**：那是系统隐私指示，说明**此刻**有应用在用，
  计时是从它开始用算起。先分清是谁——2026-12-22 凌晨那一颗从 00:00 起走了十多分钟，差点
  当成壳在偷开相机：壳的日志里只有 CEF 的权限*查询*行（`GetPermissionStatus, … not in
  camera permission map`，没有任何授予）。把可疑的应用 `aa force-stop` 一个个停掉再看
  胶囊在不在，停掉壳之后露出来的那个后台应用就是持有者——那次是自动化点击落空后误触了
  桌面坞里的**系统相机**，它在后台一直开着。手机扣在桌面上时相机界面会提示后置摄像头
  被遮挡，别把这条当成壳的报错。
- **自动化的点击可能落到别处**：`uitest uiInput click` 打在不接收它的界面上（比如系统
  权限弹窗刚收起的头一拍、控制中心没完全收起时）不会报错，坐标底下是什么就点什么——
  桌面坞里是相机 / 电话。连着做一串点击时，中间多拍一张 `shot` 确认界面还是壳。
