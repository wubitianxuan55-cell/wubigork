// _shared/client/boardAssignments.ts — 工作区 ↔ 板块归属（各端共用）。
//
// 2026-12-27 用户令「归属要各端共用」：此前归属只存在各浏览器配置的 localStorage
// （gaea.board-workspaces.v1，桌面壳 / 浏览器 / 手机各一份）。现在真源在宿主——
// plugins/gaea-desktop/lib/index.js 的 /api/gaea-board-assignments（落
// home/storages/gaea-desktop/board-assignments.json），各端经同源路由读写同一份。
//
// 这一层给所有插件一份同一个缓存：
//   - 读是同步的：首次渲染就有数据（localStorage 里的旧键照旧当首屏缓存）；
//   - 写按键送宿主（assign 按键整替、settle 记已定），以宿主回的整表为准；
//   - 宿主路由不在（旧宿主半边 / 没有数据家）时退回 localStorage 口径，界面照常能用；
//   - 启动时把本配置的旧数据并进宿主一次（import：宿主这一键为空才采纳，不盖别的端写的现行值）；
//   - 页面回到前台 / 每 15 秒拉一次，别的端改了这边就跟上。
// 同一份源码会被多个插件的包各打一份（esbuild 逐包打包），所以实例挂在
// window.__gaeaBoardAssignments 上：谁先加载谁建，后来的都复用它——全页面只有一份缓存、
// 一个轮询。fork-sidebar（scripts/fork-sidebar.mjs 的字符串补丁包）不能 import，也走这个
// 全局实例，没有就退回 localStorage。
//
// 归属键里的 settled = 这个工作区的归属已经定过（用户设的，或此前自动归入过）。左列启动时的
// 自动归入只碰没定过的——没有这一栏，取消掉的归属重启就会被扫回当前板块（2026-12-27）。
//
// synced / whenSynced（2026-12-28）：本地缓存为空的客户端（全新浏览器配置、清过缓存的手机壳）
// 在宿主表第一次取回之前，读到的归属和 settled 都是空的——settled 的保护在这段时间里不存在。
// 左列启动时的自动归入要是抢在这之前跑，就会把全部工作区扫进当前板块、再经共享表盖到所有端
//（当天实测：一个清了缓存的测试页面加载 12 秒后共享表里 13 个工作区全在「文学」名下）。
// 所以凡是「读表 → 决定写什么」的启动逻辑都要先等 synced()：第一次与宿主打交道（取回整表，
// 或确认路由不在、本地就是全部口径）之后它才为真。
import { useSyncExternalStore } from 'react'

export const ASSIGN_STORAGE_KEY = 'gaea.board-workspaces.v1'
export const ASSIGN_CHANGED_EVENT = 'gaea-board-assignments-changed'
// 宿主实例的全局名（fork-sidebar 按这个名字取）
export const ASSIGN_GLOBAL_KEY = '__gaeaBoardAssignments'
const ASSIGN_API = '/api/gaea-board-assignments'
const MIGRATED_KEY = 'gaea.board-workspaces.host-migrated.v1'
const REFRESH_MS = 15000

export type Assignments = Record<string, string[]>
export type Settled = Record<string, true>
export type AssignStore = { assignments: Assignments; settled: Settled }
// assign：每个工作区的板块表整替（空表 = 移出所有板块）；settle：记成「归属已定过」
export type AssignChange = { assign?: Record<string, string[]>; settle?: string[] }

export interface BoardAssignmentsApi {
  /** 当前归属（同步；宿主没应答时就是本地缓存） */
  read(): AssignStore
  /** 宿主路由是否在应答（false = 本地口径） */
  hosted(): boolean
  /** 按键写入：先乐观更新界面，再送宿主，以宿主回的整表为准 */
  commit(change: AssignChange): Promise<AssignStore>
  /** 整表改写：与缓存逐键比对，只送变化的键（fork 的 __gaeaSaveAssignments 口径） */
  replace(next: AssignStore): Promise<AssignStore>
  /** 把若干工作区记成已定（归属本体不动） */
  settle(ids: string[]): Promise<AssignStore>
  /** 从宿主拉一次；路由不在回 null */
  refresh(): Promise<AssignStore | null>
  /** 把本配置的旧 localStorage 数据并进宿主（每个配置只做一次） */
  migrate(): Promise<void>
  /**
   * 第一次与宿主的同步是否已经做完：取回过整表，或确认路由不在（本地缓存就是全部口径）。
   * 为 false 时 read() 只是本地缓存——全新配置里它是空的。「读表再决定写什么」的启动逻辑
   *（左列自动归入、众神殿归入）必须等它为真。
   */
  synced(): boolean
  /** synced() 为真时resolve；已经是真就立刻resolve */
  whenSynced(): Promise<void>
  subscribe(listener: () => void): () => void
}

// 与 fork 的 __gaeaLoadAssignments / __gaeaLoadSettled 同口径：坏数据当空；旧形态的单个字符串认成一项
export function normalizeAssignments(src: unknown): Assignments {
  const out: Assignments = {}
  if (!src || typeof src !== 'object') return out
  for (const [id, value] of Object.entries(src as Record<string, unknown>)) {
    const list = Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : typeof value === 'string' ? [value] : []
    if (list.length) out[id] = list
  }
  return out
}

export function normalizeSettled(src: unknown): Settled {
  const out: Settled = {}
  if (!src || typeof src !== 'object') return out
  for (const [id, flag] of Object.entries(src as Record<string, unknown>)) {
    if (flag) out[id] = true
  }
  return out
}

export function normalizeStore(raw: unknown): AssignStore {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return { assignments: normalizeAssignments(source.assignments), settled: normalizeSettled(source.settled) }
}

function loadLocal(): AssignStore {
  try {
    return normalizeStore(JSON.parse(localStorage.getItem(ASSIGN_STORAGE_KEY) || '{}'))
  } catch {
    return { assignments: {}, settled: {} }
  }
}

function saveLocal(store: AssignStore): void {
  try {
    localStorage.setItem(ASSIGN_STORAGE_KEY, JSON.stringify({ version: 2, assignments: store.assignments, settled: store.settled }))
  } catch {
    // 存不下（隐私模式 / 配额）：宿主那一份照旧，只是下次首屏没有缓存
  }
}

function readMigratedFlag(): boolean {
  try {
    return localStorage.getItem(MIGRATED_KEY) !== null
  } catch {
    return false
  }
}

function sameList(a: string[] | undefined, b: string[] | undefined): boolean {
  const left = a || []
  const right = b || []
  return left.length === right.length && left.every((x, i) => x === right[i])
}

function sameAssignments(a: Assignments, b: Assignments): boolean {
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((id) => sameList(a[id], b[id]))
}

function sameSettled(a: Settled, b: Settled): boolean {
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((id) => b[id] === true)
}

function sameStore(a: AssignStore, b: AssignStore): boolean {
  return sameAssignments(a.assignments, b.assignments) && sameSettled(a.settled, b.settled)
}

function applyChange(store: AssignStore, change: AssignChange): AssignStore {
  const assignments: Assignments = { ...store.assignments }
  for (const [id, list] of Object.entries(change.assign || {})) {
    if (list.length) assignments[id] = list.slice()
    else delete assignments[id]
  }
  const settled: Settled = { ...store.settled }
  for (const id of change.settle || []) {
    if (id) settled[id] = true
  }
  return { assignments, settled }
}

// 整表 → 逐键改动：板块表变了的键、新定过的键
function diffStore(current: AssignStore, next: AssignStore): AssignChange | null {
  const assign: Record<string, string[]> = {}
  const settle: string[] = []
  const ids = new Set([...Object.keys(current.assignments), ...Object.keys(next.assignments)])
  for (const id of ids) {
    const after = next.assignments[id] || []
    if (!sameList(current.assignments[id] || [], after)) assign[id] = after
  }
  for (const id of Object.keys(next.settled)) {
    if (next.settled[id] && !current.settled[id]) settle.push(id)
  }
  if (!Object.keys(assign).length && !settle.length) return null
  return { assign, settle }
}

function hasChange(change: AssignChange): boolean {
  return Object.keys(change.assign || {}).length > 0 || (change.settle || []).length > 0
}

function create(): BoardAssignmentsApi {
  let current: AssignStore = loadLocal()
  // 本配置的旧数据 = 实例建立那一刻的本地值，只读这一次：之后的宿主同步会改写本地缓存，导入只认它
  const legacy: AssignStore = current
  let migrated = readMigratedFlag()
  let hostUp = false
  const listeners = new Set<() => void>()
  // 写入与迁移排一条队：先来先送，宿主那边按键合并
  let chain: Promise<unknown> = Promise.resolve()
  let inflight: Promise<AssignStore | null> | null = null
  let migrating: Promise<void> | null = null
  // 第一次同步做没做完（见文件头 synced 一段）
  let attempted = false
  const waiters = new Set<() => void>()

  const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = chain.then(task, task)
    chain = run.catch(() => {})
    return run
  }

  const emit = () => {
    saveLocal(current)
    for (const listener of Array.from(listeners)) {
      try {
        listener()
      } catch {
        // 单个订阅者出错不连坐别的
      }
    }
    try {
      window.dispatchEvent(new CustomEvent(ASSIGN_CHANGED_EVENT))
    } catch {
      // 没有 CustomEvent 的环境只走订阅
    }
  }

  // 第一次同步做完的那一刻：广播一次（订阅方照常跟），等它的（whenSynced）一并放行
  const markSynced = () => {
    if (attempted) return
    attempted = true
    emit()
    for (const resolve of Array.from(waiters)) {
      try {
        resolve()
      } catch {
        // 等待方自己出错不连坐别的
      }
    }
    waiters.clear()
  }

  // 以宿主回的整表为准；与本地的逐键相同就不动，免得无谓重渲染
  const adopt = (incoming: unknown): AssignStore => {
    const next = normalizeStore(incoming)
    if (sameStore(next, current)) return current
    current = next
    emit()
    return current
  }

  const request = async (method: 'GET' | 'POST', body?: unknown): Promise<unknown> => {
    const response = await fetch(ASSIGN_API, {
      method,
      headers: method === 'POST' ? { 'content-type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      credentials: 'same-origin',
    })
    const data = await response.json().catch(() => null) as { ok?: boolean; error?: string; assignments?: unknown } | null
    if (!response.ok || !data || data.ok !== true) {
      const error = new Error((data && data.error) || `HTTP ${response.status}`) as Error & { status: number }
      error.status = response.status
      throw error
    }
    // 回包不像一张归属表（没有 assignments 对象）= 应答的不是这条路由（旧宿主半边 / 别的东西接了 /api）：
    // 当作路由不在处理，否则会把一份空表当真、把本地已有的归属冲掉
    if (!data.assignments || typeof data.assignments !== 'object') {
      const error = new Error('工作区归属路由的回包不是归属表') as Error & { status: number }
      error.status = 404
      throw error
    }
    hostUp = true
    return data
  }

  const unavailable = (error: unknown): boolean => {
    const status = (error as { status?: number } | null)?.status
    return status === 404 || status === 405 || status === 503
  }

  // 把本配置的旧数据并进宿主（调用方负责已在写队列里——这里不能再排队，否则自己等自己）。
  // legacy 是实例建立那一刻的本地值：之后的宿主同步会改写本地缓存，导入只认这一份。
  // 回这一次的结果：adopted = 以宿主回的整表为准更新了缓存；unavailable = 路由不在（本地缓存
  // 就是全部口径）；skipped = 早就并过、这次没动缓存；failed = 临时不通，缓存还没跟宿主对过。
  const migrateTask = async (): Promise<'adopted' | 'unavailable' | 'skipped' | 'failed'> => {
    if (migrated) return 'skipped'
    try {
      adopt(await request('POST', { import: legacy }))
      migrated = true
      try {
        localStorage.setItem(MIGRATED_KEY, new Date().toISOString())
      } catch {
        // 记不下「已迁移」只会多并一次（宿主按键为空才采纳，幂等）
      }
      return 'adopted'
    } catch (error) {
      // 宿主还没这一面：不记已迁移，下一次拉到 / 写入之前再并
      return unavailable(error) ? 'unavailable' : 'failed'
    }
  }

  const pull = (): Promise<AssignStore | null> => {
    if (inflight) return inflight
    inflight = enqueue(async () => {
      try {
        // 顺序不能反：还没并进去过就先并旧数据，再以宿主为准——反了会拿宿主的（可能还是空的）
        // 那一份把本地缓存盖掉，旧数据从此没了
        await migrateTask()
        const next = adopt(await request('GET'))
        markSynced()
        return next
      } catch (error) {
        hostUp = false // 路由不在 / 暂时不通：下一次 focus 或定时再试
        // 路由不在：本地缓存就是全部口径，等同步的启动逻辑可以按它走；临时不通则继续等
        if (unavailable(error)) markSynced()
        return null
      }
    }).finally(() => {
      inflight = null
    })
    return inflight
  }

  const commit = (change: AssignChange): Promise<AssignStore> => {
    if (hasChange(change)) {
      current = applyChange(current, change)
      emit()
    }
    return enqueue(async () => {
      try {
        await migrateTask()
        const next = adopt(await request('POST', change))
        markSynced()
        return next
      } catch (error) {
        if (unavailable(error)) {
          hostUp = false // 宿主没有这一面：本地口径照旧生效（localStorage 已在 emit 里写盘）
          markSynced()
          return current
        }
        // 临时故障 / 宿主拒单：以宿主为准退回（拉不动才保留乐观结果，下次拉到会自动纠正）。
        // 这里直接发 GET，不经 pull()——pull 会往同一条队列里再排一单，自己等自己
        console.warn('[gaea] 工作区归属没有存进宿主：', (error as Error | null)?.message || error)
        try {
          const next = adopt(await request('GET'))
          markSynced()
          return next
        } catch (fallbackError) {
          hostUp = false
          if (unavailable(fallbackError)) markSynced()
          return current
        }
      }
    })
  }

  const api: BoardAssignmentsApi = {
    read: () => current,
    hosted: () => hostUp,
    commit,
    replace: (next: AssignStore) => {
      const change = diffStore(current, normalizeStore(next))
      return change ? commit(change) : Promise.resolve(current)
    },
    settle: (ids: string[]) => {
      const fresh = ids.map((id) => String(id || '').trim()).filter((id) => id && !current.settled[id])
      return fresh.length ? commit({ settle: fresh }) : Promise.resolve(current)
    },
    refresh: pull,
    synced: () => attempted,
    whenSynced: () => {
      if (attempted) return Promise.resolve()
      return new Promise<void>((resolve) => {
        waiters.add(resolve)
      })
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    migrate: (): Promise<void> => {
      if (migrating) return migrating
      migrating = enqueue(migrateTask)
        .then((outcome) => {
          // 并进去时拿到了宿主的整表，或确认路由不在（本地就是全部口径）：都算同步过
          if (outcome === 'adopted' || outcome === 'unavailable') markSynced()
        })
        .finally(() => {
          migrating = null // 没并成（宿主还没这一面）下次还能再试
        })
      return migrating
    },
  }
  return api
}

let started: BoardAssignmentsApi | null = null

// 全页面只有一份实例：谁先加载谁建，挂在 window 上给别的包（和 fork）复用
export function boardAssignments(): BoardAssignmentsApi {
  if (started) return started
  const w = window as unknown as Record<string, unknown>
  const existing = w[ASSIGN_GLOBAL_KEY] as BoardAssignmentsApi | undefined
  if (existing && typeof existing.read === 'function' && typeof existing.commit === 'function' && typeof existing.replace === 'function') {
    started = existing
    return started
  }
  const api = create()
  w[ASSIGN_GLOBAL_KEY] = api
  started = api

  const onForeground = () => {
    if (document.visibilityState === 'visible') void api.refresh()
  }
  window.addEventListener('focus', onForeground)
  document.addEventListener('visibilitychange', onForeground)
  window.setInterval(onForeground, REFRESH_MS)
  // 同一浏览器的另一个标签页写了本地键：宿主在就以宿主为准，不在才认本地值
  window.addEventListener('storage', (event) => {
    if (event.key !== ASSIGN_STORAGE_KEY) return
    // 宿主在就以宿主为准；不在（另一个标签页写的是本地键）才认本地值——replace 按键比对后
    // 落到缓存，送给宿主那一步会因路由不在原样留在本地
    void api.refresh().then((pulled) => {
      if (pulled) return
      try {
        void api.replace(loadLocal())
      } catch {
        // 读不出就等下次
      }
    })
  })
  void api.migrate()
  // 启动就拉一次（排在迁移之后）：synced() 不等到下一次 focus 或 15 秒定时才为真，
  // 等它的启动逻辑（左列自动归入）也就不会空等到那时
  void api.refresh()
  return started
}

// 等第一次同步做完再读表做决定（见文件头 synced 一段）；没有宿主实例（本页没有插件的包建过它）时立即放行
export const whenBoardAssignmentsSynced = (): Promise<void> => boardAssignments().whenSynced()

// 便捷函数（都走全局那一份实例）
export const readBoardAssignments = (): AssignStore => boardAssignments().read()
export const commitBoardAssignments = (change: AssignChange): Promise<AssignStore> => boardAssignments().commit(change)
export const settleBoardAssignments = (ids: string[]): Promise<AssignStore> => boardAssignments().settle(ids)

// React 钩子：归属变了组件跟着重渲染（左列工作区树、归属面板、板块首页都用它）
export function useBoardAssignments(): AssignStore {
  const api = boardAssignments()
  return useSyncExternalStore(api.subscribe, api.read, api.read)
}
