// artifacts-store.js — 产物页登记面：验收标记 + 版本账本（V4 产物登记表/验收状态机
// 的 V5 形态）。数据落会话工作区 `.gaea/work/artifacts/` 下三个小文件，全是面板层
// 簿记（collectArtifacts 不收 .gaea，不进产物清单）：
//   registry.json  验收/驳回标记 {paths:{<rel>:{status,at,versionAt,versionHash}}}
//                  status ∈ confirmed（已验收）/ redo（要求修改）；「待验收」是缺省态
//                  不落存储（V4 同口径）。versionAt/versionHash=标记时所见版本——
//                  文件前进到新版本后，前端把该标记视同回「待验收」（新版本不看旧结论）。
//   state.json     观测基线 {paths:{<rel>:{mtime,bytes,hash}}}——上次登记见到的状态
//   ledger.jsonl   版本流水（一行一版 {path,at,bytes,hash,kind,zone,src}，追加）
//
// 版本登记口径：清单被拉取时观测（observe）——(mtime,bytes) 与基线不同才重算
// sha256，内容哈希真变了才追加一版（touch 不算新版本）。观测不到的窗口（页面
// 没开着时被覆盖多次）合并成一版，如实登记「登记面」粒度；带基线快照的证据卡
//（journal）才是可恢复面，两层数据在 /artifacts/meta 里汇给前端。
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, stat, appendFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// 超过 64MB 的产物不进登记面（哈希成本高、也没人逐版对这么大的文件）。
export const HASH_MAX_BYTES = 64 * 1024 * 1024
// 流水上限（行数）：超过即重写保留最新一半——登记面是簿记不是档案。
const LEDGER_MAX_LINES = 8000
const LEDGER_KEEP_LINES = 4000

const dirOf = (root) => join(root, '.gaea', 'work', 'artifacts')
const relJoin = (root, rel) => join(root, ...String(rel).split('/'))

// 单宿主进程内串行化（并发清单/标记请求不会交叉写同一份 state）。
let chain = Promise.resolve()
const enqueue = (fn) => {
  const next = chain.then(fn, fn)
  chain = next.catch(() => {})
  return next
}

const sha256hex = (buf) => createHash('sha256').update(buf).digest('hex')
const hash8 = (buf) => sha256hex(buf).slice(0, 8)

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

async function writeJsonAtomic(file, value) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
  await writeFile(tmp, JSON.stringify(value), 'utf8')
  await rename(tmp, file)
}

export async function readRegistry(root) {
  const data = await readJson(join(dirOf(root), 'registry.json'), { version: 1, paths: {} })
  return data && typeof data.paths === 'object' && data.paths ? data.paths : {}
}

const writeRegistry = async (root, paths) => {
  await mkdir(dirOf(root), { recursive: true }).catch(() => {})
  await writeJsonAtomic(join(dirOf(root), 'registry.json'), { version: 1, paths })
}

// markStatus 写一条验收标记；status='open' 即删除（回到缺省待验收）。
// version 锚点取该文件当前观测值（mtime + 哈希）——「标记的是哪一版」。
export async function markStatus(root, rel, status, observed) {
  return enqueue(async () => {
    const paths = await readRegistry(root)
    if (status !== 'confirmed' && status !== 'redo') {
      delete paths[rel]
    } else {
      paths[rel] = {
        status,
        at: new Date().toISOString(),
        versionAt: observed ? observed.mtime : 0,
        versionHash: observed ? observed.hash : '',
      }
    }
    await writeRegistry(root, paths)
    return paths
  })
}

async function fileHash8(abs) {
  try {
    const info = await stat(abs)
    if (!info.isFile() || info.size > HASH_MAX_BYTES) return ''
    return hash8(await readFile(abs))
  } catch {
    return ''
  }
}

// observeArtifacts 对照观测基线登记版本，返回本次清单每行的内容哈希（hash8，
// 登记不了的为空串）。files 是 collectArtifacts 的行（path/mtime/bytes/kind/zone）。
export async function observeArtifacts(root, files) {
  return enqueue(async () => {
    const dir = dirOf(root)
    await mkdir(dir, { recursive: true }).catch(() => {})
    const state = await readJson(join(dir, 'state.json'), { paths: {} })
    if (!state.paths || typeof state.paths !== 'object') state.paths = {}
    const versions = []
    let dirty = false
    const hashes = {}
    for (const file of files) {
      const rel = String(file.path)
      const prev = state.paths[rel]
      let hash = ''
      if (file.bytes <= HASH_MAX_BYTES) {
        if (prev && prev.mtime === file.mtime && prev.bytes === file.bytes) hash = prev.hash
        else hash = await fileHash8(relJoin(root, rel))
      }
      hashes[rel] = hash
      if (!hash) continue
      if (!prev || prev.hash !== hash) {
        versions.push({ path: rel, at: file.mtime, bytes: file.bytes, hash, kind: file.kind || '', zone: file.zone || '', src: 'observe' })
        state.paths[rel] = { mtime: file.mtime, bytes: file.bytes, hash }
        dirty = true
      } else if (prev.mtime !== file.mtime || prev.bytes !== file.bytes) {
        state.paths[rel] = { mtime: file.mtime, bytes: file.bytes, hash }
        dirty = true
      }
    }
    if (versions.length) {
      await appendFile(join(dir, 'ledger.jsonl'), versions.map((v) => JSON.stringify(v)).join('\n') + '\n', 'utf8').catch(() => {})
      await compactLedger(dir)
    }
    if (dirty) await writeJsonAtomic(join(dir, 'state.json'), state).catch(() => {})
    return hashes
  })
}

// observeOne 单文件观测（标记验收时取当前版本锚点用），返回 {mtime,bytes,hash}。
export async function observeOne(root, rel) {
  return enqueue(async () => {
    const abs = relJoin(root, rel)
    let info
    try {
      info = await stat(abs)
      if (!info.isFile()) return null
    } catch {
      return null
    }
    const dir = dirOf(root)
    const state = await readJson(join(dir, 'state.json'), { paths: {} })
    if (!state.paths || typeof state.paths !== 'object') state.paths = {}
    const mtime = Math.floor(info.mtimeMs / 1000)
    const bytes = info.size
    const prev = state.paths[rel]
    let hash = ''
    if (bytes <= HASH_MAX_BYTES) {
      if (prev && prev.mtime === mtime && prev.bytes === bytes) hash = prev.hash
      else hash = await fileHash8(abs)
    }
    if (hash) {
      if (!prev || prev.hash !== hash) {
        state.paths[rel] = { mtime, bytes, hash }
        await appendFile(join(dir, 'ledger.jsonl'), JSON.stringify({ path: rel, at: mtime, bytes, hash, src: 'observe' }) + '\n', 'utf8').catch(() => {})
        await writeJsonAtomic(join(dir, 'state.json'), state).catch(() => {})
      }
    }
    return hash ? { mtime, bytes, hash } : null
  })
}

// readVersions 读版本流水（新→旧），按路径分组、每组留 cap 条。
export async function readVersions(root, cap = 50) {
  let raw = ''
  try {
    raw = await readFile(join(dirOf(root), 'ledger.jsonl'), 'utf8')
  } catch {
    return {}
  }
  const byPath = {}
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let entry
    try {
      entry = JSON.parse(trimmed)
    } catch {
      continue
    }
    if (!entry || typeof entry.path !== 'string' || typeof entry.hash !== 'string') continue
    const group = (byPath[entry.path] = byPath[entry.path] || [])
    group.push({ at: entry.at, bytes: entry.bytes, hash: entry.hash, kind: entry.kind || '', zone: entry.zone || '', src: 'observe' })
  }
  for (const path of Object.keys(byPath)) {
    byPath[path] = byPath[path].slice(-cap).reverse()
    if (!byPath[path].length) delete byPath[path]
  }
  return byPath
}

// compactLedger 流水超限重写（保留最新一半）。
async function compactLedger(dir) {
  try {
    const file = join(dir, 'ledger.jsonl')
    const info = await stat(file)
    if (info.size < LEDGER_MAX_LINES * 96) return // 粗略行高 ~96B，别每次都全读
    const raw = await readFile(file, 'utf8')
    const lines = raw.split('\n').filter((l) => l.trim())
    if (lines.length <= LEDGER_MAX_LINES) return
    await writeFile(file, lines.slice(-LEDGER_KEEP_LINES).join('\n') + '\n', 'utf8')
  } catch {
    // 簿记压实失败无害，下轮再试
  }
}

const sha8 = (buf) => sha256hex(buf).slice(0, 8)
export { sha8 }
