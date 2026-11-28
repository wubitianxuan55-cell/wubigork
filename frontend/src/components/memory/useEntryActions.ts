import { useCallback, useRef, useState } from "react";
import { Modal } from "antd";
import { t } from "./i18n";
import type { MemAction, MemEntry, MemLocale } from "./types";

/** EntryActionHandler 是一组记忆操作的执行状态与触发器。列表与详情可以共用一个
 * 实例（busy / 报错 / 行内编辑器全局面一致）。 */
export interface EntryActionHandler {
  busyId: string | null;
  error: string | null;
  /** 正在行内编辑的条目（动作 editor=true 打开，挂载方的 renderEditor 承接）。 */
  editing: MemEntry | null;
  trigger: (action: MemAction, entry: MemEntry) => void;
  closeEditor: () => void;
  dismissError: () => void;
}

/**
 * useEntryActions 执行挂载方声明的操作：确认、忙碌、报错都在这里统一。
 * 操作失败一律把原因摆出来，不吞。onChanged 在成功后通知（挂载方刷新别的面），
 * onDone 在成功或失败后都通知（挂载方重取列表——删除后条目要消失）。
 */
export function useEntryActions(
  locale: MemLocale | undefined,
  onChanged?: () => void,
  onDone?: () => void,
): EntryActionHandler {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<MemEntry | null>(null);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const busyRef = useRef(false);

  const run = useCallback(async (action: MemAction, entry: MemEntry) => {
    setBusyId(action.id);
    setError(null);
    try {
      await action.run?.(entry);
      onChangedRef.current?.();
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setError(`${t(locale, "actionFailed")}：${reason}`);
    } finally {
      busyRef.current = false;
      setBusyId(null);
      onDoneRef.current?.();
    }
  }, [locale]);

  const trigger = useCallback((action: MemAction, entry: MemEntry) => {
    if (action.disabled || busyRef.current) return;
    if (action.editor) {
      setError(null);
      setEditing(entry);
      return;
    }
    if (!action.run) return;
    const go = () => {
      busyRef.current = true;
      void run(action, entry);
    };
    if (action.confirm) {
      Modal.confirm({
        title: action.label,
        content: action.confirm,
        okText: t(locale, "confirmOk"),
        cancelText: t(locale, "confirmCancel"),
        okButtonProps: action.danger ? { danger: true } : undefined,
        onOk: go,
      });
      return;
    }
    go();
  }, [locale, run]);

  const closeEditor = useCallback(() => setEditing(null), []);
  const dismissError = useCallback(() => setError(null), []);
  return { busyId, error, editing, trigger, closeEditor, dismissError };
}
