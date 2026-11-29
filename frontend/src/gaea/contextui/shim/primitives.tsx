// P0 shim for @deepseek-ai/dsh-client-ui-primitives.
// Every export is deliberately permissive (any-typed props) so the vendored
// upstream components compile unchanged; replace piecewise with gaea UI as the
// prototype hardens. Icons fall back to a neutral glyph when unmapped.
import type { ReactElement } from 'react'

export interface IconProps { size?: number; className?: string; style?: Record<string, unknown> }

export type IconComponent = (props: IconProps) => ReactElement | null

function makeIcon(_name: string): IconComponent {
  function Icon(props: IconProps): ReactElement {
    const s = props.size ?? 14
    return (
      <svg width={s} height={s} viewBox="0 0 16 16" aria-hidden className={props.className}>
        <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    )
  }
  Icon.displayName = _name
  return Icon
}

// Names looked up dynamically by the vendored primitives.ts.
export const IconBranchOutlineRegular = makeIcon('branch')
export const IconPlusOutlineRegular = makeIcon('plus')
export const IconCheckOutlineRegular = makeIcon('check')
export const IconCopyOutlineRegular = makeIcon('copy')
export const IconCloseOutlineRegular = makeIcon('close')
export const IconSettingsOutlineMedium = makeIcon('settings')
export const IconChevronDownOutlineMedium = makeIcon('chevron-down')
export const IconChevronUpOutlineMedium = makeIcon('chevron-up')
export const IconSearchOutlineRegular = makeIcon('search')
export const IconShareOutlineRegular = makeIcon('share')
export const IconDataOutlineRegular = makeIcon('data')
export const IconDatabaseOutlineRegular = makeIcon('database')
export const IconClockOutlineRegular = makeIcon('clock')
export const IconGaugeOutlineRegular = makeIcon('gauge')
export const IconBrowseOutlineRegular = makeIcon('browse')
export const IconFlatListOutlineRegular = makeIcon('list')
export const IconCompareSplitOutlineRegular = makeIcon('split')
export const IconAgentPresetOutlineRegular = makeIcon('agent')
export const IconFolderOpenOutlineRegular = makeIcon('folder')
export const IconWorkspaceTreeOutlineRegular = makeIcon('tree')
export const IconApiOutlineRegular = makeIcon('api')
export const IconPluginPinwheelOutlineRegular = makeIcon('plugin')
export const IconSkillOutlineRegular = makeIcon('skill')
export const IconSparkleRegular = makeIcon('sparkle')
export const FileTypeIcon = makeIcon('file')

// Direct named imports elsewhere in the vendored tree.
export const IconPanelLeftOutlineRegular = makeIcon('panel-left')
export const IconRightUpOutlineRegular = makeIcon('up-right')
export const IconChecklistOutlineRegular = makeIcon('checklist')
export const IconQueueOutlineRegular = makeIcon('queue')
export const IconUsersOutlineRegular = makeIcon('users')

export function StateDot(props: { state?: string; size?: number; className?: string }): ReactElement {
  const s = props.size ?? 8
  const tone = props.state === 'ongoing' ? 'bg-amber-400' : props.state === 'done' ? 'bg-emerald-500' : 'bg-fg-faint'
  return <span className={'inline-block shrink-0 rounded-full ' + tone + ' ' + (props.className ?? '')} style={{ width: s, height: s }} />
}

export function Tooltip(props: { content?: unknown; children?: unknown }): ReactElement {
  const title = typeof props.content === 'string' ? props.content : undefined
  return <span title={title}>{props.children as ReactElement}</span>
}

export function Menu(props: Record<string, unknown>): ReactElement | null {
  void props
  return null
}

export function JsonTree(props: { data?: unknown; label?: string; labels?: JsonTreeLabels }): ReactElement {
  return <pre className="lc-json-shim">{typeof props.label === 'string' ? props.label + '\n' : ''}{JSON.stringify(props.data, null, 2)}</pre>
}

export interface JsonTreeLabels {
  copyValue?: string
  copyJson?: string
  copyPath?: string
  copyPrettyJson?: string
  copyCompactJson?: string
  copied?: string
  copyFailed?: string
  collapseNode?: string
  expandNode?: string
  copyButtonTitle?: (action: string) => string
  [key: string]: unknown
}

export function MarkdownText(props: { text: string; labels?: unknown }): ReactElement {
  void props.labels
  return <pre className="lc-md-shim">{props.text}</pre>
}

export function writeClipboard(text: string): Promise<boolean> {
  try {
    return Promise.resolve(navigator.clipboard.writeText(text)).then(() => true, () => false)
  } catch {
    return Promise.resolve(false)
  }
}

export interface HighlightSpan { text: string; className?: string; style?: Record<string, string> }
export type CodeHighlighter = (code: string) => readonly HighlightSpan[][]

export function useCodeHighlighter(_grammar?: string): CodeHighlighter {
  return (code: string) => [[{ text: code }]]
}

export function useDismissOnOutsidePointer(..._args: unknown[]): () => void {
  return () => {}
}
