/**
 * brand-gaea client half:
 *  - occupy the four brand slots (sidebar.brand.mark / sidebar.brand.name /
 *    conversation.hero.brand.mark / conversation.hero.frame);
 *  - register the first Gaea nav panel via the root `main` keyed slot and a
 *    `sidebar.panellist` entry with the same id.
 * Styling reads only --dsw-alias-* theme tokens (M0 item 1: tokens must not
 * fight) plus inline layout, matching the dsh-context third-party shape.
 * Slot contract notes (learned on 0.3.0-alpha.1):
 *  - conversation.hero.frame is a `hoc`-kind slot: the fill receives the
 *    wrapped content as `children` and MUST render it (official PixelWhale
 *    does the same); returning null blanks the whole conversation body.
 *  - hero.brand.mark receives { size } from its owner.
 */

export const inject = ['slots']

import { useEffect, useRef } from 'react'
import { MARK_DATA_URL } from './mark.ts'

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

function GaeaFrame(props: any) {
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

function GaeaHomePanel(props: any) {
  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        boxSizing: 'border-box',
      }}
    >
      <GaeaMark size={56} />
      <div style={{ fontSize: 20, fontWeight: 650 }}>Gaea V5</div>
      <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' }}>
        M0 面板占位 · 主题令牌 --dsw-alias-*
      </div>
    </div>
  )
}

function GaeaPanelIcon() {
  return <GaeaMark size={18} />
}

export function apply(ctx: any): void {
  // Brand: two sidebar slots in one nested inject (ui-brand-official pattern).
  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.inject('sidebar.brand.name', function* () {
      yield ctx.slots.register({ name: 'sidebar.brand.mark' }, GaeaMark)
      yield ctx.slots.register({ name: 'sidebar.brand.name' }, GaeaName)
    }),
  )
  // Conversation hero: brand mark + identity pass-through frame (suppresses
  // the official whale without breaking the wrapped conversation body).
  ctx.slots.inject('conversation.hero.brand.mark', () =>
    ctx.slots.register({ name: 'conversation.hero.brand.mark' }, GaeaHeroMark),
  )
  ctx.slots.inject('conversation.hero.frame', () =>
    ctx.slots.register({ name: 'conversation.hero.frame', id: 'brand-gaea-frame' }, GaeaFrame),
  )
  // Nav panel: root main keyed slot + sidebar.panellist icon with the same id.
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PANEL_ID }, GaeaHomePanel),
  )
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: PANEL_ID, order: 50, label: 'Gaea 首页' },
      GaeaPanelIcon,
    ),
  )
}
