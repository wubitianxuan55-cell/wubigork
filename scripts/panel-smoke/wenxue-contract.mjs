// wenxue-contract.mjs — 设置面板「文学写作契约」节的面板冒烟（2026-12-26）。
// 挂的是 settings.section 槽里 gaea-wenxue-contract 那个组件：读默认两段 → 改文本 →
// 保存（PUT /gaea/wapi/contract）→ 服务端回值回填 → 恢复本段默认（PUT {reset}）。
const API = '/gaea/wapi'
const DEFAULTS = {
  grading: '【内容分级与恒守线】默认分级段（冒烟）',
  contract: '默认写作契约（冒烟）',
}

function snapshot(state) {
  return {
    ok: true,
    grading: state.grading,
    contract: state.contract,
    defaults: { grading: DEFAULTS.grading, contract: DEFAULTS.contract },
    overridden: { ...state.overridden },
  }
}

export default {
  id: 'gaea-wenxue',
  pick(registered) {
    const entry = registered.find((r) => r.name === 'settings.section' && r.id === 'gaea-wenxue-contract')
    return entry ? { Comp: entry.Comp, props: {} } : {}
  },
  respond(route, body, state) {
    if (route !== API + '/contract') return undefined
    if (!state.contractTitle) {
      state.contractTitle = true
      state.grading = DEFAULTS.grading
      state.contract = DEFAULTS.contract
      state.overridden = { grading: false, contract: false }
    }
    if (body && typeof body === 'object' && body.reset !== undefined) {
      if (body.reset === 'grading' || body.reset === 'all') {
        state.grading = DEFAULTS.grading
        state.overridden.grading = false
      }
      if (body.reset === 'contract' || body.reset === 'all') {
        state.contract = DEFAULTS.contract
        state.overridden.contract = false
      }
      return { body: snapshot(state) }
    }
    if (body && typeof body === 'object' && (typeof body.grading === 'string' || typeof body.contract === 'string')) {
      const grading = String(body.grading || '').trim()
      const contract = String(body.contract || '').trim()
      if (grading && contract) {
        state.grading = grading.startsWith('【内容分级与恒守线】') ? grading : '【内容分级与恒守线】' + grading
        state.contract = contract
        state.overridden = { grading: true, contract: true }
      }
      return { body: snapshot(state) }
    }
    return { body: snapshot(state) }
  },
  async steps(ctx) {
    const { t, click, setValue, qa, text, calls, state, act, sleep } = ctx
    await act(async () => { await sleep(80) })

    const reg = state.registered.find((r) => r.name === 'settings.section' && r.id === 'gaea-wenxue-contract')
    t('设置节已注册：settings.section / id / label', !!reg && reg.label === '文学写作契约', JSON.stringify(reg || null))
    t('组件已挂载（标题 + 两个输入框）', text().includes('文学写作契约') && qa('textarea').length === 2, qa('textarea').length)

    let areas = qa('textarea')
    t('初始：两个输入框取到默认两段', areas[0] && areas[0].value === DEFAULTS.grading && areas[1] && areas[1].value === DEFAULTS.contract,
      JSON.stringify(areas.map((a) => a.value)))
    t('初始徽标=默认', text().includes('默认') && !text().includes('已自定义'), text().slice(0, 160))

    const saveBtn = () => qa('button').find((b) => (b.textContent || '').trim() === '保存')
    t('未改动时保存按钮禁用', !!saveBtn() && saveBtn().disabled === true, saveBtn() && saveBtn().outerHTML.slice(0, 120))

    await setValue(areas[0], '新的分级段（冒烟）')
    await setValue(areas[1], '新的写作契约（冒烟）')
    await act(async () => { await sleep(20) })
    t('改动后保存按钮可用', !!saveBtn() && saveBtn().disabled === false)

    await click(saveBtn())
    await act(async () => { await sleep(40) })
    const put = calls.filter((c) => c.route === API + '/contract' && c.method === 'PUT').at(-1)
    t('保存：PUT /gaea/wapi/contract 带两段文本', !!put && put.body && put.body.grading === '新的分级段（冒烟）' && put.body.contract === '新的写作契约（冒烟）',
      JSON.stringify(put || null))
    areas = qa('textarea')
    t('保存回值：缺标题自动补【内容分级与恒守线】并回填', areas[0].value === '【内容分级与恒守线】新的分级段（冒烟）' && areas[1].value === '新的写作契约（冒烟）',
      JSON.stringify(areas.map((a) => a.value)))
    t('保存后徽标=已自定义 + 提示', text().includes('已自定义') && text().includes('已保存'), text().slice(0, 200))

    const resetButtons = qa('button').filter((b) => (b.textContent || '').includes('恢复本段默认'))
    t('两段各有一个恢复默认按钮（自定义后可用）', resetButtons.length === 2 && resetButtons.every((b) => b.disabled === false), resetButtons.length)
    await click(resetButtons[0])
    await act(async () => { await sleep(40) })
    const reset = calls.filter((c) => c.route === API + '/contract' && c.method === 'PUT').at(-1)
    t('恢复本段默认：PUT {reset:"grading"}', !!reset && reset.body && reset.body.reset === 'grading', JSON.stringify(reset || null))
    t('恢复后：分级段回默认、契约仍是自定义', qa('textarea')[0].value === DEFAULTS.grading && qa('textarea')[1].value === '新的写作契约（冒烟）',
      JSON.stringify(qa('textarea').map((a) => a.value)))
  },
}
