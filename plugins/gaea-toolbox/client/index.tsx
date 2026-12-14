// gaea-toolbox 客户端半边 — 工具箱管理面板（挂一级导轨，模型中心同构精简版）。
// 三工作区：工具（预设×MCP 行活取 tools/list）/ 技能（SKILL.md 清单+启停+展开
// 正文）/ MCP（行配置+探活+启停）。写链=profile patch 受控行编辑，面板回执
// 统一播报「新会话生效」。
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const PANEL_ID = 'gaea-toolbox'

type McpRow = {
  rowId: string
  serverName: string
  command: string
  env: Record<string, string>
  toolCallTimeoutMs: number | null
  failOnStartupError: boolean | null
  disabled: boolean
  toggleable: boolean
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

const PRESET_LABEL: Record<string, string> = {
  'preset-chat': '聊天',
  'preset-standard': '编程',
  'preset-cost': '造价',
  'preset-proposal': '方案',
  'preset-wenxue': '文学',
}

const WORKSPACES = [
  { id: 'tools', label: '工具', hint: '预设 × MCP 行的全量工具目录（活取）' },
  { id: 'skills', label: '技能', hint: '各预设技能目录：SKILL.md 清单、展开正文、启停' },
  { id: 'mcp', label: 'MCP', hint: 'MCP 行配置、探活与启停（新会话生效）' },
] as const

type Tab = (typeof WORKSPACES)[number]['id']

export function ToolboxPanel() {
  const [tab, setTab] = useState<Tab>('tools')
  const [presets, setPresets] = useState<Preset[]>([])
  const [probes, setProbes] = useState<Record<string, ProbeResult>>({})
  const [probing, setProbing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('')
  const [openSkill, setOpenSkill] = useState<string | null>(null)
  const [skillBody, setSkillBody] = useState<{ file: string; text: string } | null>(null)
  const [busy, setBusy] = useState('')

  const loadInventory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const inv = await rpc<{ presets: Preset[] }>('inventory')
      setPresets(inv.presets)
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setLoading(false)
    }
  }, [])

  const runProbe = useCallback(async () => {
    setProbing(true)
    setError('')
    try {
      const r = await rpc<{ results: ProbeResult[] }>('probe')
      const map: Record<string, ProbeResult> = {}
      for (const item of r.results) map[item.presetId + '/' + item.rowId] = item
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

  const flash = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 6000)
  }

  const toggleMcp = async (p: Preset, row: McpRow) => {
    setBusy(p.id + '/' + row.rowId)
    try {
      await rpc('toggleMcp', { preset: p.id, rowId: row.rowId, enable: row.disabled })
      flash(`${p.id} / ${row.rowId} 已${row.disabled ? '启用' : '停用'}——配置已写，新会话生效`)
      await loadInventory()
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const toggleSkill = async (sk: Skill) => {
    setBusy(sk.preset + '/' + sk.dirName)
    try {
      await rpc('toggleSkill', { preset: sk.preset, dir: sk.dir, enable: !sk.enabled })
      flash(`${sk.name} 已${sk.enabled ? '停用' : '启用'}——配置已写，新会话生效`)
      await loadInventory()
    } catch (e) {
      setError(String((e as Error).message || e))
    } finally {
      setBusy('')
    }
  }

  const openSkillBody = async (sk: Skill) => {
    if (openSkill === sk.skillFile) {
      setOpenSkill(null)
      setSkillBody(null)
      return
    }
    setOpenSkill(sk.skillFile)
    setSkillBody(null)
    try {
      const r = await rpc<{ text: string; truncated: boolean }>('readSkill', { skillFile: sk.skillFile })
      setSkillBody({ file: sk.skillFile, text: r.text })
    } catch (e) {
      setSkillBody({ file: sk.skillFile, text: '读取失败: ' + String((e as Error).message || e) })
    }
  }

  const probeKey = (presetId: string, rowId: string) => presetId + '/' + rowId
  const probeOf = (presetId: string, row: McpRow) => probes[probeKey(presetId, row.rowId)]

  const filteredPresets = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return presets
    return presets
      .map((p) => {
        const rows = p.mcpRows.filter((r) => (r.rowId + ' ' + r.serverName).toLowerCase().includes(q))
        const skills = p.skills.filter((s) => (s.name + ' ' + s.description).toLowerCase().includes(q))
        return { ...p, mcpRows: rows, skills }
      })
      .filter((p) => p.mcpRows.length > 0 || p.skills.length > 0)
  }, [presets, filter])

  const toolTotal = useMemo(
    () => Object.values(probes).reduce((n, r) => n + (r.ok && r.count ? r.count : 0), 0),
    [probes],
  )

  return (
    <div className="gtb-root">
      <style>{STYLES}</style>
      <header className="gtb-topbar">
        <div className="gtb-identity">
          <div className="gtb-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 5.5 18.5 9.5 8 20H4v-4Z" />
              <path d="M12.5 7.5l4 4" />
            </svg>
          </div>
          <div className="gtb-id-text">
            <h1>工具箱</h1>
            <p>技能 · MCP · 工具目录管理（写配置，新会话生效）</p>
          </div>
        </div>
        <div className="gtb-topstats">
          <span>{toolTotal} 个 MCP 工具（活取）</span>
          <span>{presets.reduce((n, p) => n + p.skills.length, 0)} 个技能</span>
          <button type="button" className="gtb-btn" onClick={() => { void loadInventory(); void runProbe() }} disabled={loading || probing}>
            {loading || probing ? '刷新中…' : '刷新'}
          </button>
        </div>
      </header>
      {notice ? <div className="gtb-notice">{notice}</div> : null}
      {error ? <div className="gtb-error" role="alert">{error}</div> : null}
      <div className="gtb-body">
        <nav className="gtb-nav" aria-label="工具箱工作区">
          {WORKSPACES.map((w) => (
            <button
              key={w.id}
              type="button"
              className={'gtb-nav-item' + (tab === w.id ? ' is-active' : '')}
              onClick={() => setTab(w.id)}
            >
              <strong>{w.label}</strong>
              <span>{w.hint}</span>
            </button>
          ))}
          <div className="gtb-filter">
            <input
              type="text"
              placeholder="按名字/描述过滤…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="过滤"
            />
          </div>
        </nav>
        <section className="gtb-canvas" aria-label={tab}>
          {loading ? <div className="gtb-empty">读取配置中…</div> : null}
          {!loading && tab === 'tools' ? (
            <div className="gtb-list">
              {filteredPresets.map((p) => (
                <div key={p.id} className="gtb-group">
                  <h3>{PRESET_LABEL[p.id] || p.id} <span className="gtb-dim">{p.id}</span></h3>
                  {p.mcpRows.filter((r) => !r.disabled).length === 0 ? (
                    <p className="gtb-dim">无启用的 MCP 行。</p>
                  ) : (
                    p.mcpRows.filter((r) => !r.disabled).map((r) => {
                      const pr = probeOf(p.id, r)
                      return (
                        <div key={r.rowId} className="gtb-card">
                          <div className="gtb-card-head">
                            <strong>{r.serverName || r.rowId}</strong>
                            <span className={'gtb-badge' + (pr ? (pr.ok ? ' ok' : ' bad') : '')}>
                              {pr ? (pr.ok ? `${pr.count} 个工具 · ${pr.ms}ms` : '探活失败') : '未探活'}
                            </span>
                          </div>
                          {pr && pr.ok && pr.tools ? (
                            <ul className="gtb-tools">
                              {pr.tools.map((tl) => (
                                <li key={tl.name}>
                                  <code>{tl.name}</code>
                                  {tl.readOnly ? <span className="gtb-badge">只读</span> : null}
                                  {tl.description ? <span className="gtb-dim"> — {tl.description}</span> : null}
                                </li>
                              ))}
                            </ul>
                          ) : pr && !pr.ok ? (
                            <p className="gtb-dim">{pr.error}</p>
                          ) : null}
                        </div>
                      )
                    })
                  )}
                </div>
              ))}
              {probing ? <div className="gtb-empty">探活中…（逐行握手 + tools/list）</div> : null}
            </div>
          ) : null}
          {!loading && tab === 'skills' ? (
            <div className="gtb-list">
              {filteredPresets.map((p) => (
                <div key={p.id} className="gtb-group">
                  <h3>{PRESET_LABEL[p.id] || p.id} <span className="gtb-dim">{p.id}</span></h3>
                  {p.skills.length === 0 ? (
                    <p className="gtb-dim">该预设没有挂本地面板可管的技能目录（或全部停用）。</p>
                  ) : (
                    p.skills.map((sk) => (
                      <div key={sk.skillFile} className="gtb-card">
                        <div className="gtb-card-head">
                          <strong>{sk.name}</strong>
                          <span className="gtb-badge">启用中</span>
                          <span className="gtb-spacer" />
                          <button type="button" className="gtb-btn" onClick={() => void toggleSkill(sk)} disabled={busy === sk.preset + '/' + sk.dirName}>
                            {busy === sk.preset + '/' + sk.dirName ? '写入中…' : '停用'}
                          </button>
                        </div>
                        {sk.description ? <p className="gtb-desc">{sk.description}</p> : null}
                        <p className="gtb-dim gtb-path">{sk.skillFile}</p>
                        <button type="button" className="gtb-btn gtb-btn-ghost" onClick={() => void openSkillBody(sk)}>
                          {openSkill === sk.skillFile ? '收起正文' : '展开正文'}
                        </button>
                        {openSkill === sk.skillFile && skillBody && skillBody.file === sk.skillFile ? (
                          <pre className="gtb-pre">{skillBody.text}</pre>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ))}
              <p className="gtb-dim">停用 = 从该预设的 customSkillDirs 移除路径（配置已写、新会话生效）；目录与文件不动，随时可再启用。</p>
            </div>
          ) : null}
          {!loading && tab === 'mcp' ? (
            <div className="gtb-list">
              {filteredPresets.map((p) => (
                <div key={p.id} className="gtb-group">
                  <h3>{PRESET_LABEL[p.id] || p.id} <span className="gtb-dim">{p.id}</span></h3>
                  {p.mcpRows.length === 0 ? (
                    <p className="gtb-dim">该预设没有 mcp-client 行。</p>
                  ) : (
                    p.mcpRows.map((r) => {
                      const pr = probeOf(p.id, r)
                      return (
                        <div key={r.rowId} className={'gtb-card' + (r.disabled ? ' is-off' : '')}>
                          <div className="gtb-card-head">
                            <strong>{r.rowId}</strong>
                            <span className={'gtb-badge' + (r.disabled ? ' off' : pr ? (pr.ok ? ' ok' : ' bad') : '')}>
                              {r.disabled ? '已停用' : pr ? (pr.ok ? `在位 · ${pr.count} 工具` : '探活失败') : '未探活'}
                            </span>
                            <span className="gtb-spacer" />
                            {r.toggleable ? (
                              <button type="button" className="gtb-btn" onClick={() => void toggleMcp(p, r)} disabled={busy === p.id + '/' + r.rowId}>
                                {busy === p.id + '/' + r.rowId ? '写入中…' : r.disabled ? '启用' : '停用'}
                              </button>
                            ) : (
                              <span className="gtb-badge">锁定（守卫钉定）</span>
                            )}
                          </div>
                          <p className="gtb-dim gtb-path">
                            {r.command || '（无 command）'}
                            {r.toolCallTimeoutMs ? ` · 超时 ${Math.round(r.toolCallTimeoutMs / 1000)}s` : ''}
                            {r.failOnStartupError === false ? ' · 起不来不拖死会话' : r.failOnStartupError === true ? ' · 启动失败即报' : ''}
                          </p>
                          {pr && !pr.ok && !r.disabled ? <p className="gtb-dim">{pr.error}（{pr.ms}ms）</p> : null}
                        </div>
                      )
                    })
                  )}
                </div>
              ))}
              <p className="gtb-dim">启停 = patch 行内 disabled 受控编辑，写后热重载、「新会话生效」；agent-memory 行被 M7 守卫钉定不开放。</p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

const STYLES = `
.gtb-root{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);container-type:inline-size;container-name:gaea-toolbox;}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent),transparent);}
.gtb-identity{display:flex;align-items:center;gap:12px;min-width:0;}
.gtb-mark{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);color:var(--dsw-alias-state-business-primary);flex:none;}
.gtb-id-text h1{margin:0;font-size:20px;line-height:1.2;}
.gtb-id-text p{margin:2px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary);}
.gtb-topstats{display:flex;align-items:center;gap:12px;font-size:12px;color:var(--dsw-alias-label-secondary);}
.gtb-btn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 12px;font-size:12.5px;cursor:pointer;transition:background-color 140ms ease;}
.gtb-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}
.gtb-btn:disabled{opacity:.55;cursor:default;}
.gtb-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);}
.gtb-notice{margin:8px 18px 0;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;}
.gtb-error{margin:8px 18px 0;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;}
.gtb-body{display:flex;flex:1;min-height:0;}
.gtb-nav{width:230px;flex:none;border-right:1px solid var(--dsw-alias-border-l2);padding:12px;display:flex;flex-direction:column;gap:8px;overflow-y:auto;}
.gtb-nav-item{display:flex;flex-direction:column;gap:2px;text-align:left;border:1px solid transparent;background:transparent;border-radius:10px;padding:10px 12px;cursor:pointer;color:var(--dsw-alias-label-secondary);}
.gtb-nav-item strong{font-size:14px;color:inherit;}
.gtb-nav-item span{font-size:11.5px;}
.gtb-nav-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.gtb-nav-item.is-active{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.gtb-filter{margin-top:auto;}
.gtb-filter input{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:7px 10px;font-size:12.5px;}
.gtb-canvas{flex:1;min-width:0;overflow-y:auto;padding:16px 18px;}
.gtb-group{margin-bottom:20px;}
.gtb-group h3{margin:0 0 8px;font-size:15px;}
.gtb-card{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;margin-bottom:8px;}
.gtb-card.is-off{opacity:.68;}
.gtb-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-head strong{font-size:13.5px;}
.gtb-spacer{flex:1;}
.gtb-badge{font-size:11px;border-radius:999px;padding:2px 8px;background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);}
.gtb-badge.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 34%,var(--dsw-alias-border-l2));}
.gtb-badge.bad{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l2));}
.gtb-badge.off{color:var(--dsw-alias-label-secondary);}
.gtb-tools{margin:6px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px;}
.gtb-tools code{font-size:12px;}
.gtb-desc{margin:6px 0 0;font-size:12.5px;color:var(--dsw-alias-label-primary);opacity:.9;}
.gtb-dim{color:var(--dsw-alias-label-secondary);font-size:12px;}
.gtb-path{word-break:break-all;margin:4px 0 6px;}
.gtb-pre{max-height:360px;overflow:auto;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:10px;font-size:12px;white-space:pre-wrap;word-break:break-word;}
.gtb-empty{padding:24px;color:var(--dsw-alias-label-secondary);font-size:13px;}
@media (prefers-reduced-motion:reduce){.gtb-root *,.gtb-root *::before{transition:none!important;}}
`

function PanelIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M14.2 4.4l5.4 5.4-9.9 9.9H4.3v-5.4l9.9-9.9Z" />
      <path d="M11.6 7l5.4 5.4" />
    </svg>
  )
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ToolboxPanel))
  // 面板注册表来源=sidebar.panellist 登记（id/label/order）：不登记这条，
  // 导轨 selectPanel(key) 找不到面板（2026-12-14 实测：只注册 main 时
  // panelIds 缺席、导轨点击落空）。
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 52, label: '工具箱' }, PanelIcon),
  )
}

export const inject = ['slots']
export { apply }
