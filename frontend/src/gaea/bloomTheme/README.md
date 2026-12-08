# bloomTheme — 官方 dsh-bloom-theme 直挂宿主（2026-12-08）

gaea 外观主题不再自研：官方插件 `webkubor/dsh-bloom-theme` 的 npm 构建产物直跑
（bundle 形态，同 dsh-better-sidebar 口径），v4 手写移植版「Bloom Surface」已退役。
上游升版 = 跑 `node scripts/sync-dsh-bloom-theme.mjs`（或 `--latest`）+ 过门禁。

## 文件

| 文件 | 作用 |
| --- | --- |
| `boot.ts` | 激活：迁移旧存储 → 搭 cordis 子集 ctx（slots/locale/theme）→ 装模块加载器 → 加载 `/vendor/dsh-bloom-theme/client.js` → `apply(ctx)`；含变体观察（body[data-bloom-variant] MutationObserver）与 `gaea-theme`→`dsh-bloom-variant` 一次性迁移 |
| `themeService.ts` | 宿主 theme 服务：get/setTheme ↔ appStore 明暗档；`overrideTokens` 收上游 4 个 `--dsw-*` 面底色（按当前模式解析写 body 内联 + 发布 override 快照店供 App.tsx writer 消费） |
| `host.tsx` | 应用级单例：ensure 幂等 boot、React 快照、三个槽位出口（`BloomTopBarSwitcher`/`BloomOverlayHost`/设置节 `BloomSlotOutlet`）与 `BloomThemeRoot`（App 根接线件：boot+语言同步+氛围层） |
| `dswTokens.css` | 令牌桥：产物 CSS 读的 95 个 `--dsw-*` 全部链到 gaea 语义令牌（4 个压入口的声明只是缺省底，运行时被上游 override 的 body 内联盖掉） |
| `bloomSlots.css` | 槽位出口容器样式（topbar/overlay 用 `display: contents`，不打断上游定位） |
| `vendor/` | `vendorPalette.ts` = sync 脚本从产物 `lib/palette.js` 原样转录的生成件（15 套配色 + 国风名/印记/诗句标签），**禁止手改** |
| `vendor.meta.json` | sync 脚本写的对账元数据（版本/commit/哈希/契约面） |

## 上游接线事实（0.32.1 已核）

- 客户端半 `lib/client.js`：`window.__ModuleLoader__.load({id:'dsh-bloom-theme', factory})`，
  factory 只向宿主要 `react`；自包含（零懒块、locale 内联）。
- 硬依赖只有 `slots`；`locale`/`theme`/`layout`/`remote.pluginManager`/`cordisInspect`
  全部可选注入（gaea 供 locale+theme 两面，其余不供走上游降级）。
- 槽位：`conversation.session.header.utilities`（顶栏 Switcher）、`shell.overlay`
  （Decorations 氛围层）、`settings.section`+`settings.section.icon`（设置节，
  id `dsh-bloom-theme.appearance`）。
- 染色官方口：`ctx.theme.overrideTokens('dsh-bloom-theme', tokens)`——只压
  `--dsw-specific-sidebar-fill` / `--dsw-alias-bg-base` / `-layer-1` / `-layer-2`
  四键（各 `{light,dark}`，color-mix 串、按彩度归一混色）。变体切换时上游自动重压。
- 变体状态：`document.body.dataset.bloomVariant` + `localStorage['dsh-bloom-variant']`
  （应用内 Switcher/换季 season/轮换 timer 三来源都走这里）。
- node 半侧不挂（`/api/bloom/dsh-version` 只服务版本展示/一键更新，缺省降级）。

## gaea 侧分工

- **上游拥有**：配色内容（15 套 + 标签/诗句）、变体切换 UI（顶栏 Switcher）、
  氛围装饰（星尘/流星/玻璃/换季，Decorations）、主题偏好设置节。
- **gaea 保留**：语义令牌消费层（`--gaea-*`/`--md-sys-*` 派生 writer，输入=上游
  palette 生成件）、四个面变量吃上游 override 解析值、表面材质（veil/matte/soft
  的液态玻璃透镜 `appearance/LiquidLensDefs.tsx`）、字体/字号/密度/自定义强调色。

## 验证

- `node scripts/sync-dsh-bloom-theme.mjs --check`（产物哈希/palette 哈希/令牌桥对账）
- `npx tsc -b` / eslint / vitest（`boot.test.tsx` + `AppearancePanel.test.tsx` + `appStore*.test.ts`）
- 真机走查：顶栏 Switcher 换色、明暗、设置节官方面板、旧主题迁移、深浅两档可读性。
