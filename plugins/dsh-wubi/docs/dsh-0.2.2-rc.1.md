# dsh-wubi 2.0.0 · DSH 0.2.2-rc.1 Web 适配记录

> 本地派生自 `dsh-purge 1.1.71`，保留原作者署名与 MIT 许可；自 2.0.0 起由 gaea 独立迭代。

## 范围

- 宿主：`@deepseek-ai/dsh@0.2.2-rc.1`
- 形态：官方 Web profile
- 安装根：`C:\AI\dsh`
- 独立数据根：`C:\AI\dsh\home`
- 本机官方桌面版：只读隔离，不参与安装、补丁或重启

## 验证结果

- Web UI 能启动，`dsh-wubi` 工具栏按钮正常挂载。
- 插件补丁试跑：58/82 已清洗，0 待清洗。
- 其余状态均为桌面专用、旧版本兼容或可选第三方插件缺失项。
- `cordis.patch.yml` 不再尝试修改不存在的旧 redteam entry，也不再预修改尚未插入的 `dsh-wubi` entry。

## 隔离保护

设置 `DSH_WUBI_ISOLATED_ROOT` 后，插件拒绝把任何目录、profile、shim 或发现到的 package root 当作补丁目标，除非目标位于该根目录内。启动脚本同时固定：

```text
DSH_HOME=C:\AI\dsh\home
DSH_BASE=C:\AI\dsh\node_modules\@deepseek-ai
DSH_WUBI_ISOLATED_ROOT=C:\AI\dsh
```

因此 Web profile 的 Apply、Restore、Uninstall 和重启逻辑都不会跨到桌面安装目录。

## 已知的非阻断项

- `#14`、`#17`、`#32`、`#40`、`#53`、`#54`、`#60`、`#62`、`#67`、`#74`、`#77`、`#80` 在 0.2.2 Web 上按补丁条件跳过；它们不是 `pattern_not_found`。
- liangshen、Claude/Codex hooks 等可选包未安装时，对应补丁显示 `missing_file` 或 `na`。
- 桌面专用补丁在 Web 宿主上保持 `na`。
