// cost.mjs — 造价面板冒烟：经门卫挂出真面板，五个页签带数据渲染、项目切换、
// 取费编辑（小数输入草稿）、清单项展开、定额删除的强制入口、官方产物收口、空页兜底、
// 加载更多的 busy/seq 守卫（双击只发一发、重查后旧分页响应不混列表）。
// --variant=launch：改挂 main 槽的启动器 CostLaunch，验启动看门狗（成功拆钟、重试重置）。
// 造价面的 HTTP 回包是 {ok, 字段…} 平铺（不走 {ok,value} 信封）。
const API = '/gaea/api'
const ok = (fields) => ({ body: { ok: true, ...fields } })
// launch 变体不进门卫（挂 main = CostLaunch）；12s 看门狗压成 600ms（真钟等不起）
const LAUNCH_VARIANT = process.argv.some((a) => a.startsWith('--variant=launch'))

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

export default {
  id: 'gaea-cost',
  gate: LAUNCH_VARIANT ? undefined : { preset: 'cost', sessionId: 's-cost' , gateId: 'cost-db-gate' },
  // 长钟压缩：组件里的 setTimeout ≥5s 一律压到 600ms（启动看门狗 12s → 600ms），
  // 短钟（320ms 回执条、去抖）照旧。挂 main 的 launch 变体与门卫运行都受益。
  stubs: (React) => {
    const win = globalThis.window
    if (win && !win.__gclLongTimerCompressed) {
      win.__gclLongTimerCompressed = true
      const real = win.setTimeout.bind(win)
      win.setTimeout = (fn, ms, ...rest) => real(fn, typeof ms === 'number' && ms >= 5000 ? 600 : ms, ...rest)
    }
    return {}
  },
  // 启动器的 uiWorkspace 替身（真实客户端经 ctx.get('uiWorkspace') 拿到它）：
  // startSession 的节奏由 steps 往 state 里放闸指挥——首单 startGate、重试单 nextGate，
  // 都由 steps 决定何时回包（launch 变体）；不设闸就是立即成功
  uiWorkspace: (state) => ({
    workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-cost', title: '造价', path: 'C:/w/造价' }] }) } },
    startSession: (workspaceId, opts) => {
      state.startSessionCalls = [...(state.startSessionCalls || []), { workspaceId, opts }]
      for (const key of ['startGate', 'nextGate']) {
        if (state[key]) { const gate = state[key]; state[key] = null; return gate }
      }
      return Promise.resolve({ ok: true })
    },
  }),
  respond(route, body, state, q) {
    if (!route.startsWith(API)) return
    const path = route.slice(API.length)
    state.projects = state.projects || [project(1, '滨江安置房一期'), project(2, '城北学校改扩建')]
    if (path === '/projects') return ok({ projects: state.projects })
    if (path === '/quotas') {
      const offset = Number(q.offset) || 0
      state.quotaOffsetLog = [...(state.quotaOffsetLog || []), offset]
      const pageBody = () => {
        if (state.emptyQuotas) return { quotas: { total: 0, offset: 0, hasMore: false, items: null } }
        // 分页假数据：每页 2 条共 6 条，给「加载更多不跳条」断言用；
        // state.quotaMore = 取之不尽模式（每页 2 条合成行、hasMore 恒真），给 busy/seq 守卫断言用
        if (state.quotaMore) {
          const items = [quota(100 + offset, 'Z' + (offset + 1), '合成定额' + (offset + 1)), quota(101 + offset, 'Z' + (offset + 2), '合成定额' + (offset + 2))]
          return { quotas: { items, total: 999, offset, hasMore: true } }
        }
        const all = [
          quota(11, 'A1-1', '挖基础土方'), quota(12, 'A1-2', '回填土夯实', { usageCount: 0 }),
          quota(13, 'A1-3', '打预制方桩'), quota(14, 'A1-4', '运余土'),
          quota(15, 'A1-5', '浇垫层'), quota(16, 'A1-6', '砌砖基础'),
        ]
        return { quotas: { items: all.slice(offset, offset + 2), total: 25, offset, hasMore: offset + 2 < all.length } }
      }
      // loadMore 在途闸：offset>0 的分页请求挂住等 steps 释放（权威重查 offset=0 不受闸）
      if (state.holdQuotaLoadMore && offset > 0 && state.holdQuotaPromise) return { wait: state.holdQuotaPromise, body: { ok: true, ...pageBody() } }
      return ok(pageBody())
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
    const { t, click, setValue, qa, text, state, act, sleep } = ctx
    const tab = (label) => qa('[role="tab"]').find((b) => (b.textContent || '').includes(label))
    const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    const rowOf = (label) => qa('button, [role="button"], [role="row"], tr').find((el) => (el.textContent || '').includes(label))

    await act(async () => { await sleep(120) })
    t('项目页签：标题与四个业务页签在（无自建产物）', text().includes('造价数据库') && qa('[role="tab"]').length === 4 && !tab('产物'), qa('[role="tab"]').map((b) => b.textContent).join(' | '))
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
    // 加载更多：offset 必须以「已加载条数」为准——旧实现把 page.offset（上一块起点）
    // 和累计条数加了两遍，第三页起跳条（2026-12-19 审计）
    await click(btn('加载更多定额'))
    await act(async () => { await sleep(80) })
    await click(btn('加载更多定额'))
    await act(async () => { await sleep(80) })
    t('加载更多：两次请求的 offset 等于已加载条数（2、4，不跳条）', (state.quotaOffsetLog || []).slice(-2).join(',') === '2,4', JSON.stringify(state.quotaOffsetLog))
    t('加载更多：六条定额全部在（无跳条/重复）', ['A1-3', 'A1-4', 'A1-5', 'A1-6'].every((c) => text().includes(c)), '')
    t('加载更多：取尽后按钮消失', !btn('加载更多定额'))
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

    // 加载更多的 busy/seq 守卫（2026-12-26 审计）：双击只发一发；重查后旧分页响应不混列表
    state.quotaMore = true
    state.quotaOffsetLog = []
    await click(btn('刷新'))
    await act(async () => { await sleep(150) })
    t('守卫前置：分页模式重置、加载更多在', !!btn('加载更多定额') && text().includes('合成定额1'), text().slice(-200))
    state.holdQuotaLoadMore = true
    state.holdQuotaPromise = new Promise((r) => { state.releaseQuotaPage = r })
    const moreBtn = btn('加载更多定额')
    await click(moreBtn)
    await click(moreBtn)
    // 账本里 offset=0 的行混着 loadStats 的概览请求，只数真正的分页请求（offset=2）
    t('双击加载更多：只发出一次分页请求（busy 位吞掉第二发）', state.quotaOffsetLog.filter((o) => o === 2).length === 1, state.quotaOffsetLog.join(','))
    state.releaseQuotaPage()
    await act(async () => { await sleep(120) })
    t('释放后那一页照常追加', text().includes('合成定额3'), text().slice(-200))
    state.holdQuotaPromise = new Promise((r) => { state.releaseQuotaPage2 = r })
    await click(btn('加载更多定额'))
    await click(btn('刷新'))
    await act(async () => { await sleep(150) })
    t('权威重查后列表回到首页两条', text().includes('合成定额2') && !text().includes('合成定额4'), state.quotaOffsetLog.join(','))
    state.releaseQuotaPage2()
    await act(async () => { await sleep(120) })
    t('旧 loadMore 响应不混入重查后的列表', !text().includes('合成定额6') && !text().includes('合成定额4') && text().includes('合成定额2'), text().slice(-300))
    state.holdQuotaLoadMore = false
    state.quotaMore = false

    // 工料机页签
    await click(tab('工料机'))
    await act(async () => { await sleep(80) })
    t('工料机页签：两条资源在', text().includes('螺纹钢 HRB400 Φ20') && text().includes('商品混凝土 C30'))
    await click(rowOf('商品混凝土 C30'))
    t('资源详情：价格与引用处在', text().includes('螺纹钢 HRB400') && (text().includes('调价') || text().includes('价格')), '')

    // 官方产物收口：自建产物页、验收账本、打包和回滚入口全部撤下。
    t('产物页签已移除，只剩业务库与日志', !tab('产物') && !qa('.gar-row').length && !text().includes('验收'))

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

  // launch 变体（--variant=launch，gate 退出、改挂 main 槽的 CostLaunch）：验启动
  // 看门狗两处修复（2026-12-26 审计）——① startSession 慢回的成功不再被 12s 兜底
  // 误报失败（成功信号拆钟并撤失败面）；② 重试重新武装兜底（挂死的下一单仍会在
  // 窗口过后再次露出失败面，不再靠 mount 期那只一次性老钟）。
  variants: {
    launch: {
      seedState: (() => {
        let release
        const gate = new Promise((r) => { release = r })
        return { startGate: gate, releaseStart: () => release() }
      })(),
      async steps(ctx) {
        const { t, click, qa, text, state, act, sleep } = ctx
        const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
        const failFace = () => text().includes('没能打开造价新会话')
        await act(async () => { await sleep(80) })
        t('启动器：startSession 已发起、兜底未到不误报', (state.startSessionCalls || []).length === 1 && !failFace(), JSON.stringify(state.startSessionCalls))
        await act(async () => { await sleep(700) })
        t('启动器：startSession 悬着时兜底露出失败面与重试', failFace() && !!btn('重试'), text().slice(0, 200))
        // 重试单走可闸的 nextGate：点重试先回启动面（乐观），挂着的第二单在窗口过后
        // 再次露出失败面（重试重新武装兜底），随后慢成功到达撤下失败面
        let releaseNext
        state.nextGate = new Promise((r) => { releaseNext = r })
        await click(btn('重试'))
        t('启动器：点重试发起第二单并回到启动面（乐观）', !failFace() && (state.startSessionCalls || []).length === 2, JSON.stringify(state.startSessionCalls))
        await act(async () => { await sleep(700) })
        t('启动器：重试重新武装兜底——挂着的第二单再次露出失败面', failFace() && !!btn('重试'), text().slice(0, 200))
        releaseNext()
        await act(async () => { await sleep(120) })
        t('启动器：慢成功到达后失败面撤下（成功信号拆看门狗）', !failFace(), text().slice(0, 200))
      },
    },
  },
}
