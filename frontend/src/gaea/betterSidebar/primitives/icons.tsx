// dsh-better-sidebar 官方产物读取、而基础替身（contextui/shim/primitives.tsx）没有的图标。
// 一律 16×16 线性图标，与 DSH 的 Regular 系同族观感；画法自绘，不搬上游路径数据。
import type { ReactElement, ReactNode } from 'react'
import type { IconComponent, IconProps } from '../../contextui/shim/primitives'

function outline(children: ReactNode, className = ''): IconComponent {
  function Icon(props: IconProps): ReactElement {
    return (
      <svg
        className={(props.className ?? '') + (className === '' ? '' : ` ${className}`)}
        width={props.size ?? 16}
        height={props.size ?? 16}
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={props.style}
      >
        {children}
      </svg>
    )
  }
  return Icon
}

function filled(children: ReactNode): IconComponent {
  function Icon(props: IconProps): ReactElement {
    return (
      <svg
        className={props.className ?? ''}
        width={props.size ?? 16}
        height={props.size ?? 16}
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        style={props.style}
      >
        {children}
      </svg>
    )
  }
  return Icon
}

export const IconRefreshOutlineRegular = outline(
  <>
    <path d="M13.5 8a5.5 5.5 0 1 1-1.62-3.9" />
    <path d="M13.5 2.5v3h-3" />
  </>,
)
export const IconLoadingOutlineRegular = outline(<path d="M13.5 8A5.5 5.5 0 1 1 8 2.5" />, 'dshp-icon-spin')
export const IconCodeOutlineRegular = outline(
  <>
    <path d="M5.5 4.5 2 8l3.5 3.5" />
    <path d="M10.5 4.5 14 8l-3.5 3.5" />
  </>,
)
export const IconChevronRightOutlineRegular = outline(<path d="m6 3.5 4.5 4.5L6 12.5" />)
export const IconChevronUpOutlineRegular = outline(<path d="M3.5 10 8 5.5l4.5 4.5" />)
export const IconChevronDownOutlineRegular = outline(<path d="M3.5 6 8 10.5 12.5 6" />)
export const IconChevronsUpDownOutlineRegular = outline(
  <>
    <path d="m5 6 3-3 3 3" />
    <path d="m5 10 3 3 3-3" />
  </>,
)
export const IconCloseFillRegular = filled(
  <path d="M3.3 2.2 8 6.9l4.7-4.7a.8.8 0 0 1 1.1 1.1L9.1 8l4.7 4.7a.8.8 0 0 1-1.1 1.1L8 9.1l-4.7 4.7a.8.8 0 0 1-1.1-1.1L6.9 8 2.2 3.3a.8.8 0 0 1 1.1-1.1z" />,
)
export const IconStopFillRegular = filled(<rect x="3.5" y="3.5" width="9" height="9" rx="1.2" />)
export const IconEditOutlineRegular = outline(
  <>
    <path d="M9.5 3.5 12.5 6.5 5.5 13.5H2.5v-3z" />
    <path d="M8 5 11 8" />
  </>,
)
export const IconTrashOutlineRegular = outline(
  <>
    <path d="M2.5 4.5h11" />
    <path d="M6 4.5v-2h4v2" />
    <path d="M3.5 4.5 4.2 13.5h7.6l.7-9" />
    <path d="M6.5 7.5v4M9.5 7.5v4" />
  </>,
)
export const IconFolderOpenRegular = outline(
  <>
    <path d="M1.8 13 3 5.5h10.5l1.2 6.2a1 1 0 0 1-1 1.3H2.8a1 1 0 0 1-1-1z" />
    <path d="M3 5.5 2.6 3.8a.8.8 0 0 1 .8-1h2.8l1.3 1.5h4.9a.8.8 0 0 1 .8.7l.3 2.5" />
  </>,
)
export const IconEllipsisOutlineRegular = outline(
  <>
    <circle cx="3" cy="8" r="1.1" />
    <circle cx="8" cy="8" r="1.1" />
    <circle cx="13" cy="8" r="1.1" />
  </>,
)
export const IconUserOutlineRegular = outline(
  <>
    <circle cx="8" cy="5" r="2.8" />
    <path d="M2.5 14a5.5 5.5 0 0 1 11 0" />
  </>,
)
export const IconPlayOutlineRegular = outline(
  <path d="M4.5 2.8v10.4a.5.5 0 0 0 .77.42l8.1-5.2a.5.5 0 0 0 0-.84l-8.1-5.2a.5.5 0 0 0-.77.42z" />,
)
export const IconGlobeOutlineRegular = outline(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M2 8h12" />
    <path d="M8 2a9.5 9.5 0 0 1 0 12 9.5 9.5 0 0 1 0-12z" />
  </>,
)
export const IconArchiveOutlineRegular = outline(
  <>
    <rect x="2" y="2.5" width="12" height="3" rx=".8" />
    <path d="M3 5.5v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-7" />
    <path d="M6.5 8.5h3" />
  </>,
)
export const IconLinkOutlineRegular = outline(
  <>
    <path d="M6.5 9.5 9.5 6.5" />
    <path d="M7.8 4.3 9.3 2.8a2.8 2.8 0 0 1 4 4L11.7 8.3" />
    <path d="M8.2 11.7 6.7 13.2a2.8 2.8 0 0 1-4-4l1.5-1.5" />
  </>,
)
export const IconContextInjectionOutlineRegular = outline(
  <>
    <path d="M5.5 2.5h-3v11h3" />
    <path d="M10.5 2.5h3v11h-3" />
    <path d="M6.2 8h3.6" />
    <path d="m7.9 6.1 1.9 1.9-1.9 1.9" />
  </>,
)
export const IconWarningTriangleOutlineRegular = outline(
  <>
    <path d="M8 2.2 14.6 13.5H1.4z" />
    <path d="M8 6.5v3.2" />
    <path d="M8 11.9v.2" />
  </>,
)
export const IconTreeCornerRegular = outline(<path d="M3 2.5V9a3 3 0 0 0 3 3h7.5" />)
export const IconThinkOutlineRegular = outline(
  <>
    <path d="M8 1.8a4.7 4.7 0 0 0-2.7 8.5c.5.4.7.9.7 1.4v.3h4v-.3c0-.5.2-1 .7-1.4A4.7 4.7 0 0 0 8 1.8z" />
    <path d="M6.2 14h3.6" />
  </>,
)
export const IconSendOutlineRegular = outline(
  <>
    <path d="M14 2 1.8 7.2l4.6 2.2L8.5 14z" />
    <path d="M14 2 6.4 9.4" />
  </>,
)
export const IconQuestionOutlineRegular = outline(
  <>
    <circle cx="8" cy="8" r="6.2" />
    <path d="M6.2 6.2A1.9 1.9 0 0 1 9.9 6.7c0 1.3-1.9 1.4-1.9 2.8" />
    <path d="M8 12v.2" />
  </>,
)
export const IconPlanOutlineRegular = outline(
  <>
    <path d="M6 4h7.5M6 8h7.5M6 12h7.5" />
    <path d="m2.2 4 .8.8 1.3-1.5" />
    <path d="M2.5 8h1" />
    <path d="M2.5 12h1" />
  </>,
)
export const IconPaperclipOutlineRegular = outline(
  <path d="m12.6 7.4-4.9 4.9a3 3 0 0 1-4.2-4.2l5.6-5.6a2 2 0 0 1 2.8 2.8L6.4 10.8a1 1 0 0 1-1.4-1.4l4.5-4.5" />,
)
export const IconNewChatOutlineRegular = outline(
  <>
    <path d="M13.5 9.5a1.5 1.5 0 0 1-1.5 1.5H5.5L2 14V4a1.5 1.5 0 0 1 1.5-1.5h8.5A1.5 1.5 0 0 1 13.5 4z" />
    <path d="M8 4.8v3.4M6.3 6.5h3.4" />
  </>,
)
export const IconListPenOutlineRegular = outline(
  <>
    <path d="M2.5 4h7M2.5 8h4.5M2.5 12h4.5" />
    <path d="m13.7 5.3-4.9 4.9-.9 2.4 2.4-.9 4.9-4.9a1.1 1.1 0 0 0-1.5-1.5z" />
  </>,
)
export const IconFullscreenOutlineRegular = outline(
  <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />,
)
export const IconDownloadOutlineRegular = outline(
  <>
    <path d="M8 2.5v7.5" />
    <path d="m4.8 7 3.2 3.2L11.2 7" />
    <path d="M2.5 11.5v2h11v-2" />
  </>,
)
export const IconSettingsOutlineRegular = outline(
  <>
    <circle cx="8" cy="8" r="2.1" />
    <path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1" />
  </>,
)
