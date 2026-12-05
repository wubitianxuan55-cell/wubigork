// 宿主门面对官方产物的覆盖性测试：对着 vendor.meta.json 里从产物抽出的清单逐项断言。
// 产物升级后多读了一个 primitive、多 require 了一个外部模块，这里就会变红——
// 这就是「每版还要对齐什么」在宿主面上的清单。
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createModuleTable, primitives, vendorMeta } from './index'

const LIB_DIR = resolve(__dirname, '../../../public/vendor/dsh-better-sidebar/lib')

describe('betterSidebar 宿主门面 · primitives 覆盖', () => {
  it('官方产物读取的每个 primitive 在替身模块上都有定义', () => {
    const missing = vendorMeta.primitives.filter((name) => {
      const value = (primitives as Record<string, unknown>)[name]
      return value === undefined || value === null
    })
    expect(missing).toEqual([])
  })

  it('官方产物 require 的每个外部模块都在模块表里', () => {
    const table = createModuleTable(primitives, {})
    const externals = new Set<string>()
    for (const file of vendorMeta.files) {
      const source = readFileSync(join(LIB_DIR, file.name), 'utf8')
      for (const match of source.matchAll(/\brequire\("([^"]+)"\)/g)) {
        if (!match[1].startsWith('.') && !match[1].startsWith('/')) externals.add(match[1])
      }
    }
    expect(externals.size).toBeGreaterThan(0)
    const missing = [...externals].filter((spec) => !(spec in table))
    expect(missing).toEqual([])
  })
})
