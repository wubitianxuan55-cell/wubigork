window.__ModuleLoader__.load({ id: 'gaea-toolbox', factory: (require) => {
  (window).__GAEA_TOOLBOX__ = ((window).__GAEA_TOOLBOX__ || 0) + 1;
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

// plugins/gaea-toolbox/client/index.tsx
var index_exports = {};
__export(index_exports, {
  ToolboxPanel: () => ToolboxPanel,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-toolbox";
async function rpc(endpoint, payload) {
  const res = await fetch("/api/gaea-toolbox", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload ?? {} })
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error("\u54CD\u5E94\u4E0D\u662F JSON");
  if (json.ok) return json.value;
  throw new Error(json.error && json.error.message || "\u8BF7\u6C42\u5931\u8D25");
}
var PRESET_LABEL = {
  "preset-chat": "\u804A\u5929",
  "preset-standard": "\u7F16\u7A0B",
  "preset-cost": "\u9020\u4EF7",
  "preset-proposal": "\u65B9\u6848",
  "preset-wenxue": "\u6587\u5B66"
};
var WORKSPACES = [
  { id: "tools", label: "\u5DE5\u5177", hint: "\u9884\u8BBE \xD7 MCP \u884C\u7684\u5168\u91CF\u5DE5\u5177\u76EE\u5F55\uFF08\u6D3B\u53D6\uFF09" },
  { id: "skills", label: "\u6280\u80FD", hint: "\u5404\u9884\u8BBE\u6280\u80FD\u76EE\u5F55\uFF1ASKILL.md \u6E05\u5355\u3001\u5C55\u5F00\u6B63\u6587\u3001\u542F\u505C" },
  { id: "mcp", label: "MCP", hint: "MCP \u884C\u914D\u7F6E\u3001\u63A2\u6D3B\u4E0E\u542F\u505C\uFF08\u65B0\u4F1A\u8BDD\u751F\u6548\uFF09" }
];
function ToolboxPanel() {
  const [tab, setTab] = (0, import_react.useState)("tools");
  const [presets, setPresets] = (0, import_react.useState)([]);
  const [probes, setProbes] = (0, import_react.useState)({});
  const [probing, setProbing] = (0, import_react.useState)(false);
  const [loading, setLoading] = (0, import_react.useState)(true);
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [filter, setFilter] = (0, import_react.useState)("");
  const [openSkill, setOpenSkill] = (0, import_react.useState)(null);
  const [skillBody, setSkillBody] = (0, import_react.useState)(null);
  const [busy, setBusy] = (0, import_react.useState)("");
  const loadInventory = (0, import_react.useCallback)(async () => {
    setLoading(true);
    setError("");
    try {
      const inv = await rpc("inventory");
      setPresets(inv.presets);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }, []);
  const runProbe = (0, import_react.useCallback)(async () => {
    setProbing(true);
    setError("");
    try {
      const r = await rpc("probe");
      const map = {};
      for (const item of r.results) map[item.presetId + "/" + item.rowId] = item;
      setProbes(map);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setProbing(false);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void loadInventory();
    void runProbe();
  }, [loadInventory, runProbe]);
  const flash = (msg) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 6e3);
  };
  const toggleMcp = async (p, row) => {
    setBusy(p.id + "/" + row.rowId);
    try {
      await rpc("toggleMcp", { preset: p.id, rowId: row.rowId, enable: row.disabled });
      flash(`${p.id} / ${row.rowId} \u5DF2${row.disabled ? "\u542F\u7528" : "\u505C\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      await loadInventory();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy("");
    }
  };
  const toggleSkill = async (sk) => {
    setBusy(sk.preset + "/" + sk.dirName);
    try {
      await rpc("toggleSkill", { preset: sk.preset, dir: sk.dir, enable: !sk.enabled });
      flash(`${sk.name} \u5DF2${sk.enabled ? "\u505C\u7528" : "\u542F\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      await loadInventory();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy("");
    }
  };
  const openSkillBody = async (sk) => {
    if (openSkill === sk.skillFile) {
      setOpenSkill(null);
      setSkillBody(null);
      return;
    }
    setOpenSkill(sk.skillFile);
    setSkillBody(null);
    try {
      const r = await rpc("readSkill", { skillFile: sk.skillFile });
      setSkillBody({ file: sk.skillFile, text: r.text });
    } catch (e) {
      setSkillBody({ file: sk.skillFile, text: "\u8BFB\u53D6\u5931\u8D25: " + String(e.message || e) });
    }
  };
  const probeKey = (presetId, rowId) => presetId + "/" + rowId;
  const probeOf = (presetId, row) => probes[probeKey(presetId, row.rowId)];
  const filteredPresets = (0, import_react.useMemo)(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return presets;
    return presets.map((p) => {
      const rows = p.mcpRows.filter((r) => (r.rowId + " " + r.serverName).toLowerCase().includes(q));
      const skills = p.skills.filter((s) => (s.name + " " + s.description).toLowerCase().includes(q));
      return { ...p, mcpRows: rows, skills };
    }).filter((p) => p.mcpRows.length > 0 || p.skills.length > 0);
  }, [presets, filter]);
  const toolTotal = (0, import_react.useMemo)(
    () => Object.values(probes).reduce((n, r) => n + (r.ok && r.count ? r.count : 0), 0),
    [probes]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: STYLES }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-topbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-identity", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 24 24", width: "22", height: "22", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14.5 5.5 18.5 9.5 8 20H4v-4Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12.5 7.5l4 4" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-id-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u5DE5\u5177\u7BB1" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6280\u80FD \xB7 MCP \xB7 \u5DE5\u5177\u76EE\u5F55\u7BA1\u7406\uFF08\u5199\u914D\u7F6E\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548\uFF09" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-topstats", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          toolTotal,
          " \u4E2A MCP \u5DE5\u5177\uFF08\u6D3B\u53D6\uFF09"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          presets.reduce((n, p) => n + p.skills.length, 0),
          " \u4E2A\u6280\u80FD"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: () => {
          void loadInventory();
          void runProbe();
        }, disabled: loading || probing, children: loading || probing ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0" })
      ] })
    ] }),
    notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-notice", children: notice }) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-error", role: "alert", children: error }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", { className: "gtb-nav", "aria-label": "\u5DE5\u5177\u7BB1\u5DE5\u4F5C\u533A", children: [
        WORKSPACES.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "button",
          {
            type: "button",
            className: "gtb-nav-item" + (tab === w.id ? " is-active" : ""),
            onClick: () => setTab(w.id),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: w.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: w.hint })
            ]
          },
          w.id
        )),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-filter", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            type: "text",
            placeholder: "\u6309\u540D\u5B57/\u63CF\u8FF0\u8FC7\u6EE4\u2026",
            value: filter,
            onChange: (e) => setFilter(e.target.value),
            "aria-label": "\u8FC7\u6EE4"
          }
        ) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-canvas", "aria-label": tab, children: [
        loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-empty", children: "\u8BFB\u53D6\u914D\u7F6E\u4E2D\u2026" }) : null,
        !loading && tab === "tools" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-list", children: [
          filteredPresets.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-group", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
              PRESET_LABEL[p.id] || p.id,
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-dim", children: p.id })
            ] }),
            p.mcpRows.filter((r) => !r.disabled).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: "\u65E0\u542F\u7528\u7684 MCP \u884C\u3002" }) : p.mcpRows.filter((r) => !r.disabled).map((r) => {
              const pr = probeOf(p.id, r);
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.serverName || r.rowId }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge" + (pr ? pr.ok ? " ok" : " bad" : ""), children: pr ? pr.ok ? `${pr.count} \u4E2A\u5DE5\u5177 \xB7 ${pr.ms}ms` : "\u63A2\u6D3B\u5931\u8D25" : "\u672A\u63A2\u6D3B" })
                ] }),
                pr && pr.ok && pr.tools ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gtb-tools", children: pr.tools.map((tl) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: tl.name }),
                  tl.readOnly ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u53EA\u8BFB" }) : null,
                  tl.description ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-dim", children: [
                    " \u2014 ",
                    tl.description
                  ] }) : null
                ] }, tl.name)) }) : pr && !pr.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: pr.error }) : null
              ] }, r.rowId);
            })
          ] }, p.id)),
          probing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-empty", children: "\u63A2\u6D3B\u4E2D\u2026\uFF08\u9010\u884C\u63E1\u624B + tools/list\uFF09" }) : null
        ] }) : null,
        !loading && tab === "skills" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-list", children: [
          filteredPresets.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-group", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
              PRESET_LABEL[p.id] || p.id,
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-dim", children: p.id })
            ] }),
            p.skills.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: "\u8BE5\u9884\u8BBE\u6CA1\u6709\u6302\u672C\u5730\u9762\u677F\u53EF\u7BA1\u7684\u6280\u80FD\u76EE\u5F55\uFF08\u6216\u5168\u90E8\u505C\u7528\uFF09\u3002" }) : p.skills.map((sk) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: sk.name }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u542F\u7528\u4E2D" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-spacer" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: () => void toggleSkill(sk), disabled: busy === sk.preset + "/" + sk.dirName, children: busy === sk.preset + "/" + sk.dirName ? "\u5199\u5165\u4E2D\u2026" : "\u505C\u7528" })
              ] }),
              sk.description ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-desc", children: sk.description }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim gtb-path", children: sk.skillFile }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn gtb-btn-ghost", onClick: () => void openSkillBody(sk), children: openSkill === sk.skillFile ? "\u6536\u8D77\u6B63\u6587" : "\u5C55\u5F00\u6B63\u6587" }),
              openSkill === sk.skillFile && skillBody && skillBody.file === sk.skillFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gtb-pre", children: skillBody.text }) : null
            ] }, sk.skillFile))
          ] }, p.id)),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: "\u505C\u7528 = \u4ECE\u8BE5\u9884\u8BBE\u7684 customSkillDirs \u79FB\u9664\u8DEF\u5F84\uFF08\u914D\u7F6E\u5DF2\u5199\u3001\u65B0\u4F1A\u8BDD\u751F\u6548\uFF09\uFF1B\u76EE\u5F55\u4E0E\u6587\u4EF6\u4E0D\u52A8\uFF0C\u968F\u65F6\u53EF\u518D\u542F\u7528\u3002" })
        ] }) : null,
        !loading && tab === "mcp" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-list", children: [
          filteredPresets.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-group", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
              PRESET_LABEL[p.id] || p.id,
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-dim", children: p.id })
            ] }),
            p.mcpRows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: "\u8BE5\u9884\u8BBE\u6CA1\u6709 mcp-client \u884C\u3002" }) : p.mcpRows.map((r) => {
              const pr = probeOf(p.id, r);
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card" + (r.disabled ? " is-off" : ""), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.rowId }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge" + (r.disabled ? " off" : pr ? pr.ok ? " ok" : " bad" : ""), children: r.disabled ? "\u5DF2\u505C\u7528" : pr ? pr.ok ? `\u5728\u4F4D \xB7 ${pr.count} \u5DE5\u5177` : "\u63A2\u6D3B\u5931\u8D25" : "\u672A\u63A2\u6D3B" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-spacer" }),
                  r.toggleable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: () => void toggleMcp(p, r), disabled: busy === p.id + "/" + r.rowId, children: busy === p.id + "/" + r.rowId ? "\u5199\u5165\u4E2D\u2026" : r.disabled ? "\u542F\u7528" : "\u505C\u7528" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u9501\u5B9A\uFF08\u5B88\u536B\u9489\u5B9A\uFF09" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gtb-dim gtb-path", children: [
                  r.command || "\uFF08\u65E0 command\uFF09",
                  r.toolCallTimeoutMs ? ` \xB7 \u8D85\u65F6 ${Math.round(r.toolCallTimeoutMs / 1e3)}s` : "",
                  r.failOnStartupError === false ? " \xB7 \u8D77\u4E0D\u6765\u4E0D\u62D6\u6B7B\u4F1A\u8BDD" : r.failOnStartupError === true ? " \xB7 \u542F\u52A8\u5931\u8D25\u5373\u62A5" : ""
                ] }),
                pr && !pr.ok && !r.disabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gtb-dim", children: [
                  pr.error,
                  "\uFF08",
                  pr.ms,
                  "ms\uFF09"
                ] }) : null
              ] }, r.rowId);
            })
          ] }, p.id)),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-dim", children: "\u542F\u505C = patch \u884C\u5185 disabled \u53D7\u63A7\u7F16\u8F91\uFF0C\u5199\u540E\u70ED\u91CD\u8F7D\u3001\u300C\u65B0\u4F1A\u8BDD\u751F\u6548\u300D\uFF1Bagent-memory \u884C\u88AB M7 \u5B88\u536B\u9489\u5B9A\u4E0D\u5F00\u653E\u3002" })
        ] }) : null
      ] })
    ] })
  ] });
}
var STYLES = `
.gtb-root{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);container-type:inline-size;container-name:gaea-toolbox;}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px 12px;border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,transparent),transparent);}
.gtb-identity{display:flex;align-items:center;gap:12px;min-width:0;}
.gtb-mark{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);color:var(--dsw-alias-state-business-primary);flex:none;}
.gtb-id-text h1{margin:0;font-size:20px;line-height:1.2;}
.gtb-id-text p{margin:2px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary);}
.gtb-topstats{display:flex;align-items:center;gap:12px;font-size:12px;color:var(--dsw-alias-label-secondary);}
.gtb-btn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 12px;font-size:12.5px;cursor:pointer;transition:background-color 140ms ease;}
.gtb-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}
.gtb-btn:disabled{opacity:.55;cursor:default;}
.gtb-btn-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);}
.gtb-notice{margin:8px 18px 0;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;}
.gtb-error{margin:8px 18px 0;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-label-primary);font-size:12.5px;}
.gtb-body{display:flex;flex:1;min-height:0;}
.gtb-nav{width:230px;flex:none;border-right:1px solid var(--dsw-alias-border-l2);padding:12px;display:flex;flex-direction:column;gap:8px;overflow-y:auto;}
.gtb-nav-item{display:flex;flex-direction:column;gap:2px;text-align:left;border:1px solid transparent;background:transparent;border-radius:10px;padding:10px 12px;cursor:pointer;color:var(--dsw-alias-label-secondary);}
.gtb-nav-item strong{font-size:14px;color:inherit;}
.gtb-nav-item span{font-size:11.5px;}
.gtb-nav-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.gtb-nav-item.is-active{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.gtb-filter{margin-top:auto;}
.gtb-filter input{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:7px 10px;font-size:12.5px;}
.gtb-canvas{flex:1;min-width:0;overflow-y:auto;padding:16px 18px;}
.gtb-group{margin-bottom:20px;}
.gtb-group h3{margin:0 0 8px;font-size:15px;}
.gtb-card{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;margin-bottom:8px;}
.gtb-card.is-off{opacity:.68;}
.gtb-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-head strong{font-size:13.5px;}
.gtb-spacer{flex:1;}
.gtb-badge{font-size:11px;border-radius:999px;padding:2px 8px;background:var(--dsw-alias-bg-base);border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);}
.gtb-badge.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 34%,var(--dsw-alias-border-l2));}
.gtb-badge.bad{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l2));}
.gtb-badge.off{color:var(--dsw-alias-label-secondary);}
.gtb-tools{margin:6px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px;}
.gtb-tools code{font-size:12px;}
.gtb-desc{margin:6px 0 0;font-size:12.5px;color:var(--dsw-alias-label-primary);opacity:.9;}
.gtb-dim{color:var(--dsw-alias-label-secondary);font-size:12px;}
.gtb-path{word-break:break-all;margin:4px 0 6px;}
.gtb-pre{max-height:360px;overflow:auto;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:10px;font-size:12px;white-space:pre-wrap;word-break:break-word;}
.gtb-empty{padding:24px;color:var(--dsw-alias-label-secondary);font-size:13px;}
@media (prefers-reduced-motion:reduce){.gtb-root *,.gtb-root *::before{transition:none!important;}}
`;
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14.2 4.4l5.4 5.4-9.9 9.9H4.3v-5.4l9.9-9.9Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M11.6 7l5.4 5.4" })
  ] });
}
function apply(ctx) {
  ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, ToolboxPanel));
  ctx.slots.inject(
    "sidebar.panellist",
    () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 52, label: "\u5DE5\u5177\u7BB1" }, PanelIcon)
  );
}
var inject = ["slots"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_TOOLBOX_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
