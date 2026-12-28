// clean-tree-verify.mjs — 干净树构建/冒烟一轮跑完（本机口径）。
//
// 流程：git worktree（当前 HEAD，detached）→ 便携 Node 从主树拷 → 改写 worktree
// profile 的插件 link 依赖为相对路径（隔离插件代码）+ 旁车 exe 路径改写为本树 →
// pnpm install → 旁车 go vet / test / build → 十一个面板 build → 五项静态检查 → 面板+宿主冒烟
// （临时家）→ boot 冒烟（3095，探活 401 配对页）→ 收尾（停进程、worktree 移除）。
//
// （2026-12-13 并插件后无 brand-gaea file: 依赖——旧边界已消失）work/ 不入库，
// 白名单单文件也救不了跨机器的绝对路径——跨机器装机属 m0 完整安装器范畴）。
// 用法：node scripts/clean-tree-verify.mjs [--keep]（--keep 保留现场供排查）
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const keep = process.argv.includes('--keep')
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
const tree = join(tmpdir(), `gaea-clean-${stamp}`)
const smokeNm = process.env.GAEA_SMOKE_NODE_MODULES || 'C:/Users/wubi/.zcode/smoke-deps/package.json'
const steps = []
let current = ''
const say = (msg) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)
const step = (name, fn) => {
  current = name
  say(`▶ [${steps.length + 1}] ${name}`)
  try {
    const r = fn()
    steps.push([name, true, ''])
    say(`✔ ${name}`)
    return r
  } catch (error) {
    steps.push([name, false, String((error && error.message) || error)])
    say(`✘ ${name}: ${(error && error.message) || error}`)
    throw Object.assign(new Error(`step failed: ${name}`), { cause: error })
  }
}
const run = (cmd, opts = {}) => {
  const r = spawnSync(cmd, { shell: true, stdio: 'pipe', encoding: 'utf8', timeout: opts.timeout || 600000, cwd: opts.cwd || root })
  if (r.status !== 0) throw new Error(`命令失败（exit ${r.status}）：${cmd}\n${(r.stdout || '').slice(-1500)}\n${(r.stderr || '').slice(-1500)}`)
  return r
}

const cleanup = (keepTree) => {
  // boot 冒烟的 web 进程收尾：先按端口杀监听者，再按命令行清扫残留（监听者被杀后
  // 其父/兄弟进程可能还活着并占着目录句柄——首轮真跑的教训，不扫会 EPERM）。
  try {
    const out = spawnSync('netstat', ['-ano'], { shell: true, encoding: 'utf8' }).stdout || ''
    const pids = new Set([...out.matchAll(/127\.0\.0\.1:3095\s+\S+\s+LISTENING\s+(\d+)/g)].map((m) => m[1]))
    for (const pid of pids) spawnSync('taskkill', ['/F', '/PID', pid], { shell: true })
    spawnSync('ping', ['-n', '2', '127.0.0.1'], { shell: true, stdio: 'ignore' })
    spawnSync('powershell', ['-NoProfile', '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match '${tree.replace(/[\\/]/g, '\\\\')}' } | ForEach-Object { taskkill /F /PID $_.ProcessId }`], { shell: true, encoding: 'utf8', timeout: 60000 })
  } catch { /* 尽力面 */ }
  if (tree.startsWith(tmpdir()) && existsSync(tree)) {
    try {
      run('git worktree remove --force ' + JSON.stringify(tree), { cwd: root, timeout: 120000 })
    } catch {
      // 半成功状态（元数据已注销但文件没删净）：fs.rmSync 兜底
      try { rmSync(tree, { recursive: true, force: true, maxRetries: 3, retryDelay: 800 }) } catch { /* --keep 排查 */ }
    }
    try { run('git worktree prune', { cwd: root, timeout: 60000 }) } catch { /* 尽力面 */ }
    if (existsSync(tree)) { try { rmSync(tree, { recursive: true, force: true, maxRetries: 2, retryDelay: 500 }) } catch { /* 尽力面 */ } }
  }
  say(keepTree ? '现场保留（--keep）：' + tree : 'worktree 已清理')
}

try {
  step('1/10 worktree（当前 HEAD）', () => {
    run(`git worktree add --detach ${JSON.stringify(tree)} HEAD`, { cwd: root, timeout: 120000 })
    if (!existsSync(join(tree, 'start-v5-web.ps1'))) throw new Error('worktree 内容不对')
  })

  step('2/10 便携 Node 从主树拷', () => {
    cpSync(join(root, 'runtime/node-v24.24.0-win-x64'), join(tree, 'runtime/node-v24.24.0-win-x64'), { recursive: true })
  })

  step('3/10 根 npm install（dsh+esbuild+acorn 系——面板 build/检查/boot 的依赖面）', () => {
    run('npm install --no-audit --no-fund', { cwd: tree, timeout: 900000 })
    if (!existsSync(join(tree, 'node_modules/esbuild'))) throw new Error('esbuild 没装上')
  })

  step('4/10 profile 依赖改写为相对（插件隔离）+ 旁车路径改本树', () => {
    const pkgPath = join(tree, 'home/profiles/web/package.json')
    const pkg = readFileSync(pkgPath, 'utf8')
    const rewritten = pkg.replaceAll('link:C:/AI/Gaea/plugins/', 'link:../../../plugins/')
    if (rewritten === pkg) throw new Error('没改写任何 link: 依赖——主树 package.json 形状变了？')
    writeFileSync(pkgPath, rewritten)
    // pnpm-lock 的 importer 里 specifier 也带绝对路径；pnpm install 会按新 specifier 重排（一次性）。
    const patchPath = join(tree, 'home/profiles/web/cordis.patch.yml')
    const patch = readFileSync(patchPath, 'utf8')
    writeFileSync(patchPath, patch.replaceAll(join(root, 'runtime', 'bin') + '\\', join(tree, 'runtime', 'bin') + '\\'))
  })

  step('5/10 pnpm install（profiles/web）', () => {
    run('pnpm install', { cwd: join(tree, 'home/profiles/web'), timeout: 900000 })
  })

  step('6/10 旁车 go vet + go test + build 三旁车 + 桌面壳 + 品牌 ico/png', () => {
    // 干净树也跑 vet / test（2026-12-19 审计补）：此前只 build——工作树 verify-all 绿、提交时
    // 漏了文件的话，发布件的源码从没被测过。与 verify-all 同口径：vet → test → build。
    run('go vet ./...', { cwd: join(tree, 'sidecar'), timeout: 600000 })
    run('go test ./...', { cwd: join(tree, 'sidecar'), timeout: 900000 })
    run(`node ${JSON.stringify(join(tree, 'sidecar/build.mjs'))}`, { cwd: tree, timeout: 600000 })
    for (const exe of ['gaea-cost-sidecar.exe', 'gaea-proposal-sidecar.exe', 'gaea-wenxue-sidecar.exe']) {
      if (!existsSync(join(tree, 'runtime/bin', exe))) throw new Error('缺 ' + exe)
    }
    // 桌面壳（2026-12-27 起是 Electron 薄壳 tools\gaea-desktop-shell，取代 12-13 的裸 WebView2 壳）：
    // 干净树里没有 node_modules，按锁文件装 Electron（二进制走工具目录 .npmrc 的 npmmirror，
    // @electron/get 的缓存在 %LOCALAPPDATA%\electron\Cache）再出包。
    // 依赖必须先于品牌图标装：make-gaea-ico 借 Electron 缩放（2026-12-28 修——此前出图标排在
    // npm ci 之前，干净树里必然停在「Electron 运行时没装上」；主树里 Electron 早已装着所以
    // verify-all 看不出来）。
    run('npm ci --no-audit --no-fund', { cwd: join(tree, 'tools/gaea-desktop-shell'), timeout: 600000 })
    run(`node ${JSON.stringify(join(tree, 'scripts/make-gaea-ico.mjs'))}`, { cwd: tree, timeout: 120000 })
    run(`node ${JSON.stringify(join(tree, 'tools/gaea-desktop-shell/build.mjs'))}`, { cwd: tree, timeout: 600000 })
    if (!existsSync(join(tree, 'runtime/desktop-shell/Gaea.exe'))) throw new Error('缺 runtime/desktop-shell/Gaea.exe')
  })

  step('7/10 十一个面板 build', () => {
    for (const id of ['gaea-sidebar', 'gaea-cost', 'gaea-proposal', 'gaea-wenxue', 'gaea-modelcenter', 'gaea-dream', 'gaea-sidepanel', 'gaea-desktop', 'gaea-toolbox', 'gaea-memory', 'gaea-pantheon']) {
      run(`node ${JSON.stringify(join(tree, 'plugins', id, 'build.mjs'))}`, { cwd: tree, timeout: 300000 })
    }
  })

  step('8/10 静态检查五项（含红队隔离、席位模型表）', () => {
    run(`node ${JSON.stringify(join(tree, 'scripts/check-panel-bundles.mjs'))}`, { cwd: tree, timeout: 300000 })
    run(`node ${JSON.stringify(join(tree, 'scripts/check-host-halves.mjs'))}`, { cwd: tree, timeout: 300000 })
    run(`node ${JSON.stringify(join(tree, 'scripts/check-patch-yaml.mjs'))}`, { cwd: tree, timeout: 300000 })
    // 席位预设的模型表 ↔ 引擎实际提供的模型（与 verify-all 同口径；引擎未装/未登录如实 SKIP）
    run(`node ${JSON.stringify(join(tree, 'scripts/check-acp-seat-models.mjs'))}`, { cwd: tree, timeout: 300000 })
    run(`node ${JSON.stringify(join(tree, 'scripts/setup-gaea-redteam.mjs'))} --check`, { cwd: tree, timeout: 120000 })
    // 桌面壳（2026-12-27）：静态钉子 + 负向自测 + 纯逻辑单测（与 verify-all 同口径）
    run(`node ${JSON.stringify(join(tree, 'scripts/check-desktop-shell.mjs'))}`, { cwd: tree, timeout: 120000 })
    run(`node ${JSON.stringify(join(tree, 'scripts/check-desktop-shell.mjs'))} --self-test`, { cwd: tree, timeout: 120000 })
    run(`node --test "tools/gaea-desktop-shell/test/*.test.mjs"`, { cwd: tree, timeout: 300000 })
  })

  step('9/10 面板+宿主冒烟（临时家）', () => {
    const r = run(`set GAEA_SMOKE_NODE_MODULES=${smokeNm}&& node ${JSON.stringify(join(tree, 'scripts/panel-smoke/all.mjs'))}`, { cwd: tree, timeout: 900000 })
    if (!/panel smoke OK/.test(r.stdout || '')) throw new Error('面板冒烟未报 OK')
    const r2 = run(`node ${JSON.stringify(join(tree, 'scripts/host-smoke/all.mjs'))}`, { cwd: tree, timeout: 900000 })
    if (!/host smoke OK/.test(r2.stdout || '')) throw new Error('宿主冒烟未报 OK')
  })

  step('10/10 boot 冒烟（3095，探活 401 配对页）', () => {
    const env = {
      ...process.env,
      DSH_HOME: join(tree, 'home'),
      DSH_AGENTS_HOME: join(tree, 'home', 'agents'),
      DSH_BASE: join(tree, 'node_modules', '@deepseek-ai'),
      DSH_WEB_PORT: '3095',
    }
    env.PATH = join(tree, 'runtime/node-v24.24.0-win-x64') + ';' + env.PATH
    const child = spawn('node.exe', [join(tree, 'node_modules/@deepseek-ai/dsh/lib/bin.js'), 'web', '--host', '127.0.0.1', '--port', '3095', '--no-open'], {
      cwd: tree, env, detached: true, stdio: 'ignore',
    })
    child.unref()
    let alive = false
    for (let i = 0; i < 40; i++) {
      spawnSync('ping', ['-n', '2', '127.0.0.1'], { shell: true, stdio: 'ignore' })
      const r = spawnSync('curl', ['-s', '-o', 'nul', '-w', '%{http_code}', 'http://127.0.0.1:3095/'], { shell: true, encoding: 'utf8' })
      const code = String(r.stdout || '').trim()
      if (code === '401' || code === '200') { alive = true; break }
    }
    if (!alive) throw new Error('boot 冒烟：3095 没在 80s 内给出 401/200')
    say('  boot 健康（401 配对页在）')
  })
} catch (error) {
  // step() 已记失败；落到汇总
}

const failed = steps.some(([, ok]) => !ok)
console.log('\n===== 干净树验证结果 =====')
for (const [name, ok, err] of steps) console.log(`${ok ? '  ✔' : '  ✘'} ${name}${ok ? '' : ' — ' + err}`)
console.log(failed ? `结果：FAIL（失败于：${current}）` : '结果：ALL GREEN')
if (!keep) cleanup()
process.exit(failed ? 1 : 0)
