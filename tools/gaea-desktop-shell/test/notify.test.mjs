import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createNotifyPolicy, openSessionScript, parseShellMessage } from '../src/notify.js'

const P = 'GaeaShell:b:'
const done = (id, ms, title = '会话') => ({ t: 'done', id, title, ms })
const ask = (id, title = '会话') => ({ t: 'ask', id, title })

function clock(start = 1000000) {
  let now = start
  return { now: () => now, advance: (ms) => { now += ms } }
}

test('只认前缀匹配、形状合法的消息', () => {
  assert.deepEqual(parseShellMessage(P + JSON.stringify({ t: 'busy', n: 2 })), { t: 'busy', n: 2 })
  assert.deepEqual(parseShellMessage(P + JSON.stringify({ t: 'busy', n: -1 })), { t: 'busy', n: 0 })
  assert.deepEqual(parseShellMessage(P + JSON.stringify(done('s1', 4200))), { t: 'done', id: 's1', title: '会话', ms: 4200 })
  assert.deepEqual(parseShellMessage(P + JSON.stringify(ask('s2', '写文档'))), { t: 'ask', id: 's2', title: '写文档' })
  assert.equal(parseShellMessage('GaeaShell:x:{"t":"busy","n":1}'), null, '探针通道不是桥')
  assert.equal(parseShellMessage(P + 'not json'), null)
  assert.equal(parseShellMessage(P + JSON.stringify({ t: 'busy' })), null)
  assert.equal(parseShellMessage(P + JSON.stringify({ t: 'done', title: '没有 id' })), null)
  assert.equal(parseShellMessage(P + JSON.stringify('busy')), null)
  assert.equal(parseShellMessage(null), null)
})

test('标题截到 60 字', () => {
  const row = parseShellMessage(P + JSON.stringify(ask('s', '长'.repeat(100))))
  assert.equal(row.title.length, 60)
})

test('在场不吵：窗口在前台时 done / ask 都不提醒', () => {
  const policy = createNotifyPolicy()
  assert.equal(policy.observe(done('s1', 60000), { present: true }).notify, null)
  assert.equal(policy.observe(ask('s1'), { present: true }).notify, null)
})

test('答完了：短轮不吵，-1（页面打开前就在跑）照常提醒', () => {
  const policy = createNotifyPolicy()
  assert.equal(policy.observe(done('short', 3000)).notify, null)
  assert.equal(policy.observe(done('edge', 9999)).notify, null)
  const late = policy.observe(done('late', -1)).notify
  assert.equal(late.kind, 'done')
  assert.equal(late.sessionId, 'late')
  assert.equal(late.body, '答完了 · 会话')
  assert.equal(policy.observe(done('exactly', 10000)).notify.kind, 'done')
})

test('同会话两分钟内不重复；过了再提醒', () => {
  const time = clock()
  const policy = createNotifyPolicy({ now: time.now })
  assert.ok(policy.observe(ask('s1')).notify)
  assert.equal(policy.observe(ask('s1')).notify, null)
  assert.equal(policy.observe(done('s1', -1)).notify, null)
  time.advance(120001)
  assert.ok(policy.observe(ask('s1')).notify)
  assert.ok(policy.observe(done('other', -1)).notify, '别的会话不受影响')
})

test('等确认提醒带 flash 语义；计数进托盘提示，人回到窗口即清零', () => {
  const policy = createNotifyPolicy()
  assert.equal(policy.tooltip(), 'Gaea')
  policy.observe({ t: 'busy', n: 3 })
  assert.equal(policy.tooltip(), 'Gaea · 3 个会话在跑')
  const { notify } = policy.observe(ask('s9', '部署'))
  assert.equal(notify.kind, 'ask')
  assert.equal(notify.body, '在等你确认 · 部署')
  assert.equal(policy.pendingCount(), 1)
  assert.equal(policy.tooltip(), 'Gaea · 1 个会话在等你确认', '在等的优先于在跑的')
  policy.resetPending()
  assert.equal(policy.tooltip(), 'Gaea · 3 个会话在跑')
})

test('壳 → 页面：会话 id 经 JSON 编码，不拼进源码', () => {
  assert.equal(openSessionScript('abc'), "window.__gaeaShell && typeof window.__gaeaShell.emit === 'function' && window.__gaeaShell.emit({ t: 'open', sessionId: \"abc\" })")
  assert.ok(openSessionScript('x"); alert(1); ("').includes(JSON.stringify('x"); alert(1); ("')))
})
