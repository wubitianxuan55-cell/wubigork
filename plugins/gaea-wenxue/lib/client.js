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
var import_jsx_runtime = require("react/jsx-runtime");
var import_react = require("react");
var PANEL_ID = "gaea-wenxue";
var API = "/gaea/wapi";
async function api(path, opts) {
  const r = await fetch(API + path, opts);
  const j = await r.json().catch(() => ({ ok: false, error: "HTTP " + r.status }));
  if (!j.ok) throw new Error(j.error || "\u8BF7\u6C42\u5931\u8D25");
  return j;
}
var btn = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 6,
  padding: "3px 10px",
  background: "var(--dsw-alias-bg-layer-2)",
  color: "var(--dsw-alias-label-primary)",
  fontSize: 12,
  cursor: "pointer"
};
var input = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 6,
  padding: "3px 8px",
  background: "var(--dsw-alias-bg-base)",
  color: "var(--dsw-alias-label-primary)",
  fontSize: 12,
  width: "100%",
  boxSizing: "border-box"
};
var card = {
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 8,
  padding: "10px 12px",
  background: "var(--dsw-alias-bg-layer-1)",
  display: "flex",
  flexDirection: "column",
  gap: 6
};
var rowLine = { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, minWidth: 0 };
function Btn({ onClick, children }) {
  return (0, import_jsx_runtime.jsx)("button", { style: btn, onClick, children });
}
function orDash(v) {
  return v ? v : "\u2014";
}
function useCurrentBook(sessionId, useSessions) {
  const [book, setBook] = (0, import_react.useState)(() => typeof window !== "undefined" && window.__GAEA_BOARD_WS_NAME__ || "");
  const cwd = typeof useSessions === "function" ? useSessions((state) => {
    let row;
    if (sessionId !== void 0 && state.byId && state.byId[sessionId]) row = state.byId[sessionId];
    if (!row && state.ids) {
      for (const id of state.ids) {
        const cand = state.byId[id];
        if (cand && cand.retainedBy && cand.retainedBy.mainView) {
          row = cand;
          break;
        }
      }
    }
    return row ? String(row.cwd || "") : "";
  }) : "";
  (0, import_react.useEffect)(() => {
    let name = "";
    if (cwd) {
      const segs = cwd.replace(/[\\/]+$/, "").split(/[\\/]/);
      name = segs[segs.length - 1] || "";
    } else if (typeof window !== "undefined" && window.__GAEA_BOARD_WS_NAME__) {
      name = window.__GAEA_BOARD_WS_NAME__;
    }
    setBook(name);
  }, [cwd]);
  return book;
}
function ShelfTab({ onPickBook }) {
  const [books, setBooks] = (0, import_react.useState)(null);
  const [root, setRoot] = (0, import_react.useState)("");
  const [err, setErr] = (0, import_react.useState)("");
  const load = () => api("/shelf").then((j) => {
    setBooks(j.books || []);
    setRoot(j.root || "");
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    load();
  }, []);
  if (err) return (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err });
  if (!books) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
    (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: `\u4E66\u5E93\u6839 ${root}\uFF08\u65B0\u4E66=\u6587\u5B66\u677F\u5757\u300C\u6DFB\u52A0\u5DE5\u4F5C\u533A\u300D\uFF0C\u5F3A\u5236\u5EFA\u5728\u6B64\u6839\u4E0B\uFF09\u3002\u5199\u4F5C/\u5F55\u5165\u8D70\u6587\u5B66\u677F\u5757\u4F1A\u8BDD\uFF1B\u8BBE\u5B9A/\u9605\u8BFB\u9875\u7B7E\u5148\u5728\u4E0B\u65B9\u9009\u4E66\u3002` }),
    books.map((bk) => (0, import_jsx_runtime.jsxs)("div", { style: { ...card, cursor: "pointer" }, onClick: () => onPickBook(bk.name), children: [
      (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
        (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 13.5, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: bk.name }),
        bk.adultLevel ? (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)", flex: "none", border: "1px solid var(--dsw-alias-border-l2)", borderRadius: 4, padding: "1px 6px" }, children: bk.adultLevel }) : null
      ] }),
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11.5, color: "var(--dsw-alias-label-secondary)" }, children: `\u7AE0\u8282 ${bk.chapters}\uFF08${bk.words} \u5B57\uFF09\uFF5C\u5B9A\u7A3F ${bk.finals}\uFF5C\u4E66\u5185\u89D2\u8272\u5361 ${bk.characters}${bk.hasInfo ? "\uFF5C\u4E66\u7C4D\u4FE1\u606F.md \u2713" : "\uFF5C\u7F3A \u4E66\u7C4D\u4FE1\u606F.md"}` })
    ] }, bk.name)),
    books.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u4E66\u5E93\u4E3A\u7A7A\u2014\u2014\u6587\u5B66\u677F\u5757\u300C\u6DFB\u52A0\u5DE5\u4F5C\u533A\u300D\u65B0\u5EFA\u7B2C\u4E00\u672C\u4E66\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function kindLabel(k) {
  return k === "builtin" ? "\u5185\u7F6E" : k === "assistant" ? "\u52A9\u624B" : "\u81EA\u5EFA";
}
function CharacterDetail({ id, onBack }) {
  const [data, setData] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const [portrait, setPortrait] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    api("/character?id=" + encodeURIComponent(id)).then((j) => {
      setData(j.character);
      setErr("");
    }).catch((e) => setErr(String(e)));
    api("/portrait?id=" + encodeURIComponent(id)).then((j) => setPortrait(j.url || "")).catch(() => setPortrait(""));
  }, [id]);
  if (err) return (0, import_jsx_runtime.jsxs)("div", { children: [
    (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err }),
    (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u8FD4\u56DE" })
  ] });
  if (!data) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)(Btn, { onClick: onBack, children: "\u2190 \u89D2\u8272\u5E93" }),
      (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 14, flex: 1 }, children: data.name }),
      (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: kindLabel(data.kind) })
    ] }),
    (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 10 }, children: [
      portrait ? (0, import_jsx_runtime.jsx)("img", { src: portrait, style: { width: 120, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid var(--dsw-alias-border-l2)", flex: "none" } }) : null,
      (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 3, fontSize: 12, minWidth: 0 }, children: [
        (0, import_jsx_runtime.jsx)("div", { children: `\u5B9A\u4F4D\uFF1A${orDash(data.roleType)}\uFF5C\u6027\u522B\uFF1A${orDash(data.gender)}\uFF5C\u5E74\u9F84\uFF1A${orDash(data.age)}` }),
        data.Tags && data.Tags.length > 0 ? (0, import_jsx_runtime.jsx)("div", { children: `\u6807\u7B7E\uFF1A${data.Tags.join("\u3001")}` }) : null,
        data.Background ? (0, import_jsx_runtime.jsxs)("div", { style: { color: "var(--dsw-alias-label-secondary)" }, children: ["\u80CC\u666F\uFF1A", data.Background] }) : null,
        data.Personality ? (0, import_jsx_runtime.jsxs)("div", { style: { color: "var(--dsw-alias-label-secondary)" }, children: ["\u6027\u683C\uFF1A", data.Personality] }) : null,
        data.Arc ? (0, import_jsx_runtime.jsxs)("div", { style: { color: "var(--dsw-alias-label-secondary)" }, children: ["\u5F27\u7EBF\uFF1A", data.Arc] }) : null,
        data.Notes ? (0, import_jsx_runtime.jsxs)("div", { style: { color: "var(--dsw-alias-label-secondary)" }, children: ["\u5907\u6CE8\uFF1A", data.Notes] }) : null
      ] })
    ] }),
    data.DialogueSamples && data.DialogueSamples.length > 0 ? (0, import_jsx_runtime.jsxs)("div", { style: card, children: [
      (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12.5, fontWeight: 600 }, children: "\u53F0\u8BCD\u6837\u4F8B" }),
      (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3 }, children: data.DialogueSamples.map((t, i) => (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)" }, children: "- " + t }, i)) })
    ] }) : null,
    (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea \u89D2\u8272\u5E93\u53EA\u8BFB\uFF08V4 \u540C\u7EA2\u7EBF\uFF09\uFF1A\u5199\u5165\u4ECD\u7531 V4 \u89D2\u8272\u9762\u677F\u7EF4\u62A4\uFF1B\u5C0F\u8BF4\u5185\u7528\u5361\u8D70\u6587\u5B66\u4F1A\u8BDD wenxue_character_import\uFF08\u540C\u540D\u547D\u4E2D\u5373\u5BFC\u5165\u518D\u672C\u5730\u5316\uFF09\u3002" })
  ] });
}
function GaeaLibSection({ onOpen }) {
  const [kw, setKw] = (0, import_react.useState)("");
  const [items, setItems] = (0, import_react.useState)([]);
  const [err, setErr] = (0, import_react.useState)("");
  const search = (q) => api("/characters?query=" + encodeURIComponent(q ?? kw ?? "")).then((j) => {
    setItems(j.characters || []);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    search("");
  }, []);
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("input", { style: input, placeholder: "\u641C Gaea \u89D2\u8272\u5E93\uFF08\u540D\u79F0/\u6807\u7B7E/\u6027\u683C\uFF09", value: kw, onChange: (e) => setKw(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter") search();
      } }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => search(), children: "\u641C" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 440, overflowY: "auto" }, children: items.map((c) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "3px 6px" }, onClick: () => onOpen(c.id), children: (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `${c.name}\uFF08${kindLabel(c.kind)}${c.gender ? "\xB7" + c.gender : ""}${c.age ? "\xB7" + c.age : ""}\uFF09${c.roleType ? "\uFF5C" + c.roleType : ""}` }) }, c.id)) }),
    items.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea \u89D2\u8272\u5E93\u4E3A\u7A7A\u2014\u2014V4 \u89D2\u8272\u9762\u677F\u5EFA\u5361\u540E\u7ECF -migrate-charlib-from \u540C\u6B65\u5230 V5\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function BookCardsSection({ book }) {
  const [cards, setCards] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [content, setContent] = (0, import_react.useState)("");
  const load = () => {
    if (!book) {
      setCards([]);
      return;
    }
    api("/book-characters?book=" + encodeURIComponent(book)).then((j) => {
      setCards(j.cards || []);
      setErr("");
      setCur(null);
      setContent("");
    }).catch((e) => setErr(String(e)));
  };
  (0, import_react.useEffect)(() => {
    load();
  }, [book]);
  const open = (path) => {
    setCur(path);
    api("/book-character?book=" + encodeURIComponent(book) + "&path=" + encodeURIComponent(path)).then((j) => {
      setContent(j.content || "");
      setErr("");
    }).catch((e) => setErr(String(e)));
  };
  if (!book) return (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5148\u5728\u4E0A\u65B9\u586B\u4E66\u540D\uFF08\u6216\u4E66\u67B6\u70B9\u9009\uFF09\u2014\u2014\u672C\u4E66\u89D2\u8272\u5361\u5728 \u4E66\u76EE\u5F55/\u89D2\u8272/ \u4E0B\u3002" });
  if (err) return (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err });
  if (!cards) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11.5, color: "var(--dsw-alias-label-tertiary)" }, children: `\u300A${book}\u300B\u89D2\u8272\u5361\uFF08\u5355\u5411\uFF1A\u4ECE Gaea \u5E93\u5BFC\u5165\u6216\u81EA\u5199\u843D\u5361\uFF0C\u4E0D\u56DE\u5199\u5171\u7528\u5E93\uFF1B\u7F16\u8F91\u8D70\u6587\u5B66\u4F1A\u8BDD wenxue_character_write\uFF09\u3002` }),
    (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 10 }, children: [
      (0, import_jsx_runtime.jsx)("div", { style: { width: 240, flex: "none", display: "flex", flexDirection: "column", gap: 2, maxHeight: 420, overflowY: "auto" }, children: cards.length === 0 ? (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u672C\u4E66\u8FD8\u6CA1\u6709\u89D2\u8272\u5361\u2014\u2014\u6587\u5B66\u4F1A\u8BDD wenxue_character_write \u5199\u5361\uFF0C\u6216 wenxue_character_import \u4ECE Gaea \u5E93\u5BFC\u5165\u3002" }) : cards.map((c) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "4px 6px", background: cur === c.path ? "var(--dsw-alias-state-business-primary)" : "transparent", color: cur === c.path ? "var(--dsw-alias-label-primary-inverted)" : "inherit" }, onClick: () => open(c.path), children: (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }, children: `${c.name}\uFF08${c.words}\uFF09` }) }, c.path)) }),
      content ? (0, import_jsx_runtime.jsx)("pre", { style: { flex: 1, minWidth: 0, margin: 0, fontSize: 12.5, whiteSpace: "pre-wrap", lineHeight: 1.6, maxHeight: 440, overflowY: "auto", fontFamily: "inherit", border: "1px solid var(--dsw-alias-border-l2)", borderRadius: 8, padding: "10px 12px", background: "var(--dsw-alias-bg-layer-1)" }, children: content }) : (0, import_jsx_runtime.jsx)("div", { style: { flex: 1, fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5DE6\u4FA7\u9009\u4E00\u5F20\u5361\u67E5\u770B\u5168\u6587\u3002" })
    ] })
  ] });
}
function CharactersTab({ book }) {
  const [section, setSection] = (0, import_react.useState)("gaea");
  const [detailId, setDetailId] = (0, import_react.useState)(null);
  const subBtn = (k, label) => (0, import_jsx_runtime.jsx)("button", {
    style: { ...btn, background: section === k ? "var(--dsw-alias-state-business-primary)" : "var(--dsw-alias-bg-layer-2)", color: section === k ? "var(--dsw-alias-label-primary-inverted)" : "var(--dsw-alias-label-primary)", border: "none" },
    onClick: () => {
      setSection(k);
      setDetailId(null);
    },
    children: label
  });
  if (section === "gaea" && detailId !== null) return (0, import_jsx_runtime.jsx)(CharacterDetail, { id: detailId, onBack: () => setDetailId(null) });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, flexWrap: "wrap" }, children: [
      subBtn("gaea", "Gaea \u5E93\uFF08\u5171\u7528\uFF09"),
      subBtn("book", "\u672C\u4E66\u89D2\u8272\u5361\uFF08\u5355\u5411\uFF09"),
      section === "book" ? (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11.5, color: "var(--dsw-alias-label-tertiary)", flex: "none" }, children: `\u4E66\uFF1A${book || "\uFF08\u672A\u7ED1\u5B9A\u2014\u2014\u9876\u90E8\u4E0B\u62C9\u9009\u62E9\uFF09"}` }) : null
    ] }),
    section === "gaea" && (0, import_jsx_runtime.jsx)(GaeaLibSection, { onOpen: setDetailId }),
    section === "book" && (0, import_jsx_runtime.jsx)(BookCardsSection, { book })
  ] });
}
function SettingsTab({ book }) {
  const [docs, setDocs] = (0, import_react.useState)(null);
  const [dir, setDir] = (0, import_react.useState)("");
  const [err, setErr] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [content, setContent] = (0, import_react.useState)("");
  const load = () => {
    if (!book) {
      setDocs([]);
      return;
    }
    api("/settings?book=" + encodeURIComponent(book)).then((j) => {
      setDocs(j.settings || []);
      setDir(j.dir || "");
      setErr("");
      setCur(null);
      setContent("");
    }).catch((e) => setErr(String(e)));
  };
  (0, import_react.useEffect)(() => {
    load();
  }, [book]);
  const open = (path) => {
    setCur(path);
    api("/setting?book=" + encodeURIComponent(book) + "&path=" + encodeURIComponent(path)).then((j) => {
      setContent(j.content || "");
      setErr("");
    }).catch((e) => setErr(String(e)));
  };
  if (!book) return (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5148\u5728\u4E0A\u65B9\u586B\u4E66\u540D\uFF0C\u6216\u5230\u4E66\u67B6\u70B9\u9009\u4E00\u672C\u4E66\u3002" });
  if (err) return (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err });
  if (!docs) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: `\u300A${book}\u300B\u8BBE\u5B9A\u76EE\u5F55\uFF1A${dir || "\u672A\u627E\u5230\uFF08\u8BBE\u5B9A/\u3001worldview/\u3001\u8BBE\u5B9A\u96C6/\uFF09"}` }),
    docs.length === 0 ? (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u8BBE\u5B9A\u76EE\u5F55\u4E3A\u7A7A\u2014\u2014\u4E16\u754C\u89C2/\u4F53\u7CFB/\u52BF\u529B/\u5730\u7406\u6587\u6863\u653E \u4E66\u76EE\u5F55/\u8BBE\u5B9A/ \u4E0B\u5373\u53EF\u88AB\u8BC6\u522B\u3002" }) : (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 200, overflowY: "auto" }, children: docs.map((d) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "3px 6px", background: cur === d.path ? "var(--dsw-alias-state-business-primary)" : "transparent", color: cur === d.path ? "var(--dsw-alias-label-primary-inverted)" : "inherit" }, onClick: () => open(d.path), children: `${d.name}\uFF08${d.words} \u5B57\uFF09` }, d.path)) }),
    content ? (0, import_jsx_runtime.jsx)("pre", { style: { ...card, margin: 0, fontSize: 12.5, whiteSpace: "pre-wrap", lineHeight: 1.6, maxHeight: 420, overflowY: "auto", fontFamily: "inherit" }, children: content }) : null
  ] });
}
function ReadTab({ book }) {
  const [chapters, setChapters] = (0, import_react.useState)(null);
  const [err, setErr] = (0, import_react.useState)("");
  const [cur, setCur] = (0, import_react.useState)(null);
  const [content, setContent] = (0, import_react.useState)("");
  const load = () => {
    if (!book) {
      setChapters([]);
      return;
    }
    api("/finals?book=" + encodeURIComponent(book)).then((j) => {
      setChapters(j.chapters || []);
      setErr("");
      setCur(null);
      setContent("");
    }).catch((e) => setErr(String(e)));
  };
  (0, import_react.useEffect)(() => {
    load();
  }, [book]);
  const open = (idx) => {
    if (idx < 0 || idx >= (chapters || []).length) return;
    const c = chapters[idx];
    setCur(idx);
    api("/final?book=" + encodeURIComponent(book) + "&path=" + encodeURIComponent(c.path)).then((j) => {
      setContent(j.content || "");
      setErr("");
    }).catch((e) => setErr(String(e)));
  };
  if (!book) return (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5148\u5728\u4E0A\u65B9\u586B\u4E66\u540D\uFF0C\u6216\u5230\u4E66\u67B6\u70B9\u9009\u4E00\u672C\u4E66\uFF08\u9605\u8BFB\u7A97\u6309 \u5B9A\u7A3F/ \u76EE\u5F55\u751F\u6210\uFF09\u3002" });
  if (err) return (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err });
  if (!chapters) return (0, import_jsx_runtime.jsx)("div", { children: "\u52A0\u8F7D\u4E2D\u2026" });
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 10 }, children: [
    (0, import_jsx_runtime.jsx)("div", { style: { width: 220, flex: "none", display: "flex", flexDirection: "column", gap: 2, maxHeight: 520, overflowY: "auto" }, children: chapters.length === 0 ? (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5B9A\u7A3F\u76EE\u5F55\u4E3A\u7A7A\u2014\u2014\u9605\u8BFB\u7A97\u6309 \u5B9A\u7A3F/ \u76EE\u5F55\u751F\u6210\uFF0C\u5148\u5728\u6587\u5B66\u4F1A\u8BDD\u91CC wenxue_final_write \u5165\u5E93\u3002" }) : chapters.map((c, idx) => (0, import_jsx_runtime.jsx)("div", { style: { ...rowLine, cursor: "pointer", borderRadius: 6, padding: "4px 6px", background: cur === idx ? "var(--dsw-alias-state-business-primary)" : "transparent", color: cur === idx ? "var(--dsw-alias-label-primary-inverted)" : "inherit" }, onClick: () => open(idx), children: (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }, children: `${c.number > 0 ? c.number + ". " : ""}${c.title}\uFF08${c.words}\uFF09` }) }, c.path)) }),
    (0, import_jsx_runtime.jsxs)("div", { style: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }, children: [
      cur !== null && chapters[cur] ? (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 650 }, children: chapters[cur].title }) : null,
      content ? (0, import_jsx_runtime.jsx)("pre", { style: { margin: 0, fontSize: 13.5, whiteSpace: "pre-wrap", lineHeight: 1.8, fontFamily: "inherit", maxHeight: 480, overflowY: "auto" }, children: content }) : (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u5DE6\u4FA7\u9009\u4E00\u7AE0\u5F00\u59CB\u9605\u8BFB\u3002" }),
      cur !== null && (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => open(cur - 1), children: "\u4E0A\u4E00\u7AE0" }),
        (0, import_jsx_runtime.jsx)(Btn, { onClick: () => open(cur + 1), children: "\u4E0B\u4E00\u7AE0" })
      ] })
    ] })
  ] });
}
function LogTab() {
  const [entries, setEntries] = (0, import_react.useState)([]);
  const [err, setErr] = (0, import_react.useState)("");
  const load = () => api("/logs?limit=150").then((j) => {
    setEntries(j.entries || []);
    setErr("");
  }).catch((e) => setErr(String(e)));
  (0, import_react.useEffect)(() => {
    load();
  }, []);
  return (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
    (0, import_jsx_runtime.jsxs)("div", { style: rowLine, children: [
      (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)", flex: 1 }, children: "\u65C1\u8F66\u8C03\u7528\u65E5\u5FD7\uFF08MCP + HTTP \u9762\uFF0C\u65B0\u2192\u65E7\uFF09" }),
      (0, import_jsx_runtime.jsx)(Btn, { onClick: () => load(), children: "\u5237\u65B0" })
    ] }),
    (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 2, maxHeight: 420, overflowY: "auto", fontSize: 11, fontFamily: "monospace" }, children: entries.map((e, i) => (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, borderTop: "1px solid var(--dsw-alias-border-l2)", paddingTop: 2 }, children: [
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", color: "var(--dsw-alias-label-tertiary)" }, children: (e.ts || "").slice(5, 22) }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 34, color: e.ok ? "var(--dsw-alias-label-tertiary)" : "var(--dsw-state-danger)" }, children: e.ok ? "\u2713" : "\u2717" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: `${e.transport} ${e.tool}${e.action ? " \xB7 " + e.action : ""}` }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: "none", width: 56, textAlign: "right", color: "var(--dsw-alias-label-tertiary)" }, children: e.durMs + "ms" }),
      (0, import_jsx_runtime.jsx)("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--dsw-state-danger)" }, children: e.err || "" })
    ] }, i)) }),
    entries.length === 0 && (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u6682\u65E0\u8BB0\u5F55\u3002" }),
    err && (0, import_jsx_runtime.jsx)("div", { style: { color: "var(--dsw-state-danger)", fontSize: 12 }, children: err })
  ] });
}
function WenxuePanel(props) {
  const [tab, setTab] = (0, import_react.useState)("read");
  const [bookOverride, setBookOverride] = (0, import_react.useState)(null);
  const [books, setBooks] = (0, import_react.useState)([]);
  const autoBook = useCurrentBook(props && props.sessionId, props && props.useSessions);
  const book = bookOverride !== null ? bookOverride : autoBook;
  (0, import_react.useEffect)(() => {
    api("/shelf").then((j) => setBooks(j.books || [])).catch(() => {
    });
  }, []);
  const selectBook = (0, import_jsx_runtime.jsx)("select", {
    style: { ...btn, maxWidth: 160, fontSize: 12 },
    value: book,
    onChange: (e) => setBookOverride(e.target.value),
    children: [
      (0, import_jsx_runtime.jsx)("option", { value: "", disabled: !autoBook, children: autoBook ? "\u8DDF\u968F\u5F53\u524D\u5DE5\u4F5C\u533A" : "\uFF08\u65E0\u7ED1\u5B9A\u2014\u2014\u6253\u5F00\u4E66\u5DE5\u4F5C\u533A\u540E\u81EA\u52A8\u8DDF\u968F\uFF09" }),
      books.map((bk) => (0, import_jsx_runtime.jsx)("option", { value: bk.name, children: bk.name }, bk.name)),
      autoBook && !books.some((bk) => bk.name === autoBook) ? (0, import_jsx_runtime.jsx)("option", { value: autoBook, children: autoBook + "\uFF08\u5F53\u524D\u5DE5\u4F5C\u533A\uFF09" }) : null
    ]
  });
  const tabBtn = (k, label) => (0, import_jsx_runtime.jsx)("button", {
    style: { ...btn, background: tab === k ? "var(--dsw-alias-state-business-primary)" : "var(--dsw-alias-bg-layer-2)", color: tab === k ? "var(--dsw-alias-label-primary-inverted)" : "var(--dsw-alias-label-primary)", border: "none" },
    onClick: () => setTab(k),
    children: label
  });
  return (0, import_jsx_runtime.jsxs)("div", {
    style: { height: "100%", width: "100%", padding: "18px 16px", overflowY: "auto", background: "var(--dsw-alias-bg-base)", color: "var(--dsw-alias-label-primary)", boxSizing: "border-box" },
    children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 18, fontWeight: 650, flex: 1 }, children: "\u6587\u5B66" }),
          tabBtn("shelf", "\u4E66\u67B6"),
          tabBtn("characters", "\u89D2\u8272\u5E93"),
          tabBtn("settings", "\u8BBE\u5B9A"),
          tabBtn("read", "\u9605\u8BFB"),
          tabBtn("logs", "\u65E5\u5FD7")
        ] }),
        (0, import_jsx_runtime.jsxs)("div", { style: { ...rowLine, flexWrap: "wrap" }, children: [
          (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)", flex: "none" }, children: "\u5F53\u524D\u4E66" }),
          selectBook,
          (0, import_jsx_runtime.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: book ? "" : "\u6253\u5F00\u4E66\u5DE5\u4F5C\u533A\u540E\u81EA\u52A8\u8DDF\u968F" })
        ] }),
        tab === "shelf" && (0, import_jsx_runtime.jsx)(ShelfTab, { onPickBook: (name) => {
          setBookOverride(name);
          setTab("read");
        } }),
        tab === "characters" && (0, import_jsx_runtime.jsx)(CharactersTab, {}),
        tab === "settings" && (0, import_jsx_runtime.jsx)(SettingsTab, { book }),
        tab === "read" && (0, import_jsx_runtime.jsx)(ReadTab, { book }),
        tab === "logs" && (0, import_jsx_runtime.jsx)(LogTab, {}),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: "\u89D2\u8272\u5E93\u53EA\u8BFB\uFF08\u5199\u5165\u4ECD\u7531 V4 \u89D2\u8272\u9762\u677F\u7EF4\u62A4\uFF09\uFF1B\u5199\u4F5C/\u5F55\u5165/\u6210\u518C\u8D70\u6587\u5B66\u677F\u5757\u4F1A\u8BDD\uFF08wenxue_* \u5DE5\u5177\uFF0C\u4E66\u5E93\u6839 C:/AI/tuwen\uFF09\u3002" })
      ] })
    ]
  });
}
function PanelIcon() {
  return (0, import_jsx_runtime.jsx)("svg", {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    children: [
      (0, import_jsx_runtime.jsx)("path", { d: "M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M7 7h2 M7 11h2" })
    ]
  });
}
var gateCtx = null;
var disposeDbTab = null;
function syncWenxueDbTab(visible) {
  if (gateCtx === null) return;
  if (visible && disposeDbTab === null) {
    disposeDbTab = gateCtx.slots.register(
      { name: "conversation.view", id: "wenxue-charlib", order: 37, label: () => "\u6587\u5B66\u5E93" },
      WenxuePanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function WenxueTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.((state) => {
    const row = sessionId !== void 0 ? state.byId[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  });
  (0, import_react.useEffect)(() => {
    syncWenxueDbTab(preset === "wenxue");
  }, [preset]);
  return null;
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, WenxuePanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 42, label: "\u6587\u5B66" }, PanelIcon)
  );
  gateCtx = ctx;
  ctx.slots.inject(
    "conversation.session.header.actions",
    () => ctx.slots.register({ name: "conversation.session.header.actions", id: "wenxue-db-gate", order: 902 }, WenxueTabGate)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_WENXUE_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
