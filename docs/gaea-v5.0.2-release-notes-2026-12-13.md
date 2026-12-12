# Gaea V5.0.2 发布记录

发布日期：2026-12-13

## 基线

- DSH 基座：`dsh-v0.3.0-alpha.1`（tag `dsh-v0.3.0-alpha.1`，commit `741a7ae1a5`）
- V5 分支：`V5.0.2`
- V5 根仓库：`C:\AI\Gaea`
- 本包导出 commit：`fa1e5cd`

## 发布线总览

V5.0.2 发布线自 2026-12-12 起（4b327e0 升版），M3 方案板块与 M4 文学板块全量随线发布；
2026-12-13 完成模型中心真面板（M5 主体）、xAI 订阅接入、云端引擎对话路由补全、
WHIRL 本地引擎进程托管与导轨修复。本包为源码包，只含 Git 提交内容。

## 交付内容（2026-12-12 段，见 gaea-v5.0.1 发布记录与提交链）

- 方案板块 M3 全量：双 exe 迁移（方案库 6 表 7687 行+图片 497）、proposal 预设+板块=预设、
  图件三件、长文交付链五门、真面板三层（/gaea/papi）与库标签按预设门卫。
- 文学板块 M4 全量：第三 exe（21 工具）、书=工作空间（C:\AI\tuwen 书库根）、
  真面板五页签、书绑定当前工作区、文学角色 AI 剧照（portraitgen，本地 Herdsman）、
  本书角色关系谱、设定页 GFM 渲染、文学库标签全画布。

## 交付内容（2026-12-13 段，本包新增）

### 模型中心真面板（M5 主体，纯宿主形态）

- 三页签：板块绑定（聊天/编程/造价/方案/文学 × 预设模型+推理档）、模型一览
  （七路能力绑定卡+引擎模型目录按 kind 分组）、引擎管理（十引擎卡+自定义引擎+本地探活）。
- 绑定写链：`loader.update` 热生效（新会话即生效，用户手选仍优先）+ home 层
  `cordis.patch.yml` 顶格覆盖块持久化（重启保留）。
- 引擎注册表（V4 modelengine 面板子集 node 重写）：十类引擎预置、七类模型分类、
  GLM 静态目录 47 模型随包、探活/测试连接/刷新目录；Key 走 DSH 官方凭据缝
  （ctx.credentials，面板只回已设/未设）。
- 能力包绑定落 `storages/gaea-modelcenter/config.json`，消费方直读；
  文学剧照 portraitgen 已接线（env 逃生口最高优先）。

### xAI 订阅接入（社区现成插件）

- 装社区插件 `dsh-xai-oauth`（MIT）：设备码 OAuth（RFC 8628）+ token 自动续期 +
  凭据缝注入 `XAI_OAUTH_TOKEN`；登录入口=原生设置→模型提供方→xAI（Grok/X）。
- bundle patch 点亮 pi-ai `xai` 路由——登录后对话路由原生出 grok 系模型。
- 模型中心为消费端：xAI 引擎 Key 兜底链（订阅→手贴 Key→env）、状态行、
  grok-tts 伪模型随目录自动补。

### 云端引擎对话路由补全

- glm（出厂 zai-coding-cn 路由）、opencode-go、mimo（出厂 xiaomi-token-plan-cn，
  同 V4 mimo 端点）三条路由接上模型中心 Key 引用——引擎页签贴 Key 即点亮
  测试连接与绑定下拉。
- 本地引擎对话路由：herdsman（127.0.0.1:8080/v1，精选三对话模型，本地 35B 实测出话）。

### WHIRL 本地引擎进程托管（首迁单引擎）

- V4 whirl_proc 的 node 移植：启动（幂等拉起 whirl-server.exe + 300s 就绪轮询 +
  超时自动停）、停止（进程树→端口 PID 两级，外部实例也能停）、状态（探活+路径诊断）。
- pi-ai whirl 路由（8126，模型 id=qwen35_whirl）：引擎运行时绑定下拉出现 WHIRL，
  停机自动隐藏。
- 实测：启动 40s 内就绪、completions 出话、引擎测试连通。llama/strata 同构后续迁入；
  空闲自动停未迁（对话流量在 DSH 侧宿主不可见，停止=面板显式操作）。

### 交互与导轨修复

- 绑定交互显性化：行级草稿脏检测（「未保存」标签+琥珀描边）、行级「应用」按钮
  （常驻置灰、改动即亮）+「撤销」、生效值入行标签、全局未保存计数。
- 切页签即重拉数据（登录/外部改动后下拉即时更新，不做轮询）。
- 一级导轨「账号菜单 × 手机插件（dsh-mobile-plugin）」重叠修复：窄轨底部竖排
  （账号/手机/电脑三口竖排居中，不碰展开态布局）。

## 已知边界

- 模型中心巡检不自动跑（周期真实请求耗云端配额），面板测试按钮按需探。
- llama/strata 进程托管未迁（whirl 同构后续）；空闲自动停不做（同上）。
- 能力消费方接线：识图/OCR、检索 embedding/rerank（方案语义检索）待后续增量。
- GLM 编码套餐端点为出厂路由；标准付费端点（api/paas/v4）需要时再加行。
- 对话路由与云端 Key 仍以 DSH 原生「模型」设置页为尊；模型中心 Key 服务能力域。

## 包内容与校验

- 源码包：`Gaea-V5.0.2-fa1e5cd-source-20261213.zip`（`git archive` 自 fa1e5cd）
- 校验：`SHA256SUMS`
- 安装清单随包：`home/profiles/web/package.json`、`cordis.patch.yml`
  （含 dsh-xai-oauth / dsh-mobile-plugin / dsh-context 0.94 等装机依赖行）
