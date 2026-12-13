// _shared/client/artifacts.tsx — 「产物」共享视图。
//
// 造价库、方案库的「产物」页签与会话右栏「产物」页签共用这一份（各面板的 esbuild
// 相对路径引入即并入）。列的是**当前会话工作区**里的产出文件：文档 / 表格 / 图片 /
// 压缩包，外加「交付」「成果」目录下的任何文件——按修改时间倒序。
//
// 数据面（gaea-sidepanel 宿主半边，/api/gaea-sidepanel，鉴权由宿主连接层承担；
// 必须在 /api 前缀下——connection 层只分发这个前缀，见宿主半边头注释）：
//   GET  /artifacts?session=                工作区产出清单
//   GET  /artifacts/file?session=&path=     图片字节（缩略图/灯箱）
//   POST /artifacts {session,path,action}   用系统默认程序打开 / 在文件夹中显示
//
// 预览不自己做：交给右栏的文件查看器（dsh-resource://file/session/…），由接入方
// 通过 onPreview 传入（它手里有 ctx.sidebarRight）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  IconCopyOutlineRegular,
  IconEyeOutlineRegular,
  IconFolderOpenOutlineRegular,
  IconRefreshOutlineRegular,
  IconRightUpOutlineRegular,
  IconScreenshotOutlineRegular,
  IconWarningTriangleOutlineRegular,
  ImageLightbox,
  Input,
} from '@deepseek-ai/dsh-client-ui-primitives'

export const SIDEPANEL_API = '/api/gaea-sidepanel'

export type ArtifactKind = 'doc' | 'sheet' | 'image' | 'archive' | 'other'

export interface ArtifactFile {
  /** 工作区相对路径（正斜杠）。 */
  path: string
  /** 宿主上的绝对路径（复制路径用）。 */
  abs: string
  name: string
  bytes: number
  mtime: number
  kind: ArtifactKind
  /** 交付区目录名（交付/成果/output…）；不在交付区为空串。 */
  zone: string
}

export interface ArtifactsPayload {
  ok: boolean
  root: string
  files: ArtifactFile[]
  truncated: boolean
}

const KIND_LABEL: Record<ArtifactKind, string> = { doc: '文档', sheet: '表格', image: '图片', archive: '压缩包', other: '其他' }
const FILTERS: Array<{ key: 'all' | ArtifactKind; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'doc', label: '文档' },
  { key: 'sheet', label: '表格' },
  { key: 'image', label: '图片' },
  { key: 'archive', label: '压缩包' },
]

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function getJSON<T>(url: string): Promise<T> {
  const response = await fetch(url)
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload as T
}

export const fetchArtifacts = (sessionId: string) => getJSON<ArtifactsPayload>(`${SIDEPANEL_API}/artifacts?session=${encodeURIComponent(sessionId)}`)

export const artifactFileUrl = (sessionId: string, path: string, version?: number) =>
  `${SIDEPANEL_API}/artifacts/file?session=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(path)}${version ? `&v=${version}` : ''}`

/** 右栏文件查看器的地址：按段编码，冒号原样保留（盘符照读）。 */
export function sessionFileAddress(sessionId: string, path: string): string {
  const enc = (segment: string) => encodeURIComponent(segment).replace(/%3A/gi, ':')
  const normalized = path.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
  return `dsh-resource://file/session/${enc(sessionId)}/${normalized.split('/').map(enc).join('/')}`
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
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const KIND_GLYPH: Record<ArtifactKind, string> = { doc: 'DOC', sheet: 'XLS', image: 'IMG', archive: 'ZIP', other: 'FILE' }

export const ARTIFACTS_CSS = `
.gar-root {
  --gar-line: var(--dsw-alias-border-l2);
  --gar-line-strong: var(--dsw-alias-border-l4);
  --gar-panel: var(--dsw-alias-bg-layer-1);
  --gar-panel-2: var(--dsw-alias-bg-layer-2);
  --gar-text: var(--dsw-alias-label-primary);
  --gar-secondary: var(--dsw-alias-label-secondary);
  --gar-muted: var(--dsw-alias-label-tertiary);
  --gar-accent: var(--dsw-alias-state-business-primary);
  --gar-accent-soft: color-mix(in srgb, var(--gar-accent) 10%, transparent);
  --gar-warn: var(--dsw-alias-state-warning-primary, #b26413);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--gar-text);
  font-size: 13px;
  line-height: 1.5;
}
.gar-root *, .gar-root *::before, .gar-root *::after { box-sizing: border-box; }
.gar-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--gar-line); flex: none; }
.gar-root.is-compact .gar-toolbar { padding: 8px 10px; }
.gar-chips { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--gar-line); border-radius: 10px; background: var(--gar-panel); }
.gar-chip { appearance: none; border: 0; background: transparent; color: var(--gar-secondary); font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
.gar-chip:hover { color: var(--gar-text); }
.gar-chip[aria-pressed="true"] { background: var(--gar-accent-soft); color: var(--gar-accent); font-weight: 600; }
.gar-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 6px 8px 12px; display: flex; flex-direction: column; }
.gar-row { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px; min-width: 0; }
.gar-row:hover { background: var(--gar-panel-2); }
.gar-glyph { flex: none; width: 40px; height: 40px; border-radius: 8px; background: var(--gar-accent-soft); color: var(--gar-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; letter-spacing: .04em; overflow: hidden; }
.gar-glyph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gar-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gar-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-name button { appearance: none; border: 0; background: transparent; padding: 0; font: inherit; color: inherit; cursor: pointer; text-align: left; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-name button:hover { color: var(--gar-accent); }
.gar-sub { font-size: 11px; color: var(--gar-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-badge { display: inline-block; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-accent-soft); color: var(--gar-accent); margin-left: 6px; vertical-align: 1px; }
.gar-actions { flex: none; display: flex; gap: 4px; opacity: .35; transition: opacity .12s ease; }
.gar-row:hover .gar-actions, .gar-row:focus-within .gar-actions { opacity: 1; }
.gar-root.is-compact .gar-actions { opacity: 1; }
.gar-tool { appearance: none; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--gar-line); border-radius: 8px; background: var(--gar-panel); color: var(--gar-text); cursor: pointer; padding: 0; }
.gar-tool:hover { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-tool:disabled { opacity: .45; cursor: default; }
.gar-notice { flex: none; padding: 6px 14px; font-size: 12px; color: var(--gar-secondary); border-bottom: 1px solid var(--gar-line); }
.gar-notice.is-error { color: var(--gar-warn); }
.gar-empty { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px 18px; text-align: center; color: var(--gar-secondary); }
.gar-empty strong { font-size: 14px; color: var(--gar-text); }
.gar-empty p { margin: 0; font-size: 12px; max-width: 440px; }
.gar-spin { animation: gar-spin 1s linear infinite; }
@keyframes gar-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .gar-root *, .gar-root *::before, .gar-root *::after { animation: none !important; transition: none !important; }
}
`

export interface ArtifactsViewProps {
  /** 当前会话 id：产物按会话工作区归档。 */
  sessionId?: string
  /** 右栏窄版。 */
  compact?: boolean
  refreshKey?: number
  /** 预览：交给右栏的文件查看器。不给则不出「预览」按钮。 */
  onPreview?: (path: string) => void
}

export function ArtifactsView({ sessionId = '', compact = false, refreshKey = 0, onPreview }: ArtifactsViewProps) {
  const [data, setData] = useState<ArtifactsPayload | null>(null)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'all' | ArtifactKind>('all')
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState('')
  const [lightbox, setLightbox] = useState<ArtifactFile | null>(null)
  const noticeTimer = useRef(0)

  const load = useCallback(async () => {
    if (!sessionId) { setData(null); setPhase('idle'); return }
    setPhase('loading')
    setError('')
    try {
      setData(await fetchArtifacts(sessionId))
      setPhase('ready')
    } catch (reason) {
      setError(messageOf(reason))
      setPhase('failed')
    }
  }, [sessionId])

  useEffect(() => { void load() }, [load, refreshKey])
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])
  useEffect(() => { setQuery(''); setFilter('all'); setLightbox(null) }, [sessionId])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (data?.files || []).filter((file) => {
      if (filter !== 'all' && file.kind !== filter) return false
      if (needle && !`${file.name} ${file.path}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [data, filter, query])

  const flash = (message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 5000)
  }

  const copyPath = async (file: ArtifactFile) => {
    try {
      await navigator.clipboard.writeText(file.abs || file.path)
      flash(`已复制：${file.abs || file.path}`)
    } catch {
      flash(`复制失败，路径是：${file.abs || file.path}`)
    }
  }

  const open = async (file: ArtifactFile, action: 'open' | 'reveal') => {
    setPending(`${file.path}:${action}`)
    setError('')
    try {
      const response = await fetch(`${SIDEPANEL_API}/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session: sessionId, path: file.path, action }),
      })
      const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
      if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
      flash(action === 'reveal' ? `已在文件夹中定位：${file.name}` : `已用默认程序打开：${file.name}`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setPending('')
    }
  }

  return (
    <div className={`gar-root${compact ? ' is-compact' : ''}`}>
      <style>{ARTIFACTS_CSS}</style>
      <div className="gar-toolbar">
        <div className="gar-chips" role="group" aria-label="产物类型">
          {FILTERS.map((item) => (
            <button type="button" className="gar-chip" aria-pressed={filter === item.key} key={item.key} onClick={() => setFilter(item.key)}>{item.label}</button>
          ))}
        </div>
        <Input value={query} placeholder="搜文件名" aria-label="搜文件名" onChange={(event) => setQuery(event.target.value)} />
        <span style={{ flex: '1 1 auto' }} />
        {data && data.files.length > 0 && <span className="gar-sub" title={data.root}>{data.files.length} 个{data.truncated ? '（只列最新的）' : ''}</span>}
        <Button size="sm" variant="ghost" icon={<IconRefreshOutlineRegular size={13} className={phase === 'loading' ? 'gar-spin' : undefined} />} disabled={phase === 'loading'} onClick={() => void load()} aria-label="刷新产物" title="刷新" />
      </div>
      {(notice || error) && (
        <div className={`gar-notice${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>
      )}
      <div className="gar-list">
        {phase === 'idle' && (
          <div className="gar-empty" role="status">
            <strong>当前视图没有会话</strong>
            <p>产物按会话工作区归档：在造价/方案会话里打开这一页，列的就是那个工作区的产出。</p>
          </div>
        )}
        {phase === 'loading' && !data && <p className="gar-sub">正在扫描工作区…</p>}
        {phase === 'failed' && (
          <div className="gar-empty" role="alert">
            <IconWarningTriangleOutlineRegular size={18} />
            <strong>产物读取失败</strong>
            {/* gaea-sidepanel 是新加的包：重启前宿主没加载它，路由回 404 */}
            <p>{/HTTP 404/.test(error) ? '右栏扩展（gaea-sidepanel）还没加载。重启 V5（start-v5-web.ps1）后生效。' : error}</p>
          </div>
        )}
        {phase === 'ready' && !visible.length && (
          <div className="gar-empty" role="status">
            <strong>{data && data.files.length ? '没有符合筛选的产物' : '工作区里还没有产物'}</strong>
            <p>{data && data.files.length ? '换一个类型或关键字试试。' : '会话写出文档、表格、图片或「交付/」目录下的文件后，这里会列出来。'}</p>
          </div>
        )}
        {visible.map((file) => {
          const isImage = file.kind === 'image'
          return (
            <div className="gar-row" key={file.path} title={file.path}>
              <button
                type="button"
                className="gar-glyph"
                style={{ appearance: 'none', border: 0, padding: 0, cursor: isImage ? 'zoom-in' : 'default' }}
                aria-label={isImage ? `查看图片 ${file.name}` : undefined}
                onClick={() => { if (isImage) setLightbox(file) }}
                tabIndex={isImage ? 0 : -1}
              >
                {isImage
                  ? <img src={artifactFileUrl(sessionId, file.path, file.mtime)} alt="" loading="lazy" />
                  : KIND_GLYPH[file.kind]}
              </button>
              <div className="gar-main">
                <span className="gar-name">
                  {onPreview
                    ? <button type="button" title="预览" onClick={() => onPreview(file.path)}>{file.name}</button>
                    : file.name}
                  {file.zone && <span className="gar-badge" title={`${file.zone}/ 目录下的文件`}>{file.zone}</span>}
                </span>
                <span className="gar-sub">{KIND_LABEL[file.kind]} · {fmtBytes(file.bytes)} · {fmtDate(file.mtime)} · {file.path}</span>
              </div>
              <span className="gar-actions">
                {onPreview && (
                  <button type="button" className="gar-tool" aria-label="预览" title="预览（右栏）" onClick={() => onPreview(file.path)}><IconEyeOutlineRegular size={14} /></button>
                )}
                <button type="button" className="gar-tool" aria-label="打开" title="用默认程序打开" disabled={pending === `${file.path}:open`} onClick={() => void open(file, 'open')}><IconRightUpOutlineRegular size={14} /></button>
                <button type="button" className="gar-tool" aria-label="所在文件夹" title="在文件夹中显示" disabled={pending === `${file.path}:reveal`} onClick={() => void open(file, 'reveal')}><IconFolderOpenOutlineRegular size={14} /></button>
                <button type="button" className="gar-tool" aria-label="复制路径" title="复制路径" onClick={() => void copyPath(file)}><IconCopyOutlineRegular size={14} /></button>
              </span>
            </div>
          )
        })}
      </div>
      {lightbox && (
        <ImageLightbox
          src={artifactFileUrl(sessionId, lightbox.path, lightbox.mtime)}
          alt={lightbox.name}
          labels={{ dialog: '图片预览', close: '关闭预览' }}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  )
}

export function ArtifactIcon({ size = 16 }: { size?: number }) {
  return <IconScreenshotOutlineRegular size={size} />
}
