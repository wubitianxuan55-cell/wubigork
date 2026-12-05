// dsh-resource 文件地址文法。逐字对齐上游 src/client/resource-address.ts（那边由
// tests/resource-address.spec.ts 钉着），只搬宿主桥用得到的几个纯函数。
//
// 地址是官方插件认 tab 身份的键：同一地址 = 同一个 tab。宿主替 gaea 的文件 tab 拼
// 地址时，拼法与插件自己拼的差一个字符（多一层编码、相对与绝对两种拼法）就是两个
// tab，所以这里不自己发明规则。
//
//   dsh-resource://file/session/<会话id>/<路径>   路径相对该会话的工作根，或在会话
//                                                作用域里保持绝对的写法（前导 / 保留）
//   dsh-resource://file/absolute/<路径>            不带会话的绝对路径（旧写法，只需能解析）
//
// 每一段按组件编码；`:` 保持字面量，盘符读起来原样。

export const FILE_ADDRESS_PREFIX = 'dsh-resource://file/'

export type FileAddress =
  | { readonly scope: 'session'; readonly sessionId: string; readonly path: string }
  | { readonly scope: 'absolute'; readonly path: string }

function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%3A/gi, ':')
}

function encodePath(path: string): string {
  return path.split('/').map(encodeSegment).join('/')
}

function isDriveSegment(segment: string | undefined): boolean {
  return segment !== undefined && /^[A-Za-z]:$/.test(segment)
}

/** 会话作用域的文件地址；路径里的反斜杠归一为 `/`，前导 `./` 去掉。 */
export function sessionFileAddress(sessionId: string, path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
  return `${FILE_ADDRESS_PREFIX}session/${encodeSegment(sessionId)}/${encodePath(normalized)}`
}

/** 不带会话的绝对路径地址。 */
export function absoluteFileAddress(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const unc = normalized.startsWith('//')
  const absolute = normalized.replace(/^\/+/, '')
  return `${FILE_ADDRESS_PREFIX}absolute/${unc ? '/' : ''}${encodePath(absolute)}`
}

/** 把地址读回成组成部分；不是文件地址、或某段编码非法时回 undefined。 */
export function parseFileAddress(address: string): FileAddress | undefined {
  try {
    if (!address.startsWith(FILE_ADDRESS_PREFIX)) return undefined
    const end = address.search(/[?#]/)
    const [scope, ...rest] = address.slice(FILE_ADDRESS_PREFIX.length, end === -1 ? undefined : end).split('/')
    if (scope === 'session') {
      const [id, ...segments] = rest
      if (id === undefined || id === '' || segments.length === 0) return undefined
      return { scope, sessionId: decodeURIComponent(id), path: segments.map(decodeURIComponent).join('/') }
    }
    if (scope === 'absolute') {
      // 首段为空且后面还有段 = UNC 的 `//`；只有空首段不算路径。
      const unc = rest[0] === '' && rest.length > 1
      const segments = (unc ? rest.slice(1) : rest).map(decodeURIComponent)
      if (segments.length === 0 || segments[0] === '') return undefined
      if (unc) return { scope, path: `//${segments.join('/')}` }
      return { scope, path: isDriveSegment(segments[0]) ? segments.join('/') : `/${segments.join('/')}` }
    }
    return undefined
  } catch {
    // decodeURIComponent 遇到非法转义抛 URIError。
    return undefined
  }
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:[/\\]/.test(path) || path.startsWith('\\\\')
}

/**
 * 调用方手里的路径 → 地址：恒为会话作用域。相对路径、或落在会话工作根之内的绝对路径
 * 用相对写法；工作根之外的绝对路径（或工作根未知）保持绝对写法（上游 fileAddressFor
 * 的镜像——插件自己给文件开 tab 时走的就是它，宿主按同一规则拼才能与插件开的同一个
 * 文件对上）。
 */
export function fileAddressFor(sessionId: string, cwd: string | undefined, path: string): string {
  const normalized = path.replace(/\\/g, '/')
  if (!isAbsolutePath(normalized)) return sessionFileAddress(sessionId, normalized)
  const root = cwd === undefined ? '' : cwd.replace(/\\/g, '/').replace(/\/+$/, '')
  if (root !== '' && normalized === root) return sessionFileAddress(sessionId, '')
  if (root !== '' && normalized.startsWith(`${root}/`)) return sessionFileAddress(sessionId, normalized.slice(root.length + 1))
  return sessionFileAddress(sessionId, normalized)
}

// 上游 path-line.ts 的 splitTrailingLineSpec：`:<行>` / `:<行>-<尾>` / `:<行>:<列>`，
// 行号无前导零；前面不足两个字符的不算（`C:131` 的 C 只可能是盘符）。
const TRAILING_LINE_SPEC = /:([1-9]\d{0,8})(?:-([1-9]\d{0,8}))?(?::([1-9]\d{0,8}))?$/u

/**
 * 地址指向的文件名（上游 native/index.ts 的 fileTitleOf）。宿主给资源类类型登记的
 * title() 用它：一条资源 tab 以地址为身份，tab 条上要写文件名而不是类型的名字。
 * 末尾带 `:行号` 时取的是文件（上游 #826）。
 */
export function fileTitleOf(address: string): string | undefined {
  const parsed = parseFileAddress(address)
  if (parsed === undefined) return undefined
  const spec = TRAILING_LINE_SPEC.exec(parsed.path)
  let path = parsed.path
  if (spec !== null && spec.index >= 2) {
    const line = Number(spec[1])
    const end = spec[2] === undefined ? line : Number(spec[2])
    if (end >= line) path = parsed.path.slice(0, spec.index)
  }
  const segments = path.split('/').filter((segment) => segment !== '')
  return segments.length === 0 ? undefined : segments[segments.length - 1]
}
