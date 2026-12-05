// 侧聊转录里的工具调用块替身：TerminalBlock / ReadBlock / WebBlock / SearchBlock。
// 官方产物把这几个块整个交给宿主画，卡片字段由它自己拼好再传进来（形状见上游
// src/client/sidechat-transcript.ts）。这里按「头行 + 折叠正文 + 复制」的统一卡片画，
// 字段读取保持宽容：缺的字段就不画，不抛错。
import { useState, type ReactElement, type ReactNode } from 'react'
import { ChatCodeBlock } from '../../../components/ChatCodeBlock'
import { StateDot, writeClipboard } from '../../contextui/shim/primitives'

type LabelFn = (...args: never[]) => string
type Labels = Record<string, string | LabelFn | undefined> & Record<string, unknown>

function callLabel(labels: Labels | undefined, key: string, ...args: unknown[]): string | undefined {
  const value = labels?.[key]
  if (typeof value === 'function') {
    try {
      return (value as (...a: unknown[]) => string)(...args)
    } catch {
      return undefined
    }
  }
  return typeof value === 'string' ? value : undefined
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function numOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function CopyButton({ text, copyLabel, copiedLabel }: { text: string; copyLabel?: string; copiedLabel?: string }): ReactElement | null {
  const [copied, setCopied] = useState(false)
  if (text === '') return null
  return (
    <button
      type="button"
      className="dshp-toolblock__copy"
      onClick={() => {
        void writeClipboard(text).then((ok) => {
          if (!ok) return
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1200)
        })
      }}
    >
      {copied ? (copiedLabel ?? copyLabel ?? 'Copied') : (copyLabel ?? 'Copy')}
    </button>
  )
}

/** 超过 maxLines 的输出只留前 maxLines 行，余下行数如实标注。 */
function clampLines(text: string, maxLines: number): { shown: string; hidden: number } {
  const lines = text.split('\n')
  if (!Number.isFinite(maxLines) || lines.length <= maxLines) return { shown: text, hidden: 0 }
  return { shown: lines.slice(0, maxLines).join('\n'), hidden: lines.length - maxLines }
}

export interface TerminalBlockProps {
  command?: string
  output?: string
  running?: boolean
  /** false 时不在头行画运行状态点。 */
  runStateDot?: boolean
  maxLines?: number
  copyText?: string
  cwd?: string
  exitCode?: number
  signal?: string
  labels?: Labels
}

export function TerminalBlock(props: TerminalBlockProps): ReactElement {
  const { command = '', output = '', running = false, runStateDot = true, maxLines = Number.POSITIVE_INFINITY, copyText, cwd, exitCode, signal, labels } = props
  const { shown, hidden } = clampLines(output, maxLines)
  const status = running
    ? callLabel(labels, 'running')
    : signal !== undefined && signal !== ''
      ? callLabel(labels, 'signal', signal)
      : exitCode !== undefined
        ? callLabel(labels, 'exitCode', exitCode)
        : callLabel(labels, 'noExitCode')
  const commandLine = callLabel(labels, 'commandLine', command) ?? (command === '' ? '' : `$ ${command}`)
  return (
    <div className={`dshp-toolblock dshp-terminal${running ? ' is-running' : ''}`}>
      <div className="dshp-toolblock__head">
        {runStateDot && <StateDot size={6} state={running ? 'ongoing' : exitCode !== undefined && exitCode !== 0 ? 'failed' : 'done'} />}
        {commandLine !== '' && commandLine !== undefined && <span className="dshp-toolblock__title">{commandLine}</span>}
        {(cwd !== undefined || status !== undefined) && (
          <span className="dshp-toolblock__meta">{[cwd, status].filter((part) => part !== undefined && part !== '').join(' · ')}</span>
        )}
        <CopyButton text={copyText ?? command} copyLabel={callLabel(labels, 'copy')} copiedLabel={callLabel(labels, 'copied')} />
      </div>
      {shown === ''
        ? (running ? callLabel(labels, 'running') : callLabel(labels, 'noOutput')) !== undefined && (
            <div className="dshp-toolblock__empty">{running ? callLabel(labels, 'running') : callLabel(labels, 'noOutput')}</div>
          )
        : <pre className="dshp-terminal__out">{shown}{hidden > 0 ? `\n… +${hidden}` : ''}</pre>}
    </div>
  )
}

export interface ReadBlockProps {
  label?: string
  lines?: string
  totalLines?: number
  lang?: string
  labels?: Labels
}

export function ReadBlock(props: ReadBlockProps): ReactElement {
  const { label = '', lines = '', totalLines, lang, labels } = props
  const shownLines = lines === '' ? 0 : lines.split('\n').length
  const window = callLabel(labels, 'window', shownLines, totalLines ?? shownLines)
  return (
    <div className="dshp-toolblock dshp-readblock">
      <div className="dshp-toolblock__head">
        <span className="dshp-toolblock__title">{label}</span>
        {window !== undefined && <span className="dshp-toolblock__meta">{window}</span>}
        <CopyButton text={lines} copyLabel={callLabel(labels, 'copy')} copiedLabel={callLabel(labels, 'copied')} />
      </div>
      {lines !== '' && <ChatCodeBlock language={lang} text={lines} />}
    </div>
  )
}

interface WebSource { title?: unknown; url?: unknown }

/** 联网检索 / 抓取块：sources 列表 + 答案，或 url + 状态码 + 正文摘录。 */
export function WebBlock(props: Record<string, unknown> & { labels?: Labels; children?: ReactNode }): ReactElement {
  const { labels } = props
  const sources = Array.isArray(props.sources) ? (props.sources as WebSource[]) : []
  const answer = textOf(props.answer)
  const content = textOf(props.content ?? props.markdown ?? props.text)
  const statusCode = numOf(props.statusCode)
  const body = (
    <>
      {sources.length > 0 && (
        <ul className="dshp-toolblock__list">
          {sources.map((source, index) => {
            const url = textOf(source.url)
            return (
              <li key={`${url}-${index}`}>
                {url === ''
                  ? textOf(source.title) || url
                  : <a href={url} target="_blank" rel="noreferrer">{textOf(source.title) || url}</a>}
              </li>
            )
          })}
        </ul>
      )}
      {answer !== '' && <div className="dshp-toolblock__answer">{answer}</div>}
      {content !== '' && <pre className="dshp-toolblock__pre">{content}</pre>}
      {sources.length === 0 && answer === '' && content === '' && (
        <div className="dshp-toolblock__empty">{callLabel(labels, 'noResults') ?? ''}</div>
      )}
      {props.truncated === true && callLabel(labels, 'contentTruncated') !== undefined && (
        <div className="dshp-toolblock__meta">{callLabel(labels, 'contentTruncated')}</div>
      )}
    </>
  )
  return (
    <div className="dshp-toolblock dshp-webblock">
      <div className="dshp-toolblock__head">
        {textOf(props.url) !== '' && (
          <a className="dshp-toolblock__title" href={textOf(props.url)} target="_blank" rel="noreferrer">{textOf(props.url)}</a>
        )}
        {statusCode !== undefined && <span className="dshp-toolblock__meta">{callLabel(labels, 'http') ?? 'HTTP'} {statusCode}</span>}
      </div>
      {body}
    </div>
  )
}

/** 文件检索块：查询词 + 命中文件列表。 */
export function SearchBlock(props: Record<string, unknown> & { labels?: Labels }): ReactElement {
  const { labels } = props
  const paths = Array.isArray(props.paths) ? (props.paths as unknown[]) : []
  const matches = Array.isArray(props.matches) ? (props.matches as unknown[]) : []
  const query = textOf(props.query ?? props.pattern)
  const rows = matches.length > 0 ? matches : paths
  return (
    <div className="dshp-toolblock dshp-searchblock">
      <div className="dshp-toolblock__head">
        {query !== '' && <span className="dshp-toolblock__title">{query}</span>}
        <span className="dshp-toolblock__meta">
          {matches.length > 0
            ? callLabel(labels, 'matchesSummary', rows.length, numOf(props.total) ?? rows.length, paths.length, props.truncated === true)
            : callLabel(labels, 'pathsSummary', paths.length, numOf(props.total) ?? paths.length, props.truncated === true)}
        </span>
      </div>
      {rows.length === 0
        ? <div className="dshp-toolblock__empty">{callLabel(labels, 'noResults') ?? ''}</div>
        : (
            <ul className="dshp-toolblock__list">
              {rows.map((row, index) => (
                <li key={index}>
                  {typeof row === 'string'
                    ? row
                    : (() => {
                        const entry = row as Record<string, unknown>
                        const preview = textOf(entry.preview ?? entry.text)
                        return (
                          <>
                            {textOf(entry.path) || textOf(entry.file) || textOf(entry.name)}
                            {preview !== '' && <pre className="dshp-toolblock__pre">{preview}</pre>}
                          </>
                        )
                      })()}
                </li>
              ))}
            </ul>
          )}
    </div>
  )
}
