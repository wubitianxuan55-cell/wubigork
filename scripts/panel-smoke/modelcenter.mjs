// modelcenter.mjs — 模型中心面板冒烟：绑定页（选供应商未选模型不提交、目录体检告警、
// 宿主拒保存时显示原因）、引擎页（MiMo 有 Key 入口、空输入不可存 Key、存 Key 失败不清
// 输入框、测试失败后卡片刷新）。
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
    Switch: (props) => React.createElement('button', { type: 'button', role: 'switch', 'aria-checked': !!props.checked, 'aria-label': props.label, onClick: () => props.onChange(!props.checked) }),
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
    if (ep === 'probeLocal') return { value: { local: [] } }
    if (ep === 'whirlStatus' || ep === 'comfyStatus') return { value: { ok: true, ready: false, running: false, owned: false, profiles: [], paths: {} } }
    // Breeze 托管（2026-12-22 起）：停着 / 就绪由 state.breezeReady 翻，形状同宿主 breeze-proc.js 的返回
    if (ep === 'breezeStatus') {
      const on = !!state.breezeReady
      return { value: { port: 8012, running: on, ready: on, owned: on, facts: on ? { sampleRate: 24000, wsPort: 8013, voices: 36 } : null, startedAt: on ? '2026-12-22T05:05:59.124Z' : null, paths: { binExists: true, modelExists: true } } }
    }
    if (ep === 'breezeStart') { state.breezeReady = true; return { value: { ok: true, started: true, waitedMs: 8061 } } }
    if (ep === 'breezeStop') { state.breezeReady = false; return { value: { ok: true, stopped: true } } }
    // Llama 托管（2026-12-22 接入）：停着 / 就绪由 state.llamaReady 翻，形状同宿主 llama-proc.js 的返回
    if (ep === 'llamaStatus') {
      const on = !!state.llamaReady
      return { value: { port: 8124, running: on, ready: on, owned: on, activeProfile: on ? 'qwen35' : '', facts: on ? { served: ['qwen35'], activeProfile: 'qwen35' } : null, startedAt: on ? '2026-12-22T06:00:00.000Z' : null, profiles: [{ id: 'qwen35', label: 'qwen3.6-35b-a3b-mtp（自管 llama）' }, { id: 'qwen4', label: 'qwen4-35b-a3b UD-Q4_K_M + MTP（自管 llama）' }], paths: { binExists: true, profiles: [{ id: 'qwen35', modelExists: true }, { id: 'qwen4', modelExists: true }] } } }
    }
    if (ep === 'llamaStart') { state.llamaReady = true; return { value: { ok: true, started: true, waitedMs: 42000, profile: 'qwen35', facts: { served: ['qwen35'], activeProfile: 'qwen35' } } } }
    if (ep === 'llamaStop') { state.llamaReady = false; return { value: { ok: true, stopped: true } } }
    if (ep === 'qwenoxStatus') return { value: { port: 8731, running: false, ready: false, owned: false, activeProfile: '', facts: null, paths: { pkgExists: true, bashExists: true, profiles: [{ id: 'qwen4', modelExists: true }] } } }
    if (ep === 'xaiAuthStatus') return { value: { mode: 'none' } }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, setSelect, qa, byText, text, calls, state, window, act, sleep } = ctx
    const lastCall = (ep) => { const c = [...calls].reverse().find((x) => x.body && x.body.endpoint === ep); return c && c.body }
    const nav = (label) => qa('button.gmc-nav-item').find((b) => (b.textContent || '').includes(label))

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
    const saveChangesBtn = () => qa('button').find((b) => /^(保存更改|先补全模型|已保存)/.test((b.textContent || '').trim()))
    t('选供应商未选模型：全局保存禁用并说明原因', saveChangesBtn()?.disabled === true && (saveChangesBtn()?.textContent || '').trim() === '先补全模型' && text().includes('还有 1 项只选了供应商'), saveChangesBtn()?.textContent || '无保存按钮')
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
    await click(subTab('本地进程'))
    await act(async () => { await sleep(30) })

    // 本地进程是独立视图，每个进程一张可独立启停的卡。
    const runtimeItem = (label) => qa('.gmc-runtime-item').find((item) => (item.textContent || '').includes(label))
    const runtimeButton = (item, label) => item && [...item.querySelectorAll('button')].find((button) => (button.textContent || '').trim() === label)
    const runtimeText = (item) => (item && item.textContent) || ''
    const cardTitles = qa('.gmc-runtime-item').map((item) => (item.querySelector('.gmc-runtime-title strong')?.textContent || '').trim()).filter(Boolean)
    t('引擎页：本地进程台按名称展示 WHIRL / ComfyUI / Breeze TTS', ['WHIRL', 'ComfyUI', 'Breeze TTS'].every((x) => cardTitles.includes(x)), cardTitles.join(' | '))
    t('本地进程：顶部先给出运行数与按需启动策略', qa('.gmc-runtime-overview').length === 1 && ['正在运行', '启动策略', '空闲策略'].every((x) => text().includes(x)))
    t('本地进程：技术说明默认折叠，可按需展开', qa('.gmc-runtime-details').length === 5 && qa('.gmc-runtime-details').every((item) => !item.open && (item.querySelector('summary')?.textContent || '').includes('资源与说明')))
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
    await click(llamaBtn('启动'))
    t('引擎页：Llama 点启动后提示已就绪与用时', text().includes('Llama 已就绪（42s）'), text().slice(0, 300))
    t('引擎页：Llama 卡显示已就绪、served 档位与「宿主托管」', /· 8124 · 已就绪（qwen35）/.test(llamaText()) && (llamaText().match(/宿主托管/g) || []).length === 1, llamaText().slice(-300))
    t('引擎页：Llama 卡的提示说了换档规矩、两档思考语义与 qwen4 独跑内存', llamaText().includes('换档位要先停止再启动') && llamaText().includes('qwen35 缺省不思考') && llamaText().includes('qwen4 无限制版思考原生') && llamaText().includes('跑它之前先停掉 WHIRL'), llamaText().slice(-500))
    await click(llamaBtn('停止'))
    t('引擎页：Llama 点停止后回到「未运行」', text().includes('Llama 已停止') && /· 8124 · 未运行/.test(llamaText()), llamaText().slice(-300))
    t('引擎页：strata 提示不再捎带 llama（llama 已有自己的托管卡）', !text().includes('strata/llama'), text().slice(-200))
    await click(subTab('连接与凭据'))
    await act(async () => { await sleep(30) })
    await click(qa('.gmc-engine-list-item').find((item) => (item.textContent || '').includes('MiMo 云端')))
    await act(async () => { await sleep(20) })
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
