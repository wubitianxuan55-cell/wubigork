// 交互状态持久化：答案/锁定/字段值，按 stateKey 存取，LRU 有界。
// 与上游语义一致：只存交互值，不存正文/spec；password 值永不落库。
// vendored 切换（2026-12-03）：状态形状收编上游 BlockInteractionState
// （补 multiAnswers 复选组），gaea 以 native host 模式自管持久化
// （UpstreamBlock initialState/onStateChange 桥），键沿用 gaea.genui.interaction。

import type { BlockInteractionState } from "./vendor/client/interaction-store.ts";
import { GENUI_LIMITS } from "./vendor/client/genui-runtime/limits.ts";

const STORE_KEY = "gaea.genui.interaction";
// 块数上限与守卫/面板同源（FE6-19：原为字面量 200，调预算时会与守卫口径漂移）。
const MAX_BLOCKS = GENUI_LIMITS.maxNodes;

export type { BlockInteractionState };

interface StoreShape {
  order: string[];
  blocks: Record<string, BlockInteractionState>;
}

function emptyStore(): StoreShape {
  return { order: [], blocks: {} };
}

function readStore(): StoreShape {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw === null) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    if (!Array.isArray(parsed.order) || typeof parsed.blocks !== "object" || parsed.blocks === null) {
      return emptyStore();
    }
    return {
      order: parsed.order.filter((k): k is string => typeof k === "string"),
      blocks: parsed.blocks as Record<string, BlockInteractionState>,
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: StoreShape): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // 隐私模式/配额失败：状态只在内存中存活，不致命。
  }
}

export function loadBlockState(stateKey: string): BlockInteractionState | null {
  if (stateKey === "") return null;
  const store = readStore();
  return store.blocks[stateKey] ?? null;
}

export function saveBlockState(stateKey: string, state: BlockInteractionState): void {
  if (stateKey === "") return;
  const store = readStore();
  const order = store.order.filter((k) => k !== stateKey);
  order.unshift(stateKey);
  store.blocks[stateKey] = state;
  while (order.length > MAX_BLOCKS) {
    const evicted = order.pop();
    if (evicted !== undefined) delete store.blocks[evicted];
  }
  store.order = order;
  writeStore(store);
}

/** 删除单个块的交互值；清空面板时调用，避免下一张表单继承旧答案。 */
export function clearBlockState(stateKey: string): void {
  if (stateKey === "") return;
  const store = readStore();
  if (!(stateKey in store.blocks)) return;
  delete store.blocks[stateKey];
  store.order = store.order.filter((key) => key !== stateKey);
  writeStore(store);
}

/** 删除某会话的所有面板交互代（schema key 后缀不同，均按前缀清掉）。 */
export function clearPanelBlockStates(
  scope: "office" | "wenxue",
  sessionKey: string,
): void {
  if (sessionKey === "") return;
  const prefix = `genui:${scope}:panel:${sessionKey}:`;
  const store = readStore();
  const order = store.order.filter((key) => !key.startsWith(prefix));
  if (order.length === store.order.length) return;
  const blocks: Record<string, BlockInteractionState> = {};
  for (const key of order) blocks[key] = store.blocks[key];
  writeStore({ order, blocks });
}

export function resetInteractionStore(): void {
  try {
    window.localStorage.removeItem(STORE_KEY);
  } catch {
    // noop
  }
}

/**
 * 按会话清理该会话的全部交互状态（审计 2026-09 #7：会话删除时接线）。
 *
 * stateKey 形态（fingerprint.ts）：
 *   - 消息槽位：`genui:{scope}:{sessionKey}:{slot}:{fp}`（scope = chat|office）；
 *   - 办公面板：`genui:{scope}:panel:{sessionKey}:{panelKey}`（"panel" 占据
 *     scope 后的固定段，须单独前缀）。
 * sessionKey 由会话路径清洗而来（冒号已被替换为下划线），因此以「前缀 +
 * 冒号边界」匹配不会误伤其他会话（含前缀相似的 key 如 s1 vs s10）。
 */
export function clearBlockStatesForSession(sessionKey: string): void {
  if (sessionKey === "") return;
  clearPanelBlockStates("office", sessionKey);
  clearPanelBlockStates("wenxue", sessionKey);
  const prefixes = [
    `genui:chat:${sessionKey}:`,
    `genui:office:${sessionKey}:`,
    `genui:wenxue:${sessionKey}:`,
  ];
  const store = readStore();
  const order = store.order.filter((k) => !prefixes.some((p) => k.startsWith(p)));
  if (order.length === store.order.length) return;
  const blocks: Record<string, BlockInteractionState> = {};
  for (const k of order) blocks[k] = store.blocks[k];
  writeStore({ order, blocks });
}
