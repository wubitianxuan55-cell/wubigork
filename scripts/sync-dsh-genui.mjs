// dsh-genui vendored 接入同步脚本（照 sync-dsh-context.mjs 先例）。
//
// 从上游克隆（仓内 plugins/dsh-genui，保留 .git；2026-12-06 自 C:\AI\re 迁入）把 embed 闭包整体拷进
// frontend/src/genui/vendor/，并做三项强制审计：
//   1. 完整性：vendor 树内所有相对导入必须可在 vendor 内解析（缺文件=显式报错）；
//   2. 边界：vendor 树禁止 @deepseek-ai/* 运行时导入（import type 豁免）；
//   3. 令牌：vendor 运行面不带回退值读取的 --dsw-* 必须在 adapter/dswTokens.css 有声明。
//
// 用法：node scripts/sync-dsh-genui.mjs [--clone <路径>] [--json]
// 规划：plugins/dsh-genui/docs/embed-mount-plan.md
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const argClone = process.argv.includes('--clone')
  ? process.argv[process.argv.indexOf('--clone') + 1]
  : undefined
const cloneRoot = path.resolve(argClone ?? 'C:/AI/wubigrok/plugins/dsh-genui')
const srcRoot = path.join(cloneRoot, 'src')
const vendorRoot = path.join(repoRoot, 'frontend', 'src', 'genui', 'vendor')

function fail(msg) {
  console.error(`sync-dsh-genui: ${msg}`)
  process.exit(1)
}

if (!fs.existsSync(path.join(cloneRoot, '.git'))) {
  fail(`上游克隆不存在：${cloneRoot}（先按 AGENTS.md「gaea 直连的上游插件专夹」把 omdsh-dev/dsh-genui 克隆到仓内 plugins/dsh-genui，保留 .git）`)
}

// ── 1. 解析 embed 闭包（与上游 plugins/dsh-genui/scripts/resolve-embed-graph.mjs 同逻辑）──
const seen = new Set()
const order = []

function resolveFrom(fromFile, spec) {
  const base = path.dirname(fromFile)
  for (const s of [spec, `${spec}.ts`, `${spec}.tsx`, `${spec}.css`, `${spec}/index.ts`, `${spec}/index.tsx`]) {
    const p = path.resolve(base, s)
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p
  }
  // 编译风格 .js → 源码 .ts
  if (spec.endsWith('.js')) return resolveFrom(fromFile, spec.slice(0, -3))
  return null
}

function walk(file) {
  if (seen.has(file)) return
  seen.add(file)
  order.push(file)
  const src = fs.readFileSync(file, 'utf8')
  const re = /(?:^|[^\w])(?:import|export)(?:\s+type)?\s[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g
  let m
  while ((m = re.exec(src))) {
    const spec = m[1] || m[2]
    if (!spec) continue
    const r = resolveFrom(file, spec)
    if (r && r.startsWith(srcRoot)) walk(r)
  }
}

walk(path.join(srcRoot, 'client', 'embed.ts'))

// 显式附加：embed 闭包不引用、但 gaea 接缝需要的干净共享件
// （fence-resolve 是上游 renderer 与 validate 工具共用的统一解析管线；
// panel-merge 是面板 append 合并语义；两个 .d.ts 被 /// reference 引用，
// 不走 import 所以闭包解析看不到）。
const EXTRA_FILES = [
  'shared/fence-repair.ts',
  'shared/fence-resolve.ts',
  'shared/panel-merge.ts',
  'client/parse-partial.ts',
  'css-modules.d.ts',
  'client/twitter-text.d.ts',
]
for (const rel of EXTRA_FILES) {
  const p = path.join(srcRoot, rel)
  if (!fs.existsSync(p)) fail(`显式附加文件缺失（上游结构变了）：${rel}`)
  walk(p)
}

const files = order
  .map(f => path.relative(srcRoot, f).replace(/\\/g, '/'))
  .sort()

if (files.length === 0) fail('embed 闭包解析为空——上游入口文件结构变了，手工核对 src/client/embed.ts')

// ── 2. 上游提交号 ──
let commit
try {
  commit = execSync('git rev-parse --short HEAD', { cwd: cloneRoot, encoding: 'utf8' }).trim()
} catch {
  fail('无法读取上游提交号（git rev-parse 失败）')
}

// ── 3. 清空重建 vendor（整体替换，杜绝上游删文件后的残留）──
fs.rmSync(vendorRoot, { recursive: true, force: true })
for (const rel of files) {
  const dest = path.join(vendorRoot, rel)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(path.join(srcRoot, rel), dest)
}

// ── 4. 完整性审计：vendor 树内相对导入必须全部可解析 ──
const missing = []
const vendorFiles = []
for (const rel of files) {
  if (!/\.(ts|tsx)$/.test(rel)) continue
  vendorFiles.push(rel)
  const src = fs.readFileSync(path.join(vendorRoot, rel), 'utf8')
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g
  let m
  while ((m = re.exec(src))) {
    const spec = m[1]
    const base = path.dirname(path.join(vendorRoot, rel))
    const ok = [spec, `${spec}.ts`, `${spec}.tsx`, `${spec}.css`, `${spec}/index.ts`, `${spec}/index.tsx`]
      .some(s => {
        const p = path.resolve(base, s)
        return fs.existsSync(p) && fs.statSync(p).isFile()
      }) || (spec.endsWith('.js') &&
        fs.existsSync(path.resolve(base, spec.slice(0, -3) + '.ts')))
    if (!ok) missing.push(`${rel} → ${spec}`)
  }
}
if (missing.length > 0) {
  fail(`vendor 完整性审计失败（闭包解析漏了文件，核对 resolve 逻辑）：\n  ${missing.join('\n  ')}`)
}

// ── 5. 边界审计：vendor 禁 @deepseek-ai/* 运行时导入 ──
// 豁免两类：
//   a) `import type` / `export type`（编译期擦除）；
//   b) '@deepseek-ai/dsh-client-ui-primitives'——gaea 用 vite alias +
//      tsconfig paths 解析到 contextui/shim/primitives.tsx（vendor/client/
//      primitive-adapter.ts 是运行时 re-export，不能靠 type 豁免）。其余一律报错。
const DSH_RUNTIME_ALLOWLIST = new Set(['@deepseek-ai/dsh-client-ui-primitives'])
const tainted = []
for (const rel of vendorFiles) {
  const src = fs.readFileSync(path.join(vendorRoot, rel), 'utf8')
  const stripped = src.replace(/(?:import|export)\s+type\s+[\s\S]*?from\s+['"][^'"]+['"]/g, '')
  const hits = stripped.match(/['"]@deepseek-ai\/[^'"]+['"]/g) ?? []
  for (const h of hits) {
    const mod = h.slice(1, -1)
    if (!DSH_RUNTIME_ALLOWLIST.has(mod)) {
      tainted.push(`${rel} → ${mod}`)
      break
    }
  }
}
if (tainted.length > 0) {
  fail(`vendor 边界审计失败（@deepseek-ai 运行时依赖混入，上游改了闭包形态）：\n  ${tainted.join('\n  ')}`)
}

// ── 5b. 令牌审计：vendor 运行面不带回退值读取的 --dsw-* 必须在适配层令牌桥里有声明 ──
// vendor 的折线 / 图表序列 / 头像三张分类色板直接读 --dsw-static-* 且不带回退值
// （client/PlotBlock.tsx、blocks/charts.tsx、blocks/basic.tsx）；桥里缺声明时内联样式
// 在计算值阶段整条失效（2026-12-06 审计 FE4-01）。client/artifact/standalone-theme.ts
// 是独立产物页的自带主题，自己声明自己读的令牌，不在宿主里渲染，豁免。门禁侧的
// 同一份审计在 frontend/src/genui/adapter/dswTokens.test.ts。
const TOKEN_BRIDGE = path.join(repoRoot, 'frontend', 'src', 'genui', 'adapter', 'dswTokens.css')
const SELF_THEMED = 'client/artifact/standalone-theme.ts'
const tokenDeclared = new Set()
for (const m of fs.readFileSync(TOKEN_BRIDGE, 'utf8').matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) {
  tokenDeclared.add(m[1])
}
const tokenReads = new Map()
for (const rel of files) {
  if (rel === SELF_THEMED || !/\.(ts|tsx|css)$/.test(rel)) continue
  const src = fs.readFileSync(path.join(vendorRoot, rel), 'utf8')
  for (const m of src.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) tokenDeclared.add(m[1])
  for (const m of src.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)\s*\)/g)) {
    if (!tokenReads.has(m[1])) tokenReads.set(m[1], [])
    tokenReads.get(m[1]).push(rel)
  }
}
const missingTokens = [...tokenReads].filter(([token]) => !tokenDeclared.has(token))
if (missingTokens.length > 0) {
  fail(
    `令牌审计失败：vendor 读取了 ${missingTokens.length} 个适配层令牌桥尚未声明的 --dsw-* 令牌` +
      `（不带回退值），请补进 frontend/src/genui/adapter/dswTokens.css：\n  ` +
      missingTokens.map(([token, where]) => `${token} ← ${[...new Set(where)].join(', ')}`).join('\n  '),
  )
}

// ── 6. 清单（vendor 外，保持 vendor 目录纯上游）──
fs.writeFileSync(
  path.join(repoRoot, 'frontend', 'src', 'genui', 'vendor.meta.json'),
  JSON.stringify(
    {
      upstream: 'omdsh-dev/dsh-genui',
      clone: 'C:/AI/wubigrok/plugins/dsh-genui',
      commit,
      syncedAt: new Date().toISOString().slice(0, 10),
      files: files.length,
    },
    null,
    2,
  ) + '\n',
)

console.log(`sync-dsh-genui: OK · 上游 ${commit} · ${files.length} 文件 → frontend/src/genui/vendor/`)

// ── 7. --go：从 vendor 派生 Go 白名单/上限 ──
// 方向反转（2026-12-03 vendored 切换）：vendor 是唯一真相源，Go 由脚本派生；
// limits_sync_test.go 只校验不生成。gaea 特有闸（maxFenceBody/maxErrors）
// 是宿主策略，不来自上游，模板里手工段保留。
if (process.argv.includes('--go')) {
  const limitsTs = fs.readFileSync(path.join(vendorRoot, 'client', 'genui-runtime', 'limits.ts'), 'utf8')
  const schemaTs = fs.readFileSync(path.join(vendorRoot, 'client', 'genui-runtime', 'schema.ts'), 'utf8')
  const guardTs = fs.readFileSync(path.join(vendorRoot, 'client', 'guard.ts'), 'utf8')

  // GENUI_LIMITS 对象块内的 `name: 数值,` 条目（数值允许 12_000 分隔符）
  const objStart = limitsTs.indexOf('export const GENUI_LIMITS')
  const objEnd = limitsTs.indexOf('\n}', objStart)
  if (objStart < 0 || objEnd < 0) fail('vendor limits.ts 结构变了：找不到 GENUI_LIMITS 对象边界')
  const limitEntries = []
  for (const m of limitsTs.slice(objStart, objEnd).matchAll(/^\s{2}([A-Za-z]\w*): ([\d_]+),$/gm)) {
    limitEntries.push([m[1], Number(m[2].replace(/_/g, ''))])
  }
  if (limitEntries.length < 40) fail(`vendor limits 解析过少（${limitEntries.length} 条）——结构核对`)

  // type 白名单 = RAW_COMPONENT_SCHEMAS 键 ∪ guard 修复 case 类型
  const rawStart = schemaTs.indexOf('const RAW_COMPONENT_SCHEMAS')
  const rawEnd = schemaTs.indexOf('\n}', rawStart)
  if (rawStart < 0 || rawEnd < 0) fail('vendor schema.ts 结构变了：找不到 RAW_COMPONENT_SCHEMAS 边界')
  const types = new Set()
  // RAW 条目有两种形态：多行 `name: {` 与单行 `name: schema(...)`（divider/spacer/schedule 等）
  for (const m of schemaTs.slice(rawStart, rawEnd).matchAll(/^  ([a-z][a-z0-9-]*): (?:\{|schema\()/gm)) types.add(m[1])
  for (const m of guardTs.matchAll(/case '([a-z][a-z0-9-]*)': \{/g)) types.add(m[1])
  const typeList = [...types].sort()
  if (typeList.length < 55) fail(`vendor types 解析过少（${typeList.length} 个）——结构核对`)

  // 等号对齐由生成器做（列宽=最长常量名）：再生输出即 gofmt-clean，
  // 不必每次再生后手跑 gofmt。
  const nameWidth = Math.max(...limitEntries.map(([n]) => n.length))
  const goConstants = limitEntries
    .map(([name, value]) => `\t${name.padEnd(nameWidth)} = ${value}`)
    .join('\n')
  const goLimitsRows = limitEntries
    .map(([name]) => `\t{"${name}", ${name}},`)
    .join('\n')
  const typeWidth = Math.max(...typeList.map(t => t.length))
  const goTypes = typeList.map(t => `\t"${t}":${' '.repeat(typeWidth - t.length + 1)}true,`).join('\n')

  // RAW 条目 schema([...]) 首参 = 该组件的必填字段（机器可读；2026-12 审计
  // GA8-04：此前 Go 侧 requiredFields 手抄 27 个 type，vendor 标了必填而 Go
  // 不查的 30 个漏网，模型会把合法规格判缺字段、又把缺 src 的图判 OK）。
  // 多行数组内只有字符串字面量，取 schema( 之后第一个 `]` 即数组收口。
  // 注意 m.index 是 slice 内偏移，找 `]` 必须也在 slice 内找。
  const rawBlock = schemaTs.slice(rawStart, rawEnd)
  const requiredEntries = []
  for (const m of rawBlock.matchAll(/^  '?([a-zA-Z][a-zA-Z0-9-]*)'?: schema\(/gm)) {
    const from = m.index + m[0].length
    const close = rawBlock.indexOf(']', from)
    if (close < 0) fail(`vendor schema.ts 结构变了：${m[1]} 的必填数组找不到收口`)
    const req = [...rawBlock.slice(from, close).matchAll(/'([a-zA-Z0-9-]+)'/g)].map(x => x[1])
    if (req.length) requiredEntries.push([m[1], req])
  }
  requiredEntries.sort((a, b) => (a[0] < b[0] ? -1 : 1))
  if (requiredEntries.length < 50) fail(`vendor 必填条目解析过少（${requiredEntries.length} 条）——结构核对`)
  const reqWidth = Math.max(...requiredEntries.map(([t]) => t.length))
  const goRequired = requiredEntries
    .map(([t, req]) => `\t"${t}":${' '.repeat(reqWidth - t.length + 1)}{${req.map(f => `"${f}"`).join(', ')}},`)
    .join('\n')

  const goSrc = `package genui

// Code generated by scripts/sync-dsh-genui.mjs --go from upstream dsh-genui
// commit ${commit}（vendor/client/genui-runtime/{limits,schema}.ts + guard.ts）。
// DO NOT EDIT：vendor 是唯一真相源，升级走 sync 脚本；limits_sync_test.go
// 机器校验本文件与 vendor 一致。
// gaea 特有闸（maxFenceBody/maxErrors）是宿主策略，手工段，不从上游派生。

const (
${goConstants}

\t// —— gaea 宿主策略（非上游）——
\t// maxFenceBody 是围栏体的字节上限（Go 按字节；上游无此闸，gaea 收紧）。
\tmaxFenceBody = 65536
\t// maxErrors 是单次校验的错误条数上限（防刷屏）。
\tmaxErrors = 30
)

// nodeTypes 与 vendor GENUI_NATIVE_TYPES + guard 修复 case 同源
// （未知 type 的最终裁决权在 vendored 渲染器，本表只做结构校验闸）。
var nodeTypes = map[string]bool{
${goTypes}
}

// requiredFields 与 vendor RAW_COMPONENT_SCHEMAS 各条目 schema([...]) 首参
// 同源（必填字段机器可读）。首参为空的组件（chart/arrow/divider…）不进表：
// chart 的 data/series「至少其一」在 validate.go 的 oneOfRequired 手工段
// （guard 修复层口径，审计 GA8-04）。
var requiredFields = map[string][]string{
${goRequired}
}

// LimitEntry 是上限常量的机器可读条目。
type LimitEntry struct {
	Name  string
	Value int
}

// Limits 是全部上限常量的机器可读清单（顺序即 vendor limits.ts 声明顺序）。
var Limits = []LimitEntry{
${goLimitsRows}
\t{"maxFenceBody", maxFenceBody},
\t{"maxErrors", maxErrors},
}

// NodeTypeList 返回白名单 type 的排序清单。
func NodeTypeList() []string {
	out := make([]string, 0, len(nodeTypes))
	for t := range nodeTypes {
		out = append(out, t)
	}
	sort.Strings(out)
	return out
}
`
  const goFile = path.join(repoRoot, 'internal', 'gaea', 'genui', 'limits.go')
  fs.writeFileSync(goFile, goSrc.replace('package genui\n', 'package genui\n\nimport "sort"\n'))
  console.log(`sync-dsh-genui --go: OK · ${limitEntries.length} 上限 + ${typeList.length} type + ${requiredEntries.length} 必填 → internal/gaea/genui/limits.go`)
}

// ── 8. --skill：SKILL.md 裁切 → internal/gaea/genui/handbook.md ──
// 显式行级规则（禁字符串补丁翻车教训）：
//   a) `validate_dsh_ui` → `genui_validate`（工具名，gaea 只读校验工具）；
//   b) 围栏标签 dsh-ui → genui（gaea 双认，但手册以主标签书写）；
//   c) 使用规则里 render_ui 通道行整行重写（gaea 无 render_ui 工具卡）；
//   d) 顶部加 gaea 宿主说明块。
if (process.argv.includes('--skill')) {
  const skillMd = fs.readFileSync(path.join(cloneRoot, 'SKILL.md'), 'utf8')
  const lines = skillMd.split('\n')
  const out = []
  let rewroteRenderUi = false
  for (const line of lines) {
    if (line.includes('render_ui')) {
      out.push(
        '1. **按呈现位置选择通道**：正文内联内容使用围栏；持续更新的会话面板使用 `panel:true`（gaea 落右栏「交互面板」，`append:true` 原地追加）。围栏一闭合就立即渲染，前后可以自然衔接文字。',
      )
      rewroteRenderUi = true
      continue
    }
    out.push(line.replaceAll('validate_dsh_ui', 'genui_validate').replaceAll('dsh-ui', 'genui'))
  }
  if (!rewroteRenderUi) fail('SKILL.md 裁切锚点失效：找不到 render_ui 通道行——手工核对新版结构')
  if (!out.some(l => l.includes('genui_validate'))) fail('SKILL.md 裁切锚点失效：validate 工具名未出现')
  const header = [
    '<!-- gaea 宿主说明（sync-dsh-genui.mjs --skill 生成，勿手改）：',
    '  围栏标签主用 ```genui（兼容 ```dsh-ui）；校验工具是 genui_validate；',
    '  面板语义 panel:true / append:true 落 gaea 右栏「交互面板」；',
    '  gaea 无 render_ui 工具卡通道；其余内容逐字来自上游 SKILL.md（commit ' + commit + '）。',
    '-->',
    '',
  ]
  fs.writeFileSync(path.join(repoRoot, 'internal', 'gaea', 'genui', 'handbook.md'), header.join('\n') + out.join('\n'))
  console.log('sync-dsh-genui --skill: OK · handbook.md 已重写（上游 SKILL.md 裁切）')
}

// ── 9. --assets：克隆 pnpm build → 拷 lazy bundle 进 frontend/public/genui-assets ──
// 随包范围（2026-12-03 拍板）：mermaid/echarts-full/echarts-core/icons/maplibre；
// three（scene3d）与 standalone-runtime 不发，渲染时上游自身出加载失败态。
if (process.argv.includes('--assets')) {
  execSync('pnpm build', { cwd: cloneRoot, stdio: 'inherit' })
  const assetsDir = path.join(repoRoot, 'frontend', 'public', 'genui-assets')
  fs.mkdirSync(assetsDir, { recursive: true })
  const ship = ['mermaid.js', 'echarts-full.js', 'echarts-core.js', 'icons.js', 'maplibre.js']
  for (const f of ship) {
    const src = path.join(cloneRoot, 'lib', 'assets', f)
    if (!fs.existsSync(src)) fail(`上游资产缺失（构建产物结构变了）：lib/assets/${f}`)
    fs.copyFileSync(src, path.join(assetsDir, f))
  }
  console.log(`sync-dsh-genui --assets: OK · ${ship.length} 个 lazy bundle → frontend/public/genui-assets/`)
}
