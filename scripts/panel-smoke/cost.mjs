// cost.mjs — 造价面板冒烟：经门卫挂出真面板，五个页签带数据渲染、项目切换、
// 取费编辑（小数输入草稿）、清单项展开、定额删除的强制入口、产物页签、空页兜底。
// 造价面的 HTTP 回包是 {ok, 字段…} 平铺（不走 {ok,value} 信封）。
const API = '/gaea/api'
const ok = (fields) => ({ body: { ok: true, ...fields } })

const project = (id, name) => ({
  id, name, fileName: `p${id}.xlsx`, source: 'xlsx', location: '杭州', duration: '365 天', pricing: '清单计价',
  specialty: '建筑工程', region: '浙江', pricePeriod: '2026-11',
  managementRate: 0.15, regulatoryRate: 0.05, profitRate: 0.07, taxRate: 0.09, profitIncludesRegulatory: true,
  controlPrice: 1200000, itemCount: 2, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-12T02:00:00Z',
})
const item = (id, projectId, code, title, quantity, listPrice, quotaCode) => ({
  id, projectId, code, title, unit: 'm2', division: '建筑工程', quantity, feature: '', priceOverride: 0, listPrice,
  sort: id, specialty: '建筑工程', ...(quotaCode ? { quotaCode } : {}),
})
const quota = (id, code, title, extra = {}) => ({
  id, code, title, specialty: '建筑工程', chapter: '第一章', region: '浙江', unit: '100m2',
  baseLabor: 1200.5, baseMaterial: 3400.25, baseMachine: 300, source: '企业定额', priceDate: '2026-11',
  usageCount: 2, createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-10T02:00:00Z', ...extra,
})
const resource = (id, code, title) => ({
  id, code, kind: '材料', title, spec: '常规', unit: 't', basePrice: 3800, currentPrice: 3950.5, categoryPath: '材料/钢材',
  source: '信息价', supplier: '杭州钢材市场', region: '浙江', priceDate: '2026-11-01', priceType: '含税', validUntil: '2026-12-31',
  lossRate: 0.02, note: '', tags: ['主材'], status: '在用', createdAt: '2026-12-01T02:00:00Z', updatedAt: '2026-12-11T02:00:00Z',
})
const compose = () => ({
  laborFee: 1200.5, materialFee: 3400.25, machineFee: 300, outsourcedFee: 0, otherFee: 0, subtotal: 4900.75, compositePrice: 4900.75, zeroLines: 0,
  lines: [{ code: 'R001', title: '综合工日', unit: '工日', quantity: 0.1, price: 12005, amount: 1200.5 }],
  warnings: [],
})

const GAPI = '/api/gaea-sidepanel'
const artifact = (path, kind, zone = '') => ({ path, abs: `C:\\proj\\${path.replaceAll('/', '\\')}`, name: path.split('/').pop(), bytes: 20480, mtime: 1767300120, kind, zone })
const ARTIFACTS = [artifact('交付/投标报价表.xlsx', 'sheet', '交付'), artifact('成果说明.docx', 'doc'), artifact('效果图/立面.png', 'image'), artifact('资料.zip', 'archive')]

export default {
  id: 'gaea-cost',
  gate: { preset: 'cost', sessionId: 's-cost' , gateId: 'cost-db-gate' },
  respond(route, body, state, q) {
    // 「产物」页签走 gaea-sidepanel 宿主半边的路由（清单 GET / 打开 POST / 登记面 GET）
    if (route === GAPI + '/artifacts') {
      if (body && typeof body === 'object') return ok({ action: body.action })
      return ok({ root: 'C:\\proj', files: ARTIFACTS, truncated: false })
    }
    if (route === GAPI + '/artifacts/meta') {
      state.costRegistry = state.costRegistry || { '交付/投标报价表.xlsx': { status: 'confirmed', at: '2026-12-15T12:00:00.000+08:00', versionAt: 1767300120, versionHash: '' } }
      return ok({
        registry: state.costRegistry,
        versions: { '交付/投标报价表.xlsx': [{ at: 1767300120, bytes: 20480, hash: 'abcd1234', src: 'observe' }, { at: 1767280000, bytes: 18944, hash: '1111aaaa', src: 'observe' }] },
        journal: { available: true, reason: '', cards: [{ id: 'ev-c1', at: '2026-12-15T12:30:00.000+08:00', tool: 'xlsx_apply', action: 'apply', target: 'C:\\proj\\交付\\投标报价表.xlsx', path: '交付/投标报价表.xlsx', fileHash: '0123456789abcdef0123456789abcdef', restorable: true, failReason: '', actor: 'session', hasBaseline: true }] },
      })
    }
    if (route === GAPI + '/artifacts/status') {
      state.costRegistry = state.costRegistry || { '交付/投标报价表.xlsx': { status: 'confirmed', at: 'x', versionAt: 1767300120, versionHash: '' } }
      if (body.status === 'open') delete state.costRegistry[body.path]
      else state.costRegistry[body.path] = { status: body.status, at: '2026-12-15T13:00:00.000+08:00', versionAt: 1767300120, versionHash: '' }
      state.costMarks = [...(state.costMarks || []), body]
      return ok({ status: body.status, path: body.path, registry: state.costRegistry })
    }
    if (route === GAPI + '/artifacts/zip') { state.costZips = body; return ok({ name: 'gaea-会话产物-20261215-130000.zip', rel: '.gaea/exports/gaea-会话产物-20261215-130000.zip', abs: 'C:\\proj\\.gaea\\exports\\x.zip', entries: body.paths.length, bytes: 456789, skipped: 0 }) }
    if (!route.startsWith(API)) return
    const path = route.slice(API.length)
    state.projects = state.projects || [project(1, '滨江安置房一期'), project(2, '城北学校改扩建')]
    if (path === '/projects') return ok({ projects: state.projects })
    if (path === '/quotas') {
      const items = [quota(11, 'A1-1', '挖基础土方'), quota(12, 'A1-2', '回填土夯实', { usageCount: 0 })]
      return ok({ quotas: state.emptyQuotas ? { total: 0, offset: 0, hasMore: false, items: null } : { items, total: 25, offset: Number(q.offset) || 0, hasMore: false } })
    }
    if (path === '/resources') {
      const items = [resource(21, 'C0101', '螺纹钢 HRB400 Φ20'), resource(22, 'C0102', '商品混凝土 C30')]
      return ok({ resources: state.emptyResources ? { total: 0, offset: 0, hasMore: false, items: null } : { items, total: 2, offset: 0, hasMore: false } })
    }
    if (path === '/project') {
      const id = Number(q.id)
      return ok({
        project: state.projects.find((p) => p.id === id) || project(1, 'x'),
        items: [item(id * 10 + 1, id, '010101001', '平整场地', 500, 2.35, ''), item(id * 10 + 2, id, '010101002', '挖基础土方', 120.5, 38.6, 'A1-1')],
      })
    }
    if (path === '/summary') return ok({ text: '人材机直接费: 5423.55\n含税合计: 6521.41\n企业管理费: 813.53\n增值税: 536.64' })
    if (path === '/dicts') return ok({ dicts: { specialty: [{ id: 1, kind: 'specialty', name: '建筑工程' }], region: [{ id: 2, kind: 'region', name: '浙江' }] } })
    if (path === '/quota') {
      const code = q.code
      return ok({ quota: quota(11, code, code === 'A1-1' ? '挖基础土方' : '回填土夯实'), compose: state.composeNull ? null : compose() })
    }
    if (path === '/quota/usage') return ok({ usage: q.code === 'A1-1' ? [{ id: 1, code: '010101002', title: '挖基础土方', owner: '滨江安置房一期', unit: 'm3', quantity: 120.5 }] : null })
    if (path === '/quota/delete') {
      state.quotaDeletes = [...(state.quotaDeletes || []), body]
      if (!body.force && body.code === 'A1-1') {
        return { status: 409, body: { ok: false, error: '定额仍被清单引用', referenced: true, usage: [{ code: '010101002', title: '挖基础土方', owner: '滨江安置房一期' }] } }
      }
      return ok({})
    }
    if (path === '/rates/save') { state.ratesSaved = body; return ok({}) }
    if (path === '/resource') return ok({ resource: resource(Number(q.id) === 22 ? 22 : 21, 'C0101', '螺纹钢 HRB400 Φ20') })
    if (path === '/resource/prices') return ok({ prices: [{ id: 1, resourceId: 21, price: 3950.5, period: '2026-11', region: '浙江', priceType: '含税', source: '信息价', fetchedAt: '2026-11-01T02:00:00Z', note: '' }] })
    if (path === '/resource/usage') return ok({ usage: [{ id: 2, code: 'A1-2', title: '回填土夯实', owner: '企业定额', unit: 't', quantity: 0.4 }] })
    if (path === '/logs') {
      return ok({ entries: state.emptyLogs ? null : [{ ts: '2026-12-13T02:00:00Z', transport: 'mcp', tool: 'save_items', action: 'add', durMs: 12, ok: true }, { ts: '2026-12-13T02:01:00Z', transport: 'http', tool: 'POST /api/rates/save', durMs: 5, ok: false, err: 'boom' }] })
    }
    return
  },
  async steps(ctx) {
    const { t, click, setValue, qa, text, calls, state, act, sleep } = ctx
    const tab = (label) => qa('[role="tab"]').find((b) => (b.textContent || '').includes(label))
    const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    const rowOf = (label) => qa('button, [role="button"], [role="row"], tr').find((el) => (el.textContent || '').includes(label))

    await act(async () => { await sleep(120) })
    t('项目页签：标题与五个页签在（含「产物」）', text().includes('造价数据库') && qa('[role="tab"]').length === 5, qa('[role="tab"]').map((b) => b.textContent).join(' | '))
    t('项目页签：自动选中首个项目并出摘要', text().includes('滨江安置房一期') && text().includes('项目现算'), text().slice(text().indexOf('造价数据库'), text().indexOf('造价数据库') + 300))
    t('取费条：不出现 NaN/undefined', !text().includes('NaN') && !text().includes('undefined'), (text().match(/.{20}(NaN|undefined).{20}/) || [''])[0])

    // 取费编辑：受控数字输入按文本草稿走，能打进小数点
    await click(btn('编辑取费'))
    const rateInput = (label) => {
      const field = qa('label.gcl-field').find((el) => ((el.querySelector('.gcl-field-label') || {}).textContent || '').includes(label))
      return field ? field.querySelector('input') : undefined
    }
    t('取费编辑：出现五个输入框', qa('input.gcl-input').length >= 5, qa('input.gcl-input').length)
    await setValue(rateInput('管理费率'), '12.')
    await setValue(rateInput('管理费率'), '12.5')
    t('取费编辑：小数点打得进去（12.5）', rateInput('管理费率') && rateInput('管理费率').value === '12.5', rateInput('管理费率') && rateInput('管理费率').value)
    await setValue(rateInput('利润率'), '-3')
    await click(btn('保存取费'))
    t('取费编辑：负数被前端校验拦下，不发保存请求', !state.ratesSaved && /不小于 0/.test(text()), state.ratesSaved ? JSON.stringify(state.ratesSaved) : (text().match(/.{0,20}(不小于|须是).{0,40}/) || ['（无校验文案）'])[0])
    await setValue(rateInput('利润率'), '7')
    await click(btn('保存取费'))
    t('取费编辑：合法值保存，提交的是数值', state.ratesSaved && state.ratesSaved.management_rate === 0.125 && state.ratesSaved.profit_rate === 0.07, JSON.stringify(state.ratesSaved))
    if (btn('收起编辑')) await click(btn('收起编辑')) // 保存成功后编辑态自动收起

    // 清单项展开（此前点开即崩：图标未导入）
    t('清单里有「挖基础土方」一行', text().includes('挖基础土方'))
    await click(rowOf('挖基础土方'))
    t('清单项分析：展开不崩且出现挂接定额', text().includes('清单项分析') && text().includes('A1-1'), text().slice(text().indexOf('清单项分析') - 60, text().indexOf('清单项分析') + 400))

    // 切项目：详情跟着换
    await click(rowOf('城北学校改扩建'))
    t('切项目：详情标题跟着换', qa('h2').some((h) => (h.textContent || '').includes('城北学校改扩建')), qa('h2').map((h) => h.textContent).join(' | '))

    // 企业定额页签
    await click(tab('企业定额'))
    await act(async () => { await sleep(80) })
    t('定额页签：两条定额在', text().includes('挖基础土方') && text().includes('回填土夯实'))
    await click(rowOf('回填土夯实'))
    t('定额详情：含量分析与综合单价在', text().includes('综合单价') || text().includes('含量'), '')
    state.composeNull = true
    await click(rowOf('挖基础土方'))
    t('定额详情：compose 为 null 不崩', !text().includes('NaN') && (text().includes('含量') || text().includes('组成')), (text().match(/.{30}NaN.{30}/) || [''])[0])
    state.composeNull = false

    // 删除定额：服务端回「仍被引用」时出现强制入口
    const delBtn = qa('button').find((b) => /^删除/.test((b.textContent || '').trim()) && !/取消/.test(b.textContent))
    t('定额详情有删除入口', !!delBtn, qa('button').map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 40).join(' | '))
    if (delBtn) {
      await click(delBtn)
      await click(btn('删除定额'))
      t('删除被引用定额：回执列出引用处并给「强制删除」入口', text().includes('强制删除并解除挂接') && text().includes('挖基础土方'), text().slice(-400))
      const quotaDeletes = state.quotaDeletes || []
      t('首次删除不带 force', quotaDeletes.length === 1 && quotaDeletes[0].force === false && quotaDeletes[0].code === 'A1-1', JSON.stringify(quotaDeletes))
      await click(btn('强制删除并解除挂接'))
      t('强制删除带 force=true', (state.quotaDeletes || []).some((x) => x.force === true), JSON.stringify(state.quotaDeletes))
    }

    // 工料机页签
    await click(tab('工料机'))
    await act(async () => { await sleep(80) })
    t('工料机页签：两条资源在', text().includes('螺纹钢 HRB400 Φ20') && text().includes('商品混凝土 C30'))
    await click(rowOf('商品混凝土 C30'))
    t('资源详情：价格与引用处在', text().includes('螺纹钢 HRB400') && (text().includes('调价') || text().includes('价格')), '')

    // 产物页签（当前会话工作区的产出文件）
    await click(tab('产物'))
    await act(async () => { await sleep(80) })
    t('产物页签：本会话工作区的产出列出（文档/表格/图片/压缩包）', qa('.gar-row').length === 4 && text().includes('投标报价表.xlsx') && text().includes('成果说明.docx'), qa('.gar-row').length + ' ' + text().slice(text().indexOf('产物') , text().indexOf('产物') + 200))
    t('产物页签：交付区文件带标', !!qa('.gar-badge')[0] && (qa('.gar-badge')[0].textContent || '') === '交付', '')
    await click(qa('.gar-chip').find((b) => (b.textContent || '').trim() === '表格'))
    t('产物页签：按类型筛选', qa('.gar-row').length === 1, String(qa('.gar-row').length))
    await click(qa('.gar-name button')[0])
    t('产物页签：预览交给右栏文件查看器（会话文件地址）', (state.sidebarOpens || []).some((o) => typeof o.address === 'string' && o.address.startsWith('dsh-resource://file/session/s-cost/') && o.address.includes(encodeURIComponent('交付'))), JSON.stringify(state.sidebarOpens))
    const openTool = qa('.gar-tool').find((b) => b.getAttribute('aria-label') === '打开')
    await click(openTool)
    t('产物页签：用默认程序打开走宿主路由', calls.some((c) => c.route === GAPI + '/artifacts' && c.method === 'POST' && c.body.action === 'open'), JSON.stringify(calls.filter((c) => c.route === GAPI + '/artifacts').map((c) => [c.method, c.body])))

    // 产物页签·四件（验收标记 / 版本时间线 / 打包下载 / 证据卡回滚——登记面路由同上）
    await click(qa('.gar-chip').find((b) => (b.textContent || '').trim() === '全部'))
    t('产物页签·四件：验收徽标/汇总/vN 徽标在', qa('.gar-badge.is-ok').length === 1 && text().includes('已验收 1/4') && text().includes('v2'), qa('.gar-badge').map((b) => b.textContent).join('|'))
    const costBtn = (label) => qa('button').find((b) => b.getAttribute('aria-label') === label)
    await click(costBtn('版本时间线'))
    t('产物页签·四件：时间线展开（2 登记版 + 1 证据卡），可恢复卡带按钮', qa('.gar-vrow').length === 3 && !!qa('.gar-vrestore').find((b) => !b.disabled), '')
    const markBtn = qa('.gar-tool').find((b) => b.getAttribute('aria-label') === '要求修改')
    await click(markBtn)
    t('产物页签·四件：要求修改落 status 路由并出徽标', (state.costMarks || []).some((m) => m.status === 'redo' && m.path === '交付/投标报价表.xlsx') && !!qa('.gar-badge.is-redo').length, JSON.stringify(state.costMarks))
    await click(costBtn('证据卡'))
    t('产物页签·四件：证据卡区列出，可恢复卡带按钮', qa('.gar-ccard').length >= 1 && !!qa('.gar-ccard .gar-vrestore').find((b) => !b.disabled), '')
    await click(costBtn('打包下载'))
    t('产物页签·四件：打包走 zip 路由（带可见清单全部路径）', !!state.costZips && state.costZips.paths.length === 4 && text().includes('已打包 4 个文件'), JSON.stringify(state.costZips))

    // 运维日志页签
    await click(tab('运维日志'))
    await act(async () => { await sleep(80) })
    t('运维日志：两条记录在（含失败态）', text().includes('save_items') && text().includes('boom'), '')
    state.emptyLogs = true
    state.emptyQuotas = true
    state.emptyResources = true
    await click(btn('刷新'))
    await act(async () => { await sleep(120) })
    t('空数据（null 列表）：不崩且不出现 NaN', !text().includes('NaN'), (text().match(/.{30}NaN.{30}/) || [''])[0])
  },
}
