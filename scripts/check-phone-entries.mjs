// check-phone-entries.mjs — 手机入口目录三份手工清单的对账（2026-12-26 审计 D4）。
// 手机首页 / 底栏 / 「更多」的板块目录分住三处、各自维护，历史上靠人眼同步：
//   ① plugins/gaea-desktop/client/boardHomes.tsx   LAUNCHER_BOARDS（id/label/group）
//   ② plugins/gaea-sidebar/client/boards.ts        RAIL + DSH + BOARD_META（id/label/mode）
//      （2027-01-01 前在 scripts/fork-sidebar.mjs——官方侧栏的字符串手术 fork 里；左列交还
//        官方 ui-sidebar 后 RAIL / DSH 成了悬浮导轨与手机「系统」区的两份目录）
//   ③ plugins/gaea-desktop/client/mobile/PhoneShell.tsx  PANEL_OF_BOARD（label→RAIL id）+ SYSTEM_LABELS
// 漂移路径（audit p5 发现 4）：RAIL 新增而 LAUNCHER_BOARDS 未跟 → 手机首页与「更多」
// 静默缺入口（gaea-open-board 按 label 查不到就什么都不做）；RAIL id 改名而
// PANEL_OF_BOARD 未跟 → 底栏当前态高亮静默失效。
// 对账四条（label 是三处的公共键；id 只在 PhoneShell 持映射处对）：
//   1. LAUNCHER_BOARDS 的 label 集合 ≡ RAIL ∪ DSH 的 label 集合（双向，缺谁报谁）；
//   2. PANEL_OF_BOARD 的键 ≡ RAIL 里 mode=panel 且在 LAUNCHER_BOARDS 里的板块
//      （「Gaea 首页」不在 LAUNCHER_BOARDS，天然不在账上），值必须等于同 label 的 RAIL id；
//   3. SYSTEM_LABELS ≡ DSH 的 label 集合，且每个都在 LAUNCHER_BOARDS 里挂 group='system'；
//   4. LAUNCHER_BOARDS 自身 id / label 无重复。
// 读法同 check-mobile-entry.mjs / check-patch-yaml.mjs：正则 + 切片读真实文件，
// 不 import 任何浏览器环境的模块。--self-test 用内存里改坏的数据走同一套 check()
// 做负向自测（不改源文件）。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const SIDEBAR_BOARDS = join('plugins', 'gaea-sidebar', 'client', 'boards.ts')

// ── 解析（切片 + 正则；每一步都断言锚点唯一，结构变了就报错而不是静默过） ──

export function parseLauncherBoards(source) {
  const open = source.indexOf('export const LAUNCHER_BOARDS')
  if (open === -1) throw new Error('boardHomes.tsx: LAUNCHER_BOARDS 定义没找到')
  const close = source.indexOf('\n]', open)
  if (close === -1) throw new Error('boardHomes.tsx: LAUNCHER_BOARDS 清单没闭合')
  const slice = source.slice(open, close)
  const rows = []
  for (const m of slice.matchAll(/\{\s*id: '([^']+)',\s*label: '([^']+)',[\s\S]*?group: '(\w+)',/g)) {
    rows.push({ id: m[1], label: m[2], group: m[3] })
  }
  if (!rows.length) throw new Error('boardHomes.tsx: LAUNCHER_BOARDS 一条都没解析到')
  return rows
}

// boards.ts 里的清单是 TS 数组字面量（一行一项 `{ id: 'x', label: 'y', icon: … }`）
const extractPairs = (source, anchor, name) => {
  const open = source.indexOf(anchor)
  if (open === -1) throw new Error(`boards.ts: ${name} 定义没找到`)
  const close = source.indexOf('\n]', open)
  if (close === -1) throw new Error(`boards.ts: ${name} 清单没闭合`)
  const rows = []
  for (const m of source.slice(open, close).matchAll(/\{ id: '([^']+)', label: '([^']+)'/g)) {
    rows.push({ id: m[1], label: m[2] })
  }
  if (!rows.length) throw new Error(`boards.ts: ${name} 一条都没解析到`)
  return rows
}

export function parseSidebarBoards(source) {
  return {
    rail: extractPairs(source, 'export const RAIL: RailEntry[] = [', 'RAIL'),
    dsh: extractPairs(source, 'export const DSH: RailEntry[] = [', 'DSH'),
    metaModes: parseMetaModes(source),
  }
}

function parseMetaModes(source) {
  const open = source.indexOf('export const BOARD_META: Record<string, BoardMeta> = {')
  if (open === -1) throw new Error('boards.ts: BOARD_META 定义没找到')
  const close = source.indexOf('\n}', open)
  if (close === -1) throw new Error('boards.ts: BOARD_META 没闭合')
  const modes = {}
  for (const m of source.slice(open, close).matchAll(/'([^']+)': \{ label: '[^']+', mode: '(workspace|panel)'/g)) {
    modes[m[1]] = m[2]
  }
  if (!Object.keys(modes).length) throw new Error('boards.ts: BOARD_META 一条都没解析到')
  return modes
}

export function parsePhoneShell(source) {
  const panelOpen = source.indexOf('const PANEL_OF_BOARD')
  if (panelOpen === -1) throw new Error('PhoneShell.tsx: PANEL_OF_BOARD 定义没找到')
  const panelClose = source.indexOf('\n}', panelOpen)
  if (panelClose === -1) throw new Error('PhoneShell.tsx: PANEL_OF_BOARD 没闭合')
  const panelOfBoard = {}
  for (const m of source.slice(panelOpen, panelClose).matchAll(/([^\s:]+):\s*'([^']+)'/g)) {
    panelOfBoard[m[1]] = m[2]
  }
  const labelsOpen = source.indexOf('const SYSTEM_LABELS = [')
  if (labelsOpen === -1) throw new Error('PhoneShell.tsx: SYSTEM_LABELS 定义没找到')
  const labelsClose = source.indexOf(']', labelsOpen)
  if (labelsClose === -1) throw new Error('PhoneShell.tsx: SYSTEM_LABELS 没闭合')
  const systemLabels = [...source.slice(labelsOpen, labelsClose).matchAll(/'([^']+)'/g)].map((m) => m[1])
  if (!Object.keys(panelOfBoard).length) throw new Error('PhoneShell.tsx: PANEL_OF_BOARD 一条都没解析到')
  if (!systemLabels.length) throw new Error('PhoneShell.tsx: SYSTEM_LABELS 一条都没解析到')
  return { panelOfBoard, systemLabels }
}

// ── 对账（吃纯数据；--self-test 的负向也走这里） ──

export function check({ launcher, rail, dsh, panelOfBoard, systemLabels, metaModes }) {
  const problems = []
  const uniq = (list) => [...new Set(list)]
  const railLabels = rail.map((r) => r.label)
  const railByLabel = new Map(rail.map((r) => [r.label, r.id]))
  const dshLabels = dsh.map((r) => r.label)

  // 1) 入口集合一致（双向）
  const railDshLabels = uniq([...railLabels, ...dshLabels])
  const launcherLabels = launcher.map((b) => b.label)
  for (const label of railDshLabels) {
    if (!launcherLabels.includes(label)) problems.push(`桌面导轨有「${label}」（RAIL/DSH），LAUNCHER_BOARDS 没跟 → 手机首页/「更多」会静默缺入口`)
  }
  for (const label of launcherLabels) {
    if (!railDshLabels.includes(label)) problems.push(`LAUNCHER_BOARDS 有「${label}」，RAIL/DSH 都没有 → 手机/导轨两侧入口集合不一致`)
  }

  // 2) PANEL_OF_BOARD：键 = RAIL 的 panel 型板块（且在 LAUNCHER_BOARDS 里），值 = 同 label 的 RAIL id
  const railPanelLabels = railLabels.filter((label) => metaModes[label] === 'panel' && launcherLabels.includes(label))
  for (const label of railPanelLabels) {
    if (!(label in panelOfBoard)) problems.push(`PANEL_OF_BOARD 缺「${label}」（RAIL panel 型板块）→ 底栏当前态高亮会静默失效`)
    else if (panelOfBoard[label] !== railByLabel.get(label)) problems.push(`PANEL_OF_BOARD「${label}」指向 ${panelOfBoard[label]}，RAIL 同名板块是 ${railByLabel.get(label)} → 高亮/打开会错位`)
  }
  for (const label of Object.keys(panelOfBoard)) {
    if (!railPanelLabels.includes(label)) problems.push(`PANEL_OF_BOARD 多出「${label}」（不在 RAIL 的 panel 型板块里）→ 三处清单漂移`)
  }

  // 3) SYSTEM_LABELS ≡ DSH labels，且都在 LAUNCHER_BOARDS 挂 group='system'
  for (const label of dshLabels) {
    if (!systemLabels.includes(label)) problems.push(`SYSTEM_LABELS 缺「${label}」（DSH 面板）→ 手机「更多」不会把它归进系统面板`)
    const inLauncher = launcher.find((b) => b.label === label)
    if (!inLauncher) problems.push(`LAUNCHER_BOARDS 缺「${label}」→ 手机目录少一项`)
    else if (inLauncher.group !== 'system') problems.push(`LAUNCHER_BOARDS「${label}」group=${inLauncher.group}，应为 system`)
  }
  for (const label of systemLabels) {
    if (!dshLabels.includes(label)) problems.push(`SYSTEM_LABELS 有「${label}」，DSH 里没有 → 按 label 反查面板会静默失效`)
  }

  // 4) 自身无重复
  for (const [key, list] of [['id', launcher.map((b) => b.id)], ['label', launcherLabels]]) {
    const dup = uniq(list.filter((v, i) => list.indexOf(v) !== i))
    if (dup.length) problems.push(`LAUNCHER_BOARDS 有重复 ${key}: ${dup.join('、')}`)
  }
  return problems
}

// ── 主流程 ──

const launcher = parseLauncherBoards(read(join('plugins', 'gaea-desktop', 'client', 'boardHomes.tsx')))
const { rail, dsh, metaModes } = parseSidebarBoards(read(SIDEBAR_BOARDS))
const { panelOfBoard, systemLabels } = parsePhoneShell(read(join('plugins', 'gaea-desktop', 'client', 'mobile', 'PhoneShell.tsx')))

if (process.argv.includes('--self-test')) {
  // 负向自测：内存里改坏数据（不碰源文件），同一套 check() 必须抓到每一类漂移
  const real = { launcher, rail, dsh, panelOfBoard, systemLabels, metaModes }
  const dropFirst = (list) => list.slice(1)
  const cases = [
    ['RAIL 少一条（模拟导轨新增后手机没跟的反向：LAUNCHER 有、RAIL 无）', { ...real, rail: dropFirst(rail) }, 'RAIL/DSH 都没有'],
    ['LAUNCHER 少一条（导轨新增板块手机没跟）', { ...real, launcher: dropFirst(launcher) }, '静默缺入口'],
    ['PANEL_OF_BOARD 错 id（模拟 RAIL id 改名没跟）', { ...real, panelOfBoard: { ...panelOfBoard, [Object.keys(panelOfBoard)[0]]: 'gaea-wrong' } }, '错位'],
    ['PANEL_OF_BOARD 少一键', { ...real, panelOfBoard: {} }, '高亮会静默失效'],
    ['SYSTEM_LABELS 缺一条', { ...real, systemLabels: dropFirst(systemLabels) }, '系统面板'],
    ['SYSTEM_LABELS 多一条', { ...real, systemLabels: [...systemLabels, '不存在的面板'] }, 'DSH 里没有'],
  ]
  let bad = 0
  for (const [name, mutated, expect] of cases) {
    const hit = check(mutated).some((p) => p.includes(expect))
    if (hit) console.log('  ok   自测：' + name)
    else { bad += 1; console.log('  FAIL 自测：' + name + ` — 没有产出含「${expect}」的问题行`) }
  }
  const clean = check(real)
  if (clean.length === 0) console.log('  ok   自测：真实三处清单零漂移')
  else { bad += 1; console.log('  FAIL 自测：真实三处清单竟然有问题 — ' + clean.join('；')) }
  console.log(bad ? `self-test FAILED（${bad}/${cases.length + 1}）` : `self-test OK（${cases.length + 1} 项）`)
  process.exit(bad ? 1 : 0)
}

const problems = check({ launcher, rail, dsh, panelOfBoard, systemLabels, metaModes })
console.log(`LAUNCHER_BOARDS ${launcher.length} 项 · RAIL ${rail.length} + DSH ${dsh.length} 项 · PANEL_OF_BOARD ${Object.keys(panelOfBoard).length} 项 · SYSTEM_LABELS ${systemLabels.length} 项`)
if (problems.length) {
  for (const p of problems) console.error('FAIL: ' + p)
  console.error(`check-phone-entries FAILED（${problems.length} 处漂移）`)
  process.exit(1)
}
console.log('check-phone-entries OK：三处手机入口清单一致')
