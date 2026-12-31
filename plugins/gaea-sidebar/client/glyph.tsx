// gaea-sidebar 导轨图标（v3：实心剪影 + evenodd 镂空负形）。规格串 `实心|衬层|点睛` 三段，
// 与 boards.ts 的 GLYPHS 配套。桌面导轨、新会话行旁的板块标签、手机底栏的板块图标同一画法。
export function Glyph({ spec, size = 20, name }: { spec?: string; size?: number; name?: string }) {
  const parts = String(spec || '').split('|')
  const solid = parts[0] || ''
  const under = parts[1] || ''
  const accent = parts[2] || ''
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-gaea-icon={name}>
      {under ? <path d={under} fill="currentColor" fillOpacity={0.18} stroke="none" /> : null}
      {solid ? <path d={solid} fill="currentColor" fillRule="evenodd" stroke="none" /> : null}
      {accent ? <path d={accent} fill="currentColor" stroke="none" /> : null}
    </svg>
  )
}
