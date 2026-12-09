import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 官方产物脚本在 jsdom 里加载不了（vendor bundle 走 script 标签）：stub 掉加载与
// 取回，用假插件对象验证宿主装配面（槽位声明/服务提供/apply 调用/变体观察）。
vi.mock('../betterSidebar/moduleLoader', () => ({
  installModuleLoader: vi.fn(),
  importRegistered: vi.fn(),
  loadModuleScript: vi.fn().mockResolvedValue(undefined),
  isModuleRegistered: vi.fn().mockReturnValue(true),
}))

import { activateBloomTheme, HOST_DECLARED_SLOTS, migrateLegacyThemeStorage } from './boot'
import { createBloomThemeService, getBloomOverrideSnapshot, subscribeBloomOverrides } from './themeService'
import { importRegistered } from '../betterSidebar/moduleLoader'

const storeStub = {
  getMode: () => 'dark' as const,
  isDark: () => true,
  setMode: vi.fn(),
}

beforeEach(() => {
  localStorage.clear()
  document.body.removeAttribute('data-bloom-variant')
  document.body.removeAttribute('style')
  vi.mocked(importRegistered).mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('migrateLegacyThemeStorage', () => {
  it('gaea-theme 旧值迁移到上游键', () => {
    localStorage.setItem('gaea-theme', 'lapis')
    expect(migrateLegacyThemeStorage()).toBe(true)
    expect(localStorage.getItem('dsh-bloom-variant')).toBe('lapis')
  })

  it('上游键已有值时不迁移', () => {
    localStorage.setItem('gaea-theme', 'cinnabar')
    localStorage.setItem('dsh-bloom-variant', 'mist')
    expect(migrateLegacyThemeStorage()).toBe(false)
    expect(localStorage.getItem('dsh-bloom-variant')).toBe('mist')
  })

  it('两键皆空时不迁移', () => {
    expect(migrateLegacyThemeStorage()).toBe(false)
  })
})

describe('activateBloomTheme', () => {
  it('装配宿主：声明槽位、提供 slots/theme 服务、调 apply', async () => {
    let receivedCtx: Record<string, unknown> | undefined
    vi.mocked(importRegistered).mockImplementation(() => ({
      inject: ['slots'],
      apply: (ctx: Record<string, unknown>) => {
        receivedCtx = ctx
      },
    }))
    const activation = await activateBloomTheme({ locale: 'zh-CN', store: storeStub })
    expect(receivedCtx).toBeDefined()
    for (const slot of HOST_DECLARED_SLOTS) {
      expect(activation.slots.isDeclared(slot), slot).toBe(true)
    }
    // theme 服务已在 ctx 上（inject(['theme']) 可取）
    expect(receivedCtx?.theme).toBeDefined()
    activation.dispose()
  })

  it('apply 缺导出时报错', async () => {
    vi.mocked(importRegistered).mockImplementation(() => ({}))
    await expect(activateBloomTheme({ locale: 'zh-CN', store: storeStub })).rejects.toThrow('apply')
  })
})

describe('变体观察', () => {
  it('body[data-bloom-variant] 切换通知监听者；退订后不再通知', async () => {
    vi.mocked(importRegistered).mockImplementation(() => ({
      inject: ['slots'],
      apply: () => {},
    }))
    const activation = await activateBloomTheme({ locale: 'zh-CN', store: storeStub })
    const seen: string[] = []
    const unwatch = activation.watchVariant((v) => seen.push(v))
    // MutationObserver 回调是异步投递（真实浏览器同样），每次变更后让一拍；
    // 同一拍内多次变更会合并读最新值（notify 读当前 dataset），不逐值通知。
    const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
    document.body.dataset.bloomVariant = 'cinnabar'
    await tick()
    document.body.dataset.bloomVariant = 'petal'
    await tick()
    expect(seen).toEqual(['cinnabar', 'petal'])
    unwatch()
    document.body.dataset.bloomVariant = 'mist'
    await tick()
    expect(seen).toEqual(['cinnabar', 'petal'])
    activation.dispose()
  })
})

// 上游产物在 inject 回调里**点读服务**（attachLocale 读 scope.locale、theme/token
// 面读 scope.theme）——宿主 InjectedFace 必须支持属性直读，否则这些 attach 全部
// 静默跳过（面板全英文的根因，2026-12-09）。
describe('注入面属性直读（cordis scope 语义）', () => {
  it('inject 回调可点读 locale/theme 服务实例', async () => {
    vi.mocked(importRegistered).mockImplementation(() => ({
      inject: ['slots'],
      apply: () => {},
    }))
    const activation = await activateBloomTheme({ locale: 'zh-CN', store: storeStub })
    let localeSeen: unknown
    let themeSeen: unknown
    activation.ctx.inject(['locale', 'theme'], (scope) => {
      const face = scope as unknown as Record<string, unknown>
      localeSeen = face.locale
      themeSeen = face.theme
    })
    expect(localeSeen).toBe(activation.locale)
    expect(themeSeen).toBe(activation.themeService)
    activation.dispose()
  })
})

describe('theme 服务', () => {
  it('overrideTokens 按当前模式写 body 内联，快照店发布，disposer 摘除', async () => {
    let themeService: unknown
    vi.mocked(importRegistered).mockImplementation(() => ({
      inject: ['slots'],
      apply: (ctx: { theme?: unknown }) => {
        themeService = ctx.theme
      },
    }))
    const activation = await activateBloomTheme({ locale: 'zh-CN', store: storeStub })
    expect(themeService).toBeDefined()
    const service = activation.themeService
    const versions: number[] = []
    const unsubscribe = subscribeBloomOverrides(() => versions.push(getBloomOverrideSnapshot().version))

    const dispose = service.overrideTokens('dsh-bloom-theme', {
      '--dsw-alias-bg-base': { light: 'rgb(250,250,250)', dark: 'rgb(20,22,26)' },
    })
    // storeStub.isDark()=true → 写 dark 值
    expect(document.body.style.getPropertyValue('--dsw-alias-bg-base')).toBe('rgb(20,22,26)')
    expect(getBloomOverrideSnapshot().byToken['--dsw-alias-bg-base']).toEqual({
      light: 'rgb(250,250,250)',
      dark: 'rgb(20,22,26)',
    })
    expect(versions).toHaveLength(1)

    dispose()
    expect(document.body.style.getPropertyValue('--dsw-alias-bg-base')).toBe('')
    expect(getBloomOverrideSnapshot().byToken['--dsw-alias-bg-base']).toBeUndefined()
    unsubscribe()
    activation.dispose()
  })

  // 宿主的状态翻转可以带整页过渡（延后一两帧），而上游在 setTheme 返回后立刻回读
  // 快照（appearance.ts setMode → notifyAppearanceChange、菜单模式行重读 preference）。
  it('宿主未落定期间 getTheme 按请求值应答；落定后摘掉请求值', async () => {
    vi.mocked(importRegistered).mockImplementation(() => ({
      inject: ['slots'],
      apply: () => {},
    }))
    // 过渡期间 store 还停在旧档
    const deferred = { mode: 'light' as 'light' | 'dark' | 'system', dark: false, setMode: vi.fn() }
    const local = await activateBloomTheme({
      locale: 'zh-CN',
      store: {
        getMode: () => deferred.mode,
        isDark: () => deferred.dark,
        setMode: deferred.setMode,
        resolveDark: (mode) => mode === 'dark',
      },
    })
    const service = local.themeService as unknown as {
      setTheme(mode: 'light' | 'dark' | 'system'): void
      getTheme(): { preference: string; active: { colorScheme: string } }
      __settleMode(): void
    }
    service.setTheme('dark')
    expect(deferred.setMode).toHaveBeenCalledWith('dark')
    expect(service.getTheme()).toEqual({ preference: 'dark', active: { colorScheme: 'dark' } })

    // 宿主落定 → 摘掉请求值，此后读的是宿主的真实状态
    deferred.mode = 'dark'
    deferred.dark = true
    service.__settleMode()
    expect(service.getTheme()).toEqual({ preference: 'dark', active: { colorScheme: 'dark' } })

    // system 档的实际明暗由宿主解析（跟系统走）
    service.setTheme('system')
    expect(service.getTheme().preference).toBe('system')
    local.dispose()
  })

  it('宿主一直没落定时请求值保留（上游读到的始终是用户刚选的档）', () => {
    const service = createBloomThemeService(storeStub)
    service.setTheme('light')
    // storeStub 的 getMode 恒回 'dark'（桩不落定）→ 请求值留到宿主对齐为止
    expect(service.getTheme().preference).toBe('light')
    expect(service.getTheme().active.colorScheme).toBe('light')
  })
})
