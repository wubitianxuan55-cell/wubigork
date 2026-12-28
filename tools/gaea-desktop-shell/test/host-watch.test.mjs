import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOST_WATCH_INTERVAL_MS, HOST_WATCH_MISSES, createHostWatch } from '../src/host-watch.js'

// 假钟：定时器不真跑，测试自己触发 tick
function harness({ probe, isActive = () => true, missesNeeded = HOST_WATCH_MISSES, intervalMs = HOST_WATCH_INTERVAL_MS } = {}) {
  const timers = new Map()
  let next = 1
  const lost = []
  const watch = createHostWatch({
    probe,
    isActive,
    onLost: () => lost.push(1),
    missesNeeded,
    intervalMs,
    setTimer: (fn, ms) => { const id = next++; timers.set(id, { fn, ms }); return id },
    clearTimer: (id) => timers.delete(id),
  })
  watch.start()
  return { watch, lost, timers }
}

test('默认口径：每 15 秒探一次，连续 3 次不应答才算宿主没了（约 45 秒，避开一次正常重启的停机窗口）', () => {
  assert.equal(HOST_WATCH_INTERVAL_MS, 15_000)
  assert.equal(HOST_WATCH_MISSES, 3)
  const { timers } = harness()
  const all = [...timers.values()]
  assert.equal(all.length, 1)
  assert.equal(all[0].ms, 15_000)
})

test('宿主活着：探测成功，永不回调', async () => {
  let probes = 0
  const { watch, lost } = harness({ probe: async () => { probes++; return true } })
  for (let i = 0; i < 10; i++) await watch.tick()
  assert.equal(lost.length, 0)
  assert.equal(probes, 10)
  assert.equal(watch.misses, 0)
})

test('宿主没了：前 N-1 次失败只累计，第 N 次回调一次并归零', async () => {
  const { watch, lost } = harness({ probe: async () => false })
  assert.equal(await watch.tick(), false)
  assert.equal(await watch.tick(), false)
  assert.equal(lost.length, 0, '两次失败不该回调')
  assert.equal(watch.misses, 2)
  assert.equal(await watch.tick(), true)
  assert.equal(lost.length, 1)
  assert.equal(watch.misses, 0, '回调后重新计数')
  await watch.tick(); await watch.tick()
  assert.equal(lost.length, 1)
  assert.equal(await watch.tick(), true)
  assert.equal(lost.length, 2, '之后每 N 次再回调一次（两分钟三次的保护在调用方那头）')
})

test('中途活过来就归零：两次失败后一次成功，再两次失败仍不回调', async () => {
  let alive = false
  const { watch, lost } = harness({ probe: async () => alive })
  await watch.tick(); await watch.tick()
  alive = true
  await watch.tick()
  assert.equal(watch.misses, 0)
  alive = false
  await watch.tick(); await watch.tick()
  assert.equal(lost.length, 0)
})

test('探测抛错按不应答计（ECONNREFUSED 等）', async () => {
  const { watch, lost } = harness({ probe: async () => { throw new Error('ECONNREFUSED') } })
  await watch.tick(); await watch.tick()
  assert.equal(lost.length, 0)
  await watch.tick()
  assert.equal(lost.length, 1)
})

test('不在应用页面上时不探测、不累计：启动中 / 连接页 / 失败页 / 退出中', async () => {
  let probes = 0
  let active = true
  const { watch, lost } = harness({ probe: async () => { probes++; return false }, isActive: () => active })
  await watch.tick(); await watch.tick()
  assert.equal(watch.misses, 2)
  active = false
  assert.equal(await watch.tick(), false)
  assert.equal(watch.misses, 0, '不在页面上时归零')
  assert.equal(probes, 2, '不在页面上那次不探测')
  active = true
  for (let i = 0; i < 3; i++) await watch.tick()
  assert.equal(lost.length, 1, '重新回到页面后从零数起，三次才回调')
})

test('上一轮探测没回来就跳过本轮，不重复累计', async () => {
  let resolveProbe
  let calls = 0
  const { watch, lost } = harness({
    probe: () => { calls++; return new Promise((resolve) => { resolveProbe = resolve }) },
    missesNeeded: 1,
  })
  const first = watch.tick()
  assert.equal(await watch.tick(), false, '重叠的那轮直接跳过')
  assert.equal(calls, 1)
  resolveProbe(false)
  assert.equal(await first, true)
  assert.equal(lost.length, 1)
})

test('系统唤醒 reset：累计清零', async () => {
  const { watch, lost } = harness({ probe: async () => false })
  await watch.tick(); await watch.tick()
  watch.reset()
  assert.equal(watch.misses, 0)
  await watch.tick(); await watch.tick()
  assert.equal(lost.length, 0)
})

test('start 幂等（不重复设定时器）；stop 清定时器并可再 start；不 start 就没有定时器', () => {
  const bare = createHostWatch({ probe: async () => true, onLost: () => {}, setTimer: () => 1, clearTimer: () => {} })
  assert.equal(bare.running, false, 'createHostWatch 不自动开始：装配处显式 start')
  const { watch, timers } = harness()
  assert.equal(watch.running, true)
  watch.start()
  assert.equal(timers.size, 1)
  watch.stop()
  assert.equal(watch.running, false)
  assert.equal(timers.size, 0)
  watch.start()
  assert.equal(timers.size, 1)
  assert.equal(watch.running, true)
})

test('定时器回调走的就是 tick', async () => {
  let probes = 0
  const { watch, timers } = harness({ probe: async () => { probes++; return true } })
  const timer = [...timers.values()][0]
  timer.fn()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(probes, 1)
})
