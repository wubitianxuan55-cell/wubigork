# dsh-wubi 2.1.0 · DSH 0.2.2-rc.5 Web 适配记录

> 本地派生自 `dsh-purge 1.1.71`，保留原作者署名与 MIT 许可；自 2.0.0 起由 gaea 独立迭代。

## 范围

- 宿主：`@deepseek-ai/dsh@0.2.2-rc.5`（npm `latest`）
- 形态：官方 Web profile
- 安装根：`C:\AI\dsh`
- 独立数据根：`C:\AI\dsh\home`
- 本机官方桌面版：只读隔离，不参与安装、补丁或重启

## 验证结果

- Web UI 冷启动成功，入口 HTTP 200。
- 82 个补丁目标逐项复核：65 applied、0 pending；其余为桌面专用或可选依赖项。
- rc.5 的结构化工具错误、沙箱升级错误与压缩客户端 bundle 变体均已纳入兼容分支。
- 标准/红队预设注册、REA MCP、技能与工具箱可正常加载。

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
