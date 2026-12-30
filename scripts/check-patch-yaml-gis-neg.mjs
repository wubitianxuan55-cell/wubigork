#!/usr/bin/env node
// check-patch-yaml-gis-neg.mjs — check-patch-yaml.mjs「方案 · GIS 变体」守门块的负向自测：
// 把守门块原文按标记切出来，接上内存里按用例改过的补丁文本，逐用例子进程跑，核对退出码与
// FAIL 行。只读一份补丁文本，零落盘（同 check-patch-yaml-selfhost-neg 的切块内存法——
// 联接搭的树里不写任何东西，2026-12-22 事故在册）。
//
// 用例九个：原样 / 删 mcp-gis 行 / 行漂移（tool-pwsh disabled 翻转）/ persona 段整删 /
// persona 段内漂移（90→91 件）/ persona 缺纪律句（basemap="Gaode" 被删）/
// mcp-gis failOnStartupError 翻转 / serverName 改名 / command 换路径。
//
//   node scripts/check-patch-yaml-gis-neg.mjs
//
// 守门块靠首行标记定位，标记改了这个脚本会当场报错；块内断言改动要同步维护本脚本。
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/')
const script = readFileSync(join(root, 'scripts/check-patch-yaml.mjs'), 'utf8')

// 切守门块：首行标记到文学预设块注释之前
const MARK = '// 方案 · GIS 变体（2026-12-30 用户令「输入框 GIS 开关」）：由 scripts/build-patch-gis.mjs 从'
const END = '\n// 文学预设（M4.2）：persona complete'
const a = script.indexOf(MARK)
const b = script.indexOf(END, a)
if (a < 0 || b < 0) throw new Error('GIS 守门块没找到（标记改了，同步改本脚本）')
const gisBlock = script.slice(a, b)

const real = readFileSync(join(root, 'home/profiles/web/cordis.patch.yml'), 'utf8')

// 补丁文本里 gis 块的行区间（头注释首行 → 文学预设注释行之前）
const linesOf = (text) => text.split('\n')
const regionOf = (text) => {
  const lines = linesOf(text)
  const s = lines.findIndex((l) => l.startsWith('    # 方案 · GIS 变体（2026-12-30 用户令'))
  const e = lines.findIndex((l) => l.startsWith('    # 文学预设'))
  if (s < 0 || e < 0 || e <= s) throw new Error('补丁里 GIS 块区间没找到')
  return { s, e, lines }
}

/** 在 gis 块行区间内做串替换（onlyFirst / onlyLast 控制命中次数），返回整份补丁文本。 */
const mutate = (patch, needle, replacement, mode = 'first') => {
  const { s, e, lines } = regionOf(patch)
  const hits = []
  for (let i = s; i < e; i += 1) {
    if (lines[i].includes(needle)) hits.push(i)
  }
  if (!hits.length) throw new Error(`变异落空：gis 块内没找到 ${JSON.stringify(needle)}`)
  const at = mode === 'last' ? hits[hits.length - 1] : hits[0]
  lines[at] = mode === 'last'
    ? lines[at].split(needle).join(replacement) // 行内可能多值（目前只单值，防御）
    : lines[at].replace(needle, replacement)
  return [...lines.slice(0, s), ...lines.slice(s, e).map((l, i) => (i + s === at ? lines[at] : l)), ...lines.slice(e)].length ? linesOf(patch).map((l, i) => (i === at ? lines[at] : l)).join('\n') : patch
}

const deleteLineInRegion = (patch, startsWith) => {
  const { s, e, lines } = regionOf(patch)
  const at = lines.findIndex((l, i) => i >= s && i < e && l.startsWith(startsWith))
  if (at < 0) throw new Error(`删除落空：${startsWith}`)
  const out = [...lines]
  out.splice(at, 1)
  return out.join('\n')
}

// mcp-gis 行从 id 行到 failOnStartupError: false 行整段删（区间内最后一组）
const deleteMcpGis = (patch) => {
  const { s, e, lines } = regionOf(patch)
  const idAt = lines.findIndex((l, i) => i >= s && i < e && l === '          - id: mcp-gis')
  if (idAt < 0) throw new Error('删除落空：mcp-gis id 行')
  let endAt = idAt
  for (let i = idAt; i < e; i += 1) {
    if (lines[i].includes('failOnStartupError: false')) { endAt = i; break }
  }
  const out = [...lines]
  out.splice(idAt, endAt - idAt + 1)
  return out.join('\n')
}

const cases = [
  ['原样（守门必须绿）', real, 0, null],
  ['删 mcp-gis 行', deleteMcpGis(real), 1, '只允许比 preset-proposal 多一行 mcp-gis'],
  ['行漂移 tool-pwsh disabled 翻转', mutate(real, 'disabled: true', 'disabled: false'), 1, '漂移: tool-pwsh'],
  ['persona GIS 段整删', deleteLineInRegion(real, '                【GIS 工具面（本变体独有'), 1, '缺【GIS 工具面】段'],
  ['persona 段内漂移（量算例句被改）', mutate(real, 'buffer 500=500 度', 'buffer 600=600 度'), 1, '缺 GIS 纪律句: buffer 500=500 度'],
  ['persona 缺纪律句 basemap', mutate(real, 'basemap="Gaode"', 'basemap="GaoX"'), 1, '缺 GIS 纪律句: basemap="Gaode"'],
  ['mcp-gis failOnStartupError 翻转', mutate(real, 'failOnStartupError: false', 'failOnStartupError: true', 'last'), 1, 'mcp-gis row malformed'],
  ['mcp-gis serverName 改名', mutate(real, 'serverName: gis', 'serverName: gisx'), 1, 'mcp-gis row malformed'],
  ['mcp-gis command 换路径', mutate(real, 'Scripts\\python.exe', 'Scripts\\python3.exe'), 1, 'mcp-gis row malformed'],
]

const bad = []
const work = mkdtempSync(join(tmpdir(), 'gis-neg-'))
try {
  let caseNo = 0
  for (const [name, patch, wantExit, wantText] of cases) {
    caseNo += 1
    const js = [
      "import fs from 'node:fs'",
      "import { createRequire } from 'node:module'",
      `const require = createRequire(${JSON.stringify(join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js'))})`,
      "const yaml = require('yaml')",
      `const doc = yaml.parse(${JSON.stringify(patch)}, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value) => String(value) }] })`,
      'const ins = doc.find((e) => e.insert)',
      'const propPreset = ins.insert.find((p) => p.config && p.config.id === \'proposal\')',
      'const propPersona = propPreset.config.plugins.find((p) => p.id === \'persona\')',
      gisBlock,
    ].join('\n')
    // 走临时文件不走 -e：补丁全文 150KB+ 会撑爆 Windows 命令行长度（spawn 直接起不来）
    const file = join(work, `case-${caseNo}.mjs`)
    writeFileSync(file, js, 'utf8')
    const r = spawnSync(process.execPath, [file], { encoding: 'utf8' })
    const out = `${r.stdout || ''}${r.stderr || ''}`
    const okExit = r.status === wantExit
    const okText = wantText === null ? !out.includes('FAIL') : out.includes(wantText)
    if (okExit && okText) {
      console.log(`[PASS] ${name}`)
    } else {
      bad.push(name)
      console.error(`[FAIL] ${name}\n  exit=${r.status}（期望 ${wantExit}）err=${r.error && r.error.message}\n  ${out.split('\n').filter((l) => l.includes('FAIL') || l.includes('Error')).slice(0, 4).join('\n  ')}`)
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log(bad.length ? `GIS guard negative: ${bad.length} case(s) FAILED` : `GIS guard negative: ${cases.length} passed`)
process.exit(bad.length ? 1 : 0)
