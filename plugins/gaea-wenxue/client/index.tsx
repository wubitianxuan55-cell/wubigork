// gaea-wenxue — 文学库工作台（书架 / 阅读 / 插图 / 角色 / 设定 / 日志）。
// 书库来自 C:\AI\tuwen 下的小说工作区；角色库保持 V4 只读红线，立绘按需加载。
// 数据经同源 /gaea/wapi/*（宿主路由代理旁车 -http 面）。
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode, type UIEvent } from 'react'
import {
  Button,
  IconCheckCircleOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  IconClockOutlineRegular,
  IconCloseOutlineRegular,
  IconDataOutlineRegular,
  IconEyeOffOutlineRegular,
  IconEyeOutlineRegular,
  IconFlatListOutlineRegular,
  IconFolderOpenOutlineRegular,
  IconFullscreenOutlineRegular,
  IconLayersOutlineRegular,
  IconListPenOutlineRegular,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  IconShareOutlineRegular,
  IconShieldOutlineRegular,
  IconSparkleRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  MarkdownText,
} from '@deepseek-ai/dsh-client-ui-primitives'

// 文学库主面板 id（书架首页=导航壳 openBoard 对本 id selectPanel；panellist 同键登记）
const PANEL_ID = 'gaea-wenxue'
// 插图页签与阅读页「本章插图」是共享视图（右栏「插图」页签同一份代码）。
import { ChapterImagesStrip, IllustrationIcon, IllustrationsView } from '../../_shared/client/illustrations'

const API = '/gaea/wapi'
const WENXUE_MARKDOWN_LABELS = {
  code: { copyLabel: '复制', copiedLabel: '已复制' },
  footnotes: '脚注',
}

type TabKey = 'shelf' | 'read' | 'illustrations' | 'characters' | 'settings' | 'logs'
type LoadPhase = 'idle' | 'loading' | 'ready' | 'failed'
type ShelfSort = 'recent' | 'title' | 'chapters' | 'words'
type CharacterMode = 'library' | 'book'

interface Book {
  name: string
  path: string
  hasInfo: boolean
  chapters: number
  words: number
  finals: number
  characters: number
  modTime: number
  adultLevel?: string
}

interface CharacterItem {
  id: string
  name: string
  kind: string
  gender?: string
  age?: string
  tags?: string[]
  portraitUrl?: string
  roleType?: string
  personality?: string
  background?: string
  appearance?: string
  figure?: string
  motivation?: string
  arc?: string
  status?: string
  notes?: string
  dialogueSamples?: string[]
  updatedAt?: string
}

interface BookCharacter {
  path: string
  name: string
  words: number
  excerpt: string
  modTime: number
}

interface RelationshipNode {
  path: string
  name: string
  relation?: string
  excerpt?: string
  center: boolean
  degree: number
}

interface RelationshipEdge {
  source: string
  target: string
  label?: string
}

interface Chapter {
  path: string
  name: string
  number: number
  title: string
  words: number
  modTime: number
}

interface SettingDoc {
  path: string
  name: string
  words: number
}

interface LogEntry {
  ts: string
  transport: string
  tool: string
  action?: string
  durMs: number
  ok: boolean
  err?: string
}

const TAB_META: Array<{ key: TabKey; label: string; hint: string; icon: ReactNode }> = [
  { key: 'shelf', label: '书架', hint: '全部小说与当前作品', icon: <IconFolderOpenOutlineRegular size={16} /> },
  { key: 'read', label: '阅读', hint: '定稿章节阅读室', icon: <IconListPenOutlineRegular size={16} /> },
  { key: 'illustrations', label: '插图', hint: '本书图册与章节配图', icon: <IllustrationIcon size={16} /> },
  { key: 'characters', label: '角色', hint: '共用角色库与本书角色卡', icon: <IconDataOutlineRegular size={16} /> },
  { key: 'settings', label: '设定', hint: '世界观与故事档案', icon: <IconLayersOutlineRegular size={16} /> },
  { key: 'logs', label: '日志', hint: '旁车调用与错误追踪', icon: <IconClockOutlineRegular size={16} /> },
]

const ROOT_CSS = `
.wxl-root {
  --wxl-accent: var(--dsw-alias-state-business-primary);
  --wxl-accent-soft: color-mix(in srgb, var(--wxl-accent) 10%, transparent);
  --wxl-accent-mid: color-mix(in srgb, var(--wxl-accent) 18%, transparent);
  --wxl-line: var(--dsw-alias-border-l2);
  --wxl-line-strong: var(--dsw-alias-border-l4);
  --wxl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --wxl-panel-2: var(--dsw-alias-bg-layer-2);
  --wxl-text: var(--dsw-alias-label-primary);
  --wxl-secondary: var(--dsw-alias-label-secondary);
  --wxl-muted: var(--dsw-alias-label-tertiary);
  --wxl-ok: var(--dsw-alias-state-success-primary);
  --wxl-warn: var(--dsw-alias-state-warn-primary);
  --wxl-danger: var(--dsw-alias-state-error-primary);
  --wxl-cool: color-mix(in srgb, var(--wxl-accent) 7%, var(--dsw-alias-bg-base));
  --wxl-mint: color-mix(in srgb, var(--wxl-ok) 6%, var(--dsw-alias-bg-base));
  --wxl-warm: color-mix(in srgb, var(--wxl-warn) 6%, var(--dsw-alias-bg-base));
  --wxl-card: color-mix(in srgb, var(--wxl-panel-2) 44%, var(--dsw-alias-bg-base));
  --wxl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  --wxl-serif: "Iowan Old Style", "Songti SC", "STSong", "Noto Serif CJK SC", serif;
  height: var(--dsh-conversation-viewport-height, 100%);
  max-height: var(--dsh-conversation-viewport-height, 100%);
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--wxl-text);
  background: var(--dsw-alias-bg-base);
  font-size: 12.5px;
  container-type: inline-size;
  position: relative;
  container-name: gaea-wenxue-library;
}
.wxl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.wxl-root *, .wxl-root *::before, .wxl-root *::after { box-sizing: border-box; }
.wxl-root button, .wxl-root input, .wxl-root select, .wxl-root textarea { font: inherit; }
.wxl-root button, .wxl-root [tabindex] { touch-action: manipulation; }
.wxl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--wxl-accent));
  outline-offset: 2px;
}
.wxl-sr {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
  border: 0 !important;
}
.wxl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 13px;
  /* 不可收缩：头部原是可收缩的 flex 项，正文一长就被挤到最小高度——手机档两行头部
     在阅读页签下整行动作钮被正文盖掉（2026-12-20 真机） */
  flex: none;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--wxl-line);
  background:
    radial-gradient(circle at 14% -90%, color-mix(in srgb, var(--wxl-accent) 14%, transparent), transparent 46%),
    linear-gradient(180deg, color-mix(in srgb, var(--wxl-panel-2) 46%, transparent), transparent);
}
.wxl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.wxl-brand-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--wxl-accent) 38%, var(--wxl-line));
  border-radius: 8px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
}
.wxl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.wxl-title { font-size: 15px; font-weight: 680; letter-spacing: -.015em; white-space: nowrap; }
.wxl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--wxl-line);
  color: var(--wxl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.wxl-tabs { display: flex; min-width: 0; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.wxl-tabs::-webkit-scrollbar { display: none; }
.wxl-tab {
  position: relative;
  height: 30px;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--wxl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.wxl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-tab[aria-selected="true"] { background: var(--wxl-accent-soft); color: var(--wxl-text); font-weight: 600; }
.wxl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--wxl-accent);
}
.wxl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--wxl-text) 6%, transparent);
  color: var(--wxl-muted);
  font-family: var(--wxl-mono);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.wxl-header-actions { display: flex; align-items: center; gap: 7px; }
.wxl-book-select {
  height: 30px;
  max-width: 170px;
  min-width: 100px;
  padding: 0 24px 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-text);
  font-size: 10.5px;
}
.wxl-header-error { max-width: 150px; overflow: hidden; color: var(--wxl-warn); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.wxl-shelf-page, .wxl-logs-page { height: 100%; min-height: 0; overflow-y: auto; padding: 14px; background: var(--dsw-alias-bg-base); }
.wxl-feature {
  min-height: 230px;
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 260px;
  gap: 22px;
  align-items: center;
  padding: 22px 24px;
  border: .5px solid var(--wxl-line);
  border-radius: 13px;
  animation: wxl-feature-in .22s ease;
  background:
    radial-gradient(circle at 85% 12%, color-mix(in srgb, var(--wxl-accent) 10%, transparent), transparent 34%),
    linear-gradient(135deg, var(--wxl-cool), var(--wxl-card));
}
/* 点书卡展开详情（key 换书名重挂）时的入场动画 */
@keyframes wxl-feature-in {
  from { opacity: .4; transform: translateY(-5px); }
  to { opacity: 1; transform: none; }
}
.wxl-cover {
  --wxl-cover-tone: var(--dsw-alias-state-business-primary);
  position: relative;
  width: 138px;
  height: 196px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex: none;
  overflow: hidden;
  padding: 15px 13px 13px 17px;
  border: 1px solid color-mix(in srgb, var(--wxl-cover-tone) 32%, var(--wxl-line));
  border-radius: 5px 9px 9px 5px;
  background:
    linear-gradient(90deg, color-mix(in srgb, var(--wxl-cover-tone) 28%, transparent) 0 8px, transparent 8px),
    linear-gradient(150deg, color-mix(in srgb, var(--wxl-cover-tone) 9%, var(--wxl-panel)), color-mix(in srgb, var(--wxl-cover-tone) 17%, var(--wxl-panel)));
  box-shadow: var(--dsw-elevation-soft), inset 3px 0 0 color-mix(in srgb, var(--wxl-cover-tone) 24%, transparent);
  color: color-mix(in srgb, var(--wxl-cover-tone) 45%, var(--wxl-text));
}
.wxl-cover::before { content: ""; position: absolute; inset: 9px; border: .5px solid color-mix(in srgb, var(--wxl-cover-tone) 28%, var(--wxl-line)); border-radius: 4px 7px 7px 4px; pointer-events: none; }
.wxl-cover::after { content: ""; position: absolute; right: -32px; bottom: -24px; width: 120px; height: 120px; border: 1px solid color-mix(in srgb, var(--wxl-cover-tone) 20%, transparent); border-radius: 50%; }
.wxl-cover.is-small { width: 66px; height: 92px; padding: 9px 7px 7px 10px; border-radius: 4px 6px 6px 4px; }
.wxl-cover.is-small::before { inset: 5px; }
.wxl-cover-index { color: color-mix(in srgb, var(--wxl-cover-tone) 42%, var(--wxl-muted)); font-family: var(--wxl-mono); font-size: 8px; letter-spacing: .14em; }
.wxl-cover-title { position: relative; z-index: 1; color: inherit; font-family: var(--wxl-serif); font-size: 20px; font-weight: 700; line-height: 1.25; letter-spacing: -.04em; text-wrap: balance; }
.wxl-cover.is-small .wxl-cover-title { font-size: 11px; line-height: 1.35; }
.wxl-cover-foot { position: relative; z-index: 1; color: color-mix(in srgb, var(--wxl-cover-tone) 34%, var(--wxl-muted)); font-family: var(--wxl-mono); font-size: 8px; }
.wxl-feature-copy { min-width: 0; }
.wxl-feature-kicker { color: var(--wxl-accent); font-size: 9.5px; font-weight: 650; letter-spacing: .08em; }
.wxl-feature-copy h1 { margin: 10px 0 8px; color: var(--wxl-text); font-family: var(--wxl-serif); font-size: clamp(24px, 3vw, 38px); font-weight: 700; line-height: 1.2; letter-spacing: -.045em; text-wrap: balance; }
.wxl-feature-meta { display: flex; flex-wrap: wrap; gap: 5px 12px; color: var(--wxl-muted); font-size: 10px; }
.wxl-feature-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 18px; }
.wxl-feature-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.wxl-stat {
  min-width: 0;
  padding: 10px 11px;
  border: .5px solid var(--wxl-line);
  border-radius: 9px;
  background: color-mix(in srgb, var(--wxl-panel) 72%, transparent);
}
.wxl-stat:nth-child(2) { background: color-mix(in srgb, var(--wxl-mint) 58%, var(--wxl-card)); }
.wxl-stat:nth-child(3) { background: color-mix(in srgb, var(--wxl-warm) 52%, var(--wxl-card)); }
.wxl-stat:nth-child(4) { background: color-mix(in srgb, var(--wxl-accent-soft) 58%, var(--wxl-card)); }
.wxl-stat span { display: block; color: var(--wxl-muted); font-size: 9px; }
.wxl-stat strong { display: block; margin-top: 6px; color: var(--wxl-text); font-family: var(--wxl-mono); font-size: 18px; font-weight: 620; font-variant-numeric: tabular-nums; letter-spacing: -.04em; }
.wxl-library-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 20px; padding-top: 14px; border-top: .5px solid var(--wxl-line); }
.wxl-library-head h2 { margin: 0; font-size: 12px; font-weight: 660; }
.wxl-library-head .wxl-count { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-shelf-tools { display: flex; align-items: center; gap: 7px; margin-left: auto; }
.wxl-search { width: min(280px, 38vw); min-width: 170px; }
.wxl-select {
  height: 30px;
  min-width: 0;
  padding: 0 24px 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-text);
  font-size: 10.5px;
}
.wxl-book-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 8px; margin-top: 10px; }
.wxl-book-card {
  min-width: 0;
  display: grid;
  grid-template-columns: 66px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 11px;
  border: .5px solid var(--wxl-line);
  border-radius: 11px;
  background: color-mix(in srgb, var(--wxl-card) 82%, transparent);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.wxl-book-card:nth-child(4n+1) { background: color-mix(in srgb, var(--wxl-cool) 52%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+2) { background: color-mix(in srgb, var(--wxl-mint) 50%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+3) { background: color-mix(in srgb, var(--wxl-warm) 46%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+4) { background: color-mix(in srgb, var(--wxl-accent-soft) 50%, var(--wxl-card)); }
.wxl-book-card:hover { border-color: color-mix(in srgb, var(--wxl-accent) 34%, var(--wxl-line)); transform: translateY(-1px); }
.wxl-book-card.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 40%, var(--wxl-line)); box-shadow: inset 2px 0 0 var(--wxl-accent); }
.wxl-book-copy { min-width: 0; }
.wxl-book-title { overflow: hidden; color: var(--wxl-text); font-family: var(--wxl-serif); font-size: 15px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.wxl-book-meta { display: flex; flex-wrap: wrap; gap: 3px 8px; margin-top: 5px; color: var(--wxl-muted); font-size: 9px; }
.wxl-book-note { display: -webkit-box; margin-top: 6px; overflow: hidden; color: var(--wxl-secondary); font-size: 10px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.wxl-empty {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--wxl-secondary);
  text-align: center;
}
.wxl-empty-icon { width: 38px; height: 38px; display: grid; place-items: center; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-empty strong { color: var(--wxl-text); font-size: 13px; }
.wxl-empty p { max-width: 420px; margin: 0; font-size: 11px; line-height: 1.7; }
.wxl-skeleton { padding: 10px; }
.wxl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--wxl-text) 5%, transparent), color-mix(in srgb, var(--wxl-text) 10%, transparent), color-mix(in srgb, var(--wxl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: wxl-shimmer 1.25s ease-in-out infinite;
}
.wxl-spin { animation: wxl-spin .9s linear infinite; }
@keyframes wxl-shimmer { to { background-position: -120% 0; } }
@keyframes wxl-spin { to { transform: rotate(360deg); } }
.wxl-read-workspace {
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 276px minmax(0, 1fr) 226px;
  grid-template-areas: "toc reader info";
  overflow: hidden;
  background: var(--wxl-read-bg, var(--dsw-alias-bg-base));
}
.wxl-read-workspace.is-toc-collapsed { grid-template-columns: 0 minmax(0, 1fr) 226px; }
.wxl-read-workspace.is-info-collapsed { grid-template-columns: 276px minmax(0, 1fr) 0; }
.wxl-read-workspace.is-toc-collapsed.is-info-collapsed,
.wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr) 0; }
.wxl-read-workspace.is-toc-collapsed > .wxl-chapter-rail,
.wxl-read-workspace.is-info-collapsed > .wxl-read-aside,
.wxl-read-workspace.is-focus > .wxl-chapter-rail,
.wxl-read-workspace.is-focus > .wxl-read-aside { visibility: hidden; pointer-events: none; }
.wxl-read-workspace[data-reading-surface="paper"] {
  --wxl-read-bg: color-mix(in srgb, var(--dsw-alias-bg-base) 93%, var(--wxl-warn) 7%);
  --wxl-paper-bg: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--wxl-warn) 8%);
  --wxl-read-rail: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, var(--wxl-warn) 10%);
}
.wxl-read-workspace[data-reading-surface="mist"] {
  --wxl-read-bg: color-mix(in srgb, var(--dsw-alias-bg-base) 92%, var(--wxl-accent) 8%);
  --wxl-paper-bg: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, var(--wxl-accent) 10%);
  --wxl-read-rail: color-mix(in srgb, var(--dsw-alias-bg-base) 89%, var(--wxl-accent) 11%);
}
.wxl-read-workspace[data-reading-surface="night"] {
  color-scheme: dark;
  --wxl-read-bg: Canvas;
  --wxl-paper-bg: color-mix(in srgb, Canvas 92%, CanvasText 8%);
  --wxl-read-text: CanvasText;
  --wxl-read-rail: color-mix(in srgb, Canvas 88%, CanvasText 12%);
  --wxl-text: CanvasText;
  --wxl-secondary: color-mix(in srgb, CanvasText 82%, Canvas);
  --wxl-muted: color-mix(in srgb, CanvasText 62%, Canvas);
  --wxl-line: color-mix(in srgb, CanvasText 20%, Canvas);
  --wxl-line-strong: color-mix(in srgb, CanvasText 32%, Canvas);
  --wxl-panel: color-mix(in srgb, Canvas 92%, CanvasText 8%);
  --wxl-panel-2: color-mix(in srgb, Canvas 86%, CanvasText 14%);
  --wxl-card: color-mix(in srgb, Canvas 89%, CanvasText 11%);
  --wxl-cool: color-mix(in srgb, Canvas 94%, Highlight 6%);
  --wxl-warm: color-mix(in srgb, Canvas 94%, CanvasText 6%);
  --wxl-accent-soft: color-mix(in srgb, var(--wxl-accent) 18%, transparent);
}
.wxl-chapter-rail, .wxl-reader, .wxl-read-aside, .wxl-list-pane, .wxl-detail-pane, .wxl-doc-pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.wxl-read-workspace > .wxl-chapter-rail { grid-area: toc; }
.wxl-read-workspace > .wxl-reader { grid-area: reader; }
.wxl-read-workspace > .wxl-read-aside { grid-area: info; }
.wxl-chapter-rail, .wxl-list-pane {
  border-right: .5px solid var(--wxl-line);
  background: linear-gradient(180deg, var(--wxl-cool), color-mix(in srgb, var(--wxl-panel) 72%, var(--dsw-alias-bg-base)));
}
.wxl-read-workspace > .wxl-chapter-rail { background: var(--wxl-read-rail, var(--wxl-cool)); }
.wxl-reader { background: var(--wxl-read-bg, var(--dsw-alias-bg-base)); }
.wxl-read-aside { border-left: .5px solid var(--wxl-line); background: linear-gradient(180deg, var(--wxl-warm), color-mix(in srgb, var(--wxl-panel) 76%, var(--dsw-alias-bg-base))); }
.wxl-read-workspace > .wxl-read-aside { background: var(--wxl-read-rail, var(--wxl-warm)); }
.wxl-pane-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border-bottom: .5px solid var(--wxl-line);
  background: color-mix(in srgb, var(--wxl-cool) 58%, var(--wxl-panel));
}
.wxl-pane-title { min-width: 0; flex: 1 1 auto; overflow: hidden; font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.wxl-count { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.wxl-tools { padding: 7px 8px; border-bottom: .5px solid var(--wxl-line); }
.wxl-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; }
.wxl-chapter-list, .wxl-doc-list, .wxl-character-list { padding: 5px 6px 14px; }
.wxl-list-button {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  border: .5px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.wxl-list-button + .wxl-list-button { margin-top: 2px; }
.wxl-list-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.wxl-list-button.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 28%, var(--wxl-line)); background: var(--wxl-accent-soft); box-shadow: inset 2px 0 0 var(--wxl-accent); }
.wxl-list-index { width: 22px; flex: none; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-list-copy { min-width: 0; flex: 1 1 auto; }
.wxl-list-title { overflow: hidden; color: var(--wxl-text); font-size: 11.5px; font-weight: 600; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.wxl-list-meta { display: flex; flex-wrap: wrap; gap: 3px 7px; margin-top: 3px; color: var(--wxl-muted); font-size: 9px; }
.wxl-list-excerpt { display: -webkit-box; margin-top: 4px; overflow: hidden; color: var(--wxl-secondary); font-size: 9.5px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.wxl-reader-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--wxl-line);
  background: color-mix(in srgb, var(--wxl-warm) 58%, var(--wxl-panel));
}
.wxl-read-workspace > .wxl-reader > .wxl-reader-head { background: color-mix(in srgb, var(--wxl-read-rail, var(--wxl-warm)) 72%, var(--wxl-panel)); }
.wxl-reader-head-copy { min-width: 0; flex: 1 1 auto; }
.wxl-reader-head-copy strong { display: block; overflow: hidden; font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-reader-head-copy span { display: block; margin-top: 1px; color: var(--wxl-muted); font-size: 9px; }
.wxl-reader-tool {
  min-width: 28px;
  height: 27px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 0 6px;
  border: .5px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--wxl-secondary);
  font-family: var(--wxl-mono);
  font-size: 8.5px;
  cursor: pointer;
}
.wxl-reader-tool:hover { border-color: var(--wxl-line); background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-reader-tool.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 28%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-reader-tool:disabled { opacity: .38; cursor: default; }
.wxl-reader-aa { font-family: var(--wxl-serif); font-size: 11px; }
.wxl-read-settings { position: relative; flex: none; }
.wxl-read-settings-panel {
  position: absolute;
  z-index: 35;
  top: calc(100% + 7px);
  right: 0;
  width: min(292px, calc(100vw - 24px));
  padding: 11px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 11px;
  background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-2));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 16px 44px color-mix(in srgb, var(--wxl-text) 18%, transparent);
}
.wxl-read-settings-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
.wxl-read-settings-title strong { font-size: 11.5px; }
.wxl-read-settings-title span { color: var(--wxl-muted); font-size: 8.5px; }
.wxl-read-setting-row { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; align-items: center; gap: 7px; margin-top: 8px; color: var(--wxl-secondary); font-size: 9.5px; }
.wxl-read-setting-row > select { grid-column: 2 / -1; }
.wxl-read-settings-panel .wxl-select { background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 82%, var(--wxl-panel)); color: var(--wxl-read-text, var(--wxl-text)); }
.wxl-read-setting-row > input[type="range"] { grid-column: 2 / -1; width: 100%; accent-color: var(--wxl-accent); }
.wxl-read-setting-row output { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 8.5px; }
.wxl-read-surfaces { grid-column: 2 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.wxl-read-surface {
  min-width: 0;
  height: 30px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
  border: .5px solid var(--wxl-line);
  border-radius: 7px;
  background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 82%, var(--wxl-panel));
  color: var(--wxl-secondary);
  font-size: 8.5px;
  cursor: pointer;
}
.wxl-read-surface > span { width: 12px; height: 12px; flex: none; border: .5px solid var(--wxl-line-strong); border-radius: 3px; background: var(--wxl-card); }
.wxl-read-surface.is-paper > span { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, var(--wxl-warn) 10%); }
.wxl-read-surface.is-mist > span { background: color-mix(in srgb, var(--dsw-alias-bg-base) 88%, var(--wxl-accent) 12%); }
.wxl-read-surface.is-night > span { color-scheme: dark; background: Canvas; }
.wxl-read-surface[aria-checked="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 45%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-read-settings-hint { margin: 10px 0 0; color: var(--wxl-muted); font-size: 8.5px; line-height: 1.55; }
.wxl-read-progress { height: 2px; flex: none; overflow: hidden; background: var(--wxl-line); }
.wxl-read-progress > span { display: block; height: 100%; background: var(--wxl-accent); transition: width 120ms linear; }
.wxl-font-button { min-width: 28px; height: 27px; padding: 0 7px; border: .5px solid var(--wxl-line-strong); border-radius: 7px; background: var(--dsw-alias-bg-base); color: var(--wxl-secondary); font-size: 10px; cursor: pointer; }
.wxl-font-button:hover { color: var(--wxl-text); background: var(--dsw-alias-interactive-bg-hover); }
.wxl-reader-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; }
.wxl-paper {
  width: min(calc(100% - 40px), var(--wxl-reading-width, 1180px));
  min-height: calc(100% - 34px);
  margin: 17px auto 28px;
  padding: clamp(28px, 4vw, 54px) clamp(24px, 5vw, 66px) 48px;
  border: .5px solid color-mix(in srgb, var(--wxl-line) 72%, transparent);
  border-radius: 6px;
  background: var(--wxl-paper-bg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, var(--dsw-alias-bg-base)));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 10px 36px color-mix(in srgb, var(--wxl-text) 5%, transparent);
}
.wxl-reader .wxl-paper > :not(.wxl-prose) { width: 100%; margin-right: auto; margin-left: auto; }
.wxl-paper-kicker { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--wxl-muted); font-size: 9.5px; }
.wxl-paper h1 {
  margin: 12px 0 18px;
  color: var(--wxl-text);
  font-family: var(--wxl-serif);
  font-size: clamp(25px, 3vw, 36px);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -.035em;
  text-wrap: balance;
}
.wxl-chapter-images {
  margin: -4px 0 20px;
  padding: 12px 14px 10px;
  border: 1px solid var(--wxl-line);
  border-radius: 12px;
  background: var(--wxl-panel);
}
.wxl-chapter-images[hidden] { display: none; }
.wxl-chapter-images-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
}
.wxl-chapter-images-head strong { color: var(--wxl-text); font-size: 13px; }
.wxl-chapter-images-head em { font-style: normal; color: var(--wxl-muted); }
.wxl-chapter-images .gil-strip-item { width: 132px; }
.wxl-chapter-images .gil-strip-item img { height: 92px; }
.wxl-prose {
  width: 100%;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-reading-font, var(--wxl-serif));
  font-size: var(--wxl-reader-size, 17px);
  line-height: var(--wxl-reader-leading, 1.95);
  letter-spacing: .01em;
}
.wxl-prose p { margin: 0 0 1.1em; white-space: pre-wrap; }
.wxl-prose h2, .wxl-prose h3, .wxl-prose h4 { margin: 1.7em 0 .7em; font-weight: 700; line-height: 1.4; }
.wxl-prose h2 { font-size: 1.2em; }
.wxl-prose h3 { font-size: 1.1em; }
.wxl-prose h4 { font-size: 1em; }
.wxl-prose ul, .wxl-prose ol { margin: 0 0 1.1em; padding-left: 1.7em; }
.wxl-prose strong { font-weight: 700; }
.wxl-prose > :first-child { margin-top: 0; }
.wxl-prose > :last-child { margin-bottom: 0; }
.wxl-prose > [class*="_markdown"] { color: inherit; font-family: inherit; font-size: inherit; line-height: inherit; }
.wxl-prose table {
  width: 100%;
  display: table !important;
  table-layout: auto;
  margin: 0 0 1.2em;
  border: .5px solid var(--wxl-line-strong);
  border-collapse: separate;
  border-spacing: 0;
  border-radius: 8px;
  font-family: inherit;
  font-size: .88em;
  line-height: 1.55;
  white-space: normal;
}
.wxl-document-reader .wxl-prose > div > table { width: 100% !important; display: table !important; }
.wxl-prose thead { background: color-mix(in srgb, var(--wxl-cool) 64%, var(--wxl-panel-2)); }
.wxl-prose th, .wxl-prose td { min-width: 92px; padding: 7px 9px; border-right: .5px solid var(--wxl-line); border-bottom: .5px solid var(--wxl-line); text-align: left; vertical-align: top; }
.wxl-prose th { color: var(--wxl-text); font-weight: 650; }
.wxl-prose tr:last-child td { border-bottom: 0; }
.wxl-prose th:last-child, .wxl-prose td:last-child { border-right: 0; }
.wxl-prose tbody tr:nth-child(even) { background: color-mix(in srgb, var(--wxl-accent) 2.5%, transparent); }
.wxl-prose blockquote {
  margin: 0 0 1.1em;
  padding: 8px 12px;
  border-left: 2px solid color-mix(in srgb, var(--wxl-accent) 54%, var(--wxl-line));
  border-radius: 0 7px 7px 0;
  background: var(--wxl-accent-soft);
  color: var(--wxl-secondary);
}
.wxl-prose blockquote > :last-child { margin-bottom: 0; }
.wxl-prose code {
  padding: 1px 4px;
  border: .5px solid var(--wxl-line);
  border-radius: 4px;
  background: color-mix(in srgb, var(--wxl-text) 5%, transparent);
  font-family: var(--wxl-mono);
  font-size: .88em;
}
.wxl-prose pre { margin: 0 0 1.1em; padding: 10px 12px; overflow-x: auto; border: .5px solid var(--wxl-line); border-radius: 8px; background: color-mix(in srgb, var(--wxl-text) 5%, var(--dsw-alias-bg-base)); }
.wxl-prose pre code { padding: 0; border: 0; background: transparent; font-size: .86em; }
.wxl-prose a { color: var(--wxl-accent); text-decoration: underline; text-underline-offset: 2px; }
.wxl-prose hr { margin: 1.5em 0; border: 0; border-top: .5px solid var(--wxl-line-strong); }
.wxl-reader-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 30px; padding-top: 14px; border-top: .5px solid var(--wxl-line); }
.wxl-read-nav { max-width: 48%; overflow: hidden; padding: 0; border: 0; background: transparent; color: var(--wxl-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.wxl-read-nav:last-child { text-align: right; }
.wxl-read-nav:hover { color: var(--wxl-accent); }
.wxl-read-nav:disabled { opacity: .5; cursor: default; }
.wxl-aside-body { min-height: 0; overflow-y: auto; padding: 10px; }
.wxl-aside-card { padding: 11px; border: .5px solid var(--wxl-line); border-radius: 9px; background: var(--wxl-card); }
.wxl-aside-card + .wxl-aside-card { margin-top: 8px; }
.wxl-aside-card h3 { margin: 0 0 8px; font-size: 10.5px; font-weight: 650; }
.wxl-aside-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: .5px solid var(--wxl-line); color: var(--wxl-muted); font-size: 9.5px; }
.wxl-aside-row:last-child { border-bottom: 0; }
.wxl-aside-row strong { color: var(--wxl-text); font-family: var(--wxl-mono); font-size: 10px; font-weight: 600; }
.wxl-aside-note { margin: 0; color: var(--wxl-muted); font-size: 9.5px; line-height: 1.6; }
.wxl-read-outline { display: flex; flex-direction: column; gap: 3px; }
.wxl-read-outline button {
  min-width: 0;
  overflow: hidden;
  padding: 5px 7px 5px calc(7px + var(--wxl-outline-level, 0) * 8px);
  border: .5px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--wxl-secondary);
  font-size: 9.5px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.wxl-read-outline button:hover { border-color: var(--wxl-line); background: var(--wxl-accent-soft); color: var(--wxl-text); }
.wxl-character-workspace { height: 100%; min-height: 0; display: grid; grid-template-columns: 308px minmax(0, 1fr); overflow: hidden; }
.wxl-detail-pane { position: relative; background: linear-gradient(180deg, var(--wxl-warm), var(--dsw-alias-bg-base) 230px); }
.wxl-character-detail, .wxl-document-reader { min-height: 0; overflow-y: auto; padding: 18px clamp(18px, 3vw, 38px) 32px; }
.wxl-character-hero { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 22px; align-items: start; }
.wxl-portrait-stack { width: 180px; min-width: 0; }
.wxl-portrait {
  width: 180px;
  height: 230px;
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 12px;
  background:
    radial-gradient(circle at 30% 20%, var(--wxl-accent-soft), transparent 45%),
    linear-gradient(145deg, var(--wxl-card), var(--wxl-panel));
  color: var(--wxl-accent);
  font-family: var(--wxl-serif);
  font-size: 45px;
}
.wxl-portrait img { width: 100%; height: 100%; object-fit: cover; }
.wxl-portrait.is-generating img { opacity: .42; filter: saturate(.7); }
.wxl-portrait::after {
  content: "";
  position: absolute;
  inset: 0;
  border: .5px solid color-mix(in srgb, var(--wxl-text) 7%, transparent);
  border-radius: inherit;
  pointer-events: none;
}
.wxl-portrait-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  background:
    linear-gradient(110deg, transparent 26%, color-mix(in srgb, var(--wxl-accent) 12%, transparent) 45%, transparent 64%),
    color-mix(in srgb, var(--dsw-alias-bg-base) 44%, transparent);
  background-size: 240% 100%, auto;
  color: var(--wxl-accent);
  font-family: var(--wxl-mono);
  font-size: 9px;
  animation: wxl-shimmer 1.6s ease-in-out infinite;
}
.wxl-portrait-tools { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.wxl-portrait-button {
  min-width: 0;
  height: 27px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-secondary);
  font-size: 9.5px;
  cursor: pointer;
}
.wxl-portrait-button.is-primary {
  border-color: color-mix(in srgb, var(--wxl-accent) 32%, var(--wxl-line));
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
  font-weight: 600;
}
.wxl-portrait-button:hover:not(:disabled) { border-color: color-mix(in srgb, var(--wxl-accent) 45%, var(--wxl-line)); color: var(--wxl-text); }
.wxl-portrait-button:active:not(:disabled) { transform: translateY(1px); }
.wxl-portrait-button:disabled { opacity: .52; cursor: default; }
.wxl-portrait-note, .wxl-portrait-error {
  margin-top: 5px;
  color: var(--wxl-muted);
  font-size: 8.5px;
  line-height: 1.45;
}
.wxl-portrait-error { color: var(--wxl-danger); }
.wxl-relationship-trigger {
  height: 28px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 11px;
  padding: 0 9px;
  border: .5px solid color-mix(in srgb, var(--wxl-accent) 30%, var(--wxl-line));
  border-radius: 7px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
  font-size: 9.5px;
  font-weight: 600;
  cursor: pointer;
}
.wxl-relationship-trigger:hover { border-color: color-mix(in srgb, var(--wxl-accent) 48%, var(--wxl-line)); background: color-mix(in srgb, var(--wxl-accent) 14%, var(--dsw-alias-bg-base)); }
.wxl-relationship-trigger:active { transform: translateY(1px); }
.wxl-relationship-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
  display: grid;
  place-items: center;
  padding: clamp(16px, 3vh, 34px) clamp(18px, 3vw, 42px);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, transparent);
  backdrop-filter: blur(3px);
}
.wxl-relationship-sheet {
  width: min(980px, 100%);
  height: min(680px, calc(100dvh - 36px));
  min-height: 360px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 13px;
  background: var(--dsw-alias-bg-base);
  box-shadow: 0 22px 70px color-mix(in srgb, var(--wxl-text) 18%, transparent);
}
.wxl-relationship-head {
  min-height: 48px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 12px;
  border-bottom: .5px solid var(--wxl-line);
  background:
    radial-gradient(circle at 10% -70%, color-mix(in srgb, var(--wxl-accent) 16%, transparent), transparent 42%),
    color-mix(in srgb, var(--wxl-cool) 58%, var(--wxl-panel));
}
.wxl-relationship-head-copy { min-width: 0; flex: 1 1 auto; }
.wxl-relationship-head-copy strong { display: block; font-size: 12px; }
.wxl-relationship-head-copy span { display: block; margin-top: 2px; color: var(--wxl-muted); font-size: 9px; }
.wxl-relationship-close {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-secondary);
  cursor: pointer;
}
.wxl-relationship-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-relationship-body { min-height: 0; flex: 1 1 auto; display: grid; grid-template-columns: minmax(0, 1fr) 262px; }
.wxl-relationship-canvas {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--wxl-accent) 7%, transparent), transparent 44%),
    radial-gradient(circle, color-mix(in srgb, var(--wxl-text) 8%, transparent) .7px, transparent .8px);
  background-size: auto, 17px 17px;
}
.wxl-relationship-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.wxl-relationship-edge { stroke: color-mix(in srgb, var(--wxl-accent) 46%, var(--wxl-line)); stroke-width: 1.25; vector-effect: non-scaling-stroke; }
.wxl-relationship-edge.is-secondary { stroke: color-mix(in srgb, var(--wxl-text) 20%, transparent); stroke-dasharray: 4 5; stroke-width: 1; }
.wxl-relationship-node {
  position: absolute;
  width: 124px;
  min-height: 45px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 7px 8px;
  transform: translate(-50%, -50%);
  border: .5px solid var(--wxl-line-strong);
  border-radius: 10px;
  background: color-mix(in srgb, var(--wxl-card) 92%, var(--dsw-alias-bg-base));
  color: var(--wxl-text);
  text-align: center;
  cursor: pointer;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--wxl-text) 7%, transparent);
}
.wxl-relationship-node:hover { border-color: color-mix(in srgb, var(--wxl-accent) 52%, var(--wxl-line)); transform: translate(-50%, calc(-50% - 1px)); }
.wxl-relationship-node.is-center {
  width: 148px;
  min-height: 58px;
  border-color: color-mix(in srgb, var(--wxl-accent) 48%, var(--wxl-line));
  background: linear-gradient(145deg, var(--wxl-accent-soft), color-mix(in srgb, var(--wxl-accent) 4%, var(--dsw-alias-bg-base)));
  box-shadow: 0 9px 26px color-mix(in srgb, var(--wxl-accent) 14%, transparent);
}
.wxl-relationship-node.is-dense { width: 96px; min-height: 40px; padding: 5px 6px; }
.wxl-relationship-node-name { max-width: 100%; overflow: hidden; font-size: 10.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-node.is-dense .wxl-relationship-node-name { font-size: 9px; }
.wxl-relationship-node.is-center .wxl-relationship-node-name { font-family: var(--wxl-serif); font-size: 15px; }
.wxl-relationship-node-meta { max-width: 100%; overflow: hidden; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-node.is-dense .wxl-relationship-node-meta { font-size: 7.5px; }
.wxl-relationship-inspector { min-width: 0; min-height: 0; overflow-y: auto; padding: 10px; border-left: .5px solid var(--wxl-line); background: color-mix(in srgb, var(--wxl-panel) 72%, var(--dsw-alias-bg-base)); }
.wxl-relationship-inspector h3 { margin: 0 0 7px; color: var(--wxl-muted); font-size: 9px; font-weight: 600; letter-spacing: .05em; }
.wxl-relationship-inspector h3:not(:first-child) { margin-top: 13px; }
.wxl-relationship-list { display: flex; flex-direction: column; gap: 5px; }
.wxl-relationship-item {
  width: 100%;
  min-width: 0;
  padding: 8px;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--wxl-card);
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.wxl-relationship-item:hover { border-color: color-mix(in srgb, var(--wxl-accent) 34%, var(--wxl-line)); background: var(--wxl-accent-soft); }
.wxl-relationship-item strong { display: block; overflow: hidden; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-item span { display: -webkit-box; margin-top: 4px; overflow: hidden; color: var(--wxl-muted); font-size: 8.5px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.wxl-relationship-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 24px;
  color: var(--wxl-secondary);
  text-align: center;
}
.wxl-relationship-empty strong { color: var(--wxl-text); font-size: 12px; }
.wxl-relationship-empty p { max-width: 330px; margin: 0; font-size: 10px; line-height: 1.6; }
.wxl-relationship-caption {
  position: absolute;
  top: 9px;
  left: 10px;
  padding: 4px 6px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent);
  color: var(--wxl-muted);
  font-family: var(--wxl-mono);
  font-size: 8px;
}
.wxl-character-main h1 { margin: 3px 0 8px; font-family: var(--wxl-serif); font-size: clamp(25px, 3vw, 38px); line-height: 1.2; letter-spacing: -.035em; }
.wxl-tag-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.wxl-tag { display: inline-flex; min-height: 19px; align-items: center; padding: 0 6px; border-radius: 5px; background: var(--wxl-accent-soft); color: var(--wxl-accent); font-size: 9px; }
.wxl-tag.neutral { background: color-mix(in srgb, var(--wxl-text) 6%, transparent); color: var(--wxl-secondary); }
.wxl-summary { margin: 14px 0 0; color: var(--wxl-secondary); font-size: 11px; line-height: 1.7; }
.wxl-character-sections { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 18px; }
.wxl-character-section { min-width: 0; padding: 12px; border: .5px solid var(--wxl-line); border-radius: 9px; background: var(--wxl-card); }
.wxl-character-section:nth-child(3n+1) { background: color-mix(in srgb, var(--wxl-cool) 52%, var(--wxl-card)); }
.wxl-character-section:nth-child(3n+2) { background: color-mix(in srgb, var(--wxl-mint) 48%, var(--wxl-card)); }
.wxl-character-section:nth-child(3n+3) { background: color-mix(in srgb, var(--wxl-warm) 46%, var(--wxl-card)); }
.wxl-character-section h2 { margin: 0 0 7px; font-size: 10.5px; font-weight: 650; }
.wxl-character-section p { margin: 0; color: var(--wxl-secondary); font-size: 10px; line-height: 1.65; white-space: pre-wrap; }
.wxl-character-section-copy { position: relative; max-height: 8.4em; overflow: hidden; }
.wxl-character-section-copy.is-expanded { max-height: none; }
.wxl-character-section-copy p + p { margin-top: 4px; }
.wxl-character-section-toggle { margin-top: 7px; padding: 0; border: 0; background: transparent; color: var(--wxl-accent); font-size: 9.5px; cursor: pointer; }
.wxl-character-section-toggle:hover { text-decoration: underline; text-underline-offset: 2px; }
.wxl-readonly {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 15px;
  padding: 9px 10px;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-secondary);
  font-size: 9.5px;
  line-height: 1.55;
}
.wxl-mode-tabs { display: flex; gap: 3px; padding: 7px 8px; border-bottom: .5px solid var(--wxl-line); }
.wxl-mode-tab { height: 28px; padding: 0 9px; border: .5px solid transparent; border-radius: 7px; background: transparent; color: var(--wxl-muted); font-size: 10px; cursor: pointer; }
.wxl-mode-tab[aria-selected="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 30%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); font-weight: 600; }
.wxl-settings-workspace, .wxl-bookchar-workspace { height: 100%; min-height: 0; display: grid; grid-template-columns: 286px minmax(0, 1fr); overflow: hidden; }
.wxl-document-reader .wxl-paper { width: 100%; min-height: 0; margin: 0; padding: 4px 0 24px; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.wxl-document-reader .wxl-paper h1 { font-size: clamp(24px, 3vw, 34px); }
.wxl-document-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--wxl-muted); font-size: 9.5px; }
.wxl-logs-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.wxl-log-metric { padding: 12px; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-card); }
.wxl-log-metric:nth-child(2) { background: color-mix(in srgb, var(--wxl-mint) 52%, var(--wxl-card)); }
.wxl-log-metric:nth-child(3) { background: color-mix(in srgb, var(--wxl-warm) 48%, var(--wxl-card)); }
.wxl-log-metric span { color: var(--wxl-muted); font-size: 9px; }
.wxl-log-metric strong { display: block; margin-top: 6px; font-family: var(--wxl-mono); font-size: 22px; font-weight: 620; letter-spacing: -.04em; }
.wxl-log-panel { margin-top: 10px; padding: 12px; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-card); }
.wxl-log-tools { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 9px; }
.wxl-log-table-wrap { overflow-x: auto; border: .5px solid var(--wxl-line); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.wxl-log-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 10px; }
.wxl-log-table th { height: 31px; padding: 5px 8px; border-bottom: .5px solid var(--wxl-line-strong); background: color-mix(in srgb, var(--wxl-cool) 66%, var(--wxl-panel-2)); color: var(--wxl-muted); font-size: 9px; font-weight: 550; text-align: left; white-space: nowrap; }
.wxl-log-table td { height: 34px; padding: 6px 8px; border-bottom: .5px solid var(--wxl-line); color: var(--wxl-secondary); }
.wxl-log-table tr:nth-child(odd) { background: color-mix(in srgb, var(--wxl-accent) 2.2%, transparent); }
.wxl-log-table tr:nth-child(even) { background: color-mix(in srgb, var(--wxl-ok) 2.2%, transparent); }
.wxl-log-table tr:hover { background: var(--wxl-accent-soft); }
.wxl-code { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-error { margin-top: 10px; color: var(--wxl-danger); font-size: 10.5px; line-height: 1.55; }
.wxl-notice { position: absolute; z-index: 30; right: 16px; bottom: 16px; max-width: 360px; padding: 8px 11px; border: .5px solid var(--wxl-line-strong); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-panel); color: var(--wxl-text); font-size: 11px; }
.wxl-root :is(.wxl-book-card, .wxl-list-button, .wxl-tab, .wxl-mode-tab, .wxl-read-nav):active { transform: translateY(1px); }
@container gaea-wenxue-library (max-width: 1080px) {
  .wxl-live { display: none; }
  .wxl-feature { grid-template-columns: 132px minmax(0, 1fr) 230px; gap: 18px; }
  .wxl-feature .wxl-cover { width: 122px; height: 174px; }
  .wxl-read-workspace { grid-template-columns: 250px minmax(0, 1fr); grid-template-areas: "toc reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr); }
  .wxl-read-aside { display: none; }
}
@container gaea-wenxue-library (max-width: 860px) {
  .wxl-header { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "brand actions" "tabs tabs"; gap: 7px 10px; padding: 7px 10px; }
  .wxl-brand { grid-area: brand; }
  .wxl-tabs { grid-area: tabs; width: 100%; }
  .wxl-header-actions { grid-area: actions; }
  .wxl-feature { grid-template-columns: 112px minmax(0, 1fr); align-items: start; }
  .wxl-feature .wxl-cover { width: 104px; height: 150px; }
  .wxl-feature-stats { grid-column: 1 / -1; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .wxl-book-select { max-width: 130px; }
  .wxl-read-workspace { grid-template-columns: 220px minmax(0, 1fr); grid-template-areas: "toc reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr); }
  .wxl-character-workspace, .wxl-settings-workspace, .wxl-bookchar-workspace { grid-template-columns: 250px minmax(0, 1fr); }
  .wxl-character-hero { grid-template-columns: 140px minmax(0, 1fr); }
  .wxl-portrait-stack { width: 140px; }
  .wxl-portrait { width: 140px; height: 190px; font-size: 36px; }
  .wxl-relationship-body { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) 176px; }
  .wxl-relationship-inspector { border-top: .5px solid var(--wxl-line); border-left: 0; }
}
@container gaea-wenxue-library (max-width: 650px) {
  .wxl-title { font-size: 14px; }
  .wxl-tab { padding: 0 8px; font-size: 10.5px; }
  .wxl-tab svg { display: none; }
  .wxl-book-select { max-width: 108px; }
  .wxl-shelf-page, .wxl-logs-page { padding: 10px; }
  .wxl-feature { grid-template-columns: 92px minmax(0, 1fr); padding: 16px; }
  .wxl-feature .wxl-cover { width: 86px; height: 124px; }
  .wxl-feature-stats { grid-template-columns: 1fr 1fr; }
  .wxl-shelf-tools { width: 100%; margin-left: 0; }
  .wxl-search { width: 100%; flex: 1 1 100%; }
  .wxl-book-grid { grid-template-columns: 1fr; }
  .wxl-read-workspace, .wxl-character-workspace, .wxl-settings-workspace, .wxl-bookchar-workspace { grid-template-columns: 1fr; grid-template-rows: minmax(160px, 32%) minmax(0, 1fr); }
  .wxl-read-workspace { grid-template-areas: "toc" "reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr); grid-template-areas: "reader"; }
  .wxl-chapter-rail, .wxl-list-pane { border-right: 0; border-bottom: .5px solid var(--wxl-line); }
  .wxl-paper { width: calc(100% - 20px); padding: 28px 20px 36px; }
  .wxl-character-hero { grid-template-columns: 1fr; }
  .wxl-character-sections { grid-template-columns: 1fr; }
  .wxl-relationship-overlay { padding: 6px; }
  .wxl-relationship-sheet { height: calc(100% - 2px); min-height: 320px; }
  .wxl-relationship-node { width: 100px; font-size: 9px; }
  .wxl-relationship-node.is-center { width: 124px; }
  .wxl-logs-summary { grid-template-columns: 1fr; }
}
/* 手机档（容器 ≤700px，2026-12-19 真机）：头部改三行网格——brand/tabs/actions 各占一行。
   860 档的两行网格在 ~390px 下 actions（约 360px）把 brand 列压成 0 宽，标题
   white-space:nowrap 溢出零宽格直接画到动作钮上（真机截图的叠字根因）。 */
@container gaea-wenxue-library (max-width: 700px) {
  /* 头部两行：brand 与页签同行（页签容器可横滑、不会把 brand 压成 0 宽），动作钮一行；
     页签与动作钮加高到 40px（手机档触控，2026-12-19 手机模式） */
  .wxl-header { grid-template-columns: auto minmax(0, 1fr); grid-template-areas: "brand tabs" "actions actions"; gap: 6px 10px; padding: 6px 10px 8px; align-items: center; }
  .wxl-tabs { overflow-x: auto; scrollbar-width: none; }
  .wxl-tab { min-height: 40px; }
  .wxl-title { overflow: hidden; text-overflow: ellipsis; }
  .wxl-header-actions { flex-wrap: wrap; gap: 6px 7px; }
  .wxl-header-actions > * { flex: none; }
  .wxl-header-actions button, .wxl-header-actions select { min-height: 40px; }
  /* 动作行放得下四个控件：刷新钮只留图标，当前作品下拉占剩余宽度 */
  .wxl-header-actions > button { width: 40px; padding: 0; font-size: 0; justify-content: center; }
  .wxl-header-actions select { flex: 1 1 110px; min-width: 110px; }
  .wxl-book-select { flex: 1 1 150px; max-width: none; min-width: 140px; }
  .wxl-shelf-tools > * { flex: none; }
  .wxl-search { flex: 1 1 150px; min-width: 0; }
  /* 私密保护弹窗：锚定按钮 right:0 往左伸 300px，~390px 屏左半出界——窄屏改贴边横幅。
     .wxl-root 前缀提特异性：本档源序在基础规则之前，同特异性会被 absolute 覆盖 */
  .wxl-root .wxl-privacy-pop { position: fixed; top: 132px; right: 10px; left: 10px; width: auto; }
  /* 阅读工作区：is-info-collapsed（0,2,0）压过 650 档单列改排（0,1,0），276px 信息列
     在窄屏把纸面挤到 251px——这里用同级特异性+靠后源序覆盖回单列（本档在 is-* 规则后） */
  .wxl-read-workspace,
  .wxl-read-workspace.is-info-collapsed,
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(160px, 32%) minmax(0, 1fr);
    grid-template-areas: "toc" "reader";
  }
}
/* ── 手机阅读室（视口 <768px，2026-12-20）────────────────────────────────────────
   阅读页签下整块交给阅读器：文学头部不显示；目录 / 阅读设置 / 本章小节是底部浮层；
   工具条（顶栏 + 底部操作条）浮在正文上，点正中呼出、点左右各 30% 翻屏，一阵没碰自己
   收起。「专注阅读」经 gaea-immerse 让手机层收掉壳的顶栏让位区（top）与底部板块栏
   （all）= 真全屏。正文铺满不留卡片边，两端对齐。 */
@media (max-width: 767px) {
  .wxl-root[data-wxl-tab="read"] .wxl-header { display: none; }
  .wxl-root .wxl-read-workspace.is-phone {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "reader";
  }
  .wxl-root .is-phone .wxl-reader { position: relative; background: var(--wxl-paper-bg, var(--dsw-alias-bg-base)); }
  .wxl-root .is-phone .wxl-reader-head {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 24;
    height: 44px;
    min-height: 44px;
    box-sizing: border-box;
    gap: 2px;
    padding: 0 6px;
    border-bottom: .5px solid color-mix(in srgb, var(--wxl-line) 70%, transparent);
    background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 86%, transparent);
    backdrop-filter: blur(16px) saturate(120%);
    -webkit-backdrop-filter: blur(16px) saturate(120%);
    transition: transform 220ms cubic-bezier(.22, 1, .36, 1), opacity 180ms ease;
  }
  .wxl-root .is-phone .wxl-reader-head.is-hidden { transform: translateY(-100%); opacity: 0; pointer-events: none; }
  .wxl-root .is-phone .wxl-reader-head-copy { text-align: center; }
  .wxl-root .is-phone .wxl-reader-head-copy strong { font-size: 13.5px; line-height: 1.3; }
  .wxl-root .is-phone .wxl-reader-head-copy span { margin-top: 0; font-size: 10px; line-height: 1.3; }
  .wxl-root .is-phone .wxl-reader-tool {
    min-width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 10px;
    color: var(--wxl-read-text, var(--wxl-text));
  }
  .wxl-root .is-phone .wxl-reader-aa { font-size: 14px; }
  /* 进度线贴在阅读器顶缘：工具条收起后也留一线方位 */
  .wxl-root .is-phone .wxl-read-progress { position: absolute; top: 0; right: 0; left: 0; z-index: 25; }
  .wxl-root .is-phone .wxl-read-progress > span { background: color-mix(in srgb, var(--wxl-accent) 72%, var(--wxl-read-text, var(--wxl-text))); }
  .wxl-root .is-phone .wxl-reader-scroll { overscroll-behavior-y: contain; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
  .wxl-root .is-phone .wxl-reader-scroll::-webkit-scrollbar { display: none; }
  .wxl-root .is-phone .wxl-paper {
    width: 100%;
    min-height: 100%;
    margin: 0;
    padding: 58px 18px 96px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  .wxl-root .is-phone .wxl-paper-kicker { gap: 4px 10px; font-size: 11px; }
  .wxl-root .is-phone .wxl-paper h1 { margin: 10px 0 16px; font-size: 24px; }
  .wxl-root .is-phone .wxl-prose { letter-spacing: .012em; text-align: justify; }
  .wxl-root .is-phone .wxl-prose :is(h2, h3, h4) { scroll-margin-top: 58px; }
  .wxl-root .is-phone .wxl-reader-foot { flex-direction: column; gap: 8px; margin-top: 36px; padding-top: 18px; }
  .wxl-root .is-phone .wxl-read-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    max-width: none;
    min-height: 46px;
    padding: 0 14px;
    border: .5px solid var(--wxl-line-strong);
    border-radius: 12px;
    background: color-mix(in srgb, var(--wxl-panel) 72%, transparent);
    color: var(--wxl-read-text, var(--wxl-text));
    font-size: 12.5px;
    text-align: left;
  }
  /* 底部操作条：上一章 / 字号 / 下一章 */
  .wxl-root .is-phone .wxl-read-dock {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 24;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    height: 52px;
    box-sizing: border-box;
    padding: 0 8px;
    border-top: .5px solid color-mix(in srgb, var(--wxl-line) 70%, transparent);
    background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 86%, transparent);
    backdrop-filter: blur(16px) saturate(120%);
    -webkit-backdrop-filter: blur(16px) saturate(120%);
    transition: transform 220ms cubic-bezier(.22, 1, .36, 1), opacity 180ms ease;
  }
  .wxl-root .is-phone .wxl-read-dock.is-hidden { transform: translateY(100%); opacity: 0; pointer-events: none; }
}
.wxl-dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.wxl-dock-size { display: inline-flex; align-items: center; gap: 2px; }
.wxl-dock-step {
  min-width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-serif);
  font-size: 15px;
  cursor: pointer;
}
.wxl-dock-size > span { min-width: 22px; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 10px; font-variant-numeric: tabular-nums; text-align: center; }
.wxl-root :is(.wxl-dock-btn, .wxl-dock-step):disabled { opacity: .35; cursor: default; }
.wxl-root :is(.wxl-dock-btn, .wxl-dock-step):not(:disabled):active { background: var(--dsw-alias-interactive-bg-hover); }
/* 浮层：默认停在底部板块栏之上；全屏（手机层 html[data-gaea-immersive="all"]）时贴底 */
.wxl-sheet-layer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: var(--wxl-sheet-bottom, 56px);
  left: 0;
  z-index: 150;
  display: flex;
  align-items: flex-end;
}
html[data-gaea-immersive="all"] .wxl-sheet-layer { bottom: 0; }
.wxl-sheet-scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 50%, transparent);
  animation: wxl-sheet-fade 180ms ease;
}
.wxl-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 84%;
  border: .5px solid var(--wxl-line-strong);
  border-bottom: 0;
  border-radius: 18px 18px 0 0;
  background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-1));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 -12px 40px color-mix(in srgb, var(--wxl-text) 14%, transparent);
  animation: wxl-sheet-rise 260ms cubic-bezier(.22, 1, .36, 1);
}
@keyframes wxl-sheet-fade { from { opacity: 0; } }
@keyframes wxl-sheet-rise { from { transform: translateY(100%); } }
.wxl-sheet-grab { width: 36px; height: 4px; flex: none; margin: 8px auto 2px; border-radius: 2px; background: var(--wxl-line-strong); }
.wxl-sheet-head { display: flex; flex: none; align-items: center; gap: 4px; padding: 2px 6px 4px 16px; }
.wxl-sheet-head > div { min-width: 0; flex: 1 1 auto; }
.wxl-sheet-head strong { display: block; overflow: hidden; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-sheet-head span { display: block; margin-top: 1px; color: var(--wxl-muted); font-size: 10.5px; }
.wxl-sheet-tool {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  min-width: 40px;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.wxl-sheet-tool:active { background: var(--dsw-alias-interactive-bg-hover); }
.wxl-sheet-tools { flex: none; padding: 0 10px 6px; }
.wxl-sheet-seg {
  display: grid;
  flex: none;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin: 0 6px 6px;
  padding: 3px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--wxl-text) 7%, transparent);
}
.wxl-sheet-seg button {
  min-height: 38px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--wxl-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.wxl-sheet-seg button[aria-selected="true"] { background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-1)); color: var(--wxl-text); font-weight: 600; }
.wxl-sheet-body { min-height: 0; flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 0 10px 16px; }
.wxl-sheet .wxl-list-button { min-height: 52px; padding: 10px 12px; }
.wxl-sheet .wxl-list-title { font-size: 13.5px; }
.wxl-sheet .wxl-list-meta { font-size: 10.5px; }
.wxl-sheet .wxl-read-outline button { min-height: 40px; padding: 10px 12px 10px calc(12px + var(--wxl-outline-level, 0) * 10px); font-size: 13px; }
.wxl-sheet-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 12px; }
.wxl-sheet-label { min-width: 38px; color: var(--wxl-secondary); font-size: 12px; }
.wxl-chips { display: flex; flex: 1 1 100%; flex-wrap: wrap; gap: 8px 6px; }
.wxl-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 14px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--wxl-secondary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.wxl-chip[aria-checked="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 55%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-chip-swatch { width: 14px; height: 14px; border: .5px solid var(--wxl-line-strong); border-radius: 4px; background: var(--dsw-alias-bg-base); }
.wxl-chip.is-surface-paper .wxl-chip-swatch { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--wxl-warn) 8%); }
.wxl-chip.is-surface-mist .wxl-chip-swatch { background: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, var(--wxl-accent) 10%); }
.wxl-chip.is-surface-night { color-scheme: dark; }
.wxl-chip.is-surface-night .wxl-chip-swatch { background: Canvas; }
.wxl-step {
  min-width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-serif);
  font-size: 15px;
  cursor: pointer;
}
.wxl-sheet-row > input[type="range"] { flex: 1 1 120px; min-width: 0; height: 40px; margin: 0; accent-color: var(--wxl-accent); }
.wxl-sheet-row > output { min-width: 38px; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 10.5px; font-variant-numeric: tabular-nums; text-align: right; }
.wxl-sheet-note { color: var(--wxl-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
/* 私密保护（V4 wenxue-ui.css 形态：失焦遮罩=板块内毛玻璃，不遮壳层；z-index 取壳层浮面之下） */
.wxl-privacy-mask {
  position: absolute;
  inset: 0;
  z-index: 8060;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent);
  backdrop-filter: blur(28px) saturate(0.9);
  -webkit-backdrop-filter: blur(28px) saturate(0.9);
}
.wxl-privacy-anchor { position: relative; display: flex; align-items: center; }
.wxl-privacy-backdrop { position: fixed; inset: 0; z-index: 8040; }
.wxl-privacy-pop {
  position: absolute;
  top: 36px;
  right: 0;
  z-index: 8050;
  width: 300px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 12px;
  background: var(--wxl-card);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
.wxl-privacy-pop-title { font-size: 12px; font-weight: 600; }
.wxl-privacy-toggle { display: flex; align-items: flex-start; gap: 8px; font-size: 11.5px; cursor: pointer; }
.wxl-privacy-toggle input { margin-top: 2px; accent-color: var(--wxl-accent); }
.wxl-privacy-toggle small { display: block; margin-top: 2px; font-size: 10.5px; color: var(--wxl-muted); }
.wxl-privacy-books { display: flex; flex-direction: column; max-height: 220px; overflow: auto; border-top: .5px solid var(--wxl-line); }
.wxl-privacy-book {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 6px 4px;
  border: 0;
  border-bottom: .5px solid var(--wxl-line);
  background: transparent;
  color: var(--wxl-text);
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
}
.wxl-privacy-book:hover { background: var(--wxl-accent-soft); }
.wxl-privacy-book.is-hidden { color: var(--wxl-muted); }
.wxl-privacy-book.is-hidden .wxl-privacy-book-name { text-decoration: line-through; }
.wxl-privacy-book-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wxl-privacy-book-level { flex-shrink: 0; font-size: 10px; color: var(--wxl-muted); }
.wxl-privacy-note { font-size: 10px; line-height: 1.5; color: var(--wxl-muted); }
@media (prefers-reduced-motion: reduce) {
  .wxl-root *, .wxl-root *::before, .wxl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`

async function api<T = any>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(API + path, options)
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload as T
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function finite(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function formatNumber(value: unknown): string {
  return finite(value).toLocaleString('zh-CN')
}

function formatWords(value: unknown): string {
  const n = finite(value)
  if (n < 10000) return `${formatNumber(n)} 字`
  return `${(n / 10000).toFixed(1)} 万字`
}

function readingMinutes(words: unknown): number {
  return Math.max(1, Math.round(finite(words) / 420))
}

function formatDate(value?: number): string {
  if (!value) return '未记录'
  const millis = value > 10_000_000_000 ? value : value * 1000
  const date = new Date(millis)
  if (Number.isNaN(date.getTime())) return '未记录'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function kindLabel(kind?: string): string {
  if (kind === 'builtin') return '内置'
  if (kind === 'assistant') return '助手'
  return '自建'
}

function roleLabel(value?: string): string {
  if (value === 'protagonist') return '主角'
  if (value === 'antagonist') return '反派'
  if (value === 'supporting') return '配角'
  if (value === 'minor') return '龙套'
  return value || '角色'
}

function statusLabel(value?: string): string {
  if (value === 'Alive') return '存活'
  if (value === 'Dead') return '死亡'
  if (value === 'Missing') return '失踪'
  if (value === 'Transformed') return '转变'
  return value || '状态未记'
}

function initials(name: string): string {
  const chars = Array.from(name.trim())
  return chars.slice(0, 2).join('') || '书'
}

function cleanExcerpt(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// ── 壳随包中文字体 ─────────────────────────────────────────────────────────────
// 鸿蒙只有一种中文字体（HarmonyOS Sans），宋 / 楷在手机上全回落成它。手机壳随包带两款
// 开源字体：页面请求 ${origin}/__gaea_fonts/<key>.woff2，壳拦截后从 rawfile 供给（零网络）。
// 只在壳里（UA 带 GaeaShell）才请求；不在壳里时这些族名不存在，照旧落到后面的系统字体。
const SHELL_UA_MARK = 'GaeaShell'
const SHELL_FONT_FAMILIES: Record<string, string> = { song: 'Gaea Song', kai: 'Gaea Kai' }
// 「书宋」在壳里的取值：随包宋体排在最前
const SHELL_SERIF_STACK = '"Gaea Song", "Iowan Old Style", "Songti SC", "STSong", "Noto Serif CJK SC", serif'
const SONG_STACK = '"Gaea Song", "SimSun", "Songti SC", "Noto Serif CJK SC", serif'
const KAI_STACK = '"Gaea Kai", "KaiTi", "Kaiti SC", "STKaiti", serif'
type ShellFontPhase = 'loading' | 'ready' | 'failed'
const shellFontPhase = new Map<string, ShellFontPhase>()
const shellFontPending = new Map<string, Promise<boolean>>()
// 每有一款随包字体就绪加一：字体分组（像素比对）要重算
let shellFontGeneration = 0

function shellFontsUsable(): boolean {
  try {
    return navigator.userAgent.indexOf(SHELL_UA_MARK) >= 0 && typeof FontFace !== 'undefined' && !!document.fonts
  } catch {
    return false
  }
}

function shellFontsReady(): Set<string> {
  const ready = new Set<string>()
  for (const key of Object.keys(SHELL_FONT_FAMILIES)) {
    if (shellFontPhase.get(key) === 'ready') ready.add(key)
  }
  return ready
}

// 加载一款随包字体（同一款只加载一次）； resolves = 这款能不能用
function ensureShellFont(key: string): Promise<boolean> {
  const phase = shellFontPhase.get(key)
  if (phase === 'ready') return Promise.resolve(true)
  if (phase === 'failed') return Promise.resolve(false)
  const waiting = shellFontPending.get(key)
  if (waiting) return waiting
  const family = SHELL_FONT_FAMILIES[key]
  if (!family) return Promise.resolve(false)
  shellFontPhase.set(key, 'loading')
  const pending = new FontFace(family, `url("${location.origin}/__gaea_fonts/${key}.woff2")`, { display: 'swap' })
    .load()
    .then((face) => {
      document.fonts.add(face)
      shellFontPhase.set(key, 'ready')
      shellFontGeneration += 1
      return true
    })
    .catch(() => {
      // 壳里没带这一款（或读坏了）：下次进阅读不再重试，正文落到后面的系统字体
      shellFontPhase.set(key, 'failed')
      return false
    })
  shellFontPending.set(key, pending)
  return pending
}

function coverStyle(name: string): CSSProperties {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  const tones = [
    'var(--dsw-alias-state-business-primary)',
    'color-mix(in srgb, var(--dsw-alias-state-success-primary) 68%, var(--dsw-alias-state-business-primary))',
    'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 70%, var(--dsw-alias-label-primary))',
    'color-mix(in srgb, var(--dsw-alias-state-error-primary) 56%, var(--dsw-alias-label-primary))',
  ]
  return { '--wxl-cover-tone': tones[hash % tones.length] } as CSSProperties
}

function BookCover({ book, small = false, label }: { book: Book; small?: boolean; label?: string }) {
  return (
    <span className={`wxl-cover${small ? ' is-small' : ''}`} style={coverStyle(book.name)} aria-hidden="true">
      <span className="wxl-cover-index">GAEA · BOOK</span>
      <span className="wxl-cover-title">{label ?? book.name}</span>
      <span className="wxl-cover-foot">{formatWords(book.words)}</span>
    </span>
  )
}

function Skeleton({ rows = 8 }: { rows?: number }) {
    return (
      <div className="wxl-skeleton" role="status" aria-label="正在读取文学库">
        {Array.from({ length: rows }, (_, index) => <div className="wxl-skeleton-row" key={index} />)}
      </div>
    )
  }

  function EmptyState({ title, copy, action }: { title: string; copy: string; action?: ReactNode }) {
    return (
      <div className="wxl-empty" role="status">
        <span className="wxl-empty-icon"><IconFolderOpenOutlineRegular size={18} /></span>
        <strong>{title}</strong>
        <p>{copy}</p>
        {action}
      </div>
    )
  }

  function ErrorState({ title, copy, onRetry }: { title: string; copy: string; onRetry: () => void }) {
    return (
      <div className="wxl-empty" role="alert">
        <span className="wxl-empty-icon"><IconWarningTriangleOutlineRegular size={18} /></span>
        <strong>{title}</strong>
        <p>{copy}</p>
        <Button size="sm" variant="outline" onClick={onRetry}>重试</Button>
      </div>
    )
  }

  function useCurrentBook(sessionId?: string, useSessions?: (selector: (state: any) => any) => any): string {
    const [book, setBook] = useState(() => (typeof window !== 'undefined' && window.__GAEA_BOARD_WS_NAME__) || '')
    const cwd = typeof useSessions === 'function'
      ? useSessions((state: any) => {
          let row
          if (sessionId !== undefined && state.byId && state.byId[sessionId]) row = state.byId[sessionId]
          if (!row && state.ids) {
            for (const id of state.ids) {
              const candidate = state.byId[id]
              if (candidate && candidate.retainedBy && candidate.retainedBy.mainView) {
                row = candidate
                break
              }
            }
          }
          return row ? String(row.cwd || '') : ''
        })
      : ''
    useEffect(() => {
      let name = ''
      if (cwd) {
        const segments = cwd.replace(/[\\/]+$/, '').split(/[\\/]/)
        name = segments[segments.length - 1] || ''
      } else if (typeof window !== 'undefined' && window.__GAEA_BOARD_WS_NAME__) {
        name = window.__GAEA_BOARD_WS_NAME__
      }
      setBook(name)
    }, [cwd])
    return book
  }

  function NarrativeInline({ text }: { text: string }) {
    return (
      <>
        {text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (
          part.startsWith('**') && part.endsWith('**')
            ? <strong key={index}>{part.slice(2, -2)}</strong>
            : <span key={index}>{part}</span>
        ))}
      </>
    )
  }

  // stripFrontMatter 剥掉文件头的 front-matter 块（章节的「插图:」等元信息声明）：
  // 阅读页只排正文，声明块交给「本章插图」条去用。没有闭界就原样回（那只是一条线）。
  function stripFrontMatter(content: string): string {
    const lines = content.replace(/\r/g, '').split('\n')
    let index = 0
    while (index < lines.length && !lines[index].trim()) index += 1
    if (index >= lines.length || lines[index].trim() !== '---') return content
    for (let i = index + 1; i < lines.length; i++) {
      const t = lines[i].trim()
      if (t === '---' || t === '...') return lines.slice(i + 1).join('\n').replace(/^\s+/, '')
    }
    return content
  }

  function stripLeadingMarkdownTitle(content: string): string {
    const lines = stripFrontMatter(content).replace(/\r/g, '').split('\n')
    let index = 0
    while (index < lines.length && !lines[index].trim()) index += 1
    if (index < lines.length && /^#\s+/.test(lines[index].trim())) index += 1
    return lines.slice(index).join('\n').replace(/^\s+/, '')
  }

  interface ParsedBookCharacter {
    name: string
    intro: string
    sections: Array<{ title: string; lines: string[] }>
  }

  function parseBookCharacter(text: string, fallbackName: string): ParsedBookCharacter {
    let name = fallbackName
    let intro = ''
    const sections: Array<{ title: string; lines: string[] }> = []
    let current: { title: string; lines: string[] } | null = null
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trim()
      if (!line) continue
      const h1 = line.match(/^#\s+(.+)$/)
      if (h1) {
        if (!intro && !sections.length) name = h1[1].trim() || fallbackName
        continue
      }
      const h2 = line.match(/^##\s+(.+)$/)
      if (h2) {
        current = { title: h2[1].trim(), lines: [] }
        sections.push(current)
        continue
      }
      const clean = line.replace(/^[-*+]\s+/, '').replace(/^\d+[.)]\s+/, '')
      if (current) current.lines.push(clean)
      else intro += `${intro ? '\n' : ''}${clean}`
    }
    return { name, intro: intro.trim(), sections }
  }

  function bookCharacterPortraitProfile(parsed: ParsedBookCharacter): PortraitProfile {
    const find = (...names: string[]) => {
      const section = parsed.sections.find((row) => names.some((name) => row.title.includes(name)))
      return section?.lines.join('；') || ''
    }
    const findLine = (...names: string[]) => {
      const pattern = new RegExp(`^(?:${names.join('|')})\\s*[：:]\\s*(.+)$`)
      for (const section of parsed.sections) {
        for (const line of section.lines) {
          const match = line.trim().match(pattern)
          if (match?.[1]) return match[1].trim()
        }
      }
      return ''
    }
    const tagText = find('标签', '特征')
    const tags = tagText
      ? tagText.split(/[,，、;；\n]+/).map((tag) => tag.trim()).filter(Boolean)
      : []
    return {
      name: parsed.name,
      gender: findLine('性别') || find('性别'),
      age: findLine('年龄') || find('年龄'),
      appearance: find('外貌', '外形', '长相', '容貌'),
      figure: findLine('身材', '体型') || find('身材', '体型'),
      personality: find('性格', '气质'),
      tags,
    }
  }

  // ── 删书确认（2026-12-26 用户令「书架增加书籍删除按钮，可以直接删除文件夹」）──
  // 删书=删盘上真目录树（旁车 /api/book/delete），不可恢复。空骨架一次确认即删；
  // 带内容的书（章/定稿/字/角色卡任一非零）必须逐字输入书名，删除按钮才亮——防
  // 误删几十万字的书稿。私密匿名化刻意不生效：删除本身就是把名字摆上台面的操作，
  // 打字也得按真名打。
  function DeleteBookDialog({ book, root, busy, onConfirm, onClose }: {
    book: Book
    root: string
    busy: boolean
    onConfirm: () => void
    onClose: () => void
  }) {
    const [typed, setTyped] = useState('')
    const needName = book.chapters > 0 || book.finals > 0 || book.words > 0 || book.characters > 0
    const ready = !needName || typed === book.name
    const confirm = () => { if (ready && !busy) onConfirm() }
    return (
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'var(--dsw-alias-bg-mask-1, rgba(0,0,0,.45))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
        onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="删除书籍"
          style={{
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l2)',
            borderRadius: 10, padding: '18px 18px 14px', width: 430, maxWidth: '92vw',
            color: 'var(--dsw-alias-label-primary)', fontSize: 13, boxShadow: '0 18px 48px -24px rgba(0,0,0,.55)',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650 }}>删除书籍</h2>
          <p style={{ margin: '10px 0 0', lineHeight: 1.6 }}>
            将删除《{book.name}》的整个文件夹（{formatNumber(book.chapters)} 章 · {formatNumber(book.finals)} 篇定稿 · {formatWords(book.words)} · {formatNumber(book.characters)} 张角色卡）：
          </p>
          <p style={{ margin: '6px 0 0', fontFamily: 'monospace', fontSize: 12, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-all' }}>
            {root ? `${root}\\${book.name}` : book.path}
          </p>
          <p style={{ margin: '10px 0 0', color: 'var(--dsw-alias-state-danger, #e05252)', display: 'flex', gap: 6, alignItems: 'flex-start', lineHeight: 1.6 }}>
            <IconWarningTriangleOutlineRegular size={14} />
            <span>删除不可恢复。书工作区会顺手注销（会话记录保留，落「未分组」）；正在阅读/编辑此书的会话会失去工作区。</span>
          </p>
          {needName && (
            <div style={{ marginTop: 12 }}>
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={`输入书名「${book.name}」以确认`}
                aria-label="输入书名确认删除"
                onKeyDown={(event) => { if (event.key === 'Enter') confirm() }}
              />
            </div>
          )}
          <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>取消</Button>
            <Button
              size="sm"
              variant="primary"
              onClick={confirm}
              disabled={!ready || busy}
              style={ready && !busy ? { color: 'var(--dsw-alias-state-danger, #e05252)' } : undefined}
            >
              删除书籍
            </Button>
          </div>
        </div>
      </div>
    )
  }

  function ShelfWorkspace({
    books,
    currentBook,
    phase,
    error,
    root,
    homePrivacy,
    displayLabel,
    onReload,
    onPickBook,
    onStartEditing,
    onDeleteBook,
    onToggleHomePrivacy,
    onNavigate,
  }: {
    books: Book[]
    currentBook: Book | null
    phase: LoadPhase
    error: string
    root: string
    homePrivacy: boolean
    displayLabel: (name: string) => string
    onReload: () => void
    onPickBook: (book: Book) => void
    onStartEditing: (book: Book) => void
    onDeleteBook: (book: Book) => void
    onToggleHomePrivacy: (on: boolean) => void
    onNavigate: (tab: TabKey) => void
  }) {
    const [query, setQuery] = useState('')
    const [sort, setSort] = useState<ShelfSort>('recent')
    // 顶部特写区（书籍详情+操作按钮）——点书卡展开详情时滚入视野
    const featureRef = useRef<HTMLElement | null>(null)
    const library = useMemo(() => {
      const needle = query.trim().toLowerCase()
      const filtered = needle
        ? books.filter((book) => `${book.name} ${book.adultLevel || ''}`.toLowerCase().includes(needle))
        : books
      return [...filtered].sort((a, b) => {
        if (sort === 'title') return a.name.localeCompare(b.name, 'zh-Hans-CN')
        if (sort === 'chapters') return b.chapters - a.chapters
        if (sort === 'words') return b.words - a.words
        return b.modTime - a.modTime
      })
    }, [books, query, sort])

    if (phase === 'loading') return <Skeleton rows={12} />
    if (phase === 'failed') return <ErrorState title="书架读取失败" copy={error} onRetry={onReload} />
    if (books.length === 0) {
      return <EmptyState title="书库还是空的" copy="在文学板块左侧使用“添加工作区”建立第一部作品；章节、角色、设定和定稿会自动出现在这里。" />
    }

    // 点书卡=展开该书详情（顶部特写区切换到它并滚入视野），不直接跳阅读；
    // 「开始阅读」等操作按钮就在详情区里。
    const expandBook = (book: Book) => {
      onPickBook(book)
      requestAnimationFrame(() => featureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }

    return (
      <div className="wxl-shelf-page">
        {currentBook && (
          <section ref={featureRef} key={currentBook.name} className="wxl-feature" aria-labelledby="wxl-current-book-title">
            <BookCover book={currentBook} label={displayLabel(currentBook.name)} />
            <div className="wxl-feature-copy">
              <div className="wxl-feature-kicker">CURRENT MANUSCRIPT</div>
              <h1 id="wxl-current-book-title">{displayLabel(currentBook.name)}</h1>
              <div className="wxl-feature-meta">
                <span>{currentBook.adultLevel || '全年龄'}</span>
                <span>最近更新 {formatDate(currentBook.modTime)}</span>
                <span>{currentBook.hasInfo ? '书籍信息完整' : '缺书籍信息.md'}</span>
                <span>{root}</span>
              </div>
              <div className="wxl-feature-actions">
                <Button size="sm" variant="primary" onClick={() => onNavigate('read')}>开始阅读</Button>
                <Button size="sm" variant="primary" onClick={() => onStartEditing(currentBook)}>开始编辑</Button>
                <Button size="sm" variant="outline" onClick={() => onNavigate('illustrations')}>插图</Button>
                <Button size="sm" variant="outline" onClick={() => onNavigate('characters')}>角色档案</Button>
                <Button size="sm" variant="outline" onClick={() => onNavigate('settings')}>故事设定</Button>
                {/* 删书=删盘上真目录树（2026-12-26 用户令）：确认弹框在面板层，有内容的书要输书名 */}
                <Button
                  size="sm"
                  variant="outline"
                  title="删除此书（连同盘上文件夹，不可恢复）"
                  style={{ color: 'var(--dsw-alias-state-danger, #e05252)' }}
                  onClick={() => onDeleteBook(currentBook)}
                >
                  删除
                </Button>
              </div>
            </div>
            <div className="wxl-feature-stats" aria-label="当前作品统计">
              <div className="wxl-stat"><span>章节</span><strong>{formatNumber(currentBook.chapters)}</strong></div>
              <div className="wxl-stat"><span>定稿</span><strong>{formatNumber(currentBook.finals)}</strong></div>
              <div className="wxl-stat"><span>正文</span><strong>{formatWords(currentBook.words)}</strong></div>
              <div className="wxl-stat"><span>角色</span><strong>{formatNumber(currentBook.characters)}</strong></div>
            </div>
          </section>
        )}
        <div className="wxl-library-head">
          <h2>全部藏书</h2>
          <span className="wxl-count">{library.length} / {books.length}</span>
          <div className="wxl-shelf-tools">
            <Button
              size="sm"
              variant={homePrivacy ? 'primary' : 'outline'}
              icon={<IconShieldOutlineRegular size={13} />}
              title={homePrivacy ? '书名已匿名（仅本机显示）' : '匿名化显示书名'}
              aria-pressed={homePrivacy}
              onClick={() => onToggleHomePrivacy(!homePrivacy)}
            >
              {homePrivacy ? '已匿名' : '首页隐私'}
            </Button>
            <Input
              className="wxl-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="按书名或分级筛选"
              aria-label="筛选书架"
              icon={<IconSearchOutlineRegular size={13} />}
            />
            <select className="wxl-select" value={sort} onChange={(event) => setSort(event.target.value as ShelfSort)} aria-label="书架排序">
              <option value="recent">最近更新</option>
              <option value="title">书名顺序</option>
              <option value="chapters">章节最多</option>
              <option value="words">字数最多</option>
            </select>
          </div>
        </div>
        <div className="wxl-book-grid">
          {library.map((book) => (
            <button
              type="button"
              className={`wxl-book-card${book.name === currentBook?.name ? ' is-active' : ''}`}
              key={book.name}
              onClick={() => expandBook(book)}
            >
              <BookCover book={book} small label={displayLabel(book.name)} />
              <span className="wxl-book-copy">
                <span className="wxl-book-title">{displayLabel(book.name)}</span>
                <span className="wxl-book-meta">
                  <span>{book.adultLevel || '全年龄'}</span>
                  <span>{book.chapters} 章</span>
                  <span>定稿 {book.finals}</span>
                  <span>{formatWords(book.words)}</span>
                </span>
                <span className="wxl-book-note">
                  {book.characters} 张角色卡 · {book.hasInfo ? '书籍信息已建立' : '待补书籍信息.md'} · 最近更新 {formatDate(book.modTime)}
                </span>
              </span>
            </button>
          ))}
        </div>
        {library.length === 0 && <EmptyState title="没有匹配的书" copy="换个关键词，或清空书架筛选。" />}
      </div>
    )
  }

  const READING_FONTS = [
    { key: 'default', label: '书宋', stack: 'var(--wxl-serif)' },
    { key: 'song', label: '宋体', stack: SONG_STACK },
    { key: 'yahei', label: '黑体', stack: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif' },
    { key: 'kai', label: '楷体', stack: KAI_STACK },
    { key: 'fangsong', label: '仿宋', stack: '"FangSong", "Fangsong SC", "STFangsong", serif' },
  ] as const

  const READING_BACKGROUNDS = [
    { key: 'auto', label: '跟随系统' },
    { key: 'paper', label: '纸白' },
    { key: 'mist', label: '雾灰' },
    { key: 'night', label: '夜墨' },
  ] as const

  type ReadingFontKey = typeof READING_FONTS[number]['key']
  type ReadingBackgroundKey = typeof READING_BACKGROUNDS[number]['key']

  interface ReadingPrefs {
    fontSize: number
    fontKey: ReadingFontKey
    lineHeight: number
    pageWidth: number
    hideToc: boolean
    background: ReadingBackgroundKey
  }

  interface ReadingPosition {
    top: number
    ratio: number
    updatedAt: number
  }

  interface BookReadingProgress {
    lastPath: string
    positions: Record<string, ReadingPosition>
    updatedAt: number
    // 读者最近一次「主动定位到 lastPath」（滚动阅读、目录点章）的时刻。跨端合并按它定
    // lastPath 的胜负——updatedAt 是「这笔提交发生的时刻」，停在旧章的旧页面关页补交
    // 也会打上新戳，不能拿来定位置（2026-12-26 W1）。旧形状的账没有该字段，合并处回退
    // 比记录级 updatedAt
    openedAt?: number
  }

  const READING_PREFS_KEY = 'gaea.v5.wenxue.reading.prefs.v4'
  const READING_PROGRESS_KEY = 'gaea.v5.wenxue.reading.progress.v1'
  const READING_SIZE_MIN = 14
  const READING_SIZE_MAX = 24
  const READING_LEADING_MIN = 1.62
  const READING_LEADING_MAX = 2.2
  const READING_PAGE_WIDTH_MIN = 680
  const READING_PAGE_WIDTH_MAX = 1600

  function clampNumber(value: unknown, min: number, max: number, fallback: number, step = 1): number {
    const number = Number(value)
    if (!Number.isFinite(number)) return fallback
    const clamped = Math.min(max, Math.max(min, number))
    return step >= 1 ? Math.round(clamped) : Math.round(clamped / step) * step
  }

  function loadReadingPrefs(): ReadingPrefs {
    const fallback: ReadingPrefs = {
      fontSize: 18,
      fontKey: 'default',
      lineHeight: 1.9,
      pageWidth: 1180,
      hideToc: false,
      background: 'auto',
    }
    try {
      const parsed = JSON.parse(localStorage.getItem(READING_PREFS_KEY) || '{}') as Partial<ReadingPrefs>
      return {
        fontSize: clampNumber(parsed.fontSize, READING_SIZE_MIN, READING_SIZE_MAX, fallback.fontSize),
        fontKey: READING_FONTS.some((font) => font.key === parsed.fontKey) ? parsed.fontKey as ReadingFontKey : fallback.fontKey,
        lineHeight: clampNumber(parsed.lineHeight, READING_LEADING_MIN, READING_LEADING_MAX, fallback.lineHeight, 0.02),
        pageWidth: clampNumber(parsed.pageWidth, READING_PAGE_WIDTH_MIN, READING_PAGE_WIDTH_MAX, fallback.pageWidth),
        hideToc: parsed.hideToc === true,
        background: READING_BACKGROUNDS.some((item) => item.key === parsed.background)
          ? parsed.background as ReadingBackgroundKey
          : fallback.background,
      }
    } catch {
      return fallback
    }
  }

  function readingFontStack(key: ReadingFontKey): string {
    return READING_FONTS.find((font) => font.key === key)?.stack || READING_FONTS[0].stack
  }

  // ── 手机阅读（视口 <768px，与 gaea-desktop 手机模式同线）────────────────────────
  const PHONE_MEDIA = '(max-width: 767px)'
  // 手机上「专注阅读」= 真全屏；按钮切换时记下偏好，下次进阅读页签照旧
  const PHONE_FOCUS_KEY = 'gaea.v5.wenxue.reading.phoneFocus.v1'
  // 阅读页签、全屏、阅读器浮层各占一条历史记录：系统返回键逐级退（收浮层 → 退全屏 →
  // 回书架），而不是直接退出壳
  const READ_HISTORY_KEY = 'wxlRead'
  const FULL_HISTORY_KEY = 'wxlFull'
  const SHEET_HISTORY_KEY = 'wxlSheet'
  // 每条记录带本阅读器压在历史栈上的序号：离开时照它一次退干净
  const DEPTH_HISTORY_KEY = 'wxlDepth'
  // 记录再带本阅读器的实例号：history.state 跨刷新保留，重挂后要能认出「上一轮会话压
  // 下的残留条目」（不认的话停在浮层条目上刷新，第一次系统返回会凭空弹回旧浮层，
  // 2026-12-26 审计 W4）
  const INST_HISTORY_KEY = 'wxlInst'
  let WXL_INSTANCE_SEQ = 0
  // 工具条（顶栏 + 底部操作条）呼出后这么久没碰就自己收起
  const BARS_IDLE_MS = 3500
  // 点正中翻工具条；点左右各 30% 翻屏
  const TAP_EDGE = 0.3
  type ReaderSheetKind = 'toc' | 'settings'

  function phoneMediaMatches(): boolean {
    try {
      return typeof window.matchMedia === 'function' && window.matchMedia(PHONE_MEDIA).matches
    } catch {
      return false
    }
  }

  function usePhoneMedia(): boolean {
    const [on, setOn] = useState(phoneMediaMatches)
    useEffect(() => {
      if (typeof window.matchMedia !== 'function') return
      const query = window.matchMedia(PHONE_MEDIA)
      const sync = () => setOn(query.matches)
      sync()
      if (typeof query.addEventListener === 'function') query.addEventListener('change', sync)
      else query.addListener(sync)
      return () => {
        if (typeof query.removeEventListener === 'function') query.removeEventListener('change', sync)
        else query.removeListener(sync)
      }
    }, [])
    return on
  }

  function loadPhoneFocus(): boolean {
    try {
      return localStorage.getItem(PHONE_FOCUS_KEY) === '1'
    } catch {
      return false
    }
  }

  function savePhoneFocus(on: boolean): void {
    try {
      if (on) localStorage.setItem(PHONE_FOCUS_KEY, '1')
      else localStorage.removeItem(PHONE_FOCUS_KEY)
    } catch {
      // 存不下只影响下次进阅读页签是不是全屏
    }
  }

  // 壳随包字体：把点名的那几款加载好，返回已就绪的集合（不在壳里时恒为空集）。阅读
  // 工作区常驻不重挂，所以每次渲染都查一遍：已就绪 / 已失败的款立即返回，集合没变就不
  // 触发重渲染（否则会自己把自己渲染进死循环）
  function useShellFonts(keys: ReadonlyArray<string>): Set<string> {
    const [ready, setReady] = useState<Set<string>>(shellFontsReady)
    useEffect(() => {
      if (!shellFontsUsable()) return
      let alive = true
      const sync = () => {
        if (!alive) return
        const next = shellFontsReady()
        setReady((prev) => (prev.size === next.size && Array.from(next).every((key) => prev.has(key)) ? prev : next))
      }
      for (const key of keys) void ensureShellFont(key).then(sync)
      return () => {
        alive = false
      }
    })
    return ready
  }

  // 向手机层（gaea-desktop PhoneBar）申请沉浸：top = 收掉壳的顶栏让位区（面板自带顶栏）；
  // all = 再收底部板块栏（真全屏）。手机层只认当前活动面板的申请，面板被切走时自动挂起。
  function dispatchImmerse(on: boolean, chrome?: 'top' | 'all'): void {
    try {
      window.dispatchEvent(new CustomEvent('gaea-immerse', { detail: { on, panel: PANEL_ID, chrome: on ? chrome : undefined } }))
    } catch {
      // 没有手机层（桌面宽度的浏览器）时事件无人听
    }
  }

  // 任意 CSS 颜色串 → #rrggbb（算不出来、半透明回空串）。computed color 可能是
  // color(srgb …) / oklch(…)，交给画布归一最稳
  function cssColorToHex(color: string): string {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return ''
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      if (a < 250) return ''
      return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')
    } catch {
      return ''
    }
  }

  // 字体可选性按像素比对：每个候选用它自己的字体栈把同一串汉字画一遍，逐字节相同的归为
  // 一组（同一个系统字体、或都回落到同一个兜底）——设置里每组只给一个选项；只有一组时
  // 整行不出（鸿蒙只带 HarmonyOS Sans、宋 / 楷 / 仿宋全回落到它时就是这样）。壳里带了
  // 随包字体后宋、楷各自成组，系统黑体也是一组。只比汉字：拉丁字形不同不该把同一个
  // 中文字体拆成两组。随包字体每就绪一款重算一次（shellFontGeneration）。
  let fontGroupsCache: ReadingFontKey[][] | null = null
  let fontGroupsStamp = -1
  function readingFontGroups(): ReadingFontKey[][] {
    if (fontGroupsCache && fontGroupsStamp === shellFontGeneration) return fontGroupsCache
    const keys = READING_FONTS.map((font) => font.key)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 120
      canvas.height = 32
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return [keys]
      const signature = (stack: string) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.font = `20px ${stack}`
        ctx.fillStyle = '#000'
        ctx.fillText('永说文章', 2, 23)
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data.join()
      }
      const groups = new Map<string, ReadingFontKey[]>()
      for (const font of READING_FONTS) {
        let stack = font.stack
        if (stack.startsWith('var(')) {
          // 「书宋」= --wxl-serif 的实际取值：阅读纸面上有行内覆盖（壳随包宋体）时以它为准
          const paper = document.querySelector<HTMLElement>('.wxl-paper')
          if (paper) {
            stack = getComputedStyle(paper).getPropertyValue('--wxl-serif') || 'serif'
          } else {
            const probe = document.createElement('span')
            probe.style.display = 'none'
            probe.className = 'wxl-root'
            document.body.appendChild(probe)
            stack = getComputedStyle(probe).getPropertyValue('--wxl-serif') || 'serif'
            probe.remove()
          }
        }
        const actual = signature(stack)
        const group = groups.get(actual)
        if (group) group.push(font.key)
        else groups.set(actual, [font.key])
      }
      fontGroupsCache = [...groups.values()]
      fontGroupsStamp = shellFontGeneration
    } catch {
      return [keys]
    }
    return fontGroupsCache
  }

  function readReadingProgressStore(): Record<string, BookReadingProgress> {
    try {
      const value = JSON.parse(localStorage.getItem(READING_PROGRESS_KEY) || '{}')
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch {
      return {}
    }
  }

  function loadBookReadingProgress(bookName: string): BookReadingProgress | null {
    if (!bookName) return null
    const value = readReadingProgressStore()[bookName]
    if (!value || typeof value !== 'object') return null
    const positions: Record<string, ReadingPosition> = {}
    if (value.positions && typeof value.positions === 'object') {
      for (const [path, position] of Object.entries(value.positions)) {
        if (!position || typeof position !== 'object') continue
        positions[path] = {
          top: Math.max(0, finite((position as ReadingPosition).top)),
          ratio: Math.min(1, Math.max(0, finite((position as ReadingPosition).ratio))),
          updatedAt: Math.max(0, finite((position as ReadingPosition).updatedAt)),
        }
      }
    }
    const openedAt = Math.max(0, finite(value.openedAt))
    return {
      lastPath: typeof value.lastPath === 'string' ? value.lastPath : '',
      positions,
      updatedAt: Math.max(0, finite(value.updatedAt)),
      ...(openedAt > 0 ? { openedAt } : {}),
    }
  }

  function writeBookProgressLocal(bookName: string, record: BookReadingProgress): void {
    try {
      const store = readReadingProgressStore()
      store[bookName] = record
      const recent = Object.fromEntries(
        Object.entries(store).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, 16),
      )
      localStorage.setItem(READING_PROGRESS_KEY, JSON.stringify(recent))
    } catch {
      // Local storage failures must never block reading.
    }
  }

  // 位置是否「真的变了」的阈值：恢复滚动/重复 scroll 事件里的取整与钳位抖动不算读过
  //（2026-12-26 W1：位置没变的落账不许重打时间戳，否则跨端账被停在旧章的旧页面拉回去）
  const POSITION_TOP_EPSILON = 2
  const POSITION_RATIO_EPSILON = 0.001

  // 落账三类语义（2026-12-26 W1）：read=滚动驱动；locate=用户主动点章/切章；keep=自动
  // 恢复、卸载、关页、恢复滚动这类「只补交、不算主动定位」——位置没变就不写、不推宿主；
  // restore=openChapter 的启动恢复路径：不碰 lastPath/openedAt（启动恢复不算主动定位）。
  // keep/read 位置没变时整笔跳过；locate 是用户的主动动作，位置没变也要更新 lastPath/
  // openedAt（但不动该章位置的 updatedAt）
  type ProgressSaveKind = 'read' | 'locate' | 'keep' | 'restore'

  function saveBookReadingProgress(bookName: string, chapterPath: string, top: number, ratio: number, kind: ProgressSaveKind = 'read'): void {
    if (!bookName || !chapterPath) return
    const previous = loadBookReadingProgress(bookName)
    const stored = previous?.positions[chapterPath]
    const clampedTop = Math.max(0, top)
    const clampedRatio = Math.min(1, Math.max(0, ratio))
    const unchanged = !!stored
      && Math.abs(clampedTop - stored.top) < POSITION_TOP_EPSILON
      && Math.abs(clampedRatio - stored.ratio) < POSITION_RATIO_EPSILON
    if (unchanged && kind !== 'locate') return
    const now = Date.now()
    const positions = Object.fromEntries(
      Object.entries({
        ...previous?.positions,
        [chapterPath]: {
          top: clampedTop,
          ratio: clampedRatio,
          updatedAt: unchanged && stored ? stored.updatedAt : now,
        },
      }).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, 600),
    )
    const record: BookReadingProgress = { lastPath: previous?.lastPath || '', positions, updatedAt: now }
    if (previous?.openedAt !== undefined) record.openedAt = previous.openedAt
    if (kind !== 'restore') {
      // 滚动与点章都是主动定位：lastPath 指到这一章并打上定位时刻
      record.lastPath = chapterPath
      record.openedAt = now
    }
    writeBookProgressLocal(bookName, record)
    pushServerProgress(bookName, record)
  }

  // ── 宿主侧进度存档（跨设备 / 跨入口源跟随）──────────────────
  // 真账在宿主 /gaea/wapi/progress（跟书走、带鉴权）。localStorage 按「浏览器 × 入口
  // 源」隔离——手机壳局域网 / 直连 / 隧道三个基底、桌面各是一本账，换网换设备就「回到
  // 第一章」，所以它只作离线缓存。合并：位置逐条比 updatedAt 取新；lastPath 不再取
  // 「位置里 updatedAt 最新的一条」（停在旧章的旧页面一落账就能把账拉回去，2026-12-26
  // W1），改比记录级 openedAt（最近一次主动定位的时刻），旧形状的账没有 openedAt 就回退
  // 比记录级 updatedAt。两端账不一致时各回写各的（自愈）。
  function progressOrderKey(record: BookReadingProgress): number {
    return record.openedAt !== undefined && record.openedAt > 0 ? record.openedAt : record.updatedAt
  }

  function mergeBookProgress(a: BookReadingProgress | null, b: BookReadingProgress | null): BookReadingProgress | null {
    if (!a) return b
    if (!b) return a
    const positions: Record<string, ReadingPosition> = { ...a.positions }
    for (const [path, pos] of Object.entries(b.positions)) {
      const prev = positions[path]
      if (!prev || pos.updatedAt >= prev.updatedAt) positions[path] = pos
    }
    const winner = progressOrderKey(b) >= progressOrderKey(a) ? b : a
    return {
      lastPath: winner.lastPath,
      positions,
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
      openedAt: progressOrderKey(winner),
    }
  }

  function sameProgress(a: BookReadingProgress | null, b: BookReadingProgress | null): boolean {
    if (!a || !b) return a === b
    if (a.lastPath !== b.lastPath || a.updatedAt !== b.updatedAt || (a.openedAt ?? 0) !== (b.openedAt ?? 0)) return false
    const keys = Object.keys(a.positions)
    if (keys.length !== Object.keys(b.positions).length) return false
    for (const path of keys) {
      const x = a.positions[path]
      const y = b.positions[path]
      if (!y || x.top !== y.top || x.ratio !== y.ratio || x.updatedAt !== y.updatedAt) return false
    }
    return true
  }

  const SERVER_PROGRESS_TIMEOUT_MS = 2500
  const SERVER_PUSH_DEBOUNCE_MS = 1200

  async function fetchServerProgress(bookName: string): Promise<BookReadingProgress | null> {
    if (!bookName) return null
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), SERVER_PROGRESS_TIMEOUT_MS)
    try {
      const response = await fetch(`${API}/progress?book=${encodeURIComponent(bookName)}`, { signal: controller.signal })
      if (!response.ok) return null
      const payload = await response.json().catch(() => null) as { progress?: BookReadingProgress | null } | null
      return payload?.progress || null
    } catch {
      return null
    } finally {
      window.clearTimeout(timer)
    }
  }

  // 推送节流 + 离开时补交：本地账滚动时 180ms 一笔，服务端 1.2s 一笔；退后台 / 关页把
  // 已进 pending 的账立即发出（keepalive 尽力而为——手机壳冻结 JS 后浏览器不再发新包，
  // 靠的是读的过程中一直在交）。注意 pagehide 时下面模块级的 flush 先跑、组件的
  // saveLatest（keep 落账）后跑：它的终笔只进 pending + 1.2s 定时器，页面死了定时器不再
  // 触发，发不出去——关页前最后 1.2 秒的脏位置靠 saveBookReadingProgress 同步落本地
  // localStorage 保住，等下次打开 syncServerProgress 合并时发现服务端缺这笔再补推
  //（2026-12-26 W2：原文案「立即补交」对终笔不成立，改如实）。
  const serverPushState = { timer: 0, pending: new Map<string, BookReadingProgress>() }

  function flushServerProgress(): void {
    if (serverPushState.timer) {
      window.clearTimeout(serverPushState.timer)
      serverPushState.timer = 0
    }
    for (const [bookName, record] of serverPushState.pending) {
      serverPushState.pending.delete(bookName)
      const body = JSON.stringify(record)
      try {
        void fetch(`${API}/progress?book=${encodeURIComponent(bookName)}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body,
          keepalive: body.length < 60_000,
        }).catch(() => {})
      } catch {
        // 推送失败只影响其他设备的进度新鲜度，不打断阅读
      }
    }
  }

  function pushServerProgress(bookName: string, record: BookReadingProgress): void {
    if (!bookName) return
    serverPushState.pending.set(bookName, record)
    if (!serverPushState.timer) serverPushState.timer = window.setTimeout(flushServerProgress, SERVER_PUSH_DEBOUNCE_MS)
  }

  try {
    window.addEventListener('pagehide', flushServerProgress)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushServerProgress()
    })
  } catch {
    // 事件挂不上就靠节流定时器自己交
  }

  // syncServerProgress 拉服务端账并入本地缓存，返回合并后的账（拉不到就用本地）。
  async function syncServerProgress(bookName: string): Promise<BookReadingProgress | null> {
    const local = loadBookReadingProgress(bookName)
    const server = await fetchServerProgress(bookName)
    if (!server) return local
    const merged = mergeBookProgress(local, server)
    if (!merged) return null
    if (!sameProgress(merged, local)) writeBookProgressLocal(bookName, merged)
    if (!sameProgress(merged, server)) pushServerProgress(bookName, merged)
    return merged
  }

  function markdownHeadingList(content: string): Array<{ level: number; title: string }> {
    return content.split('\n').flatMap((line) => {
      const match = line.trim().match(/^(#{2,4})\s+(.+?)\s*$/)
      return match?.[2] ? [{ level: match[1].length, title: match[2] }] : []
    })
  }

  function ReadWorkspace({ book, refreshKey, active, onLeave }: { book: Book | null; refreshKey: number; active: boolean; onLeave?: () => void }) {
    const [chapters, setChapters] = useState<Chapter[]>([])
    const [phase, setPhase] = useState<LoadPhase>('idle')
    const [error, setError] = useState('')
    const [query, setQuery] = useState('')
    const [current, setCurrent] = useState(-1)
    const [content, setContent] = useState('')
    const [contentPhase, setContentPhase] = useState<LoadPhase>('idle')
    const [prefs, setPrefs] = useState<ReadingPrefs>(loadReadingPrefs)
    // 壳随包字体：「书宋」与「宋体」要随包宋体，「楷体」要随包楷体——当前字号档用到哪款
    // 就加载哪款（楷体等到设置浮层打开或选中时才加载）
    const shellFonts = useShellFonts(prefs.fontKey === 'kai' ? ['song', 'kai'] : ['song'])
    const [focusMode, setFocusMode] = useState(false)
    const [tocCollapsed, setTocCollapsed] = useState(prefs.hideToc)
    const [infoOpen, setInfoOpen] = useState(false)
    const [settingsOpen, setSettingsOpen] = useState(false)
    const [scrollPct, setScrollPct] = useState(0)
    const [illustrationCount, setIllustrationCount] = useState(0)
    // 手机：全屏阅读（沉浸）、底部浮层（目录 / 设置）、工具条收起态
    const phone = usePhoneMedia()
    const [full, setFull] = useState(false)
    const [sheet, setSheet] = useState<ReaderSheetKind | null>(null)
    const [barsHidden, setBarsHidden] = useState(false)
    const [barsTick, setBarsTick] = useState(0)
    const readSeq = useRef(0)
    const readerScrollRef = useRef<HTMLDivElement>(null)
    const paperRef = useRef<HTMLElement>(null)
    const settingsRef = useRef<HTMLDivElement>(null)
    const pendingRestoreRef = useRef<{ path: string; top: number; ratio: number } | null>(null)
    const latestPositionRef = useRef({ path: '', top: 0, ratio: 0 })
    const saveTimerRef = useRef(0)
    const immersedRef = useRef(false)
    const sheetRef = useRef<ReaderSheetKind | null>(null)
    const selectedRef = useRef(false)
    const readEntryRef = useRef(false)
    const depthRef = useRef(0)
    // 本轮挂载的实例号（重挂置新号；刷掉的历史条目带旧号，onPop 里据此兜成无动作）
    const instRef = useRef(0)
    if (instRef.current === 0) instRef.current = ++WXL_INSTANCE_SEQ
    const onLeaveRef = useRef(onLeave)
    useEffect(() => {
      onLeaveRef.current = onLeave
    }, [onLeave])

    const load = useCallback(async () => {
      if (!book) { setChapters([]); setCurrent(-1); setContent(''); setPhase('idle'); return }
      setPhase('loading')
      setContent('')
      setContentPhase('idle')
      setError('')
      try {
        // 服务端账与章节清单并行拉：合并进本地缓存后再定起点章（手机壳换基底、换设备
        // 时 localStorage 是空的或旧的，真账在宿主）
        const [payload] = await Promise.all([
          api<{ chapters: Chapter[] | null }>(`/finals?book=${encodeURIComponent(book.name)}`),
          syncServerProgress(book.name).catch(() => null),
        ])
        const rows = payload.chapters || []
        setChapters(rows)
        const saved = loadBookReadingProgress(book.name)
        const savedIndex = saved?.lastPath ? rows.findIndex((row) => row.path === saved.lastPath) : -1
        setCurrent(savedIndex >= 0 ? savedIndex : (rows.length ? 0 : -1))
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [book?.name])

    useEffect(() => { void load() }, [load, refreshKey])

    // kind：locate=用户点章/切章（dock、目录、快捷键）；restore=启动自动恢复（书换进来
    // 时的首次 openChapter）——恢复不算主动定位，落账用 restore 语义（2026-12-26 W1）
    const openChapter = async (index: number, kind: 'locate' | 'restore' = 'locate') => {
      if (!book || index < 0 || index >= chapters.length) return
      const seq = ++readSeq.current
      const target = chapters[index]
      const savedPosition = loadBookReadingProgress(book.name)?.positions[target.path]
      pendingRestoreRef.current = {
        path: target.path,
        top: savedPosition?.top || 0,
        ratio: savedPosition?.ratio || 0,
      }
      saveBookReadingProgress(book.name, target.path, savedPosition?.top || 0, savedPosition?.ratio || 0, kind)
      setScrollPct(Math.round((savedPosition?.ratio || 0) * 100))
      setCurrent(index)
      setContent('')
      setContentPhase('loading')
      setSettingsOpen(false)
      setError('')
      try {
        const payload = await api<{ content: string }>(`/final?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(chapters[index].path)}`)
        if (seq !== readSeq.current) return
        setContent(payload.content || '')
        setContentPhase('ready')
      } catch (reason) {
        if (seq !== readSeq.current) return
        setError(messageOf(reason))
        setContentPhase('failed')
      }
    }

    useEffect(() => {
      // 这条是启动自动恢复（书换进来 / 章节清单到达时的首开），不是用户点章：
      // restore 语义——落账不重打 lastPath/openedAt（2026-12-26 W1）
      if (chapters.length && current >= 0) void openChapter(current, 'restore')
    }, [book?.name, chapters])

    useEffect(() => {
      try {
        localStorage.setItem(READING_PREFS_KEY, JSON.stringify(prefs))
      } catch {
        // Preference persistence is optional.
      }
    }, [prefs])

    const jump = useCallback((delta: number) => {
      const next = current + delta
      if (next >= 0 && next < chapters.length) void openChapter(next)
    }, [chapters, current])

    const toggleToc = useCallback(() => {
      setTocCollapsed((value) => {
        const next = !value
        setPrefs((currentPrefs) => ({ ...currentPrefs, hideToc: next }))
        return next
      })
    }, [])

    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        // 阅读页签没激活时快捷键不生效：五个工作区常驻挂载（hidden），不设这道门的话
        // 用户在书架/角色页也会被劫持 Alt+←/→（浏览器前进后退一起失效），并把看不见
        // 的阅读器切章、重拉正文。
        if (!active) return
        const target = event.target as HTMLElement | null
        if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return
        if (event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
          event.preventDefault()
          jump(event.key === 'ArrowLeft' ? -1 : 1)
          return
        }
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === '[') {
          event.preventDefault()
          toggleToc()
        } else if (event.key === ']') {
          event.preventDefault()
          setInfoOpen((value) => !value)
        }
      }
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }, [jump, toggleToc, active])

    useEffect(() => {
      if (!settingsOpen) return
      const onPointerDown = (event: PointerEvent) => {
        if (!settingsRef.current?.contains(event.target as Node)) setSettingsOpen(false)
      }
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setSettingsOpen(false)
      }
      document.addEventListener('pointerdown', onPointerDown, true)
      window.addEventListener('keydown', onKeyDown)
      return () => {
        document.removeEventListener('pointerdown', onPointerDown, true)
        window.removeEventListener('keydown', onKeyDown)
      }
    }, [settingsOpen])

    // ── 手机 ────────────────────────────────────────────────────────────────
    // 历史记录三级：阅读页签（wxlRead）→ 全屏（wxlFull）→ 浮层（wxlSheet）。系统返回键
    // 逐级退：收浮层 → 退全屏 → 回书架，而不是直接退出壳。每条记录带 wxlDepth（本阅读器
    // 压在历史栈上的第几条），离开阅读页签时照它一次退干净——面板被切走时本组件同步卸载，
    // 靠事件通知面板收尾是来不及的（2026-12-20 真机：底栏换板块后记录残留，别的面板里
    // 返回键白按一下）。
    const historyState = () => {
      try {
        return (history.state || {}) as Record<string, unknown>
      } catch {
        return {}
      }
    }

    // 回书架：压着的记录一次退完（popstate 里切页签）；历史不可用就直接切
    const leaveReader = useCallback(() => {
      if (depthRef.current > 0 && historyState()[READ_HISTORY_KEY]) {
        try {
          history.go(-depthRef.current)
          return
        } catch {
          // 历史不可用就直接切页签
        }
      }
      onLeaveRef.current?.()
    }, [])

    const showBars = useCallback(() => {
      setBarsHidden(false)
      setBarsTick((tick) => tick + 1)
    }, [])

    const openSheet = useCallback((kind: ReaderSheetKind) => {
      setSheet(kind)
      sheetRef.current = kind
      try {
        const base = historyState()
        // 已开着浮层就只换类型不叠历史；浮层占一条历史记录，返回键收浮层。
        // 栈深只在 pushState 成功后记账（推失败不多记一格，离开时才不会多退）
        if (base[SHEET_HISTORY_KEY]) history.replaceState({ ...base, [SHEET_HISTORY_KEY]: kind }, '')
        else {
          history.pushState({ ...base, [SHEET_HISTORY_KEY]: kind, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, '')
          depthRef.current += 1
        }
      } catch {
        // 推不进历史就只靠点遮罩收
      }
    }, [])

    const closeSheet = useCallback(() => {
      if (historyState()[SHEET_HISTORY_KEY]) {
        try {
          history.back()
          return
        } catch {
          // 历史不可用就直接收
        }
      }
      setSheet(null)
      sheetRef.current = null
    }, [])

    useLayoutEffect(() => {
      // 进阅读页签：上次是全屏就照旧
      if (!phone || !active || !book) return
      if (loadPhoneFocus()) setFull(true)
    }, [phone, active, book?.name])

    useEffect(() => {
      // 离开阅读页签 / 手机模式关闭：全屏与浮层一并收掉
      if (phone && active) return
      setFull(false)
      setSheet(null)
      sheetRef.current = null
      readEntryRef.current = false
    }, [phone, active])

    useEffect(() => {
      // 沉浸申请跟「阅读页签 + 是否全屏」走；卸载时撤回
      if (!phone || !active || !book) {
        if (immersedRef.current) {
          immersedRef.current = false
          dispatchImmerse(false)
        }
        return
      }
      immersedRef.current = true
      dispatchImmerse(true, full ? 'all' : 'top')
    }, [phone, active, full, book?.name])

    useEffect(() => () => {
      if (immersedRef.current) {
        immersedRef.current = false
        dispatchImmerse(false)
      }
    }, [])

    useEffect(() => {
      if (!phone || !active) return
      return () => {
        // 离开阅读页签（切页签 / 面板被切走卸载）：压在历史栈上的记录一次退干净
        if (depthRef.current > 0 && historyState()[READ_HISTORY_KEY]) {
          try {
            history.go(-depthRef.current)
          } catch {
            // 历史不可用就算了
          }
        }
        depthRef.current = 0
      }
    }, [phone, active])

    useEffect(() => {
      if (!phone || !active || !book) return
      // 阅读页签占一条历史记录；换了一本书不重复推。栈深只在推成功后记账（pushState
      // 被配额/安全限制拒掉时不多记，离开时才不会多退，2026-12-26 W4）
      if (!readEntryRef.current) {
        const base = historyState()
        if (base[READ_HISTORY_KEY] || base[FULL_HISTORY_KEY] || base[SHEET_HISTORY_KEY]) {
          // 刷新残留：history.state 跨 reload 保留，重挂时当前条目还是上一轮阅读器压的
          //（停在浮层条目上刷新，旧条目会在第一次返回时凭空弹回旧浮层）。就地把它改写
          // 成本轮的 READ 条目（栈深重新从 1 记）；身后更早的残留条目由 onPop 的实例号
          // 核对兜成「无动作」。replaceState 动不到身后那些条目，也不会动用户其它的历史
          try {
            depthRef.current = 1
            history.replaceState({ [READ_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: 1, [INST_HISTORY_KEY]: instRef.current }, '')
            readEntryRef.current = true
          } catch {
            depthRef.current = 0
          }
        } else {
          try {
            history.pushState({ [READ_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, '')
            depthRef.current += 1
            readEntryRef.current = true
          } catch {
            // 推不进历史就不记账（下轮 effect 重试），浮层里的「书架」返回兜底
          }
        }
      }
      // 全屏自己也占一条：返回键只退全屏。由偏好恢复出来的全屏同样要补这条
      if (full && !historyState()[FULL_HISTORY_KEY]) {
        try {
          history.pushState({ ...historyState(), [FULL_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, '')
          depthRef.current += 1
        } catch {
          // 推不进就不记账
        }
      }
      const onPop = () => {
        const state = historyState()
        // 上一轮会话（刷新前）压下的残留条目不是本轮的账：浮层不凭空弹、全屏不保、
        // 栈深归零——身后残留就这样逐层兜成「无动作」，再按一次返回就正常离开
        if ((state[READ_HISTORY_KEY] || state[FULL_HISTORY_KEY] || state[SHEET_HISTORY_KEY]) && state[INST_HISTORY_KEY] !== instRef.current) {
          depthRef.current = 0
          setSheet(null)
          sheetRef.current = null
          if (full) setFull(false)
          return
        }
        // 退到哪一条，栈上就还压着几条（不是本阅读器的记录 = 0）
        if (typeof state[DEPTH_HISTORY_KEY] === 'number') depthRef.current = state[DEPTH_HISTORY_KEY]
        else if (!state[READ_HISTORY_KEY]) depthRef.current = 0
        const open = state[SHEET_HISTORY_KEY]
        const next = open === 'toc' || open === 'settings' ? open : null
        setSheet(next)
        sheetRef.current = next
        // 全屏记录被返回键退掉：只退全屏、仍留在阅读页签；偏好不动，下次进照旧全屏
        if (full && !state[FULL_HISTORY_KEY]) setFull(false)
        if (!state[READ_HISTORY_KEY]) onLeaveRef.current?.()
      }
      window.addEventListener('popstate', onPop)
      return () => window.removeEventListener('popstate', onPop)
    }, [phone, active, full, book?.name])

    useEffect(() => {
      // 工具条呼出后一阵没碰就收起；浮层开着时不计时
      if (!phone || barsHidden || sheet) return
      const timer = window.setTimeout(() => setBarsHidden(true), BARS_IDLE_MS)
      return () => window.clearTimeout(timer)
    }, [phone, barsHidden, sheet, barsTick])

    useEffect(() => {
      // 手机上系统状态栏 / 导航条跟随阅读底色：上游前端靠 <meta name="theme-color"> 向外壳
      // 报主题色（壳与 PWA 浏览器都读它）。阅读时换成阅读面的实际底色——夜墨在浅色应用里
      // 上下才不会各留一条白边；离开阅读 / 换背景时还原
      if (!phone || !active || !book) return
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      const reader = readerScrollRef.current?.closest<HTMLElement>('.wxl-reader') ?? null
      if (!meta || !reader) return
      const previous = meta.content
      const color = cssColorToHex(getComputedStyle(reader).backgroundColor)
      if (color) meta.content = color
      return () => {
        if (color && meta.content === color) meta.content = previous
      }
    }, [phone, active, book?.name, prefs.background])

    useEffect(() => {
      if (!active || contentPhase !== 'ready' || current < 0 || !chapters[current]) return
      const pending = pendingRestoreRef.current
      if (!pending || pending.path !== chapters[current].path) return
      let attempts = 0
      let settledTicks = 0
      let interval = 0
      const settle = () => {
        const el = readerScrollRef.current
        if (!el || pendingRestoreRef.current !== pending) return
        const max = Math.max(0, el.scrollHeight - el.clientHeight)
        if (max <= 0) {
          attempts += 1
          if (attempts >= 100) {
            pendingRestoreRef.current = null
            if (interval) window.clearInterval(interval)
          }
          return
        }
        const desired = pending.top > 0 ? pending.top : pending.ratio * max
        const top = Math.min(max, Math.max(0, desired))
        el.scrollTop = top
        latestPositionRef.current = { path: pending.path, top, ratio: max > 0 ? top / max : 0 }
        setScrollPct(Math.round(latestPositionRef.current.ratio * 100))
        attempts += 1
        settledTicks += 1
        if (settledTicks >= 10 || attempts >= 100) {
          pendingRestoreRef.current = null
          if (interval) window.clearInterval(interval)
        }
      }
      const firstTimer = window.setTimeout(() => {
        settle()
        interval = window.setInterval(settle, 100)
      }, 40)
      return () => {
        window.clearTimeout(firstTimer)
        if (interval) window.clearInterval(interval)
      }
    }, [active, chapters, content, contentPhase, current])

    useEffect(() => () => {
      window.clearTimeout(saveTimerRef.current)
      const latest = latestPositionRef.current
      // keep 语义（2026-12-26 W1）：卸载只补交，位置没变就不写不推——停在旧章的旧页面
      // 换书/关面板时不许把它的时间戳打成「现在」
      if (book?.name && latest.path) saveBookReadingProgress(book.name, latest.path, latest.top, latest.ratio, 'keep')
    }, [book?.name])

    useEffect(() => {
      const saveLatest = () => {
        const latest = latestPositionRef.current
        // keep 语义：关页只补交。脏了（自上次落账后真滚过）落本地并进 pending（本地这次
        // 是同步落住的）；没脏就什么都不发生——别把旧位置打成现在的时刻
        if (book?.name && latest.path) saveBookReadingProgress(book.name, latest.path, latest.top, latest.ratio, 'keep')
      }
      window.addEventListener('pagehide', saveLatest)
      window.addEventListener('beforeunload', saveLatest)
      return () => {
        window.removeEventListener('pagehide', saveLatest)
        window.removeEventListener('beforeunload', saveLatest)
      }
    }, [book?.name])

    const handleReaderScroll = (event: UIEvent<HTMLDivElement>) => {
      const el = event.currentTarget
      const max = Math.max(0, el.scrollHeight - el.clientHeight)
      const ratio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0
      const next = Math.round(ratio * 100)
      setScrollPct((previous) => previous === next ? previous : next)
      const chapter = chapters[current]
      if (!book || !chapter) return
      const top = el.scrollTop
      latestPositionRef.current = { path: chapter.path, top, ratio }
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = window.setTimeout(() => {
        saveBookReadingProgress(book.name, chapter.path, top, ratio)
      }, 180)
    }

    const jumpToHeading = (index: number) => {
      const headings = paperRef.current?.querySelectorAll<HTMLElement>('.wxl-prose h2, .wxl-prose h3, .wxl-prose h4')
      headings?.[index]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    const toggleFull = () => {
      if (!phone) {
        setFocusMode((value) => !value)
        return
      }
      if (full) {
        // 全屏的历史记录还在就退一格（popstate 里收尾），顺便清掉「记住全屏」
        savePhoneFocus(false)
        if (historyState()[FULL_HISTORY_KEY]) {
          try {
            history.back()
            return
          } catch {
            // 历史不可用就直接退
          }
        }
        setFull(false)
        return
      }
      setFull(true)
      savePhoneFocus(true)
      showBars()
    }

    const nudgeFont = (delta: number) => {
      setPrefs((value) => ({ ...value, fontSize: clampNumber(value.fontSize + delta, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) }))
      showBars()
    }

    const handleReaderPointerDown = () => {
      // 按下时已有选字：这一下只是取消选择，不当翻屏
      selectedRef.current = String(window.getSelection?.() || '').length > 0
    }

    const handleReaderTap = (event: ReactMouseEvent<HTMLDivElement>) => {
      const el = event.currentTarget
      if (selectedRef.current) return
      const target = event.target as HTMLElement | null
      if (target?.closest?.('a, button, input, select, textarea, img, svg, [role="button"], [contenteditable="true"]')) return
      const rect = el.getBoundingClientRect()
      const x = (event.clientX - rect.left) / Math.max(1, rect.width)
      if (x > TAP_EDGE && x < 1 - TAP_EDGE) {
        // 正中：呼出 / 收起工具条
        if (barsHidden) showBars()
        else setBarsHidden(true)
        return
      }
      const step = el.clientHeight * 0.86
      if (x >= 1 - TAP_EDGE) {
        // 右侧下一屏；已在章末就进下一章
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) jump(1)
        else if (typeof el.scrollBy === 'function') el.scrollBy({ top: step, behavior: 'smooth' })
      } else if (el.scrollTop > 4 && typeof el.scrollBy === 'function') {
        el.scrollBy({ top: -step, behavior: 'smooth' })
      }
    }

    if (!book) return <EmptyState title="先选择一部作品" copy="从书架打开一本书，或在顶部选择作品后进入阅读室。" />

    const filtered = chapters.filter((chapter) => {
      const needle = query.trim().toLowerCase()
      return !needle || `${chapter.number} ${chapter.title} ${chapter.name}`.toLowerCase().includes(needle)
    })
    const chapter = current >= 0 ? chapters[current] : null
    const headings = markdownHeadingList(stripLeadingMarkdownTitle(content))
    const bookProgress = chapters.length === 0 ? 0 : Math.round(((Math.max(0, current) + (chapter ? 1 : 0)) / chapters.length) * 100)
    const fontLabel = READING_FONTS.find((font) => font.key === prefs.fontKey)?.label || READING_FONTS[0].label
    const focused = phone ? full : focusMode
    const workspaceClass = `wxl-read-workspace${tocCollapsed ? ' is-toc-collapsed' : ''}${!infoOpen ? ' is-info-collapsed' : ''}${focused ? ' is-focus' : ''}${phone ? ' is-phone' : ''}`

    return (
      <div className={workspaceClass} data-reading-surface={prefs.background}>
        {/* 手机：目录 / 阅读信息是底部浮层（ReaderSheet），不占正文 */}
        {!phone && (
        <aside className="wxl-chapter-rail" aria-label="定稿章节目录">
          <div className="wxl-pane-head">
            <span className="wxl-pane-title">定稿目录</span>
            <span className="wxl-count">{filtered.length} / {chapters.length}</span>
          </div>
          <div className="wxl-tools">
            <Input
              className="wxl-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="筛选章节"
              aria-label="筛选章节"
              icon={<IconSearchOutlineRegular size={13} />}
            />
          </div>
          <div className="wxl-scroll">
            {phase === 'loading' && <Skeleton rows={10} />}
            {phase === 'failed' && <ErrorState title="章节读取失败" copy={error} onRetry={() => void load()} />}
            {phase === 'ready' && chapters.length === 0 && <EmptyState title="还没有定稿" copy="把发布稿放进“定稿”目录，或让文学会话用 wenxue_final_write 入库。" />}
            <div className="wxl-chapter-list">
              {filtered.map((row) => {
                const index = chapters.indexOf(row)
                return (
                  <button
                    type="button"
                    className={`wxl-list-button${index === current ? ' is-active' : ''}`}
                    key={row.path}
                    onClick={() => void openChapter(index)}
                  >
                    <span className="wxl-list-index">{row.number > 0 ? String(row.number).padStart(2, '0') : '—'}</span>
                    <span className="wxl-list-copy">
                      <span className="wxl-list-title">{row.title || row.name}</span>
                      <span className="wxl-list-meta"><span>{formatWords(row.words)}</span><span>约 {readingMinutes(row.words)} 分钟</span></span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </aside>
        )}
        <section className="wxl-reader" aria-label="阅读正文">
          {phone ? (
            <div className={`wxl-reader-head is-phone${barsHidden ? ' is-hidden' : ''}`}>
              <button
                type="button"
                className="wxl-reader-tool"
                onClick={() => (sheet === 'toc' ? closeSheet() : openSheet('toc'))}
                aria-label="目录"
                aria-expanded={sheet === 'toc'}
              >
                <IconFlatListOutlineRegular size={18} />
              </button>
              <div className="wxl-reader-head-copy">
                <strong>{chapter ? chapter.title || chapter.name : book.name}</strong>
                <span>{chapter ? `${book.name} · ${current + 1}/${chapters.length} · 本章 ${scrollPct}%` : '选择章节开始阅读'}</span>
              </div>
              <button
                type="button"
                className={`wxl-reader-tool${sheet === 'settings' ? ' is-active' : ''}`}
                onClick={() => (sheet === 'settings' ? closeSheet() : openSheet('settings'))}
                aria-label="阅读设置"
                aria-expanded={sheet === 'settings'}
              >
                <span className="wxl-reader-aa">Aa</span>
              </button>
              <button
                type="button"
                className={`wxl-reader-tool${full ? ' is-active' : ''}`}
                onClick={toggleFull}
                aria-label={full ? '退出全屏阅读' : '全屏阅读'}
                aria-pressed={full}
              >
                <IconFullscreenOutlineRegular size={18} />
              </button>
            </div>
          ) : (
          <div className="wxl-reader-head">
            <button
              className={`wxl-reader-tool${tocCollapsed ? '' : ' is-active'}`}
              type="button"
              onClick={toggleToc}
              aria-label={tocCollapsed ? '显示目录' : '隐藏目录'}
              aria-pressed={!tocCollapsed}
              title={tocCollapsed ? '显示目录（快捷键 [）' : '隐藏目录（快捷键 [）'}
            >
              <IconFolderOpenOutlineRegular size={13} />
            </button>
            <button className="wxl-reader-tool" type="button" onClick={() => jump(-1)} disabled={current <= 0} aria-label="上一章" title="上一章 Alt+←">
              <IconChevronRightOutlineRegular size={13} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <div className="wxl-reader-head-copy">
              <strong>{book.name}</strong>
              <span>{chapter ? `${chapter.title || chapter.name} · ${current + 1} / ${chapters.length}` : '选择章节开始阅读'}</span>
            </div>
            <div className="wxl-read-settings" ref={settingsRef}>
              <button
                className={`wxl-reader-tool${settingsOpen ? ' is-active' : ''}`}
                type="button"
                onClick={() => setSettingsOpen((value) => !value)}
                aria-label="阅读设置"
                aria-expanded={settingsOpen}
                title="字体、字号、行距、页宽和背景"
              >
                <span className="wxl-reader-aa">Aa</span>
                <span>{prefs.fontSize}</span>
              </button>
              {settingsOpen && (
                <div className="wxl-read-settings-panel" role="dialog" aria-label="阅读设置">
                  <div className="wxl-read-settings-title">
                    <strong>阅读设置</strong>
                    <span>自动保存</span>
                  </div>
                  <label className="wxl-read-setting-row">
                    <span>字体</span>
                    <select
                      className="wxl-select"
                      value={prefs.fontKey}
                      onChange={(event) => setPrefs((value) => ({ ...value, fontKey: event.target.value as ReadingFontKey }))}
                      aria-label="正文字体"
                    >
                      {READING_FONTS.map((font) => <option key={font.key} value={font.key}>{font.label}</option>)}
                    </select>
                  </label>
                  <div className="wxl-read-setting-row">
                    <span>背景</span>
                    <div className="wxl-read-surfaces" role="radiogroup" aria-label="阅读背景">
                      {READING_BACKGROUNDS.map((item) => (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={prefs.background === item.key}
                          className={`wxl-read-surface is-${item.key}`}
                          key={item.key}
                          onClick={() => setPrefs((value) => ({ ...value, background: item.key }))}
                          title={item.label}
                        >
                          <span aria-hidden="true" />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="wxl-read-setting-row">
                    <span>字号</span>
                    <output>{prefs.fontSize}px</output>
                    <input
                      type="range"
                      min={READING_SIZE_MIN}
                      max={READING_SIZE_MAX}
                      step="1"
                      value={prefs.fontSize}
                      onChange={(event) => setPrefs((value) => ({ ...value, fontSize: clampNumber(event.target.value, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) }))}
                      aria-label="正文字号"
                    />
                  </label>
                  <label className="wxl-read-setting-row">
                    <span>行距</span>
                    <output>{prefs.lineHeight.toFixed(2)}</output>
                    <input
                      type="range"
                      min={READING_LEADING_MIN}
                      max={READING_LEADING_MAX}
                      step="0.02"
                      value={prefs.lineHeight}
                      onChange={(event) => setPrefs((value) => ({ ...value, lineHeight: clampNumber(event.target.value, READING_LEADING_MIN, READING_LEADING_MAX, value.lineHeight, 0.02) }))}
                      aria-label="正文行距"
                    />
                  </label>
                  <label className="wxl-read-setting-row">
                    <span>页宽</span>
                    <output>{prefs.pageWidth}px</output>
                    <input
                      type="range"
                      min={READING_PAGE_WIDTH_MIN}
                      max={READING_PAGE_WIDTH_MAX}
                      step="20"
                      value={prefs.pageWidth}
                      onChange={(event) => setPrefs((value) => ({ ...value, pageWidth: clampNumber(event.target.value, READING_PAGE_WIDTH_MIN, READING_PAGE_WIDTH_MAX, value.pageWidth) }))}
                      aria-label="阅读页面宽度"
                    />
                  </label>
                  <p className="wxl-read-settings-hint">Alt + ←/→ 翻章，[ 收放目录，] 收放阅读信息。</p>
                </div>
              )}
            </div>
            <button
              className={`wxl-reader-tool${infoOpen ? ' is-active' : ''}`}
              type="button"
              onClick={() => setInfoOpen((value) => !value)}
              aria-label={infoOpen ? '隐藏阅读信息' : '显示阅读信息'}
              aria-pressed={infoOpen}
              title="章内导航与阅读信息 ]"
            >
              <IconEyeOutlineRegular size={13} />
            </button>
            <button
              className={`wxl-reader-tool${focusMode ? ' is-active' : ''}`}
              type="button"
              onClick={() => setFocusMode((value) => !value)}
              aria-label={focusMode ? '退出专注阅读' : '专注阅读'}
              aria-pressed={focusMode}
              title={focusMode ? '退出专注阅读' : '专注阅读'}
            >
              <IconFullscreenOutlineRegular size={13} />
            </button>
            <button className="wxl-reader-tool" type="button" onClick={() => jump(1)} disabled={current < 0 || current >= chapters.length - 1} aria-label="下一章" title="下一章 Alt+→">
              <IconChevronRightOutlineRegular size={13} />
            </button>
          </div>
          )}
          <div
            className="wxl-read-progress"
            role="progressbar"
            aria-label="本章阅读进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={scrollPct}
          >
            <span style={{ width: `${scrollPct}%` }} />
          </div>
          <div
            className="wxl-reader-scroll"
            ref={readerScrollRef}
            onScroll={handleReaderScroll}
            onClick={phone ? handleReaderTap : undefined}
            onPointerDown={phone ? handleReaderPointerDown : undefined}
          >
            {contentPhase === 'loading' && <Skeleton rows={14} />}
            {contentPhase === 'failed' && <ErrorState title="正文读取失败" copy={error} onRetry={() => void openChapter(current)} />}
            {!chapter && contentPhase === 'idle' && <EmptyState title="选择一章开始阅读" copy="阅读室只显示“定稿”目录中的发布版本，不混入草稿。" />}
            {chapter && contentPhase === 'ready' && (
              <article
                className="wxl-paper"
                ref={paperRef}
                style={{
                  '--wxl-reading-width': `${prefs.pageWidth}px`,
                  '--wxl-reading-font': readingFontStack(prefs.fontKey),
                  // 壳随包宋体就绪后，「书宋」（--wxl-serif）在纸面上换成它
                  ...(shellFonts.has('song') ? { '--wxl-serif': SHELL_SERIF_STACK } : {}),
                } as CSSProperties}
              >
                <div className="wxl-paper-kicker">
                  <span>{chapter.number > 0 ? `第 ${chapter.number} 章` : '章节'}</span>
                  <span>{formatWords(chapter.words)}</span>
                  <span>约 {readingMinutes(chapter.words)} 分钟</span>
                </div>
                <h1>{chapter.title || chapter.name}</h1>
                {book && (
                  <section className="wxl-chapter-images" aria-label="本章插图" hidden={illustrationCount === 0}>
                    <div className="wxl-chapter-images-head">
                      <strong>本章插图</strong>
                      <em>{illustrationCount} 张 · 点开看原图</em>
                    </div>
                    <ChapterImagesStrip book={book.name} chapter={chapter.path} onCount={setIllustrationCount} />
                  </section>
                )}
                <div className="wxl-prose" style={{ '--wxl-reader-size': `${prefs.fontSize}px`, '--wxl-reader-leading': prefs.lineHeight } as CSSProperties}>
                  <MarkdownText text={stripLeadingMarkdownTitle(content)} labels={WENXUE_MARKDOWN_LABELS} />
                </div>
                <div className="wxl-reader-foot">
                  <button type="button" className="wxl-read-nav" disabled={current <= 0} onClick={() => void openChapter(current - 1)}>
                    {current > 0 ? `上一章：${chapters[current - 1].title}` : '已是第一章'}
                  </button>
                  <button type="button" className="wxl-read-nav" disabled={current < 0 || current >= chapters.length - 1} onClick={() => void openChapter(current + 1)}>
                    {current < chapters.length - 1 ? `下一章：${chapters[current + 1].title}` : '已是最后一章'}
                  </button>
                </div>
              </article>
            )}
          </div>
          {phone ? (
            <div className={`wxl-read-dock${barsHidden ? ' is-hidden' : ''}`}>
              <button type="button" className="wxl-dock-btn" onClick={() => jump(-1)} disabled={current <= 0}>
                <IconChevronLeftOutlineRegular size={16} />
                上一章
              </button>
              <div className="wxl-dock-size" role="group" aria-label="正文字号">
                <button
                  type="button"
                  className="wxl-dock-step"
                  onClick={() => nudgeFont(-1)}
                  disabled={prefs.fontSize <= READING_SIZE_MIN}
                  aria-label="减小字号"
                >
                  A−
                </button>
                <span>{prefs.fontSize}</span>
                <button
                  type="button"
                  className="wxl-dock-step"
                  onClick={() => nudgeFont(1)}
                  disabled={prefs.fontSize >= READING_SIZE_MAX}
                  aria-label="增大字号"
                >
                  A+
                </button>
              </div>
              <button type="button" className="wxl-dock-btn" onClick={() => jump(1)} disabled={current < 0 || current >= chapters.length - 1}>
                下一章
                <IconChevronRightOutlineRegular size={16} />
              </button>
            </div>
          ) : null}
        </section>
        {!phone && (
        <aside className="wxl-read-aside" aria-label="阅读信息">
          <div className="wxl-pane-head"><span className="wxl-pane-title">阅读信息</span></div>
          <div className="wxl-aside-body">
            <section className="wxl-aside-card">
              <h3>作品进度</h3>
              {[
                ['章节', formatNumber(book.chapters)],
                ['定稿', formatNumber(book.finals)],
                ['正文', formatWords(book.words)],
                ['角色卡', formatNumber(book.characters)],
              ].map(([label, value]) => <div className="wxl-aside-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
            </section>
            <section className="wxl-aside-card">
              <h3>当前章节</h3>
              {chapter ? (
                <>
                  <div className="wxl-aside-row"><span>章序</span><strong>{current + 1}/{chapters.length}</strong></div>
                  <div className="wxl-aside-row"><span>字数</span><strong>{formatNumber(chapter.words)}</strong></div>
                  <div className="wxl-aside-row"><span>预计</span><strong>{readingMinutes(chapter.words)} 分</strong></div>
                  <div className="wxl-aside-row"><span>章内</span><strong>{scrollPct}%</strong></div>
                  <div className="wxl-aside-row"><span>全书</span><strong>{bookProgress}%</strong></div>
                </>
              ) : <p className="wxl-aside-note">从目录选择一章。</p>}
            </section>
            <section className="wxl-aside-card">
              <h3>章内导航</h3>
              {headings.length > 0 ? (
                <div className="wxl-read-outline">
                  {headings.map((heading, index) => (
                    <button
                      type="button"
                      key={`${heading.title}:${index}`}
                      style={{ '--wxl-outline-level': heading.level - 1 } as CSSProperties}
                      onClick={() => jumpToHeading(index)}
                      title={heading.title}
                    >
                      {heading.title}
                    </button>
                  ))}
                </div>
              ) : <p className="wxl-aside-note">本章没有小标题，正文连续阅读。</p>}
            </section>
            <section className="wxl-aside-card">
              <h3>当前排版</h3>
              <p className="wxl-aside-note">{fontLabel} · {prefs.fontSize}px · 行距 {prefs.lineHeight.toFixed(2)} · 页宽 {prefs.pageWidth}px</p>
            </section>
            <section className="wxl-aside-card">
              <h3>说明</h3>
              <p className="wxl-aside-note">阅读室只收“定稿”目录。草稿、角色和设定仍在各自工作面中维护。</p>
            </section>
          </div>
        </aside>
        )}
        {phone && sheet ? (
          <ReaderSheet
            kind={sheet}
            book={book}
            rows={filtered}
            chapters={chapters}
            phase={phase}
            error={error}
            query={query}
            onQuery={setQuery}
            current={current}
            chapter={chapter}
            headings={headings}
            scrollPct={scrollPct}
            bookProgress={bookProgress}
            prefs={prefs}
            onPrefs={setPrefs}
            onPick={(index: number) => {
              void openChapter(index)
              closeSheet()
            }}
            onOutline={(index: number) => {
              closeSheet()
              jumpToHeading(index)
            }}
            onShelf={leaveReader}
            onClose={closeSheet}
          />
        ) : null}
      </div>
    )
  }

  // 手机阅读器的底部浮层：目录（章节 / 本章小节 + 回书架）或阅读设置。占一条历史记录
  // （ReadWorkspace 的 popstate 收尾），系统返回键收浮层。
  function ReaderSheet(props: {
    kind: ReaderSheetKind
    book: Book
    rows: Chapter[]
    chapters: Chapter[]
    phase: LoadPhase
    error: string
    query: string
    onQuery: (value: string) => void
    current: number
    chapter: Chapter | null
    headings: Array<{ level: number; title: string }>
    scrollPct: number
    bookProgress: number
    prefs: ReadingPrefs
    onPrefs: (update: (value: ReadingPrefs) => ReadingPrefs) => void
    onPick: (index: number) => void
    onOutline: (index: number) => void
    onShelf: () => void
    onClose: () => void
  }) {
    const { prefs, onPrefs } = props
    const [segment, setSegment] = useState<'chapters' | 'outline'>('chapters')
    const bodyRef = useRef<HTMLDivElement>(null)
    // 设置浮层打开时把壳随包字体都加载好：字体分组靠像素比对，楷体没加载前画不出自己的字形
    useShellFonts(['song', 'kai'])

    useEffect(() => {
      // 打开目录时把当前章滚到眼前
      bodyRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'center' })
    }, [props.kind, segment])

    const patch = (change: Partial<ReadingPrefs>) => onPrefs((value) => ({ ...value, ...change }))
    const nudgeSize = (delta: number) =>
      onPrefs((value) => ({ ...value, fontSize: clampNumber(value.fontSize + delta, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) }))
    // 每组同一副字形只给一个选项；当前字体所在的那组用当前字体的名字
    const fontChips = readingFontGroups()
      .filter((group) => group.length > 0)
      .map((group) => (group.includes(prefs.fontKey) ? prefs.fontKey : group[0]))
    const showFonts = fontChips.length > 1

    if (props.kind === 'toc') {
      const outline = segment === 'outline' && !!props.chapter && props.headings.length > 0
      return (
        <div className="wxl-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) props.onClose() }}>
          <div className="wxl-sheet-scrim" onClick={props.onClose} />
          <div className="wxl-sheet" role="dialog" aria-modal="true" aria-label="目录">
            <div className="wxl-sheet-grab" aria-hidden="true" />
            <div className="wxl-sheet-head">
              <div>
                <strong>{props.book.name}</strong>
                <span>{props.chapters.length} 章 · 全书 {props.bookProgress}%</span>
              </div>
              <button type="button" className="wxl-sheet-tool" onClick={props.onShelf}>
                <IconFolderOpenOutlineRegular size={16} />
                书架
              </button>
              <button type="button" className="wxl-sheet-tool" onClick={props.onClose} aria-label="收起目录">
                <IconCloseOutlineRegular size={18} />
              </button>
            </div>
            <div className="wxl-sheet-tools">
              <Input
                className="wxl-search"
                value={props.query}
                onChange={(event) => props.onQuery(event.target.value)}
                placeholder="筛选章节"
                aria-label="筛选章节"
                icon={<IconSearchOutlineRegular size={13} />}
              />
            </div>
            {props.chapter && props.headings.length > 0 ? (
              <div className="wxl-sheet-seg" role="tablist" aria-label="目录类型">
                <button type="button" role="tab" aria-selected={!outline} onClick={() => setSegment('chapters')}>章节 {props.rows.length}</button>
                <button type="button" role="tab" aria-selected={outline} onClick={() => setSegment('outline')}>本章小节 {props.headings.length}</button>
              </div>
            ) : null}
            <div className="wxl-sheet-body" ref={bodyRef}>
              {outline ? (
                <div className="wxl-read-outline">
                  {props.headings.map((heading, index) => (
                    <button
                      type="button"
                      key={`${heading.title}:${index}`}
                      style={{ '--wxl-outline-level': heading.level - 1 } as CSSProperties}
                      onClick={() => props.onOutline(index)}
                    >
                      {heading.title}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  {props.phase === 'loading' && <Skeleton rows={8} />}
                  {props.phase === 'failed' && <ErrorState title="章节读取失败" copy={props.error} />}
                  {props.phase === 'ready' && props.chapters.length === 0 && <EmptyState title="还没有定稿" copy="把发布稿放进“定稿”目录，或让文学会话用 wenxue_final_write 入库。" />}
                  {props.phase === 'ready' && props.rows.length === 0 && props.chapters.length > 0 && <EmptyState title="没有匹配的章节" copy="换个关键词，或清空筛选。" />}
                  <div className="wxl-chapter-list">
                    {props.rows.map((row) => {
                      const index = props.chapters.indexOf(row)
                      return (
                        <button
                          type="button"
                          className={`wxl-list-button${index === props.current ? ' is-active' : ''}`}
                          key={row.path}
                          onClick={() => props.onPick(index)}
                        >
                          <span className="wxl-list-index">{row.number > 0 ? String(row.number).padStart(2, '0') : '—'}</span>
                          <span className="wxl-list-copy">
                            <span className="wxl-list-title">{row.title || row.name}</span>
                            <span className="wxl-list-meta"><span>{formatWords(row.words)}</span><span>约 {readingMinutes(row.words)} 分钟</span></span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="wxl-sheet-layer" onClick={(event) => { if (event.target === event.currentTarget) props.onClose() }}>
        <div className="wxl-sheet-scrim" onClick={props.onClose} />
        <div className="wxl-sheet" role="dialog" aria-modal="true" aria-label="阅读设置">
          <div className="wxl-sheet-grab" aria-hidden="true" />
          <div className="wxl-sheet-head">
            <div>
              <strong>阅读设置</strong>
              <span>自动保存</span>
            </div>
            <button type="button" className="wxl-sheet-tool" onClick={props.onClose} aria-label="收起阅读设置">
              <IconCloseOutlineRegular size={18} />
            </button>
          </div>
          <div className="wxl-sheet-body">
            {showFonts ? (
              <div className="wxl-sheet-row">
                <span className="wxl-sheet-label">字体</span>
                <div className="wxl-chips" role="radiogroup" aria-label="正文字体">
                  {fontChips.map((key) => (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={prefs.fontKey === key}
                      className="wxl-chip"
                      key={key}
                      onClick={() => patch({ fontKey: key })}
                    >
                      {READING_FONTS.find((font) => font.key === key)?.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="wxl-sheet-row">
              <span className="wxl-sheet-label">背景</span>
              <div className="wxl-chips" role="radiogroup" aria-label="阅读背景">
                {READING_BACKGROUNDS.map((item) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={prefs.background === item.key}
                    className={`wxl-chip is-surface-${item.key}`}
                    key={item.key}
                    onClick={() => patch({ background: item.key })}
                  >
                    <span className="wxl-chip-swatch" aria-hidden="true" />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="wxl-sheet-row">
              <span className="wxl-sheet-label">字号</span>
              <button type="button" className="wxl-step" onClick={() => nudgeSize(-1)} disabled={prefs.fontSize <= READING_SIZE_MIN} aria-label="减小字号">A−</button>
              <input
                type="range"
                min={READING_SIZE_MIN}
                max={READING_SIZE_MAX}
                step="1"
                value={prefs.fontSize}
                onChange={(event) => patch({ fontSize: clampNumber(event.target.value, READING_SIZE_MIN, READING_SIZE_MAX, prefs.fontSize) })}
                aria-label="正文字号"
              />
              <button type="button" className="wxl-step" onClick={() => nudgeSize(1)} disabled={prefs.fontSize >= READING_SIZE_MAX} aria-label="增大字号">A+</button>
              <output>{prefs.fontSize}px</output>
            </div>
            <div className="wxl-sheet-row">
              <span className="wxl-sheet-label">行距</span>
              <input
                type="range"
                min={READING_LEADING_MIN}
                max={READING_LEADING_MAX}
                step="0.02"
                value={prefs.lineHeight}
                onChange={(event) => patch({ lineHeight: clampNumber(event.target.value, READING_LEADING_MIN, READING_LEADING_MAX, prefs.lineHeight, 0.02) })}
                aria-label="正文行距"
              />
              <output>{prefs.lineHeight.toFixed(2)}</output>
            </div>
            <div className="wxl-sheet-row">
              <span className="wxl-sheet-label">进度</span>
              <span className="wxl-sheet-note">
                本章 {props.scrollPct}%{props.chapter ? ` · ${props.current + 1}/${props.chapters.length} 章` : ''} · 全书 {props.bookProgress}%
              </span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  interface PortraitProfile {
    name: string
    gender?: string
    age?: string
    appearance?: string
    figure?: string
    personality?: string
    tags?: string[]
  }

  function CharacterPortrait({
    mode,
    id,
    name,
    book,
    characterPath,
    profile,
    canSave,
  }: {
    mode: CharacterMode
    id?: string
    name: string
    book?: string
    characterPath?: string
    profile: PortraitProfile
    canSave: boolean
  }) {
    const [src, setSrc] = useState('')
    const [generated, setGenerated] = useState(false)
    const [generating, setGenerating] = useState(false)
    const [saving, setSaving] = useState(false)
    const [savedPath, setSavedPath] = useState('')
    const [error, setError] = useState('')
    const abortRef = useRef<AbortController | null>(null)

    useEffect(() => {
      let alive = true
      abortRef.current?.abort()
      setGenerating(false)
      setSrc('')
      setGenerated(false)
      setSavedPath('')
      setError('')
      if (!name) return () => { alive = false }
      if (mode === 'library' && id) {
        api<{ url: string }>(`/portrait?id=${encodeURIComponent(id)}`)
          .then((payload) => { if (alive) setSrc(payload.url || '') })
          .catch(() => { if (alive) setSrc('') })
      } else if (mode === 'book' && book && characterPath) {
        const params = new URLSearchParams({ book, character: characterPath })
        api<{ url: string; path: string }>(`/book-portrait?${params.toString()}`)
          .then((payload) => {
            if (!alive) return
            setSrc(payload.url || '')
            setSavedPath(payload.path || '')
          })
          .catch(() => { if (alive) setSrc('') })
      }
      return () => { alive = false }
    }, [mode, id, book, characterPath, name])

    useEffect(() => () => abortRef.current?.abort(), [])

    const generate = async () => {
      const controller = new AbortController()
      abortRef.current?.abort()
      abortRef.current = controller
      setGenerating(true)
      setError('')
      try {
        const payload = await api<{ url: string }>('/portrait/generate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            source: mode,
            id: id || '',
            book: book || '',
            characterPath: characterPath || '',
            profile,
          }),
          signal: controller.signal,
        })
        setSrc(payload.url || '')
        setGenerated(true)
        setSavedPath('')
      } catch (reason) {
        if ((reason as any)?.name !== 'AbortError') setError(messageOf(reason))
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
          setGenerating(false)
        }
      }
    }

    const save = async () => {
      if (!src || !book || !characterPath) return
      setSaving(true)
      setError('')
      try {
        const payload = await api<{ path: string }>('/book-portrait/save', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ book, characterPath, dataUrl: src }),
        })
        setSavedPath(payload.path || '')
        setGenerated(false)
      } catch (reason) {
        setError(messageOf(reason))
      } finally {
        setSaving(false)
      }
    }

    return (
      <div className="wxl-portrait-stack">
        <div className={`wxl-portrait${generating ? ' is-generating' : ''}`}>
          {src ? <img src={src} alt={`${name}的立绘`} /> : initials(name)}
          {generating && (
            <span className="wxl-portrait-loading" role="status">
              <IconSparkleRegular size={17} />
              生成中
            </span>
          )}
        </div>
        <div className="wxl-portrait-tools">
          <button
            type="button"
            className="wxl-portrait-button is-primary"
            disabled={generating || saving}
            onClick={() => void generate()}
          >
            <IconSparkleRegular size={11} />
            {generating ? '生成中' : 'AI 生成剧照'}
          </button>
          {generating && (
            <button type="button" className="wxl-portrait-button" onClick={() => abortRef.current?.abort()}>
              取消
            </button>
          )}
          {!generating && generated && canSave && (
            <button type="button" className="wxl-portrait-button" disabled={saving} onClick={() => void save()}>
              {saving ? '保存中' : '保存到本书'}
            </button>
          )}
        </div>
        {generating && <div className="wxl-portrait-note">本地模型通常需要 15–40 秒</div>}
        {!generating && generated && !canSave && <div className="wxl-portrait-note">只读预览，不写回共用角色库</div>}
        {!generating && savedPath && <div className="wxl-portrait-note" title={savedPath}>已保存 · {savedPath.split('/').pop()}</div>}
        {error && <div className="wxl-portrait-error" role="alert">{error}</div>}
      </div>
    )
  }

  function SharedCharacterDetail({ item, phase, error, onRetry }: {
    item: CharacterItem | null
    phase: LoadPhase
    error: string
    onRetry: () => void
  }) {
    if (phase === 'loading') return <Skeleton rows={12} />
    if (phase === 'failed') return <ErrorState title="角色详情读取失败" copy={error} onRetry={onRetry} />
    if (!item) return <EmptyState title="选择一个角色" copy="从左侧角色索引选择角色，查看档案、关系与台词样例。" />
    const sections = [
      ['背景', item.background],
      ['性格', item.personality],
      ['外貌', item.appearance],
      ['体型', item.figure],
      ['动机', item.motivation],
      ['人物弧线', item.arc],
      ['当前状态', statusLabel(item.status)],
      ['备注', item.notes],
    ].filter(([, value]) => String(value || '').trim())
    return (
      <div className="wxl-character-detail">
        <div className="wxl-character-hero">
          <CharacterPortrait
            mode="library"
            id={item.id}
            name={item.name}
            profile={{
              name: item.name,
              gender: item.gender,
              age: item.age,
              appearance: item.appearance,
              figure: item.figure,
              personality: item.personality,
              tags: item.tags,
            }}
            canSave={false}
          />
          <div className="wxl-character-main">
            <div className="wxl-feature-kicker">CHARACTER DOSSIER · {kindLabel(item.kind)}</div>
            <h1>{item.name}</h1>
            <div className="wxl-document-meta">
              <span>{roleLabel(item.roleType)}</span>
              <span>{item.gender || '性别未记'}</span>
              <span>{item.age || '年龄未记'}</span>
              <span>{statusLabel(item.status)}</span>
            </div>
            <div className="wxl-tag-row">
              {(item.tags || []).map((tag) => <span className="wxl-tag" key={tag}>{tag}</span>)}
            </div>
            <p className="wxl-summary">{item.background || item.personality || '这份角色档案还没有摘要。'}</p>
          </div>
        </div>
        {sections.length > 0 && (
          <div className="wxl-character-sections">
            {sections.map(([label, value]) => (
              <section className="wxl-character-section" key={label}>
                <h2>{label}</h2>
                <p>{value}</p>
              </section>
            ))}
          </div>
        )}
        {item.dialogueSamples && item.dialogueSamples.length > 0 && (
          <section className="wxl-character-section" style={{ marginTop: 8 }}>
            <h2>台词样例</h2>
            <p>{item.dialogueSamples.map((line) => `“${line}”`).join('\n')}</p>
          </section>
        )}
        <div className="wxl-readonly">
          <IconCheckCircleOutlineRegular size={13} />
          <span>Gaea 角色库在 V5 只读。写入仍由 V4 角色面板维护；本书角色卡走文学会话的 wenxue_character_* 工具。</span>
        </div>
      </div>
    )
  }

  function RelationshipGraphOverlay({
    bookName,
    character,
    onClose,
    onOpenCharacter,
  }: {
    bookName: string
    character: BookCharacter
    onClose: () => void
    onOpenCharacter: (path: string) => void
  }) {
    const [nodes, setNodes] = useState<RelationshipNode[]>([])
    const [edges, setEdges] = useState<RelationshipEdge[]>([])
    const [phase, setPhase] = useState<LoadPhase>('loading')
    const [error, setError] = useState('')

    const load = useCallback(async () => {
      setPhase('loading')
      setError('')
      try {
        const params = new URLSearchParams({ book: bookName, path: character.path })
        const payload = await api<{ nodes: RelationshipNode[] | null; edges: RelationshipEdge[] | null }>(`/book-relationship-graph?${params.toString()}`)
        setNodes(payload.nodes || [])
        setEdges(payload.edges || [])
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [bookName, character.path])

    useEffect(() => { void load() }, [load])
    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') onClose()
      }
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose])

    const layout = useMemo(() => {
      const center = nodes.find((node) => node.center) || nodes[0]
      const related = nodes.filter((node) => node.path !== center?.path)
      const positions = new Map<string, { x: number; y: number }>()
      if (center) positions.set(center.path, { x: 450, y: 280 })
      if (related.length > 0) {
        if (related.length === 2) {
          const angles = [(-Math.PI * 2) / 3, Math.PI / 6]
          angles.forEach((angle, index) => {
            positions.set(related[index].path, {
              x: 450 + Math.cos(angle) * 205,
              y: 280 + Math.sin(angle) * (205 * 0.82),
            })
          })
        } else {
          const rings = related.length <= 8
            ? [{ count: related.length, radius: 205, offset: -Math.PI / 2 }]
            : [
                { count: Math.min(5, related.length), radius: 132, offset: -Math.PI / 2 },
                { count: related.length - Math.min(5, related.length), radius: 228, offset: -Math.PI / 2 + Math.PI / 12 },
              ]
          let index = 0
          for (const ring of rings) {
            for (let i = 0; i < ring.count; i += 1) {
              const angle = ring.offset + (Math.PI * 2 * i) / Math.max(1, ring.count)
              positions.set(related[index].path, {
                x: 450 + Math.cos(angle) * ring.radius,
                y: 280 + Math.sin(angle) * (ring.radius * 0.82),
              })
              index += 1
            }
          }
        }
      }
      return { center, related, positions }
    }, [nodes])

    const edgeLines = edges.flatMap((edge, index) => {
      const source = layout.positions.get(edge.source)
      const target = layout.positions.get(edge.target)
      if (!source || !target) return []
      const direct = layout.center && (edge.source === layout.center.path || edge.target === layout.center.path)
      return [{ ...edge, source, target, direct, key: `${edge.source}:${edge.target}:${index}` }]
    })

    return (
      <div className="wxl-relationship-overlay" role="dialog" aria-modal="true" aria-label={`${character.name}的关系谱`}>
        <div className="wxl-relationship-sheet">
          <header className="wxl-relationship-head">
            <IconShareOutlineRegular size={17} />
            <div className="wxl-relationship-head-copy">
              <strong>关系谱 · {character.name}</strong>
              <span>{phase === 'ready' ? `${layout.related.length} 个直接关联角色` : '本书角色关系拓扑'}</span>
            </div>
            <button type="button" className="wxl-relationship-close" onClick={onClose} aria-label="关闭关系谱">×</button>
          </header>
          <div className="wxl-relationship-body">
            <div className="wxl-relationship-canvas">
              {phase === 'ready' && nodes.length > 0 && (
                <>
                  <svg className="wxl-relationship-svg" viewBox="0 0 900 560" preserveAspectRatio="none" aria-hidden="true">
                    {edgeLines.map((edge) => (
                      <line
                        key={edge.key}
                        className={`wxl-relationship-edge${edge.direct ? '' : ' is-secondary'}`}
                        x1={edge.source.x}
                        y1={edge.source.y}
                        x2={edge.target.x}
                        y2={edge.target.y}
                      />
                    ))}
                  </svg>
                  <span className="wxl-relationship-caption">本书角色 · 一跳关系</span>
                  {nodes.map((node) => {
                    const point = layout.positions.get(node.path)
                    if (!point) return null
                    return (
                      <button
                        type="button"
                        className={`wxl-relationship-node${node.center ? ' is-center' : ''}${!node.center && layout.related.length > 8 ? ' is-dense' : ''}`}
                        key={node.path}
                        style={{ left: `${(point.x / 900) * 100}%`, top: `${(point.y / 560) * 100}%` }}
                        onClick={() => { if (!node.center) onOpenCharacter(node.path) }}
                        title={node.center ? `${node.name}，当前角色` : `${node.name}${node.relation ? `：${node.relation}` : ''}`}
                      >
                        <span className="wxl-relationship-node-name">{node.name}</span>
                        <span className="wxl-relationship-node-meta">{node.center ? '当前角色' : `关系 ${node.degree}`}</span>
                      </button>
                    )
                  })}
                </>
              )}
              {phase === 'loading' && <Skeleton rows={7} />}
              {phase === 'failed' && <ErrorState title="关系谱读取失败" copy={error} onRetry={() => void load()} />}
              {phase === 'ready' && nodes.length === 0 && (
                <div className="wxl-relationship-empty">
                  <IconShareOutlineRegular size={22} />
                  <strong>还没有可连线的角色</strong>
                  <p>在这张角色卡的“关系”小节写下「角色名：关系说明」，即可生成拓扑图。</p>
                </div>
              )}
            </div>
            <aside className="wxl-relationship-inspector" aria-label="关系谱图例">
              <h3>关联角色</h3>
              {phase === 'ready' && layout.related.length > 0 && (
                <div className="wxl-relationship-list">
                  {layout.related.map((node) => (
                    <button
                      type="button"
                      className="wxl-relationship-item"
                      key={node.path}
                      onClick={() => onOpenCharacter(node.path)}
                    >
                      <strong>{node.name} · {node.degree} 条关系</strong>
                      <span>{node.relation || node.excerpt || '角色卡之间已建立关联'}</span>
                    </button>
                  ))}
                </div>
              )}
              {phase === 'ready' && layout.related.length === 0 && (
                <p className="wxl-aside-note">当前角色卡尚未记录有名称的关联角色。</p>
              )}
              <h3>连线说明</h3>
              <p className="wxl-aside-note">实线为当前角色的直接关联，虚线为关联角色之间的补充关系。点击任一角色可切换档案。</p>
            </aside>
          </div>
        </div>
      </div>
    )
  }

  function BookCharacterDetail({ book, item, content, phase, error, onRetry, onOpenRelationships }: {
    book: Book | null
    item: BookCharacter | null
    content: string
    phase: LoadPhase
    error: string
    onRetry: () => void
    onOpenRelationships: () => void
  }) {
    const parsed = useMemo(
      () => parseBookCharacter(content, item?.name || '角色卡'),
      [content, item?.path, item?.name],
    )
    const portraitProfile = useMemo(() => bookCharacterPortraitProfile(parsed), [parsed])
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    useEffect(() => { setExpanded(new Set()) }, [item?.path, content])
    if (!item) return <EmptyState title="选择一个本书角色" copy="本书角色卡位于书目录的“角色”文件夹。" />
    if (phase === 'loading') return <Skeleton rows={12} />
    if (phase === 'failed') return <ErrorState title="角色卡读取失败" copy={error} onRetry={onRetry} />
    const setting = parsed.sections.find((section) => section.title === '设定')?.lines[0]
    const summary = parsed.intro || setting || '这份角色档案还没有摘要。'
    const flip = (title: string) => {
      setExpanded((current) => {
        const next = new Set(current)
        if (next.has(title)) next.delete(title)
        else next.add(title)
        return next
      })
    }
    return (
      <div className="wxl-character-detail">
        <div className="wxl-character-hero">
          <CharacterPortrait
            mode="book"
            name={parsed.name || item.name}
            book={book?.name}
            characterPath={item.path}
            profile={portraitProfile}
            canSave={Boolean(book)}
          />
          <div className="wxl-character-main">
            <div className="wxl-feature-kicker">BOOK CHARACTER · 本书角色</div>
            <h1>{parsed.name || item.name}</h1>
            <div className="wxl-document-meta">
              <span>{formatWords(item.words)}</span>
              <span>{formatDate(item.modTime)}</span>
              <span>{parsed.sections.length} 个档案小节</span>
            </div>
            <button type="button" className="wxl-relationship-trigger" onClick={onOpenRelationships} aria-haspopup="dialog">
              <IconShareOutlineRegular size={12} />
              关系谱
            </button>
            <div className="wxl-tag-row">
              <span className="wxl-tag">本书角色</span>
              <span className="wxl-tag neutral">本地角色卡</span>
              {parsed.sections.slice(0, 4).map((section) => <span className="wxl-tag neutral" key={section.title}>{section.title}</span>)}
            </div>
            <p className="wxl-summary">{cleanExcerpt(summary)}</p>
          </div>
        </div>
        {parsed.sections.length > 0 && (
          <div className="wxl-character-sections">
            {parsed.sections.map((section) => {
              const open = expanded.has(section.title)
              const textLength = section.lines.join('').length
              return (
                <section className="wxl-character-section" key={section.title}>
                  <h2>{section.title}</h2>
                  <div className={`wxl-character-section-copy${open ? ' is-expanded' : ''}`}>
                    {section.lines.length > 0
                      ? section.lines.map((line, index) => <p key={index}><NarrativeInline text={line} /></p>)
                      : <p>这一节尚未填写。</p>}
                  </div>
                  {textLength > 120 && (
                    <button type="button" className="wxl-character-section-toggle" onClick={() => flip(section.title)}>
                      {open ? '收起本节' : '展开本节'}
                    </button>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  function CharactersWorkspace({ book, refreshKey }: { book: Book | null; refreshKey: number }) {
    const [mode, setMode] = useState<CharacterMode>('library')
    const [query, setQuery] = useState('')
    const [kind, setKind] = useState('')
    const [items, setItems] = useState<CharacterItem[]>([])
    const [total, setTotal] = useState(0)
    const [phase, setPhase] = useState<LoadPhase>('loading')
    const [error, setError] = useState('')
    const [selectedId, setSelectedId] = useState('')
    const [detail, setDetail] = useState<CharacterItem | null>(null)
    const [detailPhase, setDetailPhase] = useState<LoadPhase>('idle')
    const [detailNonce, setDetailNonce] = useState(0)
    const [bookCards, setBookCards] = useState<BookCharacter[]>([])
    const [selectedPath, setSelectedPath] = useState('')
    const [bookContent, setBookContent] = useState('')
    const [bookPhase, setBookPhase] = useState<LoadPhase>('idle')
    const [relationshipOpen, setRelationshipOpen] = useState(false)

    const loadLibrary = useCallback(async () => {
      setPhase('loading')
      setError('')
      try {
        const params = new URLSearchParams({ query, kind, limit: '50', offset: '0' })
        const payload = await api<{ characters: CharacterItem[] | null; total: number }>(`/characters?${params.toString()}`)
        const rows = payload.characters || []
        setItems(rows)
        setTotal(payload.total || rows.length)
        setSelectedId((current) => rows.some((row) => row.id === current) ? current : (rows[0]?.id || ''))
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [query, kind])

    const loadBookCards = useCallback(async () => {
      if (!book) { setBookCards([]); setPhase('idle'); return }
      setPhase('loading')
      setError('')
      try {
        const payload = await api<{ cards: BookCharacter[] | null }>(`/book-characters?book=${encodeURIComponent(book.name)}`)
        const rows = payload.cards || []
        setBookCards(rows)
        setSelectedPath((current) => rows.some((row) => row.path === current) ? current : (rows[0]?.path || ''))
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [book?.name])

    useEffect(() => {
      if (mode === 'library') {
        const timer = window.setTimeout(() => void loadLibrary(), query.trim() ? 220 : 0)
        return () => window.clearTimeout(timer)
      }
      void loadBookCards()
    }, [mode, loadLibrary, loadBookCards, refreshKey])

    useEffect(() => {
      if (mode !== 'library' || !selectedId) { setDetail(null); setDetailPhase('idle'); return }
      let alive = true
      setDetailPhase('loading')
      api<{ character: CharacterItem }>(`/character?id=${encodeURIComponent(selectedId)}`)
        .then((payload) => {
          if (!alive) return
          setDetail(payload.character)
          setDetailPhase('ready')
        })
        .catch((reason) => {
          if (!alive) return
          setError(messageOf(reason))
          setDetailPhase('failed')
        })
      return () => { alive = false }
    }, [mode, selectedId, detailNonce])

    const openBookCard = async (row: BookCharacter) => {
      if (!book) return
      setSelectedPath(row.path)
      setBookPhase('loading')
      setError('')
      try {
        const payload = await api<{ content: string }>(`/book-character?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(row.path)}`)
        setBookContent(payload.content || '')
        setBookPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setBookPhase('failed')
      }
    }

    useEffect(() => {
      if (mode === 'book' && selectedPath) {
        const row = bookCards.find((item) => item.path === selectedPath)
        if (row) void openBookCard(row)
      }
    }, [mode, selectedPath, bookCards.length])

    useEffect(() => {
      setRelationshipOpen(false)
    }, [mode, selectedPath])

    const activeBookCard = bookCards.find((item) => item.path === selectedPath) || null

    return (
      <div className="wxl-character-workspace">
        <aside className="wxl-list-pane" aria-label={mode === 'library' ? 'Gaea 角色库索引' : '本书角色卡索引'}>
          <div className="wxl-pane-head">
            <span className="wxl-pane-title">{mode === 'library' ? 'Gaea 角色库' : '本书角色卡'}</span>
            <span className="wxl-count">{mode === 'library' ? total : bookCards.length}</span>
          </div>
          <div className="wxl-mode-tabs" role="tablist" aria-label="角色来源">
            <button type="button" role="tab" className="wxl-mode-tab" aria-selected={mode === 'library'} onClick={() => setMode('library')}>共用角色库</button>
            <button type="button" role="tab" className="wxl-mode-tab" aria-selected={mode === 'book'} onClick={() => setMode('book')}>本书角色</button>
          </div>
          <div className="wxl-tools">
            {mode === 'library' ? (
              <>
                <Input
                  className="wxl-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索名称、标签、性格"
                  aria-label="搜索角色库"
                  icon={<IconSearchOutlineRegular size={13} />}
                />
                <div style={{ marginTop: 6 }}>
                  <select className="wxl-select" value={kind} onChange={(event) => setKind(event.target.value)} aria-label="角色类型">
                    <option value="">全部类型</option>
                    <option value="assistant">助手</option>
                    <option value="custom">自建</option>
                    <option value="builtin">内置</option>
                  </select>
                </div>
              </>
            ) : (
              <span className="wxl-count">{book ? `《${book.name}》` : '先选择作品'}</span>
            )}
          </div>
          <div className="wxl-scroll">
            {phase === 'loading' && <Skeleton rows={10} />}
            {phase === 'failed' && <ErrorState title="角色读取失败" copy={error} onRetry={() => mode === 'library' ? void loadLibrary() : void loadBookCards()} />}
            {mode === 'library' && phase === 'ready' && (
              <div className="wxl-character-list">
                {items.map((item) => (
                  <button
                    type="button"
                    className={`wxl-list-button${selectedId === item.id ? ' is-active' : ''}`}
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span className="wxl-list-index">{initials(item.name)}</span>
                    <span className="wxl-list-copy">
                      <span className="wxl-list-title">{item.name}</span>
                      <span className="wxl-list-meta">
                        <span>{kindLabel(item.kind)}</span>
                        <span>{roleLabel(item.roleType)}</span>
                        {item.gender && <span>{item.gender}</span>}
                      </span>
                      <span className="wxl-list-excerpt">{item.personality || item.background || '尚未填写角色摘要'}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {mode === 'book' && !book && <EmptyState title="先选择作品" copy="从书架选择一本书后，这里会显示书目录“角色”中的角色卡。" />}
            {mode === 'book' && book && phase === 'ready' && (
              <div className="wxl-character-list">
                {bookCards.map((item) => (
                  <button
                    type="button"
                    className={`wxl-list-button${selectedPath === item.path ? ' is-active' : ''}`}
                    key={item.path}
                    onClick={() => void openBookCard(item)}
                  >
                    <span className="wxl-list-index">{initials(item.name)}</span>
                    <span className="wxl-list-copy">
                      <span className="wxl-list-title">{item.name}</span>
                      <span className="wxl-list-meta"><span>{formatWords(item.words)}</span><span>{formatDate(item.modTime)}</span></span>
                      <span className="wxl-list-excerpt">{cleanExcerpt(item.excerpt) || '暂无摘要'}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {mode === 'book' && book && phase === 'ready' && bookCards.length === 0 && (
              <EmptyState title="本书还没有角色卡" copy="让文学会话用 wenxue_character_write 写卡，或用 wenxue_character_import 从共用库导入。" />
            )}
          </div>
        </aside>
        <section className="wxl-detail-pane" aria-label="角色详情">
          <div className="wxl-pane-head">
            <span className="wxl-pane-title">{mode === 'library' ? '角色档案' : activeBookCard?.name || '角色卡'}</span>
            {mode === 'library' && <span className="wxl-count">只读</span>}
          </div>
          <div className="wxl-scroll">
            {mode === 'library'
              ? <SharedCharacterDetail item={detail} phase={detailPhase} error={error} onRetry={() => setDetailNonce((value) => value + 1)} />
              : <BookCharacterDetail
                  book={book}
                  item={activeBookCard}
                  content={bookContent}
                  phase={bookPhase}
                  error={error}
                  onRetry={() => activeBookCard && void openBookCard(activeBookCard)}
                  onOpenRelationships={() => setRelationshipOpen(true)}
                />}
          </div>
          {mode === 'book' && relationshipOpen && book && activeBookCard && (
            <RelationshipGraphOverlay
              bookName={book.name}
              character={activeBookCard}
              onClose={() => setRelationshipOpen(false)}
              onOpenCharacter={(path) => {
                const row = bookCards.find((card) => card.path === path)
                setRelationshipOpen(false)
                if (row) void openBookCard(row)
              }}
            />
          )}
        </section>
      </div>
    )
  }

  function SettingsWorkspace({ book, refreshKey }: { book: Book | null; refreshKey: number }) {
    const [docs, setDocs] = useState<SettingDoc[]>([])
    const [dir, setDir] = useState('')
    const [phase, setPhase] = useState<LoadPhase>('idle')
    const [error, setError] = useState('')
    const [query, setQuery] = useState('')
    const [selected, setSelected] = useState('')
    const [content, setContent] = useState('')
    const [contentPhase, setContentPhase] = useState<LoadPhase>('idle')
    const renderedMarkdown = useMemo(() => stripLeadingMarkdownTitle(content), [content])

    const load = useCallback(async () => {
      if (!book) { setDocs([]); setPhase('idle'); return }
      setPhase('loading')
      setError('')
      try {
        const payload = await api<{ settings: SettingDoc[] | null; dir: string }>(`/settings?book=${encodeURIComponent(book.name)}`)
        const rows = payload.settings || []
        setDocs(rows)
        setDir(payload.dir || '')
        setSelected((current) => rows.some((row) => row.path === current) ? current : (rows[0]?.path || ''))
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [book?.name])

    useEffect(() => { void load() }, [load, refreshKey])

    const openDoc = async (doc: SettingDoc) => {
      if (!book) return
      setSelected(doc.path)
      setContentPhase('loading')
      setError('')
      try {
        const payload = await api<{ content: string }>(`/setting?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(doc.path)}`)
        setContent(payload.content || '')
        setContentPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setContentPhase('failed')
      }
    }

    useEffect(() => {
      const doc = docs.find((row) => row.path === selected)
      if (doc) void openDoc(doc)
    }, [book?.name, selected, docs])

    if (!book) return <EmptyState title="先选择一部作品" copy="从书架选择作品后，可浏览“设定”“worldview”或“设定集”目录中的故事档案。" />
    const filtered = docs.filter((doc) => !query.trim() || doc.name.toLowerCase().includes(query.trim().toLowerCase()))
    const current = docs.find((doc) => doc.path === selected) || null

    return (
      <div className="wxl-settings-workspace">
        <aside className="wxl-list-pane" aria-label="设定文档目录">
          <div className="wxl-pane-head">
            <span className="wxl-pane-title">故事设定</span>
            <span className="wxl-count">{filtered.length} / {docs.length}</span>
          </div>
          <div className="wxl-tools">
            <Input
              className="wxl-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="筛选设定文档"
              aria-label="筛选设定文档"
              icon={<IconSearchOutlineRegular size={13} />}
            />
          </div>
          <div className="wxl-scroll">
            {phase === 'loading' && <Skeleton rows={8} />}
            {phase === 'failed' && <ErrorState title="设定目录读取失败" copy={error} onRetry={() => void load()} />}
            {phase === 'ready' && docs.length === 0 && <EmptyState title="还没有故事设定" copy="在书目录的“设定”文件夹放入 Markdown 或 TXT 文档，这里会自动出现。" />}
            <div className="wxl-doc-list">
              {filtered.map((doc) => (
                <button
                  type="button"
                  className={`wxl-list-button${selected === doc.path ? ' is-active' : ''}`}
                  key={doc.path}
                  onClick={() => void openDoc(doc)}
                >
                  <span className="wxl-list-index">档</span>
                  <span className="wxl-list-copy">
                    <span className="wxl-list-title">{doc.name}</span>
                    <span className="wxl-list-meta"><span>{formatWords(doc.words)}</span><span>{doc.path}</span></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>
        <section className="wxl-doc-pane" aria-label="设定文档正文">
          <div className="wxl-pane-head">
            <span className="wxl-pane-title">{current?.name || '设定档案'}</span>
            <span className="wxl-count">{dir || '设定'}</span>
          </div>
          <div className="wxl-document-reader">
            {contentPhase === 'loading' && <Skeleton rows={12} />}
            {contentPhase === 'failed' && <ErrorState title="设定读取失败" copy={error} onRetry={() => current && void openDoc(current)} />}
            {!current && contentPhase === 'idle' && <EmptyState title="选择一份设定" copy="世界观、势力、地理、体系与时间线都放在书内设定档案里。" />}
            {current && contentPhase === 'ready' && (
              <article className="wxl-paper">
                <div className="wxl-document-meta">
                  <span>STORY BIBLE</span>
                  <span>{formatWords(current.words)}</span>
                  <span>{current.path}</span>
                </div>
                <h1>{current.name}</h1>
                <div className="wxl-prose" style={{ '--wxl-reader-size': '15px', '--wxl-reader-leading': 1.85 } as CSSProperties}>
                  <MarkdownText text={renderedMarkdown} labels={WENXUE_MARKDOWN_LABELS} />
                </div>
              </article>
            )}
          </div>
        </section>
      </div>
    )
  }

  function LogsWorkspace({ refreshKey }: { refreshKey: number }) {
    const [entries, setEntries] = useState<LogEntry[]>([])
    const [phase, setPhase] = useState<LoadPhase>('loading')
    const [error, setError] = useState('')
    const [tool, setTool] = useState('')
    const [transport, setTransport] = useState('')

    const load = useCallback(async () => {
      setPhase('loading')
      setError('')
      try {
        const params = new URLSearchParams({ limit: '300', tool, transport })
        const payload = await api<{ entries: LogEntry[] | null }>(`/logs?${params.toString()}`)
        setEntries(payload.entries || [])
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [tool, transport])

    useEffect(() => {
      const timer = window.setTimeout(() => void load(), tool.trim() ? 220 : 0)
      return () => window.clearTimeout(timer)
    }, [load, refreshKey])

    const failures = entries.filter((entry) => !entry.ok).length
    const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0

    return (
      <div className="wxl-logs-page">
        <div className="wxl-logs-summary">
          <div className="wxl-log-metric"><span>调用</span><strong>{entries.length}</strong></div>
          <div className="wxl-log-metric"><span>失败</span><strong>{failures}</strong></div>
          <div className="wxl-log-metric"><span>平均耗时</span><strong>{average} ms</strong></div>
        </div>
        <section className="wxl-log-panel" aria-label="文学库调用日志">
          <div className="wxl-library-head" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
            <h2>调用日志</h2>
            <div className="wxl-log-tools" style={{ marginLeft: 'auto', marginBottom: 0 }}>
              <Input
                className="wxl-search"
                value={tool}
                onChange={(event) => setTool(event.target.value)}
                placeholder="按接口过滤，如 GET /api/shelf"
                aria-label="按接口过滤日志"
                icon={<IconSearchOutlineRegular size={13} />}
              />
              <select className="wxl-select" value={transport} onChange={(event) => setTransport(event.target.value)} aria-label="按来源过滤日志">
                <option value="">全部来源</option>
                <option value="http">HTTP</option>
                <option value="mcp">MCP</option>
              </select>
              <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={12} />} onClick={() => void load()}>刷新</Button>
            </div>
          </div>
          {phase === 'loading' && <Skeleton rows={10} />}
          {phase === 'failed' && <ErrorState title="日志读取失败" copy={error} onRetry={() => void load()} />}
          {phase === 'ready' && entries.length === 0 && <EmptyState title="暂无调用记录" copy="执行书架、阅读、角色或设定读取后，这里会出现旁车调用日志。" />}
          {phase === 'ready' && entries.length > 0 && (
            <div className="wxl-log-table-wrap">
              <table className="wxl-log-table">
                <caption className="wxl-sr">文学库调用日志</caption>
                <thead>
                  <tr>
                    <th style={{ width: 62 }}>状态</th>
                    <th style={{ width: 142 }}>时间</th>
                    <th style={{ width: 70 }}>来源</th>
                    <th>接口 / 动作</th>
                    <th style={{ width: 78 }}>耗时</th>
                    <th style={{ width: 210 }}>错误</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => (
                    <tr key={`${entry.ts}:${entry.tool}:${index}`}>
                      <td><span className={`wxl-tag${entry.ok ? '' : ' neutral'}`} style={{ color: entry.ok ? 'var(--wxl-ok)' : 'var(--wxl-danger)' }}>{entry.ok ? '成功' : '失败'}</span></td>
                      <td className="wxl-code">{entry.ts.slice(0, 19).replace('T', ' ')}</td>
                      <td>{entry.transport?.toUpperCase() || '—'}</td>
                      <td><div>{entry.tool}</div>{entry.action && <div className="wxl-code">{entry.action}</div>}</td>
                      <td className="wxl-code">{entry.durMs} ms</td>
                      <td title={entry.err}>{entry.err || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    )
  }

  // ── 私密保护（纯面板层；V4 wenxue_privacy 面板面的 V5 形态。2026-12-15 拍板：PIN 锁与
  // 手机阅读不做、不走旁车——隐藏清单/遮罩开关/匿名化全在浏览器 localStorage，旁车零改动） ──

  const PRIVACY_HIDDEN_KEY = 'gaea.v5.wenxue.privacy.hidden.v1'
  const PRIVACY_MASK_KEY = 'gaea.v5.wenxue.privacy.mask.v1'
  const HOME_PRIVACY_KEY = 'gaea.v5.wenxue.home.privacy.v1'
  // 私密偏好变更的跨实例广播：首页主面板 / 会话右栏文学库可能同时挂着两个
  // WenxuePanel 实例，各自 state——写完 localStorage 后发事件让所有实例重读。
  const WXL_PRIVACY_EVENT = 'gaea.wenxue.privacy'
  // 档位事实源=书籍信息.md 成人等级行（旁车 readAdultLevel 同口径），无限制档才武装失焦遮罩。
  const ADULT_LEVEL_UNRESTRICTED = '深度成人（无限制）'

  function loadPrivacyHidden(): string[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(PRIVACY_HIDDEN_KEY) || '[]')
      if (!Array.isArray(parsed)) return []
      return parsed.filter((row) => typeof row === 'string' && row.trim() !== '').map((row) => row.trim())
    } catch { return [] }
  }

  function savePrivacyHidden(names: string[]): void {
    try { localStorage.setItem(PRIVACY_HIDDEN_KEY, JSON.stringify(names)) } catch { /* 偏好写不进不阻断面板 */ }
    try { window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT)) } catch { /* 广播失败不影响本实例 */ }
  }

  function loadPrivacyMaskOnBlur(): boolean {
    try { return localStorage.getItem(PRIVACY_MASK_KEY) !== '0' } catch { return true } // 缺省/坏值=开（V4 默认口径）
  }

  function savePrivacyMaskOnBlur(on: boolean): void {
    try { localStorage.setItem(PRIVACY_MASK_KEY, on ? '1' : '0') } catch { /* 偏好写不进不阻断面板 */ }
    try { window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT)) } catch { /* 广播失败不影响本实例 */ }
  }

  function loadHomePrivacy(): boolean {
    try { return localStorage.getItem(HOME_PRIVACY_KEY) === '1' } catch { return false }
  }

  function saveHomePrivacy(on: boolean): void {
    try { localStorage.setItem(HOME_PRIVACY_KEY, on ? '1' : '0') } catch { /* 偏好写不进不阻断面板 */ }
    try { window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT)) } catch { /* 广播失败不影响本实例 */ }
  }

  // 失焦自动遮罩：armed=开关开且当前作品为无限制档。window blur / 页签隐藏上罩，点击摘罩
  // （V4 PrivacyMask 同机制，无 PIN 流——PIN 锁经用户拍板不做）；只遮文学库自身，不遮壳层。
  function PrivacyMask({ armed }: { armed: boolean }) {
    const [masked, setMasked] = useState(false)
    useEffect(() => {
      if (!armed) { setMasked(false); return }
      const cover = () => setMasked(true)
      const coverIfHidden = () => { if (document.visibilityState === 'hidden') setMasked(true) }
      window.addEventListener('blur', cover)
      document.addEventListener('visibilitychange', coverIfHidden)
      return () => {
        window.removeEventListener('blur', cover)
        document.removeEventListener('visibilitychange', coverIfHidden)
      }
    }, [armed])
    if (!armed || !masked) return null
    // 遮罩不放任何文案——「已隐藏私密内容」等于自曝（此地无银三百两）。视觉上就是
    // 一块毛玻璃盖住的空面板（像卡住/加载中），点击任意处恢复；语义说明走不显示的
    // aria-label。
    return (
      <div
        className="wxl-privacy-mask"
        role="button"
        tabIndex={0}
        aria-label="继续查看"
        onClick={() => setMasked(false)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') setMasked(false) }}
      />
    )
  }

  function PrivacyPopover({ books, hiddenNames, maskOnBlur, onToggleHidden, onToggleMask, onClose }: {
    books: Book[]
    hiddenNames: string[]
    maskOnBlur: boolean
    onToggleHidden: (name: string, hidden: boolean) => void
    onToggleMask: (on: boolean) => void
    onClose: () => void
  }) {
    const isHidden = (name: string) => hiddenNames.some((row) => row === name)
    return (
      <>
        <div className="wxl-privacy-backdrop" onClick={onClose} />
        <div className="wxl-privacy-pop" role="dialog" aria-label="私密保护">
          <div className="wxl-privacy-pop-title">私密保护</div>
          <label className="wxl-privacy-toggle">
            <input
              type="checkbox"
              checked={maskOnBlur}
              onChange={(event) => onToggleMask(event.target.checked)}
              aria-label="失焦自动遮罩"
            />
            <span>
              失焦自动遮罩
              <small>离开窗口或切走页签时遮住文学库（仅当前作品为无限制档时生效）</small>
            </span>
          </label>
          <div className="wxl-privacy-books">
            {books.map((book) => {
              const hidden = isHidden(book.name)
              return (
                <button
                  type="button"
                  key={book.name}
                  className={`wxl-privacy-book${hidden ? ' is-hidden' : ''}`}
                  title={hidden ? '恢复显示' : '在书架隐藏此书'}
                  onClick={() => onToggleHidden(book.name, !hidden)}
                >
                  {hidden ? <IconEyeOffOutlineRegular size={13} /> : <IconEyeOutlineRegular size={13} />}
                  <span className="wxl-privacy-book-name">{book.name}</span>
                  <span className="wxl-privacy-book-level">{book.adultLevel || '全年龄'}</span>
                </button>
              )
            })}
          </div>
          <div className="wxl-privacy-note">隐藏只影响本机文学库面板的显示（浏览器偏好，当前作品不隐藏）；再点同一行即恢复。</div>
        </div>
      </>
    )
  }

  function WenxuePanel(props: any) {
    const [tab, setTab] = useState<TabKey>('shelf')
    const [refreshKey, setRefreshKey] = useState(0)
    const [books, setBooks] = useState<Book[]>([])
    const [phase, setPhase] = useState<LoadPhase>('loading')
    const [error, setError] = useState('')
    const [root, setRoot] = useState('')
    const [bookOverride, setBookOverride] = useState<string | null>(null)
    // 私密保护（纯面板层）：隐藏清单/失焦遮罩开关/匿名化，全在浏览器 localStorage。
    const [hiddenNames, setHiddenNames] = useState<string[]>(() => loadPrivacyHidden())
    const [maskOnBlur, setMaskOnBlur] = useState<boolean>(() => loadPrivacyMaskOnBlur())
    const [homePrivacy, setHomePrivacy] = useState<boolean>(() => loadHomePrivacy())
    const [privacyOpen, setPrivacyOpen] = useState(false)
    // 删书（2026-12-26 用户令「书架增加书籍删除按钮」）：确认弹框持书，busy 防重复提交
    const [deleteTarget, setDeleteTarget] = useState<Book | null>(null)
    const [deleteBusy, setDeleteBusy] = useState(false)
    const autoBook = useCurrentBook(props?.sessionId, props?.useSessions)

    const loadBooks = useCallback(async () => {
      setPhase('loading')
      setError('')
      try {
        const payload = await api<{ books: Book[] | null; root: string }>('/shelf')
        setBooks(payload.books || [])
        setRoot(payload.root || '')
        setPhase('ready')
      } catch (reason) {
        setError(messageOf(reason))
        setPhase('failed')
      }
    }, [])

    useEffect(() => { void loadBooks() }, [loadBooks])

    const selectedName = bookOverride !== null
      ? bookOverride
      : (books.some((book) => book.name === autoBook) ? autoBook : (books[0]?.name || autoBook || ''))
  // 隐藏=全隐（2026-12-16 用户拍板「下拉里面还看得见已经隐藏的书籍」）：书架网格/
  // 特写卡/「当前作品」下拉一律严格滤掉隐藏书；现书被藏时浏览选区落到第一本可见书
  // （阅读/角色/设定工作台跟随可见选区），续读由会话绑定承载。跨实例同步靠
  // WXL_PRIVACY_EVENT；头注计数按可见书算，不泄隐藏书的章字统计。
  const shelfBooks = useMemo(
    () => books.filter((book) => !hiddenNames.includes(book.name)),
    [books, hiddenNames],
  )
  const hiddenSelected = hiddenNames.includes(selectedName)
  const displaySelected = hiddenSelected ? (shelfBooks[0]?.name || '') : selectedName
  const currentBook = books.find((book) => book.name === displaySelected) || null
  // 三个偏好任一实例改动 → 所有实例重读 localStorage（跨实例同步）
  useEffect(() => {
    const sync = () => {
      setHiddenNames(loadPrivacyHidden())
      setMaskOnBlur(loadPrivacyMaskOnBlur())
      setHomePrivacy(loadHomePrivacy())
    }
    window.addEventListener(WXL_PRIVACY_EVENT, sync)
    return () => window.removeEventListener(WXL_PRIVACY_EVENT, sync)
  }, [])
  const displayLabel = useCallback((name: string) => {
    if (!homePrivacy) return name
    const index = shelfBooks.findIndex((book) => book.name === name)
    return index >= 0 ? `作品 ${String(index + 1).padStart(2, '0')}` : '作品'
  }, [homePrivacy, shelfBooks])
  // V4 渲染条件同款：库里有无限制档书或已有隐藏书才出「私密保护」，全年龄书库不打扰。
  const showPrivacy = books.some((book) => book.adultLevel === ADULT_LEVEL_UNRESTRICTED) || hiddenNames.length > 0
  const toggleBookHidden = (name: string, hidden: boolean) => {
    setHiddenNames((prev) => {
      const next = prev.filter((row) => row !== name)
      if (hidden) next.push(name)
      savePrivacyHidden(next)
      return next
    })
  }
  const toggleMaskOnBlur = (on: boolean) => {
    setMaskOnBlur(on)
    savePrivacyMaskOnBlur(on)
  }
  const toggleHomePrivacy = (on: boolean) => {
    setHomePrivacy(on)
    saveHomePrivacy(on)
  }
  const totalChapters = shelfBooks.reduce((sum, book) => sum + book.chapters, 0)
  const totalWords = shelfBooks.reduce((sum, book) => sum + book.words, 0)

  const refresh = () => {
    setRefreshKey((value) => value + 1)
    void loadBooks()
  }

    const pickBook = (book: Book) => {
    setBookOverride(book.name)
  }
  // 删书：旁车删盘上目录树（/api/book/delete，安全边界在旁车侧），成功后本地收尾——
  // 选中让位（翻回首本可见书）、书工作区顺手注销（best-effort：工作区还挂着活动
  // 会话时 DSH 会拒，如实提示去树里处理，不拦删书成功）、刷新书架。失败如实报。
  const deleteBook = async (book: Book) => {
    if (deleteBusy) return
    setDeleteBusy(true)
    try {
      await api('/book/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: book.name }),
      })
    } catch (reason) {
      setDeleteBusy(false)
      setDeleteTarget(null)
      gateCtx?.notify?.({ kind: 'error', title: '删除书籍失败', description: messageOf(reason) })
      return
    }
    setDeleteBusy(false)
    setDeleteTarget(null)
    setBookOverride((prev) => (prev === book.name ? null : prev))
    let wsLeft = false
    try {
      const uw = gateCtx?.get?.('uiWorkspace')
      const rm = gateCtx?.get?.('remote.workspace')
      const items = uw?.workspaces?.list?.getSnapshot?.()?.items || []
      const clean = (value: string) => String(value || '').replace(/[\\/]+$/, '')
      const suffix = '/' + book.name
      for (const row of items) {
        if (clean(row.path) === clean(book.path) || clean(row.path).endsWith(suffix)) {
          try { await rm.delete(row.workspaceId) } catch { wsLeft = true }
        }
      }
    } catch { wsLeft = true }
    refresh()
    if (wsLeft) {
      gateCtx?.notify?.({ kind: 'error', title: '书已删除', description: `《${book.name}》的文件夹已删除；它的工作区还挂着会话没注销，在侧栏工作区树里右键处理` })
    }
  }
  // 开始编辑：在书籍对应的工作空间里新建文学会话并打开。工作空间按书目录名精确匹配
  // （标题或路径尾段）；书目录还没注册成工作区时用 remote.workspace 现建（书路径已
  // 在架）。
  const startEditing = async (book: Book) => {
    const uw = gateCtx?.get?.('uiWorkspace')
    if (!uw || typeof uw.startSession !== 'function') return
    try {
      const items = uw.workspaces?.list?.getSnapshot?.()?.items || []
      const suffix = '/' + book.name
      let ws = items.find((row: any) => {
        const title = String(row.title || '').trim()
        const path = String(row.path || '').replace(/[\\/]+$/, '')
        return title === book.name || path.endsWith(suffix)
      })
      if (!ws) {
        const rm = gateCtx?.get?.('remote.workspace')
        if (!rm || typeof rm.create !== 'function') throw new Error('工作区服务不可用（remote.workspace 缺席）')
        const made = await rm.create({ path: book.path })
        if (!made || made.ok === false) throw new Error(String((made as any)?.error || '工作区创建失败'))
        ws = (made as any).value?.workspace
      }
      if (!ws) throw new Error('书目录对应的工作空间无法定位')
      const sid = await uw.createNamed({ workspaceId: ws.workspaceId, agentPreset: 'wenxue' })
      await uw.openSession(sid)
    } catch (error) {
      console.warn('[gaea-wenxue] start editing failed:', error)
      try {
        gateCtx?.notify?.({ kind: 'error', title: '开始编辑失败', description: String((error as Error)?.message || error) })
      } catch { /* 通知不可用只留日志 */ }
    }
  }

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % TAB_META.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + TAB_META.length) % TAB_META.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TAB_META.length - 1
    else return
    event.preventDefault()
    const meta = TAB_META[next]
    setTab(meta.key)
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-wxl-tab="${meta.key}"]`)?.focus())
  }

  return (
    <div className="wxl-root" data-wxl-tab={tab}>
      <style>{ROOT_CSS}</style>
      <header className="wxl-header">
        <div className="wxl-brand">
          <span className="wxl-brand-mark"><IconFolderOpenOutlineRegular size={19} /></span>
          <div className="wxl-brand-copy">
            <div className="wxl-title">文学库</div>
            <span className="wxl-live"><IconCheckCircleOutlineRegular size={12} />{formatNumber(shelfBooks.length)} 部作品 · {formatNumber(totalChapters)} 章 · {formatWords(totalWords)}</span>
          </div>
        </div>
        <nav className="wxl-tabs" role="tablist" aria-label="文学库功能">
          {TAB_META.map((meta, index) => (
            <button
              type="button"
              role="tab"
              className="wxl-tab"
              data-wxl-tab={meta.key}
              tabIndex={tab === meta.key ? 0 : -1}
              aria-selected={tab === meta.key}
              title={meta.hint}
              key={meta.key}
              onClick={() => setTab(meta.key)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {meta.icon}
              <span>{meta.label}</span>
              {meta.key === 'shelf' && <span className="wxl-tab-count">{shelfBooks.length}</span>}
            </button>
          ))}
        </nav>
        <div className="wxl-header-actions">
          {error && <span className="wxl-header-error" role="alert" title={error}>{error}</span>}
          {/* 新建书籍：借道导航壳的建书弹框（data-gaea-newbook 拦截，任何板块下可用）——
              建骨架 + 落盘书籍信息.md + 注册工作区并打开，流程与板块头「添加工作区」同源 */}
          <span data-gaea-newbook="true" style={{ display: 'inline-flex' }}>
            <Button
              size="sm"
              variant="outline"
              icon={<IconPlusOutlineRegular size={13} />}
              aria-label="新建书籍"
              title="新建一本书（建在书库根下）"
            >
              新建书籍
            </Button>
          </span>
          {showPrivacy && (
            <div className="wxl-privacy-anchor">
              <Button
                size="sm"
                variant={privacyOpen ? 'primary' : 'outline'}
                icon={hiddenNames.length > 0 ? <IconEyeOffOutlineRegular size={13} /> : <IconEyeOutlineRegular size={13} />}
                aria-expanded={privacyOpen}
                aria-haspopup="dialog"
                onClick={() => setPrivacyOpen((open) => !open)}
              >
                私密保护
              </Button>
              {privacyOpen && (
                <PrivacyPopover
                  books={books}
                  hiddenNames={hiddenNames}
                  maskOnBlur={maskOnBlur}
                  onToggleHidden={toggleBookHidden}
                  onToggleMask={toggleMaskOnBlur}
                  onClose={() => setPrivacyOpen(false)}
                />
              )}
            </div>
          )}
          <select
            className="wxl-book-select"
            value={displaySelected}
            onChange={(event) => setBookOverride(event.target.value || null)}
            aria-label="当前作品"
          >
            {!selectedName && <option value="">选择作品</option>}
            {autoBook && books.length === 0 && <option value={autoBook}>{displayLabel(autoBook)}（当前工作区）</option>}
            {shelfBooks.map((book) => <option value={book.name} key={book.name}>{displayLabel(book.name)}</option>)}
          </select>
          <Button
            size="sm"
            variant="outline"
            icon={<IconRefreshOutlineRegular size={13} className={phase === 'loading' ? 'wxl-spin' : undefined} />}
            disabled={phase === 'loading'}
            onClick={refresh}
          >
            刷新
          </Button>
        </div>
      </header>
      <main className="wxl-content">
        <div hidden={tab !== 'shelf'} style={{ height: '100%' }}>
          <ShelfWorkspace
            books={shelfBooks}
            currentBook={currentBook}
            phase={phase}
            error={error}
            root={root}
            homePrivacy={homePrivacy}
            displayLabel={displayLabel}
            onReload={() => void loadBooks()}
            onPickBook={(book) => pickBook(book)}
            onStartEditing={(book) => void startEditing(book)}
            onDeleteBook={(book) => setDeleteTarget(book)}
            onToggleHomePrivacy={toggleHomePrivacy}
            onNavigate={setTab}
          />
        </div>
        <div hidden={tab !== 'read'} style={{ height: '100%' }}>
          <ReadWorkspace book={currentBook} refreshKey={refreshKey} active={tab === 'read'} onLeave={() => setTab('shelf')} />
        </div>
        <div hidden={tab !== 'illustrations'} style={{ height: '100%' }}>
          <IllustrationsView book={currentBook?.name || ''} refreshKey={refreshKey} />
        </div>
        <div hidden={tab !== 'characters'} style={{ height: '100%' }}>
          <CharactersWorkspace book={currentBook} refreshKey={refreshKey} />
        </div>
        <div hidden={tab !== 'settings'} style={{ height: '100%' }}>
          <SettingsWorkspace book={currentBook} refreshKey={refreshKey} />
        </div>
        <div hidden={tab !== 'logs'} style={{ height: '100%' }}>
          <LogsWorkspace refreshKey={refreshKey} />
        </div>
      </main>
      <PrivacyMask armed={maskOnBlur && currentBook?.adultLevel === ADULT_LEVEL_UNRESTRICTED} />
      {deleteTarget && (
        <DeleteBookDialog
          book={deleteTarget}
          root={root}
          busy={deleteBusy}
          onConfirm={() => void deleteBook(deleteTarget)}
          onClose={() => { if (!deleteBusy) setDeleteTarget(null) }}
        />
      )}
    </div>
  )
}

// 2026-12-16 用户拍板「书架变成文学板块默认首页」：main 面板（key gaea-wenxue）不再
// 挂自动开会话的启动器，直接渲染文学库 WenxuePanel（默认书架页签）——写作会话仍走
// 横幅「新建会话」（板块桥，preset=wenxue）或左侧会话树。旧 WenxueLaunch 与
// startWenxueConversation 已删。

let gateCtx: any = null
let disposeDbTab: (() => void) | null = null

// 2026-12-19 审计（与造价/方案/众神殿页签门卫同一加固）：注册/注销包 try/catch——
// 面板被卸载后 fiber 已回收，晚到的 register/dispose 会抛 INACTIVE_EFFECT 冲出
// effect；多开会话按 sessionId 记账，只在最后一个门卫退场才摘页签。
const wenxueDbTabDemand = new Set<string>()

function syncWenxueDbTab(sessionId: string | undefined, visible: boolean) {
  if (gateCtx === null) return
  const key = sessionId ?? ''
  if (visible) wenxueDbTabDemand.add(key)
  else wenxueDbTabDemand.delete(key)
  const wanted = wenxueDbTabDemand.size > 0
  if (wanted && disposeDbTab === null) {
    try {
      disposeDbTab = gateCtx.slots.register(
        { name: 'conversation.view', id: 'wenxue-charlib', order: 37, label: () => '文学库' },
        WenxuePanel,
      )
    } catch (error) {
      disposeDbTab = null
      console.warn('[gaea-wenxue] register wenxue-charlib tab failed:', error)
    }
  } else if (!wanted && disposeDbTab !== null) {
    const dispose = disposeDbTab
    disposeDbTab = null
    try {
      dispose()
    } catch (error) {
      console.warn('[gaea-wenxue] dispose wenxue-charlib tab failed:', error)
    }
  }
}

// 文学板块会话头挂本闸（2026-12-16 用户拍板）：会话预设是 wenxue 就注册「文学库」
// 页签槽、不是就摘掉——旧注释写的「自动选中一次」行为已不存在，页签只注册不代选
//（2026-12-19 审计按实现改注释）。
function WenxueTabGate({ sessionId, useSessions }: { sessionId?: string; useSessions?: (selector: (state: any) => any) => any }) {
  const preset = useSessions?.((state: any) => {
    const row = sessionId !== undefined ? state.byId[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  })
  useEffect(() => {
    syncWenxueDbTab(sessionId, preset === 'wenxue')
    // 门卫卸载（会话删除/槽回收）时退订自己的意图；还想挂页签的会话不受影响。
    return () => syncWenxueDbTab(sessionId, false)
  }, [preset, sessionId])
  return null
}

// 工作空间列的隐藏/板块过滤在导航壳（fork-sidebar）统一做——两条规则一个写者，
// 避免双写者打架。这里只把隐私清单挂到 window 供壳读取（同源 localStorage 同键）。
function PanelIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5c2.7-.8 5.3-.2 8 1.5v12c-2.7-1.7-5.3-2.3-8-1.5v-12Z" />
      <path d="M20 5.5c-2.7-.8-5.3-.2-8 1.5v12c2.7-1.7 5.3-2.3 8-1.5v-12Z" />
      <path d="M16.5 8.5h1.2 M16.5 11h1.2" />
    </svg>
  )
}

// ── 设置面板「文学写作契约」节（2026-12-26 用户令：系统提示「内容分级与恒守线」段 /
// 文学写作执行契约要能在设置面板直接改）──────────────────────────────────────
// 数据走 /gaea/wapi/contract（gaea-wenxue 宿主半边就地接住，落
// $DSH_HOME/storages/gaea-wenxue/prompts.json）。分级段是 wenxue persona 前缀里的提示
// 变量 {{gaea_wenxue_grading}}，契约由 dsh-wubi 注入时读同档 contract——保存后下一条消息
// 的提示装配即换新（已有会话同效）。「恢复默认」清掉覆盖，回出厂文本。
type WenxueContractSnapshot = {
  grading: string
  contract: string
  defaults: { grading: string; contract: string }
  overridden: { grading: boolean; contract: boolean }
}

const CONTRACT_TEXTAREA_STYLE: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minHeight: 168,
  padding: '10px 12px',
  borderRadius: 10,
  border: '0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))',
  background: 'var(--dsw-alias-bg-layer-2, transparent)',
  color: 'inherit',
  fontFamily: 'inherit',
  fontSize: 13,
  lineHeight: 1.7,
  resize: 'vertical',
}

function contractButtonStyle(primary: boolean): CSSProperties {
  return {
    height: 30,
    padding: '0 14px',
    borderRadius: 8,
    cursor: 'pointer',
    fontSize: 12.5,
    fontWeight: primary ? 600 : 500,
    color: primary ? 'var(--dsw-alias-bg-base, #fff)' : 'inherit',
    background: primary ? 'var(--dsw-alias-brand-primary, #2b59ff)' : 'transparent',
    border: primary ? '0.5px solid transparent' : '0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))',
  }
}

function WenxueContractSettings() {
  const [snapshot, setSnapshot] = useState<WenxueContractSnapshot | null>(null)
  const [grading, setGrading] = useState('')
  const [contract, setContract] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const loadSeq = useRef(0)

  const adopt = useCallback((next: WenxueContractSnapshot) => {
    setSnapshot(next)
    setGrading(next.grading || '')
    setContract(next.contract || '')
  }, [])

  useEffect(() => {
    const seq = ++loadSeq.current
    setError('')
    void api<WenxueContractSnapshot>('/contract').then(
      (next) => { if (loadSeq.current === seq) adopt(next) },
      (e) => { if (loadSeq.current === seq) setError(messageOf(e)) },
    )
  }, [adopt])

  const dirty = snapshot !== null && (grading !== snapshot.grading || contract !== snapshot.contract)

  const run = useCallback(async (body?: Record<string, unknown>, method = 'PUT') => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const next = method === 'DELETE'
        ? await api<WenxueContractSnapshot>('/contract', { method: 'DELETE' })
        : await api<WenxueContractSnapshot>('/contract', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body || {}),
        })
      adopt(next)
      setNotice(method === 'DELETE' || (body && body.reset !== undefined) ? '已恢复默认' : '已保存，下一条消息起生效')
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }, [adopt])

  const sectionTitleStyle: CSSProperties = { margin: 0, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }
  const hintStyle: CSSProperties = { margin: '6px 0 0', fontSize: 12, color: 'var(--dsw-alias-text-secondary, rgba(128,128,128,.95))', lineHeight: 1.6 }
  const badgeStyle: CSSProperties = { fontSize: 11, fontWeight: 500, padding: '1px 7px', borderRadius: 99, border: '0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))', color: 'inherit', opacity: 0.75 }

  return (
    <section className="wxl-contract-settings" style={{ maxWidth: 760, padding: '4px 2px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 650 }}>文学写作契约</h2>
        <p style={hintStyle}>
          直接改系统提示里的两段文字。保存后落在本机数据（home/storages/gaea-wenxue/prompts.json），不写回补丁文件；
          下一条消息起按新文本装配提示，已有会话同样生效。「恢复默认」清掉覆盖、回到出厂文本。
        </p>
      </div>
      {error !== '' && (
        <div role="alert" style={{ fontSize: 12.5, color: 'var(--dsw-static-red-500, #b42318)', lineHeight: 1.6 }}>{error}</div>
      )}
      <div>
        <div style={sectionTitleStyle}>
          <span>内容分级与恒守线</span>
          <span style={badgeStyle}>{snapshot === null ? '读取中' : (grading !== snapshot.defaults.grading || snapshot.overridden.grading ? '已自定义' : '默认')}</span>
        </div>
        <p style={hintStyle}>
          系统提示 · 文学预设人设段落。段首标题【内容分级与恒守线】自动保留；每次提示装配按本段执行。
        </p>
        <textarea
          aria-label="内容分级与恒守线"
          value={grading}
          onChange={(e) => { setGrading(e.target.value); setNotice('') }}
          disabled={snapshot === null || busy}
          spellCheck={false}
          style={{ ...CONTRACT_TEXTAREA_STYLE, marginTop: 8 }}
        />
        <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            disabled={snapshot === null || busy || !snapshot.overridden.grading}
            onClick={() => { void run({ reset: 'grading' }) }}
            style={contractButtonStyle(false)}
          >恢复本段默认</button>
        </div>
      </div>
      <div>
        <div style={sectionTitleStyle}>
          <span>文学写作执行契约</span>
          <span style={badgeStyle}>{snapshot === null ? '读取中' : (contract !== snapshot.defaults.contract || snapshot.overridden.contract ? '已自定义' : '默认')}</span>
        </div>
        <p style={hintStyle}>
          随会话注入（wubi 通道）。只在「深度成人（无限制）」档书籍的文学会话里生效；正文按本段执行。
        </p>
        <textarea
          aria-label="文学写作执行契约"
          value={contract}
          onChange={(e) => { setContract(e.target.value); setNotice('') }}
          disabled={snapshot === null || busy}
          spellCheck={false}
          style={{ ...CONTRACT_TEXTAREA_STYLE, marginTop: 8 }}
        />
        <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            disabled={snapshot === null || busy || !snapshot.overridden.contract}
            onClick={() => { void run({ reset: 'contract' }) }}
            style={contractButtonStyle(false)}
          >恢复本段默认</button>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          type="button"
          disabled={snapshot === null || busy || !dirty}
          onClick={() => { void run({ grading, contract }) }}
          style={contractButtonStyle(true)}
        >{busy ? '保存中…' : '保存'}</button>
        <button
          type="button"
          disabled={snapshot === null || busy || (!snapshot.overridden.grading && !snapshot.overridden.contract)}
          onClick={() => { void run(undefined, 'DELETE') }}
          style={contractButtonStyle(false)}
        >全部恢复默认</button>
        {notice !== '' && <span style={{ fontSize: 12, opacity: 0.75 }}>{notice}</span>}
      </div>
    </section>
  )
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, WenxuePanel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 42, label: '文学' }, PanelIcon),
  )
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register({ name: 'settings.section', id: 'gaea-wenxue-contract', order: 26, label: () => '文学写作契约' }, WenxueContractSettings),
  )
  gateCtx = ctx
  ;(window as any).__gaeaWenxuePrivacy = { hiddenList: () => loadPrivacyHidden() }
  // 冒烟/回归的纯函数出口：跨端合并语义（2026-12-26 W1）不含 DOM，面板冒烟直接点这里
  // 验合并规则（旧页晚到的落账不改 lastPath、主动点章改 lastPath、旧形状能合并），
  // 生产装载面不消费
  ;(window as any).__gaeaWenxueProgress = { mergeBookProgress, sameProgress, progressOrderKey }
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: 'wenxue-db-gate', order: 902 }, WenxueTabGate),
  )
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
