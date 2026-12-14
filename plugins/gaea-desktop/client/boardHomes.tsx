import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MARK_DATA_URL } from './mark.ts'

type BoardName = '聊天' | '编程' | '造价' | '方案' | '文学'

interface ConversationBoard {
  prompts: Array<{
    label: string
    prompt: string
    icon: string
  }>
}

interface LauncherBoard {
  id: string
  label: string
  code: string
  title: string
  copy: string
  accent: string
  icon: string
}

const CURRENT_BOARD_KEY = 'gaea.board-current.v2'

const CONVERSATION_BOARDS: Record<BoardName, ConversationBoard> = {
  聊天: {
    prompts: [
      {
        label: '梳理今天的任务',
        prompt: '帮我梳理今天的任务优先级。先听我讲背景，再把任务分成今天必须完成、可以顺延和需要我决策三类。',
        icon: 'M6 2.75h8l4 4V21.25H6z M14 2.75v4h4 M9 11h6 M9 15h6',
      },
      {
        label: '整理会议纪要',
        prompt: '帮我整理一份会议纪要。请提取结论、待办、负责人和时间节点，信息不足的地方明确标出来。',
        icon: 'M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15 M9 3h6v3H9z M8.5 11h7 M8.5 15h7',
      },
      {
        label: '测算项目成本',
        prompt: '帮我测算项目成本。先盘点已有资料和价格口径，再列出缺项、假设和可直接核验的计算依据。',
        icon: 'M4 5.5h16v13H4z M4 10h16 M9 10v8.5 M15 10v8.5',
      },
    ],
  },
  编程: {
    prompts: [
      {
        label: '读懂当前仓库',
        prompt: '先读懂当前仓库。说明技术栈、主要调用链、测试方式和最值得优先处理的问题，先给证据再改代码。',
        icon: 'M8 7 3.5 12 8 17 M16 7l4.5 5-4.5 5 M13.5 5.5l-3 13',
      },
      {
        label: '实现一个功能',
        prompt: '按现有架构实现一个功能。先确认边界和入口，再做最小可审查修改，并补齐最靠近风险的回归测试。',
        icon: 'M12 3.5v17 M3.5 12h17 M6 6l12 12 M18 6 6 18',
      },
      {
        label: '排查一个报错',
        prompt: '定位这个报错的根因。先收集日志和调用链证据，说明复现条件，再给出最小修复和验证结果。',
        icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z M12 8v5 M12 16.5h.01',
      },
    ],
  },
  造价: {
    prompts: [
      {
        label: '测算项目成本',
        prompt: '帮我测算项目成本。先盘点案卷、图纸、清单和价格口径，再给出可用于测算的资料清单与缺项。',
        icon: 'M4 5.5h16v13H4z M4 10h16 M9 10v8.5 M15 10v8.5',
      },
      {
        label: '核对清单差异',
        prompt: '核对这份清单的差异。逐项检查项目编码、名称、单位、工程量和特征描述，列出需要确认的异常。',
        icon: 'M5 4.5h14v15H5z M8 8h8 M8 12h8 M8 16h5',
      },
      {
        label: '查询企业定额',
        prompt: '按当前项目条件查询企业定额。说明匹配依据、套用边界、工料机组成和可能需要换算的部分。',
        icon: 'M5 4.5h14v15H5z M8 4.5v15 M12 8.5h4 M12 12h4 M12 15.5h4',
      },
    ],
  },
  方案: {
    prompts: [
      {
        label: '读取招标资料',
        prompt: '读取这份招标资料。先提取项目要求、评分点、格式约束和可用历史素材，不清楚的地方单独列出。',
        icon: 'M6.5 3.5h7l4 4v13h-11v-17Z M13.5 3.5v4h4 M9 12h5 M9 16h5',
      },
      {
        label: '搭建章节骨架',
        prompt: '先帮我搭建技术标章节骨架。结合招标要求和历史方案，给出层级、每章目标和需要的素材。',
        icon: 'M5 5h14 M5 12h14 M5 19h14 M3.5 5h.01 M3.5 12h.01 M3.5 19h.01',
      },
      {
        label: '检查成稿质量',
        prompt: '检查这份方案成稿。重点核对评分点覆盖、章节完整性、图表引用、前后矛盾和格式风险。',
        icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z M8 12l2.5 2.5L16.5 8.5',
      },
    ],
  },
  文学: {
    prompts: [
      {
        label: '继续写下一章',
        prompt: '先读本书设定与最近章节，再帮我续写下一章。保持既有文风、人物动机和章节节奏。',
        icon: 'M4 5.5c2.7-.8 5.3-.2 8 1.5v12c-2.7-1.7-5.3-2.3-8-1.5v-12Z M20 5.5c-2.7-.8-5.3-.2-8 1.5v12c2.7-1.7 5.3-2.3 8-1.5v-12Z',
      },
      {
        label: '检查人物动机',
        prompt: '检查这一章的人物动机与前后矛盾。指出证据位置，并说明哪些地方需要补动机或调整行为。',
        icon: 'M12 20.5c4.1-2.2 7-5.7 7-9.8A5.2 5.2 0 0 0 12 7a5.2 5.2 0 0 0-7 3.7c0 4.1 2.9 7.6 7 9.8Z',
      },
      {
        label: '设计情节分支',
        prompt: '从当前冲突出发，给我三条可走的情节分支。分别说明代价、人物变化和后续风险。',
        icon: 'M6 4v16 M18 4v16 M6 8h12 M6 16h12',
      },
    ],
  },
}

const LAUNCHER_BOARDS: LauncherBoard[] = [
  {
    id: 'chat',
    label: '聊天',
    code: 'CHAT / 01',
    title: '把问题想透',
    copy: '研究、写作、文件与日常决策，从一个清晰的对话开始。',
    accent: 'var(--dsw-alias-state-business-primary)',
    icon: 'M5 5.5h14v9H10l-5 4V5.5Z M8.5 10h.01 M12 10h.01 M15.5 10h.01',
  },
  {
    id: 'code',
    label: '编程',
    code: 'CODE / 02',
    title: '让改动可验证',
    copy: '沿真实仓库和调用链工作，交付能构建、能测试的实现。',
    accent: 'color-mix(in srgb,var(--dsw-alias-state-business-primary) 64%,var(--dsw-alias-state-warn-primary))',
    icon: 'M8 7 3.5 12 8 17 M16 7l4.5 5-4.5 5 M13.5 5.5l-3 13',
  },
  {
    id: 'cost',
    label: '造价',
    code: 'COST / 03',
    title: '把成本算准',
    copy: '读案卷、借定额、核工料机，把测算证据留在本地。',
    accent: 'color-mix(in srgb,var(--dsw-alias-state-warn-label) 72%,var(--dsw-alias-label-primary))',
    icon: 'M7 3.5h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z M8 6.5h8v3H8Z M8 12h.01 M12 12h.01 M16 12h.01 M8 16h.01 M12 16h.01',
  },
  {
    id: 'proposal',
    label: '方案',
    code: 'PROPOSAL / 04',
    title: '把技术标写完整',
    copy: '复用历史骨架，分章写作，最终通过长文档与图件检查。',
    accent: 'color-mix(in srgb,var(--dsw-alias-state-business-primary) 58%,var(--dsw-alias-label-primary))',
    icon: 'M6.5 3.5h7l4 4v13h-11v-17Z M13.5 3.5v4h4 M9 12l1.5 1.5L13 11 M9 16h5',
  },
  {
    id: 'write',
    label: '文学',
    code: 'WRITE / 05',
    title: '把故事写下去',
    copy: '围绕世界、角色和时间线持续创作，回读时守住连续性。',
    accent: 'color-mix(in srgb,var(--dsw-alias-state-error-primary) 48%,var(--dsw-alias-label-primary))',
    icon: 'M4 5.5c2.7-.8 5.3-.2 8 1.5v12c-2.7-1.7-5.3-2.3-8-1.5v-12Z M20 5.5c-2.7-.8-5.3-.2-8 1.5v12c2.7-1.7 5.3-2.3 8-1.5v-12Z M16.5 8.5h1.2 M16.5 11h1.2',
  },
  {
    id: 'dream',
    label: '绘梦',
    code: 'IMAGE / 06',
    title: '把想象变成画面',
    copy: '提示词、画幅、模型与参数同屏，让每次生成都能回溯复用。',
    accent: 'color-mix(in srgb,var(--dsw-alias-state-business-primary) 56%,var(--dsw-alias-state-success-primary))',
    icon: 'M4.5 6h12a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6Z M3.5 15l3.3-3.2 3.2 3 2.2-2.1L18 16 M7.5 9.2h.01 M19 3v4 M17 5h4',
  },
  {
    id: 'modelcenter',
    label: '模型中心',
    code: 'MODEL / 07',
    title: '让每条路由可信',
    copy: '管理板块默认模型、能力绑定和本地引擎连接状态。',
    accent: 'color-mix(in srgb,var(--dsw-alias-label-primary) 58%,var(--dsw-alias-state-business-primary))',
    icon: 'M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z M9 9h6v6H9Z M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5',
  },
]

const BOARD_ALIASES: Record<string, string> = {
  聊天: '聊天',
  编程: '编程',
  造价: '造价',
  方案: '方案',
  文学: '文学',
  绘梦: '绘梦',
  模型中心: '模型中心',
}

function readActiveBoard(): string {
  if (typeof window === 'undefined') return '聊天'
  try {
    const live = String((window as any).__GAEA_BOARD__ || '')
    if (BOARD_ALIASES[live]) return BOARD_ALIASES[live]
    const stored = localStorage.getItem(CURRENT_BOARD_KEY) || ''
    return BOARD_ALIASES[stored] || '聊天'
  } catch {
    return '聊天'
  }
}

function useActiveBoard(): string {
  const [board, setBoard] = useState(readActiveBoard)
  useEffect(() => {
    const sync = () => setBoard(readActiveBoard())
    window.addEventListener('gaea-board-changed', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('gaea-board-changed', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  return board
}

function BoardGlyph({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {path.split('|').map((d) => <path d={d} key={d} />)}
    </svg>
  )
}

function focusComposerWith(prompt: string): void {
  const seat = document.querySelector<HTMLElement>('[data-composer-seat]')
  if (!seat) return
  const field = seat.querySelector<HTMLElement>('textarea, input[type="text"], [contenteditable="true"]')
  if (!field) return

  if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
    const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
    setter?.call(field, prompt)
  } else if (field.isContentEditable) {
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(field)
    selection?.removeAllRanges()
    selection?.addRange(range)
    document.execCommand('insertText', false, prompt)
  }

  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
  field.focus()
  requestAnimationFrame(() => {
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
      field.setSelectionRange(prompt.length, prompt.length)
    }
  })
}

const V4_WELCOME_LINE = '欢迎回来，GAEA 已准备好陪你完成今天的工作'
const V4_WELCOME_TITLE = 'GAEA与你同行'

function WelcomeSparkle() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l1.45 4.05L17.5 9l-4.05 1.45L12 14.5l-1.45-4.05L6.5 9l4.05-1.45L12 3.5Z" />
      <path d="M18.5 14.5l.65 1.85 1.85.65-1.85.65-.65 1.85-.65-1.85-1.85-.65 1.85-.65.65-1.85Z" />
    </svg>
  )
}

function ConversationHeadingHome({ board }: { board: BoardName }) {
  return (
    <section
      className="gbh-root"
      data-gaea-board-home=""
      data-board={board}
      aria-labelledby={`gaea-home-${board}`}
    >
      <style>{CONVERSATION_HOME_CSS}</style>
      <div className="gbh-empty-heading">
        <p className="gbh-empty-welcome">
          <WelcomeSparkle />
          <span>{V4_WELCOME_LINE}</span>
        </p>
        <h1 id={`gaea-home-${board}`}>{V4_WELCOME_TITLE}</h1>
      </div>
    </section>
  )
}

function ConversationQuickActions({ board }: { board: BoardName }) {
  const meta = CONVERSATION_BOARDS[board]
  return (
    <section
      className="gbh-actions-root"
      data-gaea-board-actions=""
      data-board={board}
      aria-label={`${board}新会话`}
    >
      <style>{CONVERSATION_HOME_CSS}</style>
      <div className="gbh-quick-actions" role="group" aria-label={`${board}快捷开始`}>
        {meta.prompts.map((item) => (
          <button
            type="button"
            key={item.label}
            className="gbh-quick-action"
            title={item.prompt}
            onClick={() => focusComposerWith(item.prompt)}
          >
            <BoardGlyph path={item.icon} size={15} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function GaeaFrame(props: any) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null)
  const board = useActiveBoard()
  const conversationBoard: BoardName = (board in CONVERSATION_BOARDS ? board : '聊天') as BoardName

  useEffect(() => {
    const root = frameRef.current
    if (!root) return

    const sync = () => {
      const headline = root.querySelector<HTMLElement>('[data-gaea-v4-hero-headline]')
      const nextHost = headline?.parentElement instanceof HTMLElement ? headline.parentElement : null
      const nextActionsHost = headline?.closest<HTMLElement>('[class*="composerStack"]') ?? null
      document.querySelectorAll('[data-gaea-conversation-home-host]').forEach((node) => {
        if (node !== nextHost) node.removeAttribute('data-gaea-conversation-home-host')
      })
      document.querySelectorAll('[data-gaea-conversation-actions-host]').forEach((node) => {
        if (node !== nextActionsHost) node.removeAttribute('data-gaea-conversation-actions-host')
      })
      setHost((previous) => previous === nextHost ? previous : nextHost)
      setActionsHost((previous) => previous === nextActionsHost ? previous : nextActionsHost)
      if (nextHost) nextHost.setAttribute('data-gaea-conversation-home-host', '')
      if (nextActionsHost) nextActionsHost.setAttribute('data-gaea-conversation-actions-host', '')
    }

    const applyCopy = () => {
      for (const node of root.querySelectorAll('span')) {
        if (node.textContent?.trim() === '探索未至之境') node.textContent = 'GAEA与你同行'
        if (node.textContent?.trim() === '预览版') node.setAttribute('data-gaea-v4-preview', '')
      }
      const currentHeadline = root.querySelector<HTMLElement>('.pXSMma_headline')
      if (currentHeadline) currentHeadline.setAttribute('data-gaea-v4-hero-headline', '')
      sync()
    }

    const observer = new MutationObserver(applyCopy)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    applyCopy()

    return () => {
      observer.disconnect()
      document.querySelectorAll('[data-gaea-conversation-home-host]').forEach((node) => {
        node.removeAttribute('data-gaea-conversation-home-host')
      })
      document.querySelectorAll('[data-gaea-conversation-actions-host]').forEach((node) => {
        node.removeAttribute('data-gaea-conversation-actions-host')
      })
      root.querySelectorAll('[data-gaea-v4-preview]').forEach((node) => node.removeAttribute('data-gaea-v4-preview'))
      root.querySelectorAll('[data-gaea-v4-hero-headline]').forEach((node) => node.removeAttribute('data-gaea-v4-hero-headline'))
    }
  }, [])

  return (
    <div ref={frameRef} className="gaea-conversation-frame">
      <style>{CONVERSATION_HOST_CSS}</style>
      {props.children ?? null}
      {host ? createPortal(<ConversationHeadingHome board={conversationBoard} />, host) : null}
      {actionsHost ? createPortal(<ConversationQuickActions board={conversationBoard} />, actionsHost) : null}
    </div>
  )
}

export function GaeaHomePanel() {
  const activeBoard = useActiveBoard()
  const openBoard = (label: string) => {
    window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label } }))
  }

  return (
    <div className="gah-root">
      <style>{LAUNCHER_CSS}</style>
      <div className="gah-grid" aria-hidden="true" />
      <div className="gah-shell">
        <header className="gah-head">
          <div className="gah-brand">
            <img src={MARK_DATA_URL} alt="" width="28" height="28" />
            <div><strong>GAEA</strong><span>LOCAL WORKSPACE · V5</span></div>
          </div>
          <div className="gah-head-status">
            <span><i aria-hidden="true" />本地就绪</span>
            <span>当前 / {activeBoard}</span>
          </div>
        </header>

        <main>
          <section className="gah-hero" aria-labelledby="gaea-command-title">
            <div className="gah-hero-copy">
              <h1 id="gaea-command-title">选择板块</h1>
              <p className="gah-hero-lead">从最近工作继续，或开始一个新任务。</p>
            </div>
          </section>

          <section className="gah-boards" aria-label="选择工作板块">
            {LAUNCHER_BOARDS.map((board, index) => (
              <button
                type="button"
                key={board.id}
                className={`gah-board gah-board-${index + 1}`}
                style={{ '--gah-board-accent': board.accent } as any}
                onClick={() => openBoard(board.label)}
              >
                <span className="gah-board-code">{board.code}</span>
                <span className="gah-board-icon"><BoardGlyph path={board.icon} size={20} /></span>
                <strong>{board.title}</strong>
                <p>{board.copy}</p>
                <span className="gah-board-go">进入 <i aria-hidden="true">↗</i></span>
              </button>
            ))}
          </section>
        </main>

        <footer className="gah-foot">
          <span>GAEA / LOCAL FIRST</span>
          <span>选择一个板块，进入它的新任务首页</span>
          <span>V5.0.3</span>
        </footer>
      </div>
    </div>
  )
}

const CONVERSATION_HOST_CSS = `
.gaea-conversation-frame { display: contents; }
[data-gaea-conversation-home-host] > :not([data-gaea-board-home]) { display: none !important; }
[data-gaea-v4-preview] { display: none !important; }
`

const CONVERSATION_HOME_CSS = `
.gbh-root {
  --gbh-accent: var(--dsw-alias-state-business-primary);
  --gbh-ink: var(--dsw-alias-label-primary);
  --gbh-copy: var(--dsw-alias-label-secondary);
  --gbh-muted: var(--dsw-alias-label-tertiary);
  --gbh-line: var(--dsw-alias-border-l2);
  --gbh-sheen: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  width: min(100%, 900px);
  margin: 0 auto 18px;
  padding: 0 14px 4px;
  display: block;
  box-sizing: border-box;
  color: var(--gbh-ink);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
}
.gbh-root *, .gbh-root *::before, .gbh-root *::after { box-sizing: border-box; }
.gbh-actions-root {
  width: min(100%, 900px);
  margin: 12px auto 0;
  padding: 0 14px 6px;
  display: flex;
  justify-content: center;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
}
.gbh-actions-root *,
.gbh-actions-root *::before,
.gbh-actions-root *::after { box-sizing: border-box; }
.gbh-empty-heading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 17px;
  max-width: 100%;
  text-align: center;
  pointer-events: none;
  animation: gbh-heading-rise 520ms cubic-bezier(.22, 1, .36, 1) both;
}
.gbh-empty-welcome {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 620px;
  min-height: 20px;
  margin: 0;
  color: var(--gbh-copy);
  font-family: var(--dsw-font-family, "PingFang SC", sans-serif);
  font-size: 12.5px;
  font-weight: 460;
  line-height: 1.55;
  letter-spacing: .035em;
  text-wrap: balance;
}
.gbh-empty-welcome > svg {
  flex: none;
  color: var(--gbh-accent);
}
.gbh-empty-heading h1 {
  margin: 0;
  padding-left: .1em;
  color: color-mix(in srgb, var(--gbh-ink) 94%, var(--gbh-accent));
  font-family: var(--dsw-font-family, "PingFang SC", sans-serif);
  font-size: clamp(46px, 5vw, 66px);
  font-weight: 500;
  line-height: 1.16;
  letter-spacing: .1em;
  text-wrap: balance;
}
.gbh-quick-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: max-content;
  max-width: 100%;
  animation: gbh-quick-rise 520ms 80ms cubic-bezier(.22, 1, .36, 1) both;
}
.gbh-quick-action {
  min-width: 174px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 0 24px;
  border: 1px solid color-mix(in srgb, var(--gbh-accent) 12%, var(--dsw-alias-border-l4));
  border-radius: 8px;
  color: var(--gbh-copy);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 70%, transparent);
  box-shadow:
    inset 0 1px 0 var(--gbh-sheen),
    0 7px 20px color-mix(in srgb, var(--gbh-accent) 5%, transparent);
  font-family: var(--dsw-font-family, "PingFang SC", sans-serif);
  font-size: 12.5px;
  font-weight: 520;
  white-space: nowrap;
  cursor: pointer;
  backdrop-filter: blur(12px) saturate(115%);
  -webkit-backdrop-filter: blur(12px) saturate(115%);
  transition:
    color 180ms cubic-bezier(.22, 1, .36, 1),
    background-color 180ms cubic-bezier(.22, 1, .36, 1),
    border-color 180ms cubic-bezier(.22, 1, .36, 1),
    box-shadow 180ms cubic-bezier(.22, 1, .36, 1),
    transform 180ms cubic-bezier(.22, 1, .36, 1);
}
.gbh-quick-action > svg {
  flex: none;
  color: var(--gbh-muted);
  transition: color 180ms cubic-bezier(.22, 1, .36, 1);
}
.gbh-quick-action:hover {
  color: var(--gbh-ink);
  border-color: color-mix(in srgb, var(--gbh-accent) 42%, var(--dsw-alias-border-l4));
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent);
  box-shadow:
    inset 0 1px 0 var(--gbh-sheen),
    0 10px 24px color-mix(in srgb, var(--gbh-accent) 8%, transparent);
  transform: translateY(-1px);
}
.gbh-quick-action:hover > svg { color: var(--gbh-accent); }
.gbh-quick-action:active { transform: translateY(0) scale(.985); }
.gbh-quick-action:focus-visible {
  outline: 2px solid var(--gbh-accent);
  outline-offset: 2px;
}
@keyframes gbh-heading-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gbh-quick-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (max-width: 820px) {
  .gbh-root { margin-bottom: 0; padding-inline: 8px; }
  .gbh-actions-root { margin-top: 10px; padding-inline: 8px; }
  .gbh-empty-heading h1 { font-size: clamp(34px, 8vw, 48px); }
  .gbh-quick-actions { width: min(100%, 560px); }
  .gbh-quick-action { min-height: 42px; padding-inline: 16px; }
}
@media (max-width: 520px) {
  .gbh-empty-heading { gap: 13px; }
  .gbh-empty-welcome { font-size: 11.5px; letter-spacing: .02em; }
  .gbh-empty-heading h1 { font-size: clamp(30px, 10vw, 38px); letter-spacing: .06em; }
  .gbh-quick-action { width: 100%; min-width: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .gbh-empty-heading,
  .gbh-quick-actions,
  .gbh-quick-action { animation: none !important; transition: none !important; transform: none !important; }
}
`

const LAUNCHER_CSS = `
.gah-root {
  --gah-text: var(--dsw-alias-label-primary);
  --gah-copy: var(--dsw-alias-label-secondary);
  --gah-muted: var(--dsw-alias-label-tertiary);
  --gah-line: color-mix(in srgb, var(--gah-text) 9%, transparent);
  width: 100%;
  height: 100%;
  overflow: auto;
  box-sizing: border-box;
  background: var(--dsw-alias-bg-base);
  color: var(--gah-text);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", sans-serif);
  container-type: inline-size;
  container-name: gaea-launcher;
}
.gah-root *, .gah-root *::before, .gah-root *::after { box-sizing: border-box; }
.gah-grid, .gah-index, .gah-foot { display: none; }
.gah-shell {
  width: min(100%, 920px);
  min-height: 100%;
  margin: 0 auto;
  padding: 34px clamp(28px, 5vw, 58px) 36px;
  display: flex;
  flex-direction: column;
}
.gah-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: .5px solid var(--gah-line);
}
.gah-brand { display: flex; align-items: center; gap: 9px; }
.gah-brand img { width: 26px; height: 26px; }
.gah-brand div { display: grid; gap: 1px; }
.gah-brand strong { font-size: 13px; font-weight: 650; letter-spacing: -.02em; }
.gah-brand span { color: var(--gah-muted); font-size: 8px; letter-spacing: .04em; }
.gah-head-status { display: flex; align-items: center; gap: 14px; color: var(--gah-muted); font-size: 10px; }
.gah-head-status span:first-child { display: inline-flex; align-items: center; gap: 6px; }
.gah-head-status i { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
.gah-hero { padding: 38px 0 24px; }
.gah-hero h1 { margin: 0; color: var(--gah-text); font-size: 28px; font-weight: 650; line-height: 1.2; letter-spacing: -.035em; }
.gah-hero-lead { margin: 10px 0 0; color: var(--gah-copy); font-size: 12px; line-height: 1.65; }
.gah-hero-copy>p:first-child, .gah-hero-note { display: none; }
.gah-boards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.gah-board {
  position: relative;
  min-width: 0;
  min-height: 108px;
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  align-items: center;
  column-gap: 12px;
  row-gap: 3px;
  padding: 16px;
  border: .5px solid var(--gah-line);
  border-radius: 8px;
  background: transparent;
  color: var(--gah-text);
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, transform 150ms ease;
}
.gah-board:hover { background: color-mix(in srgb, var(--gah-text) 4%, transparent); border-color: color-mix(in srgb, var(--gah-text) 16%, transparent); }
.gah-board:active { transform: scale(.99); }
.gah-board:focus-visible { outline: 2px solid var(--gah-board-accent); outline-offset: 2px; }
.gah-board-code { display: none; }
.gah-board-icon {
  grid-row: 1 / 3;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  background: color-mix(in srgb, var(--gah-board-accent) 7%, transparent);
  color: var(--gah-board-accent);
}
.gah-board>strong { font-size: 13px; font-weight: 600; letter-spacing: -.015em; }
.gah-board>p { grid-column: 2 / 4; margin: 0; color: var(--gah-muted); font-size: 10px; line-height: 1.5; }
.gah-board-go { grid-column: 3; grid-row: 1; color: var(--gah-muted); font-size: 9px; white-space: nowrap; }
.gah-board-go i { font-style: normal; margin-left: 4px; }
.gah-board-7 { grid-column: 1 / -1; min-height: 84px; }
.gah-board-7 .gah-board-icon { grid-row: auto; }
.gah-board-7>p { grid-column: 2; }
.gah-board-7 .gah-board-go { grid-column: 3; }
.gah-hero { animation: gah-fade 180ms ease both; }
.gah-boards { animation: gah-fade 200ms 20ms ease both; }
@keyframes gah-fade { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
@container gaea-launcher (max-width: 620px) {
  .gah-shell { padding: 25px 18px; }
  .gah-head-status span:last-child { display: none; }
  .gah-hero { padding: 30px 0 20px; }
  .gah-boards { grid-template-columns: 1fr; }
  .gah-board-7 { grid-column: auto; min-height: 108px; }
}
@media (prefers-reduced-motion: reduce) {
  .gah-root *, .gah-root *::before, .gah-root *::after { animation: none !important; transition: none !important; }
}
`
