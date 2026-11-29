// components/chat/memoryNoteModel.ts — 「模型想记一条」便签卡的纯逻辑（可单测）。
//
// 聊天里模型经 remember 提出记忆时后端不落盘，只随回合结果带回一张预填便签
// （memory_requests：{ id, subject, entry, near, update? }）；用户在卡片上存下
// 才写入（走面板同一个 MemorySave）。这里把 unknown 的线数据落成卡片模型，
// 形状不对的条目整条丢弃（不渲染半张卡）。

import type { MemEntry } from "../memory/types";

export interface ChatMemoryNote {
  id: string;
  /** 一句话说明它想记什么（后端给的摘要行）。 */
  subject: string;
  /** 预填的便签。 */
  entry: MemEntry;
  /** 与它高度相似的已有记忆（后端查近邻的结果）。 */
  near: MemEntry[];
  /** 非空 = 这次是按名更新那条已有记忆（名字在里面）。 */
  update: string;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optStr(value: unknown): string | undefined {
  const s = str(value);
  return s || undefined;
}

function bool(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function entryOf(value: unknown): MemEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const source = str(raw.source);
  if (!source) return null;
  return {
    source,
    id: str(raw.id),
    title: str(raw.title),
    summary: str(raw.summary),
    body: optStr(raw.body),
    type: optStr(raw.type),
    tags: Array.isArray(raw.tags) ? raw.tags.map(str).filter(Boolean).slice(0, 8) : undefined,
    board: str(raw.board) || source,
    dir: optStr(raw.dir),
    level: str(raw.level) || "board",
    workspace: optStr(raw.workspace),
    workspaceName: optStr(raw.workspaceName),
    workspaceCurrent: bool(raw.workspaceCurrent),
    workspaceBucket: optStr(raw.workspaceBucket),
    workspaceUnknown: bool(raw.workspaceUnknown),
    mode: optStr(raw.mode),
    modeLabel: optStr(raw.modeLabel),
    status: str(raw.status) || "active",
    pinned: bool(raw.pinned),
    origin: optStr(raw.origin),
    sourceSession: optStr(raw.sourceSession),
    useCount: typeof raw.useCount === "number" ? raw.useCount : undefined,
  };
}

/** 聊天会话的记忆作用域键：普通对话是 plain，角色模式是角色 id（右栏记忆入口
 *  与面板按它认本会话的归属）。 */
export function chatMemoryScope(mode: string): string {
  return mode && mode !== "plain" ? mode : "plain";
}

/** 每条消息最多渲染几张便签（后端每轮至多提出一条，多出来的截掉）。 */
export const MAX_MEMORY_NOTES = 3;

export function parseChatMemoryNotes(value: unknown): ChatMemoryNote[] {
  if (!Array.isArray(value)) return [];
  const out: ChatMemoryNote[] = [];
  for (const item of value) {
    if (out.length >= MAX_MEMORY_NOTES) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const raw = item as Record<string, unknown>;
    const id = str(raw.id);
    const entry = entryOf(raw.entry);
    if (!id || !entry) continue;
    out.push({
      id,
      subject: str(raw.subject) || entry.title || entry.summary,
      entry,
      near: Array.isArray(raw.near) ? raw.near.map(entryOf).filter((e): e is MemEntry => e !== null).slice(0, 3) : [],
      update: str(raw.update),
    });
  }
  return out;
}
