# Gaea 手机端调研（2026-12-19）

## 背景与问题

用户令：「搭建 gaea 的手机 APP 版，可以局域网和远程外网利用手机使用 gaea；
你可以先参考社区插件或其它软件，先调研。」随后补充两项约束：外网通道用用户
自有的 natapp 隧道（参照其另一项目 ZK-OA2.0 的移动端接入案例）；用户手机是
华为 Mate 70 Pro。

本文只记调研事实与建议，不含施工。凭据一律不入文：OA 案例文档（桌面
`OA移动端外网接入说明.md`）里的 natapp authtoken 与 OA 初始账号、3094 的进程
启动令牌，都不得抄进仓库任何文件。

## 结论

1. **接入层不自研。** DSH rc.2 上游已自带远程连接（二维码 / 登录链接 / 配对
   审批 / 设备管理）、响应式界面与反向代理部署规范；Gaea 的 PWA 清单早已在。
   上游缺的只有隧道、Service Worker、Web 推送与官方手机 App。
2. **App 不走「二开社区插件」，自研并把范围压到最小。** 手机上显示的就是
   Gaea 自己的 Web 界面；自研的只有两样——鸿蒙薄壳（可选）与 Gaea 自建面板的
   手机布局。理由见「自研还是二开」一节。**用户已于同日拍板采纳**，施工计划见
   `docs/gaea-mobile-app-plan-2026-12-19.md`。
3. **通道**：局域网靠本机转发层对 3094 开口，外网走 natapp 新开的独立隧道；
   监听地址不动。

## 上游自带面（rc.2，已读包内文档并在真机确认）

| 能力 | 出处 | 要点 |
|---|---|---|
| 远程连接 | `packages/client/remote-connection/README.zh.md` | 设置里的「远程连接」面板：一次性二维码（票据 120 秒）、带 token 的登录链接、配对申请与审批（申请 5 分钟有效）、设备管理与远程退登；登录 cookie 30 天。明文「不提供隧道或远程唤醒」 |
| 部署参数 | `packages/bundle/web-app/README.zh.md`、`docs/user/guide/public-deployments.zh.md` | `--host` 只收单个具体 IP，通配被拒；`--tls-cert` / `--tls-key` 自带证书（不签发、不续期）；`--public-url` 只改公告地址；`--trusted-host` 点名被接纳的 authority（不带端口的条目匹配任意端口）。反向代理须保留 Host、剥离前缀、转发 WebSocket 升级、改写 cookie 作用域 |
| 响应式 | `dsh-client-ui-responsive`、`.agents/skills/dsh-responsive-ui/SKILL.md` | 验收线 390 CSS px；低于 768px 侧栏变模态抽屉；触屏判定用 `(pointer: coarse)` / `(hover: none)`，布局不读 UA |
| 访问控制与设备目录 | `dsh-api-remote-access`、`dsh-device-hub` | 非 owner Peer 的方法级访问控制；设备种类含 `phone`（ios / android） |
| 会话分享 | `dsh-experimental-liveshare` | 面向同事的只读 / 受限写入分享，需另行部署的 Liveshare 服务端；默认 profile 不含，与「自己的手机」场景无关 |

上游没有：隧道、Service Worker（`dsh-web-frontend` 内无注册）、Web 推送、官方
手机 App（讨论 #13724「DSH for Android and iOS」2026-11-18 开启，至调研日
官方零回复）。

## 本地现状

- `start-v5-web.ps1` 写死 `--host 127.0.0.1`，其余参数经 `@args` 透传。
- `scripts/start-v5-app.ps1` 只认 `http://` 公告地址（`Read-TokenUrl` 的正则与
  `^http://` 校验）：一旦设 `--public-url https://…`，启动器抓不到 token，
  桌面端会落到登录页。
- `plugins/gaea-desktop` 接管 `/manifest.webmanifest`（name、short_name、
  `display: standalone`、256 图标；无 theme_color / background_color）。上游
  页面头的 viewport 为 `width=device-width, initial-scale=1`，无
  `viewport-fit=cover`；前端 dist 内没有安全区处理（上游把安全区交给浏览器）。
- 本机网络：以太网 `192.168.2.24` 与 WLAN `192.168.2.14`，均为 DHCP；另有
  Hyper-V 与 VirtualNet 两块虚拟网卡。IP Helper（端口转发依赖）在运行，当前
  无 portproxy 规则。
- 本机没有 natapp 客户端、Java、安卓 SDK / adb、DevEco Studio / hdc。

## 真机实测（内置浏览器视口模拟，3094）

只模拟了视口尺寸，未模拟触屏（`(pointer: coarse)` 为假）与手机 UA。证据在
`work/mobile-research-2026-12-19/`（不入库）。

| 视口 | 面 | 结果 | 证据 |
|---|---|---|---|
| 390×844 | 首页工作场索引 | 竖排正常，无横向溢出 | `home-390x844.png` |
| 390×844 | 导航抽屉（导轨 + 会话树） | 可用，导航后收起 | `drawer-390x844.png` |
| 390×844 | 聊天 / 造价新会话页 | 上游原生面，干净 | `cost-new-session-390x844.png` |
| 390×844 | 文学板块会话 | 会话头工具条叠字；「全部章节」行左侧控件被裁切 | `wenxue-panel-390x844.png` |
| 440×944 | 文学会话的「对话」页 | 正文干净；会话标题被动作钮挤成一个字 | `chat-440x944.png` |
| 440×944 | 文学面板视图 | 「全部章节」行两个筛选钮竖排断字；「文字库建书稿」钮折成两行 | `wenxue-panel-440x944.png` |
| 390 / 440 | 设置「远程连接」面板 | 在位；回环绑定下提示「当前地址无法用于跨设备登录」，列出已登录设备并可远程退登 | 未存证（截图含部分启动令牌） |

静态统计与实测一致：Gaea 自建客户端源码里没有任何文件使用 `useMediaQuery` /
`useMobile`；`gaea-sidebar`、`gaea-sidepanel` 无 `@media`；
`scripts/fork-sidebar.mjs` 仅一处 `@media (prefers-reduced-motion)`。问题集中在
Gaea 自建面板接管的会话头与工具行；上游壳、纯对话面与首页索引在手机宽度下
正常。

未测：绘梦、模型中心（会卡死内置浏览器）；方案、众神殿、工具箱、记忆库、
插件页未逐个截图；真机触屏差异。

## 社区件盘点

| 件 | 结论 |
|---|---|
| `dsh-mobile-plugin` 0.5.204（WNLUO，MIT，约 1k star） | 用户 12-13、12-19 两次试装均卸载。仓库只含宿主半边（`host.js`、`lib`、桌面面板 `React`、`tailcat-host`、`packages/remote-engine`），**App 本体闭源**，只在作者站点分发（iOS / 安卓 / 鸿蒙）。App 走自有移动 API `/api/mobile/v1`（会话、工作区、审批、文件上传等，刻意不开 shell）与项目方运营的默认中继；配对即完整授权，设备可装任意 npm 包；插件默认自动更新；无 `engines.dsh` 声明。「远程电脑」是桌面到桌面的功能，手机不参与。平台二进制 `dsh-mobile-shell-*` 是其桌面显示窗、`dsh-mobile-tailcat-*` 是隧道线路模块 |
| PWA 件（`dsh-pwa-icon`、`@lukstei/dsh-client-pwa`、`@liuzw/dsh-pwa-ui`） | 此前已评估（见 `.gaea/AGENTS.md`）：与 `gaea-desktop` 的清单路由重叠或冲突，前两件不适配 rc.2。社区无离线壳件 |
| 隧道 / 网关类宿主插件（`dsh-phone-gate`、`@lixiangzhong/dsh-tunnel`、`dsh-pocket-ios`、`dsh-remote-hub` 等） | 多靠改写 Host / Origin 绕过浏览器信任栅栏，并自行签发或灌注会话 cookie，是原生远程连接出现之前的补丁式做法。Gaea 持有 cookie 即本机 shell，不叠加 |
| 推送 | `@goodandready/dsh-plugin-notify` 0.4.15：`engines.dsh` 为 `>=0.2.1-rc.2 <0.4.0-0 \|\| >=0.3.0-alpha.1 <0.4.0-0`，覆盖 rc.2；含 W3C Web Push 与 IM webhook。Web Push 到不了纯血鸿蒙的华为浏览器 |
| IM 通道类（飞书、钉钉、企微、Telegram 等数十件） | 聊天软件当客户端；与「微信助手不迁」的既定方向一致，不采用 |

## 同类软件的做法与教训

- 常见模式：厂商云加账号（Claude Code、Codex、Cursor）；一次性配对码换
  cookie（OpenCode `opencode pair`，5 分钟有效）；网格 VPN 加本地服务
  （OpenClaw 与 Qwen Code 文档的共同安全默认）；端到端加密的自托管中继
  （Happy、HAPI）。
- PWA 当手机客户端有先例：Cursor 的移动端是可安装 PWA；HAPI 提供带推送的
  免费 PWA。
- 教训：OpenClaw 曾被查出数万实例公网裸奔、实例泄漏 API Key 与未授权访问
  漏洞。业界收敛做法——默认回环、非回环必须令牌、一次性短时配对码、Host
  白名单防 DNS 重绑定——DSH 原生全部具备。
- 本节条目来自子代理调研，未逐条复核；来源见文末。

## 用户 OA 案例的可搬用边界

ZK-OA2.0 的移动端形态：H5（本机前端代理 `/api` 与 `/ws` 到 API）+ natapp
固定域名隧道（HTTPS 443）+ Capacitor 安卓壳（内置内外网两个地址，默认
`auto`：先探内网健康检查、2.5 秒超时，不通则切外网）。

- **搬**：PWA 为主的形态；内外网自动切换的探测思路；natapp 通道及其运维
  纪律（只跑一个实例、带控制台运行而不做成服务并监控内存、以健康探测连续
  成功为准、`wss://` 心跳）。
- **不搬同域路径挂载**：挂在 OA 域名下即与 OA 同源，OA 页面里任何一处 XSS
  都能带着 Gaea 的会话 cookie 调用 Gaea，而持有 Gaea 的 cookie 等于拿到本机
  shell。natapp 一条隧道只指向一个本地目标，所以要给本机新开一条独立域名的
  隧道。
- **不搬账号口令鉴权**：Gaea 用上游的进程 token、签名 cookie 与配对审批，
  不在前置层再造一套。
- **不搬安卓壳**：Mate 70 Pro 是纯血鸿蒙，装不了 APK。
- **不搬凭据明文放文档的做法。**
- 那套栈在另一台机器上；本机要装 natapp 客户端并配置新隧道凭据，凭据放
  `home\` 下不入库的本地配置。

## 华为 Mate 70 Pro（纯血鸿蒙）

- 系统：出厂预装 HarmonyOS NEXT 5.0（Mate 70 系列与 Mate X6 为首批预装
  机型），此后可升 5.1、6.0、6.1。以手机「关于手机」为准。
- 不认 APK：NEXT 移除安卓运行时，只装 `.hap`；卓易通容器可跑 APK，但有
  黑名单与签名校验。
- 华为浏览器：ArkWeb，Chromium 114 基线（官方 FAQ；6.x 上是否更高未核实）。
  UA 形如 `…(Phone; OpenHarmony 5.0) … Chrome/114 … Mobile HuaweiBrowser/…`，
  不含 `Android`。
- 「添加到桌面」：社区报告可生成隐藏浏览器界面的独立图标；无官方文档背书，
  须真机验证。Service Worker 支持不完整；无 Web Push。
- 鸿蒙薄壳（ArkTS + ArkUI `Web` 组件）：DevEco Studio 免费，个人开发者实名
  免费，自动调试签名免费；调试签名的 HAP 可经 DevEco / hdc 装到自己的手机，
  自用不上架。调试证书约 3 个月过期、过期不影响已装应用（社区说法，未
  核实）；自动签名 30 天上限 150 次（官方 FAQ）。实现要点：
  `domStorageAccess(true)`（默认关，不开则 localStorage 静默失效）、
  `setCustomUserAgent`、`onShowFileSelector`、`onPermissionRequest`、
  `WebCookieManager`、`setWebDebuggingAccess`、`expandSafeArea`、屏幕常亮。
- 不适用的形态：元服务与快应用需上架审核；桌面卡片不能承载网页；小程序的
  web-view 只加载已备案的 HTTPS 业务域名。
- 屏宽：约 440 CSS px（估算），高于上游 390px 验收线。

上游与鸿蒙相关的缺口：`isMobileDevice()`（`dsh-client-ui-primitives`）是写死
的 UA 正则 `/Android|iPhone|iPad|iPod/i`，不认 OpenHarmony UA，纯血鸿蒙上会
被判成非手机。上游用它决定「移动端不自动拉起输入框与软键盘」，误判后可能
一进会话就弹键盘（未真机验证）。布局不受影响，布局只读宽度媒体查询。

## 自研还是二开

**建议自研，范围压到最小。** 手机上显示的就是 Gaea 自己的 Web 界面，自研的
只有两样：

1. **鸿蒙薄壳**（可选，ArkTS + ArkWeb，百行量级）：加载 Gaea 地址；启动时
   先探局域网、超时切外网（照 OA 的 `auto`）；自定义 UA（顺带绕过上面的 UA
   识别缺口）；全屏安全区；文件选择与相机麦克风授权；壳内长连接加本地通知
   （替代没有的 Web Push）。
2. **Gaea 自建面板的手机布局**：按上游 390px 验收线建截图基线，逐面板修。

不做的事：原生重写任何板块；自建鉴权或中继；自研推送服务。

**不二开 `dsh-mobile-plugin` 的理由**：

1. 无从二开。App 本体闭源，仓库里只有宿主半边；能改的那一半我们用不上——
   通道用用户自己的 natapp，配对与鉴权用上游原生机制。
2. 语汇不同。它的 App 走自有移动 API 与原生界面，而 Gaea 的自建板块（造价、
   方案、文学、绘梦、众神殿、模型中心、工具箱、记忆库）都是 Web 客户端插件，
   不在它的词汇里。要让它的 App 显示 Gaea 板块，只能用原生把所有板块重写
   一遍，正是收敛期要消除的重复控制面。
3. 额外可信面。宿主插件默认自动更新、自带项目方运营的公共中继、配对设备可
   安装任意 npm 包、没有 `engines.dsh` 声明。对「持有 cookie 即本机 shell」
   的 Gaea 来说，它的可信基座比上游原生远程连接大。
4. 用户已两次试装并卸载。

**改选的前提**：若要的只是「手机上原生、流畅地聊天与审批，不需要 Gaea
板块」，应当直接使用成品而非二开；若上游日后推出官方手机 App 或中继，优先
官方。

真正值得吸收的是**上游的扩展点**而非社区件的代码：
`dsh-client-remote-connection` 提供设置面板的扩展槽
（`settings.remoteConnection.extensions`）与整面板替换槽
（`settings.remoteConnection.content`）。日后把「外网通道开关」「局域网与外网
两个入口的登录方式」做进 Gaea 的远程连接面板时走这里，不改上游代码。

## 推荐路线（已采纳，施工细节以计划文档为准）

```
华为浏览器（添加到桌面）或鸿蒙薄壳
   ├─ 局域网 ─► 本机转发层 ─► 127.0.0.1:3094（监听不动，加 --trusted-host）
   └─ 外网   ─► natapp 新隧道 ─► 127.0.0.1:3094
```

1. **通道**。监听仍钉回环：直接改绑 LAN IP 会让启动器探活、面板守护与
   `web-url.txt` 这些回环消费者失联，且双网卡的 DHCP 地址会变。用 Windows
   自带的端口转发（`netsh interface portproxy`）对局域网开口，防火墙只放行
   专用网络；宿主加 `--trusted-host`（各局域网 IP 与 natapp 域名；
   `start-v5-web.ps1` 的 `@args` 已可透传）。外网接 natapp 新隧道。首版不设
   `--public-url`（见「本地现状」），二维码登录因此暂不可用，用「申请配对」
   登录。
2. **真机首测**。通道一通即在 Mate 70 Pro 上验四件事：Gaea 前端在华为浏览器
   能否完整运行；「添加到桌面」是否独立窗口；是否自弹键盘；440px 布局。
3. **手机 UI 修补**。按上游验收线逐面板修，文学会话头先行。
4. **App 形态**。PWA 够用就停；要自动切换内外网、常亮、本地通知，再上鸿蒙
   薄壳（需装 DevEco Studio 并注册开发者账号）。推送替代：
   `@goodandready/dsh-plugin-notify` 的 IM webhook，或壳内长连接加本地通知。

安全边界：只暴露主实例 3094，红队 3096 永不外露；外网入口用独立域名；不在
前置层加口令；手机丢失后在「远程连接」面板的设备管理里远程退登。

## 决定记录（2026-12-19 晚）

用户拍板：「按你的建议来，做好计划，我们下个会话开始。」施工计划见
`docs/gaea-mobile-app-plan-2026-12-19.md`。

1. App 形态：自研（薄壳 + 手机布局），不二开社区插件。**已定。**
2. natapp：采纳，由用户在控制台给本机新开一条独立域名的隧道，authtoken 放
   本机不入库的配置。**待用户操作。**
3. 重启 3094：计划阶段 1 开工时由用户口令。**待口令。**
4. 手机端是否照常显示文学板块：默认照常显示、沿用板块现有的秘密保护，用户
   另有指示再改。

## 未核实项

- natapp：是否透传 `Host` 头（决定 `--trusted-host` 的填法）、是否有浏览器
  拦截页（OA 文档提到过 `ngrok-skip-browser-warning` 一类的中间页）、所选
  套餐是否支持 WebSocket。OA 案例的 `wss://` 在用，可作旁证。
- 纯血鸿蒙真机：ArkWeb 内核版本（6.x 上是否高于 114）、「添加到桌面」的
  独立窗口行为、键盘是否自弹、调试证书有效期。
- 绘梦、模型中心的手机宽度表现；其余自建面板未逐个截图。
- 「同类软件」一节的条目来自子代理调研，未逐条复核。

## 顺手发现

- `dsh-mobile-plugin` 今天的卸载以 exit 1 失败（市场日志 14:08：「remove
  failed (exit 1) but the package is gone from disk; reconciled manifest lists
  to match」，结尾 `MUTATION_FAILED`；报错文本指向拉取
  `dsh-mobile-tailcat-darwin-arm64` 平台包）。
  `home/profiles/web/package.json` 已回到提交态，`pnpm-workspace.yaml` 留下
  11 行孤儿放行项（`dsh-mobile-tailcat-*@1.1.14` 六个平台、
  `dsh-mobile-shell-*@0.1.3` 五个平台）。未改动，提交前还原或知情入库。
- `home/profiles/web/.dsh-mobile-ota/` 是 12-13 首次试装留下的空目录。
- V4（`C:\AI\wubigrok`）没有可蒸馏的手机 / 远程件。

## 参考来源

★ 为主代理亲自打开核实，其余为子代理报告给出的来源。

- ★ 上游包内文档：`deepseek-harness/packages/client/remote-connection/README.zh.md`、
  `packages/bundle/web-app/README.zh.md`、`docs/user/guide/public-deployments.zh.md`、
  `packages/client/ui-layout/README.zh.md`、`.agents/skills/dsh-responsive-ui/SKILL.md`
- ★ <https://github.com/deepseek-ai/deepseek-harness/discussions/13724>
- ★ <https://github.com/WNLUO/dsh-mobile-plugin>（含 `docs/remote-computer.md`）；
  ★ <https://registry.npmjs.org/dsh-mobile-plugin>
- ★ <https://registry.npmjs.org/@goodandready%2Fdsh-plugin-notify>
- ★ <https://en.wikipedia.org/wiki/HarmonyOS_5>
- <https://developer.huawei.com/consumer/cn/doc/harmonyos-faqs/faqs-arkweb-152>
- <https://developer.huawei.com/consumer/cn/doc/harmonyos-references/ts-basic-components-web>
- <https://github.com/Richard1037/harmonyos-sideload-guide>
- <https://docs.openclaw.ai/gateway/remote>
- <https://opencode.ai/docs/server/>
- <https://qwenlm.github.io/qwen-code-docs/en/users/qwen-serve>
- <https://github.com/tiann/hapi>、<https://github.com/slopus/happy>
