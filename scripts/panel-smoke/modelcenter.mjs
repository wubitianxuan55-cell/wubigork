// modelcenter.mjs — 模型中心面板冒烟：绑定页（供应商或模型没填全不提交、目录体检告警、
// 宿主拒保存时显示原因）、模型页（目录搜索/筛选）、引擎页（MiMo 有 Key 入口、空输入不可存
// Key、存 Key 失败不清输入框、测试失败后卡片刷新、启用开关写入中 disabled、挂载不双发、
// 五张本地进程卡含 Qwenox 的互斥口径 / paths 缺失警示 / 启动冲突回显、状态读取失败的
// 重试提示）。
const ROUTE = '/api/gaea-modelcenter'

const BOARDS = [
  { board: '造价', preset: 'cost' },
  { board: '方案', preset: 'proposal' },
  { board: '文学', preset: 'wenxue' },
  { board: 'ptc', preset: 'ptc' },
  { board: 'minimal', preset: 'minimal' },
  { board: 'cordis', preset: 'cordis' },
]
const PROVIDERS = [
  { id: 'glm', name: 'GLM (智谱)', models: [{ id: 'glm-5.3', label: 'GLM-5.3' }, { id: 'glm-5.4', label: 'GLM-5.4' }] },
  { id: 'deepseek', name: 'DeepSeek', models: [{ id: 'deepseek-v4-pro' }] },
]
// 宿主 getBindings 回的目录体检（2026-12-14）：文学行钉的 glm-5.3 已不在目录里
const ISSUES = [{ preset: 'wenxue', provider: 'glm', model: 'glm-5.3', kind: 'not-in-catalog', candidates: ['glm-5.4'] }]
const REJECT_MESSAGE = '绑定未保存：预设 proposal 的 deepseek/deepseek-v4-pro 不在当前模型目录（现有：other）。请改选在位模型。'
const engine = (id, type, label, extra = {}) => ({
  id, name: label, type, label, baseUrl: 'https://example.invalid/v1', enabled: true, defaultModel: '',
  models: id === 'mimo'
    ? [{ id: 'mimo-chat', label: 'MiMo Chat', kind: 'llm' }, { id: 'mimo-image', label: 'MiMo Image', kind: 'image' }]
    : [{ id: 'bge-m3', label: 'BGE M3', kind: 'embedding' }, { id: 'local-tts', label: 'Local TTS', kind: 'tts' }],
  status: { connected: true, latencyMs: 12, lastChecked: '2026-12-13T02:00:00.000Z', modelCount: 3, error: '' }, ...extra,
})

export default {
  id: 'gaea-modelcenter',
  // 原语 stub：Select→原生下拉、Input→原生输入框、Switch→带 role 的按钮
  stubs: (React) => ({
    Select: (props) => React.createElement('select', { 'data-stub': 'Select', value: props.value, onChange: (e) => props.onChange(e.target.value) },
      ...(props.options || []).map((o) => React.createElement('option', { key: o.value, value: o.value }, o.label))),
    Input: (props) => React.createElement('input', { 'data-stub': 'Input', type: props.type || 'text', value: props.value ?? '', placeholder: props.placeholder, onChange: (e) => props.onChange(e) }),
    Switch: (props) => React.createElement('button', { type: 'button', role: 'switch', 'aria-checked': !!props.checked, 'aria-label': props.label, disabled: props.disabled, onClick: () => props.onChange(!props.checked) }),
  }),
  respond(route, body, state) {
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    state.bindings = state.bindings || { wenxue: { provider: 'glm', model: 'glm-5.3' } }
    if (ep === 'getBindings') return { value: { bindings: state.bindings, defaultModel: { provider: 'deepseek', model: 'deepseek-v4-pro' }, boards: BOARDS, issues: ISSUES } }
    if (ep === 'getModels') return { value: { providers: PROVIDERS } }
    if (ep === 'listEngines') {
      return { value: { engines: [engine('mimo', 'mimo', 'MiMo 云端', state.mimoStatus ? { status: state.mimoStatus } : {}), engine('herdsman', 'herdsman', 'Herdsman 本地', { isLocal: true })] } }
    }
    if (ep === 'listKeys') return { value: { keys: { mimo: !state.mimoKeyCleared, deepseek: true } } }
    if (ep === 'listCapabilities') return { value: { capabilities: { image: { engine: 'comfyui', model: 'krea2' } }, names: ['image', 'vision'] } }
    if (ep === 'setBindings') {
      // 宿主目录闸拒保存（判得了的无效绑定）：回 ok:false + 原因，绑定不动
      if (state.failSetBindings) return { ok: false, error: { code: 'internal', message: REJECT_MESSAGE } }
      state.setBindings = body.payload.bindings; return { value: { ok: true } }
    }
    if (ep === 'setKey') { state.setKeyPayloads = [...(state.setKeyPayloads || []), body.payload]; if (state.failSetKey) return { ok: false, error: { code: 'internal', message: '宿主凭据服务不可用' } }; if (!body.payload.key) state.mimoKeyCleared = true; return { value: { ok: true } } }
    if (ep === 'testEngine') { state.mimoStatus = { connected: false, latencyMs: 0, lastChecked: '2026-12-13T02:05:00.000Z', error: 'HTTP 401 unauthorized' }; return { ok: false, error: { code: 'internal', message: 'HTTP 401' } } }
    if (ep === 'probeLocal') { if (state.failProbeLocal) return { ok: false, error: { code: 'internal', message: '探活服务不可用' } }; return { value: { local: [] } } }
    if (ep === 'whirlStatus') { if (state.failWhirlStatus) return { ok: false, error: { code: 'internal', message: '宿主探活失败' } }; return { value: { ok: true, ready: false, running: false, owned: false, profiles: [], paths: {} } } }
    if (ep === 'comfyStatus') return { value: { ok: true, ready: false, running: false, owned: false, profiles: [], paths: {} } }
    // Breeze 托管（2026-12-22 起）：停着 / 就绪由 state.breezeReady 翻，形状同宿主 breeze-proc.js 的返回
    if (ep === 'breezeStatus') {
      const on = !!state.breezeReady
      return { value: { port: 8012, running: on, ready: on, owned: on, facts: on ? { sampleRate: 24000, wsPort: 8013, voices: 36 } : null, startedAt: on ? '2026-12-22T05:05:59.124Z' : null, paths: { binExists: true, modelExists: true } } }
    }
    if (ep === 'breezeStart') { state.breezeReady = true; return { value: { ok: true, started: true, waitedMs: 8061 } } }
    if (ep === 'breezeStop') { state.breezeReady = false; return { value: { ok: true, stopped: true } } }
    // 向量 / 精排按需引擎（2026-12-26）：形状同宿主 localEnginesStatus 的返回（embed-proc.js status()）
    if (ep === 'localEnginesStatus') {
      const row = (kind, model, port) => {
        const on = kind === 'embed' ? !!state.ondemandEmbed : !!state.ondemandRerank
        return { kind, model, port, running: on, ready: on, owned: on, autoStop: true, idleMs: 600000, idleForMs: on ? 120000 : 0, breaker: null, lastError: '', starting: false, paths: { binExists: true, modelExists: true } }
      }
      return { value: { engines: [row('embed', 'bge-m3', 8741), row('rerank', 'bge-reranker-v2-m3', 8742)] } }
    }
    if (ep === 'localEngineStart') { if (body.payload.kind === 'embed') state.ondemandEmbed = true; else state.ondemandRerank = true; return { value: { ok: true, started: true, waitedMs: 4063 } } }
    if (ep === 'localEngineStop') { if (body.payload.kind === 'embed') state.ondemandEmbed = false; else state.ondemandRerank = false; return { value: { ok: true, stopped: true } } }
    // Llama 托管（2026-12-22 接入）：停着 / 就绪由 state.llamaReady 翻，形状同宿主 llama-proc.js 的返回
    if (ep === 'llamaStatus') {
      const on = !!state.llamaReady
      return { value: { port: 8124, running: on, ready: on, owned: on, activeProfile: on ? 'qwen35' : '', facts: on ? { served: ['qwen35'], activeProfile: 'qwen35' } : null, startedAt: on ? '2026-12-22T06:00:00.000Z' : null, profiles: [{ id: 'qwen35', label: 'qwen3.6-35b-a3b-mtp（自管 llama）' }, { id: 'qwen4', label: 'qwen4-35b-a3b 无限制 + MTP（自管 llama）' }], paths: { binExists: true, profiles: [{ id: 'qwen35', modelExists: true }, { id: 'qwen4', modelExists: true }] } } }
    }
    if (ep === 'llamaStart') {
      // 闸住启动回包，给「启动中」文案断言一个观察窗（宿主就绪等待 900s，文案见 M1 修）；
      // 闸住的这单也已受理（llamaReady 翻真），只是回包晚到
      state.llamaReady = true
      const done = { value: { ok: true, started: true, waitedMs: 42000, profile: 'qwen35', facts: { served: ['qwen35'], activeProfile: 'qwen35' } } }
      if (state.holdLlamaStart) return { wait: state.holdLlamaStart, ...done }
      return done
    }
    if (ep === 'llamaStop') { state.llamaReady = false; return { value: { ok: true, stopped: true } } }
    // Qwenox 托管卡（2026-12-25 接入）：档位 id 同宿主 qwenox-proc.js（qwen4-heretic）；
    // paths 缺失与启动冲突（内存互斥卫）由 state 开关翻
    if (ep === 'qwenoxStatus') return { value: { port: 8731, running: false, ready: false, owned: false, activeProfile: '', facts: null, paths: { pkgExists: true, bashExists: true, profiles: [{ id: 'qwen4-heretic', modelExists: !state.qwenoxMissingModel }] } } }
    if (ep === 'qwenoxStart') {
      if (state.qwenoxConflict) return { value: { ok: false, reason: 'engine-conflict', error: '与 Llama/WHIRL 内存互斥：WHIRL 正在运行（8126 端口），先停掉再启动' } }
      state.qwenoxReady = true; return { value: { ok: true, started: true, waitedMs: 36000, profile: 'qwen4-heretic', facts: { served: ['qwen4-heretic'] } } }
    }
    if (ep === 'qwenoxStop') { state.qwenoxReady = false; return { value: { ok: true, stopped: true } } }
    if (ep === 'saveEngine') { state.saveEnginePayloads = [...(state.saveEnginePayloads || []), body.payload]; if (state.holdSaveEngine) return { wait: state.holdSaveEngine, value: { ok: true } }; return { value: { ok: true } } }
    if (ep === 'xaiAuthStatus') return { value: { mode: 'none' } }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, byText, text, calls, state, window, act, sleep } = ctx
    const lastCall = (ep) => { const c = [...calls].reverse().find((x) => x.body && x.body.endpoint === ep); return c && c.body }
    const nav = (label) => qa('button.gmc-nav-item').find((b) => (b.textContent || '').includes(label))
    const epCount = (ep) => calls.filter((c) => c.body && c.body.endpoint === ep).length

    // 挂载双发（2026-12-26 审计）：mount effect 与页签 effect 曾对初始页各拉一遍
    t('挂载不双发：getBindings 首拉只发一次', epCount('getBindings') === 1, `getBindings ×${epCount('getBindings')}`)
    const primaryNav = qa('button.gmc-nav-item').map((b) => (b.querySelector('.gmc-nav-copy strong')?.textContent || '').trim())
    t('一级导航：本地进程与板块绑定同列，不再藏在引擎管理里', primaryNav[0] === '板块绑定' && primaryNav[1] === '本地进程' && primaryNav.length === 4, primaryNav.join(' | '))

    t('绑定页：三个板块在', ['造价', '方案', '文学'].every((b) => text().includes(b)))
    t('绑定页：文学已绑 glm / glm-5.3', text().includes('glm-5.3'))
    t('概览：可用模型数', /\d+/.test(text()))
    const boardListText = qa('.gmc-board-list')[0]?.textContent || ''
    t('预设名：上游裸 id 在路由里显示为中文预设名', ['程序化调用', '极简', '内核开发'].every((name) => boardListText.includes(name)) && !/ptc|minimal|cordis/.test(boardListText), boardListText)

    // 目录体检（2026-12-14）：钉了目录外模型的生效绑定要显式告警（之前静默——钉旧 id 的
    // 新会话落到「请选择模型」，面板上看不出哪条坏了）；实时路由条给失效路径标 ⚠
    t('目录体检：失效行告警「不在当前模型目录」并列出现有候选', text().includes('绑定无效：glm/glm-5.3 不在当前模型目录') && text().includes('现有：glm-5.4'), text().slice(0, 300))
    t('目录体检：失效行有 role=alert', qa('[role=alert]').some((el) => (el.textContent || '').includes('绑定无效')), `${qa('[role=alert]').length} 个 alert`)
    const invalidBoard = qa('button.gmc-board-item').find((button) => (button.textContent || '').includes('文学'))
    const validBoard = qa('button.gmc-board-item').find((button) => (button.textContent || '').includes('方案'))
    t('目录体检：失效绑定在预设清单标红', !!invalidBoard && invalidBoard.classList.contains('is-invalid'), invalidBoard && invalidBoard.className)
    t('目录体检：正常绑定不误标', !!validBoard && !validBoard.classList.contains('is-invalid'), validBoard && validBoard.className)

    // V2：左侧路由清单选板，右侧单板编辑器里只有三个原生下拉（供应商 / 模型 / 推理档）。
    const boardItem = (label) => qa('button.gmc-board-item').find((button) => (button.textContent || '').includes(label))
    const rowSel = (_row, k) => qa('select')[k]
    await click(boardItem('造价'))
    const costSelect = rowSel(0, 0)
    t('造价行有供应商下拉', !!costSelect && [...costSelect.options].some((o) => o.value === 'glm'))
    await setSelect(costSelect, 'glm')
    t('选供应商未选模型：出现提示', text().includes('选了供应商后还需选模型'), text().slice(0, 200))
    const saveChangesBtn = () => qa('button').find((b) => /^(保存更改|先补全|已保存)/.test((b.textContent || '').trim()))
    t('选供应商未选模型：全局保存禁用并说明原因', saveChangesBtn()?.disabled === true && (saveChangesBtn()?.textContent || '').trim() === '先补全' && text().includes('供应商或模型没填全'), saveChangesBtn()?.textContent || '无保存按钮')
    await click(qa('button').find((b) => (b.textContent || '').trim() === '撤销'))
    t('撤销未完成草稿后恢复全局保存态', (saveChangesBtn()?.textContent || '').trim() === '已保存' && !text().includes('选了供应商后还需选模型'))

    // 文学行有原绑定（glm/glm-5.3）：改成缺少模型的草稿时，不再允许悄悄保存别行。
    await click(boardItem('文学'))
    await setSelect(rowSel(2, 0), 'deepseek')
    t('切到文学行：缺模型草稿仍阻止保存', text().includes('选了供应商后还需选模型') && saveChangesBtn()?.disabled === true)
    t('目录体检：行有未保存草稿时暂不报（免得把草稿和生效值混着说）', !text().includes('绑定无效：'), text().slice(0, 300))
    await click(qa('button').find((b) => (b.textContent || '').trim() === '撤销'))

    // 方案行：选 deepseek + 模型后，由底部一次保存。
    await click(boardItem('方案'))
    await setSelect(rowSel(1, 0), 'deepseek')
    await setSelect(rowSel(1, 1), 'deepseek-v4-pro')
    // 宿主目录闸拒保存在前（重拉快照会重置草稿，所以放在成功应用之前）：面板如实
    // 显示宿主给的原因，没有落成提交，草稿还在——再点一次才走成功路径
    state.failSetBindings = true
    await click(saveChangesBtn())
    t('保存被宿主拒：显示宿主原因', text().includes('保存失败：') && text().includes('不在当前模型目录') && text().includes('请改选在位模型'), text().slice(0, 400))
    t('保存被宿主拒：没有落成提交，方案行草稿还在', !state.setBindings && text().includes('deepseek-v4-pro'), JSON.stringify(state.setBindings))
    state.failSetBindings = false
    await click(saveChangesBtn())
    t('一次保存：setBindings 提交了方案行', !!state.setBindings && state.setBindings.proposal && state.setBindings.proposal.model === 'deepseek-v4-pro', JSON.stringify(state.setBindings))
    t('一次保存：未编辑的空草稿没有生成造价键', !state.setBindings.cost)
    t('一次保存：文学行原绑定保留', state.setBindings.wenxue && state.setBindings.wenxue.provider === 'glm' && state.setBindings.wenxue.model === 'glm-5.3', JSON.stringify(state.setBindings.wenxue))
    t('保存成功：显示明确回执', text().includes('已保存：新会话即生效（用户手选仍优先）') && !text().includes('保存失败：'), text().slice(0, 400))

    // 换供应商/模型清空推理档（2026-12-22 whirl）：草稿带着上一任模型的推理档换模型，
    // 保存后 session/selectModel 会抛 UNSUPPORTED_REASONING_EFFORT（请求不出宿主）——
    // 推理档跟着模型走，编辑器换模型/换供应商时必须重置
    await click(boardItem('文学'))
    const effSel = () => qa('select')[2]
    await setSelect(effSel(), 'high')
    t('文学行：推理档可设 high', effSel().value === 'high', effSel().value)
    await setSelect(qa('select')[1], 'glm-5.4')
    t('换模型：推理档清空', effSel().value === '', effSel().value)
    await setSelect(effSel(), 'high')
    await setSelect(qa('select')[0], 'deepseek')
    t('换供应商：推理档清空', effSel().value === '', effSel().value)

    // 反向不完整（只手输模型、未选供应商）：此前 incomplete 只认「有供应商没模型」，
    // 保存会把这条原绑定当「回默认」静默删掉（2026-12-26 审计）——现在两个方向都按
    // 不完整拦下，原绑定保留
    await click(qa('button').find((b) => (b.textContent || '').trim() === '撤销'))
    t('撤销未完成草稿后恢复已保存态', (saveChangesBtn()?.textContent || '').trim() === '已保存', saveChangesBtn()?.textContent || '无保存按钮')
    const setBCount = () => calls.filter((c) => c.body && c.body.endpoint === 'setBindings').length
    const setBBefore = setBCount()
    await setSelect(qa('select')[0], '')
    await setSelect(qa('select')[1], '__manual__')
    const manualInput = qa('input[placeholder="模型 id（手输）"]')[0]
    await setValue(manualInput, 'glm-9.9-manual')
    t('只手输模型未选供应商：提示还需选供应商', text().includes('手输了模型，还需选供应商'), text().slice(0, 200))
    t('只手输模型未选供应商：保存禁用（原绑定不会在保存时被删）', saveChangesBtn()?.disabled === true && (saveChangesBtn()?.textContent || '').trim() === '先补全', saveChangesBtn()?.textContent || '无保存按钮')
    t('只手输模型未选供应商：没有发出 setBindings', setBCount() === setBBefore, `${setBBefore} → ${setBCount()}`)
    await click(qa('button').find((b) => (b.textContent || '').trim() === '撤销'))
    t('撤销后原绑定原样（glm/glm-5.3 还在）', (saveChangesBtn()?.textContent || '').trim() === '已保存' && text().includes('glm-5.3'), saveChangesBtn()?.textContent || '')

    // 模型一览 V2：能力路由与模型库存分区；库存可搜索、按用途 / 引擎筛选。
    await click(nav('模型一览'))
    await act(async () => { await sleep(80) })
    const subTab = (label) => qa('.gmc-subnav button').find((button) => (button.textContent || '').includes(label))
    t('模型页：默认只展示能力路由，不把长目录混在同一页', qa('.gmc-capability-board').length === 1 && qa('.gmc-catalog-panel').length === 0 && qa('.gmc-capability-card').length === 7)
    const subnavSummary = (qa('.gmc-subnav')[0]?.textContent || '').replace(/\s+/g, ' ')
    t('模型页：能力 / 目录各有独立二级入口', subnavSummary.includes('1 / 7') && subnavSummary.includes('4 个模型'), subnavSummary)
    await click(subTab('模型目录'))
    await act(async () => { await sleep(30) })
    t('模型页：切到目录后只保留目录工作区', qa('.gmc-capability-board').length === 0 && qa('.gmc-catalog-panel').length === 1)
    t('模型页：库存初始展示四个模型与三类筛选项', text().includes('4 / 4 个模型') && text().includes('用途') && text().includes('引擎') && text().includes('mimo-chat') && text().includes('bge-m3'))
    const catalogInput = qa('.gmc-catalog-search input')[0]
    await setValue(catalogInput, 'image')
    await act(async () => { await sleep(30) })
    t('模型页：搜索按模型名收敛库存', text().includes('1 / 4 个模型') && text().includes('mimo-image') && !text().includes('mimo-chat'), text().slice(-500))
    await setValue(catalogInput, '')
    await act(async () => { await sleep(30) })
    const kindBtn = (label) => qa('.gmc-filter-row button').find((button) => (button.textContent || '').trim() === label)
    await click(kindBtn('生图'))
    t('模型页：用途筛选只留在位模型', text().includes('1 / 4 个模型') && text().includes('mimo-image') && !text().includes('local-tts'))
    await click(kindBtn('全部'))
    await click(qa('.gmc-filter-row button').filter((button) => (button.textContent || '').trim() === 'MiMo 云端')[0])
    t('模型页：引擎筛选只留所选引擎', text().includes('2 / 4 个模型') && text().includes('mimo-chat') && !text().includes('bge-m3'))
    await click(qa('.gmc-filter-row button').filter((button) => (button.textContent || '').trim() === '全部')[1])
    t('模型页：清除引擎筛选后库存恢复', text().includes('4 / 4 个模型'))

    // 引擎页
    await click(nav('引擎管理'))
    await act(async () => { await sleep(60) })
    t('引擎页：MiMo 卡在', text().includes('MiMo 云端'))

    t('引擎页：默认是目录 + 单引擎详情，不再把 12 套表单同时摊开', qa('.gmc-engine-list-item').length === 2 && qa('.gmc-engine-card').length === 1 && qa('.gmc-runtime-item').length === 0)
    t('引擎页：详情台给出连接类型、默认模型和凭据摘要', qa('.gmc-engine-facts').length === 1 && qa('.gmc-engine-facts')[0].textContent.includes('连接类型') && qa('.gmc-engine-facts')[0].textContent.includes('默认模型') && qa('.gmc-engine-facts')[0].textContent.includes('凭据'))
    const engineSearch = qa('.gmc-engine-search input')[0]
    await setValue(engineSearch, 'mimo')
    await act(async () => { await sleep(20) })
    t('引擎页：目录搜索只保留匹配连接', qa('.gmc-engine-list-item').length === 1 && (qa('.gmc-engine-list-item')[0]?.textContent || '').includes('MiMo 云端'))
    await setValue(engineSearch, '')
    await act(async () => { await sleep(20) })
    const engineSubnav = qa('.gmc-subnav button').map((button) => (button.textContent || '').replace(/\s+/g, ' ').trim())
    t('引擎页：二级入口只保留连接与自定义，本地进程不再作为三级视图', engineSubnav.length === 2 && engineSubnav[0].includes('连接与凭据') && engineSubnav[1].includes('自定义') && !engineSubnav.some((x) => x.includes('本地进程')), engineSubnav.join(' | '))
    await click(nav('本地进程'))
    await act(async () => { await sleep(30) })
    t('本地进程：独立一级工作区，打开即见运行台且不再重复套二级页签', !!nav('本地进程')?.classList.contains('is-active') && qa('.gmc-runtime-overview').length === 1 && qa('.gmc-subnav').length === 0)

    // 本地进程是独立视图，每个进程一张可独立启停的卡。按标题强文本精确匹配：
    // 互斥口径落进卡面说明后，「Llama」等词在相邻卡的说明里也会出现，字面找会串卡。
    const runtimeItem = (label) => qa('.gmc-runtime-item').find((item) => ((item.querySelector('.gmc-runtime-title strong')?.textContent || '')).trim() === label)
    const runtimeButton = (item, label) => item && [...item.querySelectorAll('button')].find((button) => (button.textContent || '').trim() === label)
    const runtimeText = (item) => (item && item.textContent) || ''
    const cardTitles = qa('.gmc-runtime-item').map((item) => (item.querySelector('.gmc-runtime-title strong')?.textContent || '').trim()).filter(Boolean)
    t('引擎页：本地进程台按名称展示 WHIRL / ComfyUI / Breeze TTS', ['WHIRL', 'ComfyUI', 'Breeze TTS'].every((x) => cardTitles.includes(x)), cardTitles.join(' | '))
    t('本地进程：顶部先给出运行数、待机数与检索空闲策略', qa('.gmc-runtime-overview').length === 1 && ['运行中', '待机', '检索空闲自停'].every((x) => text().includes(x)))
    t('本地进程：按用途分区，对话三项为主栏、生成语音与按需检索为侧栏', !!runtimeItem('Qwenox') && !!runtimeItem('Llama') && !!runtimeItem('WHIRL') && qa('.gmc-runtime-lane-dialogue').length === 1 && qa('.gmc-runtime-lane-side').length === 1 && ['qwenox', 'llama', 'whirl', 'comfy', 'breeze', 'ondemand'].every((id) => qa(`.gmc-runtime-${id}`).length === 1))
    t('本地进程：技术说明默认折叠，可按需展开（五张托管卡 + 向量与精排卡）', qa('.gmc-runtime-details').length === 6 && qa('.gmc-runtime-details').every((item) => !item.open && (item.querySelector('summary')?.textContent || '').includes('资源与说明')))
    // 向量与精排（按需，2026-12-26）：默认不跑、检索时自动拉起；能手动启停；运行数把它算进去
    const odItem = runtimeItem('向量与精排（按需）')
    const odText = () => runtimeText(odItem)
    const odRow = (label) => odItem && [...odItem.querySelectorAll('span')].find((span) => (span.textContent || '').startsWith(`${label} · `))
    t('引擎页：有「向量与精排（按需）」卡，两行都显示未运行、检索时自动拉起', !!odItem && /向量 · bge-m3 · 8741 · 未运行（检索时自动拉起/.test(odText()) && /精排 · bge-reranker-v2-m3 · 8742 · 未运行（检索时自动拉起/.test(odText()), odText().slice(0, 300))
    t('引擎页：按需卡两行停止钮都禁用，运行数不含它们', [...odItem.querySelectorAll('button')].filter((b) => (b.textContent || '').trim() === '停止').every((b) => b.disabled) && /0 \/ 7 运行中/.test(text()), text().slice(0, 200))
    await click(odItem && [...odItem.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '启动'))
    t('引擎页：点启动后向量行显示已就绪与自动停倒计时', text().includes('向量引擎已就绪（4s）') && /向量 · bge-m3 · 8741 · 已就绪 · 8 分钟后自动停/.test(odText()), odText().slice(0, 300))
    const breezeBtn = (label) => runtimeButton(runtimeItem('Breeze TTS'), label)
    const breezeText = () => runtimeText(runtimeItem('Breeze TTS'))
    t('引擎页：Breeze 卡停着时显示「未运行」、停止钮禁用', /breeze-server · 8012 · 未运行/.test(breezeText()) && breezeBtn('停止')?.disabled === true, breezeText().slice(-300))
    await click(breezeBtn('启动'))
    t('引擎页：点启动后提示已就绪与用时', text().includes('Breeze 已就绪（8s）'), text().slice(0, 300))
    t('引擎页：Breeze 卡显示已就绪、声线数与「宿主托管」', /breeze-server · 8012 · 已就绪（36 条声线）/.test(breezeText()) && (breezeText().match(/宿主托管/g) || []).length === 1, breezeText().slice(-300))
    t('引擎页：就绪后停止钮可点', breezeBtn('停止')?.disabled === false)
    await click(breezeBtn('停止'))
    t('引擎页：点停止后回到「未运行」', text().includes('Breeze 已停止') && /breeze-server · 8012 · 未运行/.test(breezeText()), breezeText().slice(-300))
    t('引擎页：Breeze 卡的提示说了「默认不跑、用前启动」', breezeText().includes('默认不跑：用朗读前在这里启动，不用就停'), breezeText().slice(-400))
    const whirlText = () => runtimeText(runtimeItem('WHIRL'))
    // 内存互斥口径（2026-12-26 审计 M2）：WHIRL 卡此前对互斥只字未提
    t('WHIRL 卡说明含内存互斥口径（qwen35 档可同跑、qwen4 档互拦）', whirlText().includes('内存互斥') && whirlText().includes('可与 WHIRL 同跑'), whirlText().slice(-400))

    // Llama 托管卡（2026-12-22 接入）：四张卡、档位下拉、启停走通、提示两档语义
    t('引擎页：本地进程台按名称展示四张卡——WHIRL / ComfyUI / Breeze TTS / Llama', ['WHIRL', 'ComfyUI', 'Breeze TTS', 'Llama'].every((x) => cardTitles.includes(x)), cardTitles.join(' | '))
    const llamaBtn = (label) => runtimeButton(runtimeItem('Llama'), label)
    const llamaText = () => runtimeText(runtimeItem('Llama'))
    const llamaMenu = () => runtimeItem('Llama')?.querySelector('.gmc-menu-select')
    const llamaTrigger = () => runtimeItem('Llama')?.querySelector('.gmc-menu-trigger')
    t('引擎页：Llama 卡有页面内模型档位菜单', !!llamaTrigger() && llamaTrigger().getAttribute('aria-haspopup') === 'listbox' && (llamaTrigger().textContent || '').includes('qwen3.6-35b-a3b-mtp'), llamaTrigger()?.textContent || '无下拉')
    await click(llamaTrigger())
    const llamaOptions = () => [...(llamaMenu()?.querySelectorAll('.gmc-menu-option') || [])]
    t('引擎页：点击档位后展开 qwen35 / qwen4 两个可点选项', llamaOptions().length === 2 && llamaOptions().some((option) => (option.textContent || '').includes('qwen4-35b-a3b')))
    await click(llamaOptions().find((option) => (option.textContent || '').includes('qwen4-35b-a3b')))
    t('引擎页：点选 qwen4 后档位值真实更新', (llamaTrigger()?.textContent || '').includes('qwen4-35b-a3b') && llamaMenu()?.querySelector('.gmc-menu-popover') === null)
    await click(llamaTrigger())
    await click(llamaOptions().find((option) => (option.textContent || '').includes('qwen3.6-35b-a3b')))
    t('引擎页：可再次切回 qwen35', (llamaTrigger()?.textContent || '').includes('qwen3.6-35b-a3b'))
    t('引擎页：Llama 卡停着时显示「未运行」、停止钮禁用', /· 8124 · 未运行/.test(llamaText()) && llamaBtn('停止')?.disabled === true, llamaText().slice(-300))
    // 启动中文案与宿主就绪等待一致（2026-12-26 审计 M1：START_WAIT_MS 已是 900s）
    const llamaStartBtn = llamaBtn('启动')
    state.holdLlamaStart = new Promise((r) => { state.releaseLlamaStart = r })
    await click(llamaStartBtn)
    t('Llama 启动中文案如实：至多 15 分钟', (llamaStartBtn?.textContent || '').includes('至多 15 分钟'), llamaStartBtn?.textContent)
    state.releaseLlamaStart()
    state.holdLlamaStart = null
    await act(async () => { await sleep(30) })
    t('引擎页：Llama 点启动后提示已就绪与用时', text().includes('Llama 已就绪（42s）'), text().slice(0, 300))
    t('引擎页：Llama 卡显示已就绪、served 档位与「宿主托管」', /· 8124 · 已就绪（qwen35）/.test(llamaText()) && (llamaText().match(/宿主托管/g) || []).length === 1, llamaText().slice(-300))
    t('引擎页：Llama 卡的提示说了换档规矩、两档思考语义与内存互斥口径', llamaText().includes('换档位要先停止再启动') && llamaText().includes('qwen35 缺省不思考') && llamaText().includes('qwen4 无限制版思考原生') && llamaText().includes('qwen4 档与 WHIRL') && llamaText().includes('全部档位与 Qwenox') && llamaText().includes('可与 WHIRL 同跑'), llamaText().slice(-500))
    await click(llamaBtn('停止'))
    t('引擎页：Llama 点停止后回到「未运行」', text().includes('Llama 已停止') && /· 8124 · 未运行/.test(llamaText()), llamaText().slice(-300))
    t('引擎页：strata 提示不再捎带 llama（llama 已有自己的托管卡）', !text().includes('strata/llama'), text().slice(-200))

    // Qwenox 托管卡（2026-12-26 审计 M5）：卡渲染、互斥口径、paths 缺失警示、启动冲突回显
    const qwenoxBtn = (label) => runtimeButton(runtimeItem('Qwenox'), label)
    const qwenoxText = () => runtimeText(runtimeItem('Qwenox'))
    t('引擎页：本地进程台按名称展示五张卡——WHIRL / ComfyUI / Breeze TTS / Llama / Qwenox', ['WHIRL', 'ComfyUI', 'Breeze TTS', 'Llama', 'Qwenox'].every((x) => cardTitles.includes(x)), cardTitles.join(' | '))
    t('Qwenox 卡停着时显示「未运行」、停止钮禁用', /· 8731 · 未运行/.test(qwenoxText()) && qwenoxBtn('停止')?.disabled === true, qwenoxText().slice(-300))
    t('Qwenox 卡互斥口径：与 Llama 全部档位 / WHIRL 互拦', qwenoxText().includes('全部档位') && qwenoxText().includes('两侧启动按钮都会拦'), qwenoxText().slice(-400))
    state.qwenoxMissingModel = true
    await click(qwenoxBtn('刷新'))
    t('Qwenox 卡：档位 GGUF 缺失时亮警示', qwenoxText().includes('档位 GGUF 缺失'), qwenoxText().slice(-300))
    state.qwenoxMissingModel = false
    await click(qwenoxBtn('刷新'))
    t('Qwenox 卡：档位补回后警示退场', !qwenoxText().includes('档位 GGUF 缺失'), qwenoxText().slice(-300))
    state.qwenoxConflict = true
    const qwenoxStartBtn = qwenoxBtn('启动')
    await click(qwenoxStartBtn)
    t('Qwenox 启动被内存互斥卫拦：界面显示「启动失败：」与宿主原因', text().includes('启动失败：') && text().includes('WHIRL 正在运行（8126'), text().slice(0, 400))
    t('Qwenox 启动被拦：卡仍在「未运行」', /· 8731 · 未运行/.test(qwenoxText()), qwenoxText().slice(-200))
    state.qwenoxConflict = false

    // 状态读取失败（2026-12-26 审计 M7）：静默失败后卡片不再永挂「读取中」
    state.failWhirlStatus = true
    await click(runtimeButton(runtimeItem('WHIRL'), '刷新'))
    t('WHIRL 状态读取失败：卡片显示失败与重试提示', runtimeText(runtimeItem('WHIRL')).includes('状态读取失败（点刷新重试）'), runtimeText(runtimeItem('WHIRL')).slice(-200))
    state.failWhirlStatus = false
    await click(runtimeButton(runtimeItem('WHIRL'), '刷新'))
    t('WHIRL 刷新成功后恢复真实状态', /· 8126 · 未运行/.test(runtimeText(runtimeItem('WHIRL'))), runtimeText(runtimeItem('WHIRL')).slice(-200))
    state.failProbeLocal = true
    await click(qa('button').find((b) => (b.textContent || '').trim() === '重新探测'))
    t('探活失败：探活卡显示失败与重试提示', text().includes('状态读取失败（点刷新重试）'), text().slice(-300))
    state.failProbeLocal = false
    await click(qa('button').find((b) => (b.textContent || '').trim() === '重新探测'))
    t('探活恢复：失败提示退场', !text().includes('状态读取失败（点刷新重试）'), text().slice(-300))
    await click(nav('引擎管理'))
    await act(async () => { await sleep(30) })
    t('从本地进程返回引擎管理：仍落在连接与凭据主视图', qa('.gmc-engine-list-item').length === 2 && qa('.gmc-engine-card').length === 1 && qa('.gmc-runtime-overview').length === 0)
    await click(qa('.gmc-engine-list-item').find((item) => (item.textContent || '').includes('MiMo 云端')))
    await act(async () => { await sleep(20) })

    // 启用 Switch 写入中 disabled（2026-12-26 审计 M9）：同面板按钮一个单飞口径
    const enabledSwitch = () => qa('[role="switch"]')[0]
    t('引擎详情：启用开关在场', !!enabledSwitch(), `switch×${qa('[role="switch"]').length}`)
    state.holdSaveEngine = new Promise((r) => { state.releaseSaveEngine = r })
    await click(enabledSwitch())
    t('启用写入中：开关 disabled（双击不连发）', enabledSwitch()?.disabled === true, String(enabledSwitch()?.disabled))
    state.releaseSaveEngine()
    state.holdSaveEngine = null
    await act(async () => { await sleep(30) })
    t('启用写入完成：开关恢复可点', enabledSwitch()?.disabled === false, String(enabledSwitch()?.disabled))
    t('启用写入完成：saveEngine 提交了一次 enabled=false', (state.saveEnginePayloads || []).length === 1 && (state.saveEnginePayloads || [])[0].enabled === false, JSON.stringify(state.saveEnginePayloads))

    const keyBtn = qa('button').find((b) => (b.textContent || '').includes('Key · 已设置'))
    t('MiMo 引擎有 Key 入口（needsKey 补 mimo）', !!keyBtn, qa('button').map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 20).join(' | '))
    await click(keyBtn)
    const keyVal = () => { const el = qa('input[type="password"]')[0]; return el ? el.value : '(无输入框)' }
    const keyInput = qa('input[type="password"]')[0]
    t('展开 Key 输入框', !!keyInput)
    const saveKeyBtn = () => qa('button').find((b) => (b.textContent || '').trim() === '存 Key')
    t('空输入：「存 Key」禁用', saveKeyBtn() && saveKeyBtn().disabled === true)
    await setValue(keyInput, '  sk-test-123  ')
    t('有输入：「存 Key」可点', saveKeyBtn() && saveKeyBtn().disabled === false)
    state.failSetKey = true
    await click(saveKeyBtn())
    t('存 Key 失败：输入框保留刚输入的内容', keyVal() === '  sk-test-123  ', keyVal())
    t('存 Key 失败：显示失败原因', text().includes('凭据服务不可用'))
    state.failSetKey = false
    await click(saveKeyBtn())
    t('存 Key 成功：提交的是去空白后的 Key', lastCall('setKey') && lastCall('setKey').payload.key === 'sk-test-123' && lastCall('setKey').payload.engine === 'mimo', JSON.stringify(lastCall('setKey')))
    t('存 Key 成功：输入框清空', keyVal() === '', keyVal())

    // 测试连接失败：卡片必须刷新成失败态（之前失败不重拉，卡片一直显示「连通」）
    t('测试前 MiMo 卡显示连通', text().includes('连通'))
    const testBtn = qa('button').find((b) => (b.textContent || '').trim() === '测试连接')
    const listBefore = calls.filter((c) => c.body && c.body.endpoint === 'listEngines').length
    await click(testBtn)
    const listAfter = calls.filter((c) => c.body && c.body.endpoint === 'listEngines').length
    t('测试失败后重拉了引擎列表', listAfter > listBefore, `${listBefore} → ${listAfter}`)
    t('测试失败后 MiMo 卡显示「连接失败」与原因', text().includes('连接失败') && text().includes('HTTP 401 unauthorized'), text().slice(0, 400))
    t('顶部显示失败消息', text().includes('mimo: HTTP 401'))
  },
}
