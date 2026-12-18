// grok-auth-helper.mjs <xai-oauth.json> — Grok CLI 外接鉴权助手（GROK_AUTH_PROVIDER_COMMAND）。
// 把 dsh-xai-oauth 插件保管的订阅访问令牌（$DSH_HOME/xai-oauth.json 的 credential.access）
// 原样打到 stdout；读不到令牌退出码 3（CLI 据此报未鉴权）。不打印任何日志。
//
// Grok 席的两条通道共用这一份逻辑（seats.js grokAuthHelperCommand 拼命令串）：
//   · 无头单轮（runner.js grokCommand）——每次运行把它拼进子进程 env；
//   · 原生 ACP 子会话（vendored dsh-acp-agent 直接拉 `grok agent serve`，继承宿主 env）——
//     seats.js armGrokAcpAuth 在进席前把它挂进宿主进程 env。
// 非 Windows 平台由 node 跑本文件；Windows 上 CLI 经 cmd 执行命令串、带不得引号，
// grokAuthHelperCommand 改走 PowerShell -EncodedCommand（同一段逻辑内嵌为脚本），
// 本文件仍是那段逻辑的可读版与回归对照（host-smoke 直接跑它核对输出）。
//
// 背景（2026-12-18 真机）：~/.grok/auth.json 是 external 模式，裸起的 grok 没有鉴权上下文
// （自报 Not signed in），既不刷新 ~/.grok/models_cache.json 的目录缓存，开口也是 401。
import { readFileSync } from 'node:fs'

try {
  const token = JSON.parse(readFileSync(process.argv[2], 'utf8'))?.credential?.access || ''
  if (!token) process.exit(3)
  process.stdout.write(token)
} catch {
  process.exit(3)
}
