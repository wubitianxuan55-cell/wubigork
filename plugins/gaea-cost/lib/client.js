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
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-cost";
var h = (n) => `${Math.round(n * 10) / 10}px`;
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
function CostPanel() {
  return (0, import_jsx_runtime.jsxs)("div", {
    style: { height: "100%", width: "100%", padding: `${h(40)} ${h(24)}`, overflowY: "auto", background: "var(--dsw-alias-bg-base)", color: "var(--dsw-alias-label-primary)", boxSizing: "border-box" },
    children: [
      (0, import_jsx_runtime.jsxs)("div", { style: { maxWidth: 720, margin: "0 auto", display: "flex", flexDirection: "column", gap: h(12) }, children: [
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "baseline", gap: h(10) }, children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 20, fontWeight: 650 }, children: "\u9020\u4EF7\u5E93" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "M2 \u65BD\u5DE5" })
        ] }),
        (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 14, fontWeight: 600 }, children: "\u9020\u4EF7\u6570\u636E\u5E93" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u6E05\u5355 / \u5B9A\u989D / \u5DE5\u6599\u673A\u4E09\u7EA7\u6811\uFF0C\u5BFC\u5165\u4E0E\u7F16\u8F91\uFF08\u8D70 Go \u65C1\u8F66\uFF09\u3002" })
        ] }),
        (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 14, fontWeight: 600 }, children: "\u4E13\u5C5E\u5DE5\u5177" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u9020\u4EF7\u65CF 4 \u5DE5\u5177 + cad_ask \u8BFB\u56FE + \u8868\u683C\u4E3A\u4E3B\u6587\u6863\u5DE5\u5177\uFF0C\u8D70 Go \u65C1\u8F66 MCP\u3002" })
        ] })
      ] })
    ]
  });
}
function RailIcon() {
  return (0, import_jsx_runtime.jsx)("svg", {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    children: [
      (0, import_jsx_runtime.jsx)("path", { d: "M6 3h12l1 4H5l1-4Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M5 7h14v3a7 7 0 0 1-14 0V7Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M12 17v4" })
    ]
  });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, CostPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 40, label: "\u9020\u4EF7" }, RailIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_COST_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
