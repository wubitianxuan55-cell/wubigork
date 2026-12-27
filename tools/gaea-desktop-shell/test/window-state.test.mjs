import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SIZE, MIN_SIZE, createWindowStateStore, defaultBounds, sanitizeBounds } from '../src/window-state.js'

const FHD = { x: 0, y: 0, width: 1920, height: 1040 }
const SIDE = { x: 1920, y: 0, width: 2560, height: 1400 }

test('默认窗口：大屏 1440×900 居中', () => {
  assert.deepEqual(defaultBounds(FHD), { x: 240, y: 70, ...DEFAULT_SIZE })
})

test('屏幕小就缩到工作区的 90%', () => {
  const small = { x: 0, y: 0, width: 1280, height: 700 }
  const bounds = defaultBounds(small)
  assert.equal(bounds.width, 1152)
  assert.equal(bounds.height, 630)
  assert.equal(bounds.x, 64)
  assert.equal(bounds.y, 35)
})

test('存下来的位置在某块屏里就照用', () => {
  const saved = { x: 2000, y: 40, width: 1200, height: 800 }
  assert.deepEqual(sanitizeBounds(saved, [FHD, SIDE]), saved)
})

test('窗口整个落在所有屏之外 → 回默认（换显示器 / 拔了外接屏）', () => {
  assert.equal(sanitizeBounds({ x: 9999, y: 9999, width: 1200, height: 800 }, [FHD, SIDE]), null)
  assert.equal(sanitizeBounds({ x: -5000, y: 0, width: 1200, height: 800 }, [FHD]), null)
  assert.equal(sanitizeBounds(null, [FHD]), null)
  assert.equal(sanitizeBounds({}, [FHD]), null)
  assert.equal(sanitizeBounds({ x: NaN, y: 0, width: 100, height: 100 }, [FHD]), null)
  assert.equal(sanitizeBounds({ x: 0, y: 0, width: 'wide', height: 100 }, [FHD]), null)
})

test('只露一角不够：至少四成面积在屏内', () => {
  // 宽 1024（最小宽）的窗口只有 409 像素在屏内（39.9%）→ 无效
  assert.equal(sanitizeBounds({ x: 1511, y: 0, width: 1024, height: 600 }, [FHD]), null)
  // 410 像素（40.0%）→ 有效，用户自己摆的半出屏位置照用
  const ok = sanitizeBounds({ x: 1510, y: 0, width: 1024, height: 600 }, [FHD])
  assert.equal(ok.x, 1510)
})

test('最小宽度对齐上游布局的抽屉断点：窄过 1024 侧栏连同导轨会被收进抽屉', () => {
  assert.equal(MIN_SIZE.width, 1024)
})

test('旧版存的窄窗口抬到最小宽度后，右缘探出屏幕的拉回屏内', () => {
  const pulled = sanitizeBounds({ x: 1500, y: 0, width: 900, height: 600 }, [FHD])
  assert.deepEqual(pulled, { x: 1920 - 1024, y: 0, width: 1024, height: 600 })
  // 本来就放得下的不动
  assert.deepEqual(sanitizeBounds({ x: 500, y: 0, width: 900, height: 600 }, [FHD]), { x: 500, y: 0, width: 1024, height: 600 })
})

test('尺寸不小于最小值、取整', () => {
  const bounds = sanitizeBounds({ x: 10.4, y: 20.6, width: 300, height: 100 }, [FHD])
  assert.deepEqual(bounds, { x: 10, y: 21, ...MIN_SIZE })
})

test('窗口位置存取：读写都容错', () => {
  const files = new Map()
  const store = createWindowStateStore({
    file: 'ws.json',
    readFile: (file) => { if (!files.has(file)) throw new Error('ENOENT'); return files.get(file) },
    writeFile: (file, text) => files.set(file, text),
  })
  assert.equal(store.load(), null, '没有存过就是 null')
  store.save({ bounds: { x: 1, y: 2, width: 3, height: 4 }, maximized: true })
  assert.deepEqual(store.load(), { bounds: { x: 1, y: 2, width: 3, height: 4 }, maximized: true })
  files.set('ws.json', '{broken')
  assert.equal(store.load(), null)
  const broken = createWindowStateStore({ file: 'x', readFile: () => 'null', writeFile: () => { throw new Error('EACCES') } })
  assert.equal(broken.load(), null)
  assert.doesNotThrow(() => broken.save({}))
})
