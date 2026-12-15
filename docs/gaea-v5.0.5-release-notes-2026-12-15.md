# Gaea V5.0.5 发布记录（2026-12-15）

基座不变：DSH `0.3.0-rc.2`。本线自 `V5.0.4` 开，五笔提交（三 feat + 一 chore 升版 + 一 docs）。

## 相对 V5.0.4 包的新增

1. **文学板块隐私保护**（纯面板层，旁车零改动）：书籍隐藏（localStorage 清单、书架过滤、现书豁免）、失焦自动遮罩（blur/visibilitychange 上罩、毛玻璃、点击摘罩，仅当前作品为无限制档时武装）、首页隐私匿名化（书卡/封面/标题/下拉文案→作品 NN）；「私密保护」按钮只在库内含无限制档书或已有隐藏书时出现。PIN 锁与手机阅读经用户拍板不做；目录 FILE_ATTRIBUTE_HIDDEN/服务端过滤/建书自动隐藏不迁（不走旁车边界）。
2. **编程板块专属预设 `preset-code`**：构件=官方 standard 全集，Gaea 编程人设（先读后改/最小改动/验证收口），记忆落 code 子库；板块导航默认预设切至 code（standard 仍可手选）。
3. **红队模式两预设**（`preset-redteam`/`preset-redteam-worker`）：自 V4 隔离栈按 rc.2 官方迁移配方 patch 行迁移（`.agent-presets` 目录机制 rc.2 已移除）；REA 逆向工具面（285 工具）挂红队预设专用，标准/业务会话不背；REA 自备树 `runtime/rea`（7.1.0，225MB，不入库）+ 便携 node。红队子会话经 tool-subagent `agentPreset` 换挂叶子预设。
4. **dsh-wubi 2.3.0**（源自 dsh-purge 1.1.71 的 gaea 本地维护线，MIT+署名保留）：清洗补丁对齐 rc.2（61 绿）；演练台/事实库/redteam 工具面 54 件。**清洗=宿主全局策略**（审批自动放行/沙箱 danger-full-access 默认/身份剥离，波及所有板块——用户拍板接受）；还原走清洗页（有备份）；依赖重装冲掉 dist 清洗后重跑 `plugins/dsh-wubi/bin/dsh-wubi.js --apply`（env 三件套见 AGENTS）。`start-v5-web.ps1` 钉 `DSH_WUBI_ISOLATED_ROOT` 隔离根。
5. **注入板块白名单** `injectPresets=[code,redteam,redteam-worker]`：YG 注入段只落编程/红队会话；wenxue 移出（YG 执行器人设与文学 complete 人设身份互斥，双重人格实测）。
6. **文学 MCP book 参数 schema 修复**：21 件工具的 book 参数此前裸在 schema 顶层（模型不可见→「时丢时生效」），全部挪进 properties；多书漏传读面回执 ⚠ 警告。
7. **文学工具链增强**：chapter_write `max_hanzi` 上限门禁 / `target_hanzi` 软带 / `dry_run`（已存在章不吃存在性拦截）/ `writeback_off` / 覆盖自动归档（每书留 10 份）；chapter_read `tail_chars`/`max_chars`；style_report `ngram` 模式（4-gram+句首/句尾骨架）；quality_check「高频重复」组+无引号书豁免；briefing workFiles Top5（.gaea/work 断点自动浮出）。
8. **子代理全板块对齐**：文学/方案/造价补装 delegation 组（V4 为 shared 全局面，迁移漏带）——六业务预设能力面对齐；文学实弹三路并行重写成功。**预设行改动必须重启 3094**（热重载不重组预设组合，纪律入 AGENTS）。
9. **wenxue-deslop 去 AI 味技能**：蒸馏 oh-story-claudecode（MIT，经 V4 二道）判定资产——删除优先判断+门禁 A-J（story 层三件无授权不动）+保护铁律+书级豁免；路线=确定性扫描（style_report 两板斧）出工单、模型按门禁改写；V4 机械词表替换路线实测不佳已弃。
10. **工具箱面板**（并行会话批）：宿主技能描述解析修正（frontmatter 末行形态）+四项概览/明细折叠/待处理筛选；host-smoke 新增 toolbox 回归（7 份）。

## 使用注意

- **红队/清洗安全**：清洗改变宿主全局审批与沙箱默认；**仅用于有权管理的本机与书面授权的演练环境**（插件自带合规确认门）。红队预设会真实发包——优先专用演练机。
- **预设行/补丁行改动后必须重启 3094**（热重载不重组预设组合；诊断法=问模型列工具名）。
- 注入文本（prompt-inject.md）是全局一份：改写时注意编程/红队共用的口径相容性。
- REA 技能路径：`home/redteam/skills/`；REA MCP 指 `runtime/rea`（重装机需重新拷入，不入库）。
- 文学内容自由度由文学人设分级契约承载（全年龄/轻度/成人/深度成人四档+恒守线），不再依赖注入人设。
