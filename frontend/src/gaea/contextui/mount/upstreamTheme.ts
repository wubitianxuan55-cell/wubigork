// Upstream scopes its light-only structural rules (card shadows, radius, padding)
// to `body:not([data-ds-dark-theme])`. gaea toggles dark through its own store, so
// the flag is mirrored onto <body> for as long as the app runs: the document-level
// owner below keeps it in step with the store, and a context mount (tab or modal)
// may re-assert the same value without ever clearing it on unmount — otherwise
// every vendored surface lost its dark scoping whenever no context view was open.
import { useLayoutEffect } from 'react'
import { useAppStore } from '../../../stores/appStore'

function syncUpstreamTheme(dark: boolean): void {
  if (typeof document === 'undefined') return
  if (dark) document.body.setAttribute('data-ds-dark-theme', '')
  else document.body.removeAttribute('data-ds-dark-theme')
}

/** Re-assert the app's dark scope while a vendored mount is alive. */
export function useUpstreamTheme(dark: boolean | undefined): void {
  useLayoutEffect(() => {
    if (dark === undefined) return
    syncUpstreamTheme(dark)
  }, [dark])
}

/** Document-level owner of the dark scope: mount once at the app root. */
export function UpstreamThemeFlag(): null {
  const dark = useAppStore((state) => state.darkMode)
  useUpstreamTheme(dark)
  return null
}
