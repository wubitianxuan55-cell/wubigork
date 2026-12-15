// evidence-journal.js — 证据卡的读取与回滚落账（产物页「证据卡列表与回滚」的数据面）。
//
// 卡片是旁车 evidence 包落的 JSONL（`<DSH_HOME>/.gaea/work/journal/*.jsonl`，
// 造价/方案旁车共用一个目录；文件类卡 After={path,fileHash}、BaselineFile=改前
// 整文件基线快照）。产物页只列**当前工作区内**的文件卡；库写入卡（quota:/资源
// 等无路径目标）不在产物页出现——它们回滚走会话工具 cost_library action=rollback。
//
// 回滚（restore）：与旁车 rollbackFile 同守卫——当前文件 sha256 ≠ 卡上 fileHash
// 即拒（记录之后被改过绝不覆盖）；恢复前先给当前内容留快照（.gaea/work/rollback/
// panel-*.before），回滚动作自身落一张新卡（可再撤销=撤销恢复）。GAEA_JOURNAL_DIR
// 可改指别的目录（沙箱/测试用），缺省锚 DSH_HOME。
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, stat, unlink, appendFile, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'

/**
 * @typedef {Object} RawJournalRecord
 * @property {string} [id]
 * @property {string} [at]
 * @property {string} [tool]
 * @property {string} [action]
 * @property {string} [target]
 * @property {string} [baselineFile]
 * @property {unknown} [after]
 * @property {string} [actor]
 * @property {string} [note]
 */

// journalRoot 证据目录锚点；没配 DSH_HOME/GAEA_JOURNAL_DIR 时返回 null（登记面降级）。
export function journalRoot() {
  const dir = (process.env.GAEA_JOURNAL_DIR || '').trim()
  if (dir) return { journal: dir, rollback: join(dir, '..', 'rollback') }
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) return null
  const base = join(home, '.gaea', 'work')
  return { journal: join(base, 'journal'), rollback: join(base, 'rollback') }
}

const sha8text = (text) => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex').slice(0, 8)

const safeParse = (raw) => {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    return null
  }
}

const FILE_SHA_RE = /^[0-9a-f]{64}$/i

// withinRoot 判绝对路径是否落在工作区内（resolve 归一后按段比对，不认前缀巧合）。
export function withinRoot(root, abs) {
  if (!abs || !isAbsolute(abs)) return false
  const rel = relative(resolve(root), resolve(abs))
  return !!rel && rel !== '..' && !rel.startsWith('..') && !isAbsolute(rel)
}

function cardPathOf(record) {
  const after = safeParse(record.after)
  const candidate = after && typeof after.path === 'string' && isAbsolute(after.path)
    ? after.path
    : (typeof record.target === 'string' && isAbsolute(record.target) ? record.target : '')
  return candidate
}

function cardFileHash(record) {
  const after = safeParse(record.after)
  return after && typeof after.fileHash === 'string' && FILE_SHA_RE.test(after.fileHash)
    ? after.fileHash.toLowerCase()
    : ''
}

// readCards 读当前工作区内的文件卡（新→旧，最多 limit 张）。返回行带
// restorable（有基线快照 + 哈希可守卫 + 目标文件还在）与 failReason（不可恢复原因）。
export async function readCards(workspaceRoot, limit = 200) {
  const base = journalRoot()
  if (!base) return { available: false, cards: [], reason: '没有 DSH_HOME，读不到证据目录' }
  let names
  try {
    const { readdir } = await import('node:fs/promises')
    names = (await readdir(base.journal)).filter((n) => n.endsWith('.jsonl')).sort().reverse()
  } catch {
    return { available: true, cards: [], reason: '' }
  }
  const cards = []
  for (const name of names) {
    if (cards.length >= limit) break
    let raw = ''
    try {
      raw = await readFile(join(base.journal, name), 'utf8')
    } catch {
      continue
    }
    const lines = raw.split('\n')
    for (let i = lines.length - 1; i >= 0 && cards.length < limit; i--) {
      const line = lines[i].trim()
      if (!line) continue
      let record
      try {
        record = JSON.parse(line)
      } catch {
        continue
      }
      const pathAbs = cardPathOf(record)
      if (!pathAbs || !withinRoot(workspaceRoot, pathAbs)) continue
      const fileHash = cardFileHash(record)
      const hasBaseline = typeof record.baselineFile === 'string' && !!record.baselineFile
      let restorable = false
      let failReason = ''
      if (!fileHash) failReason = '卡上没有文件哈希，守不了卫'
      else if (!hasBaseline) failReason = '无基线快照（生成类新文件）'
      else {
        try {
          const baselineOk = (await stat(record.baselineFile)).isFile()
          const targetOk = (await stat(pathAbs)).isFile()
          restorable = baselineOk && targetOk
          if (!restorable) failReason = targetOk ? '基线快照已不在' : '目标文件已不在'
        } catch {
          failReason = '基线快照已不在'
        }
      }
      cards.push({
        id: record.id || '',
        at: record.at || '',
        tool: record.tool || '',
        action: record.action || '',
        target: pathAbs,
        path: relative(resolve(workspaceRoot), resolve(pathAbs)).split(sep).join('/'),
        fileHash,
        restorable,
        failReason,
        actor: record.actor || '',
        hasBaseline,
      })
    }
  }
  return { available: true, cards, reason: '' }
}

// findCard 按 id 找卡（新文件在前）。返回原始记录或 null。
export async function findCard(id) {
  const base = journalRoot()
  if (!base || !id) return null
  const { readdir } = await import('node:fs/promises')
  let names
  try {
    names = (await readdir(base.journal)).filter((n) => n.endsWith('.jsonl')).sort().reverse()
  } catch {
    return null
  }
  for (const name of names) {
    let raw = ''
    try {
      raw = await readFile(join(base.journal, name), 'utf8')
    } catch {
      continue
    }
    const lines = raw.split('\n')
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim()
      if (!line) continue
      try {
        const record = JSON.parse(line)
        if (record && record.id === id) return record
      } catch {
        // 单行损坏跳过（旁车同口径）
      }
    }
  }
  return null
}

// appendCard 落一张卡（panel-*.jsonl；旁车 LoadRecords 读全目录 *.jsonl，天然合账）。
export async function appendCard(record) {
  const base = journalRoot()
  if (!base) throw new Error('没有 DSH_HOME，落不了证据卡')
  await mkdir(base.journal, { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 19)
  const file = join(base.journal, `panel-${stamp}.jsonl`)
  const full = { at: new Date().toISOString(), actor: 'panel', ...record, id: record.id || `ev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` }
  await appendFile(file, JSON.stringify(full) + '\n', 'utf8')
  return full.id
}

const sanitizeTail = (target) => basename(target).replace(/[^\w.\u4e00-\u9fff-]+/g, '_').slice(0, 60) || 'file'

/**
 * restoreToBaseline 把文件恢复到证据卡基线（守卫+恢复前快照+回滚卡）。
 * @param {string} workspaceRoot 当前会话工作区根（恢复目标必须在内）
 * @param {RawJournalRecord} record 证据卡原始记录
 * @returns {Promise<{path:string, rel:string, restoredBytes:number, newCardId:string}>}
 */
export async function restoreToBaseline(workspaceRoot, record) {
  const after = safeParse(record.after)
  const target = after && typeof after.path === 'string' ? after.path : ''
  const fileHash = cardFileHash(record)
  if (!target || !isAbsolute(target)) throw new Error('证据卡缺文件定位信息，无法恢复')
  if (!fileHash) throw new Error('卡上没有文件哈希，守不了卫')
  if (!withinRoot(workspaceRoot, target)) throw new Error('目标不在当前会话工作区内')
  if (typeof record.baselineFile !== 'string' || !record.baselineFile) throw new Error('该证据卡无基线快照，无法恢复')
  let baseline
  try {
    baseline = await readFile(record.baselineFile)
  } catch {
    throw new Error('读基线快照失败（快照已不在）')
  }
  let current
  try {
    current = await readFile(target)
  } catch {
    throw new Error(`文件已不在，无法恢复：${target}`)
  }
  const currentHash = createHash('sha256').update(current).digest('hex').toLowerCase()
  if (currentHash !== fileHash) {
    throw new Error('文件在记录之后又被改过，拒绝覆盖——先核对现状（文件内容已前进，回放旧基线会盖掉新改动）')
  }
  // 恢复前先快照当前内容（尽力而为）：失败不阻断恢复，只是这张回滚卡自身不可再撤销。
  const base = journalRoot()
  let snapshot = ''
  if (base) {
    try {
      await mkdir(base.rollback, { recursive: true })
      snapshot = join(base.rollback, `panel-${sanitizeTail(target)}-${Date.now()}.before`)
      await copyFile(target, snapshot)
    } catch {
      snapshot = ''
    }
  }
  const tmp = `${target}.rollback-tmp`
  await writeFile(tmp, baseline)
  try {
    await rename(tmp, target)
  } catch {
    await unlink(tmp).catch(() => {})
    throw new Error('盖回原文件失败（文件被占用？先关掉 Excel/WPS 再试）')
  }
  const restored = await readFile(target).catch(() => baseline)
  const afterJson = JSON.stringify({ path: target, fileHash: createHash('sha256').update(restored).digest('hex').toLowerCase() })
  const newCardId = await appendCard({
    tool: 'artifacts',
    action: 'rollback',
    target,
    beforeHash: sha8text(JSON.stringify({ path: target, fileHash: currentHash })),
    afterHash: sha8text(afterJson),
    baselineFile: snapshot || undefined,
    before: JSON.stringify({ path: target, fileHash: currentHash }),
    after: afterJson,
    note: `产物页按证据卡 ${record.id || '(无 id)'} 恢复；恢复前内容${snapshot ? '已留快照（此卡可再撤销）' : '快照失败（此卡不可再撤销）'}`,
  })
  return { path: target, rel: relative(resolve(workspaceRoot), resolve(target)).split(sep).join('/'), restoredBytes: baseline.length, newCardId }
}
