// toolbox.mjs — 工具箱面板冒烟：工具目录（探活计数/失败如实）、技能清单（启停
// 写链与回执、展开正文路径围栏）、MCP 管理（agent-memory 锁定徽标、停用→启用
// 往返写链、「新会话生效」播报）。
const ROUTE = '/api/gaea-toolbox'

const MCP_ROWS = {
  'preset-cost': [
    { rowId: 'mcp-cost', serverName: 'gaea-cost', command: 'C:/bin/gaea-cost-sidecar.exe', env: { GAEA_COST_DB: 'C:/db/cost.db' }, toolCallTimeoutMs: 600000, failOnStartupError: true, disabled: false },
    { rowId: 'agent-memory', serverName: 'agent-memory', command: 'C:/bin/memory-mcp.exe', env: {}, toolCallTimeoutMs: 600000, failOnStartupError: false, disabled: false },
  ],
  'preset-proposal': [
    { rowId: 'mcp-proposal', serverName: 'gaea-proposal', command: 'C:/bin/gaea-proposal-sidecar.exe', env: {}, toolCallTimeoutMs: 600000, failOnStartupError: true, disabled: false },
  ],
}
const SKILLS = {
  'preset-cost': [
    { preset: 'preset-cost', name: 'cost-estimate', dirName: 'cost-estimate', dir: 'C:/skills/cost-estimate', skillFile: 'C:/skills/cost-estimate/SKILL.md', description: '测算口径', builtin: false, enabled: true },
    { preset: 'preset-cost', name: 'cad-takeoff', dirName: 'cad-takeoff', dir: 'C:/skills/cad-takeoff', skillFile: 'C:/skills/cad-takeoff/SKILL.md', description: 'CAD 算量纪律', builtin: false, enabled: true },
  ],
  'preset-proposal': [
    { preset: 'preset-proposal', name: 'proposal-longform', dirName: 'proposal-longform', dir: 'C:/skills/proposal-longform', skillFile: 'C:/skills/proposal-longform/SKILL.md', description: '长文编制工作流', builtin: false, enabled: true },
  ],
}

const inventory = () => ({
  presets: Object.keys(MCP_ROWS).map((id) => ({
    id,
    mcpRows: MCP_ROWS[id].map((r) => ({ ...r, toggleable: r.rowId !== 'agent-memory' })),
    skills: SKILLS[id].map((s) => ({ ...s })),
  })),
})

const PROBE = {
  'preset-cost/mcp-cost': { ok: true, count: 2, ms: 80, tools: [
    { name: 'cost_project', description: '只读读口', readOnly: true },
    { name: 'cost_project_apply', description: '写入口', readOnly: false },
  ] },
  'preset-cost/agent-memory': { ok: true, count: 4, ms: 60, tools: [{ name: 'memory_remember', description: '', readOnly: false }] },
  'preset-proposal/mcp-proposal': { ok: false, error: '探活超时（9000ms）', ms: 9000 },
}

export default {
  id: 'gaea-toolbox',
  respond(route, body, state) {
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    if (ep === 'inventory') return { value: inventory() }
    if (ep === 'probe') {
      return { value: { results: Object.entries(PROBE).map(([k, v]) => { const [presetId, rowId] = k.split('/'); return { presetId, rowId, serverName: rowId === 'mcp-cost' ? 'gaea-cost' : rowId === 'mcp-proposal' ? 'gaea-proposal' : 'agent-memory', ...v } }) } }
    }
    if (ep === 'toggleMcp') {
      state.toggleMcpPayloads = [...(state.toggleMcpPayloads || []), body.payload]
      const row = MCP_ROWS[body.payload.preset].find((r) => r.rowId === body.payload.rowId)
      if (row) row.disabled = !body.payload.enable
      return { value: { changed: true, disabled: !body.payload.enable } }
    }
    if (ep === 'toggleSkill') {
      state.toggleSkillPayloads = [...(state.toggleSkillPayloads || []), body.payload]
      // 真实宿主行为：停用=路径移出 customSkillDirs → inventory 不再含该技能
      const list = SKILLS[body.payload.preset] || []
      const idx = list.findIndex((s2) => s2.dir === body.payload.dir)
      if (idx >= 0) list.splice(idx, 1)
      return { value: { changed: true, enabled: !!body.payload.enable } }
    }
    if (ep === 'readSkill') {
      if (body.payload.skillFile.includes('cad-takeoff')) {
        return { ok: false, error: { code: 'internal', message: '路径不在已登记技能目录内（拒绝读取）' } }
      }
      return { value: { text: '---\nname: cost-estimate\ndescription: 测算口径\n---\n正文…', truncated: false } }
    }
    return
  },
  async steps(ctx) {
    const { t, click, qa, byText, text, calls, state, sleep, act } = ctx
    const lastCall = (ep) => { const c = [...calls].reverse().find((x) => x.body && x.body.endpoint === ep); return c && c.body }
    const nav = (label) => qa('button.gtb-nav-item').find((b) => ((b.textContent || '').trim()).startsWith(label))

    // 工具 tab（缺省）
    t('工具目录：探活计数在（2 个工具）', text().includes('2 个工具'), text().slice(0, 300))
    t('工具目录：探活失败如实显示', text().includes('探活失败') || text().includes('探活超时'), text().slice(0, 300))
    t('工具目录：只读徽标在', qa('.gtb-badge').some((b) => (b.textContent || '') === '只读'))
    const toolNames = qa('.gtb-tools code').map((c) => c.textContent)
    t('工具目录：cost_project 与 cost_project_apply 都在', toolNames.includes('cost_project') && toolNames.includes('cost_project_apply'), toolNames.join(','))

    // MCP tab：agent-memory 锁定 + proposal 探活失败展示 + 停用→启用往返
    await click(nav('MCP'))
    await act(async () => { await sleep(60) })
    await act(async () => { await sleep(60) })
    t('MCP：agent-memory 有锁定徽标（守卫钉定）', text().includes('锁定（守卫钉定）'))
    t('MCP：mcp-proposal 探活失败如实给原因', text().includes('探活超时（9000ms）'), text().slice(0, 300))
    const disableBtns = () => qa('button').filter((b) => (b.textContent || '').trim() === '停用')
    t('MCP：有可停用按钮（两行）', disableBtns().length === 2, String(disableBtns().length))
    state.failToggle = false
    await click(disableBtns()[0])
    t('MCP 停用：toggleMcp 提交 enable:false', lastCall('toggleMcp') && lastCall('toggleMcp').payload.enable === false, JSON.stringify(lastCall('toggleMcp')))
    await act(async () => { await sleep(80) })
    t('MCP 停用：回执播报「新会话生效」', text().includes('新会话生效'), text().slice(0, 300))
    const enableBtns = () => qa('button').filter((b) => (b.textContent || '').trim() === '启用')
    t('MCP 停用后：出现「启用」按钮', enableBtns().length >= 1, String(enableBtns().length))
    if (enableBtns().length) await click(enableBtns()[0])
    t('MCP 启用：toggleMcp 提交 enable:true', lastCall('toggleMcp') && lastCall('toggleMcp').payload.enable === true, JSON.stringify(lastCall('toggleMcp')))
    // 技能 tab：清单 + 展开正文（含围栏拒绝） + 停用写链
    await click(nav('技能'))
    await act(async () => { await sleep(60) })
    t('技能：三个技能在（造价 2 + 方案 1）', text().includes('cost-estimate') && text().includes('cad-takeoff') && text().includes('proposal-longform'), text().slice(0, 300))
    t('技能：描述在', text().includes('测算口径'))
    const readBtns = () => qa('button').filter((b) => (b.textContent || '').trim() === '展开正文')
    await click(readBtns()[0])
    t('技能展开：正文渲染', qa('.gtb-pre').length === 1 && qa('.gtb-pre')[0].textContent.includes('cost-estimate'))
    const readBtn2 = () => qa('button').filter((b) => (b.textContent || '').trim() === '展开正文')[0]
    await click(readBtn2())
    await act(async () => { await sleep(30) })
    const preText = qa('.gtb-pre').map((p2) => p2.textContent).join('|')
    t('技能展开：围栏拒绝如实显示', preText.includes('读取失败') && preText.includes('路径不在'), preText.slice(0, 200))
    const stopBtns = () => qa('button').filter((b) => (b.textContent || '').trim() === '停用')
    await click(stopBtns()[0])
    t('技能停用：toggleSkill 提交 enable:false + dir', lastCall('toggleSkill') && lastCall('toggleSkill').payload.enable === false && !!lastCall('toggleSkill').payload.dir, JSON.stringify(lastCall('toggleSkill')))
    await act(async () => { await sleep(80) })
    t('技能停用：回执播报在', text().includes('新会话生效'))
    t('技能停用后：清单里该技能消失', qa('.gtb-card').length === 2 && !text().includes('测算口径'), 'cards=' + qa('.gtb-card').length)
  },
}
