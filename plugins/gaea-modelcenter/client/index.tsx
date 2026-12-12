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
  Input,
  SegmentedTabs,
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

const KIND_META: Record<string, { label: string; color: string }> = {
  llm: { label: '对话', color: 'var(--dsw-alias-state-business-primary)' },
  image: { label: '生图', color: '#f59e0b' },
  tts: { label: '语音', color: '#2dd4bf' },
  stt: { label: '识别', color: '#38bdf8' },
  ocr: { label: 'OCR', color: '#a78bfa' },
  rerank: { label: '精排', color: '#fb7185' },
  embedding: { label: '向量', color: '#34d399' },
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

function cardStyle(): Record<string, string> {
  return {
    background: 'var(--dsw-alias-bg-layer-1)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 10,
    padding: `${h(12)} ${h(14)}`,
  }
}

function StatusLine({ status }: { status?: { connected?: boolean; error?: string; latencyMs?: number; lastChecked?: string } }) {
  if (!status || (!status.connected && !status.error)) {
    return <div className="gmc-dim">未探测</div>
  }
  if (status.connected) {
    return (
      <div className="gmc-row" style={{ gap: h(6), alignItems: 'center' }}>
        <StateDot state="done" size={6} />
        <span>连通 · {status.modelCount} 模型 · {status.latencyMs}ms · {status.lastChecked}</span>
      </div>
    )
  }
  return (
    <div className="gmc-row" style={{ gap: h(6), alignItems: 'center' }}>
      <StateDot state="error" size={6} />
      <span className="gmc-danger" title={status.error}>失败：{status.error}</span>
    </div>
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
    { value: '__manual__', label: '✎ 手输…' },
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

function BindingsTab({ bindingsSnap, providers, onChanged }: {
  bindingsSnap: { bindings: Record<string, any>; defaultModel: any; boards: Array<{ board: string; preset: string }> } | null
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

  // submitBindings 全量提交（面板五行 + 快照里其余行原样保留）
  const submitBindings = async (note: string) => {
    setBusy(true)
    setMsg('')
    try {
      const merged: Record<string, any> = { ...(bindingsSnap?.bindings || {}) }
      for (const [preset, draft] of Object.entries(drafts)) {
        const row = normRow(draft)
        if (!row) delete merged[preset]
        else merged[preset] = row
      }
      await rpc('setBindings', { bindings: merged })
      setMsg(note)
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
      <div style={cardStyle()}>
        <div className="gmc-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 600 }}>全局默认模型</div>
            <div className="gmc-dim">DSH 原生设置：没有绑定的预设（含编程板块 standard）走这里。</div>
          </div>
          <Tag>{bindingsSnap.defaultModel?.provider || '—'} / {bindingsSnap.defaultModel?.model || '—'}</Tag>
        </div>
      </div>
      {bindingsSnap.boards.map((row) => {
        const draft = drafts[row.preset] || { provider: '', model: '', reasoningEffort: '' }
        const provider = providers.find((p) => p.id === draft.provider)
        const eff = bindingsSnap.bindings[row.preset]
        const bound = !!eff
        const rowDirty = (() => {
          const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || '' } : null
          return JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
        })()
        const setDraft = (patch: Partial<BindingDraft>) =>
          setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }))
        return (
          <div key={row.preset} style={{ ...cardStyle(), ...(rowDirty ? { borderColor: 'var(--dsw-alias-state-warning, #f59e0b)' } : {}) }}>
            <div className="gmc-row" style={{ justifyContent: 'space-between', marginBottom: h(8) }}>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600 }}>{row.board}</span>
                <span className="gmc-dim">预设 {row.preset}</span>
                {rowDirty ? (
                  <Tag tone="warning">未保存</Tag>
                ) : bound ? (
                  <Tag tone="info">{eff.provider} / {eff.model}{eff.reasoningEffort ? ` · ${eff.reasoningEffort}` : ''}</Tag>
                ) : (
                  <Tag>默认</Tag>
                )}
              </div>
              <div className="gmc-row" style={{ gap: h(6) }}>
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
                <Button size="sm" disabled={busy || !rowDirty}
                  onClick={() => void submitBindings(`${row.board} 已绑定${draft.provider ? `：${draft.provider}/${draft.model || '（未选模型）'}` : '回默认'} · 新会话生效`)}>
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
          </div>
        )
      })}
      <div className="gmc-row" style={{ gap: h(10), alignItems: 'center' }}>
        <Button size="sm" onClick={save} disabled={busy}>
          {busy ? '保存中…' : dirtyPresets.length ? `保存绑定（${dirtyPresets.length} 处未保存）` : '保存绑定'}
        </Button>
        {msg && <span className="gmc-dim">{msg}</span>}
      </div>
      <div className="gmc-dim">下拉只是草稿——逐行「应用」或此处「保存绑定」后才生效；生效值见行首标签。手动在会话里换过模型的会话以用户为准，绑定只钉新会话。候选与原生「模型」设置页同源。</div>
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
  const [openKinds, setOpenKinds] = useState<Record<string, boolean>>({ image: true, tts: true })

  const byKind: Record<string, Array<{ engine: string; engineLabel: string; model: any }>> = {}
  for (const e of engines) {
    for (const m of e.models || []) {
      const kind = m.kind || 'llm'
      ;(byKind[kind] = byKind[kind] || []).push({ engine: e.id, engineLabel: e.label, model: m })
    }
  }

  const startEdit = (capId: string) => {
    const cur = caps?.[capId] || {}
    setEditing(capId)
    setDraft({ engine: cur.engine || '', model: cur.model || '' })
  }

  const save = async (capId: string) => {
    setBusy(true)
    try {
      await rpc('setCapability', { capability: capId, engine: draft.engine, model: draft.model })
      setEditing('')
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gmc-stack">
      <div className="gmc-dim">能力包绑定决定各域用哪个引擎的哪个模型；消费方（剧照、识图、检索…）直接读绑定文件，改完即生效。留空=未绑定。</div>
      {CAPABILITIES.map((cap) => {
        const cur = caps?.[cap.id] || {}
        const editingThis = editing === cap.id
        const pool = engines.find((e) => e.id === draft.engine)?.models || []
        const filtered = pool.filter((m: any) => (m.kind || 'llm') === cap.kind || cap.kind === 'llm')
        return (
          <div key={cap.id} style={cardStyle()}>
            <div className="gmc-row" style={{ justifyContent: 'space-between' }}>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'baseline' }}>
                <span style={{ fontWeight: 600 }}>{cap.label}</span>
                <span className="gmc-dim">{cap.hint}</span>
              </div>
              {!editingThis ? (
                <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                  <span>{cur.engine ? `${cur.engine} / ${cur.model || '（未选模型）'}` : '未绑定'}</span>
                  <Button size="sm" variant="outline" onClick={() => startEdit(cap.id)}>绑定</Button>
                </div>
              ) : (
                <div className="gmc-row" style={{ gap: h(6), alignItems: 'center' }}>
                  <Button size="sm" disabled={busy} onClick={() => void save(cap.id)}>保存</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing('')}>取消</Button>
                </div>
              )}
            </div>
            {editingThis && (
              <div className="gmc-grid2" style={{ marginTop: h(8) }}>
                <label className="gmc-field">
                  <span className="gmc-dim">引擎</span>
                  <Select value={draft.engine} onChange={(v) => setDraft({ engine: v, model: '' })}
                    options={[{ value: '', label: '（未绑定）' }, ...engines.filter((e) => e.enabled).map((e) => ({ value: e.id, label: e.label }))]} />
                </label>
                <label className="gmc-field">
                  <span className="gmc-dim">模型（{cap.kind} 类）</span>
                  <ModelPicker value={draft.model} models={filtered.map((m: any) => ({ id: m.id, label: m.id }))}
                    providerId={draft.engine} onChange={(v) => setDraft({ model: v })} />
                </label>
              </div>
            )}
          </div>
        )
      })}

      <div style={{ fontWeight: 600, marginTop: h(6) }}>模型目录（按能力分类）</div>
      {Object.entries(byKind).sort(([a], [b]) => a.localeCompare(b)).map(([kind, rows]) => {
        const meta = KIND_META[kind] || { label: kind, color: 'var(--dsw-alias-label-secondary)' }
        const open = openKinds[kind] !== false
        return (
          <div key={kind} style={cardStyle()}>
            <button type="button" className="gmc-linkish" onClick={() => setOpenKinds((p) => ({ ...p, [kind]: !open }))}>
              <span style={{ color: meta.color }}>●</span> {meta.label}（{rows.length}）
              <span className="gmc-dim">{open ? '收起' : '展开'}</span>
            </button>
            {open && (
              <div className="gmc-chips">
                {rows.map((r) => (
                  <span key={r.engine + '/' + r.model.id} className="gmc-chip" title={`${r.engineLabel} · ${r.model.id}`}>
                    {r.model.id}
                    <span className="gmc-dim"> · {r.engineLabel}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {engines.every((e) => !(e.models || []).length) && (
        <div className="gmc-dim">还没有引擎拉到模型目录——去「引擎管理」页签点「测试连接」或「刷新目录」。</div>
      )}
    </div>
  )
}

// ── 页签三：引擎管理 ────────────────────────────────────────────

function EnginesTab({ engines, keyFlags, onChanged }: {
  engines: Array<any>
  keyFlags: Record<string, boolean>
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

  useEffect(() => {
    void probe()
    void pullWhirl()
    rpc('xaiAuthStatus').then((v) => setXaiAuth(v)).catch(() => { /* 静默 */ })
  }, [probe, pullWhirl])

  const act = async (id: string, endpoint: string, extra: Record<string, unknown> = {}, note?: string) => {
    setBusyId(id + endpoint)
    setMsg('')
    try {
      await rpc(endpoint, { id, ...extra })
      if (note) setMsg(note)
      onChanged()
    } catch (e: any) {
      setMsg(`${id}: ${e?.message || e}`)
    } finally {
      setBusyId('')
    }
  }

  const needsKey = (e: any) => ['xai', 'deepseek', 'glm', 'opencode-go', 'custom'].includes(e.type)
  const customs = engines.filter((e) => e.type === 'custom')

  return (
    <div className="gmc-stack">
      <div className="gmc-row" style={{ gap: h(10), alignItems: 'center' }}>
        <Button size="sm" variant="outline" onClick={() => { void onChanged(); void probe() }}>重新探测</Button>
        {msg && <span className="gmc-dim">{msg}</span>}
      </div>

      {engines.map((e) => {
        const urlDraft = urlDrafts[e.id] ?? e.baseUrl
        const dirtyUrl = urlDraft !== e.baseUrl
        const busy = busyId !== ''
        return (
          <div key={e.id} style={cardStyle()}>
            <div className="gmc-row" style={{ justifyContent: 'space-between', marginBottom: h(6) }}>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <span style={{ fontWeight: 600 }}>{e.label}</span>
                <Tag>{e.type}{e.isLocal ? ' · 本地' : ''}</Tag>
                <StatusLine status={e.status} />
              </div>
              <div className="gmc-row" style={{ gap: h(6), alignItems: 'center' }}>
                <span className="gmc-dim">启用</span>
                <Switch checked={!!e.enabled} label={`${e.label} 启用`} onChange={(v: boolean) => void act(e.id, 'saveEngine', { enabled: v }, undefined)} />
              </div>
            </div>
            <div className="gmc-row" style={{ gap: h(6), marginBottom: h(6) }}>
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
            <div className="gmc-row" style={{ gap: h(6), alignItems: 'center', flexWrap: 'wrap' }}>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'testEngine', {}, undefined).catch(() => { /* 状态已落卡，重拉即可 */ onChanged() })}>
                {busyId === e.id + 'testEngine' ? '测试中…' : '测试连接'}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'refreshEngine', {}, `已拉取目录`).catch((err) => setMsg(`${e.id}: ${err?.message || err}`))}>
                刷新目录
              </Button>
              {e.defaultModel && <span className="gmc-dim">默认模型 {e.defaultModel}</span>}
              {needsKey(e) && (
                <Button size="sm" variant="outline" onClick={() => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] }))}>
                  Key{keyFlags[e.id] ? '已设 ✓' : '未设'}
                </Button>
              )}
            </div>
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
                  placeholder={keyFlags[e.id] ? '已保存（输入新值覆盖，留空不动）' : '粘贴 API Key'} className="gmc-input" aria-label={`${e.label} API Key`} />
                <Button size="sm" disabled={busy} onClick={() => void act(e.id, 'setKey', { engine: e.id, key: keyDrafts[e.id] ?? '' }, 'Key 已保存（凭据体系托管）').then(() => setKeyDrafts((p) => ({ ...p, [e.id]: '' })))}>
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

      <div style={cardStyle()}>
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

      <div style={cardStyle()}>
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

function ModelCenterPanel() {
  const [tab, setTab] = useState('bindings')
  const [bindingsSnap, setBindingsSnap] = useState<any>(null)
  const [providers, setProviders] = useState<Array<any>>([])
  const [engines, setEngines] = useState<Array<any>>([])
  const [caps, setCaps] = useState<Record<string, any> | null>(null)
  const [keyFlags, setKeyFlags] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')

  const pullBindings = useCallback(async () => {
    try {
      const [b, m] = await Promise.all([rpc('getBindings'), rpc('getModels')])
      setBindingsSnap(b)
      setProviders(m.providers || [])
    } catch (e: any) {
      setError(String(e?.message || e))
    }
  }, [])
  const pullEngines = useCallback(async () => {
    try {
      const [e, k, c] = await Promise.all([rpc('listEngines'), rpc('listKeys'), rpc('listCapabilities')])
      setEngines(e.engines || [])
      setKeyFlags(k.keys || {})
      setCaps(c.capabilities || {})
    } catch (e: any) {
      setError(String(e?.message || e))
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

  return (
    <div className="gmc-root">
      <style>{CSS_TEXT}</style>
      <div className="gmc-wrap">
        <div className="gmc-row" style={{ alignItems: 'baseline', gap: h(10), justifyContent: 'space-between' }}>
          <div className="gmc-row" style={{ alignItems: 'baseline', gap: h(10) }}>
            <span style={{ fontSize: 20, fontWeight: 650 }}>模型中心</span>
            <span className="gmc-dim">Gaea V5 · 引擎 · 绑定 · 能力</span>
          </div>
        </div>
        <SegmentedTabs
          items={[
            { value: 'bindings', id: 'gmc-tab-bindings', panelId: 'gmc-panel-bindings', label: '板块绑定' },
            { value: 'models', id: 'gmc-tab-models', panelId: 'gmc-panel-models', label: '模型一览' },
            { value: 'engines', id: 'gmc-tab-engines', panelId: 'gmc-panel-engines', label: '引擎管理' },
          ]}
          value={tab}
          onChange={(id: string) => setTab(id)}
          label="模型中心页签"
        />
        {error && <div className="gmc-danger">{error}</div>}
        {tab === 'bindings' && <BindingsTab bindingsSnap={bindingsSnap} providers={providers} onChanged={() => void pullBindings()} />}
        {tab === 'models' && <CapabilitiesTab engines={engines} caps={caps} onChanged={() => void pullEngines()} />}
        {tab === 'engines' && <EnginesTab engines={engines} keyFlags={keyFlags} onChanged={() => void pullEngines()} />}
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
.gmc-root{height:100%;width:100%;overflow-y:auto;display:flex;flex-direction:column;align-items:center;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box;}
.gmc-wrap{width:100%;max-width:860px;display:flex;flex-direction:column;gap:${h(14)};padding:${h(28)} ${h(20)} ${h(40)};box-sizing:border-box;}
.gmc-stack{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-row{display:flex;}
.gmc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(10)};}
.gmc-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:${h(10)};}
.gmc-field{display:flex;flex-direction:column;gap:${h(4)};font-size:12px;}
.gmc-dim{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.gmc-danger{color:var(--dsw-alias-state-danger, #e5484d);font-size:12px;}
.gmc-select{height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:12px;}
.gmc-input{font-size:12px;}
.gmc-chips{display:flex;flex-wrap:wrap;gap:${h(6)};margin-top:${h(8)};}
.gmc-chip{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:${h(3)} ${h(8)};font-size:12px;background:var(--dsw-alias-bg-layer-2);}
.gmc-linkish{background:none;border:none;padding:0;color:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;gap:${h(8)};align-items:center;}
@media (max-width:720px){.gmc-grid3{grid-template-columns:1fr;}.gmc-grid2{grid-template-columns:1fr;}}
`

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ModelCenterPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 51, label: '模型中心' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
