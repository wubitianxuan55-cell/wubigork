// gaea-speech 宿主半边 — 本地语音桥：把本机 Breeze-TTS-2 接到上游语音服务注册表。
//
// 本插件只做桥（用户 2026-12-20 令「使用 dsh 自带插件，我们做桥」）：朗读的喇叭按钮、切段、播放
// 全是上游朗读 bundle 的。桥只登记一个合成 Provider——上游注册表 text-to-speech 出厂只带 DeepSeek
// 云端一件，本插件登记 breeze-local（lib/bridge.js），主补丁把 text-to-speech 行的 defaultProvider
// 指过来、云端行禁用——回复朗读全程本机。没有界面、不注册工具与 HTTP 路由，scripts/check-patch-yaml.mjs 钉着这两条。
// 语音输入（听写）：上游语音输入 bundle 自带本地 SenseVoice Provider（sensevoice-local），
// 模型走它自己的「下载并准备」，不经本插件。
//
// 注册表是上游可选件：用户关掉朗读 bundle 后 textToSpeech 服务不在，本插件用懒 inject
// 静候（inject 收空、不报缺依赖）；服务回来即重新挂上。
import { createBreezeBridge } from './bridge.js'

export const name = 'gaea-speech'
export const inject = []

export function apply(ctx, config = {}) {
  ctx.inject(['textToSpeech'], (scope) => {
    scope.effect(() => {
      const bridge = createBreezeBridge(config)
      bridge.attach(scope.textToSpeech)
      void bridge.start()
      return () => bridge.stop()
    }, 'gaea-speech: 本地 Breeze 合成 Provider')
  })
}
