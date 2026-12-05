// dsh-better-sidebar 官方产物用到的基础控件替身：Button / Input / Switch / Tag / Pill /
// ConnectionIndicator（两个工具函数在 helpers.ts）。
// 观感走 gaea 令牌（类名前缀 dshp-，样式见 primitives.css）；props 面照官方产物的真实用法定。
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactElement, ReactNode } from 'react'
import { StateDot } from '../../contextui/shim/primitives'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary 实底 / outline 描边 / ghost 透明（官方产物只用这三种）。 */
  variant?: 'primary' | 'outline' | 'ghost' | string
  size?: 'xs' | 'sm' | 'md' | 'lg' | string
  /** danger 走 gaea 的危险色。 */
  tone?: 'danger' | 'default' | string
  icon?: ReactNode
}

export function Button(props: ButtonProps): ReactElement {
  const { variant = 'outline', size = 'md', tone, icon, className, children, type, ...rest } = props
  const classes = [
    'dshp-btn',
    `dshp-btn--${variant}`,
    `dshp-btn--${size}`,
    ...(tone !== undefined && tone !== 'default' ? [`dshp-btn--tone-${tone}`] : []),
    ...(className !== undefined && className !== '' ? [className] : []),
  ].join(' ')
  return (
    <button type={type ?? 'button'} className={classes} {...rest}>
      {icon !== undefined && icon !== null && <span className="dshp-btn__icon">{icon}</span>}
      {children}
    </button>
  )
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & { className?: string }

/** 原生 input 透传：官方产物自己管受控值与键盘行为，替身只给外观。 */
export function Input({ className, ...rest }: InputProps): ReactElement {
  return <input className={className === undefined ? 'dshp-input' : `dshp-input ${className}`} {...rest} />
}

export interface SwitchProps {
  checked?: boolean
  /** 回传下一态（不是事件对象）：官方产物直接接 React 的布尔 setter。 */
  onChange?: (next: boolean) => void
  label?: string
  disabled?: boolean
  className?: string
}

export function Switch(props: SwitchProps): ReactElement {
  const { checked = false, onChange, label, disabled, className } = props
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`dshp-switch${checked ? ' is-on' : ''}${className === undefined ? '' : ` ${className}`}`}
      onClick={() => onChange?.(!checked)}
    >
      <span className="dshp-switch__knob" />
    </button>
  )
}

const TAG_TONES = new Set(['quiet', 'inline', 'neutral', 'page', 'head', 'untracked', 'success', 'warn', 'error', 'info', 'danger', 'warning'])

export function Tag(props: { tone?: string; children?: ReactNode; className?: string }): ReactElement {
  const tone = props.tone ?? 'neutral'
  return (
    <span className={`dshp-tag dshp-tag--${TAG_TONES.has(tone) ? tone : 'neutral'}${props.className === undefined ? '' : ` ${props.className}`}`}>
      {props.children}
    </span>
  )
}

export interface PillProps {
  active?: boolean
  onClick?: () => void
  children?: ReactNode
  className?: string
  disabled?: boolean
  title?: string
  size?: string
  /** 状态色圆点（ongoing / done / failed …，与 StateDot 同词表）；缺省不画。 */
  state?: string
}

export function Pill(props: PillProps): ReactElement {
  const { active = false, onClick, children, className, disabled, title, size, state } = props
  return (
    <button
      type="button"
      className={`dshp-pill${active ? ' is-active' : ''}${size !== undefined ? ` dshp-pill--${size}` : ''}${className === undefined ? '' : ` ${className}`}`}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {state !== undefined && state !== '' && <StateDot size={6} state={state} />}
      {children}
    </button>
  )
}

export interface ConnectionIndicatorProps {
  /** connected / connecting / disconnected / recovered（与 ctx.connection.state 同值）。 */
  state?: string
  disconnectedLabel?: string
  connectingLabel?: string
  recoveredLabel?: string
  reconnectActionLabel?: string
  restartActionLabel?: string
  onReconnect?: () => void
}

/** 连接状态条：已连接（或宿主没给状态）时不渲染。 */
export function ConnectionIndicator(props: ConnectionIndicatorProps): ReactElement | null {
  const { state } = props
  if (state === undefined || state === '' || state === 'connected') return null
  const label = state === 'connecting'
    ? (props.connectingLabel ?? '')
    : state === 'recovered'
      ? (props.recoveredLabel ?? '')
      : (props.disconnectedLabel ?? '')
  return (
    <div className={`dshp-conn is-${state}`} role="status">
      <StateDot size={6} state={state === 'recovered' ? 'done' : state === 'connecting' ? 'loading' : 'failed'} />
      <span className="dshp-conn__label">{label}</span>
      {state !== 'recovered' && props.onReconnect !== undefined && props.reconnectActionLabel !== undefined && (
        <Button variant="ghost" size="sm" onClick={props.onReconnect}>
          {props.reconnectActionLabel}
        </Button>
      )}
    </div>
  )
}
