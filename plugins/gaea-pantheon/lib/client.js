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
  failed: "\u5931\u8D25",
  interrupted: "\u4E2D\u65AD"
};
var STATUS_HUE = {
  briefing: "var(--dsw-alias-label-secondary, #8a8f99)",
  running: "#3b82f6",
  waiting_input: "#f59e0b",
  paused: "#f59e0b",
  completed: "#22c55e",
  cancelled: "#8a8f99",
  failed: "#ef4444",
  interrupted: "#fb923c"
};
var SEAT_HUE = {
  codex: "#10b981",
  gaea: "#3b82f6",
  grok: "#a855f7",
  zcode: "#f59e0b",
  chairman: "#c7a56b",
  // 主席金——殿堂主题色（V4 众神殿金）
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
var ORIGIN_LABEL = {
  challenge: "\u5B9A\u5411\u8D28\u7591",
  residual: "\u5269\u4F59\u5206\u6B67",
  user: "\u7528\u6237\u63D2\u8BDD"
};
var ISSUE_STATUS_LABEL = {
  open: "\u672A\u95ED\u5408",
  resolved: "\u5DF2\u64A4\u56DE",
  dissent: "\u4FDD\u7559\u5F02\u8BAE"
};
var ISSUE_STATUS_HUE = {
  open: "#f59e0b",
  resolved: "#22c55e",
  dissent: "#a855f7"
};
var COVERAGE_LABEL = { addressed: "\u5DF2\u8986\u76D6", partial: "\u90E8\u5206\u8986\u76D6", unaddressed: "\u672A\u8986\u76D6" };
var COVERAGE_HUE = { addressed: "#22c55e", partial: "#f59e0b", unaddressed: "#ef4444" };
var OUTCOME_LABEL = { resolved: "\u5DF2\u95ED\u5408", retain: "\u4FDD\u7559", user_decision: "\u4EA4\u7528\u6237\u51B3\u7B56", needs_verification: "\u5F85\u6838\u9A8C" };
var CHAIR_DECISION_LABEL = {
  continue: "",
  completed: "\u4E3B\u5E2D\u5BA3\u5E03\u6536\u53E3",
  "needs-input": "\u4E3B\u5E2D\u8BF7\u6C42\u7528\u6237\u8F93\u5165",
  blocked: "\u4E3B\u5E2D\u5224\u5B9A\u963B\u585E"
};
var ALIGN_LABEL = { "on-track": "\u8BAE\u9898\u5BF9\u9F50", drift: "\u8BAE\u9898\u6F02\u79FB" };
var RECEIPT_HUE = {
  spoke: "#22c55e",
  silent: "#f59e0b",
  pending: "#8a8f99",
  failed: "#ef4444",
  skipped: "#8a8f99",
  unavailable: "#8a8f99"
};
var ACTIVE_STATUSES = ["briefing", "running", "waiting_input", "paused"];
var BORDER = "var(--dsw-alias-border-l2, #333)";
var BORDER_L3 = "var(--dsw-alias-border-l3, #222)";
var MUTED = "var(--dsw-alias-label-secondary, #8a8f99)";
var CARD = { border: `1px solid ${BORDER}`, borderRadius: 12, padding: "10px 12px", minWidth: 0 };
var selectStyle = {
  background: "transparent",
  color: "inherit",
  border: `1px solid ${BORDER}`,
  borderRadius: 8,
  padding: "4px 8px",
  fontSize: 12
};
var textareaStyle = (rows) => ({
  background: "transparent",
  color: "inherit",
  border: `1px solid ${BORDER}`,
  borderRadius: 8,
  padding: "6px 10px",
  fontSize: 13,
  lineHeight: 1.5,
  resize: "vertical",
  rows,
  width: "100%",
  fontFamily: "inherit"
});
var THEME_STYLE = `
.gp-root{
  --gp-gold:#c7a56b;
  --gp-gold-strong:color-mix(in srgb,#c7a56b 72%,var(--dsw-alias-label-primary,#1a1a1a));
  --gp-gold-soft:color-mix(in srgb,#c7a56b 16%,transparent);
  --gp-gold-faint:color-mix(in srgb,#c7a56b 6%,transparent);
  position:relative;
}
.gp-root::before{
  content:'';position:absolute;inset:0;pointer-events:none;border-radius:14px;z-index:0;
  background:
    radial-gradient(560px 320px at 88% -6%, color-mix(in srgb,#c7a56b 14%,transparent), transparent 70%),
    repeating-linear-gradient(0deg,transparent,transparent 87px,color-mix(in srgb,#c7a56b 5%,transparent) 87px,color-mix(in srgb,#c7a56b 5%,transparent) 88px),
    repeating-linear-gradient(90deg,transparent,transparent 87px,color-mix(in srgb,#c7a56b 5%,transparent) 87px,color-mix(in srgb,#c7a56b 5%,transparent) 88px);
  -webkit-mask-image:linear-gradient(to bottom,black,transparent 90%);mask-image:linear-gradient(to bottom,black,transparent 90%);
}
.gp-root>*{position:relative;z-index:1}
.gp-medal{
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;
  width:26px;height:26px;border-radius:999px;font-size:11px;font-weight:700;color:#fff;
  background:linear-gradient(135deg,var(--seat-hue,#64748b),color-mix(in srgb,var(--seat-hue,#64748b) 52%,#1a1a1a));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,#64748b) 28%,transparent);
  text-shadow:0 1px 2px color-mix(in srgb,black 35%,transparent);
}
.gp-medal.sm{width:21px;height:21px;font-size:10px}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,#3b82f6) 55%,transparent)}50%{box-shadow:0 0 0 8px color-mix(in srgb,var(--seat-hue,#3b82f6) 12%,transparent)}}
.gp-medal.live{animation:gp-breathe 1.6s ease-in-out infinite}
@keyframes gp-topo-dash{to{stroke-dashoffset:-24}}
.gp-topo-link-live{stroke-dasharray:7 5;animation:gp-topo-dash 1.2s linear infinite}
.gp-hub-gold{
  border:1px solid color-mix(in srgb,#c7a56b 55%,transparent);
  background:
    radial-gradient(180px 110px at 50% 0%, var(--gp-gold-soft), transparent 75%),
    color-mix(in srgb,#c7a56b 7%,transparent);
  box-shadow:0 0 0 4px var(--gp-gold-faint), 0 4px 18px color-mix(in srgb,#c7a56b 14%,transparent);
}
.gp-list-row{transition:border-color .2s,background .2s}
.gp-list-row:hover{border-color:color-mix(in srgb,#c7a56b 60%,transparent)!important;background:var(--gp-gold-faint)}
.gp-gold-word{
  background:linear-gradient(120deg,var(--gp-gold-strong),color-mix(in srgb,#c7a56b 45%,#fff 10%));
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
}
@media (prefers-reduced-motion:reduce){.gp-medal.live,.gp-topo-link-live{animation:none}}
`;
var MONOGRAM = { codex: "Co", gaea: "Ga", grok: "Gr", zcode: "Zc", chairman: "\u4E3B", user: "\u4F60" };
var monogramOf = (id) => MONOGRAM[id] || String(id[0] || "?").toUpperCase();
function SeatMedal({ seatId, size, live }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "span",
    {
      className: "gp-medal" + (size === "sm" ? " sm" : "") + (live ? " live" : ""),
      style: { "--seat-hue": SEAT_HUE[seatId] || "#64748b" },
      children: monogramOf(seatId)
    }
  );
}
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
  const year = d.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : d.getFullYear() + "/";
  return `${year}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
var fmtDur = (ms) => {
  const s = Math.max(0, Math.round(ms / 1e3));
  if (s < 90) return s + " \u79D2";
  return Math.floor(s / 60) + " \u5206 " + s % 60 + " \u79D2";
};
var fmtTokens = (n) => {
  if (n == null) return "\u2014";
  if (n >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, "") + " \u4E07";
  return String(n);
};
async function startChairmanSession() {
  const fn = window.__gaeaPantheonStart;
  if (typeof fn === "function") await fn("\u4F17\u795E\u6BBF");
}
var startChairmanQuiet = () => {
  startChairmanSession().catch(() => {
  });
};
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
  const [untilConsensus, setUntilConsensus] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const toggleSeat = (id, on) => {
    setSeats((cur) => on ? [.../* @__PURE__ */ new Set([...cur, id])] : cur.filter((x) => x !== id));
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
      const out = await api("start", { title, context, successCriteria, materials: list, rounds, seats, mode, path, budgetMinutes, pauseEachRound, untilConsensus });
      onDone(out.session.id);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-composer", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u5F00\u8BAE\u9898" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: title, onChange: (event) => setTitle(event.target.value), placeholder: "\u8BAE\u9898\uFF08\u4E00\u53E5\u8BDD\uFF0C\u5FC5\u586B\uFF09" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "textarea",
      {
        "data-testid": "gp-context",
        value: context,
        rows: 3,
        style: textareaStyle(3),
        onChange: (e) => setContext(e.target.value),
        placeholder: "\u80CC\u666F\u4E0E\u7EA6\u675F\uFF08\u53EF\u9009\uFF0C\u591A\u884C\uFF09"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "textarea",
      {
        value: successCriteria,
        rows: 3,
        style: textareaStyle(3),
        onChange: (e) => setSuccessCriteria(e.target.value),
        placeholder: "\u6210\u529F\u6807\u51C6\uFF08\u53EF\u9009\uFF0C\u4E00\u884C\u4E00\u6761\u2014\u2014\u7EC8\u5C40\u9010\u6761\u6838\u5BF9\u8986\u76D6\u7387\uFF09"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "textarea",
      {
        value: materials,
        rows: 5,
        style: textareaStyle(5),
        onChange: (e) => setMaterials(e.target.value),
        placeholder: "\u6750\u6599\uFF08\u53EF\u9009\uFF0C\u591A\u5757\uFF09\uFF1A\u5757\u4E4B\u95F4\u7528\u4E00\u884C --- \u5206\u9694\uFF0C\u5757\u9996\u884C\u300C\u540D\uFF1Axxx\u300D\u4E3A\u6750\u6599\u540D"
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.8 }, children: "\u4E0A\u573A\u5E2D\u4F4D" }),
      seatRows.map((sr) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Checkbox,
        {
          checked: seats.includes(sr.id),
          label: sr.name + "\u5E2D",
          title: sr.available ? sr.detail || sr.model : sr.reason || "\u4E0D\u53EF\u7528",
          onChange: (next) => toggleSeat(sr.id, next)
        },
        sr.id
      ))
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
          style: { width: 60, background: "transparent", color: "inherit", border: `1px solid ${BORDER}`, borderRadius: 8, padding: "4px 8px" }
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
          style: { width: 60, background: "transparent", color: "inherit", border: `1px solid ${BORDER}`, borderRadius: 8, padding: "4px 8px" }
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Checkbox, { checked: pauseEachRound, label: "\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF08\u51B3\u7B56\u95E8\uFF09", onChange: setPauseEachRound }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Checkbox, { checked: untilConsensus, label: "\u5171\u8BC6\u505C\u673A\uFF08\u5168\u5458\u4E00\u81F4\u4E14\u65E0\u5269\u4F59\u5206\u6B67\u624D\u6536\u53E3\uFF09", onChange: setUntilConsensus })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6 }, children: "\u5171\u8BC6\u505C\u673A\u5F00\u7740\u65F6\uFF1A\u672A\u8FBE\u4E00\u81F4\u524D\u4E3B\u5E2D\u6536\u53E3\u4F1A\u88AB\u62D2\uFF08\u9664\u975E\u6CA1\u6709\u65B0\u7684\u53EF\u6267\u884C\u6838\u9A8C\u52A8\u4F5C\u53EF\u505A\uFF09\uFF1B\u8F6E\u6B21\u7528\u5C3D\u540E\u6536\u53E3\u653E\u884C\u4F46\u5E26\u7F3A\u53E3\u8B66\u793A\u3001\u6807\u8BB0\u90E8\u5206\u5171\u8BC6\u3002" }),
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { color: "#ef4444", fontSize: 12 }, children: error }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: submit, disabled: !title.trim() || seats.length === 0 || busy, children: busy ? "\u5EFA\u6863\u4E2D\u2026" : "\u5EFA\u6863\u5E76\u5524\u4E3B\u5E2D" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: onCancel, children: "\u53D6\u6D88" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6 }, children: "\u5EFA\u6863\u540E\u81EA\u52A8\u8D77\u4E00\u6761\u300C\u4F17\u795E\u6BBF\u300D\u9884\u8BBE\u4F1A\u8BDD\uFF08\u4E3B\u5E2D\u5F00\u573A\u81EA\u52A8\u53D6\u4EF6\u672C\u8BAE\u9898\u5E76\u5F00\u59CB\u7B2C 1 \u8F6E\u72EC\u7ACB\u5F00\u573A\uFF09\u3002" })
  ] });
}
function Roster({ seats }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" }, "data-testid": "gp-roster", children: seats.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      "data-testid": "gp-seat",
      title: s.available ? s.detail || s.model : s.reason || "\u4E0D\u53EF\u7528",
      style: {
        display: "flex",
        alignItems: "center",
        gap: 9,
        padding: "7px 12px",
        borderRadius: 12,
        border: `1px solid ${s.available ? "color-mix(in srgb, " + (SEAT_HUE[s.id] || "#3b82f6") + " 28%, " + BORDER + ")" : BORDER}`,
        background: s.available ? `color-mix(in srgb, ${SEAT_HUE[s.id] || "#3b82f6"} 4%, transparent)` : void 0,
        opacity: s.available ? 1 : 0.55
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: s.id }),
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
function ChairExtras({ c, seatName }) {
  const decisionLabel = c.chairDecision ? CHAIR_DECISION_LABEL[c.chairDecision.status] : "";
  if (!(c.chairAssignments || []).length && !c.chairAlignment && !decisionLabel) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 8, borderTop: `1px dashed ${BORDER_L3}`, paddingTop: 6, display: "flex", flexDirection: "column", gap: 4 }, children: [
    c.chairAlignment ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
        fontSize: 11,
        padding: "2px 8px",
        borderRadius: 999,
        marginRight: 6,
        color: c.chairAlignment === "drift" ? "#ef4444" : "#22c55e",
        border: `1px solid color-mix(in srgb, ${c.chairAlignment === "drift" ? "#ef4444" : "#22c55e"} 40%, transparent)`
      }, children: ALIGN_LABEL[c.chairAlignment] || c.chairAlignment }),
      c.chairDriftNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { opacity: 0.75 }, children: c.chairDriftNote }) : null
    ] }) : null,
    (c.chairAssignments || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.6, fontWeight: 600, marginRight: 6 }, children: "\u4E3B\u5E2D\u6D3E\u5DE5" }),
      c.chairAssignments.map((a, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { paddingLeft: 10 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: SEAT_HUE[a.agentId] || "#64748b", fontWeight: 600 }, children: seatName(a.agentId) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.85 }, children: [
          " \u2014\u2014 ",
          a.instruction
        ] })
      ] }, i))
    ] }) : null,
    decisionLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, color: "#f59e0b" }, children: [
      "\u4E3B\u5E2D\u7EC8\u5C40\u4FE1\u53F7\uFF1A",
      decisionLabel,
      c.chairDecision?.detail ? " \u2014\u2014 " + c.chairDecision.detail : ""
    ] }) : null
  ] });
}
function ContributionCard({ c, live, seatName }) {
  const hue = SEAT_HUE[c.seatId] || "#64748b";
  const phaseLabel = c.phase === "moderation" ? "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A" : "\u8BA8\u8BBA";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderLeft: `3px solid ${hue}` }, "data-testid": "gp-contribution", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: c.seatId, size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, fontWeight: 600, color: hue }, children: c.seatName }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.6 }, children: [
        "\u7B2C ",
        c.round,
        " \u8F6E \xB7 ",
        phaseLabel,
        " \xB7 ",
        fmtTime(c.createdAt)
      ] }),
      c.usage && (c.usage.inputTokens || c.usage.outputTokens) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.45 }, children: [
        "tokens \u2191",
        fmtTokens(c.usage.inputTokens),
        " \u2193",
        fmtTokens(c.usage.outputTokens),
        c.usage.cacheReadTokens ? `\uFF08\u7F13\u5B58 ${fmtTokens(c.usage.cacheReadTokens)}\uFF09` : "",
        c.durationMs ? ` \xB7 ${fmtDur(c.durationMs)}` : ""
      ] }) : c.durationMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.45 }, children: [
        "\u7528\u65F6 ",
        fmtDur(c.durationMs)
      ] }) : null,
      c.archiveFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.4 }, title: c.archiveFile, children: "\u5168\u6587\u5DF2\u5F52\u6863" }) : null
    ] }),
    live ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, whiteSpace: "pre-wrap", opacity: 0.85, maxHeight: 160, overflow: "hidden" }, "data-testid": "gp-live-buffer", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, color: "#3b82f6" }, children: [
        "\u25CF \u53D1\u8A00\u4E2D\u2026",
        "\n"
      ] }),
      live.slice(-1600)
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { text: c.content, labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProtocolChips, { p: c.protocol }),
      c.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 6, fontSize: 12, color: "#ef4444" }, children: [
        "\u6267\u884C\u5F02\u5E38\uFF1A",
        c.error
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChairExtras, { c, seatName }),
      c.protocol?.needsInput ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 6, fontSize: 12, color: "#f59e0b" }, children: [
        "NEEDS INPUT\uFF1A",
        c.protocol.needsInput.question
      ] }) : null
    ] })
  ] });
}
function UserNoteCard({ n, seatName }) {
  const head = n.kind === "answer" ? "\u4F60\uFF08\u56DE\u7B54\u63D0\u95EE\uFF09" : n.kind === "ask" ? `\u4F60\u70B9\u540D\u95EE ${n.targetSeat ? seatName(n.targetSeat) : "\u5168\u573A"}` : n.kind === "gate" ? "\u4F60\uFF08\u653E\u884C\u51B3\u7B56\u95E8\uFF09" : "\u4F60\uFF08\u63D2\u8BDD\uFF09";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderLeft: "3px solid " + SEAT_HUE.user }, "data-testid": "gp-user-note", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, marginBottom: 4 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600, color: SEAT_HUE.user }, children: head }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.6 }, children: [
        " \xB7 ",
        fmtTime(n.createdAt),
        n.deliveredRound ? ` \xB7 \u7B2C ${n.deliveredRound} \u8F6E\u9001\u8FBE` : ""
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, whiteSpace: "pre-wrap" }, children: n.text })
  ] });
}
function PhaseTrack({ session }) {
  const cs = session.contributions || [];
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0);
  const hasOpening = cs.some((c) => c.phase === "opening");
  const done = session.status === "completed";
  const pct = done ? 100 : Math.min(100, Math.round(maxRound / Math.max(1, session.config.rounds) * 100));
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 12, flexWrap: "wrap" }, "data-testid": "gp-phase", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { opacity: 0.6 }, children: "\u8BAE\u7A0B" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
      fontSize: 11,
      padding: "2px 8px",
      borderRadius: 999,
      color: hasOpening ? "#22c55e" : MUTED,
      border: `1px solid color-mix(in srgb, ${hasOpening ? "#22c55e" : MUTED} 40%, transparent)`
    }, children: hasOpening ? "\u5F00\u573A \u2713" : "\u5F00\u573A" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { flex: 1, minWidth: 120, height: 6, borderRadius: 999, background: "color-mix(in srgb, currentColor 10%, transparent)", overflow: "hidden" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { width: pct + "%", height: "100%", background: done ? "#22c55e" : "#3b82f6", borderRadius: 999 } }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { opacity: 0.7 }, children: done ? "\u5DF2\u6536\u53E3" : maxRound > 0 ? `\u8BA8\u8BBA ${maxRound}/${session.config.rounds} \u8F6E` : `\u8F6E\u6570\u4E0A\u9650 ${session.config.rounds}` })
  ] });
}
function StopBanner({ stop, session }) {
  if (!stop || !ACTIVE_STATUSES.includes(session.status)) return null;
  const idleMs = Date.now() - (session.updatedAt || session.createdAt);
  const stale = session.status === "running" && idleMs > 12e4;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderColor: "#f59e0b" }, "data-testid": "gp-stop", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600, color: "#f59e0b" }, children: "\u505C\u673A\u4FE1\u53F7" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.7 }, children: stop.untilConsensus ? "\u5171\u8BC6\u505C\u673A" : "\u8F6E\u6B21\u9884\u7B97" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: stop.consensusReached ? `\u7B2C ${stop.round} \u8F6E\u5168\u5458\u5171\u8BC6\u8FBE\u6210` : `\u7B2C ${stop.round} \u8F6E\u672A\u8FBE\u5168\u5458\u4E00\u81F4` }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { opacity: 0.8 }, children: stop.didRemaining > 0 ? `\u5269\u4F59\u53EF\u6267\u884C\u6838\u9A8C ${stop.didRemaining} \u9879\uFF08${(stop.didLabels || []).join("\u3001")}\uFF09` : "\u65E0\u672A\u6D88\u8D39\u7684\u6838\u9A8C\u52A8\u4F5C" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.7, marginTop: 4 }, children: stop.hint }),
    stale ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, color: "#f59e0b", marginTop: 4 }, "data-testid": "gp-stale", children: [
      "\u5DF2 ",
      Math.round(idleMs / 1e3),
      " \u79D2\u65E0\u65B0\u52A8\u9759\uFF08\u6700\u540E\u52A8\u9759 ",
      fmtTime(session.updatedAt || session.createdAt),
      "\uFF09\u2014\u2014\u5E2D\u4F4D\u53EF\u80FD\u4ECD\u5728\u957F\u8F93\u51FA\uFF0C\u4E5F\u53EF\u80FD\u5DF2\u9759\u9ED8\u5361\u4F4F\uFF1B\u6D3B\u6027\u672A\u77E5\uFF0C\u4E0D\u66FF\u8FDB\u7A0B\u62C5\u4FDD\u3002"
    ] }) : null
  ] });
}
function LedgerItem({ i }) {
  const hue = ISSUE_STATUS_HUE[i.status] || MUTED;
  const auditRows = [
    { k: "\u4F9D\u636E", v: i.evidence || (i.status === "resolved" ? i.resolutionEvidence : "") },
    { k: "\u7FFB\u8F6C\u6761\u4EF6", v: i.flipCondition },
    { k: "\u4E0B\u4E00\u6B65\u6838\u9A8C", v: i.verification },
    { k: "\u5904\u7F6E", v: i.disposition },
    { k: "\u56DE\u5E94\u7ED3\u8BBA", v: i.responseVerdict ? { accept: "\u63A5\u53D7", partial: "\u90E8\u5206\u63A5\u53D7", reject: "\u62D2\u7EDD" }[i.responseVerdict] || i.responseVerdict : "" },
    { k: "\u56DE\u5E94\u4F9D\u636E", v: i.responseEvidence },
    { k: "\u5BF9\u8C61", v: i.targetContributionId },
    { k: "\u547D\u9898", v: i.challengedClaim },
    { k: "\u4E3B\u5F20\u65B9", v: (i.claimSeatNames || []).join("\u3001") },
    { k: "\u5F02\u8BAE\u65B9", v: (i.dissentSeatNames || []).join("\u3001") || i.seatName },
    { k: "\u6700\u540E\u51FA\u73B0", v: i.lastSeenIn ? "\u7B2C " + i.lastSeenIn + " \u8F6E" : "" }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { padding: "8px 0", borderTop: `1px solid ${BORDER_L3}` }, "data-testid": "gp-issue", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: i.id }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
        fontSize: 11,
        padding: "1px 8px",
        borderRadius: 999,
        color: hue,
        border: `1px solid color-mix(in srgb, ${hue} 40%, transparent)`
      }, children: ISSUE_STATUS_LABEL[i.status] || i.status }),
      i.blocking && i.status === "open" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "danger", children: "\u963B\u585E" }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.55 }, children: [
        "\u7B2C ",
        i.round,
        " \u8F6E \xB7 ",
        i.seatName || i.seatId,
        i.origin && ORIGIN_LABEL[i.origin] ? ` \xB7 ${ORIGIN_LABEL[i.origin]}` : ""
      ] }),
      i.status === "resolved" && i.resolvedIn ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.45 }, children: [
        "\u7B2C ",
        i.resolvedIn,
        " \u8F6E\u95ED\u5408"
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, opacity: 0.9, marginTop: 4 }, children: [
      i.summary,
      i.targetContributionId ? `\uFF08\u5BF9\u8C61 ${i.targetContributionId}\uFF09` : ""
    ] }),
    i.status === "open" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { marginTop: 4 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { style: { fontSize: 11, opacity: 0.6, cursor: "pointer" }, children: "\u5BA1\u8BA1\u5B57\u6BB5" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("table", { style: { fontSize: 12, marginTop: 4, borderCollapse: "collapse", width: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: auditRows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "2px 8px 2px 0", opacity: 0.55, whiteSpace: "nowrap", verticalAlign: "top" }, children: r.k }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "2px 0", opacity: r.v ? 0.85 : 0.4 }, children: r.v ? String(r.v) : "\u672A\u63D0\u4F9B\uFF0C\u4E0B\u4E00\u8F6E\u9700\u8865\u9F50" })
      ] }, r.k)) }) })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6, marginTop: 2 }, children: i.status === "resolved" ? "\u5DF2\u95ED\u5408" + (i.resolutionEvidence ? "\uFF1A" + i.resolutionEvidence : "") : "\u4FDD\u7559\u5F02\u8BAE\u2014\u2014\u6536\u53E3\u4E0D\u7B49\u4E8E\u6D88\u706D\u5206\u6B67" })
  ] });
}
function ChairReceiptsCard({ receipts, seatName }) {
  if (!receipts.length) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: CARD, "data-testid": "gp-receipts", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 }, children: "\u4E3B\u5E2D\u6D3E\u5DE5\u56DE\u6267\uFF08\u6700\u8FD1\u4E24\u8F6E\uFF09" }),
    receipts.map((r, idx) => {
      const hue = RECEIPT_HUE[r.status] || MUTED;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, padding: "4px 0", borderTop: `1px solid ${BORDER_L3}` }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.55 }, children: [
          "\u7B2C ",
          r.round,
          " \u8F6E"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { color: SEAT_HUE[r.seatId] || "#64748b", fontWeight: 600 }, children: [
          " ",
          seatName(r.seatId)
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.85 }, children: [
          " \u2014\u2014 ",
          r.instruction
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { marginLeft: 8, fontSize: 11, color: hue }, children: r.statusLabel || r.status })
      ] }, idx);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, opacity: 0.5, marginTop: 4 }, children: "\u56DE\u6267\u53EA\u8BC1\u660E\u300C\u53D1\u8A00\u8FC7\u300D\uFF0C\u4E0D\u8BC1\u660E\u6307\u4EE4\u88AB\u6267\u884C\u2014\u2014\u5B8C\u6210\u60C5\u51B5\u4EE5\u53D1\u8A00\u5185\u5BB9\u4E3A\u51C6\u3002" })
  ] });
}
function SeatWall({ session, seats, seatName, onSeat }) {
  const cs = session.contributions || [];
  const ids = [.../* @__PURE__ */ new Set([...session.config.seats || [], "chairman", ...cs.map((c) => c.seatId)])];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, "data-testid": "gp-seatwall", children: ids.map((sid) => {
    const own = cs.filter((c) => c.seatId === sid);
    const tokens = own.reduce(
      (acc, c) => ({
        in: acc.in + (c.usage?.inputTokens || 0),
        out: acc.out + (c.usage?.outputTokens || 0),
        cache: acc.cache + (c.usage?.cacheReadTokens || 0),
        steps: acc.steps + (c.usage?.steps || 0),
        ms: acc.ms + (c.durationMs || 0)
      }),
      { in: 0, out: 0, cache: 0, steps: 0, ms: 0 }
    );
    const reported = own.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens));
    const latest = own.length ? own[own.length - 1] : null;
    const hue = SEAT_HUE[sid] || "#64748b";
    const row = seats.find((s) => s.id === sid);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderLeft: `3px solid ${hue}` }, "data-testid": "gp-seatcard", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "div",
        {
          onClick: () => onSeat(sid),
          title: "\u70B9\u5F00\u5E2D\u4F4D\u8BE6\u60C5",
          style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", cursor: "pointer" },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: row ? row.available ? "done" : "error" : "idle", size: 7 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, fontWeight: 600, color: hue }, children: seatName(sid) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.6 }, children: sid === "chairman" ? "\u4E3B\u6301 \xB7 \u8F6E\u95F4\u5C0F\u7ED3\u4E0E\u6D3E\u5DE5" : row ? row.model : "\u5E2D" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.7 }, children: [
              "\u53D1\u8A00 ",
              own.length,
              reported ? ` \xB7 tokens \u2191${fmtTokens(tokens.in)} \u2193${fmtTokens(tokens.out)}${tokens.cache ? `\uFF08\u7F13\u5B58 ${fmtTokens(tokens.cache)}\uFF09` : ""}` : " \xB7 tokens \u2014\uFF08\u672A\u4E0A\u62A5\uFF09",
              tokens.ms ? ` \xB7 \u7D2F\u8BA1 ${fmtDur(tokens.ms)}` : ""
            ] })
          ]
        }
      ),
      latest ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.75, marginTop: 6, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }, children: latest.content.split("\n").slice(0, 4).join(" ").slice(0, 200) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.5, marginTop: 6 }, children: sid === "chairman" ? "\u8FD8\u6CA1\u6709\u8F6E\u95F4\u5C0F\u7ED3" : "\u672C\u5E2D\u8FD8\u6CA1\u6709\u53D1\u8A00" }),
      own.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { marginTop: 6 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { style: { fontSize: 11, opacity: 0.6, cursor: "pointer" }, children: [
          "\u5168\u90E8\u53D1\u8A00\uFF08",
          own.length,
          "\uFF09"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }, children: own.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c, seatName }, c.id)) })
      ] }) : null
    ] }, sid);
  }) });
}
function TopologyView({ session, seats, seatName, onSeat }) {
  const cs = session.contributions || [];
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0);
  const openIssues = (session.issues || []).filter((i) => i.status === "open").length;
  const liveSeats = Object.keys(session.live || {});
  const seatIds = [.../* @__PURE__ */ new Set([...session.config.seats || [], ...cs.map((c) => c.seatId)])].filter((id) => id !== "chairman");
  const lastOf = (sid) => {
    const own = cs.filter((c) => c.seatId === sid);
    return own.length ? own[own.length - 1] : null;
  };
  const usageOf = (sid) => cs.filter((c) => c.seatId === sid).reduce(
    (a, c) => ({ out: a.out + (c.usage?.outputTokens || 0) }),
    { out: 0 }
  ).out;
  const maxOut = Math.max(1, ...seatIds.map(usageOf));
  const modCount = cs.filter((c) => c.phase === "moderation").length;
  const modLive = cs.length > 0 && cs[cs.length - 1].phase === "moderation";
  const hubLive = liveSeats.length > 0;
  const n = Math.max(seatIds.length, 1);
  const posOf = (i) => {
    const a = (90 + 180 / n + i * 360 / n) * (Math.PI / 180);
    return { x: 50 + 41 * Math.cos(a), y: 50 + 37 * Math.sin(a) };
  };
  const nodeBox = (sid, i) => {
    const hue = SEAT_HUE[sid] || "#64748b";
    const live = liveSeats.includes(sid);
    const pos = i === null ? { x: 50, y: 8 } : posOf(i);
    const last = lastOf(sid);
    const out = usageOf(sid);
    const row = seats.find((s) => s.id === sid);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        "data-testid": "gp-topo-node",
        onClick: () => onSeat(sid),
        title: "\u70B9\u5F00\u5E2D\u4F4D\u8BE6\u60C5",
        style: {
          position: "absolute",
          left: pos.x + "%",
          top: pos.y + "%",
          transform: "translate(-50%,-50%)",
          width: 158,
          cursor: "pointer",
          ...CARD,
          borderLeft: `3px solid ${hue}`,
          background: `color-mix(in srgb, ${hue} 4%, var(--dsw-alias-surface-l1, Canvas))`,
          boxShadow: live ? `0 0 0 2px color-mix(in srgb, ${hue} 50%, transparent), 0 4px 16px color-mix(in srgb, ${hue} 18%, transparent)` : void 0,
          opacity: row && !row.available && !last ? 0.6 : 1
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 6 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: sid, size: "sm", live }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, fontWeight: 600, color: hue }, children: seatName(sid) }),
            live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 10, color: "#3b82f6" }, children: "\u25CF \u5728\u64AD" }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 10, opacity: 0.6, marginTop: 2 }, children: [
            "\u89C2\u70B9 ",
            cs.filter((c) => c.seatId === sid).length,
            sid !== "chairman" && out > 0 ? ` \xB7 \u2193${fmtTokens(out)}` : ""
          ] }),
          sid !== "chairman" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { height: 4, borderRadius: 999, background: "color-mix(in srgb, currentColor 8%, transparent)", marginTop: 4, overflow: "hidden" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { width: Math.round(out / maxOut * 100) + "%", height: "100%", background: hue } }) }) : null,
          last ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 10, opacity: 0.55, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: last.content.split("\n")[0].slice(0, 46) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 10, opacity: 0.4, marginTop: 4 }, children: sid === "chairman" ? "\u8FD8\u6CA1\u6709\u8F6E\u95F4\u5C0F\u7ED3" : "\u8FD8\u6CA1\u6709\u53D1\u8A00" })
        ]
      },
      sid
    );
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      style: {
        position: "relative",
        height: 460,
        border: `1px solid ${BORDER}`,
        borderRadius: 14,
        overflow: "hidden",
        background: "radial-gradient(460px 260px at 50% 44%, var(--gp-gold-faint), transparent 72%)"
      },
      "data-testid": "gp-panel-map",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", style: { position: "absolute", inset: 0, width: "100%", height: "100%" }, "aria-hidden": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "50", y1: "8", x2: "50", y2: "50", stroke: "#c7a56b", strokeWidth: modLive ? 1.8 : 1, strokeOpacity: modLive ? 0.95 : 0.4, strokeDasharray: "3 3", vectorEffect: "non-scaling-stroke" }),
          seatIds.map((sid, i) => {
            const p = posOf(i);
            const live = liveSeats.includes(sid);
            const hue = SEAT_HUE[sid] || "#64748b";
            const mx = (50 + p.x) / 2 + (p.y - 50) / 7;
            const my = (50 + p.y) / 2 - (p.x - 50) / 7;
            return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "path",
              {
                d: `M 50 50 Q ${mx} ${my} ${p.x} ${p.y}`,
                fill: "none",
                stroke: hue,
                strokeWidth: live ? 2 : 1.3,
                strokeOpacity: live ? 0.95 : 0.45,
                className: live ? "gp-topo-link-live" : void 0,
                vectorEffect: "non-scaling-stroke"
              },
              sid
            );
          })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "div",
          {
            "data-testid": "gp-topo-hub",
            className: "gp-hub-gold",
            style: {
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%,-50%)",
              width: 192,
              padding: "10px 14px 11px",
              borderRadius: 14,
              textAlign: "center",
              border: hubLive ? "1px solid #3b82f6" : void 0
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--gp-gold-strong)", display: "inline-flex" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 13, fontWeight: 700, color: "var(--gp-gold-strong)" }, children: "\u5171\u4EAB\u8BA8\u8BBA" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.75, marginTop: 3 }, children: [
                "\u7B2C ",
                maxRound,
                " \u8F6E \xB7 \u53D1\u8A00 ",
                cs.length
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.75 }, children: [
                "open \u53F0\u8D26 ",
                openIssues,
                liveSeats.length ? ` \xB7 ${liveSeats.length} \u5E2D\u5728\u64AD` : ""
              ] })
            ]
          }
        ),
        nodeBox("chairman", null),
        seatIds.map((sid, i) => nodeBox(sid, i))
      ]
    }
  );
}
function SeatDetailDrawer({ session, seatId, seats, seatName, onClose }) {
  const [tab, setTab] = (0, import_react.useState)("views");
  const [q, setQ] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const cs = (session.contributions || []).filter((c) => c.seatId === seatId);
  const rounds = [...new Set(cs.map((c) => c.round))].sort((a, b) => a - b);
  const totals = cs.reduce(
    (a, c) => ({
      in: a.in + (c.usage?.inputTokens || 0),
      out: a.out + (c.usage?.outputTokens || 0),
      cache: a.cache + (c.usage?.cacheReadTokens || 0),
      steps: a.steps + (c.usage?.steps || 0),
      ms: a.ms + (c.durationMs || 0)
    }),
    { in: 0, out: 0, cache: 0, steps: 0, ms: 0 }
  );
  const reported = cs.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens));
  const maxRoundOut = Math.max(1, ...rounds.map((r) => cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0)));
  const row = seats.find((s) => s.id === seatId);
  const filtered = q.trim() ? cs.filter((c) => c.content.includes(q.trim())) : cs;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      style: {
        position: "fixed",
        top: 76,
        right: 18,
        bottom: 18,
        width: 460,
        maxWidth: "94vw",
        zIndex: 60,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        ...CARD,
        padding: 14,
        background: "var(--dsw-alias-surface-l1, Canvas)",
        boxShadow: "0 8px 32px color-mix(in srgb, black 22%, transparent)"
      },
      "data-testid": "gp-drawer",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 15, fontWeight: 700, color: SEAT_HUE[seatId] || "#64748b" }, children: seatName(seatId) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, opacity: 0.6 }, children: seatId === "chairman" ? "\u4E3B\u6301 \xB7 \u8F6E\u95F4\u5C0F\u7ED3\u4E0E\u6D3E\u5DE5" : row ? row.model : "\u5E2D" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 11, opacity: 0.6 }, children: [
            "\u53D1\u8A00 ",
            cs.length
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: onClose, "data-testid": "gp-drawer-close", "aria-label": "\u5173\u95ED\u5E2D\u4F4D\u8BE6\u60C5", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineMedium, {}) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.SegmentedTabs,
          {
            label: "\u5E2D\u4F4D\u8BE6\u60C5\u89C6\u56FE",
            value: tab,
            onChange: (id) => setTab(id),
            items: [
              { value: "views", id: "gp-dtab-views", panelId: "gp-dpanel-views", label: "\u89C2\u70B9" },
              { value: "track", id: "gp-dtab-track", panelId: "gp-dpanel-track", label: "\u8F68\u8FF9" },
              { value: "ctx", id: "gp-dtab-ctx", panelId: "gp-dpanel-ctx", label: "\u4E0A\u4E0B\u6587" }
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { flex: 1, overflow: "auto", display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }, children: [
          tab === "views" ? cs.length ? cs.slice().reverse().map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c, seatName }, c.id)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.5 }, children: "\u672C\u5E2D\u8FD8\u6CA1\u6709\u53D1\u8A00\u3002" }) : null,
          tab === "track" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: q, onChange: (event) => setQ(event.target.value), placeholder: "\u5728\u672C\u5E2D\u53D1\u8A00\u91CC\u641C\u2026" }),
            rounds.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.5 }, children: "\u672C\u5E2D\u8FD8\u6CA1\u6709\u53D1\u8A00\u3002" }) : null,
            rounds.map((r) => {
              const own = filtered.filter((c) => c.round === r);
              const out = cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0);
              if (q.trim() && own.length === 0) return null;
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: CARD, "data-testid": "gp-track-round", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12 }, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontWeight: 600 }, children: [
                    "\u7B2C ",
                    r,
                    " \u8F6E"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.6 }, children: [
                    "\u53D1\u8A00 ",
                    cs.filter((c) => c.round === r).length,
                    " \u6761"
                  ] }),
                  out > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.6 }, children: [
                    "\u2193",
                    fmtTokens(out)
                  ] }) : null,
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { width: 90, height: 5, borderRadius: 999, background: "color-mix(in srgb, currentColor 8%, transparent)", overflow: "hidden" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { width: Math.round(out / maxRoundOut * 100) + "%", height: "100%", background: SEAT_HUE[seatId] || "#64748b" } }) })
                ] }),
                own.length ? own.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.8, padding: "4px 0", borderTop: `1px solid ${BORDER_L3}`, whiteSpace: "pre-wrap" }, children: c.content.length > 220 ? c.content.slice(0, 220) + "\u2026" : c.content }, c.id)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, opacity: 0.5, paddingTop: 4 }, children: "\u641C\u7D22\u65E0\u547D\u4E2D\u3002" })
              ] }, r);
            })
          ] }) : null,
          tab === "ctx" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-testid": "gp-ctx", children: !reported ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6 }, children: "\u8BE5\u5E2D\u6CA1\u6709\u4E0A\u62A5 usage\uFF08CLI \u672A\u7ED9\u8D26\u76EE\uFF09\u2014\u2014\u4E0D\u4F2A\u9020\u5360\u7528\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: CARD, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, display: "flex", gap: 12, flexWrap: "wrap" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u8F93\u5165 ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.in) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u8F93\u51FA ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.out) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u7F13\u5B58 ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.cache) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u6B65\u6570 ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.steps) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u7D2F\u8BA1\u7528\u65F6 ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtDur(totals.ms) })
                ] })
              ] }),
              totals.in > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.6, marginTop: 4 }, children: [
                "\u7F13\u5B58\u7387 ",
                Math.round(totals.cache / totals.in * 100),
                "%\uFF08\u7F13\u5B58 / \u8F93\u5165\uFF09"
              ] }) : null
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", { style: { fontSize: 12, borderCollapse: "collapse", width: "100%" }, "data-testid": "gp-ctx-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: ["\u8F6E\u6B21", "\u8F93\u5165", "\u7F13\u5B58", "\u8F93\u51FA", "\u6B65\u6570", "\u7528\u65F6"].map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { style: { textAlign: "left", opacity: 0.55, padding: "3px 8px 3px 0", fontWeight: 600 }, children: h }, h)) }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: rounds.map((r) => {
                const agg = cs.filter((c) => c.round === r).reduce(
                  (a, c) => ({
                    in: a.in + (c.usage?.inputTokens || 0),
                    cache: a.cache + (c.usage?.cacheReadTokens || 0),
                    out: a.out + (c.usage?.outputTokens || 0),
                    steps: a.steps + (c.usage?.steps || 0),
                    ms: a.ms + (c.durationMs || 0)
                  }),
                  { in: 0, cache: 0, out: 0, steps: 0, ms: 0 }
                );
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { "data-testid": "gp-ctx-row", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { style: { padding: "3px 8px 3px 0" }, children: [
                    "\u7B2C ",
                    r,
                    " \u8F6E"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "3px 8px 3px 0" }, children: fmtTokens(agg.in) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "3px 8px 3px 0" }, children: fmtTokens(agg.cache) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "3px 8px 3px 0" }, children: fmtTokens(agg.out) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "3px 8px 3px 0" }, children: agg.steps || "\u2014" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { style: { padding: "3px 8px 3px 0" }, children: agg.ms ? fmtDur(agg.ms) : "\u2014" })
                ] }, r);
              }) })
            ] })
          ] }) }) : null
        ] })
      ]
    }
  );
}
function VerdictCard({ session, busy, onSignoff }) {
  const v = session.verdict || {};
  const [note, setNote] = (0, import_react.useState)("");
  const signoff = session.signoff;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderColor: "#22c55e" }, "data-testid": "gp-verdict", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600, color: "#22c55e", marginBottom: 6, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [
      "\u7EC8\u5C40\u5C0F\u7ED3\uFF08Verdict\uFF09",
      v.partial ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u90E8\u5206\u5171\u8BC6\u6536\u53E3\uFF08\u672A\u8FBE\u5168\u5458\u4E00\u81F4\uFF09" }) : null,
      signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "info", children: "\u5DF2\u7B7E\u6CE8" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u5F85\u7B7E\u6CE8" })
    ] }),
    v.summary ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 14, lineHeight: 1.7, whiteSpace: "pre-wrap" }, "data-testid": "gp-verdict-summary", children: v.summary }) : null,
    v.recommendation ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "color-mix(in srgb, #22c55e 8%, transparent)" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { style: { fontSize: 12 }, children: "\u5EFA\u8BAE" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 2, whiteSpace: "pre-wrap" }, children: v.recommendation })
    ] }) : null,
    (v.coverage || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 10 }, "data-testid": "gp-coverage", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }, children: "\u6210\u529F\u6807\u51C6\u8986\u76D6" }),
      v.coverage.map((row, i) => {
        const hue = COVERAGE_HUE[row.status || ""] || MUTED;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, padding: "3px 0", borderTop: `1px solid ${BORDER_L3}` }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: hue }, children: COVERAGE_LABEL[row.status || ""] || row.status || "\u672A\u5224\u5B9A" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.9 }, children: [
            " ",
            row.criterion
          ] }),
          row.note ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.6 }, children: [
            " \u2014\u2014 ",
            row.note
          ] }) : null
        ] }, i);
      })
    ] }) : null,
    (v.proposedActions || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 10 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }, children: "\u884C\u52A8\u63D0\u6848\uFF08\u53EA\u8BFB\u2014\u2014\u662F\u5426\u91C7\u7EB3\u7531\u4F60\u5B9A\uFF09" }),
      v.proposedActions.map((a, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, padding: "6px 0", borderTop: `1px solid ${BORDER_L3}` }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: a.action }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { opacity: 0.75, marginTop: 2 }, children: a.rationale }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { opacity: 0.55, marginTop: 2, display: "flex", gap: 12, flexWrap: "wrap" }, children: [
          a.suggestedOwner ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u5EFA\u8BAE\u8D1F\u8D23\uFF1A",
            a.suggestedOwner
          ] }) : null,
          a.dependsOn ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u4F9D\u8D56\uFF1A",
            Array.isArray(a.dependsOn) ? a.dependsOn.join("\u3001") : a.dependsOn
          ] }) : null,
          a.acceptanceEvidence ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u9A8C\u6536\u8BC1\u636E\uFF1A",
            a.acceptanceEvidence
          ] }) : null,
          a.risk ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u98CE\u9669\uFF1A",
            a.risk
          ] }) : null
        ] })
      ] }, a.id || i))
    ] }) : null,
    (v.issueReviews || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 10 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, fontWeight: 600, opacity: 0.8, marginBottom: 4 }, children: "\u5206\u6B67\u53F0\u8D26\u590D\u6838" }),
      v.issueReviews.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, padding: "3px 0", borderTop: `1px solid ${BORDER_L3}` }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: r.issueId }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.8 }, children: [
          " ",
          OUTCOME_LABEL[r.outcome || ""] || r.outcome
        ] }),
        r.reason ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { opacity: 0.6 }, children: [
          " \u2014\u2014 ",
          r.reason
        ] }) : null
      ] }, i))
    ] }) : null,
    ["conditions", "disagreements", "risks", "evidenceNotes"].map((key) => {
      const list = v[key];
      const labels = { conditions: "\u6761\u4EF6", disagreements: "\u4FDD\u7559\u5206\u6B67", risks: "\u98CE\u9669", evidenceNotes: "\u8BC1\u636E\u6CE8\u8BB0" };
      if (!Array.isArray(list) || !list.length) return null;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { marginTop: 6 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { style: { fontSize: 12, opacity: 0.7, cursor: "pointer" }, children: [
          labels[key],
          "\uFF08",
          list.length,
          "\uFF09"
        ] }),
        list.map((x, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.85, padding: "2px 0 2px 10px" }, children: [
          "\xB7 ",
          String(x)
        ] }, i))
      ] }, key);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: { marginTop: 8 }, className: "gp-verdict-raw", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { style: { fontSize: 11, opacity: 0.5, cursor: "pointer" }, children: "\u539F\u59CB JSON" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, marginTop: 4 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { text: "```json\n" + JSON.stringify(v, null, 2) + "\n```", labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) })
    ] }),
    signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.6, marginTop: 8 }, children: [
      "\u7B7E\u6CE8 ",
      fmtTime(signoff.at),
      " \xB7 SHA256 ",
      signoff.verdictSha256.slice(0, 16),
      "\u2026",
      signoff.note ? " \xB7 " + signoff.note : ""
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8, marginTop: 10, alignItems: "center" }, "data-testid": "gp-signoff", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: note, onChange: (event) => setNote(event.target.value), placeholder: "\u7B7E\u6CE8\u9644\u6CE8\uFF08\u53EF\u9009\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void onSignoff(note), disabled: busy, children: "\u7B7E\u6CE8\u672C\u5C0F\u7ED3" })
    ] })
  ] });
}
function SessionView({
  session,
  reply,
  seats,
  onRefresh,
  onBack,
  onOpen
}) {
  const [tab, setTab] = (0, import_react.useState)(session.status === "completed" ? "minutes" : "live");
  const [answer, setAnswer] = (0, import_react.useState)("");
  const [note, setNote] = (0, import_react.useState)("");
  const [askSeat, setAskSeat] = (0, import_react.useState)(session.config.seats[0] || "");
  const [askText, setAskText] = (0, import_react.useState)("");
  const [closing, setClosing] = (0, import_react.useState)(false);
  const [drawerSeat, setDrawerSeat] = (0, import_react.useState)("");
  const [closeSummary, setCloseSummary] = (0, import_react.useState)("");
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    setTab(session.status === "completed" ? "minutes" : "live");
    setClosing(false);
    setDrawerSeat("");
    setCloseSummary("");
    setAnswer("");
    setNote("");
    setAskText("");
    setAskSeat(session.config.seats[0] || "");
  }, [session.id]);
  const seatName = (0, import_react.useCallback)((id) => seats.find((s) => s.id === id)?.name || (id === "chairman" ? "\u4E3B\u5E2D" : id), [seats]);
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
  const cfg = session.config;
  const modeLabel = { roundtable: "\u5706\u684C\u4F1A\u8BCA", inquiry: "\u5B9A\u5411\u8D28\u8BE2", redteam: "\u7EA2\u961F\u8BC4\u5BA1" }[String(cfg.mode)] || "";
  const pathLabel = { round_robin: "\u5706\u684C\u63A5\u529B", independent: "\u72EC\u7ACB\u5F00\u573A", blind: "\u4E92\u76F2\u9A73\u8BBA" }[String(cfg.path)] || "";
  const budgetLabel = Number(cfg.budgetMinutes) > 0 ? String(cfg.budgetMinutes) : "";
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
      startChairmanQuiet();
    });
  };
  const resume = async () => {
    await act(async () => {
      await api("resume", { id: session.id });
      startChairmanQuiet();
    });
  };
  const startFollowUp = async () => {
    await act(async () => {
      const out = await api("start", {
        title: "\u3010\u7EED\u8BAE\u3011" + session.title,
        context: "",
        successCriteria: session.brief.successCriteria || "",
        materials: session.brief.materials || [],
        rounds: cfg.rounds,
        seats: cfg.seats,
        mode: cfg.mode,
        path: cfg.path,
        budgetMinutes: cfg.budgetMinutes,
        pauseEachRound: Boolean(cfg.pauseEachRound),
        untilConsensus: Boolean(cfg.untilConsensus),
        parentId: session.id
      });
      onOpen(out.session.id);
      startChairmanQuiet();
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
  const receipts = reply?.chairReceipts || [];
  const stop = reply?.stop || null;
  const suggested = reply?.suggestedNextRound;
  const canInterject = ACTIVE_STATUSES.includes(session.status);
  const resumable = ["interrupted", "cancelled", "failed"].includes(session.status);
  const blockNote = resumable && (session.pendingQuestion ? "\u6709\u672A\u56DE\u7B54\u7684\u95EE\u9898\u2014\u2014\u5148\u56DE\u7B54\u518D\u7EED\u8DD1" : session.gatePending ? "\u6709\u4E00\u9053\u51B3\u7B56\u95E8\u6CA1\u653E\u884C\u2014\u2014\u5148\u653E\u884C\u518D\u7EED\u8DD1" : "");
  const lines = [
    ...(session.contributions || []).map((c) => ({ at: c.createdAt, kind: "c", c })),
    ...(session.notes || []).map((n) => ({ at: n.createdAt, kind: "n", n }))
  ].sort((a, b) => a.at - b.at);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: onBack, children: "\u2190 \u8BAE\u9898\u5217\u8868" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: {
        fontSize: 12,
        padding: "2px 10px",
        borderRadius: 999,
        color: STATUS_HUE[session.status],
        border: `1px solid color-mix(in srgb, ${STATUS_HUE[session.status]} 40%, transparent)`
      }, "data-testid": "gp-status", children: STATUS_LABEL[session.status] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, opacity: 0.6 }, children: [
        session.id,
        " \xB7 \u8F6E\u6570\u4E0A\u9650 ",
        cfg.rounds,
        " \xB7 \u540D\u518C ",
        cfg.seats.map(seatName).join("/"),
        modeLabel ? ` \xB7 ${modeLabel}` : "",
        pathLabel ? ` \xB7 ${pathLabel}` : "",
        budgetLabel ? ` \xB7 \u9884\u7B97 ${budgetLabel} \u5206` : "",
        cfg.untilConsensus ? " \xB7 \u5171\u8BC6\u505C\u673A" : "",
        cfg.pauseEachRound ? " \xB7 \u6BCF\u8F6E\u505C\u8F66" : "",
        session.parentId ? ` \xB7 \u7EED\u8BAE\u81EA ${session.parentId}` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { flex: 1 } }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: exportMd, children: "\u5BFC\u51FA\u7EAA\u8981" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: exportJson, children: "\u5BFC\u51FA JSON" }),
      session.status === "completed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: startFollowUp, disabled: busy, children: "\u7EED\u8BAE\u65B0\u573A" }) : null,
      resumable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void resume(), disabled: busy, title: blockNote || "\u4FDD\u7559\u5168\u90E8\u53D1\u8A00\uFF0C\u4E3B\u5E2D\u4ECE\u4E0B\u4E00\u8F6E\u7EE7\u7EED", "data-testid": "gp-resume", children: "\u7EED\u8DD1\u672C\u573A" }) : null,
      ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => setClosing((v) => !v), disabled: busy, children: "\u624B\u52A8\u6536\u53E3\u2026" }) : null,
      ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => void act(async () => {
        await api("cancel", { id: session.id });
      }), disabled: busy, children: "\u7EC8\u6B62\u672C\u573A" }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => void act(async () => {
        await api("remove", { id: session.id });
        onBack();
      }), disabled: busy || session.status === "running", title: session.status === "running" ? "\u5148\u7EC8\u6B62\u672C\u573A\u518D\u5220\u9664" : "", children: "\u5220\u9664" })
    ] }),
    resumable && blockNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "#f59e0b" }, children: blockNote }) : null,
    closing && ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderColor: "#22c55e" }, "data-testid": "gp-closing", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.8, marginBottom: 6 }, children: "\u624B\u52A8\u6536\u53E3\uFF08\u4E0E\u4E3B\u5E2D\u6536\u53E3\u540C\u4E00\u9053\u5171\u8BC6\u95E8\uFF09\uFF1A\u5C0F\u7ED3\u5C06\u4F5C\u4E3A\u7EC8\u5C40 Verdict \u7684 summary \u843D\u6863\uFF1B untilConsensus \u573A\u672A\u8FBE\u4E00\u81F4\u4E14\u672A\u5230\u8F6E\u4E0A\u9650\u4F1A\u88AB\u62D2\u7EDD\uFF0C\u8F6E\u6B21\u7528\u5C3D\u540E\u653E\u884C\u4F46\u6807\u8BB0\u90E8\u5206\u5171\u8BC6\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "textarea",
        {
          value: closeSummary,
          rows: 3,
          style: textareaStyle(3),
          "data-testid": "gp-close-summary",
          onChange: (e) => setCloseSummary(e.target.value),
          placeholder: "\u6536\u53E3\u5C0F\u7ED3\uFF08\u5FC5\u586B\uFF09"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8, marginTop: 8 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            disabled: !closeSummary.trim() || busy,
            onClick: () => void act(async () => {
              await api("complete", { id: session.id, verdict: { summary: closeSummary.trim() } });
              setClosing(false);
              setCloseSummary("");
            }),
            children: "\u786E\u8BA4\u6536\u53E3"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => setClosing(false), children: "\u53D6\u6D88" })
      ] })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: CARD, children: [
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
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhaseTrack, { session }) })
    ] }),
    session.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { ...CARD, borderColor: "#fb923c", fontSize: 12, color: "#fb923c" }, "data-testid": "gp-session-error", children: session.error }) : null,
    session.gatePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderColor: "#f59e0b" }, "data-testid": "gp-gate", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, fontWeight: 600, color: "#f59e0b", marginBottom: 4 }, children: "\u8F6E\u95F4\u51B3\u7B56\u95E8\u5F85\u653E\u884C\uFF08\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF09" }),
      session.gateReason ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.8, marginBottom: 6 }, children: session.gateReason }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void releaseGate(), disabled: busy, children: "\u653E\u884C\u4E0B\u4E00\u8F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontSize: 12, opacity: 0.6 }, children: [
          "\u653E\u884C\u540E\u81EA\u52A8\u5524\u8D77\u4E3B\u5E2D\u4F1A\u8BDD\u2014\u2014\u5728\u5176\u8F93\u5165\u6846\u53D1\u4EFB\u610F\u6D88\u606F\uFF08\u5982\u300C\u7EE7\u7EED\u300D\uFF09\u5373\u5F00",
          suggested ? `\u7B2C ${suggested} \u8F6E` : "\u4E0B\u4E00\u8F6E",
          "\u3002"
        ] })
      ] })
    ] }) : null,
    session.pendingQuestion ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...CARD, borderColor: "#f59e0b" }, "data-testid": "gp-question", children: [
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StopBanner, { stop, session }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.SegmentedTabs,
        {
          label: "\u573A\u6B21\u89C6\u56FE",
          value: tab,
          onChange: (id) => setTab(id),
          items: [
            { value: "map", id: "gp-tab-map", panelId: "gp-panel-map", label: "\u5706\u684C\u56FE" },
            { value: "live", id: "gp-tab-live", panelId: "gp-panel-live", label: "\u5706\u684C\u76F4\u64AD" },
            { value: "seats", id: "gp-tab-seats", panelId: "gp-panel-seats", label: "\u5E2D\u4F4D" },
            { value: "ledger", id: "gp-tab-ledger", panelId: "gp-panel-ledger", label: "\u53F0\u8D26\u4E0E\u56DE\u6267" },
            { value: "minutes", id: "gp-tab-minutes", panelId: "gp-panel-minutes", label: "\u7EAA\u8981" }
          ]
        }
      ),
      openIssues.length && session.status !== "completed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: [
        openIssues.length,
        " \u9879\u5F85\u6536\u53E3"
      ] }) : null
    ] }),
    tab === "live" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-live", children: [
      canInterject ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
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
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 8, alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, opacity: 0.7, whiteSpace: "nowrap" }, children: "\u70B9\u540D\u63D0\u95EE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: askSeat, onChange: (e) => setAskSeat(e.target.value), style: selectStyle, "data-testid": "gp-ask-seat", children: cfg.seats.map((sid) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: sid, children: seatName(sid) }, sid)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { flex: 1 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: askText, onChange: (event) => setAskText(event.target.value), placeholder: "\u5411\u8BE5\u5E2D\u70B9\u540D\u63D0\u95EE\uFF08\u4E0B\u4E00\u8F6E\u5B83\u7684\u7B2C\u4E00\u6BB5\u5FC5\u987B\u56DE\u7B54\uFF09\u2026" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              disabled: !askText.trim() || !askSeat || busy,
              onClick: () => void act(async () => {
                await api("note", { id: session.id, kind: "ask", targetSeat: askSeat, text: askText });
                setAskText("");
              }),
              children: "\u70B9\u540D"
            }
          )
        ] })
      ] }) : null,
      runningSeats.map((sid) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        ContributionCard,
        {
          c: { id: "live", phase: "discussion", round: 0, seatId: sid, seatName: seatName(sid), content: "", protocol: {}, createdAt: Date.now() },
          live: session.live[sid]?.buffer || "",
          seatName
        },
        "live-" + sid
      )),
      (session.contributions || []).length === 0 && runningSeats.length === 0 && (session.notes || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, opacity: 0.6 }, children: [
        "\u5F85\u5F00\u8BAE\uFF1A\u70B9\u4E0B\u9762\u6309\u94AE\u5524\u4E3B\u5E2D\u5F00\u573A\uFF08\u8D77\u4E00\u6761\u300C\u4F17\u795E\u6BBF\u300D\u9884\u8BBE\u4F1A\u8BDD\uFF0C\u4E3B\u5E2D\u81EA\u52A8\u53D6\u4EF6\u672C\u8BAE\u9898\u5F00\u59CB\u7B2C 1 \u8F6E\uFF09\u3002",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: startChairmanQuiet, children: "\u5524\u4E3B\u5E2D\u5F00\u573A" }) })
      ] }) : null,
      (() => {
        let lastRound = null;
        return lines.map((line) => {
          if (line.kind === "n") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserNoteCard, { n: line.n, seatName }, line.n.id);
          const header = lastRound !== line.c.round ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, opacity: 0.5, marginTop: 4 }, children: [
            "\u2500\u2500 \u7B2C ",
            line.c.round,
            " \u8F6E",
            line.c.round === 1 ? "\uFF08\u5F00\u573A\uFF09" : "",
            " \u2500\u2500"
          ] }, "h-" + line.c.id) : null;
          lastRound = line.c.round;
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_react.Fragment, { children: [
            header,
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c: line.c, seatName })
          ] }, line.c.id);
        });
      })()
    ] }) : null,
    tab === "map" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TopologyView, { session, seats, seatName, onSeat: setDrawerSeat }) : null,
    tab === "seats" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatWall, { session, seats, seatName, onSeat: setDrawerSeat }) : null,
    tab === "ledger" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-ledger", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: CARD, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 13, fontWeight: 600, marginBottom: 4 }, children: [
          "\u5206\u6B67\u53F0\u8D26\uFF08open ",
          openIssues.length,
          "/",
          (session.issues || []).length,
          "\uFF09"
        ] }),
        (session.issues || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, opacity: 0.6 }, children: "\u8FD8\u6CA1\u6709\u53F0\u8D26\u6761\u76EE\u2014\u2014\u5E2D\u4F4D\u58F0\u660E\u5269\u4F59\u5206\u6B67\u6216\u5B9A\u5411\u8D28\u7591\u65F6\u81EA\u52A8\u5165\u8D26\u3002" }) : session.issues.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LedgerItem, { i }, i.id))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChairReceiptsCard, { receipts, seatName })
    ] }) : null,
    tab === "minutes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-minutes", children: [
      session.verdict ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        VerdictCard,
        {
          session,
          busy,
          onSignoff: async (noteText) => {
            await act(async () => {
              await api("signoff", { id: session.id, note: noteText });
            });
          }
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { ...CARD, fontSize: 13, opacity: 0.6 }, "data-testid": "gp-no-verdict", children: session.status === "completed" ? "\u672C\u573A\u5DF2\u7ED3\u675F\u4F46\u8FD8\u6CA1\u6709\u7EC8\u5C40\u5C0F\u7ED3\u2014\u2014\u53EF\u7528\u4E0A\u65B9\u300C\u624B\u52A8\u6536\u53E3\u2026\u300D\u8865\u843D\uFF08\u540C\u4E00\u9053\u5171\u8BC6\u95E8\uFF09\u3002" : "\u6536\u53E3\u540E\u8FD9\u91CC\u51FA\u7EC8\u5C40\u5C0F\u7ED3\uFF1A\u6838\u5FC3\u7ED3\u8BBA\u3001\u5EFA\u8BAE\u3001\u6210\u529F\u6807\u51C6\u8986\u76D6\u3001\u884C\u52A8\u63D0\u6848\u4E0E\u5206\u6B67\u590D\u6838\u3002" }),
      (session.warnings || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { style: CARD, "data-testid": "gp-warnings", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { style: { fontSize: 12, opacity: 0.7, cursor: "pointer" }, children: [
          "\u5BA1\u8BA1\u4E0E\u8B66\u793A\uFF08",
          session.warnings.length,
          "\uFF0C\u65B0\u5728\u4E0A\uFF09"
        ] }),
        [...session.warnings].reverse().map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, opacity: 0.75, padding: "3px 0", borderTop: `1px solid ${BORDER_L3}` }, children: [
          "\xB7 ",
          w
        ] }, i))
      ] }) : null
    ] }) : null,
    drawerSeat ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatDetailDrawer, { session, seatId: drawerSeat, seats, seatName, onClose: () => setDrawerSeat("") }) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { color: "#ef4444", fontSize: 12 }, children: error }) : null
  ] });
}
var FILTER_LABEL = {
  all: "\u5168\u90E8",
  active: "\u8FDB\u884C\u4E2D",
  done: "\u5DF2\u6536\u53E3",
  interrupted: "\u4E2D\u65AD",
  closed: "\u53D6\u6D88\u4E0E\u5931\u8D25"
};
var filterOf = (s) => ACTIVE_STATUSES.includes(s.status) ? "active" : s.status === "completed" ? "done" : s.status === "interrupted" ? "interrupted" : "closed";
function PantheonPanel() {
  const [seats, setSeats] = (0, import_react.useState)([]);
  const [sessions, setSessions] = (0, import_react.useState)([]);
  const [selected, setSelected] = (0, import_react.useState)("");
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [reply, setReply] = (0, import_react.useState)(null);
  const [composing, setComposing] = (0, import_react.useState)(false);
  const [filter, setFilter] = (0, import_react.useState)("all");
  const [query, setQuery] = (0, import_react.useState)("");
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
            if (!cancelled) {
              setDetail(d.session);
              setReply(d);
            }
          } catch {
            if (!cancelled) {
              setDetail(null);
              setReply(null);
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
    setReply(null);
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
  const shown = sessions.filter((s) => filter === "all" || filterOf(s) === filter).filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-root", style: { display: "flex", flexDirection: "column", gap: 12, height: "100%", padding: "14px 16px", overflow: "auto", borderRadius: 14 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: THEME_STYLE }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-gold-word", style: { fontSize: 17, fontWeight: 800, letterSpacing: 1 }, children: "\u4F17\u795E\u6BBF" }),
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
    phase === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { color: "#ef4444", fontSize: 13 }, "data-testid": "gp-failed", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, {}),
      " \u6570\u636E\u9762\u4E0D\u53EF\u7528\uFF1A",
      error
    ] }) : null,
    composing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Composer, { onDone: (id) => {
      setComposing(false);
      void onStart(id);
    }, onCancel: () => setComposing(false), seatRows: seats }) : null,
    detail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SessionView, { session: detail, reply, seats, onRefresh: refresh, onBack: () => {
      setSelected("");
      setDetail(null);
      setReply(null);
    }, onOpen: (id) => void open(id) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, "data-testid": "gp-list", children: [
      sessions.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
        Object.keys(FILTER_LABEL).map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: filter === f ? void 0 : "outline", onClick: () => setFilter(f), children: FILTER_LABEL[f] }, f)),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { flex: 1 } }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: query, onChange: (event) => setQuery(event.target.value), placeholder: "\u641C\u6807\u9898 / \u573A\u6B21 ID" })
      ] }) : null,
      sessions.length === 0 && phase === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, opacity: 0.6 }, children: "\u8FD8\u6CA1\u6709\u8BAE\u9898\u2014\u2014\u70B9\u53F3\u4E0A\u300C\u5F00\u8BAE\u9898\u300D\u7ACB\u4E00\u573A\u3002" }) : null,
      shown.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "div",
        {
          "data-testid": "gp-row",
          className: "gp-list-row",
          onClick: () => void open(s.id),
          style: {
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px",
            borderRadius: 12,
            cursor: "pointer",
            border: `1px solid ${BORDER}`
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
            s.status === "interrupted" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u53EF\u7EED\u8DD1" }) : null,
            s.openIssues > 0 && ACTIVE_STATUSES.includes(s.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: [
              s.openIssues,
              " \u9879\u5F85\u6536\u53E3"
            ] }) : null,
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
