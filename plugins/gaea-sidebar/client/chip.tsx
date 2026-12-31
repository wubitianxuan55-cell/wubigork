// gaea-sidebar 板块标签——挂在官方侧栏「新会话」行的 hoc 槽 sidebar.session.action 上。
//
// 上游把这个槽开在新建会话行的内层：官方的提示与按钮作为 children 交进来，占位者可以在旁边
// 渲染自己的控件（「An occupant that adds nothing must return children」）。Gaea 的新会话按
// 当前板块的预设建档（policy.ts），所以行边要标得出「在哪个板块」——fork 时代这是左列顶上的
// 板块名行，左列交还官方后挪到这里。收起态（窄轨）不画。
import { BOARD_META, GLYPHS } from './boards.ts'
import { Glyph } from './glyph.tsx'
import { useBoard } from './rail.tsx'

export function BoardSessionAction(props: any) {
  const wide = !!props.wide
  const board = useBoard()
  const meta = BOARD_META[board]
  return (
    <>
      {props.children}
      {wide ? (
        <span
          data-gaea-board-chip=""
          data-gaea-board={board}
          title={`当前板块：${board}`}
          style={{
            flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 4px 0 2px',
            color: 'var(--dsw-alias-label-secondary)', fontSize: 12.5, fontWeight: 620, letterSpacing: '-.01em',
            whiteSpace: 'nowrap', userSelect: 'none',
          }}
        >
          <Glyph spec={(meta || { icon: GLYPHS.folder }).icon} size={15} name="gaea-board-chip" />
          {board}
        </span>
      ) : null}
    </>
  )
}
