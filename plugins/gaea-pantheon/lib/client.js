window.__ModuleLoader__.load({ id: 'gaea-pantheon', factory: (require) => {
  (window).__GAEA_PANTHEON__ = ((window).__GAEA_PANTHEON__ || 0) + 1;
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

// plugins/gaea-pantheon/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-pantheon";
var ROUTE = "/api/gaea-pantheon";
var STATUS_LABEL = {
  briefing: "\u5F85\u5F00\u8BAE",
  running: "\u8BAE\u4E8B\u4E2D",
  waiting_input: "\u7B49\u7528\u6237\u8F93\u5165",
  paused: "\u8F6E\u95F4\u505C\u8F66",
  completed: "\u5DF2\u6536\u53E3",
  cancelled: "\u5DF2\u53D6\u6D88",
  failed: "\u5931\u8D25"
};
var STATUS_HUE = {
  briefing: "var(--dsw-alias-label-secondary, #8a8f99)",
  running: "#3b82f6",
  waiting_input: "#f59e0b",
  paused: "#f59e0b",
  completed: "#22c55e",
  cancelled: "#8a8f99",
  failed: "#ef4444"
};
var SEAT_HUE = {
  codex: "#10b981",
  gaea: "#3b82f6",
  grok: "#a855f7",
  zcode: "#f59e0b",
  chairman: "#64748b",
  user: "#e11d48"
};
var ACT_LABEL = {
  claim: "\u4E3B\u5F20",
  challenge: "\u8D28\u7591",
  respond: "\u56DE\u5E94",
  revise: "\u4FEE\u6B63",
  reinforce: "\u8865\u5F3A",
  broaden: "\u62D3\u5BBD"
};
async function api(endpoint, payload = {}) {
  const res = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload })
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.ok !== true) {
    throw new Error(body && body.error && body.error.message || "HTTP " + res.status);
  }
  return body.value;
}
var fmtTime = (ts) => {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
async function startChairmanSession() {
  const fn = window.__gaeaPantheonStart;
  if (typeof fn === "function") await fn("\u4F17\u795E\u6BBF");
}
function Composer({ onDone, onCancel, seatRows }) {
  const [title, setTitle] = (0, import_react.useState)("");
  const [context, setContext] = (0, import_react.useState)("");
  const [successCriteria, setSuccessCriteria] = (0, import_react.useState)("");
  const [materials, setMaterials] = (0, import_react.useState)("");
  const [rounds, setRounds] = (0, import_react.useState)(4);
  const [seats, setSeats] = (0, import_react.useState)(["codex", "gaea", "grok", "zcode"]);
  const [mode, setMode] = (0, import_react.useState)("roundtable");
  const [path, setPath] = (0, import_react.useState)("independent");
  const [budgetMinutes, setBudgetMinutes] = (0, import_react.useState)(0);
  const [pauseEachRound, setPauseEachRound] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const toggleSeat = (id) => {
    setSeats((cur) => cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  };
  const selectStyle = {
    background: "transparent",
    color: "inherit",
    border: "1px solid var(--dsw-alias-border-l2, #333)",
    borderRadius: 8,
    padding: "4px 8px",
    fontSize: 12
  };
  const submit = async () => {
    if (!title.trim() || busy || seats.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const list = materials.split(/^\s*---\s*$/m).map((block) => block.trim()).filter(Boolean).map((block) => {
        const lines = block.split("\n");
        const head = /^名[:：]\s*(.+)$/.exec(lines[0] || "");
        return head ? { name: head[1].trim(), content: lines.slice(1).join("\n").trim() } : { name: "\u6750\u6599", content: block };
      });
      const out = await api("start", { title, context, successCriteria, materials: list, rounds, seats, mode, path, budgetMinutes, pauseEachRound });
      onDone(out.session.id);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u5F00\u8BAE\u9898" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: title, onChange: (event) => setTitle(event.target.value), placeholder: "\u8BAE\u9898\uFF08\u4E00\u53E5\u8BDD\uFF0C\u5FC5\u586B\uFF09" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: context, onChange: (event) => setContext(event.target.value), placeholder: "\u80CC\u666F\u4E0E\u7EA6\u675F\uFF08\u53EF\u9009\uFF0C\u591A\u884C\uFF09" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: successCriteria, onChange: (event) => setSuccessCriteria(event.target.value), placeholder: "\u6210\u529F\u6807\u51C6\uFF08\u53EF\u9009\uFF0C\u4E00\u884C\u4E00\u6761\u2014\u2014\u7EC8\u5C40\u9010\u6761\u6838\u5BF9\uFF09" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: materials, onChange: (event) => setMaterials(event.target.value), placeholder: "\u6750\u6599\uFF08\u53EF\u9009\uFF09\uFF1A\u591A\u5757\u7528\u4E00\u884C --- \u5206\u9694\uFF0C\u5757\u9996\u884C\u300C\u540D\uFF1Axxx\u300D\u4E3A\u6750\u6599\u540D" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u4E0A\u573A\u5E2D\u4F4D" }),
      seatRows.map((sr) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: { display: "flex", alignItems: "center", gap: 4, fontSize: 12, opacity: sr.available ? 1 : 0.55 }, title: sr.available ? sr.detail : sr.reason, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: seats.includes(sr.id), onChange: () => toggleSeat(sr.id) }),
        sr.name
      ] }, sr.id))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u5F62\u6001" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: mode, onChange: (e) => setMode(e.target.value), style: selectStyle, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "roundtable", children: "\u5706\u684C\u4F1A\u8BCA" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "inquiry", children: "\u5B9A\u5411\u8D28\u8BE2" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "redteam", children: "\u7EA2\u961F\u8BC4\u5BA1" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u8DEF\u5F84" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: path, onChange: (e) => setPath(e.target.value), style: selectStyle, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "independent", children: "\u72EC\u7ACB\u5F00\u573A" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "round_robin", children: "\u5706\u684C\u63A5\u529B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "blind", children: "\u4E92\u76F2\u9A73\u8BBA" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u8F6E\u6570" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          type: "number",
          min: 1,
          max: 20,
          value: rounds,
          onChange: (e) => setRounds(Math.min(Math.max(Number(e.target.value) || 4, 1), 20)),
          style: { width: 60, background: "transparent", color: "inherit", border: "1px solid var(--dsw-alias-border-l2, #333)", borderRadius: 8, padding: "4px 8px" }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u5899\u949F\u9884\u7B97(\u5206)" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          type: "number",
          min: 0,
          max: 720,
          value: budgetMinutes,
          onChange: (e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0))),
          style: { width: 60, background: "transparent", color: "inherit", border: "1px solid var(--dsw-alias-border-l2, #333)", borderRadius: 8, padding: "4px 8px" }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { style: { display: "flex", alignItems: "center", gap: 4, fontSize: 12 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: pauseEachRound, onChange: (e) => setPauseEachRound(e.target.checked) }),
        "\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF08\u51B3\u7B56\u95E8\uFF09"
      ] })
    ] }),
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { color: "#ef4444", fontSize: 12 }, children: error }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: submit, disabled: !title.trim() || seats.length === 0 || busy, children: busy ? "\u5EFA\u6863\u4E2D\u2026" : "\u5EFA\u6863\u5E76\u5524\u4E3B\u5E2D" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: onCancel, children: "\u53D6\u6D88" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6 }, children: "\u5EFA\u6863\u540E\u81EA\u52A8\u8D77\u4E00\u6761\u300C\u4F17\u795E\u6BBF\u300D\u9884\u8BBE\u4F1A\u8BDD\uFF08\u4E3B\u5E2D\u5F00\u573A\u81EA\u52A8\u53D6\u4EF6\u672C\u8BAE\u9898\u5E76\u5F00\u59CB\u7B2C 1 \u8F6E\u72EC\u7ACB\u5F00\u573A\uFF09\u3002" })
  ] });
}
function Roster({ seats }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, children: seats.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      title: s.available ? s.detail || s.model : s.reason || "\u4E0D\u53EF\u7528",
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 10px",
        borderRadius: 12,
        border: "1px solid var(--dsw-alias-border-l2, #333)",
        opacity: s.available ? 1 : 0.55
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "span",
          {
            style: {
              width: 10,
              height: 10,
              borderRadius: 999,
              background: s.available ? SEAT_HUE[s.id] || "#3b82f6" : "var(--dsw-alias-label-secondary, #8a8f99)",
              boxShadow: s.available ? `0 0 0 3px color-mix(in srgb, ${SEAT_HUE[s.id] || "#3b82f6"} 18%, transparent)` : "none"
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { lineHeight: 1.2 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600 }, children: [
            s.name,
            "\u5E2D"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, opacity: 0.7 }, children: s.available ? s.model : s.reason || "\u4E0D\u53EF\u7528" })
        ] })
      ]
    },
    s.id
  )) });
}
function ProtocolChips({ p }) {
  const chips = [];
  if (p.discussionAct) chips.push({ text: ACT_LABEL[p.discussionAct] || p.discussionAct + (p.targetContributionId ? " \u2192 " + p.targetContributionId : ""), hue: "#8b5cf6" });
  if (p.confidence) chips.push({ text: "\u7F6E\u4FE1\u5EA6 " + p.confidence, hue: p.confidence.startsWith("\u672A\u9A8C\u8BC1") ? "#f59e0b" : "#22c55e" });
  if (p.consensus) chips.push({ text: p.consensus === "yes" ? "\u5171\u8BC6\uFF1A\u4E00\u81F4" : "\u5171\u8BC6\uFF1A\u4ECD\u6709\u5206\u6B67", hue: p.consensus === "yes" ? "#22c55e" : "#f59e0b" });
  if (p.residual && !["\u65E0", "\u6CA1\u6709", "none", "no", "\u65E0\u5206\u6B67", "\u65E0\u5269\u4F59\u5206\u6B67"].includes(String(p.residual).trim())) chips.push({ text: "\u5269\u4F59\u5206\u6B67", hue: "#ef4444" });
  if (p.responseVerdict) chips.push({ text: "\u56DE\u5E94\uFF1A" + { accept: "\u63A5\u53D7", partial: "\u90E8\u5206\u63A5\u53D7", reject: "\u62D2\u7EDD" }[p.responseVerdict], hue: "#3b82f6" });
  if (chips.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }, children: chips.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
    fontSize: 11,
    padding: "2px 8px",
    borderRadius: 999,
    color: c.hue,
    border: `1px solid color-mix(in srgb, ${c.hue} 40%, transparent)`,
    background: `color-mix(in srgb, ${c.hue} 8%, transparent)`
  }, children: c.text }, i)) });
}
function ContributionCard({ c, live }) {
  const hue = SEAT_HUE[c.seatId] || "#64748b";
  const phaseLabel = c.phase === "moderation" ? "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A" : "\u8BA8\u8BBA";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: {
    border: "1px solid var(--dsw-alias-border-l2, #333)",
    borderRadius: 12,
    padding: "10px 12px",
    borderLeft: `3px solid ${hue}`
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, fontWeight: 600, color: hue }, children: c.seatName }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.6 }, children: [
        "\u7B2C ",
        c.round,
        " \u8F6E \xB7 ",
        phaseLabel,
        " \xB7 ",
        fmtTime(c.createdAt)
      ] }),
      c.usage && c.usage.inputTokens ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.45 }, children: [
        "tokens \u2191",
        c.usage.inputTokens ?? 0,
        " \u2193",
        c.usage.outputTokens ?? 0,
        c.usage.cacheReadTokens ? `\uFF08\u7F13\u5B58 ${c.usage.cacheReadTokens}\uFF09` : ""
      ] }) : null
    ] }),
    live ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, whiteSpace: "pre-wrap", opacity: 0.85, maxHeight: 160, overflow: "hidden" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, color: "#3b82f6" }, children: [
        "\u25CF \u53D1\u8A00\u4E2D\u2026",
        "\n"
      ] }),
      live.slice(-1600)
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { content: c.content, labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProtocolChips, { p: c.protocol }),
      c.protocol?.needsInput ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 6, fontSize: 12, color: "#f59e0b" }, children: [
        "NEEDS INPUT\uFF1A",
        c.protocol.needsInput.question
      ] }) : null
    ] })
  ] });
}
function SessionView({
  session,
  seats,
  onRefresh,
  onBack,
  onOpen
}) {
  const [answer, setAnswer] = (0, import_react.useState)("");
  const [note, setNote] = (0, import_react.useState)("");
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const seatName = (id) => seats.find((s) => s.id === id)?.name || (id === "chairman" ? "\u4E3B\u5E2D" : id);
  const act = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      onRefresh();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  const modeLabel = { roundtable: "\u5706\u684C\u4F1A\u8BCA", inquiry: "\u5B9A\u5411\u8D28\u8BE2", redteam: "\u7EA2\u961F\u8BC4\u5BA1" }[String(session.config.mode)] || "";
  const pathLabel = { round_robin: "\u5706\u684C\u63A5\u529B", independent: "\u72EC\u7ACB\u5F00\u573A", blind: "\u4E92\u76F2\u9A73\u8BBA" }[String(session.config.path)] || "";
  const budgetLabel = Number(session.config.budgetMinutes) > 0 ? String(session.config.budgetMinutes) : "";
  const exportJson = async () => {
    try {
      const out = await api("export", { id: session.id, format: "json" });
      const blob = new Blob([JSON.stringify(out.json, null, 2)], { type: "application/json;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = session.id + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  const releaseGate = async () => {
    await act(async () => {
      await api("note", { id: session.id, kind: "gate", text: "\u653E\u884C\uFF0C\u7EE7\u7EED\u4E0B\u4E00\u8F6E" });
      void startChairmanSession();
    });
  };
  const startFollowUp = async () => {
    await act(async () => {
      const out = await api("start", {
        title: "\u3010\u7EED\u8BAE\u3011" + session.title,
        context: "",
        successCriteria: session.brief.successCriteria || "",
        materials: session.brief.materials || [],
        rounds: session.config.rounds,
        seats: session.config.seats,
        mode: session.config.mode,
        path: session.config.path,
        budgetMinutes: session.config.budgetMinutes,
        pauseEachRound: Boolean(session.config.pauseEachRound),
        parentId: session.id
      });
      onOpen(out.session.id);
      await startChairmanSession();
    });
  };
  const exportMd = async () => {
    try {
      const out = await api("export", { id: session.id });
      const blob = new Blob([out.markdown], { type: "text/markdown;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = session.id + ".md";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  const openIssues = (session.issues || []).filter((i) => i.status === "open");
  const runningSeats = Object.keys(session.live || {});
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: onBack, children: "\u2190 \u8BAE\u9898\u5217\u8868" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
        fontSize: 12,
        padding: "2px 10px",
        borderRadius: 999,
        color: STATUS_HUE[session.status],
        border: `1px solid color-mix(in srgb, ${STATUS_HUE[session.status]} 40%, transparent)`
      }, children: STATUS_LABEL[session.status] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, opacity: 0.6 }, children: [
        session.id,
        " \xB7 \u8F6E\u6570\u4E0A\u9650 ",
        session.config.rounds,
        " \xB7 \u540D\u518C ",
        session.config.seats.map(seatName).join("/"),
        modeLabel ? ` \xB7 ${modeLabel}` : "",
        pathLabel ? ` \xB7 ${pathLabel}` : "",
        budgetLabel ? ` \xB7 \u9884\u7B97 ${budgetLabel} \u5206` : "",
        session.parentId ? ` \xB7 \u7EED\u8BAE\u81EA ${session.parentId}` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: exportMd, children: "\u5BFC\u51FA\u7EAA\u8981" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: exportJson, children: "\u5BFC\u51FA JSON" }),
      session.status === "completed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: startFollowUp, disabled: busy, children: "\u7EED\u8BAE\u65B0\u573A" }) : null,
      session.status === "completed" && !session.signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void act(async () => {
        await api("signoff", { id: session.id });
      }), disabled: busy, children: "\u7B7E\u6CE8\u672C\u5C0F\u7ED3" }) : null,
      ["running", "waiting_input", "briefing"].includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void act(async () => {
        await api("cancel", { id: session.id });
      }), disabled: busy, children: "\u7EC8\u6B62\u672C\u573A" }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void act(async () => {
        await api("remove", { id: session.id });
        onBack();
      }), disabled: busy, children: "\u5220\u9664" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { border: "1px solid var(--dsw-alias-border-l2, #333)", borderRadius: 12, padding: "10px 12px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600, marginBottom: 6 }, children: session.title }),
      session.brief.successCriteria ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.8, marginBottom: 4 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u6210\u529F\u6807\u51C6\uFF1A" }),
        session.brief.successCriteria
      ] }) : null,
      session.brief.context ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u80CC\u666F\uFF1A" }),
        session.brief.context
      ] }) : null,
      session.brief.materials?.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.6 }, children: [
        "\u6750\u6599 ",
        session.brief.materials.length,
        " \u5757"
      ] }) : null
    ] }),
    session.gatePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { border: "1px solid #f59e0b", borderRadius: 12, padding: "10px 12px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, fontWeight: 600, color: "#f59e0b", marginBottom: 6 }, children: "\u8F6E\u95F4\u51B3\u7B56\u95E8\u5F85\u653E\u884C\uFF08\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void releaseGate(), disabled: busy, children: "\u653E\u884C\u4E0B\u4E00\u8F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.6, alignSelf: "center" }, children: "\u653E\u884C\u540E\u81EA\u52A8\u5524\u8D77\u4E3B\u5E2D\u4F1A\u8BDD\u2014\u2014\u5728\u5176\u8F93\u5165\u6846\u53D1\u4EFB\u610F\u6D88\u606F\uFF08\u5982\u300C\u7EE7\u7EED\u300D\uFF09\u5373\u5F00\u4E0B\u4E00\u8F6E\u3002" })
      ] })
    ] }) : null,
    session.pendingQuestion ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { border: "1px solid #f59e0b", borderRadius: 12, padding: "10px 12px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600, color: "#f59e0b", marginBottom: 4 }, children: [
        session.pendingQuestion.seatName,
        " \u63D0\u95EE\uFF08\u5168\u573A\u5DF2\u505C\u8F66\u7B49\u56DE\u7B54\uFF09"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, marginBottom: 8 }, children: session.pendingQuestion.question }),
      session.pendingQuestion.default ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.7, marginBottom: 8 }, children: [
        "\u5EFA\u8BAE\u9ED8\u8BA4\uFF1A",
        session.pendingQuestion.default
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: answer, onChange: (event) => setAnswer(event.target.value), placeholder: "\u4F60\u7684\u56DE\u7B54\u2026" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            disabled: !answer.trim() || busy,
            onClick: () => void act(async () => {
              await api("note", { id: session.id, kind: "answer", text: answer });
              setAnswer("");
            }),
            children: "\u56DE\u7B54\u5E76\u7EE7\u7EED"
          }
        )
      ] })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8, alignItems: "flex-start" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { flex: 1 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: note, onChange: (event) => setNote(event.target.value), placeholder: "\u5411\u5168\u573A\u63D2\u8BDD\uFF08\u4E0B\u4E00\u8F6E\u5168\u4F53\u53EF\u89C1\u3001\u5FC5\u987B\u56DE\u5E94\uFF09\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Button,
        {
          disabled: !note.trim() || busy,
          onClick: () => void act(async () => {
            await api("note", { id: session.id, kind: "note", text: note });
            setNote("");
          }),
          children: "\u63D2\u8BDD"
        }
      )
    ] }),
    (session.issues || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { border: "1px solid var(--dsw-alias-border-l2, #333)", borderRadius: 12, padding: "10px 12px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 6 }, children: [
        "\u5206\u6B67\u53F0\u8D26\uFF08open ",
        openIssues.length,
        "/",
        session.issues.length,
        "\uFF09"
      ] }),
      session.issues.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, padding: "4px 0", borderTop: "1px solid var(--dsw-alias-border-l3, #222)" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: i.id }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.55 }, children: [
          " \xB7 \u7B2C ",
          i.round,
          " \u8F6E ",
          i.seatName || i.seatId,
          " \xB7 "
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: i.status === "open" ? "#f59e0b" : i.status === "dissent" ? "#a855f7" : "#22c55e" }, children: i.status === "open" ? "\u672A\u95ED\u5408" : i.status === "dissent" ? "\u4FDD\u7559\u5F02\u8BAE" : "\u5DF2\u95ED\u5408" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { opacity: 0.85 }, children: [
          i.summary,
          i.targetContributionId ? `\uFF08\u5BF9\u8C61 ${i.targetContributionId}\uFF09` : ""
        ] }),
        i.status === "open" && i.verification ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { opacity: 0.55 }, children: [
          "\u4E0B\u4E00\u6B65\u6838\u9A8C\uFF1A",
          i.verification
        ] }) : null
      ] }, i.id))
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
      runningSeats.map((sid) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        ContributionCard,
        {
          c: { id: "live", phase: "discussion", round: 0, seatId: sid, seatName: seatName(sid), content: "", protocol: {}, createdAt: Date.now() },
          live: session.live[sid]?.buffer || ""
        },
        "live-" + sid
      )),
      (session.contributions || []).length === 0 && runningSeats.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, opacity: 0.6 }, children: [
        "\u5F85\u5F00\u8BAE\uFF1A\u70B9\u4E0B\u9762\u6309\u94AE\u5524\u4E3B\u5E2D\u5F00\u573A\uFF08\u8D77\u4E00\u6761\u300C\u4F17\u795E\u6BBF\u300D\u9884\u8BBE\u4F1A\u8BDD\uFF0C\u4E3B\u5E2D\u81EA\u52A8\u53D6\u4EF6\u672C\u8BAE\u9898\u5F00\u59CB\u7B2C 1 \u8F6E\uFF09\uFF0C\u6216\u53BB\u300C\u4F17\u795E\u6BBF\u300D\u677F\u5757\u5F00\u65B0\u4F1A\u8BDD\u3002",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void startChairmanSession(), children: "\u5524\u4E3B\u5E2D\u5F00\u573A" }) })
      ] }) : null,
      (session.contributions || []).map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c }, c.id))
    ] }),
    session.verdict ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { border: "1px solid #22c55e", borderRadius: 12, padding: "10px 12px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600, color: "#22c55e", marginBottom: 6 }, children: [
        "\u7EC8\u5C40\u5C0F\u7ED3\uFF08Verdict\uFF09",
        session.signoff ? " \xB7 \u5DF2\u7B7E\u6CE8" : " \xB7 \u5F85\u7B7E\u6CE8"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { content: "```json\n" + JSON.stringify(session.verdict, null, 2) + "\n```", labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) }),
      session.signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.6, marginTop: 6 }, children: [
        "\u7B7E\u6CE8 ",
        fmtTime(session.signoff.at),
        " \xB7 SHA256 ",
        session.signoff.verdictSha256.slice(0, 16),
        "\u2026",
        session.signoff.note ? " \xB7 " + session.signoff.note : ""
      ] }) : null
    ] }) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { color: "#ef4444", fontSize: 12 }, children: error }) : null
  ] });
}
function PantheonPanel() {
  const [seats, setSeats] = (0, import_react.useState)([]);
  const [sessions, setSessions] = (0, import_react.useState)([]);
  const [selected, setSelected] = (0, import_react.useState)("");
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [composing, setComposing] = (0, import_react.useState)(false);
  const [refreshKey, setRefreshKey] = (0, import_react.useState)(0);
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  const selectedRef = (0, import_react.useRef)("");
  selectedRef.current = selected;
  const refresh = (0, import_react.useCallback)(() => setRefreshKey((k) => k + 1), []);
  (0, import_react.useEffect)(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const inv = await api("inventory");
        if (cancelled) return;
        setSeats(inv.seats);
        setSessions(inv.sessions);
        setPhase("ready");
        setError("");
        const want = selectedRef.current;
        if (want) {
          try {
            const d = await api("get", { id: want });
            if (!cancelled) setDetail(d.session);
          } catch {
            if (!cancelled) {
              setDetail(null);
              setSelected("");
            }
          }
        }
      } catch (e) {
        if (!cancelled) {
          setPhase("failed");
          setError(String(e.message || e));
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);
  const liveActive = sessions.some((s) => s.status === "running" || s.status === "waiting_input");
  (0, import_react.useEffect)(() => {
    if (!liveActive) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setRefreshKey((k) => k + 1);
    }, 1500);
    return () => clearInterval(timer);
  }, [liveActive]);
  const open = (0, import_react.useCallback)(async (id) => {
    setSelected(id);
    setDetail(null);
    setComposing(false);
    setRefreshKey((k) => k + 1);
  }, []);
  const startChairman = (0, import_react.useCallback)(async () => {
    try {
      await startChairmanSession();
    } catch {
    }
  }, []);
  const onStart = async (id) => {
    await startChairman();
    refresh();
    void open(id);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 12, height: "100%", padding: "14px 16px", overflow: "auto" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 17, fontWeight: 700 }, children: "\u4F17\u795E\u6BBF" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.6 }, children: "\u672C\u673A\u5F02\u6784\u56DB\u5E2D\u5706\u684C \xB7 \u8BAE\u4E8B\u53F0" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: refresh, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, {}) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Button, { onClick: () => {
        setComposing(true);
        setSelected("");
        setDetail(null);
      }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconPlusOutlineRegular, {}),
        " \u5F00\u8BAE\u9898"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Roster, { seats }),
    phase === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { color: "#ef4444", fontSize: 13 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, {}),
      " \u6570\u636E\u9762\u4E0D\u53EF\u7528\uFF1A",
      error
    ] }) : null,
    composing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Composer, { onDone: (id) => {
      setComposing(false);
      void onStart(id);
    }, onCancel: () => setComposing(false), seatRows: seats }) : null,
    detail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SessionView, { session: detail, seats, onRefresh: refresh, onBack: () => {
      setSelected("");
      setDetail(null);
    }, onOpen: (id) => void open(id) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
      sessions.length === 0 && phase === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, opacity: 0.6 }, children: "\u8FD8\u6CA1\u6709\u8BAE\u9898\u2014\u2014\u70B9\u53F3\u4E0A\u300C\u5F00\u8BAE\u9898\u300D\u7ACB\u4E00\u573A\u3002" }) : null,
      sessions.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "div",
        {
          onClick: () => void open(s.id),
          style: {
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px",
            borderRadius: 12,
            cursor: "pointer",
            border: "1px solid var(--dsw-alias-border-l2, #333)"
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { width: 8, height: 8, borderRadius: 999, background: STATUS_HUE[s.status], flexShrink: 0 } }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { minWidth: 0, flex: 1 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: s.title || s.id }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.6 }, children: [
                STATUS_LABEL[s.status],
                " \xB7 ",
                fmtTime(s.createdAt),
                " \xB7 \u53D1\u8A00 ",
                s.contributions,
                " \xB7 open \u53F0\u8D26 ",
                s.openIssues,
                s.hasVerdict ? " \xB7 \u5DF2\u51FA\u5C0F\u7ED3" : "",
                s.signedOff ? " \xB7 \u5DF2\u7B7E\u6CE8" : ""
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.5 }, children: s.id })
          ]
        },
        s.id
      ))
    ] })
  ] });
}
var gateCtx = null;
var disposeDbTab = null;
function syncPantheonTab(visible) {
  if (gateCtx === null) return;
  const ctx = gateCtx;
  if (visible && disposeDbTab === null && ctx?.slots) {
    disposeDbTab = ctx.slots.register(
      { name: "conversation.view", id: "pantheon-minutes", order: 39, label: () => "\u5706\u684C\u7EAA\u8981" },
      PantheonPanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function PantheonTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.(((state) => {
    const row = sessionId !== void 0 ? state.byId?.[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  }));
  (0, import_react.useEffect)(() => {
    syncPantheonTab(preset === "pantheon");
  }, [preset, sessionId]);
  return null;
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 3.4 3.6 8.2h16.8L12 3.4Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.4 8.2v2.4h13.2V8.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 10.6v6.2 M12 10.6v6.2 M17 10.6v6.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.6 16.8h14.8 M3.4 19.4h17.2" })
  ] });
}
function apply(ctx) {
  const c = ctx;
  if (!c?.slots) return;
  c.slots.inject("main", () => c.slots.register({ name: "main", key: PANEL_ID }, PantheonPanel));
  c.slots.inject(
    "sidebar.panellist",
    () => c.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 43, label: "\u4F17\u795E\u6BBF" }, PanelIcon)
  );
  gateCtx = ctx;
  window.__gaeaPantheonStart = async (label) => {
    const uw = c.get?.("uiWorkspace");
    if (!uw || typeof uw.createNamed !== "function" || typeof uw.openSession !== "function") throw new Error("uiWorkspace \u4E0D\u53EF\u7528\uFF08createNamed/openSession \u7F3A\u5E2D\uFF09");
    const items = uw.workspaces?.list?.getSnapshot?.()?.items || [];
    let assigned = [];
    try {
      const raw = JSON.parse(localStorage.getItem("gaea.board-workspaces.v1") || "{}");
      const src = raw && raw.assignments && typeof raw.assignments === "object" ? raw.assignments : {};
      for (const wid of Object.keys(src)) {
        const list = Array.isArray(src[wid]) ? src[wid] : [];
        if (list.includes(label)) assigned.push(wid);
      }
    } catch {
    }
    const target = items.find((w) => assigned.includes(w.workspaceId)) || items.find((w) => w.title === label) || items.find((w) => w.title === "default-workspace" || /default-workspace/i.test(w.path || "")) || items[0];
    const sid = await uw.createNamed({ workspaceId: target.workspaceId, agentPreset: "pantheon" });
    window.__gaeaPantheonLastSid = sid;
    window.dispatchEvent(new CustomEvent("gaea-open-session", { detail: { sessionId: sid } }));
  };
  c.slots.inject(
    "conversation.session.header.actions",
    () => c.slots.register({ name: "conversation.session.header.actions", id: "pantheon-db-gate", order: 904 }, PantheonTabGate)
  );
}
var inject = ["slots", "uiWorkspace"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_PANTHEON_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
