window.__ModuleLoader__.load({ id: 'gaea-modelcenter', factory: (require) => {
  (window).__GAEA_MODELCENTER__ = ((window).__GAEA_MODELCENTER__ || 0) + 1;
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

// client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-modelcenter";
var ROUTE = "/api/gaea-modelcenter";
var EFFORT_OPTIONS = [
  { value: "", label: "\u8DDF\u968F\u9ED8\u8BA4" },
  { value: "off", label: "off" },
  { value: "low", label: "low" },
  { value: "high", label: "high" },
  { value: "max", label: "max" }
];
var CAPABILITIES = [
  { id: "image", label: "\u751F\u56FE", hint: "\u7ED8\u68A6 / \u89D2\u8272\u5267\u7167", kind: "image" },
  { id: "vision", label: "\u8BC6\u56FE", hint: "\u89C6\u89C9\u7406\u89E3", kind: "llm" },
  { id: "tts", label: "\u8BED\u97F3\u5408\u6210", hint: "TTS", kind: "tts" },
  { id: "asr", label: "\u8BED\u97F3\u8BC6\u522B", hint: "STT / ASR", kind: "stt" },
  { id: "ocr", label: "\u6587\u5B57\u8BC6\u522B", hint: "OCR", kind: "ocr" },
  { id: "embed", label: "\u5411\u91CF", hint: "\u8BED\u4E49\u68C0\u7D22", kind: "embedding" },
  { id: "rerank", label: "\u7CBE\u6392", hint: "\u68C0\u7D22\u91CD\u6392", kind: "rerank" }
];
var KIND_META = {
  llm: { label: "\u5BF9\u8BDD", color: "var(--dsw-alias-state-business-primary)" },
  image: { label: "\u751F\u56FE", color: "#f59e0b" },
  tts: { label: "\u8BED\u97F3", color: "#2dd4bf" },
  stt: { label: "\u8BC6\u522B", color: "#38bdf8" },
  ocr: { label: "OCR", color: "#a78bfa" },
  rerank: { label: "\u7CBE\u6392", color: "#fb7185" },
  embedding: { label: "\u5411\u91CF", color: "#34d399" }
};
async function rpc(endpoint, payload = {}) {
  const resp = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload })
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const result = await resp.json();
  if (result.ok) return result.value;
  throw new Error(result.error && result.error.message || `${endpoint} failed`);
}
var h = (n) => `${Math.round(n * 10) / 10}px`;
function cardStyle() {
  return {
    background: "var(--dsw-alias-bg-layer-1)",
    border: "1px solid var(--dsw-alias-border-l2)",
    borderRadius: 10,
    padding: `${h(12)} ${h(14)}`
  };
}
function StatusLine({ status }) {
  if (!status || !status.connected && !status.error) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u672A\u63A2\u6D4B" });
  }
  if (status.connected) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        "\u8FDE\u901A \xB7 ",
        status.modelCount,
        " \u6A21\u578B \xB7 ",
        status.latencyMs,
        "ms \xB7 ",
        status.lastChecked
      ] })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "error", size: 6 }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-danger", title: status.error, children: [
      "\u5931\u8D25\uFF1A",
      status.error
    ] })
  ] });
}
function Select({ value, onChange, options, style }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "select",
    {
      className: "gmc-select",
      value,
      onChange: (e) => onChange(e.target.value),
      style: { width: "100%", ...style },
      children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.value, children: o.label }, o.value))
    }
  );
}
function ModelPicker({ value, onChange, models, providerId }) {
  const [manual, setManual] = (0, import_react.useState)(false);
  (0, import_react.useEffect)(() => {
    setManual(false);
  }, [providerId]);
  const known = models.some((m) => m.id === value);
  const freeText = manual || value !== "" && !known && models.length === 0;
  if (freeText) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value, onChange: (e) => onChange(e.target.value), placeholder: "\u6A21\u578B id\uFF08\u624B\u8F93\uFF09", className: "gmc-input" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
        setManual(false);
        if (models.length) onChange(models[0].id);
      }, children: "\u9009\u5355" })
    ] });
  }
  const options = [
    { value: "", label: value === "" ? "\u9009\u62E9\u6A21\u578B" : "\uFF08\u672A\u9009\uFF09" },
    ...models.map((m) => ({ value: m.id, label: m.label && m.label !== m.id ? `${m.label}\uFF08${m.id}\uFF09` : m.id })),
    ...value !== "" && !known ? [{ value, label: `${value}\uFF08\u5F53\u524D\uFF09` }] : [],
    { value: "__manual__", label: "\u270E \u624B\u8F93\u2026" }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    Select,
    {
      value,
      options,
      onChange: (v) => {
        if (v === "__manual__") setManual(true);
        else onChange(v);
      }
    }
  );
}
function BindingsTab({ bindingsSnap, providers, onChanged }) {
  const [drafts, setDrafts] = (0, import_react.useState)({});
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (!bindingsSnap) return;
    const next = {};
    for (const row of bindingsSnap.boards) {
      const cur = bindingsSnap.bindings[row.preset];
      next[row.preset] = {
        provider: cur?.provider || "",
        model: cur?.model || "",
        reasoningEffort: cur?.reasoningEffort || ""
      };
    }
    setDrafts(next);
  }, [bindingsSnap]);
  if (!bindingsSnap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u8BFB\u53D6\u4E2D\u2026" });
  const providerOptions = [
    { value: "", label: "\uFF08\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4\uFF09" },
    ...providers.map((p) => ({ value: p.id, label: p.name !== p.id ? `${p.name} \xB7 ${p.id}` : p.id }))
  ];
  const normRow = (d) => {
    if (!d || !d.provider || !d.model) return null;
    return { provider: d.provider, model: d.model, ...d.reasoningEffort ? { reasoningEffort: d.reasoningEffort } : {} };
  };
  const dirtyPresets = (bindingsSnap.boards || []).map((b) => b.preset).filter((preset) => {
    const eff = normRow(bindingsSnap.bindings[preset] ? { provider: bindingsSnap.bindings[preset].provider, model: bindingsSnap.bindings[preset].model, reasoningEffort: bindingsSnap.bindings[preset].reasoningEffort || "" } : void 0);
    const draft = normRow(drafts[preset]);
    return JSON.stringify(eff || null) !== JSON.stringify(draft || null);
  });
  const submitBindings = async (note) => {
    setBusy(true);
    setMsg("");
    try {
      const merged = { ...bindingsSnap?.bindings || {} };
      for (const [preset, draft] of Object.entries(drafts)) {
        const row = normRow(draft);
        if (!row) delete merged[preset];
        else merged[preset] = row;
      }
      await rpc("setBindings", { bindings: merged });
      setMsg(note);
      onChanged();
    } catch (e) {
      setMsg(`\u4FDD\u5B58\u5931\u8D25\uFF1A${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const save = () => void submitBindings("\u5DF2\u4FDD\u5B58\uFF1A\u65B0\u4F1A\u8BDD\u5373\u751F\u6548\uFF08\u7528\u6237\u624B\u9009\u4ECD\u4F18\u5148\uFF09");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: cardStyle(), children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "DSH \u539F\u751F\u8BBE\u7F6E\uFF1A\u6CA1\u6709\u7ED1\u5B9A\u7684\u9884\u8BBE\uFF08\u542B\u7F16\u7A0B\u677F\u5757 standard\uFF09\u8D70\u8FD9\u91CC\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
        bindingsSnap.defaultModel?.provider || "\u2014",
        " / ",
        bindingsSnap.defaultModel?.model || "\u2014"
      ] })
    ] }) }),
    bindingsSnap.boards.map((row) => {
      const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
      const provider = providers.find((p) => p.id === draft.provider);
      const eff = bindingsSnap.bindings[row.preset];
      const bound = !!eff;
      const rowDirty = (() => {
        const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
        return JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
      })();
      const setDraft = (patch) => setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }));
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { ...cardStyle(), ...rowDirty ? { borderColor: "var(--dsw-alias-state-warning, #f59e0b)" } : {} }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginBottom: h(8) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "baseline", flexWrap: "wrap" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: row.board }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
              "\u9884\u8BBE ",
              row.preset
            ] }),
            rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u672A\u4FDD\u5B58" }) : bound ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "info", children: [
              eff.provider,
              " / ",
              eff.model,
              eff.reasoningEffort ? ` \xB7 ${eff.reasoningEffort}` : ""
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u9ED8\u8BA4" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
            rowDirty && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                variant: "outline",
                disabled: busy,
                onClick: () => {
                  const cur = bindingsSnap.bindings[row.preset];
                  setDrafts((prev) => ({ ...prev, [row.preset]: { provider: cur?.provider || "", model: cur?.model || "", reasoningEffort: cur?.reasoningEffort || "" } }));
                },
                children: "\u64A4\u9500"
              }
            ),
            bound && !rowDirty && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                variant: "outline",
                disabled: busy,
                onClick: () => {
                  setDraft({ provider: "", model: "", reasoningEffort: "" });
                },
                children: "\u6062\u590D\u9ED8\u8BA4"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                disabled: busy || !rowDirty,
                onClick: () => void submitBindings(`${row.board} \u5DF2\u7ED1\u5B9A${draft.provider ? `\uFF1A${draft.provider}/${draft.model || "\uFF08\u672A\u9009\u6A21\u578B\uFF09"}` : "\u56DE\u9ED8\u8BA4"} \xB7 \u65B0\u4F1A\u8BDD\u751F\u6548`),
                children: "\u5E94\u7528"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid3", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u4F9B\u5E94\u5546" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              Select,
              {
                value: draft.provider,
                options: providerOptions,
                onChange: (v) => setDraft({ provider: v, model: "" })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ModelPicker,
              {
                value: draft.model,
                models: provider?.models || [],
                providerId: draft.provider,
                onChange: (v) => setDraft({ model: v })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u63A8\u7406\u6863" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              Select,
              {
                value: draft.reasoningEffort,
                options: EFFORT_OPTIONS,
                onChange: (v) => setDraft({ reasoningEffort: v })
              }
            )
          ] })
        ] }),
        provider?.error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u6A21\u578B\u76EE\u5F55\u8BFB\u53D6\u5931\u8D25\uFF1A",
          provider.error
        ] })
      ] }, row.preset);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(10), alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", onClick: save, disabled: busy, children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : dirtyPresets.length ? `\u4FDD\u5B58\u7ED1\u5B9A\uFF08${dirtyPresets.length} \u5904\u672A\u4FDD\u5B58\uFF09` : "\u4FDD\u5B58\u7ED1\u5B9A" }),
      msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: msg })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u4E0B\u62C9\u53EA\u662F\u8349\u7A3F\u2014\u2014\u9010\u884C\u300C\u5E94\u7528\u300D\u6216\u6B64\u5904\u300C\u4FDD\u5B58\u7ED1\u5B9A\u300D\u540E\u624D\u751F\u6548\uFF1B\u751F\u6548\u503C\u89C1\u884C\u9996\u6807\u7B7E\u3002\u624B\u52A8\u5728\u4F1A\u8BDD\u91CC\u6362\u8FC7\u6A21\u578B\u7684\u4F1A\u8BDD\u4EE5\u7528\u6237\u4E3A\u51C6\uFF0C\u7ED1\u5B9A\u53EA\u9489\u65B0\u4F1A\u8BDD\u3002\u5019\u9009\u4E0E\u539F\u751F\u300C\u6A21\u578B\u300D\u8BBE\u7F6E\u9875\u540C\u6E90\u3002" })
  ] });
}
function CapabilitiesTab({ engines, caps, onChanged }) {
  const [editing, setEditing] = (0, import_react.useState)("");
  const [draft, setDraft] = (0, import_react.useState)({ engine: "", model: "" });
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [openKinds, setOpenKinds] = (0, import_react.useState)({ image: true, tts: true });
  const byKind = {};
  for (const e of engines) {
    for (const m of e.models || []) {
      const kind = m.kind || "llm";
      (byKind[kind] = byKind[kind] || []).push({ engine: e.id, engineLabel: e.label, model: m });
    }
  }
  const startEdit = (capId) => {
    const cur = caps?.[capId] || {};
    setEditing(capId);
    setDraft({ engine: cur.engine || "", model: cur.model || "" });
  };
  const save = async (capId) => {
    setBusy(true);
    try {
      await rpc("setCapability", { capability: capId, engine: draft.engine, model: draft.model });
      setEditing("");
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u80FD\u529B\u5305\u7ED1\u5B9A\u51B3\u5B9A\u5404\u57DF\u7528\u54EA\u4E2A\u5F15\u64CE\u7684\u54EA\u4E2A\u6A21\u578B\uFF1B\u6D88\u8D39\u65B9\uFF08\u5267\u7167\u3001\u8BC6\u56FE\u3001\u68C0\u7D22\u2026\uFF09\u76F4\u63A5\u8BFB\u7ED1\u5B9A\u6587\u4EF6\uFF0C\u6539\u5B8C\u5373\u751F\u6548\u3002\u7559\u7A7A=\u672A\u7ED1\u5B9A\u3002" }),
    CAPABILITIES.map((cap) => {
      const cur = caps?.[cap.id] || {};
      const editingThis = editing === cap.id;
      const pool = engines.find((e) => e.id === draft.engine)?.models || [];
      const filtered = pool.filter((m) => (m.kind || "llm") === cap.kind || cap.kind === "llm");
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "baseline" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: cap.label }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: cap.hint })
          ] }),
          !editingThis ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: cur.engine ? `${cur.engine} / ${cur.model || "\uFF08\u672A\u9009\u6A21\u578B\uFF09"}` : "\u672A\u7ED1\u5B9A" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => startEdit(cap.id), children: "\u7ED1\u5B9A" })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy, onClick: () => void save(cap.id), children: "\u4FDD\u5B58" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => setEditing(""), children: "\u53D6\u6D88" })
          ] })
        ] }),
        editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid2", style: { marginTop: h(8) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u5F15\u64CE" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              Select,
              {
                value: draft.engine,
                onChange: (v) => setDraft({ engine: v, model: "" }),
                options: [{ value: "", label: "\uFF08\u672A\u7ED1\u5B9A\uFF09" }, ...engines.filter((e) => e.enabled).map((e) => ({ value: e.id, label: e.label }))]
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
              "\u6A21\u578B\uFF08",
              cap.kind,
              " \u7C7B\uFF09"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ModelPicker,
              {
                value: draft.model,
                models: filtered.map((m) => ({ id: m.id, label: m.id })),
                providerId: draft.engine,
                onChange: (v) => setDraft({ model: v })
              }
            )
          ] })
        ] })
      ] }, cap.id);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600, marginTop: h(6) }, children: "\u6A21\u578B\u76EE\u5F55\uFF08\u6309\u80FD\u529B\u5206\u7C7B\uFF09" }),
    Object.entries(byKind).sort(([a], [b]) => a.localeCompare(b)).map(([kind, rows]) => {
      const meta = KIND_META[kind] || { label: kind, color: "var(--dsw-alias-label-secondary)" };
      const open = openKinds[kind] !== false;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gmc-linkish", onClick: () => setOpenKinds((p) => ({ ...p, [kind]: !open })), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: meta.color }, children: "\u25CF" }),
          " ",
          meta.label,
          "\uFF08",
          rows.length,
          "\uFF09",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: open ? "\u6536\u8D77" : "\u5C55\u5F00" })
        ] }),
        open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-chips", children: rows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-chip", title: `${r.engineLabel} \xB7 ${r.model.id}`, children: [
          r.model.id,
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
            " \xB7 ",
            r.engineLabel
          ] })
        ] }, r.engine + "/" + r.model.id)) })
      ] }, kind);
    }),
    engines.every((e) => !(e.models || []).length) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u8FD8\u6CA1\u6709\u5F15\u64CE\u62C9\u5230\u6A21\u578B\u76EE\u5F55\u2014\u2014\u53BB\u300C\u5F15\u64CE\u7BA1\u7406\u300D\u9875\u7B7E\u70B9\u300C\u6D4B\u8BD5\u8FDE\u63A5\u300D\u6216\u300C\u5237\u65B0\u76EE\u5F55\u300D\u3002" })
  ] });
}
function EnginesTab({ engines, keyFlags, onChanged }) {
  const [busyId, setBusyId] = (0, import_react.useState)("");
  const [msg, setMsg] = (0, import_react.useState)("");
  const [urlDrafts, setUrlDrafts] = (0, import_react.useState)({});
  const [keyDrafts, setKeyDrafts] = (0, import_react.useState)({});
  const [keyOpen, setKeyOpen] = (0, import_react.useState)({});
  const [customForm, setCustomForm] = (0, import_react.useState)({ name: "", baseUrl: "", apiKey: "" });
  const [localRows, setLocalRows] = (0, import_react.useState)([]);
  const [xaiAuth, setXaiAuth] = (0, import_react.useState)(null);
  const [whirl, setWhirl] = (0, import_react.useState)(null);
  const probe = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("probeLocal");
      setLocalRows(v.local || []);
    } catch {
    }
  }, []);
  const pullWhirl = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("whirlStatus");
      setWhirl(v);
    } catch {
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void probe();
    void pullWhirl();
    rpc("xaiAuthStatus").then((v) => setXaiAuth(v)).catch(() => {
    });
  }, [probe, pullWhirl]);
  const act = async (id, endpoint, extra = {}, note) => {
    setBusyId(id + endpoint);
    setMsg("");
    try {
      await rpc(endpoint, { id, ...extra });
      if (note) setMsg(note);
      onChanged();
    } catch (e) {
      setMsg(`${id}: ${e?.message || e}`);
    } finally {
      setBusyId("");
    }
  };
  const needsKey = (e) => ["xai", "deepseek", "glm", "opencode-go", "custom"].includes(e.type);
  const customs = engines.filter((e) => e.type === "custom");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(10), alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
        void onChanged();
        void probe();
      }, children: "\u91CD\u65B0\u63A2\u6D4B" }),
      msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: msg })
    ] }),
    engines.map((e) => {
      const urlDraft = urlDrafts[e.id] ?? e.baseUrl;
      const dirtyUrl = urlDraft !== e.baseUrl;
      const busy = busyId !== "";
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginBottom: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: e.label }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
              e.type,
              e.isLocal ? " \xB7 \u672C\u5730" : ""
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusLine, { status: e.status })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u542F\u7528" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Switch, { checked: !!e.enabled, label: `${e.label} \u542F\u7528`, onChange: (v) => void act(e.id, "saveEngine", { enabled: v }, void 0) })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginBottom: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Input,
            {
              value: urlDraft,
              onChange: (ev) => setUrlDrafts((p) => ({ ...p, [e.id]: ev.target.value })),
              className: "gmc-input",
              "aria-label": `${e.label} \u5730\u5740`
            }
          ),
          dirtyUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy, onClick: () => void act(e.id, "saveEngine", { baseUrl: urlDraft }, "\u5730\u5740\u5DF2\u4FDD\u5B58").then(() => setUrlDrafts((p) => ({ ...p, [e.id]: urlDraft }))), children: "\u5B58\u5730\u5740" })
        ] }),
        e.type === "glm" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginBottom: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u7AEF\u70B9\uFF1A" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: e.baseUrl.indexOf("/coding/") > 0 ? "outline" : "primary",
              disabled: busy,
              onClick: () => void act(e.id, "saveEngine", { baseUrl: "https://open.bigmodel.cn/api/paas/v4" }, "\u6807\u51C6\u7AEF\u70B9"),
              children: "\u6807\u51C6"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: e.baseUrl.indexOf("/coding/") > 0 ? "primary" : "outline",
              disabled: busy,
              onClick: () => void act(e.id, "saveEngine", { baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4" }, "\u7F16\u7801\u5957\u9910\u7AEF\u70B9"),
              children: "\u7F16\u7801\u5957\u9910"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center", flexWrap: "wrap" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "testEngine", {}, void 0).catch(() => {
            onChanged();
          }), children: busyId === e.id + "testEngine" ? "\u6D4B\u8BD5\u4E2D\u2026" : "\u6D4B\u8BD5\u8FDE\u63A5" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "refreshEngine", {}, `\u5DF2\u62C9\u53D6\u76EE\u5F55`).catch((err) => setMsg(`${e.id}: ${err?.message || err}`)), children: "\u5237\u65B0\u76EE\u5F55" }),
          e.defaultModel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
            "\u9ED8\u8BA4\u6A21\u578B ",
            e.defaultModel
          ] }),
          needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] })), children: [
            "Key",
            keyFlags[e.id] ? "\u5DF2\u8BBE \u2713" : "\u672A\u8BBE"
          ] })
        ] }),
        e.id === "xai" && xaiAuth && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", style: { marginTop: h(4) }, children: xaiAuth.mode === "subscription-oauth" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
          " \u8BA2\u9605 OAuth \u5DF2\u5C31\u7EEA\uFF08dsh-xai-oauth \u63D2\u4EF6\u6258\u7BA1\uFF0C\u81EA\u52A8\u7EED\u671F\uFF09",
          xaiAuth.expiresAt ? ` \xB7 \u4EE4\u724C\u6709\u6548\u671F\u81F3 ${new Date(xaiAuth.expiresAt).toLocaleString()}` : ""
        ] }) : xaiAuth.mode === "api-key" ? "API Key \u6A21\u5F0F\uFF08\u9762\u677F\u624B\u8D34\uFF09" : xaiAuth.mode === "env" ? "XAI_API_KEY \u73AF\u5883\u53D8\u91CF\u6A21\u5F0F" : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "\u672A\u63A5\u5165 \u2014\u2014 \u7528 SuperGrok / X Premium \u8BA2\u9605\u767B\u5F55\uFF1A\u8BBE\u7F6E \u2192 \u6A21\u578B\u63D0\u4F9B\u65B9 \u2192 xAI\uFF08Grok/X\uFF09\uFF1B\u6216\u5728\u4E0B\u65B9\u624B\u8D34 API Key" }) }),
        keyOpen[e.id] && needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginTop: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Input,
            {
              type: "password",
              value: keyDrafts[e.id] ?? "",
              onChange: (ev) => setKeyDrafts((p) => ({ ...p, [e.id]: ev.target.value })),
              placeholder: keyFlags[e.id] ? "\u5DF2\u4FDD\u5B58\uFF08\u8F93\u5165\u65B0\u503C\u8986\u76D6\uFF0C\u7559\u7A7A\u4E0D\u52A8\uFF09" : "\u7C98\u8D34 API Key",
              className: "gmc-input",
              "aria-label": `${e.label} API Key`
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy, onClick: () => void act(e.id, "setKey", { engine: e.id, key: keyDrafts[e.id] ?? "" }, "Key \u5DF2\u4FDD\u5B58\uFF08\u51ED\u636E\u4F53\u7CFB\u6258\u7BA1\uFF09").then(() => setKeyDrafts((p) => ({ ...p, [e.id]: "" }))), children: "\u5B58 Key" }),
          keyFlags[e.id] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "setKey", { engine: e.id, key: "" }, "Key \u5DF2\u6E05\u9664"), children: "\u6E05\u9664" })
        ] })
      ] }, e.id);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600, marginBottom: h(6) }, children: "\u6DFB\u52A0\u81EA\u5B9A\u4E49\u5F15\u64CE\uFF08OpenAI \u517C\u5BB9\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid3", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.name, onChange: (e) => setCustomForm((p) => ({ ...p, name: e.target.value })), placeholder: "\u540D\u79F0", className: "gmc-input" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.baseUrl, onChange: (e) => setCustomForm((p) => ({ ...p, baseUrl: e.target.value })), placeholder: "https://\u2026/v1", className: "gmc-input" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { type: "password", value: customForm.apiKey, onChange: (e) => setCustomForm((p) => ({ ...p, apiKey: e.target.value })), placeholder: "API Key\uFF08\u53EF\u7A7A\uFF09", className: "gmc-input" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: h(8) }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Button,
        {
          size: "sm",
          disabled: busyId !== "" || !customForm.name || !customForm.baseUrl,
          onClick: () => void act("custom", "addCustomEngine", { ...customForm }, "\u5DF2\u6DFB\u52A0").then(() => setCustomForm({ name: "", baseUrl: "", apiKey: "" })),
          children: "\u6DFB\u52A0"
        }
      ) }),
      customs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(8), gap: h(6) }, children: customs.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: c.label }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: c.baseUrl }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busyId !== "", onClick: () => void act(c.id, "removeCustomEngine", {}, "\u5DF2\u5220\u9664"), children: "\u5220\u9664" })
      ] }, c.id)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u8FDB\u7A0B\u6258\u7BA1\uFF08WHIRL\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busyId !== "", onClick: () => {
            setBusyId("whirl-start");
            rpc("whirlStart", { profile: "qwen35_whirl" }).then((v) => setMsg(v.ok ? `WHIRL \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 qwen35_whirl` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
              setBusyId("");
              void pullWhirl();
              void probe();
            });
          }, children: busyId === "whirl-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D 35B\uFF0C\u81F3\u591A 5 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busyId !== "" || !(whirl && whirl.running),
              onClick: () => {
                setBusyId("whirl-stop");
                rpc("whirlStop").then((v) => setMsg(v.ok ? "WHIRL \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullWhirl();
                  void probe();
                });
              },
              children: busyId === "whirl-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void pullWhirl(), children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: whirl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: whirl.ready ? "done" : whirl.running ? "ongoing" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "qwen35_whirl \xB7 8126 \xB7 ",
            whirl.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(whirl.served || []).join(", ")}\uFF09` : whirl.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
          ] }),
          whirl.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u542F\u52A8\u5373\u5360\u7528\u663E\u5B58\u8DD1 35B\uFF088060S \u5B9E\u6D4B 102 tok/s\uFF0Cllama \u7684 1.91 \u500D\uFF09\uFF1B\u6A21\u578B id qwen35_whirl \u8FDB\u5BF9\u8BDD\u8DEF\u7531\uFF08\u5F15\u64CE\u8FD0\u884C\u65F6\u7ED1\u5B9A\u4E0B\u62C9\u51FA\u73B0 WHIRL\uFF09\u3002",
          whirl.paths && !whirl.paths.binExists ? ` whirl-server.exe \u7F3A\u5931\uFF08${whirl.paths.bin}\uFF09` : "",
          whirl.paths && !whirl.paths.modelExists ? ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${whirl.paths.model}\uFF09` : ""
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginTop: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u63A2\u6D3B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void probe(), children: "\u63A2\u6D3B" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: [
        localRows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: r.up ? "done" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: r.label }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: r.baseUrl }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: r.up ? `up \xB7 ${r.latencyMs}ms` : "down" })
        ] }, r.id)),
        !localRows.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u63A2\u6D3B\u4E2D\u2026" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", style: { marginTop: h(6) }, children: "strata/llama \u8FDB\u7A0B\u6258\u7BA1\u5F85\u540E\u7EED\u540C\u6784\u8FC1\u5165\uFF1B\u65E0\u7A7A\u95F2\u81EA\u52A8\u505C\uFF08\u5BF9\u8BDD\u6D41\u91CF\u5728 DSH \u4FA7\uFF0C\u5BBF\u4E3B\u770B\u4E0D\u5230\u7528\u91CF\uFF09\uFF0C\u505C\u6B62\u8BF7\u7528\u4E0A\u65B9\u6309\u94AE\u3002" })
    ] })
  ] });
}
function ModelCenterPanel() {
  const [tab, setTab] = (0, import_react.useState)("bindings");
  const [bindingsSnap, setBindingsSnap] = (0, import_react.useState)(null);
  const [providers, setProviders] = (0, import_react.useState)([]);
  const [engines, setEngines] = (0, import_react.useState)([]);
  const [caps, setCaps] = (0, import_react.useState)(null);
  const [keyFlags, setKeyFlags] = (0, import_react.useState)({});
  const [error, setError] = (0, import_react.useState)("");
  const pullBindings = (0, import_react.useCallback)(async () => {
    try {
      const [b, m] = await Promise.all([rpc("getBindings"), rpc("getModels")]);
      setBindingsSnap(b);
      setProviders(m.providers || []);
    } catch (e) {
      setError(String(e?.message || e));
    }
  }, []);
  const pullEngines = (0, import_react.useCallback)(async () => {
    try {
      const [e, k, c] = await Promise.all([rpc("listEngines"), rpc("listKeys"), rpc("listCapabilities")]);
      setEngines(e.engines || []);
      setKeyFlags(k.keys || {});
      setCaps(c.capabilities || {});
    } catch (e) {
      setError(String(e?.message || e));
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void pullBindings();
    void pullEngines();
  }, [pullBindings, pullEngines]);
  (0, import_react.useEffect)(() => {
    if (tab === "bindings") void pullBindings();
    else void pullEngines();
  }, [tab, pullBindings, pullEngines]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS_TEXT }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-wrap", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-row", style: { alignItems: "baseline", gap: h(10), justifyContent: "space-between" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { alignItems: "baseline", gap: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 20, fontWeight: 650 }, children: "\u6A21\u578B\u4E2D\u5FC3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "Gaea V5 \xB7 \u5F15\u64CE \xB7 \u7ED1\u5B9A \xB7 \u80FD\u529B" })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.SegmentedTabs,
        {
          items: [
            { value: "bindings", id: "gmc-tab-bindings", panelId: "gmc-panel-bindings", label: "\u677F\u5757\u7ED1\u5B9A" },
            { value: "models", id: "gmc-tab-models", panelId: "gmc-panel-models", label: "\u6A21\u578B\u4E00\u89C8" },
            { value: "engines", id: "gmc-tab-engines", panelId: "gmc-panel-engines", label: "\u5F15\u64CE\u7BA1\u7406" }
          ],
          value: tab,
          onChange: (id) => setTab(id),
          label: "\u6A21\u578B\u4E2D\u5FC3\u9875\u7B7E"
        }
      ),
      error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-danger", children: error }),
      tab === "bindings" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BindingsTab, { bindingsSnap, providers, onChanged: () => void pullBindings() }),
      tab === "models" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CapabilitiesTab, { engines, caps, onChanged: () => void pullEngines() }),
      tab === "engines" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EnginesTab, { engines, keyFlags, onChanged: () => void pullEngines() })
    ] })
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 9h6v6H9Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5" })
  ] });
}
var CSS_TEXT = `
.gmc-root{height:100%;width:100%;overflow-y:auto;display:flex;flex-direction:column;align-items:center;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box;}
.gmc-wrap{width:100%;max-width:860px;display:flex;flex-direction:column;gap:${h(14)};padding:${h(28)} ${h(20)} ${h(40)};box-sizing:border-box;}
.gmc-stack{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-row{display:flex;}
.gmc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(10)};}
.gmc-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:${h(10)};}
.gmc-field{display:flex;flex-direction:column;gap:${h(4)};font-size:12px;}
.gmc-dim{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.gmc-danger{color:var(--dsw-alias-state-danger, #e5484d);font-size:12px;}
.gmc-select{height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:12px;}
.gmc-input{font-size:12px;}
.gmc-chips{display:flex;flex-wrap:wrap;gap:${h(6)};margin-top:${h(8)};}
.gmc-chip{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:${h(3)} ${h(8)};font-size:12px;background:var(--dsw-alias-bg-layer-2);}
.gmc-linkish{background:none;border:none;padding:0;color:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;gap:${h(8)};align-items:center;}
@media (max-width:720px){.gmc-grid3{grid-template-columns:1fr;}.gmc-grid2{grid-template-columns:1fr;}}
`;
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ModelCenterPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 51, label: "\u6A21\u578B\u4E2D\u5FC3" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_MODELCENTER_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
