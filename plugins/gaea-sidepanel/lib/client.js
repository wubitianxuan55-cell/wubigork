window.__ModuleLoader__.load({ id: 'gaea-sidepanel', factory: (require) => {
  (window).__GAEA_SIDEPANEL__ = ((window).__GAEA_SIDEPANEL__ || 0) + 1;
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

// plugins/gaea-sidepanel/client/index.tsx
var index_exports = {};
__export(index_exports, {
  ILLUSTRATIONS_KIND: () => ILLUSTRATIONS_KIND,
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
async function shelfBooks() {
  const payload = await wapi("/shelf");
  return payload.books || [];
}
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

// plugins/gaea-sidepanel/client/index.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var ID = "gaea-sidepanel";
var ILLUSTRATIONS_KIND = "gaea-illustrations";
var ILLUSTRATIONS_ID = `${ID}/illustrations`;
var PRESET_ENTRY = {
  wenxue: { kind: ILLUSTRATIONS_KIND, label: "\u63D2\u56FE", hint: "\u5728\u53F3\u680F\u67E5\u770B\u5F53\u524D\u4F5C\u54C1\u7684\u63D2\u56FE" }
};
function useSessionCwd(sessionId, useSessions) {
  const cwd = typeof useSessions === "function" ? useSessions((state) => {
    const row = sessionId !== void 0 && state && state.byId ? state.byId[sessionId] : void 0;
    const value = row && row.projectionValues && row.projectionValues.workingDirectory;
    return typeof value === "string" && value ? value : row && typeof row.cwd === "string" ? row.cwd : "";
  }) : "";
  return typeof cwd === "string" ? cwd : "";
}
function useSessionPreset(sessionId, useSessions) {
  return typeof useSessions === "function" ? useSessions((state) => {
    const row = sessionId !== void 0 && state && state.byId ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  }) : void 0;
}
function IllustrationsTab(props) {
  const sessionId = props?.sessionId;
  const cwd = useSessionCwd(sessionId, props?.useSessions);
  const [books, setBooks] = (0, import_react2.useState)([]);
  const [picked, setPicked] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
    let alive = true;
    shelfBooks().then((rows) => {
      if (alive) setBooks(rows);
    }).catch(() => {
    });
    return () => {
      alive = false;
    };
  }, []);
  const autoBook = (0, import_react2.useMemo)(() => {
    const norm = (value) => value.replace(/[\\/]+$/, "").toLowerCase();
    const last = cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "";
    const hit = books.find((row) => norm(row.path) === norm(cwd) || row.name === last);
    return hit ? hit.name : "";
  }, [books, cwd]);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IllustrationsView, { book: picked || autoBook, compact: true, books, onBookChange: setPicked });
}
var HEAD_CSS = `
.gsp-head { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.gsp-head:hover { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.gsp-head:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
`;
function SidepanelHeaderButton({ sessionId, useSessions, openSideTab }) {
  const preset = useSessionPreset(sessionId, useSessions);
  const entry = preset ? PRESET_ENTRY[preset] : void 0;
  if (!entry || !sessionId || typeof openSideTab !== "function") return null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("style", { children: HEAD_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", className: "gsp-head", title: entry.hint, onClick: () => openSideTab(sessionId, entry.kind), children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconScreenshotOutlineRegular, { size: 14 }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: entry.label })
    ] })
  ] });
}
function apply(ctx) {
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ILLUSTRATIONS_ID,
    kind: ILLUSTRATIONS_KIND,
    priority: "extension",
    title: () => "\u63D2\u56FE",
    guide: [{
      id: "illustrations",
      order: 64,
      title: () => "\u63D2\u56FE",
      description: () => "\u5F53\u524D\u4F5C\u54C1\u7684\u56FE\u518C\uFF1A\u6309\u7AE0\u770B\u56FE\u3001\u6302\u63A5\u3001\u4E0A\u4F20\u4E0E\u751F\u6210",
      icon: import_dsh_client_ui_primitives2.IconScreenshotOutlineRegular
    }]
  }), "gaea-sidepanel: illustrations type");
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: ILLUSTRATIONS_ID },
    IllustrationsTab
  ));
  ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register(
    {
      name: "conversation.session.header.utilities",
      id: ID,
      order: 40,
      inject: () => ({ openSideTab: (sessionId, kind) => ctx.sidebarRight.openTabIn(sessionId, kind) })
    },
    SidepanelHeaderButton
  ));
}
var inject = ["slots", "sidebarRight", "sidebarRightTabs"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_SIDEPANEL_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
