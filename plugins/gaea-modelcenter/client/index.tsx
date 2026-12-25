// gaea-modelcenter browser half (M5) — 模型中心真面板：三页签。
//   板块绑定：运行树预设 × 预设模型（provider/model/推理档，清单宿主按
//             loader 预设条目动态回），保存即热生效（loader.update + home 层
//             覆盖块持久化）；默认模型只读展示。
//   模型一览：七路能力绑定卡（生图/识图/TTS/ASR/OCR/向量/精排）+ 引擎模型
//             目录按 kind 分组。
//   引擎管理：十一类引擎卡（测试/刷新/启停/默认模型/Key/GLM 端点切换）+
//             自定义引擎增改删 + 本地引擎探活。
// 通道：同源 POST /api/gaea-modelcenter（宿主 fetch.register）；挂载拉一次，
// 写动作后重拉对应快照，不轮询（社区插件刷新纪律）。
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  IconCheckCircleOutlineRegular,
  IconDataOutlineRegular,
  IconLayersOutlineRegular,
  IconLinkOutlineRegular,
  IconRefreshOutlineRegular,
  IconRemoteConnectionOutlineRegular,
  IconSearchOutlineRegular,
  IconSettingsOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  StateDot,
  Switch,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'

const PANEL_ID = 'gaea-modelcenter'
const ROUTE = '/api/gaea-modelcenter'

const EFFORT_OPTIONS = [
  { value: '', label: '跟随默认' },
  { value: 'off', label: 'off' },
  { value: 'low', label: 'low' },
  { value: 'high', label: 'high' },
  { value: 'max', label: 'max' },
]

const CAPABILITIES: Array<{ id: string; label: string; hint: string; kind: string }> = [
  { id: 'image', label: '生图', hint: '绘梦 / 角色剧照', kind: 'image' },
  { id: 'vision', label: '识图', hint: '视觉理解', kind: 'llm' },
  { id: 'tts', label: '语音合成', hint: 'TTS', kind: 'tts' },
  { id: 'asr', label: '语音识别', hint: 'STT / ASR', kind: 'stt' },
  { id: 'ocr', label: '文字识别', hint: 'OCR', kind: 'ocr' },
  { id: 'embed', label: '向量', hint: '语义检索', kind: 'embedding' },
  { id: 'rerank', label: '精排', hint: '检索重排', kind: 'rerank' },
]

const TAB_META: Record<string, { label: string; title: string; description: string }> = {
  bindings: { label: '板块绑定', title: '会话路由', description: '为每个板块预设固定默认模型。' },
  models: { label: '模型一览', title: '能力与目录', description: '配置图片、视觉、语音与检索能力。' },
  engines: { label: '引擎管理', title: '引擎连接', description: '管理云端凭据、本地服务与模型目录。' },
}

const KIND_META: Record<string, { label: string; color: string }> = {
  llm: { label: '对话', color: 'var(--dsw-alias-state-business-primary)' },
  image: { label: '生图', color: 'var(--gmc-warn)' },
  tts: { label: '语音', color: 'var(--gmc-ok)' },
  stt: { label: '识别', color: 'var(--dsw-alias-state-business-primary)' },
  ocr: { label: 'OCR', color: 'var(--dsw-alias-label-secondary)' },
  rerank: { label: '精排', color: 'var(--gmc-danger)' },
  embedding: { label: '向量', color: 'var(--gmc-ok)' },
}

// 上游运行 id 保持原样落盘；只在控制台里换成用户能直接理解的中文预设名。
const PRESET_DISPLAY_NAME: Record<string, string> = {
  ptc: '程序化调用',
  minimal: '极简',
  cordis: '内核开发',
}

function presetDisplayName(row: { board: string; preset: string }) {
  return PRESET_DISPLAY_NAME[row.preset] || row.board || row.preset
}

async function rpc(endpoint: string, payload: Record<string, unknown> = {}): Promise<any> {
  const resp = await fetch(ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload }),
  })
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
  const result = await resp.json()
  if (result.ok) return result.value
  throw new Error((result.error && result.error.message) || `${endpoint} failed`)
}

const h = (n: number) => `${Math.round(n * 10) / 10}px`

// ── 通用小组件 ──────────────────────────────────────────────────

function TabIcon({ tab, size = 15 }: { tab: string; size?: number }) {
  if (tab === 'bindings') return <IconLinkOutlineRegular size={size} />
  if (tab === 'models') return <IconLayersOutlineRegular size={size} />
  return <IconRemoteConnectionOutlineRegular size={size} />
}

function StatusLine({ status }: { status?: { connected?: boolean; error?: string; latencyMs?: number; lastChecked?: string; modelCount?: number; via?: string } }) {
  if (!status || (!status.connected && !status.error)) {
    return <span className="gmc-status"><StateDot state="idle" size={6} />未探测</span>
  }
  if (status.connected) {
    // via=route:<id>：路由感知测试（直连 Key 未配置但对话路由在线）——连通语义
    // 来自路由在先性（账号/订阅免 Key），非裸探 api。
    const viaRoute = typeof status.via === 'string' && status.via.startsWith('route:') ? status.via.slice(6) : ''
    return (
      <span className="gmc-status is-ok">
        <StateDot state="done" size={6} />
        <span>连通{viaRoute ? `（经对话路由 ${viaRoute}）` : ''}</span>
        <span className="gmc-status-meta">{status.modelCount ?? 0} 模型 · {status.latencyMs ?? 0}ms</span>
      </span>
    )
  }
  return (
    <span className="gmc-status is-error" title={status.error}>
      <StateDot state="error" size={6} />
      <span>连接失败</span>
      <span className="gmc-status-meta">{status.error}</span>
    </span>
  )
}

function Select({ value, onChange, options, style }: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string }>
  style?: Record<string, string>
}) {
  return (
    <select
      className="gmc-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: '100%', ...style }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

// ModelPicker 模型选择：已知模型走下拉；当前值不在清单或点「手输」换输入框。
function ModelPicker({ value, onChange, models, providerId }: {
  value: string
  onChange: (v: string) => void
  models: Array<{ id: string; label?: string }>
  providerId?: string
}) {
  const [manual, setManual] = useState(false)
  useEffect(() => {
    setManual(false)
  }, [providerId])
  const known = models.some((m) => m.id === value)
  const freeText = manual || ((value !== '' && !known) && models.length === 0)
  if (freeText) {
    return (
      <div className="gmc-row" style={{ gap: h(6) }}>
        <Input value={value} onChange={(e: any) => onChange(e.target.value)} placeholder="模型 id（手输）" className="gmc-input" />
        <Button size="sm" variant="outline" onClick={() => { setManual(false); if (models.length) onChange(models[0].id) }}>选单</Button>
      </div>
    )
  }
  const options = [
    { value: '', label: value === '' ? '选择模型' : '（未选）' },
    ...models.map((m) => ({ value: m.id, label: m.label && m.label !== m.id ? `${m.label}（${m.id}）` : m.id })),
    ...(value !== '' && !known ? [{ value, label: `${value}（当前）` }] : []),
    { value: '__manual__', label: '手输模型 ID' },
  ]
  return (
    <Select
      value={value}
      options={options}
      onChange={(v) => {
        if (v === '__manual__') setManual(true)
        else onChange(v)
      }}
    />
  )
}

// ── 页签一：板块绑定 ────────────────────────────────────────────

interface BindingDraft {
  provider: string
  model: string
  reasoningEffort: string
}

// 绑定目录体检（宿主 getBindings 回的 issues）：kind 见 lib/index.js bindingIssues。
interface BindingIssue {
  preset: string
  provider: string
  model: string
  kind: 'not-in-catalog' | 'provider-unregistered' | 'catalog-error' | 'catalog-empty'
  candidates: string[]
  detail?: string
}
interface BindingsSnapshot {
  bindings: Record<string, any>
  defaultModel: any
  issues?: BindingIssue[]
  boards: Array<{ board: string; preset: string }>
}

const issueNote = (issue: BindingIssue) => {
  if (issue.kind === 'not-in-catalog') {
    return `绑定无效：${issue.provider}/${issue.model} 不在当前模型目录`
      + `${issue.candidates.length ? `（现有：${issue.candidates.join('、')}）` : ''}。新会话会先用全局默认模型，请改选。`
  }
  if (issue.kind === 'provider-unregistered') return `路由 ${issue.provider} 当前未注册（引擎未启动或未配置？），新会话先不绑定。`
  return `模型目录暂时读不出（${issue.detail || '目录为空'}），这条绑定是否有效待定。`
}

function BindingsTab({ bindingsSnap, providers, onChanged }: {
  bindingsSnap: BindingsSnapshot | null
  providers: Array<{ id: string; name: string; models: Array<{ id: string; label?: string }>; error?: string }>
  onChanged: () => void
}) {
  const [drafts, setDrafts] = useState<Record<string, BindingDraft>>({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [selectedPreset, setSelectedPreset] = useState('')

  useEffect(() => {
    if (!bindingsSnap) return
    const next: Record<string, BindingDraft> = {}
    for (const row of bindingsSnap.boards) {
      const cur = bindingsSnap.bindings[row.preset]
      next[row.preset] = {
        provider: cur?.provider || '',
        model: cur?.model || '',
        reasoningEffort: cur?.reasoningEffort || '',
      }
    }
    setDrafts(next)
  }, [bindingsSnap])

  useEffect(() => {
    if (!bindingsSnap) return
    const boardIds = new Set(bindingsSnap.boards.map((row) => row.preset))
    setSelectedPreset((current) => {
      if (current && boardIds.has(current)) return current
      const broken = (bindingsSnap.issues || []).find((issue) => boardIds.has(issue.preset))
      return broken?.preset || bindingsSnap.boards[0]?.preset || ''
    })
  }, [bindingsSnap])

  if (!bindingsSnap) return <div className="gmc-dim">读取中…</div>
  const issues = bindingsSnap.issues || []
  const defaultIssue = issues.find((issue) => issue.preset === '(default)')
  const providerOptions = [
    { value: '', label: '（跟随全局默认）' },
    ...providers.map((p) => ({ value: p.id, label: p.name !== p.id ? `${p.name} · ${p.id}` : p.id })),
  ]

  // 归一化比较：草稿与生效绑定是否一致（决定行级「未保存」态）
  const normRow = (d?: BindingDraft) => {
    if (!d || !d.provider || !d.model) return null
    return { provider: d.provider, model: d.model, ...(d.reasoningEffort ? { reasoningEffort: d.reasoningEffort } : {}) }
  }
  const dirtyPresets = (bindingsSnap.boards || [])
    .map((b) => b.preset)
    .filter((preset) => {
      const eff = normRow(bindingsSnap.bindings[preset]
        ? { provider: bindingsSnap.bindings[preset].provider, model: bindingsSnap.bindings[preset].model, reasoningEffort: bindingsSnap.bindings[preset].reasoningEffort || '' } as BindingDraft : undefined)
      const draft = normRow(drafts[preset])
      return JSON.stringify(eff || null) !== JSON.stringify(draft || null)
    })

  // submitBindings 全量提交（面板五行 + 快照里其余行原样保留）。
  // 「选了供应商没选模型」的行不提交：它既不是有效绑定也不是「回默认」——按删除
  // 提交的话，在别行点一次「应用/保存」就会把这行原有绑定静默解掉。
  const incomplete = (d?: BindingDraft) => !!d && !!d.provider && !d.model
  const submitBindings = async (note: string) => {
    setBusy(true)
    setMsg('')
    try {
      const merged: Record<string, any> = { ...(bindingsSnap?.bindings || {}) }
      let skipped = 0
      for (const [preset, draft] of Object.entries(drafts)) {
        if (incomplete(draft)) {
          if (merged[preset]) skipped += 1 // 这行有原绑定：原样保留，如实提示
          continue
        }
        const row = normRow(draft)
        if (!row) delete merged[preset]
        else merged[preset] = row
      }
      await rpc('setBindings', { bindings: merged })
      setMsg(skipped ? `${note} · ${skipped} 行选了供应商未选模型，未提交（原绑定保留）` : note)
      onChanged()
    } catch (e: any) {
      setMsg(`保存失败：${e?.message || e}`)
    } finally {
      setBusy(false)
    }
  }
  const save = () => void submitBindings('已保存：新会话即生效（用户手选仍优先）')

  const selectedRow = bindingsSnap.boards.find((row) => row.preset === selectedPreset) || bindingsSnap.boards[0]
  const renderEditor = (row: { board: string; preset: string }) => {
    const draft = drafts[row.preset] || { provider: '', model: '', reasoningEffort: '' }
    const provider = providers.find((item) => item.id === draft.provider)
    const eff = bindingsSnap.bindings[row.preset]
    const bound = !!eff
    const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || '' } : null
    const rowDirty = JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
    const issue = rowDirty ? undefined : issues.find((item) => item.preset === row.preset)
    const invalid = issue?.kind === 'not-in-catalog'
    const setDraft = (patch: Partial<BindingDraft>) =>
      setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }))
    return (
      <div className={`gmc-binding-card is-editor${bound ? ' is-bound' : ' is-default'}${rowDirty ? ' is-dirty' : ''}${invalid ? ' is-invalid' : ''}`}>
        <div className="gmc-editor-head">
          <div className="gmc-binding-id">
            <span className="gmc-board-glyph" aria-hidden="true">{presetDisplayName(row).slice(0, 1)}</span>
            <div className="gmc-binding-ident">
              <div className="gmc-binding-name"><strong>{presetDisplayName(row)}</strong></div>
              <span className="gmc-dim">只影响这个板块的新会话；会话内手选模型仍优先。</span>
            </div>
          </div>
          <div className="gmc-card-actions gmc-editor-actions">
            {rowDirty && (
              <Button size="sm" variant="outline" disabled={busy}
                onClick={() => {
                  const cur = bindingsSnap.bindings[row.preset]
                  setDrafts((prev) => ({ ...prev, [row.preset]: { provider: cur?.provider || '', model: cur?.model || '', reasoningEffort: cur?.reasoningEffort || '' } }))
                }}>
                撤销
              </Button>
            )}
            {bound && !rowDirty && (
              <Button size="sm" variant="outline" disabled={busy}
                onClick={() => setDraft({ provider: '', model: '', reasoningEffort: '' })}>
                恢复默认
              </Button>
            )}
            <Button size="sm" disabled={busy || !rowDirty || (!!draft.provider && !draft.model)}
              onClick={() => void submitBindings(`${presetDisplayName(row)} 已绑定${draft.provider ? `：${draft.provider}/${draft.model}` : '回默认'} · 新会话生效`)}>
              应用
            </Button>
          </div>
        </div>

        <div className="gmc-editor-status">
          <span>当前生效</span>
          {rowDirty ? <Tag tone="warning">草稿尚未保存</Tag> : bound ? (
            <Tag tone={invalid ? 'danger' : issue ? 'warning' : 'info'}>
              {eff.provider} / {eff.model}{eff.reasoningEffort ? ` · ${eff.reasoningEffort}` : ''}
            </Tag>
          ) : <Tag>跟随全局默认 · {bindingsSnap.defaultModel?.provider || '未设置'} / {bindingsSnap.defaultModel?.model || '未设置'}</Tag>}
        </div>

        <div className="gmc-binding-controls gmc-grid3">
          <label className="gmc-field">
            <span className="gmc-dim">供应商</span>
            {/* 换供应商/模型时推理档一并清空：推理档跟着模型走，把上一任模型的档带过去会在
                session/selectModel 抛 UNSUPPORTED_REASONING_EFFORT（2026-12-22 whirl）。 */}
            <Select value={draft.provider} options={providerOptions} onChange={(v) => setDraft({ provider: v, model: '', reasoningEffort: '' })} />
          </label>
          <label className="gmc-field">
            <span className="gmc-dim">模型</span>
            <ModelPicker value={draft.model} models={provider?.models || []} providerId={draft.provider} onChange={(v) => setDraft({ model: v, reasoningEffort: '' })} />
          </label>
          <label className="gmc-field">
            <span className="gmc-dim">推理档</span>
            <Select value={draft.reasoningEffort} options={EFFORT_OPTIONS} onChange={(v) => setDraft({ reasoningEffort: v })} />
          </label>
        </div>
        {draft.provider && !draft.model && <div className="gmc-binding-warning">选了供应商后还需选模型</div>}
        {provider?.error && <div className="gmc-binding-feedback">模型目录读取失败：{provider.error}</div>}
        {issue && (
          <div className={`gmc-binding-feedback${invalid ? ' is-danger' : ''}`} role={invalid ? 'alert' : undefined}>
            {issueNote(issue)}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="gmc-stack gmc-bindings-page">
      <div className="gmc-default-route">
        <span className="gmc-default-route-icon" aria-hidden="true"><IconLinkOutlineRegular size={16} /></span>
        <div className="gmc-default-route-copy">
          <div className="gmc-default-route-title">全局默认模型</div>
          <div className="gmc-dim">没有单独绑定，或把板块恢复默认时，由这条路径兜底。</div>
          {defaultIssue && (
            <div className={`gmc-inline-alert${defaultIssue.kind === 'not-in-catalog' ? ' is-danger' : ''}`}
              role={defaultIssue.kind === 'not-in-catalog' ? 'alert' : undefined}>
              {defaultIssue.kind === 'not-in-catalog'
                ? `全局默认模型 ${defaultIssue.provider}/${defaultIssue.model} 不在当前模型目录。未绑定的板块新会话会落到「请选择模型」，请到设置页改默认模型。`
                : issueNote(defaultIssue)}
            </div>
          )}
        </div>
        <span className="gmc-default-route-value">
          <Tag tone={defaultIssue?.kind === 'not-in-catalog' ? 'danger' : 'outline'}>
            {bindingsSnap.defaultModel?.provider || '未设置'} / {bindingsSnap.defaultModel?.model || '未设置'}
          </Tag>
        </span>
      </div>

      <div className="gmc-binding-desk">
        <aside className="gmc-board-rail" aria-label="预设路由列表">
          <header className="gmc-board-rail-head">
            <div><span>会话入口</span><strong>{bindingsSnap.boards.length} 条路由</strong></div>
            {dirtyPresets.length > 0 && <Tag tone="warning">{dirtyPresets.length} 未保存</Tag>}
          </header>
          <div className="gmc-board-list">
            {bindingsSnap.boards.map((row) => {
              const draft = drafts[row.preset] || { provider: '', model: '', reasoningEffort: '' }
              const eff = bindingsSnap.bindings[row.preset]
              const bound = !!eff
              const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || '' } : null
              const rowDirty = JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
              const issue = rowDirty ? undefined : issues.find((item) => item.preset === row.preset)
              const invalid = issue?.kind === 'not-in-catalog'
              const active = selectedRow?.preset === row.preset
              return (
                <button key={row.preset} type="button" className={`gmc-board-item${active ? ' is-active' : ''}${rowDirty ? ' is-dirty' : ''}${invalid ? ' is-invalid' : ''}`}
                  aria-pressed={active} onClick={() => setSelectedPreset(row.preset)}>
                  <span className="gmc-board-glyph" aria-hidden="true">{presetDisplayName(row).slice(0, 1)}</span>
                  <span className="gmc-board-item-copy">
                    <strong>{presetDisplayName(row)}</strong>
                    <small>{rowDirty ? '有尚未应用的修改' : bound ? `${eff.provider} / ${eff.model}` : '跟随全局默认'}</small>
                  </span>
                  {rowDirty ? <i className="gmc-board-flag is-dirty" title="未保存" /> : invalid ? <i className="gmc-board-flag is-invalid" title="绑定失效" /> : <i className={`gmc-board-flag${bound ? ' is-bound' : ''}`} title={bound ? '已单独绑定' : '跟随默认'} />}
                </button>
              )
            })}
          </div>
        </aside>
        <section className="gmc-binding-editor" aria-label="编辑所选板块路由">
          {selectedRow ? renderEditor(selectedRow) : <div className="gmc-dim">当前没有可管理的预设。</div>}
        </section>
      </div>

      <div className="gmc-savebar">
        <div>
          <strong>路由草稿</strong>
          <div className="gmc-dim">{dirtyPresets.length ? `${dirtyPresets.length} 个预设尚未保存` : '当前绑定均已生效'}</div>
        </div>
        <Button size="sm" onClick={save} disabled={busy}>
          {busy ? '保存中…' : dirtyPresets.length ? `保存全部（${dirtyPresets.length} 处）` : '保存绑定'}
        </Button>
        {msg && <span className="gmc-save-message">{msg}</span>}
      </div>
    </div>
  )
}

// ── 页签二：模型一览（能力绑定 + 目录） ─────────────────────────

function CapabilitiesTab({ engines, caps, onChanged }: {
  engines: Array<any>
  caps: Record<string, any> | null
  onChanged: () => void
}) {
  const [editing, setEditing] = useState('')
  const [draft, setDraft] = useState<{ engine: string; model: string }>({ engine: '', model: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogKind, setCatalogKind] = useState('all')
  const [catalogEngine, setCatalogEngine] = useState('all')
  // 草稿补丁式更新（2026-12-13 修：此前 setDraft({ model: v }) 整体替换丢掉
  // engine——保存后 config.json 里只剩 model，面板回读 engine 空 → 恒显「未
  // 绑定」，实测主线 bug）。
  const setDraftPatch = (patch: Partial<{ engine: string; model: string }>) =>
    setDraft((prev) => ({ ...prev, ...patch }))

  const modelGroups = engines
    .map((engine) => ({ engine, models: engine.models || [] }))
    .filter((group) => group.models.length > 0)
  const catalogKinds = Array.from(new Set(modelGroups.flatMap((group) => group.models.map((model: any) => model.kind || 'llm'))))
  const catalogQuery = catalogSearch.trim().toLowerCase()
  const filteredModelGroups = modelGroups
    .filter((group) => catalogEngine === 'all' || group.engine.id === catalogEngine)
    .map((group) => ({
      ...group,
      models: group.models.filter((model: any) => {
        const kind = model.kind || 'llm'
        if (catalogKind !== 'all' && kind !== catalogKind) return false
        if (!catalogQuery) return true
        return `${model.id} ${model.label || ''} ${group.engine.label} ${group.engine.id}`.toLowerCase().includes(catalogQuery)
      }),
    }))
    .filter((group) => group.models.length > 0)
  const catalogVisibleCount = filteredModelGroups.reduce((sum, group) => sum + group.models.length, 0)
  const catalogTotalCount = modelGroups.reduce((sum, group) => sum + group.models.length, 0)
  const boundByModel = new Map<string, string[]>()
  for (const capability of CAPABILITIES) {
    const row = caps?.[capability.id]
    if (!row?.engine || !row?.model) continue
    const key = `${row.engine}\u0000${row.model}`
    const labels = boundByModel.get(key) || []
    labels.push(capability.label)
    boundByModel.set(key, labels)
  }

  const startEdit = (capId: string) => {
    const cur = caps?.[capId] || {}
    setEditing(capId)
    setDraft({ engine: cur.engine || '', model: cur.model || '' })
    setMsg('')
  }

  const save = async (capId: string) => {
    if (!draft.engine || !draft.model) {
      setMsg('请先选引擎和模型再保存')
      return
    }
    setBusy(true)
    setMsg('')
    try {
      await rpc('setCapability', { capability: capId, engine: draft.engine, model: draft.model })
      setEditing('')
      setMsg(`${capId} 已绑定 ${draft.engine} / ${draft.model}`)
      onChanged()
    } catch (e: any) {
      setMsg(`保存失败：${e?.message || e}`)
    } finally {
      setBusy(false)
    }
  }

  const boundCount = Object.values(caps || {}).filter((row: any) => row?.engine && row?.model).length
  return (
    <div className="gmc-stack gmc-models-page">
      <section className="gmc-capability-board">
        <header className="gmc-panel-head">
          <div>
            <span className="gmc-panel-kicker">CAPABILITY ROUTES</span>
            <h3>能力路由</h3>
            <p>每种能力独立选引擎与模型；保存后立即生效，不与对话板块绑定混在一起。</p>
          </div>
          <div className="gmc-panel-side">
            {msg && <span className="gmc-inline-message">{msg}</span>}
            <Tag tone={boundCount === CAPABILITIES.length ? 'info' : 'warning'}>{boundCount} / {CAPABILITIES.length} 已绑定</Tag>
          </div>
        </header>
        <div className="gmc-capability-grid">
          {CAPABILITIES.map((cap) => {
            const cur = caps?.[cap.id] || {}
            const editingThis = editing === cap.id
            const pool = engines.find((engine) => engine.id === draft.engine)?.models || []
            const filtered = pool.filter((model: any) => (model.kind || 'llm') === cap.kind)
            return (
              <article key={cap.id} className={`gmc-capability-card${cur.engine ? ' is-bound' : ' is-unbound'}${editingThis ? ' is-editing' : ''}`}>
                <div className="gmc-capability-main">
                  <span className="gmc-capability-icon"><IconDataOutlineRegular size={15} /></span>
                  <div className="gmc-capability-copy">
                    <div className="gmc-capability-title"><strong>{cap.label}</strong><span>{cap.hint}</span></div>
                    {!editingThis && (
                      <div className={`gmc-route-value${cur.engine ? '' : ' is-empty'}`}>
                        {cur.engine ? <><span>{cur.engine}</span><strong>{cur.model || '（未选模型）'}</strong></> : <span>尚未绑定</span>}
                      </div>
                    )}
                  </div>
                  {!editingThis ? (
                    <Button size="sm" variant="outline" onClick={() => startEdit(cap.id)}>绑定</Button>
                  ) : (
                    <div className="gmc-card-actions">
                      <Button size="sm" disabled={busy || !draft.engine || !draft.model} onClick={() => void save(cap.id)}>保存</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(''); setMsg('') }}>取消</Button>
                    </div>
                  )}
                </div>
                {editingThis && (
                  <div className="gmc-capability-editor">
                    <label className="gmc-field">
                      <span className="gmc-dim">引擎</span>
                      <Select value={draft.engine} onChange={(v) => setDraftPatch({ engine: v, model: '' })}
                        options={[{ value: '', label: '（未绑定）' }, ...engines.filter((engine) => engine.enabled).map((engine) => ({ value: engine.id, label: engine.label }))]} />
                    </label>
                    <label className="gmc-field">
                      <span className="gmc-dim">模型 · {cap.kind} 类{pool.length ? `（${filtered.length} / ${pool.length} 匹配）` : ' · 请先测试连接或刷新目录'}</span>
                      <ModelPicker value={draft.model} models={filtered.map((model: any) => ({ id: model.id, label: model.id }))}
                        providerId={draft.engine} onChange={(v) => setDraftPatch({ model: v })} />
                    </label>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section className="gmc-catalog-panel">
        <header className="gmc-panel-head gmc-catalog-head">
          <div>
            <span className="gmc-panel-kicker">MODEL INVENTORY</span>
            <h3>模型目录</h3>
            <p>不必在长列表里翻找：按引擎或用途收窄范围，绑定命中会直接标在模型上。</p>
          </div>
          <Tag>{catalogVisibleCount} / {catalogTotalCount} 个模型</Tag>
        </header>

        <div className="gmc-catalog-toolbar">
          <label className="gmc-catalog-search">
            <IconSearchOutlineRegular size={15} />
            <Input value={catalogSearch} onChange={(event: any) => setCatalogSearch(event.target.value)} placeholder="搜索模型名、标签或引擎" aria-label="搜索模型目录" />
            {catalogSearch && <button type="button" onClick={() => setCatalogSearch('')} aria-label="清除模型搜索">×</button>}
          </label>
          <div className="gmc-filter-row" role="group" aria-label="按模型用途筛选">
            <span>用途</span>
            <button type="button" className={catalogKind === 'all' ? 'is-active' : ''} onClick={() => setCatalogKind('all')}>全部</button>
            {catalogKinds.map((kind) => (
              <button key={kind} type="button" className={catalogKind === kind ? 'is-active' : ''} onClick={() => setCatalogKind(kind)}>
                {(KIND_META[kind] || { label: kind }).label}
              </button>
            ))}
          </div>
          <div className="gmc-filter-row" role="group" aria-label="按引擎筛选">
            <span>引擎</span>
            <button type="button" className={catalogEngine === 'all' ? 'is-active' : ''} onClick={() => setCatalogEngine('all')}>全部</button>
            {modelGroups.map(({ engine }) => (
              <button key={engine.id} type="button" className={catalogEngine === engine.id ? 'is-active' : ''} onClick={() => setCatalogEngine(engine.id)}>
                {engine.label}
              </button>
            ))}
          </div>
        </div>

        <div className="gmc-model-groups">
          {filteredModelGroups.map(({ engine, models }) => (
            <section className="gmc-model-group" key={engine.id}>
              <header className="gmc-model-group-head">
                <div className="gmc-model-engine">
                  <span className="gmc-engine-icon"><IconSettingsOutlineRegular size={15} /></span>
                  <div>
                    <div className="gmc-model-engine-title"><strong>{engine.label}</strong><Tag>{engine.isLocal ? '本地' : '云端'}</Tag></div>
                    <StatusLine status={engine.status} />
                  </div>
                </div>
                <span className="gmc-count">{models.length} 个模型</span>
              </header>
              <div className="gmc-model-card-grid">
                {models.map((model: any) => {
                  const kind = model.kind || 'llm'
                  const meta = KIND_META[kind] || { label: kind, color: 'var(--dsw-alias-label-secondary)' }
                  const boundCapabilities = boundByModel.get(`${engine.id}\u0000${model.id}`) || []
                  return (
                    <article className={`gmc-model-card is-kind-${kind}${boundCapabilities.length ? ' is-bound' : ''}`} key={model.id} title={`${engine.label} · ${model.id}`}>
                      <div className="gmc-model-card-head"><strong>{model.id}</strong><Tag>{meta.label}</Tag></div>
                      {model.label && model.label !== model.id && <span className="gmc-model-label">{model.label}</span>}
                      {boundCapabilities.length > 0 && <div className="gmc-model-card-foot"><span className="gmc-model-bound">正在提供 {boundCapabilities.join(' · ')}</span></div>}
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        {filteredModelGroups.length === 0 && (
          <div className="gmc-empty-state">
            <IconLayersOutlineRegular size={22} />
            <div>
              <strong>{modelGroups.length ? '没有符合条件的模型' : '还没有可用的模型目录'}</strong>
              <span>{modelGroups.length ? '换个关键词，或清除用途 / 引擎筛选。' : '前往「引擎管理」，测试连接或刷新模型目录后再回来绑定。'}</span>
            </div>
            {modelGroups.length > 0 && <Button size="sm" variant="outline" onClick={() => { setCatalogSearch(''); setCatalogKind('all'); setCatalogEngine('all') }}>清除筛选</Button>}
          </div>
        )}
      </section>
    </div>
  )
}

// ── 页签三：引擎管理 ────────────────────────────────────────────

function EnginesTab({ engines, keyFlags, providers, onChanged }: {
  engines: Array<any>
  keyFlags: Record<string, boolean>
  providers: Array<{ id: string; name: string; models: Array<{ id: string; label?: string }>; error?: string }>
  onChanged: () => void
}) {
  const [busyId, setBusyId] = useState('')
  const [msg, setMsg] = useState('')
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({})
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({})
  const [keyOpen, setKeyOpen] = useState<Record<string, boolean>>({})
  const [customForm, setCustomForm] = useState({ name: '', baseUrl: '', apiKey: '' })
  const [localRows, setLocalRows] = useState<Array<any>>([])
  const [xaiAuth, setXaiAuth] = useState<any>(null)
  const [whirl, setWhirl] = useState<any>(null)
  const [comfy, setComfy] = useState<any>(null)
  const [breeze, setBreeze] = useState<any>(null)
  const [llama, setLlama] = useState<any>(null)
  const [llamaProfile, setLlamaProfile] = useState('qwen35')
  const [qwenox, setQwenox] = useState<any>(null)

  const probe = useCallback(async () => {
    try {
      const v = await rpc('probeLocal')
      setLocalRows(v.local || [])
    } catch { /* 静默 */ }
  }, [])

  const pullWhirl = useCallback(async () => {
    try {
      const v = await rpc('whirlStatus')
      setWhirl(v)
    } catch { /* 静默 */ }
  }, [])

  const pullComfy = useCallback(async () => {
    try {
      const v = await rpc('comfyStatus')
      setComfy(v)
    } catch { /* 静默 */ }
  }, [])

  const pullBreeze = useCallback(async () => {
    try {
      const v = await rpc('breezeStatus')
      setBreeze(v)
    } catch { /* 静默 */ }
  }, [])

  const pullLlama = useCallback(async () => {
    try {
      const v = await rpc('llamaStatus')
      setLlama(v)
    } catch { /* 静默 */ }
  }, [])

  const pullQwenox = useCallback(async () => {
    try {
      const v = await rpc('qwenoxStatus')
      setQwenox(v)
    } catch { /* 静默 */ }
  }, [])

  useEffect(() => {
    void probe()
    void pullWhirl()
    void pullComfy()
    void pullBreeze()
    void pullLlama()
    void pullQwenox()
    rpc('xaiAuthStatus').then((v) => setXaiAuth(v)).catch(() => { /* 静默 */ })
  }, [probe, pullWhirl, pullComfy, pullBreeze, pullLlama, pullQwenox])

  // act 引擎动作：回 true/false（不抛——调用方靠返回值决定后续，如存 Key 成功才清输入框）。
  const act = async (id: string, endpoint: string, extra: Record<string, unknown> = {}, note?: string) => {
    setBusyId(id + endpoint)
    setMsg('')
    let ok = false
    try {
      await rpc(endpoint, { id, ...extra })
      ok = true
      if (note) setMsg(note)
      onChanged()
    } catch (e: any) {
      setMsg(`${id}: ${e?.message || e}`)
      // 失败也要重拉：测试连接失败时宿主已把失败态落在引擎卡上（断开/错误文案），
      // 不重拉卡片就一直顶着上一次的「在线」。
      onChanged()
    } finally {
      setBusyId('')
    }
    return ok
  }

  // needsKey 直连云端 API 才要 Key 的引擎类型。mimo 与宿主 BUILTIN_KEY_ENGINES 对齐
  //（漏了它，MiMo 卡上没有 Key 入口，引擎填不了 Key 等于不可用）。
  const needsKey = (e: any) => ['xai', 'deepseek', 'glm', 'opencode-go', 'mimo', 'custom'].includes(e.type)
  const customs = engines.filter((e) => e.type === 'custom')
  // 对话路由联动（2026-12-13 补「与模型插件联动」）：preset-model 的供应商目录
  // （ctx.llm.listProviders，板块绑定下拉同源）里挂在同 id / <id>-account 下的
  // 路由即真实在线——deepseek-account（账号插件，免 Key）/xai（订阅 OAuth）/
  // herdsman/whirl。引擎卡 Key 面是「直连云端 API」的域；账号/订阅路由不经过
  // 它，测试连接 401 不影响对话。
  const routeOf = (e: any) => providers.find((p) => p.id === e.id || p.id === e.id + '-account')

  return (
    <div className="gmc-stack gmc-engine-stack">
      <div className="gmc-section-intro">
        <div>
          <strong>连接概览</strong>
          <span>{engines.length} 个引擎 · {engines.filter((engine) => engine.enabled).length} 个已启用 · {engines.filter((engine) => engine.status?.connected).length} 个在线</span>
        </div>
        <div className="gmc-section-tools">
          <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={12} />} onClick={() => { void onChanged(); void probe() }}>重新探测</Button>
          {msg && <span className="gmc-dim">{msg}</span>}
        </div>
      </div>

      <div className="gmc-engine-grid">
      {engines.map((e) => {
        const urlDraft = urlDrafts[e.id] ?? e.baseUrl
        const dirtyUrl = urlDraft !== e.baseUrl
        const busy = busyId !== ''
        return (
          <div key={e.id} className={`gmc-engine-card${e.enabled ? (e.status?.connected ? ' is-online' : ' is-idle') : ' is-disabled'}`}>
            <div className="gmc-card-head gmc-engine-head">
              <div className="gmc-engine-title">
                <span className="gmc-engine-icon"><IconSettingsOutlineRegular size={14} /></span>
                <div>
                  <span className="gmc-card-title">{e.label}</span>
                  <div className="gmc-engine-meta">
                    <Tag>{e.type}{e.isLocal ? ' · 本地' : ' · 云端'}</Tag>
                    <StatusLine status={e.status} />
                  </div>
                </div>
              </div>
              <div className="gmc-engine-switch">
                <span className="gmc-dim">启用</span>
                <Switch checked={!!e.enabled} label={`${e.label} 启用`} onChange={(v: boolean) => void act(e.id, 'saveEngine', { enabled: v }, undefined)} />
              </div>
            </div>
            <div className="gmc-engine-address">
              <Input value={urlDraft} onChange={(ev: any) => setUrlDrafts((p) => ({ ...p, [e.id]: ev.target.value }))}
                className="gmc-input" aria-label={`${e.label} 地址`} />
              {dirtyUrl && (
                <Button size="sm" disabled={busy} onClick={() => void act(e.id, 'saveEngine', { baseUrl: urlDraft }, '地址已保存').then(() => setUrlDrafts((p) => ({ ...p, [e.id]: urlDraft })))}>
                  存地址
                </Button>
              )}
            </div>
            {e.type === 'glm' && (
              <div className="gmc-row" style={{ gap: h(6), marginBottom: h(6) }}>
                <span className="gmc-dim">端点：</span>
                <Button size="sm" variant={e.baseUrl.indexOf('/coding/') > 0 ? 'outline' : 'primary'}
                  disabled={busy} onClick={() => void act(e.id, 'saveEngine', { baseUrl: 'https://open.bigmodel.cn/api/paas/v4' }, '标准端点')}>标准</Button>
                <Button size="sm" variant={e.baseUrl.indexOf('/coding/') > 0 ? 'primary' : 'outline'}
                  disabled={busy} onClick={() => void act(e.id, 'saveEngine', { baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4' }, '编码套餐端点')}>编码套餐</Button>
              </div>
            )}
            <div className="gmc-engine-actions">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'testEngine', {}, undefined).catch(() => { /* 状态已落卡，重拉即可 */ onChanged() })}>
                {busyId === e.id + 'testEngine' ? '测试中…' : '测试连接'}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'refreshEngine', {}, `已拉取目录`).catch((err) => setMsg(`${e.id}: ${err?.message || err}`))}>
                刷新目录
              </Button>
              {e.defaultModel && <span className="gmc-dim">默认模型 {e.defaultModel}</span>}
              {needsKey(e) && (
                <Button size="sm" variant="outline" onClick={() => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] }))}>
                  Key · {keyFlags[e.id] ? '已设置' : '未设置'}
                </Button>
              )}
            </div>
            {(() => {
              const route = routeOf(e)
              if (!route) return null
              return (
                <div className="gmc-dim gmc-engine-route-note">
                  <StateDot state="done" size={6} /> 对话路由 {route.id} · {route.models.length} 模型在线（板块绑定下拉同源，会话已可直接用）
                  {e.type === 'deepseek' ? ' · 账号路由免 Key，下方直连 Key 仅离线测试/其他用途' : ''}
                </div>
              )
            })()}
            {e.id === 'xai' && xaiAuth && (
              <div className="gmc-dim gmc-engine-route-note">
                {xaiAuth.mode === 'subscription-oauth' ? (
                  <>
                    <StateDot state="done" size={6} /> 订阅 OAuth 已就绪（dsh-xai-oauth 插件托管，自动续期）
                    {xaiAuth.expiresAt ? ` · 令牌有效期至 ${new Date(xaiAuth.expiresAt).toLocaleString()}` : ''}
                  </>
                ) : xaiAuth.mode === 'api-key' ? 'API Key 模式（面板手贴）' : xaiAuth.mode === 'env' ? 'XAI_API_KEY 环境变量模式' :
                  <>未接入。请用 SuperGrok / X Premium 订阅登录：设置 → 模型提供方 → xAI（Grok/X）；或在下方手贴 API Key</>}
              </div>
            )}
            {keyOpen[e.id] && needsKey(e) && (
              <div className="gmc-row" style={{ gap: h(6), marginTop: h(6) }}>
                <Input type="password" value={keyDrafts[e.id] ?? ''} onChange={(ev: any) => setKeyDrafts((p) => ({ ...p, [e.id]: ev.target.value }))}
                  placeholder={keyFlags[e.id] ? '已保存（输入新值覆盖）' : '粘贴 API Key'} className="gmc-input" aria-label={`${e.label} API Key`} />
                {/* 空输入不可「存」：宿主把空 Key 当清除（credentials.unset），留空点一下就把
                    已存的 Key 擦掉，回执却写「Key 已保存」——清除走右边的「清除」钮 */}
                <Button size="sm" disabled={busy || !(keyDrafts[e.id] ?? '').trim()} onClick={() => void act(e.id, 'setKey', { engine: e.id, key: (keyDrafts[e.id] ?? '').trim() }, 'Key 已保存（凭据体系托管）').then((ok) => { if (ok) setKeyDrafts((p) => ({ ...p, [e.id]: '' })) })}>
                  存 Key
                </Button>
                {keyFlags[e.id] && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'setKey', { engine: e.id, key: '' }, 'Key 已清除')}>清除</Button>
                )}
              </div>
            )}
          </div>
        )
      })}
      </div>

      <div className="gmc-card gmc-wide-card gmc-custom-card">
        <div className="gmc-panel-heading">
          <strong>添加自定义引擎</strong>
          <span>接入 OpenAI 兼容端点，凭据由宿主托管。</span>
        </div>
        <div className="gmc-grid3">
          <label className="gmc-field">
            <span className="gmc-dim">名称</span>
            <Input value={customForm.name} onChange={(e: any) => setCustomForm((p) => ({ ...p, name: e.target.value }))} placeholder="例如：实验室集群" className="gmc-input" aria-label="自定义引擎名称" />
          </label>
          <label className="gmc-field">
            <span className="gmc-dim">服务地址</span>
            <Input value={customForm.baseUrl} onChange={(e: any) => setCustomForm((p) => ({ ...p, baseUrl: e.target.value }))} placeholder="https://…/v1" className="gmc-input" aria-label="自定义引擎服务地址" />
          </label>
          <label className="gmc-field">
            <span className="gmc-dim">API Key（可空）</span>
            <Input type="password" value={customForm.apiKey} onChange={(e: any) => setCustomForm((p) => ({ ...p, apiKey: e.target.value }))} placeholder="粘贴凭据" className="gmc-input" aria-label="自定义引擎 API Key" />
          </label>
        </div>
        <div className="gmc-panel-actions">
          <Button size="sm" disabled={busyId !== '' || !customForm.name || !customForm.baseUrl}
            onClick={() => void act('custom', 'addCustomEngine', { ...customForm }, '已添加').then(() => setCustomForm({ name: '', baseUrl: '', apiKey: '' }))}>
            添加
          </Button>
        </div>
        {customs.length > 0 && (
          <div className="gmc-stack" style={{ marginTop: h(8), gap: h(6) }}>
            {customs.map((c) => (
              <div key={c.id} className="gmc-row" style={{ gap: h(6), alignItems: 'center' }}>
                <span>{c.label}</span>
                <span className="gmc-dim">{c.baseUrl}</span>
                <Button size="sm" variant="outline" disabled={busyId !== ''} onClick={() => void act(c.id, 'removeCustomEngine', {}, '已删除')}>删除</Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="gmc-card gmc-wide-card gmc-runtime-card">
        <div className="gmc-row" style={{ justifyContent: 'space-between' }}>
          <div style={{ fontWeight: 600 }}>本地引擎进程托管（WHIRL）</div>
          <div className="gmc-row" style={{ gap: h(6) }}>
            <Button size="sm" disabled={busyId !== ''} onClick={() => {
              setBusyId('whirl-start')
              rpc('whirlStart', { profile: 'qwen35_whirl' })
                .then((v) => setMsg(v.ok ? `WHIRL 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 qwen35_whirl` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullWhirl(); void probe() })
            }}>
              {busyId === 'whirl-start' ? '启动中（加载 35B，至多 5 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyId !== '' || !(whirl && whirl.running)}
              onClick={() => {
                setBusyId('whirl-stop')
                rpc('whirlStop')
                  .then((v) => setMsg(v.ok ? 'WHIRL 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullWhirl(); void probe() })
            }}>
              {busyId === 'whirl-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void pullWhirl()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {whirl ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={whirl.ready ? 'done' : whirl.running ? 'ongoing' : 'idle'} size={6} />
                <span>qwen35_whirl · 8126 · {whirl.ready ? `已就绪（${(whirl.served || []).join(', ')}）` : whirl.running ? '监听中，模型加载中' : '未运行'}</span>
                {whirl.owned && <Tag>宿主托管</Tag>}
              </div>
              <div className="gmc-dim">
                启动后常驻约 40 GB 内存跑 35B（UMA 显存即内存；实测解码 75–100 tok/s、预填充 1100–1500 tok/s）。对话路由 whirl / qwen35_whirl 常驻模型选择器、与引擎是否在跑无关——用 WHIRL 前先在这里启动，没起就选它，对话会报连接错误。
                {whirl.paths && !whirl.paths.binExists ? ` whirl-server.exe 缺失（${whirl.paths.bin}）` : ''}
                {whirl.paths && !whirl.paths.modelExists ? ` 档位 GGUF 缺失（${whirl.paths.model}）` : ''}
              </div>
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        <div className="gmc-row" style={{ justifyContent: 'space-between', marginTop: h(10) }}>
          <div style={{ fontWeight: 600 }}>本地引擎进程托管（ComfyUI）</div>
          <div className="gmc-row" style={{ gap: h(6) }}>
            <Button size="sm" disabled={busyId !== ''} onClick={() => {
              setBusyId('comfy-start')
              rpc('comfyStart')
                .then((v) => setMsg(v.ok ? `ComfyUI 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullComfy(); void probe() })
            }}>
              {busyId === 'comfy-start' ? '启动中（ROCm 初始化，至多 3 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyId !== '' || !(comfy && comfy.running)}
              onClick={() => {
                setBusyId('comfy-stop')
                rpc('comfyStop')
                  .then((v) => setMsg(v.ok ? 'ComfyUI 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullComfy(); void probe() })
            }}>
              {busyId === 'comfy-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void pullComfy()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {comfy ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={comfy.ready ? 'done' : comfy.running ? 'ongoing' : 'idle'} size={6} />
                <span>comfyui · 8188 · {comfy.ready ? '已就绪' : comfy.running ? '监听中，初始化中' : '未运行'}</span>
                {comfy.owned && <Tag>宿主托管</Tag>}
              </div>
              <div className="gmc-dim">
                绘梦 ComfyUI 链的引擎位：z-image-turbo / krea2 两族工作流（绑到生图能力即进绘梦）。启动加载 ROCm PyTorch（8060S iGPU）。
                {comfy.paths && !comfy.paths.dirExists ? ` main.py 缺失（${comfy.paths.dir}）` : ''}
                {comfy.paths && !comfy.paths.pythonStandalone ? ` 警告：未找到 standalone-env（ROCm），将用系统 Python（CPU-only）` : ''}
              </div>
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        <div className="gmc-row" style={{ justifyContent: 'space-between', marginTop: h(10) }}>
          <div style={{ fontWeight: 600 }}>本地引擎进程托管（Breeze TTS）</div>
          <div className="gmc-row" style={{ gap: h(6) }}>
            <Button size="sm" disabled={busyId !== ''} onClick={() => {
              setBusyId('breeze-start')
              rpc('breezeStart')
                .then((v) => setMsg(v.ok ? `Breeze 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullBreeze(); void probe() })
            }}>
              {busyId === 'breeze-start' ? '启动中（加载模型，至多 2 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyId !== '' || !(breeze && breeze.running)}
              onClick={() => {
                setBusyId('breeze-stop')
                rpc('breezeStop')
                  .then((v) => setMsg(v.ok ? 'Breeze 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullBreeze(); void probe() })
            }}>
              {busyId === 'breeze-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void pullBreeze()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {breeze ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={breeze.ready ? 'done' : breeze.running ? 'ongoing' : 'idle'} size={6} />
                <span>breeze-server · 8012 · {breeze.ready ? `已就绪（${breeze.facts?.voices ?? '?'} 条声线）` : breeze.running ? '监听中，模型加载中' : '未运行'}</span>
                {breeze.owned && <Tag>宿主托管</Tag>}
              </div>
              <div className="gmc-dim">
                朗读与绘梦配音的本机语音引擎。默认不跑：用朗读前在这里启动，不用就停——停着时聊天回复下方的喇叭按钮不出现，启动后约 15 秒内回来。
                {breeze.paths && !breeze.paths.binExists ? ` breeze-server.exe 缺失（${breeze.paths.binDir} 下没找到 breeze-tts-2-*）` : ''}
                {breeze.paths && !breeze.paths.modelExists ? ` 模型 GGUF 缺失（${breeze.paths.model}）` : ''}
              </div>
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        <div className="gmc-row" style={{ justifyContent: 'space-between', marginTop: h(10) }}>
          <div style={{ fontWeight: 600 }}>本地引擎进程托管（Llama）</div>
          <div className="gmc-row" style={{ gap: h(6) }}>
            <Select
              value={llamaProfile}
              onChange={setLlamaProfile}
              style={{ width: 'auto' }}
              options={((llama && llama.profiles) || [
                { id: 'qwen35', label: 'qwen3.6-35b-a3b-mtp（自管 llama）' },
                { id: 'qwen4', label: 'qwen4-35b-a3b 无限制 + MTP（自管 llama）' },
              ]).map((p) => ({ value: p.id, label: p.label }))}
            />
            <Button size="sm" disabled={busyId !== ''} onClick={() => {
              setBusyId('llama-start')
              rpc('llamaStart', { profile: llamaProfile })
                .then((v) => setMsg(v.ok ? `Llama 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 ${(v.facts && v.facts.served && v.facts.served[0]) || v.profile}` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullLlama(); void probe() })
            }}>
              {busyId === 'llama-start' ? '启动中（加载 35B，至多 5 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyId !== '' || !(llama && llama.running)}
              onClick={() => {
                setBusyId('llama-stop')
                rpc('llamaStop')
                  .then((v) => setMsg(v.ok ? 'Llama 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullLlama(); void probe() })
            }}>
              {busyId === 'llama-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void pullLlama()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {llama ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={llama.ready ? 'done' : llama.running ? 'ongoing' : 'idle'} size={6} />
                <span>{(llama.activeProfile || llamaProfile) || 'llama'} · 8124 · {llama.ready ? `已就绪（${(llama.facts && llama.facts.served || []).join(', ')}）` : llama.running ? '监听中，模型加载中' : '未运行'}</span>
                {llama.owned && <Tag>宿主托管</Tag>}
              </div>
              <div className="gmc-dim">
                对话路由 llama（qwen35 / qwen4）常驻模型选择器、与引擎是否在跑无关——用 Llama 前先在这里启动，没起就选它，对话会报连接错误。换档位要先停止再启动（同端口一次一个档位）。qwen35 缺省不思考（绑定/选模型给推理档才思考），qwen4 无限制版思考原生。qwen4 是 42.8 GB + 256K 上下文的大档（原生 1M 在本机装不下，256K 是 f16 KV 不降质最大安全档）：跑它之前先停掉 WHIRL，两份 35B 同驻会顶满物理内存。
                {llama.paths && !llama.paths.binExists ? ` llama-server.exe 缺失（${llama.paths.bin}）` : ''}
                {llama.paths && (llama.paths.profiles || []).filter((p: any) => !p.modelExists).map((p: any) => ` 档位 GGUF 缺失（${p.model}）`).join('')}
              </div>
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        <div className="gmc-row" style={{ justifyContent: 'space-between', marginTop: h(10) }}>
          <div style={{ fontWeight: 600 }}>本地引擎进程托管（Qwenox）</div>
          <div className="gmc-row" style={{ gap: h(6) }}>
            <Button size="sm" disabled={busyId !== ''} onClick={() => {
              setBusyId('qwenox-start')
              rpc('qwenoxStart', {})
                .then((v) => setMsg(v.ok ? `Qwenox 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 ${(v.facts && v.facts.served && v.facts.served[0]) || v.profile}` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullQwenox(); void probe() })
            }}>
              {busyId === 'qwenox-start' ? '启动中（Heretic 36GB，至多 10 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyId !== '' || !(qwenox && qwenox.running)}
              onClick={() => {
                setBusyId('qwenox-stop')
                rpc('qwenoxStop')
                  .then((v) => setMsg(v.ok ? 'Qwenox 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullQwenox(); void probe() })
            }}>
              {busyId === 'qwenox-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void pullQwenox()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {qwenox ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={qwenox.ready ? 'done' : qwenox.running ? 'ongoing' : 'idle'} size={6} />
                <span>{(qwenox.activeProfile) || 'qwenox'} · 8731 · {qwenox.ready ? `已就绪（${(qwenox.facts && qwenox.facts.served || []).join(', ')}）` : qwenox.running ? '监听中，模型加载中' : '未运行'}</span>
                {qwenox.owned && <Tag>宿主托管</Tag>}
              </div>
              <div className="gmc-dim">
                对话路由 qwenox（qwen4-heretic）常驻模型选择器、与引擎是否在跑无关——用 Qwenox 前先在这里启动，没起就选它，对话会报连接错误。跑的是 Heretic v3 UD-Q4_K_XL（36.2GB + 256K 上下文，KV q8 分页）：思考开关走请求体顶层 enable_thinking / reasoning_effort（选推理档即生效）。与 Llama / WHIRL 内存互斥（35B 级两份同驻顶满物理内存，两侧启动按钮都会拦）；引擎本体 8730 + API 8731 双口，停止会整树清。实测同权重比 Llama 预填快约 2.2 倍、生成快约 25%。
                {qwenox.paths && !qwenox.paths.pkgExists ? ` 运行包缺失（${qwenox.paths.pkg}）` : ''}
                {qwenox.paths && !qwenox.paths.bashExists ? ' bash.exe 缺失（设 GAEA_QWENOX_BASH）' : ''}
                {qwenox.paths && (qwenox.paths.profiles || []).filter((p: any) => !p.modelExists).map((p: any) => ` 档位 GGUF 缺失（${p.model}）`).join('')}
              </div>
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        <div className="gmc-row" style={{ justifyContent: 'space-between', marginTop: h(10) }}>
          <div style={{ fontWeight: 600 }}>本地引擎探活</div>
          <Button size="sm" variant="outline" onClick={() => void probe()}>探活</Button>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {localRows.map((r) => (
            <div key={r.id} className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
              <StateDot state={r.up ? 'done' : 'idle'} size={6} />
              <span>{r.label}</span>
              <span className="gmc-dim">{r.baseUrl}</span>
              <span className="gmc-dim">{r.up ? `up · ${r.latencyMs}ms` : 'down'}</span>
            </div>
          ))}
          {!localRows.length && <div className="gmc-dim">探活中…</div>}
        </div>
        <div className="gmc-dim" style={{ marginTop: h(6) }}>strata 进程托管待后续同构迁入；无空闲自动停（对话流量在 DSH 侧，宿主看不到用量），停止请用上方按钮。</div>
      </div>
    </div>
  )
}

// ── 面板骨架 ────────────────────────────────────────────────────

function LoadingPanel({ rows = 5 }: { rows?: number }) {
  return (
    <div className="gmc-loading" role="status" aria-label="正在读取模型中心">
      {Array.from({ length: rows }, (_, index) => <span key={index} />)}
    </div>
  )
}

function ModelCenterPanel() {
  const [tab, setTab] = useState('bindings')
  const [bindingsSnap, setBindingsSnap] = useState<BindingsSnapshot | null>(null)
  const [providers, setProviders] = useState<Array<any>>([])
  const [engines, setEngines] = useState<Array<any>>([])
  const [caps, setCaps] = useState<Record<string, any> | null>(null)
  const [keyFlags, setKeyFlags] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const [bindingsLoading, setBindingsLoading] = useState(true)
  const [enginesLoading, setEnginesLoading] = useState(true)

  const pullBindings = useCallback(async () => {
    setBindingsLoading(true)
    setError('')
    try {
      const [b, m] = await Promise.all([rpc('getBindings'), rpc('getModels')])
      setBindingsSnap(b)
      setProviders(m.providers || [])
    } catch (e: any) {
      setError(String(e?.message || e))
    } finally {
      setBindingsLoading(false)
    }
  }, [])
  const pullEngines = useCallback(async () => {
    setEnginesLoading(true)
    setError('')
    try {
      const [e, k, c] = await Promise.all([rpc('listEngines'), rpc('listKeys'), rpc('listCapabilities')])
      setEngines(e.engines || [])
      setKeyFlags(k.keys || {})
      setCaps(c.capabilities || {})
    } catch (e: any) {
      setError(String(e?.message || e))
    } finally {
      setEnginesLoading(false)
    }
  }, [])

  useEffect(() => {
    void pullBindings()
    void pullEngines()
  }, [pullBindings, pullEngines])
  // 切页签即重拉（登录 xAI / 外部改动后，数据面可能已变；不做轮询）
  useEffect(() => {
    if (tab === 'bindings') void pullBindings()
    else void pullEngines()
  }, [tab, pullBindings, pullEngines])

  const activeMeta = TAB_META[tab] || TAB_META.bindings
  const onlineEngines = engines.filter((engine) => engine.status?.connected).length
  const enabledEngines = engines.filter((engine) => engine.enabled).length
  const engineModelCount = engines.reduce((sum, engine) => sum + (engine.models?.length || 0), 0)
  const providerModelCount = providers.reduce((sum, provider) => sum + (provider.models?.length || 0), 0)
  const modelCount = Math.max(engineModelCount, providerModelCount)
  const capabilityCount = Object.values(caps || {}).filter((row: any) => row?.engine && row?.model).length
  // 首拉前的兜底清单与宿主 discoverBoards 同文（宿主以运行树预设为准：按声明 order
  // 排，ACP 接管席三行不进）——旧兜底硬编码五个，漏了 code / pantheon / pantheon-gaea
  //（2026-12-19 审计）。
  const FALLBACK_BOARDS: Array<{ board: string; preset: string }> = [
    { board: '编程·标准', preset: 'standard' }, { board: '聊天', preset: 'chat' }, { board: '编程', preset: 'code' },
    { board: '造价', preset: 'cost' }, { board: '众神殿', preset: 'pantheon' }, { board: '方案', preset: 'proposal' },
    { board: '文学', preset: 'wenxue' }, { board: '众神殿·Gaea', preset: 'pantheon-gaea' },
  ]
  const routeBoards: Array<{ board: string; preset: string }> = bindingsSnap?.boards?.length
    ? bindingsSnap.boards
    : FALLBACK_BOARDS
  // 实时路由条：钉了目录外模型的路径（未绑定的板块看全局默认）前缀 ⚠，一眼看出哪条新会话会落空
  const routeDead = (preset: string) => {
    const issues: BindingIssue[] = bindingsSnap?.issues || []
    const target = bindingsSnap?.bindings?.[preset] ? preset : '(default)'
    return issues.some((issue) => issue.preset === target && issue.kind === 'not-in-catalog')
  }
  const routeLabel = (preset: string) => {
    const bound = bindingsSnap?.bindings?.[preset] || bindingsSnap?.defaultModel
    if (!bound) return bindingsLoading ? '读取中' : '未绑定'
    return `${routeDead(preset) ? '⚠ ' : ''}${bound.provider || '默认'} / ${bound.model || '未选模型'}`
  }
  const activeLoading = tab === 'bindings' ? bindingsLoading : enginesLoading
  const activeReady = tab === 'bindings' ? !!bindingsSnap : engines.length > 0
  const refreshCurrent = () => tab === 'bindings' ? void pullBindings() : void pullEngines()

  return (
    <div className="gmc-root">
      <style>{CSS_TEXT}</style>
      <div className="gmc-shell">
        <header className="gmc-topbar">
          <div className="gmc-identity">
            <span className="gmc-brand-mark"><PanelIcon /></span>
            <div>
              <span className="gmc-kicker">MODEL CONTROL ROOM / GAEA</span>
              <h1>模型中心</h1>
              <p>先看哪条路可用，再决定谁来跑。引擎、能力与会话路由都在这里。</p>
            </div>
          </div>
          <div className="gmc-summary" aria-label="模型中心概览">
            <div className="gmc-summary-item">
              <span>引擎在线</span>
              <strong>{onlineEngines}<small> / {engines.length || 0}</small></strong>
              <em>{enabledEngines} 个启用</em>
            </div>
            <div className="gmc-summary-item">
              <span>可用模型</span>
              <strong>{modelCount || 0}</strong>
              <em>{providers.length || engines.length} 个来源</em>
            </div>
            <div className="gmc-summary-item">
              <span>能力绑定</span>
              <strong>{capabilityCount}<small> / {CAPABILITIES.length}</small></strong>
              <em>{capabilityCount === CAPABILITIES.length ? '全部就绪' : '有待绑定'}</em>
            </div>
          </div>
        </header>

        {tab === 'bindings' ? <section className="gmc-route-band" aria-label="板块实时路由">
          <div className="gmc-route-band-title">
            <span><i aria-hidden="true" />LIVE ROUTING</span>
            <strong>新会话承接路径</strong>
          </div>
          <div className="gmc-route-band-list">
            {routeBoards.map((route) => (
              <button type="button" key={route.preset} className={routeDead(route.preset) ? 'is-dead' : undefined}
                onClick={() => setTab('bindings')} title={`${presetDisplayName(route)}：${routeLabel(route.preset)}`}>
                <span>{presetDisplayName(route)}</span>
                <strong>{routeLabel(route.preset)}</strong>
              </button>
            ))}
          </div>
        </section> : null}

        <div className="gmc-workbench">
          <aside className="gmc-nav">
            <nav className="gmc-nav-list" aria-label="模型中心工作区">
              {Object.entries(TAB_META).map(([id, meta]) => {
                const detail = id === 'bindings'
                  ? `${bindingsSnap?.boards?.length || routeBoards.length} 个预设`
                  : id === 'models'
                    ? `${modelCount || 0} 个模型`
                    : `${onlineEngines} / ${engines.length || 0} 在线`
                return (
                  <button
                    key={id}
                    type="button"
                    className={`gmc-nav-item${tab === id ? ' is-active' : ''}`}
                    aria-current={tab === id ? 'page' : undefined}
                    title={meta.description}
                    onClick={() => setTab(id)}
                  >
                    <span className="gmc-nav-icon"><TabIcon tab={id} /></span>
                    <span className="gmc-nav-copy">
                      <strong>{meta.label}</strong>
                    </span>
                    <span className="gmc-nav-detail">{detail}</span>
                  </button>
                )
              })}
            </nav>
          </aside>

          <main className="gmc-workspace">
            <header className="gmc-workspace-head">
              <div className="gmc-workspace-title">
                <span>{activeMeta.label}</span>
                <strong>{activeMeta.title}</strong>
                <p>{activeMeta.description}</p>
              </div>
              <div className="gmc-workspace-actions">
                <span className={`gmc-live${error ? ' is-error' : ''}`}>
                  {error ? <IconWarningTriangleOutlineRegular size={12} /> : <IconCheckCircleOutlineRegular size={12} />}
                  {error ? '连接异常' : activeLoading ? '同步中' : '已同步'}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<IconRefreshOutlineRegular size={12} className={activeLoading ? 'gmc-spin' : undefined} />}
                  disabled={activeLoading}
                  onClick={refreshCurrent}
                >
                  刷新
                </Button>
              </div>
            </header>

            {error && (
              <div className="gmc-error" role="alert">
                <IconWarningTriangleOutlineRegular size={15} />
                <div><strong>模型数据读取失败</strong><span>{error}</span></div>
                <Button size="sm" variant="outline" onClick={refreshCurrent}>重试</Button>
              </div>
            )}

            <div className="gmc-workspace-scroll">
              {activeLoading && !activeReady ? (
                <LoadingPanel rows={tab === 'engines' ? 6 : 5} />
              ) : (
                <>
                  {tab === 'bindings' && <BindingsTab bindingsSnap={bindingsSnap} providers={providers} onChanged={() => void pullBindings()} />}
                  {tab === 'models' && <CapabilitiesTab engines={engines} caps={caps} onChanged={() => void pullEngines()} />}
                  {tab === 'engines' && <EnginesTab engines={engines} keyFlags={keyFlags} providers={providers} onChanged={() => void pullEngines()} />}
                </>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" />
      <path d="M9 9h6v6H9Z" />
      <path d="M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5" />
    </svg>
  )
}

const CSS_TEXT = `
/* Routing console: theme-derived signal language on a quiet instrument surface. */
.gmc-root{
  --gmc-accent:color-mix(in srgb,var(--dsw-alias-state-warn-label) 68%,var(--dsw-alias-label-primary));
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 11%,transparent);
  --gmc-accent-wash:color-mix(in srgb,var(--gmc-accent) 6%,transparent);
  --gmc-paper:var(--dsw-alias-bg-base);
  --gmc-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,var(--gmc-paper));
  --gmc-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--gmc-paper));
  --gmc-surface-deep:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 76%,var(--gmc-paper));
  --gmc-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gmc-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);
  --gmc-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 68%,var(--gmc-paper));
  --gmc-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gmc-ink:var(--dsw-alias-tooltip-bg);
  --gmc-ink-2:color-mix(in srgb,var(--gmc-ink) 86%,var(--dsw-alias-state-warn-primary));
  --gmc-ink-3:color-mix(in srgb,var(--gmc-ink-2) 82%,var(--dsw-alias-state-business-primary));
  --gmc-on-ink:var(--dsw-alias-tooltip-label);
  --gmc-on-ink-muted:color-mix(in srgb,var(--gmc-on-ink) 70%,var(--gmc-ink));
  --gmc-accent-on-ink:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 52%,var(--gmc-on-ink));
  --gmc-alert-on-ink:color-mix(in srgb,var(--dsw-alias-state-error-primary) 54%,var(--gmc-on-ink));
  --gmc-ease:cubic-bezier(.22,.78,.22,1);
  position:relative;
  isolation:isolate;
  container-type:inline-size;
  container-name:gaea-modelcenter;
  width:100%;height:100%;overflow:hidden;box-sizing:border-box;
  color:var(--dsw-alias-label-primary);
  font-size:13px;
  line-height:1.5;
  background:
    radial-gradient(900px 380px at 5% -12%,color-mix(in srgb,var(--gmc-accent) 9%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 96%,var(--gmc-surface-deep)),var(--gmc-paper));
}
.gmc-root *,.gmc-root *::before,.gmc-root *::after{box-sizing:border-box;}
.gmc-root button,.gmc-root input,.gmc-root select{font:inherit;}
.gmc-root :is(button,input,select,[tabindex]):focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;}
.gmc-root::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:radial-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) .7px,transparent .7px);
  background-size:22px 22px;opacity:.28;
  -webkit-mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 62%);
  mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 62%);
}
.gmc-shell{position:relative;z-index:0;width:min(100%,1500px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:24px 28px 26px;}
.gmc-topbar{
  display:flex;align-items:center;justify-content:space-between;gap:28px;padding:4px 2px 0;
  border:0;border-radius:0;background:transparent;box-shadow:none;
  animation:gmc-enter .52s var(--gmc-ease) both;
}
.gmc-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gmc-brand-mark{
  width:52px;height:52px;flex:none;display:grid;place-items:center;border:0;border-radius:17px;
  background:linear-gradient(145deg,var(--gmc-ink-2),var(--gmc-ink));color:var(--gmc-accent-on-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 12%,transparent),0 20px 38px -24px color-mix(in srgb,var(--gmc-ink) 72%,transparent);
}
.gmc-brand-mark svg{width:22px;height:22px;}
.gmc-kicker{color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.14em;}
.gmc-identity h1{
  margin:4px 0 3px;font-family:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC",sans-serif);
  font-size:36px;font-weight:720;line-height:1.04;letter-spacing:-.05em;
}
.gmc-identity p{margin:0;color:var(--gmc-muted);font-size:12.5px;line-height:1.5;}
.gmc-summary{
  min-width:432px;display:grid;grid-template-columns:repeat(3,minmax(124px,1fr));gap:0;
  overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;
}
.gmc-summary-item{
  min-width:0;padding:3px 20px;border:0!important;border-left:1px solid var(--gmc-line)!important;border-radius:0;
  background:transparent!important;box-shadow:none!important;
}
.gmc-summary-item:first-child{padding-left:0;border-left:0!important;}
.gmc-summary-item span{display:block;color:var(--gmc-muted);font-size:10.5px;font-weight:620;letter-spacing:.05em;}
.gmc-summary-item strong{display:block;margin-top:4px;color:var(--dsw-alias-label-primary);font-family:var(--gmc-mono);font-size:30px;font-weight:650;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums;}
.gmc-summary-item:first-child strong{color:var(--gmc-accent);}
.gmc-summary-item strong small{margin-left:2px;color:var(--gmc-muted);font-size:14px;font-weight:520;letter-spacing:-.02em;}
.gmc-summary-item em{display:block;margin-top:5px;overflow:hidden;color:var(--gmc-muted);font-size:10.5px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}

.gmc-route-band{
  position:relative;isolation:isolate;flex:none;min-width:0;overflow:hidden;
  display:grid;grid-template-columns:190px minmax(0,1fr);align-items:stretch;
  border:0;border-radius:22px;color:var(--gmc-on-ink);
  background:linear-gradient(112deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 66%,var(--gmc-ink-3) 100%);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 9%,transparent),0 26px 52px -38px color-mix(in srgb,var(--gmc-ink) 82%,transparent);
  animation:gmc-enter .56s .04s var(--gmc-ease) both;
}
.gmc-route-band::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background:radial-gradient(circle at 91% -8%,color-mix(in srgb,var(--gmc-accent-on-ink) 25%,transparent),transparent 30%),linear-gradient(90deg,transparent 69%,color-mix(in srgb,var(--gmc-on-ink) 3%,transparent));
}
.gmc-route-band-title{
  min-width:0;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:16px 20px;
  border-right:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);background:transparent;
}
.gmc-route-band-title span{display:inline-flex;align-items:center;gap:8px;color:var(--gmc-accent-on-ink);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.13em;}
.gmc-route-band-title i{width:7px;height:7px;border-radius:50%;background:var(--gmc-accent-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-accent-on-ink) 12%,transparent);}
.gmc-route-band-title strong{color:var(--gmc-on-ink-muted);font-size:11.5px;font-weight:480;line-height:1.4;}
.gmc-route-band-list{position:relative;min-width:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));}
.gmc-route-band-list::before{
  content:"";position:absolute;left:29px;right:29px;top:20px;height:1px;pointer-events:none;
  background:linear-gradient(90deg,color-mix(in srgb,var(--gmc-accent-on-ink) 54%,transparent),color-mix(in srgb,var(--gmc-on-ink) 12%,transparent) 72%,color-mix(in srgb,var(--gmc-accent-on-ink) 48%,transparent));
}
.gmc-route-band-list button{
  position:relative;min-width:0;display:flex;flex-direction:column;justify-content:flex-start;gap:5px;
  padding:14px 16px 13px;border:0!important;border-left:1px solid color-mix(in srgb,var(--gmc-on-ink) 8%,transparent);border-radius:0;
  background:transparent;color:var(--gmc-on-ink);text-align:left;cursor:pointer;
  transition:background-color .24s var(--gmc-ease),transform .24s var(--gmc-ease);
}
.gmc-route-band-list button:first-child{border-left:0;}
.gmc-route-band-list button::before{
  content:"";position:absolute;left:16px;top:16px;z-index:1;width:9px;height:9px;border-radius:50%;
  background:var(--gmc-ink);border:2px solid var(--gmc-accent-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-accent-on-ink) 10%,transparent);
  transition:transform .24s var(--gmc-ease),background-color .24s var(--gmc-ease);
}
.gmc-route-band-list button:hover{background:color-mix(in srgb,var(--gmc-on-ink) 6%,transparent);transform:translateY(-1px);}
.gmc-route-band-list button:hover::before{transform:scale(1.16);background:var(--gmc-accent-on-ink);}
.gmc-route-band-list button:active{transform:translateY(1px);}
.gmc-route-band-list button:focus-visible{outline-color:var(--gmc-accent-on-ink);outline-offset:-3px;}
.gmc-route-band-list button span{margin-top:16px;color:var(--gmc-on-ink-muted);font-size:10.5px;font-weight:620;letter-spacing:.04em;}
.gmc-route-band-list button strong{min-width:0;overflow:hidden;color:var(--gmc-on-ink);font-family:var(--gmc-mono);font-size:10.5px;font-weight:520;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-band-list button.is-dead::before{border-color:var(--gmc-alert-on-ink);background:var(--gmc-alert-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-alert-on-ink) 14%,transparent);}
.gmc-route-band-list button.is-dead span{color:var(--gmc-alert-on-ink);}

.gmc-workbench{
  flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:0;overflow:hidden;
  border-radius:26px;background:var(--gmc-surface);
  box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 34px 78px -54px color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent);
  animation:gmc-enter .62s .08s var(--gmc-ease) both;
}
.gmc-nav{flex:none;min-height:0;overflow:hidden;border:0;border-radius:0;background:var(--gmc-surface-deep);box-shadow:none;}
.gmc-nav-head,.gmc-nav-note{display:none;}
.gmc-nav-list{flex:none;min-height:0;overflow:visible;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:0 8px;}
.gmc-nav-item{
  position:relative;width:100%;min-height:76px;display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:12px;
  padding:14px 16px;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;
  transition:background-color .24s var(--gmc-ease),color .24s var(--gmc-ease);
}
.gmc-nav-item::after{
  content:"";position:absolute;left:16px;right:16px;bottom:0;height:2px;border-radius:2px 2px 0 0;
  background:var(--gmc-accent);transform:scaleX(0);transform-origin:left;
  transition:transform .34s var(--gmc-ease);
}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,transparent);color:var(--dsw-alias-label-primary);}
.gmc-nav-item.is-active{border:0;background:var(--gmc-surface);color:var(--dsw-alias-label-primary);box-shadow:none;}
.gmc-nav-item.is-active::after{transform:scaleX(1);}
.gmc-nav-icon{
  width:38px;height:38px;display:grid;place-items:center;border:0;border-radius:12px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);
  box-shadow:inset 0 0 0 1px var(--gmc-line);
  transition:background-color .24s var(--gmc-ease),color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease),transform .24s var(--gmc-ease);
}
.gmc-nav-item:hover .gmc-nav-icon{transform:translateY(-1px);}
.gmc-nav-item.is-active .gmc-nav-icon{background:color-mix(in srgb,var(--gmc-accent) 12%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 24%,transparent);}
.gmc-nav-copy{min-width:0;display:flex;flex-direction:column;gap:0;}
.gmc-nav-copy strong{font-size:14px;font-weight:660;line-height:1.3;letter-spacing:-.01em;}
.gmc-nav-copy small{display:none;}
.gmc-nav-detail{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-accent);}

.gmc-workspace{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:0;border-radius:0;background:var(--gmc-surface);box-shadow:none;}
.gmc-workspace-head{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 22px;
  border-bottom:1px solid var(--gmc-line);border-radius:0;background:transparent;
}
.gmc-workspace-title{min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;}
.gmc-workspace-title>span{grid-column:auto;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.09em;}
.gmc-workspace-title strong{font-family:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC",sans-serif);font-size:21px;font-weight:700;line-height:1.15;letter-spacing:-.035em;}
.gmc-workspace-title p{margin:0 0 0 2px;color:var(--gmc-muted);font-size:12px;line-height:1.5;}
.gmc-workspace-actions{display:flex;align-items:center;gap:8px;flex:none;}
.gmc-workspace-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:18px 20px 22px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 17%,transparent) transparent;}
.gmc-live{display:inline-flex;align-items:center;gap:5px;min-height:34px;padding:0 11px;border:1px solid var(--gmc-line);border-radius:999px;background:var(--gmc-surface-strong);font-size:11px;font-weight:600;white-space:nowrap;}
.gmc-stack{min-width:0;display:flex;flex-direction:column;gap:16px;animation:gmc-content-in .34s var(--gmc-ease) both;}
.gmc-row{min-width:0;display:flex;}
.gmc-split{justify-content:space-between;align-items:center;gap:14px;}
.gmc-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;}
.gmc-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.gmc-field{min-width:0;display:flex;flex-direction:column;gap:6px;font-size:11px;}
.gmc-field>.gmc-dim{margin:0;color:var(--gmc-muted);font-size:11px;font-weight:580;letter-spacing:.01em;}
.gmc-dim{color:var(--gmc-muted);font-size:12px;line-height:1.55;}
.gmc-danger{color:var(--gmc-danger);font-size:12px;}
.gmc-select{
  width:100%;height:38px;min-width:0;padding:0 11px;border:1px solid var(--gmc-line-strong);border-radius:11px;
  background:var(--gmc-surface-strong);color:var(--dsw-alias-label-primary);font-size:12.5px;
  transition:border-color .22s var(--gmc-ease),background-color .22s var(--gmc-ease),box-shadow .22s var(--gmc-ease);
}
.gmc-select:hover{border-color:color-mix(in srgb,var(--gmc-accent) 24%,var(--gmc-line-strong));}
.gmc-input{min-width:0;font-size:12.5px;border-radius:11px;}
.gmc-root :is(input,select,[role="combobox"]){min-width:0;}

.gmc-root button[class*="_button"]{
  min-height:34px;padding-inline:12px;border-radius:10px;font-size:12px;font-weight:620;
  transition:background-color .22s var(--gmc-ease),border-color .22s var(--gmc-ease),color .22s var(--gmc-ease),transform .22s var(--gmc-ease),opacity .22s var(--gmc-ease);
}
.gmc-root button[class*="_outline"]{border:1px solid var(--gmc-line-strong);background:var(--gmc-surface-strong);color:var(--dsw-alias-label-primary);}
.gmc-root button[class*="_outline"]:hover:not(:disabled){border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line-strong));background:color-mix(in srgb,var(--gmc-accent) 6%,var(--gmc-surface-strong));}
.gmc-root button[class*="_primary"]{border-color:transparent;background:var(--gmc-ink);color:var(--gmc-on-ink);}
.gmc-root button[class*="_primary"]:hover:not(:disabled){background:var(--gmc-ink-2);}
.gmc-root button:disabled{opacity:.43;cursor:not-allowed;}
.gmc-root button:active:not(:disabled){transform:translateY(1px);}
.gmc-root [class*="_tag"]{padding:3px 7px;font-size:10px;font-weight:620;line-height:1.25;letter-spacing:.01em;}
.gmc-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}

.gmc-default-route{
  display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:14px;padding:15px 18px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 18%,var(--gmc-line));border-radius:18px;
  background:linear-gradient(100deg,color-mix(in srgb,var(--gmc-accent) 8%,var(--gmc-surface-strong)),var(--gmc-surface-strong) 58%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
}
.gmc-default-route-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:0 14px 28px -18px color-mix(in srgb,var(--gmc-ink) 76%,transparent);}
.gmc-default-route-title{font-size:14px;font-weight:680;letter-spacing:-.015em;}
.gmc-default-route-value{flex:none;max-width:58%;}
.gmc-default-route-value [class*="_tag"]{display:block;max-width:100%;overflow:hidden;padding:7px 10px;border-radius:10px;font-family:var(--gmc-mono);text-overflow:ellipsis;white-space:nowrap;}
.gmc-inline-alert{margin-top:7px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-inline-alert.is-danger{padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--gmc-danger) 8%,transparent);color:var(--gmc-danger);}

.gmc-binding-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch;}
.gmc-binding-card{
  position:relative;min-width:0;height:100%;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:12px 14px;
  padding:15px 16px 15px 20px;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-binding-card::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);transition:background-color .24s var(--gmc-ease);}
.gmc-binding-card.is-bound::before{background:var(--gmc-accent);}
.gmc-binding-card.is-dirty{border-color:color-mix(in srgb,var(--gmc-warn) 38%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-warn) 4%,var(--gmc-surface-strong));}
.gmc-binding-card.is-dirty::before{background:var(--gmc-warn);}
.gmc-binding-card.is-invalid{border-color:color-mix(in srgb,var(--gmc-danger) 30%,var(--gmc-line));}
.gmc-binding-card.is-invalid::before{background:var(--gmc-danger);}
.gmc-binding-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-binding-id{grid-column:1;grid-row:1;min-width:0;display:flex;align-items:flex-start;gap:11px;}
.gmc-board-glyph{width:36px;height:36px;flex:none;display:grid;place-items:center;border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);font-family:var(--dsw-font-family-brand,"PingFang SC",sans-serif);font-size:15px;font-weight:700;box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-binding-card.is-bound .gmc-board-glyph{background:color-mix(in srgb,var(--gmc-accent) 11%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 21%,transparent);}
.gmc-binding-ident{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:6px;}
.gmc-binding-name{min-width:0;display:flex;align-items:baseline;gap:8px;}
.gmc-binding-name strong{font-size:15px;font-weight:680;line-height:1.2;letter-spacing:-.02em;}
.gmc-binding-name code{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;}
.gmc-binding-ident>[class*="_tag"]{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-binding-controls{grid-column:1/-1;grid-row:2;display:grid!important;grid-template-columns:minmax(0,1.05fr) minmax(0,1.3fr) minmax(88px,.62fr)!important;gap:9px!important;margin:0!important;}
.gmc-binding-actions{grid-column:2;grid-row:1;align-self:start;display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;}
.gmc-binding-warning{flex-basis:100%;color:var(--gmc-warn);font-size:11px;line-height:1.4;text-align:right;}
.gmc-binding-feedback{grid-column:1/-1;padding:0 2px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-binding-feedback.is-danger{color:var(--gmc-danger);}
.gmc-binding-card:last-child:nth-child(odd){grid-column:1/-1;grid-template-columns:minmax(210px,.72fr) minmax(420px,1.75fr) auto;align-items:center;gap:14px 16px;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:2;grid-row:1;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:3;grid-row:1;align-self:center;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:2/-1;}

.gmc-savebar{
  position:sticky;bottom:-23px;z-index:3;display:flex;align-items:center;gap:12px;padding:13px 16px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line));border-radius:16px;
  background:color-mix(in srgb,var(--gmc-surface-strong) 95%,var(--gmc-paper));
  box-shadow:0 -18px 28px -26px color-mix(in srgb,var(--dsw-alias-label-primary) 46%,transparent),inset 0 1px 0 var(--gmc-sheen);
}
.gmc-savebar>div{margin-right:auto;min-width:0;}
.gmc-savebar strong{display:block;font-size:13px;font-weight:670;}
.gmc-savebar>span{max-width:40%;text-align:right;font-size:11px;}
.gmc-note{padding:10px 13px;border-left:2px solid var(--gmc-accent);border-radius:0 10px 10px 0;background:var(--gmc-accent-wash);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;}

.gmc-section-intro,.gmc-section-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:0 2px;}
.gmc-section-intro>div:first-child,.gmc-section-head>div{min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;gap:5px 10px;}
.gmc-section-intro strong,.gmc-section-head strong{font-size:16px;font-weight:690;line-height:1.25;letter-spacing:-.025em;}
.gmc-section-intro span,.gmc-section-head span{color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-section-tools{display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;}
.gmc-section-tools>.gmc-dim{max-width:440px;overflow:hidden;text-align:right;text-overflow:ellipsis;white-space:nowrap;}

.gmc-capability-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch;}
.gmc-capability-card{
  position:relative;min-width:0;height:100%;display:flex;flex-direction:column;gap:12px;padding:14px 16px;overflow:hidden;
  border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-capability-card::before{content:"";position:absolute;left:0;top:13px;bottom:13px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);}
.gmc-capability-card.is-bound::before{background:var(--gmc-accent);}
.gmc-capability-card.is-unbound{border-color:var(--gmc-line);background:color-mix(in srgb,var(--gmc-paper) 72%,var(--gmc-surface-strong));}
.gmc-capability-card.is-editing{border-color:color-mix(in srgb,var(--gmc-accent) 32%,var(--gmc-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--gmc-accent) 6%,transparent),inset 0 1px 0 var(--gmc-sheen);}
.gmc-capability-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-capability-card.is-editing:hover{border-color:color-mix(in srgb,var(--gmc-accent) 32%,var(--gmc-line));}
.gmc-capability-card:last-child:nth-child(odd){grid-column:1/-1;}
.gmc-capability-card .gmc-card-head{align-items:center;gap:16px;}
.gmc-capability-title{min-width:0;display:grid;grid-template-columns:38px minmax(0,1fr);align-items:center;gap:12px;}
.gmc-capability-title>div{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;}
.gmc-capability-title .gmc-card-title{font-size:14.5px;font-weight:680;letter-spacing:-.015em;}
.gmc-capability-title .gmc-dim{font-size:11.5px;}
.gmc-capability-icon,.gmc-engine-icon{width:36px;height:36px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-capability-card.is-bound .gmc-capability-icon,.gmc-engine-card.is-online .gmc-engine-icon,.gmc-model-group .gmc-engine-icon{background:color-mix(in srgb,var(--gmc-accent) 11%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 21%,transparent);}
.gmc-card-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:7px;}
.gmc-route-value{max-width:190px;overflow:hidden;padding:6px 9px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-secondary);font-family:var(--gmc-mono);font-size:11px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty{color:var(--gmc-muted);background:transparent;}
.gmc-capability-card>.gmc-grid2{margin-top:0!important;padding:12px 0 0 50px;border-top:1px solid var(--gmc-line);gap:12px;}

.gmc-model-groups{display:flex;flex-direction:column;gap:14px;}
.gmc-model-group{overflow:hidden;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;border-bottom:1px solid var(--gmc-line);background:linear-gradient(90deg,color-mix(in srgb,var(--gmc-accent) 4%,var(--gmc-surface-strong)),var(--gmc-surface-strong) 55%);}
.gmc-model-engine{min-width:0;display:flex;align-items:center;gap:11px;}
.gmc-model-engine>div{min-width:0;display:flex;flex-direction:column;gap:5px;}
.gmc-model-engine-title{display:flex;align-items:center;flex-wrap:wrap;gap:7px;}
.gmc-model-engine-title strong{font-size:14px;font-weight:680;letter-spacing:-.015em;}
.gmc-count{flex:none;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:11px;font-variant-numeric:tabular-nums;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;padding:12px;}
.gmc-model-card{min-width:0;min-height:54px;display:flex;flex-direction:column;gap:4px;padding:10px 11px;border:1px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-paper) 66%,var(--gmc-surface-strong));transition:border-color .22s var(--gmc-ease),background-color .22s var(--gmc-ease);}
.gmc-model-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 4%,var(--gmc-surface-strong));transform:none;box-shadow:none;}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
.gmc-model-card-head strong{min-width:0;overflow-wrap:anywhere;font-family:var(--gmc-mono);font-size:11.5px;font-weight:610;line-height:1.45;}
.gmc-model-label{overflow:hidden;color:var(--gmc-muted);font-size:10.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-card-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:auto;}
.gmc-model-bound{padding:3px 6px;border-radius:6px;background:var(--gmc-accent-soft);color:var(--gmc-accent);font-size:10px;font-weight:620;}
.gmc-empty-state{display:flex;align-items:center;justify-content:center;gap:13px;padding:28px;border:1px dashed var(--gmc-line-strong);border-radius:18px;color:var(--gmc-muted);text-align:left;}
.gmc-empty-state>div{display:flex;flex-direction:column;gap:3px;}
.gmc-empty-state strong{color:var(--dsw-alias-label-primary);font-size:13.5px;}
.gmc-empty-state span{font-size:11.5px;}

.gmc-engine-stack{display:grid;grid-template-columns:minmax(320px,.78fr) minmax(520px,1.45fr);gap:14px;align-items:start;}
.gmc-engine-stack>.gmc-section-intro,.gmc-engine-stack>.gmc-engine-grid{grid-column:1/-1;}
.gmc-engine-stack>.gmc-custom-card{grid-column:1;}
.gmc-engine-stack>.gmc-runtime-card{grid-column:2;}
.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.gmc-engine-card{
  position:relative;min-width:0;display:flex;flex-direction:column;gap:10px;padding:16px 16px 15px 19px;
  border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-engine-card::before{content:"";position:absolute;left:0;top:15px;bottom:15px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);}
.gmc-engine-card.is-online::before{background:var(--gmc-ok);}
.gmc-engine-card.is-idle::before{background:var(--gmc-warn);}
.gmc-engine-card.is-disabled{opacity:.68;}
.gmc-engine-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-engine-head{align-items:flex-start;gap:14px;}
.gmc-engine-title{min-width:0;display:flex;align-items:flex-start;gap:11px;}
.gmc-engine-title>div{min-width:0;}
.gmc-engine-title .gmc-card-title{font-size:14.5px;font-weight:680;line-height:1.3;letter-spacing:-.015em;}
.gmc-engine-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:6px;}
.gmc-engine-switch{display:flex;align-items:center;gap:6px;flex:none;padding-top:4px;}
.gmc-engine-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
.gmc-engine-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;}
.gmc-engine-route-note{display:flex;align-items:flex-start;gap:5px;margin-top:2px!important;padding-top:9px;border-top:1px solid var(--gmc-line);font-size:11px;line-height:1.55;}
.gmc-status{min-height:24px;max-width:100%;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gmc-muted);font-size:10.5px;font-weight:580;white-space:nowrap;}
.gmc-status.is-ok{background:color-mix(in srgb,var(--gmc-ok) 10%,transparent);color:var(--gmc-ok);}
.gmc-status.is-error{max-width:340px;background:color-mix(in srgb,var(--gmc-danger) 10%,transparent);color:var(--gmc-danger);}
.gmc-status-meta{max-width:210px;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;text-overflow:ellipsis;}
.gmc-wide-card{width:100%;min-width:0;padding:18px;}
.gmc-custom-card .gmc-grid3{grid-template-columns:1fr!important;gap:11px!important;margin-top:0!important;}
.gmc-panel-heading{display:flex;flex-direction:column;gap:3px;margin-bottom:14px;}
.gmc-panel-heading strong{font-size:15px;font-weight:690;letter-spacing:-.02em;}
.gmc-panel-heading span{color:var(--gmc-muted);font-size:11.5px;}
.gmc-panel-actions{display:flex;justify-content:flex-end;margin-top:13px;}
.gmc-runtime-card{display:flex;flex-direction:column;gap:9px;}
.gmc-runtime-card>.gmc-row:not(:first-child){margin-top:4px!important;padding-top:14px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-card>.gmc-row>div:first-child{font-size:13px;font-weight:680;letter-spacing:-.01em;}
.gmc-runtime-card>.gmc-stack{gap:5px!important;margin-top:0!important;padding:0;font-size:12px;animation:none;}
.gmc-runtime-card>.gmc-row:not(:first-child)>div:first-child{flex:1;min-width:0;}
.gmc-runtime-card .gmc-dim{font-size:11.5px;}
.gmc-custom-card>.gmc-stack{gap:7px!important;margin-top:12px!important;padding-top:12px;border-top:1px solid var(--gmc-line);animation:none;}

.gmc-error{flex:none;display:flex;align-items:center;gap:10px;margin:14px 20px 0;padding:12px 14px;border:1px solid color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));border-radius:14px;background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-surface-strong));color:var(--gmc-danger);}
.gmc-error>div{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.gmc-error>div strong{font-size:13px;}
.gmc-error span{overflow:hidden;font-size:11.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-loading{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.gmc-loading span{height:144px;border:1px solid var(--gmc-line);border-radius:18px;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong)),color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--gmc-surface-strong)),color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong)));background-size:220% 100%;animation:gmc-shimmer 1.35s var(--gmc-ease) infinite;}
.gmc-loading span:first-child{grid-column:1/-1;height:72px;}
.gmc-card{border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-card:hover{border-color:var(--gmc-line-strong);background:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen);}

/* V2 control room: one warm instrument surface, emerald signal accent, master-detail editors. */
.gmc-root{
  --gmc-accent:var(--dsw-alias-state-business-primary);
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 12%,transparent);
  --gmc-accent-wash:color-mix(in srgb,var(--gmc-accent) 7%,transparent);
  --gmc-ink-2:color-mix(in srgb,var(--gmc-ink) 90%,var(--gmc-accent));
  --gmc-ink-3:color-mix(in srgb,var(--gmc-ink) 82%,var(--gmc-accent));
  --gmc-accent-on-ink:color-mix(in srgb,var(--gmc-accent) 58%,var(--gmc-on-ink));
  --gmc-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong));
  background:
    radial-gradient(860px 390px at 6% -14%,color-mix(in srgb,var(--gmc-accent) 10%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 96%,var(--gmc-surface-soft)),var(--gmc-paper));
}
.gmc-root::before{background-image:linear-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent) 1px,transparent 1px);background-size:32px 32px;opacity:.2;}
.gmc-shell{width:min(100%,1580px);gap:13px;padding:21px 28px 23px;}
.gmc-topbar{gap:22px;padding:1px 2px;}
.gmc-brand-mark{width:54px;height:54px;border-radius:17px;background:linear-gradient(145deg,var(--gmc-ink-2),var(--gmc-ink));color:var(--gmc-accent-on-ink);}
.gmc-kicker{font-size:9.5px;letter-spacing:.15em;}
.gmc-identity h1{margin:3px 0 2px;font-size:37px;font-weight:730;letter-spacing:-.052em;}
.gmc-identity p{max-width:68ch;font-size:12.3px;line-height:1.55;}
.gmc-summary{min-width:470px;padding:7px 9px;border:1px solid var(--gmc-line);border-radius:16px;background:color-mix(in srgb,var(--gmc-surface-strong) 86%,transparent);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-summary-item{padding:2px 18px;}
.gmc-summary-item strong{font-size:27px;}
.gmc-summary-item:first-child strong{color:var(--gmc-accent);}
.gmc-route-band{grid-template-columns:174px minmax(0,1fr);border-radius:18px;margin-bottom:0;background:linear-gradient(118deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 67%,var(--gmc-ink-3) 100%);}
.gmc-route-band-title{padding:13px 17px;}
.gmc-route-band-title strong{font-size:11px;}
.gmc-route-band-list{grid-template-columns:repeat(6,minmax(0,1fr));padding:5px;gap:0 2px;}
.gmc-route-band-list button{padding:12px 12px 11px;}
.gmc-route-band-list button::before{top:14px;left:12px;}
.gmc-route-band-list button span{margin-top:15px;}
.gmc-workbench{border-radius:23px;background:var(--gmc-surface-strong);box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 36px 82px -60px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-nav{background:var(--gmc-surface-soft);border-bottom:1px solid var(--gmc-line);}
.gmc-nav-list{display:flex;align-items:center;gap:5px;padding:9px 11px;}
.gmc-nav-item{flex:0 1 250px;min-height:48px;grid-template-columns:32px minmax(0,1fr) auto;gap:9px;padding:7px 11px 7px 8px;border-radius:11px;transition:background-color .18s var(--gmc-ease),color .18s var(--gmc-ease),transform .18s var(--gmc-ease);}
.gmc-nav-item::after{display:none;}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 6%,transparent);transform:translateY(-1px);}
.gmc-nav-item.is-active{background:var(--gmc-ink);color:var(--gmc-on-ink);box-shadow:0 10px 22px -18px color-mix(in srgb,var(--gmc-ink) 78%,transparent);}
.gmc-nav-icon{width:32px;height:32px;border-radius:9px;}
.gmc-nav-item.is-active .gmc-nav-icon{background:color-mix(in srgb,var(--gmc-on-ink) 11%,transparent);color:var(--gmc-accent-on-ink);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
.gmc-nav-copy strong{font-size:12.5px;font-weight:650;}
.gmc-nav-detail{font-size:9.8px;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-on-ink-muted);}
.gmc-workspace{background:var(--gmc-surface-strong);}
.gmc-workspace-head{padding:13px 20px;min-height:62px;background:linear-gradient(180deg,color-mix(in srgb,var(--gmc-surface-strong) 92%,var(--gmc-surface-soft)),var(--gmc-surface-strong));}
.gmc-workspace-title{gap:3px 9px;}
.gmc-workspace-title>span{font-size:9.5px;letter-spacing:.11em;}
.gmc-workspace-title strong{font-size:19px;font-weight:710;}
.gmc-workspace-title p{font-size:11.5px;}
.gmc-workspace-scroll{padding:17px 20px 24px;background:color-mix(in srgb,var(--gmc-paper) 42%,var(--gmc-surface-strong));}
.gmc-live{min-height:30px;border-radius:9px;font-size:10.5px;}
.gmc-stack{gap:13px;}
.gmc-default-route{grid-template-columns:38px minmax(0,1fr) auto;align-items:center;gap:11px;padding:11px 13px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-default-route-icon{width:36px;height:36px;border-radius:11px;background:var(--gmc-accent-wash);color:var(--gmc-accent);}
.gmc-default-route-copy{min-width:0;}
.gmc-default-route-title{font-size:12.5px;font-weight:680;}
.gmc-default-route-copy>.gmc-dim{margin-top:2px;font-size:10.5px;}
.gmc-default-route-value{max-width:none;}
.gmc-default-route-value [class*="_tag"]{max-width:460px!important;overflow:visible!important;text-overflow:clip!important;}
.gmc-binding-desk{min-width:0;display:grid;grid-template-columns:minmax(220px,272px) minmax(0,1fr);gap:11px;align-items:start;}
.gmc-board-rail{position:sticky;top:0;min-width:0;overflow:hidden;border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-soft);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-board-rail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px 9px;border-bottom:1px solid var(--gmc-line);}
.gmc-board-rail-head span{display:block;color:var(--gmc-muted);font-size:9px;font-weight:650;letter-spacing:.09em;}
.gmc-board-rail-head strong{display:block;margin-top:2px;font-size:12px;font-weight:680;}
.gmc-board-list{display:grid;gap:3px;max-height:min(59vh,620px);overflow-y:auto;padding:6px;scrollbar-width:thin;}
.gmc-board-item{width:100%;min-width:0;display:grid;grid-template-columns:29px minmax(0,1fr) 9px;align-items:center;gap:8px;padding:8px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;transition:background-color .18s var(--gmc-ease),border-color .18s var(--gmc-ease),transform .18s var(--gmc-ease);}
.gmc-board-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-surface-strong));transform:translateX(1px);}
.gmc-board-item.is-active{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent),0 8px 16px -16px color-mix(in srgb,var(--dsw-alias-label-primary) 44%,transparent);}
.gmc-board-item .gmc-board-glyph{width:29px;height:29px;border-radius:8px;font-size:11px;}
.gmc-board-item-copy{min-width:0;display:block;}
.gmc-board-item-copy strong,.gmc-board-item-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-board-item-copy strong{font-size:11.5px;font-weight:660;}
.gmc-board-item-copy small{margin-top:2px;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9.2px;}
.gmc-board-flag{width:7px;height:7px;border-radius:50%;background:var(--gmc-line-strong);}
.gmc-board-flag.is-bound{background:var(--gmc-accent);box-shadow:0 0 0 3px var(--gmc-accent-wash);}
.gmc-board-flag.is-dirty{background:var(--dsw-alias-state-warn-primary);}
.gmc-board-flag.is-invalid{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);}
.gmc-binding-editor{min-width:0;}
.gmc-binding-card.is-editor{display:block;padding:17px 18px;border:1px solid var(--gmc-line);border-radius:17px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen),0 24px 48px -44px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.gmc-editor-head .gmc-binding-id{gap:11px;}
.gmc-editor-head .gmc-board-glyph{width:38px;height:38px;border-radius:11px;font-size:14px;}
.gmc-editor-head .gmc-binding-ident{gap:4px;}
.gmc-binding-name{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gmc-binding-name strong{font-size:16px;font-weight:700;letter-spacing:-.018em;}
.gmc-binding-name code{font-size:9.5px;}
.gmc-editor-head .gmc-dim{font-size:10.5px;}
.gmc-editor-actions{max-width:none;}
.gmc-editor-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;padding:9px 10px;border:1px solid var(--gmc-line);border-radius:11px;background:var(--gmc-surface-soft);}
.gmc-editor-status>span:first-child{color:var(--gmc-muted);font-size:9.5px;font-weight:650;letter-spacing:.05em;}
.gmc-binding-card .gmc-binding-controls{margin-top:14px;padding:0;}
.gmc-binding-card .gmc-binding-controls.gmc-grid3{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.gmc-binding-warning{display:block;margin-top:9px;color:var(--dsw-alias-state-warn-label);font-size:10.5px;}
.gmc-binding-feedback{margin-top:9px;}
.gmc-savebar{position:sticky;bottom:-24px;z-index:8;display:flex;align-items:center;gap:12px;padding:11px 13px;border:1px solid var(--gmc-line);border-radius:14px;background:color-mix(in srgb,var(--gmc-surface-strong) 94%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 18px 42px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 52%,transparent);}
.gmc-savebar>div{min-width:0;margin-right:auto;}
.gmc-savebar strong{display:block;font-size:11.5px;font-weight:680;}
.gmc-savebar .gmc-dim{margin-top:2px;font-size:10px;}
.gmc-save-message{max-width:46ch;color:var(--gmc-muted);font-size:10.5px;line-height:1.45;}
.gmc-note{border-left:2px solid var(--gmc-accent);border-radius:0 9px 9px 0;background:linear-gradient(90deg,var(--gmc-accent-wash),transparent);}

.gmc-models-page{gap:12px;}
.gmc-capability-board,.gmc-catalog-panel{min-width:0;padding:15px;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-panel-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:12px;}
.gmc-panel-kicker{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:680;letter-spacing:.11em;}
.gmc-panel-head h3{margin:3px 0 2px;font-size:17px;font-weight:710;line-height:1.25;letter-spacing:-.025em;}
.gmc-panel-head p{margin:0;max-width:68ch;color:var(--gmc-muted);font-size:11px;line-height:1.55;}
.gmc-panel-side{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;}
.gmc-inline-message{max-width:42ch;color:var(--gmc-muted);font-size:10px;line-height:1.4;}
.gmc-capability-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.gmc-capability-card{min-width:0;padding:11px 12px;border:1px solid var(--gmc-line);border-radius:12px;background:var(--gmc-surface-soft);box-shadow:none;transition:border-color .18s var(--gmc-ease),background-color .18s var(--gmc-ease),box-shadow .18s var(--gmc-ease);}
.gmc-capability-card:hover{border-color:var(--gmc-line-strong);background:var(--gmc-surface-strong);}
.gmc-capability-card.is-bound{box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-card.is-unbound{background:color-mix(in srgb,var(--gmc-surface-strong) 76%,var(--gmc-paper));}
.gmc-capability-card.is-editing{grid-column:1/-1;border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-main{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;gap:9px;}
.gmc-capability-icon{width:32px;height:32px;border-radius:9px;background:var(--gmc-accent-wash);color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 15%,transparent);}
.gmc-capability-copy{min-width:0;}
.gmc-capability-title{display:flex;align-items:baseline;gap:7px;min-width:0;}
.gmc-capability-title strong{font-size:12px;font-weight:680;white-space:nowrap;}
.gmc-capability-title span{color:var(--gmc-muted);font-size:9.8px;white-space:nowrap;}
.gmc-route-value{min-width:0;display:flex;align-items:center;gap:6px;margin-top:5px;overflow:hidden;font-size:9.8px;}
.gmc-route-value span{flex:none;color:var(--gmc-accent);font-family:var(--gmc-mono);font-weight:650;}
.gmc-route-value strong{min-width:0;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-weight:520;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty span{color:var(--gmc-muted);}
.gmc-capability-editor{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--gmc-line);}
.gmc-catalog-head{margin-bottom:10px;}
.gmc-catalog-toolbar{display:grid;grid-template-columns:minmax(210px,1fr) auto;gap:8px 12px;margin-bottom:12px;padding:10px;border:1px solid var(--gmc-line);border-radius:12px;background:var(--gmc-surface-soft);}
.gmc-catalog-search{min-width:0;display:flex;align-items:center;gap:7px;padding:0 8px;border:1px solid var(--gmc-line);border-radius:9px;background:var(--gmc-surface-strong);color:var(--gmc-muted);}
.gmc-catalog-search>svg{flex:none;}
.gmc-catalog-search input{flex:1;min-width:0;height:32px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:11px;outline:0;}
.gmc-catalog-search button{width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--gmc-muted);cursor:pointer;}
.gmc-filter-row{min-width:0;display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;}
.gmc-filter-row:last-child{grid-column:2;}
.gmc-filter-row>span{padding-right:4px;color:var(--gmc-muted);font-size:9px;font-weight:660;letter-spacing:.05em;}
.gmc-filter-row button{min-height:26px;padding:0 8px;border:1px solid var(--gmc-line);border-radius:7px;background:var(--gmc-surface-strong);color:var(--gmc-muted);font-size:9.8px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:color .16s,background-color .16s,border-color .16s,transform .16s;}
.gmc-filter-row button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gmc-line-strong);transform:translateY(-1px);}
.gmc-filter-row button.is-active{color:var(--gmc-accent);border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));background:var(--gmc-accent-wash);}
.gmc-model-groups{display:grid;gap:10px;}
.gmc-model-group{border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-soft);overflow:hidden;}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-bottom:1px solid var(--gmc-line);background:color-mix(in srgb,var(--gmc-surface-strong) 68%,transparent);}
.gmc-model-engine{display:flex;align-items:center;gap:9px;}
.gmc-model-engine .gmc-engine-icon{width:30px;height:30px;border-radius:9px;}
.gmc-model-engine-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-model-engine-title strong{font-size:11.5px;font-weight:680;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:6px;padding:9px;}
.gmc-model-card{min-width:0;padding:9px 10px;border:1px solid var(--gmc-line);border-radius:10px;background:var(--gmc-surface-strong);box-shadow:none;}
.gmc-model-card:hover{border-color:var(--gmc-line-strong);box-shadow:0 10px 22px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-model-card.is-bound{border-color:color-mix(in srgb,var(--gmc-accent) 26%,var(--gmc-line));box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
.gmc-model-card-head strong{min-width:0;overflow:hidden;font-family:var(--gmc-mono);font-size:10.5px;font-weight:650;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-label{margin-top:4px;font-size:9.8px;}
.gmc-model-card-foot{margin-top:7px;padding-top:6px;border-top:1px solid var(--gmc-line);}

.gmc-engine-stack{gap:12px;}
.gmc-engine-stack>.gmc-section-intro{padding:12px 14px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-strong);}
.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;}
.gmc-engine-card{min-width:0;display:flex;flex-direction:column;gap:9px;padding:14px;border:1px solid var(--gmc-line);border-radius:15px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-online{box-shadow:inset 3px 0 0 var(--gmc-ok),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-idle{box-shadow:inset 3px 0 0 var(--dsw-alias-state-warn-primary),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-disabled{background:color-mix(in srgb,var(--gmc-surface-strong) 72%,var(--gmc-paper));box-shadow:none;opacity:.78;}
.gmc-engine-head{align-items:flex-start;}
.gmc-engine-title{gap:9px;}
.gmc-engine-card .gmc-engine-icon{width:32px;height:32px;border-radius:9px;background:var(--gmc-accent-wash);color:var(--gmc-accent);}
.gmc-engine-meta{gap:6px;}
.gmc-engine-switch{gap:6px;}
.gmc-engine-address{gap:6px;}
.gmc-engine-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-engine-route-note{padding:7px 8px;border:1px solid var(--gmc-line);border-radius:9px;background:var(--gmc-surface-soft);font-size:9.8px;line-height:1.5;}
.gmc-wide-card{border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-soft);box-shadow:inset 0 1px 0 var(--gmc-sheen);padding:14px;}
.gmc-panel-heading strong{font-size:12.5px;font-weight:680;}
.gmc-panel-heading span{font-size:10.5px;}
.gmc-custom-card .gmc-grid3{gap:9px;}
.gmc-panel-actions{margin-top:9px;}
.gmc-runtime-card>.gmc-row{flex-wrap:wrap;gap:8px!important;}
.gmc-runtime-card>.gmc-row:not(:first-child){margin-top:12px!important;padding-top:12px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-card .gmc-dim{font-size:10px;line-height:1.6;}

@keyframes gmc-enter{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-content-in{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-shimmer{0%{background-position:120% 0;}100%{background-position:-120% 0;}}
@keyframes gmc-spin{to{transform:rotate(360deg);}}
.gmc-spin{animation:gmc-spin .9s linear infinite;}

@container gaea-modelcenter (max-width:1320px){
  .gmc-shell{padding:20px 20px 22px;}
  .gmc-engine-stack{grid-template-columns:1fr;}
  .gmc-engine-stack>.gmc-custom-card,.gmc-engine-stack>.gmc-runtime-card{grid-column:1;}
}
@container gaea-modelcenter (max-width:1040px){
  .gmc-binding-grid{grid-template-columns:1fr;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){grid-column:auto;grid-template-columns:minmax(230px,.82fr) minmax(0,1.8fr) auto;align-items:center;gap:12px 14px;}
  .gmc-binding-card .gmc-binding-id,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
  .gmc-binding-card .gmc-binding-controls,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:2;grid-row:1;}
  .gmc-binding-card .gmc-binding-actions,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:3;grid-row:1;align-self:center;}
  .gmc-binding-card .gmc-binding-feedback,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:2/-1;}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-shell{padding:17px 16px 19px;}
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:16px;padding-top:2px;}
  .gmc-summary{width:100%;min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:4px 16px;}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{flex-direction:row;align-items:center;justify-content:flex-start;gap:10px;padding:10px 16px;border-right:0;border-bottom:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
  .gmc-route-band-title strong{font-size:11px;}
  .gmc-route-band-list{overflow-x:auto;grid-template-columns:repeat(5,minmax(158px,1fr));scrollbar-width:none;}
  .gmc-route-band-list::-webkit-scrollbar{display:none;}
  .gmc-route-band-list::before{right:auto;width:calc(100% - 32px);min-width:740px;}
  .gmc-workspace-head{padding:16px 18px;}
  .gmc-workspace-scroll{padding:16px 16px 20px;}
  .gmc-savebar{bottom:-21px;}
  .gmc-default-route-value{max-width:52%;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-capability-card:last-child:nth-child(odd){grid-column:auto;}
}
@container gaea-modelcenter (max-width:800px){
  .gmc-identity h1{font-size:31px;}
  .gmc-nav-item{min-height:70px;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:12px;}
  .gmc-nav-icon{width:36px;height:36px;}
  .gmc-nav-detail{display:none;}
  .gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:12px 14px;}
  .gmc-binding-card .gmc-binding-id,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
  .gmc-binding-card .gmc-binding-actions,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:2;grid-row:1;align-self:start;}
  .gmc-binding-card .gmc-binding-controls,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:1/-1;grid-row:2;}
  .gmc-binding-card .gmc-binding-feedback,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:1/-1;}
  .gmc-capability-card .gmc-card-head{align-items:flex-start;flex-direction:column;}
  .gmc-capability-card .gmc-card-actions{width:100%;justify-content:flex-start;}
  .gmc-capability-card>.gmc-grid2{grid-template-columns:1fr;padding-left:0;}
}
@container gaea-modelcenter (max-width:660px){
  .gmc-shell{gap:12px;padding:14px 12px 16px;}
  .gmc-brand-mark{width:44px;height:44px;border-radius:14px;}
  .gmc-identity h1{font-size:28px;}
  .gmc-summary-item{padding:3px 11px;}
  .gmc-summary-item strong{font-size:25px;}
  .gmc-summary-item em{display:none;}
  .gmc-route-band{border-radius:18px;}
  .gmc-route-band-title strong{display:none;}
  .gmc-route-band-list button{padding:13px 14px 12px;}
  .gmc-workbench{border-radius:21px;}
  .gmc-nav-list{display:flex;flex-direction:row;overflow-x:auto;padding:0 4px;scrollbar-width:none;}
  .gmc-nav-list::-webkit-scrollbar{display:none;}
  .gmc-nav-item{flex:0 0 190px;min-height:64px;}
  .gmc-workspace-head{align-items:flex-start;flex-direction:column;gap:11px;padding:15px 14px;}
  .gmc-workspace-actions{width:100%;justify-content:space-between;}
  .gmc-workspace-title p{display:none;}
  .gmc-workspace-scroll{padding:14px 12px 18px;}
  .gmc-stack{gap:14px;}
  .gmc-default-route{grid-template-columns:40px minmax(0,1fr);gap:11px;padding:13px 14px;}
  .gmc-default-route-icon{width:38px;height:38px;border-radius:12px;}
  .gmc-default-route .gmc-split{align-items:flex-start;flex-direction:column;gap:9px;}
  .gmc-default-route-value{max-width:100%;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){display:flex;align-items:stretch;flex-direction:column;gap:12px;padding:14px 14px 14px 18px;}
  .gmc-binding-actions{max-width:none;justify-content:flex-start;}
  .gmc-binding-warning{flex-basis:auto;text-align:left;}
  .gmc-binding-controls{grid-template-columns:1fr!important;}
  .gmc-binding-feedback{grid-column:auto;}
  .gmc-savebar{bottom:-19px;align-items:flex-start;flex-wrap:wrap;}
  .gmc-savebar>span{max-width:100%;flex-basis:100%;text-align:left;}
  .gmc-section-intro,.gmc-section-head{align-items:flex-start;flex-direction:column;gap:9px;}
  .gmc-section-tools{width:100%;justify-content:flex-start;flex-wrap:wrap;}
  .gmc-section-tools>.gmc-dim{max-width:100%;text-align:left;white-space:normal;}
  .gmc-grid2,.gmc-grid3,.gmc-loading{grid-template-columns:1fr;}
  .gmc-loading span:first-child{grid-column:auto;height:112px;}
  .gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-panel-heading{padding:0 1px;}
}
@container gaea-modelcenter (max-width:430px){
  .gmc-summary{grid-template-columns:1fr;border-top:1px solid var(--gmc-line);}
  .gmc-summary-item{padding:9px 0;border-left:0!important;border-top:1px solid var(--gmc-line);}
  .gmc-summary-item:first-child{border-top:0!important;}
  .gmc-summary-item strong{display:inline-block;margin:0 5px 0 0;font-size:21px;}
  .gmc-summary-item span{display:inline-block;min-width:68px;}
  .gmc-summary-item em{display:inline;margin-left:6px;}
  .gmc-nav-item{flex-basis:164px;}
  .gmc-brand-mark{width:40px;height:40px;border-radius:12px;}
  .gmc-identity h1{font-size:25px;}
  .gmc-runtime-card>.gmc-row:not(:first-child){align-items:flex-start!important;flex-direction:column;gap:8px!important;}
}
.gmc-capability-card:last-child:nth-child(odd){grid-column:auto;}
@container gaea-modelcenter (max-width:1220px){
  .gmc-shell{padding:19px 19px 21px;}
  .gmc-binding-desk{grid-template-columns:minmax(205px,238px) minmax(0,1fr);}
  .gmc-catalog-toolbar{grid-template-columns:1fr;}
  .gmc-filter-row,.gmc-filter-row:last-child{grid-column:auto;justify-content:flex-start;}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:13px;}
  .gmc-summary{width:100%;min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{align-items:center;flex-direction:row;justify-content:flex-start;gap:10px;padding:9px 13px;border-right:0;border-bottom:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
  .gmc-route-band-title strong{display:block;font-size:10.5px;}
  .gmc-route-band-list{grid-template-columns:repeat(5,minmax(0,1fr));}
  .gmc-binding-desk{grid-template-columns:1fr;}
  .gmc-board-rail{position:static;}
  .gmc-board-list{display:flex;max-height:none;overflow-x:auto;padding:6px;}
  .gmc-board-item{flex:0 0 190px;}
  .gmc-filter-row button{min-height:32px;}
}
@container gaea-modelcenter (max-width:760px){
  .gmc-shell{gap:11px;padding:14px 12px 16px;}
  .gmc-brand-mark{width:46px;height:46px;border-radius:15px;}
  .gmc-identity h1{font-size:31px;}
  .gmc-summary{padding:6px 7px;}
  .gmc-summary-item{padding:2px 11px;}
  .gmc-summary-item strong{font-size:23px;}
  .gmc-route-band{grid-template-columns:1fr;border-radius:16px;}
  .gmc-route-band-list{grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-route-band-list::before{min-width:0;width:calc(100% - 24px);}
  .gmc-nav-list{overflow-x:auto;padding:7px 8px;scrollbar-width:none;}
  .gmc-nav-list::-webkit-scrollbar{display:none;}
  .gmc-nav-item{flex:0 0 190px;min-height:48px;}
  .gmc-workspace-head{align-items:flex-start;flex-direction:column;gap:8px;padding:12px 14px;}
  .gmc-workspace-actions{width:100%;justify-content:space-between;}
  .gmc-workspace-scroll{padding:13px 12px 18px;}
  .gmc-default-route{grid-template-columns:36px minmax(0,1fr);align-items:start;}
  .gmc-default-route-value{grid-column:1/-1;max-width:100%;padding-left:47px;}
  .gmc-editor-head{align-items:flex-start;flex-direction:column;gap:11px;}
  .gmc-editor-actions{width:100%;justify-content:flex-start;}
  .gmc-binding-card.is-editor{display:block;padding:14px;}
  .gmc-binding-card .gmc-binding-controls.gmc-grid3{grid-template-columns:1fr;}
  .gmc-savebar{bottom:-18px;align-items:stretch;flex-direction:column;}
  .gmc-save-message{max-width:none;}
  .gmc-panel-head{align-items:flex-start;flex-direction:column;gap:8px;}
  .gmc-panel-side{width:100%;justify-content:flex-start;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-capability-card.is-editing{grid-column:auto;}
  .gmc-capability-editor{grid-template-columns:1fr;}
  .gmc-catalog-toolbar{grid-template-columns:1fr;}
  .gmc-filter-row,.gmc-filter-row:last-child{grid-column:auto;justify-content:flex-start;}
  .gmc-model-card-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));}
  .gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-runtime-card>.gmc-row:not(:first-child){align-items:flex-start!important;flex-direction:column;gap:7px!important;}
}
@container gaea-modelcenter (max-width:500px){
  .gmc-summary{grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:2px 8px;}
  .gmc-summary-item strong{font-size:21px;}
  .gmc-summary-item em{display:none;}
  .gmc-nav-item{flex-basis:168px;}
  .gmc-capability-main{grid-template-columns:30px minmax(0,1fr);}
  .gmc-capability-main>.gmc-btn,.gmc-capability-main>.gmc-card-actions{grid-column:1/-1;justify-self:start;}
  .gmc-capability-title{align-items:flex-start;flex-direction:column;gap:1px;}
  .gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-default-route-value{padding-left:0;}
  .gmc-board-item{flex-basis:174px;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
/* 手机档（2026-12-19 真机）：hero+概览+路由带占 ~740px 固定，内滚窗只剩 60px
   （scrollH 817 / clientH 60，等于不能滚）。压扁三件套并把滚动权交还整页。 */
/* root 是容器本身——容器查询规则不作用于容器元素，滚动权移交必须走普通媒体查询 */
@media (max-width:700px){
  .gmc-root{overflow-y:auto;}
}
@container gaea-modelcenter (max-width:700px){
  .gmc-shell{height:auto;min-height:100%;padding:12px 14px 18px;gap:10px;}
  .gmc-topbar{flex-direction:column;align-items:stretch;gap:8px;padding:0;}
  .gmc-brand-mark{width:40px;height:40px;border-radius:12px;}
  .gmc-brand-mark svg{width:18px;height:18px;}
  .gmc-kicker{display:none;}
  .gmc-identity h1{font-size:24px;}
  .gmc-identity p{display:none;}
  .gmc-summary{min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:3px 12px;}
  .gmc-summary-item strong{font-size:20px;}
  .gmc-summary-item strong small{font-size:11px;}
  /* 路由带：三列网格在手机上把模型名全截成「zai-coding-cn…」——改横滑卡片，模型名折两行 */
  .gmc-route-band{display:flex;flex-direction:column;padding:12px;}
  .gmc-route-band-title{flex-direction:row;align-items:center;gap:8px;padding:0 2px 10px;border-right:0;}
  .gmc-route-band-list{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding:2px;}
  .gmc-route-band-list::-webkit-scrollbar{display:none;}
  .gmc-route-band-list::before{display:none;}
  .gmc-route-band-list button{flex:0 0 46%;min-height:70px;scroll-snap-align:start;padding:12px 12px 11px;border:1px solid color-mix(in srgb,var(--gmc-on-ink) 12%,transparent)!important;border-radius:12px;background:color-mix(in srgb,var(--gmc-on-ink) 5%,transparent);}
  .gmc-route-band-list button:first-child{border-left:1px solid color-mix(in srgb,var(--gmc-on-ink) 12%,transparent);}
  .gmc-route-band-list button::before{top:13px;left:12px;width:7px;height:7px;}
  .gmc-route-band-list button span{margin-top:14px;}
  .gmc-route-band-list button strong{display:-webkit-box;overflow-wrap:anywhere;white-space:normal;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gmc-workspace{flex:none;overflow:visible;border-radius:14px;}
  .gmc-workspace-scroll{overflow:visible;padding:12px 12px 18px;}
  /* 工作区页签：三等分一行并吸顶（第三个原先横着溢出屏幕外） */
  .gmc-workbench{overflow:visible;}
  .gmc-nav{position:sticky;top:0;z-index:6;overflow:hidden;margin:0 -14px;padding:8px 14px;border-radius:14px 14px 0 0;background:color-mix(in srgb,var(--gmc-surface-strong) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}
  .gmc-nav-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:0;}
  .gmc-nav-item{flex:none;min-width:0;min-height:46px;grid-template-columns:22px minmax(0,1fr);gap:8px;padding:8px 10px;}
  .gmc-nav-icon{width:22px;height:22px;border-radius:7px;}
  .gmc-nav-copy{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
}
`



function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ModelCenterPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 51, label: '模型中心' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
