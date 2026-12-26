# Gaea 手机壳（HarmonyOS ArkTS，阶段 5c–5e 及 2026-12-21/22 蒸馏批；当前 1.6.0）

纯血鸿蒙（HarmonyOS NEXT）自用壳：ArkUI `Web` 组件加载 Gaea。功能最小集：

- **开机片随包**（壳自己的开场，手机专属竖屏片）：冷开全屏播 `rawfile\boot-film.mp4`
  （9:16 竖屏、绘梦 xAI 链生成，入库在 `boot\boot-film.mp4`，构建脚本拷进 rawfile，
  不走网络；来历见 `docs/gaea-boot-suite-guide-2026-12-18.md` §8.5）；
  `ImageFit.Cover` 全屏铺满（屏幕约 9:19.4，9:16 的片子左右各裁一点，构图留了安全边）。
  遮罩层从第一帧起就不透明、底色与片底同为近黑 `#05050A`，只有视频本体在起播时淡入；
  系统启动窗同色、图标透明——冷开没有浅色闪屏、不透网页残影，也不显黑边。
  播完页面还没好就停末帧等，首载有结果且播完才 600ms 淡出揭幕，点一下立即揭幕。
  网页那套开机动画在壳里不播：`javaScriptOnDocumentStart` 在页面任何脚本之前把
  dsh-boot-suite 首屏兜底脚本要读的两个「已播」标记写进存储。根因：网页每播一次就
  从网络重拉十几 MB 的视频（媒体分段请求不走磁盘缓存），过隧道约 50 秒；真机实测
  冷开整页线传因此在 1.1.0 从 13.8MB 降到 1.01MB。
- **界面包本地复用**（1.3.0）：走隧道冷开不必每次拉十几 MB 的界面包。页面加载完约
  2.5 秒，壳经 `runJavaScript` 收下资源账本里 `/plugins/??` 的大包（路径 + 查询串）；
  在局域网上时另存一份到应用沙箱（`common/GaeaAssets.ets`，按路径 + 查询串取摘要做
  键），之后这些请求由 `onInterceptRequest` 直接从沙箱回、不过隧道。插件包一更新（查询
  串变了）就另存新的、清掉旧的。局域网与隧道各有各的 HTTP 缓存，换基址后的首载仍要
  走线——界面包另存就是为了这一步。清缓存清不掉沙箱这一份：DevTools 里发
  `console.info('GaeaShell:assets:clear')`，`GaeaShell:assets:list` 列清单。副本另有
  七天新鲜期限（`RECHECK_MS`）：宿主同 URL 同字节数换内容时账本看不出来，到期重下一遍
  兜底。
- **中文字体随包**（1.3.0）：`fonts\kai.woff2` / `song.woff2`（子集，来历与许可见
  `fonts\README.md`）由构建脚本拷进 rawfile，壳启动时读进内存；页面请求
  `/__gaea_fonts/<key>.woff2` 时直接回给、不走网络。网页侧只在 UA 含 `GaeaShell` 时
  加载它们（阅读室设置里于是有书宋 / 黑体 / 楷体三档）。
- **内外网自动切换**（照 OA 案例 auto 语义）：有 Wi-Fi / 有线时局域网与隧道并行探
  （HEAD 宿主匿名图标路由，2.5s 超时），局域网先回音就用局域网，隧道先回音时只给
  局域网 500ms 宽限；默认网络只有蜂窝时跳过局域网探测（否则每次回蜂窝都要先白等它
  超时，实测 3.4 秒 → 0.23 秒）。`netAvailable` 与 `netLost` 两种网络事件都监听、
  去抖后重探测——离开 Wi-Fi 回落流量、回到 Wi-Fi 都能热切；叠在一起的探测只认最后
  一次的结果。切换走 `controller.loadUrl`（应用发起的导航，不带上游围栏会拒的跨站标记）；
  载入期间挂壳自己的「正在连接 Gaea…」遮罩，载完清空网页历史（ArkWeb 把新页面接在旧
  历史后面，不清的话返回键会退回旧基址上的页面）。
- **自定义 UA**：先设 UA 再首载，追加 `GaeaShell/1.0 Android`（`GaeaShell` 让壳在日志与
  宿主日志里可辨认；`Android` 是给上游的手机行为认的——上游 `isMobileDevice()` 是写死的
  UA 正则、不认 OpenHarmony，补上这个标记才有「输入条不自动聚焦、发送后收键盘」那一套。
  上游认了 HarmonyOS 之后撤）。
- **离桌提醒（1.6.0）**：壳退后台页面 JS 立即冻结（对照实验钉的）；网页侧的桥
  （`plugins/gaea-desktop/client/mobile/shellBridge.ts`）只读上游 `sessions.list` 与
  `uiSession.pendingInteractions`，经 console（`GaeaShell:b:`）把「有会话在跑 / 一轮答完 /
  开始等确认」报给壳。壳只在有会话在跑时为退后台挂 `DATA_TRANSFER` 长时任务
  （`common/GaeaNotify.ets`），答完 / 等确认发本地通知，点通知回到那个会话；前台、退后台
  不足 3 秒、一轮不足 10 秒、同会话两分钟内重复的一律不发。通知授权在首次页面就绪时问一次。
  桥消息只信自家基底上的脚本发来的（console 的 sourceId 走 `ShellConfig.isKnownBase`
  的 origin 比对；注入脚本与 CDP 调用没有源文件地址，放行）——站外页 / 跨源 iframe
  借桥伪造通知、虚报 busy 都进不来。基底判定本身也是解析后的 origin 精确比对
  （`ShellConfig.originOf`），字符串前缀那种「`https://自家@evil.com/` 也算自家」的
  窍门不成立。挂 / 摘长时任务排一条串行链配代次号：退后台马上回前台的快切不会把
  任务永久留在后台。
- **下载有着落（1.6.0）**：`common/GaeaDownload.ets` 接管网页下载——图片 / 视频走「保存到
  图库」安全控件，其它文件走系统文件保存面板。
- **外链外送（1.6.0）**：站外地址交给系统浏览器（`multiWindowAccess` + `onWindowNew` +
  `onLoadIntercept`），不把 Gaea 页面顶掉。依赖弹窗回传的网页登录在壳里不成立，账号登录在
  桌面端做。
- **「连不上 Gaea」卡（1.6.0）**：主文档加载失败时盖一张卡，带错误码与「重试」（重探基底
  并重载）；要打开的会话请求留着，等下一载成功再交。
- **不扩展安全区**：Gaea 前端不处理 `safe-area-inset`（2026-12-19 实测两份样式表零
  命中），沉浸到状态栏/导航条底下会压住顶栏与输入框。键盘避让走 ArkUI 默认路径
  （网页视口高度压到键盘上方；真机实测 743→457，输入框可见）。屏幕常亮。
- **返回键**：先收键盘；网页历史可后退则后退，否则压后台（状态保留）。每次按键打一行
  取证日志 `back press: accessBackward=… entries=… index=…`。
- **网页侧的手机模式不在壳里**：视口 <768px 时 Gaea 页面自己切手机布局（底部板块栏、
  文学沉浸式阅读），与 UA 无关；说明见手册「网页侧的手机模式」。
- **文件选择 / 相机麦克风**：`onShowFileSelector` 走系统面板。设备权限声明 + 首启问
  一次（Preferences 记账，拒了不纠缠）；网页申请设备时经 `GaeaPerm` 先补系统权限，
  再把用户放行的那部分回授网页。
- **壳更新（指定设备发布，2026-12-21）**：手机上装的是发布版（发布证书 + 指定设备发布
  Profile 签）。壳在当前基底上探测宿主 `/gaea-mobile/shell-version.json`——比已装包的真实
  `versionCode`（`bundleManager` 读，不另维护常量）高、且带发布清单地址，就在页面顶部挂
  更新卡；点「更新」经 `openLink` 拉起应用市场，由它按清单取包、核设备、覆盖安装（数据与
  配对保留；手机开机片随包走，换片 = 换包）。发版 = 升 `AppScope/app.json5` 的版本号 +
  `scripts\publish-mobile-shell.ps1`。调试包走数据线 `build-mobile-shell.ps1 -Install`，与发布版
  签名不同、不能互相覆盖。**发布签名的包也可以 `hdc install -r` 就地覆盖**（同签名、配对保留）——
  改壳代码后的迭代环是 发布脚本 → `hdc install -r` → 冷开，不必走应用市场（手册「壳 1.6.0」）。web 层永远随宿主更新。
- **系统状态栏 / 导航条随页面主题色**：两条系统栏是透明的，露出的是窗口底色——启动即把
  窗口底色压成片底的近黑；上游前端维护的 `<meta name="theme-color">` 由壳在文档开始
  注入的脚本盯住、经 console 上报（`GaeaShell:theme:#rrggbb|d|l`），壳据此同步状态栏、
  导航条与窗口底色。揭幕之前只记账不上色（否则片底会挂一条白条）。首载就绪那一行仍按
  `body` 的 `data-ds-dark-theme` 判明暗（`page nav bar -> dark/light`）。
- **Debug 包开 DevTools 调试口**（`BuildProfile.DEBUG` 才开，Release 包不开）：电脑端经
  DevTools 协议直接量壳内页面。
- **真机测试走工具箱**：`scripts\mobile-shell-phone.ps1`（看壳日志、冷开取证、自己开关
  Wi-Fi 测热切、量页面、截图、按键）+ `scripts\mobile-shell-cdp.mjs`（重载、触摸、截图、
  任意协议命令；`tap` 是真实触摸，测返回键前先点一下），用法见手册「真机工具箱」；
  看壳日志前先 `quiet`（原因见手册排障）。

**构建、签名、装机、更新全程命令行**，见 `docs/gaea-mobile-shell-build.md`；
脚本是 `scripts\build-mobile-shell.ps1`（调试包；带齐 DevEco 的 SDK / node / JBR 环境；构建前
把 `boot\boot-film.mp4` 与 `fonts\*.woff2` 拷进 rawfile）与 `scripts\publish-mobile-shell.ps1`
（发布版：release HAP → 签 → 发布清单 → 签清单）。地址等编译期常量在
`common/GaeaNet.ets` 的 `ShellConfig`。

源码 `entry/src/main/ets/`：

- `pages/Index.ets` 主页面（Web 组件、开机片层、系统栏随主题色、网络事件、热切清历史、返回键、授权桥、文档开始注入的禁播 + 主题色上报脚本、界面包另存的触发与请求拦截、随包字体供给）
- `common/GaeaNet.ets` 内外网探测、`ShellConfig`
- `common/GaeaAssets.ets` 界面包的沙箱存放与本地供给（索引、摘要键、原子写、过期清理）
- `common/GaeaFilm.ets` 随包开机片的信息（`rawfile\boot-film.json`，构建脚本写出）与开机阶段的底色常量
- `common/GaeaPerm.ets` 系统权限申请
- `common/GaeaNotify.ets` 离桌提醒：为它服务的长时任务、本地通知、通知授权问一次
- `common/GaeaDownload.ets` 网页下载的接管（存图库 / 系统保存面板）
- `common/GaeaUpdater.ets` 壳更新：查版本清单、拉起应用市场的指定设备发布安装流程
- `entryability/EntryAbility.ets` 开调试口、读开机片信息、首启预申请设备权限、常亮、窗口底色初值、回前台记一笔（更新卡据此重查）、点通知带来的「打开会话」请求、前后台切换时挂 / 摘长时任务
- `fonts/` 随包中文字体（`kai.woff2` / `song.woff2` 子集、许可、子集脚本与 README）

编译约束（2026-12-19 踩过）：`$rawfile('…')` 写成字面量时编译器会校验资源存在，而
`rawfile\boot-film.mp4` 是构建脚本拷出来的生成件——绕过脚本直接手跑 hvigor 时它可能
还不存在——所以 `Index.ets` 里用常量转引（`$rawfile(FILM_RAWFILE)`），工程在没跑过
构建脚本时也能编译。

服务端配套（gaea-desktop 宿主半边，`/gaea-mobile/` 下五条路由）：

- `GET /gaea-mobile/shell-version.json` → `home/mobile/shell/version.json`
  （`publish-mobile-shell.ps1` 写出版本号与发布清单地址；缺失 404；匿名）。
- `GET|HEAD /gaea-mobile/harmony/manifest.json5` → 发布清单；`GET|HEAD /gaea-mobile/harmony/entry-<versionCode>.hap`
  → 安装包（答 HEAD 给大小、答 Range 回 206）。两条都匿名：应用市场的安装器不带 cookie，
  而包装着绑了设备 UDID 的 Profile，公开可下不等于可装（`scripts/host-smoke/feedback.test.mjs` 钉住）。
- `GET /gaea-mobile/shell-android.json` 与 `/gaea-mobile/android/<name>.apk`：安卓壳的
  （版本文件匿名、安装包要配对；安卓线 2026-12-21 起暂停，留着无害）。
