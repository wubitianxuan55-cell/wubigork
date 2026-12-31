// toolbox.mjs — 工具箱面板冒烟：唯一工具/技能聚合、覆盖板块、搜索与板块筛选、
// MCP 探活/明细/停用→启用往返、技能正文与停用写链。
const ROUTE = '/api/gaea-toolbox'

const MCP_ROWS = {
  'preset-cost': [
    { rowId: 'mcp-cost', serverName: 'gaea-cost', command: 'C:/bin/gaea-cost-sidecar.exe', env: { GAEA_COST_DB: 'C:/db/cost.db' }, toolCallTimeoutMs: 600000, failOnStartupError: true, disabled: false },
    { rowId: 'mcp-wenxue', serverName: 'gaea-wenxue', command: 'C:/bin/gaea-wenxue-sidecar.exe', env: {}, toolCallTimeoutMs: 600000, failOnStartupError: false, disabled: false },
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

const SHARED_TOOL = { name: 'shared_tool', description: '三个板块共用的原生工具', readOnly: true }
const COST_TOOL = { name: 'read', description: 'Read a UTF-8 text file and return line-numbered content.', readOnly: false }
const COST_MCP = [
  { name: 'cost_project', full: 'mcp__gaea-cost__cost_project', description: '只读读口', readOnly: true },
  { name: 'cost_project_apply', full: 'mcp__gaea-cost__cost_project_apply', description: '写入口', readOnly: false },
  // 自建旁车里 V4 移植的英文说明件——展示层要转中文（后端英文不动）
  { name: 'read_file', full: 'mcp__gaea-cost__read_file', description: 'Read a text file with optional line offset/limit. By default each line is prefixed with its absolute 1-based line number.', readOnly: true },
]
const SCULTA_MCP = [
  // 外部件：按服务器整表在展示层转中文（原文仍是英文，模型侧不变）
  { name: 'eval', full: 'mcp__sculta__eval', description: 'Evaluate a script in the sandbox.', readOnly: false },
]
const WENXUE_MCP = [
  { name: 'wenxue_count', full: 'mcp__gaea-wenxue__wenxue_count', description: '字数统计', readOnly: true },
  { name: 'wenxue_read', full: 'mcp__gaea-wenxue__wenxue_read', description: '读章节', readOnly: true },
  { name: 'wenxue_write', full: 'mcp__gaea-wenxue__wenxue_write', description: '写章节', readOnly: false },
  { name: 'wenxue_book', full: 'mcp__gaea-wenxue__wenxue_book', description: '整本导出', readOnly: false },
]

// 运行树故意给裸 id；补丁清单给 preset- 节点 id。界面必须把两边合成同一板块。
const facePresets = () => [
  {
    id: 'cost',
    name: '造价',
    order: 3,
    native: [SHARED_TOOL, COST_TOOL],
    mcp: { 'gaea-cost': COST_MCP, 'gaea-wenxue': WENXUE_MCP },
    skills: [
      ...SKILLS['preset-cost'].map((skill) => ({ name: skill.name, description: skill.description, source: 'custom', modelInvocable: true })),
      { name: 'office', description: 'Create, read, edit, and validate Word, PowerPoint, and Excel files.', source: 'bundled', modelInvocable: true },
    ],
  },
  {
    id: 'proposal',
    name: '方案',
    order: 4,
    native: [SHARED_TOOL],
    mcp: {},
    skills: [
      ...SKILLS['preset-proposal'].map((skill) => ({ name: skill.name, description: skill.description, source: 'custom', modelInvocable: true })),
      { name: 'office', description: 'Create, read, edit, and validate Word, PowerPoint, and Excel files.', source: 'bundled', modelInvocable: true },
    ],
  },
  {
    id: 'pantheon-gaea',
    name: 'Gaea · 众神殿',
    order: 50,
    native: [SHARED_TOOL],
    mcp: { sculta: SCULTA_MCP },
    skills: [],
  },
]

const inventory = () => ({
  presets: Object.keys(MCP_ROWS).map((id) => ({
    id,
    mcpRows: MCP_ROWS[id].map((row) => ({ ...row, env: { ...row.env } })),
    skills: SKILLS[id].map((skill) => ({ ...skill })),
  })),
  face: { presets: facePresets(), at: Date.now() },
  faceError: null,
})

const PROBE = {
  'preset-cost/mcp-cost': { ok: true, count: 3, ms: 80, tools: COST_MCP.map((tool) => ({ name: tool.name, description: tool.description, readOnly: tool.readOnly })) },
  'preset-cost/mcp-wenxue': { ok: true, count: 4, ms: 60, tools: WENXUE_MCP.map((tool) => ({ name: tool.name, description: tool.description, readOnly: tool.readOnly })) },
  'preset-proposal/mcp-proposal': { ok: false, error: '探活超时（9000ms）', ms: 9000 },
}

export default {
  id: 'gaea-toolbox',
  respond(route, body, state) {
    if (route !== ROUTE) return
    const endpoint = body && body.endpoint
    if (endpoint === 'inventory') return { value: inventory() }
    if (endpoint === 'probe') {
      const delay = state.delayInitialProbe ? 420 : 0
      state.delayInitialProbe = false
      return {
        delay,
        value: {
          results: Object.entries(PROBE).map(([key, result]) => {
            const [presetId, rowId] = key.split('/')
            const serverName = (MCP_ROWS[presetId] || []).find((row) => row.rowId === rowId)?.serverName || rowId
            return { presetId, rowId, serverName, ...result }
          }),
        },
      }
    }
    if (endpoint === 'toggleMcp') {
      state.toggleMcpPayloads = [...(state.toggleMcpPayloads || []), body.payload]
      const row = MCP_ROWS[body.payload.preset].find((entry) => entry.rowId === body.payload.rowId)
      if (row) row.disabled = !body.payload.enable
      return { value: { changed: true, disabled: !body.payload.enable } }
    }
    if (endpoint === 'toggleSkill') {
      state.toggleSkillPayloads = [...(state.toggleSkillPayloads || []), body.payload]
      const list = SKILLS[body.payload.preset] || []
      const index = list.findIndex((skill) => skill.dir === body.payload.dir)
      if (index >= 0) list.splice(index, 1)
      return { value: { changed: true, enabled: !!body.payload.enable } }
    }
    if (endpoint === 'readSkill') {
      if (body.payload.skillFile.includes('cad-takeoff')) {
        return { ok: false, error: { code: 'internal', message: '路径不在已登记技能目录内（拒绝读取）' } }
      }
      return { value: { text: '---\nname: cost-estimate\ndescription: 测算口径\n---\n正文…', truncated: false } }
    }
  },
  async steps(ctx) {
    const { t, click, setValue, qa, text, calls, state, sleep, act } = ctx
    const lastCall = (endpoint) => {
      const call = [...calls].reverse().find((entry) => entry.body && entry.body.endpoint === endpoint)
      return call && call.body
    }
    const nav = (label) => qa('button.gtb-nav-item').find((button) => (button.textContent || '').trim().startsWith(label))
    const filterButton = (label) => qa('.gtb-status-filter button').find((button) => (button.textContent || '').trim().startsWith(label))
    const toolCodes = () => qa('.gtb-tool-entity code').map((code) => (code.textContent || '').trim())
    const skillEntity = (name) => qa('.gtb-skill-entity').find((article) => [...article.querySelectorAll('strong')].some((node) => (node.textContent || '').trim() === name))
    const buttonIn = (root, label) => [...root.querySelectorAll('button')].find((button) => (button.textContent || '').trim().startsWith(label))

    // 工具目录：原生与 MCP 都按唯一能力聚合，同名工具只出现一次并标覆盖板块。
    t('工具目录：独立工具计数为 2 原生 + 7 MCP', text().includes('原生 2 · MCP 8') && text().includes('129') === false, text().slice(0, 420))
    t('工具目录：四项概览在', qa('.gtb-metric').length === 4 && text().includes('独立工具') && text().includes('在线连接') && text().includes('独立技能'))
    const allCodes = toolCodes()
    t('工具目录：10 项唯一工具全部展示', allCodes.length === 10, allCodes.join(','))
    t('工具目录：共用工具只出现一次', allCodes.filter((name) => name === 'shared_tool').length === 1, allCodes.join(','))
    t('工具目录：MCP 使用唯一完整函数名', allCodes.includes('mcp__gaea-cost__cost_project') && allCodes.includes('mcp__gaea-wenxue__wenxue_book') && !allCodes.includes('cost_project'), allCodes.join(','))
    t('工具目录：只读徽标保留', qa('.gtb-tool-entity .gtb-badge').some((badge) => (badge.textContent || '').trim() === '只读'))
    const readRow = qa('.gtb-tool-entity').find((row) => [...row.querySelectorAll('code')].some((code) => (code.textContent || '').trim() === 'read'))
    t('工具目录：原生英文说明只在展示层显示为中文', readRow && readRow.textContent.includes('读取 UTF-8 文本文件') && !readRow.textContent.includes('Read a UTF-8') && COST_TOOL.description === 'Read a UTF-8 text file and return line-numbered content.', readRow && readRow.textContent)
    const mcpReadFileRow = qa('.gtb-tool-entity').find((row) => [...row.querySelectorAll('code')].some((code) => (code.textContent || '').trim() === 'mcp__gaea-cost__read_file'))
    t('工具目录：自建旁车英文说明只在展示层显示为中文', mcpReadFileRow && mcpReadFileRow.textContent.includes('读文本文件，可选行偏移') && !mcpReadFileRow.textContent.includes('Read a text file'), mcpReadFileRow && mcpReadFileRow.textContent)
    const scultaRow = qa('.gtb-tool-entity').find((row) => [...row.querySelectorAll('code')].some((code) => (code.textContent || '').trim() === 'mcp__sculta__eval'))
    t('工具目录：外部件按服务器整表显示中文', scultaRow && scultaRow.textContent.includes('运行 Sculta-Pipe 参数化建模脚本') && !scultaRow.textContent.includes('Evaluate a script'), scultaRow && scultaRow.textContent)
    const sharedRow = qa('.gtb-tool-entity').find((row) => [...row.querySelectorAll('code')].some((code) => (code.textContent || '').trim() === 'shared_tool'))
    t('工具目录：共用工具标出全部覆盖板块', sharedRow && sharedRow.textContent.includes('造价') && sharedRow.textContent.includes('方案') && sharedRow.textContent.includes('Gaea · 众神殿'), sharedRow && sharedRow.textContent)
    t('工具目录：裸运行 id 与 preset- 合成同一板块，不再按预设翻倍', qa('.gtb-index').length === 2 && qa('.gtb-group').length === 0)

    await click(filterButton('原生'))
    t('工具目录：原生筛选只留 2 项', toolCodes().length === 2 && toolCodes().includes('shared_tool') && !toolCodes().some((name) => name.startsWith('mcp__')), toolCodes().join(','))
    await click(filterButton('MCP'))
    t('工具目录：MCP 筛选只留 8 项', toolCodes().length === 8 && toolCodes().every((name) => name.startsWith('mcp__')), toolCodes().join(','))
    await click(filterButton('全部'))

    const searchInput = qa('.gtb-filter input')[0]
    await setValue(searchInput, '读取 UTF-8')
    await act(async () => { await sleep(30) })
    t('工具目录：中文译文可被搜索命中', toolCodes().length === 1 && toolCodes()[0] === 'read', toolCodes().join(','))
    await setValue(searchInput, '按结构整节返回')
    await act(async () => { await sleep(30) })
    t('工具目录：自建旁车中文译文也可被搜索命中', toolCodes().length === 1 && toolCodes()[0] === 'mcp__gaea-cost__read_file', toolCodes().join(','))
    await setValue(searchInput, '完全不存在的工具')
    await act(async () => { await sleep(30) })
    t('工具目录：无结果时给空态与清除入口', qa('.gtb-empty').length === 1 && text().includes('没有找到匹配的内容'))
    await click(qa('.gtb-empty button').find((button) => (button.textContent || '').trim() === '清除筛选'))
    await act(async () => { await sleep(30) })
    t('工具目录：清除筛选恢复 10 项', toolCodes().length === 10)

    const boardButton = (label) => qa('.gtb-board-flat button').find((button) => (button.textContent || '').trim() === label)
    await click(boardButton('方案'))
    t('工具目录：板块筛选按真实覆盖范围收敛', toolCodes().length === 1 && toolCodes()[0] === 'shared_tool', toolCodes().join(','))
    await click(boardButton('全部'))
    t('工具目录：恢复全部板块后完整清单回来', toolCodes().length === 10)

    // MCP：四条唯一连接（sculta 为运行树只读卡），探活失败如实显示，详情默认折叠，停用→启用往返。
    await click(nav('MCP'))
    await act(async () => { await sleep(60) })
    t('MCP：四条连接按服务各展示一张卡', qa('.gtb-mcp-card').length === 4 && text().includes('gaea-cost') && text().includes('gaea-wenxue') && text().includes('gaea-proposal') && text().includes('sculta'))
    t('MCP：在位工具数与耗时来自探活', text().includes('在位 · 3 个工具 · 80ms') && text().includes('在位 · 4 个工具 · 60ms'), text().slice(0, 500))
    t('MCP：失败原因按所属板块如实展示', text().includes('方案探活未通过') && text().includes('探活超时（9000ms）'), text().slice(0, 600))
    const detailNodes = qa('.gtb-tool-details')
    t('MCP：工具清单直接平铺且含八个函数', detailNodes.length === 3 && qa('details').length === 0 && qa('.gtb-tools code').length === 8, String(detailNodes.length))
    t('MCP：连接卡工具清单同样只在展示层转中文（自建旁车与外部件都转）', [...qa('.gtb-tools code')].some((code) => (code.textContent || '').trim() === 'read_file') && [...qa('.gtb-tools')].find((list) => list.textContent.includes('read_file')).textContent.includes('读文本文件，可选行偏移') && [...qa('.gtb-tools')].find((list) => list.textContent.includes('eval')).textContent.includes('运行 Sculta-Pipe 参数化建模脚本'), qa('.gtb-tools').map((n) => n.textContent.slice(0, 80)).join('|'))
    const disableButtons = () => qa('.gtb-mcp-card > .gtb-mcp-head button').filter((button) => (button.textContent || '').trim() === '停用')
    t('MCP：三条登记连接都有停用入口', disableButtons().length === 3, String(disableButtons().length))
    await click(disableButtons()[0])
    t('MCP 停用：toggleMcp 提交 enable:false', lastCall('toggleMcp') && lastCall('toggleMcp').payload.enable === false, JSON.stringify(lastCall('toggleMcp')))
    await act(async () => { await sleep(80) })
    t('MCP 停用：回执播报新会话生效并显示已停用', text().includes('新会话生效') && text().includes('已停用'))
    const enableButtons = () => qa('.gtb-mcp-card > .gtb-mcp-head button').filter((button) => (button.textContent || '').trim() === '启用')
    t('MCP 停用后：原卡出现启用入口', enableButtons().length === 1, String(enableButtons().length))
    await click(enableButtons()[0])
    t('MCP 启用：toggleMcp 提交 enable:true', lastCall('toggleMcp') && lastCall('toggleMcp').payload.enable === true, JSON.stringify(lastCall('toggleMcp')))
    await act(async () => { await sleep(80) })
    t('MCP 启用后：恢复在位状态', text().includes('在位 · 3 个工具'))

    // 技能：列表保持紧凑，正文与管理范围只在详情弹窗里显示。
    await click(nav('技能'))
    await act(async () => { await sleep(60) })
    const skillNames = qa('.gtb-skill-entity .gtb-entity-title strong').map((node) => (node.textContent || '').trim())
    t('技能：四项唯一技能全部在', skillNames.length === 4 && ['cost-estimate', 'cad-takeoff', 'proposal-longform', 'office'].every((name) => skillNames.includes(name)), skillNames.join(','))
    t('技能：共用技能跨板块只出现一次且英文说明显示为中文', skillNames.filter((name) => name === 'office').length === 1 && skillEntity('office').textContent.includes('造价') && skillEntity('office').textContent.includes('方案') && skillEntity('office').textContent.includes('创建、读取、编辑和校验 Word、PowerPoint 与 Excel 文件') && !skillEntity('office').textContent.includes('Create, read, edit'), skillEntity('office') && skillEntity('office').textContent)
    t('技能：列表不内嵌正文，每项都通过详情入口查看', qa('.gtb-skill-modal').length === 0 && qa('.gtb-pre').length === 0 && qa('.gtb-skill-inspector').length === 0 && qa('.gtb-skill-entity button').filter((button) => (button.textContent || '').trim() === '查看详情').length === 4)

    await click(buttonIn(skillEntity('office'), '查看详情'))
    t('技能弹窗：共用技能显示只读说明而不是写入口', qa('.gtb-skill-modal[role="dialog"][aria-modal="true"]').length === 1 && text().includes('运行树只读') && qa('.gtb-skill-modal .gtb-occurrence').length === 0)
    await click(qa('.gtb-modal-close')[0])
    t('技能弹窗：关闭按钮移除弹窗', qa('.gtb-skill-modal').length === 0)

    await click(buttonIn(skillEntity('cost-estimate'), '查看详情'))
    t('技能弹窗：正文与可管理板块范围同窗出现', qa('.gtb-skill-modal').length === 1 && qa('.gtb-skill-modal .gtb-occurrence').length === 1 && qa('.gtb-skill-modal .gtb-pre').length === 1 && qa('.gtb-pre')[0].textContent.includes('cost-estimate') && qa('.gtb-skill-modal')[0].textContent.includes('1 个板块可在此管理'), text().slice(-500))
    await click(qa('.gtb-modal-close')[0])
    await click(buttonIn(skillEntity('cad-takeoff'), '查看详情'))
    const preText = qa('.gtb-skill-modal .gtb-pre').map((node) => node.textContent).join('|')
    t('技能弹窗：围栏拒绝如实显示', preText.includes('读取失败') && preText.includes('路径不在'), preText.slice(0, 220))
    await click(buttonIn(qa('.gtb-skill-modal')[0], '停用'))
    t('技能停用：toggleSkill 提交 enable:false + dir', lastCall('toggleSkill') && lastCall('toggleSkill').payload.enable === false && lastCall('toggleSkill').payload.dir === 'C:/skills/cad-takeoff', JSON.stringify(lastCall('toggleSkill')))
    await act(async () => { await sleep(80) })
    t('技能停用：回执播报在', text().includes('新会话生效'))
    const remainingSkillNames = qa('.gtb-skill-entity .gtb-entity-title strong').map((node) => (node.textContent || '').trim())
    t('技能停用后：该唯一实体与弹窗一起消失', remainingSkillNames.length === 3 && !remainingSkillNames.includes('cad-takeoff') && remainingSkillNames.includes('office') && qa('.gtb-skill-modal').length === 0, remainingSkillNames.join(','))
  },
  variants: {
    pending: {
      seedState: { delayInitialProbe: true },
      async steps({ t, qa, text, act, sleep }) {
        t('首次探活未返回：概览用占位而不是假 0', qa('.gtb-metric-pending').length === 2 && text().includes('正在握手') && text().includes('探活进行中'), text().slice(0, 420))
        t('首次探活未返回：工具页签显示省略号', (qa('.gtb-nav-count')[0].textContent || '').trim() === '…')
        t('首次探活未返回：仍展示已读取的运行树工具面', qa('.gtb-tool-entity').length === 10 && text().includes('正在探活 MCP 服务'), `rows=${qa('.gtb-tool-entity').length}`)
        await act(async () => { await sleep(450) })
        t('探活返回：占位替换为真实计数', qa('.gtb-metric-pending').length === 0 && text().includes('原生 2 · MCP 8') && (qa('.gtb-nav-count')[0].textContent || '').trim() === '10')
      },
    },
  },
}
