// 办公 UI 面板 store：模型以 panel:true 围栏投递的常驻会话级工作台。
// 内容随会话隔离（内存）；历史重放按消息顺序重发即可收敛终态。
// vendored 切换（2026-12-03）：append 合并语义收编上游 shared/panel-merge
// （tabs 按标签合并、computed 汇聚、标题继承），replace 语义不变；
// 发布去重（seen 指纹窗口）是 gaea 对 resync 的加固，保留。
import { create } from "zustand";
import type { GenuiSpec } from "../../genui/vendor/client/spec.ts";
import { GENUI_LIMITS } from "../../genui/vendor/client/genui-runtime/limits.ts";
import { mergePanelSpecs } from "../../genui/vendor/shared/panel-merge.ts";
import { fingerprint } from "../../genui/fingerprint";
import { clearPanelBlockStates } from "../../genui/interaction";

const PANEL_HISTORY_LIMIT = 20;

export interface GenuiPanelSession {
  content?: GenuiSpec;
  /** 已处理的发布键（内容指纹），防流式/重放/resync 重复发布。 */
  seen: Set<string>;
  appendCount: number;
  /** 最近一次内容变更时间（毫秒）。 */
  updatedAt?: number;
  /** 内容变更序号；相同内容的重放不递增。 */
  revision: number;
  /** 当前围栏仍在流式生成。 */
  live: boolean;
  /** 可撤销的上一版面板（限 20 版，仅会话内存）。 */
  history: GenuiSpec[];
  /** 最近一次闭合的稳定版本；流式局部帧不进入历史。 */
  stableContent?: GenuiSpec;
}

interface GenuiPanelState {
  sessions: Record<string, GenuiPanelSession>;
  publish: (
    sessionKey: string,
    sourceKey: string,
    spec: GenuiSpec,
    options?: { live?: boolean },
  ) => void;
  undo: (sessionKey: string) => void;
  clear: (sessionKey: string) => void;
}

/** 会话路径 → 稳定 key（与 App currentSessionKey 同口径）。 */
export function sanitizeSessionKey(path?: string): string {
  return path ? path.replace(/[\\/:*?"<>|]/g, "_") : "unsaved";
}

function clipItems(items: GenuiSpec["items"]): GenuiSpec["items"] {
  // FE6-19：与 GENUI_LIMITS.maxNodes 同源（上游面板 200 节点上限语义）。
  const budget = GENUI_LIMITS.maxNodes;
  return items.slice(0, budget);
}

/**
 * 发布去重键：内容指纹（审计 2026-09 #6 的口径选择——忽略 sourceKey）。
 * 会话中途 resync 会更换消息 id（a<seq> → a<日志序>），append 规格若按
 * sourceKey 去重会以新 id 重复发布、面板 tab 重复追加。相同内容的重复发布
 * 对面板永远是无意义操作（REPLACE 内容不变、append 只会叠加重复行），按
 * 内容指纹去重无信息损失；备选「resync 重建时清空 seen」需触碰 store.ts
 * 跨层接线，不采用。
 */
function specFingerprint(spec: GenuiSpec): string {
  return fingerprint(JSON.stringify(spec));
}

export const useGenuiPanelStore = create<GenuiPanelState>()((set) => ({
  sessions: {},
  publish: (sessionKey, _sourceKey, spec, options) => {
    set((s) => {
      const prev = s.sessions[sessionKey] ?? {
        seen: new Set(),
        appendCount: 0,
        revision: 0,
        live: false,
        history: [],
        stableContent: undefined,
      };
      const live = options?.live === true;
      const dedupeKey = specFingerprint(spec);
      if (prev.seen.has(dedupeKey)) {
        if (prev.live === live) return s;
        const finalize = prev.live && !live && prev.content !== undefined;
        return {
          sessions: {
            ...s.sessions,
            [sessionKey]: {
              ...prev,
              live,
              history: finalize && prev.stableContent !== undefined
                ? [...prev.history, prev.stableContent].slice(-PANEL_HISTORY_LIMIT)
                : prev.history,
              stableContent: finalize ? prev.content : prev.stableContent,
            },
          },
        };
      }
      const seen = new Set(prev.seen);
      seen.add(dedupeKey);
      // seen 只是发布指纹的去重窗口：每个节点对应一条指纹，取节点预算的 2 倍
      // 让"整块替换 + 一次追加"都还能命中（FE6-19：原为字面量 400）。
      if (seen.size > GENUI_LIMITS.maxNodes * 2) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      let content: GenuiSpec;
      if (spec.append === true) {
        const merged = mergePanelSpecs(prev.content ?? null, spec);
        content = { ...merged, items: clipItems(merged.items) };
      } else {
        content = { ...spec, append: undefined, panel: undefined };
      }
      return {
        sessions: {
          ...s.sessions,
          [sessionKey]: {
            content,
            seen,
            appendCount: spec.append === true ? prev.appendCount + 1 : prev.appendCount,
            updatedAt: Date.now(),
            revision: prev.revision + 1,
            live,
            history: live || prev.stableContent === undefined
              ? prev.history
              : [...prev.history, prev.stableContent].slice(-PANEL_HISTORY_LIMIT),
            stableContent: live ? prev.stableContent : content,
          },
        },
      };
    });
  },
  undo: (sessionKey) =>
    set((s) => {
      const prev = s.sessions[sessionKey];
      if (prev === undefined || prev.history.length === 0) return s;
      const history = prev.history.slice(0, -1);
      const content = prev.history[prev.history.length - 1];
      return {
        sessions: {
          ...s.sessions,
          [sessionKey]: {
            ...prev,
            content,
            history,
            stableContent: content,
            revision: prev.revision + 1,
            updatedAt: Date.now(),
            live: false,
          },
        },
      };
    }),
  clear: (sessionKey) => {
    clearPanelBlockStates("office", sessionKey);
    set((s) => {
      if (!s.sessions[sessionKey]) return s;
      const next = { ...s.sessions };
      delete next[sessionKey];
      return { sessions: next };
    });
  },
}));

export function clearGenuiPanel(sessionPath?: string): void {
  useGenuiPanelStore.getState().clear(sanitizeSessionKey(sessionPath));
}
