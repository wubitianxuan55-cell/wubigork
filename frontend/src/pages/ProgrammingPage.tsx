import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Spin, Tag } from 'antd'
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CodeOutlined,
  CopyOutlined,
  FolderOpenOutlined,
  GithubOutlined,
  GlobalOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { app } from '../gaea/lib/bridge'
import { openExternal } from '../gaea/lib/bridge/proxy'
import type {
  ProgrammingWebPreflight,
  ProgrammingWebStatus,
} from '../gaea/lib/types'
import './programming-page.css'

export const DSH_VERSION = '0.2.3-alpha.4'
export const DSH_WUBI_VERSION = '2.2.0'
export const DSH_NODE_VERSION = '24.24.0'
export const DSH_NODE_ENGINE = '^24.22.3 || >=26.13.1'
export const DSH_REPO_URL = `https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v${DSH_VERSION}`
export const DSH_NPM_VERSION_URL = `https://www.npmjs.com/package/@deepseek-ai/dsh/v/${DSH_VERSION}`
export const DSH_WUBI_UPSTREAM_URL = 'https://github.com/mmparko/dsh-purge'
export const DSH_WUBI_CHECKOUT = String.raw`C:\AI\wubigrok\dsh-wubi`
export const REA_VERSION = '7.1.0'
export const REA_TOOL_COUNT = 285
export const REA_REPO_URL = 'https://github.com/morluto/rea'
export const DSH_LOCAL_URL = 'http://dsh.wails.localhost:3091'
export const DSH_INSTALL_COMMAND = `npm install --prefix C:\\AI\\dsh @deepseek-ai/dsh@${DSH_VERSION}`
export const DSH_START_COMMAND = 'C:\\AI\\dsh\\start-web.cmd'
export const PROGRAMMING_OFFICIAL_PLUGINS = [
  { name: 'dshmarket', label: '插件市场', version: '1.88.0', role: '发现与安装社区插件', exempt: false },
  { name: '@changfenhuang/dsh-genui', label: 'GenUI', version: '0.18.0', role: '交互卡片与生成式界面', exempt: false },
  { name: 'dsh-context', label: '上下文洞察', version: '0.93.0', role: '上下文构成与演化', exempt: false },
  { name: 'dsh-unlag', label: 'UnLag', version: '1.17.18', role: '交互性能修正', exempt: false },
  { name: '@michengai/dsh-skills-manager', label: '技能管理', version: '1.5.9', role: '技能安装与治理', exempt: false },
  { name: 'dsh-better-sidebar', label: '增强侧栏', version: '0.34.0-alpha.4', role: '文件、终端、变更与侧聊', exempt: false },
  { name: 'dsh-bloom-theme', label: 'Bloom 主题', version: '0.33.0', role: '视觉主题与材质', exempt: false },
  { name: 'dsh-nebula-memory', label: '记忆星云', version: '2.11.5', role: '本机记忆与检索', exempt: false },
  { name: 'dsh-ops', label: 'Ops 工作流', version: '0.5.7', role: '标准、PTC 与运维预设', exempt: true },
] as const

function errText(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '')
  }
  return ''
}

function preflightIssue(pre: ProgrammingWebPreflight): string {
  if (!pre.node_found) return `未找到隔离 Node.js；DSH ${DSH_VERSION} 需要 ${pre.node_engine || DSH_NODE_ENGINE}。`
  if (!pre.node_version_ok) {
    return `当前 Node.js ${pre.node_version || '未知'} 不满足 ${pre.node_engine || DSH_NODE_ENGINE}，推荐 ${pre.node_recommended || DSH_NODE_VERSION}。`
  }
  if (!pre.install_ready) return `未找到隔离安装：${pre.root}`
  if (!pre.profile_ready) return '独立 Web profile 尚未初始化。'
  if (!pre.plugin_ready) {
    if (!pre.plugin_version) return 'Web profile 尚未链接本地 dsh-wubi 插件。'
    return `当前 dsh-wubi ${pre.plugin_version}，适配目标为 ${pre.plugin_expected}。`
  }
  if (!pre.plugin_stack_ok) {
    const drift = (pre.plugins || [])
      .filter((plugin) => !plugin.ok)
      .map((plugin) => `${plugin.name} ${plugin.version || '缺失'}→${plugin.expected}`)
      .join('，')
    return `官方插件栈版本未同步${drift ? `：${drift}` : ''}。`
  }
  if (!pre.rea_ready) return 'REA MCP 注册或 reverse-engineer-anything 技能尚未就绪。'
  if (!pre.isolated) return '安装根、DSH_HOME 或 DSH_BASE 超出了隔离目录。'
  if (!pre.version_ok) return `当前 DSH ${pre.version || '未知'}，适配目标为 ${pre.expected}。`
  if (!pre.port_free) return '端口 3091 已被非 gaea 实例占用。'
  return ''
}

function ExternalLink({
  href,
  children,
  className = '',
}: {
  href: string
  children: ReactNode
  className?: string
}) {
  return (
    <a
      className={`programming-link ${className}`.trim()}
      href={href}
      onClick={(event) => {
        event.preventDefault()
        openExternal(href)
      }}
    >
      <span>{children}</span>
      <ArrowRightOutlined aria-hidden="true" />
    </a>
  )
}

function CopyCommand({ command, label }: { command: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
  }, [])

  const copy = useCallback(async () => {
    try {
      let copiedByClipboard = false
      if (navigator.clipboard?.writeText) {
        try {
          await Promise.race([
            navigator.clipboard.writeText(command),
            new Promise<void>((_, reject) => {
              window.setTimeout(() => reject(new Error('clipboard timeout')), 600)
            }),
          ])
          copiedByClipboard = true
        } catch {
          // WebView clipboard permission can be denied; use the local fallback.
        }
      }
      if (!copiedByClipboard) {
        const area = document.createElement('textarea')
        area.value = command
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        area.remove()
        if (!ok) throw new Error('copy failed')
      }
      setCopied(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }, [command])

  return (
    <Button
      type="text"
      size="small"
      className="programming-copy"
      icon={copied ? <CheckOutlined /> : <CopyOutlined />}
      onClick={() => void copy()}
      aria-label={copied ? `${label}已复制` : `复制${label}`}
    >
      {copied ? '已复制' : '复制'}
    </Button>
  )
}

function CommandBlock({
  eyebrow,
  command,
  label,
}: {
  eyebrow: string
  command: string
  label: string
}) {
  return (
    <div className="programming-command">
      <div className="programming-command__head">
        <span>{eyebrow}</span>
        <CopyCommand command={command} label={label} />
      </div>
      <code>{command}</code>
    </div>
  )
}

function SetupContent({
  error,
  preflight,
  busy,
  onRetry,
}: {
  error: string
  preflight: ProgrammingWebPreflight | null
  busy: boolean
  onRetry: () => void
}) {
  const pluginVersion = preflight?.plugin_version || DSH_WUBI_VERSION
  const pluginVersionOK = preflight?.plugin_version_ok ?? true
  const nodeVersion = preflight?.node_version || `v${DSH_NODE_VERSION}`
  const pluginItems = PROGRAMMING_OFFICIAL_PLUGINS.map((spec) => {
    const actual = preflight?.plugins?.find((plugin) => plugin.name === spec.name)
    return {
      ...spec,
      version: actual?.version || spec.version,
      ok: actual?.ok ?? true,
      checked: Boolean(actual),
      exempt: actual?.exempt ?? spec.exempt,
    }
  })
  const checkedPlugins = pluginItems.filter((plugin) => plugin.checked)
  const okPlugins = pluginItems.filter((plugin) => plugin.ok)
  const stackVerified = checkedPlugins.length === pluginItems.length && okPlugins.length === pluginItems.length
  const stackWarning = checkedPlugins.length > 0 && okPlugins.length !== pluginItems.length
  const stackLabel = checkedPlugins.length
    ? `${okPlugins.length}/${pluginItems.length} 已同步`
    : `${pluginItems.length} 个兼容版本`
  return (
    <div className="programming-scroll">
      <div className="programming-shell">
        <section className="programming-hero" aria-labelledby="programming-entry-title">
          <div className="programming-eyebrow">
            <CodeOutlined aria-hidden="true" />
            DeepSeek Harness · Alpha Channel
          </div>
          <h2 id="programming-entry-title">Alpha 编程工作台</h2>
          <p className="programming-lede">
            官方 alpha 内核、隔离 Node 运行时与完整插件栈已经打包成一条启动链。安装、会话和插件补丁
            全部留在 <code>C:\AI\dsh</code>，不改动本机官方桌面版。
          </p>
          <div className="programming-badges" aria-label="编程入口状态">
            <span className="programming-badge is-ok">
              <CheckCircleOutlined aria-hidden="true" />
              官方 alpha {DSH_VERSION}
            </span>
            <span className={`programming-badge${preflight?.node_version_ok === false ? ' is-warn' : ' is-ok'}`}>
              {preflight?.node_version_ok === false ? (
                <WarningOutlined aria-hidden="true" />
              ) : (
                <CheckCircleOutlined aria-hidden="true" />
              )}
              Node {nodeVersion} · 隔离运行时
            </span>
            <span className={`programming-badge${pluginVersionOK ? '' : ' is-warn'}`}>
              <SafetyCertificateOutlined aria-hidden="true" />
              dsh-wubi {pluginVersion} · {pluginVersionOK ? '已适配' : '需更新'}
            </span>
            <span className="programming-badge is-ok">
              <CheckCircleOutlined aria-hidden="true" />
              REA MCP {REA_VERSION} · {REA_TOOL_COUNT} tools
            </span>
          </div>
          <div className="programming-hero-metrics" aria-label="编程工作台摘要">
            <div>
              <strong>{PROGRAMMING_OFFICIAL_PLUGINS.length + 1}</strong>
              <span>Web profile 组件</span>
            </div>
            <div>
              <strong>{REA_TOOL_COUNT}</strong>
              <span>REA MCP 工具</span>
            </div>
            <div>
              <strong>0</strong>
              <span>官方桌面版改动</span>
            </div>
          </div>
          {error && (
            <div className="programming-alert" role="alert">
              <WarningOutlined aria-hidden="true" />
              <span>{error}</span>
              <Button size="small" loading={busy} onClick={onRetry}>重试启动</Button>
            </div>
          )}
        </section>

        <div className="programming-grid">
          <section className="programming-card programming-install" aria-labelledby="programming-install-title">
            <div className="programming-card__head">
              <div>
                <span className="programming-kicker">网页版</span>
                <h3 id="programming-install-title">下载与隔离安装</h3>
              </div>
              <span className="programming-version">v{DSH_VERSION}</span>
            </div>
            <p className="programming-copy-text">
              当前官方 alpha 为 {DSH_VERSION}，Node.js 要求 <code>{DSH_NODE_ENGINE}</code>。
              此隔离栈已固定使用 Node {DSH_NODE_VERSION}，命令只安装到 gaea 专用目录。
            </p>
            <CommandBlock eyebrow="安装到独立目录" command={DSH_INSTALL_COMMAND} label="安装命令" />
            <CommandBlock eyebrow="手动启动（可选）" command={DSH_START_COMMAND} label="启动命令" />
            <div className="programming-links">
              <ExternalLink href={DSH_REPO_URL} className="is-primary">
                <GithubOutlined aria-hidden="true" />
                打开 {DSH_VERSION} 官方发布说明
              </ExternalLink>
              <ExternalLink href={DSH_NPM_VERSION_URL}>
                <GlobalOutlined aria-hidden="true" />
                查看 {DSH_VERSION} 安装包
              </ExternalLink>
              <ExternalLink href={REA_REPO_URL}>
                <GithubOutlined aria-hidden="true" />
                REA 逆向工程工具
              </ExternalLink>
            </div>
          </section>

          <aside className="programming-card programming-boundary" aria-labelledby="programming-boundary-title">
            <div className="programming-card__head">
              <div>
                <span className="programming-kicker">隔离边界</span>
                <h3 id="programming-boundary-title">两个 DSH 完全分开</h3>
              </div>
              <SafetyCertificateOutlined className="programming-boundary__icon" aria-hidden="true" />
            </div>
            <dl className="programming-paths">
              <div>
                <dt>安装根</dt>
                <dd><code>{preflight?.root || String.raw`C:\AI\dsh`}</code></dd>
              </div>
              <div>
                <dt>Web DSH_HOME</dt>
                <dd><code>{preflight?.home || String.raw`C:\AI\dsh\home`}</code></dd>
              </div>
              <div>
                <dt>DSH_AGENTS_HOME</dt>
                <dd><code>{preflight?.agents_home || String.raw`C:\AI\dsh\home\agents`}</code></dd>
              </div>
              <div>
                <dt>插件仓库</dt>
                <dd><code>{DSH_WUBI_CHECKOUT}</code></dd>
              </div>
            </dl>
            <div className="programming-isolation-note">
              <FolderOpenOutlined aria-hidden="true" />
              <p>
                <code>DSH_WUBI_ISOLATED_ROOT</code> 已锁定为安装根。启动、应用、还原和停止都不会触碰
                <code>C:\Users\wubi\.dsh</code>、共享的 <code>C:\Users\wubi\.agents</code> 或官方桌面安装目录。
              </p>
            </div>
            <ExternalLink href={DSH_WUBI_UPSTREAM_URL}>
              <GithubOutlined aria-hidden="true" />
              查看原始项目与署名
            </ExternalLink>
          </aside>
        </div>

        <section className="programming-card programming-plugins" aria-labelledby="programming-plugins-title">
          <div className="programming-card__head">
            <div>
              <span className="programming-kicker">Alpha 兼容线</span>
              <h3 id="programming-plugins-title">官方插件栈</h3>
            </div>
            <span className={`programming-stack-state${stackWarning ? ' is-warn' : ''}`}>
              {stackVerified ? <CheckCircleOutlined aria-hidden="true" /> : <WarningOutlined aria-hidden="true" />}
              {stackLabel}
            </span>
          </div>
          <div className="programming-plugin-grid" role="list">
            {pluginItems.map((plugin) => (
              <article
                key={plugin.name}
                className={`programming-plugin${plugin.ok ? '' : ' is-warn'}`}
                role="listitem"
              >
                <div className="programming-plugin__head">
                  <strong>{plugin.label}</strong>
                  <span className={`programming-plugin__state${!plugin.checked ? '' : plugin.ok ? ' is-ok' : ' is-warn'}`}>
                    {plugin.ok ? <CheckCircleOutlined aria-hidden="true" /> : <WarningOutlined aria-hidden="true" />}
                    {!plugin.checked ? '待核验' : plugin.ok ? '已同步' : '需更新'}
                  </span>
                </div>
                <code>{plugin.name}</code>
                <p>{plugin.role}</p>
                <div className="programming-plugin__foot">
                  <span>v{plugin.version}</span>
                  {plugin.exempt && <em>alpha.4 精确豁免</em>}
                </div>
              </article>
            ))}
          </div>
          <p className="programming-footnote">
            dsh-ops 0.5.7 是当前 npm latest，官方宿主声明尚未覆盖 alpha.4；隔离 profile 仅对
            <code>dsh-ops@0.5.7 + DSH {DSH_VERSION}</code> 这一对精确版本放行。
          </p>
        </section>

        <section className="programming-card programming-steps" aria-labelledby="programming-steps-title">
          <div className="programming-card__head">
            <div>
              <span className="programming-kicker">自动连接</span>
              <h3 id="programming-steps-title">进入工作台前会检查</h3>
            </div>
          </div>
          <ol>
            <li>
              <span>01</span>
              <div>
                <strong>运行时</strong>
                <p>Node {nodeVersion}、{DSH_VERSION} 安装文件与独立 profile。</p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>插件</strong>
                <p>{pluginItems.length} 个 Web 插件逐版本核验，dsh-wubi {pluginVersion} 与 REA MCP 已链接。</p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>隔离</strong>
                <p>安装根、DSH_HOME、DSH_AGENTS_HOME、DSH_BASE 全部位于 C:\AI\dsh。</p>
              </div>
            </li>
            <li>
              <span>04</span>
              <div>
                <strong>内嵌</strong>
                <p>取得本进程专属访问令牌后，直接在 gaea 窗口加载。</p>
              </div>
            </li>
          </ol>
          <p className="programming-footnote">
            dsh-wubi 为本地维护的第三方插件，保留 dsh-purge 原作者署名；与本机桌面版及 DeepSeek 均无隶属关系。
          </p>
        </section>
      </div>
    </div>
  )
}

export default function ProgrammingPage() {
  const [status, setStatus] = useState<ProgrammingWebStatus | null>(null)
  const [preflight, setPreflight] = useState<ProgrammingWebPreflight | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [frameKey, setFrameKey] = useState(0)
  const bootRef = useRef(false)

  const refreshStatus = useCallback(async () => {
    const next = await app.GetProgrammingWebStatus()
    setStatus(next)
    return next
  }, [])

  const start = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const pre = await app.GetProgrammingWebPreflight()
      setPreflight(pre)
      const current = await app.GetProgrammingWebStatus()
      setStatus(current)
      if (current.running) {
        if (!current.owned) setError('端口 3091 已被 gaea 之外的实例占用，未进行接管。')
        return
      }
      const issue = preflightIssue(pre)
      if (issue) {
        setError(issue)
        return
      }
      await app.StartProgrammingWeb()
      const next = await refreshStatus()
      if (!next.running || !next.owned || !next.url.includes('token=')) {
        setError('DSH Web 已启动，但 gaea 尚未取得可用访问入口。')
        return
      }
    } catch (cause) {
      setError(errText(cause) || 'DSH Web 启动失败')
    } finally {
      setBusy(false)
    }
  }, [refreshStatus])

  const openInBrowser = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const url = await app.OpenProgrammingWebExternal()
      if (!url) throw new Error('DSH Web 未返回可打开的地址')
      await refreshStatus()
      openExternal(url)
    } catch (cause) {
      setError(errText(cause) || '外部浏览器打开失败')
    } finally {
      setBusy(false)
    }
  }, [refreshStatus])

  useEffect(() => {
    if (bootRef.current) return
    bootRef.current = true
    void (async () => {
      try {
        const current = await refreshStatus()
        if (current.running) {
          if (!current.owned) setError('端口 3091 已被非 gaea 实例占用。')
          return
        }
        await start()
      } catch (cause) {
        setError(errText(cause) || '无法读取 DSH Web 状态')
      }
    })()
  }, [refreshStatus, start])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!busy) void refreshStatus().catch(() => {})
    }, 3500)
    return () => window.clearInterval(timer)
  }, [busy, refreshStatus])

  const stop = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      await app.StopProgrammingWeb()
      await refreshStatus()
    } catch (cause) {
      setError(errText(cause) || '停止 DSH Web 失败')
    } finally {
      setBusy(false)
    }
  }, [refreshStatus])

  const live = Boolean(status?.running && status.owned && status.url.includes('token='))
  const statusText = status?.starting
    ? '正在启动'
    : live
      ? `运行中 · ${status?.version || DSH_VERSION}`
      : status?.running
        ? '端口被占用'
        : '准备启动'

  return (
    <main className={`programming-page${live ? ' is-live' : ''}`} aria-labelledby="programming-title">
      <header className="programming-toolbar">
        <div className="programming-title-lockup">
          <span className="programming-title-icon"><CodeOutlined aria-hidden="true" /></span>
          <div>
            <h1 id="programming-title">编程</h1>
            <span className={`programming-runtime-state${live ? ' is-live' : ''}`}>
              <i aria-hidden="true" />
              {statusText}
            </span>
          </div>
        </div>
        <div className="programming-toolbar-actions">
          <Tag bordered={false}>{status?.version || DSH_VERSION}</Tag>
          <Button
            size="small"
            icon={<GlobalOutlined />}
            loading={busy || status?.starting}
            title="未运行时将先启动；打开后可关闭 gaea，编程工作台会继续运行"
            onClick={() => void openInBrowser()}
          >
            外部浏览器打开
          </Button>
          {live && (
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => setFrameKey((key) => key + 1)}
            >
              刷新
            </Button>
          )}
          {status?.owned ? (
            <Button size="small" danger icon={<StopOutlined />} loading={busy} onClick={() => void stop()}>
              停止
            </Button>
          ) : (
            <Button
              size="small"
              type="primary"
              icon={<PlayCircleOutlined />}
              loading={busy || status?.starting}
              onClick={() => void start()}
            >
              启动
            </Button>
          )}
        </div>
      </header>

      {live ? (
        <div className="programming-frame-shell">
          <iframe
            key={frameKey}
            className="programming-frame"
            title="DeepSeek Harness Web"
            src={status?.url}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals allow-popups-to-escape-sandbox"
            allow="clipboard-read; clipboard-write"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : busy || status?.starting ? (
        <div className="programming-loading" role="status" aria-live="polite">
          <Spin size="large" />
          <strong>正在启动隔离的 DeepSeek Harness Web</strong>
          <span>正在校验 {DSH_VERSION}、Node {DSH_NODE_VERSION}、官方插件栈与独立数据目录，并为当前进程取得访问令牌。</span>
        </div>
      ) : (
        <SetupContent error={error} preflight={preflight} busy={busy} onRetry={() => void start()} />
      )}
    </main>
  )
}
