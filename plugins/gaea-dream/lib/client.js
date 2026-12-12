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

// plugins/gaea-dream/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-dream";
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
      (0, import_jsx_runtime.jsx)("path", { d: "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z" }),
      (0, import_jsx_runtime.jsx)("circle", { cx: 8.5, cy: 11, r: 1 }),
      (0, import_jsx_runtime.jsx)("circle", { cx: 12, cy: 7.5, r: 1 })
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
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 20, fontWeight: 650 }, children: "\u7ED8\u68A6" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea V5 \xB7 M1 \u9762\u677F\u58F3 \xB7 M5 \u65BD\u5DE5" })
        ] }),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u7ED8\u68A6\u4E3B\u9875\uFF1A\u56FE\u5E93\u4E0E\u751F\u6210\uFF08ComfyUI / GLM \u751F\u56FE\u3001\u62A0\u56FE\u6269\u56FE\uFF09\uFF0Cimage_gen \u6309\u9884\u8BBE\u5F00\u653E\u3002" }),
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: h(10) }, children: [
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u56FE\u5E93" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u751F\u6210\u56FE\u4E0E\u7F16\u8F91\u5386\u53F2\u7684\u672C\u673A\u56FE\u5E93\u3002" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u751F\u6210" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u6587\u751F\u56FE\u4E0E\u56FE\u7247\u7F16\u8F91\u5165\u53E3\uFF08\u8D70 Gaea \u65C1\u8F66 internal/ai\uFF09\u3002" })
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
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 43, label: "\u7ED8\u68A6" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_DREAM_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
