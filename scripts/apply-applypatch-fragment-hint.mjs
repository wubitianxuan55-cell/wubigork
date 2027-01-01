#!/usr/bin/env node
// apply_patch 中文长段碎片 hunk 必不匹配（fbmybm33jq-0，2027-01-01 反馈批）的
// 安装树重贴工具。基座 apply_patch 按「整行」三档匹配（seek.go 同构），中文小说
// 正文是整段一行的长段落——hunk 给的行内子串永远不匹配，写章子代理每个都撞。
// 上游修复未吸收，基座每升一次 npm install 会把 node_modules 里的修复冲掉——
// 跑本脚本重贴（同 apply-xlsx-numfmt-fix.mjs 模式）。
//
// 两处修复，都落在 @deepseek-ai/dsh-tool-fs 的 lib/index.js（esbuild 产物）：
//   ① guidance 静态串追加整行匹配口径与出路（前置拦截）；
//   ② hunk 匹配失败的报错模板尾部追加同一提示（失败兜底，反馈的字面要求）。
// 标识符按捕获组泛化，构建换了形参名也能贴；结构性变化（0 或多处命中）拒绝
// 并报上游源码位置 packages/fs/tool-fs/src/apply-patch.ts 与 patch/preflight.ts。
//
// 用法：node scripts/apply-applypatch-fragment-hint.mjs [--check]

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TARGET = path.join(ROOT, 'node_modules', '@deepseek-ai', 'dsh-tool-fs', 'lib', 'index.js')
const checkOnly = process.argv.includes('--check')

// ① guidance 锚（唯一静态串，原样压缩不动）。
const GUIDANCE_ANCHOR = 'Give every hunk enough surrounding context lines to match one place in the current file. '
const GUIDANCE_HINT =
  'Hunks match WHOLE lines only — to change a fragment inside a long single-line paragraph (e.g. Chinese prose), ' +
  'use edit_file (literal substring replace) or the preset chapter patch tool instead of a partial-line hunk. '
// ② 失败模板锚：… does not match — ${VAR}（VAR 按标识符泛化）。
const FAILURE_ANCHOR = /does not match — \$\{([A-Za-z_$][\w$]*)\}`/
const FAILURE_HINT = '. Hint: apply_patch hunks match whole lines only; if the old content is a fragment inside a long single-line paragraph (e.g. Chinese prose), use edit_file (literal substring replace) or the preset chapter patch tool instead.'

const src = fs.readFileSync(TARGET, 'utf8')
let changed = false
let touched = 0

// ① guidance
const gHits = src.split(GUIDANCE_ANCHOR).length - 1
const gFixed = src.split(GUIDANCE_ANCHOR + GUIDANCE_HINT).length - 1
if (gFixed >= 1) {
  console.log('① guidance 提示已在位，跳过')
} else if (gHits === 1) {
  if (!checkOnly) {
    fs.writeFileSync(TARGET, src.replace(GUIDANCE_ANCHOR, GUIDANCE_ANCHOR + GUIDANCE_HINT))
    changed = true
  }
  touched++
  console.log('① guidance 提示：待' + (checkOnly ? '贴（--check 未写入）' : '已贴'))
} else {
  console.error(`① guidance 锚命中 ${gHits} 处（预期 1）——构建形态变了，重移植以 deepseek-harness/packages/fs/tool-fs/src/apply-patch.ts 的 guidance text 为准`)
  process.exit(1)
}

// ② 失败模板（重读文件——① 可能已写盘）
const cur = changed ? fs.readFileSync(TARGET, 'utf8') : src
const m = cur.match(FAILURE_ANCHOR)
const fFixed = cur.includes(FAILURE_HINT)
if (fFixed) {
  console.log('② 失败提示已在位，跳过')
} else if (m) {
  if (!checkOnly) {
    // 提示留在模板字符串内部：… does not match — ${preview}. Hint: …`
    fs.writeFileSync(TARGET, cur.replace(FAILURE_ANCHOR, `does not match — \${${m[1]}}${FAILURE_HINT}` + '`'))
    changed = true
  }
  touched++
  console.log('② 失败提示：待' + (checkOnly ? '贴（--check 未写入）' : '已贴'))
} else {
  console.error('② 失败模板锚未命中——构建形态变了，重移植以 deepseek-harness/packages/fs/tool-fs/src/patch/preflight.ts 的 hunk 报错模板为准')
  process.exit(1)
}

if (checkOnly) {
  console.log(touched === 0 ? 'check：两处均已修复' : `check：${touched} 处待贴`)
} else {
  console.log('已贴——宿主重启后生效（工具 guidance 与报错都在宿主半边）')
}
