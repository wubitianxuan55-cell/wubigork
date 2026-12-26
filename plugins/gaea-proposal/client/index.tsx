// gaea-proposal browser half. The proposal library is an archive workbench:
// proposal list -> collapsible heading tree -> section reader, with full-text
// search and index/ops inspection. Data goes through /gaea/papi/* to the
// proposal sidecar. Metadata edits and deletes remain panel-confirmed writes.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Button,
  IconCheckCircleOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronRightOutlineRegular,
  IconDataOutlineRegular,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
  IconListPenOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  IconTrashOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
const PANEL_ID = 'gaea-proposal'
const API = '/gaea/papi'
const SEARCH_PAGE = 30

type TabKey = 'archive' | 'search' | 'index'
type LoadPhase = 'idle' | 'loading' | 'ready' | 'failed'
type ArchivePane = 'list' | 'tree' | 'reader'
type SortKey = 'updated' | 'title' | 'sections' | 'chars'

interface ProposalMeta {
  ID: number
  Name: string
  Title: string
  ProjectType: string
  Year: string
  Source: string
  Workspace: string
  Status: string
  Summary: string
  SourceFile: string
  IngestLine: number
  IngestHash: string
  CreatedAt: string
  UpdatedAt: string
}

interface ProposalSummary extends ProposalMeta {
  Sections: number
  Chars: number
  IndexDone: number
  IndexTotal: number
}

interface SectionNode {
  ID: number
  ParentID: number
  Level: number
  Seq: number
  Title: string
  TitlePath: string
  Body: string
  SrcLine: number
  Chars: number
}

interface ReadChild {
  id: number
  level: number
  title: string
  chars: number
}

interface ReadResult {
  Proposal: ProposalMeta
  Section: SectionNode
  Text: string
  Total: number
  Offset: number
  HasMore: boolean
  Children: ReadChild[] | null
}

interface SearchHit {
  proposalName: string
  proposalTitle: string
  projectType: string
  year: string
  status: string
  sectionId: number
  level: number
  title: string
  titlePath: string
  chars: number
  childCount: number
  snippet: string
  matched: string[] | null
  source?: string
}

interface SearchFacet {
  key: string
  label: string
  count: number
}

interface SearchResult {
  hits: SearchHit[] | null
  mode: string
  note: string
  total: number
  offset: number
  byProposal: SearchFacet[] | null
  byChapter: SearchFacet[] | null
  relaxed: boolean
  searchError: string
}

interface IndexStatus {
  vecDone: number
  vecTotal: number
  orphanFts: number
  missingFts: number
  staleFts: number
  missingChunks: number
  staleChunks: number
  model: string
}

interface Twin {
  proposalName: string
  proposalTitle: string
  projectType: string
  year: string
  sectionId: number
  level: number
  title: string
  titlePath: string
  chars: number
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

interface OpenTarget {
  name: string
  sectionId: number
  terms: string[]
  nonce: number
}

interface EditTarget {
  proposal: ProposalSummary
  title: string
  projectType: string
  year: string
  summary: string
  workspace: string
}

const TAB_META: Array<{ key: TabKey; label: string; hint: string; icon: ReactNode }> = [
  { key: 'archive', label: '方案清单', hint: '方案、标题树与正文', icon: <IconListPenOutlineRegular size={16} /> },
  { key: 'search', label: '内容检索', hint: '全文命中与章节定位', icon: <IconSearchOutlineRegular size={16} /> },
  { key: 'index', label: '索引日志', hint: '索引健康与调用追踪', icon: <IconDataOutlineRegular size={16} /> },
]

const ROOT_CSS = `
.gpl-root {
  --gpl-accent: var(--dsw-alias-state-business-primary);
  --gpl-accent-soft: color-mix(in srgb, var(--gpl-accent) 10%, transparent);
  --gpl-accent-mid: color-mix(in srgb, var(--gpl-accent) 18%, transparent);
  --gpl-line: var(--dsw-alias-border-l2);
  --gpl-line-strong: var(--dsw-alias-border-l4);
  --gpl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --gpl-panel-2: var(--dsw-alias-bg-layer-2);
  --gpl-muted: var(--dsw-alias-label-tertiary);
  --gpl-secondary: var(--dsw-alias-label-secondary);
  --gpl-text: var(--dsw-alias-label-primary);
  --gpl-danger: var(--dsw-alias-state-error-primary);
  --gpl-warn: var(--dsw-alias-state-warn-primary);
  --gpl-info: var(--dsw-alias-state-business-primary);
  --gpl-ok: var(--dsw-alias-state-success-primary);
  --gpl-tint-cool: color-mix(in srgb, var(--gpl-info) 7%, var(--dsw-alias-bg-base));
  --gpl-tint-mint: color-mix(in srgb, var(--gpl-ok) 6%, var(--dsw-alias-bg-base));
  --gpl-tint-warm: color-mix(in srgb, var(--gpl-warn) 6%, var(--dsw-alias-bg-base));
  --gpl-tint-accent: color-mix(in srgb, var(--gpl-accent) 6%, var(--dsw-alias-bg-base));
  --gpl-card: color-mix(in srgb, var(--gpl-panel-2) 44%, var(--dsw-alias-bg-base));
  --gpl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 12.5px;
  container-type: inline-size;
  container-name: gaea-proposal;
}
.gpl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.gpl-root *, .gpl-root *::before, .gpl-root *::after { box-sizing: border-box; }
.gpl-root button, .gpl-root input, .gpl-root select, .gpl-root textarea { font: inherit; }
.gpl-root button, .gpl-root a, .gpl-root [tabindex] { touch-action: manipulation; }
.gpl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gpl-accent));
  outline-offset: 2px;
}
.gpl-root ::selection { background: color-mix(in srgb, var(--gpl-accent) 28%, transparent); }
.gpl-sr {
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
.gpl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gpl-line);
  background:
    radial-gradient(circle at 18% -80%, color-mix(in srgb, var(--gpl-accent) 15%, transparent), transparent 46%),
    linear-gradient(180deg, color-mix(in srgb, var(--gpl-panel-2) 48%, transparent), transparent);
}
.gpl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.gpl-brand-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gpl-accent) 38%, var(--gpl-line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--gpl-accent-soft) 72%, var(--gpl-panel));
  color: var(--gpl-accent);
}
.gpl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.gpl-title { font-size: 15px; font-weight: 680; line-height: 1.2; letter-spacing: -.015em; white-space: nowrap; }
.gpl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--gpl-line);
  color: var(--gpl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gpl-live svg { color: var(--gpl-ok); }
.gpl-tabs { display: flex; min-width: 0; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.gpl-tabs::-webkit-scrollbar { display: none; }
.gpl-tab {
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
  color: var(--gpl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gpl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-tab[aria-selected="true"] { background: var(--gpl-accent-soft); color: var(--gpl-text); font-weight: 600; }
.gpl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--gpl-accent);
}
.gpl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--gpl-text) 6%, transparent);
  color: var(--gpl-muted);
  font-family: var(--gpl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gpl-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.gpl-header-error {
  max-width: 180px;
  overflow: hidden;
  color: var(--gpl-warn);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gpl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.gpl-workspace {
  position: relative;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 264px minmax(270px, 32%) minmax(0, 1fr);
  overflow: hidden;
}
.gpl-rail, .gpl-outline, .gpl-reader-pane { min-width: 0; min-height: 0; }
.gpl-rail {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gpl-line);
  background: linear-gradient(180deg, var(--gpl-tint-cool), color-mix(in srgb, var(--gpl-panel) 74%, var(--dsw-alias-bg-base)));
}
.gpl-outline {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gpl-line);
  background: linear-gradient(180deg, color-mix(in srgb, var(--gpl-tint-cool) 42%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 190px);
}
.gpl-reader-pane {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, var(--gpl-tint-warm), color-mix(in srgb, var(--gpl-panel) 70%, var(--dsw-alias-bg-base)) 230px);
}
.gpl-pane-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border-bottom: .5px solid var(--gpl-line);
}
.gpl-rail .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-mint) 74%, var(--gpl-panel-2)); }
.gpl-outline .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-cool) 66%, var(--gpl-panel)); }
.gpl-reader-pane .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-warm) 70%, var(--gpl-panel)); }
.gpl-pane-title {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  font-size: 12px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gpl-count { color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.gpl-tools { padding: 7px 8px; border-bottom: .5px solid var(--gpl-line); }
.gpl-tool-row { display: flex; align-items: center; gap: 6px; }
.gpl-tool-row + .gpl-tool-row { margin-top: 6px; }
.gpl-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  padding: 0 8px;
  font-size: 11px;
}
.gpl-input::placeholder { color: var(--gpl-muted); }
.gpl-select {
  height: 30px;
  min-width: 0;
  padding: 0 24px 0 8px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 10.5px;
}
.gpl-rail-scroll, .gpl-outline-scroll, .gpl-reader-scroll {
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
.gpl-rail-scroll { padding: 5px 6px 14px; }
.gpl-outline-scroll { padding: 5px 0 16px; }
.gpl-reader-scroll { overflow: auto; }
.gpl-proposal {
  display: flex;
  align-items: stretch;
  border: .5px solid color-mix(in srgb, var(--gpl-line) 72%, transparent);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gpl-card) 76%, transparent);
  overflow: hidden;
}
.gpl-proposal + .gpl-proposal { margin-top: 4px; }
.gpl-proposal:nth-child(odd) { background: color-mix(in srgb, var(--gpl-tint-cool) 44%, transparent); }
.gpl-proposal:nth-child(even) { background: color-mix(in srgb, var(--gpl-tint-mint) 42%, transparent); }
.gpl-proposal:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gpl-proposal.is-active {
  border-color: color-mix(in srgb, var(--gpl-accent) 30%, var(--gpl-line));
  background: var(--gpl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gpl-accent);
}
.gpl-proposal-main {
  min-width: 0;
  flex: 1 1 auto;
  display: block;
  padding: 9px 8px 9px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-proposal-title {
  display: -webkit-box;
  overflow: hidden;
  color: var(--gpl-text);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.48;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gpl-proposal-summary {
  display: -webkit-box;
  margin-top: 3px;
  overflow: hidden;
  color: var(--gpl-secondary);
  font-size: 10px;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gpl-proposal-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 7px;
  margin-top: 5px;
  color: var(--gpl-muted);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.gpl-status {
  display: inline-flex;
  height: 17px;
  align-items: center;
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--gpl-ok) 12%, transparent);
  color: var(--gpl-ok);
  font-size: 9px;
}
.gpl-status.is-pending { background: color-mix(in srgb, var(--gpl-warn) 13%, transparent); color: var(--gpl-warn); }
.gpl-proposal-actions {
  width: 28px;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding-right: 3px;
  opacity: 0;
  transition: opacity 150ms ease;
}
.gpl-proposal:hover .gpl-proposal-actions,
.gpl-proposal:focus-within .gpl-proposal-actions { opacity: 1; }
.gpl-icon {
  width: 26px;
  height: 26px;
  flex: none;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gpl-muted);
  cursor: pointer;
}
.gpl-icon:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-icon.is-danger:hover { background: color-mix(in srgb, var(--gpl-danger) 10%, transparent); color: var(--gpl-danger); }
.gpl-crumbs {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  color: var(--gpl-muted);
  font-size: 10px;
  white-space: nowrap;
}
.gpl-crumbs > span { overflow: hidden; text-overflow: ellipsis; }
.gpl-crumbs > span:last-child { color: var(--gpl-text); }
.gpl-tree { list-style: none; margin: 0; padding: 2px 0; }
.gpl-node {
  display: flex;
  min-height: 30px;
  align-items: center;
  gap: 1px;
  padding-right: 9px;
  color: var(--gpl-text);
}
.gpl-node:hover { background: var(--gpl-accent-soft); }
.gpl-node.is-active { background: var(--gpl-accent-soft); color: var(--gpl-accent); box-shadow: inset 2px 0 0 var(--gpl-accent); }
.gpl-node.is-l1 { margin-top: 3px; font-weight: 600; }
.gpl-node-label {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 5px;
  align-self: stretch;
  padding: 4px 4px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-node.is-active .gpl-node-label { font-weight: 650; }
.gpl-node-title { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
.gpl-node-chars { flex: none; color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 8.5px; font-variant-numeric: tabular-nums; }
.gpl-caret { width: 22px; height: 26px; }
.gpl-node-indent { flex: none; }
.gpl-mark {
  padding: 0 1px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--gpl-accent) 20%, transparent);
  color: var(--gpl-text);
  font-weight: 650;
}
.gpl-reader-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--gpl-line);
  background: color-mix(in srgb, var(--gpl-tint-warm) 70%, var(--gpl-panel));
}
.gpl-reader-head .gpl-crumbs { flex: 1 1 auto; }
.gpl-article { padding: 20px clamp(18px, 3.2vw, 42px) 34px; }
.gpl-reader-title {
  margin: 10px 0 7px;
  color: var(--gpl-text);
  font-size: clamp(20px, 2.2vw, 27px);
  font-weight: 680;
  line-height: 1.32;
  letter-spacing: -.025em;
  text-wrap: balance;
}
.gpl-reader-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 11px;
  color: var(--gpl-muted);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.gpl-chip-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; }
.gpl-chip {
  max-width: 100%;
  height: 27px;
  overflow: hidden;
  padding: 0 9px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--gpl-card);
  color: var(--gpl-secondary);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gpl-chip:hover { border-color: color-mix(in srgb, var(--gpl-accent) 36%, var(--gpl-line)); color: var(--gpl-accent); }
.gpl-body {
  margin-top: 18px;
  color: var(--gpl-text);
  font-size: 13.5px;
  line-height: 1.9;
}
.gpl-body p { margin: 0 0 13px; white-space: pre-wrap; }
.gpl-body strong { color: var(--gpl-text); font-weight: 680; }
.gpl-body h2, .gpl-body h3, .gpl-body h4 {
  margin: 22px 0 9px;
  color: var(--gpl-text);
  font-weight: 680;
  line-height: 1.45;
}
.gpl-body h2 { font-size: 17px; }
.gpl-body h3 { font-size: 15px; }
.gpl-body h4 { font-size: 13.5px; }
.gpl-body ul, .gpl-body ol { margin: 0 0 14px; padding-left: 22px; }
.gpl-body li + li { margin-top: 5px; }
.gpl-table-wrap { margin: 14px 0 18px; overflow-x: auto; border: .5px solid var(--gpl-line); border-radius: 9px; }
.gpl-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 11px; }
.gpl-table th {
  padding: 7px 8px;
  border-bottom: .5px solid var(--gpl-line-strong);
  background: color-mix(in srgb, var(--gpl-tint-cool) 70%, var(--gpl-panel-2));
  color: var(--gpl-muted);
  font-weight: 600;
  text-align: left;
}
.gpl-table td { padding: 7px 8px; border-bottom: .5px solid var(--gpl-line); color: var(--gpl-secondary); vertical-align: top; }
.gpl-table tr:last-child td { border-bottom: 0; }
.gpl-asset {
  margin: 16px 0;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  overflow: hidden;
  background: var(--gpl-card);
}
.gpl-asset img { display: block; width: 100%; max-height: 720px; object-fit: contain; background: var(--dsw-alias-bg-base); }
.gpl-asset-state { padding: 26px 14px; color: var(--gpl-muted); font-size: 11px; text-align: center; }
.gpl-reader-foot {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: 28px;
  padding-top: 13px;
  border-top: .5px solid var(--gpl-line);
}
.gpl-foot-button {
  max-width: 48%;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--gpl-secondary);
  font-size: 10.5px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gpl-foot-button:last-child { text-align: right; }
.gpl-foot-button:hover { color: var(--gpl-accent); }
.gpl-foot-button:disabled { color: var(--gpl-muted); cursor: default; opacity: .5; }
.gpl-twin-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: .5px dashed var(--gpl-line);
}
.gpl-twin-label { color: var(--gpl-muted); font-size: 10px; }
.gpl-state {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--gpl-secondary);
  text-align: center;
}
.gpl-state-icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: var(--gpl-accent-soft);
  color: var(--gpl-accent);
}
.gpl-state-title { color: var(--gpl-text); font-size: 13px; font-weight: 650; }
.gpl-state-copy { max-width: 420px; font-size: 11px; line-height: 1.7; }
.gpl-skeleton { padding: 10px; }
.gpl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gpl-text) 5%, transparent), color-mix(in srgb, var(--gpl-text) 10%, transparent), color-mix(in srgb, var(--gpl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: gpl-shimmer 1.25s ease-in-out infinite;
}
.gpl-spin { animation: gpl-spin .9s linear infinite; }
@keyframes gpl-shimmer { to { background-position: -120% 0; } }
@keyframes gpl-spin { to { transform: rotate(360deg); } }
.gpl-mobile-tabs { display: none; align-items: center; gap: 3px; padding: 6px 10px; border-bottom: .5px solid var(--gpl-line); background: var(--gpl-panel); }
.gpl-mobile-tab {
  height: 28px;
  padding: 0 10px;
  border: .5px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--gpl-muted);
  font-size: 10.5px;
  cursor: pointer;
}
.gpl-mobile-tab[aria-selected="true"] { border-color: color-mix(in srgb, var(--gpl-accent) 28%, var(--gpl-line)); background: var(--gpl-accent-soft); color: var(--gpl-accent); font-weight: 600; }
.gpl-search-page { height: 100%; display: flex; flex-direction: column; min-height: 0; background: var(--dsw-alias-bg-base); }
.gpl-search-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border-bottom: .5px solid var(--gpl-line);
  background: color-mix(in srgb, var(--gpl-tint-cool) 52%, var(--gpl-panel));
}
.gpl-search-input { flex: 1 1 320px; min-width: 220px; }
.gpl-search-status {
  min-height: 34px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 12px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gpl-line);
  color: var(--gpl-muted);
  font-size: 10.5px;
}
.gpl-search-status strong { color: var(--gpl-text); font-family: var(--gpl-mono); }
.gpl-search-body { min-height: 0; flex: 1 1 auto; display: grid; grid-template-columns: 214px minmax(0, 1fr); overflow: hidden; }
.gpl-filters { min-height: 0; overflow-y: auto; border-right: .5px solid var(--gpl-line); background: color-mix(in srgb, var(--gpl-tint-mint) 44%, var(--gpl-panel)); }
.gpl-filter-section { padding: 8px 9px 10px; border-bottom: .5px solid var(--gpl-line); }
.gpl-filter-title { margin: 0 0 6px; color: var(--gpl-muted); font-size: 9.5px; font-weight: 650; letter-spacing: .03em; }
.gpl-filter-field { display: grid; gap: 4px; margin-top: 6px; }
.gpl-filter-field > span { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-filter-field select {
  width: 100%;
  height: 29px;
  min-width: 0;
  padding: 0 6px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 10px;
}
.gpl-facet {
  width: 100%;
  min-height: 28px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gpl-secondary);
  text-align: left;
  cursor: pointer;
}
.gpl-facet:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-facet-label { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px; }
.gpl-facet-count { flex: none; color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9px; }
.gpl-results { min-height: 0; overflow-y: auto; border-right: 0; }
.gpl-result {
  width: 100%;
  display: block;
  padding: 11px 14px;
  border: 0;
  border-bottom: .5px solid var(--gpl-line);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-result:nth-child(odd) { background: color-mix(in srgb, var(--gpl-info) 2.4%, transparent); }
.gpl-result:nth-child(even) { background: color-mix(in srgb, var(--gpl-ok) 2.4%, transparent); }
.gpl-result:hover { background: var(--gpl-accent-soft); box-shadow: inset 2px 0 0 var(--gpl-accent); }
.gpl-result-proposal { overflow: hidden; color: var(--gpl-muted); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.gpl-result-title { margin-top: 3px; color: var(--gpl-text); font-size: 12.5px; font-weight: 650; line-height: 1.45; }
.gpl-result-path { margin-top: 2px; color: var(--gpl-muted); font-size: 10px; line-height: 1.5; }
.gpl-result-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 5px; color: var(--gpl-muted); font-size: 9.5px; }
.gpl-snippet {
  display: -webkit-box;
  margin-top: 7px;
  overflow: hidden;
  color: var(--gpl-secondary);
  font-size: 11.5px;
  line-height: 1.7;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}
.gpl-snippet .gpl-mark { background: color-mix(in srgb, var(--gpl-accent) 24%, transparent); }
.gpl-load-more { display: flex; justify-content: center; padding: 14px; }
.gpl-index-page { height: 100%; min-height: 0; overflow-y: auto; padding: 14px; background: var(--dsw-alias-bg-base); }
.gpl-index-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.gpl-metric {
  min-height: 82px;
  padding: 11px 12px;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gpl-tint-cool) 50%, var(--gpl-card));
}
.gpl-metric:nth-child(2) { background: color-mix(in srgb, var(--gpl-tint-mint) 48%, var(--gpl-card)); }
.gpl-metric:nth-child(3) { background: color-mix(in srgb, var(--gpl-tint-warm) 46%, var(--gpl-card)); }
.gpl-metric:nth-child(4) { background: color-mix(in srgb, var(--gpl-tint-accent) 44%, var(--gpl-card)); }
.gpl-metric-label { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-metric-value {
  margin-top: 8px;
  color: var(--gpl-text);
  font-family: var(--gpl-mono);
  font-size: 23px;
  font-weight: 620;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.045em;
}
.gpl-metric-sub { margin-top: 3px; color: var(--gpl-muted); font-size: 9px; }
.gpl-panel-block {
  margin-top: 9px;
  padding: 12px;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: var(--gpl-card);
}
.gpl-block-head { display: flex; align-items: center; gap: 7px; margin-bottom: 9px; }
.gpl-block-title { min-width: 0; flex: 1 1 auto; color: var(--gpl-text); font-size: 12px; font-weight: 650; }
.gpl-issue-list { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.gpl-issue {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: var(--gpl-warn);
  font-size: 10.5px;
  line-height: 1.5;
}
.gpl-issue.is-ok { color: var(--gpl-ok); }
.gpl-log-tools { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 9px; }
.gpl-table-wrap { min-height: 0; overflow-x: auto; border: .5px solid var(--gpl-line); border-radius: 9px; background: var(--dsw-alias-bg-base); }
.gpl-log-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 10.5px; }
.gpl-log-table th {
  position: sticky;
  z-index: 2;
  top: 0;
  height: 31px;
  padding: 5px 8px;
  border-bottom: .5px solid var(--gpl-line-strong);
  background: color-mix(in srgb, var(--gpl-tint-cool) 72%, var(--gpl-panel-2));
  color: var(--gpl-muted);
  font-size: 9px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gpl-log-table td { height: 34px; padding: 6px 8px; border-bottom: .5px solid var(--gpl-line); color: var(--gpl-secondary); }
.gpl-log-table tr:nth-child(odd) { background: color-mix(in srgb, var(--gpl-info) 2.2%, transparent); }
.gpl-log-table tr:nth-child(even) { background: color-mix(in srgb, var(--gpl-ok) 2.2%, transparent); }
.gpl-log-table tr:hover { background: var(--gpl-accent-soft); }
.gpl-tag { display: inline-flex; min-height: 18px; align-items: center; padding: 0 5px; border-radius: 4px; background: var(--gpl-accent-soft); color: var(--gpl-accent); font-size: 9px; }
.gpl-tag.is-ok { background: color-mix(in srgb, var(--gpl-ok) 12%, transparent); color: var(--gpl-ok); }
.gpl-tag.is-warn { background: color-mix(in srgb, var(--gpl-warn) 12%, transparent); color: var(--gpl-warn); }
.gpl-code { color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9px; }
.gpl-empty-inline { padding: 30px 16px; color: var(--gpl-muted); font-size: 11px; text-align: center; }
.gpl-dialog-copy { display: grid; gap: 11px; color: var(--gpl-secondary); font-size: 12px; line-height: 1.65; }
.gpl-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gpl-field { min-width: 0; display: grid; gap: 4px; }
.gpl-field.is-full { grid-column: 1 / -1; }
.gpl-field-label { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-textarea { width: 100%; min-height: 78px; padding: 7px 8px; border: .5px solid var(--gpl-line-strong); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--gpl-text); font-size: 11px; line-height: 1.55; resize: vertical; }
.gpl-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
.gpl-danger-button {
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--gpl-danger) 48%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gpl-danger) 10%, transparent);
  color: var(--gpl-danger);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.gpl-danger-button:hover { background: color-mix(in srgb, var(--gpl-danger) 16%, transparent); }
.gpl-error { color: var(--gpl-danger); font-size: 10.5px; line-height: 1.5; }
.gpl-notice {
  position: absolute;
  z-index: 30;
  right: 16px;
  bottom: 16px;
  max-width: min(360px, calc(100% - 32px));
  padding: 8px 11px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-panel);
  color: var(--gpl-text);
  font-size: 11px;
}
.gpl-root :is(button, .gpl-result, .gpl-proposal-main):active { transform: translateY(1px); }
@container gaea-proposal (max-width: 1120px) {
  .gpl-workspace { grid-template-columns: 238px minmax(250px, 34%) minmax(0, 1fr); }
  .gpl-live { display: none; }
}
@container gaea-proposal (max-width: 900px) {
  .gpl-header { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "brand actions" "tabs tabs"; gap: 7px 10px; padding: 7px 10px; }
  .gpl-brand { grid-area: brand; }
  .gpl-header-actions { grid-area: actions; }
  .gpl-tabs { grid-area: tabs; width: 100%; }
  .gpl-workspace { display: block; }
  .gpl-mobile-tabs { display: flex; }
  .gpl-rail, .gpl-outline, .gpl-reader-pane { position: absolute; inset: 39px 0 0; border-right: 0; }
  .gpl-workspace[data-pane="list"] .gpl-rail,
  .gpl-workspace[data-pane="tree"] .gpl-outline,
  .gpl-workspace[data-pane="reader"] .gpl-reader-pane { display: flex; }
  .gpl-workspace[data-pane="list"] .gpl-outline,
  .gpl-workspace[data-pane="list"] .gpl-reader-pane,
  .gpl-workspace[data-pane="tree"] .gpl-rail,
  .gpl-workspace[data-pane="tree"] .gpl-reader-pane,
  .gpl-workspace[data-pane="reader"] .gpl-rail,
  .gpl-workspace[data-pane="reader"] .gpl-outline { display: none; }
  .gpl-proposal-actions { opacity: 1; }
  .gpl-article { padding: 18px 16px 30px; }
  .gpl-search-body { grid-template-columns: 190px minmax(0, 1fr); }
  .gpl-index-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container gaea-proposal (max-width: 620px) {
  .gpl-title { font-size: 14px; }
  .gpl-tab { padding: 0 8px; font-size: 10.5px; }
  .gpl-tab svg { display: none; }
  .gpl-search-page { overflow-y: auto; }
  .gpl-search-body { display: block; overflow: visible; }
  .gpl-filters { border-right: 0; border-bottom: .5px solid var(--gpl-line); }
  .gpl-results { overflow: visible; }
  .gpl-index-grid { grid-template-columns: 1fr 1fr; }
  .gpl-form-grid { grid-template-columns: 1fr; }
  .gpl-field.is-full { grid-column: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .gpl-root *, .gpl-root *::before, .gpl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`

const HOME_CSS = `
.gph-root {
  --gph-accent: var(--dsw-alias-state-business-primary);
  --gph-accent-soft: color-mix(in srgb, var(--gph-accent) 10%, transparent);
  --gph-line: var(--dsw-alias-border-l2);
  --gph-line-strong: var(--dsw-alias-border-l4);
  --gph-text: var(--dsw-alias-label-primary);
  --gph-secondary: var(--dsw-alias-label-secondary);
  --gph-muted: var(--dsw-alias-label-tertiary);
  --gph-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, var(--dsw-alias-bg-base));
  --gph-panel-2: var(--dsw-alias-bg-layer-2);
  --gph-ok: var(--dsw-alias-state-success-primary);
  --gph-warn: var(--dsw-alias-state-warn-primary);
  --gph-danger: var(--dsw-alias-state-error-primary);
  --gph-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  position: relative;
  height: 100%;
  min-height: 0;
  overflow: auto;
  background:
    radial-gradient(circle at 92% 2%, color-mix(in srgb, var(--gph-accent) 9%, transparent), transparent 34%),
    radial-gradient(circle at 3% 92%, color-mix(in srgb, var(--gph-ok) 5%, transparent), transparent 30%),
    var(--dsw-alias-bg-base);
  color: var(--gph-text);
  container-type: inline-size;
  container-name: gaea-proposal-home;
}
.gph-root *, .gph-root *::before, .gph-root *::after { box-sizing: border-box; }
.gph-root button, .gph-root input { font: inherit; }
.gph-root :is(button, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gph-accent));
  outline-offset: 2px;
}
.gph-root::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: .22;
  background-image:
    linear-gradient(color-mix(in srgb, var(--gph-text) 4%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--gph-text) 4%, transparent) 1px, transparent 1px);
  background-size: 42px 42px;
  mask-image: linear-gradient(to bottom, black, transparent 58%);
}
.gph-topbar {
  position: relative;
  z-index: 2;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 clamp(18px, 3vw, 42px);
  border-bottom: .5px solid var(--gph-line);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent);
  backdrop-filter: blur(12px);
}
.gph-top-mark {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gph-accent) 34%, var(--gph-line));
  border-radius: 8px;
  background: var(--gph-accent-soft);
  color: var(--gph-accent);
}
.gph-top-brand { min-width: 0; display: grid; gap: 1px; }
.gph-top-brand strong { font-size: 14px; font-weight: 680; letter-spacing: -.015em; }
.gph-top-brand span { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 8.5px; letter-spacing: .08em; }
.gph-top-spacer { flex: 1 1 auto; }
.gph-local {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--gph-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gph-local svg { color: var(--gph-ok); }
.gph-shell {
  position: relative;
  z-index: 1;
  width: min(100%, 1240px);
  min-height: calc(100% - 52px);
  margin: 0 auto;
  padding: clamp(28px, 4.8vw, 62px) clamp(20px, 4vw, 52px) 28px;
  display: flex;
  flex-direction: column;
}
.gph-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.26fr) minmax(280px, .74fr);
  align-items: center;
  gap: clamp(34px, 7vw, 92px);
}
.gph-copy { max-width: 760px; animation: gph-rise 360ms ease both; }
.gph-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--gph-accent);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: .08em;
}
.gph-copy h1 {
  margin: 17px 0 18px;
  color: var(--gph-text);
  font-size: clamp(36px, 4.4vw, 56px);
  font-weight: 690;
  line-height: 1.06;
  letter-spacing: -.055em;
  text-wrap: balance;
}
.gph-copy h1 span { color: var(--gph-secondary); font-weight: 470; white-space: nowrap; }
.gph-lead {
  max-width: 620px;
  margin: 0;
  color: var(--gph-secondary);
  font-size: 13.5px;
  line-height: 1.8;
}
.gph-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-top: 28px; }
.gph-primary,
.gph-secondary {
  min-height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 15px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 620;
  cursor: pointer;
  transition: transform 180ms ease, background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
}
.gph-primary {
  border: .5px solid var(--gph-text);
  background: var(--gph-text);
  color: var(--dsw-alias-bg-base);
}
.gph-primary:hover { transform: translateY(-1px); box-shadow: 0 10px 28px color-mix(in srgb, var(--gph-text) 13%, transparent); }
.gph-secondary {
  border: .5px solid var(--gph-line-strong);
  background: color-mix(in srgb, var(--gph-panel) 82%, transparent);
  color: var(--gph-text);
}
.gph-secondary:hover { border-color: color-mix(in srgb, var(--gph-accent) 36%, var(--gph-line)); background: var(--gph-accent-soft); }
.gph-primary:active, .gph-secondary:active, .gph-recent:active { transform: translateY(1px); }
.gph-footnote {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 12px;
  margin-top: 16px;
  color: var(--gph-muted);
  font-size: 9.5px;
}
.gph-footnote span { display: inline-flex; align-items: center; gap: 4px; }
.gph-snapshot {
  align-self: stretch;
  min-height: 294px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 0 3px 25px;
  border-left: .5px solid var(--gph-line-strong);
  animation: gph-rise 360ms 70ms ease both;
}
.gph-snapshot-label { color: var(--gph-muted); font-size: 9.5px; font-weight: 650; letter-spacing: .08em; }
.gph-metrics { display: grid; gap: 0; margin-top: 18px; }
.gph-metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 0;
  border-bottom: .5px solid var(--gph-line);
}
.gph-metric:last-child { border-bottom: 0; }
.gph-metric strong {
  color: var(--gph-text);
  font-family: var(--gph-mono);
  font-size: clamp(22px, 2.6vw, 31px);
  font-weight: 560;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.05em;
}
.gph-metric span { color: var(--gph-muted); font-size: 9.5px; white-space: nowrap; }
.gph-health {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  padding: 9px 10px;
  border: .5px solid var(--gph-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gph-panel-2) 38%, transparent);
  color: var(--gph-secondary);
  font-size: 10px;
}
.gph-health-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--gph-ok); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gph-ok) 10%, transparent); }
.gph-health.is-warn .gph-health-dot { background: var(--gph-warn); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gph-warn) 10%, transparent); }
.gph-health span:last-child { margin-left: auto; color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-lower {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(260px, .7fr);
  gap: clamp(26px, 5vw, 72px);
  margin-top: clamp(40px, 6vw, 74px);
  padding-top: 18px;
  border-top: .5px solid var(--gph-line);
}
.gph-section-head { display: flex; align-items: center; gap: 9px; margin-bottom: 6px; }
.gph-section-head h2 { margin: 0; font-size: 12px; font-weight: 660; }
.gph-section-head span { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-section-head button {
  margin-left: auto;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--gph-accent);
  font-size: 10px;
  cursor: pointer;
}
.gph-recent-list { display: grid; }
.gph-recent {
  min-width: 0;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 12px 2px;
  border: 0;
  border-bottom: .5px solid var(--gph-line);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gph-recent:hover { background: linear-gradient(90deg, var(--gph-accent-soft), transparent 72%); }
.gph-recent-index { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-recent-copy { min-width: 0; }
.gph-recent-title { overflow: hidden; color: var(--gph-text); font-size: 11.5px; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.gph-recent-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 4px; color: var(--gph-muted); font-size: 9px; }
.gph-recent svg { color: var(--gph-muted); transition: color 150ms ease, transform 150ms ease; }
.gph-recent:hover svg { color: var(--gph-accent); transform: translateX(2px); }
.gph-flow { padding-left: 23px; border-left: .5px solid var(--gph-line); }
.gph-steps { display: grid; margin: 4px 0 0; padding: 0; list-style: none; }
.gph-step {
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 10px;
  padding: 10px 0 13px;
}
.gph-step + .gph-step { border-top: .5px solid var(--gph-line); }
.gph-step-index { color: var(--gph-accent); font-family: var(--gph-mono); font-size: 9px; font-weight: 650; }
.gph-step strong { display: block; color: var(--gph-text); font-size: 10.5px; font-weight: 620; }
.gph-step p { margin: 3px 0 0; color: var(--gph-muted); font-size: 9.5px; line-height: 1.55; }
.gph-error {
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--gph-danger) 30%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gph-danger) 8%, transparent);
  color: var(--gph-danger);
  font-size: 10.5px;
}
.gph-root .gpl-spin { animation: gph-spin .9s linear infinite; }
.gph-empty {
  padding: 18px 0;
  color: var(--gph-muted);
  font-size: 10.5px;
  line-height: 1.65;
}
.gph-back {
  height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-secondary);
  font-size: 10.5px;
  cursor: pointer;
}
.gph-back:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
@keyframes gph-rise {
  from { opacity: 0; transform: translateY(9px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gph-spin { to { transform: rotate(360deg); } }
@container gaea-proposal-home (max-width: 880px) {
  .gph-hero { grid-template-columns: minmax(0, 1fr); gap: 34px; }
  .gph-snapshot { min-height: 0; padding: 18px 0 0; border-top: .5px solid var(--gph-line-strong); border-left: 0; }
  .gph-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 16px; }
  .gph-metric { display: grid; justify-content: start; gap: 5px; padding: 11px 0; }
  .gph-lower { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .gph-flow { padding: 18px 0 0; border-top: .5px solid var(--gph-line); border-left: 0; }
  .gph-steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .gph-step { grid-template-columns: 1fr; padding: 0; }
  .gph-step + .gph-step { padding-left: 14px; border-top: 0; border-left: .5px solid var(--gph-line); }
}
@container gaea-proposal-home (max-width: 580px) {
  .gph-topbar { padding-inline: 14px; }
  .gph-local { display: none; }
  .gph-shell { padding: 28px 16px 24px; }
  .gph-copy h1 { font-size: clamp(32px, 8.2vw, 42px); }
  .gph-actions { align-items: stretch; }
  .gph-primary, .gph-secondary { flex: 1 1 180px; }
  .gph-metrics { grid-template-columns: 1fr; }
  .gph-metric { display: flex; }
  .gph-steps { grid-template-columns: 1fr; }
  .gph-step { grid-template-columns: 28px minmax(0, 1fr); }
  .gph-step + .gph-step { padding: 10px 0 0; border-top: .5px solid var(--gph-line); border-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .gph-root *, .gph-root *::before, .gph-root *::after {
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

function formatChars(value: unknown): string {
  const n = finite(value)
  if (n < 10000) return `${formatNumber(n)} 字`
  return `${(n / 10000).toFixed(1)} 万字`
}

function statusTagClass(status: string): string {
  return status === '录入中' ? 'gpl-status is-pending' : 'gpl-status'
}

function useContainerWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const apply = () => setWidth(node.getBoundingClientRect().width)
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(apply)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

function Skeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="gpl-skeleton" role="status" aria-label="正在读取方案库">
      {Array.from({ length: rows }, (_, index) => <div className="gpl-skeleton-row" key={index} />)}
    </div>
  )
}

function StatePanel({ title, copy, tone = 'neutral', action }: {
  title: string
  copy: string
  tone?: 'neutral' | 'error'
  action?: ReactNode
}) {
  return (
    <div className="gpl-state" role={tone === 'error' ? 'alert' : 'status'}>
      <span className="gpl-state-icon">
        {tone === 'error' ? <IconWarningTriangleOutlineRegular size={18} /> : <IconFolderOpenOutlineRegular size={18} />}
      </span>
      <span className="gpl-state-title">{title}</span>
      <span className="gpl-state-copy">{copy}</span>
      {action}
    </div>
  )
}

function queryTerms(value: string): string[] {
  return value.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

function splitByTerms(text: string, terms: string[]): Array<{ text: string; hit: boolean }> {
  const list = terms.map((term) => term.trim()).filter(Boolean)
  if (!list.length) return text ? [{ text, hit: false }] : []
  const low = text.toLowerCase()
  const spans: Array<{ start: number; end: number }> = []
  for (const term of list) {
    const needle = term.toLowerCase()
    for (let at = low.indexOf(needle); at >= 0; at = low.indexOf(needle, at + needle.length)) {
      spans.push({ start: at, end: at + needle.length })
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Array<{ text: string; hit: boolean }> = []
  let last = 0
  for (const span of spans) {
    if (span.end <= last) continue
    if (span.start > last) out.push({ text: text.slice(last, span.start), hit: false })
    out.push({ text: text.slice(span.start, span.end), hit: true })
    last = span.end
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false })
  return out
}

function HighlightText({ text, terms }: { text: string; terms: string[] }) {
  return <>{splitByTerms(text, terms).map((part, index) => part.hit
    ? <mark className="gpl-mark" key={index}>{part.text}</mark>
    : <span key={index}>{part.text}</span>)}</>
}

function InlineText({ text, terms }: { text: string; terms: string[] }) {
  const pieces = text.split(/(\*\*[^*]+\*\*)/g)
  return <>{pieces.map((piece, index) => {
    const bold = piece.startsWith('**') && piece.endsWith('**')
    const value = bold ? piece.slice(2, -2) : piece
    return bold
      ? <strong key={index}><HighlightText text={value} terms={terms} /></strong>
      : <HighlightText key={index} text={value} terms={terms} />
  })}</>
}

function splitSnippet(text: string): Array<{ text: string; hit: boolean }> {
  const out: Array<{ text: string; hit: boolean }> = []
  const re = /【([^【】]*)】/g
  let last = 0
  for (let match = re.exec(text); match; match = re.exec(text)) {
    if (match.index > last) out.push({ text: text.slice(last, match.index), hit: false })
    out.push({ text: match[1], hit: true })
    last = match.index + match[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false })
  return out
}

function Snippet({ text }: { text: string }) {
  return (
    <div className="gpl-snippet">
      {splitSnippet(text).map((part, index) => part.hit
        ? <mark className="gpl-mark" key={index}>{part.text}</mark>
        : <span key={index}>{part.text}</span>)}
    </div>
  )
}

function hasChildren(outline: SectionNode[], id: number): boolean {
  const index = outline.findIndex((node) => node.ID === id)
  return index >= 0 && index + 1 < outline.length && outline[index + 1].Level === outline[index].Level + 1
}

function parentOf(outline: SectionNode[], id: number): number | null {
  const index = outline.findIndex((node) => node.ID === id)
  if (index < 0) return null
  for (let i = index - 1; i >= 0; i -= 1) {
    if (outline[i].Level < outline[index].Level) return outline[i].ID
  }
  return null
}

function ancestorsOf(outline: SectionNode[], id: number): number[] {
  const out: number[] = []
  let current = parentOf(outline, id)
  let guard = 0
  while (current !== null && guard < 64) {
    out.push(current)
    current = parentOf(outline, current)
    guard += 1
  }
  return out
}

function initialCollapsed(outline: SectionNode[]): Set<number> {
  const collapsed = new Set<number>()
  for (let i = 0; i < outline.length - 1; i += 1) {
    if (outline[i].Level >= 2 && outline[i + 1].Level === outline[i].Level + 1) collapsed.add(outline[i].ID)
  }
  return collapsed
}

function expandAncestors(collapsed: ReadonlySet<number>, outline: SectionNode[], id: number): Set<number> {
  const next = new Set(collapsed)
  for (const ancestor of ancestorsOf(outline, id)) next.delete(ancestor)
  return next
}

function visibleRows(outline: SectionNode[], collapsed: ReadonlySet<number>): Array<{ node: SectionNode; depth: number }> {
  const out: Array<{ node: SectionNode; depth: number }> = []
  let hiddenBelow = 0
  for (const node of outline) {
    if (hiddenBelow && node.Level > hiddenBelow) continue
    hiddenBelow = 0
    out.push({ node, depth: node.Level - 1 })
    if (collapsed.has(node.ID)) hiddenBelow = node.Level
  }
  return out
}

function filterTree(outline: SectionNode[], keyword: string): Set<number> {
  const keep = new Set<number>()
  const terms = queryTerms(keyword)
  if (!terms.length) return keep
  outline.forEach((node, index) => {
    const hay = `${node.Title}\n${node.TitlePath}`.toLowerCase()
    if (!terms.every((term) => hay.includes(term))) return
    keep.add(node.ID)
    let level = node.Level
    for (let i = index - 1; i >= 0 && level > 1; i -= 1) {
      if (outline[i].Level < level) {
        keep.add(outline[i].ID)
        level = outline[i].Level
      }
    }
  })
  return keep
}

function stepRow(rows: Array<{ node: SectionNode }>, currentId: number | null, delta: number): number | null {
  if (!rows.length) return null
  const index = rows.findIndex((row) => row.node.ID === currentId)
  if (index < 0) return rows[0].node.ID
  return rows[Math.min(rows.length - 1, Math.max(0, index + delta))].node.ID
}

function sortProposals(rows: ProposalSummary[], key: SortKey): ProposalSummary[] {
  return [...rows].sort((a, b) => {
    if (key === 'title') return a.Title.localeCompare(b.Title, 'zh-Hans-CN', { numeric: true })
    if (key === 'sections') return b.Sections - a.Sections
    if (key === 'chars') return b.Chars - a.Chars
    return String(b.UpdatedAt || '').localeCompare(String(a.UpdatedAt || ''))
  })
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line)
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')))
}

function TextBlocks({ text, terms }: { text: string; terms: string[] }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const raw = lines[i]
    const trimmed = raw.trim()
    if (!trimmed) { i += 1; continue }

    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const header = parseTableRow(trimmed)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i]))
        i += 1
      }
      blocks.push(
        <div className="gpl-table-wrap" key={`table-${i}`}>
          <table className="gpl-table">
            <thead><tr>{header.map((cell, index) => <th key={index}><InlineText text={cell} terms={terms} /></th>)}</tr></thead>
            <tbody>{rows.map((row, rowIndex) => (
              <tr key={rowIndex}>{header.map((_, cellIndex) => (
                <td key={cellIndex}><InlineText text={row[cellIndex] || ''} terms={terms} /></td>
              ))}</tr>
            ))}</tbody>
          </table>
        </div>,
      )
      continue
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      const level = Math.min(4, heading[1].length + 1)
      const Tag = `h${level}` as 'h2' | 'h3' | 'h4'
      blocks.push(<Tag key={`heading-${i}`}><InlineText text={heading[2]} terms={terms} /></Tag>)
      i += 1
      continue
    }

    if (/^([-*+]|\d+[.)])\s+/.test(trimmed)) {
      const ordered = /^\d+[.)]\s+/.test(trimmed)
      const items: string[] = []
      while (i < lines.length && /^([-*+]|\d+[.)])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*+]|\d+[.)])\s+/, ''))
        i += 1
      }
      const ListTag = ordered ? 'ol' : 'ul'
      blocks.push(<ListTag key={`list-${i}`}>{items.map((item, index) => (
        <li key={index}><InlineText text={item} terms={terms} /></li>
      ))}</ListTag>)
      continue
    }

    const paragraph: string[] = [raw]
    i += 1
    while (i < lines.length) {
      const next = lines[i].trim()
      if (!next || next.startsWith('|') || /^#{1,6}\s+/.test(next) || /^([-*+]|\d+[.)])\s+/.test(next)) break
      paragraph.push(lines[i])
      i += 1
    }
    blocks.push(<p key={`paragraph-${i}`}>{paragraph.map((line, index) => (
      <span key={index}><InlineText text={line} terms={terms} />{index < paragraph.length - 1 ? <br /> : null}</span>
    ))}</p>)
  }
  return <>{blocks}</>
}

function ProposalAsset({ assetRef }: { assetRef: string }) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    setSrc('')
    setError('')
    api<{ dataUrl: string }>(`/asset?ref=${encodeURIComponent(assetRef)}`)
      .then((payload) => { if (alive) setSrc(payload.dataUrl || '') })
      .catch((reason) => { if (alive) setError(messageOf(reason)) })
    return () => { alive = false }
  }, [assetRef])
  return (
    <figure className="gpl-asset">
      {src ? <img src={src} alt="方案正文图片" loading="lazy" /> : (
        <div className="gpl-asset-state">{error ? `图片读取失败：${error}` : '图片读取中…'}</div>
      )}
    </figure>
  )
}

function ProposalBody({ body, terms }: { body: string; terms: string[] }) {
  const pieces: ReactNode[] = []
  const re = /!\[([^\]]*)\]\((gaea-asset:\/\/[0-9a-fA-F]{64})\)|(gaea-asset:\/\/[0-9a-fA-F]{64})/g
  let last = 0
  let index = 0
  for (let match = re.exec(body); match; match = re.exec(body)) {
    if (match.index > last) pieces.push(<TextBlocks key={`text-${index}`} text={body.slice(last, match.index)} terms={terms} />)
    const assetRef = match[2] || match[3]
    pieces.push(<ProposalAsset key={`asset-${index}`} assetRef={assetRef} />)
    last = match.index + match[0].length
    index += 1
  }
  if (last < body.length) pieces.push(<TextBlocks key={`text-${index}`} text={body.slice(last)} terms={terms} />)
  return <div className="gpl-body">{pieces}</div>
}

function ProposalList({
  proposals,
  selectedName,
  listFilter,
  sortKey,
  onFilter,
  onSort,
  onSelect,
  onEdit,
  onDelete,
}: {
  proposals: ProposalSummary[]
  selectedName: string | null
  listFilter: string
  sortKey: SortKey
  onFilter: (value: string) => void
  onSort: (value: SortKey) => void
  onSelect: (proposal: ProposalSummary) => void
  onEdit: (proposal: ProposalSummary) => void
  onDelete: (proposal: ProposalSummary) => void
}) {
  return (
    <>
      <div className="gpl-pane-head">
        <span className="gpl-pane-title">方案清单</span>
        <span className="gpl-count">{proposals.length}</span>
      </div>
      <div className="gpl-tools">
        <Input
          className="gpl-input"
          value={listFilter}
          onChange={(event) => onFilter(event.target.value)}
          placeholder="筛选方案、类型、年度"
          aria-label="筛选方案清单"
          icon={<IconSearchOutlineRegular size={13} />}
        />
        <div className="gpl-tool-row">
          <select className="gpl-select" value={sortKey} onChange={(event) => onSort(event.target.value as SortKey)} aria-label="方案排序">
            <option value="updated">最近更新</option>
            <option value="title">标题顺序</option>
            <option value="sections">标题节点最多</option>
            <option value="chars">正文字数最多</option>
          </select>
        </div>
      </div>
      <div className="gpl-rail-scroll">
        {proposals.map((proposal) => {
          const active = proposal.Name === selectedName
          return (
            <div className={`gpl-proposal${active ? ' is-active' : ''}`} key={proposal.Name}>
              <button
                type="button"
                className="gpl-proposal-main"
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelect(proposal)}
              >
                <span className="gpl-proposal-title">{proposal.Title}</span>
                {proposal.Summary && <span className="gpl-proposal-summary">{proposal.Summary}</span>}
                <span className="gpl-proposal-meta">
                  <span className={statusTagClass(proposal.Status)}>{proposal.Status}</span>
                  {proposal.ProjectType && <span>{proposal.ProjectType}</span>}
                  {proposal.Year && <span>{proposal.Year}</span>}
                </span>
                <span className="gpl-proposal-meta">
                  <span>{formatNumber(proposal.Sections)} 节</span>
                  <span>{formatChars(proposal.Chars)}</span>
                  {proposal.IndexTotal > proposal.IndexDone && <span>索引 {proposal.IndexDone}/{proposal.IndexTotal}</span>}
                </span>
              </button>
              <div className="gpl-proposal-actions">
                <button className="gpl-icon" type="button" title="编辑方案信息" aria-label={`编辑方案 ${proposal.Title}`} onClick={() => onEdit(proposal)}>
                  <IconEditOutlineRegular size={13} />
                </button>
                <button className="gpl-icon is-danger" type="button" title="删除方案" aria-label={`删除方案 ${proposal.Title}`} onClick={() => onDelete(proposal)}>
                  <IconTrashOutlineRegular size={13} />
                </button>
              </div>
            </div>
          )
        })}
        {proposals.length === 0 && <div className="gpl-empty-inline">没有匹配的方案。</div>}
      </div>
    </>
  )
}

function OutlinePane({
  proposal,
  outline,
  phase,
  error,
  currentId,
  treeFilter,
  collapsed,
  onFilter,
  onOpen,
  onToggle,
  onExpandAll,
  onCollapse,
  onRetry,
}: {
  proposal: ProposalSummary | null
  outline: SectionNode[]
  phase: LoadPhase
  error: string
  currentId: number | null
  treeFilter: string
  collapsed: Set<number>
  onFilter: (value: string) => void
  onOpen: (node: SectionNode) => void
  onToggle: (id: number) => void
  onExpandAll: () => void
  onCollapse: () => void
  onRetry: () => void
}) {
  const keep = useMemo(() => treeFilter.trim() ? filterTree(outline, treeFilter) : null, [outline, treeFilter])
  const terms = useMemo(() => queryTerms(treeFilter), [treeFilter])
  const rows = useMemo(() => keep
    ? outline.filter((node) => keep.has(node.ID)).map((node) => ({ node, depth: node.Level - 1 }))
    : visibleRows(outline, collapsed), [outline, collapsed, keep, treeFilter])
  const treeRef = useRef<HTMLUListElement>(null)

  const focusNode = (id: number) => {
    requestAnimationFrame(() => {
      treeRef.current?.querySelector<HTMLElement>(`[data-node-id="${id}"] .gpl-node-label`)?.focus()
    })
  }

  const move = (id: number | null) => {
    if (id === null) return
    const row = outline.find((node) => node.ID === id)
    if (!row) return
    onOpen(row)
    focusNode(id)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (!rows.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); move(stepRow(rows, currentId, 1)); return }
    if (event.key === 'ArrowUp') { event.preventDefault(); move(stepRow(rows, currentId, -1)); return }
    if (event.key === 'Home') { event.preventDefault(); move(rows[0].node.ID); return }
    if (event.key === 'End') { event.preventDefault(); move(rows[rows.length - 1].node.ID); return }
    if (currentId === null) return
    const current = outline.find((node) => node.ID === currentId)
    if (!current) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      if (collapsed.has(current.ID)) onToggle(current.ID)
      else {
        const index = outline.findIndex((node) => node.ID === current.ID)
        if (index >= 0 && index + 1 < outline.length && outline[index + 1].Level > current.Level) move(outline[index + 1].ID)
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      if (!collapsed.has(current.ID) && hasChildren(outline, current.ID)) onToggle(current.ID)
      else move(parentOf(outline, current.ID))
    }
  }

  return (
    <>
      <div className="gpl-pane-head">
        <span className="gpl-pane-title" title={proposal?.Title}>{proposal?.Title || '标题树'}</span>
        <span className="gpl-count">{outline.length}</span>
      </div>
      {phase === 'ready' && outline.length > 0 && (
        <div className="gpl-tools">
          <Input
            className="gpl-input"
            value={treeFilter}
            onChange={(event) => onFilter(event.target.value)}
            placeholder="筛选标题"
            aria-label="筛选标题"
            icon={<IconSearchOutlineRegular size={13} />}
          />
          <div className="gpl-tool-row">
            <Button size="sm" variant="outline" onClick={onExpandAll}>全部展开</Button>
            <Button size="sm" variant="outline" onClick={onCollapse}>收起</Button>
            {treeFilter && <span className="gpl-count">{rows.length} 项</span>}
          </div>
        </div>
      )}
      <div className="gpl-outline-scroll">
        {phase === 'loading' && <Skeleton rows={10} />}
        {phase === 'failed' && (
          <StatePanel title="标题树读取失败" copy={error} tone="error" action={<Button size="sm" variant="outline" onClick={onRetry}>重试</Button>} />
        )}
        {phase === 'idle' && <StatePanel title="选择一份方案" copy="在左侧方案清单里选择方案后，这里会显示一至四级标题树。" />}
        {phase === 'ready' && outline.length === 0 && <StatePanel title="这份方案还没有标题节点" copy="可在方案会话里用 proposal_save 重新录入或补充结构。" />}
        {phase === 'ready' && outline.length > 0 && rows.length === 0 && (
          <StatePanel title="没有匹配的标题" copy="换个关键词，或清空标题筛选。" />
        )}
        {phase === 'ready' && rows.length > 0 && (
          <ul className="gpl-tree" role="tree" aria-label={`${proposal?.Title || ''} 标题树`} ref={treeRef} onKeyDown={onKeyDown}>
            {rows.map(({ node, depth }) => {
              const active = node.ID === currentId
              const expandable = hasChildren(outline, node.ID)
              const open = expandable && !collapsed.has(node.ID)
              return (
                <li
                  className={`gpl-node${active ? ' is-active' : ''}${node.Level === 1 ? ' is-l1' : ''}`}
                  role="treeitem"
                  aria-level={node.Level}
                  aria-selected={active}
                  aria-expanded={expandable ? open : undefined}
                  data-node-id={node.ID}
                  key={node.ID}
                >
                  <span className="gpl-node-indent" style={{ width: depth * 15 }} aria-hidden="true" />
                  {expandable ? (
                    <button
                      type="button"
                      className="gpl-icon gpl-caret"
                      aria-label={open ? `收起 ${node.Title}` : `展开 ${node.Title}`}
                      aria-expanded={open}
                      tabIndex={-1}
                      onClick={() => onToggle(node.ID)}
                    >
                      {open ? <IconChevronDownOutlineRegular size={12} /> : <IconChevronRightOutlineRegular size={12} />}
                    </button>
                  ) : <span className="gpl-caret" aria-hidden="true" />}
                  <button
                    type="button"
                    className="gpl-node-label"
                    tabIndex={active || (currentId === null && node.ID === rows[0]?.node.ID) ? 0 : -1}
                    title={node.TitlePath}
                    onClick={() => {
                      if (expandable && collapsed.has(node.ID) && !active) onToggle(node.ID)
                      onOpen(node)
                    }}
                  >
                    <span className="gpl-node-title"><HighlightText text={node.Title} terms={terms} /></span>
                    <span className="gpl-node-chars">{node.Chars ? formatChars(node.Chars) : ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}

function ReaderPane({
  proposal,
  outline,
  read,
  phase,
  error,
  terms,
  onRetry,
  onOpenNode,
  onOpenTwin,
}: {
  proposal: ProposalSummary | null
  outline: SectionNode[]
  read: ReadResult | null
  phase: LoadPhase
  error: string
  terms: string[]
  onRetry: () => void
  onOpenNode: (node: SectionNode) => void
  onOpenTwin: (twin: Twin) => void
}) {
  const [twins, setTwins] = useState<Twin[]>([])
  const currentIndex = read ? outline.findIndex((node) => node.ID === read.Section.ID) : -1
  const previous = currentIndex > 0 ? outline[currentIndex - 1] : null
  const next = currentIndex >= 0 && currentIndex < outline.length - 1 ? outline[currentIndex + 1] : null

  useEffect(() => {
    const id = read?.Section.ID
    if (!id) { setTwins([]); return }
    let alive = true
    api<{ twins: Twin[] | null }>(`/twins?id=${id}`)
      .then((payload) => { if (alive) setTwins(payload.twins || []) })
      .catch(() => { if (alive) setTwins([]) })
    return () => { alive = false }
  }, [read?.Section.ID])

  return (
    <>
      <div className="gpl-reader-head">
        <div className="gpl-crumbs">
          <span>{proposal?.Title || '方案'}</span>
          <IconChevronRightOutlineRegular size={10} />
          <span>{read?.Section.Title || '正文'}</span>
        </div>
      </div>
      <div className="gpl-reader-scroll">
        {phase === 'idle' && <StatePanel title="选择一个标题" copy="从中间标题树选择小节，或从内容检索定位到具体段落。" />}
        {phase === 'loading' && <div className="gpl-article"><Skeleton rows={12} /></div>}
        {phase === 'failed' && (
          <StatePanel
            title="小节读取失败"
            copy={error}
            tone="error"
            action={<Button size="sm" variant="outline" onClick={onRetry}>重试</Button>}
          />
        )}
        {phase === 'ready' && read && (
          <article className="gpl-article">
            <nav className="gpl-crumbs" aria-label="标题路径">
              {read.Section.TitlePath.split(' › ').map((crumb, index, all) => (
                <span key={index}>{crumb}{index < all.length - 1 ? ' › ' : ''}</span>
              ))}
            </nav>
            <h1 className="gpl-reader-title">{read.Section.Title}</h1>
            <div className="gpl-reader-meta">
              <span>{read.Proposal.ProjectType || '未标注类型'}</span>
              <span>{read.Proposal.Year || '未标注年度'}</span>
              <span>{formatChars(read.Section.Chars)}</span>
              {read.Section.Level > 0 && <span>{read.Section.Level} 级标题</span>}
              {read.Children && read.Children.length > 0 && <span>{read.Children.length} 个直属子节</span>}
            </div>
            {read.Children && read.Children.length > 0 && (
              <div className="gpl-chip-row" aria-label="直属子节">
                {read.Children.map((child) => (
                  <button
                    type="button"
                    className="gpl-chip"
                    key={child.id}
                    title={child.title}
                    onClick={() => {
                      const node = outline.find((row) => row.ID === child.id)
                      if (node) onOpenNode(node)
                    }}
                  >
                    {child.title} · {formatChars(child.chars)}
                  </button>
                ))}
              </div>
            )}
            {read.Section.Body.trim()
              ? <ProposalBody body={read.Section.Body} terms={terms} />
              : <p className="gpl-body">本节标题下没有直接正文{read.Children && read.Children.length > 0 ? '，内容在子节里' : '。'}。</p>}
            {twins.length > 0 && (
              <div className="gpl-twin-row" aria-label="其他方案同题小节">
                <span className="gpl-twin-label">同题对照</span>
                {twins.map((twin) => (
                  <button type="button" className="gpl-chip" key={`${twin.proposalName}:${twin.sectionId}`} title={twin.titlePath} onClick={() => onOpenTwin(twin)}>
                    {twin.proposalTitle} · {twin.title}
                  </button>
                ))}
              </div>
            )}
            <div className="gpl-reader-foot">
              <button className="gpl-foot-button" type="button" disabled={!previous} onClick={() => previous && onOpenNode(previous)}>
                {previous ? `上一节：${previous.Title}` : '已是第一节'}
              </button>
              <button className="gpl-foot-button" type="button" disabled={!next} onClick={() => next && onOpenNode(next)}>
                {next ? `下一节：${next.Title}` : '已是最后一节'}
              </button>
            </div>
          </article>
        )}
      </div>
    </>
  )
}

function ArchiveWorkspace({
  proposals,
  phase,
  error,
  refreshKey,
  openTarget,
  onTargetConsumed,
  onReload,
  onEdit,
  onDelete,
}: {
  proposals: ProposalSummary[]
  phase: LoadPhase
  error: string
  refreshKey: number
  openTarget: OpenTarget | null
  onTargetConsumed: () => void
  onReload: () => void
  onEdit: (proposal: ProposalSummary) => void
  onDelete: (proposal: ProposalSummary) => void
}) {
  const { ref, width } = useContainerWidth<HTMLDivElement>()
  const narrow = width > 0 && width <= 900
  const [pane, setPane] = useState<ArchivePane>('tree')
  const [listFilter, setListFilter] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('updated')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [outline, setOutline] = useState<SectionNode[]>([])
  const [outlinePhase, setOutlinePhase] = useState<LoadPhase>('idle')
  const [outlineError, setOutlineError] = useState('')
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())
  const [treeFilter, setTreeFilter] = useState('')
  const [currentId, setCurrentId] = useState<number | null>(null)
  const [read, setRead] = useState<ReadResult | null>(null)
  const [readPhase, setReadPhase] = useState<LoadPhase>('idle')
  const [readError, setReadError] = useState('')
  const [terms, setTerms] = useState<string[]>([])
  const outlineSeq = useRef(0)
  const readSeq = useRef(0)

  const filtered = useMemo(() => {
    const needle = listFilter.trim().toLowerCase()
    const rows = needle
      ? proposals.filter((proposal) => [proposal.Title, proposal.ProjectType, proposal.Year, proposal.Summary, proposal.Status]
        .some((value) => String(value || '').toLowerCase().includes(needle)))
      : proposals
    return sortProposals(rows, sortKey)
  }, [proposals, listFilter, sortKey])
  const selected = proposals.find((proposal) => proposal.Name === selectedName) || null

  const openSection = useCallback(async (node: SectionNode, nextTerms: string[] = []) => {
    const seq = ++readSeq.current
    setCurrentId(node.ID)
    setReadPhase('loading')
    setReadError('')
    setTerms(nextTerms)
    try {
      const payload = await api<{ read: ReadResult }>(`/section?id=${node.ID}&limit=-1`)
      if (seq !== readSeq.current) return
      setRead(payload.read)
      setReadPhase('ready')
      if (narrow) setPane('reader')
    } catch (reason) {
      if (seq !== readSeq.current) return
      setReadError(messageOf(reason))
      setReadPhase('failed')
    }
  }, [narrow])

  const openProposal = useCallback(async (name: string, focusId = 0, nextTerms: string[] = []) => {
    const seq = ++outlineSeq.current
    readSeq.current += 1
    setSelectedName(name)
    setOutlinePhase('loading')
    setOutlineError('')
    setOutline([])
    setCurrentId(null)
    setRead(null)
    setReadPhase('idle')
    setTreeFilter('')
    setTerms(nextTerms)
    try {
      const payload = await api<{ sections: SectionNode[] | null }>(`/outline?name=${encodeURIComponent(name)}`)
      if (seq !== outlineSeq.current) return
      const sections = payload.sections || []
      let nextCollapsed = initialCollapsed(sections)
      if (focusId > 0) nextCollapsed = expandAncestors(nextCollapsed, sections, focusId)
      setOutline(sections)
      setCollapsed(nextCollapsed)
      setOutlinePhase('ready')
      const target = sections.find((node) => node.ID === focusId) || sections[0]
      if (target) await openSection(target, nextTerms)
    } catch (reason) {
      if (seq !== outlineSeq.current) return
      setOutlineError(messageOf(reason))
      setOutlinePhase('failed')
    }
  }, [openSection])

  useEffect(() => {
    if (phase !== 'ready' || proposals.length === 0) return
    if (selectedName && proposals.some((proposal) => proposal.Name === selectedName)) return
    void openProposal(proposals[0].Name)
  }, [phase, proposals, selectedName, openProposal])

  useEffect(() => {
    if (!openTarget) return
    void openProposal(openTarget.name, openTarget.sectionId, openTarget.terms)
      .finally(() => {
        onTargetConsumed()
        if (narrow) setPane(openTarget.sectionId > 0 ? 'reader' : 'tree')
      })
  }, [openTarget?.nonce])

  useEffect(() => {
    if (!refreshKey || !selectedName) return
    void openProposal(selectedName, currentId || 0, terms)
  }, [refreshKey])

  const toggle = (id: number) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openNode = (node: SectionNode, nextTerms: string[] = terms) => {
    setCollapsed((current) => expandAncestors(current, outline, node.ID))
    void openSection(node, nextTerms)
  }

  return (
    <div className="gpl-workspace" data-pane={pane} ref={ref}>
      <div className="gpl-mobile-tabs" role="tablist" aria-label="方案库视图">
        {([['list', '方案'], ['tree', '目录'], ['reader', '正文']] as Array<[ArchivePane, string]>).map(([key, label]) => (
          <button
            type="button"
            role="tab"
            className="gpl-mobile-tab"
            aria-selected={pane === key}
            key={key}
            onClick={() => setPane(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <aside className="gpl-rail" aria-label="方案清单">
        {phase === 'loading' && <Skeleton rows={10} />}
        {phase === 'failed' && (
          <StatePanel title="方案库读取失败" copy={`${error}；这不是空库。`} tone="error" action={<Button size="sm" variant="outline" onClick={onReload}>重试</Button>} />
        )}
        {phase === 'ready' && (
          <ProposalList
            proposals={filtered}
            selectedName={selectedName}
            listFilter={listFilter}
            sortKey={sortKey}
            onFilter={setListFilter}
            onSort={setSortKey}
            onSelect={(proposal) => {
              if (narrow) setPane('tree')
              void openProposal(proposal.Name)
            }}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        )}
      </aside>
      <section className="gpl-outline" aria-label="标题树">
        <OutlinePane
          proposal={selected}
          outline={outline}
          phase={outlinePhase}
          error={outlineError}
          currentId={currentId}
          treeFilter={treeFilter}
          collapsed={collapsed}
          onFilter={setTreeFilter}
          onOpen={(node) => {
            if (narrow) setPane('reader')
            openNode(node)
          }}
          onToggle={toggle}
          onExpandAll={() => setCollapsed(new Set())}
          onCollapse={() => setCollapsed(initialCollapsed(outline))}
          onRetry={() => selectedName && void openProposal(selectedName, currentId || 0, terms)}
        />
      </section>
      <section className="gpl-reader-pane" aria-label="小节正文">
        <ReaderPane
          proposal={selected}
          outline={outline}
          read={read}
          phase={readPhase}
          error={readError}
          terms={terms}
          onRetry={() => {
            const node = outline.find((row) => row.ID === currentId)
            if (node) void openSection(node, terms)
          }}
          onOpenNode={(node) => {
            if (narrow) setPane('reader')
            openNode(node)
          }}
          onOpenTwin={(twin) => void openProposal(twin.proposalName, twin.sectionId)}
        />
      </section>
    </div>
  )
}

function SearchWorkspace({
  proposals,
  onOpenHit,
}: {
  proposals: ProposalSummary[]
  onOpenHit: (hit: SearchHit) => void
}) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<'all' | 'title'>('all')
  const [projectType, setProjectType] = useState('')
  const [year, setYear] = useState('')
  const [level, setLevel] = useState(0)
  const [sort, setSort] = useState<'' | 'doc'>('')
  const [proposalFilter, setProposalFilter] = useState('')
  const [phase, setPhase] = useState<LoadPhase>('idle')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [hits, setHits] = useState<SearchHit[]>([])
  const [error, setError] = useState('')
  const seq = useRef(0)

  const types = useMemo(() => Array.from(new Set(proposals.map((proposal) => proposal.ProjectType).filter(Boolean))).sort(), [proposals])
  const years = useMemo(() => Array.from(new Set(proposals.map((proposal) => proposal.Year).filter(Boolean))).sort().reverse(), [proposals])

  const run = async (more = false, override: {
    input?: string
    proposalFilter?: string
  } = {}) => {
    const q = (more ? query : (override.input ?? input)).trim()
    if (!q) {
      setResult(null)
      setHits([])
      setPhase('idle')
      return
    }
    const requestId = ++seq.current
    setQuery(q)
    setPhase('loading')
    setError('')
    if (!more) setHits([])
    const params = new URLSearchParams({ query: q, limit: String(SEARCH_PAGE), offset: String(more ? hits.length : 0) })
    if (scope === 'title') params.set('scope', 'title')
    if (projectType) params.set('project_type', projectType)
    if (year) params.set('year', year)
    if (level) params.set('level', String(level))
    const useProposalFilter = override.proposalFilter ?? proposalFilter
    if (useProposalFilter) params.set('proposal', useProposalFilter)
    if (sort) params.set('sort', sort)
    params.set('facets', '1')
    try {
      const payload = await api<{ result: SearchResult }>(`/search?${params.toString()}`)
      if (requestId !== seq.current) return
      setResult(payload.result)
      setHits((current) => more ? [...current, ...(payload.result.hits || [])] : (payload.result.hits || []))
      setPhase('ready')
    } catch (reason) {
      if (requestId !== seq.current) return
      setError(messageOf(reason))
      setPhase('failed')
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void run(false)
  }

  return (
    <div className="gpl-search-page">
      <form className="gpl-search-head" role="search" onSubmit={submit}>
        <Input
          className="gpl-input gpl-search-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="输入专业词、问题或章节名，例如：地下水监测 污染"
          aria-label="检索方案库"
          icon={<IconSearchOutlineRegular size={14} />}
        />
        <select className="gpl-select" value={scope} onChange={(event) => setScope(event.target.value as 'all' | 'title')} aria-label="检索范围">
          <option value="all">全文匹配</option>
          <option value="title">只搜标题</option>
        </select>
        <Button size="sm" variant="primary" disabled={!input.trim() || phase === 'loading'} onClick={() => void run(false)}>搜索</Button>
      </form>
      <div className="gpl-search-status" aria-live="polite">
        {phase === 'idle' && <span>按标题树定位，按正文内容取材。多个关键词用空格分隔。</span>}
        {phase === 'loading' && <span><IconRefreshOutlineRegular size={12} className="gpl-spin" /> 正在检索「{query}」…</span>}
        {phase === 'failed' && <span role="alert" className="gpl-error">检索失败：{error}</span>}
        {phase === 'ready' && result && (
          <>
            <span>「{query}」共 <strong>{formatNumber(result.total)}</strong> 处命中</span>
            <span>{result.mode === 'title' ? '标题匹配' : result.mode === 'hybrid' ? '全文 + 语义' : '全文匹配'}</span>
            {result.note && <span>{result.note}</span>}
            {result.relaxed && <span className="gpl-tag is-warn">任一词匹配</span>}
          </>
        )}
      </div>
      <div className="gpl-search-body">
        <aside className="gpl-filters" aria-label="检索筛选">
          <div className="gpl-filter-section">
            <p className="gpl-filter-title">范围</p>
            <div className="gpl-filter-field">
              <span>排序</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as '' | 'doc')}>
                <option value="">相关度优先</option>
                <option value="doc">文档顺序</option>
              </select>
            </div>
            <div className="gpl-filter-field">
              <span>层级</span>
              <select value={level} onChange={(event) => setLevel(Number(event.target.value))}>
                <option value={0}>全部层级</option>
                {[1, 2, 3, 4].map((value) => <option value={value} key={value}>{value} 级标题</option>)}
              </select>
            </div>
          </div>
          <div className="gpl-filter-section">
            <p className="gpl-filter-title">方案属性</p>
            <div className="gpl-filter-field">
              <span>项目类型</span>
              <select value={projectType} onChange={(event) => setProjectType(event.target.value)}>
                <option value="">全部类型</option>
                {types.map((value) => <option value={value} key={value}>{value}</option>)}
              </select>
            </div>
            <div className="gpl-filter-field">
              <span>年度</span>
              <select value={year} onChange={(event) => setYear(event.target.value)}>
                <option value="">全部年度</option>
                {years.map((value) => <option value={value} key={value}>{value}</option>)}
              </select>
            </div>
            <div className="gpl-filter-field">
              <span>指定方案</span>
              <select value={proposalFilter} onChange={(event) => setProposalFilter(event.target.value)}>
                <option value="">全部方案</option>
                {proposals.map((proposal) => <option value={proposal.Name} key={proposal.Name}>{proposal.Title}</option>)}
              </select>
            </div>
          </div>
          {result?.byProposal && result.byProposal.length > 0 && (
            <div className="gpl-filter-section">
              <p className="gpl-filter-title">按方案收窄</p>
              {result.byProposal.map((facet) => (
                <button
                  type="button"
                  className="gpl-facet"
                  key={facet.key}
                  onClick={() => {
                    const next = proposalFilter === facet.key ? '' : facet.key
                    setProposalFilter(next)
                    void run(false, { proposalFilter: next })
                  }}
                >
                  <span className="gpl-facet-label" title={facet.label}>{facet.label}</span>
                  <span className="gpl-facet-count">{facet.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="gpl-filter-section">
            <p className="gpl-filter-title">常用检索</p>
            {['修复技术', '地下水监测', '安全文明施工', '质量保证'].map((term) => (
              <button type="button" className="gpl-facet" key={term} onClick={() => { setInput(term); void run(false, { input: term }) }}>
                <span className="gpl-facet-label">{term}</span>
                <IconChevronRightOutlineRegular size={10} />
              </button>
            ))}
          </div>
        </aside>
        <div className="gpl-results">
          {phase === 'idle' && (
            <StatePanel title="输入关键词开始检索" copy="方案库会检索标题与正文，并定位到命中所在小节。空结果会如实提示，不会伪装成空库。" />
          )}
          {phase === 'failed' && (
            <StatePanel title="检索失败" copy={error} tone="error" action={<Button size="sm" variant="outline" onClick={() => void run(false)}>重试</Button>} />
          )}
          {phase === 'ready' && hits.length === 0 && (
            <StatePanel title="没有命中" copy="换一个两字以上的专业词，或切换到“只搜标题”按章节名查找。" />
          )}
          {hits.map((hit) => (
            <button type="button" className="gpl-result" key={`${hit.proposalName}:${hit.sectionId}`} onClick={() => onOpenHit(hit)}>
              <div className="gpl-result-proposal">{hit.proposalTitle}{hit.status === '录入中' ? '（录入中）' : ''}</div>
              <div className="gpl-result-title">{hit.title}</div>
              <div className="gpl-result-path">{hit.titlePath}</div>
              <div className="gpl-result-meta">
                <span>{hit.level} 级标题</span>
                <span>{formatChars(hit.chars)}</span>
                {hit.childCount > 0 && <span>{hit.childCount} 个子节</span>}
                {hit.projectType && <span>{hit.projectType}</span>}
                {hit.year && <span>{hit.year}</span>}
                {hit.source && <span className="gpl-tag">{hit.source === 'both' ? '全文+语义' : hit.source === 'semantic' ? '语义' : '全文'}</span>}
              </div>
              <Snippet text={hit.snippet} />
            </button>
          ))}
          {phase === 'ready' && result && hits.length < result.total && (
            <div className="gpl-load-more">
              <Button size="sm" variant="outline" onClick={() => void run(true)}>
                加载更多（还有 {formatNumber(result.total - hits.length)} 条）
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function issueLines(status: IndexStatus): string[] {
  const lines: string[] = []
  if (status.orphanFts) lines.push(`${status.orphanFts} 条全文索引对应的小节已不存在`)
  if (status.missingFts) lines.push(`${status.missingFts} 个小节缺全文索引`)
  if (status.staleFts) lines.push(`${status.staleFts} 条全文索引内容过期`)
  if (status.missingChunks) lines.push(`${status.missingChunks} 个小节缺语义块`)
  if (status.staleChunks) lines.push(`${status.staleChunks} 个语义块的标题路径过期`)
  return lines
}

function IndexWorkspace({ proposals, refreshKey }: { proposals: ProposalSummary[]; refreshKey: number }) {
  const [status, setStatus] = useState<IndexStatus | null>(null)
  const [statusError, setStatusError] = useState('')
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [logPhase, setLogPhase] = useState<LoadPhase>('loading')
  const [logError, setLogError] = useState('')
  const [tool, setTool] = useState('')
  const [transport, setTransport] = useState('')

  const load = useCallback(async () => {
    setStatusError('')
    setLogError('')
    setLogPhase('loading')
    const [statusResult, logResult] = await Promise.allSettled([
      api<{ status: IndexStatus }>('/index-status'),
      api<{ entries: LogEntry[] }>(`/logs?limit=300&tool=${encodeURIComponent(tool)}&transport=${encodeURIComponent(transport)}`),
    ])
    if (statusResult.status === 'fulfilled') setStatus(statusResult.value.status)
    else setStatusError(messageOf(statusResult.reason))
    if (logResult.status === 'fulfilled') {
      setEntries(logResult.value.entries || [])
      setLogPhase('ready')
    } else {
      setLogError(messageOf(logResult.reason))
      setLogPhase('failed')
    }
  }, [tool, transport])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), tool.trim() ? 220 : 0)
    return () => window.clearTimeout(timer)
  }, [load, refreshKey])

  const totalSections = proposals.reduce((sum, proposal) => sum + proposal.Sections, 0)
  const totalChars = proposals.reduce((sum, proposal) => sum + proposal.Chars, 0)
  const issues = status ? issueLines(status) : []
  const failures = entries.filter((entry) => !entry.ok).length
  const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0

  return (
    <div className="gpl-index-page">
      <div className="gpl-index-grid">
        <div className="gpl-metric">
          <div className="gpl-metric-label">方案</div>
          <div className="gpl-metric-value">{formatNumber(proposals.length)}</div>
          <div className="gpl-metric-sub">历史方案资产</div>
        </div>
        <div className="gpl-metric">
          <div className="gpl-metric-label">标题节点</div>
          <div className="gpl-metric-value">{formatNumber(totalSections)}</div>
          <div className="gpl-metric-sub">{formatChars(totalChars)} 正文</div>
        </div>
        <div className="gpl-metric">
          <div className="gpl-metric-label">语义向量</div>
          <div className="gpl-metric-value">{status ? `${formatNumber(status.vecDone)}` : '-'}</div>
          <div className="gpl-metric-sub">{status ? `共 ${formatNumber(status.vecTotal)} 块 · ${status.model || '未标注模型'}` : '读取中'}</div>
        </div>
        <div className="gpl-metric">
          <div className="gpl-metric-label">调用</div>
          <div className="gpl-metric-value">{formatNumber(entries.length)}</div>
          <div className="gpl-metric-sub">失败 {failures} · 平均 {average} ms</div>
        </div>
      </div>
      <section className="gpl-panel-block" aria-label="索引健康">
        <div className="gpl-block-head">
          <span className="gpl-block-title">索引健康</span>
          {status && <span className={`gpl-tag ${issues.length ? 'is-warn' : 'is-ok'}`}>{issues.length ? '待修复' : '就绪'}</span>}
          <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={12} />} onClick={() => void load()}>刷新</Button>
        </div>
        {statusError && <div className="gpl-error" role="alert">{statusError}</div>}
        {status && issues.length === 0 && (
          <ul className="gpl-issue-list">
            <li className="gpl-issue is-ok"><IconCheckCircleOutlineRegular size={13} /><span>全文索引、语义块与标题路径一致。</span></li>
          </ul>
        )}
        {issues.length > 0 && (
          <>
            <ul className="gpl-issue-list">
              {issues.map((line) => <li className="gpl-issue" key={line}><IconWarningTriangleOutlineRegular size={13} /><span>{line}</span></li>)}
            </ul>
            <p className="gpl-metric-sub" style={{ marginTop: 8 }}>修复与重建由方案会话中的维护工具执行；面板保持只读，不直接改索引。</p>
          </>
        )}
      </section>
      <section className="gpl-panel-block" aria-label="方案库调用日志">
        <div className="gpl-block-head">
          <span className="gpl-block-title">调用日志</span>
          <span className="gpl-count">{entries.length} 条 · 失败 {failures}</span>
        </div>
        <div className="gpl-log-tools">
          <Input
            className="gpl-input"
            value={tool}
            onChange={(event) => setTool(event.target.value)}
            placeholder="按工具过滤，如 GET /api/search"
            aria-label="按工具过滤日志"
            icon={<IconSearchOutlineRegular size={13} />}
          />
          <select className="gpl-select" value={transport} onChange={(event) => setTransport(event.target.value)} aria-label="按来源过滤日志">
            <option value="">全部来源</option>
            <option value="http">HTTP</option>
            <option value="mcp">MCP</option>
          </select>
        </div>
        {logPhase === 'loading' && <Skeleton rows={9} />}
        {logPhase === 'failed' && <StatePanel title="日志读取失败" copy={logError} tone="error" action={<Button size="sm" variant="outline" onClick={() => void load()}>重试</Button>} />}
        {logPhase === 'ready' && entries.length === 0 && <div className="gpl-empty-inline">暂无调用记录。</div>}
        {logPhase === 'ready' && entries.length > 0 && (
          <div className="gpl-table-wrap">
            <table className="gpl-log-table">
              <caption className="gpl-sr">方案库调用日志</caption>
              <thead>
                <tr>
                  <th style={{ width: 62 }}>状态</th>
                  <th style={{ width: 142 }}>时间</th>
                  <th style={{ width: 70 }}>来源</th>
                  <th>工具 / 动作</th>
                  <th style={{ width: 78 }}>耗时</th>
                  <th style={{ width: 210 }}>错误</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, index) => (
                  <tr key={`${entry.ts}:${entry.tool}:${index}`}>
                    <td><span className={`gpl-tag ${entry.ok ? 'is-ok' : 'is-warn'}`}>{entry.ok ? '成功' : '失败'}</span></td>
                    <td className="gpl-code">{entry.ts.slice(0, 19).replace('T', ' ')}</td>
                    <td>{entry.transport?.toUpperCase() || '-'}</td>
                    <td>
                      <div>{entry.tool}</div>
                      {entry.action && <div className="gpl-code">{entry.action}</div>}
                    </td>
                    <td className="gpl-code">{entry.durMs} ms</td>
                    <td title={entry.err}>{entry.err || '-'}</td>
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

function EditDialog({ target, onClose, onSaved }: {
  target: EditTarget | null
  onClose: () => void
  onSaved: (name: string, message: string) => void
}) {
  const [form, setForm] = useState({ title: '', projectType: '', year: '', summary: '', workspace: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!target) return
    setForm({
      title: target.title,
      projectType: target.projectType,
      year: target.year,
      summary: target.summary,
      workspace: target.workspace,
    })
    setError('')
  }, [target?.proposal.Name])

  if (!target) return null
  const save = async () => {
    if (!form.title.trim()) { setError('标题不能为空'); return }
    setBusy(true)
    setError('')
    try {
      const payload = await api<{ proposal: ProposalMeta }>('/meta/update', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: target.proposal.Name,
          title: form.title.trim(),
          project_type: form.projectType.trim(),
          year: form.year.trim(),
          summary: form.summary.trim(),
          workspace: form.workspace.trim(),
          // 清空要显式列出：服务端空串的本义是「不改」。
          clear: ([
            ['project_type', target.projectType, form.projectType],
            ['year', target.year, form.year],
            ['summary', target.summary, form.summary],
            ['workspace', target.workspace, form.workspace],
          ] as Array<[string, string, string]>).filter(([, was, now]) => was.trim() !== '' && now.trim() === '').map(([field]) => field),
        }),
      })
      onSaved(payload.proposal.Name, '方案信息已更新')
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={() => { if (!busy) onClose() }}
      title="编辑方案信息"
      description="修改后会写入方案库元数据，并落一笔面板证据卡。"
      closeLabel="关闭编辑框"
      footer={(
        <div className="gpl-dialog-actions">
          <Button size="sm" variant="outline" disabled={busy} onClick={onClose}>取消</Button>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void save()}>{busy ? '保存中' : '保存'}</Button>
        </div>
      )}
    >
      <div className="gpl-dialog-copy">
        <div className="gpl-form-grid">
          <label className="gpl-field is-full">
            <span className="gpl-field-label">标题</span>
            <input className="gpl-input" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </label>
          <label className="gpl-field">
            <span className="gpl-field-label">项目类型</span>
            <input className="gpl-input" value={form.projectType} onChange={(event) => setForm({ ...form, projectType: event.target.value })} />
          </label>
          <label className="gpl-field">
            <span className="gpl-field-label">年度</span>
            <input className="gpl-input" value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })} />
          </label>
          <label className="gpl-field is-full">
            <span className="gpl-field-label">来源工作区</span>
            <input className="gpl-input" value={form.workspace} onChange={(event) => setForm({ ...form, workspace: event.target.value })} />
          </label>
          <label className="gpl-field is-full">
            <span className="gpl-field-label">摘要</span>
            <textarea className="gpl-textarea" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} />
          </label>
        </div>
        {error && <div className="gpl-error" role="alert">{error}</div>}
      </div>
    </Modal>
  )
}

function DeleteDialog({ target, onClose, onDeleted }: {
  target: ProposalSummary | null
  onClose: () => void
  onDeleted: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!target) return null
  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      await api('/proposal/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: target.Name }),
      })
      onDeleted(`已删除方案《${target.Title}》`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={() => { if (!busy) onClose() }}
      title="删除方案"
      description="删除会移除方案元数据、标题节点与索引，并落一笔面板证据卡。"
      closeLabel="关闭删除确认"
      footer={(
        <div className="gpl-dialog-actions">
          <Button size="sm" variant="outline" disabled={busy} onClick={onClose}>取消</Button>
          <button className="gpl-danger-button" type="button" disabled={busy} onClick={() => void remove()}>{busy ? '删除中' : '确认删除'}</button>
        </div>
      )}
    >
      <div className="gpl-dialog-copy">
        <div>确定删除《{target.Title}》吗？</div>
        <div className="gpl-code">{target.Sections} 个标题节点 · {formatChars(target.Chars)}</div>
        <div>原文件不受影响，需要时可以重新录入。删除不可恢复：证据卡只记录删除事实，面板与会话都没有回滚口。</div>
        {error && <div className="gpl-error" role="alert">{error}</div>}
      </div>
    </Modal>
  )
}

interface ProposalPanelProps {
  embedded?: boolean
  launchTarget?: OpenTarget | null
  onHome?: () => void
}

function ProposalHome() {
  const [view, setView] = useState<'home' | 'library'>('home')
  const [launchTarget, setLaunchTarget] = useState<OpenTarget | null>(null)
  const [proposals, setProposals] = useState<ProposalSummary[]>([])
  const [status, setStatus] = useState<IndexStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    Promise.allSettled([
      api<{ proposals: ProposalSummary[] | null }>('/proposals'),
      api<{ status: IndexStatus }>('/index-status'),
    ]).then(([proposalResult, indexResult]) => {
      if (!alive) return
      const failures: string[] = []
      if (proposalResult.status === 'fulfilled') setProposals(proposalResult.value.proposals || [])
      else failures.push(messageOf(proposalResult.reason))
      if (indexResult.status === 'fulfilled') setStatus(indexResult.value.status)
      else failures.push(messageOf(indexResult.reason))
      if (failures.length) setError(failures.join('；'))
      setLoading(false)
    })
    return () => { alive = false }
  }, [refreshKey])

  const recent = useMemo(() => sortProposals(proposals, 'updated').slice(0, 3), [proposals])
  const totalSections = proposals.reduce((sum, proposal) => sum + proposal.Sections, 0)
  const totalChars = proposals.reduce((sum, proposal) => sum + proposal.Chars, 0)
  const issueCount = status ? issueLines(status).length : 0

  const openLibrary = (proposal?: ProposalSummary) => {
    setLaunchTarget(proposal ? {
      name: proposal.Name,
      sectionId: 0,
      terms: [],
      nonce: Date.now(),
    } : null)
    setView('library')
  }

  if (view === 'library') {
    return (
      <ProposalPanel
        embedded
        launchTarget={launchTarget}
        onHome={() => {
          setView('home')
          setLaunchTarget(null)
        }}
      />
    )
  }

  return (
    <div className="gph-root">
      <style>{HOME_CSS}</style>
      <header className="gph-topbar">
        <span className="gph-top-mark"><IconFolderOpenOutlineRegular size={18} /></span>
        <div className="gph-top-brand">
          <strong>方案</strong>
          <span>TECHNICAL PROPOSAL WORKBENCH</span>
        </div>
        <span className="gph-top-spacer" />
        <span className="gph-local"><IconCheckCircleOutlineRegular size={12} />本地档案 · {formatNumber(proposals.length)} 份</span>
        <Button
          size="sm"
          variant="outline"
          icon={<IconRefreshOutlineRegular size={13} className={loading ? 'gpl-spin' : undefined} />}
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
        >
          刷新
        </Button>
      </header>
      <main className="gph-shell">
        <section className="gph-hero" aria-labelledby="proposal-home-title">
          <div className="gph-copy">
            <div className="gph-kicker"><IconListPenOutlineRegular size={13} />技术方案编制</div>
            <h1 id="proposal-home-title">把历史方案，<br /><span>变成下一份技术标。</span></h1>
            <p className="gph-lead">
              先检索历史方案，搭出章节骨架，再分章写作、质量检查与导出。方案库、素材和成稿都在同一个工作区里。
            </p>
            <div className="gph-actions">
              <button
                type="button"
                className="gph-primary"
                onClick={() => {
                  if (!startProposalConversation()) setError('方案工作区尚未就绪，请稍后重试。')
                }}
              >
                <IconEditOutlineRegular size={14} />
                新建方案
                <IconChevronRightOutlineRegular size={13} />
              </button>
              <button type="button" className="gph-secondary" onClick={() => openLibrary()}>
                <IconFolderOpenOutlineRegular size={14} />
                打开方案库
              </button>
            </div>
            <div className="gph-footnote">
              <span><IconCheckCircleOutlineRegular size={11} />历史标题树</span>
              <span><IconSearchOutlineRegular size={11} />全文检索</span>
              <span><IconDataOutlineRegular size={11} />分章落盘</span>
            </div>
            {error && <div className="gph-error" role="alert">{error}</div>}
          </div>
          <aside className="gph-snapshot" aria-label="方案档案概况">
            <div>
              <div className="gph-snapshot-label">档案概况</div>
              <div className="gph-metrics">
                <div className="gph-metric">
                  <strong>{loading ? '-' : formatNumber(proposals.length)}</strong>
                  <span>历史方案</span>
                </div>
                <div className="gph-metric">
                  <strong>{loading ? '-' : formatNumber(totalSections)}</strong>
                  <span>标题节点</span>
                </div>
                <div className="gph-metric">
                  <strong>{loading ? '-' : formatChars(totalChars)}</strong>
                  <span>可检索正文</span>
                </div>
              </div>
            </div>
            <div className={`gph-health${issueCount ? ' is-warn' : ''}`}>
              <i className="gph-health-dot" aria-hidden="true" />
              <span>{status ? (issueCount ? `索引有 ${issueCount} 项待处理` : '检索索引就绪') : '正在读取索引状态'}</span>
              <span>{status ? `${formatNumber(status.vecDone)} 向量` : ''}</span>
            </div>
          </aside>
        </section>
        <section className="gph-lower" aria-label="最近方案与编制流程">
          <div>
            <div className="gph-section-head">
              <h2>继续最近方案</h2>
              <span>{formatNumber(recent.length)}</span>
              <button type="button" onClick={() => openLibrary()}>查看全部</button>
            </div>
            {loading && <div className="gph-empty">正在读取方案档案…</div>}
            {!loading && recent.length === 0 && (
              <div className="gph-empty">方案库还是空的。新建方案并在会话里完成首次录入后，这里会出现最近使用记录。</div>
            )}
            <div className="gph-recent-list">
              {recent.map((proposal, index) => (
                <button type="button" className="gph-recent" key={proposal.Name} onClick={() => openLibrary(proposal)}>
                  <span className="gph-recent-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="gph-recent-copy">
                    <span className="gph-recent-title" title={proposal.Title}>{proposal.Title}</span>
                    <span className="gph-recent-meta">
                      <span>{proposal.ProjectType || '未标注类型'}</span>
                      <span>{proposal.Year || '未标注年度'}</span>
                      <span>{formatNumber(proposal.Sections)} 节</span>
                      <span>{formatChars(proposal.Chars)}</span>
                    </span>
                  </span>
                  <IconChevronRightOutlineRegular size={13} />
                </button>
              ))}
            </div>
          </div>
          <div className="gph-flow">
            <div className="gph-section-head"><h2>编制流程</h2><span>WORKFLOW</span></div>
            <ol className="gph-steps">
              <li className="gph-step">
                <span className="gph-step-index">01</span>
                <div><strong>读取资料</strong><p>把招标文件、任务书和历史方案带进新会话。</p></div>
              </li>
              <li className="gph-step">
                <span className="gph-step-index">02</span>
                <div><strong>搭骨架后分章编制</strong><p>先定章节清单，再逐章写、逐章落盘。</p></div>
              </li>
              <li className="gph-step">
                <span className="gph-step-index">03</span>
                <div><strong>机检后沉淀归档</strong><p>成稿通过长文档检查，再录回方案库复用。</p></div>
              </li>
            </ol>
          </div>
        </section>
      </main>
    </div>
  )
}

// 启动器最多等这么久：新会话还没接管画面（起会话被拒 / 被别的流程打断）就出提示与重试。
// 2026-12-20 手机真机：连切板块时停在空白占位上（startSession 没回结果也没报错）
const PROPOSAL_LAUNCH_WAIT_MS = 12000

function ProposalLaunch() {
  const launched = useRef(false)
  const watchdog = useRef<number | null>(null)
  const [failed, setFailed] = useState(false)
  // 发起一次；拒绝与超时都走失败面。返回 false = 服务不可用（同步就失败）。
  // 看门狗随每次发起重新武装、startSession 一有结果就拆（2026-12-26 审计，同造价
  // 面板：慢启动成功不再被 12s 兜底误报失败；重试后悬着也有新的兜底）。
  const disarm = () => {
    if (watchdog.current !== null) {
      window.clearTimeout(watchdog.current)
      watchdog.current = null
    }
  }
  const attempt = (): boolean => {
    const pending = startProposalConversation()
    if (!pending) return false
    disarm()
    watchdog.current = window.setTimeout(() => { watchdog.current = null; setFailed(true) }, PROPOSAL_LAUNCH_WAIT_MS)
    Promise.resolve(pending).then(() => {
      disarm()
      setFailed(false)
    }).catch((error) => {
      console.warn('[gaea-proposal] start proposal conversation failed:', error)
      disarm()
      setFailed(true)
    })
    return true
  }
  useEffect(() => {
    if (launched.current) return
    launched.current = true
    // 启动失败不再白屏：给出提示与重试（2026-12-19 审计，同造价面板）。
    if (!attempt()) setFailed(true)
    return disarm
  }, [])
  if (failed) {
    return (
      <>
        <style>{ROOT_CSS}</style>
        <div className="gpl-launch" role="alert" aria-label="方案新会话打开失败" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--dsw-alias-label-secondary)', fontSize: 13 }}>
          <span>没能打开方案新会话：工作空间服务不可用，或还没有可用的工作空间。</span>
          <Button size="sm" variant="outline" onClick={() => { if (!attempt()) setFailed(true); else setFailed(false) }}>重试</Button>
        </div>
      </>
    )
  }
  return (
    <>
      <style>{ROOT_CSS}</style>
      <div className="gpl-launch" aria-label="正在打开方案新会话" />
    </>
  )
}

function ProposalPanel({ embedded = false, launchTarget = null, onHome }: ProposalPanelProps = {}) {
  const [tab, setTab] = useState<TabKey>('archive')
  const [refreshKey, setRefreshKey] = useState(0)
  const [proposals, setProposals] = useState<ProposalSummary[]>([])
  const [phase, setPhase] = useState<LoadPhase>('loading')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProposalSummary | null>(null)
  const [openTarget, setOpenTarget] = useState<OpenTarget | null>(launchTarget)

  const flash = useCallback((text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3200)
  }, [])

  const load = useCallback(async (silent = false) => {
    if (!silent) setPhase('loading')
    setError('')
    try {
      const payload = await api<{ proposals: ProposalSummary[] | null }>('/proposals')
      setProposals(payload.proposals || [])
      setPhase('ready')
    } catch (reason) {
      setError(messageOf(reason))
      if (!silent) setPhase('failed')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (!launchTarget) return
    setOpenTarget(launchTarget)
    setTab('archive')
  }, [launchTarget?.nonce])

  const refresh = () => {
    setRefreshKey((value) => value + 1)
    void load(true)
  }

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % TAB_META.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + TAB_META.length) % TAB_META.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TAB_META.length - 1
    else return
    event.preventDefault()
    const target = TAB_META[next]
    setTab(target.key)
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-gpl-tab="${target.key}"]`)?.focus())
  }

  const openSearchHit = (hit: SearchHit) => {
    setOpenTarget({
      name: hit.proposalName,
      sectionId: hit.sectionId,
      terms: hit.matched || [],
      nonce: Date.now(),
    })
    setTab('archive')
  }

  const totalSections = proposals.reduce((sum, proposal) => sum + proposal.Sections, 0)

  return (
    <div className="gpl-root">
      <style>{ROOT_CSS}</style>
      {embedded && <style>{HOME_CSS}</style>}
      <header className="gpl-header">
        <div className="gpl-brand">
          {embedded && (
            <button type="button" className="gph-back" onClick={onHome}>
              <IconChevronRightOutlineRegular size={11} style={{ transform: 'rotate(180deg)' }} />
              首页
            </button>
          )}
          <span className="gpl-brand-mark"><IconFolderOpenOutlineRegular size={19} /></span>
          <div className="gpl-brand-copy">
            <div className="gpl-title">方案库</div>
            <span className="gpl-live"><IconCheckCircleOutlineRegular size={12} />本地档案 · {formatNumber(proposals.length)} 份 / {formatNumber(totalSections)} 节</span>
          </div>
        </div>
        <nav className="gpl-tabs" role="tablist" aria-label="方案库功能">
          {TAB_META.map((item, index) => (
            <button
              type="button"
              role="tab"
              className="gpl-tab"
              data-gpl-tab={item.key}
              aria-selected={tab === item.key}
              tabIndex={tab === item.key ? 0 : -1}
              title={item.hint}
              key={item.key}
              onClick={() => setTab(item.key)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.key === 'archive' && <span className="gpl-tab-count">{proposals.length}</span>}
            </button>
          ))}
        </nav>
        <div className="gpl-header-actions">
          {error && <span className="gpl-header-error" role="alert" title={error}>{error}</span>}
          <Button
            size="sm"
            variant="outline"
            icon={<IconRefreshOutlineRegular size={13} className={phase === 'loading' ? 'gpl-spin' : undefined} />}
            disabled={phase === 'loading'}
            onClick={refresh}
          >
            刷新
          </Button>
        </div>
      </header>
      <main className="gpl-content">
        <div hidden={tab !== 'archive'} style={{ height: '100%' }}>
          <ArchiveWorkspace
            proposals={proposals}
            phase={phase}
            error={error}
            refreshKey={refreshKey}
            openTarget={openTarget}
            onTargetConsumed={() => setOpenTarget(null)}
            onReload={() => void load()}
            onEdit={(proposal) => setEditTarget({
              proposal,
              title: proposal.Title,
              projectType: proposal.ProjectType,
              year: proposal.Year,
              summary: proposal.Summary,
              workspace: proposal.Workspace,
            })}
            onDelete={setDeleteTarget}
          />
        </div>
        <div hidden={tab !== 'search'} style={{ height: '100%' }}>
          <SearchWorkspace proposals={proposals} onOpenHit={openSearchHit} />
        </div>
        <div hidden={tab !== 'index'} style={{ height: '100%' }}>
          <IndexWorkspace proposals={proposals} refreshKey={refreshKey} />
        </div>
        {notice && <div className="gpl-notice" role="status">{notice}</div>}
      </main>
      <EditDialog
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={(name, message) => {
          setEditTarget(null)
          flash(message)
          void load(true)
          setOpenTarget({ name, sectionId: 0, terms: [], nonce: Date.now() })
        }}
      />
      <DeleteDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={(message) => {
          const deletedName = deleteTarget?.Name
          setDeleteTarget(null)
          flash(message)
          void load(true)
          if (deletedName) {
            const fallback = proposals.find((proposal) => proposal.Name !== deletedName)
            if (fallback) setOpenTarget({ name: fallback.Name, sectionId: 0, terms: [], nonce: Date.now() })
          }
        }}
      />
    </div>
  )
}

function PanelIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 3h8l4 4v14H7V3Z" />
      <path d="M15 3v4h4" />
      <path d="M10 12h6 M10 16h6" />
    </svg>
  )
}

let gateCtx: any = null
let disposeDbTab: (() => void) | null = null

// 起会话的结果（promise）：启动器据此兜底——拒绝、或迟迟没接管画面，都不留白屏
function startProposalConversation(): Promise<unknown> | null {
  const workspace = gateCtx?.get?.('uiWorkspace')
  if (typeof workspace?.startSession !== 'function') return null
  try {
    const items = workspace.workspaces?.list?.getSnapshot?.()?.items || []
    let assignments: Record<string, string[]> = {}
    try {
      const raw = JSON.parse(localStorage.getItem('gaea.board-workspaces.v1') || '{}')
      assignments = raw?.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
    } catch {
      assignments = {}
    }
    const preferred = items.find((row: any) => Array.isArray(assignments[row.workspaceId]) && assignments[row.workspaceId].includes('方案'))
      || items.find((row: any) => /方案|技术标|标书/.test(`${row.title || ''} ${row.path || ''}`))
      || items[0]
    const started = workspace.startSession(preferred?.workspaceId, { agentPreset: 'proposal' }) as unknown
    return started && typeof (started as Promise<unknown>).then === 'function' ? (started as Promise<unknown>) : Promise.resolve(started)
  } catch (error) {
    console.warn('[gaea-proposal] start proposal conversation failed:', error)
    return null
  }
}

// 2026-12-19 审计：注册/注销包 try/catch——面板被卸载后 fiber 已回收，晚到的
// register/dispose 会抛 INACTIVE_EFFECT 冲出 effect；多开会话按 sessionId 记账，
// 只在最后一个门卫退场（卸载/预设切走）才摘页签，避免摘掉别的会话还要的页签。
const proposalDbTabDemand = new Set<string>()

function syncProposalDbTab(sessionId: string | undefined, visible: boolean) {
  if (gateCtx === null) return
  const key = sessionId ?? ''
  if (visible) proposalDbTabDemand.add(key)
  else proposalDbTabDemand.delete(key)
  const wanted = proposalDbTabDemand.size > 0
  if (wanted && disposeDbTab === null) {
    try {
      disposeDbTab = gateCtx.slots.register(
        { name: 'conversation.view', id: 'proposal-db', order: 36, label: () => '方案库' },
        ProposalPanel,
      )
    } catch (error) {
      disposeDbTab = null
      console.warn('[gaea-proposal] register proposal-db tab failed:', error)
    }
  } else if (!wanted && disposeDbTab !== null) {
    const dispose = disposeDbTab
    disposeDbTab = null
    try {
      dispose()
    } catch (error) {
      console.warn('[gaea-proposal] dispose proposal-db tab failed:', error)
    }
  }
}

function ProposalTabGate({ sessionId, useSessions }: { sessionId?: string; useSessions?: (selector: (state: any) => any) => any }) {
  const preset = useSessions?.((state: any) => {
    const row = sessionId !== undefined ? state.byId[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  })
  useEffect(() => {
    syncProposalDbTab(sessionId, preset === 'proposal')
    // 门卫卸载（会话删除/槽回收）时退订自己的意图；还想挂页签的会话不受影响。
    return () => syncProposalDbTab(sessionId, false)
  }, [preset, sessionId])
  return null
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, ProposalLaunch))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 41, label: '方案' }, PanelIcon),
  )
  gateCtx = ctx
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: 'proposal-db-gate', order: 901 }, ProposalTabGate),
  )
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
