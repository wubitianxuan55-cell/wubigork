/* eslint-disable @typescript-eslint/ban-ts-comment, react-refresh/only-export-components */
// @ts-nocheck — 上游 primitives 是 React 19 源码；gaea 运行在 React 18。
// 轨迹视图只使用其中无版本耦合的展示组件，运行时由 Vite alias 指向
// dsh-client-ui-primitives@0.2.3-alpha.4 的官方源码。
import { memo, useMemo, useState, type ReactElement } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import {
  FileTypeIcon as UpstreamFileTypeIcon,
  fileExtension as upstreamFileExtension,
} from '@gaea-trajectory-upstream/file-type-icon'
import { fileSizeText } from '@gaea-trajectory-upstream/file-size'
import { ICON_SYMBOLS } from '@gaea-trajectory-upstream/icon-artwork'
import * as UpstreamIcons from '@gaea-trajectory-upstream/icons'
import { JsonTree as UpstreamJsonTree } from '@gaea-trajectory-upstream/json-tree'
import { StateDot as StateDotComponent } from '@gaea-trajectory-upstream/state-dot'
import { Tooltip as UpstreamTooltip } from '@gaea-trajectory-upstream/tooltip'
import { writeClipboard as upstreamWriteClipboard } from '@gaea-trajectory-upstream/clipboard'
import css from './primitives.module.css'

export const Tooltip = UpstreamTooltip
export const JsonTree = UpstreamJsonTree
export const FileTypeIcon = UpstreamFileTypeIcon
export { fileSizeText }
export const fileExtension = upstreamFileExtension
export const StateDot = StateDotComponent
export const writeClipboard = upstreamWriteClipboard

export const IconSearchOutlineRegular = UpstreamIcons.IconSearchOutlineRegular
export const IconSettingsOutlineRegular = UpstreamIcons.IconSettingsOutlineRegular
export const IconUserOutlineRegular = UpstreamIcons.IconUserOutlineRegular
export const IconSparkleRegular = UpstreamIcons.IconSparkleRegular
export const IconCodeOutlineRegular = UpstreamIcons.IconCodeOutlineRegular
export const IconWrapLinesOutlineRegular = UpstreamIcons.IconWrapLinesOutlineRegular
export const IconCopyOutlineRegular = UpstreamIcons.IconCopyOutlineRegular
export const IconCheckOutlineRegular = UpstreamIcons.IconCheckOutlineRegular
export const IconChevronRightOutlineRegular = UpstreamIcons.IconChevronRightOutlineRegular

const TRAJECTORY_ICON_IDS = [
  'dsw-icon-search-outline-regular',
  'dsw-icon-settings-outline-regular',
  'dsw-icon-user-outline-regular',
  'dsw-icon-sparkle-regular',
  'dsw-icon-code-outline-regular',
  'dsw-icon-wrap-lines-outline-regular',
  'dsw-icon-copy-outline-regular',
  'dsw-icon-check-outline-regular',
  'dsw-icon-chevron-right-outline-regular',
] as const

const TRAJECTORY_ICON_SPRITE = TRAJECTORY_ICON_IDS.map((id) => {
  const svg = ICON_SYMBOLS[id]
  return svg?.replace(/^<svg\b/, `<symbol id="${id}"`).replace(/<\/svg>$/, '</symbol>') ?? ''
}).join('')

/**
 * ui-theme normally publishes the shared product-icon sprite. The trajectory
 * view is mounted outside that shell, so publish the exact symbols its nine
 * icons reference before rendering the official icon components.
 */
export function DshIconSprite(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: TRAJECTORY_ICON_SPRITE }}
    />
  )
}

export type JsonTreeProps = import('@gaea-trajectory-upstream/json-tree').JsonTreeProps
export type JsonTreeLabels = import('@gaea-trajectory-upstream/json-tree').JsonTreeLabels

export interface MarkdownLabels {
  readonly code?: {
    readonly copyLabel: string
    readonly copiedLabel: string
  }
  readonly footnotes?: string
  readonly [key: string]: unknown
}

export interface CodeBlockProps {
  code: string
  lang?: string
  streaming?: boolean
  className?: string
  contentRef?: React.Ref<HTMLDivElement>
  lineNumbers?: boolean
  showHeader?: boolean
  copyLabel: string
  copiedLabel: string
  toolbarLabels?: unknown
  wrap?: boolean
}

/** DSH markdown code card: same banner, line-number and wrapping geometry. */
export function CodeBlock({
  code,
  lang,
  className,
  contentRef,
  lineNumbers = false,
  showHeader = true,
  copyLabel,
  copiedLabel,
  wrap,
}: CodeBlockProps): ReactElement {
  const trimmed = code.endsWith('\n') ? code.slice(0, -1) : code
  const lines = lineNumbers ? trimmed.split('\n') : undefined
  const [copied, setCopied] = useState(false)
  const [localWrapped, setLocalWrapped] = useState(true)
  const wrapped = wrap ?? localWrapped
  const lineCount = lines?.length ?? 1
  const lineNumberWidth = `${Math.max(2, String(lineCount).length)}ch`

  const onCopy = (): void => {
    if (copied) return
    void upstreamWriteClipboard(trimmed).then((ok: boolean) => {
      if (!ok) return
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1000)
    })
  }

  return (
    <div
      className={[css.codeBlock, 'md-code-block', lineNumbers ? css.numbered : '', className ?? ''].filter(Boolean).join(' ')}
      data-line-numbers={lineNumbers || undefined}
      data-code-wrap={wrap === undefined ? undefined : wrapped}
      style={{ '--traj-code-line-number-width': lineNumberWidth } as React.CSSProperties}
    >
      {showHeader && (
        <div className={css.codeBannerWrap}>
          <div className={css.codeBanner} data-code-block-banner>
            <span className={css.codeLanguage}>{lang ?? ''}</span>
            <span className={css.codeActions}>
              <button
                type="button"
                className={css.codeAction}
                aria-label={wrapped ? '不换行' : '自动换行'}
                aria-pressed={wrapped}
                onClick={() => {
                  if (wrap === undefined) setLocalWrapped(value => !value)
                }}
              >
                <IconWrapLinesOutlineRegular size={13} />
              </button>
              <button type="button" className={css.codeAction} aria-label={copied ? copiedLabel : copyLabel} onClick={onCopy}>
                {copied ? <IconCheckOutlineRegular size={13} /> : <IconCopyOutlineRegular size={13} />}
              </button>
            </span>
          </div>
        </div>
      )}
      <div ref={contentRef} className={css.codeContent} data-code-block-content>
        <pre className={css.codePre}>
          <code>
            {lines === undefined
              ? trimmed
              : lines.map((line, index) => (
                <span className={css.codeLine} key={index}>
                  {line}
                  {index < lines.length - 1 ? '\n' : ''}
                </span>
              ))}
          </code>
        </pre>
      </div>
    </div>
  )
}

function markdownComponents(labels: MarkdownLabels): Components {
  return {
    pre: ({ children }) => <>{children}</>,
    code: ({ className, children }) => {
      const text = String(children).replace(/\n$/, '')
      const language = /language-([\w-]+)/.exec(className ?? '')?.[1]
      if (language === undefined && !text.includes('\n')) return <code>{children}</code>
      return (
        <CodeBlock
          code={text}
          lang={language}
          copyLabel={labels.code?.copyLabel ?? '复制'}
          copiedLabel={labels.code?.copiedLabel ?? '已复制'}
          showHeader={language !== undefined}
        />
      )
    },
    table: ({ children }) => (
      <div className={css.tableScroll}>
        <table>{children}</table>
      </div>
    ),
  }
}

/** DSH trajectory markdown body/compact geometry over gaea's existing GFM stack. */
export const MarkdownText = memo(function MarkdownText({
  text,
  labels = {},
  variant = 'body',
}: {
  text: string
  labels?: MarkdownLabels
  variant?: 'body' | 'compact'
}): ReactElement {
  const components = useMemo(() => markdownComponents(labels), [labels])
  return (
    <div
      className={`${css.markdown} ${variant === 'compact' ? css.markdownCompact : ''}`}
      data-markdown-variant={variant === 'compact' ? 'compact' : undefined}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})

/**
 * Trajectory search only needs a plain-text projection. Upstream's regex-free
 * mdast extractor has a large parser dependency; this conservative subset keeps
 * the same searchable content without pulling that parser into the app bundle.
 */
export function extractMarkdownPlainText(
  markdown: string,
  options?: { mode?: 'all' | 'first-line' | 'first-paragraph' },
): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, value => value.replace(/```\w*\n?/g, '').trim())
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
  if (options?.mode === 'first-line') return text.split('\n').find(line => line !== '') ?? ''
  if (options?.mode === 'first-paragraph') return text.split(/\n{2,}/)[0] ?? ''
  return text
}
