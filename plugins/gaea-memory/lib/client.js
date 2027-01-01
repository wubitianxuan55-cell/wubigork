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
var FB_ROUTE = "/api/gaea-selfevo";
async function rpcFB(endpoint, payload) {
  const res = await fetch(FB_ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload: payload ?? {} })
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error("\u54CD\u5E94\u4E0D\u662F JSON");
  if (json.ok) return json.value;
  throw new Error(json.error && json.error.message || "\u8BF7\u6C42\u5931\u8D25");
}
var FB_STATUS_LABEL = { new: "\u65B0\u53CD\u9988", triaging: "\u6D88\u5316\u4E2D", fixed: "\u5DF2\u4FEE\u590D", wontfix: "\u4E0D\u4FEE", blocked: "\u7559\u4EBA", ask: "\u767D\u5929\u95EE" };
var FB_KIND_LABEL = { bug: "\u7F3A\u9677", friction: "\u6469\u64E6", missing: "\u5EFA\u8BAE\u589E", excess: "\u5EFA\u8BAE\u51CF", change: "\u5EFA\u8BAE\u6539", other: "\u5176\u4ED6" };
var FB_TARGET_LABEL = { tool: "\u5DE5\u5177", skill: "\u6280\u80FD", prompt: "\u63D0\u793A\u8BCD", plugin: "\u63D2\u4EF6", mcp: "MCP", ui: "\u754C\u9762", workflow: "\u5DE5\u4F5C\u6D41", model: "\u6A21\u578B", guardrail: "\u62A4\u680F", memory: "\u8BB0\u5FC6", subagent: "\u5B50\u4EE3\u7406", script: "\u811A\u672C", other: "\u5176\u4ED6" };
var FB_RESULT_FILTERS = [
  { id: "all", label: "\u5168\u90E8\u7ED3\u679C" },
  { id: "new", label: "\u65B0\u53CD\u9988" },
  { id: "triaging", label: "\u6D88\u5316\u4E2D" },
  { id: "fixed", label: "\u5DF2\u4FEE\u590D" },
  { id: "wontfix", label: "\u4E0D\u4FEE" },
  { id: "blocked", label: "\u7559\u4EBA" },
  { id: "ask", label: "\u767D\u5929\u95EE" }
];
var FB_ANSWER_OPTIONS = [
  { id: "proceed", label: "\u540C\u610F\u5EFA\u8BAE\uFF0C\u7EE7\u7EED\u5904\u7406", description: "\u591C\u95F4\u4EE3\u7406\u6309\u95EE\u9898\u91CC\u7684\u5EFA\u8BAE\u6216\u4F60\u8865\u5145\u7684\u65B9\u5411\u7EE7\u7EED\u5904\u7406\u3002" },
  { id: "decline", label: "\u4E0D\u5904\u7406", description: "\u4FDD\u7559\u53CD\u9988\u8BB0\u5F55\uFF0C\u4F46\u4E0D\u518D\u4E3A\u8FD9\u4EF6\u4E8B\u6539\u4EE3\u7801\u3002" },
  { id: "custom", label: "\u6309\u6211\u7684\u56DE\u7B54\u5904\u7406", description: "\u81EA\u5DF1\u5199\u6E05\u9009\u62E9\u3001\u53D6\u820D\u6216\u8981\u6267\u884C\u7684\u65B9\u6848\u3002" }
];
var FB_ANSWER_LABEL = {
  proceed: "\u540C\u610F\u5EFA\u8BAE\uFF0C\u7EE7\u7EED\u5904\u7406",
  decline: "\u4E0D\u5904\u7406",
  custom: "\u6309\u6211\u7684\u56DE\u7B54\u5904\u7406"
};
var FB_PROGRESS_FALLBACK = {
  new: "\u65B0\u6536\u5230\uFF0C\u5C1A\u672A\u5F00\u59CB\u5904\u7406\u3002",
  triaging: "\u6B63\u5728\u6838\u5B9E\u4E0E\u5904\u7406\u3002",
  fixed: "\u5DF2\u6807\u8BB0\u4FEE\u590D\uFF0C\u6682\u65E0\u6587\u5B57\u8BF4\u660E\u3002",
  wontfix: "\u5DF2\u5224\u5B9A\u4E0D\u5904\u7406\u3002",
  blocked: "\u5904\u7406\u53D7\u963B\uFF0C\u7B49\u5F85\u4EBA\u5DE5\u4ECB\u5165\u3002",
  ask: "\u591C\u95F4\u5904\u7406\u62FF\u4E0D\u51C6\uFF0C\u7B49\u5F85\u767D\u5929\u786E\u8BA4\u3002"
};
function feedbackProgress(item) {
  return String(item.resolution || "").trim() || FB_PROGRESS_FALLBACK[item.status] || "\u6682\u65E0\u5904\u7406\u8BF4\u660E\u3002";
}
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
function workspaceScopeKey(mode, ws) {
  return `${mode || ""}\0${ws || ""}`;
}
function bookLevelOf(entry, levels) {
  const byPath = entry.wsPath ? levels.byPath[normPathKey(entry.wsPath)] : void 0;
  const level = byPath !== void 0 ? byPath : entry.wsName ? levels.byName[entry.wsName] : void 0;
  return level === void 0 || level === "" ? "" : level;
}
function isRestrictedEntry(entry, levels) {
  if (entry.mode !== "wenxue" || entry.level !== "workspace") return false;
  const level = bookLevelOf(entry, levels);
  return level === "" ? true : level !== ADULT_LEVEL_SAFE;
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
function fmtFbTime(value) {
  const ts = parseFbTime(value);
  if (!ts) return "\u65F6\u95F4\u672A\u77E5";
  return new Date(ts).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}
function fmtFbClock(value) {
  const ts = parseFbTime(value);
  if (!ts) return "\u65F6\u95F4\u672A\u77E5";
  return new Date(ts).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}
function fbDateTimeAttr(time) {
  if (!time) return void 0;
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? void 0 : date.toISOString();
}
function parseFbTime(value) {
  if (typeof value === "number" && Number.isFinite(value)) return normalizeEpochMs(value);
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return 0;
    if (/^\d+(?:\.\d+)?$/.test(s)) return normalizeEpochMs(Number(s));
    const parsed = Date.parse(s.includes(" ") ? s.replace(" ", "T") : s);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}
function normalizeEpochMs(n) {
  return n > 0 && n < 1e11 ? n * 1e3 : n;
}
var FB_UNKNOWN_DAY = "unknown";
function fbDayKey(time) {
  if (!time) return FB_UNKNOWN_DAY;
  const d = new Date(time);
  if (Number.isNaN(d.getTime())) return FB_UNKNOWN_DAY;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fbDayLabel(key) {
  if (key === FB_UNKNOWN_DAY) return "\u65F6\u95F4\u672A\u77E5";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return key;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  const now = /* @__PURE__ */ new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const elapsedDays = Math.round((today.getTime() - date.getTime()) / 864e5);
  const weekday = date.toLocaleDateString("zh-CN", { weekday: "short" });
  const absolute = year === now.getFullYear() ? `${month}\u6708${day}\u65E5` : `${year}\u5E74${month}\u6708${day}\u65E5`;
  if (elapsedDays === 0) return `\u4ECA\u5929 \xB7 ${absolute} ${weekday}`;
  if (elapsedDays === 1) return `\u6628\u5929 \xB7 ${absolute} ${weekday}`;
  return `${absolute} ${weekday}`;
}
function groupFbByDay(entries, getTime) {
  const groups = [];
  const byKey = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    const key = fbDayKey(getTime(entry));
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: fbDayLabel(key), entries: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}
function fbReportTime(report) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:\.md)?$/.exec(report.name);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) return date.getTime();
  }
  return parseFbTime(report.mtime);
}
function fbFeedbackTime(item) {
  return parseFbTime(item.updatedAt || item.createdAt);
}
function fbFeedbackGroupSummary(items) {
  const counts = /* @__PURE__ */ new Map();
  for (const item of items) counts.set(item.status, (counts.get(item.status) || 0) + 1);
  return [...counts.entries()].map(([status, count]) => `${FB_STATUS_LABEL[status] || status}${count > 1 ? ` ${count}` : ""}`).join(" \xB7 ");
}
function fbTimelineGroupSummary(entries) {
  const feedback = entries.filter((entry) => entry.type === "feedback").length;
  const reports = entries.filter((entry) => entry.type === "report").length;
  const voices = entries.filter((entry) => entry.type === "user").length;
  return [
    feedback ? `${feedback} \u6761\u53CD\u9988` : "",
    reports ? `${reports} \u4EFD\u6668\u62A5` : "",
    voices ? `${voices} \u6761\u539F\u58F0` : ""
  ].filter(Boolean).join(" \xB7 ");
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
function FbDateSection({ id, label, summary, count, unit, collapsed, onToggle, children }) {
  const bodyId = `gm-fb-day-${id}`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-fb-date-group" + (collapsed ? " is-collapsed" : ""), children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-fb-date-toggle", "aria-expanded": !collapsed, "aria-controls": bodyId, onClick: onToggle, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-date-chevron", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-date-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-date-title", role: "heading", "aria-level": 3, children: label }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-date-summary", children: summary })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-date-count", children: [
        count,
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: unit })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { id: bodyId, className: "gm-fb-date-body", hidden: collapsed, children: collapsed ? null : children })
  ] });
}
function FbEmptyState({ title, description, actionLabel, onAction }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-empty-state", role: "status", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-empty-mark", "aria-hidden": "true" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-empty-copy", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: description })
    ] }),
    actionLabel && onAction && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: onAction, children: actionLabel })
  ] });
}
function opaqueKey(key) {
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = (h << 5) + h + key.charCodeAt(i) >>> 0;
  return "m" + h.toString(36);
}
function EntryCard({ entry, selected, badge, restricted, masked, onSelect }) {
  const invalid = entry.status === "invalid";
  const archived = entry.status === "archived";
  const hidden = !!restricted && !!masked;
  const scopeText = entry.level === "global" ? "\u5168\u5C40" : entry.level === "mode" ? `\u6A21\u5F0F \xB7 ${entry.modeLabel || entry.mode}` : `\u5DE5\u4F5C\u7A7A\u95F4 \xB7 ${entry.wsName || entry.ws}`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "button",
    {
      type: "button",
      className: "gm-card is-" + entry.level + (selected ? " is-selected" : "") + (invalid ? " is-invalid" : "") + (archived ? " is-archived" : "") + (hidden ? " is-masked" : ""),
      "data-key": hidden ? opaqueKey(entry.key) : entry.key,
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
          badge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-card-scope", children: scopeText }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.typeLabel }),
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
  const [scopeView, setScopeView] = (0, import_react.useState)("all");
  const [modeScopeFilter, setModeScopeFilter] = (0, import_react.useState)("");
  const [workspaceScopeFilter, setWorkspaceScopeFilter] = (0, import_react.useState)("");
  const [viewFilter, setViewFilter] = (0, import_react.useState)("all");
  const [composer, setComposer] = (0, import_react.useState)(null);
  const [editing, setEditing] = (0, import_react.useState)(false);
  const [moving, setMoving] = (0, import_react.useState)(false);
  const [invalidating, setInvalidating] = (0, import_react.useState)(false);
  const [purgeKey, setPurgeKey] = (0, import_react.useState)(null);
  const [previewMode, setPreviewMode] = (0, import_react.useState)("");
  const [previewWs, setPreviewWs] = (0, import_react.useState)("");
  const [preview, setPreview] = (0, import_react.useState)(null);
  const [utilityView, setUtilityView] = (0, import_react.useState)(null);
  const [centerView, setCenterView] = (0, import_react.useState)("memory");
  const [moveLevel, setMoveLevel] = (0, import_react.useState)("global");
  const [moveMode, setMoveMode] = (0, import_react.useState)("");
  const [moveWs, setMoveWs] = (0, import_react.useState)("");
  const [privacyMasked, setPrivacyMasked] = (0, import_react.useState)(loadPrivacyMasked);
  const [bookLevels, setBookLevels] = (0, import_react.useState)({ byPath: {}, byName: {} });
  const [revealed, setRevealed] = (0, import_react.useState)({});
  const [previewRevealed, setPreviewRevealed] = (0, import_react.useState)(false);
  const [fbData, setFbData] = (0, import_react.useState)(null);
  const [fbStats, setFbStats] = (0, import_react.useState)(null);
  const [fbLessons, setFbLessons] = (0, import_react.useState)(null);
  const [fbLessonsOpen, setFbLessonsOpen] = (0, import_react.useState)(false);
  const [fbReports, setFbReports] = (0, import_react.useState)([]);
  const [fbLoading, setFbLoading] = (0, import_react.useState)(false);
  const [fbError, setFbError] = (0, import_react.useState)("");
  const [fbFilter, setFbFilter] = (0, import_react.useState)("all");
  const [fbCollapsedDates, setFbCollapsedDates] = (0, import_react.useState)([]);
  const [fbReport, setFbReport] = (0, import_react.useState)(null);
  const [fbView, setFbView] = (0, import_react.useState)("timeline");
  const [fbScope, setFbScope] = (0, import_react.useState)("active");
  const [fbSelected, setFbSelected] = (0, import_react.useState)([]);
  const [fbBusy, setFbBusy] = (0, import_react.useState)(false);
  const [fbNotice, setFbNotice] = (0, import_react.useState)("");
  const [fbConfirmDelete, setFbConfirmDelete] = (0, import_react.useState)(false);
  const [fbDetail, setFbDetail] = (0, import_react.useState)(null);
  const [fbAnswerDecision, setFbAnswerDecision] = (0, import_react.useState)("proceed");
  const [fbAnswerText, setFbAnswerText] = (0, import_react.useState)("");
  const [fbAnswerBusy, setFbAnswerBusy] = (0, import_react.useState)(false);
  const [fbAnswerError, setFbAnswerError] = (0, import_react.useState)("");
  const seq = (0, import_react.useRef)(0);
  const readSeq = (0, import_react.useRef)(0);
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
        const rn = ++readSeq.current;
        rpc("read", { key: selectedRef.current }).then((r) => {
          if (rn === readSeq.current) setDetail(r.entry);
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
  const hasWenxueWorkspace = !!inv?.entries?.some((e) => e.mode === "wenxue" && e.level === "workspace");
  (0, import_react.useEffect)(() => {
    if (!hasWenxueWorkspace) return;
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
      controller.abort();
    };
  }, [hasWenxueWorkspace]);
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
  const loadFeedback = (0, import_react.useCallback)(async () => {
    setFbLoading(true);
    setFbError("");
    try {
      const [data, reps, stats, lessons] = await Promise.all([
        rpcFB("pool"),
        rpcFB("reports"),
        rpcFB("stats").catch(() => null),
        rpcFB("lessons").catch(() => null)
      ]);
      setFbData(data);
      setFbReports(reps.list || []);
      setFbStats(stats);
      setFbLessons(lessons);
    } catch (e) {
      setFbError(String(e && e.message || e));
    } finally {
      setFbLoading(false);
    }
  }, []);
  const openFbReport = (0, import_react.useCallback)(async (name) => {
    setUtilityView(null);
    setFbDetail({ type: "report", name });
    if (fbReport?.name === name) return;
    try {
      const r = await rpcFB("report", { name });
      setFbReport(r);
    } catch (e) {
      setFbError(String(e && e.message || e));
    }
  }, [fbReport]);
  const openFbFeedback = (0, import_react.useCallback)((id) => {
    setUtilityView(null);
    setFbReport(null);
    setFbDetail({ type: "feedback", id });
    setFbAnswerDecision("proceed");
    setFbAnswerText("");
    setFbAnswerError("");
    setFbNotice("");
  }, []);
  const runFbAction = (0, import_react.useCallback)(async (action) => {
    if (!fbSelected.length || fbBusy) return;
    const targets = fbSelected.map((key) => {
      const cut = key.indexOf(":");
      const type = key.slice(0, cut);
      const value = key.slice(cut + 1);
      return type === "report" ? { type: "report", name: value } : { type: "feedback", id: value };
    });
    setFbBusy(true);
    setFbError("");
    setFbNotice("");
    try {
      const result = await rpcFB(action, { targets });
      const verb = action === "archive" ? "\u5DF2\u5F52\u6863" : action === "restore" ? "\u5DF2\u6062\u590D" : "\u5DF2\u5F7B\u5E95\u5220\u9664";
      setFbNotice(`${verb} ${result.changed} \u9879${result.missing ? `\uFF0C${result.missing} \u9879\u5DF2\u4E0D\u5B58\u5728` : ""}`);
      setFbSelected([]);
      setFbConfirmDelete(false);
      setFbReport(null);
      setFbDetail(null);
      await loadFeedback();
    } catch (e) {
      setFbError(String(e && e.message || e));
    } finally {
      setFbBusy(false);
    }
  }, [fbSelected, fbBusy, loadFeedback]);
  const submitFbAnswer = (0, import_react.useCallback)(async () => {
    if (fbDetail?.type !== "feedback" || fbAnswerBusy) return;
    const text = fbAnswerText.trim();
    if (fbAnswerDecision === "custom" && !text) {
      setFbAnswerError("\u8BF7\u5199\u4E0B\u4F60\u7684\u51B3\u5B9A\u3001\u9009\u62E9\u6216\u8981\u6267\u884C\u7684\u65B9\u6848\u3002");
      return;
    }
    setFbAnswerBusy(true);
    setFbAnswerError("");
    setFbNotice("");
    try {
      const result = await rpcFB("answer", {
        id: fbDetail.id,
        decision: fbAnswerDecision,
        text
      });
      setFbData((current) => current ? { ...current, items: current.items.map((item) => item.id === result.item.id ? result.item : item) } : current);
      setFbAnswerDecision("proceed");
      setFbAnswerText("");
      setFbNotice("\u56DE\u7B54\u5DF2\u5199\u56DE\u53CD\u9988\u6C60\u3002\u8FD9\u6761\u5DF2\u91CD\u65B0\u8FDB\u5165\u591C\u95F4\u961F\u5217\uFF0C\u4E0B\u4E00\u6B21\u6D88\u5316\u4F1A\u6309\u4F60\u7684\u51B3\u5B9A\u7EE7\u7EED\u3002");
      void loadFeedback();
    } catch (e) {
      setFbAnswerError(String(e && e.message || e));
    } finally {
      setFbAnswerBusy(false);
    }
  }, [fbDetail, fbAnswerBusy, fbAnswerText, fbAnswerDecision, loadFeedback]);
  const openUtility = (0, import_react.useCallback)((view) => {
    setUtilityView((current) => current === view ? null : view);
    setFbDetail(null);
  }, []);
  const openFeedbackWorkspace = (0, import_react.useCallback)(() => {
    if (centerView === "feedback") {
      setCenterView("memory");
      setFbDetail(null);
      return;
    }
    setCenterView("feedback");
    setUtilityView(null);
    setFbDetail(null);
    setFbReport(null);
    setFbConfirmDelete(false);
    if (!fbData && !fbLoading) void loadFeedback();
  }, [centerView, fbData, fbLoading, loadFeedback]);
  const showMemoryView = (0, import_react.useCallback)(() => {
    setCenterView("memory");
    setUtilityView(null);
    setFbDetail(null);
  }, []);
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
  const openEntry = (0, import_react.useCallback)(async (key) => {
    const n = ++readSeq.current;
    selectedRef.current = key;
    setSelected(key);
    setCenterView("memory");
    setFbDetail(null);
    setUtilityView(null);
    setEditing(false);
    setMoving(false);
    setInvalidating(false);
    setPurgeKey(null);
    try {
      const r = await rpc("read", { key });
      if (n !== readSeq.current) return;
      setDetail(r.entry);
    } catch (e) {
      if (n !== readSeq.current) return;
      setDetail(null);
      fail(e);
    }
  }, []);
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
  const matchesSelectedScope = (e) => {
    if (scopeView === "global") return e.level === "global";
    if (scopeView === "mode") return e.level === "mode" && (!modeScopeFilter || e.mode === modeScopeFilter);
    if (scopeView === "workspace") return e.level === "workspace" && (!workspaceScopeFilter || workspaceScopeKey(e.mode, e.ws) === workspaceScopeFilter);
    return true;
  };
  const scopedEntries = (0, import_react.useMemo)(() => {
    return (inv?.entries || []).filter((e) => {
      if (!matchesSelectedScope(e)) return false;
      if (viewFilter === "archived") return e.status === "archived";
      if (e.status === "archived") return false;
      if (viewFilter === "pinned") return e.pinned;
      if (viewFilter === "invalid") return e.status === "invalid";
      return true;
    }).sort((a, b) => b.updated - a.updated || a.title.localeCompare(b.title, "zh-CN"));
  }, [inv, scopeView, modeScopeFilter, workspaceScopeFilter, viewFilter]);
  const scopedStatusCounts = (0, import_react.useMemo)(() => {
    const inScope = (inv?.entries || []).filter(matchesSelectedScope);
    const live = inScope.filter((e) => e.status !== "archived");
    return {
      all: live.length,
      pinned: live.filter((e) => e.pinned).length,
      invalid: live.filter((e) => e.status === "invalid").length,
      archived: inScope.filter((e) => e.status === "archived").length
    };
  }, [inv, scopeView, modeScopeFilter, workspaceScopeFilter]);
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
    setCenterView("memory");
    setFbDetail(null);
    setUtilityView(null);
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
  const closeInspector = (0, import_react.useCallback)(() => {
    if (utilityView) {
      setUtilityView(null);
      return;
    }
    if (fbDetail) {
      setFbDetail(null);
      setFbReport(null);
      return;
    }
    if (centerView === "memory" && composer) {
      setComposer(null);
      return;
    }
    if (centerView === "memory" && selected) {
      selectedRef.current = null;
      setSelected(null);
      setDetail(null);
      setEditing(false);
      setMoving(false);
      setInvalidating(false);
      setPurgeKey(null);
      return;
    }
  }, [utilityView, fbDetail, centerView, composer, selected]);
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
        if (composer || utilityView || fbDetail || centerView === "memory" && selected) closeInspector();
        else if (event.target === searchRef.current && query) setQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [composer, query, utilityView, fbDetail, centerView, selected, closeInspector]);
  const arms = status ? [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: status.embed },
    { name: "\u7CBE\u6392", arm: status.rerank }
  ] : [
    { name: "\u5411\u91CF\u68C0\u7D22", arm: { on: inv?.engine.embed.on, ready: false, model: inv?.engine.embed.model, reason: inv?.engine.embed.reason } },
    { name: "\u7CBE\u6392", arm: { on: inv?.engine.rerank.on, ready: false, model: inv?.engine.rerank.model, reason: inv?.engine.rerank.reason } }
  ];
  const inspectorActive = Boolean(centerView === "memory" && (composer || selected) || utilityView || fbDetail);
  const readyArms = arms.filter(({ arm }) => arm.on && arm.ready).length;
  const engineTone = status || inv ? readyArms === arms.length ? "ok" : "warn" : "idle";
  const engineState = engineTone === "ok" ? `${readyArms} \u9879\u5C31\u7EEA` : engineTone === "warn" ? `${readyArms} / ${arms.length} \u5C31\u7EEA` : "\u68C0\u6D4B\u4E2D";
  const feedbackOpenCount = fbData ? fbData.items.filter((it) => !it.archived && ["new", "triaging", "blocked", "ask"].includes(it.status)).length : null;
  const fbAllFeedback = fbData?.items || [];
  const fbScopedFeedback = fbAllFeedback.filter((it) => Boolean(it.archived) === (fbScope === "archived")).sort((a, b) => fbFeedbackTime(b) - fbFeedbackTime(a) || a.id.localeCompare(b.id));
  const fbVisibleFeedback = fbFilter === "all" ? fbScopedFeedback : fbScopedFeedback.filter((it) => it.status === fbFilter);
  const fbScopedReports = fbReports.filter((r) => Boolean(r.archived) === (fbScope === "archived")).sort((a, b) => fbReportTime(b) - fbReportTime(a) || a.name.localeCompare(b.name));
  const fbArchivedCount = fbAllFeedback.filter((it) => it.archived).length + fbReports.filter((r) => r.archived).length;
  const fbTimeline = [
    ...fbScopedFeedback.map((item) => ({ key: `feedback:${item.id}`, type: "feedback", time: fbFeedbackTime(item), item })),
    ...fbScopedReports.map((report) => ({ key: `report:${report.name}`, type: "report", time: fbReportTime(report), report })),
    ...fbScope === "active" ? (fbData?.user.recent || []).map((user, ordinal) => ({
      key: `user:${ordinal}`,
      type: "user",
      time: parseFbTime(user.ts),
      user,
      ordinal
    })) : []
  ].sort((a, b) => b.time - a.time || a.key.localeCompare(b.key));
  const fbDisplayedTimeline = fbFilter === "all" ? fbTimeline : fbTimeline.filter((entry) => entry.type === "feedback" && entry.item.status === fbFilter);
  const fbTimelineGroups = groupFbByDay(fbDisplayedTimeline, (entry) => entry.time);
  const fbFeedbackGroups = groupFbByDay(fbVisibleFeedback, fbFeedbackTime);
  const fbReportGroups = groupFbByDay(fbScopedReports, fbReportTime);
  const fbCurrentDayKeys = (fbView === "timeline" ? fbTimelineGroups : fbView === "feedback" ? fbFeedbackGroups : fbReportGroups).map((group) => group.key);
  const fbAllDaysCollapsed = fbCurrentDayKeys.length > 0 && fbCurrentDayKeys.every((key) => fbCollapsedDates.includes(key));
  const fbFilterActive = fbFilter !== "all";
  const fbFilterLabel = FB_RESULT_FILTERS.find((filter) => filter.id === fbFilter)?.label || "";
  const fbVisibleKeys = fbView === "timeline" ? fbDisplayedTimeline.filter((entry) => entry.type !== "user").map((entry) => entry.key) : fbView === "feedback" ? fbVisibleFeedback.map((item) => `feedback:${item.id}`) : fbScopedReports.map((report) => `report:${report.name}`);
  const fbAllVisibleSelected = fbVisibleKeys.length > 0 && fbVisibleKeys.every((key) => fbSelected.includes(key));
  const fbDetailItem = fbDetail?.type === "feedback" ? fbAllFeedback.find((it) => it.id === fbDetail.id) || null : null;
  const fbDetailReport = fbDetail?.type === "report" ? fbDetail.name : "";
  const switchFbView = (next) => {
    setFbView(next);
    setFbSelected([]);
    setFbConfirmDelete(false);
  };
  const switchFbScope = (next) => {
    setFbScope(next);
    setFbSelected([]);
    setFbConfirmDelete(false);
    setFbReport(null);
  };
  const switchFbFilter = (next) => {
    setFbFilter(next);
    setFbSelected([]);
    setFbConfirmDelete(false);
  };
  const toggleFbDate = (key) => {
    setFbCollapsedDates((list) => list.includes(key) ? list.filter((item) => item !== key) : [...list, key]);
  };
  const toggleAllFbDates = () => {
    setFbCollapsedDates((list) => fbAllDaysCollapsed ? list.filter((key) => !fbCurrentDayKeys.includes(key)) : [.../* @__PURE__ */ new Set([...list, ...fbCurrentDayKeys])]);
  };
  const toggleFbSelected = (key) => {
    setFbSelected((list) => list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
    setFbConfirmDelete(false);
  };
  const detailScope = detail ? (detail.level === "workspace" ? "\u5DE5\u4F5C\u7A7A\u95F4 \xB7 " + detail.wsName : detail.levelLabel) + (detail.mode ? " \xB7 " + (inv?.modes.find((m) => m.mode === detail.mode)?.label || detail.mode) : "") : "";
  const detailRestricted = detail ? restrictedOf(detail) : false;
  const detailHidden = !!detail && detailRestricted && privacyMasked && !revealed[detail.key];
  const detailLevelText = detail ? bookLevelOf(detail, bookLevels) : "";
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
  const scopeOptions = [
    { id: "all", label: "\u5168\u90E8\u8BB0\u5FC6", count: counts.live },
    { id: "global", label: "\u5168\u5C40", count: counts.global },
    { id: "mode", label: "\u6A21\u5F0F\u7EA7", count: counts.mode },
    { id: "workspace", label: "\u5DE5\u4F5C\u7A7A\u95F4", count: counts.workspace }
  ];
  const statusOptions = [
    { id: "all", label: "\u5168\u90E8", count: scopedStatusCounts.all },
    { id: "pinned", label: "\u5DF2\u56FA\u5316", count: scopedStatusCounts.pinned },
    { id: "invalid", label: "\u5DF2\u5931\u6548", count: scopedStatusCounts.invalid },
    { id: "archived", label: "\u56DE\u6536\u7AD9", count: scopedStatusCounts.archived }
  ];
  const liveEntries = (inv?.entries || []).filter((e) => e.status !== "archived");
  const modeLabelOf = (mode) => inv?.modes.find((m) => m.mode === mode)?.label || mode;
  const modeCounts = /* @__PURE__ */ new Map();
  for (const e of liveEntries) {
    if (e.level === "mode") modeCounts.set(e.mode, (modeCounts.get(e.mode) || 0) + 1);
  }
  const modeOrder = new Map((inv?.modes || []).map((m, index) => [m.mode, index]));
  const modeScopeOptions = [...modeCounts.entries()].map(([mode, count]) => ({ value: mode, label: modeLabelOf(mode), count })).sort((a, b) => (modeOrder.get(a.value) ?? 999) - (modeOrder.get(b.value) ?? 999) || a.label.localeCompare(b.label, "zh-CN"));
  const workspaceCounts = /* @__PURE__ */ new Map();
  for (const e of liveEntries) {
    if (e.level !== "workspace") continue;
    const value = workspaceScopeKey(e.mode, e.ws);
    const current = workspaceCounts.get(value);
    if (current) current.count++;
    else workspaceCounts.set(value, { value, label: e.wsName || e.ws, mode: modeLabelOf(e.mode), count: 1 });
  }
  const workspaceScopeOptions = [...workspaceCounts.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN") || a.mode.localeCompare(b.mode, "zh-CN"));
  const scopeLabel = scopeOptions.find((s) => s.id === scopeView)?.label || "\u5168\u90E8\u8BB0\u5FC6";
  const activeDimensionLabel = scopeView === "mode" ? modeScopeOptions.find((option) => option.value === modeScopeFilter)?.label || "" : scopeView === "workspace" ? (() => {
    const selected2 = workspaceScopeOptions.find((option) => option.value === workspaceScopeFilter);
    return selected2 ? `${selected2.label} \xB7 ${selected2.mode}` : "";
  })() : "";
  const effectiveScopeLabel = activeDimensionLabel ? `${scopeLabel} \xB7 ${activeDimensionLabel}` : scopeLabel;
  const statusLabel = viewFilter === "pinned" ? "\u5DF2\u56FA\u5316" : viewFilter === "invalid" ? "\u5DF2\u5931\u6548" : viewFilter === "archived" ? "\u56DE\u6536\u7AD9" : "";
  const viewTitle = statusLabel ? `${effectiveScopeLabel} \xB7 ${statusLabel}` : effectiveScopeLabel;
  const visibleCount = scopedEntries.length;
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
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5168\u5C40\u3001\u6A21\u5F0F\u4E0E\u5DE5\u4F5C\u7A7A\u95F4\u4E09\u5C42\u9694\u79BB\u3002\u4F1A\u8BDD\u53EA\u4F1A\u770B\u5230\u5168\u5C40\u3001\u672C\u6A21\u5F0F\u548C\u672C\u5DE5\u4F5C\u7A7A\u95F4\u7684\u8BB0\u5FC6\u3002" })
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
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-btn-label", children: privacyMasked ? counts.restricted > 0 ? `\u79C1\u5BC6\u4FDD\u62A4 ${counts.restricted}` : "\u79C1\u5BC6\u4FDD\u62A4 \u5DF2\u5F00" : "\u79C1\u5BC6\u4FDD\u62A4 \u5DF2\u5173" })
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
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gm-rail", "aria-label": "\u8BB0\u5FC6\u5BFC\u822A\u4E0E\u5DE5\u5177", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-overview", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u5728\u7528\u8BB0\u5FC6" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-rail-total", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: counts.live }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6761" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-filters gm-rail-scope", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u8303\u56F4" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-filter-list", role: "group", "aria-label": "\u8BB0\u5FC6\u8303\u56F4", children: scopeOptions.map((scope) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-filter gm-scope-filter" + (scopeView === scope.id ? " is-active" : ""),
              "aria-pressed": scopeView === scope.id,
              onClick: () => {
                showMemoryView();
                setScopeView(scope.id);
                setModeScopeFilter("");
                setWorkspaceScopeFilter("");
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: scope.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-filter-count", children: scope.count })
              ]
            },
            scope.id
          )) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-filters gm-rail-status", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u72B6\u6001" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-filter-list", role: "group", "aria-label": "\u8BB0\u5FC6\u72B6\u6001", children: statusOptions.map((status2) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-filter" + (viewFilter === status2.id ? " is-active" : ""),
              "aria-pressed": viewFilter === status2.id,
              onClick: () => {
                showMemoryView();
                setViewFilter(status2.id);
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: status2.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-filter-count", children: status2.count })
              ]
            },
            status2.id
          )) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-rail-block gm-rail-tools", "aria-label": "\u5DE5\u5177\u4E0E\u72B6\u6001", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-rail-eyebrow", children: "\u5DE5\u5177" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-tool-link" + (utilityView === "status" ? " is-active" : ""),
              onClick: () => openUtility("status"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u68C0\u7D22\u5F15\u64CE" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u5411\u91CF\u4E0E\u7CBE\u6392\u670D\u52A1" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { className: "is-" + engineTone, children: engineState })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-tool-link gm-tool-feedback" + (centerView === "feedback" ? " is-active" : ""),
              onClick: openFeedbackWorkspace,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u53CD\u9988\u4E0E\u6668\u62A5" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u81EA\u6211\u8FDB\u5316\u7684\u89C2\u5BDF\u9762" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: feedbackOpenCount === null ? "\u67E5\u770B" : `${feedbackOpenCount} \u672A\u7ED3` })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gm-tool-link" + (utilityView === "preview" ? " is-active" : ""),
              onClick: () => openUtility("preview"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u4F1A\u8BDD\u89C6\u89D2" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u770B\u4F1A\u8BDD\u4F1A\u5E26\u4E0A\u4EC0\u4E48" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconEye, { size: 14 })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-rail-foot", title: inv.root, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u672C\u5730\u7D22\u5F15 r",
            inv.revision
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: inv.root })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gm-main", id: "gm-memory-index", children: [
        centerView === "memory" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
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
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "gm-section-title", children: viewTitle }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-content-note", children: [
                  visibleCount,
                  " \u6761",
                  scopeView === "all" && viewFilter === "all" ? " \xB7 \u6700\u8FD1\u66F4\u65B0\u4F18\u5148" : ""
                ] })
              ] }),
              scopeView === "mode" && modeScopeOptions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-dimension-filter", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6309\u6A21\u5F0F\u7B5B\u9009" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { "aria-label": "\u6309\u6A21\u5F0F\u7B5B\u9009\u6A21\u5F0F\u7EA7\u8BB0\u5FC6", value: modeScopeFilter, onChange: (e) => setModeScopeFilter(e.target.value), children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: "", children: [
                      "\u5168\u90E8\u6A21\u5F0F\uFF08",
                      counts.mode,
                      "\uFF09"
                    ] }),
                    modeScopeOptions.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: option.value, children: [
                      option.label,
                      "\uFF08",
                      option.count,
                      "\uFF09"
                    ] }, option.value))
                  ] })
                ] }),
                modeScopeFilter && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setModeScopeFilter(""), children: "\u6E05\u9664\u7B5B\u9009" })
              ] }),
              scopeView === "workspace" && workspaceScopeOptions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-dimension-filter", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6309\u5DE5\u4F5C\u7A7A\u95F4\u7B5B\u9009" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { "aria-label": "\u6309\u5DE5\u4F5C\u7A7A\u95F4\u7B5B\u9009\u5DE5\u4F5C\u7A7A\u95F4\u7EA7\u8BB0\u5FC6", value: workspaceScopeFilter, onChange: (e) => setWorkspaceScopeFilter(e.target.value), children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: "", children: [
                      "\u5168\u90E8\u5DE5\u4F5C\u7A7A\u95F4\uFF08",
                      counts.workspace,
                      "\uFF09"
                    ] }),
                    workspaceScopeOptions.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: option.value, children: [
                      option.label,
                      " \xB7 ",
                      option.mode,
                      "\uFF08",
                      option.count,
                      "\uFF09"
                    ] }, option.value))
                  ] })
                ] }),
                workspaceScopeFilter && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setWorkspaceScopeFilter(""), children: "\u6E05\u9664\u7B5B\u9009" })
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
              viewFilter !== "all" && visibleCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-filter-note", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  "\u5F53\u524D\u53EA\u770B",
                  statusLabel,
                  "\u6761\u76EE"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-quiet", onClick: () => setViewFilter("all"), children: "\u8FD4\u56DE\u5168\u90E8\u72B6\u6001" })
              ] }),
              visibleCount === 0 && viewFilter !== "all" && (counts.live > 0 || counts.archived > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-filter-empty", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-filter-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBook, { size: 21 }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
                    effectiveScopeLabel,
                    "\u91CC\u6CA1\u6709",
                    statusLabel,
                    "\u8BB0\u5FC6"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: viewFilter === "pinned" ? "\u5728\u6761\u76EE\u8BE6\u60C5\u91CC\u70B9\u300C\u56FA\u5316\u300D\uFF0C\u5B83\u7684\u6B63\u6587\u5C31\u4F1A\u8FDB\u5165\u6BCF\u573A\u4F1A\u8BDD\u7684\u8BB0\u5FC6\u5757\u3002" : viewFilter === "invalid" ? "\u88AB\u6807\u4E3A\u5931\u6548\u7684\u65E7\u53E3\u5F84\u4F1A\u6536\u5728\u8FD9\u91CC\uFF0C\u4ECD\u53EF\u67E5\u9605\u6216\u6062\u590D\u3002" : "\u79FB\u5165\u56DE\u6536\u7AD9\u7684\u8BB0\u5FC6\u4F1A\u7559\u5728\u8FD9\u91CC\uFF0C\u4ECD\u53EF\u67E5\u9605\u6216\u6062\u590D\u3002" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", onClick: () => setViewFilter("all"), children: "\u8FD4\u56DE\u5168\u90E8\u72B6\u6001" })
              ] }),
              visibleCount === 0 && viewFilter === "all" && (counts.live > 0 || counts.archived > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-empty gm-scope-empty", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconBook, {}) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
                    effectiveScopeLabel,
                    "\u91CC\u8FD8\u6CA1\u6709\u8BB0\u5FC6"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: scopeView === "global" ? "\u8FD9\u91CC\u9002\u5408\u653E\u8DE8\u677F\u5757\u901A\u7528\u7684\u504F\u597D\u4E0E\u7EAA\u5F8B\u3002" : scopeView === "workspace" ? "\u8FD9\u91CC\u9002\u5408\u653E\u53EA\u5C5E\u4E8E\u67D0\u4E2A\u9879\u76EE\u3001\u67D0\u672C\u4E66\u6216\u67D0\u4E2A\u5DE5\u4F5C\u76EE\u5F55\u7684\u4E8B\u5B9E\u3002" : "\u8FD9\u91CC\u9002\u5408\u653E\u67D0\u4E2A\u677F\u5757\u6240\u6709\u5DE5\u4F5C\u7A7A\u95F4\u90FD\u9002\u7528\u7684\u89C4\u5219\u3002" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "gm-btn is-primary",
                    onClick: () => startComposer(scopeView === "global" ? { level: "global" } : scopeView === "workspace" ? { level: "workspace", mode: inv.modes[0]?.mode || "" } : { level: "mode", mode: inv.modes[0]?.mode || "" }),
                    children: "\u8BB0\u4E00\u6761\u5230\u8FD9\u91CC"
                  }
                )
              ] }),
              visibleCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gm-list gm-flat-list", "aria-label": viewTitle, children: scopedEntries.map((e) => renderCard(e, scopeView !== "global")) })
            ] })
          ] })
        ] }),
        centerView === "feedback" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-main-head gm-fb-main-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-heading", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-kicker", children: "\u81EA\u6211\u8FDB\u5316" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u53CD\u9988\u4E0E\u6668\u62A5" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-btn gm-fb-refresh", onClick: () => void loadFeedback(), disabled: fbLoading || fbBusy, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconRefresh, {}),
              fbLoading ? "\u8BFB\u53D6\u4E2D\u2026" : "\u5237\u65B0"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-main-scroll gm-fb-main-scroll", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-workspace", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-overview", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-overview-top", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-view-tabs", role: "tablist", "aria-label": "\u53CD\u9988\u89C6\u56FE", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": fbView === "timeline", className: fbView === "timeline" ? "is-active" : "", onClick: () => switchFbView("timeline"), children: [
                    "\u65F6\u95F4\u7EBF ",
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbTimeline.length })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": fbView === "feedback", className: fbView === "feedback" ? "is-active" : "", onClick: () => switchFbView("feedback"), children: [
                    "\u53CD\u9988 ",
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbScopedFeedback.length })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": fbView === "reports", className: fbView === "reports" ? "is-active" : "", onClick: () => switchFbView("reports"), children: [
                    "\u6668\u62A5 ",
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbScopedReports.length })
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-scope-tabs", role: "group", "aria-label": "\u5F52\u6863\u8303\u56F4", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: fbScope === "active" ? "is-active" : "", "aria-pressed": fbScope === "active", onClick: () => switchFbScope("active"), children: "\u5F53\u524D" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: fbScope === "archived" ? "is-active" : "", "aria-pressed": fbScope === "archived", onClick: () => switchFbScope("archived"), children: [
                    "\u5DF2\u5F52\u6863 ",
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbArchivedCount })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6309\u65E5\u671F\u6298\u53E0\u67E5\u770B\u53CD\u9988\u3001\u7528\u6237\u539F\u58F0\u4E0E\u6668\u62A5\uFF1B\u7528\u5904\u7406\u7ED3\u679C\u5FEB\u901F\u6536\u7A84\u8303\u56F4\u3002\u52FE\u9009\u540E\u53EF\u8DE8\u7C7B\u578B\u6279\u91CF\u5F52\u6863\u6216\u5220\u9664\uFF0C\u70B9\u5355\u6761\u5728\u53F3\u4FA7\u770B\u8BE6\u60C5\u3002" })
            ] }),
            fbStats && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-stats", "aria-label": "\u6C60\u7EDF\u8BA1", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-stat", children: [
                "\u672A\u7ED3 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.byStatus.new || 0 }),
                " \u65B0 \xB7 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.byStatus.ask || 0 }),
                " \u767D\u5929\u95EE \xB7 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.byStatus.blocked || 0 }),
                " \u7559\u4EBA"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-stat", children: [
                "\u5DF2\u4FEE\u590D ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.byStatus.fixed || 0 }),
                " \xB7 \u4E0D\u4FEE ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.byStatus.wontfix || 0 }),
                " \xB7 \u5F52\u6863 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.totals.archived })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-stat", children: [
                "\u7ECF\u9A8C\u5E93 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: fbStats.lessons }),
                " \u6761"
              ] }),
              fbStats.dupes.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "span",
                {
                  className: "gm-fb-stat is-dupe",
                  title: fbStats.dupes.map((d) => `${d.titles[0]} \u2194 ${d.titles[1]}`).join("\n"),
                  children: [
                    "\u7591\u4F3C\u540C\u9898 ",
                    fbStats.dupes.length,
                    " \u7EC4\uFF08\u591C\u95F4\u6D88\u5316\u65F6\u4EBA\u5DE5\u5408\u5E76\uFF09"
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-fb-lessons-toggle", "aria-expanded": fbLessonsOpen, onClick: () => setFbLessonsOpen((v) => !v), children: fbLessonsOpen ? "\u6536\u8D77\u7ECF\u9A8C\u5E93" : "\u770B\u7ECF\u9A8C\u5E93" })
            ] }),
            fbLessonsOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gm-fb-lessons", children: fbLessons && fbLessons.text || "\uFF08\u7ECF\u9A8C\u5E93\u8FD8\u6CA1\u6709\u6761\u76EE\u2014\u2014\u591C\u95F4\u6D88\u5316 \xA71.6 \u8403\u53D6\u540E\u843D\u5728\u8FD9\u91CC\uFF09" }),
            fbError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-fb-error", children: fbError }),
            fbNotice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-fb-notice", role: "status", children: fbNotice }),
            !fbData && fbLoading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-loading", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u53CD\u9988\u6C60", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row is-short" })
            ] }),
            fbData && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              fbView !== "reports" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-fb-result-panel", "aria-label": "\u5904\u7406\u7ED3\u679C\u7B5B\u9009", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-result-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5904\u7406\u7ED3\u679C" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbFilterActive ? `\u5F53\u524D\u53EA\u770B\u300C${fbFilterLabel}\u300D` : "\u6309\u72B6\u6001\u5FEB\u901F\u6536\u7A84\u53CD\u9988" })
                  ] }),
                  fbFilterActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-fb-clear-filter", onClick: () => switchFbFilter("all"), children: "\u6E05\u9664\u7B5B\u9009" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-fb-filters", role: "group", "aria-label": "\u6309\u5904\u7406\u7ED3\u679C\u7B5B\u9009", children: FB_RESULT_FILTERS.map((filter) => {
                  const count = filter.id === "all" ? fbScopedFeedback.length : fbScopedFeedback.filter((item) => item.status === filter.id).length;
                  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                    "button",
                    {
                      type: "button",
                      "data-filter": filter.id,
                      className: "gm-fb-chip" + (fbFilter === filter.id ? " is-on" : "") + (count === 0 ? " is-zero" : ""),
                      "aria-pressed": fbFilter === filter.id,
                      "aria-label": `${filter.label}\uFF0C${count} \u6761`,
                      onClick: () => switchFbFilter(filter.id),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-filter-dot is-" + filter.id, "aria-hidden": "true" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: filter.label }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-chip-count", children: count })
                      ]
                    },
                    filter.id
                  );
                }) }),
                fbFilterActive && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { className: "gm-fb-filter-note", children: [
                  "\u5F53\u524D\u53EA\u663E\u793A\u5904\u7406\u7ED3\u679C\u4E3A\u300C",
                  fbFilterLabel,
                  "\u300D\u7684\u53CD\u9988",
                  fbView === "timeline" ? "\uFF1B\u6668\u62A5\u4E0E\u7528\u6237\u539F\u58F0\u5DF2\u6682\u65F6\u6536\u8D77" : "",
                  "\u3002"
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-toolbar", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "gm-fb-select-all",
                    disabled: !fbVisibleKeys.length || fbBusy,
                    onClick: () => setFbSelected(fbAllVisibleSelected ? [] : fbVisibleKeys),
                    children: fbAllVisibleSelected ? "\u53D6\u6D88\u5168\u9009" : "\u5168\u9009\u5F53\u524D\u7ED3\u679C"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-selected-count", children: fbSelected.length ? `\u5DF2\u9009 ${fbSelected.length} \u9879` : "\u53EF\u8DE8\u53CD\u9988\u4E0E\u6668\u62A5\u591A\u9009" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                  "button",
                  {
                    type: "button",
                    className: "gm-fb-collapse-all",
                    disabled: !fbCurrentDayKeys.length,
                    "aria-label": fbAllDaysCollapsed ? "\u5C55\u5F00\u5168\u90E8\u65E5\u671F" : "\u6298\u53E0\u5168\u90E8\u65E5\u671F",
                    onClick: toggleAllFbDates,
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-collapse-icon" + (fbAllDaysCollapsed ? " is-expand" : ""), "aria-hidden": "true" }),
                      fbAllDaysCollapsed ? "\u5C55\u5F00\u5168\u90E8\u65E5\u671F" : "\u6298\u53E0\u5168\u90E8\u65E5\u671F"
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-batch-actions", children: [
                  fbScope === "active" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", disabled: !fbSelected.length || fbBusy, onClick: () => void runFbAction("archive"), children: "\u5F52\u6863" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", disabled: !fbSelected.length || fbBusy, onClick: () => void runFbAction("restore"), children: "\u6062\u590D" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger-quiet", disabled: !fbSelected.length || fbBusy, onClick: () => setFbConfirmDelete(true), children: "\u5220\u9664" })
                ] })
              ] }),
              fbConfirmDelete && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-confirm", role: "alert", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                    "\u5F7B\u5E95\u5220\u9664\u5DF2\u9009\u7684 ",
                    fbSelected.length,
                    " \u9879\uFF1F"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5220\u9664\u540E\u65E0\u6CD5\u6062\u590D\uFF1B\u53EA\u60F3\u9690\u85CF\uFF0C\u8BF7\u7528\u5F52\u6863\u3002" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-danger", disabled: fbBusy, onClick: () => void runFbAction("delete"), children: fbBusy ? "\u5220\u9664\u4E2D\u2026" : "\u786E\u8BA4\u5220\u9664" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn", disabled: fbBusy, onClick: () => setFbConfirmDelete(false), children: "\u53D6\u6D88" })
                ] })
              ] }),
              fbView === "timeline" && (fbDisplayedTimeline.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                FbEmptyState,
                {
                  title: fbFilterActive ? `\u6CA1\u6709\u5904\u7406\u7ED3\u679C\u4E3A\u300C${fbFilterLabel}\u300D\u7684\u53CD\u9988` : fbScope === "archived" ? "\u5F52\u6863\u91CC\u8FD8\u6CA1\u6709\u8BB0\u5F55" : "\u8FD8\u6CA1\u6709\u53CD\u9988\u6216\u6668\u62A5",
                  description: fbFilterActive ? "\u53EF\u4EE5\u6362\u4E00\u4E2A\u5904\u7406\u7ED3\u679C\uFF0C\u6216\u6E05\u9664\u7B5B\u9009\u67E5\u770B\u5F53\u524D\u8303\u56F4\u7684\u5168\u90E8\u8BB0\u5F55\u3002" : fbScope === "archived" ? "\u5F52\u6863\u540E\u7684\u53CD\u9988\u4E0E\u6668\u62A5\u4F1A\u6536\u5728\u8FD9\u91CC\uFF0C\u4E4B\u540E\u4ECD\u53EF\u6062\u590D\u3002" : "\u6A21\u578B\u63D0\u4EA4\u53CD\u9988\u3001\u591C\u95F4\u7559\u4E0B\u6668\u62A5\u540E\uFF0C\u4F1A\u6309\u65E5\u671F\u51FA\u73B0\u5728\u8FD9\u91CC\u3002",
                  actionLabel: fbFilterActive ? "\u67E5\u770B\u5168\u90E8\u7ED3\u679C" : void 0,
                  onAction: fbFilterActive ? () => switchFbFilter("all") : void 0
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-fb-date-groups", "aria-label": "\u53CD\u9988\u4E0E\u6668\u62A5\u65F6\u95F4\u7EBF", children: fbTimelineGroups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                FbDateSection,
                {
                  id: `timeline-${group.key}`,
                  label: group.label,
                  summary: fbTimelineGroupSummary(group.entries),
                  count: group.entries.length,
                  unit: "\u6761",
                  collapsed: fbCollapsedDates.includes(group.key),
                  onToggle: () => toggleFbDate(group.key),
                  children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { className: "gm-fb-timeline", "aria-label": `${group.label}\u7684\u8BB0\u5F55`, children: group.entries.map((entry) => {
                    if (entry.type === "feedback") {
                      const it = entry.item;
                      const selected2 = fbSelected.includes(entry.key);
                      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gm-fb-timeline-item is-feedback" + (selected2 ? " is-selected" : "") + (it.archived ? " is-archived" : ""), children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-check", title: "\u9009\u62E9\u8FD9\u6761\u53CD\u9988", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", "aria-label": `\u9009\u62E9\u53CD\u9988\uFF1A${it.title}`, checked: selected2, onChange: () => toggleFbSelected(entry.key) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true" })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-mark", "aria-hidden": "true" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-fb-timeline-main", onClick: () => openFbFeedback(it.id), children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-meta", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { dateTime: fbDateTimeAttr(entry.time), children: fmtFbClock(entry.time) }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-kind", children: "\u53CD\u9988" }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-badge is-" + it.status, children: FB_STATUS_LABEL[it.status] || it.status }),
                            it.archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-archived", children: "\u5DF2\u5F52\u6863" })
                          ] }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-title", children: it.title }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-summary", children: it.detail }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-progress is-" + it.status, title: feedbackProgress(it), children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u5904\u7406\u60C5\u51B5" }),
                            feedbackProgress(it)
                          ] }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-foot", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                              FB_TARGET_LABEL[it.target] || it.target,
                              it.targetName ? ` \xB7 ${it.targetName}` : ""
                            ] }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                              FB_KIND_LABEL[it.kind] || it.kind,
                              " \xB7 ",
                              it.severity
                            ] })
                          ] })
                        ] })
                      ] }, entry.key);
                    }
                    if (entry.type === "report") {
                      const r = entry.report;
                      const selected2 = fbSelected.includes(entry.key);
                      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gm-fb-timeline-item is-report" + (selected2 ? " is-selected" : "") + (r.archived ? " is-archived" : ""), children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-check", title: "\u9009\u62E9\u8FD9\u4EFD\u6668\u62A5", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", "aria-label": `\u9009\u62E9\u6668\u62A5\uFF1A${r.name}`, checked: selected2, onChange: () => toggleFbSelected(entry.key) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true" })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-mark", "aria-hidden": "true" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-fb-timeline-main", onClick: () => void openFbReport(r.name), children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-meta", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-kind", children: "\u6668\u62A5" }),
                            r.archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-archived", children: "\u5DF2\u5F52\u6863" })
                          ] }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-title", children: r.name.replace(/\.md$/, "") }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-summary", children: "\u591C\u95F4\u6D88\u5316\u8BB0\u5F55\u4E0E\u6B21\u65E5\u4EA4\u63A5" }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-foot", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                              Math.max(1, Math.round(r.size / 1024)),
                              " KB"
                            ] }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Markdown" })
                          ] })
                        ] })
                      ] }, entry.key);
                    }
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gm-fb-timeline-item is-user", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-check is-readonly", title: "\u7528\u6237\u539F\u58F0\u6765\u81EA gaea-desktop\uFF0C\u53EA\u8BFB", children: "\u53EA\u8BFB" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-mark", "aria-hidden": "true" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-timeline-main", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-event-meta", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { dateTime: fbDateTimeAttr(entry.time), children: fmtFbClock(entry.time) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-kind", children: "\u7528\u6237\u539F\u58F0" })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-summary is-strong", children: entry.user.text }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-event-foot", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                          entry.user.type || "\u53CD\u9988",
                          entry.user.preset ? ` \xB7 ${entry.user.preset}` : ""
                        ] }) })
                      ] })
                    ] }, entry.key);
                  }) })
                },
                group.key
              )) })),
              fbView === "feedback" && (fbVisibleFeedback.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                FbEmptyState,
                {
                  title: fbFilterActive ? `\u6CA1\u6709\u5904\u7406\u7ED3\u679C\u4E3A\u300C${fbFilterLabel}\u300D\u7684\u53CD\u9988` : fbScope === "archived" ? "\u5F52\u6863\u91CC\u8FD8\u6CA1\u6709\u53CD\u9988" : "\u8FD8\u6CA1\u6709\u53CD\u9988",
                  description: fbFilterActive ? "\u6362\u4E00\u4E2A\u5904\u7406\u7ED3\u679C\uFF0C\u6216\u6E05\u9664\u7B5B\u9009\u67E5\u770B\u5F53\u524D\u8303\u56F4\u7684\u5168\u90E8\u53CD\u9988\u3002" : fbScope === "archived" ? "\u5F52\u6863\u540E\u7684\u53CD\u9988\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\uFF0C\u4ECD\u53EF\u6062\u590D\u6216\u5F7B\u5E95\u5220\u9664\u3002" : "\u6A21\u578B\u63D0\u4EA4\u53CD\u9988\u540E\u4F1A\u6309\u65E5\u671F\u5F52\u5165\u8FD9\u91CC\u3002",
                  actionLabel: fbFilterActive ? "\u67E5\u770B\u5168\u90E8\u7ED3\u679C" : void 0,
                  onAction: fbFilterActive ? () => switchFbFilter("all") : void 0
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-fb-date-groups", "aria-label": "\u53CD\u9988\u6C60", children: fbFeedbackGroups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                FbDateSection,
                {
                  id: `feedback-${group.key}`,
                  label: group.label,
                  summary: fbFeedbackGroupSummary(group.entries),
                  count: group.entries.length,
                  unit: "\u6761",
                  collapsed: fbCollapsedDates.includes(group.key),
                  onToggle: () => toggleFbDate(group.key),
                  children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gm-fb-list gm-fb-manage-list", "aria-label": `${group.label}\u7684\u53CD\u9988`, children: group.entries.map((it) => {
                    const key = `feedback:${it.id}`;
                    const selected2 = fbSelected.includes(key);
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gm-fb-item is-" + it.status + (selected2 ? " is-selected" : "") + (it.archived ? " is-archived" : ""), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-check", title: "\u9009\u62E9\u8FD9\u6761\u53CD\u9988", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", "aria-label": `\u9009\u62E9\u53CD\u9988\uFF1A${it.title}`, checked: selected2, onChange: () => toggleFbSelected(key) }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-fb-row-main", onClick: () => openFbFeedback(it.id), children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-item-top", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-item-title", children: it.title }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-badge is-" + it.status, children: FB_STATUS_LABEL[it.status] || it.status })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-item-meta", children: [
                          FB_TARGET_LABEL[it.target] || it.target,
                          it.targetName ? ` \xB7 ${it.targetName}` : "",
                          " \xB7 ",
                          FB_KIND_LABEL[it.kind] || it.kind,
                          " \xB7 ",
                          it.severity,
                          it.occurrences > 1 ? ` \xB7 \xD7${it.occurrences}` : "",
                          " \xB7 ",
                          fmtFbClock(fbFeedbackTime(it))
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gm-fb-item-progress is-" + it.status, title: feedbackProgress(it), children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u5904\u7406\u60C5\u51B5" }),
                          feedbackProgress(it)
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-item-detail", children: it.detail })
                      ] })
                    ] }, it.id);
                  }) })
                },
                group.key
              )) })),
              fbView === "reports" && (fbScopedReports.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FbEmptyState, { title: fbScope === "archived" ? "\u8FD8\u6CA1\u6709\u5F52\u6863\u7684\u6668\u62A5" : "\u8FD8\u6CA1\u6709\u6668\u62A5", description: fbScope === "archived" ? "\u5F52\u6863\u540E\u7684\u6668\u62A5\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\uFF0C\u4ECD\u53EF\u6062\u590D\u6216\u5F7B\u5E95\u5220\u9664\u3002" : "\u591C\u95F4\u6D88\u5316\u9996\u8DD1\u540E\uFF0C\u6BCF\u665A\u4F1A\u7559\u4E00\u4EFD\u6668\u62A5\u5728\u8FD9\u91CC\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-fb-date-groups", "aria-label": "\u6668\u62A5\u5F52\u6863", children: fbReportGroups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                FbDateSection,
                {
                  id: `reports-${group.key}`,
                  label: group.label,
                  summary: "Markdown \xB7 \u591C\u95F4\u6D88\u5316\u8BB0\u5F55",
                  count: group.entries.length,
                  unit: "\u4EFD",
                  collapsed: fbCollapsedDates.includes(group.key),
                  onToggle: () => toggleFbDate(group.key),
                  children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gm-fb-report-manage-list", "aria-label": `${group.label}\u7684\u6668\u62A5`, children: group.entries.map((r) => {
                    const key = `report:${r.name}`;
                    const selected2 = fbSelected.includes(key);
                    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gm-fb-report-row" + (selected2 ? " is-selected" : "") + (r.archived ? " is-archived" : ""), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-check", title: "\u9009\u62E9\u8FD9\u4EFD\u6668\u62A5", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", "aria-label": `\u9009\u62E9\u6668\u62A5\uFF1A${r.name}`, checked: selected2, onChange: () => toggleFbSelected(key) }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-fb-report-main", onClick: () => void openFbReport(r.name), children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: r.name.replace(/\.md$/, "") }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                            "Markdown \xB7 ",
                            Math.max(1, Math.round(r.size / 1024)),
                            " KB",
                            r.archived ? " \xB7 \u5DF2\u5F52\u6863" : ""
                          ] })
                        ] }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u67E5\u770B\u8BE6\u60C5" })
                      ] })
                    ] }, r.name);
                  }) })
                },
                group.key
              )) }))
            ] })
          ] }) })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-inspector-scrim", "aria-label": "\u6536\u8D77\u9605\u8BFB\u53F0", onClick: closeInspector }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gm-inspector", "aria-label": fbDetail ? "\u53CD\u9988\u8BE6\u60C5" : utilityView ? "\u8BB0\u5FC6\u5E93\u5DE5\u5177" : composer ? "\u65B0\u5EFA\u8BB0\u5FC6" : "\u9605\u8BFB\u4E0E\u7F16\u8F91", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-inspector-top", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbDetail ? fbDetail.type === "report" ? "\u6668\u62A5\u8BE6\u60C5" : "\u53CD\u9988\u8BE6\u60C5" : utilityView === "status" ? "\u68C0\u7D22\u5F15\u64CE" : utilityView === "preview" ? "\u4F1A\u8BDD\u89C6\u89D2" : composer ? "\u65B0\u5EFA\u8BB0\u5FC6" : "\u9605\u8BFB\u53F0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn gm-icon-btn gm-inspector-close", "aria-label": "\u5173\u95ED\u4FA7\u680F", title: "\u5173\u95ED", onClick: closeInspector, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconClose, {}) })
        ] }),
        utilityView === "status" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-utility gm-status-panel", "aria-label": "\u68C0\u7D22\u5F15\u64CE\u72B6\u6001", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-utility-intro", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u68C0\u7D22\u94FE\u8DEF" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5411\u91CF\u53EC\u56DE\u4E0E\u672C\u5730\u7CBE\u6392\u53EF\u4EE5\u72EC\u7ACB\u542F\u505C\u3002\u8FD9\u91CC\u53EA\u62A5\u544A\u5F53\u524D\u72B6\u6001\uFF0C\u4E0D\u4FEE\u6539\u6A21\u578B\u914D\u7F6E\u3002" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-engine-cards", children: arms.map(({ name, arm }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gm-engine-card" + (arm.on && arm.ready ? " is-ready" : ""), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-engine-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: name }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: arm.on && arm.ready ? "\u5C31\u7EEA" : arm.on ? "\u672A\u5C31\u7EEA" : "\u5DF2\u5173\u95ED" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: arm.model || "\u672A\u7ED1\u5B9A\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: arm.lastError || arm.reason || arm.baseUrl || (arm.on ? "\u6B63\u5728\u7B49\u5F85\u670D\u52A1\u54CD\u5E94\u3002" : "\u5F53\u524D\u67E5\u8BE2\u53EA\u4F1A\u4F7F\u7528\u5DF2\u542F\u7528\u7684\u68C0\u7D22\u80FD\u529B\u3002") })
          ] }, name)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { className: "gm-status-facts", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5F85\u5411\u91CF\u5316" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: status?.pendingVectors ?? inv.pendingVectors })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u8BFB\u4E0D\u51FA\u7684\u6587\u4EF6" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: inv.problems.length })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u7D22\u5F15\u4FEE\u8BA2" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
                "r",
                inv.revision
              ] })
            ] })
          ] }),
          inv.problems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gm-problem-list", children: inv.problems.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: p.file }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: p.reason })
          ] }, p.file)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gm-btn", onClick: () => void reload(), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(IconRefresh, {}),
            "\u91CD\u65B0\u68C0\u6D4B"
          ] })
        ] }),
        fbDetail?.type === "feedback" && (fbDetailItem ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-utility gm-fb-detail", "aria-label": "\u53CD\u9988\u8BE6\u60C5", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-badge is-" + fbDetailItem.status, children: FB_STATUS_LABEL[fbDetailItem.status] || fbDetailItem.status }),
            fbDetailItem.archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-archived", children: "\u5DF2\u5F52\u6863" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: fmtFbTime(fbDetailItem.updatedAt || fbDetailItem.createdAt) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: fbDetailItem.title }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-detail-section", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u73B0\u8C61\u4E0E\u8BF4\u660E" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: fbDetailItem.detail })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-detail-section is-resolution", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u5904\u7406\u60C5\u51B5" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: FB_STATUS_LABEL[fbDetailItem.status] || fbDetailItem.status }),
              " \xB7 ",
              feedbackProgress(fbDetailItem)
            ] })
          ] }),
          fbDetailItem.daytimeAnswer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-fb-answer-saved", "aria-label": "\u5DF2\u63D0\u4EA4\u7684\u767D\u5929\u56DE\u7B54", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-answer-saved-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DF2\u63D0\u4EA4\u7684\u56DE\u7B54" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: fmtFbTime(fbDetailItem.daytimeAnswer.answeredAt) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: FB_ANSWER_LABEL[fbDetailItem.daytimeAnswer.decision] || fbDetailItem.daytimeAnswer.decision }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: fbDetailItem.daytimeAnswer.text }),
            fbDetailItem.status === "new" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u5DF2\u5199\u56DE\u53CD\u9988\u6C60\uFF0C\u4E0B\u4E00\u6B21\u591C\u95F4\u6D88\u5316\u4F1A\u6309\u8FD9\u4E2A\u51B3\u5B9A\u7EE7\u7EED\u3002" })
          ] }),
          fbDetailItem.status === "ask" && !fbDetailItem.archived && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-fb-answer-form", "aria-label": "\u56DE\u7B54\u767D\u5929\u95EE", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-answer-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7B49\u4F60\u51B3\u5B9A" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u56DE\u7B54\u8FD9\u6761\u300C\u767D\u5929\u95EE\u300D" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u4F60\u7684\u56DE\u7B54\u4F1A\u5199\u8FDB\u53CD\u9988\u6761\u76EE\u5E76\u91CD\u65B0\u8FDB\u5165\u591C\u95F4\u961F\u5217\u3002\u4E0B\u4E00\u6B21\u6D88\u5316\u4F1A\u6309\u4F60\u7684\u9009\u62E9\u5904\u7406\uFF0C\u518D\u5728\u6668\u62A5\u91CC\u4EA4\u4EE3\u7ED3\u679C\u3002" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("fieldset", { className: "gm-fb-answer-options", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("legend", { children: "\u9009\u62E9\u5904\u7406\u65B9\u5411" }),
              FB_ANSWER_OPTIONS.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-answer-option" + (fbAnswerDecision === option.id ? " is-on" : ""), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "input",
                  {
                    type: "radio",
                    name: `gm-fb-answer-${fbDetailItem.id}`,
                    value: option.id,
                    checked: fbAnswerDecision === option.id,
                    onChange: () => {
                      setFbAnswerDecision(option.id);
                      setFbAnswerError("");
                    }
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: option.label }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: option.description })
                ] })
              ] }, option.id))
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gm-fb-answer-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fbAnswerDecision === "custom" ? "\u4F60\u7684\u51B3\u5B9A\uFF08\u5FC5\u586B\uFF09" : "\u8865\u5145\u56DE\u7B54\uFF08\u53EF\u9009\uFF09" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "textarea",
                {
                  rows: 4,
                  maxLength: 800,
                  value: fbAnswerText,
                  "aria-invalid": Boolean(fbAnswerError),
                  placeholder: fbAnswerDecision === "custom" ? "\u5199\u6E05\u4F60\u7684\u9009\u62E9\u6216\u65B9\u6848\uFF0C\u4F8B\u5982\uFF1A\u9009 B\uFF0C\u5148\u4E0D\u8981\u6539\u9ED8\u8BA4\u884C\u4E3A\u3002" : fbAnswerDecision === "decline" ? "\u53EF\u8865\u5145\u4E0D\u5904\u7406\u7684\u539F\u56E0\uFF0C\u4F8B\u5982\uFF1A\u5148\u89C2\u5BDF\u4E00\u5468\u3002" : "\u53EF\u8865\u5145\u540C\u610F\u8303\u56F4\uFF0C\u4F8B\u5982\uFF1A\u53EA\u7EE7\u7EED\u5904\u7406\u5EFA\u8BAE\u91CC\u7684\u7B2C\u4E00\u6B65\u3002",
                  onChange: (event) => {
                    setFbAnswerText(event.target.value);
                    setFbAnswerError("");
                  }
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                [...fbAnswerText].length,
                " / 800"
              ] })
            ] }),
            fbAnswerError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gm-fb-answer-error", role: "alert", children: fbAnswerError }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-answer-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-primary", disabled: fbAnswerBusy, onClick: () => void submitFbAnswer(), children: fbAnswerBusy ? "\u63D0\u4EA4\u4E2D\u2026" : "\u63D0\u4EA4\u56DE\u7B54\u5E76\u91CD\u65B0\u6392\u961F" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u53EA\u5199\u56DE\u51B3\u5B9A\uFF0C\u4E0D\u4F1A\u7ACB\u523B\u4FEE\u6539\u4EE3\u7801\u3002" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { className: "gm-fb-detail-facts", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5BF9\u8C61" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
                FB_TARGET_LABEL[fbDetailItem.target] || fbDetailItem.target,
                fbDetailItem.targetName ? ` \xB7 ${fbDetailItem.targetName}` : ""
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u6027\u8D28" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
                FB_KIND_LABEL[fbDetailItem.kind] || fbDetailItem.kind,
                " \xB7 ",
                fbDetailItem.severity
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u6765\u6E90" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
                fbDetailItem.origin,
                " \xB7 \u51FA\u73B0 ",
                fbDetailItem.occurrences || 1,
                " \u6B21"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u521B\u5EFA" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: fmtFbTime(fbDetailItem.createdAt) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u53CD\u9988 ID" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: fbDetailItem.id }) })
            ] })
          ] })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-fb-empty", children: "\u8FD9\u6761\u53CD\u9988\u5DF2\u4E0D\u5B58\u5728\u3002" })),
        fbDetail?.type === "report" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-utility gm-fb-detail gm-fb-report-detail", "aria-label": "\u6668\u62A5\u8BE6\u60C5", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-detail-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6668\u62A5" }),
            fbReports.find((r) => r.name === fbDetail.name)?.archived && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-fb-archived", children: "\u5DF2\u5F52\u6863" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: fbDetail.name.replace(/\.md$/, "") }),
          fbReport?.name === fbDetail.name ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-detail-body gm-fb-report-doc", children: renderMemoryBody(fbReport.text) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-fb-loading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row is-short" })
          ] })
        ] }),
        utilityView === "preview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-utility gm-preview-panel", "aria-label": "\u4F1A\u8BDD\u89C6\u89D2", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-utility-intro", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u4F1A\u8BDD\u89C6\u89D2" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u53EA\u9884\u89C8\u4E09\u5C42\u9694\u79BB\u540E\u7684\u7ED3\u679C\uFF0C\u4E0D\u4F1A\u5199\u5165\u6216\u6539\u53D8\u4EFB\u4F55\u8BB0\u5FC6\u3002" })
          ] }),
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
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gm-btn is-soft gm-preview-run", onClick: () => {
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
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "gm-pre", tabIndex: 0, children: preview.text || "\uFF08\u8FD9\u4E2A\u4F1A\u8BDD\u6CA1\u6709\u53EF\u89C1\u8BB0\u5FC6\uFF0C\u4E0D\u6CE8\u5165\u8BB0\u5FC6\u5757\uFF09" })
          ] })
        ] }),
        centerView === "memory" && !fbDetail && !utilityView && !composer && selected && (!detail || detail.key !== selected) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gm-detail-loading", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u8BB0\u5FC6", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-heading" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-row" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-skeleton is-short" })
        ] }),
        centerView === "memory" && !fbDetail && !utilityView && composer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-composer", "aria-label": "\u8BB0\u4E00\u6761", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gm-panel-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gm-content-kicker", children: "\u4FBF\u7B7E" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u8BB0\u4E0B\u4E00\u6761\u8BB0\u5FC6" })
          ] }) }),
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
        centerView === "memory" && !fbDetail && !utilityView && !composer && detail && detail.key === selected && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gm-detail", "aria-label": "\u8BB0\u5FC6\u8BE6\u60C5", children: [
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

/* \u9876\u90E8\uFF1A\u8EAB\u4EFD\u4E0E\u4EC5\u6709\u7684\u4E24\u679A\u52A8\u4F5C\uFF08\u5C3A\u5BF8\u5728\u4E0B\u65B9\u300C\u9605\u8BFB\u5BA4\u300D\u6BB5\u7EDF\u4E00\u8986\u5199\uFF09 */
.gm-head{position:relative;z-index:20;flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0;border-bottom:1px solid var(--gm-line);}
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

/* \u4E3B\u4F53\u9AA8\u67B6 */
.gm-workspace{position:relative;flex:1;min-height:0;min-width:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-rail{min-width:0;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:24px;padding:22px 16px 20px;border-right:1px solid var(--gm-line);background:linear-gradient(180deg,var(--gm-rail),color-mix(in srgb,var(--gm-rail) 72%,var(--gm-paper)));}
.gm-rail-block{min-width:0;}
.gm-rail-eyebrow{margin:0 0 10px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.09em;}
.gm-rail-total{display:flex;align-items:baseline;gap:7px;margin-bottom:14px;}
.gm-rail-total strong{font-size:36px;font-weight:720;letter-spacing:-.055em;line-height:1;}
.gm-rail-total span{color:var(--gm-muted);font-size:11.5px;}
.gm-filter-list{display:flex;flex-direction:column;gap:3px;}
.gm-filter{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:36px;padding:0 9px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);text-align:left;font-size:12px;transition:background .15s ease,color .15s ease;}
.gm-filter:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:660;}
.gm-filter-count{color:var(--gm-muted);font-size:10.5px;font-variant-numeric:tabular-nums;}
.gm-filter.is-active .gm-filter-count{color:var(--gm-accent-ink);}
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
.gm-search kbd{display:inline-grid;place-items:center;min-width:23px;height:23px;padding:0 6px;border:1px solid var(--gm-line-strong);border-bottom-width:2px;border-radius:6px;background:var(--gm-paper);color:var(--gm-muted);font-family:var(--gm-mono);font-size:10.5px;line-height:1;}
.gm-search-state{flex:none;color:var(--gm-muted);font-size:11px;white-space:nowrap;}
.gm-clear{min-height:29px!important;}
.gm-main-scroll{flex:1;min-height:0;overflow-y:auto;scroll-behavior:smooth;padding:22px 22px 52px;}
.gm-content-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:15px;padding:0 2px;}
.gm-content-kicker{display:block;margin-bottom:4px;color:var(--gm-muted);font-size:10.5px;font-weight:700;letter-spacing:.08em;}
.gm-section-title{margin:0;font-size:19px;font-weight:700;letter-spacing:-.025em;line-height:1.25;text-wrap:balance;}
.gm-content-note{flex:none;padding-bottom:2px;color:var(--gm-muted);font-size:10.5px;white-space:nowrap;}
.gm-tree{display:flex;flex-direction:column;gap:29px;}
.gm-list{display:flex;flex-direction:column;gap:0;overflow:hidden;border:1px solid var(--gm-line);border-radius:15px;background:var(--gm-panel);box-shadow:0 1px 2px color-mix(in srgb,var(--gm-ink) 3%,transparent);}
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
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.55;}
.gm-pre{margin:0;max-height:360px;overflow:auto;padding:12px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-paper);color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;line-height:1.62;white-space:pre-wrap;overflow-wrap:anywhere;}

/* \u52A0\u8F7D */
.gm-loading{flex:1;min-height:0;display:grid;grid-template-columns:222px minmax(0,1fr) minmax(380px,420px);overflow:hidden;}
.gm-loading-rail{padding:24px 18px;border-right:1px solid var(--gm-line);background:var(--gm-rail);}
.gm-loading-main{padding:20px 22px;border-right:1px solid var(--gm-line);}
.gm-loading-reader{padding:34px 22px;}

@keyframes gm-pulse{0%,100%{opacity:.5}50%{opacity:.9}}
@keyframes gm-inspector-in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}

/* \u54CD\u5E94\u5F0F\u4E09\u6863\uFF081080 / 760 / 540\uFF09\u4E0E prefers-reduced-motion \u7EDF\u4E00\u6536\u5728\u6587\u4EF6\u672B\u5C3E\uFF1A\u8FD9\u91CC\u662F
   \u65E7\u91CD\u505A\u6B8B\u7559\u7684\u7B2C\u4E8C\u5957\u540C\u540D\u5BB9\u5668\u5757\uFF0C\u5DF2\u5220\u2014\u2014\u5176\u4E2D\u4ECD\u72EC\u4E00\u4EFD\u6D3B\u7740\u7684\u89C4\u5219\uFF08\u5173\u95ED\u94AE\u5BF9\u9F50\u3001\u7A84\u5C4F
   \u547D\u4E2D\u5217\u8868\u3001540 \u6863\u7684\u9986\u85CF\u5927\u5B57\u4E0E\u9605\u8BFB\u53F0\u5185\u8DDD\uFF09\u5E76\u8FDB\u4E86\u672B\u5C3E\u90A3\u5957\u540C\u540D\u5757\u3002 */
/* \u2500\u2500 \u8BB0\u5FC6\u5E93\u9605\u8BFB\u5BA4\uFF1A\u5148\u9986\u85CF\uFF0C\u540E\u5DE5\u5177\uFF1B\u9605\u8BFB\u53F0\u6309\u9700\u51FA\u73B0 \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
.gm-head{min-height:72px;padding:14px 20px 13px 24px;background:color-mix(in srgb,var(--gm-panel-strong) 94%,var(--gm-paper));}
.gm-mark{width:38px;height:38px;border-radius:11px;}
.gm-id-text h1{font-size:25px;font-weight:730;letter-spacing:-.04em;}
.gm-id-text p{margin-top:4px;color:var(--gm-muted);font-size:11.5px;}
.gm-revision{min-height:24px;padding:0 4px;font-size:10.5px;}
.gm-refresh{width:36px;padding:0;}
.gm-refresh .gm-btn-label{display:none;}

/* \u9ED8\u8BA4\u4E24\u680F\u3002\u9009\u4E2D\u6761\u76EE\u3001\u5199\u4FBF\u7B7E\u6216\u6253\u5F00\u5DE5\u5177\u65F6\uFF0C\u9605\u8BFB\u62BD\u5C49\u624D\u5360\u7B2C\u4E09\u680F\u3002 */
.gm-workspace{grid-template-columns:200px minmax(0,1fr);}
.gm-root.has-inspector .gm-workspace{grid-template-columns:200px minmax(0,1fr) minmax(390px,440px);}
.gm-inspector{display:none;}
.gm-root.has-inspector .gm-inspector{display:flex;animation:gm-inspector-in .2s ease-out;}
.gm-loading{grid-template-columns:200px minmax(0,1fr);}
.gm-loading-reader{display:none;}

/* \u5DE6\u680F\u53EA\u8D1F\u8D23\u9986\u85CF\u3001\u7B5B\u9009\u548C\u5DE5\u5177\u5165\u53E3\u3002 */
.gm-rail{gap:22px;padding:22px 14px 16px;background:color-mix(in srgb,var(--gm-rail) 84%,var(--gm-paper));}
.gm-rail-eyebrow{margin-bottom:9px;color:var(--gm-muted);font-size:10px;letter-spacing:.12em;}
.gm-rail-total{gap:5px;margin-bottom:13px;}
.gm-rail-total strong{font-size:40px;font-weight:720;letter-spacing:-.06em;}
.gm-rail-total span{font-size:11px;}
.gm-filter{min-height:38px;padding:0 10px;border-radius:10px;}
.gm-filter.is-active{background:var(--gm-accent-wash-strong);}
.gm-filter-count{font-size:11px;}
.gm-rail-status{padding-top:15px;border-top:1px solid var(--gm-line);}
.gm-rail-status .gm-filter-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;}
.gm-rail-status .gm-filter{min-height:32px;padding:0 8px;border-radius:8px;font-size:11px;}
.gm-rail-status .gm-filter.is-active{background:color-mix(in srgb,var(--gm-ink) 7%,transparent);color:var(--gm-ink);font-weight:660;}
.gm-rail-status .gm-filter.is-active .gm-filter-count{color:var(--gm-secondary);}
.gm-rail-tools{margin-top:-2px;padding-top:18px;border-top:1px solid var(--gm-line);}
.gm-tool-link{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:52px;padding:8px 9px;border:0;border-radius:10px;background:transparent;color:var(--gm-secondary);text-align:left;transition:background .16s ease,color .16s ease;}
.gm-tool-link>span{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-tool-link strong{color:var(--gm-secondary);font-size:12px;font-weight:660;line-height:1.4;}
.gm-tool-link small{overflow:hidden;color:var(--gm-muted);font-size:10px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap;}
.gm-tool-link em{flex:none;color:var(--gm-muted);font-size:10px;font-style:normal;font-weight:650;white-space:nowrap;}
.gm-tool-link em.is-ok{color:var(--gm-ok);}
.gm-tool-link em.is-warn{color:var(--gm-danger);}
.gm-tool-link>svg{flex:none;color:var(--gm-muted);}
.gm-tool-link:hover,.gm-tool-link.is-active{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);}
.gm-tool-link:hover strong,.gm-tool-link.is-active strong,.gm-tool-link.is-active>svg{color:var(--gm-accent-ink);}
.gm-rail-foot{margin-top:auto;padding-top:16px;border-top:1px solid var(--gm-line);font-size:9px;}

/* \u4E2D\u680F\u50CF\u4E00\u5F20\u7D22\u5F15\u7EB8\uFF1A\u5BBD\u5C4F\u9650\u5BBD\uFF0C\u4E0D\u518D\u628A\u6BCF\u4E00\u6761\u90FD\u5173\u8FDB\u76D2\u5B50\u91CC\u3002 */
.gm-main{background:var(--gm-paper);}
.gm-main-head{padding:16px clamp(20px,3.5vw,52px) 14px;background:color-mix(in srgb,var(--gm-paper) 96%,var(--gm-panel));}
.gm-search{max-width:1040px;min-height:46px;border-radius:12px;background:var(--gm-panel-strong);box-shadow:none;}
.gm-search input{font-size:14px;}
.gm-main-scroll{padding:26px clamp(20px,3.5vw,52px) 64px;}
.gm-tree,.gm-results{width:100%;max-width:1040px;margin-inline:0;}
.gm-tree{gap:0;}
.gm-content-head{align-items:center;margin-bottom:22px;padding:0 0 12px;border-bottom:1px solid var(--gm-line-strong);}
.gm-section-title{font-size:21px;font-weight:720;letter-spacing:-.03em;}
.gm-content-note{font-size:10.5px;}
.gm-dimension-filter{display:flex;align-items:center;gap:8px;margin:-8px 0 14px;padding:9px 10px 9px 12px;border:1px solid var(--gm-line);border-radius:11px;background:var(--gm-panel);}
.gm-dimension-filter label{display:flex;align-items:center;gap:10px;min-width:0;color:var(--gm-secondary);font-size:11px;font-weight:650;}
.gm-dimension-filter select{min-width:220px;max-width:100%;min-height:34px;padding:0 30px 0 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:11.5px;}
.gm-dimension-filter .gm-btn{min-height:32px;font-size:11px;}
.gm-list{overflow:visible;border:0;border-radius:0;background:transparent;box-shadow:none;}
.gm-card{padding:12px 15px 12px 17px;border-bottom:1px solid var(--gm-line);border-radius:0;}
.gm-card::before{top:11px;bottom:11px;width:2px;}
.gm-card-main{gap:3px;}
.gm-card-title strong{font-size:13.5px;font-weight:670;}
.gm-card-summary{display:block;overflow:hidden;color:var(--gm-secondary);font-size:12px;line-height:1.55;text-overflow:ellipsis;white-space:nowrap;}
.gm-card-meta{gap:2px 9px;font-size:10px;}
.gm-card-scope{color:var(--gm-accent-ink);font-weight:660;}
.gm-flat-list{border-top:1px solid var(--gm-line);}
.gm-card:hover{background:color-mix(in srgb,var(--gm-accent-wash) 52%,transparent);border-radius:10px;}
.gm-card.is-selected{border-radius:10px;background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 20%,transparent);}
.gm-card:last-child{border-bottom:1px solid var(--gm-line);}
.gm-empty,.gm-no-results,.gm-filter-empty{box-shadow:none;background:var(--gm-panel);}
.gm-hit-list{gap:2px;}
.gm-hit{padding:0 2px;}
.gm-hit .gm-card{background:var(--gm-panel);}

/* \u53F3\u4FA7\u7EDF\u4E00\u4E3A\u62BD\u5C49\uFF1A\u9605\u8BFB\u3001\u4FBF\u7B7E\u3001\u68C0\u7D22\u5F15\u64CE\u3001\u53CD\u9988\u3001\u4F1A\u8BDD\u9884\u89C8\u5171\u7528\u4E00\u5957\u8FB9\u754C\u3002 */
.gm-inspector{min-width:0;gap:0;padding:0 0 34px;border-left:1px solid var(--gm-line-strong);background:linear-gradient(180deg,var(--gm-panel-strong),var(--gm-paper) 34%);box-shadow:none;}
.gm-inspector-top{position:sticky;z-index:4;top:0;display:flex;align-items:center;justify-content:space-between;min-height:54px;padding:8px 14px 8px 22px;border-bottom:1px solid var(--gm-line);background:color-mix(in srgb,var(--gm-panel-strong) 94%,transparent);backdrop-filter:blur(10px);}
.gm-inspector-top>span{color:var(--gm-muted);font-size:10px;font-weight:720;letter-spacing:.12em;}
.gm-inspector-close{display:inline-flex!important;width:34px!important;min-height:34px!important;padding:0;border-color:transparent;background:transparent;box-shadow:none;}
.gm-inspector-close:hover{background:var(--gm-accent-wash-strong);}
.gm-inspector>.gm-detail,.gm-inspector>.gm-composer,.gm-inspector>.gm-utility,.gm-inspector>.gm-detail-loading{margin:22px 22px 0;}
.gm-panel-head h2,.gm-detail-head h2{font-size:24px;font-weight:720;letter-spacing:-.035em;}
.gm-detail-kicker,.gm-content-kicker{font-size:10px;letter-spacing:.075em;}
.gm-detail-summary{font-size:12.5px;line-height:1.65;}
.gm-detail-body-wrap{padding:23px 22px 25px;border-radius:14px;background:var(--gm-paper);box-shadow:none;}
.gm-detail-body{font-size:14.5px;line-height:1.82;}
.gm-detail-meta{gap:7px 10px;font-size:10px;}
.gm-detail-actions{gap:8px;padding-top:17px;}
.gm-detail-actions .gm-btn{min-height:36px;}
.gm-composer{gap:16px;}
.gm-composer>textarea{min-height:190px;border-radius:12px;box-shadow:none;}

.gm-utility{display:flex;flex-direction:column;gap:17px;min-width:0;}
.gm-utility-intro{display:flex;flex-direction:column;gap:6px;}
.gm-utility-intro h2{margin:0;font-size:24px;font-weight:720;letter-spacing:-.035em;line-height:1.2;}
.gm-utility-intro p{margin:0;max-width:48ch;color:var(--gm-muted);font-size:12px;line-height:1.68;text-wrap:pretty;}
.gm-engine-cards{display:grid;gap:9px;}
.gm-engine-card{display:flex;flex-direction:column;gap:6px;padding:14px 15px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel-strong) 72%,transparent);}
.gm-engine-card.is-ready{border-color:color-mix(in srgb,var(--gm-ok) 25%,var(--gm-line));}
.gm-engine-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.gm-engine-card-head span{font-size:12.5px;font-weight:680;}
.gm-engine-card-head strong{color:var(--gm-danger);font-size:10.5px;font-weight:680;}
.gm-engine-card.is-ready .gm-engine-card-head strong{color:var(--gm-ok);}
.gm-engine-card code{overflow-wrap:anywhere;color:var(--gm-secondary);font-family:var(--gm-mono);font-size:10.5px;}
.gm-engine-card p{margin:0;color:var(--gm-muted);font-size:11px;line-height:1.6;overflow-wrap:anywhere;}
.gm-status-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:0;border-top:1px solid var(--gm-line);border-bottom:1px solid var(--gm-line);}
.gm-status-facts>div{display:flex;flex-direction:column;gap:3px;padding:12px 10px 12px 0;}
.gm-status-facts>div+div{padding-left:12px;border-left:1px solid var(--gm-line);}
.gm-status-facts dt{color:var(--gm-muted);font-size:9.5px;}
.gm-status-facts dd{margin:0;font-size:15px;font-weight:680;font-variant-numeric:tabular-nums;}
.gm-problem-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-problem-list li{display:flex;flex-direction:column;gap:3px;padding:10px 0;border-bottom:1px solid var(--gm-line);font-size:11px;color:var(--gm-secondary);}
.gm-problem-list code{color:var(--gm-danger);font-family:var(--gm-mono);font-size:10px;overflow-wrap:anywhere;}
.gm-status-panel>.gm-btn{align-self:flex-start;}

/* \u53CD\u9988\u5DE5\u4F5C\u533A\u5728\u4E3B\u680F\uFF1B\u53F3\u4FA7\u53EA\u627F\u63A5\u5355\u6761\u8BE6\u60C5\u3002 */
.gm-fb-main-head{display:flex;align-items:center;justify-content:space-between;gap:18px;}
.gm-fb-heading{display:flex;flex-direction:column;gap:2px;}
.gm-fb-kicker{color:var(--gm-accent-ink);font-size:10px;font-weight:720;letter-spacing:.12em;}
.gm-fb-heading h2{margin:0;font-size:26px;font-weight:730;letter-spacing:-.04em;line-height:1.16;}
.gm-fb-refresh{min-height:36px!important;margin:0;padding:0 12px;font-size:11.5px;}
.gm-fb-main-scroll{padding-top:25px;}
.gm-fb-workspace{display:flex;flex-direction:column;gap:15px;width:100%;max-width:1040px;}
.gm-fb-overview{display:flex;flex-direction:column;gap:11px;padding-bottom:3px;}
.gm-fb-overview-top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 16px;}
.gm-fb-overview>p{max-width:72ch;margin:0;color:var(--gm-muted);font-size:12px;line-height:1.7;text-wrap:pretty;}
.gm-fb-view-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel) 76%,transparent);}
.gm-fb-view-tabs button{display:inline-flex;align-items:center;gap:7px;min-height:34px;padding:0 12px;border:0;border-radius:9px;background:transparent;color:var(--gm-secondary);font-size:12px;font-weight:650;transition:background .18s ease,color .18s ease,box-shadow .18s ease,transform .12s ease;}
.gm-fb-view-tabs button>span{display:inline-grid;place-items:center;min-width:20px;height:19px;padding:0 5px;border-radius:6px;background:color-mix(in srgb,var(--gm-ink) 6%,transparent);color:var(--gm-muted);font-size:9.5px;font-weight:700;font-variant-numeric:tabular-nums;}
.gm-fb-view-tabs button:hover{background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-fb-view-tabs button:active{transform:translateY(1px);}
.gm-fb-view-tabs button.is-active{background:var(--gm-panel-strong);color:var(--gm-accent-ink);box-shadow:0 1px 5px color-mix(in srgb,var(--gm-ink) 8%,transparent),inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 16%,var(--gm-line));}
.gm-fb-view-tabs button.is-active>span{background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);}
.gm-fb-scope-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gm-line);border-radius:10px;background:var(--gm-panel);}
.gm-fb-scope-tabs button{display:inline-flex;align-items:center;gap:5px;min-height:29px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--gm-muted);font-size:10.5px;font-weight:620;}
.gm-fb-scope-tabs button span{font-variant-numeric:tabular-nums;}
.gm-fb-scope-tabs button.is-active{background:var(--gm-panel-strong);color:var(--gm-ink);box-shadow:0 1px 4px color-mix(in srgb,var(--gm-ink) 8%,transparent);}
.gm-fb-error,.gm-fb-notice{margin:0;padding:10px 12px;border-radius:10px;font-size:11.5px;line-height:1.55;}
.gm-fb-error{border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-fb-notice{border:1px solid color-mix(in srgb,var(--gm-ok) 25%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 7%,transparent);color:var(--gm-ok);}
.gm-fb-stats{display:flex;flex-wrap:wrap;align-items:center;gap:5px 14px;margin:0 0 10px;padding:8px 10px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 45%,transparent);color:var(--gm-muted);font-size:10.5px;}
.gm-fb-stat strong{color:var(--gm-ink);font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-stat.is-dupe{color:var(--gm-accent-ink);}
.gm-fb-lessons-toggle{margin-left:auto;flex:none;min-height:26px;padding:0 10px;border:1px solid var(--gm-line);border-radius:8px;background:transparent;color:var(--gm-secondary);font-size:10.5px;font-weight:640;cursor:pointer;transition:border-color .16s ease,color .16s ease;}
.gm-fb-lessons-toggle:hover{border-color:var(--gm-line-strong);color:var(--gm-ink);}
.gm-fb-lessons{max-height:260px;overflow:auto;margin:0 0 10px;padding:10px 12px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 45%,transparent);color:var(--gm-secondary);font-size:11px;line-height:1.7;white-space:pre-wrap;word-break:break-word;}
.gm-fb-loading{display:flex;flex-direction:column;gap:8px;padding:4px 0;}
.gm-fb-result-panel{display:flex;flex-direction:column;gap:10px;padding:13px 14px 12px;border:1px solid var(--gm-line);border-radius:14px;background:linear-gradient(135deg,var(--gm-panel),color-mix(in srgb,var(--gm-paper) 82%,var(--gm-panel)));}
.gm-fb-result-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
.gm-fb-result-head>div{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 9px;min-width:0;}
.gm-fb-result-head strong{color:var(--gm-ink);font-size:11.5px;font-weight:710;letter-spacing:.01em;}
.gm-fb-result-head span{color:var(--gm-muted);font-size:10.5px;line-height:1.5;}
.gm-fb-clear-filter{flex:none;min-height:28px;padding:0 6px;border:0;border-radius:7px;background:transparent;color:var(--gm-accent-ink);font-size:10.5px;font-weight:680;transition:background .16s ease,color .16s ease;}
.gm-fb-clear-filter:hover{background:var(--gm-accent-wash-strong);}
.gm-fb-filters{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.gm-fb-chip{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:0 7px 0 6px;border:1px solid var(--gm-line);border-radius:9px;background:color-mix(in srgb,var(--gm-panel-strong) 58%,transparent);color:var(--gm-secondary);font-size:10.5px;font-weight:620;white-space:nowrap;transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease,transform .12s ease;}
.gm-fb-chip:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);color:var(--gm-ink);}
.gm-fb-chip:active{transform:translateY(1px);}
.gm-fb-chip.is-zero:not(.is-on){color:var(--gm-muted);}
.gm-fb-chip.is-on{border-color:color-mix(in srgb,var(--gm-accent) 40%,var(--gm-line));background:var(--gm-accent-wash-strong);color:var(--gm-accent-ink);font-weight:700;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 7%,transparent);}
.gm-fb-filter-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--gm-muted);box-shadow:0 0 0 2px color-mix(in srgb,var(--gm-muted) 12%,transparent);}
.gm-fb-filter-dot.is-all{background:conic-gradient(var(--gm-accent) 0 25%,var(--gm-ok) 0 50%,var(--gm-secondary) 0 75%,var(--gm-muted) 0);box-shadow:none;}
.gm-fb-filter-dot.is-new,.gm-fb-filter-dot.is-triaging,.gm-fb-filter-dot.is-ask{background:var(--gm-accent);box-shadow:0 0 0 2px var(--gm-accent-wash-strong);}
.gm-fb-filter-dot.is-fixed{background:var(--gm-ok);box-shadow:0 0 0 2px color-mix(in srgb,var(--gm-ok) 12%,transparent);}
.gm-fb-filter-dot.is-blocked{background:var(--gm-danger);box-shadow:0 0 0 2px var(--gm-danger-wash);}
.gm-fb-filter-dot.is-wontfix{background:var(--gm-faint);box-shadow:none;}
.gm-fb-chip-count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:5px;background:color-mix(in srgb,var(--gm-ink) 6%,transparent);color:var(--gm-muted);font-size:9px;font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-chip.is-on .gm-fb-chip-count{background:color-mix(in srgb,var(--gm-accent) 13%,var(--gm-panel-strong));color:var(--gm-accent-ink);}
.gm-fb-filter-note{margin:0;color:var(--gm-muted);font-size:10px;line-height:1.55;}
.gm-fb-toolbar{display:flex;align-items:center;gap:9px;min-height:48px;padding:6px 8px 6px 11px;border:1px solid var(--gm-line);border-radius:13px;background:var(--gm-panel);}
.gm-fb-select-all{min-height:32px;padding:0 10px;border:1px solid var(--gm-line-strong);border-radius:8px;background:var(--gm-panel-strong);color:var(--gm-secondary);font-size:11px;font-weight:650;}
.gm-fb-select-all:hover:not(:disabled){border-color:color-mix(in srgb,var(--gm-accent) 42%,var(--gm-line));color:var(--gm-accent-ink);}
.gm-fb-select-all:disabled,.gm-fb-collapse-all:disabled,.gm-fb-batch-actions .gm-btn:disabled{opacity:.45;cursor:default;}
.gm-fb-selected-count{margin-right:auto;color:var(--gm-muted);font-size:11px;}
.gm-fb-collapse-all{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--gm-secondary);font-size:10.5px;font-weight:650;white-space:nowrap;transition:background .16s ease,color .16s ease;}
.gm-fb-collapse-all:hover:not(:disabled){background:color-mix(in srgb,var(--gm-ink) 5%,transparent);color:var(--gm-ink);}
.gm-fb-collapse-icon{width:7px;height:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-135deg) translate(-1px,-1px);transition:transform .18s ease;}
.gm-fb-collapse-icon.is-expand{transform:rotate(45deg);}
.gm-fb-batch-actions{display:flex;align-items:center;gap:6px;}
.gm-fb-batch-actions .gm-btn{min-height:32px;padding:0 11px;font-size:11px;}
.gm-fb-confirm{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--gm-danger) 32%,var(--gm-line));border-radius:11px;background:var(--gm-danger-wash);}
.gm-fb-confirm>div:first-child{display:flex;flex-direction:column;gap:2px;}
.gm-fb-confirm strong{color:var(--gm-danger);font-size:12px;}
.gm-fb-confirm span{color:var(--gm-secondary);font-size:10.5px;}
.gm-fb-confirm>div:last-child{display:flex;gap:6px;flex:none;}
.gm-fb-confirm .gm-btn{min-height:32px;padding:0 10px;font-size:11px;}
.gm-fb-check{position:relative;display:grid;place-items:center;flex:none;width:18px;height:18px;cursor:pointer;}
.gm-fb-check input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;}
.gm-fb-check>span{width:16px;height:16px;border:1px solid var(--gm-line-strong);border-radius:5px;background:var(--gm-panel-strong);transition:background .14s ease,border-color .14s ease;}
.gm-fb-check input:checked+span{border-color:var(--gm-accent);background:var(--gm-accent);}
.gm-fb-check input:checked+span::after{content:"";display:block;width:8px;height:4px;margin:-1px 0 0 3px;border-left:1.5px solid var(--gm-on-accent);border-bottom:1.5px solid var(--gm-on-accent);transform:rotate(-45deg);}
.gm-fb-check input:focus-visible+span{outline:2px solid var(--gm-accent);outline-offset:2px;}
.gm-fb-check.is-readonly{display:inline-flex;width:auto;height:auto;padding:2px 5px;border:1px solid var(--gm-line);border-radius:5px;color:var(--gm-muted);font-size:9px;cursor:default;}
.gm-fb-date-groups{display:flex;flex-direction:column;gap:8px;min-width:0;}
.gm-fb-date-group{min-width:0;}
.gm-fb-date-toggle{display:flex;align-items:center;gap:11px;width:100%;min-height:48px;padding:8px 12px;border:1px solid var(--gm-line);border-radius:12px;background:color-mix(in srgb,var(--gm-panel) 72%,transparent);color:inherit;text-align:left;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease;}
.gm-fb-date-toggle:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);}
.gm-fb-date-toggle:active{transform:translateY(1px);}
.gm-fb-date-group.is-collapsed .gm-fb-date-toggle{background:color-mix(in srgb,var(--gm-panel) 58%,transparent);}
.gm-fb-date-chevron{flex:none;width:8px;height:8px;margin-inline:2px 1px;border-right:1.5px solid var(--gm-muted);border-bottom:1.5px solid var(--gm-muted);transform:rotate(45deg) translate(-1px,-1px);transition:transform .18s ease,border-color .18s ease;}
.gm-fb-date-group.is-collapsed .gm-fb-date-chevron{transform:rotate(-45deg);}
.gm-fb-date-toggle:hover .gm-fb-date-chevron{border-color:var(--gm-accent-ink);}
.gm-fb-date-copy{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.gm-fb-date-title{color:var(--gm-ink);font-size:12.5px;font-weight:710;letter-spacing:-.01em;line-height:1.35;}
.gm-fb-date-summary{overflow:hidden;color:var(--gm-muted);font-size:10px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-date-count{display:inline-flex;align-items:baseline;gap:3px;flex:none;color:var(--gm-secondary);font-size:12px;font-weight:720;font-variant-numeric:tabular-nums;}
.gm-fb-date-count small{color:var(--gm-muted);font-size:9.5px;font-weight:620;}
.gm-fb-date-body{padding-top:5px;animation:gm-fb-day-in .18s ease-out;}
@keyframes gm-fb-day-in{from{opacity:0;transform:translateY(-3px);}to{opacity:1;transform:none;}}
.gm-fb-timeline{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;}
.gm-fb-timeline-item{position:relative;display:grid;grid-template-columns:18px 14px minmax(0,1fr);align-items:start;gap:11px;min-width:0;padding:3px 0;}
.gm-fb-timeline-item:not(:last-child)::before{content:"";position:absolute;left:36px;top:20px;bottom:-12px;width:1px;background:var(--gm-line-strong);}
.gm-fb-timeline-item>.gm-fb-check{margin-top:15px;}
.gm-fb-event-mark{z-index:1;width:9px;height:9px;margin:18px auto 0;border:2px solid var(--gm-accent);border-radius:50%;background:var(--gm-paper);box-shadow:0 0 0 3px var(--gm-accent-wash);}
.gm-fb-timeline-item.is-report .gm-fb-event-mark{border-color:var(--gm-secondary);box-shadow:0 0 0 3px color-mix(in srgb,var(--gm-ink) 6%,transparent);}
.gm-fb-timeline-item.is-user .gm-fb-event-mark{border-color:var(--gm-muted);background:var(--gm-panel);box-shadow:none;}
.gm-fb-timeline-main{display:flex;flex-direction:column;gap:5px;min-width:0;padding:11px 13px 12px;border:0;border-radius:11px;background:transparent;color:inherit;text-align:left;transition:background .16s ease,box-shadow .16s ease,transform .12s ease;}
button.gm-fb-timeline-main{cursor:pointer;}
.gm-fb-timeline-main:hover{background:color-mix(in srgb,var(--gm-ink) 4%,transparent);}
button.gm-fb-timeline-main:active{transform:translateY(1px);}
.gm-fb-timeline-item.is-selected .gm-fb-timeline-main{background:var(--gm-accent-wash-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 24%,transparent);}
.gm-fb-timeline-item.is-archived .gm-fb-timeline-main{opacity:.72;}
.gm-fb-event-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;color:var(--gm-muted);font-size:10px;line-height:1.4;}
.gm-fb-event-meta time{font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-event-kind{font-weight:650;letter-spacing:.02em;}
.gm-fb-event-title{color:var(--gm-ink);font-size:14px;font-weight:680;letter-spacing:-.012em;line-height:1.45;overflow-wrap:anywhere;}
.gm-fb-event-summary{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;color:var(--gm-secondary);font-size:12px;line-height:1.62;overflow-wrap:anywhere;}
.gm-fb-event-summary.is-strong{color:var(--gm-ink);font-weight:560;}
.gm-fb-event-progress,.gm-fb-item-progress{display:flex;align-items:baseline;gap:7px;min-width:0;padding:6px 9px;border-left:2px solid color-mix(in srgb,var(--gm-accent) 55%,var(--gm-line));border-radius:0 7px 7px 0;background:var(--gm-accent-wash);color:var(--gm-secondary);font-size:11px;line-height:1.55;text-align:left;}
.gm-fb-event-progress b,.gm-fb-item-progress b{flex:none;color:var(--gm-accent-ink);font-size:9.5px;font-weight:700;letter-spacing:.04em;}
.gm-fb-event-progress.is-fixed,.gm-fb-item-progress.is-fixed{border-left-color:color-mix(in srgb,var(--gm-ok) 62%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 8%,transparent);}
.gm-fb-event-progress.is-fixed b,.gm-fb-item-progress.is-fixed b{color:var(--gm-ok);}
.gm-fb-event-progress.is-blocked,.gm-fb-item-progress.is-blocked{border-left-color:color-mix(in srgb,var(--gm-danger) 55%,var(--gm-line));background:var(--gm-danger-wash);}
.gm-fb-event-progress.is-blocked b,.gm-fb-item-progress.is-blocked b{color:var(--gm-danger);}
.gm-fb-event-progress.is-wontfix,.gm-fb-item-progress.is-wontfix{border-left-color:var(--gm-line-strong);background:color-mix(in srgb,var(--gm-ink) 5%,transparent);}
.gm-fb-event-progress.is-wontfix b,.gm-fb-item-progress.is-wontfix b{color:var(--gm-secondary);}
.gm-fb-event-progress{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-item-progress{width:fit-content;max-width:100%;overflow:hidden;white-space:nowrap;}
.gm-fb-event-foot{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin-top:2px;color:var(--gm-muted);font-size:10px;line-height:1.5;}
.gm-fb-archived{padding:1px 5px;border:1px solid var(--gm-line-strong);border-radius:5px;color:var(--gm-muted);font-size:9px;font-weight:650;}
.gm-fb-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-fb-date-body>.gm-fb-list{border-top:0;}
.gm-fb-item{display:grid;grid-template-columns:18px minmax(0,1fr);align-items:start;gap:11px;min-width:0;padding:13px 10px;border-bottom:1px solid var(--gm-line);background:transparent;transition:background .15s ease;}
.gm-fb-list .gm-fb-item:last-child{border-bottom:0;}
.gm-fb-item:hover{background:color-mix(in srgb,var(--gm-ink) 3.5%,transparent);}
.gm-fb-item.is-selected{background:var(--gm-accent-wash-strong);}
.gm-fb-item.is-archived .gm-fb-row-main{opacity:.72;}
.gm-fb-item>.gm-fb-check{margin-top:2px;}
.gm-fb-row-main{display:flex;flex-direction:column;gap:4px;min-width:0;padding:0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;}
.gm-fb-item-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}
.gm-fb-item-title{color:var(--gm-ink);font-size:13px;font-weight:650;line-height:1.5;overflow-wrap:anywhere;}
.gm-fb-item-meta{color:var(--gm-muted);font-size:10px;line-height:1.55;overflow-wrap:anywhere;}
.gm-fb-item-detail{overflow:hidden;color:var(--gm-secondary);font-size:11.5px;line-height:1.6;text-overflow:ellipsis;white-space:nowrap;}
.gm-fb-badge{flex:none;padding:2px 6px;border:1px solid var(--gm-line);border-radius:6px;color:var(--gm-secondary);font-size:9.5px;font-weight:650;white-space:nowrap;}
.gm-fb-badge.is-new,.gm-fb-badge.is-triaging,.gm-fb-badge.is-ask{border-color:color-mix(in srgb,var(--gm-accent) 34%,var(--gm-line));background:var(--gm-accent-wash);color:var(--gm-accent-ink);}
.gm-fb-badge.is-triaging{background:color-mix(in srgb,var(--gm-accent) 5%,transparent);}
.gm-fb-badge.is-fixed{border-color:color-mix(in srgb,var(--gm-ok) 28%,var(--gm-line));background:color-mix(in srgb,var(--gm-ok) 8%,transparent);color:var(--gm-ok);}
.gm-fb-badge.is-blocked{border-color:color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));background:var(--gm-danger-wash);color:var(--gm-danger);}
.gm-fb-badge.is-wontfix{border-color:var(--gm-line);background:color-mix(in srgb,var(--gm-ink) 4%,transparent);color:var(--gm-muted);}
.gm-fb-empty{margin:0;padding:18px 2px;color:var(--gm-muted);font-size:11.5px;line-height:1.62;}
.gm-fb-empty-state{display:flex;align-items:flex-start;gap:12px;padding:22px 20px;border:1px dashed var(--gm-line-strong);border-radius:14px;background:color-mix(in srgb,var(--gm-panel) 60%,transparent);}
.gm-fb-empty-mark{flex:none;width:28px;height:28px;margin-top:1px;border:1px solid var(--gm-line-strong);border-radius:9px;background:linear-gradient(145deg,var(--gm-panel-strong),var(--gm-panel));position:relative;}
.gm-fb-empty-mark::before,.gm-fb-empty-mark::after{content:"";position:absolute;left:7px;right:7px;height:1px;background:var(--gm-line-strong);}
.gm-fb-empty-mark::before{top:10px;}
.gm-fb-empty-mark::after{top:16px;right:11px;}
.gm-fb-empty-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto;}
.gm-fb-empty-copy strong{color:var(--gm-ink);font-size:12.5px;font-weight:690;line-height:1.45;}
.gm-fb-empty-copy span{max-width:56ch;color:var(--gm-muted);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-fb-empty-state>.gm-btn{flex:none;min-height:32px;padding:0 11px;font-size:11px;}
.gm-fb-report-manage-list{list-style:none;display:flex;flex-direction:column;gap:0;margin:0;padding:0;border-top:1px solid var(--gm-line);}
.gm-fb-date-body>.gm-fb-report-manage-list{border-top:0;}
.gm-fb-report-row{display:grid;grid-template-columns:18px minmax(0,1fr);align-items:center;gap:11px;padding:12px 10px;border-bottom:1px solid var(--gm-line);transition:background .15s ease;}
.gm-fb-report-row:last-child{border-bottom:0;}
.gm-fb-report-row:hover{background:color-mix(in srgb,var(--gm-ink) 3.5%,transparent);}
.gm-fb-report-row.is-selected{background:var(--gm-accent-wash-strong);}
.gm-fb-report-row.is-archived .gm-fb-report-main{opacity:.72;}
.gm-fb-report-main{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:2px 0;border:0;background:transparent;color:inherit;text-align:left;cursor:pointer;}
.gm-fb-report-main>span:first-child{display:flex;flex-direction:column;gap:3px;}
.gm-fb-report-main strong{color:var(--gm-ink);font-size:13px;font-weight:650;}
.gm-fb-report-main small,.gm-fb-report-main>span:last-child{color:var(--gm-muted);font-size:10px;}
.gm-fb-report-main:hover>span:last-child{color:var(--gm-accent-ink);}

.gm-fb-detail h2{margin:0;color:var(--gm-ink);font-size:24px;font-weight:720;letter-spacing:-.035em;line-height:1.28;overflow-wrap:anywhere;text-wrap:balance;}
.gm-fb-detail-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px;color:var(--gm-muted);font-size:10px;}
.gm-fb-detail-head time{margin-left:auto;font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-detail-section{display:flex;flex-direction:column;gap:7px;padding:15px 16px;border:1px solid var(--gm-line);border-radius:12px;background:var(--gm-paper);}
.gm-fb-detail-section h3{margin:0;color:var(--gm-muted);font-size:10px;font-weight:700;letter-spacing:.08em;}
.gm-fb-detail-section p{margin:0;color:var(--gm-secondary);font-size:12.5px;line-height:1.78;white-space:pre-wrap;overflow-wrap:anywhere;}
.gm-fb-detail-section p strong{color:var(--gm-ink);font-weight:680;}
.gm-fb-detail-section.is-resolution{border-left:2px solid color-mix(in srgb,var(--gm-accent) 58%,var(--gm-line));}
.gm-fb-answer-form{display:flex;flex-direction:column;gap:14px;padding:16px;border:1px solid color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));border-radius:14px;background:linear-gradient(155deg,var(--gm-accent-wash),color-mix(in srgb,var(--gm-paper) 86%,var(--gm-panel)));}
.gm-fb-answer-head{display:flex;flex-direction:column;gap:4px;}
.gm-fb-answer-head>span{color:var(--gm-accent-ink);font-size:9.5px;font-weight:720;letter-spacing:.09em;}
.gm-fb-answer-head h3{margin:0;color:var(--gm-ink);font-size:15px;font-weight:720;letter-spacing:-.015em;line-height:1.35;}
.gm-fb-answer-head p{margin:0;color:var(--gm-secondary);font-size:11px;line-height:1.65;text-wrap:pretty;}
.gm-fb-answer-options{display:flex;flex-direction:column;gap:6px;min-width:0;margin:0;padding:0;border:0;}
.gm-fb-answer-options legend{margin-bottom:6px;padding:0;color:var(--gm-muted);font-size:9.5px;font-weight:700;letter-spacing:.06em;}
.gm-fb-answer-option{display:flex;align-items:flex-start;gap:9px;min-width:0;padding:9px 10px;border:1px solid var(--gm-line);border-radius:10px;background:color-mix(in srgb,var(--gm-panel-strong) 58%,transparent);cursor:pointer;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease;}
.gm-fb-answer-option:hover{border-color:var(--gm-line-strong);background:var(--gm-panel-strong);}
.gm-fb-answer-option.is-on{border-color:color-mix(in srgb,var(--gm-accent) 42%,var(--gm-line));background:var(--gm-panel-strong);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gm-accent) 9%,transparent);}
.gm-fb-answer-option input{flex:none;width:15px;height:15px;margin:2px 0 0;accent-color:var(--gm-accent);cursor:pointer;}
.gm-fb-answer-option>span{display:flex;flex-direction:column;gap:2px;min-width:0;}
.gm-fb-answer-option strong{color:var(--gm-ink);font-size:11.5px;font-weight:680;line-height:1.45;}
.gm-fb-answer-option small{color:var(--gm-muted);font-size:10px;line-height:1.5;}
.gm-fb-answer-field{display:flex;flex-direction:column;gap:6px;color:var(--gm-secondary);font-size:10.5px;font-weight:650;}
.gm-fb-answer-field textarea{width:100%;min-height:94px;resize:vertical;padding:10px 11px;border:1px solid var(--gm-line-strong);border-radius:10px;background:var(--gm-panel-strong);color:var(--gm-ink);font-size:11.5px;font-weight:500;line-height:1.65;}
.gm-fb-answer-field textarea::placeholder{color:var(--gm-faint);}
.gm-fb-answer-field textarea[aria-invalid="true"]{border-color:color-mix(in srgb,var(--gm-danger) 48%,var(--gm-line-strong));}
.gm-fb-answer-field small{align-self:flex-end;color:var(--gm-muted);font-size:9.5px;font-weight:520;font-variant-numeric:tabular-nums;}
.gm-fb-answer-error{margin:0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--gm-danger) 28%,var(--gm-line));border-radius:9px;background:var(--gm-danger-wash);color:var(--gm-danger);font-size:10.5px;line-height:1.55;}
.gm-fb-answer-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;}
.gm-fb-answer-actions .gm-btn{min-height:36px;padding:0 13px;font-size:11px;}
.gm-fb-answer-actions>small{flex:1 1 150px;color:var(--gm-muted);font-size:9.5px;line-height:1.5;}
.gm-fb-answer-saved{display:flex;flex-direction:column;gap:6px;padding:14px 15px;border:1px solid color-mix(in srgb,var(--gm-ok) 26%,var(--gm-line));border-radius:13px;background:color-mix(in srgb,var(--gm-ok) 6%,var(--gm-paper));}
.gm-fb-answer-saved-head{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--gm-muted);font-size:9.5px;font-weight:700;letter-spacing:.06em;}
.gm-fb-answer-saved-head time{font-family:var(--gm-mono);font-weight:500;letter-spacing:0;}
.gm-fb-answer-saved>strong{color:var(--gm-ink);font-size:11.5px;font-weight:690;}
.gm-fb-answer-saved>p{margin:0;color:var(--gm-secondary);font-size:11.5px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;}
.gm-fb-answer-saved>small{padding-top:2px;color:var(--gm-ok);font-size:10px;font-weight:620;line-height:1.5;}
.gm-fb-detail-facts{display:flex;flex-direction:column;margin:0;border-top:1px solid var(--gm-line);}
.gm-fb-detail-facts>div{display:grid;grid-template-columns:72px minmax(0,1fr);gap:10px;padding:9px 1px;border-bottom:1px solid var(--gm-line);font-size:10.5px;line-height:1.55;}
.gm-fb-detail-facts dt{color:var(--gm-muted);}
.gm-fb-detail-facts dd{margin:0;color:var(--gm-secondary);overflow-wrap:anywhere;}
.gm-fb-detail-facts code{font-family:var(--gm-mono);font-size:9.5px;}
.gm-fb-report-doc{padding:19px 20px 22px;border:1px solid var(--gm-line);border-radius:14px;background:var(--gm-paper);color:var(--gm-secondary);font-size:13px;line-height:1.82;}
.gm-fb-report-doc :is(h3,h4,h5){color:var(--gm-ink);}
.gm-fb-report-doc h3:first-child{margin-top:0;}

.gm-preview-panel{gap:14px;}
.gm-preview-panel .gm-fields{grid-template-columns:1fr;}
.gm-preview-run{align-self:flex-start;}
.gm-preview-visible{margin:2px 0 0;font-size:10.5px;line-height:1.6;}
.gm-pre{white-space:pre-wrap;overflow-wrap:anywhere;}

@container gaea-memory (max-width:1080px){
  .gm-workspace,.gm-root.has-inspector .gm-workspace{grid-template-columns:200px minmax(0,1fr);}
  .gm-loading{grid-template-columns:200px minmax(0,1fr);}
  .gm-inspector{display:none;}
  .gm-root.has-inspector .gm-inspector{position:absolute;z-index:30;inset:0 0 0 auto;display:flex;width:min(460px,88%);border-left:1px solid var(--gm-line-strong);box-shadow:-20px 0 60px color-mix(in srgb,var(--gm-ink) 18%,transparent);animation:gm-inspector-in .2s ease-out;}
  .gm-root.has-inspector .gm-inspector-close{align-self:flex-end;margin:-8px -6px -5px 0;}
  .gm-root.has-inspector .gm-inspector-scrim{position:absolute;z-index:25;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:color-mix(in srgb,var(--gm-ink) 22%,transparent);backdrop-filter:blur(1.5px);}
}

@container gaea-memory (max-width:760px){
  .gm-head{align-items:flex-start;min-height:0;gap:12px;padding:12px 14px 11px;}
  .gm-mark{width:36px;height:36px;}
  .gm-id-text h1{font-size:22px;}
  .gm-id-text p{margin-top:3px;font-size:10.5px;line-height:1.5;}
  .gm-revision{display:none;}
  .gm-workspace,.gm-root.has-inspector .gm-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);}
  .gm-rail{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px 12px;overflow:visible;padding:10px 12px;border-right:0;border-bottom:1px solid var(--gm-line);}
  .gm-rail-overview{display:flex;align-items:center;gap:8px;flex:0 0 auto;}
  .gm-rail-overview .gm-rail-eyebrow,.gm-rail-total span{display:none;}
  .gm-rail-total{gap:0;margin:0;}
  .gm-rail-total strong{font-size:25px;}
  .gm-rail-filters{flex:1 1 auto;}
  .gm-rail-filters .gm-rail-eyebrow{display:none;}
  .gm-filter-list{flex-direction:row;flex-wrap:wrap;gap:6px;}
  .gm-filter{width:auto;min-height:36px;padding:0 11px;border:1px solid var(--gm-line);border-radius:9px;background:var(--gm-panel);font-size:12px;}
  .gm-filter.is-active{border-color:color-mix(in srgb,var(--gm-accent) 30%,var(--gm-line));}
  .gm-rail-status{padding-top:0;border-top:0;}
  .gm-rail-tools{display:flex;flex:1 0 100%;gap:6px;margin:0;padding-top:0;border-top:0;overflow-x:auto;}
  .gm-rail-tools>.gm-rail-eyebrow{display:none;}
  .gm-tool-link{flex:none;width:auto;min-height:36px;padding:0 10px;border:1px solid var(--gm-line);background:var(--gm-panel);}
  .gm-tool-link>span{display:block;}
  .gm-tool-link small{display:none;}
  .gm-tool-link strong{font-size:11px;}
  .gm-tool-link em{font-size:9.5px;}
  .gm-rail-foot{display:none;}
  .gm-main-head{padding:11px 14px;}
  .gm-main-scroll{padding:19px 14px 44px;}
  .gm-content-note{display:none;}
  .gm-root.has-inspector .gm-inspector{width:min(460px,92%);}
  .gm-fb-main-scroll{padding-top:20px;}
  .gm-fb-toolbar{flex-wrap:wrap;}
  .gm-fb-selected-count{flex:1 1 140px;}
  .gm-fb-confirm{align-items:flex-start;flex-direction:column;}
  .gm-fb-date-summary{max-width:48ch;}
  .gm-fb-timeline-item{grid-template-columns:18px 12px minmax(0,1fr);gap:9px;}
  .gm-fb-timeline-item:not(:last-child)::before{left:33px;}
}

@container gaea-memory (max-width:540px){
  .gm-head{padding:11px 12px;}
  .gm-identity{gap:9px;}
  .gm-mark{width:34px;height:34px;}
  .gm-title-line{gap:7px;}
  .gm-id-text h1{font-size:21px;}
  .gm-seal{padding:1px 5px;font-size:9.5px;}
  .gm-id-text p{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;}
  .gm-head-actions{gap:6px;}
  .gm-head-actions .is-primary{min-height:36px;padding:0 10px;}
  .gm-rail{padding:9px 11px;}
  .gm-rail-total strong{font-size:21px;}
  .gm-main-head{padding:10px 11px;}
  .gm-main-scroll{padding:16px 11px 38px;}
  .gm-section-title{font-size:18px;}
  .gm-dimension-filter{align-items:stretch;flex-direction:column;margin-top:-6px;}
  .gm-dimension-filter label{align-items:stretch;flex-direction:column;gap:5px;}
  .gm-dimension-filter select{width:100%;min-width:0;min-height:38px;}
  .gm-dimension-filter .gm-btn{align-self:flex-start;}
  .gm-card{padding:12px 11px 11px 15px;}
  .gm-hit{grid-template-columns:minmax(0,1fr);gap:5px;}
  .gm-score{justify-self:end;min-width:0;padding:3px 7px;}
  .gm-empty,.gm-no-results,.gm-filter-empty{flex-wrap:wrap;padding:18px;}
  .gm-empty>.gm-btn,.gm-filter-empty>.gm-btn{margin-left:0;}
  .gm-fields,.gm-detail-actions{grid-template-columns:1fr;}
  .gm-root.has-inspector .gm-inspector{width:100%;padding:16px 14px 28px;box-shadow:none;}
  .gm-root.has-inspector .gm-inspector-scrim{display:none;}
  .gm-inspector-top{padding-left:16px;}
  .gm-inspector>.gm-detail,.gm-inspector>.gm-composer,.gm-inspector>.gm-utility,.gm-inspector>.gm-detail-loading{margin:18px 15px 0;}
  .gm-detail-head h2,.gm-panel-head h2,.gm-utility-intro h2{font-size:22px;}
  .gm-detail-body-wrap{padding:18px 17px 20px;}
  .gm-status-facts{grid-template-columns:1fr;}
  .gm-status-facts>div{flex-direction:row;align-items:center;justify-content:space-between;padding:10px 0;border-left:0!important;}
  .gm-status-facts>div+div{border-top:1px solid var(--gm-line);}
  .gm-fb-heading h2{font-size:21px;}
  .gm-fb-overview-top{align-items:flex-start;}
  .gm-fb-view-tabs{width:100%;}
  .gm-fb-view-tabs button{flex:1;justify-content:center;padding:0 8px;}
  .gm-fb-result-panel{padding:11px 11px 10px;}
  .gm-fb-filters{flex-wrap:nowrap;overflow-x:auto;margin-inline:-3px;padding:2px 3px 5px;scroll-snap-type:x proximity;scrollbar-width:none;}
  .gm-fb-filters::-webkit-scrollbar{display:none;}
  .gm-fb-chip{flex:none;min-height:34px;scroll-snap-align:start;}
  .gm-fb-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 8px;padding:8px;}
  .gm-fb-select-all{grid-column:1;grid-row:1;justify-self:start;}
  .gm-fb-collapse-all{grid-column:2;grid-row:1;justify-self:end;}
  .gm-fb-selected-count{grid-column:1/-1;grid-row:2;min-width:0;flex:none;}
  .gm-fb-batch-actions{grid-column:1/-1;grid-row:3;justify-content:stretch;}
  .gm-fb-batch-actions .gm-btn{flex:1;}
  .gm-fb-confirm>div:last-child{width:100%;}
  .gm-fb-confirm>div:last-child .gm-btn{flex:1;}
  .gm-fb-date-toggle{gap:9px;padding:9px 10px;}
  .gm-fb-date-summary{max-width:34ch;}
  .gm-fb-empty-state{flex-wrap:wrap;padding:18px 16px;}
  .gm-fb-empty-state>.gm-btn{margin-left:40px;}
  .gm-fb-report-doc{padding:16px 16px 18px;}
  .gm-fb-detail h2{font-size:22px;}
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
