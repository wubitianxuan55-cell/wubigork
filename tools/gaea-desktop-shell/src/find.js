// 页内查找：渲染进程（preload 的查找条）发来的查询在这里收口（纯逻辑，不依赖 electron）。
// 渲染进程只给布尔与字符串，缺省值一律取「正向、从头找、不区分大小写」。

export const FIND_MAX = 500
export const FIND_EMPTY_RESULT = Object.freeze({ matches: 0, activeMatchOrdinal: 0 })

export const FIND_CHANNELS = Object.freeze({
  open: 'gaea:find:open',
  close: 'gaea:find:close',
  next: 'gaea:find:next',
  prev: 'gaea:find:prev',
  result: 'gaea:find:result',
  search: 'gaea:find:search',
  stop: 'gaea:find:stop',
  state: 'gaea:find:state',
})

export function normalizeFindQuery(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    text: typeof source.text === 'string' ? source.text.slice(0, FIND_MAX) : '',
    forward: source.forward !== false,
    findNext: source.findNext === true,
    matchCase: source.matchCase === true,
  }
}
