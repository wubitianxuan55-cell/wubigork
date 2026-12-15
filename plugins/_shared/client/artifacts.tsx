// _shared/client/artifacts.tsx — 「产物」共享视图（产物页四件的宿主：清单/预览/打开
// + 验收驳回标记 + 版本时间线 + 打包下载 + 证据卡列表与回滚）。
//
// 造价库、方案库的「产物」页签与会话右栏「产物」页签共用这一份（各面板的 esbuild
// 相对路径引入即并入）。列的是**当前会话工作区**里的产出文件：文档 / 表格 / 图片 /
// 压缩包，外加「交付」「成果」目录下的任何文件——按修改时间倒序。
//
// 数据面（gaea-sidepanel 宿主半边，/api/gaea-sidepanel，鉴权由宿主连接层承担；
// 必须在 /api 前缀下——connection 层只分发这个前缀，见宿主半边头注释）：
//   GET  /artifacts?session=                工作区产出清单（拉取即登记版本）
//   GET  /artifacts/file?session=&path=     图片字节（缩略图/灯箱）
//   GET  /artifacts/meta?session=           登记面：验收标记+版本流水+证据卡
//   POST /artifacts/status                  验收 / 要求修改 / 重新查看
//   POST /artifacts/zip                     打包可见产物 → .gaea/exports/*.zip
//   GET  /artifacts/zip/file                zip 字节（attachment）
//   POST /artifacts/restore                 按证据卡恢复（见 artifacts-timeline）
//   POST /artifacts {session,path,action}   用系统默认程序打开 / 在文件夹中显示
//
// 预览不自己做：交给右栏的文件查看器（dsh-resource://file/session/…），由接入方
// 通过 onPreview 传入（它手里有 ctx.sidebarRight）。
// 验收状态机对齐 V4：confirmed（已验收）/ redo（要求修改）两态落账，「待验收」是
// 缺省不落；文件前进到新版本后旧结论作废回待验收（新版本不看旧结论）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  IconArchiveOutlineRegular,
  IconCheckCircleOutlineRegular,
  IconChecklistOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronRightOutlineRegular,
  IconCloseCircleFillRegular,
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
import {
  EvidenceSection,
  fetchArtifactsMeta,
  postArtifactRestore,
  postArtifactStatus,
  TimelineExpander,
  effectiveStatusOf,
  type MetaPayload,
  type RegistryEntry,
} from './artifacts-timeline'

export const SIDEPANEL_API = '/api/gaea-sidepanel'

export type ArtifactKind = 'doc' | 'sheet' | 'image' | 'archive' | 'other'
export type AcceptanceStatus = '' | 'confirmed' | 'redo'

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
  /** 内容哈希前 8 位（登记面观测到的当前版）；登记不了为空串。 */
  hash?: string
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
const STATUS_FILTERS: Array<{ key: 'all' | Exclude<AcceptanceStatus, ''>; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'open', label: '待验收' },
  { key: 'confirmed', label: '已验收' },
  { key: 'redo', label: '要求修改' },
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

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload as T
}

export interface ZipResult { ok: true; name: string; rel: string; abs: string; entries: number; bytes: number; skipped: number }

/** 打包可见产物（V4 口径：zip 落 .gaea/exports/，条目名=工作区相对路径）。 */
export const postArtifactsZip = (sessionId: string, paths: string[]) =>
  postJSON<ZipResult>(`${SIDEPANEL_API}/artifacts/zip`, { session: sessionId, paths })

export const zipDownloadUrl = (sessionId: string, name: string) =>
  `${SIDEPANEL_API}/artifacts/zip/file?session=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}`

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
  --gar-warn: var(--dsw-alias-state-warn-primary);
  --gar-warn-soft: color-mix(in srgb, var(--gar-warn) 12%, transparent);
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
.gar-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 14px 6px; flex: none; }
.gar-toolbar-2 { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 0 14px 8px; border-bottom: 1px solid var(--gar-line); flex: none; }
.gar-root.is-compact .gar-toolbar { padding: 8px 10px 4px; }
.gar-root.is-compact .gar-toolbar-2 { padding: 0 10px 8px; }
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
.gar-badge.is-ok { background: var(--gar-accent-soft); color: var(--gar-accent); }
.gar-badge.is-redo { background: var(--gar-warn-soft); color: var(--gar-warn); }
.gar-actions { flex: none; display: flex; gap: 4px; opacity: .35; transition: opacity .12s ease; }
.gar-row:hover .gar-actions, .gar-row:focus-within .gar-actions { opacity: 1; }
.gar-root.is-compact .gar-actions { opacity: 1; }
.gar-tool { appearance: none; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--gar-line); border-radius: 8px; background: var(--gar-panel); color: var(--gar-text); cursor: pointer; padding: 0; }
.gar-tool:hover { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-tool:disabled { opacity: .45; cursor: default; }
.gar-tool.is-active { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-tool.is-active.is-redo { border-color: var(--gar-warn); color: var(--gar-warn); }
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

type StatusFilter = 'all' | 'open' | 'confirmed' | 'redo'

export function ArtifactsView({ sessionId = '', compact = false, refreshKey = 0, onPreview }: ArtifactsViewProps) {
  const [data, setData] = useState<ArtifactsPayload | null>(null)
  const [phase, setPhase] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'all' | ArtifactKind>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState('')
  const [lightbox, setLightbox] = useState<ArtifactFile | null>(null)
  // 登记面（验收标记 + 版本流水 + 证据卡）：拉取失败只降级——徽标不出现，清单照常用。
  const [meta, setMeta] = useState<MetaPayload | null>(null)
  const [expanded, setExpanded] = useState('')
  const [showCards, setShowCards] = useState(false)
  const [restoring, setRestoring] = useState('')
  const noticeTimer = useRef(0)

  const load = useCallback(async () => {
    if (!sessionId) { setData(null); setMeta(null); setPhase('idle'); return }
    setPhase('loading')
    setError('')
    try {
      // 先清单后登记面：清单侧「拉取即登记」要先写完版本账本，meta 才读得到首轮登记
      //（并行会读到登记前的空账，时间线按钮首轮就全缺）。
      const list = await fetchArtifacts(sessionId)
      const metaLoaded = await fetchArtifactsMeta(sessionId).catch(() => null)
      setData(list)
      // 形状不对的 meta（旧宿主 / 桩回空壳）当没有处理：登记面降级，清单照常用。
      setMeta(metaLoaded && metaLoaded.registry && metaLoaded.versions && metaLoaded.journal ? metaLoaded : null)
      setPhase('ready')
    } catch (reason) {
      setError(messageOf(reason))
      setPhase('failed')
    }
  }, [sessionId])

  useEffect(() => { void load() }, [load, refreshKey])
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])
  useEffect(() => {
    setQuery(''); setFilter('all'); setStatusFilter('all'); setLightbox(null); setExpanded(''); setShowCards(false)
  }, [sessionId])

  const registry: Record<string, RegistryEntry> = meta?.registry || {}
  const versionsOf = (path: string) => meta?.versions[path]?.length || 0
  const cardsForPath = (path: string) => (meta?.journal.cards || []).filter((card) => card.path === path).length
  const statusOf = (file: ArtifactFile): AcceptanceStatus => effectiveStatusOf(registry[file.path], file)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (data?.files || []).filter((file) => {
      if (filter !== 'all' && file.kind !== filter) return false
      if (statusFilter !== 'all') {
        const status = effectiveStatusOf(registry[file.path], file)
        const effective: Exclude<AcceptanceStatus, ''> = status || 'open'
        if (effective !== statusFilter) return false
      }
      if (needle && !`${file.name} ${file.path}`.toLowerCase().includes(needle)) return false
      return true
    })
    // eslint 未启用；registry 进依赖保筛选实时。
  }, [data, filter, statusFilter, query, registry])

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
      const payload = await postJSON<{ ok: true; action: string }>(`${SIDEPANEL_API}/artifacts`, { session: sessionId, path: file.path, action })
      if (!payload.ok) throw new Error('打开失败')
      flash(action === 'reveal' ? `已在文件夹中定位：${file.name}` : `已用默认程序打开：${file.name}`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setPending('')
    }
  }

  // markFor 标记验收/要求修改；再点同状态即回到待验收（V4「重新查看」同语义）。
  const markFor = async (file: ArtifactFile, status: 'confirmed' | 'redo') => {
    const current = statusOf(file)
    const next = current === status ? 'open' : status
    setPending(`${file.path}:mark`)
    setError('')
    try {
      const payload = await postArtifactStatus(sessionId, file.path, next)
      setMeta((prev) => (prev ? { ...prev, registry: payload.registry } : prev))
      flash(
        next === 'confirmed' ? `已标记验收：${file.name}`
          : next === 'redo' ? `已标记要求修改：${file.name}`
            : `已重新查看（回到待验收）：${file.name}`,
      )
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setPending('')
    }
  }

  const zipVisible = async () => {
    if (!visible.length) return
    setError('')
    setPending(':zip')
    try {
      const result = await postArtifactsZip(sessionId, visible.map((file) => file.path))
      flash(`已打包 ${result.entries} 个文件（${fmtBytes(result.bytes)}）：${result.rel}${result.skipped ? `；${result.skipped} 个已不在，跳过` : ''}`)
      try {
        const anchor = document.createElement('a')
        anchor.href = zipDownloadUrl(sessionId, result.name)
        anchor.download = result.name
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
      } catch {
        // 下载触发不了的（内嵌环境）：zip 已在 exports 里，路径在上面的提示里
      }
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setPending('')
    }
  }

  const restore = async (cardId: string, path: string) => {
    setError('')
    setRestoring(cardId)
    try {
      const result = await postArtifactRestore(sessionId, cardId)
      flash(`已恢复到记录前版本：${result.rel}（恢复前内容已留快照，可再撤销）`)
      setExpanded('')
      await load()
    } catch (reason) {
      setError(`恢复失败：${messageOf(reason)}`)
    } finally {
      setRestoring('')
    }
  }

  const confirmedCount = (data?.files || []).filter((file) => statusOf(file) === 'confirmed').length
  const totalFiles = data?.files.length || 0
  const cardCount = meta?.journal.cards.length || 0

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
      <div className="gar-toolbar-2">
        {meta && (
          <div className="gar-chips" role="group" aria-label="验收状态">
            {STATUS_FILTERS.map((item) => (
              <button type="button" className="gar-chip" aria-pressed={statusFilter === item.key} key={item.key} onClick={() => setStatusFilter(item.key)}>{item.label}</button>
            ))}
          </div>
        )}
        {totalFiles > 0 && meta && <span className="gar-sub">已验收 {confirmedCount}/{totalFiles}</span>}
        <span style={{ flex: '1 1 auto' }} />
        <Button size="sm" variant="ghost" icon={<IconArchiveOutlineRegular size={13} />} disabled={!visible.length || pending === ':zip'} onClick={() => void zipVisible()} aria-label="打包下载" title={`打包当前可见产物（${visible.length} 个）为 zip，落 .gaea/exports/ 并下载`} />
        <Button
          size="sm"
          variant={showCards ? 'secondary' : 'ghost'}
          icon={<IconChecklistOutlineRegular size={13} />}
          onClick={() => setShowCards((prev) => !prev)}
          aria-label="证据卡"
          title="证据卡列表与回滚（旁车写类工具落账）"
        >
          {cardCount > 0 ? `证据卡 ${cardCount}` : '证据卡'}
        </Button>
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
          const status = statusOf(file)
          const versionCount = versionsOf(file.path)
          const canTimeline = versionCount > 0 || cardsForPath(file.path) > 0
          return (
            <div key={file.path}>
              <div className="gar-row" title={file.path}>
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
                    {status === 'confirmed' && <span className="gar-badge is-ok" title="已标记验收">已验收</span>}
                    {status === 'redo' && <span className="gar-badge is-redo" title="已标记要求修改">要求修改</span>}
                    {versionCount > 1 && <span className="gar-badge" title={`${versionCount} 个登记版本，点行尾时间线按钮展开`}>v{versionCount}</span>}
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
                  {meta && (
                    <>
                      <button
                        type="button"
                        className={`gar-tool${status === 'confirmed' ? ' is-active' : ''}`}
                        aria-label="标记验收"
                        title={status === 'confirmed' ? '已验收——点击重新查看（回到待验收）' : '标记已验收'}
                        disabled={pending === `${file.path}:mark`}
                        onClick={() => void markFor(file, 'confirmed')}
                      ><IconCheckCircleOutlineRegular size={14} /></button>
                      <button
                        type="button"
                        className={`gar-tool${status === 'redo' ? ' is-active is-redo' : ''}`}
                        aria-label="要求修改"
                        title={status === 'redo' ? '已标记要求修改——点击重新查看（回到待验收）' : '要求修改（驳回）'}
                        disabled={pending === `${file.path}:mark`}
                        onClick={() => void markFor(file, 'redo')}
                      ><IconCloseCircleFillRegular size={14} /></button>
                    </>
                  )}
                  {canTimeline && (
                    <button
                      type="button"
                      className="gar-tool"
                      aria-label="版本时间线"
                      aria-expanded={expanded === file.path}
                      title={expanded === file.path ? '收起版本时间线' : '版本时间线（登记版 + 证据卡，可恢复）'}
                      onClick={() => setExpanded((prev) => (prev === file.path ? '' : file.path))}
                    >
                      {expanded === file.path ? <IconChevronDownOutlineRegular size={14} /> : <IconChevronRightOutlineRegular size={14} />}
                    </button>
                  )}
                </span>
              </div>
              {expanded === file.path && (
                <TimelineExpander path={file.path} meta={meta} restoring={restoring} onRestore={(cardId) => void restore(cardId, file.path)} />
              )}
            </div>
          )
        })}
        {showCards && (
          <EvidenceSection meta={meta} restoring={restoring} onRestore={(cardId) => void restore(cardId, '')} />
        )}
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
