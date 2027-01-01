// gaea-sidebar — Gaea V5 板块导航与左列行为层（客户端半边）。
//
// 2027-01-01 用户令「左侧面板改成官方插件，导轨变成单独的悬浮导航条，同时保留工作空间的筛选」。
// 此前本包的 lib/client.js 是 scripts/fork-sidebar.mjs 对官方 ui-sidebar 压缩包做字符串手术的
// fork——整条左列（导轨、品牌行、板块名、树过滤、按板块预设建会话、文学建书）都塞在手术
// 补丁里，基座每升一次都要重新找锚点（Fork-1…7 一串）。现在：
//   左列   = 官方 @deepseek-ai/dsh-client-ui-sidebar 原样（profile 补丁里不再停用它）；
//   导轨   = 悬浮导航条，登记进上游布局的壳层槽 shell.overlay（rail.tsx）；
//   板块   = 目录与状态 boards.ts、新会话策略 policy.ts、新会话行旁的板块标签 chip.tsx、
//            官方「更多」菜单里的板块行 menu.tsx。
// 全部走上游正式扩展点，不碰官方包一个字节；client/ 下的源码经 build.mjs（esbuild）打成
// lib/client.js。
import { boardAssignments } from '../../_shared/client/boardAssignments.ts'
import { BoardSessionAction } from './chip.tsx'
import { BoardMenuActions } from './menu.tsx'
import { installSessionPolicy } from './policy.ts'
import { RailDock } from './rail.tsx'

// layout（selectPanel / toggleSidebar）与 uiWorkspace（新会话策略的落点）必须先在位：
// 官方 ui-workspace 的 apply 与本包的激活顺序没有约束，inject 让本包等它们。
export const inject = ['slots', 'layout', 'uiWorkspace']

export function apply(ctx: any): void {
  // 归属缓存的全局实例先建起来（挂 window.__gaeaBoardAssignments）：板块首页、归属面板、
  // 众神殿 / 造价 / 方案客户端都从它读写各端共用的那一份归属（gaea-desktop 也会建，谁先到谁建）。
  boardAssignments()
  // 板块内新建会话按板块预设建档：装在 uiWorkspace.startSession 前，卸载时还原
  ctx.effect(() => installSessionPolicy(ctx), 'gaea-sidebar: board session policy')
  // 悬浮导轨：壳层槽的追加条目（与官方自带的浮层条目并列，不替换谁）。标准运行时属性
  //（useWorkspaces / useSessions / usePanelInfo）由槽系统注入到条目组件上，必须原样往下转发——
  // 漏转时导轨拿到空快照，树过滤器会把全部行判成「不在板块」而藏光（2027-01-01 活体首验抓到）。
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register({ name: 'shell.overlay', id: 'gaea-rail' }, function GaeaRail(props: Record<string, unknown>) {
      return <RailDock {...props} ctx={ctx} />
    }),
  )
  // 新会话行旁的板块标签
  ctx.slots.inject('sidebar.session.action', () =>
    ctx.slots.register({ name: 'sidebar.session.action', id: 'gaea-board-chip' }, BoardSessionAction),
  )
  // 官方「更多」菜单里的板块行：list 槽，官方行（未钉面板 + 安装 / 创建插件）由
  // ui-entry-customization 登记、不带 order（=0），本行 order -10 排在它前头
  ctx.slots.inject('sidebar.panellist.actions', () =>
    ctx.slots.register({ name: 'sidebar.panellist.actions', id: 'gaea-boards', order: -10 }, BoardMenuActions),
  )
}
