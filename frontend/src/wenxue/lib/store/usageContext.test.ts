import { describe, it, expect } from "vitest";
import { applyEvent, initialState } from "./controller_state";
import type { WireUsage } from "../types/wire";

// 回归（2026-12-11）：窗口占用只认主代理自己的请求。子代理各有各的会话，
// 它的 prompt 不是这份上下文的大小——此前子代理用量行照改 used，占用在父的
// 5 万与各子代理的几千之间来回跳（《稚龙》实弹：52372→7643→11133→…→61029）。

function usage(partial: Partial<WireUsage> & Pick<WireUsage, "promptTokens">): WireUsage {
  return {
    completionTokens: 0,
    totalTokens: partial.promptTokens,
    cacheHitTokens: 0,
    cacheMissTokens: partial.promptTokens,
    sessionCacheHitTokens: 0,
    sessionCacheMissTokens: 0,
    ...partial,
  };
}

function base() {
  return { ...initialState, seq: 1, context: { used: 52372, window: 1000000 } };
}

describe("usage → context.used（窗口占用）", () => {
  it("子代理用量不改窗口占用；主代理用量照改", () => {
    let s = base();
    s = applyEvent(s, { kind: "usage", usage: usage({ promptTokens: 7643, source: "subagent" }) });
    expect(s.context.used).toBe(52372);
    s = applyEvent(s, { kind: "usage", usage: usage({ promptTokens: 11133, source: "subagent" }) });
    expect(s.context.used).toBe(52372);
    s = applyEvent(s, { kind: "usage", usage: usage({ promptTokens: 61029, source: "executor" }) });
    expect(s.context.used).toBe(61029);
    // 子代理用量夹在两个主代理请求之间：占用停在主代理最后一次上报的值。
    s = applyEvent(s, { kind: "usage", usage: usage({ promptTokens: 23194, source: "subagent" }) });
    expect(s.context.used).toBe(61029);
  });

  it("旧日志行（无 source）按主代理计", () => {
    const s = applyEvent(base(), { kind: "usage", usage: usage({ promptTokens: 64000 }) });
    expect(s.context.used).toBe(64000);
  });

  it("窗口未知时维持原值，不猜占用", () => {
    const s = applyEvent({ ...base(), context: { used: 0, window: 0 } }, {
      kind: "usage", usage: usage({ promptTokens: 64000, source: "executor" }),
    });
    expect(s.context).toEqual({ used: 0, window: 0 });
  });

  it("子代理用量仍进本轮拆分账，只是不冒充窗口占用", () => {
    let s = applyEvent(base(), { kind: "usage", usage: usage({ promptTokens: 7643, completionTokens: 120, source: "subagent" }) });
    s = applyEvent(s, { kind: "usage", usage: usage({ promptTokens: 61029, completionTokens: 300, source: "executor" }) });
    expect(s.perTurnSubUsage?.promptTokens).toBe(7643);
    expect(s.perTurnSubUsage?.completionTokens).toBe(120);
    expect(s.perTurnExecutorUsage?.promptTokens).toBe(61029);
    expect(s.perTurnUsage?.promptTokens).toBe(7643 + 61029);
  });
});
