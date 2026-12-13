// gaea-dream browser half (M5 收尾) — 绘梦真面板：两页签。
//   生成：生图绑定行（模型中心消费端，读口）+ 提示词/负向词/画幅/数量
//         + 生成（OpenAI 兼容链，宿主代发）+ 结果舞台（放大/下载/复用/删除）。
//   图库：本机图库网格（storages/gaea-dream），大图灯箱 + 元数据 + 下载/复用/删除。
// 通道：同源 POST /api/gaea-dream（宿主 fetch.register）；图片走同源 GET
// ?asset=<id> 字节流。<img src> 直接消费，删除后 no-store 立即失效。
// 首增量边界（与 V4 的偏离见 lib/index.js 头注）：文生图单模式；图生图/
// 视频/抠图/扩图/识图/导演 待能力消费方接线增量。
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Button,
  Input,
  SegmentedTabs,
  StateDot,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'

const PANEL_ID = 'gaea-dream'
const ROUTE = '/api/gaea-dream'

// V4 生图模板库（内置 7 类 79 + herdsman 12 类 152 + 自定义；提示词数据
// 逐字迁自 frontend/src/data/imageTemplates.ts 与 templates/ 分片）。
import { CATEGORIES, TEMPLATES, loadCustomTemplates, saveCustomTemplates, generateTemplateId } from './data/imageTemplates'
import type { Template } from './data/imageTemplates'

// 模板推荐画幅（比例）→ 面板画幅档（64 倍数，ComfyUI 约束）
const RATIO_SIZE: Record<string, string> = {
  '1:1': '1024x1024',
  '4:3': '1536x1152',
  '3:4': '1152x1536',
  '16:9': '1792x1024',
  '9:16': '1024x1792',
  '21:9': '1792x768',
  '2:3': '1024x1536',
}

const SIZE_OPTIONS = [
  { value: '', label: '跟随引擎默认' },
  { value: '1024x1024', label: '方形 1024×1024' },
  { value: '1152x1536', label: '竖版 3:4 · 1152×1536' },
  { value: '1536x1152', label: '横版 4:3 · 1536×1152' },
  { value: '768x1152', label: '竖版 768×1152' },
  { value: '1152x768', label: '横版 1152×768' },
  { value: '1024x1536', label: '竖版 2:3 · 1024×1536' },
  { value: '1024x1792', label: '长竖 1024×1792' },
  { value: '1792x1024', label: '长横 1792×1024' },
  { value: '1792x768', label: '超宽 21:9 · 1792×768' },
]

const COUNT_OPTIONS = [
  { value: '1', label: '1 张' },
  { value: '2', label: '2 张' },
  { value: '3', label: '3 张' },
  { value: '4', label: '4 张' },
]

// SOURCE_META 绑定来源说明（binding.source → 面板提示行）。
const SOURCE_META: Record<string, string> = {
  capability: '生图能力绑定（模型中心 → 模型一览）',
  'fallback-engine': '未绑定生图能力，自动选用首个可用生图引擎',
  default: '未绑定，走默认 herdsman/zimage-turbo（可在模型中心绑定生图能力）',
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

const assetUrl = (id: string) => `${ROUTE}?asset=${encodeURIComponent(id)}`

function extOf(mime: string) {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/gif') return 'gif'
  return 'png'
}

function downloadAsset(item: any) {
  const a = document.createElement('a')
  a.href = assetUrl(item.id)
  a.download = `gaea-dream-${item.id}.${extOf(item.mime || '')}`
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// ── 通用小组件 ──────────────────────────────────────────────────

function Select({ value, onChange, options, style }: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string }>
  style?: Record<string, string>
}) {
  return (
    <select
      className="gdr-select"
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

// ModelPicker 生图模型选择：目录内走下拉；不在目录或目录为空给手输。
function ModelPicker({ value, onChange, models }: {
  value: string
  onChange: (v: string) => void
  models: Array<{ id: string; label?: string }>
}) {
  const [manual, setManual] = useState(false)
  useEffect(() => {
    setManual(false)
  }, [models])
  const known = models.some((m) => m.id === value)
  if (manual || (value !== '' && !known && models.length === 0)) {
    return (
      <div className="gdr-row" style={{ gap: h(6) }}>
        <Input value={value} onChange={(e: any) => onChange(e.target.value)} placeholder="模型 id（手输）" className="gdr-input" />
        {models.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => { setManual(false); onChange(models[0].id) }}>选单</Button>
        )}
      </div>
    )
  }
  const options = [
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

// Lightbox 灯箱：条目大图 + 元数据 + 动作（下载/复用/删除）。Esc 关闭。
function Lightbox({ items, index, onClose, onIndex, onReuse, onDelete }: {
  items: Array<any>
  index: number
  onClose: () => void
  onIndex: (i: number) => void
  onReuse: (item: any) => void
  onDelete: (item: any) => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1)
      if (e.key === 'ArrowRight' && index < items.length - 1) onIndex(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, items.length, onClose, onIndex])
  const item = items[index]
  if (!item) return null
  return (
    <div className="gdr-lightbox" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="gdr-lightbox-inner">
        <div className="gdr-lightbox-img">
          <img src={assetUrl(item.id)} alt={item.prompt || '生成图'} />
        </div>
        <div className="gdr-lightbox-side">
          <div className="gdr-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 600 }}>{index + 1} / {items.length}</span>
            <Button size="sm" variant="outline" onClick={onClose}>关闭</Button>
          </div>
          <div className="gdr-meta">
            <div className="gdr-dim">提示词</div>
            <div className="gdr-meta-text">{item.prompt || '—'}</div>
            {item.negative ? (<><div className="gdr-dim">负向词</div><div className="gdr-meta-text">{item.negative}</div></>) : null}
            <div className="gdr-dim">参数</div>
            <div className="gdr-meta-text">
              {item.model || '—'}{item.size ? ` · ${item.size}` : ''} · {item.engine || '—'}
              {item.ms ? ` · ${(Number(item.ms) / 1000).toFixed(1)}s` : ''}
            </div>
            <div className="gdr-dim">{(item.createdAt || '').replace('T', ' ').slice(0, 19)}</div>
          </div>
          <div className="gdr-row" style={{ gap: h(6), flexWrap: 'wrap' }}>
            <Button size="sm" onClick={() => downloadAsset(item)}>下载</Button>
            <Button size="sm" variant="outline" onClick={() => { onReuse(item); onClose() }}>复用参数</Button>
            <Button size="sm" variant="outline" onClick={() => { onDelete(item) }}>删除</Button>
          </div>
          <div className="gdr-row" style={{ gap: h(6), marginTop: 'auto' }}>
            <Button size="sm" variant="outline" disabled={index <= 0} onClick={() => onIndex(index - 1)}>‹ 上一张</Button>
            <Button size="sm" variant="outline" disabled={index >= items.length - 1} onClick={() => onIndex(index + 1)}>下一张 ›</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ResultCard 结果/图库缩略卡：缩略图 + 悬浮动作。
function AssetCard({ item, onOpen, onDelete, onReuse }: {
  item: any
  onOpen: () => void
  onDelete: () => void
  onReuse: () => void
}) {
  return (
    <div className="gdr-card">
      <img className="gdr-card-img" src={assetUrl(item.id)} alt={item.prompt || '生成图'} loading="lazy" onClick={onOpen} />
      <div className="gdr-card-bar">
        <span className="gdr-card-title" title={item.prompt}>{item.prompt || '（无提示词）'}</span>
        <span className="gdr-row" style={{ gap: h(4) }}>
          <button type="button" className="gdr-mini" title="复用参数" onClick={onReuse}>复用</button>
          <button type="button" className="gdr-mini" title="下载" onClick={() => downloadAsset(item)}>下载</button>
          <button type="button" className="gdr-mini gdr-mini-danger" title="删除" onClick={onDelete}>删除</button>
        </span>
      </div>
    </div>
  )
}

// ── 页签一：生成工作台 ──────────────────────────────────────────

interface StudioForm {
  prompt: string
  negative: string
  size: string
  count: string
  model: string
  // ComfyUI 链专属（引擎=comfyui 时消费；OpenAI 兼容链忽略）
  mode: 'txt2img' | 'img2img'
  steps: string
  seed: string
  loras: string[]
  initImage: string // data URL（不入 localStorage，体积大）
  denoise: string // 0..100 → /100
}

const MC_ROUTE = '/api/gaea-modelcenter'

const STEPS_OPTIONS = [
  { value: '4', label: '4 步（更快）' },
  { value: '8', label: '8 步（turbo 默认）' },
  { value: '12', label: '12 步' },
  { value: '16', label: '16 步' },
  { value: '20', label: '20 步（z-image 上限）' },
]

const DENOISE_OPTIONS = [
  { value: '30', label: '0.30（轻微调整）' },
  { value: '45', label: '0.45（保守改图）' },
  { value: '55', label: '0.55（均衡）' },
  { value: '70', label: '0.70（大幅改图）' },
  { value: '85', label: '0.85（近似重绘）' },
]

function StudioTab({ binding, engines, onSwitchEngine, form, setForm, results, generating, elapsed, progress, loras, genError, onGenerate, onOpen, onDelete, onReuse, onPickInitImage, onClearInitImage, onReloadLoras, onOpenTemplates }: {
  binding: any
  engines: Array<{ id: string; label: string; models: Array<{ id: string; label?: string }> }>
  onSwitchEngine: (id: string) => void
  form: StudioForm
  setForm: (patch: Partial<StudioForm>) => void
  results: Array<any>
  generating: boolean
  elapsed: number
  progress: { percent: number; node: string; status: string }
  loras: string[]
  genError: string
  onGenerate: () => void
  onOpen: (i: number) => void
  onDelete: (item: any) => void
  onReuse: (item: any) => void
  onPickInitImage: (file: File) => void
  onClearInitImage: () => void
  onReloadLoras: () => void
  onOpenTemplates: () => void
}) {
  const isComfy = binding?.engine === 'comfyui'
  const isImg2Img = isComfy && form.mode === 'img2img'
  return (
    <div className="gdr-studio">
      <aside className="gdr-controls" aria-label="生成控制台">
        <div style={cardStyle()}>
          <div className="gdr-row" style={{ justifyContent: 'space-between', marginBottom: h(6) }}>
            <span style={{ fontWeight: 600 }}>生图引擎</span>
            {binding && binding.source === 'capability' ? <Tag tone="info">已绑定</Tag> : <Tag>兜底</Tag>}
          </div>
          {binding && (
            <>
              <label className="gdr-field">
                <span className="gdr-dim">引擎（此处切换即写回模型中心绑定）</span>
                <Select
                  value={binding.engine}
                  onChange={onSwitchEngine}
                  options={[
                    ...engines.map((e) => ({ value: e.id, label: e.label })),
                    ...(engines.some((e) => e.id === binding.engine) ? [] : [{ value: binding.engine, label: `${binding.engine}（当前）` }]),
                  ]}
                />
              </label>
              <label className="gdr-field">
                <span className="gdr-dim">模型（目录 {binding.models.length} 个生图档）</span>
                <ModelPicker value={form.model || binding.model} onChange={(v) => setForm({ model: v })} models={binding.models} />
              </label>
              <div className="gdr-dim" style={{ marginTop: h(6) }}>
                <StateDot state={binding.source === 'capability' ? 'done' : 'warning'} size={6} /> {SOURCE_META[binding.source] || binding.source}
              </div>
              <div className="gdr-dim">{binding.baseUrl}</div>
              <div className="gdr-dim">ComfyUI 未运行时先到模型中心「本地引擎进程托管」启动。</div>
            </>
          )}
        </div>
        <div style={cardStyle()}>
          <label className="gdr-field">
            <span className="gdr-row" style={{ justifyContent: 'space-between' }}>
              <span className="gdr-dim">提示词</span>
              <button type="button" className="gdr-mini" onClick={onOpenTemplates}>模板库</button>
            </span>
            <textarea
              className="gdr-textarea"
              value={form.prompt}
              onChange={(e) => setForm({ prompt: e.target.value })}
              placeholder="描述画面：主体、构图、风格、光线……或点「模板库」选起点"
              rows={7}
            />
          </label>
          {isComfy ? (
            <div className="gdr-dim" style={{ marginTop: h(6) }}>z-image / krea2 工作流负向词不进采样（ConditioningZeroOut，V4 同行为），负向词输入已省略。</div>
          ) : (
            <label className="gdr-field">
              <span className="gdr-dim">负向词（可选，本地引擎支持）</span>
              <Input value={form.negative} onChange={(e: any) => setForm({ negative: e.target.value })} placeholder="不希望出现的元素" className="gdr-input" />
            </label>
          )}
          {isComfy && (
            <>
              <div className="gdr-row" style={{ gap: h(6), marginTop: h(10) }}>
                <span className="gdr-dim" style={{ flex: 'none' }}>模式</span>
                <div className="gdr-row" style={{ gap: h(6) }}>
                  <button type="button" className={`gdr-mode${form.mode === 'txt2img' ? ' is-active' : ''}`} onClick={() => setForm({ mode: 'txt2img' })}>文生图</button>
                  <button type="button" className={`gdr-mode${form.mode === 'img2img' ? ' is-active' : ''}`} onClick={() => setForm({ mode: 'img2img' })}>图生图</button>
                </div>
              </div>
              {isImg2Img && (
                <div className="gdr-field">
                  <span className="gdr-dim">参考图（画幅随图）</span>
                  {form.initImage ? (
                    <div className="gdr-row" style={{ gap: h(8), alignItems: 'center' }}>
                      <img src={form.initImage} alt="参考图" className="gdr-init-thumb" />
                      <Button size="sm" variant="outline" onClick={onClearInitImage}>移除</Button>
                    </div>
                  ) : (
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="gdr-file" aria-label="选择参考图"
                      onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) onPickInitImage(f); e.target.value = '' }} />
                  )}
                </div>
              )}
              <div className="gdr-grid2">
                <label className="gdr-field">
                  <span className="gdr-dim">采样步数</span>
                  <Select value={form.steps} onChange={(v) => setForm({ steps: v })} options={STEPS_OPTIONS} />
                </label>
                <label className="gdr-field">
                  <span className="gdr-dim">种子（空 = 随机）</span>
                  <Input value={form.seed} onChange={(e: any) => setForm({ seed: e.target.value.replace(/[^0-9]/g, '') })} placeholder="随机" className="gdr-input" />
                </label>
              </div>
              {isImg2Img && (
                <label className="gdr-field">
                  <span className="gdr-dim">重绘幅度（denoise）</span>
                  <Select value={form.denoise} onChange={(v) => setForm({ denoise: v })} options={DENOISE_OPTIONS} />
                </label>
              )}
              <div className="gdr-field">
                <span className="gdr-row" style={{ justifyContent: 'space-between' }}>
                  <span className="gdr-dim">LoRA{loras.length ? `（${loras.length} 个可选）` : '（未运行 ComfyUI 或无可用）'}</span>
                  <button type="button" className="gdr-mini" onClick={onReloadLoras}>刷新</button>
                </span>
                <div className="gdr-chips">
                  {loras.map((name) => {
                    const on = form.loras.includes(name)
                    return (
                      <button key={name} type="button" title={name} className={`gdr-lora${on ? ' is-on' : ''}`}
                        onClick={() => setForm({ loras: on ? form.loras.filter((x) => x !== name) : [...form.loras, name] })}>
                        {on ? '✓ ' : ''}{name.split(/[\\/]/).pop()}
                      </button>
                    )
                  })}
                  {loras.length === 0 && <span className="gdr-dim">—</span>}
                </div>
              </div>
            </>
          )}
          <div className="gdr-grid2">
            {!isImg2Img && (
              <label className="gdr-field">
                <span className="gdr-dim">画幅</span>
                <Select value={form.size} onChange={(v) => setForm({ size: v })} options={SIZE_OPTIONS} />
              </label>
            )}
            <label className="gdr-field">
              <span className="gdr-dim">数量</span>
              <Select value={form.count} onChange={(v) => setForm({ count: v })} options={COUNT_OPTIONS} />
            </label>
          </div>
          <div className="gdr-row" style={{ marginTop: h(10), alignItems: 'center' }}>
            <Button disabled={generating || !form.prompt.trim() || (isImg2Img && !form.initImage)} onClick={onGenerate}>
              {generating ? `生成中 ${elapsed}s…` : '生成'}
            </Button>
            {generating && <span className="gdr-dim">本地大模型出图可能需要数十秒到数分钟</span>}
          </div>
          {generating && (
            <div className="gdr-field">
              <div className="gdr-progress"><div className="gdr-progress-fill" style={{ width: `${Math.max(3, Math.min(100, progress.percent))}%`, opacity: progress.percent < 0 ? 0.4 : 1 }} /></div>
              <span className="gdr-dim">{progress.status || '生成中'}{progress.node ? ` · ${progress.node}` : ''}{progress.percent >= 0 ? ` · ${progress.percent}%` : ''}</span>
            </div>
          )}
          {genError && <div className="gdr-danger" style={{ marginTop: h(8) }}>{genError}</div>}
        </div>
      </aside>
      <div className="gdr-canvas" aria-label="画布">
        {generating && results.length === 0 && (
          <div className="gdr-empty">
            <StateDot state="ongoing" size={14} />
            <span>正在生成……首次加载本地模型可能较慢</span>
          </div>
        )}
        {!generating && results.length === 0 && !genError && (
          <div className="gdr-empty">
            <span>写好提示词，点「生成」开始创作。产物自动入图库。</span>
          </div>
        )}
        {genError && results.length === 0 && (
          <div className="gdr-empty"><span className="gdr-danger">{genError}</span></div>
        )}
        <div className="gdr-grid">
          {results.map((item, i) => (
            <AssetCard key={item.id} item={item} onOpen={() => onOpen(i)} onDelete={() => onDelete(item)} onReuse={() => onReuse(item)} />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── 模板库弹窗（V4 生图模板库迁入：内置 231 + 自定义） ──────────

const CUSTOM_CATEGORY_ID = 'custom'
const ALL_CATEGORY_ID = 'all'

function TemplateModal({ open, onClose, onApply, customTemplates, onSaveCustom, onDeleteCustom, currentPrompt }: {
  open: boolean
  onClose: () => void
  onApply: (t: Template) => void
  customTemplates: Array<Template & { id: string }>
  onSaveCustom: (label: string, description: string) => void
  onDeleteCustom: (id: string) => void
  currentPrompt: string
}) {
  const [cat, setCat] = useState(ALL_CATEGORY_ID)
  const [search, setSearch] = useState('')
  const [customLabel, setCustomLabel] = useState('')
  const [customDesc, setCustomDesc] = useState('')
  if (!open) return null
  const kw = search.trim().toLowerCase()
  const pool = cat === ALL_CATEGORY_ID
    ? Object.values(TEMPLATES).flat()
    : cat === CUSTOM_CATEGORY_ID
      ? customTemplates
      : (TEMPLATES[cat] || [])
  const rows = kw
    ? pool.filter((t) => [t.label, t.description, t.prompt, ...(t.tags || [])].join(' ').toLowerCase().includes(kw))
    : pool
  const metaOf = (id: string) => CATEGORIES.find((c) => c.id === id)
  const saveCustom = () => {
    if (!customLabel.trim() || !currentPrompt.trim()) return
    onSaveCustom(customLabel.trim(), customDesc.trim())
    setCustomLabel('')
    setCustomDesc('')
  }
  return (
    <div className="gdr-lightbox" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="gdr-tpl">
        <div className="gdr-row" style={{ justifyContent: 'space-between', marginBottom: h(10) }}>
          <span style={{ fontWeight: 650, fontSize: 15 }}>模板库 · {pool.length} 个{kw ? `（搜到 ${rows.length}）` : ''}</span>
          <Button size="sm" variant="outline" onClick={onClose}>关闭</Button>
        </div>
        <Input value={search} onChange={(e: any) => setSearch(e.target.value)} placeholder="搜模板名 / 用途 / 提示词 / 标签" className="gdr-input" />
        <div className="gdr-chips" style={{ margin: `${h(8)} 0` }}>
          <button type="button" className={`gdr-lora${cat === ALL_CATEGORY_ID ? ' is-on' : ''}`} onClick={() => setCat(ALL_CATEGORY_ID)}>全部</button>
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={`gdr-lora${cat === c.id ? ' is-on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
          <button type="button" className={`gdr-lora${cat === CUSTOM_CATEGORY_ID ? ' is-on' : ''}`} onClick={() => setCat(CUSTOM_CATEGORY_ID)}>自定义（{customTemplates.length}）</button>
        </div>
        <div className="gdr-tpl-list">
          {rows.map((t, i) => {
            const custom = cat === CUSTOM_CATEGORY_ID || t.id?.startsWith('custom_')
            const catMeta = t.id && t.id.includes(':') ? metaOf(t.id.split(':')[0]) : undefined
            return (
              <div key={(t.id || '') + i} className="gdr-tpl-card">
                <div className="gdr-row" style={{ justifyContent: 'space-between', gap: h(6) }}>
                  <span className="gdr-row" style={{ gap: h(6), minWidth: 0 }}>
                    <strong style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{t.icon ? t.icon + ' ' : ''}{t.label}</strong>
                    {catMeta && <span className="gdr-dim" style={{ flex: 'none' }}>{catMeta.label}</span>}
                  </span>
                  <span className="gdr-row" style={{ gap: h(4), flex: 'none' }}>
                    {t.size && RATIO_SIZE[t.size] && <span className="gdr-dim">{t.size}</span>}
                    {custom ? (
                      <button type="button" className="gdr-mini gdr-mini-danger" onClick={() => onDeleteCustom((t as any).id)}>删除</button>
                    ) : null}
                    <button type="button" className="gdr-mini" onClick={() => { onApply(t); onClose() }}>套用</button>
                  </span>
                </div>
                {t.description && <div className="gdr-dim" style={{ marginTop: h(2) }}>{t.description}</div>}
                <div className="gdr-tpl-prompt" title={t.prompt}>{t.prompt}</div>
                {t.negative && <div className="gdr-dim" style={{ marginTop: h(2) }}>负向：{t.negative}</div>}
              </div>
            )
          })}
          {rows.length === 0 && <div className="gdr-empty" style={{ minHeight: 120 }}><span>{kw ? '没有匹配的模板' : '这个分类还没有模板'}</span></div>}
        </div>
        <div className="gdr-tpl-save">
          <div className="gdr-dim" style={{ marginBottom: h(4) }}>把当前提示词存为自定义模板（localStorage，V4 自建模板同 key 无缝沿用）</div>
          <div className="gdr-row" style={{ gap: h(6) }}>
            <Input value={customLabel} onChange={(e: any) => setCustomLabel(e.target.value)} placeholder="模板名（必填）" className="gdr-input" style={{ width: 140 }} />
            <Input value={customDesc} onChange={(e: any) => setCustomDesc(e.target.value)} placeholder="一句话用途（可选）" className="gdr-input" />
            <Button size="sm" disabled={!customLabel.trim() || !currentPrompt.trim()} onClick={saveCustom}>存为模板</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function cardStyle(): Record<string, string> {
  return {
    background: 'var(--dsw-alias-bg-layer-1)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 10,
    padding: `${h(12)} ${h(14)}`,
  }
}

// ── 页签二：图库 ────────────────────────────────────────────────

function GalleryTab({ items, total, onRefresh, onOpen, onDelete, onReuse }: {
  items: Array<any>
  total: number
  onRefresh: () => void
  onOpen: (i: number) => void
  onDelete: (item: any) => void
  onReuse: (item: any) => void
}) {
  return (
    <div className="gdr-gallerywrap">
      <div className="gdr-row" style={{ justifyContent: 'space-between', marginBottom: h(10) }}>
        <span className="gdr-dim">本机图库 · {items.length}/{total} 张（storages/gaea-dream）</span>
        <Button size="sm" variant="outline" onClick={onRefresh}>刷新</Button>
      </div>
      {items.length === 0 ? (
        <div className="gdr-empty"><span>图库还是空的——去「生成」页签创作第一张。</span></div>
      ) : (
        <div className="gdr-grid">
          {items.map((item, i) => (
            <AssetCard key={item.id} item={item} onOpen={() => onOpen(i)} onDelete={() => onDelete(item)} onReuse={() => onReuse(item)} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── 面板骨架 ────────────────────────────────────────────────────

const DRAFT_KEY = 'gaea.dream.studio.v1'

function loadDraft(): StudioForm {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const doc = JSON.parse(raw)
      return {
        prompt: typeof doc.prompt === 'string' ? doc.prompt : '',
        negative: typeof doc.negative === 'string' ? doc.negative : '',
        size: typeof doc.size === 'string' ? doc.size : '',
        count: typeof doc.count === 'string' ? doc.count : '1',
        model: typeof doc.model === 'string' ? doc.model : '',
        mode: doc.mode === 'img2img' ? 'img2img' : 'txt2img',
        steps: typeof doc.steps === 'string' && doc.steps ? doc.steps : '8',
        seed: typeof doc.seed === 'string' ? doc.seed : '',
        loras: Array.isArray(doc.loras) ? doc.loras.filter((x: unknown): x is string => typeof x === 'string') : [],
        initImage: '',
        denoise: typeof doc.denoise === 'string' && doc.denoise ? doc.denoise : '55',
      }
    }
  } catch { /* 脏草稿忽略 */ }
  return { prompt: '', negative: '', size: '', count: '1', model: '', mode: 'txt2img', steps: '8', seed: '', loras: [], initImage: '', denoise: '55' }
}

function DreamPanel() {
  const [tab, setTab] = useState('studio')
  const [binding, setBinding] = useState<any>(null)
  const [error, setError] = useState('')
  const [form, setFormState] = useState<StudioForm>(loadDraft)
  const [results, setResults] = useState<Array<any>>([])
  const [generating, setGenerating] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [genError, setGenError] = useState('')
  const [gallery, setGallery] = useState<{ total: number; items: Array<any> }>({ total: 0, items: [] })
  const [galleryLoaded, setGalleryLoaded] = useState(false)
  const [lightbox, setLightbox] = useState<{ source: 'results' | 'gallery'; index: number } | null>(null)
  const [progress, setProgress] = useState({ percent: -1, node: '', status: '' })
  const [loras, setLoras] = useState<Array<string>>([])
  const [engines, setEngines] = useState<Array<{ id: string; label: string; models: Array<{ id: string; label?: string }> }>>([])
  const [switchingEngine, setSwitchingEngine] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [customTemplates, setCustomTemplates] = useState<Array<Template & { id: string }>>(() => loadCustomTemplates())
  const genSeq = useRef(0)

  const setForm = useCallback((patch: Partial<StudioForm>) => {
    setFormState((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next))
      } catch { /* 存不下就不存（initImage 大体不落盘） */ }
      return next
    })
  }, [])

  const pullBinding = useCallback(async () => {
    try {
      const v = await rpc('getBinding')
      setBinding(v.binding)
      setError('')
    } catch (e: any) {
      setError(String(e?.message || e))
    }
  }, [])

  const pullGallery = useCallback(async () => {
    try {
      const v = await rpc('listGallery', { offset: 0, limit: 120 })
      setGallery({ total: v.total || 0, items: v.items || [] })
      setGalleryLoaded(true)
      setError('')
    } catch (e: any) {
      setError(String(e?.message || e))
    }
  }, [])

  // ComfyUI 引擎时拉 LoRA 清单（object_info 枚举；切引擎/挂载各拉一次）
  useEffect(() => {
    if (binding?.engine === 'comfyui') {
      rpc('listLoras').then((v) => setLoras(v.loras || [])).catch(() => setLoras([]))
    } else {
      setLoras([])
    }
  }, [binding?.engine])

  // 引擎注册表枚举（面板直选引擎；挂载拉一次）
  useEffect(() => {
    rpc('listEngines').then((v: any) => setEngines(v.engines || [])).catch(() => setEngines([]))
  }, [])

  // 引擎切换：经模型中心 setCapability 写链（能力单写点），成功后重拉绑定
  //（模型目录/参数卡随绑定刷新）。model 置空让绑定回落引擎默认档。
  const onSwitchEngine = useCallback(async (engineId: string) => {
    if (switchingEngine || !engineId || engineId === binding?.engine) return
    setSwitchingEngine(true)
    setError('')
    try {
      const resp = await fetch(MC_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: 'setCapability', payload: { capability: 'image', engine: engineId, model: '' } }),
      })
      const result = await resp.json()
      if (!resp.ok || !result.ok) throw new Error((result.error && result.error.message) || `HTTP ${resp.status}`)
      await pullBinding()
    } catch (e: any) {
      setError(`切换引擎失败：${String(e?.message || e)}`)
    } finally {
      setSwitchingEngine(false)
    }
  }, [binding?.engine, switchingEngine, pullBinding])

  useEffect(() => {
    void pullBinding()
    if (tab === 'gallery') void pullGallery()
  }, [tab, pullBinding, pullGallery])

  // 生成计时器（单发请求无进度流，给经过秒数）
  useEffect(() => {
    if (!generating) return
    setElapsed(0)
    const started = Date.now()
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [generating])

  // 生成进度轮询（宿主作业态；ComfyUI 链有真实百分比，OpenAI 链为阶段态）
  useEffect(() => {
    if (!generating) return
    let stop = false
    const tick = () => {
      rpc('getProgress').then((v: any) => {
        if (!stop && v.job) setProgress({ percent: Number(v.job.percent) || -1, node: v.job.node || '', status: v.job.status || '' })
      }).catch(() => { /* 静默 */ })
    }
    tick()
    const timer = setInterval(tick, 1200)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [generating])

  const onPickInitImage = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => setForm({ initImage: String(reader.result || ''), mode: 'img2img' })
    reader.readAsDataURL(file)
  }, [setForm])

  const onClearInitImage = useCallback(() => setForm({ initImage: '' }), [setForm])

  // V4 applyTemplate 语义：提示词/负向词追加拼接（逗号衔接），推荐画幅落地
  //（文生图才改画幅，图生图画幅随参考图——V4 templateSizeToPreset 同口径）。
  const onApplyTemplate = useCallback((t: Template) => {
    setFormState((prev) => {
      const next: StudioForm = {
        ...prev,
        prompt: prev.prompt ? prev.prompt + '，' + t.prompt : t.prompt,
        negative: t.negative ? (prev.negative ? prev.negative + ', ' + t.negative : t.negative) : prev.negative,
        size: prev.mode === 'img2img' ? prev.size : (t.size && RATIO_SIZE[t.size] ? RATIO_SIZE[t.size] : prev.size),
      }
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next))
      } catch { /* 存不下就不存 */ }
      return next
    })
  }, [])

  const onSaveCustomTemplate = useCallback((label: string, description: string) => {
    setFormState((prev) => {
      const t: Template & { id: string } = {
        id: generateTemplateId(),
        label,
        description: description || undefined,
        prompt: prev.prompt.trim(),
        negative: prev.negative.trim() || undefined,
        size: Object.entries(RATIO_SIZE).find(([, v]) => v === prev.size)?.[0],
      }
      const next = [...loadCustomTemplates(), t]
      saveCustomTemplates(next)
      setCustomTemplates(next)
      return prev
    })
  }, [])

  const onDeleteCustomTemplate = useCallback((id: string) => {
    const next = loadCustomTemplates().filter((t) => t.id !== id)
    saveCustomTemplates(next)
    setCustomTemplates(next)
  }, [])

  const onGenerate = useCallback(async () => {
    if (generating) return
    const seq = ++genSeq.current
    setGenerating(true)
    setGenError('')
    setResults([])
    setProgress({ percent: -1, node: '', status: '提交中…' })
    const isComfy = binding?.engine === 'comfyui'
    try {
      const v = await rpc('generate', {
        prompt: form.prompt,
        negative: form.negative,
        size: form.size,
        count: Number(form.count) || 1,
        model: form.model,
        ...(isComfy ? {
          mode: form.mode,
          steps: Number(form.steps) || 8,
          seed: form.seed ? Number(form.seed) : 0,
          loras: form.loras,
          initImage: form.mode === 'img2img' ? form.initImage : '',
          denoise: Number(form.denoise) / 100,
        } : {}),
      })
      if (seq !== genSeq.current) return // 面板已重开/切换：丢弃迟到的结果
      setResults(v.assets || [])
      if (v.binding) setBinding(v.binding)
      if (galleryLoaded) void pullGallery()
    } catch (e: any) {
      if (seq === genSeq.current) setGenError(String(e?.message || e))
    } finally {
      if (seq === genSeq.current) {
        setGenerating(false)
        setProgress({ percent: -1, node: '', status: '' })
      }
    }
  }, [form, generating, binding, galleryLoaded, pullGallery])

  const onDelete = useCallback(async (item: any) => {
    try {
      await rpc('deleteAsset', { id: item.id })
      setResults((prev) => prev.filter((x) => x.id !== item.id))
      setGallery((prev) => ({ total: Math.max(0, prev.total - 1), items: prev.items.filter((x) => x.id !== item.id) }))
      setLightbox(null)
    } catch (e: any) {
      setError(`删除失败：${String(e?.message || e)}`)
    }
  }, [])

  const onReuse = useCallback((item: any) => {
    setForm({
      prompt: item.prompt || '',
      negative: item.negative || '',
      size: item.size || '',
      model: item.model && binding && item.model !== binding.model ? item.model : '',
    })
    setTab('studio')
  }, [binding, setForm])

  const lightboxItems = lightbox ? (lightbox.source === 'results' ? results : gallery.items) : []

  return (
    <div className="gdr-root">
      <style>{CSS_TEXT}</style>
      <div className="gdr-head">
        <div className="gdr-row" style={{ gap: h(10), alignItems: 'baseline' }}>
          <span style={{ fontSize: 20, fontWeight: 650 }}>绘梦</span>
          <span className="gdr-dim">Gaea V5 · 生成 · 图库</span>
        </div>
        <div className="gdr-row" style={{ gap: h(6), alignItems: 'center' }}>
          <StateDot state={binding ? 'done' : 'idle'} size={7} />
          <span className="gdr-dim">{binding ? `${binding.engine} · ${binding.model || '未选模型'}` : '绑定读取中…'}</span>
        </div>
      </div>
      <SegmentedTabs
        items={[
          { value: 'studio', id: 'gdr-tab-studio', panelId: 'gdr-panel-studio', label: '生成' },
          { value: 'gallery', id: 'gdr-tab-gallery', panelId: 'gdr-panel-gallery', label: '图库' },
        ]}
        value={tab}
        onChange={(id: string) => setTab(id)}
        label="绘梦页签"
      />
      {error && <div className="gdr-danger" style={{ padding: `${h(4)} ${h(20)}` }}>{error}</div>}
      <div className="gdr-body">
        {tab === 'studio' ? (
          <StudioTab
            binding={binding}
            engines={engines}
            onSwitchEngine={(id) => void onSwitchEngine(id)}
            form={form}
            setForm={setForm}
            results={results}
            generating={generating}
            elapsed={elapsed}
            progress={progress}
            loras={loras}
            genError={genError}
            onGenerate={() => void onGenerate()}
            onOpen={(i) => setLightbox({ source: 'results', index: i })}
            onDelete={(item) => void onDelete(item)}
            onReuse={onReuse}
            onPickInitImage={onPickInitImage}
            onClearInitImage={onClearInitImage}
            onReloadLoras={() => {
              if (binding?.engine === 'comfyui') rpc('listLoras').then((v) => setLoras(v.loras || [])).catch(() => setLoras([]))
            }}
            onOpenTemplates={() => setTplOpen(true)}
          />
        ) : (
          <GalleryTab
            items={gallery.items}
            total={gallery.total}
            onRefresh={() => void pullGallery()}
            onOpen={(i) => setLightbox({ source: 'gallery', index: i })}
            onDelete={(item) => void onDelete(item)}
            onReuse={onReuse}
          />
        )}
      </div>
      {lightbox && (
        <Lightbox
          items={lightboxItems}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onIndex={(i) => setLightbox((prev) => (prev ? { ...prev, index: i } : prev))}
          onReuse={onReuse}
          onDelete={(item) => void onDelete(item)}
        />
      )}
      <TemplateModal
        open={tplOpen}
        onClose={() => setTplOpen(false)}
        onApply={onApplyTemplate}
        customTemplates={customTemplates}
        onSaveCustom={onSaveCustomTemplate}
        onDeleteCustom={onDeleteCustomTemplate}
        currentPrompt={form.prompt}
      />
    </div>
  )
}

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z" />
      <circle cx="8.5" cy="11" r="1" />
      <circle cx="12" cy="7.5" r="1" />
    </svg>
  )
}

const CSS_TEXT = `
.gdr-root{height:100%;width:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box;overflow:hidden;}
.gdr-head{display:flex;align-items:center;justify-content:space-between;padding:${h(20)} ${h(20)} ${h(10)};flex:none;}
.gdr-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;padding:0 ${h(20)} ${h(20)};box-sizing:border-box;}
.gdr-row{display:flex;}
.gdr-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(10)};}
.gdr-field{display:flex;flex-direction:column;gap:${h(4)};font-size:12px;margin-top:${h(8)};}
.gdr-dim{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.gdr-danger{color:var(--dsw-alias-state-danger, #e5484d);font-size:12px;}
.gdr-select{height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:12px;}
.gdr-input{font-size:12px;}
.gdr-textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:96px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:${h(8)};font-size:12.5px;line-height:1.6;font-family:inherit;}
.gdr-textarea:focus{outline:none;border-color:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 55%, var(--dsw-alias-border-l2));}
/* ComfyUI 链专属控件 */
.gdr-mode{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:7px;font-size:11.5px;padding:${h(4)} ${h(10)};cursor:pointer;}
.gdr-mode.is-active{color:var(--dsw-alias-state-business-primary, #4b7bff);border-color:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 50%, var(--dsw-alias-border-l2));background:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 10%, transparent);}
.gdr-file{font-size:11.5px;color:var(--dsw-alias-label-secondary);}
.gdr-init-thumb{width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);}
.gdr-chips{display:flex;flex-wrap:wrap;gap:${h(5)};margin-top:${h(4)};}
.gdr-lora{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);border-radius:7px;font-size:10.5px;padding:${h(3)} ${h(7)};cursor:pointer;}
.gdr-lora.is-on{color:var(--dsw-alias-state-business-primary, #4b7bff);border-color:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 50%, var(--dsw-alias-border-l2));background:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 10%, transparent);}
.gdr-progress{height:5px;border-radius:3px;overflow:hidden;background:var(--dsw-alias-bg-layer-2, var(--dsw-alias-border-l2));}
.gdr-progress-fill{height:100%;border-radius:3px;background:var(--dsw-alias-state-business-primary, #4b7bff);transition:width .6s ease;}
/* 模板库弹窗 */
.gdr-tpl{width:min(860px, 94vw);max-height:88vh;display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:12;padding:${h(16)};box-sizing:border-box;}
.gdr-tpl-list{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(8)};margin-top:${h(4)};}
.gdr-tpl-card{border:1px solid var(--dsw-alias-border-l2);border-radius:10;background:var(--dsw-alias-bg-layer-2);padding:${h(9)} ${h(11)};box-sizing:border-box;}
.gdr-tpl-prompt{margin-top:${h(3)};font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.gdr-tpl-save{flex:none;border-top:1px solid var(--dsw-alias-border-l2);margin-top:${h(10)};padding-top:${h(10)};}
/* 生成工作台：左控制台 / 右画布 */
.gdr-studio{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:340px minmax(0,1fr);gap:${h(14)};}
.gdr-controls{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(10)};}
.gdr-canvas{min-height:0;overflow-y:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:10;background:var(--dsw-alias-bg-layer-1);padding:${h(12)};box-sizing:border-box;}
.gdr-empty{height:100%;min-height:180px;display:flex;align-items:center;justify-content:center;gap:${h(8)};color:var(--dsw-alias-label-tertiary);font-size:13px;text-align:center;}
/* 图库 */
.gdr-gallerywrap{flex:1 1 auto;min-height:0;overflow-y:auto;}
.gdr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:${h(10)};align-content:start;}
.gdr-card{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:10;overflow:hidden;background:var(--dsw-alias-bg-layer-2);}
.gdr-card-img{width:100%;aspect-ratio:1;object-fit:cover;cursor:zoom-in;display:block;background:color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);}
.gdr-card-bar{display:flex;align-items:center;justify-content:space-between;gap:${h(4)};padding:${h(5)} ${h(7)};}
.gdr-card-title{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;}
.gdr-mini{flex:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:6px;font-size:10.5px;padding:${h(2)} ${h(6)};cursor:pointer;}
.gdr-mini:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent));}
.gdr-mini-danger:hover{color:var(--dsw-alias-state-danger, #e5484d);border-color:color-mix(in srgb, var(--dsw-alias-state-danger, #e5484d) 45%, var(--dsw-alias-border-l2));}
/* 灯箱 */
.gdr-lightbox{position:fixed;inset:0;z-index:1000;background:color-mix(in srgb, var(--dsw-alias-bg-base, #111) 86%, transparent);display:flex;align-items:center;justify-content:center;padding:${h(24)};box-sizing:border-box;}
.gdr-lightbox-inner{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:${h(14)};max-width:min(1280px, 94vw);max-height:92vh;width:100%;}
.gdr-lightbox-img{min-height:0;display:flex;align-items:center;justify-content:center;}
.gdr-lightbox-img img{max-width:100%;max-height:92vh;object-fit:contain;border-radius:10;background:var(--dsw-alias-bg-layer-1);}
.gdr-lightbox-side{display:flex;flex-direction:column;gap:${h(10)};background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:10;padding:${h(14)};min-height:0;overflow-y:auto;box-sizing:border-box;}
.gdr-meta{display:flex;flex-direction:column;gap:${h(3)};}
.gdr-meta-text{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);word-break:break-word;}
@media (max-width:900px){
  .gdr-studio{grid-template-columns:1fr;grid-template-rows:auto minmax(240px,1fr);}
  .gdr-lightbox-inner{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;}
}
`

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, DreamPanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 43, label: '绘梦' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
