// P0 shim for @deepseek-ai/dsh-client-ui-primitives.
// Icons map onto @ant-design/icons (already a gaea dependency); state dots,
// tooltips and rich-text surfaces are minimal stand-ins until P1 replaces them.
import type { ComponentType, CSSProperties, ReactElement } from 'react'
import {
  ApiOutlined,
  ApartmentOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  BarsOutlined,
  BranchesOutlined,
  CheckOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  ColumnWidthOutlined,
  CopyOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DownOutlined,
  ExportOutlined,
  FileOutlined,
  FolderOpenOutlined,
  GlobalOutlined,
  PlusOutlined,
  RobotOutlined,
  SearchOutlined,
  SettingOutlined,
  ShareAltOutlined,
  StarOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UnorderedListOutlined,
  UpOutlined,
  VerticalRightOutlined,
} from '@ant-design/icons'

export interface IconProps { size?: number; className?: string; style?: CSSProperties }

export type IconComponent = (props: IconProps) => ReactElement | null

type AntIcon = ComponentType<{ className?: string; style?: CSSProperties }>

function makeIcon(Base: AntIcon): IconComponent {
  function Icon(props: IconProps): ReactElement {
    return <Base className={props.className} style={{ fontSize: props.size ?? 14, ...(props.style ?? {}) }} />
  }
  return Icon
}

export const IconBranchOutlineRegular = makeIcon(BranchesOutlined)
export const IconPlusOutlineRegular = makeIcon(PlusOutlined)
export const IconCheckOutlineRegular = makeIcon(CheckOutlined)
export const IconCopyOutlineRegular = makeIcon(CopyOutlined)
export const IconCloseOutlineRegular = makeIcon(CloseOutlined)
export const IconSettingsOutlineMedium = makeIcon(SettingOutlined)
export const IconChevronDownOutlineMedium = makeIcon(DownOutlined)
export const IconChevronUpOutlineMedium = makeIcon(UpOutlined)
export const IconSearchOutlineRegular = makeIcon(SearchOutlined)
export const IconShareOutlineRegular = makeIcon(ShareAltOutlined)
export const IconDataOutlineRegular = makeIcon(BarChartOutlined)
export const IconDatabaseOutlineRegular = makeIcon(DatabaseOutlined)
export const IconClockOutlineRegular = makeIcon(ClockCircleOutlined)
export const IconGaugeOutlineRegular = makeIcon(DashboardOutlined)
export const IconBrowseOutlineRegular = makeIcon(GlobalOutlined)
export const IconFlatListOutlineRegular = makeIcon(UnorderedListOutlined)
export const IconCompareSplitOutlineRegular = makeIcon(ColumnWidthOutlined)
export const IconAgentPresetOutlineRegular = makeIcon(RobotOutlined)
export const IconFolderOpenOutlineRegular = makeIcon(FolderOpenOutlined)
export const IconWorkspaceTreeOutlineRegular = makeIcon(ApartmentOutlined)
export const IconApiOutlineRegular = makeIcon(ApiOutlined)
export const IconPluginPinwheelOutlineRegular = makeIcon(AppstoreOutlined)
export const IconSkillOutlineRegular = makeIcon(ThunderboltOutlined)
export const IconSparkleRegular = makeIcon(StarOutlined)
export const FileTypeIcon = makeIcon(FileOutlined)

export const IconPanelLeftOutlineRegular = makeIcon(VerticalRightOutlined)
export const IconRightUpOutlineRegular = makeIcon(ExportOutlined)
export const IconChecklistOutlineRegular = makeIcon(CheckSquareOutlined)
export const IconQueueOutlineRegular = makeIcon(BarsOutlined)
export const IconUsersOutlineRegular = makeIcon(TeamOutlined)

// 上游给 StateDot 的状态值（agentGraph / missionPulse / commsEvent / commandPanel）：
// ongoing 运行中、done 完成、failed / error 失败、warning 中止或被拒、loading 读取中、
// idle 空闲。此前只认 ongoing / done，失败与中止都落成中性灰。
const STATE_DOT_COLORS: Record<string, string> = {
  ongoing: 'var(--gaea-state-warning, currentColor)',
  loading: 'var(--gaea-accent, currentColor)',
  done: 'var(--gaea-state-success, currentColor)',
  failed: 'var(--gaea-state-danger, currentColor)',
  error: 'var(--gaea-state-danger, currentColor)',
  warning: 'var(--gaea-state-warning, currentColor)',
}

export function StateDot(props: { state?: string; size?: number; className?: string }): ReactElement {
  const s = props.size ?? 8
  const color = STATE_DOT_COLORS[props.state ?? ''] ?? 'var(--gaea-ink-tertiary, currentColor)'
  return <span className={'inline-block shrink-0 rounded-full ' + (props.className ?? '')} style={{ width: s, height: s, background: color }} />
}

export function Tooltip(props: { content?: unknown; children?: unknown }): ReactElement {
  const title = typeof props.content === 'string' ? props.content : undefined
  return <span title={title}>{props.children as ReactElement}</span>
}

export function Menu(props: Record<string, unknown>): ReactElement | null {
  void props
  return null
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

export function JsonTree(props: { data?: unknown; label?: string; labels?: JsonTreeLabels }): ReactElement {
  return <pre className="lc-json-shim">{typeof props.label === 'string' ? props.label + '\n' : ''}{JSON.stringify(props.data, null, 2)}</pre>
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
