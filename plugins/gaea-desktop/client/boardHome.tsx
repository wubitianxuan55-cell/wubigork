// 板块首页（2026-12-27 用户令「点击板块不再新建会话，切到各自板块的首页」）。
//
// 此前点导轨上的工作区型板块 = 开（甚至建）一个空白会话：点一次落两个 0 轮会话，用户一晚上
// 点出几十个（造价 / 方案还各自有一张「启动器」面板，一挂出来就按板块预设再起一个）。现在点板块
// 只切板块 + 开这一面：板块的标题、快捷开始、名下的工作区与最近会话都在这里；要会话就点
// 「新会话」、点快捷开始（预填进输入框，不直接发），或在左列工作区树里选一个——左列也不再跟着
// 折叠（用户令「工作空间列不用折叠」）。
//
// 哪些板块拿这一面当首页见 BOARD_HOME_LABELS：会话型的四个（聊天 / 编程 / 造价 / 方案）。文学
// （书架）与众神殿自带主区面板，那就是它们的首页；造价 / 方案原来的启动器面板（CostLaunch /
// ProposalLaunch）随之撤下。gaea-sidebar 的 openBoard 只负责切板块 + selectPanel。
// 归属读的是各端共用的那一份（_shared/client/boardAssignments.ts）。
import { useMemo, useState } from 'react'
import { CONVERSATION_BOARDS, LAUNCHER_BOARDS, BoardGlyph, useActiveBoard } from './boardHomes.tsx'
import { useBoardAssignments } from '../../_shared/client/boardAssignments.ts'
import { ASSIGN_PANEL_ID } from './workspaceAssign.tsx'

export const BOARD_HOME_PANEL_ID = 'gaea-board-home'
// 拿这一面当首页的板块：会话型的四个（聊天 / 编程 / 造价 / 方案）。文学（书架）与众神殿自带
// 主区面板，那就是它们的首页；入口面板型板块本来就只开面板。gaea-sidebar 的
// BOARD_HOME_IDS 与这一份同值（check-desktop-shell 对账）。
export const BOARD_HOME_LABELS = ['聊天', '编程', '造价', '方案'] as const
// 这些板块新建会话用的预设（与 gaea-sidebar client/boards.ts 的 BOARD_META 同值）
const BOARD_PRESET: Record<string, string> = { 聊天: 'chat', 编程: 'code', 造价: 'cost', 方案: 'proposal' }
const RECENT_LIMIT = 6

// 数据库直达（2026-12-29 用户令「造价模式和方案模式首页增加各自的数据库入口」）：主区面板由
// 各库插件注册（gaea-cost 的 gaea-cost-db / gaea-proposal 的 gaea-proposal-db，与会话右栏页签
// 同一份组件双宿主），这里只放直达钮——selectPanel 过去，不建会话。
const DB_PANELS: Record<string, { id: string; label: string; hint: string }> = {
  造价: { id: 'gaea-cost-db', label: '造价数据库', hint: '项目 / 定额 / 工料机台账' },
  方案: { id: 'gaea-proposal-db', label: '方案库', hint: '方案档案 / 全文检索 / 索引' },
}

type BoardIdentity = {
  index: string
  latin: string
  lead: string
  launch: string
  quick: string
  motif: string
}

// 四个板块共用一套版式与令牌，只靠字标和线稿气质区分；不引入第二套强调色。
const BOARD_IDENTITY: Record<string, BoardIdentity> = {
  聊天: {
    index: '01',
    latin: 'DIALOGUE',
    lead: 'QUESTION / CLARITY',
    launch: '开启一段对话',
    quick: '从一个话题切入',
    motif: 'M72 150c0-43 35-78 78-78h150c43 0 78 35 78 78s-35 78-78 78H212l-78 54v-66c-37-12-62-37-62-66Z|M124 150h190|M124 188h126|M392 304c0-37 30-67 67-67s67 30 67 67-30 67-67 67h-43l-51 38v-49c-43-12-73-33-73-56Z|M438 304h70',
  },
  编程: {
    index: '02',
    latin: 'ENGINEERING',
    lead: 'EVIDENCE / CHANGE',
    launch: '开始一次实现',
    quick: '从一个任务切入',
    motif: 'M92 108h276l60 60v236H92z|M368 108v60h60|M142 230l44 44-44 44|M334 230l-44 44 44 44|M230 326l34-122|M292 424c54 0 98-44 98-98s-44-98-98-98-98 44-98 98 44 98 98 98Z|M292 286v40l28 18',
  },
  造价: {
    index: '03',
    latin: 'ESTIMATION',
    lead: 'EVIDENCE / NUMBER',
    launch: '开始一份测算',
    quick: '从一类资料切入',
    motif: 'M84 108h352v304H84z|M84 176h352|M154 176v236|M222 176v236|M316 176v236|M154 240h282|M154 302h282|M154 364h282|M310 86h112v56H310z|M382 448v-40h40v40',
  },
  方案: {
    index: '04',
    latin: 'PROPOSAL',
    lead: 'STRUCTURE / ARGUMENT',
    launch: '开始一份方案',
    quick: '从一张资料切入',
    motif: 'M116 86h220l72 72v276H116z|M336 86v72h72|M164 212h150|M164 262h196|M164 312h196|M164 362h126|M72 136h44v236H72z|M72 136c0-22 18-40 40-40v40|M72 372c0 22 18 40 40 40v-40|M414 178c42 26 42 116 0 142',
  },
}

const RESUME_GLYPH = 'M5.5 8.5h7.2a5 5 0 0 1 0 10H8|M9 4.5l-4 4 4 4'
const ARROW_NORTH_EAST = 'M7 17 17 7|M9 7h8v8'
const DB_GLYPH = 'M5 6.7C5 5.2 8.1 4 12 4s7 1.2 7 2.7-3.1 2.7-7 2.7-7-1.2-7-2.7Z|M5 6.7v10.6c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.7|M5 12c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7'

type WorkspaceItem = { workspaceId: string; title?: string; path?: string; sessionIds?: string[] }
type SessionRow = {
  id: string
  displayTitle?: string
  title?: string
  blank?: boolean
  updatedAt?: number
  parentId?: string
  cwd?: string
}

// 由 index.tsx 的 boardHomeApply 注入；取服务只走 ctx.get（没 get 的桩对象退回读属性）
let homeCtx: any = null
export function setBoardHomeCtx(ctx: any): void {
  homeCtx = ctx
}
const service = (name: string) => (typeof homeCtx?.get === 'function' ? homeCtx.get(name) : homeCtx?.[name])

// 板块名下的工作区：与左列工作区树同一口径（归属里有这个板块的）；聊天在谁都没归属时
// 退回 default-workspace（gaea-sidebar 的新会话策略也是这条规则）
function boardWorkspaces(board: string, items: WorkspaceItem[], assignments: Record<string, string[]>): WorkspaceItem[] {
  const assigned = items.filter((w) => (assignments[w.workspaceId] || []).includes(board))
  if (board !== '聊天' || assigned.length) return assigned
  const fixed = items.find((w) => w.title === 'default-workspace' || /default-workspace/i.test(w.path || ''))
  return fixed ? [fixed] : []
}

function relativeTime(ts: number): string {
  if (!ts) return ''
  const minutes = Math.round((Date.now() - ts) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.round(hours / 24)
  if (days <= 30) return `${days} 天前`
  const d = new Date(ts)
  return `${d.getMonth() + 1}-${d.getDate()}`
}

const CSS = `
.gbm-root {
  --gbm-base: var(--dsw-alias-bg-base);
  --gbm-layer: var(--dsw-alias-bg-layer-1);
  --gbm-layer-high: var(--dsw-alias-bg-layer-2);
  --gbm-text: var(--dsw-alias-label-primary);
  --gbm-copy: var(--dsw-alias-label-secondary);
  --gbm-muted: var(--dsw-alias-label-tertiary);
  --gbm-line: color-mix(in srgb, var(--gbm-text) 11%, transparent);
  --gbm-line-soft: color-mix(in srgb, var(--gbm-text) 6%, transparent);
  --gbm-accent: var(--dsw-alias-state-business-primary);
  --gbm-ease: cubic-bezier(.22, 1, .36, 1);
  --gbm-serif: "Noto Serif SC", "Songti SC", "STSong", serif;
  --gbm-sans: "Noto Sans SC", "Microsoft YaHei UI", "PingFang SC", sans-serif;
  --gbm-latin: "Bahnschrift", "Aptos", "Segoe UI", sans-serif;
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  /* 装饰线稿（gbm-motif）右缘越界是刻意的，但不能变成容器的横向死区（2026-12-31 审计：
     ≤1120px 各档实测有 80–143px 可横向滚动的空白）——x 轴裁掉，与首页 gah-root 同口径 */
  overflow-y: auto;
  overflow-x: clip;
  color: var(--gbm-text);
  font-family: var(--gbm-sans);
  font-variant-numeric: tabular-nums;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  container-type: inline-size;
  container-name: gaea-board-home;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--gbm-text) 16%, transparent) transparent;
  background:
    radial-gradient(ellipse 48% 66% at 86% 2%, color-mix(in srgb, var(--gbm-accent) 10%, transparent) 0, transparent 68%),
    radial-gradient(ellipse 42% 58% at 2% 96%, color-mix(in srgb, var(--gbm-layer-high) 72%, var(--gbm-accent) 5%) 0, transparent 74%),
    color-mix(in srgb, var(--gbm-base) 96%, var(--gbm-layer) 4%);
}
.gbm-root::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    linear-gradient(116deg, transparent 0 46%, color-mix(in srgb, var(--gbm-text) 2.4%, transparent) 46.08% 46.16%, transparent 46.24%),
    radial-gradient(circle at 91% -8%, transparent 0 230px, color-mix(in srgb, var(--gbm-accent) 8%, transparent) 231px 232px, transparent 233px 352px, color-mix(in srgb, var(--gbm-accent) 3%, transparent) 353px 354px, transparent 355px);
  opacity: .9;
}
.gbm-root::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  opacity: .026;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.8'/%3E%3C/svg%3E");
}
.gbm-root *,
.gbm-root *::before,
.gbm-root *::after { box-sizing: border-box; }

.gbm-shell {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1380px;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(20px, 2.4vw, 34px) clamp(24px, 4.4vw, 72px) clamp(18px, 2vw, 28px);
  display: flex;
  flex-direction: column;
}
.gbm-top {
  flex: none;
  min-height: 38px;
  padding-bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border-bottom: 1px solid var(--gbm-line);
  animation: gbm-rise 680ms var(--gbm-ease) both;
}
.gbm-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.gbm-brand-mark {
  width: 34px;
  height: 34px;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid var(--gbm-line);
  border-radius: 11px;
  color: var(--gbm-accent);
  background: color-mix(in srgb, var(--gbm-layer) 78%, var(--gbm-base) 22%);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--gbm-text) 7%, transparent);
}
.gbm-brand-copy { min-width: 0; display: grid; gap: 3px; }
.gbm-brand-copy strong {
  font-family: var(--gbm-latin);
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: .24em;
}
.gbm-brand-copy span {
  overflow: hidden;
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 8.5px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: .18em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--gbm-copy);
  font-size: 12px;
  line-height: 1.2;
  letter-spacing: .035em;
  white-space: nowrap;
}
.gbm-status-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}

.gbm-main { flex: 1; min-width: 0; }
.gbm-stage {
  min-width: 0;
  padding: clamp(46px, 7.2vh, 92px) 0 clamp(42px, 6.5vh, 78px);
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(360px, .72fr);
  align-items: center;
  gap: clamp(48px, 6.4vw, 104px);
}
.gbm-hero {
  position: relative;
  isolation: isolate;
  min-width: 0;
  min-height: 460px;
  padding: 10px 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.gbm-motif {
  --gbm-motif-opacity: .11;
  position: absolute;
  top: 48%;
  right: -6%;
  z-index: -1;
  width: min(37vw, 470px);
  height: auto;
  color: var(--gbm-accent);
  opacity: var(--gbm-motif-opacity);
  pointer-events: none;
  transform-origin: 62% 50%;
  animation: gbm-motif-in 920ms var(--gbm-ease) both;
}
.gbm-motif path { vector-effect: non-scaling-stroke; }
.gbm-hero-copy {
  position: relative;
  z-index: 1;
  min-width: 0;
  animation: gbm-preview-in 680ms var(--gbm-ease) both;
}
.gbm-kicker {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--gbm-accent);
  font-family: var(--gbm-latin);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: .16em;
}
.gbm-kicker-rule { width: 32px; height: 1px; flex: none; background: currentColor; }
.gbm-kicker em {
  color: var(--gbm-muted);
  font-family: var(--gbm-sans);
  font-style: normal;
  letter-spacing: .08em;
}
.gbm-hero h1 {
  margin: 24px 0 0 -.065em;
  color: var(--gbm-text);
  font-family: var(--gbm-serif);
  font-size: clamp(96px, 10.2cqw, 164px);
  font-weight: 560;
  font-synthesis: none;
  line-height: .86;
  letter-spacing: -.07em;
  text-wrap: balance;
}
.gbm-lead {
  max-width: 24em;
  margin: clamp(24px, 3.4vh, 36px) 0 0;
  color: var(--gbm-text);
  font-size: clamp(26px, 2.25vw, 36px);
  font-weight: 560;
  line-height: 1.25;
  letter-spacing: -.035em;
  text-wrap: balance;
}
.gbm-desc {
  max-width: 29em;
  margin: 13px 0 0;
  color: var(--gbm-copy);
  font-size: 14.5px;
  line-height: 1.9;
  letter-spacing: .005em;
  text-wrap: pretty;
}
.gbm-hero-meta {
  max-width: 430px;
  margin-top: clamp(38px, 5.6vh, 64px);
  padding-top: 15px;
  display: flex;
  align-items: center;
  gap: 22px;
  border-top: 1px solid var(--gbm-line-soft);
  animation: gbm-rise 700ms 150ms var(--gbm-ease) backwards;
}
.gbm-stat { display: grid; gap: 4px; }
.gbm-stat strong {
  color: var(--gbm-text);
  font-family: var(--gbm-latin);
  font-size: 17px;
  font-weight: 560;
  line-height: 1;
  letter-spacing: .04em;
}
.gbm-stat span {
  color: var(--gbm-muted);
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: .14em;
}
.gbm-stat-rule { width: 1px; height: 28px; background: var(--gbm-line); }
.gbm-hero-code {
  margin-left: auto;
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 9px;
  line-height: 1.45;
  letter-spacing: .14em;
  text-align: right;
}
.gbm-hero-code strong { display: block; color: var(--gbm-copy); font-weight: 550; }

.gbm-launch {
  position: relative;
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--gbm-line);
  border-radius: 32px;
  background: color-mix(in srgb, var(--gbm-layer-high) 34%, transparent);
  box-shadow:
    0 32px 76px -58px color-mix(in srgb, var(--gbm-text) 44%, transparent),
    inset 0 1px 0 color-mix(in srgb, var(--gbm-text) 7%, transparent);
  animation: gbm-rise 760ms 100ms var(--gbm-ease) backwards;
}
.gbm-launch-core {
  padding: clamp(20px, 2.2vw, 28px);
  border: 1px solid color-mix(in srgb, var(--gbm-text) 7%, transparent);
  border-radius: 24px;
  background:
    radial-gradient(ellipse 80% 54% at 100% 0, color-mix(in srgb, var(--gbm-accent) 8%, transparent) 0, transparent 64%),
    color-mix(in srgb, var(--gbm-base) 80%, var(--gbm-layer-high) 20%);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--gbm-text) 8%, transparent),
    0 18px 44px -38px color-mix(in srgb, var(--gbm-text) 38%, transparent);
}
.gbm-launch-head,
.gbm-quick-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}
.gbm-launch-head span,
.gbm-quick-head span:first-child {
  color: var(--gbm-text);
  font-size: 12px;
  font-weight: 630;
  line-height: 1.2;
  letter-spacing: .08em;
}
.gbm-launch-head small,
.gbm-quick-head span:last-child {
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 8.5px;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: .16em;
  text-transform: uppercase;
}

.gbm-new,
.gbm-resume,
.gbm-quick,
.gbm-session,
.gbm-ws-start,
.gbm-empty button {
  appearance: none;
  font-family: inherit;
  cursor: pointer;
  touch-action: manipulation;
}
.gbm-new {
  width: 100%;
  min-height: 70px;
  margin-top: 18px;
  padding: 8px 8px 8px 22px;
  display: flex;
  align-items: center;
  gap: 11px;
  border: 0;
  border-radius: 999px;
  color: var(--gbm-base);
  background: var(--gbm-text);
  box-shadow: 0 20px 36px -28px color-mix(in srgb, var(--gbm-text) 78%, transparent);
  font-size: 14.5px;
  font-weight: 650;
  line-height: 1;
  letter-spacing: .025em;
  transition: transform 420ms var(--gbm-ease), box-shadow 420ms var(--gbm-ease), opacity 300ms var(--gbm-ease);
}
.gbm-new > svg { flex: none; opacity: .78; }
.gbm-new-label { white-space: nowrap; }
.gbm-new-arrow {
  width: 52px;
  height: 52px;
  margin-left: auto;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--gbm-base) 16%, transparent);
  transition: transform 420ms var(--gbm-ease), background-color 420ms var(--gbm-ease);
}
.gbm-new-arrow svg { display: block; }
.gbm-new:disabled { cursor: default; opacity: .42; box-shadow: none; }
.gbm-resume {
  width: 100%;
  min-height: 58px;
  margin-top: 10px;
  padding: 9px 13px 9px 14px;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 10px;
  border: 1px solid var(--gbm-line-soft);
  border-radius: 17px;
  color: var(--gbm-text);
  background: color-mix(in srgb, var(--gbm-layer) 82%, var(--gbm-base) 18%);
  text-align: left;
  transition: transform 380ms var(--gbm-ease), border-color 380ms var(--gbm-ease), background-color 380ms var(--gbm-ease);
}
.gbm-resume-icon {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--gbm-accent);
  background: color-mix(in srgb, var(--gbm-accent) 9%, transparent);
}
.gbm-resume-copy { min-width: 0; display: grid; gap: 3px; }
.gbm-resume-copy small {
  color: var(--gbm-muted);
  font-size: 11px;
  line-height: 1.15;
  letter-spacing: .08em;
}
.gbm-resume-copy span {
  overflow: hidden;
  font-size: 12px;
  font-weight: 560;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-resume-arrow {
  display: grid;
  place-items: center;
  color: var(--gbm-muted);
  transition: transform 380ms var(--gbm-ease), color 380ms var(--gbm-ease);
}
.gbm-quick-block {
  margin-top: 20px;
  padding-top: 17px;
  border-top: 1px solid var(--gbm-line-soft);
}
.gbm-quick-row { margin-top: 8px; display: flex; flex-direction: column; gap: 3px; }
.gbm-quick {
  width: 100%;
  min-width: 0;
  min-height: 60px;
  padding: 7px 8px;
  display: grid;
  grid-template-columns: 20px 36px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 9px;
  border: 0;
  border-radius: 15px;
  color: var(--gbm-copy);
  background: transparent;
  text-align: left;
  transition: transform 360ms var(--gbm-ease), background-color 360ms var(--gbm-ease), opacity 280ms var(--gbm-ease);
}
.gbm-quick-index {
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 9px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: .06em;
}
.gbm-quick-glyph {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid var(--gbm-line);
  border-radius: 50%;
  color: var(--gbm-copy);
  background: color-mix(in srgb, var(--gbm-layer) 74%, var(--gbm-base) 26%);
  transition: transform 360ms var(--gbm-ease), color 360ms var(--gbm-ease), border-color 360ms var(--gbm-ease), background-color 360ms var(--gbm-ease);
}
.gbm-quick-copy { min-width: 0; display: grid; gap: 3px; }
.gbm-quick-copy strong {
  overflow: hidden;
  color: var(--gbm-text);
  font-size: 12.5px;
  font-weight: 560;
  line-height: 1.3;
  letter-spacing: -.005em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-quick-copy small {
  overflow: hidden;
  color: var(--gbm-muted);
  font-size: 11px;
  font-weight: 400;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-quick-arrow {
  display: grid;
  place-items: center;
  color: var(--gbm-muted);
  transition: transform 360ms var(--gbm-ease), color 360ms var(--gbm-ease);
}
.gbm-quick:disabled { cursor: default; opacity: .42; }

.gbm-recent,
.gbm-workspaces-section { min-width: 0; }
.gbm-recent {
  padding-top: 25px;
  border-top: 1px solid var(--gbm-line);
  animation: gbm-rise 720ms 190ms var(--gbm-ease) backwards;
}
.gbm-workspaces-section {
  margin-top: 28px;
  padding-top: 23px;
  border-top: 1px solid var(--gbm-line-soft);
  animation: gbm-rise 720ms 250ms var(--gbm-ease) backwards;
}
.gbm-section-head {
  margin-bottom: 13px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
}
.gbm-section-title { min-width: 0; display: flex; align-items: baseline; gap: 11px; }
.gbm-section-index {
  color: var(--gbm-accent);
  font-family: var(--gbm-latin);
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: .12em;
}
.gbm-section-head h2 {
  margin: 0;
  color: var(--gbm-text);
  font-size: 18px;
  font-weight: 560;
  line-height: 1.2;
  letter-spacing: -.025em;
}
.gbm-section-note {
  color: var(--gbm-muted);
  font-size: 11px;
  line-height: 1.3;
  letter-spacing: .03em;
  text-align: right;
}
.gbm-sessions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: clamp(24px, 3.2vw, 54px);
}
.gbm-session {
  min-width: 0;
  min-height: 64px;
  padding: 9px 4px;
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto 24px;
  align-items: center;
  gap: 11px;
  border: 0;
  border-bottom: 1px solid var(--gbm-line-soft);
  border-radius: 0;
  color: var(--gbm-text);
  background: transparent;
  text-align: left;
  transition: transform 340ms var(--gbm-ease), border-color 340ms var(--gbm-ease);
}
.gbm-session-mark {
  width: 7px;
  height: 7px;
  display: block;
  border: 1px solid color-mix(in srgb, var(--gbm-text) 32%, transparent);
  border-radius: 50%;
  background: transparent;
  transition: transform 340ms var(--gbm-ease), border-color 340ms var(--gbm-ease), background-color 340ms var(--gbm-ease), box-shadow 340ms var(--gbm-ease);
}
.gbm-session[data-running="true"] .gbm-session-mark {
  border-color: var(--gbm-accent);
  background: var(--gbm-accent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--gbm-accent) 12%, transparent);
}
.gbm-session-copy { min-width: 0; display: grid; gap: 4px; }
.gbm-session-title {
  overflow: hidden;
  color: var(--gbm-text);
  font-size: 13px;
  font-weight: 540;
  line-height: 1.3;
  letter-spacing: -.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: transform 360ms var(--gbm-ease), color 300ms var(--gbm-ease);
}
.gbm-session-ws {
  overflow: hidden;
  color: var(--gbm-muted);
  font-size: 11px;
  line-height: 1.25;
  letter-spacing: .035em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-session time {
  flex: none;
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: .025em;
  white-space: nowrap;
}
.gbm-session-arrow {
  display: grid;
  place-items: center;
  color: var(--gbm-muted);
  transition: transform 360ms var(--gbm-ease), color 360ms var(--gbm-ease);
}
.gbm-session-empty {
  margin: 0;
  padding: 18px 2px 8px;
  color: var(--gbm-muted);
  font-size: 12px;
  line-height: 1.7;
}
.gbm-ws-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
  gap: 11px;
}
.gbm-ws {
  min-width: 0;
  padding: 5px;
  border: 1px solid var(--gbm-line-soft);
  border-radius: 23px;
  background: color-mix(in srgb, var(--gbm-layer-high) 24%, transparent);
  transition: transform 380ms var(--gbm-ease), border-color 380ms var(--gbm-ease), background-color 380ms var(--gbm-ease);
}
.gbm-ws-core {
  min-width: 0;
  min-height: 116px;
  padding: 15px 15px 13px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border: 1px solid color-mix(in srgb, var(--gbm-text) 6%, transparent);
  border-radius: 18px;
  background: color-mix(in srgb, var(--gbm-layer) 88%, var(--gbm-base) 12%);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--gbm-text) 6%, transparent);
}
.gbm-ws-head { min-width: 0; display: flex; align-items: flex-start; gap: 11px; }
.gbm-ws-index {
  min-width: 20px;
  padding-top: 3px;
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 9px;
  font-weight: 550;
  line-height: 1;
  letter-spacing: .05em;
}
.gbm-ws-copy { min-width: 0; flex: 1; display: grid; gap: 5px; }
.gbm-ws-copy strong {
  overflow: hidden;
  color: var(--gbm-text);
  font-size: 14.5px;
  font-weight: 590;
  line-height: 1.3;
  letter-spacing: -.018em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-ws-copy span {
  overflow: hidden;
  color: var(--gbm-muted);
  font-size: 10.5px;
  line-height: 1.35;
  letter-spacing: .01em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gbm-ws-foot {
  margin-top: 13px;
  padding-top: 11px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-top: 1px solid var(--gbm-line-soft);
}
.gbm-ws-count {
  color: var(--gbm-muted);
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: .03em;
  white-space: nowrap;
}
.gbm-ws-start {
  min-height: 34px;
  margin-left: auto;
  padding: 4px 4px 4px 11px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--gbm-line);
  border-radius: 999px;
  color: var(--gbm-text);
  background: transparent;
  font-size: 11.5px;
  font-weight: 570;
  line-height: 1;
  white-space: nowrap;
  transition: transform 340ms var(--gbm-ease), border-color 340ms var(--gbm-ease), background-color 340ms var(--gbm-ease);
}
.gbm-ws-start > svg { flex: none; color: var(--gbm-muted); transition: color 340ms var(--gbm-ease); }
.gbm-ws-start-arrow {
  width: 25px;
  height: 25px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--gbm-copy);
  background: color-mix(in srgb, var(--gbm-layer-high) 72%, transparent);
  transition: transform 340ms var(--gbm-ease), color 340ms var(--gbm-ease), background-color 340ms var(--gbm-ease);
}

.gbm-empty {
  margin-top: 30px;
  padding: 7px;
  border: 1px solid var(--gbm-line);
  border-radius: 30px;
  background: color-mix(in srgb, var(--gbm-layer-high) 28%, transparent);
  animation: gbm-rise 700ms 170ms var(--gbm-ease) backwards;
}
.gbm-root[data-empty="true"] .gbm-stage { padding-bottom: clamp(26px, 4vh, 38px); }
.gbm-root[data-empty="true"] .gbm-empty { margin-top: 22px; }
.gbm-empty-core {
  padding: clamp(24px, 3.2vw, 38px);
  border: 1px solid color-mix(in srgb, var(--gbm-text) 7%, transparent);
  border-radius: 23px;
  background: color-mix(in srgb, var(--gbm-layer) 88%, var(--gbm-base) 12%);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--gbm-text) 7%, transparent);
}
.gbm-empty-label {
  margin: 0;
  color: var(--gbm-accent);
  font-family: var(--gbm-latin);
  font-size: 9px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: .15em;
}
.gbm-empty h2 {
  max-width: 24em;
  margin: 12px 0 0;
  color: var(--gbm-text);
  font-family: var(--gbm-serif);
  font-size: clamp(25px, 2.4vw, 34px);
  font-weight: 560;
  line-height: 1.3;
  letter-spacing: -.025em;
  text-wrap: balance;
}
.gbm-empty-copy {
  max-width: 48em;
  margin: 11px 0 0;
  color: var(--gbm-copy);
  font-size: 13px;
  line-height: 1.8;
}
.gbm-empty-actions { margin-top: 20px; display: flex; flex-wrap: wrap; gap: 9px; }
.gbm-empty button {
  min-height: 38px;
  padding: 0 16px;
  border: 1px solid var(--gbm-line);
  border-radius: 999px;
  color: var(--gbm-text);
  background: transparent;
  font-size: 12px;
  font-weight: 580;
  transition: transform 340ms var(--gbm-ease), border-color 340ms var(--gbm-ease), background-color 340ms var(--gbm-ease), opacity 280ms var(--gbm-ease);
}
.gbm-empty button[data-gaea-board-home-create] {
  border-color: transparent;
  color: var(--gbm-base);
  background: var(--gbm-text);
}
.gbm-empty button:disabled { cursor: default; opacity: .52; }

.gbm-foot {
  flex: none;
  margin-top: 26px;
  padding-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  border-top: 1px solid var(--gbm-line-soft);
  color: var(--gbm-muted);
  font-family: var(--gbm-latin);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: .14em;
  animation: gbm-rise 700ms 300ms var(--gbm-ease) backwards;
}
.gbm-foot span:last-child {
  font-family: var(--gbm-sans);
  letter-spacing: .035em;
  text-align: right;
}

.gbm-new:focus-visible,
.gbm-resume:focus-visible,
.gbm-quick:focus-visible,
.gbm-session:focus-visible,
.gbm-ws-start:focus-visible,
.gbm-empty button:focus-visible {
  outline: 2px solid var(--gbm-accent);
  outline-offset: 2px;
}

@keyframes gbm-rise {
  from { opacity: 0; transform: translateY(11px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gbm-preview-in {
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gbm-motif-in {
  from { opacity: 0; transform: translateY(-46%) rotate(-4deg) scale(.94); }
  to { opacity: var(--gbm-motif-opacity); transform: translateY(-50%) rotate(-2deg) scale(1); }
}

@media (hover: hover) and (pointer: fine) {
  .gbm-new:not(:disabled):hover {
    transform: translateY(-2px);
    box-shadow: 0 26px 46px -28px color-mix(in srgb, var(--gbm-text) 88%, transparent);
  }
  .gbm-new:not(:disabled):hover .gbm-new-arrow { transform: translate(2px, -2px) scale(1.04); }
  .gbm-resume:hover {
    border-color: color-mix(in srgb, var(--gbm-accent) 38%, transparent);
    background: color-mix(in srgb, var(--gbm-layer-high) 68%, var(--gbm-base) 32%);
    transform: translateY(-1px);
  }
  .gbm-resume:hover .gbm-resume-arrow { color: var(--gbm-accent); transform: translate(2px, -1px); }
  .gbm-quick:not(:disabled):hover {
    background: color-mix(in srgb, var(--gbm-accent) 6%, transparent);
    transform: translateX(2px);
  }
  .gbm-quick:not(:disabled):hover .gbm-quick-glyph {
    color: var(--gbm-accent);
    border-color: color-mix(in srgb, var(--gbm-accent) 36%, transparent);
    background: color-mix(in srgb, var(--gbm-accent) 8%, var(--gbm-layer));
    transform: scale(1.04);
  }
  .gbm-quick:not(:disabled):hover .gbm-quick-arrow { color: var(--gbm-accent); transform: translate(2px, -1px); }
  .gbm-session:hover .gbm-session-mark {
    border-color: var(--gbm-accent);
    background: var(--gbm-accent);
    transform: scale(1.15);
  }
  .gbm-session:hover .gbm-session-title { color: var(--gbm-accent); transform: translateX(3px); }
  .gbm-session:hover .gbm-session-arrow { color: var(--gbm-accent); transform: translate(2px, -1px); }
  .gbm-ws:hover {
    border-color: color-mix(in srgb, var(--gbm-accent) 28%, transparent);
    background: color-mix(in srgb, var(--gbm-accent) 4%, transparent);
    transform: translateY(-2px);
  }
  .gbm-ws-start:hover {
    border-color: color-mix(in srgb, var(--gbm-accent) 38%, transparent);
    background: color-mix(in srgb, var(--gbm-accent) 5%, transparent);
  }
  .gbm-ws-start:hover > svg { color: var(--gbm-accent); }
  .gbm-ws-start:hover .gbm-ws-start-arrow {
    color: var(--gbm-accent);
    background: color-mix(in srgb, var(--gbm-accent) 12%, transparent);
    transform: translate(1px, -1px) scale(1.04);
  }
  .gbm-empty button:not(:disabled):hover {
    border-color: color-mix(in srgb, var(--gbm-accent) 38%, transparent);
    background: color-mix(in srgb, var(--gbm-accent) 6%, transparent);
    transform: translateY(-1px);
  }
  .gbm-empty button[data-gaea-board-home-create]:not(:disabled):hover {
    border-color: transparent;
    background: var(--gbm-text);
  }
}
.gbm-new:not(:disabled):active,
.gbm-ws-start:active,
.gbm-empty button:not(:disabled):active { transform: scale(.98); }
.gbm-resume:active,
.gbm-quick:not(:disabled):active,
.gbm-session:active { transform: scale(.992); }

@container gaea-board-home (max-width: 1040px) {
  .gbm-stage {
    grid-template-columns: minmax(0, 1fr) minmax(340px, .82fr);
    gap: 38px;
  }
  .gbm-hero { min-height: 420px; }
  .gbm-hero h1 { font-size: clamp(88px, 10.8cqw, 126px); }
  .gbm-lead { font-size: clamp(24px, 2.7cqw, 31px); }
  .gbm-motif { right: -10%; width: min(40cqw, 420px); }
}
@container gaea-board-home (max-width: 860px) {
  .gbm-shell { padding: 20px 22px 22px; }
  .gbm-stage {
    padding: 34px 0 42px;
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }
  .gbm-hero { min-height: 0; padding: 4px 0 0; display: block; }
  .gbm-motif { top: 28%; right: -14%; width: min(62cqw, 450px); }
  .gbm-hero h1 { font-size: clamp(88px, 18cqw, 140px); }
  .gbm-lead { margin-top: 24px; font-size: clamp(26px, 5cqw, 34px); }
  .gbm-desc { max-width: 34em; }
  .gbm-hero-meta { margin-top: 32px; }
  .gbm-launch { max-width: none; }
  .gbm-sessions { grid-template-columns: minmax(0, 1fr); }
}
@container gaea-board-home (max-width: 620px) {
  .gbm-shell { padding: 15px 16px 19px; }
  .gbm-top { min-height: 34px; padding-bottom: 13px; gap: 14px; }
  .gbm-brand { gap: 10px; }
  .gbm-brand-mark { width: 31px; height: 31px; border-radius: 10px; }
  .gbm-brand-copy strong { font-size: 12px; }
  .gbm-brand-copy span { font-size: 8px; }
  .gbm-status { gap: 8px; font-size: 12px; }
  .gbm-stage { padding: 28px 0 34px; gap: 24px; }
  .gbm-kicker { gap: 8px; font-size: 9.5px; letter-spacing: .12em; }
  .gbm-kicker-rule { width: 22px; }
  .gbm-hero h1 { margin-top: 20px; font-size: clamp(76px, 24cqw, 106px); }
  .gbm-lead { margin-top: 20px; font-size: 25px; }
  .gbm-desc { margin-top: 11px; font-size: 13.5px; line-height: 1.82; }
  .gbm-hero-meta { margin-top: 27px; gap: 17px; }
  .gbm-hero-code { display: none; }
  .gbm-motif { --gbm-motif-opacity: .075; top: 16%; right: -26%; width: 86cqw; }
  .gbm-launch { padding: 6px; border-radius: 27px; }
  .gbm-launch-core { padding: 19px 16px 15px; border-radius: 21px; }
  .gbm-new { min-height: 62px; margin-top: 15px; padding-left: 18px; }
  .gbm-new-arrow { width: 46px; height: 46px; }
  .gbm-quick-block { margin-top: 17px; padding-top: 15px; }
  .gbm-quick { min-height: 58px; padding-left: 5px; padding-right: 5px; }
  .gbm-session { grid-template-columns: 11px minmax(0, 1fr) auto 20px; gap: 9px; }
  .gbm-section-head { margin-bottom: 10px; }
  .gbm-section-head h2 { font-size: 17px; }
  .gbm-workspaces-section { margin-top: 24px; }
  .gbm-ws { border-radius: 21px; }
  .gbm-empty { margin-top: 25px; border-radius: 26px; }
  .gbm-empty-core { border-radius: 20px; }
  .gbm-foot { margin-top: 22px; flex-direction: column; align-items: flex-start; gap: 5px; font-size: 11px; }
  .gbm-foot span:last-child { text-align: left; }
}
@media (prefers-reduced-motion: reduce) {
  .gbm-root *,
  .gbm-root *::before,
  .gbm-root *::after {
    animation: none !important;
    transition: none !important;
    transform: none !important;
  }
}
/* 手机档顶栏（2027-01-01 用户令「各个板块的首页也是如此」）：官方折叠钮孤在首页顶上那条
   带——把品牌行提升成固定顶栏接到它右边，与 MobileHome 同款。left 54 让过钮盒（x 4–48），
   行盒 top 3 / 高 44 与钮盒同轨；抽屉滑出时被抽屉与遮罩盖住，点遮罩即回。桌面宽视口不进
   这段媒体查询，顶栏照旧在文档流里。 */
@media (max-width: 767px) {
  .gbm-top { position: fixed; top: 3px; left: 54px; right: 14px; min-height: 44px; padding-bottom: 0; z-index: 5; align-items: center; }
  /* 上游面板自带 48px 顶距（折叠钮就住在这一段），这里只补 16px——原来的 56 叠上去成了双重空白 */
  .gbm-main { padding-top: 16px; }
  /* 顶栏迁走后原桌面排版的大顶距在手机上成了空白带——收紧到与首页同节奏（内容 ~103 起） */
  .gbm-stage { padding-top: 24px; }
}
`

export function BoardHomePanel(props: { useWorkspaces?: any; useSessions?: any }) {
  const board = useActiveBoard()
  const store = useBoardAssignments()
  const rawItems = typeof props.useWorkspaces === 'function'
    ? (props.useWorkspaces((s: any) => s?.items) as WorkspaceItem[])
    : []
  const rawArchived = typeof props.useWorkspaces === 'function'
    ? (props.useWorkspaces((s: any) => s?.archivedSessionIds) as string[])
    : []
  const sessions = typeof props.useSessions === 'function' ? (props.useSessions((s: any) => s) as any) : null
  const [creating, setCreating] = useState(false)
  const items = useMemo(() => (rawItems || []).filter((w) => w && typeof w.workspaceId === 'string'), [rawItems])
  const archived = useMemo(() => rawArchived || [], [rawArchived])

  const meta = LAUNCHER_BOARDS.find((entry) => entry.label === board)
  const prompts = (CONVERSATION_BOARDS as Record<string, { prompts: Array<{ label: string; prompt: string; icon: string }> }>)[board]?.prompts || []

  // 首页不再按工作区回放会话：先把名下所有工作区的有效会话汇成一条「最近继续」，
  // 工作区本身只留一张精简入口卡。过滤口径不变（空白 / 子代理 / 归档会话不列）。
  const view = useMemo(() => {
    const byId = sessions?.byId || {}
    const archivedSet = new Set(archived)
    const rowsOf = (w: WorkspaceItem): SessionRow[] => (w.sessionIds || [])
      .map((id) => byId[id] as SessionRow | undefined)
      .filter((s): s is SessionRow => !!s && !s.blank && !s.parentId && !archivedSet.has(s.id))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    const workspaces = boardWorkspaces(board, items, store.assignments).map((w) => {
      const rows = rowsOf(w)
      return { w, rows, latest: rows[0] || null, count: (w.sessionIds || []).filter((id) => byId[id] && !byId[id].parentId).length }
    })
    const pooled: Array<{ s: SessionRow; w: WorkspaceItem }> = []
    const seen = new Set<string>()
    for (const entry of workspaces) {
      for (const s of entry.rows) {
        if (seen.has(s.id)) continue
        seen.add(s.id)
        pooled.push({ s, w: entry.w })
      }
    }
    pooled.sort((a, b) => (b.s.updatedAt || 0) - (a.s.updatedAt || 0))
    // 「新会话」默认落在最近用过的工作区（名下有最近更新的会话），否则第一个
    const ranked = workspaces.slice().sort((a, b) => (b.latest?.updatedAt || 0) - (a.latest?.updatedAt || 0))
    return {
      workspaces,
      defaultWorkspace: ranked[0] || null,
      latest: pooled[0]?.s || null,
      recent: pooled.slice(0, RECENT_LIMIT),
      recentTotal: pooled.length,
      sessionTotal: workspaces.reduce((sum, entry) => sum + entry.count, 0),
    }
  }, [board, items, archived, sessions, store.assignments])

  const start = (workspaceId: string | undefined, prompt?: string) => {
    const uw = service('uiWorkspace')
    if (!workspaceId || typeof uw?.startSession !== 'function') {
      openAssign()
      return
    }
    const options: Record<string, unknown> = {}
    if (BOARD_PRESET[board]) options.agentPreset = BOARD_PRESET[board]
    if (prompt !== undefined) {
      // 快捷开始：预填进输入框（不直接发），输入框里已有的草稿被它替换
      options.prompt = prompt
      options.whenDraftExists = 'replace'
    }
    try {
      uw.startSession(workspaceId, options)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页新建会话失败：', error)
    }
  }
  const openSession = (sessionId: string) => {
    try {
      service('uiWorkspace')?.openSession?.(sessionId)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页打开会话失败：', error)
    }
  }
  const openAssign = () => {
    try {
      service('layout')?.selectPanel?.(ASSIGN_PANEL_ID)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页打不开工作区归属面板：', error)
    }
  }
  const dbPanel = DB_PANELS[board]
  const openDb = () => {
    if (!dbPanel) return
    try {
      service('layout')?.selectPanel?.(dbPanel.id)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页打不开数据库面板：', error)
    }
  }
  // 空态里的「新建工作区」：gaea-sidebar 把板块默认工作区的首建桥挂在这个全局名上（板块名同名的
  // 目录不在默认工作区根下就建一个、注册成工作区并归入本板块）。桥不在（侧栏包没起）就退回去归属。
  const createWorkspace = async () => {
    const create = (window as unknown as { __gaeaBoardCreateWorkspace?: (label: string) => Promise<string> }).__gaeaBoardCreateWorkspace
    if (typeof create !== 'function') {
      openAssign()
      return
    }
    setCreating(true)
    try {
      const workspaceId = await create(board)
      if (typeof workspaceId === 'string' && workspaceId) start(workspaceId)
    } catch (error) {
      console.warn('[gaea-desktop] 板块首页新建工作区失败：', error)
    } finally {
      setCreating(false)
    }
  }

  const identity = BOARD_IDENTITY[board] || BOARD_IDENTITY['聊天']

  return (
    <div className="gbm-root" data-gaea-board-home-panel="" data-board={board} data-empty={view.workspaces.length === 0 ? 'true' : 'false'}>
      <style>{CSS}</style>
      <div className="gbm-shell">
        <header className="gbm-top">
          <div className="gbm-brand">
            <span className="gbm-brand-mark">
              <BoardGlyph path={meta?.icon || 'M12 4v16|M4 12h16'} size={17} />
            </span>
            <div className="gbm-brand-copy">
              <strong>GAEA</strong>
              <span>{identity.latin} / BOARD {identity.index}</span>
            </div>
          </div>
          <div className="gbm-status">
            <span className="gbm-status-dot" aria-hidden="true" />
            <span>
              {view.workspaces.length
                ? `${view.workspaces.length} 个工作区 · ${view.sessionTotal} 个会话`
                : '尚未接入工作区'}
            </span>
          </div>
        </header>

        <main className="gbm-main">
          <section className="gbm-stage" aria-labelledby="gbm-title">
            <div className="gbm-hero">
              <svg className="gbm-motif" viewBox="0 0 520 520" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
                {identity.motif.split('|').map((d) => <path d={d} key={d} />)}
              </svg>
              <div className="gbm-hero-copy">
                <p className="gbm-kicker">
                  <span className="gbm-kicker-rule" aria-hidden="true" />
                  <span>{identity.latin}</span>
                  <em>· {board}</em>
                </p>
                <h1 id="gbm-title">{board}</h1>
                {meta ? <p className="gbm-lead">{meta.title}</p> : null}
                {meta ? <p className="gbm-desc">{meta.copy}</p> : null}
              </div>
              <div className="gbm-hero-meta">
                <div className="gbm-stat">
                  <strong>{String(view.workspaces.length).padStart(2, '0')}</strong>
                  <span>工作区</span>
                </div>
                <span className="gbm-stat-rule" aria-hidden="true" />
                <div className="gbm-stat">
                  <strong>{String(view.sessionTotal).padStart(2, '0')}</strong>
                  <span>会话</span>
                </div>
                <span className="gbm-hero-code">
                  <strong>{identity.index} / 04</strong>
                  {identity.lead}
                </span>
              </div>
            </div>

            <aside className="gbm-launch" aria-label={`${board}开始入口`}>
              <div className="gbm-launch-core">
                <div className="gbm-launch-head">
                  <span>{identity.launch}</span>
                  <small>Start here</small>
                </div>
                <button
                  type="button"
                  className="gbm-new"
                  data-gaea-board-home-new=""
                  disabled={!view.defaultWorkspace}
                  title={view.defaultWorkspace ? `在「${view.defaultWorkspace.w.title || view.defaultWorkspace.w.workspaceId}」新建会话` : '这个板块还没有归属的工作区'}
                  onClick={() => start(view.defaultWorkspace?.w.workspaceId)}
                >
                  <BoardGlyph path="M12 5v14|M5 12h14" size={17} />
                  <span className="gbm-new-label">新会话</span>
                  <span className="gbm-new-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={18} /></span>
                </button>
                {view.latest ? (
                  <button
                    type="button"
                    className="gbm-resume"
                    onClick={() => openSession(view.latest!.id)}
                    title={view.latest.displayTitle || view.latest.title || ''}
                  >
                    <span className="gbm-resume-icon" aria-hidden="true"><BoardGlyph path={RESUME_GLYPH} size={15} /></span>
                    <span className="gbm-resume-copy">
                      <small>继续上次</small>
                      <span>继续「{view.latest.displayTitle || view.latest.title || '未命名会话'}」</span>
                    </span>
                    <span className="gbm-resume-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={13} /></span>
                  </button>
                ) : null}
                {dbPanel ? (
                  <button
                    type="button"
                    className="gbm-resume gbm-db"
                    data-gaea-board-home-db=""
                    onClick={openDb}
                    title={`${dbPanel.label}（${dbPanel.hint}）`}
                  >
                    <span className="gbm-resume-icon" aria-hidden="true"><BoardGlyph path={DB_GLYPH} size={15} /></span>
                    <span className="gbm-resume-copy">
                      <small>数据库</small>
                      <span>{dbPanel.label} · {dbPanel.hint}</span>
                    </span>
                    <span className="gbm-resume-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={13} /></span>
                  </button>
                ) : null}
                {prompts.length ? (
                  <div className="gbm-quick-block">
                    <div className="gbm-quick-head">
                      <span>{identity.quick}</span>
                      <span>{prompts.length} 个起点</span>
                    </div>
                    <div className="gbm-quick-row" role="group" aria-label={`${board}快捷开始`}>
                      {prompts.map((item, index) => (
                        <button
                          type="button"
                          key={item.label}
                          className="gbm-quick"
                          data-gaea-board-home-quick=""
                          title={item.prompt}
                          disabled={!view.defaultWorkspace}
                          onClick={() => start(view.defaultWorkspace?.w.workspaceId, item.prompt)}
                        >
                          <span className="gbm-quick-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                          <span className="gbm-quick-glyph" aria-hidden="true"><BoardGlyph path={item.icon} size={16} /></span>
                          <span className="gbm-quick-copy">
                            <strong>{item.label}</strong>
                            <small>{item.prompt}</small>
                          </span>
                          <span className="gbm-quick-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={14} /></span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </aside>
          </section>

          {view.workspaces.length === 0 ? (
            <section className="gbm-empty" aria-label="工作区空态">
              <div className="gbm-empty-core">
                <p className="gbm-empty-label">NO WORKSPACE / {identity.index}</p>
                <h2>先为「{board}」安放一个工作区</h2>
                <p className="gbm-empty-copy">
                  「{board}」名下还没有工作区。把已有工作区归到这个板块，或者新建一个——它的会话就会出现在这里和左侧的工作区树里。
                </p>
                <div className="gbm-empty-actions">
                  <button type="button" onClick={openAssign}>去归属</button>
                  {board !== '聊天' ? (
                    <button type="button" data-gaea-board-home-create="" disabled={creating} onClick={() => { void createWorkspace() }}>
                      {creating ? '正在新建…' : `新建「${board}」工作区`}
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          ) : (
            <>
              <section className="gbm-recent" aria-labelledby="gbm-recent-title">
                <div className="gbm-section-head">
                  <div className="gbm-section-title">
                    <span className="gbm-section-index" aria-hidden="true">01</span>
                    <h2 id="gbm-recent-title">最近继续</h2>
                  </div>
                  <span className="gbm-section-note">
                    {view.recentTotal ? `${view.recentTotal} 条会话 · 跨工作区聚合` : '名下还没有会话'}
                  </span>
                </div>
                {view.recent.length ? (
                  <div className="gbm-sessions">
                    {view.recent.map(({ s, w }) => (
                      <button
                        type="button"
                        key={s.id}
                        className="gbm-session"
                        data-gaea-board-home-session=""
                        data-running={(s as any).running ? 'true' : 'false'}
                        onClick={() => openSession(s.id)}
                      >
                        <span className="gbm-session-mark" aria-hidden="true" />
                        <span className="gbm-session-copy">
                          <span className="gbm-session-title">{s.displayTitle || s.title || '未命名会话'}</span>
                          <span className="gbm-session-ws">{w.title || w.workspaceId}</span>
                        </span>
                        <time dateTime={s.updatedAt ? new Date(s.updatedAt).toISOString() : undefined}>{relativeTime(s.updatedAt || 0)}</time>
                        <span className="gbm-session-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={14} /></span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="gbm-session-empty">名下还没有会话。从上方选一个入口开始，第一段记录会出现在这里。</p>
                )}
              </section>

              <section className="gbm-workspaces-section" aria-labelledby="gbm-workspaces-title">
                <div className="gbm-section-head">
                  <div className="gbm-section-title">
                    <span className="gbm-section-index" aria-hidden="true">02</span>
                    <h2 id="gbm-workspaces-title">工作台</h2>
                  </div>
                  <span className="gbm-section-note">{view.workspaces.length} 个 · 归属「{board}」</span>
                </div>
                <div className="gbm-ws-grid">
                  {view.workspaces.map(({ w, count }, index) => (
                    <article className="gbm-ws" key={w.workspaceId} data-workspace={w.workspaceId}>
                      <div className="gbm-ws-core">
                        <div className="gbm-ws-head">
                          <span className="gbm-ws-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                          <div className="gbm-ws-copy" title={w.path}>
                            <strong>{w.title || w.workspaceId}</strong>
                            <span>{w.path || w.workspaceId}</span>
                          </div>
                        </div>
                        <div className="gbm-ws-foot">
                          <span className="gbm-ws-count">{count ? `${count} 个会话` : '尚未开始'}</span>
                          <button
                            type="button"
                            className="gbm-ws-start"
                            title={`在「${w.title || w.workspaceId}」新建会话`}
                            onClick={() => start(w.workspaceId)}
                          >
                            <BoardGlyph path="M12 5v14|M5 12h14" size={14} />
                            <span>新会话</span>
                            <span className="gbm-ws-start-arrow" aria-hidden="true"><BoardGlyph path={ARROW_NORTH_EAST} size={13} /></span>
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}
        </main>

        <footer className="gbm-foot">
          <span>GAEA / {identity.latin}</span>
          <span>{view.workspaces.length ? '所有会话仍可在左侧工作区树中继续' : '把一个工作区归到这里后即可开始'}</span>
        </footer>
      </div>
    </div>
  )
}
