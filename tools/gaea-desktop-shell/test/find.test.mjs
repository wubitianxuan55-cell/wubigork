import assert from 'node:assert/strict'
import test from 'node:test'
import { FIND_EMPTY_RESULT, FIND_MAX, normalizeFindQuery } from '../src/find.js'

test('find query: defaults are forward, from the top, case-insensitive', () => {
  assert.deepEqual(normalizeFindQuery({ text: '造价' }), { text: '造价', forward: true, findNext: false, matchCase: false })
  assert.deepEqual(normalizeFindQuery({ text: '造价', forward: false, findNext: true, matchCase: true }), { text: '造价', forward: false, findNext: true, matchCase: true })
})

test('find query: anything that is not a string is the empty query (the caller then stops the search)', () => {
  for (const raw of [undefined, null, 'x', 3, {}, { text: 3 }, { text: null }]) {
    assert.equal(normalizeFindQuery(raw).text, '', String(raw))
  }
  assert.deepEqual(normalizeFindQuery({}), { text: '', forward: true, findNext: false, matchCase: false })
})

test('find query: flags are strict booleans, text is capped', () => {
  const query = normalizeFindQuery({ text: 'x'.repeat(FIND_MAX + 50), forward: 0, findNext: 'yes', matchCase: 1 })
  assert.equal(query.text.length, FIND_MAX)
  // 向后找只有严格的 false 算数；findNext / matchCase 只有严格的 true 算数
  assert.equal(query.forward, true)
  assert.equal(query.findNext, false)
  assert.equal(query.matchCase, false)
  assert.equal(normalizeFindQuery({ text: 'x', forward: false }).forward, false)
  // 「没找到」的结果形状是主进程对渲染进程唯一的承诺
  assert.deepEqual(FIND_EMPTY_RESULT, { matches: 0, activeMatchOrdinal: 0 })
})
