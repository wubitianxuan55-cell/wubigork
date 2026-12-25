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

// plugins/gaea-modelcenter/client/index.tsx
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
var TAB_META = {
  bindings: { label: "\u677F\u5757\u7ED1\u5B9A", title: "\u4F1A\u8BDD\u8DEF\u7531", description: "\u4E3A\u6BCF\u4E2A\u677F\u5757\u9884\u8BBE\u56FA\u5B9A\u9ED8\u8BA4\u6A21\u578B\u3002" },
  models: { label: "\u6A21\u578B\u4E00\u89C8", title: "\u80FD\u529B\u4E0E\u76EE\u5F55", description: "\u914D\u7F6E\u56FE\u7247\u3001\u89C6\u89C9\u3001\u8BED\u97F3\u4E0E\u68C0\u7D22\u80FD\u529B\u3002" },
  engines: { label: "\u5F15\u64CE\u7BA1\u7406", title: "\u5F15\u64CE\u8FDE\u63A5", description: "\u7BA1\u7406\u4E91\u7AEF\u51ED\u636E\u3001\u672C\u5730\u670D\u52A1\u4E0E\u6A21\u578B\u76EE\u5F55\u3002" }
};
var KIND_META = {
  llm: { label: "\u5BF9\u8BDD", color: "var(--dsw-alias-state-business-primary)" },
  image: { label: "\u751F\u56FE", color: "var(--gmc-warn)" },
  tts: { label: "\u8BED\u97F3", color: "var(--gmc-ok)" },
  stt: { label: "\u8BC6\u522B", color: "var(--dsw-alias-state-business-primary)" },
  ocr: { label: "OCR", color: "var(--dsw-alias-label-secondary)" },
  rerank: { label: "\u7CBE\u6392", color: "var(--gmc-danger)" },
  embedding: { label: "\u5411\u91CF", color: "var(--gmc-ok)" }
};
var PRESET_DISPLAY_NAME = {
  ptc: "\u7A0B\u5E8F\u5316\u8C03\u7528",
  minimal: "\u6781\u7B80",
  cordis: "\u5185\u6838\u5F00\u53D1"
};
function presetDisplayName(row) {
  return PRESET_DISPLAY_NAME[row.preset] || row.board || row.preset;
}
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
function TabIcon({ tab, size = 15 }) {
  if (tab === "bindings") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size });
  if (tab === "models") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLayersOutlineRegular, { size });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRemoteConnectionOutlineRegular, { size });
}
function StatusLine({ status }) {
  if (!status || !status.connected && !status.error) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "idle", size: 6 }),
      "\u672A\u63A2\u6D4B"
    ] });
  }
  if (status.connected) {
    const viaRoute = typeof status.via === "string" && status.via.startsWith("route:") ? status.via.slice(6) : "";
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status is-ok", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        "\u8FDE\u901A",
        viaRoute ? `\uFF08\u7ECF\u5BF9\u8BDD\u8DEF\u7531 ${viaRoute}\uFF09` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status-meta", children: [
        status.modelCount ?? 0,
        " \u6A21\u578B \xB7 ",
        status.latencyMs ?? 0,
        "ms"
      ] })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status is-error", title: status.error, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "error", size: 6 }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FDE\u63A5\u5931\u8D25" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-status-meta", children: status.error })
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
    { value: "__manual__", label: "\u624B\u8F93\u6A21\u578B ID" }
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
var issueNote = (issue) => {
  if (issue.kind === "not-in-catalog") {
    return `\u7ED1\u5B9A\u65E0\u6548\uFF1A${issue.provider}/${issue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55${issue.candidates.length ? `\uFF08\u73B0\u6709\uFF1A${issue.candidates.join("\u3001")}\uFF09` : ""}\u3002\u65B0\u4F1A\u8BDD\u4F1A\u5148\u7528\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B\uFF0C\u8BF7\u6539\u9009\u3002`;
  }
  if (issue.kind === "provider-unregistered") return `\u8DEF\u7531 ${issue.provider} \u5F53\u524D\u672A\u6CE8\u518C\uFF08\u5F15\u64CE\u672A\u542F\u52A8\u6216\u672A\u914D\u7F6E\uFF1F\uFF09\uFF0C\u65B0\u4F1A\u8BDD\u5148\u4E0D\u7ED1\u5B9A\u3002`;
  return `\u6A21\u578B\u76EE\u5F55\u6682\u65F6\u8BFB\u4E0D\u51FA\uFF08${issue.detail || "\u76EE\u5F55\u4E3A\u7A7A"}\uFF09\uFF0C\u8FD9\u6761\u7ED1\u5B9A\u662F\u5426\u6709\u6548\u5F85\u5B9A\u3002`;
};
function BindingsTab({ bindingsSnap, providers, onChanged }) {
  const [drafts, setDrafts] = (0, import_react.useState)({});
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  const [selectedPreset, setSelectedPreset] = (0, import_react.useState)("");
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
  (0, import_react.useEffect)(() => {
    if (!bindingsSnap) return;
    const boardIds = new Set(bindingsSnap.boards.map((row) => row.preset));
    setSelectedPreset((current) => {
      if (current && boardIds.has(current)) return current;
      const broken = (bindingsSnap.issues || []).find((issue) => boardIds.has(issue.preset));
      return broken?.preset || bindingsSnap.boards[0]?.preset || "";
    });
  }, [bindingsSnap]);
  if (!bindingsSnap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u8BFB\u53D6\u4E2D\u2026" });
  const issues = bindingsSnap.issues || [];
  const defaultIssue = issues.find((issue) => issue.preset === "(default)");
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
  const incomplete = (d) => !!d && !!d.provider && !d.model;
  const submitBindings = async (note) => {
    setBusy(true);
    setMsg("");
    try {
      const merged = { ...bindingsSnap?.bindings || {} };
      let skipped = 0;
      for (const [preset, draft] of Object.entries(drafts)) {
        if (incomplete(draft)) {
          if (merged[preset]) skipped += 1;
          continue;
        }
        const row = normRow(draft);
        if (!row) delete merged[preset];
        else merged[preset] = row;
      }
      await rpc("setBindings", { bindings: merged });
      setMsg(skipped ? `${note} \xB7 ${skipped} \u884C\u9009\u4E86\u4F9B\u5E94\u5546\u672A\u9009\u6A21\u578B\uFF0C\u672A\u63D0\u4EA4\uFF08\u539F\u7ED1\u5B9A\u4FDD\u7559\uFF09` : note);
      onChanged();
    } catch (e) {
      setMsg(`\u4FDD\u5B58\u5931\u8D25\uFF1A${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const save = () => void submitBindings("\u5DF2\u4FDD\u5B58\uFF1A\u65B0\u4F1A\u8BDD\u5373\u751F\u6548\uFF08\u7528\u6237\u624B\u9009\u4ECD\u4F18\u5148\uFF09");
  const selectedRow = bindingsSnap.boards.find((row) => row.preset === selectedPreset) || bindingsSnap.boards[0];
  const renderEditor = (row) => {
    const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
    const provider = providers.find((item) => item.id === draft.provider);
    const eff = bindingsSnap.bindings[row.preset];
    const bound = !!eff;
    const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
    const rowDirty = JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
    const issue = rowDirty ? void 0 : issues.find((item) => item.preset === row.preset);
    const invalid = issue?.kind === "not-in-catalog";
    const setDraft = (patch) => setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }));
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-binding-card is-editor${bound ? " is-bound" : " is-default"}${rowDirty ? " is-dirty" : ""}${invalid ? " is-invalid" : ""}`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-editor-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-id", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-board-glyph", "aria-hidden": "true", children: presetDisplayName(row).slice(0, 1) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-ident", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-binding-name", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: presetDisplayName(row) }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u53EA\u5F71\u54CD\u8FD9\u4E2A\u677F\u5757\u7684\u65B0\u4F1A\u8BDD\uFF1B\u4F1A\u8BDD\u5185\u624B\u9009\u6A21\u578B\u4ECD\u4F18\u5148\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions gmc-editor-actions", children: [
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
              onClick: () => setDraft({ provider: "", model: "", reasoningEffort: "" }),
              children: "\u6062\u590D\u9ED8\u8BA4"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              disabled: busy || !rowDirty || !!draft.provider && !draft.model,
              onClick: () => void submitBindings(`${presetDisplayName(row)} \u5DF2\u7ED1\u5B9A${draft.provider ? `\uFF1A${draft.provider}/${draft.model}` : "\u56DE\u9ED8\u8BA4"} \xB7 \u65B0\u4F1A\u8BDD\u751F\u6548`),
              children: "\u5E94\u7528"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-editor-status", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F53\u524D\u751F\u6548" }),
        rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u8349\u7A3F\u5C1A\u672A\u4FDD\u5B58" }) : bound ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: invalid ? "danger" : issue ? "warning" : "info", children: [
          eff.provider,
          " / ",
          eff.model,
          eff.reasoningEffort ? ` \xB7 ${eff.reasoningEffort}` : ""
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
          "\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4 \xB7 ",
          bindingsSnap.defaultModel?.provider || "\u672A\u8BBE\u7F6E",
          " / ",
          bindingsSnap.defaultModel?.model || "\u672A\u8BBE\u7F6E"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-controls gmc-grid3", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u4F9B\u5E94\u5546" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { value: draft.provider, options: providerOptions, onChange: (v) => setDraft({ provider: v, model: "", reasoningEffort: "" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u6A21\u578B" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ModelPicker, { value: draft.model, models: provider?.models || [], providerId: draft.provider, onChange: (v) => setDraft({ model: v, reasoningEffort: "" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u63A8\u7406\u6863" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { value: draft.reasoningEffort, options: EFFORT_OPTIONS, onChange: (v) => setDraft({ reasoningEffort: v }) })
        ] })
      ] }),
      draft.provider && !draft.model && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-binding-warning", children: "\u9009\u4E86\u4F9B\u5E94\u5546\u540E\u8FD8\u9700\u9009\u6A21\u578B" }),
      provider?.error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-feedback", children: [
        "\u6A21\u578B\u76EE\u5F55\u8BFB\u53D6\u5931\u8D25\uFF1A",
        provider.error
      ] }),
      issue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gmc-binding-feedback${invalid ? " is-danger" : ""}`, role: invalid ? "alert" : void 0, children: issueNote(issue) })
    ] });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-bindings-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-default-route", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-default-route-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size: 16 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-default-route-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-default-route-title", children: "\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u6CA1\u6709\u5355\u72EC\u7ED1\u5B9A\uFF0C\u6216\u628A\u677F\u5757\u6062\u590D\u9ED8\u8BA4\u65F6\uFF0C\u7531\u8FD9\u6761\u8DEF\u5F84\u515C\u5E95\u3002" }),
        defaultIssue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            className: `gmc-inline-alert${defaultIssue.kind === "not-in-catalog" ? " is-danger" : ""}`,
            role: defaultIssue.kind === "not-in-catalog" ? "alert" : void 0,
            children: defaultIssue.kind === "not-in-catalog" ? `\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B ${defaultIssue.provider}/${defaultIssue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55\u3002\u672A\u7ED1\u5B9A\u7684\u677F\u5757\u65B0\u4F1A\u8BDD\u4F1A\u843D\u5230\u300C\u8BF7\u9009\u62E9\u6A21\u578B\u300D\uFF0C\u8BF7\u5230\u8BBE\u7F6E\u9875\u6539\u9ED8\u8BA4\u6A21\u578B\u3002` : issueNote(defaultIssue)
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-default-route-value", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: defaultIssue?.kind === "not-in-catalog" ? "danger" : "outline", children: [
        bindingsSnap.defaultModel?.provider || "\u672A\u8BBE\u7F6E",
        " / ",
        bindingsSnap.defaultModel?.model || "\u672A\u8BBE\u7F6E"
      ] }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-desk", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gmc-board-rail", "aria-label": "\u9884\u8BBE\u8DEF\u7531\u5217\u8868", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-board-rail-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4F1A\u8BDD\u5165\u53E3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              bindingsSnap.boards.length,
              " \u6761\u8DEF\u7531"
            ] })
          ] }),
          dirtyPresets.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: [
            dirtyPresets.length,
            " \u672A\u4FDD\u5B58"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-board-list", children: bindingsSnap.boards.map((row) => {
          const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
          const eff = bindingsSnap.bindings[row.preset];
          const bound = !!eff;
          const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
          const rowDirty = JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
          const issue = rowDirty ? void 0 : issues.find((item) => item.preset === row.preset);
          const invalid = issue?.kind === "not-in-catalog";
          const active = selectedRow?.preset === row.preset;
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: `gmc-board-item${active ? " is-active" : ""}${rowDirty ? " is-dirty" : ""}${invalid ? " is-invalid" : ""}`,
              "aria-pressed": active,
              onClick: () => setSelectedPreset(row.preset),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-board-glyph", "aria-hidden": "true", children: presetDisplayName(row).slice(0, 1) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-board-item-copy", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: presetDisplayName(row) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: rowDirty ? "\u6709\u5C1A\u672A\u5E94\u7528\u7684\u4FEE\u6539" : bound ? `${eff.provider} / ${eff.model}` : "\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4" })
                ] }),
                rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gmc-board-flag is-dirty", title: "\u672A\u4FDD\u5B58" }) : invalid ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gmc-board-flag is-invalid", title: "\u7ED1\u5B9A\u5931\u6548" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: `gmc-board-flag${bound ? " is-bound" : ""}`, title: bound ? "\u5DF2\u5355\u72EC\u7ED1\u5B9A" : "\u8DDF\u968F\u9ED8\u8BA4" })
              ]
            },
            row.preset
          );
        }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gmc-binding-editor", "aria-label": "\u7F16\u8F91\u6240\u9009\u677F\u5757\u8DEF\u7531", children: selectedRow ? renderEditor(selectedRow) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u5F53\u524D\u6CA1\u6709\u53EF\u7BA1\u7406\u7684\u9884\u8BBE\u3002" }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-savebar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u8DEF\u7531\u8349\u7A3F" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: dirtyPresets.length ? `${dirtyPresets.length} \u4E2A\u9884\u8BBE\u5C1A\u672A\u4FDD\u5B58` : "\u5F53\u524D\u7ED1\u5B9A\u5747\u5DF2\u751F\u6548" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", onClick: save, disabled: busy, children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : dirtyPresets.length ? `\u4FDD\u5B58\u5168\u90E8\uFF08${dirtyPresets.length} \u5904\uFF09` : "\u4FDD\u5B58\u7ED1\u5B9A" }),
      msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-save-message", children: msg })
    ] })
  ] });
}
function CapabilitiesTab({ engines, caps, onChanged }) {
  const [editing, setEditing] = (0, import_react.useState)("");
  const [draft, setDraft] = (0, import_react.useState)({ engine: "", model: "" });
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  const [catalogSearch, setCatalogSearch] = (0, import_react.useState)("");
  const [catalogKind, setCatalogKind] = (0, import_react.useState)("all");
  const [catalogEngine, setCatalogEngine] = (0, import_react.useState)("all");
  const setDraftPatch = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const modelGroups = engines.map((engine) => ({ engine, models: engine.models || [] })).filter((group) => group.models.length > 0);
  const catalogKinds = Array.from(new Set(modelGroups.flatMap((group) => group.models.map((model) => model.kind || "llm"))));
  const catalogQuery = catalogSearch.trim().toLowerCase();
  const filteredModelGroups = modelGroups.filter((group) => catalogEngine === "all" || group.engine.id === catalogEngine).map((group) => ({
    ...group,
    models: group.models.filter((model) => {
      const kind = model.kind || "llm";
      if (catalogKind !== "all" && kind !== catalogKind) return false;
      if (!catalogQuery) return true;
      return `${model.id} ${model.label || ""} ${group.engine.label} ${group.engine.id}`.toLowerCase().includes(catalogQuery);
    })
  })).filter((group) => group.models.length > 0);
  const catalogVisibleCount = filteredModelGroups.reduce((sum, group) => sum + group.models.length, 0);
  const catalogTotalCount = modelGroups.reduce((sum, group) => sum + group.models.length, 0);
  const boundByModel = /* @__PURE__ */ new Map();
  for (const capability of CAPABILITIES) {
    const row = caps?.[capability.id];
    if (!row?.engine || !row?.model) continue;
    const key = `${row.engine}\0${row.model}`;
    const labels = boundByModel.get(key) || [];
    labels.push(capability.label);
    boundByModel.set(key, labels);
  }
  const startEdit = (capId) => {
    const cur = caps?.[capId] || {};
    setEditing(capId);
    setDraft({ engine: cur.engine || "", model: cur.model || "" });
    setMsg("");
  };
  const save = async (capId) => {
    if (!draft.engine || !draft.model) {
      setMsg("\u8BF7\u5148\u9009\u5F15\u64CE\u548C\u6A21\u578B\u518D\u4FDD\u5B58");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await rpc("setCapability", { capability: capId, engine: draft.engine, model: draft.model });
      setEditing("");
      setMsg(`${capId} \u5DF2\u7ED1\u5B9A ${draft.engine} / ${draft.model}`);
      onChanged();
    } catch (e) {
      setMsg(`\u4FDD\u5B58\u5931\u8D25\uFF1A${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const boundCount = Object.values(caps || {}).filter((row) => row?.engine && row?.model).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-models-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-capability-board", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-panel-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-panel-kicker", children: "CAPABILITY ROUTES" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u80FD\u529B\u8DEF\u7531" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6BCF\u79CD\u80FD\u529B\u72EC\u7ACB\u9009\u5F15\u64CE\u4E0E\u6A21\u578B\uFF1B\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\uFF0C\u4E0D\u4E0E\u5BF9\u8BDD\u677F\u5757\u7ED1\u5B9A\u6DF7\u5728\u4E00\u8D77\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-panel-side", children: [
          msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-inline-message", children: msg }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: boundCount === CAPABILITIES.length ? "info" : "warning", children: [
            boundCount,
            " / ",
            CAPABILITIES.length,
            " \u5DF2\u7ED1\u5B9A"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-capability-grid", children: CAPABILITIES.map((cap) => {
        const cur = caps?.[cap.id] || {};
        const editingThis = editing === cap.id;
        const pool = engines.find((engine) => engine.id === draft.engine)?.models || [];
        const filtered = pool.filter((model) => (model.kind || "llm") === cap.kind);
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-capability-card${cur.engine ? " is-bound" : " is-unbound"}${editingThis ? " is-editing" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-main", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-capability-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: cap.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: cap.hint })
              ] }),
              !editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gmc-route-value${cur.engine ? "" : " is-empty"}`, children: cur.engine ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: cur.engine }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: cur.model || "\uFF08\u672A\u9009\u6A21\u578B\uFF09" })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5C1A\u672A\u7ED1\u5B9A" }) })
            ] }),
            !editingThis ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => startEdit(cap.id), children: "\u7ED1\u5B9A" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy || !draft.engine || !draft.model, onClick: () => void save(cap.id), children: "\u4FDD\u5B58" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => {
                setEditing("");
                setMsg("");
              }, children: "\u53D6\u6D88" })
            ] })
          ] }),
          editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-editor", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u5F15\u64CE" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                Select,
                {
                  value: draft.engine,
                  onChange: (v) => setDraftPatch({ engine: v, model: "" }),
                  options: [{ value: "", label: "\uFF08\u672A\u7ED1\u5B9A\uFF09" }, ...engines.filter((engine) => engine.enabled).map((engine) => ({ value: engine.id, label: engine.label }))]
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
                "\u6A21\u578B \xB7 ",
                cap.kind,
                " \u7C7B",
                pool.length ? `\uFF08${filtered.length} / ${pool.length} \u5339\u914D\uFF09` : " \xB7 \u8BF7\u5148\u6D4B\u8BD5\u8FDE\u63A5\u6216\u5237\u65B0\u76EE\u5F55"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                ModelPicker,
                {
                  value: draft.model,
                  models: filtered.map((model) => ({ id: model.id, label: model.id })),
                  providerId: draft.engine,
                  onChange: (v) => setDraftPatch({ model: v })
                }
              )
            ] })
          ] })
        ] }, cap.id);
      }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-catalog-panel", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-panel-head gmc-catalog-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-panel-kicker", children: "MODEL INVENTORY" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6A21\u578B\u76EE\u5F55" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u4E0D\u5FC5\u5728\u957F\u5217\u8868\u91CC\u7FFB\u627E\uFF1A\u6309\u5F15\u64CE\u6216\u7528\u9014\u6536\u7A84\u8303\u56F4\uFF0C\u7ED1\u5B9A\u547D\u4E2D\u4F1A\u76F4\u63A5\u6807\u5728\u6A21\u578B\u4E0A\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
          catalogVisibleCount,
          " / ",
          catalogTotalCount,
          " \u4E2A\u6A21\u578B"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-catalog-toolbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-catalog-search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSearchOutlineRegular, { size: 15 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: catalogSearch, onChange: (event) => setCatalogSearch(event.target.value), placeholder: "\u641C\u7D22\u6A21\u578B\u540D\u3001\u6807\u7B7E\u6216\u5F15\u64CE", "aria-label": "\u641C\u7D22\u6A21\u578B\u76EE\u5F55" }),
          catalogSearch && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => setCatalogSearch(""), "aria-label": "\u6E05\u9664\u6A21\u578B\u641C\u7D22", children: "\xD7" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-filter-row", role: "group", "aria-label": "\u6309\u6A21\u578B\u7528\u9014\u7B5B\u9009", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7528\u9014" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogKind === "all" ? "is-active" : "", onClick: () => setCatalogKind("all"), children: "\u5168\u90E8" }),
          catalogKinds.map((kind) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogKind === kind ? "is-active" : "", onClick: () => setCatalogKind(kind), children: (KIND_META[kind] || { label: kind }).label }, kind))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-filter-row", role: "group", "aria-label": "\u6309\u5F15\u64CE\u7B5B\u9009", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F15\u64CE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogEngine === "all" ? "is-active" : "", onClick: () => setCatalogEngine("all"), children: "\u5168\u90E8" }),
          modelGroups.map(({ engine }) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogEngine === engine.id ? "is-active" : "", onClick: () => setCatalogEngine(engine.id), children: engine.label }, engine.id))
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-groups", children: filteredModelGroups.map(({ engine, models }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-model-group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-model-group-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-engine", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-engine-title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: engine.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: engine.isLocal ? "\u672C\u5730" : "\u4E91\u7AEF" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusLine, { status: engine.status })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-count", children: [
            models.length,
            " \u4E2A\u6A21\u578B"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-card-grid", children: models.map((model) => {
          const kind = model.kind || "llm";
          const meta = KIND_META[kind] || { label: kind, color: "var(--dsw-alias-label-secondary)" };
          const boundCapabilities = boundByModel.get(`${engine.id}\0${model.id}`) || [];
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-model-card is-kind-${kind}${boundCapabilities.length ? " is-bound" : ""}`, title: `${engine.label} \xB7 ${model.id}`, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: model.id }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: meta.label })
            ] }),
            model.label && model.label !== model.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-model-label", children: model.label }),
            boundCapabilities.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-card-foot", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-model-bound", children: [
              "\u6B63\u5728\u63D0\u4F9B ",
              boundCapabilities.join(" \xB7 ")
            ] }) })
          ] }, model.id);
        }) })
      ] }, engine.id)) }),
      filteredModelGroups.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-empty-state", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLayersOutlineRegular, { size: 22 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelGroups.length ? "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u6A21\u578B" : "\u8FD8\u6CA1\u6709\u53EF\u7528\u7684\u6A21\u578B\u76EE\u5F55" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: modelGroups.length ? "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u7528\u9014 / \u5F15\u64CE\u7B5B\u9009\u3002" : "\u524D\u5F80\u300C\u5F15\u64CE\u7BA1\u7406\u300D\uFF0C\u6D4B\u8BD5\u8FDE\u63A5\u6216\u5237\u65B0\u6A21\u578B\u76EE\u5F55\u540E\u518D\u56DE\u6765\u7ED1\u5B9A\u3002" })
        ] }),
        modelGroups.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
          setCatalogSearch("");
          setCatalogKind("all");
          setCatalogEngine("all");
        }, children: "\u6E05\u9664\u7B5B\u9009" })
      ] })
    ] })
  ] });
}
function EnginesTab({ engines, keyFlags, providers, onChanged }) {
  const [busyId, setBusyId] = (0, import_react.useState)("");
  const [msg, setMsg] = (0, import_react.useState)("");
  const [urlDrafts, setUrlDrafts] = (0, import_react.useState)({});
  const [keyDrafts, setKeyDrafts] = (0, import_react.useState)({});
  const [keyOpen, setKeyOpen] = (0, import_react.useState)({});
  const [customForm, setCustomForm] = (0, import_react.useState)({ name: "", baseUrl: "", apiKey: "" });
  const [localRows, setLocalRows] = (0, import_react.useState)([]);
  const [xaiAuth, setXaiAuth] = (0, import_react.useState)(null);
  const [whirl, setWhirl] = (0, import_react.useState)(null);
  const [comfy, setComfy] = (0, import_react.useState)(null);
  const [breeze, setBreeze] = (0, import_react.useState)(null);
  const [llama, setLlama] = (0, import_react.useState)(null);
  const [llamaProfile, setLlamaProfile] = (0, import_react.useState)("qwen35");
  const [qwenox, setQwenox] = (0, import_react.useState)(null);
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
  const pullComfy = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("comfyStatus");
      setComfy(v);
    } catch {
    }
  }, []);
  const pullBreeze = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("breezeStatus");
      setBreeze(v);
    } catch {
    }
  }, []);
  const pullLlama = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("llamaStatus");
      setLlama(v);
    } catch {
    }
  }, []);
  const pullQwenox = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("qwenoxStatus");
      setQwenox(v);
    } catch {
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void probe();
    void pullWhirl();
    void pullComfy();
    void pullBreeze();
    void pullLlama();
    void pullQwenox();
    rpc("xaiAuthStatus").then((v) => setXaiAuth(v)).catch(() => {
    });
  }, [probe, pullWhirl, pullComfy, pullBreeze, pullLlama, pullQwenox]);
  const act = async (id, endpoint, extra = {}, note) => {
    setBusyId(id + endpoint);
    setMsg("");
    let ok = false;
    try {
      await rpc(endpoint, { id, ...extra });
      ok = true;
      if (note) setMsg(note);
      onChanged();
    } catch (e) {
      setMsg(`${id}: ${e?.message || e}`);
      onChanged();
    } finally {
      setBusyId("");
    }
    return ok;
  };
  const needsKey = (e) => ["xai", "deepseek", "glm", "opencode-go", "mimo", "custom"].includes(e.type);
  const customs = engines.filter((e) => e.type === "custom");
  const routeOf = (e) => providers.find((p) => p.id === e.id || p.id === e.id + "-account");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-engine-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-section-intro", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u8FDE\u63A5\u6982\u89C8" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          engines.length,
          " \u4E2A\u5F15\u64CE \xB7 ",
          engines.filter((engine) => engine.enabled).length,
          " \u4E2A\u5DF2\u542F\u7528 \xB7 ",
          engines.filter((engine) => engine.status?.connected).length,
          " \u4E2A\u5728\u7EBF"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-section-tools", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 12 }), onClick: () => {
          void onChanged();
          void probe();
        }, children: "\u91CD\u65B0\u63A2\u6D4B" }),
        msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: msg })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-engine-grid", children: engines.map((e) => {
      const urlDraft = urlDrafts[e.id] ?? e.baseUrl;
      const dirtyUrl = urlDraft !== e.baseUrl;
      const busy = busyId !== "";
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-engine-card${e.enabled ? e.status?.connected ? " is-online" : " is-idle" : " is-disabled"}`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-head gmc-engine-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 14 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-card-title", children: e.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-meta", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
                  e.type,
                  e.isLocal ? " \xB7 \u672C\u5730" : " \xB7 \u4E91\u7AEF"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusLine, { status: e.status })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-switch", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u542F\u7528" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Switch, { checked: !!e.enabled, label: `${e.label} \u542F\u7528`, onChange: (v) => void act(e.id, "saveEngine", { enabled: v }, void 0) })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-address", children: [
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
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "testEngine", {}, void 0).catch(() => {
            onChanged();
          }), children: busyId === e.id + "testEngine" ? "\u6D4B\u8BD5\u4E2D\u2026" : "\u6D4B\u8BD5\u8FDE\u63A5" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "refreshEngine", {}, `\u5DF2\u62C9\u53D6\u76EE\u5F55`).catch((err) => setMsg(`${e.id}: ${err?.message || err}`)), children: "\u5237\u65B0\u76EE\u5F55" }),
          e.defaultModel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
            "\u9ED8\u8BA4\u6A21\u578B ",
            e.defaultModel
          ] }),
          needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] })), children: [
            "Key \xB7 ",
            keyFlags[e.id] ? "\u5DF2\u8BBE\u7F6E" : "\u672A\u8BBE\u7F6E"
          ] })
        ] }),
        (() => {
          const route = routeOf(e);
          if (!route) return null;
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim gmc-engine-route-note", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
            " \u5BF9\u8BDD\u8DEF\u7531 ",
            route.id,
            " \xB7 ",
            route.models.length,
            " \u6A21\u578B\u5728\u7EBF\uFF08\u677F\u5757\u7ED1\u5B9A\u4E0B\u62C9\u540C\u6E90\uFF0C\u4F1A\u8BDD\u5DF2\u53EF\u76F4\u63A5\u7528\uFF09",
            e.type === "deepseek" ? " \xB7 \u8D26\u53F7\u8DEF\u7531\u514D Key\uFF0C\u4E0B\u65B9\u76F4\u8FDE Key \u4EC5\u79BB\u7EBF\u6D4B\u8BD5/\u5176\u4ED6\u7528\u9014" : ""
          ] });
        })(),
        e.id === "xai" && xaiAuth && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim gmc-engine-route-note", children: xaiAuth.mode === "subscription-oauth" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
          " \u8BA2\u9605 OAuth \u5DF2\u5C31\u7EEA\uFF08dsh-xai-oauth \u63D2\u4EF6\u6258\u7BA1\uFF0C\u81EA\u52A8\u7EED\u671F\uFF09",
          xaiAuth.expiresAt ? ` \xB7 \u4EE4\u724C\u6709\u6548\u671F\u81F3 ${new Date(xaiAuth.expiresAt).toLocaleString()}` : ""
        ] }) : xaiAuth.mode === "api-key" ? "API Key \u6A21\u5F0F\uFF08\u9762\u677F\u624B\u8D34\uFF09" : xaiAuth.mode === "env" ? "XAI_API_KEY \u73AF\u5883\u53D8\u91CF\u6A21\u5F0F" : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "\u672A\u63A5\u5165\u3002\u8BF7\u7528 SuperGrok / X Premium \u8BA2\u9605\u767B\u5F55\uFF1A\u8BBE\u7F6E \u2192 \u6A21\u578B\u63D0\u4F9B\u65B9 \u2192 xAI\uFF08Grok/X\uFF09\uFF1B\u6216\u5728\u4E0B\u65B9\u624B\u8D34 API Key" }) }),
        keyOpen[e.id] && needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginTop: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Input,
            {
              type: "password",
              value: keyDrafts[e.id] ?? "",
              onChange: (ev) => setKeyDrafts((p) => ({ ...p, [e.id]: ev.target.value })),
              placeholder: keyFlags[e.id] ? "\u5DF2\u4FDD\u5B58\uFF08\u8F93\u5165\u65B0\u503C\u8986\u76D6\uFF09" : "\u7C98\u8D34 API Key",
              className: "gmc-input",
              "aria-label": `${e.label} API Key`
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy || !(keyDrafts[e.id] ?? "").trim(), onClick: () => void act(e.id, "setKey", { engine: e.id, key: (keyDrafts[e.id] ?? "").trim() }, "Key \u5DF2\u4FDD\u5B58\uFF08\u51ED\u636E\u4F53\u7CFB\u6258\u7BA1\uFF09").then((ok) => {
            if (ok) setKeyDrafts((p) => ({ ...p, [e.id]: "" }));
          }), children: "\u5B58 Key" }),
          keyFlags[e.id] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "setKey", { engine: e.id, key: "" }, "Key \u5DF2\u6E05\u9664"), children: "\u6E05\u9664" })
        ] })
      ] }, e.id);
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card gmc-wide-card gmc-custom-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-panel-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6DFB\u52A0\u81EA\u5B9A\u4E49\u5F15\u64CE" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u63A5\u5165 OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u51ED\u636E\u7531\u5BBF\u4E3B\u6258\u7BA1\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid3", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u540D\u79F0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.name, onChange: (e) => setCustomForm((p) => ({ ...p, name: e.target.value })), placeholder: "\u4F8B\u5982\uFF1A\u5B9E\u9A8C\u5BA4\u96C6\u7FA4", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE\u540D\u79F0" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u670D\u52A1\u5730\u5740" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.baseUrl, onChange: (e) => setCustomForm((p) => ({ ...p, baseUrl: e.target.value })), placeholder: "https://\u2026/v1", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE\u670D\u52A1\u5730\u5740" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "API Key\uFF08\u53EF\u7A7A\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { type: "password", value: customForm.apiKey, onChange: (e) => setCustomForm((p) => ({ ...p, apiKey: e.target.value })), placeholder: "\u7C98\u8D34\u51ED\u636E", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE API Key" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-panel-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card gmc-wide-card gmc-runtime-card", children: [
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
          "\u542F\u52A8\u540E\u5E38\u9A7B\u7EA6 40 GB \u5185\u5B58\u8DD1 35B\uFF08UMA \u663E\u5B58\u5373\u5185\u5B58\uFF1B\u5B9E\u6D4B\u89E3\u7801 75\u2013100 tok/s\u3001\u9884\u586B\u5145 1100\u20131500 tok/s\uFF09\u3002\u5BF9\u8BDD\u8DEF\u7531 whirl / qwen35_whirl \u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 WHIRL \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002",
          whirl.paths && !whirl.paths.binExists ? ` whirl-server.exe \u7F3A\u5931\uFF08${whirl.paths.bin}\uFF09` : "",
          whirl.paths && !whirl.paths.modelExists ? ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${whirl.paths.model}\uFF09` : ""
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginTop: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u8FDB\u7A0B\u6258\u7BA1\uFF08ComfyUI\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busyId !== "", onClick: () => {
            setBusyId("comfy-start");
            rpc("comfyStart").then((v) => setMsg(v.ok ? `ComfyUI \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
              setBusyId("");
              void pullComfy();
              void probe();
            });
          }, children: busyId === "comfy-start" ? "\u542F\u52A8\u4E2D\uFF08ROCm \u521D\u59CB\u5316\uFF0C\u81F3\u591A 3 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busyId !== "" || !(comfy && comfy.running),
              onClick: () => {
                setBusyId("comfy-stop");
                rpc("comfyStop").then((v) => setMsg(v.ok ? "ComfyUI \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullComfy();
                  void probe();
                });
              },
              children: busyId === "comfy-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void pullComfy(), children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: comfy ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: comfy.ready ? "done" : comfy.running ? "ongoing" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "comfyui \xB7 8188 \xB7 ",
            comfy.ready ? "\u5DF2\u5C31\u7EEA" : comfy.running ? "\u76D1\u542C\u4E2D\uFF0C\u521D\u59CB\u5316\u4E2D" : "\u672A\u8FD0\u884C"
          ] }),
          comfy.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u7ED8\u68A6 ComfyUI \u94FE\u7684\u5F15\u64CE\u4F4D\uFF1Az-image-turbo / krea2 \u4E24\u65CF\u5DE5\u4F5C\u6D41\uFF08\u7ED1\u5230\u751F\u56FE\u80FD\u529B\u5373\u8FDB\u7ED8\u68A6\uFF09\u3002\u542F\u52A8\u52A0\u8F7D ROCm PyTorch\uFF088060S iGPU\uFF09\u3002",
          comfy.paths && !comfy.paths.dirExists ? ` main.py \u7F3A\u5931\uFF08${comfy.paths.dir}\uFF09` : "",
          comfy.paths && !comfy.paths.pythonStandalone ? ` \u8B66\u544A\uFF1A\u672A\u627E\u5230 standalone-env\uFF08ROCm\uFF09\uFF0C\u5C06\u7528\u7CFB\u7EDF Python\uFF08CPU-only\uFF09` : ""
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginTop: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u8FDB\u7A0B\u6258\u7BA1\uFF08Breeze TTS\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busyId !== "", onClick: () => {
            setBusyId("breeze-start");
            rpc("breezeStart").then((v) => setMsg(v.ok ? `Breeze \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
              setBusyId("");
              void pullBreeze();
              void probe();
            });
          }, children: busyId === "breeze-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D\u6A21\u578B\uFF0C\u81F3\u591A 2 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busyId !== "" || !(breeze && breeze.running),
              onClick: () => {
                setBusyId("breeze-stop");
                rpc("breezeStop").then((v) => setMsg(v.ok ? "Breeze \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullBreeze();
                  void probe();
                });
              },
              children: busyId === "breeze-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void pullBreeze(), children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: breeze ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: breeze.ready ? "done" : breeze.running ? "ongoing" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "breeze-server \xB7 8012 \xB7 ",
            breeze.ready ? `\u5DF2\u5C31\u7EEA\uFF08${breeze.facts?.voices ?? "?"} \u6761\u58F0\u7EBF\uFF09` : breeze.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
          ] }),
          breeze.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u6717\u8BFB\u4E0E\u7ED8\u68A6\u914D\u97F3\u7684\u672C\u673A\u8BED\u97F3\u5F15\u64CE\u3002\u9ED8\u8BA4\u4E0D\u8DD1\uFF1A\u7528\u6717\u8BFB\u524D\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u4E0D\u7528\u5C31\u505C\u2014\u2014\u505C\u7740\u65F6\u804A\u5929\u56DE\u590D\u4E0B\u65B9\u7684\u5587\u53ED\u6309\u94AE\u4E0D\u51FA\u73B0\uFF0C\u542F\u52A8\u540E\u7EA6 15 \u79D2\u5185\u56DE\u6765\u3002",
          breeze.paths && !breeze.paths.binExists ? ` breeze-server.exe \u7F3A\u5931\uFF08${breeze.paths.binDir} \u4E0B\u6CA1\u627E\u5230 breeze-tts-2-*\uFF09` : "",
          breeze.paths && !breeze.paths.modelExists ? ` \u6A21\u578B GGUF \u7F3A\u5931\uFF08${breeze.paths.model}\uFF09` : ""
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginTop: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u8FDB\u7A0B\u6258\u7BA1\uFF08Llama\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            Select,
            {
              value: llamaProfile,
              onChange: setLlamaProfile,
              style: { width: "auto" },
              options: (llama && llama.profiles || [
                { id: "qwen35", label: "qwen3.6-35b-a3b-mtp\uFF08\u81EA\u7BA1 llama\uFF09" },
                { id: "qwen4", label: "qwen4-35b-a3b \u65E0\u9650\u5236 + MTP\uFF08\u81EA\u7BA1 llama\uFF09" }
              ]).map((p) => ({ value: p.id, label: p.label }))
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busyId !== "", onClick: () => {
            setBusyId("llama-start");
            rpc("llamaStart", { profile: llamaProfile }).then((v) => setMsg(v.ok ? `Llama \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 ${v.facts && v.facts.served && v.facts.served[0] || v.profile}` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
              setBusyId("");
              void pullLlama();
              void probe();
            });
          }, children: busyId === "llama-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D 35B\uFF0C\u81F3\u591A 5 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busyId !== "" || !(llama && llama.running),
              onClick: () => {
                setBusyId("llama-stop");
                rpc("llamaStop").then((v) => setMsg(v.ok ? "Llama \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullLlama();
                  void probe();
                });
              },
              children: busyId === "llama-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void pullLlama(), children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: llama ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: llama.ready ? "done" : llama.running ? "ongoing" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            llama.activeProfile || llamaProfile || "llama",
            " \xB7 8124 \xB7 ",
            llama.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(llama.facts && llama.facts.served || []).join(", ")}\uFF09` : llama.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
          ] }),
          llama.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u5BF9\u8BDD\u8DEF\u7531 llama\uFF08qwen35 / qwen4\uFF09\u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 Llama \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002\u6362\u6863\u4F4D\u8981\u5148\u505C\u6B62\u518D\u542F\u52A8\uFF08\u540C\u7AEF\u53E3\u4E00\u6B21\u4E00\u4E2A\u6863\u4F4D\uFF09\u3002qwen35 \u7F3A\u7701\u4E0D\u601D\u8003\uFF08\u7ED1\u5B9A/\u9009\u6A21\u578B\u7ED9\u63A8\u7406\u6863\u624D\u601D\u8003\uFF09\uFF0Cqwen4 \u65E0\u9650\u5236\u7248\u601D\u8003\u539F\u751F\u3002qwen4 \u662F 42.8 GB + 256K \u4E0A\u4E0B\u6587\u7684\u5927\u6863\uFF08\u539F\u751F 1M \u5728\u672C\u673A\u88C5\u4E0D\u4E0B\uFF0C256K \u662F f16 KV \u4E0D\u964D\u8D28\u6700\u5927\u5B89\u5168\u6863\uFF09\uFF1A\u8DD1\u5B83\u4E4B\u524D\u5148\u505C\u6389 WHIRL\uFF0C\u4E24\u4EFD 35B \u540C\u9A7B\u4F1A\u9876\u6EE1\u7269\u7406\u5185\u5B58\u3002",
          llama.paths && !llama.paths.binExists ? ` llama-server.exe \u7F3A\u5931\uFF08${llama.paths.bin}\uFF09` : "",
          llama.paths && (llama.paths.profiles || []).filter((p) => !p.modelExists).map((p) => ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${p.model}\uFF09`).join("")
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { justifyContent: "space-between", marginTop: h(10) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontWeight: 600 }, children: "\u672C\u5730\u5F15\u64CE\u8FDB\u7A0B\u6258\u7BA1\uFF08Qwenox\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busyId !== "", onClick: () => {
            setBusyId("qwenox-start");
            rpc("qwenoxStart", {}).then((v) => setMsg(v.ok ? `Qwenox \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 ${v.facts && v.facts.served && v.facts.served[0] || v.profile}` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
              setBusyId("");
              void pullQwenox();
              void probe();
            });
          }, children: busyId === "qwenox-start" ? "\u542F\u52A8\u4E2D\uFF08Heretic 36GB\uFF0C\u81F3\u591A 10 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busyId !== "" || !(qwenox && qwenox.running),
              onClick: () => {
                setBusyId("qwenox-stop");
                rpc("qwenoxStop").then((v) => setMsg(v.ok ? "Qwenox \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullQwenox();
                  void probe();
                });
              },
              children: busyId === "qwenox-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void pullQwenox(), children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: qwenox ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: qwenox.ready ? "done" : qwenox.running ? "ongoing" : "idle", size: 6 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            qwenox.activeProfile || "qwenox",
            " \xB7 8731 \xB7 ",
            qwenox.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(qwenox.facts && qwenox.facts.served || []).join(", ")}\uFF09` : qwenox.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
          ] }),
          qwenox.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", children: [
          "\u5BF9\u8BDD\u8DEF\u7531 qwenox\uFF08qwen4-heretic\uFF09\u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 Qwenox \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002\u8DD1\u7684\u662F Heretic v3 UD-Q4_K_XL\uFF0836.2GB + 256K \u4E0A\u4E0B\u6587\uFF0CKV q8 \u5206\u9875\uFF09\uFF1A\u601D\u8003\u5F00\u5173\u8D70\u8BF7\u6C42\u4F53\u9876\u5C42 enable_thinking / reasoning_effort\uFF08\u9009\u63A8\u7406\u6863\u5373\u751F\u6548\uFF09\u3002\u4E0E Llama / WHIRL \u5185\u5B58\u4E92\u65A5\uFF0835B \u7EA7\u4E24\u4EFD\u540C\u9A7B\u9876\u6EE1\u7269\u7406\u5185\u5B58\uFF0C\u4E24\u4FA7\u542F\u52A8\u6309\u94AE\u90FD\u4F1A\u62E6\uFF09\uFF1B\u5F15\u64CE\u672C\u4F53 8730 + API 8731 \u53CC\u53E3\uFF0C\u505C\u6B62\u4F1A\u6574\u6811\u6E05\u3002\u5B9E\u6D4B\u540C\u6743\u91CD\u6BD4 Llama \u9884\u586B\u5FEB\u7EA6 2.2 \u500D\u3001\u751F\u6210\u5FEB\u7EA6 25%\u3002",
          qwenox.paths && !qwenox.paths.pkgExists ? ` \u8FD0\u884C\u5305\u7F3A\u5931\uFF08${qwenox.paths.pkg}\uFF09` : "",
          qwenox.paths && !qwenox.paths.bashExists ? " bash.exe \u7F3A\u5931\uFF08\u8BBE GAEA_QWENOX_BASH\uFF09" : "",
          qwenox.paths && (qwenox.paths.profiles || []).filter((p) => !p.modelExists).map((p) => ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${p.model}\uFF09`).join("")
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
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", style: { marginTop: h(6) }, children: "strata \u8FDB\u7A0B\u6258\u7BA1\u5F85\u540E\u7EED\u540C\u6784\u8FC1\u5165\uFF1B\u65E0\u7A7A\u95F2\u81EA\u52A8\u505C\uFF08\u5BF9\u8BDD\u6D41\u91CF\u5728 DSH \u4FA7\uFF0C\u5BBF\u4E3B\u770B\u4E0D\u5230\u7528\u91CF\uFF09\uFF0C\u505C\u6B62\u8BF7\u7528\u4E0A\u65B9\u6309\u94AE\u3002" })
    ] })
  ] });
}
function LoadingPanel({ rows = 5 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-loading", role: "status", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u6A21\u578B\u4E2D\u5FC3", children: Array.from({ length: rows }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}, index)) });
}
function ModelCenterPanel() {
  const [tab, setTab] = (0, import_react.useState)("bindings");
  const [bindingsSnap, setBindingsSnap] = (0, import_react.useState)(null);
  const [providers, setProviders] = (0, import_react.useState)([]);
  const [engines, setEngines] = (0, import_react.useState)([]);
  const [caps, setCaps] = (0, import_react.useState)(null);
  const [keyFlags, setKeyFlags] = (0, import_react.useState)({});
  const [error, setError] = (0, import_react.useState)("");
  const [bindingsLoading, setBindingsLoading] = (0, import_react.useState)(true);
  const [enginesLoading, setEnginesLoading] = (0, import_react.useState)(true);
  const pullBindings = (0, import_react.useCallback)(async () => {
    setBindingsLoading(true);
    setError("");
    try {
      const [b, m] = await Promise.all([rpc("getBindings"), rpc("getModels")]);
      setBindingsSnap(b);
      setProviders(m.providers || []);
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setBindingsLoading(false);
    }
  }, []);
  const pullEngines = (0, import_react.useCallback)(async () => {
    setEnginesLoading(true);
    setError("");
    try {
      const [e, k, c] = await Promise.all([rpc("listEngines"), rpc("listKeys"), rpc("listCapabilities")]);
      setEngines(e.engines || []);
      setKeyFlags(k.keys || {});
      setCaps(c.capabilities || {});
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setEnginesLoading(false);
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
  const activeMeta = TAB_META[tab] || TAB_META.bindings;
  const onlineEngines = engines.filter((engine) => engine.status?.connected).length;
  const enabledEngines = engines.filter((engine) => engine.enabled).length;
  const engineModelCount = engines.reduce((sum, engine) => sum + (engine.models?.length || 0), 0);
  const providerModelCount = providers.reduce((sum, provider) => sum + (provider.models?.length || 0), 0);
  const modelCount = Math.max(engineModelCount, providerModelCount);
  const capabilityCount = Object.values(caps || {}).filter((row) => row?.engine && row?.model).length;
  const FALLBACK_BOARDS = [
    { board: "\u7F16\u7A0B\xB7\u6807\u51C6", preset: "standard" },
    { board: "\u804A\u5929", preset: "chat" },
    { board: "\u7F16\u7A0B", preset: "code" },
    { board: "\u9020\u4EF7", preset: "cost" },
    { board: "\u4F17\u795E\u6BBF", preset: "pantheon" },
    { board: "\u65B9\u6848", preset: "proposal" },
    { board: "\u6587\u5B66", preset: "wenxue" },
    { board: "\u4F17\u795E\u6BBF\xB7Gaea", preset: "pantheon-gaea" }
  ];
  const routeBoards = bindingsSnap?.boards?.length ? bindingsSnap.boards : FALLBACK_BOARDS;
  const routeDead = (preset) => {
    const issues = bindingsSnap?.issues || [];
    const target = bindingsSnap?.bindings?.[preset] ? preset : "(default)";
    return issues.some((issue) => issue.preset === target && issue.kind === "not-in-catalog");
  };
  const routeLabel = (preset) => {
    const bound = bindingsSnap?.bindings?.[preset] || bindingsSnap?.defaultModel;
    if (!bound) return bindingsLoading ? "\u8BFB\u53D6\u4E2D" : "\u672A\u7ED1\u5B9A";
    return `${routeDead(preset) ? "\u26A0 " : ""}${bound.provider || "\u9ED8\u8BA4"} / ${bound.model || "\u672A\u9009\u6A21\u578B"}`;
  };
  const activeLoading = tab === "bindings" ? bindingsLoading : enginesLoading;
  const activeReady = tab === "bindings" ? !!bindingsSnap : engines.length > 0;
  const refreshCurrent = () => tab === "bindings" ? void pullBindings() : void pullEngines();
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS_TEXT }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-shell", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-topbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-identity", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-kicker", children: "MODEL CONTROL ROOM / GAEA" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u6A21\u578B\u4E2D\u5FC3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5148\u770B\u54EA\u6761\u8DEF\u53EF\u7528\uFF0C\u518D\u51B3\u5B9A\u8C01\u6765\u8DD1\u3002\u5F15\u64CE\u3001\u80FD\u529B\u4E0E\u4F1A\u8BDD\u8DEF\u7531\u90FD\u5728\u8FD9\u91CC\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u6982\u89C8", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F15\u64CE\u5728\u7EBF" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              onlineEngines,
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                " / ",
                engines.length || 0
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
              enabledEngines,
              " \u4E2A\u542F\u7528"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u53EF\u7528\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelCount || 0 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
              providers.length || engines.length,
              " \u4E2A\u6765\u6E90"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u80FD\u529B\u7ED1\u5B9A" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              capabilityCount,
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                " / ",
                CAPABILITIES.length
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: capabilityCount === CAPABILITIES.length ? "\u5168\u90E8\u5C31\u7EEA" : "\u6709\u5F85\u7ED1\u5B9A" })
          ] })
        ] })
      ] }),
      tab === "bindings" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-route-band", "aria-label": "\u677F\u5757\u5B9E\u65F6\u8DEF\u7531", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-route-band-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
            "LIVE ROUTING"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u65B0\u4F1A\u8BDD\u627F\u63A5\u8DEF\u5F84" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-route-band-list", children: routeBoards.map((route) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: routeDead(route.preset) ? "is-dead" : void 0,
            onClick: () => setTab("bindings"),
            title: `${presetDisplayName(route)}\uFF1A${routeLabel(route.preset)}`,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: presetDisplayName(route) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: routeLabel(route.preset) })
            ]
          },
          route.preset
        )) })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workbench", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("aside", { className: "gmc-nav", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gmc-nav-list", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u5DE5\u4F5C\u533A", children: Object.entries(TAB_META).map(([id, meta]) => {
          const detail = id === "bindings" ? `${bindingsSnap?.boards?.length || routeBoards.length} \u4E2A\u9884\u8BBE` : id === "models" ? `${modelCount || 0} \u4E2A\u6A21\u578B` : `${onlineEngines} / ${engines.length || 0} \u5728\u7EBF`;
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: `gmc-nav-item${tab === id ? " is-active" : ""}`,
              "aria-current": tab === id ? "page" : void 0,
              title: meta.description,
              onClick: () => setTab(id),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TabIcon, { tab: id }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-copy", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: meta.label }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-detail", children: detail })
              ]
            },
            id
          );
        }) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gmc-workspace", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-workspace-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workspace-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeMeta.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: activeMeta.title }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: activeMeta.description })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workspace-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: `gmc-live${error ? " is-error" : ""}`, children: [
                error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 12 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCheckCircleOutlineRegular, { size: 12 }),
                error ? "\u8FDE\u63A5\u5F02\u5E38" : activeLoading ? "\u540C\u6B65\u4E2D" : "\u5DF2\u540C\u6B65"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 12, className: activeLoading ? "gmc-spin" : void 0 }),
                  disabled: activeLoading,
                  onClick: refreshCurrent,
                  children: "\u5237\u65B0"
                }
              )
            ] })
          ] }),
          error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-error", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 15 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6A21\u578B\u6570\u636E\u8BFB\u53D6\u5931\u8D25" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: refreshCurrent, children: "\u91CD\u8BD5" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-workspace-scroll", children: activeLoading && !activeReady ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoadingPanel, { rows: tab === "engines" ? 6 : 5 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            tab === "bindings" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BindingsTab, { bindingsSnap, providers, onChanged: () => void pullBindings() }),
            tab === "models" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CapabilitiesTab, { engines, caps, onChanged: () => void pullEngines() }),
            tab === "engines" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EnginesTab, { engines, keyFlags, providers, onChanged: () => void pullEngines() })
          ] }) })
        ] })
      ] })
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
/* Routing console: theme-derived signal language on a quiet instrument surface. */
.gmc-root{
  --gmc-accent:color-mix(in srgb,var(--dsw-alias-state-warn-label) 68%,var(--dsw-alias-label-primary));
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 11%,transparent);
  --gmc-accent-wash:color-mix(in srgb,var(--gmc-accent) 6%,transparent);
  --gmc-paper:var(--dsw-alias-bg-base);
  --gmc-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 82%,var(--gmc-paper));
  --gmc-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--gmc-paper));
  --gmc-surface-deep:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 76%,var(--gmc-paper));
  --gmc-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gmc-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);
  --gmc-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 68%,var(--gmc-paper));
  --gmc-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gmc-ink:var(--dsw-alias-tooltip-bg);
  --gmc-ink-2:color-mix(in srgb,var(--gmc-ink) 86%,var(--dsw-alias-state-warn-primary));
  --gmc-ink-3:color-mix(in srgb,var(--gmc-ink-2) 82%,var(--dsw-alias-state-business-primary));
  --gmc-on-ink:var(--dsw-alias-tooltip-label);
  --gmc-on-ink-muted:color-mix(in srgb,var(--gmc-on-ink) 70%,var(--gmc-ink));
  --gmc-accent-on-ink:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 52%,var(--gmc-on-ink));
  --gmc-alert-on-ink:color-mix(in srgb,var(--dsw-alias-state-error-primary) 54%,var(--gmc-on-ink));
  --gmc-ease:cubic-bezier(.22,.78,.22,1);
  position:relative;
  isolation:isolate;
  container-type:inline-size;
  container-name:gaea-modelcenter;
  width:100%;height:100%;overflow:hidden;box-sizing:border-box;
  color:var(--dsw-alias-label-primary);
  font-size:13px;
  line-height:1.5;
  background:
    radial-gradient(900px 380px at 5% -12%,color-mix(in srgb,var(--gmc-accent) 9%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 96%,var(--gmc-surface-deep)),var(--gmc-paper));
}
.gmc-root *,.gmc-root *::before,.gmc-root *::after{box-sizing:border-box;}
.gmc-root button,.gmc-root input,.gmc-root select{font:inherit;}
.gmc-root :is(button,input,select,[tabindex]):focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;}
.gmc-root::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:radial-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) .7px,transparent .7px);
  background-size:22px 22px;opacity:.28;
  -webkit-mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 62%);
  mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 62%);
}
.gmc-shell{position:relative;z-index:0;width:min(100%,1500px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:14px;padding:24px 28px 26px;}
.gmc-topbar{
  display:flex;align-items:center;justify-content:space-between;gap:28px;padding:4px 2px 0;
  border:0;border-radius:0;background:transparent;box-shadow:none;
  animation:gmc-enter .52s var(--gmc-ease) both;
}
.gmc-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gmc-brand-mark{
  width:52px;height:52px;flex:none;display:grid;place-items:center;border:0;border-radius:17px;
  background:linear-gradient(145deg,var(--gmc-ink-2),var(--gmc-ink));color:var(--gmc-accent-on-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 12%,transparent),0 20px 38px -24px color-mix(in srgb,var(--gmc-ink) 72%,transparent);
}
.gmc-brand-mark svg{width:22px;height:22px;}
.gmc-kicker{color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.14em;}
.gmc-identity h1{
  margin:4px 0 3px;font-family:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC",sans-serif);
  font-size:36px;font-weight:720;line-height:1.04;letter-spacing:-.05em;
}
.gmc-identity p{margin:0;color:var(--gmc-muted);font-size:12.5px;line-height:1.5;}
.gmc-summary{
  min-width:432px;display:grid;grid-template-columns:repeat(3,minmax(124px,1fr));gap:0;
  overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;
}
.gmc-summary-item{
  min-width:0;padding:3px 20px;border:0!important;border-left:1px solid var(--gmc-line)!important;border-radius:0;
  background:transparent!important;box-shadow:none!important;
}
.gmc-summary-item:first-child{padding-left:0;border-left:0!important;}
.gmc-summary-item span{display:block;color:var(--gmc-muted);font-size:10.5px;font-weight:620;letter-spacing:.05em;}
.gmc-summary-item strong{display:block;margin-top:4px;color:var(--dsw-alias-label-primary);font-family:var(--gmc-mono);font-size:30px;font-weight:650;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums;}
.gmc-summary-item:first-child strong{color:var(--gmc-accent);}
.gmc-summary-item strong small{margin-left:2px;color:var(--gmc-muted);font-size:14px;font-weight:520;letter-spacing:-.02em;}
.gmc-summary-item em{display:block;margin-top:5px;overflow:hidden;color:var(--gmc-muted);font-size:10.5px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}

.gmc-route-band{
  position:relative;isolation:isolate;flex:none;min-width:0;overflow:hidden;
  display:grid;grid-template-columns:190px minmax(0,1fr);align-items:stretch;
  border:0;border-radius:22px;color:var(--gmc-on-ink);
  background:linear-gradient(112deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 66%,var(--gmc-ink-3) 100%);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 9%,transparent),0 26px 52px -38px color-mix(in srgb,var(--gmc-ink) 82%,transparent);
  animation:gmc-enter .56s .04s var(--gmc-ease) both;
}
.gmc-route-band::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background:radial-gradient(circle at 91% -8%,color-mix(in srgb,var(--gmc-accent-on-ink) 25%,transparent),transparent 30%),linear-gradient(90deg,transparent 69%,color-mix(in srgb,var(--gmc-on-ink) 3%,transparent));
}
.gmc-route-band-title{
  min-width:0;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:16px 20px;
  border-right:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);background:transparent;
}
.gmc-route-band-title span{display:inline-flex;align-items:center;gap:8px;color:var(--gmc-accent-on-ink);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.13em;}
.gmc-route-band-title i{width:7px;height:7px;border-radius:50%;background:var(--gmc-accent-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-accent-on-ink) 12%,transparent);}
.gmc-route-band-title strong{color:var(--gmc-on-ink-muted);font-size:11.5px;font-weight:480;line-height:1.4;}
.gmc-route-band-list{position:relative;min-width:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));}
.gmc-route-band-list::before{
  content:"";position:absolute;left:29px;right:29px;top:20px;height:1px;pointer-events:none;
  background:linear-gradient(90deg,color-mix(in srgb,var(--gmc-accent-on-ink) 54%,transparent),color-mix(in srgb,var(--gmc-on-ink) 12%,transparent) 72%,color-mix(in srgb,var(--gmc-accent-on-ink) 48%,transparent));
}
.gmc-route-band-list button{
  position:relative;min-width:0;display:flex;flex-direction:column;justify-content:flex-start;gap:5px;
  padding:14px 16px 13px;border:0!important;border-left:1px solid color-mix(in srgb,var(--gmc-on-ink) 8%,transparent);border-radius:0;
  background:transparent;color:var(--gmc-on-ink);text-align:left;cursor:pointer;
  transition:background-color .24s var(--gmc-ease),transform .24s var(--gmc-ease);
}
.gmc-route-band-list button:first-child{border-left:0;}
.gmc-route-band-list button::before{
  content:"";position:absolute;left:16px;top:16px;z-index:1;width:9px;height:9px;border-radius:50%;
  background:var(--gmc-ink);border:2px solid var(--gmc-accent-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-accent-on-ink) 10%,transparent);
  transition:transform .24s var(--gmc-ease),background-color .24s var(--gmc-ease);
}
.gmc-route-band-list button:hover{background:color-mix(in srgb,var(--gmc-on-ink) 6%,transparent);transform:translateY(-1px);}
.gmc-route-band-list button:hover::before{transform:scale(1.16);background:var(--gmc-accent-on-ink);}
.gmc-route-band-list button:active{transform:translateY(1px);}
.gmc-route-band-list button:focus-visible{outline-color:var(--gmc-accent-on-ink);outline-offset:-3px;}
.gmc-route-band-list button span{margin-top:16px;color:var(--gmc-on-ink-muted);font-size:10.5px;font-weight:620;letter-spacing:.04em;}
.gmc-route-band-list button strong{min-width:0;overflow:hidden;color:var(--gmc-on-ink);font-family:var(--gmc-mono);font-size:10.5px;font-weight:520;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-band-list button.is-dead::before{border-color:var(--gmc-alert-on-ink);background:var(--gmc-alert-on-ink);box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-alert-on-ink) 14%,transparent);}
.gmc-route-band-list button.is-dead span{color:var(--gmc-alert-on-ink);}

.gmc-workbench{
  flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:0;overflow:hidden;
  border-radius:26px;background:var(--gmc-surface);
  box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 34px 78px -54px color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent);
  animation:gmc-enter .62s .08s var(--gmc-ease) both;
}
.gmc-nav{flex:none;min-height:0;overflow:hidden;border:0;border-radius:0;background:var(--gmc-surface-deep);box-shadow:none;}
.gmc-nav-head,.gmc-nav-note{display:none;}
.gmc-nav-list{flex:none;min-height:0;overflow:visible;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:0 8px;}
.gmc-nav-item{
  position:relative;width:100%;min-height:76px;display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:12px;
  padding:14px 16px;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;
  transition:background-color .24s var(--gmc-ease),color .24s var(--gmc-ease);
}
.gmc-nav-item::after{
  content:"";position:absolute;left:16px;right:16px;bottom:0;height:2px;border-radius:2px 2px 0 0;
  background:var(--gmc-accent);transform:scaleX(0);transform-origin:left;
  transition:transform .34s var(--gmc-ease);
}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,transparent);color:var(--dsw-alias-label-primary);}
.gmc-nav-item.is-active{border:0;background:var(--gmc-surface);color:var(--dsw-alias-label-primary);box-shadow:none;}
.gmc-nav-item.is-active::after{transform:scaleX(1);}
.gmc-nav-icon{
  width:38px;height:38px;display:grid;place-items:center;border:0;border-radius:12px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);
  box-shadow:inset 0 0 0 1px var(--gmc-line);
  transition:background-color .24s var(--gmc-ease),color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease),transform .24s var(--gmc-ease);
}
.gmc-nav-item:hover .gmc-nav-icon{transform:translateY(-1px);}
.gmc-nav-item.is-active .gmc-nav-icon{background:color-mix(in srgb,var(--gmc-accent) 12%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 24%,transparent);}
.gmc-nav-copy{min-width:0;display:flex;flex-direction:column;gap:0;}
.gmc-nav-copy strong{font-size:14px;font-weight:660;line-height:1.3;letter-spacing:-.01em;}
.gmc-nav-copy small{display:none;}
.gmc-nav-detail{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-accent);}

.gmc-workspace{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:0;border-radius:0;background:var(--gmc-surface);box-shadow:none;}
.gmc-workspace-head{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 22px;
  border-bottom:1px solid var(--gmc-line);border-radius:0;background:transparent;
}
.gmc-workspace-title{min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;}
.gmc-workspace-title>span{grid-column:auto;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:10px;font-weight:650;letter-spacing:.09em;}
.gmc-workspace-title strong{font-family:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC",sans-serif);font-size:21px;font-weight:700;line-height:1.15;letter-spacing:-.035em;}
.gmc-workspace-title p{margin:0 0 0 2px;color:var(--gmc-muted);font-size:12px;line-height:1.5;}
.gmc-workspace-actions{display:flex;align-items:center;gap:8px;flex:none;}
.gmc-workspace-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:18px 20px 22px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 17%,transparent) transparent;}
.gmc-live{display:inline-flex;align-items:center;gap:5px;min-height:34px;padding:0 11px;border:1px solid var(--gmc-line);border-radius:999px;background:var(--gmc-surface-strong);font-size:11px;font-weight:600;white-space:nowrap;}
.gmc-stack{min-width:0;display:flex;flex-direction:column;gap:16px;animation:gmc-content-in .34s var(--gmc-ease) both;}
.gmc-row{min-width:0;display:flex;}
.gmc-split{justify-content:space-between;align-items:center;gap:14px;}
.gmc-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;}
.gmc-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.gmc-field{min-width:0;display:flex;flex-direction:column;gap:6px;font-size:11px;}
.gmc-field>.gmc-dim{margin:0;color:var(--gmc-muted);font-size:11px;font-weight:580;letter-spacing:.01em;}
.gmc-dim{color:var(--gmc-muted);font-size:12px;line-height:1.55;}
.gmc-danger{color:var(--gmc-danger);font-size:12px;}
.gmc-select{
  width:100%;height:38px;min-width:0;padding:0 11px;border:1px solid var(--gmc-line-strong);border-radius:11px;
  background:var(--gmc-surface-strong);color:var(--dsw-alias-label-primary);font-size:12.5px;
  transition:border-color .22s var(--gmc-ease),background-color .22s var(--gmc-ease),box-shadow .22s var(--gmc-ease);
}
.gmc-select:hover{border-color:color-mix(in srgb,var(--gmc-accent) 24%,var(--gmc-line-strong));}
.gmc-input{min-width:0;font-size:12.5px;border-radius:11px;}
.gmc-root :is(input,select,[role="combobox"]){min-width:0;}

.gmc-root button[class*="_button"]{
  min-height:34px;padding-inline:12px;border-radius:10px;font-size:12px;font-weight:620;
  transition:background-color .22s var(--gmc-ease),border-color .22s var(--gmc-ease),color .22s var(--gmc-ease),transform .22s var(--gmc-ease),opacity .22s var(--gmc-ease);
}
.gmc-root button[class*="_outline"]{border:1px solid var(--gmc-line-strong);background:var(--gmc-surface-strong);color:var(--dsw-alias-label-primary);}
.gmc-root button[class*="_outline"]:hover:not(:disabled){border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line-strong));background:color-mix(in srgb,var(--gmc-accent) 6%,var(--gmc-surface-strong));}
.gmc-root button[class*="_primary"]{border-color:transparent;background:var(--gmc-ink);color:var(--gmc-on-ink);}
.gmc-root button[class*="_primary"]:hover:not(:disabled){background:var(--gmc-ink-2);}
.gmc-root button:disabled{opacity:.43;cursor:not-allowed;}
.gmc-root button:active:not(:disabled){transform:translateY(1px);}
.gmc-root [class*="_tag"]{padding:3px 7px;font-size:10px;font-weight:620;line-height:1.25;letter-spacing:.01em;}
.gmc-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}

.gmc-default-route{
  display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:14px;padding:15px 18px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 18%,var(--gmc-line));border-radius:18px;
  background:linear-gradient(100deg,color-mix(in srgb,var(--gmc-accent) 8%,var(--gmc-surface-strong)),var(--gmc-surface-strong) 58%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
}
.gmc-default-route-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:0 14px 28px -18px color-mix(in srgb,var(--gmc-ink) 76%,transparent);}
.gmc-default-route-title{font-size:14px;font-weight:680;letter-spacing:-.015em;}
.gmc-default-route-value{flex:none;max-width:58%;}
.gmc-default-route-value [class*="_tag"]{display:block;max-width:100%;overflow:hidden;padding:7px 10px;border-radius:10px;font-family:var(--gmc-mono);text-overflow:ellipsis;white-space:nowrap;}
.gmc-inline-alert{margin-top:7px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-inline-alert.is-danger{padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--gmc-danger) 8%,transparent);color:var(--gmc-danger);}

.gmc-binding-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch;}
.gmc-binding-card{
  position:relative;min-width:0;height:100%;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:12px 14px;
  padding:15px 16px 15px 20px;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-binding-card::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);transition:background-color .24s var(--gmc-ease);}
.gmc-binding-card.is-bound::before{background:var(--gmc-accent);}
.gmc-binding-card.is-dirty{border-color:color-mix(in srgb,var(--gmc-warn) 38%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-warn) 4%,var(--gmc-surface-strong));}
.gmc-binding-card.is-dirty::before{background:var(--gmc-warn);}
.gmc-binding-card.is-invalid{border-color:color-mix(in srgb,var(--gmc-danger) 30%,var(--gmc-line));}
.gmc-binding-card.is-invalid::before{background:var(--gmc-danger);}
.gmc-binding-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-binding-id{grid-column:1;grid-row:1;min-width:0;display:flex;align-items:flex-start;gap:11px;}
.gmc-board-glyph{width:36px;height:36px;flex:none;display:grid;place-items:center;border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);font-family:var(--dsw-font-family-brand,"PingFang SC",sans-serif);font-size:15px;font-weight:700;box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-binding-card.is-bound .gmc-board-glyph{background:color-mix(in srgb,var(--gmc-accent) 11%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 21%,transparent);}
.gmc-binding-ident{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:6px;}
.gmc-binding-name{min-width:0;display:flex;align-items:baseline;gap:8px;}
.gmc-binding-name strong{font-size:15px;font-weight:680;line-height:1.2;letter-spacing:-.02em;}
.gmc-binding-name code{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;}
.gmc-binding-ident>[class*="_tag"]{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-binding-controls{grid-column:1/-1;grid-row:2;display:grid!important;grid-template-columns:minmax(0,1.05fr) minmax(0,1.3fr) minmax(88px,.62fr)!important;gap:9px!important;margin:0!important;}
.gmc-binding-actions{grid-column:2;grid-row:1;align-self:start;display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px;}
.gmc-binding-warning{flex-basis:100%;color:var(--gmc-warn);font-size:11px;line-height:1.4;text-align:right;}
.gmc-binding-feedback{grid-column:1/-1;padding:0 2px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-binding-feedback.is-danger{color:var(--gmc-danger);}
.gmc-binding-card:last-child:nth-child(odd){grid-column:1/-1;grid-template-columns:minmax(210px,.72fr) minmax(420px,1.75fr) auto;align-items:center;gap:14px 16px;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:2;grid-row:1;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:3;grid-row:1;align-self:center;}
.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:2/-1;}

.gmc-savebar{
  position:sticky;bottom:-23px;z-index:3;display:flex;align-items:center;gap:12px;padding:13px 16px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line));border-radius:16px;
  background:color-mix(in srgb,var(--gmc-surface-strong) 95%,var(--gmc-paper));
  box-shadow:0 -18px 28px -26px color-mix(in srgb,var(--dsw-alias-label-primary) 46%,transparent),inset 0 1px 0 var(--gmc-sheen);
}
.gmc-savebar>div{margin-right:auto;min-width:0;}
.gmc-savebar strong{display:block;font-size:13px;font-weight:670;}
.gmc-savebar>span{max-width:40%;text-align:right;font-size:11px;}
.gmc-note{padding:10px 13px;border-left:2px solid var(--gmc-accent);border-radius:0 10px 10px 0;background:var(--gmc-accent-wash);color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;}

.gmc-section-intro,.gmc-section-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:0 2px;}
.gmc-section-intro>div:first-child,.gmc-section-head>div{min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;gap:5px 10px;}
.gmc-section-intro strong,.gmc-section-head strong{font-size:16px;font-weight:690;line-height:1.25;letter-spacing:-.025em;}
.gmc-section-intro span,.gmc-section-head span{color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-section-tools{display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;}
.gmc-section-tools>.gmc-dim{max-width:440px;overflow:hidden;text-align:right;text-overflow:ellipsis;white-space:nowrap;}

.gmc-capability-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch;}
.gmc-capability-card{
  position:relative;min-width:0;height:100%;display:flex;flex-direction:column;gap:12px;padding:14px 16px;overflow:hidden;
  border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-capability-card::before{content:"";position:absolute;left:0;top:13px;bottom:13px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);}
.gmc-capability-card.is-bound::before{background:var(--gmc-accent);}
.gmc-capability-card.is-unbound{border-color:var(--gmc-line);background:color-mix(in srgb,var(--gmc-paper) 72%,var(--gmc-surface-strong));}
.gmc-capability-card.is-editing{border-color:color-mix(in srgb,var(--gmc-accent) 32%,var(--gmc-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--gmc-accent) 6%,transparent),inset 0 1px 0 var(--gmc-sheen);}
.gmc-capability-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-capability-card.is-editing:hover{border-color:color-mix(in srgb,var(--gmc-accent) 32%,var(--gmc-line));}
.gmc-capability-card:last-child:nth-child(odd){grid-column:1/-1;}
.gmc-capability-card .gmc-card-head{align-items:center;gap:16px;}
.gmc-capability-title{min-width:0;display:grid;grid-template-columns:38px minmax(0,1fr);align-items:center;gap:12px;}
.gmc-capability-title>div{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;}
.gmc-capability-title .gmc-card-title{font-size:14.5px;font-weight:680;letter-spacing:-.015em;}
.gmc-capability-title .gmc-dim{font-size:11.5px;}
.gmc-capability-icon,.gmc-engine-icon{width:36px;height:36px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-capability-card.is-bound .gmc-capability-icon,.gmc-engine-card.is-online .gmc-engine-icon,.gmc-model-group .gmc-engine-icon{background:color-mix(in srgb,var(--gmc-accent) 11%,var(--gmc-surface));color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 21%,transparent);}
.gmc-card-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:7px;}
.gmc-route-value{max-width:190px;overflow:hidden;padding:6px 9px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-secondary);font-family:var(--gmc-mono);font-size:11px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty{color:var(--gmc-muted);background:transparent;}
.gmc-capability-card>.gmc-grid2{margin-top:0!important;padding:12px 0 0 50px;border-top:1px solid var(--gmc-line);gap:12px;}

.gmc-model-groups{display:flex;flex-direction:column;gap:14px;}
.gmc-model-group{overflow:hidden;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;border-bottom:1px solid var(--gmc-line);background:linear-gradient(90deg,color-mix(in srgb,var(--gmc-accent) 4%,var(--gmc-surface-strong)),var(--gmc-surface-strong) 55%);}
.gmc-model-engine{min-width:0;display:flex;align-items:center;gap:11px;}
.gmc-model-engine>div{min-width:0;display:flex;flex-direction:column;gap:5px;}
.gmc-model-engine-title{display:flex;align-items:center;flex-wrap:wrap;gap:7px;}
.gmc-model-engine-title strong{font-size:14px;font-weight:680;letter-spacing:-.015em;}
.gmc-count{flex:none;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:11px;font-variant-numeric:tabular-nums;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;padding:12px;}
.gmc-model-card{min-width:0;min-height:54px;display:flex;flex-direction:column;gap:4px;padding:10px 11px;border:1px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-paper) 66%,var(--gmc-surface-strong));transition:border-color .22s var(--gmc-ease),background-color .22s var(--gmc-ease);}
.gmc-model-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 4%,var(--gmc-surface-strong));transform:none;box-shadow:none;}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
.gmc-model-card-head strong{min-width:0;overflow-wrap:anywhere;font-family:var(--gmc-mono);font-size:11.5px;font-weight:610;line-height:1.45;}
.gmc-model-label{overflow:hidden;color:var(--gmc-muted);font-size:10.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-card-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:auto;}
.gmc-model-bound{padding:3px 6px;border-radius:6px;background:var(--gmc-accent-soft);color:var(--gmc-accent);font-size:10px;font-weight:620;}
.gmc-empty-state{display:flex;align-items:center;justify-content:center;gap:13px;padding:28px;border:1px dashed var(--gmc-line-strong);border-radius:18px;color:var(--gmc-muted);text-align:left;}
.gmc-empty-state>div{display:flex;flex-direction:column;gap:3px;}
.gmc-empty-state strong{color:var(--dsw-alias-label-primary);font-size:13.5px;}
.gmc-empty-state span{font-size:11.5px;}

.gmc-engine-stack{display:grid;grid-template-columns:minmax(320px,.78fr) minmax(520px,1.45fr);gap:14px;align-items:start;}
.gmc-engine-stack>.gmc-section-intro,.gmc-engine-stack>.gmc-engine-grid{grid-column:1/-1;}
.gmc-engine-stack>.gmc-custom-card{grid-column:1;}
.gmc-engine-stack>.gmc-runtime-card{grid-column:2;}
.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.gmc-engine-card{
  position:relative;min-width:0;display:flex;flex-direction:column;gap:10px;padding:16px 16px 15px 19px;
  border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .24s var(--gmc-ease),background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease);
}
.gmc-engine-card::before{content:"";position:absolute;left:0;top:15px;bottom:15px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);}
.gmc-engine-card.is-online::before{background:var(--gmc-ok);}
.gmc-engine-card.is-idle::before{background:var(--gmc-warn);}
.gmc-engine-card.is-disabled{opacity:.68;}
.gmc-engine-card:hover{border-color:var(--gmc-line-strong);background-color:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-engine-head{align-items:flex-start;gap:14px;}
.gmc-engine-title{min-width:0;display:flex;align-items:flex-start;gap:11px;}
.gmc-engine-title>div{min-width:0;}
.gmc-engine-title .gmc-card-title{font-size:14.5px;font-weight:680;line-height:1.3;letter-spacing:-.015em;}
.gmc-engine-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:6px;}
.gmc-engine-switch{display:flex;align-items:center;gap:6px;flex:none;padding-top:4px;}
.gmc-engine-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
.gmc-engine-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;}
.gmc-engine-route-note{display:flex;align-items:flex-start;gap:5px;margin-top:2px!important;padding-top:9px;border-top:1px solid var(--gmc-line);font-size:11px;line-height:1.55;}
.gmc-status{min-height:24px;max-width:100%;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gmc-muted);font-size:10.5px;font-weight:580;white-space:nowrap;}
.gmc-status.is-ok{background:color-mix(in srgb,var(--gmc-ok) 10%,transparent);color:var(--gmc-ok);}
.gmc-status.is-error{max-width:340px;background:color-mix(in srgb,var(--gmc-danger) 10%,transparent);color:var(--gmc-danger);}
.gmc-status-meta{max-width:210px;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;text-overflow:ellipsis;}
.gmc-wide-card{width:100%;min-width:0;padding:18px;}
.gmc-custom-card .gmc-grid3{grid-template-columns:1fr!important;gap:11px!important;margin-top:0!important;}
.gmc-panel-heading{display:flex;flex-direction:column;gap:3px;margin-bottom:14px;}
.gmc-panel-heading strong{font-size:15px;font-weight:690;letter-spacing:-.02em;}
.gmc-panel-heading span{color:var(--gmc-muted);font-size:11.5px;}
.gmc-panel-actions{display:flex;justify-content:flex-end;margin-top:13px;}
.gmc-runtime-card{display:flex;flex-direction:column;gap:9px;}
.gmc-runtime-card>.gmc-row:not(:first-child){margin-top:4px!important;padding-top:14px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-card>.gmc-row>div:first-child{font-size:13px;font-weight:680;letter-spacing:-.01em;}
.gmc-runtime-card>.gmc-stack{gap:5px!important;margin-top:0!important;padding:0;font-size:12px;animation:none;}
.gmc-runtime-card>.gmc-row:not(:first-child)>div:first-child{flex:1;min-width:0;}
.gmc-runtime-card .gmc-dim{font-size:11.5px;}
.gmc-custom-card>.gmc-stack{gap:7px!important;margin-top:12px!important;padding-top:12px;border-top:1px solid var(--gmc-line);animation:none;}

.gmc-error{flex:none;display:flex;align-items:center;gap:10px;margin:14px 20px 0;padding:12px 14px;border:1px solid color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));border-radius:14px;background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-surface-strong));color:var(--gmc-danger);}
.gmc-error>div{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.gmc-error>div strong{font-size:13px;}
.gmc-error span{overflow:hidden;font-size:11.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-loading{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.gmc-loading span{height:144px;border:1px solid var(--gmc-line);border-radius:18px;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong)),color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--gmc-surface-strong)),color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong)));background-size:220% 100%;animation:gmc-shimmer 1.35s var(--gmc-ease) infinite;}
.gmc-loading span:first-child{grid-column:1/-1;height:72px;}
.gmc-card{border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-card:hover{border-color:var(--gmc-line-strong);background:var(--gmc-surface-strong);transform:none;box-shadow:inset 0 1px 0 var(--gmc-sheen);}

/* V2 control room: one warm instrument surface, emerald signal accent, master-detail editors. */
.gmc-root{
  --gmc-accent:var(--dsw-alias-state-business-primary);
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 12%,transparent);
  --gmc-accent-wash:color-mix(in srgb,var(--gmc-accent) 7%,transparent);
  --gmc-ink-2:color-mix(in srgb,var(--gmc-ink) 90%,var(--gmc-accent));
  --gmc-ink-3:color-mix(in srgb,var(--gmc-ink) 82%,var(--gmc-accent));
  --gmc-accent-on-ink:color-mix(in srgb,var(--gmc-accent) 58%,var(--gmc-on-ink));
  --gmc-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong));
  background:
    radial-gradient(860px 390px at 6% -14%,color-mix(in srgb,var(--gmc-accent) 10%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 96%,var(--gmc-surface-soft)),var(--gmc-paper));
}
.gmc-root::before{background-image:linear-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent) 1px,transparent 1px);background-size:32px 32px;opacity:.2;}
.gmc-shell{width:min(100%,1580px);gap:13px;padding:21px 28px 23px;}
.gmc-topbar{gap:22px;padding:1px 2px;}
.gmc-brand-mark{width:54px;height:54px;border-radius:17px;background:linear-gradient(145deg,var(--gmc-ink-2),var(--gmc-ink));color:var(--gmc-accent-on-ink);}
.gmc-kicker{font-size:9.5px;letter-spacing:.15em;}
.gmc-identity h1{margin:3px 0 2px;font-size:37px;font-weight:730;letter-spacing:-.052em;}
.gmc-identity p{max-width:68ch;font-size:12.3px;line-height:1.55;}
.gmc-summary{min-width:470px;padding:7px 9px;border:1px solid var(--gmc-line);border-radius:16px;background:color-mix(in srgb,var(--gmc-surface-strong) 86%,transparent);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-summary-item{padding:2px 18px;}
.gmc-summary-item strong{font-size:27px;}
.gmc-summary-item:first-child strong{color:var(--gmc-accent);}
.gmc-route-band{grid-template-columns:174px minmax(0,1fr);border-radius:18px;margin-bottom:0;background:linear-gradient(118deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 67%,var(--gmc-ink-3) 100%);}
.gmc-route-band-title{padding:13px 17px;}
.gmc-route-band-title strong{font-size:11px;}
.gmc-route-band-list{grid-template-columns:repeat(6,minmax(0,1fr));padding:5px;gap:0 2px;}
.gmc-route-band-list button{padding:12px 12px 11px;}
.gmc-route-band-list button::before{top:14px;left:12px;}
.gmc-route-band-list button span{margin-top:15px;}
.gmc-workbench{border-radius:23px;background:var(--gmc-surface-strong);box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 36px 82px -60px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-nav{background:var(--gmc-surface-soft);border-bottom:1px solid var(--gmc-line);}
.gmc-nav-list{display:flex;align-items:center;gap:5px;padding:9px 11px;}
.gmc-nav-item{flex:0 1 250px;min-height:48px;grid-template-columns:32px minmax(0,1fr) auto;gap:9px;padding:7px 11px 7px 8px;border-radius:11px;transition:background-color .18s var(--gmc-ease),color .18s var(--gmc-ease),transform .18s var(--gmc-ease);}
.gmc-nav-item::after{display:none;}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 6%,transparent);transform:translateY(-1px);}
.gmc-nav-item.is-active{background:var(--gmc-ink);color:var(--gmc-on-ink);box-shadow:0 10px 22px -18px color-mix(in srgb,var(--gmc-ink) 78%,transparent);}
.gmc-nav-icon{width:32px;height:32px;border-radius:9px;}
.gmc-nav-item.is-active .gmc-nav-icon{background:color-mix(in srgb,var(--gmc-on-ink) 11%,transparent);color:var(--gmc-accent-on-ink);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
.gmc-nav-copy strong{font-size:12.5px;font-weight:650;}
.gmc-nav-detail{font-size:9.8px;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-on-ink-muted);}
.gmc-workspace{background:var(--gmc-surface-strong);}
.gmc-workspace-head{padding:13px 20px;min-height:62px;background:linear-gradient(180deg,color-mix(in srgb,var(--gmc-surface-strong) 92%,var(--gmc-surface-soft)),var(--gmc-surface-strong));}
.gmc-workspace-title{gap:3px 9px;}
.gmc-workspace-title>span{font-size:9.5px;letter-spacing:.11em;}
.gmc-workspace-title strong{font-size:19px;font-weight:710;}
.gmc-workspace-title p{font-size:11.5px;}
.gmc-workspace-scroll{padding:17px 20px 24px;background:color-mix(in srgb,var(--gmc-paper) 42%,var(--gmc-surface-strong));}
.gmc-live{min-height:30px;border-radius:9px;font-size:10.5px;}
.gmc-stack{gap:13px;}
.gmc-default-route{grid-template-columns:38px minmax(0,1fr) auto;align-items:center;gap:11px;padding:11px 13px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-default-route-icon{width:36px;height:36px;border-radius:11px;background:var(--gmc-accent-wash);color:var(--gmc-accent);}
.gmc-default-route-copy{min-width:0;}
.gmc-default-route-title{font-size:12.5px;font-weight:680;}
.gmc-default-route-copy>.gmc-dim{margin-top:2px;font-size:10.5px;}
.gmc-default-route-value{max-width:none;}
.gmc-default-route-value [class*="_tag"]{max-width:460px!important;overflow:visible!important;text-overflow:clip!important;}
.gmc-binding-desk{min-width:0;display:grid;grid-template-columns:minmax(220px,272px) minmax(0,1fr);gap:11px;align-items:start;}
.gmc-board-rail{position:sticky;top:0;min-width:0;overflow:hidden;border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-soft);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-board-rail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px 9px;border-bottom:1px solid var(--gmc-line);}
.gmc-board-rail-head span{display:block;color:var(--gmc-muted);font-size:9px;font-weight:650;letter-spacing:.09em;}
.gmc-board-rail-head strong{display:block;margin-top:2px;font-size:12px;font-weight:680;}
.gmc-board-list{display:grid;gap:3px;max-height:min(59vh,620px);overflow-y:auto;padding:6px;scrollbar-width:thin;}
.gmc-board-item{width:100%;min-width:0;display:grid;grid-template-columns:29px minmax(0,1fr) 9px;align-items:center;gap:8px;padding:8px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;transition:background-color .18s var(--gmc-ease),border-color .18s var(--gmc-ease),transform .18s var(--gmc-ease);}
.gmc-board-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-surface-strong));transform:translateX(1px);}
.gmc-board-item.is-active{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent),0 8px 16px -16px color-mix(in srgb,var(--dsw-alias-label-primary) 44%,transparent);}
.gmc-board-item .gmc-board-glyph{width:29px;height:29px;border-radius:8px;font-size:11px;}
.gmc-board-item-copy{min-width:0;display:block;}
.gmc-board-item-copy strong,.gmc-board-item-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-board-item-copy strong{font-size:11.5px;font-weight:660;}
.gmc-board-item-copy small{margin-top:2px;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9.2px;}
.gmc-board-flag{width:7px;height:7px;border-radius:50%;background:var(--gmc-line-strong);}
.gmc-board-flag.is-bound{background:var(--gmc-accent);box-shadow:0 0 0 3px var(--gmc-accent-wash);}
.gmc-board-flag.is-dirty{background:var(--dsw-alias-state-warn-primary);}
.gmc-board-flag.is-invalid{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-error-primary) 11%,transparent);}
.gmc-binding-editor{min-width:0;}
.gmc-binding-card.is-editor{display:block;padding:17px 18px;border:1px solid var(--gmc-line);border-radius:17px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen),0 24px 48px -44px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.gmc-editor-head .gmc-binding-id{gap:11px;}
.gmc-editor-head .gmc-board-glyph{width:38px;height:38px;border-radius:11px;font-size:14px;}
.gmc-editor-head .gmc-binding-ident{gap:4px;}
.gmc-binding-name{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gmc-binding-name strong{font-size:16px;font-weight:700;letter-spacing:-.018em;}
.gmc-binding-name code{font-size:9.5px;}
.gmc-editor-head .gmc-dim{font-size:10.5px;}
.gmc-editor-actions{max-width:none;}
.gmc-editor-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;padding:9px 10px;border:1px solid var(--gmc-line);border-radius:11px;background:var(--gmc-surface-soft);}
.gmc-editor-status>span:first-child{color:var(--gmc-muted);font-size:9.5px;font-weight:650;letter-spacing:.05em;}
.gmc-binding-card .gmc-binding-controls{margin-top:14px;padding:0;}
.gmc-binding-card .gmc-binding-controls.gmc-grid3{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.gmc-binding-warning{display:block;margin-top:9px;color:var(--dsw-alias-state-warn-label);font-size:10.5px;}
.gmc-binding-feedback{margin-top:9px;}
.gmc-savebar{position:sticky;bottom:-24px;z-index:8;display:flex;align-items:center;gap:12px;padding:11px 13px;border:1px solid var(--gmc-line);border-radius:14px;background:color-mix(in srgb,var(--gmc-surface-strong) 94%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 18px 42px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 52%,transparent);}
.gmc-savebar>div{min-width:0;margin-right:auto;}
.gmc-savebar strong{display:block;font-size:11.5px;font-weight:680;}
.gmc-savebar .gmc-dim{margin-top:2px;font-size:10px;}
.gmc-save-message{max-width:46ch;color:var(--gmc-muted);font-size:10.5px;line-height:1.45;}
.gmc-note{border-left:2px solid var(--gmc-accent);border-radius:0 9px 9px 0;background:linear-gradient(90deg,var(--gmc-accent-wash),transparent);}

.gmc-models-page{gap:12px;}
.gmc-capability-board,.gmc-catalog-panel{min-width:0;padding:15px;border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-panel-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:12px;}
.gmc-panel-kicker{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:680;letter-spacing:.11em;}
.gmc-panel-head h3{margin:3px 0 2px;font-size:17px;font-weight:710;line-height:1.25;letter-spacing:-.025em;}
.gmc-panel-head p{margin:0;max-width:68ch;color:var(--gmc-muted);font-size:11px;line-height:1.55;}
.gmc-panel-side{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;}
.gmc-inline-message{max-width:42ch;color:var(--gmc-muted);font-size:10px;line-height:1.4;}
.gmc-capability-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.gmc-capability-card{min-width:0;padding:11px 12px;border:1px solid var(--gmc-line);border-radius:12px;background:var(--gmc-surface-soft);box-shadow:none;transition:border-color .18s var(--gmc-ease),background-color .18s var(--gmc-ease),box-shadow .18s var(--gmc-ease);}
.gmc-capability-card:hover{border-color:var(--gmc-line-strong);background:var(--gmc-surface-strong);}
.gmc-capability-card.is-bound{box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-card.is-unbound{background:color-mix(in srgb,var(--gmc-surface-strong) 76%,var(--gmc-paper));}
.gmc-capability-card.is-editing{grid-column:1/-1;border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-main{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;gap:9px;}
.gmc-capability-icon{width:32px;height:32px;border-radius:9px;background:var(--gmc-accent-wash);color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 15%,transparent);}
.gmc-capability-copy{min-width:0;}
.gmc-capability-title{display:flex;align-items:baseline;gap:7px;min-width:0;}
.gmc-capability-title strong{font-size:12px;font-weight:680;white-space:nowrap;}
.gmc-capability-title span{color:var(--gmc-muted);font-size:9.8px;white-space:nowrap;}
.gmc-route-value{min-width:0;display:flex;align-items:center;gap:6px;margin-top:5px;overflow:hidden;font-size:9.8px;}
.gmc-route-value span{flex:none;color:var(--gmc-accent);font-family:var(--gmc-mono);font-weight:650;}
.gmc-route-value strong{min-width:0;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-weight:520;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty span{color:var(--gmc-muted);}
.gmc-capability-editor{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--gmc-line);}
.gmc-catalog-head{margin-bottom:10px;}
.gmc-catalog-toolbar{display:grid;grid-template-columns:minmax(210px,1fr) auto;gap:8px 12px;margin-bottom:12px;padding:10px;border:1px solid var(--gmc-line);border-radius:12px;background:var(--gmc-surface-soft);}
.gmc-catalog-search{min-width:0;display:flex;align-items:center;gap:7px;padding:0 8px;border:1px solid var(--gmc-line);border-radius:9px;background:var(--gmc-surface-strong);color:var(--gmc-muted);}
.gmc-catalog-search>svg{flex:none;}
.gmc-catalog-search input{flex:1;min-width:0;height:32px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:11px;outline:0;}
.gmc-catalog-search button{width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--gmc-muted);cursor:pointer;}
.gmc-filter-row{min-width:0;display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end;}
.gmc-filter-row:last-child{grid-column:2;}
.gmc-filter-row>span{padding-right:4px;color:var(--gmc-muted);font-size:9px;font-weight:660;letter-spacing:.05em;}
.gmc-filter-row button{min-height:26px;padding:0 8px;border:1px solid var(--gmc-line);border-radius:7px;background:var(--gmc-surface-strong);color:var(--gmc-muted);font-size:9.8px;font-weight:620;line-height:1;white-space:nowrap;cursor:pointer;transition:color .16s,background-color .16s,border-color .16s,transform .16s;}
.gmc-filter-row button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gmc-line-strong);transform:translateY(-1px);}
.gmc-filter-row button.is-active{color:var(--gmc-accent);border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));background:var(--gmc-accent-wash);}
.gmc-model-groups{display:grid;gap:10px;}
.gmc-model-group{border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-soft);overflow:hidden;}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-bottom:1px solid var(--gmc-line);background:color-mix(in srgb,var(--gmc-surface-strong) 68%,transparent);}
.gmc-model-engine{display:flex;align-items:center;gap:9px;}
.gmc-model-engine .gmc-engine-icon{width:30px;height:30px;border-radius:9px;}
.gmc-model-engine-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-model-engine-title strong{font-size:11.5px;font-weight:680;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:6px;padding:9px;}
.gmc-model-card{min-width:0;padding:9px 10px;border:1px solid var(--gmc-line);border-radius:10px;background:var(--gmc-surface-strong);box-shadow:none;}
.gmc-model-card:hover{border-color:var(--gmc-line-strong);box-shadow:0 10px 22px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-model-card.is-bound{border-color:color-mix(in srgb,var(--gmc-accent) 26%,var(--gmc-line));box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
.gmc-model-card-head strong{min-width:0;overflow:hidden;font-family:var(--gmc-mono);font-size:10.5px;font-weight:650;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-label{margin-top:4px;font-size:9.8px;}
.gmc-model-card-foot{margin-top:7px;padding-top:6px;border-top:1px solid var(--gmc-line);}

.gmc-engine-stack{gap:12px;}
.gmc-engine-stack>.gmc-section-intro{padding:12px 14px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-strong);}
.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;}
.gmc-engine-card{min-width:0;display:flex;flex-direction:column;gap:9px;padding:14px;border:1px solid var(--gmc-line);border-radius:15px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-online{box-shadow:inset 3px 0 0 var(--gmc-ok),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-idle{box-shadow:inset 3px 0 0 var(--dsw-alias-state-warn-primary),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-disabled{background:color-mix(in srgb,var(--gmc-surface-strong) 72%,var(--gmc-paper));box-shadow:none;opacity:.78;}
.gmc-engine-head{align-items:flex-start;}
.gmc-engine-title{gap:9px;}
.gmc-engine-card .gmc-engine-icon{width:32px;height:32px;border-radius:9px;background:var(--gmc-accent-wash);color:var(--gmc-accent);}
.gmc-engine-meta{gap:6px;}
.gmc-engine-switch{gap:6px;}
.gmc-engine-address{gap:6px;}
.gmc-engine-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-engine-route-note{padding:7px 8px;border:1px solid var(--gmc-line);border-radius:9px;background:var(--gmc-surface-soft);font-size:9.8px;line-height:1.5;}
.gmc-wide-card{border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-soft);box-shadow:inset 0 1px 0 var(--gmc-sheen);padding:14px;}
.gmc-panel-heading strong{font-size:12.5px;font-weight:680;}
.gmc-panel-heading span{font-size:10.5px;}
.gmc-custom-card .gmc-grid3{gap:9px;}
.gmc-panel-actions{margin-top:9px;}
.gmc-runtime-card>.gmc-row{flex-wrap:wrap;gap:8px!important;}
.gmc-runtime-card>.gmc-row:not(:first-child){margin-top:12px!important;padding-top:12px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-card .gmc-dim{font-size:10px;line-height:1.6;}

@keyframes gmc-enter{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-content-in{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-shimmer{0%{background-position:120% 0;}100%{background-position:-120% 0;}}
@keyframes gmc-spin{to{transform:rotate(360deg);}}
.gmc-spin{animation:gmc-spin .9s linear infinite;}

@container gaea-modelcenter (max-width:1320px){
  .gmc-shell{padding:20px 20px 22px;}
  .gmc-engine-stack{grid-template-columns:1fr;}
  .gmc-engine-stack>.gmc-custom-card,.gmc-engine-stack>.gmc-runtime-card{grid-column:1;}
}
@container gaea-modelcenter (max-width:1040px){
  .gmc-binding-grid{grid-template-columns:1fr;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){grid-column:auto;grid-template-columns:minmax(230px,.82fr) minmax(0,1.8fr) auto;align-items:center;gap:12px 14px;}
  .gmc-binding-card .gmc-binding-id,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
  .gmc-binding-card .gmc-binding-controls,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:2;grid-row:1;}
  .gmc-binding-card .gmc-binding-actions,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:3;grid-row:1;align-self:center;}
  .gmc-binding-card .gmc-binding-feedback,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:2/-1;}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-shell{padding:17px 16px 19px;}
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:16px;padding-top:2px;}
  .gmc-summary{width:100%;min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:4px 16px;}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{flex-direction:row;align-items:center;justify-content:flex-start;gap:10px;padding:10px 16px;border-right:0;border-bottom:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
  .gmc-route-band-title strong{font-size:11px;}
  .gmc-route-band-list{overflow-x:auto;grid-template-columns:repeat(5,minmax(158px,1fr));scrollbar-width:none;}
  .gmc-route-band-list::-webkit-scrollbar{display:none;}
  .gmc-route-band-list::before{right:auto;width:calc(100% - 32px);min-width:740px;}
  .gmc-workspace-head{padding:16px 18px;}
  .gmc-workspace-scroll{padding:16px 16px 20px;}
  .gmc-savebar{bottom:-21px;}
  .gmc-default-route-value{max-width:52%;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-capability-card:last-child:nth-child(odd){grid-column:auto;}
}
@container gaea-modelcenter (max-width:800px){
  .gmc-identity h1{font-size:31px;}
  .gmc-nav-item{min-height:70px;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:12px;}
  .gmc-nav-icon{width:36px;height:36px;}
  .gmc-nav-detail{display:none;}
  .gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:12px 14px;}
  .gmc-binding-card .gmc-binding-id,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-id{grid-column:1;grid-row:1;}
  .gmc-binding-card .gmc-binding-actions,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-actions{grid-column:2;grid-row:1;align-self:start;}
  .gmc-binding-card .gmc-binding-controls,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-controls{grid-column:1/-1;grid-row:2;}
  .gmc-binding-card .gmc-binding-feedback,.gmc-binding-card:last-child:nth-child(odd) .gmc-binding-feedback{grid-column:1/-1;}
  .gmc-capability-card .gmc-card-head{align-items:flex-start;flex-direction:column;}
  .gmc-capability-card .gmc-card-actions{width:100%;justify-content:flex-start;}
  .gmc-capability-card>.gmc-grid2{grid-template-columns:1fr;padding-left:0;}
}
@container gaea-modelcenter (max-width:660px){
  .gmc-shell{gap:12px;padding:14px 12px 16px;}
  .gmc-brand-mark{width:44px;height:44px;border-radius:14px;}
  .gmc-identity h1{font-size:28px;}
  .gmc-summary-item{padding:3px 11px;}
  .gmc-summary-item strong{font-size:25px;}
  .gmc-summary-item em{display:none;}
  .gmc-route-band{border-radius:18px;}
  .gmc-route-band-title strong{display:none;}
  .gmc-route-band-list button{padding:13px 14px 12px;}
  .gmc-workbench{border-radius:21px;}
  .gmc-nav-list{display:flex;flex-direction:row;overflow-x:auto;padding:0 4px;scrollbar-width:none;}
  .gmc-nav-list::-webkit-scrollbar{display:none;}
  .gmc-nav-item{flex:0 0 190px;min-height:64px;}
  .gmc-workspace-head{align-items:flex-start;flex-direction:column;gap:11px;padding:15px 14px;}
  .gmc-workspace-actions{width:100%;justify-content:space-between;}
  .gmc-workspace-title p{display:none;}
  .gmc-workspace-scroll{padding:14px 12px 18px;}
  .gmc-stack{gap:14px;}
  .gmc-default-route{grid-template-columns:40px minmax(0,1fr);gap:11px;padding:13px 14px;}
  .gmc-default-route-icon{width:38px;height:38px;border-radius:12px;}
  .gmc-default-route .gmc-split{align-items:flex-start;flex-direction:column;gap:9px;}
  .gmc-default-route-value{max-width:100%;}
  .gmc-binding-card,.gmc-binding-card:last-child:nth-child(odd){display:flex;align-items:stretch;flex-direction:column;gap:12px;padding:14px 14px 14px 18px;}
  .gmc-binding-actions{max-width:none;justify-content:flex-start;}
  .gmc-binding-warning{flex-basis:auto;text-align:left;}
  .gmc-binding-controls{grid-template-columns:1fr!important;}
  .gmc-binding-feedback{grid-column:auto;}
  .gmc-savebar{bottom:-19px;align-items:flex-start;flex-wrap:wrap;}
  .gmc-savebar>span{max-width:100%;flex-basis:100%;text-align:left;}
  .gmc-section-intro,.gmc-section-head{align-items:flex-start;flex-direction:column;gap:9px;}
  .gmc-section-tools{width:100%;justify-content:flex-start;flex-wrap:wrap;}
  .gmc-section-tools>.gmc-dim{max-width:100%;text-align:left;white-space:normal;}
  .gmc-grid2,.gmc-grid3,.gmc-loading{grid-template-columns:1fr;}
  .gmc-loading span:first-child{grid-column:auto;height:112px;}
  .gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-panel-heading{padding:0 1px;}
}
@container gaea-modelcenter (max-width:430px){
  .gmc-summary{grid-template-columns:1fr;border-top:1px solid var(--gmc-line);}
  .gmc-summary-item{padding:9px 0;border-left:0!important;border-top:1px solid var(--gmc-line);}
  .gmc-summary-item:first-child{border-top:0!important;}
  .gmc-summary-item strong{display:inline-block;margin:0 5px 0 0;font-size:21px;}
  .gmc-summary-item span{display:inline-block;min-width:68px;}
  .gmc-summary-item em{display:inline;margin-left:6px;}
  .gmc-nav-item{flex-basis:164px;}
  .gmc-brand-mark{width:40px;height:40px;border-radius:12px;}
  .gmc-identity h1{font-size:25px;}
  .gmc-runtime-card>.gmc-row:not(:first-child){align-items:flex-start!important;flex-direction:column;gap:8px!important;}
}
.gmc-capability-card:last-child:nth-child(odd){grid-column:auto;}
@container gaea-modelcenter (max-width:1220px){
  .gmc-shell{padding:19px 19px 21px;}
  .gmc-binding-desk{grid-template-columns:minmax(205px,238px) minmax(0,1fr);}
  .gmc-catalog-toolbar{grid-template-columns:1fr;}
  .gmc-filter-row,.gmc-filter-row:last-child{grid-column:auto;justify-content:flex-start;}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:13px;}
  .gmc-summary{width:100%;min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{align-items:center;flex-direction:row;justify-content:flex-start;gap:10px;padding:9px 13px;border-right:0;border-bottom:1px solid color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);}
  .gmc-route-band-title strong{display:block;font-size:10.5px;}
  .gmc-route-band-list{grid-template-columns:repeat(5,minmax(0,1fr));}
  .gmc-binding-desk{grid-template-columns:1fr;}
  .gmc-board-rail{position:static;}
  .gmc-board-list{display:flex;max-height:none;overflow-x:auto;padding:6px;}
  .gmc-board-item{flex:0 0 190px;}
  .gmc-filter-row button{min-height:32px;}
}
@container gaea-modelcenter (max-width:760px){
  .gmc-shell{gap:11px;padding:14px 12px 16px;}
  .gmc-brand-mark{width:46px;height:46px;border-radius:15px;}
  .gmc-identity h1{font-size:31px;}
  .gmc-summary{padding:6px 7px;}
  .gmc-summary-item{padding:2px 11px;}
  .gmc-summary-item strong{font-size:23px;}
  .gmc-route-band{grid-template-columns:1fr;border-radius:16px;}
  .gmc-route-band-list{grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-route-band-list::before{min-width:0;width:calc(100% - 24px);}
  .gmc-nav-list{overflow-x:auto;padding:7px 8px;scrollbar-width:none;}
  .gmc-nav-list::-webkit-scrollbar{display:none;}
  .gmc-nav-item{flex:0 0 190px;min-height:48px;}
  .gmc-workspace-head{align-items:flex-start;flex-direction:column;gap:8px;padding:12px 14px;}
  .gmc-workspace-actions{width:100%;justify-content:space-between;}
  .gmc-workspace-scroll{padding:13px 12px 18px;}
  .gmc-default-route{grid-template-columns:36px minmax(0,1fr);align-items:start;}
  .gmc-default-route-value{grid-column:1/-1;max-width:100%;padding-left:47px;}
  .gmc-editor-head{align-items:flex-start;flex-direction:column;gap:11px;}
  .gmc-editor-actions{width:100%;justify-content:flex-start;}
  .gmc-binding-card.is-editor{display:block;padding:14px;}
  .gmc-binding-card .gmc-binding-controls.gmc-grid3{grid-template-columns:1fr;}
  .gmc-savebar{bottom:-18px;align-items:stretch;flex-direction:column;}
  .gmc-save-message{max-width:none;}
  .gmc-panel-head{align-items:flex-start;flex-direction:column;gap:8px;}
  .gmc-panel-side{width:100%;justify-content:flex-start;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-capability-card.is-editing{grid-column:auto;}
  .gmc-capability-editor{grid-template-columns:1fr;}
  .gmc-catalog-toolbar{grid-template-columns:1fr;}
  .gmc-filter-row,.gmc-filter-row:last-child{grid-column:auto;justify-content:flex-start;}
  .gmc-model-card-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));}
  .gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-runtime-card>.gmc-row:not(:first-child){align-items:flex-start!important;flex-direction:column;gap:7px!important;}
}
@container gaea-modelcenter (max-width:500px){
  .gmc-summary{grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:2px 8px;}
  .gmc-summary-item strong{font-size:21px;}
  .gmc-summary-item em{display:none;}
  .gmc-nav-item{flex-basis:168px;}
  .gmc-capability-main{grid-template-columns:30px minmax(0,1fr);}
  .gmc-capability-main>.gmc-btn,.gmc-capability-main>.gmc-card-actions{grid-column:1/-1;justify-self:start;}
  .gmc-capability-title{align-items:flex-start;flex-direction:column;gap:1px;}
  .gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-default-route-value{padding-left:0;}
  .gmc-board-item{flex-basis:174px;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
/* \u624B\u673A\u6863\uFF082026-12-19 \u771F\u673A\uFF09\uFF1Ahero+\u6982\u89C8+\u8DEF\u7531\u5E26\u5360 ~740px \u56FA\u5B9A\uFF0C\u5185\u6EDA\u7A97\u53EA\u5269 60px
   \uFF08scrollH 817 / clientH 60\uFF0C\u7B49\u4E8E\u4E0D\u80FD\u6EDA\uFF09\u3002\u538B\u6241\u4E09\u4EF6\u5957\u5E76\u628A\u6EDA\u52A8\u6743\u4EA4\u8FD8\u6574\u9875\u3002 */
/* root \u662F\u5BB9\u5668\u672C\u8EAB\u2014\u2014\u5BB9\u5668\u67E5\u8BE2\u89C4\u5219\u4E0D\u4F5C\u7528\u4E8E\u5BB9\u5668\u5143\u7D20\uFF0C\u6EDA\u52A8\u6743\u79FB\u4EA4\u5FC5\u987B\u8D70\u666E\u901A\u5A92\u4F53\u67E5\u8BE2 */
@media (max-width:700px){
  .gmc-root{overflow-y:auto;}
}
@container gaea-modelcenter (max-width:700px){
  .gmc-shell{height:auto;min-height:100%;padding:12px 14px 18px;gap:10px;}
  .gmc-topbar{flex-direction:column;align-items:stretch;gap:8px;padding:0;}
  .gmc-brand-mark{width:40px;height:40px;border-radius:12px;}
  .gmc-brand-mark svg{width:18px;height:18px;}
  .gmc-kicker{display:none;}
  .gmc-identity h1{font-size:24px;}
  .gmc-identity p{display:none;}
  .gmc-summary{min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:3px 12px;}
  .gmc-summary-item strong{font-size:20px;}
  .gmc-summary-item strong small{font-size:11px;}
  /* \u8DEF\u7531\u5E26\uFF1A\u4E09\u5217\u7F51\u683C\u5728\u624B\u673A\u4E0A\u628A\u6A21\u578B\u540D\u5168\u622A\u6210\u300Czai-coding-cn\u2026\u300D\u2014\u2014\u6539\u6A2A\u6ED1\u5361\u7247\uFF0C\u6A21\u578B\u540D\u6298\u4E24\u884C */
  .gmc-route-band{display:flex;flex-direction:column;padding:12px;}
  .gmc-route-band-title{flex-direction:row;align-items:center;gap:8px;padding:0 2px 10px;border-right:0;}
  .gmc-route-band-list{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding:2px;}
  .gmc-route-band-list::-webkit-scrollbar{display:none;}
  .gmc-route-band-list::before{display:none;}
  .gmc-route-band-list button{flex:0 0 46%;min-height:70px;scroll-snap-align:start;padding:12px 12px 11px;border:1px solid color-mix(in srgb,var(--gmc-on-ink) 12%,transparent)!important;border-radius:12px;background:color-mix(in srgb,var(--gmc-on-ink) 5%,transparent);}
  .gmc-route-band-list button:first-child{border-left:1px solid color-mix(in srgb,var(--gmc-on-ink) 12%,transparent);}
  .gmc-route-band-list button::before{top:13px;left:12px;width:7px;height:7px;}
  .gmc-route-band-list button span{margin-top:14px;}
  .gmc-route-band-list button strong{display:-webkit-box;overflow-wrap:anywhere;white-space:normal;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gmc-workspace{flex:none;overflow:visible;border-radius:14px;}
  .gmc-workspace-scroll{overflow:visible;padding:12px 12px 18px;}
  /* \u5DE5\u4F5C\u533A\u9875\u7B7E\uFF1A\u4E09\u7B49\u5206\u4E00\u884C\u5E76\u5438\u9876\uFF08\u7B2C\u4E09\u4E2A\u539F\u5148\u6A2A\u7740\u6EA2\u51FA\u5C4F\u5E55\u5916\uFF09 */
  .gmc-workbench{overflow:visible;}
  .gmc-nav{position:sticky;top:0;z-index:6;overflow:hidden;margin:0 -14px;padding:8px 14px;border-radius:14px 14px 0 0;background:color-mix(in srgb,var(--gmc-surface-strong) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}
  .gmc-nav-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:0;}
  .gmc-nav-item{flex:none;min-width:0;min-height:46px;grid-template-columns:22px minmax(0,1fr);gap:8px;padding:8px 10px;}
  .gmc-nav-icon{width:22px;height:22px;border-radius:7px;}
  .gmc-nav-copy{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
}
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
