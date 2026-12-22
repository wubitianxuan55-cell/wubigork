#!/usr/bin/env node
// check-patch-yaml-selfhost-neg.mjs — check-patch-yaml.mjs 里「自托管对话路由必须自带凭据」守门块的
// 负向自测：把守门块原文从守门脚本里切出来，接上内存里按用例改过的补丁文本，逐用例子进程跑，
// 核对退出码与 FAIL 行。七个用例：原样 / 摘头 ×2 / 头值为空 / 头名不对 / cf-aig-authorization /
// 路由行整条删掉。
//
//   node scripts/check-patch-yaml-selfhost-neg.mjs
//
// 为什么不搭沙箱树（2026-12-22 的事故）：守门脚本支持 GAEA_ROOT 指向沙箱做负向测试，
// `work\tmp-ops-neg\build-sandbox.ps1` 用联接 / 硬链接搭那棵树。当天我往沙箱里换 node_modules
// 覆盖层，脚本带着错误继续跑、透过联接把**真目录**里 dsh-boot-suite 的 package.json 原地覆盖了
// ——pnpm 把包文件硬链接到全局 store，store 里那份同一 inode 一起坏（已按 store 文件名即 SHA512
// 取回原件逐字节复原）。联接搭的树里，任何写操作都可能落到真目录；这个守门块只读一份补丁文本，
// 根本不需要树——切块在内存里跑，零落盘。守门块靠首行标记定位，标记改了这个脚本会当场报错。
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/')
const script = readFileSync(join(root, 'scripts/check-patch-yaml.mjs'), 'utf8')
const startMarker = '// ── 自托管对话路由必须自带凭据'
const a = script.indexOf(startMarker)
const b = script.indexOf("console.log('patch check OK')", a)
if (a < 0 || b < 0) throw new Error('守门块没找到：check-patch-yaml.mjs 里的标记行改了，同步改本脚本')
const block = script.slice(a, b)
const real = readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8')

const WH = "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          Authorization: 'Bearer local'\n"
const HD = "        baseURL: 'http://127.0.0.1:8080/v1'\n        headers:\n          Authorization: 'Bearer local'\n"
const must = (text, needle) => { if (!text.includes(needle)) throw new Error('补丁里找不到锚点（路由行改了，同步改本脚本）：' + needle.slice(0, 50)) }
must(real, WH)
must(real, HD)

const cases = [
  ['原样（两条都带头）', real, 0, 'self-hosted routes: llm-pi-ai-herdsman'],
  ['A 摘掉 whirl 的头', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['B 摘掉 herdsman 的头', real.replace(HD, "        baseURL: 'http://127.0.0.1:8080/v1'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-herdsman 没有凭据'],
  ['C 头值为空串', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          Authorization: ''\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['D 头名不对（X-Auth）', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          X-Auth: 'Bearer local'\n"), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 没有凭据'],
  ['E cf-aig-authorization 也算', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n        headers:\n          cf-aig-authorization: 'Bearer local'\n"), 0, 'self-hosted routes:'],
  ['F whirl 路由行整条删掉', real.replace(WH, "        baseURL: 'http://127.0.0.1:8126/v1'\n").replace(/    - id: llm-pi-ai-whirl\n      name: '@deepseek-ai\/dsh-llm-pi-ai\/provider'\n      config:\n        provider: whirl\n        displayName: WHIRL [^\n]*\n        api: openai-completions\n        baseURL: [^\n]*\n        models:\n          - id: qwen35_whirl\n            name: [^\n]*\n/, ''), 1, 'FAIL: 自托管路由 llm-pi-ai-whirl 不在 insert'],
]

// 用例文件只落系统临时目录（没有联接），跑完即删。
const work = mkdtempSync(join(tmpdir(), 'gaea-selfhost-neg-'))
let bad = 0
try {
  for (const [name, patch, wantExit, wantText] of cases) {
    const file = join(work, 'case.mjs')
    writeFileSync(file, [
      "import { createRequire } from 'node:module'",
      `const require = createRequire(${JSON.stringify(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))})`,
      "const yaml = require('yaml')",
      `const doc = yaml.parse(${JSON.stringify(patch)}, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })`,
      "const ins = doc.find((e) => e.insert)",
      block,
    ].join('\n'))
    const r = spawnSync(process.execPath, [file], { encoding: 'utf8' })
    const out = (r.stdout || '') + (r.stderr || '')
    const hit = r.status === wantExit && out.includes(wantText)
    const last = out.trim().split('\n').filter(Boolean).slice(-1)[0] || `(no output, exit ${r.status})`
    console.log(`${hit ? 'PASS' : 'FAIL'}  ${name}  exit=${r.status}  | ${last.slice(0, 160)}`)
    if (!hit) bad += 1
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
console.log(bad ? `self-hosted route guard negative: ${bad} case(s) FAILED` : `self-hosted route guard negative: ${cases.length} passed`)
process.exit(bad ? 1 : 0)
