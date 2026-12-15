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
var cachedProbes = {};
var cachedProbeAt = null;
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
  "preset-standard": "\u901A\u7528\u7F16\u7A0B",
  "preset-code": "\u7F16\u7A0B\u5DE5\u4F5C\u53F0",
  "preset-gaea-test": "Gaea \u6D4B\u8BD5",
  "preset-cost": "\u9020\u4EF7",
  "preset-proposal": "\u65B9\u6848",
  "preset-wenxue": "\u6587\u5B66",
  "preset-redteam": "\u7EA2\u961F\u6A21\u5F0F",
  "preset-redteam-worker": "\u7EA2\u961F\u6267\u884C"
};
var WORKSPACES = [
  {
    id: "tools",
    label: "\u5DE5\u5177\u76EE\u5F55",
    hint: "\u6309\u9884\u8BBE\u67E5\u770B\u6BCF\u6761 MCP \u8FDE\u63A5\u5B9E\u9645\u66B4\u9732\u7684\u5DE5\u5177\uFF1B\u7ED3\u679C\u6765\u81EA\u5B9E\u65F6\u63E1\u624B\u3002",
    short: "\u5B9E\u65F6\u76EE\u5F55"
  },
  {
    id: "skills",
    label: "\u6280\u80FD\u76EE\u5F55",
    hint: "\u6D4F\u89C8\u672C\u5730\u9762\u677F\u53EF\u7BA1\u7406\u7684\u6280\u80FD\u8BF4\u660E\u3001\u6587\u4EF6\u8DEF\u5F84\u4E0E\u6B63\u6587\uFF1B\u505C\u7528\u4E0D\u4F1A\u5220\u9664\u6587\u4EF6\u3002",
    short: "\u672C\u5730\u6280\u80FD"
  },
  {
    id: "mcp",
    label: "MCP \u8FDE\u63A5",
    hint: "\u68C0\u67E5\u8FDE\u63A5\u72B6\u6001\u3001\u542F\u52A8\u547D\u4EE4\u4E0E\u542F\u505C\u914D\u7F6E\uFF1B\u5199\u5165\u540E\u5728\u65B0\u4F1A\u8BDD\u751F\u6548\u3002",
    short: "\u914D\u7F6E\u4E0E\u63A2\u6D3B"
  }
];
function probeKey(presetId, rowId) {
  return presetId + "/" + rowId;
}
function serviceState(row, probe) {
  if (row.disabled) return "off";
  if (!probe) return "idle";
  return probe.ok ? "ready" : "error";
}
function formatTime(ts) {
  return new Date(ts).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}
function IconBase({ size = 18, className, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "svg",
    {
      className,
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      children
    }
  );
}
function BrandIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8.5 7.5V5.8c0-.9.7-1.6 1.6-1.6h3.8c.9 0 1.6.7 1.6 1.6v1.7" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3.8", y: "7.5", width: "16.4", height: "11.2", rx: "2.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.8 12h16.4M9.2 15.1h5.6" })
  ] });
}
function ToolsIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4", y: "4", width: "6.3", height: "6.3", rx: "1.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "13.7", y: "4", width: "6.3", height: "6.3", rx: "1.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4", y: "13.7", width: "6.3", height: "6.3", rx: "1.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 17h6M17 14v6" })
  ] });
}
function SkillsIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 5.7c2.7-.8 5.4-.5 8 1.1v12c-2.6-1.6-5.3-1.9-8-1.1Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M20 5.7c-2.7-.8-5.4-.5-8 1.1v12c2.6-1.6 5.3-1.9 8-1.1Z" })
  ] });
}
function McpIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 7V4M15 7V4M7 7h10v4a5 5 0 0 1-10 0Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 16v4" })
  ] });
}
function WorkspaceIcon({ id, ...props }) {
  if (id === "tools") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToolsIcon, { ...props });
  if (id === "skills") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SkillsIcon, { ...props });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(McpIcon, { ...props });
}
function SearchIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10.8", cy: "10.8", r: "6.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m15.5 15.5 4.3 4.3" })
  ] });
}
function RefreshIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M19.8 8.2V4.8h-3.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M19.1 5.4a8 8 0 1 0 1.4 9.1" })
  ] });
}
function CloseIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7 7 10 10M17 7 7 17" }) });
}
function CheckCircleIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "8.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m8.5 12.2 2.3 2.3 4.7-5" })
  ] });
}
function AlertIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.5 4.8 3.7 17a1.6 1.6 0 0 0 1.4 2.4h13.8a1.6 1.6 0 0 0 1.4-2.4L13.5 4.8a1.7 1.7 0 0 0-3 0Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 9v4.3M12 16.5h.01" })
  ] });
}
function ClockIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "8.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 7.5v4.9l3.1 1.8" })
  ] });
}
function OffIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "12", r: "8.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.5 12h9" })
  ] });
}
function LockIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "5.2", y: "10.2", width: "13.6", height: "9.3", rx: "2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8.3 10.2V7.8a3.7 3.7 0 0 1 7.4 0v2.4M12 14.1v1.7" })
  ] });
}
function ChevronDownIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7 9.5 5 5 5-5" }) });
}
function BookIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.2 4.5h10.1a2.7 2.7 0 0 1 2.7 2.7v11.3H8a2.8 2.8 0 0 1-2.8-2.8Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.8 16.5h10.2M9 8.5h5.4M9 11.5h4" })
  ] });
}
function FolderIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBase, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M3.8 7.2c0-1 .8-1.8 1.8-1.8h4l1.8 2h6.8c1 0 1.8.8 1.8 1.8v7.6c0 1-.8 1.8-1.8 1.8H5.6c-1 0-1.8-.8-1.8-1.8Z" }) });
}
function TerminalIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(IconBase, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3.8", y: "4.8", width: "16.4", height: "14.4", rx: "2.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7.3 9.2 2.8 2.8-2.8 2.8M12.5 15h4.1" })
  ] });
}
function statusIcon(state, size = 16) {
  if (state === "ready") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCircleIcon, { size });
  if (state === "error") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AlertIcon, { size });
  if (state === "off") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(OffIcon, { size });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ClockIcon, { size });
}
function ToolboxPanel() {
  const [tab, setTab] = (0, import_react.useState)("tools");
  const [presets, setPresets] = (0, import_react.useState)([]);
  const [probes, setProbes] = (0, import_react.useState)(() => cachedProbes);
  const [probing, setProbing] = (0, import_react.useState)(false);
  const [loading, setLoading] = (0, import_react.useState)(true);
  const [error, setError] = (0, import_react.useState)("");
  const [notice, setNotice] = (0, import_react.useState)("");
  const [filter, setFilter] = (0, import_react.useState)("");
  const [statusFilter, setStatusFilter] = (0, import_react.useState)("all");
  const [openSkill, setOpenSkill] = (0, import_react.useState)(null);
  const [skillBody, setSkillBody] = (0, import_react.useState)(null);
  const [busy, setBusy] = (0, import_react.useState)("");
  const [lastProbeAt, setLastProbeAt] = (0, import_react.useState)(cachedProbeAt);
  const noticeTimer = (0, import_react.useRef)(null);
  const loadInventory = (0, import_react.useCallback)(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const inv = await rpc("inventory");
      setPresets(inv.presets);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);
  const runProbe = (0, import_react.useCallback)(async () => {
    setProbing(true);
    setError("");
    try {
      const r = await rpc("probe");
      const map = {};
      for (const item of r.results) map[probeKey(item.presetId, item.rowId)] = item;
      cachedProbes = map;
      cachedProbeAt = Date.now();
      setProbes(map);
      setLastProbeAt(cachedProbeAt);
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
  (0, import_react.useEffect)(() => () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
  }, []);
  const flash = (msg) => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    setNotice(msg);
    noticeTimer.current = window.setTimeout(() => {
      setNotice("");
      noticeTimer.current = null;
    }, 5e3);
  };
  const refreshAll = () => {
    void loadInventory(true);
    void runProbe();
  };
  const toggleMcp = async (p, row) => {
    const key = probeKey(p.id, row.rowId);
    setBusy(key);
    setError("");
    try {
      await rpc("toggleMcp", { preset: p.id, rowId: row.rowId, enable: row.disabled });
      flash(`${PRESET_LABEL[p.id] || p.id} / ${row.serverName || row.rowId} \u5DF2${row.disabled ? "\u542F\u7528" : "\u505C\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      await loadInventory(true);
      if (row.disabled) void runProbe();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy("");
    }
  };
  const toggleSkill = async (sk) => {
    const key = sk.preset + "/" + sk.dirName;
    setBusy(key);
    setError("");
    try {
      await rpc("toggleSkill", { preset: sk.preset, dir: sk.dir, enable: !sk.enabled });
      flash(`${sk.name} \u5DF2${sk.enabled ? "\u505C\u7528" : "\u542F\u7528"}\u2014\u2014\u914D\u7F6E\u5DF2\u5199\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548`);
      if (openSkill === sk.skillFile) {
        setOpenSkill(null);
        setSkillBody(null);
      }
      await loadInventory(true);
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
  const probeOf = (presetId, row) => probes[probeKey(presetId, row.rowId)];
  const enabledRows = (0, import_react.useMemo)(
    () => presets.flatMap((p) => p.mcpRows.filter((r) => !r.disabled).map((row) => ({ presetId: p.id, row }))),
    [presets]
  );
  const activeProbeResults = (0, import_react.useMemo)(() => {
    if (!presets.length) return Object.values(probes);
    return enabledRows.map(({ presetId, row }) => probes[probeKey(presetId, row.rowId)]).filter((r) => !!r);
  }, [enabledRows, presets.length, probes]);
  const toolTotal = (0, import_react.useMemo)(
    () => activeProbeResults.reduce((n, r) => n + (r.ok && r.count ? r.count : 0), 0),
    [activeProbeResults]
  );
  const hasProbeSnapshot = Object.keys(probes).length > 0;
  const probePending = probing && !hasProbeSnapshot;
  const onlineConnections = activeProbeResults.filter((r) => r.ok).length;
  const failedConnections = activeProbeResults.filter((r) => !r.ok).length;
  const probedConnections = enabledRows.filter(({ presetId, row }) => !!probes[probeKey(presetId, row.rowId)]).length;
  const enabledMcpCount = enabledRows.length;
  const totalSkills = presets.reduce((n, p) => n + p.skills.length, 0);
  const managedPresets = presets.filter((p) => p.mcpRows.length > 0 || p.skills.length > 0).length;
  const filteredPresets = (0, import_react.useMemo)(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return presets;
    return presets.map((p) => {
      const groupHit = `${PRESET_LABEL[p.id] || p.id} ${p.id}`.toLowerCase().includes(q);
      const rows = groupHit ? p.mcpRows : p.mcpRows.filter((r) => {
        const pr = probes[probeKey(p.id, r.rowId)];
        const toolText = pr && pr.tools ? pr.tools.map((t) => `${t.name} ${t.description}`).join(" ") : "";
        return `${r.rowId} ${r.serverName} ${r.command} ${toolText}`.toLowerCase().includes(q);
      });
      const skills = groupHit ? p.skills : p.skills.filter((s) => `${s.name} ${s.dirName} ${s.description} ${s.skillFile}`.toLowerCase().includes(q));
      return { ...p, mcpRows: rows, skills };
    }).filter((p) => p.mcpRows.length > 0 || p.skills.length > 0);
  }, [filter, presets, probes]);
  const visiblePresets = (0, import_react.useMemo)(() => {
    return filteredPresets.map((p) => {
      if (tab === "skills") return { ...p, mcpRows: [], skills: p.skills };
      const mcpRows = p.mcpRows.filter((row) => {
        if (tab === "tools" && row.disabled) return false;
        if (statusFilter === "all") return true;
        const state = serviceState(row, probes[probeKey(p.id, row.rowId)]);
        if (tab === "mcp" && statusFilter === "off") return state === "off";
        if (statusFilter === "ready") return state === "ready";
        return state === "error" || state === "idle";
      });
      return { ...p, mcpRows, skills: [] };
    }).filter((p) => tab === "skills" ? p.skills.length > 0 : p.mcpRows.length > 0);
  }, [filteredPresets, probes, statusFilter, tab]);
  const displayPresets = (0, import_react.useMemo)(() => {
    const weight = (p) => {
      if (tab === "skills") return p.skills.length;
      return p.mcpRows.reduce((score, row) => score + (row.rowId === "agent-memory" ? 1 : 4), 0);
    };
    return [...visiblePresets].sort((a, b) => weight(b) - weight(a));
  }, [tab, visiblePresets]);
  const activeWorkspace = WORKSPACES.find((w) => w.id === tab) || WORKSPACES[0];
  const activeIndex = WORKSPACES.findIndex((w) => w.id === tab);
  const statusOptions = tab === "mcp" ? [
    { id: "all", label: "\u5168\u90E8" },
    { id: "ready", label: "\u5728\u4F4D" },
    { id: "attention", label: "\u5F02\u5E38" },
    { id: "off", label: "\u5DF2\u505C\u7528" }
  ] : tab === "tools" ? [
    { id: "all", label: "\u5168\u90E8" },
    { id: "ready", label: "\u5728\u4F4D" },
    { id: "attention", label: "\u5F85\u5904\u7406" }
  ] : [];
  const selectTab = (next) => {
    setTab(next);
    setStatusFilter("all");
  };
  const hasActiveFilters = filter.trim().length > 0 || statusFilter !== "all";
  const clearFilters = () => {
    setFilter("");
    setStatusFilter("all");
  };
  const navCount = (id) => {
    if (id === "tools") return probePending ? "\u2026" : toolTotal;
    if (id === "skills") return totalSkills;
    return enabledMcpCount;
  };
  const syncLabel = loading || probing ? "\u5237\u65B0\u4E2D" : "\u5237\u65B0";
  const onlineHint = enabledMcpCount === 0 ? "\u6682\u65E0\u542F\u7528\u8FDE\u63A5" : failedConnections > 0 ? `${failedConnections} \u6761\u5F02\u5E38` : probedConnections === enabledMcpCount ? "\u5168\u90E8\u5728\u4F4D" : probing ? "\u63A2\u6D3B\u8FDB\u884C\u4E2D" : "\u7B49\u5F85\u63A2\u6D3B";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-root", "aria-busy": loading || probing, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: STYLES }),
    notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-notice", role: "status", "aria-live": "polite", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCircleIcon, { size: 16 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: notice })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-shell", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-topbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-identity", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BrandIcon, { size: 25 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-id-text", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-kicker", children: "\u80FD\u529B\u5DE5\u4F5C\u53F0" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u5DE5\u5177\u7BB1" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u7EDF\u4E00\u7BA1\u7406\u5404\u9884\u8BBE\u7684\u6280\u80FD\u3001MCP \u8FDE\u63A5\u4E0E\u5DE5\u5177\u76EE\u5F55\u3002\u914D\u7F6E\u5199\u5165\u540E\uFF0C\u65B0\u4F1A\u8BDD\u751F\u6548\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-header-side", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-summary", "aria-label": "\u5DE5\u5177\u7BB1\u6982\u89C8", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u53EF\u7528\u5DE5\u5177" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: probePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-metric-pending", children: "\u2014" }) : toolTotal }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? "\u6B63\u5728\u63E1\u624B" : probing ? "\u5237\u65B0\u4E2D\uFF0C\u5148\u663E\u793A\u4E0A\u6B21\u7ED3\u679C" : lastProbeAt ? `\u63A2\u6D3B ${formatTime(lastProbeAt)}` : "\u7B49\u5F85\u63A2\u6D3B" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5728\u7EBF\u8FDE\u63A5" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                probePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-metric-pending", children: "\u2014" }) : onlineConnections,
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? ` / \u5171 ${enabledMcpCount}` : ` / ${enabledMcpCount}` })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: probePending ? "\u63A2\u6D3B\u8FDB\u884C\u4E2D" : onlineHint })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6280\u80FD" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: totalSkills }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u672C\u5730\u9762\u677F\u53EF\u7BA1\u7406" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-metric", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7BA1\u7406\u9884\u8BBE" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: managedPresets }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                "\u5171 ",
                presets.length,
                " \u4E2A\u9884\u8BBE"
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gtb-refresh" + (loading || probing ? " is-busy" : ""),
              onClick: refreshAll,
              disabled: loading || probing,
              "aria-label": loading || probing ? "\u6B63\u5728\u5237\u65B0\u5DE5\u5177\u7BB1" : "\u5237\u65B0\u5DE5\u5177\u7BB1",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshIcon, { size: 15 }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: syncLabel })
              ]
            }
          )
        ] })
      ] }),
      error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-error", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AlertIcon, { size: 17 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn gtb-btn-quiet", onClick: refreshAll, children: "\u91CD\u65B0\u540C\u6B65" })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-workspace", "aria-label": "\u5DE5\u5177\u7BB1\u5DE5\u4F5C\u533A", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-workspace-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gtb-nav", "aria-label": "\u5DE5\u5177\u7BB1\u5DE5\u4F5C\u533A", children: WORKSPACES.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gtb-nav-item" + (tab === w.id ? " is-active" : ""),
              onClick: () => selectTab(w.id),
              "aria-current": tab === w.id ? "page" : void 0,
              title: w.hint,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-nav-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WorkspaceIcon, { id: w.id, size: 17 }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: w.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "span",
                  {
                    className: "gtb-nav-count",
                    "aria-label": w.id === "tools" && probePending ? "\u6B63\u5728\u63A2\u6D3B" : `${navCount(w.id)} \u9879`,
                    children: navCount(w.id)
                  }
                )
              ]
            },
            w.id
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gtb-filter", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SearchIcon, { size: 16 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-filter-label", children: "\u7B5B\u9009" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                type: "text",
                placeholder: "\u540D\u79F0\u3001\u6807\u8BC6\u7B26\u3001\u8DEF\u5F84\u6216\u63CF\u8FF0",
                value: filter,
                onChange: (e) => setFilter(e.target.value),
                "aria-label": "\u7B5B\u9009\u5DE5\u5177\u7BB1\u5185\u5BB9"
              }
            ),
            filter ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "gtb-filter-clear",
                onClick: () => setFilter(""),
                "aria-label": "\u6E05\u9664\u7B5B\u9009\u6587\u5B57",
                title: "\u6E05\u9664\u7B5B\u9009\u6587\u5B57",
                children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CloseIcon, { size: 14 })
              }
            ) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-canvas", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-canvas-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-eyebrow", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u5DE5\u4F5C\u533A ",
                  String(activeIndex + 1).padStart(2, "0"),
                  " / ",
                  String(WORKSPACES.length).padStart(2, "0")
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeWorkspace.short })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: activeWorkspace.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: activeWorkspace.hint })
            ] }),
            statusOptions.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-status-filter", role: "group", "aria-label": "\u6309\u8FDE\u63A5\u72B6\u6001\u7B5B\u9009", children: statusOptions.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: statusFilter === option.id ? "is-active" : "",
                "aria-pressed": statusFilter === option.id,
                onClick: () => setStatusFilter(option.id),
                children: option.label
              },
              option.id
            )) }) : null
          ] }),
          loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-loading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-sr-only", children: "\u8BFB\u53D6\u914D\u7F6E\u4E2D\u2026" }),
            [0, 1, 2].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-skeleton", "aria-hidden": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-skeleton-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-orb" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-short" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-tiny" })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skeleton-line is-mid" })
            ] }, i))
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            probing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-progress", role: "status", "aria-live": "polite", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-progress-dot", "aria-hidden": "true" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6B63\u5728\u63A2\u6D3B\uFF1A\u9010\u884C\u63E1\u624B\u5E76\u8BFB\u53D6 tools/list\uFF0C\u7ED3\u679C\u4F1A\u5B9E\u65F6\u56DE\u586B\u3002" })
            ] }) : null,
            visiblePresets.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-empty-icon", children: hasActiveFilters ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SearchIcon, { size: 24 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WorkspaceIcon, { id: tab, size: 24 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: hasActiveFilters ? "\u6CA1\u6709\u627E\u5230\u5339\u914D\u7684\u5185\u5BB9" : tab === "tools" ? "\u5F53\u524D\u6CA1\u6709\u5DF2\u542F\u7528\u7684 MCP \u5DE5\u5177" : tab === "skills" ? "\u6CA1\u6709\u53D1\u73B0\u53EF\u7BA1\u7406\u7684\u6280\u80FD\u76EE\u5F55" : "\u5F53\u524D\u914D\u7F6E\u91CC\u6CA1\u6709 MCP \u8FDE\u63A5" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: hasActiveFilters ? "\u8BD5\u8BD5\u66F4\u77ED\u7684\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u5F53\u524D\u7B5B\u9009\u6761\u4EF6\u3002" : tab === "tools" ? "\u542F\u7528 MCP \u8FDE\u63A5\u540E\uFF0C\u63A2\u6D3B\u7ED3\u679C\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\uFF1B\u4E5F\u53EF\u4EE5\u5148\u68C0\u67E5 MCP \u8FDE\u63A5\u914D\u7F6E\u3002" : tab === "skills" ? "\u68C0\u67E5\u5404\u9884\u8BBE\u7684 customSkillDirs \u914D\u7F6E\uFF0C\u6216\u5207\u6362\u5230\u5176\u4ED6\u5DE5\u4F5C\u533A\u3002" : "\u5F53\u524D\u8BFB\u53D6\u5230\u7684\u9884\u8BBE\u4E2D\u6CA1\u6709 mcp-client \u884C\u3002" }),
              hasActiveFilters ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: clearFilters, children: "\u6E05\u9664\u7B5B\u9009" }) : tab === "tools" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gtb-btn", onClick: () => selectTab("mcp"), children: "\u67E5\u770B MCP \u8FDE\u63A5" }) : null
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              displayPresets.map((p) => {
                const label = PRESET_LABEL[p.id] || p.id;
                const glyph = Array.from(label)[0] || "\xB7";
                const groupProbeCount = p.mcpRows.filter((row) => !!probes[probeKey(p.id, row.rowId)]).length;
                const groupToolCount = p.mcpRows.reduce((total, row) => {
                  const pr = probes[probeKey(p.id, row.rowId)];
                  return total + (pr && pr.ok ? pr.count ?? pr.tools?.length ?? 0 : 0);
                }, 0);
                const groupOffCount = p.mcpRows.filter((r) => r.disabled).length;
                const groupIssueCount = p.mcpRows.filter((r) => {
                  const state = serviceState(r, probes[probeKey(p.id, r.rowId)]);
                  return state === "error" || state === "idle";
                }).length;
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gtb-group", "aria-label": `${label} \u9884\u8BBE`, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gtb-group-head", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-group-title", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-preset-mark", "aria-hidden": "true", children: glyph }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
                        label,
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-group-id", children: p.id })
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-group-meta", children: tab === "tools" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                        p.mcpRows.length,
                        " \u6761\u8FDE\u63A5"
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: probing && groupProbeCount === 0 ? "\u63A2\u6D3B\u4E2D" : `${groupToolCount} \u4E2A\u5DE5\u5177` })
                    ] }) : tab === "skills" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                      p.skills.length,
                      " \u4E2A\u6280\u80FD"
                    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                        p.mcpRows.length - groupOffCount,
                        " \u542F\u7528"
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                        groupOffCount,
                        " \u505C\u7528"
                      ] }),
                      groupIssueCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                          groupIssueCount,
                          " \u5F85\u5904\u7406"
                        ] })
                      ] }) : null
                    ] }) })
                  ] }),
                  tab === "tools" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-cards", children: p.mcpRows.map((r) => {
                    const pr = probeOf(p.id, r);
                    const state = serviceState(r, pr);
                    const count = pr ? pr.count ?? pr.tools?.length ?? 0 : 0;
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-card gtb-service-card" + (state === "error" ? " is-error" : ""), "aria-label": `${r.serverName || r.rowId} \u5DE5\u5177\u8FDE\u63A5`, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-service-identity", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `gtb-status-orb is-${state}`, "aria-hidden": "true", children: statusIcon(state, 17) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-title-stack", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-title", children: [
                              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.serverName || r.rowId }),
                              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-inline-code", children: r.rowId })
                            ] }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-sub", children: [
                              r.toolCallTimeoutMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                                "\u8D85\u65F6 ",
                                Math.round(r.toolCallTimeoutMs / 1e3),
                                "s"
                              ] }) : null,
                              r.toolCallTimeoutMs && r.failOnStartupError !== null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }) : null,
                              r.failOnStartupError === false ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u52A8\u5931\u8D25\u4E0D\u963B\u65AD\u4F1A\u8BDD" }) : r.failOnStartupError === true ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u52A8\u5931\u8D25\u5373\u62A5\u9519" }) : null
                            ] })
                          ] })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-card-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-badge" + (pr ? pr.ok ? " ok" : " bad" : ""), children: [
                          statusIcon(state, 13),
                          pr ? pr.ok ? `${count} \u4E2A\u5DE5\u5177 \xB7 ${pr.ms}ms` : "\u63A2\u6D3B\u5931\u8D25" : "\u672A\u63A2\u6D3B"
                        ] }) })
                      ] }),
                      pr && pr.ok && pr.tools && pr.tools.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gtb-tool-details", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-details-label", children: "\u5DE5\u5177\u6E05\u5355" }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-details-count", children: pr.tools.length }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDownIcon, { size: 16, className: "gtb-details-chevron" })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gtb-tools", children: pr.tools.map((tl) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gtb-tool", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-tool-head", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: tl.name }),
                            tl.readOnly ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-badge", children: "\u53EA\u8BFB" }) : null
                          ] }),
                          tl.description ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: tl.description }) : null
                        ] }, tl.name)) })
                      ] }) : pr && pr.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-muted-line", children: "\u8FDE\u63A5\u6210\u529F\uFF0C\u4F46\u670D\u52A1\u6CA1\u6709\u66B4\u9732\u4EFB\u4F55\u5DE5\u5177\u3002" }) : pr && !pr.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-inline-error", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AlertIcon, { size: 17 }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u65E0\u6CD5\u8BFB\u53D6\u5DE5\u5177\u6E05\u5355" }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                            pr.error || "\u8FDE\u63A5\u672A\u8FD4\u56DE\u53EF\u7528\u7ED3\u679C",
                            "\uFF08",
                            pr.ms,
                            "ms\uFF09"
                          ] })
                        ] })
                      ] }) : null
                    ] }, r.rowId);
                  }) }) : null,
                  tab === "skills" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-cards gtb-skill-grid", children: p.skills.map((sk) => {
                    const key = sk.preset + "/" + sk.dirName;
                    const isOpen = openSkill === sk.skillFile;
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-card gtb-skill-card", "aria-label": `${sk.name} \u6280\u80FD`, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-service-identity", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-skill-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BookIcon, { size: 17 }) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-title-stack", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-title", children: [
                              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: sk.name }),
                              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-badge ok", children: [
                                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCircleIcon, { size: 13 }),
                                "\u542F\u7528\u4E2D"
                              ] })
                            ] }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-card-sub", children: "\u672C\u5730\u6280\u80FD\u76EE\u5F55" })
                          ] })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-card-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                          "button",
                          {
                            type: "button",
                            className: "gtb-btn",
                            onClick: () => void toggleSkill(sk),
                            disabled: busy === key,
                            children: busy === key ? "\u5199\u5165\u4E2D\u2026" : "\u505C\u7528"
                          }
                        ) })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gtb-desc", children: sk.description || "\u8FD9\u4E2A\u6280\u80FD\u8FD8\u6CA1\u6709\u586B\u5199\u63CF\u8FF0\u3002" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gtb-path", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderIcon, { size: 14 }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: sk.skillFile })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-skill-footer", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                        "button",
                        {
                          type: "button",
                          className: "gtb-btn gtb-btn-ghost",
                          onClick: () => void openSkillBody(sk),
                          "aria-expanded": isOpen,
                          children: [
                            isOpen ? "\u6536\u8D77\u6B63\u6587" : "\u5C55\u5F00\u6B63\u6587",
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDownIcon, { size: 15, className: isOpen ? "gtb-chevron-up" : "" })
                          ]
                        }
                      ) }),
                      isOpen && skillBody && skillBody.file === sk.skillFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gtb-pre", tabIndex: 0, "aria-label": `${sk.name} \u6B63\u6587`, children: skillBody.text }) : isOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-pre gtb-pre-loading", role: "status", children: "\u8BFB\u53D6\u6B63\u6587\u4E2D\u2026" }) : null
                    ] }, sk.skillFile);
                  }) }) : null,
                  tab === "mcp" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gtb-cards", children: p.mcpRows.map((r) => {
                    const pr = probeOf(p.id, r);
                    const state = serviceState(r, pr);
                    const key = probeKey(p.id, r.rowId);
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gtb-card gtb-mcp-card" + (state === "off" ? " is-off" : "") + (state === "error" ? " is-error" : ""), "aria-label": `${r.rowId} MCP \u8FDE\u63A5`, children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-head", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-service-identity", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `gtb-status-orb is-${state}`, "aria-hidden": "true", children: statusIcon(state, 17) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-title-stack", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-title", children: [
                              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.serverName || r.rowId }),
                              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gtb-inline-code", children: r.rowId })
                            ] }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-sub", children: [
                              r.disabled ? "\u5DF2\u505C\u7528\uFF0C\u4E0D\u53C2\u4E0E\u63A2\u6D3B" : "\u914D\u7F6E\u5DF2\u767B\u8BB0",
                              r.toolCallTimeoutMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }) : null,
                              r.toolCallTimeoutMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                                "\u8D85\u65F6 ",
                                Math.round(r.toolCallTimeoutMs / 1e3),
                                "s"
                              ] }) : null,
                              r.failOnStartupError !== null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\xB7" }) : null,
                              r.failOnStartupError === false ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u52A8\u5931\u8D25\u4E0D\u963B\u65AD\u4F1A\u8BDD" }) : r.failOnStartupError === true ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u52A8\u5931\u8D25\u5373\u62A5\u9519" }) : null
                            ] })
                          ] })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-card-actions", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-badge" + (r.disabled ? " off" : pr ? pr.ok ? " ok" : " bad" : ""), children: [
                            statusIcon(state, 13),
                            r.disabled ? "\u5DF2\u505C\u7528" : pr ? pr.ok ? `\u5728\u4F4D \xB7 ${pr.count ?? pr.tools?.length ?? 0} \u5DE5\u5177` : "\u63A2\u6D3B\u5931\u8D25" : "\u672A\u63A2\u6D3B"
                          ] }),
                          r.toggleable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                            "button",
                            {
                              type: "button",
                              className: "gtb-btn",
                              onClick: () => void toggleMcp(p, r),
                              disabled: busy === key,
                              children: busy === key ? "\u5199\u5165\u4E2D\u2026" : r.disabled ? "\u542F\u7528" : "\u505C\u7528"
                            }
                          ) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gtb-badge gtb-lock", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LockIcon, { size: 13 }),
                            "\u9501\u5B9A\uFF08\u5B88\u536B\u9489\u5B9A\uFF09"
                          ] })
                        ] })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-command", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TerminalIcon, { size: 15 }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: r.command || "\uFF08\u65E0 command\uFF09" })
                      ] }),
                      pr && !pr.ok && !r.disabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-inline-error", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AlertIcon, { size: 17 }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u63A2\u6D3B\u672A\u901A\u8FC7" }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                            pr.error,
                            "\uFF08",
                            pr.ms,
                            "ms\uFF09"
                          ] })
                        ] })
                      ] }) : null
                    ] }, r.rowId);
                  }) }) : null
                ] }, p.id);
              }),
              tab === "skills" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5199\u5165\u8BF4\u660E" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u505C\u7528\u4F1A\u4ECE\u8BE5\u9884\u8BBE\u7684 customSkillDirs \u79FB\u9664\u8DEF\u5F84\uFF0C\u76EE\u5F55\u4E0E\u6587\u4EF6\u4FDD\u6301\u4E0D\u52A8\uFF1B\u53D8\u66F4\u5728\u65B0\u4F1A\u8BDD\u751F\u6548\u3002" })
              ] }) : tab === "mcp" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u751F\u6548\u8303\u56F4" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u542F\u505C\u901A\u8FC7\u53D7\u63A7\u884C\u7F16\u8F91\u5199\u5165\u914D\u7F6E\u5E76\u70ED\u91CD\u8F7D\uFF1B\u5DF2\u8FD0\u884C\u7684\u4F1A\u8BDD\u4FDD\u6301\u539F\u914D\u7F6E\u3002agent-memory \u884C\u7531\u5B88\u536B\u56FA\u5B9A\uFF0C\u4E0D\u5728\u6B64\u5F00\u653E\u542F\u505C\u3002" })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gtb-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u63A2\u6D3B\u53E3\u5F84" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u5177\u76EE\u5F55\u6765\u81EA\u6BCF\u6761 MCP \u8FDE\u63A5\u7684 initialize \u2192 tools/list \u63E1\u624B\uFF1B\u8D85\u65F6\u3001\u542F\u52A8\u5931\u8D25\u548C\u96F6\u5DE5\u5177\u90FD\u4F1A\u5982\u5B9E\u5C55\u793A\u3002" })
              ] })
            ] })
          ] })
        ] })
      ] })
    ] })
  ] });
}
var STYLES = `
.gtb-root{
  --gtb-paper:var(--dsw-alias-bg-base);
  --gtb-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--gtb-paper));
  --gtb-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 93%,var(--gtb-paper));
  --gtb-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gtb-surface-strong));
  --gtb-line:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --gtb-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);
  --gtb-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --gtb-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 67%,var(--gtb-paper));
  --gtb-accent-bright:var(--dsw-alias-state-business-primary);
  --gtb-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,var(--dsw-alias-label-primary));
  --gtb-accent-wash:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,transparent);
  --gtb-success:color-mix(in srgb,var(--dsw-alias-state-success-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-danger:color-mix(in srgb,var(--dsw-alias-state-error-primary) 68%,var(--dsw-alias-label-primary));
  --gtb-ink:var(--dsw-alias-tooltip-bg);
  --gtb-ink-2:color-mix(in srgb,var(--gtb-ink) 86%,var(--gtb-accent-bright));
  --gtb-on-ink:var(--dsw-alias-tooltip-label);
  --gtb-accent-on-ink:color-mix(in srgb,var(--dsw-alias-state-business-primary) 52%,var(--gtb-on-ink));
  --gtb-sans:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC","Microsoft YaHei UI",sans-serif);
  --gtb-mono:var(--dsw-font-family-mono,"Cascadia Code","SFMono-Regular",Consolas,monospace);
  --gtb-ease:cubic-bezier(.22,.78,.22,1);
  --gtb-z-toast:20;
  position:relative;
  isolation:isolate;
  width:100%;
  height:100%;
  min-height:0;
  overflow:hidden;
  container-type:inline-size;
  container-name:gaea-toolbox;
  color:var(--dsw-alias-label-primary);
  font-family:var(--gtb-sans);
  font-size:13px;
  line-height:1.5;
  background:
    radial-gradient(920px 430px at 7% -13%,color-mix(in srgb,var(--gtb-accent-bright) 10%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gtb-paper) 95%,var(--gtb-surface-soft)),var(--gtb-paper));
}
.gtb-root *,.gtb-root *::before,.gtb-root *::after{box-sizing:border-box;}
.gtb-root button,.gtb-root input{font:inherit;}
.gtb-root button,.gtb-root summary{touch-action:manipulation;}
.gtb-root :is(button,input,summary,[tabindex]):focus-visible{outline:2px solid var(--gtb-accent);outline-offset:2px;}
.gtb-root::before{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background-image:radial-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) .7px,transparent .7px);
  background-size:22px 22px;opacity:.27;
  -webkit-mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 60%);
  mask-image:linear-gradient(to bottom,var(--gtb-ink),transparent 60%);
}
.gtb-shell{
  position:relative;z-index:0;width:min(100%,1560px);height:100%;min-height:0;margin:0 auto;
  display:flex;flex-direction:column;gap:14px;padding:22px 28px 24px;
  animation:gtb-enter .45s var(--gtb-ease) both;
}
.gtb-topbar{display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;}
.gtb-identity{min-width:0;display:flex;align-items:center;gap:14px;}
.gtb-mark{
  width:54px;height:54px;flex:none;display:grid;place-items:center;border-radius:17px;
  background:linear-gradient(145deg,var(--gtb-ink-2),var(--gtb-ink));color:var(--gtb-accent-on-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gtb-on-ink) 12%,transparent),0 20px 38px -24px color-mix(in srgb,var(--gtb-ink) 72%,transparent);
}
.gtb-id-text{min-width:0;}
.gtb-kicker{color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:650;letter-spacing:.12em;}
.gtb-id-text h1{
  margin:3px 0 2px;font-family:var(--gtb-sans);font-size:34px;font-weight:720;line-height:1.03;letter-spacing:-.045em;
  text-wrap:balance;
}
.gtb-id-text p{margin:0;max-width:64ch;color:var(--gtb-muted);font-size:12.5px;line-height:1.5;text-wrap:pretty;}
.gtb-header-side{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:18px;}
.gtb-summary{min-width:0;display:grid;grid-template-columns:repeat(4,minmax(84px,1fr));}
.gtb-metric{min-width:0;padding:2px 17px;border-left:1px solid var(--gtb-line);}
.gtb-metric:first-child{border-left:0;}
.gtb-metric>span{display:block;color:var(--gtb-muted);font-size:10.5px;font-weight:620;letter-spacing:.04em;white-space:nowrap;}
.gtb-metric strong{
  display:block;margin-top:4px;color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:25px;font-weight:650;
  line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums;white-space:nowrap;
}
.gtb-metric strong small{font-size:12px;font-weight:520;letter-spacing:0;color:var(--gtb-muted);}
.gtb-metric-pending{color:var(--gtb-muted);font-weight:520;letter-spacing:0;}
.gtb-metric>small{display:block;margin-top:4px;color:var(--gtb-muted);font-size:10.5px;white-space:nowrap;}
.gtb-refresh{
  flex:none;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:0 13px;
  border:1px solid var(--gtb-line-strong);border-radius:11px;background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);
  font-size:12px;font-weight:620;cursor:pointer;box-shadow:inset 0 1px 0 var(--gtb-sheen);
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);
}
.gtb-refresh:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 34%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-refresh:active:not(:disabled){transform:translateY(0);}
.gtb-refresh:disabled{opacity:.56;cursor:not-allowed;}
.gtb-refresh.is-busy svg{animation:gtb-spin 1s linear infinite;}
.gtb-notice{
  position:absolute;top:88px;right:28px;z-index:var(--gtb-z-toast);max-width:min(460px,calc(100% - 32px));display:flex;align-items:center;gap:9px;
  padding:10px 13px;border-radius:12px;background:var(--gtb-ink);color:var(--gtb-on-ink);font-size:12px;line-height:1.5;
  box-shadow:0 22px 46px -24px color-mix(in srgb,var(--gtb-ink) 78%,transparent);animation:gtb-toast-in .22s var(--gtb-ease) both;
}
.gtb-notice svg{flex:none;color:var(--gtb-accent-on-ink);}
.gtb-error{
  flex:none;display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 28%,var(--gtb-line));
  border-radius:12px;background:color-mix(in srgb,var(--gtb-danger) 8%,var(--gtb-surface-strong));color:var(--dsw-alias-label-primary);font-size:12px;
}
.gtb-error>svg{flex:none;color:var(--gtb-danger);}
.gtb-error>span{min-width:0;overflow-wrap:anywhere;}
.gtb-error .gtb-btn{margin-left:auto;flex:none;}
.gtb-workspace{
  flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--gtb-line);border-radius:20px;
  background:var(--gtb-surface-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 34px 78px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);
  animation:gtb-enter .48s .05s var(--gtb-ease) both;
}
.gtb-workspace-bar{
  flex:none;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;
  background:linear-gradient(180deg,var(--gtb-surface-soft),color-mix(in srgb,var(--gtb-surface-soft) 45%,transparent));
  border-bottom:1px solid var(--gtb-line);
}
.gtb-nav{
  min-width:0;display:flex;align-items:center;gap:4px;padding:4px;border-radius:13px;background:var(--gtb-surface-soft);
  box-shadow:inset 0 0 0 1px var(--gtb-line);
}
.gtb-nav-item{
  position:relative;min-width:0;min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 12px 0 10px;
  border:1px solid transparent;border-radius:9px;background:transparent;color:var(--gtb-muted);font-size:12.5px;font-weight:590;white-space:nowrap;cursor:pointer;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),border-color .18s var(--gtb-ease),transform .18s var(--gtb-ease);
}
.gtb-nav-item strong{font-weight:inherit;}
.gtb-nav-item:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gtb-accent) 5%,transparent);}
.gtb-nav-item:active{transform:translateY(1px);}
.gtb-nav-item.is-active{
  border-color:var(--gtb-line);background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 8px 18px -16px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);
}
.gtb-nav-icon{width:18px;height:18px;flex:none;display:grid;place-items:center;color:var(--gtb-muted);}
.gtb-nav-item.is-active .gtb-nav-icon{color:var(--gtb-accent);}
.gtb-nav-count{
  min-width:22px;height:20px;display:inline-grid;place-items:center;padding:0 6px;border-radius:6px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--gtb-muted);
  font-family:var(--gtb-mono);font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;
}
.gtb-nav-item.is-active .gtb-nav-count{background:var(--gtb-accent-wash);color:var(--gtb-accent);}
.gtb-filter{
  width:min(100%,330px);min-height:38px;display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid var(--gtb-line);
  border-radius:11px;background:color-mix(in srgb,var(--gtb-surface-strong) 86%,transparent);color:var(--gtb-muted);
  transition:border-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease),color .18s var(--gtb-ease);
}
.gtb-filter:focus-within{border-color:color-mix(in srgb,var(--gtb-accent) 42%,var(--gtb-line-strong));box-shadow:0 0 0 3px var(--gtb-accent-wash);color:var(--dsw-alias-label-primary);}
.gtb-filter>svg{flex:none;}
.gtb-filter-label{flex:none;padding-right:7px;border-right:1px solid var(--gtb-line);color:var(--gtb-muted);font-size:10.5px;font-weight:650;letter-spacing:.05em;}
.gtb-filter input{width:100%;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;padding:8px 0;outline:0;}
.gtb-root .gtb-filter input:focus-visible{outline:0;}
.gtb-filter input::placeholder{color:var(--gtb-muted);opacity:.82;}
.gtb-filter-clear{
  width:26px;height:26px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);cursor:pointer;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease);
}
.gtb-filter-clear:hover{color:var(--dsw-alias-label-primary);background:var(--gtb-surface-soft);}
.gtb-canvas{
  flex:1;min-height:0;min-width:0;overflow-y:auto;padding:20px 22px 26px;
  scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent) transparent;
}
.gtb-canvas::-webkit-scrollbar{width:8px;}
.gtb-canvas::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);background-clip:padding-box;}
.gtb-canvas-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:18px;}
.gtb-canvas-head>div:first-child{min-width:0;}
.gtb-eyebrow{display:flex;align-items:center;gap:7px;color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-weight:650;letter-spacing:.08em;}
.gtb-canvas-head h2{margin:4px 0 4px;font-family:var(--gtb-sans);font-size:22px;font-weight:700;line-height:1.15;letter-spacing:-.03em;}
.gtb-canvas-head p{margin:0;max-width:72ch;color:var(--gtb-muted);font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-status-filter{flex:none;display:flex;align-items:center;gap:3px;padding:3px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);}
.gtb-status-filter button{
  min-height:30px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--gtb-muted);font-size:11.5px;font-weight:590;cursor:pointer;white-space:nowrap;
  transition:color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);
}
.gtb-status-filter button:hover{color:var(--dsw-alias-label-primary);}
.gtb-status-filter button.is-active{background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);box-shadow:inset 0 1px 0 var(--gtb-sheen),0 5px 12px -10px color-mix(in srgb,var(--dsw-alias-label-primary) 45%,transparent);}
.gtb-progress{
  position:relative;display:flex;align-items:center;gap:9px;margin:-2px 0 16px;padding:9px 12px 10px;overflow:hidden;
  border:1px solid color-mix(in srgb,var(--gtb-accent) 20%,var(--gtb-line));border-radius:11px;
  background:linear-gradient(90deg,var(--gtb-accent-wash),color-mix(in srgb,var(--gtb-accent-wash) 18%,transparent));
  color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:1.5;
}
.gtb-progress::after{
  content:"";position:absolute;left:0;right:0;bottom:0;height:2px;
  background:linear-gradient(90deg,transparent,var(--gtb-accent),transparent);animation:gtb-scan 1.45s var(--gtb-ease) infinite;
}
.gtb-progress-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--gtb-accent);box-shadow:0 0 0 4px var(--gtb-accent-wash);animation:gtb-pulse 1.3s ease-in-out infinite;}
.gtb-group{margin-bottom:25px;}
.gtb-group-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:9px;padding:0 2px;}
.gtb-group-title{min-width:0;display:flex;align-items:center;gap:10px;}
.gtb-preset-mark{
  width:30px;height:30px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--gtb-accent-wash);color:var(--gtb-accent);
  font-family:var(--gtb-sans);font-size:13px;font-weight:700;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 18%,transparent);
}
.gtb-group h3{margin:0;min-width:0;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:660;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-group-id{
  display:inline-block;margin-left:7px;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10px;font-weight:520;letter-spacing:0;vertical-align:1px;
}
.gtb-group-meta{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;color:var(--gtb-muted);font-size:11px;white-space:nowrap;}
.gtb-cards{display:grid;gap:9px;}
.gtb-skill-grid{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;}
.gtb-card{
  position:relative;min-width:0;padding:14px 16px;overflow:hidden;border:1px solid var(--gtb-line);border-radius:15px;background:var(--gtb-surface-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen);
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),box-shadow .18s var(--gtb-ease);
}
.gtb-card:hover{
  border-color:var(--gtb-line-strong);
  box-shadow:inset 0 1px 0 var(--gtb-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);
}
.gtb-card.is-error{border-color:color-mix(in srgb,var(--gtb-danger) 24%,var(--gtb-line));}
.gtb-card.is-off{background:color-mix(in srgb,var(--gtb-surface-strong) 72%,var(--gtb-paper));box-shadow:none;}
.gtb-card.is-off .gtb-service-identity,.gtb-card.is-off .gtb-command{opacity:.68;}
.gtb-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0;}
.gtb-service-identity{min-width:0;display:flex;align-items:center;gap:10px;}
.gtb-title-stack{min-width:0;}
.gtb-status-orb,.gtb-skill-icon{
  width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:10px;background:var(--gtb-surface-soft);color:var(--gtb-muted);
  box-shadow:inset 0 0 0 1px var(--gtb-line);
}
.gtb-status-orb.is-ready{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-success) 18%,transparent);}
.gtb-status-orb.is-error{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,var(--gtb-surface-strong));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-danger) 18%,transparent);}
.gtb-status-orb.is-off{opacity:.62;}
.gtb-skill-icon{color:var(--gtb-accent);background:var(--gtb-accent-wash);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 17%,transparent);}
.gtb-card-title{min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gtb-card-title strong{min-width:0;color:var(--dsw-alias-label-primary);font-size:13.5px;font-weight:660;line-height:1.4;letter-spacing:-.01em;overflow-wrap:anywhere;}
.gtb-inline-code{
  max-width:100%;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.4;overflow-wrap:anywhere;
}
.gtb-card-sub{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;color:var(--gtb-muted);font-size:11px;line-height:1.45;}
.gtb-card-actions{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;}
.gtb-badge{
  min-height:24px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:3px 8px;border-radius:999px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gtb-muted);font-size:10.5px;font-weight:610;line-height:1.2;white-space:nowrap;
}
.gtb-badge svg{width:13px;height:13px;flex:none;}
.gtb-badge.ok{color:var(--gtb-success);background:color-mix(in srgb,var(--gtb-success) 10%,transparent);}
.gtb-badge.bad{color:var(--gtb-danger);background:color-mix(in srgb,var(--gtb-danger) 10%,transparent);}
.gtb-badge.off{color:var(--gtb-muted);}
.gtb-badge.gtb-lock{color:var(--gtb-muted);background:var(--gtb-surface-soft);}
.gtb-btn{
  min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border:1px solid var(--gtb-line-strong);border-radius:9px;
  background:var(--gtb-surface-strong);color:var(--dsw-alias-label-primary);font-size:11.5px;font-weight:610;line-height:1;white-space:nowrap;cursor:pointer;
  transition:border-color .18s var(--gtb-ease),background-color .18s var(--gtb-ease),transform .18s var(--gtb-ease),color .18s var(--gtb-ease);
}
.gtb-btn:hover:not(:disabled){border-color:color-mix(in srgb,var(--gtb-accent) 36%,var(--gtb-line-strong));background:color-mix(in srgb,var(--gtb-accent) 6%,var(--gtb-surface-strong));transform:translateY(-1px);}
.gtb-btn:active:not(:disabled){transform:translateY(0);}
.gtb-btn:disabled{opacity:.5;cursor:not-allowed;}
.gtb-btn-ghost,.gtb-btn-quiet{border-color:transparent;background:transparent;color:var(--gtb-muted);}
.gtb-btn-ghost:hover:not(:disabled),.gtb-btn-quiet:hover:not(:disabled){border-color:var(--gtb-line);background:var(--gtb-surface-soft);transform:none;color:var(--dsw-alias-label-primary);}
.gtb-tool-details{margin-top:12px;padding-top:10px;border-top:1px solid var(--gtb-line);}
.gtb-tool-details summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:30px;color:var(--gtb-muted);font-size:11.5px;font-weight:590;cursor:pointer;user-select:none;}
.gtb-tool-details summary::-webkit-details-marker{display:none;}
.gtb-details-label{color:var(--dsw-alias-label-primary);}
.gtb-details-count{
  min-width:21px;height:19px;display:inline-grid;place-items:center;padding:0 5px;border-radius:6px;background:var(--gtb-accent-wash);
  color:var(--gtb-accent);font-family:var(--gtb-mono);font-size:10px;font-variant-numeric:tabular-nums;
}
.gtb-details-chevron{margin-left:auto;transition:transform .18s var(--gtb-ease);}
.gtb-tool-details[open] .gtb-details-chevron{transform:rotate(180deg);}
.gtb-tools{
  margin:8px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px;
}
.gtb-tool{min-width:0;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:color-mix(in srgb,var(--gtb-surface-soft) 68%,transparent);}
.gtb-tool-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gtb-tools code{font-family:var(--gtb-mono);font-size:11px;font-weight:610;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.gtb-tool p{margin:4px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;text-wrap:pretty;}
.gtb-tool .gtb-badge{min-height:19px;padding:1px 6px;font-size:9.5px;}
.gtb-inline-error{
  display:flex;align-items:flex-start;gap:9px;margin-top:11px;padding:9px 11px;border:1px solid color-mix(in srgb,var(--gtb-danger) 20%,transparent);
  border-radius:10px;background:color-mix(in srgb,var(--gtb-danger) 8%,transparent);color:var(--dsw-alias-label-primary);
}
.gtb-inline-error>svg{flex:none;margin-top:1px;color:var(--gtb-danger);}
.gtb-inline-error strong{display:block;font-size:11.5px;font-weight:650;}
.gtb-inline-error p{margin:2px 0 0;color:var(--gtb-muted);font-size:11px;line-height:1.5;overflow-wrap:anywhere;}
.gtb-muted-line{margin-top:10px;color:var(--gtb-muted);font-size:11.5px;}
.gtb-command{
  display:flex;align-items:flex-start;gap:8px;margin-top:11px;padding:9px 10px;border:1px solid var(--gtb-line);border-radius:10px;background:var(--gtb-surface-soft);
  color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.55;
}
.gtb-command svg{flex:none;margin-top:2px;color:var(--gtb-accent);}
.gtb-command code{min-width:0;font:inherit;color:var(--gtb-muted);word-break:break-all;}
.gtb-desc{margin:11px 0 0;color:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--gtb-muted));font-size:12px;line-height:1.6;text-wrap:pretty;}
.gtb-path{display:flex;align-items:flex-start;gap:7px;margin:10px 0 0;color:var(--gtb-muted);font-family:var(--gtb-mono);font-size:10.5px;line-height:1.5;word-break:break-all;}
.gtb-path svg{flex:none;margin-top:1px;}
.gtb-path span{min-width:0;}
.gtb-skill-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:9px;}
.gtb-chevron-up{transform:rotate(180deg);}
.gtb-pre{
  max-height:360px;overflow:auto;margin:9px 0 0;padding:12px 13px;border:1px solid var(--gtb-line);border-radius:11px;background:var(--gtb-paper);
  color:var(--dsw-alias-label-primary);font-family:var(--gtb-mono);font-size:11px;line-height:1.65;white-space:pre-wrap;word-break:break-word;tab-size:2;
}
.gtb-pre-loading{min-height:68px;display:flex;align-items:center;color:var(--gtb-muted);font-family:var(--gtb-sans);}
.gtb-note{
  display:flex;align-items:flex-start;gap:10px;margin:8px 0 0;padding:10px 12px;border-left:2px solid var(--gtb-accent);border-radius:0 10px 10px 0;
  background:linear-gradient(90deg,var(--gtb-accent-wash),transparent);color:var(--gtb-muted);font-size:11.5px;line-height:1.6;text-wrap:pretty;
}
.gtb-note strong{flex:none;color:var(--dsw-alias-label-primary);font-weight:650;}
.gtb-empty{min-height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:34px 18px;text-align:center;color:var(--gtb-muted);}
.gtb-empty-icon{
  width:48px;height:48px;display:grid;place-items:center;border-radius:15px;background:var(--gtb-accent-wash);color:var(--gtb-accent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gtb-accent) 16%,transparent);
}
.gtb-empty strong{display:block;margin-top:13px;color:var(--dsw-alias-label-primary);font-size:15px;font-weight:660;letter-spacing:-.01em;}
.gtb-empty p{margin:6px 0 0;max-width:46ch;font-size:12px;line-height:1.65;text-wrap:pretty;}
.gtb-empty .gtb-btn{margin-top:14px;}
.gtb-loading{display:grid;gap:10px;}
.gtb-skeleton{padding:16px;border:1px solid var(--gtb-line);border-radius:15px;background:var(--gtb-surface-strong);}
.gtb-skeleton-row{display:flex;align-items:center;gap:10px;margin-bottom:14px;}
.gtb-skeleton-row>div{flex:1;min-width:0;}
.gtb-skeleton-orb,.gtb-skeleton-line{
  display:block;background:linear-gradient(100deg,color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--gtb-surface-soft)),color-mix(in srgb,var(--dsw-alias-label-primary) 5%,var(--gtb-surface-soft)));
  background-size:220% 100%;animation:gtb-shimmer 1.35s var(--gtb-ease) infinite;
}
.gtb-skeleton-orb{width:32px;height:32px;flex:none;border-radius:10px;}
.gtb-skeleton-line{height:10px;width:100%;margin-top:8px;border-radius:99px;}
.gtb-skeleton-line.is-short{width:34%;height:12px;margin-top:0;}
.gtb-skeleton-line.is-tiny{width:19%;height:8px;margin-top:7px;}
.gtb-skeleton-line.is-mid{width:62%;}
.gtb-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
@keyframes gtb-enter{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-toast-in{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:translateY(0);}}
@keyframes gtb-spin{to{transform:rotate(360deg);}}
@keyframes gtb-shimmer{from{background-position:180% 0;}to{background-position:-40% 0;}}
@keyframes gtb-scan{0%{transform:translateX(-100%);}100%{transform:translateX(100%);}}
@keyframes gtb-pulse{0%,100%{opacity:.42;}50%{opacity:1;}}
@container gaea-toolbox (max-width:1160px){
  .gtb-topbar{flex-wrap:wrap;align-items:flex-start;gap:16px;}
  .gtb-header-side{width:100%;justify-content:space-between;gap:16px;}
  .gtb-summary{flex:1;grid-template-columns:repeat(4,minmax(0,1fr));}
  .gtb-metric:first-child{padding-left:0;}
}
@container gaea-toolbox (max-width:920px){
  .gtb-shell{padding:18px 18px 18px;gap:12px;}
  .gtb-workspace-bar{flex-wrap:wrap;align-items:stretch;gap:9px;padding:10px;}
  .gtb-nav{width:100%;}
  .gtb-nav-item{flex:1;}
  .gtb-filter{width:100%;max-width:none;}
  .gtb-canvas{padding:18px 18px 22px;}
}
@container gaea-toolbox (max-width:720px){
  .gtb-mark{width:48px;height:48px;border-radius:15px;}
  .gtb-id-text h1{font-size:30px;}
  .gtb-header-side{gap:10px;}
  .gtb-metric{padding:2px 10px;}
  .gtb-metric strong{font-size:22px;}
  .gtb-metric>small{white-space:normal;}
  .gtb-canvas-head{flex-direction:column;align-items:flex-start;gap:12px;}
  .gtb-skill-grid{grid-template-columns:1fr;}
  .gtb-tools{grid-template-columns:1fr;}
  .gtb-group-head{align-items:flex-start;}
}
@container gaea-toolbox (max-width:520px){
  .gtb-shell{padding:13px 10px 12px;gap:10px;}
  .gtb-topbar{gap:13px;}
  .gtb-identity{align-items:flex-start;gap:10px;}
  .gtb-mark{width:44px;height:44px;border-radius:14px;}
  .gtb-id-text h1{font-size:28px;}
  .gtb-id-text p{font-size:12px;}
  .gtb-header-side{flex-direction:column-reverse;align-items:stretch;}
  .gtb-refresh{align-self:flex-end;min-height:40px;}
  .gtb-summary{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:12px;}
  .gtb-metric{padding:1px 12px;}
  .gtb-metric:nth-child(odd){padding-left:0;border-left:0;}
  .gtb-metric:nth-child(even){padding-right:0;}
  .gtb-notice{top:12px;right:10px;left:10px;max-width:none;}
  .gtb-error{align-items:flex-start;flex-wrap:wrap;}
  .gtb-error .gtb-btn{margin-left:26px;}
  .gtb-workspace{border-radius:17px;}
  .gtb-workspace-bar{padding:9px;}
  .gtb-nav{gap:2px;padding:3px;border-radius:12px;}
  .gtb-nav-item{min-height:44px;padding:0 8px;gap:6px;font-size:11.5px;}
  .gtb-nav-icon{width:17px;height:17px;}
  .gtb-filter{min-height:44px;}
  .gtb-filter-label{padding-right:6px;}
  .gtb-canvas{padding:16px 12px 20px;}
  .gtb-canvas-head h2{font-size:20px;}
  .gtb-status-filter{max-width:100%;overflow-x:auto;}
  .gtb-status-filter button{min-height:36px;padding:0 12px;}
  .gtb-group-head{flex-direction:column;gap:5px;}
  .gtb-group-meta{justify-content:flex-start;white-space:normal;}
  .gtb-preset-mark{width:28px;height:28px;}
  .gtb-card{padding:13px;border-radius:14px;}
  .gtb-card-head{flex-wrap:wrap;}
  .gtb-card-actions{margin-left:auto;}
  .gtb-btn,.gtb-refresh{min-height:40px;}
  .gtb-tool-details summary{min-height:40px;}
  .gtb-note{flex-direction:column;gap:3px;}
  .gtb-empty{min-height:250px;padding:28px 12px;}
}
@container gaea-toolbox (max-width:410px){
  .gtb-nav-count{display:none;}
  .gtb-nav-item{padding:0 6px;}
  .gtb-filter-label{display:none;}
  .gtb-filter{padding:0 11px;}
  .gtb-card-actions{width:100%;justify-content:flex-start;margin-left:0;}
  .gtb-skill-card .gtb-card-actions .gtb-btn{width:auto;}
  .gtb-group-id{display:table;margin:4px 0 0;}
}
@media (prefers-reduced-motion:reduce){
  .gtb-root *,.gtb-root *::before,.gtb-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}
`;
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 8.5h16v10H4Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8.5 8.5V6.2h7v2.3M9.5 13h5" })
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
