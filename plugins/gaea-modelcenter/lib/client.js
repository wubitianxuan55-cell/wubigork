window.__ModuleLoader__.load({ id: 'gaea-modelcenter', factory: (require) => {
  (window).__GAEA_MODELCENTER__ = ((window).__GAEA_MODELCENTER__ || 0) + 1;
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

// plugins/gaea-modelcenter/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-modelcenter";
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
    children: [
      // 仪表盘：半圆刻度 + 指针
      (0, import_jsx_runtime.jsx)("path", { d: "M4 17a8 8 0 0 1 16 0" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M12 17l3.5-4.5" }),
      (0, import_jsx_runtime.jsx)("path", { d: "M5.5 20h13" })
    ]
  });
}
var CARDS = [
  {
    title: "\u9884\u8BBE\u6A21\u578B",
    desc: "\u6BCF\u4E2A\u9884\u8BBE\u4E00\u5957\u6A21\u578B\u7ED1\u5B9A\uFF1A\u804A\u5929 / \u9020\u4EF7 / \u65B9\u6848 / \u6587\u5B66\uFF0C\u5404\u81EA\u6307\u5B9A\u6A21\u578B\u4E0E\u601D\u8003\u5F3A\u5EA6\uFF0C\u65B0\u5EFA\u6216\u5207\u6362\u9884\u8BBE\u5373\u751F\u6548\u3002",
    status: "\u7ED1\u5B9A\u5DF2\u5728\u4F1A\u8BDD\u751F\u6548\uFF08preset-model\uFF09\xB7 \u8BBE\u7F6E\u5361 M5 \u65BD\u5DE5",
    ready: false
  },
  {
    title: "\u80FD\u529B\u5305\u6A21\u578B",
    desc: "\u751F\u56FE\u3001\u89C6\u89C9\u8BC6\u56FE\u3001\u5411\u91CF\u4E09\u8DEF\u6A21\u578B\u7684\u6A21\u578B\u8DEF\u7531\u4E0E\u5BC6\u94A5\uFF0C\u6309\u9884\u8BBE\u5F00\u653E\u3002",
    status: "M5 \u65BD\u5DE5",
    ready: false
  },
  {
    title: "\u672C\u5730\u5F15\u64CE",
    desc: "\u672C\u5730\u63A8\u7406\u5F15\u64CE\u7684\u542F\u505C\u3001\u663E\u5B58\u5360\u7528\u4E0E\u7A7A\u95F2\u9000\u51FA\u6258\u7BA1\u3002",
    status: "M5 \u65BD\u5DE5",
    ready: false
  }
];
function cardStyle() {
  return {
    background: "var(--dsw-alias-bg-layer-1)",
    border: "1px solid var(--dsw-alias-border-l2)",
    borderRadius: 10,
    padding: `${h(16)} ${h(18)}`,
    display: "flex",
    flexDirection: "column",
    gap: h(8)
  };
}
function ModelCenterPanel() {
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
      (0, import_jsx_runtime.jsxs)("div", {
        style: { width: "100%", maxWidth: 760, display: "flex", flexDirection: "column", gap: h(20) },
        children: [
          (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", alignItems: "baseline", gap: h(10) }, children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 20, fontWeight: 650 }, children: "\u6A21\u578B\u4E2D\u5FC3" }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "Gaea V5 \xB7 M1 \u9762\u677F\u58F3" })
          ] }),
          (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: h(12) }, children: CARDS.map((c) => (0, import_jsx_runtime.jsxs)("div", { style: cardStyle(), children: [
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 15, fontWeight: 600 }, children: c.title }),
            (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, lineHeight: 1.6, color: "var(--dsw-alias-label-secondary)" }, children: c.desc }),
            (0, import_jsx_runtime.jsxs)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary)" }, children: [
              (0, import_jsx_runtime.jsx)("span", {
                style: {
                  display: "inline-block",
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  marginRight: 6,
                  background: c.ready ? "var(--dsw-alias-brand-primary)" : "var(--dsw-alias-label-dimmed)"
                }
              }),
              c.status
            ] })
          ] })) }),
          (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)" }, children: "\u8DEF\u7531\u3001\u5BC6\u94A5\u4E0E\u6A21\u578B\u76EE\u5F55\u7531 DSH \u539F\u751F\u300C\u6A21\u578B\u300D\u8BBE\u7F6E\u9875\u7BA1\u7406\uFF1B\u672C\u9762\u677F\u8D1F\u8D23 Gaea \u4FA7\u7684\u4E09\u5F20\u5361\u3002" })
        ]
      })
    ]
  });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ModelCenterPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 51, label: "\u6A21\u578B\u4E2D\u5FC3" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_MODELCENTER_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
