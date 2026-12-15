window.__ModuleLoader__.load({ id: 'gaea-proposal', factory: (require) => {
  (window).__GAEA_PROPOSAL__ = ((window).__GAEA_PROPOSAL__ || 0) + 1;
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

// plugins/gaea-proposal/client/index.tsx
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

// plugins/gaea-proposal/client/index.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
var PANEL_ID = "gaea-proposal";
var API = "/gaea/papi";
var SEARCH_PAGE = 30;
var TAB_META = [
  { key: "archive", label: "\u65B9\u6848\u6E05\u5355", hint: "\u65B9\u6848\u3001\u6807\u9898\u6811\u4E0E\u6B63\u6587", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconListPenOutlineRegular, { size: 16 }) },
  { key: "search", label: "\u5185\u5BB9\u68C0\u7D22", hint: "\u5168\u6587\u547D\u4E2D\u4E0E\u7AE0\u8282\u5B9A\u4F4D", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 16 }) },
  { key: "artifacts", label: "\u4EA7\u7269", hint: "\u672C\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684\u4EA7\u51FA\u6587\u4EF6", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDeliverDocRegular, { size: 16 }) },
  { key: "index", label: "\u7D22\u5F15\u65E5\u5FD7", hint: "\u7D22\u5F15\u5065\u5EB7\u4E0E\u8C03\u7528\u8FFD\u8E2A", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconDataOutlineRegular, { size: 16 }) }
];
var ROOT_CSS = `
.gpl-root {
  --gpl-accent: var(--dsw-alias-state-business-primary);
  --gpl-accent-soft: color-mix(in srgb, var(--gpl-accent) 10%, transparent);
  --gpl-accent-mid: color-mix(in srgb, var(--gpl-accent) 18%, transparent);
  --gpl-line: var(--dsw-alias-border-l2);
  --gpl-line-strong: var(--dsw-alias-border-l4);
  --gpl-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, var(--dsw-alias-bg-base));
  --gpl-panel-2: var(--dsw-alias-bg-layer-2);
  --gpl-muted: var(--dsw-alias-label-tertiary);
  --gpl-secondary: var(--dsw-alias-label-secondary);
  --gpl-text: var(--dsw-alias-label-primary);
  --gpl-danger: var(--dsw-alias-state-error-primary);
  --gpl-warn: var(--dsw-alias-state-warn-primary);
  --gpl-info: var(--dsw-alias-state-business-primary);
  --gpl-ok: var(--dsw-alias-state-success-primary);
  --gpl-tint-cool: color-mix(in srgb, var(--gpl-info) 7%, var(--dsw-alias-bg-base));
  --gpl-tint-mint: color-mix(in srgb, var(--gpl-ok) 6%, var(--dsw-alias-bg-base));
  --gpl-tint-warm: color-mix(in srgb, var(--gpl-warn) 6%, var(--dsw-alias-bg-base));
  --gpl-tint-accent: color-mix(in srgb, var(--gpl-accent) 6%, var(--dsw-alias-bg-base));
  --gpl-card: color-mix(in srgb, var(--gpl-panel-2) 44%, var(--dsw-alias-bg-base));
  --gpl-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 12.5px;
  container-type: inline-size;
  container-name: gaea-proposal;
}
.gpl-launch { width: 100%; height: 100%; background: var(--dsw-alias-bg-base); }
.gpl-root *, .gpl-root *::before, .gpl-root *::after { box-sizing: border-box; }
.gpl-root button, .gpl-root input, .gpl-root select, .gpl-root textarea { font: inherit; }
.gpl-root button, .gpl-root a, .gpl-root [tabindex] { touch-action: manipulation; }
.gpl-root :is(button, input, select, textarea, a, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gpl-accent));
  outline-offset: 2px;
}
.gpl-root ::selection { background: color-mix(in srgb, var(--gpl-accent) 28%, transparent); }
.gpl-sr {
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
.gpl-header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 50px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gpl-line);
  background:
    radial-gradient(circle at 18% -80%, color-mix(in srgb, var(--gpl-accent) 15%, transparent), transparent 46%),
    linear-gradient(180deg, color-mix(in srgb, var(--gpl-panel-2) 48%, transparent), transparent);
}
.gpl-brand { display: flex; min-width: 0; align-items: center; gap: 9px; }
.gpl-brand-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gpl-accent) 38%, var(--gpl-line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--gpl-accent-soft) 72%, var(--gpl-panel));
  color: var(--gpl-accent);
}
.gpl-brand-copy { min-width: 0; display: flex; align-items: center; gap: 9px; }
.gpl-title { font-size: 15px; font-weight: 680; line-height: 1.2; letter-spacing: -.015em; white-space: nowrap; }
.gpl-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 9px;
  border-left: .5px solid var(--gpl-line);
  color: var(--gpl-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gpl-live svg { color: var(--gpl-ok); }
.gpl-tabs { display: flex; min-width: 0; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.gpl-tabs::-webkit-scrollbar { display: none; }
.gpl-tab {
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
  color: var(--gpl-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.gpl-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-tab[aria-selected="true"] { background: var(--gpl-accent-soft); color: var(--gpl-text); font-weight: 600; }
.gpl-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  right: 9px;
  bottom: 0;
  left: 9px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--gpl-accent);
}
.gpl-tab-count {
  min-width: 18px;
  height: 17px;
  display: inline-grid;
  place-items: center;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--gpl-text) 6%, transparent);
  color: var(--gpl-muted);
  font-family: var(--gpl-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
}
.gpl-header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.gpl-header-error {
  max-width: 180px;
  overflow: hidden;
  color: var(--gpl-warn);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gpl-content { min-height: 0; flex: 1 1 auto; position: relative; }
.gpl-workspace {
  position: relative;
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: 264px minmax(270px, 32%) minmax(0, 1fr);
  overflow: hidden;
}
.gpl-rail, .gpl-outline, .gpl-reader-pane { min-width: 0; min-height: 0; }
.gpl-rail {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gpl-line);
  background: linear-gradient(180deg, var(--gpl-tint-cool), color-mix(in srgb, var(--gpl-panel) 74%, var(--dsw-alias-bg-base)));
}
.gpl-outline {
  display: flex;
  flex-direction: column;
  border-right: .5px solid var(--gpl-line);
  background: linear-gradient(180deg, color-mix(in srgb, var(--gpl-tint-cool) 42%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base) 190px);
}
.gpl-reader-pane {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, var(--gpl-tint-warm), color-mix(in srgb, var(--gpl-panel) 70%, var(--dsw-alias-bg-base)) 230px);
}
.gpl-pane-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border-bottom: .5px solid var(--gpl-line);
}
.gpl-rail .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-mint) 74%, var(--gpl-panel-2)); }
.gpl-outline .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-cool) 66%, var(--gpl-panel)); }
.gpl-reader-pane .gpl-pane-head { background: color-mix(in srgb, var(--gpl-tint-warm) 70%, var(--gpl-panel)); }
.gpl-pane-title {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  font-size: 12px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gpl-count { color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9.5px; font-variant-numeric: tabular-nums; }
.gpl-tools { padding: 7px 8px; border-bottom: .5px solid var(--gpl-line); }
.gpl-tool-row { display: flex; align-items: center; gap: 6px; }
.gpl-tool-row + .gpl-tool-row { margin-top: 6px; }
.gpl-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  padding: 0 8px;
  font-size: 11px;
}
.gpl-input::placeholder { color: var(--gpl-muted); }
.gpl-select {
  height: 30px;
  min-width: 0;
  padding: 0 24px 0 8px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 10.5px;
}
.gpl-rail-scroll, .gpl-outline-scroll, .gpl-reader-scroll {
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
.gpl-rail-scroll { padding: 5px 6px 14px; }
.gpl-outline-scroll { padding: 5px 0 16px; }
.gpl-reader-scroll { overflow: auto; }
.gpl-proposal {
  display: flex;
  align-items: stretch;
  border: .5px solid color-mix(in srgb, var(--gpl-line) 72%, transparent);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gpl-card) 76%, transparent);
  overflow: hidden;
}
.gpl-proposal + .gpl-proposal { margin-top: 4px; }
.gpl-proposal:nth-child(odd) { background: color-mix(in srgb, var(--gpl-tint-cool) 44%, transparent); }
.gpl-proposal:nth-child(even) { background: color-mix(in srgb, var(--gpl-tint-mint) 42%, transparent); }
.gpl-proposal:hover { background: var(--dsw-alias-interactive-bg-hover); }
.gpl-proposal.is-active {
  border-color: color-mix(in srgb, var(--gpl-accent) 30%, var(--gpl-line));
  background: var(--gpl-accent-soft);
  box-shadow: inset 2px 0 0 var(--gpl-accent);
}
.gpl-proposal-main {
  min-width: 0;
  flex: 1 1 auto;
  display: block;
  padding: 9px 8px 9px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-proposal-title {
  display: -webkit-box;
  overflow: hidden;
  color: var(--gpl-text);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.48;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gpl-proposal-summary {
  display: -webkit-box;
  margin-top: 3px;
  overflow: hidden;
  color: var(--gpl-secondary);
  font-size: 10px;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.gpl-proposal-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 7px;
  margin-top: 5px;
  color: var(--gpl-muted);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.gpl-status {
  display: inline-flex;
  height: 17px;
  align-items: center;
  padding: 0 5px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--gpl-ok) 12%, transparent);
  color: var(--gpl-ok);
  font-size: 9px;
}
.gpl-status.is-pending { background: color-mix(in srgb, var(--gpl-warn) 13%, transparent); color: var(--gpl-warn); }
.gpl-proposal-actions {
  width: 28px;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding-right: 3px;
  opacity: 0;
  transition: opacity 150ms ease;
}
.gpl-proposal:hover .gpl-proposal-actions,
.gpl-proposal:focus-within .gpl-proposal-actions { opacity: 1; }
.gpl-icon {
  width: 26px;
  height: 26px;
  flex: none;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gpl-muted);
  cursor: pointer;
}
.gpl-icon:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-icon.is-danger:hover { background: color-mix(in srgb, var(--gpl-danger) 10%, transparent); color: var(--gpl-danger); }
.gpl-crumbs {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  color: var(--gpl-muted);
  font-size: 10px;
  white-space: nowrap;
}
.gpl-crumbs > span { overflow: hidden; text-overflow: ellipsis; }
.gpl-crumbs > span:last-child { color: var(--gpl-text); }
.gpl-tree { list-style: none; margin: 0; padding: 2px 0; }
.gpl-node {
  display: flex;
  min-height: 30px;
  align-items: center;
  gap: 1px;
  padding-right: 9px;
  color: var(--gpl-text);
}
.gpl-node:hover { background: var(--gpl-accent-soft); }
.gpl-node.is-active { background: var(--gpl-accent-soft); color: var(--gpl-accent); box-shadow: inset 2px 0 0 var(--gpl-accent); }
.gpl-node.is-l1 { margin-top: 3px; font-weight: 600; }
.gpl-node-label {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 5px;
  align-self: stretch;
  padding: 4px 4px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-node.is-active .gpl-node-label { font-weight: 650; }
.gpl-node-title { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; }
.gpl-node-chars { flex: none; color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 8.5px; font-variant-numeric: tabular-nums; }
.gpl-caret { width: 22px; height: 26px; }
.gpl-node-indent { flex: none; }
.gpl-mark {
  padding: 0 1px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--gpl-accent) 20%, transparent);
  color: var(--gpl-text);
  font-weight: 650;
}
.gpl-reader-head {
  min-height: 42px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: .5px solid var(--gpl-line);
  background: color-mix(in srgb, var(--gpl-tint-warm) 70%, var(--gpl-panel));
}
.gpl-reader-head .gpl-crumbs { flex: 1 1 auto; }
.gpl-article { padding: 20px clamp(18px, 3.2vw, 42px) 34px; }
.gpl-reader-title {
  margin: 10px 0 7px;
  color: var(--gpl-text);
  font-size: clamp(20px, 2.2vw, 27px);
  font-weight: 680;
  line-height: 1.32;
  letter-spacing: -.025em;
  text-wrap: balance;
}
.gpl-reader-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 11px;
  color: var(--gpl-muted);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.gpl-chip-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 12px; }
.gpl-chip {
  max-width: 100%;
  height: 27px;
  overflow: hidden;
  padding: 0 9px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--gpl-card);
  color: var(--gpl-secondary);
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gpl-chip:hover { border-color: color-mix(in srgb, var(--gpl-accent) 36%, var(--gpl-line)); color: var(--gpl-accent); }
.gpl-body {
  margin-top: 18px;
  color: var(--gpl-text);
  font-size: 13.5px;
  line-height: 1.9;
}
.gpl-body p { margin: 0 0 13px; white-space: pre-wrap; }
.gpl-body strong { color: var(--gpl-text); font-weight: 680; }
.gpl-body h2, .gpl-body h3, .gpl-body h4 {
  margin: 22px 0 9px;
  color: var(--gpl-text);
  font-weight: 680;
  line-height: 1.45;
}
.gpl-body h2 { font-size: 17px; }
.gpl-body h3 { font-size: 15px; }
.gpl-body h4 { font-size: 13.5px; }
.gpl-body ul, .gpl-body ol { margin: 0 0 14px; padding-left: 22px; }
.gpl-body li + li { margin-top: 5px; }
.gpl-table-wrap { margin: 14px 0 18px; overflow-x: auto; border: .5px solid var(--gpl-line); border-radius: 9px; }
.gpl-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 11px; }
.gpl-table th {
  padding: 7px 8px;
  border-bottom: .5px solid var(--gpl-line-strong);
  background: color-mix(in srgb, var(--gpl-tint-cool) 70%, var(--gpl-panel-2));
  color: var(--gpl-muted);
  font-weight: 600;
  text-align: left;
}
.gpl-table td { padding: 7px 8px; border-bottom: .5px solid var(--gpl-line); color: var(--gpl-secondary); vertical-align: top; }
.gpl-table tr:last-child td { border-bottom: 0; }
.gpl-asset {
  margin: 16px 0;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  overflow: hidden;
  background: var(--gpl-card);
}
.gpl-asset img { display: block; width: 100%; max-height: 720px; object-fit: contain; background: var(--dsw-alias-bg-base); }
.gpl-asset-state { padding: 26px 14px; color: var(--gpl-muted); font-size: 11px; text-align: center; }
.gpl-reader-foot {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: 28px;
  padding-top: 13px;
  border-top: .5px solid var(--gpl-line);
}
.gpl-foot-button {
  max-width: 48%;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--gpl-secondary);
  font-size: 10.5px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.gpl-foot-button:last-child { text-align: right; }
.gpl-foot-button:hover { color: var(--gpl-accent); }
.gpl-foot-button:disabled { color: var(--gpl-muted); cursor: default; opacity: .5; }
.gpl-twin-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: .5px dashed var(--gpl-line);
}
.gpl-twin-label { color: var(--gpl-muted); font-size: 10px; }
.gpl-state {
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 34px 20px;
  color: var(--gpl-secondary);
  text-align: center;
}
.gpl-state-icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: var(--gpl-accent-soft);
  color: var(--gpl-accent);
}
.gpl-state-title { color: var(--gpl-text); font-size: 13px; font-weight: 650; }
.gpl-state-copy { max-width: 420px; font-size: 11px; line-height: 1.7; }
.gpl-skeleton { padding: 10px; }
.gpl-skeleton-row {
  height: 34px;
  margin-bottom: 5px;
  border-radius: 7px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--gpl-text) 5%, transparent), color-mix(in srgb, var(--gpl-text) 10%, transparent), color-mix(in srgb, var(--gpl-text) 5%, transparent));
  background-size: 220% 100%;
  animation: gpl-shimmer 1.25s ease-in-out infinite;
}
.gpl-spin { animation: gpl-spin .9s linear infinite; }
@keyframes gpl-shimmer { to { background-position: -120% 0; } }
@keyframes gpl-spin { to { transform: rotate(360deg); } }
.gpl-mobile-tabs { display: none; align-items: center; gap: 3px; padding: 6px 10px; border-bottom: .5px solid var(--gpl-line); background: var(--gpl-panel); }
.gpl-mobile-tab {
  height: 28px;
  padding: 0 10px;
  border: .5px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--gpl-muted);
  font-size: 10.5px;
  cursor: pointer;
}
.gpl-mobile-tab[aria-selected="true"] { border-color: color-mix(in srgb, var(--gpl-accent) 28%, var(--gpl-line)); background: var(--gpl-accent-soft); color: var(--gpl-accent); font-weight: 600; }
.gpl-search-page { height: 100%; display: flex; flex-direction: column; min-height: 0; background: var(--dsw-alias-bg-base); }
.gpl-search-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border-bottom: .5px solid var(--gpl-line);
  background: color-mix(in srgb, var(--gpl-tint-cool) 52%, var(--gpl-panel));
}
.gpl-search-input { flex: 1 1 320px; min-width: 220px; }
.gpl-search-status {
  min-height: 34px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 12px;
  padding: 7px 14px;
  border-bottom: .5px solid var(--gpl-line);
  color: var(--gpl-muted);
  font-size: 10.5px;
}
.gpl-search-status strong { color: var(--gpl-text); font-family: var(--gpl-mono); }
.gpl-search-body { min-height: 0; flex: 1 1 auto; display: grid; grid-template-columns: 214px minmax(0, 1fr); overflow: hidden; }
.gpl-filters { min-height: 0; overflow-y: auto; border-right: .5px solid var(--gpl-line); background: color-mix(in srgb, var(--gpl-tint-mint) 44%, var(--gpl-panel)); }
.gpl-filter-section { padding: 8px 9px 10px; border-bottom: .5px solid var(--gpl-line); }
.gpl-filter-title { margin: 0 0 6px; color: var(--gpl-muted); font-size: 9.5px; font-weight: 650; letter-spacing: .03em; }
.gpl-filter-field { display: grid; gap: 4px; margin-top: 6px; }
.gpl-filter-field > span { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-filter-field select {
  width: 100%;
  height: 29px;
  min-width: 0;
  padding: 0 6px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-text);
  font-size: 10px;
}
.gpl-facet {
  width: 100%;
  min-height: 28px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gpl-secondary);
  text-align: left;
  cursor: pointer;
}
.gpl-facet:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
.gpl-facet-label { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px; }
.gpl-facet-count { flex: none; color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9px; }
.gpl-results { min-height: 0; overflow-y: auto; border-right: 0; }
.gpl-result {
  width: 100%;
  display: block;
  padding: 11px 14px;
  border: 0;
  border-bottom: .5px solid var(--gpl-line);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gpl-result:nth-child(odd) { background: color-mix(in srgb, var(--gpl-info) 2.4%, transparent); }
.gpl-result:nth-child(even) { background: color-mix(in srgb, var(--gpl-ok) 2.4%, transparent); }
.gpl-result:hover { background: var(--gpl-accent-soft); box-shadow: inset 2px 0 0 var(--gpl-accent); }
.gpl-result-proposal { overflow: hidden; color: var(--gpl-muted); font-size: 9.5px; text-overflow: ellipsis; white-space: nowrap; }
.gpl-result-title { margin-top: 3px; color: var(--gpl-text); font-size: 12.5px; font-weight: 650; line-height: 1.45; }
.gpl-result-path { margin-top: 2px; color: var(--gpl-muted); font-size: 10px; line-height: 1.5; }
.gpl-result-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 5px; color: var(--gpl-muted); font-size: 9.5px; }
.gpl-snippet {
  display: -webkit-box;
  margin-top: 7px;
  overflow: hidden;
  color: var(--gpl-secondary);
  font-size: 11.5px;
  line-height: 1.7;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}
.gpl-snippet .gpl-mark { background: color-mix(in srgb, var(--gpl-accent) 24%, transparent); }
.gpl-load-more { display: flex; justify-content: center; padding: 14px; }
.gpl-index-page { height: 100%; min-height: 0; overflow-y: auto; padding: 14px; background: var(--dsw-alias-bg-base); }
.gpl-index-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.gpl-metric {
  min-height: 82px;
  padding: 11px 12px;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gpl-tint-cool) 50%, var(--gpl-card));
}
.gpl-metric:nth-child(2) { background: color-mix(in srgb, var(--gpl-tint-mint) 48%, var(--gpl-card)); }
.gpl-metric:nth-child(3) { background: color-mix(in srgb, var(--gpl-tint-warm) 46%, var(--gpl-card)); }
.gpl-metric:nth-child(4) { background: color-mix(in srgb, var(--gpl-tint-accent) 44%, var(--gpl-card)); }
.gpl-metric-label { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-metric-value {
  margin-top: 8px;
  color: var(--gpl-text);
  font-family: var(--gpl-mono);
  font-size: 23px;
  font-weight: 620;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.045em;
}
.gpl-metric-sub { margin-top: 3px; color: var(--gpl-muted); font-size: 9px; }
.gpl-panel-block {
  margin-top: 9px;
  padding: 12px;
  border: .5px solid var(--gpl-line);
  border-radius: 10px;
  background: var(--gpl-card);
}
.gpl-block-head { display: flex; align-items: center; gap: 7px; margin-bottom: 9px; }
.gpl-block-title { min-width: 0; flex: 1 1 auto; color: var(--gpl-text); font-size: 12px; font-weight: 650; }
.gpl-issue-list { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.gpl-issue {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: var(--gpl-warn);
  font-size: 10.5px;
  line-height: 1.5;
}
.gpl-issue.is-ok { color: var(--gpl-ok); }
.gpl-log-tools { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 9px; }
.gpl-table-wrap { min-height: 0; overflow-x: auto; border: .5px solid var(--gpl-line); border-radius: 9px; background: var(--dsw-alias-bg-base); }
.gpl-log-table { width: 100%; min-width: 760px; border-collapse: separate; border-spacing: 0; font-size: 10.5px; }
.gpl-log-table th {
  position: sticky;
  z-index: 2;
  top: 0;
  height: 31px;
  padding: 5px 8px;
  border-bottom: .5px solid var(--gpl-line-strong);
  background: color-mix(in srgb, var(--gpl-tint-cool) 72%, var(--gpl-panel-2));
  color: var(--gpl-muted);
  font-size: 9px;
  font-weight: 550;
  text-align: left;
  white-space: nowrap;
}
.gpl-log-table td { height: 34px; padding: 6px 8px; border-bottom: .5px solid var(--gpl-line); color: var(--gpl-secondary); }
.gpl-log-table tr:nth-child(odd) { background: color-mix(in srgb, var(--gpl-info) 2.2%, transparent); }
.gpl-log-table tr:nth-child(even) { background: color-mix(in srgb, var(--gpl-ok) 2.2%, transparent); }
.gpl-log-table tr:hover { background: var(--gpl-accent-soft); }
.gpl-tag { display: inline-flex; min-height: 18px; align-items: center; padding: 0 5px; border-radius: 4px; background: var(--gpl-accent-soft); color: var(--gpl-accent); font-size: 9px; }
.gpl-tag.is-ok { background: color-mix(in srgb, var(--gpl-ok) 12%, transparent); color: var(--gpl-ok); }
.gpl-tag.is-warn { background: color-mix(in srgb, var(--gpl-warn) 12%, transparent); color: var(--gpl-warn); }
.gpl-code { color: var(--gpl-muted); font-family: var(--gpl-mono); font-size: 9px; }
.gpl-empty-inline { padding: 30px 16px; color: var(--gpl-muted); font-size: 11px; text-align: center; }
.gpl-dialog-copy { display: grid; gap: 11px; color: var(--gpl-secondary); font-size: 12px; line-height: 1.65; }
.gpl-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.gpl-field { min-width: 0; display: grid; gap: 4px; }
.gpl-field.is-full { grid-column: 1 / -1; }
.gpl-field-label { color: var(--gpl-muted); font-size: 9.5px; }
.gpl-textarea { width: 100%; min-height: 78px; padding: 7px 8px; border: .5px solid var(--gpl-line-strong); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--gpl-text); font-size: 11px; line-height: 1.55; resize: vertical; }
.gpl-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
.gpl-danger-button {
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--gpl-danger) 48%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gpl-danger) 10%, transparent);
  color: var(--gpl-danger);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.gpl-danger-button:hover { background: color-mix(in srgb, var(--gpl-danger) 16%, transparent); }
.gpl-error { color: var(--gpl-danger); font-size: 10.5px; line-height: 1.5; }
.gpl-notice {
  position: absolute;
  z-index: 30;
  right: 16px;
  bottom: 16px;
  max-width: min(360px, calc(100% - 32px));
  padding: 8px 11px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: var(--dsw-elevation-panel);
  color: var(--gpl-text);
  font-size: 11px;
}
.gpl-root :is(button, .gpl-result, .gpl-proposal-main):active { transform: translateY(1px); }
@container gaea-proposal (max-width: 1120px) {
  .gpl-workspace { grid-template-columns: 238px minmax(250px, 34%) minmax(0, 1fr); }
  .gpl-live { display: none; }
}
@container gaea-proposal (max-width: 900px) {
  .gpl-header { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "brand actions" "tabs tabs"; gap: 7px 10px; padding: 7px 10px; }
  .gpl-brand { grid-area: brand; }
  .gpl-header-actions { grid-area: actions; }
  .gpl-tabs { grid-area: tabs; width: 100%; }
  .gpl-workspace { display: block; }
  .gpl-mobile-tabs { display: flex; }
  .gpl-rail, .gpl-outline, .gpl-reader-pane { position: absolute; inset: 39px 0 0; border-right: 0; }
  .gpl-workspace[data-pane="list"] .gpl-rail,
  .gpl-workspace[data-pane="tree"] .gpl-outline,
  .gpl-workspace[data-pane="reader"] .gpl-reader-pane { display: flex; }
  .gpl-workspace[data-pane="list"] .gpl-outline,
  .gpl-workspace[data-pane="list"] .gpl-reader-pane,
  .gpl-workspace[data-pane="tree"] .gpl-rail,
  .gpl-workspace[data-pane="tree"] .gpl-reader-pane,
  .gpl-workspace[data-pane="reader"] .gpl-rail,
  .gpl-workspace[data-pane="reader"] .gpl-outline { display: none; }
  .gpl-proposal-actions { opacity: 1; }
  .gpl-article { padding: 18px 16px 30px; }
  .gpl-search-body { grid-template-columns: 190px minmax(0, 1fr); }
  .gpl-index-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container gaea-proposal (max-width: 620px) {
  .gpl-title { font-size: 14px; }
  .gpl-tab { padding: 0 8px; font-size: 10.5px; }
  .gpl-tab svg { display: none; }
  .gpl-search-page { overflow-y: auto; }
  .gpl-search-body { display: block; overflow: visible; }
  .gpl-filters { border-right: 0; border-bottom: .5px solid var(--gpl-line); }
  .gpl-results { overflow: visible; }
  .gpl-index-grid { grid-template-columns: 1fr 1fr; }
  .gpl-form-grid { grid-template-columns: 1fr; }
  .gpl-field.is-full { grid-column: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .gpl-root *, .gpl-root *::before, .gpl-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
`;
var HOME_CSS = `
.gph-root {
  --gph-accent: var(--dsw-alias-state-business-primary);
  --gph-accent-soft: color-mix(in srgb, var(--gph-accent) 10%, transparent);
  --gph-line: var(--dsw-alias-border-l2);
  --gph-line-strong: var(--dsw-alias-border-l4);
  --gph-text: var(--dsw-alias-label-primary);
  --gph-secondary: var(--dsw-alias-label-secondary);
  --gph-muted: var(--dsw-alias-label-tertiary);
  --gph-panel: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, var(--dsw-alias-bg-base));
  --gph-panel-2: var(--dsw-alias-bg-layer-2);
  --gph-ok: var(--dsw-alias-state-success-primary);
  --gph-warn: var(--dsw-alias-state-warn-primary);
  --gph-danger: var(--dsw-alias-state-error-primary);
  --gph-mono: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace);
  position: relative;
  height: 100%;
  min-height: 0;
  overflow: auto;
  background:
    radial-gradient(circle at 92% 2%, color-mix(in srgb, var(--gph-accent) 9%, transparent), transparent 34%),
    radial-gradient(circle at 3% 92%, color-mix(in srgb, var(--gph-ok) 5%, transparent), transparent 30%),
    var(--dsw-alias-bg-base);
  color: var(--gph-text);
  container-type: inline-size;
  container-name: gaea-proposal-home;
}
.gph-root *, .gph-root *::before, .gph-root *::after { box-sizing: border-box; }
.gph-root button, .gph-root input { font: inherit; }
.gph-root :is(button, [tabindex]):focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--gph-accent));
  outline-offset: 2px;
}
.gph-root::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: .22;
  background-image:
    linear-gradient(color-mix(in srgb, var(--gph-text) 4%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--gph-text) 4%, transparent) 1px, transparent 1px);
  background-size: 42px 42px;
  mask-image: linear-gradient(to bottom, black, transparent 58%);
}
.gph-topbar {
  position: relative;
  z-index: 2;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 clamp(18px, 3vw, 42px);
  border-bottom: .5px solid var(--gph-line);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent);
  backdrop-filter: blur(12px);
}
.gph-top-mark {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: .5px solid color-mix(in srgb, var(--gph-accent) 34%, var(--gph-line));
  border-radius: 8px;
  background: var(--gph-accent-soft);
  color: var(--gph-accent);
}
.gph-top-brand { min-width: 0; display: grid; gap: 1px; }
.gph-top-brand strong { font-size: 14px; font-weight: 680; letter-spacing: -.015em; }
.gph-top-brand span { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 8.5px; letter-spacing: .08em; }
.gph-top-spacer { flex: 1 1 auto; }
.gph-local {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--gph-muted);
  font-size: 9.5px;
  white-space: nowrap;
}
.gph-local svg { color: var(--gph-ok); }
.gph-shell {
  position: relative;
  z-index: 1;
  width: min(100%, 1240px);
  min-height: calc(100% - 52px);
  margin: 0 auto;
  padding: clamp(28px, 4.8vw, 62px) clamp(20px, 4vw, 52px) 28px;
  display: flex;
  flex-direction: column;
}
.gph-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.26fr) minmax(280px, .74fr);
  align-items: center;
  gap: clamp(34px, 7vw, 92px);
}
.gph-copy { max-width: 760px; animation: gph-rise 360ms ease both; }
.gph-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--gph-accent);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: .08em;
}
.gph-copy h1 {
  margin: 17px 0 18px;
  color: var(--gph-text);
  font-size: clamp(36px, 4.4vw, 56px);
  font-weight: 690;
  line-height: 1.06;
  letter-spacing: -.055em;
  text-wrap: balance;
}
.gph-copy h1 span { color: var(--gph-secondary); font-weight: 470; white-space: nowrap; }
.gph-lead {
  max-width: 620px;
  margin: 0;
  color: var(--gph-secondary);
  font-size: 13.5px;
  line-height: 1.8;
}
.gph-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-top: 28px; }
.gph-primary,
.gph-secondary {
  min-height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 15px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 620;
  cursor: pointer;
  transition: transform 180ms ease, background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
}
.gph-primary {
  border: .5px solid var(--gph-text);
  background: var(--gph-text);
  color: var(--dsw-alias-bg-base);
}
.gph-primary:hover { transform: translateY(-1px); box-shadow: 0 10px 28px color-mix(in srgb, var(--gph-text) 13%, transparent); }
.gph-secondary {
  border: .5px solid var(--gph-line-strong);
  background: color-mix(in srgb, var(--gph-panel) 82%, transparent);
  color: var(--gph-text);
}
.gph-secondary:hover { border-color: color-mix(in srgb, var(--gph-accent) 36%, var(--gph-line)); background: var(--gph-accent-soft); }
.gph-primary:active, .gph-secondary:active, .gph-recent:active { transform: translateY(1px); }
.gph-footnote {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 12px;
  margin-top: 16px;
  color: var(--gph-muted);
  font-size: 9.5px;
}
.gph-footnote span { display: inline-flex; align-items: center; gap: 4px; }
.gph-snapshot {
  align-self: stretch;
  min-height: 294px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 0 3px 25px;
  border-left: .5px solid var(--gph-line-strong);
  animation: gph-rise 360ms 70ms ease both;
}
.gph-snapshot-label { color: var(--gph-muted); font-size: 9.5px; font-weight: 650; letter-spacing: .08em; }
.gph-metrics { display: grid; gap: 0; margin-top: 18px; }
.gph-metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 0;
  border-bottom: .5px solid var(--gph-line);
}
.gph-metric:last-child { border-bottom: 0; }
.gph-metric strong {
  color: var(--gph-text);
  font-family: var(--gph-mono);
  font-size: clamp(22px, 2.6vw, 31px);
  font-weight: 560;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.05em;
}
.gph-metric span { color: var(--gph-muted); font-size: 9.5px; white-space: nowrap; }
.gph-health {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  padding: 9px 10px;
  border: .5px solid var(--gph-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gph-panel-2) 38%, transparent);
  color: var(--gph-secondary);
  font-size: 10px;
}
.gph-health-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--gph-ok); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gph-ok) 10%, transparent); }
.gph-health.is-warn .gph-health-dot { background: var(--gph-warn); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gph-warn) 10%, transparent); }
.gph-health span:last-child { margin-left: auto; color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-lower {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(260px, .7fr);
  gap: clamp(26px, 5vw, 72px);
  margin-top: clamp(40px, 6vw, 74px);
  padding-top: 18px;
  border-top: .5px solid var(--gph-line);
}
.gph-section-head { display: flex; align-items: center; gap: 9px; margin-bottom: 6px; }
.gph-section-head h2 { margin: 0; font-size: 12px; font-weight: 660; }
.gph-section-head span { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-section-head button {
  margin-left: auto;
  padding: 4px 0;
  border: 0;
  background: transparent;
  color: var(--gph-accent);
  font-size: 10px;
  cursor: pointer;
}
.gph-recent-list { display: grid; }
.gph-recent {
  min-width: 0;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 12px 2px;
  border: 0;
  border-bottom: .5px solid var(--gph-line);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.gph-recent:hover { background: linear-gradient(90deg, var(--gph-accent-soft), transparent 72%); }
.gph-recent-index { color: var(--gph-muted); font-family: var(--gph-mono); font-size: 9px; }
.gph-recent-copy { min-width: 0; }
.gph-recent-title { overflow: hidden; color: var(--gph-text); font-size: 11.5px; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.gph-recent-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 4px; color: var(--gph-muted); font-size: 9px; }
.gph-recent svg { color: var(--gph-muted); transition: color 150ms ease, transform 150ms ease; }
.gph-recent:hover svg { color: var(--gph-accent); transform: translateX(2px); }
.gph-flow { padding-left: 23px; border-left: .5px solid var(--gph-line); }
.gph-steps { display: grid; margin: 4px 0 0; padding: 0; list-style: none; }
.gph-step {
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 10px;
  padding: 10px 0 13px;
}
.gph-step + .gph-step { border-top: .5px solid var(--gph-line); }
.gph-step-index { color: var(--gph-accent); font-family: var(--gph-mono); font-size: 9px; font-weight: 650; }
.gph-step strong { display: block; color: var(--gph-text); font-size: 10.5px; font-weight: 620; }
.gph-step p { margin: 3px 0 0; color: var(--gph-muted); font-size: 9.5px; line-height: 1.55; }
.gph-error {
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--gph-danger) 30%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gph-danger) 8%, transparent);
  color: var(--gph-danger);
  font-size: 10.5px;
}
.gph-root .gpl-spin { animation: gph-spin .9s linear infinite; }
.gph-empty {
  padding: 18px 0;
  color: var(--gph-muted);
  font-size: 10.5px;
  line-height: 1.65;
}
.gph-back {
  height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 9px;
  border: .5px solid var(--gpl-line-strong);
  border-radius: 7px;
  background: var(--dsw-alias-bg-base);
  color: var(--gpl-secondary);
  font-size: 10.5px;
  cursor: pointer;
}
.gph-back:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--gpl-text); }
@keyframes gph-rise {
  from { opacity: 0; transform: translateY(9px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes gph-spin { to { transform: rotate(360deg); } }
@container gaea-proposal-home (max-width: 880px) {
  .gph-hero { grid-template-columns: minmax(0, 1fr); gap: 34px; }
  .gph-snapshot { min-height: 0; padding: 18px 0 0; border-top: .5px solid var(--gph-line-strong); border-left: 0; }
  .gph-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 16px; }
  .gph-metric { display: grid; justify-content: start; gap: 5px; padding: 11px 0; }
  .gph-lower { grid-template-columns: minmax(0, 1fr); gap: 28px; }
  .gph-flow { padding: 18px 0 0; border-top: .5px solid var(--gph-line); border-left: 0; }
  .gph-steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .gph-step { grid-template-columns: 1fr; padding: 0; }
  .gph-step + .gph-step { padding-left: 14px; border-top: 0; border-left: .5px solid var(--gph-line); }
}
@container gaea-proposal-home (max-width: 580px) {
  .gph-topbar { padding-inline: 14px; }
  .gph-local { display: none; }
  .gph-shell { padding: 28px 16px 24px; }
  .gph-copy h1 { font-size: clamp(32px, 8.2vw, 42px); }
  .gph-actions { align-items: stretch; }
  .gph-primary, .gph-secondary { flex: 1 1 180px; }
  .gph-metrics { grid-template-columns: 1fr; }
  .gph-metric { display: flex; }
  .gph-steps { grid-template-columns: 1fr; }
  .gph-step { grid-template-columns: 28px minmax(0, 1fr); }
  .gph-step + .gph-step { padding: 10px 0 0; border-top: .5px solid var(--gph-line); border-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .gph-root *, .gph-root *::before, .gph-root *::after {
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
function formatChars(value) {
  const n = finite(value);
  if (n < 1e4) return `${formatNumber(n)} \u5B57`;
  return `${(n / 1e4).toFixed(1)} \u4E07\u5B57`;
}
function statusTagClass(status) {
  return status === "\u5F55\u5165\u4E2D" ? "gpl-status is-pending" : "gpl-status";
}
function useContainerWidth() {
  const ref = (0, import_react2.useRef)(null);
  const [width, setWidth] = (0, import_react2.useState)(0);
  (0, import_react2.useEffect)(() => {
    const node = ref.current;
    if (!node) return;
    const apply2 = () => setWidth(node.getBoundingClientRect().width);
    apply2();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply2);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}
function Skeleton({ rows = 8 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-skeleton", role: "status", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u65B9\u6848\u5E93", children: Array.from({ length: rows }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-skeleton-row" }, index)) });
}
function StatePanel({ title, copy, tone = "neutral", action }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-state", role: tone === "error" ? "alert" : "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-state-icon", children: tone === "error" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconWarningTriangleOutlineRegular, { size: 18 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconFolderOpenOutlineRegular, { size: 18 }) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-state-title", children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-state-copy", children: copy }),
    action
  ] });
}
function queryTerms(value) {
  return value.trim().toLowerCase().split(/\s+/).filter(Boolean);
}
function splitByTerms(text, terms) {
  const list = terms.map((term) => term.trim()).filter(Boolean);
  if (!list.length) return text ? [{ text, hit: false }] : [];
  const low = text.toLowerCase();
  const spans = [];
  for (const term of list) {
    const needle = term.toLowerCase();
    for (let at = low.indexOf(needle); at >= 0; at = low.indexOf(needle, at + needle.length)) {
      spans.push({ start: at, end: at + needle.length });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let last = 0;
  for (const span of spans) {
    if (span.end <= last) continue;
    if (span.start > last) out.push({ text: text.slice(last, span.start), hit: false });
    out.push({ text: text.slice(span.start, span.end), hit: true });
    last = span.end;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
function HighlightText({ text, terms }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_jsx_runtime3.Fragment, { children: splitByTerms(text, terms).map((part, index) => part.hit ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("mark", { className: "gpl-mark", children: part.text }, index) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: part.text }, index)) });
}
function InlineText({ text, terms }) {
  const pieces = text.split(/(\*\*[^*]+\*\*)/g);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_jsx_runtime3.Fragment, { children: pieces.map((piece, index) => {
    const bold = piece.startsWith("**") && piece.endsWith("**");
    const value = bold ? piece.slice(2, -2) : piece;
    return bold ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(HighlightText, { text: value, terms }) }, index) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(HighlightText, { text: value, terms }, index);
  }) });
}
function splitSnippet(text) {
  const out = [];
  const re = /【([^【】]*)】/g;
  let last = 0;
  for (let match = re.exec(text); match; match = re.exec(text)) {
    if (match.index > last) out.push({ text: text.slice(last, match.index), hit: false });
    out.push({ text: match[1], hit: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
function Snippet({ text }) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-snippet", children: splitSnippet(text).map((part, index) => part.hit ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("mark", { className: "gpl-mark", children: part.text }, index) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: part.text }, index)) });
}
function hasChildren(outline, id) {
  const index = outline.findIndex((node) => node.ID === id);
  return index >= 0 && index + 1 < outline.length && outline[index + 1].Level === outline[index].Level + 1;
}
function parentOf(outline, id) {
  const index = outline.findIndex((node) => node.ID === id);
  if (index < 0) return null;
  for (let i = index - 1; i >= 0; i -= 1) {
    if (outline[i].Level < outline[index].Level) return outline[i].ID;
  }
  return null;
}
function ancestorsOf(outline, id) {
  const out = [];
  let current = parentOf(outline, id);
  let guard = 0;
  while (current !== null && guard < 64) {
    out.push(current);
    current = parentOf(outline, current);
    guard += 1;
  }
  return out;
}
function initialCollapsed(outline) {
  const collapsed = /* @__PURE__ */ new Set();
  for (let i = 0; i < outline.length - 1; i += 1) {
    if (outline[i].Level >= 2 && outline[i + 1].Level === outline[i].Level + 1) collapsed.add(outline[i].ID);
  }
  return collapsed;
}
function expandAncestors(collapsed, outline, id) {
  const next = new Set(collapsed);
  for (const ancestor of ancestorsOf(outline, id)) next.delete(ancestor);
  return next;
}
function visibleRows(outline, collapsed) {
  const out = [];
  let hiddenBelow = 0;
  for (const node of outline) {
    if (hiddenBelow && node.Level > hiddenBelow) continue;
    hiddenBelow = 0;
    out.push({ node, depth: node.Level - 1 });
    if (collapsed.has(node.ID)) hiddenBelow = node.Level;
  }
  return out;
}
function filterTree(outline, keyword) {
  const keep = /* @__PURE__ */ new Set();
  const terms = queryTerms(keyword);
  if (!terms.length) return keep;
  outline.forEach((node, index) => {
    const hay = `${node.Title}
${node.TitlePath}`.toLowerCase();
    if (!terms.every((term) => hay.includes(term))) return;
    keep.add(node.ID);
    let level = node.Level;
    for (let i = index - 1; i >= 0 && level > 1; i -= 1) {
      if (outline[i].Level < level) {
        keep.add(outline[i].ID);
        level = outline[i].Level;
      }
    }
  });
  return keep;
}
function stepRow(rows, currentId, delta) {
  if (!rows.length) return null;
  const index = rows.findIndex((row) => row.node.ID === currentId);
  if (index < 0) return rows[0].node.ID;
  return rows[Math.min(rows.length - 1, Math.max(0, index + delta))].node.ID;
}
function sortProposals(rows, key) {
  return [...rows].sort((a, b) => {
    if (key === "title") return a.Title.localeCompare(b.Title, "zh-Hans-CN", { numeric: true });
    if (key === "sections") return b.Sections - a.Sections;
    if (key === "chars") return b.Chars - a.Chars;
    return String(b.UpdatedAt || "").localeCompare(String(a.UpdatedAt || ""));
  });
}
function parseTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}
function isTableSeparator(line) {
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, "")));
}
function TextBlocks({ text, terms }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    if (trimmed.startsWith("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const header = parseTableRow(trimmed);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gpl-table", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tr", { children: header.map((cell, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(InlineText, { text: cell, terms }) }, index)) }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: rows.map((row, rowIndex) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tr", { children: header.map((_, cellIndex) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(InlineText, { text: row[cellIndex] || "", terms }) }, cellIndex)) }, rowIndex)) })
        ] }) }, `table-${i}`)
      );
      continue;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = Math.min(4, heading[1].length + 1);
      const Tag = `h${level}`;
      blocks.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Tag, { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(InlineText, { text: heading[2], terms }) }, `heading-${i}`));
      i += 1;
      continue;
    }
    if (/^([-*+]|\d+[.)])\s+/.test(trimmed)) {
      const ordered = /^\d+[.)]\s+/.test(trimmed);
      const items = [];
      while (i < lines.length && /^([-*+]|\d+[.)])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*+]|\d+[.)])\s+/, ""));
        i += 1;
      }
      const ListTag = ordered ? "ol" : "ul";
      blocks.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ListTag, { children: items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(InlineText, { text: item, terms }) }, index)) }, `list-${i}`));
      continue;
    }
    const paragraph = [raw];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || next.startsWith("|") || /^#{1,6}\s+/.test(next) || /^([-*+]|\d+[.)])\s+/.test(next)) break;
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { children: paragraph.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(InlineText, { text: line, terms }),
      index < paragraph.length - 1 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("br", {}) : null
    ] }, index)) }, `paragraph-${i}`));
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_jsx_runtime3.Fragment, { children: blocks });
}
function ProposalAsset({ assetRef }) {
  const [src, setSrc] = (0, import_react2.useState)("");
  const [error, setError] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
    let alive = true;
    setSrc("");
    setError("");
    api(`/asset?ref=${encodeURIComponent(assetRef)}`).then((payload) => {
      if (alive) setSrc(payload.dataUrl || "");
    }).catch((reason) => {
      if (alive) setError(messageOf2(reason));
    });
    return () => {
      alive = false;
    };
  }, [assetRef]);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("figure", { className: "gpl-asset", children: src ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("img", { src, alt: "\u65B9\u6848\u6B63\u6587\u56FE\u7247", loading: "lazy" }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-asset-state", children: error ? `\u56FE\u7247\u8BFB\u53D6\u5931\u8D25\uFF1A${error}` : "\u56FE\u7247\u8BFB\u53D6\u4E2D\u2026" }) });
}
function ProposalBody({ body, terms }) {
  const pieces = [];
  const re = /!\[([^\]]*)\]\((gaea-asset:\/\/[0-9a-fA-F]{64})\)|(gaea-asset:\/\/[0-9a-fA-F]{64})/g;
  let last = 0;
  let index = 0;
  for (let match = re.exec(body); match; match = re.exec(body)) {
    if (match.index > last) pieces.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)(TextBlocks, { text: body.slice(last, match.index), terms }, `text-${index}`));
    const assetRef = match[2] || match[3];
    pieces.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ProposalAsset, { assetRef }, `asset-${index}`));
    last = match.index + match[0].length;
    index += 1;
  }
  if (last < body.length) pieces.push(/* @__PURE__ */ (0, import_jsx_runtime3.jsx)(TextBlocks, { text: body.slice(last), terms }, `text-${index}`));
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-body", children: pieces });
}
function ProposalList({
  proposals,
  selectedName,
  listFilter,
  sortKey,
  onFilter,
  onSort,
  onSelect,
  onEdit,
  onDelete
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-pane-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-pane-title", children: "\u65B9\u6848\u6E05\u5355" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-count", children: proposals.length })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-tools", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        import_dsh_client_ui_primitives3.Input,
        {
          className: "gpl-input",
          value: listFilter,
          onChange: (event) => onFilter(event.target.value),
          placeholder: "\u7B5B\u9009\u65B9\u6848\u3001\u7C7B\u578B\u3001\u5E74\u5EA6",
          "aria-label": "\u7B5B\u9009\u65B9\u6848\u6E05\u5355",
          icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 13 })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-tool-row", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gpl-select", value: sortKey, onChange: (event) => onSort(event.target.value), "aria-label": "\u65B9\u6848\u6392\u5E8F", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "updated", children: "\u6700\u8FD1\u66F4\u65B0" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "title", children: "\u6807\u9898\u987A\u5E8F" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "sections", children: "\u6807\u9898\u8282\u70B9\u6700\u591A" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "chars", children: "\u6B63\u6587\u5B57\u6570\u6700\u591A" })
      ] }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-rail-scroll", children: [
      proposals.map((proposal) => {
        const active = proposal.Name === selectedName;
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: `gpl-proposal${active ? " is-active" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
            "button",
            {
              type: "button",
              className: "gpl-proposal-main",
              "aria-current": active ? "true" : void 0,
              onClick: () => onSelect(proposal),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-proposal-title", children: proposal.Title }),
                proposal.Summary && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-proposal-summary", children: proposal.Summary }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gpl-proposal-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: statusTagClass(proposal.Status), children: proposal.Status }),
                  proposal.ProjectType && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: proposal.ProjectType }),
                  proposal.Year && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: proposal.Year })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gpl-proposal-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                    formatNumber(proposal.Sections),
                    " \u8282"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: formatChars(proposal.Chars) }),
                  proposal.IndexTotal > proposal.IndexDone && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
                    "\u7D22\u5F15 ",
                    proposal.IndexDone,
                    "/",
                    proposal.IndexTotal
                  ] })
                ] })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-proposal-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gpl-icon", type: "button", title: "\u7F16\u8F91\u65B9\u6848\u4FE1\u606F", "aria-label": `\u7F16\u8F91\u65B9\u6848 ${proposal.Title}`, onClick: () => onEdit(proposal), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconEditOutlineRegular, { size: 13 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gpl-icon is-danger", type: "button", title: "\u5220\u9664\u65B9\u6848", "aria-label": `\u5220\u9664\u65B9\u6848 ${proposal.Title}`, onClick: () => onDelete(proposal), children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconTrashOutlineRegular, { size: 13 }) })
          ] })
        ] }, proposal.Name);
      }),
      proposals.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-empty-inline", children: "\u6CA1\u6709\u5339\u914D\u7684\u65B9\u6848\u3002" })
    ] })
  ] });
}
function OutlinePane({
  proposal,
  outline,
  phase,
  error,
  currentId,
  treeFilter,
  collapsed,
  onFilter,
  onOpen,
  onToggle,
  onExpandAll,
  onCollapse,
  onRetry
}) {
  const keep = (0, import_react2.useMemo)(() => treeFilter.trim() ? filterTree(outline, treeFilter) : null, [outline, treeFilter]);
  const terms = (0, import_react2.useMemo)(() => queryTerms(treeFilter), [treeFilter]);
  const rows = (0, import_react2.useMemo)(() => keep ? outline.filter((node) => keep.has(node.ID)).map((node) => ({ node, depth: node.Level - 1 })) : visibleRows(outline, collapsed), [outline, collapsed, keep, treeFilter]);
  const treeRef = (0, import_react2.useRef)(null);
  const focusNode = (id) => {
    requestAnimationFrame(() => {
      treeRef.current?.querySelector(`[data-node-id="${id}"] .gpl-node-label`)?.focus();
    });
  };
  const move = (id) => {
    if (id === null) return;
    const row = outline.find((node) => node.ID === id);
    if (!row) return;
    onOpen(row);
    focusNode(id);
  };
  const onKeyDown = (event) => {
    if (!rows.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(stepRow(rows, currentId, 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      move(stepRow(rows, currentId, -1));
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      move(rows[0].node.ID);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      move(rows[rows.length - 1].node.ID);
      return;
    }
    if (currentId === null) return;
    const current = outline.find((node) => node.ID === currentId);
    if (!current) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (collapsed.has(current.ID)) onToggle(current.ID);
      else {
        const index = outline.findIndex((node) => node.ID === current.ID);
        if (index >= 0 && index + 1 < outline.length && outline[index + 1].Level > current.Level) move(outline[index + 1].ID);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (!collapsed.has(current.ID) && hasChildren(outline, current.ID)) onToggle(current.ID);
      else move(parentOf(outline, current.ID));
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-pane-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-pane-title", title: proposal?.Title, children: proposal?.Title || "\u6807\u9898\u6811" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-count", children: outline.length })
    ] }),
    phase === "ready" && outline.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-tools", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        import_dsh_client_ui_primitives3.Input,
        {
          className: "gpl-input",
          value: treeFilter,
          onChange: (event) => onFilter(event.target.value),
          placeholder: "\u7B5B\u9009\u6807\u9898",
          "aria-label": "\u7B5B\u9009\u6807\u9898",
          icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 13 })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-tool-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onExpandAll, children: "\u5168\u90E8\u5C55\u5F00" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onCollapse, children: "\u6536\u8D77" }),
        treeFilter && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gpl-count", children: [
          rows.length,
          " \u9879"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-outline-scroll", children: [
      phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 10 }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6807\u9898\u6811\u8BFB\u53D6\u5931\u8D25", copy: error, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onRetry, children: "\u91CD\u8BD5" }) }),
      phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u9009\u62E9\u4E00\u4EFD\u65B9\u6848", copy: "\u5728\u5DE6\u4FA7\u65B9\u6848\u6E05\u5355\u91CC\u9009\u62E9\u65B9\u6848\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u4E00\u81F3\u56DB\u7EA7\u6807\u9898\u6811\u3002" }),
      phase === "ready" && outline.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u8FD9\u4EFD\u65B9\u6848\u8FD8\u6CA1\u6709\u6807\u9898\u8282\u70B9", copy: "\u53EF\u5728\u65B9\u6848\u4F1A\u8BDD\u91CC\u7528 proposal_save \u91CD\u65B0\u5F55\u5165\u6216\u8865\u5145\u7ED3\u6784\u3002" }),
      phase === "ready" && outline.length > 0 && rows.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6CA1\u6709\u5339\u914D\u7684\u6807\u9898", copy: "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u7A7A\u6807\u9898\u7B5B\u9009\u3002" }),
      phase === "ready" && rows.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "gpl-tree", role: "tree", "aria-label": `${proposal?.Title || ""} \u6807\u9898\u6811`, ref: treeRef, onKeyDown, children: rows.map(({ node, depth }) => {
        const active = node.ID === currentId;
        const expandable = hasChildren(outline, node.ID);
        const open = expandable && !collapsed.has(node.ID);
        return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "li",
          {
            className: `gpl-node${active ? " is-active" : ""}${node.Level === 1 ? " is-l1" : ""}`,
            role: "treeitem",
            "aria-level": node.Level,
            "aria-selected": active,
            "aria-expanded": expandable ? open : void 0,
            "data-node-id": node.ID,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-node-indent", style: { width: depth * 15 }, "aria-hidden": "true" }),
              expandable ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
                "button",
                {
                  type: "button",
                  className: "gpl-icon gpl-caret",
                  "aria-label": open ? `\u6536\u8D77 ${node.Title}` : `\u5C55\u5F00 ${node.Title}`,
                  "aria-expanded": open,
                  tabIndex: -1,
                  onClick: () => onToggle(node.ID),
                  children: open ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, { size: 12 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 12 })
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-caret", "aria-hidden": "true" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                "button",
                {
                  type: "button",
                  className: "gpl-node-label",
                  tabIndex: active || currentId === null && node.ID === rows[0]?.node.ID ? 0 : -1,
                  title: node.TitlePath,
                  onClick: () => {
                    if (expandable && collapsed.has(node.ID) && !active) onToggle(node.ID);
                    onOpen(node);
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-node-title", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(HighlightText, { text: node.Title, terms }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-node-chars", children: node.Chars ? formatChars(node.Chars) : "" })
                  ]
                }
              )
            ]
          },
          node.ID
        );
      }) })
    ] })
  ] });
}
function ReaderPane({
  proposal,
  outline,
  read,
  phase,
  error,
  terms,
  onRetry,
  onOpenNode,
  onOpenTwin
}) {
  const [twins, setTwins] = (0, import_react2.useState)([]);
  const currentIndex = read ? outline.findIndex((node) => node.ID === read.Section.ID) : -1;
  const previous = currentIndex > 0 ? outline[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < outline.length - 1 ? outline[currentIndex + 1] : null;
  (0, import_react2.useEffect)(() => {
    const id = read?.Section.ID;
    if (!id) {
      setTwins([]);
      return;
    }
    let alive = true;
    api(`/twins?id=${id}`).then((payload) => {
      if (alive) setTwins(payload.twins || []);
    }).catch(() => {
      if (alive) setTwins([]);
    });
    return () => {
      alive = false;
    };
  }, [read?.Section.ID]);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-reader-head", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-crumbs", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: proposal?.Title || "\u65B9\u6848" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 10 }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: read?.Section.Title || "\u6B63\u6587" })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-reader-scroll", children: [
      phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u9009\u62E9\u4E00\u4E2A\u6807\u9898", copy: "\u4ECE\u4E2D\u95F4\u6807\u9898\u6811\u9009\u62E9\u5C0F\u8282\uFF0C\u6216\u4ECE\u5185\u5BB9\u68C0\u7D22\u5B9A\u4F4D\u5230\u5177\u4F53\u6BB5\u843D\u3002" }),
      phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-article", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 12 }) }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        StatePanel,
        {
          title: "\u5C0F\u8282\u8BFB\u53D6\u5931\u8D25",
          copy: error,
          tone: "error",
          action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onRetry, children: "\u91CD\u8BD5" })
        }
      ),
      phase === "ready" && read && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("article", { className: "gpl-article", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("nav", { className: "gpl-crumbs", "aria-label": "\u6807\u9898\u8DEF\u5F84", children: read.Section.TitlePath.split(" \u203A ").map((crumb, index, all) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          crumb,
          index < all.length - 1 ? " \u203A " : ""
        ] }, index)) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h1", { className: "gpl-reader-title", children: read.Section.Title }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-reader-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: read.Proposal.ProjectType || "\u672A\u6807\u6CE8\u7C7B\u578B" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: read.Proposal.Year || "\u672A\u6807\u6CE8\u5E74\u5EA6" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: formatChars(read.Section.Chars) }),
          read.Section.Level > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            read.Section.Level,
            " \u7EA7\u6807\u9898"
          ] }),
          read.Children && read.Children.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            read.Children.length,
            " \u4E2A\u76F4\u5C5E\u5B50\u8282"
          ] })
        ] }),
        read.Children && read.Children.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-chip-row", "aria-label": "\u76F4\u5C5E\u5B50\u8282", children: read.Children.map((child) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
          "button",
          {
            type: "button",
            className: "gpl-chip",
            title: child.title,
            onClick: () => {
              const node = outline.find((row) => row.ID === child.id);
              if (node) onOpenNode(node);
            },
            children: [
              child.title,
              " \xB7 ",
              formatChars(child.chars)
            ]
          },
          child.id
        )) }),
        read.Section.Body.trim() ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ProposalBody, { body: read.Section.Body, terms }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "gpl-body", children: [
          "\u672C\u8282\u6807\u9898\u4E0B\u6CA1\u6709\u76F4\u63A5\u6B63\u6587",
          read.Children && read.Children.length > 0 ? "\uFF0C\u5185\u5BB9\u5728\u5B50\u8282\u91CC" : "\u3002",
          "\u3002"
        ] }),
        twins.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-twin-row", "aria-label": "\u5176\u4ED6\u65B9\u6848\u540C\u9898\u5C0F\u8282", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-twin-label", children: "\u540C\u9898\u5BF9\u7167" }),
          twins.map((twin) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "gpl-chip", title: twin.titlePath, onClick: () => onOpenTwin(twin), children: [
            twin.proposalTitle,
            " \xB7 ",
            twin.title
          ] }, `${twin.proposalName}:${twin.sectionId}`))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-reader-foot", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gpl-foot-button", type: "button", disabled: !previous, onClick: () => previous && onOpenNode(previous), children: previous ? `\u4E0A\u4E00\u8282\uFF1A${previous.Title}` : "\u5DF2\u662F\u7B2C\u4E00\u8282" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gpl-foot-button", type: "button", disabled: !next, onClick: () => next && onOpenNode(next), children: next ? `\u4E0B\u4E00\u8282\uFF1A${next.Title}` : "\u5DF2\u662F\u6700\u540E\u4E00\u8282" })
        ] })
      ] })
    ] })
  ] });
}
function ArchiveWorkspace({
  proposals,
  phase,
  error,
  refreshKey,
  openTarget,
  onTargetConsumed,
  onReload,
  onEdit,
  onDelete
}) {
  const { ref, width } = useContainerWidth();
  const narrow = width > 0 && width <= 900;
  const [pane, setPane] = (0, import_react2.useState)("tree");
  const [listFilter, setListFilter] = (0, import_react2.useState)("");
  const [sortKey, setSortKey] = (0, import_react2.useState)("updated");
  const [selectedName, setSelectedName] = (0, import_react2.useState)(null);
  const [outline, setOutline] = (0, import_react2.useState)([]);
  const [outlinePhase, setOutlinePhase] = (0, import_react2.useState)("idle");
  const [outlineError, setOutlineError] = (0, import_react2.useState)("");
  const [collapsed, setCollapsed] = (0, import_react2.useState)(/* @__PURE__ */ new Set());
  const [treeFilter, setTreeFilter] = (0, import_react2.useState)("");
  const [currentId, setCurrentId] = (0, import_react2.useState)(null);
  const [read, setRead] = (0, import_react2.useState)(null);
  const [readPhase, setReadPhase] = (0, import_react2.useState)("idle");
  const [readError, setReadError] = (0, import_react2.useState)("");
  const [terms, setTerms] = (0, import_react2.useState)([]);
  const outlineSeq = (0, import_react2.useRef)(0);
  const readSeq = (0, import_react2.useRef)(0);
  const filtered = (0, import_react2.useMemo)(() => {
    const needle = listFilter.trim().toLowerCase();
    const rows = needle ? proposals.filter((proposal) => [proposal.Title, proposal.ProjectType, proposal.Year, proposal.Summary, proposal.Status].some((value) => String(value || "").toLowerCase().includes(needle))) : proposals;
    return sortProposals(rows, sortKey);
  }, [proposals, listFilter, sortKey]);
  const selected = proposals.find((proposal) => proposal.Name === selectedName) || null;
  const openSection = (0, import_react2.useCallback)(async (node, nextTerms = []) => {
    const seq = ++readSeq.current;
    setCurrentId(node.ID);
    setReadPhase("loading");
    setReadError("");
    setTerms(nextTerms);
    try {
      const payload = await api(`/section?id=${node.ID}&limit=-1`);
      if (seq !== readSeq.current) return;
      setRead(payload.read);
      setReadPhase("ready");
      if (narrow) setPane("reader");
    } catch (reason) {
      if (seq !== readSeq.current) return;
      setReadError(messageOf2(reason));
      setReadPhase("failed");
    }
  }, [narrow]);
  const openProposal = (0, import_react2.useCallback)(async (name, focusId = 0, nextTerms = []) => {
    const seq = ++outlineSeq.current;
    readSeq.current += 1;
    setSelectedName(name);
    setOutlinePhase("loading");
    setOutlineError("");
    setOutline([]);
    setCurrentId(null);
    setRead(null);
    setReadPhase("idle");
    setTreeFilter("");
    setTerms(nextTerms);
    try {
      const payload = await api(`/outline?name=${encodeURIComponent(name)}`);
      if (seq !== outlineSeq.current) return;
      const sections = payload.sections || [];
      let nextCollapsed = initialCollapsed(sections);
      if (focusId > 0) nextCollapsed = expandAncestors(nextCollapsed, sections, focusId);
      setOutline(sections);
      setCollapsed(nextCollapsed);
      setOutlinePhase("ready");
      const target = sections.find((node) => node.ID === focusId) || sections[0];
      if (target) await openSection(target, nextTerms);
    } catch (reason) {
      if (seq !== outlineSeq.current) return;
      setOutlineError(messageOf2(reason));
      setOutlinePhase("failed");
    }
  }, [openSection]);
  (0, import_react2.useEffect)(() => {
    if (phase !== "ready" || proposals.length === 0) return;
    if (selectedName && proposals.some((proposal) => proposal.Name === selectedName)) return;
    void openProposal(proposals[0].Name);
  }, [phase, proposals, selectedName, openProposal]);
  (0, import_react2.useEffect)(() => {
    if (!openTarget) return;
    void openProposal(openTarget.name, openTarget.sectionId, openTarget.terms).finally(() => {
      onTargetConsumed();
      if (narrow) setPane(openTarget.sectionId > 0 ? "reader" : "tree");
    });
  }, [openTarget?.nonce]);
  (0, import_react2.useEffect)(() => {
    if (!refreshKey || !selectedName) return;
    void openProposal(selectedName, currentId || 0, terms);
  }, [refreshKey]);
  const toggle = (id) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const openNode = (node, nextTerms = terms) => {
    setCollapsed((current) => expandAncestors(current, outline, node.ID));
    void openSection(node, nextTerms);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-workspace", "data-pane": pane, ref, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-mobile-tabs", role: "tablist", "aria-label": "\u65B9\u6848\u5E93\u89C6\u56FE", children: [["list", "\u65B9\u6848"], ["tree", "\u76EE\u5F55"], ["reader", "\u6B63\u6587"]].map(([key, label]) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "button",
      {
        type: "button",
        role: "tab",
        className: "gpl-mobile-tab",
        "aria-selected": pane === key,
        onClick: () => setPane(key),
        children: label
      },
      key
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gpl-rail", "aria-label": "\u65B9\u6848\u6E05\u5355", children: [
      phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 10 }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u65B9\u6848\u5E93\u8BFB\u53D6\u5931\u8D25", copy: `${error}\uFF1B\u8FD9\u4E0D\u662F\u7A7A\u5E93\u3002`, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: onReload, children: "\u91CD\u8BD5" }) }),
      phase === "ready" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        ProposalList,
        {
          proposals: filtered,
          selectedName,
          listFilter,
          sortKey,
          onFilter: setListFilter,
          onSort: setSortKey,
          onSelect: (proposal) => {
            if (narrow) setPane("tree");
            void openProposal(proposal.Name);
          },
          onEdit,
          onDelete
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gpl-outline", "aria-label": "\u6807\u9898\u6811", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      OutlinePane,
      {
        proposal: selected,
        outline,
        phase: outlinePhase,
        error: outlineError,
        currentId,
        treeFilter,
        collapsed,
        onFilter: setTreeFilter,
        onOpen: (node) => {
          if (narrow) setPane("reader");
          openNode(node);
        },
        onToggle: toggle,
        onExpandAll: () => setCollapsed(/* @__PURE__ */ new Set()),
        onCollapse: () => setCollapsed(initialCollapsed(outline)),
        onRetry: () => selectedName && void openProposal(selectedName, currentId || 0, terms)
      }
    ) }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("section", { className: "gpl-reader-pane", "aria-label": "\u5C0F\u8282\u6B63\u6587", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      ReaderPane,
      {
        proposal: selected,
        outline,
        read,
        phase: readPhase,
        error: readError,
        terms,
        onRetry: () => {
          const node = outline.find((row) => row.ID === currentId);
          if (node) void openSection(node, terms);
        },
        onOpenNode: (node) => {
          if (narrow) setPane("reader");
          openNode(node);
        },
        onOpenTwin: (twin) => void openProposal(twin.proposalName, twin.sectionId)
      }
    ) })
  ] });
}
function SearchWorkspace({
  proposals,
  onOpenHit
}) {
  const [input, setInput] = (0, import_react2.useState)("");
  const [query, setQuery] = (0, import_react2.useState)("");
  const [scope, setScope] = (0, import_react2.useState)("all");
  const [projectType, setProjectType] = (0, import_react2.useState)("");
  const [year, setYear] = (0, import_react2.useState)("");
  const [level, setLevel] = (0, import_react2.useState)(0);
  const [sort, setSort] = (0, import_react2.useState)("");
  const [proposalFilter, setProposalFilter] = (0, import_react2.useState)("");
  const [phase, setPhase] = (0, import_react2.useState)("idle");
  const [result, setResult] = (0, import_react2.useState)(null);
  const [hits, setHits] = (0, import_react2.useState)([]);
  const [error, setError] = (0, import_react2.useState)("");
  const seq = (0, import_react2.useRef)(0);
  const types = (0, import_react2.useMemo)(() => Array.from(new Set(proposals.map((proposal) => proposal.ProjectType).filter(Boolean))).sort(), [proposals]);
  const years = (0, import_react2.useMemo)(() => Array.from(new Set(proposals.map((proposal) => proposal.Year).filter(Boolean))).sort().reverse(), [proposals]);
  const run = async (more = false, override = {}) => {
    const q = (more ? query : override.input ?? input).trim();
    if (!q) {
      setResult(null);
      setHits([]);
      setPhase("idle");
      return;
    }
    const requestId = ++seq.current;
    setQuery(q);
    setPhase("loading");
    setError("");
    if (!more) setHits([]);
    const params = new URLSearchParams({ query: q, limit: String(SEARCH_PAGE), offset: String(more ? hits.length : 0) });
    if (scope === "title") params.set("scope", "title");
    if (projectType) params.set("project_type", projectType);
    if (year) params.set("year", year);
    if (level) params.set("level", String(level));
    const useProposalFilter = override.proposalFilter ?? proposalFilter;
    if (useProposalFilter) params.set("proposal", useProposalFilter);
    if (sort) params.set("sort", sort);
    params.set("facets", "1");
    try {
      const payload = await api(`/search?${params.toString()}`);
      if (requestId !== seq.current) return;
      setResult(payload.result);
      setHits((current) => more ? [...current, ...payload.result.hits || []] : payload.result.hits || []);
      setPhase("ready");
    } catch (reason) {
      if (requestId !== seq.current) return;
      setError(messageOf2(reason));
      setPhase("failed");
    }
  };
  const submit = (event) => {
    event.preventDefault();
    void run(false);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-search-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("form", { className: "gpl-search-head", role: "search", onSubmit: submit, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        import_dsh_client_ui_primitives3.Input,
        {
          className: "gpl-input gpl-search-input",
          value: input,
          onChange: (event) => setInput(event.target.value),
          placeholder: "\u8F93\u5165\u4E13\u4E1A\u8BCD\u3001\u95EE\u9898\u6216\u7AE0\u8282\u540D\uFF0C\u4F8B\u5982\uFF1A\u5730\u4E0B\u6C34\u76D1\u6D4B \u6C61\u67D3",
          "aria-label": "\u68C0\u7D22\u65B9\u6848\u5E93",
          icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 14 })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gpl-select", value: scope, onChange: (event) => setScope(event.target.value), "aria-label": "\u68C0\u7D22\u8303\u56F4", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "all", children: "\u5168\u6587\u5339\u914D" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "title", children: "\u53EA\u641C\u6807\u9898" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", disabled: !input.trim() || phase === "loading", onClick: () => void run(false), children: "\u641C\u7D22" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-search-status", "aria-live": "polite", children: [
      phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u6309\u6807\u9898\u6811\u5B9A\u4F4D\uFF0C\u6309\u6B63\u6587\u5185\u5BB9\u53D6\u6750\u3002\u591A\u4E2A\u5173\u952E\u8BCD\u7528\u7A7A\u683C\u5206\u9694\u3002" }),
      phase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 12, className: "gpl-spin" }),
        " \u6B63\u5728\u68C0\u7D22\u300C",
        query,
        "\u300D\u2026"
      ] }),
      phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { role: "alert", className: "gpl-error", children: [
        "\u68C0\u7D22\u5931\u8D25\uFF1A",
        error
      ] }),
      phase === "ready" && result && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          "\u300C",
          query,
          "\u300D\u5171 ",
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: formatNumber(result.total) }),
          " \u5904\u547D\u4E2D"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: result.mode === "title" ? "\u6807\u9898\u5339\u914D" : result.mode === "hybrid" ? "\u5168\u6587 + \u8BED\u4E49" : "\u5168\u6587\u5339\u914D" }),
        result.note && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: result.note }),
        result.relaxed && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-tag is-warn", children: "\u4EFB\u4E00\u8BCD\u5339\u914D" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-search-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: "gpl-filters", "aria-label": "\u68C0\u7D22\u7B5B\u9009", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gpl-filter-title", children: "\u8303\u56F4" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u6392\u5E8F" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: sort, onChange: (event) => setSort(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u76F8\u5173\u5EA6\u4F18\u5148" }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "doc", children: "\u6587\u6863\u987A\u5E8F" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5C42\u7EA7" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: level, onChange: (event) => setLevel(Number(event.target.value)), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: 0, children: "\u5168\u90E8\u5C42\u7EA7" }),
              [1, 2, 3, 4].map((value) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("option", { value, children: [
                value,
                " \u7EA7\u6807\u9898"
              ] }, value))
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gpl-filter-title", children: "\u65B9\u6848\u5C5E\u6027" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u9879\u76EE\u7C7B\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: projectType, onChange: (event) => setProjectType(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u7C7B\u578B" }),
              types.map((value) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value, children: value }, value))
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5E74\u5EA6" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: year, onChange: (event) => setYear(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u5E74\u5EA6" }),
              years.map((value) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value, children: value }, value))
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u6307\u5B9A\u65B9\u6848" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { value: proposalFilter, onChange: (event) => setProposalFilter(event.target.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u65B9\u6848" }),
              proposals.map((proposal) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: proposal.Name, children: proposal.Title }, proposal.Name))
            ] })
          ] })
        ] }),
        result?.byProposal && result.byProposal.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gpl-filter-title", children: "\u6309\u65B9\u6848\u6536\u7A84" }),
          result.byProposal.map((facet) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
            "button",
            {
              type: "button",
              className: "gpl-facet",
              onClick: () => {
                const next = proposalFilter === facet.key ? "" : facet.key;
                setProposalFilter(next);
                void run(false, { proposalFilter: next });
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-facet-label", title: facet.label, children: facet.label }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-facet-count", children: facet.count })
              ]
            },
            facet.key
          ))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-filter-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gpl-filter-title", children: "\u5E38\u7528\u68C0\u7D22" }),
          ["\u4FEE\u590D\u6280\u672F", "\u5730\u4E0B\u6C34\u76D1\u6D4B", "\u5B89\u5168\u6587\u660E\u65BD\u5DE5", "\u8D28\u91CF\u4FDD\u8BC1"].map((term) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "gpl-facet", onClick: () => {
            setInput(term);
            void run(false, { input: term });
          }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-facet-label", children: term }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 10 })
          ] }, term))
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-results", children: [
        phase === "idle" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u8F93\u5165\u5173\u952E\u8BCD\u5F00\u59CB\u68C0\u7D22", copy: "\u65B9\u6848\u5E93\u4F1A\u68C0\u7D22\u6807\u9898\u4E0E\u6B63\u6587\uFF0C\u5E76\u5B9A\u4F4D\u5230\u547D\u4E2D\u6240\u5728\u5C0F\u8282\u3002\u7A7A\u7ED3\u679C\u4F1A\u5982\u5B9E\u63D0\u793A\uFF0C\u4E0D\u4F1A\u4F2A\u88C5\u6210\u7A7A\u5E93\u3002" }),
        phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u68C0\u7D22\u5931\u8D25", copy: error, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void run(false), children: "\u91CD\u8BD5" }) }),
        phase === "ready" && hits.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u6CA1\u6709\u547D\u4E2D", copy: "\u6362\u4E00\u4E2A\u4E24\u5B57\u4EE5\u4E0A\u7684\u4E13\u4E1A\u8BCD\uFF0C\u6216\u5207\u6362\u5230\u201C\u53EA\u641C\u6807\u9898\u201D\u6309\u7AE0\u8282\u540D\u67E5\u627E\u3002" }),
        hits.map((hit) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "gpl-result", onClick: () => onOpenHit(hit), children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-result-proposal", children: [
            hit.proposalTitle,
            hit.status === "\u5F55\u5165\u4E2D" ? "\uFF08\u5F55\u5165\u4E2D\uFF09" : ""
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-result-title", children: hit.title }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-result-path", children: hit.titlePath }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-result-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
              hit.level,
              " \u7EA7\u6807\u9898"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: formatChars(hit.chars) }),
            hit.childCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
              hit.childCount,
              " \u4E2A\u5B50\u8282"
            ] }),
            hit.projectType && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: hit.projectType }),
            hit.year && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: hit.year }),
            hit.source && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-tag", children: hit.source === "both" ? "\u5168\u6587+\u8BED\u4E49" : hit.source === "semantic" ? "\u8BED\u4E49" : "\u5168\u6587" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Snippet, { text: hit.snippet })
        ] }, `${hit.proposalName}:${hit.sectionId}`)),
        phase === "ready" && result && hits.length < result.total && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-load-more", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void run(true), children: [
          "\u52A0\u8F7D\u66F4\u591A\uFF08\u8FD8\u6709 ",
          formatNumber(result.total - hits.length),
          " \u6761\uFF09"
        ] }) })
      ] })
    ] })
  ] });
}
function issueLines(status) {
  const lines = [];
  if (status.orphanFts) lines.push(`${status.orphanFts} \u6761\u5168\u6587\u7D22\u5F15\u5BF9\u5E94\u7684\u5C0F\u8282\u5DF2\u4E0D\u5B58\u5728`);
  if (status.missingFts) lines.push(`${status.missingFts} \u4E2A\u5C0F\u8282\u7F3A\u5168\u6587\u7D22\u5F15`);
  if (status.staleFts) lines.push(`${status.staleFts} \u6761\u5168\u6587\u7D22\u5F15\u5185\u5BB9\u8FC7\u671F`);
  if (status.missingChunks) lines.push(`${status.missingChunks} \u4E2A\u5C0F\u8282\u7F3A\u8BED\u4E49\u5757`);
  if (status.staleChunks) lines.push(`${status.staleChunks} \u4E2A\u8BED\u4E49\u5757\u7684\u6807\u9898\u8DEF\u5F84\u8FC7\u671F`);
  return lines;
}
function IndexWorkspace({ proposals, refreshKey }) {
  const [status, setStatus] = (0, import_react2.useState)(null);
  const [statusError, setStatusError] = (0, import_react2.useState)("");
  const [entries, setEntries] = (0, import_react2.useState)([]);
  const [logPhase, setLogPhase] = (0, import_react2.useState)("loading");
  const [logError, setLogError] = (0, import_react2.useState)("");
  const [tool, setTool] = (0, import_react2.useState)("");
  const [transport, setTransport] = (0, import_react2.useState)("");
  const load = (0, import_react2.useCallback)(async () => {
    setStatusError("");
    setLogError("");
    setLogPhase("loading");
    const [statusResult, logResult] = await Promise.allSettled([
      api("/index-status"),
      api(`/logs?limit=300&tool=${encodeURIComponent(tool)}&transport=${encodeURIComponent(transport)}`)
    ]);
    if (statusResult.status === "fulfilled") setStatus(statusResult.value.status);
    else setStatusError(messageOf2(statusResult.reason));
    if (logResult.status === "fulfilled") {
      setEntries(logResult.value.entries || []);
      setLogPhase("ready");
    } else {
      setLogError(messageOf2(logResult.reason));
      setLogPhase("failed");
    }
  }, [tool, transport]);
  (0, import_react2.useEffect)(() => {
    const timer = window.setTimeout(() => void load(), tool.trim() ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [load, refreshKey]);
  const totalSections = proposals.reduce((sum, proposal) => sum + proposal.Sections, 0);
  const totalChars = proposals.reduce((sum, proposal) => sum + proposal.Chars, 0);
  const issues = status ? issueLines(status) : [];
  const failures = entries.filter((entry) => !entry.ok).length;
  const average = entries.length ? Math.round(entries.reduce((sum, entry) => sum + finite(entry.durMs), 0) / entries.length) : 0;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-index-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-index-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-label", children: "\u65B9\u6848" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-value", children: formatNumber(proposals.length) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-sub", children: "\u5386\u53F2\u65B9\u6848\u8D44\u4EA7" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-label", children: "\u6807\u9898\u8282\u70B9" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-value", children: formatNumber(totalSections) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric-sub", children: [
          formatChars(totalChars),
          " \u6B63\u6587"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-label", children: "\u8BED\u4E49\u5411\u91CF" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-value", children: status ? `${formatNumber(status.vecDone)}` : "-" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-sub", children: status ? `\u5171 ${formatNumber(status.vecTotal)} \u5757 \xB7 ${status.model || "\u672A\u6807\u6CE8\u6A21\u578B"}` : "\u8BFB\u53D6\u4E2D" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-label", children: "\u8C03\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-metric-value", children: formatNumber(entries.length) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-metric-sub", children: [
          "\u5931\u8D25 ",
          failures,
          " \xB7 \u5E73\u5747 ",
          average,
          " ms"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gpl-panel-block", "aria-label": "\u7D22\u5F15\u5065\u5EB7", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-block-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-block-title", children: "\u7D22\u5F15\u5065\u5EB7" }),
        status && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: `gpl-tag ${issues.length ? "is-warn" : "is-ok"}`, children: issues.length ? "\u5F85\u4FEE\u590D" : "\u5C31\u7EEA" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 12 }), onClick: () => void load(), children: "\u5237\u65B0" })
      ] }),
      statusError && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-error", role: "alert", children: statusError }),
      status && issues.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "gpl-issue-list", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("li", { className: "gpl-issue is-ok", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCheckCircleOutlineRegular, { size: 13 }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: "\u5168\u6587\u7D22\u5F15\u3001\u8BED\u4E49\u5757\u4E0E\u6807\u9898\u8DEF\u5F84\u4E00\u81F4\u3002" })
      ] }) }),
      issues.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "gpl-issue-list", children: issues.map((line) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("li", { className: "gpl-issue", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconWarningTriangleOutlineRegular, { size: 13 }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: line })
        ] }, line)) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "gpl-metric-sub", style: { marginTop: 8 }, children: "\u4FEE\u590D\u4E0E\u91CD\u5EFA\u7531\u65B9\u6848\u4F1A\u8BDD\u4E2D\u7684\u7EF4\u62A4\u5DE5\u5177\u6267\u884C\uFF1B\u9762\u677F\u4FDD\u6301\u53EA\u8BFB\uFF0C\u4E0D\u76F4\u63A5\u6539\u7D22\u5F15\u3002" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "gpl-panel-block", "aria-label": "\u65B9\u6848\u5E93\u8C03\u7528\u65E5\u5FD7", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-block-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-block-title", children: "\u8C03\u7528\u65E5\u5FD7" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gpl-count", children: [
          entries.length,
          " \u6761 \xB7 \u5931\u8D25 ",
          failures
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-log-tools", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          import_dsh_client_ui_primitives3.Input,
          {
            className: "gpl-input",
            value: tool,
            onChange: (event) => setTool(event.target.value),
            placeholder: "\u6309\u5DE5\u5177\u8FC7\u6EE4\uFF0C\u5982 GET /api/search",
            "aria-label": "\u6309\u5DE5\u5177\u8FC7\u6EE4\u65E5\u5FD7",
            icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconSearchOutlineRegular, { size: 13 })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("select", { className: "gpl-select", value: transport, onChange: (event) => setTransport(event.target.value), "aria-label": "\u6309\u6765\u6E90\u8FC7\u6EE4\u65E5\u5FD7", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "", children: "\u5168\u90E8\u6765\u6E90" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "http", children: "HTTP" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("option", { value: "mcp", children: "MCP" })
        ] })
      ] }),
      logPhase === "loading" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Skeleton, { rows: 9 }),
      logPhase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatePanel, { title: "\u65E5\u5FD7\u8BFB\u53D6\u5931\u8D25", copy: logError, tone: "error", action: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", onClick: () => void load(), children: "\u91CD\u8BD5" }) }),
      logPhase === "ready" && entries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-empty-inline", children: "\u6682\u65E0\u8C03\u7528\u8BB0\u5F55\u3002" }),
      logPhase === "ready" && entries.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-table-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("table", { className: "gpl-log-table", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("caption", { className: "gpl-sr", children: "\u65B9\u6848\u5E93\u8C03\u7528\u65E5\u5FD7" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 62 }, children: "\u72B6\u6001" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 142 }, children: "\u65F6\u95F4" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 70 }, children: "\u6765\u6E90" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { children: "\u5DE5\u5177 / \u52A8\u4F5C" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 78 }, children: "\u8017\u65F6" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("th", { style: { width: 210 }, children: "\u9519\u8BEF" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("tbody", { children: entries.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: `gpl-tag ${entry.ok ? "is-ok" : "is-warn"}`, children: entry.ok ? "\u6210\u529F" : "\u5931\u8D25" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { className: "gpl-code", children: entry.ts.slice(0, 19).replace("T", " ") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { children: entry.transport?.toUpperCase() || "-" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: entry.tool }),
            entry.action && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-code", children: entry.action })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("td", { className: "gpl-code", children: [
            entry.durMs,
            " ms"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("td", { title: entry.err, children: entry.err || "-" })
        ] }, `${entry.ts}:${entry.tool}:${index}`)) })
      ] }) })
    ] })
  ] });
}
function EditDialog({ target, onClose, onSaved }) {
  const [form, setForm] = (0, import_react2.useState)({ title: "", projectType: "", year: "", summary: "", workspace: "" });
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  (0, import_react2.useEffect)(() => {
    if (!target) return;
    setForm({
      title: target.title,
      projectType: target.projectType,
      year: target.year,
      summary: target.summary,
      workspace: target.workspace
    });
    setError("");
  }, [target?.proposal.Name]);
  if (!target) return null;
  const save = async () => {
    if (!form.title.trim()) {
      setError("\u6807\u9898\u4E0D\u80FD\u4E3A\u7A7A");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = await api("/meta/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: target.proposal.Name,
          title: form.title.trim(),
          project_type: form.projectType.trim(),
          year: form.year.trim(),
          summary: form.summary.trim(),
          workspace: form.workspace.trim(),
          // 清空要显式列出：服务端空串的本义是「不改」。
          clear: [
            ["project_type", target.projectType, form.projectType],
            ["year", target.year, form.year],
            ["summary", target.summary, form.summary],
            ["workspace", target.workspace, form.workspace]
          ].filter(([, was, now]) => was.trim() !== "" && now.trim() === "").map(([field]) => field)
        })
      });
      onSaved(payload.proposal.Name, "\u65B9\u6848\u4FE1\u606F\u5DF2\u66F4\u65B0");
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    import_dsh_client_ui_primitives3.Modal,
    {
      open: true,
      onClose: () => {
        if (!busy) onClose();
      },
      title: "\u7F16\u8F91\u65B9\u6848\u4FE1\u606F",
      description: "\u4FEE\u6539\u540E\u4F1A\u5199\u5165\u65B9\u6848\u5E93\u5143\u6570\u636E\uFF0C\u5E76\u843D\u4E00\u7B14\u9762\u677F\u8BC1\u636E\u5361\u3002",
      closeLabel: "\u5173\u95ED\u7F16\u8F91\u6846",
      footer: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-dialog-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", disabled: busy, onClick: onClose, children: "\u53D6\u6D88" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void save(), children: busy ? "\u4FDD\u5B58\u4E2D" : "\u4FDD\u5B58" })
      ] }),
      children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-dialog-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-form-grid", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gpl-field is-full", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-field-label", children: "\u6807\u9898" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gpl-input", value: form.title, onChange: (event) => setForm({ ...form, title: event.target.value }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gpl-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-field-label", children: "\u9879\u76EE\u7C7B\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gpl-input", value: form.projectType, onChange: (event) => setForm({ ...form, projectType: event.target.value }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gpl-field", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-field-label", children: "\u5E74\u5EA6" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gpl-input", value: form.year, onChange: (event) => setForm({ ...form, year: event.target.value }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gpl-field is-full", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-field-label", children: "\u6765\u6E90\u5DE5\u4F5C\u533A" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("input", { className: "gpl-input", value: form.workspace, onChange: (event) => setForm({ ...form, workspace: event.target.value }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: "gpl-field is-full", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-field-label", children: "\u6458\u8981" }),
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "gpl-textarea", value: form.summary, onChange: (event) => setForm({ ...form, summary: event.target.value }) })
          ] })
        ] }),
        error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-error", role: "alert", children: error })
      ] })
    }
  );
}
function DeleteDialog({ target, onClose, onDeleted }) {
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  if (!target) return null;
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await api("/proposal/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: target.Name })
      });
      onDeleted(`\u5DF2\u5220\u9664\u65B9\u6848\u300A${target.Title}\u300B`);
    } catch (reason) {
      setError(messageOf2(reason));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    import_dsh_client_ui_primitives3.Modal,
    {
      open: true,
      onClose: () => {
        if (!busy) onClose();
      },
      title: "\u5220\u9664\u65B9\u6848",
      description: "\u5220\u9664\u4F1A\u79FB\u9664\u65B9\u6848\u5143\u6570\u636E\u3001\u6807\u9898\u8282\u70B9\u4E0E\u7D22\u5F15\uFF0C\u5E76\u843D\u4E00\u7B14\u9762\u677F\u8BC1\u636E\u5361\u3002",
      closeLabel: "\u5173\u95ED\u5220\u9664\u786E\u8BA4",
      footer: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-dialog-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { size: "sm", variant: "outline", disabled: busy, onClick: onClose, children: "\u53D6\u6D88" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "gpl-danger-button", type: "button", disabled: busy, onClick: () => void remove(), children: busy ? "\u5220\u9664\u4E2D" : "\u786E\u8BA4\u5220\u9664" })
      ] }),
      children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-dialog-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          "\u786E\u5B9A\u5220\u9664\u300A",
          target.Title,
          "\u300B\u5417\uFF1F"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-code", children: [
          target.Sections,
          " \u4E2A\u6807\u9898\u8282\u70B9 \xB7 ",
          formatChars(target.Chars)
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: "\u539F\u6587\u4EF6\u4E0D\u53D7\u5F71\u54CD\uFF0C\u9700\u8981\u65F6\u53EF\u4EE5\u91CD\u65B0\u5F55\u5165\u3002\u5220\u9664\u4E0D\u53EF\u6062\u590D\uFF1A\u8BC1\u636E\u5361\u53EA\u8BB0\u5F55\u5220\u9664\u4E8B\u5B9E\uFF0C\u9762\u677F\u4E0E\u4F1A\u8BDD\u90FD\u6CA1\u6709\u56DE\u6EDA\u53E3\u3002" }),
        error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-error", role: "alert", children: error })
      ] })
    }
  );
}
function ProposalLaunch() {
  const launched = (0, import_react2.useRef)(false);
  (0, import_react2.useEffect)(() => {
    if (launched.current) return;
    launched.current = true;
    startProposalConversation();
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: ROOT_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-launch", "aria-label": "\u6B63\u5728\u6253\u5F00\u65B9\u6848\u65B0\u4F1A\u8BDD" })
  ] });
}
function ProposalPanel({ embedded = false, launchTarget = null, onHome, sessionId } = {}) {
  const [tab, setTab] = (0, import_react2.useState)("archive");
  const [refreshKey, setRefreshKey] = (0, import_react2.useState)(0);
  const [proposals, setProposals] = (0, import_react2.useState)([]);
  const [phase, setPhase] = (0, import_react2.useState)("loading");
  const [error, setError] = (0, import_react2.useState)("");
  const [notice, setNotice] = (0, import_react2.useState)("");
  const [editTarget, setEditTarget] = (0, import_react2.useState)(null);
  const [deleteTarget, setDeleteTarget] = (0, import_react2.useState)(null);
  const [openTarget, setOpenTarget] = (0, import_react2.useState)(launchTarget);
  const flash = (0, import_react2.useCallback)((text) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 3200);
  }, []);
  const load = (0, import_react2.useCallback)(async (silent = false) => {
    if (!silent) setPhase("loading");
    setError("");
    try {
      const payload = await api("/proposals");
      setProposals(payload.proposals || []);
      setPhase("ready");
    } catch (reason) {
      setError(messageOf2(reason));
      if (!silent) setPhase("failed");
    }
  }, []);
  (0, import_react2.useEffect)(() => {
    void load();
  }, [load]);
  (0, import_react2.useEffect)(() => {
    if (!launchTarget) return;
    setOpenTarget(launchTarget);
    setTab("archive");
  }, [launchTarget?.nonce]);
  const refresh = () => {
    setRefreshKey((value) => value + 1);
    void load(true);
  };
  const onTabKeyDown = (event, index) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % TAB_META.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TAB_META.length) % TAB_META.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TAB_META.length - 1;
    else return;
    event.preventDefault();
    const target = TAB_META[next];
    setTab(target.key);
    requestAnimationFrame(() => document.querySelector(`[data-gpl-tab="${target.key}"]`)?.focus());
  };
  const openSearchHit = (hit) => {
    setOpenTarget({
      name: hit.proposalName,
      sectionId: hit.sectionId,
      terms: hit.matched || [],
      nonce: Date.now()
    });
    setTab("archive");
  };
  const totalSections = proposals.reduce((sum, proposal) => sum + proposal.Sections, 0);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: ROOT_CSS }),
    embedded && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("style", { children: HOME_CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "gpl-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-brand", children: [
        embedded && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "gph-back", onClick: onHome, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronRightOutlineRegular, { size: 11, style: { transform: "rotate(180deg)" } }),
          "\u9996\u9875"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconFolderOpenOutlineRegular, { size: 19 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-brand-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-title", children: "\u65B9\u6848\u5E93" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "gpl-live", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCheckCircleOutlineRegular, { size: 12 }),
            "\u672C\u5730\u6863\u6848 \xB7 ",
            formatNumber(proposals.length),
            " \u4EFD / ",
            formatNumber(totalSections),
            " \u8282"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("nav", { className: "gpl-tabs", role: "tablist", "aria-label": "\u65B9\u6848\u5E93\u529F\u80FD", children: TAB_META.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
        "button",
        {
          type: "button",
          role: "tab",
          className: "gpl-tab",
          "data-gpl-tab": item.key,
          "aria-selected": tab === item.key,
          tabIndex: tab === item.key ? 0 : -1,
          title: item.hint,
          onClick: () => setTab(item.key),
          onKeyDown: (event) => onTabKeyDown(event, index),
          children: [
            item.icon,
            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: item.label }),
            item.key === "archive" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-tab-count", children: proposals.length })
          ]
        },
        item.key
      )) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "gpl-header-actions", children: [
        error && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "gpl-header-error", role: "alert", title: error, children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          import_dsh_client_ui_primitives3.Button,
          {
            size: "sm",
            variant: "outline",
            icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconRefreshOutlineRegular, { size: 13, className: phase === "loading" ? "gpl-spin" : void 0 }),
            disabled: phase === "loading",
            onClick: refresh,
            children: "\u5237\u65B0"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("main", { className: "gpl-content", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { hidden: tab !== "archive", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        ArchiveWorkspace,
        {
          proposals,
          phase,
          error,
          refreshKey,
          openTarget,
          onTargetConsumed: () => setOpenTarget(null),
          onReload: () => void load(),
          onEdit: (proposal) => setEditTarget({
            proposal,
            title: proposal.Title,
            projectType: proposal.ProjectType,
            year: proposal.Year,
            summary: proposal.Summary,
            workspace: proposal.Workspace
          }),
          onDelete: setDeleteTarget
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { hidden: tab !== "search", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SearchWorkspace, { proposals, onOpenHit: openSearchHit }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { hidden: tab !== "artifacts", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        ArtifactsView,
        {
          sessionId,
          refreshKey,
          onPreview: (path) => previewArtifactInSidebar(sessionId, path)
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { hidden: tab !== "index", style: { height: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(IndexWorkspace, { proposals, refreshKey }) }),
      notice && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "gpl-notice", role: "status", children: notice })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      EditDialog,
      {
        target: editTarget,
        onClose: () => setEditTarget(null),
        onSaved: (name, message) => {
          setEditTarget(null);
          flash(message);
          void load(true);
          setOpenTarget({ name, sectionId: 0, terms: [], nonce: Date.now() });
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      DeleteDialog,
      {
        target: deleteTarget,
        onClose: () => setDeleteTarget(null),
        onDeleted: (message) => {
          const deletedName = deleteTarget?.Name;
          setDeleteTarget(null);
          flash(message);
          void load(true);
          if (deletedName) {
            const fallback = proposals.find((proposal) => proposal.Name !== deletedName);
            if (fallback) setOpenTarget({ name: fallback.Name, sectionId: 0, terms: [], nonce: Date.now() });
          }
        }
      }
    )
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("svg", { width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("path", { d: "M7 3h8l4 4v14H7V3Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("path", { d: "M15 3v4h4" }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("path", { d: "M10 12h6 M10 16h6" })
  ] });
}
var gateCtx = null;
var disposeDbTab = null;
function previewArtifactInSidebar(sessionId, path) {
  if (!sessionId || gateCtx === null) return;
  try {
    const right = gateCtx.get?.("sidebarRight") ?? gateCtx.sidebarRight;
    right?.openResource(sessionFileAddress(sessionId, path));
  } catch (error) {
    console.warn("[gaea-proposal] open artifact preview failed:", error);
  }
}
function startProposalConversation() {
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
    const preferred = items.find((row) => Array.isArray(assignments[row.workspaceId]) && assignments[row.workspaceId].includes("\u65B9\u6848")) || items.find((row) => /方案|技术标|标书/.test(`${row.title || ""} ${row.path || ""}`)) || items[0];
    workspace.startSession(preferred?.workspaceId, { agentPreset: "proposal" });
    return true;
  } catch (error) {
    console.warn("[gaea-proposal] start proposal conversation failed:", error);
    return false;
  }
}
function syncProposalDbTab(visible) {
  if (gateCtx === null) return;
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: "conversation.view", id: "proposal-db", order: 36, label: () => "\u65B9\u6848\u5E93" },
      ProposalPanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function ProposalTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== void 0 ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  });
  (0, import_react2.useEffect)(() => {
    syncProposalDbTab(preset === "proposal");
  }, [preset, sessionId]);
  return null;
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ProposalLaunch));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 41, label: "\u65B9\u6848" }, PanelIcon)
  );
  gateCtx = ctx;
  ctx.slots.inject(
    "conversation.session.header.actions",
    () => ctx.slots.register({ name: "conversation.session.header.actions", id: "proposal-db-gate", order: 901 }, ProposalTabGate)
  );
}
var inject = ["slots", "uiWorkspace"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_PROPOSAL_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
