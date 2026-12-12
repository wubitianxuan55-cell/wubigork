window.__ModuleLoader__.load({ id: 'gaea-cost', factory: (require) => {
  (window).__GAEA_COST__ = ((window).__GAEA_COST__ || 0) + 1;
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

// plugins/gaea-cost/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_jsx_runtime = require("react/jsx-runtime");
var import_react = require("react");
var PANEL_ID = "gaea-cost";
var h = (n) => `${Math.round(n * 10) / 10}px`;
var API = "/gaea/api";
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
function Field({ label, value, onChange, type }) {
  return (0, import_jsx_runtime.jsxs)("label", { style: { display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: [
    label,
    (0, import_jsx_runtime.jsx)("input", { style: input, value: value ?? "", type: type || "text", onChange: (e) => onChange(e.target.value) })
  ] });
}
function Btn({ onClick, children }) {
  return (0, import_jsx_runtime.jsx)("button", { style: btn, onClick, children });
}
function ProjectDetail({ id, onBack }) {
  const [data, setData] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [rates, setRates] = (0, import_react.useState)(null);
  const [summary, setSummary] = (0, import_react.useState)("");
  const [editRow, setEditRow] = (0, import_react.useState)(null);
  const load = () => api("/project?id=" + id).then((j) => {
    setData(j);
    const p2 = j.project;
    setRates({
      management_rate: p2.managementRate,
      regulatory_rate: p2.regulatoryRate,
      profit_rate: p2.profitRate,
      tax_rate: p2.taxRate,
      profit_includes_regulatory: p2.profitIncludesRegulatory,
      control_price: p2.controlPrice
    });
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    load();
  }, [id]);
  (0, import_react.useEffect)(() => {
    if (data) api("/summary?id=" + id).then((j) => setSummary(j.text)).catch(() => {
    });
  }, [data]);
  if (err) return (0, import_jsx_runtime.jsxs)("div", { children: [
    (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)" }, children: err }),
    (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u8FD4\u56DE" })
  ] });
  if (!data) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  const p = data.project;
  const saveRates = async () => {
    try {
      await api("/rates/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ project_id: id, ...rates }) });
      setEditing(false);
      setErr("");
      load();
    } catch (e) {
      setErr(String(e));
    }
  };
  const saveRow = async () => {
    try {
      await api("/bill/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ item: editRow }) });
      setEditRow(null);
      setErr("");
      load();
    } catch (e) {
      setErr(String(e));
    }
  };
  const delRow = async (rowId) => {
    if (!confirm("\u5220\u9664\u8FD9\u6761\u6E05\u5355\u884C\uFF1F\uFF08\u53EF\u56DE\u6EDA\uFF1A\u9020\u4EF7\u677F\u5757\u4F1A\u8BDD\u91CC rollback\uFF09")) return;
    try {
      await api("/bill/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ project_id: id, id: rowId }) });
      load();
    } catch (e) {
      setErr(String(e));
    }
  };
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u2190 \u9879\u76EE\u5217\u8868" }),
      (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 14 }, children: "#" + p.id + " " + p.name })
    ] }),
    (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
        (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 13 }, children: "\u5C01\u9762\u4E0E\u8D39\u7387" }),
        (0, import_jsx_runtime.jsx)("div", { style: { flex: 1 } }),
        editing ? (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
          (0, import_jsx_runtime.jsx)(Btn, { onClick: saveRates, children: "\u4FDD\u5B58" }),
          (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setEditing(false), children: "\u53D6\u6D88" })
        ] }) : (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setEditing(true), children: "\u7F16\u8F91\u8D39\u7387" })
      ] }),
      editing ? (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }, children: [
        (0, import_jsx_runtime.jsx)(Field, { label: "\u7BA1\u7406\u8D39\u7387", value: rates.management_rate, onChange: (v) => setRates({ ...rates, management_rate: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u89C4\u8D39\u8D39\u7387", value: rates.regulatory_rate, onChange: (v) => setRates({ ...rates, regulatory_rate: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5229\u6DA6\u8D39\u7387", value: rates.profit_rate, onChange: (v) => setRates({ ...rates, profit_rate: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u7A0E\u7387", value: rates.tax_rate, onChange: (v) => setRates({ ...rates, tax_rate: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u63A7\u5236\u4EF7\uFF08\u5143\uFF09", value: rates.control_price, onChange: (v) => setRates({ ...rates, control_price: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)("label", { style: { display: "flex", alignItems: "end", gap: 4, fontSize: 11 }, children: [
          (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: !!rates.profit_includes_regulatory, onChange: (e) => setRates({ ...rates, profit_includes_regulatory: e.target.checked }) }),
          "\u5229\u6DA6\u57FA\u6570\u542B\u89C4\u8D39"
        ] })
      ] }) : (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)" }, children: [
        `\u8D39\u7387 \u7BA1=${p.managementRate} \u89C4=${p.regulatoryRate} \u5229=${p.profitRate} \u7A0E=${p.taxRate}\uFF080=\u663E\u5F0F\u4E0D\u8BA1\u53D6\uFF09`,
        (0, import_jsx_runtime.jsx)("br", {}),
        `\u8BA1\u4EF7=${cl0(p.pricing)}\uFF5C\u5730\u70B9=${cl0(p.location)}\uFF5C\u4E13\u4E1A ${cl0(p.specialty)}\uFF5C\u5730\u533A ${cl0(p.region)}\uFF5C\u8BA1\u4EF7\u671F ${cl0(p.pricePeriod)}\uFF5C\u63A7\u5236\u4EF7 ${p.controlPrice > 0 ? p.controlPrice.toFixed(2) : "\u672A\u7ED9"}`
      ] })
    ] }),
    (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, fontWeight: 600 }, children: `\u6E05\u5355\u884C ${data.items.length}` }),
      (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 300, overflowY: "auto" }, children: data.items.map((it) => (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, borderTop: "1px solid var(--dsw-alias-border-l2)", paddingTop: 3 }, children: [
        (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `[${it.code}] ${it.title}\uFF08${it.unit}\uFF09\u91CF=${it.quantity}` }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setEditRow({ ...it }), children: "\u7F16\u8F91" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => delRow(it.id), children: "\u5220" })
      ] }, it.id)) }),
      editRow && (0, import_jsx_runtime.jsxs)("div", { style: { ...card, background: "var(--dsw-alias-bg-layer-2)" }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 12, fontWeight: 600 }, children: ["\u7F16\u8F91\u884C ", editRow.code || "(\u81EA\u52A8\u7801)", " \u2014 ", editRow.title] }),
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }, children: [
          (0, import_jsx_runtime.jsx)(Field, { label: "\u5DE5\u7A0B\u91CF", value: editRow.quantity, onChange: (v) => setEditRow({ ...editRow, quantity: Number(v) }), type: "number" }),
          (0, import_jsx_runtime.jsx)(Field, { label: "\u5206\u90E8", value: editRow.division, onChange: (v) => setEditRow({ ...editRow, division: v }) }),
          (0, import_jsx_runtime.jsx)(Field, { label: "\u624B\u586B\u5355\u4EF7\uFF080=\u73B0\u7B97\uFF09", value: editRow.priceOverride, onChange: (v) => setEditRow({ ...editRow, priceOverride: Number(v) }), type: "number" }),
          (0, import_jsx_runtime.jsx)(Field, { label: "\u5DE5\u5E8F\u7279\u5F81", value: editRow.feature, onChange: (v) => setEditRow({ ...editRow, feature: v }) })
        ] }),
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
          (0, import_jsx_runtime.jsx)(Btn, { onClick: saveRow, children: "\u4FDD\u5B58\u884C" }),
          (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setEditRow(null), children: "\u53D6\u6D88" })
        ] })
      ] })
    ] }),
    summary && (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, fontWeight: 600 }, children: "\u73B0\u7B97\u6C47\u603B" }),
      (0, import_jsx_runtime.jsx)("pre", { style: { margin: 0, fontSize: 11, whiteSpace: "pre-wrap", color: "var(--dsw-alias-label-secondary)", maxHeight: 260, overflowY: "auto" }, children: summary })
    ] }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function cl0(v) {
  return v ? v : "\u672A\u6807\u6CE8";
}
function QuotaTab() {
  const [list, setList] = (0, import_react.useState)([]);
  const [kw, setKw] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [form, setForm] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const search = (k) => api("/quotas?keyword=" + encodeURIComponent(k ?? kw ?? "")).then((j) => {
    setList(j.quotas.items);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    search("");
  }, []);
  const open = (code) => api("/quota?code=" + encodeURIComponent(code)).then((j) => {
    setCur(j.quota);
    setForm({
      code: j.quota.code,
      title: j.quota.title,
      unit: j.quota.unit,
      specialty: j.quota.specialty,
      chapter: j.quota.chapter,
      category_path: j.quota.categoryPath,
      note: j.quota.note,
      items_json: JSON.stringify((j.quota.items || []).map((i) => ({ resource_code: i.resourceCode, quantity: i.quantity, loss_rate: i.lossRate })), null, 1)
    });
  }).catch((e) => setErr(String(e)));
  const save = async () => {
    let items;
    try {
      items = JSON.parse(form.items_json || "[]");
    } catch {
      setErr("\u542B\u91CF\u884C JSON \u89E3\u6790\u5931\u8D25");
      return;
    }
    try {
      await api("/quota/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quota: { code: form.code, title: form.title, unit: form.unit, specialty: form.specialty, chapter: form.chapter, category_path: form.category_path, note: form.note, items } }) });
      setErr("");
      open(form.code);
      search(kw);
    } catch (e) {
      setErr(String(e));
    }
  };
  const del = async () => {
    if (!confirm("\u5220\u9664\u5B9A\u989D " + cur.code + "\uFF1F\uFF08\u88AB\u5F15\u7528\u9ED8\u8BA4\u62D2\u7EDD\uFF1B\u53EF\u56DE\u6EDA\uFF09")) return;
    try {
      await api("/quota/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: cur.code }) });
      setCur(null);
      search(kw);
    } catch (e) {
      setErr(String(e));
    }
  };
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("input", { style: input, placeholder: "\u641C\u5B9A\u989D\uFF08\u540D\u79F0/\u7F16\u7801\uFF09", value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter") search();
      } }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => search(), children: "\u641C" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 260, overflowY: "auto" }, children: list.map((q) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "3px 6px", background: cur?.code === q.code ? "var(--dsw-alias-bg-layer-2)" : "transparent" }, onClick: () => open(q.code), children: `${q.code} ${q.title}\uFF08${q.unit}\uFF0C${cl0(q.specialty)}\uFF09` }, q.code)) }),
    form && (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [
        (0, import_jsx_runtime.jsx)(Field, { label: "\u7F16\u7801\uFF08\u53EA\u8BFB\uFF09", value: form.code, onChange: () => {
        } }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u540D\u79F0", value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5355\u4F4D", value: form.unit, onChange: (v) => setForm({ ...form, unit: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5206\u90E8", value: form.chapter, onChange: (v) => setForm({ ...form, chapter: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5206\u7C7B", value: form.category_path, onChange: (v) => setForm({ ...form, category_path: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5907\u6CE8", value: form.note, onChange: (v) => setForm({ ...form, note: v }) })
      ] }),
      (0, import_jsx_runtime.jsx)("label", { style: { display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: [
        "\u542B\u91CF\u884C JSON\uFF08\u6574\u7EC4\u66FF\u6362\uFF1Bresource_code \u5FC5\u987B\u5728\u5E93\uFF09",
        (0, import_jsx_runtime.jsx)("textarea", { style: { ...input, minHeight: 90, fontFamily: "monospace" }, value: form.items_json, onChange: (e) => setForm({ ...form, items_json: e.target.value }) })
      ] }),
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
        (0, import_jsx_runtime.jsx)(Btn, { onClick: save, children: "\u4FDD\u5B58" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: del, children: "\u5220\u9664" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setForm(null), children: "\u5173\u95ED" })
      ] })
    ] }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function ResourceTab() {
  const [list, setList] = (0, import_react.useState)([]);
  const [kw, setKw] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [form, setForm] = (0, import_react.useState)(null);
  const [price, setPrice] = (0, import_react.useState)({ price: "", period: "", region: "" });
  const [err, setErr] = (0, import_react.useState)("");
  const search = (k) => api("/resources?keyword=" + encodeURIComponent(k ?? kw ?? "")).then((j) => {
    setList(j.resources.items);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    search("");
  }, []);
  const open = (id) => api("/resource?id=" + id).then((j) => {
    setCur(j.resource);
    setForm({
      id: j.resource.id,
      code: j.resource.code,
      kind: j.resource.kind,
      title: j.resource.title,
      spec: j.resource.spec,
      unit: j.resource.unit,
      base_price: j.resource.basePrice,
      current_price: j.resource.currentPrice,
      price_date: j.resource.priceDate,
      region: j.resource.region,
      category_path: j.resource.categoryPath,
      note: j.resource.note
    });
    setPrice({ price: "", period: "", region: j.resource.region || "" });
  }).catch((e) => setErr(String(e)));
  const save = async () => {
    try {
      await api("/resource/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource: form }) });
      setErr("");
      open(form.id);
      search(kw);
    } catch (e) {
      setErr(String(e));
    }
  };
  const doPrice = async () => {
    try {
      await api("/resource/price", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resource_id: form.id, price: Number(price.price), period: price.period, region: price.region, note: "\u9762\u677F\u8C03\u4EF7" }) });
      setErr("");
      open(form.id);
      search(kw);
    } catch (e) {
      setErr(String(e));
    }
  };
  const del = async () => {
    if (!confirm("\u5220\u9664\u5DE5\u6599\u673A " + cur.code + "\u300C" + cur.title + "\u300D\uFF1F\uFF08\u88AB\u5B9A\u989D\u5F15\u7528\u9ED8\u8BA4\u62D2\u7EDD\uFF09")) return;
    try {
      await api("/resource/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: cur.id }) });
      setCur(null);
      search(kw);
    } catch (e) {
      setErr(String(e));
    }
  };
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("input", { style: input, placeholder: "\u641C\u5DE5\u6599\u673A\uFF08\u540D\u79F0/\u7F16\u7801\uFF09", value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter") search();
      } }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => search(), children: "\u641C" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 260, overflowY: "auto" }, children: list.map((r) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "3px 6px", background: cur?.id === r.id ? "var(--dsw-alias-bg-layer-2)" : "transparent" }, onClick: () => open(r.id), children: `[${r.code}] ${r.kind} ${r.title}\uFF08${r.unit}\uFF0C\u73B0\u4EF7 ${r.currentPrice}\uFF0C${cl0(r.region)}\uFF09` }, r.id)) }),
    form && (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [
        (0, import_jsx_runtime.jsx)(Field, { label: "\u7F16\u7801\uFF08\u53EA\u8BFB\uFF09", value: form.code, onChange: () => {
        } }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u540D\u79F0", value: form.title, onChange: (v) => setForm({ ...form, title: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u89C4\u683C", value: form.spec, onChange: (v) => setForm({ ...form, spec: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5355\u4F4D", value: form.unit, onChange: (v) => setForm({ ...form, unit: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u57FA\u51C6\u4EF7", value: form.base_price, onChange: (v) => setForm({ ...form, base_price: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u73B0\u884C\u4EF7", value: form.current_price, onChange: (v) => setForm({ ...form, current_price: Number(v) }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u4EF7\u683C\u671F\uFF08YYYY-MM\uFF09", value: form.price_date, onChange: (v) => setForm({ ...form, price_date: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5730\u533A", value: form.region, onChange: (v) => setForm({ ...form, region: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5206\u7C7B", value: form.category_path, onChange: (v) => setForm({ ...form, category_path: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5907\u6CE8", value: form.note, onChange: (v) => setForm({ ...form, note: v }) })
      ] }),
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
        (0, import_jsx_runtime.jsx)(Btn, { onClick: save, children: "\u4FDD\u5B58" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: del, children: "\u5220\u9664" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => setForm(null), children: "\u5173\u95ED" })
      ] }),
      (0, import_jsx_runtime.jsxs)("div", { style: { borderTop: "1px solid var(--dsw-alias-border-l2)", paddingTop: 6, display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 8, alignItems: "end" }, children: [
        (0, import_jsx_runtime.jsx)(Field, { label: "\u8C03\u4EF7\u65B0\u4EF7\uFF08\u5143\uFF09", value: price.price, onChange: (v) => setPrice({ ...price, price: v }), type: "number" }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u671F\uFF08YYYY-MM\uFF09", value: price.period, onChange: (v) => setPrice({ ...price, period: v }) }),
        (0, import_jsx_runtime.jsx)(Field, { label: "\u5730\u533A", value: price.region, onChange: (v) => setPrice({ ...price, region: v }) }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: doPrice, children: "\u8C03\u4EF7\uFF08\u5199\u5386\u53F2\uFF09" })
      ] })
    ] }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function LogTab() {
  const [entries, setEntries] = (0, import_react.useState)([]);
  const [tool, setTool] = (0, import_react.useState)("");
  const [err, setErr] = (0, import_react.useState)("");
  const load = (t) => api("/logs?limit=150&tool=" + encodeURIComponent(t ?? tool ?? "")).then((j) => {
    setEntries(j.entries || []);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    load("");
  }, []);
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("input", { style: input, placeholder: "\u6309\u5DE5\u5177\u8FC7\u6EE4\uFF08\u5982 cost_project / GET /api/projects\uFF0C\u7A7A=\u5168\u90E8\uFF09", value: tool, onChange: (e) => setTool(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter") load();
      } }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => load(), children: "\u67E5" }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => load(""), children: "\u5168\u90E8" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 2, maxHeight: 420, overflowY: "auto", fontSize: 11, fontFamily: "monospace" }, children: entries.map((e, i) => (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, borderTop: "1px solid var(--dsw-alias-border-l2)", paddingTop: 2 }, children: [
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", color: "var(--dsw-alias-label-tertiary)" }, children: e.ts.slice(5, 22) }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 34, color: e.ok ? "var(--dsw-alias-label-tertiary)" : "var(--dsw-state-danger)" }, children: e.ok ? "\u2713" : "\u2717" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `${e.transport} ${e.tool}${e.action ? " \xB7 " + e.action : ""}` }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 56, textAlign: "right", color: "var(--dsw-alias-label-tertiary)" }, children: e.durMs + "ms" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--dsw-state-danger)" }, children: e.err || "" })
    ] }, i)) }),
    entries.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u6682\u65E0\u8BB0\u5F55\u2014\u2014\u8C03\u51E0\u4E2A\u5DE5\u5177\u540E\u518D\u6765\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 } }, err)
  ] });
}
function CostPanel() {
  const [tab, setTab] = (0, import_react.useState)("projects");
  const [pid, setPid] = (0, import_react.useState)(null);
  const [projects, setProjects] = (0, import_react.useState)([]);
  const [err, setErr] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (tab === "projects" && pid === null) {
      api("/projects").then((j) => {
        setProjects(j.projects);
        setErr("");
      }).catch((e) => setErr(String(e)));
    }
  }, [tab, pid]);
  const tabBtn = (k, label) => (0, import_jsx_runtime.jsx)("button", {
    style: { ...btn, background: tab === k ? "var(--dsw-alias-state-business-primary)" : "var(--dsw-alias-bg-layer-2)", color: tab === k ? "var(--dsw-alias-label-primary-inverted)" : "var(--dsw-alias-label-primary)", border: "none" },
    onClick: () => {
      setTab(k);
      setPid(null);
    },
    children: label
  });
  return (0, import_jsx_runtime.jsxs)("div", {
    style: { height: "100%", width: "100%", padding: `${h(18)} ${h(16)}`, overflowY: "auto", background: "var(--dsw-alias-bg-base)", color: "var(--dsw-alias-label-primary)", boxSizing: "border-box" },
    children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: h(10) }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: h(8) }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: "\u9020\u4EF7\u5E93" }),
          tabBtn("projects", "\u9879\u76EE"),
          tabBtn("quotas", "\u5B9A\u989D"),
          tabBtn("resources", "\u5DE5\u6599\u673A"),
          tabBtn("logs", "\u65E5\u5FD7")
        ] }),
        tab === "projects" && pid !== null && (0, import_jsx_runtime.jsx)(ProjectDetail, { id: pid, onBack: () => setPid(null) }),
        tab === "projects" && pid === null && (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u70B9\u5F00\u9879\u76EE\u770B\u6E05\u5355\u4E0E\u73B0\u7B97\u6C47\u603B\uFF1B\u6279\u91CF\u5BFC\u5165\u4E0E\u89E3\u6790\u5F52\u7C7B\u8D70\u4F1A\u8BDD\u5DE5\u5177\uFF08cost_library\uFF09\u3002" }),
          projects.map((p) => (0, import_jsx_runtime.jsxs)("div", { style: { ...card, cursor: "pointer" }, onClick: () => setPid(p.id), children: [
            (0, import_jsx_runtime.jsx)("strong", { children: "#" + p.id }),
            (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: p.name }),
            (0, import_jsx_runtime.jsx)("span", { style: { color: "var(--dsw-alias-label-tertiary)", fontSize: 11, flex: "none" }, children: `\u6E05\u5355 ${p.itemCount} \u884C` })
          ] }, p.id))
        ] }),
        tab === "quotas" && (0, import_jsx_runtime.jsx)(QuotaTab, {}),
        tab === "resources" && (0, import_jsx_runtime.jsx)(ResourceTab, {}),
        tab === "logs" && (0, import_jsx_runtime.jsx)(LogTab, {}),
        err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err }),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: "\u7F16\u8F91\u4E0E\u5220\u9664\u5728\u6B64\u786E\u8BA4\u5373\u751F\u6548\uFF08\u6BCF\u7B14\u843D\u8BC1\u636E\u5361\uFF0C\u9020\u4EF7\u677F\u5757\u4F1A\u8BDD\u53EF\u7528 rollback \u56DE\u6EDA\uFF09\uFF1B\u6279\u91CF\u5BFC\u5165/\u89E3\u6790/\u7B97\u91CF\u8D70\u4F1A\u8BDD\u5DE5\u5177\u3002" })
      ] })
    ]
  });
}
function RailIcon() {
  return (0, import_jsx_runtime.jsx)("svg", {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    children: [
      (0, import_jsx_runtime.jsx)("path", { d: "M6 3h12l1 4H5l1-4Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M5 7h14v3a7 7 0 0 1-14 0V7Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M12 17v4" })
    ]
  });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, CostPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 40, label: "\u9020\u4EF7" }, RailIcon)
  );
  ctx.slots.inject(
    "conversation.view",
    () => ctx.slots.register({ name: "conversation.view", id: "cost-db", order: 35, label: () => "\u9020\u4EF7\u6570\u636E\u5E93" }, CostPanel)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_COST_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
