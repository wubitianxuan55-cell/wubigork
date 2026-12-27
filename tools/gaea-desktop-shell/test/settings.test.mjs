import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CLOSE_ASK, CLOSE_HIDE, CLOSE_QUIT, createSettingsStore, normalizeSettings } from '../src/settings.js'

test('关窗行为只有三个合法值，其余回落到每次询问', () => {
  assert.deepEqual(normalizeSettings(null), { closeAction: CLOSE_ASK, notify: true })
  assert.deepEqual(normalizeSettings('junk'), { closeAction: CLOSE_ASK, notify: true })
  assert.deepEqual(normalizeSettings({ closeAction: 'explode' }), { closeAction: CLOSE_ASK, notify: true })
  assert.deepEqual(normalizeSettings({ closeAction: CLOSE_QUIT }), { closeAction: CLOSE_QUIT, notify: true })
  assert.deepEqual(normalizeSettings({ closeAction: CLOSE_HIDE, other: 1 }), { closeAction: CLOSE_HIDE, notify: true })
  // 任务提醒默认开；只有明确的 false 才关
  assert.deepEqual(normalizeSettings({ notify: false }), { closeAction: CLOSE_ASK, notify: false })
  assert.deepEqual(normalizeSettings({ notify: 0 }), { closeAction: CLOSE_ASK, notify: true })
})

test('设置存取：坏文件当没存过、写不进去不影响用', () => {
  const files = new Map()
  const store = createSettingsStore({
    file: 's.json',
    readFile: (file) => { if (!files.has(file)) throw new Error('ENOENT'); return files.get(file) },
    writeFile: (file, text) => files.set(file, text),
  })
  assert.deepEqual(store.get(), { closeAction: CLOSE_ASK, notify: true })
  assert.deepEqual(store.set({ closeAction: CLOSE_HIDE }), { closeAction: CLOSE_HIDE, notify: true })
  assert.deepEqual(JSON.parse(files.get('s.json')), { closeAction: CLOSE_HIDE, notify: true })
  // 只改提醒开关，关窗行为不动
  assert.deepEqual(store.set({ notify: false }), { closeAction: CLOSE_HIDE, notify: false })
  assert.deepEqual(JSON.parse(files.get('s.json')), { closeAction: CLOSE_HIDE, notify: false })
  files.set('s.json', '{"closeAction":"quit"}')
  assert.deepEqual(createSettingsStore({ file: 's.json', readFile: (f) => files.get(f), writeFile: () => {} }).get(), { closeAction: CLOSE_QUIT, notify: true })
  const broken = createSettingsStore({ file: 's.json', readFile: () => '{nope', writeFile: () => { throw new Error('EACCES') } })
  assert.deepEqual(broken.get(), { closeAction: CLOSE_ASK, notify: true })
  assert.deepEqual(broken.set({ closeAction: CLOSE_QUIT }), { closeAction: CLOSE_QUIT, notify: true })
})
