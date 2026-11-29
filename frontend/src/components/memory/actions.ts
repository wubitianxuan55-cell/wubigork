// actions.ts — 记忆的操作表（按条目声明一次；中枢与各板块面板共用）。
//
// 哪里显示哪条记忆，哪里就有它支持的操作：在用的条目 = 编辑 / 固化 / 标失效 /
// 删除（进回收站）/ 彻底删除；失效的 = 恢复有效 / 彻底删除；回收站里的 = 恢复 / 彻底
// 删除；旧版本只读。确认、补话、忙碌、报错统一由 useEntryActions 承接。所有写入
// 落到后端后，后端自己会给该板块引擎排一条尾部提示，这里不需要再通知。

import { t } from "./i18n";
import type { MemAction, MemBridge, MemEntry, MemLocale } from "./types";

export interface MemActionsOptions {
  /** 只读挂载：不给任何操作（界面显示只读说明而不是一排灰按钮）。 */
  readOnly?: boolean;
  /** 是否给「编辑」（挂载方没接行内编辑器时关掉）。缺省给。 */
  edit?: boolean;
}

export function buildMemActions(
  bridge: MemBridge,
  locale: MemLocale | undefined,
  o: MemActionsOptions = {},
): (entry: MemEntry) => MemAction[] {
  return (entry) => {
    if (o.readOnly) return [];
    const out: MemAction[] = [];
    const archived = entry.status === "archived";
    const invalid = entry.status === "invalid";
    if (entry.status === "history") return out;
    if (archived) {
      out.push({
        id: "unarchive", label: t(locale, "actUnarchive"), confirm: t(locale, "confirmUnarchive"),
        run: () => bridge.MemoryUnarchive(entry.source, entry.dir ?? "", entry.id),
      });
    } else if (invalid) {
      out.push({
        id: "restore", label: t(locale, "actRestore"), confirm: t(locale, "confirmRestore"),
        run: () => bridge.MemoryRestore(entry.source, entry.dir ?? "", entry.id),
      });
    } else {
      if (o.edit !== false) out.push({ id: "edit", label: t(locale, "edit"), editor: true });
      if (entry.pinned) {
        out.push({
          id: "unpin", label: t(locale, "actUnpin"),
          run: () => bridge.MemorySetPinned(entry.source, entry.dir ?? "", entry.id, false),
        });
      } else {
        out.push({
          id: "pin", label: t(locale, "actPin"),
          run: () => bridge.MemorySetPinned(entry.source, entry.dir ?? "", entry.id, true),
        });
      }
      out.push({
        id: "invalidate", label: t(locale, "actInvalidate"),
        prompt: { title: t(locale, "promptInvalidateTitle"), placeholder: t(locale, "promptInvalidatePh"), required: true },
        run: (e, reason) => bridge.MemoryInvalidate(e.source, e.dir ?? "", e.id, (reason ?? "").trim(), ""),
      });
      out.push({
        id: "archive", label: t(locale, "actArchive"), confirm: t(locale, "confirmArchive"),
        run: () => bridge.MemoryArchive(entry.source, entry.dir ?? "", entry.id),
      });
    }
    out.push({
      id: "purge", label: t(locale, "actPurge"), danger: true, confirm: t(locale, "confirmPurge"),
      run: () => bridge.MemoryPurge(entry.source, entry.dir ?? "", entry.id),
    });
    return out;
  };
}
