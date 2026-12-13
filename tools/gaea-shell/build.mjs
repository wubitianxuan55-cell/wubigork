// Build gaea-shell.exe — Gaea 桌面端轻壳（WebView2）。
//
// 两步：
//   1. go-winres simply：把 runtime/gaea.ico 嵌成 exe 资源（.syso，go build 自动拾取）。
//      单尺寸 ICO → go-winres 写出的 RT_ICON 资源 ID 为 1，与 main.go 的 IconId=1 对应
//      （任务栏/Alt+Tab/窗口左上角全部用它）。go-winres 缺失时自动 go install（走 GOPROXY）。
//   2. go build -ldflags "-s -w -H windowsgui"：windowsgui 隐藏控制台。
// 产物：runtime/bin/gaea-shell.exe（构建产物，不入库）。
// 用法：node tools/gaea-shell/build.mjs
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
const dir = join(root, 'tools', 'gaea-shell')
const out = join(root, 'runtime', 'bin', 'gaea-shell.exe')
const ico = join(root, 'runtime', 'gaea.ico')

const run = (cmd, opts = {}) => {
  const r = spawnSync(cmd, { shell: true, stdio: 'pipe', encoding: 'utf8', timeout: 600000, cwd: dir, ...opts })
  if (r.status !== 0) throw new Error(`命令失败（exit ${r.status}）：${cmd}\n${(r.stdout || '')}${(r.stderr || '')}`)
  return r
}

if (!existsSync(ico)) {
  console.error(`缺 ${ico} —— 先跑 node scripts/make-gaea-ico.mjs`)
  process.exit(1)
}

const gopath = process.env.GOPATH || join(process.env.USERPROFILE || process.env.HOME || '', 'go')
const winresBin = join(gopath, 'bin')
const winresExe = join(winresBin, 'go-winres.exe')
if (!existsSync(winresExe)) {
  console.log('installing go-winres...')
  run('go install github.com/tc-hib/go-winres@latest', { timeout: 600000 })
}
if (!existsSync(winresExe)) throw new Error('go-winres 安装后未找到：' + winresExe)
run(`"${winresExe}" simply --icon=${ico} --product-name=Gaea --product-version=0.1.0.0 --out=${JSON.stringify(join(dir, 'winres'))}`, { timeout: 120000 })

mkdirSync(dirname(out), { recursive: true })
run(`go build -ldflags "-s -w -H windowsgui" -o ${JSON.stringify(out)} .`, { cwd: dir, timeout: 600000 })
if (!existsSync(out)) throw new Error('构建产物缺失：' + out)
console.log(out + ' written')
