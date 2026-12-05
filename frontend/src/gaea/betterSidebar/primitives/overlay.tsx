// dsh-better-sidebar 官方产物用到的浮层替身：Menu / MenuSurface / Modal / Tooltip。
// 基础替身里 Menu 返回 null、Tooltip 只是 title 属性，而官方产物的右键菜单、排序菜单、
// 提交模型下拉、确认框都靠这几个件，所以在这里做真的。
// （useDismissOnOutsidePointer 在 hooks.ts。）
import { createPortal } from 'react-dom'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { IconCheckOutlineRegular } from '../../contextui/shim/primitives'
import { IconCloseFillRegular } from './icons'

/** 菜单项：普通项按 id 回调；separator 画分隔线；label 是不可点的分组标题（文案在 text）。 */
export interface MenuItem {
  id?: string
  type?: 'separator' | 'label'
  label?: ReactNode
  text?: ReactNode
  icon?: ReactNode
  disabled?: boolean
  danger?: boolean
  description?: ReactNode
  checked?: boolean
  selected?: boolean
}

export interface MenuProps {
  open: boolean
  onClose: () => void
  items: readonly MenuItem[]
  onSelect?: (id: string) => void
  /** 触发元素：由 Menu 自己渲染（外面那层 span 量位置），开合状态仍由调用方管。 */
  anchor?: ReactElement | null
  /** 指针点锚定（右键菜单）：给了就优先于 anchor 的矩形。 */
  anchorPoint?: { x: number; y: number } | null
  x?: number
  y?: number
  portal?: boolean
  align?: 'start' | 'end'
  compact?: boolean
  autoFocus?: boolean
  selectedId?: string
  selectedIds?: readonly string[]
  role?: string
  className?: string
}

const VIEWPORT_MARGIN = 6
const ANCHOR_GAP = 4

function itemNodes(root: HTMLElement | null): HTMLElement[] {
  return root === null
    ? []
    : [...root.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')]
}

/**
 * 下拉 / 右键菜单。官方产物的调用方自己控制 open 并在 onSelect 里收尾，
 * 所以这里选中后不替调用方关闭。
 */
export function Menu(props: MenuProps): ReactElement | null {
  const { open, onClose, items, onSelect, anchor, anchorPoint, x, y, align = 'start', compact, autoFocus, selectedId, selectedIds, role, className } = props
  const anchorRef = useRef<HTMLSpanElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    const popup = popupRef.current
    if (popup === null) return
    const popupWidth = popup.offsetWidth
    const popupHeight = popup.offsetHeight
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const rect = anchorRef.current?.getBoundingClientRect()
    const point = anchorPoint !== undefined && anchorPoint !== null
      ? anchorPoint
      : x !== undefined || y !== undefined ? { x: x ?? 0, y: y ?? 0 } : undefined
    let top: number
    let left: number
    if (point !== undefined) {
      left = point.x
      top = point.y
    } else if (rect !== undefined) {
      left = align === 'end' ? rect.right - popupWidth : rect.left
      top = rect.bottom + ANCHOR_GAP
      // 下方放不下、上方放得下：翻到触发元素上面。
      if (top + popupHeight > viewportHeight - VIEWPORT_MARGIN && rect.top - ANCHOR_GAP - popupHeight >= VIEWPORT_MARGIN) {
        top = rect.top - ANCHOR_GAP - popupHeight
      }
    } else {
      left = VIEWPORT_MARGIN
      top = VIEWPORT_MARGIN
    }
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, viewportWidth - popupWidth - VIEWPORT_MARGIN))
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, viewportHeight - popupHeight - VIEWPORT_MARGIN))
    setPosition({ top, left })
  }, [open, items, align, anchorPoint, x, y])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null
      if (target === null) return
      if (popupRef.current?.contains(target) || anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open, onClose])

  useEffect(() => {
    if (!open || !autoFocus) return
    const nodes = itemNodes(popupRef.current)
    const current = selectedId === undefined
      ? undefined
      : nodes.find((node) => node.dataset.itemId === selectedId)
    ;(current ?? nodes[0])?.focus()
  }, [open, autoFocus, selectedId, position])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const nodes = itemNodes(popupRef.current)
    const currentIndex = nodes.findIndex((node) => node === document.activeElement)
    let nextIndex = currentIndex
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % nodes.length
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + nodes.length) % nodes.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = nodes.length - 1
    else if (event.key === 'Escape' || event.key === 'Tab') {
      onClose()
      return
    } else {
      return
    }
    event.preventDefault()
    nodes[nextIndex]?.focus()
  }

  return (
    <>
      {anchor !== undefined && anchor !== null && (
        <span ref={anchorRef} className="dshp-menu__anchor" aria-haspopup="menu" aria-expanded={open}>
          {anchor}
        </span>
      )}
      {open && createPortal(
        <div
          ref={popupRef}
          role={role ?? 'menu'}
          className={`dshp-menu${compact ? ' is-compact' : ''}${className === undefined ? '' : ` ${className}`}`}
          style={position === null
            ? { position: 'fixed', visibility: 'hidden', top: 0, left: 0 }
            : { position: 'fixed', top: position.top, left: position.left }}
          onKeyDown={onKeyDown}
        >
          {items.map((item, index) => {
            if (item.type === 'separator') return <div key={item.id ?? `sep-${index}`} role="separator" className="dshp-menu__separator" />
            if (item.type === 'label') return <div key={item.id ?? `label-${index}`} className="dshp-menu__label">{item.text ?? item.label}</div>
            const id = item.id ?? ''
            const chosen = item.selected === true || id === selectedId || (selectedIds?.includes(id) ?? false)
            const classes = [
              'dshp-menu__item',
              chosen ? 'is-selected' : '',
              item.danger === true ? 'is-danger' : '',
              item.disabled === true ? 'is-disabled' : '',
            ].filter(Boolean).join(' ')
            return (
              <div
                key={item.id ?? index}
                role="menuitem"
                tabIndex={-1}
                data-item-id={id}
                className={classes}
                aria-disabled={item.disabled === true || undefined}
                aria-checked={item.checked !== undefined ? item.checked : undefined}
                onClick={() => {
                  if (item.disabled === true || item.id === undefined) return
                  onSelect?.(item.id)
                }}
              >
                {item.icon !== undefined && item.icon !== null && <span className="dshp-menu__icon">{item.icon}</span>}
                <span className="dshp-menu__text">
                  {item.label}
                  {item.description !== undefined && item.description !== null && item.description !== '' && (
                    <span className="dshp-menu__desc">{item.description}</span>
                  )}
                </span>
                {chosen && <span className="dshp-menu__check"><IconCheckOutlineRegular size={14} /></span>}
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </>
  )
}

export function MenuSurface(props: {
  className?: string
  role?: string
  variant?: string
  size?: string
  compact?: boolean
  children?: ReactNode
}): ReactElement {
  const classes = [
    'dshp-menu-surface',
    props.variant === undefined ? '' : `is-${props.variant}`,
    props.size === undefined ? '' : `is-${props.size}`,
    props.compact === true ? 'is-compact' : '',
    props.className ?? '',
  ].filter(Boolean).join(' ')
  return <div role={props.role ?? 'menu'} className={classes}>{props.children}</div>
}

export interface ModalProps {
  open?: boolean
  onClose?: () => void
  title?: ReactNode
  closeLabel?: string
  footer?: ReactNode
  className?: string
  children?: ReactNode
}

/** 模态确认框：遮罩点击与 Esc 关闭，标题栏右侧带关闭钮。 */
export function Modal(props: ModalProps): ReactElement | null {
  const { open = false, onClose, title, closeLabel, footer, className, children } = props
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose?.()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [open, onClose])
  if (!open) return null
  const hasHead = title !== undefined && title !== null
  return createPortal(
    <div
      className="dshp-modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={hasHead && typeof title === 'string' ? title : undefined} className={`dshp-modal${className === undefined ? '' : ` ${className}`}`}>
        <div className={hasHead ? 'dshp-modal__head' : 'dshp-modal__head is-bare'}>
          {hasHead && <div className="dshp-modal__title">{title}</div>}
          {closeLabel !== undefined && (
            <button type="button" className="dshp-modal__close" aria-label={closeLabel} onClick={() => onClose?.()}>
              <IconCloseFillRegular size={14} />
            </button>
          )}
        </div>
        <div className="dshp-modal__body">{children}</div>
        {footer !== undefined && footer !== null && <div className="dshp-modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export interface TooltipProps {
  label?: ReactNode
  /** top / bottom / before（左）/ after（右）。 */
  side?: 'top' | 'bottom' | 'left' | 'right' | 'before' | 'after' | string
  delayMs?: number
  children?: ReactNode
  className?: string
  portal?: boolean
  maxWidth?: number
}

/** 悬停 / 聚焦提示：延迟出现，定位到挂载点的某一侧，固定定位挂到 body。 */
export function Tooltip(props: TooltipProps): ReactElement {
  const { label, side = 'top', delayMs = 350, children, className, maxWidth } = props
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [shown, setShown] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  const cancel = (): void => {
    if (timer.current !== undefined) window.clearTimeout(timer.current)
    timer.current = undefined
  }
  const show = (): void => {
    cancel()
    timer.current = window.setTimeout(() => setShown(true), delayMs)
  }
  const hide = (): void => {
    cancel()
    setShown(false)
  }
  useEffect(() => cancel, [])

  useLayoutEffect(() => {
    if (!shown) {
      setPosition(null)
      return
    }
    const anchor = anchorRef.current?.getBoundingClientRect()
    const tip = tipRef.current
    if (anchor === undefined || tip === null) return
    const tipWidth = tip.offsetWidth
    const tipHeight = tip.offsetHeight
    let top = anchor.top - tipHeight - ANCHOR_GAP
    let left = anchor.left + anchor.width / 2 - tipWidth / 2
    if (side === 'bottom') top = anchor.bottom + ANCHOR_GAP
    else if (side === 'before' || side === 'left') {
      top = anchor.top + anchor.height / 2 - tipHeight / 2
      left = anchor.left - tipWidth - ANCHOR_GAP
    } else if (side === 'after' || side === 'right') {
      top = anchor.top + anchor.height / 2 - tipHeight / 2
      left = anchor.right + ANCHOR_GAP
    }
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - tipWidth - VIEWPORT_MARGIN))
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - tipHeight - VIEWPORT_MARGIN))
    setPosition({ top, left })
  }, [shown, side, label])

  return (
    <span
      ref={anchorRef}
      className={`dshp-tip-anchor${className === undefined ? '' : ` ${className}`}`}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {shown && createPortal(
        <div
          ref={tipRef}
          role="tooltip"
          className="dshp-tooltip"
          style={{
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            maxWidth: maxWidth ?? 240,
            visibility: position === null ? 'hidden' : 'visible',
          }}
        >
          {label}
        </div>,
        document.body,
      )}
    </span>
  )
}
