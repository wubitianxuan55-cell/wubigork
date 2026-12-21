export type ConversationBoardName = '聊天' | '编程' | '造价' | '方案' | '文学'

export interface ConversationPrompt {
  label: string
  prompt: string
  icon: string
}

const COPY: Record<ConversationBoardName, { hint: string; title: string }> = {
  聊天: { hint: '直接说目标，也可以从下面开始。', title: '从一个问题开始' },
  编程: { hint: '说清目标与限制，先读代码再动手。', title: '这一轮，想改什么？' },
  造价: { hint: '从项目资料、清单差异或定额查询开始。', title: '把这份成本算清楚' },
  方案: { hint: '先搭骨架，再逐章写完整。', title: '从招标要求开始' },
  文学: { hint: '接着设定、人物和上一章往下写。', title: '让故事继续' },
}

const MOBILE_CONVERSATION_CSS = `
.gmcv-heading {
  width: 100%;
  margin: 0;
  padding: 0 10px;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
  text-align: left;
  animation: gmcv-heading-in 260ms cubic-bezier(.22, 1, .36, 1) both;
}
.gmcv-heading * { box-sizing: border-box; }
.gmcv-eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  margin: 0 0 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10.5px;
  font-weight: 520;
  line-height: 1.45;
  letter-spacing: .02em;
}
.gmcv-eyebrow strong {
  flex: none;
  padding: 4px 9px;
  border-radius: 999px;
  color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 11%, transparent);
  font-weight: 680;
}
.gmcv-eyebrow i { flex: none; opacity: .42; font-style: normal; }
.gmcv-eyebrow span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gmcv-heading h1 {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: clamp(25px, 7.2vw, 31px);
  font-weight: 690;
  line-height: 1.2;
  letter-spacing: -.035em;
  text-wrap: balance;
}
.gmcv-actions {
  width: 100%;
  display: flex;
  justify-content: stretch;
  margin: 14px auto 0;
  padding: 0 10px 10px;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
}
.gmcv-actions * { box-sizing: border-box; }
.gmcv-rail {
  width: 100%;
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 4px 8px;
  scroll-snap-type: x proximity;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  animation: gmcv-actions-in 300ms 50ms cubic-bezier(.22, 1, .36, 1) both;
}
.gmcv-rail::-webkit-scrollbar { display: none; }
.gmcv-action {
  flex: 0 0 auto;
  min-width: 156px;
  min-height: 52px;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  padding: 0 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent),
    0 12px 26px -24px color-mix(in srgb, var(--dsw-alias-state-business-primary) 32%, transparent);
  font: inherit;
  font-size: 13px;
  font-weight: 590;
  white-space: nowrap;
  scroll-snap-align: start;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 150ms ease, transform 140ms cubic-bezier(.22, 1, .36, 1);
}
.gmcv-action svg { flex: none; color: var(--dsw-alias-state-business-primary); }
.gmcv-action:active { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 9%, var(--dsw-alias-bg-layer-1)); transform: scale(.98); }
.gmcv-action:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
@keyframes gmcv-heading-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@keyframes gmcv-actions-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  .gmcv-heading, .gmcv-rail { animation: none !important; }
  .gmcv-action { transition: none !important; }
}
`

function PromptIcon({ path }: { path: string }) {
  const [line, accent] = path.split('|')
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {line ? <path d={line} /> : null}
      {accent ? <path d={accent} fill="currentColor" stroke="none" /> : null}
    </svg>
  )
}

export function MobileConversationHeading({ board }: { board: ConversationBoardName }) {
  const copy = COPY[board]
  return (
    <section className="gmcv-heading" data-mobile-board-home="" data-board={board} aria-labelledby={`gmcv-${board}-title`}>
      <style>{MOBILE_CONVERSATION_CSS}</style>
      <p className="gmcv-eyebrow">
        <strong>{board}</strong>
        <i aria-hidden="true">/</i>
        <span>{copy.hint}</span>
      </p>
      <h1 id={`gmcv-${board}-title`}>{copy.title}</h1>
    </section>
  )
}

export function MobileConversationActions({
  board,
  prompts,
  onPick,
}: {
  board: ConversationBoardName
  prompts: ConversationPrompt[]
  onPick: (prompt: string) => void
}) {
  return (
    <section className="gmcv-actions" data-mobile-board-actions="" data-board={board} aria-label={`${board}快捷开始`}>
      <div className="gmcv-rail" role="group" aria-label={`${board}快捷开始`}>
        {prompts.map((item) => (
          <button type="button" className="gmcv-action" key={item.label} title={item.prompt} onClick={() => onPick(item.prompt)}>
            <PromptIcon path={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
