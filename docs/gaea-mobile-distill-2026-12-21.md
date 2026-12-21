# 手机端蒸馏调研与第一批落地（2026-12-21 → 22）

## 背景与问题

用户令：「继续优化迭代手机端，先调研参考 dsh-mobile-plugin、dsh-go 等软件，蒸馏优点。」

此前对这两件的结论只有「采不采用」（都不采用，见 `docs/gaea-mobile-app-research-2026-12-19.md`
与 `.gaea/todos.md` 安卓壳行），这次要回答的是另一个问题：**它们好在哪、哪些优点在我们的
「薄壳 + 网页 + 上游扩展点」路线上搬得动。** 采纳结论不变——本文只管蒸馏。

三路调研由子代理只读完成（下载物一律不执行，只 curl / clone 后阅读），原始报告全文在
`docs/research/mobile-distill-2026-12-21/`：

| 报告 | 对象 | 方法 |
|---|---|---|
| `report-dsh-mobile-plugin.md` | `dsh-mobile-plugin` 0.5.209（WNLUO，MIT，约 1.1k star） | npm 取 0.1.57 / 0.4.0 / 0.5.0 / 0.5.209 四个版本的包逐文件读 + GitHub 浅克隆 + 发行说明 + 作者站点 |
| `report-dsh-go.md` | `dsh-go` 2.2.0（ccch1mneyyy，AGPL-3.0，约 68.5k star） | GitHub 浅克隆读源码与设计文档 + changelog + issue 页（全量克隆两次断线，历史级取证没做成） |
| `report-peers-upstream.md` | HAPI / Happy / OpenCode mobile / Paradev / Maude / Omnara / Claude · Codex · Cursor · Qwen 的手机面 / OrderG-X `dsh-mobile` / 上游 DSH 新动向 | 只读一手文档 |

子代理报告里驱动决策的结论，主代理复核过两条：dsh-go 鸿蒙长时任务用的是需要受限权限的
`MODE_TASK_KEEPING`（在其克隆 `app/ohos/entry/src/main/ets/runtime/ContinuousTaskOwner.ets:64`
核过）；dsh-mobile-plugin 鸿蒙版的后台 / 锁屏通知仍是它的未决 issue——**这一条只在它的
issue 页上读到，没有装它的 App 验证**。其余条目以报告自带的出处为准，未逐条复核。

## 被调研对象的关键事实

- **dsh-mobile-plugin（AI-HUB）**：宿主半边开源，手机 App 本体闭源（React Native）。走自有
  移动 API `/api/mobile/v1/*`（约 240 条路由）、项目方中继、配对票据派生的逐请求端到端加密。
  72 天发了约 200 版。鸿蒙版经 AppGallery 邀请测试分发；它的未决 issue 里有「退后台 / 锁屏时
  审批卡没有系统通知」「WebView 只加载 HTML 不加载静态资源」。
- **dsh-go**：Flutter 客户端 + 自带运行时（手机本机跑引擎）+ 给 DSH 宿主加私有 API 的 bridge。
  鸿蒙构建只能侧载、没有应用内自更新；后台靠系统短时任务，可选的长时任务「可能被系统拒绝、
  不重试」；被后台打断的一轮回来只给一行「可能已暂停」。
- **同类软件的共同做法**（出处见 `report-peers-upstream.md` §B）：离桌之后「一轮答完 / 等你
  确认」主动推送、点通知直达会话；人正看着时不提醒；短问答不提醒；「假完成」比不提醒更糟，
  所以要对着服务端确认。纯血鸿蒙没有 Web Push——凡是做离桌推送的，在鸿蒙上都靠厂商推送或
  应用自己的后台存活，没有现成答案。
- **上游 DSH**：没有官方手机端（讨论 #13724 无人回应）；rc.3 / rc.4 的变更与手机无关。
- **上游的一个缺口（鸿蒙专属，本批绕过了）**：`isMobileDevice()`（`dsh-client-ui-primitives`
  的 `focus.ts`）是写死的 UA 正则 `/Android|iPhone|iPad|iPod/i`，不认 OpenHarmony。它管着
  输入条不自动聚焦、发送后收键盘、模型选择器手机档等一整套「手机行为」——鸿蒙上全没开。
  `readBrowserUserAgent` 也不认 HarmonyOS 平台。值得报上游；上游修了之后，壳 UA 里补的
  `Android` 标记可以撤。

## 真机基线（定范围之前先量）

| 事实 | 怎么量的 |
|---|---|
| 一进会话板块软键盘自动弹出，发送后不收，答正文被挤在输入条上面那一条里 | 壳 1.5.1 上进「聊天」、点快捷块发送各拍一张 |
| 壳退后台后网页是冻着的：服务端 1 秒答完的内容，压后台 6 秒回来还没显示，回前台要重连补数据 | 发完立刻压后台，按页面上的「已完成，用时 7 秒」对时间 |
| 会话开始后模型档显示成带角的图标是「进行中」的正常态，不是缺陷 | 不压后台的对照组同样如此 |
| 发布包没有调试口（DevTools 只在 Debug 包开） | `forward` 取不到 target |

## 平台事实（实验钉死，决定通知方案）

实验包：页面每 2 秒经 console 发一拍心跳，壳记日志；退后台时交替「不挂 / 挂」长时任务。

| 条件 | 后台 62 秒内的心跳 |
|---|---|
| 不挂长时任务 | 只有 1 拍，还是回前台那一瞬间补的——**页面 JS 退后台立即冻结** |
| 挂 `DATA_TRANSFER` 长时任务 | 30 拍无空洞，console 照常回传——**页面照常运行** |

附带踩到的坑（都已落进代码注释）：长时任务类型要先在 `module.json5` 的 ability 上声明
`backgroundModes`，否则 `startBackgroundRunning` 报 `9800005 bgMode is invalid`。

## 蒸馏清单与取舍

「搬」的判据：在手机上对用户有价值、在我们的路线上搬得动、不与既定边界冲突（不自建移动
API / 中继 / 推送服务，不原生重写板块，编排只用上游件）。

### 本批已落地（壳 1.6.0 / versionCode 1000009，2026-12-22 真机验过）

| 优点 | 出处 | 我们的处置 | 真机证据 |
|---|---|---|---|
| 手机上不自动弹键盘、发送后收键盘 | 上游自带的手机行为，鸿蒙没开 | 壳 UA 后缀补 `Android` 标记（默认 UA 原样保留），上游整套手机行为即生效 | 进「聊天」不弹键盘；发送后回答在整幅屏里流 |
| 离桌提醒：一轮答完 / 在等你确认 | Claude Remote Control、HAPI、Happy、OpenCode、Maude、dsh-mobile-plugin、dsh-go | 网页侧 `client/mobile/shellBridge.ts` 读上游现成的 `sessions.list`（每行 `running`）与 `uiSession.pendingInteractions`，经 console 报给壳；壳只在「有会话在跑」时为退后台挂长时任务，事件到来发本地通知 | `busy 1→2 → continuous task started → busy 2→1 → notification posted: 回答完成` |
| 点通知直达会话 | OpenCode 深链、HAPI | 通知的 WantAgent 带 `sessionId` → Ability → 页面 `uiWorkspace.openSession` | `open request handed to the page`，屏幕落在那一轮的回答上 |
| 在场不提醒、短问答不提醒、同一会话不重复响 | Claude（在场抑制）、HAPI、OrderG-X（30 秒门槛）、OpenCode（防假完成） | 前台一律不发；退后台不足 3 秒不发；一轮不足 10 秒的「答完」不发；同一会话的「等确认」两分钟内只报一次、通知 id 固定成原地更新 | 短问答与在场不报在真机见过（`turn finished too fast to notify`）；去重是 23 秒里叠了三条同名通知之后补的，**补后未在真机复验**（只有冒烟） |
| 下载要有着落 | dsh-mobile-plugin 的产物打包、HAPI | 壳接管 `WebDownloadManager`：图片 / 视频走「保存到图库」安全控件，其它文件走系统保存面板 | 绘梦点「下载」→ 636 KB PNG → `download saved to gallery` |
| 外链交给系统浏览器，不把 Gaea 页面顶掉 | 各手机客户端的通行做法 | 开 `multiWindowAccess` + `onWindowNew`（站外 → 系统浏览器）+ `onLoadIntercept`（当前视图的整页站外跳转同样外送，重定向不拦） | **未经真机外链实测**（见「未核实」） |
| 连不上要说人话、给重试；手动重连入口不撤 | dsh-mobile-plugin 的连接自检、dsh-go 的教训 3 | 主文档加载失败盖「连不上 Gaea」卡 + 重试（重探基底并重载）；失败态系统栏上浅色 | 飞行模式冷开出卡（`page error -106`），网络回来点「重试」载入首页（手册验收表） |
| 迭代环 | — | 发布签名的 HAP 可 `hdc install -r` 直接覆盖装机（同签名、配对保留），不必走应用市场 | 本批十余次装机 |

### 下一批候选（按手机上的价值排序，未立项）

1. **生物锁**（指纹 / 人脸开壳）：持有 cookie 等于本机 shell，手机丢了就是一扇没锁的门。
   Claude 的 Trusted Devices、dsh-go 的 HUKS 密钥库是先例。需要一个开关，所以连同第 2 条做。
2. **设置面「手机」区**：按事件开关提醒（dsh-go 的分事件开关）、常亮策略、字号。桥已是双向的
   （壳 → 页面 `window.__gaeaShell.emit`），缺的是上游设置页里的一个分区。
3. **深链 `gaea://`**（dsh-go「处处可深链」、OpenCode）：让别的应用和 IM 消息里的链接直达板块 / 会话。
4. **面板内切页入网页历史**：返回键在绘梦 / 模型中心 / 工具箱等的二级页上会直接退出应用（已知，
   阅读室已自行入历史）。
5. **宿主侧 IM 提醒**（OrderG-X `dsh-mobile`、`@goodandready/dsh-plugin-notify`）：壳被杀、
   手机不在身边时仍可达。需要你提供机器人 webhook，属于对外的事，不替你定。
6. **回前台的诚实提示与手动重连入口**（dsh-go「可能已暂停」）：量清上游重连耗时后再做。
7. **在通知里直接批 / 拒**（Maude、HAPI）：要宿主暴露应答接口，先看上游审批卡的扩展点。
8. **触感语法**（dsh-go 按事件分节奏）：桥上补一类消息即可，小件。
9. **系统级定时提醒**（dsh-go 的 `reminderAgentManager`）：自动化任务到点提醒，进程被杀也响。
10. **流式渲染性能**（dsh-go 的帧合并、尾部修复）：先量上游前端在手机长回答下的表现，再决定动不动。

### 明确不搬

- **自有移动 API / 中继 / 逐请求端到端加密**：我们持有的是上游的配对 cookie，通道是直连 IPv6
  + 隧道，都是 TLS；再造一套协议就是第二个控制面。
- **把引擎装进手机**（dsh-go 的本机运行时）：方向是薄壳。
- **排队插话 / 转向**：上游输入条已有队列与转向。
- **离线发件箱**：所有产品都不做。
- **实时数据的服务卡片**：鸿蒙上做不了。
- **APK 增量更新**（dsh-go）：我们走 HAP 发布清单 + SHA256，已经有。

## 顺手修掉的

- `scripts/panel-smoke/all.mjs` 里一行行尾注释把同一行的 `['feedback.mjs', []],` 吞掉了——
  全量冒烟里反馈面板那个场景早就不在计划里。已恢复进计划（单独一行）。

## 未核实

- 外链在真机上的实际跳转：没有现成的链接触点可点；逻辑已编译，`multiWindowAccess(true)` 开启后
  同源加载回归无异常。依赖弹窗回传的网页登录（OAuth 弹窗）在壳里因此不成立——账号登录在桌面端做。
- 非图片下载（系统保存面板那一路）没有现成入口可点，未经真机实测。
- 通知去重（同一会话的「等确认」两分钟内只报一次）：修前在真机上叠过三条，修后只有冒烟，
  真机没再触发多步审批。
- 发布包上没法自动打字（`uitest uiInput inputText` 打不进 WebView），所以后台提醒用的是首页
  快捷块（填进输入框）起的会话；键盘行为是截图核的——点输入框让键盘真实弹出、发送后收起。
  真实打字的流转没有自动化验证。
- 长时任务被系统「低速传输」判定提前收走的阈值：长时间没有流量的工具轮（如几分钟的静默构建）
  可能等不到提醒，届时不报、不出错。
- dsh-mobile-plugin 鸿蒙版的情况只来自它的 issue 页。
