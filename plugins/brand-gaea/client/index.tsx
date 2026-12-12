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

import { MARK_DATA_URL } from './mark.ts'

const PANEL_ID = 'gaea-home'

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
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <GaeaMark size={size} />
      <span
        style={{
          fontWeight: 650,
          fontSize: Math.round(size * 0.65),
          letterSpacing: 1,
          color: 'var(--dsw-alias-label-primary)',
          userSelect: 'none',
        }}
      >
        Gaea
      </span>
    </span>
  )
}

function GaeaFrame(props: any) {
  return props.children ?? null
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
