// preset-bind.js — Gaea 按预设绑模型（v0.3：宿主级 + 切预设事件触发，2026-12-12；
// 2026-12-13 并插件：原 preset-model 插件并入 gaea-modelcenter，bindings 配置随
// gaea-modelcenter 的 bundle patch 行走）。
//
// 触发点两处，动作只有 agent.model.select()（0.3.0 唯一合规路径，步准备后改模型会被
// agent-loop 拒绝："agent/request proposed ... after step preparation fixed ...; use
// agent.model.select() before step preparation"，packages/core/agent-loop/src/agent.ts:618）：
//
// ① 'agent-preset/selected'（宿主事件，registry 在日志落记录时发，
//    packages/preset/agent-preset-registry/src/index.ts:78）——覆盖 composer 切预设路径：
//    新会话点击「新建会话」即创建 agent（agent/created 只发一次，此刻预设是默认），
//    之后 composer 切预设走 select()→recompose，不再发 agent/created（v0.1 翻车根因，
//    会话日志实证 session-db7a7563：seq3 才有 agent-preset/selected，首请求仍走默认）。
//    事件参数自带 presetId，无投影缓存竞态。resolve live agent 照社区
//    dsh-workspace-settings 1.1.0 的 reapplyPresetOnSelection（快照
//    C:\AI\Gaea\plugins\dsh-workspace-settings：ctx.get('agents').get(sessionId)）。
//
// ② 'agent/created'（serial，source=startup|resume）——恢复/开机路径：M0 已实锤
//    （gaea-test 会话跨三次重启绑定保留）。投影缓存可能滞后于日志（横幅已新读数旧），
//    保留 100ms×20 轮询。
//
// 让路规则：只在空白会话（无 turn）生效——DSH select() 对已开始会话抛 agent-preset/locked，
// 天然保住用户手选与历史会话。子代理不绑（差异化委派由子代理 agentOptions 决定）。
//
// 用法（gaea-modelcenter 的 bundle patch 行 config，bindings 按预设 id 配）：
//   - id: gaea-modelcenter
//     name: gaea-modelcenter
//     config:
//       bindings:
//         gaea-test: { provider, model, reasoningEffort? }
//
// 目录闸（2026-12-14）：绑定钉的 (provider, model) 不在对话路由目录里时跳过绑定并告警
// （同一 预设+模型 只告一次）——DeepSeek 账号目录把 deepseek-chat 换成 deepseek-v4-pro 后，
// 钉旧 id 的新会话 select() 不报错、界面却落到「请选择模型」发不出消息；core 路由本身
// 接受未列目录的模型 id，所以宿主不会替我们拦。跳过=会话留在全局默认模型上，照常可用。

export function bindPresets(ctx, config) {
  const bindings = (config && config.bindings) || {}
  const log = (...a) => console.log('[preset-model]', ...a)
  const warned = new Set()

  // 'ok' | 'missing' | 'unknown'（拿不到 llm 服务或目录读取失败时判不了，照旧交给 select()）。
  const catalogState = async (wanted) => {
    const llm = ctx.get('llm')
    if (!llm || typeof llm.isModelInCatalog !== 'function') return 'unknown'
    try {
      return (await llm.isModelInCatalog(wanted.provider, wanted.model)) ? 'ok' : 'missing'
    } catch {
      return 'unknown'
    }
  }

  const isBlankSession = (session) => {
    try {
      const boundary = ctx.get('agents')?.turnBoundaryOf?.(session)
      if (boundary) return boundary.openTurnStartSeq === null && boundary.lastTurn === 0
    } catch { /* 拿不到边界时靠 select() 自身的 locked 守卫 */ }
    return true
  }

  const bind = async (agent, presetId) => {
    const binding = bindings[presetId]
    if (!binding || !binding.model) return
    const wanted = {
      provider: binding.provider,
      model: binding.model,
      ...(binding.reasoningEffort ? { reasoningEffort: binding.reasoningEffort } : {}),
    }
    try {
      const state = await catalogState(wanted)
      if (state === 'missing') {
        const key = `${presetId}->${wanted.provider}/${wanted.model}`
        if (!warned.has(key)) {
          warned.add(key)
          console.warn(`[preset-model] 绑定无效已跳过：${key} 不在模型目录中（新会话先用全局默认模型；到模型中心「板块绑定」改指在位模型）`)
        }
        return
      }
      await agent.model.select(wanted)
      log(`${presetId} -> ${wanted.provider}/${wanted.model}` +
        (wanted.reasoningEffort ? `/${wanted.reasoningEffort}` : '') + ` (session ${agent.id})`)
    } catch (e) {
      const msg = (e && e.message) || String(e)
      // 会话已开始（locked）= 用户已在用，不踩；其余失败记日志。
      if (!/locked/i.test(msg)) log(`${presetId}: bind failed: ${msg}`)
    }
  }

  // ① composer 切预设（含空白会话被复用后换预设）。
  // 注意：本监听器在 session append 的发布边界内被同步调用（registry 在
  // append('agent-preset/selected') 的观察器回调里 emit），此时 select() 落
  // model/selection 会撞重入守卫（"session append cannot reenter while another
  // append is being published"，packages/core/session-store/src/index.ts:469）——
  // 必须让一拍，边界闭合后再动日志。
  ctx.on('agent-preset/selected', (sessionId, presetId) => {
    if (!bindings[presetId]) return
    setImmediate(() => {
      void (async () => {
        try {
          const agent = ctx.get('agents')?.get?.(sessionId)
          if (!agent) return // 刚创建还没发布的会话走 ②
          if (agent.options && typeof agent.options.subagentDepth === 'number' && agent.options.subagentDepth > 0) return
          const session = ctx.get('sessions')?.get?.(sessionId)
          if (session && !isBlankSession(session)) return
          await bind(agent, presetId)
        } catch (e) {
          log(`agent-preset/selected handler failed: ${(e && e.message) || e}`)
        }
      })()
    })
  })

  // ② 开机/恢复（恢复的会话不重放切预设事件路径时由此兜底）
  ctx.on('agent/created', async (payload) => {
    const agent = payload && payload.agent
    const source = payload && payload.source
    if (!agent) return
    if (source !== 'startup' && source !== 'resume') return
    if (agent.options && typeof agent.options.subagentDepth === 'number' && agent.options.subagentDepth > 0) return
    const presets = ctx.get('agentPresets')
    if (!presets || typeof presets.presetForSession !== 'function') return
    const read = () => {
      try {
        return presets.presetForSession(agent.session)
      } catch {
        return null
      }
    }
    let presetId = read()
    // 投影缓存滞后于日志：轮询等它追上（restore 首读即中，不磨）。
    if (!presetId || !bindings[presetId]) {
      for (let i = 0; i < 20 && !presetId; i++) {
        await new Promise((r) => setTimeout(r, 100))
        presetId = read()
        if (presetId) break
      }
    }
    if (!presetId) return
    await bind(agent, presetId)
  })
}
