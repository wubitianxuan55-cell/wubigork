#!/usr/bin/env node
// xlsx 预览 #,##0.### 崩溃修复（2026-12-16 钉死，详见记忆/progress 同日条目）在
// 安装树的重贴工具。上游修复未吸收（rc.4 仍未收），基座每升一次 npm install
// 都会把 node_modules 里的修复冲掉——跑本脚本重贴。
//
// 原理：修复落在 @deepseek-ai/dsh-client-ui-sidebar-documentpreview 的
// lib/client.excel.js（esbuild 产物，注释与形参名都被压缩）。产物里
// formatCell 的原始形态是唯一的三元：
//   let n=typeof e.v==`number`?mr(t,e.v):e.v;
// 重贴后形态：
//   let n=e.v;if(typeof e.v==`number`)try{n=mr(t,e.v)}catch{n=e.v}
// 标识符按捕获组泛化，构建换了形参名也能贴；结构性变化（0 或多处命中）就
// 拒绝并报上游源码位置——重新移植以 deepseek-harness 克隆里未入库的
// packages/client/ui-sidebar-documentpreview 源码 diff 为准。
//
// 用法：node scripts/apply-xlsx-numfmt-fix.mjs [--check]

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TARGET = path.join(ROOT, 'node_modules', '@deepseek-ai', 'dsh-client-ui-sidebar-documentpreview', 'lib', 'client.excel.js')
const checkOnly = process.argv.includes('--check')

const ID = '[A-Za-z_$][\\w$]*'
// 压缩后的原始形态（唯一）：let X=typeof E.v==`number`?FMT(fmt,E.v):E.v;
const pristine = new RegExp(
  'let (' + ID + ')=typeof (' + ID + ')\\.v==`number`\\?(' + ID + ')\\((' + ID + '),\\2\\.v\\):\\2\\.v;',
)
// 已修复形态
const fixed = new RegExp(
  'let (' + ID + ')=(' + ID + ')\\.v;if\\(typeof \\2\\.v==`number`\\)try\\{\\1=(' + ID + ')\\((' + ID + '),\\2\\.v\\)\\}catch\\{\\1=\\2\\.v\\}',
)

const src = fs.readFileSync(TARGET, 'utf8')
const fixedHits = src.match(new RegExp(fixed.source, 'g')) || []
if (fixedHits.length >= 1) {
  console.log(`已修复（${fixedHits.length} 处 try/catch 形态在位），无需重贴`)
  process.exit(0)
}
const hits = [...src.matchAll(new RegExp(pristine.source, 'g'))]
if (hits.length !== 1) {
  console.error(`FAIL: 原始形态命中 ${hits.length} 处（预期恰好 1）——上游产物结构变了，别盲贴。`)
  console.error('重新移植：以 deepseek-harness 克隆未入库的 ui-sidebar-documentpreview 源码 diff 为准，')
  console.error('在 src/client/excel/model.ts formatCell 里把 formatNumber 包进 try/catch 后对产物重找锚点。')
  process.exit(1)
}
if (checkOnly) {
  console.log('未修复（原始三元在位）——去掉 --check 重贴，或随基座升级后跑本脚本')
  process.exit(1)
}
const [whole, acc, cell, fmt, fmtArg] = hits[0]
const replacement = 'let ' + acc + '=' + cell + '.v;if(typeof ' + cell + '.v==`number`)try{' + acc + '=' + fmt + '(' + fmtArg + ',' + cell + '.v)}catch{' + acc + '=' + cell + '.v}'
fs.writeFileSync(TARGET, src.replace(whole, replacement))
console.log(`已重贴：formatCell 的 formatNumber 包进 try/catch（${path.relative(ROOT, TARGET)}）`)
