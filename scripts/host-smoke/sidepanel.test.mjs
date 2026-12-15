// sidepanel.test.mjs — 产物收口回归：Gaea 右栏宿主半边不再注册任何产物路由，
// 官方 present / changed-files / changes-review 是唯一交付面。
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
let registrations = 0
const ctx = {
  effect: (fn) => fn(),
  inject: (_deps, cb) => cb({
    connection: {
      fetch: {
        register: () => { registrations += 1 },
      },
    },
  }),
}
mod.apply(ctx)

const checks = [
  ['宿主半边不导出产物能力', Object.keys(mod).every((key) => !/artifact/i.test(key))],
  ['apply 不注册任何路由', registrations === 0],
  ['产物登记账本已移除', !existsSync(join(lib, 'artifacts-store.js'))],
  ['产物证据页数据面已移除', !existsSync(join(lib, 'evidence-journal.js'))],
  ['产物 zip 实现已移除', !existsSync(join(lib, 'zip.js'))],
]
let fail = 0
for (const [name, ok] of checks) {
  console.log(ok ? '  ok  ' : '  FAIL', name)
  if (!ok) fail += 1
}
console.log(`sidepanel host smoke: ${checks.length - fail} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
