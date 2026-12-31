// gaea-sidebar 板块新会话策略 + 板块工作区 / 书工作区首建（客户端半边，无界面）。
//
// 板块 = 运行模式（系统规划 §3.5）：工作区型板块内的新建会话一律按板块预设建档
//（聊天=chat、编程=code、造价=cost、方案=proposal、文学=wenxue、众神殿=pantheon）。
// 上游没有「按工作区解析默认预设」的口子（默认预设是设置里全局一项），所以策略落在
// uiWorkspace.startSession 这一个公开方法前——官方侧栏的「新会话」钮 / 品牌、快捷键、
// 工作区树行的「在 X 中新建会话」、Windows 标题栏的新会话钮全部汇到它，一处收口。
//   - 显式带了 agentPreset 的调用（插件的「创建插件」、自动化任务等）原样放行；
//   - 面板型板块（绘梦 / 模型中心 / 工具箱 / 记忆库 / 工作区归属）原样放行；
//   - 老会话自带预设不改（DSH 会话语义：切档=开新会话）。
// 2027-01-01 前这套逻辑活在 scripts/fork-sidebar.mjs（对官方压缩包做字符串手术的 fork）里，
// 靠改 injectProps 与捕获阶段拦点击实现；左列交还官方 ui-sidebar 后改走这里。
import { BOARD_META, getBoard, type BoardMeta } from './boards.ts'
import { boardAssignments, commitBoardAssignments } from '../../_shared/client/boardAssignments.ts'

// cordis 可追踪代理上的「未包装本体」：ctx.get('uiWorkspace') 回的是代理，方法挂在代理上
// 装不住（每次取都重新包一层），要落到本体上换。
const CORDIS_ORIGINAL = Symbol.for('cordis.original')

/** 取客户端服务：优先 ctx.get（不要求 inject 声明），没有就直取属性 */
export function service(ctx: any, name: string): any {
  try {
    if (ctx && typeof ctx.get === 'function') return ctx.get(name)
  } catch {
    // 服务不在 / 取不到：按没有处理
  }
  return ctx ? ctx[name] : undefined
}

/** 报错通道：宿主的 ctx.notify（本包不自带通知面），不在就只落控制台 */
export function notifyError(ctx: any, title: string, message: unknown): void {
  try {
    if (ctx && typeof ctx.notify === 'function') {
      ctx.notify({ kind: 'error', title, description: String((message && (message as Error).message) || message) })
      return
    }
  } catch {
    // 通知通道出错不连坐
  }
  console.warn('[gaea-sidebar] ' + title, message)
}

function workspaceItems(ctx: any): any[] {
  const workspaces = service(ctx, 'workspaces')
  const list = workspaces && workspaces.list
  return (list && list.getSnapshot && list.getSnapshot().items) || []
}

/**
 * 板块默认工作区首建（板块名同名的目录不存在就在默认工作区根下建一个，注册成工作区），
 * 返回 workspaceId。只建工作区、不开会话——点板块不建任何东西，首次使用时的首建发生在
 * 用户点「新会话」/ 板块首页「新建工作区」时（2026-12-28 用户令）。
 */
export async function createBoardWorkspace(ctx: any, board: string): Promise<string> {
  try {
    const list = () => workspaceItems(ctx)
    const norm = (p: string) => String(p || '').replace(/[\\/]+$/, '')
    let ws = list().find((w) => norm(w.path).endsWith(board))
    if (!ws) {
      let base: string
      if (board === '文学') {
        base = 'C:\\AI\\tuwen'
      } else {
        const cur = norm((list()[0] || {}).path)
        if (!cur) throw new Error('workspace root unavailable')
        base = cur.replace(/[\\/]+[^\\/]+$/, '') || cur
      }
      const rm = service(ctx, 'remote.workspace')
      if (!rm || !rm.create) throw new Error('workspace remote unavailable')
      const dp = service(ctx, 'remote.directoryPicker')
      if (dp && dp.createDirectory) {
        try {
          await dp.createDirectory(base, board)
        } catch {
          // web 端无原生建目录能力，目录须预建
        }
      }
      const dir = base + '\\' + board
      const made = await rm.create({ path: dir })
      if (!made || made.ok === false) {
        throw new Error('workspace create failed: ' + JSON.stringify((made && made.error) || made).slice(0, 220))
      }
      ws = made.value.workspace
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
    return ws.workspaceId
  } catch (error) {
    console.warn('[gaea-sidebar] 新建板块工作区失败：' + board, error)
    notifyError(ctx, '新建工作区失败', error)
    throw error
  }
}

/**
 * 新建书工作区：强制建在 C:\AI\tuwen 下（M4.2 用户拍板，方便管理），回 workspaceId 字符串
 *——宿主回执 value.workspace 是 WorkspaceView 对象，整对象往下传会让 openWorkspace 撞
 * 「unknown workspace [object Object]」（2026-12-26 真机：书骨架落了盘、工作区注册了却打不开）。
 */
export async function createBookWorkspace(ctx: any, name: string): Promise<string> {
  try {
    const rm = service(ctx, 'remote.workspace')
    if (!rm || !rm.create) throw new Error('workspace remote unavailable')
    const dir = 'C:\\AI\\tuwen\\' + name
    const dp = service(ctx, 'remote.directoryPicker')
    if (dp && dp.createDirectory) {
      try {
        await dp.createDirectory('C:\\AI\\tuwen', name)
      } catch {
        // 预建失败交 create 报
      }
    }
    const made = await rm.create({ path: dir })
    if (!made || made.ok === false) {
      throw new Error('workspace create failed: ' + JSON.stringify((made && made.error) || made).slice(0, 220))
    }
    const ws = made.value && made.value.workspace
    const wid = typeof ws === 'string' ? ws : (ws && ws.workspaceId) || ''
    if (!wid) {
      throw new Error('workspace create failed: no workspaceId in ' + JSON.stringify((made && made.value) || made).slice(0, 220))
    }
    return wid
  } catch (error) {
    console.warn('[gaea-sidebar] createBookWorkspace failed', error)
    notifyError(ctx, '新建书失败', error)
    throw error
  }
}

// 板块里新建会话的落点：显式给了工作区就用它；否则固定工作区板块（聊天）找 default-workspace，
// 其余板块找名下第一个归属工作区。都没有——众神殿沿用旧口径取列表第一个并归入；别的板块
// 首建板块默认工作区并归入本板块，再按板块预设起会话。
async function startInBoard(
  ctx: any,
  self: any,
  orig: (...args: any[]) => unknown,
  workspaceId: string | undefined,
  options: any,
  meta: BoardMeta,
): Promise<void> {
  const api = boardAssignments()
  // 归属还没跟宿主对过（刚加载的头一瞬）就先等一下再判断「这个板块有没有工作区」——
  // 否则会凭空再建一个板块默认工作区
  if (!api.synced()) await Promise.resolve(api.whenSynced()).catch(() => {})
  const items = workspaceItems(ctx)
  let target = workspaceId
  if (!target && meta.fixedWorkspace) {
    target = (items.find((w) => w.title === 'default-workspace' || /default-workspace/i.test(w.path || '')) || items[0] || {}).workspaceId
  }
  if (!target && !meta.fixedWorkspace) {
    const assigned = api.read().assignments
    target = (items.find((w) => (assigned[w.workspaceId] || []).includes(meta.label)) || {}).workspaceId
    if (!target && meta.label === '众神殿' && items.length) {
      target = items[0].workspaceId
      const cur = Array.isArray(assigned[target]) ? assigned[target] : []
      if (!cur.includes(meta.label)) {
        void commitBoardAssignments({ assign: { [target]: cur.concat([meta.label]) }, settle: [target] })
      }
    }
  }
  // 这个板块还没有工作区（首次使用）：先建板块默认工作区并归入本板块，再按板块预设起会话
  if (!target && !meta.fixedWorkspace && meta.preset) {
    try {
      const wid = await createBoardWorkspace(ctx, meta.label)
      if (wid) {
        void commitBoardAssignments({ assign: { [wid]: [meta.label] }, settle: [wid] })
        target = wid
      }
    } catch {
      // 建不出来就走官方路径
    }
  }
  orig.call(self, target, { ...(options || {}), agentPreset: meta.preset })
}

/**
 * 把板块预设策略装到 uiWorkspace.startSession 前。装不上（服务不在）就如实告警、新会话按
 * 官方路径走；卸载时还原成原方法。
 */
export function installSessionPolicy(ctx: any): () => void {
  const uiWorkspace = service(ctx, 'uiWorkspace')
  const raw = uiWorkspace && uiWorkspace[CORDIS_ORIGINAL]
  const target = raw && typeof raw.startSession === 'function'
    ? raw
    : (uiWorkspace && typeof uiWorkspace.startSession === 'function' ? uiWorkspace : null)
  if (!target) {
    console.warn('[gaea-sidebar] uiWorkspace.startSession 不在：板块新会话策略未装，新会话按官方路径走')
    return () => {}
  }
  const own = Object.prototype.hasOwnProperty.call(target, 'startSession')
  const orig = target.startSession as ((...args: any[]) => unknown) & { __gaeaBoardPolicy?: boolean }
  if (orig.__gaeaBoardPolicy) return () => {}
  const wrapped = function (this: any, workspaceId?: string, options?: any): void {
    const meta = BOARD_META[getBoard()]
    if (options && options.agentPreset) {
      orig.call(this, workspaceId, options)
      return
    }
    if (!meta || !meta.preset || meta.mode !== 'workspace') {
      orig.call(this, workspaceId, options)
      return
    }
    void Promise.resolve(startInBoard(ctx, this, orig, workspaceId, options, meta)).catch((error: unknown) => {
      console.warn('[gaea-sidebar] 板块新会话失败，改走官方路径', error)
      orig.call(this, workspaceId, options)
    })
  } as ((...args: any[]) => void) & { __gaeaBoardPolicy?: boolean }
  wrapped.__gaeaBoardPolicy = true
  Object.defineProperty(target, 'startSession', { value: wrapped, writable: true, configurable: true })
  return () => {
    if (target.startSession !== wrapped) return
    if (own) target.startSession = orig
    else delete target.startSession
  }
}
