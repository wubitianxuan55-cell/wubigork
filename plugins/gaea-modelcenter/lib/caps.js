// caps.js — 能力包绑定存储（config.json）：七路能力（image/vision/tts/asr/
// ocr/embed/rerank）各绑 engine+model。消费方（portraitgen 等 Go 旁车）直接
// 读这份 JSON 文件，不依赖宿主进程；GAEA_* 环境变量仍是显式逃生口。
//
// 与撤掉的旁车版同路径同格式：$DSH_HOME/storages/gaea-modelcenter/config.json。
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

export const CAPABILITY_NAMES = ['image', 'vision', 'tts', 'asr', 'ocr', 'embed', 'rerank']

const EMPTY = () => {
  const caps = {}
  for (const n of CAPABILITY_NAMES) caps[n] = {}
  return caps
}

export function createCapabilityStore(dir) {
  let caps = EMPTY()
  let loaded = false

  const path = join(dir, 'config.json')

  // 写盘串行化 + 坏文件留底（口径同 engines.js）：并发写同一个 tmp 会交错；
  // 解析失败若当「不存在」沿用空表，下一次保存就把用户的绑定盖掉。
  let saveChain = Promise.resolve()
  const save = () => {
    const run = async () => {
      await mkdir(dir, { recursive: true })
      const payload = JSON.stringify({ version: 1, capabilities: caps }, null, 1)
      const tmp = `${path}.${process.pid}.tmp`
      await writeFile(tmp, payload, 'utf8')
      await rename(tmp, path)
    }
    const next = saveChain.then(run, run)
    saveChain = next.catch(() => {})
    return next
  }

  return {
    async load() {
      if (loaded) return
      loaded = true
      let raw
      try {
        raw = await readFile(path, 'utf8')
      } catch {
        return
      }
      try {
        const doc = JSON.parse(raw)
        const from = doc && doc.capabilities
        if (from && typeof from === 'object') {
          caps = EMPTY()
          for (const n of CAPABILITY_NAMES) {
            const row = from[n]
            if (row && typeof row === 'object') {
              caps[n] = {
                ...(row.engine ? { engine: String(row.engine) } : {}),
                ...(row.model ? { model: String(row.model) } : {}),
              }
            }
          }
        }
      } catch {
        // 坏文件改名留底，不当「不存在」——否则下一次保存就盖掉它。
        const keep = `${path}.corrupt-${Date.now()}`
        try {
          await rename(path, keep)
          console.warn(`[gaea-modelcenter] config.json 解析失败，已改名留底：${keep}`)
        } catch { /* 留底失败也只能沿用空表 */ }
      }
    },
    list() {
      return { ...caps }
    },
    async set(name, engine, model) {
      if (!CAPABILITY_NAMES.includes(name)) {
        throw new Error(`未知能力 ${name}（可选：${CAPABILITY_NAMES.join('/')}）`)
      }
      caps[name] = {
        ...(engine ? { engine: String(engine) } : {}),
        ...(model ? { model: String(model) } : {}),
      }
      await save()
    },
  }
}
