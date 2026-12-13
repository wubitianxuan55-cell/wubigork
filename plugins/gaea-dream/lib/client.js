window.__ModuleLoader__.load({ id: 'gaea-dream', factory: (require) => {
  (window).__GAEA_DREAM__ = ((window).__GAEA_DREAM__ || 0) + 1;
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
var PANEL_ID = "gaea-dream";
var ROUTE = "/api/gaea-dream";
var SIZE_OPTIONS = [
  { value: "", label: "\u8DDF\u968F\u5F15\u64CE\u9ED8\u8BA4" },
  { value: "1024x1024", label: "\u65B9\u5F62 1024\xD71024" },
  { value: "768x1152", label: "\u7AD6\u7248 768\xD71152" },
  { value: "1152x768", label: "\u6A2A\u7248 1152\xD7768" },
  { value: "1024x1792", label: "\u957F\u7AD6 1024\xD71792" },
  { value: "1792x1024", label: "\u957F\u6A2A 1792\xD71024" }
];
var COUNT_OPTIONS = [
  { value: "1", label: "1 \u5F20" },
  { value: "2", label: "2 \u5F20" },
  { value: "3", label: "3 \u5F20" },
  { value: "4", label: "4 \u5F20" }
];
var SOURCE_META = {
  capability: "\u751F\u56FE\u80FD\u529B\u7ED1\u5B9A\uFF08\u6A21\u578B\u4E2D\u5FC3 \u2192 \u6A21\u578B\u4E00\u89C8\uFF09",
  "fallback-engine": "\u672A\u7ED1\u5B9A\u751F\u56FE\u80FD\u529B\uFF0C\u81EA\u52A8\u9009\u7528\u9996\u4E2A\u53EF\u7528\u751F\u56FE\u5F15\u64CE",
  default: "\u672A\u7ED1\u5B9A\uFF0C\u8D70\u9ED8\u8BA4 herdsman/zimage-turbo\uFF08\u53EF\u5728\u6A21\u578B\u4E2D\u5FC3\u7ED1\u5B9A\u751F\u56FE\u80FD\u529B\uFF09"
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
var assetUrl = (id) => `${ROUTE}?asset=${encodeURIComponent(id)}`;
function extOf(mime) {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "png";
}
function downloadAsset(item) {
  const a = document.createElement("a");
  a.href = assetUrl(item.id);
  a.download = `gaea-dream-${item.id}.${extOf(item.mime || "")}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function Select({ value, onChange, options, style }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "select",
    {
      className: "gdr-select",
      value,
      onChange: (e) => onChange(e.target.value),
      style: { width: "100%", ...style },
      children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.value, children: o.label }, o.value))
    }
  );
}
function ModelPicker({ value, onChange, models }) {
  const [manual, setManual] = (0, import_react.useState)(false);
  (0, import_react.useEffect)(() => {
    setManual(false);
  }, [models]);
  const known = models.some((m) => m.id === value);
  if (manual || value !== "" && !known && models.length === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { gap: h(6) }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value, onChange: (e) => onChange(e.target.value), placeholder: "\u6A21\u578B id\uFF08\u624B\u8F93\uFF09", className: "gdr-input" }),
      models.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
        setManual(false);
        onChange(models[0].id);
      }, children: "\u9009\u5355" })
    ] });
  }
  const options = [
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
function Lightbox({ items, index, onClose, onIndex, onReuse, onDelete }) {
  (0, import_react.useEffect)(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      if (e.key === "ArrowRight" && index < items.length - 1) onIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onClose, onIndex]);
  const item = items[index];
  if (!item) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-lightbox", role: "dialog", "aria-modal": "true", onClick: (e) => {
    if (e.target === e.currentTarget) onClose();
  }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-lightbox-inner", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-lightbox-img", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", { src: assetUrl(item.id), alt: item.prompt || "\u751F\u6210\u56FE" }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-lightbox-side", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { justifyContent: "space-between" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontWeight: 600 }, children: [
          index + 1,
          " / ",
          items.length
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: onClose, children: "\u5173\u95ED" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: "\u63D0\u793A\u8BCD" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-meta-text", children: item.prompt || "\u2014" }),
        item.negative ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: "\u8D1F\u5411\u8BCD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-meta-text", children: item.negative })
        ] }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: "\u53C2\u6570" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-meta-text", children: [
          item.model || "\u2014",
          item.size ? ` \xB7 ${item.size}` : "",
          " \xB7 ",
          item.engine || "\u2014",
          item.ms ? ` \xB7 ${(Number(item.ms) / 1e3).toFixed(1)}s` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: (item.createdAt || "").replace("T", " ").slice(0, 19) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { gap: h(6), flexWrap: "wrap" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", onClick: () => downloadAsset(item), children: "\u4E0B\u8F7D" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
          onReuse(item);
          onClose();
        }, children: "\u590D\u7528\u53C2\u6570" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
          onDelete(item);
        }, children: "\u5220\u9664" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { gap: h(6), marginTop: "auto" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: index <= 0, onClick: () => onIndex(index - 1), children: "\u2039 \u4E0A\u4E00\u5F20" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: index >= items.length - 1, onClick: () => onIndex(index + 1), children: "\u4E0B\u4E00\u5F20 \u203A" })
      ] })
    ] })
  ] }) });
}
function AssetCard({ item, onOpen, onDelete, onReuse }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-card", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", { className: "gdr-card-img", src: assetUrl(item.id), alt: item.prompt || "\u751F\u6210\u56FE", loading: "lazy", onClick: onOpen }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-card-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-card-title", title: item.prompt, children: item.prompt || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gdr-row", style: { gap: h(4) }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gdr-mini", title: "\u590D\u7528\u53C2\u6570", onClick: onReuse, children: "\u590D\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gdr-mini", title: "\u4E0B\u8F7D", onClick: () => downloadAsset(item), children: "\u4E0B\u8F7D" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gdr-mini gdr-mini-danger", title: "\u5220\u9664", onClick: onDelete, children: "\u5220\u9664" })
      ] })
    ] })
  ] });
}
function StudioTab({ binding, form, setForm, results, generating, elapsed, genError, onGenerate, onOpen, onDelete, onReuse }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-studio", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gdr-controls", "aria-label": "\u751F\u6210\u63A7\u5236\u53F0", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { justifyContent: "space-between", marginBottom: h(6) }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: "\u751F\u56FE\u5F15\u64CE" }),
          binding ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "info", children: binding.engine }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u8BFB\u53D6\u4E2D\u2026" })
        ] }),
        binding && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gdr-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gdr-dim", children: [
              "\u6A21\u578B\uFF08\u76EE\u5F55 ",
              binding.models.length,
              " \u4E2A\u751F\u56FE\u6863\uFF09"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ModelPicker, { value: form.model || binding.model, onChange: (v) => setForm({ model: v }), models: binding.models })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-dim", style: { marginTop: h(6) }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: binding.source === "capability" ? "done" : "warning", size: 6 }),
            " ",
            SOURCE_META[binding.source] || binding.source
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: binding.baseUrl }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-dim", children: "\u6539\u7ED1\u5B9A\u8BF7\u5230 \u6A21\u578B\u4E2D\u5FC3 \u2192 \u6A21\u578B\u4E00\u89C8 \u2192 \u751F\u56FE\u80FD\u529B\u3002" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gdr-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "\u63D0\u793A\u8BCD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "textarea",
            {
              className: "gdr-textarea",
              value: form.prompt,
              onChange: (e) => setForm({ prompt: e.target.value }),
              placeholder: "\u63CF\u8FF0\u753B\u9762\uFF1A\u4E3B\u4F53\u3001\u6784\u56FE\u3001\u98CE\u683C\u3001\u5149\u7EBF\u2026\u2026",
              rows: 7
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gdr-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "\u8D1F\u5411\u8BCD\uFF08\u53EF\u9009\uFF0C\u672C\u5730\u5F15\u64CE\u652F\u6301\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: form.negative, onChange: (e) => setForm({ negative: e.target.value }), placeholder: "\u4E0D\u5E0C\u671B\u51FA\u73B0\u7684\u5143\u7D20", className: "gdr-input" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-grid2", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gdr-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "\u753B\u5E45" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { value: form.size, onChange: (v) => setForm({ size: v }), options: SIZE_OPTIONS })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gdr-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "\u6570\u91CF" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { value: form.count, onChange: (v) => setForm({ count: v }), options: COUNT_OPTIONS })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { marginTop: h(10), alignItems: "center" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { disabled: generating || !form.prompt.trim(), onClick: onGenerate, children: generating ? `\u751F\u6210\u4E2D ${elapsed}s\u2026` : "\u751F\u6210" }),
          generating && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "\u672C\u5730\u5927\u6A21\u578B\u51FA\u56FE\u53EF\u80FD\u9700\u8981\u6570\u5341\u79D2\u5230\u6570\u5206\u949F" })
        ] }),
        genError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-danger", style: { marginTop: h(8) }, children: genError })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-canvas", "aria-label": "\u753B\u5E03", children: [
      generating && results.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-empty", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "ongoing", size: 14 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6B63\u5728\u751F\u6210\u2026\u2026\u9996\u6B21\u52A0\u8F7D\u672C\u5730\u6A21\u578B\u53EF\u80FD\u8F83\u6162" })
      ] }),
      !generating && results.length === 0 && !genError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5199\u597D\u63D0\u793A\u8BCD\uFF0C\u70B9\u300C\u751F\u6210\u300D\u5F00\u59CB\u521B\u4F5C\u3002\u4EA7\u7269\u81EA\u52A8\u5165\u56FE\u5E93\u3002" }) }),
      genError && results.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-danger", children: genError }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-grid", children: results.map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AssetCard, { item, onOpen: () => onOpen(i), onDelete: () => onDelete(item), onReuse: () => onReuse(item) }, item.id)) })
    ] })
  ] });
}
function cardStyle() {
  return {
    background: "var(--dsw-alias-bg-layer-1)",
    border: "1px solid var(--dsw-alias-border-l2)",
    borderRadius: 10,
    padding: `${h(12)} ${h(14)}`
  };
}
function GalleryTab({ items, total, onRefresh, onOpen, onDelete, onReuse }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-gallerywrap", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { justifyContent: "space-between", marginBottom: h(10) }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gdr-dim", children: [
        "\u672C\u673A\u56FE\u5E93 \xB7 ",
        items.length,
        "/",
        total,
        " \u5F20\uFF08storages/gaea-dream\uFF09"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: onRefresh, children: "\u5237\u65B0" })
    ] }),
    items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u56FE\u5E93\u8FD8\u662F\u7A7A\u7684\u2014\u2014\u53BB\u300C\u751F\u6210\u300D\u9875\u7B7E\u521B\u4F5C\u7B2C\u4E00\u5F20\u3002" }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-grid", children: items.map((item, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AssetCard, { item, onOpen: () => onOpen(i), onDelete: () => onDelete(item), onReuse: () => onReuse(item) }, item.id)) })
  ] });
}
var DRAFT_KEY = "gaea.dream.studio.v1";
function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const doc = JSON.parse(raw);
      return {
        prompt: typeof doc.prompt === "string" ? doc.prompt : "",
        negative: typeof doc.negative === "string" ? doc.negative : "",
        size: typeof doc.size === "string" ? doc.size : "",
        count: typeof doc.count === "string" ? doc.count : "1",
        model: typeof doc.model === "string" ? doc.model : ""
      };
    }
  } catch {
  }
  return { prompt: "", negative: "", size: "", count: "1", model: "" };
}
function DreamPanel() {
  const [tab, setTab] = (0, import_react.useState)("studio");
  const [binding, setBinding] = (0, import_react.useState)(null);
  const [error, setError] = (0, import_react.useState)("");
  const [form, setFormState] = (0, import_react.useState)(loadDraft);
  const [results, setResults] = (0, import_react.useState)([]);
  const [generating, setGenerating] = (0, import_react.useState)(false);
  const [elapsed, setElapsed] = (0, import_react.useState)(0);
  const [genError, setGenError] = (0, import_react.useState)("");
  const [gallery, setGallery] = (0, import_react.useState)({ total: 0, items: [] });
  const [galleryLoaded, setGalleryLoaded] = (0, import_react.useState)(false);
  const [lightbox, setLightbox] = (0, import_react.useState)(null);
  const genSeq = (0, import_react.useRef)(0);
  const setForm = (0, import_react.useCallback)((patch) => {
    setFormState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      } catch {
      }
      return next;
    });
  }, []);
  const pullBinding = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("getBinding");
      setBinding(v.binding);
      setError("");
    } catch (e) {
      setError(String(e?.message || e));
    }
  }, []);
  const pullGallery = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("listGallery", { offset: 0, limit: 120 });
      setGallery({ total: v.total || 0, items: v.items || [] });
      setGalleryLoaded(true);
      setError("");
    } catch (e) {
      setError(String(e?.message || e));
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void pullBinding();
    if (tab === "gallery") void pullGallery();
  }, [tab, pullBinding, pullGallery]);
  (0, import_react.useEffect)(() => {
    if (!generating) return;
    setElapsed(0);
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1e3)), 1e3);
    return () => clearInterval(timer);
  }, [generating]);
  const onGenerate = (0, import_react.useCallback)(async () => {
    if (generating) return;
    const seq = ++genSeq.current;
    setGenerating(true);
    setGenError("");
    setResults([]);
    try {
      const v = await rpc("generate", {
        prompt: form.prompt,
        negative: form.negative,
        size: form.size,
        count: Number(form.count) || 1,
        model: form.model
      });
      if (seq !== genSeq.current) return;
      setResults(v.assets || []);
      if (v.binding) setBinding(v.binding);
      if (galleryLoaded) void pullGallery();
    } catch (e) {
      if (seq === genSeq.current) setGenError(String(e?.message || e));
    } finally {
      if (seq === genSeq.current) setGenerating(false);
    }
  }, [form, generating, galleryLoaded, pullGallery]);
  const onDelete = (0, import_react.useCallback)(async (item) => {
    try {
      await rpc("deleteAsset", { id: item.id });
      setResults((prev) => prev.filter((x) => x.id !== item.id));
      setGallery((prev) => ({ total: Math.max(0, prev.total - 1), items: prev.items.filter((x) => x.id !== item.id) }));
      setLightbox(null);
    } catch (e) {
      setError(`\u5220\u9664\u5931\u8D25\uFF1A${String(e?.message || e)}`);
    }
  }, []);
  const onReuse = (0, import_react.useCallback)((item) => {
    setForm({
      prompt: item.prompt || "",
      negative: item.negative || "",
      size: item.size || "",
      model: item.model && binding && item.model !== binding.model ? item.model : ""
    });
    setTab("studio");
  }, [binding, setForm]);
  const lightboxItems = lightbox ? lightbox.source === "results" ? results : gallery.items : [];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS_TEXT }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { gap: h(10), alignItems: "baseline" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 20, fontWeight: 650 }, children: "\u7ED8\u68A6" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: "Gaea V5 \xB7 \u751F\u6210 \xB7 \u56FE\u5E93" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gdr-row", style: { gap: h(6), alignItems: "center" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: binding ? "done" : "idle", size: 7 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gdr-dim", children: binding ? `${binding.engine} \xB7 ${binding.model || "\u672A\u9009\u6A21\u578B"}` : "\u7ED1\u5B9A\u8BFB\u53D6\u4E2D\u2026" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      import_dsh_client_ui_primitives.SegmentedTabs,
      {
        items: [
          { value: "studio", id: "gdr-tab-studio", panelId: "gdr-panel-studio", label: "\u751F\u6210" },
          { value: "gallery", id: "gdr-tab-gallery", panelId: "gdr-panel-gallery", label: "\u56FE\u5E93" }
        ],
        value: tab,
        onChange: (id) => setTab(id),
        label: "\u7ED8\u68A6\u9875\u7B7E"
      }
    ),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-danger", style: { padding: `${h(4)} ${h(20)}` }, children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gdr-body", children: tab === "studio" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      StudioTab,
      {
        binding,
        form,
        setForm,
        results,
        generating,
        elapsed,
        genError,
        onGenerate: () => void onGenerate(),
        onOpen: (i) => setLightbox({ source: "results", index: i }),
        onDelete: (item) => void onDelete(item),
        onReuse
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      GalleryTab,
      {
        items: gallery.items,
        total: gallery.total,
        onRefresh: () => void pullGallery(),
        onOpen: (i) => setLightbox({ source: "gallery", index: i }),
        onDelete: (item) => void onDelete(item),
        onReuse
      }
    ) }),
    lightbox && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      Lightbox,
      {
        items: lightboxItems,
        index: lightbox.index,
        onClose: () => setLightbox(null),
        onIndex: (i) => setLightbox((prev) => prev ? { ...prev, index: i } : prev),
        onReuse,
        onDelete: (item) => void onDelete(item)
      }
    )
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "8.5", cy: "11", r: "1" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "7.5", r: "1" })
  ] });
}
var CSS_TEXT = `
.gdr-root{height:100%;width:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-sizing:border-box;overflow:hidden;}
.gdr-head{display:flex;align-items:center;justify-content:space-between;padding:${h(20)} ${h(20)} ${h(10)};flex:none;}
.gdr-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;padding:0 ${h(20)} ${h(20)};box-sizing:border-box;}
.gdr-row{display:flex;}
.gdr-grid2{display:grid;grid-template-columns:1fr 1fr;gap:${h(10)};}
.gdr-field{display:flex;flex-direction:column;gap:${h(4)};font-size:12px;margin-top:${h(8)};}
.gdr-dim{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.gdr-danger{color:var(--dsw-alias-state-danger, #e5484d);font-size:12px;}
.gdr-select{height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:0 ${h(8)};font-size:12px;}
.gdr-input{font-size:12px;}
.gdr-textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:96px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:${h(8)};font-size:12.5px;line-height:1.6;font-family:inherit;}
.gdr-textarea:focus{outline:none;border-color:color-mix(in srgb, var(--dsw-alias-state-business-primary, #4b7bff) 55%, var(--dsw-alias-border-l2));}
/* \u751F\u6210\u5DE5\u4F5C\u53F0\uFF1A\u5DE6\u63A7\u5236\u53F0 / \u53F3\u753B\u5E03 */
.gdr-studio{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:340px minmax(0,1fr);gap:${h(14)};}
.gdr-controls{min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${h(10)};}
.gdr-canvas{min-height:0;overflow-y:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:10;background:var(--dsw-alias-bg-layer-1);padding:${h(12)};box-sizing:border-box;}
.gdr-empty{height:100%;min-height:180px;display:flex;align-items:center;justify-content:center;gap:${h(8)};color:var(--dsw-alias-label-tertiary);font-size:13px;text-align:center;}
/* \u56FE\u5E93 */
.gdr-gallerywrap{flex:1 1 auto;min-height:0;overflow-y:auto;}
.gdr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:${h(10)};align-content:start;}
.gdr-card{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:10;overflow:hidden;background:var(--dsw-alias-bg-layer-2);}
.gdr-card-img{width:100%;aspect-ratio:1;object-fit:cover;cursor:zoom-in;display:block;background:color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent);}
.gdr-card-bar{display:flex;align-items:center;justify-content:space-between;gap:${h(4)};padding:${h(5)} ${h(7)};}
.gdr-card-title{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;}
.gdr-mini{flex:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:6px;font-size:10.5px;padding:${h(2)} ${h(6)};cursor:pointer;}
.gdr-mini:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent));}
.gdr-mini-danger:hover{color:var(--dsw-alias-state-danger, #e5484d);border-color:color-mix(in srgb, var(--dsw-alias-state-danger, #e5484d) 45%, var(--dsw-alias-border-l2));}
/* \u706F\u7BB1 */
.gdr-lightbox{position:fixed;inset:0;z-index:1000;background:color-mix(in srgb, var(--dsw-alias-bg-base, #111) 86%, transparent);display:flex;align-items:center;justify-content:center;padding:${h(24)};box-sizing:border-box;}
.gdr-lightbox-inner{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:${h(14)};max-width:min(1280px, 94vw);max-height:92vh;width:100%;}
.gdr-lightbox-img{min-height:0;display:flex;align-items:center;justify-content:center;}
.gdr-lightbox-img img{max-width:100%;max-height:92vh;object-fit:contain;border-radius:10;background:var(--dsw-alias-bg-layer-1);}
.gdr-lightbox-side{display:flex;flex-direction:column;gap:${h(10)};background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:10;padding:${h(14)};min-height:0;overflow-y:auto;box-sizing:border-box;}
.gdr-meta{display:flex;flex-direction:column;gap:${h(3)};}
.gdr-meta-text{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);word-break:break-word;}
@media (max-width:900px){
  .gdr-studio{grid-template-columns:1fr;grid-template-rows:auto minmax(240px,1fr);}
  .gdr-lightbox-inner{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;}
}
`;
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, DreamPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 43, label: "\u7ED8\u68A6" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_DREAM_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
