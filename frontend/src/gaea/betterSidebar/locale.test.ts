import { describe, expect, it } from 'vitest'
import { createSidebarLocale } from './locale'

describe('betterSidebar locale facade', () => {
  it('supports the three-argument base registration', () => {
    const locale = createSidebarLocale('zh-CN')
    locale.register('base', 'zh', { hello: '你好' })
    expect(locale.bind('base')('hello')).toBe('你好')
  })

  it('supports preview-plugin dictionary registration', () => {
    const locale = createSidebarLocale('zh-CN')
    const dispose = locale.register('office', {
      zh: { loading: '加载中…' },
      en: { loading: 'Loading…' },
    })
    expect(locale.bind('office')('loading')).toBe('加载中…')
    locale.setLocale('en')
    expect(locale.bind('office')('loading')).toBe('Loading…')
    dispose()
    expect(locale.bind('office')('loading')).toBe('loading')
  })
})
