// gaea-desktop — 品牌整合 + 桌面观感 + 反馈页签（客户端半边）。
//
// 2026-12-13 用户拍板「小插件并入 gaea-desktop，收敛插件数」：brand-gaea、
// gaea-titlebar、gaea-feedback 三件的客户端半边并入本包，宿主半边（manifest/
// 图标/页面头路由 + 反馈 /api/gaea-feedback*）在 lib/index.js。三件职责不变，
// 注册键全部保留原值（slot 名/id/key、页签 kind 都不动——fork-sidebar 的
// selectPanel("gaea-home")、面板冒烟断言与已存反馈数据不受影响）。
//
// 三个组成部分：
//   品牌（原 brand-gaea）：四品牌插槽 + Gaea 首页（main gaea-home）+ bloom 兜底
//     + 对话 hero 标题改写。slot 契约注记见 apply 内各处（0.3.0-alpha.1 实证）。
//   观感（原 gaea-titlebar）：窗口标题后缀「DeepSeek Harness」→「Gaea」
//     （官方字面量烘焙，MutationObserver+定时兜底）+ 主输入框初始高度 36→120px
//     （选择器不依赖构建哈希类名，侧边对话输入器同形态受益）。
//   反馈（原 gaea-feedback）：右栏「反馈」页签 + 引导页入口；数据面走宿主半边
//     /api/gaea-feedback，本地落盘、可回看/撤回/多选导出 md，不做外发。
//
// 全部走 --dsw-alias-* 主题令牌（令牌不对抗，M0 item 1）。
export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']

import { useCallback, useEffect, useRef, useState } from 'react'
import { IconEditOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { MARK_DATA_URL } from './mark.ts'
import { GaeaFrame as BoardConversationFrame, GaeaHomePanel as BoardLauncherHome } from './boardHomes.tsx'
import { BloomFallbackButton } from './bloomFallback.tsx'

// ── 品牌（原 brand-gaea）────────────────────────────────────────────

const PANEL_ID = 'gaea-home'
const DSH_HERO_HEADLINE = '探索未至之境'
const GAEA_HERO_HEADLINE = 'GAEA与你同行'
const V4_WELCOME = '欢迎回来，GAEA 已准备好陪你完成今天的工作'

const HERO_COPY_CSS = `
.gaea-conversation-frame { display: contents; }
.gaea-v4-welcome {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
  text-align: center;
}
.gaea-v4-welcome::before {
  content: "";
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--dsw-alias-label-tertiary);
  border-radius: 50%;
}
[data-gaea-v4-hero-headline] {
  font-size: 40px !important;
  font-weight: 760 !important;
  letter-spacing: -.055em !important;
  line-height: 48px !important;
}
[data-gaea-v4-preview] { display: none !important; }
@media (max-width: 640px) {
  [data-gaea-v4-hero-headline] {
    font-size: 32px !important;
    line-height: 39px !important;
  }
}
`

function GaeaMark(props: { size?: number }) {
  const size = props.size ?? 22
  return (
    <img
      src={MARK_DATA_URL}
      width={size}
      height={size}
      alt=""
      draggable={false}
      style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
    />
  )
}

function GaeaName() {
  return (
    <span
      style={{
        fontWeight: 650,
        fontSize: 15,
        letterSpacing: 0.4,
        color: 'var(--dsw-alias-label-primary)',
        userSelect: 'none',
      }}
    >
      Gaea
    </span>
  )
}

function GaeaHeroMark(props: any) {
  const size = props?.size ?? 40
  return <GaeaMark size={size} />
}

function LegacyGaeaFrame(props: any) {
  const frameRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = frameRef.current
    if (root === null) return

    const applyCopy = () => {
      for (const node of root.querySelectorAll('span')) {
        if (node.textContent?.trim() === DSH_HERO_HEADLINE) {
          node.textContent = GAEA_HERO_HEADLINE
          const titleGroup = node.parentElement
          const headline = titleGroup?.parentElement
          if (headline !== null && headline !== undefined) {
            headline.setAttribute('data-gaea-v4-hero-headline', '')
            const stack = headline.parentElement
            if (stack !== null && !stack.querySelector('.gaea-v4-welcome')) {
              const welcome = document.createElement('div')
              welcome.className = 'gaea-v4-welcome'
              welcome.textContent = V4_WELCOME
              stack.insertBefore(welcome, headline)
            }
          }
        }
        if (node.textContent?.trim() === '预览版') node.setAttribute('data-gaea-v4-preview', '')
      }
    }

    const observer = new MutationObserver(applyCopy)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    applyCopy()
    return () => {
      observer.disconnect()
      root.querySelectorAll('.gaea-v4-welcome').forEach((node) => node.remove())
      root.querySelectorAll('[data-gaea-v4-preview]').forEach((node) => node.removeAttribute('data-gaea-v4-preview'))
      root.querySelectorAll('[data-gaea-v4-hero-headline]').forEach((node) => node.removeAttribute('data-gaea-v4-hero-headline'))
    }
  }, [])

  return (
    <div ref={frameRef} className="gaea-conversation-frame">
      <style>{HERO_COPY_CSS}</style>
      {props.children ?? null}
    </div>
  )
}

function GaeaPanelIcon() {
  return <GaeaMark size={18} />
}

function brandApply(ctx: any): void {
  // Brand: two sidebar slots in one nested inject (ui-brand-official pattern).
  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.inject('sidebar.brand.name', function* () {
      yield ctx.slots.register({ name: 'sidebar.brand.mark', priority: -1 }, GaeaMark)
      yield ctx.slots.register({ name: 'sidebar.brand.name', priority: -1 }, GaeaName)
    }),
  )
  // Conversation hero: brand mark + identity pass-through frame (suppresses
  // the official whale without breaking the wrapped conversation body).
  ctx.slots.inject('conversation.hero.brand.mark', () =>
    ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, GaeaHeroMark),
  )
  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register({ name: 'conversation.hero.frame', id: 'brand-gaea-frame', priority: -1 }, BoardConversationFrame),
  )
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      { name: 'shell.overlay', id: 'brand-gaea-bloom-fallback', order: -90 },
      BloomFallbackButton,
    ),
  )
  // Nav panel: root main keyed slot + sidebar.panellist icon with the same id.
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PANEL_ID }, BoardLauncherHome),
  )
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: PANEL_ID, order: 50, label: 'Gaea 首页' },
      GaeaPanelIcon,
    ),
  )
}

// ── 反馈页签（原 gaea-feedback 客户端半边）───────────────────────────

const FEEDBACK_KIND = 'gaea-feedback'
const FEEDBACK_TAB_ID = `gaea-feedback/feedback`

const FEEDBACK_API = '/api/gaea-feedback'
const FEEDBACK_TYPES: Array<{ value: string; label: string }> = [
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

const FEEDBACK_CSS = `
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

const feedbackTypeLabel = (value: string) => FEEDBACK_TYPES.find((t) => t.value === value)?.label || value
const feedbackFormatTime = (ts: number) => {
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
      const res = await fetch(`${FEEDBACK_API}`, { headers: { accept: 'application/json' } })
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
      const res = await fetch(`${FEEDBACK_API}`, {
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
      const res = await fetch(`${FEEDBACK_API}?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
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
      const res = await fetch(`${FEEDBACK_API}/export`, {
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
      <style>{FEEDBACK_CSS}</style>
      <div className="gfb-form">
        <div className="gfb-row">
          <span className="gfb-label">类型</span>
          {FEEDBACK_TYPES.map((t) => (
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
                  aria-label={`选择 ${feedbackFormatTime(item.ts)} 的反馈`}
                  checked={selected.has(item.id)}
                  onChange={(e) => toggleOne(item.id, e.target.checked)}
                />
                <span className="gfb-badge">{feedbackTypeLabel(item.type)}</span>
                <span className="gfb-time">{feedbackFormatTime(item.ts)}</span>
                {item.preset ? <span className="gfb-meta">来自 {item.preset} 会话</span> : null}
                <button
                  type="button"
                  className="gfb-withdraw"
                  aria-label={`撤回 ${feedbackFormatTime(item.ts)} 的反馈`}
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

function feedbackApply(ctx: any) {
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: FEEDBACK_TAB_ID,
    kind: FEEDBACK_KIND,
    priority: 'extension',
    title: () => '反馈',
    guide: [{
      id: 'feedback', order: 67,
      title: () => '反馈',
      description: () => '对 Gaea 的建议与问题：提交、回看、撤回',
      icon: IconEditOutlineRegular,
    }],
  }), 'gaea-desktop: feedback type')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: FEEDBACK_TAB_ID }, FeedbackTab,
  ))
}

// ── 观感（原 gaea-titlebar）─────────────────────────────────────────

const TITLEBAR_BAD = 'DeepSeek Harness'
const TITLEBAR_GOOD = 'Gaea'
const TITLEBAR_STYLE = [
  '[class$="_input"][contenteditable="true"] { min-height: 120px !important; }',
].join('\n')

function titlebarStart() {
  const fix = () => {
    const title = document.title
    if (title.indexOf(TITLEBAR_BAD) !== -1) document.title = title.split(TITLEBAR_BAD).join(TITLEBAR_GOOD)
  }
  fix()
  try {
    const style = document.createElement('style')
    style.id = 'gaea-titlebar-style'
    style.textContent = TITLEBAR_STYLE
    document.head.appendChild(style)
  } catch {
    // 样式注入失败不拖累标题修复
  }
  try {
    const target = document.querySelector('title') || document.head
    new MutationObserver(fix).observe(target, { childList: true, characterData: true, subtree: true })
  } catch {
    // 观察不到就只靠兜底定时器
  }
  setInterval(fix, 3000)
}

// ── 入口 ────────────────────────────────────────────────────────────

export function apply(ctx: any): void {
  brandApply(ctx)
  feedbackApply(ctx)
  titlebarStart()
}
