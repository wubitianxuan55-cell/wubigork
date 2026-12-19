# Gaea V5 红队宿主隔离（2026-12-15）

## 决定

系统审计确认 `dsh-wubi` 的“清洗”会改写宿主包的审批、沙箱和提示词策略。原先作用于主 V5 时，它会把 `danger-full-access`、审批自动放行等全局变化带给聊天、编程、造价、方案和文学。提示词注入白名单只能收窄提示词，挡不住这些宿主级改写。

从本日起，红队仍是 V5 产品能力，但只运行在独立实例；主 V5 使用上游未改写的 DSH 宿主。

## 目录与边界

| 部分 | 主 V5 | 红队隔离实例 |
|---|---|---|
| 入口 | `scripts/start-v5-app.ps1` / 根 `start-v5-web.ps1` | `scripts/start-gaea-redteam.ps1` |
| 端口 | 3094 | 默认 3096，可用 `GAEA_REDTEAM_PORT` 改 |
| DSH 程序包 | `node_modules/@deepseek-ai`，始终保持上游内容 | `redteam/host/node_modules/@deepseek-ai`，可被清洗 |
| DSH 数据家 | `home/` | `redteam/home/` |
| 清洗插件 | 不安装、不列 bundle | profile 仅加载官方 Web 与 `dsh-wubi` |
| 会话/凭据/业务库/红队事实 | 主数据家 | 空白新建；不从主 V5 复制 |
| REA 工具代码 | `runtime/rea/` | 只读复用主仓库代码 |

`redteam/` 被 `.gitignore` 排除，是可重建的运行岛，不是第二个源码仓库。源码和插件只有一份；可变的 npm 宿主、profile 安装链接与用户数据在岛内。

## Provisioning

```powershell
node scripts\setup-gaea-redteam.mjs --check
node scripts\setup-gaea-redteam.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start-gaea-redteam.ps1
```

- setup 根据根 `package.json` + `package-lock.json` 在 `redteam/host/` 独立 `npm ci`，不复制主 `node_modules`。
- setup 从主 profile 的两个“禁用红队预设”提取 rc.2 定义，生成 `redteam/home/profiles/web/cordis.patch.yml`，并把技能目录改指岛内；默认模式为 `redteam`。
- 首次 provision 可复制主数据家里已有的红队技能文本到岛内，便于保有 REA 技能；不复制模型凭据、会话历史、业务数据库、证据卡或 `knowledge.db`。
- 首次打开红队端口需要在该实例单独登录/配置模型与授权环境。

## 硬保护

1. `dsh-wubi` bundle config 设 `requireIsland: true`；插件启动时调用 `dedicatedIslandError()`，缺岛标记就整件停用，不注册宿主钩子。
2. CLI `dsh-wubi --apply` 同样要求岛标记；`--revert` 不设限，永远允许恢复。
3. 岛标记 `redteam/island.json` 的 `kind` 与绝对 `root` 必须同 `DSH_WUBI_ISOLATED_ROOT` 一致；`DSH_BASE`、`DSH_HOME` 必须都位于岛内。
4. 主 profile 的 package / lock / bundles 不得含 `dsh-wubi`；主 patch 两个红队预设必须 `disabled: true`。`scripts/check-patch-yaml.mjs` 守门，clean-tree 验证同时跑 setup `--check`。
5. 主、红队使用不同 `DSH_HOME` 与 `DSH_BASE`。主脚本清除 `DSH_WUBI_*`，红队脚本显式设置并先验 `island.json`。

## 本次实证

- 主宿主先以 `dsh-wubi --revert` 回滚，并额外清除 CLI/bin 的 hide-console/market shim。主活动文件中 wubi 标记数为 0；原改写文件与各自上游备份逐文件 SHA-256 一致。
- 红队副本独立 `npm ci` 后只在该副本 `--apply`：状态为 60/82 已清洗、0 待清洗；活动文件有 37 个带标记的改写点。主副本没有对应标记。
- 红队实例在应用前、应用后各成功启动一次（测试口 3196，进程命令行确认使用 `redteam\host` 的 `bin.js`）；测试后已停止，不留常驻 3196。
- 主 V5 已重启 3094（新进程，无 `dsh-wubi`/清洗日志）；三个业务旁车就绪，品牌身份路由 200。
- `setup --check`、`check-patch-yaml`、`check-panel-bundles`、`check-host-halves` 全过。

## 升级纪律

- 根 DSH 版本变化后，setup 的锁文件 stamp 自动触发独立红队 host 重装；再在 `redteam/` 逐项对齐补丁。不要为对齐而在主根 `node_modules` 上运行 `--apply`。
- 主 profile 的两个红队预设定义是红队实例的单一生成源；改它们后跑 setup，无需另维护一份 YAML。
- 后续不再把“主 V5 全局清洗”视为可用配置。需要红队时启动独立入口；日常 3094 始终保持上游权限策略。

## 追记（本文上面是 2026-12-15 当时的状态，以下两条是之后的变化）

- **2026-12-16**：主 V5 重新装载 `dsh-wubi`，但**只作编程 / 文学两板块的注入通道**（`injectPresets` 恰 `[code, wenxue]`、契约文本随补丁行 `injectTextByPreset` 走；`cleaningTools: false`，清洗三开关与 `hooksDenyBypass` 全关，演练台三件停用）。上文「硬保护」第 4 条的前半句（主 profile 不得含 `dsh-wubi`）自此不再成立；后半句（两个红队预设在主 patch 必须 `disabled`）与「清洗目标只能是岛」不变。
- **2026-12-19（代码审计）**：主实例行补 `injectionOnly: true`。此前白名单只拦注入正文——`assemble` 重写对每个会话无条件执行（standard、主席、ACP 席的系统提示照样被剥身份段、置顶能力协议），禁区闸 / 新会话钉完全权限 / cwd 记账 / continue-retry 这些全局钩子照装，清洗与规则的写路由、`/purge apply|uninstall`、`/rules` 写 op 对主实例开放（上文第 1 条的岛闸只管「整件启停」与 CLI `--apply`，管不到进程内路由）。置 true 后主实例只剩「向白名单预设注入文本」；写入口一律拒；客户端据 `/dsh-wubi/status` 的 `injection_only` 不挂清洗 overlay。缺键 false = 岛与独立清洗实例行为不变。守门=`check-patch-yaml`（钉键 + 禁死键），行为面回归=`scripts\host-smoke\wubi-inject.test.mjs`。
