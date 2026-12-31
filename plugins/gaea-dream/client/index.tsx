// gaea-dream browser half (M5 收尾) — 绘梦真面板：两页签。
//   生成：生图绑定行（模型中心消费端，读口）+ 提示词/负向词/画幅/数量
//         + 生成（OpenAI 兼容链，宿主代发）+ 结果舞台（放大/下载/复用/删除）。
//   图库：本机图库网格（storages/gaea-dream），大图灯箱 + 元数据 + 下载/复用/删除。
// 通道：同源 POST /api/gaea-dream（宿主 fetch.register）；图片走同源 GET
// ?asset=<id>[&w=640] 字节流。列表取缩略图、灯箱/下载取原图；原图可存但每次须向
// 宿主校验，删除后再校验即 404（缓存口径在宿主 serveAsset）。
// 引擎按「类型」分链（isComfyBinding）：comfyui 类型走原生链（文生图/图生图/
// 步数/种子/LoRA/参考图 + 实时进度），其余走 OpenAI 兼容口。条目带 params
//（生成参数）供「复用参数」还原；面板重开后宿主侧作业仍在跑则接续进度。
// 视频/配音的宿主链已入但面板未出工作台（供 dsh-boot-suite 开机片，见 lib/index.js 头注）；
// 抠图/扩图/识图/导演 待能力消费方接线增量（与 V4 的偏离同见头注）。
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  IconDownloadOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  IconSparkleRegular,
  IconTrashOutlineRegular,
  Input,
  SegmentedTabs,
  StateDot,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'

const PANEL_ID = 'gaea-dream'
const ROUTE = '/api/gaea-dream'

// V4 生图模板库（内置 7 类 79 + herdsman 12 类 152 + 自定义；提示词数据
// 逐字迁自 frontend/src/data/imageTemplates.ts 与 templates/ 分片）。
import { ALL_CATEGORY_ID, CATEGORIES, CUSTOM_CATEGORY_ID, TEMPLATES, loadCustomTemplates, saveCustomTemplates, generateTemplateId } from './data/imageTemplates'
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

// 列表 / 卡片 /「最近画面」要缩略图（宿主按宽度缩成 WebP，几十 KB；原图动辄几 MB），
// 灯箱「查看大图」与下载取原图。
const THUMB_WIDTH = 640

const assetUrl = (id: string, width?: number) =>
  `${ROUTE}?asset=${encodeURIComponent(id)}${width ? `&w=${width}` : ''}`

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

function LoraMultiSelect({ options, value, onChange }: {
  options: Array<string>
  value: Array<string>
  onChange: (next: Array<string>) => void
}) {
  const [open, setOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const selectedNames = value.map((name) => name.split(/[\\/]/).pop() || name)
  const summary = selectedNames.length === 0
    ? '选择 LoRA'
    : selectedNames.length === 1
      ? selectedNames[0]
      : `${selectedNames[0]} 等 ${selectedNames.length} 个`
  const available = options.length > 0

  const toggleOpen = () => {
    if (!available) return
    const rect = triggerRef.current?.getBoundingClientRect()
    setDropUp(Boolean(rect && rect.bottom > window.innerHeight - 310))
    setOpen((prev) => !prev)
  }

  return (
    <div ref={rootRef} className={`gdr-multiselect${open ? ' is-open' : ''}${dropUp ? ' is-up' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className="gdr-multiselect-trigger"
        aria-expanded={open}
        aria-controls="gdr-lora-options"
        disabled={!available}
        onClick={toggleOpen}
      >
        <span className="gdr-multiselect-copy">
          <strong>{available ? summary : '没有可用 LoRA'}</strong>
          <small>{available ? `${options.length} 个可用 · 支持下拉多选` : '启动 ComfyUI 后刷新清单'}</small>
        </span>
        <span className="gdr-multiselect-chevron" aria-hidden="true" />
      </button>
      {open && available && (
        <div className="gdr-multiselect-panel" id="gdr-lora-options" role="group" aria-label="LoRA 多选">
          <div className="gdr-multiselect-head">
            <span>已选 {value.length} / {options.length}</span>
            <button type="button" onClick={() => onChange([])} disabled={value.length === 0}>清空</button>
          </div>
          <div className="gdr-multiselect-list">
            {options.map((name) => {
              const checked = value.includes(name)
              const label = name.split(/[\\/]/).pop() || name
              return (
                <Checkbox
                  key={name}
                  checked={checked}
                  label={label}
                  title={name}
                  className="gdr-lora-option"
                  onChange={(next) => onChange(next ? Array.from(new Set([...value, name])) : value.filter((item) => item !== name))}
                />
              )
            })}
          </div>
        </div>
      )}
    </div>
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
        <Input value={value} onChange={(e: any) => onChange(e.target.value)} placeholder="模型 id（手输）" aria-label="模型 id（手输）" className="gdr-input" />
        {models.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => { setManual(false); onChange(models[0].id) }}>选单</Button>
        )}
      </div>
    )
  }
  const options = [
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
              {item.model || '—'}{item.size && item.size !== 'img2img' ? ` · ${item.size}` : ''}{(item.params && item.params.mode === 'img2img') || item.size === 'img2img' ? ' · 图生图' : ''} · {item.engine || '—'}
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

// clampRatio 把宽高比收进卡片的可排范围（0.62..1.58），无效比例回空串。
function clampRatio(ratio: number) {
  return Number.isFinite(ratio) && ratio > 0 ? `${Math.max(0.62, Math.min(1.58, ratio))} / 1` : ''
}

function assetAspect(size: string) {
  const match = /^(\d+)x(\d+)$/i.exec(size || '')
  return (match && clampRatio(Number(match[1]) / Number(match[2]))) || '1 / 1'
}

// ResultCard 结果/图库缩略卡：缩略图 + 悬浮动作。
function AssetCard({ item, onOpen, onDelete, onReuse }: {
  item: any
  onOpen: () => void
  onDelete: () => void
  onReuse: () => void
}) {
  // 画幅：条目带真实宽高就按它排；没带（老条目、文件头读不出尺寸）就等图片加载后
  // 按本体的自然比例排——否则卡片是方框，object-fit: cover 会把横图/竖图裁掉一截。
  const known = /^\d+x\d+$/i.test(String(item.size || ''))
  const [natural, setNatural] = useState('')
  const aspectRatio = known ? assetAspect(item.size) : natural || '1 / 1'
  const img2img = (item.params && item.params.mode === 'img2img') || item.size === 'img2img'
  return (
    <article className="gdr-card">
      <button type="button" className="gdr-card-open" style={{ aspectRatio }} onClick={onOpen} aria-label={`查看图片：${item.prompt || '生成图'}`}>
        <img className="gdr-card-img" src={assetUrl(item.id, THUMB_WIDTH)} alt={item.prompt || '生成图'} loading="lazy"
          onLoad={known ? undefined : (e) => { const el = e.currentTarget; setNatural(clampRatio(el.naturalWidth / el.naturalHeight)) }} />
        <span className="gdr-card-view">查看大图</span>
      </button>
      <div className="gdr-card-bar">
        <span className="gdr-card-copy">
          <span className="gdr-card-title" title={item.prompt}>{item.prompt || '（无提示词）'}</span>
          <span className="gdr-card-meta">{item.model || '未知模型'}{item.size && item.size !== 'img2img' ? ` · ${item.size}` : ''}{img2img ? ' · 图生图' : ''}</span>
        </span>
        <span className="gdr-card-actions">
          <button type="button" className="gdr-icon-button" title="复用参数" aria-label="复用参数" onClick={onReuse}><IconRefreshOutlineRegular size={12} /></button>
          <button type="button" className="gdr-icon-button" title="下载" aria-label="下载" onClick={() => downloadAsset(item)}><IconDownloadOutlineRegular size={12} /></button>
          <button type="button" className="gdr-icon-button is-danger" title="删除" aria-label="删除" onClick={onDelete}><IconTrashOutlineRegular size={12} /></button>
        </span>
      </div>
    </article>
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

// isComfyBinding 按引擎「类型」判 ComfyUI 原生链（自定义的 comfyui 类型引擎也走
// 这条链，按 id 判会把它们错发到 OpenAI 兼容口）；宿主没给 type 的旧回包退回按 id 判。
function isComfyBinding(binding: any): boolean {
  if (!binding) return false
  return binding.type ? binding.type === 'comfyui' : binding.engine === 'comfyui'
}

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

const PROMPT_STARTERS = [
  '雨后的江南庭院，青石地面反光，低机位，克制的电影感',
  '白色陶瓷茶具产品照，侧逆光，柔和阴影，编辑级构图',
  '雪夜城门，远景，一盏孤灯，克制的东方奇幻',
  '现代建筑剖面插画，暖灰纸张，细线标注，留白构图',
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
  const isComfy = isComfyBinding(binding)
  const isImg2Img = isComfy && form.mode === 'img2img'
  const advancedSummary = `${form.steps} 步 · ${form.seed ? `种子 ${form.seed}` : '随机种子'} · ${form.loras.length ? `${form.loras.length} 个 LoRA` : '无 LoRA'}${isImg2Img ? ` · ${(Number(form.denoise) / 100).toFixed(2)} 重绘` : ''}`
  return (
    <div className="gdr-studio">
      <aside className="gdr-controls" aria-label="生成控制台">
        <div className="gdr-card gdr-engine-card">
          <div className="gdr-card-head">
            <div>
              <span className="gdr-kicker">ENGINE</span>
              <strong>生图引擎</strong>
            </div>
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
        <div className="gdr-card gdr-prompt-card">
          <div className="gdr-card-head">
            <div>
              <span className="gdr-kicker">PROMPT</span>
              <strong>画面描述</strong>
            </div>
            <button type="button" className="gdr-template-button" onClick={onOpenTemplates}>模板库</button>
          </div>
          <label className="gdr-field">
            <textarea
              className="gdr-textarea"
              aria-label="画面描述"
              value={form.prompt}
              onChange={(e) => setForm({ prompt: e.target.value })}
              placeholder="描述画面：主体、构图、风格、光线……或点「模板库」选起点"
              rows={8}
            />
          </label>
          <div className="gdr-prompt-foot">
            <span>{form.prompt.trim().length} 字符</span>
            <span>{form.prompt.trim() ? '提示词已就绪' : '主体 + 构图 + 风格 + 光线'}</span>
          </div>
          {isComfy ? (
            <div className="gdr-dim" style={{ marginTop: h(6) }}>z-image / krea2 工作流负向词不进采样（ConditioningZeroOut，V4 同行为），负向词输入已省略。</div>
          ) : (
            <label className="gdr-field">
              <span className="gdr-dim">负向词（可选，本地引擎支持）</span>
              <Input value={form.negative} onChange={(e: any) => setForm({ negative: e.target.value })} placeholder="不希望出现的元素" className="gdr-input" />
            </label>
          )}
          <div className="gdr-subhead"><span>输出设置</span><span>{isComfy ? 'ComfyUI' : '通用'}</span></div>
          {isComfy && (
            <>
              <div className="gdr-mode-row">
                <span className="gdr-dim">生成模式</span>
                <div className="gdr-row" style={{ gap: h(6) }}>
                  <button type="button" aria-pressed={form.mode === 'txt2img'} className={`gdr-mode${form.mode === 'txt2img' ? ' is-active' : ''}`} onClick={() => setForm({ mode: 'txt2img' })}>文生图</button>
                  <button type="button" aria-pressed={form.mode === 'img2img'} className={`gdr-mode${form.mode === 'img2img' ? ' is-active' : ''}`} onClick={() => setForm({ mode: 'img2img' })}>图生图</button>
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
            </>
          )}
          {isComfy && (
            <details className="gdr-advanced">
              <summary>
                <span className="gdr-advanced-title">高级参数</span>
                <span className="gdr-advanced-meta">{advancedSummary}</span>
                <span className="gdr-advanced-chevron" aria-hidden="true" />
              </summary>
              <div className="gdr-advanced-body">
                <>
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
                    <LoraMultiSelect options={loras} value={form.loras} onChange={(next) => setForm({ loras: next })} />
                  </div>
                </>
              </div>
            </details>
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
          <div className="gdr-generate-row">
            <Button
              icon={<IconSparkleRegular size={13} />}
              disabled={generating || !form.prompt.trim() || (isImg2Img && !form.initImage)}
              onClick={onGenerate}
            >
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
        <div className="gdr-canvas-head">
          <div>
            <span className="gdr-kicker">OUTPUT</span>
            <strong>{generating ? '正在创作' : results.length ? '本次结果' : '创作画布'}</strong>
          </div>
          <span className="gdr-count">{generating ? `${elapsed}s` : results.length ? `${results.length} 张` : form.prompt.trim() ? '待生成' : '等待提示词'}</span>
        </div>
        {generating && results.length === 0 && (
          <div className="gdr-empty is-generating">
            <span className="gdr-empty-art"><IconSparkleRegular size={24} /></span>
            <strong>正在把文字变成画面</strong>
            <p>{form.prompt.trim().slice(0, 120) || '提交生成任务…'}</p>
            <div className="gdr-progress is-stage"><div className="gdr-progress-fill" style={{ width: `${Math.max(3, Math.min(100, progress.percent))}%`, opacity: progress.percent < 0 ? 0.4 : 1 }} /></div>
            <span>{progress.status || '生成中'}{progress.node ? ` · ${progress.node}` : ''}{progress.percent >= 0 ? ` · ${progress.percent}%` : ''}</span>
          </div>
        )}
        {!generating && results.length === 0 && !genError && (
          // 空态文案跟着提示词走：框里已有字时「从一句话开始」是错的
          <div className="gdr-empty">
            <span className="gdr-empty-art"><IconSparkleRegular size={24} /></span>
            <strong>{form.prompt.trim() ? '提示词已就绪' : '从一句话开始'}</strong>
            <p>{form.prompt.trim() ? '点左下角「生成」开始创作。生成结果会自动保存到图库。' : '在左侧描述主体、构图、风格和光线。生成结果会自动保存到图库。'}</p>
            {!form.prompt.trim() && (
              <div className="gdr-prompt-starters" aria-label="绘梦灵感开场">
                {PROMPT_STARTERS.map((prompt, index) => (
                  <button type="button" key={prompt} onClick={() => setForm({ prompt })}>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <strong>{prompt}</strong>
                    <i aria-hidden="true">↗</i>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {genError && results.length === 0 && (
          <div className="gdr-empty"><strong className="gdr-danger">生成失败</strong><p>{genError}</p></div>
        )}
        <div className="gdr-result-grid">
          {results.map((item, i) => (
            <AssetCard key={item.id} item={item} onOpen={() => onOpen(i)} onDelete={() => onDelete(item)} onReuse={() => onReuse(item)} />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── 模板库弹窗（V4 生图模板库迁入：内置 231 + 自定义） ──────────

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
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])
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
  const builtinCount = Object.values(TEMPLATES).reduce((sum, list) => sum + list.length, 0)
  const templateCategoryLabel = new WeakMap<Template, string>()
  for (const category of CATEGORIES) {
    for (const template of TEMPLATES[category.id] || []) {
      templateCategoryLabel.set(template, category.label)
    }
  }
  const activeCategory = CATEGORIES.find((category) => category.id === cat)
  const activeCategoryLabel = cat === ALL_CATEGORY_ID
    ? '全部模板'
    : cat === CUSTOM_CATEGORY_ID
      ? '自定义模板'
      : (activeCategory?.label || '模板')
  const saveCustom = () => {
    if (!customLabel.trim() || !currentPrompt.trim()) return
    onSaveCustom(customLabel.trim(), customDesc.trim())
    setCustomLabel('')
    setCustomDesc('')
  }
  return (
    <div className="gdr-lightbox" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="gdr-tpl">
        <div className="gdr-modal-head">
          <div className="gdr-modal-title">
            <span className="gdr-tpl-mark"><IconSparkleRegular size={18} /></span>
            <div>
              <span className="gdr-kicker">PROMPT TEMPLATES</span>
              <strong>模板库</strong>
              <p>{builtinCount} 个内置模板 · {customTemplates.length} 个自定义模板</p>
            </div>
          </div>
          <div className="gdr-modal-actions">
            <span className="gdr-tpl-total">{rows.length} 个当前结果</span>
            <Button size="sm" variant="outline" onClick={onClose}>关闭</Button>
          </div>
        </div>
        <div className="gdr-tpl-shell">
          <aside className="gdr-tpl-nav" aria-label="模板分类">
            <div className="gdr-tpl-nav-head"><strong>分类</strong><span>{CATEGORIES.length + 2}</span></div>
            <div className="gdr-tpl-nav-list">
              <button type="button" className={`gdr-tpl-nav-item${cat === ALL_CATEGORY_ID ? ' is-active' : ''}`} onClick={() => setCat(ALL_CATEGORY_ID)}>
                <span>全部模板</span><small>{builtinCount}</small>
              </button>
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" className={`gdr-tpl-nav-item${cat === c.id ? ' is-active' : ''}`} onClick={() => setCat(c.id)}>
                  <span>{c.label}</span><small>{(TEMPLATES[c.id] || []).length}</small>
                </button>
              ))}
              <button type="button" className={`gdr-tpl-nav-item${cat === CUSTOM_CATEGORY_ID ? ' is-active' : ''}`} onClick={() => setCat(CUSTOM_CATEGORY_ID)}>
                <span>自定义模板</span><small>{customTemplates.length}</small>
              </button>
            </div>
          </aside>
          <section className="gdr-tpl-main" aria-label={activeCategoryLabel}>
            <div className="gdr-tpl-main-head">
              <div>
                <strong>{activeCategoryLabel}</strong>
                <span>{kw ? `搜索到 ${rows.length} 个模板` : `${rows.length} 个模板可用`}</span>
              </div>
              <label className="gdr-searchbox gdr-tpl-search">
                <IconSearchOutlineRegular size={13} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索模板名、用途、提示词或标签"
                  aria-label="搜索模板"
                />
                {search && <button type="button" onClick={() => setSearch('')} aria-label="清空模板搜索">清除</button>}
              </label>
            </div>
            <div className="gdr-tpl-grid">
              {rows.map((t, i) => {
                const custom = cat === CUSTOM_CATEGORY_ID || t.id?.startsWith('custom_')
                const categoryLabel = custom ? '自定义' : (templateCategoryLabel.get(t) || activeCategoryLabel)
                return (
                  <article key={(t.id || '') + i} className={`gdr-tpl-card${custom ? ' is-custom' : ''}`}>
                    <div className="gdr-tpl-card-head">
                      <div className="gdr-tpl-card-title">
                        {t.icon && <span className="gdr-tpl-icon" aria-hidden="true">{t.icon}</span>}
                        <div>
                          <strong>{t.label}</strong>
                          <span>{categoryLabel}</span>
                        </div>
                      </div>
                      <span className="gdr-tpl-size">{t.size && RATIO_SIZE[t.size] ? t.size : '自适应'}</span>
                    </div>
                    {t.description && <p className="gdr-tpl-desc">{t.description}</p>}
                    <div className="gdr-tpl-prompt" title={t.prompt}>{t.prompt}</div>
                    {t.negative && (
                      <div className="gdr-tpl-negative">
                        <span>负向</span>
                        <em title={t.negative}>{t.negative}</em>
                      </div>
                    )}
                    <div className="gdr-tpl-card-foot">
                      <span className="gdr-tpl-tags">
                        {(t.tags || []).slice(0, 2).map((tag, tagIndex) => <small key={`${tag}-${tagIndex}`}>{tag}</small>)}
                      </span>
                      <div className="gdr-tpl-card-actions">
                        {custom && (
                          <button type="button" className="gdr-icon-button is-danger" title="删除模板" aria-label="删除模板" onClick={() => onDeleteCustom((t as any).id)}>
                            <IconTrashOutlineRegular size={12} />
                          </button>
                        )}
                        <button type="button" className="gdr-tpl-apply" onClick={() => { onApply(t); onClose() }}>套用模板</button>
                      </div>
                    </div>
                  </article>
                )
              })}
              {rows.length === 0 && (
                <div className="gdr-tpl-empty">
                  <span><IconSearchOutlineRegular size={22} /></span>
                  <strong>{kw ? '没有匹配的模板' : '这个分类还没有模板'}</strong>
                  <p>{cat === CUSTOM_CATEGORY_ID ? '在下方保存当前提示词后会出现在这里。' : '换个关键词或分类继续浏览。'}</p>
                </div>
              )}
            </div>
          </section>
        </div>
        <div className="gdr-tpl-save">
          <div className="gdr-tpl-save-copy">
            <span className="gdr-kicker">SAVE CURRENT PROMPT</span>
            <strong>存为自定义模板</strong>
            <span>{currentPrompt.trim() ? `当前提示词 ${currentPrompt.trim().length} 字符，保存后可在「自定义模板」中复用。` : '先在画面描述中写入提示词。'}</span>
          </div>
          <div className="gdr-tpl-save-row">
            <Input value={customLabel} onChange={(e: any) => setCustomLabel(e.target.value)} placeholder="模板名（必填）" aria-label="模板名" className="gdr-input" />
            <Input value={customDesc} onChange={(e: any) => setCustomDesc(e.target.value)} placeholder="一句话用途（可选）" aria-label="一句话用途" className="gdr-input" />
            <Button size="sm" disabled={!customLabel.trim() || !currentPrompt.trim()} onClick={saveCustom}>存为模板</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 页签二：图库 ────────────────────────────────────────────────

function GalleryTab({ items, total, loadingMore, onOpen, onDelete, onReuse, onLoadMore }: {
  items: Array<any>
  total: number
  loadingMore: boolean
  onOpen: (i: number) => void
  onDelete: (item: any) => void
  onReuse: (item: any) => void
  onLoadMore: () => void
}) {
  const [search, setSearch] = useState('')
  const [engine, setEngine] = useState('all')
  const engineOptions = [
    { value: 'all', label: '全部引擎' },
    ...Array.from(new Set(items.map((item) => String(item.engine || '').trim()).filter(Boolean)))
      .sort()
      .map((name) => ({ value: name, label: name })),
  ]
  const keyword = search.trim().toLowerCase()
  const filtered = items.filter((item) => {
    if (engine !== 'all' && item.engine !== engine) return false
    if (!keyword) return true
    return [item.prompt, item.negative, item.model, item.engine, item.size]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(keyword)
  })
  const hasFilter = keyword !== '' || engine !== 'all'

  return (
    <div className="gdr-gallerywrap">
      {items.length === 0 ? (
        <div className="gdr-empty gdr-gallery-empty">
          <span className="gdr-empty-art"><IconSparkleRegular size={24} /></span>
          <strong>图库还是空的</strong>
          <p>去「创作」完成第一张画面，生成结果会自动保存在这里。</p>
        </div>
      ) : (
        <>
          <div className="gdr-gallery-tools">
            <label className="gdr-searchbox">
              <IconSearchOutlineRegular size={13} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索提示词、模型、尺寸"
                aria-label="搜索图库"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="清空搜索">清除</button>
              )}
            </label>
            <label className="gdr-engine-filter">
              <span>引擎</span>
              <Select value={engine} onChange={setEngine} options={engineOptions} />
            </label>
            <span className="gdr-filter-count">已加载 {items.length}/{total} · {filtered.length} 张</span>
          </div>
          {filtered.length === 0 ? (
            <div className="gdr-empty gdr-gallery-empty">
              <span className="gdr-empty-art"><IconSearchOutlineRegular size={22} /></span>
              <strong>没有匹配的结果</strong>
              <p>换个关键词，或清除引擎筛选。</p>
              {hasFilter && <button type="button" className="gdr-text-button" onClick={() => { setSearch(''); setEngine('all') }}>清除筛选</button>}
            </div>
          ) : (
            <div className="gdr-gallery-grid">
              {filtered.map((item) => {
                const sourceIndex = items.findIndex((source) => source.id === item.id)
                return (
                  <AssetCard
                    key={item.id}
                    item={item}
                    onOpen={() => onOpen(sourceIndex)}
                    onDelete={() => onDelete(item)}
                    onReuse={() => onReuse(item)}
                  />
                )
              })}
              {items.length < total && (
                // 搜索/筛选只作用于已加载的行：没加载的那部分先装进来才搜得到
                <div className="gdr-gallery-more">
                  <Button size="sm" variant="outline" disabled={loadingMore} onClick={onLoadMore}>
                    {loadingMore ? '加载中…' : `加载更多（还有 ${total - items.length} 张）`}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── 面板骨架 ────────────────────────────────────────────────────

const DRAFT_KEY = 'gaea.dream.studio.v1'
const GALLERY_PAGE = 60 // 图库单页行数（宿主单次上限 200）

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
  const [tab, setTab] = useState('home')
  const [binding, setBinding] = useState<any>(null)
  const [error, setError] = useState('')
  const [form, setFormState] = useState<StudioForm>(loadDraft)
  const [results, setResults] = useState<Array<any>>([])
  const [generating, setGenerating] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [genError, setGenError] = useState('')
  const [gallery, setGallery] = useState<{ total: number; items: Array<any> }>({ total: 0, items: [] })
  const galleryRef = useRef(gallery) // 分页偏移取已加载行数（不进 pullGallery 依赖，避免自激重拉）
  galleryRef.current = gallery
  const [galleryMore, setGalleryMore] = useState(false)
  const [galleryLoaded, setGalleryLoaded] = useState(false)
  const [lightbox, setLightbox] = useState<{ source: 'results' | 'gallery'; index: number } | null>(null)
  const [progress, setProgress] = useState({ percent: -1, node: '', status: '', index: 0 })
  const [loras, setLoras] = useState<Array<string>>([])
  const [engines, setEngines] = useState<Array<{ id: string; label: string; type?: string; models: Array<{ id: string; label?: string }> }>>([])
  const [switchingEngine, setSwitchingEngine] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [customTemplates, setCustomTemplates] = useState<Array<Template & { id: string }>>(() => loadCustomTemplates())
  const genSeq = useRef(0)

  const setForm = useCallback((patch: Partial<StudioForm>) => {
    setFormState((prev) => {
      const next = { ...prev, ...patch }
      try {
        // 参考图是 data URL（动辄几 MB），不进 localStorage——存到就溢出配额，
        // 而且配额一溢出整份草稿都存不下（提示词也一起丢）
        const { initImage: _omit, ...persist } = next
        localStorage.setItem(DRAFT_KEY, JSON.stringify(persist))
      } catch { /* 存不下就不存 */ }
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

  // pullGallery 图库分页拉取（more=true 在已加载的后面追加）：一次只装一页，
  // 之前写死取 120 张——第 121 张起在面板里永远看不见。
  const pullGallery = useCallback(async (more = false) => {
    if (more) setGalleryMore(true)
    try {
      const offset = more ? galleryRef.current.items.length : 0
      const v = await rpc('listGallery', { offset, limit: GALLERY_PAGE })
      const page = v.items || []
      setGallery((prev) => ({
        total: v.total || 0,
        items: more ? [...prev.items, ...page.filter((x: any) => !prev.items.some((p: any) => p.id === x.id))] : page,
      }))
      setGalleryLoaded(true)
      setError('')
    } catch (e: any) {
      setError(String(e?.message || e))
    } finally {
      if (more) setGalleryMore(false)
    }
  }, [])

  // ComfyUI 引擎时拉 LoRA 清单（object_info 枚举；切引擎/挂载各拉一次）
  useEffect(() => {
    if (isComfyBinding(binding)) {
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
  //（模型目录/参数卡随绑定刷新）。换引擎后清掉上一家的模型档/LoRA——它们对新
  // 引擎是无效值（提交即 400 或静默换档）；参考图只对 ComfyUI 图生图有意义，
  // 一并清掉并把模式退回文生图。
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
      const nextType = engines.find((engine) => engine.id === engineId)?.type
      setForm({
        model: '', loras: [], initImage: '',
        ...(nextType === 'comfyui' ? {} : { mode: 'txt2img' as const }),
      })
    } catch (e: any) {
      setError(`切换引擎失败：${String(e?.message || e)}`)
    } finally {
      setSwitchingEngine(false)
    }
  }, [binding?.engine, switchingEngine, pullBinding, engines, setForm])

  useEffect(() => {
    void pullBinding()
    if (tab !== 'studio') void pullGallery()
  }, [tab, pullBinding, pullGallery])

  // 生成计时器（单发请求无进度流，给经过秒数）
  useEffect(() => {
    if (!generating) return
    setElapsed(0)
    const started = Date.now()
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [generating])

  // 接续：面板重开/误关后回来时宿主侧作业可能还在跑（宿主是单作业位，再点
  //「生成」只会撞「已有任务在进行中」）——挂载时问一次，在跑就接上进度。
  const resumedAt = useRef(0) // 接续中的作业起始时刻（宿主 job.startedAt）；0=非接续
  useEffect(() => {
    let cancelled = false
    rpc('getProgress').then((v: any) => {
      if (cancelled || !v?.job?.active) return
      resumedAt.current = Number(v.job.startedAt) || Date.now()
      const percent = Number(v.job.percent)
      setProgress({ percent: Number.isFinite(percent) ? percent : -1, node: v.job.node || '', status: v.job.status || '', index: Number(v.job.index) || 0 })
      setGenerating(true)
      setTab('studio')
    }).catch(() => { /* 静默 */ })
    return () => { cancelled = true }
  }, [])

  // 生成进度轮询（宿主作业态；ComfyUI 链有真实百分比，OpenAI 链为阶段态）
  useEffect(() => {
    if (!generating) return
    let stop = false
    let timer = 0
    const tick = () => {
      rpc('getProgress').then((v: any) => {
        if (stop || !v.job) return
        // 接续的作业在宿主侧收场：把这一单的图从图库捞回结果区（原请求的回包
        // 随面板关闭丢了），并结束「生成中」
        if (resumedAt.current && v.job.active === false) {
          stop = true
          clearInterval(timer)
          const since = resumedAt.current
          resumedAt.current = 0
          rpc('listGallery', { offset: 0, limit: 12 }).then((g: any) => {
            const mine = (g.items || []).filter((x: any) => (Date.parse(x.createdAt) || 0) >= since - 1000)
            setResults(mine)
            if (!mine.length) setGenError(v.job.error || '接续的生成任务没有产出图片')
            setGallery({ total: g.total || 0, items: g.items || [] })
            setGalleryLoaded(true)
          }).catch(() => { setGenError(v.job.error || '接续的生成任务已结束，请到图库查看') }).finally(() => setGenerating(false))
          return
        }
        // 百分比只进不退（多张时按 index 分段：换张从零重计）；宿主回 -1
        //（未知/阶段态）时不冲掉已报出的真实百分比
        const percent = Number(v.job.percent)
        const index = Number(v.job.index) || 0
        setProgress((prev) => ({
          percent: Number.isFinite(percent) && percent >= 0 ? (index === prev.index ? Math.max(prev.percent, percent) : percent) : index === prev.index ? prev.percent : -1,
          index,
          node: v.job.node || (index === prev.index ? prev.node : ''),
          status: v.job.status || prev.status,
        }))
      }).catch(() => { /* 静默 */ })
    }
    tick()
    timer = window.setInterval(tick, 1200)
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

  // 存自定义模板：读当前表单直接落盘（不在 setState 更新函数里做副作用——
  // 更新函数可能被 React 重放，重放一次就多存一条同 id 模板）
  const onSaveCustomTemplate = useCallback((label: string, description: string) => {
    const t: Template & { id: string } = {
      id: generateTemplateId(),
      label,
      description: description || undefined,
      prompt: form.prompt.trim(),
      negative: form.negative.trim() || undefined,
      size: Object.entries(RATIO_SIZE).find(([, v]) => v === form.size)?.[0],
    }
    const next = [...customTemplates.filter((x) => x.id !== t.id), t]
    saveCustomTemplates(next)
    setCustomTemplates(next)
  }, [form, customTemplates])

  const onDeleteCustomTemplate = useCallback((id: string) => {
    if (!window.confirm('删除这个自定义模板？删除后不可恢复。')) return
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
    setProgress({ percent: -1, node: '', status: '提交中…', index: 0 })
    const isComfy = isComfyBinding(binding)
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
      if (v.warning) setGenError(v.warning) // 多张里部分失败：已出的图照常展示，失败原因并列提示
      if (v.binding) setBinding(v.binding)
      if (galleryLoaded) void pullGallery()
    } catch (e: any) {
      if (seq === genSeq.current) setGenError(String(e?.message || e))
    } finally {
      if (seq === genSeq.current) {
        setGenerating(false)
        setProgress({ percent: -1, node: '', status: '', index: 0 })
      }
    }
  }, [form, generating, binding, galleryLoaded, pullGallery])

  const onDelete = useCallback(async (item: any) => {
    // 删除不可恢复（生成图没有再生成的参数快照之外的来源），先确认（2026-12-31 审计）
    if (!window.confirm('删除这张生成图？删除后不可恢复。')) return
    try {
      await rpc('deleteAsset', { id: item.id })
      setResults((prev) => prev.filter((x) => x.id !== item.id))
      setGallery((prev) => ({ total: Math.max(0, prev.total - 1), items: prev.items.filter((x) => x.id !== item.id) }))
      setLightbox(null)
    } catch (e: any) {
      setError(`删除失败：${String(e?.message || e)}`)
    }
  }, [])

  // onReuse 复用参数：提示词/负向词总是带回；模型只在同引擎且目录里有这一档时
  // 带回（换了引擎，别家的模型档是无效值）。ComfyUI 参数（模式/步数/种子/LoRA/
  // 重绘幅度）读条目的 params；旧条目没有 params——图生图只能靠 size==='img2img'
  // 认出来，其余参数留现值。参考图不落库，图生图复用后需重新选参考图。
  const onReuse = useCallback((item: any) => {
    const raw = item.params && typeof item.params === 'object' ? item.params : null
    const sameEngine = !!binding && (item.engine || '') === binding.engine
    const catalog = Array.isArray(binding?.models) ? binding.models : []
    const model = sameEngine && item.model && (!catalog.length || catalog.some((m: any) => m.id === item.model)) ? item.model : ''
    const isImg2Img = raw ? raw.mode === 'img2img' : item.size === 'img2img'
    const patch: Partial<StudioForm> = {
      prompt: item.prompt || '',
      negative: item.negative || '',
      size: raw && typeof raw.size === 'string' ? raw.size : isImg2Img ? '' : item.size || '',
      model,
    }
    if (sameEngine && isComfyBinding(binding)) {
      patch.mode = isImg2Img ? 'img2img' : 'txt2img'
      if (raw) {
        if (Number(raw.steps) > 0) patch.steps = String(raw.steps)
        if (Number(raw.seed) > 0) patch.seed = String(raw.seed)
        if (Array.isArray(raw.loras)) patch.loras = raw.loras.filter((x: unknown): x is string => typeof x === 'string')
        if (typeof raw.denoise === 'number' && Number.isFinite(raw.denoise)) patch.denoise = String(Math.round(raw.denoise * 100))
      }
    }
    setForm(patch)
    setTab('studio')
  }, [binding, setForm])

  const lightboxItems = lightbox ? (lightbox.source === 'results' ? results : gallery.items) : []
  const activeEngine = engines.find((engine) => engine.id === binding?.engine)
  const modelCount = activeEngine?.models?.length || binding?.models?.length || 0
  const galleryCount = galleryLoaded ? String(gallery.total) : '—'
  const sourceLabel = binding?.source === 'capability' ? '模型中心绑定' : binding?.source === 'fallback-engine' ? '自动兜底引擎' : '默认引擎'
  const refreshCurrent = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await (tab === 'studio' ? pullBinding() : pullGallery())
    } finally {
      setRefreshing(false)
    }
  }, [pullBinding, pullGallery, refreshing, tab])

  return (
    <div className="gdr-root">
      <style>{CSS_TEXT}</style>
      <header className="gdr-hero">
        <div className="gdr-identity">
          <span className="gdr-brand-mark"><PanelIcon /></span>
          <div>
            <span className="gdr-kicker">CREATIVE STUDIO · V5.0.21</span>
            <h1>绘梦</h1>
            <p>把提示词、模型与参数收进同一张创作画布。</p>
          </div>
        </div>
        <div className="gdr-summary" aria-label="绘梦概览">
          <div className="gdr-summary-item">
            <span>当前引擎</span>
            <strong>{binding?.engine || '—'}</strong>
            <em>{binding?.model || sourceLabel}</em>
          </div>
          <div className="gdr-summary-item">
            <span>引擎模型</span>
            <strong>{modelCount || '—'}</strong>
            <em>{engines.length ? `${engines.length} 个生图引擎可用` : '正在读取目录'}</em>
          </div>
          <div className="gdr-summary-item">
            <span>本机图库</span>
            <strong>{galleryCount}</strong>
            <em>{galleryLoaded ? '生成结果自动归档' : '进入图库后同步'}</em>
          </div>
        </div>
      </header>
      <div className="gdr-toolbar">
        <div className="gdr-tabs-row">
          <SegmentedTabs
            items={[
              { value: 'home', id: 'gdr-tab-home', panelId: 'gdr-panel-home', label: '首页' },
              { value: 'studio', id: 'gdr-tab-studio', panelId: 'gdr-panel-studio', label: '创作' },
              { value: 'gallery', id: 'gdr-tab-gallery', panelId: 'gdr-panel-gallery', label: '图库' },
            ]}
            value={tab}
            onChange={(id: string) => setTab(id)}
            label="绘梦页签"
          />
          <Button
            size="sm"
            variant="outline"
            icon={<IconRefreshOutlineRegular size={12} className={refreshing ? 'gdr-spin' : undefined} />}
            disabled={refreshing}
            onClick={() => void refreshCurrent()}
          >
            刷新
          </Button>
        </div>
        <div className="gdr-toolbar-meta">
          <div>
            <strong>{tab === 'home' ? '绘梦首页' : tab === 'studio' ? '创作工作台' : '本机图库'}</strong>
            <span>{tab === 'home' ? '从最近画面或一条灵感开始，再进入创作工作台。' : tab === 'studio' ? '引擎、提示词、参数与本次结果同屏完成。' : '浏览、搜索与复用已生成的画面。'}</span>
          </div>
          <span className={`gdr-live${error ? ' is-error' : ''}`}>
            <StateDot state={error ? 'warning' : binding ? 'done' : 'idle'} size={6} />
            {error ? '连接异常' : binding ? '已连接' : '读取中'}
          </span>
        </div>
      </div>
      {error && <div className="gdr-error" role="alert">{error}</div>}
      <div className="gdr-body">
        {tab === 'home' ? (
          <DreamHome
            binding={binding}
            engines={engines}
            items={gallery.items}
            total={gallery.total}
            loaded={galleryLoaded}
            onStudio={() => setTab('studio')}
            onGallery={() => setTab('gallery')}
            onTemplates={() => setTplOpen(true)}
            onOpen={(i) => setLightbox({ source: 'gallery', index: i })}
            onReuse={onReuse}
          />
        ) : tab === 'studio' ? (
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
              if (isComfyBinding(binding)) rpc('listLoras').then((v) => setLoras(v.loras || [])).catch(() => setLoras([]))
            }}
            onOpenTemplates={() => setTplOpen(true)}
          />
        ) : (
          <GalleryTab
            items={gallery.items}
            total={gallery.total}
            loadingMore={galleryMore}
            onLoadMore={() => void pullGallery(true)}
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

function DreamHome({ binding, engines, items, total, loaded, onStudio, onGallery, onTemplates, onOpen, onReuse }: {
  binding: any
  engines: Array<{ id: string; label: string }>
  items: Array<any>
  total: number
  loaded: boolean
  onStudio: () => void
  onGallery: () => void
  onTemplates: () => void
  onOpen: (index: number) => void
  onReuse: (item: any) => void
}) {
  const recent = items.slice(0, 4)
  return (
    <div className="gdr-home">
      <div className="gdr-home-bezel">
        <section className="gdr-home-hero" aria-labelledby="gdr-home-title">
          <div className="gdr-home-copy">
            <span className="gdr-kicker">CREATE FROM HERE</span>
            <h2 id="gdr-home-title">今天想画什么？</h2>
            <p>从空白画布、成熟模板或最近生成的画面继续。模型和参数会在进入创作后保持可调。</p>
            <div className="gdr-home-actions">
              <button type="button" className="gdr-home-primary" onClick={onStudio}>
                <IconSparkleRegular size={14} /><span>从一句话开始</span><i aria-hidden="true">↗</i>
              </button>
              <button type="button" className="gdr-home-secondary" onClick={onTemplates}>浏览模板库</button>
            </div>
          </div>
          <aside className="gdr-home-engine" aria-label="当前生图环境">
            <span><i aria-hidden="true" />READY TO CREATE</span>
            <strong>{binding?.engine || '正在连接引擎'}</strong>
            <p>{binding?.model || '等待模型绑定'}</p>
            <div>
              <span>{engines.length || '—'} 个引擎</span>
              <span>{loaded ? `${total} 张图库` : '同步图库中'}</span>
            </div>
          </aside>
        </section>
      </div>

      <section className="gdr-home-recent" aria-labelledby="gdr-home-recent-title">
        <div className="gdr-home-section-head">
          <div><span>RECENT IMAGES</span><h3 id="gdr-home-recent-title">继续最近的画面</h3></div>
          <button type="button" onClick={onGallery}>查看全部 {total ? `(${total})` : ''} ↗</button>
        </div>
        {!loaded && <div className="gdr-home-skeleton" aria-label="正在读取最近画面"><i /><i /><i /><i /></div>}
        {loaded && recent.length === 0 && (
          <div className="gdr-home-empty">
            <IconSparkleRegular size={20} />
            <div><strong>图库还是空的</strong><span>从上方开始第一张画，生成结果会自动归档。</span></div>
          </div>
        )}
        {recent.length > 0 && (
          <div className="gdr-home-grid">
            {recent.map((item, index) => (
              <article key={item.id}>
                <button type="button" className="gdr-home-image" onClick={() => onOpen(index)} title="查看大图">
                  <img src={assetUrl(item.id, THUMB_WIDTH)} alt={item.prompt || '最近生成的画面'} loading="lazy" />
                </button>
                <div><strong title={item.prompt}>{item.prompt || '未命名画面'}</strong><span>{item.engine || '本地引擎'} · {item.model || '默认模型'}</span></div>
                <button type="button" className="gdr-home-reuse" onClick={() => onReuse(item)} title="复用参数">复用 ↗</button>
              </article>
            ))}
          </div>
        )}
      </section>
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
.gdr-root{
  --gdr-accent:var(--dsw-alias-state-business-primary);
  --gdr-accent-soft:color-mix(in srgb,var(--gdr-accent) 10%,transparent);
  --gdr-line:var(--dsw-alias-border-l2);
  --gdr-line-strong:var(--dsw-alias-border-l4,var(--dsw-alias-border-l2));
  --gdr-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,var(--dsw-alias-bg-base));
  --gdr-panel-2:var(--dsw-alias-bg-layer-2);
  --gdr-muted:var(--dsw-alias-label-tertiary);
  --gdr-ok:var(--dsw-alias-state-success-primary);
  --gdr-warn:var(--dsw-alias-state-warn-primary);
  --gdr-danger:var(--dsw-alias-state-error-primary);
  --gdr-ink:var(--dsw-alias-tooltip-bg);
  --gdr-on-ink:var(--dsw-alias-tooltip-label);
  --gdr-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gdr-mono:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);
  height:100%;width:100%;min-height:0;display:flex;flex-direction:column;gap:${h(10)};
  padding:${h(18)} ${h(20)} ${h(18)};box-sizing:border-box;overflow:hidden;
  background:
    radial-gradient(circle at 8% -12%,color-mix(in srgb,var(--gdr-accent) 9%,transparent),transparent 30%),
    radial-gradient(circle at 100% 0,color-mix(in srgb,var(--gdr-warn) 4%,transparent),transparent 23%),
    var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-primary);font-size:12.5px;
  container-type:inline-size;container-name:gaea-dream;
}
.gdr-root *,.gdr-root *::before,.gdr-root *::after{box-sizing:border-box;}
.gdr-root button,.gdr-root input,.gdr-root select,.gdr-root textarea{font:inherit;}
.gdr-root :is(button,input,select,textarea,[tabindex]):focus-visible{outline:2px solid var(--gdr-accent);outline-offset:2px;}
.gdr-root :is(.gdr-controls,.gdr-canvas,.gdr-gallerywrap,.gdr-tpl-nav-list,.gdr-tpl-grid,.gdr-lightbox-side){scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) transparent;}
.gdr-row{display:flex;}
.gdr-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:${h(9)};}
.gdr-field{min-width:0;display:flex;flex-direction:column;gap:${h(4)};font-size:11.5px;margin-top:${h(8)};}
.gdr-dim{color:var(--gdr-muted);font-size:10.5px;line-height:1.45;}
.gdr-danger{color:var(--gdr-danger);font-size:10.5px;line-height:1.5;}
.gdr-kicker{display:block;color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:8px;letter-spacing:.09em;line-height:1.25;}
.gdr-hero{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:${h(24)};padding:${h(4)} ${h(2)} ${h(14)};border-bottom:.5px solid var(--gdr-line);}
.gdr-identity{min-width:0;display:flex;align-items:center;gap:${h(12)};}
.gdr-brand-mark{width:42px;height:42px;flex:none;display:grid;place-items:center;border:.5px solid color-mix(in srgb,var(--gdr-accent) 34%,var(--gdr-line));border-radius:11px;background:var(--gdr-accent-soft);color:var(--gdr-accent);box-shadow:inset 0 1px 0 var(--gdr-sheen);}
.gdr-identity h1{margin:${h(3)} 0 ${h(1)};font-size:23px;line-height:1.08;letter-spacing:-.035em;}
.gdr-identity p{margin:0;color:var(--dsw-alias-label-secondary);font-size:10.5px;}
.gdr-summary{display:grid;grid-template-columns:repeat(3,minmax(108px,1fr));gap:${h(7)};min-width:${h(356)};}
.gdr-summary-item{min-width:0;padding:${h(9)} ${h(11)};border:.5px solid var(--gdr-line);border-radius:10px;background:var(--gdr-panel);}
.gdr-summary-item:nth-child(1){background:linear-gradient(135deg,color-mix(in srgb,var(--gdr-accent) 7%,var(--gdr-panel)),var(--gdr-panel));}
.gdr-summary-item:nth-child(2){background:linear-gradient(135deg,color-mix(in srgb,var(--gdr-ok) 6%,var(--gdr-panel)),var(--gdr-panel));}
.gdr-summary-item:nth-child(3){background:linear-gradient(135deg,color-mix(in srgb,var(--gdr-warn) 6%,var(--gdr-panel)),var(--gdr-panel));}
.gdr-summary-item span{display:block;color:var(--gdr-muted);font-size:8.5px;}
.gdr-summary-item strong{display:block;max-width:100%;margin-top:${h(3)};overflow:hidden;font-family:var(--gdr-mono);font-size:15px;line-height:1.15;font-variant-numeric:tabular-nums;text-overflow:ellipsis;white-space:nowrap;}
.gdr-summary-item:nth-child(1) strong{color:var(--gdr-accent);font-size:12px;}
.gdr-summary-item em{display:block;margin-top:${h(3)};overflow:hidden;color:var(--gdr-muted);font-size:8px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}
.gdr-toolbar{flex:none;display:flex;flex-direction:column;gap:${h(5)};padding:${h(1)} 0 ${h(2)};}
.gdr-tabs-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:${h(8)};}
.gdr-tabs-row [role="tablist"]{min-width:0;}
.gdr-toolbar-meta{display:flex;align-items:center;justify-content:space-between;gap:${h(10)};padding:${h(1)} ${h(2)} 0;}
.gdr-toolbar-meta>div{min-width:0;display:flex;align-items:baseline;gap:${h(8)};}
.gdr-toolbar-meta strong{font-size:10.5px;}
.gdr-toolbar-meta span{color:var(--gdr-muted);font-size:9px;}
.gdr-live{display:inline-flex;align-items:center;gap:${h(4)};padding:${h(3)} ${h(7)};border:.5px solid var(--gdr-line);border-radius:99px;background:var(--gdr-panel);white-space:nowrap;font-size:8.5px;}
.gdr-live:not(.is-error){color:var(--gdr-ok);}
.gdr-live.is-error{color:var(--gdr-danger);}
.gdr-error{flex:none;display:flex;align-items:center;min-height:30px;padding:${h(6)} ${h(9)};border:.5px solid color-mix(in srgb,var(--gdr-danger) 36%,var(--gdr-line));border-radius:8px;background:color-mix(in srgb,var(--gdr-danger) 7%,var(--gdr-panel));color:var(--gdr-danger);font-size:10px;line-height:1.45;}
.gdr-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;}

/* 首页 */
.gdr-home{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:${h(15)};overflow-y:auto;padding:${h(7)} ${h(2)} ${h(4)};scrollbar-width:thin;}
.gdr-home-hero{flex:none;display:grid;grid-template-columns:minmax(0,1.32fr) minmax(230px,.68fr);align-items:stretch;gap:${h(26)};padding:${h(20)} 0 ${h(18)};border-bottom:.5px solid var(--gdr-line);}
.gdr-home-copy{min-width:0;}
.gdr-home-copy h2{max-width:620px;margin:${h(9)} 0 ${h(8)};font-size:clamp(31px,4.4vw,47px);line-height:1.04;letter-spacing:-.052em;text-wrap:balance;}
.gdr-home-copy p{max-width:590px;margin:0;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.75;}
.gdr-home-actions{display:flex;flex-wrap:wrap;align-items:center;gap:${h(8)};margin-top:${h(20)};}
.gdr-home-primary,.gdr-home-secondary{min-height:39px;display:inline-flex;align-items:center;justify-content:center;gap:${h(7)};padding:0 ${h(13)};border-radius:8px;font-size:10px;font-weight:620;cursor:pointer;transition:transform 160ms ease,border-color 160ms ease,background-color 160ms ease,box-shadow 160ms ease;}
.gdr-home-primary{border:.5px solid var(--gdr-accent);background:var(--gdr-accent);color:var(--gdr-on-ink);}
.gdr-home-primary span{margin-left:${h(7)};}
.gdr-home-primary:hover{transform:translateY(-1px);box-shadow:0 10px 26px color-mix(in srgb,var(--gdr-accent) 20%,transparent);}
.gdr-home-secondary{border:.5px solid var(--gdr-line-strong);background:var(--gdr-panel);color:var(--dsw-alias-label-secondary);}
.gdr-home-secondary:hover{border-color:color-mix(in srgb,var(--gdr-accent) 32%,var(--gdr-line));color:var(--dsw-alias-label-primary);}
.gdr-home-primary:active,.gdr-home-secondary:active{transform:translateY(1px);}
.gdr-home-engine{min-width:0;display:flex;flex-direction:column;justify-content:flex-end;padding-left:${h(19)};border-left:.5px solid var(--gdr-line);}
.gdr-home-engine>span{display:inline-flex;align-items:center;gap:${h(6)};color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:7.5px;letter-spacing:.08em;}
.gdr-home-engine>span i{width:5px;height:5px;border-radius:50%;background:var(--gdr-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gdr-ok) 9%,transparent);}
.gdr-home-engine>strong{margin-top:${h(8)};font-family:var(--gdr-mono);font-size:21px;font-weight:560;letter-spacing:-.04em;}
.gdr-home-engine>p{margin:${h(3)} 0 ${h(12)};color:var(--dsw-alias-label-secondary);font-size:10px;}
.gdr-home-engine>div{display:flex;align-items:center;gap:${h(8)};padding-top:${h(8)};border-top:.5px solid var(--gdr-line);color:var(--gdr-muted);font-size:8.5px;}
.gdr-home-recent{flex:none;padding-bottom:${h(8)};}
.gdr-home-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:${h(12)};margin-bottom:${h(10)};}
.gdr-home-section-head>div{display:grid;gap:${h(2)};}
.gdr-home-section-head span{color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:7px;letter-spacing:.08em;}
.gdr-home-section-head h3{margin:0;font-size:13px;font-weight:650;letter-spacing:-.02em;}
.gdr-home-section-head button{border:0;background:transparent;color:var(--gdr-accent);font-size:8.5px;cursor:pointer;}
.gdr-home-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${h(8)};}
.gdr-home-grid article{position:relative;min-width:0;overflow:hidden;border:.5px solid var(--gdr-line);border-radius:10px;background:var(--gdr-panel);}
.gdr-home-image{display:block;width:100%;aspect-ratio:4/3;padding:0;border:0;overflow:hidden;background:var(--gdr-panel-2);cursor:zoom-in;}
.gdr-home-image img{display:block;width:100%;height:100%;object-fit:cover;transition:transform 220ms ease;}
.gdr-home-grid article:hover .gdr-home-image img{transform:scale(1.025);}
.gdr-home-grid article>div{display:grid;gap:${h(3)};padding:${h(8)} ${h(9)} ${h(16)};}
.gdr-home-grid article>div strong{overflow:hidden;font-size:9px;font-weight:600;text-overflow:ellipsis;white-space:nowrap;}
.gdr-home-grid article>div span{overflow:hidden;color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:7px;text-overflow:ellipsis;white-space:nowrap;}
.gdr-home-reuse{position:absolute;right:${h(7)};bottom:${h(7)};border:.5px solid var(--gdr-line);border-radius:6px;background:color-mix(in srgb,var(--gdr-panel) 90%,transparent);color:var(--gdr-accent);font-size:7.5px;padding:${h(3)} ${h(5)};cursor:pointer;}
.gdr-home-reuse:hover{background:var(--gdr-accent-soft);}
.gdr-home-empty{min-height:150px;display:flex;align-items:center;justify-content:center;gap:${h(10)};border:.5px dashed var(--gdr-line);border-radius:10px;color:var(--gdr-muted);}
.gdr-home-empty>svg{color:var(--gdr-accent);}
.gdr-home-empty>div{display:grid;gap:${h(3)};}
.gdr-home-empty strong{color:var(--dsw-alias-label-primary);font-size:10px;}
.gdr-home-empty span{font-size:8.5px;}
.gdr-home-skeleton{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${h(8)};}
.gdr-home-skeleton i{aspect-ratio:4/3;border:.5px solid var(--gdr-line);border-radius:10px;background:linear-gradient(100deg,var(--gdr-panel),var(--gdr-panel-2),var(--gdr-panel));background-size:220% 100%;animation:gdr-shimmer 1.2s ease-in-out infinite;}

/* Premium studio home */
.gdr-root{
  --gdr-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,var(--dsw-alias-label-primary));
  --gdr-accent-soft:color-mix(in srgb,var(--gdr-accent) 11%,transparent);
  --gdr-line:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);
  --gdr-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);
  --gdr-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 70%,var(--dsw-alias-bg-base));
  --gdr-panel-2:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 72%,var(--dsw-alias-bg-base));
  --gdr-muted:var(--dsw-alias-label-tertiary);
  --gdr-ease:cubic-bezier(.32,.72,0,1);
  background:
    radial-gradient(ellipse at 8% -8%,color-mix(in srgb,var(--gdr-accent) 13%,transparent),transparent 34%),
    radial-gradient(ellipse at 96% 4%,color-mix(in srgb,var(--gdr-warn) 9%,transparent),transparent 29%),
    linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-bg-base) 92%,var(--gdr-warn)),color-mix(in srgb,var(--dsw-alias-bg-base) 96%,var(--gdr-accent)));
}
.gdr-hero{padding:${h(7)} ${h(3)} ${h(15)};}
.gdr-brand-mark{
  width:46px;height:46px;border-radius:15px;
  background:
    radial-gradient(circle at 34% 22%,var(--gdr-sheen),transparent 34%),
    var(--gdr-accent-soft);
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gdr-accent) 22%,transparent),inset 0 1px 1px var(--gdr-sheen),0 18px 38px -30px color-mix(in srgb,var(--gdr-accent) 45%,transparent);
}
.gdr-identity h1{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:29px;font-weight:680;letter-spacing:-.045em;}
.gdr-summary{gap:${h(8)};}
.gdr-summary-item{
  padding:${h(10)} ${h(12)};border:0;border-radius:15px;
  background:linear-gradient(145deg,color-mix(in srgb,var(--gdr-panel) 82%,transparent),color-mix(in srgb,var(--gdr-panel-2) 72%,transparent));
  box-shadow:inset 0 0 0 .5px var(--gdr-line),inset 0 1px 1px var(--gdr-sheen),0 20px 40px -35px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);
}
.gdr-summary-item:nth-child(1){background:linear-gradient(145deg,color-mix(in srgb,var(--gdr-accent) 10%,var(--gdr-panel)),var(--gdr-panel));}
.gdr-tabs-row [role="tablist"]{padding:${h(3)};border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);box-shadow:inset 0 0 0 .5px var(--gdr-line);}
.gdr-home{gap:${h(16)};padding:${h(9)} 0 0;}
.gdr-home-bezel{
  padding:${h(5)};border-radius:30px;
  background:linear-gradient(145deg,var(--gdr-sheen),transparent 44%),color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gdr-line),inset 0 1px 0 var(--gdr-sheen),0 34px 82px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);
}
.gdr-home-hero{
  padding:${h(32)} ${h(35)} ${h(30)};border:0;border-radius:25px;
  background:
    radial-gradient(circle at 86% 12%,color-mix(in srgb,var(--gdr-accent) 16%,transparent),transparent 35%),
    linear-gradient(150deg,color-mix(in srgb,var(--gdr-panel) 92%,var(--dsw-alias-bg-layer-3)),var(--gdr-panel));
  box-shadow:inset 0 0 0 .5px var(--gdr-line),inset 0 1px 1px var(--gdr-sheen);
}
.gdr-home-copy .gdr-kicker{
  width:fit-content;padding:${h(5)} ${h(9)};border-radius:999px;
  background:color-mix(in srgb,var(--gdr-accent) 8%,transparent);
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gdr-accent) 18%,transparent);
  font-size:7px;letter-spacing:.11em;
}
.gdr-home-copy h2{
  margin:${h(18)} 0 ${h(10)};
  font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;
  font-size:clamp(43px,5.2vw,66px);font-weight:690;line-height:.98;letter-spacing:-.068em;
  text-shadow:0 1px 0 var(--gdr-sheen);
}
.gdr-home-copy p{max-width:610px;font-size:11px;line-height:1.8;}
.gdr-home-actions{margin-top:${h(24)};}
.gdr-home-primary,.gdr-home-secondary{min-height:46px;border:0;border-radius:999px;padding:0 ${h(18)};transition:transform 560ms var(--gdr-ease),box-shadow 480ms var(--gdr-ease),background-color 360ms var(--gdr-ease),color 360ms var(--gdr-ease);}
.gdr-home-primary{gap:${h(11)};padding:${h(5)} ${h(6)} ${h(5)} ${h(17)};background:color-mix(in srgb,var(--dsw-alias-label-primary) 92%,var(--gdr-accent));box-shadow:inset 0 1px 0 var(--gdr-sheen),0 16px 32px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 45%,transparent);}
.gdr-home-primary i{width:35px;height:35px;display:grid;place-items:center;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-bg-base) 16%,transparent);font-style:normal;transition:transform 560ms var(--gdr-ease),background-color 360ms var(--gdr-ease);}
.gdr-home-primary:hover{transform:translateY(-2px);box-shadow:0 22px 42px -20px color-mix(in srgb,var(--gdr-accent) 50%,transparent);}
.gdr-home-primary:hover i{transform:translate(2px,-2px) scale(1.04);background:color-mix(in srgb,var(--dsw-alias-bg-base) 24%,transparent);}
.gdr-home-secondary{background:color-mix(in srgb,var(--gdr-panel) 76%,transparent);color:var(--dsw-alias-label-secondary);box-shadow:inset 0 0 0 .5px var(--gdr-line-strong),inset 0 1px 0 var(--gdr-sheen);}
.gdr-home-secondary:hover{transform:translateY(-1px);background:color-mix(in srgb,var(--gdr-accent) 7%,var(--gdr-panel));color:var(--dsw-alias-label-primary);}
.gdr-home-primary:active,.gdr-home-secondary:active{transform:scale(.975);}
.gdr-home-engine{justify-content:center;padding-left:${h(27)};}
.gdr-home-engine>strong{font-family:var(--dsw-font-family-brand,"Montserrat"),var(--gdr-mono);font-size:25px;letter-spacing:-.045em;}
.gdr-home-engine>div{padding-top:${h(12)};}
.gdr-home-section-head{padding:0 ${h(5)};margin-bottom:${h(12)};}
.gdr-home-section-head h3{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:16px;letter-spacing:-.03em;}
.gdr-home-section-head button{height:30px;padding:0 ${h(10)};border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);box-shadow:inset 0 0 0 .5px var(--gdr-line);transition:transform 520ms var(--gdr-ease),background-color 320ms var(--gdr-ease);}
.gdr-home-section-head button:hover{transform:translateY(-1px);background:color-mix(in srgb,var(--gdr-accent) 8%,transparent);}
.gdr-home-grid{gap:${h(10)};padding:0 ${h(3)};}
.gdr-home-grid article{border:0;border-radius:20px;background:color-mix(in srgb,var(--gdr-panel) 82%,transparent);box-shadow:inset 0 0 0 .5px var(--gdr-line),inset 0 1px 1px var(--gdr-sheen),0 22px 48px -38px color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent);transition:transform 600ms var(--gdr-ease),box-shadow 480ms var(--gdr-ease);}
.gdr-home-grid article:hover{transform:translateY(-4px);box-shadow:inset 0 0 0 .5px var(--gdr-line),0 30px 58px -38px color-mix(in srgb,var(--gdr-accent) 32%,transparent);}
.gdr-home-image img{transition:transform 700ms var(--gdr-ease),filter 500ms var(--gdr-ease);}
.gdr-home-grid article:hover .gdr-home-image img{transform:scale(1.035);filter:saturate(1.04);}
.gdr-home-grid article>div{padding:${h(10)} ${h(11)} ${h(18)};}
.gdr-home-grid article>div strong{font-size:10px;}
.gdr-home-reuse{border:0;border-radius:999px;background:color-mix(in srgb,var(--gdr-panel) 92%,transparent);box-shadow:inset 0 0 0 .5px var(--gdr-line);}
.gdr-select{width:100%;height:32px;min-width:0;border:.5px solid var(--gdr-line-strong);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:10.5px;}
.gdr-select:hover{border-color:color-mix(in srgb,var(--gdr-accent) 25%,var(--gdr-line-strong));}
.gdr-input{min-width:0;font-size:10.5px;}
.gdr-textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:132px;border:.5px solid var(--gdr-line-strong);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:${h(9)} ${h(10)};font-size:11.5px;line-height:1.65;font-family:inherit;}
.gdr-textarea::placeholder{color:var(--gdr-muted);}
.gdr-textarea:focus{outline:none;border-color:color-mix(in srgb,var(--gdr-accent) 55%,var(--gdr-line-strong));box-shadow:0 0 0 3px color-mix(in srgb,var(--gdr-accent) 9%,transparent);}
.gdr-mini{flex:none;border:.5px solid var(--gdr-line);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:9.5px;padding:${h(2)} ${h(6)};cursor:pointer;}
.gdr-mini:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gdr-accent) 7%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--gdr-accent) 24%,var(--gdr-line));}
.gdr-mini-danger:hover{color:var(--gdr-danger);border-color:color-mix(in srgb,var(--gdr-danger) 45%,var(--gdr-line));background:color-mix(in srgb,var(--gdr-danger) 7%,var(--dsw-alias-bg-base));}
.gdr-text-button{border:0;background:transparent;color:var(--gdr-accent);font-size:10px;cursor:pointer;padding:${h(4)} ${h(6)};}
.gdr-text-button:hover{text-decoration:underline;}

/* 创作工作台 */
.gdr-studio{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(320px,380px) minmax(0,1fr);gap:${h(12)};}
.gdr-controls{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(9)};padding-right:${h(2)};}
.gdr-card{min-width:0;padding:${h(12)};border:.5px solid var(--gdr-line);border-radius:12px;background:var(--gdr-panel);transition:border-color 160ms ease,background-color 160ms ease;}
.gdr-card:hover{border-color:color-mix(in srgb,var(--gdr-accent) 18%,var(--gdr-line));}
.gdr-engine-card{background:linear-gradient(145deg,color-mix(in srgb,var(--gdr-accent) 6%,var(--gdr-panel)),var(--gdr-panel) 54%);}
.gdr-prompt-card{background:linear-gradient(155deg,var(--gdr-panel),color-mix(in srgb,var(--gdr-warn) 3%,var(--gdr-panel)));}
.gdr-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(8)};}
.gdr-card-head>div{min-width:0;}
.gdr-card-head strong{display:block;margin-top:${h(2)};font-size:11.5px;line-height:1.25;}
.gdr-template-button{flex:none;border:.5px solid color-mix(in srgb,var(--gdr-accent) 30%,var(--gdr-line));border-radius:7px;background:var(--gdr-accent-soft);color:var(--gdr-accent);font-size:9.5px;padding:${h(4)} ${h(8)};cursor:pointer;}
.gdr-template-button:hover{background:color-mix(in srgb,var(--gdr-accent) 15%,transparent);}
.gdr-prompt-foot{display:flex;align-items:center;justify-content:space-between;gap:${h(8)};margin-top:${h(4)};color:var(--gdr-muted);font-size:8.5px;}
.gdr-subhead{display:flex;align-items:center;justify-content:space-between;margin-top:${h(11)};padding-top:${h(9)};border-top:.5px solid var(--gdr-line);color:var(--dsw-alias-label-secondary);font-size:9.5px;}
.gdr-subhead span:last-child{color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:8px;}
.gdr-mode-row{display:flex;align-items:center;gap:${h(8)};margin-top:${h(9)};}
.gdr-mode-row>.gdr-dim{flex:none;}
.gdr-advanced{margin-top:${h(9)};border:.5px solid var(--gdr-line);border-radius:9px;background:var(--dsw-alias-bg-base);}
.gdr-advanced>summary{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:${h(7)};padding:${h(7)} ${h(8)};list-style:none;cursor:pointer;user-select:none;}
.gdr-advanced>summary::-webkit-details-marker{display:none;}
.gdr-advanced>summary:focus-visible{outline:2px solid var(--gdr-accent);outline-offset:2px;}
.gdr-advanced-title{color:var(--dsw-alias-label-secondary);font-size:9.5px;font-weight:600;white-space:nowrap;}
.gdr-advanced-meta{min-width:0;overflow:hidden;color:var(--gdr-muted);font-size:8px;text-overflow:ellipsis;white-space:nowrap;}
.gdr-advanced-chevron{width:6px;height:6px;margin:0 ${h(2)} ${h(2)} 0;border-right:1px solid var(--gdr-muted);border-bottom:1px solid var(--gdr-muted);transform:rotate(45deg);transition:transform 160ms ease;}
.gdr-advanced[open]>summary{border-bottom:.5px solid var(--gdr-line);}
.gdr-advanced[open] .gdr-advanced-chevron{margin-bottom:${h(-2)};transform:rotate(225deg);}
.gdr-advanced-body{padding:0 ${h(8)} ${h(7)};background:color-mix(in srgb,var(--gdr-panel) 48%,transparent);}
.gdr-multiselect{position:relative;margin-top:${h(4)};}
.gdr-multiselect-trigger{width:100%;min-height:38px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:${h(8)};padding:${h(6)} ${h(9)};border:.5px solid var(--gdr-line-strong);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;}
.gdr-multiselect-trigger:hover:not(:disabled){border-color:color-mix(in srgb,var(--gdr-accent) 38%,var(--gdr-line-strong));background:color-mix(in srgb,var(--gdr-accent) 3%,var(--dsw-alias-bg-base));}
.gdr-multiselect-trigger:disabled{cursor:default;opacity:.58;}
.gdr-multiselect-copy{min-width:0;display:flex;flex-direction:column;gap:${h(1)};}
.gdr-multiselect-copy strong{min-width:0;overflow:hidden;font-size:10.5px;font-weight:600;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gdr-multiselect-copy small{overflow:hidden;color:var(--gdr-muted);font-size:8px;line-height:1.3;text-overflow:ellipsis;white-space:nowrap;}
.gdr-multiselect-chevron{width:7px;height:7px;margin:0 ${h(2)} ${h(2)} 0;border-right:1px solid var(--gdr-muted);border-bottom:1px solid var(--gdr-muted);transform:rotate(45deg);transition:transform 160ms ease;}
.gdr-multiselect.is-open .gdr-multiselect-chevron{transform:rotate(225deg);margin-bottom:${h(-2)};}
.gdr-multiselect-panel{position:absolute;top:calc(100% + ${h(5)});left:0;right:0;z-index:40;display:flex;flex-direction:column;max-height:272px;overflow:hidden;border:.5px solid var(--gdr-line-strong);border-radius:9px;background:var(--gdr-panel);box-shadow:0 16px 42px color-mix(in srgb,var(--gdr-ink) 22%,transparent);}
.gdr-multiselect.is-up .gdr-multiselect-panel{top:auto;bottom:calc(100% + ${h(5)});}
.gdr-multiselect-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:${h(8)};padding:${h(7)} ${h(9)};border-bottom:.5px solid var(--gdr-line);background:color-mix(in srgb,var(--gdr-accent) 5%,var(--gdr-panel));color:var(--gdr-muted);font-size:8.5px;}
.gdr-multiselect-head button{border:0;background:transparent;color:var(--gdr-accent);font-size:8.5px;cursor:pointer;padding:${h(1)} ${h(2)};}
.gdr-multiselect-head button:disabled{color:var(--gdr-muted);cursor:default;opacity:.55;}
.gdr-multiselect-list{min-height:0;overflow-y:auto;padding:${h(4)};scrollbar-width:thin;}
.gdr-lora-option{width:100%;min-width:0;align-items:flex-start;gap:${h(6)};padding:${h(6)} ${h(7)};border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.4;cursor:pointer;}
.gdr-lora-option:hover{background:color-mix(in srgb,var(--gdr-accent) 7%,transparent);color:var(--dsw-alias-label-primary);}
.gdr-lora-option>span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gdr-mode{border:.5px solid var(--gdr-line);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);border-radius:7px;font-size:10px;padding:${h(4)} ${h(10)};cursor:pointer;}
.gdr-mode:hover{border-color:color-mix(in srgb,var(--gdr-accent) 24%,var(--gdr-line));}
.gdr-mode.is-active{color:var(--gdr-accent);border-color:color-mix(in srgb,var(--gdr-accent) 50%,var(--gdr-line));background:var(--gdr-accent-soft);}
.gdr-file{font-size:10px;color:var(--dsw-alias-label-secondary);}
.gdr-init-thumb{width:64px;height:64px;object-fit:cover;border-radius:8px;border:.5px solid var(--gdr-line);}
.gdr-progress{height:5px;border-radius:3px;overflow:hidden;background:var(--gdr-panel-2);}
.gdr-progress-fill{height:100%;border-radius:3px;background:linear-gradient(90deg,var(--gdr-accent),color-mix(in srgb,var(--gdr-accent) 62%,var(--gdr-ok)));transition:width .6s ease;}
.gdr-generate-row{display:flex;flex-direction:column;gap:${h(5)};margin-top:${h(11)};}
.gdr-generate-row>button{width:100%;}
.gdr-canvas{min-height:0;overflow-y:auto;border:.5px solid var(--gdr-line);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 90%,var(--dsw-alias-bg-base));}
.gdr-canvas-head{position:sticky;top:0;z-index:8;display:flex;align-items:center;justify-content:space-between;gap:${h(10)};padding:${h(10)} ${h(13)};border-bottom:.5px solid var(--gdr-line);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,transparent);backdrop-filter:blur(8px);}
.gdr-canvas-head>div{min-width:0;}
.gdr-canvas-head strong{display:block;margin-top:${h(2)};font-size:11.5px;}
.gdr-count{display:inline-flex;align-items:center;min-height:22px;padding:0 ${h(7)};border-radius:99px;background:var(--gdr-accent-soft);color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:8.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gdr-empty{flex:1 1 auto;min-height:238px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${h(7)};padding:${h(26)};color:var(--gdr-muted);text-align:center;}
.gdr-empty-art{width:52px;height:52px;display:grid;place-items:center;border:.5px solid color-mix(in srgb,var(--gdr-accent) 25%,var(--gdr-line));border-radius:15px;background:var(--gdr-accent-soft);color:var(--gdr-accent);}
.gdr-empty strong{font-size:12.5px;color:var(--dsw-alias-label-primary);}
.gdr-empty p{max-width:420px;margin:0;color:var(--gdr-muted);font-size:10px;line-height:1.65;}
.gdr-empty>span:last-child{font-size:9px;}
.gdr-empty.is-generating{background:radial-gradient(circle at 50% 35%,var(--gdr-accent-soft),transparent 42%);}
.gdr-prompt-starters{width:min(620px,100%);display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin-top:${h(15)};border:.5px solid var(--gdr-line);background:var(--gdr-line);text-align:left;}
.gdr-prompt-starters button{min-width:0;min-height:80px;display:grid;grid-template-columns:22px minmax(0,1fr) 14px;align-items:start;gap:${h(7)};padding:${h(11)};border:0;background:color-mix(in srgb,var(--gdr-panel) 92%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color 160ms ease,color 160ms ease;}
.gdr-prompt-starters button:hover{background:color-mix(in srgb,var(--gdr-accent) 7%,var(--gdr-panel));color:var(--dsw-alias-label-primary);}
.gdr-prompt-starters button:active{transform:translateY(1px);}
.gdr-prompt-starters span{color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:7.5px;line-height:1.5;}
.gdr-prompt-starters strong{font-size:9.5px;font-weight:520;line-height:1.65;text-wrap:pretty;}
.gdr-prompt-starters i{color:var(--gdr-muted);font-size:10px;font-style:normal;transition:transform 160ms ease,color 160ms ease;}
.gdr-prompt-starters button:hover i{color:var(--gdr-accent);transform:translate(1px,-1px);}
.gdr-progress.is-stage{width:min(300px,72%);margin-top:${h(2)};}
.gdr-result-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));align-items:start;gap:${h(9)};padding:${h(12)};}
.gdr-card:not(.gdr-engine-card):not(.gdr-prompt-card){padding:0;overflow:hidden;background:var(--gdr-panel-2);}
.gdr-card-open{position:relative;display:block;width:100%;aspect-ratio:1/1;border:0;padding:0;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gdr-panel-2));cursor:zoom-in;}
.gdr-card-img{display:block;width:100%;height:100%;object-fit:cover;transition:transform 240ms ease,filter 240ms ease;}
.gdr-card-view{position:absolute;right:${h(8)};bottom:${h(8)};opacity:0;transform:translateY(4px);padding:${h(4)} ${h(7)};border-radius:6px;background:color-mix(in srgb,var(--gdr-ink) 62%,transparent);color:var(--gdr-on-ink);font-size:8.5px;transition:opacity 160ms ease,transform 160ms ease;}
.gdr-card:hover .gdr-card-img{transform:scale(1.018);filter:saturate(1.04);}
.gdr-card:hover .gdr-card-view,.gdr-card-open:focus-visible .gdr-card-view{opacity:1;transform:translateY(0);}
.gdr-card-bar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:${h(6)};padding:${h(7)} ${h(8)} ${h(7)} ${h(9)};border-top:.5px solid var(--gdr-line);}
.gdr-card-copy{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gdr-card-title{min-width:0;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gdr-card-meta{overflow:hidden;color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:7.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gdr-card-actions{display:flex;align-items:center;gap:${h(3)};}
.gdr-icon-button{width:24px;height:24px;flex:none;display:grid;place-items:center;border:.5px solid transparent;border-radius:6px;background:transparent;color:var(--gdr-muted);cursor:pointer;}
.gdr-icon-button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gdr-line);background:var(--dsw-alias-bg-base);}
.gdr-icon-button.is-danger:hover{color:var(--gdr-danger);border-color:color-mix(in srgb,var(--gdr-danger) 35%,var(--gdr-line));background:color-mix(in srgb,var(--gdr-danger) 7%,var(--dsw-alias-bg-base));}

/* 图库 */
.gdr-gallerywrap{flex:1 1 auto;min-height:0;overflow-y:auto;padding-right:${h(2)};}
.gdr-gallery-tools{position:sticky;top:0;z-index:9;display:grid;grid-template-columns:minmax(220px,1fr) 178px auto;align-items:center;gap:${h(7)};padding:${h(9)} 0;background:color-mix(in srgb,var(--dsw-alias-bg-base) 90%,transparent);backdrop-filter:blur(9px);}
.gdr-searchbox{min-width:0;height:34px;display:flex;align-items:center;gap:${h(6)};padding:0 ${h(9)};border:.5px solid var(--gdr-line-strong);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--gdr-muted);}
.gdr-searchbox:focus-within{border-color:color-mix(in srgb,var(--gdr-accent) 50%,var(--gdr-line-strong));box-shadow:0 0 0 3px color-mix(in srgb,var(--gdr-accent) 8%,transparent);}
.gdr-searchbox input{min-width:0;flex:1;height:100%;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:10px;}
.gdr-searchbox input::placeholder{color:var(--gdr-muted);}
.gdr-searchbox button{flex:none;border:0;background:transparent;color:var(--gdr-accent);font-size:8.5px;cursor:pointer;padding:${h(2)};}
.gdr-engine-filter{min-width:0;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:${h(6)};}
.gdr-engine-filter>span{color:var(--gdr-muted);font-size:8.5px;}
.gdr-engine-filter .gdr-select{height:34px;}
.gdr-filter-count{min-width:44px;color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:8.5px;text-align:right;font-variant-numeric:tabular-nums;}
.gdr-gallery-more{grid-column:1/-1;display:flex;justify-content:center;padding:${h(12)} 0;}
.gdr-gallery-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));align-items:start;gap:${h(9)};padding-bottom:${h(4)};}
.gdr-gallery-empty{min-height:300px;margin-top:${h(8)};border:.5px dashed var(--gdr-line);border-radius:12px;background:color-mix(in srgb,var(--gdr-panel) 58%,transparent);}

/* 模板库 */
.gdr-tpl{width:min(1180px,96vw);height:min(840px,92vh);display:flex;flex-direction:column;gap:${h(10)};padding:${h(16)};border:.5px solid var(--gdr-line-strong);border-radius:14px;background:var(--gdr-panel);box-shadow:0 24px 80px color-mix(in srgb,var(--gdr-ink) 35%,transparent);}
.gdr-modal-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:${h(14)};}
.gdr-modal-title{min-width:0;display:flex;align-items:center;gap:${h(10)};}
.gdr-modal-title>div{min-width:0;}
.gdr-tpl-mark{width:40px;height:40px;flex:none;display:grid;place-items:center;border:.5px solid color-mix(in srgb,var(--gdr-accent) 30%,var(--gdr-line));border-radius:10px;background:var(--gdr-accent-soft);color:var(--gdr-accent);}
.gdr-modal-head strong{display:block;margin-top:${h(2)};font-size:16px;line-height:1.15;}
.gdr-modal-head p{margin:${h(3)} 0 0;color:var(--gdr-muted);font-size:9px;}
.gdr-modal-actions{display:flex;align-items:center;gap:${h(7)};flex:none;}
.gdr-tpl-total{padding:${h(3)} ${h(7)};border:.5px solid var(--gdr-line);border-radius:99px;background:var(--dsw-alias-bg-base);color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:8.5px;white-space:nowrap;}
.gdr-tpl-shell{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:210px minmax(0,1fr);gap:${h(9)};}
.gdr-tpl-nav{min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gdr-line);border-radius:10px;background:var(--dsw-alias-bg-base);}
.gdr-tpl-nav-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:${h(8)};padding:${h(9)} ${h(10)};border-bottom:.5px solid var(--gdr-line);color:var(--gdr-muted);font-size:8.5px;}
.gdr-tpl-nav-head strong{color:var(--dsw-alias-label-secondary);font-size:9.5px;}
.gdr-tpl-nav-list{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(2)};padding:${h(5)};scrollbar-width:thin;}
.gdr-tpl-nav-item{width:100%;min-height:30px;display:flex;align-items:center;justify-content:space-between;gap:${h(8)};padding:0 ${h(8)};border:.5px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:9.5px;text-align:left;cursor:pointer;}
.gdr-tpl-nav-item:hover{background:color-mix(in srgb,var(--gdr-accent) 5%,transparent);color:var(--dsw-alias-label-primary);}
.gdr-tpl-nav-item.is-active{border-color:color-mix(in srgb,var(--gdr-accent) 24%,var(--gdr-line));background:var(--gdr-accent-soft);color:var(--gdr-accent);}
.gdr-tpl-nav-item span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-nav-item small{flex:none;color:var(--gdr-muted);font-family:var(--gdr-mono);font-size:7.5px;font-variant-numeric:tabular-nums;}
.gdr-tpl-nav-item.is-active small{color:var(--gdr-accent);}
.gdr-tpl-main{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gdr-line);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 84%,var(--dsw-alias-bg-base));}
.gdr-tpl-main-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:${h(12)};padding:${h(9)} ${h(11)};border-bottom:.5px solid var(--gdr-line);background:linear-gradient(110deg,var(--gdr-accent-soft),transparent);}
.gdr-tpl-main-head>div{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gdr-tpl-main-head strong{font-size:11.5px;}
.gdr-tpl-main-head span{color:var(--gdr-muted);font-size:8.5px;}
.gdr-tpl-search{width:min(390px,52%);height:32px;}
.gdr-tpl-grid{flex:1 1 auto;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:${h(8)};padding:${h(9)};scrollbar-width:thin;}
.gdr-tpl-card{min-width:0;display:flex;flex-direction:column;gap:${h(6)};padding:${h(9)} ${h(10)};border:.5px solid var(--gdr-line);border-radius:9px;background:var(--dsw-alias-bg-base);transition:border-color 160ms ease,background-color 160ms ease,transform 160ms ease;}
.gdr-tpl-card:hover{border-color:color-mix(in srgb,var(--gdr-accent) 24%,var(--gdr-line));background:color-mix(in srgb,var(--gdr-accent) 3%,var(--dsw-alias-bg-base));}
.gdr-tpl-card.is-custom{border-color:color-mix(in srgb,var(--gdr-warn) 24%,var(--gdr-line));background:color-mix(in srgb,var(--gdr-warn) 3%,var(--dsw-alias-bg-base));}
.gdr-tpl-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(7)};}
.gdr-tpl-card-title{min-width:0;display:flex;align-items:center;gap:${h(7)};}
.gdr-tpl-card-title>div{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gdr-tpl-icon{width:26px;height:26px;flex:none;display:grid;place-items:center;border:.5px solid var(--gdr-line);border-radius:7px;background:var(--gdr-panel-2);font-size:13px;}
.gdr-tpl-card-title strong{overflow:hidden;font-size:10.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-card-title span{overflow:hidden;color:var(--gdr-muted);font-size:8px;line-height:1.3;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-size{flex:none;padding:${h(2)} ${h(5)};border-radius:5px;background:var(--gdr-accent-soft);color:var(--gdr-accent);font-family:var(--gdr-mono);font-size:7.5px;}
.gdr-tpl-desc{min-height:${h(26)};margin:0;color:var(--dsw-alias-label-secondary);font-size:9px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.gdr-tpl-prompt{padding:${h(6)} ${h(7)};border-radius:7px;background:var(--gdr-panel-2);color:var(--dsw-alias-label-secondary);font-size:9px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.gdr-tpl-negative{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;gap:${h(5)};color:var(--gdr-muted);font-size:8px;}
.gdr-tpl-negative span{color:var(--gdr-danger);font-family:var(--gdr-mono);font-size:7px;}
.gdr-tpl-negative em{min-width:0;overflow:hidden;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-card-foot{display:flex;align-items:center;justify-content:space-between;gap:${h(8)};margin-top:auto;padding-top:${h(2)};}
.gdr-tpl-tags{min-width:0;display:flex;align-items:center;gap:${h(3)};overflow:hidden;}
.gdr-tpl-tags small{max-width:84px;overflow:hidden;padding:${h(1)} ${h(4)};border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gdr-muted);font-size:7px;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-card-actions{flex:none;display:flex;align-items:center;gap:${h(4)};}
.gdr-tpl-apply{height:25px;padding:0 ${h(8)};border:.5px solid color-mix(in srgb,var(--gdr-accent) 38%,var(--gdr-line));border-radius:6px;background:var(--gdr-accent-soft);color:var(--gdr-accent);font-size:8.5px;cursor:pointer;}
.gdr-tpl-apply:hover{background:color-mix(in srgb,var(--gdr-accent) 15%,transparent);}
.gdr-tpl-empty{grid-column:1/-1;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${h(6)};padding:${h(24)};border:.5px dashed var(--gdr-line);border-radius:10px;text-align:center;}
.gdr-tpl-empty>span{width:44px;height:44px;display:grid;place-items:center;border:.5px solid var(--gdr-line);border-radius:12px;background:var(--gdr-panel-2);color:var(--gdr-muted);}
.gdr-tpl-empty strong{font-size:11px;}
.gdr-tpl-empty p{max-width:320px;margin:0;color:var(--gdr-muted);font-size:9px;line-height:1.5;}
.gdr-tpl-save{flex:none;display:grid;grid-template-columns:minmax(190px,250px) minmax(0,1fr);align-items:center;gap:${h(12)};padding-top:${h(9)};border-top:.5px solid var(--gdr-line);}
.gdr-tpl-save-copy{min-width:0;display:flex;flex-direction:column;gap:${h(1)};}
.gdr-tpl-save-copy strong{font-size:9.5px;line-height:1.35;}
.gdr-tpl-save-copy>span:last-child{overflow:hidden;color:var(--gdr-muted);font-size:8px;line-height:1.4;text-overflow:ellipsis;white-space:nowrap;}
.gdr-tpl-save-row{display:grid;grid-template-columns:150px minmax(0,1fr) auto;align-items:center;gap:${h(6)};}

/* 灯箱 */
.gdr-lightbox{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:${h(22)};background:var(--dsw-alias-bg-mask-3);backdrop-filter:blur(7px);}
.gdr-lightbox-inner{display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:${h(12)};width:100%;max-width:min(1320px,95vw);max-height:92vh;}
.gdr-lightbox-img{min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:12px;background:color-mix(in srgb,var(--gdr-ink) 28%,var(--gdr-panel));}
.gdr-lightbox-img img{display:block;max-width:100%;max-height:92vh;object-fit:contain;border-radius:10px;}
.gdr-lightbox-side{display:flex;flex-direction:column;gap:${h(10)};min-height:0;overflow-y:auto;padding:${h(14)};border:.5px solid var(--gdr-line);border-radius:12px;background:var(--gdr-panel);}
.gdr-meta{display:flex;flex-direction:column;gap:${h(3)};padding:${h(10)};border:.5px solid var(--gdr-line);border-radius:9px;background:var(--gdr-panel-2);}
.gdr-meta-text{font-size:10.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);word-break:break-word;}
.gdr-lightbox-side .gdr-row{gap:${h(6)};flex-wrap:wrap;}
.gdr-lightbox-side .gdr-row:last-child{margin-top:auto;flex-wrap:nowrap;}
.gdr-spin{animation:gdr-spin .9s linear infinite;}
@keyframes gdr-spin{to{transform:rotate(360deg);}}
.gdr-root :is(button,.gdr-card,.gdr-summary-item,.gdr-tpl-card,.gdr-tpl-nav-item,.gdr-mode){transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,opacity 160ms ease,transform 160ms ease;}
.gdr-root button:active:not(:disabled){transform:translateY(1px);}

@container gaea-dream (max-width:1040px){
  .gdr-hero{align-items:flex-start;flex-direction:column;gap:${h(10)};}
  .gdr-summary{width:100%;min-width:0;}
  .gdr-studio{grid-template-columns:minmax(300px,350px) minmax(0,1fr);}
}
@container gaea-dream (max-width:860px){
  .gdr-root{padding:${h(14)} ${h(14)} ${h(16)};}
  .gdr-studio{grid-template-columns:1fr;grid-template-rows:minmax(0,.92fr) minmax(0,1.08fr);}
  .gdr-home-hero{grid-template-columns:1fr;gap:${h(16)};}
  .gdr-home-engine{padding:${h(14)} 0 0;border-top:.5px solid var(--gdr-line);border-left:0;}
  .gdr-home-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
  .gdr-home-skeleton{grid-template-columns:repeat(2,minmax(0,1fr));}
  .gdr-result-grid{grid-template-columns:repeat(auto-fit,minmax(190px,1fr));}
  .gdr-lightbox-inner{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;}
  .gdr-lightbox-img img{max-height:56vh;}
  .gdr-lightbox-side{max-height:30vh;}
  .gdr-tpl{width:96vw;height:min(820px,92vh);}
  .gdr-tpl-shell{grid-template-columns:180px minmax(0,1fr);}
}
@container gaea-dream (max-width:680px){
  .gdr-root{gap:${h(8)};padding:${h(12)} ${h(12)} ${h(14)};}
  .gdr-brand-mark{width:38px;height:38px;border-radius:9px;}
  .gdr-identity h1{font-size:21px;}
  .gdr-summary{grid-template-columns:repeat(3,minmax(0,1fr));}
  .gdr-summary-item{padding:${h(8)};}
  .gdr-summary-item strong{font-size:13px;}
  .gdr-summary-item:nth-child(1) strong{font-size:10.5px;}
  .gdr-toolbar-meta>div span{display:none;}
  .gdr-home{padding-inline:0;}
  .gdr-home-copy h2{font-size:clamp(30px,8vw,40px);}
  .gdr-home-actions{align-items:stretch;}
  .gdr-home-primary,.gdr-home-secondary{flex:1 1 180px;}
  .gdr-gallery-tools{grid-template-columns:minmax(0,1fr) 148px;}
  .gdr-filter-count{display:none;}
  .gdr-gallery-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));}
  .gdr-tpl{gap:${h(8)};padding:${h(12)};}
  .gdr-tpl-mark{width:34px;height:34px;border-radius:8px;}
  .gdr-modal-head p,.gdr-tpl-total{display:none;}
  .gdr-tpl-shell{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);}
  .gdr-tpl-nav{max-height:106px;}
  .gdr-tpl-nav-head{padding:${h(6)} ${h(8)};}
  .gdr-tpl-nav-list{flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:${h(4)};}
  .gdr-tpl-nav-item{width:auto;min-width:128px;flex:none;}
  .gdr-tpl-main-head{align-items:stretch;flex-direction:column;gap:${h(6)};}
  .gdr-tpl-search{width:100%;}
  .gdr-tpl-grid{grid-template-columns:1fr;}
  .gdr-tpl-save{grid-template-columns:1fr;gap:${h(6)};}
  .gdr-tpl-save-row{grid-template-columns:1fr auto;}
  .gdr-tpl-save-row .gdr-input:first-child{grid-column:1/-1;}
}
@container gaea-dream (max-width:520px){
  .gdr-identity p{display:none;}
  .gdr-summary{display:flex;overflow-x:auto;padding-bottom:${h(2)};}
  .gdr-summary-item{min-width:142px;flex:1;}
  .gdr-home-grid,.gdr-home-skeleton{grid-template-columns:1fr 1fr;gap:${h(6)};}
  .gdr-home-grid article>div{padding-right:${h(7)};}
  .gdr-home-reuse{display:none;}
  .gdr-prompt-starters{grid-template-columns:1fr;}
  .gdr-toolbar-meta{display:none;}
  .gdr-grid2{grid-template-columns:1fr;}
  .gdr-result-grid>.gdr-card{padding:0;}
  .gdr-result-grid{padding:${h(9)};grid-template-columns:1fr;}
  .gdr-gallery-tools{grid-template-columns:1fr;}
  .gdr-engine-filter{grid-template-columns:auto minmax(0,1fr);}
  .gdr-gallery-grid{grid-template-columns:1fr 1fr;gap:${h(7)};}
  .gdr-gallery-grid .gdr-card-bar{grid-template-columns:1fr;}
  .gdr-gallery-grid .gdr-card-actions{justify-content:flex-end;}
  .gdr-lightbox{padding:${h(10)};}
  .gdr-lightbox-side{max-height:38vh;}
  .gdr-tpl{width:96vw;height:94vh;padding:${h(10)};}
  .gdr-tpl-mark{display:none;}
  .gdr-tpl-card-title strong{font-size:10px;}
  .gdr-tpl-desc{min-height:0;}
  .gdr-tpl-save-copy>span:last-child{white-space:normal;}
  .gdr-tpl-save-row{grid-template-columns:1fr;}
}
@media (max-height:720px){
  .gdr-root{gap:${h(7)};padding-top:${h(11)};padding-bottom:${h(12)};}
  .gdr-hero{padding-bottom:${h(8)};}
  .gdr-brand-mark{width:36px;height:36px;}
  .gdr-identity h1{font-size:20px;}
  .gdr-identity p,.gdr-summary-item em{display:none;}
  .gdr-summary-item{padding:${h(7)} ${h(9)};}
  .gdr-toolbar-meta{padding-top:0;}
}
@media (prefers-reduced-motion:reduce){
  .gdr-root *,.gdr-root *::before,.gdr-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}

/* Simple agent workspace home */
.gdr-root{
  background:var(--dsw-alias-bg-base);
  gap:${h(10)};
  padding:${h(20)} ${h(22)} ${h(20)};
}
.gdr-hero{padding:0 0 ${h(12)};align-items:center;}
.gdr-brand-mark{width:36px;height:36px;border-radius:9px;background:var(--gdr-accent-soft);box-shadow:inset 0 0 0 .5px var(--gdr-line);}
.gdr-identity h1{font-family:var(--dsw-font-family,"PingFang SC",sans-serif);font-size:23px;font-weight:650;letter-spacing:-.03em;}
.gdr-summary{display:flex;min-width:0;gap:${h(14)};overflow:visible;}
.gdr-summary-item{padding:0;border:0;border-radius:0;background:transparent!important;box-shadow:none;}
.gdr-summary-item span{font-size:8px;}
.gdr-summary-item strong{margin-top:2px;font-size:12px;}
.gdr-summary-item:nth-child(1) strong{font-size:12px;}
.gdr-summary-item em{display:none;}
.gdr-tabs-row [role="tablist"]{padding:2px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);box-shadow:none;}
.gdr-home{gap:${h(22)};padding:${h(4)} 0 0;}
.gdr-home-bezel{padding:0;border-radius:0;background:transparent;box-shadow:none;}
.gdr-home-hero{grid-template-columns:minmax(0,1fr) 240px;gap:${h(32)};padding:${h(20)} 0 ${h(24)};border:0;border-bottom:.5px solid var(--gdr-line);border-radius:0;background:transparent;box-shadow:none;}
.gdr-home-copy .gdr-kicker{display:none;}
.gdr-home-copy h2{margin:0;font-family:var(--dsw-font-family,"PingFang SC",sans-serif);font-size:clamp(25px,3vw,31px);font-weight:650;line-height:1.2;letter-spacing:-.035em;text-shadow:none;}
.gdr-home-copy p{margin-top:10px;font-size:11px;line-height:1.7;}
.gdr-home-actions{margin-top:${h(17)};}
.gdr-home-primary,.gdr-home-secondary{min-height:36px;border-radius:8px;padding:0 ${h(13)};box-shadow:none;}
.gdr-home-primary{gap:${h(7)};padding:0 ${h(13)};background:var(--dsw-alias-label-primary);color:var(--dsw-alias-label-primary-inverted);box-shadow:none;}
.gdr-home-primary span{display:inline;}
.gdr-home-primary i{width:auto;height:auto;display:inline;border-radius:0;background:transparent;font-size:10px;}
.gdr-home-primary:hover{transform:translateY(-1px);box-shadow:none;}
.gdr-home-primary:hover i{transform:none;background:transparent;}
.gdr-home-secondary{border:.5px solid var(--gdr-line-strong);background:transparent;}
.gdr-home-engine{justify-content:flex-end;padding:0 0 0 ${h(20)};border-left:.5px solid var(--gdr-line);}
.gdr-home-engine>strong{font-size:18px;font-weight:600;}
.gdr-home-engine>p{margin-bottom:${h(8)};}
.gdr-home-engine>div{padding-top:${h(7)};}
.gdr-home-section-head{padding:0;margin-bottom:${h(9)};}
.gdr-home-section-head h3{font-size:13px;font-weight:600;letter-spacing:-.015em;}
.gdr-home-section-head button{height:auto;padding:0;background:transparent;box-shadow:none;color:var(--gsh-accent,var(--gdr-accent));}
.gdr-home-grid{gap:${h(8)};padding:0;}
.gdr-home-grid article{border:.5px solid var(--gdr-line);border-radius:8px;background:transparent;box-shadow:none;}
.gdr-home-grid article:hover{transform:translateY(-2px);box-shadow:none;}
.gdr-home-grid article>div{padding:${h(8)} ${h(9)} ${h(16)};}
.gdr-home-reuse{border:0;border-radius:6px;background:color-mix(in srgb,var(--gdr-panel) 92%,transparent);box-shadow:none;}
@container gaea-dream (max-width:860px){
  .gdr-summary{display:none;}
  .gdr-home-hero{grid-template-columns:1fr;gap:${h(16)};}
  .gdr-home-engine{padding:${h(14)} 0 0;border-top:.5px solid var(--gdr-line);border-left:0;}
}
@container gaea-dream (max-width:680px){
  .gdr-root{padding:${h(15)} ${h(14)};}
  .gdr-home-copy h2{font-size:25px;}
  .gdr-home-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@container gaea-dream (max-width:520px){
  .gdr-home-primary,.gdr-home-secondary{flex:1 1 150px;}
  .gdr-home-grid{grid-template-columns:1fr;}
}
/* 手机档（2026-12-19 真机）：标识左对齐、英文小标收起，最近画面两列，动作钮到 44px */
@container gaea-dream (max-width:700px){
  .gdr-root{padding:8px 14px 14px;gap:8px;}
  .gdr-hero{align-items:center;justify-content:flex-start;flex-direction:row;gap:10px;padding:2px 0 4px;}
  .gdr-identity{justify-content:flex-start;}
  .gdr-kicker{display:none;}
  .gdr-identity h1{font-size:21px;}
  .gdr-toolbar{min-height:48px;}
  .gdr-toolbar button[class*="_button"]{min-width:44px;min-height:44px;padding:0;}
  .gdr-home{gap:16px;padding-top:2px;}
  .gdr-home-hero{padding:6px 0 14px;gap:10px;}
  .gdr-home-copy h2{font-size:22px;}
  .gdr-home-copy p{margin-top:6px;font-size:12px;line-height:1.6;}
  .gdr-home-actions{margin-top:12px;}
  .gdr-home-primary,.gdr-home-secondary{min-height:44px;}
  .gdr-home-engine{padding-top:10px;}
  .gdr-home-engine>span{display:none;}
  .gdr-home-engine>p{overflow-wrap:anywhere;margin-bottom:4px;}
  .gdr-home-section-head{align-items:center;}
  /* 「查看全部」桌面档是裸文字链，真机上命中区只有 45×10：给足 36px 高与内边距 */
  .gdr-home-section-head button{min-height:36px;margin-right:-10px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:600;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
  .gdr-home-section-head span{display:none;}
  .gdr-home-grid,.gdr-home-skeleton{grid-template-columns:1fr 1fr;gap:6px;}
  .gdr-home-grid article>div{padding:6px 6px 8px;}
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
