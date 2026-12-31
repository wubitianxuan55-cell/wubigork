// gaea-toolbox 客户端半边 — 能力索引（挂一级导轨）。
// 三个工作区：工具目录 / 技能目录 / MCP 连接。读面沿用 inventory + probe，
// 写面沿用 toggleMcp / toggleSkill / readSkill；界面按唯一能力聚合覆盖板块。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { nativeToolDescriptionZh } from './native-copy.zh'
import { skillDescriptionZh } from './skill-copy.zh'
import { mcpToolDescriptionZh } from './mcp-copy.zh'

const PANEL_ID = 'gaea-toolbox'

type McpRow = {
  rowId: string
  serverName: string
  command: string
  env: Record<string, string>
  toolCallTimeoutMs: number | null
  failOnStartupError: boolean | null
  disabled: boolean
}
type Skill = {
  preset: string
  name: string
  dirName: string
  dir: string
  skillFile: string
  description: string
  builtin: boolean
  enabled: boolean
}
type Preset = {
  id: string
  mcpRows: McpRow[]
  skills: Skill[]
}
type ProbeTool = { name: string; description: string; readOnly: boolean }
type ProbeResult = {
  presetId: string
  rowId: string
  serverName: string
  ok: boolean
  count?: number
  tools?: ProbeTool[]
  error?: string
  ms: number
}
type FaceTool = { name: string; full?: string; description: string; readOnly?: boolean }
type FaceSkill = { name: string; description: string; source: string; modelInvocable: boolean }
type FacePreset = {
  id: string
  name?: string | null
  order?: number | null
  broken?: string | null
  native: FaceTool[]
  mcp: Record<string, FaceTool[]>
  skills: FaceSkill[]
  error?: string | null
}
type Face = { presets: FacePreset[]; at: number }
type PresetView = Preset & { face?: FacePreset }

type Tab = 'tools' | 'skills' | 'mcp'
type FilterMode = 'all' | 'native' | 'mcp' | 'managed' | 'readonly' | 'ready' | 'attention' | 'off'
type ServiceState = 'ready' | 'partial' | 'error' | 'off' | 'idle'
type IconName =
  | 'brand'
  | 'tools'
  | 'skills'
  | 'mcp'
  | 'search'
  | 'refresh'
  | 'close'
  | 'check'
  | 'alert'
  | 'clock'
  | 'off'
  | 'chevron'
  | 'folder'
  | 'terminal'
  | 'layers'

type NativeToolEntity = {
  name: string
  description: string
  readOnly: boolean
  hits: number
  coverage: string[]
}
type McpCatalogTool = FaceTool & { server: string; full: string }
type McpToolEntity = {
  key: string
  name: string
  full: string
  server: string
  description: string
  readOnly: boolean
  hits: number
  coverage: string[]
}
type SkillOccurrence = { presetId: string; skill: Skill }
type SkillEntity = {
  key: string
  name: string
  description: string
  sources: string[]
  coverage: string[]
  modelInvocable: boolean
  occurrences: SkillOccurrence[]
}
type ConnectionOccurrence = { presetId: string; row: McpRow }
type McpConnectionEntity = {
  key: string
  serverName: string
  rowId: string
  command: string
  toolCallTimeoutMs: number | null
  failOnStartupError: boolean | null
  occurrences: ConnectionOccurrence[]
  coverage: string[]
  tools: McpCatalogTool[]
  runtimeOnly: boolean
}

let cachedProbes: Record<string, ProbeResult> = {}

async function rpc<T>(endpoint: string, payload?: unknown): Promise<T> {
  const res = await fetch('/api/gaea-toolbox', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload: payload ?? {} }),
  })
  const json = await res.json().catch(() => null)
  if (!json) throw new Error('响应不是 JSON')
  if (json.ok) return json.value as T
  throw new Error((json.error && json.error.message) || '请求失败')
}

function canonicalPresetId(value: unknown) {
  const id = String(value || '').trim()
  if (!id) return ''
  return id.startsWith('preset-') ? id : 'preset-' + id
}

function probeKey(presetId: string, rowId: string) {
  return canonicalPresetId(presetId) + '/' + rowId
}

const PRESET_LABEL: Record<string, string> = {
  'preset-chat': '聊天',
  'preset-standard': '通用',
  'preset-code': '编程',
  'preset-cost': '造价',
  'preset-proposal': '方案',
  'preset-wenxue': '文学',
  'preset-redteam': '红队模式',
  'preset-redteam-worker': '红队执行',
  'preset-pantheon': '众神殿',
  'preset-pantheon-gaea': 'Gaea 席',
  'preset-ptc': '程序化调用',
  'preset-minimal': '极简',
  'preset-cordis': '内核开发',
}

const PRESET_ORDER: Record<string, number> = {
  'preset-chat': 10,
  'preset-standard': 20,
  'preset-code': 30,
  'preset-cost': 40,
  'preset-proposal': 50,
  'preset-wenxue': 60,
  'preset-pantheon': 70,
  'preset-pantheon-gaea': 80,
  'preset-ptc': 90,
  'preset-minimal': 100,
  'preset-cordis': 110,
  'preset-redteam': 120,
  'preset-redteam-worker': 130,
}

const SKILL_SOURCE_LABEL: Record<string, string> = {
  bundled: '应用内置',
  custom: '板块登记',
  'user-dsh': '用户目录',
  'user-agents': '用户目录',
  'project-dsh': '项目目录',
  'project-agents': '项目目录',
}

const WORKSPACES: ReadonlyArray<{ id: Tab; label: string; hint: string; short: string }> = [
  {
    id: 'tools',
    label: '工具目录',
    hint: '每项工具只出现一次；原生定义来自运行树，MCP 工具来自实际装配面。',
    short: '唯一能力',
  },
  {
    id: 'skills',
    label: '技能目录',
    hint: '同名技能合并展示，覆盖板块标在行内；板块登记项在原处管理启停。',
    short: '能力说明',
  },
  {
    id: 'mcp',
    label: 'MCP 连接',
    hint: '按服务聚合配置、探活与工具清单；启停写入配置，新会话生效。',
    short: '服务与探活',
  },
]

function boardLabel(id: string, faces?: Record<string, FacePreset>) {
  const canonical = canonicalPresetId(id)
  const runtimeName = faces?.[canonical]?.name?.trim()
  return runtimeName || PRESET_LABEL[canonical] || canonical.replace(/^preset-/, '') || '未命名预设'
}

function boardRank(id: string, faces?: Record<string, FacePreset>) {
  const canonical = canonicalPresetId(id)
  return faces?.[canonical]?.order ?? PRESET_ORDER[canonical] ?? 999
}

function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName
  size?: number
  className?: string
}) {
  let body: React.ReactNode
  switch (name) {
    case 'brand':
      body = <><path d="M4 8.5h16v10H4Z" /><path d="M8.5 8.5V6.2h7v2.3M9.5 13h5" /></>
      break
    case 'tools':
      body = <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /><path d="M7 7h.01M17 7h.01M7 17h.01M17 17h.01" /></>
      break
    case 'skills':
      body = <><path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17Z" /><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18M8.5 8h6M8.5 11h4.5" /></>
      break
    case 'mcp':
      body = <><circle cx="6" cy="12" r="2.3" /><circle cx="18" cy="6" r="2.3" /><circle cx="18" cy="18" r="2.3" /><path d="m8 11 8-4M8 13l8 4" /></>
      break
    case 'search':
      body = <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.2 4.2" /></>
      break
    case 'refresh':
      body = <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 8.2A7.2 7.2 0 0 1 18.8 7M17.9 15.8A7.2 7.2 0 0 1 5.2 17" /></>
      break
    case 'close':
      body = <path d="m6 6 12 12M18 6 6 18" />
      break
    case 'check':
      body = <><circle cx="12" cy="12" r="8.5" /><path d="m8.2 12.2 2.4 2.4 5.2-5.4" /></>
      break
    case 'alert':
      body = <><path d="M10.3 4.3 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4.5M12 16.8h.01" /></>
      break
    case 'clock':
      body = <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.3V12l3.2 2" /></>
      break
    case 'off':
      body = <><path d="M12 3v8" /><path d="M7.1 6.8a7 7 0 1 0 9.8 0" /></>
      break
    case 'chevron':
      body = <path d="m7 9 5 5 5-5" />
      break
    case 'folder':
      body = <path d="M3.5 6.5h6l2 2h9v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />
      break
    case 'terminal':
      body = <><rect x="3" y="4.5" width="18" height="15" rx="3" /><path d="m7 9 3 3-3 3M12.5 15H17" /></>
      break
    case 'layers':
      body = <><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>
      break
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {body}
    </svg>
  )
}

function statusIcon(state: ServiceState, size = 16) {
  if (state === 'ready') return <Icon name="check" size={size} />
  if (state === 'error' || state === 'partial') return <Icon name="alert" size={size} />
  if (state === 'off') return <Icon name="off" size={size} />
  return <Icon name="clock" size={size} />
}

function connectionState(entity: McpConnectionEntity, probes: Record<string, ProbeResult>): ServiceState {
  if (entity.runtimeOnly) return entity.tools.length ? 'ready' : 'idle'
  let enabled = 0
  let online = 0
  let failed = 0
  for (const occurrence of entity.occurrences) {
    if (occurrence.row.disabled) continue
    enabled += 1
    const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)]
    if (!result) continue
    if (result.ok) online += 1
    else failed += 1
  }
  if (enabled === 0) return 'off'
  if (online === enabled) return 'ready'
  if (online > 0 && failed > 0) return 'partial'
  if (failed === enabled) return 'error'
  return 'idle'
}

function CoverageBand({ ids, names }: { ids: string[]; names: string[] }) {
  if (!ids.length) return <span className="gtb-coverage-empty">未识别覆盖板块</span>
  const shown = names.slice(0, 3)
  const rest = names.length - shown.length
  return (
    <div className="gtb-coverage" aria-label={`覆盖板块：${names.join('、')}`}>
      <span className="gtb-coverage-label">覆盖</span>
      {shown.map((name, index) => <span key={ids[index] + name} className="gtb-board-chip">{name}</span>)}
      {rest > 0 ? <span className="gtb-board-more" title={names.join('、')}>+{rest}</span> : null}
    </div>
  )
}

function ToolRow({
  name,
  description,
  readOnly,
  source,
  coverage,
  coverageNames,
}: {
  name: string
  description: string
  readOnly: boolean
  source: string
  coverage: string[]
  coverageNames: string[]
}) {
  return (
    <article className="gtb-entity gtb-tool-entity gtb-card">
      <div className="gtb-entity-main">
        <div className="gtb-entity-title">
          <span className="gtb-kind-mark" aria-hidden="true"><Icon name={source.startsWith('MCP') ? 'mcp' : 'tools'} size={15} /></span>
          <code>{name}</code>
          <span className="gtb-source-tag">{source}</span>
          {readOnly ? <span className="gtb-badge">只读</span> : null}
        </div>
        <p className={description ? '' : 'is-empty'} title={description || undefined}>{description || '这项工具没有填写说明。'}</p>
      </div>
      <CoverageBand ids={coverage} names={coverageNames} />
    </article>
  )
}

export function ToolboxPanel() {
  const [tab, setTab] = useState<Tab>('tools')
  const [presets, setPresets] = useState<Preset[]>([])
  const [face, setFace] = useState<Face | null>(null)
  const [probes, setProbes] = useState<Record<string, ProbeResult>>(() => cachedProbes)
  const [probing, setProbing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('')
  const [viewFilter, setViewFilter] = useState<FilterMode>('all')
  const [boardFilter, setBoardFilter] = useState('all')
  const [skillDetailKey, setSkillDetailKey] = useState<string | null>(null)
  const [skillDetailLoadingFile, setSkillDetailLoadingFile] = useState<string | null>(null)
  const [skillBodies, setSkillBodies] = useState<Record<string, { file: string; text: string }>>({})
  const [busy, setBusy] = useState('')
  const noticeTimer = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const skillRequests = useRef(new Set<string>())
  const skillCloseRef = useRef<HTMLButtonElement | null>(null)

  const loadInventory = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const inv = await rpc<{ presets: Preset[]; face: Face | null; faceError?: string | null }>('inventory')
      const normalizedFace = inv.face
        ? { ...inv.face, presets: inv.face.presets.map((p) => ({ ...p, id: canonicalPresetId(p.id) })) }
        : null
      setPresets(inv.presets.map((p) => ({ ...p, id: canonicalPresetId(p.id) })))
      setFace(normalizedFace)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const runProbe = useCallback(async () => {
    setProbing(true)
    setError('')
    try {
      const r = await rpc<{ results: ProbeResult[] }>('probe')
      const map: Record<string, ProbeResult> = {}
      for (const item of r.results) {
        const normalized = { ...item, presetId: canonicalPresetId(item.presetId) }
        map[probeKey(normalized.presetId, normalized.rowId)] = normalized
      }
      cachedProbes = map
      setProbes(map)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setProbing(false)
    }
  }, [])

  useEffect(() => {
    void loadInventory()
    void runProbe()
  }, [loadInventory, runProbe])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!skillDetailKey) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSkillDetailKey(null)
    }
    window.addEventListener('keydown', onKeyDown)
    const focusTimer = window.setTimeout(() => skillCloseRef.current?.focus(), 0)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(focusTimer)
    }
  }, [skillDetailKey])

  const flash = (message: string) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => {
      setNotice('')
      noticeTimer.current = null
    }, 5000)
  }

  const refreshAll = () => {
    void loadInventory(true)
    void runProbe()
  }

  const faceBy = useMemo(() => {
    const map: Record<string, FacePreset> = {}
    for (const entry of face?.presets || []) map[canonicalPresetId(entry.id)] = entry
    return map
  }, [face])

  const mergedPresets = useMemo<PresetView[]>(() => {
    const out: PresetView[] = []
    const seen = new Set<string>()
    for (const preset of presets) {
      const id = canonicalPresetId(preset.id)
      out.push({ ...preset, id, face: faceBy[id] })
      seen.add(id)
    }
    for (const entry of face?.presets || []) {
      const id = canonicalPresetId(entry.id)
      if (!seen.has(id)) {
        out.push({ id, mcpRows: [], skills: [], face: entry })
        seen.add(id)
      }
    }
    return out.sort((a, b) => boardRank(a.id, faceBy) - boardRank(b.id, faceBy) || boardLabel(a.id, faceBy).localeCompare(boardLabel(b.id, faceBy), 'zh-CN'))
  }, [face?.presets, faceBy, presets])

  const toggleMcp = async (presetId: string, row: McpRow) => {
    const key = probeKey(presetId, row.rowId)
    setBusy(key)
    setError('')
    try {
      await rpc('toggleMcp', { preset: presetId, rowId: row.rowId, enable: row.disabled })
      flash(`${boardLabel(presetId, faceBy)} / ${row.serverName || row.rowId} 已${row.disabled ? '启用' : '停用'}——配置已写，新会话生效`)
      await loadInventory(true)
      if (row.disabled) void runProbe()
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const toggleSkill = async (presetId: string, skill: Skill) => {
    const key = probeKey(presetId, skill.dirName)
    setBusy(key)
    setError('')
    try {
      await rpc('toggleSkill', { preset: presetId, dir: skill.dir, enable: !skill.enabled })
      flash(`${skill.name} 已${skill.enabled ? '停用' : '启用'}——配置已写，新会话生效`)
      await loadInventory(true)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const nativeTools = useMemo<NativeToolEntity[]>(() => {
    const map = new Map<string, { name: string; description: string; readOnly: boolean; hits: number; coverage: Set<string> }>()
    for (const preset of mergedPresets) {
      for (const tool of preset.face?.native || []) {
        const description = nativeToolDescriptionZh(tool.name, tool.description || '')
        let entry = map.get(tool.name)
        if (!entry) {
          entry = { name: tool.name, description: '', readOnly: false, hits: 0, coverage: new Set() }
          map.set(tool.name, entry)
        }
        entry.hits += 1
        entry.coverage.add(preset.id)
        entry.readOnly ||= !!tool.readOnly
        if (!entry.description || description.length > entry.description.length) entry.description = description
      }
    }
    return [...map.values()]
      .map((entry) => ({ ...entry, coverage: [...entry.coverage] }))
      .sort((a, b) => b.hits - a.hits || a.name.localeCompare(b.name))
  }, [mergedPresets])

  const mcpTools = useMemo<McpToolEntity[]>(() => {
    const map = new Map<string, { key: string; name: string; full: string; server: string; description: string; readOnly: boolean; hits: number; coverage: Set<string> }>()
    const add = (server: string, tool: FaceTool | ProbeTool, coverageId: string, fallbackFull?: string) => {
      const full = ('full' in tool && tool.full) || fallbackFull || `mcp__${server}__${tool.name}`
      const key = full.toLowerCase()
      // 自建旁车的说明在展示层转中文（后端英文原样，见 mcp-copy.zh.ts）
      const description = mcpToolDescriptionZh(server, tool.name, tool.description || '')
      let entry = map.get(key)
      if (!entry) {
        entry = { key, name: tool.name, full, server, description, readOnly: false, hits: 0, coverage: new Set() }
        map.set(key, entry)
      }
      entry.hits += 1
      entry.coverage.add(coverageId)
      entry.readOnly ||= !!tool.readOnly
      if (description.length > entry.description.length) entry.description = description
    }
    for (const preset of mergedPresets) {
      for (const [server, tools] of Object.entries(preset.face?.mcp || {})) {
        const managed = preset.mcpRows.filter((row) => (row.serverName || row.rowId).toLowerCase() === server.toLowerCase())
        if (managed.length > 0 && !managed.some((row) => !row.disabled)) continue
        for (const tool of tools) add(server, tool, preset.id)
      }
    }
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        if (row.disabled) continue
        const server = row.serverName || row.rowId
        const faceBucket = Object.entries(preset.face?.mcp || {}).find(([key]) => key.toLowerCase() === server.toLowerCase())?.[1]
        if (faceBucket && faceBucket.length > 0) continue
        const result = probes[probeKey(preset.id, row.rowId)]
        if (!result?.ok) continue
        for (const tool of result.tools || []) add(server, tool, preset.id, `mcp__${server}__${tool.name}`)
      }
    }
    return [...map.values()]
      .map((entry) => ({ ...entry, coverage: [...entry.coverage] }))
      .sort((a, b) => b.hits - a.hits || a.full.localeCompare(b.full))
  }, [mergedPresets, probes])

  const skillEntities = useMemo<SkillEntity[]>(() => {
    const map = new Map<string, { key: string; name: string; description: string; sources: Set<string>; coverage: Set<string>; modelInvocable: boolean; occurrences: SkillOccurrence[] }>()
    const ensure = (name: string, description: string) => {
      const key = name.trim().toLowerCase()
      const localized = skillDescriptionZh(name, description || '')
      let entry = map.get(key)
      if (!entry) {
        entry = { key, name, description: localized, sources: new Set(), coverage: new Set(), modelInvocable: true, occurrences: [] }
        map.set(key, entry)
      } else if (localized.length > entry.description.length) {
        entry.description = localized
      }
      return entry
    }
    for (const preset of mergedPresets) {
      for (const skill of preset.face?.skills || []) {
        const entry = ensure(skill.name, skill.description)
        entry.sources.add(skill.source || 'other')
        entry.coverage.add(preset.id)
        entry.modelInvocable &&= skill.modelInvocable
      }
      for (const skill of preset.skills) {
        const entry = ensure(skill.name, skill.description)
        entry.sources.add('custom')
        entry.coverage.add(preset.id)
        entry.occurrences.push({ presetId: preset.id, skill })
      }
    }
    return [...map.values()]
      .map((entry) => ({
        ...entry,
        sources: [...entry.sources],
        coverage: [...entry.coverage],
        occurrences: [...entry.occurrences].sort((a, b) => boardRank(a.presetId, faceBy) - boardRank(b.presetId, faceBy)),
      }))
      .sort((a, b) => Number(b.occurrences.length > 0) - Number(a.occurrences.length > 0) || a.name.localeCompare(b.name))
  }, [faceBy, mergedPresets])

  // 只有打开技能详情弹窗时才读取正文；切换条目或停用后首个登记项变化会重新取。
  useEffect(() => {
    if (!skillDetailKey) return
    const entity = skillEntities.find((entry) => entry.key === skillDetailKey)
    const first = entity?.occurrences[0]
    if (!entity || !first) return
    const file = first.skill.skillFile
    if (skillBodies[entity.key]?.file === file) return
    const requestKey = entity.key + '|' + file
    if (skillRequests.current.has(requestKey)) return
    skillRequests.current.add(requestKey)
    setSkillDetailLoadingFile(file)
    void rpc<{ text: string; truncated: boolean }>('readSkill', { skillFile: file })
      .then((result) => {
        if (!mountedRef.current) return
        setSkillBodies((current) => ({ ...current, [entity.key]: { file, text: result.text } }))
      })
      .catch((error) => {
        if (!mountedRef.current) return
        setSkillBodies((current) => ({
          ...current,
          [entity.key]: { file, text: '读取失败: ' + String((error as Error).message || error) },
        }))
      })
      .finally(() => {
        skillRequests.current.delete(requestKey)
        if (mountedRef.current) setSkillDetailLoadingFile((current) => current === file ? null : current)
      })
  }, [skillBodies, skillDetailKey, skillEntities])

  const connections = useMemo<McpConnectionEntity[]>(() => {
    type WorkConnection = {
      key: string
      serverName: string
      rowId: string
      command: string
      toolCallTimeoutMs: number | null
      failOnStartupError: boolean | null
      occurrences: ConnectionOccurrence[]
      coverage: Set<string>
      tools: Map<string, McpCatalogTool>
      runtimeOnly: boolean
    }
    const map = new Map<string, WorkConnection>()
    const addTool = (entry: WorkConnection, server: string, tool: FaceTool | ProbeTool, fallbackFull?: string) => {
      const full = ('full' in tool && tool.full) || fallbackFull || `mcp__${server}__${tool.name}`
      const key = full.toLowerCase()
      if (!entry.tools.has(key)) {
        // 自建旁车的说明在展示层转中文（后端英文原样，见 mcp-copy.zh.ts）
        entry.tools.set(key, { name: tool.name, full, server, description: mcpToolDescriptionZh(server, tool.name, tool.description || ''), readOnly: !!tool.readOnly })
      }
    }
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        const serverName = row.serverName || row.rowId
        const key = serverName.toLowerCase() + '|' + row.command.toLowerCase()
        let entry = map.get(key)
        if (!entry) {
          entry = {
            key,
            serverName,
            rowId: row.rowId,
            command: row.command || '',
            toolCallTimeoutMs: row.toolCallTimeoutMs,
            failOnStartupError: row.failOnStartupError,
            occurrences: [],
            coverage: new Set(),
            tools: new Map(),
            runtimeOnly: false,
          }
          map.set(key, entry)
        }
        entry.occurrences.push({ presetId: preset.id, row })
        entry.coverage.add(preset.id)
      }
    }
    for (const preset of mergedPresets) {
      for (const [server, tools] of Object.entries(preset.face?.mcp || {})) {
        const managed = preset.mcpRows.filter((row) => (row.serverName || row.rowId).toLowerCase() === server.toLowerCase())
        if (managed.length > 0 && !managed.some((row) => !row.disabled)) continue
        const candidates = [...map.values()].filter((entry) => entry.serverName.toLowerCase() === server.toLowerCase())
        const matching = candidates.find((entry) => entry.occurrences.some((occ) => occ.presetId === preset.id))
          || candidates.find((entry) => entry.occurrences.some((occ) => occ.presetId === preset.id && !occ.row.disabled))
          || candidates[0]
        const entry = matching || (() => {
          const key = 'runtime|' + server.toLowerCase()
          let created = map.get(key)
          if (!created) {
            created = {
              key,
              serverName: server,
              rowId: 'runtime',
              command: '',
              toolCallTimeoutMs: null,
              failOnStartupError: null,
              occurrences: [],
              coverage: new Set(),
              tools: new Map(),
              runtimeOnly: true,
            }
            map.set(key, created)
          }
          return created
        })()
        entry.coverage.add(preset.id)
        for (const tool of tools) addTool(entry, server, tool)
      }
    }
    for (const preset of mergedPresets) {
      for (const row of preset.mcpRows) {
        if (row.disabled) continue
        const server = row.serverName || row.rowId
        const result = probes[probeKey(preset.id, row.rowId)]
        if (!result?.ok || !result.tools?.length) continue
        const faceBucket = Object.entries(preset.face?.mcp || {}).find(([key]) => key.toLowerCase() === server.toLowerCase())?.[1]
        if (faceBucket && faceBucket.length > 0) continue
        const entry = map.get(server.toLowerCase() + '|' + row.command.toLowerCase())
        if (!entry) continue
        entry.coverage.add(preset.id)
        for (const tool of result.tools) addTool(entry, server, tool, `mcp__${server}__${tool.name}`)
      }
    }
    return [...map.values()]
      .map((entry) => ({ ...entry, coverage: [...entry.coverage], tools: [...entry.tools.values()] }))
      .sort((a, b) => a.serverName.localeCompare(b.serverName))
  }, [mergedPresets, probes])

  const connectionStates = useMemo(() => {
    const map = new Map<string, ServiceState>()
    for (const entity of connections) map.set(entity.key, connectionState(entity, probes))
    return map
  }, [connections, probes])

  const hasProbeSnapshot = Object.keys(probes).length > 0
  const probePending = probing && !hasProbeSnapshot
  const totalMcpTools = mcpTools.length
  const availableTools = nativeTools.length + totalMcpTools
  const onlineConnections = connections.filter((entry) => ['ready', 'partial'].includes(connectionStates.get(entry.key) || 'idle')).length
  const offConnections = connections.filter((entry) => connectionStates.get(entry.key) === 'off').length
  const managedSkills = skillEntities.filter((entry) => entry.occurrences.length > 0).length
  const readonlySkills = skillEntities.length - managedSkills
  const managedPresets = mergedPresets.filter((preset) => preset.face || preset.mcpRows.length || preset.skills.length).length

  const tabCount = (id: Tab) => {
    if (id === 'tools') return probePending ? '…' : availableTools
    if (id === 'skills') return skillEntities.length
    return connections.length
  }

  const boardOptions = useMemo(() => {
    return mergedPresets.filter((preset) => {
      if (tab === 'tools') return !!preset.face?.native.length || Object.values(preset.face?.mcp || {}).some((items) => items.length > 0) || preset.mcpRows.length > 0
      if (tab === 'skills') return !!preset.face?.skills.length || preset.skills.length > 0
      return !!Object.values(preset.face?.mcp || {}).some((items) => items.length > 0) || preset.mcpRows.length > 0
    })
  }, [mergedPresets, tab])

  const namesFor = useCallback((ids: string[]) => {
    return [...ids]
      .sort((a, b) => boardRank(a, faceBy) - boardRank(b, faceBy))
      .map((id) => boardLabel(id, faceBy))
  }, [faceBy])

  const query = filter.trim().toLowerCase()
  const boardNameMatches = useCallback((ids: string[]) => !query || ids.some((id) => boardLabel(id, faceBy).toLowerCase().includes(query)), [faceBy, query])
  const inBoard = useCallback((ids: string[]) => boardFilter === 'all' || ids.includes(boardFilter), [boardFilter])

  const visibleNativeTools = useMemo(() => {
    if (tab !== 'tools' || !['all', 'native'].includes(viewFilter)) return []
    return nativeTools.filter((entry) =>
      inBoard(entry.coverage)
      && (!query || `${entry.name} ${entry.description} ${entry.readOnly ? '只读' : ''}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage)),
    )
  }, [boardNameMatches, inBoard, nativeTools, query, tab, viewFilter])

  const visibleMcpTools = useMemo(() => {
    if (tab !== 'tools' || !['all', 'mcp'].includes(viewFilter)) return []
    return mcpTools.filter((entry) =>
      inBoard(entry.coverage)
      && (!query || `${entry.full} ${entry.name} ${entry.server} ${entry.description} ${entry.readOnly ? '只读' : ''}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage)),
    )
  }, [boardNameMatches, inBoard, mcpTools, query, tab, viewFilter])

  const visibleSkills = useMemo(() => {
    if (tab !== 'skills') return []
    return skillEntities.filter((entry) => {
      if (!inBoard(entry.coverage)) return false
      if (viewFilter === 'managed' && entry.occurrences.length === 0) return false
      if (viewFilter === 'readonly' && entry.occurrences.length > 0) return false
      if (!query) return true
      const sourceText = entry.sources.map((source) => SKILL_SOURCE_LABEL[source] || source).join(' ')
      return `${entry.name} ${entry.description} ${sourceText}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage)
    })
  }, [boardNameMatches, inBoard, query, skillEntities, tab, viewFilter])

  const visibleConnections = useMemo(() => {
    if (tab !== 'mcp') return []
    return connections.filter((entry) => {
      if (!inBoard(entry.coverage)) return false
      const state = connectionStates.get(entry.key) || 'idle'
      if (viewFilter === 'ready' && !['ready', 'partial'].includes(state)) return false
      if (viewFilter === 'attention' && !['error', 'idle'].includes(state)) return false
      if (viewFilter === 'off' && state !== 'off') return false
      if (!query) return true
      const toolsText = entry.tools.map((tool) => `${tool.name} ${tool.full} ${tool.description}`).join(' ')
      return `${entry.serverName} ${entry.rowId} ${entry.command} ${toolsText}`.toLowerCase().includes(query) || boardNameMatches(entry.coverage)
    })
  }, [boardNameMatches, connectionStates, connections, inBoard, query, tab, viewFilter])

  const activeWorkspace = WORKSPACES.find((entry) => entry.id === tab) || WORKSPACES[0]
  const statusOptions: ReadonlyArray<{ id: FilterMode; label: string; count: number }> =
    tab === 'tools'
      ? [
          { id: 'all', label: '全部', count: availableTools },
          { id: 'native', label: '原生', count: nativeTools.length },
          { id: 'mcp', label: 'MCP', count: mcpTools.length },
        ]
      : tab === 'skills'
        ? [
            { id: 'all', label: '全部', count: skillEntities.length },
            { id: 'managed', label: '可管理', count: managedSkills },
            { id: 'readonly', label: '只读', count: readonlySkills },
          ]
        : [
            { id: 'all', label: '全部', count: connections.length },
            { id: 'ready', label: '在线', count: onlineConnections },
            { id: 'attention', label: '待处理', count: connections.filter((entry) => ['error', 'idle'].includes(connectionStates.get(entry.key) || 'idle')).length },
            { id: 'off', label: '已停用', count: offConnections },
          ]

  const selectTab = (next: Tab) => {
    setTab(next)
    setViewFilter('all')
    setBoardFilter('all')
  }

  const hasFilters = query.length > 0 || viewFilter !== 'all' || boardFilter !== 'all'
  const clearFilters = () => {
    setFilter('')
    setViewFilter('all')
    setBoardFilter('all')
  }

  const visibleCount = tab === 'tools' ? visibleNativeTools.length + visibleMcpTools.length : tab === 'skills' ? visibleSkills.length : visibleConnections.length
  const totalCount = tab === 'tools' ? availableTools : tab === 'skills' ? skillEntities.length : connections.length
  const onlineHint = connections.length === 0
    ? '暂无 MCP 服务'
    : offConnections === connections.length
      ? '全部已停用'
      : onlineConnections === connections.length - offConnections
        ? '全部在位'
        : probing && !hasProbeSnapshot
          ? '探活进行中'
          : `${offConnections ? `${offConnections} 条已停用` : `${connections.length - onlineConnections} 条待处理`}`
  const emptyTitle = hasFilters
    ? '没有找到匹配的内容'
    : tab === 'tools'
      ? '当前没有工具面数据'
      : tab === 'skills'
        ? '没有发现技能'
        : '当前配置里没有 MCP 连接'
  const emptyDescription = hasFilters
    ? '试试更短的名称、说明或板块名，或者清除当前筛选条件。'
    : tab === 'tools'
      ? '运行树能力面未就绪时这里会是空的；启用 MCP 连接后，探活结果也会进入目录。'
      : tab === 'skills'
        ? '各板块都没有装配技能；登记技能目录后，它们会在这里合并展示。'
        : '当前读取到的预设中没有 MCP 连接。'
  const detailSkill = skillDetailKey ? skillEntities.find((entry) => entry.key === skillDetailKey) : undefined
  const detailSkillFirst = detailSkill?.occurrences[0]
  const detailSkillBody = detailSkill && detailSkillFirst && skillBodies[detailSkill.key]?.file === detailSkillFirst.skill.skillFile
    ? skillBodies[detailSkill.key]
    : null

  return (
    <div className="gtb-root" aria-busy={loading || probing}>
      <style>{STYLES}</style>
      {notice ? (
        <div className="gtb-notice" role="status" aria-live="polite">
          <Icon name="check" size={16} />
          <span>{notice}</span>
        </div>
      ) : null}
      <div className="gtb-shell">
        <header className="gtb-topbar">
          <div className="gtb-identity">
            <div className="gtb-mark" aria-hidden="true"><Icon name="brand" size={26} /></div>
            <div className="gtb-id-text">
              <div className="gtb-kicker">能力索引 / CAPABILITY INDEX</div>
              <h1>工具箱</h1>
              <p>把重复的记录收成一张清楚的索引：每项能力只出现一次，覆盖哪些板块一眼可见。</p>
            </div>
          </div>
          <div className="gtb-header-side">
            <div className="gtb-summary" aria-label="工具箱概览">
              <div className="gtb-metric">
                <span>独立工具</span>
                <strong>{probePending ? <span className="gtb-metric-pending">—</span> : availableTools}</strong>
                <small>{probePending ? '正在握手' : `原生 ${nativeTools.length} · MCP ${totalMcpTools}`}</small>
              </div>
              <div className="gtb-metric">
                <span>在线连接</span>
                <strong>{probePending ? <span className="gtb-metric-pending">—</span> : onlineConnections}<small>{probePending ? ` / ${connections.length}` : ` / ${connections.length}`}</small></strong>
                <small>{probePending ? '探活进行中' : onlineHint}</small>
              </div>
              <div className="gtb-metric">
                <span>独立技能</span>
                <strong>{skillEntities.length}</strong>
                <small>可管理 {managedSkills} · 只读 {readonlySkills}</small>
              </div>
              <div className="gtb-metric">
                <span>运行预设</span>
                <strong>{managedPresets}</strong>
                <small>已按运行 id 归并</small>
              </div>
            </div>
            <button
              type="button"
              className={'gtb-refresh' + (loading || probing ? ' is-busy' : '')}
              onClick={refreshAll}
              disabled={loading || probing}
              aria-label={loading || probing ? '正在刷新工具箱' : '刷新工具箱'}
            >
              <Icon name="refresh" size={15} />
              <span>{loading || probing ? '刷新中' : '刷新'}</span>
            </button>
          </div>
        </header>

        {error ? (
          <div className="gtb-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{error}</span>
            <button type="button" className="gtb-btn gtb-btn-quiet" onClick={refreshAll}>重新同步</button>
          </div>
        ) : null}

        <section className="gtb-workspace" aria-label="工具箱工作区">
          <div className="gtb-workspace-bar">
            <nav className="gtb-nav" aria-label="工具箱工作区">
              {WORKSPACES.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  className={'gtb-nav-item' + (tab === workspace.id ? ' is-active' : '')}
                  onClick={() => selectTab(workspace.id)}
                  aria-current={tab === workspace.id ? 'page' : undefined}
                  title={workspace.hint}
                >
                  <span className="gtb-nav-icon"><Icon name={workspace.id} size={17} /></span>
                  <strong>{workspace.label}</strong>
                  <span className="gtb-nav-count" aria-label={workspace.id === 'tools' && probePending ? '正在探活' : `${tabCount(workspace.id)} 项`}>
                    {tabCount(workspace.id)}
                  </span>
                </button>
              ))}
            </nav>
            <label className="gtb-filter">
              <Icon name="search" size={16} />
              <span className="gtb-filter-label">搜索</span>
              <input
                type="text"
                placeholder="工具名、说明、服务或板块"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                aria-label="搜索工具箱内容"
              />
              {filter ? (
                <button type="button" className="gtb-filter-clear" onClick={() => setFilter('')} aria-label="清除搜索文字" title="清除搜索文字">
                  <Icon name="close" size={14} />
                </button>
              ) : null}
            </label>
          </div>

          <div className="gtb-canvas">
            <header className="gtb-canvas-head">
              <div className="gtb-heading">
                <div className="gtb-eyebrow">
                  <span>{String(WORKSPACES.findIndex((entry) => entry.id === tab) + 1).padStart(2, '0')} / 03</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeWorkspace.short}</span>
                </div>
                <h2>{activeWorkspace.label}</h2>
                <p>{activeWorkspace.hint}</p>
              </div>
              <div className="gtb-merge-note">
                <span className="gtb-merge-icon"><Icon name="layers" size={17} /></span>
                <div>
                  <strong>去重口径</strong>
                  <span>{tab === 'tools' ? '同名原生工具与同一条 MCP 工具各自只保留一项。' : tab === 'skills' ? '同名技能合并；启停仍写回各自的板块登记。' : '同一服务合并成一条连接，探活结果按所属板块分别保留。'}</span>
                </div>
              </div>
            </header>

            <div className="gtb-control-bar">
              <div className="gtb-status-filter" role="group" aria-label={tab === 'mcp' ? '按连接状态筛选' : '按能力类型筛选'}>
                {statusOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={viewFilter === option.id ? 'is-active' : ''}
                    aria-pressed={viewFilter === option.id}
                    onClick={() => setViewFilter(option.id)}
                  >
                    <span>{option.label}</span>
                    <small>{option.count}</small>
                  </button>
                ))}
              </div>
              <div className="gtb-board-flat" role="group" aria-label="按覆盖板块筛选">
                <span className="gtb-board-flat-label">覆盖板块</span>
                <button type="button" className={boardFilter === 'all' ? 'is-active' : ''} aria-pressed={boardFilter === 'all'} onClick={() => setBoardFilter('all')}>
                  全部
                </button>
                {boardOptions.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={boardFilter === preset.id ? 'is-active' : ''}
                    aria-pressed={boardFilter === preset.id}
                    onClick={() => setBoardFilter(preset.id)}
                  >
                    {boardLabel(preset.id, faceBy)}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="gtb-loading">
                <span className="gtb-sr-only">读取配置中…</span>
                {[0, 1, 2, 3].map((index) => (
                  <div className="gtb-skeleton" key={index} aria-hidden="true">
                    <span className="gtb-skeleton-orb" />
                    <div><span className="gtb-skeleton-line is-short" /><span className="gtb-skeleton-line is-mid" /></div>
                    <span className="gtb-skeleton-line is-tiny" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {probing ? (
                  <div className="gtb-progress" role="status" aria-live="polite">
                    <span className="gtb-progress-dot" aria-hidden="true" />
                    <span>正在探活 MCP 服务并读取工具清单；旧的工具目录会继续保留到新结果回来。</span>
                  </div>
                ) : null}

                {visibleCount === 0 ? (
                  <div className="gtb-empty">
                    <div className="gtb-empty-icon"><Icon name={hasFilters ? 'search' : tab} size={24} /></div>
                    <strong>{emptyTitle}</strong>
                    <p>{emptyDescription}</p>
                    {hasFilters ? <button type="button" className="gtb-btn" onClick={clearFilters}>清除筛选</button> : null}
                  </div>
                ) : null}

                {tab === 'tools' && visibleCount > 0 ? (
                  <div className="gtb-results">
                    <div className="gtb-result-meta"><span>当前显示 <strong>{visibleCount}</strong> / {totalCount} 项独立能力</span><span>覆盖板块按运行顺序排列</span></div>
                    {visibleNativeTools.length > 0 ? (
                      <section className="gtb-index" aria-label="原生工具">
                        <header className="gtb-index-head">
                          <span className="gtb-index-no">01</span>
                          <div><h3>原生工具</h3><p>由运行树直接装配；同一工具出现在多个预设时合并为一行。</p></div>
                          <span className="gtb-index-count">{visibleNativeTools.length}</span>
                        </header>
                        <div className="gtb-index-body">
                          {visibleNativeTools.map((tool) => (
                            <ToolRow
                              key={tool.name}
                              name={tool.name}
                              description={tool.description}
                              readOnly={tool.readOnly}
                              source="原生"
                              coverage={tool.coverage}
                              coverageNames={namesFor(tool.coverage)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}
                    {visibleMcpTools.length > 0 ? (
                      <section className="gtb-index" aria-label="MCP 工具">
                        <header className="gtb-index-head">
                          <span className="gtb-index-no">02</span>
                          <div><h3>MCP 工具</h3><p>来自实际装配的服务；完整函数名保持唯一，连接管理在「MCP 连接」。</p></div>
                          <span className="gtb-index-count">{visibleMcpTools.length}</span>
                        </header>
                        <div className="gtb-index-body">
                          {visibleMcpTools.map((tool) => (
                            <ToolRow
                              key={tool.key}
                              name={tool.full}
                              description={tool.description}
                              readOnly={tool.readOnly}
                              source={'MCP · ' + tool.server}
                              coverage={tool.coverage}
                              coverageNames={namesFor(tool.coverage)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}
                  </div>
                ) : null}

                {tab === 'skills' && visibleCount > 0 ? (
                  <div className="gtb-results">
                    <section className="gtb-index" aria-label="技能库">
                      <header className="gtb-index-head">
                        <span className="gtb-index-no">01</span>
                        <div><h3>技能库</h3><p>同名技能只列一次；正文、路径与启停范围在详情弹窗里集中查看。</p></div>
                        <span className="gtb-index-count">{visibleSkills.length}</span>
                      </header>
                      <div className="gtb-index-body">
                        {visibleSkills.map((entry) => {
                          const sourceLabels = entry.sources.map((source) => SKILL_SOURCE_LABEL[source] || source || '其他来源')
                          return (
                            <article key={entry.key} className="gtb-entity gtb-skill-entity gtb-card">
                              <div className="gtb-entity-main">
                                <div className="gtb-entity-title">
                                  <span className="gtb-kind-mark is-skill" aria-hidden="true"><Icon name="skills" size={15} /></span>
                                  <strong>{entry.name}</strong>
                                  {sourceLabels.map((label) => <span key={label} className="gtb-source-tag">{label}</span>)}
                                  {entry.modelInvocable ? null : <span className="gtb-badge">不进模型目录</span>}
                                </div>
                                <p className={entry.description ? '' : 'is-empty'} title={entry.description || undefined}>{entry.description || '这项技能没有填写说明。'}</p>
                              </div>
                              <div className="gtb-entity-side">
                                <CoverageBand ids={entry.coverage} names={namesFor(entry.coverage)} />
                                <button
                                  type="button"
                                  className="gtb-btn gtb-btn-compact"
                                  onClick={() => setSkillDetailKey(entry.key)}
                                  aria-haspopup="dialog"
                                >
                                  查看详情
                                  <Icon name="chevron" size={14} />
                                </button>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    </section>
                    <div className="gtb-note"><strong>写入说明</strong><span>停用会把该板块登记目录移出 customSkillDirs，文件保持不动；变更在新会话生效。运行树提供的共用技能只读。</span></div>
                  </div>
                ) : null}

                {tab === 'mcp' && visibleCount > 0 ? (
                  <div className="gtb-results">
                    <div className="gtb-mcp-list">
                      {visibleConnections.map((entry) => {
                        const state = connectionStates.get(entry.key) || 'idle'
                        const successful = entry.occurrences
                          .filter((occurrence) => !occurrence.row.disabled)
                          .map((occurrence) => probes[probeKey(occurrence.presetId, occurrence.row.rowId)])
                          .find((result) => result?.ok)
                        const enabled = entry.occurrences.filter((occurrence) => !occurrence.row.disabled).length
                        const online = entry.occurrences.filter((occurrence) => {
                          const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)]
                          return !occurrence.row.disabled && result?.ok
                        }).length
                        const statusText = state === 'off'
                          ? '已停用'
                          : state === 'ready'
                            ? entry.runtimeOnly ? '运行树在位' : `在位 · ${entry.tools.length} 个工具${successful ? ` · ${successful.ms}ms` : ''}`
                            : state === 'partial'
                              ? `${online} / ${enabled} 在线`
                              : state === 'error'
                                ? '探活失败'
                                : probing ? '探活中' : '未探活'
                        return (
                          <article key={entry.key} className={'gtb-mcp-card gtb-card is-' + state} aria-label={`${entry.serverName} MCP 连接`}>
                            <div className="gtb-mcp-head">
                              <div className="gtb-service-identity">
                                <span className={'gtb-status-orb is-' + state} aria-hidden="true">{statusIcon(state, 17)}</span>
                                <div className="gtb-title-stack">
                                  <div className="gtb-card-title">
                                    <strong>{entry.serverName}</strong>
                                    <span className="gtb-inline-code">{entry.rowId}</span>
                                  </div>
                                  <p>{entry.runtimeOnly ? '由运行树装配，只读展示；未在补丁清单里找到可启停行。' : '配置、探活与工具目录集中在这一张卡内。'}</p>
                                </div>
                              </div>
                              <div className="gtb-card-actions">
                                <span className={'gtb-badge' + (state === 'ready' || state === 'partial' ? ' ok' : state === 'error' ? ' bad' : state === 'off' ? ' off' : '')}>
                                  {statusIcon(state, 13)}{statusText}
                                </span>
                                {entry.occurrences.length === 1 ? (
                                  <button
                                    type="button"
                                    className="gtb-btn"
                                    onClick={() => void toggleMcp(entry.occurrences[0].presetId, entry.occurrences[0].row)}
                                    disabled={busy === probeKey(entry.occurrences[0].presetId, entry.occurrences[0].row.rowId)}
                                  >
                                    {busy === probeKey(entry.occurrences[0].presetId, entry.occurrences[0].row.rowId) ? '写入中…' : entry.occurrences[0].row.disabled ? '启用' : '停用'}
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            <div className="gtb-mcp-facts">
                              <div><span>工具</span><strong>{entry.tools.length}</strong></div>
                              <div><span>调用超时</span><strong>{entry.toolCallTimeoutMs ? `${Math.round(entry.toolCallTimeoutMs / 1000)}s` : '默认'}</strong></div>
                              <div><span>启动策略</span><strong>{entry.failOnStartupError === false ? '失败不阻断' : entry.failOnStartupError === true ? '失败即报错' : '运行树默认'}</strong></div>
                              <div className="gtb-fact-coverage"><CoverageBand ids={entry.coverage} names={namesFor(entry.coverage)} /></div>
                            </div>

                            {entry.command ? (
                              <div className="gtb-command"><Icon name="terminal" size={15} /><code>{entry.command}</code></div>
                            ) : null}

                            {entry.occurrences.length > 1 ? (
                              <div className="gtb-multi-actions">
                                {entry.occurrences.map((occurrence) => {
                                  const key = probeKey(occurrence.presetId, occurrence.row.rowId)
                                  return (
                                    <button key={key} type="button" className="gtb-btn gtb-btn-compact" onClick={() => void toggleMcp(occurrence.presetId, occurrence.row)} disabled={busy === key}>
                                      {boardLabel(occurrence.presetId, faceBy)} · {busy === key ? '写入中…' : occurrence.row.disabled ? '启用' : '停用'}
                                    </button>
                                  )
                                })}
                              </div>
                            ) : null}

                            {entry.occurrences.map((occurrence) => {
                              const result = probes[probeKey(occurrence.presetId, occurrence.row.rowId)]
                              if (!result || result.ok || occurrence.row.disabled) return null
                              return (
                                <div className="gtb-inline-error" key={occurrence.presetId + occurrence.row.rowId}>
                                  <Icon name="alert" size={17} />
                                  <div><strong>{boardLabel(occurrence.presetId, faceBy)}探活未通过</strong><p>{result.error || '连接未返回可用结果'}（{result.ms}ms）</p></div>
                                </div>
                              )
                            })}

                            {entry.tools.length > 0 ? (
                              <div className="gtb-tool-details">
                                <div className="gtb-details-head">
                                  <span className="gtb-details-label">工具清单</span>
                                  <span className="gtb-details-count">{entry.tools.length}</span>
                                  <span>全部平铺</span>
                                </div>
                                <ul className="gtb-tools">
                                  {entry.tools.map((tool) => (
                                    <li key={tool.full} className="gtb-tool">
                                      <div className="gtb-tool-head"><code title={tool.full}>{tool.name}</code>{tool.readOnly ? <span className="gtb-badge">只读</span> : null}</div>
                                      {tool.description ? <p title={tool.description}>{tool.description}</p> : null}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : state === 'ready' ? (
                              <div className="gtb-muted-line">连接在位，但服务没有暴露任何工具。</div>
                            ) : null}
                          </article>
                        )
                      })}
                    </div>
                    <div className="gtb-note"><strong>生效范围</strong><span>启停通过受控行编辑写入配置并热重载；已运行的会话保持原配置。工具目录只显示当前实际装配的工具。</span></div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </section>
      </div>

      {detailSkill ? (
        <div
          className="gtb-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSkillDetailKey(null)
          }}
        >
          <section className="gtb-skill-modal" role="dialog" aria-modal="true" aria-labelledby="gtb-skill-modal-title">
            <header className="gtb-modal-head">
              <div className="gtb-modal-identity">
                <span className="gtb-modal-mark" aria-hidden="true"><Icon name="skills" size={20} /></span>
                <div>
                  <span className="gtb-modal-kicker">技能详情</span>
                  <h2 id="gtb-skill-modal-title">{detailSkill.name}</h2>
                  <div className="gtb-modal-tags">
                    {detailSkill.sources.map((source) => (
                      <span key={source} className="gtb-source-tag">{SKILL_SOURCE_LABEL[source] || source || '其他来源'}</span>
                    ))}
                    {detailSkill.modelInvocable ? null : <span className="gtb-badge">不进模型目录</span>}
                  </div>
                </div>
              </div>
              <button ref={skillCloseRef} type="button" className="gtb-modal-close" onClick={() => setSkillDetailKey(null)} aria-label="关闭技能详情">
                <Icon name="close" size={18} />
              </button>
            </header>

            <div className="gtb-modal-body">
              <div className="gtb-modal-summary">
                <p className={detailSkill.description ? '' : 'is-empty'}>{detailSkill.description || '这项技能没有填写说明。'}</p>
                <CoverageBand ids={detailSkill.coverage} names={namesFor(detailSkill.coverage)} />
              </div>

              {detailSkill.occurrences.length > 0 ? (
                <section className="gtb-modal-section" aria-label="启停范围">
                  <div className="gtb-modal-section-head">
                    <div><span>启停范围</span><strong>{detailSkill.occurrences.length} 个板块可在此管理</strong></div>
                    {detailSkill.coverage.length > detailSkill.occurrences.length ? (
                      <small>另有 {detailSkill.coverage.length - detailSkill.occurrences.length} 个板块由运行树提供，只读展示。</small>
                    ) : null}
                  </div>
                  <div className="gtb-occurrence-list">
                    {detailSkill.occurrences.map((occurrence) => {
                      const key = probeKey(occurrence.presetId, occurrence.skill.dirName)
                      return (
                        <div className="gtb-occurrence" key={occurrence.presetId + occurrence.skill.dir}>
                          <div>
                            <span className="gtb-board-chip">{boardLabel(occurrence.presetId, faceBy)}</span>
                            <code title={occurrence.skill.skillFile}><Icon name="folder" size={13} />{occurrence.skill.skillFile}</code>
                          </div>
                          <button
                            type="button"
                            className="gtb-btn gtb-btn-compact"
                            onClick={() => void toggleSkill(occurrence.presetId, occurrence.skill)}
                            disabled={busy === key}
                          >
                            {busy === key ? '写入中…' : '停用'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ) : (
                <div className="gtb-modal-readonly">
                  <span className="gtb-badge">运行树只读</span>
                  <span>这项技能由应用或当前运行树直接提供，没有可写回的板块登记路径。</span>
                </div>
              )}

              {detailSkillFirst ? (
                <section className="gtb-modal-section gtb-modal-source" aria-label="技能正文">
                  <div className="gtb-modal-section-head">
                    <div><span>技能正文</span><strong>SKILL.md</strong></div>
                    <code title={detailSkillFirst.skill.skillFile}><Icon name="folder" size={13} />{detailSkillFirst.skill.skillFile}</code>
                  </div>
                  {detailSkillBody ? (
                    <pre className="gtb-pre" tabIndex={0} aria-label={`${detailSkill.name} 正文`}>{detailSkillBody.text}</pre>
                  ) : (
                    <div className="gtb-pre gtb-pre-loading" role="status">
                      {skillDetailLoadingFile === detailSkillFirst.skill.skillFile ? '读取正文中…' : '准备读取…'}
                    </div>
                  )}
                </section>
              ) : null}
            </div>

            <footer className="gtb-modal-foot">
              <span>停用只会移除板块登记，不删除技能文件；变更在新会话生效。</span>
              <button type="button" className="gtb-btn" onClick={() => setSkillDetailKey(null)}>关闭</button>
            </footer>
          </section>
        </div>
      ) : null}
    </div>
  )
}

const STYLES = `
.gtb-root{
  --gtb-paper:var(--dsw-alias-bg-base);
  --gtb-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,var(--gtb-paper));
  --gtb-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 95%,var(--gtb-paper));
  --gtb-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gtb-surface-strong));
  --gtb-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gtb-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 19%,transparent);
  --gtb-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gtb-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 67%,var(--gtb-paper));
  --gtb-accent:var(--dsw-alias-state-business-primary);
  --gtb-accent-wash:color-mix(in srgb,var(--gtb-accent) 9%,transparent);
  --gtb-success:color-mix(in srgb,var(--dsw-alias-state-success-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-danger:color-mix(in srgb,var(--dsw-alias-state-error-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-ink:var(--dsw-alias-tooltip-bg);
  --gtb-on-ink:var(--dsw-alias-tooltip-label);
  --gtb-accent-on-ink:color-mix(in srgb,var(--gtb-accent) 48%,var(--gtb-on-ink));
  --gtb-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gtb-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  --gtb-ease:cubic-bezier(.22,.78,.22,1);
  position:relative;isolation:isolate;width:100%;height:100%;min-height:0;overflow:hidden;
  container-type:inline-size;container-name:gaea-toolbox;color:var(--dsw-alias-label-primary);
  font-family:var(--gtb-sans);font-size:13px;line-height:1.5;
  background:
    radial-gradient(920px 430px at 8% -16%,color-mix(in srgb,var(--gtb-accent) 12%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gtb-paper) 96%,var(--gtb-surface-soft)),var(--gtb-paper));
}
.gtb-root *,.gtb-root *::before,.gtb-root *::after{box-sizing:border-box;}
.gtb-root button,.gtb-root input,.gtb-root select{font:inherit;}
.gtb-root button,.gtb-root summary{touch-action:manipulation;}
.gtb-root :is(button,input,select,summary,[tabindex]):focus-visible{outline:2px solid var(--gtb-accent);outline-offset:2px;}
.gtb-root::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.25;
  background-image:linear-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent) 1px,transparent 1px);
  background-size:32px 32px;-webkit-mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 58%);mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 58%);}
.gtb-shell{position:relative;z-index:0;width:min(100%,1560px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:22px 30px 24px;animation:gtb-enter .42s var(--gtb-ease) both;}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;}
.gtb-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gtb-mark{width:56px;height:56px;flex:none;display:grid;place-items:center;border-radius:18px;background:linear-gradient(145deg,color-mix(in srgb,var(--gtb-ink) 87%,var(--gtb-accent)),var(--gtb-ink));color:var(--gtb-accent-on-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gtb-on-ink) 12%,transparent),0 22px 40px -24px color-mix(in srgb,var(--gtb-ink) 74%,transparent);}
.gtb-id-text{min-width:0;}
.gtb-kicker{color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;letter-spacing:.13em;}
.gtb-id-text h1{margin:3px 0 2px;font-size:38px;font-weight:740;line-height:1;letter-spacing:-.052em;text-wrap:balance;}
.gtb-id-text p{margin:0;max-width:68ch;color:var(--gtb-muted);font-size:12.5px;line-height:1.55;text-wrap:pretty;}
.gtb-header-side{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:18px;}
.gtb-summary{min-width:0;display:grid;grid-template-columns:repeat(4,minmax(88px,1fr));}
.gtb-metric{min-width:0;padding:2px 17px;border-left:1px solid var(--gtb-line);}
.gtb-metric:first-child{border-left:0;}
.gtb-metric>span{display:block;color:var(--gtb-muted);font-size:10.5px;font-weight:630;letter-spacing:.035em;white-space:nowrap;}
.gtb-metric strong{display:block;margin-top:4px;font-family:var(--gtb-mono);font-size:26px;font-weight:650;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gtb-metric strong small{font-size:12px;font-weight:520;letter-spacing:0;color:var(--gtb-muted);}
.gtb-metric-pending{color:var(--gtb-muted);font-weight:520;letter-spacing:0;}
.gtb-metric>small{display:block;margin-top:4px;color:var(--gtb-muted);font-size:10.5px;white-space:nowrap;}
.gtb-refresh{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:0 13px;border:1px solid var(--gtb-line-strong);border-radius:11px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:630;cursor:pointer;box-shadow:inset 0 1px 0 var(--gtb-sheen);transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-refresh:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 38%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-refresh:active:not(:disabled){transform:translateY(0);}
.gtb-refresh:disabled{opacity:.55;cursor:not-allowed;}
.gtb-refresh.is-busy svg{animation:gtb-spin 1s linear infinite;}
.gtb-notice{position:absolute;top:86px;right:30px;z-index:20;max-width:min(470px,calc(100% - 32px));display:flex;align-items:center;gap:9px;padding:10px 13px;border-radius:12px;background:var(--gtb-ink);color:var(--gtb-on-ink);font-size:12px;line-height:1.5;box-shadow:0 22px 46px -24px color-mix(in srgb,var(--gtb-ink) 78%,transparent);animation:gtb-toast-in .22s var(--gtb-ease) both;}
.gtb-notice svg{flex:none;color:var(--gtb-accent-on-ink);}
.gtb-error{flex:none;display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 28%,var(--gtb-line));border-radius:12px;background:color-mix(in srgb,var(--gtb-danger) 8%,var(--gtb-surface-strong));font-size:12px;}
.gtb-error>svg{flex:none;color:var(--gtb-danger);}
.gtb-error>span{min-width:0;overflow-wrap:anywhere;}
.gtb-error .gtb-btn{margin-left:auto;flex:none;}
.gtb-workspace{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line);border-radius:22px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 36px 82px -60px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);animation:gtb-enter .48s .04s var(--gtb-ease) both;}
.gtb-workspace-bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 42%,transparent));border-bottom:1px solid var(--gtb-line);}
.gtb-nav{min-width:0;display:flex;align-items:center;gap:4px;padding:4px;border-radius:13px;background:var(--gtb-surface-soft);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-nav-item{position:relative;min-width:0;min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 12px 0 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--gtb-muted);font-size:12.5px;font-weight:610;white-space:nowrap;cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-nav-item strong{font-weight:inherit;}
.gtb-nav-item:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gtb-accent) 5%,transparent);}
.gtb-nav-item:active{transform:translateY(1px);}
.gtb-nav-item.is-active{border-color:var(--gtb-ink);background:var(--gtb-ink);color:var(--gtb-on-ink);box-shadow:0 9px 18px -16px color-mix(in srgb,var(--gtb-ink) 72%,transparent);}
.gtb-nav-icon{width:18px;height:18px;flex:none;display:grid;place-items:center;color:var(--gtb-muted);}
.gtb-nav-item.is-active .gtb-nav-icon{color:var(--gtb-accent-on-ink);}
.gtb-nav-count{min-width:22px;height:20px;display:inline-grid;place-items:center;padding:0 6px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;font-weight:610;font-variant-numeric:tabular-nums;}
.gtb-nav-item.is-active .gtb-nav-count{background:color-mix(in srgb,var(--gtb-on-ink) 14%,transparent);color:var(--gtb-on-ink);}
.gtb-filter{width:min(100%,340px);min-height:38px;display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid var(--gtb-line);border-radius:11px;background:color-mix(in srgb,var(--gtb-surface-strong) 88%,transparent);color:var(--gtb-muted);transition:border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease),color .18s var(--gtb-ease);}
.gtb-filter:focus-within{border-color:color-mix(in srgb,var(--gtb-accent) 42%,var(--gtb-line-strong));box-shadow:0 0 0 3px var(--gtb-accent-wash);color:var(--dsw-alias-label-primary);}
.gtb-filter>svg{flex:none;}
.gtb-filter-label{flex:none;padding-right:7px;border-right:1px solid var(--gtb-line);color:var(--gtb-muted);font-size:10.5px;font-weight:650;letter-spacing:.04em;}
.gtb-filter input{width:100%;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;padding:8px 0;outline:0;}
.gtb-root .gtb-filter input:focus-visible{outline:0;}
.gtb-filter input::placeholder{color:var(--gtb-muted);opacity:.82;}
.gtb-filter-clear{width:26px;height:26px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease);}
.gtb-filter-clear:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-soft);}
.gtb-canvas{flex:1;min-height:0;min-width:0;overflow-y:auto;padding:22px 24px 28px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;}
.gtb-canvas::-webkit-scrollbar{width:8px;}
.gtb-canvas::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-canvas-head{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:17px;}
.gtb-heading{min-width:0;}
.gtb-eyebrow{display:flex;align-items:center;gap:7px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:680;letter-spacing:.1em;}
.gtb-heading h2{margin:4px 0 4px;font-size:25px;font-weight:720;line-height:1.1;letter-spacing:-.036em;}
.gtb-heading p{margin:0;max-width:72ch;color:var(--gtb-muted);font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-merge-note{max-width:390px;flex:none;display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--gtb-line);border-radius:13px;background:color-mix(in srgb,var(--gtb-accent-wash) 62%,var(--gtb-surface-strong));}
.gtb-merge-icon{width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--gtb-accent-wash);color:var(--gtb-accent);}
.gtb-merge-note strong{display:block;font-size:11.5px;font-weight:680;line-height:1.35;}
.gtb-merge-note div>span{display:block;margin-top:2px;color:var(--gtb-muted);font-size:10.5px;line-height:1.5;text-wrap:pretty;}
.gtb-control-bar{display:flex;align-items:center;justify-content:space-between;gap:12px 14px;flex-wrap:wrap;margin-bottom:15px;padding-bottom:14px;border-bottom:1px solid var(--gtb-line);}
.gtb-status-filter{min-width:0;display:flex;align-items:center;gap:3px;padding:3px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-surface-soft);overflow-x:auto;}
.gtb-status-filter button{min-height:31px;display:inline-flex;align-items:center;gap:7px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--gtb-muted);font-size:11.5px;font-weight:620;cursor:pointer;white-space:nowrap;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);}
.gtb-status-filter button small{min-width:18px;display:inline-grid;place-items:center;color:inherit;font-family:var(--gtb-mono);font-size:9.5px;opacity:.72;font-variant-numeric:tabular-nums;}
.gtb-status-filter button:hover{color:var(--dsw-alias-label-primary);}
.gtb-status-filter button.is-active{background:var(--gtb-surface-strong);color:var(--gtb-accent);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 6px 14px -12px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent);}
.gtb-board-flat{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;}
.gtb-board-flat-label{padding-right:7px;color:var(--gtb-muted);font-size:10px;font-weight:660;letter-spacing:.04em;white-space:nowrap;}
.gtb-board-flat button{min-height:30px;padding:0 9px;border:1px solid var(--gtb-line);border-radius:8px;background:var(--gtb-surface-strong);color:var(--gtb-muted);font-size:10.8px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-board-flat button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gtb-line-strong);background:color-mix(in srgb,var(--gtb-accent) 5%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-board-flat button:active{transform:translateY(0);}
.gtb-board-flat button.is-active{color:var(--gtb-accent);border-color:color-mix(in srgb,var(--gtb-accent) 34%,var(--gtb-line));background:var(--gtb-accent-wash);}
.gtb-progress{position:relative;display:flex;align-items:center;gap:9px;margin:-2px 0 16px;padding:9px 12px 10px;overflow:hidden;border:1px solid color-mix(in srgb,var(--gtb-accent) 22%,var(--gtb-line));border-radius:11px;background:linear-gradient(90deg,var(--gtb-accent-wash),color-mix(in srgb,var(--gtb-accent-wash) 16%,transparent));font-size:11.5px;line-height:1.5;}
.gtb-progress::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,transparent,var(--gtb-accent),transparent);animation:gtb-scan 1.45s var(--gtb-ease) infinite;}
.gtb-progress-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--gtb-accent);box-shadow:0 0 0 4px var(--gtb-accent-wash);animation:gtb-pulse 1.3s ease-in-out infinite;}
.gtb-results{display:grid;gap:18px;}
.gtb-result-meta{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:-4px;color:var(--gtb-muted);font-size:10.5px;}
.gtb-result-meta strong{color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-weight:650;}
.gtb-index{min-width:0;}
.gtb-index-head{display:flex;align-items:center;gap:11px;margin-bottom:9px;padding:0 2px;}
.gtb-index-no{width:28px;height:28px;flex:none;display:grid;place-items:center;border:1px solid var(--gtb-line);border-radius:8px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;background:var(--gtb-accent-wash);}
.gtb-index-head>div{min-width:0;flex:1;}
.gtb-index-head h3{margin:0;font-size:14px;font-weight:690;line-height:1.35;letter-spacing:-.012em;}
.gtb-index-head p{margin:2px 0 0;color:var(--gtb-muted);font-size:10.8px;line-height:1.45;text-wrap:pretty;}
.gtb-index-count{flex:none;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:11px;font-variant-numeric:tabular-nums;}
.gtb-index-body{overflow:hidden;border:1px solid var(--gtb-line);border-radius:16px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen);}
.gtb-card{position:relative;min-width:0;transition:background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);}
.gtb-entity{display:grid;grid-template-columns:minmax(0,1fr) minmax(215px,.54fr);align-items:center;gap:20px;padding:14px 16px;border-bottom:1px solid var(--gtb-line);}
.gtb-entity:last-child{border-bottom:0;}
.gtb-entity:hover{background:color-mix(in srgb,var(--gtb-accent) 3.8%,var(--gtb-surface-strong));}
.gtb-entity-main{min-width:0;}
.gtb-entity-title{min-width:0;display:flex;align-items:center;gap:7px;flex-wrap:wrap;}
.gtb-kind-mark{width:27px;height:27px;flex:none;display:grid;place-items:center;border-radius:8px;background:var(--gtb-surface-soft);color:var(--gtb-muted);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-kind-mark.is-skill{background:var(--gtb-accent-wash);color:var(--gtb-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 17%,transparent);}
.gtb-entity-title code{min-width:0;color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11.7px;font-weight:640;line-height:1.5;overflow-wrap:anywhere;}
.gtb-entity-title strong{min-width:0;font-size:13.5px;font-weight:680;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-source-tag{display:inline-flex;align-items:center;min-height:20px;padding:1px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:9.5px;font-weight:620;line-height:1.2;white-space:nowrap;}
.gtb-entity-main p{margin:6px 0 0 34px;max-width:92ch;color:color-mix(in srgb,var(--dsw-alias-label-primary) 78%,var(--gtb-muted));font-size:11.5px;line-height:1.55;text-wrap:pretty;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;}
.gtb-entity-main p.is-empty{font-style:italic;opacity:.72;}
.gtb-coverage{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;}
.gtb-coverage-label{color:var(--gtb-muted);font-size:9.5px;font-weight:650;letter-spacing:.04em;}
.gtb-board-chip{display:inline-flex;align-items:center;min-height:21px;padding:1px 7px;border:1px solid var(--gtb-line);border-radius:6px;background:var(--gtb-surface-soft);color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:9.8px;font-weight:610;line-height:1.2;white-space:nowrap;}
.gtb-board-more{display:inline-grid;place-items:center;min-width:24px;height:21px;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:650;cursor:help;}
.gtb-coverage-empty{color:var(--gtb-muted);font-size:10px;}
.gtb-badge{min-height:23px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:2px 7px;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:9.8px;font-weight:630;line-height:1.2;white-space:nowrap;}
.gtb-badge svg{width:13px;height:13px;flex:none;}
.gtb-badge.ok{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,transparent);}
.gtb-badge.bad{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,transparent);}
.gtb-badge.off{opacity:.72;}
.gtb-btn{min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border:1px solid var(--gtb-line-strong);border-radius:9px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease),color .18s var(--gtb-ease);}
.gtb-btn:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 38%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-btn:active:not(:disabled){transform:translateY(0);}
.gtb-btn:disabled{opacity:.5;cursor:not-allowed;}
.gtb-btn-compact{min-height:28px;padding:0 9px;font-size:10.8px;border-color:var(--gtb-line);}
.gtb-btn-ghost,.gtb-btn-quiet{border-color:transparent;background:transparent;color:var(--gtb-muted);}
.gtb-btn-ghost:hover:not(:disabled),.gtb-btn-quiet:hover:not(:disabled){border-color:var(--gtb-line);background:var(--gtb-surface-soft);transform:none;color:var(--dsw-alias-label-primary);}
.gtb-entity-side{min-width:0;display:flex;flex-direction:column;align-items:flex-end;gap:8px;}
.gtb-modal-backdrop{position:absolute;inset:0;z-index:40;display:grid;place-items:center;padding:24px;background:color-mix(in srgb,var(--gtb-ink) 38%,transparent);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);animation:gtb-fade-in .18s var(--gtb-ease) both;}
.gtb-skill-modal{width:min(940px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line-strong);border-radius:22px;background:var(--gtb-surface-strong);box-shadow:0 34px 90px -32px color-mix(in srgb,var(--gtb-ink) 72%,transparent),inset 0 1px 0 var(--gtb-sheen);animation:gtb-modal-in .24s var(--gtb-ease) both;}
.gtb-modal-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:19px 21px 17px;border-bottom:1px solid var(--gtb-line);background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 38%,transparent));}
.gtb-modal-identity{min-width:0;display:flex;align-items:flex-start;gap:12px;}
.gtb-modal-mark{width:42px;height:42px;flex:none;display:grid;place-items:center;border-radius:13px;color:var(--gtb-accent);background:var(--gtb-accent-wash);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 20%,transparent);}
.gtb-modal-kicker{display:block;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:9.5px;font-weight:680;letter-spacing:.1em;}
.gtb-modal-head h2{margin:3px 0 0;font-size:23px;font-weight:720;line-height:1.2;letter-spacing:-.03em;overflow-wrap:anywhere;}
.gtb-modal-tags{min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:7px;}
.gtb-modal-close{width:36px;height:36px;flex:none;display:grid;place-items:center;padding:0;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--gtb-muted);cursor:pointer;transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);}
.gtb-modal-close:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-strong);border-color:var(--gtb-line);transform:rotate(3deg);}
.gtb-modal-body{flex:1;min-height:0;overflow-y:auto;display:grid;gap:14px;padding:18px 21px 20px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;}
.gtb-modal-body::-webkit-scrollbar{width:8px;}
.gtb-modal-body::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-modal-summary{min-width:0;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;}
.gtb-modal-summary p{margin:0;max-width:68ch;color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:12.5px;line-height:1.65;text-wrap:pretty;}
.gtb-modal-summary p.is-empty{font-style:italic;opacity:.72;}
.gtb-modal-summary .gtb-coverage{flex:none;max-width:46%;}
.gtb-modal-section{min-width:0;padding:14px;border:1px solid var(--gtb-line);border-radius:14px;background:var(--gtb-surface-soft);}
.gtb-modal-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:10px;}
.gtb-modal-section-head>div{min-width:0;}
.gtb-modal-section-head span{display:block;color:var(--gtb-muted);font-size:9.5px;font-weight:660;letter-spacing:.055em;}
.gtb-modal-section-head strong{display:block;margin-top:2px;font-size:12px;font-weight:680;}
.gtb-modal-section-head small{max-width:48ch;color:var(--gtb-muted);font-size:10px;line-height:1.5;text-align:right;}
.gtb-modal-section-head>code{min-width:0;display:flex;align-items:center;gap:6px;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:9.8px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gtb-modal-section-head>code svg{flex:none;}
.gtb-modal-source .gtb-pre{margin-top:0;}
.gtb-modal-readonly{display:flex;align-items:center;gap:9px;padding:11px 13px;border:1px dashed var(--gtb-line-strong);border-radius:12px;color:var(--gtb-muted);font-size:11px;line-height:1.55;}
.gtb-modal-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 21px;border-top:1px solid var(--gtb-line);background:color-mix(in srgb,var(--gtb-surface-soft) 62%,var(--gtb-surface-strong));}
.gtb-modal-foot>span{color:var(--gtb-muted);font-size:10.5px;line-height:1.5;}
.gtb-occurrence-list{display:grid;gap:5px;}
.gtb-occurrence{min-width:0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 8px;border:1px solid var(--gtb-line);border-radius:9px;background:color-mix(in srgb,var(--gtb-surface-strong) 72%,transparent);}
.gtb-occurrence>div{min-width:0;display:flex;align-items:center;gap:8px;}
.gtb-occurrence code{min-width:0;display:flex;align-items:center;gap:6px;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:9.8px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gtb-occurrence code svg{flex:none;}
.gtb-pre{max-width:100%;overflow:visible;margin:10px 0 0;padding:12px 13px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-paper);color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2;}
.gtb-pre-loading{min-height:68px;display:flex;align-items:center;color:var(--gtb-muted);font-family:var(--gtb-sans);}
.gtb-mcp-list{display:grid;gap:11px;}
.gtb-mcp-card{padding:17px 18px;overflow:hidden;border:1px solid var(--gtb-line);border-radius:17px;background:var(--gtb-surface-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen);}
.gtb-mcp-card::before{content:"";position:absolute;left:0;top:16px;bottom:16px;width:3px;border-radius:0 3px 3px 0;background:var(--gtb-line-strong);transition:background-color .18s var(--gtb-ease);}
.gtb-mcp-card.is-ready::before{background:var(--gtb-success);}
.gtb-mcp-card.is-error::before,.gtb-mcp-card.is-partial::before{background:var(--gtb-danger);}
.gtb-mcp-card.is-off{background:color-mix(in srgb,var(--gtb-surface-strong) 76%,var(--gtb-paper));box-shadow:none;}
.gtb-mcp-card.is-off::before{background:var(--gtb-line);}
.gtb-mcp-card:hover{border-color:var(--gtb-line-strong);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 20px 36px -34px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gtb-mcp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.gtb-service-identity{min-width:0;display:flex;align-items:center;gap:11px;}
.gtb-title-stack{min-width:0;}
.gtb-status-orb{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);box-shadow:inset 0 0 0 1px var(--gtb-line);}
.gtb-status-orb.is-ready{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-success) 18%,transparent);}
.gtb-status-orb.is-error,.gtb-status-orb.is-partial{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-danger) 18%,transparent);}
.gtb-status-orb.is-off{opacity:.62;}
.gtb-card-title{min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-title strong{font-size:14px;font-weight:690;line-height:1.4;letter-spacing:-.012em;overflow-wrap:anywhere;}
.gtb-title-stack p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;}
.gtb-inline-code{max-width:100%;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10px;line-height:1.4;overflow-wrap:anywhere;}
.gtb-card-actions{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;}
.gtb-mcp-facts{display:grid;grid-template-columns:repeat(3,minmax(88px,auto)) minmax(220px,1fr);align-items:center;gap:0;margin-top:13px;padding:10px 0;border-top:1px solid var(--gtb-line);border-bottom:1px solid var(--gtb-line);}
.gtb-mcp-facts>div{padding:0 15px;border-left:1px solid var(--gtb-line);}
.gtb-mcp-facts>div:first-child{padding-left:0;border-left:0;}
.gtb-mcp-facts span{display:block;color:var(--gtb-muted);font-size:9.5px;font-weight:630;letter-spacing:.035em;}
.gtb-mcp-facts strong{display:block;margin-top:2px;font-family:var(--gtb-mono);font-size:11px;font-weight:650;line-height:1.4;white-space:nowrap;}
.gtb-mcp-facts .gtb-fact-coverage{padding-right:0;}.gtb-fact-coverage .gtb-coverage-label{display:inline;letter-spacing:0;}
.gtb-command{display:flex;align-items:flex-start;gap:8px;margin-top:11px;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.3px;line-height:1.55;}
.gtb-command svg{flex:none;margin-top:2px;color:var(--gtb-accent);}
.gtb-command code{min-width:0;font:inherit;color:var(--gtb-muted);word-break:break-all;}
.gtb-multi-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:10px;}
.gtb-inline-error{display:flex;align-items:flex-start;gap:9px;margin-top:11px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 20%,transparent);border-radius:10px;background:color-mix(in srgb,var(--gtb-danger) 8%,transparent);}
.gtb-inline-error>svg{flex:none;margin-top:1px;color:var(--gtb-danger);}
.gtb-inline-error strong{display:block;font-size:11.5px;font-weight:660;}
.gtb-inline-error p{margin:2px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;overflow-wrap:anywhere;}
.gtb-muted-line{margin-top:10px;color:var(--gtb-muted);font-size:11.5px;}
.gtb-tool-details{margin-top:12px;padding-top:10px;border-top:1px solid var(--gtb-line);}
.gtb-details-head{display:flex;align-items:center;gap:8px;min-height:28px;color:var(--gtb-muted);font-size:11.5px;font-weight:610;}
.gtb-details-head>span:last-child{margin-left:auto;font-size:9.8px;font-weight:560;}
.gtb-details-label{color:var(--dsw-alias-label-primary);}
.gtb-details-count{min-width:21px;height:19px;display:inline-grid;place-items:center;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-variant-numeric:tabular-nums;}
.gtb-tools{margin:8px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;}
.gtb-tool{min-width:0;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:color-mix(in srgb,var(--gtb-surface-soft) 68%,transparent);}
.gtb-tool-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gtb-tools code{font-family:var(--gtb-mono);font-size:11px;font-weight:630;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.gtb-tool p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;text-wrap:pretty;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;}
.gtb-tool .gtb-badge{min-height:19px;padding:1px 6px;font-size:9.5px;}
.gtb-note{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-left:2px solid var(--gtb-accent);border-radius:0 10px 10px 0;background:linear-gradient(90deg,var(--gtb-accent-wash),transparent);color:var(--gtb-muted);font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gtb-note strong{flex:none;color:var(--dsw-alias-label-primary);font-weight:670;}
.gtb-empty{min-height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:34px 18px;text-align:center;color:var(--gtb-muted);}
.gtb-empty-icon{width:50px;height:50px;display:grid;place-items:center;border-radius:16px;background:var(--gtb-accent-wash);color:var(--gtb-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 16%,transparent);}
.gtb-empty strong{display:block;margin-top:13px;color:var(--dsw-alias-label-primary);font-size:15px;font-weight:680;letter-spacing:-.012em;}
.gtb-empty p{margin:6px 0 0;max-width:48ch;font-size:12px;line-height:1.65;text-wrap:pretty;}
.gtb-empty .gtb-btn{margin-top:14px;}
.gtb-loading{display:grid;gap:9px;}
.gtb-skeleton{display:grid;grid-template-columns:32px minmax(0,1fr) 120px;align-items:center;gap:12px;padding:15px 16px;border:1px solid var(--gtb-line);border-radius:14px;background:var(--gtb-surface-strong);}
.gtb-skeleton>div{min-width:0;}
.gtb-skeleton-orb,.gtb-skeleton-line{display:block;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)));background-size:220% 100%;animation:gtb-shimmer 1.35s var(--gtb-ease) infinite;}
.gtb-skeleton-orb{width:32px;height:32px;border-radius:10px;}
.gtb-skeleton-line{height:10px;width:100%;margin-top:8px;border-radius:99px;}
.gtb-skeleton-line.is-short{width:34%;height:12px;margin-top:0;}
.gtb-skeleton-line.is-tiny{width:100%;height:8px;margin-top:0;}
.gtb-skeleton-line.is-mid{width:72%;}
.gtb-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
@keyframes gtb-enter{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-fade-in{from{opacity:0;}to{opacity:1;}}
@keyframes gtb-modal-in{from{opacity:0;transform:translateY(10px) scale(.985);}to{opacity:1;transform:translateY(0) scale(1);}}
@keyframes gtb-toast-in{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-spin{to{transform:rotate(360deg);}}
@keyframes gtb-shimmer{from{background-position:180% 0;}to{background-position:-40% 0;}}
@keyframes gtb-scan{0%{transform:translateX(-100%);}100%{transform:translateX(100%);}}
@keyframes gtb-pulse{0%,100%{opacity:.42;}50%{opacity:1;}}
@container gaea-toolbox (max-width:1220px){
  .gtb-topbar{flex-wrap:wrap;align-items:flex-start;gap:16px;}
  .gtb-header-side{width:100%;justify-content:space-between;gap:16px;}
  .gtb-summary{flex:1;grid-template-columns:repeat(4,minmax(0,1fr));}
  .gtb-metric:first-child{padding-left:0;}
  .gtb-mcp-facts{grid-template-columns:repeat(3,minmax(88px,1fr));}
  .gtb-fact-coverage{grid-column:1/-1;margin-top:9px;padding:9px 0 0!important;border-left:0!important;border-top:1px solid var(--gtb-line);}
  .gtb-fact-coverage .gtb-coverage{justify-content:flex-start;}
}
@container gaea-toolbox (max-width:980px){
  .gtb-shell{padding:18px 18px;gap:12px;}
  .gtb-workspace-bar{flex-wrap:wrap;align-items:stretch;gap:9px;padding:10px;}
  .gtb-nav{width:100%;}
  .gtb-nav-item{flex:1;}
  .gtb-filter{width:100%;max-width:none;}
  .gtb-canvas{padding:18px 18px 22px;}
  .gtb-canvas-head{align-items:flex-start;}
  .gtb-merge-note{max-width:340px;}
  .gtb-entity{grid-template-columns:minmax(0,1fr);gap:9px;}
  .gtb-entity-side{align-items:flex-start;flex-direction:row;justify-content:space-between;}
  .gtb-coverage{justify-content:flex-start;}
}
@container gaea-toolbox (max-width:740px){
  .gtb-mark{width:48px;height:48px;border-radius:15px;}
  .gtb-id-text h1{font-size:32px;}
  .gtb-header-side{gap:10px;}
  .gtb-metric{padding:2px 10px;}
  .gtb-metric strong{font-size:23px;}
  .gtb-metric>small{white-space:normal;}
  .gtb-canvas-head{flex-direction:column;gap:11px;}
  .gtb-merge-note{max-width:none;width:100%;}
  .gtb-control-bar{align-items:stretch;flex-direction:column;}
  .gtb-board-flat{width:100%;justify-content:flex-start;}
  .gtb-modal-backdrop{padding:12px;}
  .gtb-skill-modal{border-radius:18px;}
  .gtb-modal-head,.gtb-modal-body,.gtb-modal-foot{padding-left:15px;padding-right:15px;}
  .gtb-modal-summary{flex-direction:column;gap:10px;}
  .gtb-modal-summary .gtb-coverage{max-width:none;justify-content:flex-start;}
  .gtb-modal-section-head{align-items:flex-start;flex-direction:column;gap:4px;}
  .gtb-modal-section-head small{text-align:left;}
  .gtb-modal-section-head>code{width:100%;white-space:normal;overflow-wrap:anywhere;}
  .gtb-mcp-head{flex-wrap:wrap;}
  .gtb-card-actions{margin-left:auto;}
  .gtb-mcp-facts{grid-template-columns:repeat(2,minmax(90px,1fr));row-gap:9px;}
  .gtb-mcp-facts>div:nth-child(3){padding-left:0;border-left:0;}
  .gtb-tools{grid-template-columns:1fr;}
}
@container gaea-toolbox (max-width:540px){
  .gtb-shell{padding:13px 10px 12px;gap:10px;}
  .gtb-topbar{gap:13px;}
  .gtb-identity{align-items:flex-start;gap:10px;}
  .gtb-mark{width:44px;height:44px;border-radius:14px;}
  .gtb-id-text h1{font-size:29px;}
  .gtb-id-text p{font-size:12px;}
  .gtb-header-side{flex-direction:column-reverse;align-items:stretch;}
  .gtb-refresh{align-self:flex-end;min-height:40px;}
  .gtb-summary{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:12px;}
  .gtb-metric{padding:1px 12px;}
  .gtb-metric:nth-child(odd){padding-left:0;border-left:0;}
  .gtb-metric:nth-child(even){padding-right:0;}
  .gtb-notice{top:12px;right:10px;left:10px;max-width:none;}
  .gtb-error{align-items:flex-start;flex-wrap:wrap;}
  .gtb-error .gtb-btn{margin-left:26px;}
  .gtb-workspace{border-radius:17px;}
  .gtb-workspace-bar{padding:9px;}
  .gtb-nav{gap:2px;padding:3px;border-radius:12px;}
  .gtb-nav-item{min-height:44px;padding:0 7px;gap:5px;font-size:11px;}
  .gtb-nav-icon{width:17px;height:17px;}
  .gtb-filter{min-height:44px;}
  .gtb-filter-label{display:none;}
  .gtb-canvas{padding:16px 12px 20px;}
  .gtb-heading h2{font-size:22px;}
  .gtb-result-meta>span:last-child{display:none;}
  .gtb-status-filter{width:100%;}
  .gtb-status-filter button{flex:1;justify-content:center;min-height:38px;padding:0 8px;}
  .gtb-board-flat button{min-height:36px;}
  .gtb-index-head{align-items:flex-start;}
  .gtb-entity{padding:13px;}
  .gtb-entity-main p{margin-left:0;}
  .gtb-entity-side{align-items:flex-start;flex-direction:column;}
  .gtb-btn,.gtb-refresh{min-height:40px;}
  .gtb-btn-compact{min-height:36px;}
  .gtb-modal-backdrop{padding:6px;}
  .gtb-skill-modal{border-radius:15px;}
  .gtb-modal-head{padding-top:14px;padding-bottom:13px;}
  .gtb-modal-head h2{font-size:20px;}
  .gtb-modal-mark{width:36px;height:36px;border-radius:11px;}
  .gtb-modal-body{padding-top:14px;padding-bottom:15px;}
  .gtb-modal-section{padding:11px;}
  .gtb-modal-foot{align-items:stretch;flex-direction:column;gap:8px;}
  .gtb-occurrence{align-items:flex-start;flex-direction:column;}
  .gtb-occurrence>div{align-items:flex-start;flex-wrap:wrap;}
  .gtb-occurrence code{width:100%;white-space:normal;overflow-wrap:anywhere;}
  .gtb-mcp-card{padding:14px 13px;border-radius:15px;}
  .gtb-mcp-head{gap:10px;}
  .gtb-card-actions{width:100%;justify-content:flex-start;margin-left:0;}
  .gtb-mcp-facts{padding:10px 0;}
  .gtb-mcp-facts>div{padding:0 10px;}
  .gtb-note{flex-direction:column;gap:3px;}
  .gtb-empty{min-height:250px;padding:28px 12px;}
  .gtb-skeleton{grid-template-columns:32px minmax(0,1fr);}
  .gtb-skeleton> .gtb-skeleton-line{display:none;}
}
@container gaea-toolbox (max-width:410px){
  .gtb-nav-count{display:none;}
  .gtb-nav-item{padding:0 5px;}
  .gtb-status-filter button small{display:none;}
  .gtb-index-head p{font-size:10.3px;}
}
@media (prefers-reduced-motion:reduce){
  .gtb-root *,.gtb-root *::before,.gtb-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
/* 手机档（2026-12-19 真机）：hero+统计块吃掉 ~440px 固定高度，内滚窗只剩 ~348px。
   压扁 hero 并把滚动权交还整页（root 接管滚动，嵌套小窗取消，hero 随内容滚走）。 */
/* root 是容器本身——容器查询规则不作用于容器元素，滚动权移交必须走普通媒体查询 */
@media (max-width:700px){
  .gtb-root{overflow-y:auto;}
  /* root 接管滚动后，absolute 的弹层遮罩贴在内容原点、滚走就看不见——fixed 回视口（2026-12-31 审计） */
  .gtb-modal-backdrop{position:fixed;}
}
@container gaea-toolbox (max-width:700px){
  .gtb-shell{height:auto;min-height:100%;padding:8px 12px 16px;gap:10px;}
  /* 头部收成一行：标识 + 刷新图标钮，统计另起一行（真机上整行大按钮加两行头占掉 133px） */
  .gtb-topbar{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"identity refresh" "summary summary";align-items:center;gap:10px 12px;}
  .gtb-identity{grid-area:identity;}
  .gtb-header-side{display:contents;}
  .gtb-summary{grid-area:summary;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;}
  .gtb-refresh{grid-area:refresh;width:44px;min-width:44px;height:44px;min-height:44px;padding:0;}
  .gtb-refresh span{display:none;}
  .gtb-mark{width:40px;height:40px;border-radius:12px;}
  .gtb-kicker{display:none;}
  .gtb-id-text h1{font-size:24px;margin:2px 0;}
  .gtb-id-text p{display:none;}
  .gtb-metric strong{font-size:17px;margin-top:2px;}
  .gtb-metric span{font-size:9.5px;}
  .gtb-metric > small{display:none;}
  /* 页签吸顶：切页签不必滚回顶部；搜索随内容滚走 */
  .gtb-workspace{flex:none;overflow:visible;border-radius:14px;}
  .gtb-workspace-bar{display:contents;}
  .gtb-nav{position:sticky;top:0;z-index:6;margin:0 -12px;padding:8px 12px;border-radius:0;background:color-mix(in srgb,var(--gtb-surface-strong) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 -1px 0 var(--gtb-line);}
  .gtb-filter{margin:10px 12px 0;max-width:none;}
  .gtb-canvas{overflow:visible;padding:12px 12px 18px;}
  /* 画布头的眉标、口号与合并提示收起：筛选行直接接在搜索后面 */
  .gtb-eyebrow,.gtb-heading p,.gtb-merge-note{display:none;}
  .gtb-canvas-head{margin-bottom:10px;}
  .gtb-heading h2{font-size:18px;}
}
`

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.5h16v10H4Z" />
      <path d="M8.5 8.5V6.2h7v2.3M9.5 13h5" />
    </svg>
  )
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ToolboxPanel))
  // 面板注册表来源=sidebar.panellist 登记（id/label/order）：不登记这条，
  // 导轨 selectPanel(key) 找不到面板。main + sidebar.panellist 双登记。
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 52, label: '工具箱' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
