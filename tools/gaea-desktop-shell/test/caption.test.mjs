import assert from 'node:assert/strict'
import test from 'node:test'
import { CAPTION_CHANNELS, CAPTION_HEIGHT, captionColor, captionFallback } from '../src/caption.js'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

test('caption height equals the official desktop\'s Windows title bar height', { skip: !existsSync(join(root, 'deepseek-harness', 'apps', 'desktop', 'src', 'windows-layout.ts')) }, () => {
  // 官方常量在基座里：apps/desktop/src/windows-layout.ts 的 WINDOWS_TITLEBAR_HEIGHT；网页侧让位规则按它写死。
  // 基座克隆（deepseek-harness/）不入库——干净树 / 别的检出里没有它时这条跳过：
  // 本机开发树有克隆才做对账，别让它的缺席把干净树验证整步撞红（2026-12-29 发版线钉）。
  const official = readFileSync(join(root, 'deepseek-harness', 'apps', 'desktop', 'src', 'windows-layout.ts'), 'utf8')
  const value = Number(/export const WINDOWS_TITLEBAR_HEIGHT = (\d+)/.exec(official)?.[1])
  assert.ok(Number.isInteger(value), 'official WINDOWS_TITLEBAR_HEIGHT not found')
  assert.equal(CAPTION_HEIGHT, value)
})

test('caption fallback colors follow the system theme (official chromeFallbackFill values)', () => {
  assert.deepEqual(captionFallback(true), { color: '#1b1b1c', symbol: '#f9fafb' })
  assert.deepEqual(captionFallback(false), { color: '#f9fafb', symbol: '#0f1115' })
})

test('caption color: hex passes through lower-cased, rgb / rgba become opaque hex', () => {
  assert.equal(captionColor('#1C1A1E'), '#1c1a1e')
  assert.equal(captionColor('rgb(28, 26, 30)'), '#1c1a1e')
  assert.equal(captionColor('rgba(244, 240, 240, 1)'), '#f4f0f0')
  assert.equal(captionColor('rgba(244.4, 239.6, 240, 0.9)'), '#f4f0f0')
  assert.equal(captionColor('rgb(300, -5, 255)'), '#ff00ff')
})

test('caption color: transparent, short hex, named colors and junk are rejected so the fallback stays', () => {
  for (const bad of ['rgba(0, 0, 0, 0)', 'rgba(12, 12, 12, 0.02)', '#fff', '#12345', 'transparent', 'red', 'var(--x)', '', null, undefined, 42, {}, 'rgb(1,2)']) {
    assert.equal(captionColor(bad), null, String(bad))
  }
})

test('caption channels are fixed names', () => {
  assert.deepEqual(CAPTION_CHANNELS, { color: 'gaea:caption:color', fullscreen: 'gaea:caption:fullscreen', browser: 'gaea:browser' })
})
