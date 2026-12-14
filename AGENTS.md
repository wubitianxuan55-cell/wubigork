# Gaea V5 工作区

此目录是 Gaea V5 后续开发的**主工作区**：

- V5 根仓库：`C:\AI\Gaea`
- 当前分支：`V5.0.4`（2026-12-14 自 V5.0.3 开：升基座 rc.2 + 文档工具族/能力消费/工具箱面板；V5.0.3 为上一发布线）
- V5 远端：`v4-origin`
- DSH 基座：`C:\AI\Gaea\deepseek-harness`，上游 tag `dsh-v0.3.0-rc.2`

V4 不在本目录，固定保留在：

- V4 源码仓库：`C:\AI\wubigrok`
- V4 装机位：`C:\AI\gaea-app`
- V4 编程隔离栈：`C:\AI\dsh`

详细长期规则见 `.gaea/AGENTS.md`，进度与待办见 `.gaea/progress.md` 和 `.gaea/todos.md`。
迁移记录见 `docs/workspace-migration-2026-12-12.md`。

下一步：基座已升 `0.3.0-rc.2`（2026-12-14，断点 0）；按 `docs/gaea-v5-v4-parity-2026-12-14.md` 继续 V4 功能对齐，首块是文档工具族——先对齐，后优化。

新 V5 功能默认在 `C:\AI\Gaea` 开发；`C:\AI\wubigrok` 只做 V4 维护、回溯和发布。
