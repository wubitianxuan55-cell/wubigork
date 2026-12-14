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
    return `\u7ED1\u5B9A\u65E0\u6548\uFF1A${issue.provider}/${issue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55${issue.candidates.length ? `\uFF08\u73B0\u6709\uFF1A${issue.candidates.join("\u3001")}\uFF09` : ""}\u2014\u2014\u65B0\u4F1A\u8BDD\u4F1A\u5148\u7528\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B\uFF0C\u8BF7\u6539\u9009\u3002`;
  }
  if (issue.kind === "provider-unregistered") return `\u8DEF\u7531 ${issue.provider} \u5F53\u524D\u672A\u6CE8\u518C\uFF08\u5F15\u64CE\u672A\u542F\u52A8\u6216\u672A\u914D\u7F6E\uFF1F\uFF09\uFF0C\u65B0\u4F1A\u8BDD\u5148\u4E0D\u7ED1\u5B9A\u3002`;
  return `\u6A21\u578B\u76EE\u5F55\u6682\u65F6\u8BFB\u4E0D\u51FA\uFF08${issue.detail || "\u76EE\u5F55\u4E3A\u7A7A"}\uFF09\uFF0C\u8FD9\u6761\u7ED1\u5B9A\u662F\u5426\u6709\u6548\u5F85\u5B9A\u3002`;
};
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
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-card gmc-global-strip", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-split", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-card-title", children: "\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u672A\u5355\u72EC\u7ED1\u5B9A\u7684\u9884\u8BBE\u7531\u8FD9\u91CC\u515C\u5E95\u3002" }),
        defaultIssue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            className: "gmc-dim",
            role: defaultIssue.kind === "not-in-catalog" ? "alert" : void 0,
            style: defaultIssue.kind === "not-in-catalog" ? { color: "var(--gmc-danger)" } : void 0,
            children: defaultIssue.kind === "not-in-catalog" ? `\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B ${defaultIssue.provider}/${defaultIssue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55\u2014\u2014\u672A\u7ED1\u5B9A\u7684\u677F\u5757\u65B0\u4F1A\u8BDD\u4F1A\u843D\u5230\u300C\u8BF7\u9009\u62E9\u6A21\u578B\u300D\uFF0C\u8BF7\u5230\u8BBE\u7F6E\u9875\u6539\u9ED8\u8BA4\u6A21\u578B\u3002` : issueNote(defaultIssue)
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: defaultIssue?.kind === "not-in-catalog" ? "danger" : "outline", children: [
        bindingsSnap.defaultModel?.provider || "\u2014",
        " / ",
        bindingsSnap.defaultModel?.model || "\u2014"
      ] })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-binding-grid", children: bindingsSnap.boards.map((row) => {
      const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
      const provider = providers.find((p) => p.id === draft.provider);
      const eff = bindingsSnap.bindings[row.preset];
      const bound = !!eff;
      const rowDirty = (() => {
        const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
        return JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
      })();
      const issue = rowDirty ? void 0 : issues.find((i) => i.preset === row.preset);
      const setDraft = (patch) => setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }));
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-card gmc-binding-card${rowDirty ? " is-dirty" : ""}`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-card-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-title-line", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-card-title", children: row.board }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
              "\u9884\u8BBE ",
              row.preset
            ] }),
            rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u672A\u4FDD\u5B58" }) : bound ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: issue?.kind === "not-in-catalog" ? "danger" : issue ? "warning" : "info", children: [
              eff.provider,
              " / ",
              eff.model,
              eff.reasoningEffort ? ` \xB7 ${eff.reasoningEffort}` : ""
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u9ED8\u8BA4" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-card-actions", children: [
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
            draft.provider && !draft.model && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u9009\u4E86\u4F9B\u5E94\u5546\u540E\u8FD8\u9700\u9009\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                disabled: busy || !rowDirty || !!draft.provider && !draft.model,
                onClick: () => void submitBindings(`${row.board} \u5DF2\u7ED1\u5B9A${draft.provider ? `\uFF1A${draft.provider}/${draft.model}` : "\u56DE\u9ED8\u8BA4"} \xB7 \u65B0\u4F1A\u8BDD\u751F\u6548`),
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
        ] }),
        issue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            className: "gmc-dim",
            role: issue.kind === "not-in-catalog" ? "alert" : void 0,
            style: issue.kind === "not-in-catalog" ? { color: "var(--gmc-danger)" } : void 0,
            children: issueNote(issue)
          }
        )
      ] }, row.preset);
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-savebar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-card-title", children: "\u8DEF\u7531\u8349\u7A3F" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: dirtyPresets.length ? `${dirtyPresets.length} \u4E2A\u9884\u8BBE\u5C1A\u672A\u4FDD\u5B58` : "\u5F53\u524D\u7ED1\u5B9A\u5747\u5DF2\u751F\u6548" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", onClick: save, disabled: busy, children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : dirtyPresets.length ? `\u4FDD\u5B58\u7ED1\u5B9A\uFF08${dirtyPresets.length} \u5904\u672A\u4FDD\u5B58\uFF09` : "\u4FDD\u5B58\u7ED1\u5B9A" }),
      msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: msg })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-note", children: "\u7ED1\u5B9A\u53EA\u56FA\u5B9A\u65B0\u4F1A\u8BDD\uFF1B\u4F1A\u8BDD\u5185\u624B\u52A8\u9009\u62E9\u7684\u6A21\u578B\u4ECD\u7136\u4F18\u5148\u3002" })
  ] });
}
function CapabilitiesTab({ engines, caps, onChanged }) {
  const [editing, setEditing] = (0, import_react.useState)("");
  const [draft, setDraft] = (0, import_react.useState)({ engine: "", model: "" });
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  const setDraftPatch = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const modelGroups = engines.map((engine) => ({ engine, models: engine.models || [] })).filter((group) => group.models.length > 0);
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
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-section-intro", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u80FD\u529B\u8DEF\u7531" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6BCF\u4E2A\u80FD\u529B\u72EC\u7ACB\u9009\u62E9\u5F15\u64CE\u548C\u6A21\u578B\uFF0C\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-section-tools", children: [
        msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: msg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "info", children: [
          Object.values(caps || {}).filter((row) => row?.engine && row?.model).length,
          " / ",
          CAPABILITIES.length,
          " \u5DF2\u7ED1\u5B9A"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-capability-grid", children: CAPABILITIES.map((cap) => {
      const cur = caps?.[cap.id] || {};
      const editingThis = editing === cap.id;
      const pool = engines.find((e) => e.id === draft.engine)?.models || [];
      const filtered = pool.filter((m) => (m.kind || "llm") === cap.kind);
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-card gmc-capability-card${cur.engine ? " is-bound" : ""}`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-capability-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 14 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-card-title", children: cap.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: cap.hint })
            ] })
          ] }),
          !editingThis ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `gmc-route-value${cur.engine ? "" : " is-empty"}`, children: cur.engine ? `${cur.engine} / ${cur.model || "\uFF08\u672A\u9009\u6A21\u578B\uFF09"}` : "\u672A\u7ED1\u5B9A" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => startEdit(cap.id), children: "\u7ED1\u5B9A" })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy || !draft.engine || !draft.model, onClick: () => void save(cap.id), children: "\u4FDD\u5B58" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => {
              setEditing("");
              setMsg("");
            }, children: "\u53D6\u6D88" })
          ] })
        ] }),
        editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid2", style: { marginTop: h(8) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u5F15\u64CE" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              Select,
              {
                value: draft.engine,
                onChange: (v) => setDraftPatch({ engine: v, model: "" }),
                options: [{ value: "", label: "\uFF08\u672A\u7ED1\u5B9A\uFF09" }, ...engines.filter((e) => e.enabled).map((e) => ({ value: e.id, label: e.label }))]
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
              "\u6A21\u578B\uFF08",
              cap.kind,
              " \u7C7B",
              pool.length ? `\uFF0C\u76EE\u5F55 ${pool.length} \u4E2A\u4E2D ${filtered.length} \u4E2A\u5339\u914D` : "\u2014\u2014\u5148\u6D4B\u8BD5\u8FDE\u63A5/\u5237\u65B0\u76EE\u5F55",
              ")"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              ModelPicker,
              {
                value: draft.model,
                models: filtered.map((m) => ({ id: m.id, label: m.id })),
                providerId: draft.engine,
                onChange: (v) => setDraftPatch({ model: v })
              }
            )
          ] })
        ] })
      ] }, cap.id);
    }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-section-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6A21\u578B\u76EE\u5F55" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6309\u5F15\u64CE\u5206\u7EC4\uFF0C\u6BCF\u4E2A\u6A21\u578B\u72EC\u7ACB\u5C55\u793A\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
        modelGroups.reduce((sum, group) => sum + group.models.length, 0),
        " \u4E2A\u6A21\u578B"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-groups", children: modelGroups.map(({ engine, models }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-model-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-model-group-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-engine", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 14 }) }),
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
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gmc-model-card", title: `${engine.label} \xB7 ${model.id}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-card-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: model.id }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: meta.label })
          ] }),
          model.label && model.label !== model.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-model-label", children: model.label }),
          boundCapabilities.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-card-foot", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-model-bound", children: [
            "\u5DF2\u7ED1\u5B9A ",
            boundCapabilities.join(" \xB7 ")
          ] }) })
        ] }, model.id);
      }) })
    ] }, engine.id)) }),
    modelGroups.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u8FD8\u6CA1\u6709\u5F15\u64CE\u62C9\u5230\u6A21\u578B\u76EE\u5F55\u2014\u2014\u53BB\u300C\u5F15\u64CE\u7BA1\u7406\u300D\u9875\u7B7E\u70B9\u300C\u6D4B\u8BD5\u8FDE\u63A5\u300D\u6216\u300C\u5237\u65B0\u76EE\u5F55\u300D\u3002" })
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
  (0, import_react.useEffect)(() => {
    void probe();
    void pullWhirl();
    void pullComfy();
    rpc("xaiAuthStatus").then((v) => setXaiAuth(v)).catch(() => {
    });
  }, [probe, pullWhirl, pullComfy]);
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
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", children: [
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
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-card gmc-engine-card${e.enabled ? "" : " is-disabled"}`, children: [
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
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim", style: { marginTop: h(4) }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
            " \u5BF9\u8BDD\u8DEF\u7531 ",
            route.id,
            " \xB7 ",
            route.models.length,
            " \u6A21\u578B\u5728\u7EBF\uFF08\u677F\u5757\u7ED1\u5B9A\u4E0B\u62C9\u540C\u6E90\uFF0C\u4F1A\u8BDD\u5DF2\u53EF\u76F4\u63A5\u7528\uFF09",
            e.type === "deepseek" ? " \xB7 \u8D26\u53F7\u8DEF\u7531\u514D Key\uFF0C\u4E0B\u65B9\u76F4\u8FDE Key \u4EC5\u79BB\u7EBF\u6D4B\u8BD5/\u5176\u4ED6\u7528\u9014" : ""
          ] });
        })(),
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card gmc-wide-card", children: [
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card gmc-wide-card", children: [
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
  const routeBoards = bindingsSnap?.boards?.length ? bindingsSnap.boards : [{ board: "\u804A\u5929", preset: "chat" }, { board: "\u7F16\u7A0B", preset: "standard" }, { board: "\u9020\u4EF7", preset: "cost" }, { board: "\u65B9\u6848", preset: "proposal" }, { board: "\u6587\u5B66", preset: "wenxue" }];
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: SIMPLE_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-shell", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-topbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-identity", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-kicker", children: "MODEL ROUTING \xB7 V5.0.3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u6A21\u578B\u4E2D\u5FC3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u7BA1\u7406\u4F1A\u8BDD\u8DEF\u7531\u3001\u80FD\u529B\u7ED1\u5B9A\u4E0E\u5F15\u64CE\u8FDE\u63A5\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u6982\u89C8", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F15\u64CE\u5728\u7EBF" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              onlineEngines,
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                " / ",
                engines.length || "\u2014"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
              enabledEngines,
              " \u4E2A\u542F\u7528"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u53EF\u7528\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelCount || "\u2014" }),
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
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-route-band", "aria-label": "\u677F\u5757\u5B9E\u65F6\u8DEF\u7531", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-route-band-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
            "LIVE ROUTES"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u65B0\u4F1A\u8BDD\u5C06\u6309\u8FD9\u4E9B\u8DEF\u5F84\u63A5\u5165\u6A21\u578B" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-route-band-list", children: routeBoards.map((route) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", onClick: () => setTab("bindings"), title: `${route.board}\uFF1A${routeLabel(route.preset)}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: route.board }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: routeLabel(route.preset) })
        ] }, route.preset)) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workbench", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gmc-nav", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-nav-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-kicker", children: "WORKSPACES" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u63A7\u5236\u53F0" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "3 \u4E2A\u5DE5\u4F5C\u533A" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gmc-nav-list", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u5DE5\u4F5C\u533A", children: Object.entries(TAB_META).map(([id, meta]) => {
            const detail = id === "bindings" ? `${bindingsSnap?.boards?.length || 5} \u4E2A\u9884\u8BBE` : id === "models" ? `${modelCount || "\u2014"} \u4E2A\u6A21\u578B` : `${onlineEngines} / ${engines.length || "\u2014"} \u5728\u7EBF`;
            return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                type: "button",
                className: `gmc-nav-item${tab === id ? " is-active" : ""}`,
                "aria-current": tab === id ? "page" : void 0,
                onClick: () => setTab(id),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TabIcon, { tab: id }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-nav-copy", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: meta.label }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: meta.description })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-detail", children: detail })
                ]
              },
              id
            );
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-nav-note", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u751F\u6548\u89C4\u5219" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u677F\u5757\u7ED1\u5B9A\u53EA\u5F71\u54CD\u65B0\u4F1A\u8BDD\uFF1B\u80FD\u529B\u4E0E\u5F15\u64CE\u4FEE\u6539\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\u3002" })
          ] })
        ] }),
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
.gmc-root{
  --gmc-accent:#7b5f92;
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 10%,transparent);
  --gmc-line:var(--dsw-alias-border-l2);
  --gmc-line-strong:var(--dsw-alias-border-l4);
  --gmc-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,var(--dsw-alias-bg-base));
  --gmc-panel-2:var(--dsw-alias-bg-layer-2);
  --gmc-muted:var(--dsw-alias-label-tertiary);
  --gmc-ok:var(--dsw-alias-state-success-primary);
  --gmc-warn:var(--dsw-alias-state-warning-primary);
  --gmc-danger:var(--dsw-alias-state-danger);
  --gmc-mono:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);
  height:100%;width:100%;overflow:hidden;box-sizing:border-box;
  background:
    radial-gradient(circle at 14% -12%,color-mix(in srgb,var(--gmc-accent) 7%,transparent),transparent 29%),
    radial-gradient(circle at 100% 0,color-mix(in srgb,var(--gmc-warn) 3%,transparent),transparent 22%),
    var(--dsw-alias-bg-base);
  color:var(--dsw-alias-label-primary);font-size:12.5px;
  container-type:inline-size;container-name:gaea-modelcenter;
}
.gmc-root *,.gmc-root *::before,.gmc-root *::after{box-sizing:border-box;}
.gmc-root button,.gmc-root input,.gmc-root select{font:inherit;}
.gmc-root :is(button,input,select,[tabindex]):focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;}
.gmc-shell{width:min(100%,1360px);height:100%;min-height:0;margin:0 auto;display:flex;flex-direction:column;gap:${h(9)};padding:${h(16)} ${h(22)} ${h(18)};}
.gmc-topbar{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:${h(22)};padding:${h(2)} ${h(2)} ${h(12)};border-bottom:.5px solid var(--gmc-line);}
.gmc-identity{min-width:0;display:flex;align-items:center;gap:${h(12)};}
.gmc-brand-mark{width:42px;height:42px;flex:none;display:grid;place-items:center;border:.5px solid color-mix(in srgb,var(--gmc-accent) 34%,var(--gmc-line));border-radius:11px;background:var(--gmc-accent-soft);color:var(--gmc-accent);box-shadow:inset 0 1px 0 color-mix(in srgb,white 16%,transparent);}
.gmc-kicker{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:8.5px;letter-spacing:.09em;}
.gmc-identity h1{margin:5px 0 2px;font-size:28px;line-height:1.05;letter-spacing:-.045em;}
.gmc-identity p{margin:0;color:var(--dsw-alias-label-secondary);font-size:10.5px;}
.gmc-summary{display:grid;grid-template-columns:repeat(3,minmax(102px,1fr));min-width:${h(352)};overflow:hidden;border:.5px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-panel) 82%,transparent);}
.gmc-summary-item{min-width:0;padding:${h(8)} ${h(11)};border-left:.5px solid var(--gmc-line);background:transparent;}
.gmc-summary-item:first-child{border-left:0;}
.gmc-summary-item:nth-child(1){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-accent) 7%,transparent),transparent);}
.gmc-summary-item:nth-child(2){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-ok) 5%,transparent),transparent);}
.gmc-summary-item:nth-child(3){background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-warn) 5%,transparent),transparent);}
.gmc-summary-item span{display:block;color:var(--gmc-muted);font-size:8.5px;}
.gmc-summary-item strong{display:block;margin-top:${h(3)};font-family:var(--gmc-mono);font-size:16px;line-height:1;font-variant-numeric:tabular-nums;}
.gmc-summary-item strong small{font-size:10px;color:var(--gmc-muted);font-weight:500;}
.gmc-summary-item em{display:block;margin-top:${h(3)};overflow:hidden;color:var(--gmc-muted);font-size:8px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-band{flex:none;min-width:0;display:grid;grid-template-columns:174px minmax(0,1fr);align-items:stretch;border:.5px solid var(--gmc-line);border-radius:11px;background:color-mix(in srgb,var(--gmc-panel) 76%,transparent);overflow:hidden;}
.gmc-route-band-title{display:flex;flex-direction:column;justify-content:center;gap:${h(3)};padding:${h(8)} ${h(11)};border-right:.5px solid var(--gmc-line);background:linear-gradient(120deg,var(--gmc-accent-soft),transparent);}
.gmc-route-band-title span{display:inline-flex;align-items:center;gap:${h(5)};color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:7.5px;letter-spacing:.08em;}
.gmc-route-band-title i{width:5px;height:5px;border-radius:50%;background:var(--gmc-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gmc-ok) 10%,transparent);}
.gmc-route-band-title strong{font-size:8.5px;font-weight:520;color:var(--gmc-muted);line-height:1.35;}
.gmc-route-band-list{min-width:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));}
.gmc-route-band-list button{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:${h(3)};padding:${h(7)} ${h(9)};border:0;border-left:.5px solid var(--gmc-line);background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;}
.gmc-route-band-list button:first-child{border-left:0;}
.gmc-route-band-list button:hover{background:color-mix(in srgb,var(--gmc-accent) 6%,transparent);}
.gmc-route-band-list button:active{transform:translateY(1px);}
.gmc-route-band-list button span{color:var(--gmc-muted);font-size:7.5px;}
.gmc-route-band-list button strong{min-width:0;overflow:hidden;font-family:var(--gmc-mono);font-size:7.5px;font-weight:520;text-overflow:ellipsis;white-space:nowrap;}
.gmc-workbench{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:236px minmax(0,1fr);gap:${h(12)};}
.gmc-nav{min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gmc-line);border-radius:14px;background:var(--gmc-panel);}
.gmc-nav-head{flex:none;display:flex;flex-direction:column;gap:${h(2)};padding:${h(13)} ${h(14)} ${h(10)};border-bottom:.5px solid var(--gmc-line);}
.gmc-nav-head strong{font-size:13px;line-height:1.25;letter-spacing:-.015em;}
.gmc-nav-head>span:last-child{color:var(--gmc-muted);font-size:8.5px;}
.gmc-nav-list{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(4)};padding:${h(8)};scrollbar-width:thin;}
.gmc-nav-item{width:100%;min-height:64px;display:grid;grid-template-columns:30px minmax(0,1fr) auto;align-items:center;gap:${h(7)};padding:${h(7)} ${h(8)};border:.5px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary);text-align:left;cursor:pointer;}
.gmc-nav-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,transparent);color:var(--dsw-alias-label-primary);}
.gmc-nav-item.is-active{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:linear-gradient(110deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 78%,transparent));color:var(--dsw-alias-label-primary);}
.gmc-nav-icon{width:29px;height:29px;display:grid;place-items:center;border:.5px solid var(--gmc-line);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--gmc-muted);}
.gmc-nav-item.is-active .gmc-nav-icon{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 9%,var(--dsw-alias-bg-base));color:var(--gmc-accent);}
.gmc-nav-copy{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-nav-copy strong{font-size:10.5px;line-height:1.3;}
.gmc-nav-copy small{overflow:hidden;color:var(--gmc-muted);font-size:8px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gmc-nav-detail{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:7.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-accent);}
.gmc-nav-note{margin-top:auto;padding:${h(11)} ${h(12)};border-top:.5px solid var(--gmc-line);background:color-mix(in srgb,var(--gmc-panel-2) 60%,transparent);}
.gmc-nav-note strong{display:block;font-size:9px;line-height:1.35;}
.gmc-nav-note span{display:block;margin-top:${h(3)};color:var(--gmc-muted);font-size:8px;line-height:1.5;}
.gmc-workspace{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--gmc-line);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 76%,var(--dsw-alias-bg-base));}
.gmc-workspace-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:${h(14)};padding:${h(11)} ${h(14)};border-bottom:.5px solid var(--gmc-line);background:linear-gradient(110deg,color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-panel)),var(--gmc-panel));}
.gmc-workspace-title{min-width:0;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;column-gap:${h(8)};row-gap:${h(1)};}
.gmc-workspace-title>span{grid-column:1/-1;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:8px;letter-spacing:.08em;}
.gmc-workspace-title strong{font-size:16px;line-height:1.15;letter-spacing:-.025em;}
.gmc-workspace-title p{margin:0;color:var(--gmc-muted);font-size:9px;line-height:1.4;}
.gmc-workspace-actions{display:flex;align-items:center;gap:${h(7)};flex:none;}
.gmc-workspace-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:${h(11)} ${h(12)} ${h(18)};scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) transparent;}
.gmc-live{display:inline-flex;align-items:center;gap:${h(4)};padding:${h(3)} ${h(7)};border:.5px solid var(--gmc-line);border-radius:99px;background:var(--gmc-panel);white-space:nowrap;}
.gmc-live:not(.is-error){color:var(--gmc-ok);}
.gmc-live.is-error{color:var(--gmc-danger);}
.gmc-stack{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-row{display:flex;}
.gmc-split{justify-content:space-between;align-items:center;gap:${h(10)};}
.gmc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(9)};}
.gmc-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:${h(9)};}
.gmc-field{min-width:0;display:flex;flex-direction:column;gap:${h(4)};font-size:10px;}
.gmc-field>.gmc-dim{margin-left:${h(1)};font-size:8.5px;}
.gmc-dim{color:var(--gmc-muted);font-size:10px;}
.gmc-danger{color:var(--gmc-danger);font-size:10px;}
.gmc-select{height:32px;min-width:0;border:.5px solid var(--gmc-line-strong);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:10.5px;}
.gmc-input{font-size:10.5px;}
.gmc-card{min-width:0;padding:${h(12)};border:.5px solid var(--gmc-line);border-radius:11px;background:var(--gmc-panel);transition:border-color 160ms ease,background-color 160ms ease;}
.gmc-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 18%,var(--gmc-line));}
.gmc-card-title{font-size:11.5px;font-weight:650;}
.gmc-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(10)};}
.gmc-title-line{min-width:0;align-items:center;gap:${h(7)};flex-wrap:wrap;}
.gmc-card-actions{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;justify-content:flex-end;}
.gmc-global-strip{padding:${h(11)} ${h(13)};background:linear-gradient(100deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 88%,transparent));}
.gmc-binding-grid,.gmc-capability-grid,.gmc-engine-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${h(9)};}
.gmc-binding-card.is-dirty{border-color:color-mix(in srgb,var(--gmc-warn) 48%,var(--gmc-line));}
.gmc-binding-card .gmc-grid3{margin-top:${h(10)};grid-template-columns:minmax(0,1.1fr) minmax(0,1.25fr) minmax(92px,.7fr);}
.gmc-savebar{display:flex;align-items:center;gap:${h(8)};padding:${h(10)} ${h(12)};border:.5px solid var(--gmc-line);border-radius:10px;background:var(--gmc-panel-2);}
.gmc-savebar>div{margin-right:auto;}
.gmc-note{padding:${h(8)} ${h(10)};border-left:2px solid color-mix(in srgb,var(--gmc-accent) 45%,var(--gmc-line));background:var(--gmc-accent-soft);color:var(--dsw-alias-label-secondary);font-size:9px;line-height:1.55;}
.gmc-section-intro,.gmc-section-head{display:flex;align-items:center;justify-content:space-between;gap:${h(12)};padding:${h(2)} ${h(1)};}
.gmc-section-intro>div:first-child,.gmc-section-head>div{min-width:0;display:flex;align-items:baseline;gap:${h(8)};}
.gmc-section-intro strong,.gmc-section-head strong{font-size:11.5px;}
.gmc-section-intro span,.gmc-section-head span{color:var(--gmc-muted);font-size:9.5px;}
.gmc-section-tools{display:flex;align-items:center;gap:${h(7)};}
.gmc-capability-card{display:flex;flex-direction:column;gap:${h(8)};}
.gmc-capability-card.is-bound{border-color:color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line));}
.gmc-capability-title{min-width:0;display:flex;align-items:center;gap:${h(8)};}
.gmc-capability-title>div{min-width:0;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-capability-icon,.gmc-engine-icon{width:29px;height:29px;flex:none;display:grid;place-items:center;border:.5px solid var(--gmc-line);border-radius:8px;background:var(--gmc-accent-soft);color:var(--gmc-accent);}
.gmc-route-value{max-width:190px;overflow:hidden;color:var(--dsw-alias-label-secondary);font-family:var(--gmc-mono);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty{color:var(--gmc-muted);}
.gmc-model-groups{display:flex;flex-direction:column;gap:${h(10)};}
.gmc-model-group{overflow:hidden;border:.5px solid var(--gmc-line);border-radius:12px;background:var(--gmc-panel);}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:${h(10)};padding:${h(10)} ${h(12)};border-bottom:.5px solid var(--gmc-line);background:linear-gradient(100deg,var(--gmc-accent-soft),color-mix(in srgb,var(--gmc-panel) 92%,transparent));}
.gmc-model-engine{min-width:0;display:flex;align-items:center;gap:${h(8)};}
.gmc-model-engine>div{min-width:0;display:flex;flex-direction:column;gap:${h(3)};}
.gmc-model-engine-title{display:flex;align-items:center;gap:${h(6)};flex-wrap:wrap;}
.gmc-model-engine-title strong{font-size:11.5px;}
.gmc-count{flex:none;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:8.5px;font-variant-numeric:tabular-nums;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:${h(7)};padding:${h(10)};}
.gmc-model-card{min-width:0;display:flex;flex-direction:column;gap:${h(7)};padding:${h(9)} ${h(10)};border:.5px solid var(--gmc-line);border-radius:9px;background:var(--dsw-alias-bg-base);transition:border-color 160ms ease,background-color 160ms ease;}
.gmc-model-card:hover{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-accent) 3%,var(--dsw-alias-bg-base));}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:${h(6)};}
.gmc-model-card-head strong{min-width:0;overflow-wrap:anywhere;font-family:var(--gmc-mono);font-size:9.5px;font-weight:600;line-height:1.5;}
.gmc-model-card-head .gmc-card-title{font-family:inherit;}
.gmc-model-label{overflow:hidden;color:var(--gmc-muted);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-card-foot{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;margin-top:auto;}
.gmc-model-bound{padding:${h(2)} ${h(5)};border-radius:5px;background:var(--gmc-accent-soft);color:var(--gmc-accent);font-size:8px;}
.gmc-engine-card{display:flex;flex-direction:column;gap:${h(8)};}
.gmc-engine-card.is-disabled{opacity:.68;}
.gmc-engine-head{align-items:flex-start;}
.gmc-engine-title{min-width:0;display:flex;align-items:flex-start;gap:${h(8)};}
.gmc-engine-title>div{min-width:0;}
.gmc-engine-meta{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;margin-top:${h(4)};}
.gmc-engine-switch{display:flex;align-items:center;gap:${h(5)};flex:none;}
.gmc-engine-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:${h(5)};}
.gmc-engine-actions{display:flex;align-items:center;gap:${h(5)};flex-wrap:wrap;}
.gmc-status{max-width:100%;display:inline-flex;align-items:center;gap:${h(4)};min-height:20px;padding:0 ${h(6)};border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gmc-muted);font-size:8.5px;white-space:nowrap;}
.gmc-status.is-ok{background:color-mix(in srgb,var(--gmc-ok) 9%,transparent);color:var(--gmc-ok);}
.gmc-status.is-error{max-width:340px;background:color-mix(in srgb,var(--gmc-danger) 9%,transparent);color:var(--gmc-danger);}
.gmc-status-meta{max-width:210px;overflow:hidden;color:var(--gmc-muted);text-overflow:ellipsis;}
.gmc-wide-card{width:100%;}
.gmc-wide-card .gmc-grid3{margin-top:${h(8)};}
.gmc-error{flex:none;display:flex;align-items:center;gap:${h(8)};margin:${h(9)} ${h(12)} 0;padding:${h(9)} ${h(11)};border:.5px solid color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));border-radius:9px;background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-panel));color:var(--gmc-danger);}
.gmc-error>div{min-width:0;flex:1;display:flex;flex-direction:column;gap:${h(2)};}
.gmc-error strong{font-size:10.5px;}
.gmc-error span{margin:0;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:9px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-loading{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${h(9)};}
.gmc-loading span{height:132px;border:.5px solid var(--gmc-line);border-radius:11px;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent),color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent),color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent));background-size:220% 100%;animation:gmc-shimmer 1.2s ease-in-out infinite;}
.gmc-spin{animation:gmc-spin .9s linear infinite;}
@keyframes gmc-shimmer{to{background-position:-120% 0;}}
@keyframes gmc-spin{to{transform:rotate(360deg);}}
.gmc-root :is(button,.gmc-card,.gmc-model-card,.gmc-model-group,.gmc-nav-item){transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,opacity 160ms ease,transform 160ms ease;}
.gmc-root button:active:not(:disabled){transform:translateY(1px);}

/* Premium routing console */
.gmc-root{
  --gmc-ease:cubic-bezier(.32,.72,0,1);
  --gmc-surface:color-mix(in srgb,var(--dsw-alias-bg-base) 89%,#e9e5dd);
  background:
    radial-gradient(ellipse at 8% -10%,color-mix(in srgb,var(--gmc-accent) 13%,transparent),transparent 34%),
    radial-gradient(ellipse at 98% 3%,color-mix(in srgb,#806f58 9%,transparent),transparent 28%),
    linear-gradient(145deg,color-mix(in srgb,var(--gmc-surface) 94%,#f8f6f1),var(--gmc-surface));
}
.gmc-shell{gap:${h(10)};padding:${h(17)} ${h(24)} ${h(18)};}
.gmc-topbar{
  padding:${h(16)} ${h(18)};
  border:0;border-radius:25px;
  background:linear-gradient(145deg,color-mix(in srgb,var(--gmc-panel) 90%,#fbf9f5),color-mix(in srgb,var(--gmc-panel) 70%,transparent));
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 72%,transparent),0 30px 70px -56px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);
}
.gmc-brand-mark{
  width:48px;height:48px;border:0;border-radius:15px;
  background:
    radial-gradient(circle at 34% 22%,color-mix(in srgb,#fff 58%,transparent),transparent 34%),
    var(--gmc-accent-soft);
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 22%,transparent),inset 0 1px 1px color-mix(in srgb,#fff 70%,transparent),0 18px 38px -30px color-mix(in srgb,var(--gmc-accent) 45%,transparent);
}
.gmc-identity h1{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:31px;font-weight:680;letter-spacing:-.05em;}
.gmc-summary{border:0;border-radius:17px;overflow:visible;background:transparent;box-shadow:none;gap:${h(7)};}
.gmc-summary-item{
  border:0!important;border-radius:14px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base) 48%,transparent)!important;
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 64%,transparent);
}
.gmc-route-band{
  border:0;border-radius:18px;
  background:color-mix(in srgb,var(--gmc-panel) 74%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 62%,transparent),0 20px 45px -40px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);
}
.gmc-route-band-title{border-right-color:var(--gmc-line);background:linear-gradient(120deg,color-mix(in srgb,var(--gmc-accent) 9%,transparent),transparent);}
.gmc-route-band-list button{border-left-color:var(--gmc-line);transition:background-color 360ms var(--gmc-ease),transform 520ms var(--gmc-ease);}
.gmc-route-band-list button:hover{transform:translateY(-1px);background:color-mix(in srgb,var(--gmc-accent) 7%,transparent);}
.gmc-nav,.gmc-workspace{
  border:0;border-radius:24px;
  background:color-mix(in srgb,var(--gmc-panel) 72%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 66%,transparent),0 30px 72px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);
}
.gmc-nav-head,.gmc-workspace-head{
  border-bottom-color:var(--gmc-line);
  background:linear-gradient(140deg,color-mix(in srgb,var(--gmc-accent) 6%,var(--gmc-panel)),transparent);
}
.gmc-nav-item{min-height:70px;border-radius:16px;transition:background-color 320ms var(--gmc-ease),transform 520ms var(--gmc-ease),box-shadow 420ms var(--gmc-ease);}
.gmc-nav-item.is-active{
  border-color:transparent;
  background:linear-gradient(135deg,color-mix(in srgb,var(--gmc-accent) 12%,var(--gmc-panel)),color-mix(in srgb,var(--gmc-panel) 74%,transparent));
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 18%,transparent),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent);
}
.gmc-nav-icon{border:0;border-radius:11px;box-shadow:inset 0 0 0 .5px var(--gmc-line);}
.gmc-workspace-head{padding:${h(14)} ${h(17)};border-radius:24px 24px 0 0;}
.gmc-workspace-title strong{font-family:var(--dsw-font-family-brand,"Montserrat"),"PingFang SC",sans-serif;font-size:18px;letter-spacing:-.035em;}
.gmc-workspace-scroll{padding:${h(14)} ${h(15)} ${h(18)};}
.gmc-card,.gmc-binding-card,.gmc-capability-card,.gmc-engine-card{
  border:0;border-radius:17px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base) 43%,transparent);
  box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent),0 20px 44px -42px color-mix(in srgb,var(--dsw-alias-label-primary) 32%,transparent);
  transition:transform 520ms var(--gmc-ease),box-shadow 420ms var(--gmc-ease),background-color 320ms var(--gmc-ease);
}
.gmc-card:hover,.gmc-binding-card:hover,.gmc-capability-card:hover,.gmc-engine-card:hover{
  transform:translateY(-2px);
  background:color-mix(in srgb,var(--gmc-accent) 4%,var(--dsw-alias-bg-base));
  box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--gmc-accent) 14%,transparent),0 26px 52px -42px color-mix(in srgb,var(--gmc-accent) 30%,transparent);
}
.gmc-savebar{border:0;border-radius:16px;background:color-mix(in srgb,var(--gmc-panel-2) 72%,transparent);box-shadow:inset 0 0 0 .5px var(--gmc-line),inset 0 1px 1px color-mix(in srgb,#fff 58%,transparent);}
@container gaea-modelcenter (max-width:1100px){
  .gmc-shell{padding:${h(16)} ${h(18)} ${h(18)};}
  .gmc-workbench{grid-template-columns:218px minmax(0,1fr);}
}
@container gaea-modelcenter (max-width:900px){
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:${h(10)};padding-bottom:${h(10)};}
  .gmc-summary{width:100%;min-width:0;}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{padding:${h(6)} ${h(9)};border-right:0;border-bottom:.5px solid var(--gmc-line);}
  .gmc-route-band-title strong{display:none;}
  .gmc-route-band-list{overflow-x:auto;grid-template-columns:repeat(5,minmax(138px,1fr));}
  .gmc-workbench{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);gap:${h(9)};}
  .gmc-nav{min-height:auto;}
  .gmc-nav-head,.gmc-nav-note{display:none;}
  .gmc-nav-list{flex:none;overflow:visible;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${h(6)};padding:${h(6)};}
  .gmc-nav-item{min-height:54px;}
  .gmc-binding-grid,.gmc-capability-grid,.gmc-engine-grid{grid-template-columns:1fr;}
  .gmc-binding-card .gmc-grid3{grid-template-columns:1fr 1fr;}
}
@container gaea-modelcenter (max-width:680px){
  .gmc-shell{gap:${h(9)};padding:${h(12)} ${h(12)} ${h(14)};}
  .gmc-identity p{display:none;}
  .gmc-route-band-title{display:none;}
  .gmc-route-band-list button{padding:${h(6)} ${h(8)};}
  .gmc-summary-item{padding:${h(7)} ${h(8)};}
  .gmc-summary-item strong{font-size:14px;}
  .gmc-summary-item em{display:none;}
  .gmc-nav-item{grid-template-columns:28px minmax(0,1fr);min-height:48px;}
  .gmc-nav-copy small,.gmc-nav-detail{display:none;}
  .gmc-workspace-title p{display:none;}
  .gmc-grid2,.gmc-grid3,.gmc-binding-card .gmc-grid3,.gmc-loading,.gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-card-head{flex-direction:column;}
  .gmc-card-actions{width:100%;justify-content:flex-start;}
  .gmc-section-intro,.gmc-section-head{align-items:flex-start;flex-direction:column;}
  .gmc-savebar{align-items:flex-start;flex-wrap:wrap;}
}
@container gaea-modelcenter (max-width:520px){
  .gmc-shell{padding:${h(10)};}
  .gmc-brand-mark{width:36px;height:36px;border-radius:9px;}
  .gmc-identity h1{font-size:20px;}
  .gmc-summary-item{padding:${h(6)}; border-left-width:0; border-top:.5px solid var(--gmc-line);}
  .gmc-summary-item:first-child{border-top:0;}
  .gmc-summary{grid-template-columns:1fr;}
  .gmc-nav-list{gap:${h(4)};padding:${h(4)};}
  .gmc-nav-item{padding:${h(6)};grid-template-columns:24px minmax(0,1fr);}
  .gmc-nav-icon{width:24px;height:24px;border-radius:6px;}
  .gmc-nav-copy strong{font-size:9.5px;}
  .gmc-workspace-head{align-items:stretch;flex-direction:column;gap:${h(7)};padding:${h(9)} ${h(10)};}
  .gmc-workspace-actions{justify-content:space-between;}
  .gmc-workspace-scroll{padding:${h(9)};}
  .gmc-error{margin:${h(7)} ${h(9)} 0;}
}
@media (max-height:720px){
  .gmc-shell{gap:${h(8)};padding-top:${h(11)};padding-bottom:${h(12)};}
  .gmc-topbar{padding-bottom:${h(9)};}
  .gmc-brand-mark{width:36px;height:36px;}
  .gmc-identity h1{font-size:20px;}
  .gmc-identity p,.gmc-summary-item em{display:none;}
  .gmc-summary-item{padding:${h(6)} ${h(9)};}
  .gmc-nav-note{display:none;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
`;
var SIMPLE_CSS = `
.gmc-root{
  background:var(--dsw-alias-bg-base);
  --gmc-ease:cubic-bezier(.2,.7,.2,1);
}
.gmc-shell{width:min(100%,1200px);gap:${h(10)};padding:${h(20)} ${h(24)} ${h(20)};}
.gmc-topbar{
  align-items:center;padding:0 0 ${h(16)};border:0;border-bottom:.5px solid var(--gmc-line);border-radius:0;background:transparent;box-shadow:none;
}
.gmc-brand-mark{width:36px;height:36px;border-radius:9px;background:var(--gmc-accent-soft);box-shadow:inset 0 0 0 .5px var(--gmc-line);}
.gmc-identity{gap:${h(10)};}
.gmc-identity h1{font-family:var(--dsw-font-family,"PingFang SC",sans-serif);font-size:24px;font-weight:650;letter-spacing:-.03em;}
.gmc-identity p{font-size:10px;}
.gmc-summary{display:flex;min-width:0;gap:${h(16)};overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;}
.gmc-summary-item{padding:0;border:0!important;border-radius:0;background:transparent!important;box-shadow:none;}
.gmc-summary-item span{font-size:8px;}
.gmc-summary-item strong{margin-top:2px;font-size:14px;}
.gmc-summary-item em{display:none;}
.gmc-route-band{
  border:0;border-radius:0;background:transparent;box-shadow:none;
  grid-template-columns:150px minmax(0,1fr);
  border-bottom:.5px solid var(--gmc-line);
}
.gmc-route-band-title{padding:${h(7)} 0;border-right:.5px solid var(--gmc-line);background:transparent;}
.gmc-route-band-title strong{font-size:8px;}
.gmc-route-band-list button{padding:${h(7)} ${h(8)};}
.gmc-nav,.gmc-workspace{
  border:0;border-radius:0;
  background:transparent;
  box-shadow:none;
}
.gmc-nav{border-right:.5px solid var(--gmc-line);border-radius:0;}
.gmc-nav-head{padding:${h(8)} 0 ${h(10)};border-bottom:.5px solid var(--gmc-line);background:transparent;}
.gmc-nav-list{padding:${h(8)} 0;gap:2px;}
.gmc-nav-item{min-height:52px;border:0;border-radius:7px;padding:${h(7)} ${h(8)};}
.gmc-nav-item.is-active{border:0;background:color-mix(in srgb,var(--gmc-accent) 7%,transparent);box-shadow:none;}
.gmc-nav-icon{width:26px;height:26px;border:0;border-radius:6px;box-shadow:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.gmc-nav-note{border-top:.5px solid var(--gmc-line);background:transparent;}
.gmc-workspace{border:.5px solid var(--gmc-line);border-radius:10px;overflow:hidden;background:transparent;}
.gmc-workspace-head{padding:${h(12)} ${h(14)};border-bottom:.5px solid var(--gmc-line);background:transparent;}
.gmc-workspace-title strong{font-size:15px;font-weight:600;letter-spacing:-.02em;}
.gmc-workspace-scroll{padding:${h(12)} ${h(12)} ${h(16)};}
.gmc-card,.gmc-binding-card,.gmc-capability-card,.gmc-engine-card,.gmc-savebar{
  border:.5px solid var(--gmc-line);border-radius:8px;background:transparent;box-shadow:none;
}
.gmc-card:hover,.gmc-binding-card:hover,.gmc-capability-card:hover,.gmc-engine-card:hover{transform:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent);box-shadow:none;}
@container gaea-modelcenter (max-width:900px){
  .gmc-summary{gap:${h(12)};}
  .gmc-route-band{grid-template-columns:1fr;}
  .gmc-route-band-title{display:none;}
  .gmc-nav{border-right:0;border-bottom:.5px solid var(--gmc-line);}
}
@container gaea-modelcenter (max-width:680px){
  .gmc-shell{padding:${h(14)} ${h(14)};}
  .gmc-summary{display:none;}
  .gmc-brand-mark{width:32px;height:32px;}
  .gmc-identity h1{font-size:21px;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;}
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
