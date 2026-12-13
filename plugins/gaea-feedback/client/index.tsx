// gaea-feedback — 应用级意见反馈（右栏「反馈」页签 + 引导页入口）。
//
// 对 Gaea 本身的建议/问题在这里提交：本地落盘（home/storages/gaea-feedback/
// feedback.jsonl，宿主半边 /api/gaea-feedback），随时回看、撤回、**多选导出 md**。
// 导出落点：有会话上下文 → 该会话工作区 .gaea/exports（产物页签立即可见）；
// 无会话 → home/storages/gaea-feedback/exports/。不做任何外发。
// 消息级点赞点踩是官方件（dsh-client-ui-message-feedback，已在跑），与本页签无关。
//
// 全局页签、无预设门卫：反馈不挑板块。注册口径照 gaea-sidepanel：
//   ctx.sidebarRightTabs.register({ id, kind, title, guide? })            页签类型的静态面
//   ctx.slots.register({ name: 'sidebar.right.pane.tab', key: <id> }, Body) 正文，key=类型 id
import { useCallback, useEffect, useRef, useState } from 'react'
import { IconEditOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'

const ID = 'gaea-feedback'
export const FEEDBACK_KIND = 'gaea-feedback'
const TAB_ID = `${ID}/feedback`

const API = '/api/gaea-feedback'
const TYPES: Array<{ value: string; label: string }> = [
  { value: 'suggestion', label: '建议' },
  { value: 'bug', label: '缺陷' },
  { value: 'other', label: '其他' },
]
const MAX_TEXT = 4000

interface FeedbackItem {
  id: string
  ts: number
  type: string
  text: string
  sessionId?: string
  preset?: string
}

const CSS = `
.gfb-root { display: flex; flex-direction: column; gap: 12px; height: 100%; overflow-y: auto; padding: 14px 16px; font-size: 13px; }
.gfb-form { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; }
.gfb-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.gfb-label { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.gfb-type { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.gfb-type.is-on { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.gfb-type:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-text { width: 100%; min-height: 96px; resize: vertical; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.gfb-text:focus { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.gfb-counter { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; text-align: right; }
.gfb-submit { align-self: flex-end; }
.gfb-notice { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.gfb-notice.is-error { color: var(--dsw-alias-state-danger-primary, #d03050); }
.gfb-list { display: flex; flex-direction: column; gap: 8px; }
.gfb-item { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; }
.gfb-item-head { display: flex; align-items: center; gap: 8px; }
.gfb-badge { padding: 1px 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); font-size: 11px; }
.gfb-time { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; }
.gfb-text-view { white-space: pre-wrap; word-break: break-word; color: var(--dsw-alias-label-primary); }
.gfb-meta { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; }
.gfb-withdraw { margin-left: auto; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; }
.gfb-withdraw:hover { color: var(--dsw-alias-state-danger-primary, #d03050); }
.gfb-withdraw:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-export { padding: 4px 12px; border: 1px solid var(--dsw-alias-state-business-primary); border-radius: 8px; background: transparent; color: var(--dsw-alias-state-business-primary); font: inherit; font-size: 12px; cursor: pointer; }
.gfb-export:disabled { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); cursor: default; }
.gfb-export:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-item-check { margin: 0; }
.gfb-empty { padding: 24px 0; text-align: center; color: var(--dsw-alias-label-secondary); }
`

const typeLabel = (value: string) => TYPES.find((t) => t.value === value)?.label || value
const formatTime = (ts: number) => {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function FeedbackTab(props: any) {
  const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
  const useSessions = props?.useSessions
  const preset = useRef('')
  if (typeof useSessions === 'function') {
    preset.current = useSessions((state: any) => {
      const row = sessionId && state && state.byId ? state.byId[sessionId] : undefined
      const values = row && row.projectionValues
      return values && typeof values.agentPreset === 'string' ? values.agentPreset : ''
    })
  }

  const [type, setType] = useState('suggestion')
  const [text, setText] = useState('')
  const [attach, setAttach] = useState(false)
  const [items, setItems] = useState<FeedbackItem[]>([])
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${API}`, { headers: { accept: 'application/json' } })
      const doc = await res.json()
      if (doc && doc.ok && Array.isArray(doc.items)) {
        setItems(doc.items)
        // 选择集跟着列表收敛：撤回/他端删掉的条目不再留在勾选里。
        setSelected((prev) => {
          const alive = new Set((doc.items as FeedbackItem[]).map((x) => x.id))
          const next = new Set([...prev].filter((id) => alive.has(id)))
          return next.size === prev.size ? prev : next
        })
      }
    } catch {
      // 列表拉不动不打断输入；下次刷新再试
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const submit = useCallback(async () => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setNoticeError(false)
    setNotice('')
    try {
      const payload: Record<string, unknown> = { type, text: trimmed }
      if (attach && sessionId) payload.sessionId = sessionId
      if (attach && sessionId && preset.current) payload.preset = preset.current
      const res = await fetch(`${API}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const doc = await res.json()
      if (doc && doc.ok) {
        setText('')
        setNotice('已提交，谢谢反馈。')
        await refresh()
      } else {
        setNoticeError(true)
        setNotice(`提交失败：${(doc && doc.error) || `HTTP ${res.status}`}`)
      }
    } catch (error) {
      setNoticeError(true)
      setNotice(`提交失败：${String((error && (error as Error).message) || error)}`)
    } finally {
      setBusy(false)
    }
  }, [attach, busy, preset, refresh, sessionId, text, type])

  const withdraw = useCallback(async (id: string) => {
    if (!window.confirm('撤回这条反馈？')) return
    try {
      const res = await fetch(`${API}?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const doc = await res.json()
      if (doc && doc.ok) {
        setNotice('已撤回。')
        await refresh()
      } else {
        setNoticeError(true)
        setNotice(`撤回失败：${(doc && doc.error) || `HTTP ${res.status}`}`)
      }
    } catch (error) {
      setNoticeError(true)
      setNotice(`撤回失败：${String((error && (error as Error).message) || error)}`)
    }
  }, [refresh])

  const toggleOne = useCallback((id: string, on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  const toggleAll = useCallback((on: boolean) => {
    setSelected(on ? new Set(items.map((x) => x.id)) : new Set())
  }, [items])

  const exportSelected = useCallback(async () => {
    const ids = [...selected]
    if (ids.length === 0 || busy) return
    setBusy(true)
    setNoticeError(false)
    setNotice('')
    try {
      const res = await fetch(`${API}/export`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids, sessionId: sessionId || undefined }),
      })
      const doc = await res.json()
      if (doc && doc.ok) {
        setNotice(`已导出 ${doc.count} 条 → ${doc.path}`)
        await refresh()
      } else {
        setNoticeError(true)
        setNotice(`导出失败：${(doc && doc.error) || `HTTP ${res.status}`}`)
      }
    } catch (error) {
      setNoticeError(true)
      setNotice(`导出失败：${String((error && (error as Error).message) || error)}`)
    } finally {
      setBusy(false)
    }
  }, [busy, refresh, selected, sessionId])

  const canSubmit = text.trim().length > 0 && !busy
  const allSelected = items.length > 0 && items.every((x) => selected.has(x.id))

  return (
    <div className="gfb-root">
      <style>{CSS}</style>
      <div className="gfb-form">
        <div className="gfb-row">
          <span className="gfb-label">类型</span>
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`gfb-type${type === t.value ? ' is-on' : ''}`}
              onClick={() => setType(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <textarea
          className="gfb-text"
          aria-label="反馈内容"
          placeholder="写下你对 Gaea 的建议或遇到的问题…"
          maxLength={MAX_TEXT}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="gfb-counter">{text.length} / {MAX_TEXT}</div>
        <div className="gfb-row">
          <label className="gfb-row" style={{ gap: 5 }}>
            <input
              type="checkbox"
              aria-label="附带当前会话"
              disabled={!sessionId}
              checked={attach && !!sessionId}
              onChange={(e) => setAttach(e.target.checked)}
            />
            <span className="gfb-label">附带当前会话{sessionId ? '' : '（当前没有会话）'}</span>
          </label>
        </div>
        {notice ? <div className={`gfb-notice${noticeError ? ' is-error' : ''}`} role={noticeError ? 'alert' : 'status'}>{notice}</div> : null}
        <button type="button" className="gfb-submit" disabled={!canSubmit} onClick={submit}>
          {busy ? '提交中…' : '提交反馈'}
        </button>
      </div>
      <div className="gfb-list">
        <div className="gfb-row">
          <span className="gfb-label">我的反馈（{items.length}）</span>
          <label className="gfb-row" style={{ gap: 4 }}>
            <input
              type="checkbox"
              className="gfb-item-check"
              aria-label="全选反馈"
              disabled={items.length === 0}
              checked={allSelected}
              onChange={(e) => toggleAll(e.target.checked)}
            />
            <span className="gfb-label">全选</span>
          </label>
          <button
            type="button"
            className="gfb-export"
            disabled={selected.size === 0 || busy}
            title={sessionId ? '导出到当前会话工作区的 .gaea/exports' : '导出到本机数据家 exports 目录'}
            onClick={exportSelected}
          >
            导出所选（{selected.size}）
          </button>
          <button type="button" className="gfb-withdraw" aria-label="刷新反馈" onClick={refresh}>刷新</button>
        </div>
        {items.length === 0 ? (
          <div className="gfb-empty">还没有反馈记录。写下第一条吧。</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="gfb-item">
              <div className="gfb-item-head">
                <input
                  type="checkbox"
                  className="gfb-item-check"
                  aria-label={`选择 ${formatTime(item.ts)} 的反馈`}
                  checked={selected.has(item.id)}
                  onChange={(e) => toggleOne(item.id, e.target.checked)}
                />
                <span className="gfb-badge">{typeLabel(item.type)}</span>
                <span className="gfb-time">{formatTime(item.ts)}</span>
                {item.preset ? <span className="gfb-meta">来自 {item.preset} 会话</span> : null}
                <button
                  type="button"
                  className="gfb-withdraw"
                  aria-label={`撤回 ${formatTime(item.ts)} 的反馈`}
                  onClick={() => withdraw(item.id)}
                >
                  撤回
                </button>
              </div>
              <div className="gfb-text-view">{item.text}</div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function apply(ctx: any) {
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: FEEDBACK_KIND,
    priority: 'extension',
    title: () => '反馈',
    guide: [{
      id: 'feedback', order: 67,
      title: () => '反馈',
      description: () => '对 Gaea 的建议与问题：提交、回看、撤回',
      icon: IconEditOutlineRegular,
    }],
  }), 'gaea-feedback: feedback type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: TAB_ID }, FeedbackTab,
  ))
}

export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']
