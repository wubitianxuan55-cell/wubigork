# bloomTheme — 官方 dsh-bloom-theme 直挂宿主（2026-12-08；12-09 挂载根修 + 数据桥）

gaea 外观主题不再自研：官方插件 `webkubor/dsh-bloom-theme` 的 npm 构建产物直跑
（bundle 形态，同 dsh-better-sidebar 口径），v4 手写移植版「Bloom Surface」已退役。
上游升版 = 跑 `node scripts/sync-dsh-bloom-theme.mjs`（或 `--latest`）+ 过门禁。

**主题颜色的唯一真源是上游皮肤**：上游按「配色 × 明暗」把 100 多个 `--dsw-*` / `--bloom-*`
写在 body 上，gaea 只做「读 → 换名 → 派生上游没有的那部分」，不再自己从色板平行推一套。

## 文件

| 文件 | 作用 |
| --- | --- |
| `boot.ts` | 激活：迁移旧存储 → 搭 cordis 子集 ctx（slots/locale/theme）→ 装模块加载器 → 加载 `/vendor/dsh-bloom-theme/client.js` → `apply(ctx)`；含变体观察（body[data-bloom-variant] MutationObserver）与 `gaea-theme`→`dsh-bloom-variant` 一次性迁移 |
| `themeService.ts` | 宿主 theme 服务：`getTheme/setTheme` ↔ appStore 明暗档（setTheme 先记「请求值」应答上游的立刻回读，宿主落定后摘掉）；`overrideTokens` 收上游 4 个 `--dsw-*` 面底色（按当前模式写 body 内联 + 发布快照店） |
| `tokenBridge.ts` | **令牌桥（上游 → gaea）**：读 body 上上游令牌的计算值 → 纯 JS 解析成 sRGB + alpha（`theme/cssColor.ts`：oklch / rgb / `color-mix(in oklch, …)` 按 CSS Color 4 计算，**不碰 canvas 像素读回**）→ 换名成 gaea 语义令牌；上游有精确对应物的直接取（边线四档、标签四档、状态色…），没有的（M3 台阶、阴影、圆角、对比度保障）由 `theme/tokens` 的 `deriveThemeTokens` 派生 |
| `settingsBridge.ts` | **设置桥**：上游材质 ↔ gaea「表面材质」（frosted=毛玻璃 / matte=磨砂玻璃 / liquid=液态玻璃 / solid=实底）、上游动效开关 ↔ gaea「动效强度」。上游 → gaea 观察 body 标记；gaea → 上游去点官方设置节的对应按钮 |
| `host.tsx` | 应用级单例：ensure 幂等 boot、React 快照、三个槽位出口（`BloomTopBarSwitcher`/`BloomOverlayHost`/设置节 `BloomSlotOutlet`）与 `BloomThemeRoot`（App 根接线件：boot+语言同步+氛围层+挂两座桥） |
| `dswTokens.css` | 95 个 `--dsw-*` 名字在 `:root` 上链到 gaea 语义令牌——只服务「上游没在 body 上写」的那些（皮肤未装时的缺省底、上游不产出的 specific-* 族）；上游皮肤在 body 上写的同名令牌级联胜出 |
| `bloomSlots.css` | 槽位出口容器样式（topbar/overlay 用 `display: contents`，不打断上游定位） |
| `vendor/` | `vendorPalette.ts` = sync 脚本从产物 `lib/palette.js` 原样转录的生成件（15 套配色 + 国风名/印记/诗句标签），**禁止手改**；现在只用于首帧/插件失败时的兜底派生 |
| `vendor.meta.json` | sync 脚本写的对账元数据（版本/commit/哈希/契约面） |
| `upstreamContract.test.tsx` | **真产物契约测试**：在 jsdom 里跑 vendor 的 `client.js` 本体，断言 overrideTokens 落点、菜单换配色/模式、中文面板、dispose 清场。宿主注入面缺能力时这里先红（去修复 5/8 红） |
| `themeProbe.ts` | **真壳只读快照**：诊断口 `GET http://127.0.0.1:18123/theme-probe`（Go 半边 `internal/app/theme_probe.go`）发 `theme:probe` 事件，页面读一遍计算样式回执——墨色/主色/各面令牌链、焦点元素的祖先链与叠层、动画现场。生产壳没有 CDP（Wails v2.13 的新 WebView2 加载器清空 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`，端口带不进去），装机版的显示问题只能靠它读。只读：不收表达式、不写状态 |

配套的两处（不在本目录）：

- `betterSidebar/context.ts`：cordis 子集上下文。`ctx.inject(deps, cb)` 的回调收到**子上下文**
  （带 `effect`/`inject`/`on`，服务可点读），注入作用域归调用方、随调用方释放。所有上游插件
  共用，不是 bloom 专用。
- `theme/tokens.ts`：`deriveThemeTokens(ThemeSource)` 是派生层唯一实现，两个来源给出同一形状——
  令牌桥（上游解析值）与 `sourceFromPalette`（色板兜底）。`theme/viewTransition.ts`：
  gaea 明暗切换借上游同一条 View Transition。

## 上游接线事实（0.32.1 已核）

- 客户端半 `lib/client.js`：`window.__ModuleLoader__.load({id:'dsh-bloom-theme', factory})`，
  factory 只向宿主要 `react`；自包含（零懒块、locale 内联）。
- 硬依赖只有 `slots`；`locale`/`theme`/`layout`/`remote.pluginManager`/`cordisInspect`
  全部可选注入（gaea 供 locale+theme 两面，其余不供走上游降级）。
- 槽位：`conversation.session.header.utilities`（顶栏 Switcher）、`shell.overlay`
  （Decorations 氛围层）、`settings.section`+`settings.section.icon`（设置节，
  id `dsh-bloom-theme.appearance`）。
- 令牌：`buildBloomCSS()` 写在 `body[data-bloom-variant]`（亮）/ `body[data-ds-dark-theme][data-bloom-variant]`
  （暗）；`body[data-ds-dark-theme]` 归宿主所有，上游只读。`--bloom-morandi` 是裸
  `'r, g, b'` 三元组（给 `rgba(var())` 直接拼），不是颜色串。
- 染色官方口：`ctx.theme.overrideTokens('dsh-bloom-theme', tokens)`——只压
  `--dsw-specific-sidebar-fill` / `--dsw-alias-bg-base` / `-layer-1` / `-layer-2`
  四键（各 `{light,dark}`，color-mix 串、按彩度归一混色），落 body 内联。变体切换时上游自动重压。
- 设置存储键：配色 `dsh-bloom-variant`、材质 `dsh-bloom-variant-glass-mode`、动效 `dsh-bloom-motion`
  （值 `off`）；body 标记 `data-bloom-glass`（缺省=auto，解析成 liquid）、`data-bloom-motion="off"`。
- 过渡：上游换配色走 `document.startViewTransition`，`::view-transition-old/new(root)` 320ms
  交叉淡化；`data-bloom-motion="off"` 或 `prefers-reduced-motion` 时上游自己不进过渡。
- 变体状态：`document.body.dataset.bloomVariant` + `localStorage['dsh-bloom-variant']`
  （应用内 Switcher/换季 season/轮换 timer 三来源都走这里）。
- node 半侧不挂（`/api/bloom/dsh-version` 只服务版本展示/一键更新，缺省降级）。

## 数据流

```
上游皮肤 ──写──▶ body 上的 --dsw-* / --bloom-*（含 overrideTokens 的内联覆盖）
                      │ tokenBridge：getComputedStyle(body) → 纯 JS 解析（theme/cssColor.ts）
                      ▼
            ThemeSource（主色/墨色/四个面/气质轨/动效三色）+ 直接换名的那批
                      │ theme/tokens deriveThemeTokens（台阶、对比度、阴影、圆角）
                      ▼
            ThemeTokens ──App.tsx──▶ :root 的 --md-sys-* / --gaea-* / antd theme
```

- 桥的触发点：上游激活、body 的 `data-bloom-variant` / `data-ds-dark-theme` 变化、override 快照变化。
- 桥只读**上游在 body 上实际写出**的令牌：`:root` 上 `dswTokens.css` 把同名令牌链到 gaea
  自己的值，body 值与 `:root` 值相同就说明上游没写（改了名/半装），跳过——否则会把 gaea
  自己的值回灌给自己，把该令牌冻在兜底值上。
- 骨架色（主色/墨色/bg-base/layer-1/layer-2）缺任何一项、或解出来是半透明的，桥不产出半套
  主题，App 继续用色板兜底。
- **解色不走 canvas**：2026-12-09 装机版暗色「深字压深底」——桥原先用「1×1 canvas 画一笔再
  `getImageData` 读回」解色，同一段代码无头 Edge 正常、真机 WebView2 读回全零，整套令牌被压成
  `#000000`；而 jsdom 没有 canvas，这条路径在单测里是哑的。上游令牌只有四种写法
  （`oklch()` / `rgb()` / `rgba()` / `color-mix(in oklch, …)`），纯 JS 就能算；像素读回依赖
  运行环境的渲染状态，不该出现在主题真源的链路上。
- 上游第 3 层默认与第 2 层同值；gaea 表面台阶要求五级可分，同值时 high 档从 container 再走一步。
- 没有浏览器的解色能力不再是前提：解析是纯 JS，jsdom 里同样走真实路径（`tokenBridge.test.ts`
  的「真机事故回归」直接拿装机壳探针快照里的上游原始令牌串过默认解色器）。

## gaea 侧分工

- **上游拥有**：配色内容（15 套 + 标签/诗句）、全部主题色值、变体切换 UI（顶栏 Switcher）、
  氛围装饰（星尘/流星/玻璃/换季，Decorations）、主题偏好设置节、换配色与明暗的过渡动画。
- **gaea 保留**：语义令牌消费层（`--gaea-*`/`--md-sys-*` writer，输入=令牌桥）、上游没有的
  派生（M3 台阶、对比度保障、阴影、圆角）、表面材质的液态玻璃透镜实现
  （`appearance/LiquidLensDefs.tsx`）、字体/字号/密度/自定义强调色。

## 验证

- 单测：`upstreamContract.test.tsx`（真产物）/ `boot.test.tsx` / `tokenBridge.test.ts` /
  `settingsBridge.test.ts` / `theme/tokens.test.ts` / `theme/cssColor.test.ts` / `theme/viewTransition.test.ts`
- `node scripts/sync-dsh-bloom-theme.mjs --check`（产物哈希/palette 哈希/令牌桥对账）
- `npx tsc -b` / eslint / vitest（`AppearancePanel.test.tsx` + `appStore*.test.ts` + `App.tokens.test.ts`）
- 装机壳：启动后 `curl http://127.0.0.1:18123/theme-probe`（诊断口，与冒烟用的 `GAEA_HTTP_PORT`
  桥接口不是同一个）读真 WebView2 的令牌链——`bridged.colorText` 是 `#000000` 就说明解色又坏了
- 真机走查：顶栏 Switcher 换色、明暗、设置节官方面板、旧主题迁移、深浅两档可读性、
  设置页「表面材质」与官方「材质」互相同步。**暗色必须在装机版上实看**，mock / 无头全绿不算数。
