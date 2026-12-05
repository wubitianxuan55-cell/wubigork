// Markdown 渲染替身：MarkdownDelegateProvider + MarkdownText。
// dsh-better-sidebar 官方产物把侧聊转录、编辑器里的 Markdown 预览、提交详情都交给宿主的
// MarkdownText 画。基础替身里它只是 <pre> 兜底，这里用 gaea 自己的 Markdown 管线
// （与 components/MarkdownContent 同一套插件与代码块）做真渲染。
// props 面照上游真实用法：text / pathImages（本地图片词表）/ labels / fileMentions / streaming。
import {
  createContext,
  memo,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { ChatCodeBlock } from '../../../components/ChatCodeBlock'
import { CopyableTable } from '../../../components/CopyableTable'
import { ensureKatexCss, hasMathContent, normalizeMath } from '../../lib/mathText'
import { extractFence } from '../../../genui/markdownFence'

/** 宿主给 Markdown 里文件链接的出口：点了相对路径的链接，由 owner 决定在哪打开。 */
interface MarkdownDelegate {
  openFile?: (path: string) => void
}

const MarkdownDelegateContext = createContext<MarkdownDelegate>({})

export function MarkdownDelegateProvider(props: { openFile?: (path: string) => void; children?: ReactNode }): ReactElement {
  const delegate = useContext(MarkdownDelegateContext)
  const value = { ...delegate, ...(props.openFile === undefined ? {} : { openFile: props.openFile }) }
  return <MarkdownDelegateContext.Provider value={value}>{props.children}</MarkdownDelegateContext.Provider>
}

/** 本地图片词表：把文档里写的相对 / 本地目的地映射成可显示的绝对 URL；返回 undefined 即不认。 */
export interface MarkdownPathImages {
  resolve(destination: string): string | undefined
}

/** 文件引用词表：把链接目的地认成「可在侧栏打开的文件」。 */
export interface MarkdownFileMentions {
  resolve(value: string): { open: () => void; label?: string; title?: string } | undefined
}

export interface MarkdownTextProps {
  text: string
  pathImages?: MarkdownPathImages
  labels?: Record<string, unknown>
  fileMentions?: MarkdownFileMentions
  streaming?: boolean
  className?: string
}

function isRemoteUrl(value: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(value)
}

function MarkdownLink({ href, children, delegate, fileMentions }: {
  href?: string
  children?: ReactNode
  delegate: MarkdownDelegate
  fileMentions?: MarkdownFileMentions
}): ReactElement {
  if (href === undefined || href === '' || href.startsWith('#')) {
    return <a href={href}>{children}</a>
  }
  if (isRemoteUrl(href)) {
    const external = /^https?:/i.test(href)
    return external
      ? <a href={href} target="_blank" rel="noreferrer">{children}</a>
      : <a href={href}>{children}</a>
  }
  const mention = fileMentions?.resolve(href)
  if (mention !== undefined) {
    return (
      <button type="button" className="dshp-md-mention" title={mention.title ?? href} onClick={() => mention.open()}>
        {mention.label ?? children}
      </button>
    )
  }
  // 相对文件路径：可能带 #L12 行号后缀，交给 owner 的 openFile；没有出口就保持原样不可点。
  const filePath = href.replace(/#L\d+(?:-L\d+)?$/, '')
  if (delegate.openFile === undefined || filePath === '') {
    return <a href={href}>{children}</a>
  }
  return (
    <a
      href={href}
      className="dshp-md-file"
      onClick={(event) => {
        event.preventDefault()
        delegate.openFile?.(href)
      }}
    >
      {children}
    </a>
  )
}

function buildComponents(delegate: MarkdownDelegate, pathImages?: MarkdownPathImages, fileMentions?: MarkdownFileMentions): Components {
  return {
    pre: ({ children }) => (children !== undefined && children !== null ? <>{children}</> : <pre />),
    code: ({ className, children }) => {
      const { text, lang, isBlock } = extractFence(className, children)
      if (isBlock) return <ChatCodeBlock language={lang} text={text} />
      return <code className={className}>{children}</code>
    },
    table: ({ children }) => <CopyableTable>{children}</CopyableTable>,
    img: ({ src, alt, title }) => {
      const source = typeof src === 'string' ? src : ''
      if (source === '') return <span>{alt}</span>
      const resolved = isRemoteUrl(source) ? source : pathImages?.resolve(source)
      if (resolved === undefined) return <span className="dshp-md-image-missing">{alt ?? ''}</span>
      return <img src={resolved} alt={alt ?? ''} title={title} loading="lazy" />
    },
    a: ({ href, children }) => <MarkdownLink href={href} delegate={delegate} fileMentions={fileMentions}>{children}</MarkdownLink>,
  }
}

/** 与 components/MarkdownContent 同一套插件：GFM + 数学公式 + KaTeX，不做原始 HTML 解析。 */
export const MarkdownText = memo(function MarkdownText(props: MarkdownTextProps): ReactElement {
  const { text, pathImages, fileMentions, streaming, className } = props
  const delegate = useContext(MarkdownDelegateContext)
  // components 对象按依赖缓存：引用稳定才不会让 ReactMarkdown 每次重渲染整棵树。
  const components = useMemo(() => buildComponents(delegate, pathImages, fileMentions), [delegate, pathImages, fileMentions])
  if (hasMathContent(text)) ensureKatexCss()
  return (
    <div
      className={`md-content dshp-md${streaming ? ' is-streaming' : ''}${className === undefined ? '' : ` ${className}`}`}
      aria-busy={streaming === true || undefined}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
        urlTransform={(url) => (/^data:image\//i.test(url) ? url : defaultUrlTransform(url))}
      >
        {normalizeMath(text)}
      </ReactMarkdown>
      {streaming === true && <span className="dshp-md-cursor" aria-hidden="true" />}
    </div>
  )
})
