import assert from 'node:assert/strict'
import test from 'node:test'
import { STALE_SLACK_MS, isStale, parseBuildManifest, relaunchArgs, sourceMtime } from '../src/stale.js'

const DIR = 'C:\\repo\\tools\\gaea-desktop-shell'
const files = new Map([
  [`${DIR}\\build.mjs`, 1000],
  [`${DIR}\\package.json`, 2000],
  [`${DIR}\\src\\main.js`, 3000],
  [`${DIR}\\src\\preload.cjs`, 5000],
])
const fake = {
  readdir: (dir) => (dir.endsWith('src') ? ['main.js', 'preload.cjs'] : []),
  stat: (file) => {
    if (!files.has(file)) throw new Error('ENOENT')
    return { mtimeMs: files.get(file) }
  },
}

test('build manifest: reads version and builtAt, rejects anything else', () => {
  assert.deepEqual(parseBuildManifest('{"version":"0.2.0","builtAt":"2026-12-27T12:00:00.000Z","electron":"44.11.5"}'), { version: '0.2.0', builtAt: '2026-12-27T12:00:00.000Z' })
  assert.equal(parseBuildManifest('nope'), null)
  assert.equal(parseBuildManifest('{"version":1,"builtAt":"x"}'), null)
  assert.equal(parseBuildManifest('null'), null)
  assert.equal(parseBuildManifest(''), null)
})

test('source mtime: the newest of build.mjs, package.json and every src file', () => {
  assert.deepEqual(sourceMtime(DIR, fake), { mtimeMs: 5000, file: 'src\\preload.cjs' })
  files.set(`${DIR}\\src\\preload.cjs`, 1)
  assert.deepEqual(sourceMtime(DIR, fake), { mtimeMs: 3000, file: 'src\\main.js' })
})

test('source mtime: a directory that cannot be read reports 0 (caller then stays silent)', () => {
  assert.deepEqual(sourceMtime('C:\\missing', { readdir: () => { throw new Error('ENOENT') }, stat: () => { throw new Error('ENOENT') } }), { mtimeMs: 0, file: null })
})

test('stale: source newer than the build is stale, with one second of slack for the same-instant case', () => {
  const builtAt = '2026-12-27T12:00:00.000Z'
  const built = Date.parse(builtAt)
  assert.equal(isStale({ mtimeMs: built + STALE_SLACK_MS + 1 }, builtAt), true)
  assert.equal(isStale({ mtimeMs: built + 500 }, builtAt), false)
  assert.equal(isStale({ mtimeMs: built }, builtAt), false)
  assert.equal(isStale({ mtimeMs: built - 1 }, builtAt), false)
})

test('stale: no readable source or no readable build time never reports stale', () => {
  assert.equal(isStale({ mtimeMs: 0, file: null }, '2026-12-27T12:00:00.000Z'), false)
  assert.equal(isStale(null, '2026-12-27T12:00:00.000Z'), false)
  assert.equal(isStale({ mtimeMs: 9e15 }, 'not a date'), false)
  assert.equal(isStale({ mtimeMs: 9e15 }, undefined), false)
})

test('relaunch args: drops debug ports and handoff urls, keeps --autostart only', () => {
  assert.deepEqual(relaunchArgs(['--inspect=9229', 'http://127.0.0.1:3094/?token=abc', '--autostart']), ['--autostart'])
  assert.deepEqual(relaunchArgs(['--inspect=9229', 'http://127.0.0.1:3094/?token=abc']), [])
  assert.deepEqual(relaunchArgs([]), [])
})
