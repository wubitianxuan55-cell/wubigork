/* eslint-disable react-refresh/only-export-components -- 上游 primitives 的接缝层：按上游导出面镜像，组件与工具函数、hook 混合导出是形态要求 */
// P0 shim for @deepseek-ai/dsh-client-ui-primitives.
// Icons map onto @ant-design/icons (already a gaea dependency); state dots,
// tooltips and rich-text surfaces are minimal stand-ins until P1 replaces them.
import { useState } from 'react'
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
  CodeOutlined,
  ColumnWidthOutlined,
  CopyOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DownOutlined,
  ExportOutlined,
  FileOutlined,
  FolderOpenOutlined,
  GlobalOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  RightOutlined,
  RobotOutlined,
  SearchOutlined,
  SettingOutlined,
  ShareAltOutlined,
  StarOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UnorderedListOutlined,
  UpOutlined,
  UserOutlined,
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
// trajectoryui 缺口（2026-12-07）：轨迹表格/工具栏消费的图标与工具函数。
export const IconChevronRightOutlineRegular = makeIcon(RightOutlined)
export const IconCodeOutlineRegular = makeIcon(CodeOutlined)
export const IconWrapLinesOutlineRegular = makeIcon(MenuUnfoldOutlined)
export const IconSettingsOutlineRegular = makeIcon(SettingOutlined)
export const IconUserOutlineRegular = makeIcon(UserOutlined)

/** 上游 FileTypeIcon.tsx:118 的 basename 口径（两种路径分隔符都认）。 */
function shimBasename(p: string): string {
  return p.slice(Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')) + 1)
}

/** 上游 primitives fileExtension 原样拷贝（dsh-v0.2.3-alpha.4）：末段后缀，不含点。 */
export function fileExtension(path: string): string {
  const name = shimBasename(path)
  const dot = name.lastIndexOf('.')
  return dot < 0 ? '' : name.slice(dot + 1)
}

/** 上游 primitives fileSizeText 原样拷贝（dsh-v0.2.3-alpha.4）：紧凑字节计数文本。 */
export function fileSizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)}KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)}MB`
  const gb = mb / 1024
  return `${gb < 10 ? gb.toFixed(1) : Math.round(gb)}GB`
}

export interface MarkdownLabels {
  // 上游 labels 面（轨迹预览的文案注注入）：shim 全部可选透传，不渲染。
  readonly [key: string]: ((...args: never[]) => string) | string | undefined
}

/**
 * extractMarkdownPlainText shim：与上游 GFM 解析器口径不同（上游走完整
 * parseGfm，这里用正则剥呈现层标记）。只服务轨迹搜索索引/预览的纯文本
 * 提取——搜索是模糊匹配，可接受的已记录偏差（README 记档）。
 */
export function extractMarkdownPlainText(markdown: string, options?: { mode?: 'all' | 'first-line' | 'first-paragraph' }): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*\n?/g, '').trim())
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (options?.mode === 'first-line') return text.split('\n').find((line) => line !== '') ?? ''
  return text
}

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

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

const JSON_DEFAULT_OPEN_DEPTH = 2

/** 单个对象/数组节点（aria 树语义：contextui richText 依赖
 *  [role=tree] [data-json-expander][aria-expanded] 自动展开，勿改面）。 */
function JsonNode(props: {
  name: string
  value: JsonValue
  path: string
  depth: number
  labels: JsonTreeLabels
  copyable: boolean
  copiedKey: string | null
  onCopy(key: string, text: string): void
}): ReactElement {
  const { name, value, path, depth, labels, copyable, copiedKey, onCopy } = props
  const [open, setOpen] = useState(depth < JSON_DEFAULT_OPEN_DEPTH)
  const entries: Array<[string, JsonValue]> = Array.isArray(value)
    ? value.map((v, i) => [String(i), v])
    : Object.entries(value as { [k: string]: JsonValue })
  return (
    <div role="treeitem" className="dshp-json__node">
      <button
        type="button"
        data-json-expander
        aria-expanded={open}
        className="dshp-json__toggle"
        onClick={() => setOpen(!open)}
        aria-label={open ? labels.collapseNode : labels.expandNode}
      >
        {open ? '▾' : '▸'} {name}
        <span className="dshp-json__count">{entries.length}</span>
      </button>
      {open && (
        <div role="tree" className="dshp-json__children">
          {entries.map(([k, v]) => (
            <JsonValueView key={k} name={k} value={v} path={`${path}.${k}`} depth={depth + 1} labels={labels} copyable={copyable} copiedKey={copiedKey} onCopy={onCopy} />
          ))}
        </div>
      )}
    </div>
  )
}

function JsonLeaf(props: {
  name: string
  value: JsonValue
  path: string
  labels: JsonTreeLabels
  copyable: boolean
  copiedKey: string | null
  onCopy(key: string, text: string): void
}): ReactElement {
  const { name, value, path, labels, copyable, copiedKey, onCopy } = props
  return (
    <div className="dshp-json__leaf">
      <span className="dshp-json__key">{name}</span>
      <span className="dshp-json__value">{String(value)}</span>
      {copyable && (
        <button
          type="button"
          className="dshp-copy-btn"
          title={labels.copyButtonTitle?.(labels.copyValue ?? '')}
          onClick={() => onCopy(path, String(value))}
        >
          {copiedKey === path ? labels.copied : copiedKey === `${path}:failed` ? labels.copyFailed : labels.copyValue}
        </button>
      )}
    </div>
  )
}

function JsonValueView(props: {
  name: string
  value: JsonValue
  path: string
  depth: number
  labels: JsonTreeLabels
  copyable: boolean
  copiedKey: string | null
  onCopy(key: string, text: string): void
}): ReactElement {
  const { name, value, path, depth, labels, copyable, copiedKey, onCopy } = props
  if (value !== null && typeof value === 'object') {
    return <JsonNode name={name} value={value} path={path} depth={depth} labels={labels} copyable={copyable} copiedKey={copiedKey} onCopy={onCopy} />
  }
  return <JsonLeaf name={name} value={value} path={path} labels={labels} copyable={copyable} copiedKey={copiedKey} onCopy={onCopy} />
}

export function JsonTree(props: { data?: unknown; label?: string; labels?: JsonTreeLabels; copyable?: boolean }): ReactElement {
  const { data, label = 'JSON', labels = {}, copyable = false } = props
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const onCopy = (key: string, text: string): void => {
    void writeClipboard(text).then((ok) => setCopiedKey(ok ? key : `${key}:failed`))
    window.setTimeout(() => setCopiedKey(null), 1200)
  }
  if (data === null || data === undefined || typeof data !== 'object') {
    return <pre className="lc-json-shim">{JSON.stringify(data, null, 2)}</pre>
  }
  const pretty = JSON.stringify(data, null, 2)
  return (
    <div className="dshp-json">
      {copyable && (
        <div className="dshp-json__toolbar">
          <button type="button" className="dshp-copy-btn" onClick={() => onCopy('pretty', pretty)}>
            {copiedKey === 'pretty' ? labels.copied : labels.copyPrettyJson}
          </button>
          <button type="button" className="dshp-copy-btn" onClick={() => onCopy('compact', JSON.stringify(data))}>
            {copiedKey === 'compact' ? labels.copied : labels.copyCompactJson}
          </button>
        </div>
      )}
      <JsonValueView name={label} value={data as JsonValue} path="$" depth={0} labels={labels} copyable={copyable} copiedKey={copiedKey} onCopy={onCopy} />
    </div>
  )
}

/* ── dsh-genui vendor 需要的代码展示件（CodeBlock / DiffBlock）──
   genui CodeNode/DiffNode（blocks/advanced.tsx）经 primitive-adapter 运行时
   re-export 这两个件；labels 实参来自 vendor primitive-labels.ts。 */

export interface CodeBlockProps {
  code: string
  lang?: string
  copyLabel?: string
  copiedLabel?: string
}

export const CodeBlock = function CodeBlock(props: CodeBlockProps): ReactElement {
  const { code, lang, copyLabel = 'Copy', copiedLabel = 'Copied' } = props
  const [copied, setCopied] = useState(false)
  const copy = (): void => {
    void writeClipboard(code).then((ok) => {
      if (ok) {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1200)
      }
    })
  }
  return (
    <div className="dshp-codeblock" data-lang={lang}>
      <button type="button" className="dshp-copy-btn" onClick={copy} aria-label={copied ? copiedLabel : copyLabel}>
        {copied ? copiedLabel : copyLabel}
      </button>
      <pre className="dshp-code">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export interface DiffHunk {
  path?: string
  oldText?: string | null
  newText?: string
}

export interface DiffBlockLabels {
  copy?: string
  copied?: string
  codeLabel?: string
  wrapLabel?: string
  unwrapLabel?: string
  collapseAria?: string
  expandAria?: (hidden: number) => string
  collapse?: string
  expand?: (hidden: number) => string
  files?: (count: number) => string
}

const LONG_DIFF_CHARS = 1200

const DiffFile = function DiffFile(props: { hunk: DiffHunk; labels: DiffBlockLabels }): ReactElement {
  const { hunk, labels } = props
  const [collapsed, setCollapsed] = useState(true)
  const total = (hunk.oldText?.length ?? 0) + (hunk.newText?.length ?? 0)
  return (
    <div className="dshp-diff__file">
      <div className="dshp-diff__path">{hunk.path ?? labels.codeLabel ?? 'diff'}</div>
      {collapsed && total > LONG_DIFF_CHARS ? (
        <button type="button" className="dshp-diff__expand" onClick={() => setCollapsed(false)}>
          {labels.expand?.(total - LONG_DIFF_CHARS) ?? '+' + String(total - LONG_DIFF_CHARS)}
        </button>
      ) : (
        <>
          {hunk.oldText !== undefined && hunk.oldText !== null && hunk.oldText !== '' && <pre className="dshp-diff__old">{hunk.oldText}</pre>}
          {hunk.newText !== undefined && hunk.newText !== '' && <pre className="dshp-diff__new">{hunk.newText}</pre>}
        </>
      )}
    </div>
  )
}

export const DiffBlock = function DiffBlock(props: { diffs: DiffHunk[]; labels?: DiffBlockLabels }): ReactElement {
  const labels = props.labels ?? {}
  return (
    <div className="dshp-diff">
      {props.diffs.map((hunk, i) => (
        <DiffFile hunk={hunk} labels={labels} key={i} />
      ))}
      <div className="dshp-diff__footer">{labels.files?.(props.diffs.length) ?? String(props.diffs.length)}</div>
    </div>
  )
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
