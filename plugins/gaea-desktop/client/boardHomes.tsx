import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  title: string
  copy: string
  icon: string
  group: 'core' | 'studio' | 'system'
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
    title: '把问题想透',
    copy: '研究、写作、文件与日常决策，从一个清晰的对话开始。',
    icon: 'M5 5.5h14v9H10l-5 4V5.5Z M8.5 10h.01 M12 10h.01 M15.5 10h.01',
    group: 'core',
  },
  {
    id: 'code',
    label: '编程',
    title: '让改动可验证',
    copy: '沿真实仓库和调用链工作，交付能构建、能测试的实现。',
    icon: 'M8 7 3.5 12 8 17 M16 7l4.5 5-4.5 5 M13.5 5.5l-3 13',
    group: 'core',
  },
  {
    id: 'cost',
    label: '造价',
    title: '把成本算准',
    copy: '读案卷、借定额、核工料机，把测算证据留在本地。',
    icon: 'M7 3.5h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z M8 6.5h8v3H8Z M8 12h.01 M12 12h.01 M16 12h.01 M8 16h.01 M12 16h.01',
    group: 'core',
  },
  {
    id: 'proposal',
    label: '方案',
    title: '把技术标写完整',
    copy: '复用历史骨架，分章写作，最终通过长文档与图件检查。',
    icon: 'M6.5 3.5h7l4 4v13h-11v-17Z M13.5 3.5v4h4 M9 12l1.5 1.5L13 11 M9 16h5',
    group: 'core',
  },
  {
    id: 'write',
    label: '文学',
    title: '把故事写下去',
    copy: '围绕世界、角色和时间线持续创作，回读时守住连续性。',
    icon: 'M4 5.5c2.7-.8 5.3-.2 8 1.5v12c-2.7-1.7-5.3-2.3-8-1.5v-12Z M20 5.5c-2.7-.8-5.3-.2-8 1.5v12c2.7-1.7 5.3-2.3 8-1.5v-12Z M16.5 8.5h1.2 M16.5 11h1.2',
    group: 'core',
  },
  {
    id: 'dream',
    label: '绘梦',
    title: '把想象变成画面',
    copy: '提示词、画幅、模型与参数同屏，让每次生成都能回溯复用。',
    icon: 'M4.5 6h12a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6Z M3.5 15l3.3-3.2 3.2 3 2.2-2.1L18 16 M7.5 9.2h.01 M19 3v4 M17 5h4',
    group: 'studio',
  },
  {
    id: 'modelcenter',
    label: '模型中心',
    title: '让每条路由可信',
    copy: '管理板块默认模型、能力绑定和本地引擎连接状态。',
    icon: 'M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z M9 9h6v6H9Z M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5',
    group: 'studio',
  },
  {
    id: 'toolbox',
    label: '工具箱',
    title: '把工具收在一处',
    copy: '统一管理技能、工具目录与 MCP 行，写回前完成校验。',
    icon: 'M14.2 4.4l5.4 5.4-9.9 9.9H4.3v-5.4l9.9-9.9Z M11.6 7l5.4 5.4',
    group: 'studio',
  },
  {
    id: 'memory',
    label: '记忆库',
    title: '让长期记忆可查',
    copy: '按全局、模式和工作空间查看并管理长期记忆。',
    icon: 'M6.6 4.4h10.8a2.2 2.2 0 0 1 2.2 2.2v10.8a2.2 2.2 0 0 1-2.2 2.2H6.6a2.2 2.2 0 0 1-2.2-2.2V6.6a2.2 2.2 0 0 1 2.2-2.2Z M8.4 8.9h7.2 M8.4 11.7h7.2 M8.4 14.5h3.6 M16.6 13.7a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6Z',
    group: 'system',
  },
  {
    id: 'plugins',
    label: '插件',
    title: '管理已装插件',
    copy: '查看、启停与配置 Gaea 插件。',
    icon: 'M9.2 3.4v3.2 M14.8 3.4v3.2 M7.1 6.6h9.8v3.6a4.9 4.9 0 0 1-9.8 0V6.6Z M12 15.1v5|M12 9.2l1.1 1.1L12 11.4l-1.1-1.1L12 9.2Z',
    group: 'system',
  },
  {
    id: 'market',
    label: '插件市场',
    title: '发现并安装插件',
    copy: '浏览官方市场，按需扩展工作台能力。',
    icon: 'M6.1 8.3h12.8l1 11.1H5.1l1-11.1Z M8.5 8.3V7a3.5 3.5 0 0 1 7 0v1.3|M18.3 1.8c.25 1.45.72 1.92 2.17 2.17-1.45.25-1.92.72-2.17 2.17-.25-1.45-.72-1.92-2.17-2.17 1.45-.25 1.92-.72 2.17-2.17Z',
    group: 'system',
  },
  {
    id: 'schedules',
    label: '自动化任务',
    title: '让任务按时执行',
    copy: '集中查看与管理定时任务和自动化流程。',
    icon: 'M19.2 8.1A8 8 0 1 0 20 12.4 M19.5 4.1v4.2h-4.2 M12 7.8v4.3l2.6 1.6|M12 10.85a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z',
    group: 'system',
  },
  {
    id: 'context',
    label: '上下文洞察',
    title: '看清上下文用量',
    copy: '查看会话上下文构成，及时发现容量压力。',
    icon: 'M10.3 3.8a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z M15.1 15.1l5 5 M7.2 11.4l2-2.2 1.7 1.4 2.6-3.2|M13.5 6.25a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z',
    group: 'system',
  },
]

const LAUNCHER_GROUP_ORDER: Record<LauncherBoard['group'], number> = {
  core: 0,
  studio: 1,
  system: 2,
}

const ARROW_GLYPH = 'M5 12h14|M13 6l6 6-6 6'

const BOARD_ALIASES: Record<string, string> = {
  聊天: '聊天',
  编程: '编程',
  造价: '造价',
  方案: '方案',
  文学: '文学',
  绘梦: '绘梦',
  模型中心: '模型中心',
  工具箱: '工具箱',
  记忆库: '记忆库',
  插件: '插件',
  插件市场: '插件市场',
  自动化任务: '自动化任务',
  上下文洞察: '上下文洞察',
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
  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-gaea-home-active', '')
    return () => root.removeAttribute('data-gaea-home-active')
  }, [])

  const activeBoard = useActiveBoard()
  const openBoard = (label: string) => {
    window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label } }))
  }
  const featuredBoard = LAUNCHER_BOARDS.find((board) => board.label === activeBoard) ?? LAUNCHER_BOARDS[0]
  const resumeCurrent = featuredBoard.label === activeBoard
  const otherBoards = LAUNCHER_BOARDS
    .filter((board) => board.id !== featuredBoard.id)
    .sort((a, b) => LAUNCHER_GROUP_ORDER[a.group] - LAUNCHER_GROUP_ORDER[b.group])

  return (
    <div className="gah-root">
      <style>{LAUNCHER_CSS}</style>
      <div className="gah-shell">
        <header className="gah-head">
          <div className="gah-brand">
            <img src={MARK_DATA_URL} alt="" width="28" height="28" />
            <div><strong>GAEA</strong><span>LOCAL WORKSPACE</span></div>
          </div>
          <div className="gah-head-status">
            <span className="gah-ready"><i aria-hidden="true" />本地就绪</span>
          </div>
        </header>

        <main className="gah-main">
          <section className="gah-intro" aria-labelledby="gaea-command-title">
            <p className="gah-intro-kicker"><span aria-hidden="true" />你的本地工作台</p>
            <h1 id="gaea-command-title">今天，先做哪件事？</h1>
            <p className="gah-intro-lead">从当前板块继续，或切换到另一张工作台。</p>
          </section>

          <div className="gah-atlas" aria-label="全部功能入口">
            <button
              type="button"
              className="gah-focus"
              data-board={featuredBoard.id}
              data-group={featuredBoard.group}
              onClick={() => openBoard(featuredBoard.label)}
            >
              <span className="gah-focus-core">
                <span className="gah-focus-copy">
                  <span className="gah-focus-kicker">
                    <BoardGlyph path={featuredBoard.icon} size={14} />
                    {resumeCurrent ? '继续上次的板块' : '常用起点'} / {featuredBoard.label}
                  </span>
                  <span className="gah-focus-title">{featuredBoard.title}</span>
                  <span className="gah-focus-desc">{featuredBoard.copy}</span>
                  <span className="gah-focus-cta">
                    {resumeCurrent ? '继续前往' : '进入'}{featuredBoard.label}
                    <span className="gah-arrow"><BoardGlyph path={ARROW_GLYPH} size={15} /></span>
                  </span>
                </span>
                <span className="gah-focus-visual" aria-hidden="true">
                  <span className="gah-focus-orbit" />
                  <span className="gah-focus-icon"><BoardGlyph path={featuredBoard.icon} size={54} /></span>
                  <span className="gah-focus-word">{featuredBoard.label}</span>
                </span>
              </span>
            </button>

            {otherBoards.map((board, index) => (
              <button
                type="button"
                key={board.id}
                className={`gah-board gah-board--${board.group}`}
                data-board={board.id}
                data-group={board.group}
                style={{ '--gah-index': index } as any}
                title={`${board.title}：${board.copy}`}
                onClick={() => openBoard(board.label)}
              >
                <span className="gah-board-core">
                  <span className="gah-board-head">
                    <span className="gah-board-icon"><BoardGlyph path={board.icon} size={18} /></span>
                    <strong className="gah-board-label">{board.label}</strong>
                    <span className="gah-board-arrow"><BoardGlyph path={ARROW_GLYPH} size={14} /></span>
                  </span>
                  <span className="gah-board-title">{board.title}</span>
                  <span className="gah-board-copy">{board.copy}</span>
                </span>
              </button>
            ))}
          </div>
        </main>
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
html[data-gaea-home-active] .dsh-bloom-trigger,
html[data-gaea-home-active] .dsh-bloom-menu,
html[data-gaea-home-active] .gbf-bloom-trigger,
html[data-gaea-home-active] .dshp-launch,
html[data-gaea-home-active] .dshp-dock { display: none !important; }
.gah-root {
  --gah-bg: var(--dsw-alias-bg-base);
  --gah-text: var(--dsw-alias-label-primary);
  --gah-copy: var(--dsw-alias-label-secondary);
  --gah-muted: var(--dsw-alias-label-tertiary);
  --gah-accent: var(--dsw-alias-state-business-primary);
  --gah-surface: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 95%, var(--gah-accent) 3%);
  --gah-surface-hover: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 89%, var(--gah-accent) 7%);
  --gah-line: color-mix(in srgb, var(--gah-text) 9%, transparent);
  --gah-line-strong: color-mix(in srgb, var(--gah-text) 17%, transparent);
  --gah-ease: cubic-bezier(.16, 1, .3, 1);
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  overflow: hidden;
  overflow: clip;
  box-sizing: border-box;
  background:
    radial-gradient(ellipse at 12% 4%, color-mix(in srgb, var(--gah-accent) 13%, transparent) 0, transparent 34rem),
    radial-gradient(ellipse at 92% 8%, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, var(--gah-accent) 8%) 0, transparent 28rem),
    linear-gradient(155deg, color-mix(in srgb, var(--gah-bg) 94%, var(--dsw-alias-bg-layer-2) 6%), var(--gah-bg) 56%);
  color: var(--gah-text);
  font-family: var(--dsw-font-family, "PingFang SC", "Microsoft YaHei UI", "Segoe UI", sans-serif);
  font-variant-numeric: tabular-nums;
  container-type: inline-size;
  container-name: gaea-launcher;
}
.gah-root::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: repeating-linear-gradient(118deg, color-mix(in srgb, var(--gah-text) 3.5%, transparent) 0 1px, transparent 1px 9px);
  opacity: .28;
  mask-image: linear-gradient(to bottom, black, transparent 88%);
}
.gah-root::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 96% -8%, transparent 0 170px, color-mix(in srgb, var(--gah-accent) 11%, transparent) 171px 172px, transparent 173px 252px, color-mix(in srgb, var(--gah-accent) 3%, transparent) 253px 254px, transparent 255px);
}
.gah-root *, .gah-root *::before, .gah-root *::after { box-sizing: border-box; }
.gah-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0 auto;
  padding: 18px clamp(18px, 2.4vw, 38px) 20px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.gah-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 0;
  padding-bottom: 10px;
  flex: none;
  border-bottom: 1px solid var(--gah-line);
}
.gah-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.gah-brand img { width: 30px; height: 30px; flex: none; object-fit: contain; filter: drop-shadow(0 5px 10px color-mix(in srgb, var(--gah-accent) 24%, transparent)); }
.gah-brand > div { display: grid; gap: 2px; }
.gah-brand strong { color: var(--gah-text); font-size: 14px; font-weight: 760; line-height: 1; letter-spacing: .1em; }
.gah-brand span { color: var(--gah-copy); font-size: 9px; font-weight: 600; line-height: 1.2; letter-spacing: .14em; }
.gah-head-status { display: flex; align-items: center; gap: 16px; color: var(--gah-copy); font-size: 11px; line-height: 1.2; white-space: nowrap; }
.gah-ready { display: inline-flex; align-items: center; gap: 7px; }
.gah-ready i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.gah-main { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.gah-intro { flex: none; padding: 13px 0 12px; max-width: 850px; }
.gah-intro-kicker { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 5px; color: var(--gah-copy); font-size: 11px; font-weight: 640; line-height: 1.35; letter-spacing: .08em; }
.gah-intro-kicker > span { width: 18px; height: 1px; flex: none; background: var(--gah-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--gah-accent) 10%, transparent); }
.gah-intro h1 { margin: 0; color: var(--gah-text); font-size: clamp(30px, 3vw, 39px); font-weight: 760; line-height: 1.05; letter-spacing: -.045em; text-wrap: balance; }
.gah-intro-lead { max-width: 34rem; margin: 5px 0 0; color: var(--gah-copy); font-size: 13px; font-weight: 460; line-height: 1.5; text-wrap: pretty; }
.gah-atlas { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(4, minmax(0, 1fr)); gap: 10px; }
.gah-focus {
  appearance: none;
  position: relative;
  grid-column: span 2;
  grid-row: span 2;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 5px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--gah-accent) 23%, var(--gah-line-strong));
  border-radius: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 62%, var(--gah-bg) 38%);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gah-text) 8%, transparent),
    0 28px 64px -46px color-mix(in srgb, var(--gah-accent) 72%, transparent);
  color: var(--gah-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 420ms var(--gah-ease), border-color 300ms var(--gah-ease), box-shadow 420ms var(--gah-ease);
}
.gah-focus-core {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: clamp(22px, 2.7vw, 34px);
  border-radius: 19px;
  background:
    radial-gradient(circle at 78% 24%, color-mix(in srgb, var(--gah-accent) 17%, transparent) 0, transparent 36%),
    linear-gradient(145deg, color-mix(in srgb, var(--gah-accent) 9%, var(--gah-surface)) 0%, var(--gah-surface) 58%);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gah-text) 12%, transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--gah-text) 4%, transparent);
}
.gah-focus-core::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    repeating-linear-gradient(90deg, transparent 0 33px, color-mix(in srgb, var(--gah-text) 3%, transparent) 33px 34px),
    repeating-linear-gradient(0deg, transparent 0 33px, color-mix(in srgb, var(--gah-text) 2.5%, transparent) 33px 34px);
  opacity: .7;
  mask-image: radial-gradient(circle at 76% 62%, black, transparent 76%);
}
.gah-focus-core::after {
  content: "";
  position: absolute;
  right: 16%;
  bottom: -44%;
  z-index: -1;
  width: 68%;
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--gah-accent) 14%, transparent);
  border-radius: 50%;
  box-shadow:
    0 0 0 28px color-mix(in srgb, var(--gah-accent) 3%, transparent),
    0 0 0 56px color-mix(in srgb, var(--gah-accent) 1.6%, transparent);
  pointer-events: none;
}
.gah-focus-copy { position: relative; z-index: 2; width: 100%; min-width: 0; min-height: 0; flex: 1; display: flex; flex-direction: column; align-items: flex-start; }
.gah-focus-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 13px;
  padding: 5px 10px 5px 8px;
  border: 1px solid color-mix(in srgb, var(--gah-accent) 16%, var(--gah-line));
  border-radius: 999px;
  background: color-mix(in srgb, var(--gah-accent) 8%, transparent);
  color: var(--gah-copy);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.3;
  letter-spacing: .02em;
}
.gah-focus-kicker > svg { flex: none; color: var(--gah-accent); }
.gah-focus-title { max-width: 12ch; font-size: clamp(31px, 3.2vw, 43px); font-weight: 760; line-height: 1.1; letter-spacing: -.045em; text-wrap: balance; }
.gah-focus-desc { max-width: 25ch; margin-top: 10px; color: var(--gah-copy); font-size: 13.5px; font-weight: 450; line-height: 1.65; text-wrap: pretty; }
.gah-focus-cta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  margin-top: auto;
  padding: 5px 5px 5px 16px;
  border-radius: 999px;
  background: var(--gah-accent);
  color: var(--dsw-alias-label-primary-inverted);
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  box-shadow: 0 12px 24px -16px color-mix(in srgb, var(--gah-accent) 78%, transparent);
  transition: transform 280ms var(--gah-ease), filter 280ms var(--gah-ease);
}
.gah-arrow { width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-label-primary-inverted) 16%, transparent); transition: transform 300ms var(--gah-ease); }
.gah-focus-visual { position: absolute; right: clamp(18px, 2.4vw, 30px); bottom: clamp(18px, 2.4vw, 30px); z-index: 1; width: clamp(126px, 12vw, 160px); height: clamp(126px, 12vw, 160px); min-height: 0; display: grid; place-items: center; pointer-events: none; }
.gah-focus-orbit { position: absolute; inset: 0; border: 1px solid color-mix(in srgb, var(--gah-accent) 23%, transparent); border-radius: 50%; box-shadow: 0 0 0 16px color-mix(in srgb, var(--gah-accent) 4%, transparent), 0 0 0 32px color-mix(in srgb, var(--gah-accent) 2%, transparent); }
.gah-focus-icon {
  position: relative;
  z-index: 1;
  width: clamp(86px, 8vw, 104px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--gah-accent) 34%, transparent);
  border-radius: 50%;
  background: linear-gradient(145deg, color-mix(in srgb, var(--gah-accent) 18%, var(--gah-surface)), color-mix(in srgb, var(--gah-accent) 7%, var(--gah-surface)));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gah-text) 15%, transparent),
    0 16px 34px -20px color-mix(in srgb, var(--gah-accent) 78%, transparent);
  color: var(--gah-accent);
  transform: rotate(-4deg);
  transition: transform 420ms var(--gah-ease), background 300ms var(--gah-ease);
}
.gah-focus-word {
  position: absolute;
  right: -16px;
  bottom: -22px;
  z-index: 0;
  color: color-mix(in srgb, var(--gah-accent) 12%, transparent);
  font-size: clamp(66px, 6.8vw, 98px);
  font-weight: 800;
  line-height: .86;
  letter-spacing: -.09em;
  user-select: none;
  white-space: nowrap;
}
.gah-focus:focus-visible, .gah-board:focus-visible { outline: 2px solid var(--gah-accent); outline-offset: 3px; }
.gah-board {
  appearance: none;
  position: relative;
  isolation: isolate;
  min-width: 0;
  min-height: 0;
  height: 100%;
  display: flex;
  margin: 0;
  padding: 4px;
  overflow: hidden;
  border: 1px solid var(--gah-line);
  border-radius: 18px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 48%, var(--gah-bg) 52%);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gah-text) 7%, transparent),
    0 12px 26px -24px color-mix(in srgb, var(--gah-accent) 54%, transparent);
  color: var(--gah-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
  animation: gah-card-in 560ms calc(90ms + var(--gah-index, 0) * 32ms) var(--gah-ease) both;
  transition: transform 380ms var(--gah-ease), border-color 280ms var(--gah-ease), box-shadow 380ms var(--gah-ease);
}
.gah-board-core {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) 24px;
  grid-template-rows: auto auto minmax(0, 1fr);
  align-items: center;
  column-gap: 9px;
  padding: 12px 12px 11px;
  border-radius: 13px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, var(--gah-accent) 3%), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 89%, var(--gah-accent) 3%));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gah-text) 12%, transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--gah-text) 4%, transparent);
  transition: background 360ms var(--gah-ease), box-shadow 360ms var(--gah-ease);
}
.gah-board::before {
  content: "";
  position: absolute;
  top: -42px;
  right: -36px;
  z-index: 0;
  width: 108px;
  height: 108px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--gah-accent) 22%, transparent) 0, transparent 68%);
  opacity: .16;
  pointer-events: none;
  transition: opacity 360ms var(--gah-ease), transform 420ms var(--gah-ease);
}
.gah-board--core { border-color: color-mix(in srgb, var(--gah-accent) 18%, var(--gah-line-strong)); }
.gah-board--core .gah-board-core { background: radial-gradient(circle at 0 0, color-mix(in srgb, var(--gah-accent) 12%, transparent) 0, transparent 52%), linear-gradient(145deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--gah-accent) 5%), color-mix(in srgb, var(--gah-surface) 92%, var(--gah-accent) 6%)); }
.gah-board--studio .gah-board-core { background: linear-gradient(155deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, var(--gah-accent) 2%), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, var(--gah-accent) 8%)); }
.gah-board--system { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 34%, var(--gah-bg) 66%); border-color: var(--gah-line); }
.gah-board--system .gah-board-core { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, transparent); }
.gah-board-head { display: contents; }
.gah-board-icon {
  width: 32px;
  height: 32px;
  grid-column: 1;
  grid-row: 1 / 3;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--gah-accent) 12%, transparent);
  border-radius: 10px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--gah-accent) 15%, transparent), color-mix(in srgb, var(--gah-accent) 7%, transparent));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--gah-text) 10%, transparent);
  color: var(--gah-accent);
  transition: transform 360ms var(--gah-ease), background 280ms var(--gah-ease);
}
.gah-board--system .gah-board-icon { border-color: color-mix(in srgb, var(--gah-text) 5%, transparent); background: color-mix(in srgb, var(--gah-text) 5%, transparent); color: var(--gah-copy); box-shadow: none; }
.gah-board-label { grid-column: 2; grid-row: 1; align-self: end; max-width: 100%; overflow: hidden; font-size: 14px; font-weight: 720; line-height: 1.25; letter-spacing: -.02em; text-overflow: ellipsis; white-space: nowrap; }
.gah-board--core .gah-board-label { font-size: 15px; }
.gah-board--system .gah-board-label { font-size: 13.5px; }
.gah-board-arrow { width: 24px; height: 24px; margin-left: 0; grid-column: 3; grid-row: 1 / 3; flex: none; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--gah-text) 5%, transparent); color: var(--gah-muted); transition: transform 320ms var(--gah-ease), color 240ms var(--gah-ease), background 240ms var(--gah-ease); }
.gah-board-title { grid-column: 2 / 4; grid-row: 2; align-self: start; margin: 0; max-width: 100%; overflow: hidden; color: var(--gah-copy); font-size: 12px; font-weight: 560; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; }
.gah-board-copy { grid-column: 1 / -1; grid-row: 3; align-self: start; max-width: 100%; margin-top: 4px; overflow: hidden; color: var(--gah-muted); font-size: 11.5px; font-weight: 440; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.gah-head, .gah-intro { animation: gah-enter 480ms var(--gah-ease) both; }
.gah-intro { animation-delay: 35ms; }
.gah-focus { animation: gah-focus-in 680ms 70ms var(--gah-ease) both; }
@keyframes gah-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
@keyframes gah-focus-in { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes gah-card-in { from { opacity: 0; transform: translateY(12px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@media (hover: hover) and (pointer: fine) {
  .gah-focus:hover {
    border-color: color-mix(in srgb, var(--gah-accent) 50%, var(--gah-line-strong));
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--gah-text) 10%, transparent),
      0 36px 74px -44px color-mix(in srgb, var(--gah-accent) 82%, transparent);
    transform: translateY(-3px);
  }
  .gah-focus:hover .gah-focus-icon { transform: rotate(0deg) scale(1.06); }
  .gah-focus:hover .gah-focus-orbit { transform: scale(1.04); }
  .gah-focus:hover .gah-arrow { transform: translate(3px, -2px) scale(1.04); }
  .gah-board:hover {
    border-color: color-mix(in srgb, var(--gah-accent) 38%, var(--gah-line-strong));
    box-shadow:
      inset 0 1px 0 color-mix(in srgb, var(--gah-text) 9%, transparent),
      0 22px 36px -28px color-mix(in srgb, var(--gah-accent) 64%, transparent);
    transform: translateY(-3px);
  }
  .gah-board:hover::before { opacity: .5; transform: scale(1.16); }
  .gah-board:hover .gah-board-core { box-shadow: inset 0 1px 0 color-mix(in srgb, var(--gah-text) 12%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--gah-accent) 13%, transparent); }
  .gah-board:hover .gah-board-icon { border-color: color-mix(in srgb, var(--gah-accent) 24%, transparent); background: linear-gradient(145deg, color-mix(in srgb, var(--gah-accent) 24%, transparent), color-mix(in srgb, var(--gah-accent) 11%, transparent)); color: var(--gah-accent); transform: translateY(-2px) rotate(-4deg) scale(1.05); }
  .gah-board:hover .gah-board-arrow { color: var(--gah-accent); background: color-mix(in srgb, var(--gah-accent) 12%, transparent); transform: translate(2px, -1px); }
}
.gah-focus-orbit { transition: transform 520ms var(--gah-ease); }
.gah-focus:active { transform: scale(.994); }
.gah-board:active { transform: scale(.993); }
@container gaea-launcher (max-width: 860px) {
  .gah-shell { padding: 16px 18px 18px; }
  .gah-head { padding-bottom: 9px; }
  .gah-intro { padding: 12px 0 10px; max-width: none; }
  .gah-intro-kicker { display: none; }
  .gah-intro h1 { font-size: clamp(28px, 4.8vw, 36px); }
  .gah-intro-lead { margin-top: 4px; font-size: 12.5px; line-height: 1.45; }
  .gah-atlas { gap: 8px; }
  .gah-focus { padding: 4px; border-radius: 20px; }
  .gah-focus-core { padding: 18px 20px; border-radius: 16px; }
  .gah-focus-copy { padding-right: 84px; }
  .gah-focus-kicker { margin-bottom: 8px; padding: 4px 8px 4px 7px; font-size: 10.5px; }
  .gah-focus-title { max-width: 13ch; font-size: clamp(25px, 4.1vw, 34px); }
  .gah-focus-desc { display: none; }
  .gah-focus-cta { min-height: 36px; margin-top: 10px; padding: 4px 4px 4px 13px; }
  .gah-arrow { width: 28px; height: 28px; }
  .gah-focus-visual { right: 16px; bottom: 16px; width: 96px; height: 96px; }
  .gah-focus-icon { width: 64px; }
  .gah-focus-icon svg { width: 32px; height: 32px; }
  .gah-focus-word { right: -4px; bottom: -8px; font-size: 54px; }
  .gah-board { padding: 3px; border-radius: 15px; }
  .gah-board-core { grid-template-columns: 28px minmax(0, 1fr); column-gap: 8px; padding: 9px 10px; border-radius: 12px; }
  .gah-board-icon { width: 28px; height: 28px; border-radius: 9px; }
  .gah-board-arrow { display: none; }
  .gah-board-label, .gah-board--core .gah-board-label, .gah-board--system .gah-board-label { font-size: 13.5px; }
  .gah-board-title { grid-column: 2; font-size: 11.5px; }
  .gah-board-copy { display: none; }
}
@container gaea-launcher (max-width: 520px) {
  .gah-shell { padding: 12px 12px 14px; }
  .gah-head { gap: 12px; padding-bottom: 8px; }
  .gah-brand img { width: 27px; height: 27px; }
  .gah-brand span { font-size: 8px; letter-spacing: .1em; }
  .gah-intro { padding: 10px 0 9px; }
  .gah-intro h1 { font-size: clamp(27px, 7.8vw, 34px); letter-spacing: -.035em; }
  .gah-intro-lead { margin-top: 3px; font-size: 11.5px; line-height: 1.4; }
  .gah-atlas { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .gah-focus { grid-column: 1 / -1; grid-row: span 1; padding: 3px; border-radius: 16px; }
  .gah-focus-core { padding: 10px 12px; border-radius: 13px; }
  .gah-focus-copy { padding-right: 62px; }
  .gah-focus-kicker { margin-bottom: 4px; padding: 3px 7px 3px 6px; font-size: 9.5px; }
  .gah-focus-title { max-width: 13ch; font-size: 22px; }
  .gah-focus-cta { min-height: 30px; margin-top: 6px; padding: 3px 3px 3px 11px; gap: 7px; font-size: 11px; }
  .gah-arrow { width: 24px; height: 24px; }
  .gah-focus-visual { right: 12px; bottom: 10px; width: 52px; height: 54px; }
  .gah-focus-orbit { box-shadow: 0 0 0 8px color-mix(in srgb, var(--gah-accent) 4%, transparent); }
  .gah-focus-icon { width: 45px; }
  .gah-focus-icon svg { width: 23px; height: 23px; }
  .gah-focus-word { display: none; }
  .gah-board { padding: 2px; border-radius: 12px; }
  .gah-board-core { grid-template-columns: 25px minmax(0, 1fr); grid-template-rows: 1fr; column-gap: 6px; padding: 7px 8px; border-radius: 10px; }
  .gah-board-icon { width: 25px; height: 25px; grid-row: 1; border-radius: 8px; }
  .gah-board-arrow { display: none; }
  .gah-board-label, .gah-board--core .gah-board-label, .gah-board--system .gah-board-label { grid-row: 1; align-self: center; font-size: 12px; }
  .gah-board-title { display: none; }
}
@media (max-height: 640px) {
  .gah-shell { padding-top: 14px; padding-bottom: 16px; }
  .gah-intro { padding-top: 9px; padding-bottom: 8px; }
  .gah-intro-kicker, .gah-focus-desc, .gah-board-copy { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .gah-root *, .gah-root *::before, .gah-root *::after { animation: none !important; transition: none !important; transform: none !important; }
}
`
