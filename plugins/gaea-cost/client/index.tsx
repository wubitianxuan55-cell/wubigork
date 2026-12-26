// gaea-cost browser half. The panel is a three-tier cost ledger:
// projects and bill lines, enterprise quotas, resources and price facts.
// Browse and edit through /gaea/api. Session-only workflows stay in the
// cost preset, and every panel write still lands an evidence card.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Button,
  IconCheckCircleOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  IconChevronUpOutlineRegular,
  IconClockOutlineRegular,
  IconCloseOutlineRegular,
  IconDataOutlineRegular,
  IconDatabaseOutlineRegular,
  IconEditOutlineRegular,
  IconFolderOpenOutlineRegular,
  IconInfoOutlineRegular,
  IconLayersOutlineRegular,
  IconListPenOutlineRegular,
  IconRefreshOutlineRegular,
  IconSearchOutlineRegular,
  IconSettingsOutlineRegular,
  IconTrashOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Input,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
const PANEL_ID = 'gaea-cost'
const API = '/gaea/api'

type TabKey = 'projects' | 'quotas' | 'resources' | 'logs'
type SortDir = 'asc' | 'desc'
type BillSortKey =
  | 'specialty'
  | 'stdCode'
  | 'code'
  | 'title'
  | 'feature'
  | 'unit'
  | 'quantity'
  | 'quotas'
  | 'listPrice'
  | 'price'
  | 'amount'
type LoadPhase = 'idle' | 'loading' | 'ready' | 'failed'

interface Project {
  id: number
  name: string
  fileName?: string
  source?: string
  location?: string
  duration?: string
  pricing?: string
  specialty?: string
  region?: string
  pricePeriod?: string
  managementRate: number
  regulatoryRate: number
  profitRate: number
  taxRate: number
  profitIncludesRegulatory: boolean
  controlPrice: number
  itemCount: number
  createdAt?: string
  updatedAt?: string
}

interface BillItem {
  id: number
  projectId: number
  code: string
  gcode?: string
  stdCode?: string
  measureCode?: string
  title: string
  unit: string
  division: string
  quantity: number
  quantityExpr?: string
  quotaCode?: string
  quotaCodes?: string[]
  linkQuantities?: Record<string, number>
  feature: string
  priceOverride: number
  listPrice: number
  sort: number
  specialty: string
}

interface Quota {
  id: number
  code: string
  gcode?: string
  origCode?: string
  title: string
  specialty: string
  chapter: string
  region: string
  derivedFrom?: string
  unit: string
  categoryPath?: string
  baseLabor?: number
  baseMaterial?: number
  baseMachine?: number
  source?: string
  priceDate?: string
  note?: string
  status?: string
  items?: QuotaItem[] | null
  usageCount?: number
  createdAt?: string
  updatedAt?: string
}

interface QuotaItem {
  id?: number
  quotaCode?: string
  resourceCode: string
  kind?: string
  title?: string
  spec?: string
  unit?: string
  quantity: number
  resourcePrice?: number
  lossRate?: number
  note?: string
  sort?: number
}

interface QuotaComposeLine {
  kind: string
  title: string
  unit: string
  quantity: number
  price: number
  lossRate: number
  amount: number
  sharePct: number
}

interface QuotaCompose {
  laborFee: number
  materialFee: number
  machineFee: number
  outsourcedFee: number
  otherFee: number
  subtotal: number
  compositePrice: number
  zeroLines: number
  lines: QuotaComposeLine[]
  warnings: string[]
}

interface BillQuotaBlock {
  code: string
  quota: Quota | null
  compose: QuotaCompose | null
  error: string
}

interface Resource {
  id: number
  code: string
  gcode?: string
  kind: string
  title: string
  spec: string
  unit: string
  basePrice: number
  currentPrice: number
  categoryPath: string
  source: string
  supplier: string
  region: string
  priceDate: string
  priceType: string
  validUntil: string
  lossRate: number
  note: string
  tags?: string[] | null
  status: string
  createdAt?: string
  updatedAt?: string
}

interface ResourceCategoryOption {
  key: string
  label: string
  count: number
}

interface ResourceCategoryGroup {
  kind: string
  items: ResourceCategoryOption[]
}

interface PriceFact {
  id: number
  resourceId: number
  price: number
  period: string
  region: string
  priceType: string
  source: string
  fetchedAt: string
  note: string
}

interface UsageRef {
  id: number
  code: string
  title: string
  owner?: string
  unit?: string
  quantity: number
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

interface PageResult<T> {
  items: T[]
  total: number
  offset: number
  hasMore: boolean
}

interface DictItem {
  id: number
  kind: string
  name: string
  code?: string
  parent?: string
  level?: number
}

interface SummaryLine {
  code: string
  title: string
  unit: string
  quantity: number
  unitPrice: number
  amount: number
  labor: number
  material: number
  machine: number
  division: string
}

interface SummaryTotals {
  direct: number
  labor: number
  material: number
  machine: number
  management: number
  profit: number
  regulatory: number
  beforeTax: number
  tax: number
  total: number
}

interface ParsedSummary {
  lines: Map<string, SummaryLine>
  totals: SummaryTotals | null
}

interface ConfirmRequest {
  title: string
  description: string
  confirmLabel: string
  forceLabel?: string // 服务端回「仍被引用」时出现的强制删除按钮（run 带 force 重发）
  run: (force?: boolean) => Promise<void>
}

const EMPTY_TOTALS: SummaryTotals = {
  direct: 0,
  labor: 0,
  material: 0,
  machine: 0,
  management: 0,
  profit: 0,
  regulatory: 0,
  beforeTax: 0,
  tax: 0,
  total: 0,
}

const TAB_META: Array<{ key: TabKey; label: string; hint: string }> = [
  { key: 'projects', label: '项目清单', hint: '项目、清单与取费' },
  { key: 'quotas', label: '企业定额', hint: '定额与含量分析' },
  { key: 'resources', label: '工料机', hint: '资源价格与调价历史' },
  { key: 'logs', label: '运维日志', hint: '调用与错误追踪' },
]

const TAB_ICONS: Record<TabKey, ReactNode> = {
  projects: <IconListPenOutlineRegular size={16} />,
  quotas: <IconLayersOutlineRegular size={16} />,
  resources: <IconDataOutlineRegular size={16} />,
  logs: <IconClockOutlineRegular size={16} />,
}

const ROOT_CSS = `
.gcl-root {
  --gcl-accent: var(--dsw-alias-state-business-primary);
  --gcl-accent-soft: color-mix(in srgb, var(--gcl-accent) 10%, transparent);
  --gcl-accent-mid: color-mix(in srgb, var(--gcl-accent) 18%, transparent);
  --gcl-line: var(--dsw-alias-border-l2);
  --gcl-line-strong: var(--dsw-alias-border-l4);
  --gcl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --gcl-panel-2: var(--dsw-alias-bg-layer-2);
  --gcl-muted: var(--dsw-alias-label-tertiary);
  --gcl-secondary: var(--dsw-alias-label-secondary);
  --gcl-text: var(--dsw-alias-label-primary);
  --gcl-danger: var(--dsw-alias-state-error-primary);
  --gcl-warn: var(--dsw-alias-state-warn-primary);
  --gcl-info: var(--dsw-alias-state-business-primary);
  --gcl-ok: var(--dsw-alias-state-success-primary);
  --gcl-tint-cool: color-mix(in srgb, var(--gcl-info) 7%, var(--dsw-alias-bg-base));
  --gcl-tint-mint: color-mix(in srgb, var(--gcl-ok) 6%, var(--dsw-alias-bg-base));
  --gcl-tint-warm: color-mix(in srgb, var(--gcl-warn) 6%, var(--dsw-alias-bg-base));
  --gcl-tint-accent: color-mix(in srgb, var(--gcl-accent) 6%, var(--dsw-alias-bg-base));
  --gcl-surface-card: color-mix(in srgb, var(--gcl-panel-2) 42%, var(--dsw-alias-bg-base));
  --gcl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 12.5px;
  container-type: inline-size;
  container-name: gaea-cost;
}
.gcl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.gcl-root *, .gcl-root *::before, .gcl-root *::after { box-sizing: border-box; }
.gcl-root button, .gcl-root input, .gcl-root select, .gcl-root textarea { font: inherit; }
.gcl-root button, .gcl-root a, .gcl-root [tabindex] { touch-action: manipulation; }
.gcl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: 2px;
}
.gcl-root ::selection { background: color-mix(in srgb, var(--gcl-accent) 28%, transparent); }
.gcl-home {
  position: relative;
  display: block;
  overflow: auto;
  background:
    radial-gradient(circle at 82% 12%, color-mix(in srgb, var(--gcl-accent) 10%, transparent), transparent 34%),
    radial-gradient(circle at 8% 100%, color-mix(in srgb, var(--gcl-ok) 5%, transparent), transparent 30%),
    var(--dsw-alias-bg-base);
}
.gcl-home-ambient {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.gcl-home-ambient::after {
  content: "COST";
  position: absolute;
  right: -1.5vw;
  bottom: 1vh;
  color: color-mix(in srgb, var(--gcl-text) 3.2%, transparent);
  font-family: var(--gcl-mono);
  font-size: clamp(150px, 23vw, 340px);
  font-weight: 750;
  letter-spacing: -.09em;
  line-height: .75;
}
.gcl-home-shell {
  position: relative;
  z-index: 1;
  width: min(100%, 1180px);
  min-height: 100%;
  margin: 0 auto;
  padding: 36px 52px 28px;
  display: flex;
  flex-direction: column;
}
.gcl-home-top { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.gcl-home-brand { display: flex; align-items: center; gap: 11px; }
.gcl-home-mark {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gcl-accent) 28%, var(--gcl-line));
  border-radius: 8px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
}
.gcl-home-brand-copy { display: grid; gap: 2px; }
.gcl-home-brand-copy strong { color: var(--gcl-text); font-size: 15px; font-weight: 660; letter-spacing: -.02em; }
.gcl-home-brand-copy span { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 8.5px; letter-spacing: .12em; }
.gcl-home-local { display: inline-flex; align-items: center; gap: 7px; color: var(--gcl-muted); font-size: 10px; }
.gcl-home-local i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--gcl-ok);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--gcl-ok) 10%, transparent);
}
.gcl-home-hero {
  min-height: 490px;
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, .65fr);
  align-items: center;
  gap: clamp(44px, 7vw, 92px);
  padding: 46px 0 48px;
}
.gcl-home-copy { max-width: 780px; animation: gcl-home-rise 420ms ease both; }
.gcl-home-kicker { margin: 0; color: var(--gcl-accent); font-size: 10px; font-weight: 650; letter-spacing: .12em; }
.gcl-home-copy h1 {
  margin: 16px 0 20px;
  color: var(--gcl-text);
  font-size: clamp(42px, 5.3vw, 72px);
  font-weight: 680;
  letter-spacing: -.06em;
  line-height: 1.03;
  text-wrap: balance;
}
.gcl-home-copy h1 span { color: var(--gcl-secondary); font-weight: 470; }
.gcl-home-lead {
  max-width: 530px;
  margin: 0;
  color: var(--gcl-secondary);
  font-size: 13.5px;
  line-height: 1.8;
}
.gcl-home-actions { display: flex; align-items: center; margin-top: 32px; }
.gcl-home-primary {
  min-width: 148px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 0 16px 0 18px;
  border: .5px solid var(--gcl-text);
  border-radius: 9px;
  background: var(--gcl-text);
  color: var(--dsw-alias-bg-base);
  font-size: 12px;
  font-weight: 620;
  cursor: pointer;
  transition: transform 180ms ease, opacity 180ms ease, box-shadow 180ms ease;
}
.gcl-home-primary:hover { transform: translateY(-1px); box-shadow: 0 10px 28px color-mix(in srgb, var(--gcl-text) 14%, transparent); }
.gcl-home-primary:active { transform: translateY(1px); }
.gcl-home-overview {
  align-self: end;
  padding: 4px 0 6px 28px;
  border-left: .5px solid var(--gcl-line);
  animation: gcl-home-rise 420ms 80ms ease both;
}
.gcl-home-overview-label { margin: 0 0 18px; color: var(--gcl-muted); font-size: 9.5px; font-weight: 600; letter-spacing: .08em; }
.gcl-home-metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 0;
  border-bottom: .5px solid var(--gcl-line);
}
.gcl-home-metric:last-child { border-bottom: 0; }
.gcl-home-metric strong {
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 27px;
  font-weight: 560;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.045em;
}
.gcl-home-metric span { color: var(--gcl-muted); font-size: 10px; white-space: nowrap; }
.gcl-home-route {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 19px 0;
  border-top: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
  animation: gcl-home-rise 420ms 140ms ease both;
}
.gcl-home-route > div { display: flex; align-items: center; gap: 10px; }
.gcl-home-route strong { color: var(--gcl-secondary); font-size: 10.5px; font-weight: 560; }
.gcl-home-route i { width: 28px; height: 1px; background: linear-gradient(90deg, var(--gcl-line-strong), var(--gcl-accent)); }
.gcl-home-foot { display: flex; justify-content: space-between; gap: 16px; padding-top: 6px; color: var(--gcl-muted); font-size: 9px; }
@keyframes gcl-home-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
.gcl-sr {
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
.gcl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gcl-line);
  background:
    radial-gradient(circle at 18% -80%, color-mix(in srgb, var(--gcl-accent) 15%, transparent), transparent 48%),
    linear-gradient(180deg, color-mix(in srgb, var(--gcl-panel-2) 48%, transparent), transparent);
}
.gcl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.gcl-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gcl-accent) 38%, var(--gcl-line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-accent-soft) 72%, var(--gcl-panel));
  color: var(--gcl-accent);
}
.gcl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.gcl-title { font-size: 15px; font-weight: 680; line-height: 1.2; letter-spacing: -.015em; white-space: nowrap; }
.gcl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gcl-live svg { color: var(--gcl-ok); }
.gcl-nav {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
}
.gcl-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.gcl-header-error {
  max-width: 170px;
  overflow: hidden;
  color: var(--gcl-warn);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-tabs {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}
.gcl-tabs::-webkit-scrollbar { display: none; }
.gcl-tab {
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
  color: var(--gcl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-tab[aria-selected="true"] {
  background: var(--gcl-accent-soft);
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--gcl-accent);
}
.gcl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--gcl-text) 6%, transparent);
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gcl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.gcl-workspace {
  position: relative;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr) 348px;
  overflow: hidden;
}
.gcl-workspace.is-narrow { grid-template-columns: 216px minmax(0, 1fr); }
.gcl-workspace.is-narrow[data-detail="open"] {
  grid-template-columns: minmax(0, 1fr) minmax(320px, 38%);
}
.gcl-workspace[data-detail="open"][data-detail-kind="bill"] {
  grid-template-columns: 236px minmax(300px, 1fr) clamp(580px, 44%, 640px);
}
.gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
  grid-template-columns: minmax(0, 1fr) minmax(560px, 54%);
}
.gcl-workspace[data-detail="open"][data-detail-kind="quota"] {
  grid-template-columns: 236px minmax(320px, 1fr) clamp(460px, 38%, 520px);
}
.gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
  grid-template-columns: minmax(0, 1fr) minmax(420px, 48%);
}
.gcl-workspace.is-narrow[data-detail="open"] .gcl-rail { display: none; }
.gcl-workspace[data-detail="closed"] { grid-template-columns: 236px minmax(0, 1fr); }
.gcl-workspace.is-narrow[data-detail="closed"] { grid-template-columns: 216px minmax(0, 1fr); }
.gcl-workspace[data-detail="closed"] .gcl-detail { display: none; }
.gcl-rail, .gcl-center, .gcl-detail { min-width: 0; min-height: 0; }
.gcl-rail {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gcl-line);
  background: linear-gradient(180deg, var(--gcl-tint-cool), color-mix(in srgb, var(--gcl-panel) 74%, var(--dsw-alias-bg-base)));
}
.gcl-center {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, color-mix(in srgb, var(--gcl-tint-cool) 42%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 180px);
}
.gcl-detail {
  display: flex;
  flex-direction: column;
  border-left: .5px solid var(--gcl-line);
  background: linear-gradient(180deg, var(--gcl-tint-warm), color-mix(in srgb, var(--gcl-panel) 70%, var(--dsw-alias-bg-base)) 220px);
}
.gcl-workspace.is-narrow .gcl-detail {
  position: static;
  width: auto;
  border-left: .5px solid var(--gcl-line);
  box-shadow: none;
}
.gcl-rail-head, .gcl-detail-head {
  min-height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-bottom: .5px solid var(--gcl-line);
}
.gcl-rail-head { background: color-mix(in srgb, var(--gcl-tint-mint) 74%, var(--gcl-panel-2)); }
.gcl-section-title { min-width: 0; overflow: hidden; font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.gcl-count { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 10px; font-variant-numeric: tabular-nums; }
.gcl-spacer { flex: 1 1 auto; }
.gcl-rail-tools { flex: none; padding: 8px; border-bottom: .5px solid var(--gcl-line); }
.gcl-searchbox { width: 100%; }
.gcl-searchbox input {
  width: 100%;
  height: 30px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11.5px;
}
.gcl-searchbox input::placeholder { color: var(--gcl-muted); }
.gcl-rail-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; padding: 5px 6px 14px; }
.gcl-rail-group + .gcl-rail-group { margin-top: 9px; }
.gcl-rail-caption {
  margin: 0;
  padding: 5px 7px 4px;
  color: var(--gcl-muted);
  font-size: 10px;
  font-weight: 550;
}
.gcl-rail-hint {
  margin: 7px 7px 2px;
  color: var(--gcl-muted);
  font-size: 9.5px;
  line-height: 1.55;
}
.gcl-subcategory-group {
  padding-top: 7px;
  border-top: .5px solid var(--gcl-line);
}
.gcl-subcategory-item {
  min-height: 30px;
  align-items: center;
  padding: 4px 8px;
  border-color: transparent;
  background: transparent;
}
.gcl-subcategory-item + .gcl-subcategory-item { margin-top: 1px; }
.gcl-subcategory-item:hover { border-color: var(--gcl-line); }
.gcl-subcategory-item.is-active {
  border-color: color-mix(in srgb, var(--gcl-accent) 28%, transparent);
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-subcategory-item .gcl-rail-index { width: 18px; }
.gcl-subcategory-item .gcl-rail-title { font-size: 10.5px; }
.gcl-rail-item {
  width: 100%;
  min-height: 46px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border: .5px solid color-mix(in srgb, var(--gcl-line) 72%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-surface-card) 76%, transparent);
  color: var(--gcl-text);
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-rail-item + .gcl-rail-item { margin-top: 3px; }
.gcl-rail-item:nth-child(odd) { background: color-mix(in srgb, var(--gcl-tint-cool) 44%, transparent); }
.gcl-rail-item:nth-child(even) { background: color-mix(in srgb, var(--gcl-tint-mint) 42%, transparent); }
.gcl-rail-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-rail-item.is-active {
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-rail-index {
  width: 22px;
  flex: none;
  padding-top: 1px;
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
}
.gcl-rail-item.is-active .gcl-rail-index { color: var(--gcl-accent); }
.gcl-rail-copy { min-width: 0; flex: 1 1 auto; }
.gcl-rail-title {
  display: block;
  overflow: hidden;
  color: var(--gcl-text);
  font-size: 11.5px;
  font-weight: 550;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-rail-meta {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--gcl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gcl-rail-meta span { overflow: hidden; text-overflow: ellipsis; }
.gcl-context-item {
  min-height: 32px;
  align-items: center;
  padding: 5px 8px;
}
.gcl-context-item .gcl-rail-index { width: 18px; }
.gcl-context-count {
  flex: none;
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gcl-center-head {
  min-height: 44px;
  flex: none;
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 7px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--gcl-line);
  background: color-mix(in srgb, var(--gcl-tint-cool) 66%, var(--gcl-panel));
}
.gcl-center-head .gcl-crumbs { flex: 0 1 230px; }
.gcl-center-head .gcl-toolbar-search { width: min(240px, 28%); min-width: 160px; flex: 0 1 240px; }
.gcl-center-head .gcl-chip-row { flex: 1 1 220px; }
.gcl-center-head :is(.gcl-count, .gcl-select, button) { flex: none; }
.gcl-detail-head { background: color-mix(in srgb, var(--gcl-tint-warm) 70%, var(--gcl-panel)); }
.gcl-crumbs { min-width: 0; display: flex; align-items: center; gap: 5px; overflow: hidden; color: var(--gcl-muted); font-size: 10.5px; white-space: nowrap; }
.gcl-crumbs > span { overflow: hidden; text-overflow: ellipsis; }
.gcl-crumbs > span:last-child { color: var(--gcl-text); }
.gcl-toolbar-search { width: min(280px, 42%); min-width: 170px; flex: 1 1 190px; }
.gcl-select {
  height: 30px;
  max-width: 180px;
  padding: 0 27px 0 9px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11.5px;
}
.gcl-chip-row { display: flex; min-width: 0; flex: 1 1 240px; gap: 4px; overflow-x: auto; scrollbar-width: none; }
.gcl-chip-row::-webkit-scrollbar { display: none; }
.gcl-chip {
  height: 26px;
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 0 8px;
  border: .5px solid var(--gcl-line);
  border-radius: 7px;
  background: transparent;
  color: var(--gcl-secondary);
  font-size: 10.5px;
  cursor: pointer;
  white-space: nowrap;
}
.gcl-chip:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-chip.is-active { border-color: color-mix(in srgb, var(--gcl-accent) 35%, transparent); background: var(--gcl-accent-soft); color: var(--gcl-accent); }
.gcl-mobile-context { display: none; }
.gcl-subcategory-select { max-width: 190px; }
.gcl-filter-wrap { position: relative; flex: none; }
.gcl-filter-trigger {
  height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
.gcl-filter-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-filter-trigger.is-open,
.gcl-filter-trigger.has-active {
  border-color: color-mix(in srgb, var(--gcl-accent) 42%, var(--gcl-line));
  background: var(--gcl-accent-soft);
  color: var(--gcl-text);
}
.gcl-filter-trigger svg { transition: transform 150ms ease; }
.gcl-filter-trigger.is-open svg { transform: rotate(180deg); }
.gcl-filter-count {
  min-width: 16px;
  height: 16px;
  display: inline-grid;
  place-items: center;
  padding: 0 4px;
  border-radius: 5px;
  background: var(--gcl-accent);
  color: var(--dsw-alias-bg-base);
  font-family: var(--gcl-mono);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.gcl-filter-popover {
  position: absolute;
  z-index: 30;
  top: calc(100% + 6px);
  left: 0;
  width: min(410px, calc(100vw - 32px));
  padding: 11px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gcl-panel-2) 88%, var(--dsw-alias-bg-base));
  box-shadow: 0 16px 40px color-mix(in srgb, var(--dsw-alias-tooltip-bg) 18%, transparent);
}
.gcl-filter-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: var(--gcl-text); font-size: 11.5px; font-weight: 650; }
.gcl-filter-head .gcl-icon-button { margin-left: auto; }
.gcl-filter-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gcl-filter-field { min-width: 0; display: grid; gap: 4px; }
.gcl-filter-field > span { color: var(--gcl-muted); font-size: 9.5px; font-weight: 550; }
.gcl-filter-field select {
  width: 100%;
  height: 30px;
  min-width: 0;
  padding: 0 7px;
  border: .5px solid var(--gcl-line);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 10.5px;
}
.gcl-filter-field select:disabled { color: var(--gcl-muted); opacity: .7; }
.gcl-filter-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--gcl-secondary);
  font-size: 10.5px;
  cursor: pointer;
}
.gcl-filter-check input { width: 14px; height: 14px; accent-color: var(--gcl-accent); }
.gcl-filter-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 11px;
  padding-top: 9px;
  border-top: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
}
.gcl-filter-reset,
.gcl-filter-done {
  height: 27px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 10.5px;
  cursor: pointer;
}
.gcl-filter-reset { border: .5px solid var(--gcl-line); background: transparent; color: var(--gcl-secondary); }
.gcl-filter-reset:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-filter-reset:disabled { opacity: .45; cursor: default; }
.gcl-filter-done { border: .5px solid color-mix(in srgb, var(--gcl-accent) 38%, var(--gcl-line)); background: var(--gcl-accent-soft); color: var(--gcl-accent); font-weight: 600; }
.gcl-filter-done:hover { background: var(--gcl-accent-mid); }
.gcl-table-wrap {
  min-height: 0;
  flex: 1 1 auto;
  overflow: auto;
  scrollbar-gutter: stable;
  background: var(--dsw-alias-bg-base);
}
.gcl-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 11.5px; }
.gcl-table.bill-table { min-width: 1160px; }
.gcl-table.quota-table { min-width: 580px; table-layout: fixed; }
.gcl-table.resource-table { min-width: 1120px; table-layout: fixed; }
.gcl-table.log-table { min-width: 760px; }
.gcl-table th {
  position: sticky;
  z-index: 2;
  top: 0;
  height: 32px;
  padding: 5px 8px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 72%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-size: 9.5px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.bill-table th:nth-child(1),
.bill-table th:nth-child(2),
.bill-table th:nth-child(3) { background: color-mix(in srgb, var(--gcl-info) 10%, var(--gcl-panel-2)); }
.bill-table th:nth-child(4),
.bill-table th:nth-child(5),
.bill-table th:nth-child(8) { background: color-mix(in srgb, var(--gcl-ok) 9%, var(--gcl-panel-2)); }
.bill-table th:nth-child(6),
.bill-table th:nth-child(7) { background: color-mix(in srgb, var(--gcl-text) 4%, var(--gcl-panel-2)); }
.bill-table th:nth-child(n+9) { background: color-mix(in srgb, var(--gcl-warn) 9%, var(--gcl-panel-2)); }
.quota-table th { background: color-mix(in srgb, var(--gcl-info) 8%, var(--gcl-panel-2)); }
.resource-table th { background: color-mix(in srgb, var(--gcl-ok) 7%, var(--gcl-panel-2)); }
.gcl-table td {
  max-width: 280px;
  height: 38px;
  padding: 6px 8px;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  vertical-align: middle;
}
.gcl-table tbody tr { transition: background-color 120ms ease; }
.gcl-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.5%, transparent); }
.gcl-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.5%, transparent); }
.gcl-table tbody tr.is-clickable { cursor: pointer; }
.gcl-table tbody tr.is-clickable:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: -2px;
}
.gcl-table tbody tr:hover { background: color-mix(in srgb, var(--gcl-accent) 8%, transparent); }
.gcl-table tbody tr.is-active { background: color-mix(in srgb, var(--gcl-accent) 10%, transparent); box-shadow: inset 2px 0 0 var(--gcl-accent); }
.gcl-table tfoot td {
  height: 36px;
  border-top: .5px solid var(--gcl-line-strong);
  border-bottom: 0;
  background: color-mix(in srgb, var(--gcl-tint-warm) 64%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-sort {
  width: 100%;
  min-height: 24px;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 0 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-sort:hover { background: color-mix(in srgb, var(--gcl-accent) 8%, transparent); color: var(--gcl-text); }
.gcl-sort.is-num { justify-content: flex-end; }
.gcl-sort.is-active { color: var(--gcl-text); }
.gcl-sort svg { color: var(--gcl-accent); }
.gcl-sort-pair {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  margin-left: 1px;
  color: var(--gcl-muted);
  opacity: .56;
}
.gcl-sort-pair svg { color: currentColor; }
.gcl-sort:hover .gcl-sort-pair { color: var(--gcl-accent); opacity: 1; }
.gcl-num { text-align: right !important; font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gcl-code { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9.5px; }
.gcl-title-cell { color: var(--gcl-text); }
.gcl-quota-work {
  display: -webkit-box;
  overflow: hidden;
  color: var(--gcl-secondary);
  line-height: 1.45;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gcl-cell-button {
  max-width: 100%;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gcl-cell-button:hover { color: var(--gcl-accent); text-decoration: underline; text-underline-offset: 2px; }
.gcl-cell-sub { margin-top: 2px; overflow: hidden; color: var(--gcl-muted); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-bill-feature {
  display: -webkit-box;
  max-width: 270px;
  overflow: hidden;
  color: var(--gcl-secondary);
  line-height: 1.45;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gcl-tag {
  display: inline-flex;
  max-width: 100%;
  height: 18px;
  align-items: center;
  margin: 1px 3px 1px 0;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
  font-family: var(--gcl-mono);
  font-size: 9px;
  white-space: nowrap;
}
.gcl-tag.neutral { background: color-mix(in srgb, var(--gcl-text) 6%, transparent); color: var(--gcl-secondary); }
.gcl-tag.warn { background: color-mix(in srgb, var(--gcl-warn) 12%, transparent); color: var(--gcl-warn); }
.gcl-tag.ok { background: color-mix(in srgb, var(--gcl-ok) 12%, transparent); color: var(--gcl-ok); }
.gcl-empty-inline { padding: 34px 18px; color: var(--gcl-muted); text-align: center; }
.gcl-load-more { display: flex; justify-content: center; padding: 12px; border-top: .5px solid var(--gcl-line); }
.gcl-detail-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; }
.gcl-detail-title {
  margin: 3px 0 6px;
  color: var(--gcl-text);
  font-size: 15px;
  font-weight: 680;
  line-height: 1.38;
  letter-spacing: -.01em;
  text-wrap: balance;
}
.gcl-detail-body { padding: 12px 13px 28px; }
.gcl-detail-kicker { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9.5px; }
.gcl-meta-line { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; color: var(--gcl-muted); font-size: 10px; }
.gcl-detail-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.gcl-icon-button {
  width: 28px;
  height: 28px;
  flex: none;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--gcl-muted);
  cursor: pointer;
}
.gcl-icon-button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-block {
  margin-top: 9px;
  padding: 10px;
  border: .5px solid var(--gcl-line);
  border-radius: 9px;
  background: var(--gcl-surface-card);
}
.gcl-block:first-child { margin-top: 0; }
.gcl-detail-body > .gcl-block:nth-of-type(4n+1) { background: color-mix(in srgb, var(--gcl-tint-cool) 70%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+2) { background: color-mix(in srgb, var(--gcl-tint-mint) 68%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+3) { background: color-mix(in srgb, var(--gcl-tint-warm) 66%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+4) { background: color-mix(in srgb, var(--gcl-tint-accent) 64%, var(--gcl-surface-card)); }
.gcl-block-head { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }
.gcl-block-title { color: var(--gcl-text); font-size: 11.5px; font-weight: 650; }
.gcl-block-note { color: var(--gcl-muted); font-size: 10px; }
.gcl-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.gcl-kpi {
  min-width: 0;
  min-height: 60px;
  padding: 9px 10px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 54%, var(--gcl-surface-card));
}
.gcl-kpi:nth-child(2) { background: color-mix(in srgb, var(--gcl-tint-mint) 52%, var(--gcl-surface-card)); }
.gcl-kpi:nth-child(3) { background: color-mix(in srgb, var(--gcl-tint-warm) 50%, var(--gcl-surface-card)); }
.gcl-kpi.is-wide { grid-column: 1 / -1; min-height: 66px; }
.gcl-kpi-label { color: var(--gcl-muted); font-size: 9.5px; }
.gcl-kpi-value {
  margin-top: 5px;
  overflow: hidden;
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 16px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.035em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-kpi.is-wide .gcl-kpi-value { color: var(--gcl-accent); font-size: 20px; }
.gcl-kpi-sub { margin-top: 3px; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-facts { display: grid; gap: 7px; margin: 0; }
.gcl-fact { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 9px; align-items: baseline; }
.gcl-fact dt { color: var(--gcl-muted); font-size: 10px; }
.gcl-fact dd { min-width: 0; margin: 0; overflow: hidden; color: var(--gcl-secondary); font-size: 10.5px; line-height: 1.5; text-overflow: ellipsis; }
.gcl-rate-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.gcl-rate {
  padding: 8px 9px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 48%, var(--gcl-surface-card));
}
.gcl-rate:nth-child(even) { background: color-mix(in srgb, var(--gcl-tint-mint) 46%, var(--gcl-surface-card)); }
.gcl-rate span { display: block; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-rate strong { display: block; margin-top: 4px; color: var(--gcl-text); font-family: var(--gcl-mono); font-size: 13px; font-variant-numeric: tabular-nums; }
.gcl-fee-bar { display: flex; height: 7px; overflow: hidden; border-radius: 4px; background: color-mix(in srgb, var(--gcl-text) 6%, transparent); }
.gcl-fee-bar > span { min-width: 0; height: 100%; transition: width 180ms ease; }
.gcl-fee-bar .labor { background: var(--gcl-info); }
.gcl-fee-bar .material { background: var(--gcl-ok); }
.gcl-fee-bar .machine { background: var(--gcl-accent); }
.gcl-fee-legend { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
.gcl-fee-legend div { min-width: 0; }
.gcl-fee-legend span { display: block; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-fee-legend strong { display: block; margin-top: 2px; overflow: hidden; color: var(--gcl-text); font-family: var(--gcl-mono); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-mini-table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
.gcl-mini-table th { padding: 5px 4px; border-bottom: .5px solid var(--gcl-line-strong); color: var(--gcl-muted); font-size: 9px; font-weight: 550; text-align: left; }
.gcl-mini-table td { padding: 6px 4px; border-bottom: .5px solid var(--gcl-line); color: var(--gcl-secondary); }
.gcl-mini-table td:last-child, .gcl-mini-table th:last-child { text-align: right; }
.gcl-mini-table td.gcl-num { color: var(--gcl-text); }
.gcl-detail-table-wrap {
  overflow-x: auto;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
}
.gcl-detail-table {
  width: 100%;
  min-width: 430px;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 9.5px;
}
.gcl-detail-table th {
  height: 28px;
  padding: 5px 6px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 62%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-size: 9px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-detail-table td {
  height: 32px;
  padding: 6px;
  overflow: hidden;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-detail-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-detail-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-detail-table tbody tr:last-child td,
.gcl-detail-table tbody tr:last-child th { border-bottom: 0; }
.gcl-detail-table td.gcl-num { color: var(--gcl-text); font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; text-align: right; }
.gcl-detail-table tfoot td {
  border-bottom: 0;
  border-top: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-accent) 66%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-detail-total { color: var(--gcl-accent) !important; font-weight: 650; }
.gcl-quota-info-table { min-width: 0; }
.gcl-quota-info-table tbody tr { background: transparent; }
.gcl-quota-info-table th[scope="row"] {
  width: 68px;
  padding: 9px 10px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 34%, transparent);
  color: var(--gcl-muted);
  font-size: 9px;
  letter-spacing: .02em;
  vertical-align: top;
}
.gcl-quota-info-table td {
  height: auto;
  padding: 9px 11px;
  background: color-mix(in srgb, var(--gcl-surface-card) 76%, transparent);
  color: var(--gcl-secondary);
  font-size: 10px;
  white-space: normal;
  line-height: 1.6;
}
.gcl-quota-info-table .gcl-quota-work { display: block; overflow: visible; color: var(--gcl-text); -webkit-line-clamp: unset; white-space: normal; }
.gcl-quota-info-table tbody tr:last-child th,
.gcl-quota-info-table tbody tr:last-child td { border-bottom: 0; }
.gcl-compose-summary-table { min-width: 410px; }
.gcl-compose-summary-table th,
.gcl-compose-summary-table td { text-align: right; }
.gcl-detail-table-wrap + .gcl-fee-bar { margin-top: 8px; }
.gcl-quota-items-table { min-width: 450px; }
.gcl-quota-items-table th:nth-child(1) { width: 44px; }
.gcl-quota-items-table th:nth-child(3) { width: 38px; }
.gcl-quota-items-table th:nth-child(4) { width: 52px; }
.gcl-quota-items-table th:nth-child(5) { width: 50px; }
.gcl-quota-items-table th:nth-child(6) { width: 62px; }
.gcl-quota-items-table th:nth-child(7) { width: 68px; }
.gcl-quota-usage-table { min-width: 450px; }
.gcl-quota-usage-table th:nth-child(1) { width: 72px; }
.gcl-quota-usage-table th:nth-child(3) { width: 100px; }
.gcl-quota-usage-table th:nth-child(4) { width: 38px; }
.gcl-quota-usage-table th:nth-child(5) { width: 62px; }
.gcl-bill-prices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-top: 10px;
}
.gcl-bill-price {
  min-width: 0;
  padding: 8px 9px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 54%, var(--gcl-surface-card));
}
.gcl-bill-price:nth-child(2) { background: color-mix(in srgb, var(--gcl-tint-mint) 52%, var(--gcl-surface-card)); }
.gcl-bill-price:nth-child(3) { background: color-mix(in srgb, var(--gcl-tint-warm) 50%, var(--gcl-surface-card)); }
.gcl-bill-price span { display: block; color: var(--gcl-muted); font-size: 9px; }
.gcl-bill-price strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-bill-price.is-total strong { color: var(--gcl-accent); }
.gcl-quota-table-wrap {
  overflow-x: auto;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
}
.gcl-quota-table {
  width: 100%;
  min-width: 530px;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 9.4px;
}
.gcl-quota-table th {
  height: 30px;
  padding: 5px 6px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 62%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-quota-table th:nth-child(5) { background: color-mix(in srgb, var(--gcl-info) 10%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(6) { background: color-mix(in srgb, var(--gcl-ok) 9%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(7) { background: color-mix(in srgb, var(--gcl-warn) 9%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(8) { background: color-mix(in srgb, var(--gcl-accent) 10%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(1) { width: 68px; }
.gcl-quota-table th:nth-child(3) { width: 42px; }
.gcl-quota-table th:nth-child(4) { width: 52px; }
.gcl-quota-table th:nth-child(5),
.gcl-quota-table th:nth-child(6),
.gcl-quota-table th:nth-child(7) { width: 66px; }
.gcl-quota-table th:nth-child(8) { width: 76px; }
.gcl-quota-table td {
  height: 38px;
  padding: 6px 6px;
  overflow: hidden;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-quota-table tbody tr { transition: background-color 150ms ease; }
.gcl-quota-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-quota-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-quota-table tbody tr.is-clickable { cursor: pointer; }
.gcl-quota-table tbody tr.is-clickable:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-quota-table tbody tr.is-active {
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-quota-table tbody tr.is-clickable:focus-visible {
  position: relative;
  z-index: 1;
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: -2px;
}
.gcl-quota-table .gcl-num { color: var(--gcl-text); }
.gcl-quota-table .gcl-cell-sub { display: block; }
.gcl-quota-code { color: var(--gcl-accent); font-family: var(--gcl-mono); }
.gcl-quota-composite { color: var(--gcl-accent) !important; font-weight: 650; }
.gcl-quota-table tfoot td {
  padding: 7px;
  border-top: .5px solid var(--gcl-line-strong);
  border-bottom: 0;
  background: color-mix(in srgb, var(--gcl-tint-accent) 72%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-selected-quota-analysis {
  margin-top: 10px;
  padding-top: 10px;
  border-top: .5px solid var(--gcl-line);
}
.gcl-quota-analysis + .gcl-quota-analysis { margin-top: 12px; padding-top: 12px; border-top: .5px solid var(--gcl-line); }
.gcl-quota-analysis-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; margin-bottom: 7px; }
.gcl-quota-analysis-code {
  display: inline-flex;
  height: 20px;
  align-items: center;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
}
.gcl-quota-analysis-title { min-width: 0; flex: 1 1 auto; overflow: hidden; color: var(--gcl-text); font-size: 10.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.gcl-analysis { overflow-x: auto; border: .5px solid var(--gcl-line); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.gcl-analysis-table {
  width: 100%;
  min-width: 530px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 9.5px;
}
.gcl-analysis-table th {
  padding: 5px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 60%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-analysis-table th:nth-child(1) { background: color-mix(in srgb, var(--gcl-info) 9%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(2),
.gcl-analysis-table th:nth-child(3) { background: color-mix(in srgb, var(--gcl-ok) 8%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(n+4) { background: color-mix(in srgb, var(--gcl-warn) 8%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(1) { width: 52px; }
.gcl-analysis-table th:nth-child(3) { width: 50px; }
.gcl-analysis-table th:nth-child(4) { width: 58px; }
.gcl-analysis-table th:nth-child(5) { width: 86px; }
.gcl-analysis-table th:nth-child(6) { width: 66px; }
.gcl-analysis-table th:nth-child(7) { width: 70px; }
.gcl-analysis-table th:nth-child(8) { width: 52px; }
.gcl-analysis-table td {
  overflow: hidden;
  padding: 5px;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-analysis-table td.gcl-num { color: var(--gcl-text); }
.gcl-analysis-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-analysis-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-analysis-table tbody tr:last-child td { border-bottom: .5px solid var(--gcl-line-strong); }
.gcl-analysis-table tfoot td { padding: 7px 6px; border-bottom: 0; background: color-mix(in srgb, var(--gcl-tint-accent) 64%, var(--gcl-panel-2)); color: var(--gcl-text); }
.gcl-analysis-table tfoot tr + tr td { border-top: .5px solid var(--gcl-line); }
.gcl-analysis-fees { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; white-space: nowrap; }
.gcl-analysis-fees > strong { font-size: 10px; }
.gcl-analysis-fees span { color: var(--gcl-secondary); }
.gcl-analysis-fees b { margin-left: 3px; color: var(--gcl-text); font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; }
.gcl-analysis-total-label { color: var(--gcl-text); font-weight: 600; }
.gcl-analysis-total-value { color: var(--gcl-accent) !important; font-family: var(--gcl-mono); font-size: 11px; font-weight: 650; text-align: right; white-space: nowrap; }
.gcl-analysis-note { margin: 6px 0 0; color: var(--gcl-warn); font-size: 9.5px; line-height: 1.5; }
.gcl-usage { margin: 0; padding: 0; list-style: none; }
.gcl-usage li + li { border-top: .5px solid var(--gcl-line); }
.gcl-usage button {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gcl-text);
  text-align: left;
  cursor: pointer;
}
.gcl-usage button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-usage-copy { min-width: 0; flex: 1 1 auto; }
.gcl-usage-title { overflow: hidden; font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-usage-meta { margin-top: 2px; color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9px; }
.gcl-form { display: grid; gap: 10px; }
.gcl-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gcl-field { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.gcl-field.is-full { grid-column: 1 / -1; }
.gcl-field-label { color: var(--gcl-muted); font-size: 9.5px; }
.gcl-field-hint { color: var(--gcl-muted); font-size: 9px; line-height: 1.4; }
.gcl-input, .gcl-textarea, .gcl-select.is-full {
  width: 100%;
  min-width: 0;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11px;
}
.gcl-input, .gcl-select.is-full { height: 30px; padding: 0 8px; }
.gcl-textarea { min-height: 74px; padding: 7px 8px; resize: vertical; line-height: 1.55; }
.gcl-check { display: flex; align-items: center; gap: 6px; color: var(--gcl-secondary); font-size: 10.5px; }
.gcl-check input { accent-color: var(--gcl-accent); }
.gcl-form-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.gcl-form-error, .gcl-alert {
  padding: 8px 9px;
  border: 1px solid color-mix(in srgb, var(--gcl-danger) 30%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-danger) 8%, transparent);
  color: var(--gcl-danger);
  font-size: 10.5px;
  line-height: 1.5;
}
.gcl-alert.is-warn {
  border-color: color-mix(in srgb, var(--gcl-warn) 30%, transparent);
  background: color-mix(in srgb, var(--gcl-warn) 8%, transparent);
  color: var(--gcl-warn);
}
.gcl-notice {
  position: absolute;
  z-index: 30;
  right: 16px;
  bottom: 16px;
  max-width: min(360px, calc(100% - 32px));
  padding: 8px 11px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-panel);
  color: var(--gcl-text);
  font-size: 11px;
}
.gcl-state {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--gcl-secondary);
  text-align: center;
}
.gcl-state-icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: .5px solid var(--gcl-line);
  border-radius: 10px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
}
.gcl-state-title { color: var(--gcl-text); font-size: 13px; font-weight: 650; }
.gcl-state-copy { max-width: 420px; font-size: 11px; line-height: 1.65; }
.gcl-skeleton { padding: 10px; }
.gcl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gcl-text) 5%, transparent), color-mix(in srgb, var(--gcl-text) 10%, transparent), color-mix(in srgb, var(--gcl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: gcl-shimmer 1.25s ease-in-out infinite;
}
.gcl-spin { animation: gcl-spin .9s linear infinite; }
@keyframes gcl-shimmer { to { background-position: -120% 0; } }
@keyframes gcl-spin { to { transform: rotate(360deg); } }
.gcl-dialog { display: grid; gap: 12px; margin: 0; color: var(--gcl-secondary); font-size: 12px; line-height: 1.65; }
.gcl-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
.gcl-danger-button {
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--gcl-danger) 48%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-danger) 10%, transparent);
  color: var(--gcl-danger);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.gcl-danger-button:hover { background: color-mix(in srgb, var(--gcl-danger) 16%, transparent); }
.gcl-danger-button:active { transform: scale(.985); }
.gcl-chip:active, .gcl-rail-item:active, .gcl-tab:active, .gcl-icon-button:active { transform: translateY(1px); }
@container gaea-cost (max-width: 1180px) {
  .gcl-live { display: none; }
}
@container gaea-cost (max-width: 900px) {
  .gcl-home-shell { padding: 30px 28px 24px; }
  .gcl-home-hero {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    gap: 38px;
    padding-block: 58px 42px;
  }
  .gcl-home-overview {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-self: auto;
    padding: 20px 0 0;
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-home-overview-label { grid-column: 1 / -1; margin-bottom: 4px; }
  .gcl-home-metric {
    min-width: 0;
    display: grid;
    justify-content: start;
    gap: 4px;
    padding: 10px 14px 10px 0;
    border-right: .5px solid var(--gcl-line);
    border-bottom: 0;
  }
  .gcl-home-metric:nth-child(4) { border-right: 0; padding-left: 14px; }
  .gcl-home-route { flex-wrap: wrap; }
  .gcl-workspace { grid-template-columns: minmax(0, 1fr); }
  .gcl-workspace.is-narrow[data-detail="open"] {
    grid-template-columns: minmax(0, 1fr) minmax(300px, 42%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 55%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 55%);
  }
  .gcl-workspace[data-detail="closed"],
  .gcl-workspace.is-narrow[data-detail="closed"] { grid-template-columns: minmax(0, 1fr); }
  .gcl-rail { display: none; }
  .gcl-mobile-context { display: inline-flex; }
  .gcl-header {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 7px 10px;
    padding: 7px 10px;
  }
  .gcl-brand { grid-column: 1; grid-row: 1; }
  .gcl-header-actions { grid-column: 2; grid-row: 1; }
  .gcl-nav { grid-column: 1 / -1; grid-row: 2; }
  .gcl-tabs { width: 100%; }
  .gcl-center-head { flex-wrap: wrap; }
  .gcl-center-head .gcl-crumbs { flex: 1 1 180px; }
  .gcl-center-head .gcl-toolbar-search { flex: 1 1 220px; }
  .gcl-center-head .gcl-chip-row { flex-basis: 100%; order: 3; }
  .gcl-detail { border-left: 0; }
  .gcl-workspace.is-narrow[data-detail="open"] .gcl-detail { border-left: .5px solid var(--gcl-line); }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
}
@container gaea-cost (max-width: 620px) {
  .gcl-home-shell { padding: 22px 18px 20px; }
  .gcl-home-brand-copy span { display: none; }
  .gcl-home-local { font-size: 9px; }
  .gcl-home-hero { padding-block: 46px 34px; }
  .gcl-home-copy h1 { margin-block: 14px 17px; font-size: clamp(35px, 10vw, 46px); }
  .gcl-home-lead { font-size: 12.5px; }
  .gcl-home-actions { flex-wrap: wrap; gap: 10px 18px; margin-top: 26px; }
  .gcl-home-overview { grid-template-columns: 1fr; }
  .gcl-home-metric {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: 11px 0;
    border-right: 0;
    border-bottom: .5px solid var(--gcl-line);
  }
  .gcl-home-metric:nth-child(4) { padding-left: 0; border-bottom: 0; }
  .gcl-home-metric strong { font-size: 24px; }
  .gcl-home-route { display: grid; gap: 13px; }
  .gcl-home-route > div { flex-wrap: wrap; gap: 7px; }
  .gcl-home-route i { width: 12px; }
  .gcl-home-ambient::after { font-size: 100px; }
  .gcl-title { font-size: 15px; }
  .gcl-mark { width: 31px; height: 31px; }
  .gcl-tab { padding: 0 8px; font-size: 11px; }
  .gcl-tab svg { display: none; }
  .gcl-center-head .gcl-toolbar-search { width: 100%; flex-basis: 100%; order: 1; }
  .gcl-filter-wrap { position: static; order: 2; }
  .gcl-filter-trigger { width: 100%; justify-content: center; }
  .gcl-filter-popover {
    top: calc(100% + 4px);
    right: 10px;
    left: 10px;
    width: auto;
  }
  .gcl-filter-grid { grid-template-columns: 1fr; }
  .gcl-center-head .gcl-chip-row { order: 3; flex-basis: 100%; }
  .gcl-table { min-width: 700px; }
  .gcl-detail-body { padding-inline: 12px; }
  .gcl-form-grid { grid-template-columns: 1fr; }
  .gcl-field.is-full { grid-column: auto; }
  .gcl-kpi-grid { grid-template-columns: 1fr 1fr; }
  .gcl-workspace.is-narrow[data-detail="open"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 44%);
  }
  .gcl-workspace.is-narrow[data-detail="open"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
    grid-template-rows: minmax(0, 1fr) minmax(0, 58%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
    grid-template-rows: minmax(0, 1fr) minmax(0, 58%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gcl-root *, .gcl-root *::before, .gcl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`

async function api<T = any>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(API + path, options)
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }))
  // 带上状态码与原始载荷：调用方按结构化字段分流（如定额删除被引用 → 给强制删除）。
  if (!response.ok || !payload.ok) throw Object.assign(new Error(payload.error || `HTTP ${response.status}`), { status: response.status, payload })
  return payload as T
}

// pageOf 分页结果兜底：空页在 Go 侧是 nil 切片，序列化成 null——面板一律当空数组。
function pageOf<T>(page: PageResult<T> | null | undefined): PageResult<T> {
  return { total: 0, offset: 0, hasMore: false, ...page, items: Array.isArray(page?.items) ? page.items : [] }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function finite(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// 数字输入草稿一律存字符串：受控 number 输入每次击键后被还原成数值，「35.」
// 变回 35，小数点打不进去（35.6 成 356）。保存时用 numParse 校验再落库。
function numText(value: unknown): string {
  const n = Number(value)
  return Number.isFinite(n) ? String(n) : ''
}

// numParse 文本→数值：空串与非数字回 NaN，由调用方按字段语义报错或当 0。
function numParse(text: unknown): number {
  const t = String(text ?? '').trim()
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN
  return Number(t)
}

function money(value: unknown, blank = '-'): string {
  const n = finite(value)
  if (n <= 0) return blank
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function currency(value: unknown): string {
  const text = money(value, '0.00')
  return text === '-' ? '-' : `¥${text}`
}

function quantity(value: unknown): string {
  const n = finite(value)
  if (!n) return '0'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}

function percent(value: unknown, digits = 2): string {
  return `${(finite(value) * 100).toFixed(digits)}%`
}

function period(value?: string): string {
  if (!value) return '未标注'
  const m = value.match(/^(\d{4})-(\d{2})$/)
  return m ? `${m[1]} 年 ${Number(m[2])} 月` : value
}

function fileBase(value?: string): string {
  if (!value) return '未记录来源文件'
  const parts = value.split(/[\\/]/)
  return parts[parts.length - 1] || value
}

function effectivePrice(resource: Pick<Resource, 'currentPrice' | 'basePrice'>): number {
  return finite(resource.currentPrice) > 0 ? finite(resource.currentPrice) : finite(resource.basePrice)
}

const EMPTY_RESOURCE_CATEGORY = '__uncategorized__'

function resourceCategoryKey(path?: string): string {
  const value = String(path || '').trim()
  return value || EMPTY_RESOURCE_CATEGORY
}

function resourceCategoryLabel(key: string): string {
  if (!key || key === EMPTY_RESOURCE_CATEGORY) return '未分类'
  const parts = key.split('/').map((part) => part.trim()).filter(Boolean)
  return parts.slice(1).join(' / ') || parts[0] || '未分类'
}

function resourceCategoryLeaf(path?: string): string {
  const parts = String(path || '').split('/').map((part) => part.trim()).filter(Boolean)
  return parts[parts.length - 1] || '未分类'
}

function matchesResourceQuery(resource: Resource, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [resource.code, resource.title, resource.spec, resource.region, resource.categoryPath, resource.source]
    .some((value) => String(value || '').toLowerCase().includes(needle))
}

function parseSummary(text: string): ParsedSummary {
  const lines = new Map<string, SummaryLine>()
  for (const raw of text.split(/\r?\n/)) {
    const match = raw.match(/^- \[(.+?)\] (.*?)（(.*?)）量=([-\d.]+) 综合单价=([-\d.]+) 合价=([-\d.]+)（人=([-\d.]+) 材=([-\d.]+) 机=([-\d.]+) 分部=(.*?)(?: 导入快照=.*)?$/)
    if (!match) continue
    lines.set(match[1], {
      code: match[1],
      title: match[2],
      unit: match[3],
      quantity: finite(match[4]),
      unitPrice: finite(match[5]),
      amount: finite(match[6]),
      labor: finite(match[7]),
      material: finite(match[8]),
      machine: finite(match[9]),
      division: match[10].trim(),
    })
  }
  const direct = text.match(/人材机直接费=([-\d.]+)（人=([-\d.]+) 材=([-\d.]+) 机=([-\d.]+)）/)
  const fees = text.match(/管理费=([-\d.]+)｜利润=([-\d.]+)｜规费=([-\d.]+)｜税前=([-\d.]+)｜增值税=([-\d.]+)/)
  const total = text.match(/含税合计=([-\d.]+)/)
  return {
    lines,
    totals: direct || fees || total
      ? {
          direct: finite(direct?.[1]),
          labor: finite(direct?.[2]),
          material: finite(direct?.[3]),
          machine: finite(direct?.[4]),
          management: finite(fees?.[1]),
          profit: finite(fees?.[2]),
          regulatory: finite(fees?.[3]),
          beforeTax: finite(fees?.[4]),
          tax: finite(fees?.[5]),
          total: finite(total?.[1]),
        }
      : null,
  }
}

function useNarrowWorkspace() {
  const ref = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const apply = () => setNarrow(node.getBoundingClientRect().width <= 1180)
    apply()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(apply)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, narrow }
}

function activateRow(event: any, action: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  action()
}

function Skeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="gcl-skeleton" role="status" aria-label="正在读取造价库">
      {Array.from({ length: rows }).map((_, index) => <div className="gcl-skeleton-row" key={index} />)}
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
    <div className="gcl-state" role={tone === 'error' ? 'alert' : 'status'}>
      <span className="gcl-state-icon">
        {tone === 'error' ? <IconWarningTriangleOutlineRegular size={18} /> : <IconFolderOpenOutlineRegular size={18} />}
      </span>
      <span className="gcl-state-title">{title}</span>
      <span className="gcl-state-copy">{copy}</span>
      {action}
    </div>
  )
}

const SORT_COLLATOR = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' })

function compareSortValues(a: string | number | null, b: string | number | null, dir: SortDir): number {
  const aMissing = a === null || a === ''
  const bMissing = b === null || b === ''
  if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? 1 : -1
  const result = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : SORT_COLLATOR.compare(String(a), String(b))
  return result * (dir === 'asc' ? 1 : -1)
}

function SortHead({ label, active, dir, numeric, onSort }: {
  label: string
  active: boolean
  dir: SortDir
  numeric?: boolean
  onSort: () => void
}) {
  const title = active
    ? `当前${dir === 'asc' ? '升序' : '降序'}，再次点击${dir === 'asc' ? '切换为降序' : '恢复原始顺序'}`
    : '点击按升序排序'
  return (
    <button
      className={`gcl-sort${numeric ? ' is-num' : ''}${active ? ' is-active' : ''}`}
      type="button"
      aria-label={`按${label}排序`}
      title={title}
      onClick={onSort}
    >
      <span>{label}</span>
      {active ? (
        dir === 'asc' ? <IconChevronUpOutlineRegular size={11} /> : <IconChevronDownOutlineRegular size={11} />
      ) : (
        <span className="gcl-sort-pair" aria-hidden="true">
          <IconChevronUpOutlineRegular size={7} />
          <IconChevronDownOutlineRegular size={7} />
        </span>
      )}
    </button>
  )
}

function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [forced, setForced] = useState(false)
  const [error, setError] = useState('')
  const run = async (force = false) => {
    setBusy(true)
    setError('')
    try {
      await request.run(force)
      onClose()
    } catch (reason) {
      // 服务端报「仍被引用」时给强制删除入口（run(force) 带 force 重发）。
      if (request.forceLabel && (reason as { payload?: { referenced?: boolean } })?.payload?.referenced) setForced(true)
      setError(messageOf(reason))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={request.title}
      closeLabel="关闭确认框"
      description={request.description}
      footer={(
        <div className="gcl-dialog-actions">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>取消</Button>
          <button className="gcl-danger-button" type="button" onClick={() => void run()} disabled={busy}>
            {busy ? '处理中' : request.confirmLabel}
          </button>
          {forced && request.forceLabel && (
            <button className="gcl-danger-button" type="button" onClick={() => void run(true)} disabled={busy}>{request.forceLabel}</button>
          )}
        </div>
      )}
    >
      <div className="gcl-dialog">
        <p>此操作会落一笔面板证据卡，可在造价板块会话里按记录回滚。</p>
        {error && <div className="gcl-form-error" role="alert">{error}</div>}
      </div>
    </Modal>
  )
}

function UsageList({ rows, onOpen }: { rows: UsageRef[]; onOpen?: (row: UsageRef) => void }) {
  if (!rows.length) return <p className="gcl-block-note">暂无引用记录。</p>
  return (
    <ul className="gcl-usage">
      {rows.map((row) => (
        <li key={`${row.code}:${row.id}`}>
          <button type="button" onClick={() => onOpen?.(row)} disabled={!onOpen}>
            <div className="gcl-usage-copy">
              <div className="gcl-usage-title">{row.title}</div>
              <div className="gcl-usage-meta">
                {row.code}
                {row.owner ? ` / ${row.owner}` : ''}
                {row.quantity ? ` / 量 ${quantity(row.quantity)}` : ''}
                {row.unit ? ` ${row.unit}` : ''}
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function alignComposeItems(lines: QuotaComposeLine[], items: QuotaItem[]): Array<QuotaItem | undefined> {
  const used = new Set<number>()
  return lines.map((line, index) => {
    let matched = items.findIndex((item, rowIndex) =>
      !used.has(rowIndex) && (item.kind || '') === (line.kind || '') && (item.title || '') === (line.title || ''),
    )
    if (matched < 0 && !used.has(index)) matched = index
    if (matched < 0) return undefined
    used.add(matched)
    return items[matched]
  })
}

function BillQuotaAnalysisTable({ block, factor, itemSpecialty }: {
  block: BillQuotaBlock
  factor: number
  itemSpecialty: string
}) {
  const quota = block.quota
  const compose = block.compose
  const lines = compose?.lines || []
  const aligned = alignComposeItems(lines, quota?.items || [])
  const crossSpecialty = quota?.specialty && itemSpecialty && quota.specialty !== itemSpecialty ? quota.specialty : ''
  return (
    <section className="gcl-quota-analysis">
      <div className="gcl-quota-analysis-head">
        <span className="gcl-quota-analysis-code">{block.code}</span>
        <span className="gcl-quota-analysis-title">{quota?.title || '定额详情读取失败'}</span>
        {quota?.origCode && quota.origCode !== quota.code && <span className="gcl-tag neutral">原码 {quota.origCode}</span>}
        {quota?.derivedFrom && <span className="gcl-tag neutral" title={quota.derivedFrom}>借鉴</span>}
        {crossSpecialty && <span className="gcl-tag warn" title="清单套定额同专业优先">外专业 {crossSpecialty}</span>}
      </div>
      {!compose ? (
        <p className="gcl-analysis-note">现算失败：{block.error || '没有返回综合单价分析'}</p>
      ) : lines.length === 0 ? (
        <p className="gcl-analysis-note">该定额没有工料机消耗行，综合单价为 0。</p>
      ) : (
        <div className="gcl-analysis">
          <table className="gcl-analysis-table">
            <caption className="gcl-sr">{block.code} 综合单价分析</caption>
            <thead>
              <tr>
                <th>人材机</th>
                <th>资源</th>
                <th>单位</th>
                <th className="gcl-num">含量</th>
                <th className="gcl-num">消耗量</th>
                <th className="gcl-num">单价</th>
                <th className="gcl-num">金额</th>
                <th className="gcl-num">占比</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                const source = aligned[index]
                const consumption = factor > 0 && line.quantity > 0 ? factor * line.quantity : null
                return (
                  <tr key={`${line.kind}:${line.title}:${index}`}>
                    <td><span className="gcl-tag neutral">{line.kind || '其他'}</span></td>
                    <td title={source?.resourceCode || line.title}>
                      <div className="gcl-title-cell">{line.title || source?.resourceCode || '-'}</div>
                      {source?.resourceCode && source.resourceCode !== line.title && <div className="gcl-cell-sub">{source.resourceCode}</div>}
                    </td>
                    <td>{line.unit || '-'}</td>
                    <td className="gcl-num">{quantity(line.quantity)}</td>
                    <td className="gcl-num" title="消耗量 = 该定额在这条清单上的工程量 × 定额含量">
                      {consumption === null ? '-' : `${quantity(consumption)}${line.unit ? ` ${line.unit}` : ''}`}
                    </td>
                    <td className="gcl-num">{line.price > 0 ? money(line.price) : <span className="gcl-analysis-note">缺价</span>}</td>
                    <td className="gcl-num">{money(line.amount)}</td>
                    <td className="gcl-num">{line.sharePct > 0 ? `${line.sharePct.toFixed(1)}%` : '-'}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={8}>
                  <div className="gcl-analysis-fees">
                    <strong>三费</strong>
                    <span>人工 <b>{money(compose.laborFee)}</b></span>
                    <span>材料 <b>{money(compose.materialFee)}</b></span>
                    <span>机械 <b>{money(compose.machineFee)}</b></span>
                    {compose.outsourcedFee > 0 && <span>其中外委 <b>{money(compose.outsourcedFee)}</b></span>}
                  </div>
                </td>
              </tr>
              <tr>
                <td colSpan={6} className="gcl-analysis-total-label">综合单价（人材机，不含管理费 / 利润 / 税金）</td>
                <td colSpan={2} className="gcl-num gcl-analysis-total-value">{money(compose.compositePrice)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {(compose?.warnings || []).map((warning, index) => <p className="gcl-analysis-note" key={index}>{warning}</p>)}
      {compose && compose.zeroLines > 0 && <p className="gcl-block-note">另有 {compose.zeroLines} 条零含量或零单价行，不计入合计。</p>}
    </section>
  )
}

function ProjectsWorkspace({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const { ref, narrow } = useNarrowWorkspace()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [items, setItems] = useState<BillItem[]>([])
  const [summary, setSummary] = useState<ParsedSummary>({ lines: new Map(), totals: null })
  const [phase, setPhase] = useState<LoadPhase>('loading')
  const [detailPhase, setDetailPhase] = useState<LoadPhase>('idle')
  const [error, setError] = useState('')
  const [projectQuery, setProjectQuery] = useState('')
  const [itemQuery, setItemQuery] = useState('')
  const [division, setDivision] = useState('')
  const [activeItemId, setActiveItemId] = useState<number | null>(null)
  const [billQuotaBlocks, setBillQuotaBlocks] = useState<BillQuotaBlock[]>([])
  const [billQuotaPhase, setBillQuotaPhase] = useState<LoadPhase>('idle')
  const [selectedBillQuotaCode, setSelectedBillQuotaCode] = useState<string | null>(null)
  const [billDraft, setBillDraft] = useState<BillItem | null>(null)
  // billNum 数字字段的文本草稿（工程量/手填单价），保存时解析。
  const [billNum, setBillNum] = useState({ quantity: '', priceOverride: '' })
  const [billEditing, setBillEditing] = useState(false)
  const [ratesEditing, setRatesEditing] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [sortKey, setSortKey] = useState<BillSortKey | null>(null)
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [notice, setNotice] = useState('')
  const [saveBusy, setSaveBusy] = useState(false)
  const [rateDraft, setRateDraft] = useState({
    management: '0',
    regulatory: '0',
    profit: '0',
    tax: '0',
    profitIncludesRegulatory: false,
    controlPrice: '0',
  })

  // resetRateDraft 草稿回到项目现值（载入与「取消」共用——取消不回落会把
  // 放弃的改动留在草稿里，下次点保存就落库）。
  const resetRateDraft = (source: Project) => setRateDraft({
    management: (finite(source.managementRate) * 100).toFixed(2),
    regulatory: (finite(source.regulatoryRate) * 100).toFixed(2),
    profit: (finite(source.profitRate) * 100).toFixed(2),
    tax: (finite(source.taxRate) * 100).toFixed(2),
    profitIncludesRegulatory: !!source.profitIncludesRegulatory,
    controlPrice: String(finite(source.controlPrice)),
  })

  const flash = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3200)
  }

  useEffect(() => {
    let alive = true
    setPhase('loading')
    setError('')
    api<{ projects: Project[] }>('/projects')
      .then((payload) => {
        if (!alive) return
        setProjects(payload.projects || [])
        setPhase('ready')
        setSelectedId((current) => {
          if (current && payload.projects.some((p) => p.id === current)) return current
          return payload.projects[0]?.id ?? null
        })
      })
      .catch((reason) => {
        if (!alive) return
        setError(messageOf(reason))
        setPhase('failed')
      })
    return () => { alive = false }
  }, [refreshKey])

  useEffect(() => {
    if (selectedId === null) {
      setProject(null)
      setItems([])
      setSummary({ lines: new Map(), totals: null })
      setDetailPhase('idle')
      return
    }
    let alive = true
    setDetailPhase('loading')
    setBillEditing(false)
    setActiveItemId(null)
    setDetailOpen(false)
    const detail = api<{ project: Project; items: BillItem[] }>(`/project?id=${selectedId}`)
    const calculated = api<{ text: string }>(`/summary?id=${selectedId}`)
    Promise.allSettled([detail, calculated]).then(([projectResult, summaryResult]) => {
      if (!alive) return
      if (projectResult.status === 'fulfilled') {
        setProject(projectResult.value.project)
        setItems(projectResult.value.items || [])
        resetRateDraft(projectResult.value.project)
        setDetailPhase('ready')
      } else {
        setDetailPhase('failed')
      }
      if (summaryResult.status === 'fulfilled') {
        setSummary(parseSummary(summaryResult.value.text || ''))
      } else {
        setSummary({ lines: new Map(), totals: null })
      }
      if (projectResult.status === 'rejected') setError(messageOf(projectResult.reason))
    })
    return () => { alive = false }
  }, [selectedId, refreshKey])

  useEffect(() => {
    if (!detailOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [detailOpen])

  const loadProject = useCallback(async () => {
    if (selectedId === null) return
    const [detail, calculated] = await Promise.allSettled([
      api<{ project: Project; items: BillItem[] }>(`/project?id=${selectedId}`),
      api<{ text: string }>(`/summary?id=${selectedId}`),
    ])
    if (detail.status === 'fulfilled') {
      setProject(detail.value.project)
      setItems(detail.value.items || [])
    }
    if (calculated.status === 'fulfilled') setSummary(parseSummary(calculated.value.text || ''))
    if (detail.status === 'rejected') setError(messageOf(detail.reason))
  }, [selectedId])

  const filteredProjects = useMemo(() => {
    const query = projectQuery.trim().toLowerCase()
    if (!query) return projects
    return projects.filter((row) => [row.name, row.location, row.region, row.specialty, row.fileName]
      .some((value) => String(value || '').toLowerCase().includes(query)))
  }, [projects, projectQuery])

  const divisions = useMemo(() => Array.from(new Set(items.map((item) => item.division).filter(Boolean))), [items])
  const visibleItems = useMemo(() => {
    const query = itemQuery.trim().toLowerCase()
    const rows = items.filter((item) => {
      if (division && item.division !== division) return false
      if (!query) return true
      return [item.code, item.stdCode, item.title, item.feature, item.division, ...(item.quotaCodes || [])]
        .some((value) => String(value || '').toLowerCase().includes(query))
    })
    if (!sortKey) return rows
    const valueOf = (item: BillItem): string | number | null => {
      const line = summary.lines.get(item.code)
      if (sortKey === 'quantity') return item.quantity
      if (sortKey === 'listPrice') return item.listPrice > 0 ? item.listPrice : null
      if (sortKey === 'price') {
        const livePrice = finite(line?.unitPrice)
        if (livePrice > 0) return livePrice
        if (item.priceOverride > 0) return item.priceOverride
        return item.listPrice > 0 ? item.listPrice : null
      }
      if (sortKey === 'amount') return line ? finite(line.amount) : null
      if (sortKey === 'quotas') {
        const codes = item.quotaCodes?.length ? item.quotaCodes : [item.quotaCode].filter(Boolean)
        return codes.length ? codes.join(' ') : null
      }
      if (sortKey === 'stdCode') return item.stdCode || null
      if (sortKey === 'code') return item.code || null
      if (sortKey === 'title') return item.title || null
      if (sortKey === 'feature') return item.feature || null
      if (sortKey === 'unit') return item.unit || null
      return item.specialty || null
    }
    return [...rows].sort((a, b) => {
      const compared = compareSortValues(valueOf(a), valueOf(b), sortDir)
      return compared || a.sort - b.sort
    })
  }, [items, itemQuery, division, sortKey, sortDir, summary.lines])

  const activeItem = items.find((item) => item.id === activeItemId) || null
  useEffect(() => {
    if (!activeItem) {
      setBillQuotaBlocks([])
      setSelectedBillQuotaCode(null)
      setBillQuotaPhase('idle')
      return
    }
    const codes = Array.from(new Set([
      ...(activeItem.quotaCodes || []),
      ...(activeItem.quotaCode ? [activeItem.quotaCode] : []),
    ].filter(Boolean)))
    if (codes.length === 0) {
      setBillQuotaBlocks([])
      setSelectedBillQuotaCode(null)
      setBillQuotaPhase('ready')
      return
    }
    let alive = true
    setSelectedBillQuotaCode(null)
    setBillQuotaPhase('loading')
    Promise.all(codes.map(async (code): Promise<BillQuotaBlock> => {
      try {
        const payload = await api<{ quota: Quota; compose: QuotaCompose | null }>(`/quota?code=${encodeURIComponent(code)}`)
        return { code, quota: payload.quota, compose: payload.compose, error: '' }
      } catch (reason) {
        return { code, quota: null, compose: null, error: messageOf(reason) }
      }
    })).then((blocks) => {
      if (!alive) return
      setBillQuotaBlocks(blocks)
      setSelectedBillQuotaCode((current) =>
        current && blocks.some((block) => block.code === current) ? current : (blocks[0]?.code ?? null),
      )
      setBillQuotaPhase(blocks.some((block) => block.compose) ? 'ready' : 'failed')
    })
    return () => { alive = false }
  }, [activeItem])

  const totals = summary.totals || {
    ...EMPTY_TOTALS,
    direct: Array.from(summary.lines.values()).reduce((sum, line) => sum + line.amount, 0),
  }
  const feeTotal = Math.max(totals.labor + totals.material + totals.machine, 1)
  const directTotal = visibleItems.reduce((sum, item) => sum + (summary.lines.get(item.code)?.amount || 0), 0)
  const billQuotaTotals = useMemo(() => billQuotaBlocks.reduce((sum, block) => ({
    labor: sum.labor + finite(block.compose?.laborFee),
    material: sum.material + finite(block.compose?.materialFee),
    machine: sum.machine + finite(block.compose?.machineFee),
    composite: sum.composite + finite(block.compose?.compositePrice),
  }), { labor: 0, material: 0, machine: 0, composite: 0 }), [billQuotaBlocks])

  const sortBy = (key: BillSortKey) => {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir('asc')
    } else if (sortDir === 'asc') {
      setSortDir('desc')
    } else {
      setSortKey(null)
    }
  }
  const sortAria = (key: BillSortKey): 'none' | 'ascending' | 'descending' =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'

  const openBill = (item: BillItem) => {
    setActiveItemId(item.id)
    setBillDraft({ ...item })
    setBillNum({ quantity: numText(item.quantity), priceOverride: numText(item.priceOverride) })
    setBillEditing(false)
    setDetailOpen(true)
  }

  const openProjectSummary = () => {
    setActiveItemId(null)
    setBillEditing(false)
    setDetailOpen(true)
  }

  const saveRates = async () => {
    if (!project) return
    const managementRate = numParse(rateDraft.management)
    const regulatoryRate = numParse(rateDraft.regulatory)
    const profitRate = numParse(rateDraft.profit)
    const taxRate = numParse(rateDraft.tax)
    const controlPrice = rateDraft.controlPrice.trim() === '' ? 0 : numParse(rateDraft.controlPrice)
    const namedRates: Array<[string, number]> = [
      ['管理费率', managementRate], ['规费费率', regulatoryRate], ['利润率', profitRate], ['税率', taxRate], ['控制价', controlPrice],
    ]
    const badRate = namedRates.find(([, value]) => !(value >= 0))
    if (badRate) {
      setError(`${badRate[0]}须是不小于 0 的数字（该段不计取请填 0）`)
      return
    }
    setSaveBusy(true)
    setError('')
    try {
      await api('/rates/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          project_id: project.id,
          management_rate: managementRate / 100,
          regulatory_rate: regulatoryRate / 100,
          profit_rate: profitRate / 100,
          tax_rate: taxRate / 100,
          profit_includes_regulatory: rateDraft.profitIncludesRegulatory,
          control_price: controlPrice,
        }),
      })
      setRatesEditing(false)
      flash('项目取费已保存')
      await loadProject()
      onChanged()
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setSaveBusy(false)
    }
  }

  const saveBill = async () => {
    if (!billDraft) return
    const quantity = numParse(billNum.quantity)
    const priceText = billNum.priceOverride.trim()
    const priceOverride = priceText === '' ? 0 : numParse(priceText)
    if (!(quantity > 0)) {
      setError('工程量须是大于 0 的数字')
      return
    }
    if (!(priceOverride >= 0)) {
      setError('手填单价须是不小于 0 的数字（0 表示按挂接定额现算）')
      return
    }
    setSaveBusy(true)
    setError('')
    try {
      await api('/bill/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ item: { ...billDraft, quantity, priceOverride } }),
      })
      setBillEditing(false)
      flash(`清单项 ${billDraft.code} 已保存`)
      await loadProject()
      onChanged()
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setSaveBusy(false)
    }
  }

  const askDeleteBill = () => {
    if (!activeItem || !project) return
    setConfirm({
      title: '删除清单项',
      description: `将删除 ${activeItem.code} ${activeItem.title}，对应定额挂接一同清理。`,
      confirmLabel: '删除清单项',
      run: async () => {
        await api('/bill/delete', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ project_id: project.id, id: activeItem.id }),
        })
        setActiveItemId(null)
        setBillEditing(false)
        await loadProject()
        onChanged()
        flash('清单项已删除')
      },
    })
  }

  return (
    <div
      ref={ref}
      className={`gcl-workspace${narrow ? ' is-narrow' : ''}${detailOpen ? ' is-detail-open' : ''}`}
      data-detail={detailOpen ? 'open' : 'closed'}
      data-detail-kind={activeItem ? 'bill' : 'project'}
    >
      <aside className="gcl-rail" aria-label="项目导航">
        <div className="gcl-rail-head">
          <span className="gcl-section-title">项目案例</span>
          <span className="gcl-count">{filteredProjects.length}/{projects.length}</span>
        </div>
        <div className="gcl-rail-tools">
          <Input
            className="gcl-searchbox"
            aria-label="搜索项目"
            placeholder="搜索项目、地区、专业"
            value={projectQuery}
            onChange={(event) => setProjectQuery(event.target.value)}
            icon={<IconSearchOutlineRegular size={14} />}
          />
        </div>
        <div className="gcl-rail-scroll">
          <p className="gcl-rail-caption">按最近更新读取</p>
          {filteredProjects.map((row, index) => (
            <button
              type="button"
              key={row.id}
              className={`gcl-rail-item${selectedId === row.id ? ' is-active' : ''}`}
              onClick={() => setSelectedId(row.id)}
              title={row.name}
            >
              <span className="gcl-rail-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="gcl-rail-copy">
                <span className="gcl-rail-title">{row.name}</span>
                <span className="gcl-rail-meta">
                  <span>{row.region || '地区未标注'}</span>
                  <span>/</span>
                  <span>{row.pricePeriod || '期数待补'}</span>
                  <span>/</span>
                  <span>{row.itemCount} 行</span>
                </span>
              </span>
            </button>
          ))}
          {phase === 'failed' && <div className="gcl-alert">{error}</div>}
        </div>
      </aside>

      <section className="gcl-center" aria-label="项目清单工作区">
        <div className="gcl-center-head">
          <div className="gcl-crumbs">
            <span>项目清单</span>
            <IconChevronRightOutlineRegular size={11} />
            <span>{project?.name || '请选择项目'}</span>
          </div>
          <select className="gcl-select gcl-mobile-context" aria-label="切换项目" value={selectedId ?? ''} onChange={(event) => setSelectedId(Number(event.target.value) || null)}>
            {projects.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
          <Input
            className="gcl-searchbox gcl-toolbar-search"
            aria-label="搜索清单项"
            placeholder="搜索编码、名称、特征、定额"
            value={itemQuery}
            onChange={(event) => setItemQuery(event.target.value)}
            icon={<IconSearchOutlineRegular size={14} />}
          />
          <div className="gcl-chip-row" role="group" aria-label="分部筛选">
            <button className={`gcl-chip${division === '' ? ' is-active' : ''}`} type="button" aria-pressed={division === ''} onClick={() => setDivision('')}>全部分部</button>
            {divisions.map((name) => (
              <button className={`gcl-chip${division === name ? ' is-active' : ''}`} type="button" aria-pressed={division === name} key={name} onClick={() => setDivision(name)}>{name}</button>
            ))}
          </div>
          <span className="gcl-count">{visibleItems.length}/{items.length} 行</span>
          {project && (
            <Button size="sm" variant="outline" icon={<IconInfoOutlineRegular size={13} />} onClick={openProjectSummary}>
              项目摘要
            </Button>
          )}
        </div>
        <div className="gcl-table-wrap">
          {detailPhase === 'loading' && <Skeleton rows={9} />}
          {detailPhase === 'failed' && <StatePanel title="项目读取失败" copy={error || '数据库暂时无法返回该项目。'} tone="error" />}
          {detailPhase === 'ready' && visibleItems.length === 0 && (
            <div className="gcl-empty-inline">没有匹配的清单项，清除筛选或换一个关键词。</div>
          )}
          {detailPhase === 'ready' && visibleItems.length > 0 && (
            <table className="gcl-table bill-table">
              <caption className="gcl-sr">{project?.name} 工程量清单，共 {visibleItems.length} 行</caption>
              <thead>
                <tr>
                  <th aria-sort={sortAria('specialty')} style={{ width: 88 }}><SortHead label="专业" active={sortKey === 'specialty'} dir={sortDir} onSort={() => sortBy('specialty')} /></th>
                  <th aria-sort={sortAria('stdCode')} style={{ width: 86 }}><SortHead label="标准编码" active={sortKey === 'stdCode'} dir={sortDir} onSort={() => sortBy('stdCode')} /></th>
                  <th aria-sort={sortAria('code')} style={{ width: 74 }}><SortHead label="项目原码" active={sortKey === 'code'} dir={sortDir} onSort={() => sortBy('code')} /></th>
                  <th aria-sort={sortAria('title')} style={{ width: 160 }}><SortHead label="清单名称" active={sortKey === 'title'} dir={sortDir} onSort={() => sortBy('title')} /></th>
                  <th aria-sort={sortAria('feature')} style={{ width: 260 }}><SortHead label="项目特征" active={sortKey === 'feature'} dir={sortDir} onSort={() => sortBy('feature')} /></th>
                  <th aria-sort={sortAria('unit')} style={{ width: 48 }}><SortHead label="单位" active={sortKey === 'unit'} dir={sortDir} onSort={() => sortBy('unit')} /></th>
                  <th aria-sort={sortAria('quantity')} className="gcl-num" style={{ width: 82 }}><SortHead label="工程量" active={sortKey === 'quantity'} dir={sortDir} numeric onSort={() => sortBy('quantity')} /></th>
                  <th aria-sort={sortAria('quotas')} style={{ width: 142 }}><SortHead label="定额挂接" active={sortKey === 'quotas'} dir={sortDir} onSort={() => sortBy('quotas')} /></th>
                  <th aria-sort={sortAria('listPrice')} className="gcl-num" style={{ width: 80 }}><SortHead label="原表单价" active={sortKey === 'listPrice'} dir={sortDir} numeric onSort={() => sortBy('listPrice')} /></th>
                  <th aria-sort={sortAria('price')} className="gcl-num" style={{ width: 80 }}><SortHead label="现算单价" active={sortKey === 'price'} dir={sortDir} numeric onSort={() => sortBy('price')} /></th>
                  <th aria-sort={sortAria('amount')} className="gcl-num" style={{ width: 100 }}><SortHead label="合价" active={sortKey === 'amount'} dir={sortDir} numeric onSort={() => sortBy('amount')} /></th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const line = summary.lines.get(item.code)
                  const unitPrice = line?.unitPrice || (item.priceOverride > 0 ? item.priceOverride : item.listPrice)
                  return (
                    <tr
                      key={item.id}
                      className={`is-clickable${activeItemId === item.id ? ' is-active' : ''}`}
                      tabIndex={0}
                      aria-label={`查看清单项 ${item.code} ${item.title}`}
                      onClick={() => openBill(item)}
                      onKeyDown={(event) => activateRow(event, () => openBill(item))}
                    >
                      <td>{item.specialty ? <span className="gcl-tag neutral">{item.specialty}</span> : <span className="gcl-tag warn">未标注</span>}</td>
                      <td className="gcl-code">{item.stdCode || '未归'}</td>
                      <td className="gcl-code" title="项目/标书原码">{item.code}</td>
                      <td><span className="gcl-title-cell" title={item.title}>{item.title}</span></td>
                      <td><div className="gcl-bill-feature" title={item.feature}>{item.feature || '未填写项目特征'}</div></td>
                      <td>{item.unit || '-'}</td>
                      <td className="gcl-num">{quantity(item.quantity)}</td>
                      <td>
                        {(item.quotaCodes?.length ? item.quotaCodes : [item.quotaCode].filter(Boolean)).map((code) => (
                          <span className="gcl-tag" key={code}>{code}</span>
                        ))}
                        {!item.quotaCodes?.length && !item.quotaCode && <span className="gcl-tag neutral">手填</span>}
                      </td>
                      <td className="gcl-num">{money(item.listPrice)}</td>
                      <td className="gcl-num">{money(unitPrice)}</td>
                      <td className="gcl-num"><strong>{money(line?.amount)}</strong></td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={10}>当前筛选合价</td>
                  <td className="gcl-num">{money(directTotal)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </section>

      <aside className="gcl-detail" aria-label="项目详情" hidden={!detailOpen}>
        <div className="gcl-detail-head">
          <button className="gcl-icon-button" type="button" aria-label="关闭详情" onClick={() => setDetailOpen(false)}>
            <IconCloseOutlineRegular size={15} />
          </button>
          <span className="gcl-section-title">{activeItem ? '清单项分析' : '项目摘要'}</span>
          <span className="gcl-spacer" />
          {activeItem ? (
            <Button size="sm" variant="outline" icon={<IconChevronLeftOutlineRegular size={13} />} onClick={openProjectSummary}>项目</Button>
          ) : project ? (
            <Button size="sm" variant="outline" icon={<IconSettingsOutlineRegular size={13} />} onClick={() => setRatesEditing((value) => !value)}>
              {ratesEditing ? '收起编辑' : '编辑取费'}
            </Button>
          ) : null}
        </div>
        <div className="gcl-detail-scroll">
          {detailPhase === 'loading' && <Skeleton rows={7} />}
          {detailPhase === 'failed' && <StatePanel title="详情读取失败" copy={error} tone="error" />}
          {detailPhase === 'ready' && !project && <StatePanel title="请选择项目" copy="从左侧项目列表进入一个测算项目。" />}
          {detailPhase === 'ready' && project && !activeItem && (
            <div className="gcl-detail-body">
              <div className="gcl-detail-kicker">PROJECT / #{project.id}</div>
              <h2 className="gcl-detail-title">{project.name}</h2>
              <div className="gcl-meta-line">
                <span className="gcl-tag neutral">{project.specialty || '专业未标注'}</span>
                <span>{project.region || '地区未标注'}</span>
                <span>{period(project.pricePeriod)}</span>
                <span>{project.itemCount} 行清单</span>
              </div>

              <section className="gcl-block">
                <div className="gcl-block-head">
                  <span className="gcl-block-title">项目现算</span>
                  <span className="gcl-block-note">综合单价只含人材机</span>
                </div>
                <div className="gcl-kpi-grid">
                  <div className="gcl-kpi is-wide">
                    <div className="gcl-kpi-label">含税合计</div>
                    <div className="gcl-kpi-value">{currency(totals.total)}</div>
                    <div className="gcl-kpi-sub">人材机直接费 {currency(totals.direct)}</div>
                  </div>
                  <div className="gcl-kpi">
                    <div className="gcl-kpi-label">企业管理费</div>
                    <div className="gcl-kpi-value">{currency(totals.management)}</div>
                  </div>
                  <div className="gcl-kpi">
                    <div className="gcl-kpi-label">增值税</div>
                    <div className="gcl-kpi-value">{currency(totals.tax)}</div>
                  </div>
                </div>
                <div className="gcl-fee-bar" aria-label="人材机构成">
                  <span className="labor" style={{ width: `${(totals.labor / feeTotal) * 100}%` }} />
                  <span className="material" style={{ width: `${(totals.material / feeTotal) * 100}%` }} />
                  <span className="machine" style={{ width: `${(totals.machine / feeTotal) * 100}%` }} />
                </div>
                <div className="gcl-fee-legend">
                  <div><span>人工</span><strong>{money(totals.labor)}</strong></div>
                  <div><span>材料</span><strong>{money(totals.material)}</strong></div>
                  <div><span>机械</span><strong>{money(totals.machine)}</strong></div>
                </div>
              </section>

              <section className="gcl-block">
                <div className="gcl-block-head">
                  <span className="gcl-block-title">取费口径</span>
                  <span className="gcl-block-note">0 表示显式不计取</span>
                </div>
                {ratesEditing ? (
                  <div className="gcl-form">
                    <div className="gcl-form-grid">
                      <label className="gcl-field"><span className="gcl-field-label">管理费率 (%)</span><input className="gcl-input" inputMode="decimal" value={rateDraft.management} onChange={(event) => setRateDraft({ ...rateDraft, management: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">规费费率 (%)</span><input className="gcl-input" inputMode="decimal" value={rateDraft.regulatory} onChange={(event) => setRateDraft({ ...rateDraft, regulatory: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">利润率 (%)</span><input className="gcl-input" inputMode="decimal" value={rateDraft.profit} onChange={(event) => setRateDraft({ ...rateDraft, profit: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">税率 (%)</span><input className="gcl-input" inputMode="decimal" value={rateDraft.tax} onChange={(event) => setRateDraft({ ...rateDraft, tax: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">控制价（元）</span><input className="gcl-input" inputMode="decimal" value={rateDraft.controlPrice} onChange={(event) => setRateDraft({ ...rateDraft, controlPrice: event.target.value })} /></label>
                    </div>
                    <label className="gcl-check"><input type="checkbox" checked={rateDraft.profitIncludesRegulatory} onChange={(event) => setRateDraft({ ...rateDraft, profitIncludesRegulatory: event.target.checked })} />利润基数含规费</label>
                    {error && <div className="gcl-form-error" role="alert">{error}</div>}
                    <div className="gcl-form-actions">
                      <Button size="sm" variant="primary" onClick={() => void saveRates()} disabled={saveBusy}>{saveBusy ? '保存中' : '保存取费'}</Button>
                      <Button size="sm" variant="outline" onClick={() => { if (project) resetRateDraft(project); setRatesEditing(false) }} disabled={saveBusy}>取消</Button>
                    </div>
                  </div>
                ) : (
                  <div className="gcl-rate-grid">
                    <div className="gcl-rate"><span>企业管理费</span><strong>{percent(project.managementRate)}</strong></div>
                    <div className="gcl-rate"><span>规费</span><strong>{percent(project.regulatoryRate)}</strong></div>
                    <div className="gcl-rate"><span>利润</span><strong>{percent(project.profitRate)}</strong></div>
                    <div className="gcl-rate"><span>增值税</span><strong>{percent(project.taxRate)}</strong></div>
                  </div>
                )}
              </section>

              <section className="gcl-block">
                <div className="gcl-block-head"><span className="gcl-block-title">项目资料</span></div>
                <dl className="gcl-facts">
                  <div className="gcl-fact"><dt>封面地址</dt><dd title={project.location}>{project.location || '未标注'}</dd></div>
                  <div className="gcl-fact"><dt>工期</dt><dd title={project.duration}>{project.duration || '未标注'}</dd></div>
                  <div className="gcl-fact"><dt>计价口径</dt><dd title={project.pricing}>{project.pricing || '未标注'}</dd></div>
                  <div className="gcl-fact"><dt>来源文件</dt><dd title={project.fileName}>{fileBase(project.fileName)}</dd></div>
                </dl>
                <p className="gcl-block-note" style={{ marginTop: 9 }}>金额以库内现算链为准，导入快照差异保留在会话回执中。</p>
              </section>
            </div>
          )}
          {detailPhase === 'ready' && activeItem && (
            <div className="gcl-detail-body">
              <div className="gcl-detail-kicker">BILL / {activeItem.stdCode || activeItem.code}</div>
              <h2 className="gcl-detail-title">{activeItem.title}</h2>
              <div className="gcl-meta-line">
                <span className="gcl-tag neutral">{activeItem.code}</span>
                {activeItem.measureCode && <span>计量 {activeItem.measureCode}</span>}
                <span>{activeItem.unit}</span>
                <span>量 {quantity(activeItem.quantity)}</span>
                <span>{activeItem.division || '分部未标注'}</span>
              </div>
              <div className="gcl-detail-actions">
                <Button size="sm" variant="outline" icon={<IconEditOutlineRegular size={13} />} onClick={() => setBillEditing((value) => !value)}>
                  {billEditing ? '收起编辑' : '编辑清单项'}
                </Button>
                <Button size="sm" variant="outline" icon={<IconTrashOutlineRegular size={13} />} onClick={askDeleteBill}>删除</Button>
              </div>

              {(() => {
                const line = summary.lines.get(activeItem.code)
                const unitPrice = line?.unitPrice || (activeItem.priceOverride > 0 ? activeItem.priceOverride : activeItem.listPrice)
                const amount = line?.amount || unitPrice * activeItem.quantity
                return (
                  <>
                    <section className="gcl-block">
                      <div className="gcl-bill-prices">
                        <div className="gcl-bill-price"><span>原表单价</span><strong>{money(activeItem.listPrice)}</strong></div>
                        <div className="gcl-bill-price"><span>{activeItem.priceOverride > 0 ? '手填单价' : '现算单价'}</span><strong>{money(unitPrice)}</strong></div>
                        <div className="gcl-bill-price is-total"><span>合价</span><strong>{money(amount)}</strong></div>
                      </div>
                    </section>
                    <section className="gcl-block">
                      <div className="gcl-block-head">
                        <span className="gcl-block-title">定额综合单价分析</span>
                        <span className="gcl-block-note">{billQuotaBlocks.length} 条挂接定额</span>
                      </div>
                      {billQuotaPhase === 'loading' && <Skeleton rows={4} />}
                      {billQuotaPhase === 'failed' && billQuotaBlocks.length === 0 && (
                        <p className="gcl-analysis-note">定额现算读取失败，请稍后重试。</p>
                      )}
                      {billQuotaBlocks.length > 0 && (
                        <div className="gcl-quota-table-wrap">
                          <table className="gcl-quota-table">
                            <caption className="gcl-sr">{activeItem.title} 挂接定额综合单价分析</caption>
                            <thead>
                              <tr>
                                <th scope="col">定额编码</th>
                                <th scope="col">定额名称</th>
                                <th scope="col">单位</th>
                                <th scope="col">专业</th>
                                <th scope="col" className="gcl-num">人工</th>
                                <th scope="col" className="gcl-num">材料</th>
                                <th scope="col" className="gcl-num">机械</th>
                                <th scope="col" className="gcl-num">综合单价</th>
                              </tr>
                            </thead>
                            <tbody>
                              {billQuotaBlocks.map((block) => {
                                const selected = selectedBillQuotaCode === block.code
                                return (
                                  <tr
                                    key={block.code}
                                    className={`is-clickable${selected ? ' is-active' : ''}`}
                                    tabIndex={0}
                                    aria-current={selected ? 'true' : undefined}
                                    aria-label={`查看定额 ${block.code} ${block.quota?.title || '定额读取失败'}`}
                                    onClick={() => setSelectedBillQuotaCode(block.code)}
                                    onKeyDown={(event) => activateRow(event, () => setSelectedBillQuotaCode(block.code))}
                                  >
                                    <td className="gcl-quota-code">{block.code}</td>
                                    <td title={block.quota?.title || '定额读取失败'}>
                                      <span className="gcl-title-cell">{block.quota?.title || '定额读取失败'}</span>
                                      {block.quota?.derivedFrom && <span className="gcl-cell-sub">{block.quota.derivedFrom}</span>}
                                    </td>
                                    <td>{block.quota?.unit || '-'}</td>
                                    <td>{block.quota?.specialty || '未标注'}</td>
                                    <td className="gcl-num">{money(block.compose?.laborFee, '0.00')}</td>
                                    <td className="gcl-num">{money(block.compose?.materialFee, '0.00')}</td>
                                    <td className="gcl-num">{money(block.compose?.machineFee, '0.00')}</td>
                                    <td className="gcl-num gcl-quota-composite">{money(block.compose?.compositePrice, '0.00')}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                            <tfoot>
                              <tr>
                                <td colSpan={4}>挂接定额汇总 · {billQuotaBlocks.length} 条，按各项展示单价汇总</td>
                                <td className="gcl-num">{money(billQuotaTotals.labor, '0.00')}</td>
                                <td className="gcl-num">{money(billQuotaTotals.material, '0.00')}</td>
                                <td className="gcl-num">{money(billQuotaTotals.machine, '0.00')}</td>
                                <td className="gcl-num gcl-quota-composite">{money(billQuotaTotals.composite, '0.00')}</td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      )}
                      {(() => {
                        const selected = billQuotaBlocks.find((block) => block.code === selectedBillQuotaCode)
                        if (!selected) return null
                        const linked = finite(activeItem.linkQuantities?.[selected.code])
                        const factor = linked > 0 ? linked : activeItem.quantity
                        return (
                          <div className="gcl-selected-quota-analysis">
                            <BillQuotaAnalysisTable block={selected} factor={factor} itemSpecialty={activeItem.specialty} />
                          </div>
                        )
                      })()}
                      {billQuotaPhase === 'ready' && billQuotaBlocks.length === 0 && (
                        <p className="gcl-block-note">这条清单项没有挂接定额，属于手填项。</p>
                      )}
                    </section>
                  </>
                )
              })()}

              {billEditing && billDraft && (
                <section className="gcl-block">
                  <div className="gcl-form">
                    <div className="gcl-form-grid">
                      <label className="gcl-field"><span className="gcl-field-label">工程量</span><input className="gcl-input" inputMode="decimal" value={billNum.quantity} onChange={(event) => setBillNum({ ...billNum, quantity: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">分部</span><input className="gcl-input" value={billDraft.division} onChange={(event) => setBillDraft({ ...billDraft, division: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">手填单价</span><input className="gcl-input" inputMode="decimal" value={billNum.priceOverride} onChange={(event) => setBillNum({ ...billNum, priceOverride: event.target.value })} /><span className="gcl-field-hint">0 表示按挂接定额现算</span></label>
                      <label className="gcl-field"><span className="gcl-field-label">专业</span><input className="gcl-input" value={billDraft.specialty} onChange={(event) => setBillDraft({ ...billDraft, specialty: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">工序特征</span><textarea className="gcl-textarea" value={billDraft.feature} onChange={(event) => setBillDraft({ ...billDraft, feature: event.target.value })} /></label>
                    </div>
                    {error && <div className="gcl-form-error" role="alert">{error}</div>}
                    <div className="gcl-form-actions">
                      <Button size="sm" variant="primary" onClick={() => void saveBill()} disabled={saveBusy}>{saveBusy ? '保存中' : '保存清单项'}</Button>
                      <Button size="sm" variant="outline" onClick={() => { setBillDraft({ ...activeItem }); setBillEditing(false) }} disabled={saveBusy}>取消</Button>
                    </div>
                  </div>
                </section>
              )}
              <section className="gcl-block">
                <p className="gcl-block-note">清单项只计算工程量与综合单价。管理费、利润、规费和税金在项目合计层统一取费。</p>
              </section>
            </div>
          )}
        </div>
      </aside>

      {notice && <div className="gcl-notice" role="status">{notice}</div>}
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </div>
  )
}

function QuotasWorkspace({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const { ref, narrow } = useNarrowWorkspace()
  // 列表查询的代次计数与在途位：reload（权威重查）与 loadMore 共用一把计数器，
  // 谁后发起谁作废对方——双击不重复追加、切筛选后旧分页响应不混进新列表
  //（2026-12-26 审计，照方案面板检索的写法补）。
  const listSeq = useRef(0)
  const loadMoreBusy = useRef(false)
  const [page, setPage] = useState<PageResult<Quota>>({ items: [], total: 0, offset: 0, hasMore: false })
  const [phase, setPhase] = useState<LoadPhase>('loading')
  const [detailPhase, setDetailPhase] = useState<LoadPhase>('idle')
  const [query, setQuery] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [specialties, setSpecialties] = useState<string[]>([])
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [quota, setQuota] = useState<Quota | null>(null)
  const [composeData, setComposeData] = useState<QuotaCompose | null>(null)
  const [usage, setUsage] = useState<UsageRef[]>([])
  const [draft, setDraft] = useState<Quota | null>(null)
  // itemNum 含量行数字字段的文本草稿（与 draft.items 同序），保存时解析。
  const [itemNum, setItemNum] = useState<Array<{ quantity: string; lossRate: string }>>([])
  const [editing, setEditing] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saveBusy, setSaveBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [sortKey, setSortKey] = useState<'code' | 'title' | 'usage'>('code')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const flash = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3200)
  }

  // loadQuotaDraft 草稿与含量行文本草稿同拍载入（null=清空）。
  const loadQuotaDraft = (quota: Quota | null) => {
    setDraft(quota ? structuredClone(quota) : null)
    setItemNum((quota?.items || []).map((item) => ({ quantity: numText(item.quantity), lossRate: numText(item.lossRate) })))
  }

  useEffect(() => {
    api<{ dicts: Record<string, DictItem[]> }>('/dicts').then((payload) => {
      const names = (payload.dicts?.specialty || []).map((item) => item.name).filter(Boolean)
      setSpecialties(Array.from(new Set(names)))
    }).catch(() => {})
  }, [refreshKey])

  useEffect(() => {
    let alive = true
    setPhase('loading')
    setError('')
    const timer = window.setTimeout(() => {
      // 权威重查发起：作废在途的 loadMore（旧筛选的分页不许拼进新列表）
      listSeq.current += 1
      const params = new URLSearchParams({ keyword: query, specialty, offset: '0' })
      api<{ quotas: PageResult<Quota> }>(`/quotas?${params}`)
        .then((payload) => {
          if (!alive) return
          const quotas = pageOf(payload.quotas)
          setPage(quotas)
          setPhase('ready')
          setSelectedCode((current) => quotas.items.some((row) => row.code === current) ? current : (quotas.items[0]?.code ?? null))
        })
        .catch((reason) => {
          if (!alive) return
          setError(messageOf(reason))
          setPhase('failed')
        })
    }, query.trim() ? 240 : 0)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [query, specialty, refreshKey])

  useEffect(() => {
    if (!selectedCode) {
      setQuota(null)
      setComposeData(null)
      setUsage([])
      setDraft(null)
      setDetailPhase('idle')
      return
    }
    let alive = true
    setDetailPhase('loading')
    setEditing(false)
    Promise.all([
      api<{ quota: Quota; compose: QuotaCompose | null }>(`/quota?code=${encodeURIComponent(selectedCode)}`),
      api<{ usage: UsageRef[] }>(`/quota/usage?code=${encodeURIComponent(selectedCode)}`),
    ]).then(([quotaPayload, usagePayload]) => {
      if (!alive) return
      setQuota(quotaPayload.quota)
      setComposeData(quotaPayload.compose)
      setUsage(usagePayload.usage || [])
      setDraft(structuredClone(quotaPayload.quota))
      setDetailPhase('ready')
    }).catch((reason) => {
      if (!alive) return
      setError(messageOf(reason))
      setDetailPhase('failed')
    })
    return () => { alive = false }
  }, [selectedCode, refreshKey])

  useEffect(() => {
    if (!detailOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [detailOpen])

  // reload(override)：override 显式给出选中项（null=已删除，不再回拉详情——
  // 闭包里的 selectedCode 仍是旧值，照旧值回拉只会得到 404）。
  const reload = useCallback(async (selectedOverride?: string | null) => {
    const activeCode = selectedOverride === undefined ? selectedCode : selectedOverride
    // 增删改后的整单重拉同样作废在途 loadMore（同 loadMore 注）
    listSeq.current += 1
    const params = new URLSearchParams({ keyword: query, specialty, offset: '0' })
    const payload = await api<{ quotas: PageResult<Quota> }>(`/quotas?${params}`)
    const quotas = pageOf(payload.quotas)
    setPage(quotas)
    if (activeCode && quotas.items.some((row) => row.code === activeCode)) {
      const [quotaPayload, usagePayload] = await Promise.all([
        api<{ quota: Quota; compose: QuotaCompose | null }>(`/quota?code=${encodeURIComponent(activeCode)}`),
        api<{ usage: UsageRef[] }>(`/quota/usage?code=${encodeURIComponent(activeCode)}`),
      ])
      setQuota(quotaPayload.quota)
      setComposeData(quotaPayload.compose)
      setUsage(usagePayload.usage || [])
      loadQuotaDraft(quotaPayload.quota)
    }
  }, [query, specialty, selectedCode])

  const loadMore = async () => {
    // offset 以本列表已加载条数为准：page.offset 是服务端回的「本页起点」，loadMore
    // 后被载荷展开覆盖成最后一块的起点，再加累计条数会从第三页起跳条（2026-12-19 审计）。
    // busy 位挡双击连发；seq 对账（与 reload 共用 listSeq）挡「重查后旧分页响应混列表」。
    if (loadMoreBusy.current) return
    loadMoreBusy.current = true
    const requestId = ++listSeq.current
    const params = new URLSearchParams({ keyword: query, specialty, offset: String(page.items.length) })
    try {
      const payload = await api<{ quotas: PageResult<Quota> }>(`/quotas?${params}`)
      if (requestId !== listSeq.current) return
      setPage(pageOf({ ...payload.quotas, items: [...page.items, ...(payload.quotas?.items || [])] }))
    } catch (reason) {
      if (requestId !== listSeq.current) return
      setError(messageOf(reason))
    } finally {
      loadMoreBusy.current = false
    }
  }

  const rows = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1
    return [...page.items].sort((a, b) => {
      if (sortKey === 'usage') return (finite(a.usageCount) - finite(b.usageCount)) * sign
      if (sortKey === 'title') return a.title.localeCompare(b.title, 'zh-CN') * sign
      return a.code.localeCompare(b.code, 'zh-CN') * sign
    })
  }, [page.items, sortKey, sortDir])

  const activeQuota = quota?.code === selectedCode ? quota : null
  const composition = useMemo(() => {
    if (!composeData) return { labor: 0, material: 0, machine: 0, total: 0 }
    return {
      labor: finite(composeData.laborFee),
      material: finite(composeData.materialFee),
      machine: finite(composeData.machineFee),
      total: finite(composeData.compositePrice || composeData.subtotal),
    }
  }, [composeData])

  const openQuota = (row: Quota) => {
    setSelectedCode(row.code)
    setDetailOpen(true)
  }

  const saveQuota = async () => {
    if (!draft) return
    setSaveBusy(true)
    setError('')
    try {
      await api('/quota/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          quota: {
            ...draft,
            items: (draft.items || []).map((item, index) => {
              const quantityText = (itemNum[index]?.quantity ?? '').trim()
              const lossText = (itemNum[index]?.lossRate ?? '').trim()
              const quantity = quantityText === '' ? 0 : numParse(quantityText)
              const lossRate = lossText === '' ? 0 : numParse(lossText)
              if (!(quantity >= 0) || !(lossRate >= 0)) {
                throw new Error(`含量行 ${item.resourceCode} 的含量与损耗率须是不小于 0 的数字（0.05 表示 5%）`)
              }
              return { ...item, quotaCode: draft.code, quantity, lossRate, sort: index }
            }),
          },
        }),
      })
      setEditing(false)
      await reload()
      onChanged()
      flash(`定额 ${draft.code} 已保存`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setSaveBusy(false)
    }
  }

  const askDelete = () => {
    if (!activeQuota) return
    setConfirm({
      title: '删除企业定额',
      description: `将删除 ${activeQuota.code} ${activeQuota.title} 以及全部含量行。仍被清单引用时会先列出引用处；强制删除会一并解除这些挂接。`,
      confirmLabel: '删除定额',
      forceLabel: '强制删除并解除挂接',
      run: async (force?: boolean) => {
        await api('/quota/delete', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code: activeQuota.code, force: !!force }),
        })
        // 先清选中再刷新：详情区不再残留已删定额（残留会被再次「保存」而复活）。
        setSelectedCode(null)
        setQuota(null)
        setComposeData(null)
        setUsage([])
        loadQuotaDraft(null)
        setDetailOpen(false)
        setDetailPhase('idle')
        await reload(null)
        onChanged()
        flash(force ? '定额已强制删除，相关清单挂接已解除' : '定额已删除')
      },
    })
  }

  return (
    <div
      ref={ref}
      className={`gcl-workspace${narrow ? ' is-narrow' : ''}${detailOpen ? ' is-detail-open' : ''}`}
      data-detail={detailOpen ? 'open' : 'closed'}
      data-detail-kind="quota"
    >
      <aside className="gcl-rail" aria-label="定额专业导航">
        <div className="gcl-rail-head"><span className="gcl-section-title">专业目录</span><span className="gcl-count">{specialties.length}</span></div>
        <div className="gcl-rail-scroll">
          <div className="gcl-rail-group">
            <p className="gcl-rail-caption">专业</p>
            <button className={`gcl-rail-item gcl-context-item${specialty === '' ? ' is-active' : ''}`} type="button" onClick={() => setSpecialty('')}>
              <span className="gcl-rail-index">00</span><span className="gcl-rail-copy"><span className="gcl-rail-title">全部专业</span></span><span className="gcl-context-count">{specialty ? '' : page.total}</span>
            </button>
            {specialties.map((name, index) => (
              <button className={`gcl-rail-item gcl-context-item${specialty === name ? ' is-active' : ''}`} type="button" key={name} onClick={() => setSpecialty(name)}>
                <span className="gcl-rail-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="gcl-rail-copy"><span className="gcl-rail-title">{name}</span></span>
                {specialty === name && <span className="gcl-context-count">{page.total}</span>}
              </button>
            ))}
          </div>
          <div className="gcl-rail-group">
            <p className="gcl-rail-caption">当前读取</p>
            <div className="gcl-kpi">
              <div className="gcl-kpi-label">当前范围</div>
              <div className="gcl-kpi-value" style={{ fontSize: 16 }}>{page.total}</div>
              <div className="gcl-kpi-sub">已载入 {page.items.length} 条</div>
            </div>
          </div>
        </div>
      </aside>

      <section className="gcl-center" aria-label="定额列表">
        <div className="gcl-center-head">
          <div className="gcl-crumbs"><span>企业定额</span><IconChevronRightOutlineRegular size={11} /><span>{specialty || '全部专业'}</span></div>
          <select className="gcl-select gcl-mobile-context" aria-label="筛选专业" value={specialty} onChange={(event) => setSpecialty(event.target.value)}>
            <option value="">全部专业</option>
            {specialties.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <Input
            className="gcl-searchbox gcl-toolbar-search"
            aria-label="搜索定额"
            placeholder="搜索定额编码、名称或工作内容"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            icon={<IconSearchOutlineRegular size={14} />}
          />
          <span className="gcl-spacer" />
          <span className="gcl-count">显示 {rows.length} / {page.total}</span>
          {activeQuota && <Button size="sm" variant="outline" icon={<IconInfoOutlineRegular size={13} />} onClick={() => setDetailOpen(true)}>查看详情</Button>}
        </div>
        <div className="gcl-table-wrap">
          {phase === 'loading' && <Skeleton rows={10} />}
          {phase === 'failed' && <StatePanel title="定额读取失败" copy={error} tone="error" action={<Button size="sm" variant="outline" onClick={() => setQuery((value) => `${value} `)}>重试</Button>} />}
          {phase === 'ready' && rows.length === 0 && <StatePanel title="没有匹配的定额" copy="换一个关键词，或切回全部专业。" />}
          {phase === 'ready' && rows.length > 0 && (
            <table className="gcl-table quota-table">
              <caption className="gcl-sr">企业定额，共 {page.total} 条</caption>
              <thead>
                <tr>
                  <th style={{ width: 66 }}><SortHead label="编码" active={sortKey === 'code'} dir={sortDir} onSort={() => { setSortKey('code'); setSortDir(sortKey === 'code' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                  <th style={{ width: 116 }}><SortHead label="定额名称" active={sortKey === 'title'} dir={sortDir} onSort={() => { setSortKey('title'); setSortDir(sortKey === 'title' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                  <th style={{ width: 145 }}>工作内容</th>
                  <th style={{ width: 54 }}>专业</th>
                  <th style={{ width: 62 }}>分部</th>
                  <th style={{ width: 54 }}>地区</th>
                  <th style={{ width: 36 }}>单位</th>
                  <th className="gcl-num" style={{ width: 38 }}><SortHead label="引用" active={sortKey === 'usage'} dir={sortDir} numeric onSort={() => { setSortKey('usage'); setSortDir(sortKey === 'usage' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.code}
                    className={`is-clickable${selectedCode === row.code ? ' is-active' : ''}`}
                    tabIndex={0}
                    aria-label={`查看定额 ${row.code} ${row.title}`}
                    onClick={() => openQuota(row)}
                    onKeyDown={(event) => activateRow(event, () => openQuota(row))}
                  >
                    <td className="gcl-code">{row.code}</td>
                    <td title={row.title}><span className="gcl-title-cell">{row.title}</span></td>
                    <td title={row.note || row.derivedFrom || ''}>
                      <div className="gcl-quota-work">{row.note || row.derivedFrom || '未填写工作内容'}</div>
                    </td>
                    <td>{row.specialty || '-'}</td>
                    <td>{row.chapter || '未归分部'}</td>
                    <td>{row.region || '未标注'}</td>
                    <td>{row.unit || '-'}</td>
                    <td className="gcl-num">{row.usageCount ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {phase === 'ready' && page.hasMore && (
            <div className="gcl-load-more"><Button size="sm" variant="outline" onClick={() => void loadMore()}>加载更多定额</Button></div>
          )}
        </div>
      </section>

      <aside className="gcl-detail" aria-label="定额详情" hidden={!detailOpen}>
        <div className="gcl-detail-head">
          <button className="gcl-icon-button" type="button" aria-label="关闭详情" onClick={() => setDetailOpen(false)}><IconCloseOutlineRegular size={15} /></button>
          <span className="gcl-section-title">定额分析</span>
          <span className="gcl-spacer" />
          {activeQuota && <Button size="sm" variant="outline" icon={<IconEditOutlineRegular size={13} />} onClick={() => setEditing((value) => !value)}>{editing ? '收起编辑' : '编辑定额'}</Button>}
        </div>
        <div className="gcl-detail-scroll">
          {detailPhase === 'loading' && <Skeleton rows={8} />}
          {detailPhase === 'failed' && <StatePanel title="定额详情读取失败" copy={error} tone="error" />}
          {detailPhase === 'idle' && <StatePanel title="选择一条定额" copy="查看含量行、综合单价和引用它的清单项。" />}
          {detailPhase === 'ready' && activeQuota && (
            <div className="gcl-detail-body">
              <div className="gcl-detail-kicker">QUOTA / {activeQuota.gcode || activeQuota.code}</div>
              <h2 className="gcl-detail-title">{activeQuota.title}</h2>
              <div className="gcl-meta-line">
                <span className="gcl-tag">{activeQuota.code}</span>
                <span>{activeQuota.specialty || '专业未标注'}</span>
                <span>{activeQuota.chapter || '分部未归'}</span>
                <span>{activeQuota.region || '地区未标'}</span>
                <span>{activeQuota.unit || '单位未填'}</span>
              </div>
              <div className="gcl-detail-actions">
                <Button size="sm" variant="outline" icon={<IconEditOutlineRegular size={13} />} onClick={() => setEditing((value) => !value)}>{editing ? '收起编辑' : '编辑定额'}</Button>
                <Button size="sm" variant="outline" icon={<IconTrashOutlineRegular size={13} />} onClick={askDelete}>删除</Button>
              </div>

              {!editing ? (
                <>
                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">定额说明</span></div>
                    <div className="gcl-detail-table-wrap">
                      <table className="gcl-detail-table gcl-quota-info-table">
                        <caption className="gcl-sr">{activeQuota.code} 定额说明</caption>
                        <colgroup><col style={{ width: 68 }} /><col /></colgroup>
                        <tbody>
                          <tr><th scope="row">工作内容</th><td><div className="gcl-quota-work">{activeQuota.note || '未填写工作内容'}</div></td></tr>
                          {activeQuota.categoryPath && <tr><th scope="row">分类</th><td>{activeQuota.categoryPath}</td></tr>}
                          {activeQuota.derivedFrom && <tr><th scope="row">借鉴来源</th><td>{activeQuota.derivedFrom}</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">人材机汇总</span><span className="gcl-block-note">含量 × 资源价</span></div>
                    <div className="gcl-detail-table-wrap">
                      <table className="gcl-detail-table gcl-compose-summary-table">
                        <thead><tr><th>人工费</th><th>材料费</th><th>机械费</th><th>综合单价</th></tr></thead>
                        <tbody>
                          <tr>
                            <td className="gcl-num">{currency(composition.labor)}</td>
                            <td className="gcl-num">{currency(composition.material)}</td>
                            <td className="gcl-num">{currency(composition.machine)}</td>
                            <td className="gcl-num gcl-detail-total">{currency(composition.total)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="gcl-fee-bar" aria-label="定额人材机构成">
                      <span className="labor" style={{ width: `${(composition.labor / Math.max(composition.total, 1)) * 100}%` }} />
                      <span className="material" style={{ width: `${(composition.material / Math.max(composition.total, 1)) * 100}%` }} />
                      <span className="machine" style={{ width: `${(composition.machine / Math.max(composition.total, 1)) * 100}%` }} />
                    </div>
                  </section>

                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">含量明细</span><span className="gcl-block-note">{activeQuota.items?.length || 0} 行</span></div>
                    {(activeQuota.items || []).length === 0 ? <p className="gcl-block-note">暂无含量行。</p> : (
                      <div className="gcl-detail-table-wrap">
                        <table className="gcl-detail-table gcl-quota-items-table">
                          <thead><tr><th>行类</th><th>资源</th><th>单位</th><th className="gcl-num">含量</th><th className="gcl-num">损耗率</th><th className="gcl-num">单价</th><th className="gcl-num">金额</th></tr></thead>
                          <tbody>
                            {(activeQuota.items || []).map((item, index) => {
                              const line = composeData?.lines?.[index]
                              return (
                                <tr key={`${item.resourceCode}:${index}`}>
                                  <td><span className="gcl-tag neutral">{item.kind || line?.kind || '-'}</span></td>
                                  <td title={`${item.title || line?.title || '-'} / ${item.resourceCode}`}>
                                    <div className="gcl-title-cell">{item.title || line?.title || '-'}</div>
                                    <div className="gcl-cell-sub">{item.resourceCode}</div>
                                  </td>
                                  <td>{item.unit || line?.unit || '-'}</td>
                                  <td className="gcl-num">{quantity(line?.quantity ?? item.quantity)}</td>
                                  <td className="gcl-num">{line?.lossRate || item.lossRate ? percent(line?.lossRate ?? item.lossRate) : '-'}</td>
                                  <td className="gcl-num">{money(line?.price ?? item.resourcePrice)}</td>
                                  <td className="gcl-num">{money(line?.amount)}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                          <tfoot><tr><td colSpan={6}>人材机综合单价</td><td className="gcl-num gcl-detail-total">{currency(composition.total)}</td></tr></tfoot>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">引用清单</span><span className="gcl-block-note">{usage.length} 条</span></div>
                    {usage.length === 0 ? <p className="gcl-block-note">暂无引用清单。</p> : (
                      <div className="gcl-detail-table-wrap">
                        <table className="gcl-detail-table gcl-quota-usage-table">
                          <thead><tr><th>清单编码</th><th>清单名称</th><th>项目 / 来源</th><th>单位</th><th className="gcl-num">工程量</th></tr></thead>
                          <tbody>
                            {usage.map((row) => (
                              <tr key={`${row.code}:${row.id}`}>
                                <td className="gcl-code">{row.code}</td>
                                <td title={row.title}>{row.title}</td>
                                <td>{row.owner || '-'}</td>
                                <td>{row.unit || '-'}</td>
                                <td className="gcl-num">{quantity(row.quantity)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              ) : draft ? (
                <section className="gcl-block">
                  <div className="gcl-form">
                    <div className="gcl-form-grid">
                      <label className="gcl-field is-full"><span className="gcl-field-label">定额名称</span><input className="gcl-input" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">单位</span><input className="gcl-input" value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">专业</span><input className="gcl-input" value={draft.specialty} onChange={(event) => setDraft({ ...draft, specialty: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">分部</span><input className="gcl-input" value={draft.chapter} onChange={(event) => setDraft({ ...draft, chapter: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">地区</span><input className="gcl-input" value={draft.region} onChange={(event) => setDraft({ ...draft, region: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">备注</span><textarea className="gcl-textarea" value={draft.note || ''} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></label>
                    </div>
                    <div className="gcl-block-head"><span className="gcl-block-title">含量行</span><span className="gcl-block-note">调含量与损耗率，资源身份保持不变</span></div>
                    {(draft.items || []).map((item, index) => (
                      <div className="gcl-form-grid" key={`${item.resourceCode}:${index}`}>
                        <label className="gcl-field"><span className="gcl-field-label">{item.resourceCode} 含量</span><input className="gcl-input" inputMode="decimal" value={itemNum[index]?.quantity ?? ''} onChange={(event) => {
                          setItemNum((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, quantity: event.target.value } : row)))
                        }} /></label>
                        <label className="gcl-field"><span className="gcl-field-label">损耗率</span><input className="gcl-input" inputMode="decimal" value={itemNum[index]?.lossRate ?? ''} onChange={(event) => {
                          setItemNum((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, lossRate: event.target.value } : row)))
                        }} /><span className="gcl-field-hint">0.05 表示 5%</span></label>
                      </div>
                    ))}
                    {error && <div className="gcl-form-error" role="alert">{error}</div>}
                    <div className="gcl-form-actions">
                      <Button size="sm" variant="primary" onClick={() => void saveQuota()} disabled={saveBusy}>{saveBusy ? '保存中' : '保存定额'}</Button>
                      <Button size="sm" variant="outline" onClick={() => { loadQuotaDraft(activeQuota); setEditing(false) }} disabled={saveBusy}>取消</Button>
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </aside>
      {notice && <div className="gcl-notice" role="status">{notice}</div>}
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </div>
  )
}

function ResourcesWorkspace({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const { ref, narrow } = useNarrowWorkspace()
  // 列表查询的代次计数与在途位：reload（权威重查）与 loadMore 共用一把计数器，
  // 谁后发起谁作废对方——双击不重复追加、切筛选后旧分页响应不混进新列表
  //（2026-12-26 审计，照方案面板检索的写法补，同定额列表）。
  const listSeq = useRef(0)
  const loadMoreBusy = useRef(false)
  const [page, setPage] = useState<PageResult<Resource>>({ items: [], total: 0, offset: 0, hasMore: false })
  const [phase, setPhase] = useState<LoadPhase>('loading')
  const [detailPhase, setDetailPhase] = useState<LoadPhase>('idle')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [subcategory, setSubcategory] = useState('')
  const [regionFilter, setRegionFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState('')
  const [specOnly, setSpecOnly] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [resourceIndex, setResourceIndex] = useState<Resource[]>([])
  const [indexReady, setIndexReady] = useState(false)
  const [indexRevision, setIndexRevision] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [resource, setResource] = useState<Resource | null>(null)
  const [prices, setPrices] = useState<PriceFact[]>([])
  const [usage, setUsage] = useState<UsageRef[]>([])
  const [draft, setDraft] = useState<Resource | null>(null)
  // resNum 数字字段的文本草稿（基准价/现行价/损耗率），保存时解析。
  const [resNum, setResNum] = useState({ basePrice: '', currentPrice: '', lossRate: '' })
  const [editing, setEditing] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saveBusy, setSaveBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [priceDraft, setPriceDraft] = useState({ price: '', period: '', region: '', note: '面板调价' })
  const [sortKey, setSortKey] = useState<'code' | 'title' | 'price'>('code')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const filterRef = useRef<HTMLDivElement>(null)

  const flash = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3200)
  }

  useEffect(() => {
    let alive = true
    setPhase('loading')
    setError('')
    const timer = window.setTimeout(() => {
      // 权威重查发起：作废在途的 loadMore（旧筛选的分页不许拼进新列表）
      listSeq.current += 1
      const params = new URLSearchParams({ keyword: query, kind, offset: '0' })
      api<{ resources: PageResult<Resource> }>(`/resources?${params}`)
        .then((payload) => {
          if (!alive) return
          const resources = pageOf(payload.resources)
          setPage(resources)
          setPhase('ready')
          setSelectedId((current) => resources.items.some((row) => row.id === current) ? current : (resources.items[0]?.id ?? null))
        })
        .catch((reason) => {
          if (!alive) return
          setError(messageOf(reason))
          setPhase('failed')
        })
    }, query.trim() ? 240 : 0)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [query, kind, refreshKey])

  useEffect(() => {
    let alive = true
    setIndexReady(false)
    const loadIndex = async () => {
      const found: Resource[] = []
      let offset = 0
      while (alive) {
        const params = new URLSearchParams({ keyword: '', offset: String(offset) })
        const payload = await api<{ resources: PageResult<Resource> }>(`/resources?${params}`)
        const items = payload.resources.items || []
        found.push(...items)
        if (!payload.resources.hasMore || items.length === 0) break
        offset += items.length
      }
      if (alive) {
        setResourceIndex(found)
        setIndexReady(true)
      }
    }
    void loadIndex().catch(() => {
      if (alive) setIndexReady(true)
    })
    return () => { alive = false }
  }, [refreshKey, indexRevision])

  useEffect(() => {
    if (!selectedId) {
      setResource(null)
      setDetailPhase('idle')
      return
    }
    let alive = true
    setDetailPhase('loading')
    setEditing(false)
    api<{ resource: Resource }>(`/resource?id=${selectedId}`).then(async (payload) => {
      if (!alive) return
      const [priceResult, usageResult] = await Promise.allSettled([
        api<{ prices: PriceFact[] }>(`/resource/prices?id=${selectedId}`),
        api<{ usage: UsageRef[] }>(`/resource/usage?code=${encodeURIComponent(payload.resource.code)}`),
      ])
      if (!alive) return
      setResource(payload.resource)
      loadResourceDraft(payload.resource)
      setPrices(priceResult.status === 'fulfilled' ? priceResult.value.prices || [] : [])
      setUsage(usageResult.status === 'fulfilled' ? usageResult.value.usage || [] : [])
      setPriceDraft({
        price: String(effectivePrice(payload.resource) || ''),
        period: payload.resource.priceDate || '',
        region: payload.resource.region || '',
        note: '面板调价',
      })
      setDetailPhase('ready')
    }).catch((reason) => {
      if (!alive) return
      setError(messageOf(reason))
      setDetailPhase('failed')
    })
    return () => { alive = false }
  }, [selectedId, refreshKey])

  useEffect(() => {
    if (!detailOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [detailOpen])

  useEffect(() => {
    if (!filterOpen) return
    const closeOnPointer = (event: MouseEvent) => {
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFilterOpen(false)
    }
    document.addEventListener('mousedown', closeOnPointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnPointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [filterOpen])

  // loadResourceDraft 草稿与数字文本草稿同拍载入（null=清空）。
  const loadResourceDraft = (source: Resource | null) => {
    setDraft(source ? structuredClone(source) : null)
    setResNum({ basePrice: numText(source?.basePrice), currentPrice: numText(source?.currentPrice), lossRate: numText(source?.lossRate) })
  }

  // reload(override)：override 显式给出选中项（null=已删除，不再回拉详情——
  // 闭包里的 selectedId 仍是旧值，照旧值回拉只会得到 404）。
  const reload = useCallback(async (selectedOverride?: number | null) => {
    const activeId = selectedOverride === undefined ? selectedId : selectedOverride
    // 增删改后的整单重拉同样作废在途 loadMore（同定额列表注）
    listSeq.current += 1
    const params = new URLSearchParams({ keyword: query, kind, offset: '0' })
    const payload = await api<{ resources: PageResult<Resource> }>(`/resources?${params}`)
    setPage(pageOf(payload.resources))
    if (activeId) {
      const detail = await api<{ resource: Resource }>(`/resource?id=${activeId}`)
      setResource(detail.resource)
      loadResourceDraft(detail.resource)
      const [priceResult, usageResult] = await Promise.allSettled([
        api<{ prices: PriceFact[] }>(`/resource/prices?id=${activeId}`),
        api<{ usage: UsageRef[] }>(`/resource/usage?code=${encodeURIComponent(detail.resource.code)}`),
      ])
      setPrices(priceResult.status === 'fulfilled' ? priceResult.value.prices || [] : [])
      setUsage(usageResult.status === 'fulfilled' ? usageResult.value.usage || [] : [])
    }
    setIndexRevision((value) => value + 1)
  }, [query, kind, selectedId])

  const loadMore = async () => {
    // busy 位挡双击连发；seq 对账（与 reload 共用 listSeq）挡「重查后旧分页响应混列表」
    // （2026-12-26 审计，照方案面板检索的写法补）。
    if (loadMoreBusy.current) return
    loadMoreBusy.current = true
    const requestId = ++listSeq.current
    try {
      // offset 以本列表已加载条数为准：page.offset 是「本页起点」，翻一页后就不再等于
      // 列表起点，加上累计条数会跳条（2026-12-19 审计，同定额列表）。
      const params = new URLSearchParams({ keyword: query, kind, offset: String(page.items.length) })
      const payload = await api<{ resources: PageResult<Resource> }>(`/resources?${params}`)
      if (requestId !== listSeq.current) return
      setPage(pageOf({ ...payload.resources, items: [...page.items, ...(payload.resources?.items || [])] }))
    } catch (reason) {
      if (requestId !== listSeq.current) return
      setError(messageOf(reason))
    } finally {
      loadMoreBusy.current = false
    }
  }

  const indexedFilterActive = subcategory !== '' || regionFilter !== '' || periodFilter !== '' || specOnly

  const rows = useMemo(() => {
    const categorySource = resourceIndex.length > 0 ? resourceIndex : page.items
    const source = indexedFilterActive
      ? categorySource.filter((row) =>
          (!kind || row.kind === kind) &&
          (!subcategory || resourceCategoryKey(row.categoryPath) === subcategory) &&
          (!regionFilter || row.region === regionFilter) &&
          (!periodFilter || row.priceDate === periodFilter) &&
          (!specOnly || Boolean(row.spec?.trim())) &&
          matchesResourceQuery(row, query))
      : page.items
    const sign = sortDir === 'asc' ? 1 : -1
    return [...source].sort((a, b) => {
      if (sortKey === 'price') return (effectivePrice(a) - effectivePrice(b)) * sign
      if (sortKey === 'title') return a.title.localeCompare(b.title, 'zh-CN') * sign
      return a.code.localeCompare(b.code, 'zh-CN') * sign
    })
  }, [page.items, resourceIndex, indexedFilterActive, subcategory, kind, regionFilter, periodFilter, specOnly, query, sortKey, sortDir])

  const kinds = useMemo(() => {
    const order = ['人工', '材料', '机械', '外委']
    const source = resourceIndex.length > 0 ? resourceIndex : page.items
    const found = Array.from(new Set(source.map((row) => row.kind).filter(Boolean)))
    return [
      ...order,
      ...found.filter((name) => !order.includes(name)).sort((a, b) => a.localeCompare(b, 'zh-CN')),
    ]
  }, [page.items, resourceIndex])

  const kindCounts = useMemo(() => {
    const counts = new Map<string, number>()
    const source = resourceIndex.length > 0 ? resourceIndex : page.items
    for (const row of source) {
      if (!row.kind) continue
      counts.set(row.kind, (counts.get(row.kind) || 0) + 1)
    }
    return counts
  }, [page.items, resourceIndex])

  const subcategories = useMemo<ResourceCategoryOption[]>(() => {
    if (!kind) return []
    const source = resourceIndex.length > 0 ? resourceIndex : page.items
    const counts = new Map<string, number>()
    for (const row of source) {
      if (row.kind !== kind) continue
      const key = resourceCategoryKey(row.categoryPath)
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return Array.from(counts, ([key, count]) => ({
      key,
      count,
      label: resourceCategoryLabel(key),
    })).sort((a, b) => {
      if (a.key === EMPTY_RESOURCE_CATEGORY) return 1
      if (b.key === EMPTY_RESOURCE_CATEGORY) return -1
      return a.label.localeCompare(b.label, 'zh-CN')
    })
  }, [kind, page.items, resourceIndex])

  const regionOptions = useMemo(() => {
    const source = resourceIndex.length > 0 ? resourceIndex : page.items
    return Array.from(new Set(source.map((row) => row.region).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [page.items, resourceIndex])

  const periodOptions = useMemo(() => {
    const source = resourceIndex.length > 0 ? resourceIndex : page.items
    return Array.from(new Set(source.map((row) => row.priceDate).filter(Boolean)))
      .sort((a, b) => b.localeCompare(a, 'zh-CN'))
  }, [page.items, resourceIndex])

  const activeFilterCount = [kind, subcategory, regionFilter, periodFilter, specOnly].filter(Boolean).length

  const resetFilters = () => {
    setKind('')
    setSubcategory('')
    setRegionFilter('')
    setPeriodFilter('')
    setSpecOnly(false)
  }

  const openResource = (row: Resource) => {
    setSelectedId(row.id)
    setDetailOpen(true)
  }

  const saveResource = async () => {
    if (!draft) return
    const basePrice = resNum.basePrice.trim() === '' ? 0 : numParse(resNum.basePrice)
    const currentPrice = resNum.currentPrice.trim() === '' ? 0 : numParse(resNum.currentPrice)
    const lossRate = resNum.lossRate.trim() === '' ? 0 : numParse(resNum.lossRate)
    if (!(basePrice >= 0) || !(currentPrice >= 0)) {
      setError('基准价与现行价须是不小于 0 的数字')
      return
    }
    if (!(lossRate >= 0)) {
      setError('损耗率须是不小于 0 的数字（0.05 表示 5%）')
      return
    }
    setSaveBusy(true)
    setError('')
    try {
      await api('/resource/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resource: { ...draft, basePrice, currentPrice, lossRate } }),
      })
      setEditing(false)
      await reload()
      onChanged()
      flash(`工料机 ${draft.code} 已保存`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setSaveBusy(false)
    }
  }

  const savePrice = async () => {
    if (!resource) return
    const price = numParse(priceDraft.price)
    if (!(price > 0)) {
      setError('调价须是大于 0 的数字')
      return
    }
    setSaveBusy(true)
    setError('')
    try {
      await api('/resource/price', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          resource_id: resource.id,
          price,
          period: priceDraft.period,
          region: priceDraft.region,
          note: priceDraft.note,
        }),
      })
      await reload()
      onChanged()
      flash(`已写入 ${resource.code} 的调价记录`)
    } catch (reason) {
      setError(messageOf(reason))
    } finally {
      setSaveBusy(false)
    }
  }

  const askDelete = () => {
    if (!resource) return
    setConfirm({
      title: '删除工料机',
      description: `将删除 ${resource.code} ${resource.title}。仍被定额含量行引用时数据库会拒绝。`,
      confirmLabel: '删除工料机',
      run: async () => {
        await api('/resource/delete', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: resource.id }),
        })
        // 先清选中再刷新：删除成功不再被「回拉已删详情」的 404 误报成失败。
        setSelectedId(null)
        setResource(null)
        loadResourceDraft(null)
        setDetailOpen(false)
        setDetailPhase('idle')
        await reload(null)
        onChanged()
        flash('工料机已删除')
      },
    })
  }

  return (
    <div
      ref={ref}
      className={`gcl-workspace${narrow ? ' is-narrow' : ''}${detailOpen ? ' is-detail-open' : ''}`}
      data-detail={detailOpen ? 'open' : 'closed'}
    >
      <aside className="gcl-rail" aria-label="工料机类别导航">
        <div className="gcl-rail-head"><span className="gcl-section-title">资源类别</span><span className="gcl-count">{page.total}</span></div>
        <div className="gcl-rail-scroll">
          <p className="gcl-rail-caption">主类别</p>
          <button className={`gcl-rail-item gcl-context-item${kind === '' ? ' is-active' : ''}`} type="button" onClick={() => { setKind(''); setSubcategory('') }}>
            <span className="gcl-rail-index">00</span><span className="gcl-rail-copy"><span className="gcl-rail-title">全部工料机</span></span><span className="gcl-context-count">{resourceIndex.length || page.total}</span>
          </button>
          {kinds.map((name, index) => (
            <button className={`gcl-rail-item gcl-context-item${kind === name ? ' is-active' : ''}`} type="button" key={name} onClick={() => { setKind(name); setSubcategory('') }}>
              <span className="gcl-rail-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="gcl-rail-copy"><span className="gcl-rail-title">{name}</span></span>
              <span className="gcl-context-count">{kindCounts.get(name) || (kind === name ? page.total : '')}</span>
            </button>
          ))}
          {kind ? (
            <div className="gcl-rail-group gcl-subcategory-group">
              <p className="gcl-rail-caption">细分类 · {kind}</p>
              <button className={`gcl-rail-item gcl-context-item gcl-subcategory-item${subcategory === '' ? ' is-active' : ''}`} type="button" onClick={() => setSubcategory('')}>
                <span className="gcl-rail-index">00</span>
                <span className="gcl-rail-copy"><span className="gcl-rail-title">全部{kind}</span></span>
                <span className="gcl-context-count">{kindCounts.get(kind) || page.total}</span>
              </button>
              {subcategories.map((category, index) => (
                <button
                  className={`gcl-rail-item gcl-context-item gcl-subcategory-item${subcategory === category.key ? ' is-active' : ''}`}
                  type="button"
                  key={category.key}
                  title={category.key === EMPTY_RESOURCE_CATEGORY ? '未分类' : category.key}
                  onClick={() => setSubcategory(category.key)}
                >
                  <span className="gcl-rail-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="gcl-rail-copy"><span className="gcl-rail-title">{category.label}</span></span>
                  <span className="gcl-context-count">{category.count}</span>
                </button>
              ))}
              {!indexReady && <p className="gcl-rail-caption">细分读取中</p>}
            </div>
          ) : (
            <p className="gcl-rail-hint">选择主类别后，可继续按细分类型筛选</p>
          )}
          <div className="gcl-rail-group">
            <p className="gcl-rail-caption">价格口径</p>
            <div className="gcl-kpi">
              <div className="gcl-kpi-label">核算取用价</div>
              <div className="gcl-kpi-value" style={{ fontSize: 14 }}>现行价优先</div>
              <div className="gcl-kpi-sub">缺价时回退基准价</div>
            </div>
          </div>
        </div>
      </aside>

      <section className="gcl-center" aria-label="工料机列表">
        <div className="gcl-center-head">
          <div className="gcl-crumbs">
            <span>工料机</span>
            <IconChevronRightOutlineRegular size={11} />
            <span>{kind || '全部类别'}</span>
            {subcategory && <IconChevronRightOutlineRegular size={11} />}
            {subcategory && <span>{resourceCategoryLabel(subcategory)}</span>}
          </div>
          <select className="gcl-select gcl-mobile-context" aria-label="筛选主类别" value={kind} onChange={(event) => { setKind(event.target.value); setSubcategory('') }}>
            <option value="">全部类别</option>
            {kinds.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          {kind && (
            <select className="gcl-select gcl-mobile-context gcl-subcategory-select" aria-label="筛选细分类" value={subcategory} onChange={(event) => setSubcategory(event.target.value)}>
              <option value="">全部{kind}</option>
              {subcategories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
            </select>
          )}
          <Input
            className="gcl-searchbox gcl-toolbar-search"
            aria-label="搜索工料机"
            placeholder="搜索编码、名称、规格、地区"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            icon={<IconSearchOutlineRegular size={14} />}
          />
          <div className="gcl-filter-wrap" ref={filterRef}>
            <button
              type="button"
              className={`gcl-filter-trigger${filterOpen ? ' is-open' : ''}${activeFilterCount ? ' has-active' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((value) => !value)}
            >
              <span>筛选</span>
              {activeFilterCount > 0 && <span className="gcl-filter-count">{activeFilterCount}</span>}
              <IconChevronDownOutlineRegular size={12} />
            </button>
            {filterOpen && (
              <div className="gcl-filter-popover" role="dialog" aria-label="筛选工料机">
                <div className="gcl-filter-head">
                  <span>筛选工料机</span>
                  <button type="button" className="gcl-icon-button" aria-label="关闭筛选" onClick={() => setFilterOpen(false)}>
                    <IconCloseOutlineRegular size={14} />
                  </button>
                </div>
                <div className="gcl-filter-grid">
                  <label className="gcl-filter-field">
                    <span>主类别</span>
                    <select value={kind} onChange={(event) => { setKind(event.target.value); setSubcategory('') }}>
                      <option value="">全部类别</option>
                      {kinds.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label className="gcl-filter-field">
                    <span>细分分类</span>
                    <select value={subcategory} disabled={!kind} onChange={(event) => setSubcategory(event.target.value)}>
                      <option value="">{kind ? `全部${kind}` : '先选择主类别'}</option>
                      {subcategories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
                    </select>
                  </label>
                  <label className="gcl-filter-field">
                    <span>地区</span>
                    <select value={regionFilter} onChange={(event) => setRegionFilter(event.target.value)}>
                      <option value="">全部地区</option>
                      {regionOptions.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label className="gcl-filter-field">
                    <span>价格期</span>
                    <select value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)}>
                      <option value="">全部价格期</option>
                      {periodOptions.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                </div>
                <label className="gcl-filter-check">
                  <input type="checkbox" checked={specOnly} onChange={(event) => setSpecOnly(event.target.checked)} />
                  <span>仅看已填规格</span>
                </label>
                <div className="gcl-filter-actions">
                  <span>{activeFilterCount ? `已启用 ${activeFilterCount} 项` : '未启用筛选'}</span>
                  <span className="gcl-spacer" />
                  <button type="button" className="gcl-filter-reset" disabled={!activeFilterCount} onClick={resetFilters}>重置</button>
                  <button type="button" className="gcl-filter-done" onClick={() => setFilterOpen(false)}>完成</button>
                </div>
              </div>
            )}
          </div>
          <span className="gcl-spacer" />
          <span className="gcl-count">显示 {rows.length} / {indexedFilterActive ? rows.length : page.total}</span>
          {resource && <Button size="sm" variant="outline" icon={<IconInfoOutlineRegular size={13} />} onClick={() => setDetailOpen(true)}>查看详情</Button>}
        </div>
        <div className="gcl-table-wrap">
          {(phase === 'loading' || (indexedFilterActive && !indexReady)) && <Skeleton rows={10} />}
          {phase === 'failed' && <StatePanel title="工料机读取失败" copy={error} tone="error" />}
          {phase === 'ready' && (!indexedFilterActive || indexReady) && rows.length === 0 && <StatePanel title="没有匹配的工料机" copy="换一个关键词，或调整筛选条件。" />}
          {phase === 'ready' && (!indexedFilterActive || indexReady) && rows.length > 0 && (
            <table className="gcl-table resource-table">
              <caption className="gcl-sr">{subcategory ? `${resourceCategoryLabel(subcategory)}，共 ${rows.length} 条` : `工料机，共 ${page.total} 条`}</caption>
              <thead>
                <tr>
                  <th style={{ width: 106 }}><SortHead label="编码" active={sortKey === 'code'} dir={sortDir} onSort={() => { setSortKey('code'); setSortDir(sortKey === 'code' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                  <th style={{ width: 168 }}><SortHead label="名称" active={sortKey === 'title'} dir={sortDir} onSort={() => { setSortKey('title'); setSortDir(sortKey === 'title' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                  <th>规格</th>
                  <th style={{ width: 64 }}>类别</th>
                  <th style={{ width: 54 }}>单位</th>
                  <th className="gcl-num" style={{ width: 92 }}><SortHead label="核算价" active={sortKey === 'price'} dir={sortDir} numeric onSort={() => { setSortKey('price'); setSortDir(sortKey === 'price' && sortDir === 'asc' ? 'desc' : 'asc') }} /></th>
                  <th style={{ width: 82 }}>地区</th>
                  <th style={{ width: 76 }}>价格期</th>
                  <th style={{ width: 126 }}>细分分类</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`is-clickable${selectedId === row.id ? ' is-active' : ''}`}
                    tabIndex={0}
                    aria-label={`查看工料机 ${row.code} ${row.title}`}
                    onClick={() => openResource(row)}
                    onKeyDown={(event) => activateRow(event, () => openResource(row))}
                  >
                    <td className="gcl-code">{row.code}</td>
                    <td><span className="gcl-title-cell" title={row.title}>{row.title}</span></td>
                    <td title={row.spec || '未填写规格'}>{row.spec || '-'}</td>
                    <td><span className={`gcl-tag${row.kind === '人工' || row.kind === '材料' || row.kind === '机械' ? '' : ' neutral'}`}>{row.kind || '未分类'}</span></td>
                    <td>{row.unit || '-'}</td>
                    <td className="gcl-num">{money(effectivePrice(row))}</td>
                    <td>{row.region || '未标注'}</td>
                    <td>{row.priceDate || '未标注'}</td>
                    <td title={row.categoryPath || '未分类'}>{resourceCategoryLeaf(row.categoryPath)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {phase === 'ready' && page.hasMore && !indexedFilterActive && <div className="gcl-load-more"><Button size="sm" variant="outline" onClick={() => void loadMore()}>加载更多工料机</Button></div>}
        </div>
      </section>

      <aside className="gcl-detail" aria-label="工料机详情" hidden={!detailOpen}>
        <div className="gcl-detail-head">
          <button className="gcl-icon-button" type="button" aria-label="关闭详情" onClick={() => setDetailOpen(false)}><IconCloseOutlineRegular size={15} /></button>
          <span className="gcl-section-title">价格档案</span>
          <span className="gcl-spacer" />
          {resource && <Button size="sm" variant="outline" icon={<IconEditOutlineRegular size={13} />} onClick={() => setEditing((value) => !value)}>{editing ? '收起编辑' : '编辑资料'}</Button>}
        </div>
        <div className="gcl-detail-scroll">
          {detailPhase === 'loading' && <Skeleton rows={8} />}
          {detailPhase === 'failed' && <StatePanel title="工料机详情读取失败" copy={error} tone="error" />}
          {detailPhase === 'idle' && <StatePanel title="选择一条工料机" copy="查看核算价、各期价格和引用它的定额。" />}
          {detailPhase === 'ready' && resource && (
            <div className="gcl-detail-body">
              <div className="gcl-detail-kicker">RESOURCE / {resource.gcode || resource.code}</div>
              <h2 className="gcl-detail-title">{resource.title}</h2>
              <div className="gcl-meta-line">
                <span className="gcl-tag">{resource.kind}</span>
                <span className="gcl-code">{resource.code}</span>
                <span>{resource.region || '地区未标'}</span>
                <span>{resource.priceDate || '期数未标'}</span>
              </div>
              <div className="gcl-detail-actions">
                <Button size="sm" variant="outline" icon={<IconEditOutlineRegular size={13} />} onClick={() => setEditing((value) => !value)}>{editing ? '收起编辑' : '编辑资料'}</Button>
                <Button size="sm" variant="outline" icon={<IconTrashOutlineRegular size={13} />} onClick={askDelete}>删除</Button>
              </div>

              {!editing ? (
                <>
                  <section className="gcl-block">
                    <div className="gcl-kpi-grid">
                      <div className="gcl-kpi is-wide">
                        <div className="gcl-kpi-label">核算取用价</div>
                        <div className="gcl-kpi-value">{currency(effectivePrice(resource))}</div>
                        <div className="gcl-kpi-sub">每 {resource.unit || '单位'} / 现行价优先，缺价回退基准价</div>
                      </div>
                      <div className="gcl-kpi"><div className="gcl-kpi-label">现行价</div><div className="gcl-kpi-value">{money(resource.currentPrice)}</div></div>
                      <div className="gcl-kpi"><div className="gcl-kpi-label">基准价</div><div className="gcl-kpi-value">{money(resource.basePrice)}</div></div>
                    </div>
                    <dl className="gcl-facts" style={{ marginTop: 10 }}>
                      <div className="gcl-fact"><dt>规格</dt><dd>{resource.spec || '未填写'}</dd></div>
                      <div className="gcl-fact"><dt>分类</dt><dd title={resource.categoryPath}>{resource.categoryPath || '未分类'}</dd></div>
                      <div className="gcl-fact"><dt>价格口径</dt><dd>{resource.priceType || '未标注'}</dd></div>
                      <div className="gcl-fact"><dt>有效期</dt><dd>{resource.validUntil || '未标注'}</dd></div>
                      <div className="gcl-fact"><dt>来源</dt><dd title={resource.source}>{resource.source || '未记录'}</dd></div>
                    </dl>
                  </section>
                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">面板调价</span><span className="gcl-block-note">写入价格事实与证据卡</span></div>
                    <div className="gcl-form-grid">
                      <label className="gcl-field"><span className="gcl-field-label">新价格（元）</span><input className="gcl-input" inputMode="decimal" value={priceDraft.price} onChange={(event) => setPriceDraft({ ...priceDraft, price: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">价格期</span><input className="gcl-input" placeholder="YYYY-MM" value={priceDraft.period} onChange={(event) => setPriceDraft({ ...priceDraft, period: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">地区</span><input className="gcl-input" value={priceDraft.region} onChange={(event) => setPriceDraft({ ...priceDraft, region: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">说明</span><input className="gcl-input" value={priceDraft.note} onChange={(event) => setPriceDraft({ ...priceDraft, note: event.target.value })} /></label>
                    </div>
                    <div className="gcl-form-actions" style={{ marginTop: 8 }}>
                      <Button size="sm" variant="primary" onClick={() => void savePrice()} disabled={saveBusy || !(numParse(priceDraft.price) > 0)}>{saveBusy ? '写入中' : '写入调价'}</Button>
                    </div>
                  </section>
                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">各期价格</span><span className="gcl-block-note">{prices.length} 条</span></div>
                    {prices.length === 0 ? <p className="gcl-block-note">暂无价格历史，当前价格来自初始录入。</p> : (
                      <table className="gcl-mini-table">
                        <thead><tr><th>期 / 地区</th><th>口径</th><th>价格</th></tr></thead>
                        <tbody>
                          {[...prices].sort((a, b) => b.period.localeCompare(a.period)).map((fact) => (
                            <tr key={fact.id}>
                              <td><div>{fact.period || '未记期'}</div><div className="gcl-cell-sub">{fact.region || '未记地区'} / {fact.source || '未记来源'}</div></td>
                              <td>{fact.priceType || '到场价'}</td>
                              <td className="gcl-num">{money(fact.price)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>
                  <section className="gcl-block">
                    <div className="gcl-block-head"><span className="gcl-block-title">被定额引用</span><span className="gcl-block-note">{usage.length} 条含量行</span></div>
                    <UsageList rows={usage} />
                  </section>
                  <section className="gcl-block">
                    <dl className="gcl-facts">
                      <div className="gcl-fact"><dt>供应商</dt><dd>{resource.supplier || '未记录'}</dd></div>
                      <div className="gcl-fact"><dt>损耗率</dt><dd>{resource.lossRate ? percent(resource.lossRate) : '无'}</dd></div>
                      <div className="gcl-fact"><dt>备注</dt><dd title={resource.note}>{resource.note || '无'}</dd></div>
                    </dl>
                  </section>
                </>
              ) : draft ? (
                <section className="gcl-block">
                  <div className="gcl-form">
                    <div className="gcl-form-grid">
                      <label className="gcl-field is-full"><span className="gcl-field-label">名称</span><input className="gcl-input" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">类别</span><input className="gcl-input" value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">单位</span><input className="gcl-input" value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">规格</span><input className="gcl-input" value={draft.spec} onChange={(event) => setDraft({ ...draft, spec: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">基准价</span><input className="gcl-input" inputMode="decimal" value={resNum.basePrice} onChange={(event) => setResNum({ ...resNum, basePrice: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">现行价</span><input className="gcl-input" inputMode="decimal" value={resNum.currentPrice} onChange={(event) => setResNum({ ...resNum, currentPrice: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">地区</span><input className="gcl-input" value={draft.region} onChange={(event) => setDraft({ ...draft, region: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">价格期</span><input className="gcl-input" placeholder="YYYY-MM" value={draft.priceDate} onChange={(event) => setDraft({ ...draft, priceDate: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">价格口径</span><input className="gcl-input" value={draft.priceType} onChange={(event) => setDraft({ ...draft, priceType: event.target.value })} /></label>
                      <label className="gcl-field"><span className="gcl-field-label">损耗率</span><input className="gcl-input" inputMode="decimal" value={resNum.lossRate} onChange={(event) => setResNum({ ...resNum, lossRate: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">分类路径</span><input className="gcl-input" value={draft.categoryPath} onChange={(event) => setDraft({ ...draft, categoryPath: event.target.value })} /></label>
                      <label className="gcl-field is-full"><span className="gcl-field-label">备注</span><textarea className="gcl-textarea" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} /></label>
                    </div>
                    {error && <div className="gcl-form-error" role="alert">{error}</div>}
                    <div className="gcl-form-actions">
                      <Button size="sm" variant="primary" onClick={() => void saveResource()} disabled={saveBusy}>{saveBusy ? '保存中' : '保存工料机'}</Button>
                      <Button size="sm" variant="outline" onClick={() => { loadResourceDraft(resource); setEditing(false) }} disabled={saveBusy}>取消</Button>
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </aside>
      {notice && <div className="gcl-notice" role="status">{notice}</div>}
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </div>
  )
}

function LogsWorkspace({ refreshKey }: { refreshKey: number }) {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [phase, setPhase] = useState<LoadPhase>('loading')
  const [tool, setTool] = useState('')
  const [transport, setTransport] = useState('')
  const [error, setError] = useState('')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const load = useCallback(async () => {
    setPhase('loading')
    setError('')
    try {
      const params = new URLSearchParams({ limit: '300', tool, transport })
      const payload = await api<{ entries: LogEntry[] }>(`/logs?${params}`)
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
  }, [load, refreshKey, tool])

  const rows = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1
    return [...entries].sort((a, b) => a.ts.localeCompare(b.ts) * sign)
  }, [entries, sortDir])
  const failures = entries.filter((entry) => !entry.ok).length
  const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0

  return (
    <div className="gcl-workspace" style={{ gridTemplateColumns: '210px minmax(0, 1fr)' }}>
      <aside className="gcl-rail" aria-label="日志筛选">
        <div className="gcl-rail-head"><span className="gcl-section-title">日志筛选</span><span className="gcl-count">{entries.length}</span></div>
        <div className="gcl-rail-scroll">
          <p className="gcl-rail-caption">来源</p>
          <button className={`gcl-rail-item gcl-context-item${transport === '' ? ' is-active' : ''}`} type="button" onClick={() => setTransport('')}>
            <span className="gcl-rail-index">00</span><span className="gcl-rail-copy"><span className="gcl-rail-title">全部来源</span></span>
          </button>
          {['http', 'mcp'].map((name, index) => (
            <button className={`gcl-rail-item gcl-context-item${transport === name ? ' is-active' : ''}`} type="button" key={name} onClick={() => setTransport(name)}>
              <span className="gcl-rail-index">{String(index + 1).padStart(2, '0')}</span><span className="gcl-rail-copy"><span className="gcl-rail-title">{name.toUpperCase()}</span></span>
            </button>
          ))}
          <div className="gcl-rail-group">
            <p className="gcl-rail-caption">本次窗口</p>
            <div className="gcl-kpi"><div className="gcl-kpi-label">失败调用</div><div className="gcl-kpi-value" style={{ color: failures ? 'var(--gcl-danger)' : undefined }}>{failures}</div><div className="gcl-kpi-sub">平均 {average} ms</div></div>
          </div>
        </div>
      </aside>
      <section className="gcl-center" aria-label="运维日志">
        <div className="gcl-center-head">
          <div className="gcl-crumbs"><span>运维日志</span><IconChevronRightOutlineRegular size={11} /><span>{transport || '全部来源'}</span></div>
          <Input
            className="gcl-searchbox gcl-toolbar-search"
            aria-label="按工具过滤日志"
            placeholder="按工具过滤，如 cost_project 或 GET /api/projects"
            value={tool}
            onChange={(event) => setTool(event.target.value)}
            icon={<IconSearchOutlineRegular size={14} />}
          />
          <span className="gcl-spacer" />
          <span className="gcl-count">{entries.length} 条 / 失败 {failures}</span>
          <Button size="sm" variant="outline" icon={<IconRefreshOutlineRegular size={13} />} onClick={() => void load()}>刷新</Button>
        </div>
        <div className="gcl-table-wrap">
          {phase === 'loading' && <Skeleton rows={12} />}
          {phase === 'failed' && <StatePanel title="日志读取失败" copy={error} tone="error" action={<Button size="sm" variant="outline" onClick={() => void load()}>重试</Button>} />}
          {phase === 'ready' && rows.length === 0 && <StatePanel title="暂无调用记录" copy="执行造价工具或面板操作后，再回到这里查看。" />}
          {phase === 'ready' && rows.length > 0 && (
            <table className="gcl-table log-table">
              <caption className="gcl-sr">造价库运维日志</caption>
              <thead>
                <tr>
                  <th style={{ width: 64 }}>状态</th>
                  <th style={{ width: 138 }}><SortHead label="时间" active dir={sortDir} onSort={() => setSortDir(sortDir === 'asc' ? 'desc' : 'asc')} /></th>
                  <th style={{ width: 74 }}>来源</th>
                  <th>工具 / 动作</th>
                  <th className="gcl-num" style={{ width: 80 }}>耗时</th>
                  <th style={{ width: 180 }}>错误</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry, index) => (
                  <tr key={`${entry.ts}:${entry.tool}:${index}`}>
                    <td><span className={`gcl-tag ${entry.ok ? 'ok' : 'warn'}`} title={entry.ok ? '成功' : '失败'}>{entry.ok ? '成功' : '失败'}</span></td>
                    <td className="gcl-code">{entry.ts.slice(0, 19).replace('T', ' ')}</td>
                    <td>{entry.transport?.toUpperCase() || '-'}</td>
                    <td>
                      <div className="gcl-title-cell">{entry.tool}</div>
                      {entry.action && <div className="gcl-cell-sub">{entry.action}</div>}
                    </td>
                    <td className="gcl-num">{entry.durMs} ms</td>
                    <td title={entry.err}>{entry.err || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}

function RailIcon() {
  return <IconDatabaseOutlineRegular size={18} />
}

// 启动器最多等这么久：新会话还没接管画面（起会话被拒 / 被别的流程打断）就出提示与重试。
// 2026-12-20 手机真机：连切板块时有一次停在空白占位上（startSession 没回结果也没报错）
const COST_LAUNCH_WAIT_MS = 12000

function CostLaunch() {
  const launched = useRef(false)
  const watchdog = useRef<number | null>(null)
  const [failed, setFailed] = useState(false)
  // 发起一次；拒绝与超时都走失败面。返回 false = 服务不可用（同步就失败）。
  // 看门狗随每次发起重新武装、startSession 一有结果就拆（2026-12-26 审计：慢启动
  // 成功不再被 12s 兜底误报失败；重试后悬着也有新的兜底，不再靠 mount 期武装的
  // 那一只老钟）。
  const disarm = () => {
    if (watchdog.current !== null) {
      window.clearTimeout(watchdog.current)
      watchdog.current = null
    }
  }
  const attempt = (): boolean => {
    const pending = startCostConversation()
    if (!pending) return false
    disarm()
    watchdog.current = window.setTimeout(() => { watchdog.current = null; setFailed(true) }, COST_LAUNCH_WAIT_MS)
    Promise.resolve(pending).then(() => {
      disarm()
      setFailed(false)
    }).catch((error) => {
      console.warn('[gaea-cost] start cost conversation failed:', error)
      disarm()
      setFailed(true)
    })
    return true
  }
  useEffect(() => {
    if (launched.current) return
    launched.current = true
    // 启动失败不再白屏：给出提示与重试（2026-12-19 审计）。
    if (!attempt()) setFailed(true)
    return disarm
  }, [])
  if (failed) {
    return (
      <>
        <style>{ROOT_CSS}</style>
        <div className="gcl-launch" role="alert" aria-label="造价新会话打开失败" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--dsw-alias-label-secondary)', fontSize: 13 }}>
          <span>没能打开造价新会话：工作空间服务不可用，或还没有可用的工作空间。</span>
          <Button size="sm" variant="outline" onClick={() => { if (!attempt()) setFailed(true); else setFailed(false) }}>重试</Button>
        </div>
      </>
    )
  }
  return (
    <>
      <style>{ROOT_CSS}</style>
      <div className="gcl-launch" aria-label="正在打开造价新会话" />
    </>
  )
}

function CostPanel() {
  const [tab, setTab] = useState<TabKey>('projects')
  const [refreshKey, setRefreshKey] = useState(0)
  const [stats, setStats] = useState({ projects: 0, quotas: 0, resources: 0 })
  const [loadingStats, setLoadingStats] = useState(true)
  const [overviewError, setOverviewError] = useState('')

  const loadStats = useCallback(async () => {
    setLoadingStats(true)
    setOverviewError('')
    const results = await Promise.allSettled([
      api<{ projects: Project[] }>('/projects'),
      api<{ quotas: PageResult<Quota> }>('/quotas?keyword=&offset=0'),
      api<{ resources: PageResult<Resource> }>('/resources?keyword=&offset=0'),
    ])
    const failures: string[] = []
    setStats({
      projects: results[0].status === 'fulfilled' ? results[0].value.projects.length : 0,
      quotas: results[1].status === 'fulfilled' ? results[1].value.quotas.total : 0,
      resources: results[2].status === 'fulfilled' ? results[2].value.resources.total : 0,
    })
    results.forEach((result, index) => {
      if (result.status === 'rejected') failures.push(['项目', '定额', '工料机'][index])
    })
    if (failures.length) setOverviewError(`${failures.join('、')}统计读取失败`)
    setLoadingStats(false)
  }, [])

  useEffect(() => {
    void loadStats()
  }, [loadStats, refreshKey])

  const refresh = () => {
    setRefreshKey((value) => value + 1)
  }

  const dataChanged = () => {
    void loadStats()
  }

  const onTabKeyDown = (event: any, index: number) => {
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TAB_META.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TAB_META.length) % TAB_META.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TAB_META.length - 1
    else return
    event.preventDefault()
    const next = TAB_META[nextIndex]
    setTab(next.key)
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-gcl-tab="${next.key}"]`)?.focus()
    })
  }

  return (
    <div className="gcl-root">
      <style>{ROOT_CSS}</style>
      <header className="gcl-header">
        <div className="gcl-brand">
          <span className="gcl-mark"><IconDatabaseOutlineRegular size={19} /></span>
          <div className="gcl-brand-copy">
            <div className="gcl-title">造价数据库</div>
            <span className="gcl-live"><IconCheckCircleOutlineRegular size={12} />本地数据 · 即时入账</span>
          </div>
        </div>
        <nav className="gcl-nav" aria-label="造价数据库功能">
          <div className="gcl-tabs" role="tablist">
            {TAB_META.map((item, index) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                data-gcl-tab={item.key}
                tabIndex={tab === item.key ? 0 : -1}
                aria-selected={tab === item.key}
                className="gcl-tab"
                title={item.hint}
                onClick={() => setTab(item.key)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {TAB_ICONS[item.key]}
                <span>{item.label}</span>
                {item.key !== 'logs' && <span className="gcl-tab-count">{stats[item.key]}</span>}
              </button>
            ))}
          </div>
        </nav>
        <div className="gcl-header-actions">
          {overviewError && <span className="gcl-header-error" role="alert" title={overviewError}>{overviewError}</span>}
          <Button
            size="sm"
            variant="outline"
            icon={<IconRefreshOutlineRegular size={13} className={loadingStats ? 'gcl-spin' : undefined} />}
            disabled={loadingStats}
            onClick={refresh}
          >
            刷新
          </Button>
        </div>
      </header>
      <main className="gcl-content">
        {tab === 'projects' && <ProjectsWorkspace refreshKey={refreshKey} onChanged={dataChanged} />}
        {tab === 'quotas' && <QuotasWorkspace refreshKey={refreshKey} onChanged={dataChanged} />}
        {tab === 'resources' && <ResourcesWorkspace refreshKey={refreshKey} onChanged={dataChanged} />}
        {tab === 'logs' && <LogsWorkspace refreshKey={refreshKey} />}
      </main>
    </div>
  )
}

function apply(ctx: any) {
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, CostLaunch))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: '造价' }, RailIcon),
  )
  // 「造价数据库」会话中心标签按会话预设显隐：ViewTab 投影只认注册表（id+label），
  // 没有按会话过滤的口子——标签本身动态挂/摘。门卫组件挂在会话头动作列表（list 槽、
  // 每会话必挂载，官方 AgentPresetLabel 同款取数），读当前会话的 agentPreset 投影，
  // 仅造价预设会话注册标签，其余 dispose。
  gateCtx = ctx
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: 'cost-db-gate', order: 900 }, CostTabGate),
  )
}

// ── 会话中心标签门卫（按预设显隐）────────────────────────────────────

let gateCtx: any = null
let disposeDbTab: (() => void) | null = null

// 起会话的结果（promise）：启动器据此兜底——拒绝、或迟迟没接管画面，都不留白屏
function startCostConversation(): Promise<unknown> | null {
  const workspace = gateCtx?.get?.('uiWorkspace')
  if (typeof workspace?.startSession !== 'function') return null
  try {
    const items = workspace.workspaces?.list?.getSnapshot?.()?.items || []
    // 先按板块归属（导轨「归属」面板写的 localStorage 映射）找造价工作区，
    // 找不到再按名称/路径兜底；不再按 V4 仓库名匹配。
    let assignments: Record<string, string[]> = {}
    try {
      const raw = JSON.parse(localStorage.getItem('gaea.board-workspaces.v1') || '{}')
      assignments = raw?.assignments && typeof raw.assignments === 'object' ? raw.assignments : {}
    } catch {
      assignments = {}
    }
    const preferred = items.find((row: any) => Array.isArray(assignments[row.workspaceId]) && assignments[row.workspaceId].includes('造价'))
      || items.find((row: any) => /造价|成本/.test(`${row.title || ''} ${row.path || ''}`))
      || items[0]
    const started = workspace.startSession(preferred?.workspaceId, { agentPreset: 'cost' }) as unknown
    return started && typeof (started as Promise<unknown>).then === 'function' ? (started as Promise<unknown>) : Promise.resolve(started)
  } catch (error) {
    console.warn('[gaea-cost] start cost conversation failed:', error)
    return null
  }
}

// 2026-12-19 审计：注册/注销包 try/catch——面板被卸载后 fiber 已回收，晚到的
// register/dispose 会抛 INACTIVE_EFFECT 冲出 effect；多开会话按 sessionId 记账，
// 只在最后一个门卫退场（卸载/预设切走）才摘页签，避免摘掉别的会话还要的页签。
const costDbTabDemand = new Set<string>()

function syncCostDbTab(sessionId: string | undefined, visible: boolean) {
  if (gateCtx === null) return
  const key = sessionId ?? ''
  if (visible) costDbTabDemand.add(key)
  else costDbTabDemand.delete(key)
  const wanted = costDbTabDemand.size > 0
  if (wanted && disposeDbTab === null) {
    try {
      disposeDbTab = gateCtx.slots.register(
        { name: 'conversation.view', id: 'cost-db', order: 35, label: () => '造价数据库' },
        CostPanel,
      )
    } catch (error) {
      disposeDbTab = null
      console.warn('[gaea-cost] register cost-db tab failed:', error)
    }
  } else if (!wanted && disposeDbTab !== null) {
    const dispose = disposeDbTab
    disposeDbTab = null
    try {
      dispose()
    } catch (error) {
      console.warn('[gaea-cost] dispose cost-db tab failed:', error)
    }
  }
}

function CostTabGate({ sessionId, useSessions }: { sessionId?: string; useSessions?: (selector: (state: any) => any) => any }) {
  const preset = useSessions?.((state: any) => {
    const row = sessionId !== undefined ? state.byId[sessionId] : undefined
    const values = row && row.projectionValues
    return values && typeof values.agentPreset === 'string' ? values.agentPreset : undefined
  })
  useEffect(() => {
    syncCostDbTab(sessionId, preset === 'cost')
    // 门卫卸载（会话删除/槽回收）时退订自己的意图；还想挂页签的会话不受影响。
    return () => syncCostDbTab(sessionId, false)
  }, [preset, sessionId])
  return null
}

export const inject = ['slots', 'uiWorkspace']
export { apply }
