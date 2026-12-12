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
var PANEL_ID = "gaea-wenxue";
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
      (0, import_jsx_runtime.jsx)("path", { d: "M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M7 7h2M7 11h2" })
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
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 20, fontWeight: 650 }, children: "\u6587\u5B66" }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea V5 \xB7 M1 \u9762\u677F\u58F3 \xB7 M4 \u65BD\u5DE5" })
        ] }),
        (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u6587\u5B66\u4E3B\u9875\uFF1A\u89D2\u8272\u5E93\u3001\u4E66\u67B6\u4E0E\u8BE5\u9884\u8BBE\u7684\u6700\u8FD1\u4F1A\u8BDD\uFF1B\u9690\u79C1\u4FDD\u62A4\uFF08PIN/\u9690\u85CF/\u5931\u7126\u906E\u7F69\uFF09\u968F\u9884\u8BBE\u8FC1\u5165\u3002" }),
        (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: h(10) }, children: [
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u4E66\u67B6\u4E0E\u89D2\u8272\u5E93" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u4E66\u7A3F\u7BA1\u7406\u3001\u89D2\u8272\u5361\u5E93\uFF08\u5E76\u5165\u9884\u8BBE\uFF09\u3002" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u6700\u8FD1\u4F1A\u8BDD" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "\u6587\u5B66\u9884\u8BBE\u7684\u6700\u8FD1\u4F1A\u8BDD\u5217\u8868\u4E0E\u65B0\u5EFA\u4F1A\u8BDD\u3002" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: "\u4E13\u5C5E\u5DE5\u5177" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: "21 \u4E2A wenxue_* \u5DE5\u5177 + \u7ED8\u68A6\u751F\u56FE\uFF1B\u53F3\u680F\u9875\u7B7E\uFF08\u63D2\u56FE/\u65F6\u95F4\u7EBF\uFF09\u8D34\u4F1A\u8BDD\u8D70\u3002" })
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
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 42, label: "\u6587\u5B66" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_WENXUE_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
