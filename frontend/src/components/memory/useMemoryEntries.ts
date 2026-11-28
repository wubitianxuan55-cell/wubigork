// components/memory/useMemoryEntries.ts — 记忆条目的取数状态（四态分明）。
//
// 失败不伪装成空：load 抛错时状态是 error 并带原文与重试，绝不回落成「没有记忆」
// ——此前中枢有四个库吞错误，读失败和空库长得一模一样。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MemEntriesState, MemFilter, MemPage } from "./types";

const QUERY_DEBOUNCE_MS = 200;

/** stableFilterKey 是 filter 的内容指纹（键排序、空值剔除）：内容不变则指纹不变。 */
export function stableFilterKey(f: MemFilter): string {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(f).sort() as (keyof MemFilter)[]) {
    const v = f[k];
    if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    out[k] = v;
  }
  return JSON.stringify(out);
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === "string") return err;
  return String(err);
}

const idle: Omit<MemEntriesState, "reload"> = {
  status: "loading", fetching: false, entries: [], total: 0, notes: [], error: "",
};

/**
 * useMemoryEntries 按 filter 取一页记忆。
 *
 * @param load 稳定的取数函数（模块级或 useCallback），返回 MemPage。
 * @param filter 取数范围；query 变化防抖 200ms，清空立即生效。
 *
 * 已有数据时换条件是「刷新」（旧条目留在原位，fetching=true），首取与重试才是
 * loading；竞态用序号兜底，旧响应不覆盖新条件。
 */
export function useMemoryEntries(load: (f: MemFilter) => Promise<MemPage>, filter: MemFilter): MemEntriesState {
  const [query, setQuery] = useState(filter.query ?? "");
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    const next = filter.query ?? "";
    if (next === queryRef.current) return;
    if (!next) {
      setQuery("");
      return;
    }
    const timer = setTimeout(() => setQuery(next), QUERY_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filter.query]);

  const baseKey = stableFilterKey(filter);
  // baseKey 是 filter 的内容指纹：内容不变时 effective 引用稳定，取数 effect 不空转。
  const effective = useMemo<MemFilter>(
    () => ({ ...filter, query }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseKey, query],
  );

  const [state, setState] = useState<Omit<MemEntriesState, "reload">>(idle);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const id = ++seq.current;
    const prev = stateRef.current;
    setState(prev.entries.length > 0 ? { ...prev, fetching: true, error: "" } : { ...idle });
    let cancelled = false;
    Promise.resolve()
      .then(() => load(effective))
      .then((page) => {
        if (cancelled || id !== seq.current) return;
        const entries: MemPage["entries"] = Array.isArray(page?.entries) ? page.entries : [];
        setState({
          status: entries.length === 0 ? "empty" : "ready",
          fetching: false,
          entries,
          total: typeof page?.total === "number" ? page.total : entries.length,
          notes: Array.isArray(page?.notes) ? page.notes : [],
          error: "",
        });
      })
      .catch((err: unknown) => {
        if (cancelled || id !== seq.current) return;
        setState({ ...idle, status: "error", error: errorMessage(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [load, effective, tick]);

  const reload = useCallback(() => setTick((v) => v + 1), []);
  return useMemo(() => ({ ...state, reload }), [state, reload]);
}
