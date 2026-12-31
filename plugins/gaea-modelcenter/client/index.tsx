// gaea-modelcenter browser half (M5) — 模型中心真面板：三页签。
//   板块绑定：运行树预设 × 预设模型（provider/model/推理档，清单宿主按
//             loader 预设条目动态回），保存即热生效（loader.update + home 层
//             覆盖块持久化）；默认模型只读展示。
//   模型一览：七路能力绑定卡（生图/识图/TTS/ASR/OCR/向量/精排）+ 引擎模型
//             目录按 kind 分组。
//   引擎管理：引擎卡（测试/刷新/启停/默认模型/Key/GLM 端点切换）+
//             自定义引擎增改删 + 本地引擎探活。
// 通道：同源 POST /api/gaea-modelcenter（宿主 fetch.register）；挂载拉一次，
// 写动作后重拉对应快照，不轮询（社区插件刷新纪律）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { CSS_TEXT } from './theme'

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
  runtime: { label: '本地进程', title: '本机运行台', description: '启停对话、生成、语音与检索服务。' },
  models: { label: '模型一览', title: '能力与目录', description: '配置图片、视觉、语音与检索能力。' },
  engines: { label: '引擎管理', title: '引擎连接', description: '管理云端连接、凭据、模型目录与自定义接口。' },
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
  if (tab === 'runtime') return <IconRemoteConnectionOutlineRegular size={size} />
  if (tab === 'models') return <IconLayersOutlineRegular size={size} />
  return <IconSettingsOutlineRegular size={size} />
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

function Select({ value, onChange, options, style, ariaLabel }: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string }>
  style?: Record<string, string>
  ariaLabel?: string
}) {
  return (
    <select
      className="gmc-select"
      aria-label={ariaLabel}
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

// 桌面/手机共用的页面内下拉。部分桌面 WebView 对原生 select 的鼠标弹层
// 响应不稳定，因此模型档位用普通按钮 + listbox 实现，选项一定进入页面层级。
function MenuSelect({ value, onChange, options, ariaLabel }: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string }>
  ariaLabel: string
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeEscape)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`gmc-menu-select${open ? ' is-open' : ''}`}>
      <button ref={triggerRef} type="button" className="gmc-menu-trigger" aria-haspopup="listbox" aria-expanded={open}
        aria-label={ariaLabel} onClick={() => setOpen((current) => !current)}>
        <span>{selected?.label || '请选择'}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="gmc-menu-popover" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => {
            const active = option.value === value
            return (
              <button key={option.value} type="button" role="option" aria-selected={active}
                className={`gmc-menu-option${active ? ' is-selected' : ''}`}
                onClick={() => { onChange(option.value); setOpen(false); triggerRef.current?.focus() }}>
                <span>{option.label}</span>
                {active && <i aria-hidden="true">✓</i>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ModelPicker 模型选择：已知模型走下拉；当前值不在清单或点「手输」换输入框。
function ModelPicker({ value, onChange, models, providerId, ariaLabel = '选择模型' }: {
  value: string
  onChange: (v: string) => void
  models: Array<{ id: string; label?: string }>
  providerId?: string
  ariaLabel?: string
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
        <Input value={value} onChange={(e: any) => onChange(e.target.value)} placeholder="模型 id（手输）" className="gmc-input" aria-label={`${ariaLabel}（手输）`} />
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
      ariaLabel={ariaLabel}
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
  // 不完整 = 供应商 / 模型只填了一半（两个方向都算）：它既不是有效绑定也不是「回默认」，
  // 放着不管会行级标脏；照原样提交的话模型侧会把这行当删除，把原有绑定静默解掉。
  const incomplete = (d?: BindingDraft) => !!d && (!!d.provider !== !!d.model)
  const dirtyPresets = (bindingsSnap.boards || [])
    .map((b) => b.preset)
    .filter((preset) => {
      const eff = normRow(bindingsSnap.bindings[preset]
        ? { provider: bindingsSnap.bindings[preset].provider, model: bindingsSnap.bindings[preset].model, reasoningEffort: bindingsSnap.bindings[preset].reasoningEffort || '' } as BindingDraft : undefined)
      const current = drafts[preset]
      if (incomplete(current)) return true
      const draft = normRow(current)
      return JSON.stringify(eff || null) !== JSON.stringify(draft || null)
    })
  const incompleteCount = (bindingsSnap.boards || []).filter((row) => incomplete(drafts[row.preset])).length

  // submitBindings 全量提交（面板五行 + 快照里其余行原样保留）。
  // 「供应商/模型只填一半」的行不提交（incomplete 两个方向都拦）：它既不是有效绑定
  // 也不是「回默认」——按删除提交的话，在别行点一次「应用/保存」就会把这行原有绑定
  // 静默解掉。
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
      setMsg(skipped ? `${note} · ${skipped} 行供应商或模型没填全，未提交（原绑定保留）` : note)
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
    const rowDirty = incomplete(draft) || JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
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
          <div className="gmc-field">
            <span className="gmc-dim">供应商</span>
            {/* 换供应商/模型时推理档一并清空：推理档跟着模型走，把上一任模型的档带过去会在
                session/selectModel 抛 UNSUPPORTED_REASONING_EFFORT（2026-12-22 whirl）。 */}
            <Select ariaLabel="供应商" value={draft.provider} options={providerOptions} onChange={(v) => setDraft({ provider: v, model: '', reasoningEffort: '' })} />
          </div>
          <div className="gmc-field">
            <span className="gmc-dim">模型</span>
            <ModelPicker ariaLabel="模型" value={draft.model} models={provider?.models || []} providerId={draft.provider} onChange={(v) => setDraft({ model: v, reasoningEffort: '' })} />
          </div>
          <div className="gmc-field">
            <span className="gmc-dim">推理档</span>
            <Select ariaLabel="推理档" value={draft.reasoningEffort} options={EFFORT_OPTIONS} onChange={(v) => setDraft({ reasoningEffort: v })} />
          </div>
        </div>
        {incomplete(draft) && <div className="gmc-binding-warning">{draft.provider ? '选了供应商后还需选模型' : '手输了模型，还需选供应商'}</div>}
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
              const rowDirty = incomplete(draft) || JSON.stringify(effRow ? normRow(effRow as BindingDraft) : null) !== JSON.stringify(normRow(draft))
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
          <strong>{dirtyPresets.length ? `${dirtyPresets.length} 项更改待保存` : '所有板块路由均已生效'}</strong>
          <div className="gmc-dim">
            {incompleteCount
              ? `还有 ${incompleteCount} 项供应商或模型没填全，补全或撤销后才能保存。`
              : dirtyPresets.length
                ? '保存后，新会话按这里的模型启动；会话内手选仍优先。'
                : '选择左侧板块即可调整，每项更改先留在草稿中。'}
          </div>
        </div>
        <Button size="sm" onClick={save} disabled={busy || dirtyPresets.length === 0 || incompleteCount > 0}>
          {busy ? '保存中…' : incompleteCount ? '先补全' : dirtyPresets.length ? `保存更改（${dirtyPresets.length}）` : '已保存'}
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
  const [view, setView] = useState<'capabilities' | 'catalog'>('capabilities')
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
      <div className="gmc-subnav-row">
        <div className="gmc-subnav" role="tablist" aria-label="模型工作区">
          <button type="button" role="tab" aria-selected={view === 'capabilities'} className={view === 'capabilities' ? 'is-active' : ''} onClick={() => setView('capabilities')}>
            <span>能力路由</span><small>{boundCount} / {CAPABILITIES.length} 已绑定</small>
          </button>
          <button type="button" role="tab" aria-selected={view === 'catalog'} className={view === 'catalog' ? 'is-active' : ''} onClick={() => setView('catalog')}>
            <span>模型目录</span><small>{catalogTotalCount} 个模型</small>
          </button>
        </div>
        <span className="gmc-subnav-hint">{view === 'capabilities' ? '选择服务由谁提供' : '查找引擎当前可用的模型'}</span>
      </div>
      {msg && <div className="gmc-feedback" role="status">{msg}</div>}
      {view === 'capabilities' && <section className="gmc-capability-board">
        <header className="gmc-panel-head">
          <div>
            <h3>能力路由</h3>
            <p>每项能力独立选择引擎与模型，保存后立即生效。</p>
          </div>
          <div className="gmc-panel-side">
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
                    <div className="gmc-field">
                      <span className="gmc-dim">引擎</span>
                      <Select ariaLabel={`${cap.label}引擎`} value={draft.engine} onChange={(v) => setDraftPatch({ engine: v, model: '' })}
                        options={[{ value: '', label: '（未绑定）' }, ...engines.filter((engine) => engine.enabled).map((engine) => ({ value: engine.id, label: engine.label }))]} />
                    </div>
                    <div className="gmc-field">
                      <span className="gmc-dim">模型 · {cap.kind} 类{pool.length ? `（${filtered.length} / ${pool.length} 匹配）` : ' · 请先测试连接或刷新目录'}</span>
                      <ModelPicker ariaLabel={`${cap.label}模型`} value={draft.model} models={filtered.map((model: any) => ({ id: model.id, label: model.id }))}
                        providerId={draft.engine} onChange={(v) => setDraftPatch({ model: v })} />
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>}

      {view === 'catalog' && <section className="gmc-catalog-panel">
        <header className="gmc-panel-head gmc-catalog-head">
          <div>
            <h3>模型目录</h3>
            <p>按名称、用途或引擎收窄范围；正在提供的能力会直接标在模型上。</p>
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
      </section>}
    </div>
  )
}

// ── 页签三：引擎管理 ────────────────────────────────────────────

function EnginesTab({ engines, keyFlags, providers, onChanged, surface = 'engines', refreshSignal = 0, onRuntimeSummary }: {
  engines: Array<any>
  keyFlags: Record<string, boolean>
  providers: Array<{ id: string; name: string; models: Array<{ id: string; label?: string }>; error?: string }>
  onChanged: () => void
  surface?: 'engines' | 'runtime'
  refreshSignal?: number
  onRuntimeSummary?: (running: number) => void
}) {
  const isRuntime = surface === 'runtime'
  const [busyId, setBusyId] = useState('')
  // 删除自定义引擎走两步式行内确认（2026-12-31 审计：一键删除会连名称/地址/Key 一起丢）
  const [pendingDeleteId, setPendingDeleteId] = useState('')
  const [msg, setMsg] = useState('')
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({})
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({})
  const [keyOpen, setKeyOpen] = useState<Record<string, boolean>>({})
  const [customForm, setCustomForm] = useState({ name: '', baseUrl: '', apiKey: '' })
  const [localRows, setLocalRows] = useState<Array<any>>([])
  const [probeFailed, setProbeFailed] = useState(false)
  const [xaiAuth, setXaiAuth] = useState<any>(null)
  const [whirl, setWhirl] = useState<any>(null)
  const [comfy, setComfy] = useState<any>(null)
  const [breeze, setBreeze] = useState<any>(null)
  const [llama, setLlama] = useState<any>(null)
  const [llamaProfile, setLlamaProfile] = useState('qwen35')
  const [qwenox, setQwenox] = useState<any>(null)
  const [view, setView] = useState<'connections' | 'local' | 'custom'>(isRuntime ? 'local' : 'connections')
  const [engineQuery, setEngineQuery] = useState('')
  const [selectedEngineId, setSelectedEngineId] = useState('')

  // 状态拉取失败要落错误态（2026-12-26 审计）：静默吞掉的话卡片永远挂在
  // 「状态读取中…/探活中…」，界面无感。哨兵 { fetchFailed: true } 让卡片改显
  // 「状态读取失败（点刷新重试）」，成功回包自然覆盖。
  const probe = useCallback(async () => {
    try {
      const v = await rpc('probeLocal')
      setLocalRows(v.local || [])
      setProbeFailed(false)
    } catch {
      setProbeFailed(true)
    }
  }, [])

  const pullWhirl = useCallback(async () => {
    try {
      const v = await rpc('whirlStatus')
      setWhirl(v)
    } catch {
      setWhirl({ fetchFailed: true })
    }
  }, [])

  const pullComfy = useCallback(async () => {
    try {
      const v = await rpc('comfyStatus')
      setComfy(v)
    } catch {
      setComfy({ fetchFailed: true })
    }
  }, [])

  const pullBreeze = useCallback(async () => {
    try {
      const v = await rpc('breezeStatus')
      setBreeze(v)
    } catch {
      setBreeze({ fetchFailed: true })
    }
  }, [])

  const pullLlama = useCallback(async () => {
    try {
      const v = await rpc('llamaStatus')
      setLlama(v)
    } catch {
      setLlama({ fetchFailed: true })
    }
  }, [])

  const pullQwenox = useCallback(async () => {
    try {
      const v = await rpc('qwenoxStatus')
      setQwenox(v)
    } catch {
      setQwenox({ fetchFailed: true })
    }
  }, [])

  // 向量 / 精排按需引擎（2026-12-26：原借 Herdsman，改由模型中心自持托管）——两行状态
  const [onDemand, setOnDemand] = useState<any>(null)
  const pullOnDemand = useCallback(async () => {
    try {
      const v = await rpc('localEnginesStatus')
      setOnDemand(Array.isArray(v?.engines) ? v.engines : [])
    } catch {
      setOnDemand({ fetchFailed: true })
    }
  }, [])

  useEffect(() => {
    setView(isRuntime ? 'local' : 'connections')
  }, [isRuntime])

  useEffect(() => {
    if (!isRuntime) return
    void probe()
    void pullWhirl()
    void pullComfy()
    void pullBreeze()
    void pullLlama()
    void pullQwenox()
    void pullOnDemand()
  }, [isRuntime, refreshSignal, probe, pullWhirl, pullComfy, pullBreeze, pullLlama, pullQwenox, pullOnDemand])

  useEffect(() => {
    if (isRuntime) return
    rpc('xaiAuthStatus').then((v) => setXaiAuth(v)).catch(() => { /* 静默 */ })
  }, [isRuntime])

  useEffect(() => {
    if (!engines.length) {
      setSelectedEngineId('')
      return
    }
    setSelectedEngineId((current) => {
      if (current && engines.some((engine) => engine.id === current)) return current
      return engines.find((engine) => engine.enabled && engine.status?.connected)?.id || engines[0].id
    })
  }, [engines])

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
  const localRunning = [whirl, comfy, breeze, llama, qwenox].filter((row) => row?.running).length
  const onDemandRows: any[] = Array.isArray(onDemand) ? onDemand : []
  const onDemandRunning = onDemandRows.filter((row) => row?.ready).length
  useEffect(() => {
    if (isRuntime) onRuntimeSummary?.(localRunning + onDemandRunning)
  }, [isRuntime, localRunning, onDemandRunning, onRuntimeSummary])
  const selectedEngine = engines.find((engine) => engine.id === selectedEngineId) || engines[0]
  const engineQueryText = engineQuery.trim().toLowerCase()
  const visibleEngines = engines.filter((engine) => !engineQueryText
    || `${engine.label} ${engine.id} ${engine.type}`.toLowerCase().includes(engineQueryText))

  return (
    <div className={`gmc-stack gmc-engine-stack${isRuntime ? ' gmc-runtime-page' : ''}`}>
      {!isRuntime && <div className="gmc-subnav-row">
        <div className="gmc-subnav" role="tablist" aria-label="引擎工作区">
          <button type="button" role="tab" aria-selected={view === 'connections'} className={view === 'connections' ? 'is-active' : ''} onClick={() => setView('connections')}>
            <span>连接与凭据</span><small>{engines.filter((engine) => engine.status?.connected).length} / {engines.length} 在线</small>
          </button>
          <button type="button" role="tab" aria-selected={view === 'custom'} className={view === 'custom' ? 'is-active' : ''} onClick={() => setView('custom')}>
            <span>自定义</span><small>{customs.length} 个端点</small>
          </button>
        </div>
        <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={12} />} onClick={() => void onChanged()}>刷新连接</Button>
      </div>}
      {msg && <div className="gmc-feedback" role="status">{msg}</div>}

      {view === 'connections' && <>
      <div className="gmc-engine-console">
        <aside className="gmc-engine-rail" aria-label="引擎列表">
          <header className="gmc-engine-rail-head">
            <div>
              <span>连接目录</span>
              <strong>{engines.length} 个引擎</strong>
            </div>
            <label className="gmc-engine-search">
              <IconSearchOutlineRegular size={14} />
              <Input value={engineQuery} onChange={(event: any) => setEngineQuery(event.target.value)} placeholder="查找引擎" aria-label="查找引擎" />
            </label>
          </header>
          <div className="gmc-engine-list">
            {visibleEngines.map((engine) => {
              const online = !!engine.status?.connected
              const active = selectedEngine?.id === engine.id
              return (
                <button key={engine.id} type="button" className={`gmc-engine-list-item${active ? ' is-active' : ''}${online ? ' is-online' : ''}`}
                  aria-pressed={active} onClick={() => setSelectedEngineId(engine.id)}>
                  <span className="gmc-engine-list-icon"><IconSettingsOutlineRegular size={14} /></span>
                  <span className="gmc-engine-list-copy">
                    <strong>{engine.label}</strong>
                    <small>{engine.type} · {engine.isLocal ? '本地' : '云端'}</small>
                  </span>
                  <span className="gmc-engine-list-state">
                    <StateDot state={online ? 'done' : 'idle'} size={6} />
                    <span>{online ? `${engine.models?.length || 0} 模型` : engine.enabled ? '待连接' : '已停用'}</span>
                  </span>
                </button>
              )
            })}
            {!visibleEngines.length && <div className="gmc-engine-list-empty">没有匹配的引擎</div>}
          </div>
        </aside>
        <section className="gmc-engine-inspector" aria-label="所选引擎配置">
      {selectedEngine ? (() => {
        const e = selectedEngine
        const urlDraft = urlDrafts[e.id] ?? e.baseUrl
        const dirtyUrl = urlDraft !== e.baseUrl
        const busy = busyId !== ''
        return (
          <article className={`gmc-engine-card gmc-engine-inspector-card${e.enabled ? (e.status?.connected ? ' is-online' : ' is-idle') : ' is-disabled'}`}>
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
                <Switch checked={!!e.enabled} label={`${e.label} 启用`} disabled={busy} onChange={(v: boolean) => void act(e.id, 'saveEngine', { enabled: v }, undefined)} />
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
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'testEngine', {}, undefined)}>
                {busyId === e.id + 'testEngine' ? '测试中…' : '测试连接'}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(e.id, 'refreshEngine', {}, '已拉取目录')}>
                刷新目录
              </Button>
              {e.defaultModel && <span className="gmc-dim">默认模型 {e.defaultModel}</span>}
              {needsKey(e) && (
                <Button size="sm" variant="outline" onClick={() => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] }))}>
                  Key · {keyFlags[e.id] ? '已设置' : '未设置'}
                </Button>
              )}
            </div>
            <div className="gmc-engine-facts" aria-label="引擎摘要">
              <div>
                <span>连接类型</span>
                <strong>{e.isLocal ? '本地服务' : '云端接口'}</strong>
              </div>
              <div>
                <span>默认模型</span>
                <strong title={e.defaultModel || '未指定'}>{e.defaultModel || '未指定'}</strong>
              </div>
              <div>
                <span>凭据</span>
                <strong>{needsKey(e) ? (keyFlags[e.id] ? '已由宿主托管' : '尚未设置') : (e.isLocal ? '本地服务免 Key' : '由对话路由托管')}</strong>
              </div>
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
          </article>
        )
      })() : <div className="gmc-engine-inspector-empty">选择一个引擎查看连接与凭据。</div>}
        </section>
      </div>
      </>}

      {view === 'custom' && <section className="gmc-card gmc-wide-card gmc-custom-card">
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
                <Button size="sm" variant="outline" disabled={busyId !== ''}
                  onClick={() => {
                    if (pendingDeleteId !== c.id) { setPendingDeleteId(c.id); return }
                    setPendingDeleteId('')
                    void act(c.id, 'removeCustomEngine', {}, '已删除')
                  }}>{pendingDeleteId === c.id ? '确认删除' : '删除'}</Button>
              </div>
            ))}
          </div>
        )}
      </section>}

      {view === 'local' && <>
      <div className="gmc-runtime-overview">
        <div className="gmc-runtime-overview-copy">
          <span>LOCAL RUNTIME / 本机运行台</span>
          <h3>本地进程</h3>
          <p>按用途找服务，用前启动，用完即停。测试连接不会自动拉起进程；启动冲突会直接说明原因。</p>
        </div>
        <div className="gmc-runtime-overview-side">
          <div className="gmc-runtime-overview-stats">
            <div><strong>{localRunning + onDemandRunning}<small> / 7</small></strong><span>运行中</span></div>
            <div><strong>{7 - localRunning - onDemandRunning}</strong><span>待机</span></div>
            <div><strong>10<small> 分钟</small></strong><span>检索空闲自停</span></div>
          </div>
          <div className="gmc-runtime-overview-actions">
            <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={12} />} onClick={() => {
              void probe(); void pullWhirl(); void pullComfy(); void pullBreeze(); void pullLlama(); void pullQwenox(); void pullOnDemand()
            }}>刷新状态</Button>
            <Button size="sm" variant="outline" onClick={() => void probe()}>端口探活</Button>
          </div>
        </div>
      </div>
      <div className="gmc-runtime-grid">
        <div className="gmc-runtime-lane-head gmc-runtime-lane-dialogue">
          <span>对话引擎</span>
          <strong>选档、启动、开始对话</strong>
          <p>三个服务共用本机内存，同一时间按互斥规则运行。</p>
        </div>
        <div className="gmc-runtime-lane-head gmc-runtime-lane-side">
          <span>生成 · 语音 · 检索</span>
          <strong>创作与检索服务</strong>
          <p>重型生成手动启停，向量与精排由检索按需唤醒。</p>
        </div>
        <article className={`gmc-runtime-item gmc-runtime-qwenox${qwenox?.ready ? ' is-live' : qwenox?.running ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">Q</span>
            <div><span>对话路由 · 8731</span><strong>Qwenox</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || !!(qwenox && qwenox.ready)} onClick={() => {
              setBusyId('qwenox-start')
              rpc('qwenoxStart', {})
                .then((v) => setMsg(v.ok ? `Qwenox 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 ${(v.facts && v.facts.served && v.facts.served[0]) || v.profile}` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullQwenox(); void probe() })
            }}>
              {busyId === 'qwenox-start' ? '启动中（Heretic 36GB，至多 10 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !(qwenox && qwenox.running)}
              onClick={() => {
                setBusyId('qwenox-stop')
                rpc('qwenoxStop')
                  .then((v) => setMsg(v.ok ? 'Qwenox 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullQwenox(); void probe() })
            }}>
              {busyId === 'qwenox-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullQwenox()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {qwenox?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : qwenox ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={qwenox.ready ? 'done' : qwenox.running ? 'ongoing' : 'idle'} size={6} />
                <span>{(qwenox.activeProfile) || 'qwenox'} · 8731 · {qwenox.ready ? `已就绪（${(qwenox.facts && qwenox.facts.served || []).join(', ')}）` : qwenox.running ? '监听中，模型加载中' : '未运行'}</span>
                {qwenox.owned && <Tag>宿主托管</Tag>}
              </div>
              <details className="gmc-runtime-details">
                <summary>资源与说明</summary>
                <div className="gmc-runtime-detail-body">对话路由 qwenox（qwen4-heretic）常驻模型选择器、与引擎是否在跑无关——用 Qwenox 前先在这里启动，没起就选它，对话会报连接错误。跑的是 Heretic v3 UD-Q4_K_XL（36.2GB + 256K 上下文，KV q8 分页）：思考开关走请求体顶层 enable_thinking / reasoning_effort（选推理档即生效）。与 Llama（全部档位）/ WHIRL 内存互斥（两侧启动按钮都会拦；35B 级两份同驻会顶满物理内存）；引擎本体 8730 + API 8731 双口，停止会整树清。实测同权重比 Llama 预填快约 2.2 倍、生成快约 25%。</div>
              </details>
              {qwenox.paths && (!qwenox.paths.pkgExists || !qwenox.paths.bashExists || (qwenox.paths.profiles || []).some((p: any) => !p.modelExists)) && <div className="gmc-runtime-warning">
                {!qwenox.paths.pkgExists ? `运行包缺失（${qwenox.paths.pkg}）` : ''}
                {!qwenox.paths.bashExists ? ' bash.exe 缺失（设 GAEA_QWENOX_BASH）' : ''}
                {(qwenox.paths.profiles || []).filter((p: any) => !p.modelExists).map((p: any) => ` 档位 GGUF 缺失（${p.model}）`).join('')}
              </div>}
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        </article>
        <article className={`gmc-runtime-item gmc-runtime-llama${llama?.ready ? ' is-live' : llama?.running ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">L</span>
            <div><span>对话路由 · 8124</span><strong>Llama</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <MenuSelect
              ariaLabel="Llama 模型档位"
              value={llamaProfile}
              onChange={setLlamaProfile}
              options={((llama && llama.profiles) || [
                { id: 'qwen35', label: 'qwen3.6-35b-a3b-mtp（自管 llama）' },
                { id: 'qwen4', label: 'qwen4-35b-a3b 无限制 + MTP（自管 llama）' },
              ]).map((p) => ({ value: p.id, label: p.label }))}
            />
            <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || !!(llama && llama.ready)} onClick={() => {
              setBusyId('llama-start')
              rpc('llamaStart', { profile: llamaProfile })
                .then((v) => setMsg(v.ok ? `Llama 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 ${(v.facts && v.facts.served && v.facts.served[0]) || v.profile}` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullLlama(); void probe() })
            }}>
              {busyId === 'llama-start' ? '启动中（加载 35B，至多 15 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !(llama && llama.running)}
              onClick={() => {
                setBusyId('llama-stop')
                rpc('llamaStop')
                  .then((v) => setMsg(v.ok ? 'Llama 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullLlama(); void probe() })
            }}>
              {busyId === 'llama-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullLlama()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {llama?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : llama ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={llama.ready ? 'done' : llama.running ? 'ongoing' : 'idle'} size={6} />
                <span>{(llama.activeProfile || llamaProfile) || 'llama'} · 8124 · {llama.ready ? `已就绪（${(llama.facts && llama.facts.served || []).join(', ')}）` : llama.running ? '监听中，模型加载中' : '未运行'}</span>
                {llama.owned && <Tag>宿主托管</Tag>}
              </div>
              <details className="gmc-runtime-details">
                <summary>资源与说明</summary>
                <div className="gmc-runtime-detail-body">对话路由 llama（qwen35 / qwen4）常驻模型选择器、与引擎是否在跑无关——用 Llama 前先在这里启动，没起就选它，对话会报连接错误。换档位要先停止再启动（同端口一次一个档位）。qwen35 缺省不思考（绑定/选模型给推理档才思考），qwen4 无限制版思考原生。qwen4 是 42.8 GB + 256K 上下文的大档（原生 1M 在本机装不下，256K 是 f16 KV 不降质最大安全档）：qwen4 档与 WHIRL、全部档位与 Qwenox 内存互斥（两侧启动按钮都会拦；qwen4 与 WHIRL 同驻会顶满物理内存），qwen35 档约 19 GB、可与 WHIRL 同跑。</div>
              </details>
              {llama.paths && (!llama.paths.binExists || (llama.paths.profiles || []).some((p: any) => !p.modelExists)) && <div className="gmc-runtime-warning">
                {!llama.paths.binExists ? `llama-server.exe 缺失（${llama.paths.bin}）` : ''}
                {(llama.paths.profiles || []).filter((p: any) => !p.modelExists).map((p: any) => ` 档位 GGUF 缺失（${p.model}）`).join('')}
              </div>}
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        </article>
        <article className={`gmc-runtime-item gmc-runtime-whirl${whirl?.ready ? ' is-live' : whirl?.running ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">W</span>
            <div><span>本地对话 · 8126</span><strong>WHIRL</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || !!(whirl && whirl.ready)} onClick={() => {
              setBusyId('whirl-start')
              rpc('whirlStart', { profile: 'qwen35_whirl' })
                .then((v) => setMsg(v.ok ? `WHIRL 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）· 服务 qwen35_whirl` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullWhirl(); void probe() })
            }}>
              {busyId === 'whirl-start' ? '启动中（加载 35B，至多 5 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !(whirl && whirl.running)}
              onClick={() => {
                setBusyId('whirl-stop')
                rpc('whirlStop')
                  .then((v) => setMsg(v.ok ? 'WHIRL 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullWhirl(); void probe() })
            }}>
              {busyId === 'whirl-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullWhirl()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {whirl?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : whirl ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={whirl.ready ? 'done' : whirl.running ? 'ongoing' : 'idle'} size={6} />
                <span>qwen35_whirl · 8126 · {whirl.ready ? `已就绪（${(whirl.served || []).join(', ')}）` : whirl.running ? '监听中，模型加载中' : '未运行'}</span>
                {whirl.owned && <Tag>宿主托管</Tag>}
              </div>
              <details className="gmc-runtime-details">
                <summary>资源与说明</summary>
                <div className="gmc-runtime-detail-body">启动后常驻约 40 GB 内存跑 35B（UMA 显存即内存；实测解码 75–100 tok/s、预填充 1100–1500 tok/s）。对话路由 whirl / qwen35_whirl 常驻模型选择器、与引擎是否在跑无关——用 WHIRL 前先在这里启动，没起就选它，对话会报连接错误。内存互斥：与 Qwenox、与 Llama 的 qwen4 档互拦（两份 35B 级同驻会顶满物理内存，两侧启动按钮都会拦）；Llama 的 qwen35 档约 19 GB，可与 WHIRL 同跑。</div>
              </details>
              {whirl.paths && (!whirl.paths.binExists || !whirl.paths.modelExists) && <div className="gmc-runtime-warning">
                {!whirl.paths.binExists ? `whirl-server.exe 缺失（${whirl.paths.bin}）` : ''}
                {!whirl.paths.modelExists ? ` 档位 GGUF 缺失（${whirl.paths.model}）` : ''}
              </div>}
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        </article>
        <article className={`gmc-runtime-item gmc-runtime-comfy${comfy?.ready ? ' is-live' : comfy?.running ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">C</span>
            <div><span>生图工作流 · 8188</span><strong>ComfyUI</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || !!(comfy && comfy.ready)} onClick={() => {
              setBusyId('comfy-start')
              rpc('comfyStart')
                .then((v) => setMsg(v.ok ? `ComfyUI 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullComfy(); void probe() })
            }}>
              {busyId === 'comfy-start' ? '启动中（ROCm 初始化，至多 3 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !(comfy && comfy.running)}
              onClick={() => {
                setBusyId('comfy-stop')
                rpc('comfyStop')
                  .then((v) => setMsg(v.ok ? 'ComfyUI 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullComfy(); void probe() })
            }}>
              {busyId === 'comfy-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullComfy()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {comfy?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : comfy ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={comfy.ready ? 'done' : comfy.running ? 'ongoing' : 'idle'} size={6} />
                <span>comfyui · 8188 · {comfy.ready ? '已就绪' : comfy.running ? '监听中，初始化中' : '未运行'}</span>
                {comfy.owned && <Tag>宿主托管</Tag>}
              </div>
              <details className="gmc-runtime-details">
                <summary>资源与说明</summary>
                <div className="gmc-runtime-detail-body">绘梦 ComfyUI 链的引擎位：z-image-turbo / krea2 两族工作流（绑到生图能力即进绘梦）。启动加载 ROCm PyTorch（8060S iGPU）。</div>
              </details>
              {comfy.paths && (!comfy.paths.dirExists || !comfy.paths.pythonStandalone) && <div className="gmc-runtime-warning">
                {!comfy.paths.dirExists ? `main.py 缺失（${comfy.paths.dir}）` : ''}
                {!comfy.paths.pythonStandalone ? ' 未找到 standalone-env（ROCm），将用系统 Python（CPU-only）' : ''}
              </div>}
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        </article>
        <article className={`gmc-runtime-item gmc-runtime-breeze${breeze?.ready ? ' is-live' : breeze?.running ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">B</span>
            <div><span>语音合成 · 8012</span><strong>Breeze TTS</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || !!(breeze && breeze.ready)} onClick={() => {
              setBusyId('breeze-start')
              rpc('breezeStart')
                .then((v) => setMsg(v.ok ? `Breeze 已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）` : `启动失败：${v.error || v.reason}`))
                .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                .finally(() => { setBusyId(''); void pullBreeze(); void probe() })
            }}>
              {busyId === 'breeze-start' ? '启动中（加载模型，至多 2 分钟）…' : '启动'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !(breeze && breeze.running)}
              onClick={() => {
                setBusyId('breeze-stop')
                rpc('breezeStop')
                  .then((v) => setMsg(v.ok ? 'Breeze 已停止' : `停止失败：${v.error || ''}`))
                  .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                  .finally(() => { setBusyId(''); void pullBreeze(); void probe() })
            }}>
              {busyId === 'breeze-stop' ? '停止中…' : '停止'}
            </Button>
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullBreeze()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {breeze?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : breeze ? (
            <>
              <div className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={breeze.ready ? 'done' : breeze.running ? 'ongoing' : 'idle'} size={6} />
                <span>breeze-server · 8012 · {breeze.ready ? `已就绪（${breeze.facts?.voices ?? '?'} 条声线）` : breeze.running ? '监听中，模型加载中' : '未运行'}</span>
                {breeze.owned && <Tag>宿主托管</Tag>}
              </div>
              <details className="gmc-runtime-details">
                <summary>资源与说明</summary>
                <div className="gmc-runtime-detail-body">朗读与绘梦配音的本机语音引擎。默认不跑：用朗读前在这里启动，不用就停——停着时聊天回复下方的喇叭按钮不出现，启动后约 15 秒内回来。</div>
              </details>
              {breeze.paths && (!breeze.paths.binExists || !breeze.paths.modelExists) && <div className="gmc-runtime-warning">
                {!breeze.paths.binExists ? `breeze-server.exe 缺失（${breeze.paths.binDir} 下没找到 breeze-tts-2-*）` : ''}
                {!breeze.paths.modelExists ? ` 模型 GGUF 缺失（${breeze.paths.model}）` : ''}
              </div>}
            </>
          ) : (
            <div className="gmc-dim">状态读取中…</div>
          )}
        </div>
        </article>
        <article className={`gmc-runtime-item gmc-runtime-ondemand${onDemandRows.some((row) => row?.ready) ? ' is-live' : onDemandRows.some((row) => row?.starting || row?.running) ? ' is-starting' : ''}`}>
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">检</span>
            <div><span>记忆检索 · 8741 / 8742</span><strong>向量与精排（按需）</strong></div>
          </div>
          <div className="gmc-row gmc-runtime-controls">
            <Button size="sm" variant="outline" className="gmc-runtime-refresh" onClick={() => void pullOnDemand()}>刷新</Button>
          </div>
        </div>
        <div className="gmc-stack" style={{ marginTop: h(6), gap: h(4) }}>
          {onDemand?.fetchFailed ? (
            <div className="gmc-dim">状态读取失败（点刷新重试）</div>
          ) : !onDemand ? (
            <div className="gmc-dim">状态读取中…</div>
          ) : onDemandRows.map((row) => {
            const kindLabel = row.kind === 'embed' ? '向量' : '精排'
            const idleMin = Math.max(0, Math.ceil((row.idleMs - row.idleForMs) / 60000))
            const state = row.ready ? 'done' : row.starting || (row.running && !row.ready) ? 'ongoing' : 'idle'
            const text = row.ready
              ? `已就绪 · ${idleMin} 分钟后自动停`
              : row.starting || (row.running && !row.ready) ? '加载中…'
                : row.breaker?.open ? `起不来（${row.lastError || row.breaker.reason}），${Math.ceil(row.breaker.retryInMs / 60000)} 分钟后自动重试`
                  : '未运行（检索时自动拉起，约 3–5 秒）'
            return (
              <div className="gmc-row" key={row.kind} style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={state} size={6} />
                <span style={{ flex: 1, minWidth: 0 }}>{kindLabel} · {row.model} · {row.port} · {text}</span>
                <Button size="sm" variant="primary" className="gmc-runtime-start" disabled={busyId !== '' || row.ready || row.starting} onClick={() => {
                  setBusyId(`ondemand-start-${row.kind}`)
                  rpc('localEngineStart', { kind: row.kind })
                    .then((v) => setMsg(v.ok ? `${kindLabel}引擎已就绪（${v.waitedMs ? `${Math.round(v.waitedMs / 1000)}s` : '已在跑'}）` : `启动失败：${v.error || v.reason}`))
                    .catch((e) => setMsg(`启动失败：${e?.message || e}`))
                    .finally(() => { setBusyId(''); void pullOnDemand(); void probe() })
                }}>
                  {busyId === `ondemand-start-${row.kind}` ? '启动中…' : '启动'}
                </Button>
                <Button size="sm" variant="outline" className="gmc-runtime-stop" disabled={busyId !== '' || !row.running} onClick={() => {
                  setBusyId(`ondemand-stop-${row.kind}`)
                  rpc('localEngineStop', { kind: row.kind })
                    .then((v) => setMsg(v.ok ? `${kindLabel}引擎已停止` : `停止失败：${v.error || ''}`))
                    .catch((e) => setMsg(`停止失败：${e?.message || e}`))
                    .finally(() => { setBusyId(''); void pullOnDemand(); void probe() })
                }}>
                  {busyId === `ondemand-stop-${row.kind}` ? '停止中…' : '停止'}
                </Button>
              </div>
            )
          })}
          <details className="gmc-runtime-details">
            <summary>资源与说明</summary>
            <div className="gmc-runtime-detail-body">记忆检索与方案语义检索的本机引擎（原借 Herdsman，现由 Gaea 自持）。默认不常驻：记忆检索前自动拉起，空闲 10 分钟自动停止；两件合计约 1.3 GB。起不来时 5 分钟内不再重复拉起，检索自动退回字面匹配。</div>
          </details>
          {onDemandRows.filter((row) => row.paths && (!row.paths.binExists || !row.paths.modelExists)).map((row) => (
            <div className="gmc-runtime-warning" key={`${row.kind}-missing`}>
              {!row.paths.binExists ? `llama-server.exe 缺失（${row.paths.bin}）` : ` 模型 GGUF 缺失（${row.paths.model}）`}
            </div>
          ))}
        </div>
        </article>
        <article className="gmc-runtime-item gmc-runtime-probe">
        <div className="gmc-row">
          <div className="gmc-runtime-title">
            <span className="gmc-runtime-glyph" aria-hidden="true">P</span>
            <div><span>诊断</span><strong>端口连通性</strong></div>
          </div>
          <Button size="sm" variant="outline" onClick={() => void probe()}>重新探测</Button>
        </div>
        <details className="gmc-runtime-probe-disclosure">
          <summary>
            <span>{localRows.length ? `${localRows.filter((row) => row.up).length} / ${localRows.length} 个端口可达` : '查看各服务端口状态'}</span>
            <em>展开清单</em>
          </summary>
          <div className="gmc-stack gmc-runtime-probe-list">
            {localRows.map((r) => (
              <div key={r.id} className="gmc-row" style={{ gap: h(8), alignItems: 'center' }}>
                <StateDot state={r.up ? 'done' : 'idle'} size={6} />
                <span>{r.label}</span>
                <span className="gmc-dim">{r.baseUrl}</span>
                <span className="gmc-dim">{r.up ? `up · ${r.latencyMs}ms` : 'down'}</span>
              </div>
            ))}
            {probeFailed ? <div className="gmc-dim">状态读取失败（点刷新重试）</div> : !localRows.length && <div className="gmc-dim">探活中…</div>}
          </div>
        </details>
        </article>
            </div>
      <div className="gmc-runtime-footnote">strata 进程托管待后续同构迁入；无空闲自动停（对话流量在 DSH 侧，宿主看不到用量），停止请用上方按钮。</div>
      </>}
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
  const [runtimeRefresh, setRuntimeRefresh] = useState(0)
  const [runtimeRunning, setRuntimeRunning] = useState<number | null>(null)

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
  // 切页签即重拉（登录 xAI / 外部改动后，数据面可能已变；不做轮询）。
  // 首次执行跳过：mount effect 已按初始页签拉过，再拉就是同页双发（2026-12-26 审计）。
  const tabEffectArmed = useRef(false)
  useEffect(() => {
    if (!tabEffectArmed.current) {
      tabEffectArmed.current = true
      return
    }
    if (tab === 'bindings') void pullBindings()
    else void pullEngines()
  }, [tab, pullBindings, pullEngines])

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
  const activeLoading = tab === 'bindings' ? bindingsLoading : enginesLoading
  const activeReady = tab === 'bindings' ? !!bindingsSnap : engines.length > 0
  const refreshCurrent = () => {
    if (tab === 'bindings') {
      void pullBindings()
      return
    }
    void pullEngines()
    if (tab === 'runtime') setRuntimeRefresh((current) => current + 1)
  }
  const recordRuntimeSummary = useCallback((running: number) => {
    setRuntimeRunning((current) => current === running ? current : running)
  }, [])

  return (
    <div className="gmc-root">
      <style>{CSS_TEXT}</style>
      <div className="gmc-shell">
        <header className="gmc-topbar">
          <div className="gmc-identity">
            <span className="gmc-brand-mark"><PanelIcon /></span>
            <div>
              <span className="gmc-kicker">本地与云端模型</span>
              <h1>模型中心</h1>
              <p>把会话、能力和本地进程分别管清楚。</p>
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

        <div className="gmc-workbench">
          <div className="gmc-commandbar">
            <nav className="gmc-nav-list" aria-label="模型中心工作区">
              {Object.entries(TAB_META).map(([id, meta]) => {
                const detail = id === 'bindings'
                  ? `${bindingsSnap?.boards?.length || routeBoards.length} 个预设`
                  : id === 'runtime'
                    ? runtimeRunning == null ? '按需启停' : `${runtimeRunning} / 7 运行中`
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
          </div>

          <main className="gmc-workspace">

            {error && (
              <div className="gmc-error" role="alert">
                <IconWarningTriangleOutlineRegular size={15} />
                <div><strong>模型数据读取失败</strong><span>{error}</span></div>
                <Button size="sm" variant="outline" onClick={refreshCurrent}>重试</Button>
              </div>
            )}

            <div className="gmc-workspace-scroll">
              {activeLoading && !activeReady ? (
                <LoadingPanel rows={tab === 'engines' || tab === 'runtime' ? 6 : 5} />
              ) : (
                <>
                  {tab === 'bindings' && <BindingsTab bindingsSnap={bindingsSnap} providers={providers} onChanged={() => void pullBindings()} />}
                  {tab === 'runtime' && <EnginesTab engines={engines} keyFlags={keyFlags} providers={providers} onChanged={() => void pullEngines()} surface="runtime" refreshSignal={runtimeRefresh} onRuntimeSummary={recordRuntimeSummary} />}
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




function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ModelCenterPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 51, label: '模型中心' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
