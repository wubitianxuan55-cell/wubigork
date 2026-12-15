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
var import_react2 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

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

// plugins/gaea-cost/client/index.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var PANEL_ID = "gaea-cost";
var API = "/gaea/api";
var EMPTY_TOTALS = {
  direct: 0,
  labor: 0,
  material: 0,
  machine: 0,
  management: 0,
  profit: 0,
  regulatory: 0,
  beforeTax: 0,
  tax: 0,
  total: 0
};
var TAB_META = [
  { key: "projects", label: "\u9879\u76EE\u6E05\u5355", hint: "\u9879\u76EE\u3001\u6E05\u5355\u4E0E\u53D6\u8D39" },
  { key: "quotas", label: "\u4F01\u4E1A\u5B9A\u989D", hint: "\u5B9A\u989D\u4E0E\u542B\u91CF\u5206\u6790" },
  { key: "resources", label: "\u5DE5\u6599\u673A", hint: "\u8D44\u6E90\u4EF7\u683C\u4E0E\u8C03\u4EF7\u5386\u53F2" },
  { key: "artifacts", label: "\u4EA7\u7269", hint: "\u672C\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684\u4EA7\u51FA\u6587\u4EF6" },
  { key: "logs", label: "\u8FD0\u7EF4\u65E5\u5FD7", hint: "\u8C03\u7528\u4E0E\u9519\u8BEF\u8FFD\u8E2A" }
];
var TAB_ICONS = {
  projects: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconListPenOutlineRegular, { size: 16 }),
  quotas: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconLayersOutlineRegular, { size: 16 }),
  resources: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDataOutlineRegular, { size: 16 }),
  artifacts: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDeliverDocRegular, { size: 16 }),
  logs: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconClockOutlineRegular, { size: 16 })
};
var ROOT_CSS = `
.gcl-root {
  --gcl-accent: var(--dsw-alias-state-business-primary);
  --gcl-accent-soft: color-mix(in srgb, var(--gcl-accent) 10%, transparent);
  --gcl-accent-mid: color-mix(in srgb, var(--gcl-accent) 18%, transparent);
  --gcl-line: var(--dsw-alias-border-l2);
  --gcl-line-strong: var(--dsw-alias-border-l4);
  --gcl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --gcl-panel-2: var(--dsw-alias-bg-layer-2);
  --gcl-muted: var(--dsw-alias-label-tertiary);
  --gcl-secondary: var(--dsw-alias-label-secondary);
  --gcl-text: var(--dsw-alias-label-primary);
  --gcl-danger: var(--dsw-alias-state-error-primary);
  --gcl-warn: var(--dsw-alias-state-warn-primary);
  --gcl-info: var(--dsw-alias-state-business-primary);
  --gcl-ok: var(--dsw-alias-state-success-primary);
  --gcl-tint-cool: color-mix(in srgb, var(--gcl-info) 7%, var(--dsw-alias-bg-base));
  --gcl-tint-mint: color-mix(in srgb, var(--gcl-ok) 6%, var(--dsw-alias-bg-base));
  --gcl-tint-warm: color-mix(in srgb, var(--gcl-warn) 6%, var(--dsw-alias-bg-base));
  --gcl-tint-accent: color-mix(in srgb, var(--gcl-accent) 6%, var(--dsw-alias-bg-base));
  --gcl-surface-card: color-mix(in srgb, var(--gcl-panel-2) 42%, var(--dsw-alias-bg-base));
  --gcl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 12.5px;
  container-type: inline-size;
  container-name: gaea-cost;
}
.gcl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.gcl-root *, .gcl-root *::before, .gcl-root *::after { box-sizing: border-box; }
.gcl-root button, .gcl-root input, .gcl-root select, .gcl-root textarea { font: inherit; }
.gcl-root button, .gcl-root a, .gcl-root [tabindex] { touch-action: manipulation; }
.gcl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: 2px;
}
.gcl-root ::selection { background: color-mix(in srgb, var(--gcl-accent) 28%, transparent); }
.gcl-home {
  position: relative;
  display: block;
  overflow: auto;
  background:
    radial-gradient(circle at 82% 12%, color-mix(in srgb, var(--gcl-accent) 10%, transparent), transparent 34%),
    radial-gradient(circle at 8% 100%, color-mix(in srgb, var(--gcl-ok) 5%, transparent), transparent 30%),
    var(--dsw-alias-bg-base);
}
.gcl-home-ambient {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.gcl-home-ambient::after {
  content: "COST";
  position: absolute;
  right: -1.5vw;
  bottom: 1vh;
  color: color-mix(in srgb, var(--gcl-text) 3.2%, transparent);
  font-family: var(--gcl-mono);
  font-size: clamp(150px, 23vw, 340px);
  font-weight: 750;
  letter-spacing: -.09em;
  line-height: .75;
}
.gcl-home-shell {
  position: relative;
  z-index: 1;
  width: min(100%, 1180px);
  min-height: 100%;
  margin: 0 auto;
  padding: 36px 52px 28px;
  display: flex;
  flex-direction: column;
}
.gcl-home-top { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.gcl-home-brand { display: flex; align-items: center; gap: 11px; }
.gcl-home-mark {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gcl-accent) 28%, var(--gcl-line));
  border-radius: 8px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
}
.gcl-home-brand-copy { display: grid; gap: 2px; }
.gcl-home-brand-copy strong { color: var(--gcl-text); font-size: 15px; font-weight: 660; letter-spacing: -.02em; }
.gcl-home-brand-copy span { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 8.5px; letter-spacing: .12em; }
.gcl-home-local { display: inline-flex; align-items: center; gap: 7px; color: var(--gcl-muted); font-size: 10px; }
.gcl-home-local i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--gcl-ok);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--gcl-ok) 10%, transparent);
}
.gcl-home-hero {
  min-height: 490px;
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, .65fr);
  align-items: center;
  gap: clamp(44px, 7vw, 92px);
  padding: 46px 0 48px;
}
.gcl-home-copy { max-width: 780px; animation: gcl-home-rise 420ms ease both; }
.gcl-home-kicker { margin: 0; color: var(--gcl-accent); font-size: 10px; font-weight: 650; letter-spacing: .12em; }
.gcl-home-copy h1 {
  margin: 16px 0 20px;
  color: var(--gcl-text);
  font-size: clamp(42px, 5.3vw, 72px);
  font-weight: 680;
  letter-spacing: -.06em;
  line-height: 1.03;
  text-wrap: balance;
}
.gcl-home-copy h1 span { color: var(--gcl-secondary); font-weight: 470; }
.gcl-home-lead {
  max-width: 530px;
  margin: 0;
  color: var(--gcl-secondary);
  font-size: 13.5px;
  line-height: 1.8;
}
.gcl-home-actions { display: flex; align-items: center; margin-top: 32px; }
.gcl-home-primary {
  min-width: 148px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 0 16px 0 18px;
  border: .5px solid var(--gcl-text);
  border-radius: 9px;
  background: var(--gcl-text);
  color: var(--dsw-alias-bg-base);
  font-size: 12px;
  font-weight: 620;
  cursor: pointer;
  transition: transform 180ms ease, opacity 180ms ease, box-shadow 180ms ease;
}
.gcl-home-primary:hover { transform: translateY(-1px); box-shadow: 0 10px 28px color-mix(in srgb, var(--gcl-text) 14%, transparent); }
.gcl-home-primary:active { transform: translateY(1px); }
.gcl-home-overview {
  align-self: end;
  padding: 4px 0 6px 28px;
  border-left: .5px solid var(--gcl-line);
  animation: gcl-home-rise 420ms 80ms ease both;
}
.gcl-home-overview-label { margin: 0 0 18px; color: var(--gcl-muted); font-size: 9.5px; font-weight: 600; letter-spacing: .08em; }
.gcl-home-metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  padding: 14px 0;
  border-bottom: .5px solid var(--gcl-line);
}
.gcl-home-metric:last-child { border-bottom: 0; }
.gcl-home-metric strong {
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 27px;
  font-weight: 560;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.045em;
}
.gcl-home-metric span { color: var(--gcl-muted); font-size: 10px; white-space: nowrap; }
.gcl-home-route {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 19px 0;
  border-top: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
  animation: gcl-home-rise 420ms 140ms ease both;
}
.gcl-home-route > div { display: flex; align-items: center; gap: 10px; }
.gcl-home-route strong { color: var(--gcl-secondary); font-size: 10.5px; font-weight: 560; }
.gcl-home-route i { width: 28px; height: 1px; background: linear-gradient(90deg, var(--gcl-line-strong), var(--gcl-accent)); }
.gcl-home-foot { display: flex; justify-content: space-between; gap: 16px; padding-top: 6px; color: var(--gcl-muted); font-size: 9px; }
@keyframes gcl-home-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
.gcl-sr {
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
.gcl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gcl-line);
  background:
    radial-gradient(circle at 18% -80%, color-mix(in srgb, var(--gcl-accent) 15%, transparent), transparent 48%),
    linear-gradient(180deg, color-mix(in srgb, var(--gcl-panel-2) 48%, transparent), transparent);
}
.gcl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.gcl-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gcl-accent) 38%, var(--gcl-line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-accent-soft) 72%, var(--gcl-panel));
  color: var(--gcl-accent);
}
.gcl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.gcl-title { font-size: 15px; font-weight: 680; line-height: 1.2; letter-spacing: -.015em; white-space: nowrap; }
.gcl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gcl-live svg { color: var(--gcl-ok); }
.gcl-nav {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
}
.gcl-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.gcl-header-error {
  max-width: 170px;
  overflow: hidden;
  color: var(--gcl-warn);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-tabs {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}
.gcl-tabs::-webkit-scrollbar { display: none; }
.gcl-tab {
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
  color: var(--gcl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-tab[aria-selected="true"] {
  background: var(--gcl-accent-soft);
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--gcl-accent);
}
.gcl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--gcl-text) 6%, transparent);
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gcl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.gcl-workspace {
  position: relative;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr) 348px;
  overflow: hidden;
}
.gcl-workspace.is-narrow { grid-template-columns: 216px minmax(0, 1fr); }
.gcl-workspace.is-narrow[data-detail="open"] {
  grid-template-columns: minmax(0, 1fr) minmax(320px, 38%);
}
.gcl-workspace[data-detail="open"][data-detail-kind="bill"] {
  grid-template-columns: 236px minmax(300px, 1fr) clamp(580px, 44%, 640px);
}
.gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
  grid-template-columns: minmax(0, 1fr) minmax(560px, 54%);
}
.gcl-workspace[data-detail="open"][data-detail-kind="quota"] {
  grid-template-columns: 236px minmax(320px, 1fr) clamp(460px, 38%, 520px);
}
.gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
  grid-template-columns: minmax(0, 1fr) minmax(420px, 48%);
}
.gcl-workspace.is-narrow[data-detail="open"] .gcl-rail { display: none; }
.gcl-workspace[data-detail="closed"] { grid-template-columns: 236px minmax(0, 1fr); }
.gcl-workspace.is-narrow[data-detail="closed"] { grid-template-columns: 216px minmax(0, 1fr); }
.gcl-workspace[data-detail="closed"] .gcl-detail { display: none; }
.gcl-rail, .gcl-center, .gcl-detail { min-width: 0; min-height: 0; }
.gcl-rail {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gcl-line);
  background: linear-gradient(180deg, var(--gcl-tint-cool), color-mix(in srgb, var(--gcl-panel) 74%, var(--dsw-alias-bg-base)));
}
.gcl-center {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, color-mix(in srgb, var(--gcl-tint-cool) 42%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 180px);
}
.gcl-detail {
  display: flex;
  flex-direction: column;
  border-left: .5px solid var(--gcl-line);
  background: linear-gradient(180deg, var(--gcl-tint-warm), color-mix(in srgb, var(--gcl-panel) 70%, var(--dsw-alias-bg-base)) 220px);
}
.gcl-workspace.is-narrow .gcl-detail {
  position: static;
  width: auto;
  border-left: .5px solid var(--gcl-line);
  box-shadow: none;
}
.gcl-rail-head, .gcl-detail-head {
  min-height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  border-bottom: .5px solid var(--gcl-line);
}
.gcl-rail-head { background: color-mix(in srgb, var(--gcl-tint-mint) 74%, var(--gcl-panel-2)); }
.gcl-section-title { min-width: 0; overflow: hidden; font-size: 12px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.gcl-count { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 10px; font-variant-numeric: tabular-nums; }
.gcl-spacer { flex: 1 1 auto; }
.gcl-rail-tools { flex: none; padding: 8px; border-bottom: .5px solid var(--gcl-line); }
.gcl-searchbox { width: 100%; }
.gcl-searchbox input {
  width: 100%;
  height: 30px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11.5px;
}
.gcl-searchbox input::placeholder { color: var(--gcl-muted); }
.gcl-rail-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; padding: 5px 6px 14px; }
.gcl-rail-group + .gcl-rail-group { margin-top: 9px; }
.gcl-rail-caption {
  margin: 0;
  padding: 5px 7px 4px;
  color: var(--gcl-muted);
  font-size: 10px;
  font-weight: 550;
}
.gcl-rail-hint {
  margin: 7px 7px 2px;
  color: var(--gcl-muted);
  font-size: 9.5px;
  line-height: 1.55;
}
.gcl-subcategory-group {
  padding-top: 7px;
  border-top: .5px solid var(--gcl-line);
}
.gcl-subcategory-item {
  min-height: 30px;
  align-items: center;
  padding: 4px 8px;
  border-color: transparent;
  background: transparent;
}
.gcl-subcategory-item + .gcl-subcategory-item { margin-top: 1px; }
.gcl-subcategory-item:hover { border-color: var(--gcl-line); }
.gcl-subcategory-item.is-active {
  border-color: color-mix(in srgb, var(--gcl-accent) 28%, transparent);
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-subcategory-item .gcl-rail-index { width: 18px; }
.gcl-subcategory-item .gcl-rail-title { font-size: 10.5px; }
.gcl-rail-item {
  width: 100%;
  min-height: 46px;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border: .5px solid color-mix(in srgb, var(--gcl-line) 72%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-surface-card) 76%, transparent);
  color: var(--gcl-text);
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-rail-item + .gcl-rail-item { margin-top: 3px; }
.gcl-rail-item:nth-child(odd) { background: color-mix(in srgb, var(--gcl-tint-cool) 44%, transparent); }
.gcl-rail-item:nth-child(even) { background: color-mix(in srgb, var(--gcl-tint-mint) 42%, transparent); }
.gcl-rail-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-rail-item.is-active {
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-rail-index {
  width: 22px;
  flex: none;
  padding-top: 1px;
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
}
.gcl-rail-item.is-active .gcl-rail-index { color: var(--gcl-accent); }
.gcl-rail-copy { min-width: 0; flex: 1 1 auto; }
.gcl-rail-title {
  display: block;
  overflow: hidden;
  color: var(--gcl-text);
  font-size: 11.5px;
  font-weight: 550;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-rail-meta {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  overflow: hidden;
  color: var(--gcl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gcl-rail-meta span { overflow: hidden; text-overflow: ellipsis; }
.gcl-context-item {
  min-height: 32px;
  align-items: center;
  padding: 5px 8px;
}
.gcl-context-item .gcl-rail-index { width: 18px; }
.gcl-context-count {
  flex: none;
  color: var(--gcl-muted);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gcl-center-head {
  min-height: 44px;
  flex: none;
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 7px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--gcl-line);
  background: color-mix(in srgb, var(--gcl-tint-cool) 66%, var(--gcl-panel));
}
.gcl-center-head .gcl-crumbs { flex: 0 1 230px; }
.gcl-center-head .gcl-toolbar-search { width: min(240px, 28%); min-width: 160px; flex: 0 1 240px; }
.gcl-center-head .gcl-chip-row { flex: 1 1 220px; }
.gcl-center-head :is(.gcl-count, .gcl-select, button) { flex: none; }
.gcl-detail-head { background: color-mix(in srgb, var(--gcl-tint-warm) 70%, var(--gcl-panel)); }
.gcl-crumbs { min-width: 0; display: flex; align-items: center; gap: 5px; overflow: hidden; color: var(--gcl-muted); font-size: 10.5px; white-space: nowrap; }
.gcl-crumbs > span { overflow: hidden; text-overflow: ellipsis; }
.gcl-crumbs > span:last-child { color: var(--gcl-text); }
.gcl-toolbar-search { width: min(280px, 42%); min-width: 170px; flex: 1 1 190px; }
.gcl-select {
  height: 30px;
  max-width: 180px;
  padding: 0 27px 0 9px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11.5px;
}
.gcl-chip-row { display: flex; min-width: 0; flex: 1 1 240px; gap: 4px; overflow-x: auto; scrollbar-width: none; }
.gcl-chip-row::-webkit-scrollbar { display: none; }
.gcl-chip {
  height: 26px;
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 0 8px;
  border: .5px solid var(--gcl-line);
  border-radius: 7px;
  background: transparent;
  color: var(--gcl-secondary);
  font-size: 10.5px;
  cursor: pointer;
  white-space: nowrap;
}
.gcl-chip:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-chip.is-active { border-color: color-mix(in srgb, var(--gcl-accent) 35%, transparent); background: var(--gcl-accent-soft); color: var(--gcl-accent); }
.gcl-mobile-context { display: none; }
.gcl-subcategory-select { max-width: 190px; }
.gcl-filter-wrap { position: relative; flex: none; }
.gcl-filter-trigger {
  height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}
.gcl-filter-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-filter-trigger.is-open,
.gcl-filter-trigger.has-active {
  border-color: color-mix(in srgb, var(--gcl-accent) 42%, var(--gcl-line));
  background: var(--gcl-accent-soft);
  color: var(--gcl-text);
}
.gcl-filter-trigger svg { transition: transform 150ms ease; }
.gcl-filter-trigger.is-open svg { transform: rotate(180deg); }
.gcl-filter-count {
  min-width: 16px;
  height: 16px;
  display: inline-grid;
  place-items: center;
  padding: 0 4px;
  border-radius: 5px;
  background: var(--gcl-accent);
  color: var(--dsw-alias-bg-base);
  font-family: var(--gcl-mono);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.gcl-filter-popover {
  position: absolute;
  z-index: 30;
  top: calc(100% + 6px);
  left: 0;
  width: min(410px, calc(100vw - 32px));
  padding: 11px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gcl-panel-2) 88%, var(--dsw-alias-bg-base));
  box-shadow: 0 16px 40px color-mix(in srgb, var(--dsw-alias-tooltip-bg) 18%, transparent);
}
.gcl-filter-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: var(--gcl-text); font-size: 11.5px; font-weight: 650; }
.gcl-filter-head .gcl-icon-button { margin-left: auto; }
.gcl-filter-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gcl-filter-field { min-width: 0; display: grid; gap: 4px; }
.gcl-filter-field > span { color: var(--gcl-muted); font-size: 9.5px; font-weight: 550; }
.gcl-filter-field select {
  width: 100%;
  height: 30px;
  min-width: 0;
  padding: 0 7px;
  border: .5px solid var(--gcl-line);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 10.5px;
}
.gcl-filter-field select:disabled { color: var(--gcl-muted); opacity: .7; }
.gcl-filter-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--gcl-secondary);
  font-size: 10.5px;
  cursor: pointer;
}
.gcl-filter-check input { width: 14px; height: 14px; accent-color: var(--gcl-accent); }
.gcl-filter-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 11px;
  padding-top: 9px;
  border-top: .5px solid var(--gcl-line);
  color: var(--gcl-muted);
  font-size: 9.5px;
}
.gcl-filter-reset,
.gcl-filter-done {
  height: 27px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 10.5px;
  cursor: pointer;
}
.gcl-filter-reset { border: .5px solid var(--gcl-line); background: transparent; color: var(--gcl-secondary); }
.gcl-filter-reset:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-filter-reset:disabled { opacity: .45; cursor: default; }
.gcl-filter-done { border: .5px solid color-mix(in srgb, var(--gcl-accent) 38%, var(--gcl-line)); background: var(--gcl-accent-soft); color: var(--gcl-accent); font-weight: 600; }
.gcl-filter-done:hover { background: var(--gcl-accent-mid); }
.gcl-table-wrap {
  min-height: 0;
  flex: 1 1 auto;
  overflow: auto;
  scrollbar-gutter: stable;
  background: var(--dsw-alias-bg-base);
}
.gcl-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 11.5px; }
.gcl-table.bill-table { min-width: 1160px; }
.gcl-table.quota-table { min-width: 580px; table-layout: fixed; }
.gcl-table.resource-table { min-width: 1120px; table-layout: fixed; }
.gcl-table.log-table { min-width: 760px; }
.gcl-table th {
  position: sticky;
  z-index: 2;
  top: 0;
  height: 32px;
  padding: 5px 8px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 72%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-size: 9.5px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.bill-table th:nth-child(1),
.bill-table th:nth-child(2),
.bill-table th:nth-child(3) { background: color-mix(in srgb, var(--gcl-info) 10%, var(--gcl-panel-2)); }
.bill-table th:nth-child(4),
.bill-table th:nth-child(5),
.bill-table th:nth-child(8) { background: color-mix(in srgb, var(--gcl-ok) 9%, var(--gcl-panel-2)); }
.bill-table th:nth-child(6),
.bill-table th:nth-child(7) { background: color-mix(in srgb, var(--gcl-text) 4%, var(--gcl-panel-2)); }
.bill-table th:nth-child(n+9) { background: color-mix(in srgb, var(--gcl-warn) 9%, var(--gcl-panel-2)); }
.quota-table th { background: color-mix(in srgb, var(--gcl-info) 8%, var(--gcl-panel-2)); }
.resource-table th { background: color-mix(in srgb, var(--gcl-ok) 7%, var(--gcl-panel-2)); }
.gcl-table td {
  max-width: 280px;
  height: 38px;
  padding: 6px 8px;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  vertical-align: middle;
}
.gcl-table tbody tr { transition: background-color 120ms ease; }
.gcl-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.5%, transparent); }
.gcl-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.5%, transparent); }
.gcl-table tbody tr.is-clickable { cursor: pointer; }
.gcl-table tbody tr.is-clickable:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: -2px;
}
.gcl-table tbody tr:hover { background: color-mix(in srgb, var(--gcl-accent) 8%, transparent); }
.gcl-table tbody tr.is-active { background: color-mix(in srgb, var(--gcl-accent) 10%, transparent); box-shadow: inset 2px 0 0 var(--gcl-accent); }
.gcl-table tfoot td {
  height: 36px;
  border-top: .5px solid var(--gcl-line-strong);
  border-bottom: 0;
  background: color-mix(in srgb, var(--gcl-tint-warm) 64%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-sort {
  width: 100%;
  min-height: 24px;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 0 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gcl-sort:hover { background: color-mix(in srgb, var(--gcl-accent) 8%, transparent); color: var(--gcl-text); }
.gcl-sort.is-num { justify-content: flex-end; }
.gcl-sort.is-active { color: var(--gcl-text); }
.gcl-sort svg { color: var(--gcl-accent); }
.gcl-sort-pair {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  margin-left: 1px;
  color: var(--gcl-muted);
  opacity: .56;
}
.gcl-sort-pair svg { color: currentColor; }
.gcl-sort:hover .gcl-sort-pair { color: var(--gcl-accent); opacity: 1; }
.gcl-num { text-align: right !important; font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gcl-code { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9.5px; }
.gcl-title-cell { color: var(--gcl-text); }
.gcl-quota-work {
  display: -webkit-box;
  overflow: hidden;
  color: var(--gcl-secondary);
  line-height: 1.45;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gcl-cell-button {
  max-width: 100%;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gcl-cell-button:hover { color: var(--gcl-accent); text-decoration: underline; text-underline-offset: 2px; }
.gcl-cell-sub { margin-top: 2px; overflow: hidden; color: var(--gcl-muted); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-bill-feature {
  display: -webkit-box;
  max-width: 270px;
  overflow: hidden;
  color: var(--gcl-secondary);
  line-height: 1.45;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gcl-tag {
  display: inline-flex;
  max-width: 100%;
  height: 18px;
  align-items: center;
  margin: 1px 3px 1px 0;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
  font-family: var(--gcl-mono);
  font-size: 9px;
  white-space: nowrap;
}
.gcl-tag.neutral { background: color-mix(in srgb, var(--gcl-text) 6%, transparent); color: var(--gcl-secondary); }
.gcl-tag.warn { background: color-mix(in srgb, var(--gcl-warn) 12%, transparent); color: var(--gcl-warn); }
.gcl-tag.ok { background: color-mix(in srgb, var(--gcl-ok) 12%, transparent); color: var(--gcl-ok); }
.gcl-empty-inline { padding: 34px 18px; color: var(--gcl-muted); text-align: center; }
.gcl-load-more { display: flex; justify-content: center; padding: 12px; border-top: .5px solid var(--gcl-line); }
.gcl-detail-scroll { min-height: 0; flex: 1 1 auto; overflow-y: auto; scrollbar-gutter: stable; }
.gcl-detail-title {
  margin: 3px 0 6px;
  color: var(--gcl-text);
  font-size: 15px;
  font-weight: 680;
  line-height: 1.38;
  letter-spacing: -.01em;
  text-wrap: balance;
}
.gcl-detail-body { padding: 12px 13px 28px; }
.gcl-detail-kicker { color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9.5px; }
.gcl-meta-line { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; color: var(--gcl-muted); font-size: 10px; }
.gcl-detail-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.gcl-icon-button {
  width: 28px;
  height: 28px;
  flex: none;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--gcl-muted);
  cursor: pointer;
}
.gcl-icon-button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gcl-text); }
.gcl-block {
  margin-top: 9px;
  padding: 10px;
  border: .5px solid var(--gcl-line);
  border-radius: 9px;
  background: var(--gcl-surface-card);
}
.gcl-block:first-child { margin-top: 0; }
.gcl-detail-body > .gcl-block:nth-of-type(4n+1) { background: color-mix(in srgb, var(--gcl-tint-cool) 70%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+2) { background: color-mix(in srgb, var(--gcl-tint-mint) 68%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+3) { background: color-mix(in srgb, var(--gcl-tint-warm) 66%, var(--gcl-surface-card)); }
.gcl-detail-body > .gcl-block:nth-of-type(4n+4) { background: color-mix(in srgb, var(--gcl-tint-accent) 64%, var(--gcl-surface-card)); }
.gcl-block-head { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }
.gcl-block-title { color: var(--gcl-text); font-size: 11.5px; font-weight: 650; }
.gcl-block-note { color: var(--gcl-muted); font-size: 10px; }
.gcl-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.gcl-kpi {
  min-width: 0;
  min-height: 60px;
  padding: 9px 10px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 54%, var(--gcl-surface-card));
}
.gcl-kpi:nth-child(2) { background: color-mix(in srgb, var(--gcl-tint-mint) 52%, var(--gcl-surface-card)); }
.gcl-kpi:nth-child(3) { background: color-mix(in srgb, var(--gcl-tint-warm) 50%, var(--gcl-surface-card)); }
.gcl-kpi.is-wide { grid-column: 1 / -1; min-height: 66px; }
.gcl-kpi-label { color: var(--gcl-muted); font-size: 9.5px; }
.gcl-kpi-value {
  margin-top: 5px;
  overflow: hidden;
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 16px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.035em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-kpi.is-wide .gcl-kpi-value { color: var(--gcl-accent); font-size: 20px; }
.gcl-kpi-sub { margin-top: 3px; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-facts { display: grid; gap: 7px; margin: 0; }
.gcl-fact { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 9px; align-items: baseline; }
.gcl-fact dt { color: var(--gcl-muted); font-size: 10px; }
.gcl-fact dd { min-width: 0; margin: 0; overflow: hidden; color: var(--gcl-secondary); font-size: 10.5px; line-height: 1.5; text-overflow: ellipsis; }
.gcl-rate-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.gcl-rate {
  padding: 8px 9px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 48%, var(--gcl-surface-card));
}
.gcl-rate:nth-child(even) { background: color-mix(in srgb, var(--gcl-tint-mint) 46%, var(--gcl-surface-card)); }
.gcl-rate span { display: block; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-rate strong { display: block; margin-top: 4px; color: var(--gcl-text); font-family: var(--gcl-mono); font-size: 13px; font-variant-numeric: tabular-nums; }
.gcl-fee-bar { display: flex; height: 7px; overflow: hidden; border-radius: 4px; background: color-mix(in srgb, var(--gcl-text) 6%, transparent); }
.gcl-fee-bar > span { min-width: 0; height: 100%; transition: width 180ms ease; }
.gcl-fee-bar .labor { background: var(--gcl-info); }
.gcl-fee-bar .material { background: var(--gcl-ok); }
.gcl-fee-bar .machine { background: var(--gcl-accent); }
.gcl-fee-legend { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
.gcl-fee-legend div { min-width: 0; }
.gcl-fee-legend span { display: block; color: var(--gcl-muted); font-size: 9.5px; }
.gcl-fee-legend strong { display: block; margin-top: 2px; overflow: hidden; color: var(--gcl-text); font-family: var(--gcl-mono); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-mini-table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
.gcl-mini-table th { padding: 5px 4px; border-bottom: .5px solid var(--gcl-line-strong); color: var(--gcl-muted); font-size: 9px; font-weight: 550; text-align: left; }
.gcl-mini-table td { padding: 6px 4px; border-bottom: .5px solid var(--gcl-line); color: var(--gcl-secondary); }
.gcl-mini-table td:last-child, .gcl-mini-table th:last-child { text-align: right; }
.gcl-mini-table td.gcl-num { color: var(--gcl-text); }
.gcl-detail-table-wrap {
  overflow-x: auto;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
}
.gcl-detail-table {
  width: 100%;
  min-width: 430px;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 9.5px;
}
.gcl-detail-table th {
  height: 28px;
  padding: 5px 6px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 62%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-size: 9px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-detail-table td {
  height: 32px;
  padding: 6px;
  overflow: hidden;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-detail-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-detail-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-detail-table tbody tr:last-child td,
.gcl-detail-table tbody tr:last-child th { border-bottom: 0; }
.gcl-detail-table td.gcl-num { color: var(--gcl-text); font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; text-align: right; }
.gcl-detail-table tfoot td {
  border-bottom: 0;
  border-top: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-accent) 66%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-detail-total { color: var(--gcl-accent) !important; font-weight: 650; }
.gcl-quota-info-table { min-width: 0; }
.gcl-quota-info-table tbody tr { background: transparent; }
.gcl-quota-info-table th[scope="row"] {
  width: 68px;
  padding: 9px 10px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 34%, transparent);
  color: var(--gcl-muted);
  font-size: 9px;
  letter-spacing: .02em;
  vertical-align: top;
}
.gcl-quota-info-table td {
  height: auto;
  padding: 9px 11px;
  background: color-mix(in srgb, var(--gcl-surface-card) 76%, transparent);
  color: var(--gcl-secondary);
  font-size: 10px;
  white-space: normal;
  line-height: 1.6;
}
.gcl-quota-info-table .gcl-quota-work { display: block; overflow: visible; color: var(--gcl-text); -webkit-line-clamp: unset; white-space: normal; }
.gcl-quota-info-table tbody tr:last-child th,
.gcl-quota-info-table tbody tr:last-child td { border-bottom: 0; }
.gcl-compose-summary-table { min-width: 410px; }
.gcl-compose-summary-table th,
.gcl-compose-summary-table td { text-align: right; }
.gcl-detail-table-wrap + .gcl-fee-bar { margin-top: 8px; }
.gcl-quota-items-table { min-width: 450px; }
.gcl-quota-items-table th:nth-child(1) { width: 44px; }
.gcl-quota-items-table th:nth-child(3) { width: 38px; }
.gcl-quota-items-table th:nth-child(4) { width: 52px; }
.gcl-quota-items-table th:nth-child(5) { width: 50px; }
.gcl-quota-items-table th:nth-child(6) { width: 62px; }
.gcl-quota-items-table th:nth-child(7) { width: 68px; }
.gcl-quota-usage-table { min-width: 450px; }
.gcl-quota-usage-table th:nth-child(1) { width: 72px; }
.gcl-quota-usage-table th:nth-child(3) { width: 100px; }
.gcl-quota-usage-table th:nth-child(4) { width: 38px; }
.gcl-quota-usage-table th:nth-child(5) { width: 62px; }
.gcl-bill-prices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-top: 10px;
}
.gcl-bill-price {
  min-width: 0;
  padding: 8px 9px;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-tint-cool) 54%, var(--gcl-surface-card));
}
.gcl-bill-price:nth-child(2) { background: color-mix(in srgb, var(--gcl-tint-mint) 52%, var(--gcl-surface-card)); }
.gcl-bill-price:nth-child(3) { background: color-mix(in srgb, var(--gcl-tint-warm) 50%, var(--gcl-surface-card)); }
.gcl-bill-price span { display: block; color: var(--gcl-muted); font-size: 9px; }
.gcl-bill-price strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--gcl-text);
  font-family: var(--gcl-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gcl-bill-price.is-total strong { color: var(--gcl-accent); }
.gcl-quota-table-wrap {
  overflow-x: auto;
  border: .5px solid var(--gcl-line);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
}
.gcl-quota-table {
  width: 100%;
  min-width: 530px;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 9.4px;
}
.gcl-quota-table th {
  height: 30px;
  padding: 5px 6px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 62%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-quota-table th:nth-child(5) { background: color-mix(in srgb, var(--gcl-info) 10%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(6) { background: color-mix(in srgb, var(--gcl-ok) 9%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(7) { background: color-mix(in srgb, var(--gcl-warn) 9%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(8) { background: color-mix(in srgb, var(--gcl-accent) 10%, var(--gcl-panel-2)); }
.gcl-quota-table th:nth-child(1) { width: 68px; }
.gcl-quota-table th:nth-child(3) { width: 42px; }
.gcl-quota-table th:nth-child(4) { width: 52px; }
.gcl-quota-table th:nth-child(5),
.gcl-quota-table th:nth-child(6),
.gcl-quota-table th:nth-child(7) { width: 66px; }
.gcl-quota-table th:nth-child(8) { width: 76px; }
.gcl-quota-table td {
  height: 38px;
  padding: 6px 6px;
  overflow: hidden;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-quota-table tbody tr { transition: background-color 150ms ease; }
.gcl-quota-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-quota-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-quota-table tbody tr.is-clickable { cursor: pointer; }
.gcl-quota-table tbody tr.is-clickable:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-quota-table tbody tr.is-active {
  background: var(--gcl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gcl-accent);
}
.gcl-quota-table tbody tr.is-clickable:focus-visible {
  position: relative;
  z-index: 1;
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gcl-accent));
  outline-offset: -2px;
}
.gcl-quota-table .gcl-num { color: var(--gcl-text); }
.gcl-quota-table .gcl-cell-sub { display: block; }
.gcl-quota-code { color: var(--gcl-accent); font-family: var(--gcl-mono); }
.gcl-quota-composite { color: var(--gcl-accent) !important; font-weight: 650; }
.gcl-quota-table tfoot td {
  padding: 7px;
  border-top: .5px solid var(--gcl-line-strong);
  border-bottom: 0;
  background: color-mix(in srgb, var(--gcl-tint-accent) 72%, var(--gcl-panel-2));
  color: var(--gcl-text);
  font-weight: 600;
}
.gcl-selected-quota-analysis {
  margin-top: 10px;
  padding-top: 10px;
  border-top: .5px solid var(--gcl-line);
}
.gcl-quota-analysis + .gcl-quota-analysis { margin-top: 12px; padding-top: 12px; border-top: .5px solid var(--gcl-line); }
.gcl-quota-analysis-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; margin-bottom: 7px; }
.gcl-quota-analysis-code {
  display: inline-flex;
  height: 20px;
  align-items: center;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
  font-family: var(--gcl-mono);
  font-size: 9.5px;
}
.gcl-quota-analysis-title { min-width: 0; flex: 1 1 auto; overflow: hidden; color: var(--gcl-text); font-size: 10.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.gcl-analysis { overflow-x: auto; border: .5px solid var(--gcl-line); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.gcl-analysis-table {
  width: 100%;
  min-width: 530px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 9.5px;
}
.gcl-analysis-table th {
  padding: 5px;
  border-bottom: .5px solid var(--gcl-line-strong);
  background: color-mix(in srgb, var(--gcl-tint-cool) 60%, var(--gcl-panel-2));
  color: var(--gcl-muted);
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gcl-analysis-table th:nth-child(1) { background: color-mix(in srgb, var(--gcl-info) 9%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(2),
.gcl-analysis-table th:nth-child(3) { background: color-mix(in srgb, var(--gcl-ok) 8%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(n+4) { background: color-mix(in srgb, var(--gcl-warn) 8%, var(--gcl-panel-2)); }
.gcl-analysis-table th:nth-child(1) { width: 52px; }
.gcl-analysis-table th:nth-child(3) { width: 50px; }
.gcl-analysis-table th:nth-child(4) { width: 58px; }
.gcl-analysis-table th:nth-child(5) { width: 86px; }
.gcl-analysis-table th:nth-child(6) { width: 66px; }
.gcl-analysis-table th:nth-child(7) { width: 70px; }
.gcl-analysis-table th:nth-child(8) { width: 52px; }
.gcl-analysis-table td {
  overflow: hidden;
  padding: 5px;
  border-bottom: .5px solid var(--gcl-line);
  color: var(--gcl-secondary);
  text-overflow: ellipsis;
  vertical-align: middle;
  white-space: nowrap;
}
.gcl-analysis-table td.gcl-num { color: var(--gcl-text); }
.gcl-analysis-table tbody tr:nth-child(odd) { background: color-mix(in srgb, var(--gcl-info) 2.2%, transparent); }
.gcl-analysis-table tbody tr:nth-child(even) { background: color-mix(in srgb, var(--gcl-ok) 2.2%, transparent); }
.gcl-analysis-table tbody tr:last-child td { border-bottom: .5px solid var(--gcl-line-strong); }
.gcl-analysis-table tfoot td { padding: 7px 6px; border-bottom: 0; background: color-mix(in srgb, var(--gcl-tint-accent) 64%, var(--gcl-panel-2)); color: var(--gcl-text); }
.gcl-analysis-table tfoot tr + tr td { border-top: .5px solid var(--gcl-line); }
.gcl-analysis-fees { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; white-space: nowrap; }
.gcl-analysis-fees > strong { font-size: 10px; }
.gcl-analysis-fees span { color: var(--gcl-secondary); }
.gcl-analysis-fees b { margin-left: 3px; color: var(--gcl-text); font-family: var(--gcl-mono); font-variant-numeric: tabular-nums; }
.gcl-analysis-total-label { color: var(--gcl-text); font-weight: 600; }
.gcl-analysis-total-value { color: var(--gcl-accent) !important; font-family: var(--gcl-mono); font-size: 11px; font-weight: 650; text-align: right; white-space: nowrap; }
.gcl-analysis-note { margin: 6px 0 0; color: var(--gcl-warn); font-size: 9.5px; line-height: 1.5; }
.gcl-usage { margin: 0; padding: 0; list-style: none; }
.gcl-usage li + li { border-top: .5px solid var(--gcl-line); }
.gcl-usage button {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gcl-text);
  text-align: left;
  cursor: pointer;
}
.gcl-usage button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gcl-usage-copy { min-width: 0; flex: 1 1 auto; }
.gcl-usage-title { overflow: hidden; font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.gcl-usage-meta { margin-top: 2px; color: var(--gcl-muted); font-family: var(--gcl-mono); font-size: 9px; }
.gcl-form { display: grid; gap: 10px; }
.gcl-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gcl-field { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.gcl-field.is-full { grid-column: 1 / -1; }
.gcl-field-label { color: var(--gcl-muted); font-size: 9.5px; }
.gcl-field-hint { color: var(--gcl-muted); font-size: 9px; line-height: 1.4; }
.gcl-input, .gcl-textarea, .gcl-select.is-full {
  width: 100%;
  min-width: 0;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gcl-text);
  font-size: 11px;
}
.gcl-input, .gcl-select.is-full { height: 30px; padding: 0 8px; }
.gcl-textarea { min-height: 74px; padding: 7px 8px; resize: vertical; line-height: 1.55; }
.gcl-check { display: flex; align-items: center; gap: 6px; color: var(--gcl-secondary); font-size: 10.5px; }
.gcl-check input { accent-color: var(--gcl-accent); }
.gcl-form-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.gcl-form-error, .gcl-alert {
  padding: 8px 9px;
  border: 1px solid color-mix(in srgb, var(--gcl-danger) 30%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-danger) 8%, transparent);
  color: var(--gcl-danger);
  font-size: 10.5px;
  line-height: 1.5;
}
.gcl-alert.is-warn {
  border-color: color-mix(in srgb, var(--gcl-warn) 30%, transparent);
  background: color-mix(in srgb, var(--gcl-warn) 8%, transparent);
  color: var(--gcl-warn);
}
.gcl-notice {
  position: absolute;
  z-index: 30;
  right: 16px;
  bottom: 16px;
  max-width: min(360px, calc(100% - 32px));
  padding: 8px 11px;
  border: .5px solid var(--gcl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-panel);
  color: var(--gcl-text);
  font-size: 11px;
}
.gcl-state {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--gcl-secondary);
  text-align: center;
}
.gcl-state-icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: .5px solid var(--gcl-line);
  border-radius: 10px;
  background: var(--gcl-accent-soft);
  color: var(--gcl-accent);
}
.gcl-state-title { color: var(--gcl-text); font-size: 13px; font-weight: 650; }
.gcl-state-copy { max-width: 420px; font-size: 11px; line-height: 1.65; }
.gcl-skeleton { padding: 10px; }
.gcl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gcl-text) 5%, transparent), color-mix(in srgb, var(--gcl-text) 10%, transparent), color-mix(in srgb, var(--gcl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: gcl-shimmer 1.25s ease-in-out infinite;
}
.gcl-spin { animation: gcl-spin .9s linear infinite; }
@keyframes gcl-shimmer { to { background-position: -120% 0; } }
@keyframes gcl-spin { to { transform: rotate(360deg); } }
.gcl-dialog { display: grid; gap: 12px; margin: 0; color: var(--gcl-secondary); font-size: 12px; line-height: 1.65; }
.gcl-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
.gcl-danger-button {
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--gcl-danger) 48%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gcl-danger) 10%, transparent);
  color: var(--gcl-danger);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.gcl-danger-button:hover { background: color-mix(in srgb, var(--gcl-danger) 16%, transparent); }
.gcl-danger-button:active { transform: scale(.985); }
.gcl-chip:active, .gcl-rail-item:active, .gcl-tab:active, .gcl-icon-button:active { transform: translateY(1px); }
@container gaea-cost (max-width: 1180px) {
  .gcl-live { display: none; }
}
@container gaea-cost (max-width: 900px) {
  .gcl-home-shell { padding: 30px 28px 24px; }
  .gcl-home-hero {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    gap: 38px;
    padding-block: 58px 42px;
  }
  .gcl-home-overview {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-self: auto;
    padding: 20px 0 0;
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-home-overview-label { grid-column: 1 / -1; margin-bottom: 4px; }
  .gcl-home-metric {
    min-width: 0;
    display: grid;
    justify-content: start;
    gap: 4px;
    padding: 10px 14px 10px 0;
    border-right: .5px solid var(--gcl-line);
    border-bottom: 0;
  }
  .gcl-home-metric:nth-child(4) { border-right: 0; padding-left: 14px; }
  .gcl-home-route { flex-wrap: wrap; }
  .gcl-workspace { grid-template-columns: minmax(0, 1fr); }
  .gcl-workspace.is-narrow[data-detail="open"] {
    grid-template-columns: minmax(0, 1fr) minmax(300px, 42%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 55%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 55%);
  }
  .gcl-workspace[data-detail="closed"],
  .gcl-workspace.is-narrow[data-detail="closed"] { grid-template-columns: minmax(0, 1fr); }
  .gcl-rail { display: none; }
  .gcl-mobile-context { display: inline-flex; }
  .gcl-header {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 7px 10px;
    padding: 7px 10px;
  }
  .gcl-brand { grid-column: 1; grid-row: 1; }
  .gcl-header-actions { grid-column: 2; grid-row: 1; }
  .gcl-nav { grid-column: 1 / -1; grid-row: 2; }
  .gcl-tabs { width: 100%; }
  .gcl-center-head { flex-wrap: wrap; }
  .gcl-center-head .gcl-crumbs { flex: 1 1 180px; }
  .gcl-center-head .gcl-toolbar-search { flex: 1 1 220px; }
  .gcl-center-head .gcl-chip-row { flex-basis: 100%; order: 3; }
  .gcl-detail { border-left: 0; }
  .gcl-workspace.is-narrow[data-detail="open"] .gcl-detail { border-left: .5px solid var(--gcl-line); }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
}
@container gaea-cost (max-width: 620px) {
  .gcl-home-shell { padding: 22px 18px 20px; }
  .gcl-home-brand-copy span { display: none; }
  .gcl-home-local { font-size: 9px; }
  .gcl-home-hero { padding-block: 46px 34px; }
  .gcl-home-copy h1 { margin-block: 14px 17px; font-size: clamp(35px, 10vw, 46px); }
  .gcl-home-lead { font-size: 12.5px; }
  .gcl-home-actions { flex-wrap: wrap; gap: 10px 18px; margin-top: 26px; }
  .gcl-home-overview { grid-template-columns: 1fr; }
  .gcl-home-metric {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: 11px 0;
    border-right: 0;
    border-bottom: .5px solid var(--gcl-line);
  }
  .gcl-home-metric:nth-child(4) { padding-left: 0; border-bottom: 0; }
  .gcl-home-metric strong { font-size: 24px; }
  .gcl-home-route { display: grid; gap: 13px; }
  .gcl-home-route > div { flex-wrap: wrap; gap: 7px; }
  .gcl-home-route i { width: 12px; }
  .gcl-home-ambient::after { font-size: 100px; }
  .gcl-title { font-size: 15px; }
  .gcl-mark { width: 31px; height: 31px; }
  .gcl-tab { padding: 0 8px; font-size: 11px; }
  .gcl-tab svg { display: none; }
  .gcl-center-head .gcl-toolbar-search { width: 100%; flex-basis: 100%; order: 1; }
  .gcl-filter-wrap { position: static; order: 2; }
  .gcl-filter-trigger { width: 100%; justify-content: center; }
  .gcl-filter-popover {
    top: calc(100% + 4px);
    right: 10px;
    left: 10px;
    width: auto;
  }
  .gcl-filter-grid { grid-template-columns: 1fr; }
  .gcl-center-head .gcl-chip-row { order: 3; flex-basis: 100%; }
  .gcl-table { min-width: 700px; }
  .gcl-detail-body { padding-inline: 12px; }
  .gcl-form-grid { grid-template-columns: 1fr; }
  .gcl-field.is-full { grid-column: auto; }
  .gcl-kpi-grid { grid-template-columns: 1fr 1fr; }
  .gcl-workspace.is-narrow[data-detail="open"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 44%);
  }
  .gcl-workspace.is-narrow[data-detail="open"] .gcl-detail {
    border-top: .5px solid var(--gcl-line);
    border-left: 0;
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="bill"] {
    grid-template-rows: minmax(0, 1fr) minmax(0, 58%);
  }
  .gcl-workspace.is-narrow[data-detail="open"][data-detail-kind="quota"] {
    grid-template-rows: minmax(0, 1fr) minmax(0, 58%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gcl-root *, .gcl-root *::before, .gcl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
async function api(path, options) {
  const response = await fetch(API + path, options);
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || !payload.ok) throw Object.assign(new Error(payload.error || `HTTP ${response.status}`), { status: response.status, payload });
  return payload;
}
function pageOf(page) {
  return { total: 0, offset: 0, hasMore: false, ...page, items: Array.isArray(page?.items) ? page.items : [] };
}
function messageOf2(error) {
  return error instanceof Error ? error.message : String(error);
}
function finite(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
function numText(value) {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : "";
}
function numParse(text) {
  const t = String(text ?? "").trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}
function money(value, blank = "-") {
  const n = finite(value);
  if (n <= 0) return blank;
  return n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function currency(value) {
  const text = money(value, "0.00");
  return text === "-" ? "-" : `\xA5${text}`;
}
function quantity(value) {
  const n = finite(value);
  if (!n) return "0";
  return n.toLocaleString("zh-CN", { maximumFractionDigits: 3 });
}
function percent(value, digits = 2) {
  return `${(finite(value) * 100).toFixed(digits)}%`;
}
function period(value) {
  if (!value) return "\u672A\u6807\u6CE8";
  const m = value.match(/^(\d{4})-(\d{2})$/);
  return m ? `${m[1]} \u5E74 ${Number(m[2])} \u6708` : value;
}
function fileBase(value) {
  if (!value) return "\u672A\u8BB0\u5F55\u6765\u6E90\u6587\u4EF6";
  const parts = value.split(/[\\/]/);
  return parts[parts.length - 1] || value;
}
function effectivePrice(resource) {
  return finite(resource.currentPrice) > 0 ? finite(resource.currentPrice) : finite(resource.basePrice);
}
var EMPTY_RESOURCE_CATEGORY = "__uncategorized__";
function resourceCategoryKey(path) {
  const value = String(path || "").trim();
  return value || EMPTY_RESOURCE_CATEGORY;
}
function resourceCategoryLabel(key) {
  if (!key || key === EMPTY_RESOURCE_CATEGORY) return "\u672A\u5206\u7C7B";
  const parts = key.split("/").map((part) => part.trim()).filter(Boolean);
  return parts.slice(1).join(" / ") || parts[0] || "\u672A\u5206\u7C7B";
}
function resourceCategoryLeaf(path) {
  const parts = String(path || "").split("/").map((part) => part.trim()).filter(Boolean);
  return parts[parts.length - 1] || "\u672A\u5206\u7C7B";
}
function matchesResourceQuery(resource, query) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [resource.code, resource.title, resource.spec, resource.region, resource.categoryPath, resource.source].some((value) => String(value || "").toLowerCase().includes(needle));
}
function parseSummary(text) {
  const lines = /* @__PURE__ */ new Map();
  for (const raw of text.split(/\r?\n/)) {
    const match = raw.match(/^- \[(.+?)\] (.*?)（(.*?)）量=([-\d.]+) 综合单价=([-\d.]+) 合价=([-\d.]+)（人=([-\d.]+) 材=([-\d.]+) 机=([-\d.]+) 分部=(.*?)(?: 导入快照=.*)?$/);
    if (!match) continue;
    lines.set(match[1], {
      code: match[1],
      title: match[2],
      unit: match[3],
      quantity: finite(match[4]),
      unitPrice: finite(match[5]),
      amount: finite(match[6]),
      labor: finite(match[7]),
      material: finite(match[8]),
      machine: finite(match[9]),
      division: match[10].trim()
    });
  }
  const direct = text.match(/人材机直接费=([-\d.]+)（人=([-\d.]+) 材=([-\d.]+) 机=([-\d.]+)）/);
  const fees = text.match(/管理费=([-\d.]+)｜利润=([-\d.]+)｜规费=([-\d.]+)｜税前=([-\d.]+)｜增值税=([-\d.]+)/);
  const total = text.match(/含税合计=([-\d.]+)/);
  return {
    lines,
    totals: direct || fees || total ? {
      direct: finite(direct?.[1]),
      labor: finite(direct?.[2]),
      material: finite(direct?.[3]),
      machine: finite(direct?.[4]),
      management: finite(fees?.[1]),
      profit: finite(fees?.[2]),
      regulatory: finite(fees?.[3]),
      beforeTax: finite(fees?.[4]),
      tax: finite(fees?.[5]),
      total: finite(total?.[1])
    } : null
  };
}
function useNarrowWorkspace() {
  const ref = (0, import_react2.useRef)(null);
  const [narrow, setNarrow] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    const node = ref.current;
    if (!node) return;
    const apply2 = () => setNarrow(node.getBoundingClientRect().width <= 1180);
    apply2();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply2);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, narrow };
}
function activateRow(event, action) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  action();
}
function Skeleton({ rows = 8 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-skeleton", role: "status", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u9020\u4EF7\u5E93", children: Array.from({ length: rows }).map((_, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-skeleton-row" }, index)) });
}
function StatePanel({ title, copy, tone = "neutral", action }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-state", role: tone === "error" ? "alert" : "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-state-icon", children: tone === "error" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconWarningTriangleOutlineRegular, { size: 18 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconFolderOpenOutlineRegular, { size: 18 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-state-title", children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-state-copy", children: copy }),
    action
  ] });
}
var SORT_COLLATOR = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });
function compareSortValues(a, b, dir) {
  const aMissing = a === null || a === "";
  const bMissing = b === null || b === "";
  if (aMissing || bMissing) return aMissing === bMissing ? 0 : aMissing ? 1 : -1;
  const result = typeof a === "number" && typeof b === "number" ? a - b : SORT_COLLATOR.compare(String(a), String(b));
  return result * (dir === "asc" ? 1 : -1);
}
function SortHead({ label, active, dir, numeric, onSort }) {
  const title = active ? `\u5F53\u524D${dir === "asc" ? "\u5347\u5E8F" : "\u964D\u5E8F"}\uFF0C\u518D\u6B21\u70B9\u51FB${dir === "asc" ? "\u5207\u6362\u4E3A\u964D\u5E8F" : "\u6062\u590D\u539F\u59CB\u987A\u5E8F"}` : "\u70B9\u51FB\u6309\u5347\u5E8F\u6392\u5E8F";
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "button",
    {
      className: `gcl-sort${numeric ? " is-num" : ""}${active ? " is-active" : ""}`,
      type: "button",
      "aria-label": `\u6309${label}\u6392\u5E8F`,
      title,
      onClick: onSort,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: label }),
        active ? dir === "asc" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronUpOutlineRegular, { size: 11 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 11 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-sort-pair", "aria-hidden": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronUpOutlineRegular, { size: 7 }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 7 })
        ] })
      ]
    }
  );
}
function ConfirmDialog({ request, onClose }) {
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [forced, setForced] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  const run = async (force = false) => {
    setBusy(true);
    setError("");
    try {
      await request.run(force);
      onClose();
    } catch (reason) {
      if (request.forceLabel && reason?.payload?.referenced) setForced(true);
      setError(messageOf2(reason));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    import_dsh_client_ui_primitives3.Modal,
    {
      open: true,
      onClose,
      title: request.title,
      closeLabel: "\u5173\u95ED\u786E\u8BA4\u6846",
      description: request.description,
      footer: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-dialog-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onClose, disabled: busy, children: "\u53D6\u6D88" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gcl-danger-button", type: "button", onClick: () => void run(), disabled: busy, children: busy ? "\u5904\u7406\u4E2D" : request.confirmLabel }),
        forced && request.forceLabel && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gcl-danger-button", type: "button", onClick: () => void run(true), disabled: busy, children: request.forceLabel })
      ] }),
      children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-dialog", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: "\u6B64\u64CD\u4F5C\u4F1A\u843D\u4E00\u7B14\u9762\u677F\u8BC1\u636E\u5361\uFF0C\u53EF\u5728\u9020\u4EF7\u677F\u5757\u4F1A\u8BDD\u91CC\u6309\u8BB0\u5F55\u56DE\u6EDA\u3002" }),
        error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-error", role: "alert", children: error })
      ] })
    }
  );
}
function UsageList({ rows, onOpen }) {
  if (!rows.length) return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u6682\u65E0\u5F15\u7528\u8BB0\u5F55\u3002" });
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "gcl-usage", children: rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", onClick: () => onOpen?.(row), disabled: !onOpen, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-usage-copy", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-usage-title", children: row.title }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-usage-meta", children: [
      row.code,
      row.owner ? ` / ${row.owner}` : "",
      row.quantity ? ` / \u91CF ${quantity(row.quantity)}` : "",
      row.unit ? ` ${row.unit}` : ""
    ] })
  ] }) }) }, `${row.code}:${row.id}`)) });
}
function alignComposeItems(lines, items) {
  const used = /* @__PURE__ */ new Set();
  return lines.map((line, index) => {
    let matched = items.findIndex(
      (item, rowIndex) => !used.has(rowIndex) && (item.kind || "") === (line.kind || "") && (item.title || "") === (line.title || "")
    );
    if (matched < 0 && !used.has(index)) matched = index;
    if (matched < 0) return void 0;
    used.add(matched);
    return items[matched];
  });
}
function BillQuotaAnalysisTable({ block, factor, itemSpecialty }) {
  const quota = block.quota;
  const compose = block.compose;
  const lines = compose?.lines || [];
  const aligned = alignComposeItems(lines, quota?.items || []);
  const crossSpecialty = quota?.specialty && itemSpecialty && quota.specialty !== itemSpecialty ? quota.specialty : "";
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-quota-analysis", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-quota-analysis-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-quota-analysis-code", children: block.code }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-quota-analysis-title", children: quota?.title || "\u5B9A\u989D\u8BE6\u60C5\u8BFB\u53D6\u5931\u8D25" }),
      quota?.origCode && quota.origCode !== quota.code && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-tag neutral", children: [
        "\u539F\u7801 ",
        quota.origCode
      ] }),
      quota?.derivedFrom && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", title: quota.derivedFrom, children: "\u501F\u9274" }),
      crossSpecialty && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-tag warn", title: "\u6E05\u5355\u5957\u5B9A\u989D\u540C\u4E13\u4E1A\u4F18\u5148", children: [
        "\u5916\u4E13\u4E1A ",
        crossSpecialty
      ] })
    ] }),
    !compose ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gcl-analysis-note", children: [
      "\u73B0\u7B97\u5931\u8D25\uFF1A",
      block.error || "\u6CA1\u6709\u8FD4\u56DE\u7EFC\u5408\u5355\u4EF7\u5206\u6790"
    ] }) : lines.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-analysis-note", children: "\u8BE5\u5B9A\u989D\u6CA1\u6709\u5DE5\u6599\u673A\u6D88\u8017\u884C\uFF0C\u7EFC\u5408\u5355\u4EF7\u4E3A 0\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-analysis", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-analysis-table", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("caption", { className: "gcl-sr", children: [
        block.code,
        " \u7EFC\u5408\u5355\u4EF7\u5206\u6790"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u4EBA\u6750\u673A" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u8D44\u6E90" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u5355\u4F4D" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u542B\u91CF" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u6D88\u8017\u91CF" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u5355\u4EF7" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u91D1\u989D" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u5360\u6BD4" })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: lines.map((line, index) => {
        const source = aligned[index];
        const consumption = factor > 0 && line.quantity > 0 ? factor * line.quantity : null;
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: line.kind || "\u5176\u4ED6" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { title: source?.resourceCode || line.title, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-title-cell", children: line.title || source?.resourceCode || "-" }),
            source?.resourceCode && source.resourceCode !== line.title && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-cell-sub", children: source.resourceCode })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: line.unit || "-" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: quantity(line.quantity) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", title: "\u6D88\u8017\u91CF = \u8BE5\u5B9A\u989D\u5728\u8FD9\u6761\u6E05\u5355\u4E0A\u7684\u5DE5\u7A0B\u91CF \xD7 \u5B9A\u989D\u542B\u91CF", children: consumption === null ? "-" : `${quantity(consumption)}${line.unit ? ` ${line.unit}` : ""}` }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: line.price > 0 ? money(line.price) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-analysis-note", children: "\u7F3A\u4EF7" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(line.amount) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: line.sharePct > 0 ? `${line.sharePct.toFixed(1)}%` : "-" })
        ] }, `${line.kind}:${line.title}:${index}`);
      }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tfoot", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tr", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { colSpan: 8, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-analysis-fees", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u4E09\u8D39" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            "\u4EBA\u5DE5 ",
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: money(compose.laborFee) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            "\u6750\u6599 ",
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: money(compose.materialFee) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            "\u673A\u68B0 ",
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: money(compose.machineFee) })
          ] }),
          compose.outsourcedFee > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            "\u5176\u4E2D\u5916\u59D4 ",
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("b", { children: money(compose.outsourcedFee) })
          ] })
        ] }) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { colSpan: 6, className: "gcl-analysis-total-label", children: "\u7EFC\u5408\u5355\u4EF7\uFF08\u4EBA\u6750\u673A\uFF0C\u4E0D\u542B\u7BA1\u7406\u8D39 / \u5229\u6DA6 / \u7A0E\u91D1\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { colSpan: 2, className: "gcl-num gcl-analysis-total-value", children: money(compose.compositePrice) })
        ] })
      ] })
    ] }) }),
    (compose?.warnings || []).map((warning, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-analysis-note", children: warning }, index)),
    compose && compose.zeroLines > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gcl-block-note", children: [
      "\u53E6\u6709 ",
      compose.zeroLines,
      " \u6761\u96F6\u542B\u91CF\u6216\u96F6\u5355\u4EF7\u884C\uFF0C\u4E0D\u8BA1\u5165\u5408\u8BA1\u3002"
    ] })
  ] });
}
function ProjectsWorkspace({ refreshKey, onChanged }) {
  const { ref, narrow } = useNarrowWorkspace();
  const [projects, setProjects] = (0, import_react2.useState)([]);
  const [selectedId, setSelectedId] = (0, import_react2.useState)(null);
  const [project, setProject] = (0, import_react2.useState)(null);
  const [items, setItems] = (0, import_react2.useState)([]);
  const [summary, setSummary] = (0, import_react2.useState)({ lines: /* @__PURE__ */ new Map(), totals: null });
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [detailPhase, setDetailPhase] = (0, import_react2.useState)("idle");
  const [error, setError] = (0, import_react2.useState)("");
  const [projectQuery, setProjectQuery] = (0, import_react2.useState)("");
  const [itemQuery, setItemQuery] = (0, import_react2.useState)("");
  const [division, setDivision] = (0, import_react2.useState)("");
  const [activeItemId, setActiveItemId] = (0, import_react2.useState)(null);
  const [billQuotaBlocks, setBillQuotaBlocks] = (0, import_react2.useState)([]);
  const [billQuotaPhase, setBillQuotaPhase] = (0, import_react2.useState)("idle");
  const [selectedBillQuotaCode, setSelectedBillQuotaCode] = (0, import_react2.useState)(null);
  const [billDraft, setBillDraft] = (0, import_react2.useState)(null);
  const [billNum, setBillNum] = (0, import_react2.useState)({ quantity: "", priceOverride: "" });
  const [billEditing, setBillEditing] = (0, import_react2.useState)(false);
  const [ratesEditing, setRatesEditing] = (0, import_react2.useState)(false);
  const [detailOpen, setDetailOpen] = (0, import_react2.useState)(false);
  const [sortKey, setSortKey] = (0, import_react2.useState)(null);
  const [sortDir, setSortDir] = (0, import_react2.useState)("asc");
  const [confirm, setConfirm] = (0, import_react2.useState)(null);
  const [notice, setNotice] = (0, import_react2.useState)("");
  const [saveBusy, setSaveBusy] = (0, import_react2.useState)(false);
  const [rateDraft, setRateDraft] = (0, import_react2.useState)({
    management: "0",
    regulatory: "0",
    profit: "0",
    tax: "0",
    profitIncludesRegulatory: false,
    controlPrice: "0"
  });
  const resetRateDraft = (source) => setRateDraft({
    management: (finite(source.managementRate) * 100).toFixed(2),
    regulatory: (finite(source.regulatoryRate) * 100).toFixed(2),
    profit: (finite(source.profitRate) * 100).toFixed(2),
    tax: (finite(source.taxRate) * 100).toFixed(2),
    profitIncludesRegulatory: !!source.profitIncludesRegulatory,
    controlPrice: String(finite(source.controlPrice))
  });
  const flash = (text) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 3200);
  };
  (0, import_react2.useEffect)(() => {
    let alive = true;
    setPhase("loading");
    setError("");
    api("/projects").then((payload) => {
      if (!alive) return;
      setProjects(payload.projects || []);
      setPhase("ready");
      setSelectedId((current) => {
        if (current && payload.projects.some((p) => p.id === current)) return current;
        return payload.projects[0]?.id ?? null;
      });
    }).catch((reason) => {
      if (!alive) return;
      setError(messageOf2(reason));
      setPhase("failed");
    });
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (selectedId === null) {
      setProject(null);
      setItems([]);
      setSummary({ lines: /* @__PURE__ */ new Map(), totals: null });
      setDetailPhase("idle");
      return;
    }
    let alive = true;
    setDetailPhase("loading");
    setBillEditing(false);
    setActiveItemId(null);
    setDetailOpen(false);
    const detail = api(`/project?id=${selectedId}`);
    const calculated = api(`/summary?id=${selectedId}`);
    Promise.allSettled([detail, calculated]).then(([projectResult, summaryResult]) => {
      if (!alive) return;
      if (projectResult.status === "fulfilled") {
        setProject(projectResult.value.project);
        setItems(projectResult.value.items || []);
        resetRateDraft(projectResult.value.project);
        setDetailPhase("ready");
      } else {
        setDetailPhase("failed");
      }
      if (summaryResult.status === "fulfilled") {
        setSummary(parseSummary(summaryResult.value.text || ""));
      } else {
        setSummary({ lines: /* @__PURE__ */ new Map(), totals: null });
      }
      if (projectResult.status === "rejected") setError(messageOf2(projectResult.reason));
    });
    return () => {
      alive = false;
    };
  }, [selectedId, refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (!detailOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setDetailOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [detailOpen]);
  const loadProject = (0, import_react2.useCallback)(async () => {
    if (selectedId === null) return;
    const [detail, calculated] = await Promise.allSettled([
      api(`/project?id=${selectedId}`),
      api(`/summary?id=${selectedId}`)
    ]);
    if (detail.status === "fulfilled") {
      setProject(detail.value.project);
      setItems(detail.value.items || []);
    }
    if (calculated.status === "fulfilled") setSummary(parseSummary(calculated.value.text || ""));
    if (detail.status === "rejected") setError(messageOf2(detail.reason));
  }, [selectedId]);
  const filteredProjects = (0, import_react2.useMemo)(() => {
    const query = projectQuery.trim().toLowerCase();
    if (!query) return projects;
    return projects.filter((row) => [row.name, row.location, row.region, row.specialty, row.fileName].some((value) => String(value || "").toLowerCase().includes(query)));
  }, [projects, projectQuery]);
  const divisions = (0, import_react2.useMemo)(() => Array.from(new Set(items.map((item) => item.division).filter(Boolean))), [items]);
  const visibleItems = (0, import_react2.useMemo)(() => {
    const query = itemQuery.trim().toLowerCase();
    const rows = items.filter((item) => {
      if (division && item.division !== division) return false;
      if (!query) return true;
      return [item.code, item.stdCode, item.title, item.feature, item.division, ...item.quotaCodes || []].some((value) => String(value || "").toLowerCase().includes(query));
    });
    if (!sortKey) return rows;
    const valueOf = (item) => {
      const line = summary.lines.get(item.code);
      if (sortKey === "quantity") return item.quantity;
      if (sortKey === "listPrice") return item.listPrice > 0 ? item.listPrice : null;
      if (sortKey === "price") {
        const livePrice = finite(line?.unitPrice);
        if (livePrice > 0) return livePrice;
        if (item.priceOverride > 0) return item.priceOverride;
        return item.listPrice > 0 ? item.listPrice : null;
      }
      if (sortKey === "amount") return line ? finite(line.amount) : null;
      if (sortKey === "quotas") {
        const codes = item.quotaCodes?.length ? item.quotaCodes : [item.quotaCode].filter(Boolean);
        return codes.length ? codes.join(" ") : null;
      }
      if (sortKey === "stdCode") return item.stdCode || null;
      if (sortKey === "code") return item.code || null;
      if (sortKey === "title") return item.title || null;
      if (sortKey === "feature") return item.feature || null;
      if (sortKey === "unit") return item.unit || null;
      return item.specialty || null;
    };
    return [...rows].sort((a, b) => {
      const compared = compareSortValues(valueOf(a), valueOf(b), sortDir);
      return compared || a.sort - b.sort;
    });
  }, [items, itemQuery, division, sortKey, sortDir, summary.lines]);
  const activeItem = items.find((item) => item.id === activeItemId) || null;
  (0, import_react2.useEffect)(() => {
    if (!activeItem) {
      setBillQuotaBlocks([]);
      setSelectedBillQuotaCode(null);
      setBillQuotaPhase("idle");
      return;
    }
    const codes = Array.from(new Set([
      ...activeItem.quotaCodes || [],
      ...activeItem.quotaCode ? [activeItem.quotaCode] : []
    ].filter(Boolean)));
    if (codes.length === 0) {
      setBillQuotaBlocks([]);
      setSelectedBillQuotaCode(null);
      setBillQuotaPhase("ready");
      return;
    }
    let alive = true;
    setSelectedBillQuotaCode(null);
    setBillQuotaPhase("loading");
    Promise.all(codes.map(async (code) => {
      try {
        const payload = await api(`/quota?code=${encodeURIComponent(code)}`);
        return { code, quota: payload.quota, compose: payload.compose, error: "" };
      } catch (reason) {
        return { code, quota: null, compose: null, error: messageOf2(reason) };
      }
    })).then((blocks) => {
      if (!alive) return;
      setBillQuotaBlocks(blocks);
      setSelectedBillQuotaCode(
        (current) => current && blocks.some((block) => block.code === current) ? current : blocks[0]?.code ?? null
      );
      setBillQuotaPhase(blocks.some((block) => block.compose) ? "ready" : "failed");
    });
    return () => {
      alive = false;
    };
  }, [activeItem]);
  const totals = summary.totals || {
    ...EMPTY_TOTALS,
    direct: Array.from(summary.lines.values()).reduce((sum, line) => sum + line.amount, 0)
  };
  const feeTotal = Math.max(totals.labor + totals.material + totals.machine, 1);
  const directTotal = visibleItems.reduce((sum, item) => sum + (summary.lines.get(item.code)?.amount || 0), 0);
  const billQuotaTotals = (0, import_react2.useMemo)(() => billQuotaBlocks.reduce((sum, block) => ({
    labor: sum.labor + finite(block.compose?.laborFee),
    material: sum.material + finite(block.compose?.materialFee),
    machine: sum.machine + finite(block.compose?.machineFee),
    composite: sum.composite + finite(block.compose?.compositePrice)
  }), { labor: 0, material: 0, machine: 0, composite: 0 }), [billQuotaBlocks]);
  const sortBy = (key) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortKey(null);
    }
  };
  const sortAria = (key) => sortKey === key ? sortDir === "asc" ? "ascending" : "descending" : "none";
  const openBill = (item) => {
    setActiveItemId(item.id);
    setBillDraft({ ...item });
    setBillNum({ quantity: numText(item.quantity), priceOverride: numText(item.priceOverride) });
    setBillEditing(false);
    setDetailOpen(true);
  };
  const openProjectSummary = () => {
    setActiveItemId(null);
    setBillEditing(false);
    setDetailOpen(true);
  };
  const saveRates = async () => {
    if (!project) return;
    const managementRate = numParse(rateDraft.management);
    const regulatoryRate = numParse(rateDraft.regulatory);
    const profitRate = numParse(rateDraft.profit);
    const taxRate = numParse(rateDraft.tax);
    const controlPrice = rateDraft.controlPrice.trim() === "" ? 0 : numParse(rateDraft.controlPrice);
    const namedRates = [
      ["\u7BA1\u7406\u8D39\u7387", managementRate],
      ["\u89C4\u8D39\u8D39\u7387", regulatoryRate],
      ["\u5229\u6DA6\u7387", profitRate],
      ["\u7A0E\u7387", taxRate],
      ["\u63A7\u5236\u4EF7", controlPrice]
    ];
    const badRate = namedRates.find(([, value]) => !(value >= 0));
    if (badRate) {
      setError(`${badRate[0]}\u987B\u662F\u4E0D\u5C0F\u4E8E 0 \u7684\u6570\u5B57\uFF08\u8BE5\u6BB5\u4E0D\u8BA1\u53D6\u8BF7\u586B 0\uFF09`);
      return;
    }
    setSaveBusy(true);
    setError("");
    try {
      await api("/rates/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          project_id: project.id,
          management_rate: managementRate / 100,
          regulatory_rate: regulatoryRate / 100,
          profit_rate: profitRate / 100,
          tax_rate: taxRate / 100,
          profit_includes_regulatory: rateDraft.profitIncludesRegulatory,
          control_price: controlPrice
        })
      });
      setRatesEditing(false);
      flash("\u9879\u76EE\u53D6\u8D39\u5DF2\u4FDD\u5B58");
      await loadProject();
      onChanged();
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaveBusy(false);
    }
  };
  const saveBill = async () => {
    if (!billDraft) return;
    const quantity2 = numParse(billNum.quantity);
    const priceText = billNum.priceOverride.trim();
    const priceOverride = priceText === "" ? 0 : numParse(priceText);
    if (!(quantity2 > 0)) {
      setError("\u5DE5\u7A0B\u91CF\u987B\u662F\u5927\u4E8E 0 \u7684\u6570\u5B57");
      return;
    }
    if (!(priceOverride >= 0)) {
      setError("\u624B\u586B\u5355\u4EF7\u987B\u662F\u4E0D\u5C0F\u4E8E 0 \u7684\u6570\u5B57\uFF080 \u8868\u793A\u6309\u6302\u63A5\u5B9A\u989D\u73B0\u7B97\uFF09");
      return;
    }
    setSaveBusy(true);
    setError("");
    try {
      await api("/bill/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ item: { ...billDraft, quantity: quantity2, priceOverride } })
      });
      setBillEditing(false);
      flash(`\u6E05\u5355\u9879 ${billDraft.code} \u5DF2\u4FDD\u5B58`);
      await loadProject();
      onChanged();
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaveBusy(false);
    }
  };
  const askDeleteBill = () => {
    if (!activeItem || !project) return;
    setConfirm({
      title: "\u5220\u9664\u6E05\u5355\u9879",
      description: `\u5C06\u5220\u9664 ${activeItem.code} ${activeItem.title}\uFF0C\u5BF9\u5E94\u5B9A\u989D\u6302\u63A5\u4E00\u540C\u6E05\u7406\u3002`,
      confirmLabel: "\u5220\u9664\u6E05\u5355\u9879",
      run: async () => {
        await api("/bill/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ project_id: project.id, id: activeItem.id })
        });
        setActiveItemId(null);
        setBillEditing(false);
        await loadProject();
        onChanged();
        flash("\u6E05\u5355\u9879\u5DF2\u5220\u9664");
      }
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "div",
    {
      ref,
      className: `gcl-workspace${narrow ? " is-narrow" : ""}${detailOpen ? " is-detail-open" : ""}`,
      "data-detail": detailOpen ? "open" : "closed",
      "data-detail-kind": activeItem ? "bill" : "project",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-rail", "aria-label": "\u9879\u76EE\u5BFC\u822A", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u9879\u76EE\u6848\u4F8B" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-count", children: [
              filteredProjects.length,
              "/",
              projects.length
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-rail-tools", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            import_dsh_client_ui_primitives3.Input,
            {
              className: "gcl-searchbox",
              "aria-label": "\u641C\u7D22\u9879\u76EE",
              placeholder: "\u641C\u7D22\u9879\u76EE\u3001\u5730\u533A\u3001\u4E13\u4E1A",
              value: projectQuery,
              onChange: (event) => setProjectQuery(event.target.value),
              icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-scroll", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u6309\u6700\u8FD1\u66F4\u65B0\u8BFB\u53D6" }),
            filteredProjects.map((row, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
              "button",
              {
                type: "button",
                className: `gcl-rail-item${selectedId === row.id ? " is-active" : ""}`,
                onClick: () => setSelectedId(row.id),
                title: row.name,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: String(index + 1).padStart(2, "0") }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-rail-copy", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: row.name }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-rail-meta", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: row.region || "\u5730\u533A\u672A\u6807\u6CE8" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "/" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: row.pricePeriod || "\u671F\u6570\u5F85\u8865" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "/" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                        row.itemCount,
                        " \u884C"
                      ] })
                    ] })
                  ] })
                ]
              },
              row.id
            )),
            phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-alert", children: error })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-center", "aria-label": "\u9879\u76EE\u6E05\u5355\u5DE5\u4F5C\u533A", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-center-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-crumbs", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u9879\u76EE\u6E05\u5355" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11 }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: project?.name || "\u8BF7\u9009\u62E9\u9879\u76EE" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("select", { className: "gcl-select gcl-mobile-context", "aria-label": "\u5207\u6362\u9879\u76EE", value: selectedId ?? "", onChange: (event) => setSelectedId(Number(event.target.value) || null), children: projects.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: row.id, children: row.name }, row.id)) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              import_dsh_client_ui_primitives3.Input,
              {
                className: "gcl-searchbox gcl-toolbar-search",
                "aria-label": "\u641C\u7D22\u6E05\u5355\u9879",
                placeholder: "\u641C\u7D22\u7F16\u7801\u3001\u540D\u79F0\u3001\u7279\u5F81\u3001\u5B9A\u989D",
                value: itemQuery,
                onChange: (event) => setItemQuery(event.target.value),
                icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-chip-row", role: "group", "aria-label": "\u5206\u90E8\u7B5B\u9009", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: `gcl-chip${division === "" ? " is-active" : ""}`, type: "button", "aria-pressed": division === "", onClick: () => setDivision(""), children: "\u5168\u90E8\u5206\u90E8" }),
              divisions.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: `gcl-chip${division === name ? " is-active" : ""}`, type: "button", "aria-pressed": division === name, onClick: () => setDivision(name), children: name }, name))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-count", children: [
              visibleItems.length,
              "/",
              items.length,
              " \u884C"
            ] }),
            project && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconInfoOutlineRegular, { size: 13 }), onClick: openProjectSummary, children: "\u9879\u76EE\u6458\u8981" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-table-wrap", children: [
            detailPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 9 }),
            detailPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u9879\u76EE\u8BFB\u53D6\u5931\u8D25", copy: error || "\u6570\u636E\u5E93\u6682\u65F6\u65E0\u6CD5\u8FD4\u56DE\u8BE5\u9879\u76EE\u3002", tone: "error" }),
            detailPhase === "ready" && visibleItems.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-empty-inline", children: "\u6CA1\u6709\u5339\u914D\u7684\u6E05\u5355\u9879\uFF0C\u6E05\u9664\u7B5B\u9009\u6216\u6362\u4E00\u4E2A\u5173\u952E\u8BCD\u3002" }),
            detailPhase === "ready" && visibleItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-table bill-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("caption", { className: "gcl-sr", children: [
                project?.name,
                " \u5DE5\u7A0B\u91CF\u6E05\u5355\uFF0C\u5171 ",
                visibleItems.length,
                " \u884C"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("specialty"), style: { width: 88 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u4E13\u4E1A", active: sortKey === "specialty", dir: sortDir, onSort: () => sortBy("specialty") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("stdCode"), style: { width: 86 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u6807\u51C6\u7F16\u7801", active: sortKey === "stdCode", dir: sortDir, onSort: () => sortBy("stdCode") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("code"), style: { width: 74 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u9879\u76EE\u539F\u7801", active: sortKey === "code", dir: sortDir, onSort: () => sortBy("code") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("title"), style: { width: 160 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u6E05\u5355\u540D\u79F0", active: sortKey === "title", dir: sortDir, onSort: () => sortBy("title") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("feature"), style: { width: 260 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u9879\u76EE\u7279\u5F81", active: sortKey === "feature", dir: sortDir, onSort: () => sortBy("feature") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("unit"), style: { width: 48 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5355\u4F4D", active: sortKey === "unit", dir: sortDir, onSort: () => sortBy("unit") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("quantity"), className: "gcl-num", style: { width: 82 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5DE5\u7A0B\u91CF", active: sortKey === "quantity", dir: sortDir, numeric: true, onSort: () => sortBy("quantity") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("quotas"), style: { width: 142 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5B9A\u989D\u6302\u63A5", active: sortKey === "quotas", dir: sortDir, onSort: () => sortBy("quotas") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("listPrice"), className: "gcl-num", style: { width: 80 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u539F\u8868\u5355\u4EF7", active: sortKey === "listPrice", dir: sortDir, numeric: true, onSort: () => sortBy("listPrice") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("price"), className: "gcl-num", style: { width: 80 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u73B0\u7B97\u5355\u4EF7", active: sortKey === "price", dir: sortDir, numeric: true, onSort: () => sortBy("price") }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { "aria-sort": sortAria("amount"), className: "gcl-num", style: { width: 100 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5408\u4EF7", active: sortKey === "amount", dir: sortDir, numeric: true, onSort: () => sortBy("amount") }) })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: visibleItems.map((item) => {
                const line = summary.lines.get(item.code);
                const unitPrice = line?.unitPrice || (item.priceOverride > 0 ? item.priceOverride : item.listPrice);
                return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                  "tr",
                  {
                    className: `is-clickable${activeItemId === item.id ? " is-active" : ""}`,
                    tabIndex: 0,
                    "aria-label": `\u67E5\u770B\u6E05\u5355\u9879 ${item.code} ${item.title}`,
                    onClick: () => openBill(item),
                    onKeyDown: (event) => activateRow(event, () => openBill(item)),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: item.specialty ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: item.specialty }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag warn", children: "\u672A\u6807\u6CE8" }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", children: item.stdCode || "\u672A\u5F52" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", title: "\u9879\u76EE/\u6807\u4E66\u539F\u7801", children: item.code }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-title-cell", title: item.title, children: item.title }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-bill-feature", title: item.feature, children: item.feature || "\u672A\u586B\u5199\u9879\u76EE\u7279\u5F81" }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: item.unit || "-" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: quantity(item.quantity) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { children: [
                        (item.quotaCodes?.length ? item.quotaCodes : [item.quotaCode].filter(Boolean)).map((code) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag", children: code }, code)),
                        !item.quotaCodes?.length && !item.quotaCode && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: "\u624B\u586B" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(item.listPrice) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(unitPrice) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(line?.amount) }) })
                    ]
                  },
                  item.id
                );
              }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tfoot", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { colSpan: 10, children: "\u5F53\u524D\u7B5B\u9009\u5408\u4EF7" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(directTotal) })
              ] }) })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-detail", "aria-label": "\u9879\u76EE\u8BE6\u60C5", hidden: !detailOpen, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gcl-icon-button", type: "button", "aria-label": "\u5173\u95ED\u8BE6\u60C5", onClick: () => setDetailOpen(false), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: activeItem ? "\u6E05\u5355\u9879\u5206\u6790" : "\u9879\u76EE\u6458\u8981" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
            activeItem ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronLeftOutlineRegular, { size: 13 }), onClick: openProjectSummary, children: "\u9879\u76EE" }) : project ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSettingsOutlineRegular, { size: 13 }), onClick: () => setRatesEditing((value) => !value), children: ratesEditing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u53D6\u8D39" }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-scroll", children: [
            detailPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 7 }),
            detailPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u8BE6\u60C5\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error" }),
            detailPhase === "ready" && !project && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u8BF7\u9009\u62E9\u9879\u76EE", copy: "\u4ECE\u5DE6\u4FA7\u9879\u76EE\u5217\u8868\u8FDB\u5165\u4E00\u4E2A\u6D4B\u7B97\u9879\u76EE\u3002" }),
            detailPhase === "ready" && project && !activeItem && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-body", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-kicker", children: [
                "PROJECT / #",
                project.id
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gcl-detail-title", children: project.name }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-meta-line", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: project.specialty || "\u4E13\u4E1A\u672A\u6807\u6CE8" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: project.region || "\u5730\u533A\u672A\u6807\u6CE8" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: period(project.pricePeriod) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                  project.itemCount,
                  " \u884C\u6E05\u5355"
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u9879\u76EE\u73B0\u7B97" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-note", children: "\u7EFC\u5408\u5355\u4EF7\u53EA\u542B\u4EBA\u6750\u673A" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi is-wide", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u542B\u7A0E\u5408\u8BA1" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: currency(totals.total) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-sub", children: [
                      "\u4EBA\u6750\u673A\u76F4\u63A5\u8D39 ",
                      currency(totals.direct)
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u4F01\u4E1A\u7BA1\u7406\u8D39" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: currency(totals.management) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u589E\u503C\u7A0E" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: currency(totals.tax) })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fee-bar", "aria-label": "\u4EBA\u6750\u673A\u6784\u6210", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "labor", style: { width: `${totals.labor / feeTotal * 100}%` } }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "material", style: { width: `${totals.material / feeTotal * 100}%` } }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "machine", style: { width: `${totals.machine / feeTotal * 100}%` } })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fee-legend", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4EBA\u5DE5" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(totals.labor) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u6750\u6599" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(totals.material) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u673A\u68B0" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(totals.machine) })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u53D6\u8D39\u53E3\u5F84" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-note", children: "0 \u8868\u793A\u663E\u5F0F\u4E0D\u8BA1\u53D6" })
                ] }),
                ratesEditing ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u7BA1\u7406\u8D39\u7387 (%)" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: rateDraft.management, onChange: (event) => setRateDraft({ ...rateDraft, management: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u89C4\u8D39\u8D39\u7387 (%)" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: rateDraft.regulatory, onChange: (event) => setRateDraft({ ...rateDraft, regulatory: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5229\u6DA6\u7387 (%)" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: rateDraft.profit, onChange: (event) => setRateDraft({ ...rateDraft, profit: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u7A0E\u7387 (%)" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: rateDraft.tax, onChange: (event) => setRateDraft({ ...rateDraft, tax: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u63A7\u5236\u4EF7\uFF08\u5143\uFF09" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: rateDraft.controlPrice, onChange: (event) => setRateDraft({ ...rateDraft, controlPrice: event.target.value }) })
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-check", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { type: "checkbox", checked: rateDraft.profitIncludesRegulatory, onChange: (event) => setRateDraft({ ...rateDraft, profitIncludesRegulatory: event.target.checked }) }),
                    "\u5229\u6DA6\u57FA\u6570\u542B\u89C4\u8D39"
                  ] }),
                  error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-error", role: "alert", children: error }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-actions", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", onClick: () => void saveRates(), disabled: saveBusy, children: saveBusy ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58\u53D6\u8D39" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => {
                      if (project) resetRateDraft(project);
                      setRatesEditing(false);
                    }, disabled: saveBusy, children: "\u53D6\u6D88" })
                  ] })
                ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rate-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rate", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4F01\u4E1A\u7BA1\u7406\u8D39" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: percent(project.managementRate) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rate", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u89C4\u8D39" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: percent(project.regulatoryRate) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rate", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5229\u6DA6" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: percent(project.profitRate) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rate", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u589E\u503C\u7A0E" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: percent(project.taxRate) })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-block-head", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u9879\u76EE\u8D44\u6599" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dl", { className: "gcl-facts", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u5C01\u9762\u5730\u5740" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: project.location, children: project.location || "\u672A\u6807\u6CE8" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u5DE5\u671F" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: project.duration, children: project.duration || "\u672A\u6807\u6CE8" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u8BA1\u4EF7\u53E3\u5F84" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: project.pricing, children: project.pricing || "\u672A\u6807\u6CE8" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u6765\u6E90\u6587\u4EF6" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: project.fileName, children: fileBase(project.fileName) })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", style: { marginTop: 9 }, children: "\u91D1\u989D\u4EE5\u5E93\u5185\u73B0\u7B97\u94FE\u4E3A\u51C6\uFF0C\u5BFC\u5165\u5FEB\u7167\u5DEE\u5F02\u4FDD\u7559\u5728\u4F1A\u8BDD\u56DE\u6267\u4E2D\u3002" })
              ] })
            ] }),
            detailPhase === "ready" && activeItem && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-body", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-kicker", children: [
                "BILL / ",
                activeItem.stdCode || activeItem.code
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gcl-detail-title", children: activeItem.title }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-meta-line", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: activeItem.code }),
                activeItem.measureCode && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                  "\u8BA1\u91CF ",
                  activeItem.measureCode
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeItem.unit }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                  "\u91CF ",
                  quantity(activeItem.quantity)
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeItem.division || "\u5206\u90E8\u672A\u6807\u6CE8" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }), onClick: () => setBillEditing((value) => !value), children: billEditing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u6E05\u5355\u9879" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconTrashOutlineRegular, { size: 13 }), onClick: askDeleteBill, children: "\u5220\u9664" })
              ] }),
              (() => {
                const line = summary.lines.get(activeItem.code);
                const unitPrice = line?.unitPrice || (activeItem.priceOverride > 0 ? activeItem.priceOverride : activeItem.listPrice);
                const amount = line?.amount || unitPrice * activeItem.quantity;
                return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-bill-prices", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-bill-price", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u539F\u8868\u5355\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(activeItem.listPrice) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-bill-price", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeItem.priceOverride > 0 ? "\u624B\u586B\u5355\u4EF7" : "\u73B0\u7B97\u5355\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(unitPrice) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-bill-price is-total", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5408\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: money(amount) })
                    ] })
                  ] }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u5B9A\u989D\u7EFC\u5408\u5355\u4EF7\u5206\u6790" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-block-note", children: [
                        billQuotaBlocks.length,
                        " \u6761\u6302\u63A5\u5B9A\u989D"
                      ] })
                    ] }),
                    billQuotaPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 4 }),
                    billQuotaPhase === "failed" && billQuotaBlocks.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-analysis-note", children: "\u5B9A\u989D\u73B0\u7B97\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002" }),
                    billQuotaBlocks.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-quota-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-quota-table", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("caption", { className: "gcl-sr", children: [
                        activeItem.title,
                        " \u6302\u63A5\u5B9A\u989D\u7EFC\u5408\u5355\u4EF7\u5206\u6790"
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", children: "\u5B9A\u989D\u7F16\u7801" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", children: "\u5B9A\u989D\u540D\u79F0" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", children: "\u5355\u4F4D" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", children: "\u4E13\u4E1A" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", className: "gcl-num", children: "\u4EBA\u5DE5" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", className: "gcl-num", children: "\u6750\u6599" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", className: "gcl-num", children: "\u673A\u68B0" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "col", className: "gcl-num", children: "\u7EFC\u5408\u5355\u4EF7" })
                      ] }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: billQuotaBlocks.map((block) => {
                        const selected = selectedBillQuotaCode === block.code;
                        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                          "tr",
                          {
                            className: `is-clickable${selected ? " is-active" : ""}`,
                            tabIndex: 0,
                            "aria-current": selected ? "true" : void 0,
                            "aria-label": `\u67E5\u770B\u5B9A\u989D ${block.code} ${block.quota?.title || "\u5B9A\u989D\u8BFB\u53D6\u5931\u8D25"}`,
                            onClick: () => setSelectedBillQuotaCode(block.code),
                            onKeyDown: (event) => activateRow(event, () => setSelectedBillQuotaCode(block.code)),
                            children: [
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-quota-code", children: block.code }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { title: block.quota?.title || "\u5B9A\u989D\u8BFB\u53D6\u5931\u8D25", children: [
                                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-title-cell", children: block.quota?.title || "\u5B9A\u989D\u8BFB\u53D6\u5931\u8D25" }),
                                block.quota?.derivedFrom && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-cell-sub", children: block.quota.derivedFrom })
                              ] }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: block.quota?.unit || "-" }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: block.quota?.specialty || "\u672A\u6807\u6CE8" }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(block.compose?.laborFee, "0.00") }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(block.compose?.materialFee, "0.00") }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(block.compose?.machineFee, "0.00") }),
                              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num gcl-quota-composite", children: money(block.compose?.compositePrice, "0.00") })
                            ]
                          },
                          block.code
                        );
                      }) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tfoot", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { colSpan: 4, children: [
                          "\u6302\u63A5\u5B9A\u989D\u6C47\u603B \xB7 ",
                          billQuotaBlocks.length,
                          " \u6761\uFF0C\u6309\u5404\u9879\u5C55\u793A\u5355\u4EF7\u6C47\u603B"
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(billQuotaTotals.labor, "0.00") }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(billQuotaTotals.material, "0.00") }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(billQuotaTotals.machine, "0.00") }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num gcl-quota-composite", children: money(billQuotaTotals.composite, "0.00") })
                      ] }) })
                    ] }) }),
                    (() => {
                      const selected = billQuotaBlocks.find((block) => block.code === selectedBillQuotaCode);
                      if (!selected) return null;
                      const linked = finite(activeItem.linkQuantities?.[selected.code]);
                      const factor = linked > 0 ? linked : activeItem.quantity;
                      return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-selected-quota-analysis", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(BillQuotaAnalysisTable, { block: selected, factor, itemSpecialty: activeItem.specialty }) });
                    })(),
                    billQuotaPhase === "ready" && billQuotaBlocks.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u8FD9\u6761\u6E05\u5355\u9879\u6CA1\u6709\u6302\u63A5\u5B9A\u989D\uFF0C\u5C5E\u4E8E\u624B\u586B\u9879\u3002" })
                  ] })
                ] });
              })(),
              billEditing && billDraft && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5DE5\u7A0B\u91CF" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: billNum.quantity, onChange: (event) => setBillNum({ ...billNum, quantity: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5206\u90E8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: billDraft.division, onChange: (event) => setBillDraft({ ...billDraft, division: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u624B\u586B\u5355\u4EF7" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: billNum.priceOverride, onChange: (event) => setBillNum({ ...billNum, priceOverride: event.target.value }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-hint", children: "0 \u8868\u793A\u6309\u6302\u63A5\u5B9A\u989D\u73B0\u7B97" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u4E13\u4E1A" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: billDraft.specialty, onChange: (event) => setBillDraft({ ...billDraft, specialty: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5DE5\u5E8F\u7279\u5F81" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "gcl-textarea", value: billDraft.feature, onChange: (event) => setBillDraft({ ...billDraft, feature: event.target.value }) })
                  ] })
                ] }),
                error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-error", role: "alert", children: error }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", onClick: () => void saveBill(), disabled: saveBusy, children: saveBusy ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58\u6E05\u5355\u9879" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => {
                    setBillDraft({ ...activeItem });
                    setBillEditing(false);
                  }, disabled: saveBusy, children: "\u53D6\u6D88" })
                ] })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u6E05\u5355\u9879\u53EA\u8BA1\u7B97\u5DE5\u7A0B\u91CF\u4E0E\u7EFC\u5408\u5355\u4EF7\u3002\u7BA1\u7406\u8D39\u3001\u5229\u6DA6\u3001\u89C4\u8D39\u548C\u7A0E\u91D1\u5728\u9879\u76EE\u5408\u8BA1\u5C42\u7EDF\u4E00\u53D6\u8D39\u3002" }) })
            ] })
          ] })
        ] }),
        notice && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-notice", role: "status", children: notice }),
        confirm && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ConfirmDialog, { request: confirm, onClose: () => setConfirm(null) })
      ]
    }
  );
}
function QuotasWorkspace({ refreshKey, onChanged }) {
  const { ref, narrow } = useNarrowWorkspace();
  const [page, setPage] = (0, import_react2.useState)({ items: [], total: 0, offset: 0, hasMore: false });
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [detailPhase, setDetailPhase] = (0, import_react2.useState)("idle");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [specialty, setSpecialty] = (0, import_react2.useState)("");
  const [specialties, setSpecialties] = (0, import_react2.useState)([]);
  const [selectedCode, setSelectedCode] = (0, import_react2.useState)(null);
  const [quota, setQuota] = (0, import_react2.useState)(null);
  const [composeData, setComposeData] = (0, import_react2.useState)(null);
  const [usage, setUsage] = (0, import_react2.useState)([]);
  const [draft, setDraft] = (0, import_react2.useState)(null);
  const [itemNum, setItemNum] = (0, import_react2.useState)([]);
  const [editing, setEditing] = (0, import_react2.useState)(false);
  const [detailOpen, setDetailOpen] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  const [notice, setNotice] = (0, import_react2.useState)("");
  const [saveBusy, setSaveBusy] = (0, import_react2.useState)(false);
  const [confirm, setConfirm] = (0, import_react2.useState)(null);
  const [sortKey, setSortKey] = (0, import_react2.useState)("code");
  const [sortDir, setSortDir] = (0, import_react2.useState)("asc");
  const flash = (text) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 3200);
  };
  const loadQuotaDraft = (quota2) => {
    setDraft(quota2 ? structuredClone(quota2) : null);
    setItemNum((quota2?.items || []).map((item) => ({ quantity: numText(item.quantity), lossRate: numText(item.lossRate) })));
  };
  (0, import_react2.useEffect)(() => {
    api("/dicts").then((payload) => {
      const names = (payload.dicts?.specialty || []).map((item) => item.name).filter(Boolean);
      setSpecialties(Array.from(new Set(names)));
    }).catch(() => {
    });
  }, [refreshKey]);
  (0, import_react2.useEffect)(() => {
    let alive = true;
    setPhase("loading");
    setError("");
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ keyword: query, specialty, offset: "0" });
      api(`/quotas?${params}`).then((payload) => {
        if (!alive) return;
        const quotas = pageOf(payload.quotas);
        setPage(quotas);
        setPhase("ready");
        setSelectedCode((current) => quotas.items.some((row) => row.code === current) ? current : quotas.items[0]?.code ?? null);
      }).catch((reason) => {
        if (!alive) return;
        setError(messageOf2(reason));
        setPhase("failed");
      });
    }, query.trim() ? 240 : 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, specialty, refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (!selectedCode) {
      setQuota(null);
      setComposeData(null);
      setUsage([]);
      setDraft(null);
      setDetailPhase("idle");
      return;
    }
    let alive = true;
    setDetailPhase("loading");
    setEditing(false);
    Promise.all([
      api(`/quota?code=${encodeURIComponent(selectedCode)}`),
      api(`/quota/usage?code=${encodeURIComponent(selectedCode)}`)
    ]).then(([quotaPayload, usagePayload]) => {
      if (!alive) return;
      setQuota(quotaPayload.quota);
      setComposeData(quotaPayload.compose);
      setUsage(usagePayload.usage || []);
      setDraft(structuredClone(quotaPayload.quota));
      setDetailPhase("ready");
    }).catch((reason) => {
      if (!alive) return;
      setError(messageOf2(reason));
      setDetailPhase("failed");
    });
    return () => {
      alive = false;
    };
  }, [selectedCode, refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (!detailOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setDetailOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [detailOpen]);
  const reload = (0, import_react2.useCallback)(async (selectedOverride) => {
    const activeCode = selectedOverride === void 0 ? selectedCode : selectedOverride;
    const params = new URLSearchParams({ keyword: query, specialty, offset: "0" });
    const payload = await api(`/quotas?${params}`);
    const quotas = pageOf(payload.quotas);
    setPage(quotas);
    if (activeCode && quotas.items.some((row) => row.code === activeCode)) {
      const [quotaPayload, usagePayload] = await Promise.all([
        api(`/quota?code=${encodeURIComponent(activeCode)}`),
        api(`/quota/usage?code=${encodeURIComponent(activeCode)}`)
      ]);
      setQuota(quotaPayload.quota);
      setComposeData(quotaPayload.compose);
      setUsage(usagePayload.usage || []);
      loadQuotaDraft(quotaPayload.quota);
    }
  }, [query, specialty, selectedCode]);
  const loadMore = async () => {
    const params = new URLSearchParams({ keyword: query, specialty, offset: String(page.offset + page.items.length) });
    try {
      const payload = await api(`/quotas?${params}`);
      setPage(pageOf({ ...payload.quotas, items: [...page.items, ...payload.quotas?.items || []] }));
    } catch (reason) {
      setError(messageOf2(reason));
    }
  };
  const rows = (0, import_react2.useMemo)(() => {
    const sign = sortDir === "asc" ? 1 : -1;
    return [...page.items].sort((a, b) => {
      if (sortKey === "usage") return (finite(a.usageCount) - finite(b.usageCount)) * sign;
      if (sortKey === "title") return a.title.localeCompare(b.title, "zh-CN") * sign;
      return a.code.localeCompare(b.code, "zh-CN") * sign;
    });
  }, [page.items, sortKey, sortDir]);
  const activeQuota = quota?.code === selectedCode ? quota : null;
  const composition = (0, import_react2.useMemo)(() => {
    if (!composeData) return { labor: 0, material: 0, machine: 0, total: 0 };
    return {
      labor: finite(composeData.laborFee),
      material: finite(composeData.materialFee),
      machine: finite(composeData.machineFee),
      total: finite(composeData.compositePrice || composeData.subtotal)
    };
  }, [composeData]);
  const openQuota = (row) => {
    setSelectedCode(row.code);
    setDetailOpen(true);
  };
  const saveQuota = async () => {
    if (!draft) return;
    setSaveBusy(true);
    setError("");
    try {
      await api("/quota/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          quota: {
            ...draft,
            items: (draft.items || []).map((item, index) => {
              const quantityText = (itemNum[index]?.quantity ?? "").trim();
              const lossText = (itemNum[index]?.lossRate ?? "").trim();
              const quantity2 = quantityText === "" ? 0 : numParse(quantityText);
              const lossRate = lossText === "" ? 0 : numParse(lossText);
              if (!(quantity2 >= 0) || !(lossRate >= 0)) {
                throw new Error(`\u542B\u91CF\u884C ${item.resourceCode} \u7684\u542B\u91CF\u4E0E\u635F\u8017\u7387\u987B\u662F\u4E0D\u5C0F\u4E8E 0 \u7684\u6570\u5B57\uFF080.05 \u8868\u793A 5%\uFF09`);
              }
              return { ...item, quotaCode: draft.code, quantity: quantity2, lossRate, sort: index };
            })
          }
        })
      });
      setEditing(false);
      await reload();
      onChanged();
      flash(`\u5B9A\u989D ${draft.code} \u5DF2\u4FDD\u5B58`);
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaveBusy(false);
    }
  };
  const askDelete = () => {
    if (!activeQuota) return;
    setConfirm({
      title: "\u5220\u9664\u4F01\u4E1A\u5B9A\u989D",
      description: `\u5C06\u5220\u9664 ${activeQuota.code} ${activeQuota.title} \u4EE5\u53CA\u5168\u90E8\u542B\u91CF\u884C\u3002\u4ECD\u88AB\u6E05\u5355\u5F15\u7528\u65F6\u4F1A\u5148\u5217\u51FA\u5F15\u7528\u5904\uFF1B\u5F3A\u5236\u5220\u9664\u4F1A\u4E00\u5E76\u89E3\u9664\u8FD9\u4E9B\u6302\u63A5\u3002`,
      confirmLabel: "\u5220\u9664\u5B9A\u989D",
      forceLabel: "\u5F3A\u5236\u5220\u9664\u5E76\u89E3\u9664\u6302\u63A5",
      run: async (force) => {
        await api("/quota/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code: activeQuota.code, force: !!force })
        });
        setSelectedCode(null);
        setQuota(null);
        setComposeData(null);
        setUsage([]);
        loadQuotaDraft(null);
        setDetailOpen(false);
        setDetailPhase("idle");
        await reload(null);
        onChanged();
        flash(force ? "\u5B9A\u989D\u5DF2\u5F3A\u5236\u5220\u9664\uFF0C\u76F8\u5173\u6E05\u5355\u6302\u63A5\u5DF2\u89E3\u9664" : "\u5B9A\u989D\u5DF2\u5220\u9664");
      }
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "div",
    {
      ref,
      className: `gcl-workspace${narrow ? " is-narrow" : ""}${detailOpen ? " is-detail-open" : ""}`,
      "data-detail": detailOpen ? "open" : "closed",
      "data-detail-kind": "quota",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-rail", "aria-label": "\u5B9A\u989D\u4E13\u4E1A\u5BFC\u822A", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u4E13\u4E1A\u76EE\u5F55" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-count", children: specialties.length })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-scroll", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u4E13\u4E1A" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${specialty === "" ? " is-active" : ""}`, type: "button", onClick: () => setSpecialty(""), children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: "00" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: "\u5168\u90E8\u4E13\u4E1A" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: specialty ? "" : page.total })
              ] }),
              specialties.map((name, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${specialty === name ? " is-active" : ""}`, type: "button", onClick: () => setSpecialty(name), children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: String(index + 1).padStart(2, "0") }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: name }) }),
                specialty === name && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: page.total })
              ] }, name))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u5F53\u524D\u8BFB\u53D6" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u5F53\u524D\u8303\u56F4" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", style: { fontSize: 16 }, children: page.total }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-sub", children: [
                  "\u5DF2\u8F7D\u5165 ",
                  page.items.length,
                  " \u6761"
                ] })
              ] })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-center", "aria-label": "\u5B9A\u989D\u5217\u8868", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-center-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-crumbs", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4F01\u4E1A\u5B9A\u989D" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11 }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: specialty || "\u5168\u90E8\u4E13\u4E1A" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gcl-select gcl-mobile-context", "aria-label": "\u7B5B\u9009\u4E13\u4E1A", value: specialty, onChange: (event) => setSpecialty(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u4E13\u4E1A" }),
              specialties.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: name, children: name }, name))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              import_dsh_client_ui_primitives3.Input,
              {
                className: "gcl-searchbox gcl-toolbar-search",
                "aria-label": "\u641C\u7D22\u5B9A\u989D",
                placeholder: "\u641C\u7D22\u5B9A\u989D\u7F16\u7801\u3001\u540D\u79F0\u6216\u5DE5\u4F5C\u5185\u5BB9",
                value: query,
                onChange: (event) => setQuery(event.target.value),
                icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-count", children: [
              "\u663E\u793A ",
              rows.length,
              " / ",
              page.total
            ] }),
            activeQuota && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconInfoOutlineRegular, { size: 13 }), onClick: () => setDetailOpen(true), children: "\u67E5\u770B\u8BE6\u60C5" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-table-wrap", children: [
            phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 10 }),
            phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u5B9A\u989D\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => setQuery((value) => `${value} `), children: "\u91CD\u8BD5" }) }),
            phase === "ready" && rows.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6CA1\u6709\u5339\u914D\u7684\u5B9A\u989D", copy: "\u6362\u4E00\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u5207\u56DE\u5168\u90E8\u4E13\u4E1A\u3002" }),
            phase === "ready" && rows.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-table quota-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("caption", { className: "gcl-sr", children: [
                "\u4F01\u4E1A\u5B9A\u989D\uFF0C\u5171 ",
                page.total,
                " \u6761"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 66 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u7F16\u7801", active: sortKey === "code", dir: sortDir, onSort: () => {
                  setSortKey("code");
                  setSortDir(sortKey === "code" && sortDir === "asc" ? "desc" : "asc");
                } }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 116 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5B9A\u989D\u540D\u79F0", active: sortKey === "title", dir: sortDir, onSort: () => {
                  setSortKey("title");
                  setSortDir(sortKey === "title" && sortDir === "asc" ? "desc" : "asc");
                } }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 145 }, children: "\u5DE5\u4F5C\u5185\u5BB9" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 54 }, children: "\u4E13\u4E1A" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 62 }, children: "\u5206\u90E8" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 54 }, children: "\u5730\u533A" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 36 }, children: "\u5355\u4F4D" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", style: { width: 38 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u5F15\u7528", active: sortKey === "usage", dir: sortDir, numeric: true, onSort: () => {
                  setSortKey("usage");
                  setSortDir(sortKey === "usage" && sortDir === "asc" ? "desc" : "asc");
                } }) })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "tr",
                {
                  className: `is-clickable${selectedCode === row.code ? " is-active" : ""}`,
                  tabIndex: 0,
                  "aria-label": `\u67E5\u770B\u5B9A\u989D ${row.code} ${row.title}`,
                  onClick: () => openQuota(row),
                  onKeyDown: (event) => activateRow(event, () => openQuota(row)),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", children: row.code }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: row.title, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-title-cell", children: row.title }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: row.note || row.derivedFrom || "", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-quota-work", children: row.note || row.derivedFrom || "\u672A\u586B\u5199\u5DE5\u4F5C\u5185\u5BB9" }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.specialty || "-" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.chapter || "\u672A\u5F52\u5206\u90E8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.region || "\u672A\u6807\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.unit || "-" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: row.usageCount ?? 0 })
                  ]
                },
                row.code
              )) })
            ] }),
            phase === "ready" && page.hasMore && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-load-more", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void loadMore(), children: "\u52A0\u8F7D\u66F4\u591A\u5B9A\u989D" }) })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-detail", "aria-label": "\u5B9A\u989D\u8BE6\u60C5", hidden: !detailOpen, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gcl-icon-button", type: "button", "aria-label": "\u5173\u95ED\u8BE6\u60C5", onClick: () => setDetailOpen(false), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u5B9A\u989D\u5206\u6790" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
            activeQuota && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }), onClick: () => setEditing((value) => !value), children: editing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u5B9A\u989D" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-scroll", children: [
            detailPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 8 }),
            detailPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u5B9A\u989D\u8BE6\u60C5\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error" }),
            detailPhase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u9009\u62E9\u4E00\u6761\u5B9A\u989D", copy: "\u67E5\u770B\u542B\u91CF\u884C\u3001\u7EFC\u5408\u5355\u4EF7\u548C\u5F15\u7528\u5B83\u7684\u6E05\u5355\u9879\u3002" }),
            detailPhase === "ready" && activeQuota && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-body", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-kicker", children: [
                "QUOTA / ",
                activeQuota.gcode || activeQuota.code
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gcl-detail-title", children: activeQuota.title }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-meta-line", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag", children: activeQuota.code }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeQuota.specialty || "\u4E13\u4E1A\u672A\u6807\u6CE8" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeQuota.chapter || "\u5206\u90E8\u672A\u5F52" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeQuota.region || "\u5730\u533A\u672A\u6807" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeQuota.unit || "\u5355\u4F4D\u672A\u586B" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }), onClick: () => setEditing((value) => !value), children: editing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u5B9A\u989D" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconTrashOutlineRegular, { size: 13 }), onClick: askDelete, children: "\u5220\u9664" })
              ] }),
              !editing ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-block-head", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u5B9A\u989D\u8BF4\u660E" }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-detail-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-detail-table gcl-quota-info-table", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("caption", { className: "gcl-sr", children: [
                      activeQuota.code,
                      " \u5B9A\u989D\u8BF4\u660E"
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("colgroup", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("col", { style: { width: 68 } }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("col", {})
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tbody", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "row", children: "\u5DE5\u4F5C\u5185\u5BB9" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-quota-work", children: activeQuota.note || "\u672A\u586B\u5199\u5DE5\u4F5C\u5185\u5BB9" }) })
                      ] }),
                      activeQuota.categoryPath && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "row", children: "\u5206\u7C7B" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: activeQuota.categoryPath })
                      ] }),
                      activeQuota.derivedFrom && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { scope: "row", children: "\u501F\u9274\u6765\u6E90" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: activeQuota.derivedFrom })
                      ] })
                    ] })
                  ] }) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u4EBA\u6750\u673A\u6C47\u603B" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-note", children: "\u542B\u91CF \xD7 \u8D44\u6E90\u4EF7" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-detail-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-detail-table gcl-compose-summary-table", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u4EBA\u5DE5\u8D39" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u6750\u6599\u8D39" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u673A\u68B0\u8D39" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u7EFC\u5408\u5355\u4EF7" })
                    ] }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: currency(composition.labor) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: currency(composition.material) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: currency(composition.machine) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num gcl-detail-total", children: currency(composition.total) })
                    ] }) })
                  ] }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fee-bar", "aria-label": "\u5B9A\u989D\u4EBA\u6750\u673A\u6784\u6210", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "labor", style: { width: `${composition.labor / Math.max(composition.total, 1) * 100}%` } }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "material", style: { width: `${composition.material / Math.max(composition.total, 1) * 100}%` } }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "machine", style: { width: `${composition.machine / Math.max(composition.total, 1) * 100}%` } })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u542B\u91CF\u660E\u7EC6" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-block-note", children: [
                      activeQuota.items?.length || 0,
                      " \u884C"
                    ] })
                  ] }),
                  (activeQuota.items || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u6682\u65E0\u542B\u91CF\u884C\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-detail-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-detail-table gcl-quota-items-table", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u884C\u7C7B" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u8D44\u6E90" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u5355\u4F4D" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u542B\u91CF" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u635F\u8017\u7387" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u5355\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u91D1\u989D" })
                    ] }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: (activeQuota.items || []).map((item, index) => {
                      const line = composeData?.lines?.[index];
                      return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag neutral", children: item.kind || line?.kind || "-" }) }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { title: `${item.title || line?.title || "-"} / ${item.resourceCode}`, children: [
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-title-cell", children: item.title || line?.title || "-" }),
                          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-cell-sub", children: item.resourceCode })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: item.unit || line?.unit || "-" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: quantity(line?.quantity ?? item.quantity) }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: line?.lossRate || item.lossRate ? percent(line?.lossRate ?? item.lossRate) : "-" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(line?.price ?? item.resourcePrice) }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(line?.amount) })
                      ] }, `${item.resourceCode}:${index}`);
                    }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tfoot", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { colSpan: 6, children: "\u4EBA\u6750\u673A\u7EFC\u5408\u5355\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num gcl-detail-total", children: currency(composition.total) })
                    ] }) })
                  ] }) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u5F15\u7528\u6E05\u5355" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-block-note", children: [
                      usage.length,
                      " \u6761"
                    ] })
                  ] }),
                  usage.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u6682\u65E0\u5F15\u7528\u6E05\u5355\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-detail-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-detail-table gcl-quota-usage-table", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u6E05\u5355\u7F16\u7801" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u6E05\u5355\u540D\u79F0" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u9879\u76EE / \u6765\u6E90" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u5355\u4F4D" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", children: "\u5DE5\u7A0B\u91CF" })
                    ] }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: usage.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", children: row.code }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: row.title, children: row.title }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.owner || "-" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.unit || "-" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: quantity(row.quantity) })
                    ] }, `${row.code}:${row.id}`)) })
                  ] }) })
                ] })
              ] }) : draft ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5B9A\u989D\u540D\u79F0" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.title, onChange: (event) => setDraft({ ...draft, title: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5355\u4F4D" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.unit, onChange: (event) => setDraft({ ...draft, unit: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u4E13\u4E1A" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.specialty, onChange: (event) => setDraft({ ...draft, specialty: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5206\u90E8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.chapter, onChange: (event) => setDraft({ ...draft, chapter: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5730\u533A" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.region, onChange: (event) => setDraft({ ...draft, region: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5907\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "gcl-textarea", value: draft.note || "", onChange: (event) => setDraft({ ...draft, note: event.target.value }) })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u542B\u91CF\u884C" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-note", children: "\u8C03\u542B\u91CF\u4E0E\u635F\u8017\u7387\uFF0C\u8D44\u6E90\u8EAB\u4EFD\u4FDD\u6301\u4E0D\u53D8" })
                ] }),
                (draft.items || []).map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-field-label", children: [
                      item.resourceCode,
                      " \u542B\u91CF"
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: itemNum[index]?.quantity ?? "", onChange: (event) => {
                      setItemNum((prev) => prev.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row));
                    } })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u635F\u8017\u7387" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: itemNum[index]?.lossRate ?? "", onChange: (event) => {
                      setItemNum((prev) => prev.map((row, rowIndex) => rowIndex === index ? { ...row, lossRate: event.target.value } : row));
                    } }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-hint", children: "0.05 \u8868\u793A 5%" })
                  ] })
                ] }, `${item.resourceCode}:${index}`)),
                error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-error", role: "alert", children: error }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", onClick: () => void saveQuota(), disabled: saveBusy, children: saveBusy ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58\u5B9A\u989D" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => {
                    loadQuotaDraft(activeQuota);
                    setEditing(false);
                  }, disabled: saveBusy, children: "\u53D6\u6D88" })
                ] })
              ] }) }) : null
            ] })
          ] })
        ] }),
        notice && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-notice", role: "status", children: notice }),
        confirm && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ConfirmDialog, { request: confirm, onClose: () => setConfirm(null) })
      ]
    }
  );
}
function ResourcesWorkspace({ refreshKey, onChanged }) {
  const { ref, narrow } = useNarrowWorkspace();
  const [page, setPage] = (0, import_react2.useState)({ items: [], total: 0, offset: 0, hasMore: false });
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [detailPhase, setDetailPhase] = (0, import_react2.useState)("idle");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [kind, setKind] = (0, import_react2.useState)("");
  const [subcategory, setSubcategory] = (0, import_react2.useState)("");
  const [regionFilter, setRegionFilter] = (0, import_react2.useState)("");
  const [periodFilter, setPeriodFilter] = (0, import_react2.useState)("");
  const [specOnly, setSpecOnly] = (0, import_react2.useState)(false);
  const [filterOpen, setFilterOpen] = (0, import_react2.useState)(false);
  const [resourceIndex, setResourceIndex] = (0, import_react2.useState)([]);
  const [indexReady, setIndexReady] = (0, import_react2.useState)(false);
  const [indexRevision, setIndexRevision] = (0, import_react2.useState)(0);
  const [selectedId, setSelectedId] = (0, import_react2.useState)(null);
  const [resource, setResource] = (0, import_react2.useState)(null);
  const [prices, setPrices] = (0, import_react2.useState)([]);
  const [usage, setUsage] = (0, import_react2.useState)([]);
  const [draft, setDraft] = (0, import_react2.useState)(null);
  const [resNum, setResNum] = (0, import_react2.useState)({ basePrice: "", currentPrice: "", lossRate: "" });
  const [editing, setEditing] = (0, import_react2.useState)(false);
  const [detailOpen, setDetailOpen] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  const [notice, setNotice] = (0, import_react2.useState)("");
  const [saveBusy, setSaveBusy] = (0, import_react2.useState)(false);
  const [confirm, setConfirm] = (0, import_react2.useState)(null);
  const [priceDraft, setPriceDraft] = (0, import_react2.useState)({ price: "", period: "", region: "", note: "\u9762\u677F\u8C03\u4EF7" });
  const [sortKey, setSortKey] = (0, import_react2.useState)("code");
  const [sortDir, setSortDir] = (0, import_react2.useState)("asc");
  const filterRef = (0, import_react2.useRef)(null);
  const flash = (text) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 3200);
  };
  (0, import_react2.useEffect)(() => {
    let alive = true;
    setPhase("loading");
    setError("");
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ keyword: query, kind, offset: "0" });
      api(`/resources?${params}`).then((payload) => {
        if (!alive) return;
        const resources = pageOf(payload.resources);
        setPage(resources);
        setPhase("ready");
        setSelectedId((current) => resources.items.some((row) => row.id === current) ? current : resources.items[0]?.id ?? null);
      }).catch((reason) => {
        if (!alive) return;
        setError(messageOf2(reason));
        setPhase("failed");
      });
    }, query.trim() ? 240 : 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, kind, refreshKey]);
  (0, import_react2.useEffect)(() => {
    let alive = true;
    setIndexReady(false);
    const loadIndex = async () => {
      const found = [];
      let offset = 0;
      while (alive) {
        const params = new URLSearchParams({ keyword: "", offset: String(offset) });
        const payload = await api(`/resources?${params}`);
        const items = payload.resources.items || [];
        found.push(...items);
        if (!payload.resources.hasMore || items.length === 0) break;
        offset += items.length;
      }
      if (alive) {
        setResourceIndex(found);
        setIndexReady(true);
      }
    };
    void loadIndex().catch(() => {
      if (alive) setIndexReady(true);
    });
    return () => {
      alive = false;
    };
  }, [refreshKey, indexRevision]);
  (0, import_react2.useEffect)(() => {
    if (!selectedId) {
      setResource(null);
      setDetailPhase("idle");
      return;
    }
    let alive = true;
    setDetailPhase("loading");
    setEditing(false);
    api(`/resource?id=${selectedId}`).then(async (payload) => {
      if (!alive) return;
      const [priceResult, usageResult] = await Promise.allSettled([
        api(`/resource/prices?id=${selectedId}`),
        api(`/resource/usage?code=${encodeURIComponent(payload.resource.code)}`)
      ]);
      if (!alive) return;
      setResource(payload.resource);
      loadResourceDraft(payload.resource);
      setPrices(priceResult.status === "fulfilled" ? priceResult.value.prices || [] : []);
      setUsage(usageResult.status === "fulfilled" ? usageResult.value.usage || [] : []);
      setPriceDraft({
        price: String(effectivePrice(payload.resource) || ""),
        period: payload.resource.priceDate || "",
        region: payload.resource.region || "",
        note: "\u9762\u677F\u8C03\u4EF7"
      });
      setDetailPhase("ready");
    }).catch((reason) => {
      if (!alive) return;
      setError(messageOf2(reason));
      setDetailPhase("failed");
    });
    return () => {
      alive = false;
    };
  }, [selectedId, refreshKey]);
  (0, import_react2.useEffect)(() => {
    if (!detailOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setDetailOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [detailOpen]);
  (0, import_react2.useEffect)(() => {
    if (!filterOpen) return;
    const closeOnPointer = (event) => {
      if (!filterRef.current?.contains(event.target)) setFilterOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", closeOnPointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnPointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [filterOpen]);
  const loadResourceDraft = (source) => {
    setDraft(source ? structuredClone(source) : null);
    setResNum({ basePrice: numText(source?.basePrice), currentPrice: numText(source?.currentPrice), lossRate: numText(source?.lossRate) });
  };
  const reload = (0, import_react2.useCallback)(async (selectedOverride) => {
    const activeId = selectedOverride === void 0 ? selectedId : selectedOverride;
    const params = new URLSearchParams({ keyword: query, kind, offset: "0" });
    const payload = await api(`/resources?${params}`);
    setPage(pageOf(payload.resources));
    if (activeId) {
      const detail = await api(`/resource?id=${activeId}`);
      setResource(detail.resource);
      loadResourceDraft(detail.resource);
      const [priceResult, usageResult] = await Promise.allSettled([
        api(`/resource/prices?id=${activeId}`),
        api(`/resource/usage?code=${encodeURIComponent(detail.resource.code)}`)
      ]);
      setPrices(priceResult.status === "fulfilled" ? priceResult.value.prices || [] : []);
      setUsage(usageResult.status === "fulfilled" ? usageResult.value.usage || [] : []);
    }
    setIndexRevision((value) => value + 1);
  }, [query, kind, selectedId]);
  const loadMore = async () => {
    try {
      const params = new URLSearchParams({ keyword: query, kind, offset: String(page.offset + page.items.length) });
      const payload = await api(`/resources?${params}`);
      setPage(pageOf({ ...payload.resources, items: [...page.items, ...payload.resources?.items || []] }));
    } catch (reason) {
      setError(messageOf2(reason));
    }
  };
  const indexedFilterActive = subcategory !== "" || regionFilter !== "" || periodFilter !== "" || specOnly;
  const rows = (0, import_react2.useMemo)(() => {
    const categorySource = resourceIndex.length > 0 ? resourceIndex : page.items;
    const source = indexedFilterActive ? categorySource.filter((row) => (!kind || row.kind === kind) && (!subcategory || resourceCategoryKey(row.categoryPath) === subcategory) && (!regionFilter || row.region === regionFilter) && (!periodFilter || row.priceDate === periodFilter) && (!specOnly || Boolean(row.spec?.trim())) && matchesResourceQuery(row, query)) : page.items;
    const sign = sortDir === "asc" ? 1 : -1;
    return [...source].sort((a, b) => {
      if (sortKey === "price") return (effectivePrice(a) - effectivePrice(b)) * sign;
      if (sortKey === "title") return a.title.localeCompare(b.title, "zh-CN") * sign;
      return a.code.localeCompare(b.code, "zh-CN") * sign;
    });
  }, [page.items, resourceIndex, indexedFilterActive, subcategory, kind, regionFilter, periodFilter, specOnly, query, sortKey, sortDir]);
  const kinds = (0, import_react2.useMemo)(() => {
    const order = ["\u4EBA\u5DE5", "\u6750\u6599", "\u673A\u68B0", "\u5916\u59D4"];
    const source = resourceIndex.length > 0 ? resourceIndex : page.items;
    const found = Array.from(new Set(source.map((row) => row.kind).filter(Boolean)));
    return [
      ...order,
      ...found.filter((name) => !order.includes(name)).sort((a, b) => a.localeCompare(b, "zh-CN"))
    ];
  }, [page.items, resourceIndex]);
  const kindCounts = (0, import_react2.useMemo)(() => {
    const counts = /* @__PURE__ */ new Map();
    const source = resourceIndex.length > 0 ? resourceIndex : page.items;
    for (const row of source) {
      if (!row.kind) continue;
      counts.set(row.kind, (counts.get(row.kind) || 0) + 1);
    }
    return counts;
  }, [page.items, resourceIndex]);
  const subcategories = (0, import_react2.useMemo)(() => {
    if (!kind) return [];
    const source = resourceIndex.length > 0 ? resourceIndex : page.items;
    const counts = /* @__PURE__ */ new Map();
    for (const row of source) {
      if (row.kind !== kind) continue;
      const key = resourceCategoryKey(row.categoryPath);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts, ([key, count]) => ({
      key,
      count,
      label: resourceCategoryLabel(key)
    })).sort((a, b) => {
      if (a.key === EMPTY_RESOURCE_CATEGORY) return 1;
      if (b.key === EMPTY_RESOURCE_CATEGORY) return -1;
      return a.label.localeCompare(b.label, "zh-CN");
    });
  }, [kind, page.items, resourceIndex]);
  const regionOptions = (0, import_react2.useMemo)(() => {
    const source = resourceIndex.length > 0 ? resourceIndex : page.items;
    return Array.from(new Set(source.map((row) => row.region).filter(Boolean))).sort((a, b) => a.localeCompare(b, "zh-CN"));
  }, [page.items, resourceIndex]);
  const periodOptions = (0, import_react2.useMemo)(() => {
    const source = resourceIndex.length > 0 ? resourceIndex : page.items;
    return Array.from(new Set(source.map((row) => row.priceDate).filter(Boolean))).sort((a, b) => b.localeCompare(a, "zh-CN"));
  }, [page.items, resourceIndex]);
  const activeFilterCount = [kind, subcategory, regionFilter, periodFilter, specOnly].filter(Boolean).length;
  const resetFilters = () => {
    setKind("");
    setSubcategory("");
    setRegionFilter("");
    setPeriodFilter("");
    setSpecOnly(false);
  };
  const openResource = (row) => {
    setSelectedId(row.id);
    setDetailOpen(true);
  };
  const saveResource = async () => {
    if (!draft) return;
    const basePrice = resNum.basePrice.trim() === "" ? 0 : numParse(resNum.basePrice);
    const currentPrice = resNum.currentPrice.trim() === "" ? 0 : numParse(resNum.currentPrice);
    const lossRate = resNum.lossRate.trim() === "" ? 0 : numParse(resNum.lossRate);
    if (!(basePrice >= 0) || !(currentPrice >= 0)) {
      setError("\u57FA\u51C6\u4EF7\u4E0E\u73B0\u884C\u4EF7\u987B\u662F\u4E0D\u5C0F\u4E8E 0 \u7684\u6570\u5B57");
      return;
    }
    if (!(lossRate >= 0)) {
      setError("\u635F\u8017\u7387\u987B\u662F\u4E0D\u5C0F\u4E8E 0 \u7684\u6570\u5B57\uFF080.05 \u8868\u793A 5%\uFF09");
      return;
    }
    setSaveBusy(true);
    setError("");
    try {
      await api("/resource/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resource: { ...draft, basePrice, currentPrice, lossRate } })
      });
      setEditing(false);
      await reload();
      onChanged();
      flash(`\u5DE5\u6599\u673A ${draft.code} \u5DF2\u4FDD\u5B58`);
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaveBusy(false);
    }
  };
  const savePrice = async () => {
    if (!resource) return;
    const price = numParse(priceDraft.price);
    if (!(price > 0)) {
      setError("\u8C03\u4EF7\u987B\u662F\u5927\u4E8E 0 \u7684\u6570\u5B57");
      return;
    }
    setSaveBusy(true);
    setError("");
    try {
      await api("/resource/price", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          resource_id: resource.id,
          price,
          period: priceDraft.period,
          region: priceDraft.region,
          note: priceDraft.note
        })
      });
      await reload();
      onChanged();
      flash(`\u5DF2\u5199\u5165 ${resource.code} \u7684\u8C03\u4EF7\u8BB0\u5F55`);
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setSaveBusy(false);
    }
  };
  const askDelete = () => {
    if (!resource) return;
    setConfirm({
      title: "\u5220\u9664\u5DE5\u6599\u673A",
      description: `\u5C06\u5220\u9664 ${resource.code} ${resource.title}\u3002\u4ECD\u88AB\u5B9A\u989D\u542B\u91CF\u884C\u5F15\u7528\u65F6\u6570\u636E\u5E93\u4F1A\u62D2\u7EDD\u3002`,
      confirmLabel: "\u5220\u9664\u5DE5\u6599\u673A",
      run: async () => {
        await api("/resource/delete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: resource.id })
        });
        setSelectedId(null);
        setResource(null);
        loadResourceDraft(null);
        setDetailOpen(false);
        setDetailPhase("idle");
        await reload(null);
        onChanged();
        flash("\u5DE5\u6599\u673A\u5DF2\u5220\u9664");
      }
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "div",
    {
      ref,
      className: `gcl-workspace${narrow ? " is-narrow" : ""}${detailOpen ? " is-detail-open" : ""}`,
      "data-detail": detailOpen ? "open" : "closed",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-rail", "aria-label": "\u5DE5\u6599\u673A\u7C7B\u522B\u5BFC\u822A", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u8D44\u6E90\u7C7B\u522B" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-count", children: page.total })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-scroll", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u4E3B\u7C7B\u522B" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${kind === "" ? " is-active" : ""}`, type: "button", onClick: () => {
              setKind("");
              setSubcategory("");
            }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: "00" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: "\u5168\u90E8\u5DE5\u6599\u673A" }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: resourceIndex.length || page.total })
            ] }),
            kinds.map((name, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${kind === name ? " is-active" : ""}`, type: "button", onClick: () => {
              setKind(name);
              setSubcategory("");
            }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: String(index + 1).padStart(2, "0") }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: name }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: kindCounts.get(name) || (kind === name ? page.total : "") })
            ] }, name)),
            kind ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-group gcl-subcategory-group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gcl-rail-caption", children: [
                "\u7EC6\u5206\u7C7B \xB7 ",
                kind
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item gcl-subcategory-item${subcategory === "" ? " is-active" : ""}`, type: "button", onClick: () => setSubcategory(""), children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: "00" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-rail-title", children: [
                  "\u5168\u90E8",
                  kind
                ] }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: kindCounts.get(kind) || page.total })
              ] }),
              subcategories.map((category, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "button",
                {
                  className: `gcl-rail-item gcl-context-item gcl-subcategory-item${subcategory === category.key ? " is-active" : ""}`,
                  type: "button",
                  title: category.key === EMPTY_RESOURCE_CATEGORY ? "\u672A\u5206\u7C7B" : category.key,
                  onClick: () => setSubcategory(category.key),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: String(index + 1).padStart(2, "0") }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: category.label }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-context-count", children: category.count })
                  ]
                },
                category.key
              )),
              !indexReady && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u7EC6\u5206\u8BFB\u53D6\u4E2D" })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-hint", children: "\u9009\u62E9\u4E3B\u7C7B\u522B\u540E\uFF0C\u53EF\u7EE7\u7EED\u6309\u7EC6\u5206\u7C7B\u578B\u7B5B\u9009" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-group", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u4EF7\u683C\u53E3\u5F84" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u6838\u7B97\u53D6\u7528\u4EF7" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", style: { fontSize: 14 }, children: "\u73B0\u884C\u4EF7\u4F18\u5148" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-sub", children: "\u7F3A\u4EF7\u65F6\u56DE\u9000\u57FA\u51C6\u4EF7" })
              ] })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-center", "aria-label": "\u5DE5\u6599\u673A\u5217\u8868", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-center-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-crumbs", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5DE5\u6599\u673A" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11 }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: kind || "\u5168\u90E8\u7C7B\u522B" }),
              subcategory && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11 }),
              subcategory && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: resourceCategoryLabel(subcategory) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gcl-select gcl-mobile-context", "aria-label": "\u7B5B\u9009\u4E3B\u7C7B\u522B", value: kind, onChange: (event) => {
              setKind(event.target.value);
              setSubcategory("");
            }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u7C7B\u522B" }),
              kinds.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: name, children: name }, name))
            ] }),
            kind && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gcl-select gcl-mobile-context gcl-subcategory-select", "aria-label": "\u7B5B\u9009\u7EC6\u5206\u7C7B", value: subcategory, onChange: (event) => setSubcategory(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("option", { value: "", children: [
                "\u5168\u90E8",
                kind
              ] }),
              subcategories.map((category) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: category.key, children: category.label }, category.key))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
              import_dsh_client_ui_primitives3.Input,
              {
                className: "gcl-searchbox gcl-toolbar-search",
                "aria-label": "\u641C\u7D22\u5DE5\u6599\u673A",
                placeholder: "\u641C\u7D22\u7F16\u7801\u3001\u540D\u79F0\u3001\u89C4\u683C\u3001\u5730\u533A",
                value: query,
                onChange: (event) => setQuery(event.target.value),
                icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-filter-wrap", ref: filterRef, children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "button",
                {
                  type: "button",
                  className: `gcl-filter-trigger${filterOpen ? " is-open" : ""}${activeFilterCount ? " has-active" : ""}`,
                  "aria-haspopup": "dialog",
                  "aria-expanded": filterOpen,
                  onClick: () => setFilterOpen((value) => !value),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u7B5B\u9009" }),
                    activeFilterCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-filter-count", children: activeFilterCount }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 12 })
                  ]
                }
              ),
              filterOpen && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-filter-popover", role: "dialog", "aria-label": "\u7B5B\u9009\u5DE5\u6599\u673A", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-filter-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u7B5B\u9009\u5DE5\u6599\u673A" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gcl-icon-button", "aria-label": "\u5173\u95ED\u7B5B\u9009", onClick: () => setFilterOpen(false), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 14 }) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-filter-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-filter-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4E3B\u7C7B\u522B" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: kind, onChange: (event) => {
                      setKind(event.target.value);
                      setSubcategory("");
                    }, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u7C7B\u522B" }),
                      kinds.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: name, children: name }, name))
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-filter-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u7EC6\u5206\u5206\u7C7B" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: subcategory, disabled: !kind, onChange: (event) => setSubcategory(event.target.value), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: kind ? `\u5168\u90E8${kind}` : "\u5148\u9009\u62E9\u4E3B\u7C7B\u522B" }),
                      subcategories.map((category) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: category.key, children: category.label }, category.key))
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-filter-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5730\u533A" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: regionFilter, onChange: (event) => setRegionFilter(event.target.value), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u5730\u533A" }),
                      regionOptions.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: name, children: name }, name))
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-filter-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4EF7\u683C\u671F" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: periodFilter, onChange: (event) => setPeriodFilter(event.target.value), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u4EF7\u683C\u671F" }),
                      periodOptions.map((name) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: name, children: name }, name))
                    ] })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-filter-check", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { type: "checkbox", checked: specOnly, onChange: (event) => setSpecOnly(event.target.checked) }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u4EC5\u770B\u5DF2\u586B\u89C4\u683C" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-filter-actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: activeFilterCount ? `\u5DF2\u542F\u7528 ${activeFilterCount} \u9879` : "\u672A\u542F\u7528\u7B5B\u9009" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gcl-filter-reset", disabled: !activeFilterCount, onClick: resetFilters, children: "\u91CD\u7F6E" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "gcl-filter-done", onClick: () => setFilterOpen(false), children: "\u5B8C\u6210" })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-count", children: [
              "\u663E\u793A ",
              rows.length,
              " / ",
              indexedFilterActive ? rows.length : page.total
            ] }),
            resource && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconInfoOutlineRegular, { size: 13 }), onClick: () => setDetailOpen(true), children: "\u67E5\u770B\u8BE6\u60C5" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-table-wrap", children: [
            (phase === "loading" || indexedFilterActive && !indexReady) && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 10 }),
            phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u5DE5\u6599\u673A\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error" }),
            phase === "ready" && (!indexedFilterActive || indexReady) && rows.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6CA1\u6709\u5339\u914D\u7684\u5DE5\u6599\u673A", copy: "\u6362\u4E00\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u8C03\u6574\u7B5B\u9009\u6761\u4EF6\u3002" }),
            phase === "ready" && (!indexedFilterActive || indexReady) && rows.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-table resource-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("caption", { className: "gcl-sr", children: subcategory ? `${resourceCategoryLabel(subcategory)}\uFF0C\u5171 ${rows.length} \u6761` : `\u5DE5\u6599\u673A\uFF0C\u5171 ${page.total} \u6761` }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 106 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u7F16\u7801", active: sortKey === "code", dir: sortDir, onSort: () => {
                  setSortKey("code");
                  setSortDir(sortKey === "code" && sortDir === "asc" ? "desc" : "asc");
                } }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 168 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u540D\u79F0", active: sortKey === "title", dir: sortDir, onSort: () => {
                  setSortKey("title");
                  setSortDir(sortKey === "title" && sortDir === "asc" ? "desc" : "asc");
                } }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u89C4\u683C" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 64 }, children: "\u7C7B\u522B" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 54 }, children: "\u5355\u4F4D" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", style: { width: 92 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u6838\u7B97\u4EF7", active: sortKey === "price", dir: sortDir, numeric: true, onSort: () => {
                  setSortKey("price");
                  setSortDir(sortKey === "price" && sortDir === "asc" ? "desc" : "asc");
                } }) }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 82 }, children: "\u5730\u533A" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 76 }, children: "\u4EF7\u683C\u671F" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 126 }, children: "\u7EC6\u5206\u5206\u7C7B" })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: rows.map((row) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "tr",
                {
                  className: `is-clickable${selectedId === row.id ? " is-active" : ""}`,
                  tabIndex: 0,
                  "aria-label": `\u67E5\u770B\u5DE5\u6599\u673A ${row.code} ${row.title}`,
                  onClick: () => openResource(row),
                  onKeyDown: (event) => activateRow(event, () => openResource(row)),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", children: row.code }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-title-cell", title: row.title, children: row.title }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: row.spec || "\u672A\u586B\u5199\u89C4\u683C", children: row.spec || "-" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: `gcl-tag${row.kind === "\u4EBA\u5DE5" || row.kind === "\u6750\u6599" || row.kind === "\u673A\u68B0" ? "" : " neutral"}`, children: row.kind || "\u672A\u5206\u7C7B" }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.unit || "-" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(effectivePrice(row)) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.region || "\u672A\u6807\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: row.priceDate || "\u672A\u6807\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: row.categoryPath || "\u672A\u5206\u7C7B", children: resourceCategoryLeaf(row.categoryPath) })
                  ]
                },
                row.id
              )) })
            ] }),
            phase === "ready" && page.hasMore && !indexedFilterActive && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-load-more", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void loadMore(), children: "\u52A0\u8F7D\u66F4\u591A\u5DE5\u6599\u673A" }) })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-detail", "aria-label": "\u5DE5\u6599\u673A\u8BE6\u60C5", hidden: !detailOpen, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gcl-icon-button", type: "button", "aria-label": "\u5173\u95ED\u8BE6\u60C5", onClick: () => setDetailOpen(false), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCloseOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u4EF7\u683C\u6863\u6848" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
            resource && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }), onClick: () => setEditing((value) => !value), children: editing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u8D44\u6599" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-scroll", children: [
            detailPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 8 }),
            detailPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u5DE5\u6599\u673A\u8BE6\u60C5\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error" }),
            detailPhase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u9009\u62E9\u4E00\u6761\u5DE5\u6599\u673A", copy: "\u67E5\u770B\u6838\u7B97\u4EF7\u3001\u5404\u671F\u4EF7\u683C\u548C\u5F15\u7528\u5B83\u7684\u5B9A\u989D\u3002" }),
            detailPhase === "ready" && resource && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-body", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-kicker", children: [
                "RESOURCE / ",
                resource.gcode || resource.code
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { className: "gcl-detail-title", children: resource.title }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-meta-line", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tag", children: resource.kind }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-code", children: resource.code }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: resource.region || "\u5730\u533A\u672A\u6807" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: resource.priceDate || "\u671F\u6570\u672A\u6807" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-detail-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }), onClick: () => setEditing((value) => !value), children: editing ? "\u6536\u8D77\u7F16\u8F91" : "\u7F16\u8F91\u8D44\u6599" }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconTrashOutlineRegular, { size: 13 }), onClick: askDelete, children: "\u5220\u9664" })
              ] }),
              !editing ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-grid", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi is-wide", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u6838\u7B97\u53D6\u7528\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: currency(effectivePrice(resource)) }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-sub", children: [
                        "\u6BCF ",
                        resource.unit || "\u5355\u4F4D",
                        " / \u73B0\u884C\u4EF7\u4F18\u5148\uFF0C\u7F3A\u4EF7\u56DE\u9000\u57FA\u51C6\u4EF7"
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u73B0\u884C\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: money(resource.currentPrice) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u57FA\u51C6\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", children: money(resource.basePrice) })
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dl", { className: "gcl-facts", style: { marginTop: 10 }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u89C4\u683C" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: resource.spec || "\u672A\u586B\u5199" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u5206\u7C7B" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: resource.categoryPath, children: resource.categoryPath || "\u672A\u5206\u7C7B" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u4EF7\u683C\u53E3\u5F84" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: resource.priceType || "\u672A\u6807\u6CE8" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u6709\u6548\u671F" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: resource.validUntil || "\u672A\u6807\u6CE8" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u6765\u6E90" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: resource.source, children: resource.source || "\u672A\u8BB0\u5F55" })
                    ] })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u9762\u677F\u8C03\u4EF7" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-note", children: "\u5199\u5165\u4EF7\u683C\u4E8B\u5B9E\u4E0E\u8BC1\u636E\u5361" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u65B0\u4EF7\u683C\uFF08\u5143\uFF09" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: priceDraft.price, onChange: (event) => setPriceDraft({ ...priceDraft, price: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u4EF7\u683C\u671F" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", placeholder: "YYYY-MM", value: priceDraft.period, onChange: (event) => setPriceDraft({ ...priceDraft, period: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5730\u533A" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: priceDraft.region, onChange: (event) => setPriceDraft({ ...priceDraft, region: event.target.value }) })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u8BF4\u660E" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: priceDraft.note, onChange: (event) => setPriceDraft({ ...priceDraft, note: event.target.value }) })
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-actions", style: { marginTop: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", onClick: () => void savePrice(), disabled: saveBusy || !(numParse(priceDraft.price) > 0), children: saveBusy ? "\u5199\u5165\u4E2D" : "\u5199\u5165\u8C03\u4EF7" }) })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u5404\u671F\u4EF7\u683C" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-block-note", children: [
                      prices.length,
                      " \u6761"
                    ] })
                  ] }),
                  prices.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-block-note", children: "\u6682\u65E0\u4EF7\u683C\u5386\u53F2\uFF0C\u5F53\u524D\u4EF7\u683C\u6765\u81EA\u521D\u59CB\u5F55\u5165\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-mini-table", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u671F / \u5730\u533A" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u53E3\u5F84" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u4EF7\u683C" })
                    ] }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: [...prices].sort((a, b) => b.period.localeCompare(a.period)).map((fact) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: fact.period || "\u672A\u8BB0\u671F" }),
                        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-cell-sub", children: [
                          fact.region || "\u672A\u8BB0\u5730\u533A",
                          " / ",
                          fact.source || "\u672A\u8BB0\u6765\u6E90"
                        ] })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: fact.priceType || "\u5230\u573A\u4EF7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-num", children: money(fact.price) })
                    ] }, fact.id)) })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-block", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-block-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-block-title", children: "\u88AB\u5B9A\u989D\u5F15\u7528" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-block-note", children: [
                      usage.length,
                      " \u6761\u542B\u91CF\u884C"
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(UsageList, { rows: usage })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dl", { className: "gcl-facts", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u4F9B\u5E94\u5546" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: resource.supplier || "\u672A\u8BB0\u5F55" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u635F\u8017\u7387" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: resource.lossRate ? percent(resource.lossRate) : "\u65E0" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-fact", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: "\u5907\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { title: resource.note, children: resource.note || "\u65E0" })
                  ] })
                ] }) })
              ] }) : draft ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gcl-block", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form", children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-grid", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u540D\u79F0" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.title, onChange: (event) => setDraft({ ...draft, title: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u7C7B\u522B" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.kind, onChange: (event) => setDraft({ ...draft, kind: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5355\u4F4D" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.unit, onChange: (event) => setDraft({ ...draft, unit: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u89C4\u683C" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.spec, onChange: (event) => setDraft({ ...draft, spec: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u57FA\u51C6\u4EF7" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: resNum.basePrice, onChange: (event) => setResNum({ ...resNum, basePrice: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u73B0\u884C\u4EF7" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: resNum.currentPrice, onChange: (event) => setResNum({ ...resNum, currentPrice: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5730\u533A" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.region, onChange: (event) => setDraft({ ...draft, region: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u4EF7\u683C\u671F" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", placeholder: "YYYY-MM", value: draft.priceDate, onChange: (event) => setDraft({ ...draft, priceDate: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u4EF7\u683C\u53E3\u5F84" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.priceType, onChange: (event) => setDraft({ ...draft, priceType: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u635F\u8017\u7387" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", inputMode: "decimal", value: resNum.lossRate, onChange: (event) => setResNum({ ...resNum, lossRate: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5206\u7C7B\u8DEF\u5F84" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gcl-input", value: draft.categoryPath, onChange: (event) => setDraft({ ...draft, categoryPath: event.target.value }) })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gcl-field is-full", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-field-label", children: "\u5907\u6CE8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "gcl-textarea", value: draft.note, onChange: (event) => setDraft({ ...draft, note: event.target.value }) })
                  ] })
                ] }),
                error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-form-error", role: "alert", children: error }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-form-actions", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", onClick: () => void saveResource(), disabled: saveBusy, children: saveBusy ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58\u5DE5\u6599\u673A" }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => {
                    loadResourceDraft(resource);
                    setEditing(false);
                  }, disabled: saveBusy, children: "\u53D6\u6D88" })
                ] })
              ] }) }) : null
            ] })
          ] })
        ] }),
        notice && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-notice", role: "status", children: notice }),
        confirm && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ConfirmDialog, { request: confirm, onClose: () => setConfirm(null) })
      ]
    }
  );
}
function LogsWorkspace({ refreshKey }) {
  const [entries, setEntries] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [tool, setTool] = (0, import_react2.useState)("");
  const [transport, setTransport] = (0, import_react2.useState)("");
  const [error, setError] = (0, import_react2.useState)("");
  const [sortDir, setSortDir] = (0, import_react2.useState)("desc");
  const load = (0, import_react2.useCallback)(async () => {
    setPhase("loading");
    setError("");
    try {
      const params = new URLSearchParams({ limit: "300", tool, transport });
      const payload = await api(`/logs?${params}`);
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
  }, [load, refreshKey, tool]);
  const rows = (0, import_react2.useMemo)(() => {
    const sign = sortDir === "asc" ? 1 : -1;
    return [...entries].sort((a, b) => a.ts.localeCompare(b.ts) * sign);
  }, [entries, sortDir]);
  const failures = entries.filter((entry) => !entry.ok).length;
  const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-workspace", style: { gridTemplateColumns: "210px minmax(0, 1fr)" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gcl-rail", "aria-label": "\u65E5\u5FD7\u7B5B\u9009", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-section-title", children: "\u65E5\u5FD7\u7B5B\u9009" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-count", children: entries.length })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-scroll", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u6765\u6E90" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${transport === "" ? " is-active" : ""}`, type: "button", onClick: () => setTransport(""), children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: "00" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: "\u5168\u90E8\u6765\u6E90" }) })
        ] }),
        ["http", "mcp"].map((name, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { className: `gcl-rail-item gcl-context-item${transport === name ? " is-active" : ""}`, type: "button", onClick: () => setTransport(name), children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-index", children: String(index + 1).padStart(2, "0") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-copy", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-rail-title", children: name.toUpperCase() }) })
        ] }, name)),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-rail-group", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gcl-rail-caption", children: "\u672C\u6B21\u7A97\u53E3" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-label", children: "\u5931\u8D25\u8C03\u7528" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-kpi-value", style: { color: failures ? "var(--gcl-danger)" : void 0 }, children: failures }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-kpi-sub", children: [
              "\u5E73\u5747 ",
              average,
              " ms"
            ] })
          ] })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gcl-center", "aria-label": "\u8FD0\u7EF4\u65E5\u5FD7", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-center-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-crumbs", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u8FD0\u7EF4\u65E5\u5FD7" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11 }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: transport || "\u5168\u90E8\u6765\u6E90" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          import_dsh_client_ui_primitives3.Input,
          {
            className: "gcl-searchbox gcl-toolbar-search",
            "aria-label": "\u6309\u5DE5\u5177\u8FC7\u6EE4\u65E5\u5FD7",
            placeholder: "\u6309\u5DE5\u5177\u8FC7\u6EE4\uFF0C\u5982 cost_project \u6216 GET /api/projects",
            value: tool,
            onChange: (event) => setTool(event.target.value),
            icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-spacer" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-count", children: [
          entries.length,
          " \u6761 / \u5931\u8D25 ",
          failures
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 13 }), onClick: () => void load(), children: "\u5237\u65B0" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-table-wrap", children: [
        phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 12 }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u65E5\u5FD7\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void load(), children: "\u91CD\u8BD5" }) }),
        phase === "ready" && rows.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55", copy: "\u6267\u884C\u9020\u4EF7\u5DE5\u5177\u6216\u9762\u677F\u64CD\u4F5C\u540E\uFF0C\u518D\u56DE\u5230\u8FD9\u91CC\u67E5\u770B\u3002" }),
        phase === "ready" && rows.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gcl-table log-table", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("caption", { className: "gcl-sr", children: "\u9020\u4EF7\u5E93\u8FD0\u7EF4\u65E5\u5FD7" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 64 }, children: "\u72B6\u6001" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 138 }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SortHead, { label: "\u65F6\u95F4", active: true, dir: sortDir, onSort: () => setSortDir(sortDir === "asc" ? "desc" : "asc") }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 74 }, children: "\u6765\u6E90" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u5DE5\u5177 / \u52A8\u4F5C" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { className: "gcl-num", style: { width: 80 }, children: "\u8017\u65F6" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 180 }, children: "\u9519\u8BEF" })
          ] }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: rows.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: `gcl-tag ${entry.ok ? "ok" : "warn"}`, title: entry.ok ? "\u6210\u529F" : "\u5931\u8D25", children: entry.ok ? "\u6210\u529F" : "\u5931\u8D25" }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gcl-code", children: entry.ts.slice(0, 19).replace("T", " ") }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: entry.transport?.toUpperCase() || "-" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-title-cell", children: entry.tool }),
              entry.action && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-cell-sub", children: entry.action })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { className: "gcl-num", children: [
              entry.durMs,
              " ms"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: entry.err, children: entry.err || "-" })
          ] }, `${entry.ts}:${entry.tool}:${index}`)) })
        ] })
      ] })
    ] })
  ] });
}
function RailIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDatabaseOutlineRegular, { size: 18 });
}
function CostLaunch() {
  const launched = (0, import_react2.useRef)(false);
  (0, import_react2.useEffect)(() => {
    if (launched.current) return;
    launched.current = true;
    startCostConversation();
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: ROOT_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-launch", "aria-label": "\u6B63\u5728\u6253\u5F00\u9020\u4EF7\u65B0\u4F1A\u8BDD" })
  ] });
}
function CostPanel(props) {
  const [tab, setTab] = (0, import_react2.useState)("projects");
  const [refreshKey, setRefreshKey] = (0, import_react2.useState)(0);
  const [stats, setStats] = (0, import_react2.useState)({ projects: 0, quotas: 0, resources: 0 });
  const [loadingStats, setLoadingStats] = (0, import_react2.useState)(true);
  const [overviewError, setOverviewError] = (0, import_react2.useState)("");
  const loadStats = (0, import_react2.useCallback)(async () => {
    setLoadingStats(true);
    setOverviewError("");
    const results = await Promise.allSettled([
      api("/projects"),
      api("/quotas?keyword=&offset=0"),
      api("/resources?keyword=&offset=0")
    ]);
    const failures = [];
    setStats({
      projects: results[0].status === "fulfilled" ? results[0].value.projects.length : 0,
      quotas: results[1].status === "fulfilled" ? results[1].value.quotas.total : 0,
      resources: results[2].status === "fulfilled" ? results[2].value.resources.total : 0
    });
    results.forEach((result, index) => {
      if (result.status === "rejected") failures.push(["\u9879\u76EE", "\u5B9A\u989D", "\u5DE5\u6599\u673A"][index]);
    });
    if (failures.length) setOverviewError(`${failures.join("\u3001")}\u7EDF\u8BA1\u8BFB\u53D6\u5931\u8D25`);
    setLoadingStats(false);
  }, []);
  (0, import_react2.useEffect)(() => {
    void loadStats();
  }, [loadStats, refreshKey]);
  const refresh = () => {
    setRefreshKey((value) => value + 1);
  };
  const dataChanged = () => {
    void loadStats();
  };
  const onTabKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TAB_META.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TAB_META.length) % TAB_META.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TAB_META.length - 1;
    else return;
    event.preventDefault();
    const next = TAB_META[nextIndex];
    setTab(next.key);
    requestAnimationFrame(() => {
      document.querySelector(`[data-gcl-tab="${next.key}"]`)?.focus();
    });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: ROOT_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "gcl-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-brand", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-mark", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDatabaseOutlineRegular, { size: 19 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-brand-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-title", children: "\u9020\u4EF7\u6570\u636E\u5E93" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gcl-live", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCheckCircleOutlineRegular, { size: 12 }),
            "\u672C\u5730\u6570\u636E \xB7 \u5373\u65F6\u5165\u8D26"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("nav", { className: "gcl-nav", "aria-label": "\u9020\u4EF7\u6570\u636E\u5E93\u529F\u80FD", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gcl-tabs", role: "tablist", children: TAB_META.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
        "button",
        {
          type: "button",
          role: "tab",
          "data-gcl-tab": item.key,
          tabIndex: tab === item.key ? 0 : -1,
          "aria-selected": tab === item.key,
          className: "gcl-tab",
          title: item.hint,
          onClick: () => setTab(item.key),
          onKeyDown: (event) => onTabKeyDown(event, index),
          children: [
            TAB_ICONS[item.key],
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: item.label }),
            item.key !== "logs" && item.key !== "artifacts" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-tab-count", children: stats[item.key] })
          ]
        },
        item.key
      )) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gcl-header-actions", children: [
        overviewError && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gcl-header-error", role: "alert", title: overviewError, children: overviewError }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          import_dsh_client_ui_primitives3.Button,
          {
            size: "sm",
            variant: "outline",
            icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 13, className: loadingStats ? "gcl-spin" : void 0 }),
            disabled: loadingStats,
            onClick: refresh,
            children: "\u5237\u65B0"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("main", { className: "gcl-content", children: [
      tab === "projects" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ProjectsWorkspace, { refreshKey, onChanged: dataChanged }),
      tab === "quotas" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(QuotasWorkspace, { refreshKey, onChanged: dataChanged }),
      tab === "resources" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ResourcesWorkspace, { refreshKey, onChanged: dataChanged }),
      tab === "artifacts" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        ArtifactsView,
        {
          sessionId: props?.sessionId,
          refreshKey,
          onPreview: (path) => previewArtifactInSidebar(props?.sessionId, path)
        }
      ),
      tab === "logs" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(LogsWorkspace, { refreshKey })
    ] })
  ] });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, CostLaunch));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 40, label: "\u9020\u4EF7" }, RailIcon)
  );
  gateCtx = ctx;
  ctx.slots.inject(
    "conversation.session.header.actions",
    () => ctx.slots.register({ name: "conversation.session.header.actions", id: "cost-db-gate", order: 900 }, CostTabGate)
  );
}
var gateCtx = null;
var disposeDbTab = null;
function previewArtifactInSidebar(sessionId, path) {
  if (!sessionId || gateCtx === null) return;
  try {
    const right = gateCtx.get?.("sidebarRight") ?? gateCtx.sidebarRight;
    right?.openResource(sessionFileAddress(sessionId, path));
  } catch (error) {
    console.warn("[gaea-cost] open artifact preview failed:", error);
  }
}
function startCostConversation() {
  const workspace = gateCtx?.get?.("uiWorkspace");
  if (typeof workspace?.startSession !== "function") return false;
  try {
    const items = workspace.workspaces?.list?.getSnapshot?.()?.items || [];
    let assignments = {};
    try {
      const raw = JSON.parse(localStorage.getItem("gaea.board-workspaces.v1") || "{}");
      assignments = raw?.assignments && typeof raw.assignments === "object" ? raw.assignments : {};
    } catch {
      assignments = {};
    }
    const preferred = items.find((row) => Array.isArray(assignments[row.workspaceId]) && assignments[row.workspaceId].includes("\u9020\u4EF7")) || items.find((row) => /造价|成本/.test(`${row.title || ""} ${row.path || ""}`)) || items[0];
    workspace.startSession(preferred?.workspaceId, { agentPreset: "cost" });
    return true;
  } catch (error) {
    console.warn("[gaea-cost] start cost conversation failed:", error);
    return false;
  }
}
function syncCostDbTab(visible) {
  if (gateCtx === null) return;
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: "conversation.view", id: "cost-db", order: 35, label: () => "\u9020\u4EF7\u6570\u636E\u5E93" },
      CostPanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function CostTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== void 0 ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  });
  (0, import_react2.useEffect)(() => {
    syncCostDbTab(preset === "cost");
  }, [preset, sessionId]);
  return null;
}
var inject = ["slots", "uiWorkspace"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_COST_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
