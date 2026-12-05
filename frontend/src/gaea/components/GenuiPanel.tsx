// 右侧工作台「UI」Tab：展示模型经 panel:true 围栏投递的会话级 UI 面板。
// vendored 切换（2026-12-03）：渲染走 vendored 上游 GenuiBlock（adapter 桥）。
import { useState } from "react";
import { UpstreamBlock as GenuiBlock } from "../../genui/adapter/UpstreamBlock";
import { GenuiActionProvider } from "../../genui/GenuiActionContext";
import { genuiPanelStateKey } from "../../genui/fingerprint";
import { sanitizeSessionKey, useGenuiPanelStore } from "../lib/genuiPanel";
import { getGenuiActionHandler } from "../lib/genuiHost";
import { Blocks } from "../icons";
import { UndoOutlined } from "@ant-design/icons";

function updateLabel(live: boolean, updatedAt: number | undefined, revision: number): string {
  if (live) return "模型正在生成，内容会逐步刷新";
  if (updatedAt === undefined) return "随模型回复原地更新";
  const time = new Date(updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  return revision > 0 ? `第 ${revision} 次更新 · ${time}` : `更新于 ${time}`;
}

export function GenuiPanel({ sessionPath }: { sessionPath?: string }) {
  const sessionKey = sanitizeSessionKey(sessionPath);
  const session = useGenuiPanelStore((s) => s.sessions[sessionKey]);
  const [confirm, setConfirm] = useState(false);
  const clear = useGenuiPanelStore((s) => s.clear);
  const undo = useGenuiPanelStore((s) => s.undo);
  const content = session?.content;
  const actionHandler = getGenuiActionHandler();

  return (
    <div className="genui-panel flex h-full min-h-0 flex-col">
      <div className="genui-panel__head flex items-center gap-2 border-b border-border-soft px-3 py-2">
        <span className="genui-panel__mark" aria-hidden>
          <Blocks size={13} />
        </span>
        <span className="flex min-w-0 flex-col">
          <strong className="text-[12px] font-semibold text-fg">交互面板</strong>
          <span className="truncate text-[10.5px] text-fg-faint">
            {updateLabel(session?.live ?? false, session?.updatedAt, session?.revision ?? 0)}
          </span>
        </span>
        {content !== undefined && (
          <div className="ml-auto flex items-center gap-1">
            {(session?.history.length ?? 0) > 0 && (
              <button
                type="button"
                aria-label="撤销上次面板更新"
                title="撤销上次面板更新"
                className="genui-panel__undo rounded-md px-2 py-1 text-[10px] text-fg-faint transition-colors hover:bg-bg-soft hover:text-fg"
                onClick={() => undo(sessionKey)}
              >
                <UndoOutlined aria-hidden="true" />
                <span>撤销</span>
              </button>
            )}
            <button
              type="button"
              aria-label={confirm ? "确认清空交互面板" : "清空交互面板"}
              className={`genui-panel__clear rounded-md px-2 py-1 text-[10px] transition-colors ${
                confirm
                  ? "bg-err/15 text-err"
                  : "text-fg-faint hover:bg-bg-soft hover:text-fg"
              }`}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  window.setTimeout(() => setConfirm(false), 3000);
                  return;
                }
                clear(sessionKey);
                setConfirm(false);
              }}
            >
              {confirm ? "确认清空？" : "清空"}
            </button>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3" aria-busy={session?.live === true}>
        {content === undefined ? (
          <div className="genui-panel__empty" role="status">
            <span className="genui-panel__empty-mark" aria-hidden>
              <Blocks size={21} />
            </span>
            <strong>还没有交互面板</strong>
            <p>让模型用 <code>{'panel:true'}</code> 围栏生成看板、表单或工作卡片。生成时会自动打开这里，并逐步刷新。</p>
            <code>{'{"panel":true}'}</code>
          </div>
        ) : (
          <GenuiActionProvider onAction={actionHandler}>
            <GenuiBlock spec={content} stateKey={genuiPanelStateKey("office", sessionKey, content)} />
          </GenuiActionProvider>
        )}
      </div>
    </div>
  );
}
