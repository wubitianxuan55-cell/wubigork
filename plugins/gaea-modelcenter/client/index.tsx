// gaea-modelcenter browser half (M5) — 模型中心真面板：三页签。
//   板块绑定：五个板块 × 预设模型（provider/model/推理档），保存即热生效
//             （loader.update + home 层覆盖块持久化）；默认模型只读展示。
//   模型一览：七路能力绑定卡（生图/识图/TTS/ASR/OCR/向量/精排）+ 引擎模型
//             目录按 kind 分组。
//   引擎管理：十类引擎卡（测试/刷新/启停/默认模型/Key/GLM 端点切换）+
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
      + `${issue.candidates.length ? `（现有：${issue.candidates.join('、')}）` : ''}——新会话会先用全局默认模型，请改选。`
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

  return (
    <div className="gmc-stack">
      <div className="gmc-card gmc-global-strip">
        <div className="gmc-row gmc-split">
          <div>
            <div className="gmc-card-title">全局默认模型</div>
            <div className="gmc-dim">未单独绑定的预设由这里兜底。</div>
            {defaultIssue && (
              <div className="gmc-dim" role={defaultIssue.kind === 'not-in-catalog' ? 'alert' : undefined}
                style={defaultIssue.kind === 'not-in-catalog' ? { color: 'var(--gmc-danger)' } : undefined}>
                {defaultIssue.kind === 'not-in-catalog'
                  ? `全局默认模型 ${defaultIssue.provider}/${defaultIssue.model} 不在当前模型目录——未绑定的板块新会话会落到「请选择模型」，请到设置页改默认模型。`
                  : issueNote(defaultIssue)}
              </div>
            )}
          </div>
          <Tag tone={defaultIssue?.kind === 'not-in-catalog' ? 'danger' : 'outline'}>{bindingsSnap.defaultModel?.provider || '—'} / {bindingsSnap.defaultModel?.model || '—'}</Tag>
        </div>
      </div>
      <div className="gmc-binding-grid">
      {bindingsSnap.boards.map((row) => {
        const draft = drafts[row.preset] || { provider: '', model: '', reasoningEffort: '' }
        const provider = providers.find((p) => p.id === draft.provider)
        const eff = bindingsSnap.bindings[row.preset]
        const bound = !!eff
        const rowDirty = (() => {
          const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || '' } : null
          return JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
        })()
        // 生效值的目录体检（只看已保存的绑定；草稿未保存时不报，免得误导）
        const issue = rowDirty ? undefined : issues.find((i) => i.preset === row.preset)
        const setDraft = (patch: Partial<BindingDraft>) =>
          setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }))
        return (
          <div key={row.preset} className={`gmc-card gmc-binding-card${rowDirty ? ' is-dirty' : ''}`}>
            <div className="gmc-row gmc-card-head">
              <div className="gmc-row gmc-title-line">
                <span className="gmc-card-title">{row.board}</span>
                <span className="gmc-dim">预设 {row.preset}</span>
                {rowDirty ? (
                  <Tag tone="warning">未保存</Tag>
                ) : bound ? (
                  <Tag tone={issue?.kind === 'not-in-catalog' ? 'danger' : issue ? 'warning' : 'info'}>
                    {eff.provider} / {eff.model}{eff.reasoningEffort ? ` · ${eff.reasoningEffort}` : ''}
                  </Tag>
                ) : (
                  <Tag>默认</Tag>
                )}
              </div>
              <div className="gmc-row gmc-card-actions">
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
                    onClick={() => { setDraft({ provider: '', model: '', reasoningEffort: '' }) }}>
                    恢复默认
                  </Button>
                )}
                {draft.provider && !draft.model && <span className="gmc-dim">选了供应商后还需选模型</span>}
                <Button size="sm" disabled={busy || !rowDirty || (!!draft.provider && !draft.model)}
                  onClick={() => void submitBindings(`${row.board} 已绑定${draft.provider ? `：${draft.provider}/${draft.model}` : '回默认'} · 新会话生效`)}>
                  应用
                </Button>
              </div>
            </div>
            <div className="gmc-grid3">
              <label className="gmc-field">
                <span className="gmc-dim">供应商</span>
                <Select value={draft.provider} options={providerOptions}
                  onChange={(v) => setDraft({ provider: v, model: '' })} />
              </label>
              <label className="gmc-field">
                <span className="gmc-dim">模型</span>
                <ModelPicker value={draft.model} models={provider?.models || []} providerId={draft.provider}
                  onChange={(v) => setDraft({ model: v })} />
              </label>
              <label className="gmc-field">
                <span className="gmc-dim">推理档</span>
                <Select value={draft.reasoningEffort} options={EFFORT_OPTIONS}
                  onChange={(v) => setDraft({ reasoningEffort: v })} />
              </label>
            </div>
            {provider?.error && <div className="gmc-dim">模型目录读取失败：{provider.error}</div>}
            {issue && (
              <div className="gmc-dim" role={issue.kind === 'not-in-catalog' ? 'alert' : undefined}
                style={issue.kind === 'not-in-catalog' ? { color: 'var(--gmc-danger)' } : undefined}>
                {issueNote(issue)}
              </div>
            )}
          </div>
        )
      })}
      </div>
      <div className="gmc-savebar">
        <div>
          <div className="gmc-card-title">路由草稿</div>
          <div className="gmc-dim">{dirtyPresets.length ? `${dirtyPresets.length} 个预设尚未保存` : '当前绑定均已生效'}</div>
        </div>
        <Button size="sm" onClick={save} disabled={busy}>
          {busy ? '保存中…' : dirtyPresets.length ? `保存绑定（${dirtyPresets.length} 处未保存）` : '保存绑定'}
        </Button>
        {msg && <span className="gmc-dim">{msg}</span>}
      </div>
      <div className="gmc-note">绑定只固定新会话；会话内手动选择的模型仍然优先。</div>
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
  // 草稿补丁式更新（2026-12-13 修：此前 setDraft({ model: v }) 整体替换丢掉
  // engine——保存后 config.json 里只剩 model，面板回读 engine 空 → 恒显「未
  // 绑定」，实测主线 bug）。
  const setDraftPatch = (patch: Partial<{ engine: string; model: string }>) =>
    setDraft((prev) => ({ ...prev, ...patch }))

  const modelGroups = engines
    .map((engine) => ({ engine, models: engine.models || [] }))
    .filter((group) => group.models.length > 0)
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

  return (
    <div className="gmc-stack">
      <div className="gmc-section-intro">
        <div>
          <strong>能力路由</strong>
          <span>每个能力独立选择引擎和模型，保存后立即生效。</span>
        </div>
        <div className="gmc-section-tools">
          {msg && <span className="gmc-dim">{msg}</span>}
          <Tag tone="info">{Object.values(caps || {}).filter((row: any) => row?.engine && row?.model).length} / {CAPABILITIES.length} 已绑定</Tag>
        </div>
      </div>
      <div className="gmc-capability-grid">
      {CAPABILITIES.map((cap) => {
        const cur = caps?.[cap.id] || {}
        const editingThis = editing === cap.id
        const pool = engines.find((e) => e.id === draft.engine)?.models || []
        // 按 kind 过滤（2026-12-13 修：旧码 `|| cap.kind === 'llm'` 把对话类
        // 能力的过滤整体短路——识图下拉混入 TTS/生图/向量全部模型）。
        const filtered = pool.filter((m: any) => (m.kind || 'llm') === cap.kind)
        return (
          <div key={cap.id} className={`gmc-card gmc-capability-card${cur.engine ? ' is-bound' : ''}`}>
            <div className="gmc-card-head">
              <div className="gmc-capability-title">
                <span className="gmc-capability-icon"><IconDataOutlineRegular size={14} /></span>
                <div>
                  <span className="gmc-card-title">{cap.label}</span>
                  <span className="gmc-dim">{cap.hint}</span>
                </div>
              </div>
              {!editingThis ? (
                <div className="gmc-card-actions">
                  <span className={`gmc-route-value${cur.engine ? '' : ' is-empty'}`}>{cur.engine ? `${cur.engine} / ${cur.model || '（未选模型）'}` : '未绑定'}</span>
                  <Button size="sm" variant="outline" onClick={() => startEdit(cap.id)}>绑定</Button>
                </div>
              ) : (
                <div className="gmc-card-actions">
                  <Button size="sm" disabled={busy || !draft.engine || !draft.model} onClick={() => void save(cap.id)}>保存</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(''); setMsg('') }}>取消</Button>
                </div>
              )}
            </div>
            {editingThis && (
              <div className="gmc-grid2" style={{ marginTop: h(8) }}>
                <label className="gmc-field">
                  <span className="gmc-dim">引擎</span>
                  <Select value={draft.engine} onChange={(v) => setDraftPatch({ engine: v, model: '' })}
                    options={[{ value: '', label: '（未绑定）' }, ...engines.filter((e) => e.enabled).map((e) => ({ value: e.id, label: e.label }))]} />
                </label>
                <label className="gmc-field">
                  <span className="gmc-dim">模型（{cap.kind} 类{pool.length ? `，目录 ${pool.length} 个中 ${filtered.length} 个匹配` : '——先测试连接/刷新目录'})</span>
                  <ModelPicker value={draft.model} models={filtered.map((m: any) => ({ id: m.id, label: m.id }))}
                    providerId={draft.engine} onChange={(v) => setDraftPatch({ model: v })} />
                </label>
              </div>
            )}
          </div>
        )
      })}
      </div>

      <div className="gmc-section-head">
        <div>
          <strong>模型目录</strong>
          <span>按引擎分组，每个模型独立展示。</span>
        </div>
        <Tag>{modelGroups.reduce((sum, group) => sum + group.models.length, 0)} 个模型</Tag>
      </div>
      <div className="gmc-model-groups">
      {modelGroups.map(({ engine, models }) => (
        <section className="gmc-model-group" key={engine.id}>
          <header className="gmc-model-group-head">
            <div className="gmc-model-engine">
              <span className="gmc-engine-icon"><IconSettingsOutlineRegular size={14} /></span>
              <div>
                <div className="gmc-model-engine-title">
                  <strong>{engine.label}</strong>
                  <Tag>{engine.isLocal ? '本地' : '云端'}</Tag>
                </div>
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
                <article className="gmc-model-card" key={model.id} title={`${engine.label} · ${model.id}`}>
                  <div className="gmc-model-card-head">
                    <strong>{model.id}</strong>
                    <Tag>{meta.label}</Tag>
                  </div>
                  {model.label && model.label !== model.id && (
                    <span className="gmc-model-label">{model.label}</span>
                  )}
                  {boundCapabilities.length > 0 && (
                    <div className="gmc-model-card-foot">
                      <span className="gmc-model-bound">已绑定 {boundCapabilities.join(' · ')}</span>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      ))}
      </div>
      {modelGroups.length === 0 && (
        <div className="gmc-dim">还没有引擎拉到模型目录——去「引擎管理」页签点「测试连接」或「刷新目录」。</div>
      )}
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

  useEffect(() => {
    void probe()
    void pullWhirl()
    void pullComfy()
    rpc('xaiAuthStatus').then((v) => setXaiAuth(v)).catch(() => { /* 静默 */ })
  }, [probe, pullWhirl, pullComfy])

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
    <div className="gmc-stack">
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
          <div key={e.id} className={`gmc-card gmc-engine-card${e.enabled ? '' : ' is-disabled'}`}>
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
                <div className="gmc-dim" style={{ marginTop: h(4) }}>
                  <StateDot state="done" size={6} /> 对话路由 {route.id} · {route.models.length} 模型在线（板块绑定下拉同源，会话已可直接用）
                  {e.type === 'deepseek' ? ' · 账号路由免 Key，下方直连 Key 仅离线测试/其他用途' : ''}
                </div>
              )
            })()}
            {e.id === 'xai' && xaiAuth && (
              <div className="gmc-dim" style={{ marginTop: h(4) }}>
                {xaiAuth.mode === 'subscription-oauth' ? (
                  <>
                    <StateDot state="done" size={6} /> 订阅 OAuth 已就绪（dsh-xai-oauth 插件托管，自动续期）
                    {xaiAuth.expiresAt ? ` · 令牌有效期至 ${new Date(xaiAuth.expiresAt).toLocaleString()}` : ''}
                  </>
                ) : xaiAuth.mode === 'api-key' ? 'API Key 模式（面板手贴）' : xaiAuth.mode === 'env' ? 'XAI_API_KEY 环境变量模式' :
                  <>未接入 —— 用 SuperGrok / X Premium 订阅登录：设置 → 模型提供方 → xAI（Grok/X）；或在下方手贴 API Key</>}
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

      <div className="gmc-card gmc-wide-card">
        <div style={{ fontWeight: 600, marginBottom: h(6) }}>添加自定义引擎（OpenAI 兼容）</div>
        <div className="gmc-grid3">
          <Input value={customForm.name} onChange={(e: any) => setCustomForm((p) => ({ ...p, name: e.target.value }))} placeholder="名称" className="gmc-input" />
          <Input value={customForm.baseUrl} onChange={(e: any) => setCustomForm((p) => ({ ...p, baseUrl: e.target.value }))} placeholder="https://…/v1" className="gmc-input" />
          <Input type="password" value={customForm.apiKey} onChange={(e: any) => setCustomForm((p) => ({ ...p, apiKey: e.target.value }))} placeholder="API Key（可空）" className="gmc-input" />
        </div>
        <div style={{ marginTop: h(8) }}>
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

      <div className="gmc-card gmc-wide-card">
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
                启动即占用显存跑 35B（8060S 实测 102 tok/s，llama 的 1.91 倍）；模型 id qwen35_whirl 进对话路由（引擎运行时绑定下拉出现 WHIRL）。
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
        <div className="gmc-dim" style={{ marginTop: h(6) }}>strata/llama 进程托管待后续同构迁入；无空闲自动停（对话流量在 DSH 侧，宿主看不到用量），停止请用上方按钮。</div>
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
  const routeBoards: Array<{ board: string; preset: string }> = bindingsSnap?.boards?.length
    ? bindingsSnap.boards
    : [{ board: '聊天', preset: 'chat' }, { board: '编程', preset: 'standard' }, { board: '造价', preset: 'cost' }, { board: '方案', preset: 'proposal' }, { board: '文学', preset: 'wenxue' }]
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
      <style>{SIMPLE_CSS}</style>
      <div className="gmc-shell">
        <header className="gmc-topbar">
          <div className="gmc-identity">
            <span className="gmc-brand-mark"><PanelIcon /></span>
            <div>
              <span className="gmc-kicker">MODEL ROUTING · V5.0.3</span>
              <h1>模型中心</h1>
              <p>管理会话路由、能力绑定与引擎连接。</p>
            </div>
          </div>
          <div className="gmc-summary" aria-label="模型中心概览">
            <div className="gmc-summary-item">
              <span>引擎在线</span>
              <strong>{onlineEngines}<small> / {engines.length || '—'}</small></strong>
              <em>{enabledEngines} 个启用</em>
            </div>
            <div className="gmc-summary-item">
              <span>可用模型</span>
              <strong>{modelCount || '—'}</strong>
              <em>{providers.length || engines.length} 个来源</em>
            </div>
            <div className="gmc-summary-item">
              <span>能力绑定</span>
              <strong>{capabilityCount}<small> / {CAPABILITIES.length}</small></strong>
              <em>{capabilityCount === CAPABILITIES.length ? '全部就绪' : '有待绑定'}</em>
            </div>
          </div>
        </header>

        <section className="gmc-route-band" aria-label="板块实时路由">
          <div className="gmc-route-band-title">
            <span><i aria-hidden="true" />LIVE ROUTES</span>
            <strong>新会话将按这些路径接入模型</strong>
          </div>
          <div className="gmc-route-band-list">
            {routeBoards.map((route) => (
              <button type="button" key={route.preset} onClick={() => setTab('bindings')} title={`${route.board}：${routeLabel(route.preset)}`}>
                <span>{route.board}</span>
                <strong>{routeLabel(route.preset)}</strong>
              </button>
            ))}
          </div>
        </section>

        <div className="gmc-workbench">
          <aside className="gmc-nav">
            <div className="gmc-nav-head">
              <span className="gmc-kicker">WORKSPACES</span>
              <strong>控制台</strong>
              <span>3 个工作区</span>
            </div>
            <nav className="gmc-nav-list" aria-label="模型中心工作区">
              {Object.entries(TAB_META).map(([id, meta]) => {
                const detail = id === 'bindings'
                  ? `${bindingsSnap?.boards?.length || 5} 个预设`
                  : id === 'models'
                    ? `${modelCount || '—'} 个模型`
                    : `${onlineEngines} / ${engines.length || '—'} 在线`
                return (
                  <button
                    key={id}
                    type="button"
                    className={`gmc-nav-item${tab === id ? ' is-active' : ''}`}
                    aria-current={tab === id ? 'page' : undefined}
                    onClick={() => setTab(id)}
                  >
                    <span className="gmc-nav-icon"><TabIcon tab={id} /></span>
                    <span className="gmc-nav-copy">
                      <strong>{meta.label}</strong>
                      <small>{meta.description}</small>
                    </span>
                    <span className="gmc-nav-detail">{detail}</span>
                  </button>
                )
              })}
            </nav>
            <div className="gmc-nav-note">
              <strong>生效规则</strong>
              <span>板块绑定只影响新会话；能力与引擎修改保存后立即生效。</span>
            </div>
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
.gmc-root{
  --gmc-accent:#7b5f92;
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 10%,transparent);
  --gmc-line:var(--dsw-alias-border-l2);
  --gmc-line-strong:var(--dsw-alias-border-l4);
  --gmc-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,var(--dsw-alias-bg-base));
  --gmc-panel-2:var(--dsw-alias-bg-layer-2);
  --gmc-muted:var(--dsw-alias-label-tertiary);
  --gmc-ok:var(--dsw-alias-state-success-primary);
  --gmc-warn:var(--dsw-alias-state-warning-primary);
  --gmc-danger:var(--dsw-alias-state-danger);
  --gmc-mono:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);
  height:100%;width:100%;overflow:hidden;box-sizing:border-box;
  background:
    radial-gradient(circle at 14% -12%,color-mix(in srgb,var(--gmc-accent) 7%,transparent),transparent 29%),
    radial-gradient(circle at 100% 0,color-mix(in srgb,var(--gmc-warn) 3%,transparent),transparent 22%),
    var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-primary);font-size:12.5px;
  container-type:inline-size;container-name:gaea-modelcenter;
}
.gmc-root *,.gmc-root *::before,.gmc-root *::after{box-sizing:border-box;}
.gmc-root button,.gmc-root input,.gmc-root select{font:inherit;}
.gmc-root :is(button,input,select,[tabindex]):focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;}
.gmc-shell{width:min(100%,1360px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:${h(9)};padding:${h(16)} ${h(22)} ${h(18)};}
.gmc-topbar{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:${h(22)};padding:${h(2)} ${h(2)} ${h(12)};border-bottom:.5px solid var(--gmc-line);}
.gmc-identity{min-width:0;display:flex;align-items:center;gap:${h(12)};}
.gmc-brand-mark{width:42px;height:42px;flex:none;display:grid;place-items:center;border:.5px solid color-mix(in srgb,var(--gmc-accent) 34%,var(--gmc-line));border-radius:11px;background:var(--gmc-accent-soft);color:var(--gmc-accent);box-shadow:inset 0 1px 0 color-mix(in srgb,white 16%,transparent);}
.gmc-kicker{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:8.5px;letter-spacing:.09em;}
.gmc-identity h1{margin:5px 0 2px;font-size:28px;line-height:1.05;letter-spacing:-.045em;}
.gmc-identity p{margin:0;color:var(--dsw-alias-label-secondary);font-size:10.5px;}
.gmc-summary{display:grid;grid-template-columns:repeat(3,minmax(102px,1fr));min-width:${h(352)};overflow:hidden;border:.5px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-panel) 82%,transparent);}
.gmc-summary-item{min-width:0;padding:${h(8)} ${h(11)};border-left:.5px solid var(--gmc-line);background:transparent;}
.gmc-summary-item:first-child{border-left:0;}
.gmc-summary-item:nth-child(1){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-accent) 7%,transparent),transparent);}
.gmc-summary-item:nth-child(2){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-ok) 5%,transparent),transparent);}
.gmc-summary-item:nth-child(3){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-warn) 5%,transparent),transparent);}
.gmc-summary-item span{display:block;color:var(--gmc-muted);font-size:8.5px;}
.gmc-summary-item strong{display:block;margin-top:${h(3)};font-family:var(--gmc-mono);font-size:16px;line-height:1;font-variant-numeric:tabular-nums;}
.gmc-summary-item strong small{font-size:10px;color:var(--gmc-muted);font-weight:500;}
.gmc-summary-item em{display:block;margin-top:${h(3)};overflow:hidden;color:var(--gmc-muted);font-size:8px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-band{flex:none;min-width:0;display:grid;grid-template-columns:174px minmax(0,1fr);align-items:stretch;border:.5px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-panel) 76%,transparent);overflow:hidden;}
.gmc-route-band-title{display:flex;flex-direction:column;justify-content:center;gap:${h(3)};padding:${h(8)} ${h(11)};border-right:.5px solid var(--gmc-line);background:linear-gradient(120deg,var(--gmc-accent-soft),transparent);}
.gmc-route-band-title span{display:inline-flex;align-items:center;gap:${h(5)};color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:7.5px;letter-spacing:.08em;}
.gmc-route-band-title i{width:5px;height:5px;border-radius:50%;background:var(--gmc-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gmc-ok) 10%,transparent);}
.gmc-route-band-title strong{font-size:8.5px;font-weight:520;color:var(--gmc-muted);line-height:1.35;}
.gmc-route-band-list{min-width:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));}
.gmc-route-band-list button{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:${h(3)};padding:${h(7)} ${h(9)};border:0;border-left:.5px solid var(--gmc-line);background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;}
.gmc-route-band-list button:first-child{border-left:0;}
.gmc-route-band-list button:hover{background:color-mix(in srgb,var(--gmc-accent) 6%,transparent);}
.gmc-route-band-list button:active{transform:translateY(1px);}
.gmc-route-band-list button span{color:var(--gmc-muted);font-size:7.5px;}
.gmc-route-band-list button strong{min-width:0;overflow:hidden;font-family:var(--gmc-mono);font-size:7.5px;font-weight:520;text-overflow:ellipsis;white-space:nowrap;}
.gmc-workbench{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:236px minmax(0,1fr);gap:${h(12)};}
.gmc-nav{min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gmc-line);border-radius:14px;background:var(--gmc-panel);}
.gmc-nav-head{flex:none;display:flex;flex-direction:column;gap:${h(2)};padding:${h(13)} ${h(14)} ${h(10)};border-bottom:.5px solid var(--gmc-line);}
.gmc-nav-head strong{font-size:13px;line-height:1.25;letter-spacing:-.015em;}
.gmc-nav-head>span:last-child{color:var(--gmc-muted);font-size:8.5px;}
.gmc-nav-list{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(4)};padding:${h(8)};scrollbar-width:thin;}
.gmc-nav-item{width:100%;min-height:64px;display:grid;grid-template-columns:30px minmax(0,1fr) auto;align-items:center;gap:${h(7)};padding:${h(7)} ${h(8)};border:.5px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,transparent);color:var(--dsw-alias-label-primary);}
.gmc-nav-item.is-active{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:linear-gradient(110deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 78%,transparent));color:var(--dsw-alias-label-primary);}
.gmc-nav-icon{width:29px;height:29px;display:grid;place-items:center;border:.5px solid var(--gmc-line);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--gmc-muted);}
.gmc-nav-item.is-active .gmc-nav-icon{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 9%,var(--dsw-alias-bg-base));color:var(--gmc-accent);}
.gmc-nav-copy{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-nav-copy strong{font-size:10.5px;line-height:1.3;}
.gmc-nav-copy small{overflow:hidden;color:var(--gmc-muted);font-size:8px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gmc-nav-detail{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:7.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-accent);}
.gmc-nav-note{margin-top:auto;padding:${h(11)} ${h(12)};border-top:.5px solid var(--gmc-line);background:color-mix(in srgb,var(--gmc-panel-2) 60%,transparent);}
.gmc-nav-note strong{display:block;font-size:9px;line-height:1.35;}
.gmc-nav-note span{display:block;margin-top:${h(3)};color:var(--gmc-muted);font-size:8px;line-height:1.5;}
.gmc-workspace{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gmc-line);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 76%,var(--dsw-alias-bg-base));}
.gmc-workspace-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:${h(14)};padding:${h(11)} ${h(14)};border-bottom:.5px solid var(--gmc-line);background:linear-gradient(110deg,color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-panel)),var(--gmc-panel));}
.gmc-workspace-title{min-width:0;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;column-gap:${h(8)};row-gap:${h(1)};}
.gmc-workspace-title>span{grid-column:1/-1;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:8px;letter-spacing:.08em;}
.gmc-workspace-title strong{font-size:16px;line-height:1.15;letter-spacing:-.025em;}
.gmc-workspace-title p{margin:0;color:var(--gmc-muted);font-size:9px;line-height:1.4;}
.gmc-workspace-actions{display:flex;align-items:center;gap:${h(7)};flex:none;}
.gmc-workspace-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:${h(11)} ${h(12)} ${h(18)};scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) transparent;}
.gmc-live{display:inline-flex;align-items:center;gap:${h(4)};padding:${h(3)} ${h(7)};border:.5px solid var(--gmc-line);border-radius:99px;background:var(--gmc-panel);white-space:nowrap;}
.gmc-live:not(.is-error){color:var(--gmc-ok);}
.gmc-live.is-error{color:var(--gmc-danger);}
.gmc-stack{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-row{display:flex;}
.gmc-split{justify-content:space-between;align-items:center;gap:${h(10)};}
.gmc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(9)};}
.gmc-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:${h(9)};}
.gmc-field{min-width:0;display:flex;flex-direction:column;gap:${h(4)};font-size:10px;}
.gmc-field>.gmc-dim{margin-left:${h(1)};font-size:8.5px;}
.gmc-dim{color:var(--gmc-muted);font-size:10px;}
.gmc-danger{color:var(--gmc-danger);font-size:10px;}
.gmc-select{height:32px;min-width:0;border:.5px solid var(--gmc-line-strong);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:10.5px;}
.gmc-input{font-size:10.5px;}
.gmc-card{min-width:0;padding:${h(12)};border:.5px solid var(--gmc-line);border-radius:11px;background:var(--gmc-panel);transition:border-color 160ms ease,background-color 160ms ease;}
.gmc-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 18%,var(--gmc-line));}
.gmc-card-title{font-size:11.5px;font-weight:650;}
.gmc-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(10)};}
.gmc-title-line{min-width:0;align-items:center;gap:${h(7)};flex-wrap:wrap;}
.gmc-card-actions{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;justify-content:flex-end;}
.gmc-global-strip{padding:${h(11)} ${h(13)};background:linear-gradient(100deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 88%,transparent));}
.gmc-binding-grid,.gmc-capability-grid,.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${h(9)};}
.gmc-binding-card.is-dirty{border-color:color-mix(in srgb,var(--gmc-warn) 48%,var(--gmc-line));}
.gmc-binding-card .gmc-grid3{margin-top:${h(10)};grid-template-columns:minmax(0,1.1fr) minmax(0,1.25fr) minmax(92px,.7fr);}
.gmc-savebar{display:flex;align-items:center;gap:${h(8)};padding:${h(10)} ${h(12)};border:.5px solid var(--gmc-line);border-radius:10px;background:var(--gmc-panel-2);}
.gmc-savebar>div{margin-right:auto;}
.gmc-note{padding:${h(8)} ${h(10)};border-left:2px solid color-mix(in srgb,var(--gmc-accent) 45%,var(--gmc-line));background:var(--gmc-accent-soft);color:var(--dsw-alias-label-secondary);font-size:9px;line-height:1.55;}
.gmc-section-intro,.gmc-section-head{display:flex;align-items:center;justify-content:space-between;gap:${h(12)};padding:${h(2)} ${h(1)};}
.gmc-section-intro>div:first-child,.gmc-section-head>div{min-width:0;display:flex;align-items:baseline;gap:${h(8)};}
.gmc-section-intro strong,.gmc-section-head strong{font-size:11.5px;}
.gmc-section-intro span,.gmc-section-head span{color:var(--gmc-muted);font-size:9.5px;}
.gmc-section-tools{display:flex;align-items:center;gap:${h(7)};}
.gmc-capability-card{display:flex;flex-direction:column;gap:${h(8)};}
.gmc-capability-card.is-bound{border-color:color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line));}
.gmc-capability-title{min-width:0;display:flex;align-items:center;gap:${h(8)};}
.gmc-capability-title>div{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-capability-icon,.gmc-engine-icon{width:29px;height:29px;flex:none;display:grid;place-items:center;border:.5px solid var(--gmc-line);border-radius:8px;background:var(--gmc-accent-soft);color:var(--gmc-accent);}
.gmc-route-value{max-width:190px;overflow:hidden;color:var(--dsw-alias-label-secondary);font-family:var(--gmc-mono);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty{color:var(--gmc-muted);}
.gmc-model-groups{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-model-group{overflow:hidden;border:.5px solid var(--gmc-line);border-radius:12px;background:var(--gmc-panel);}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:${h(10)};padding:${h(10)} ${h(12)};border-bottom:.5px solid var(--gmc-line);background:linear-gradient(100deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 92%,transparent));}
.gmc-model-engine{min-width:0;display:flex;align-items:center;gap:${h(8)};}
.gmc-model-engine>div{min-width:0;display:flex;flex-direction:column;gap:${h(3)};}
.gmc-model-engine-title{display:flex;align-items:center;gap:${h(6)};flex-wrap:wrap;}
.gmc-model-engine-title strong{font-size:11.5px;}
.gmc-count{flex:none;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:8.5px;font-variant-numeric:tabular-nums;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:${h(7)};padding:${h(10)};}
.gmc-model-card{min-width:0;display:flex;flex-direction:column;gap:${h(7)};padding:${h(9)} ${h(10)};border:.5px solid var(--gmc-line);border-radius:9px;background:var(--dsw-alias-bg-base);transition:border-color 160ms ease,background-color 160ms ease;}
.gmc-model-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 3%,var(--dsw-alias-bg-base));}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(6)};}
.gmc-model-card-head strong{min-width:0;overflow-wrap:anywhere;font-family:var(--gmc-mono);font-size:9.5px;font-weight:600;line-height:1.5;}
.gmc-model-card-head .gmc-card-title{font-family:inherit;}
.gmc-model-label{overflow:hidden;color:var(--gmc-muted);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-card-foot{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;margin-top:auto;}
.gmc-model-bound{padding:${h(2)} ${h(5)};border-radius:5px;background:var(--gmc-accent-soft);color:var(--gmc-accent);font-size:8px;}
.gmc-engine-card{display:flex;flex-direction:column;gap:${h(8)};}
.gmc-engine-card.is-disabled{opacity:.68;}
.gmc-engine-head{align-items:flex-start;}
.gmc-engine-title{min-width:0;display:flex;align-items:flex-start;gap:${h(8)};}
.gmc-engine-title>div{min-width:0;}
.gmc-engine-meta{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;margin-top:${h(4)};}
.gmc-engine-switch{display:flex;align-items:center;gap:${h(5)};flex:none;}
.gmc-engine-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:${h(5)};}
.gmc-engine-actions{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;}
.gmc-status{max-width:100%;display:inline-flex;align-items:center;gap:${h(4)};min-height:20px;padding:0 ${h(6)};border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gmc-muted);font-size:8.5px;white-space:nowrap;}
.gmc-status.is-ok{background:color-mix(in srgb,var(--gmc-ok) 9%,transparent);color:var(--gmc-ok);}
.gmc-status.is-error{max-width:340px;background:color-mix(in srgb,var(--gmc-danger) 9%,transparent);color:var(--gmc-danger);}
.gmc-status-meta{max-width:210px;overflow:hidden;color:var(--gmc-muted);text-overflow:ellipsis;}
.gmc-wide-card{width:100%;}
.gmc-wide-card .gmc-grid3{margin-top:${h(8)};}
.gmc-error{flex:none;display:flex;align-items:center;gap:${h(8)};margin:${h(9)} ${h(12)} 0;padding:${h(9)} ${h(11)};border:.5px solid color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));border-radius:9px;background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-panel));color:var(--gmc-danger);}
.gmc-error>div{min-width:0;flex:1;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-error strong{font-size:10.5px;}
.gmc-error span{margin:0;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:9px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-loading{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${h(9)};}
.gmc-loading span{height:132px;border:.5px solid var(--gmc-line);border-radius:11px;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent),color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent),color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent));background-size:220% 100%;animation:gmc-shimmer 1.2s ease-in-out infinite;}
.gmc-spin{animation:gmc-spin .9s linear infinite;}
@keyframes gmc-shimmer{to{background-position:-120% 0;}}
@keyframes gmc-spin{to{transform:rotate(360deg);}}
.gmc-root :is(button,.gmc-card,.gmc-model-card,.gmc-model-group,.gmc-nav-item){transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,opacity 160ms ease,transform 160ms ease;}
.gmc-root button:active:not(:disabled){transform:translateY(1px);}

/* Premium routing console */
.gmc-root{
  --gmc-ease:cubic-bezier(.32,.72,0,1);
  --gmc-surface:color-mix(in srgb,var(--dsw-alias-bg-base) 89%,#e9e5dd);
  background:
    radial-gradient(ellipse at 8% -10%,color-mix(in srgb,var(--gmc-accent) 13%,transparent),transparent 34%),
    radial-gradient(ellipse at 98% 3%,color-mix(in srgb,#806f58 9%,transparent),transparent 28%),
    linear-gradient(145deg,color-mix(in srgb,var(--gmc-surface) 94%,#f8f6f1),var(--gmc-surface));
}
.gmc-shell{gap:${h(10)};padding:${h(17)} ${h(24)} ${h(18)};}
.gmc-topbar{
  padding:${h(16)} ${h(18)};
  border:0;border-radius:25px;
  background:linear-gradient(145deg,color-mix(in srgb,var(--gmc-panel) 90%,#fbf9f5),color-mix(in srgb,var(--gmc-panel) 70%,transparent));
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 72%,transparent),0 30px 70px -56px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);
}
.gmc-brand-mark{
  width:48px;height:48px;border:0;border-radius:15px;
  background:
    radial-gradient(circle at 34% 22%,color-mix(in srgb,#fff 58%,transparent),transparent 34%),
    var(--gmc-accent-soft);
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 22%,transparent),inset 0 1px 1px color-mix(in srgb,#fff 70%,transparent),0 18px 38px -30px color-mix(in srgb,var(--gmc-accent) 45%,transparent);
}
.gmc-identity h1{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:31px;font-weight:680;letter-spacing:-.05em;}
.gmc-summary{border:0;border-radius:17px;overflow:visible;background:transparent;box-shadow:none;gap:${h(7)};}
.gmc-summary-item{
  border:0!important;border-radius:14px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base) 48%,transparent)!important;
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 64%,transparent);
}
.gmc-route-band{
  border:0;border-radius:18px;
  background:color-mix(in srgb,var(--gmc-panel) 74%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 62%,transparent),0 20px 45px -40px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);
}
.gmc-route-band-title{border-right-color:var(--gmc-line);background:linear-gradient(120deg,color-mix(in srgb,var(--gmc-accent) 9%,transparent),transparent);}
.gmc-route-band-list button{border-left-color:var(--gmc-line);transition:background-color 360ms var(--gmc-ease),transform 520ms var(--gmc-ease);}
.gmc-route-band-list button:hover{transform:translateY(-1px);background:color-mix(in srgb,var(--gmc-accent) 7%,transparent);}
.gmc-nav,.gmc-workspace{
  border:0;border-radius:24px;
  background:color-mix(in srgb,var(--gmc-panel) 72%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 66%,transparent),0 30px 72px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);
}
.gmc-nav-head,.gmc-workspace-head{
  border-bottom-color:var(--gmc-line);
  background:linear-gradient(140deg,color-mix(in srgb,var(--gmc-accent) 6%,var(--gmc-panel)),transparent);
}
.gmc-nav-item{min-height:70px;border-radius:16px;transition:background-color 320ms var(--gmc-ease),transform 520ms var(--gmc-ease),box-shadow 420ms var(--gmc-ease);}
.gmc-nav-item.is-active{
  border-color:transparent;
  background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-accent) 12%,var(--gmc-panel)),color-mix(in srgb,var(--gmc-panel) 74%,transparent));
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 18%,transparent),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent);
}
.gmc-nav-icon{border:0;border-radius:11px;box-shadow:inset 0 0 0 .5px var(--gmc-line);}
.gmc-workspace-head{padding:${h(14)} ${h(17)};border-radius:24px 24px 0 0;}
.gmc-workspace-title strong{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:18px;letter-spacing:-.035em;}
.gmc-workspace-scroll{padding:${h(14)} ${h(15)} ${h(18)};}
.gmc-card,.gmc-binding-card,.gmc-capability-card,.gmc-engine-card{
  border:0;border-radius:17px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base) 43%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent),0 20px 44px -42px color-mix(in srgb,var(--dsw-alias-label-primary) 32%,transparent);
  transition:transform 520ms var(--gmc-ease),box-shadow 420ms var(--gmc-ease),background-color 320ms var(--gmc-ease);
}
.gmc-card:hover,.gmc-binding-card:hover,.gmc-capability-card:hover,.gmc-engine-card:hover{
  transform:translateY(-2px);
  background:color-mix(in srgb,var(--gmc-accent) 4%,var(--dsw-alias-bg-base));
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 14%,transparent),0 26px 52px -42px color-mix(in srgb,var(--gmc-accent) 30%,transparent);
}
.gmc-savebar{border:0;border-radius:16px;background:color-mix(in srgb,var(--gmc-panel-2) 72%,transparent);box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent);}
@container gaea-modelcenter (max-width:1100px){
  .gmc-shell{padding:${h(16)} ${h(18)} ${h(18)};}
  .gmc-workbench{grid-template-columns:218px minmax(0,1fr);}
}
@container gaea-modelcenter (max-width:900px){
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:${h(10)};padding-bottom:${h(10)};}
  .gmc-summary{width:100%;min-width:0;}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{padding:${h(6)} ${h(9)};border-right:0;border-bottom:.5px solid var(--gmc-line);}
  .gmc-route-band-title strong{display:none;}
  .gmc-route-band-list{overflow-x:auto;grid-template-columns:repeat(5,minmax(138px,1fr));}
  .gmc-workbench{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);gap:${h(9)};}
  .gmc-nav{min-height:auto;}
  .gmc-nav-head,.gmc-nav-note{display:none;}
  .gmc-nav-list{flex:none;overflow:visible;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${h(6)};padding:${h(6)};}
  .gmc-nav-item{min-height:54px;}
  .gmc-binding-grid,.gmc-capability-grid,.gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-binding-card .gmc-grid3{grid-template-columns:1fr 1fr;}
}
@container gaea-modelcenter (max-width:680px){
  .gmc-shell{gap:${h(9)};padding:${h(12)} ${h(12)} ${h(14)};}
  .gmc-identity p{display:none;}
  .gmc-route-band-title{display:none;}
  .gmc-route-band-list button{padding:${h(6)} ${h(8)};}
  .gmc-summary-item{padding:${h(7)} ${h(8)};}
  .gmc-summary-item strong{font-size:14px;}
  .gmc-summary-item em{display:none;}
  .gmc-nav-item{grid-template-columns:28px minmax(0,1fr);min-height:48px;}
  .gmc-nav-copy small,.gmc-nav-detail{display:none;}
  .gmc-workspace-title p{display:none;}
  .gmc-grid2,.gmc-grid3,.gmc-binding-card .gmc-grid3,.gmc-loading,.gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-card-head{flex-direction:column;}
  .gmc-card-actions{width:100%;justify-content:flex-start;}
  .gmc-section-intro,.gmc-section-head{align-items:flex-start;flex-direction:column;}
  .gmc-savebar{align-items:flex-start;flex-wrap:wrap;}
}
@container gaea-modelcenter (max-width:520px){
  .gmc-shell{padding:${h(10)};}
  .gmc-brand-mark{width:36px;height:36px;border-radius:9px;}
  .gmc-identity h1{font-size:20px;}
  .gmc-summary-item{padding:${h(6)}; border-left-width:0; border-top:.5px solid var(--gmc-line);}
  .gmc-summary-item:first-child{border-top:0;}
  .gmc-summary{grid-template-columns:1fr;}
  .gmc-nav-list{gap:${h(4)};padding:${h(4)};}
  .gmc-nav-item{padding:${h(6)};grid-template-columns:24px minmax(0,1fr);}
  .gmc-nav-icon{width:24px;height:24px;border-radius:6px;}
  .gmc-nav-copy strong{font-size:9.5px;}
  .gmc-workspace-head{align-items:stretch;flex-direction:column;gap:${h(7)};padding:${h(9)} ${h(10)};}
  .gmc-workspace-actions{justify-content:space-between;}
  .gmc-workspace-scroll{padding:${h(9)};}
  .gmc-error{margin:${h(7)} ${h(9)} 0;}
}
@media (max-height:720px){
  .gmc-shell{gap:${h(8)};padding-top:${h(11)};padding-bottom:${h(12)};}
  .gmc-topbar{padding-bottom:${h(9)};}
  .gmc-brand-mark{width:36px;height:36px;}
  .gmc-identity h1{font-size:20px;}
  .gmc-identity p,.gmc-summary-item em{display:none;}
  .gmc-summary-item{padding:${h(6)} ${h(9)};}
  .gmc-nav-note{display:none;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
`

const SIMPLE_CSS = `
.gmc-root{
  background:var(--dsw-alias-bg-base);
  --gmc-ease:cubic-bezier(.2,.7,.2,1);
}
.gmc-shell{width:min(100%,1200px);gap:${h(10)};padding:${h(20)} ${h(24)} ${h(20)};}
.gmc-topbar{
  align-items:center;padding:0 0 ${h(16)};border:0;border-bottom:.5px solid var(--gmc-line);border-radius:0;background:transparent;box-shadow:none;
}
.gmc-brand-mark{width:36px;height:36px;border-radius:9px;background:var(--gmc-accent-soft);box-shadow:inset 0 0 0 .5px var(--gmc-line);}
.gmc-identity{gap:${h(10)};}
.gmc-identity h1{font-family:var(--dsw-font-family,"PingFang SC",sans-serif);font-size:24px;font-weight:650;letter-spacing:-.03em;}
.gmc-identity p{font-size:10px;}
.gmc-summary{display:flex;min-width:0;gap:${h(16)};overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;}
.gmc-summary-item{padding:0;border:0!important;border-radius:0;background:transparent!important;box-shadow:none;}
.gmc-summary-item span{font-size:8px;}
.gmc-summary-item strong{margin-top:2px;font-size:14px;}
.gmc-summary-item em{display:none;}
.gmc-route-band{
  border:0;border-radius:0;background:transparent;box-shadow:none;
  grid-template-columns:150px minmax(0,1fr);
  border-bottom:.5px solid var(--gmc-line);
}
.gmc-route-band-title{padding:${h(7)} 0;border-right:.5px solid var(--gmc-line);background:transparent;}
.gmc-route-band-title strong{font-size:8px;}
.gmc-route-band-list button{padding:${h(7)} ${h(8)};}
.gmc-nav,.gmc-workspace{
  border:0;border-radius:0;
  background:transparent;
  box-shadow:none;
}
.gmc-nav{border-right:.5px solid var(--gmc-line);border-radius:0;}
.gmc-nav-head{padding:${h(8)} 0 ${h(10)};border-bottom:.5px solid var(--gmc-line);background:transparent;}
.gmc-nav-list{padding:${h(8)} 0;gap:2px;}
.gmc-nav-item{min-height:52px;border:0;border-radius:7px;padding:${h(7)} ${h(8)};}
.gmc-nav-item.is-active{border:0;background:color-mix(in srgb,var(--gmc-accent) 7%,transparent);box-shadow:none;}
.gmc-nav-icon{width:26px;height:26px;border:0;border-radius:6px;box-shadow:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.gmc-nav-note{border-top:.5px solid var(--gmc-line);background:transparent;}
.gmc-workspace{border:.5px solid var(--gmc-line);border-radius:10px;overflow:hidden;background:transparent;}
.gmc-workspace-head{padding:${h(12)} ${h(14)};border-bottom:.5px solid var(--gmc-line);background:transparent;}
.gmc-workspace-title strong{font-size:15px;font-weight:600;letter-spacing:-.02em;}
.gmc-workspace-scroll{padding:${h(12)} ${h(12)} ${h(16)};}
.gmc-card,.gmc-binding-card,.gmc-capability-card,.gmc-engine-card,.gmc-savebar{
  border:.5px solid var(--gmc-line);border-radius:8px;background:transparent;box-shadow:none;
}
.gmc-card:hover,.gmc-binding-card:hover,.gmc-capability-card:hover,.gmc-engine-card:hover{transform:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent);box-shadow:none;}
@container gaea-modelcenter (max-width:900px){
  .gmc-summary{gap:${h(12)};}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{display:none;}
  .gmc-nav{border-right:0;border-bottom:.5px solid var(--gmc-line);}
}
@container gaea-modelcenter (max-width:680px){
  .gmc-shell{padding:${h(14)} ${h(14)};}
  .gmc-summary{display:none;}
  .gmc-brand-mark{width:32px;height:32px;}
  .gmc-identity h1{font-size:21px;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;}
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
