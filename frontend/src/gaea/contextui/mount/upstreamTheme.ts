// Upstream scopes its light-only structural rules (card shadows, radius, padding)
// to `body:not([data-ds-dark-theme])`. gaea toggles dark through its own store, so
// the flag is mirrored onto <body> here while a mount is alive — refcounted, since
// the tab and the modal can both be mounted — and removed when the last one goes.
import { useLayoutEffect } from 'react'

let users = 0

export function useUpstreamTheme(dark: boolean | undefined): void {
  useLayoutEffect(() => {
    if (dark !== true || typeof document === 'undefined') return
    users++
    document.body.setAttribute('data-ds-dark-theme', '')
    return () => {
      users--
      if (users <= 0) {
        users = 0
        document.body.removeAttribute('data-ds-dark-theme')
      }
    }
  }, [dark])
}
