window.__ModuleLoader__.load({ id: 'gaea-wenxue', factory: (require) => {
  (window).__GAEA_WENXUE__ = ((window).__GAEA_WENXUE__ || 0) + 1;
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

// plugins/gaea-wenxue/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react2 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/_shared/client/illustrations.tsx
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var WENXUE_API = "/gaea/wapi";
var DREAM_API = "/api/gaea-dream";
var MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}
async function wapi(path, options) {
  const response = await fetch(WENXUE_API + path, options);
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
function postJSON(path, body) {
  return wapi(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
var illustrationUrl = (book, rel, version) => `${WENXUE_API}/image?book=${encodeURIComponent(book)}&rel=${encodeURIComponent(rel)}${version ? `&v=${version}` : ""}`;
var fetchChapterImages = (book, chapter) => wapi(`/chapter-images?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}`);
var bindIllustrations = (book, chapter, rels) => postJSON("/illustration/bind", { book, chapter, rels });
var saveIllustration = (input) => postJSON("/illustration/save", input);
async function dreamCall(endpoint, payload) {
  const response = await fetch(DREAM_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload || {} })
  });
  const doc = await response.json().catch(() => ({ ok: false }));
  if (!response.ok || !doc.ok) {
    const detail = doc && doc.error && typeof doc.error.message === "string" ? doc.error.message : `HTTP ${response.status}`;
    throw new Error(detail);
  }
  return doc.value;
}
async function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("\u56FE\u7247\u8BFB\u53D6\u5931\u8D25"));
    reader.readAsDataURL(blob);
  });
}
function fmtBytes(n) {
  if (!Number.isFinite(n) || n <= 0) return "\u2014";
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
var chapterLabel = (target) => `${target.number > 0 ? `\u7B2C ${target.number} \u7AE0` : "\u672A\u7F16\u53F7"} ${target.title || target.name}\uFF08${target.stage}\uFF09`;
var ILLUSTRATION_CSS = `
.gil-root {
  --gil-line: var(--dsw-alias-border-l2);
  --gil-line-strong: var(--dsw-alias-border-l4);
  --gil-panel: var(--dsw-alias-bg-layer-1);
  --gil-panel-2: var(--dsw-alias-bg-layer-2);
  --gil-text: var(--dsw-alias-label-primary);
  --gil-secondary: var(--dsw-alias-label-secondary);
  --gil-muted: var(--dsw-alias-label-tertiary);
  --gil-accent: var(--dsw-alias-state-business-primary);
  --gil-accent-soft: color-mix(in srgb, var(--gil-accent) 10%, transparent);
  --gil-warn: var(--dsw-alias-state-warn-primary);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--gil-text);
  font-size: 13px;
  line-height: 1.5;
}
.gil-root *, .gil-root *::before, .gil-root *::after { box-sizing: border-box; }
.gil-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--gil-line); flex: none; }
.gil-root.is-compact .gil-toolbar { padding: 8px 10px; }
.gil-chips { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--gil-line); border-radius: 10px; background: var(--gil-panel); }
.gil-chip { appearance: none; border: 0; background: transparent; color: var(--gil-secondary); font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
.gil-chip:hover { color: var(--gil-text); }
.gil-chip[aria-pressed="true"] { background: var(--gil-accent-soft); color: var(--gil-accent); font-weight: 600; }
.gil-select, .gil-input { height: 28px; border: 1px solid var(--gil-line); border-radius: 8px; background: var(--gil-panel); color: var(--gil-text); font: inherit; font-size: 12px; padding: 0 8px; max-width: 220px; }
.gil-select:focus, .gil-input:focus { outline: 2px solid var(--gil-accent-soft); border-color: var(--gil-accent); }
.gil-spacer { flex: 1 1 auto; }
.gil-notice { flex: none; padding: 6px 14px; font-size: 12px; color: var(--gil-secondary); border-bottom: 1px solid var(--gil-line); }
.gil-notice.is-error { color: var(--gil-warn); }
.gil-grid { flex: 1 1 auto; min-height: 0; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 10px; padding: 12px 14px; align-content: start; }
.gil-root.is-compact .gil-grid { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; padding: 10px; }
.gil-grid.is-dropping { outline: 2px dashed var(--gil-accent); outline-offset: -8px; background: var(--gil-accent-soft); }
.gil-card { position: relative; border: 1px solid var(--gil-line); border-radius: 12px; background: var(--gil-panel); overflow: hidden; display: flex; flex-direction: column; }
.gil-card:hover { border-color: var(--gil-line-strong); }
.gil-card-open { appearance: none; border: 0; background: transparent; padding: 0; display: flex; flex-direction: column; cursor: zoom-in; text-align: left; font: inherit; color: inherit; min-width: 0; flex: 1 1 auto; }
.gil-thumb { display: block; width: 100%; aspect-ratio: 4 / 3; background: var(--gil-panel-2); overflow: hidden; }
.gil-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gil-root.is-compact .gil-thumb { aspect-ratio: 1 / 1; }
.gil-card-meta { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px 9px; min-width: 0; }
.gil-card-name { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gil-card-sub { font-size: 11px; color: var(--gil-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gil-badge { display: inline-block; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gil-accent-soft); color: var(--gil-accent); margin-right: 4px; vertical-align: 1px; }
.gil-badge.is-auto { background: color-mix(in srgb, var(--gil-muted) 16%, transparent); color: var(--gil-secondary); }
.gil-card-tools { position: absolute; top: 6px; right: 6px; display: flex; gap: 4px; opacity: 0; transition: opacity .12s ease; }
.gil-card:hover .gil-card-tools, .gil-card:focus-within .gil-card-tools { opacity: 1; }
.gil-tool { appearance: none; width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--gil-line); border-radius: 8px; background: color-mix(in srgb, var(--gil-panel) 88%, transparent); color: var(--gil-text); cursor: pointer; padding: 0; }
.gil-tool:hover { border-color: var(--gil-accent); color: var(--gil-accent); }
.gil-tool:disabled { opacity: .5; cursor: default; }
.gil-empty { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px 18px; text-align: center; color: var(--gil-secondary); }
.gil-empty strong { font-size: 14px; color: var(--gil-text); }
.gil-empty p { margin: 0; font-size: 12px; max-width: 420px; }
.gil-overlay { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center; padding: 14px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); }
.gil-sheet { width: min(440px, 100%); max-height: 100%; overflow: auto; border: 1px solid var(--gil-line-strong); border-radius: 14px; background: var(--gil-panel); box-shadow: var(--dsw-elevation-prominent); padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
.gil-sheet-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gil-sheet-head strong { font-size: 14px; }
.gil-sheet label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--gil-secondary); }
.gil-sheet textarea { min-height: 84px; resize: vertical; border: 1px solid var(--gil-line); border-radius: 8px; background: var(--gil-panel-2); color: var(--gil-text); font: inherit; font-size: 13px; padding: 8px 10px; }
.gil-sheet textarea:focus { outline: 2px solid var(--gil-accent-soft); border-color: var(--gil-accent); }
.gil-sheet .gil-select, .gil-sheet .gil-input { max-width: none; width: 100%; height: 30px; }
.gil-sheet-row { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.gil-hint { margin: 0; font-size: 12px; color: var(--gil-muted); }
.gil-hint.is-error { color: var(--gil-warn); }
.gil-strip { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0 2px; scrollbar-width: thin; }
.gil-strip *, .gil-strip *::before, .gil-strip *::after { box-sizing: border-box; }
.gil-strip-item { flex: none; width: 120px; border: 1px solid var(--gil-line); border-radius: 10px; overflow: hidden; background: var(--gil-panel); }
.gil-strip-item button { appearance: none; border: 0; padding: 0; background: transparent; cursor: zoom-in; display: block; width: 100%; }
.gil-strip-item img { width: 100%; height: 78px; object-fit: cover; display: block; background: var(--gil-panel-2); }
.gil-strip-item span { display: block; padding: 4px 6px 5px; font-size: 11px; color: var(--gil-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.gil-spin { animation: gil-spin 1s linear infinite; }
@keyframes gil-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .gil-root *, .gil-root *::before, .gil-root *::after { animation: none !important; transition: none !important; }
}
`;
function Lightbox({ src, alt, onClose }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.ImageLightbox, { src, alt, labels: { dialog: "\u63D2\u56FE\u9884\u89C8", close: "\u5173\u95ED\u9884\u89C8" }, onClose });
}
function Binder({ book, item, targets, onDone, onClose }) {
  const all = targets;
  const [path, setPath] = (0, import_react.useState)(() => {
    const same = targets.find((target) => item.chapter > 0 && target.number === item.chapter);
    return (same || targets[0])?.path || "";
  });
  const [view, setView] = (0, import_react.useState)(null);
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (!path) {
      setView(null);
      return;
    }
    let alive = true;
    setPhase("loading");
    fetchChapterImages(book, path).then((payload) => {
      if (alive) {
        setView(payload);
        setPhase("idle");
      }
    }).catch((reason) => {
      if (alive) {
        setError(messageOf(reason));
        setPhase("failed");
      }
    });
    return () => {
      alive = false;
    };
  }, [book, path]);
  const declared = view ? view.images.filter((image) => image.source === "front-matter").map((image) => image.rel) : [];
  const attached = declared.includes(item.rel);
  const apply2 = async (include) => {
    setPhase("busy");
    setError("");
    try {
      const next = include ? declared.filter((rel) => rel !== item.rel).concat(item.rel) : declared.filter((rel) => rel !== item.rel);
      await bindIllustrations(book, path, next);
      const target = all.find((t) => t.path === path);
      const place = target ? chapterLabel(target) : path;
      onDone(include ? `\u5DF2\u6302\u5230 ${place}` : `\u5DF2\u4ECE ${place} \u64A4\u4E0B`);
    } catch (reason) {
      setError(messageOf(reason));
      setPhase("idle");
    }
  };
  if (!all.length) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u6302\u5230\u7AE0\u8282", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6302\u5230\u7AE0\u8282" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 14 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gil-hint", children: "\u8FD9\u672C\u4E66\u7684\u300C\u7AE0\u8282\u300D\u300C\u5B9A\u7A3F\u300D\u76EE\u5F55\u91CC\u8FD8\u6CA1\u6709\u7AE0\u8282\u6587\u4EF6\uFF0C\u6CA1\u5904\u53EF\u6302\u3002" })
    ] }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u6302\u5230\u7AE0\u8282", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6302\u5230\u7AE0\u8282" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 14 }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      "\u6302\u5230\u54EA\u4E00\u7AE0",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { className: "gil-select", value: path, onChange: (event) => setPath(event.target.value), children: all.map((target) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: target.path, children: chapterLabel(target) }, target.path)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gil-hint", children: [
      phase === "loading" && "\u6B63\u5728\u8BFB\u53D6\u8FD9\u4E00\u7AE0\u7684\u63D2\u56FE\u58F0\u660E\u2026",
      phase !== "loading" && view && (view.declare > 0 || view.auto > 0 ? `\u8FD9\u4E00\u7AE0\u73B0\u5728\uFF1A\u58F0\u660E ${view.declare} \u5F20${view.auto ? ` + \u6587\u4EF6\u540D\u81EA\u52A8\u914D\u5BF9 ${view.auto} \u5F20` : ""}\u3002` : "\u8FD9\u4E00\u7AE0\u73B0\u5728\u6CA1\u6709\u914D\u56FE\u3002"),
      item.chapter > 0 ? ` \u6587\u4EF6\u540D\u81EA\u5E26\u300C\u7B2C ${item.chapter} \u7AE0\u300D\uFF0C\u5DF2\u81EA\u52A8\u914D\u5BF9\uFF0C\u65E0\u9700\u518D\u6302\u3002` : ""
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gil-hint is-error", role: "alert", children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: onClose, children: "\u53D6\u6D88" }),
      attached ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconTrashOutlineRegular, { size: 13 }), disabled: phase === "busy", onClick: () => void apply2(false), children: "\u4ECE\u8FD9\u4E00\u7AE0\u64A4\u4E0B" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size: 13 }), disabled: phase !== "idle", onClick: () => void apply2(true), children: "\u6302\u5230\u8FD9\u4E00\u7AE0" })
    ] })
  ] }) });
}
function Generator({ book, chapter, onDone, onClose }) {
  const [prompt, setPrompt] = (0, import_react.useState)("");
  const [name, setName] = (0, import_react.useState)("");
  const [size, setSize] = (0, import_react.useState)("1024x1024");
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  const [engine, setEngine] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    let alive = true;
    dreamCall("getBinding").then((value) => {
      if (alive) setEngine(`${value.binding?.engine || ""} / ${value.binding?.model || ""}`.replace(/^ \/ /, "\u672A\u7ED1\u5B9A"));
    }).catch((reason) => {
      if (alive) setEngine(`\u4E0D\u53EF\u7528\uFF1A${messageOf(reason)}`);
    });
    return () => {
      alive = false;
    };
  }, []);
  const run = async () => {
    const text = prompt.trim();
    if (!text) return;
    setPhase("busy");
    setError("");
    try {
      const out = await dreamCall("generate", { prompt: text, count: 1, size });
      const asset = out.assets && out.assets[0];
      if (!asset) throw new Error("\u5F15\u64CE\u6CA1\u6709\u8FD4\u56DE\u56FE\u7247");
      const response = await fetch(`${DREAM_API}?asset=${encodeURIComponent(asset.id)}`);
      if (!response.ok) throw new Error(`\u53D6\u56FE\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`);
      const dataUrl = await readDataUrl(await response.blob());
      const stem = name.trim() || text.replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 24) || "\u63D2\u56FE";
      await saveIllustration({ book, number: chapter || 0, name: stem, dataUrl });
      onDone(`\u5DF2\u751F\u6210\u5E76\u5B58\u8FDB\u300C\u63D2\u56FE/\u300D\uFF08${out.binding?.engine || "?"} / ${out.binding?.model || "?"}\uFF09`);
    } catch (reason) {
      setError(messageOf(reason));
      setPhase("idle");
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u751F\u6210\u63D2\u56FE", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u751F\u6210\u63D2\u56FE" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineRegular, { size: 14 }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      "\u753B\u9762\u63CF\u8FF0",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { value: prompt, placeholder: "\u4E3B\u4F53\u3001\u6784\u56FE\u3001\u98CE\u683C\u3001\u5149\u7EBF\u3002\u4F8B\uFF1A\u96E8\u540E\u6854\u56ED\uFF0C\u6668\u96FE\uFF0C\u6C34\u5F69\u63D2\u753B\u98CE\u683C\uFF0C\u67D4\u548C\u4FA7\u5149", onChange: (event) => setPrompt(event.target.value) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      "\u6587\u4EF6\u540D\uFF08\u53EF\u9009\uFF09",
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { className: "gil-input", value: name, placeholder: chapter > 0 ? `\u4E0D\u7ED9\u5219\u53D6\u63CF\u8FF0\u524D\u51E0\u4E2A\u5B57\uFF1B\u843D\u76D8\u81EA\u52A8\u5E26\u300C\u7B2C ${chapter} \u7AE0\u300D\u524D\u7F00` : "\u4E0D\u7ED9\u5219\u53D6\u63CF\u8FF0\u524D\u51E0\u4E2A\u5B57", onChange: (event) => setName(event.target.value) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
      "\u753B\u5E45",
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { className: "gil-select", value: size, onChange: (event) => setSize(event.target.value), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "1024x1024", children: "\u65B9\u5F62 1024\xD71024" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "1024x1792", children: "\u7AD6\u7248 1024\xD71792" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "1792x1024", children: "\u6A2A\u7248 1792\xD71024" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gil-hint", children: [
      "\u5F15\u64CE\uFF1A",
      engine || "\u6B63\u5728\u8BFB\u53D6\u751F\u56FE\u7ED1\u5B9A\u2026",
      "\u3002\u4E0E\u7ED8\u68A6\u9762\u677F\u3001\u4F1A\u8BDD image_gen \u5171\u7528\u4E00\u4E2A\u4F5C\u4E1A\u4F4D\uFF0C\u90A3\u8FB9\u6B63\u5728\u51FA\u56FE\u65F6\u8FD9\u91CC\u4F1A\u6392\u961F\u88AB\u62D2\u3002"
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gil-hint is-error", role: "alert", children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-sheet-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: onClose, disabled: phase === "busy", children: "\u53D6\u6D88" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSparkleRegular, { size: 13 }), disabled: phase === "busy" || !prompt.trim(), onClick: () => void run(), children: phase === "busy" ? "\u751F\u6210\u4E2D\u2026" : "\u751F\u6210" })
    ] })
  ] }) });
}
function IllustrationsView({ book, compact = false, chapter: fixedChapter = 0, refreshKey = 0, books, onBookChange }) {
  const [data, setData] = (0, import_react.useState)(null);
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  const [source, setSource] = (0, import_react.useState)("all");
  const [chapterPick, setChapterPick] = (0, import_react.useState)(0);
  const [query, setQuery] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [lightbox, setLightbox] = (0, import_react.useState)(null);
  const [binder, setBinder] = (0, import_react.useState)(null);
  const [generator, setGenerator] = (0, import_react.useState)(false);
  const [dropping, setDropping] = (0, import_react.useState)(false);
  const uploadRef = (0, import_react.useRef)(null);
  const noticeTimer = (0, import_react.useRef)(0);
  const load = (0, import_react.useCallback)(async () => {
    if (!book) {
      setData(null);
      setPhase("idle");
      return;
    }
    setPhase("loading");
    setError("");
    try {
      setData(await wapi(`/gallery?book=${encodeURIComponent(book)}`));
      setPhase("ready");
    } catch (reason) {
      setError(messageOf(reason));
      setPhase("failed");
    }
  }, [book]);
  (0, import_react.useEffect)(() => {
    void load();
  }, [load, refreshKey]);
  (0, import_react.useEffect)(() => () => window.clearTimeout(noticeTimer.current), []);
  (0, import_react.useEffect)(() => {
    setChapterPick(0);
    setQuery("");
    setBinder(null);
    setLightbox(null);
  }, [book]);
  const chapter = fixedChapter > 0 ? fixedChapter : chapterPick;
  const chapterOptions = (0, import_react.useMemo)(() => {
    const numbers = /* @__PURE__ */ new Set();
    for (const item of data?.images || []) if (item.chapter > 0) numbers.add(item.chapter);
    for (const target of data?.chapters || []) if (target.number > 0) numbers.add(target.number);
    return Array.from(numbers).sort((a, b) => a - b);
  }, [data]);
  const visible = (0, import_react.useMemo)(() => {
    const needle = query.trim().toLowerCase();
    return (data?.images || []).filter((item) => {
      if (source === "uploads" && item.source !== "uploads") return false;
      if (source === "workspace" && item.source === "uploads") return false;
      if (chapter > 0 && item.chapter !== chapter) return false;
      if (needle && !`${item.name} ${item.rel}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, source, chapter, query]);
  const flash = (message) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 5e3);
  };
  const copyPath = async (rel) => {
    try {
      await navigator.clipboard.writeText(rel);
      flash(`\u5DF2\u590D\u5236\uFF1A${rel}`);
    } catch {
      flash(`\u590D\u5236\u5931\u8D25\uFF0C\u8DEF\u5F84\u662F\uFF1A${rel}`);
    }
  };
  const store = async (dataUrl, name) => {
    await saveIllustration({ book, number: chapter || 0, name, dataUrl });
  };
  const upload = async (files) => {
    const list = Array.from(files).filter((file) => /^image\//.test(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name));
    if (!list.length) {
      flash("\u53EA\u6536 png / jpg / webp / gif");
      return;
    }
    const tooBig = list.filter((file) => file.size > MAX_UPLOAD_BYTES);
    if (tooBig.length) {
      flash(`\u8D85\u8FC7 12MB \u7684\u5DF2\u8DF3\u8FC7\uFF1A${tooBig.map((file) => file.name).join("\u3001")}`);
      return;
    }
    setBusy(true);
    try {
      for (const file of list) {
        const dataUrl = await readDataUrl(file);
        const stem = file.name.replace(/\.[^.]+$/, "").trim() || "\u63D2\u56FE";
        await store(dataUrl, stem);
      }
      await load();
      flash(`\u5DF2\u5B58\u5165\u300C\u63D2\u56FE/\u300D${list.length} \u5F20${chapter > 0 ? `\uFF0C\u5E26\u300C\u7B2C ${chapter} \u7AE0\u300D\u524D\u7F00` : ""}`);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };
  const onDrop = (event) => {
    event.preventDefault();
    setDropping(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length) void upload(event.dataTransfer.files);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gil-root${compact ? " is-compact" : ""}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: ILLUSTRATION_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-toolbar", children: [
      books && books.length > 0 && onBookChange && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { className: "gil-select", value: book, "aria-label": "\u9009\u62E9\u4F5C\u54C1", onChange: (event) => onBookChange(event.target.value), children: [
        !book && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u9009\u62E9\u4F5C\u54C1" }),
        books.map((row) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: row.name, children: row.name }, row.name))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-chips", role: "group", "aria-label": "\u56FE\u7247\u6765\u6E90", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "all", onClick: () => setSource("all"), children: "\u5168\u90E8" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "uploads", onClick: () => setSource("uploads"), children: "\u751F\u6210" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "workspace", onClick: () => setSource("workspace"), children: "\u5176\u4ED6" })
      ] }),
      fixedChapter <= 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { className: "gil-select", value: chapterPick, "aria-label": "\u6309\u7AE0\u8282\u7B5B\u9009", onChange: (event) => setChapterPick(Number(event.target.value) || 0), children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: 0, children: "\u5168\u90E8\u7AE0\u8282" }),
        chapterOptions.map((n) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: n, children: [
          "\u7B2C ",
          n,
          " \u7AE0"
        ] }, n))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          value: query,
          placeholder: "\u641C\u6587\u4EF6\u540D",
          "aria-label": "\u641C\u6587\u4EF6\u540D",
          onChange: (event) => setQuery(event.target.value)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gil-spacer" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          ref: uploadRef,
          type: "file",
          accept: "image/png,image/jpeg,image/webp,image/gif",
          multiple: true,
          hidden: true,
          onChange: (event) => {
            if (event.target.files) void upload(event.target.files);
            event.target.value = "";
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconUploadOutlineRegular, { size: 13 }), disabled: !book || busy, onClick: () => uploadRef.current?.click(), title: "\u4E0A\u4F20\u56FE\u7247\uFF0C\u5B58\u8FDB\u4E66\u7684\u300C\u63D2\u56FE/\u300D\u76EE\u5F55", children: "\u4E0A\u4F20" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSparkleRegular, { size: 13 }), disabled: !book || busy, onClick: () => setGenerator(true), title: "\u7528\u7ED8\u68A6\u7684\u5F15\u64CE\u751F\u6210\u4E00\u5F20\uFF0C\u5B58\u8FDB\u4E66\u7684\u300C\u63D2\u56FE/\u300D\u76EE\u5F55", children: "\u751F\u6210" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "ghost", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 13, className: phase === "loading" ? "gil-spin" : void 0 }), disabled: phase === "loading", onClick: () => void load(), "aria-label": "\u5237\u65B0\u56FE\u518C", title: "\u5237\u65B0" })
    ] }),
    (notice || error) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gil-notice${error ? " is-error" : ""}`, role: error ? "alert" : "status", children: error || notice }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        className: `gil-grid${dropping ? " is-dropping" : ""}`,
        onDragOver: (event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
            setDropping(true);
          }
        },
        onDragLeave: () => setDropping(false),
        onDrop,
        children: [
          phase === "loading" && !data && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gil-hint", children: "\u6B63\u5728\u8BFB\u53D6\u56FE\u518C\u2026" }),
          phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-empty", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 18 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u56FE\u518C\u8BFB\u53D6\u5931\u8D25" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: /HTTP 404/.test(error) ? "\u6587\u5B66\u65C1\u8F66\u8FD8\u662F\u65E7\u7248\u672C\uFF08\u6CA1\u6709\u63D2\u56FE\u8DEF\u7531\uFF09\u3002\u91CD\u542F V5\uFF08start-v5-web.ps1\uFF09\u540E\u751F\u6548\u3002" : error })
          ] }),
          phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5148\u9009\u4E00\u672C\u4E66" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u63D2\u56FE\u6309\u4E66\u5F52\u6863\uFF1A\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u662F\u54EA\u672C\u4E66\uFF0C\u56FE\u518C\u5C31\u662F\u54EA\u672C\u4E66\u7684\u3002" })
          ] }),
          phase === "ready" && !visible.length && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-empty", role: "status", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconScreenshotOutlineRegular, { size: 18 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: data && data.images.length ? "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u7684\u56FE" : "\u8FD9\u672C\u4E66\u8FD8\u6CA1\u6709\u63D2\u56FE" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: data && data.images.length ? "\u6362\u4E00\u4E2A\u6765\u6E90\u6216\u7AE0\u53F7\u8BD5\u8BD5\u3002" : "\u8BA9\u4F1A\u8BDD\u7528 image_gen \u51FA\u56FE\uFF08\u6587\u4EF6\u540D\u5E26\u300C\u7B2CN\u7AE0\u300D\u5373\u81EA\u52A8\u914D\u5BF9\uFF09\uFF0C\u6216\u5728\u8FD9\u91CC\u4E0A\u4F20\u3001\u751F\u6210\u3002" })
          ] }),
          visible.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-card", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gil-card-open", onClick: () => setLightbox(item), title: item.rel, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gil-thumb", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", { src: illustrationUrl(book, item.rel, item.modTime), alt: item.name, loading: "lazy" }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gil-card-meta", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gil-card-name", children: item.name }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gil-card-sub", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `gil-badge${item.source === "uploads" ? "" : " is-auto"}`, children: item.source === "uploads" ? "\u751F\u6210" : "\u5176\u4ED6" }),
                  item.chapter > 0 ? `\u7B2C ${item.chapter} \u7AE0 \xB7 ` : "",
                  fmtBytes(item.size)
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gil-card-tools", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u6302\u5230\u7AE0\u8282", title: "\u6302\u5230\u7AE0\u8282", disabled: !data?.chapters.length, onClick: () => setBinder(item), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u590D\u5236\u8DEF\u5F84", title: "\u590D\u5236\u8DEF\u5F84", onClick: () => void copyPath(item.rel), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCopyOutlineRegular, { size: 14 }) })
            ] })
          ] }, item.rel))
        ]
      }
    ),
    lightbox && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lightbox, { src: illustrationUrl(book, lightbox.rel, lightbox.modTime), alt: lightbox.name, onClose: () => setLightbox(null) }),
    binder && data && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      Binder,
      {
        book,
        item: binder,
        targets: data.chapters,
        onClose: () => setBinder(null),
        onDone: (message) => {
          setBinder(null);
          flash(message);
          void load();
        }
      }
    ),
    generator && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      Generator,
      {
        book,
        chapter,
        onClose: () => setGenerator(false),
        onDone: (message) => {
          setGenerator(false);
          flash(message);
          void load();
        }
      }
    )
  ] });
}
function ChapterImagesStrip({ book, chapter, onCount }) {
  const [images, setImages] = (0, import_react.useState)([]);
  const [lightbox, setLightbox] = (0, import_react.useState)(null);
  (0, import_react.useEffect)(() => {
    setImages([]);
    onCount?.(0);
    if (!book || !chapter) return;
    let alive = true;
    fetchChapterImages(book, chapter).then((payload) => {
      if (alive) {
        setImages(payload.images || []);
        onCount?.((payload.images || []).length);
      }
    }).catch(() => {
      if (alive) onCount?.(0);
    });
    return () => {
      alive = false;
    };
  }, [book, chapter]);
  if (!images.length) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: ILLUSTRATION_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gil-strip", "aria-label": "\u672C\u7AE0\u63D2\u56FE", children: images.map((image) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gil-strip-item", title: image.rel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => setLightbox(image), "aria-label": `\u67E5\u770B\u63D2\u56FE ${image.name}`, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", { src: illustrationUrl(book, image.rel), alt: image.name, loading: "lazy" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        image.source === "front-matter" ? "\u58F0\u660E" : "\u914D\u5BF9",
        " \xB7 ",
        image.name
      ] })
    ] }, image.rel)) }),
    lightbox && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lightbox, { src: illustrationUrl(book, lightbox.rel), alt: lightbox.name, onClose: () => setLightbox(null) })
  ] });
}
function IllustrationIcon({ size = 16 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconScreenshotOutlineRegular, { size });
}

// plugins/gaea-wenxue/client/index.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var PANEL_ID = "gaea-wenxue";
var API = "/gaea/wapi";
var WENXUE_MARKDOWN_LABELS = {
  code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" },
  footnotes: "\u811A\u6CE8"
};
var TAB_META = [
  { key: "shelf", label: "\u4E66\u67B6", hint: "\u5168\u90E8\u5C0F\u8BF4\u4E0E\u5F53\u524D\u4F5C\u54C1", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 16 }) },
  { key: "read", label: "\u9605\u8BFB", hint: "\u5B9A\u7A3F\u7AE0\u8282\u9605\u8BFB\u5BA4", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconListPenOutlineRegular, { size: 16 }) },
  { key: "illustrations", label: "\u63D2\u56FE", hint: "\u672C\u4E66\u56FE\u518C\u4E0E\u7AE0\u8282\u914D\u56FE", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IllustrationIcon, { size: 16 }) },
  { key: "characters", label: "\u89D2\u8272", hint: "\u5171\u7528\u89D2\u8272\u5E93\u4E0E\u672C\u4E66\u89D2\u8272\u5361", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconDataOutlineRegular, { size: 16 }) },
  { key: "settings", label: "\u8BBE\u5B9A", hint: "\u4E16\u754C\u89C2\u4E0E\u6545\u4E8B\u6863\u6848", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconLayersOutlineRegular, { size: 16 }) },
  { key: "logs", label: "\u65E5\u5FD7", hint: "\u65C1\u8F66\u8C03\u7528\u4E0E\u9519\u8BEF\u8FFD\u8E2A", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconClockOutlineRegular, { size: 16 }) }
];
var ROOT_CSS = `
.wxl-root {
  --wxl-accent: var(--dsw-alias-state-business-primary);
  --wxl-accent-soft: color-mix(in srgb, var(--wxl-accent) 10%, transparent);
  --wxl-accent-mid: color-mix(in srgb, var(--wxl-accent) 18%, transparent);
  --wxl-line: var(--dsw-alias-border-l2);
  --wxl-line-strong: var(--dsw-alias-border-l4);
  --wxl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --wxl-panel-2: var(--dsw-alias-bg-layer-2);
  --wxl-text: var(--dsw-alias-label-primary);
  --wxl-secondary: var(--dsw-alias-label-secondary);
  --wxl-muted: var(--dsw-alias-label-tertiary);
  --wxl-ok: var(--dsw-alias-state-success-primary);
  --wxl-warn: var(--dsw-alias-state-warn-primary);
  --wxl-danger: var(--dsw-alias-state-error-primary);
  --wxl-cool: color-mix(in srgb, var(--wxl-accent) 7%, var(--dsw-alias-bg-base));
  --wxl-mint: color-mix(in srgb, var(--wxl-ok) 6%, var(--dsw-alias-bg-base));
  --wxl-warm: color-mix(in srgb, var(--wxl-warn) 6%, var(--dsw-alias-bg-base));
  --wxl-card: color-mix(in srgb, var(--wxl-panel-2) 44%, var(--dsw-alias-bg-base));
  --wxl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  --wxl-serif: "Iowan Old Style", "Songti SC", "STSong", "Noto Serif CJK SC", serif;
  height: var(--dsh-conversation-viewport-height, 100%);
  max-height: var(--dsh-conversation-viewport-height, 100%);
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--wxl-text);
  background: var(--dsw-alias-bg-base);
  font-size: 12.5px;
  container-type: inline-size;
  position: relative;
  container-name: gaea-wenxue-library;
}
.wxl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.wxl-root *, .wxl-root *::before, .wxl-root *::after { box-sizing: border-box; }
.wxl-root button, .wxl-root input, .wxl-root select, .wxl-root textarea { font: inherit; }
.wxl-root button, .wxl-root [tabindex] { touch-action: manipulation; }
.wxl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--wxl-accent));
  outline-offset: 2px;
}
.wxl-sr {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
  border: 0 !important;
}
.wxl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 13px;
  /* \u4E0D\u53EF\u6536\u7F29\uFF1A\u5934\u90E8\u539F\u662F\u53EF\u6536\u7F29\u7684 flex \u9879\uFF0C\u6B63\u6587\u4E00\u957F\u5C31\u88AB\u6324\u5230\u6700\u5C0F\u9AD8\u5EA6\u2014\u2014\u624B\u673A\u6863\u4E24\u884C\u5934\u90E8
     \u5728\u9605\u8BFB\u9875\u7B7E\u4E0B\u6574\u884C\u52A8\u4F5C\u94AE\u88AB\u6B63\u6587\u76D6\u6389\uFF082026-12-20 \u771F\u673A\uFF09 */
  flex: none;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--wxl-line);
  background:
    radial-gradient(circle at 14% -90%, color-mix(in srgb, var(--wxl-accent) 14%, transparent), transparent 46%),
    linear-gradient(180deg, color-mix(in srgb, var(--wxl-panel-2) 46%, transparent), transparent);
}
.wxl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.wxl-brand-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--wxl-accent) 38%, var(--wxl-line));
  border-radius: 8px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
}
.wxl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.wxl-title { font-size: 15px; font-weight: 680; letter-spacing: -.015em; white-space: nowrap; }
.wxl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--wxl-line);
  color: var(--wxl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.wxl-tabs { display: flex; min-width: 0; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.wxl-tabs::-webkit-scrollbar { display: none; }
.wxl-tab {
  position: relative;
  height: 30px;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--wxl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.wxl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-tab[aria-selected="true"] { background: var(--wxl-accent-soft); color: var(--wxl-text); font-weight: 600; }
.wxl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--wxl-accent);
}
.wxl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--wxl-text) 6%, transparent);
  color: var(--wxl-muted);
  font-family: var(--wxl-mono);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.wxl-header-actions { display: flex; align-items: center; gap: 7px; }
.wxl-book-select {
  height: 30px;
  max-width: 170px;
  min-width: 100px;
  padding: 0 24px 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-text);
  font-size: 10.5px;
}
.wxl-header-error { max-width: 150px; overflow: hidden; color: var(--wxl-warn); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.wxl-shelf-page, .wxl-logs-page { height: 100%; min-height: 0; overflow-y: auto; padding: 14px; background: var(--dsw-alias-bg-base); }
.wxl-feature {
  min-height: 230px;
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 260px;
  gap: 22px;
  align-items: center;
  padding: 22px 24px;
  border: .5px solid var(--wxl-line);
  border-radius: 13px;
  animation: wxl-feature-in .22s ease;
  background:
    radial-gradient(circle at 85% 12%, color-mix(in srgb, var(--wxl-accent) 10%, transparent), transparent 34%),
    linear-gradient(135deg, var(--wxl-cool), var(--wxl-card));
}
/* \u70B9\u4E66\u5361\u5C55\u5F00\u8BE6\u60C5\uFF08key \u6362\u4E66\u540D\u91CD\u6302\uFF09\u65F6\u7684\u5165\u573A\u52A8\u753B */
@keyframes wxl-feature-in {
  from { opacity: .4; transform: translateY(-5px); }
  to { opacity: 1; transform: none; }
}
.wxl-cover {
  --wxl-cover-tone: var(--dsw-alias-state-business-primary);
  position: relative;
  width: 138px;
  height: 196px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex: none;
  overflow: hidden;
  padding: 15px 13px 13px 17px;
  border: 1px solid color-mix(in srgb, var(--wxl-cover-tone) 32%, var(--wxl-line));
  border-radius: 5px 9px 9px 5px;
  background:
    linear-gradient(90deg, color-mix(in srgb, var(--wxl-cover-tone) 28%, transparent) 0 8px, transparent 8px),
    linear-gradient(150deg, color-mix(in srgb, var(--wxl-cover-tone) 9%, var(--wxl-panel)), color-mix(in srgb, var(--wxl-cover-tone) 17%, var(--wxl-panel)));
  box-shadow: var(--dsw-elevation-soft), inset 3px 0 0 color-mix(in srgb, var(--wxl-cover-tone) 24%, transparent);
  color: color-mix(in srgb, var(--wxl-cover-tone) 45%, var(--wxl-text));
}
.wxl-cover::before { content: ""; position: absolute; inset: 9px; border: .5px solid color-mix(in srgb, var(--wxl-cover-tone) 28%, var(--wxl-line)); border-radius: 4px 7px 7px 4px; pointer-events: none; }
.wxl-cover::after { content: ""; position: absolute; right: -32px; bottom: -24px; width: 120px; height: 120px; border: 1px solid color-mix(in srgb, var(--wxl-cover-tone) 20%, transparent); border-radius: 50%; }
.wxl-cover.is-small { width: 66px; height: 92px; padding: 9px 7px 7px 10px; border-radius: 4px 6px 6px 4px; }
.wxl-cover.is-small::before { inset: 5px; }
.wxl-cover-index { color: color-mix(in srgb, var(--wxl-cover-tone) 42%, var(--wxl-muted)); font-family: var(--wxl-mono); font-size: 8px; letter-spacing: .14em; }
.wxl-cover-title { position: relative; z-index: 1; color: inherit; font-family: var(--wxl-serif); font-size: 20px; font-weight: 700; line-height: 1.25; letter-spacing: -.04em; text-wrap: balance; }
.wxl-cover.is-small .wxl-cover-title { font-size: 11px; line-height: 1.35; }
.wxl-cover-foot { position: relative; z-index: 1; color: color-mix(in srgb, var(--wxl-cover-tone) 34%, var(--wxl-muted)); font-family: var(--wxl-mono); font-size: 8px; }
.wxl-feature-copy { min-width: 0; }
.wxl-feature-kicker { color: var(--wxl-accent); font-size: 9.5px; font-weight: 650; letter-spacing: .08em; }
.wxl-feature-copy h1 { margin: 10px 0 8px; color: var(--wxl-text); font-family: var(--wxl-serif); font-size: clamp(24px, 3vw, 38px); font-weight: 700; line-height: 1.2; letter-spacing: -.045em; text-wrap: balance; }
.wxl-feature-meta { display: flex; flex-wrap: wrap; gap: 5px 12px; color: var(--wxl-muted); font-size: 10px; }
.wxl-feature-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 18px; }
.wxl-feature-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.wxl-stat {
  min-width: 0;
  padding: 10px 11px;
  border: .5px solid var(--wxl-line);
  border-radius: 9px;
  background: color-mix(in srgb, var(--wxl-panel) 72%, transparent);
}
.wxl-stat:nth-child(2) { background: color-mix(in srgb, var(--wxl-mint) 58%, var(--wxl-card)); }
.wxl-stat:nth-child(3) { background: color-mix(in srgb, var(--wxl-warm) 52%, var(--wxl-card)); }
.wxl-stat:nth-child(4) { background: color-mix(in srgb, var(--wxl-accent-soft) 58%, var(--wxl-card)); }
.wxl-stat span { display: block; color: var(--wxl-muted); font-size: 9px; }
.wxl-stat strong { display: block; margin-top: 6px; color: var(--wxl-text); font-family: var(--wxl-mono); font-size: 18px; font-weight: 620; font-variant-numeric: tabular-nums; letter-spacing: -.04em; }
.wxl-library-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 20px; padding-top: 14px; border-top: .5px solid var(--wxl-line); }
.wxl-library-head h2 { margin: 0; font-size: 12px; font-weight: 660; }
.wxl-library-head .wxl-count { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-shelf-tools { display: flex; align-items: center; gap: 7px; margin-left: auto; }
.wxl-search { width: min(280px, 38vw); min-width: 170px; }
.wxl-select {
  height: 30px;
  min-width: 0;
  padding: 0 24px 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-text);
  font-size: 10.5px;
}
.wxl-book-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 8px; margin-top: 10px; }
.wxl-book-card {
  min-width: 0;
  display: grid;
  grid-template-columns: 66px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 11px;
  border: .5px solid var(--wxl-line);
  border-radius: 11px;
  background: color-mix(in srgb, var(--wxl-card) 82%, transparent);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.wxl-book-card:nth-child(4n+1) { background: color-mix(in srgb, var(--wxl-cool) 52%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+2) { background: color-mix(in srgb, var(--wxl-mint) 50%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+3) { background: color-mix(in srgb, var(--wxl-warm) 46%, var(--wxl-card)); }
.wxl-book-card:nth-child(4n+4) { background: color-mix(in srgb, var(--wxl-accent-soft) 50%, var(--wxl-card)); }
.wxl-book-card:hover { border-color: color-mix(in srgb, var(--wxl-accent) 34%, var(--wxl-line)); transform: translateY(-1px); }
.wxl-book-card.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 40%, var(--wxl-line)); box-shadow: inset 2px 0 0 var(--wxl-accent); }
.wxl-book-copy { min-width: 0; }
.wxl-book-title { overflow: hidden; color: var(--wxl-text); font-family: var(--wxl-serif); font-size: 15px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.wxl-book-meta { display: flex; flex-wrap: wrap; gap: 3px 8px; margin-top: 5px; color: var(--wxl-muted); font-size: 9px; }
.wxl-book-note { display: -webkit-box; margin-top: 6px; overflow: hidden; color: var(--wxl-secondary); font-size: 10px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.wxl-empty {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--wxl-secondary);
  text-align: center;
}
.wxl-empty-icon { width: 38px; height: 38px; display: grid; place-items: center; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-empty strong { color: var(--wxl-text); font-size: 13px; }
.wxl-empty p { max-width: 420px; margin: 0; font-size: 11px; line-height: 1.7; }
.wxl-skeleton { padding: 10px; }
.wxl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--wxl-text) 5%, transparent), color-mix(in srgb, var(--wxl-text) 10%, transparent), color-mix(in srgb, var(--wxl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: wxl-shimmer 1.25s ease-in-out infinite;
}
.wxl-spin { animation: wxl-spin .9s linear infinite; }
@keyframes wxl-shimmer { to { background-position: -120% 0; } }
@keyframes wxl-spin { to { transform: rotate(360deg); } }
.wxl-read-workspace {
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 276px minmax(0, 1fr) 226px;
  grid-template-areas: "toc reader info";
  overflow: hidden;
  background: var(--wxl-read-bg, var(--dsw-alias-bg-base));
}
.wxl-read-workspace.is-toc-collapsed { grid-template-columns: 0 minmax(0, 1fr) 226px; }
.wxl-read-workspace.is-info-collapsed { grid-template-columns: 276px minmax(0, 1fr) 0; }
.wxl-read-workspace.is-toc-collapsed.is-info-collapsed,
.wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr) 0; }
.wxl-read-workspace.is-toc-collapsed > .wxl-chapter-rail,
.wxl-read-workspace.is-info-collapsed > .wxl-read-aside,
.wxl-read-workspace.is-focus > .wxl-chapter-rail,
.wxl-read-workspace.is-focus > .wxl-read-aside { visibility: hidden; pointer-events: none; }
.wxl-read-workspace[data-reading-surface="paper"] {
  --wxl-read-bg: color-mix(in srgb, var(--dsw-alias-bg-base) 93%, var(--wxl-warn) 7%);
  --wxl-paper-bg: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--wxl-warn) 8%);
  --wxl-read-rail: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, var(--wxl-warn) 10%);
}
.wxl-read-workspace[data-reading-surface="mist"] {
  --wxl-read-bg: color-mix(in srgb, var(--dsw-alias-bg-base) 92%, var(--wxl-accent) 8%);
  --wxl-paper-bg: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, var(--wxl-accent) 10%);
  --wxl-read-rail: color-mix(in srgb, var(--dsw-alias-bg-base) 89%, var(--wxl-accent) 11%);
}
.wxl-read-workspace[data-reading-surface="night"] {
  color-scheme: dark;
  --wxl-read-bg: Canvas;
  --wxl-paper-bg: color-mix(in srgb, Canvas 92%, CanvasText 8%);
  --wxl-read-text: CanvasText;
  --wxl-read-rail: color-mix(in srgb, Canvas 88%, CanvasText 12%);
  --wxl-text: CanvasText;
  --wxl-secondary: color-mix(in srgb, CanvasText 82%, Canvas);
  --wxl-muted: color-mix(in srgb, CanvasText 62%, Canvas);
  --wxl-line: color-mix(in srgb, CanvasText 20%, Canvas);
  --wxl-line-strong: color-mix(in srgb, CanvasText 32%, Canvas);
  --wxl-panel: color-mix(in srgb, Canvas 92%, CanvasText 8%);
  --wxl-panel-2: color-mix(in srgb, Canvas 86%, CanvasText 14%);
  --wxl-card: color-mix(in srgb, Canvas 89%, CanvasText 11%);
  --wxl-cool: color-mix(in srgb, Canvas 94%, Highlight 6%);
  --wxl-warm: color-mix(in srgb, Canvas 94%, CanvasText 6%);
  --wxl-accent-soft: color-mix(in srgb, var(--wxl-accent) 18%, transparent);
}
.wxl-chapter-rail, .wxl-reader, .wxl-read-aside, .wxl-list-pane, .wxl-detail-pane, .wxl-doc-pane {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.wxl-read-workspace > .wxl-chapter-rail { grid-area: toc; }
.wxl-read-workspace > .wxl-reader { grid-area: reader; }
.wxl-read-workspace > .wxl-read-aside { grid-area: info; }
.wxl-chapter-rail, .wxl-list-pane {
  border-right: .5px solid var(--wxl-line);
  background: linear-gradient(180deg, var(--wxl-cool), color-mix(in srgb, var(--wxl-panel) 72%, var(--dsw-alias-bg-base)));
}
.wxl-read-workspace > .wxl-chapter-rail { background: var(--wxl-read-rail, var(--wxl-cool)); }
.wxl-reader { background: var(--wxl-read-bg, var(--dsw-alias-bg-base)); }
.wxl-read-aside { border-left: .5px solid var(--wxl-line); background: linear-gradient(180deg, var(--wxl-warm), color-mix(in srgb, var(--wxl-panel) 76%, var(--dsw-alias-bg-base))); }
.wxl-read-workspace > .wxl-read-aside { background: var(--wxl-read-rail, var(--wxl-warm)); }
.wxl-pane-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border-bottom: .5px solid var(--wxl-line);
  background: color-mix(in srgb, var(--wxl-cool) 58%, var(--wxl-panel));
}
.wxl-pane-title { min-width: 0; flex: 1 1 auto; overflow: hidden; font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.wxl-count { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.wxl-tools { padding: 7px 8px; border-bottom: .5px solid var(--wxl-line); }
.wxl-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; }
.wxl-chapter-list, .wxl-doc-list, .wxl-character-list { padding: 5px 6px 14px; }
.wxl-list-button {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  border: .5px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.wxl-list-button + .wxl-list-button { margin-top: 2px; }
.wxl-list-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.wxl-list-button.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 28%, var(--wxl-line)); background: var(--wxl-accent-soft); box-shadow: inset 2px 0 0 var(--wxl-accent); }
.wxl-list-index { width: 22px; flex: none; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-list-copy { min-width: 0; flex: 1 1 auto; }
.wxl-list-title { overflow: hidden; color: var(--wxl-text); font-size: 11.5px; font-weight: 600; line-height: 1.45; text-overflow: ellipsis; white-space: nowrap; }
.wxl-list-meta { display: flex; flex-wrap: wrap; gap: 3px 7px; margin-top: 3px; color: var(--wxl-muted); font-size: 9px; }
.wxl-list-excerpt { display: -webkit-box; margin-top: 4px; overflow: hidden; color: var(--wxl-secondary); font-size: 9.5px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.wxl-reader-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--wxl-line);
  background: color-mix(in srgb, var(--wxl-warm) 58%, var(--wxl-panel));
}
.wxl-read-workspace > .wxl-reader > .wxl-reader-head { background: color-mix(in srgb, var(--wxl-read-rail, var(--wxl-warm)) 72%, var(--wxl-panel)); }
.wxl-reader-head-copy { min-width: 0; flex: 1 1 auto; }
.wxl-reader-head-copy strong { display: block; overflow: hidden; font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-reader-head-copy span { display: block; margin-top: 1px; color: var(--wxl-muted); font-size: 9px; }
.wxl-reader-tool {
  min-width: 28px;
  height: 27px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 0 6px;
  border: .5px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--wxl-secondary);
  font-family: var(--wxl-mono);
  font-size: 8.5px;
  cursor: pointer;
}
.wxl-reader-tool:hover { border-color: var(--wxl-line); background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-reader-tool.is-active { border-color: color-mix(in srgb, var(--wxl-accent) 28%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-reader-tool:disabled { opacity: .38; cursor: default; }
.wxl-reader-aa { font-family: var(--wxl-serif); font-size: 11px; }
.wxl-read-settings { position: relative; flex: none; }
.wxl-read-settings-panel {
  position: absolute;
  z-index: 35;
  top: calc(100% + 7px);
  right: 0;
  width: min(292px, calc(100vw - 24px));
  padding: 11px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 11px;
  background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-2));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 16px 44px color-mix(in srgb, var(--wxl-text) 18%, transparent);
}
.wxl-read-settings-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
.wxl-read-settings-title strong { font-size: 11.5px; }
.wxl-read-settings-title span { color: var(--wxl-muted); font-size: 8.5px; }
.wxl-read-setting-row { display: grid; grid-template-columns: 42px minmax(0, 1fr) auto; align-items: center; gap: 7px; margin-top: 8px; color: var(--wxl-secondary); font-size: 9.5px; }
.wxl-read-setting-row > select { grid-column: 2 / -1; }
.wxl-read-settings-panel .wxl-select { background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 82%, var(--wxl-panel)); color: var(--wxl-read-text, var(--wxl-text)); }
.wxl-read-setting-row > input[type="range"] { grid-column: 2 / -1; width: 100%; accent-color: var(--wxl-accent); }
.wxl-read-setting-row output { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 8.5px; }
.wxl-read-surfaces { grid-column: 2 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.wxl-read-surface {
  min-width: 0;
  height: 30px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
  border: .5px solid var(--wxl-line);
  border-radius: 7px;
  background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 82%, var(--wxl-panel));
  color: var(--wxl-secondary);
  font-size: 8.5px;
  cursor: pointer;
}
.wxl-read-surface > span { width: 12px; height: 12px; flex: none; border: .5px solid var(--wxl-line-strong); border-radius: 3px; background: var(--wxl-card); }
.wxl-read-surface.is-paper > span { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 90%, var(--wxl-warn) 10%); }
.wxl-read-surface.is-mist > span { background: color-mix(in srgb, var(--dsw-alias-bg-base) 88%, var(--wxl-accent) 12%); }
.wxl-read-surface.is-night > span { color-scheme: dark; background: Canvas; }
.wxl-read-surface[aria-checked="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 45%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-read-settings-hint { margin: 10px 0 0; color: var(--wxl-muted); font-size: 8.5px; line-height: 1.55; }
.wxl-read-progress { height: 2px; flex: none; overflow: hidden; background: var(--wxl-line); }
.wxl-read-progress > span { display: block; height: 100%; background: var(--wxl-accent); transition: width 120ms linear; }
.wxl-font-button { min-width: 28px; height: 27px; padding: 0 7px; border: .5px solid var(--wxl-line-strong); border-radius: 7px; background: var(--dsw-alias-bg-base); color: var(--wxl-secondary); font-size: 10px; cursor: pointer; }
.wxl-font-button:hover { color: var(--wxl-text); background: var(--dsw-alias-interactive-bg-hover); }
.wxl-reader-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; }
.wxl-paper {
  width: min(calc(100% - 40px), var(--wxl-reading-width, 1180px));
  min-height: calc(100% - 34px);
  margin: 17px auto 28px;
  padding: clamp(28px, 4vw, 54px) clamp(24px, 5vw, 66px) 48px;
  border: .5px solid color-mix(in srgb, var(--wxl-line) 72%, transparent);
  border-radius: 6px;
  background: var(--wxl-paper-bg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, var(--dsw-alias-bg-base)));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 10px 36px color-mix(in srgb, var(--wxl-text) 5%, transparent);
}
.wxl-reader .wxl-paper > :not(.wxl-prose) { width: 100%; margin-right: auto; margin-left: auto; }
.wxl-paper-kicker { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--wxl-muted); font-size: 9.5px; }
.wxl-paper h1 {
  margin: 12px 0 18px;
  color: var(--wxl-text);
  font-family: var(--wxl-serif);
  font-size: clamp(25px, 3vw, 36px);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -.035em;
  text-wrap: balance;
}
.wxl-chapter-images {
  margin: -4px 0 20px;
  padding: 12px 14px 10px;
  border: 1px solid var(--wxl-line);
  border-radius: 12px;
  background: var(--wxl-panel);
}
.wxl-chapter-images[hidden] { display: none; }
.wxl-chapter-images-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
}
.wxl-chapter-images-head strong { color: var(--wxl-text); font-size: 13px; }
.wxl-chapter-images-head em { font-style: normal; color: var(--wxl-muted); }
.wxl-chapter-images .gil-strip-item { width: 132px; }
.wxl-chapter-images .gil-strip-item img { height: 92px; }
.wxl-prose {
  width: 100%;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-reading-font, var(--wxl-serif));
  font-size: var(--wxl-reader-size, 17px);
  line-height: var(--wxl-reader-leading, 1.95);
  letter-spacing: .01em;
}
.wxl-prose p { margin: 0 0 1.1em; white-space: pre-wrap; }
.wxl-prose h2, .wxl-prose h3, .wxl-prose h4 { margin: 1.7em 0 .7em; font-weight: 700; line-height: 1.4; }
.wxl-prose h2 { font-size: 1.2em; }
.wxl-prose h3 { font-size: 1.1em; }
.wxl-prose h4 { font-size: 1em; }
.wxl-prose ul, .wxl-prose ol { margin: 0 0 1.1em; padding-left: 1.7em; }
.wxl-prose strong { font-weight: 700; }
.wxl-prose > :first-child { margin-top: 0; }
.wxl-prose > :last-child { margin-bottom: 0; }
.wxl-prose > [class*="_markdown"] { color: inherit; font-family: inherit; font-size: inherit; line-height: inherit; }
.wxl-prose table {
  width: 100%;
  display: table !important;
  table-layout: auto;
  margin: 0 0 1.2em;
  border: .5px solid var(--wxl-line-strong);
  border-collapse: separate;
  border-spacing: 0;
  border-radius: 8px;
  font-family: inherit;
  font-size: .88em;
  line-height: 1.55;
  white-space: normal;
}
.wxl-document-reader .wxl-prose > div > table { width: 100% !important; display: table !important; }
.wxl-prose thead { background: color-mix(in srgb, var(--wxl-cool) 64%, var(--wxl-panel-2)); }
.wxl-prose th, .wxl-prose td { min-width: 92px; padding: 7px 9px; border-right: .5px solid var(--wxl-line); border-bottom: .5px solid var(--wxl-line); text-align: left; vertical-align: top; }
.wxl-prose th { color: var(--wxl-text); font-weight: 650; }
.wxl-prose tr:last-child td { border-bottom: 0; }
.wxl-prose th:last-child, .wxl-prose td:last-child { border-right: 0; }
.wxl-prose tbody tr:nth-child(even) { background: color-mix(in srgb, var(--wxl-accent) 2.5%, transparent); }
.wxl-prose blockquote {
  margin: 0 0 1.1em;
  padding: 8px 12px;
  border-left: 2px solid color-mix(in srgb, var(--wxl-accent) 54%, var(--wxl-line));
  border-radius: 0 7px 7px 0;
  background: var(--wxl-accent-soft);
  color: var(--wxl-secondary);
}
.wxl-prose blockquote > :last-child { margin-bottom: 0; }
.wxl-prose code {
  padding: 1px 4px;
  border: .5px solid var(--wxl-line);
  border-radius: 4px;
  background: color-mix(in srgb, var(--wxl-text) 5%, transparent);
  font-family: var(--wxl-mono);
  font-size: .88em;
}
.wxl-prose pre { margin: 0 0 1.1em; padding: 10px 12px; overflow-x: auto; border: .5px solid var(--wxl-line); border-radius: 8px; background: color-mix(in srgb, var(--wxl-text) 5%, var(--dsw-alias-bg-base)); }
.wxl-prose pre code { padding: 0; border: 0; background: transparent; font-size: .86em; }
.wxl-prose a { color: var(--wxl-accent); text-decoration: underline; text-underline-offset: 2px; }
.wxl-prose hr { margin: 1.5em 0; border: 0; border-top: .5px solid var(--wxl-line-strong); }
.wxl-reader-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 30px; padding-top: 14px; border-top: .5px solid var(--wxl-line); }
.wxl-read-nav { max-width: 48%; overflow: hidden; padding: 0; border: 0; background: transparent; color: var(--wxl-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.wxl-read-nav:last-child { text-align: right; }
.wxl-read-nav:hover { color: var(--wxl-accent); }
.wxl-read-nav:disabled { opacity: .5; cursor: default; }
.wxl-aside-body { min-height: 0; overflow-y: auto; padding: 10px; }
.wxl-aside-card { padding: 11px; border: .5px solid var(--wxl-line); border-radius: 9px; background: var(--wxl-card); }
.wxl-aside-card + .wxl-aside-card { margin-top: 8px; }
.wxl-aside-card h3 { margin: 0 0 8px; font-size: 10.5px; font-weight: 650; }
.wxl-aside-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: .5px solid var(--wxl-line); color: var(--wxl-muted); font-size: 9.5px; }
.wxl-aside-row:last-child { border-bottom: 0; }
.wxl-aside-row strong { color: var(--wxl-text); font-family: var(--wxl-mono); font-size: 10px; font-weight: 600; }
.wxl-aside-note { margin: 0; color: var(--wxl-muted); font-size: 9.5px; line-height: 1.6; }
.wxl-read-outline { display: flex; flex-direction: column; gap: 3px; }
.wxl-read-outline button {
  min-width: 0;
  overflow: hidden;
  padding: 5px 7px 5px calc(7px + var(--wxl-outline-level, 0) * 8px);
  border: .5px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--wxl-secondary);
  font-size: 9.5px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.wxl-read-outline button:hover { border-color: var(--wxl-line); background: var(--wxl-accent-soft); color: var(--wxl-text); }
.wxl-character-workspace { height: 100%; min-height: 0; display: grid; grid-template-columns: 308px minmax(0, 1fr); overflow: hidden; }
.wxl-detail-pane { position: relative; background: linear-gradient(180deg, var(--wxl-warm), var(--dsw-alias-bg-base) 230px); }
.wxl-character-detail, .wxl-document-reader { min-height: 0; overflow-y: auto; padding: 18px clamp(18px, 3vw, 38px) 32px; }
.wxl-character-hero { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 22px; align-items: start; }
.wxl-portrait-stack { width: 180px; min-width: 0; }
.wxl-portrait {
  width: 180px;
  height: 230px;
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 12px;
  background:
    radial-gradient(circle at 30% 20%, var(--wxl-accent-soft), transparent 45%),
    linear-gradient(145deg, var(--wxl-card), var(--wxl-panel));
  color: var(--wxl-accent);
  font-family: var(--wxl-serif);
  font-size: 45px;
}
.wxl-portrait img { width: 100%; height: 100%; object-fit: cover; }
.wxl-portrait.is-generating img { opacity: .42; filter: saturate(.7); }
.wxl-portrait::after {
  content: "";
  position: absolute;
  inset: 0;
  border: .5px solid color-mix(in srgb, var(--wxl-text) 7%, transparent);
  border-radius: inherit;
  pointer-events: none;
}
.wxl-portrait-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  background:
    linear-gradient(110deg, transparent 26%, color-mix(in srgb, var(--wxl-accent) 12%, transparent) 45%, transparent 64%),
    color-mix(in srgb, var(--dsw-alias-bg-base) 44%, transparent);
  background-size: 240% 100%, auto;
  color: var(--wxl-accent);
  font-family: var(--wxl-mono);
  font-size: 9px;
  animation: wxl-shimmer 1.6s ease-in-out infinite;
}
.wxl-portrait-tools { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.wxl-portrait-button {
  min-width: 0;
  height: 27px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 8px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-secondary);
  font-size: 9.5px;
  cursor: pointer;
}
.wxl-portrait-button.is-primary {
  border-color: color-mix(in srgb, var(--wxl-accent) 32%, var(--wxl-line));
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
  font-weight: 600;
}
.wxl-portrait-button:hover:not(:disabled) { border-color: color-mix(in srgb, var(--wxl-accent) 45%, var(--wxl-line)); color: var(--wxl-text); }
.wxl-portrait-button:active:not(:disabled) { transform: translateY(1px); }
.wxl-portrait-button:disabled { opacity: .52; cursor: default; }
.wxl-portrait-note, .wxl-portrait-error {
  margin-top: 5px;
  color: var(--wxl-muted);
  font-size: 8.5px;
  line-height: 1.45;
}
.wxl-portrait-error { color: var(--wxl-danger); }
.wxl-relationship-trigger {
  height: 28px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 11px;
  padding: 0 9px;
  border: .5px solid color-mix(in srgb, var(--wxl-accent) 30%, var(--wxl-line));
  border-radius: 7px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-accent);
  font-size: 9.5px;
  font-weight: 600;
  cursor: pointer;
}
.wxl-relationship-trigger:hover { border-color: color-mix(in srgb, var(--wxl-accent) 48%, var(--wxl-line)); background: color-mix(in srgb, var(--wxl-accent) 14%, var(--dsw-alias-bg-base)); }
.wxl-relationship-trigger:active { transform: translateY(1px); }
.wxl-relationship-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
  display: grid;
  place-items: center;
  padding: clamp(16px, 3vh, 34px) clamp(18px, 3vw, 42px);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, transparent);
  backdrop-filter: blur(3px);
}
.wxl-relationship-sheet {
  width: min(980px, 100%);
  height: min(680px, calc(100dvh - 36px));
  min-height: 360px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 13px;
  background: var(--dsw-alias-bg-base);
  box-shadow: 0 22px 70px color-mix(in srgb, var(--wxl-text) 18%, transparent);
}
.wxl-relationship-head {
  min-height: 48px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 12px;
  border-bottom: .5px solid var(--wxl-line);
  background:
    radial-gradient(circle at 10% -70%, color-mix(in srgb, var(--wxl-accent) 16%, transparent), transparent 42%),
    color-mix(in srgb, var(--wxl-cool) 58%, var(--wxl-panel));
}
.wxl-relationship-head-copy { min-width: 0; flex: 1 1 auto; }
.wxl-relationship-head-copy strong { display: block; font-size: 12px; }
.wxl-relationship-head-copy span { display: block; margin-top: 2px; color: var(--wxl-muted); font-size: 9px; }
.wxl-relationship-close {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--wxl-secondary);
  cursor: pointer;
}
.wxl-relationship-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--wxl-text); }
.wxl-relationship-body { min-height: 0; flex: 1 1 auto; display: grid; grid-template-columns: minmax(0, 1fr) 262px; }
.wxl-relationship-canvas {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--wxl-accent) 7%, transparent), transparent 44%),
    radial-gradient(circle, color-mix(in srgb, var(--wxl-text) 8%, transparent) .7px, transparent .8px);
  background-size: auto, 17px 17px;
}
.wxl-relationship-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.wxl-relationship-edge { stroke: color-mix(in srgb, var(--wxl-accent) 46%, var(--wxl-line)); stroke-width: 1.25; vector-effect: non-scaling-stroke; }
.wxl-relationship-edge.is-secondary { stroke: color-mix(in srgb, var(--wxl-text) 20%, transparent); stroke-dasharray: 4 5; stroke-width: 1; }
.wxl-relationship-node {
  position: absolute;
  width: 124px;
  min-height: 45px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 7px 8px;
  transform: translate(-50%, -50%);
  border: .5px solid var(--wxl-line-strong);
  border-radius: 10px;
  background: color-mix(in srgb, var(--wxl-card) 92%, var(--dsw-alias-bg-base));
  color: var(--wxl-text);
  text-align: center;
  cursor: pointer;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--wxl-text) 7%, transparent);
}
.wxl-relationship-node:hover { border-color: color-mix(in srgb, var(--wxl-accent) 52%, var(--wxl-line)); transform: translate(-50%, calc(-50% - 1px)); }
.wxl-relationship-node.is-center {
  width: 148px;
  min-height: 58px;
  border-color: color-mix(in srgb, var(--wxl-accent) 48%, var(--wxl-line));
  background: linear-gradient(145deg, var(--wxl-accent-soft), color-mix(in srgb, var(--wxl-accent) 4%, var(--dsw-alias-bg-base)));
  box-shadow: 0 9px 26px color-mix(in srgb, var(--wxl-accent) 14%, transparent);
}
.wxl-relationship-node.is-dense { width: 96px; min-height: 40px; padding: 5px 6px; }
.wxl-relationship-node-name { max-width: 100%; overflow: hidden; font-size: 10.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-node.is-dense .wxl-relationship-node-name { font-size: 9px; }
.wxl-relationship-node.is-center .wxl-relationship-node-name { font-family: var(--wxl-serif); font-size: 15px; }
.wxl-relationship-node-meta { max-width: 100%; overflow: hidden; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-node.is-dense .wxl-relationship-node-meta { font-size: 7.5px; }
.wxl-relationship-inspector { min-width: 0; min-height: 0; overflow-y: auto; padding: 10px; border-left: .5px solid var(--wxl-line); background: color-mix(in srgb, var(--wxl-panel) 72%, var(--dsw-alias-bg-base)); }
.wxl-relationship-inspector h3 { margin: 0 0 7px; color: var(--wxl-muted); font-size: 9px; font-weight: 600; letter-spacing: .05em; }
.wxl-relationship-inspector h3:not(:first-child) { margin-top: 13px; }
.wxl-relationship-list { display: flex; flex-direction: column; gap: 5px; }
.wxl-relationship-item {
  width: 100%;
  min-width: 0;
  padding: 8px;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--wxl-card);
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.wxl-relationship-item:hover { border-color: color-mix(in srgb, var(--wxl-accent) 34%, var(--wxl-line)); background: var(--wxl-accent-soft); }
.wxl-relationship-item strong { display: block; overflow: hidden; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-relationship-item span { display: -webkit-box; margin-top: 4px; overflow: hidden; color: var(--wxl-muted); font-size: 8.5px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.wxl-relationship-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 24px;
  color: var(--wxl-secondary);
  text-align: center;
}
.wxl-relationship-empty strong { color: var(--wxl-text); font-size: 12px; }
.wxl-relationship-empty p { max-width: 330px; margin: 0; font-size: 10px; line-height: 1.6; }
.wxl-relationship-caption {
  position: absolute;
  top: 9px;
  left: 10px;
  padding: 4px 6px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent);
  color: var(--wxl-muted);
  font-family: var(--wxl-mono);
  font-size: 8px;
}
.wxl-character-main h1 { margin: 3px 0 8px; font-family: var(--wxl-serif); font-size: clamp(25px, 3vw, 38px); line-height: 1.2; letter-spacing: -.035em; }
.wxl-tag-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
.wxl-tag { display: inline-flex; min-height: 19px; align-items: center; padding: 0 6px; border-radius: 5px; background: var(--wxl-accent-soft); color: var(--wxl-accent); font-size: 9px; }
.wxl-tag.neutral { background: color-mix(in srgb, var(--wxl-text) 6%, transparent); color: var(--wxl-secondary); }
.wxl-summary { margin: 14px 0 0; color: var(--wxl-secondary); font-size: 11px; line-height: 1.7; }
.wxl-character-sections { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 18px; }
.wxl-character-section { min-width: 0; padding: 12px; border: .5px solid var(--wxl-line); border-radius: 9px; background: var(--wxl-card); }
.wxl-character-section:nth-child(3n+1) { background: color-mix(in srgb, var(--wxl-cool) 52%, var(--wxl-card)); }
.wxl-character-section:nth-child(3n+2) { background: color-mix(in srgb, var(--wxl-mint) 48%, var(--wxl-card)); }
.wxl-character-section:nth-child(3n+3) { background: color-mix(in srgb, var(--wxl-warm) 46%, var(--wxl-card)); }
.wxl-character-section h2 { margin: 0 0 7px; font-size: 10.5px; font-weight: 650; }
.wxl-character-section p { margin: 0; color: var(--wxl-secondary); font-size: 10px; line-height: 1.65; white-space: pre-wrap; }
.wxl-character-section-copy { position: relative; max-height: 8.4em; overflow: hidden; }
.wxl-character-section-copy.is-expanded { max-height: none; }
.wxl-character-section-copy p + p { margin-top: 4px; }
.wxl-character-section-toggle { margin-top: 7px; padding: 0; border: 0; background: transparent; color: var(--wxl-accent); font-size: 9.5px; cursor: pointer; }
.wxl-character-section-toggle:hover { text-decoration: underline; text-underline-offset: 2px; }
.wxl-readonly {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 15px;
  padding: 9px 10px;
  border: .5px solid var(--wxl-line);
  border-radius: 8px;
  background: var(--wxl-accent-soft);
  color: var(--wxl-secondary);
  font-size: 9.5px;
  line-height: 1.55;
}
.wxl-mode-tabs { display: flex; gap: 3px; padding: 7px 8px; border-bottom: .5px solid var(--wxl-line); }
.wxl-mode-tab { height: 28px; padding: 0 9px; border: .5px solid transparent; border-radius: 7px; background: transparent; color: var(--wxl-muted); font-size: 10px; cursor: pointer; }
.wxl-mode-tab[aria-selected="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 30%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); font-weight: 600; }
.wxl-settings-workspace, .wxl-bookchar-workspace { height: 100%; min-height: 0; display: grid; grid-template-columns: 286px minmax(0, 1fr); overflow: hidden; }
.wxl-document-reader .wxl-paper { width: 100%; min-height: 0; margin: 0; padding: 4px 0 24px; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.wxl-document-reader .wxl-paper h1 { font-size: clamp(24px, 3vw, 34px); }
.wxl-document-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--wxl-muted); font-size: 9.5px; }
.wxl-logs-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.wxl-log-metric { padding: 12px; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-card); }
.wxl-log-metric:nth-child(2) { background: color-mix(in srgb, var(--wxl-mint) 52%, var(--wxl-card)); }
.wxl-log-metric:nth-child(3) { background: color-mix(in srgb, var(--wxl-warm) 48%, var(--wxl-card)); }
.wxl-log-metric span { color: var(--wxl-muted); font-size: 9px; }
.wxl-log-metric strong { display: block; margin-top: 6px; font-family: var(--wxl-mono); font-size: 22px; font-weight: 620; letter-spacing: -.04em; }
.wxl-log-panel { margin-top: 10px; padding: 12px; border: .5px solid var(--wxl-line); border-radius: 10px; background: var(--wxl-card); }
.wxl-log-tools { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 9px; }
.wxl-log-table-wrap { overflow-x: auto; border: .5px solid var(--wxl-line); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.wxl-log-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 10px; }
.wxl-log-table th { height: 31px; padding: 5px 8px; border-bottom: .5px solid var(--wxl-line-strong); background: color-mix(in srgb, var(--wxl-cool) 66%, var(--wxl-panel-2)); color: var(--wxl-muted); font-size: 9px; font-weight: 550; text-align: left; white-space: nowrap; }
.wxl-log-table td { height: 34px; padding: 6px 8px; border-bottom: .5px solid var(--wxl-line); color: var(--wxl-secondary); }
.wxl-log-table tr:nth-child(odd) { background: color-mix(in srgb, var(--wxl-accent) 2.2%, transparent); }
.wxl-log-table tr:nth-child(even) { background: color-mix(in srgb, var(--wxl-ok) 2.2%, transparent); }
.wxl-log-table tr:hover { background: var(--wxl-accent-soft); }
.wxl-code { color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 9px; }
.wxl-error { margin-top: 10px; color: var(--wxl-danger); font-size: 10.5px; line-height: 1.55; }
.wxl-notice { position: absolute; z-index: 30; right: 16px; bottom: 16px; max-width: 360px; padding: 8px 11px; border: .5px solid var(--wxl-line-strong); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-panel); color: var(--wxl-text); font-size: 11px; }
.wxl-root :is(.wxl-book-card, .wxl-list-button, .wxl-tab, .wxl-mode-tab, .wxl-read-nav):active { transform: translateY(1px); }
@container gaea-wenxue-library (max-width: 1080px) {
  .wxl-live { display: none; }
  .wxl-feature { grid-template-columns: 132px minmax(0, 1fr) 230px; gap: 18px; }
  .wxl-feature .wxl-cover { width: 122px; height: 174px; }
  .wxl-read-workspace { grid-template-columns: 250px minmax(0, 1fr); grid-template-areas: "toc reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr); }
  .wxl-read-aside { display: none; }
}
@container gaea-wenxue-library (max-width: 860px) {
  .wxl-header { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "brand actions" "tabs tabs"; gap: 7px 10px; padding: 7px 10px; }
  .wxl-brand { grid-area: brand; }
  .wxl-tabs { grid-area: tabs; width: 100%; }
  .wxl-header-actions { grid-area: actions; }
  .wxl-feature { grid-template-columns: 112px minmax(0, 1fr); align-items: start; }
  .wxl-feature .wxl-cover { width: 104px; height: 150px; }
  .wxl-feature-stats { grid-column: 1 / -1; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .wxl-book-select { max-width: 130px; }
  .wxl-read-workspace { grid-template-columns: 220px minmax(0, 1fr); grid-template-areas: "toc reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 0 minmax(0, 1fr); }
  .wxl-character-workspace, .wxl-settings-workspace, .wxl-bookchar-workspace { grid-template-columns: 250px minmax(0, 1fr); }
  .wxl-character-hero { grid-template-columns: 140px minmax(0, 1fr); }
  .wxl-portrait-stack { width: 140px; }
  .wxl-portrait { width: 140px; height: 190px; font-size: 36px; }
  .wxl-relationship-body { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) 176px; }
  .wxl-relationship-inspector { border-top: .5px solid var(--wxl-line); border-left: 0; }
}
@container gaea-wenxue-library (max-width: 650px) {
  .wxl-title { font-size: 14px; }
  .wxl-tab { padding: 0 8px; font-size: 10.5px; }
  .wxl-tab svg { display: none; }
  .wxl-book-select { max-width: 108px; }
  .wxl-shelf-page, .wxl-logs-page { padding: 10px; }
  .wxl-feature { grid-template-columns: 92px minmax(0, 1fr); padding: 16px; }
  .wxl-feature .wxl-cover { width: 86px; height: 124px; }
  .wxl-feature-stats { grid-template-columns: 1fr 1fr; }
  .wxl-shelf-tools { width: 100%; margin-left: 0; }
  .wxl-search { width: 100%; flex: 1 1 100%; }
  .wxl-book-grid { grid-template-columns: 1fr; }
  .wxl-read-workspace, .wxl-character-workspace, .wxl-settings-workspace, .wxl-bookchar-workspace { grid-template-columns: 1fr; grid-template-rows: minmax(160px, 32%) minmax(0, 1fr); }
  .wxl-read-workspace { grid-template-areas: "toc" "reader"; }
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr); grid-template-areas: "reader"; }
  .wxl-chapter-rail, .wxl-list-pane { border-right: 0; border-bottom: .5px solid var(--wxl-line); }
  .wxl-paper { width: calc(100% - 20px); padding: 28px 20px 36px; }
  .wxl-character-hero { grid-template-columns: 1fr; }
  .wxl-character-sections { grid-template-columns: 1fr; }
  .wxl-relationship-overlay { padding: 6px; }
  .wxl-relationship-sheet { height: calc(100% - 2px); min-height: 320px; }
  .wxl-relationship-node { width: 100px; font-size: 9px; }
  .wxl-relationship-node.is-center { width: 124px; }
  .wxl-logs-summary { grid-template-columns: 1fr; }
}
/* \u624B\u673A\u6863\uFF08\u5BB9\u5668 \u2264700px\uFF0C2026-12-19 \u771F\u673A\uFF09\uFF1A\u5934\u90E8\u6539\u4E09\u884C\u7F51\u683C\u2014\u2014brand/tabs/actions \u5404\u5360\u4E00\u884C\u3002
   860 \u6863\u7684\u4E24\u884C\u7F51\u683C\u5728 ~390px \u4E0B actions\uFF08\u7EA6 360px\uFF09\u628A brand \u5217\u538B\u6210 0 \u5BBD\uFF0C\u6807\u9898
   white-space:nowrap \u6EA2\u51FA\u96F6\u5BBD\u683C\u76F4\u63A5\u753B\u5230\u52A8\u4F5C\u94AE\u4E0A\uFF08\u771F\u673A\u622A\u56FE\u7684\u53E0\u5B57\u6839\u56E0\uFF09\u3002 */
@container gaea-wenxue-library (max-width: 700px) {
  /* \u5934\u90E8\u4E24\u884C\uFF1Abrand \u4E0E\u9875\u7B7E\u540C\u884C\uFF08\u9875\u7B7E\u5BB9\u5668\u53EF\u6A2A\u6ED1\u3001\u4E0D\u4F1A\u628A brand \u538B\u6210 0 \u5BBD\uFF09\uFF0C\u52A8\u4F5C\u94AE\u4E00\u884C\uFF1B
     \u9875\u7B7E\u4E0E\u52A8\u4F5C\u94AE\u52A0\u9AD8\u5230 40px\uFF08\u624B\u673A\u6863\u89E6\u63A7\uFF0C2026-12-19 \u624B\u673A\u6A21\u5F0F\uFF09 */
  .wxl-header { grid-template-columns: auto minmax(0, 1fr); grid-template-areas: "brand tabs" "actions actions"; gap: 6px 10px; padding: 6px 10px 8px; align-items: center; }
  .wxl-tabs { overflow-x: auto; scrollbar-width: none; }
  .wxl-tab { min-height: 40px; }
  .wxl-title { overflow: hidden; text-overflow: ellipsis; }
  .wxl-header-actions { flex-wrap: wrap; gap: 6px 7px; }
  .wxl-header-actions > * { flex: none; }
  .wxl-header-actions button, .wxl-header-actions select { min-height: 40px; }
  /* \u52A8\u4F5C\u884C\u653E\u5F97\u4E0B\u56DB\u4E2A\u63A7\u4EF6\uFF1A\u5237\u65B0\u94AE\u53EA\u7559\u56FE\u6807\uFF0C\u5F53\u524D\u4F5C\u54C1\u4E0B\u62C9\u5360\u5269\u4F59\u5BBD\u5EA6 */
  .wxl-header-actions > button { width: 40px; padding: 0; font-size: 0; justify-content: center; }
  .wxl-header-actions select { flex: 1 1 110px; min-width: 110px; }
  .wxl-book-select { flex: 1 1 150px; max-width: none; min-width: 140px; }
  .wxl-shelf-tools > * { flex: none; }
  .wxl-search { flex: 1 1 150px; min-width: 0; }
  /* \u79C1\u5BC6\u4FDD\u62A4\u5F39\u7A97\uFF1A\u951A\u5B9A\u6309\u94AE right:0 \u5F80\u5DE6\u4F38 300px\uFF0C~390px \u5C4F\u5DE6\u534A\u51FA\u754C\u2014\u2014\u7A84\u5C4F\u6539\u8D34\u8FB9\u6A2A\u5E45\u3002
     .wxl-root \u524D\u7F00\u63D0\u7279\u5F02\u6027\uFF1A\u672C\u6863\u6E90\u5E8F\u5728\u57FA\u7840\u89C4\u5219\u4E4B\u524D\uFF0C\u540C\u7279\u5F02\u6027\u4F1A\u88AB absolute \u8986\u76D6 */
  .wxl-root .wxl-privacy-pop { position: fixed; top: 132px; right: 10px; left: 10px; width: auto; }
  /* \u9605\u8BFB\u5DE5\u4F5C\u533A\uFF1Ais-info-collapsed\uFF080,2,0\uFF09\u538B\u8FC7 650 \u6863\u5355\u5217\u6539\u6392\uFF080,1,0\uFF09\uFF0C276px \u4FE1\u606F\u5217
     \u5728\u7A84\u5C4F\u628A\u7EB8\u9762\u6324\u5230 251px\u2014\u2014\u8FD9\u91CC\u7528\u540C\u7EA7\u7279\u5F02\u6027+\u9760\u540E\u6E90\u5E8F\u8986\u76D6\u56DE\u5355\u5217\uFF08\u672C\u6863\u5728 is-* \u89C4\u5219\u540E\uFF09 */
  .wxl-read-workspace,
  .wxl-read-workspace.is-info-collapsed,
  .wxl-read-workspace.is-toc-collapsed,
  .wxl-read-workspace.is-focus {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(160px, 32%) minmax(0, 1fr);
    grid-template-areas: "toc" "reader";
  }
}
/* \u2500\u2500 \u624B\u673A\u9605\u8BFB\u5BA4\uFF08\u89C6\u53E3 <768px\uFF0C2026-12-20\uFF09\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
   \u9605\u8BFB\u9875\u7B7E\u4E0B\u6574\u5757\u4EA4\u7ED9\u9605\u8BFB\u5668\uFF1A\u6587\u5B66\u5934\u90E8\u4E0D\u663E\u793A\uFF1B\u76EE\u5F55 / \u9605\u8BFB\u8BBE\u7F6E / \u672C\u7AE0\u5C0F\u8282\u662F\u5E95\u90E8\u6D6E\u5C42\uFF1B
   \u5DE5\u5177\u6761\uFF08\u9876\u680F + \u5E95\u90E8\u64CD\u4F5C\u6761\uFF09\u6D6E\u5728\u6B63\u6587\u4E0A\uFF0C\u70B9\u6B63\u4E2D\u547C\u51FA\u3001\u70B9\u5DE6\u53F3\u5404 30% \u7FFB\u5C4F\uFF0C\u4E00\u9635\u6CA1\u78B0\u81EA\u5DF1
   \u6536\u8D77\u3002\u300C\u4E13\u6CE8\u9605\u8BFB\u300D\u7ECF gaea-immerse \u8BA9\u624B\u673A\u5C42\u6536\u6389\u58F3\u7684\u9876\u680F\u8BA9\u4F4D\u533A\uFF08top\uFF09\u4E0E\u5E95\u90E8\u677F\u5757\u680F
   \uFF08all\uFF09= \u771F\u5168\u5C4F\u3002\u6B63\u6587\u94FA\u6EE1\u4E0D\u7559\u5361\u7247\u8FB9\uFF0C\u4E24\u7AEF\u5BF9\u9F50\u3002 */
@media (max-width: 767px) {
  .wxl-root[data-wxl-tab="read"] .wxl-header { display: none; }
  .wxl-root .wxl-read-workspace.is-phone {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "reader";
  }
  .wxl-root .is-phone .wxl-reader { position: relative; background: var(--wxl-paper-bg, var(--dsw-alias-bg-base)); }
  .wxl-root .is-phone .wxl-reader-head {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    z-index: 24;
    height: 44px;
    min-height: 44px;
    box-sizing: border-box;
    gap: 2px;
    padding: 0 6px;
    border-bottom: .5px solid color-mix(in srgb, var(--wxl-line) 70%, transparent);
    background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 86%, transparent);
    backdrop-filter: blur(16px) saturate(120%);
    -webkit-backdrop-filter: blur(16px) saturate(120%);
    transition: transform 220ms cubic-bezier(.22, 1, .36, 1), opacity 180ms ease;
  }
  .wxl-root .is-phone .wxl-reader-head.is-hidden { transform: translateY(-100%); opacity: 0; pointer-events: none; }
  .wxl-root .is-phone .wxl-reader-head-copy { text-align: center; }
  .wxl-root .is-phone .wxl-reader-head-copy strong { font-size: 13.5px; line-height: 1.3; }
  .wxl-root .is-phone .wxl-reader-head-copy span { margin-top: 0; font-size: 10px; line-height: 1.3; }
  .wxl-root .is-phone .wxl-reader-tool {
    min-width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 10px;
    color: var(--wxl-read-text, var(--wxl-text));
  }
  .wxl-root .is-phone .wxl-reader-aa { font-size: 14px; }
  /* \u8FDB\u5EA6\u7EBF\u8D34\u5728\u9605\u8BFB\u5668\u9876\u7F18\uFF1A\u5DE5\u5177\u6761\u6536\u8D77\u540E\u4E5F\u7559\u4E00\u7EBF\u65B9\u4F4D */
  .wxl-root .is-phone .wxl-read-progress { position: absolute; top: 0; right: 0; left: 0; z-index: 25; }
  .wxl-root .is-phone .wxl-read-progress > span { background: color-mix(in srgb, var(--wxl-accent) 72%, var(--wxl-read-text, var(--wxl-text))); }
  .wxl-root .is-phone .wxl-reader-scroll { overscroll-behavior-y: contain; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
  .wxl-root .is-phone .wxl-reader-scroll::-webkit-scrollbar { display: none; }
  .wxl-root .is-phone .wxl-paper {
    width: 100%;
    min-height: 100%;
    margin: 0;
    padding: 58px 18px 96px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  .wxl-root .is-phone .wxl-paper-kicker { gap: 4px 10px; font-size: 11px; }
  .wxl-root .is-phone .wxl-paper h1 { margin: 10px 0 16px; font-size: 24px; }
  .wxl-root .is-phone .wxl-prose { letter-spacing: .012em; text-align: justify; }
  .wxl-root .is-phone .wxl-prose :is(h2, h3, h4) { scroll-margin-top: 58px; }
  .wxl-root .is-phone .wxl-reader-foot { flex-direction: column; gap: 8px; margin-top: 36px; padding-top: 18px; }
  .wxl-root .is-phone .wxl-read-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    max-width: none;
    min-height: 46px;
    padding: 0 14px;
    border: .5px solid var(--wxl-line-strong);
    border-radius: 12px;
    background: color-mix(in srgb, var(--wxl-panel) 72%, transparent);
    color: var(--wxl-read-text, var(--wxl-text));
    font-size: 12.5px;
    text-align: left;
  }
  /* \u5E95\u90E8\u64CD\u4F5C\u6761\uFF1A\u4E0A\u4E00\u7AE0 / \u5B57\u53F7 / \u4E0B\u4E00\u7AE0 */
  .wxl-root .is-phone .wxl-read-dock {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 24;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    height: 52px;
    box-sizing: border-box;
    padding: 0 8px;
    border-top: .5px solid color-mix(in srgb, var(--wxl-line) 70%, transparent);
    background: color-mix(in srgb, var(--wxl-paper-bg, var(--dsw-alias-bg-base)) 86%, transparent);
    backdrop-filter: blur(16px) saturate(120%);
    -webkit-backdrop-filter: blur(16px) saturate(120%);
    transition: transform 220ms cubic-bezier(.22, 1, .36, 1), opacity 180ms ease;
  }
  .wxl-root .is-phone .wxl-read-dock.is-hidden { transform: translateY(100%); opacity: 0; pointer-events: none; }
}
.wxl-dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.wxl-dock-size { display: inline-flex; align-items: center; gap: 2px; }
.wxl-dock-step {
  min-width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-serif);
  font-size: 15px;
  cursor: pointer;
}
.wxl-dock-size > span { min-width: 22px; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 10px; font-variant-numeric: tabular-nums; text-align: center; }
.wxl-root :is(.wxl-dock-btn, .wxl-dock-step):disabled { opacity: .35; cursor: default; }
.wxl-root :is(.wxl-dock-btn, .wxl-dock-step):not(:disabled):active { background: var(--dsw-alias-interactive-bg-hover); }
/* \u6D6E\u5C42\uFF1A\u9ED8\u8BA4\u505C\u5728\u5E95\u90E8\u677F\u5757\u680F\u4E4B\u4E0A\uFF1B\u5168\u5C4F\uFF08\u624B\u673A\u5C42 html[data-gaea-immersive="all"]\uFF09\u65F6\u8D34\u5E95 */
.wxl-sheet-layer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: var(--wxl-sheet-bottom, 56px);
  left: 0;
  z-index: 150;
  display: flex;
  align-items: flex-end;
}
html[data-gaea-immersive="all"] .wxl-sheet-layer { bottom: 0; }
.wxl-sheet-scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 50%, transparent);
  animation: wxl-sheet-fade 180ms ease;
}
.wxl-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 84%;
  border: .5px solid var(--wxl-line-strong);
  border-bottom: 0;
  border-radius: 18px 18px 0 0;
  background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-1));
  color: var(--wxl-read-text, var(--wxl-text));
  box-shadow: 0 -12px 40px color-mix(in srgb, var(--wxl-text) 14%, transparent);
  animation: wxl-sheet-rise 260ms cubic-bezier(.22, 1, .36, 1);
}
@keyframes wxl-sheet-fade { from { opacity: 0; } }
@keyframes wxl-sheet-rise { from { transform: translateY(100%); } }
.wxl-sheet-grab { width: 36px; height: 4px; flex: none; margin: 8px auto 2px; border-radius: 2px; background: var(--wxl-line-strong); }
.wxl-sheet-head { display: flex; flex: none; align-items: center; gap: 4px; padding: 2px 6px 4px 16px; }
.wxl-sheet-head > div { min-width: 0; flex: 1 1 auto; }
.wxl-sheet-head strong { display: block; overflow: hidden; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }
.wxl-sheet-head span { display: block; margin-top: 1px; color: var(--wxl-muted); font-size: 10.5px; }
.wxl-sheet-tool {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  min-width: 40px;
  height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.wxl-sheet-tool:active { background: var(--dsw-alias-interactive-bg-hover); }
.wxl-sheet-tools { flex: none; padding: 0 10px 6px; }
.wxl-sheet-seg {
  display: grid;
  flex: none;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin: 0 6px 6px;
  padding: 3px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--wxl-text) 7%, transparent);
}
.wxl-sheet-seg button {
  min-height: 38px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--wxl-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.wxl-sheet-seg button[aria-selected="true"] { background: var(--wxl-paper-bg, var(--dsw-alias-bg-layer-1)); color: var(--wxl-text); font-weight: 600; }
.wxl-sheet-body { min-height: 0; flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 0 10px 16px; }
.wxl-sheet .wxl-list-button { min-height: 52px; padding: 10px 12px; }
.wxl-sheet .wxl-list-title { font-size: 13.5px; }
.wxl-sheet .wxl-list-meta { font-size: 10.5px; }
.wxl-sheet .wxl-read-outline button { min-height: 40px; padding: 10px 12px 10px calc(12px + var(--wxl-outline-level, 0) * 10px); font-size: 13px; }
.wxl-sheet-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 12px; }
.wxl-sheet-label { min-width: 38px; color: var(--wxl-secondary); font-size: 12px; }
.wxl-chips { display: flex; flex: 1 1 100%; flex-wrap: wrap; gap: 8px 6px; }
.wxl-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 14px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--wxl-secondary);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.wxl-chip[aria-checked="true"] { border-color: color-mix(in srgb, var(--wxl-accent) 55%, var(--wxl-line)); background: var(--wxl-accent-soft); color: var(--wxl-accent); }
.wxl-chip-swatch { width: 14px; height: 14px; border: .5px solid var(--wxl-line-strong); border-radius: 4px; background: var(--dsw-alias-bg-base); }
.wxl-chip.is-surface-paper .wxl-chip-swatch { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--wxl-warn) 8%); }
.wxl-chip.is-surface-mist .wxl-chip-swatch { background: color-mix(in srgb, var(--dsw-alias-bg-base) 90%, var(--wxl-accent) 10%); }
.wxl-chip.is-surface-night { color-scheme: dark; }
.wxl-chip.is-surface-night .wxl-chip-swatch { background: Canvas; }
.wxl-step {
  min-width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--wxl-read-text, var(--wxl-text));
  font-family: var(--wxl-serif);
  font-size: 15px;
  cursor: pointer;
}
.wxl-sheet-row > input[type="range"] { flex: 1 1 120px; min-width: 0; height: 40px; margin: 0; accent-color: var(--wxl-accent); }
.wxl-sheet-row > output { min-width: 38px; color: var(--wxl-muted); font-family: var(--wxl-mono); font-size: 10.5px; font-variant-numeric: tabular-nums; text-align: right; }
.wxl-sheet-note { color: var(--wxl-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
/* \u79C1\u5BC6\u4FDD\u62A4\uFF08V4 wenxue-ui.css \u5F62\u6001\uFF1A\u5931\u7126\u906E\u7F69=\u677F\u5757\u5185\u6BDB\u73BB\u7483\uFF0C\u4E0D\u906E\u58F3\u5C42\uFF1Bz-index \u53D6\u58F3\u5C42\u6D6E\u9762\u4E4B\u4E0B\uFF09 */
.wxl-privacy-mask {
  position: absolute;
  inset: 0;
  z-index: 8060;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent);
  backdrop-filter: blur(28px) saturate(0.9);
  -webkit-backdrop-filter: blur(28px) saturate(0.9);
}
.wxl-privacy-anchor { position: relative; display: flex; align-items: center; }
.wxl-privacy-backdrop { position: fixed; inset: 0; z-index: 8040; }
.wxl-privacy-pop {
  position: absolute;
  top: 36px;
  right: 0;
  z-index: 8050;
  width: 300px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  border: .5px solid var(--wxl-line-strong);
  border-radius: 12px;
  background: var(--wxl-card);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.16);
}
.wxl-privacy-pop-title { font-size: 12px; font-weight: 600; }
.wxl-privacy-toggle { display: flex; align-items: flex-start; gap: 8px; font-size: 11.5px; cursor: pointer; }
.wxl-privacy-toggle input { margin-top: 2px; accent-color: var(--wxl-accent); }
.wxl-privacy-toggle small { display: block; margin-top: 2px; font-size: 10.5px; color: var(--wxl-muted); }
.wxl-privacy-books { display: flex; flex-direction: column; max-height: 220px; overflow: auto; border-top: .5px solid var(--wxl-line); }
.wxl-privacy-book {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 6px 4px;
  border: 0;
  border-bottom: .5px solid var(--wxl-line);
  background: transparent;
  color: var(--wxl-text);
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
}
.wxl-privacy-book:hover { background: var(--wxl-accent-soft); }
.wxl-privacy-book.is-hidden { color: var(--wxl-muted); }
.wxl-privacy-book.is-hidden .wxl-privacy-book-name { text-decoration: line-through; }
.wxl-privacy-book-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wxl-privacy-book-level { flex-shrink: 0; font-size: 10px; color: var(--wxl-muted); }
.wxl-privacy-note { font-size: 10px; line-height: 1.5; color: var(--wxl-muted); }
@media (prefers-reduced-motion: reduce) {
  .wxl-root *, .wxl-root *::before, .wxl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
async function api(path, options) {
  const response = await fetch(API + path, options);
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
function messageOf2(error) {
  return error instanceof Error ? error.message : String(error);
}
function finite(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
function formatNumber(value) {
  return finite(value).toLocaleString("zh-CN");
}
function formatWords(value) {
  const n = finite(value);
  if (n < 1e4) return `${formatNumber(n)} \u5B57`;
  return `${(n / 1e4).toFixed(1)} \u4E07\u5B57`;
}
function readingMinutes(words) {
  return Math.max(1, Math.round(finite(words) / 420));
}
function formatDate(value) {
  if (!value) return "\u672A\u8BB0\u5F55";
  const millis = value > 1e10 ? value : value * 1e3;
  const date = new Date(millis);
  if (Number.isNaN(date.getTime())) return "\u672A\u8BB0\u5F55";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function kindLabel(kind) {
  if (kind === "builtin") return "\u5185\u7F6E";
  if (kind === "assistant") return "\u52A9\u624B";
  return "\u81EA\u5EFA";
}
function roleLabel(value) {
  if (value === "protagonist") return "\u4E3B\u89D2";
  if (value === "antagonist") return "\u53CD\u6D3E";
  if (value === "supporting") return "\u914D\u89D2";
  if (value === "minor") return "\u9F99\u5957";
  return value || "\u89D2\u8272";
}
function statusLabel(value) {
  if (value === "Alive") return "\u5B58\u6D3B";
  if (value === "Dead") return "\u6B7B\u4EA1";
  if (value === "Missing") return "\u5931\u8E2A";
  if (value === "Transformed") return "\u8F6C\u53D8";
  return value || "\u72B6\u6001\u672A\u8BB0";
}
function initials(name) {
  const chars = Array.from(name.trim());
  return chars.slice(0, 2).join("") || "\u4E66";
}
function cleanExcerpt(text) {
  return text.replace(/^#{1,6}\s+/gm, "").replace(/^\s*[-*+]\s+/gm, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}
var SHELL_UA_MARK = "GaeaShell";
var SHELL_FONT_FAMILIES = { song: "Gaea Song", kai: "Gaea Kai" };
var SHELL_SERIF_STACK = '"Gaea Song", "Iowan Old Style", "Songti SC", "STSong", "Noto Serif CJK SC", serif';
var SONG_STACK = '"Gaea Song", "SimSun", "Songti SC", "Noto Serif CJK SC", serif';
var KAI_STACK = '"Gaea Kai", "KaiTi", "Kaiti SC", "STKaiti", serif';
var shellFontPhase = /* @__PURE__ */ new Map();
var shellFontPending = /* @__PURE__ */ new Map();
var shellFontGeneration = 0;
function shellFontsUsable() {
  try {
    return navigator.userAgent.indexOf(SHELL_UA_MARK) >= 0 && typeof FontFace !== "undefined" && !!document.fonts;
  } catch {
    return false;
  }
}
function shellFontsReady() {
  const ready = /* @__PURE__ */ new Set();
  for (const key of Object.keys(SHELL_FONT_FAMILIES)) {
    if (shellFontPhase.get(key) === "ready") ready.add(key);
  }
  return ready;
}
function ensureShellFont(key) {
  const phase = shellFontPhase.get(key);
  if (phase === "ready") return Promise.resolve(true);
  if (phase === "failed") return Promise.resolve(false);
  const waiting = shellFontPending.get(key);
  if (waiting) return waiting;
  const family = SHELL_FONT_FAMILIES[key];
  if (!family) return Promise.resolve(false);
  shellFontPhase.set(key, "loading");
  const pending = new FontFace(family, `url("${location.origin}/__gaea_fonts/${key}.woff2")`, { display: "swap" }).load().then((face) => {
    document.fonts.add(face);
    shellFontPhase.set(key, "ready");
    shellFontGeneration += 1;
    return true;
  }).catch(() => {
    shellFontPhase.set(key, "failed");
    return false;
  });
  shellFontPending.set(key, pending);
  return pending;
}
function coverStyle(name) {
  let hash = 0;
  for (const char of name) hash = hash * 31 + char.charCodeAt(0) >>> 0;
  const tones = [
    "var(--dsw-alias-state-business-primary)",
    "color-mix(in srgb, var(--dsw-alias-state-success-primary) 68%, var(--dsw-alias-state-business-primary))",
    "color-mix(in srgb, var(--dsw-alias-state-warn-primary) 70%, var(--dsw-alias-label-primary))",
    "color-mix(in srgb, var(--dsw-alias-state-error-primary) 56%, var(--dsw-alias-label-primary))"
  ];
  return { "--wxl-cover-tone": tones[hash % tones.length] };
}
function BookCover({ book, small = false, label }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: `wxl-cover${small ? " is-small" : ""}`, style: coverStyle(book.name), "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-cover-index", children: "GAEA \xB7 BOOK" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-cover-title", children: label ?? book.name }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-cover-foot", children: formatWords(book.words) })
  ] });
}
function Skeleton({ rows = 8 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-skeleton", role: "status", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u6587\u5B66\u5E93", children: Array.from({ length: rows }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-skeleton-row" }, index)) });
}
function EmptyState({ title, copy, action }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-empty", role: "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 18 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: copy }),
    action
  ] });
}
function ErrorState({ title, copy, onRetry }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-empty", role: "alert", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconWarningTriangleOutlineRegular, { size: 18 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: copy }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", onClick: onRetry, children: "\u91CD\u8BD5" })
  ] });
}
function useCurrentBook(sessionId, useSessions) {
  const [book, setBook] = (0, import_react2.useState)(() => typeof window !== "undefined" && window.__GAEA_BOARD_WS_NAME__ || "");
  const cwd = typeof useSessions === "function" ? useSessions((state) => {
    let row;
    if (sessionId !== void 0 && state.byId && state.byId[sessionId]) row = state.byId[sessionId];
    if (!row && state.ids) {
      for (const id of state.ids) {
        const candidate = state.byId[id];
        if (candidate && candidate.retainedBy && candidate.retainedBy.mainView) {
          row = candidate;
          break;
        }
      }
    }
    return row ? String(row.cwd || "") : "";
  }) : "";
  (0, import_react2.useEffect)(() => {
    let name = "";
    if (cwd) {
      const segments = cwd.replace(/[\\/]+$/, "").split(/[\\/]/);
      name = segments[segments.length - 1] || "";
    } else if (typeof window !== "undefined" && window.__GAEA_BOARD_WS_NAME__) {
      name = window.__GAEA_BOARD_WS_NAME__;
    }
    setBook(name);
  }, [cwd]);
  return book;
}
function NarrativeInline({ text }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_jsx_runtime2.Fragment, { children: text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith("**") && part.endsWith("**") ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: part.slice(2, -2) }, index) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: part }, index)) });
}
function stripFrontMatter(content) {
  const lines = content.replace(/\r/g, "").split("\n");
  let index = 0;
  while (index < lines.length && !lines[index].trim()) index += 1;
  if (index >= lines.length || lines[index].trim() !== "---") return content;
  for (let i = index + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === "---" || t === "...") return lines.slice(i + 1).join("\n").replace(/^\s+/, "");
  }
  return content;
}
function stripLeadingMarkdownTitle(content) {
  const lines = stripFrontMatter(content).replace(/\r/g, "").split("\n");
  let index = 0;
  while (index < lines.length && !lines[index].trim()) index += 1;
  if (index < lines.length && /^#\s+/.test(lines[index].trim())) index += 1;
  return lines.slice(index).join("\n").replace(/^\s+/, "");
}
function parseBookCharacter(text, fallbackName) {
  let name = fallbackName;
  let intro = "";
  const sections = [];
  let current = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      if (!intro && !sections.length) name = h1[1].trim() || fallbackName;
      continue;
    }
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      current = { title: h2[1].trim(), lines: [] };
      sections.push(current);
      continue;
    }
    const clean = line.replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "");
    if (current) current.lines.push(clean);
    else intro += `${intro ? "\n" : ""}${clean}`;
  }
  return { name, intro: intro.trim(), sections };
}
function bookCharacterPortraitProfile(parsed) {
  const find = (...names) => {
    const section = parsed.sections.find((row) => names.some((name) => row.title.includes(name)));
    return section?.lines.join("\uFF1B") || "";
  };
  const findLine = (...names) => {
    const pattern = new RegExp(`^(?:${names.join("|")})\\s*[\uFF1A:]\\s*(.+)$`);
    for (const section of parsed.sections) {
      for (const line of section.lines) {
        const match = line.trim().match(pattern);
        if (match?.[1]) return match[1].trim();
      }
    }
    return "";
  };
  const tagText = find("\u6807\u7B7E", "\u7279\u5F81");
  const tags = tagText ? tagText.split(/[,，、;；\n]+/).map((tag) => tag.trim()).filter(Boolean) : [];
  return {
    name: parsed.name,
    gender: findLine("\u6027\u522B") || find("\u6027\u522B"),
    age: findLine("\u5E74\u9F84") || find("\u5E74\u9F84"),
    appearance: find("\u5916\u8C8C", "\u5916\u5F62", "\u957F\u76F8", "\u5BB9\u8C8C"),
    figure: findLine("\u8EAB\u6750", "\u4F53\u578B") || find("\u8EAB\u6750", "\u4F53\u578B"),
    personality: find("\u6027\u683C", "\u6C14\u8D28"),
    tags
  };
}
function DeleteBookDialog({ book, root, busy, onConfirm, onClose }) {
  const [typed, setTyped] = (0, import_react2.useState)("");
  const needName = book.chapters > 0 || book.finals > 0 || book.words > 0 || book.characters > 0;
  const ready = !needName || typed === book.name;
  const confirm = () => {
    if (ready && !busy) onConfirm();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "div",
    {
      style: {
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "var(--dsw-alias-bg-mask-1, rgba(0,0,0,.45))",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      },
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) onClose();
      },
      children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "div",
        {
          role: "dialog",
          "aria-modal": "true",
          "aria-label": "\u5220\u9664\u4E66\u7C4D",
          style: {
            background: "var(--dsw-alias-bg-layer-1)",
            border: "1px solid var(--dsw-alias-border-l2)",
            borderRadius: 10,
            padding: "18px 18px 14px",
            width: 430,
            maxWidth: "92vw",
            color: "var(--dsw-alias-label-primary)",
            fontSize: 13,
            boxShadow: "0 18px 48px -24px rgba(0,0,0,.55)"
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { style: { margin: 0, fontSize: 15, fontWeight: 650 }, children: "\u5220\u9664\u4E66\u7C4D" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { style: { margin: "10px 0 0", lineHeight: 1.6 }, children: [
              "\u5C06\u5220\u9664\u300A",
              book.name,
              "\u300B\u7684\u6574\u4E2A\u6587\u4EF6\u5939\uFF08",
              formatNumber(book.chapters),
              " \u7AE0 \xB7 ",
              formatNumber(book.finals),
              " \u7BC7\u5B9A\u7A3F \xB7 ",
              formatWords(book.words),
              " \xB7 ",
              formatNumber(book.characters),
              " \u5F20\u89D2\u8272\u5361\uFF09\uFF1A"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: { margin: "6px 0 0", fontFamily: "monospace", fontSize: 12, color: "var(--dsw-alias-label-secondary)", wordBreak: "break-all" }, children: root ? `${root}\\${book.name}` : book.path }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { style: { margin: "10px 0 0", color: "var(--dsw-alias-state-danger, #e05252)", display: "flex", gap: 6, alignItems: "flex-start", lineHeight: 1.6 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconWarningTriangleOutlineRegular, { size: 14 }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5220\u9664\u4E0D\u53EF\u6062\u590D\u3002\u4E66\u5DE5\u4F5C\u533A\u4F1A\u987A\u624B\u6CE8\u9500\uFF08\u4F1A\u8BDD\u8BB0\u5F55\u4FDD\u7559\uFF0C\u843D\u300C\u672A\u5206\u7EC4\u300D\uFF09\uFF1B\u6B63\u5728\u9605\u8BFB/\u7F16\u8F91\u6B64\u4E66\u7684\u4F1A\u8BDD\u4F1A\u5931\u53BB\u5DE5\u4F5C\u533A\u3002" })
            ] }),
            needName && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { marginTop: 12 }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              import_dsh_client_ui_primitives2.Input,
              {
                value: typed,
                onChange: (event) => setTyped(event.target.value),
                placeholder: `\u8F93\u5165\u4E66\u540D\u300C${book.name}\u300D\u4EE5\u786E\u8BA4`,
                "aria-label": "\u8F93\u5165\u4E66\u540D\u786E\u8BA4\u5220\u9664",
                onKeyDown: (event) => {
                  if (event.key === "Enter") confirm();
                }
              }
            ) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { marginTop: 16, display: "flex", gap: 8, justifyContent: "flex-end" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", onClick: onClose, disabled: busy, children: "\u53D6\u6D88" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                import_dsh_client_ui_primitives2.Button,
                {
                  size: "sm",
                  variant: "primary",
                  onClick: confirm,
                  disabled: !ready || busy,
                  style: ready && !busy ? { color: "var(--dsw-alias-state-danger, #e05252)" } : void 0,
                  children: "\u5220\u9664\u4E66\u7C4D"
                }
              )
            ] })
          ]
        }
      )
    }
  );
}
function ShelfWorkspace({
  books,
  currentBook,
  phase,
  error,
  root,
  homePrivacy,
  displayLabel,
  onReload,
  onPickBook,
  onStartEditing,
  onDeleteBook,
  onToggleHomePrivacy,
  onNavigate
}) {
  const [query, setQuery] = (0, import_react2.useState)("");
  const [sort, setSort] = (0, import_react2.useState)("recent");
  const featureRef = (0, import_react2.useRef)(null);
  const library = (0, import_react2.useMemo)(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle ? books.filter((book) => `${book.name} ${book.adultLevel || ""}`.toLowerCase().includes(needle)) : books;
    return [...filtered].sort((a, b) => {
      if (sort === "title") return a.name.localeCompare(b.name, "zh-Hans-CN");
      if (sort === "chapters") return b.chapters - a.chapters;
      if (sort === "words") return b.words - a.words;
      return b.modTime - a.modTime;
    });
  }, [books, query, sort]);
  if (phase === "loading") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 12 });
  if (phase === "failed") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u4E66\u67B6\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: onReload });
  if (books.length === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u4E66\u5E93\u8FD8\u662F\u7A7A\u7684", copy: "\u5728\u6587\u5B66\u677F\u5757\u5DE6\u4FA7\u4F7F\u7528\u201C\u6DFB\u52A0\u5DE5\u4F5C\u533A\u201D\u5EFA\u7ACB\u7B2C\u4E00\u90E8\u4F5C\u54C1\uFF1B\u7AE0\u8282\u3001\u89D2\u8272\u3001\u8BBE\u5B9A\u548C\u5B9A\u7A3F\u4F1A\u81EA\u52A8\u51FA\u73B0\u5728\u8FD9\u91CC\u3002" });
  }
  const expandBook = (book) => {
    onPickBook(book);
    requestAnimationFrame(() => featureRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-shelf-page", children: [
    currentBook && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { ref: featureRef, className: "wxl-feature", "aria-labelledby": "wxl-current-book-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BookCover, { book: currentBook, label: displayLabel(currentBook.name) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-feature-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-feature-kicker", children: "CURRENT MANUSCRIPT" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { id: "wxl-current-book-title", children: displayLabel(currentBook.name) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-feature-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: currentBook.adultLevel || "\u5168\u5E74\u9F84" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            "\u6700\u8FD1\u66F4\u65B0 ",
            formatDate(currentBook.modTime)
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: currentBook.hasInfo ? "\u4E66\u7C4D\u4FE1\u606F\u5B8C\u6574" : "\u7F3A\u4E66\u7C4D\u4FE1\u606F.md" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: root })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-feature-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "primary", onClick: () => onNavigate("read"), children: "\u5F00\u59CB\u9605\u8BFB" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "primary", onClick: () => onStartEditing(currentBook), children: "\u5F00\u59CB\u7F16\u8F91" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", onClick: () => onNavigate("illustrations"), children: "\u63D2\u56FE" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", onClick: () => onNavigate("characters"), children: "\u89D2\u8272\u6863\u6848" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", onClick: () => onNavigate("settings"), children: "\u6545\u4E8B\u8BBE\u5B9A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            import_dsh_client_ui_primitives2.Button,
            {
              size: "sm",
              variant: "outline",
              title: "\u5220\u9664\u6B64\u4E66\uFF08\u8FDE\u540C\u76D8\u4E0A\u6587\u4EF6\u5939\uFF0C\u4E0D\u53EF\u6062\u590D\uFF09",
              style: { color: "var(--dsw-alias-state-danger, #e05252)" },
              onClick: () => onDeleteBook(currentBook),
              children: "\u5220\u9664"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-feature-stats", "aria-label": "\u5F53\u524D\u4F5C\u54C1\u7EDF\u8BA1", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u7AE0\u8282" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: formatNumber(currentBook.chapters) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5B9A\u7A3F" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: formatNumber(currentBook.finals) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u6B63\u6587" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: formatWords(currentBook.words) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-stat", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u89D2\u8272" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: formatNumber(currentBook.characters) })
        ] })
      ] })
    ] }, currentBook.name),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-library-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: "\u5168\u90E8\u85CF\u4E66" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-count", children: [
        library.length,
        " / ",
        books.length
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-shelf-tools", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Button,
          {
            size: "sm",
            variant: homePrivacy ? "primary" : "outline",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconShieldOutlineRegular, { size: 13 }),
            title: homePrivacy ? "\u4E66\u540D\u5DF2\u533F\u540D\uFF08\u4EC5\u672C\u673A\u663E\u793A\uFF09" : "\u533F\u540D\u5316\u663E\u793A\u4E66\u540D",
            "aria-pressed": homePrivacy,
            onClick: () => onToggleHomePrivacy(!homePrivacy),
            children: homePrivacy ? "\u5DF2\u533F\u540D" : "\u9996\u9875\u9690\u79C1"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Input,
          {
            className: "wxl-search",
            value: query,
            onChange: (event) => setQuery(event.target.value),
            placeholder: "\u6309\u4E66\u540D\u6216\u5206\u7EA7\u7B5B\u9009",
            "aria-label": "\u7B5B\u9009\u4E66\u67B6",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("select", { className: "wxl-select", value: sort, onChange: (event) => setSort(event.target.value), "aria-label": "\u4E66\u67B6\u6392\u5E8F", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "recent", children: "\u6700\u8FD1\u66F4\u65B0" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "title", children: "\u4E66\u540D\u987A\u5E8F" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "chapters", children: "\u7AE0\u8282\u6700\u591A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "words", children: "\u5B57\u6570\u6700\u591A" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-book-grid", children: library.map((book) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "button",
      {
        type: "button",
        className: `wxl-book-card${book.name === currentBook?.name ? " is-active" : ""}`,
        onClick: () => expandBook(book),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BookCover, { book, small: true, label: displayLabel(book.name) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-book-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-book-title", children: displayLabel(book.name) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-book-meta", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: book.adultLevel || "\u5168\u5E74\u9F84" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                book.chapters,
                " \u7AE0"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                "\u5B9A\u7A3F ",
                book.finals
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(book.words) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-book-note", children: [
              book.characters,
              " \u5F20\u89D2\u8272\u5361 \xB7 ",
              book.hasInfo ? "\u4E66\u7C4D\u4FE1\u606F\u5DF2\u5EFA\u7ACB" : "\u5F85\u8865\u4E66\u7C4D\u4FE1\u606F.md",
              " \xB7 \u6700\u8FD1\u66F4\u65B0 ",
              formatDate(book.modTime)
            ] })
          ] })
        ]
      },
      book.name
    )) }),
    library.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u6CA1\u6709\u5339\u914D\u7684\u4E66", copy: "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u7A7A\u4E66\u67B6\u7B5B\u9009\u3002" })
  ] });
}
var READING_FONTS = [
  { key: "default", label: "\u4E66\u5B8B", stack: "var(--wxl-serif)" },
  { key: "song", label: "\u5B8B\u4F53", stack: SONG_STACK },
  { key: "yahei", label: "\u9ED1\u4F53", stack: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif' },
  { key: "kai", label: "\u6977\u4F53", stack: KAI_STACK },
  { key: "fangsong", label: "\u4EFF\u5B8B", stack: '"FangSong", "Fangsong SC", "STFangsong", serif' }
];
var READING_BACKGROUNDS = [
  { key: "auto", label: "\u8DDF\u968F\u7CFB\u7EDF" },
  { key: "paper", label: "\u7EB8\u767D" },
  { key: "mist", label: "\u96FE\u7070" },
  { key: "night", label: "\u591C\u58A8" }
];
var READING_PREFS_KEY = "gaea.v5.wenxue.reading.prefs.v4";
var READING_PROGRESS_KEY = "gaea.v5.wenxue.reading.progress.v1";
var READING_SIZE_MIN = 14;
var READING_SIZE_MAX = 24;
var READING_LEADING_MIN = 1.62;
var READING_LEADING_MAX = 2.2;
var READING_PAGE_WIDTH_MIN = 680;
var READING_PAGE_WIDTH_MAX = 1600;
function clampNumber(value, min, max, fallback, step = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  const clamped = Math.min(max, Math.max(min, number));
  return step >= 1 ? Math.round(clamped) : Math.round(clamped / step) * step;
}
function loadReadingPrefs() {
  const fallback = {
    fontSize: 18,
    fontKey: "default",
    lineHeight: 1.9,
    pageWidth: 1180,
    hideToc: false,
    background: "auto"
  };
  try {
    const parsed = JSON.parse(localStorage.getItem(READING_PREFS_KEY) || "{}");
    return {
      fontSize: clampNumber(parsed.fontSize, READING_SIZE_MIN, READING_SIZE_MAX, fallback.fontSize),
      fontKey: READING_FONTS.some((font) => font.key === parsed.fontKey) ? parsed.fontKey : fallback.fontKey,
      lineHeight: clampNumber(parsed.lineHeight, READING_LEADING_MIN, READING_LEADING_MAX, fallback.lineHeight, 0.02),
      pageWidth: clampNumber(parsed.pageWidth, READING_PAGE_WIDTH_MIN, READING_PAGE_WIDTH_MAX, fallback.pageWidth),
      hideToc: parsed.hideToc === true,
      background: READING_BACKGROUNDS.some((item) => item.key === parsed.background) ? parsed.background : fallback.background
    };
  } catch {
    return fallback;
  }
}
function readingFontStack(key) {
  return READING_FONTS.find((font) => font.key === key)?.stack || READING_FONTS[0].stack;
}
var PHONE_MEDIA = "(max-width: 767px)";
var PHONE_FOCUS_KEY = "gaea.v5.wenxue.reading.phoneFocus.v1";
var READ_HISTORY_KEY = "wxlRead";
var FULL_HISTORY_KEY = "wxlFull";
var SHEET_HISTORY_KEY = "wxlSheet";
var DEPTH_HISTORY_KEY = "wxlDepth";
var INST_HISTORY_KEY = "wxlInst";
var WXL_INSTANCE_SEQ = 0;
var BARS_IDLE_MS = 3500;
var TAP_EDGE = 0.3;
function phoneMediaMatches() {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia(PHONE_MEDIA).matches;
  } catch {
    return false;
  }
}
function usePhoneMedia() {
  const [on, setOn] = (0, import_react2.useState)(phoneMediaMatches);
  (0, import_react2.useEffect)(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(PHONE_MEDIA);
    const sync = () => setOn(query.matches);
    sync();
    if (typeof query.addEventListener === "function") query.addEventListener("change", sync);
    else query.addListener(sync);
    return () => {
      if (typeof query.removeEventListener === "function") query.removeEventListener("change", sync);
      else query.removeListener(sync);
    };
  }, []);
  return on;
}
function loadPhoneFocus() {
  try {
    return localStorage.getItem(PHONE_FOCUS_KEY) === "1";
  } catch {
    return false;
  }
}
function savePhoneFocus(on) {
  try {
    if (on) localStorage.setItem(PHONE_FOCUS_KEY, "1");
    else localStorage.removeItem(PHONE_FOCUS_KEY);
  } catch {
  }
}
function useShellFonts(keys) {
  const [ready, setReady] = (0, import_react2.useState)(shellFontsReady);
  (0, import_react2.useEffect)(() => {
    if (!shellFontsUsable()) return;
    let alive = true;
    const sync = () => {
      if (!alive) return;
      const next = shellFontsReady();
      setReady((prev) => prev.size === next.size && Array.from(next).every((key) => prev.has(key)) ? prev : next);
    };
    for (const key of keys) void ensureShellFont(key).then(sync);
    return () => {
      alive = false;
    };
  });
  return ready;
}
function dispatchImmerse(on, chrome) {
  try {
    window.dispatchEvent(new CustomEvent("gaea-immerse", { detail: { on, panel: PANEL_ID, chrome: on ? chrome : void 0 } }));
  } catch {
  }
}
function cssColorToHex(color) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a < 250) return "";
    return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
  } catch {
    return "";
  }
}
var fontGroupsCache = null;
var fontGroupsStamp = -1;
function readingFontGroups() {
  if (fontGroupsCache && fontGroupsStamp === shellFontGeneration) return fontGroupsCache;
  const keys = READING_FONTS.map((font) => font.key);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 32;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [keys];
    const signature = (stack) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = `20px ${stack}`;
      ctx.fillStyle = "#000";
      ctx.fillText("\u6C38\u8BF4\u6587\u7AE0", 2, 23);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data.join();
    };
    const groups = /* @__PURE__ */ new Map();
    for (const font of READING_FONTS) {
      let stack = font.stack;
      if (stack.startsWith("var(")) {
        const paper = document.querySelector(".wxl-paper");
        if (paper) {
          stack = getComputedStyle(paper).getPropertyValue("--wxl-serif") || "serif";
        } else {
          const probe = document.createElement("span");
          probe.style.display = "none";
          probe.className = "wxl-root";
          document.body.appendChild(probe);
          stack = getComputedStyle(probe).getPropertyValue("--wxl-serif") || "serif";
          probe.remove();
        }
      }
      const actual = signature(stack);
      const group = groups.get(actual);
      if (group) group.push(font.key);
      else groups.set(actual, [font.key]);
    }
    fontGroupsCache = [...groups.values()];
    fontGroupsStamp = shellFontGeneration;
  } catch {
    return [keys];
  }
  return fontGroupsCache;
}
function readReadingProgressStore() {
  try {
    const value = JSON.parse(localStorage.getItem(READING_PROGRESS_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function loadBookReadingProgress(bookName) {
  if (!bookName) return null;
  const value = readReadingProgressStore()[bookName];
  if (!value || typeof value !== "object") return null;
  const positions = {};
  if (value.positions && typeof value.positions === "object") {
    for (const [path, position] of Object.entries(value.positions)) {
      if (!position || typeof position !== "object") continue;
      positions[path] = {
        top: Math.max(0, finite(position.top)),
        ratio: Math.min(1, Math.max(0, finite(position.ratio))),
        updatedAt: Math.max(0, finite(position.updatedAt))
      };
    }
  }
  const openedAt = Math.max(0, finite(value.openedAt));
  return {
    lastPath: typeof value.lastPath === "string" ? value.lastPath : "",
    positions,
    updatedAt: Math.max(0, finite(value.updatedAt)),
    ...openedAt > 0 ? { openedAt } : {}
  };
}
function writeBookProgressLocal(bookName, record) {
  try {
    const store = readReadingProgressStore();
    store[bookName] = record;
    const recent = Object.fromEntries(
      Object.entries(store).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, 16)
    );
    localStorage.setItem(READING_PROGRESS_KEY, JSON.stringify(recent));
  } catch {
  }
}
var POSITION_TOP_EPSILON = 2;
var POSITION_RATIO_EPSILON = 1e-3;
function saveBookReadingProgress(bookName, chapterPath, top, ratio, kind = "read") {
  if (!bookName || !chapterPath) return;
  const previous = loadBookReadingProgress(bookName);
  const stored = previous?.positions[chapterPath];
  const clampedTop = Math.max(0, top);
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const unchanged = !!stored && Math.abs(clampedTop - stored.top) < POSITION_TOP_EPSILON && Math.abs(clampedRatio - stored.ratio) < POSITION_RATIO_EPSILON;
  if (unchanged && kind !== "locate") return;
  const now = Date.now();
  const positions = Object.fromEntries(
    Object.entries({
      ...previous?.positions,
      [chapterPath]: {
        top: clampedTop,
        ratio: clampedRatio,
        updatedAt: unchanged && stored ? stored.updatedAt : now
      }
    }).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, 600)
  );
  const record = { lastPath: previous?.lastPath || "", positions, updatedAt: now };
  if (previous?.openedAt !== void 0) record.openedAt = previous.openedAt;
  if (kind !== "restore") {
    record.lastPath = chapterPath;
    record.openedAt = now;
  }
  writeBookProgressLocal(bookName, record);
  pushServerProgress(bookName, record);
}
function progressOrderKey(record) {
  return record.openedAt !== void 0 && record.openedAt > 0 ? record.openedAt : record.updatedAt;
}
function mergeBookProgress(a, b) {
  if (!a) return b;
  if (!b) return a;
  const positions = { ...a.positions };
  for (const [path, pos] of Object.entries(b.positions)) {
    const prev = positions[path];
    if (!prev || pos.updatedAt >= prev.updatedAt) positions[path] = pos;
  }
  const winner = progressOrderKey(b) >= progressOrderKey(a) ? b : a;
  return {
    lastPath: winner.lastPath,
    positions,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    openedAt: progressOrderKey(winner)
  };
}
function sameProgress(a, b) {
  if (!a || !b) return a === b;
  if (a.lastPath !== b.lastPath || a.updatedAt !== b.updatedAt || (a.openedAt ?? 0) !== (b.openedAt ?? 0)) return false;
  const keys = Object.keys(a.positions);
  if (keys.length !== Object.keys(b.positions).length) return false;
  for (const path of keys) {
    const x = a.positions[path];
    const y = b.positions[path];
    if (!y || x.top !== y.top || x.ratio !== y.ratio || x.updatedAt !== y.updatedAt) return false;
  }
  return true;
}
var SERVER_PROGRESS_TIMEOUT_MS = 2500;
var SERVER_PUSH_DEBOUNCE_MS = 1200;
async function fetchServerProgress(bookName) {
  if (!bookName) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), SERVER_PROGRESS_TIMEOUT_MS);
  try {
    const response = await fetch(`${API}/progress?book=${encodeURIComponent(bookName)}`, { signal: controller.signal });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    return payload?.progress || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
var serverPushState = { timer: 0, pending: /* @__PURE__ */ new Map() };
function flushServerProgress() {
  if (serverPushState.timer) {
    window.clearTimeout(serverPushState.timer);
    serverPushState.timer = 0;
  }
  for (const [bookName, record] of serverPushState.pending) {
    serverPushState.pending.delete(bookName);
    const body = JSON.stringify(record);
    try {
      void fetch(`${API}/progress?book=${encodeURIComponent(bookName)}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body,
        keepalive: body.length < 6e4
      }).catch(() => {
      });
    } catch {
    }
  }
}
function pushServerProgress(bookName, record) {
  if (!bookName) return;
  serverPushState.pending.set(bookName, record);
  if (!serverPushState.timer) serverPushState.timer = window.setTimeout(flushServerProgress, SERVER_PUSH_DEBOUNCE_MS);
}
try {
  window.addEventListener("pagehide", flushServerProgress);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushServerProgress();
  });
} catch {
}
async function syncServerProgress(bookName) {
  const local = loadBookReadingProgress(bookName);
  const server = await fetchServerProgress(bookName);
  if (!server) return local;
  const merged = mergeBookProgress(local, server);
  if (!merged) return null;
  if (!sameProgress(merged, local)) writeBookProgressLocal(bookName, merged);
  if (!sameProgress(merged, server)) pushServerProgress(bookName, merged);
  return merged;
}
function markdownHeadingList(content) {
  return content.split("\n").flatMap((line) => {
    const match = line.trim().match(/^(#{2,4})\s+(.+?)\s*$/);
    return match?.[2] ? [{ level: match[1].length, title: match[2] }] : [];
  });
}
function ReadWorkspace({ book, refreshKey, active, onLeave }) {
  const [chapters, setChapters] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [current, setCurrent] = (0, import_react2.useState)(-1);
  const [content, setContent] = (0, import_react2.useState)("");
  const [contentPhase, setContentPhase] = (0, import_react2.useState)("idle");
  const [prefs, setPrefs] = (0, import_react2.useState)(loadReadingPrefs);
  const shellFonts = useShellFonts(prefs.fontKey === "kai" ? ["song", "kai"] : ["song"]);
  const [focusMode, setFocusMode] = (0, import_react2.useState)(false);
  const [tocCollapsed, setTocCollapsed] = (0, import_react2.useState)(prefs.hideToc);
  const [infoOpen, setInfoOpen] = (0, import_react2.useState)(false);
  const [settingsOpen, setSettingsOpen] = (0, import_react2.useState)(false);
  const [scrollPct, setScrollPct] = (0, import_react2.useState)(0);
  const [illustrationCount, setIllustrationCount] = (0, import_react2.useState)(0);
  const phone = usePhoneMedia();
  const [full, setFull] = (0, import_react2.useState)(false);
  const [sheet, setSheet] = (0, import_react2.useState)(null);
  const [barsHidden, setBarsHidden] = (0, import_react2.useState)(false);
  const [barsTick, setBarsTick] = (0, import_react2.useState)(0);
  const readSeq = (0, import_react2.useRef)(0);
  const readerScrollRef = (0, import_react2.useRef)(null);
  const paperRef = (0, import_react2.useRef)(null);
  const settingsRef = (0, import_react2.useRef)(null);
  const pendingRestoreRef = (0, import_react2.useRef)(null);
  const latestPositionRef = (0, import_react2.useRef)({ path: "", top: 0, ratio: 0 });
  const saveTimerRef = (0, import_react2.useRef)(0);
  const immersedRef = (0, import_react2.useRef)(false);
  const sheetRef = (0, import_react2.useRef)(null);
  const selectedRef = (0, import_react2.useRef)(false);
  const readEntryRef = (0, import_react2.useRef)(false);
  const depthRef = (0, import_react2.useRef)(0);
  const instRef = (0, import_react2.useRef)(0);
  if (instRef.current === 0) instRef.current = ++WXL_INSTANCE_SEQ;
  const onLeaveRef = (0, import_react2.useRef)(onLeave);
  (0, import_react2.useEffect)(() => {
    onLeaveRef.current = onLeave;
  }, [onLeave]);
  const load = (0, import_react2.useCallback)(async () => {
    if (!book) {
      setChapters([]);
      setCurrent(-1);
      setContent("");
      setPhase("idle");
      return;
    }
    setPhase("loading");
    setContent("");
    setContentPhase("idle");
    setError("");
    try {
      const [payload] = await Promise.all([
        api(`/finals?book=${encodeURIComponent(book.name)}`),
        syncServerProgress(book.name).catch(() => null)
      ]);
      const rows = payload.chapters || [];
      setChapters(rows);
      const saved = loadBookReadingProgress(book.name);
      const savedIndex = saved?.lastPath ? rows.findIndex((row) => row.path === saved.lastPath) : -1;
      setCurrent(savedIndex >= 0 ? savedIndex : rows.length ? 0 : -1);
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [book?.name]);
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load, refreshKey]);
  const openChapter = async (index, kind = "locate") => {
    if (!book || index < 0 || index >= chapters.length) return;
    const seq = ++readSeq.current;
    const target = chapters[index];
    const savedPosition = loadBookReadingProgress(book.name)?.positions[target.path];
    pendingRestoreRef.current = {
      path: target.path,
      top: savedPosition?.top || 0,
      ratio: savedPosition?.ratio || 0
    };
    saveBookReadingProgress(book.name, target.path, savedPosition?.top || 0, savedPosition?.ratio || 0, kind);
    setScrollPct(Math.round((savedPosition?.ratio || 0) * 100));
    setCurrent(index);
    setContent("");
    setContentPhase("loading");
    setSettingsOpen(false);
    setError("");
    try {
      const payload = await api(`/final?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(chapters[index].path)}`);
      if (seq !== readSeq.current) return;
      setContent(payload.content || "");
      setContentPhase("ready");
    } catch (reason) {
      if (seq !== readSeq.current) return;
      setError(messageOf2(reason));
      setContentPhase("failed");
    }
  };
  (0, import_react2.useEffect)(() => {
    if (chapters.length && current >= 0) void openChapter(current, "restore");
  }, [book?.name, chapters]);
  (0, import_react2.useEffect)(() => {
    try {
      localStorage.setItem(READING_PREFS_KEY, JSON.stringify(prefs));
    } catch {
    }
  }, [prefs]);
  const jump = (0, import_react2.useCallback)((delta) => {
    const next = current + delta;
    if (next >= 0 && next < chapters.length) void openChapter(next);
  }, [chapters, current]);
  const toggleToc = (0, import_react2.useCallback)(() => {
    setTocCollapsed((value) => {
      const next = !value;
      setPrefs((currentPrefs) => ({ ...currentPrefs, hideToc: next }));
      return next;
    });
  }, []);
  (0, import_react2.useEffect)(() => {
    const onKeyDown = (event) => {
      if (!active) return;
      const target = event.target;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.altKey && !event.ctrlKey && !event.metaKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        jump(event.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "[") {
        event.preventDefault();
        toggleToc();
      } else if (event.key === "]") {
        event.preventDefault();
        setInfoOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [jump, toggleToc, active]);
  (0, import_react2.useEffect)(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event) => {
      if (!settingsRef.current?.contains(event.target)) setSettingsOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);
  const historyState = () => {
    try {
      return history.state || {};
    } catch {
      return {};
    }
  };
  const leaveReader = (0, import_react2.useCallback)(() => {
    if (depthRef.current > 0 && historyState()[READ_HISTORY_KEY]) {
      try {
        history.go(-depthRef.current);
        return;
      } catch {
      }
    }
    onLeaveRef.current?.();
  }, []);
  const showBars = (0, import_react2.useCallback)(() => {
    setBarsHidden(false);
    setBarsTick((tick) => tick + 1);
  }, []);
  const openSheet = (0, import_react2.useCallback)((kind) => {
    setSheet(kind);
    sheetRef.current = kind;
    try {
      const base = historyState();
      if (base[SHEET_HISTORY_KEY]) history.replaceState({ ...base, [SHEET_HISTORY_KEY]: kind }, "");
      else {
        history.pushState({ ...base, [SHEET_HISTORY_KEY]: kind, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, "");
        depthRef.current += 1;
      }
    } catch {
    }
  }, []);
  const closeSheet = (0, import_react2.useCallback)(() => {
    if (historyState()[SHEET_HISTORY_KEY]) {
      try {
        history.back();
        return;
      } catch {
      }
    }
    setSheet(null);
    sheetRef.current = null;
  }, []);
  (0, import_react2.useLayoutEffect)(() => {
    if (!phone || !active || !book) return;
    if (loadPhoneFocus()) setFull(true);
  }, [phone, active, book?.name]);
  (0, import_react2.useEffect)(() => {
    if (phone && active) return;
    setFull(false);
    setSheet(null);
    sheetRef.current = null;
    readEntryRef.current = false;
  }, [phone, active]);
  (0, import_react2.useEffect)(() => {
    if (!phone || !active || !book) {
      if (immersedRef.current) {
        immersedRef.current = false;
        dispatchImmerse(false);
      }
      return;
    }
    immersedRef.current = true;
    dispatchImmerse(true, full ? "all" : "top");
  }, [phone, active, full, book?.name]);
  (0, import_react2.useEffect)(() => () => {
    if (immersedRef.current) {
      immersedRef.current = false;
      dispatchImmerse(false);
    }
  }, []);
  (0, import_react2.useEffect)(() => {
    if (!phone || !active) return;
    return () => {
      if (depthRef.current > 0 && historyState()[READ_HISTORY_KEY]) {
        try {
          history.go(-depthRef.current);
        } catch {
        }
      }
      depthRef.current = 0;
    };
  }, [phone, active]);
  (0, import_react2.useEffect)(() => {
    if (!phone || !active || !book) return;
    if (!readEntryRef.current) {
      const base = historyState();
      if (base[READ_HISTORY_KEY] || base[FULL_HISTORY_KEY] || base[SHEET_HISTORY_KEY]) {
        try {
          depthRef.current = 1;
          history.replaceState({ [READ_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: 1, [INST_HISTORY_KEY]: instRef.current }, "");
          readEntryRef.current = true;
        } catch {
          depthRef.current = 0;
        }
      } else {
        try {
          history.pushState({ [READ_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, "");
          depthRef.current += 1;
          readEntryRef.current = true;
        } catch {
        }
      }
    }
    if (full && !historyState()[FULL_HISTORY_KEY]) {
      try {
        history.pushState({ ...historyState(), [FULL_HISTORY_KEY]: 1, [DEPTH_HISTORY_KEY]: depthRef.current + 1, [INST_HISTORY_KEY]: instRef.current }, "");
        depthRef.current += 1;
      } catch {
      }
    }
    const onPop = () => {
      const state = historyState();
      if ((state[READ_HISTORY_KEY] || state[FULL_HISTORY_KEY] || state[SHEET_HISTORY_KEY]) && state[INST_HISTORY_KEY] !== instRef.current) {
        depthRef.current = 0;
        setSheet(null);
        sheetRef.current = null;
        if (full) setFull(false);
        return;
      }
      if (typeof state[DEPTH_HISTORY_KEY] === "number") depthRef.current = state[DEPTH_HISTORY_KEY];
      else if (!state[READ_HISTORY_KEY]) depthRef.current = 0;
      const open = state[SHEET_HISTORY_KEY];
      const next = open === "toc" || open === "settings" ? open : null;
      setSheet(next);
      sheetRef.current = next;
      if (full && !state[FULL_HISTORY_KEY]) setFull(false);
      if (!state[READ_HISTORY_KEY]) onLeaveRef.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [phone, active, full, book?.name]);
  (0, import_react2.useEffect)(() => {
    if (!phone || barsHidden || sheet) return;
    const timer = window.setTimeout(() => setBarsHidden(true), BARS_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [phone, barsHidden, sheet, barsTick]);
  (0, import_react2.useEffect)(() => {
    if (!phone || !active || !book) return;
    const meta = document.querySelector('meta[name="theme-color"]');
    const reader = readerScrollRef.current?.closest(".wxl-reader") ?? null;
    if (!meta || !reader) return;
    const previous = meta.content;
    const color = cssColorToHex(getComputedStyle(reader).backgroundColor);
    if (color) meta.content = color;
    return () => {
      if (color && meta.content === color) meta.content = previous;
    };
  }, [phone, active, book?.name, prefs.background]);
  (0, import_react2.useEffect)(() => {
    if (!active || contentPhase !== "ready" || current < 0 || !chapters[current]) return;
    const pending = pendingRestoreRef.current;
    if (!pending || pending.path !== chapters[current].path) return;
    let attempts = 0;
    let settledTicks = 0;
    let interval = 0;
    const settle = () => {
      const el = readerScrollRef.current;
      if (!el || pendingRestoreRef.current !== pending) return;
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      if (max <= 0) {
        attempts += 1;
        if (attempts >= 100) {
          pendingRestoreRef.current = null;
          if (interval) window.clearInterval(interval);
        }
        return;
      }
      const desired = pending.top > 0 ? pending.top : pending.ratio * max;
      const top = Math.min(max, Math.max(0, desired));
      el.scrollTop = top;
      latestPositionRef.current = { path: pending.path, top, ratio: max > 0 ? top / max : 0 };
      setScrollPct(Math.round(latestPositionRef.current.ratio * 100));
      attempts += 1;
      settledTicks += 1;
      if (settledTicks >= 10 || attempts >= 100) {
        pendingRestoreRef.current = null;
        if (interval) window.clearInterval(interval);
      }
    };
    const firstTimer = window.setTimeout(() => {
      settle();
      interval = window.setInterval(settle, 100);
    }, 40);
    return () => {
      window.clearTimeout(firstTimer);
      if (interval) window.clearInterval(interval);
    };
  }, [active, chapters, content, contentPhase, current]);
  (0, import_react2.useEffect)(() => () => {
    window.clearTimeout(saveTimerRef.current);
    const latest = latestPositionRef.current;
    if (book?.name && latest.path) saveBookReadingProgress(book.name, latest.path, latest.top, latest.ratio, "keep");
  }, [book?.name]);
  (0, import_react2.useEffect)(() => {
    const saveLatest = () => {
      const latest = latestPositionRef.current;
      if (book?.name && latest.path) saveBookReadingProgress(book.name, latest.path, latest.top, latest.ratio, "keep");
    };
    window.addEventListener("pagehide", saveLatest);
    window.addEventListener("beforeunload", saveLatest);
    return () => {
      window.removeEventListener("pagehide", saveLatest);
      window.removeEventListener("beforeunload", saveLatest);
    };
  }, [book?.name]);
  const handleReaderScroll = (event) => {
    const el = event.currentTarget;
    const max = Math.max(0, el.scrollHeight - el.clientHeight);
    const ratio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
    const next = Math.round(ratio * 100);
    setScrollPct((previous) => previous === next ? previous : next);
    const chapter2 = chapters[current];
    if (!book || !chapter2) return;
    const top = el.scrollTop;
    latestPositionRef.current = { path: chapter2.path, top, ratio };
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveBookReadingProgress(book.name, chapter2.path, top, ratio);
    }, 180);
  };
  const jumpToHeading = (index) => {
    const headings2 = paperRef.current?.querySelectorAll(".wxl-prose h2, .wxl-prose h3, .wxl-prose h4");
    headings2?.[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const toggleFull = () => {
    if (!phone) {
      setFocusMode((value) => !value);
      return;
    }
    if (full) {
      savePhoneFocus(false);
      if (historyState()[FULL_HISTORY_KEY]) {
        try {
          history.back();
          return;
        } catch {
        }
      }
      setFull(false);
      return;
    }
    setFull(true);
    savePhoneFocus(true);
    showBars();
  };
  const nudgeFont = (delta) => {
    setPrefs((value) => ({ ...value, fontSize: clampNumber(value.fontSize + delta, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) }));
    showBars();
  };
  const handleReaderPointerDown = () => {
    selectedRef.current = String(window.getSelection?.() || "").length > 0;
  };
  const handleReaderTap = (event) => {
    const el = event.currentTarget;
    if (selectedRef.current) return;
    const target = event.target;
    if (target?.closest?.('a, button, input, select, textarea, img, svg, [role="button"], [contenteditable="true"]')) return;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(1, rect.width);
    if (x > TAP_EDGE && x < 1 - TAP_EDGE) {
      if (barsHidden) showBars();
      else setBarsHidden(true);
      return;
    }
    const step = el.clientHeight * 0.86;
    if (x >= 1 - TAP_EDGE) {
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) jump(1);
      else if (typeof el.scrollBy === "function") el.scrollBy({ top: step, behavior: "smooth" });
    } else if (el.scrollTop > 4 && typeof el.scrollBy === "function") {
      el.scrollBy({ top: -step, behavior: "smooth" });
    }
  };
  if (!book) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u5148\u9009\u62E9\u4E00\u90E8\u4F5C\u54C1", copy: "\u4ECE\u4E66\u67B6\u6253\u5F00\u4E00\u672C\u4E66\uFF0C\u6216\u5728\u9876\u90E8\u9009\u62E9\u4F5C\u54C1\u540E\u8FDB\u5165\u9605\u8BFB\u5BA4\u3002" });
  const filtered = chapters.filter((chapter2) => {
    const needle = query.trim().toLowerCase();
    return !needle || `${chapter2.number} ${chapter2.title} ${chapter2.name}`.toLowerCase().includes(needle);
  });
  const chapter = current >= 0 ? chapters[current] : null;
  const headings = markdownHeadingList(stripLeadingMarkdownTitle(content));
  const bookProgress = chapters.length === 0 ? 0 : Math.round((Math.max(0, current) + (chapter ? 1 : 0)) / chapters.length * 100);
  const fontLabel = READING_FONTS.find((font) => font.key === prefs.fontKey)?.label || READING_FONTS[0].label;
  const focused = phone ? full : focusMode;
  const workspaceClass = `wxl-read-workspace${tocCollapsed ? " is-toc-collapsed" : ""}${!infoOpen ? " is-info-collapsed" : ""}${focused ? " is-focus" : ""}${phone ? " is-phone" : ""}`;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: workspaceClass, "data-reading-surface": prefs.background, children: [
    !phone && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "wxl-chapter-rail", "aria-label": "\u5B9A\u7A3F\u7AE0\u8282\u76EE\u5F55", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-pane-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: "\u5B9A\u7A3F\u76EE\u5F55" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-count", children: [
          filtered.length,
          " / ",
          chapters.length
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-tools", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.Input,
        {
          className: "wxl-search",
          value: query,
          onChange: (event) => setQuery(event.target.value),
          placeholder: "\u7B5B\u9009\u7AE0\u8282",
          "aria-label": "\u7B5B\u9009\u7AE0\u8282",
          icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-scroll", children: [
        phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 10 }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u7AE0\u8282\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => void load() }),
        phase === "ready" && chapters.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u8FD8\u6CA1\u6709\u5B9A\u7A3F", copy: "\u628A\u53D1\u5E03\u7A3F\u653E\u8FDB\u201C\u5B9A\u7A3F\u201D\u76EE\u5F55\uFF0C\u6216\u8BA9\u6587\u5B66\u4F1A\u8BDD\u7528 wenxue_final_write \u5165\u5E93\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-chapter-list", children: filtered.map((row) => {
          const index = chapters.indexOf(row);
          return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              type: "button",
              className: `wxl-list-button${index === current ? " is-active" : ""}`,
              onClick: () => void openChapter(index),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-index", children: row.number > 0 ? String(row.number).padStart(2, "0") : "\u2014" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-copy", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-title", children: row.title || row.name }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-meta", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(row.words) }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                      "\u7EA6 ",
                      readingMinutes(row.words),
                      " \u5206\u949F"
                    ] })
                  ] })
                ] })
              ]
            },
            row.path
          );
        }) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-reader", "aria-label": "\u9605\u8BFB\u6B63\u6587", children: [
      phone ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: `wxl-reader-head is-phone${barsHidden ? " is-hidden" : ""}`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "wxl-reader-tool",
            onClick: () => sheet === "toc" ? closeSheet() : openSheet("toc"),
            "aria-label": "\u76EE\u5F55",
            "aria-expanded": sheet === "toc",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFlatListOutlineRegular, { size: 18 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-reader-head-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: chapter ? chapter.title || chapter.name : book.name }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: chapter ? `${book.name} \xB7 ${current + 1}/${chapters.length} \xB7 \u672C\u7AE0 ${scrollPct}%` : "\u9009\u62E9\u7AE0\u8282\u5F00\u59CB\u9605\u8BFB" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: `wxl-reader-tool${sheet === "settings" ? " is-active" : ""}`,
            onClick: () => sheet === "settings" ? closeSheet() : openSheet("settings"),
            "aria-label": "\u9605\u8BFB\u8BBE\u7F6E",
            "aria-expanded": sheet === "settings",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-reader-aa", children: "Aa" })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: `wxl-reader-tool${full ? " is-active" : ""}`,
            onClick: toggleFull,
            "aria-label": full ? "\u9000\u51FA\u5168\u5C4F\u9605\u8BFB" : "\u5168\u5C4F\u9605\u8BFB",
            "aria-pressed": full,
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFullscreenOutlineRegular, { size: 18 })
          }
        )
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-reader-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            className: `wxl-reader-tool${tocCollapsed ? "" : " is-active"}`,
            type: "button",
            onClick: toggleToc,
            "aria-label": tocCollapsed ? "\u663E\u793A\u76EE\u5F55" : "\u9690\u85CF\u76EE\u5F55",
            "aria-pressed": !tocCollapsed,
            title: tocCollapsed ? "\u663E\u793A\u76EE\u5F55\uFF08\u5FEB\u6377\u952E [\uFF09" : "\u9690\u85CF\u76EE\u5F55\uFF08\u5FEB\u6377\u952E [\uFF09",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { className: "wxl-reader-tool", type: "button", onClick: () => jump(-1), disabled: current <= 0, "aria-label": "\u4E0A\u4E00\u7AE0", title: "\u4E0A\u4E00\u7AE0 Alt+\u2190", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { size: 13, style: { transform: "rotate(180deg)" } }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-reader-head-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: book.name }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: chapter ? `${chapter.title || chapter.name} \xB7 ${current + 1} / ${chapters.length}` : "\u9009\u62E9\u7AE0\u8282\u5F00\u59CB\u9605\u8BFB" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-read-settings", ref: settingsRef, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              className: `wxl-reader-tool${settingsOpen ? " is-active" : ""}`,
              type: "button",
              onClick: () => setSettingsOpen((value) => !value),
              "aria-label": "\u9605\u8BFB\u8BBE\u7F6E",
              "aria-expanded": settingsOpen,
              title: "\u5B57\u4F53\u3001\u5B57\u53F7\u3001\u884C\u8DDD\u3001\u9875\u5BBD\u548C\u80CC\u666F",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-reader-aa", children: "Aa" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: prefs.fontSize })
              ]
            }
          ),
          settingsOpen && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-read-settings-panel", role: "dialog", "aria-label": "\u9605\u8BFB\u8BBE\u7F6E", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-read-settings-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u9605\u8BFB\u8BBE\u7F6E" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u81EA\u52A8\u4FDD\u5B58" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "wxl-read-setting-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5B57\u4F53" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "select",
                {
                  className: "wxl-select",
                  value: prefs.fontKey,
                  onChange: (event) => setPrefs((value) => ({ ...value, fontKey: event.target.value })),
                  "aria-label": "\u6B63\u6587\u5B57\u4F53",
                  children: READING_FONTS.map((font) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: font.key, children: font.label }, font.key))
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-read-setting-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u80CC\u666F" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-read-surfaces", role: "radiogroup", "aria-label": "\u9605\u8BFB\u80CC\u666F", children: READING_BACKGROUNDS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "button",
                {
                  type: "button",
                  role: "radio",
                  "aria-checked": prefs.background === item.key,
                  className: `wxl-read-surface is-${item.key}`,
                  onClick: () => setPrefs((value) => ({ ...value, background: item.key })),
                  title: item.label,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true" }),
                    item.label
                  ]
                },
                item.key
              )) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "wxl-read-setting-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5B57\u53F7" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("output", { children: [
                prefs.fontSize,
                "px"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "input",
                {
                  type: "range",
                  min: READING_SIZE_MIN,
                  max: READING_SIZE_MAX,
                  step: "1",
                  value: prefs.fontSize,
                  onChange: (event) => setPrefs((value) => ({ ...value, fontSize: clampNumber(event.target.value, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) })),
                  "aria-label": "\u6B63\u6587\u5B57\u53F7"
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "wxl-read-setting-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u884C\u8DDD" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("output", { children: prefs.lineHeight.toFixed(2) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "input",
                {
                  type: "range",
                  min: READING_LEADING_MIN,
                  max: READING_LEADING_MAX,
                  step: "0.02",
                  value: prefs.lineHeight,
                  onChange: (event) => setPrefs((value) => ({ ...value, lineHeight: clampNumber(event.target.value, READING_LEADING_MIN, READING_LEADING_MAX, value.lineHeight, 0.02) })),
                  "aria-label": "\u6B63\u6587\u884C\u8DDD"
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "wxl-read-setting-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u9875\u5BBD" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("output", { children: [
                prefs.pageWidth,
                "px"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "input",
                {
                  type: "range",
                  min: READING_PAGE_WIDTH_MIN,
                  max: READING_PAGE_WIDTH_MAX,
                  step: "20",
                  value: prefs.pageWidth,
                  onChange: (event) => setPrefs((value) => ({ ...value, pageWidth: clampNumber(event.target.value, READING_PAGE_WIDTH_MIN, READING_PAGE_WIDTH_MAX, value.pageWidth) })),
                  "aria-label": "\u9605\u8BFB\u9875\u9762\u5BBD\u5EA6"
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-read-settings-hint", children: "Alt + \u2190/\u2192 \u7FFB\u7AE0\uFF0C[ \u6536\u653E\u76EE\u5F55\uFF0C] \u6536\u653E\u9605\u8BFB\u4FE1\u606F\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            className: `wxl-reader-tool${infoOpen ? " is-active" : ""}`,
            type: "button",
            onClick: () => setInfoOpen((value) => !value),
            "aria-label": infoOpen ? "\u9690\u85CF\u9605\u8BFB\u4FE1\u606F" : "\u663E\u793A\u9605\u8BFB\u4FE1\u606F",
            "aria-pressed": infoOpen,
            title: "\u7AE0\u5185\u5BFC\u822A\u4E0E\u9605\u8BFB\u4FE1\u606F ]",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            className: `wxl-reader-tool${focusMode ? " is-active" : ""}`,
            type: "button",
            onClick: () => setFocusMode((value) => !value),
            "aria-label": focusMode ? "\u9000\u51FA\u4E13\u6CE8\u9605\u8BFB" : "\u4E13\u6CE8\u9605\u8BFB",
            "aria-pressed": focusMode,
            title: focusMode ? "\u9000\u51FA\u4E13\u6CE8\u9605\u8BFB" : "\u4E13\u6CE8\u9605\u8BFB",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFullscreenOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { className: "wxl-reader-tool", type: "button", onClick: () => jump(1), disabled: current < 0 || current >= chapters.length - 1, "aria-label": "\u4E0B\u4E00\u7AE0", title: "\u4E0B\u4E00\u7AE0 Alt+\u2192", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { size: 13 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "div",
        {
          className: "wxl-read-progress",
          role: "progressbar",
          "aria-label": "\u672C\u7AE0\u9605\u8BFB\u8FDB\u5EA6",
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": scrollPct,
          children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { width: `${scrollPct}%` } })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "div",
        {
          className: "wxl-reader-scroll",
          ref: readerScrollRef,
          onScroll: handleReaderScroll,
          onClick: phone ? handleReaderTap : void 0,
          onPointerDown: phone ? handleReaderPointerDown : void 0,
          children: [
            contentPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 14 }),
            contentPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u6B63\u6587\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => void openChapter(current) }),
            !chapter && contentPhase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u9009\u62E9\u4E00\u7AE0\u5F00\u59CB\u9605\u8BFB", copy: "\u9605\u8BFB\u5BA4\u53EA\u663E\u793A\u201C\u5B9A\u7A3F\u201D\u76EE\u5F55\u4E2D\u7684\u53D1\u5E03\u7248\u672C\uFF0C\u4E0D\u6DF7\u5165\u8349\u7A3F\u3002" }),
            chapter && contentPhase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "article",
              {
                className: "wxl-paper",
                ref: paperRef,
                style: {
                  "--wxl-reading-width": `${prefs.pageWidth}px`,
                  "--wxl-reading-font": readingFontStack(prefs.fontKey),
                  // 壳随包宋体就绪后，「书宋」（--wxl-serif）在纸面上换成它
                  ...shellFonts.has("song") ? { "--wxl-serif": SHELL_SERIF_STACK } : {}
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-paper-kicker", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: chapter.number > 0 ? `\u7B2C ${chapter.number} \u7AE0` : "\u7AE0\u8282" }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(chapter.words) }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                      "\u7EA6 ",
                      readingMinutes(chapter.words),
                      " \u5206\u949F"
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { children: chapter.title || chapter.name }),
                  book && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-chapter-images", "aria-label": "\u672C\u7AE0\u63D2\u56FE", hidden: illustrationCount === 0, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-chapter-images-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u672C\u7AE0\u63D2\u56FE" }),
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("em", { children: [
                        illustrationCount,
                        " \u5F20 \xB7 \u70B9\u5F00\u770B\u539F\u56FE"
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ChapterImagesStrip, { book: book.name, chapter: chapter.path, onCount: setIllustrationCount })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-prose", style: { "--wxl-reader-size": `${prefs.fontSize}px`, "--wxl-reader-leading": prefs.lineHeight }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.MarkdownText, { text: stripLeadingMarkdownTitle(content), labels: WENXUE_MARKDOWN_LABELS }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-reader-foot", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-read-nav", disabled: current <= 0, onClick: () => void openChapter(current - 1), children: current > 0 ? `\u4E0A\u4E00\u7AE0\uFF1A${chapters[current - 1].title}` : "\u5DF2\u662F\u7B2C\u4E00\u7AE0" }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-read-nav", disabled: current < 0 || current >= chapters.length - 1, onClick: () => void openChapter(current + 1), children: current < chapters.length - 1 ? `\u4E0B\u4E00\u7AE0\uFF1A${chapters[current + 1].title}` : "\u5DF2\u662F\u6700\u540E\u4E00\u7AE0" })
                  ] })
                ]
              }
            )
          ]
        }
      ),
      phone ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: `wxl-read-dock${barsHidden ? " is-hidden" : ""}`, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "wxl-dock-btn", onClick: () => jump(-1), disabled: current <= 0, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronLeftOutlineRegular, { size: 16 }),
          "\u4E0A\u4E00\u7AE0"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-dock-size", role: "group", "aria-label": "\u6B63\u6587\u5B57\u53F7", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "wxl-dock-step",
              onClick: () => nudgeFont(-1),
              disabled: prefs.fontSize <= READING_SIZE_MIN,
              "aria-label": "\u51CF\u5C0F\u5B57\u53F7",
              children: "A\u2212"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: prefs.fontSize }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "wxl-dock-step",
              onClick: () => nudgeFont(1),
              disabled: prefs.fontSize >= READING_SIZE_MAX,
              "aria-label": "\u589E\u5927\u5B57\u53F7",
              children: "A+"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "wxl-dock-btn", onClick: () => jump(1), disabled: current < 0 || current >= chapters.length - 1, children: [
          "\u4E0B\u4E00\u7AE0",
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { size: 16 })
        ] })
      ] }) : null
    ] }),
    !phone && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "wxl-read-aside", "aria-label": "\u9605\u8BFB\u4FE1\u606F", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-pane-head", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: "\u9605\u8BFB\u4FE1\u606F" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-body", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-aside-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u4F5C\u54C1\u8FDB\u5EA6" }),
          [
            ["\u7AE0\u8282", formatNumber(book.chapters)],
            ["\u5B9A\u7A3F", formatNumber(book.finals)],
            ["\u6B63\u6587", formatWords(book.words)],
            ["\u89D2\u8272\u5361", formatNumber(book.characters)]
          ].map(([label, value]) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: label }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: value })
          ] }, label))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-aside-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u5F53\u524D\u7AE0\u8282" }),
          chapter ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u7AE0\u5E8F" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                current + 1,
                "/",
                chapters.length
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5B57\u6570" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: formatNumber(chapter.words) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u9884\u8BA1" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                readingMinutes(chapter.words),
                " \u5206"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u7AE0\u5185" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                scrollPct,
                "%"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-aside-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5168\u4E66" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                bookProgress,
                "%"
              ] })
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-aside-note", children: "\u4ECE\u76EE\u5F55\u9009\u62E9\u4E00\u7AE0\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-aside-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u7AE0\u5185\u5BFC\u822A" }),
          headings.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-read-outline", children: headings.map((heading, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              style: { "--wxl-outline-level": heading.level - 1 },
              onClick: () => jumpToHeading(index),
              title: heading.title,
              children: heading.title
            },
            `${heading.title}:${index}`
          )) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-aside-note", children: "\u672C\u7AE0\u6CA1\u6709\u5C0F\u6807\u9898\uFF0C\u6B63\u6587\u8FDE\u7EED\u9605\u8BFB\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-aside-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u5F53\u524D\u6392\u7248" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("p", { className: "wxl-aside-note", children: [
            fontLabel,
            " \xB7 ",
            prefs.fontSize,
            "px \xB7 \u884C\u8DDD ",
            prefs.lineHeight.toFixed(2),
            " \xB7 \u9875\u5BBD ",
            prefs.pageWidth,
            "px"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-aside-card", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u8BF4\u660E" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-aside-note", children: "\u9605\u8BFB\u5BA4\u53EA\u6536\u201C\u5B9A\u7A3F\u201D\u76EE\u5F55\u3002\u8349\u7A3F\u3001\u89D2\u8272\u548C\u8BBE\u5B9A\u4ECD\u5728\u5404\u81EA\u5DE5\u4F5C\u9762\u4E2D\u7EF4\u62A4\u3002" })
        ] })
      ] })
    ] }),
    phone && sheet ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      ReaderSheet,
      {
        kind: sheet,
        book,
        rows: filtered,
        chapters,
        phase,
        error,
        query,
        onQuery: setQuery,
        current,
        chapter,
        headings,
        scrollPct,
        bookProgress,
        prefs,
        onPrefs: setPrefs,
        onPick: (index) => {
          void openChapter(index);
          closeSheet();
        },
        onOutline: (index) => {
          closeSheet();
          jumpToHeading(index);
        },
        onShelf: leaveReader,
        onClose: closeSheet
      }
    ) : null
  ] });
}
function ReaderSheet(props) {
  const { prefs, onPrefs } = props;
  const [segment, setSegment] = (0, import_react2.useState)("chapters");
  const bodyRef = (0, import_react2.useRef)(null);
  useShellFonts(["song", "kai"]);
  (0, import_react2.useEffect)(() => {
    bodyRef.current?.querySelector(".is-active")?.scrollIntoView({ block: "center" });
  }, [props.kind, segment]);
  const patch = (change) => onPrefs((value) => ({ ...value, ...change }));
  const nudgeSize = (delta) => onPrefs((value) => ({ ...value, fontSize: clampNumber(value.fontSize + delta, READING_SIZE_MIN, READING_SIZE_MAX, value.fontSize) }));
  const fontChips = readingFontGroups().filter((group) => group.length > 0).map((group) => group.includes(prefs.fontKey) ? prefs.fontKey : group[0]);
  const showFonts = fontChips.length > 1;
  if (props.kind === "toc") {
    const outline = segment === "outline" && !!props.chapter && props.headings.length > 0;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-layer", onClick: (event) => {
      if (event.target === event.currentTarget) props.onClose();
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-scrim", onClick: props.onClose }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet", role: "dialog", "aria-modal": "true", "aria-label": "\u76EE\u5F55", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-grab", "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: props.book.name }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
              props.chapters.length,
              " \u7AE0 \xB7 \u5168\u4E66 ",
              props.bookProgress,
              "%"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "wxl-sheet-tool", onClick: props.onShelf, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 16 }),
            "\u4E66\u67B6"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-sheet-tool", onClick: props.onClose, "aria-label": "\u6536\u8D77\u76EE\u5F55", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCloseOutlineRegular, { size: 18 }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-tools", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Input,
          {
            className: "wxl-search",
            value: props.query,
            onChange: (event) => props.onQuery(event.target.value),
            placeholder: "\u7B5B\u9009\u7AE0\u8282",
            "aria-label": "\u7B5B\u9009\u7AE0\u8282",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
          }
        ) }),
        props.chapter && props.headings.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-seg", role: "tablist", "aria-label": "\u76EE\u5F55\u7C7B\u578B", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", role: "tab", "aria-selected": !outline, onClick: () => setSegment("chapters"), children: [
            "\u7AE0\u8282 ",
            props.rows.length
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", role: "tab", "aria-selected": outline, onClick: () => setSegment("outline"), children: [
            "\u672C\u7AE0\u5C0F\u8282 ",
            props.headings.length
          ] })
        ] }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-body", ref: bodyRef, children: outline ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-read-outline", children: props.headings.map((heading, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            style: { "--wxl-outline-level": heading.level - 1 },
            onClick: () => props.onOutline(index),
            children: heading.title
          },
          `${heading.title}:${index}`
        )) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
          props.phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 8 }),
          props.phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u7AE0\u8282\u8BFB\u53D6\u5931\u8D25", copy: props.error }),
          props.phase === "ready" && props.chapters.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u8FD8\u6CA1\u6709\u5B9A\u7A3F", copy: "\u628A\u53D1\u5E03\u7A3F\u653E\u8FDB\u201C\u5B9A\u7A3F\u201D\u76EE\u5F55\uFF0C\u6216\u8BA9\u6587\u5B66\u4F1A\u8BDD\u7528 wenxue_final_write \u5165\u5E93\u3002" }),
          props.phase === "ready" && props.rows.length === 0 && props.chapters.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u6CA1\u6709\u5339\u914D\u7684\u7AE0\u8282", copy: "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u7A7A\u7B5B\u9009\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-chapter-list", children: props.rows.map((row) => {
            const index = props.chapters.indexOf(row);
            return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "button",
              {
                type: "button",
                className: `wxl-list-button${index === props.current ? " is-active" : ""}`,
                onClick: () => props.onPick(index),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-index", children: row.number > 0 ? String(row.number).padStart(2, "0") : "\u2014" }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-copy", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-title", children: row.title || row.name }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-meta", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(row.words) }),
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                        "\u7EA6 ",
                        readingMinutes(row.words),
                        " \u5206\u949F"
                      ] })
                    ] })
                  ] })
                ]
              },
              row.path
            );
          }) })
        ] }) })
      ] })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-layer", onClick: (event) => {
    if (event.target === event.currentTarget) props.onClose();
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-scrim", onClick: props.onClose }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet", role: "dialog", "aria-modal": "true", "aria-label": "\u9605\u8BFB\u8BBE\u7F6E", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-sheet-grab", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u9605\u8BFB\u8BBE\u7F6E" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u81EA\u52A8\u4FDD\u5B58" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-sheet-tool", onClick: props.onClose, "aria-label": "\u6536\u8D77\u9605\u8BFB\u8BBE\u7F6E", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCloseOutlineRegular, { size: 18 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-body", children: [
        showFonts ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-sheet-label", children: "\u5B57\u4F53" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-chips", role: "radiogroup", "aria-label": "\u6B63\u6587\u5B57\u4F53", children: fontChips.map((key) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              role: "radio",
              "aria-checked": prefs.fontKey === key,
              className: "wxl-chip",
              onClick: () => patch({ fontKey: key }),
              children: READING_FONTS.find((font) => font.key === key)?.label
            },
            key
          )) })
        ] }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-sheet-label", children: "\u80CC\u666F" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-chips", role: "radiogroup", "aria-label": "\u9605\u8BFB\u80CC\u666F", children: READING_BACKGROUNDS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              type: "button",
              role: "radio",
              "aria-checked": prefs.background === item.key,
              className: `wxl-chip is-surface-${item.key}`,
              onClick: () => patch({ background: item.key }),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-chip-swatch", "aria-hidden": "true" }),
                item.label
              ]
            },
            item.key
          )) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-sheet-label", children: "\u5B57\u53F7" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-step", onClick: () => nudgeSize(-1), disabled: prefs.fontSize <= READING_SIZE_MIN, "aria-label": "\u51CF\u5C0F\u5B57\u53F7", children: "A\u2212" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "range",
              min: READING_SIZE_MIN,
              max: READING_SIZE_MAX,
              step: "1",
              value: prefs.fontSize,
              onChange: (event) => patch({ fontSize: clampNumber(event.target.value, READING_SIZE_MIN, READING_SIZE_MAX, prefs.fontSize) }),
              "aria-label": "\u6B63\u6587\u5B57\u53F7"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-step", onClick: () => nudgeSize(1), disabled: prefs.fontSize >= READING_SIZE_MAX, "aria-label": "\u589E\u5927\u5B57\u53F7", children: "A+" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("output", { children: [
            prefs.fontSize,
            "px"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-sheet-label", children: "\u884C\u8DDD" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "range",
              min: READING_LEADING_MIN,
              max: READING_LEADING_MAX,
              step: "0.02",
              value: prefs.lineHeight,
              onChange: (event) => patch({ lineHeight: clampNumber(event.target.value, READING_LEADING_MIN, READING_LEADING_MAX, prefs.lineHeight, 0.02) }),
              "aria-label": "\u6B63\u6587\u884C\u8DDD"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("output", { children: prefs.lineHeight.toFixed(2) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-sheet-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-sheet-label", children: "\u8FDB\u5EA6" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-sheet-note", children: [
            "\u672C\u7AE0 ",
            props.scrollPct,
            "%",
            props.chapter ? ` \xB7 ${props.current + 1}/${props.chapters.length} \u7AE0` : "",
            " \xB7 \u5168\u4E66 ",
            props.bookProgress,
            "%"
          ] })
        ] })
      ] })
    ] })
  ] });
}
function CharacterPortrait({
  mode,
  id,
  name,
  book,
  characterPath,
  profile,
  canSave
}) {
  const [src, setSrc] = (0, import_react2.useState)("");
  const [generated, setGenerated] = (0, import_react2.useState)(false);
  const [generating, setGenerating] = (0, import_react2.useState)(false);
  const [saving, setSaving] = (0, import_react2.useState)(false);
  const [savedPath, setSavedPath] = (0, import_react2.useState)("");
  const [error, setError] = (0, import_react2.useState)("");
  const abortRef = (0, import_react2.useRef)(null);
  (0, import_react2.useEffect)(() => {
    let alive = true;
    abortRef.current?.abort();
    setGenerating(false);
    setSrc("");
    setGenerated(false);
    setSavedPath("");
    setError("");
    if (!name) return () => {
      alive = false;
    };
    if (mode === "library" && id) {
      api(`/portrait?id=${encodeURIComponent(id)}`).then((payload) => {
        if (alive) setSrc(payload.url || "");
      }).catch(() => {
        if (alive) setSrc("");
      });
    } else if (mode === "book" && book && characterPath) {
      const params = new URLSearchParams({ book, character: characterPath });
      api(`/book-portrait?${params.toString()}`).then((payload) => {
        if (!alive) return;
        setSrc(payload.url || "");
        setSavedPath(payload.path || "");
      }).catch(() => {
        if (alive) setSrc("");
      });
    }
    return () => {
      alive = false;
    };
  }, [mode, id, book, characterPath, name]);
  (0, import_react2.useEffect)(() => () => abortRef.current?.abort(), []);
  const generate = async () => {
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setGenerating(true);
    setError("");
    try {
      const payload = await api("/portrait/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source: mode,
          id: id || "",
          book: book || "",
          characterPath: characterPath || "",
          profile
        }),
        signal: controller.signal
      });
      setSrc(payload.url || "");
      setGenerated(true);
      setSavedPath("");
    } catch (reason) {
      if (reason?.name !== "AbortError") setError(messageOf2(reason));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setGenerating(false);
      }
    }
  };
  const save = async () => {
    if (!src || !book || !characterPath) return;
    setSaving(true);
    setError("");
    try {
      const payload = await api("/book-portrait/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ book, characterPath, dataUrl: src })
      });
      setSavedPath(payload.path || "");
      setGenerated(false);
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaving(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-portrait-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: `wxl-portrait${generating ? " is-generating" : ""}`, children: [
      src ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { src, alt: `${name}\u7684\u7ACB\u7ED8` }) : initials(name),
      generating && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-portrait-loading", role: "status", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSparkleRegular, { size: 17 }),
        "\u751F\u6210\u4E2D"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-portrait-tools", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: "wxl-portrait-button is-primary",
          disabled: generating || saving,
          onClick: () => void generate(),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSparkleRegular, { size: 11 }),
            generating ? "\u751F\u6210\u4E2D" : "AI \u751F\u6210\u5267\u7167"
          ]
        }
      ),
      generating && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-portrait-button", onClick: () => abortRef.current?.abort(), children: "\u53D6\u6D88" }),
      !generating && generated && canSave && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-portrait-button", disabled: saving, onClick: () => void save(), children: saving ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58\u5230\u672C\u4E66" })
    ] }),
    generating && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-portrait-note", children: "\u672C\u5730\u6A21\u578B\u901A\u5E38\u9700\u8981 15\u201340 \u79D2" }),
    !generating && generated && !canSave && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-portrait-note", children: "\u53EA\u8BFB\u9884\u89C8\uFF0C\u4E0D\u5199\u56DE\u5171\u7528\u89D2\u8272\u5E93" }),
    !generating && savedPath && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-portrait-note", title: savedPath, children: [
      "\u5DF2\u4FDD\u5B58 \xB7 ",
      savedPath.split("/").pop()
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-portrait-error", role: "alert", children: error })
  ] });
}
function SharedCharacterDetail({ item, phase, error, onRetry }) {
  if (phase === "loading") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 12 });
  if (phase === "failed") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u89D2\u8272\u8BE6\u60C5\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry });
  if (!item) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u9009\u62E9\u4E00\u4E2A\u89D2\u8272", copy: "\u4ECE\u5DE6\u4FA7\u89D2\u8272\u7D22\u5F15\u9009\u62E9\u89D2\u8272\uFF0C\u67E5\u770B\u6863\u6848\u3001\u5173\u7CFB\u4E0E\u53F0\u8BCD\u6837\u4F8B\u3002" });
  const sections = [
    ["\u80CC\u666F", item.background],
    ["\u6027\u683C", item.personality],
    ["\u5916\u8C8C", item.appearance],
    ["\u4F53\u578B", item.figure],
    ["\u52A8\u673A", item.motivation],
    ["\u4EBA\u7269\u5F27\u7EBF", item.arc],
    ["\u5F53\u524D\u72B6\u6001", statusLabel(item.status)],
    ["\u5907\u6CE8", item.notes]
  ].filter(([, value]) => String(value || "").trim());
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-detail", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-hero", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        CharacterPortrait,
        {
          mode: "library",
          id: item.id,
          name: item.name,
          profile: {
            name: item.name,
            gender: item.gender,
            age: item.age,
            appearance: item.appearance,
            figure: item.figure,
            personality: item.personality,
            tags: item.tags
          },
          canSave: false
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-feature-kicker", children: [
          "CHARACTER DOSSIER \xB7 ",
          kindLabel(item.kind)
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { children: item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-document-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: roleLabel(item.roleType) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: item.gender || "\u6027\u522B\u672A\u8BB0" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: item.age || "\u5E74\u9F84\u672A\u8BB0" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: statusLabel(item.status) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-tag-row", children: (item.tags || []).map((tag) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-tag", children: tag }, tag)) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-summary", children: item.background || item.personality || "\u8FD9\u4EFD\u89D2\u8272\u6863\u6848\u8FD8\u6CA1\u6709\u6458\u8981\u3002" })
      ] })
    ] }),
    sections.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-character-sections", children: sections.map(([label, value]) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-character-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: label }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: value })
    ] }, label)) }),
    item.dialogueSamples && item.dialogueSamples.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-character-section", style: { marginTop: 8 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: "\u53F0\u8BCD\u6837\u4F8B" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: item.dialogueSamples.map((line) => `\u201C${line}\u201D`).join("\n") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-readonly", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCheckCircleOutlineRegular, { size: 13 }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "Gaea \u89D2\u8272\u5E93\u5728 V5 \u53EA\u8BFB\u3002\u5199\u5165\u4ECD\u7531 V4 \u89D2\u8272\u9762\u677F\u7EF4\u62A4\uFF1B\u672C\u4E66\u89D2\u8272\u5361\u8D70\u6587\u5B66\u4F1A\u8BDD\u7684 wenxue_character_* \u5DE5\u5177\u3002" })
    ] })
  ] });
}
function RelationshipGraphOverlay({
  bookName,
  character,
  onClose,
  onOpenCharacter
}) {
  const [nodes, setNodes] = (0, import_react2.useState)([]);
  const [edges, setEdges] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [error, setError] = (0, import_react2.useState)("");
  const load = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setError("");
    try {
      const params = new URLSearchParams({ book: bookName, path: character.path });
      const payload = await api(`/book-relationship-graph?${params.toString()}`);
      setNodes(payload.nodes || []);
      setEdges(payload.edges || []);
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [bookName, character.path]);
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load]);
  (0, import_react2.useEffect)(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  const layout = (0, import_react2.useMemo)(() => {
    const center = nodes.find((node) => node.center) || nodes[0];
    const related = nodes.filter((node) => node.path !== center?.path);
    const positions = /* @__PURE__ */ new Map();
    if (center) positions.set(center.path, { x: 450, y: 280 });
    if (related.length > 0) {
      if (related.length === 2) {
        const angles = [-Math.PI * 2 / 3, Math.PI / 6];
        angles.forEach((angle, index) => {
          positions.set(related[index].path, {
            x: 450 + Math.cos(angle) * 205,
            y: 280 + Math.sin(angle) * (205 * 0.82)
          });
        });
      } else {
        const rings = related.length <= 8 ? [{ count: related.length, radius: 205, offset: -Math.PI / 2 }] : [
          { count: Math.min(5, related.length), radius: 132, offset: -Math.PI / 2 },
          { count: related.length - Math.min(5, related.length), radius: 228, offset: -Math.PI / 2 + Math.PI / 12 }
        ];
        let index = 0;
        for (const ring of rings) {
          for (let i = 0; i < ring.count; i += 1) {
            const angle = ring.offset + Math.PI * 2 * i / Math.max(1, ring.count);
            positions.set(related[index].path, {
              x: 450 + Math.cos(angle) * ring.radius,
              y: 280 + Math.sin(angle) * (ring.radius * 0.82)
            });
            index += 1;
          }
        }
      }
    }
    return { center, related, positions };
  }, [nodes]);
  const edgeLines = edges.flatMap((edge, index) => {
    const source = layout.positions.get(edge.source);
    const target = layout.positions.get(edge.target);
    if (!source || !target) return [];
    const direct = layout.center && (edge.source === layout.center.path || edge.target === layout.center.path);
    return [{ ...edge, source, target, direct, key: `${edge.source}:${edge.target}:${index}` }];
  });
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-relationship-overlay", role: "dialog", "aria-modal": "true", "aria-label": `${character.name}\u7684\u5173\u7CFB\u8C31`, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-relationship-sheet", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "wxl-relationship-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconShareOutlineRegular, { size: 17 }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-relationship-head-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
          "\u5173\u7CFB\u8C31 \xB7 ",
          character.name
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: phase === "ready" ? `${layout.related.length} \u4E2A\u76F4\u63A5\u5173\u8054\u89D2\u8272` : "\u672C\u4E66\u89D2\u8272\u5173\u7CFB\u62D3\u6251" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-relationship-close", onClick: onClose, "aria-label": "\u5173\u95ED\u5173\u7CFB\u8C31", children: "\xD7" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-relationship-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-relationship-canvas", children: [
        phase === "ready" && nodes.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("svg", { className: "wxl-relationship-svg", viewBox: "0 0 900 560", preserveAspectRatio: "none", "aria-hidden": "true", children: edgeLines.map((edge) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "line",
            {
              className: `wxl-relationship-edge${edge.direct ? "" : " is-secondary"}`,
              x1: edge.source.x,
              y1: edge.source.y,
              x2: edge.target.x,
              y2: edge.target.y
            },
            edge.key
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-relationship-caption", children: "\u672C\u4E66\u89D2\u8272 \xB7 \u4E00\u8DF3\u5173\u7CFB" }),
          nodes.map((node) => {
            const point = layout.positions.get(node.path);
            if (!point) return null;
            return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "button",
              {
                type: "button",
                className: `wxl-relationship-node${node.center ? " is-center" : ""}${!node.center && layout.related.length > 8 ? " is-dense" : ""}`,
                style: { left: `${point.x / 900 * 100}%`, top: `${point.y / 560 * 100}%` },
                onClick: () => {
                  if (!node.center) onOpenCharacter(node.path);
                },
                title: node.center ? `${node.name}\uFF0C\u5F53\u524D\u89D2\u8272` : `${node.name}${node.relation ? `\uFF1A${node.relation}` : ""}`,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-relationship-node-name", children: node.name }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-relationship-node-meta", children: node.center ? "\u5F53\u524D\u89D2\u8272" : `\u5173\u7CFB ${node.degree}` })
                ]
              },
              node.path
            );
          })
        ] }),
        phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 7 }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u5173\u7CFB\u8C31\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => void load() }),
        phase === "ready" && nodes.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-relationship-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconShareOutlineRegular, { size: 22 }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u8FD8\u6CA1\u6709\u53EF\u8FDE\u7EBF\u7684\u89D2\u8272" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: "\u5728\u8FD9\u5F20\u89D2\u8272\u5361\u7684\u201C\u5173\u7CFB\u201D\u5C0F\u8282\u5199\u4E0B\u300C\u89D2\u8272\u540D\uFF1A\u5173\u7CFB\u8BF4\u660E\u300D\uFF0C\u5373\u53EF\u751F\u6210\u62D3\u6251\u56FE\u3002" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "wxl-relationship-inspector", "aria-label": "\u5173\u7CFB\u8C31\u56FE\u4F8B", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u5173\u8054\u89D2\u8272" }),
        phase === "ready" && layout.related.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-relationship-list", children: layout.related.map((node) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "wxl-relationship-item",
            onClick: () => onOpenCharacter(node.path),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
                node.name,
                " \xB7 ",
                node.degree,
                " \u6761\u5173\u7CFB"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: node.relation || node.excerpt || "\u89D2\u8272\u5361\u4E4B\u95F4\u5DF2\u5EFA\u7ACB\u5173\u8054" })
            ]
          },
          node.path
        )) }),
        phase === "ready" && layout.related.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-aside-note", children: "\u5F53\u524D\u89D2\u8272\u5361\u5C1A\u672A\u8BB0\u5F55\u6709\u540D\u79F0\u7684\u5173\u8054\u89D2\u8272\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { children: "\u8FDE\u7EBF\u8BF4\u660E" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-aside-note", children: "\u5B9E\u7EBF\u4E3A\u5F53\u524D\u89D2\u8272\u7684\u76F4\u63A5\u5173\u8054\uFF0C\u865A\u7EBF\u4E3A\u5173\u8054\u89D2\u8272\u4E4B\u95F4\u7684\u8865\u5145\u5173\u7CFB\u3002\u70B9\u51FB\u4EFB\u4E00\u89D2\u8272\u53EF\u5207\u6362\u6863\u6848\u3002" })
      ] })
    ] })
  ] }) });
}
function BookCharacterDetail({ book, item, content, phase, error, onRetry, onOpenRelationships }) {
  const parsed = (0, import_react2.useMemo)(
    () => parseBookCharacter(content, item?.name || "\u89D2\u8272\u5361"),
    [content, item?.path, item?.name]
  );
  const portraitProfile = (0, import_react2.useMemo)(() => bookCharacterPortraitProfile(parsed), [parsed]);
  const [expanded, setExpanded] = (0, import_react2.useState)(/* @__PURE__ */ new Set());
  (0, import_react2.useEffect)(() => {
    setExpanded(/* @__PURE__ */ new Set());
  }, [item?.path, content]);
  if (!item) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u9009\u62E9\u4E00\u4E2A\u672C\u4E66\u89D2\u8272", copy: "\u672C\u4E66\u89D2\u8272\u5361\u4F4D\u4E8E\u4E66\u76EE\u5F55\u7684\u201C\u89D2\u8272\u201D\u6587\u4EF6\u5939\u3002" });
  if (phase === "loading") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 12 });
  if (phase === "failed") return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u89D2\u8272\u5361\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry });
  const setting = parsed.sections.find((section) => section.title === "\u8BBE\u5B9A")?.lines[0];
  const summary = parsed.intro || setting || "\u8FD9\u4EFD\u89D2\u8272\u6863\u6848\u8FD8\u6CA1\u6709\u6458\u8981\u3002";
  const flip = (title) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-detail", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-hero", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        CharacterPortrait,
        {
          mode: "book",
          name: parsed.name || item.name,
          book: book?.name,
          characterPath: item.path,
          profile: portraitProfile,
          canSave: Boolean(book)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-feature-kicker", children: "BOOK CHARACTER \xB7 \u672C\u4E66\u89D2\u8272" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { children: parsed.name || item.name }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-document-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(item.words) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatDate(item.modTime) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            parsed.sections.length,
            " \u4E2A\u6863\u6848\u5C0F\u8282"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "wxl-relationship-trigger", onClick: onOpenRelationships, "aria-haspopup": "dialog", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconShareOutlineRegular, { size: 12 }),
          "\u5173\u7CFB\u8C31"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-tag-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-tag", children: "\u672C\u4E66\u89D2\u8272" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-tag neutral", children: "\u672C\u5730\u89D2\u8272\u5361" }),
          parsed.sections.slice(0, 4).map((section) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-tag neutral", children: section.title }, section.title))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "wxl-summary", children: cleanExcerpt(summary) })
      ] })
    ] }),
    parsed.sections.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-character-sections", children: parsed.sections.map((section) => {
      const open = expanded.has(section.title);
      const textLength = section.lines.join("").length;
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-character-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: section.title }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: `wxl-character-section-copy${open ? " is-expanded" : ""}`, children: section.lines.length > 0 ? section.lines.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(NarrativeInline, { text: line }) }, index)) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: "\u8FD9\u4E00\u8282\u5C1A\u672A\u586B\u5199\u3002" }) }),
        textLength > 120 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "wxl-character-section-toggle", onClick: () => flip(section.title), children: open ? "\u6536\u8D77\u672C\u8282" : "\u5C55\u5F00\u672C\u8282" })
      ] }, section.title);
    }) })
  ] });
}
function CharactersWorkspace({ book, refreshKey }) {
  const [mode, setMode] = (0, import_react2.useState)("library");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [kind, setKind] = (0, import_react2.useState)("");
  const [items, setItems] = (0, import_react2.useState)([]);
  const [total, setTotal] = (0, import_react2.useState)(0);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [error, setError] = (0, import_react2.useState)("");
  const [selectedId, setSelectedId] = (0, import_react2.useState)("");
  const [detail, setDetail] = (0, import_react2.useState)(null);
  const [detailPhase, setDetailPhase] = (0, import_react2.useState)("idle");
  const [detailNonce, setDetailNonce] = (0, import_react2.useState)(0);
  const [bookCards, setBookCards] = (0, import_react2.useState)([]);
  const [selectedPath, setSelectedPath] = (0, import_react2.useState)("");
  const [bookContent, setBookContent] = (0, import_react2.useState)("");
  const [bookPhase, setBookPhase] = (0, import_react2.useState)("idle");
  const [relationshipOpen, setRelationshipOpen] = (0, import_react2.useState)(false);
  const loadLibrary = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setError("");
    try {
      const params = new URLSearchParams({ query, kind, limit: "50", offset: "0" });
      const payload = await api(`/characters?${params.toString()}`);
      const rows = payload.characters || [];
      setItems(rows);
      setTotal(payload.total || rows.length);
      setSelectedId((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id || "");
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [query, kind]);
  const loadBookCards = (0, import_react2.useCallback)(async () => {
    if (!book) {
      setBookCards([]);
      setPhase("idle");
      return;
    }
    setPhase("loading");
    setError("");
    try {
      const payload = await api(`/book-characters?book=${encodeURIComponent(book.name)}`);
      const rows = payload.cards || [];
      setBookCards(rows);
      setSelectedPath((current) => rows.some((row) => row.path === current) ? current : rows[0]?.path || "");
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [book?.name]);
  (0, import_react2.useEffect)(() => {
    if (mode === "library") {
      const timer = window.setTimeout(() => void loadLibrary(), query.trim() ? 220 : 0);
      return () => window.clearTimeout(timer);
    }
    void loadBookCards();
  }, [mode, loadLibrary, loadBookCards, refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (mode !== "library" || !selectedId) {
      setDetail(null);
      setDetailPhase("idle");
      return;
    }
    let alive = true;
    setDetailPhase("loading");
    api(`/character?id=${encodeURIComponent(selectedId)}`).then((payload) => {
      if (!alive) return;
      setDetail(payload.character);
      setDetailPhase("ready");
    }).catch((reason) => {
      if (!alive) return;
      setError(messageOf2(reason));
      setDetailPhase("failed");
    });
    return () => {
      alive = false;
    };
  }, [mode, selectedId, detailNonce]);
  const openBookCard = async (row) => {
    if (!book) return;
    setSelectedPath(row.path);
    setBookPhase("loading");
    setError("");
    try {
      const payload = await api(`/book-character?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(row.path)}`);
      setBookContent(payload.content || "");
      setBookPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setBookPhase("failed");
    }
  };
  (0, import_react2.useEffect)(() => {
    if (mode === "book" && selectedPath) {
      const row = bookCards.find((item) => item.path === selectedPath);
      if (row) void openBookCard(row);
    }
  }, [mode, selectedPath, bookCards.length]);
  (0, import_react2.useEffect)(() => {
    setRelationshipOpen(false);
  }, [mode, selectedPath]);
  const activeBookCard = bookCards.find((item) => item.path === selectedPath) || null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-character-workspace", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "wxl-list-pane", "aria-label": mode === "library" ? "Gaea \u89D2\u8272\u5E93\u7D22\u5F15" : "\u672C\u4E66\u89D2\u8272\u5361\u7D22\u5F15", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-pane-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: mode === "library" ? "Gaea \u89D2\u8272\u5E93" : "\u672C\u4E66\u89D2\u8272\u5361" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-count", children: mode === "library" ? total : bookCards.length })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-mode-tabs", role: "tablist", "aria-label": "\u89D2\u8272\u6765\u6E90", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", role: "tab", className: "wxl-mode-tab", "aria-selected": mode === "library", onClick: () => setMode("library"), children: "\u5171\u7528\u89D2\u8272\u5E93" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", role: "tab", className: "wxl-mode-tab", "aria-selected": mode === "book", onClick: () => setMode("book"), children: "\u672C\u4E66\u89D2\u8272" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-tools", children: mode === "library" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Input,
          {
            className: "wxl-search",
            value: query,
            onChange: (event) => setQuery(event.target.value),
            placeholder: "\u641C\u7D22\u540D\u79F0\u3001\u6807\u7B7E\u3001\u6027\u683C",
            "aria-label": "\u641C\u7D22\u89D2\u8272\u5E93",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { marginTop: 6 }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("select", { className: "wxl-select", value: kind, onChange: (event) => setKind(event.target.value), "aria-label": "\u89D2\u8272\u7C7B\u578B", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: "\u5168\u90E8\u7C7B\u578B" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "assistant", children: "\u52A9\u624B" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "custom", children: "\u81EA\u5EFA" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "builtin", children: "\u5185\u7F6E" })
        ] }) })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-count", children: book ? `\u300A${book.name}\u300B` : "\u5148\u9009\u62E9\u4F5C\u54C1" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-scroll", children: [
        phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 10 }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u89D2\u8272\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => mode === "library" ? void loadLibrary() : void loadBookCards() }),
        mode === "library" && phase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-character-list", children: items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: `wxl-list-button${selectedId === item.id ? " is-active" : ""}`,
            onClick: () => setSelectedId(item.id),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-index", children: initials(item.name) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-title", children: item.name }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: kindLabel(item.kind) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: roleLabel(item.roleType) }),
                  item.gender && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: item.gender })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-excerpt", children: item.personality || item.background || "\u5C1A\u672A\u586B\u5199\u89D2\u8272\u6458\u8981" })
              ] })
            ]
          },
          item.id
        )) }),
        mode === "book" && !book && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u5148\u9009\u62E9\u4F5C\u54C1", copy: "\u4ECE\u4E66\u67B6\u9009\u62E9\u4E00\u672C\u4E66\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u4E66\u76EE\u5F55\u201C\u89D2\u8272\u201D\u4E2D\u7684\u89D2\u8272\u5361\u3002" }),
        mode === "book" && book && phase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-character-list", children: bookCards.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: `wxl-list-button${selectedPath === item.path ? " is-active" : ""}`,
            onClick: () => void openBookCard(item),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-index", children: initials(item.name) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-title", children: item.name }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(item.words) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatDate(item.modTime) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-excerpt", children: cleanExcerpt(item.excerpt) || "\u6682\u65E0\u6458\u8981" })
              ] })
            ]
          },
          item.path
        )) }),
        mode === "book" && book && phase === "ready" && bookCards.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u672C\u4E66\u8FD8\u6CA1\u6709\u89D2\u8272\u5361", copy: "\u8BA9\u6587\u5B66\u4F1A\u8BDD\u7528 wenxue_character_write \u5199\u5361\uFF0C\u6216\u7528 wenxue_character_import \u4ECE\u5171\u7528\u5E93\u5BFC\u5165\u3002" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-detail-pane", "aria-label": "\u89D2\u8272\u8BE6\u60C5", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-pane-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: mode === "library" ? "\u89D2\u8272\u6863\u6848" : activeBookCard?.name || "\u89D2\u8272\u5361" }),
        mode === "library" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-count", children: "\u53EA\u8BFB" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-scroll", children: mode === "library" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SharedCharacterDetail, { item: detail, phase: detailPhase, error, onRetry: () => setDetailNonce((value) => value + 1) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        BookCharacterDetail,
        {
          book,
          item: activeBookCard,
          content: bookContent,
          phase: bookPhase,
          error,
          onRetry: () => activeBookCard && void openBookCard(activeBookCard),
          onOpenRelationships: () => setRelationshipOpen(true)
        }
      ) }),
      mode === "book" && relationshipOpen && book && activeBookCard && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        RelationshipGraphOverlay,
        {
          bookName: book.name,
          character: activeBookCard,
          onClose: () => setRelationshipOpen(false),
          onOpenCharacter: (path) => {
            const row = bookCards.find((card) => card.path === path);
            setRelationshipOpen(false);
            if (row) void openBookCard(row);
          }
        }
      )
    ] })
  ] });
}
function SettingsWorkspace({ book, refreshKey }) {
  const [docs, setDocs] = (0, import_react2.useState)([]);
  const [dir, setDir] = (0, import_react2.useState)("");
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [selected, setSelected] = (0, import_react2.useState)("");
  const [content, setContent] = (0, import_react2.useState)("");
  const [contentPhase, setContentPhase] = (0, import_react2.useState)("idle");
  const renderedMarkdown = (0, import_react2.useMemo)(() => stripLeadingMarkdownTitle(content), [content]);
  const load = (0, import_react2.useCallback)(async () => {
    if (!book) {
      setDocs([]);
      setPhase("idle");
      return;
    }
    setPhase("loading");
    setError("");
    try {
      const payload = await api(`/settings?book=${encodeURIComponent(book.name)}`);
      const rows = payload.settings || [];
      setDocs(rows);
      setDir(payload.dir || "");
      setSelected((current2) => rows.some((row) => row.path === current2) ? current2 : rows[0]?.path || "");
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [book?.name]);
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load, refreshKey]);
  const openDoc = async (doc) => {
    if (!book) return;
    setSelected(doc.path);
    setContentPhase("loading");
    setError("");
    try {
      const payload = await api(`/setting?book=${encodeURIComponent(book.name)}&path=${encodeURIComponent(doc.path)}`);
      setContent(payload.content || "");
      setContentPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setContentPhase("failed");
    }
  };
  (0, import_react2.useEffect)(() => {
    const doc = docs.find((row) => row.path === selected);
    if (doc) void openDoc(doc);
  }, [book?.name, selected, docs]);
  if (!book) return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u5148\u9009\u62E9\u4E00\u90E8\u4F5C\u54C1", copy: "\u4ECE\u4E66\u67B6\u9009\u62E9\u4F5C\u54C1\u540E\uFF0C\u53EF\u6D4F\u89C8\u201C\u8BBE\u5B9A\u201D\u201Cworldview\u201D\u6216\u201C\u8BBE\u5B9A\u96C6\u201D\u76EE\u5F55\u4E2D\u7684\u6545\u4E8B\u6863\u6848\u3002" });
  const filtered = docs.filter((doc) => !query.trim() || doc.name.toLowerCase().includes(query.trim().toLowerCase()));
  const current = docs.find((doc) => doc.path === selected) || null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-settings-workspace", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("aside", { className: "wxl-list-pane", "aria-label": "\u8BBE\u5B9A\u6587\u6863\u76EE\u5F55", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-pane-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: "\u6545\u4E8B\u8BBE\u5B9A" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-count", children: [
          filtered.length,
          " / ",
          docs.length
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-tools", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.Input,
        {
          className: "wxl-search",
          value: query,
          onChange: (event) => setQuery(event.target.value),
          placeholder: "\u7B5B\u9009\u8BBE\u5B9A\u6587\u6863",
          "aria-label": "\u7B5B\u9009\u8BBE\u5B9A\u6587\u6863",
          icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-scroll", children: [
        phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 8 }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u8BBE\u5B9A\u76EE\u5F55\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => void load() }),
        phase === "ready" && docs.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u8FD8\u6CA1\u6709\u6545\u4E8B\u8BBE\u5B9A", copy: "\u5728\u4E66\u76EE\u5F55\u7684\u201C\u8BBE\u5B9A\u201D\u6587\u4EF6\u5939\u653E\u5165 Markdown \u6216 TXT \u6587\u6863\uFF0C\u8FD9\u91CC\u4F1A\u81EA\u52A8\u51FA\u73B0\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-doc-list", children: filtered.map((doc) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: `wxl-list-button${selected === doc.path ? " is-active" : ""}`,
            onClick: () => void openDoc(doc),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-index", children: "\u6863" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-list-title", children: doc.name }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-list-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(doc.words) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: doc.path })
                ] })
              ] })
            ]
          },
          doc.path
        )) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-doc-pane", "aria-label": "\u8BBE\u5B9A\u6587\u6863\u6B63\u6587", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-pane-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-pane-title", children: current?.name || "\u8BBE\u5B9A\u6863\u6848" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-count", children: dir || "\u8BBE\u5B9A" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-document-reader", children: [
        contentPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 12 }),
        contentPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u8BBE\u5B9A\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => current && void openDoc(current) }),
        !current && contentPhase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u9009\u62E9\u4E00\u4EFD\u8BBE\u5B9A", copy: "\u4E16\u754C\u89C2\u3001\u52BF\u529B\u3001\u5730\u7406\u3001\u4F53\u7CFB\u4E0E\u65F6\u95F4\u7EBF\u90FD\u653E\u5728\u4E66\u5185\u8BBE\u5B9A\u6863\u6848\u91CC\u3002" }),
        current && contentPhase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("article", { className: "wxl-paper", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-document-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "STORY BIBLE" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatWords(current.words) }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: current.path })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { children: current.name }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-prose", style: { "--wxl-reader-size": "15px", "--wxl-reader-leading": 1.85 }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.MarkdownText, { text: renderedMarkdown, labels: WENXUE_MARKDOWN_LABELS }) })
        ] })
      ] })
    ] })
  ] });
}
function LogsWorkspace({ refreshKey }) {
  const [entries, setEntries] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [error, setError] = (0, import_react2.useState)("");
  const [tool, setTool] = (0, import_react2.useState)("");
  const [transport, setTransport] = (0, import_react2.useState)("");
  const load = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setError("");
    try {
      const params = new URLSearchParams({ limit: "300", tool, transport });
      const payload = await api(`/logs?${params.toString()}`);
      setEntries(payload.entries || []);
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [tool, transport]);
  (0, import_react2.useEffect)(() => {
    const timer = window.setTimeout(() => void load(), tool.trim() ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [load, refreshKey]);
  const failures = entries.filter((entry) => !entry.ok).length;
  const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-logs-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-logs-summary", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-log-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u8C03\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: entries.length })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-log-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5931\u8D25" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: failures })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-log-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5E73\u5747\u8017\u65F6" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("strong", { children: [
          average,
          " ms"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-log-panel", "aria-label": "\u6587\u5B66\u5E93\u8C03\u7528\u65E5\u5FD7", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-library-head", style: { marginTop: 0, paddingTop: 0, borderTop: 0 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { children: "\u8C03\u7528\u65E5\u5FD7" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-log-tools", style: { marginLeft: "auto", marginBottom: 0 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            import_dsh_client_ui_primitives2.Input,
            {
              className: "wxl-search",
              value: tool,
              onChange: (event) => setTool(event.target.value),
              placeholder: "\u6309\u63A5\u53E3\u8FC7\u6EE4\uFF0C\u5982 GET /api/shelf",
              "aria-label": "\u6309\u63A5\u53E3\u8FC7\u6EE4\u65E5\u5FD7",
              icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconSearchOutlineRegular, { size: 13 })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("select", { className: "wxl-select", value: transport, onChange: (event) => setTransport(event.target.value), "aria-label": "\u6309\u6765\u6E90\u8FC7\u6EE4\u65E5\u5FD7", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: "\u5168\u90E8\u6765\u6E90" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "http", children: "HTTP" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "mcp", children: "MCP" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconRefreshOutlineRegular, { size: 12 }), onClick: () => void load(), children: "\u5237\u65B0" })
        ] })
      ] }),
      phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Skeleton, { rows: 10 }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ErrorState, { title: "\u65E5\u5FD7\u8BFB\u53D6\u5931\u8D25", copy: error, onRetry: () => void load() }),
      phase === "ready" && entries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EmptyState, { title: "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55", copy: "\u6267\u884C\u4E66\u67B6\u3001\u9605\u8BFB\u3001\u89D2\u8272\u6216\u8BBE\u5B9A\u8BFB\u53D6\u540E\uFF0C\u8FD9\u91CC\u4F1A\u51FA\u73B0\u65C1\u8F66\u8C03\u7528\u65E5\u5FD7\u3002" }),
      phase === "ready" && entries.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-log-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("table", { className: "wxl-log-table", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("caption", { className: "wxl-sr", children: "\u6587\u5B66\u5E93\u8C03\u7528\u65E5\u5FD7" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 62 }, children: "\u72B6\u6001" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 142 }, children: "\u65F6\u95F4" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 70 }, children: "\u6765\u6E90" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { children: "\u63A5\u53E3 / \u52A8\u4F5C" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 78 }, children: "\u8017\u65F6" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("th", { style: { width: 210 }, children: "\u9519\u8BEF" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: entries.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: `wxl-tag${entry.ok ? "" : " neutral"}`, style: { color: entry.ok ? "var(--wxl-ok)" : "var(--wxl-danger)" }, children: entry.ok ? "\u6210\u529F" : "\u5931\u8D25" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { className: "wxl-code", children: entry.ts.slice(0, 19).replace("T", " ") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { children: entry.transport?.toUpperCase() || "\u2014" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("td", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { children: entry.tool }),
            entry.action && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-code", children: entry.action })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("td", { className: "wxl-code", children: [
            entry.durMs,
            " ms"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { title: entry.err, children: entry.err || "\u2014" })
        ] }, `${entry.ts}:${entry.tool}:${index}`)) })
      ] }) })
    ] })
  ] });
}
var PRIVACY_HIDDEN_KEY = "gaea.v5.wenxue.privacy.hidden.v1";
var PRIVACY_MASK_KEY = "gaea.v5.wenxue.privacy.mask.v1";
var HOME_PRIVACY_KEY = "gaea.v5.wenxue.home.privacy.v1";
var WXL_PRIVACY_EVENT = "gaea.wenxue.privacy";
var ADULT_LEVEL_UNRESTRICTED = "\u6DF1\u5EA6\u6210\u4EBA\uFF08\u65E0\u9650\u5236\uFF09";
function loadPrivacyHidden() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PRIVACY_HIDDEN_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => typeof row === "string" && row.trim() !== "").map((row) => row.trim());
  } catch {
    return [];
  }
}
function savePrivacyHidden(names) {
  try {
    localStorage.setItem(PRIVACY_HIDDEN_KEY, JSON.stringify(names));
  } catch {
  }
  try {
    window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT));
  } catch {
  }
}
function loadPrivacyMaskOnBlur() {
  try {
    return localStorage.getItem(PRIVACY_MASK_KEY) !== "0";
  } catch {
    return true;
  }
}
function savePrivacyMaskOnBlur(on) {
  try {
    localStorage.setItem(PRIVACY_MASK_KEY, on ? "1" : "0");
  } catch {
  }
  try {
    window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT));
  } catch {
  }
}
function loadHomePrivacy() {
  try {
    return localStorage.getItem(HOME_PRIVACY_KEY) === "1";
  } catch {
    return false;
  }
}
function saveHomePrivacy(on) {
  try {
    localStorage.setItem(HOME_PRIVACY_KEY, on ? "1" : "0");
  } catch {
  }
  try {
    window.dispatchEvent(new CustomEvent(WXL_PRIVACY_EVENT));
  } catch {
  }
}
function PrivacyMask({ armed }) {
  const [masked, setMasked] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    if (!armed) {
      setMasked(false);
      return;
    }
    const cover = () => setMasked(true);
    const coverIfHidden = () => {
      if (document.visibilityState === "hidden") setMasked(true);
    };
    window.addEventListener("blur", cover);
    document.addEventListener("visibilitychange", coverIfHidden);
    return () => {
      window.removeEventListener("blur", cover);
      document.removeEventListener("visibilitychange", coverIfHidden);
    };
  }, [armed]);
  if (!armed || !masked) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "div",
    {
      className: "wxl-privacy-mask",
      role: "button",
      tabIndex: 0,
      "aria-label": "\u7EE7\u7EED\u67E5\u770B",
      onClick: () => setMasked(false),
      onKeyDown: (e) => {
        if (e.key === "Enter" || e.key === " " || e.key === "Escape") setMasked(false);
      }
    }
  );
}
function PrivacyPopover({ books, hiddenNames, maskOnBlur, onToggleHidden, onToggleMask, onClose }) {
  const isHidden = (name) => hiddenNames.some((row) => row === name);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-privacy-backdrop", onClick: onClose }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-privacy-pop", role: "dialog", "aria-label": "\u79C1\u5BC6\u4FDD\u62A4", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-privacy-pop-title", children: "\u79C1\u5BC6\u4FDD\u62A4" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "wxl-privacy-toggle", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: maskOnBlur,
            onChange: (event) => onToggleMask(event.target.checked),
            "aria-label": "\u5931\u7126\u81EA\u52A8\u906E\u7F69"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
          "\u5931\u7126\u81EA\u52A8\u906E\u7F69",
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("small", { children: "\u79BB\u5F00\u7A97\u53E3\u6216\u5207\u8D70\u9875\u7B7E\u65F6\u906E\u4F4F\u6587\u5B66\u5E93\uFF08\u4EC5\u5F53\u524D\u4F5C\u54C1\u4E3A\u65E0\u9650\u5236\u6863\u65F6\u751F\u6548\uFF09" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-privacy-books", children: books.map((book) => {
        const hidden = isHidden(book.name);
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: `wxl-privacy-book${hidden ? " is-hidden" : ""}`,
            title: hidden ? "\u6062\u590D\u663E\u793A" : "\u5728\u4E66\u67B6\u9690\u85CF\u6B64\u4E66",
            onClick: () => onToggleHidden(book.name, !hidden),
            children: [
              hidden ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOffOutlineRegular, { size: 13 }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOutlineRegular, { size: 13 }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-privacy-book-name", children: book.name }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-privacy-book-level", children: book.adultLevel || "\u5168\u5E74\u9F84" })
            ]
          },
          book.name
        );
      }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-privacy-note", children: "\u9690\u85CF\u53EA\u5F71\u54CD\u672C\u673A\u6587\u5B66\u5E93\u9762\u677F\u7684\u663E\u793A\uFF08\u6D4F\u89C8\u5668\u504F\u597D\uFF0C\u5F53\u524D\u4F5C\u54C1\u4E0D\u9690\u85CF\uFF09\uFF1B\u518D\u70B9\u540C\u4E00\u884C\u5373\u6062\u590D\u3002" })
    ] })
  ] });
}
function WenxuePanel(props) {
  const [tab, setTab] = (0, import_react2.useState)("shelf");
  const [refreshKey, setRefreshKey] = (0, import_react2.useState)(0);
  const [books, setBooks] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [error, setError] = (0, import_react2.useState)("");
  const [root, setRoot] = (0, import_react2.useState)("");
  const [bookOverride, setBookOverride] = (0, import_react2.useState)(null);
  const [hiddenNames, setHiddenNames] = (0, import_react2.useState)(() => loadPrivacyHidden());
  const [maskOnBlur, setMaskOnBlur] = (0, import_react2.useState)(() => loadPrivacyMaskOnBlur());
  const [homePrivacy, setHomePrivacy] = (0, import_react2.useState)(() => loadHomePrivacy());
  const [privacyOpen, setPrivacyOpen] = (0, import_react2.useState)(false);
  const [deleteTarget, setDeleteTarget] = (0, import_react2.useState)(null);
  const [deleteBusy, setDeleteBusy] = (0, import_react2.useState)(false);
  const autoBook = useCurrentBook(props?.sessionId, props?.useSessions);
  const loadBooks = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setError("");
    try {
      const payload = await api("/shelf");
      setBooks(payload.books || []);
      setRoot(payload.root || "");
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, []);
  (0, import_react2.useEffect)(() => {
    void loadBooks();
  }, [loadBooks]);
  const selectedName = bookOverride !== null ? bookOverride : books.some((book) => book.name === autoBook) ? autoBook : books[0]?.name || autoBook || "";
  const shelfBooks = (0, import_react2.useMemo)(
    () => books.filter((book) => !hiddenNames.includes(book.name)),
    [books, hiddenNames]
  );
  const hiddenSelected = hiddenNames.includes(selectedName);
  const displaySelected = hiddenSelected ? shelfBooks[0]?.name || "" : selectedName;
  const currentBook = books.find((book) => book.name === displaySelected) || null;
  (0, import_react2.useEffect)(() => {
    const sync = () => {
      setHiddenNames(loadPrivacyHidden());
      setMaskOnBlur(loadPrivacyMaskOnBlur());
      setHomePrivacy(loadHomePrivacy());
    };
    window.addEventListener(WXL_PRIVACY_EVENT, sync);
    return () => window.removeEventListener(WXL_PRIVACY_EVENT, sync);
  }, []);
  const displayLabel = (0, import_react2.useCallback)((name) => {
    if (!homePrivacy) return name;
    const index = shelfBooks.findIndex((book) => book.name === name);
    return index >= 0 ? `\u4F5C\u54C1 ${String(index + 1).padStart(2, "0")}` : "\u4F5C\u54C1";
  }, [homePrivacy, shelfBooks]);
  const showPrivacy = books.some((book) => book.adultLevel === ADULT_LEVEL_UNRESTRICTED) || hiddenNames.length > 0;
  const toggleBookHidden = (name, hidden) => {
    setHiddenNames((prev) => {
      const next = prev.filter((row) => row !== name);
      if (hidden) next.push(name);
      savePrivacyHidden(next);
      return next;
    });
  };
  const toggleMaskOnBlur = (on) => {
    setMaskOnBlur(on);
    savePrivacyMaskOnBlur(on);
  };
  const toggleHomePrivacy = (on) => {
    setHomePrivacy(on);
    saveHomePrivacy(on);
  };
  const totalChapters = shelfBooks.reduce((sum, book) => sum + book.chapters, 0);
  const totalWords = shelfBooks.reduce((sum, book) => sum + book.words, 0);
  const refresh = () => {
    setRefreshKey((value) => value + 1);
    void loadBooks();
  };
  const pickBook = (book) => {
    setBookOverride(book.name);
  };
  const deleteBook = async (book) => {
    if (deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api("/book/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: book.name })
      });
    } catch (reason) {
      setDeleteBusy(false);
      setDeleteTarget(null);
      gateCtx?.notify?.({ kind: "error", title: "\u5220\u9664\u4E66\u7C4D\u5931\u8D25", description: messageOf2(reason) });
      return;
    }
    setDeleteBusy(false);
    setDeleteTarget(null);
    setBookOverride((prev) => prev === book.name ? null : prev);
    let wsLeft = false;
    try {
      const uw = gateCtx?.get?.("uiWorkspace");
      const rm = gateCtx?.get?.("remote.workspace");
      const items = uw?.workspaces?.list?.getSnapshot?.()?.items || [];
      const clean = (value) => String(value || "").replace(/[\\/]+$/, "");
      const suffix = "/" + book.name;
      for (const row of items) {
        if (clean(row.path) === clean(book.path) || clean(row.path).endsWith(suffix)) {
          try {
            await rm.delete(row.workspaceId);
          } catch {
            wsLeft = true;
          }
        }
      }
    } catch {
      wsLeft = true;
    }
    refresh();
    if (wsLeft) {
      gateCtx?.notify?.({ kind: "error", title: "\u4E66\u5DF2\u5220\u9664", description: `\u300A${book.name}\u300B\u7684\u6587\u4EF6\u5939\u5DF2\u5220\u9664\uFF1B\u5B83\u7684\u5DE5\u4F5C\u533A\u8FD8\u6302\u7740\u4F1A\u8BDD\u6CA1\u6CE8\u9500\uFF0C\u5728\u4FA7\u680F\u5DE5\u4F5C\u533A\u6811\u91CC\u53F3\u952E\u5904\u7406` });
    }
  };
  const startEditing = async (book) => {
    const uw = gateCtx?.get?.("uiWorkspace");
    if (!uw || typeof uw.startSession !== "function") return;
    try {
      const items = uw.workspaces?.list?.getSnapshot?.()?.items || [];
      const suffix = "/" + book.name;
      let ws = items.find((row) => {
        const title = String(row.title || "").trim();
        const path = String(row.path || "").replace(/[\\/]+$/, "");
        return title === book.name || path.endsWith(suffix);
      });
      if (!ws) {
        const rm = gateCtx?.get?.("remote.workspace");
        if (!rm || typeof rm.create !== "function") throw new Error("\u5DE5\u4F5C\u533A\u670D\u52A1\u4E0D\u53EF\u7528\uFF08remote.workspace \u7F3A\u5E2D\uFF09");
        const made = await rm.create({ path: book.path });
        if (!made || made.ok === false) throw new Error(String(made?.error || "\u5DE5\u4F5C\u533A\u521B\u5EFA\u5931\u8D25"));
        ws = made.value?.workspace;
      }
      if (!ws) throw new Error("\u4E66\u76EE\u5F55\u5BF9\u5E94\u7684\u5DE5\u4F5C\u7A7A\u95F4\u65E0\u6CD5\u5B9A\u4F4D");
      const sid = await uw.createNamed({ workspaceId: ws.workspaceId, agentPreset: "wenxue" });
      await uw.openSession(sid);
    } catch (error2) {
      console.warn("[gaea-wenxue] start editing failed:", error2);
      try {
        gateCtx?.notify?.({ kind: "error", title: "\u5F00\u59CB\u7F16\u8F91\u5931\u8D25", description: String(error2?.message || error2) });
      } catch {
      }
    }
  };
  const onTabKeyDown = (event, index) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % TAB_META.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TAB_META.length) % TAB_META.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TAB_META.length - 1;
    else return;
    event.preventDefault();
    const meta = TAB_META[next];
    setTab(meta.key);
    requestAnimationFrame(() => document.querySelector(`[data-wxl-tab="${meta.key}"]`)?.focus());
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-root", "data-wxl-tab": tab, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("style", { children: ROOT_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "wxl-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-brand", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 19 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-brand-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "wxl-title", children: "\u6587\u5B66\u5E93" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "wxl-live", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCheckCircleOutlineRegular, { size: 12 }),
            formatNumber(shelfBooks.length),
            " \u90E8\u4F5C\u54C1 \xB7 ",
            formatNumber(totalChapters),
            " \u7AE0 \xB7 ",
            formatWords(totalWords)
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("nav", { className: "wxl-tabs", role: "tablist", "aria-label": "\u6587\u5B66\u5E93\u529F\u80FD", children: TAB_META.map((meta, index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          role: "tab",
          className: "wxl-tab",
          "data-wxl-tab": meta.key,
          tabIndex: tab === meta.key ? 0 : -1,
          "aria-selected": tab === meta.key,
          title: meta.hint,
          onClick: () => setTab(meta.key),
          onKeyDown: (event) => onTabKeyDown(event, index),
          children: [
            meta.icon,
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: meta.label }),
            meta.key === "shelf" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-tab-count", children: shelfBooks.length })
          ]
        },
        meta.key
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-header-actions", children: [
        error && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "wxl-header-error", role: "alert", title: error, children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "data-gaea-newbook": "true", style: { display: "inline-flex" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Button,
          {
            size: "sm",
            variant: "outline",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconPlusOutlineRegular, { size: 13 }),
            "aria-label": "\u65B0\u5EFA\u4E66\u7C4D",
            title: "\u65B0\u5EFA\u4E00\u672C\u4E66\uFF08\u5EFA\u5728\u4E66\u5E93\u6839\u4E0B\uFF09",
            children: "\u65B0\u5EFA\u4E66\u7C4D"
          }
        ) }),
        showPrivacy && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "wxl-privacy-anchor", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            import_dsh_client_ui_primitives2.Button,
            {
              size: "sm",
              variant: privacyOpen ? "primary" : "outline",
              icon: hiddenNames.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOffOutlineRegular, { size: 13 }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOutlineRegular, { size: 13 }),
              "aria-expanded": privacyOpen,
              "aria-haspopup": "dialog",
              onClick: () => setPrivacyOpen((open) => !open),
              children: "\u79C1\u5BC6\u4FDD\u62A4"
            }
          ),
          privacyOpen && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            PrivacyPopover,
            {
              books,
              hiddenNames,
              maskOnBlur,
              onToggleHidden: toggleBookHidden,
              onToggleMask: toggleMaskOnBlur,
              onClose: () => setPrivacyOpen(false)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "select",
          {
            className: "wxl-book-select",
            value: displaySelected,
            onChange: (event) => setBookOverride(event.target.value || null),
            "aria-label": "\u5F53\u524D\u4F5C\u54C1",
            children: [
              !selectedName && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: "\u9009\u62E9\u4F5C\u54C1" }),
              autoBook && books.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("option", { value: autoBook, children: [
                displayLabel(autoBook),
                "\uFF08\u5F53\u524D\u5DE5\u4F5C\u533A\uFF09"
              ] }),
              shelfBooks.map((book) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: book.name, children: displayLabel(book.name) }, book.name))
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          import_dsh_client_ui_primitives2.Button,
          {
            size: "sm",
            variant: "outline",
            icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconRefreshOutlineRegular, { size: 13, className: phase === "loading" ? "wxl-spin" : void 0 }),
            disabled: phase === "loading",
            onClick: refresh,
            children: "\u5237\u65B0"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("main", { className: "wxl-content", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "shelf", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        ShelfWorkspace,
        {
          books: shelfBooks,
          currentBook,
          phase,
          error,
          root,
          homePrivacy,
          displayLabel,
          onReload: () => void loadBooks(),
          onPickBook: (book) => pickBook(book),
          onStartEditing: (book) => void startEditing(book),
          onDeleteBook: (book) => setDeleteTarget(book),
          onToggleHomePrivacy: toggleHomePrivacy,
          onNavigate: setTab
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "read", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ReadWorkspace, { book: currentBook, refreshKey, active: tab === "read", onLeave: () => setTab("shelf") }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "illustrations", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IllustrationsView, { book: currentBook?.name || "", refreshKey }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "characters", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(CharactersWorkspace, { book: currentBook, refreshKey }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "settings", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SettingsWorkspace, { book: currentBook, refreshKey }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { hidden: tab !== "logs", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LogsWorkspace, { refreshKey }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(PrivacyMask, { armed: maskOnBlur && currentBook?.adultLevel === ADULT_LEVEL_UNRESTRICTED }),
    deleteTarget && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      DeleteBookDialog,
      {
        book: deleteTarget,
        root,
        busy: deleteBusy,
        onConfirm: () => void deleteBook(deleteTarget),
        onClose: () => {
          if (!deleteBusy) setDeleteTarget(null);
        }
      }
    )
  ] });
}
var gateCtx = null;
var disposeDbTab = null;
var wenxueDbTabDemand = /* @__PURE__ */ new Set();
function syncWenxueDbTab(sessionId, visible) {
  if (gateCtx === null) return;
  const key = sessionId ?? "";
  if (visible) wenxueDbTabDemand.add(key);
  else wenxueDbTabDemand.delete(key);
  const wanted = wenxueDbTabDemand.size > 0;
  if (wanted && disposeDbTab === null) {
    try {
      disposeDbTab = gateCtx.slots.register(
        { name: "conversation.view", id: "wenxue-charlib", order: 37, label: () => "\u6587\u5B66\u5E93" },
        WenxuePanel
      );
    } catch (error) {
      disposeDbTab = null;
      console.warn("[gaea-wenxue] register wenxue-charlib tab failed:", error);
    }
  } else if (!wanted && disposeDbTab !== null) {
    const dispose = disposeDbTab;
    disposeDbTab = null;
    try {
      dispose();
    } catch (error) {
      console.warn("[gaea-wenxue] dispose wenxue-charlib tab failed:", error);
    }
  }
}
function WenxueTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== void 0 ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  });
  (0, import_react2.useEffect)(() => {
    syncWenxueDbTab(sessionId, preset === "wenxue");
    return () => syncWenxueDbTab(sessionId, false);
  }, [preset, sessionId]);
  return null;
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M4 5.5c2.7-.8 5.3-.2 8 1.5v12c-2.7-1.7-5.3-2.3-8-1.5v-12Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M20 5.5c-2.7-.8-5.3-.2-8 1.5v12c2.7-1.7 5.3-2.3 8-1.5v-12Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("path", { d: "M16.5 8.5h1.2 M16.5 11h1.2" })
  ] });
}
var CONTRACT_TEXTAREA_STYLE = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 168,
  padding: "10px 12px",
  borderRadius: 10,
  border: "0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))",
  background: "var(--dsw-alias-bg-layer-2, transparent)",
  color: "inherit",
  fontFamily: "inherit",
  fontSize: 13,
  lineHeight: 1.7,
  resize: "vertical"
};
function contractButtonStyle(primary) {
  return {
    height: 30,
    padding: "0 14px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 12.5,
    fontWeight: primary ? 600 : 500,
    color: primary ? "var(--dsw-alias-bg-base, #fff)" : "inherit",
    background: primary ? "var(--dsw-alias-brand-primary, #2b59ff)" : "transparent",
    border: primary ? "0.5px solid transparent" : "0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))"
  };
}
function WenxueContractSettings() {
  const [snapshot, setSnapshot] = (0, import_react2.useState)(null);
  const [grading, setGrading] = (0, import_react2.useState)("");
  const [contract, setContract] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  const [notice, setNotice] = (0, import_react2.useState)("");
  const loadSeq = (0, import_react2.useRef)(0);
  const adopt = (0, import_react2.useCallback)((next) => {
    setSnapshot(next);
    setGrading(next.grading || "");
    setContract(next.contract || "");
  }, []);
  (0, import_react2.useEffect)(() => {
    const seq = ++loadSeq.current;
    setError("");
    void api("/contract").then(
      (next) => {
        if (loadSeq.current === seq) adopt(next);
      },
      (e) => {
        if (loadSeq.current === seq) setError(messageOf2(e));
      }
    );
  }, [adopt]);
  const dirty = snapshot !== null && (grading !== snapshot.grading || contract !== snapshot.contract);
  const run = (0, import_react2.useCallback)(async (body, method = "PUT") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = method === "DELETE" ? await api("/contract", { method: "DELETE" }) : await api("/contract", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {})
      });
      adopt(next);
      setNotice(method === "DELETE" || body && body.reset !== void 0 ? "\u5DF2\u6062\u590D\u9ED8\u8BA4" : "\u5DF2\u4FDD\u5B58\uFF0C\u4E0B\u4E00\u6761\u6D88\u606F\u8D77\u751F\u6548");
    } catch (e) {
      setError(messageOf2(e));
    } finally {
      setBusy(false);
    }
  }, [adopt]);
  const sectionTitleStyle = { margin: 0, fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 };
  const hintStyle = { margin: "6px 0 0", fontSize: 12, color: "var(--dsw-alias-text-secondary, rgba(128,128,128,.95))", lineHeight: 1.6 };
  const badgeStyle = { fontSize: 11, fontWeight: 500, padding: "1px 7px", borderRadius: 99, border: "0.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))", color: "inherit", opacity: 0.75 };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: "wxl-contract-settings", style: { maxWidth: 760, padding: "4px 2px 24px", display: "flex", flexDirection: "column", gap: 18 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { style: { margin: 0, fontSize: 16, fontWeight: 650 }, children: "\u6587\u5B66\u5199\u4F5C\u5951\u7EA6" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: hintStyle, children: "\u76F4\u63A5\u6539\u7CFB\u7EDF\u63D0\u793A\u91CC\u7684\u4E24\u6BB5\u6587\u5B57\u3002\u4FDD\u5B58\u540E\u843D\u5728\u672C\u673A\u6570\u636E\uFF08home/storages/gaea-wenxue/prompts.json\uFF09\uFF0C\u4E0D\u5199\u56DE\u8865\u4E01\u6587\u4EF6\uFF1B \u4E0B\u4E00\u6761\u6D88\u606F\u8D77\u6309\u65B0\u6587\u672C\u88C5\u914D\u63D0\u793A\uFF0C\u5DF2\u6709\u4F1A\u8BDD\u540C\u6837\u751F\u6548\u3002\u300C\u6062\u590D\u9ED8\u8BA4\u300D\u6E05\u6389\u8986\u76D6\u3001\u56DE\u5230\u51FA\u5382\u6587\u672C\u3002" })
    ] }),
    error !== "" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { role: "alert", style: { fontSize: 12.5, color: "var(--dsw-static-red-500, #b42318)", lineHeight: 1.6 }, children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: sectionTitleStyle, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u5185\u5BB9\u5206\u7EA7\u4E0E\u6052\u5B88\u7EBF" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: badgeStyle, children: snapshot === null ? "\u8BFB\u53D6\u4E2D" : grading !== snapshot.defaults.grading || snapshot.overridden.grading ? "\u5DF2\u81EA\u5B9A\u4E49" : "\u9ED8\u8BA4" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: hintStyle, children: "\u7CFB\u7EDF\u63D0\u793A \xB7 \u6587\u5B66\u9884\u8BBE\u4EBA\u8BBE\u6BB5\u843D\u3002\u6BB5\u9996\u6807\u9898\u3010\u5185\u5BB9\u5206\u7EA7\u4E0E\u6052\u5B88\u7EBF\u3011\u81EA\u52A8\u4FDD\u7559\uFF1B\u6BCF\u6B21\u63D0\u793A\u88C5\u914D\u6309\u672C\u6BB5\u6267\u884C\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "textarea",
        {
          "aria-label": "\u5185\u5BB9\u5206\u7EA7\u4E0E\u6052\u5B88\u7EBF",
          value: grading,
          onChange: (e) => {
            setGrading(e.target.value);
            setNotice("");
          },
          disabled: snapshot === null || busy,
          spellCheck: false,
          style: { ...CONTRACT_TEXTAREA_STYLE, marginTop: 8 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { marginTop: 6, display: "flex", justifyContent: "flex-end" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          disabled: snapshot === null || busy || !snapshot.overridden.grading,
          onClick: () => {
            void run({ reset: "grading" });
          },
          style: contractButtonStyle(false),
          children: "\u6062\u590D\u672C\u6BB5\u9ED8\u8BA4"
        }
      ) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: sectionTitleStyle, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u6587\u5B66\u5199\u4F5C\u6267\u884C\u5951\u7EA6" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: badgeStyle, children: snapshot === null ? "\u8BFB\u53D6\u4E2D" : contract !== snapshot.defaults.contract || snapshot.overridden.contract ? "\u5DF2\u81EA\u5B9A\u4E49" : "\u9ED8\u8BA4" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { style: hintStyle, children: "\u968F\u4F1A\u8BDD\u6CE8\u5165\uFF08wubi \u901A\u9053\uFF09\u3002\u53EA\u5728\u300C\u6DF1\u5EA6\u6210\u4EBA\uFF08\u65E0\u9650\u5236\uFF09\u300D\u6863\u4E66\u7C4D\u7684\u6587\u5B66\u4F1A\u8BDD\u91CC\u751F\u6548\uFF1B\u6B63\u6587\u6309\u672C\u6BB5\u6267\u884C\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "textarea",
        {
          "aria-label": "\u6587\u5B66\u5199\u4F5C\u6267\u884C\u5951\u7EA6",
          value: contract,
          onChange: (e) => {
            setContract(e.target.value);
            setNotice("");
          },
          disabled: snapshot === null || busy,
          spellCheck: false,
          style: { ...CONTRACT_TEXTAREA_STYLE, marginTop: 8 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { marginTop: 6, display: "flex", justifyContent: "flex-end" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          disabled: snapshot === null || busy || !snapshot.overridden.contract,
          onClick: () => {
            void run({ reset: "contract" });
          },
          style: contractButtonStyle(false),
          children: "\u6062\u590D\u672C\u6BB5\u9ED8\u8BA4"
        }
      ) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 12 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          disabled: snapshot === null || busy || !dirty,
          onClick: () => {
            void run({ grading, contract });
          },
          style: contractButtonStyle(true),
          children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          disabled: snapshot === null || busy || !snapshot.overridden.grading && !snapshot.overridden.contract,
          onClick: () => {
            void run(void 0, "DELETE");
          },
          style: contractButtonStyle(false),
          children: "\u5168\u90E8\u6062\u590D\u9ED8\u8BA4"
        }
      ),
      notice !== "" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { fontSize: 12, opacity: 0.75 }, children: notice })
    ] })
  ] });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, WenxuePanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 42, label: "\u6587\u5B66" }, PanelIcon)
  );
  ctx.slots.inject(
    "settings.section",
    () => ctx.slots.register({ name: "settings.section", id: "gaea-wenxue-contract", order: 26, label: () => "\u6587\u5B66\u5199\u4F5C\u5951\u7EA6" }, WenxueContractSettings)
  );
  gateCtx = ctx;
  window.__gaeaWenxuePrivacy = { hiddenList: () => loadPrivacyHidden() };
  window.__gaeaWenxueProgress = { mergeBookProgress, sameProgress, progressOrderKey };
  ctx.slots.inject(
    "conversation.session.header.actions",
    () => ctx.slots.register({ name: "conversation.session.header.actions", id: "wenxue-db-gate", order: 902 }, WenxueTabGate)
  );
}
var inject = ["slots", "uiWorkspace"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_WENXUE_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
