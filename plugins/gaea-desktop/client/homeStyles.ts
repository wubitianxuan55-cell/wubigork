// Gaea 首页的编辑部式工作台索引。
// 视觉只依赖系统令牌：一套强调色、一套中性色；不引入外部字体或图片。
export const GAEA_HOME_CSS = `
html[data-gaea-home-active] .dsh-bloom-trigger,
html[data-gaea-home-active] .dsh-bloom-menu,
html[data-gaea-home-active] .gbf-bloom-trigger,
html[data-gaea-home-active] .dshp-launch,
html[data-gaea-home-active] .dshp-dock { display: none !important; }

.gah-root {
  --gah-bg: var(--dsw-alias-bg-base);
  --gah-layer: var(--dsw-alias-bg-layer-1);
  --gah-text: var(--dsw-alias-label-primary);
  --gah-copy: var(--dsw-alias-label-secondary);
  --gah-muted: var(--dsw-alias-label-tertiary);
  --gah-accent: var(--dsw-alias-state-business-primary);
  --gah-line: color-mix(in srgb, var(--gah-text) 11%, transparent);
  --gah-line-soft: color-mix(in srgb, var(--gah-text) 6%, transparent);
  --gah-ease: cubic-bezier(.22, 1, .36, 1);
  --gah-serif: "Noto Serif SC", "Songti SC", "STSong", serif;
  --gah-sans: "Noto Sans SC", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  --gah-latin: "Bahnschrift", "Aptos", "Segoe UI", sans-serif;
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  box-sizing: border-box;
  color: var(--gah-text);
  font-family: var(--gah-sans);
  font-variant-numeric: tabular-nums;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(ellipse 54% 72% at 8% 2%, color-mix(in srgb, var(--gah-accent) 10%, transparent) 0, transparent 68%),
    radial-gradient(ellipse 42% 62% at 96% 94%, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 64%, var(--gah-accent) 6%) 0, transparent 74%),
    color-mix(in srgb, var(--gah-bg) 96%, var(--gah-layer) 4%);
  container-type: inline-size;
  container-name: gaea-launcher;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--gah-text) 16%, transparent) transparent;
}
.gah-root::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    linear-gradient(112deg, transparent 0 47%, color-mix(in srgb, var(--gah-text) 2.4%, transparent) 47.1% 47.2%, transparent 47.3%),
    radial-gradient(circle at 86% -10%, transparent 0 215px, color-mix(in srgb, var(--gah-accent) 9%, transparent) 216px 217px, transparent 218px 330px, color-mix(in srgb, var(--gah-accent) 3%, transparent) 331px 332px, transparent 333px);
  opacity: .9;
}
.gah-root::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  opacity: .028;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.8'/%3E%3C/svg%3E");
}
.gah-root *,
.gah-root *::before,
.gah-root *::after { box-sizing: border-box; }

.gah-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1720px;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(20px, 2.2vw, 34px) clamp(24px, 4.2vw, 76px) clamp(18px, 2vw, 28px);
  display: flex;
  flex-direction: column;
}

.gah-head {
  flex: none;
  min-height: 38px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--gah-line);
  animation: gah-rise 700ms var(--gah-ease) both;
}
.gah-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.gah-brand img {
  width: 32px;
  height: 32px;
  flex: none;
  object-fit: contain;
  filter: drop-shadow(0 7px 12px color-mix(in srgb, var(--gah-accent) 22%, transparent));
}
.gah-brand > div { display: grid; gap: 3px; }
.gah-brand strong {
  font-family: var(--gah-latin);
  font-size: 13px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: .24em;
}
.gah-brand span {
  color: var(--gah-copy);
  font-family: var(--gah-latin);
  font-size: 8.5px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: .19em;
}
.gah-head-status {
  display: flex;
  align-items: center;
  gap: 13px;
  color: var(--gah-copy);
  font-size: 11px;
  font-weight: 450;
  line-height: 1.2;
  letter-spacing: .04em;
  white-space: nowrap;
}
.gah-ready { display: inline-flex; align-items: center; gap: 8px; }
.gah-ready i {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}
.gah-head-rule { width: 38px; height: 1px; background: var(--gah-line); }

.gah-stage {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(360px, .95fr) minmax(500px, 1.05fr);
  gap: clamp(42px, 5vw, 96px);
  align-items: stretch;
  padding: clamp(30px, 4.5vh, 54px) 0 clamp(24px, 3.5vh, 40px);
}

.gah-hero {
  position: relative;
  isolation: isolate;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding-top: 5px;
}
.gah-topography {
  position: absolute;
  top: -6%;
  right: -14%;
  z-index: 0;
  width: min(44vw, 610px);
  height: auto;
  color: var(--gah-accent);
  opacity: .16;
  pointer-events: none;
  transform-origin: 72% 48%;
  animation: gah-contour-in 940ms var(--gah-ease) both;
}
.gah-topography path,
.gah-topography circle { vector-effect: non-scaling-stroke; }
.gah-hero-meta {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  animation: gah-rise 720ms 80ms var(--gah-ease) backwards;
}
.gah-kicker {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: var(--gah-muted);
  font-size: 11px;
  font-weight: 520;
  line-height: 1.3;
  letter-spacing: .10em;
}
.gah-kicker-state {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--gah-accent);
  font-weight: 650;
}
.gah-kicker-state::before { content: ""; width: 24px; height: 1px; background: currentColor; }
.gah-hero-number {
  color: var(--gah-muted);
  font-family: var(--gah-latin);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: .15em;
  white-space: nowrap;
}
.gah-preview {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 39rem;
  margin-top: clamp(28px, 6.4vh, 68px);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  animation: gah-preview-in 620ms var(--gah-ease) both;
}
.gah-preview-glyph {
  width: 44px;
  height: 44px;
  margin-bottom: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gah-accent);
}
.gah-preview h1 {
  margin: 0 0 0 -.055em;
  color: var(--gah-text);
  font-family: var(--gah-serif);
  font-size: clamp(100px, 10.2cqw, 168px);
  font-weight: 560;
  font-synthesis: none;
  line-height: .88;
  letter-spacing: -.075em;
  text-wrap: balance;
}
.gah-preview h1 span { color: var(--gah-accent); }
.gah-preview-title {
  margin: 22px 0 0;
  color: var(--gah-text);
  font-size: clamp(25px, 2.1vw, 34px);
  font-weight: 560;
  line-height: 1.25;
  letter-spacing: -.035em;
  text-wrap: balance;
}
.gah-preview-copy {
  max-width: 29em;
  margin: 14px 0 0;
  color: var(--gah-copy);
  font-size: 15px;
  font-weight: 400;
  line-height: 1.9;
  letter-spacing: .005em;
  text-wrap: balance;
}
.gah-enter {
  appearance: none;
  min-height: 48px;
  margin-top: 32px;
  padding: 5px 5px 5px 21px;
  display: inline-flex;
  align-items: center;
  gap: 18px;
  border: 0;
  border-radius: 999px;
  background: var(--gah-text);
  color: var(--gah-bg);
  box-shadow: 0 18px 34px -27px color-mix(in srgb, var(--gah-text) 76%, transparent);
  font: inherit;
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: .04em;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 360ms var(--gah-ease), box-shadow 360ms var(--gah-ease);
}
.gah-enter-arrow {
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--gah-bg) 17%, transparent);
  transition: transform 360ms var(--gah-ease), background-color 360ms var(--gah-ease);
}
.gah-hero-foot {
  position: relative;
  z-index: 1;
  width: 100%;
  margin-top: auto;
  padding-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border-top: 1px solid var(--gah-line-soft);
  color: var(--gah-muted);
  font-family: var(--gah-latin);
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: .13em;
  animation: gah-rise 760ms 180ms var(--gah-ease) backwards;
}
.gah-hero-foot span:first-child { white-space: nowrap; }
.gah-hero-foot span:last-child { font-family: var(--gah-sans); letter-spacing: .04em; text-align: right; }

.gah-index {
  --gah-index-pad: clamp(30px, 3.2vw, 58px);
  position: relative;
  min-width: 0;
  padding-left: var(--gah-index-pad);
  border-left: 1px solid var(--gah-line);
  display: flex;
  flex-direction: column;
  justify-content: center;
  animation: gah-rise 760ms 130ms var(--gah-ease) backwards;
}
.gah-index-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--gah-line);
  color: var(--gah-copy);
}
.gah-index-head span:first-child {
  font-size: 12px;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: .12em;
}
.gah-index-head span:last-child {
  color: var(--gah-muted);
  font-family: var(--gah-latin);
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: .15em;
  white-space: nowrap;
}

.gah-list { display: flex; flex-direction: column; }
.gah-row {
  appearance: none;
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: 62px;
  margin: 0;
  padding: 0 2px 0 0;
  display: grid;
  grid-template-columns: 30px 30px minmax(0, 1fr) 44px 30px;
  align-items: center;
  gap: 13px;
  border: 0;
  border-bottom: 1px solid var(--gah-line-soft);
  border-radius: 0;
  background: transparent;
  color: var(--gah-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  animation: gah-list-in 560ms calc(160ms + var(--gah-index, 0) * 38ms) var(--gah-ease) backwards;
  transition: transform 300ms var(--gah-ease), border-color 360ms var(--gah-ease);
}
.gah-row::before {
  content: "";
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: calc(var(--gah-index-pad) * -1 - 1px);
  z-index: 3;
  width: 2px;
  background: var(--gah-accent);
  opacity: 0;
  transform: scaleY(.25);
  transform-origin: center;
  transition: transform 420ms var(--gah-ease), opacity 300ms var(--gah-ease);
}
.gah-row::after {
  content: "";
  position: absolute;
  inset: 0 -14px;
  z-index: 0;
  pointer-events: none;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gah-accent) 8%, transparent), color-mix(in srgb, var(--gah-accent) 2%, transparent) 58%, transparent);
  opacity: 0;
  transition: opacity 360ms var(--gah-ease);
}
.gah-row > span { position: relative; z-index: 1; }
.gah-row[data-previewed="true"]::before { opacity: 1; transform: scaleY(1); }
.gah-row[data-previewed="true"]::after { opacity: 1; }
.gah-row-number {
  color: var(--gah-muted);
  font-family: var(--gah-latin);
  font-size: 10px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: .08em;
}
.gah-row-glyph {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  color: var(--gah-copy);
  transition: transform 360ms var(--gah-ease), color 300ms var(--gah-ease);
}
.gah-row-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: transform 420ms var(--gah-ease);
}
.gah-row-copy strong {
  color: var(--gah-text);
  font-size: 19px;
  font-weight: 540;
  line-height: 1.15;
  letter-spacing: -.025em;
}
.gah-row-copy small {
  overflow: hidden;
  color: var(--gah-muted);
  font-size: 11.5px;
  font-weight: 430;
  line-height: 1.25;
  letter-spacing: .015em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gah-row-current {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--gah-accent);
  font-size: 10.5px;
  font-weight: 620;
  line-height: 1;
  letter-spacing: .05em;
  white-space: nowrap;
}
.gah-row-current i {
  width: 4px;
  height: 4px;
  flex: none;
  border-radius: 50%;
  background: currentColor;
}
.gah-row-arrow {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--gah-muted);
  transition: transform 360ms var(--gah-ease), color 300ms var(--gah-ease), background-color 360ms var(--gah-ease);
}
.gah-row[data-previewed="true"] .gah-row-glyph { color: var(--gah-accent); transform: translateY(-1px) scale(1.07); }
.gah-row[data-previewed="true"] .gah-row-copy { transform: translateX(5px); }
.gah-row[data-previewed="true"] .gah-row-arrow {
  color: var(--gah-accent);
  background: color-mix(in srgb, var(--gah-accent) 9%, transparent);
  transform: translateX(1px);
}
.gah-row:focus-visible,
.gah-tool:focus-visible,
.gah-enter:focus-visible { outline: 2px solid var(--gah-accent); outline-offset: -2px; }
.gah-enter:focus-visible { outline-offset: 4px; }
.gah-row:active { transform: scale(.992); }
.gah-enter:active { transform: scale(.98); }

.gah-utilities { margin-top: clamp(18px, 2.6vh, 28px); }
.gah-tool-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: clamp(22px, 2.6vw, 42px);
}
.gah-tool {
  appearance: none;
  position: relative;
  min-width: 0;
  min-height: 46px;
  margin: 0;
  padding: 0 2px;
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 9px;
  border: 0;
  border-bottom: 1px solid var(--gah-line-soft);
  border-radius: 0;
  background: transparent;
  color: var(--gah-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  animation: gah-list-in 540ms calc(380ms + var(--gah-index, 0) * 26ms) var(--gah-ease) backwards;
  transition: transform 260ms var(--gah-ease);
}
.gah-tool:active { transform: scale(.985); }
.gah-tool-glyph {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  color: var(--gah-copy);
  transition: transform 340ms var(--gah-ease), color 280ms var(--gah-ease);
}
.gah-tool-copy { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.gah-tool-copy strong {
  overflow: hidden;
  color: var(--gah-text);
  font-size: 13px;
  font-weight: 530;
  line-height: 1.25;
  letter-spacing: -.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gah-tool-copy small {
  overflow: hidden;
  color: var(--gah-muted);
  font-size: 10.5px;
  font-weight: 420;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gah-tool-arrow {
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  color: var(--gah-muted);
  transition: transform 340ms var(--gah-ease), color 280ms var(--gah-ease);
}

.gah-foot {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  color: var(--gah-muted);
  font-family: var(--gah-latin);
  font-size: 9px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: .13em;
  animation: gah-rise 700ms 260ms var(--gah-ease) backwards;
}
.gah-foot span:last-child {
  font-family: var(--gah-sans);
  letter-spacing: .045em;
  text-align: right;
}

@keyframes gah-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gah-preview-in {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gah-contour-in {
  from { opacity: 0; transform: scale(.93) rotate(-1.5deg); }
  to { opacity: .16; transform: scale(1) rotate(0); }
}
@keyframes gah-list-in {
  from { opacity: 0; transform: translateY(11px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (hover: hover) and (pointer: fine) {
  .gah-enter:hover {
    box-shadow: 0 24px 42px -27px color-mix(in srgb, var(--gah-text) 86%, transparent);
    transform: translateY(-2px);
  }
  .gah-enter:hover .gah-enter-arrow { transform: translate(2px, -1px) scale(1.04); }
  .gah-tool:hover .gah-tool-glyph { color: var(--gah-accent); transform: translateY(-1px); }
  .gah-tool:hover .gah-tool-arrow { color: var(--gah-accent); transform: translate(2px, -1px); }
}

@container gaea-launcher (max-width: 1120px) {
  .gah-shell { padding: 24px clamp(22px, 3.4vw, 44px) 20px; }
  .gah-stage {
    grid-template-columns: minmax(330px, .88fr) minmax(460px, 1.12fr);
    gap: 36px;
    padding: 30px 0 24px;
  }
  .gah-index { --gah-index-pad: 28px; }
  .gah-preview { margin-top: clamp(24px, 5vh, 48px); }
  .gah-preview h1 { font-size: clamp(90px, 9.4cqw, 132px); }
  .gah-preview-copy { font-size: 14px; line-height: 1.82; }
  .gah-row { min-height: 57px; grid-template-columns: 27px 28px minmax(0, 1fr) 42px 28px; gap: 11px; }
  .gah-tool { min-height: 42px; }
}

@container gaea-launcher (max-width: 900px) {
  .gah-shell { min-height: 100%; padding: 20px 22px; }
  .gah-stage {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    padding: 24px 0 8px;
  }
  .gah-hero { padding-top: 0; }
  .gah-topography { top: -8%; right: -12%; width: min(78vw, 570px); }
  .gah-preview { max-width: 38rem; margin-top: 34px; }
  .gah-preview h1 { font-size: clamp(88px, 16cqw, 132px); }
  .gah-hero-foot { margin-top: 34px; }
  .gah-index {
    --gah-index-pad: 0px;
    margin-top: 26px;
    padding: 24px 0 0;
    border-top: 1px solid var(--gah-line);
    border-left: 0;
    display: block;
  }
  .gah-row::before { left: -10px; top: 13px; bottom: 13px; }
  .gah-row { min-height: 62px; }
  .gah-utilities { margin-top: 24px; }
  .gah-foot { margin-top: 24px; }
}

@container gaea-launcher (max-width: 620px) {
  .gah-shell { padding: 16px 16px 18px; }
  .gah-head { min-height: 34px; gap: 14px; padding-bottom: 14px; }
  .gah-brand { gap: 10px; }
  .gah-brand img { width: 29px; height: 29px; }
  .gah-brand strong { font-size: 12px; }
  .gah-brand span { font-size: 8px; }
  .gah-head-rule,
  .gah-head-status > span:last-child { display: none; }
  .gah-head-status { gap: 0; font-size: 10.5px; }
  .gah-stage { padding-top: 22px; }
  .gah-topography { top: 1%; right: -38%; width: 118vw; opacity: .12; }
  .gah-kicker { gap: 9px; font-size: 10.5px; }
  .gah-kicker-state { gap: 7px; }
  .gah-kicker-state::before { width: 18px; }
  .gah-preview { margin-top: 30px; }
  .gah-preview-glyph { width: 38px; height: 38px; margin-bottom: 16px; }
  .gah-preview-glyph svg { width: 30px; height: 30px; }
  .gah-preview h1 { font-size: clamp(76px, 23cqw, 108px); }
  .gah-preview-title { margin-top: 18px; font-size: 25px; }
  .gah-preview-copy { max-width: 26em; margin-top: 12px; font-size: 14px; line-height: 1.8; }
  .gah-enter { min-height: 44px; margin-top: 26px; padding-left: 18px; gap: 15px; font-size: 12px; }
  .gah-enter-arrow { width: 34px; height: 34px; }
  .gah-hero-foot { margin-top: 30px; padding-top: 12px; font-size: 8.5px; }
  .gah-hero-foot span:last-child { display: none; }
  .gah-index { margin-top: 22px; padding-top: 22px; }
  .gah-index-head { padding-bottom: 10px; }
  .gah-row {
    min-height: 60px;
    grid-template-columns: 24px 26px minmax(0, 1fr) auto 28px;
    gap: 8px;
  }
  .gah-row-glyph { width: 26px; height: 26px; }
  .gah-row-copy strong { font-size: 18px; }
  .gah-row-copy small { font-size: 11px; }
  .gah-tool-grid { column-gap: 20px; }
  .gah-tool { min-height: 44px; grid-template-columns: 22px minmax(0, 1fr); gap: 7px; }
  .gah-tool-glyph { width: 22px; height: 22px; }
  .gah-tool-copy small,
  .gah-tool-arrow { display: none; }
  .gah-tool-copy strong { font-size: 12.5px; }
  .gah-foot { margin-top: 22px; flex-direction: column; align-items: flex-start; gap: 5px; font-size: 8.5px; }
  .gah-foot span:last-child { text-align: left; }
}

@media (max-height: 760px) and (min-width: 1000px) {
  .gah-shell { padding-top: 20px; padding-bottom: 18px; }
  .gah-head { padding-bottom: 14px; }
  .gah-stage { padding-top: 26px; padding-bottom: 22px; }
  .gah-preview { margin-top: 28px; }
  .gah-preview-glyph { margin-bottom: 15px; }
  .gah-preview-title { margin-top: 17px; }
  .gah-preview-copy { margin-top: 10px; line-height: 1.72; }
  .gah-enter { margin-top: 22px; }
  .gah-hero-foot { padding-top: 10px; }
  .gah-row { min-height: 57px; }
  .gah-utilities { margin-top: 18px; }
  .gah-tool { min-height: 42px; }
}

/* 手机模式（2026-12-19，与 phone.tsx 同线启动，桌面端不命中）：首页从展示页改成
   启动器——「继续」卡与板块网格首屏可见，大字 hero / 地形线 / 页脚收起。
   html[data-gaea-phone] 前缀压过上面的容器档与基础规则。 */
@media (max-width: 767px) {
  html[data-gaea-phone] .gah-root::before,
  html[data-gaea-phone] .gah-root::after { display: none; }
  html[data-gaea-phone] .gah-shell { padding: 10px 14px 18px; }
  html[data-gaea-phone] .gah-head { min-height: 0; gap: 10px; padding-bottom: 10px; }
  html[data-gaea-phone] .gah-brand img { width: 26px; height: 26px; }
  html[data-gaea-phone] .gah-stage { display: block; padding: 14px 0 0; }

  /* hero →「继续」卡：图标 | 板块名 + 一句话 | 进入 */
  html[data-gaea-phone] .gah-hero {
    overflow: hidden;
    padding: 12px 14px 14px;
    border: 1px solid var(--gah-line);
    border-radius: 16px;
    background: color-mix(in srgb, var(--gah-layer) 72%, transparent);
    box-shadow: inset 0 1px 0 var(--gah-line-soft);
  }
  html[data-gaea-phone] .gah-topography { top: -30%; right: -24%; width: 88%; opacity: .1; }
  html[data-gaea-phone] .gah-hero-meta,
  html[data-gaea-phone] .gah-preview { animation: none; }
  html[data-gaea-phone] .gah-hero-number { display: none; }
  html[data-gaea-phone] .gah-preview {
    max-width: none;
    margin-top: 10px;
    display: grid;
    grid-template-columns: 46px minmax(0, 1fr) auto;
    grid-template-areas: "glyph title btn" "glyph sub btn";
    align-items: center;
    column-gap: 12px;
    row-gap: 2px;
  }
  html[data-gaea-phone] .gah-preview-glyph {
    grid-area: glyph;
    width: 46px;
    height: 46px;
    margin: 0;
    border-radius: 14px;
    background: color-mix(in srgb, var(--gah-accent) 13%, transparent);
  }
  html[data-gaea-phone] .gah-preview h1 {
    grid-area: title;
    margin: 0;
    font-family: var(--gah-sans);
    font-size: 22px;
    font-weight: 650;
    line-height: 1.15;
    letter-spacing: 0;
  }
  html[data-gaea-phone] .gah-preview h1 span { display: none; }
  html[data-gaea-phone] .gah-preview-title {
    grid-area: sub;
    margin: 0;
    color: var(--gah-copy);
    font-size: 12px;
    font-weight: 450;
    line-height: 1.4;
    letter-spacing: 0;
  }
  html[data-gaea-phone] .gah-preview-copy,
  html[data-gaea-phone] .gah-hero-foot { display: none; }
  html[data-gaea-phone] .gah-enter { grid-area: btn; min-height: 40px; margin: 0; padding: 4px 4px 4px 14px; gap: 6px; font-size: 12px; }
  html[data-gaea-phone] .gah-enter-arrow { width: 32px; height: 32px; }

  /* 索引 → 板块网格（三列） */
  html[data-gaea-phone] .gah-index { display: block; margin-top: 18px; padding: 18px 0 0; border-top: 1px solid var(--gah-line); animation: none; }
  html[data-gaea-phone] .gah-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  html[data-gaea-phone] .gah-row {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 88px;
    padding: 10px 4px;
    border: 1px solid var(--gah-line-soft);
    border-radius: 14px;
    background: color-mix(in srgb, var(--gah-layer) 60%, transparent);
    text-align: center;
    animation: gah-list-in 320ms calc(var(--gah-index, 0) * 18ms) var(--gah-ease) backwards;
  }
  html[data-gaea-phone] .gah-row::before,
  html[data-gaea-phone] .gah-row::after,
  html[data-gaea-phone] .gah-row-number,
  html[data-gaea-phone] .gah-row-arrow,
  html[data-gaea-phone] .gah-row-current,
  html[data-gaea-phone] .gah-row-copy small { display: none; }
  html[data-gaea-phone] .gah-row-glyph {
    width: 44px;
    height: 44px;
    border-radius: 13px;
    background: color-mix(in srgb, var(--gah-text) 6%, transparent);
  }
  html[data-gaea-phone] .gah-row-copy { align-items: center; gap: 0; }
  html[data-gaea-phone] .gah-row-copy strong { font-size: 13px; font-weight: 600; letter-spacing: 0; }
  html[data-gaea-phone] .gah-row[data-previewed="true"] .gah-row-glyph,
  html[data-gaea-phone] .gah-row[data-previewed="true"] .gah-row-copy { transform: none; }
  html[data-gaea-phone] .gah-row[data-current="true"] { border-color: color-mix(in srgb, var(--gah-accent) 48%, transparent); }
  html[data-gaea-phone] .gah-row[data-current="true"] .gah-row-glyph {
    color: var(--gah-accent);
    background: color-mix(in srgb, var(--gah-accent) 15%, transparent);
    transform: none;
  }

  /* 工具与设置：两列紧凑行 */
  html[data-gaea-phone] .gah-utilities { margin-top: 18px; }
  html[data-gaea-phone] .gah-tool {
    min-height: 46px;
    animation: gah-list-in 320ms calc(200ms + var(--gah-index, 0) * 16ms) var(--gah-ease) backwards;
  }
  html[data-gaea-phone] .gah-tool-copy strong { font-size: 13px; }
  html[data-gaea-phone] .gah-foot { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .gah-root *,
  .gah-root *::before,
  .gah-root *::after {
    animation: none !important;
    transition: none !important;
    transform: none !important;
  }
}
`
