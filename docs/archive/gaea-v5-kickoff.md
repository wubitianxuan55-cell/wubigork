# Gaea V5 开工单（下个会话用）

> 2026-12-12 收尾时写。计划已定，下个会话从这里开工。
>
> **2026-12-14 更新**：本页是 M0 的开工单。M0 至 M5 已落地（执行中 M6 用在「插图与产物」、M7 用在「长期记忆」），下面的内容只作历史参照。下个会话的开工点改为两份文档：升级 `gaea-v5-base-upgrade-rc2-2026-12-14.md`、对齐 `gaea-v5-v4-parity-2026-12-14.md`。拍板以系统性规划 §0.1（现为 23 条）为准。

## 先读这三份

1. 本页。
2. 长期计划 `gaea-v5-longterm-plan-2026-12-12.md`（v0.2）：分期、M0 清单、止损点。
3. 系统性规划 `gaea-v5-system-plan-2026-12-12.md`（v0.12）：先看 §0.1 拍板栏（18 条），其余按需查。

隔离契约在 `C:\AI\Gaea\README.md`。

## 铁律

- V5 的数据家是 `C:\AI\Gaea\home`。不带 `DSH_HOME` 不跑 dsh，会落到官方桌面的 `~\.dsh`。不用 `setx`。端口 3094。
- 不动这些：V4 主树 `C:\AI\wubigrok`（里面有与本线无关的未提交改动）、装机位 `C:\AI\gaea-app`、编程板块 `C:\AI\dsh`、官方桌面 `~\.dsh`。
- 克隆树 `C:\AI\Gaea\deepseek-harness` 只当参考读，不构建、不改。
- 上游插件不改，定制只落在 Gaea 自己的插件里。
- 每条新拍板都跟一句我的看法。短句有歧义时，先复述一句口径再动手。

## 开工先确认两句

1. **CAD**：用户原话「CAD 是否不真的丢弃」。我按「保留，并入造价预设」理解，对吗？
2. **系统提示词**：我理解四个预设都重做，聊天预设明确在内，对吗？

## 起手三步（M0）

1. **装基座**：用 npm 发行的 `@deepseek-ai/dsh@0.3.0-alpha.1`（`alpha` 标签），装进 V5 自己的目录，不装进克隆树。装法照编程板块的 `C:\AI\dsh\start-web.cmd`。用 `C:\AI\Gaea\start-v5-web.ps1` 起在 `127.0.0.1:3094`。
2. **装三个上游插件**，逐个确认能加载，记下各自声明的宿主版本范围：`dsh-ops`、`dsh-boot-video`、`dsh-bloom-theme`。
3. **搭最小的 Gaea 插件**：一个空的导航面板，加 `brand-gaea` 占四个品牌插槽。

然后按长期计划 §4 的 9 条逐项验证。每条记「过或不过」和证据。

## 起手就会用到的事实

- **开机动画**：`dsh plugin --profile <profile> add dsh-boot-video`，装完要完全退出再打开。Gaea 的成片和配乐要先合成一条 mp4（H.264 视频加 AAC 音频，15MB 以内），再到设置「开机动画」里导入。
- **品牌**：占 `sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.brand.mark`、`conversation.hero.frame`，profile 里不挂 `ui-brand-official`。品牌只到窗口内。
- **聊天预设**：插件清单照用 DSH 自带的，系统提示词用 persona 插件的 `complete: true` 整份换成 Gaea 的。
- **旁车**：MCP 每次调用默认 60 秒超时，长活要调大；`failOnStartupError` 改成 true。
- **命令行**：`dsh-ops` 声明支持的宿主版本不含 0.3.0-alpha.1，先实测，验不过退回 pwsh。
