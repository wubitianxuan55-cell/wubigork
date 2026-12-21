import { useEffect, useState } from 'react'

// 手机模式的唯一判定线，与上游布局的抽屉断点同线。只认视口，不认 UA：手机浏览器、
// PWA、鸿蒙壳和桌面窄窗进入同一套手机界面。
export const PHONE_QUERY = '(max-width: 767px)'

// PhoneShell 与 GaeaHomePanel 会同时订阅手机模式；根标记必须按订阅数记账。
// 首页切到板块时先卸载的是 GaeaHomePanel，若它直接 removeAttribute，会把仍在运行的
// PhoneShell 和整套手机面板样式一起摘掉。
let phoneViewCount = 0

export function phoneMatches(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches
  } catch {
    return false
  }
}

export function usePhoneMode(): boolean {
  const [on, setOn] = useState(phoneMatches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(PHONE_QUERY)
    const sync = () => setOn(query.matches)
    sync()
    if (typeof query.addEventListener === 'function') query.addEventListener('change', sync)
    else query.addListener(sync)
    return () => {
      if (typeof query.removeEventListener === 'function') query.removeEventListener('change', sync)
      else query.removeListener(sync)
    }
  }, [])
  useEffect(() => {
    if (!on) {
      if (phoneViewCount === 0) document.documentElement.removeAttribute('data-gaea-phone')
      return
    }
    phoneViewCount += 1
    document.documentElement.setAttribute('data-gaea-phone', '')
    return () => {
      phoneViewCount = Math.max(0, phoneViewCount - 1)
      if (phoneViewCount === 0) document.documentElement.removeAttribute('data-gaea-phone')
    }
  }, [on])
  return on
}
