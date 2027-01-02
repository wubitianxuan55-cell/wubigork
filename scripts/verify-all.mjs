// verify-all.mjs — 在当前工作树上跑完整验证链：AGENTS.md「构建与验证」那一串的一条命令版。
// clean-tree-verify 验的是已提交的 HEAD（worktree）；日常改完还没提交时靠这条——它不建
// worktree、不重装依赖，跑的就是眼前这棵树。面板 bundle 每次全部重建，所以改了
// plugins\_shared\client\ 也不用记得「哪几个 bundle 要重 build」。
//   node scripts\verify-all.mjs            全链：重建 11 个面板 → 旁车 go test / vet / build → 静态检查 → 双冒烟
//   node scripts\verify-all.mjs --checks   跳过重建与旁车，只跑静态检查与冒烟（只改了 patch / 宿主半边时用）
// 面板冒烟要的 react/react-dom/jsdom 不在工作区里：取 GAEA_SMOKE_NODE_MODULES，没设就指
// ~\.zcode\smoke-deps\package.json（AGENTS.md「构建与验证」）；两处都没有则如实失败并给重装命令。
import { spawnSync } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sidecarDir = join(root, 'sidecar')
const node = process.execPath
const checksOnly = process.argv.includes('--checks')

const PANELS = ['gaea-sidebar', 'gaea-cost', 'gaea-proposal', 'gaea-wenxue', 'gaea-modelcenter', 'gaea-dream', 'gaea-sidepanel', 'gaea-desktop', 'gaea-toolbox', 'gaea-memory', 'gaea-pantheon']
const EXES = ['gaea-cost-sidecar.exe', 'gaea-proposal-sidecar.exe', 'gaea-wenxue-sidecar.exe']
const SIDECAR_BUILD = '旁车 vet + build'

const steps = checksOnly ? [] : [
  // gaea-sidebar 2027-01-01 起有自己的 build.mjs（client/ 源码 → lib/client.js）；fork-sidebar.mjs 已删
  ...PANELS.map((id) => [`build ${id}`, [node, `plugins/${id}/build.mjs`], root]),
  ['旁车 go test', ['go', 'test', './...'], sidecarDir],
  [SIDECAR_BUILD, [node, 'sidecar/build.mjs'], root],
]
steps.push(
  ['check-panel-bundles', [node, 'scripts/check-panel-bundles.mjs'], root],
  ['check-host-halves', [node, 'scripts/check-host-halves.mjs'], root],
  // 手机局域网入口的静态钉子：监听钉回环、信任清单只走环境变量、防火墙只放行
  // 专用网络+本地子网（2026-12-19 计划阶段 1）。
  ['check-mobile-entry', [node, 'scripts/check-mobile-entry.mjs'], root],
  // 桌面壳（2026-12-27）：纯逻辑单测（地址策略 / 宿主保障 / 提醒判据 / 窗口状态 / 设置）+ 启动器接线、
  // 安全面、宿主边界、标记契约的静态钉子及其负向自测。
  ['桌面壳单测', [node, '--test', 'tools/gaea-desktop-shell/test/*.test.mjs'], root],
  ['check-desktop-shell', [node, 'scripts/check-desktop-shell.mjs'], root],
  ['桌面壳守门负向', [node, 'scripts/check-desktop-shell.mjs', '--self-test'], root],
  // 启动器脱离 Job 回归（2026-12-28：agent 工具的 shell 跑在 kill-on-close Job 里，Start-Process 拉起的
  // 宿主随该程序退出被静默终止）：真的起进程，用 Job 的 LimitFlags 当指纹对照 WMI 路径与裸 Start-Process。
  ['启动器脱离 Job 回归', [node, 'scripts/host-smoke/detached-spawn.test.mjs'], root],
  // 启动器维护锁回归（2026-12-28：桌面壳 0.2.3 的宿主守望在宿主消失约 45 秒后调启动器把它拉回来；
  // 基座升级这类要停宿主的维护，没有锁就会被启动器撞在装了一半的树上）。
  ['启动器维护锁回归', [node, 'scripts/host-smoke/host-maintenance.test.mjs'], root],
  // 启动器「等在启动的宿主、不拉第二个」回归（2027-01-01：桌面壳的宿主守望约 45 秒后调启动器，落在冷启动
  // 「进程在、端口还没在听」的窗口里，第二个启动器又拉一个 dsh web 撞口 EADDRINUSE——留档的五份
  // startup-*.log 全是它）。假进程表跑七个用例 + 宽限判定对照 + spawn 前先扫的静态钉子。
  ['启动器等待在启动的宿主回归', [node, 'scripts/host-smoke/launcher-boot-wait.test.mjs'], root],
  // 手机入口三份手工清单的对账 + 负向自测（2026-12-26 审计：导轨加板块手机没跟是静默缺入口）
  ['check-phone-entries', [node, 'scripts/check-phone-entries.mjs'], root],
  ['手机入口对账负向', [node, 'scripts/check-phone-entries.mjs', '--self-test'], root],
  // 会话日志扫描器的自测（2026-12-26 审计固化：多帧 zstd 解码 / 现行预设 / 记忆块判读，排障量具先自证）
  ['会话日志扫描自测', [node, 'scripts/session-log-scan.mjs', '--self-test'], root],
  // ZCode 记忆索引量具自测 + 本机 MEMORY.md 现况（2026-12-26：索引硬上限 25,000 字符，超限后排在前面的会话
  // 看不到后面的记忆）。自测红了才红；现况超限只在 ✓ 行尾提示——那是开发机自己的状态，不卡发版门。
  ['记忆索引量具自测', [node, 'scripts/memory-index-check.mjs', '--self-test'], root, { note: true }],
  // 自建插件版本纪律（2026-12-26 用户指出：插件 package.json 定版后从不随变更升版）。批做到
  // 一半（改动未提交）不会误红；发版时 HEAD 里有「代码提交晚于最后一次升版」的插件就会拦下。
  ['插件版本守门', [node, 'scripts/check-plugin-versions.mjs', '--strict'], root, { note: true }],
  ['插件版本守门自测', [node, 'scripts/check-plugin-versions.mjs', '--self-test'], root],
  // 插件图标守门（2026-12-31 用户令「给自建的每个插件增加图标，不要现在这种全一个样」）：
  // 每件入库插件必须声明 package.json icon 且文件在盘（宿主 package-meta 官方通道的硬规则）。
  ['插件图标守门', [node, 'scripts/check-plugin-icons.mjs', '--strict'], root, { note: true }],
  ['插件图标守门自测', [node, 'scripts/check-plugin-icons.mjs', '--self-test'], root],
  // V4 测试移植台账（2026-12-27 用户令「V4 的工具测试要一起移植过来」）：移植范围内的 V4 测试按
  // 函数名对账，「缺且无处置」超过 budget 即红（budget 只能往下调；文件工具切换批七件工具只跟来
  // 7% 的 V4 测试、没人发现，就是没有这道对账）。
  ['V4 测试台账', [node, 'scripts/v4-test-ledger.mjs', '--strict'], root, { note: true }],
  ['V4 测试台账自测', [node, 'scripts/v4-test-ledger.mjs', '--self-test'], root],
  // 反馈池回写工具的自测（2026-12-27 白天批固化）：状态迁移白名单、占位缺值拒写、原子写——
  // 夜间消化与白天批都走它回写 home/storages/gaea-selfevo/model，别再手改 JSON。
  ['反馈池回写自测', [node, 'scripts/gaea-selfevo-resolve.mjs', '--self-test'], root],
  // 发版升版脚本的自测（2027-01-02 发版流程成文时入库：根包 / 锁文件两处 / 绘梦 kicker / ACP clientInfo /
  // 两个插件 patch——V5.0.20～22 三版漏升过锁文件、README 漏更三版；自测在临时目录里跑正反例，不碰仓库）。
  ['升版脚本自测', [node, 'scripts/release/bump-version.mjs', '--self-test'], root],
  ['check-patch-yaml', [node, 'scripts/check-patch-yaml.mjs'], root],
  // 守门块的负向自测（2026-12-26 审计接链：写完后从没被调用，用例 F 烂了四天没人知道）
  ['patch 守门负向', [node, 'scripts/check-patch-yaml-selfhost-neg.mjs'], root],
  // 方案 · GIS 变体守门块的负向自测（2026-12-30 GIS 开关批：漂移再生纪律有牙）
  ['GIS 守门负向', [node, 'scripts/check-patch-yaml-gis-neg.mjs'], root],
  // 方案 · GIS 变体块 ↔ preset-proposal 幂等再生对账（改过方案预设没再生时这里红）
  ['GIS 块再生对账', [node, 'scripts/build-patch-gis.mjs', '--check'], root],
  // 席位预设的模型表 ↔ 引擎实际提供的模型（2026-12-18：Grok 席因声明 grok-4.7 而 CLI 只给
  // grok-4.6/4.5 连续缺席）。只发 session/new，不花令牌；引擎未装/未登录如实 SKIP。
  ['acp-seat-models', [node, 'scripts/check-acp-seat-models.mjs'], root],
  ['红队隔离 --check', [node, 'scripts/setup-gaea-redteam.mjs', '--check'], root],
  ['host-smoke', [node, 'scripts/host-smoke/all.mjs'], root],
  ['panel-smoke', [node, 'scripts/panel-smoke/all.mjs'], root],
)

const env = { ...process.env }
// 内嵌 create_docx.py 的实弹回归（sidecar/internal/longdocs/bundled_docx_live_test.go）：
// 开发机上 python + python-docx 是 docx 导出链的硬前提，缺席要红、不许 Skip 蒙混
// （2026-12-24 丰宁反馈：含表导出整链崩了，verify-all 却步步全绿——此前没有测试
// 用真 python-docx 跑过内嵌脚本）。
env.GAEA_LIVE_PYTHON_REQUIRED = '1'
if (!env.GAEA_SMOKE_NODE_MODULES) {
  const fallback = join(homedir(), '.zcode', 'smoke-deps', 'package.json').replace(/\\/g, '/')
  if (existsSync(fallback)) env.GAEA_SMOKE_NODE_MODULES = fallback
}
if (!env.GAEA_SMOKE_NODE_MODULES) {
  console.error('缺面板冒烟依赖：GAEA_SMOKE_NODE_MODULES 未设，~\\.zcode\\smoke-deps\\package.json 也不在。')
  console.error('重装：在 ~\\.zcode\\smoke-deps 下 npm i react@18 react-dom@18 jsdom@24（AGENTS.md「构建与验证」）')
  process.exit(1)
}

// 旁车 exe 被会话/面板守护占用时 go build 会被文件锁挡住：这时才按 AGENTS.md 的纪律把旧
// exe 改名成 .exe~（Windows 允许改名运行中的映像，不停别人的进程）再重建一次；没被占用的
// exe 不动，免得构建期间出现「守护要拉起却找不到 exe」的空窗。构建后能删的备份清掉，
// 仍在运行的那份留给占用它的进程退出后再删。
const exePath = (name) => join(root, 'runtime', 'bin', name)
const LOCKED = /Access is denied|being used by another process|The process cannot access the file/i
const EXE_BACKUP_SUFFIXES = ['~', '~1', '~2', '~3', '~4']
function rotateBusyExes() {
  for (const name of EXES) {
    const exe = exePath(name)
    if (!existsSync(exe)) continue
    // 旧备份（.exe~）被「运行中旁车的旧映像」握着是常态：rm 删不掉、rename 也落不进已存在
    // 路径——12-29 钉过、12-31 与 2027-01-01 又两度复发，全靠现场反推。改用第一个空位的
    // 代数备份名（~ → ~1 → …），旋转从此不被旧备份堵死；旧备份仍由 dropRotatedExes 与
    // 下次重启尽力清。
    let rotated = false
    let lastError = ''
    for (const suffix of EXE_BACKUP_SUFFIXES) {
      try {
        renameSync(exe, exe + suffix)
        rotated = true
        break
      } catch (error) {
        lastError = (error && error.code) || String(error)
      }
    }
    if (!rotated) {
      console.warn(`… rotateBusyExes：${name} 五个代名都转不动（${lastError}），重建将撞文件锁`)
    }
  }
}
function dropRotatedExes() {
  for (const name of EXES) {
    for (const suffix of EXE_BACKUP_SUFFIXES) {
      try {
        rmSync(exePath(name) + suffix, { force: true })
      } catch {
        // 仍被运行中的进程占用
      }
    }
  }
}

let failed = null
let buildRetried = false
const t0 = Date.now()
for (let i = 0; i < steps.length; i++) {
  const [label, cmd, cwd, opts] = steps[i]
  const started = Date.now()
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd,
    env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (label === SIDECAR_BUILD) dropRotatedExes()
  const secs = ((Date.now() - started) / 1000).toFixed(1)
  if (r.status !== 0 && label === SIDECAR_BUILD && !buildRetried && LOCKED.test(`${r.stdout || ''}${r.stderr || ''}`)) {
    console.log(`… ${label} 撞上占用中的旁车 exe，改名 .exe~ 后重建`)
    buildRetried = true
    rotateBusyExes()
    i -= 1
    continue
  }
  if (r.status !== 0) {
    failed = label
    console.error(`✗ ${label}（${secs}s，exit ${r.status}）`)
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim().split('\n')
    console.error(out.slice(-40).join('\n'))
    break
  }
  // 第四个元素带 note 的步骤：把 stdout 最后一行带出来（只提示不判定结论的现况类步骤）
  const note = opts?.note ? `${r.stdout || ''}`.trimEnd().split('\n').at(-1).trim() : ''
  console.log(`✓ ${label}（${secs}s）${note ? `  ${note}` : ''}`)
}

const total = ((Date.now() - t0) / 1000).toFixed(0)
if (failed) {
  console.error(`verify-all FAILED at「${failed}」（${total}s）`)
  process.exit(1)
}
console.log(`verify-all OK（${steps.length} 步，${total}s）`)
