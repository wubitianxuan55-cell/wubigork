// _shared/client/illustrations.tsx — 「插图」共享视图。
//
// 文学库「插图」页签、会话右栏「插图」页签、阅读页「本章插图」共用这一份：各面板
// 的 esbuild 各打各的包，相对路径引入即并入（不另出包、不进 node_modules）。
//
// 数据面（文学旁车 /gaea/wapi，宿主代理）：
//   GET  /gallery?book=                 图册 + 挂接目标（章节/定稿）
//   GET  /chapter-images?book=&chapter= 章节关联视图（声明优先，自动配对兜底）
//   GET  /image?book=&rel=              图片字节
//   POST /illustration/bind             {book, chapter, rels}  整表替换章节的插图声明
//   POST /illustration/save             {book, number, name, dataUrl}  存进 <书>/插图/
// 出图走绘梦宿主 RPC（POST /api/gaea-dream），与绘梦面板、会话 image_gen 共用作业位。
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import {
  Button,
  IconCloseOutlineRegular,
  IconCopyOutlineRegular,
  IconLinkOutlineRegular,
  IconRefreshOutlineRegular,
  IconScreenshotOutlineRegular,
  IconSparkleRegular,
  IconTrashOutlineRegular,
  IconUploadOutlineRegular,
  IconWarningTriangleOutlineRegular,
  ImageLightbox,
  Input,
} from '@deepseek-ai/dsh-client-ui-primitives'

// 2026-12-19 审计：下面这些只有本文件用（wenxue/sidepanel 只引 IllustrationsView、
// ChapterImagesStrip、IllustrationIcon、shelfBooks），不再外抛。
const WENXUE_API = '/gaea/wapi'
const DREAM_API = '/api/gaea-dream'
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024

export interface IllustrationItem {
  rel: string
  name: string
  source: string
  size: number
  modTime: number
  chapter: number
}

export interface IllustrationTarget {
  path: string
  name: string
  number: number
  title: string
  stage: string
}

export interface IllustrationPayload {
  ok: boolean
  book: string
  images: IllustrationItem[]
  chapters: IllustrationTarget[]
}

export interface ChapterImage {
  rel: string
  name: string
  source: string
}

export interface ChapterImagesPayload {
  ok: boolean
  chapter: string
  images: ChapterImage[]
  declare: number
  auto: number
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function wapi<T = any>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(WENXUE_API + path, options)
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload as T
}

function postJSON<T = any>(path: string, body: unknown): Promise<T> {
  return wapi<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

const illustrationUrl = (book: string, rel: string, version?: number) =>
  `${WENXUE_API}/image?book=${encodeURIComponent(book)}&rel=${encodeURIComponent(rel)}${version ? `&v=${version}` : ''}`

const fetchChapterImages = (book: string, chapter: string) =>
  wapi<ChapterImagesPayload>(`/chapter-images?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}`)

const bindIllustrations = (book: string, chapter: string, rels: string[]) =>
  postJSON<ChapterImagesPayload>('/illustration/bind', { book, chapter, rels })

const saveIllustration = (input: { book: string; number: number; name: string; dataUrl: string }) =>
  postJSON<{ ok: boolean; rel: string }>('/illustration/save', input)

/** 书库根下的书（名 + 路径）：右栏按会话工作区认书用。 */
export async function shelfBooks(): Promise<Array<{ name: string; path: string }>> {
  const payload = await wapi<{ books: Array<{ name: string; path: string }> | null }>('/shelf')
  return payload.books || []
}

async function dreamCall<T = any>(endpoint: string, payload?: unknown): Promise<T> {
  const response = await fetch(DREAM_API, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload || {} }),
  })
  const doc = await response.json().catch(() => ({ ok: false }))
  if (!response.ok || !doc.ok) {
    const detail = doc && doc.error && typeof doc.error.message === 'string' ? doc.error.message : `HTTP ${response.status}`
    throw new Error(detail)
  }
  return doc.value as T
}

async function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(blob)
  })
}

function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '—'
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

function fmtDate(seconds: number): string {
  if (!seconds) return ''
  const date = new Date(seconds * 1000)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const chapterLabel = (target: IllustrationTarget) =>
  `${target.number > 0 ? `第 ${target.number} 章` : '未编号'} ${target.title || target.name}（${target.stage}）`

const ILLUSTRATION_CSS = `
.gil-root {
  --gil-line: var(--dsw-alias-border-l2);
  --gil-line-strong: var(--dsw-alias-border-l4);
  --gil-panel: var(--dsw-alias-bg-layer-1);
  --gil-panel-2: var(--dsw-alias-bg-layer-2);
  --gil-text: var(--dsw-alias-label-primary);
  --gil-secondary: var(--dsw-alias-label-secondary);
  --gil-muted: var(--dsw-alias-label-tertiary);
  --gil-accent: var(--dsw-alias-state-business-primary);
  --gil-accent-soft: color-mix(in srgb, var(--gil-accent) 10%, transparent);
  --gil-warn: var(--dsw-alias-state-warn-primary);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--gil-text);
  font-size: 13px;
  line-height: 1.5;
}
.gil-root *, .gil-root *::before, .gil-root *::after { box-sizing: border-box; }
.gil-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--gil-line); flex: none; }
.gil-root.is-compact .gil-toolbar { padding: 8px 10px; }
.gil-chips { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--gil-line); border-radius: 10px; background: var(--gil-panel); }
.gil-chip { appearance: none; border: 0; background: transparent; color: var(--gil-secondary); font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
.gil-chip:hover { color: var(--gil-text); }
.gil-chip[aria-pressed="true"] { background: var(--gil-accent-soft); color: var(--gil-accent); font-weight: 600; }
.gil-select, .gil-input { height: 28px; border: 1px solid var(--gil-line); border-radius: 8px; background: var(--gil-panel); color: var(--gil-text); font: inherit; font-size: 12px; padding: 0 8px; max-width: 220px; }
.gil-select:focus, .gil-input:focus { outline: 2px solid var(--gil-accent-soft); border-color: var(--gil-accent); }
.gil-spacer { flex: 1 1 auto; }
.gil-notice { flex: none; padding: 6px 14px; font-size: 12px; color: var(--gil-secondary); border-bottom: 1px solid var(--gil-line); }
.gil-notice.is-error { color: var(--gil-warn); }
.gil-grid { flex: 1 1 auto; min-height: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 10px; padding: 12px 14px; align-content: start; }
.gil-root.is-compact .gil-grid { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; padding: 10px; }
.gil-grid.is-dropping { outline: 2px dashed var(--gil-accent); outline-offset: -8px; background: var(--gil-accent-soft); }
.gil-card { position: relative; border: 1px solid var(--gil-line); border-radius: 12px; background: var(--gil-panel); overflow: hidden; display: flex; flex-direction: column; }
.gil-card:hover { border-color: var(--gil-line-strong); }
.gil-card-open { appearance: none; border: 0; background: transparent; padding: 0; display: flex; flex-direction: column; cursor: zoom-in; text-align: left; font: inherit; color: inherit; min-width: 0; flex: 1 1 auto; }
.gil-thumb { display: block; width: 100%; aspect-ratio: 4 / 3; background: var(--gil-panel-2); overflow: hidden; }
.gil-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gil-root.is-compact .gil-thumb { aspect-ratio: 1 / 1; }
.gil-card-meta { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px 9px; min-width: 0; }
.gil-card-name { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gil-card-sub { font-size: 11px; color: var(--gil-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gil-badge { display: inline-block; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gil-accent-soft); color: var(--gil-accent); margin-right: 4px; vertical-align: 1px; }
.gil-badge.is-auto { background: color-mix(in srgb, var(--gil-muted) 16%, transparent); color: var(--gil-secondary); }
.gil-card-tools { position: absolute; top: 6px; right: 6px; display: flex; gap: 4px; opacity: 0; transition: opacity .12s ease; }
.gil-card:hover .gil-card-tools, .gil-card:focus-within .gil-card-tools { opacity: 1; }
.gil-tool { appearance: none; width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--gil-line); border-radius: 8px; background: color-mix(in srgb, var(--gil-panel) 88%, transparent); color: var(--gil-text); cursor: pointer; padding: 0; }
.gil-tool:hover { border-color: var(--gil-accent); color: var(--gil-accent); }
.gil-tool:disabled { opacity: .5; cursor: default; }
.gil-empty { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px 18px; text-align: center; color: var(--gil-secondary); }
.gil-empty strong { font-size: 14px; color: var(--gil-text); }
.gil-empty p { margin: 0; font-size: 12px; max-width: 420px; }
.gil-overlay { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center; padding: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); }
.gil-sheet { width: min(440px, 100%); max-height: 100%; overflow: auto; border: 1px solid var(--gil-line-strong); border-radius: 14px; background: var(--gil-panel); box-shadow: var(--dsw-elevation-prominent); padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
.gil-sheet-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gil-sheet-head strong { font-size: 14px; }
.gil-sheet label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--gil-secondary); }
.gil-sheet textarea { min-height: 84px; resize: vertical; border: 1px solid var(--gil-line); border-radius: 8px; background: var(--gil-panel-2); color: var(--gil-text); font: inherit; font-size: 13px; padding: 8px 10px; }
.gil-sheet textarea:focus { outline: 2px solid var(--gil-accent-soft); border-color: var(--gil-accent); }
.gil-sheet .gil-select, .gil-sheet .gil-input { max-width: none; width: 100%; height: 30px; }
.gil-sheet-row { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.gil-hint { margin: 0; font-size: 12px; color: var(--gil-muted); }
.gil-hint.is-error { color: var(--gil-warn); }
.gil-strip { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0 2px; scrollbar-width: thin; }
.gil-strip *, .gil-strip *::before, .gil-strip *::after { box-sizing: border-box; }
.gil-strip-item { flex: none; width: 120px; border: 1px solid var(--gil-line); border-radius: 10px; overflow: hidden; background: var(--gil-panel); }
.gil-strip-item button { appearance: none; border: 0; padding: 0; background: transparent; cursor: zoom-in; display: block; width: 100%; }
.gil-strip-item img { width: 100%; height: 78px; object-fit: cover; display: block; background: var(--gil-panel-2); }
.gil-strip-item span { display: block; padding: 4px 6px 5px; font-size: 11px; color: var(--gil-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.gil-spin { animation: gil-spin 1s linear infinite; }
@keyframes gil-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .gil-root *, .gil-root *::before, .gil-root *::after { animation: none !important; transition: none !important; }
}
`

function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  return <ImageLightbox src={src} alt={alt} labels={{ dialog: '插图预览', close: '关闭预览' }} onClose={onClose} />
}

/**
 * 挂接面板：把一张图挂到某一章 / 从某一章撤下。
 * 声明写在章节文件头 front-matter 的「插图:」清单里（整表替换，这里先读现状再增删）。
 */
function Binder({ book, item, targets, onDone, onClose }: {
  book: string
  item: IllustrationItem
  targets: IllustrationTarget[]
  onDone: (message: string) => void
  onClose: () => void
}) {
  // 下拉列全部章节文件；默认落在与图片同号的那一章上
  const all = targets
  const [path, setPath] = useState(() => {
    const same = targets.find((target) => item.chapter > 0 && target.number === item.chapter)
    return (same || targets[0])?.path || ''
  })
  const [view, setView] = useState<ChapterImagesPayload | null>(null)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'busy' | 'failed'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!path) { setView(null); return }
    let alive = true
    setPhase('loading')
    fetchChapterImages(book, path)
      .then((payload) => { if (alive) { setView(payload); setPhase('idle') } })
      .catch((reason) => { if (alive) { setError(messageOf(reason)); setPhase('failed') } })
    return () => { alive = false }
  }, [book, path])

  const declared = view ? view.images.filter((image) => image.source === 'front-matter').map((image) => image.rel) : []
  const attached = declared.includes(item.rel)

  const apply = async (include: boolean) => {
    setPhase('busy')
    setError('')
    try {
      const next = include ? declared.filter((rel) => rel !== item.rel).concat(item.rel) : declared.filter((rel) => rel !== item.rel)
      await bindIllustrations(book, path, next)
      // 图册刷新后章节列表可能已变，find 可能落空——不用非空断言，落空退回路径名（2026-12-19 审计）。
      const target = all.find((t) => t.path === path)
      const place = target ? chapterLabel(target) : path
      onDone(include ? `已挂到 ${place}` : `已从 ${place} 撤下`)
    } catch (reason) {
      setError(messageOf(reason))
      setPhase('idle')
    }
  }

  if (!all.length) {
    return (
      <div className="gil-overlay" role="dialog" aria-label="挂到章节">
        <div className="gil-sheet">
          <div className="gil-sheet-head"><strong>挂到章节</strong><button type="button" className="gil-tool" aria-label="关闭" onClick={onClose}><IconCloseOutlineRegular size={14} /></button></div>
          <p className="gil-hint">这本书的「章节」「定稿」目录里还没有章节文件，没处可挂。</p>
        </div>
      </div>
    )
  }

  return (
    <div className="gil-overlay" role="dialog" aria-label="挂到章节">
      <div className="gil-sheet">
        <div className="gil-sheet-head"><strong>挂到章节</strong><button type="button" className="gil-tool" aria-label="关闭" onClick={onClose}><IconCloseOutlineRegular size={14} /></button></div>
        <label>挂到哪一章
          <select className="gil-select" value={path} onChange={(event) => setPath(event.target.value)}>
            {all.map((target) => <option value={target.path} key={target.path}>{chapterLabel(target)}</option>)}
          </select>
        </label>
        <p className="gil-hint">
          {phase === 'loading' && '正在读取这一章的插图声明…'}
          {phase !== 'loading' && view && (view.declare > 0 || view.auto > 0
            ? `这一章现在：声明 ${view.declare} 张${view.auto ? ` + 文件名自动配对 ${view.auto} 张` : ''}。`
            : '这一章现在没有配图。')}
          {item.chapter > 0 ? ` 文件名自带「第 ${item.chapter} 章」，已自动配对，无需再挂。` : ''}
        </p>
        {error && <p className="gil-hint is-error" role="alert">{error}</p>}
        <div className="gil-sheet-row">
          <Button size="sm" variant="outline" onClick={onClose}>取消</Button>
          {attached
            ? <Button size="sm" variant="outline" icon={<IconTrashOutlineRegular size={13} />} disabled={phase === 'busy'} onClick={() => void apply(false)}>从这一章撤下</Button>
            : <Button size="sm" variant="outline" icon={<IconLinkOutlineRegular size={13} />} disabled={phase !== 'idle'} onClick={() => void apply(true)}>挂到这一章</Button>}
        </div>
      </div>
    </div>
  )
}

/** 生成面板：提示词 → 绘梦引擎 → 存进 <书>/插图/（给了章号就带「第N章-」前缀）。 */
function Generator({ book, chapter, onDone, onClose }: {
  book: string
  chapter: number
  onDone: (message: string) => void
  onClose: () => void
}) {
  const [prompt, setPrompt] = useState('')
  const [name, setName] = useState('')
  const [size, setSize] = useState('1024x1024')
  const [phase, setPhase] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [engine, setEngine] = useState('')

  useEffect(() => {
    let alive = true
    dreamCall<{ binding: { engine?: string; model?: string } }>('getBinding')
      .then((value) => { if (alive) setEngine(`${value.binding?.engine || ''} / ${value.binding?.model || ''}`.replace(/^ \/ /, '未绑定')) })
      .catch((reason) => { if (alive) setEngine(`不可用：${messageOf(reason)}`) })
    return () => { alive = false }
  }, [])

  const run = async () => {
    const text = prompt.trim()
    if (!text) return
    setPhase('busy')
    setError('')
    try {
      const out = await dreamCall<{ assets: Array<{ id: string }>; binding: { engine: string; model: string } }>('generate', { prompt: text, count: 1, size })
      const asset = out.assets && out.assets[0]
      if (!asset) throw new Error('引擎没有返回图片')
      const response = await fetch(`${DREAM_API}?asset=${encodeURIComponent(asset.id)}`)
      if (!response.ok) throw new Error(`取图失败（HTTP ${response.status}）`)
      const dataUrl = await readDataUrl(await response.blob())
      const stem = name.trim() || text.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24) || '插图'
      await saveIllustration({ book, number: chapter || 0, name: stem, dataUrl })
      // 老宿主的 generate 回执可能没有 binding——可选用法，不因它炸掉成功提示（2026-12-19 审计）。
      onDone(`已生成并存进「插图/」（${out.binding?.engine || '?'} / ${out.binding?.model || '?'}）`)
    } catch (reason) {
      setError(messageOf(reason))
      setPhase('idle')
    }
  }

  return (
    <div className="gil-overlay" role="dialog" aria-label="生成插图">
      <div className="gil-sheet">
        <div className="gil-sheet-head"><strong>生成插图</strong><button type="button" className="gil-tool" aria-label="关闭" onClick={onClose}><IconCloseOutlineRegular size={14} /></button></div>
        <label>画面描述
          <textarea value={prompt} placeholder="主体、构图、风格、光线。例：雨后桔园，晨雾，水彩插画风格，柔和侧光" onChange={(event) => setPrompt(event.target.value)} />
        </label>
        <label>文件名（可选）
          <input className="gil-input" value={name} placeholder={chapter > 0 ? `不给则取描述前几个字；落盘自动带「第 ${chapter} 章」前缀` : '不给则取描述前几个字'} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>画幅
          <select className="gil-select" value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="1024x1024">方形 1024×1024</option>
            <option value="1024x1792">竖版 1024×1792</option>
            <option value="1792x1024">横版 1792×1024</option>
          </select>
        </label>
        <p className="gil-hint">引擎：{engine || '正在读取生图绑定…'}。与绘梦面板、会话 image_gen 共用一个作业位，那边正在出图时这里会排队被拒。</p>
        {error && <p className="gil-hint is-error" role="alert">{error}</p>}
        <div className="gil-sheet-row">
          <Button size="sm" variant="outline" onClick={onClose} disabled={phase === 'busy'}>取消</Button>
          <Button size="sm" variant="outline" icon={<IconSparkleRegular size={13} />} disabled={phase === 'busy' || !prompt.trim()} onClick={() => void run()}>
            {phase === 'busy' ? '生成中…' : '生成'}
          </Button>
        </div>
      </div>
    </div>
  )
}

export interface IllustrationsViewProps {
  /** 书名（书库根下的目录名）或书目录绝对路径；空=未选书。 */
  book: string
  /** 右栏窄版。 */
  compact?: boolean
  /** 外部固定的章号（>0 生效）；不给则用视图自己的章下拉。 */
  chapter?: number
  refreshKey?: number
  /** 可选的书清单：给了就在工具条放书下拉（右栏按会话认书）。 */
  books?: Array<{ name: string; path: string }>
  onBookChange?: (book: string) => void
}

export function IllustrationsView({ book, compact = false, chapter: fixedChapter = 0, refreshKey = 0, books, onBookChange }: IllustrationsViewProps) {
  const [data, setData] = useState<IllustrationPayload | null>(null)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [source, setSource] = useState<'all' | 'uploads' | 'workspace'>('all')
  const [chapterPick, setChapterPick] = useState(0)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [lightbox, setLightbox] = useState<IllustrationItem | null>(null)
  const [binder, setBinder] = useState<IllustrationItem | null>(null)
  const [generator, setGenerator] = useState(false)
  const [dropping, setDropping] = useState(false)
  const uploadRef = useRef<HTMLInputElement | null>(null)
  const noticeTimer = useRef(0)

  const load = useCallback(async () => {
    if (!book) { setData(null); setPhase('idle'); return }
    setPhase('loading')
    setError('')
    try {
      setData(await wapi<IllustrationPayload>(`/gallery?book=${encodeURIComponent(book)}`))
      setPhase('ready')
    } catch (reason) {
      setError(messageOf(reason))
      setPhase('failed')
    }
  }, [book])

  useEffect(() => { void load() }, [load, refreshKey])
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])
  useEffect(() => { setChapterPick(0); setQuery(''); setBinder(null); setLightbox(null) }, [book])

  const chapter = fixedChapter > 0 ? fixedChapter : chapterPick
  const chapterOptions = useMemo(() => {
    const numbers = new Set<number>()
    for (const item of data?.images || []) if (item.chapter > 0) numbers.add(item.chapter)
    for (const target of data?.chapters || []) if (target.number > 0) numbers.add(target.number)
    return Array.from(numbers).sort((a, b) => a - b)
  }, [data])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (data?.images || []).filter((item) => {
      if (source === 'uploads' && item.source !== 'uploads') return false
      if (source === 'workspace' && item.source === 'uploads') return false
      if (chapter > 0 && item.chapter !== chapter) return false
      if (needle && !`${item.name} ${item.rel}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [data, source, chapter, query])

  const flash = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 5000)
  }

  const copyPath = async (rel: string) => {
    try {
      await navigator.clipboard.writeText(rel)
      flash(`已复制：${rel}`)
    } catch {
      flash(`复制失败，路径是：${rel}`)
    }
  }

  const store = async (dataUrl: string, name: string) => {
    await saveIllustration({ book, number: chapter || 0, name, dataUrl })
  }

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((file) => /^image\//.test(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name))
    if (!list.length) { flash('只收 png / jpg / webp / gif'); return }
    const tooBig = list.filter((file) => file.size > MAX_UPLOAD_BYTES)
    if (tooBig.length) { flash(`超过 12MB 的已跳过：${tooBig.map((file) => file.name).join('、')}`); return }
    setBusy(true)
    try {
      for (const file of list) {
        const dataUrl = await readDataUrl(file)
        const stem = file.name.replace(/\.[^.]+$/, '').trim() || '插图'
        await store(dataUrl, stem)
      }
      await load()
      flash(`已存入「插图/」${list.length} 张${chapter > 0 ? `，带「第 ${chapter} 章」前缀` : ''}`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDropping(false)
    if (event.dataTransfer.files && event.dataTransfer.files.length) void upload(event.dataTransfer.files)
  }

  return (
    <div className={`gil-root${compact ? ' is-compact' : ''}`}>
      <style>{ILLUSTRATION_CSS}</style>
      <div className="gil-toolbar">
        {books && books.length > 0 && onBookChange && (
          <select className="gil-select" value={book} aria-label="选择作品" onChange={(event) => onBookChange(event.target.value)}>
            {!book && <option value="">选择作品</option>}
            {books.map((row) => <option value={row.name} key={row.name}>{row.name}</option>)}
          </select>
        )}
        <div className="gil-chips" role="group" aria-label="图片来源">
          <button type="button" className="gil-chip" aria-pressed={source === 'all'} onClick={() => setSource('all')}>全部</button>
          <button type="button" className="gil-chip" aria-pressed={source === 'uploads'} onClick={() => setSource('uploads')}>生成</button>
          <button type="button" className="gil-chip" aria-pressed={source === 'workspace'} onClick={() => setSource('workspace')}>其他</button>
        </div>
        {fixedChapter <= 0 && (
          <select className="gil-select" value={chapterPick} aria-label="按章节筛选" onChange={(event) => setChapterPick(Number(event.target.value) || 0)}>
            <option value={0}>全部章节</option>
            {chapterOptions.map((n) => <option value={n} key={n}>第 {n} 章</option>)}
          </select>
        )}
        <Input
          value={query}
          placeholder="搜文件名"
          aria-label="搜文件名"
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="gil-spacer" />
        <input
          ref={uploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(event) => { if (event.target.files) void upload(event.target.files); event.target.value = '' }}
        />
        <Button size="sm" variant="outline" icon={<IconUploadOutlineRegular size={13} />} disabled={!book || busy} onClick={() => uploadRef.current?.click()} title="上传图片，存进书的「插图/」目录">上传</Button>
        <Button size="sm" variant="outline" icon={<IconSparkleRegular size={13} />} disabled={!book || busy} onClick={() => setGenerator(true)} title="用绘梦的引擎生成一张，存进书的「插图/」目录">生成</Button>
        <Button size="sm" variant="ghost" icon={<IconRefreshOutlineRegular size={13} className={phase === 'loading' ? 'gil-spin' : undefined} />} disabled={phase === 'loading'} onClick={() => void load()} aria-label="刷新图册" title="刷新" />
      </div>
      {(notice || error) && (
        <div className={`gil-notice${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>
      )}
      <div
        className={`gil-grid${dropping ? ' is-dropping' : ''}`}
        onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDropping(true) } }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
      >
        {phase === 'loading' && !data && <p className="gil-hint">正在读取图册…</p>}
        {phase === 'failed' && (
          <div className="gil-empty" role="alert">
            <IconWarningTriangleOutlineRegular size={18} />
            <strong>图册读取失败</strong>
            {/* 旁车还是旧版本时（没有 /gallery 路由）宿主回 404：面板包热重载了、守护进程没换新 */}
            <p>{/HTTP 404/.test(error) ? '文学旁车还是旧版本（没有插图路由）。重启 V5（start-v5-web.ps1）后生效。' : error}</p>
          </div>
        )}
        {phase === 'idle' && <div className="gil-empty"><strong>先选一本书</strong><p>插图按书归档：会话工作区是哪本书，图册就是哪本书的。</p></div>}
        {phase === 'ready' && !visible.length && (
          <div className="gil-empty" role="status">
            <IconScreenshotOutlineRegular size={18} />
            <strong>{data && data.images.length ? '没有符合筛选的图' : '这本书还没有插图'}</strong>
            <p>{data && data.images.length ? '换一个来源或章号试试。' : '让会话用 image_gen 出图（文件名带「第N章」即自动配对），或在这里上传、生成。'}</p>
          </div>
        )}
        {visible.map((item) => (
          <div className="gil-card" key={item.rel}>
            <button type="button" className="gil-card-open" onClick={() => setLightbox(item)} title={item.rel}>
              <span className="gil-thumb"><img src={illustrationUrl(book, item.rel, item.modTime)} alt={item.name} loading="lazy" /></span>
              <span className="gil-card-meta">
                <span className="gil-card-name">{item.name}</span>
                <span className="gil-card-sub">
                  <span className={`gil-badge${item.source === 'uploads' ? '' : ' is-auto'}`}>{item.source === 'uploads' ? '生成' : '其他'}</span>
                  {item.chapter > 0 ? `第 ${item.chapter} 章 · ` : ''}{fmtBytes(item.size)}
                </span>
              </span>
            </button>
            <span className="gil-card-tools">
              <button type="button" className="gil-tool" aria-label="挂到章节" title="挂到章节" disabled={!(data?.chapters.length)} onClick={() => setBinder(item)}><IconLinkOutlineRegular size={14} /></button>
              <button type="button" className="gil-tool" aria-label="复制路径" title="复制路径" onClick={() => void copyPath(item.rel)}><IconCopyOutlineRegular size={14} /></button>
            </span>
          </div>
        ))}
      </div>
      {lightbox && <Lightbox src={illustrationUrl(book, lightbox.rel, lightbox.modTime)} alt={lightbox.name} onClose={() => setLightbox(null)} />}
      {binder && data && (
        <Binder
          book={book}
          item={binder}
          targets={data.chapters}
          onClose={() => setBinder(null)}
          onDone={(message) => { setBinder(null); flash(message); void load() }}
        />
      )}
      {generator && (
        <Generator
          book={book}
          chapter={chapter}
          onClose={() => setGenerator(false)}
          onDone={(message) => { setGenerator(false); flash(message); void load() }}
        />
      )}
    </div>
  )
}

/** 「本章插图」横条：阅读页正文标题上方、右栏按章看图共用。没有配图时什么都不画。 */
export function ChapterImagesStrip({ book, chapter, onCount }: { book: string; chapter: string | null; onCount?: (count: number) => void }) {
  const [images, setImages] = useState<ChapterImage[]>([])
  const [lightbox, setLightbox] = useState<ChapterImage | null>(null)

  useEffect(() => {
    setImages([])
    onCount?.(0)
    if (!book || !chapter) return
    let alive = true
    fetchChapterImages(book, chapter)
      .then((payload) => { if (alive) { setImages(payload.images || []); onCount?.((payload.images || []).length) } })
      .catch(() => { if (alive) onCount?.(0) })
    return () => { alive = false }
  }, [book, chapter])

  if (!images.length) return null
  return (
    <>
      <style>{ILLUSTRATION_CSS}</style>
      <div className="gil-strip" aria-label="本章插图">
        {images.map((image) => (
          <div className="gil-strip-item" key={image.rel} title={image.rel}>
            <button type="button" onClick={() => setLightbox(image)} aria-label={`查看插图 ${image.name}`}>
              <img src={illustrationUrl(book, image.rel)} alt={image.name} loading="lazy" />
            </button>
            <span>{image.source === 'front-matter' ? '声明' : '配对'} · {image.name}</span>
          </div>
        ))}
      </div>
      {lightbox && <Lightbox src={illustrationUrl(book, lightbox.rel)} alt={lightbox.name} onClose={() => setLightbox(null)} />}
    </>
  )
}

export function IllustrationIcon({ size = 16 }: { size?: number }) {
  return <IconScreenshotOutlineRegular size={size} />
}
