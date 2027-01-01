export interface MobileBoardCard {
  id: string
  label: string
  title: string
  copy: string
  icon: string
  group: 'core' | 'studio' | 'system'
}

interface MobileHomeProps {
  activeBoard: string
  boards: MobileBoardCard[]
  utilities: MobileBoardCard[]
  markUrl: string
  onOpen: (label: string) => void
}

const MOBILE_HOME_CSS = `
.gmh-root {
  --gmh-accent: var(--dsw-alias-state-business-primary);
  --gmh-ink: var(--dsw-alias-label-primary);
  --gmh-copy: var(--dsw-alias-label-secondary);
  /* secondary：tertiary 在浅色主题只有 3.7:1，功能性小字过不了 AA（2026-12-31 审计） */
  --gmh-muted: var(--dsw-alias-label-secondary);
  --gmh-line: var(--dsw-alias-border-l2);
  --gmh-line-soft: color-mix(in srgb, var(--gmh-line) 68%, transparent);
  --gmh-surface: var(--dsw-alias-bg-layer-1);
  --gmh-base: var(--dsw-alias-bg-base);
  height: 100%;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  color: var(--gmh-ink);
  background:
    radial-gradient(circle at 92% 4%, color-mix(in srgb, var(--gmh-accent) 8%, transparent), transparent 26%),
    var(--gmh-base);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
  -webkit-tap-highlight-color: transparent;
}
.gmh-root::-webkit-scrollbar { display: none; }
.gmh-root *, .gmh-root *::before, .gmh-root *::after { box-sizing: border-box; }
.gmh-root button { font: inherit; touch-action: manipulation; }
.gmh-root button:focus-visible { outline: 2px solid var(--gmh-accent); outline-offset: 2px; }
 .gmh-shell { min-height: 100%; display: flex; flex-direction: column; padding: 8px 14px 26px; }
  /* 顶栏：官方折叠钮（顶栏座 [data-shell-leading]，钮盒 top 3 / 高 44）孤在首页那条带里——
     把品牌与「本地就绪」提升成固定顶栏接到它右边，一行排齐（2027-01-01 用户令「不要让它
     孤零零的，相当于手机端的顶栏」）。left 54 = 让过钮盒（x 4–48）；行盒 top 3 / 高 44 与
     钮盒同轨，垂直居中对齐。抽屉滑出时被抽屉与遮罩盖住，点遮罩即回。 */
  .gmh-head { position: fixed; top: 3px; left: 54px; right: 14px; height: 44px; z-index: 5; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0; }
  .gmh-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
  .gmh-brand img { width: 28px; height: 28px; flex: none; object-fit: contain; }
  .gmh-brand-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .gmh-brand-copy strong { color: var(--gmh-ink); font-size: 13.5px; font-weight: 760; line-height: 1.1; letter-spacing: .18em; }
  .gmh-brand-copy span { color: var(--gmh-muted); font-size: 8.5px; font-weight: 560; line-height: 1.25; letter-spacing: .11em; }
.gmh-ready {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--gmh-accent) 16%, var(--gmh-line));
  border-radius: 999px;
  color: var(--gmh-copy);
  background: color-mix(in srgb, var(--gmh-surface) 76%, transparent);
  font-size: 10.5px;
  font-weight: 540;
  white-space: nowrap;
}
.gmh-ready i { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
 .gmh-main { display: flex; flex-direction: column; gap: 22px; padding-top: 54px; }
.gmh-continue {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 16px;
  border: 1px solid color-mix(in srgb, var(--gmh-accent) 19%, var(--gmh-line));
  border-radius: 24px;
  background:
    radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--gmh-accent) 13%, transparent), transparent 48%),
    color-mix(in srgb, var(--gmh-surface) 94%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gmh-ink) 5%, transparent),
    0 20px 48px -38px color-mix(in srgb, var(--gmh-accent) 50%, transparent);
}
.gmh-continue::after {
  content: "";
  position: absolute;
  z-index: -1;
  top: -76px;
  right: -44px;
  width: 176px;
  height: 176px;
  border: 1px solid color-mix(in srgb, var(--gmh-accent) 11%, transparent);
  border-radius: 50%;
  box-shadow:
    0 0 0 24px color-mix(in srgb, var(--gmh-accent) 3%, transparent),
    0 0 0 48px color-mix(in srgb, var(--gmh-accent) 2%, transparent);
  pointer-events: none;
}
.gmh-continue-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.gmh-continue-label { display: inline-flex; align-items: center; gap: 7px; color: var(--gmh-copy); font-size: 10.5px; line-height: 1.3; }
.gmh-continue-label strong { padding: 4px 9px; border-radius: 999px; color: var(--gmh-accent); background: color-mix(in srgb, var(--gmh-accent) 11%, transparent); font-weight: 680; }
.gmh-continue-state { color: var(--gmh-muted); font-size: 10px; letter-spacing: .05em; }
.gmh-continue-main { display: grid; grid-template-columns: 52px minmax(0, 1fr); align-items: center; gap: 3px 12px; margin-top: 14px; }
.gmh-continue-icon {
  grid-row: 1 / 3;
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--gmh-accent) 14%, transparent);
  border-radius: 17px;
  color: var(--gmh-accent);
  background: color-mix(in srgb, var(--gmh-accent) 11%, var(--gmh-surface));
}
.gmh-continue-title { margin: 0; font-size: 27px; font-weight: 690; line-height: 1.08; letter-spacing: -.025em; }
.gmh-continue-tagline { margin: 0; color: var(--gmh-ink); font-size: 13.5px; font-weight: 610; line-height: 1.4; }
.gmh-continue-copy {
  display: -webkit-box;
  margin: 11px 0 4px;
  overflow: hidden;
  color: var(--gmh-copy);
  font-size: 12.5px;
  line-height: 1.65;
  text-wrap: pretty;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gmh-enter {
  width: 100%;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0 0;
  padding: 6px 6px 6px 16px;
  border: 0;
  border-radius: 16px;
  color: var(--gmh-surface);
  background: var(--gmh-ink);
  box-shadow: 0 14px 28px -24px color-mix(in srgb, var(--gmh-ink) 55%, transparent);
  font-size: 13.5px;
  font-weight: 650;
  cursor: pointer;
  transition: transform 140ms cubic-bezier(.22, 1, .36, 1);
}
.gmh-enter:active { transform: scale(.985); }
.gmh-enter-arrow { width: 36px; height: 36px; flex: none; display: grid; place-items: center; border-radius: 12px; background: color-mix(in srgb, var(--gmh-surface) 13%, transparent); }
.gmh-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 10px; padding: 0 2px; }
.gmh-section-head h2 { margin: 0; color: var(--gmh-ink); font-size: 14px; font-weight: 680; line-height: 1.3; letter-spacing: .005em; }
.gmh-section-head span { color: var(--gmh-muted); font-size: 9.5px; line-height: 1.3; letter-spacing: .11em; font-variant-numeric: tabular-nums; }
.gmh-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.gmh-card {
  position: relative;
  min-width: 0;
  min-height: 84px;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--gmh-line-soft);
  border-radius: 20px;
  color: inherit;
  text-align: left;
  background: color-mix(in srgb, var(--gmh-surface) 82%, transparent);
  box-shadow:
    inset 0 1px 0 var(--gmh-line-soft),
    0 12px 30px -28px color-mix(in srgb, var(--gmh-ink) 35%, transparent);
  cursor: pointer;
  transition: transform 140ms cubic-bezier(.22, 1, .36, 1), border-color 160ms ease, background-color 160ms ease;
}
.gmh-card:active { transform: scale(.985); }
.gmh-card[data-current="true"] {
  border-color: color-mix(in srgb, var(--gmh-accent) 34%, var(--gmh-line));
  background:
    linear-gradient(145deg, color-mix(in srgb, var(--gmh-accent) 8%, transparent), transparent 62%),
    color-mix(in srgb, var(--gmh-surface) 88%, transparent);
}
.gmh-card-icon {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--gmh-ink) 5%, transparent);
  border-radius: 14px;
  color: var(--gmh-copy);
  background: color-mix(in srgb, var(--gmh-ink) 5%, transparent);
}
.gmh-card[data-current="true"] .gmh-card-icon { color: var(--gmh-accent); border-color: color-mix(in srgb, var(--gmh-accent) 18%, transparent); background: color-mix(in srgb, var(--gmh-accent) 12%, var(--gmh-surface)); }
.gmh-card-copy { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.gmh-card-copy strong, .gmh-card-copy small { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gmh-card-copy strong { color: var(--gmh-ink); font-size: 15px; font-weight: 660; line-height: 1.25; }
.gmh-card-copy small { color: var(--gmh-muted); font-size: 10.5px; line-height: 1.4; }
.gmh-last { position: absolute; top: 8px; right: 8px; display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 999px; color: var(--gmh-accent); background: color-mix(in srgb, var(--gmh-accent) 11%, transparent); font-size: 9px; font-weight: 650; }
.gmh-last i { width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
.gmh-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gmh-tool {
  min-width: 0;
  min-height: 56px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 10px;
  border: 1px solid var(--gmh-line-soft);
  border-radius: 16px;
  color: var(--gmh-ink);
  text-align: left;
  background: color-mix(in srgb, var(--gmh-surface) 68%, transparent);
  cursor: pointer;
  transition: transform 140ms cubic-bezier(.22, 1, .36, 1), background-color 160ms ease;
}
.gmh-tool:active { transform: scale(.985); background: color-mix(in srgb, var(--gmh-ink) 6%, var(--gmh-surface)); }
.gmh-tool-icon { width: 36px; height: 36px; flex: none; display: grid; place-items: center; border-radius: 12px; color: var(--gmh-copy); background: color-mix(in srgb, var(--gmh-ink) 5%, transparent); }
.gmh-tool strong { min-width: 0; overflow: hidden; font-size: 13.5px; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.gmh-tool svg:last-child { flex: none; margin-left: auto; color: var(--gmh-muted); opacity: .55; }
@media (min-width: 480px) {
  .gmh-shell { width: min(100%, 520px); margin: 0 auto; }
}
@media (prefers-reduced-motion: reduce) {
  .gmh-enter, .gmh-card, .gmh-tool { transition: none !important; }
}
`

function BoardIcon({ path, size = 20 }: { path: string; size?: number }) {
  const [line, accent] = path.split('|')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {line ? <path d={line} /> : null}
      {accent ? <path d={accent} fill="currentColor" stroke="none" /> : null}
    </svg>
  )
}

const ARROW = 'M5 12h14|M13 6l6 6-6 6'

export function MobileHome({ activeBoard, boards, utilities, markUrl, onOpen }: MobileHomeProps) {
  const current = boards.find((board) => board.label === activeBoard) ?? boards[0]
  if (!current) return null
  const isCurrent = current.label === activeBoard
  return (
    <div className="gmh-root" data-mobile-home="">
      <style>{MOBILE_HOME_CSS}</style>
      <div className="gmh-shell">
        <header className="gmh-head">
          <div className="gmh-brand">
            <img src={markUrl} alt="" width="28" height="28" />
            <div className="gmh-brand-copy"><strong>GAEA</strong><span>LOCAL WORKSPACE</span></div>
          </div>
          <span className="gmh-ready"><i aria-hidden="true" />本地就绪</span>
        </header>

        <main className="gmh-main">
          <section className="gmh-continue" aria-labelledby="gmh-continue-title">
            <div className="gmh-continue-top">
              <div className="gmh-continue-label">
                <strong>{isCurrent ? '上次停留' : '继续使用'}</strong>
                <span>{current.label}</span>
              </div>
              <span className="gmh-continue-state">{boards.length.toString().padStart(2, '0')} 个工作场</span>
            </div>
            <div className="gmh-continue-main">
              <span className="gmh-continue-icon"><BoardIcon path={current.icon} size={30} /></span>
              <h1 className="gmh-continue-title" id="gmh-continue-title">{current.label}</h1>
              <p className="gmh-continue-tagline">{current.title}</p>
            </div>
            <p className="gmh-continue-copy">{current.copy}</p>
            <button type="button" className="gmh-enter" onClick={() => onOpen(current.label)}>
              <span>{isCurrent ? `继续${current.label}` : `进入${current.label}`}</span>
              <span className="gmh-enter-arrow"><BoardIcon path={ARROW} size={16} /></span>
            </button>
          </section>

          <section aria-labelledby="gmh-work-title">
            <header className="gmh-section-head">
              <h2 id="gmh-work-title">工作场</h2>
              <span>{boards.length.toString().padStart(2, '0')} SPACES</span>
            </header>
            <div className="gmh-grid">
              {boards.map((board) => {
                const active = board.label === activeBoard
                return (
                  <button
                    type="button"
                    key={board.id}
                    className="gmh-card"
                    data-board={board.id}
                    data-current={active ? 'true' : 'false'}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onOpen(board.label)}
                  >
                    <span className="gmh-card-icon"><BoardIcon path={board.icon} size={20} /></span>
                    <span className="gmh-card-copy"><strong>{board.label}</strong><small>{board.title}</small></span>
                    {active ? <span className="gmh-last"><i aria-hidden="true" />上次</span> : null}
                  </button>
                )
              })}
            </div>
          </section>

          <section aria-labelledby="gmh-tools-title">
            <header className="gmh-section-head">
              <h2 id="gmh-tools-title">工具与设置</h2>
              <span>{utilities.length.toString().padStart(2, '0')} ITEMS</span>
            </header>
            <div className="gmh-tools">
              {utilities.map((board) => (
                <button type="button" key={board.id} className="gmh-tool" data-board={board.id} onClick={() => onOpen(board.label)}>
                  <span className="gmh-tool-icon"><BoardIcon path={board.icon} size={18} /></span>
                  <strong>{board.label}</strong>
                  <BoardIcon path={ARROW} size={13} />
                </button>
              ))}
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
