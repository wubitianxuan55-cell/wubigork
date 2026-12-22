// breeze-proc.js — 自管 Breeze-TTS-2 引擎（breeze-server，8012）：规格与三个口；生命周期在
// engine-proc.js（拉起 / 幂等 / 就绪等待 / 两级停止）。
//
// 来历（2026-12-22，用户令「breeze-server 不要常驻，改成引擎位置启动停止」）：此前没有任何东西
// 管这个进程——12-17 被手工拉起后成了孤儿进程跑了五天（私有提交 4 GB）。现在与 whirl / ComfyUI
// 同在模型中心「本地引擎进程托管」位：默认不跑，用前点启动，不用点停止。
//
// 口径：
//   - 装机：C:\AI\breeze-tts2（GAEA_BREEZE_ROOT 可覆写）——bin\breeze-tts-2-<版本>-windows-x64-<后端>\
//     breeze-server.exe（多个版本取最高；GAEA_BREEZE_BIN 可指定确切 exe）、model\breeze-tts-2-*.gguf
//     （优先 q8_0；GAEA_BREEZE_MODEL 可指定）。
//   - 拉起：breeze-server.exe <模型> --host 127.0.0.1 --port 8012 --voices-dir <exe 目录>\voices；
//     cwd=exe 目录（DLL 同驻）。服务另开 WebSocket 口 ws_port = port + 1（8013），随进程同生同灭。
//   - 就绪：GET /health → {"status":"ok","sample_rate":24000,"ws_port":8013}（模型加载完才应答），
//     至多 120 秒，超时自动停并如实报。
//   - 声线：已保存的 .breeze 声线在 voices 目录里常驻，停机只丢未保存的缓存声线（2026-12-22 核过：
//     当时 36 条全部是已保存的）。
//   - 消费方：朗读走桥 plugins/gaea-speech（每 15 秒重探 /health——停机时回复下方的喇叭按钮不
//     出现，启动后最多 15 秒回来）；绘梦配音的 Breeze 链（plugins/gaea-dream/lib/speech-runtime.js）。
import { accessSync, constants as fsConstants, readdirSync } from 'node:fs'
import http from 'node:http'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { createEngineProc } from './engine-proc.js'

export const BREEZE_PORT = 8012
const PROBE_TIMEOUT_MS = 1500
const START_WAIT_MS = 120 * 1000
const LOG_FILE = join(tmpdir(), 'gaea-voice-v2', 'breeze-server.exe.log')
const DEFAULT_MODEL = 'breeze-tts-2-q8_0.gguf'

function exists(path) {
  if (!path) return false
  try {
    accessSync(path, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

function versionOf(dirName) {
  const m = /-v(\d+(?:\.\d+)+)-/.exec(dirName)
  return m ? m[1].split('.').map(Number) : null
}

/** a、b 是点分版本数组；返回较新的那个（比不出来的留 a）。 */
function newer(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] || 0
    const y = b[i] || 0
    if (x !== y) return x > y ? a : b
  }
  return a
}

/**
 * 装机解析（纯函数，测试直接调）：exe / 模型 / 声线目录，与它们在不在。
 * @param root - Breeze 装机根（其下 bin\ 与 model\）。
 * @param env - 环境变量（GAEA_BREEZE_BIN / GAEA_BREEZE_MODEL 覆写）。
 * @returns 诊断用的路径表。
 */
export function resolveInstall(root, env = process.env) {
  const explicitBin = String(env.GAEA_BREEZE_BIN || '').trim()
  const explicitModel = String(env.GAEA_BREEZE_MODEL || '').trim()
  const binDir = join(root, 'bin')

  let bin = explicitBin
  if (!bin) {
    let best = null
    try {
      for (const name of readdirSync(binDir)) {
        if (!/^breeze-tts-2-/.test(name)) continue
        const candidate = join(binDir, name, 'breeze-server.exe')
        if (!exists(candidate)) continue
        const version = versionOf(name)
        if (!best || (version && (!best.version || newer(version, best.version) === version))) best = { bin: candidate, version }
      }
    } catch {
      // bin 目录不在 = 没装
    }
    bin = best ? best.bin : ''
  }

  let model = explicitModel
  if (!model) {
    const modelDir = join(root, 'model')
    model = join(modelDir, DEFAULT_MODEL)
    if (!exists(model)) {
      try {
        const hit = readdirSync(modelDir).filter((name) => /^breeze-tts-2-.+\.gguf$/i.test(name)).sort()[0]
        if (hit) model = join(modelDir, hit)
      } catch {
        // model 目录不在 = 没装
      }
    }
  }

  const voicesDir = bin ? join(dirname(bin), 'voices') : ''
  return {
    root,
    binDir,
    bin,
    binExists: exists(bin),
    model,
    modelExists: exists(model),
    voicesDir,
    voicesDirExists: exists(voicesDir),
    log: LOG_FILE,
  }
}

const root = () => (process.env.GAEA_BREEZE_ROOT || 'C:\\AI\\breeze-tts2').trim()

export function breezePaths() {
  return resolveInstall(root())
}

function getJson(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: BREEZE_PORT, path: pathname, timeout: PROBE_TIMEOUT_MS }, (res) => {
      let body = ''
      res.on('data', (c) => { body += c })
      res.on('end', () => {
        try { resolve(JSON.parse(body)) } catch (e) { reject(e) }
      })
    })
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
    req.on('error', reject)
  })
}

/** /health 在根路径（模型加载完才应答）；音色清单只在就绪后补一笔，取不到不影响就绪判定。 */
async function probe() {
  const health = await getJson('/health')
  if (!health || health.status !== 'ok') return null
  let voices = null
  try {
    const list = await getJson('/v1/voices')
    voices = Array.isArray(list) ? list.length : null
  } catch {
    // 音色清单读不到：状态里留空
  }
  return { sampleRate: Number(health.sample_rate) || 0, wsPort: Number(health.ws_port) || 0, voices }
}

/** 启动计划（纯函数，测试直接调）：程序 / 参数 / cwd；exe 或模型缺失时给出原因，不拉起。 */
export function buildCommand(paths) {
  if (!paths.binExists) {
    return { problem: { reason: 'bin-not-found', error: `breeze-server.exe 缺失（${paths.binDir} 下的 breeze-tts-2-* 目录里没找到）` }, paths }
  }
  if (!paths.modelExists) return { problem: { reason: 'model-not-found', error: `模型 GGUF 缺失（${paths.model}）` }, paths }
  const args = [paths.model, '--host', '127.0.0.1', '--port', String(BREEZE_PORT)]
  // 声线目录给绝对路径：服务端缺省是相对 cwd 的 `voices`，cwd 一变声线就丢。
  if (paths.voicesDirExists) args.push('--voices-dir', paths.voicesDir)
  return { program: paths.bin, args, cwd: dirname(paths.bin), paths }
}

const proc = createEngineProc({
  id: 'breeze',
  label: 'Breeze',
  port: BREEZE_PORT,
  processName: /breeze-server\.exe/i,
  paths: breezePaths,
  command: () => buildCommand(breezePaths()),
  probe,
  logFile: LOG_FILE,
  startWaitMs: START_WAIT_MS,
})

export const breezeStatus = () => proc.status()
export const breezeStart = () => proc.start()
export const breezeStop = () => proc.stop()
