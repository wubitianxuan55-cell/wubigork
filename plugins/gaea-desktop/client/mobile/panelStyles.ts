// 手机端统一视觉层（2026-12-20）。它只覆盖视口 <768px，不改桌面端，也不替换任何
// 面板的业务组件。各插件保留自己的状态、数据与容器查询；这里统一手机上的信息层级：
//   · 输入优先：会话首页用一句短标题把重心让给输入框与快捷开始；
//   · 单列优先：卡片来自内容分组，不用桌面表格的密度硬塞进手机；
//   · 触控优先：高频钮至少 44px，相邻操作留 8px，底部栏与弹层吃进安全区；
//   · 主题跟随：全部取宿主的语义令牌，浅色 / 深色与系统栏随主题切换。
export const MOBILE_PANEL_CSS = `
@media (max-width: 767px) {
  html[data-gaea-phone] :is(
    .gaea-conversation-frame, .gdr-root, .gmc-root, .gtb-root, .gm-root,
    .gp5-root, .wxl-root, .gcl-root, .gpl-root
  ) {
    --gpd-surface: var(--dsw-alias-bg-layer-1);
    --gpd-surface-2: var(--dsw-alias-bg-layer-2);
    --gpd-line: var(--dsw-alias-border-l2);
    --gpd-line-strong: var(--dsw-alias-border-l4);
    --gpd-accent: var(--dsw-alias-state-business-primary);
    --gpd-ink: var(--dsw-alias-label-primary);
    --gpd-secondary: var(--dsw-alias-label-secondary);
    --gpd-muted: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
    --gpd-shadow: 0 18px 44px -36px color-mix(in srgb, var(--dsw-alias-label-primary) 44%, transparent);
  }
  html[data-gaea-phone] :is(
    .gdr-root, .gmc-root, .gtb-root, .gm-root, .gp5-root, .wxl-root,
    .gcl-root, .gpl-root
  ) {
    -webkit-tap-highlight-color: transparent;
  }

  /* ── 聊天 / 编程 / 造价 / 方案：共用会话首页与输入区 ───────────────── */
  html[data-gaea-phone] :is(.dsh-bloom-composer-frost, .dsh-bloom-typing-sparks) {
    display: none !important;
  }
  html[data-gaea-phone] [class*="_scrollBody"]:has([data-mobile-board-actions]) {
    justify-content: flex-start !important;
    padding-top: 16px !important;
    padding-bottom: 24px !important;
  }
  html[data-gaea-phone] [class*="_composerHero"]:has([data-mobile-board-actions]) {
    padding-bottom: 10px;
  }
  html[data-gaea-phone] [class*="_composerHero"]:has([data-mobile-board-actions]) .dshp-rewind-wrap {
    display: none !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) {
    border: 1px solid color-mix(in srgb, var(--gpd-accent) 18%, var(--gpd-line)) !important;
    border-radius: 24px !important;
    background: var(--gpd-surface) !important;
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent),
      0 22px 54px -38px color-mix(in srgb, var(--gpd-accent) 38%, transparent) !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input])::before,
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input])::after {
    display: none !important;
  }
  html[data-gaea-phone] [data-composer-input] {
    min-height: 80px !important;
    font-size: 16px !important;
    line-height: 1.55 !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) [class*="_row"] {
    min-height: 56px !important;
    align-items: center !important;
    gap: 6px !important;
    padding: 4px 6px !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) :is([class*="_tools"], [class*="_modes"], [class*="_standardControls"], [class*="_trailing"]) {
    height: 48px !important;
    align-items: center !important;
    gap: 4px !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) [class*="_trailing"] {
    margin-left: auto !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) :is(
    button[aria-label="添加文件或调用指令"],
    button[aria-label="开始录音"],
    button[aria-label="发送消息"]
  ) {
    width: 44px !important;
    height: 44px !important;
    min-width: 44px !important;
    min-height: 44px !important;
    margin: 0 !important;
    border-radius: 14px !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) button[aria-label="添加文件或调用指令"] {
    border: 0 !important;
    background: color-mix(in srgb, var(--gpd-ink) 6%, transparent) !important;
    box-shadow: none !important;
    color: var(--gpd-secondary) !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) button[aria-label="发送消息"] {
    border: 0 !important;
    background: var(--gpd-ink) !important;
    background-image: none !important;
    box-shadow: 0 10px 24px -18px color-mix(in srgb, var(--gpd-ink) 55%, transparent) !important;
    color: var(--dsw-alias-bg-layer-1) !important;
  }
  html[data-gaea-phone] [class*="_card"]:has([data-composer-input]) :is(
    button[aria-label^="访问模式"],
    button[aria-label^="选择模型"],
    button.dshp-rewind
  ) {
    min-height: 44px !important;
    margin: 0 !important;
    border-radius: 12px !important;
  }
  html[data-gaea-phone] [class*="_composerHero"] :is(button[aria-label^="选择工作区"], [class*="_seat"]) {
    min-height: 44px !important;
    border-radius: 14px !important;
  }

  /* ── 绘梦：先开始创作，再看最近作品 ───────────────────────────────── */
  html[data-gaea-phone] .gdr-root {
    padding: 10px 14px 24px;
    gap: 12px;
    overscroll-behavior-x: contain;
  }
  html[data-gaea-phone] .gdr-hero {
    min-height: 56px;
    padding: 0 2px 8px;
  }
  html[data-gaea-phone] .gdr-identity h1 {
    font-size: 24px;
    font-weight: 690;
    letter-spacing: -.02em;
  }
  html[data-gaea-phone] .gdr-toolbar {
    min-height: 52px;
    padding: 4px;
    border: 1px solid var(--gpd-line);
    border-radius: 18px;
    background: color-mix(in srgb, var(--gpd-surface) 72%, transparent);
  }
  html[data-gaea-phone] .gdr-toolbar button[class*="_button"] {
    min-width: 44px;
    min-height: 44px;
    border-radius: 14px !important;
  }
  html[data-gaea-phone] .gdr-home { gap: 20px; }
  html[data-gaea-phone] .gdr-home-hero {
    gap: 12px;
    padding: 18px 16px 16px;
    border: 1px solid color-mix(in srgb, var(--gpd-accent) 17%, var(--gpd-line));
    border-radius: 24px;
    background:
      radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--gpd-accent) 11%, transparent), transparent 48%),
      color-mix(in srgb, var(--gpd-surface) 92%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .gdr-home-copy h2 {
    font-size: 26px;
    font-weight: 690;
    line-height: 1.18;
    letter-spacing: -.035em;
  }
  html[data-gaea-phone] .gdr-home-copy p {
    margin-top: 7px;
    color: var(--gpd-secondary);
    font-size: 13px;
    line-height: 1.7;
  }
  html[data-gaea-phone] .gdr-home-actions {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr);
    gap: 8px;
    margin-top: 14px;
  }
  html[data-gaea-phone] .gdr-home-primary,
  html[data-gaea-phone] .gdr-home-secondary {
    width: 100%;
    min-height: 50px;
    border-radius: 16px;
    font-size: 13px;
    font-weight: 650;
  }
  html[data-gaea-phone] .gdr-home-engine {
    margin-top: 2px;
    padding-top: 12px;
    border-top: 1px solid var(--gpd-line);
  }
  html[data-gaea-phone] .gdr-home-section-head { margin-bottom: 10px; }
  html[data-gaea-phone] .gdr-home-section-head > strong,
  html[data-gaea-phone] .gdr-home-section-head h3 { font-size: 17px; font-weight: 680; }
  html[data-gaea-phone] .gdr-home-section-head button {
    min-height: 44px;
    padding-inline: 12px;
    border: 1px solid var(--gpd-line);
    background: color-mix(in srgb, var(--gpd-surface) 76%, transparent);
  }
  html[data-gaea-phone] :is(.gdr-home-grid, .gdr-home-skeleton) {
    gap: 10px;
  }
  html[data-gaea-phone] .gdr-home-grid > * {
    overflow: hidden;
    border: 1px solid var(--gpd-line);
    border-radius: 20px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: 0 14px 34px -30px color-mix(in srgb, var(--gpd-ink) 36%, transparent);
  }
  html[data-gaea-phone] .gdr-home-grid article > div { padding: 10px 10px 12px; }

  /* ── 模型中心：把状态、路由、工作区拆成清晰的纵向三段 ─────────────── */
  html[data-gaea-phone] .gmc-shell {
    padding: 10px 14px 26px;
    gap: 14px;
  }
  html[data-gaea-phone] .gmc-topbar { gap: 10px; padding: 0 2px; }
  html[data-gaea-phone] .gmc-brand-mark {
    width: 44px;
    height: 44px;
    border-radius: 15px;
  }
  html[data-gaea-phone] .gmc-identity h1 {
    font-size: 26px;
    font-weight: 690;
    letter-spacing: -.025em;
  }
  html[data-gaea-phone] .gmc-summary {
    overflow: hidden;
    padding: 5px 0;
    border: 1px solid var(--gpd-line);
    border-radius: 20px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .gmc-summary-item { min-height: 62px; justify-content: center; }
  html[data-gaea-phone] .gmc-summary-item strong { font-variant-numeric: tabular-nums; }
  html[data-gaea-phone] .gmc-route-band {
    padding: 14px 12px 12px;
    border-radius: 24px;
  }
  html[data-gaea-phone] .gmc-route-band-list { gap: 10px; padding: 2px 2px 6px; }
  html[data-gaea-phone] .gmc-route-band-list button {
    flex-basis: 68%;
    min-height: 82px;
    border-radius: 16px !important;
  }
  html[data-gaea-phone] .gmc-workspace {
    border: 1px solid var(--gpd-line);
    border-radius: 24px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .gmc-nav {
    padding: 8px 10px;
    background: color-mix(in srgb, var(--gpd-surface) 94%, transparent);
  }
  html[data-gaea-phone] .gmc-nav-item {
    min-height: 48px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gmc-workspace-scroll { padding: 14px 12px 22px; }
  html[data-gaea-phone] .gmc-workspace :is(
    .gmc-card, .gmc-binding-card, .gmc-model-card, .gmc-engine-card,
    .gmc-capability-card, .gmc-catalog-panel, .gmc-custom-card, .gmc-runtime-card
  ) {
    border-radius: 18px;
  }
  html[data-gaea-phone] .gmc-workspace :is(button.gmc-btn, .gmc-card-actions button, .gmc-card-actions a) {
    min-height: 44px;
  }
  html[data-gaea-phone] .gmc-workspace button[class*="_button"] {
    min-height: 44px !important;
  }
  html[data-gaea-phone] .gmc-workspace :is(input, select) { min-height: 44px; }

  /* ── 工具箱：统计是一条轻量信息带，目录卡片承担主要阅读 ───────────── */
  html[data-gaea-phone] .gtb-shell {
    padding: 10px 14px 24px;
    gap: 14px;
  }
  html[data-gaea-phone] .gtb-topbar { gap: 10px 12px; padding: 0 2px; }
  html[data-gaea-phone] .gtb-mark {
    width: 44px;
    height: 44px;
    border-radius: 15px;
  }
  html[data-gaea-phone] .gtb-id-text h1 {
    font-size: 26px;
    font-weight: 690;
    letter-spacing: -.025em;
  }
  html[data-gaea-phone] .gtb-summary {
    gap: 0;
    padding: 8px 2px;
    border: 1px solid var(--gpd-line);
    border-radius: 20px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .gtb-metric { min-height: 56px; justify-content: center; }
  html[data-gaea-phone] .gtb-metric strong { font-size: 20px; font-variant-numeric: tabular-nums; }
  html[data-gaea-phone] .gtb-refresh { border-radius: 15px; }
  html[data-gaea-phone] .gtb-workspace {
    border: 1px solid var(--gpd-line);
    border-radius: 24px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .gtb-nav {
    width: 100%;
    margin: 0;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--gpd-surface) 94%, transparent);
    border-radius: 22px 22px 0 0;
  }
  html[data-gaea-phone] :is(.gtb-nav-item, .gtb-nav button) {
    min-height: 48px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gtb-filter {
    width: auto;
    max-width: none;
    min-height: 48px;
    margin: 12px;
    box-sizing: border-box;
    border: 1px solid var(--gpd-line);
    border-radius: 16px;
    background: color-mix(in srgb, var(--gpd-surface-2) 64%, transparent);
  }
  html[data-gaea-phone] .gtb-canvas { padding: 16px 12px 22px; }
  html[data-gaea-phone] .gtb-heading h2 { font-size: 20px; font-weight: 680; }
  html[data-gaea-phone] :is(
    .gtb-card, .gtb-tool, .gtb-mcp-card, .gtb-entity,
    .gtb-index, .gtb-merge-note
  ) {
    border-color: var(--gpd-line);
    border-radius: 18px;
  }
  html[data-gaea-phone] :is(.gtb-card, .gtb-tool, .gtb-mcp-card) {
    background: color-mix(in srgb, var(--gpd-surface) 86%, transparent);
    box-shadow: 0 12px 30px -28px color-mix(in srgb, var(--gpd-ink) 34%, transparent);
  }
  html[data-gaea-phone] .gtb-workspace :is(.gtb-btn, button.gtb-tool, button.gtb-mcp-card) {
    min-height: 44px;
  }
  html[data-gaea-phone] .gtb-status-filter button {
    min-height: 44px !important;
  }
  html[data-gaea-phone] .gtb-board-flat button,
  html[data-gaea-phone] .gtb-board-chip {
    min-width: 44px;
    min-height: 44px !important;
  }

  /* ── 记忆库：头部只保留身份与两个动作，筛选变成单行横滑 ───────────── */
  html[data-gaea-phone] .gm-head {
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
  }
  html[data-gaea-phone] .gm-mark {
    width: 40px;
    height: 40px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gm-id-text h1 {
    font-size: 24px;
    font-weight: 690;
    letter-spacing: -.02em;
  }
  html[data-gaea-phone] .gm-id-text p { display: none; }
  html[data-gaea-phone] .gm-head-actions { flex-wrap: nowrap; gap: 8px; }
  html[data-gaea-phone] .gm-refresh {
    width: 44px;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gm-refresh .gm-btn-label { display: none; }
  html[data-gaea-phone] .gm-head-actions .is-primary {
    min-height: 44px;
    padding: 0 13px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gm-rail {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 10px;
    padding: 11px 14px 12px;
    background: color-mix(in srgb, var(--gpd-surface) 70%, transparent);
  }
  html[data-gaea-phone] .gm-rail-overview { width: 100%; flex: none; }
  html[data-gaea-phone] .gm-rail-total strong { font-size: 28px; font-variant-numeric: tabular-nums; }
  html[data-gaea-phone] .gm-metrics {
    flex: 1 1 auto;
    flex-wrap: nowrap;
    justify-content: flex-start;
    gap: 6px;
    min-width: 0;
    overflow-x: auto;
    padding: 2px 0 4px;
    scrollbar-width: none;
  }
  html[data-gaea-phone] .gm-metrics::-webkit-scrollbar { display: none; }
  html[data-gaea-phone] .gm-metric {
    flex: none;
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--gpd-line);
    border-radius: 14px;
    background: color-mix(in srgb, var(--gpd-surface) 82%, transparent);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  html[data-gaea-phone] .gm-rail-filters { width: 100%; flex: none; min-width: 0; }
  html[data-gaea-phone] .gm-filter-list {
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    padding: 2px 0 4px;
    scrollbar-width: none;
  }
  html[data-gaea-phone] .gm-filter-list::-webkit-scrollbar { display: none; }
  html[data-gaea-phone] .gm-filter {
    flex: none;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 999px;
    font-size: 12.5px;
    font-weight: 580;
  }
  html[data-gaea-phone] .gm-main-head { padding: 12px 14px; }
  html[data-gaea-phone] .gm-search {
    min-height: 48px;
    border: 1px solid var(--gpd-line);
    border-radius: 16px;
    background: color-mix(in srgb, var(--gpd-surface) 82%, transparent);
  }
  html[data-gaea-phone] .gm-main-scroll { padding: 18px 14px 46px; }
  html[data-gaea-phone] .gm-section-title { font-size: 20px; font-weight: 680; }
  html[data-gaea-phone] .gm-card {
    padding: 16px 14px 14px 18px;
    border: 1px solid var(--gpd-line);
    border-radius: 20px;
    background: color-mix(in srgb, var(--gpd-surface) 88%, transparent);
    box-shadow: 0 14px 36px -32px color-mix(in srgb, var(--gpd-ink) 36%, transparent);
  }
  html[data-gaea-phone] .gm-card-title { font-size: 16px; line-height: 1.45; }
  html[data-gaea-phone] .gm-card-summary { font-size: 13.5px; line-height: 1.68; }
  html[data-gaea-phone] .gm-root :is(.gm-btn, button.gm-chip, .gm-group-toggle) { min-height: 44px; }

  /* ── 众神殿：大厅从巨型海报改成可直接开始的议事卡 ─────────────────── */
  html[data-gaea-phone] .gp5-lobby-inner {
    display: flex;
    flex-direction: column;
    padding: 16px 14px 30px;
  }
  html[data-gaea-phone] .gp5-lobby-refresh {
    top: 10px;
    right: 10px;
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    justify-content: center;
    padding: 0;
    border: 1px solid var(--gp5-line);
    border-radius: 14px;
    background: color-mix(in srgb, var(--gp5-panel) 82%, transparent);
  }
  html[data-gaea-phone] .gp5-lobby-head {
    align-items: flex-start;
    padding: 4px 52px 0 2px;
    text-align: left;
  }
  html[data-gaea-phone] .gp5-lobby-kicker {
    gap: 8px;
    font-size: 11.5px;
    letter-spacing: .08em;
  }
  html[data-gaea-phone] .gp5-lobby-kicker > span {
    width: 40px;
    height: 40px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .gp5-lobby-head h1 {
    margin-top: 16px;
    font-size: clamp(28px, 8.2vw, 34px);
    font-weight: 720;
    line-height: 1.18;
    letter-spacing: -.04em;
  }
  html[data-gaea-phone] .gp5-lobby-head h1 span { display: inline-block; }
  html[data-gaea-phone] .gp5-lobby-head p {
    margin-top: 10px;
    font-size: 13px;
    line-height: 1.68;
  }
  html[data-gaea-phone] .gp5-invoke {
    margin-top: 18px;
    border-radius: 24px;
    box-shadow:
      0 22px 54px -38px color-mix(in srgb, var(--gp5-ink) 52%, transparent),
      inset 0 1px 0 var(--gp5-shine);
  }
  html[data-gaea-phone] .gp5-invoke textarea {
    min-height: 106px;
    padding: 16px 16px 6px;
    border-radius: 24px 24px 0 0;
    font-size: 15.5px;
    line-height: 1.65;
  }
  html[data-gaea-phone] .gp5-invoke-bar {
    flex-wrap: nowrap;
    align-items: center;
    gap: 6px;
    padding: 6px 10px 10px;
  }
  html[data-gaea-phone] .gp5-invoke-summary {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 48px;
    margin: 0;
    padding: 4px 6px 4px 4px;
  }
  html[data-gaea-phone] .gp5-invoke-summary-mark { width: 38px; height: 38px; }
  html[data-gaea-phone] .gp5-invoke-summary-copy small { max-width: 118px; }
  html[data-gaea-phone] .gp5-invoke-start {
    flex: none;
    width: auto;
    min-width: 112px;
    min-height: 48px;
    padding-inline: 14px;
    border-radius: 16px;
  }
  html[data-gaea-phone] .gp5-lobby-foot {
    align-items: stretch;
    gap: 8px;
    margin-top: 14px;
    padding: 10px 2px 0;
    border-top: 1px solid var(--gp5-line);
  }
  html[data-gaea-phone] .gp5-lobby-foot-links { align-items: center; gap: 8px; }
  html[data-gaea-phone] .gp5-lobby-recent {
    flex: 1 1 auto;
    max-width: none;
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid var(--gp5-line);
    border-radius: 14px;
    background: color-mix(in srgb, var(--gp5-panel) 78%, transparent);
    font-size: 11px;
  }
  html[data-gaea-phone] .gp5-legacy-toggle {
    min-height: 44px;
    padding: 0 8px;
    border: 1px solid var(--gp5-line);
    border-radius: 14px;
    background: color-mix(in srgb, var(--gp5-panel) 78%, transparent);
  }
  html[data-gaea-phone] .gp5-root :is(
    .gp5-btn, .gp5-back, .gp5-round, .gp5-seat-dock-summary
  ) { min-height: 44px; }
  html[data-gaea-phone] .gp5-issue-card,
  html[data-gaea-phone] .gp5-flow-card,
  html[data-gaea-phone] .gp5-arguments { border-radius: 20px; }
  html[data-gaea-phone] .gp5-canvas { padding: 14px 12px 22px; }
  html[data-gaea-phone] .gp5-issue-head { gap: 8px; padding: 10px 12px; }

  /* ── 文学：只重排书架 / 写作 / 设定等管理页，阅读室保持原样 ─────────── */
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) .wxl-header {
    padding: 8px 12px 10px;
    background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, transparent);
  }
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) :is(
    .wxl-tab, .wxl-mode-tab, .wxl-header-actions button,
    .wxl-header-actions select, .wxl-list-button
  ) { min-height: 44px; }
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) .wxl-tab { border-radius: 12px; }
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) .wxl-header-actions > button {
    width: 44px;
    border-radius: 14px;
  }
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) .wxl-feature {
    border: 1px solid var(--dsw-alias-border-l2);
    border-radius: 22px;
    background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent);
    box-shadow: var(--gpd-shadow);
  }
  html[data-gaea-phone] .wxl-root:not([data-wxl-tab="read"]) .wxl-book-grid { gap: 12px; }

  /* ── 造价 / 方案：会话后的业务面板，统一控件、卡片与横向数据区 ──────── */
  html[data-gaea-phone] .gcl-home-shell { padding: 20px 16px 24px; }
  html[data-gaea-phone] .gcl-home-copy h1 { font-size: clamp(32px, 10vw, 40px); letter-spacing: -.04em; }
  html[data-gaea-phone] .gcl-home-actions { gap: 10px; margin-top: 22px; }
  html[data-gaea-phone] .gcl-home-primary {
    min-height: 50px;
    padding-inline: 18px;
    border-radius: 16px;
    font-weight: 650;
  }
  html[data-gaea-phone] .gcl-header {
    gap: 8px 10px;
    padding: 9px 12px;
    background: color-mix(in srgb, var(--gpd-surface) 94%, transparent);
  }
  html[data-gaea-phone] .gcl-root :is(
    .gcl-tab, .gcl-mobile-context, .gcl-filter-trigger, .gcl-chip,
    .gcl-select, .gcl-input, .gcl-searchbox, .gcl-load-more
  ) { min-height: 44px; }
  html[data-gaea-phone] .gcl-root :is(.gcl-input, .gcl-select, .gcl-textarea) { border-radius: 14px; }
  html[data-gaea-phone] .gcl-tabs { gap: 4px; padding-bottom: 2px; }
  html[data-gaea-phone] .gcl-tab { border-radius: 12px; }
  html[data-gaea-phone] .gcl-center-head { gap: 10px; padding: 10px 12px; }
  html[data-gaea-phone] .gcl-table-wrap,
  html[data-gaea-phone] .gcl-detail-table-wrap { border-radius: 16px; }
  html[data-gaea-phone] .gcl-detail { border-radius: 0; }
  html[data-gaea-phone] .gcl-detail-body { padding-inline: 14px; }
  html[data-gaea-phone] .gpl-header {
    gap: 8px 10px;
    padding: 9px 12px;
    background: color-mix(in srgb, var(--gpd-surface) 94%, transparent);
  }
  html[data-gaea-phone] .gpl-root :is(
    .gpl-tab, .gpl-mobile-tab, .gpl-input, .gpl-select, .gpl-textarea,
    .gpl-search-input, .gpl-foot-button, .gpl-load-more
  ) { min-height: 44px; }
  html[data-gaea-phone] .gpl-mobile-tabs {
    gap: 6px;
    padding: 8px 12px;
    background: color-mix(in srgb, var(--gpd-surface) 94%, transparent);
  }
  html[data-gaea-phone] .gpl-mobile-tab { flex: 1 1 0; border-radius: 13px; }
  html[data-gaea-phone] .gpl-article { padding: 20px 16px 34px; }
  html[data-gaea-phone] .gpl-table-wrap { border-radius: 16px; }
}

/* dsh-wubi 悬浮钮在手机档压住底栏「更多」页签（2026-12-31 审计：390×844 实测
   悬浮钮 [289–374px] 盖住页签 [310–384px]）——手机端面板入口全在底栏与「更多」里，
   这个桌面悬浮件直接收起 */
html[data-gaea-phone] .dshp-launch { display: none !important; }

/* 阅读时收输入框（2026-12-31 用户令）：PhoneShell 盯会话滚动容器——往下滚（在读）
   挂 data-gaea-reading，composer 摘掉；往上滚 / 聚焦输入 / 键盘弹出即回。composer
   sticky 在滚容器尾部、藏在视口外，摘掉不动当前阅读位置。 */
html[data-gaea-phone][data-gaea-reading] [data-composer-seat] { display: none !important; }

@media (max-width: 767px) and (prefers-reduced-motion: reduce) {
  html[data-gaea-phone] :is(
    .gdr-toolbar button, .gdr-home-primary, .gdr-home-secondary,
    .gmc-nav-item, .gtb-nav-item, .gm-filter, .gm-card,
    .gp5-invoke, .gcl-tab, .gpl-mobile-tab
  ) { transition: none !important; }
}
`
