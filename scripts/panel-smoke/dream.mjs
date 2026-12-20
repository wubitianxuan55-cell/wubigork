// dream.mjs — 绘梦面板冒烟场景：初始渲染、图库分页、复用参数、引擎切换清残留、
// 草稿不落参考图、生成请求形状、进度只进不退、接续作业。
const ROUTE = '/api/gaea-dream'
const MC = '/api/gaea-modelcenter'

const BINDING_COMFY = {
  engine: 'comfyui', type: 'comfyui', model: 'krea2', baseUrl: 'http://127.0.0.1:8188', source: 'capability',
  models: [{ id: 'z-image-turbo', label: 'Z-Image-Turbo' }, { id: 'krea2', label: 'Krea2 Turbo' }],
}
const BINDING_HERD = { engine: 'herdsman', type: 'herdsman', model: 'zimage-turbo', baseUrl: 'http://localhost:8080/v1', source: 'capability', models: [{ id: 'zimage-turbo', label: 'zimage-turbo' }] }
const ENGINES = [
  { id: 'herdsman', label: 'Herdsman 本地', type: 'herdsman', models: BINDING_HERD.models },
  { id: 'comfyui', label: 'ComfyUI 本地', type: 'comfyui', models: BINDING_COMFY.models },
]
const item = (i, extra = {}) => ({
  id: `20261213-10000${i}-abc123`, file: `images/20261213-10000${i}-abc123.png`, mime: 'image/png', bytes: 1000,
  prompt: `提示词 ${i}`, negative: '', engine: 'comfyui', model: 'krea2', size: '1024x1536',
  createdAt: new Date(Date.UTC(2026, 11, 13, 2, 0, Number(i))).toISOString(), ms: 900, params: null, recovered: false, ...extra,
})

export default {
  id: 'gaea-dream',
  // SegmentedTabs 的 stub：渲染成一排真按钮（点页签走 onChange）；stubs 是函数时由 run.mjs 传 React
  stubs: (React) => ({
    SegmentedTabs: (props) => React.createElement('div', { 'data-stub': 'SegmentedTabs' },
      ...(props.items || []).map((it) => React.createElement('button', { key: it.id, type: 'button', onClick: () => props.onChange(it.value) }, it.label))),
  }),
  respond(route, body, state) {
    if (route === MC) {
      if (body && body.endpoint === 'setCapability') { state.switchedTo = body.payload.engine; return { value: { ok: true } } }
      return
    }
    if (route !== ROUTE) return
    const ep = body && body.endpoint
    if (ep === 'getBinding') return { value: { binding: state.binding || BINDING_COMFY } }
    if (ep === 'listEngines') return { value: { engines: ENGINES } }
    if (ep === 'listLoras') return { value: { loras: ['style_a.safetensors', 'face_b.safetensors'] } }
    if (ep === 'getProgress') return { value: { job: state.job || { active: false, percent: -1, node: '', status: '', error: '', startedAt: 0, index: 0 } } }
    if (ep === 'listGallery') {
      const offset = Number(body.payload.offset) || 0
      const limit = Number(body.payload.limit) || 60
      const all = state.galleryItems || []
      return { value: { total: state.galleryTotal !== undefined ? state.galleryTotal : all.length, items: all.slice(offset, offset + limit) } }
    }
    if (ep === 'generate') { state.genPayload = body.payload; state.genStarted = true; return { value: { assets: [item(91)], binding: state.binding || BINDING_COMFY }, ...(state.genGate ? { wait: state.genGate } : {}) } }
    return
  },
  async steps(ctx) {
    const { t, click, qa, byText, text, calls, state, window, act, sleep } = ctx
    const draft = () => { try { return JSON.parse(window.localStorage.getItem('gaea.dream.studio.v1') || 'null') } catch { return null } }
    const lastCall = (ep) => { const c = [...calls].reverse().find((x) => x.body && x.body.endpoint === ep); return c && c.body }

    t('初始渲染：先落绘梦首页与三个页签', text().includes('绘梦') && text().includes('今天想画什么') && text().includes('首页') && text().includes('创作') && text().includes('图库'))
    t('首页：最近画面区与新建入口在', text().includes('继续最近的画面') && text().includes('从一句话开始'))
    const tabStudio = qa('button').find((b) => (b.textContent || '').trim() === '创作')
    t('首页：有进入创作的入口', !!tabStudio)
    if (tabStudio) await click(tabStudio)
    await act(async () => { await sleep(60) })
    t('绑定行显示引擎标签（不是裸 id）', !!byText('[data-stub]', 'ComfyUI 本地') || text().includes('ComfyUI 本地'))
    t('comfyui 类型 → 出现图生图模式钮', text().includes('图生图'))
    t('comfyui 类型 → 拉了 LoRA 清单', calls.some((c) => c.body && c.body.endpoint === 'listLoras'))

    // 图库分页：130 张，首屏 60，加载更多两次到 130
    state.galleryItems = Array.from({ length: 130 }, (_, i) => item(i, { prompt: `图 ${i}` }))
    const tabGallery = qa('button').find((b) => (b.textContent || '').trim() === '图库')
    await click(tabGallery)
    const cards = () => qa('button[title="复用参数"]')
    t('图库首屏 60 张（分页）', cards().length === 60, cards().length)
    t('计数如实显示已加载 60/130', text().includes('60/130'))
    const moreBtn = () => qa('button').find((b) => (b.textContent || '').includes('加载更多'))
    t('有「加载更多」按钮', !!moreBtn())
    await click(moreBtn())
    t('加载更多一次 → 120 张', cards().length === 120, cards().length)
    await click(moreBtn())
    t('加载更多两次 → 130 张，按钮消失', cards().length === 130 && !moreBtn(), cards().length)
    const moreCalls = calls.filter((c) => c.body && c.body.endpoint === 'listGallery').map((c) => c.body.payload.offset)
    t('分页偏移正确 0/60/120', JSON.stringify(moreCalls.slice(-3)) === '[0,60,120]', JSON.stringify(moreCalls))

    // 列表取缩略图、灯箱取原图（手机流量：原图动辄几 MB，缩略图几十 KB）
    const srcOf = (sel) => qa(`${sel} img`).map((el) => el.getAttribute('src') || '')
    const cardSrcs = srcOf('.gdr-card')
    t('图库卡片取缩略图（&w=640）', cardSrcs.length === 130 && cardSrcs.every((s) => /^\/api\/gaea-dream\?asset=2026\d+-100\d+-abc123&w=640$/.test(s)), `${cardSrcs.length} ${cardSrcs[0]}`)
    await click(qa('.gdr-card-open')[0])
    const lightSrcs = srcOf('.gdr-lightbox-img')
    t('灯箱取原图（不带 w）', lightSrcs.length === 1 && /^\/api\/gaea-dream\?asset=2026\d+-100\d+-abc123$/.test(lightSrcs[0]), lightSrcs[0])
    await click(qa('.gdr-lightbox button').find((b) => (b.textContent || '').trim() === '关闭'))
    t('关闭灯箱', qa('.gdr-lightbox').length === 0)
    await click(qa('button').find((b) => (b.textContent || '').trim() === '首页'))
    const homeSrcs = srcOf('.gdr-home-image')
    t('首页「最近画面」取缩略图（&w=640）', homeSrcs.length === 4 && homeSrcs.every((s) => /asset=[^&]+&w=640$/.test(s)), `${homeSrcs.length} ${homeSrcs[0]}`)
    await click(qa('button').find((b) => (b.textContent || '').trim() === '图库'))
    await act(async () => { await sleep(60) })
    // 切回图库页签会重拉第一页（tab 生效处的 pullGallery）——130 张回到首屏 60 张是既有行为
    t('回图库页签：重拉第一页 60 张', cards().length === 60 && !!moreBtn(), cards().length)

    // 复用参数：带 params 的条目（同引擎）→ 模式/步数/种子/LoRA/重绘幅度全带回
    state.galleryItems = [item(1, { prompt: ' reused prompt ', model: 'z-image-turbo', size: '1536x1024', params: { mode: 'img2img', steps: 12, seed: 777, loras: ['style_a.safetensors'], denoise: 0.7 } })]
    const refresh = qa('button').find((b) => (b.textContent || '').trim() === '刷新')
    await click(refresh)
    await click(qa('button[title="复用参数"]')[0]) // 卡片悬浮的「复用参数」钮
    let d = draft()
    t('复用：提示词/模型带回', d && d.prompt === ' reused prompt ' && d.model === 'z-image-turbo', JSON.stringify(d))
    t('复用：ComfyUI 参数从 params 还原（模式/步数/种子/LoRA/重绘幅度）', d && d.mode === 'img2img' && d.steps === '12' && d.seed === '777' && Array.isArray(d.loras) && d.loras[0] === 'style_a.safetensors' && d.denoise === '70', JSON.stringify(d))
    t('复用：图生图条目不把真实宽高当请求画幅', d && d.size === '', JSON.stringify(d && d.size))
    t('复用后回到创作页签', text().includes('生成') && !!qa('textarea').length)

    // 旧条目（无 params，size==='img2img'）→ 只认出图生图
    state.galleryItems = [item(2, { prompt: 'old entry', model: 'krea2', size: 'img2img', params: undefined })]
    const tabG2 = qa('button').find((b) => (b.textContent || '').trim() === '图库')
    await click(tabG2)
    await click(refresh)
    await click(qa('button[title="复用参数"]')[0])
    d = draft()
    t('旧数据：size===img2img 认出图生图，提示词带回', d && d.prompt === 'old entry' && d.mode === 'img2img', JSON.stringify(d))

    // 换引擎的条目：模型不带回（别家模型档是无效值）
    state.galleryItems = [item(3, { prompt: 'other engine', engine: 'herdsman', model: 'grok-image', size: '1024x1024', params: { mode: 'txt2img', size: '1024x1024' } })]
    await click(tabG2)
    await click(refresh)
    await click(qa('button[title="复用参数"]')[0])
    d = draft()
    t('异引擎条目：模型不带（comfyui 目录里没有）', d && d.model === '' && d.prompt === 'other engine', JSON.stringify(d))

    // 草稿不落参考图
    const ta = qa('textarea')[0]
    await ctx.setValue(ta, 'hello draft')
    d = draft()
    t('改提示词后草稿落盘且不含 initImage', d && d.prompt === 'hello draft' && !('initImage' in d), JSON.stringify(d))

    // 切引擎：comfyui → herdsman，成功后清模型/LoRA/参考图并退回文生图
    const sel = qa('select')
    const engineSel = sel.find((s) => [...s.options].some((o) => o.value === 'herdsman'))
    t('有引擎下拉', !!engineSel, sel.map((s) => [...s.options].map((o) => o.value).join('/')).join(' | '))
    if (engineSel) {
      state.binding = BINDING_HERD // 切换后的绑定回包（宿主视角：能力已改指 herdsman）
      await ctx.setSelect(engineSel, 'herdsman')
      d = draft()
      t('切引擎：setCapability 发出（model 置空）', state.switchedTo === 'herdsman' && lastCall('setCapability') && lastCall('setCapability').payload.model === '', JSON.stringify(lastCall('setCapability') && lastCall('setCapability').payload))
      t('切引擎后：模型/LoRA 清空、模式退回文生图、无参考图', d && d.model === '' && Array.isArray(d.loras) && d.loras.length === 0 && d.mode === 'txt2img' && !('initImage' in d), JSON.stringify(d))
    }

    // 生成进行中（闸住 generate 回包）：请求形状 + 进度只进不退
    state.binding = BINDING_COMFY
    await click(refresh)
    await ctx.setValue(qa('textarea')[0], 'a cat')
    state.genGate = new Promise((r) => { state.releaseGen = r })
    state.job = { active: true, percent: 40, node: 'KSampler', status: '采样中', error: '', startedAt: Date.now(), index: 0 }
    const genBtn = () => qa('button').find((b) => (b.textContent || '').trim() === '生成')
    const stageProgressText = () => (qa('.gdr-empty.is-generating')[0]?.textContent || '')
    t('生成按钮可用（提示词非空）', !!genBtn() && !genBtn().disabled)
    await click(genBtn())
    const gen = lastCall('generate')
    t('生成请求发出：comfyui 链带 mode/steps/loras/denoise', !!gen && gen.payload.prompt === 'a cat' && gen.payload.mode === 'txt2img' && typeof gen.payload.steps === 'number' && Array.isArray(gen.payload.loras) && typeof gen.payload.denoise === 'number', JSON.stringify(gen && gen.payload))
    t('生成中：按钮转「生成中」并禁用', !genBtn() && text().includes('生成中'), text().slice(0, 160))
    await act(async () => { await sleep(1300) })
    t('进度：采样中与百分比显示', stageProgressText().includes('采样中') && stageProgressText().includes('40%'), stageProgressText())
    state.job = { ...state.job, percent: 100, status: '收图中', node: '' }
    await act(async () => { await sleep(1300) })
    t('进度：推进到 100%', stageProgressText().includes('100%'), stageProgressText())
    state.job = { ...state.job, percent: 70, status: '乱序回包' }
    await act(async () => { await sleep(1300) })
    t('进度：宿主回退（70%）时面板不回退', stageProgressText().includes('100%') && !stageProgressText().includes('70%'), stageProgressText())
    state.job = { ...state.job, percent: -1, status: '' }
    await act(async () => { await sleep(1300) })
    t('进度：宿主回 -1 时面板保留真实百分比', stageProgressText().includes('100%'), stageProgressText())
    state.releaseGen()
    await act(async () => { await sleep(60) })
    t('回包后结束生成态、结果入画布', text().includes('本次结果') && text().includes('提示词 91'), text().slice(0, 200))
  },

  // 变体：面板挂载时宿主侧作业已在跑（面板重开/误关后回来）→ 接续进度；宿主收场后
  // 把这一单的图从图库捞回结果区
  variants: {
    resume: {
      seedState: {
        job: { active: true, percent: 40, node: 'KSampler', status: '采样中', error: '', startedAt: Date.now() - 5000, index: 0 },
        galleryItems: [item(50, { prompt: '接续回来的图', createdAt: new Date().toISOString() }), item(49, { prompt: '更早的旧图', createdAt: new Date(Date.now() - 3600_000).toISOString() })],
      },
      async steps(ctx) {
        const { t, text, state, act, sleep, qa } = ctx
        await act(async () => { await sleep(1300) })
        t('挂载即接续：显示生成中', text().includes('生成中'), text().slice(0, 160))
        t('挂载即接续：进度文字与百分比', text().includes('采样中') && text().includes('40%'), text().match(/采样中|\d+%/g))
        t('接续中：没有可点的「生成」按钮', !qa('button').find((b) => (b.textContent || '').trim() === '生成'))
        state.job = { ...state.job, active: false, percent: 100, status: '完成', node: '', error: '' }
        await act(async () => { await sleep(1400) })
        t('宿主收场后：结束生成态', !text().includes('生成中'), text().slice(0, 160))
        t('宿主收场后：这一单的图捞回结果区（只取作业开始后的）', text().includes('接续回来的图') && !text().includes('更早的旧图'), text().slice(0, 300))
        t('宿主收场后：画布显示本次结果', text().includes('本次结果'))
      },
    },
    // 变体：接续的作业以失败收场 → 显示宿主记下的失败原因
    'resume-fail': {
      seedState: {
        job: { active: true, percent: 40, node: 'KSampler', status: '采样中', error: '', startedAt: Date.now() - 5000, index: 0 },
        galleryItems: [item(48, { prompt: '别的旧图', createdAt: new Date(Date.now() - 3600_000).toISOString() })],
      },
      async steps(ctx) {
        const { t, text, state, act, sleep } = ctx
        await act(async () => { await sleep(1300) })
        state.job = { ...state.job, active: false, status: '失败', error: 'ComfyUI 执行错误: value_not_in_list', node: '' }
        await act(async () => { await sleep(1400) })
        t('失败收场：结束生成态并显示失败原因', !text().includes('生成中') && text().includes('value_not_in_list'), text().slice(0, 300))
      },
    },
  },
}
