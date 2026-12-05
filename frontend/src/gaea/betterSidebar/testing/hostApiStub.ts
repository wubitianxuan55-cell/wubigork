// hostApiStub — 测试用：宿主半（Go 的 /sidebar/api）的最小桩。
//
// 只为 jsdom 测试里把官方产物的文件页 / Git 页 / 编辑器页撑到能渲染；回包形状照
// internal/gaea/sidebarhost 的 Go 结构体摆，但不代表宿主半的真实行为（那部分由 Go 测试
// 与真机探针覆盖）。没列到的方法一律回 not-mounted，和 boot.test.tsx 的口径一致。

export interface HostApiStubEntry {
  name: string
  isDir: boolean
}

export interface HostApiStubOptions {
  sessionId: string
  cwd: string
  /** 工作根下的一层；其它目录一律回空层。 */
  entries?: readonly HostApiStubEntry[]
  /** 文本文件的内容（按文件名取；取不到的回 not-found）。 */
  files?: Readonly<Record<string, string>>
  /** `subagents.live` 的回包；缺省只给根会话的空 live 表。 */
  subagentsLive?: Readonly<Record<string, unknown>>
}

export interface HostApiStubCall {
  method: string
  url: string
  body: unknown
}

const ok = (value: unknown): Response =>
  new Response(JSON.stringify({ ok: true, value }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

const fail = (code: string, message: string): Response =>
  new Response(JSON.stringify({ ok: false, error: { code, message } }), {
    status: 503,
    headers: { 'content-type': 'application/json' },
  })

const textBytes = (text: string): number => new TextEncoder().encode(text).length

export function createHostApiStub(options: HostApiStubOptions) {
  const calls: HostApiStubCall[] = []
  const files = options.files ?? {}
  const entries = options.entries ?? []

  const readText = (path: string): string | undefined => {
    const name = path.replace(/\\/g, '/').split('/').pop() ?? ''
    return files[name]
  }

  const handle = (method: string, body: unknown): Response => {
    const params = (body ?? {}) as Record<string, unknown>
    switch (method) {
      case 'settings.get':
        return ok({ value: {}, revision: 0 })
      case 'session.cwd':
        return ok({ sessionId: options.sessionId, cwd: options.cwd, root: options.cwd, parent: null })
      case 'session.phase':
        return ok({ blank: false })
      case 'fs.trees': {
        const paths: string[] = Array.isArray(params.paths) ? params.paths.map(String) : []
        return ok({
          levels: paths.map((path) => ({
            path,
            entries: path.replace(/\\/g, '/').replace(/\/+$/, '') === options.cwd.replace(/\\/g, '/').replace(/\/+$/, '')
              ? entries.map((entry) => ({
                  name: entry.name,
                  path: `${options.cwd}\\${entry.name}`,
                  isDir: entry.isDir,
                  hidden: false,
                  isSymlink: false,
                  broken: false,
                }))
              : [],
            truncated: false,
          })),
        })
      }
      case 'fs.tree':
        return ok({ path: options.cwd, entries: [], truncated: false })
      case 'fs.read': {
        const text = readText(String(params.path ?? ''))
        if (text === undefined) return fail('not-found', '文件不存在')
        return ok({ kind: 'text', content: text, size: textBytes(text), mtimeMs: 1 })
      }
      case 'fs.readPage': {
        const text = readText(String(params.path ?? ''))
        if (text === undefined) return fail('not-found', '文件不存在')
        return ok({
          kind: 'text', text, offset: 0, nextOffset: text.length, eof: true,
          size: textBytes(text), mtimeMs: 1, encoding: 'utf-8',
        })
      }
      case 'git.status':
        return ok({ isRepo: false, entries: [], truncated: false })
      case 'git.worktrees':
        return ok([])
      case 'git.graph':
      case 'git.history':
      case 'git.log':
        return ok({ commits: [], truncated: false })
      case 'changes.ops':
        return ok({ events: [], lastSeq: -1 })
      case 'subagents.live':
        return ok({ live: options.subagentsLive ?? { [options.sessionId]: {} } })
      case 'sidechat.start':
        return ok({ childId: 'sa_20990101_000000_0000000001_deadbeef' })
      case 'sidechat.prompt':
        return ok({ accepted: true, messageId: 'scm_test' })
      case 'sidechat.cancel':
      case 'sidechat.dispose':
        return ok({ accepted: true })
      case 'sidechat.info':
        return ok({ live: true, status: 'idle', provider: 'deepseek', model: 'chat', preset: 'sidechat' })
      case 'sidechat.events':
        return ok({
          events: [{
            type: 'user/message',
            seq: 1,
            time: 1,
            surfaceOp: 'append',
            data: {
              id: 'side-user-1',
              content: [{ type: 'text', text: '侧聊历史尾' }],
              source: { kind: 'user' },
            },
          }, {
            type: 'assistant/message',
            seq: 2,
            time: 2,
            surfaceOp: 'append',
            data: {
              turn: 1,
              step: 1,
              message: {
                id: 'side-assistant-1',
                content: [{ type: 'text', text: '历史回答' }],
              },
            },
          }],
          live: [],
          pending: [],
        })
      case 'sidechat.dequeue':
        return ok({ accepted: true, removed: 0 })
      case 'sidechat.models':
        return ok({
          available: true,
          groups: [{ id: 'deepseek', name: 'DeepSeek', models: [{ id: 'chat', name: 'Chat' }] }],
          failures: [],
        })
      case 'sidechat.model':
        return ok({
          accepted: true,
          selection: {
            provider: String(params.provider ?? ''),
            model: String(params.model ?? ''),
            ...(typeof params.reasoningEffort === 'string' ? { reasoningEffort: params.reasoningEffort } : {}),
          },
        })
      default:
        return fail('not-mounted', `${method}：测试桩未接入`)
    }
  }

  const fetchStub = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const marker = url.indexOf('sidebar/api/')
    const method = marker < 0 ? '' : url.slice(marker + 'sidebar/api/'.length).split(/[?#]/)[0]
    const raw = init?.body
    let body: unknown
    if (typeof raw === 'string') {
      try {
        body = JSON.parse(raw)
      } catch {
        body = raw
      }
    } else if (raw !== undefined && raw !== null) {
      body = raw
    } else {
      const query = url.split('?')[1]
      body = query === undefined ? undefined : Object.fromEntries(new URLSearchParams(query))
    }
    calls.push({ method, url, body })
    return handle(method, body)
  }

  return { fetch: fetchStub, calls }
}

export type HostApiStub = ReturnType<typeof createHostApiStub>
