// host-watch.js — 宿主存活守望（2026-12-28）。
// 页面在位时宿主可能整个没了：拉起宿主的程序退出、宿主崩溃、被人在任务管理器里结束。页面里的
// 网关断开不会触发 did-fail-load，壳此前只认「加载失败 / 401 / 渲染进程退出」三路，于是一直停在
// 离线页（08:51 事故：宿主随拉起它的 Windows Job 被静默终止，壳在离线页停了一个小时）。
// 每 15 秒探一次匿名图标路由，连续 3 次不应答（约 45 秒，避开一次正常重启的停机窗口）就回调
// onLost——调用方重新交接，宿主不在位时 openGaea 会交给启动器把它拉回来。宿主只是短暂重启的话
// 页面自己会连回来，守望不动。
// 纯逻辑、不碰 Electron：探测函数、定时器、就绪判定都注入，单测用假钟。

export const HOST_WATCH_INTERVAL_MS = 15_000
export const HOST_WATCH_MISSES = 3

export function createHostWatch({
  probe,
  onLost,
  isActive = () => true,
  intervalMs = HOST_WATCH_INTERVAL_MS,
  missesNeeded = HOST_WATCH_MISSES,
  setTimer = setInterval,
  clearTimer = clearInterval,
}) {
  let timer = null
  let misses = 0
  let probing = false
  const watch = {
    get misses() { return misses },
    get running() { return timer !== null },
    start() {
      if (timer !== null) return
      timer = setTimer(() => void watch.tick(), intervalMs)
    },
    // 一次探测。true = 这一轮判定宿主没了（已回调 onLost）。
    // 上一轮探测还没回来就跳过本轮：本机回环请求 2.5 秒必超时，正常不会重叠，重叠只会在系统刚唤醒时发生。
    async tick() {
      if (probing) return false
      if (!isActive()) { misses = 0; return false }
      probing = true
      let alive = false
      try { alive = (await probe()) === true } catch { alive = false }
      probing = false
      if (alive) { misses = 0; return false }
      misses += 1
      if (misses < missesNeeded) return false
      misses = 0
      onLost()
      return true
    },
    // 系统唤醒：回环网络栈与宿主都可能要一两拍才应答，重新计数
    reset() { misses = 0 },
    stop() {
      if (timer !== null) clearTimer(timer)
      timer = null
      misses = 0
    },
  }
  return watch
}
