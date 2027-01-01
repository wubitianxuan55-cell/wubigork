// gaea-sidebar 「更多」菜单的板块行——挂在官方侧栏面板清单的 list 槽 sidebar.panellist.actions 上。
//
// 官方侧栏面板清单尾部的「更多」弹层，行内容由这个槽的登记方拼出：官方 ui-entry-customization
// 登记未钉面板的行与「安装插件 / 创建插件」两行（默认全钉时菜单里只有后两行）。本包以更小的
// order 把悬浮导轨上的 11 个板块并列一份、抢在官方行前头（2027-01-01 用户令「在左侧面板的更多
// 里面增加导轨的各个板块，在这里也可以点击切换板块」）。
// 菜单行不另写执行路径：点击派发既有 gaea-open-board 事件、由 RailDock 的监听执行 openBoard
//（与板块首页卡片 / 手机底栏 / 壳桥同一契约，RailDock 没挂时事件无收方、点了不动）。
// 当前态照官方行的口径拆两半：工作区型看板块状态（board），面板型看 owner entries 里的 active
//（SidebarRoot 按 usePanelInfo 算好随 entries 递进来，本组件不再订阅面板信息）。
// 图标与导轨同一份 GLYPHS / Glyph，菜单里看导轨里一个样。
import { MenuItemButton } from '@deepseek-ai/dsh-client-ui-primitives'
import { BOARD_META, BOARD_OPEN_EVENT, RAIL } from './boards.ts'
import { Glyph } from './glyph.tsx'
import { useBoard } from './rail.tsx'

export function BoardMenuActions(props: any) {
  const board = useBoard()
  const entries: any[] = Array.isArray(props.entries) ? props.entries : []
  const open = (label: string) => {
    try {
      if (typeof props.onDismiss === 'function') props.onDismiss()
    } catch {
      // 收起失败不连坐切换
    }
    window.dispatchEvent(new CustomEvent(BOARD_OPEN_EVENT, { detail: { label } }))
  }
  return (
    <>
      {RAIL.map((entry, index) => {
        const active = (BOARD_META[entry.label] || {}).mode === 'workspace'
          ? board === entry.label
          : entries.some((candidate) => candidate.id === entry.id && candidate.active === true)
        return (
          <MenuItemButton
            key={entry.id}
            current={active}
            separatorBefore={index === 0}
            icon={<Glyph spec={entry.icon} size={16} name={'menu-' + entry.id} />}
            onSelect={() => open(entry.label)}
          >
            {entry.label}
          </MenuItemButton>
        )
      })}
    </>
  )
}
