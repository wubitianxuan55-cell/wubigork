import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GAEA_HOME_CSS } from './homeStyles.ts'
import { MARK_DATA_URL } from './mark.ts'
import { MobileConversationActions, MobileConversationHeading } from './mobile/ConversationHome.tsx'
import { MobileHome } from './mobile/MobileHome.tsx'
import { usePhoneMode } from './mobile/media.ts'

export type { BoardName }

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

// 各板块的快捷开始（空会话态的快捷按钮与板块首页 boardHome.tsx 共用这一份）
export const CONVERSATION_BOARDS: Record<BoardName, ConversationBoard> = {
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

// 手机外壳（client/mobile/PhoneShell.tsx）的板块栏 / 「更多」面板复用这份目录与图标
export const LAUNCHER_BOARDS: LauncherBoard[] = [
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
    group: 'core',
  },
  {
    id: 'pantheon',
    label: '众神殿',
    title: '把重要判断议透',
    copy: '四席独立开场、互盲驳论，把分歧、证据与终局写进本机纪要。',
    icon: 'M12 3.2 3.4 8.1h17.2L12 3.2Z M5.2 8.1v2.5h13.6V8.1 M7 10.6v6.3 M12 10.6v6.3 M17 10.6v6.3 M4.5 16.9h15 M3.3 19.5h17.4',
    group: 'core',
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
  // 工作区归属（2026-12-27）：面板在 workspaceAssign.tsx；导轨项 / 手机 PANEL_OF_BOARD / 壳的跳转列表同一条
  {
    id: 'assign',
    label: '工作区归属',
    title: '把工作区归对板块',
    copy: '工作区按归属列在各板块下，未归属的不出现在任何板块里。',
    icon: 'M3.6 17.4V7.6a2 2 0 0 1 2-2h3.9l1.9 2.1h6.9a2 2 0 0 1 2 2v7.7a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2Z M8.9 13.7l2.1 2.1 4-4.3',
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
  众神殿: '众神殿',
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

export function useActiveBoard(): string {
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

export function BoardGlyph({ path, size = 20 }: { path: string; size?: number }) {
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
  const phone = usePhoneMode()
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
      {host ? createPortal(
        phone
          ? <MobileConversationHeading board={conversationBoard} />
          : <ConversationHeadingHome board={conversationBoard} />,
        host,
      ) : null}
      {actionsHost ? createPortal(
        phone
          ? <MobileConversationActions
              board={conversationBoard}
              prompts={CONVERSATION_BOARDS[conversationBoard].prompts}
              onPick={focusComposerWith}
            />
          : <ConversationQuickActions board={conversationBoard} />,
        actionsHost,
      ) : null}
    </div>
  )
}

export function GaeaHomePanel() {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-gaea-home-active', '')
    return () => root.removeAttribute('data-gaea-home-active')
  }, [])

  const phone = usePhoneMode()
  const activeBoard = useActiveBoard()
  const [previewBoardId, setPreviewBoardId] = useState<string | null>(null)
  const openBoard = (label: string) => {
    window.dispatchEvent(new CustomEvent('gaea-open-board', { detail: { label } }))
  }
  const workspaceBoards = LAUNCHER_BOARDS
    .filter((board) => board.group === 'core')
    .sort((a, b) => LAUNCHER_GROUP_ORDER[a.group] - LAUNCHER_GROUP_ORDER[b.group])
  const utilityBoards = LAUNCHER_BOARDS
    .filter((board) => board.group !== 'core')
    .sort((a, b) => LAUNCHER_GROUP_ORDER[a.group] - LAUNCHER_GROUP_ORDER[b.group])
  const currentBoard = workspaceBoards.find((board) => board.label === activeBoard) ?? workspaceBoards[0]
  if (phone) {
    return (
      <MobileHome
        activeBoard={activeBoard}
        boards={workspaceBoards}
        utilities={utilityBoards}
        markUrl={MARK_DATA_URL}
        onOpen={openBoard}
      />
    )
  }
  const previewBoard = workspaceBoards.find((board) => board.id === previewBoardId) ?? currentBoard
  const previewIndex = workspaceBoards.findIndex((board) => board.id === previewBoard.id)
  const previewIsCurrent = previewBoard.label === activeBoard
  const workspaceCount = String(workspaceBoards.length).padStart(2, '0')
  const utilityCount = String(utilityBoards.length).padStart(2, '0')

  return (
    <div className="gah-root">
      <style>{GAEA_HOME_CSS}</style>
      <div className="gah-shell">
        <header className="gah-head">
          <div className="gah-brand">
            <img src={MARK_DATA_URL} alt="" width="28" height="28" />
            <div><strong>GAEA</strong><span>LOCAL WORKSPACE</span></div>
          </div>
          <div className="gah-head-status">
            <span className="gah-ready"><i aria-hidden="true" />本地就绪</span>
            <span className="gah-head-rule" aria-hidden="true" />
            <span>{workspaceCount} 个工作场</span>
          </div>
        </header>

        <main className="gah-stage">
          <section className="gah-hero" data-board={previewBoard.id} aria-labelledby="gaea-command-title">
            {/* 两个带 key 的兄弟各挂各的前缀：换板块即重挂（入场动画重放），彼此不撞 key */}
            <svg key={`topo-${previewBoard.id}`} className="gah-topography" viewBox="0 0 720 720" aria-hidden="true">
              <g fill="none" stroke="currentColor" strokeWidth="1">
                <path d="M515 52C656 52 698 150 672 268C646 386 705 470 588 598C471 726 338 671 226 650C114 629 35 517 69 382C103 247 69 171 190 88C311 5 374 52 515 52Z" />
                <path d="M515 102C631 102 659 175 638 272C617 369 666 455 574 559C482 663 372 612 263 597C154 582 85 493 113 387C141 281 110 194 207 129C304 64 399 102 515 102Z" />
                <path d="M508 158C599 158 622 213 605 291C588 369 628 441 555 520C482 599 382 564 295 549C208 534 150 468 172 385C194 302 166 226 244 169C322 112 417 158 508 158Z" />
                <path d="M500 215C570 215 585 253 573 310C561 367 592 428 533 483C474 538 398 514 331 500C264 486 219 441 235 383C251 325 228 264 292 222C356 180 430 215 500 215Z" />
                <path d="M490 276C538 276 551 304 541 337C531 370 552 415 508 443C464 471 413 453 366 443C319 433 292 408 302 370C312 332 294 294 341 278C388 262 442 276 490 276Z" />
                <path d="M476 331C502 331 509 351 503 373C497 395 509 418 482 433C455 448 430 438 402 426C374 414 359 393 368 368C377 343 364 325 396 323C428 321 450 331 476 331Z" />
              </g>
              <circle cx="460" cy="374" r="3.5" fill="currentColor" />
            </svg>

            <div className="gah-hero-meta">
              <p className="gah-kicker">
                <span className="gah-kicker-state">{previewIsCurrent ? '上次停留' : '正在预览'}</span>
                <span>{previewBoard.label}</span>
              </p>
              <span className="gah-hero-number" aria-hidden="true">{String(previewIndex + 1).padStart(2, '0')} / {workspaceCount}</span>
            </div>

            <div key={`preview-${previewBoard.id}`} className="gah-preview">
              <span className="gah-preview-glyph"><BoardGlyph path={previewBoard.icon} size={34} /></span>
              <h1 id="gaea-command-title">{previewBoard.label}<span aria-hidden="true">.</span></h1>
              <p className="gah-preview-title">{previewBoard.title}</p>
              <p className="gah-preview-copy">{previewBoard.copy}</p>
              <button type="button" className="gah-enter" onClick={() => openBoard(previewBoard.label)}>
                <span>{previewIsCurrent ? `继续${previewBoard.label}` : `进入${previewBoard.label}`}</span>
                <span className="gah-enter-arrow"><BoardGlyph path={ARROW_GLYPH} size={15} /></span>
              </button>
            </div>

            <div className="gah-hero-foot">
              <span>GAEA · FIELD INDEX</span>
              <span>从上次离开的地方继续，也可以重新开始。</span>
            </div>
          </section>

          <aside className="gah-index" aria-label="全部功能入口">
            <nav className="gah-workspaces" aria-label="选择工作场">
              <div className="gah-index-head">
                <span>工作场</span>
                <span>{workspaceCount} SPACES</span>
              </div>
              <div className="gah-list">
                {workspaceBoards.map((board, index) => {
                  const isCurrent = board.label === activeBoard
                  const isPreviewed = board.id === previewBoard.id
                  return (
                    <button
                      type="button"
                      key={board.id}
                      className="gah-row"
                      data-board={board.id}
                      data-current={isCurrent ? 'true' : 'false'}
                      data-previewed={isPreviewed ? 'true' : 'false'}
                      aria-current={isCurrent ? 'page' : undefined}
                      style={{ '--gah-index': index } as any}
                      onMouseEnter={() => setPreviewBoardId(board.id)}
                      onFocus={() => setPreviewBoardId(board.id)}
                      onClick={() => openBoard(board.label)}
                    >
                      <span className="gah-row-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <span className="gah-row-glyph"><BoardGlyph path={board.icon} size={20} /></span>
                      <span className="gah-row-copy">
                        <strong>{board.label}</strong>
                        <small>{board.title}</small>
                      </span>
                      {isCurrent && <span className="gah-row-current"><i aria-hidden="true" />上次</span>}
                      <span className="gah-row-arrow"><BoardGlyph path={ARROW_GLYPH} size={14} /></span>
                    </button>
                  )
                })}
              </div>
            </nav>

            <nav className="gah-utilities" aria-label="工具与设置">
              <div className="gah-index-head">
                <span>工具与设置</span>
                <span>{utilityCount} ITEMS</span>
              </div>
              <div className="gah-tool-grid">
                {utilityBoards.map((board, index) => (
                  <button
                    type="button"
                    key={board.id}
                    className="gah-tool"
                    data-board={board.id}
                    data-group={board.group}
                    style={{ '--gah-index': index } as any}
                    onClick={() => openBoard(board.label)}
                  >
                    <span className="gah-tool-glyph"><BoardGlyph path={board.icon} size={18} /></span>
                    <span className="gah-tool-copy">
                      <strong>{board.label}</strong>
                      <small>{board.title}</small>
                    </span>
                    <span className="gah-tool-arrow"><BoardGlyph path={ARROW_GLYPH} size={13} /></span>
                  </button>
                ))}
              </div>
            </nav>
          </aside>
        </main>

        <footer className="gah-foot">
          <span>GAEA / PERSONAL WORKSPACE</span>
          <span>你的工作、上下文与工具，在一处接续。</span>
        </footer>
      </div>
    </div>
  )
}

const CONVERSATION_HOST_CSS = `
.gaea-conversation-frame { display: contents; }
[data-gaea-conversation-home-host] > :not([data-gaea-board-home]):not([data-mobile-board-home]) { display: none !important; }
[data-gaea-v4-preview] { display: none !important; }
/* 手机/窄屏（2026-12-19 真机）：composer 编辑区空态 min-height 实测 120px，加工具条
   占去会话页近半屏。上游规则散在 adoptedStyleSheets（读不出原文），!important 压下限；
   data-composer-input 是上游稳定的编辑区钩子。
   层叠关系：手机档（data-gaea-phone 在场）实际下限是 mobile/panelStyles.ts 的
   80px 档——html[data-gaea-phone] [data-composer-input] 特异性 (0,2,1) 恒压过本条
   (0,1,0)，视口 ≤700px 必然已进手机模式。这条只在 matchMedia 不可用、手机模式
   起不来的环境里对 ≤700px 视口兜底生效；两档都别动（用户拍板手机档重塑不动）。 */
@media (max-width: 700px) {
  [data-composer-input] { min-height: 72px !important; }
}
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
/* hover 只给悬停指针（触屏上 :hover 会粘滞成假选中，2026-12-31 审计；gah/gbm 同口径） */
@media (hover: hover) and (pointer: fine) {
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
}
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
