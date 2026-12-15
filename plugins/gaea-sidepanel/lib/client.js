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
  ARTIFACTS_KIND: () => ARTIFACTS_KIND,
  ILLUSTRATIONS_KIND: () => ILLUSTRATIONS_KIND,
  MEMORY_NEBULA_KIND: () => MEMORY_NEBULA_KIND,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react3 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/_shared/client/artifacts.tsx
var import_react = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/_shared/client/artifacts-timeline.tsx
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
function effectiveStatusOf(entry, file) {
  if (!entry) return "";
  if (entry.versionHash && file.hash) return entry.versionHash === file.hash ? entry.status : "";
  if (entry.versionAt && file.mtime > entry.versionAt) return "";
  return entry.status;
}
async function postJSON(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
var fetchArtifactsMeta = (sessionId) => fetch(`${SIDEPANEL_API}/artifacts/meta?session=${encodeURIComponent(sessionId)}`).then(async (response) => {
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
});
var postArtifactStatus = (sessionId, path, status) => postJSON(`${SIDEPANEL_API}/artifacts/status`, { session: sessionId, path, status });
var postArtifactRestore = (sessionId, cardId) => postJSON(`${SIDEPANEL_API}/artifacts/restore`, { session: sessionId, cardId });
var fmtStamp = (ms) => {
  if (!Number.isFinite(ms) || ms <= 0) return "\u2014";
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "\u2014";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};
var fmtBytes = (n) => {
  if (!Number.isFinite(n) || n <= 0) return "\u2014";
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
};
function mergedRows(path, meta) {
  if (!meta) return [];
  const rows = [];
  for (const entry of meta.versions[path] || []) {
    rows.push({ key: `v-${entry.at}-${entry.hash}`, atMs: (entry.at || 0) * 1e3, label: "\u767B\u8BB0", isCard: false, bytes: entry.bytes, hash: entry.hash });
  }
  for (const card of meta.journal.cards) {
    if (card.path !== path) continue;
    rows.push({ key: `c-${card.id}`, atMs: Date.parse(card.at) || 0, label: card.tool || "\u5DE5\u5177", isCard: true, card, hash: card.fileHash.slice(0, 8) });
  }
  rows.sort((a, b) => b.atMs - a.atMs);
  return rows.slice(0, 60);
}
var TIMELINE_CSS = `
.gar-timeline { border-top: 1px dashed var(--gar-line-strong); margin: 2px 8px 8px 58px; padding: 8px 10px; background: var(--gar-panel-2); border-radius: 10px; font-size: 12px; }
.gar-timeline-head { display: flex; gap: 8px; align-items: baseline; color: var(--gar-muted); margin-bottom: 6px; }
.gar-timeline-head strong { color: var(--gar-text); font-size: 12px; }
.gar-vrow { display: flex; gap: 8px; align-items: center; padding: 3px 0; min-width: 0; }
.gar-vtime { flex: none; color: var(--gar-muted); font-variant-numeric: tabular-nums; }
.gar-vtag { flex: none; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-panel); border: 1px solid var(--gar-line); color: var(--gar-secondary); white-space: nowrap; }
.gar-vtag.is-card { border-color: color-mix(in srgb, var(--gar-accent) 35%, transparent); color: var(--gar-accent); background: var(--gar-accent-soft); }
.gar-vmeta { flex: 1 1 auto; min-width: 0; color: var(--gar-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-vhash { flex: none; color: var(--gar-muted); font-family: ui-monospace, monospace; font-size: 11px; }
.gar-vrestore { appearance: none; border: 1px solid var(--gar-line); background: var(--gar-panel); color: var(--gar-text); border-radius: 8px; padding: 2px 8px; font: inherit; font-size: 11px; cursor: pointer; flex: none; display: inline-flex; gap: 4px; align-items: center; }
.gar-vrestore:hover:not(:disabled) { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-vrestore:disabled { opacity: .45; cursor: default; }
.gar-vcards { margin-top: 8px; padding-top: 8px; }
.gar-vcards-title { color: var(--gar-text); font-weight: 600; margin-bottom: 4px; display: flex; gap: 8px; align-items: center; }
.gar-ccard { display: flex; gap: 8px; align-items: center; padding: 4px 0; border-bottom: 1px dashed var(--gar-line); min-width: 0; }
.gar-ccard:last-child { border-bottom: 0; }
.gar-ctool { flex: none; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-accent-soft); color: var(--gar-accent); font-weight: 600; white-space: nowrap; }
.gar-ctarget { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--gar-text); }
.gar-ctarget small { color: var(--gar-muted); }
.gar-creason { color: var(--gar-muted); font-size: 11px; flex: none; }
`;
function TimelineExpander({ path, meta, restoring, onRestore }) {
  const rows = mergedRows(path, meta);
  const cardsHere = rows.filter((row) => row.isCard && row.card).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-timeline", role: "region", "aria-label": `\u7248\u672C\u65F6\u95F4\u7EBF ${path}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: TIMELINE_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-timeline-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u7248\u672C\u65F6\u95F4\u7EBF" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: rows.length ? `${rows.length} \u6761\uFF08\u767B\u8BB0\u7248 + \u8BC1\u636E\u5361\uFF09` : "\u8FD8\u6CA1\u6709\u767B\u8BB0\u8BB0\u5F55\uFF1A\u6E05\u5355\u88AB\u62C9\u53D6\u65F6\u5185\u5BB9\u53D8\u8FC7\u624D\u8BB0\u4E00\u7248" })
    ] }),
    rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-vrow", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-vtime", children: fmtStamp(row.atMs) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `gar-vtag${row.isCard ? " is-card" : ""}`, children: row.label }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-vmeta", children: row.isCard && row.card ? `${row.card.action || "\u5199\u5165"}${row.card.actor ? ` \xB7 ${row.card.actor}` : ""}` : fmtBytes(row.bytes || 0) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-vhash", children: row.hash || "" }),
      row.isCard && row.card ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          type: "button",
          className: "gar-vrestore",
          title: row.card.restorable ? "\u628A\u6587\u4EF6\u76D6\u56DE\u8FD9\u5F20\u5361\u7684\u57FA\u7EBF\uFF08\u6062\u590D\u524D\u5185\u5BB9\u4F1A\u7559\u5FEB\u7167\uFF0C\u53EF\u518D\u64A4\u9500\uFF09" : row.card.failReason || "\u4E0D\u53EF\u6062\u590D",
          disabled: !!restoring || !row.card.restorable,
          onClick: () => onRestore(row.card.id, path),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconUnarchiveOutlineRegular, { size: 12 }),
            " \u6062\u590D"
          ]
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-creason", title: "\u767B\u8BB0\u7248\u53EA\u8BB0\u8D26\u4E0D\u7559\u6587\u4EF6\u526F\u672C\uFF1A\u6062\u590D\u8D70\u5E26\u57FA\u7EBF\u5FEB\u7167\u7684\u8BC1\u636E\u5361", children: "\u767B\u8BB0\u7248" })
    ] }, row.key)),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gar-vmeta", style: { whiteSpace: "normal", marginTop: 6 }, children: "\u6062\u590D=\u628A\u6587\u4EF6\u5199\u56DE\u6240\u9009\u7248\u672C\uFF1B\u6062\u590D\u524D\u7684\u5F53\u524D\u5185\u5BB9\u4F1A\u5148\u7559\u5FEB\u7167\uFF08\u6062\u590D\u52A8\u4F5C\u4E5F\u843D\u4E00\u5F20\u5361\uFF0C\u53EF\u518D\u64A4\u9500\uFF09\u3002\u6587\u4EF6\u5728\u8BB0\u5F55\u4E4B\u540E\u53C8\u88AB\u6539\u8FC7\u65F6\u5BBF\u4E3B\u4F1A\u62D2\u7EDD\uFF0C\u7EDD\u4E0D\u8986\u76D6\u624B\u5DE5\u4FEE\u6539\u3002" }),
    cardsHere === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gar-vmeta", style: { color: "var(--gar-muted)", whiteSpace: "normal" }, children: "\u8BE5\u6587\u4EF6\u8FD8\u6CA1\u6709\u5E26\u57FA\u7EBF\u5FEB\u7167\u7684\u8BC1\u636E\u5361\u2014\u2014\u65C1\u8F66\u5199\u7C7B\u5DE5\u5177\uFF08xlsx_apply / docx_apply / xlsx_recalc \u7B49\uFF09\u843D\u5361\u540E\uFF0C\u8FD9\u91CC\u624D\u80FD\u6062\u590D\u3002" })
  ] });
}
function EvidenceSection({ meta, restoring, onRestore }) {
  const cards = (meta?.journal.cards || []).slice();
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-cards", role: "region", "aria-label": "\u8BC1\u636E\u5361", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: TIMELINE_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-vcards", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-vcards-title", children: [
        "\u8BC1\u636E\u5361",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-vmeta", children: cards.length ? `${cards.length} \u5F20\uFF08\u672C\u5DE5\u4F5C\u533A\u5185\u7684\u6587\u4EF6\u5361\uFF0C\u65B0\u2192\u65E7\uFF09` : "\u8FD8\u6CA1\u6709\u8BC1\u636E\u5361" })
      ] }),
      !meta?.journal.available && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gar-vmeta", style: { whiteSpace: "normal" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 12 }),
        " ",
        meta?.journal.reason || "\u8BC1\u636E\u76EE\u5F55\u4E0D\u53EF\u7528",
        "\u2014\u2014\u8BC1\u636E\u5361\u7531\u65C1\u8F66\u5199\u7C7B\u5DE5\u5177\u843D\u8D26\u3002"
      ] }),
      meta?.journal.available && !cards.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gar-vmeta", style: { color: "var(--gar-muted)", whiteSpace: "normal" }, children: "\u8BC1\u636E\u5361\u7531\u65C1\u8F66\u5199\u7C7B\u5DE5\u5177\uFF08xlsx_apply / docx_apply / xlsx_recalc / office \u5B9E\u65F6\u6863\uFF09\u843D\u8D26\uFF0C\u5199\u52A8\u4F5C\u5E26\u6539\u524D\u57FA\u7EBF\u5FEB\u7167\uFF1B\u4F1A\u8BDD\u91CC\u7684 cost_library \u56DE\u6EDA\u4E5F\u5728\u8FD9\u4E00\u672C\u8D26\u4E0A\u3002" }),
      cards.map((card) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gar-ccard", title: card.target, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-ctool", children: card.tool || "\u5DE5\u5177" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gar-ctarget", children: [
          card.path,
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            "\xB7 ",
            card.action,
            " \xB7 ",
            fmtStamp(Date.parse(card.at) || 0),
            card.actor ? ` \xB7 ${card.actor}` : ""
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-vhash", children: card.fileHash.slice(0, 8) }),
        card.restorable ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "gar-vrestore",
            title: "\u628A\u6587\u4EF6\u76D6\u56DE\u8FD9\u5F20\u5361\u7684\u57FA\u7EBF\uFF08\u6062\u590D\u524D\u5185\u5BB9\u4F1A\u7559\u5FEB\u7167\uFF0C\u53EF\u518D\u64A4\u9500\uFF09",
            disabled: !!restoring,
            onClick: () => onRestore(card.id, card.path),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconUnarchiveOutlineRegular, { size: 12 }),
              " \u6062\u590D"
            ]
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gar-creason", children: card.failReason || "\u4E0D\u53EF\u6062\u590D" })
      ] }, card.id || card.at + card.target))
    ] })
  ] });
}

// plugins/_shared/client/artifacts.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var SIDEPANEL_API = "/api/gaea-sidepanel";
var KIND_LABEL = { doc: "\u6587\u6863", sheet: "\u8868\u683C", image: "\u56FE\u7247", archive: "\u538B\u7F29\u5305", other: "\u5176\u4ED6" };
var FILTERS = [
  { key: "all", label: "\u5168\u90E8" },
  { key: "doc", label: "\u6587\u6863" },
  { key: "sheet", label: "\u8868\u683C" },
  { key: "image", label: "\u56FE\u7247" },
  { key: "archive", label: "\u538B\u7F29\u5305" }
];
var STATUS_FILTERS = [
  { key: "all", label: "\u5168\u90E8" },
  { key: "open", label: "\u5F85\u9A8C\u6536" },
  { key: "confirmed", label: "\u5DF2\u9A8C\u6536" },
  { key: "redo", label: "\u8981\u6C42\u4FEE\u6539" }
];
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}
async function getJSON(url) {
  const response = await fetch(url);
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
var fetchArtifacts = (sessionId) => getJSON(`${SIDEPANEL_API}/artifacts?session=${encodeURIComponent(sessionId)}`);
var artifactFileUrl = (sessionId, path, version) => `${SIDEPANEL_API}/artifacts/file?session=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(path)}${version ? `&v=${version}` : ""}`;
async function postJSON2(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
var postArtifactsZip = (sessionId, paths) => postJSON2(`${SIDEPANEL_API}/artifacts/zip`, { session: sessionId, paths });
var zipDownloadUrl = (sessionId, name) => `${SIDEPANEL_API}/artifacts/zip/file?session=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}`;
function sessionFileAddress(sessionId, path) {
  const enc = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ":");
  const normalized = path.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
  return `dsh-resource://file/session/${enc(sessionId)}/${normalized.split("/").map(enc).join("/")}`;
}
function fmtBytes2(n) {
  if (!Number.isFinite(n) || n <= 0) return "\u2014";
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
function fmtDate(seconds) {
  if (!seconds) return "";
  const date = new Date(seconds * 1e3);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
var KIND_GLYPH = { doc: "DOC", sheet: "XLS", image: "IMG", archive: "ZIP", other: "FILE" };
var ARTIFACTS_CSS = `
.gar-root {
  --gar-line: var(--dsw-alias-border-l2);
  --gar-line-strong: var(--dsw-alias-border-l4);
  --gar-panel: var(--dsw-alias-bg-layer-1);
  --gar-panel-2: var(--dsw-alias-bg-layer-2);
  --gar-text: var(--dsw-alias-label-primary);
  --gar-secondary: var(--dsw-alias-label-secondary);
  --gar-muted: var(--dsw-alias-label-tertiary);
  --gar-accent: var(--dsw-alias-state-business-primary);
  --gar-accent-soft: color-mix(in srgb, var(--gar-accent) 10%, transparent);
  --gar-warn: var(--dsw-alias-state-warn-primary);
  --gar-warn-soft: color-mix(in srgb, var(--gar-warn) 12%, transparent);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--gar-text);
  font-size: 13px;
  line-height: 1.5;
}
.gar-root *, .gar-root *::before, .gar-root *::after { box-sizing: border-box; }
.gar-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 14px 6px; flex: none; }
.gar-toolbar-2 { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 0 14px 8px; border-bottom: 1px solid var(--gar-line); flex: none; }
.gar-root.is-compact .gar-toolbar { padding: 8px 10px 4px; }
.gar-root.is-compact .gar-toolbar-2 { padding: 0 10px 8px; }
.gar-chips { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--gar-line); border-radius: 10px; background: var(--gar-panel); }
.gar-chip { appearance: none; border: 0; background: transparent; color: var(--gar-secondary); font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
.gar-chip:hover { color: var(--gar-text); }
.gar-chip[aria-pressed="true"] { background: var(--gar-accent-soft); color: var(--gar-accent); font-weight: 600; }
.gar-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 6px 8px 12px; display: flex; flex-direction: column; }
.gar-row { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px; min-width: 0; }
.gar-row:hover { background: var(--gar-panel-2); }
.gar-glyph { flex: none; width: 40px; height: 40px; border-radius: 8px; background: var(--gar-accent-soft); color: var(--gar-accent); display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; letter-spacing: .04em; overflow: hidden; }
.gar-glyph img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gar-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gar-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-name button { appearance: none; border: 0; background: transparent; padding: 0; font: inherit; color: inherit; cursor: pointer; text-align: left; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-name button:hover { color: var(--gar-accent); }
.gar-sub { font-size: 11px; color: var(--gar-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gar-badge { display: inline-block; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 6px; background: var(--gar-accent-soft); color: var(--gar-accent); margin-left: 6px; vertical-align: 1px; }
.gar-badge.is-ok { background: var(--gar-accent-soft); color: var(--gar-accent); }
.gar-badge.is-redo { background: var(--gar-warn-soft); color: var(--gar-warn); }
.gar-actions { flex: none; display: flex; gap: 4px; opacity: .35; transition: opacity .12s ease; }
.gar-row:hover .gar-actions, .gar-row:focus-within .gar-actions { opacity: 1; }
.gar-root.is-compact .gar-actions { opacity: 1; }
.gar-tool { appearance: none; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--gar-line); border-radius: 8px; background: var(--gar-panel); color: var(--gar-text); cursor: pointer; padding: 0; }
.gar-tool:hover { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-tool:disabled { opacity: .45; cursor: default; }
.gar-tool.is-active { border-color: var(--gar-accent); color: var(--gar-accent); }
.gar-tool.is-active.is-redo { border-color: var(--gar-warn); color: var(--gar-warn); }
.gar-notice { flex: none; padding: 6px 14px; font-size: 12px; color: var(--gar-secondary); border-bottom: 1px solid var(--gar-line); }
.gar-notice.is-error { color: var(--gar-warn); }
.gar-empty { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px 18px; text-align: center; color: var(--gar-secondary); }
.gar-empty strong { font-size: 14px; color: var(--gar-text); }
.gar-empty p { margin: 0; font-size: 12px; max-width: 440px; }
.gar-spin { animation: gar-spin 1s linear infinite; }
@keyframes gar-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .gar-root *, .gar-root *::before, .gar-root *::after { animation: none !important; transition: none !important; }
}
`;
function ArtifactsView({ sessionId = "", compact = false, refreshKey = 0, onPreview }) {
  const [data, setData] = (0, import_react.useState)(null);
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [filter, setFilter] = (0, import_react.useState)("all");
  const [statusFilter, setStatusFilter] = (0, import_react.useState)("all");
  const [query, setQuery] = (0, import_react.useState)("");
  const [pending, setPending] = (0, import_react.useState)("");
  const [lightbox, setLightbox] = (0, import_react.useState)(null);
  const [meta, setMeta] = (0, import_react.useState)(null);
  const [expanded, setExpanded] = (0, import_react.useState)("");
  const [showCards, setShowCards] = (0, import_react.useState)(false);
  const [restoring, setRestoring] = (0, import_react.useState)("");
  const noticeTimer = (0, import_react.useRef)(0);
  const load = (0, import_react.useCallback)(async () => {
    if (!sessionId) {
      setData(null);
      setMeta(null);
      setPhase("idle");
      return;
    }
    setPhase("loading");
    setError("");
    try {
      const list = await fetchArtifacts(sessionId);
      const metaLoaded = await fetchArtifactsMeta(sessionId).catch(() => null);
      setData(list);
      setMeta(metaLoaded && metaLoaded.registry && metaLoaded.versions && metaLoaded.journal ? metaLoaded : null);
      setPhase("ready");
    } catch (reason) {
      setError(messageOf(reason));
      setPhase("failed");
    }
  }, [sessionId]);
  (0, import_react.useEffect)(() => {
    void load();
  }, [load, refreshKey]);
  (0, import_react.useEffect)(() => () => window.clearTimeout(noticeTimer.current), []);
  (0, import_react.useEffect)(() => {
    setQuery("");
    setFilter("all");
    setStatusFilter("all");
    setLightbox(null);
    setExpanded("");
    setShowCards(false);
  }, [sessionId]);
  const registry = meta?.registry || {};
  const versionsOf = (path) => meta?.versions[path]?.length || 0;
  const cardsForPath = (path) => (meta?.journal.cards || []).filter((card) => card.path === path).length;
  const statusOf = (file) => effectiveStatusOf(registry[file.path], file);
  const visible = (0, import_react.useMemo)(() => {
    const needle = query.trim().toLowerCase();
    return (data?.files || []).filter((file) => {
      if (filter !== "all" && file.kind !== filter) return false;
      if (statusFilter !== "all") {
        const status = effectiveStatusOf(registry[file.path], file);
        const effective = status || "open";
        if (effective !== statusFilter) return false;
      }
      if (needle && !`${file.name} ${file.path}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, filter, statusFilter, query, registry]);
  const flash = (message) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 5e3);
  };
  const copyPath = async (file) => {
    try {
      await navigator.clipboard.writeText(file.abs || file.path);
      flash(`\u5DF2\u590D\u5236\uFF1A${file.abs || file.path}`);
    } catch {
      flash(`\u590D\u5236\u5931\u8D25\uFF0C\u8DEF\u5F84\u662F\uFF1A${file.abs || file.path}`);
    }
  };
  const open = async (file, action) => {
    setPending(`${file.path}:${action}`);
    setError("");
    try {
      const payload = await postJSON2(`${SIDEPANEL_API}/artifacts`, { session: sessionId, path: file.path, action });
      if (!payload.ok) throw new Error("\u6253\u5F00\u5931\u8D25");
      flash(action === "reveal" ? `\u5DF2\u5728\u6587\u4EF6\u5939\u4E2D\u5B9A\u4F4D\uFF1A${file.name}` : `\u5DF2\u7528\u9ED8\u8BA4\u7A0B\u5E8F\u6253\u5F00\uFF1A${file.name}`);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setPending("");
    }
  };
  const markFor = async (file, status) => {
    const current = statusOf(file);
    const next = current === status ? "open" : status;
    setPending(`${file.path}:mark`);
    setError("");
    try {
      const payload = await postArtifactStatus(sessionId, file.path, next);
      setMeta((prev) => prev ? { ...prev, registry: payload.registry } : prev);
      flash(
        next === "confirmed" ? `\u5DF2\u6807\u8BB0\u9A8C\u6536\uFF1A${file.name}` : next === "redo" ? `\u5DF2\u6807\u8BB0\u8981\u6C42\u4FEE\u6539\uFF1A${file.name}` : `\u5DF2\u91CD\u65B0\u67E5\u770B\uFF08\u56DE\u5230\u5F85\u9A8C\u6536\uFF09\uFF1A${file.name}`
      );
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setPending("");
    }
  };
  const zipVisible = async () => {
    if (!visible.length) return;
    setError("");
    setPending(":zip");
    try {
      const result = await postArtifactsZip(sessionId, visible.map((file) => file.path));
      flash(`\u5DF2\u6253\u5305 ${result.entries} \u4E2A\u6587\u4EF6\uFF08${fmtBytes2(result.bytes)}\uFF09\uFF1A${result.rel}${result.skipped ? `\uFF1B${result.skipped} \u4E2A\u5DF2\u4E0D\u5728\uFF0C\u8DF3\u8FC7` : ""}`);
      try {
        const anchor = document.createElement("a");
        anchor.href = zipDownloadUrl(sessionId, result.name);
        anchor.download = result.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } catch {
      }
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setPending("");
    }
  };
  const restore = async (cardId, path) => {
    setError("");
    setRestoring(cardId);
    try {
      const result = await postArtifactRestore(sessionId, cardId);
      flash(`\u5DF2\u6062\u590D\u5230\u8BB0\u5F55\u524D\u7248\u672C\uFF1A${result.rel}\uFF08\u6062\u590D\u524D\u5185\u5BB9\u5DF2\u7559\u5FEB\u7167\uFF0C\u53EF\u518D\u64A4\u9500\uFF09`);
      setExpanded("");
      await load();
    } catch (reason) {
      setError(`\u6062\u590D\u5931\u8D25\uFF1A${messageOf(reason)}`);
    } finally {
      setRestoring("");
    }
  };
  const confirmedCount = (data?.files || []).filter((file) => statusOf(file) === "confirmed").length;
  const totalFiles = data?.files.length || 0;
  const cardCount = meta?.journal.cards.length || 0;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: `gar-root${compact ? " is-compact" : ""}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("style", { children: ARTIFACTS_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-toolbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gar-chips", role: "group", "aria-label": "\u4EA7\u7269\u7C7B\u578B", children: FILTERS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-chip", "aria-pressed": filter === item.key, onClick: () => setFilter(item.key), children: item.label }, item.key)) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Input, { value: query, placeholder: "\u641C\u6587\u4EF6\u540D", "aria-label": "\u641C\u6587\u4EF6\u540D", onChange: (event) => setQuery(event.target.value) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { flex: "1 1 auto" } }),
      data && data.files.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-sub", title: data.root, children: [
        data.files.length,
        " \u4E2A",
        data.truncated ? "\uFF08\u53EA\u5217\u6700\u65B0\u7684\uFF09" : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "ghost", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconRefreshOutlineRegular, { size: 13, className: phase === "loading" ? "gar-spin" : void 0 }), disabled: phase === "loading", onClick: () => void load(), "aria-label": "\u5237\u65B0\u4EA7\u7269", title: "\u5237\u65B0" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-toolbar-2", children: [
      meta && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "gar-chips", role: "group", "aria-label": "\u9A8C\u6536\u72B6\u6001", children: STATUS_FILTERS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-chip", "aria-pressed": statusFilter === item.key, onClick: () => setStatusFilter(item.key), children: item.label }, item.key)) }),
      totalFiles > 0 && meta && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-sub", children: [
        "\u5DF2\u9A8C\u6536 ",
        confirmedCount,
        "/",
        totalFiles
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { flex: "1 1 auto" } }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "ghost", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconArchiveOutlineRegular, { size: 13 }), disabled: !visible.length || pending === ":zip", onClick: () => void zipVisible(), "aria-label": "\u6253\u5305\u4E0B\u8F7D", title: `\u6253\u5305\u5F53\u524D\u53EF\u89C1\u4EA7\u7269\uFF08${visible.length} \u4E2A\uFF09\u4E3A zip\uFF0C\u843D .gaea/exports/ \u5E76\u4E0B\u8F7D` }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.Button,
        {
          size: "sm",
          variant: showCards ? "secondary" : "ghost",
          icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChecklistOutlineRegular, { size: 13 }),
          onClick: () => setShowCards((prev) => !prev),
          "aria-label": "\u8BC1\u636E\u5361",
          title: "\u8BC1\u636E\u5361\u5217\u8868\u4E0E\u56DE\u6EDA\uFF08\u65C1\u8F66\u5199\u7C7B\u5DE5\u5177\u843D\u8D26\uFF09",
          children: cardCount > 0 ? `\u8BC1\u636E\u5361 ${cardCount}` : "\u8BC1\u636E\u5361"
        }
      )
    ] }),
    (notice || error) && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: `gar-notice${error ? " is-error" : ""}`, role: error ? "alert" : "status", children: error || notice }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-list", children: [
      phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-empty", role: "status", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u5F53\u524D\u89C6\u56FE\u6CA1\u6709\u4F1A\u8BDD" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: "\u4EA7\u7269\u6309\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u5F52\u6863\uFF1A\u5728\u9020\u4EF7/\u65B9\u6848\u4F1A\u8BDD\u91CC\u6253\u5F00\u8FD9\u4E00\u9875\uFF0C\u5217\u7684\u5C31\u662F\u90A3\u4E2A\u5DE5\u4F5C\u533A\u7684\u4EA7\u51FA\u3002" })
      ] }),
      phase === "loading" && !data && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "gar-sub", children: "\u6B63\u5728\u626B\u63CF\u5DE5\u4F5C\u533A\u2026" }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-empty", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconWarningTriangleOutlineRegular, { size: 18 }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u4EA7\u7269\u8BFB\u53D6\u5931\u8D25" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: /HTTP 404/.test(error) ? "\u53F3\u680F\u6269\u5C55\uFF08gaea-sidepanel\uFF09\u8FD8\u6CA1\u52A0\u8F7D\u3002\u91CD\u542F V5\uFF08start-v5-web.ps1\uFF09\u540E\u751F\u6548\u3002" : error })
      ] }),
      phase === "ready" && !visible.length && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-empty", role: "status", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: data && data.files.length ? "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u7684\u4EA7\u7269" : "\u5DE5\u4F5C\u533A\u91CC\u8FD8\u6CA1\u6709\u4EA7\u7269" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { children: data && data.files.length ? "\u6362\u4E00\u4E2A\u7C7B\u578B\u6216\u5173\u952E\u5B57\u8BD5\u8BD5\u3002" : "\u4F1A\u8BDD\u5199\u51FA\u6587\u6863\u3001\u8868\u683C\u3001\u56FE\u7247\u6216\u300C\u4EA4\u4ED8/\u300D\u76EE\u5F55\u4E0B\u7684\u6587\u4EF6\u540E\uFF0C\u8FD9\u91CC\u4F1A\u5217\u51FA\u6765\u3002" })
      ] }),
      visible.map((file) => {
        const isImage = file.kind === "image";
        const status = statusOf(file);
        const versionCount = versionsOf(file.path);
        const canTimeline = versionCount > 0 || cardsForPath(file.path) > 0;
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-row", title: file.path, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "button",
              {
                type: "button",
                className: "gar-glyph",
                style: { appearance: "none", border: 0, padding: 0, cursor: isImage ? "zoom-in" : "default" },
                "aria-label": isImage ? `\u67E5\u770B\u56FE\u7247 ${file.name}` : void 0,
                onClick: () => {
                  if (isImage) setLightbox(file);
                },
                tabIndex: isImage ? 0 : -1,
                children: isImage ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { src: artifactFileUrl(sessionId, file.path, file.mtime), alt: "", loading: "lazy" }) : KIND_GLYPH[file.kind]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "gar-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-name", children: [
                onPreview ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", title: "\u9884\u89C8", onClick: () => onPreview(file.path), children: file.name }) : file.name,
                file.zone && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gar-badge", title: `${file.zone}/ \u76EE\u5F55\u4E0B\u7684\u6587\u4EF6`, children: file.zone }),
                status === "confirmed" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gar-badge is-ok", title: "\u5DF2\u6807\u8BB0\u9A8C\u6536", children: "\u5DF2\u9A8C\u6536" }),
                status === "redo" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "gar-badge is-redo", title: "\u5DF2\u6807\u8BB0\u8981\u6C42\u4FEE\u6539", children: "\u8981\u6C42\u4FEE\u6539" }),
                versionCount > 1 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-badge", title: `${versionCount} \u4E2A\u767B\u8BB0\u7248\u672C\uFF0C\u70B9\u884C\u5C3E\u65F6\u95F4\u7EBF\u6309\u94AE\u5C55\u5F00`, children: [
                  "v",
                  versionCount
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-sub", children: [
                KIND_LABEL[file.kind],
                " \xB7 ",
                fmtBytes2(file.bytes),
                " \xB7 ",
                fmtDate(file.mtime),
                " \xB7 ",
                file.path
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "gar-actions", children: [
              onPreview && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-tool", "aria-label": "\u9884\u89C8", title: "\u9884\u89C8\uFF08\u53F3\u680F\uFF09", onClick: () => onPreview(file.path), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconEyeOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-tool", "aria-label": "\u6253\u5F00", title: "\u7528\u9ED8\u8BA4\u7A0B\u5E8F\u6253\u5F00", disabled: pending === `${file.path}:open`, onClick: () => void open(file, "open"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconRightUpOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-tool", "aria-label": "\u6240\u5728\u6587\u4EF6\u5939", title: "\u5728\u6587\u4EF6\u5939\u4E2D\u663E\u793A", disabled: pending === `${file.path}:reveal`, onClick: () => void open(file, "reveal"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconFolderOpenOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "gar-tool", "aria-label": "\u590D\u5236\u8DEF\u5F84", title: "\u590D\u5236\u8DEF\u5F84", onClick: () => void copyPath(file), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCopyOutlineRegular, { size: 14 }) }),
              meta && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                  "button",
                  {
                    type: "button",
                    className: `gar-tool${status === "confirmed" ? " is-active" : ""}`,
                    "aria-label": "\u6807\u8BB0\u9A8C\u6536",
                    title: status === "confirmed" ? "\u5DF2\u9A8C\u6536\u2014\u2014\u70B9\u51FB\u91CD\u65B0\u67E5\u770B\uFF08\u56DE\u5230\u5F85\u9A8C\u6536\uFF09" : "\u6807\u8BB0\u5DF2\u9A8C\u6536",
                    disabled: pending === `${file.path}:mark`,
                    onClick: () => void markFor(file, "confirmed"),
                    children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCheckCircleOutlineRegular, { size: 14 })
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                  "button",
                  {
                    type: "button",
                    className: `gar-tool${status === "redo" ? " is-active is-redo" : ""}`,
                    "aria-label": "\u8981\u6C42\u4FEE\u6539",
                    title: status === "redo" ? "\u5DF2\u6807\u8BB0\u8981\u6C42\u4FEE\u6539\u2014\u2014\u70B9\u51FB\u91CD\u65B0\u67E5\u770B\uFF08\u56DE\u5230\u5F85\u9A8C\u6536\uFF09" : "\u8981\u6C42\u4FEE\u6539\uFF08\u9A73\u56DE\uFF09",
                    disabled: pending === `${file.path}:mark`,
                    onClick: () => void markFor(file, "redo"),
                    children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconCloseCircleFillRegular, { size: 14 })
                  }
                )
              ] }),
              canTimeline && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "gar-tool",
                  "aria-label": "\u7248\u672C\u65F6\u95F4\u7EBF",
                  "aria-expanded": expanded === file.path,
                  title: expanded === file.path ? "\u6536\u8D77\u7248\u672C\u65F6\u95F4\u7EBF" : "\u7248\u672C\u65F6\u95F4\u7EBF\uFF08\u767B\u8BB0\u7248 + \u8BC1\u636E\u5361\uFF0C\u53EF\u6062\u590D\uFF09",
                  onClick: () => setExpanded((prev) => prev === file.path ? "" : file.path),
                  children: expanded === file.path ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronDownOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { size: 14 })
                }
              )
            ] })
          ] }),
          expanded === file.path && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(TimelineExpander, { path: file.path, meta, restoring, onRestore: (cardId) => void restore(cardId, file.path) })
        ] }, file.path);
      }),
      showCards && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(EvidenceSection, { meta, restoring, onRestore: (cardId) => void restore(cardId, "") })
    ] }),
    lightbox && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      import_dsh_client_ui_primitives2.ImageLightbox,
      {
        src: artifactFileUrl(sessionId, lightbox.path, lightbox.mtime),
        alt: lightbox.name,
        labels: { dialog: "\u56FE\u7247\u9884\u89C8", close: "\u5173\u95ED\u9884\u89C8" },
        onClose: () => setLightbox(null)
      }
    )
  ] });
}

// plugins/_shared/client/illustrations.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime3 = require("react/jsx-runtime");
var WENXUE_API = "/gaea/wapi";
var DREAM_API = "/api/gaea-dream";
var MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
function messageOf2(error) {
  return error instanceof Error ? error.message : String(error);
}
async function wapi(path, options) {
  const response = await fetch(WENXUE_API + path, options);
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
function postJSON3(path, body) {
  return wapi(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
var illustrationUrl = (book, rel, version) => `${WENXUE_API}/image?book=${encodeURIComponent(book)}&rel=${encodeURIComponent(rel)}${version ? `&v=${version}` : ""}`;
var fetchChapterImages = (book, chapter) => wapi(`/chapter-images?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}`);
var bindIllustrations = (book, chapter, rels) => postJSON3("/illustration/bind", { book, chapter, rels });
var saveIllustration = (input) => postJSON3("/illustration/save", input);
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
function fmtBytes3(n) {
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
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.ImageLightbox, { src, alt, labels: { dialog: "\u63D2\u56FE\u9884\u89C8", close: "\u5173\u95ED\u9884\u89C8" }, onClose });
}
function Binder({ book, item, targets, onDone, onClose }) {
  const all = targets;
  const [path, setPath] = (0, import_react2.useState)(() => {
    const same = targets.find((target) => item.chapter > 0 && target.number === item.chapter);
    return (same || targets[0])?.path || "";
  });
  const [view, setView] = (0, import_react2.useState)(null);
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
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
        setError(messageOf2(reason));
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
      onDone(include ? `\u5DF2\u6302\u5230 ${chapterLabel(all.find((t) => t.path === path))}` : `\u5DF2\u4ECE ${chapterLabel(all.find((t) => t.path === path))} \u64A4\u4E0B`);
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("idle");
    }
  };
  if (!all.length) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u6302\u5230\u7AE0\u8282", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u6302\u5230\u7AE0\u8282" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 14 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gil-hint", children: "\u8FD9\u672C\u4E66\u7684\u300C\u7AE0\u8282\u300D\u300C\u5B9A\u7A3F\u300D\u76EE\u5F55\u91CC\u8FD8\u6CA1\u6709\u7AE0\u8282\u6587\u4EF6\uFF0C\u6CA1\u5904\u53EF\u6302\u3002" })
    ] }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u6302\u5230\u7AE0\u8282", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u6302\u5230\u7AE0\u8282" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 14 }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
      "\u6302\u5230\u54EA\u4E00\u7AE0",
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("select", { className: "gil-select", value: path, onChange: (event) => setPath(event.target.value), children: all.map((target) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: target.path, children: chapterLabel(target) }, target.path)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gil-hint", children: [
      phase === "loading" && "\u6B63\u5728\u8BFB\u53D6\u8FD9\u4E00\u7AE0\u7684\u63D2\u56FE\u58F0\u660E\u2026",
      phase !== "loading" && view && (view.declare > 0 || view.auto > 0 ? `\u8FD9\u4E00\u7AE0\u73B0\u5728\uFF1A\u58F0\u660E ${view.declare} \u5F20${view.auto ? ` + \u6587\u4EF6\u540D\u81EA\u52A8\u914D\u5BF9 ${view.auto} \u5F20` : ""}\u3002` : "\u8FD9\u4E00\u7AE0\u73B0\u5728\u6CA1\u6709\u914D\u56FE\u3002"),
      item.chapter > 0 ? ` \u6587\u4EF6\u540D\u81EA\u5E26\u300C\u7B2C ${item.chapter} \u7AE0\u300D\uFF0C\u5DF2\u81EA\u52A8\u914D\u5BF9\uFF0C\u65E0\u9700\u518D\u6302\u3002` : ""
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gil-hint is-error", role: "alert", children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onClose, children: "\u53D6\u6D88" }),
      attached ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconTrashOutlineRegular, { size: 13 }), disabled: phase === "busy", onClick: () => void apply2(false), children: "\u4ECE\u8FD9\u4E00\u7AE0\u64A4\u4E0B" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconLinkOutlineRegular, { size: 13 }), disabled: phase !== "idle", onClick: () => void apply2(true), children: "\u6302\u5230\u8FD9\u4E00\u7AE0" })
    ] })
  ] }) });
}
function Generator({ book, chapter, onDone, onClose }) {
  const [prompt, setPrompt] = (0, import_react2.useState)("");
  const [name, setName] = (0, import_react2.useState)("");
  const [size, setSize] = (0, import_react2.useState)("1024x1024");
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  const [engine, setEngine] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
    let alive = true;
    dreamCall("getBinding").then((value) => {
      if (alive) setEngine(`${value.binding?.engine || ""} / ${value.binding?.model || ""}`.replace(/^ \/ /, "\u672A\u7ED1\u5B9A"));
    }).catch((reason) => {
      if (alive) setEngine(`\u4E0D\u53EF\u7528\uFF1A${messageOf2(reason)}`);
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
      onDone(`\u5DF2\u751F\u6210\u5E76\u5B58\u8FDB\u300C\u63D2\u56FE/\u300D\uFF08${out.binding.engine} / ${out.binding.model}\uFF09`);
    } catch (reason) {
      setError(messageOf2(reason));
      setPhase("idle");
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gil-overlay", role: "dialog", "aria-label": "\u751F\u6210\u63D2\u56FE", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u751F\u6210\u63D2\u56FE" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u5173\u95ED", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 14 }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
      "\u753B\u9762\u63CF\u8FF0",
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { value: prompt, placeholder: "\u4E3B\u4F53\u3001\u6784\u56FE\u3001\u98CE\u683C\u3001\u5149\u7EBF\u3002\u4F8B\uFF1A\u96E8\u540E\u6854\u56ED\uFF0C\u6668\u96FE\uFF0C\u6C34\u5F69\u63D2\u753B\u98CE\u683C\uFF0C\u67D4\u548C\u4FA7\u5149", onChange: (event) => setPrompt(event.target.value) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
      "\u6587\u4EF6\u540D\uFF08\u53EF\u9009\uFF09",
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gil-input", value: name, placeholder: chapter > 0 ? `\u4E0D\u7ED9\u5219\u53D6\u63CF\u8FF0\u524D\u51E0\u4E2A\u5B57\uFF1B\u843D\u76D8\u81EA\u52A8\u5E26\u300C\u7B2C ${chapter} \u7AE0\u300D\u524D\u7F00` : "\u4E0D\u7ED9\u5219\u53D6\u63CF\u8FF0\u524D\u51E0\u4E2A\u5B57", onChange: (event) => setName(event.target.value) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
      "\u753B\u5E45",
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gil-select", value: size, onChange: (event) => setSize(event.target.value), children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "1024x1024", children: "\u65B9\u5F62 1024\xD71024" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "1024x1792", children: "\u7AD6\u7248 1024\xD71792" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "1792x1024", children: "\u6A2A\u7248 1792\xD71024" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gil-hint", children: [
      "\u5F15\u64CE\uFF1A",
      engine || "\u6B63\u5728\u8BFB\u53D6\u751F\u56FE\u7ED1\u5B9A\u2026",
      "\u3002\u4E0E\u7ED8\u68A6\u9762\u677F\u3001\u4F1A\u8BDD image_gen \u5171\u7528\u4E00\u4E2A\u4F5C\u4E1A\u4F4D\uFF0C\u90A3\u8FB9\u6B63\u5728\u51FA\u56FE\u65F6\u8FD9\u91CC\u4F1A\u6392\u961F\u88AB\u62D2\u3002"
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gil-hint is-error", role: "alert", children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-sheet-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onClose, disabled: phase === "busy", children: "\u53D6\u6D88" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSparkleRegular, { size: 13 }), disabled: phase === "busy" || !prompt.trim(), onClick: () => void run(), children: phase === "busy" ? "\u751F\u6210\u4E2D\u2026" : "\u751F\u6210" })
    ] })
  ] }) });
}
function IllustrationsView({ book, compact = false, chapter: fixedChapter = 0, refreshKey = 0, books, onBookChange }) {
  const [data, setData] = (0, import_react2.useState)(null);
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  const [source, setSource] = (0, import_react2.useState)("all");
  const [chapterPick, setChapterPick] = (0, import_react2.useState)(0);
  const [query, setQuery] = (0, import_react2.useState)("");
  const [notice, setNotice] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [lightbox, setLightbox] = (0, import_react2.useState)(null);
  const [binder, setBinder] = (0, import_react2.useState)(null);
  const [generator, setGenerator] = (0, import_react2.useState)(false);
  const [dropping, setDropping] = (0, import_react2.useState)(false);
  const uploadRef = (0, import_react2.useRef)(null);
  const noticeTimer = (0, import_react2.useRef)(0);
  const load = (0, import_react2.useCallback)(async () => {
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
      setError(messageOf2(reason));
      setPhase("failed");
    }
  }, [book]);
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load, refreshKey]);
  (0, import_react2.useEffect)(() => () => window.clearTimeout(noticeTimer.current), []);
  (0, import_react2.useEffect)(() => {
    setChapterPick(0);
    setQuery("");
    setBinder(null);
    setLightbox(null);
  }, [book]);
  const chapter = fixedChapter > 0 ? fixedChapter : chapterPick;
  const chapterOptions = (0, import_react2.useMemo)(() => {
    const numbers = /* @__PURE__ */ new Set();
    for (const item of data?.images || []) if (item.chapter > 0) numbers.add(item.chapter);
    for (const target of data?.chapters || []) if (target.number > 0) numbers.add(target.number);
    return Array.from(numbers).sort((a, b) => a - b);
  }, [data]);
  const visible = (0, import_react2.useMemo)(() => {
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
      setError(messageOf2(reason));
    } finally {
      setBusy(false);
    }
  };
  const onDrop = (event) => {
    event.preventDefault();
    setDropping(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length) void upload(event.dataTransfer.files);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: `gil-root${compact ? " is-compact" : ""}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: ILLUSTRATION_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-toolbar", children: [
      books && books.length > 0 && onBookChange && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gil-select", value: book, "aria-label": "\u9009\u62E9\u4F5C\u54C1", onChange: (event) => onBookChange(event.target.value), children: [
        !book && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u9009\u62E9\u4F5C\u54C1" }),
        books.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: row.name, children: row.name }, row.name))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-chips", role: "group", "aria-label": "\u56FE\u7247\u6765\u6E90", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "all", onClick: () => setSource("all"), children: "\u5168\u90E8" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "uploads", onClick: () => setSource("uploads"), children: "\u751F\u6210" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-chip", "aria-pressed": source === "workspace", onClick: () => setSource("workspace"), children: "\u5176\u4ED6" })
      ] }),
      fixedChapter <= 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gil-select", value: chapterPick, "aria-label": "\u6309\u7AE0\u8282\u7B5B\u9009", onChange: (event) => setChapterPick(Number(event.target.value) || 0), children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: 0, children: "\u5168\u90E8\u7AE0\u8282" }),
        chapterOptions.map((n) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("option", { value: n, children: [
          "\u7B2C ",
          n,
          " \u7AE0"
        ] }, n))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        import_dsh_client_ui_primitives3.Input,
        {
          value: query,
          placeholder: "\u641C\u6587\u4EF6\u540D",
          "aria-label": "\u641C\u6587\u4EF6\u540D",
          onChange: (event) => setQuery(event.target.value)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gil-spacer" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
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
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconUploadOutlineRegular, { size: 13 }), disabled: !book || busy, onClick: () => uploadRef.current?.click(), title: "\u4E0A\u4F20\u56FE\u7247\uFF0C\u5B58\u8FDB\u4E66\u7684\u300C\u63D2\u56FE/\u300D\u76EE\u5F55", children: "\u4E0A\u4F20" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSparkleRegular, { size: 13 }), disabled: !book || busy, onClick: () => setGenerator(true), title: "\u7528\u7ED8\u68A6\u7684\u5F15\u64CE\u751F\u6210\u4E00\u5F20\uFF0C\u5B58\u8FDB\u4E66\u7684\u300C\u63D2\u56FE/\u300D\u76EE\u5F55", children: "\u751F\u6210" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "ghost", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 13, className: phase === "loading" ? "gil-spin" : void 0 }), disabled: phase === "loading", onClick: () => void load(), "aria-label": "\u5237\u65B0\u56FE\u518C", title: "\u5237\u65B0" })
    ] }),
    (notice || error) && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: `gil-notice${error ? " is-error" : ""}`, role: error ? "alert" : "status", children: error || notice }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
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
          phase === "loading" && !data && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gil-hint", children: "\u6B63\u5728\u8BFB\u53D6\u56FE\u518C\u2026" }),
          phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-empty", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconWarningTriangleOutlineRegular, { size: 18 }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u56FE\u518C\u8BFB\u53D6\u5931\u8D25" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: /HTTP 404/.test(error) ? "\u6587\u5B66\u65C1\u8F66\u8FD8\u662F\u65E7\u7248\u672C\uFF08\u6CA1\u6709\u63D2\u56FE\u8DEF\u7531\uFF09\u3002\u91CD\u542F V5\uFF08start-v5-web.ps1\uFF09\u540E\u751F\u6548\u3002" : error })
          ] }),
          phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u5148\u9009\u4E00\u672C\u4E66" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: "\u63D2\u56FE\u6309\u4E66\u5F52\u6863\uFF1A\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u662F\u54EA\u672C\u4E66\uFF0C\u56FE\u518C\u5C31\u662F\u54EA\u672C\u4E66\u7684\u3002" })
          ] }),
          phase === "ready" && !visible.length && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-empty", role: "status", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconScreenshotOutlineRegular, { size: 18 }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: data && data.images.length ? "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u7684\u56FE" : "\u8FD9\u672C\u4E66\u8FD8\u6CA1\u6709\u63D2\u56FE" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: data && data.images.length ? "\u6362\u4E00\u4E2A\u6765\u6E90\u6216\u7AE0\u53F7\u8BD5\u8BD5\u3002" : "\u8BA9\u4F1A\u8BDD\u7528 image_gen \u51FA\u56FE\uFF08\u6587\u4EF6\u540D\u5E26\u300C\u7B2CN\u7AE0\u300D\u5373\u81EA\u52A8\u914D\u5BF9\uFF09\uFF0C\u6216\u5728\u8FD9\u91CC\u4E0A\u4F20\u3001\u751F\u6210\u3002" })
          ] }),
          visible.map((item) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gil-card", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "gil-card-open", onClick: () => setLightbox(item), title: item.rel, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gil-thumb", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("img", { src: illustrationUrl(book, item.rel, item.modTime), alt: item.name, loading: "lazy" }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gil-card-meta", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gil-card-name", children: item.name }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gil-card-sub", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: `gil-badge${item.source === "uploads" ? "" : " is-auto"}`, children: item.source === "uploads" ? "\u751F\u6210" : "\u5176\u4ED6" }),
                  item.chapter > 0 ? `\u7B2C ${item.chapter} \u7AE0 \xB7 ` : "",
                  fmtBytes3(item.size)
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gil-card-tools", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u6302\u5230\u7AE0\u8282", title: "\u6302\u5230\u7AE0\u8282", disabled: !data?.chapters.length, onClick: () => setBinder(item), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconLinkOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gil-tool", "aria-label": "\u590D\u5236\u8DEF\u5F84", title: "\u590D\u5236\u8DEF\u5F84", onClick: () => void copyPath(item.rel), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCopyOutlineRegular, { size: 14 }) })
            ] })
          ] }, item.rel))
        ]
      }
    ),
    lightbox && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Lightbox, { src: illustrationUrl(book, lightbox.rel, lightbox.modTime), alt: lightbox.name, onClose: () => setLightbox(null) }),
    binder && data && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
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
    generator && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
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
var import_jsx_runtime4 = require("react/jsx-runtime");
var ID = "gaea-sidepanel";
var ARTIFACTS_KIND = "gaea-artifacts";
var ILLUSTRATIONS_KIND = "gaea-illustrations";
var MEMORY_NEBULA_KIND = "gaea-memory-nebula";
var ARTIFACTS_ID = `${ID}/artifacts`;
var ILLUSTRATIONS_ID = `${ID}/illustrations`;
var MEMORY_NEBULA_ID = `${ID}/memory-nebula`;
var PRESET_ENTRY = {
  cost: { kind: ARTIFACTS_KIND, label: "\u4EA7\u7269", hint: "\u5728\u53F3\u680F\u67E5\u770B\u672C\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684\u4EA7\u7269" },
  proposal: { kind: ARTIFACTS_KIND, label: "\u4EA7\u7269", hint: "\u5728\u53F3\u680F\u67E5\u770B\u672C\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684\u4EA7\u7269" },
  wenxue: { kind: ILLUSTRATIONS_KIND, label: "\u63D2\u56FE", hint: "\u5728\u53F3\u680F\u67E5\u770B\u5F53\u524D\u4F5C\u54C1\u7684\u63D2\u56FE" }
};
var sideCtx = null;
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
function ArtifactsTab(props) {
  const tabInfo = props && props.hooks && typeof props.hooks.tabInfo === "function" ? props.hooks.tabInfo() : null;
  const openPreview = (path) => {
    const sessionId = props?.sessionId;
    if (!sessionId) return;
    const address = sessionFileAddress(sessionId, path);
    try {
      const openResource = tabInfo?.tab?.actions?.openResource;
      if (typeof openResource === "function") openResource(address);
      else sideCtx?.sidebarRight?.openResource(address);
    } catch (error) {
      console.warn("[gaea-sidepanel] open preview failed:", error);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ArtifactsView, { sessionId: props?.sessionId, compact: true, onPreview: openPreview });
}
function IllustrationsTab(props) {
  const sessionId = props?.sessionId;
  const cwd = useSessionCwd(sessionId, props?.useSessions);
  const [books, setBooks] = (0, import_react3.useState)([]);
  const [picked, setPicked] = (0, import_react3.useState)("");
  (0, import_react3.useEffect)(() => {
    let alive = true;
    shelfBooks().then((rows) => {
      if (alive) setBooks(rows);
    }).catch(() => {
    });
    return () => {
      alive = false;
    };
  }, []);
  const autoBook = (0, import_react3.useMemo)(() => {
    const norm = (value) => value.replace(/[\\/]+$/, "").toLowerCase();
    const last = cwd.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "";
    const hit = books.find((row) => norm(row.path) === norm(cwd) || row.name === last);
    return hit ? hit.name : "";
  }, [books, cwd]);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(IllustrationsView, { book: picked || autoBook, compact: true, books, onBookChange: setPicked });
}
var NEBULA_PORTS = [8899, ...Array.from({ length: 23 }, (_, i) => 8898 + i)];
async function findNebulaServer() {
  const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(1e3) : void 0;
  const hits = await Promise.all(NEBULA_PORTS.map(async (port) => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal });
      if (!res.ok) return 0;
      const json = await res.json().catch(() => null);
      return json && json.service === "dsh-nebula-memory" ? port : 0;
    } catch {
      return 0;
    }
  }));
  return hits.find(Boolean) || 0;
}
var NEBULA_SHELL = {
  position: "relative",
  width: "100%",
  height: "100%",
  minHeight: "calc(100vh - 132px)",
  background: "var(--dsw-alias-bg-base)",
  overflow: "hidden"
};
function MemoryNebulaTab() {
  const [port, setPort] = (0, import_react3.useState)(0);
  const [failed, setFailed] = (0, import_react3.useState)(false);
  const rev = (0, import_react3.useMemo)(() => Date.now(), []);
  (0, import_react3.useEffect)(() => {
    let alive = true;
    (async () => {
      for (let attempt = 0; attempt < 8 && alive; attempt += 1) {
        const hit = await findNebulaServer();
        if (!alive) return;
        if (hit) {
          setPort(hit);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      if (alive) setFailed(true);
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (port) {
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: NEBULA_SHELL, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "iframe",
      {
        src: `http://127.0.0.1:${port}/?rev=${rev}`,
        title: "Memory Nebula",
        allow: "clipboard-read; clipboard-write",
        style: { display: "block", width: "100%", height: "100%", minHeight: "calc(100vh - 132px)", border: "0", background: "var(--dsw-alias-bg-base)", colorScheme: "light dark" }
      }
    ) });
  }
  const tip = failed ? "\u8BB0\u5FC6\u661F\u4E91\u5F15\u64CE\u6CA1\u6709\u8FDE\u4E0A\uFF08127.0.0.1:8899 \u65E0\u54CD\u5E94\uFF09\u3002\u91CD\u542F V5 \u540E\u518D\u8BD5\uFF1B\u6392\u67E5\u770B home/memory-nebula.log\u3002" : "\u6B63\u5728\u8FDE\u63A5\u8BB0\u5FC6\u661F\u4E91\u2026";
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { ...NEBULA_SHELL, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--dsw-alias-label-secondary)", fontFamily: "system-ui, sans-serif", fontSize: 13, letterSpacing: ".08em" }, children: tip });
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
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("style", { children: HEAD_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "gsp-head", title: entry.hint, onClick: () => openSideTab(sessionId, entry.kind), children: [
      entry.kind === ILLUSTRATIONS_KIND ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconScreenshotOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconDeliverDocRegular, { size: 14 }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: entry.label })
    ] })
  ] });
}
function apply(ctx) {
  sideCtx = ctx;
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ARTIFACTS_ID,
    kind: ARTIFACTS_KIND,
    priority: "extension",
    title: () => "\u4EA7\u7269",
    guide: [{
      id: "artifacts",
      order: 64,
      title: () => "\u4EA7\u7269",
      description: () => "\u5F53\u524D\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684\u4EA7\u51FA\u6587\u4EF6\uFF1A\u9884\u89C8\u3001\u6253\u5F00\u3001\u5B9A\u4F4D",
      icon: import_dsh_client_ui_primitives4.IconDeliverDocRegular
    }]
  }), "gaea-sidepanel: artifacts type");
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ILLUSTRATIONS_ID,
    kind: ILLUSTRATIONS_KIND,
    priority: "extension",
    title: () => "\u63D2\u56FE",
    guide: [{
      id: "illustrations",
      order: 65,
      title: () => "\u63D2\u56FE",
      description: () => "\u5F53\u524D\u4F5C\u54C1\u7684\u56FE\u518C\uFF1A\u6309\u7AE0\u770B\u56FE\u3001\u6302\u63A5\u3001\u4E0A\u4F20\u4E0E\u751F\u6210",
      icon: import_dsh_client_ui_primitives4.IconScreenshotOutlineRegular
    }]
  }), "gaea-sidepanel: illustrations type");
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: MEMORY_NEBULA_ID,
    kind: MEMORY_NEBULA_KIND,
    priority: "extension",
    title: () => "\u8BB0\u5FC6\u661F\u4E91",
    guide: [{
      id: "memory-nebula",
      order: 66,
      title: () => "\u8BB0\u5FC6\u661F\u4E91",
      description: () => "\u672C\u5730\u957F\u671F\u8BB0\u5FC6\u5E93\uFF08M7\uFF09\uFF1A\u8BB0\u5FC6\u56FE\u8C31\u3001\u53EC\u56DE\u4E0E\u7EDF\u8BA1",
      icon: import_dsh_client_ui_primitives4.IconSparkleRegular
    }]
  }), "gaea-sidepanel: memory-nebula type");
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: ARTIFACTS_ID },
    ArtifactsTab
  ));
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: ILLUSTRATIONS_ID },
    IllustrationsTab
  ));
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: MEMORY_NEBULA_ID },
    MemoryNebulaTab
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
