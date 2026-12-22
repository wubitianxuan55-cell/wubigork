# Gaea V5.0.14 发布记录（2026-12-22）

发布线自 V5.0.13（2026-12-20 发版）继续在同一分支施工，本版收口。主题三个：**模型中心的本地
引擎扩容**（llama 引擎接入、Breeze TTS 进托管位、qwen4 换无限制版）、**手机端两壳并进**
（鸿蒙壳推送更新与蒸馏批、安卓壳重启并完成功能补齐）、**对话路由与语音的收口**（自托管路由
占位鉴权规矩、语音输入输出接本机模型）。收敛期口径不变：新增方向只有用户点名的「本地引擎」
与「手机端」两个，其余是缺陷修复、守门与记档。

## 手机端（两壳并存：鸿蒙壳是发布线，安卓壳是免审核自更新的另一条腿）

- **公网 IPv6 直连**（`005d59b` + `d4be29f`）：入口 `https://wudesk.dns.army:8443`（这条线路
  上游封了入站 80 / 443，抓包钉死），Caddy 只读证书文件，证书走 DNS-01（acme.sh + dynv6，
  每日任务续期）；壳 1.4.1 三基底竞速 局域网 → 直连 → 隧道；明文 HTTP 版否决（令牌裸奔、
  非安全上下文麦克风不可用）。环境事实见 `docs/gaea-mobile-shell-build.md`「壳 1.4.0」。
- **鸿蒙壳推送更新打通**（`525468b` + `4f1f5a9` + `5381169`）：走 AGC **指定设备发布**——
  发布证书 + 设备 Profile 办齐（个人账号实际能建，官方文档说「仅企业」与页面不符），发版一条
  命令 `scripts\publish-mobile-shell.ps1`（签名 → 清单 → 华为验签工具），宿主两条匿名分发
  路由；真机 1.5.0 → 1.5.1 应用内更新验过。硬期限：版本自安装起 90 天失效，**2027-03-21 前
  要再发一版**；设备 Profile 2027-06-21 到期。
- **鸿蒙壳蒸馏第一批（壳 1.6.0 / 1000009，`3196aa7` + `c893b71`）**：上游手机行为生效（UA 补
  `Android`）、离桌提醒（长时任务 + 本地通知 + 点通知回会话）、下载存图库、外链外送、「连不上」
  卡重试；桌面／手机分树入库。调研与取舍 `docs/gaea-mobile-distill-2026-12-21.md`。
- **「应用已过期」事件收口**（`e288c52`）：市场安装记录被应用市场周期复验，隧道断档时判决骑
  记录判「过期」拦启动；恢复 = 卸载 + 全新侧载（配对自动续上），预防与机制进手册
  「指定设备发布 › 排障」。
- **安卓壳重启 + 功能补齐（1.5.2 / 1000012，`3a64c72` → `6c1541b`）**：12-21 做成并真机验过
  （卓易通收自建 APK、应用内自更新免审核免商店），当晚暂停；12-22 用户令重启，把鸿蒙壳功能面
  对齐——离桌提醒全链、界面包本地复用、开机片随包原生播、系统条随页面主题色、图片/视频下载
  进图库（MediaStore）、纯蜂窝跳局域网探测、返回到根退后台。三个实现坑与「iphlpsvc 空闲停机
  带走 portproxy 监听（行在监听死）」的跨设备疑团都当次钉死并记档（手册「安卓壳」节重写）。
  模拟器（logcat/CDP）+ 真机双端验收，手机卓易通现装 1.5.2。
- **LAN 入口的新症状行**：portproxy 行在但监听死（`setup-mobile-lan.ps1 -Check` 探 no-conn）
  = iphlpsvc 停机所致，管理员重跑脚本重建即愈——手机安卓壳与模拟器同晚「LAN 探不到」即此。

## 模型中心：本地引擎扩容与路由修复

- **自托管路由占位鉴权规矩**（`3ed48c0`）：自托管 openai-completions 路由必须带占位
  `headers: { Authorization: 'Bearer local' }`（引擎不校验）——修「No API key for provider:
  whirl」；`check-patch-yaml` 末段守这条，负向自测 `scripts/check-patch-yaml-selfhost-neg.mjs`；
  验路由一律 `scripts/route-probe.mjs`。
- **whirl 思考模型声明推理档**（`62ce6f0`）：修「does not support reasoning effort high」——
  手写模型条目不声明 `reasoningEfforts` 就按非思考模型对账；思考模型配
  `qwen-chat-template`。声明 off 受支持后 whirl 默认会话不思考，文学绑定钉 high 照旧思考。
- **Breeze TTS 进引擎托管位**（`7d70e70` + `ea9cb07`）：不再常驻——模型中心「引擎管理」第三张
  托管卡，默认不跑、用朗读前点启动（约 8 秒 / 约 4 GB）；停着时朗读按钮不出现。共用生命周期核
  `engine-proc.js` + `breeze-proc.js`（whirl / comfyui 是旧的同构拷贝、待迁未立项）。
- **llama 引擎接入**（`5509ec9` + `b2f8eb0` + `20e9d74`）：托管卡（engine-proc 核上的首个新
  规格 `llama-proc.js`）+ 对话路由；引擎升 b13598（qwen4 支持上游已合）；qwen4 换**无限制版**
  （HauhauCS Aggressive Q4_K_P 42.8 GB，官方 UD-Q4_K_M 老版按用户令删除）；上下文 256K
  （f16 KV 不降质最大安全档）；旗面 A/B 赢家 `-cram 0 -ub/-b 2048` 进基参。内存账：qwen35 可与
  whirl 同跑，qwen4 独跑（先停 whirl）。本地引擎纪律：**默认不跑、验证完就停**。

## 语音（2026-12-20 发版后接本机模型，`0c03277` → `a8f2c3b`）

四道令定界线：**编排只用上游件，Gaea 只做一座桥**——识别 = 上游本地 `sensevoice-local`，
朗读 = 上游朗读 bundle → 桥 `plugins/gaea-speech`（约 390 行，只按上游 `SynthesisProvider`
契约把本机 Breeze 登记成 `breeze-local`）→ 本机 Breeze。`check-patch-yaml` 钉四条（两个上游
语音 bundle 在、识别合成钉本机且云端行禁用、自建语音件只许这座桥、桥必须是桥）。内置浏览器
实测输入输出都通；桥冒烟 34 项；探针 `scripts/speech-probe.mjs`、`scripts/breeze-timing.mjs`。

## profile / 基础件（`63319f4`）

- **dsh-boot-suite 2.16.19 → 2.16.20、dsh-genui 0.18.2 → 0.21.0**（12-21 在途升级，热重载起
  已在 3094 真实跑两天，守门钉版同步）。
- **用户经设置面改的板块绑定随包入库（点名）**：chat → `xai / grok-4.7`（推理档 high）、
  wenxue → `llama / qwen4`——都是用户在设置面亲手改的现行状态，本次按惯例入库。
- 守门与工具：`check-patch-yaml` 钉语音四条 + 自托管占位头（负向自测）、`check-mobile-entry`
  第 9 / 10 / 11 条（.app 出包链、安卓壳边界、指定设备发布）、`scripts/stage-hunks.mjs` /
  `stage-lines.mjs`（同树并行会话按块/按行精确暂存）、`scripts/memory-look.ps1`（内存只读
  诊断）。

## 使用注意

- **3094 现状**：2026-12-21 13:44 重启后一直在跑，本线的宿主半边（llama / Breeze 托管、路由
  声明、模型中心面板）都是热重载生效的现行状态；本包升版里只有 ACP 席 `clientInfo` 的版本号
  属宿主半边，下次重启才报 5.0.14。
- **xAI 订阅凭据**：`home\xai-oauth.json` 的 access 约一小时过期，宿主内每 60 秒自动续（刷新
  失败静默）；TUN 网络抖动会让它连续失败、过点后自愈。`acp-seat-models`（verify-all 第 19 步）
  对这个凭据敏感——verify-all 红在「订阅 OAuth 不在位 + 目录缓存陈旧」时先看这个文件（有
  refresh 在位即可走插件同款 token 端点续上，refresh 会轮换、须把新的写回）。
- **手机端现状**：鸿蒙壳 1.6.0（指定设备发布侧载）+ 安卓壳 1.5.2（卓易通侧载）都在机上，两壳
  各源各配对；安卓壳在家的 LAN 源已配对，直连/隧道源未配（需要时配对页申请 + 桌面批准）。
- **发版后补修线不升版、只重导发布件**（口径同 V5.0.10 / V5.0.11 / V5.0.13）。
- 语音的「未核」：真实录音、人耳听感、手机壳的麦克风与朗读。安卓壳「未验」：蜂窝跳过的提速、
  手机通知实发、直连源配对。

## 主要提交（9c3223f..HEAD，36 个）

- 手机直连：`005d59b` feat + `d4be29f` feat（8443 收口）；壳推送更新：`525468b` + `4f1f5a9`
  feat；安卓壳做成：`3a64c72` feat；蒸馏批：`3196aa7` feat；安卓壳功能补齐：`6c1541b` feat；
  应用已过期 docs：`e288c52`
- 模型中心：`3ed48c0` fix（No API key）、`62ce6f0` fix（推理档）、`7d70e70` feat（Breeze
  托管）、`5509ec9` feat（llama）、`b2f8eb0` chore（qwen4 删老版）、`20e9d74` feat（256K）
- 语音：`0c03277` chore(guard)、`dca8e71` chore(profiles)、`b10a130` feat（桥）、`e9bb9e4`
  test、`7c1aac2` / `f72b1da` docs、`9b16cb7` / `a8f2c3b` chore(scripts)
- profile / 工具：`63319f4` chore(profiles)（升级 + 绑定）、`0f0021f` / `4e94cf9` /
  `9d35d19` chore(scripts)、`4210f0b` / `0a01423` / `5c0dde1` / `aee0fdd` / `43a0135` /
  `5381169` / `c893b71` / `b4f0d1e` docs
- 升版：`9a7b3fa` chore(v5)；本次 docs 提交的哈希见 zip 档案注释与 PACKAGE-INFO（导出点 =
  最终 docs 批）
