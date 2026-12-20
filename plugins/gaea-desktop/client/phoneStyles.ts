// Gaea 手机模式的样式（2026-12-19）。整层只在视口 <768px 生效——与上游布局的
// 抽屉断点同线（<1024 侧栏进抽屉，<768 选面板即收抽屉）——桌面端零影响。
// 全部走 --dsw-alias-* 主题令牌，深浅色跟随宿主。
//
// 三块：外壳（底栏所在行 / 顶栏座命中区 / 抽屉改横条）、底部板块栏与「更多」
// 面板自身的样式、会话页（页头、输入区）的触控适配。各面板内部的紧凑化写在
// 各自面板的样式里（认准容器档），不在这里。
export const PHONE_CSS = `
@media (max-width: 767px) {
  /* ── 外壳 ───────────────────────────────────────────────────── */
  /* 底栏所在的壳行：高度跟底栏走，不滚动 */
  [class*="_frame"] > [data-shell-bottom]:has([data-gaea-phone-bar]) { overflow: hidden; }

  /* 顶栏座：28px 的图标钮命中区扩到 44×44（负外边距占位不变，视觉位置不动） */
  [class*="_frame"][data-sidebar-drawer] [class*="_leadingSeat"] button {
    min-width: 44px; min-height: 44px; margin: -8px;
  }

  /* 抽屉：图标轨改横条置于顶部（板块切换另由底栏承担），会话树拿全宽 */
  [class*="_frame"][data-sidebar-drawer] [class*="_sidebarCol"] { width: min(86vw, 340px) !important; }
  [class*="_sidebarCol"] > [data-slot] > div { width: auto !important; flex-direction: column !important; }
  [data-gaea-rail] {
    width: auto !important; height: auto !important; flex: none !important;
    flex-direction: row !important; align-items: center !important;
    box-sizing: border-box; padding: 5px 8px !important; gap: 3px !important;
    overflow-x: auto !important; overflow-y: hidden !important;
    border-right: none !important; border-bottom: 1px solid var(--dsw-alias-border-l2);
    scrollbar-width: none;
  }
  [data-gaea-rail]::-webkit-scrollbar { display: none; }
  [data-gaea-rail] > div[style*="flex: 1"] { display: none !important; }
  [data-gaea-rail] [data-gaea-rail-divider] { width: 1px; height: 22px; margin: 0 3px; flex: none; }
  [data-gaea-rail] [data-gaea-rail-item], [data-gaea-rail] [data-gaea-rail-home] { margin: 0 !important; flex: none; }
  [data-gaea-official-workspace] { width: 100% !important; flex: 1 1 auto !important; min-height: 0; }
  /* 抽屉里的收起钮与会话树行内的小钮（··· / ＋）：命中区放大，占位不变 */
  button[data-sidebar-toggle] { min-width: 44px; min-height: 44px; margin: -8px; }
  [data-sidebar-scrollport] [role="treeitem"] button[aria-label]:not([data-row-key]) {
    min-width: 36px; min-height: 36px; margin: -6px;
  }
  /* 抽屉「工作区」行的小钮（搜索 / 视图选项 / 添加工作区）与板头「归属」钮：同样放大 */
  [data-sidebar-workspace-header] button { min-width: 36px; min-height: 36px; margin: -4px; }
  [data-gaea-assign-toggle] { min-height: 32px; margin-top: -3px; margin-bottom: -3px; }

  /* ── 会话页 ─────────────────────────────────────────────────── */
  /* 页头：标题拿到剩余宽度；工具钮命中区 44px */
  /* 页头左端让开顶栏座：上游的「解除卡顿」钮正好落在侧栏开关上（真机两枚图标叠成一团） */
  [class*="_header"] > [data-conversation-header-leading] { margin-left: 28px; }
  [class*="_titleRow"] { min-width: 0; }
  [class*="_titleRow"] > [class*="_headerUtilities"] { min-width: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
  [class*="_titleRow"] > [class*="_headerUtilities"]::-webkit-scrollbar { display: none; }
  /* 工具钮里「编队面板 / 底部面板 / 上下文诊断」三个开关手机上收起：它们各占一位，
     把标题挤成一个字；同样的内容在视图页签（对话 / 轨迹 ··· 里的编队、上下文）仍可
     打开。模型选择、更多操作、解除卡顿留着。 */
  [class*="_headerUtilities"] [data-session-panel-toggle],
  [class*="_headerUtilities"] [aria-label="展开底部面板"],
  [class*="_headerUtilities"] [aria-label="上下文诊断"] { display: none !important; }
  [class*="_titleCluster"] { flex: 1 1 auto; min-width: 0; }
  [class*="_headerUtilities"] button, [class*="_headerCorner"] button, [data-conversation-header-leading] button {
    min-width: 44px; min-height: 44px; margin: -8px; flex: none;
  }
  /* 视图页签（对话 / 轨迹 / 造价数据库…）与其溢出钮：高度到 44px */
  [class*="_tabs"] [role="tab"] { min-height: 44px; }
  [class*="_viewsMoreAnchor"] button { min-width: 44px; min-height: 44px; margin: -11px; }

  /* 输入区的小钮（工作区 / 访问模式 / 回退 / 模型）与底部面板开关：上游做的是 28px 高的
     桌面密度钮，真机上点不准。命中区纵向扩到 36px——负外边距占位不变，工具行的内容区
     正好 36px，不会压到相邻控件（真机量的：行内边距 4/8/8，钮居中各留 4px）。 */
  button[aria-label^="选择工作区"], button[aria-label^="访问模式"], button[aria-label^="选择模型"],
  button.dshp-rewind, [data-dsh-bottom-toggle] {
    min-height: 36px; margin-top: -4px; margin-bottom: -4px;
  }
  [data-dsh-bottom-toggle] { min-width: 36px; margin-left: -4px; margin-right: -4px; }
  /* 起始页工作区行里的预设席钮（「编程」「聊天模式」那枚）：同为 28px，一并到 36px */
  [class*="_heroWorkspaceRow"] button { min-height: 36px; margin-top: -4px; margin-bottom: -4px; }

  /* ── 沉浸（面板经 gaea-immerse 申请）──────────────────────────── */
  /* top：收掉顶栏座（侧栏开关）与 mainPanel 的 48px 让位区——入口面板没有会话页头，
     这 48px 本来只给那一枚开关。选择器 specificity 要压过上游那条
     .frame[data-sidebar-drawer] .mainPanel[data-global-panel]{padding-top:…}（0,4,0） */
  html[data-gaea-immersive] [data-shell-leading] { display: none !important; }
  html[data-gaea-immersive][data-gaea-phone] [class*="_frame"][data-sidebar-drawer] [class*="_mainPanel"][data-global-panel] { padding-top: 0 !important; }
  /* all：底栏归零（.gph-bar.is-immersive），壳行高度跟底栏走 */
}
`

// 底部板块栏与「更多」面板自身的样式。不套媒体查询：组件只在手机模式才渲染。
export const PHONE_BAR_CSS = `
.gph-bar {
  --gph-accent: var(--dsw-alias-state-business-primary);
  display: flex;
  align-items: stretch;
  height: var(--gph-bar-h, 56px);
  overflow: hidden;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, transparent);
  backdrop-filter: blur(16px) saturate(120%);
  -webkit-backdrop-filter: blur(16px) saturate(120%);
  box-shadow: inset 0 1px 0 var(--dsw-alias-border-l2);
  transition: height 180ms cubic-bezier(.22, 1, .36, 1), opacity 140ms ease;
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
}
.gph-bar.is-kb { height: 0; opacity: 0; }
/* 沉浸 all：面板申请真全屏（如文学全屏阅读），底栏让位 */
.gph-bar.is-immersive { height: 0; opacity: 0; pointer-events: none; }
.gph-tab {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 10px;
  font-weight: 540;
  line-height: 1;
  letter-spacing: .02em;
  white-space: nowrap;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.gph-tab-ico {
  display: grid;
  place-items: center;
  width: 46px;
  height: 30px;
  border-radius: 999px;
  transition: background-color 180ms ease, color 180ms ease, transform 160ms ease;
}
.gph-tab[aria-current="page"] { color: var(--gph-accent); }
.gph-tab[aria-current="page"] .gph-tab-ico { background: color-mix(in srgb, var(--gph-accent) 15%, transparent); }
.gph-tab:active .gph-tab-ico { background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); transform: scale(.94); }
.gph-tab:focus-visible { outline: 2px solid var(--gph-accent); outline-offset: -3px; border-radius: 10px; }

.gph-layer { position: fixed; inset: 0; z-index: 200; }
.gph-scrim { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1); opacity: 0; animation: gph-fade 200ms ease forwards; }
.gph-sheet {
  position: absolute;
  left: 0; right: 0; bottom: var(--gph-bar-h, 56px);
  max-height: calc(100vh - var(--gph-bar-h, 56px) - 56px);
  overflow-y: auto;
  padding: 8px 14px 16px;
  box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1);
  border-top: 1px solid var(--dsw-alias-border-l2);
  border-radius: 18px 18px 0 0;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
  transform: translateY(100%);
  animation: gph-rise 260ms cubic-bezier(.22, 1, .36, 1) forwards;
}
@keyframes gph-fade { to { opacity: 1; } }
@keyframes gph-rise { to { transform: translateY(0); } }
.gph-grab { width: 36px; height: 4px; margin: 2px auto 10px; border-radius: 2px; background: var(--dsw-alias-border-l2); }
.gph-sheet-head { display: flex; align-items: baseline; gap: 10px; padding: 2px 2px 10px; }
.gph-sheet-head strong { font-size: 15px; font-weight: 650; }
.gph-sheet-head span { font-size: 11px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.gph-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.gph-cell { position: relative; }
.gph-board {
  width: 100%;
  min-height: 82px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin: 0;
  padding: 10px 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 14px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.gph-board:active { transform: scale(.97); }
.gph-board-ico {
  display: grid;
  place-items: center;
  width: 42px; height: 42px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  color: var(--dsw-alias-label-secondary);
}
.gph-board-copy { display: flex; flex-direction: column; align-items: center; gap: 1px; max-width: 100%; }
.gph-board-copy strong { font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.gph-cell.is-active { border-color: transparent; }
.gph-cell.is-active .gph-board { border-color: color-mix(in srgb, var(--gph-accent) 45%, transparent); background: color-mix(in srgb, var(--gph-accent) 12%, transparent); }
.gph-cell.is-active .gph-board-ico { color: var(--gph-accent); background: color-mix(in srgb, var(--gph-accent) 16%, transparent); }
.gph-pin {
  position: absolute;
  top: 3px; right: 3px;
  width: 32px; height: 32px;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  opacity: .55;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.gph-pin.is-on { color: var(--gph-accent); opacity: 1; }
.gph-pin:active { background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); opacity: 1; }
.gph-sheet-sub { margin: 14px 2px 8px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.gph-tools { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.gph-tool {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-height: 64px;
  margin: 0;
  padding: 9px 2px;
  border: 0;
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.gph-tool:active { transform: scale(.96); }
.gph-tool > svg { color: var(--dsw-alias-label-secondary); }
.gph-board:focus-visible, .gph-pin:focus-visible, .gph-tool:focus-visible { outline: 2px solid var(--gph-accent); outline-offset: 1px; }
@media (prefers-reduced-motion: reduce) {
  .gph-bar, .gph-tab-ico, .gph-board, .gph-tool { transition: none !important; animation: none !important; }
  .gph-scrim, .gph-sheet { animation-duration: 1ms !important; }
}
`
