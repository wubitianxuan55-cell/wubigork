window.__ModuleLoader__.load({ id: 'gaea-proposal', factory: (require) => {
  (window).__GAEA_PROPOSAL__ = ((window).__GAEA_PROPOSAL__ || 0) + 1;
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

// plugins/gaea-proposal/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_jsx_runtime = require("react/jsx-runtime");
var import_react = require("react");
var PANEL_ID = "gaea-proposal";
var API = "/gaea/papi";
async function api(path, opts) {
  const r = await fetch(API + path, opts);
  const j = await r.json().catch(() => ({ ok: false, error: "HTTP " + r.status }));
  if (!j.ok) throw new Error(j.error || "\u8BF7\u6C42\u5931\u8D25");
  return j;
}
var btn = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 6,
  padding: "3px 10px",
  background: "var(--dsw-alias-bg-layer-2)",
  color: "var(--dsw-alias-label-primary)",
  fontSize: 12,
  cursor: "pointer"
};
var input = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 6,
  padding: "3px 8px",
  background: "var(--dsw-alias-bg-base)",
  color: "var(--dsw-alias-label-primary)",
  fontSize: 12,
  width: "100%",
  boxSizing: "border-box"
};
var card = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 8,
  padding: "10px 12px",
  background: "var(--dsw-alias-bg-layer-1)",
  display: "flex",
  flexDirection: "column",
  gap: 6
};
var rowLine = { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, minWidth: 0 };
function Btn({ onClick, children }) {
  return (0, import_jsx_runtime.jsx)("button", { style: btn, onClick, children });
}
function Field({ label, value, onChange }) {
  return (0, import_jsx_runtime.jsxs)("label", { style: { display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: [
    label,
    (0, import_jsx_runtime.jsx)("input", { style: input, value: value ?? "", onChange: (e) => onChange(e.target.value) })
  ] });
}
function orDash(v) {
  return v ? v : "\u2014";
}
function ProposalDetail({ name, onBack }) {
  const [data, setData] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [read, setRead] = (0, import_react.useState)(null);
  const [offset, setOffset] = (0, import_react.useState)(0);
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [form, setForm] = (0, import_react.useState)(null);
  const loadOutline = () => api("/outline?name=" + encodeURIComponent(name)).then((j) => {
    setData(j);
    setCur(null);
    setRead(null);
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    loadOutline();
  }, [name]);
  const openSection = (id, nextOffset) => {
    setCur(id);
    api("/section?id=" + id + "&offset=" + (nextOffset || 0)).then((j) => {
      setRead(j.read);
      setOffset(nextOffset || 0);
      setErr("");
    }).catch((e) => setErr(String(e)));
  };
  const startEdit = () => {
    const p2 = data.proposal;
    setForm({ title: p2.Title, project_type: p2.ProjectType, year: p2.Year, summary: p2.Summary, workspace: p2.Workspace });
    setEditing(true);
  };
  const saveMeta = async () => {
    try {
      await api("/meta/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, ...form }) });
      setEditing(false);
      setErr("");
      loadOutline();
    } catch (e) {
      setErr(String(e));
    }
  };
  const del = async () => {
    if (!confirm("\u5220\u9664\u65B9\u6848\u300A" + name + "\u300B\uFF1F\uFF08\u6807\u9898\u8282\u70B9\u4E0E\u7D22\u5F15\u4E00\u5E76\u6E05\u9664\uFF0C\u4E0D\u53EF\u6062\u590D\uFF1B\u53EF\u56DE\u6EDA\uFF09")) return;
    try {
      await api("/proposal/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
      onBack();
    } catch (e) {
      setErr(String(e));
    }
  };
  if (err && !data) return (0, import_jsx_runtime.jsxs)("div", { children: [
    (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)" }, children: err }),
    (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u8FD4\u56DE" })
  ] });
  if (!data) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  const p = data.proposal;
  const secs = data.sections || [];
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u2190 \u65B9\u6848\u5217\u8868" }),
      (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 14, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: p.Title }),
      editing ? (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
        (0, import_jsx_runtime.jsx)(Btn, { onClick: saveMeta, children: "\u4FDD\u5B58" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setEditing(false), children: "\u53D6\u6D88" })
      ] }) : (0, import_jsx_runtime.jsx)(Btn, { onClick: startEdit, children: "\u7F16\u8F91\u4FE1\u606F" }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: del, children: "\u5220\u9664" })
    ] }),
    editing && (0, import_jsx_runtime.jsxs)("div", { style: { ...card, background: "var(--dsw-alias-bg-layer-2)", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [
      (0, import_jsx_runtime.jsx)(Field, { label: "\u6807\u9898", value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
      (0, import_jsx_runtime.jsx)(Field, { label: "\u7C7B\u578B", value: form.project_type, onChange: (v) => setForm({ ...form, project_type: v }) }),
      (0, import_jsx_runtime.jsx)(Field, { label: "\u5E74\u5EA6", value: form.year, onChange: (v) => setForm({ ...form, year: v }) }),
      (0, import_jsx_runtime.jsx)(Field, { label: "\u843D\u70B9\uFF08\u5DE5\u4F5C\u533A\uFF09", value: form.workspace, onChange: (v) => setForm({ ...form, workspace: v }) }),
      (0, import_jsx_runtime.jsx)(Field, { label: "\u6458\u8981", value: form.summary, onChange: (v) => setForm({ ...form, summary: v }) })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)" }, children: `${orDash(p.ProjectType)} / ${orDash(p.Year)}\uFF5C${p.Status}\uFF5C${secs.length} \u8282\uFF5C\u6765\u6E90 ${orDash(p.Source)}` }),
    (0, import_jsx_runtime.jsx)("div", { style: card, children: (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 1, maxHeight: 420, overflowY: "auto" }, children: secs.map((s) => (0, import_jsx_runtime.jsx)("div", {
      style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "2px 6px", background: cur === s.ID ? "var(--dsw-alias-state-business-primary)" : "transparent", color: cur === s.ID ? "var(--dsw-alias-label-primary-inverted)" : "inherit" },
      onClick: () => openSection(s.ID),
      children: (0, import_jsx_runtime.jsx)(
        "span",
        { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `${"\u3000".repeat(Math.max(0, s.Level - 1))}[${s.ID}] ${s.Title}` }
      )
    }, s.ID)) }) }),
    read && (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600 }, children: [read.Section.Title, "\uFF08", read.Total, " \u5B57\uFF09"] }),
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)", marginBottom: 4 }, children: read.Section.TitlePath }),
      (0, import_jsx_runtime.jsx)("pre", { style: { margin: 0, fontSize: 12, whiteSpace: "pre-wrap", lineHeight: 1.55, maxHeight: 420, overflowY: "auto", fontFamily: "inherit" }, children: read.Text || "\uFF08\u672C\u8282\u6807\u9898\u4E0B\u6CA1\u6709\u6B63\u6587\uFF09" }),
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6, marginTop: 4 }, children: [
        read.HasMore && (0, import_jsx_runtime.jsx)(Btn, { onClick: () => openSection(cur, offset + (read.Text || "").length), children: "\u7EED\u8BFB" }),
        read.HasMore && (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)", alignSelf: "center" }, children: `\u5DF2\u8BFB\u5230\u7B2C ${offset + (read.Text || "").length} \u5B57 / \u5171 ${read.Total}` })
      ] })
    ] }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function SearchTab() {
  const [kw, setKw] = (0, import_react.useState)("");
  const [res, setRes] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const run = (q) => {
    api("/search?limit=20&query=" + encodeURIComponent(q ?? kw)).then((j) => {
      setRes(j.result);
      setErr("");
    }).catch((e) => setErr(String(e)));
  };
  (0, import_react.useEffect)(() => {
    run("");
  }, []);
  const hits = res ? res.hits || [] : [];
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("input", { style: input, placeholder: "\u641C\u65B9\u6848\u5E93\uFF08\u5173\u952E\u8BCD\u7A7A\u683C\u5206\u9694\u90FD\u9700\u51FA\u73B0\uFF1B\u7A7A=\u770B\u6E05\u5355\uFF09", value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter") run();
      } }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => run(), children: "\u641C" })
    ] }),
    res && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: `\u547D\u4E2D ${hits.length} \u6761${res.Total ? " / \u5171 " + res.Total : ""}${res.Note ? "\uFF5C" + res.Note : ""}` }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 4, maxHeight: 460, overflowY: "auto" }, children: hits.map((hh, i) => (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12.5, fontWeight: 600 }, children: [hh.ProposalTitle] }),
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: `L${hh.Level}\uFF5C${hh.TitlePath}\uFF5C${hh.Chars} \u5B57\uFF5Csection_id=${hh.SectionID}` }),
      (0, import_jsx_runtime.jsx)("pre", { style: { margin: 0, fontSize: 11.5, whiteSpace: "pre-wrap", color: "var(--dsw-alias-label-secondary)", fontFamily: "inherit" }, children: hh.Snippet })
    ] }, i)) }),
    res && hits.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u672A\u547D\u4E2D\u3002\u6362\u8BCD\uFF08\u4E24\u5B57\u4EE5\u4E0A\u4E13\u4E1A\u8BCD\u6700\u7A33\uFF09\u6216\u6E05\u7A7A\u770B\u6E05\u5355\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function LogTab() {
  const [entries, setEntries] = (0, import_react.useState)([]);
  const [err, setErr] = (0, import_react.useState)("");
  const load = () => api("/logs?limit=150").then((j) => {
    setEntries(j.entries || []);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    load();
  }, []);
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)", flex: 1 }, children: "\u65C1\u8F66\u8C03\u7528\u65E5\u5FD7\uFF08MCP + HTTP \u9762\uFF0C\u65B0\u2192\u65E7\uFF09" }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => load(), children: "\u5237\u65B0" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 2, maxHeight: 420, overflowY: "auto", fontSize: 11, fontFamily: "monospace" }, children: entries.map((e, i) => (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, borderTop: "1px solid var(--dsw-alias-border-l2)", paddingTop: 2 }, children: [
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", color: "var(--dsw-alias-label-tertiary)" }, children: (e.ts || "").slice(5, 22) }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 34, color: e.ok ? "var(--dsw-alias-label-tertiary)" : "var(--dsw-state-danger)" }, children: e.ok ? "\u2713" : "\u2717" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `${e.transport} ${e.tool}${e.action ? " \xB7 " + e.action : ""}` }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 56, textAlign: "right", color: "var(--dsw-alias-label-tertiary)" }, children: e.durMs + "ms" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--dsw-state-danger)" }, children: e.err || "" })
    ] }, i)) }),
    entries.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u6682\u65E0\u8BB0\u5F55\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function ProposalPanel() {
  const [tab, setTab] = (0, import_react.useState)("proposals");
  const [openName, setOpenName] = (0, import_react.useState)(null);
  const [proposals, setProposals] = (0, import_react.useState)([]);
  const [err, setErr] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (tab === "proposals" && openName === null) {
      api("/proposals").then((j) => {
        setProposals(j.proposals || []);
        setErr("");
      }).catch((e) => setErr(String(e)));
    }
  }, [tab, openName]);
  const tabBtn = (k, label) => (0, import_jsx_runtime.jsx)("button", {
    style: { ...btn, background: tab === k ? "var(--dsw-alias-state-business-primary)" : "var(--dsw-alias-bg-layer-2)", color: tab === k ? "var(--dsw-alias-label-primary-inverted)" : "var(--dsw-alias-label-primary)", border: "none" },
    onClick: () => {
      setTab(k);
      setOpenName(null);
    },
    children: label
  });
  return (0, import_jsx_runtime.jsxs)("div", {
    style: { height: "100%", width: "100%", padding: "18px 16px", overflowY: "auto", background: "var(--dsw-alias-bg-base)", color: "var(--dsw-alias-label-primary)", boxSizing: "border-box" },
    children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: "\u65B9\u6848\u5E93" }),
          tabBtn("proposals", "\u65B9\u6848"),
          tabBtn("search", "\u68C0\u7D22"),
          tabBtn("logs", "\u65E5\u5FD7")
        ] }),
        tab === "proposals" && openName !== null && (0, import_jsx_runtime.jsx)(ProposalDetail, { name: openName, onBack: () => setOpenName(null) }),
        tab === "proposals" && openName === null && (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u70B9\u5F00\u65B9\u6848\u770B\u6807\u9898\u6811\u4E0E\u6B63\u6587\uFF1B\u5F55\u5165\u8D70\u65B9\u6848\u677F\u5757\u4F1A\u8BDD\uFF08proposal_save\uFF0C\u6309\u6807\u9898\u5C42\u7EA7\uFF09\u3002" }),
          proposals.map((p) => (0, import_jsx_runtime.jsxs)("div", { style: { ...card, cursor: "pointer" }, onClick: () => setOpenName(p.Name), children: [
            (0, import_jsx_runtime.jsx)("strong", { children: p.Status === "\u5F55\u5165\u4E2D" ? "\u3014\u5F55\u5165\u4E2D\u3015" : "\u2713" }),
            (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: p.Title }),
            (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-label-tertiary)", fontSize: 11, flex: "none" }, children: `${orDash(p.ProjectType)} ${orDash(p.Year)} \xB7 ${p.Sections} \u8282` })
          ] }, p.Name)),
          proposals.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u65B9\u6848\u5E93\u4E3A\u7A7A\u2014\u2014\u5728\u65B9\u6848\u677F\u5757\u4F1A\u8BDD\u91CC\u7528 proposal_save \u5F55\u5165\u5386\u53F2\u65B9\u6848\u3002" })
        ] }),
        tab === "search" && (0, import_jsx_runtime.jsx)(SearchTab, {}),
        tab === "logs" && (0, import_jsx_runtime.jsx)(LogTab, {}),
        err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err }),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5143\u6570\u636E\u7F16\u8F91\u4E0E\u5220\u9664\u5728\u6B64\u786E\u8BA4\u5373\u751F\u6548\uFF08\u6BCF\u7B14\u843D\u8BC1\u636E\u5361\uFF0C\u65B9\u6848\u677F\u5757\u4F1A\u8BDD\u53EF\u7528 rollback \u56DE\u6EDA\uFF09\uFF1B\u6B63\u6587\u4FEE\u8BA2\u8D70\u4F1A\u8BDD\u5DE5\u5177 proposal_update\uFF1B\u6279\u91CF\u5F55\u5165\u8D70 proposal_save\u3002" })
      ] })
    ]
  });
}
function PanelIcon() {
  return (0, import_jsx_runtime.jsx)("svg", {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    children: [
      (0, import_jsx_runtime.jsx)("path", { d: "M7 3h8l4 4v14H7V3Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M15 3v4h4" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M10 12h6 M10 16h6" })
    ]
  });
}
var gateCtx = null;
var disposeDbTab = null;
function syncProposalDbTab(visible) {
  if (gateCtx === null) return;
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: "conversation.view", id: "proposal-db", order: 36, label: () => "\u65B9\u6848\u5E93" },
      ProposalPanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function ProposalTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== void 0 ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  });
  (0, import_react.useEffect)(() => {
    syncProposalDbTab(preset === "proposal");
  }, [preset]);
  return null;
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ProposalPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 41, label: "\u65B9\u6848" }, PanelIcon)
  );
  gateCtx = ctx;
  ctx.slots.inject(
    "conversation.session.header.actions",
    () => ctx.slots.register({ name: "conversation.session.header.actions", id: "proposal-db-gate", order: 901 }, ProposalTabGate)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_PROPOSAL_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
