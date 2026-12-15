// _shared/client/artifacts-timeline.tsx — 产物页的版本时间线与证据卡（产物页四件之二）。
//
// 版本时间线两层汇一列：登记版（观测账本，拉清单时登记——登记面粒度）与证据卡
// （旁车落卡，带基线快照的才可恢复=回滚面）。恢复=把文件盖回卡上基线，恢复前
// 宿主先给当前内容留快照、回滚动作自身落一张新卡——时间线里可再撤销（V4 同语义）。
//
// 数据面（gaea-sidepanel 宿主半边，鉴权在宿主连接层）：
//   GET  /artifacts/meta            登记面（registry / versions / journal.cards）
//   POST /artifacts/restore         {session, cardId} 按卡恢复（哈希守卫，被改过即拒）
import { IconUnarchiveOutlineRegular, IconWarningTriangleOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { SIDEPANEL_API } from './artifacts'

export interface RegistryEntry {
  status: 'confirmed' | 'redo'
  at: string
  versionAt: number
  versionHash: string
}

export interface VersionEntry {
  at: number
  bytes: number
  hash: string
  kind?: string
  zone?: string
  src: string
}

export interface CardEntry {
  id: string
  at: string
  tool: string
  action: string
  target: string
  path: string
  fileHash: string
  restorable: boolean
  failReason: string
  actor: string
  hasBaseline: boolean
}

export interface MetaPayload {
  ok: boolean
  registry: Record<string, RegistryEntry>
  versions: Record<string, VersionEntry[]>
  journal: { available: boolean; reason: string; cards: CardEntry[] }
}

export type ArtifactMeta = { hash?: string; mtime: number }

// effectiveStatusOf：V4 acceptanceOf 同语义——文件前进到新版本（内容哈希对不上，
// 没登记哈希退回 mtime 比较）后旧结论作废，视同回「待验收」。
export function effectiveStatusOf(entry: RegistryEntry | undefined, file: ArtifactMeta): '' | 'confirmed' | 'redo' {
  if (!entry) return ''
  if (entry.versionHash && file.hash) return entry.versionHash === file.hash ? entry.status : ''
  if (entry.versionAt && file.mtime > entry.versionAt) return ''
  return entry.status
}

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload as T
}

export const fetchArtifactsMeta = (sessionId: string) =>
  fetch(`${SIDEPANEL_API}/artifacts/meta?session=${encodeURIComponent(sessionId)}`).then(async (response) => {
    const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
    return payload as MetaPayload
  })

export const postArtifactStatus = (sessionId: string, path: string, status: 'confirmed' | 'redo' | 'open') =>
  postJSON<{ ok: true; registry: Record<string, RegistryEntry> }>(`${SIDEPANEL_API}/artifacts/status`, { session: sessionId, path, status })

export const postArtifactRestore = (sessionId: string, cardId: string) =>
  postJSON<{ ok: true; path: string; rel: string; restoredBytes: number; newCardId: string }>(`${SIDEPANEL_API}/artifacts/restore`, { session: sessionId, cardId })

const fmtStamp = (ms: number): string => {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const fmtBytes = (n: number): string => {
  if (!Number.isFinite(n) || n <= 0) return '—'
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

interface MergedRow {
  key: string
  atMs: number
  /** 登记版=「登记」；证据卡=工具名。 */
  label: string
  isCard: boolean
  card?: CardEntry
  bytes?: number
  hash?: string
}

function mergedRows(path: string, meta: MetaPayload | null): MergedRow[] {
  if (!meta) return []
  const rows: MergedRow[] = []
  for (const entry of meta.versions[path] || []) {
    rows.push({ key: `v-${entry.at}-${entry.hash}`, atMs: (entry.at || 0) * 1000, label: '登记', isCard: false, bytes: entry.bytes, hash: entry.hash })
  }
  for (const card of meta.journal.cards) {
    if (card.path !== path) continue
    rows.push({ key: `c-${card.id}`, atMs: Date.parse(card.at) || 0, label: card.tool || '工具', isCard: true, card, hash: card.fileHash.slice(0, 8) })
  }
  rows.sort((a, b) => b.atMs - a.atMs)
  return rows.slice(0, 60)
}

export const TIMELINE_CSS = `
.gar-timeline { border-top: 1px dashed var(--gar-line-strong); margin: 2px 8px 8px 58px; padding: 8px 10px; background: var(--gar-panel-2); border-radius: 10px; font-size: 12px; }
.gar-timeline-head { display: flex; gap: 8px; align-items: baseline; color: var(--gar-muted); margin-bottom: 6px; }
.gar-timeline-head strong { color: var(--gar-text); font-size: 12px; }
.gar-vrow { display: flex; gap: 8px; align-items: center; padding: 3px 0; min-width: 0; }
.gar-vtime { flex: none; color: var(--gar-muted); font-variant-numeric: tabular-nums; }
.gar-vtag { flex: none; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-panel); border: 1px solid var(--gar-line); color: var(--gar-secondary); white-space: nowrap; }
.gar-vtag.is-card { border-color: color-mix(in srgb, var(--gar-accent) 35%, transparent); color: var(--gar-accent); background: var(--gar-accent-soft); }
.gar-vmeta { flex: 1 1 auto; min-width: 0; color: var(--gar-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-vhash { flex: none; color: var(--gar-muted); font-family: ui-monospace, monospace; font-size: 11px; }
.gar-vrestore { appearance: none; border: 1px solid var(--gar-line); background: var(--gar-panel); color: var(--gar-text); border-radius: 8px; padding: 2px 8px; font: inherit; font-size: 11px; cursor: pointer; flex: none; display: inline-flex; gap: 4px; align-items: center; }
.gar-vrestore:hover:not(:disabled) { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-vrestore:disabled { opacity: .45; cursor: default; }
.gar-vcards { margin-top: 8px; padding-top: 8px; }
.gar-vcards-title { color: var(--gar-text); font-weight: 600; margin-bottom: 4px; display: flex; gap: 8px; align-items: center; }
.gar-ccard { display: flex; gap: 8px; align-items: center; padding: 4px 0; border-bottom: 1px dashed var(--gar-line); min-width: 0; }
.gar-ccard:last-child { border-bottom: 0; }
.gar-ctool { flex: none; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-accent-soft); color: var(--gar-accent); font-weight: 600; white-space: nowrap; }
.gar-ctarget { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--gar-text); }
.gar-ctarget small { color: var(--gar-muted); }
.gar-creason { color: var(--gar-muted); font-size: 11px; flex: none; }
`

export function TimelineExpander({ path, meta, restoring, onRestore }: {
  path: string
  meta: MetaPayload | null
  restoring: string
  onRestore: (cardId: string, path: string) => void
}) {
  const rows = mergedRows(path, meta)
  const cardsHere = rows.filter((row) => row.isCard && row.card).length
  return (
    <div className="gar-timeline" role="region" aria-label={`版本时间线 ${path}`}>
      <style>{TIMELINE_CSS}</style>
      <div className="gar-timeline-head">
        <strong>版本时间线</strong>
        <span>{rows.length ? `${rows.length} 条（登记版 + 证据卡）` : '还没有登记记录：清单被拉取时内容变过才记一版'}</span>
      </div>
      {rows.map((row) => (
        <div className="gar-vrow" key={row.key}>
          <span className="gar-vtime">{fmtStamp(row.atMs)}</span>
          <span className={`gar-vtag${row.isCard ? ' is-card' : ''}`}>{row.label}</span>
          <span className="gar-vmeta">
            {row.isCard && row.card
              ? `${row.card.action || '写入'}${row.card.actor ? ` · ${row.card.actor}` : ''}`
              : fmtBytes(row.bytes || 0)}
          </span>
          <span className="gar-vhash">{row.hash || ''}</span>
          {row.isCard && row.card ? (
            <button
              type="button"
              className="gar-vrestore"
              title={row.card.restorable ? '把文件盖回这张卡的基线（恢复前内容会留快照，可再撤销）' : (row.card.failReason || '不可恢复')}
              disabled={!!restoring || !row.card.restorable}
              onClick={() => onRestore(row.card!.id, path)}
            >
              <IconUnarchiveOutlineRegular size={12} /> 恢复
            </button>
          ) : (
            <span className="gar-creason" title="登记版只记账不留文件副本：恢复走带基线快照的证据卡">登记版</span>
          )}
        </div>
      ))}
      <p className="gar-vmeta" style={{ whiteSpace: 'normal', marginTop: 6 }}>
        恢复=把文件写回所选版本；恢复前的当前内容会先留快照（恢复动作也落一张卡，可再撤销）。文件在记录之后又被改过时宿主会拒绝，绝不覆盖手工修改。
      </p>
      {cardsHere === 0 && (
        <p className="gar-vmeta" style={{ color: 'var(--gar-muted)', whiteSpace: 'normal' }}>
          该文件还没有带基线快照的证据卡——旁车写类工具（xlsx_apply / docx_apply / xlsx_recalc 等）落卡后，这里才能恢复。
        </p>
      )}
    </div>
  )
}

export function EvidenceSection({ meta, restoring, onRestore }: {
  meta: MetaPayload | null
  restoring: string
  onRestore: (cardId: string, path: string) => void
}) {
  const cards = (meta?.journal.cards || []).slice()
  return (
    <div className="gar-cards" role="region" aria-label="证据卡">
      <style>{TIMELINE_CSS}</style>
      <div className="gar-vcards">
        <div className="gar-vcards-title">
          证据卡
          <span className="gar-vmeta">{cards.length ? `${cards.length} 张（本工作区内的文件卡，新→旧）` : '还没有证据卡'}</span>
        </div>
        {!meta?.journal.available && (
          <p className="gar-vmeta" style={{ whiteSpace: 'normal' }}><IconWarningTriangleOutlineRegular size={12} /> {meta?.journal.reason || '证据目录不可用'}——证据卡由旁车写类工具落账。</p>
        )}
        {meta?.journal.available && !cards.length && (
          <p className="gar-vmeta" style={{ color: 'var(--gar-muted)', whiteSpace: 'normal' }}>
            证据卡由旁车写类工具（xlsx_apply / docx_apply / xlsx_recalc / office 实时档）落账，写动作带改前基线快照；会话里的 cost_library 回滚也在这一本账上。
          </p>
        )}
        {cards.map((card) => (
          <div className="gar-ccard" key={card.id || card.at + card.target} title={card.target}>
            <span className="gar-ctool">{card.tool || '工具'}</span>
            <span className="gar-ctarget">{card.path} <small>· {card.action} · {fmtStamp(Date.parse(card.at) || 0)}{card.actor ? ` · ${card.actor}` : ''}</small></span>
            <span className="gar-vhash">{card.fileHash.slice(0, 8)}</span>
            {card.restorable ? (
              <button
                type="button"
                className="gar-vrestore"
                title="把文件盖回这张卡的基线（恢复前内容会留快照，可再撤销）"
                disabled={!!restoring}
                onClick={() => onRestore(card.id, card.path)}
              >
                <IconUnarchiveOutlineRegular size={12} /> 恢复
              </button>
            ) : (
              <span className="gar-creason">{card.failReason || '不可恢复'}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
