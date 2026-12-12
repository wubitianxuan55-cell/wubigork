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
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-proposal";
var h = (n) => `${Math.round(n * 10) / 10}px`;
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
      (0, import_jsx_runtime.jsx)("path", { d: "M7 3h8l4 4v14H7V3Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M15 3v4h4" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M10 12h6M10 16h6" })
    ]
  });
}
function cardStyle() {
  return {
    background: "var(--dsw-alias-bg-layer-1)",
    border: "1px solid var(--dsw-alias-border-l2)",
    borderRadius: 10,
    padding: `${h(14)} ${h(18)}`,
    display: "flex",
    flexDirection: "column",
    gap: h(6)
  };
}
function BoardPanel() {
  return (0, import_jsx_runtime.jsxs)("div", {
    style: {
      height: "100%",
      width: "100%",
      overflowY: "auto",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      background: "var(--dsw-alias-bg-base)",
      color: "var(--dsw-alias-label-primary)",
      boxSizing: "border-box",
      padding: `${h(40)} ${h(24)}`
    },
    children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { width: "100%", maxWidth: 760, display: "flex", flexDirection: "column", gap: h(18) }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "baseline", gap: h(10) }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 20, fontWeight: 650 }, children: "\u65B9\u6848" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea V5 \xB7 M1 \u9762\u677F\u58F3 \xB7 M3 \u65BD\u5DE5" })
        ] }),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u65B9\u6848\u4E3B\u9875\uFF1A\u65B9\u6848\u5E93\uFF08\u56DB\u7EA7\u6807\u9898\u3001\u4E09\u8DEF\u68C0\u7D22\uFF09\u3001\u8BE5\u9884\u8BBE\u7684\u6700\u8FD1\u4F1A\u8BDD\u4E0E\u65B0\u5EFA\u4F1A\u8BDD\u3002" }),
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: h(10) }, children: [
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u65B9\u6848\u5E93" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u56DB\u7EA7\u6807\u9898\u76EE\u5F55\u3001\u5168\u6587/\u6807\u9898/\u6807\u7B7E\u4E09\u8DEF\u68C0\u7D22\u3001\u677F\u5757\u7EF4\u5EA6\u3002" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u6700\u8FD1\u4F1A\u8BDD" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u65B9\u6848\u9884\u8BBE\u7684\u6700\u8FD1\u4F1A\u8BDD\u5217\u8868\u4E0E\u65B0\u5EFA\u4F1A\u8BDD\u3002" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u4E13\u5C5E\u5DE5\u5177" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u65B9\u6848\u65CF 6 \u5DE5\u5177 + \u957F\u6587\u7F16\u5236 + \u6587\u6863\u4E3A\u4E3B\u5DE5\u5177\uFF08\u771F\u7F16\u8F91/\u6210\u518C/\u56FE\u8868/WPS \u8F6C\u6362\uFF09\uFF0C\u8D70\u65C1\u8F66\u3002" })
          ] })
        ] })
      ] })
    ]
  });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, BoardPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 41, label: "\u65B9\u6848" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_PROPOSAL_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
