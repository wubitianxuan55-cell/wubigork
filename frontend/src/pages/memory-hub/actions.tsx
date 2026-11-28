// pages/memory-hub/actions.tsx — 中枢挂载点的操作表：按来源声明一次。
//
// 哪里显示哪条记忆，哪里就有它支持的操作。中枢里的规则：
//   - 办公记忆：只有当前工作区的可写（写绑定走当前工作区的引擎；别的工作区没有
//     活的引擎可同步，写了对不回会话——这是正确性约束）；
//   - 画像：可写（全局库）；
//   - 图文、聊天：只读（图文的写入只在文学板块，中枢同右脑「只读」先例）。
// 写操作一律沿用各库既有绑定，不新增写路径。

import { useState } from "react";
import { app } from "../../gaea/lib/bridge";
import type { ProfileFactView } from "../../gaea/lib/types";
import type { MemAction, MemEntry } from "../../components/memory/types";
import { ProfileFactModal } from "./ProfileFactModal";

const FACT_TYPES: { value: string; label: string }[] = [
  { value: "user", label: "用户" },
  { value: "feedback", label: "反馈" },
  { value: "project", label: "项目" },
  { value: "reference", label: "参考" },
];

function officeWritable(entry: MemEntry): boolean {
  return !entry.workspaceUnknown && !!entry.workspaceCurrent;
}

export function hubActions(entry: MemEntry): MemAction[] {
  if (entry.source === "office") {
    if (!officeWritable(entry)) return [];
    const name = entry.id;
    return [
      {
        id: "pin",
        label: entry.pinned ? "解除固化" : "固化",
        run: async () => {
          await app.MemoryPin(name, !entry.pinned);
        },
      },
      { id: "edit", label: "编辑", editor: true },
      {
        id: "forget",
        label: "删除",
        danger: true,
        confirm: `删除「${entry.title || name}」？删除后不再注入，下一场会话起索引里也不再列出。`,
        run: async () => {
          await app.Forget(name);
        },
      },
    ];
  }
  if (entry.source === "profile") {
    return [
      { id: "edit", label: "编辑", editor: true },
      {
        id: "delete",
        label: "删除",
        danger: true,
        confirm: `删除画像「${entry.title || entry.id}」？`,
        run: async () => {
          await app.ProfileDelete(entry.id);
        },
      },
    ];
  }
  return [];
}

/** 没有任何操作时给用户看的只读说明（按条目）。 */
export function hubReadonlyNote(entry: MemEntry): string | null {
  if (entry.source === "wenxue") return "只读：图文记忆的修改在文学板块的记忆面板。";
  if (entry.source === "whisper") return "只读：聊天记忆由轻语自己管理。";
  if (entry.source === "office" && !officeWritable(entry)) {
    return "只读：别的工作区的记忆。到办公板块切到该工作区后再改。";
  }
  return null;
}

function toProfileView(entry: MemEntry): ProfileFactView {
  return {
    name: entry.id,
    title: entry.title,
    description: entry.summary,
    type: entry.type ?? "user",
    kind: entry.kind ?? "semantic",
    tags: entry.tags ?? [],
    body: entry.body ?? "",
  };
}

/** OfficeFactEditor 是办公事实的行内编辑：改正文、改类型，走既有的 UpdateFact /
 * ChangeFactType。 */
export function OfficeFactEditor({ entry, close, onChanged }: { entry: MemEntry; close: () => void; onChanged?: () => void }) {
  const [body, setBody] = useState(entry.body ?? "");
  const [type, setType] = useState(entry.type ?? "project");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = body !== (entry.body ?? "") || type !== (entry.type ?? "");

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (body !== (entry.body ?? "")) await app.UpdateFact(entry.id, body);
      if (type !== (entry.type ?? "")) await app.ChangeFactType(entry.id, type);
      onChanged?.();
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="mh-editor"
      aria-label={`编辑：${entry.title || entry.id}`}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className="mh-field">
        <span>正文</span>
        <textarea value={body} rows={10} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label className="mh-field">
        <span>类型</span>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {FACT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </label>
      {error && <p className="mh-error" role="alert">{error}</p>}
      <div className="mh-editor-actions">
        <button type="submit" className="mb-btn" disabled={!dirty || busy}>保存</button>
        <button type="button" className="mb-btn mb-btn--ghost" onClick={close} disabled={busy}>取消</button>
      </div>
    </form>
  );
}

/** hubRenderEditor 是共享浏览组件的行内编辑器插槽：按来源分派。 */
export function hubRenderEditor(entry: MemEntry, close: () => void, onChanged?: () => void) {
  if (entry.source === "profile") {
    return (
      <ProfileFactModal
        open
        initial={toProfileView(entry)}
        onClose={close}
        onSave={async (f) => {
          await app.ProfileSave(f);
          onChanged?.();
        }}
      />
    );
  }
  return <OfficeFactEditor entry={entry} close={close} onChanged={onChanged} />;
}
