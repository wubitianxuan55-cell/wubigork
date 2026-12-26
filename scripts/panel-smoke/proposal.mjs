// proposal.mjs — 方案面板冒烟：经门卫挂出真面板，列表/大纲/正文阅读带数据渲染、
// 编辑方案信息清空摘要时带 clear 数组、删除对话框如实写不可恢复、null 列表不崩。
// --variant=launch：改挂 main 槽的启动器 ProposalLaunch，验启动看门狗（同造价面板）。
const API = '/gaea/papi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
// launch 变体不进门卫（挂 main = ProposalLaunch）；12s 看门狗压成 600ms（真钟等不起）
const LAUNCH_VARIANT = process.argv.some((a) => a.startsWith('--variant=launch'))
const proposal = (id, name, title) => ({
  ID: id, Name: name, Title: title, ProjectType: '市政道路', Year: '2026', Source: 'pdf', Workspace: `C:\\AI\\proposals\\${name}`,
  Status: 'ready', Summary: `${title} 的方案摘要`, SourceFile: `${name}.pdf`, IngestLine: 1, IngestHash: 'abc', CreatedAt: '2026-12-01T02:00:00Z', UpdatedAt: '2026-12-12T02:00:00Z',
  Sections: 2, Chars: 2400, IndexDone: 2, IndexTotal: 2,
})
const section = (id, parentId, level, seq, title, chars) => ({ ID: id, ParentID: parentId, Level: level, Seq: seq, Title: title, TitlePath: `第一章 / ${title}`, Body: '', SrcLine: 10, Chars: chars })

export default {
  id: 'gaea-proposal',
  gate: LAUNCH_VARIANT ? undefined : { preset: 'proposal', sessionId: 's-pl' , gateId: 'proposal-db-gate' },
  // 长钟压缩：setTimeout ≥5s 一律压到 600ms（启动看门狗 12s → 600ms），短钟照旧
  stubs: (React) => {
    const win = globalThis.window
    if (win && !win.__gplLongTimerCompressed) {
      win.__gplLongTimerCompressed = true
      const real = win.setTimeout.bind(win)
      win.setTimeout = (fn, ms, ...rest) => real(fn, typeof ms === 'number' && ms >= 5000 ? 600 : ms, ...rest)
    }
    return {}
  },
  // 启动器的 uiWorkspace 替身（真实客户端经 ctx.get('uiWorkspace') 拿到它）：
  // startSession 的节奏由 steps 往 state 里放闸指挥——首单 startGate、重试单 nextGate，
  // 都由 steps 决定何时回包（launch 变体）；不设闸就是立即成功
  uiWorkspace: (state) => ({
    workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-proposal', title: '方案', path: 'C:/w/方案' }] }) } },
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
    state.list = state.list || [proposal(1, 'binjiang-road', '滨江道路改造方案'), proposal(2, 'chengbei-school', '城北学校方案')]
    if (path === '/proposals') return ok({ proposals: state.empty ? null : state.list })
    if (path === '/index-status') return ok({ status: { vecDone: 2, vecTotal: 2, orphanFts: 0, missingFts: 0, staleFts: 0, missingChunks: 0, staleChunks: 0, model: 'embed-x' } })
    if (path === '/outline') return ok({ sections: state.emptyOutline ? null : [section(101, 0, 1, 1, '第一章 总体思路', 1200), section(102, 101, 2, 1, '1.1 建设背景', 700), section(103, 0, 1, 2, '第二章 投资估算', 500)] })
    if (path === '/twins') return ok({ twins: null })
    if (path === '/section') {
      const s = section(Number(q.id), 0, 1, 1, '建设背景', 700)
      return ok({ read: { Proposal: state.list[0], Section: s, Text: '# 建设背景\n\n项目位于滨江路东段，现状路面破损。', Total: 30, Offset: 0, HasMore: false, Children: null } })
    }
    if (path === '/meta/update') {
      state.metaUpdates = [...(state.metaUpdates || []), body]
      const target = state.list.find((p) => p.Name === body.name)
      if (target) { target.Title = body.title; target.ProjectType = body.project_type; target.Year = body.year; target.Summary = body.summary; target.Workspace = body.workspace }
      return ok({ proposal: target || state.list[0] })
    }
    if (path === '/logs') return ok({ entries: [{ ts: '2026-12-13T02:00:00Z', transport: 'mcp', tool: 'proposal_search', action: '', durMs: 9, ok: true }] })
    return
  },
  async steps(ctx) {
    const { t, click, setValue, qa, text, calls, state, act, sleep } = ctx
    const btn = (label) => qa('button').find((b) => (b.textContent || '').trim() === label)
    const byAria = (part) => qa('button').find((b) => (b.getAttribute('aria-label') || '').includes(part))
    const byTitle = (part) => qa('button').find((b) => (b.getAttribute('title') || '').includes(part))

    await act(async () => { await sleep(120) })
    t('方案列表：两条方案在', text().includes('滨江道路改造方案') && text().includes('城北学校方案'), '')
    t('索引状态：不出 NaN', !text().includes('NaN'), (text().match(/.{20}NaN.{20}/) || [''])[0])

    const row = qa('button, [role="button"], [role="row"], tr, li').find((el) => (el.textContent || '').includes('滨江道路改造方案') && el.tagName !== 'BODY')
    if (row) await click(row)
    t('大纲：章节标题在', text().includes('第一章 总体思路') && text().includes('1.1 建设背景'), '')
    const node = qa('button, [role="button"], [role="treeitem"], li').find((el) => (el.textContent || '').includes('1.1 建设背景') && el.tagName !== 'BODY')
    if (node) await click(node)
    t('正文阅读：点章节即发正文读取（正文经 Markdown 组件渲染，stub 不出文本）', calls.some((c) => c.route === API + '/section'), calls.map((c) => c.route).filter((r) => r.includes('/section')).join(','))
    t('twins 为 null：不崩', !text().includes('NaN'), '')

    // 编辑方案信息：清空摘要后保存，请求里要带 clear（否则空值被当成「不改」）
    const editBtn = byAria('编辑方案 滨江道路改造方案') || byTitle('编辑方案信息')
    t('有「编辑方案信息」入口', !!editBtn, qa('button').map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(Boolean).slice(0, 20).join(' | '))
    if (editBtn) {
      await click(editBtn)
      const fields = qa('.gpl-input')
      const summary = qa('textarea.gpl-textarea')[0]
      t('编辑对话框：四个输入 + 摘要框', fields.length === 4 && !!summary, `${fields.length}/${!!summary}`)
      await setValue(summary, '')
      await setValue(fields[0], '滨江道路改造方案（修订）')
      await click(btn('保存'))
      const sent = (state.metaUpdates || [])[0]
      t('保存：标题更新、摘要清空且带 clear:[summary]', !!sent && sent.title === '滨江道路改造方案（修订）' && sent.summary === '' && Array.isArray(sent.clear) && sent.clear.includes('summary'), JSON.stringify(sent))
      t('保存后列表标题刷新', text().includes('滨江道路改造方案（修订）'), '')
    }

    // 删除对话框：如实写不可恢复
    const delBtn = byAria('删除方案') || qa('button').find((b) => /删除/.test(b.getAttribute('title') || ''))
    t('有删除入口', !!delBtn, '')
    if (delBtn) {
      await click(delBtn)
      t('删除确认框写明不可恢复', text().includes('不可恢复'), (text().match(/.{0,30}(删除|不可恢复).{0,50}/) || [''])[0])
      const cancel = btn('取消')
      if (cancel) await click(cancel)
    }

    const tabBtn = (label) => qa('[role="tab"]').find((b) => (b.textContent || '').includes(label))
    t('产物页签已移除，方案面板只保留业务库功能', !tabBtn('产物') && !qa('.gar-row').length && !text().includes('验收'))

    // null 列表
    state.empty = true
    state.emptyOutline = true
    const refresh = btn('刷新') || byTitle('刷新')
    if (refresh) await click(refresh)
    await act(async () => { await sleep(120) })
    t('方案清单为 null：不崩', !text().includes('NaN'), (text().match(/.{20}NaN.{20}/) || [''])[0])
  },

  // launch 变体（--variant=launch，gate 退出、改挂 main 槽的 ProposalLaunch）：验启动
  // 看门狗两处修复（2026-12-26 审计，同造价面板）——慢成功不误报、重试重新武装兜底。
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
        const failFace = () => text().includes('没能打开方案新会话')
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
