# 众神殿 ZCode 原生 ACP 接入（2026-12-18）

## 结论

众神殿的 ZCode 席不再把 GLM API 直连冒充为 ZCode。首选通道改为社区
`zcode-acp-server@0.118.1`（Apache-2.0，上游
<https://github.com/william0wang/zcode-acp>），由它通过 ACP 驱动 ZCode 桌面端
同版本的官方 `app-server --stdio`。

这条通道保留：

- ZCode 0.18.4 的原生模型目录和桌面授权；
- 原生会话 ID、跨轮续接与持久化；
- 原生文件读取等工具、技能和 MCP；
- 原生 usage、上下文计量和事件流。

## 接线

1. 根依赖精确声明 `zcode-acp-server: 0.118.1`，由安装脚本正常落 `node_modules`。
2. `plugins/gaea-pantheon/lib/pantheon/runner.js` 作为 ACP client，一轮执行
   `initialize → session/new|session/resume → set_config_option → session/prompt`。
3. ACP `agent_message_chunk` 进入现有直播增量；最终文本、usage 与 ACP sessionId
   进入 Pantheon 贡献记录。下一轮使用 `session/resume`，历史按引擎已持有改为 delta。
4. `seats.js` 只读桌面 `setting.json` 的授权家族/连接种类，从桥返回的真实模型菜单
   选当前授权档；本机默认选择 `account:bigmodel-individual-coding-plan\GLM-5.3-Flash`。
   可用 `GAEA_PANTHEON_ZCODE_MODEL`、`GAEA_PANTHEON_ZCODE_PROVIDER` 显式覆盖。

## 安全边界

- 席位强制 `plan` 模式；ZCode 原生工具仅用于取证核验。
- `Agent`、`Workflow` 与桥默认的 Cron 自动化工具不进入模型工具面。
- 没有审批 UI，遇到工具授权请求一律取消（fail-closed）。
- 不修改 ZCode 的 `credentials.json`、`provider_config.json` 或桌面当前模型。
  ACP 桥会按社区实现把新建会话同步到 ZCode 的 tasks-index，便于桌面端看到会话。

## 降级与诊断

- 默认 `auto`：桥或桌面 `zcode.cjs` 缺位时，才回落到旧种子 CLI / GLM API；探针与
  席位详情会明确标「降级·无 ZCode 会话/工具」。
- `GAEA_PANTHEON_ZCODE_TRANSPORT=acp`：只允许原生桥，缺件直接报错。
- `GAEA_PANTHEON_ZCODE_TRANSPORT=api`：应急/隔离测试强制旧直连。
- `GAEA_PANTHEON_ZCODE_ACP_BIN`、`GAEA_PANTHEON_ZCODE_BIN`、
  `GAEA_PANTHEON_ZCODE_HOME` 可覆盖桥入口、桌面 CLI 入口与隔离数据根。
- 社区桥会把额度失败降级成 `end_turn` 下的「回合失败…本次回复未完成」文本；
  Pantheon 将其识别为失败，不写成正式陈词。

## 验证

- 假 ACP server 回归覆盖：授权模型选择、plan 收口、流式文本、原生工具事件、usage、
  跨进程 `session/resume`、不可用模型拒绝、降级环境、假成功失败提示拒收。
- 真机 ZCode 0.18.4：首轮 `PANTHEON_ACP_R1`；同 sessionId 续轮用原生 Read 工具
  返回 `GAEA_ZCODE_TOOL_OK`，模型为 BigModel 个人 Coding Plan 的 GLM-5.3-Flash。
