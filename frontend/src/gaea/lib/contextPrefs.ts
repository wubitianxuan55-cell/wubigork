// contextPrefs — 上游 dsh-context 视图的偏好（设置中心「上下文页偏好」卡与视图
// 共用的单一事实源，2026-11-29 上游上下文插件对接补全）。
//
// 键名与取值域对齐上游 PluginSettings（contextui/vendor/src/shared/types.ts）：
// 视图侧由上游自己的 createContextSettings() 经 SettingsScopeLike 读这里
// （makeContextPrefsScope），设置卡写这里——两处改一处、互相同步。
//
// 存储：localStorage 单键 JSON；逐字段校验、损坏值单字段回落默认；隐私模式 /
// 存储禁用静默降级（不影响页面主功能）。
//
// 迁移：旧手写视图的偏好（键 gaea.context.prefs：trendGranularity / trendMode /
// browserSort / fileSort / insightsRange / trendOverviewAuto）在新键不存在时一次性
// 折算过来，用户之前的选择不丢。上游没有的取值回落默认：工具按时间排序 →
// 按次数、文件「最近」→「最新」、洞察范围「全部」→ 近 30 天。
//
// defaultPlacement / fleetTab / insightsEntry / balanceSource 在上游是 DSH 壳里的
// 入口位置与平台余额来源，gaea 有自己的页签，不开放设置：保留在存储里（上游
// 契约的一部分），取固定默认值。

import type {
  BalanceSource,
  DefaultDeltaBase,
  DefaultFileSort,
  DefaultGranularity,
  DefaultOverviewRange,
  DefaultPlacement,
  DefaultTimelineMode,
  DefaultToolSort,
  FleetTab,
  InsightsEntry,
  OverviewAutoSteps,
} from "../contextui/vendor/src/shared/types";
import type { SettingsScopeLike } from "../contextui/vendor/src/client/settings";

export type {
  BalanceSource,
  DefaultDeltaBase,
  DefaultFileSort,
  DefaultGranularity,
  DefaultOverviewRange,
  DefaultPlacement,
  DefaultTimelineMode,
  DefaultToolSort,
  FleetTab,
  InsightsEntry,
  OverviewAutoSteps,
};

export interface ContextUiPrefs {
  defaultPlacement: DefaultPlacement;
  defaultGranularity: DefaultGranularity;
  defaultTimelineMode: DefaultTimelineMode;
  defaultDeltaBase: DefaultDeltaBase;
  defaultToolSort: DefaultToolSort;
  defaultFileSort: DefaultFileSort;
  insightsEntry: InsightsEntry;
  overviewAutoSteps: OverviewAutoSteps;
  defaultOverviewRange: DefaultOverviewRange;
  fleetTab: FleetTab;
  balanceSource: BalanceSource;
}

export const CONTEXT_PREFS_STORAGE_KEY = "gaea.contextui.prefs";
/** 旧手写视图的偏好键（只读迁移来源，不再写入）。 */
const LEGACY_STORAGE_KEY = "gaea.context.prefs";

export const CONTEXT_PREFS_DEFAULTS: ContextUiPrefs = {
  defaultPlacement: "all",
  defaultGranularity: "step",
  defaultTimelineMode: "total",
  defaultDeltaBase: "step",
  defaultToolSort: "count",
  defaultFileSort: "count",
  insightsEntry: "show",
  overviewAutoSteps: "100",
  defaultOverviewRange: "30d",
  fleetTab: "show",
  balanceSource: "account",
};

const VALID: { [K in keyof ContextUiPrefs]: readonly ContextUiPrefs[K][] } = {
  defaultPlacement: ["all", "tab", "sidebar", "hide"],
  defaultGranularity: ["step", "turn"],
  defaultTimelineMode: ["total", "delta"],
  defaultDeltaBase: ["step", "turn"],
  defaultToolSort: ["size", "count", "name"],
  defaultFileSort: ["count", "lines", "latest", "path", "name"],
  insightsEntry: ["show", "hide"],
  overviewAutoSteps: ["off", "100", "200", "300"],
  defaultOverviewRange: ["today", "7d", "30d"],
  fleetTab: ["show", "hide"],
  balanceSource: ["account", "api"],
};

type Listener = () => void;
const listeners = new Set<Listener>();

function readJson(key: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 读取并逐字段校验；非法 / 缺失字段回落默认（不整包拒绝）。 */
function prefsOf(raw: Record<string, unknown> | null, base: ContextUiPrefs): ContextUiPrefs {
  const out = { ...base };
  if (raw === null) return out;
  for (const k of Object.keys(VALID) as (keyof ContextUiPrefs)[]) {
    const v = raw[k];
    if (typeof v === "string" && (VALID[k] as readonly string[]).includes(v)) {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

/** 旧手写视图的偏好折算成上游键（见文件头）。 */
function migrateLegacy(raw: Record<string, unknown>): Partial<ContextUiPrefs> {
  const out: Partial<ContextUiPrefs> = {};
  if (raw.trendGranularity === "step" || raw.trendGranularity === "turn") out.defaultGranularity = raw.trendGranularity;
  if (raw.trendMode === "total" || raw.trendMode === "delta") out.defaultTimelineMode = raw.trendMode;
  if (raw.browserSort === "size" || raw.browserSort === "name") out.defaultToolSort = raw.browserSort;
  else if (raw.browserSort === "time") out.defaultToolSort = "count";
  if (raw.fileSort === "count" || raw.fileSort === "lines" || raw.fileSort === "path" || raw.fileSort === "name") out.defaultFileSort = raw.fileSort;
  else if (raw.fileSort === "recent") out.defaultFileSort = "latest";
  if (raw.insightsRange === "today" || raw.insightsRange === "7d" || raw.insightsRange === "30d") out.defaultOverviewRange = raw.insightsRange;
  if (raw.trendOverviewAuto === "off" || raw.trendOverviewAuto === "100" || raw.trendOverviewAuto === "200" || raw.trendOverviewAuto === "300") {
    out.overviewAutoSteps = raw.trendOverviewAuto;
  }
  return out;
}

/** 读取视图偏好；无 window / 未设置时返回全默认。首次读取做旧键迁移并落盘。 */
export function loadContextUiPrefs(): ContextUiPrefs {
  if (typeof window === "undefined") return { ...CONTEXT_PREFS_DEFAULTS };
  const stored = window.localStorage.getItem(CONTEXT_PREFS_STORAGE_KEY);
  if (stored !== null) return prefsOf(readJson(CONTEXT_PREFS_STORAGE_KEY), CONTEXT_PREFS_DEFAULTS);
  const legacy = readJson(LEGACY_STORAGE_KEY);
  const prefs = legacy === null ? { ...CONTEXT_PREFS_DEFAULTS } : prefsOf(migrateLegacy(legacy), CONTEXT_PREFS_DEFAULTS);
  if (legacy !== null) saveAll(prefs);
  return prefs;
}

function saveAll(prefs: ContextUiPrefs): void {
  try {
    window.localStorage.setItem(CONTEXT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* 存储失败静默降级：偏好是增强项，不阻塞页面 */
  }
}

/** 写回单个偏好项（读取-合并-落盘；存储失败静默降级），并通知订阅者。 */
export function saveContextUiPref<K extends keyof ContextUiPrefs>(key: K, value: ContextUiPrefs[K]): void {
  if (typeof window === "undefined") return;
  const cur = loadContextUiPrefs();
  saveAll({ ...cur, [key]: value });
  for (const listener of [...listeners]) listener();
}

/** 订阅偏好变化（本页写入 + 其他页签的 storage 事件）；返回注销函数。 */
export function subscribeContextUiPrefs(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent): void => {
    if (e.key === null || e.key === CONTEXT_PREFS_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/**
 * 上游 createContextSettings().attach() 要的设置作用域：原始键值 + 可写 + 订阅。
 * status 恒 ready（localStorage 同步可得）。
 */
export function makeContextPrefsScope(): SettingsScopeLike {
  return {
    getSnapshot: () => ({ status: "ready", value: { ...loadContextUiPrefs() }, writable: true }),
    subscribe: (listener) => subscribeContextUiPrefs(listener),
    set: async (field, value) => {
      if (!(field in VALID) || typeof value !== "string") return;
      saveContextUiPref(field as keyof ContextUiPrefs, value as never);
    },
  };
}
