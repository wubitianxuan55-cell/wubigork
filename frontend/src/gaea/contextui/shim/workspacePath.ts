// P0 shim for @deepseek-ai/dsh-util-workspace-path.
// Permissive on purpose: the vendored tree only needs path splitting and
// absolute-path detection for file cards to render.
export function pathPartsOf(path: string): { dir: string; directory: string; name: string; stem: string; ext: string } {
  const p = String(path ?? '')
  const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'))
  const name = i >= 0 ? p.slice(i + 1) : p
  const dot = name.lastIndexOf('.')
  const dir = i >= 0 ? p.slice(0, i) : ''
  return { dir, directory: dir, name, stem: dot > 0 ? name.slice(0, dot) : name, ext: dot > 0 ? name.slice(dot + 1) : '' }
}

export function fileAddressFor(...args: unknown[]): string {
  const value = args[0]
  if (typeof value === 'string') return value
  const rec = value as { path?: unknown; address?: unknown } | null
  if (rec && typeof rec.path === 'string') return rec.path
  if (rec && typeof rec.address === 'string') return rec.address
  return ''
}

export function isAbsoluteWorkspacePath(path: string): boolean {
  const p = String(path ?? '')
  return /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('/') || p.startsWith('\\\\')
}

export function resolveWorkspacePath(workspace: unknown, path?: string): string {
  const p = typeof path === 'string' ? path : String(workspace ?? '')
  if (isAbsoluteWorkspacePath(p)) return p
  const root = typeof workspace === 'string' ? workspace : (workspace as { path?: string } | null)?.path ?? ''
  return root ? root.replace(/[\\/]+$/, '') + '/' + p : p
}

export function workspaceTitleOf(workspace: unknown): string {
  if (typeof workspace === 'string') return workspace
  const rec = workspace as { name?: unknown; title?: unknown; path?: unknown } | null
  if (rec && typeof rec.name === 'string') return rec.name
  if (rec && typeof rec.title === 'string') return rec.title
  if (rec && typeof rec.path === 'string') return rec.path
  return ''
}
