window.__ModuleLoader__.load({ id: 'gaea-memory', factory: (require) => {
  (window).__GAEA_MEMORY__ = ((window).__GAEA_MEMORY__ || 0) + 1;
  var module = { exports: {} };
  var exports = module.exports;
  try {
  (function (require, module, exports) {
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// plugins/gaea-memory/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-memory";
var ROUTE = "/api/gaea-memory";
async function rpc(endpoint, payload) {
  const res = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload ?? {} })
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error("\u54CD\u5E94\u4E0D\u662F JSON");
  if (json.ok) return json.value;
  throw new Error(json.error && json.error.message || "\u8BF7\u6C42\u5931\u8D25");
}
var ORIGIN_LABEL = { manual: "\u624B\u5199", agent: "\u6A21\u578B\u5B58\u5165", imported: "\u5BFC\u5165" };
var TYPE_OPTIONS = [
  { id: "user", label: "\u7528\u6237" },
  { id: "feedback", label: "\u53CD\u9988" },
  { id: "project", label: "\u9879\u76EE" },
  { id: "reference", label: "\u8D44\u6E90" }
];
function fmtDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const now = /* @__PURE__ */ new Date();
  const opts = d.getFullYear() === now.getFullYear() ? { month: "2-digit", day: "2-digit" } : { year: "numeric", month: "2-digit", day: "2-digit" };
  return d.toLocaleDateString("zh-CN", opts);
}
function splitNote(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const title = (lines[0] || "").trim();
  const rest = lines.slice(1);
  while (rest.length && !rest[0].trim()) rest.shift();
  let summary = (rest[0] || "").trim();
  let body = rest.slice(1).join("\n").replace(/^\n+|\n+$/g, "");
  if (!body && summary) {
    body = summary;
    summary = title;
  }
  return { title, summary, body };
}
function IconPin({ size = 13 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 15v5" })
  ] });
}
function IconChevron({ open, size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { className: "gm-chevron" + (open ? " is-open" : ""), width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 6l6 6-6 6" }) });
}
function IconMark({ size = 26 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 8.5h10M7 12h10M7 15.5h5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "16.6", cy: "15.5", r: "0.9", fill: "currentColor", stroke: "none" })
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 8.5h10M7 12h10M7 15.5h5" })
  ] });
}
function EntryCard({ entry, selected, badge, onSelect }) {
  const invalid = entry.status === "invalid";
  const archived = entry.status === "archived";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      className: "gm-card is-" + entry.level + (selected ? " is-selected" : "") + (invalid ? " is-invalid" : "") + (archived ? " is-archived" : ""),
      "data-key": entry.key,
      "aria-pressed": selected,
      onClick: () => onSelect(entry.key),
      children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: entry.title }),
          entry.pinned && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-pin", title: "\u56FA\u5316\uFF1A\u6B63\u6587\u8FDB\u6BCF\u573A\u4F1A\u8BDD\u7684\u8BB0\u5FC6\u5757", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconPin, {}),
            "\u56FA\u5316"
          ] }),
          invalid && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state", children: "\u5DF2\u5931\u6548" }),
          archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state", children: "\u56DE\u6536\u7AD9" })
        ] }),
        entry.summary && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-card-summary", children: entry.summary }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.typeLabel }),
          badge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.level === "workspace" ? "\u5DE5\u4F5C\u7A7A\u95F4 \xB7 " + entry.wsName : entry.levelLabel }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: ORIGIN_LABEL[entry.origin] || entry.origin }),
          entry.useCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u7528\u8FC7 ",
            entry.useCount,
            " \u6B21"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u66F4\u65B0 ",
            fmtDate(entry.updated)
          ] }),
          invalid && entry.invalidReason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state-reason", children: entry.invalidReason })
        ] })
      ] })
    }
  );
}
function MemoryPanel() {
  const [inv, setInv] = (0, import_react.useState)(null);
  const [status, setStatus] = (0, import_react.useState)(null);
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [selected, setSelected] = (0, import_react.useState)(null);
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [query, setQuery] = (0, import_react.useState)("");
  const [hits, setHits] = (0, import_react.useState)(null);
  const [searching, setSearching] = (0, import_react.useState)(false);
  const [collapsed, setCollapsed] = (0, import_react.useState)({});
  const [composer, setComposer] = (0, import_react.useState)(null);
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [moving, setMoving] = (0, import_react.useState)(false);
  const [invalidating, setInvalidating] = (0, import_react.useState)(false);
  const [purgeKey, setPurgeKey] = (0, import_react.useState)(null);
  const [previewMode, setPreviewMode] = (0, import_react.useState)("");
  const [previewWs, setPreviewWs] = (0, import_react.useState)("");
  const [preview, setPreview] = (0, import_react.useState)(null);
  const [previewOpen, setPreviewOpen] = (0, import_react.useState)(false);
  const [moveLevel, setMoveLevel] = (0, import_react.useState)("global");
  const [moveMode, setMoveMode] = (0, import_react.useState)("");
  const [moveWs, setMoveWs] = (0, import_react.useState)("");
  const seq = (0, import_react.useRef)(0);
  const selectedRef = (0, import_react.useRef)(null);
  const fail = (e) => setError(String(e && e.message || e));
  const reload = (0, import_react.useCallback)(async () => {
    const n = ++seq.current;
    try {
      const next = await rpc("inventory");
      if (n !== seq.current) return;
      setInv(next);
      setError("");
      rpc("status").then((s) => {
        if (n === seq.current) setStatus(s);
      }).catch(() => {
      });
      if (selectedRef.current) {
        rpc("read", { key: selectedRef.current }).then((r) => {
          if (n === seq.current) setDetail(r.entry);
        }).catch(() => {
        });
      }
    } catch (e) {
      if (n === seq.current) fail(e);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void reload();
  }, [reload]);
  (0, import_react.useEffect)(() => {
    const q = query.trim();
    if (!q) {
      setHits(null);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      rpc("search", { query: q }).then((r) => {
        if (alive) {
          setHits(r.hits);
          setError("");
        }
      }).catch((e) => {
        if (alive) fail(e);
      }).finally(() => {
        if (alive) setSearching(false);
      });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);
  const openEntry = (0, import_react.useCallback)(async (key) => {
    selectedRef.current = key;
    setSelected(key);
    setEditing(false);
    setMoving(false);
    setInvalidating(false);
    setPurgeKey(null);
    try {
      const r = await rpc("read", { key });
      setDetail(r.entry);
    } catch (e) {
      setDetail(null);
      fail(e);
    }
  }, []);
  const tree = (0, import_react.useMemo)(() => {
    const all = (inv?.entries || []).filter((e) => e.status !== "archived");
    const globalEntries = all.filter((e) => e.level === "global");
    const byMode = /* @__PURE__ */ new Map();
    for (const e of all) {
      if (e.level === "global") continue;
      let node = byMode.get(e.mode);
      if (!node) {
        node = { modeEntries: [], workspaces: /* @__PURE__ */ new Map() };
        byMode.set(e.mode, node);
      }
      if (e.level === "mode") node.modeEntries.push(e);
      else {
        const list = node.workspaces.get(e.ws) || [];
        list.push(e);
        node.workspaces.set(e.ws, list);
      }
    }
    const order = new Map((inv?.modes || []).map((m, i) => [m.mode, i]));
    const label = new Map((inv?.modes || []).map((m) => [m.mode, m.label]));
    const modes = [...byMode.entries()].sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99) || a[0].localeCompare(b[0])).map(([mode, node]) => ({
      mode,
      label: label.get(mode) || mode,
      modeEntries: node.modeEntries,
      workspaces: [...node.workspaces.entries()].map(([ws, entries]) => ({
        ws,
        entries,
        name: entries[0]?.wsName || ws,
        path: entries[0]?.wsPath || ""
      })).sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
    }));
    const archived = (inv?.entries || []).filter((e) => e.status === "archived");
    return { globalEntries, modes, archived };
  }, [inv]);
  const counts = (0, import_react.useMemo)(() => {
    const all = inv?.entries || [];
    return {
      live: all.filter((e) => e.status !== "archived").length,
      global: all.filter((e) => e.level === "global" && e.status !== "archived").length,
      mode: all.filter((e) => e.level === "mode" && e.status !== "archived").length,
      workspace: all.filter((e) => e.level === "workspace" && e.status !== "archived").length,
      archived: all.filter((e) => e.status === "archived").length
    };
  }, [inv]);
  const toggle = (id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));
  const isOpen = (id) => !collapsed[id];
  const act = async (fn, done) => {
    try {
      await fn();
      setNotice(done);
      await reload();
    } catch (e) {
      fail(e);
    }
  };
  const startComposer = (init) => {
    setError("");
    setComposer({
      level: "global",
      mode: inv?.modes[0]?.mode || "",
      ws: "",
      wsPath: "",
      text: "",
      type: "project",
      pinned: false,
      name: "",
      tags: "",
      near: null,
      error: "",
      busy: false,
      ...init
    });
  };
  const patchComposer = (patch) => setComposer((c) => c ? { ...c, ...patch } : c);
  const submitComposer = async (force = false) => {
    if (!composer) return;
    const { title, summary, body } = splitNote(composer.text);
    if (!title || !body) {
      patchComposer({ error: "\u4FBF\u7B7E\u81F3\u5C11\u8981\u4E24\u884C\uFF1A\u7B2C\u4E00\u884C\u6807\u9898\uFF0C\u5176\u4F59\u662F\u6B63\u6587\u3002" });
      return;
    }
    patchComposer({ busy: true, error: "" });
    try {
      const r = await rpc("save", {
        level: composer.level,
        mode: composer.mode,
        ws: composer.ws === "__new__" ? "" : composer.ws,
        wsPath: composer.ws === "__new__" ? composer.wsPath : "",
        name: composer.name,
        title,
        description: summary || title,
        body,
        type: composer.type,
        tags: composer.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        pinned: composer.pinned,
        force
      });
      if (!r.saved) {
        patchComposer({ near: r.near, busy: false });
        return;
      }
      setComposer(null);
      setNotice("\u5DF2\u5B58\u8BB0\u5FC6\u300C" + r.entry.title + "\u300D");
      await reload();
      await openEntry(r.entry.key);
    } catch (e) {
      patchComposer({ error: String(e && e.message || e), busy: false });
    }
  };
  const saveEdit = async () => {
    if (!detail) return;
    const title = document.getElementById("gm-edit-title")?.value ?? detail.title;
    const summary = document.getElementById("gm-edit-summary")?.value ?? detail.summary;
    const body = document.getElementById("gm-edit-body")?.value ?? detail.body;
    const tags = document.getElementById("gm-edit-tags")?.value ?? detail.tags.join(", ");
    await act(() => rpc("update", {
      key: detail.key,
      title,
      summary,
      body,
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
    }), "\u5DF2\u4FDD\u5B58\u4FEE\u6539");
    setEditing(false);
  };
  const runPreview = async () => {
    try {
      const ws = inv?.workspaces.find((w) => w.mode === previewMode && w.ws === previewWs);
      const r = await rpc("preview", { mode: previewMode, wsPath: ws?.path || "" });
      setPreview(r);
      setError("");
    } catch (e) {
      fail(e);
    }
  };
  const arms = status ? [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: status.embed },
    { name: "\u7CBE\u6392", arm: status.rerank }
  ] : [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } },
    { name: "\u7CBE\u6392", arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } }
  ];
  const renderCard = (e, badge = false) => {
    const card = /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EntryCard, { entry: e, badge, selected: selected === e.key, onSelect: (k) => void openEntry(k) }, e.key);
    if (selected !== e.key || !detail || detail.key !== e.key) return card;
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-card-wrap", children: [
      card,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gm-detail", "aria-label": "\u8BB0\u5FC6\u8BE6\u60C5", children: editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          "\u6807\u9898",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-title", defaultValue: detail.title })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          "\u4E00\u53E5\u6458\u8981",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-summary", defaultValue: detail.summary, placeholder: "\u7D22\u5F15\u91CC\u7ED9\u672A\u6765\u4F1A\u8BDD\u770B\u7684\u90A3\u53E5" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          "\u6B63\u6587",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { id: "gm-edit-body", rows: 8, defaultValue: detail.body })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
          "\u6807\u7B7E\uFF08\u9017\u53F7\u5206\u9694\uFF09",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-tags", defaultValue: detail.tags.join(", ") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void saveEdit(), children: "\u4FDD\u5B58\u4FEE\u6539" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setEditing(false), children: "\u53D6\u6D88" })
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-detail-body", children: detail.body }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-detail-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
            "[MEM:",
            detail.name,
            "]"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            detail.level === "workspace" ? "\u5DE5\u4F5C\u7A7A\u95F4 \xB7 " + detail.wsName : detail.levelLabel,
            detail.mode ? " \xB7 " + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : ""
          ] }),
          detail.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: detail.tags.join(" \xB7 ") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            ORIGIN_LABEL[detail.origin] || detail.origin,
            " \xB7 ",
            fmtDate(detail.created),
            " \u5EFA"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { title: detail.path, children: [
            "\u6587\u4EF6 ",
            detail.path.split(/[\\/]/).slice(-2).join("/")
          ] })
        ] }),
        detail.status === "invalid" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-detail-warn", children: [
          "\u8FD9\u6761\u8BB0\u5FC6\u5DF2\u5931\u6548",
          detail.invalidReason ? "\uFF1A" + detail.invalidReason : "",
          detail.supersededBy ? "\uFF1B\u53D6\u4EE3\u5B83\u7684\u662F " + detail.supersededBy : "",
          "\u3002\u6CE8\u5165\u4E0E\u68C0\u7D22\u90FD\u4E0D\u518D\u5E26\u5B83\u3002"
        ] }),
        moving ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form gm-inline", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            "\u79FB\u5230",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: moveLevel, onChange: (e2) => setMoveLevel(e2.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "global", children: "\u5168\u5C40" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "mode", children: "\u6A21\u5F0F\u7EA7" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "workspace", children: "\u5DE5\u4F5C\u7A7A\u95F4" })
            ] })
          ] }),
          moveLevel !== "global" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            "\u6A21\u5F0F",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: moveMode, onChange: (e2) => {
              setMoveMode(e2.target.value);
              setMoveWs("");
            }, children: (inv?.modes || []).map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode)) })
          ] }),
          moveLevel === "workspace" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            "\u5DE5\u4F5C\u7A7A\u95F4",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: moveWs, onChange: (e2) => setMoveWs(e2.target.value), children: (inv?.workspaces || []).filter((w) => w.mode === moveMode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: w.ws, children: w.name }, w.ws)) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void act(() => rpc("move", { key: detail.key, level: moveLevel, mode: moveMode, ws: moveWs }), "\u5DF2\u79FB\u52A8\u5F52\u5C5E").then(() => setMoving(false)), children: "\u786E\u8BA4\u79FB\u52A8" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setMoving(false), children: "\u53D6\u6D88" })
          ] })
        ] }) : invalidating ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form gm-inline", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            "\u5931\u6548\u539F\u56E0",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-invalidate-reason", placeholder: "\u4E3A\u4EC0\u4E48\u4E0D\u518D\u6210\u7ACB\uFF08\u53EF\u7559\u7A7A\uFF09" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "invalidate", reason: document.getElementById("gm-invalidate-reason")?.value || "" }), "\u5DF2\u6807\u4E3A\u5931\u6548").then(() => setInvalidating(false)), children: "\u786E\u8BA4\u5931\u6548" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setInvalidating(false), children: "\u53D6\u6D88" })
          ] })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
          detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setEditing(true), children: "\u7F16\u8F91" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setPinned", { key: detail.key, pinned: !detail.pinned }), detail.pinned ? "\u5DF2\u53D6\u6D88\u56FA\u5316" : "\u5DF2\u56FA\u5316"), children: detail.pinned ? "\u53D6\u6D88\u56FA\u5316" : "\u56FA\u5316" }),
          detail.status === "invalid" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "restore" }), "\u5DF2\u6062\u590D\u6709\u6548"), children: "\u6062\u590D\u6709\u6548" }) : detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setInvalidating(true), children: "\u6807\u4E3A\u5931\u6548" }),
          detail.status === "archived" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "unarchive" }), "\u5DF2\u79FB\u51FA\u56DE\u6536\u7AD9"), children: "\u79FB\u51FA\u56DE\u6536\u7AD9" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "archive" }), "\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9"), children: "\u79FB\u5165\u56DE\u6536\u7AD9" }),
          detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => {
            setMoveLevel(detail.level);
            setMoveMode(detail.mode || inv?.modes[0]?.mode || "");
            setMoveWs(detail.ws);
            setMoving(true);
          }, children: "\u79FB\u52A8\u5F52\u5C5E" }),
          detail.status === "archived" && (purgeKey === detail.key ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger", onClick: () => void act(() => rpc("purge", { key: detail.key }), "\u5DF2\u5F7B\u5E95\u5220\u9664").then(() => {
            selectedRef.current = null;
            setSelected(null);
            setDetail(null);
          }), children: "\u786E\u8BA4\u5F7B\u5E95\u5220\u9664" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger", onClick: () => setPurgeKey(detail.key), children: "\u5F7B\u5E95\u5220\u9664\u2026" }))
        ] })
      ] }) })
    ] }, e.key);
  };
  const groupHead = (id, title, count, onAdd) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-group-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-group-toggle", "aria-expanded": isOpen(id), onClick: () => toggle(id), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconChevron, { open: isOpen(id) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: count })
    ] }),
    onAdd && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: onAdd, children: "\u8BB0\u4E00\u6761\u5230\u8FD9\u91CC" })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: STYLES }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-scroll", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gm-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-topbar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-identity", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconMark, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-id-text", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u8BB0\u5FC6\u5E93" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5168\u5C40 \u2192 \u6A21\u5F0F \u2192 \u5DE5\u4F5C\u7A7A\u95F4 \u4E09\u5C42\u9694\u79BB\uFF1B\u4E00\u6761\u8BB0\u5FC6\u4E00\u4E2A Markdown \u6587\u4EF6\uFF0C\u76EE\u5F55\u5373\u5F52\u5C5E\u3002\u4F1A\u8BDD\u53EA\u770B\u5F97\u5230\uFF1A\u5168\u5C40 + \u672C\u6A21\u5F0F + \u672C\u5DE5\u4F5C\u7A7A\u95F4\u3002" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-head-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void reload(), children: "\u5237\u65B0" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => startComposer(), children: "\u8BB0\u4E00\u6761" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-status", role: "status", "aria-live": "polite", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.live }),
            " \u5728\u7528"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            "\u5168\u5C40 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.global })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            "\u6A21\u5F0F ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.mode })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            "\u5DE5\u4F5C\u7A7A\u95F4 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.workspace })
          ] }),
          counts.archived > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            "\u56DE\u6536\u7AD9 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.archived })
          ] }),
          arms.map(({ name, arm }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip is-arm" + (arm.on && arm.ready ? " is-on" : ""), title: arm.reason || arm.baseUrl || "", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
            name,
            " ",
            arm.model || "\u672A\u7ED1\u5B9A",
            arm.on && !arm.ready ? "\uFF08\u672A\u5C31\u7EEA" + (status ? "" : "\u2026") + "\uFF09" : ""
          ] }, name)),
          (status?.pendingVectors || inv?.pendingVectors || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip", children: [
            "\u5F85\u5411\u91CF\u5316 ",
            status?.pendingVectors ?? inv?.pendingVectors
          ] }),
          (inv?.problems.length || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip is-warn", title: inv?.problems.map((p) => p.file + "\uFF1A" + p.reason).join("\n"), children: [
            "\u6709 ",
            inv?.problems.length,
            " \u4E2A\u6587\u4EF6\u8BFB\u4E0D\u51FA"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              type: "search",
              "aria-label": "\u641C\u7D22\u8BB0\u5FC6",
              placeholder: "\u641C\u7D22\u8BB0\u5FC6\uFF08\u5B57\u9762 + \u672C\u5730\u5411\u91CF\uFF09\uFF1B\u7559\u7A7A\u770B\u4E09\u5C42\u76EE\u5F55",
              value: query,
              onChange: (e) => setQuery(e.target.value)
            }
          ),
          query && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setQuery(""), children: "\u6E05\u9664" }),
          searching && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: "\u68C0\u7D22\u4E2D\u2026" })
        ] }),
        notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-notice", role: "status", children: notice }),
        error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-error", role: "alert", children: [
          "\u51FA\u9519\uFF1A",
          error
        ] })
      ] }),
      !inv && !error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted", children: "\u52A0\u8F7D\u4E2D\u2026" }),
      composer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-composer", "aria-label": "\u8BB0\u4E00\u6761", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u8BB0\u4E00\u6761" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            "aria-label": "\u4FBF\u7B7E",
            rows: 6,
            autoFocus: true,
            placeholder: "\u7B2C\u4E00\u884C\uFF1A\u6807\u9898\n\u7B2C\u4E8C\u884C\uFF1A\u4E00\u53E5\u6458\u8981\uFF08\u7D22\u5F15\u91CC\u7ED9\u672A\u6765\u4F1A\u8BDD\u770B\u7684\u90A3\u53E5\uFF09\n\u5176\u4F59\uFF1A\u6B63\u6587",
            value: composer.text,
            onChange: (e) => patchComposer({ text: e.target.value, near: null, error: "" })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-switches", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-seg", role: "group", "aria-label": "\u7C7B\u578B", children: TYPE_OPTIONS.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-seg-item" + (composer.type === t.id ? " is-active" : ""), "aria-pressed": composer.type === t.id, onClick: () => patchComposer({ type: t.id }), children: t.label }, t.id)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-check", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: composer.pinned, onChange: (e) => patchComposer({ pinned: e.target.checked }) }),
            "\u56FA\u5316\uFF08\u6B63\u6587\u8FDB\u6BCF\u573A\u4F1A\u8BDD\u7684\u8BB0\u5FC6\u5757\uFF09"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-switches", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u843D\u70B9",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: composer.level, onChange: (e) => patchComposer({ level: e.target.value, ws: "" }), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "global", children: "\u5168\u5C40" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "mode", children: "\u6A21\u5F0F\u7EA7" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "workspace", children: "\u5DE5\u4F5C\u7A7A\u95F4" })
            ] })
          ] }),
          composer.level !== "global" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u6A21\u5F0F",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: composer.mode, onChange: (e) => patchComposer({ mode: e.target.value, ws: "" }), children: (inv?.modes || []).map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode)) })
          ] }),
          composer.level === "workspace" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u5DE5\u4F5C\u7A7A\u95F4",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: composer.ws, onChange: (e) => patchComposer({ ws: e.target.value }), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u9009\u4E00\u4E2A\u5DF2\u6709\u5DE5\u4F5C\u533A" }),
              (inv?.workspaces || []).filter((w) => w.mode === composer.mode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: w.ws, children: [
                w.name,
                "\uFF08",
                w.path || w.ws,
                "\uFF09"
              ] }, w.ws)),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "__new__", children: "\u65B0\u5DE5\u4F5C\u533A\uFF08\u586B\u8DEF\u5F84\uFF09\u2026" })
            ] })
          ] }),
          composer.level === "workspace" && composer.ws === "__new__" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u5DE5\u4F5C\u533A\u8DEF\u5F84",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.wsPath, onChange: (e) => patchComposer({ wsPath: e.target.value }), placeholder: "D:\\\u9879\u76EE\\\u67D0\u672C\u4E66" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gm-more", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u66F4\u591A\u9009\u9879" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-switches", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
              "\u5F15\u7528\u952E\uFF08\u4E0D\u7ED9\u5219\u4ECE\u6807\u9898\u6D3E\u751F\uFF09",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.name, onChange: (e) => patchComposer({ name: e.target.value }), placeholder: "\u5982 \u53D6\u8D39\u89C4\u77E9" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
              "\u6807\u7B7E\uFF08\u9017\u53F7\u5206\u9694\uFF09",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.tags, onChange: (e) => patchComposer({ tags: e.target.value }) })
            ] })
          ] })
        ] }),
        composer.near && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-near", role: "alert", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u4E0E\u5DF2\u6709\u8BB0\u5FC6\u9AD8\u5EA6\u76F8\u4F3C\u2014\u2014\u5B58\u4E4B\u524D\u786E\u8BA4\u4E00\u4E0B\uFF1A" }),
          composer.near.map((n) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-near-row", children: [
            "\u300C",
            n.title,
            "\u300D",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
              "[MEM:",
              n.name,
              "]"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: n.summary })
          ] }, n.key))
        ] }),
        composer.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-error", role: "alert", children: composer.error }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
          composer.near ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", disabled: composer.busy, onClick: () => void submitComposer(true), children: "\u4ECD\u5B58\u4E3A\u65B0\u6761" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", disabled: composer.busy, onClick: () => void submitComposer(false), children: "\u4FDD\u5B58" }),
          composer.near && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => {
            const k = composer.near?.[0]?.key;
            setComposer(null);
            if (k) {
              void openEntry(k).then(() => setEditing(true));
            }
          }, children: "\u6539\u4E3A\u7F16\u8F91\u90A3\u6761" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setComposer(null), children: "\u53D6\u6D88" })
        ] })
      ] }),
      inv && hits && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-results", "aria-label": "\u68C0\u7D22\u7ED3\u679C", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "gm-section-title", children: searching ? "\u68C0\u7D22\u4E2D\u2026" : `\u300C${query.trim()}\u300D\u7684\u547D\u4E2D ${hits.length} \u6761` }),
        hits.length === 0 && !searching && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted", children: "\u6CA1\u6709\u76F8\u5173\u7684\u8BB0\u5FC6\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-list", children: hits.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-hit", children: [
          renderCard(h, true),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-score", title: `\u878D\u5408\u5206 ${h.score} \xB7 \u5411\u91CF\u4F59\u5F26 ${h.dense} \xB7 \u5B57\u9762\u547D\u4E2D ${h.coverage}${h.reranked ? " \xB7 \u5DF2\u7CBE\u6392" : ""}`, children: [
            h.reranked ? "\u7CBE\u6392" : "\u76F8\u5173\u5EA6",
            " ",
            h.reranked ? h.score.toFixed(2) : h.dense > 0 ? h.dense.toFixed(2) : h.coverage.toFixed(2)
          ] })
        ] }, h.key)) })
      ] }),
      inv && !hits && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-tree", children: [
        counts.live === 0 && counts.archived === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            "\u8BB0\u5FC6\u5E93\u662F\u7A7A\u7684\u3002\u4F1A\u8BDD\u91CC\u6A21\u578B\u4F1A\u7528 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "remember" }),
            " \u63D0\u51FA\u8981\u5B58\u7684\u8BB0\u5FC6\uFF08\u5F39\u786E\u8BA4\u5361\uFF0C\u4F60\u786E\u8BA4\u624D\u843D\u76D8\uFF09\uFF1B\u4E5F\u53EF\u4EE5\u5728\u8FD9\u91CC\u624B\u5199\u4E00\u6761\u3002"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => startComposer(), children: "\u8BB0\u4E00\u6761" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u5168\u5C40", children: [
          groupHead("global", "\u5168\u5C40", tree.globalEntries.length, () => startComposer({ level: "global" })),
          isOpen("global") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-list", children: [
            tree.globalEntries.map((e) => renderCard(e)),
            tree.globalEntries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted gm-empty-line", children: "\u8FD8\u6CA1\u6709\u5168\u5C40\u8BB0\u5FC6\u3002\u653E\u8FD9\u91CC\u7684\u662F\u8DE8\u677F\u5757\u901A\u7528\u7684\u504F\u597D\u4E0E\u7EAA\u5F8B\u3002" })
          ] })
        ] }),
        tree.modes.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u6A21\u5F0F " + m.label, children: [
          groupHead("mode:" + m.mode, `\u6A21\u5F0F \xB7 ${m.label}`, m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0), () => startComposer({ level: "mode", mode: m.mode })),
          isOpen("mode:" + m.mode) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-subhead", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6A21\u5F0F\u7EA7" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: m.modeEntries.length }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: "\u672C\u677F\u5757\u5168\u90E8\u5DE5\u4F5C\u7A7A\u95F4\u751F\u6548" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-list", children: [
              m.modeEntries.map((e) => renderCard(e)),
              m.modeEntries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted gm-empty-line", children: "\u65E0" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-subhead", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: m.workspaces.length })
            ] }),
            m.workspaces.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-ws", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-ws-toggle", "aria-expanded": isOpen("ws:" + m.mode + "/" + w.ws), onClick: () => toggle("ws:" + m.mode + "/" + w.ws), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconChevron, { open: isOpen("ws:" + m.mode + "/" + w.ws) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-ws-name", children: w.name }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: w.entries.length }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-ws-path", title: w.path, children: w.path || w.ws })
              ] }),
              isOpen("ws:" + m.mode + "/" + w.ws) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-list", children: w.entries.map((e) => renderCard(e)) })
            ] }, w.ws))
          ] })
        ] }, m.mode)),
        tree.archived.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u56DE\u6536\u7AD9", children: [
          groupHead("archived", "\u56DE\u6536\u7AD9", tree.archived.length),
          isOpen("archived") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-list", children: tree.archived.map((e) => renderCard(e, true)) })
        ] })
      ] }),
      inv && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gm-preview", open: previewOpen, onToggle: (e) => setPreviewOpen(e.target.open), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u4F1A\u8BDD\u89C6\u89D2\uFF1A\u67D0\u4E2A\u4F1A\u8BDD\u5F00\u5934\u4F1A\u5E26\u4E0A\u7684\u8BB0\u5FC6\u5757" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-switches", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u6A21\u5F0F",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: previewMode, onChange: (e) => {
              setPreviewMode(e.target.value);
              setPreviewWs("");
            }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\uFF08\u65E0\u9884\u8BBE\uFF1A\u53EA\u770B\u5168\u5C40\uFF09" }),
              inv.modes.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode))
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
            "\u5DE5\u4F5C\u7A7A\u95F4",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: previewWs, onChange: (e) => setPreviewWs(e.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\uFF08\u65E0\u5DE5\u4F5C\u533A\uFF09" }),
              inv.workspaces.filter((w) => w.mode === previewMode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: w.ws, children: [
                w.name,
                "\uFF08",
                w.path || w.ws,
                "\uFF09"
              ] }, w.ws))
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void runPreview(), children: "\u9884\u89C8" })
        ] }),
        preview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-muted", children: [
            preview.visible.length,
            " \u6761\u53EF\u89C1\uFF1A",
            preview.visible.map((e) => e.title).join("\u3001") || "\u65E0"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gm-pre", children: preview.text || "\uFF08\u8FD9\u4E2A\u4F1A\u8BDD\u6CA1\u6709\u53EF\u89C1\u8BB0\u5FC6\uFF0C\u4E0D\u6CE8\u5165\u8BB0\u5FC6\u5757\uFF09" })
        ] })
      ] }),
      inv && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-foot", title: inv.root, children: [
        "\u8BB0\u5FC6\u6839\uFF1A",
        inv.root
      ] })
    ] })
  ] });
}
var STYLES = `
.gm-root{
  --gm-paper:var(--dsw-alias-bg-base);
  --gm-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--gm-paper));
  --gm-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 93%,var(--gm-paper));
  --gm-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gm-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);
  --gm-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 64%,var(--gm-paper));
  --gm-accent-bright:var(--dsw-alias-state-business-primary);
  --gm-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,var(--dsw-alias-label-primary));
  --gm-accent-wash:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,transparent);
  --gm-global:var(--dsw-alias-state-business-primary);
  --gm-mode:var(--dsw-alias-state-success-primary);
  --gm-ws:color-mix(in srgb,var(--dsw-alias-label-primary) 55%,transparent);
  --gm-danger:var(--dsw-alias-state-error-primary);
  --gm-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gm-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  position:relative;width:100%;height:100%;min-height:0;overflow:hidden;
  container-type:inline-size;container-name:gaea-memory;
  color:var(--dsw-alias-label-primary);font-family:var(--gm-sans);font-size:13px;line-height:1.5;
  background:linear-gradient(180deg,color-mix(in srgb,var(--gm-accent-bright) 5%,var(--gm-paper)),var(--gm-paper) 42%);
}
.gm-root *,.gm-root *::before,.gm-root *::after{box-sizing:border-box;}
.gm-root button,.gm-root input,.gm-root select,.gm-root textarea{font:inherit;color:inherit;}
.gm-root :is(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-scroll{position:relative;width:min(100%,1180px);height:100%;min-height:0;margin:0 auto;overflow-y:auto;padding:20px 26px 26px;display:flex;flex-direction:column;gap:14px;}
.gm-head{position:sticky;top:0;z-index:5;display:flex;flex-direction:column;gap:10px;margin:-20px -26px 0;padding:18px 26px 10px;background:linear-gradient(180deg,var(--gm-paper) 78%,transparent);}
.gm-topbar{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;min-width:0;}
.gm-identity{min-width:0;display:flex;align-items:flex-start;gap:12px;}
.gm-mark{flex:none;width:44px;height:44px;display:grid;place-items:center;border:1px solid var(--gm-line-strong);border-radius:14px;background:var(--gm-surface-strong);color:var(--gm-accent);}
.gm-id-text{min-width:0;}
.gm-id-text h1{margin:0;font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1.2;}
.gm-id-text p{margin:3px 0 0;max-width:68ch;color:var(--gm-muted);font-size:12px;line-height:1.5;text-wrap:pretty;}
.gm-head-actions{display:flex;gap:8px;flex:none;}
.gm-status{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font-size:11.5px;color:var(--gm-muted);}
.gm-chip{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}
.gm-chip strong{color:var(--dsw-alias-label-primary);font-weight:660;}
.gm-chip.is-arm i{width:7px;height:7px;border-radius:50%;background:var(--gm-line-strong);display:inline-block;}
.gm-chip.is-arm.is-on i{background:var(--gm-mode);}
.gm-chip.is-warn{color:var(--gm-danger);}
.gm-search{display:flex;align-items:center;gap:8px;}
.gm-search input{flex:1;min-width:0;min-height:36px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-surface-strong);}
.gm-search input::placeholder{color:var(--gm-muted);}
.gm-notice,.gm-error{margin:0;font-size:12px;}
.gm-notice{color:var(--gm-accent);}
.gm-error{color:var(--gm-danger);}
.gm-muted{color:var(--gm-muted);}
.gm-btn{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:9px;background:var(--gm-surface-strong);font-size:12.5px;cursor:pointer;white-space:nowrap;}
.gm-btn:hover{border-color:var(--gm-accent);color:var(--gm-accent);}
.gm-btn:disabled{opacity:.55;cursor:default;}
.gm-btn.is-primary{background:var(--gm-accent);border-color:var(--gm-accent);color:var(--gm-paper);}
.gm-btn.is-primary:hover{filter:brightness(1.08);color:var(--gm-paper);}
.gm-btn.is-quiet{background:transparent;border-color:transparent;color:var(--gm-muted);min-height:28px;padding:0 8px;}
.gm-btn.is-danger{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 45%,transparent);}
.gm-count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:18px;padding:0 7px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);font-size:10.5px;font-weight:640;color:var(--gm-muted);}
.gm-composer{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--gm-line-strong);border-radius:16px;background:var(--gm-surface-strong);box-shadow:0 10px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}
.gm-composer h2,.gm-section-title{margin:0;font-size:14px;font-weight:660;}
.gm-composer textarea{width:100%;resize:vertical;padding:10px 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-paper);line-height:1.6;}
.gm-switches{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;}
.gm-seg{display:inline-flex;padding:3px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-paper);}
.gm-seg-item{min-height:26px;padding:0 11px;border:0;border-radius:8px;background:transparent;font-size:12px;color:var(--gm-muted);cursor:pointer;}
.gm-seg-item.is-active{background:var(--gm-accent-wash);color:var(--gm-accent);font-weight:640;}
.gm-check,.gm-field{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--gm-muted);}
.gm-field select,.gm-field input{min-height:30px;padding:0 9px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-paper);font-size:12.5px;color:var(--dsw-alias-label-primary);min-width:150px;}
.gm-more summary{cursor:pointer;font-size:12px;color:var(--gm-muted);}
.gm-near{padding:10px 12px;border:1px dashed color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);border-radius:10px;background:var(--gm-accent-wash);font-size:12px;}
.gm-near p{margin:0 0 4px;}
.gm-near-row code{margin:0 6px;}
.gm-actions{display:flex;flex-wrap:wrap;gap:8px;}
.gm-form{display:flex;flex-direction:column;gap:8px;}
.gm-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--gm-muted);}
.gm-form input,.gm-form textarea{padding:7px 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-paper);line-height:1.55;}
.gm-form textarea{resize:vertical;}
.gm-inline{flex-direction:row;flex-wrap:wrap;align-items:flex-end;gap:10px;}
.gm-inline label{gap:6px;}
.gm-group{display:flex;flex-direction:column;gap:6px;}
.gm-group-head,.gm-subhead{display:flex;align-items:center;gap:10px;min-height:32px;}
.gm-group-head{justify-content:space-between;padding:0 2px;border-bottom:1px solid var(--gm-line);}
.gm-group-toggle,.gm-ws-toggle{display:flex;align-items:center;gap:8px;min-width:0;padding:4px 2px;border:0;background:transparent;cursor:pointer;text-align:left;}
.gm-group-toggle h3{margin:0;font-size:15px;font-weight:680;letter-spacing:-.01em;}
.gm-chevron{flex:none;color:var(--gm-muted);transition:transform .18s ease;}
.gm-chevron.is-open{transform:rotate(90deg);}
.gm-subhead{padding:8px 4px 0 20px;font-size:12px;font-weight:640;}
.gm-subhead .gm-muted{font-weight:400;}
.gm-list{display:flex;flex-direction:column;gap:6px;padding:4px 0 6px 8px;}
.gm-card-wrap{display:flex;flex-direction:column;gap:6px;}
.gm-card{position:relative;display:block;width:100%;text-align:left;padding:10px 12px 10px 16px;border:1px solid var(--gm-line);border-radius:12px;background:var(--gm-surface);cursor:pointer;}
.gm-card::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:2px;background:var(--gm-ws);}
.gm-card.is-global::before{background:var(--gm-global);}
.gm-card.is-mode::before{background:var(--gm-mode);}
.gm-card:hover{border-color:var(--gm-line-strong);background:var(--gm-surface-strong);}
.gm-card.is-selected{border-color:var(--gm-accent);background:var(--gm-surface-strong);}
.gm-card.is-invalid{border-style:dashed;opacity:.72;}
.gm-card.is-archived{opacity:.55;}
.gm-card-main{display:flex;flex-direction:column;gap:3px;min-width:0;}
.gm-card-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;}
.gm-card-title strong{font-size:13.5px;font-weight:660;overflow-wrap:anywhere;}
.gm-pin{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:var(--gm-accent);}
.gm-state{font-size:10.5px;padding:0 6px;border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);color:var(--gm-muted);}
.gm-card-summary{color:var(--dsw-alias-label-primary);font-size:12.5px;overflow-wrap:anywhere;}
.gm-card-meta{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:11px;color:var(--gm-muted);}
.gm-state-reason{color:var(--gm-danger);}
.gm-detail{display:flex;flex-direction:column;gap:10px;padding:12px 14px 12px 20px;border:1px solid var(--gm-line);border-left:3px solid var(--gm-accent);border-radius:12px;background:var(--gm-surface-strong);}
.gm-detail-body{margin:0;white-space:pre-wrap;font-size:13px;line-height:1.7;overflow-wrap:anywhere;}
.gm-detail-meta{display:flex;flex-wrap:wrap;gap:2px 12px;margin:0;font-size:11px;color:var(--gm-muted);}
.gm-detail-meta code{font-family:var(--gm-mono);font-size:11px;padding:0 5px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.gm-detail-warn{margin:0;font-size:12px;color:var(--gm-danger);}
.gm-hit{display:flex;align-items:center;gap:10px;}
.gm-hit .gm-card{flex:1;min-width:0;}
.gm-score{flex:none;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);white-space:nowrap;}
.gm-ws{display:flex;flex-direction:column;gap:2px;margin-left:12px;padding-left:10px;border-left:1px solid var(--gm-line);}
.gm-ws-name{font-size:12.5px;font-weight:640;}
.gm-ws-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);}
.gm-empty{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:22px;border:1px dashed var(--gm-line-strong);border-radius:14px;color:var(--gm-muted);}
.gm-empty p{margin:0;max-width:64ch;}
.gm-empty code,.gm-foot code{font-family:var(--gm-mono);}
.gm-empty-line{margin:0;padding:2px 4px;font-size:12px;}
.gm-preview{padding:12px 14px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-surface);}
.gm-preview summary{cursor:pointer;font-size:12.5px;font-weight:640;}
.gm-preview .gm-switches{margin-top:10px;}
.gm-pre{margin:8px 0 0;padding:10px 12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);font-family:var(--gm-mono);font-size:11.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow-y:auto;}
.gm-foot{margin:0;font-family:var(--gm-mono);font-size:10.5px;color:var(--gm-muted);overflow-wrap:anywhere;}
@container gaea-memory (max-width:560px){
  .gm-scroll{padding:16px 12px 20px;}
  .gm-head{margin:-16px -12px 0;padding:14px 12px 8px;}
  .gm-topbar{flex-direction:column;gap:10px;}
  .gm-id-text h1{font-size:20px;}
  .gm-hit{flex-direction:column;align-items:stretch;}
  .gm-hit .gm-score{text-align:right;}
}
@media (prefers-reduced-motion:reduce){
  .gm-root *,.gm-root *::before,.gm-root *::after{transition:none!important;}
}
`;
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, MemoryPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 54, label: "\u8BB0\u5FC6\u5E93" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_MEMORY_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
