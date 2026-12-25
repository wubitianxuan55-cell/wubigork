window.__ModuleLoader__.load({ id: 'gaea-memory', factory: (require) => {
  (window).__GAEA_MEMORY__ = ((window).__GAEA_MEMORY__ || 0) + 1;
  var module = { exports: {} };
  var exports = module.exports;
  try {
  (function (require, module, exports) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// plugins/gaea-memory/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = __toESM(require("react"), 1);
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-memory";
var ROUTE = "/api/gaea-memory";
async function rpc(endpoint, payload) {
  const res = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload ?? {} })
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error("\u54CD\u5E94\u4E0D\u662F JSON");
  if (json.ok) return json.value;
  throw new Error(json.error && json.error.message || "\u8BF7\u6C42\u5931\u8D25");
}
var ORIGIN_LABEL = { manual: "\u624B\u5199", agent: "\u6A21\u578B\u5B58\u5165", imported: "\u5BFC\u5165" };
var PRIVACY_KEY = "gaea.v5.memory.privacy.v1";
var SHELF_TIMEOUT_MS = 2500;
var ADULT_LEVEL_SAFE = "\u5168\u5E74\u9F84";
function loadPrivacyMasked() {
  try {
    const value = JSON.parse(localStorage.getItem(PRIVACY_KEY) || "{}");
    return value.masked !== false;
  } catch {
    return true;
  }
}
function savePrivacyMasked(masked) {
  try {
    localStorage.setItem(PRIVACY_KEY, JSON.stringify({ masked }));
  } catch {
  }
}
function normPathKey(path) {
  return path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}
function isRestrictedEntry(entry, levels) {
  if (entry.mode !== "wenxue" || entry.level !== "workspace") return false;
  const byPath = entry.wsPath ? levels.byPath[normPathKey(entry.wsPath)] : void 0;
  const level = byPath !== void 0 ? byPath : entry.wsName ? levels.byName[entry.wsName] : void 0;
  return level === void 0 || level === "" ? true : level !== ADULT_LEVEL_SAFE;
}
var TYPE_OPTIONS = [
  { id: "user", label: "\u7528\u6237" },
  { id: "feedback", label: "\u53CD\u9988" },
  { id: "project", label: "\u9879\u76EE" },
  { id: "reference", label: "\u8D44\u6E90" }
];
function fmtDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const now = /* @__PURE__ */ new Date();
  const opts = d.getFullYear() === now.getFullYear() ? { month: "2-digit", day: "2-digit" } : { year: "numeric", month: "2-digit", day: "2-digit" };
  return d.toLocaleDateString("zh-CN", opts);
}
function splitNote(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const title = (lines[0] || "").trim();
  const rest = lines.slice(1);
  while (rest.length && !rest[0].trim()) rest.shift();
  let summary = (rest[0] || "").trim();
  let body = rest.slice(1).join("\n").replace(/^\n+|\n+$/g, "");
  if (!body && summary) {
    body = summary;
    summary = title;
  }
  return { title, summary, body };
}
function renderInlineMarkdown(text) {
  return text.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: part.slice(2, -2) }, index);
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: part.slice(1, -1) }, index);
    }
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.default.Fragment, { children: part }, index);
  });
}
function renderMemoryBody(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let key = 0;
  let paragraph = [];
  let list = null;
  let quote = [];
  let code = null;
  const pushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: paragraph.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_react.default.Fragment, { children: [
        index > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
        renderInlineMarkdown(line)
      ] }, index)) }, ++key)
    );
    paragraph = [];
  };
  const pushList = () => {
    if (!list) return;
    const items = list.items.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: renderInlineMarkdown(item) }, index));
    blocks.push(list.ordered ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { children: items }, ++key) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: items }, ++key));
    list = null;
  };
  const pushQuote = () => {
    if (!quote.length) return;
    blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("blockquote", { children: quote.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_react.default.Fragment, { children: [
      index > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
      renderInlineMarkdown(line)
    ] }, index)) }, ++key));
    quote = [];
  };
  const pushCode = () => {
    if (code === null) return;
    blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gm-md-pre", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: code.join("\n") }) }, ++key));
    code = null;
  };
  const flush = () => {
    pushParagraph();
    pushList();
    pushQuote();
  };
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) {
      flush();
      if (code === null) code = [];
      else pushCode();
      continue;
    }
    if (code !== null) {
      code.push(raw);
      continue;
    }
    if (!raw.trim()) {
      flush();
      continue;
    }
    const heading = raw.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flush();
      const content = renderInlineMarkdown(heading[2].trim());
      if (heading[1].length === 1) blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: content }, ++key));
      else if (heading[1].length === 2) blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: content }, ++key));
      else blocks.push(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h5", { children: content }, ++key));
      continue;
    }
    const unordered = raw.match(/^\s*[-*+]\s+(.+)$/);
    if (unordered) {
      pushParagraph();
      pushQuote();
      if (list && list.ordered) pushList();
      if (!list) list = { ordered: false, items: [] };
      list.items.push(unordered[1]);
      continue;
    }
    const ordered = raw.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ordered) {
      pushParagraph();
      pushQuote();
      if (list && !list.ordered) pushList();
      if (!list) list = { ordered: true, items: [] };
      list.items.push(ordered[1]);
      continue;
    }
    const quoted = raw.match(/^\s*>\s?(.*)$/);
    if (quoted) {
      pushParagraph();
      pushList();
      quote.push(quoted[1]);
      continue;
    }
    pushList();
    pushQuote();
    paragraph.push(raw.trim());
  }
  pushCode();
  flush();
  return blocks;
}
function IconBase({ size = 16, className, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "svg",
    {
      className,
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      children
    }
  );
}
function IconPin({ size = 13, className }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, className, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 15v5" })
  ] });
}
function IconChevron({ open, size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { size, className: "gm-chevron" + (open ? " is-open" : ""), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m9 6 6 6-6 6" }) });
}
function IconMark({ size = 24 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 8.5h10M7 12h10M7 15.5h5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "16.6", cy: "15.5", r: "0.9", fill: "currentColor", stroke: "none" })
  ] });
}
function IconSearch({ size = 17 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10.8", cy: "10.8", r: "6.3" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m15.5 15.5 4.1 4.1" })
  ] });
}
function IconPlus({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { size, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 5v14M5 12h14" }) });
}
function IconRefresh({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { size, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M19 8.5V4m0 0h-4.5M19 4l-3 3a7 7 0 1 0 1.6 7.4" }) });
}
function IconClose({ size = 17 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { size, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6 6 12 12M18 6 6 18" }) });
}
function IconBook({ size = 24 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 5.8A2.8 2.8 0 0 1 7.3 3H11a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H7.3a2.8 2.8 0 0 0-2.8 2.8V5.8Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M19.5 5.8A2.8 2.8 0 0 0 16.7 3H15a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h1.7a2.8 2.8 0 0 1 2.8 2.8V5.8Z" })
  ] });
}
function IconEye({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M2.8 12s3.3-5.6 9.2-5.6S21.2 12 21.2 12s-3.3 5.6-9.2 5.6S2.8 12 2.8 12Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "2.6" })
  ] });
}
function IconWarning({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 9v4.5M12 17h.01" })
  ] });
}
function IconShield({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 2.8 20 6v5.2c0 4.9-3.2 8.6-8 10-4.8-1.4-8-5.1-8-10V6l8-3.2Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.2 11.8l2 2 3.6-3.9" })
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { size: 18, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 8.5h10M7 12h10M7 15.5h5" })
  ] });
}
function EntryCard({ entry, selected, badge, restricted, masked, onSelect }) {
  const invalid = entry.status === "invalid";
  const archived = entry.status === "archived";
  const hidden = !!restricted && !!masked;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      className: "gm-card is-" + entry.level + (selected ? " is-selected" : "") + (invalid ? " is-invalid" : "") + (archived ? " is-archived" : "") + (hidden ? " is-masked" : ""),
      "data-key": entry.key,
      "aria-pressed": selected,
      "aria-label": hidden ? `\u9650\u5236\u7EA7\u8BB0\u5FC6\uFF0C\u5DF2\u906E\u853D\uFF08${entry.wsName}\uFF09` : void 0,
      onClick: () => onSelect(entry.key),
      children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: hidden ? "\u9650\u5236\u7EA7\u8BB0\u5FC6" : entry.title }),
          hidden && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state is-restricted", children: "\u9650\u5236\u7EA7 \xB7 \u5DF2\u906E\u853D" }),
          entry.pinned && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-pin", title: "\u56FA\u5316\uFF1A\u6B63\u6587\u8FDB\u6BCF\u573A\u4F1A\u8BDD\u7684\u8BB0\u5FC6\u5757", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconPin, {}),
            "\u56FA\u5316"
          ] }),
          invalid && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state", children: "\u5DF2\u5931\u6548" }),
          archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state", children: "\u56DE\u6536\u7AD9" })
        ] }),
        !hidden && entry.summary && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-card-summary", children: entry.summary }),
        hidden && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-summary", children: [
          "\u5185\u5BB9\u5DF2\u906E\u853D \xB7 \u6210\u4EBA\u6863\u4E66\u7C4D\u300C",
          entry.wsName,
          "\u300D\u7684\u8BB0\u5FC6\uFF0C\u70B9\u79C1\u9690\u5F00\u5173\u663E\u793A"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-card-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.typeLabel }),
          badge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.level === "workspace" ? "\u5DE5\u4F5C\u7A7A\u95F4 \xB7 " + entry.wsName : entry.levelLabel }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: ORIGIN_LABEL[entry.origin] || entry.origin }),
          entry.useCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u7528\u8FC7 ",
            entry.useCount,
            " \u6B21"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u66F4\u65B0 ",
            fmtDate(entry.updated)
          ] }),
          invalid && entry.invalidReason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-state-reason", children: entry.invalidReason })
        ] })
      ] })
    }
  );
}
function MemoryPanel() {
  const [inv, setInv] = (0, import_react.useState)(null);
  const [status, setStatus] = (0, import_react.useState)(null);
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [selected, setSelected] = (0, import_react.useState)(null);
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [query, setQuery] = (0, import_react.useState)("");
  const [hits, setHits] = (0, import_react.useState)(null);
  const [searching, setSearching] = (0, import_react.useState)(false);
  const [viewFilter, setViewFilter] = (0, import_react.useState)("all");
  const [collapsed, setCollapsed] = (0, import_react.useState)({});
  const [composer, setComposer] = (0, import_react.useState)(null);
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [moving, setMoving] = (0, import_react.useState)(false);
  const [invalidating, setInvalidating] = (0, import_react.useState)(false);
  const [purgeKey, setPurgeKey] = (0, import_react.useState)(null);
  const [previewMode, setPreviewMode] = (0, import_react.useState)("");
  const [previewWs, setPreviewWs] = (0, import_react.useState)("");
  const [preview, setPreview] = (0, import_react.useState)(null);
  const [previewOpen, setPreviewOpen] = (0, import_react.useState)(false);
  const [moveLevel, setMoveLevel] = (0, import_react.useState)("global");
  const [moveMode, setMoveMode] = (0, import_react.useState)("");
  const [moveWs, setMoveWs] = (0, import_react.useState)("");
  const [privacyMasked, setPrivacyMasked] = (0, import_react.useState)(loadPrivacyMasked);
  const [bookLevels, setBookLevels] = (0, import_react.useState)({ byPath: {}, byName: {} });
  const [revealed, setRevealed] = (0, import_react.useState)({});
  const [previewRevealed, setPreviewRevealed] = (0, import_react.useState)(false);
  const seq = (0, import_react.useRef)(0);
  const selectedRef = (0, import_react.useRef)(null);
  const searchRef = (0, import_react.useRef)(null);
  const fail = (e) => setError(String(e && e.message || e));
  const reload = (0, import_react.useCallback)(async () => {
    const n = ++seq.current;
    try {
      const next = await rpc("inventory");
      if (n !== seq.current) return;
      setInv(next);
      setError("");
      rpc("status").then((s) => {
        if (n === seq.current) setStatus(s);
      }).catch(() => {
      });
      if (selectedRef.current) {
        rpc("read", { key: selectedRef.current }).then((r) => {
          if (n === seq.current) setDetail(r.entry);
        }).catch(() => {
        });
      }
    } catch (e) {
      if (n === seq.current) fail(e);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void reload();
  }, [reload]);
  (0, import_react.useEffect)(() => {
    if (!inv?.entries?.some((e) => e.mode === "wenxue" && e.level === "workspace")) return;
    let alive = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), SHELF_TIMEOUT_MS);
    void (async () => {
      try {
        const res = await fetch("/gaea/wapi/shelf", { signal: controller.signal });
        if (!res.ok || !alive) return;
        const data = await res.json().catch(() => null);
        const byPath = {};
        const byName = {};
        for (const b of data?.books || []) {
          if (!b) continue;
          if (typeof b.path === "string" && b.path) byPath[normPathKey(b.path)] = typeof b.adultLevel === "string" ? b.adultLevel : "";
          if (typeof b.name === "string" && b.name) byName[b.name] = typeof b.adultLevel === "string" ? b.adultLevel : "";
        }
        if (alive) setBookLevels({ byPath, byName });
      } catch {
      }
    })();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [inv?.entries]);
  const restrictedOf = (0, import_react.useCallback)((e) => isRestrictedEntry(e, bookLevels), [bookLevels]);
  const togglePrivacy = (0, import_react.useCallback)(() => {
    setPrivacyMasked((on) => {
      savePrivacyMasked(!on);
      return !on;
    });
    setRevealed({});
    setPreviewRevealed(false);
  }, []);
  const revealEntry = (0, import_react.useCallback)((key) => setRevealed((prev) => ({ ...prev, [key]: true })), []);
  (0, import_react.useEffect)(() => {
    const q = query.trim();
    if (!q) {
      setHits(null);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      rpc("search", { query: q }).then((r) => {
        if (alive) {
          setHits(r.hits);
          setError("");
        }
      }).catch((e) => {
        if (alive) fail(e);
      }).finally(() => {
        if (alive) setSearching(false);
      });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);
  (0, import_react.useEffect)(() => {
    const onKey = (event) => {
      const target = event.target;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (!typing && event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (event.key === "Escape") {
        if (composer) setComposer(null);
        else if (event.target === searchRef.current && query) setQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [composer, query]);
  const openEntry = (0, import_react.useCallback)(async (key) => {
    selectedRef.current = key;
    setSelected(key);
    setEditing(false);
    setMoving(false);
    setInvalidating(false);
    setPurgeKey(null);
    try {
      const r = await rpc("read", { key });
      setDetail(r.entry);
    } catch (e) {
      setDetail(null);
      fail(e);
    }
  }, []);
  const tree = (0, import_react.useMemo)(() => {
    const live = (inv?.entries || []).filter((e) => e.status !== "archived");
    const all = live.filter((e) => {
      if (viewFilter === "pinned") return e.pinned;
      if (viewFilter === "invalid") return e.status === "invalid";
      return true;
    });
    const globalEntries = all.filter((e) => e.level === "global");
    const byMode = /* @__PURE__ */ new Map();
    for (const e of all) {
      if (e.level === "global") continue;
      let node = byMode.get(e.mode);
      if (!node) {
        node = { modeEntries: [], workspaces: /* @__PURE__ */ new Map() };
        byMode.set(e.mode, node);
      }
      if (e.level === "mode") node.modeEntries.push(e);
      else {
        const list = node.workspaces.get(e.ws) || [];
        list.push(e);
        node.workspaces.set(e.ws, list);
      }
    }
    const order = new Map((inv?.modes || []).map((m, i) => [m.mode, i]));
    const label = new Map((inv?.modes || []).map((m) => [m.mode, m.label]));
    const modes = [...byMode.entries()].sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99) || a[0].localeCompare(b[0])).map(([mode, node]) => ({
      mode,
      label: label.get(mode) || mode,
      modeEntries: node.modeEntries,
      workspaces: [...node.workspaces.entries()].map(([ws, entries]) => ({
        ws,
        entries,
        name: entries[0]?.wsName || ws,
        path: entries[0]?.wsPath || ""
      })).sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
    }));
    const archived = viewFilter === "all" ? (inv?.entries || []).filter((e) => e.status === "archived") : [];
    return { globalEntries, modes, archived };
  }, [inv, viewFilter]);
  const counts = (0, import_react.useMemo)(() => {
    const all = inv?.entries || [];
    const live = all.filter((e) => e.status !== "archived");
    return {
      live: live.length,
      global: live.filter((e) => e.level === "global").length,
      mode: live.filter((e) => e.level === "mode").length,
      workspace: live.filter((e) => e.level === "workspace").length,
      archived: all.filter((e) => e.status === "archived").length,
      pinned: live.filter((e) => e.pinned).length,
      invalid: live.filter((e) => e.status === "invalid").length,
      modesWithItems: new Set(live.filter((e) => e.mode).map((e) => e.mode)).size,
      restricted: live.filter((e) => isRestrictedEntry(e, bookLevels)).length
    };
  }, [inv, bookLevels]);
  const toggle = (id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));
  const isOpen = (id) => !collapsed[id];
  const act = async (fn, done) => {
    try {
      await fn();
      setNotice(done);
      await reload();
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };
  const startComposer = (init) => {
    setError("");
    setNotice("");
    setPreviewOpen(false);
    setComposer({
      level: "global",
      mode: inv?.modes[0]?.mode || "",
      ws: "",
      wsPath: "",
      text: "",
      type: "project",
      pinned: false,
      name: "",
      tags: "",
      near: null,
      error: "",
      busy: false,
      ...init
    });
  };
  const patchComposer = (patch) => setComposer((c) => c ? { ...c, ...patch } : c);
  const submitComposer = async (force = false) => {
    if (!composer) return;
    const { title, summary, body } = splitNote(composer.text);
    if (!title || !body) {
      patchComposer({ error: "\u4FBF\u7B7E\u81F3\u5C11\u8981\u4E24\u884C\uFF1A\u7B2C\u4E00\u884C\u6807\u9898\uFF0C\u5176\u4F59\u662F\u6B63\u6587\u3002" });
      return;
    }
    patchComposer({ busy: true, error: "" });
    try {
      const r = await rpc("save", {
        level: composer.level,
        mode: composer.mode,
        ws: composer.ws === "__new__" ? "" : composer.ws,
        wsPath: composer.ws === "__new__" ? composer.wsPath : "",
        name: composer.name,
        title,
        description: summary || title,
        body,
        type: composer.type,
        tags: composer.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        pinned: composer.pinned,
        force
      });
      if (!r.saved) {
        patchComposer({ near: r.near, busy: false });
        return;
      }
      setComposer(null);
      setNotice("\u5DF2\u5B58\u8BB0\u5FC6\u300C" + r.entry.title + "\u300D");
      await reload();
      await openEntry(r.entry.key);
    } catch (e) {
      patchComposer({ error: String(e && e.message || e), busy: false });
    }
  };
  const saveEdit = async () => {
    if (!detail) return;
    const title = document.getElementById("gm-edit-title")?.value ?? detail.title;
    const summary = document.getElementById("gm-edit-summary")?.value ?? detail.summary;
    const body = document.getElementById("gm-edit-body")?.value ?? detail.body;
    const tags = document.getElementById("gm-edit-tags")?.value ?? detail.tags.join(", ");
    const ok = await act(() => rpc("update", {
      key: detail.key,
      title,
      summary,
      body,
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
    }), "\u5DF2\u4FDD\u5B58\u4FEE\u6539");
    if (ok) setEditing(false);
  };
  const runPreview = async () => {
    try {
      const ws = inv?.workspaces.find((w) => w.mode === previewMode && w.ws === previewWs);
      const r = await rpc("preview", { mode: previewMode, wsPath: ws?.path || "" });
      setPreview(r);
      setError("");
    } catch (e) {
      fail(e);
    }
  };
  const closeInspector = () => {
    if (composer) {
      setComposer(null);
      return;
    }
    if (selected) {
      selectedRef.current = null;
      setSelected(null);
      setDetail(null);
      setEditing(false);
      setMoving(false);
      setInvalidating(false);
      setPurgeKey(null);
      return;
    }
    setPreviewOpen(false);
  };
  const arms = status ? [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: status.embed },
    { name: "\u7CBE\u6392", arm: status.rerank }
  ] : [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } },
    { name: "\u7CBE\u6392", arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } }
  ];
  const inspectorActive = Boolean(composer || selected || previewOpen);
  const detailScope = detail ? (detail.level === "workspace" ? "\u5DE5\u4F5C\u7A7A\u95F4 \xB7 " + detail.wsName : detail.levelLabel) + (detail.mode ? " \xB7 " + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : "") : "";
  const detailRestricted = detail ? restrictedOf(detail) : false;
  const detailHidden = !!detail && detailRestricted && privacyMasked && !revealed[detail.key];
  const detailLevelText = detail && detail.wsName ? bookLevels.byName[detail.wsName] || bookLevels.byPath[normPathKey(detail.wsPath || "")] : "";
  const previewRestrictedCount = preview ? preview.visible.filter((e) => restrictedOf(e)).length : 0;
  const previewMasked = !!preview && previewRestrictedCount > 0 && privacyMasked && !previewRevealed;
  const renderCard = (e, badge = false) => {
    const restricted = restrictedOf(e);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      EntryCard,
      {
        entry: e,
        badge,
        restricted,
        masked: privacyMasked,
        selected: selected === e.key,
        onSelect: (k) => void openEntry(k)
      },
      e.key
    );
  };
  const groupHead = (id, title, count, onAdd) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-group-head", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-group-toggle", "aria-expanded": isOpen(id), onClick: () => toggle(id), children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconChevron, { open: isOpen(id) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: count })
    ] }),
    onAdd && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet gm-group-add", onClick: onAdd, children: "\u8BB0\u4E00\u6761\u5230\u8FD9\u91CC" })
  ] });
  const filterOptions = [
    { id: "all", label: "\u5168\u90E8\u5728\u7528", count: counts.live },
    { id: "pinned", label: "\u5DF2\u56FA\u5316", count: counts.pinned },
    { id: "invalid", label: "\u5DF2\u5931\u6548", count: counts.invalid }
  ];
  const visibleCount = tree.globalEntries.length + tree.modes.reduce((sum, m) => sum + m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0), 0) + tree.archived.length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-root" + (inspectorActive ? " has-inspector" : ""), children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: STYLES }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", { className: "gm-skip", href: "#gm-memory-index", children: "\u8DF3\u5230\u8BB0\u5FC6\u5217\u8868" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gm-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-identity", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconMark, {}) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-id-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-title-line", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u8BB0\u5FC6\u5E93" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-seal", children: "\u4E09\u5C42\u9694\u79BB" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5168\u5C40 \u2192 \u6A21\u5F0F \u2192 \u5DE5\u4F5C\u7A7A\u95F4\uFF1B\u4E00\u6761\u8BB0\u5FC6\u4E00\u4E2A Markdown \u6587\u4EF6\u3002\u4F1A\u8BDD\u53EF\u89C1\u8303\u56F4\uFF1A\u5168\u5C40 + \u672C\u6A21\u5F0F + \u672C\u5DE5\u4F5C\u7A7A\u95F4\u3002" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-head-actions", children: [
        inv && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-revision", title: inv.root, children: [
          "\u672C\u5730\u7D22\u5F15 \xB7 r",
          inv.revision
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "gm-btn" + (privacyMasked ? " is-soft" : ""),
            "aria-pressed": privacyMasked,
            title: counts.restricted > 0 ? privacyMasked ? `${counts.restricted} \u6761\u9650\u5236\u7EA7\u8BB0\u5FC6\u5DF2\u906E\u853D\uFF1B\u70B9\u5F00\u76F4\u63A5\u663E\u793A` : "\u9650\u5236\u7EA7\u8BB0\u5FC6\u6B63\u5728\u76F4\u63A5\u663E\u793A\uFF1B\u70B9\u5F00\u91CD\u65B0\u906E\u853D" : "\u6587\u5B66\u9650\u5236\u7EA7\uFF08\u6210\u4EBA\u6863\uFF09\u4E66\u7C4D\u7684\u8BB0\u5FC6\u9ED8\u8BA4\u906E\u853D\uFF1B\u5F53\u524D\u6CA1\u6709\u9700\u8981\u906E\u853D\u7684\u6761\u76EE",
            onClick: togglePrivacy,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconShield, {}),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-btn-label", children: privacyMasked ? counts.restricted > 0 ? `\u79C1\u5BC6\u4FDD\u62A4 \xB7 ${counts.restricted} \u6761\u5DF2\u906E\u853D` : "\u79C1\u5BC6\u4FDD\u62A4 \xB7 \u5F00" : "\u79C1\u5BC6\u4FDD\u62A4 \xB7 \u5173" })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-btn gm-refresh", "aria-label": "\u5237\u65B0\u8BB0\u5FC6\u5E93", title: "\u5237\u65B0", onClick: () => void reload(), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconRefresh, {}),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-btn-label", children: "\u5237\u65B0" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-btn is-primary", onClick: () => startComposer(), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconPlus, {}),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BB0\u4E00\u6761" })
        ] })
      ] })
    ] }),
    (notice || error) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-alerts", children: [
      notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-notice", role: "status", children: notice }),
      error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-error", role: "alert", children: [
        "\u51FA\u9519\uFF1A",
        error
      ] })
    ] }),
    !inv && !error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-loading", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u8BB0\u5FC6\u5E93", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-loading-rail", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-total" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-short" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-loading-main", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-search" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row is-short" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-loading-reader", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-reader-icon" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-short" })
      ] })
    ] }),
    inv && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-workspace", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gm-rail", "aria-label": "\u9986\u85CF\u4E0E\u68C0\u7D22\u72B6\u6001", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-overview", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u9986\u85CF" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-rail-total", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.live }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6761\u5728\u7528\u8BB0\u5FC6" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-metrics", role: "status", "aria-live": "polite", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.live }),
              " \u5728\u7528"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5168\u5C40" }),
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.global })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6A21\u5F0F" }),
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.mode })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.workspace })
            ] }),
            counts.archived > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u56DE\u6536\u7AD9" }),
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.archived })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-filters", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u6D4F\u89C8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-filter-list", role: "group", "aria-label": "\u8BB0\u5FC6\u7B5B\u9009", children: filterOptions.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-filter" + (viewFilter === f.id ? " is-active" : ""),
              "aria-pressed": viewFilter === f.id,
              onClick: () => setViewFilter(f.id),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: f.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-filter-count", children: f.count })
              ]
            },
            f.id
          )) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-engine", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u68C0\u7D22\u72B6\u6001" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-arms", children: [
            arms.map(({ name, arm }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "span",
              {
                className: "gm-chip is-arm" + (arm.on && arm.ready ? " is-on" : ""),
                title: arm.reason || arm.baseUrl || (arm.lastError || ""),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gm-arm-dot", "aria-hidden": "true" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                    name,
                    " ",
                    arm.model || "\u672A\u7ED1\u5B9A",
                    arm.on && !arm.ready ? "\uFF08\u672A\u5C31\u7EEA" + (status ? "" : "\u2026") + "\uFF09" : ""
                  ] })
                ]
              },
              name
            )),
            (status?.pendingVectors || inv.pendingVectors || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip gm-pending", children: [
              "\u5F85\u5411\u91CF\u5316 ",
              status?.pendingVectors ?? inv.pendingVectors
            ] }),
            (inv.problems.length || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-chip is-warn", title: inv.problems.map((p) => p.file + "\uFF1A" + p.reason).join("\n"), children: [
              "\u6709 ",
              inv.problems.length,
              " \u4E2A\u6587\u4EF6\u8BFB\u4E0D\u51FA"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-rail-foot", title: inv.root, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BB0\u5FC6\u6839" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: inv.root })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gm-main", id: "gm-memory-index", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-main-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconSearch, {}),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              ref: searchRef,
              type: "search",
              "aria-label": "\u641C\u7D22\u8BB0\u5FC6",
              placeholder: "\u641C\u7D22\u6807\u9898\u3001\u6458\u8981\u4E0E\u6B63\u6587",
              value: query,
              onChange: (e) => setQuery(e.target.value)
            }
          ),
          query && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet gm-clear", onClick: () => setQuery(""), children: "\u6E05\u9664" }),
          searching ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-search-state", children: "\u68C0\u7D22\u4E2D\u2026" }) : !query && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { title: "\u6309 / \u805A\u7126\u68C0\u7D22", children: "/" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-main-scroll", children: [
          hits && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-results", "aria-label": "\u68C0\u7D22\u7ED3\u679C", "aria-busy": searching, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-content-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-kicker", children: "\u68C0\u7D22\u7ED3\u679C" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "gm-section-title", children: searching ? "\u68C0\u7D22\u4E2D\u2026" : `\u300C${query.trim()}\u300D\u7684\u547D\u4E2D ${hits.length} \u6761` })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-note", children: "\u5B57\u9762\u5339\u914D + \u672C\u5730\u5411\u91CF\u878D\u5408" })
            ] }),
            hits.length === 0 && !searching && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-no-results", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-no-results-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconSearch, { size: 22 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6CA1\u6709\u76F8\u5173\u7684\u8BB0\u5FC6" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u8BD5\u8BD5\u66F4\u77ED\u7684\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u68C0\u7D22\u540E\u6309\u5C42\u7EA7\u6D4F\u89C8\u3002" })
              ] })
            ] }),
            hits.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-hit-list", children: hits.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-hit", children: [
              renderCard(h, true),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "span",
                {
                  className: "gm-score",
                  title: `\u878D\u5408\u5206 ${h.score} \xB7 \u5411\u91CF\u4F59\u5F26 ${h.dense} \xB7 \u5B57\u9762\u547D\u4E2D ${h.coverage}${h.reranked ? " \xB7 \u5DF2\u7CBE\u6392" : ""}`,
                  children: [
                    h.reranked ? "\u7CBE\u6392" : "\u76F8\u5173\u5EA6",
                    " ",
                    h.reranked ? h.score.toFixed(2) : h.dense > 0 ? h.dense.toFixed(2) : h.coverage.toFixed(2)
                  ]
                }
              )
            ] }, h.key)) })
          ] }),
          !hits && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-tree", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-content-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-kicker", children: viewFilter === "all" ? "\u4E09\u5C42\u76EE\u5F55" : "\u7B5B\u9009\u89C6\u56FE" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "gm-section-title", children: viewFilter === "all" ? "\u5168\u90E8\u8BB0\u5FC6" : viewFilter === "pinned" ? "\u5DF2\u56FA\u5316\u8BB0\u5FC6" : "\u5DF2\u5931\u6548\u8BB0\u5FC6" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-content-note", children: [
                counts.modesWithItems,
                " \u4E2A\u6A21\u5F0F\u5728\u4F7F\u7528\u8BB0\u5FC6"
              ] })
            ] }),
            counts.live === 0 && counts.archived === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBook, {}) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u8BB0\u5FC6\u5E93\u8FD8\u662F\u7A7A\u7684" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                  "\u4F1A\u8BDD\u91CC\u6A21\u578B\u4F1A\u7528 ",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: "remember" }),
                  " \u63D0\u51FA\u8981\u5B58\u7684\u8BB0\u5FC6\uFF0C\u5F39\u786E\u8BA4\u5361\u540E\u624D\u843D\u76D8\uFF1B\u4E5F\u53EF\u4EE5\u5728\u8FD9\u91CC\u624B\u5199\u7B2C\u4E00\u6761\u3002"
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => startComposer(), children: "\u8BB0\u4E00\u6761" })
            ] }),
            viewFilter !== "all" && counts.live > 0 && visibleCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-filter-note", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u5F53\u524D\u53EA\u663E\u793A",
                viewFilter === "pinned" ? "\u5DF2\u56FA\u5316" : "\u5DF2\u5931\u6548",
                "\u6761\u76EE"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setViewFilter("all"), children: "\u663E\u793A\u5168\u90E8" })
            ] }),
            viewFilter !== "all" && counts.live > 0 && visibleCount === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-filter-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-filter-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBook, { size: 21 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: viewFilter === "pinned" ? "\u8FD8\u6CA1\u6709\u5DF2\u56FA\u5316\u8BB0\u5FC6" : "\u6CA1\u6709\u5DF2\u5931\u6548\u8BB0\u5FC6" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: viewFilter === "pinned" ? "\u5728\u6761\u76EE\u8BE6\u60C5\u91CC\u70B9\u300C\u56FA\u5316\u300D\uFF0C\u5B83\u7684\u6B63\u6587\u5C31\u4F1A\u8FDB\u5165\u6BCF\u573A\u4F1A\u8BDD\u7684\u8BB0\u5FC6\u5757\u3002" : "\u88AB\u6807\u4E3A\u5931\u6548\u7684\u65E7\u53E3\u5F84\u4F1A\u6536\u5728\u8FD9\u91CC\uFF0C\u4ECD\u53EF\u67E5\u9605\u6216\u6062\u590D\u3002" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setViewFilter("all"), children: "\u663E\u793A\u5168\u90E8" })
            ] }),
            (viewFilter === "all" || tree.globalEntries.length > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u5168\u5C40", children: [
              groupHead("global", "\u5168\u5C40", tree.globalEntries.length, () => startComposer({ level: "global" })),
              isOpen("global") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-list", children: [
                tree.globalEntries.map((e) => renderCard(e)),
                tree.globalEntries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted gm-empty-line", children: "\u8FD8\u6CA1\u6709\u5168\u5C40\u8BB0\u5FC6\u3002\u653E\u8FD9\u91CC\u7684\u662F\u8DE8\u677F\u5757\u901A\u7528\u7684\u504F\u597D\u4E0E\u7EAA\u5F8B\u3002" })
              ] })
            ] }),
            tree.modes.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u6A21\u5F0F " + m.label, children: [
              groupHead(
                "mode:" + m.mode,
                `\u6A21\u5F0F \xB7 ${m.label}`,
                m.modeEntries.length + m.workspaces.reduce((n, w) => n + w.entries.length, 0),
                () => startComposer({ level: "mode", mode: m.mode })
              ),
              isOpen("mode:" + m.mode) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-subhead", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6A21\u5F0F\u7EA7" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: m.modeEntries.length }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: "\u672C\u677F\u5757\u5168\u90E8\u5DE5\u4F5C\u7A7A\u95F4\u751F\u6548" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-list", children: [
                  m.modeEntries.map((e) => renderCard(e)),
                  m.modeEntries.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted gm-empty-line", children: "\u65E0" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-subhead gm-subhead-workspace", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: m.workspaces.length })
                ] }),
                m.workspaces.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-ws", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                    "button",
                    {
                      type: "button",
                      className: "gm-ws-toggle",
                      "aria-expanded": isOpen("ws:" + m.mode + "/" + w.ws),
                      onClick: () => toggle("ws:" + m.mode + "/" + w.ws),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconChevron, { open: isOpen("ws:" + m.mode + "/" + w.ws) }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-ws-heading", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-ws-name", children: w.name }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-ws-path", title: w.path, children: w.path || w.ws })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-count", children: w.entries.length })
                      ]
                    }
                  ),
                  isOpen("ws:" + m.mode + "/" + w.ws) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-list", children: w.entries.map((e) => renderCard(e)) })
                ] }, w.ws)),
                m.workspaces.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-muted gm-empty-line gm-ws-empty", children: "\u8FD9\u4E2A\u6A21\u5F0F\u8FD8\u6CA1\u6709\u5DE5\u4F5C\u7A7A\u95F4\u7EA7\u8BB0\u5FC6\u3002" })
              ] })
            ] }, m.mode)),
            tree.archived.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-group", "aria-label": "\u56DE\u6536\u7AD9", children: [
              groupHead("archived", "\u56DE\u6536\u7AD9", tree.archived.length),
              isOpen("archived") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-list", children: tree.archived.map((e) => renderCard(e, true)) })
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-inspector-scrim", "aria-label": "\u6536\u8D77\u9605\u8BFB\u53F0", onClick: closeInspector }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gm-inspector", "aria-label": "\u9605\u8BFB\u4E0E\u7F16\u8F91", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn gm-icon-btn gm-inspector-close", "aria-label": "\u5173\u95ED\u4FA7\u680F", title: "\u5173\u95ED", onClick: closeInspector, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconClose, {}) }),
        !composer && !selected && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-inspector-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-inspector-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBook, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-kicker", children: "\u9605\u8BFB\u53F0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u9009\u62E9\u4E00\u6761\u8BB0\u5FC6" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            "\u4ECE\u4E2D\u95F4\u7D22\u5F15\u6253\u5F00\u6761\u76EE\uFF0C\u6B63\u6587\u3001\u6765\u8DEF\u3001\u56FA\u5316\u4E0E\u5F52\u5C5E\u64CD\u4F5C\u90FD\u4F1A\u5728\u8FD9\u91CC\u51FA\u73B0\u3002\u6309 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { children: "/" }),
            " \u53EF\u4EE5\u76F4\u63A5\u68C0\u7D22\u3002"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-empty-facts", "aria-label": "\u5F53\u524D\u8BB0\u5FC6\u5206\u5E03", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5168\u5C40" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.global })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6A21\u5F0F\u7EA7" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.mode })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.workspace })
            ] })
          ] })
        ] }),
        !composer && selected && (!detail || detail.key !== selected) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-loading", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u8BB0\u5FC6", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-short" })
        ] }),
        composer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-composer", "aria-label": "\u8BB0\u4E00\u6761", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-panel-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-kicker", children: "\u4FBF\u7B7E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u8BB0\u4E0B\u4E00\u6761\u8BB0\u5FC6" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn gm-icon-btn", "aria-label": "\u5173\u95ED\u4FBF\u7B7E", title: "\u5173\u95ED", onClick: () => setComposer(null), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconClose, {}) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-composer-help", children: "\u7B2C\u4E00\u884C\u5199\u6807\u9898\uFF0C\u7B2C\u4E8C\u884C\u5199\u4E00\u53E5\u6458\u8981\uFF0C\u5176\u4F59\u5199\u6B63\u6587\u3002\u6458\u8981\u4F1A\u51FA\u73B0\u5728\u672A\u6765\u4F1A\u8BDD\u7684\u5C0F\u7D22\u5F15\u91CC\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "textarea",
            {
              "aria-label": "\u4FBF\u7B7E",
              rows: 8,
              autoFocus: true,
              placeholder: "\u7B2C\u4E00\u884C\uFF1A\u6807\u9898\n\u7B2C\u4E8C\u884C\uFF1A\u4E00\u53E5\u6458\u8981\uFF08\u7D22\u5F15\u91CC\u7ED9\u672A\u6765\u4F1A\u8BDD\u770B\u7684\u90A3\u53E5\uFF09\n\u5176\u4F59\uFF1A\u6B63\u6587",
              value: composer.text,
              onChange: (e) => patchComposer({ text: e.target.value, near: null, error: "" })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-composer-section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-form-label", children: "\u7C7B\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-switches", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-seg", role: "group", "aria-label": "\u7C7B\u578B", children: TYPE_OPTIONS.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  className: "gm-seg-item" + (composer.type === t.id ? " is-active" : ""),
                  "aria-pressed": composer.type === t.id,
                  onClick: () => patchComposer({ type: t.id }),
                  children: t.label
                },
                t.id
              )) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-check", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: composer.pinned, onChange: (e) => patchComposer({ pinned: e.target.checked }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u56FA\u5316\u5230\u6BCF\u573A\u4F1A\u8BDD" })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-composer-section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-form-label", children: "\u5F52\u5C5E" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fields", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u843D\u70B9",
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: composer.level, onChange: (e) => patchComposer({ level: e.target.value, ws: "" }), children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "global", children: "\u5168\u5C40" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "mode", children: "\u6A21\u5F0F\u7EA7" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "workspace", children: "\u5DE5\u4F5C\u7A7A\u95F4" })
                ] })
              ] }),
              composer.level !== "global" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u6A21\u5F0F",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: composer.mode, onChange: (e) => patchComposer({ mode: e.target.value, ws: "" }), children: (inv.modes || []).map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode)) })
              ] }),
              composer.level === "workspace" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u5DE5\u4F5C\u7A7A\u95F4",
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: composer.ws, onChange: (e) => patchComposer({ ws: e.target.value }), children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u9009\u4E00\u4E2A\u5DF2\u6709\u5DE5\u4F5C\u533A" }),
                  (inv.workspaces || []).filter((w) => w.mode === composer.mode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: w.ws, children: [
                    w.name,
                    "\uFF08",
                    w.path || w.ws,
                    "\uFF09"
                  ] }, w.ws)),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "__new__", children: "\u65B0\u5DE5\u4F5C\u533A\uFF08\u586B\u8DEF\u5F84\uFF09\u2026" })
                ] })
              ] }),
              composer.level === "workspace" && composer.ws === "__new__" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u5DE5\u4F5C\u533A\u8DEF\u5F84",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.wsPath, onChange: (e) => patchComposer({ wsPath: e.target.value }), placeholder: "D:\\\u9879\u76EE\\\u67D0\u672C\u4E66" })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gm-more", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u5F15\u7528\u952E\u4E0E\u6807\u7B7E" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fields", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u5F15\u7528\u952E\uFF08\u4E0D\u7ED9\u5219\u4ECE\u6807\u9898\u6D3E\u751F\uFF09",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.name, onChange: (e) => patchComposer({ name: e.target.value }), placeholder: "\u5982 \u53D6\u8D39\u89C4\u77E9" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u6807\u7B7E\uFF08\u9017\u53F7\u5206\u9694\uFF09",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: composer.tags, onChange: (e) => patchComposer({ tags: e.target.value }) })
              ] })
            ] })
          ] }),
          composer.near && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-near", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-near-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconWarning, {}),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4E0E\u5DF2\u6709\u8BB0\u5FC6\u9AD8\u5EA6\u76F8\u4F3C\uFF0C\u5148\u786E\u8BA4\u4E00\u4E0B" })
            ] }),
            composer.near.map((n) => {
              const nHidden = restrictedOf(n) && privacyMasked;
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-near-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                  "\u300C",
                  nHidden ? "\u9650\u5236\u7EA7\u8BB0\u5FC6" : n.title,
                  "\u300D"
                ] }),
                !nHidden && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
                  "[MEM:",
                  n.name,
                  "]"
                ] }),
                !nHidden && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: n.summary }),
                nHidden && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-muted", children: "\u9650\u5236\u7EA7 \xB7 \u5DF2\u906E\u853D" })
              ] }, n.key);
            })
          ] }),
          composer.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-error gm-inline-error", role: "alert", children: composer.error }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions gm-composer-actions", children: [
            composer.near ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", disabled: composer.busy, onClick: () => void submitComposer(true), children: "\u4ECD\u5B58\u4E3A\u65B0\u6761" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", disabled: composer.busy, onClick: () => void submitComposer(false), children: "\u4FDD\u5B58" }),
            composer.near && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "gm-btn",
                onClick: () => {
                  const k = composer.near?.[0]?.key;
                  setComposer(null);
                  if (k) void openEntry(k).then(() => setEditing(true));
                },
                children: "\u6539\u4E3A\u7F16\u8F91\u90A3\u6761"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setComposer(null), children: "\u53D6\u6D88" })
          ] })
        ] }),
        !composer && detail && detail.key === selected && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-detail", "aria-label": "\u8BB0\u5FC6\u8BE6\u60C5", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-detail-kicker", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gm-level-dot is-" + detail.level, "aria-hidden": "true" }),
              detailScope
            ] }),
            editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u7F16\u8F91\u8BB0\u5FC6" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: detailHidden ? "\u9650\u5236\u7EA7\u8BB0\u5FC6" : detail.title }),
            !editing && !detailHidden && detail.summary && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-detail-summary", children: detail.summary })
          ] }),
          detailHidden ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-mask", role: "note", "aria-label": "\u9650\u5236\u7EA7\u5185\u5BB9\u5DF2\u906E\u853D", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-detail-mask-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconShield, { size: 20 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                "\u8FD9\u6761\u8BB0\u5FC6\u5C5E\u4E8E\u9650\u5236\u7EA7\u4E66\u7C4D\u300C",
                detail.wsName,
                "\u300D\uFF08",
                detailLevelText || "\u6210\u4EBA\u6863",
                "\uFF09\uFF0C\u79C1\u5BC6\u4FDD\u62A4\u5F00\u7740\u65F6\u6807\u9898\u3001\u6458\u8981\u4E0E\u6B63\u6587\u90FD\u4E0D\u76F4\u63A5\u663E\u793A\u3002"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => revealEntry(detail.key), children: "\u663E\u793A" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-detail-meta", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: detailScope }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                ORIGIN_LABEL[detail.origin] || detail.origin,
                " \xB7 ",
                fmtDate(detail.created),
                " \u5EFA"
              ] }),
              detail.useCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u7528\u8FC7 ",
                detail.useCount,
                " \u6B21",
                detail.lastUsed ? " \xB7 \u6700\u8FD1 " + fmtDate(detail.lastUsed) : ""
              ] })
            ] })
          ] }) : editing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form gm-edit-form", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
              "\u6807\u9898",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-title", defaultValue: detail.title })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
              "\u4E00\u53E5\u6458\u8981",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-summary", defaultValue: detail.summary, placeholder: "\u7D22\u5F15\u91CC\u7ED9\u672A\u6765\u4F1A\u8BDD\u770B\u7684\u90A3\u53E5" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
              "\u6B63\u6587",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { id: "gm-edit-body", rows: 10, defaultValue: detail.body })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
              "\u6807\u7B7E\uFF08\u9017\u53F7\u5206\u9694\uFF09",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-edit-tags", defaultValue: detail.tags.join(", ") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void saveEdit(), children: "\u4FDD\u5B58\u4FEE\u6539" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setEditing(false), children: "\u53D6\u6D88" })
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-detail-body-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-detail-body", children: renderMemoryBody(detail.body) }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-detail-meta", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("code", { children: [
                "[MEM:",
                detail.name,
                "]"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: detailScope }),
              detail.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: detail.tags.join(" \xB7 ") }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                ORIGIN_LABEL[detail.origin] || detail.origin,
                " \xB7 ",
                fmtDate(detail.created),
                " \u5EFA"
              ] }),
              detail.useCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u7528\u8FC7 ",
                detail.useCount,
                " \u6B21",
                detail.lastUsed ? " \xB7 \u6700\u8FD1 " + fmtDate(detail.lastUsed) : ""
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { title: detail.path, children: [
                "\u6587\u4EF6 ",
                detail.path.split(/[\\/]/).slice(-2).join("/")
              ] })
            ] }),
            detail.status === "invalid" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-detail-warn", children: [
              "\u8FD9\u6761\u8BB0\u5FC6\u5DF2\u5931\u6548",
              detail.invalidReason ? "\uFF1A" + detail.invalidReason : "",
              detail.supersededBy ? "\uFF1B\u53D6\u4EE3\u5B83\u7684\u662F " + detail.supersededBy : "",
              "\u3002\u6CE8\u5165\u4E0E\u68C0\u7D22\u90FD\u4E0D\u518D\u5E26\u5B83\u3002"
            ] }),
            detail.status === "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-detail-note", children: "\u8FD9\u6761\u8BB0\u5FC6\u5728\u56DE\u6536\u7AD9\u4E2D\u3002\u79FB\u51FA\u56DE\u6536\u7AD9\u540E\u624D\u4F1A\u91CD\u65B0\u8FDB\u5165\u76EE\u5F55\u3001\u68C0\u7D22\u4E0E\u6CE8\u5165\u8303\u56F4\u3002" }),
            moving ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form gm-inline gm-subform", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fields", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                  "\u79FB\u5230",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: moveLevel, onChange: (e) => setMoveLevel(e.target.value), children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "global", children: "\u5168\u5C40" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "mode", children: "\u6A21\u5F0F\u7EA7" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "workspace", children: "\u5DE5\u4F5C\u7A7A\u95F4" })
                  ] })
                ] }),
                moveLevel !== "global" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                  "\u6A21\u5F0F",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: moveMode, onChange: (e) => {
                    setMoveMode(e.target.value);
                    setMoveWs("");
                  }, children: (inv.modes || []).map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode)) })
                ] }),
                moveLevel === "workspace" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                  "\u5DE5\u4F5C\u7A7A\u95F4",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: moveWs, onChange: (e) => setMoveWs(e.target.value), children: (inv.workspaces || []).filter((w) => w.mode === moveMode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: w.ws, children: w.name }, w.ws)) })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void act(() => rpc("move", { key: detail.key, level: moveLevel, mode: moveMode, ws: moveWs }), "\u5DF2\u79FB\u52A8\u5F52\u5C5E").then((ok) => {
                  if (ok) setMoving(false);
                }), children: "\u786E\u8BA4\u79FB\u52A8" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setMoving(false), children: "\u53D6\u6D88" })
              ] })
            ] }) : invalidating ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-form gm-inline gm-subform", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                "\u5931\u6548\u539F\u56E0",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { id: "gm-invalidate-reason", placeholder: "\u4E3A\u4EC0\u4E48\u4E0D\u518D\u6210\u7ACB\uFF08\u53EF\u7559\u7A7A\uFF09" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "invalidate", reason: document.getElementById("gm-invalidate-reason")?.value || "" }), "\u5DF2\u6807\u4E3A\u5931\u6548").then((ok) => {
                  if (ok) setInvalidating(false);
                }), children: "\u786E\u8BA4\u5931\u6548" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setInvalidating(false), children: "\u53D6\u6D88" })
              ] })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-actions", children: [
              detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-soft", onClick: () => setEditing(true), children: "\u7F16\u8F91" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setPinned", { key: detail.key, pinned: !detail.pinned }), detail.pinned ? "\u5DF2\u53D6\u6D88\u56FA\u5316" : "\u5DF2\u56FA\u5316"), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconPin, {}),
                detail.pinned ? "\u53D6\u6D88\u56FA\u5316" : "\u56FA\u5316"
              ] }),
              detail.status === "invalid" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "restore" }), "\u5DF2\u6062\u590D\u6709\u6548"), children: "\u6062\u590D\u6709\u6548" }) : detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setInvalidating(true), children: "\u6807\u4E3A\u5931\u6548" }),
              detail.status !== "archived" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => {
                setMoveLevel(detail.level);
                setMoveMode(detail.mode || inv.modes[0]?.mode || "");
                setMoveWs(detail.ws);
                setMoving(true);
              }, children: "\u79FB\u52A8\u5F52\u5C5E" }),
              detail.status === "archived" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "unarchive" }), "\u5DF2\u79FB\u51FA\u56DE\u6536\u7AD9"), children: "\u79FB\u51FA\u56DE\u6536\u7AD9" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger-quiet", onClick: () => void act(() => rpc("setStatus", { key: detail.key, action: "archive" }), "\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9"), children: "\u79FB\u5165\u56DE\u6536\u7AD9" }),
              detail.status === "archived" && (purgeKey === detail.key ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger", onClick: () => void act(() => rpc("purge", { key: detail.key }), "\u5DF2\u5F7B\u5E95\u5220\u9664").then((ok) => {
                if (ok) {
                  selectedRef.current = null;
                  setSelected(null);
                  setDetail(null);
                }
              }), children: "\u786E\u8BA4\u5F7B\u5E95\u5220\u9664" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger-quiet", onClick: () => setPurgeKey(detail.key), children: "\u5F7B\u5E95\u5220\u9664\u2026" }))
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gm-preview", open: previewOpen, onToggle: (e) => setPreviewOpen(e.target.open), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-preview-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconEye, {}),
              "\u4F1A\u8BDD\u89C6\u89D2"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-preview-hint", children: "\u770B\u67D0\u573A\u4F1A\u8BDD\u5F00\u5934\u4F1A\u5E26\u4E0A\u4EC0\u4E48" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-preview-body", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-preview-desc", children: "\u53EA\u9884\u89C8\u4E09\u5C42\u9694\u79BB\u540E\u7684\u7ED3\u679C\uFF0C\u4E0D\u4F1A\u5199\u5165\u6216\u6539\u53D8\u4EFB\u4F55\u8BB0\u5FC6\u3002" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fields", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u6A21\u5F0F",
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: previewMode, onChange: (e) => {
                  setPreviewMode(e.target.value);
                  setPreviewWs("");
                }, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\uFF08\u65E0\u9884\u8BBE\uFF1A\u53EA\u770B\u5168\u5C40\uFF09" }),
                  inv.modes.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: m.mode, children: m.label }, m.mode))
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-field", children: [
                "\u5DE5\u4F5C\u7A7A\u95F4",
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: previewWs, onChange: (e) => setPreviewWs(e.target.value), children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\uFF08\u65E0\u5DE5\u4F5C\u533A\uFF09" }),
                  inv.workspaces.filter((w) => w.mode === previewMode).map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: w.ws, children: [
                    w.name,
                    "\uFF08",
                    w.path || w.ws,
                    "\uFF09"
                  ] }, w.ws))
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => {
              setPreviewRevealed(false);
              void runPreview();
            }, children: "\u9884\u89C8" }),
            preview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-muted gm-preview-visible", children: [
                preview.visible.length,
                " \u6761\u53EF\u89C1\uFF1A",
                preview.visible.map((e) => restrictedOf(e) && privacyMasked && !previewRevealed ? "\u9650\u5236\u7EA7\u8BB0\u5FC6" : e.title).join("\u3001") || "\u65E0"
              ] }),
              previewMasked ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-mask", role: "note", "aria-label": "\u6CE8\u5165\u5757\u5DF2\u906E\u853D", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-detail-mask-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconShield, { size: 20 }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                  "\u8FD9\u4E2A\u4F1A\u8BDD\u7684\u6CE8\u5165\u5757\u542B ",
                  previewRestrictedCount,
                  " \u6761\u9650\u5236\u7EA7\u8BB0\u5FC6\uFF0C\u79C1\u5BC6\u4FDD\u62A4\u5F00\u7740\u65F6\u4E0D\u76F4\u63A5\u663E\u793A\uFF1B\u4F1A\u8BDD\u91CC\u6A21\u578B\u4ECD\u6309\u4E09\u5C42\u9694\u79BB\u6B63\u5E38\u62FF\u5230\u3002"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setPreviewRevealed(true), children: "\u663E\u793A" })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gm-pre", children: preview.text || "\uFF08\u8FD9\u4E2A\u4F1A\u8BDD\u6CA1\u6709\u53EF\u89C1\u8BB0\u5FC6\uFF0C\u4E0D\u6CE8\u5165\u8BB0\u5FC6\u5757\uFF09" })
            ] })
          ] })
        ] })
      ] })
    ] })
  ] });
}
var STYLES = `
.gm-root{
  --gm-paper:var(--dsw-alias-bg-base);
  --gm-rail:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 56%,var(--gm-paper));
  --gm-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 72%,var(--gm-paper));
  --gm-panel-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--gm-paper));
  --gm-ink:var(--dsw-alias-label-primary);
  --gm-secondary:color-mix(in srgb,var(--gm-ink) 78%,var(--gm-paper));
  --gm-muted:color-mix(in srgb,var(--gm-ink) 60%,var(--gm-paper));
  --gm-faint:color-mix(in srgb,var(--gm-ink) 40%,var(--gm-paper));
  --gm-line:color-mix(in srgb,var(--gm-ink) 10%,transparent);
  --gm-line-strong:color-mix(in srgb,var(--gm-ink) 18%,transparent);
  --gm-accent:var(--dsw-alias-state-business-primary);
  --gm-accent-ink:color-mix(in srgb,var(--gm-accent) 76%,var(--gm-ink));
  --gm-accent-wash:color-mix(in srgb,var(--gm-accent) 9%,transparent);
  --gm-accent-wash-strong:color-mix(in srgb,var(--gm-accent) 16%,transparent);
  --gm-on-accent:var(--gm-paper);
  --gm-danger:var(--dsw-alias-state-error-primary);
  --gm-danger-wash:color-mix(in srgb,var(--gm-danger) 10%,transparent);
  --gm-ok:var(--dsw-alias-state-success-primary);
  --gm-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 5%,transparent),0 16px 42px color-mix(in srgb,var(--gm-ink) 8%,transparent);
  --gm-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gm-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  position:relative;width:100%;height:100%;min-height:0;overflow:hidden;display:flex;flex-direction:column;
  container-type:inline-size;container-name:gaea-memory;
  color:var(--gm-ink);font-family:var(--gm-sans);font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums;
  background:
    radial-gradient(circle at 14% -12%,color-mix(in srgb,var(--gm-accent) 8%,transparent),transparent 34%),
    linear-gradient(180deg,color-mix(in srgb,var(--gm-paper) 94%,var(--gm-panel)),var(--gm-paper));
}
.gm-root *,.gm-root *::before,.gm-root *::after{box-sizing:border-box;}
.gm-root button,.gm-root input,.gm-root select,.gm-root textarea{font:inherit;color:inherit;}
.gm-root button{cursor:pointer;}
.gm-root :is(button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-root ::selection{background:color-mix(in srgb,var(--gm-accent) 24%,transparent);}
.gm-skip{position:absolute;left:14px;top:-48px;z-index:80;padding:8px 12px;border-radius:9px;background:var(--gm-ink);color:var(--gm-paper);text-decoration:none;transition:top .16s ease;}
.gm-skip:focus{top:12px;}

/* \u9876\u90E8\uFF1A\u8EAB\u4EFD\u4E0E\u4EC5\u6709\u7684\u4E24\u679A\u52A8\u4F5C */
.gm-head{position:relative;z-index:20;flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;padding:16px 192px 15px 24px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-panel-strong) 84%,var(--gm-paper));}
.gm-identity{min-width:0;display:flex;align-items:center;gap:13px;}
.gm-mark{flex:none;width:42px;height:42px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--gm-accent) 24%,var(--gm-line));border-radius:12px;background:linear-gradient(145deg,var(--gm-accent-wash-strong),var(--gm-panel-strong));color:var(--gm-accent-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,white 36%,transparent);}
.gm-id-text{min-width:0;}
.gm-title-line{display:flex;align-items:center;gap:10px;min-width:0;}
.gm-id-text h1{margin:0;font-size:27px;font-weight:720;letter-spacing:-.035em;line-height:1.08;}
.gm-seal{flex:none;padding:2px 7px;border:1px solid var(--gm-line-strong);border-radius:6px;color:var(--gm-muted);font-size:10.5px;font-weight:650;letter-spacing:.04em;}
.gm-id-text p{margin:5px 0 0;max-width:76ch;color:var(--gm-muted);font-size:11.5px;line-height:1.55;text-wrap:pretty;}
.gm-head-actions{display:flex;align-items:center;gap:8px;flex:none;}
.gm-revision{display:inline-flex;align-items:center;min-height:28px;padding:0 7px;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-secondary);font-size:12.5px;font-weight:600;white-space:nowrap;transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease,transform .12s ease;}
.gm-btn:hover{border-color:color-mix(in srgb,var(--gm-accent) 50%,var(--gm-line-strong));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn:active{transform:translateY(1px);}
.gm-btn:disabled{opacity:.5;cursor:default;transform:none;}
.gm-btn.is-primary{border-color:var(--gm-accent);background:var(--gm-accent);color:var(--gm-on-accent);box-shadow:0 7px 20px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-btn.is-primary:hover{border-color:color-mix(in srgb,var(--gm-accent) 88%,var(--gm-ink));background:color-mix(in srgb,var(--gm-accent) 88%,var(--gm-ink));color:var(--gm-on-accent);}
.gm-btn.is-soft{border-color:color-mix(in srgb,var(--gm-accent) 32%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn.is-quiet{min-height:30px;padding:0 8px;border-color:transparent;background:transparent;color:var(--gm-muted);box-shadow:none;}
.gm-btn.is-quiet:hover{background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-btn.is-danger{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 58%,transparent);background:var(--gm-danger-wash);}
.gm-btn.is-danger:hover{background:color-mix(in srgb,var(--gm-danger) 16%,transparent);color:var(--gm-danger);}
.gm-btn.is-danger-quiet{color:var(--gm-danger);border-color:color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));}
.gm-btn.is-danger-quiet:hover{border-color:color-mix(in srgb,var(--gm-danger) 52%,transparent);background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-icon-btn{width:36px;padding:0;flex:none;}
.gm-skeleton{display:block;height:12px;border-radius:7px;background:color-mix(in srgb,var(--gm-ink) 9%,transparent);animation:gm-pulse 1.4s ease-in-out infinite;}
.gm-skeleton.is-total{width:86px;height:30px;margin-bottom:18px;}
.gm-skeleton.is-short{width:56%;}
.gm-skeleton.is-heading{width:46%;height:20px;margin:8px 0 12px;}
.gm-skeleton.is-search{width:100%;height:44px;border-radius:13px;margin-bottom:24px;}
.gm-skeleton.is-row{width:100%;height:78px;border-radius:14px;margin-bottom:10px;}
.gm-skeleton.is-reader-icon{width:48px;height:48px;border-radius:14px;margin-bottom:22px;}

/* \u901A\u77E5\u6D6E\u5C42 */
.gm-alerts{position:absolute;z-index:45;top:74px;right:22px;display:flex;flex-direction:column;align-items:flex-end;gap:7px;max-width:min(420px,calc(100% - 28px));pointer-events:none;}
.gm-notice,.gm-error{margin:0;padding:9px 12px;border-radius:10px;font-size:12px;line-height:1.45;box-shadow:var(--gm-shadow);pointer-events:auto;text-wrap:pretty;}
.gm-notice{border:1px solid color-mix(in srgb,var(--gm-accent) 34%,var(--gm-line));background:var(--gm-panel-strong);color:var(--gm-accent-ink);}
.gm-error{border:1px solid color-mix(in srgb,var(--gm-danger) 36%,var(--gm-line));background:var(--gm-panel-strong);color:var(--gm-danger);}
.gm-muted{color:var(--gm-muted);}
.gm-count{display:inline-flex;align-items:center;justify-content:center;min-width:23px;height:20px;padding:0 7px;border-radius:7px;background:color-mix(in srgb,var(--gm-ink) 7%,transparent);color:var(--gm-muted);font-size:10.5px;font-weight:650;font-variant-numeric:tabular-nums;}

/* \u4E3B\u4F53\u9AA8\u67B6 */
.gm-workspace{position:relative;flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-rail{min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:24px;padding:22px 16px 20px;border-right:1px solid var(--gm-line);background:linear-gradient(180deg,var(--gm-rail),color-mix(in srgb,var(--gm-rail) 72%,var(--gm-paper)));}
.gm-rail-block{min-width:0;}
.gm-rail-eyebrow{margin:0 0 10px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.09em;}
.gm-rail-total{display:flex;align-items:baseline;gap:7px;margin-bottom:14px;}
.gm-rail-total strong{font-size:36px;font-weight:720;letter-spacing:-.055em;line-height:1;}
.gm-rail-total span{color:var(--gm-muted);font-size:11.5px;}
.gm-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;}
.gm-chip{display:inline-flex;align-items:center;gap:5px;min-width:0;color:var(--gm-muted);font-size:11px;line-height:1.35;}
.gm-chip strong{color:var(--gm-ink);font-weight:680;}
.gm-metric{justify-content:space-between;min-height:34px;padding:0 9px;border:1px solid var(--gm-line);border-radius:9px;background:color-mix(in srgb,var(--gm-panel) 66%,transparent);}
.gm-metric:last-child:nth-child(odd){grid-column:1/-1;}
.gm-filter-list{display:flex;flex-direction:column;gap:3px;}
.gm-filter{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:36px;padding:0 9px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);text-align:left;font-size:12px;transition:background .15s ease,color .15s ease;}
.gm-filter:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:660;}
.gm-filter-count{color:var(--gm-muted);font-size:10.5px;font-variant-numeric:tabular-nums;}
.gm-filter.is-active .gm-filter-count{color:var(--gm-accent-ink);}
.gm-arms{display:flex;flex-direction:column;align-items:flex-start;gap:9px;}
.gm-chip.is-arm{align-items:flex-start;gap:7px;white-space:normal;font-size:10.5px;line-height:1.45;}
.gm-arm-dot{flex:none;width:7px;height:7px;margin-top:4px;border-radius:50%;background:var(--gm-faint);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-chip.is-arm.is-on{color:var(--gm-secondary);}
.gm-chip.is-arm.is-on .gm-arm-dot{background:var(--gm-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ok) 13%,transparent);}
.gm-chip.is-warn{color:var(--gm-danger);}
.gm-pending{padding:5px 8px;border:1px solid var(--gm-line);border-radius:8px;background:var(--gm-panel);}
.gm-rail-foot{display:flex;flex-direction:column;gap:5px;margin:auto 0 0;color:var(--gm-faint);font-size:9.5px;}
.gm-rail-foot span{font-weight:650;letter-spacing:.05em;}
.gm-rail-foot code{font-family:var(--gm-mono);font-size:9.5px;line-height:1.55;overflow-wrap:anywhere;}

/* \u4E2D\u680F\uFF1A\u68C0\u7D22\u4E0E\u8FDE\u7EED\u7D22\u5F15 */
.gm-main{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:color-mix(in srgb,var(--gm-paper) 94%,var(--gm-panel));}
.gm-main-head{flex:none;padding:16px 22px 14px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-paper) 92%,var(--gm-panel));}
.gm-search{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px 0 14px;border:1px solid var(--gm-line-strong);border-radius:13px;background:var(--gm-panel-strong);box-shadow:inset 0 1px 0 color-mix(in srgb,white 26%,transparent),0 1px 2px color-mix(in srgb,var(--gm-ink) 4%,transparent);transition:border-color .16s ease,box-shadow .16s ease;}
.gm-search:focus-within{border-color:color-mix(in srgb,var(--gm-accent) 68%,var(--gm-line));box-shadow:0 0 0 3px var(--gm-accent-wash),inset 0 1px 0 color-mix(in srgb,white 30%,transparent);}
.gm-search>svg{flex:none;color:var(--gm-muted);}
.gm-search input{flex:1;min-width:0;height:40px;padding:0;border:0;outline:0!important;background:transparent;color:var(--gm-ink);font-size:13.5px;}
.gm-search input::placeholder{color:var(--gm-muted);opacity:.84;}
.gm-search input::-webkit-search-cancel-button{display:none;}
.gm-search kbd,.gm-inspector-empty kbd{display:inline-grid;place-items:center;min-width:23px;height:23px;padding:0 6px;border:1px solid var(--gm-line-strong);border-bottom-width:2px;border-radius:6px;background:var(--gm-paper);color:var(--gm-muted);font-family:var(--gm-mono);font-size:10.5px;line-height:1;}
.gm-search-state{flex:none;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-clear{min-height:29px!important;}
.gm-main-scroll{flex:1;min-height:0;overflow-y:auto;scroll-behavior:smooth;padding:22px 22px 52px;}
.gm-content-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:15px;padding:0 2px;}
.gm-content-kicker{display:block;margin-bottom:4px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.08em;}
.gm-section-title{margin:0;font-size:19px;font-weight:700;letter-spacing:-.025em;line-height:1.25;text-wrap:balance;}
.gm-content-note{flex:none;padding-bottom:2px;color:var(--gm-muted);font-size:10.5px;white-space:nowrap;}
.gm-tree{display:flex;flex-direction:column;gap:29px;}
.gm-group{min-width:0;}
.gm-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:30px;margin-bottom:8px;padding:0 1px;}
.gm-group-toggle{display:inline-flex;align-items:center;gap:8px;min-width:0;min-height:30px;padding:2px 4px;border:0;border-radius:8px;background:transparent;text-align:left;}
.gm-group-toggle:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
.gm-group-toggle h3{margin:0;font-size:13px;font-weight:700;letter-spacing:-.005em;color:var(--gm-secondary);}
.gm-group-toggle:hover h3{color:var(--gm-ink);}
.gm-chevron{flex:none;color:var(--gm-muted);transition:transform .18s ease;}
.gm-chevron.is-open{transform:rotate(90deg);}
.gm-group-add{min-height:28px!important;padding:0 7px!important;font-size:11px!important;}
.gm-subhead{display:flex;align-items:center;gap:8px;min-height:27px;padding:4px 2px 5px 5px;color:var(--gm-secondary);font-size:11px;font-weight:660;}
.gm-subhead .gm-muted{font-weight:400;font-size:10.5px;}
.gm-subhead-workspace{margin-top:10px;}
.gm-list{display:flex;flex-direction:column;gap:0;overflow:hidden;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);}
.gm-list>.gm-empty-line{border:0;}
.gm-card{position:relative;display:block;width:100%;min-width:0;padding:14px 15px 13px 18px;border:0;border-bottom:1px solid var(--gm-line);border-radius:0;background:transparent;color:var(--gm-ink);text-align:left;transition:background .15s ease,box-shadow .15s ease,opacity .15s ease;}
.gm-card:last-child{border-bottom:0;}
.gm-card::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:2px;border-radius:2px;background:var(--gm-accent);opacity:.34;transform:scaleY(.58);transform-origin:center;transition:transform .18s ease,opacity .18s ease,background .18s ease;}
.gm-card.is-global::before{opacity:.92;transform:scaleY(1);}
.gm-card.is-mode::before{opacity:.62;}
.gm-card.is-workspace::before{opacity:.38;}
.gm-card:hover{background:color-mix(in srgb,var(--gm-accent-wash) 62%,var(--gm-panel-strong));}
.gm-card:hover::before,.gm-card.is-selected::before{opacity:1;transform:scaleY(1);}
.gm-card.is-selected{background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-card.is-invalid{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-danger) 24%,transparent);opacity:.82;}
.gm-card.is-masked{border-style:dashed;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 16%,transparent);}
.gm-card.is-masked .gm-card-title strong{color:color-mix(in srgb,var(--gm-ink) 66%,var(--gm-paper));letter-spacing:.02em;}
.gm-state.is-restricted{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);font-weight:620;}
.gm-card.is-archived{opacity:.58;}
.gm-card.is-archived:hover,.gm-card.is-selected{opacity:1;}
.gm-card-main{display:flex;flex-direction:column;gap:4px;min-width:0;}
.gm-card-title{display:flex;align-items:center;flex-wrap:wrap;gap:5px 9px;min-width:0;}
.gm-card-title strong{font-size:13.5px;font-weight:670;letter-spacing:-.012em;line-height:1.45;color:var(--gm-ink);overflow-wrap:anywhere;text-wrap:pretty;}
.gm-pin{display:inline-flex;align-items:center;gap:3px;color:var(--gm-accent-ink);font-size:10px;font-weight:650;white-space:nowrap;}
.gm-state{padding:1px 6px;border:1px solid var(--gm-line);border-radius:6px;background:color-mix(in srgb,var(--gm-ink) 4%,transparent);color:var(--gm-muted);font-size:10px;line-height:1.45;white-space:nowrap;}
.gm-card-summary{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--gm-secondary);font-size:12px;line-height:1.55;overflow-wrap:anywhere;text-wrap:pretty;}
.gm-card-meta{display:flex;flex-wrap:wrap;gap:2px 10px;color:var(--gm-muted);font-size:10.5px;line-height:1.45;}
.gm-state-reason{color:var(--gm-danger);}
.gm-ws{position:relative;margin:3px 0 8px 18px;padding-left:13px;border-left:1px solid var(--gm-line-strong);}
.gm-ws-toggle{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;width:100%;min-height:49px;padding:6px 4px 7px;border:0;border-radius:9px;background:transparent;text-align:left;}
.gm-ws-toggle:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
.gm-ws-heading{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-ws-name{color:var(--gm-secondary);font-size:12px;font-weight:670;}
.gm-ws-path{overflow:hidden;color:var(--gm-muted);font-family:var(--gm-mono);font-size:9.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gm-ws>.gm-list{border-radius:13px;}
.gm-ws>.gm-list>.gm-card{padding-top:12px;padding-bottom:12px;}
.gm-empty-line{margin:0;padding:14px 15px;font-size:11.5px;line-height:1.6;}
.gm-ws-empty{padding-left:4px;}
.gm-empty{display:flex;align-items:flex-start;gap:15px;padding:24px;border:1px solid var(--gm-line);border-radius:17px;background:var(--gm-panel);box-shadow:var(--gm-shadow);}
.gm-empty-mark{flex:none;width:46px;height:46px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--gm-accent) 25%,var(--gm-line));border-radius:13px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-empty h3,.gm-no-results h3,.gm-filter-empty h3{margin:0 0 4px;font-size:15px;font-weight:690;letter-spacing:-.015em;}
.gm-empty p,.gm-no-results p,.gm-filter-empty p{margin:0;max-width:56ch;color:var(--gm-muted);font-size:12px;line-height:1.65;text-wrap:pretty;}
.gm-empty code{font-family:var(--gm-mono);font-size:11px;padding:1px 5px;border-radius:5px;background:color-mix(in srgb,var(--gm-ink) 7%,transparent);}
.gm-empty>.gm-btn{margin-left:auto;flex:none;align-self:center;}
.gm-filter-note{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:-13px;padding:8px 10px 8px 12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;}
.gm-results{min-width:0;}
.gm-no-results,.gm-filter-empty{display:flex;align-items:flex-start;gap:14px;padding:28px;border:1px dashed var(--gm-line-strong);border-radius:16px;background:var(--gm-panel);}
.gm-no-results-mark,.gm-filter-empty-mark{flex:none;width:42px;height:42px;display:grid;place-items:center;border-radius:12px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-filter-empty>.gm-btn{flex:none;align-self:center;margin-left:auto;}
.gm-hit-list{display:flex;flex-direction:column;gap:10px;}
.gm-hit{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:11px;}
.gm-hit .gm-card{overflow:hidden;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);}
.gm-hit .gm-card:last-child{border-bottom:1px solid var(--gm-line);}
.gm-hit .gm-card:hover{border-color:color-mix(in srgb,var(--gm-accent) 28%,var(--gm-line));}
.gm-hit .gm-card.is-selected{border-color:color-mix(in srgb,var(--gm-accent) 45%,var(--gm-line));box-shadow:0 0 0 2px var(--gm-accent-wash);}
.gm-score{min-width:72px;padding:6px 8px;border:1px solid var(--gm-line);border-radius:8px;background:var(--gm-panel);color:var(--gm-muted);font-family:var(--gm-mono);font-size:9.5px;line-height:1.3;text-align:center;white-space:nowrap;}

/* \u53F3\u680F\uFF1A\u9605\u8BFB\u53F0 / \u4FBF\u7B7E / \u4F1A\u8BDD\u89C6\u89D2 */
.gm-inspector{position:relative;min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:16px;padding:22px 20px 38px;border-left:1px solid var(--gm-line);background:linear-gradient(180deg,color-mix(in srgb,var(--gm-panel) 84%,var(--gm-paper)),var(--gm-paper) 66%);}
.gm-inspector-close,.gm-inspector-scrim{display:none;}
.gm-inspector-empty{display:flex;flex-direction:column;justify-content:center;min-height:calc(100% - 90px);max-width:340px;padding:8px 8px 48px;}
.gm-inspector-mark{width:50px;height:50px;display:grid;place-items:center;margin-bottom:25px;border:1px solid color-mix(in srgb,var(--gm-accent) 24%,var(--gm-line));border-radius:15px;background:var(--gm-accent-wash);color:var(--gm-accent-ink);box-shadow:inset 0 1px 0 color-mix(in srgb,white 34%,transparent);}
.gm-inspector-empty h2{margin:0 0 8px;font-size:23px;font-weight:710;letter-spacing:-.035em;line-height:1.15;}
.gm-inspector-empty>p{margin:0;color:var(--gm-muted);font-size:12.5px;line-height:1.72;text-wrap:pretty;}
.gm-empty-facts{display:flex;flex-direction:column;gap:0;margin-top:27px;border-top:1px solid var(--gm-line);}
.gm-empty-facts>div{display:flex;align-items:center;justify-content:space-between;min-height:39px;border-bottom:1px solid var(--gm-line);color:var(--gm-muted);font-size:11.5px;}
.gm-empty-facts strong{color:var(--gm-ink);font-size:12.5px;font-weight:680;}
.gm-detail-loading{display:flex;flex-direction:column;gap:8px;padding:10px 2px;}
.gm-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}
.gm-panel-head h2,.gm-detail-head h2{margin:0;font-weight:710;letter-spacing:-.03em;line-height:1.24;text-wrap:balance;}
.gm-panel-head h2{font-size:23px;}
.gm-detail{display:flex;flex-direction:column;gap:16px;min-width:0;}
.gm-detail-head{display:flex;flex-direction:column;gap:4px;padding:0 2px;}
.gm-detail-kicker{display:inline-flex;align-items:center;gap:7px;color:var(--gm-muted);font-size:10.5px;font-weight:670;letter-spacing:.035em;}
.gm-level-dot{width:7px;height:7px;border-radius:50%;background:var(--gm-accent);box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-level-dot.is-mode{opacity:.7;}
.gm-level-dot.is-workspace{opacity:.46;}
.gm-detail-head h2{margin-top:5px;font-size:24px;}
.gm-detail-summary{margin:4px 0 0;color:var(--gm-secondary);font-size:12.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-body-wrap{position:relative;padding:21px 21px 23px;border:1px solid var(--gm-line);border-radius:16px;background:var(--gm-panel-strong);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 4%,transparent),0 12px 34px color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-detail-body-wrap::before{content:"";position:absolute;left:21px;top:0;width:42px;height:2px;border-radius:0 0 2px 2px;background:var(--gm-accent);}
.gm-detail-body{display:flex;flex-direction:column;gap:10px;color:var(--gm-ink);font-size:14px;line-height:1.78;overflow-wrap:anywhere;text-wrap:pretty;}
.gm-detail-body p{margin:0;}
.gm-detail-body :is(h3,h4,h5){margin:9px 0 0;font-weight:710;letter-spacing:-.022em;line-height:1.35;}
.gm-detail-body h3{font-size:18px;}
.gm-detail-body h4{font-size:16px;}
.gm-detail-body h5{font-size:14.5px;}
.gm-detail-body :is(ul,ol){display:flex;flex-direction:column;gap:6px;margin:0;padding-left:1.35em;}
.gm-detail-body li{padding-left:2px;}
.gm-detail-body li::marker{color:var(--gm-accent-ink);font-weight:700;}
.gm-detail-body blockquote{margin:2px 0;padding:5px 0 5px 12px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));color:var(--gm-secondary);}
.gm-detail-body strong{font-weight:710;color:var(--gm-ink);}
.gm-detail-body code{font-family:var(--gm-mono);font-size:.88em;padding:1px 5px;border:1px solid var(--gm-line);border-radius:5px;background:var(--gm-paper);}
.gm-md-pre{max-width:100%;overflow:auto;margin:3px 0;padding:12px 13px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);font-family:var(--gm-mono);font-size:11px;line-height:1.65;white-space:pre;}
.gm-md-pre code{padding:0;border:0;background:transparent;font-size:inherit;}
.gm-detail-meta{display:flex;flex-wrap:wrap;gap:6px 11px;margin:0;color:var(--gm-muted);font-size:10.5px;line-height:1.55;}
.gm-detail-meta code{font-family:var(--gm-mono);font-size:10.5px;padding:2px 6px;border:1px solid var(--gm-line);border-radius:6px;background:var(--gm-panel);color:var(--gm-secondary);}
.gm-detail-warn,.gm-detail-note{margin:0;padding:12px 13px;border-radius:11px;font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-warn{border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-detail-note{border:1px solid var(--gm-line);background:var(--gm-panel);color:var(--gm-secondary);}
.gm-detail-mask{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 15px;border:1px dashed color-mix(in srgb,var(--gm-accent) 26%,var(--gm-line));border-radius:11px;background:color-mix(in srgb,var(--gm-accent-wash) 55%,transparent);}
.gm-detail-mask p{margin:0;flex:1 1 240px;color:var(--gm-secondary);font-size:11.5px;line-height:1.6;text-wrap:pretty;}
.gm-detail-mask-mark{display:inline-flex;color:var(--gm-accent-ink);}
.gm-detail-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding-top:15px;border-top:1px solid var(--gm-line);}
.gm-detail-actions .gm-btn{min-width:0;padding:0 9px;}
.gm-form{display:flex;flex-direction:column;gap:12px;}
.gm-form label,.gm-field{display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--gm-muted);font-size:10.5px;font-weight:650;line-height:1.4;}
.gm-form input,.gm-form textarea,.gm-form select,.gm-field input,.gm-field select{width:100%;min-width:0;min-height:38px;padding:0 11px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:12.5px;font-weight:450;}
.gm-form textarea{padding:10px 11px;line-height:1.65;resize:vertical;}
.gm-form input:focus,.gm-form textarea:focus,.gm-form select:focus,.gm-field input:focus,.gm-field select:focus{border-color:var(--gm-accent);outline:0!important;box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-edit-form{padding:15px;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);}
.gm-subform{padding:14px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);}
.gm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
.gm-inline{flex-direction:column;}
.gm-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}

/* \u4FBF\u7B7E */
.gm-composer{display:flex;flex-direction:column;gap:15px;min-width:0;}
.gm-composer-help{margin:-5px 0 0;padding-left:11px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));color:var(--gm-muted);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-composer>textarea{width:100%;min-height:172px;resize:vertical;padding:15px 16px;border:1px solid var(--gm-line-strong);border-radius:15px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:13px;line-height:1.7;box-shadow:inset 0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);transition:border-color .16s ease,box-shadow .16s ease;}
.gm-composer>textarea:focus{border-color:var(--gm-accent);outline:0!important;box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-composer>textarea::placeholder{color:var(--gm-muted);opacity:.78;}
.gm-composer-section{display:flex;flex-direction:column;gap:8px;}
.gm-form-label{color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.05em;}
.gm-switches{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;}
.gm-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-panel);}
.gm-seg-item{min-height:29px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:var(--gm-muted);font-size:11px;font-weight:600;transition:background .15s ease,color .15s ease,box-shadow .15s ease;}
.gm-seg-item:hover{color:var(--gm-ink);}
.gm-seg-item.is-active{background:var(--gm-panel-strong);color:var(--gm-accent-ink);box-shadow:0 1px 4px color-mix(in srgb,var(--gm-ink) 9%,transparent);}
.gm-check{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:7px!important;min-height:34px;color:var(--gm-secondary)!important;font-size:11px!important;font-weight:550!important;cursor:pointer;}
.gm-check input{width:15px!important;height:15px!important;min-height:0!important;margin:0;accent-color:var(--gm-accent);}
.gm-more{border-top:1px solid var(--gm-line);padding-top:12px;}
.gm-more summary{cursor:pointer;color:var(--gm-muted);font-size:11px;font-weight:620;list-style:none;}
.gm-more summary::-webkit-details-marker{display:none;}
.gm-more summary::before{content:"\uFF0B";display:inline-block;width:17px;color:var(--gm-accent-ink);}
.gm-more[open] summary::before{content:"\uFF0D";}
.gm-more .gm-fields{margin-top:11px;}
.gm-near{display:flex;flex-direction:column;gap:8px;padding:13px;border:1px solid color-mix(in srgb,var(--gm-accent) 28%,var(--gm-line));border-radius:13px;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;line-height:1.55;}
.gm-near-title{display:flex;align-items:flex-start;gap:7px;color:var(--gm-accent-ink);font-weight:680;}
.gm-near-title svg{flex:none;margin-top:1px;}
.gm-near-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 7px;padding-top:8px;border-top:1px solid color-mix(in srgb,var(--gm-accent) 16%,var(--gm-line));}
.gm-near-row code{font-family:var(--gm-mono);font-size:10px;padding:1px 5px;border-radius:5px;background:var(--gm-panel);}
.gm-inline-error{margin:0;box-shadow:none;}
.gm-composer-actions{padding-top:3px;}

/* \u4F1A\u8BDD\u89C6\u89D2 */
.gm-preview{margin-top:auto;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-panel);overflow:hidden;}
.gm-preview summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:47px;padding:0 13px;cursor:pointer;list-style:none;}
.gm-preview summary::-webkit-details-marker{display:none;}
.gm-preview summary:hover{background:color-mix(in srgb,var(--gm-accent-wash) 58%,transparent);}
.gm-preview-title{display:inline-flex;align-items:center;gap:7px;color:var(--gm-secondary);font-size:11.5px;font-weight:680;}
.gm-preview-title svg{color:var(--gm-accent-ink);}
.gm-preview-hint{color:var(--gm-muted);font-size:10px;text-align:right;}
.gm-preview[open] summary{border-bottom:1px solid var(--gm-line);}
.gm-preview-body{display:flex;flex-direction:column;gap:11px;padding:13px;}
.gm-preview-desc{margin:0;color:var(--gm-muted);font-size:10.5px;line-height:1.6;}
.gm-preview .gm-fields{grid-template-columns:1fr;}
.gm-preview>.gm-preview-body>.gm-btn{align-self:flex-start;}
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.55;}
.gm-pre{margin:0;max-height:360px;overflow:auto;padding:12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;line-height:1.62;white-space:pre-wrap;overflow-wrap:anywhere;}

/* \u52A0\u8F7D */
.gm-loading{flex:1;min-height:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-loading-rail{padding:24px 18px;border-right:1px solid var(--gm-line);background:var(--gm-rail);}
.gm-loading-main{padding:20px 22px;border-right:1px solid var(--gm-line);}
.gm-loading-reader{padding:34px 22px;}

@keyframes gm-pulse{0%,100%{opacity:.5}50%{opacity:.9}}
@keyframes gm-inspector-in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}

@container gaea-memory (max-width:1080px){
  .gm-workspace{grid-template-columns:212px minmax(0,1fr);}
  .gm-loading{grid-template-columns:212px minmax(0,1fr);}
  .gm-loading-reader{display:none;}
  .gm-inspector{display:none;}
  .gm-root.has-inspector .gm-inspector{position:absolute;z-index:30;inset:0 0 0 auto;display:flex;width:min(440px,88%);border-left:1px solid var(--gm-line-strong);box-shadow:-20px 0 60px color-mix(in srgb,var(--gm-ink) 18%,transparent);animation:gm-inspector-in .2s ease-out;}
  .gm-root.has-inspector .gm-inspector-close{display:inline-flex;align-self:flex-end;margin:-8px -6px -5px 0;}
  .gm-root.has-inspector .gm-inspector-scrim{position:absolute;z-index:25;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:color-mix(in srgb,var(--gm-ink) 22%,transparent);backdrop-filter:blur(1.5px);}
}

@container gaea-memory (max-width:760px){
  .gm-head{align-items:flex-start;gap:12px;padding:13px 15px 12px;}
  .gm-mark{width:38px;height:38px;border-radius:11px;}
  .gm-id-text h1{font-size:23px;}
  .gm-id-text p{margin-top:3px;font-size:10.5px;line-height:1.5;}
  .gm-revision{display:none;}
  .gm-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .gm-rail{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:9px 13px;overflow:visible;padding:11px 14px;border-right:0;border-bottom:1px solid var(--gm-line);}
  .gm-rail-overview{display:flex;align-items:center;gap:11px;flex:1 1 auto;}
  .gm-rail-overview .gm-rail-eyebrow,.gm-rail-total span{display:none;}
  .gm-rail-total{margin:0;}
  .gm-rail-total strong{font-size:24px;}
  .gm-metrics{display:flex;flex-wrap:wrap;gap:5px;}
  .gm-metric{min-height:27px;padding:0 7px;border-radius:8px;font-size:10px;}
  .gm-metric:last-child:nth-child(odd){grid-column:auto;}
  .gm-rail-filters{flex:1 0 100%;}
  .gm-rail-filters .gm-rail-eyebrow{display:none;}
  /* \u7B5B\u9009\u6807\u7B7E\u6A2A\u6392\u6210\u94AE\uFF1A36px \u9AD8\u624D\u70B9\u5F97\u51C6\uFF08\u89E6\u63A7\u4E0B\u9650\uFF09\uFF0C\u5B57\u53F7\u8DDF\u7740\u5230 12px */
  .gm-filter-list{flex-direction:row;flex-wrap:wrap;gap:6px;}
  .gm-filter{width:auto;min-height:36px;padding:0 11px;border:1px solid var(--gm-line);border-radius:9px;background:var(--gm-panel);font-size:12px;}
  .gm-filter.is-active{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));}
  .gm-rail-engine,.gm-rail-foot{display:none;}
  .gm-main-head{padding:11px 14px;}
  .gm-main-scroll{padding:18px 14px 42px;}
  .gm-content-note{display:none;}
  .gm-root.has-inspector .gm-inspector{width:min(440px,92%);}
}

@container gaea-memory (max-width:540px){
  .gm-head{padding:11px 12px;}
  .gm-identity{gap:9px;}
  .gm-mark{width:35px;height:35px;}
  .gm-title-line{gap:7px;}
  .gm-id-text h1{font-size:21px;}
  .gm-seal{padding:1px 5px;font-size:9.5px;}
  .gm-id-text p{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gm-head-actions{gap:6px;}
  .gm-refresh{width:36px;padding:0;}
  .gm-refresh .gm-btn-label{display:none;}
  .gm-head-actions .is-primary{min-height:36px;padding:0 10px;}
  .gm-rail{padding:9px 11px;}
  .gm-rail-total strong{font-size:21px;}
  .gm-metric{padding:0 6px;}
  .gm-main-head{padding:10px 11px;}
  .gm-main-scroll{padding:16px 11px 38px;}
  .gm-section-title{font-size:17px;}
  .gm-card{padding:13px 12px 12px 16px;}
  .gm-group-add{display:none;}
  .gm-ws{margin-left:8px;padding-left:9px;}
  .gm-hit{grid-template-columns:minmax(0,1fr);gap:5px;}
  .gm-score{justify-self:end;min-width:0;padding:3px 7px;}
  .gm-empty,.gm-no-results,.gm-filter-empty{flex-wrap:wrap;padding:18px;}
  .gm-empty>.gm-btn{margin-left:0;}
  .gm-filter-empty>.gm-btn{margin-left:0;}
  .gm-fields,.gm-detail-actions{grid-template-columns:1fr;}
  .gm-root.has-inspector .gm-inspector{width:100%;padding:16px 14px 28px;box-shadow:none;}
  .gm-root.has-inspector .gm-inspector-scrim{display:none;}
  .gm-detail-head h2{font-size:22px;}
  .gm-detail-body-wrap{padding:18px 17px 20px;}
  .gm-preview-hint{display:none;}
}

@media (prefers-reduced-motion:reduce){
  .gm-root *,.gm-root *::before,.gm-root *::after{scroll-behavior:auto!important;animation:none!important;transition:none!important;}
}
`;
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, MemoryPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 54, label: "\u8BB0\u5FC6\u5E93" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_MEMORY_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
