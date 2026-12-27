import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARDS, boardById, deepLinkOf, jumpListGroups, parseDeepLink } from '../src/boards.js'

test('boards: ids are unique and every board sits in one of the two groups', () => {
  const ids = BOARDS.map((board) => board.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const board of BOARDS) {
    assert.ok(['core', 'studio', 'system'].includes(board.group), board.id)
    assert.match(board.label, /\S/)
  }
})

test('boards: a board round-trips through its own deep link', () => {
  for (const board of BOARDS) {
    const link = parseDeepLink(deepLinkOf(board.id))
    assert.deepEqual(link, { kind: 'board', id: board.id })
  }
  assert.equal(boardById('cost').label, '造价')
  assert.equal(boardById('nope'), null)
})

test('deep link: open form, trailing separator, case, surrounding blanks', () => {
  assert.deepEqual(parseDeepLink('gaea://open'), { kind: 'open' })
  assert.deepEqual(parseDeepLink('gaea://open/'), { kind: 'open' })
  assert.deepEqual(parseDeepLink('  GAEA://BOARD/cost/  '), { kind: 'board', id: 'cost' })
  assert.deepEqual(parseDeepLink('gaea://board/write:'), { kind: 'board', id: 'write' })
})

test('deep link: everything else is rejected, including unknown boards and other schemes', () => {
  for (const bad of ['gaea://board/nope', 'gaea://board/cost/extra', 'gaea://cost', 'gaea://', 'gaea:', 'http://127.0.0.1:3094/gaea://open',
    'gaea://open?x=1', 'gaea://open#f', 'file:///c/gaea://open', '', undefined, null, 42]) {
    assert.equal(parseDeepLink(bad), null, String(bad))
  }
})

test('jump list: every board becomes one task that launches the shell with its deep link', () => {
  const groups = jumpListGroups({ program: 'C:\\x\\Gaea.exe', iconPath: 'C:\\x\\gaea.ico' })
  assert.deepEqual(groups.map((group) => group.name), ['板块', '工具', '系统'])
  const items = groups.flatMap((group) => group.items)
  assert.equal(items.length, BOARDS.length)
  for (const item of items) {
    assert.equal(item.type, 'task')
    assert.equal(item.program, 'C:\\x\\Gaea.exe')
    assert.equal(item.iconPath, 'C:\\x\\gaea.ico')
    const link = parseDeepLink(item.args[0])
    assert.equal(link.kind, 'board')
    assert.equal(boardById(link.id).label, item.title)
    assert.match(item.description, /^进入/)
  }
  // 板块行只放 core，工具行只放 studio，系统行只放 system
  const groupOf = { 板块: 'core', 工具: 'studio', 系统: 'system' }
  for (const group of groups) {
    for (const item of group.items) {
      assert.equal(boardById(parseDeepLink(item.args[0]).id).group, groupOf[group.name])
    }
  }
  assert.deepEqual(parseDeepLink('gaea://board/market'), { kind: 'board', id: 'market' })
})
