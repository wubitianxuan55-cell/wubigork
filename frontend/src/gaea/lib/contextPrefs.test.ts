// contextPrefs 单测：上游 11 键的逐字段校验、损坏回落与旧键迁移。
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONTEXT_PREFS_DEFAULTS,
  CONTEXT_PREFS_STORAGE_KEY,
  loadContextUiPrefs,
  makeContextPrefsScope,
  saveContextUiPref,
  subscribeContextUiPrefs,
} from "./contextPrefs";

const KEY = CONTEXT_PREFS_STORAGE_KEY;
const LEGACY = "gaea.context.prefs";

describe("contextPrefs 上游视图偏好", () => {
  beforeEach(() => {
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY);
  });

  it("未设置时返回全默认，且不写盘", () => {
    expect(loadContextUiPrefs()).toEqual(CONTEXT_PREFS_DEFAULTS);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("saveContextUiPref 合并写入单字段，其余保持默认", () => {
    saveContextUiPref("defaultGranularity", "turn");
    expect(loadContextUiPrefs()).toEqual({ ...CONTEXT_PREFS_DEFAULTS, defaultGranularity: "turn" });
    saveContextUiPref("defaultFileSort", "path");
    saveContextUiPref("defaultToolSort", "name");
    expect(loadContextUiPrefs()).toEqual({
      ...CONTEXT_PREFS_DEFAULTS,
      defaultGranularity: "turn",
      defaultFileSort: "path",
      defaultToolSort: "name",
    });
  });

  it("损坏 JSON 整包回落默认（不抛错）", () => {
    localStorage.setItem(KEY, "{not-json");
    expect(loadContextUiPrefs()).toEqual(CONTEXT_PREFS_DEFAULTS);
  });

  it("非法值逐字段回落，合法字段保留（不整包拒绝）", () => {
    localStorage.setItem(KEY, JSON.stringify({ defaultToolSort: "calls", defaultDeltaBase: "previous", defaultFileSort: "lines", extra: 1 }));
    expect(loadContextUiPrefs()).toEqual({ ...CONTEXT_PREFS_DEFAULTS, defaultFileSort: "lines" });
  });

  it("非对象 JSON 回落默认", () => {
    localStorage.setItem(KEY, JSON.stringify([1, 2]));
    expect(loadContextUiPrefs()).toEqual(CONTEXT_PREFS_DEFAULTS);
  });

  it("旧键一次性迁移：能对应的原样带过来，上游没有的取值回落", () => {
    localStorage.setItem(LEGACY, JSON.stringify({
      trendGranularity: "turn",
      trendMode: "delta",
      browserSort: "time",
      fileSort: "recent",
      insightsRange: "all",
      trendOverviewAuto: "300",
      trendDuration: true,
    }));
    expect(loadContextUiPrefs()).toEqual({
      ...CONTEXT_PREFS_DEFAULTS,
      defaultGranularity: "turn",
      defaultTimelineMode: "delta",
      defaultToolSort: "count",
      defaultFileSort: "latest",
      defaultOverviewRange: "30d",
      overviewAutoSteps: "300",
    });
    // 迁移结果落到新键；旧键原样留着（不删用户数据）。
    expect(localStorage.getItem(KEY)).not.toBeNull();
    expect(localStorage.getItem(LEGACY)).not.toBeNull();
  });

  it("新键已存在时不再看旧键", () => {
    saveContextUiPref("defaultGranularity", "step");
    localStorage.setItem(LEGACY, JSON.stringify({ trendGranularity: "turn" }));
    expect(loadContextUiPrefs().defaultGranularity).toBe("step");
  });

  it("订阅：本页写入即通知，注销后不再通知", () => {
    const seen: string[] = [];
    const off = subscribeContextUiPrefs(() => seen.push(loadContextUiPrefs().defaultOverviewRange));
    saveContextUiPref("defaultOverviewRange", "7d");
    off();
    saveContextUiPref("defaultOverviewRange", "today");
    expect(seen).toEqual(["7d"]);
  });

  it("作用域：原始键值快照 + 可写 + set 写回并通知", async () => {
    const scope = makeContextPrefsScope();
    const listener = vi.fn();
    const off = scope.subscribe(listener);
    expect(scope.getSnapshot()).toEqual({ status: "ready", value: CONTEXT_PREFS_DEFAULTS, writable: true });
    await scope.set("defaultOverviewRange", "7d");
    expect(loadContextUiPrefs().defaultOverviewRange).toBe("7d");
    expect(listener).toHaveBeenCalledTimes(1);
    // 未知字段 / 非字符串值：忽略，不抛错。
    await scope.set("nope", "x");
    await scope.set("defaultGranularity", 3 as unknown as string);
    expect(loadContextUiPrefs()).toEqual({ ...CONTEXT_PREFS_DEFAULTS, defaultOverviewRange: "7d" });
    off();
  });
});
