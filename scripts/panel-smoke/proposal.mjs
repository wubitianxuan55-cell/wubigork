// proposal.mjs — 方案面板冒烟：经门卫挂出真面板，列表/大纲/正文阅读带数据渲染、
// 编辑方案信息清空摘要时带 clear 数组、删除对话框如实写不可恢复、null 列表不崩。
const API = '/gaea/papi'
const ok = (fields) => ({ body: { ok: true, ...fields } })
const proposal = (id, name, title) => ({
  ID: id, Name: name, Title: title, ProjectType: '市政道路', Year: '2026', Source: 'pdf', Workspace: `C:\\AI\\proposals\\${name}`,
  Status: 'ready', Summary: `${title} 的方案摘要`, SourceFile: `${name}.pdf`, IngestLine: 1, IngestHash: 'abc', CreatedAt: '2026-12-01T02:00:00Z', UpdatedAt: '2026-12-12T02:00:00Z',
  Sections: 2, Chars: 2400, IndexDone: 2, IndexTotal: 2,
})
const section = (id, parentId, level, seq, title, chars) => ({ ID: id, ParentID: parentId, Level: level, Seq: seq, Title: title, TitlePath: `第一章 / ${title}`, Body: '', SrcLine: 10, Chars: chars })

const GAPI = '/api/gaea-sidepanel'
const artifact = (path, kind, zone = '') => ({ path, abs: `C:\\bid\\${path.replaceAll('/', '\\')}`, name: path.split('/').pop(), bytes: 20480, mtime: 1767300120, kind, zone })
const ARTIFACTS = [artifact('交付/技术标.docx', 'doc', '交付'), artifact('施工进度表.xlsx', 'sheet'), artifact('总平面图.png', 'image')]

export default {
  id: 'gaea-proposal',
  gate: { preset: 'proposal', sessionId: 's-pl' , gateId: 'proposal-db-gate' },
  respond(route, body, state, q) {
    // 「产物」页签走 gaea-sidepanel 宿主半边的路由（清单 GET / 打开 POST / 登记面 GET）
    if (route === GAPI + '/artifacts') {
      if (body && typeof body === 'object') return ok({ action: body.action })
      return ok({ root: 'C:\\bid', files: ARTIFACTS, truncated: false })
    }
    if (route === GAPI + '/artifacts/meta') {
      return ok({
        registry: { '交付/技术标.docx': { status: 'redo', at: '2026-12-15T12:00:00.000+08:00', versionAt: 1767300120, versionHash: '' } },
        versions: { '交付/技术标.docx': [{ at: 1767300120, bytes: 20480, hash: 'cccc3333', src: 'observe' }] },
        journal: { available: true, reason: '', cards: [{ id: 'ev-p1', at: '2026-12-15T12:30:00.000+08:00', tool: 'docx_apply', action: 'apply', target: 'C:\\bid\\交付\\技术标.docx', path: '交付/技术标.docx', fileHash: 'fedcba9876543210fedcba9876543210', restorable: true, failReason: '', actor: 'session', hasBaseline: true }] },
      })
    }
    if (route === GAPI + '/artifacts/status') { state.propMarks = [...(state.propMarks || []), body]; return ok({ status: body.status, path: body.path, registry: {} }) }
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

    // 产物页签（当前会话工作区的产出文件；方案库的页签常驻挂载，靠 hidden 切换）
    const tabBtn = (label) => qa('[role="tab"]').find((b) => (b.textContent || '').includes(label))
    await click(tabBtn('产物'))
    await act(async () => { await sleep(80) })
    t('产物页签：本会话工作区的产出列出', qa('.gar-row').length === 3 && text().includes('技术标.docx') && text().includes('施工进度表.xlsx'), String(qa('.gar-row').length))
    t('产物页签：交付区文件带标', (qa('.gar-badge')[0]?.textContent || '') === '交付', '')
    await click(qa('.gar-name button')[0])
    t('产物页签：预览交给右栏文件查看器（会话文件地址）', (state.sidebarOpens || []).some((o) => typeof o.address === 'string' && o.address.startsWith('dsh-resource://file/session/s-pl/') && o.address.includes(encodeURIComponent('交付'))), JSON.stringify(state.sidebarOpens))

    // 产物页签·四件（登记面路由已在上：要求修改徽标 / 证据卡入口 / 恢复按钮）
    const plBtn = (label) => qa('button').find((b) => b.getAttribute('aria-label') === label)
    t('产物页签·四件：要求修改徽标与汇总/证据卡/打包入口在', !!qa('.gar-badge.is-redo').length && text().includes('已验收 0/3') && !!plBtn('证据卡') && !!plBtn('打包下载'), qa('.gar-badge').map((b) => b.textContent).join('|'))
    await click(plBtn('证据卡'))
    t('产物页签·四件：证据卡列出（docx_apply 带基线可恢复）', qa('.gar-ccard').length === 1 && !!qa('.gar-ccard .gar-vrestore').find((b) => !b.disabled), (qa('.gar-cards')[0]?.textContent || '').slice(0, 120))

    // null 列表
    state.empty = true
    state.emptyOutline = true
    const refresh = btn('刷新') || byTitle('刷新')
    if (refresh) await click(refresh)
    await act(async () => { await sleep(120) })
    t('方案清单为 null：不崩', !text().includes('NaN'), (text().match(/.{20}NaN.{20}/) || [''])[0])
  },
}
