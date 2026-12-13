// modelcenter.mjs — 模型中心面板冒烟：绑定页（选供应商未选模型不提交）、引擎页
//（MiMo 有 Key 入口、空输入不可存 Key、存 Key 失败不清输入框、测试失败后卡片刷新）。
const ROUTE = '/api/gaea-modelcenter'

const BOARDS = [{ board: '造价', preset: 'cost' }, { board: '方案', preset: 'proposal' }, { board: '文学', preset: 'wenxue' }]
const PROVIDERS = [
  { id: 'glm', name: 'GLM (智谱)', models: [{ id: 'glm-5.3', label: 'GLM-5.3' }, { id: 'glm-5.4', label: 'GLM-5.4' }] },
  { id: 'deepseek', name: 'DeepSeek', models: [{ id: 'deepseek-v4-pro' }] },
]
const engine = (id, type, label, extra = {}) => ({
  id, name: label, type, label, baseUrl: 'https://example.invalid/v1', enabled: true, defaultModel: '', models: [],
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
    if (ep === 'getBindings') return { value: { bindings: state.bindings, defaultModel: { provider: 'deepseek', model: 'deepseek-v4-pro' }, boards: BOARDS } }
    if (ep === 'getModels') return { value: { providers: PROVIDERS } }
    if (ep === 'listEngines') {
      return { value: { engines: [engine('mimo', 'mimo', 'MiMo 云端', { status: state.mimoStatus }), engine('herdsman', 'herdsman', 'Herdsman 本地', { isLocal: true })] } }
    }
    if (ep === 'listKeys') return { value: { keys: { mimo: !state.mimoKeyCleared, deepseek: true } } }
    if (ep === 'listCapabilities') return { value: { capabilities: { image: { engine: 'comfyui', model: 'krea2' } }, names: ['image', 'vision'] } }
    if (ep === 'setBindings') { state.setBindings = body.payload.bindings; return { value: { ok: true } } }
    if (ep === 'setKey') { state.setKeyPayloads = [...(state.setKeyPayloads || []), body.payload]; if (state.failSetKey) return { ok: false, error: { code: 'internal', message: '宿主凭据服务不可用' } }; if (!body.payload.key) state.mimoKeyCleared = true; return { value: { ok: true } } }
    if (ep === 'testEngine') { state.mimoStatus = { connected: false, latencyMs: 0, lastChecked: '2026-12-13T02:05:00.000Z', error: 'HTTP 401 unauthorized' }; return { ok: false, error: { code: 'internal', message: 'HTTP 401' } } }
    if (ep === 'probeLocal') return { value: { local: [] } }
    if (ep === 'whirlStatus' || ep === 'comfyStatus') return { value: { ok: true, ready: false, running: false, owned: false, profiles: [], paths: {} } }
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

    // 选了供应商没选模型：行内「应用」禁用 + 提示；别行「应用」不会把它当删除提交
    // 每行三个原生下拉：供应商 / 模型 / 推理档；行序 = boards 序（cost、proposal、wenxue）
    const rowSel = (row, k) => qa('select')[row * 3 + k]
    const costSelect = rowSel(0, 0)
    t('造价行有供应商下拉', !!costSelect && [...costSelect.options].some((o) => o.value === 'glm'))
    await setSelect(costSelect, 'glm')
    t('选供应商未选模型：出现提示', text().includes('选了供应商后还需选模型'), text().slice(0, 200))
    const applyBtns = () => qa('button').filter((b) => (b.textContent || '').trim() === '应用')
    t('选供应商未选模型：本行「应用」禁用', applyBtns().length >= 1 && applyBtns()[0].disabled === true, applyBtns().map((b) => b.disabled).join(','))
    // 文学行有原绑定（glm/glm-5.3）：把它改成选了供应商未选模型——应用别行时它必须原样保留
    await setSelect(rowSel(2, 0), 'deepseek')
    t('文学行同样出现提示且应用禁用', text().includes('选了供应商后还需选模型') && applyBtns()[2].disabled === true)
    // 方案行：选 deepseek + 模型后应用
    await setSelect(rowSel(1, 0), 'deepseek')
    await setSelect(rowSel(1, 1), 'deepseek-v4-pro')
    await click(applyBtns()[1])
    t('别行应用：setBindings 提交了方案行', !!state.setBindings && state.setBindings.proposal && state.setBindings.proposal.model === 'deepseek-v4-pro', JSON.stringify(state.setBindings))
    t('别行应用：造价行（选了供应商未选模型）没有被当删除提交——这里它本无绑定，键不应凭空出现', !state.setBindings.cost)
    t('别行应用：文学行原绑定保留', state.setBindings.wenxue && state.setBindings.wenxue.model === 'glm-5.3')
    t('别行应用：文学行（选了供应商未选模型）没被改写也没被删——原绑定原样提交', state.setBindings.wenxue.provider === 'glm' && state.setBindings.wenxue.model === 'glm-5.3', JSON.stringify(state.setBindings.wenxue))
    t('回执提示有一行未提交', text().includes('1 行选了供应商未选模型，未提交（原绑定保留）'))

    // 引擎页
    await click(nav('引擎管理'))
    await act(async () => { await sleep(60) })
    t('引擎页：MiMo 卡在', text().includes('MiMo 云端'))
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
