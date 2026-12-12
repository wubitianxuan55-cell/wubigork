# Gaea V5 专属 DSH 数据家（DSH_HOME）

本目录是 Gaea V5 的 DSH 数据家（`DSH_HOME=C:\AI\Gaea\home`），由 `C:\AI\Gaea\start-v5-web.cmd` /
`start-v5-web.ps1` 启动时自动设置。DSH 首次运行时会在此初始化 profiles / sessions / storages。

**本目录与下列既有 DSH 安装互不共享任何状态：**

| 安装 | 位置 | 数据家 | 端口 |
|---|---|---|---|
| 官方桌面端 | `C:\Users\wubi\AppData\Local\Programs\DeepSeek Harness` | `C:\Users\wubi\.dsh` | 系统分配 |
| gaea 编程板块隔离栈 | `C:\AI\dsh` | `C:\AI\dsh\home` | 3091/3092 |
| 逆向参考快照（只读） | `C:\AI\re\deepseek-harness` | 无（不运行） | 无 |
| **Gaea V5（本目录）** | `C:\AI\Gaea\deepseek-harness` | `C:\AI\Gaea\home` | **3094** |

规则：任何为 V5 启动的 dsh 进程必须带 `DSH_HOME=C:\AI\Gaea\home`；不带就跑的 dsh 会回落到
`C:\Users\wubi\.dsh`（官方桌面数据家），那是事故。不要用 `setx` 把 `DSH_HOME` 写进机器级环境变量。
