window.__ModuleLoader__.load({ id: 'gaea-feedback', factory: (require) => {
  (window).__GAEA_FEEDBACK__ = ((window).__GAEA_FEEDBACK__ || 0) + 1;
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

// plugins/gaea-feedback/client/index.tsx
var index_exports = {};
__export(index_exports, {
  FEEDBACK_KIND: () => FEEDBACK_KIND,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var ID = "gaea-feedback";
var FEEDBACK_KIND = "gaea-feedback";
var TAB_ID = `${ID}/feedback`;
var API = "/api/gaea-feedback";
var TYPES = [
  { value: "suggestion", label: "\u5EFA\u8BAE" },
  { value: "bug", label: "\u7F3A\u9677" },
  { value: "other", label: "\u5176\u4ED6" }
];
var MAX_TEXT = 4e3;
var CSS = `
.gfb-root { display: flex; flex-direction: column; gap: 12px; height: 100%; overflow-y: auto; padding: 14px 16px; font-size: 13px; }
.gfb-form { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; }
.gfb-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.gfb-label { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.gfb-type { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.gfb-type.is-on { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.gfb-type:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-text { width: 100%; min-height: 96px; resize: vertical; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.gfb-text:focus { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.gfb-counter { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; text-align: right; }
.gfb-submit { align-self: flex-end; }
.gfb-notice { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.gfb-notice.is-error { color: var(--dsw-alias-state-danger-primary, #d03050); }
.gfb-list { display: flex; flex-direction: column; gap: 8px; }
.gfb-item { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; }
.gfb-item-head { display: flex; align-items: center; gap: 8px; }
.gfb-badge { padding: 1px 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); font-size: 11px; }
.gfb-time { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; }
.gfb-text-view { white-space: pre-wrap; word-break: break-word; color: var(--dsw-alias-label-primary); }
.gfb-meta { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; }
.gfb-withdraw { margin-left: auto; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; }
.gfb-withdraw:hover { color: var(--dsw-alias-state-danger-primary, #d03050); }
.gfb-withdraw:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-export { padding: 4px 12px; border: 1px solid var(--dsw-alias-state-business-primary); border-radius: 8px; background: transparent; color: var(--dsw-alias-state-business-primary); font: inherit; font-size: 12px; cursor: pointer; }
.gfb-export:disabled { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); cursor: default; }
.gfb-export:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); outline-offset: 1px; }
.gfb-item-check { margin: 0; }
.gfb-empty { padding: 24px 0; text-align: center; color: var(--dsw-alias-label-secondary); }
`;
var typeLabel = (value) => TYPES.find((t) => t.value === value)?.label || value;
var formatTime = (ts) => {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
function FeedbackTab(props) {
  const sessionId = typeof props?.sessionId === "string" ? props.sessionId : "";
  const useSessions = props?.useSessions;
  const preset = (0, import_react.useRef)("");
  if (typeof useSessions === "function") {
    preset.current = useSessions((state) => {
      const row = sessionId && state && state.byId ? state.byId[sessionId] : void 0;
      const values = row && row.projectionValues;
      return values && typeof values.agentPreset === "string" ? values.agentPreset : "";
    });
  }
  const [type, setType] = (0, import_react.useState)("suggestion");
  const [text, setText] = (0, import_react.useState)("");
  const [attach, setAttach] = (0, import_react.useState)(false);
  const [items, setItems] = (0, import_react.useState)([]);
  const [selected, setSelected] = (0, import_react.useState)(() => /* @__PURE__ */ new Set());
  const [notice, setNotice] = (0, import_react.useState)("");
  const [noticeError, setNoticeError] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const refresh = (0, import_react.useCallback)(async () => {
    try {
      const res = await fetch(`${API}`, { headers: { accept: "application/json" } });
      const doc = await res.json();
      if (doc && doc.ok && Array.isArray(doc.items)) {
        setItems(doc.items);
        setSelected((prev) => {
          const alive = new Set(doc.items.map((x) => x.id));
          const next = new Set([...prev].filter((id) => alive.has(id)));
          return next.size === prev.size ? prev : next;
        });
      }
    } catch {
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void refresh();
  }, [refresh]);
  const submit = (0, import_react.useCallback)(async () => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setNoticeError(false);
    setNotice("");
    try {
      const payload = { type, text: trimmed };
      if (attach && sessionId) payload.sessionId = sessionId;
      if (attach && sessionId && preset.current) payload.preset = preset.current;
      const res = await fetch(`${API}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      const doc = await res.json();
      if (doc && doc.ok) {
        setText("");
        setNotice("\u5DF2\u63D0\u4EA4\uFF0C\u8C22\u8C22\u53CD\u9988\u3002");
        await refresh();
      } else {
        setNoticeError(true);
        setNotice(`\u63D0\u4EA4\u5931\u8D25\uFF1A${doc && doc.error || `HTTP ${res.status}`}`);
      }
    } catch (error) {
      setNoticeError(true);
      setNotice(`\u63D0\u4EA4\u5931\u8D25\uFF1A${String(error && error.message || error)}`);
    } finally {
      setBusy(false);
    }
  }, [attach, busy, preset, refresh, sessionId, text, type]);
  const withdraw = (0, import_react.useCallback)(async (id) => {
    if (!window.confirm("\u64A4\u56DE\u8FD9\u6761\u53CD\u9988\uFF1F")) return;
    try {
      const res = await fetch(`${API}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const doc = await res.json();
      if (doc && doc.ok) {
        setNotice("\u5DF2\u64A4\u56DE\u3002");
        await refresh();
      } else {
        setNoticeError(true);
        setNotice(`\u64A4\u56DE\u5931\u8D25\uFF1A${doc && doc.error || `HTTP ${res.status}`}`);
      }
    } catch (error) {
      setNoticeError(true);
      setNotice(`\u64A4\u56DE\u5931\u8D25\uFF1A${String(error && error.message || error)}`);
    }
  }, [refresh]);
  const toggleOne = (0, import_react.useCallback)((id, on) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const toggleAll = (0, import_react.useCallback)((on) => {
    setSelected(on ? new Set(items.map((x) => x.id)) : /* @__PURE__ */ new Set());
  }, [items]);
  const exportSelected = (0, import_react.useCallback)(async () => {
    const ids = [...selected];
    if (ids.length === 0 || busy) return;
    setBusy(true);
    setNoticeError(false);
    setNotice("");
    try {
      const res = await fetch(`${API}/export`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids, sessionId: sessionId || void 0 })
      });
      const doc = await res.json();
      if (doc && doc.ok) {
        setNotice(`\u5DF2\u5BFC\u51FA ${doc.count} \u6761 \u2192 ${doc.path}`);
        await refresh();
      } else {
        setNoticeError(true);
        setNotice(`\u5BFC\u51FA\u5931\u8D25\uFF1A${doc && doc.error || `HTTP ${res.status}`}`);
      }
    } catch (error) {
      setNoticeError(true);
      setNotice(`\u5BFC\u51FA\u5931\u8D25\uFF1A${String(error && error.message || error)}`);
    } finally {
      setBusy(false);
    }
  }, [busy, refresh, selected, sessionId]);
  const canSubmit = text.trim().length > 0 && !busy;
  const allSelected = items.length > 0 && items.every((x) => selected.has(x.id));
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-form", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gfb-label", children: "\u7C7B\u578B" }),
        TYPES.map((t) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: `gfb-type${type === t.value ? " is-on" : ""}`,
            onClick: () => setType(t.value),
            children: t.label
          },
          t.value
        ))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "textarea",
        {
          className: "gfb-text",
          "aria-label": "\u53CD\u9988\u5185\u5BB9",
          placeholder: "\u5199\u4E0B\u4F60\u5BF9 Gaea \u7684\u5EFA\u8BAE\u6216\u9047\u5230\u7684\u95EE\u9898\u2026",
          maxLength: MAX_TEXT,
          value: text,
          onChange: (e) => setText(e.target.value)
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-counter", children: [
        text.length,
        " / ",
        MAX_TEXT
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gfb-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gfb-row", style: { gap: 5 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            type: "checkbox",
            "aria-label": "\u9644\u5E26\u5F53\u524D\u4F1A\u8BDD",
            disabled: !sessionId,
            checked: attach && !!sessionId,
            onChange: (e) => setAttach(e.target.checked)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gfb-label", children: [
          "\u9644\u5E26\u5F53\u524D\u4F1A\u8BDD",
          sessionId ? "" : "\uFF08\u5F53\u524D\u6CA1\u6709\u4F1A\u8BDD\uFF09"
        ] })
      ] }) }),
      notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gfb-notice${noticeError ? " is-error" : ""}`, role: noticeError ? "alert" : "status", children: notice }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gfb-submit", disabled: !canSubmit, onClick: submit, children: busy ? "\u63D0\u4EA4\u4E2D\u2026" : "\u63D0\u4EA4\u53CD\u9988" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-list", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gfb-label", children: [
          "\u6211\u7684\u53CD\u9988\uFF08",
          items.length,
          "\uFF09"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gfb-row", style: { gap: 4 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              type: "checkbox",
              className: "gfb-item-check",
              "aria-label": "\u5168\u9009\u53CD\u9988",
              disabled: items.length === 0,
              checked: allSelected,
              onChange: (e) => toggleAll(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gfb-label", children: "\u5168\u9009" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "gfb-export",
            disabled: selected.size === 0 || busy,
            title: sessionId ? "\u5BFC\u51FA\u5230\u5F53\u524D\u4F1A\u8BDD\u5DE5\u4F5C\u533A\u7684 .gaea/exports" : "\u5BFC\u51FA\u5230\u672C\u673A\u6570\u636E\u5BB6 exports \u76EE\u5F55",
            onClick: exportSelected,
            children: [
              "\u5BFC\u51FA\u6240\u9009\uFF08",
              selected.size,
              "\uFF09"
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gfb-withdraw", "aria-label": "\u5237\u65B0\u53CD\u9988", onClick: refresh, children: "\u5237\u65B0" })
      ] }),
      items.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gfb-empty", children: "\u8FD8\u6CA1\u6709\u53CD\u9988\u8BB0\u5F55\u3002\u5199\u4E0B\u7B2C\u4E00\u6761\u5427\u3002" }) : items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-item", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gfb-item-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              type: "checkbox",
              className: "gfb-item-check",
              "aria-label": `\u9009\u62E9 ${formatTime(item.ts)} \u7684\u53CD\u9988`,
              checked: selected.has(item.id),
              onChange: (e) => toggleOne(item.id, e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gfb-badge", children: typeLabel(item.type) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gfb-time", children: formatTime(item.ts) }),
          item.preset ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gfb-meta", children: [
            "\u6765\u81EA ",
            item.preset,
            " \u4F1A\u8BDD"
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "gfb-withdraw",
              "aria-label": `\u64A4\u56DE ${formatTime(item.ts)} \u7684\u53CD\u9988`,
              onClick: () => withdraw(item.id),
              children: "\u64A4\u56DE"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gfb-text-view", children: item.text })
      ] }, item.id))
    ] })
  ] });
}
function apply(ctx) {
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: FEEDBACK_KIND,
    priority: "extension",
    title: () => "\u53CD\u9988",
    guide: [{
      id: "feedback",
      order: 67,
      title: () => "\u53CD\u9988",
      description: () => "\u5BF9 Gaea \u7684\u5EFA\u8BAE\u4E0E\u95EE\u9898\uFF1A\u63D0\u4EA4\u3001\u56DE\u770B\u3001\u64A4\u56DE",
      icon: import_dsh_client_ui_primitives.IconEditOutlineRegular
    }]
  }), "gaea-feedback: feedback type");
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    { name: "sidebar.right.pane.tab", key: TAB_ID },
    FeedbackTab
  ));
}
var inject = ["slots", "sidebarRight", "sidebarRightTabs"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_FEEDBACK_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
