// Shared A/B flag for the vendored context view (office + wenxue boards).
// Default on; ?ctx=legacy or localStorage['gaea.ctx.upstream']='0' reverts.
export function upstreamContextEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const query = new URLSearchParams(window.location.search).get('ctx')?.toLowerCase()
    if (query === 'legacy') return false
    if (query === 'upstream') return true
    // 测试环境恒走旧视图：既有用例断言的是旧 DOM；上游视图的用例显式给 query。
    if (import.meta.env.MODE === 'test') return false
    // 正式壳没有 query 串：显式关回旧视图的开关走 localStorage。
    return window.localStorage.getItem('gaea.ctx.upstream') !== '0'
  } catch {
    return true
  }
}
