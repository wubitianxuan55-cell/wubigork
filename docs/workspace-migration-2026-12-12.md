# Gaea 工作区迁移记录

日期：2026-12-12

## 拍板

后续 V5 开发统一在 `C:\AI\Gaea`。V4 不迁走，继续固定在 `C:\AI\wubigrok`。

## 路径

| 角色 | 固定路径 |
|---|---|
| V5 主工作区 / 独立 Git 仓库 | `C:\AI\Gaea` |
| V5 DSH 基座 clone | `C:\AI\Gaea\deepseek-harness` |
| V5 DSH_HOME | `C:\AI\Gaea\home` |
| V4 源码仓库 | `C:\AI\wubigrok` |
| V4 装机位 | `C:\AI\gaea-app` |
| 编程隔离栈 | `C:\AI\dsh` |
| 官方 DSH 数据家 | `C:\Users\wubi\.dsh` |

## Git

- V5 本地分支：`V5.0.1`
- V5 远端：`v4-origin=https://github.com/wubitianxuan55-cell/wubigork`
- V5 远端分支：`refs/heads/V5.0.1`
- V4 `main` 与 V5 分支相互独立；V5 推送不得改写 V4 `main`

## 执行口径

1. 新 V5 功能、插件、配置、构建和文档默认在 `C:\AI\Gaea`。
2. V4 修复、回溯、V4 安装包发布才进入 `C:\AI\wubigrok`。
3. 两个目录拥有各自 Git 历史与构建链，不互相 reset、merge 或覆盖。
4. `C:\AI\Gaea\deepseek-harness` 只作 DSH 上游基座，V5 定制不入该 clone 的历史。
5. 用户数据不参与工作区迁移；V5 使用独立 `home`，V4 与官方数据家保持原位。
