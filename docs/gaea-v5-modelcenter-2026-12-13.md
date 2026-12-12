# Gaea V5 模型中心真面板（M5，2026-12-13）

> 拍板：引擎域收进宿主插件（纯社区插件形态，无旁车 exe）；参考社区件
> dsh-skill-mcp-center / dsh-sider-task-reviewer / dsh-context 的验证过的模式。

## 架构（纯宿主三层职责）

| 域 | 实现 | 存储 |
|---|---|---|
| 板块绑定（聊天/编程/造价/方案/文学 × 预设模型） | 宿主 `lib/index.js`：`ctx.loader.update('preset-model', {config})` 热生效 + home 层覆盖块持久化 | `$DSH_HOME/cordis.patch.yml` 顶格 `- id: preset-model` 块 |
| 引擎注册表（十类引擎，V4 modelengine 预置子集） | 宿主 `lib/engines.js`（node 重写：种子/分类/探活/GLM 静态目录） | `$DSH_HOME/storages/gaea-modelcenter/engines.json` |
| 引擎 Key | `lib/keys.js`：ctx.credentials 引用半边（官方凭据缝） | DSH 凭据体系（`GAEA_MC_KEY_<引擎>` 引用名） |
| 能力包绑定（生图/识图/TTS/ASR/OCR/向量/精排） | `lib/caps.js` | `$DSH_HOME/storages/gaea-modelcenter/config.json`（消费方直读文件） |

唯一通道：`connection.fetch.register('/api/gaea-modelcenter')` POST `{endpoint, payload}`，
信封 `{ok, value | error}`；浏览器同源裸 fetch；挂载拉一次+写后重拉，不轮询。

## 关键机制（源码实证）

- **config 整对象替换**：cordis-plugin-include `applyEntryPatches` 的
  `target[key] = value`——home 层覆盖块必须带完整 bindings 表（面板发全量）。
- **热生效**：`ctx.loader.update(id, {config})` 走 ordinary update（dispose→重挂载，
  `ctx.on` 监听器 cordis 自动回收）；改完新会话即用新绑定，用户手选仍优先。
- **运行时树读配置**：`loader.entries()` 的条目配置在 `entry.options.config`
  （Entry 类字段），不是 `entry.config`；服务属性访问必须声明
  `export const inject = ['loader']`（cordis "cannot get property without inject"）。
- **模型候选同源**：`ctx.llm.listProviders()/listModels()/resolveModelInfo()`
  ——与原生「模型」设置页同一数据源（系统规划 §3.11 口径）。
- **home 层覆盖块**：只追加/删除顶格 `- id:` 块，不碰 insert 子条目（社区
  mcp-center 行手术口径）；该层在所有 bundle/profile 层之后应用、不受
  profile-seed 改写。

## 引擎清单（V4 全量预置）

xai（grok）/ herdsman（本机 8080，生图+LLM+embedding+rerank+TTS+STT 多面手）/
deepseek / glm（智谱，std/coding 双端点+静态目录 47 模型）/ breeze（本机 TTS）/
opencode-go / strata / llama / whirl（本地推理，本机未装如实 down）+ custom-*
（OpenAI 兼容自定义）。模型分类：llm/image/tts/stt/ocr/rerank/embedding
（V4 ClassifyModelKind 关键词表逐条迁移，GLM 目录优先判型）。

## 面板三页签

1. **板块绑定**：五板块行（供应商/模型/推理档 off·low·high·max/恢复默认）+
   全局默认模型只读卡；保存=全量 bindings 热生效+持久化。
2. **模型一览**：七路能力绑定卡（engine+model 按 kind 过滤）+ 引擎模型目录
   按 kind 分组折叠。
3. **引擎管理**：九引擎卡（启停 Switch/地址编辑/测试连接/刷新目录/默认模型/
   Key 存取/GLM 标准与编码套餐端点切换）+ 自定义引擎增删 + 本地探活。

## 能力消费接线

- `sidecar/internal/portraitgen`：env 全缺时读 config.json 的 image 绑定 +
  engines.json 的引擎地址（`ConfigFromStore`）；env 显式设置仍最高优先
  （逃生口）；单测锁定格式（store_test.go 四例）。
- 实测：面板设 image=herdsman/zimage-turbo → `/gaea/wapi/portrait/config`
  返回 `available:true backend:herdsman model:zimage-turbo`（消费闭环）。

## 实机验证（3094，三轮重启）

- 读口：getBindings（四绑定+默认模型 flash）/getModels（deepseek-account 目录
  动态枚举）/listEngines（九引擎）/listCapabilities/listKeys。
- 写口：setBindings 全链（loader.update 热生效 + home 层文件落盘，重启后仍在）/
  setCapability（文件落盘+消费方读到）/setKey（credentials describe 布尔闭环）。
- 引擎：herdsman 测试连接连通 12 模型 13ms；probeLocal herdsman/breeze up、
  strata/llama/whirl down 如实。
- 浏览器：三页签全渲染（截图在案）；重启后绑定与引擎状态双双持久。

## 边界（声明）

- 巡检不自动跑（周期真实请求耗云端配额），面板测试按钮按需探。
- 本地推理引擎进程托管不迁（V4 proc 层与 Wails 耦合+本机未装）；只探活+目录。
- V4 测评/成本归因/运行策略/用户价目不迁。
- profile 层 preset-model bindings 四行保留为种子；home 层覆盖块出现时覆盖之。
