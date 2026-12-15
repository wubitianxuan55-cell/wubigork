# dsh-wubi 2.2.0 · DSH 0.2.3-alpha.4 Web 适配记录

> 本地派生自 `dsh-purge 1.1.71`，保留原作者署名与 MIT 许可；自 2.0.0 起由 gaea 独立迭代。

## 范围

- 宿主：`@deepseek-ai/dsh@0.2.3-alpha.4`（npm `alpha` 通道）
- Node：`24.24.0`（宿主发动机范围 `^24.22.3 || >=26.13.1`）
- 形态：官方 Web profile
- 安装根：`C:\AI\dsh`
- 独立数据根：`C:\AI\dsh\home`
- 本机官方桌面版：只读隔离，不参与安装、补丁或重启

## 验证结果

- Web UI 冷启动成功，入口 HTTP 200。
- 82 个补丁目标：61 applied、0 pending；#55/#72 alpha.4 原生已满足（systemPromptUpdate 改模型配置 opt-in），#87/#88 锚点随 renderPrompt 重构消失挂账，其余为 skipped、desktop-only 或 na。
- `dsh-better-sidebar` 使用 `0.34.0-alpha.4`，修复 alpha.4 对 `dsh-session/surface` 的导出变更。
- 标准/红队预设注册、REA MCP、技能、Memory Nebula 与插件市场可正常加载。
- 本机 Node `25.2.1` 被官方发动机范围排除，因此 gaea 固定使用隔离 Node `24.24.0`。

## 隔离保护

启动时固定：

```text
DSH_HOME=C:\AI\dsh\home
DSH_AGENTS_HOME=C:\AI\dsh\home\agents
DSH_BASE=C:\AI\dsh\node_modules\@deepseek-ai
DSH_WUBI_ISOLATED_ROOT=C:\AI\dsh
```

`dsh plugin` 自身默认读取 `%USERPROFILE%\.dsh`；手动执行插件管理时也必须显式设置上述
`DSH_HOME`，不能只依赖当前工作目录。
