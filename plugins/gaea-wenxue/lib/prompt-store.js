// gaea-wenxue 写作契约数据档：设置面板「文学写作契约」节的两段可改文本。
//
// 存放 $DSH_HOME/storages/gaea-wenxue/prompts.json：
//   { "grading": string?, "contract": string? }
// 字段缺省（或空串）= 用默认：
//   · grading  → lib/prompt-defaults.js 的 DEFAULT_GRADING（persona 前缀里的
//                {{gaea_wenxue_grading}} 变量，每次汇编取值）
//   · contract → dsh-wubi 补丁行 injectTextByPreset.wenxue 的默认（dsh-wubi 读本档
//                contract 字段优先，见 plugins/dsh-wubi/lib/index.js presetInjectText）
// 读路径在每次提示汇编的热路径上：按 mtime+size 缓存在进程内，文件不变不重解析。
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { DEFAULT_GRADING } from './prompt-defaults.js'

export { DEFAULT_GRADING }

export const GRADING_HEADING = '【内容分级与恒守线】'
export const PROMPT_FIELD_MAX_CHARS = 48 * 1024

// 覆盖档的字段名白名单（别的键一律不认、不写回）。
const FIELDS = ['grading', 'contract']

export function promptsStorePath() {
  const home = (process.env.DSH_HOME || '').trim()
  if (!home) return ''
  return join(home, 'storages', 'gaea-wenxue', 'prompts.json')
}

// normalizePromptText：统一换行、去首尾空白；非字符串/空白 → ''（= 未覆盖）。
export function normalizePromptText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\r\n?/g, '\n').trim()
}

// ensureGradingHeading：分级段的段首标题是这段的身份——用户删掉就补回来。
export function ensureGradingHeading(value) {
  const text = normalizePromptText(value)
  if (!text) return ''
  return text.startsWith(GRADING_HEADING) ? text : GRADING_HEADING + text
}

let cache = { file: '', mtime: -1, size: -1, data: {} }

function parseOverrides(file) {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const data = {}
    const grading = ensureGradingHeading(raw.grading)
    const contract = normalizePromptText(raw.contract)
    if (grading) data.grading = grading
    if (contract) data.contract = contract
    return data
  } catch {
    return {}
  }
}

// readPromptOverrides：当前生效的覆盖（未覆盖的字段不出现）。文件不在/坏档都当「无覆盖」，
// 绝不把提示词汇编打挂；坏档在保存时才会如实报错。
export function readPromptOverrides() {
  const file = promptsStorePath()
  if (!file) return {}
  let stat
  try {
    stat = statSync(file)
  } catch {
    cache = { file: '', mtime: -1, size: -1, data: {} }
    return {}
  }
  if (cache.file === file && cache.mtime === stat.mtimeMs && cache.size === stat.size) return cache.data
  const data = parseOverrides(file)
  cache = { file, mtime: stat.mtimeMs, size: stat.size, data }
  return data
}

// effectiveGrading：系统提示「内容分级与恒守线」段生效文本（覆盖 → 默认）。
export function effectiveGrading() {
  return readPromptOverrides().grading || DEFAULT_GRADING
}

// updatePromptOverrides：锁内读-改-写；mutate 返回下一份对象。写后清缓存。返回下一份。
async function updatePromptOverrides(mutate) {
  const file = promptsStorePath()
  if (!file) throw new Error('DSH_HOME 未设置，文学写作契约无存储根')
  mkdirSync(dirname(file), { recursive: true })
  let next = {}
  await withFileLock(file, async () => {
    let current = {}
    let raw = ''
    try {
      raw = readFileSync(file, 'utf8')
    } catch (e) {
      if (!e || e.code !== 'ENOENT') throw e
    }
    if (raw.trim()) {
      let parsed
      try {
        parsed = JSON.parse(raw)
      } catch (e) {
        throw new Error(`prompts.json 损坏，未保存：${String((e && e.message) || e)}`)
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('prompts.json 不是对象，未保存')
      }
      current = parsed
    }
    const draft = mutate({ ...current })
    const clean = {}
    for (const field of FIELDS) {
      const text = normalizePromptText(draft && draft[field])
      if (text) clean[field] = field === 'grading' ? ensureGradingHeading(text) : text
    }
    next = clean
    await writeFileAtomic(file, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 })
  })
  cache = { file: '', mtime: -1, size: -1, data: {} }
  return next
}

function checkFieldText(field, value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(field === 'grading' ? '「内容分级与恒守线」段不能为空' : '「文学写作执行契约」不能为空')
  }
  if (value.length > PROMPT_FIELD_MAX_CHARS) {
    throw new Error(`文本过长（上限 ${PROMPT_FIELD_MAX_CHARS} 字）`)
  }
}

// savePromptOverrides({ grading, contract })：两段都必须是非空文本；写覆盖档（落盘持久，
// 重启保留）。返回写后的覆盖对象。
export async function savePromptOverrides(input) {
  const grading = input && input.grading
  const contract = input && input.contract
  checkFieldText('grading', grading)
  checkFieldText('contract', contract)
  return updatePromptOverrides((current) => ({
    ...current,
    grading: ensureGradingHeading(grading),
    contract: normalizePromptText(contract),
  }))
}

// resetPromptOverrides(field)：field = 'grading' | 'contract' | 省略/'all'（清空全部覆盖）。
export async function resetPromptOverrides(field) {
  if (field !== undefined && field !== 'all' && !FIELDS.includes(field)) {
    throw new Error('reset：只认 grading / contract / all')
  }
  return updatePromptOverrides((current) => {
    if (field === undefined || field === 'all') return {}
    const next = { ...current }
    delete next[field]
    return next
  })
}
