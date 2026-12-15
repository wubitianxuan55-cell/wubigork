# Gaea V5 待办

| 状态 | 任务 |
|---|---|
| ✅ | **基座升 `0.3.0-rc.2`**（2026-12-14 完成，分支 `V5.0.4`）：断点 0，fork diff 恰为版本戳；豁免表补 rc.2 两条、清两条过期键（宿主判定实证）；十步干净树 + worktree 走查 + 主树切装双冒烟 + 3094 真机复走全绿（详见 progress 同日条目）。长期计划 §5 止损线首次计量：修复耗时≈当天会话内完成 |
| ⏳ | **V4 → V5 功能对齐（当前头号任务）**（2026-12-14 用户：「继续完成 V4 功能的移植，先对齐后再优化」）：活清单 `docs/gaea-v5-v4-parity-2026-12-14.md`，做一项改一项状态。~~文档工具族~~ **✅ 2026-12-14 整族完成**（15 件三旁车，见 progress 同日条目）；~~本地识图 vision / cad_ask 视觉问答 / 方案语义检索~~ **✅ 2026-12-14 完成**（能力消费接线，embed/rerank 绑定在模型中心绑上即亮）；~~浏览器与电脑操控~~ **✅ 2026-12-14 完成**（电脑操控=官方 ui-cua 内置件启用实弹在位；浏览器操控=无现成件不自研等官方/市场，交互由 cua 兜底）；~~文学隐私保护~~ **✅ 2026-12-15 完成**（纯面板层三件；PIN 锁与手机阅读经用户拍板不做，见 progress 同日条目）；~~编程专属模式 + 红队模式 + wubi 插件~~ **✅ 2026-12-15 完成**（preset-code + preset-redteam/worker + REA 自备 285 工具 + dsh-wubi 2.3.0 清洗对齐 rc.2——61 绿，见 progress 同日条目）；下一块=**产物页四件**（版本时间线/验收驳回标记/打包下载/证据卡列表与回滚）；其后=待核清单逐项；部分=产物页四件、绘梦抠图扩图、模型中心 llama / strata 托管。对齐做完之前不优化、不做界面重设计 |
| ✅ | **方向评估与拍板**（2026-12-14，用户问「继续 V4 还是转向 V5」）：结论=转向 V5、V4 转维护；三条拍板——V4 / V5 两库各自独立不同步、微信助手不要（社区有更好的）、V4 后期可能退役。同日只读预检升基座（alpha.1 → rc 预期零代码断点）；两份新文档 + 规划与规则文件修订 + README 对齐现状，均未提交 |
| ✅ | **发版 V5.0.3**（2026-12-14，用户令）：升版（分支名 / 发布线 / 三面板版本字样）→ feat 批 `d9cdc3e` + docs 批 → 主树全链与干净树验证 10/10 全绿 → `releases/V5.0.3/` 导包（zip + SHA256SUMS + PACKAGE-INFO + 发布记录）→ 推 v4-origin。V5.0.2 远端仍停在它的包提交 939e15d；本地 V5.0.2 分支多一笔未推的 20c25b5（已含在 V5.0.3 里） |
| ✅ | **修「新建会话失败」+ 审计查缺补漏**（2026-12-14，用户报障）：根因=`dsh-ops` 被打开（插件页回写的尾部行 `disabled: false` 盖掉挂起行，且 `compatibility.json` 给了版本豁免），0.5.7 未适配宿主 0.3.0，会话作用域里它自己抛 `Publication lifecycle cleanup failed` 把创建打断——09:48 后新建的 8 个会话全是三条头记录的残缺会话。修复=删尾行（补丁热重载即生效，未重启；在原工作区实建新会话验证通过）+ **摘掉 dsh-ops 豁免**（宿主自己的兼容性预检实证会强制禁用它）。次生缺陷同批修：DeepSeek 账号目录把 `deepseek-chat` 换成 `deepseek-v4-pro`，chat / 方案 / gaea-test 的绑定是死绑定（新会话「请选择模型」）→ 数据改指 `deepseek-v4-pro` + 预设绑定目录闸（跳过并告警）+ 模型中心绑定体检（面板告警 / 路由条 ⚠ / 保存拒死绑定）+ 补丁校验三道守卫（沙箱负向 8 用例）；`check-patch-yaml` 改按脚本根取路径（原先干净树验证验的是主树）+ 去掉 `!!js` 告警噪音；清空目录 `plugins\brand-gaea`；新增宿主冒烟 `modelcenter.test.mjs` 24 项、面板冒烟绑定页 35 项。校验链全绿（宿主冒烟 167 / 面板冒烟 205 / 记忆 65 / Go） |
| ✅ | **并插件合并审计**（2026-12-14，用户问「昨天完成的插件合并有没有问题」）：`preset-model`→模型中心无缺陷；`gaea-imagegen`→绘梦工具面丢 Key（401）已修；桌面端客户端半边 4 处（内嵌片头工厂求值不隔离会全灭 / inject 重复 / window 中转 / 死代码）已修；桌面端宿主半边——**图标链接一直 404**（页面头与清单写 `./gaea-icon-256.png`、路由是 `/gaea-desktop/icon-256.png`，自建包起就错配）、防再冲抛错会拖死整个插件、删光片子会复活、片头激活晚到、服务缺席导出 500、空家撤回 500——全修；新增守卫：面板冒烟「内嵌片头活着」、宿主冒烟 26→52 项、`check-panel-bundles` 内嵌件漂移核对。校验链全绿 + 热重载后真机核对过。已随 `d9cdc3e` 入库（V5.0.3 线） |
| ⏳ | `dsh-ops` 0.5.7 要不要从装机清单里卸掉：仍随 V5.0.3 包（依赖与 bundles），补丁里挂起、宿主预检强制禁用；上游出适配版前别启用、别给豁免 |
| ✅ | **子代理「无法使用」排障 + 全板块审计**（2026-12-15，用户问「其它板块有没有类似情况」）：两层根因——①历史缺口（wenxue/proposal 承诺了子代理但预设从未挂派发工具；**造价经用户质疑查实也是缺口**：V4 子代理是 shared 全局面，V5 漏带，非「一致」）已全补；②热重载不重组预设组合（delegation 进 patch 后新会话仍缺工具）——干净重启即通，**纪律入 AGENTS：预设行改动必须重启 3094**。文学会话实弹：subagent/subagent_fork 在列、真派子代理返回「好」。六业务预设（standard/code/cost/proposal/wenxue/redteam）子代理能力面全部对齐 V4 |
| ⏳ | **文学工具链欠账**（2026-12-15 用户《日本之家》大修会话三批报告，第一批 `C:\AI\tuwen\日本之家\.gaea\work\软件不足与建议\`、第二/三批 `.gaea\work\大修\`；已修见 progress 同日五条目）：~~A1 book 参数 schema 错位~~✅、~~A2 多书漏传读面警告~~✅、~~①子代理派发装配~~✅、~~max_hanzi 上限门禁~~✅、~~dry_run 落盘前看数~~✅（含 W-01 干跑×存在章）、~~覆盖自动归档~~✅、~~style_report ngram~~✅、~~quality_check 高频重复组~~✅、~~briefing workFiles~~✅、~~E1/E 技能注记+截读~~✅、~~G 无引号书豁免~~✅、~~target_hanzi 软带/writeback_off~~✅、**第四批**（续批 16 主题）~~W-02 content_path+wenxue_count~~✅、~~W-04 口径改名 nonSpaceChars~~✅、~~W-05 观测键 didWriteback:false~~✅、~~W-06 number≡path 闸~~✅、~~R-01 prevTail=0~~✅、~~W-07 回执 book/root/absPath~~✅、~~T-01 task_kind=rewrite~~✅、~~R-03 干跑接口预览~~✅、~~Q-02 复写豁免掩码~~✅、~~D-01 SOP 同步~~✅、**第五批（2026-12-15 欠账一次清账）**~~D-patch 增量接口 wenxue_chapter_patch（expectedRevision+old/new 片段+dry_run+diff，25 件工具）~~✅、~~B3 chapter_brief 单章上下文一次拼装~~✅、~~E3 briefing bookInfo 注入校验（口径行恒带+AGENTS.md 引用报警）~~✅、~~C1 禁表.md+锚清单.md 机检+style_report sentence 模式~~✅、~~D1 孤儿卡组~~✅、~~D2 角色卡滞后组~~✅、~~R-02 head_chars+summary_only~~✅、~~B2 枚举卫生（旁车链已净；glob=DSH 基座面）~~✅、~~E2 落盘降级路径成文~~✅、~~persona 工具面段同步（二十一→二十五）+守门断言~~✅。**余量只剩不改面**：R-04 grep 超长行/E-01 apply_patch 行号=DSH 宿主会话工具（vendored 基座面，章节域已有 patch/summary_only 替代）；X-03 记忆召回块样机文字=nebula-memory 第三方件；A2 原案「锚定会话 cwd」传输层不可行（mcp-client 无 roots/模板仅凭据引用/旁车 cwd=宿主根）——schema 必现+警告+回执 book/root 回显替代（已落地）。**第六批（2026-12-15 第 10–13 章续批）新增不改面五条**：S-01 cua_run_code 顶层静态 import 报错应指路 await import（DSH ui-cua）/E-02 同文件并行 edit 互踩不附当前窗（基座 Edit）/E-03 grep 不存在路径抛 rg IO error（基座 grep）/A-01 子代理长任务无进度心跳（delegation 机制）/A-02 完成通知软件块与正文回执混剪（通知格式化）——全是 DSH 基座面，记录等官方/市场。第六批已修两件+W-04 瘦身评估不做+Q-01 书数据面激活，见 progress 同日条目。待办：重启 3094 后新文学会话拿新 persona（旁车 exe 新会话即生效） |
| ⏳ | 残缺会话清理评估：`D:\新工作\2631太化南厂` 下 8 个 09:48–09:49 的残缺会话（只有三条头记录）还在会话库里——点开会自动补上模型可用，不碍事；要不要批量删由用户定 |
| ✅ | **Gaea 开机片被 node_modules 重装冲掉：恢复+防再冲**（2026-12-14）：用户导入片存在包目录 assets/user 里，重装即没（并行会话 pnpm install 冲的，非删除）；从 work/brand 源片按 M0 原 id（u-mxjvbave-1）恢复+labels.json，选片键在用户浏览器 localStorage 还活着=零操作播回；防再冲=数据家备份区+激活时单向保护（重装的两种落法才还原/有则增量备份；同日合并审计改：用户删光不复活、小文件比对看内容、出岔子只告警不拖死插件），真机实证备份落好；选片 id 不带扩展名（USER_ASSET_ID_RE 形状闸） |
| ✅ | **并插件第三轮：开机动画并入 gaea-desktop**（2026-12-13，市场件 dsh-boot-video v1.0.2）：先读 loader 源码定形（pendingQueue 全量 drain，旧「单模块」结论已修正）——源码级并入：客户端 factory 体（1962 行）内嵌为 bootvideo.client.js、宿主 apply 动态激活原包（bare import 失败回退 DSH_HOME 路径）；原包零改动降级纯库（bundles 不再列、管理器不单列、assets/转码/自检原位）。自建插件 8→7。**浏览器四点实看全过**：开机片播/跳过、主界面左栏完整、设置「开机动画」页在、自检「正常完播」 |
| ✅ | **并插件第二轮·最终版**（2026-12-13）：三库+sidepanel 还原独立；导轨并 desktop 实证不可行（官方 client loader 一份 bundle 只认一个模块注册，真机左栏消失）后用户令放弃、已还原。保留合并：brand/titlebar/feedback→desktop、preset-model→modelcenter、imagegen→dream（face:tool）。自建根级插件 12→8。坑册：客户端合并以 bundle=单模块为边界；**客户端改动必须浏览器实看再报完成**；锁变更走 pnpm lockfile-only；冒烟台 run.mjs 按 bundle require 面给基座族替身。静态+双冒烟零回归+浏览器截图验证左栏恢复 |
| ✅ | **并插件：小插件并入 gaea-desktop**（2026-12-13，用户令「不要这么多插件」）：brand-gaea/gaea-titlebar/gaea-feedback 三件并入 gaea-desktop v0.2.0（宿主=品牌三路由+反馈 API，客户端=单 bundle 三合一），自建根级插件 12→9；注册键全保留原值零迁移；接线四处收缩+脚本面七处同步；host-smoke 5/5、panel-smoke 9/9、真机提交/撤回/品牌路由全过；brand-gaea file: tgz 旧边界随之消失。未并入：gaea-imagegen（agent 作用域）、preset-model（机制件）、gaea-sidepanel（右栏容器）——同日第二轮全部并入 |
| ✅ | **全板块首页重设计**（2026-12-13，最终以 V4 工作台为基准）：造价/方案/文学入口直接进入各自真实三栏工作台或书架，不再额外造摘要页；编程保留会话工作台，绘梦为创作台，模型中心为控制台，紫灰强调色对齐 V4；Gaea 全局首页七板块可点击 |
| ✅ | **本机安装 + 干净树验证**（2026-12-13，拍板：只在本机使用+桌面快捷方式/独立窗口壳/旁车包内预编译）：桌面 `Gaea.lnk`（`install-gaea-shortcut.ps1`，图标=`make-gaea-ico.mjs` 品牌生成）→ `start-v5-app.ps1` 启动器（TCP+HTTP 双探活防垂死监听假活；自启优先读新 token、复用走 `home/run/web-url.txt`；Edge `--app` 独立窗口回退 Chrome/默认浏览器）；`clean-tree-verify.mjs`（worktree+link 依赖改相对隔离插件代码+pnpm install+go build+八面板 build+三检查+双冒烟+3095 boot 探活，自动收尾） |
| ✅ | **gaea-feedback 反馈插件**（2026-12-13，应用级意见反馈最小形态+同日多选导出 md）：右栏「反馈」页签（全局无门卫+引导页胶囊）+ 提交/列表/撤回/勾选导出（`/api/gaea-feedback` 与 `/export`，`home/storages/gaea-feedback` JSONL 原子写+串行化，md 落点=会话 `.gaea/exports` 优先、无会话落数据家 exports，不做外发）；探查结论=消息级赞踩官方件已在跑不用做、市场社区件全外发/注入型不合本地边界；panel-smoke 该场景 21 项 + host-smoke 25 项，真机提交/撤回/导出/空态全过 |
| ✅ | **M7 长期记忆接入**（2026-12-13，拍板：装社区件 + 全局五预设挂载/业务板块 namespace 子库）：dsh-nebula-memory 2.11.5（面板+引擎，bundle 四处接线+compatibility.json 版本豁免）+ nebula-memory-mcp 1.4.6（六工具）+ 两枚 pnpm patch（跨家串库防护钉 8899、namespace="" 空串出口）+ preset-standard 整表复刻行 + 三 persona 记忆口径；check-patch-yaml 扩守卫 + memory-smoke 23 项全绿（临时目录，真实库零触碰） |
| ✅ | **重启 3094 真机验证轮（M6+M7 同轮，2026-12-13）**：记忆星云面板（发现 `sidebar.panellist` 死位→gaea-sidepanel 第三页签落位）、造价 remember 落 `__ns__/cost/`（途中揪出宿主四工具 namespace 盲区→`memory-nebula.json` `tools:false` 关停）、聊天 recall 个人库命中（`mcp__agent-memory__recall` 相关度 0.61）、`memory-nebula.log` 出 `8899 (local)`；右栏产物路由 404 修复（connection 层只分发 `/api` 前缀）；文学库插图页签+阅读页本章插图+image_gen 真出一图自动配对（雪夜城门 1024×1792 落 `天下第一\.gaea\uploads`）；方案库产物页签真实清单；模型中心三工作区；途中顺手修生图绑定 comfyui 残留（切回 herdsman/zimage-turbo）与 **xAI 400（宿主记忆工具扁平 parameters 被 strict 校验拒→patch 改正规 JSON Schema）**。全链四轮重启，校验链全绿（面板冒烟 194 / 宿主冒烟 117 / memory-smoke 65 / Go 全过） |
| ⏳ | `dsh-nebula-memory` 上游若出新版，重做 patch 时把「宿主四工具正规 JSON Schema」与 `tools:false` 口径一并复核（见 `.gaea\AGENTS.md` M7 节） |
| ✅ | 工作区迁移：V5 主开发切到 `C:\AI\Gaea`；V4 固定保留 `C:\AI\wubigrok` |
| ✅ | V5.0.1 左栏：官方工作区、板块独立集合、聊天固定工作区、会话栏与显示隔离 |
| ✅ | 为未归属的已有工作空间补一个显式“归属板块”操作；归属模型升级为多板块共用（`workspaceId -> 板块数组`，存储 v2，兼容读取 v1） |
| ✅ | M2.1 造价读链：`sidecar/` Go 旁车（cost_project 只读七 action）、造价预设+persona、preset-model 绑定、板块=预设（造价板块新会话即造价预设；表头按钮与树行「在<板块>中新建会话」双入口均已接预设，老会话自带预设不自动改——DSH 会话语义，composer 可手动切） |
| ✅ | V5 造价库落位与数据迁移：`home/storages/gaea-cost/Hephaestus.db`（schema 复刻 V47），`-migrate-from` 实迁 12 表 8079 行、对数逐位一致；旁车改指 V5 库 |
| ✅ | M2.2 写路径：cost_project_apply + cost_audit 写 V5 库；confirm 写入闸（默认预演，用户确认才落库）；写前硬闸全保留；副本库实机验证全过 |
| ✅ | M2.3 cost_library 全量移植（~30 action：维护/字典/导入链/样表/借定额/飞轮/去重/机检明细），costlib 子包 ~5500 行，confirm 闸双组（强制演练/拒到 confirm），副本库单进程导入链实机验证全过 |
| ✅ | M2.4 cad_ask 轻形态（拍板：旁车确定性解析 DWG/DXF——块计数/文字/图层线长+图框 PNG 渲染；视觉问答留 M5；PDF 随办公栈）副本 DXF 实证 |
| ✅ | M2.6 证据卡精简版（旁车内置，拍板）：JSONL + SHA256 守卫 + 基线回滚 `cost_library action=rollback`，副本库实证（落卡/回滚 6→4/双守卫拒绝） |
| ✅ | M2.5 造价库真面板（拍板含编辑）：旁车 `-http` 面（浏览+编辑端点，actor=panel 落证据卡）+ 宿主 `/gaea/api` 代理路由（inject webServer，守护惰性拉起）+ 面板 UI 三页签（项目/定额/工料机，含费率/清单行/含量 JSON/调价编辑）；浏览器内 API 链 200 实证 |
| ✅ | M2.5 收尾：会话中心「造价数据库」标签（`conversation.view` 官方扩展点，编队旁边）+ 面板 jsx children 修复 + 自建插件描述统一「Gaea 自建」前缀；浏览器实机验证（标签激活、9 项目渲染） |
| ✅ | 自检报告修复：P1-① 路径绝对直通（P1-② 四技能回归、P2 提示词 M2.4 订正、P3 dry_run 闸细化同批）；复检报告确认 4 修 + 残项收尾（路径措辞统一建议绝对路径、cad 渲染防覆盖、技能/说明书 V5 注记） |
| ✅ | M2.7 xlsx 三件套移植：xlsx_apply（样表填表主口）/ xlsx_recalc（LibreOffice 重算，第 1 道门恢复原样）/ xlsx_audit（交付门审计），真实测算簿 1293 公式 0 错误实证；运维日志模块（xlog JSONL + /api/logs + 面板日志页签） |
| ✅ | V5.0.1 造价数据库 UI 整包重写：四工作面、三栏工作台、宽详情、定额人材机分析表、工料机细分/价格史、排序筛选、全画布折叠与输入框隐藏 |
| ✅ | V5.0.1 方案库 UI 整包重写：方案清单/折叠标题树/阅读窗三栏、表格与图片、检索分面、命中回跳、同题对照、索引日志和整行点击 |
| ✅ | V5.0.1 方案入口收敛：点击方案板块进入 `proposal` 预设的标准新会话首页；方案库保留在会话内标签 |
| ✅ | V5.0.1 一级导航重绘：移除重复首页图标，其余 11 个功能入口改为 20px 可辨别行业图标 |
| ✅ | V5.0.1 品牌欢迎页、造价/方案/文学直接支撑只读接口与对应源码记录已同步 |
| ✅ | V5.0.1 文学库五面板重设计：文学首页回归新会话入口；书架/阅读/角色/设定/日志各自独立面板；本地角色卡改为共用角色库式档案卡；角色列表立绘按需加载；文学库隐藏输入框 |
| ✅ | V5.0.1 文学角色 AI 剧照：共用角色只读预览；本书角色生成、取消、显式保存到 `角色/剧照/` 与重载回显；默认本机 Herdsman `zimage-turbo`，V4 同款人像提示词 |
| ✅ | V5.0.1 本书角色关系谱：解析“关系”小节并合并双向引用，生成一跳人物拓扑；支持两点三角、多角色双层环、虚线与实线区分、节点/图例切换角色 |
| ✅ | V5.0.1 设定页完整 Markdown 渲染：改用 GFM 语义渲染器，表格/引用/代码块/嵌套列表/分隔线正常显示，并去掉与页面重复的首个一级标题 |
| ✅ | V5.0.1 阅读便利对齐 V4：系统配色同步、680–1600px 页宽调节、右侧信息默认收起、排版偏好持久化、续读、章内导航、进度、专注模式、快捷键和独立滚动视口 |
| ⏳ | M2 收官：真实案卷端到端过关（用户拿真实案卷走 读图→测算→两道门→入库→audit→rollback 演练，结果与 V4 对数） |
| ⏳ | 评估把 `workspaceId -> 板块数组` 从 `localStorage` 迁到 V5 宿主的正式 storage 路由 |
| ⏳ | 工作空间改名、移动、跨板块转移的官方动作回归 |
| ✅ | **M3 方案板块全部落地**（拍板：进度族不纳入、image_gen 推迟 M5）：M3.1 双 exe+方案库迁移 6 表 7687 行+图片 497+六工具 confirm 闸；M3.2 preset-proposal+板块=预设+绑模型+三技能；M3.3 图件三件真渲染冒烟；M3.4 长文三件+docmd+交付链五门冒烟（ink 门 docx 直入）；M3.5 真面板三层（/gaea/papi）+方案库标签按预设门卫；「造价数据库」标签改按会话预设显隐（修方案板块可见问题） |
| ✅ | **M4 文学板块全部落地**（拍板：新建工作区强制 C:\AI\tuwen、书=独立工作空间、角色库双层单向、档位闸沿用）：M4.1 第三 exe+21 工具+角色库只读瘦客户端与迁移（30 角色/15 关联/1 立绘对数平）；M4.2 preset-wenxue（persona 三层+恒守线+无命令行）+板块=预设+绑模型+双技能+书库根锚与 21 schema 可选 book 参数；M4.3 真面板五页签（书架/角色库/设定/阅读/日志，/gaea/wapi）+「文学库」标签按预设门卫+新建书链（浮层→骨架→注册）+书绑定当前工作区（默认跟随+下拉可选+书架点选） |
| ✅ | **M5 模型中心真面板**（拍板：纯宿主形态无旁车、引擎域 V4 全量预置十类、Key 走 ctx.credentials）：板块绑定五板块（loader.update 热生效+home 层覆盖块持久化）/能力包七路绑定（config.json，portraitgen 已消费）/引擎管理九卡+自定义+本地探活；GLM 静态目录随包迁入；浏览器三页签+重启持久化实机全过。绘梦面板未动（下一增量） |
| ✅ | **模型中心 UI 第一轮优化**：1240 宽工作台、三项概览、吸顶页签；板块/能力/引擎改双列卡片；加载/错误/同步状态补齐；数据面与写链零改动 |
| ✅ | **模型中心 UI 工作区重构**：1360 宽控制台、紧凑指标顶栏、左侧三工作区导航、右侧固定标题+独立滚动画布；移除全宽页签与说明行堆叠，保留绑定/能力/引擎全部数据逻辑 |
| ✅ | **绘梦 UI 工作台重设计**：身份区+引擎/模型/图库三项概览、创作双栏与独立滚动画布、参数卡分层、自然画幅结果卡、图库单行搜索/引擎筛选、新版灯箱；LoRA 下拉多选、高级参数默认折叠；231 模板库改为分类侧栏+模板卡网格工作台；数据面与生成链零改动 |
| ✅ | **修：能力绑定丢引擎 + xAI 测试链两根因（用户报修「无法功能绑定/引擎管理不联动」）**——CapabilitiesTab 草稿整体替换丢 engine（孤儿行实证）改补丁式+校验+错误显示；能力过滤 `|| cap.kind==='llm'` 短路修掉；testEngine 把异步 apiKeyFor 的 Promise 当 key（Bearer [object Promise]→api.x.ai 400）先 await 收口；xai 订阅 token 改文件优先（缝注入值滞留）；引擎卡加「对话路由」联动行（deepseek-account 免 Key/xai 订阅/herdsman/whirl 同源显示）；孤儿绑定行清理；实机 xAI 连通 13 模型+UI 绑 vision 双字段落盘 2/7 |
| ✅ | **M5 收尾：绘梦真面板首迁**（拍板：纯宿主插件，模型中心同构无旁车）：宿主 lib 三模块（gallery 图库存储/gen.js OpenAI 兼容生成链 portraitgen 同形状/binding 模型中心消费端+Key 兜底链）；POST RPC+GET 资产字节流双通道；面板两页签（生成工作台+图库灯箱）；实机 curl 真出图 2 张 UTF-8 无损+UI 全流程（生成 33.3s→图库→灯箱→复用参数→删除空态）+模块冒烟 17 项；~~边界=文生图单模式~~（下两行已把图生图/ComfyUI 补齐） |
| ✅ | **绘梦 ComfyUI 全链迁入**（拍板全量一步到位）：comfyui 种子引擎（静态目录 z-image-turbo/krea2）+ comfyui-proc 托管（standalone-env ROCm，28.7s 就绪）+ 工作流族逐字迁（txt2img/img2img/LoRA 链/AuraFlow/负向零出）+ WS 实时进度 + 参考图上传 + /view 收割；comfy-kitchen 缺 int8_decode 依赖升级修复；**面板内引擎直选**（用户需求：下拉经模型中心 setCapability 写链，种子兜底表）；实机 txt2img 58s/img2img 17.7s 真出图 |
| ✅ | **V4 生图模板库迁入绘梦**（用户需求）：内置 231 模板（7 类 79 + herdsman 12 类 152）逐字迁 client/data/；模板库弹窗（分类/搜索/套用/删除）+ 自定义模板（V4 localStorage key 无缝沿用，存当前表单快照）；套用语义 V4 同款（逗号追加+画幅比例映射 64 倍数）；实机 231 卡渲染+套用回填+自定义存删闭环；修 esbuild 无类型检查漏解构 prop 致槽位白屏（onOpenTemplates） |
| ✅ | **M5 增补：xAI 订阅接入**——装 dsh-xai-oauth 社区插件（设备码 OAuth+自动续期+XAI_OAUTH_TOKEN 凭据注入+pi-ai xai 路由），模型中心收编为消费端（兜底链+状态行+grok-tts 伪模型）；登录入口=原生设置→模型提供方→xAI
| ⏳ | 模型中心增量：识图/检索等能力消费方接线（docmd OCR、proposal embedding/rerank）；GLM 目录远程热更新；GLM 标准付费端点行
| ✅ | **M5 增补：WHIRL 本地引擎进程托管首迁**（用户拍板单引擎先行）——whirlStart/Stop/Status 三端点+面板启停卡+pi-ai whirl 路由（8126）；实测 40s 就绪出话；纠正「三引擎未装」误判（实盘在位，端口关=V4 没跑）；llama/strata 同构后续
| ✅ | **M5 增补：绑定交互显性化 + 导轨重叠修复**——行级未保存态/应用/撤销/生效值标签+切签重拉；导轨窄轨底部账号/手机插件竖排（dsh-mobile-plugin 注入溢出）
| ✅ | **文学隐私保护迁入**（2026-12-15，纯面板层三件：书籍隐藏/失焦自动遮罩/首页匿名化；PIN 锁与手机阅读经用户拍板不做、不走旁车，隐藏清单/遮罩开关/匿名化全在浏览器 localStorage——见 progress 同日条目） |
| ⏳ | 文学面板角色库 Gaea 侧分页接入（并行会话已在 httpface 加 limit/offset） |
| ⏳ | 文学会话 book 参数体验优化（锚定会话工作区的机制级方案评估——当前 persona 约定显式传参） |
| ⏳ | P4 docx 装配近空白页（TOC 尾随空段×章标题另起页疑双分页——南岸实测 layout 门抓到，装配层待复现定位） |
| ✅ | V5 桌面安装包与干净树构建/冒烟流程（2026-12-13 完成，见 `progress.md` 同日「本机安装 + 干净树验证」；原行一直没改状态，2026-12-14 收拾） |
| ✅ | **全板块审查查缺补漏**（2026-12-13，已随 539dcfa 入库）：造价面板/旁车、方案域、模型中心/绘梦、宿主代理三件、文学旁车/面板/侧栏 fork 的缺陷成批修复（按域清单见 `progress.md` 同日条目）；新增 bundle 静态检查 + jsdom 面板冒烟台（7 场景 122 项）+ Go 测试 12 项；三个旁车 `toolCallTimeoutMs` 调到 10 分钟 |
| ✅ | **重启 3094 审查批+M6 生效轮**（2026-12-13，并入真机验证轮）：① 宿主半边改动与文学守护新 exe（插图路由真机可用）；② `gaea-sidepanel` 新包加载——右栏「产物」「插图」（+新增「记忆星云」）页签、会话头入口、产物路由（404 已修，见同日验证轮条目）；③ 造价/方案/文学真面板与模型中心三工作区浏览器实测全过（造价 9 项目/企业定额 600/工料机 671，方案 4 方案+标题树+产物真实清单，文学书架 3 书+阅读+插图） |
| ✅ | **M6 文学插图 + 造价/方案产物（含会话右栏）**（2026-12-13，已入库 539dcfa，发布包已重导出）：会话 `image_gen`（`gaea-imagegen`，挂文学预设；生图链抽成绘梦 `runtime.js` 共用作业位）；文学旁车插图五路由（图册/章节关联/图片字节/挂接/存图）+ 修 V4 带来的 front-matter 解析缺陷两处；文学库「插图」页签 + 阅读页「本章插图」+ 剥 front-matter；造价库/方案库「产物」页签；新包 `gaea-sidepanel`（右栏两页签 + 引导页入口 + 会话头入口 + 宿主路由）；三个预设挂官方 `present` 交付卡；共享视图 `plugins\_shared\client\`；验证设施：宿主半边静态检查 + 回归四份 + 面板冒烟第八场景 + 原语导出核对 |
| ✅ | **M6 后续（产物）=产物页四件**（2026-12-15，feat 9bae429）：版本时间线（观测账本+证据卡两层）/验收驳回标记（工作区 registry.json，confirmed/redo/open 三态+新版本自动作废旧结论）/打包下载（零依赖 zip 落 .gaea/exports）/证据卡列表与回滚（journal 文件卡基线恢复，守卫+恢复前快照+回滚卡可再撤销）；宿主半边七路由+共享视图两文件，造价/方案/右栏三 bundle 同源；host-smoke 59+panel-smoke 全绿+真机 3094 实弹（46 文件登记/标记往返/zip 60.8MB/时间线）。V4 的会话事件日志折叠登记表与双通道复核不迁（V5 无对应机制，观测账本替代），见 progress 同日条目；`present` 交付事件与产物页签打通仍待做 |
| ✅ | **启动器三处加固**（2026-12-15，fix 32b0576，双向实测）：①令牌新鲜度——复用前 Resolve-TokenCandidate（web-url.txt→最新日志）+ Test-TokenAlive 打 `/?token=` 验活，失效停已验证服务重启换新（此前陈旧令牌被当现行写回，浏览器 authentication required 只能手动重启）；②管道泄漏——服务子进程改 cmd 包装层自带重定向（Start-Process 无 -Redirect* 走 ShellExecute 不继承句柄），「launcher \| tail」不再挂死；③自有孩子不误杀——冷启动实测 72-90s 而旧 ready 轮询 90s 是刀口，重试曾把自己正在启动的服务当外来进程杀（boot A/B 被误杀实证）——改 120s 预算+按归属裁决（cmd 包装层 PID 活着=自己的孩子只等不杀）；正负双向实测：复用 0.8s 同 PID / 假令牌 14.2s 换新落盘，均前台完成 |
| ✅ | **子代理六道闸——拍板不迁**（2026-12-15 用户拍板「子代理六道闸不需要，上游 dsh 处理得很好」）：逐闸核实结论留在 parity 子代理行（事实面），但不动 patch 配置——DSH 的并发上限/深度限制/审批强制 never/权属校验就是本基座的子代理防护机制，V4 的闸是它自研引擎的补丁，往 V5 patch 里搬属无脑加东西；`interrupt: false` 等现配置维持原样。教训：核实报告的「建议闭合」要先问「这是不是上游已有的机制」，不是欠账就不立项 |
| ⏳ | 观察项：真机 3094 上产物页标记/回执的视图刷新有秒级延迟（盘面 registry/ledger 即时，视图稍后跟上；冒烟同步断言全绿，疑与真实会话页渲染负载有关）——下次真机走查留意是否可感知 |
| ⏳ | M6 后续（插图）：批量挂接、从正文选段配图、图生图入口（`ref_images` 面板侧未暴露）、右栏「插图」按会话当前阅读章节联动；`image_gen` 给方案预设开（配图）待拍板 |
| ⏳ | 测试纪律已立（`.gaea\AGENTS.md`：临时家 + fetch 安全网）——给 `portraitgen` / 模型中心引擎测试这类会出网的链补同款回归 |
| ⏳ | 长文交付链路径口径收口（审查只报告未改）：`proposal-longform` 尖括号路径规则、layout 门固定 `%TEMP%` 前缀、TOC 两遍法直写交付路径、`proposal_export` 文件名含空格/静默覆盖、`create_docx.py` 自动 pip |
| ⏳ | 文学守护端口身份校验（硬编码端口、无身份校验，陈旧/异库守护会被当自家）+ `book_build` 输出覆盖前确认 |
| ⏳ | 低优先清理（审查只报告未改）：`conversation.view` 门卫在插件热重载下的注册泄漏（生产单次加载无影响）、面板行为按标签文字耦合、`bookOverride` 持久、死代码（`NarrativeBody`、未用图标导入、`chatStart`） |
| ✅ | **冒烟依赖固化**（2026-12-13）：react/react-dom/jsdom 装到工作区外固定目录 `~\.zcode\smoke-deps`，`GAEA_SMOKE_NODE_MODULES` 指其 package.json（口径入 `.gaea\AGENTS.md`） |
