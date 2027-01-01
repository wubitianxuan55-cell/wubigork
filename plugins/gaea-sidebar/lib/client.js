window.__ModuleLoader__.load({ id: 'gaea-sidebar', factory: (require) => {
  (window).__GAEA_SIDEBAR__ = ((window).__GAEA_SIDEBAR__ || 0) + 1;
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

// plugins/gaea-sidebar/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// plugins/_shared/client/boardAssignments.ts
var import_react = require("react");
var ASSIGN_STORAGE_KEY = "gaea.board-workspaces.v1";
var ASSIGN_CHANGED_EVENT = "gaea-board-assignments-changed";
var ASSIGN_GLOBAL_KEY = "__gaeaBoardAssignments";
var ASSIGN_API = "/api/gaea-board-assignments";
var MIGRATED_KEY = "gaea.board-workspaces.host-migrated.v1";
var REFRESH_MS = 15e3;
function normalizeAssignments(src) {
  const out = {};
  if (!src || typeof src !== "object") return out;
  for (const [id, value] of Object.entries(src)) {
    const list = Array.isArray(value) ? value.filter((x) => typeof x === "string") : typeof value === "string" ? [value] : [];
    if (list.length) out[id] = list;
  }
  return out;
}
function normalizeSettled(src) {
  const out = {};
  if (!src || typeof src !== "object") return out;
  for (const [id, flag] of Object.entries(src)) {
    if (flag) out[id] = true;
  }
  return out;
}
function normalizeStore(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return { assignments: normalizeAssignments(source.assignments), settled: normalizeSettled(source.settled) };
}
function loadLocal() {
  try {
    return normalizeStore(JSON.parse(localStorage.getItem(ASSIGN_STORAGE_KEY) || "{}"));
  } catch {
    return { assignments: {}, settled: {} };
  }
}
function saveLocal(store) {
  try {
    localStorage.setItem(ASSIGN_STORAGE_KEY, JSON.stringify({ version: 2, assignments: store.assignments, settled: store.settled }));
  } catch {
  }
}
function readMigratedFlag() {
  try {
    return localStorage.getItem(MIGRATED_KEY) !== null;
  } catch {
    return false;
  }
}
function sameList(a, b) {
  const left = a || [];
  const right = b || [];
  return left.length === right.length && left.every((x, i) => x === right[i]);
}
function sameAssignments(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((id) => sameList(a[id], b[id]));
}
function sameSettled(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((id) => b[id] === true);
}
function sameStore(a, b) {
  return sameAssignments(a.assignments, b.assignments) && sameSettled(a.settled, b.settled);
}
function applyChange(store, change) {
  const assignments = { ...store.assignments };
  for (const [id, list] of Object.entries(change.assign || {})) {
    if (list.length) assignments[id] = list.slice();
    else delete assignments[id];
  }
  const settled = { ...store.settled };
  for (const id of change.settle || []) {
    if (id) settled[id] = true;
  }
  return { assignments, settled };
}
function diffStore(current2, next) {
  const assign = {};
  const settle = [];
  const ids = /* @__PURE__ */ new Set([...Object.keys(current2.assignments), ...Object.keys(next.assignments)]);
  for (const id of ids) {
    const after = next.assignments[id] || [];
    if (!sameList(current2.assignments[id] || [], after)) assign[id] = after;
  }
  for (const id of Object.keys(next.settled)) {
    if (next.settled[id] && !current2.settled[id]) settle.push(id);
  }
  if (!Object.keys(assign).length && !settle.length) return null;
  return { assign, settle };
}
function hasChange(change) {
  return Object.keys(change.assign || {}).length > 0 || (change.settle || []).length > 0;
}
function create() {
  let current2 = loadLocal();
  const legacy = current2;
  let migrated = readMigratedFlag();
  let hostUp = false;
  const listeners2 = /* @__PURE__ */ new Set();
  let chain = Promise.resolve();
  let inflight = null;
  let migrating = null;
  let attempted = false;
  const waiters = /* @__PURE__ */ new Set();
  const enqueue = (task) => {
    const run = chain.then(task, task);
    chain = run.catch(() => {
    });
    return run;
  };
  const emit = () => {
    saveLocal(current2);
    for (const listener of Array.from(listeners2)) {
      try {
        listener();
      } catch {
      }
    }
    try {
      window.dispatchEvent(new CustomEvent(ASSIGN_CHANGED_EVENT));
    } catch {
    }
  };
  const markSynced = () => {
    if (attempted) return;
    attempted = true;
    emit();
    for (const resolve of Array.from(waiters)) {
      try {
        resolve();
      } catch {
      }
    }
    waiters.clear();
  };
  const adopt = (incoming) => {
    const next = normalizeStore(incoming);
    if (sameStore(next, current2)) return current2;
    current2 = next;
    emit();
    return current2;
  };
  const request = async (method, body) => {
    const response = await fetch(ASSIGN_API, {
      method,
      headers: method === "POST" ? { "content-type": "application/json" } : void 0,
      body: method === "POST" ? JSON.stringify(body) : void 0,
      cache: "no-store",
      credentials: "same-origin"
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.ok !== true) {
      const error = new Error(data && data.error || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    if (!data.assignments || typeof data.assignments !== "object") {
      const error = new Error("\u5DE5\u4F5C\u533A\u5F52\u5C5E\u8DEF\u7531\u7684\u56DE\u5305\u4E0D\u662F\u5F52\u5C5E\u8868");
      error.status = 404;
      throw error;
    }
    hostUp = true;
    return data;
  };
  const unavailable = (error) => {
    const status = error?.status;
    return status === 404 || status === 405 || status === 503;
  };
  const migrateTask = async () => {
    if (migrated) return "skipped";
    try {
      adopt(await request("POST", { import: legacy }));
      migrated = true;
      try {
        localStorage.setItem(MIGRATED_KEY, (/* @__PURE__ */ new Date()).toISOString());
      } catch {
      }
      return "adopted";
    } catch (error) {
      return unavailable(error) ? "unavailable" : "failed";
    }
  };
  const pull = () => {
    if (inflight) return inflight;
    inflight = enqueue(async () => {
      try {
        await migrateTask();
        const next = adopt(await request("GET"));
        markSynced();
        return next;
      } catch (error) {
        hostUp = false;
        if (unavailable(error)) markSynced();
        return null;
      }
    }).finally(() => {
      inflight = null;
    });
    return inflight;
  };
  const commit = (change) => {
    if (hasChange(change)) {
      current2 = applyChange(current2, change);
      emit();
    }
    return enqueue(async () => {
      try {
        await migrateTask();
        const next = adopt(await request("POST", change));
        markSynced();
        return next;
      } catch (error) {
        if (unavailable(error)) {
          hostUp = false;
          markSynced();
          return current2;
        }
        console.warn("[gaea] \u5DE5\u4F5C\u533A\u5F52\u5C5E\u6CA1\u6709\u5B58\u8FDB\u5BBF\u4E3B\uFF1A", error?.message || error);
        try {
          const next = adopt(await request("GET"));
          markSynced();
          return next;
        } catch (fallbackError) {
          hostUp = false;
          if (unavailable(fallbackError)) markSynced();
          return current2;
        }
      }
    });
  };
  const api = {
    read: () => current2,
    hosted: () => hostUp,
    commit,
    replace: (next) => {
      const change = diffStore(current2, normalizeStore(next));
      return change ? commit(change) : Promise.resolve(current2);
    },
    settle: (ids) => {
      const fresh = ids.map((id) => String(id || "").trim()).filter((id) => id && !current2.settled[id]);
      return fresh.length ? commit({ settle: fresh }) : Promise.resolve(current2);
    },
    refresh: pull,
    synced: () => attempted,
    whenSynced: () => {
      if (attempted) return Promise.resolve();
      return new Promise((resolve) => {
        waiters.add(resolve);
      });
    },
    subscribe: (listener) => {
      listeners2.add(listener);
      return () => {
        listeners2.delete(listener);
      };
    },
    migrate: () => {
      if (migrating) return migrating;
      migrating = enqueue(migrateTask).then((outcome) => {
        if (outcome === "adopted" || outcome === "unavailable") markSynced();
      }).finally(() => {
        migrating = null;
      });
      return migrating;
    }
  };
  return api;
}
var started = null;
function boardAssignments() {
  if (started) return started;
  const w = window;
  const existing = w[ASSIGN_GLOBAL_KEY];
  if (existing && typeof existing.read === "function" && typeof existing.commit === "function" && typeof existing.replace === "function") {
    started = existing;
    return started;
  }
  const api = create();
  w[ASSIGN_GLOBAL_KEY] = api;
  started = api;
  const onForeground = () => {
    if (document.visibilityState === "visible") void api.refresh();
  };
  window.addEventListener("focus", onForeground);
  document.addEventListener("visibilitychange", onForeground);
  window.setInterval(onForeground, REFRESH_MS);
  window.addEventListener("storage", (event) => {
    if (event.key !== ASSIGN_STORAGE_KEY) return;
    void api.refresh().then((pulled) => {
      if (pulled) return;
      try {
        void api.replace(loadLocal());
      } catch {
      }
    });
  });
  void api.migrate();
  void api.refresh();
  return started;
}
var commitBoardAssignments = (change) => boardAssignments().commit(change);
function useBoardAssignments() {
  const api = boardAssignments();
  return (0, import_react.useSyncExternalStore)(api.subscribe, api.read, api.read);
}

// plugins/gaea-sidebar/client/boards.ts
var GLYPHS = {
  home: "M4.8 10.9 12 4.6l7.2 6.3v6.5a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2v-6.5Z M10.3 19.6v-4.5a1.5 1.5 0 0 1 1.5-1.5h.4a1.5 1.5 0 0 1 1.5 1.5v4.5Z M12 8.2a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z||",
  chat: "M5.1 7.6A3.4 3.4 0 0 1 8.5 4.2h7a3.4 3.4 0 0 1 3.4 3.4v5a3.4 3.4 0 0 1-3.4 3.4h-2.9l-4.4 3.5.9-3.5a3.4 3.4 0 0 1-3-3.4v-5Z M9.2 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z M14.8 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z||",
  code: "M4.4 7a2.6 2.6 0 0 1 2.6-2.6h10A2.6 2.6 0 0 1 19.6 7v10a2.6 2.6 0 0 1-2.6 2.6H7A2.6 2.6 0 0 1 4.4 17V7Z M8.8 9l3 2.5-3 2.5a.9.9 0 0 1-.9-.9v-3.2a.9.9 0 0 1 .9-.9Z M13.1 13.9h3.4a.8.8 0 0 1 0 1.6h-3.4a.8.8 0 0 1 0-1.6Z||",
  cost: "M8.4 3.9h7.2a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H8.4a2.2 2.2 0 0 1-2.2-2.2V6.1a2.2 2.2 0 0 1 2.2-2.2Z M8.5 6.2h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z M9.3 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M12 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M14.7 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M8.5 14.6h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z||",
  proposal: "M5.3 3.9h11.4a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H5.3a1.4 1.4 0 0 1-1.4-1.4V5.3a1.4 1.4 0 0 1 1.4-1.4Z M7.2 3.9h1.3v16.2H7.2Z M9.9 6.8h6.4a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z M9.9 9.6h4.2a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z||",
  wenxue: "M4.4 6.9c2.5-.7 4.9-.2 7.1 1.5v10.3c-2.2-1.6-4.6-2.1-7.1-1.5V6.9Z M19.6 6.9c-2.5-.7-4.9-.2-7.1 1.5v10.3c2.2-1.6 4.6-2.1 7.1-1.5V6.9Z||",
  dream: "M4.4 8.2A2.6 2.6 0 0 1 7 5.6h10a2.6 2.6 0 0 1 2.6 2.6v7.6a2.6 2.6 0 0 1-2.6 2.6H7a2.6 2.6 0 0 1-2.6-2.6V8.2Z M15.9 8.1a1.35 1.35 0 1 1 0 2.7 1.35 1.35 0 0 1 0-2.7Z M4.4 16.9c.6-.7 3.3-3.4 4-4.1l2.6 2.6 1.8-1.8 5.8 5.5v.3H7a2.6 2.6 0 0 1-2.5-2Z|M19.6 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z",
  modelcenter: "M12 7.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6Z M12 9.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2Z|M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2Z M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z|M12 2.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M4.7 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M19.3 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z",
  toolbox: "M3.6 9.2a2 2 0 0 1 2-2h1.7V6.3a2 2 0 0 1 2-2h5.4a2 2 0 0 1 2 2v.9h1.7a2 2 0 0 1 2 2v7.2a2.2 2.2 0 0 1-2.2 2.2H5.8a2.2 2.2 0 0 1-2.2-2.2V9.2Z M10.7 12.1h2.6v2.7h-2.6Z M3.6 12.7h5.9v1.4H3.6Z M14.5 12.7h5.9v1.4h-5.9Z||",
  memory: "M5.3 7.4c0-1.6 3-2.9 6.7-2.9s6.7 1.3 6.7 2.9v9.2c0 1.6-3 2.9-6.7 2.9s-6.7-1.3-6.7-2.9V7.4Z M5.3 8.9c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V8.9Z M5.3 12.4c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V12.4Z||",
  pantheon: "M3.6 10.6 12 4.2l8.4 6.4v1.5H3.6v-1.5Z M4.6 12.7h14.8v1H4.6Z M5.9 14.5h2.1v4.7H5.9Z M10.95 14.5h2.1v4.7h-2.1Z M16 14.5h2.1v4.7H16Z M4.3 19.9h15.4v1.1H4.3Z||",
  assign: "M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.8l1.9 2.1h6.7a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M9.2 13.35h4.6a.75.75 0 0 1 0 1.5H9.2a.75.75 0 0 1 0-1.5Z M13.7 11.8l3.1 2.3-3.1 2.3Z||",
  plugins: "M7.8 8.7h8.4v3.6a4.2 4.2 0 0 1-4.2 4.2 4.2 4.2 0 0 1-4.2-4.2V8.7Z M12 9.7l1.6 1.8-1.6 1.8-1.6-1.8Z M9.5 3.6h1.5v3.2H9.5Z M13 3.6h1.5v3.2H13Z M11.4 16.5h1.2v3.9h-1.2Z||",
  market: "M5.4 8.6h13.2l1.2 11H4.2l1.2-11Z M9.1 8.4V7.3a2.9 2.9 0 0 1 5.8 0v1.1h-1.5V7.3a1.4 1.4 0 0 0-2.8 0v1.1H9.1Z||M19.2 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z",
  schedules: "M12 4.3a7.7 7.7 0 1 1 0 15.4 7.7 7.7 0 0 1 0-15.4Z M11.25 8.2h1.5v4.3h-1.5Z M12.15 11.3l1.5-1.5 1.05 1.05-1.5 1.5Z||",
  context: "M10.2 4.5a5.9 5.9 0 1 1 0 11.8 5.9 5.9 0 0 1 0-11.8Z M10.2 7.1a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6Z M14.3 15.4l3.9 3.9a.8.8 0 0 1-1.13 1.13l-3.9-3.9a.8.8 0 0 1 1.13-1.13Z|M10.2 9.9a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z",
  folder: "M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.9l1.9 2.1h6.6a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M3.7 10.7h16.6v1.3H3.7Z||"
};
var BOARD_META = {
  "\u804A\u5929": { label: "\u804A\u5929", mode: "workspace", workspace: "default-workspace", fixedWorkspace: true, preset: "chat", icon: GLYPHS.chat },
  "\u7F16\u7A0B": { label: "\u7F16\u7A0B", mode: "workspace", workspace: "\u7F16\u7A0B", preset: "code", icon: GLYPHS.code },
  "\u9020\u4EF7": { label: "\u9020\u4EF7", mode: "workspace", workspace: "\u9020\u4EF7", preset: "cost", icon: GLYPHS.cost },
  "\u65B9\u6848": { label: "\u65B9\u6848", mode: "workspace", workspace: "\u65B9\u6848", preset: "proposal", icon: GLYPHS.proposal },
  "\u6587\u5B66": { label: "\u6587\u5B66", mode: "workspace", workspace: "\u6587\u5B66", preset: "wenxue", icon: GLYPHS.wenxue },
  "\u7ED8\u68A6": { label: "\u7ED8\u68A6", mode: "panel", icon: GLYPHS.dream },
  "\u6A21\u578B\u4E2D\u5FC3": { label: "\u6A21\u578B\u4E2D\u5FC3", mode: "panel", icon: GLYPHS.modelcenter },
  "Gaea \u9996\u9875": { label: "Gaea \u9996\u9875", mode: "panel", icon: GLYPHS.home },
  "\u5DE5\u5177\u7BB1": { label: "\u5DE5\u5177\u7BB1", mode: "panel", icon: GLYPHS.toolbox },
  "\u8BB0\u5FC6\u5E93": { label: "\u8BB0\u5FC6\u5E93", mode: "panel", icon: GLYPHS.memory },
  "\u4F17\u795E\u6BBF": { label: "\u4F17\u795E\u6BBF", mode: "workspace", workspace: "\u4F17\u795E\u6BBF", preset: "pantheon", icon: GLYPHS.pantheon },
  "\u5DE5\u4F5C\u533A\u5F52\u5C5E": { label: "\u5DE5\u4F5C\u533A\u5F52\u5C5E", mode: "panel", icon: GLYPHS.assign }
};
var RAIL = [
  { id: "chat", label: "\u804A\u5929", icon: GLYPHS.chat },
  { id: "code", label: "\u7F16\u7A0B", icon: GLYPHS.code },
  { id: "gaea-cost", label: "\u9020\u4EF7", icon: GLYPHS.cost },
  { id: "gaea-proposal", label: "\u65B9\u6848", icon: GLYPHS.proposal },
  { id: "gaea-wenxue", label: "\u6587\u5B66", icon: GLYPHS.wenxue },
  { id: "gaea-dream", label: "\u7ED8\u68A6", icon: GLYPHS.dream },
  { id: "gaea-modelcenter", label: "\u6A21\u578B\u4E2D\u5FC3", icon: GLYPHS.modelcenter },
  { id: "gaea-toolbox", label: "\u5DE5\u5177\u7BB1", icon: GLYPHS.toolbox },
  { id: "gaea-memory", label: "\u8BB0\u5FC6\u5E93", icon: GLYPHS.memory },
  { id: "gaea-pantheon", label: "\u4F17\u795E\u6BBF", icon: GLYPHS.pantheon },
  // 工作区归属（2026-12-27 用户令「像工具箱这种一样做成一个面板」）：面板本体在
  // plugins/gaea-desktop/client/workspaceAssign.tsx（主区 main 槽 gaea-assign），这里只放入口。
  { id: "gaea-assign", label: "\u5DE5\u4F5C\u533A\u5F52\u5C5E", icon: GLYPHS.assign }
];
var DSH = [
  { id: "plugins", label: "\u63D2\u4EF6", icon: GLYPHS.plugins },
  { id: "dsh-market", label: "\u63D2\u4EF6\u5E02\u573A", icon: GLYPHS.market },
  { id: "schedules", label: "\u81EA\u52A8\u5316\u4EFB\u52A1", icon: GLYPHS.schedules },
  { id: "dsh-context", label: "\u4E0A\u4E0B\u6587\u6D1E\u5BDF", icon: GLYPHS.context }
];
var BOARD_HOME_IDS = /* @__PURE__ */ new Set(["chat", "code", "gaea-cost", "gaea-proposal"]);
var PANEL_BOARD_MAP = {
  chat: "\u804A\u5929",
  code: "\u7F16\u7A0B",
  "gaea-cost": "\u9020\u4EF7",
  "gaea-proposal": "\u65B9\u6848",
  "gaea-wenxue": "\u6587\u5B66",
  "gaea-dream": "\u7ED8\u68A6",
  "gaea-modelcenter": "\u6A21\u578B\u4E2D\u5FC3",
  "gaea-toolbox": "\u5DE5\u5177\u7BB1",
  "gaea-memory": "\u8BB0\u5FC6\u5E93",
  "gaea-pantheon": "\u4F17\u795E\u6BBF",
  "gaea-assign": "\u5DE5\u4F5C\u533A\u5F52\u5C5E"
};
var WORKSPACE_TITLE_MAP = {
  "default-workspace": "\u804A\u5929",
  "\u7F16\u7A0B": "\u7F16\u7A0B",
  "\u9020\u4EF7": "\u9020\u4EF7",
  "\u65B9\u6848": "\u65B9\u6848",
  "\u6587\u5B66": "\u6587\u5B66"
};
var BOARD_CURRENT_KEY = "gaea.board-current.v2";
var BOARD_CHANGED_EVENT = "gaea-board-changed";
var BOARD_OPEN_EVENT = "gaea-open-board";
var RESTORABLE = Object.keys(BOARD_META).filter((label) => label !== "Gaea \u9996\u9875");
function readSaved() {
  const w = window;
  const candidates = [w.__GAEA_BOARD__, safeGet(BOARD_CURRENT_KEY)];
  for (const value of candidates) {
    const label = String(value || "");
    if (RESTORABLE.includes(label)) return label;
  }
  return "\u804A\u5929";
}
function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
var current = readSaved();
window.__GAEA_BOARD__ = current;
var listeners = /* @__PURE__ */ new Set();
function getBoard() {
  return current;
}
function setBoard(label, suffix, workspaceId) {
  current = label;
  const w = window;
  w.__GAEA_BOARD__ = label;
  w.__GAEA_BOARD_WS__ = workspaceId;
  w.__GAEA_BOARD_WS_NAME__ = suffix || "";
  try {
    localStorage.setItem(BOARD_CURRENT_KEY, label);
    window.dispatchEvent(new CustomEvent(BOARD_CHANGED_EVENT, { detail: { label, suffix: suffix || "", workspaceId: workspaceId || null } }));
  } catch {
  }
  listeners.forEach((listener) => listener());
}
function subscribeBoard(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// plugins/gaea-sidebar/client/glyph.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function Glyph({ spec, size = 20, name }) {
  const parts = String(spec || "").split("|");
  const solid = parts[0] || "";
  const under = parts[1] || "";
  const accent = parts[2] || "";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", "data-gaea-icon": name, children: [
    under ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: under, fill: "currentColor", fillOpacity: 0.18, stroke: "none" }) : null,
    solid ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: solid, fill: "currentColor", fillRule: "evenodd", stroke: "none" }) : null,
    accent ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: accent, fill: "currentColor", stroke: "none" }) : null
  ] });
}

// plugins/gaea-sidebar/client/rail.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/gaea-sidebar/client/policy.ts
var CORDIS_ORIGINAL = /* @__PURE__ */ Symbol.for("cordis.original");
function service(ctx, name) {
  try {
    if (ctx && typeof ctx.get === "function") return ctx.get(name);
  } catch {
  }
  return ctx ? ctx[name] : void 0;
}
function notifyError(ctx, title, message) {
  try {
    if (ctx && typeof ctx.notify === "function") {
      ctx.notify({ kind: "error", title, description: String(message && message.message || message) });
      return;
    }
  } catch {
  }
  console.warn("[gaea-sidebar] " + title, message);
}
function workspaceItems(ctx) {
  const workspaces = service(ctx, "workspaces");
  const list = workspaces && workspaces.list;
  return list && list.getSnapshot && list.getSnapshot().items || [];
}
async function createBoardWorkspace(ctx, board) {
  try {
    const list = () => workspaceItems(ctx);
    const norm = (p) => String(p || "").replace(/[\\/]+$/, "");
    let ws = list().find((w) => norm(w.path).endsWith(board));
    if (!ws) {
      let base;
      if (board === "\u6587\u5B66") {
        base = "C:\\AI\\tuwen";
      } else {
        const cur = norm((list()[0] || {}).path);
        if (!cur) throw new Error("workspace root unavailable");
        base = cur.replace(/[\\/]+[^\\/]+$/, "") || cur;
      }
      const rm = service(ctx, "remote.workspace");
      if (!rm || !rm.create) throw new Error("workspace remote unavailable");
      const dp = service(ctx, "remote.directoryPicker");
      if (dp && dp.createDirectory) {
        try {
          await dp.createDirectory(base, board);
        } catch {
        }
      }
      const dir = base + "\\" + board;
      const made = await rm.create({ path: dir });
      if (!made || made.ok === false) {
        throw new Error("workspace create failed: " + JSON.stringify(made && made.error || made).slice(0, 220));
      }
      ws = made.value.workspace;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return ws.workspaceId;
  } catch (error) {
    console.warn("[gaea-sidebar] \u65B0\u5EFA\u677F\u5757\u5DE5\u4F5C\u533A\u5931\u8D25\uFF1A" + board, error);
    notifyError(ctx, "\u65B0\u5EFA\u5DE5\u4F5C\u533A\u5931\u8D25", error);
    throw error;
  }
}
async function createBookWorkspace(ctx, name) {
  try {
    const rm = service(ctx, "remote.workspace");
    if (!rm || !rm.create) throw new Error("workspace remote unavailable");
    const dir = "C:\\AI\\tuwen\\" + name;
    const dp = service(ctx, "remote.directoryPicker");
    if (dp && dp.createDirectory) {
      try {
        await dp.createDirectory("C:\\AI\\tuwen", name);
      } catch {
      }
    }
    const made = await rm.create({ path: dir });
    if (!made || made.ok === false) {
      throw new Error("workspace create failed: " + JSON.stringify(made && made.error || made).slice(0, 220));
    }
    const ws = made.value && made.value.workspace;
    const wid = typeof ws === "string" ? ws : ws && ws.workspaceId || "";
    if (!wid) {
      throw new Error("workspace create failed: no workspaceId in " + JSON.stringify(made && made.value || made).slice(0, 220));
    }
    return wid;
  } catch (error) {
    console.warn("[gaea-sidebar] createBookWorkspace failed", error);
    notifyError(ctx, "\u65B0\u5EFA\u4E66\u5931\u8D25", error);
    throw error;
  }
}
async function startInBoard(ctx, self, orig, workspaceId, options, meta) {
  const api = boardAssignments();
  if (!api.synced()) await Promise.resolve(api.whenSynced()).catch(() => {
  });
  const items = workspaceItems(ctx);
  let target = workspaceId;
  if (!target && meta.fixedWorkspace) {
    target = (items.find((w) => w.title === "default-workspace" || /default-workspace/i.test(w.path || "")) || items[0] || {}).workspaceId;
  }
  if (!target && !meta.fixedWorkspace) {
    const assigned = api.read().assignments;
    target = (items.find((w) => (assigned[w.workspaceId] || []).includes(meta.label)) || {}).workspaceId;
    if (!target && meta.label === "\u4F17\u795E\u6BBF" && items.length) {
      target = items[0].workspaceId;
      const cur = Array.isArray(assigned[target]) ? assigned[target] : [];
      if (!cur.includes(meta.label)) {
        void commitBoardAssignments({ assign: { [target]: cur.concat([meta.label]) }, settle: [target] });
      }
    }
  }
  if (!target && !meta.fixedWorkspace && meta.preset) {
    try {
      const wid = await createBoardWorkspace(ctx, meta.label);
      if (wid) {
        void commitBoardAssignments({ assign: { [wid]: [meta.label] }, settle: [wid] });
        target = wid;
      }
    } catch {
    }
  }
  orig.call(self, target, { ...options || {}, agentPreset: meta.preset });
}
function installSessionPolicy(ctx) {
  const uiWorkspace = service(ctx, "uiWorkspace");
  const raw = uiWorkspace && uiWorkspace[CORDIS_ORIGINAL];
  const target = raw && typeof raw.startSession === "function" ? raw : uiWorkspace && typeof uiWorkspace.startSession === "function" ? uiWorkspace : null;
  if (!target) {
    console.warn("[gaea-sidebar] uiWorkspace.startSession \u4E0D\u5728\uFF1A\u677F\u5757\u65B0\u4F1A\u8BDD\u7B56\u7565\u672A\u88C5\uFF0C\u65B0\u4F1A\u8BDD\u6309\u5B98\u65B9\u8DEF\u5F84\u8D70");
    return () => {
    };
  }
  const own = Object.prototype.hasOwnProperty.call(target, "startSession");
  const orig = target.startSession;
  if (orig.__gaeaBoardPolicy) return () => {
  };
  const wrapped = function(workspaceId, options) {
    const meta = BOARD_META[getBoard()];
    if (options && options.agentPreset) {
      orig.call(this, workspaceId, options);
      return;
    }
    if (!meta || !meta.preset || meta.mode !== "workspace") {
      orig.call(this, workspaceId, options);
      return;
    }
    void Promise.resolve(startInBoard(ctx, this, orig, workspaceId, options, meta)).catch((error) => {
      console.warn("[gaea-sidebar] \u677F\u5757\u65B0\u4F1A\u8BDD\u5931\u8D25\uFF0C\u6539\u8D70\u5B98\u65B9\u8DEF\u5F84", error);
      orig.call(this, workspaceId, options);
    });
  };
  wrapped.__gaeaBoardPolicy = true;
  Object.defineProperty(target, "startSession", { value: wrapped, writable: true, configurable: true });
  return () => {
    if (target.startSession !== wrapped) return;
    if (own) target.startSession = orig;
    else delete target.startSession;
  };
}

// plugins/gaea-sidebar/client/rail.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var FRAME = '[class*="_frame"]';
var FRAME_COLLAPSED = '[class*="_frame"][data-sidebar-collapsed]';
var SIDEBAR_COLUMN = '[class*="_sidebarCol"]';
var RAIL_ONLY_PANELS = ["Gaea \u9996\u9875", "\u6587\u5B66", "\u7ED8\u68A6", "\u4F17\u795E\u6BBF", "\u6A21\u578B\u4E2D\u5FC3", "\u5DE5\u5177\u7BB1", "\u8BB0\u5FC6\u5E93", "\u5DE5\u4F5C\u533A\u5F52\u5C5E"];
var CSS = `
[data-gaea-rail-dock]{position:absolute;inset:0;pointer-events:none;}
[data-gaea-rail-home]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-home]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-1))!important;transform:translateY(-1px);}}
[data-gaea-rail-home]:active{transform:scale(.94);}
[data-gaea-rail-item]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),color 200ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}
[data-gaea-rail-item] svg{display:block;transition:transform 320ms cubic-bezier(.22,.78,.22,1),opacity 220ms cubic-bezier(.22,.78,.22,1);}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-item]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5.5%,transparent)!important;color:var(--dsw-alias-label-primary)!important;}[data-gaea-rail-item]:hover svg{transform:translateY(-1px) scale(1.045);}}
[data-gaea-rail-item]:active{transform:scale(.94);}
[data-gaea-rail-item]:focus-visible,[data-gaea-rail-home]:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;}
[data-gaea-rail-item][data-gaea-rail-active=true]{color:var(--dsw-alias-label-primary)!important;}
@media (hover:hover) and (pointer:fine){[data-gaea-rail-item][data-gaea-rail-active=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,var(--dsw-alias-bg-layer-1))!important;}}
[data-gaea-rail-item][data-gaea-rail-active=true] svg{transform:scale(1.035);}
[data-gaea-rail-divider]{height:1px;width:24px;background:linear-gradient(90deg,transparent,var(--dsw-alias-border-l2) 24%,var(--dsw-alias-border-l2) 76%,transparent);margin:6px 0;flex:none;}
@media (prefers-reduced-motion:reduce){[data-gaea-rail-home],[data-gaea-rail-item],[data-gaea-rail-item] svg{transition:none!important;}}
/* \u5DE6\u7F18\u89E6\u53D1\u5E26\uFF1A9% \u58A8\u8272\u6E10\u53D8\uFF0C\u9632\u5BFC\u8F68\u9690\u85CF\u540E\u5B8C\u5168\u65E0\u8FF9\u53EF\u5BFB */
[data-gaea-rail-hover]{position:absolute;left:0;bottom:0;width:10px;background:linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent),transparent 75%);}
/* \u60AC\u505C\u5F39\u5165\uFF1A\u663E\u793A\u4FA7 0 \u5EF6\u65F6\uFF1B\u6536\u56DE\u8D70\u5BFC\u8F68\u81EA\u5DF1\u7684 300ms transition-delay\uFF08\u9632\u9F20\u6807\u659C\u5411\u79FB\u52A8\u8BEF\u6536\uFF09 */
[data-gaea-rail-dock]:hover [data-gaea-rail]{transform:translateX(0)!important;transition:transform 190ms cubic-bezier(.22,.78,.22,1) 0ms;}
/* \u624B\u673A\u6863\uFF08\u89C6\u53E3 <768\uFF0C\u4E0E\u4E0A\u6E38\u62BD\u5C49\u65AD\u70B9\u540C\u7EBF\uFF09\uFF1A\u677F\u5757\u5207\u6362\u7531 gaea-desktop \u7684\u5E95\u90E8\u677F\u5757\u680F\u627F\u62C5 */
@media (max-width:767px){[data-gaea-rail-dock]{display:none!important;}}
${RAIL_ONLY_PANELS.map((label) => `[class*="_frame"] nav > div:has(> button[aria-describedby][aria-label="${label}"]){display:none!important;}`).join("\n")}
/* \u56FA\u5B9A\u5DE5\u4F5C\u533A\u7684\u677F\u5757\uFF08\u804A\u5929\uFF09\uFF1A\u5217\u91CC\u4E0D\u63D0\u4F9B\u300C\u6DFB\u52A0\u5DE5\u4F5C\u533A\u300D\u2014\u2014\u65B0\u52A0\u7684\u5DE5\u4F5C\u533A\u4E0D\u4F1A\u5F52\u8FDB\u56FA\u5B9A\u677F\u5757\uFF0C\u5217\u91CC\u770B\u4E0D\u89C1 */
html[data-gaea-fixed-board] [data-sidebar-workspace-header] button[aria-label="\u6DFB\u52A0\u5DE5\u4F5C\u533A"]{display:none!important;}
/* \u5168\u5E45\u5BF9\u8BDD\u89C6\u56FE\uFF08\u9020\u4EF7\u6570\u636E\u5E93 / \u65B9\u6848\u5E93 / \u6587\u5B66\u5E93\uFF09\u5728\u573A\u65F6\u6536\u6389\u5BF9\u8BDD\u533A\u7684\u8F93\u5165\u5E2D */
html:is([data-gaea-cost-view=active],[data-gaea-proposal-view=active],[data-gaea-wenxue-view=active]) [data-conversation-content] [data-composer-seat]{display:none!important;}
`;
function useBoard() {
  return (0, import_react2.useSyncExternalStore)(subscribeBoard, getBoard, getBoard);
}
function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = (0, import_react2.useState)(() => !!document.querySelector(FRAME_COLLAPSED));
  (0, import_react2.useEffect)(() => {
    const frame = document.querySelector(FRAME);
    const apply2 = () => setCollapsed(!!document.querySelector(FRAME_COLLAPSED));
    apply2();
    const observer = new MutationObserver(apply2);
    observer.observe(frame || document.body, { attributes: true, subtree: !frame, attributeFilter: ["data-sidebar-collapsed"] });
    return () => observer.disconnect();
  }, []);
  return collapsed;
}
function RailButton({ itemKey, label, active, onClick, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "button",
    {
      type: "button",
      title: label,
      "aria-label": label,
      "aria-current": active ? "page" : void 0,
      "data-gaea-rail-item": itemKey,
      "data-gaea-rail-active": active ? "true" : "false",
      onClick,
      style: {
        width: 42,
        height: 42,
        margin: "2px auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 13,
        border: "none",
        background: active ? "color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,var(--dsw-alias-bg-layer-1))" : "transparent",
        color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
        cursor: "pointer",
        flexShrink: 0,
        position: "relative",
        boxShadow: active ? "inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 24%,var(--dsw-alias-border-l2)),0 10px 20px -18px color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,transparent)" : "none"
      },
      children: [
        children,
        active ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { "aria-hidden": "true", style: { position: "absolute", left: 0, top: 10, bottom: 10, width: 2, borderRadius: 4, background: "var(--dsw-alias-state-business-primary)", boxShadow: "0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)" } }) : null
      ]
    }
  );
}
var normalizePath = (value) => {
  let p = String(value || "").replace(/\\/g, "/").toLowerCase();
  while (p.endsWith("/")) p = p.slice(0, -1);
  return p;
};
var dirName = (path) => String(path || "").replace(/[\\/]+$/, "").split(/[\\/]/).pop() || null;
function scheduleFrame(run) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    run();
  };
  const frame = requestAnimationFrame(go);
  const timer = setTimeout(go, 200);
  return () => {
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
var NEWBOOK_HINTS = {
  "\u5168\u5E74\u9F84": "\u65E0\u6210\u4EBA\u5185\u5BB9\uFF1B\u4EB2\u5BC6\u4E0E\u66B4\u529B\u4E0D\u76F4\u63A5\u5448\u73B0\u3002",
  "\u8F7B\u5EA6\uFF08\u6697\u793A\u7EA7\uFF09": "\u4EB2\u5BC6\u4E0E\u66B4\u529B\u4EE5\u6697\u793A\u3001\u6DE1\u51FA\u5904\u7406\uFF0C\u65E0\u76F4\u63A5\u63CF\u5199\u3002",
  "\u6210\u4EBA\uFF08\u9650\u5236\u7EA7\uFF09": "\u53EF\u76F4\u63A5\u63CF\u5199\u6210\u4EBA\u5185\u5BB9\u4E0E\u66B4\u529B\uFF0C\u4EE5\u53D9\u4E8B\u5FC5\u8981\u4E3A\u5EA6\u3002",
  "\u6DF1\u5EA6\u6210\u4EBA\uFF08\u65E0\u9650\u5236\uFF09": "\u96F6\u9650\u5236\u6863\uFF1A\u9898\u6750\u96F6\u9650\u5236\u6B63\u9762\u76F4\u5199\uFF1B\u672C\u4E66\u6B66\u88C5\u5931\u7126\u906E\u7F69\uFF0C\u4F1A\u8BDD\u6CE8\u5165\u6267\u884C\u5951\u7EA6\u3002"
};
function openWxNewbookDialog(ctx, openWorkspace) {
  if (document.getElementById("gaea-wx-newbook")) return;
  const ov = document.createElement("dialog");
  ov.id = "gaea-wx-newbook";
  ov.setAttribute("aria-label", "\u65B0\u5EFA\u4E66");
  ov.style.cssText = "max-width:none;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:16px;width:380px;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)";
  ov.innerHTML = '<div style="margin-bottom:8px;font-weight:600">\u65B0\u4E66\u540D\uFF08\u5C06\u5EFA\u5728 C:\\AI\\tuwen \u4E0B\uFF09</div><label for="gaea-wx-newbook-name" style="display:block;margin-top:6px;font-size:12px;color:var(--dsw-alias-label-secondary)">\u4E66\u540D</label><input id="gaea-wx-newbook-name" placeholder="\u5982 \u5B7A\u5B50\u5E1D" style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:13px;color:inherit;background:transparent"/><div style="margin-top:10px;display:flex;align-items:center;gap:8px"><label for="gaea-wx-newbook-level" style="flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)">\u6210\u4EBA\u7B49\u7EA7</label><select id="gaea-wx-newbook-level" style="flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"><option>\u5168\u5E74\u9F84</option><option>\u8F7B\u5EA6\uFF08\u6697\u793A\u7EA7\uFF09</option><option>\u6210\u4EBA\uFF08\u9650\u5236\u7EA7\uFF09</option><option>\u6DF1\u5EA6\u6210\u4EBA\uFF08\u65E0\u9650\u5236\uFF09</option></select></div><div id="gaea-wx-newbook-hint" style="margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))"></div><details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary)">\u66F4\u591A\u8BBE\u5B9A\uFF08\u53EF\u7559\u7A7A\uFF09</summary><input id="gaea-wx-newbook-genre" aria-label="\u9898\u6750" placeholder="\u9898\u6750\uFF0C\u5982 \u90FD\u5E02\u5F02\u95FB" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/><input id="gaea-wx-newbook-words" aria-label="\u76EE\u6807\u5B57\u6570" placeholder="\u76EE\u6807\u5B57\u6570\uFF0C\u5982 80 \u4E07" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/><textarea id="gaea-wx-newbook-intro" rows="3" aria-label="\u4E00\u53E5\u8BDD\u7B80\u4ECB" placeholder="\u4E00\u53E5\u8BDD\u7B80\u4ECB" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent;resize:vertical;font-family:inherit"></textarea></details><div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end"><button id="gaea-wx-newbook-cancel" style="padding:4px 12px;border-radius:6px">\u53D6\u6D88</button><button id="gaea-wx-newbook-ok" style="padding:4px 12px;border-radius:6px">\u521B\u5EFA</button></div>';
  document.body.appendChild(ov);
  const bk = document.createElement("style");
  bk.id = "gaea-wx-newbook-backdrop";
  bk.textContent = "#gaea-wx-newbook::backdrop{background:var(--dsw-alias-bg-mask-1)}";
  document.head.appendChild(bk);
  if (typeof ov.showModal === "function") ov.showModal();
  else ov.setAttribute("open", "");
  const inp = document.getElementById("gaea-wx-newbook-name");
  const level = document.getElementById("gaea-wx-newbook-level");
  const hint = document.getElementById("gaea-wx-newbook-hint");
  const showHint = () => {
    if (hint) hint.textContent = NEWBOOK_HINTS[level && level.value || ""] || "";
    if (hint) hint.style.color = "";
  };
  showHint();
  if (level) level.onchange = showHint;
  if (inp) inp.addEventListener("input", () => {
    inp.removeAttribute("aria-invalid");
    showHint();
  });
  if (inp) inp.focus();
  const close = () => {
    const node = document.getElementById("gaea-wx-newbook");
    if (node) {
      try {
        if (node.open) node.close();
      } catch {
      }
      node.remove();
    }
    const backdrop = document.getElementById("gaea-wx-newbook-backdrop");
    if (backdrop) backdrop.remove();
  };
  ov.addEventListener("cancel", (ev) => {
    ev.preventDefault();
    close();
  });
  const cancel = document.getElementById("gaea-wx-newbook-cancel");
  if (cancel) cancel.onclick = close;
  ov.addEventListener("click", (ev) => {
    if (ev.target === ov) close();
  });
  const create2 = (clean, fields) => {
    Promise.resolve(fetch("/gaea/wapi/book/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: clean, ...fields }) })).then(async (response) => {
      const doc = await response.json().catch(() => ({ ok: false, error: "HTTP " + response.status }));
      if (!doc.ok) throw new Error(doc.error || "HTTP " + response.status);
      return createBookWorkspace(ctx, clean);
    }).then(async (wid) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      void commitBoardAssignments({ assign: { [wid]: ["\u6587\u5B66"] }, settle: [wid] });
      openWorkspace(wid, "wenxue");
    }).catch((error) => {
      console.warn("[gaea-sidebar] \u65B0\u5EFA\u4E66\u5931\u8D25", error);
      notifyError(ctx, "\u65B0\u5EFA\u4E66\u5931\u8D25", error && error.message || error);
    });
  };
  const ok = document.getElementById("gaea-wx-newbook-ok");
  if (ok) {
    ok.onclick = () => {
      const name = inp ? inp.value : "";
      const clean = name.replace(/[\\/:*?"<>|]/g, "_").trim();
      if (!clean) {
        if (hint) {
          hint.textContent = "\u8BF7\u8F93\u5165\u4E66\u540D";
          hint.style.color = "var(--dsw-alias-state-error-primary)";
        }
        if (inp) {
          inp.setAttribute("aria-invalid", "true");
          inp.focus();
        }
        return;
      }
      const genre = document.getElementById("gaea-wx-newbook-genre");
      const words = document.getElementById("gaea-wx-newbook-words");
      const intro = document.getElementById("gaea-wx-newbook-intro");
      const fields = {
        adultLevel: level && level.value || "\u5168\u5E74\u9F84",
        genre: genre ? genre.value.trim() : "",
        targetWords: words ? words.value.trim() : "",
        intro: intro ? intro.value.trim() : ""
      };
      close();
      create2(clean, fields);
    };
  }
  if (inp) inp.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ok) ok.onclick();
  });
}
function RailDock(props) {
  const ctx = props.ctx;
  const useWorkspaces = typeof props.useWorkspaces === "function" ? props.useWorkspaces : () => ({ items: [] });
  const useSessions = typeof props.useSessions === "function" ? props.useSessions : () => ({ ids: [], byId: {} });
  const usePanelInfo = typeof props.usePanelInfo === "function" ? props.usePanelInfo : () => "";
  const workspaceSnapshot = useWorkspaces((state) => state) || { items: [] };
  const sessionSnapshot = useSessions((state) => state) || { ids: [], byId: {} };
  const activePanelId = usePanelInfo((info) => info && info.activePanelId || "") || "";
  const board = useBoard();
  const boardMeta = BOARD_META[board] || { label: board, mode: "panel", icon: GLYPHS.folder };
  const boardMode = boardMeta.mode || "panel";
  const store = useBoardAssignments();
  const assignments = store.assignments;
  const assignReady = boardAssignments().synced();
  const collapsed = useSidebarCollapsed();
  const selectPanel = (id) => {
    try {
      const layout = service(ctx, "layout");
      if (layout && typeof layout.selectPanel === "function") layout.selectPanel(id);
    } catch (error) {
      console.warn("[gaea-sidebar] selectPanel \u5931\u8D25\uFF1A" + id, error);
    }
  };
  const toggleSidebar = () => {
    try {
      const layout = service(ctx, "layout");
      if (layout && typeof layout.toggleSidebar === "function") layout.toggleSidebar();
    } catch (error) {
      console.warn("[gaea-sidebar] toggleSidebar \u5931\u8D25", error);
    }
  };
  const collapsedRef = (0, import_react2.useRef)(collapsed);
  const toggleSidebarRef = (0, import_react2.useRef)(toggleSidebar);
  collapsedRef.current = collapsed;
  toggleSidebarRef.current = toggleSidebar;
  (0, import_react2.useEffect)(() => {
    let lastViewKey = "";
    let pending = null;
    const mark = (attr, on) => {
      if (on) document.documentElement.setAttribute(attr, "active");
      else document.documentElement.removeAttribute(attr);
    };
    const check = () => {
      if (pending) return;
      pending = scheduleFrame(() => {
        pending = null;
        const labels = Array.from(document.querySelectorAll('[role="tab"][aria-selected="true"]')).filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        }).map((el) => String(el.textContent || "").replace(/\s+/g, ""));
        const on = (name) => labels.some((label) => label.startsWith(name));
        mark("data-gaea-cost-view", on("\u9020\u4EF7\u6570\u636E\u5E93"));
        mark("data-gaea-proposal-view", on("\u65B9\u6848\u5E93"));
        mark("data-gaea-wenxue-view", on("\u6587\u5B66\u5E93"));
        const selected = labels.find((label) => ["\u4E0A\u4E0B\u6587", "\u7F16\u961F", "\u9020\u4EF7\u6570\u636E\u5E93", "\u65B9\u6848\u5E93", "\u6587\u5B66\u5E93"].some((name) => label.startsWith(name))) || "";
        if (!selected) {
          lastViewKey = "";
          return;
        }
        const session = document.querySelector("[data-conversation-session]")?.getAttribute("data-conversation-session") || "";
        const key = session + "::" + selected;
        if (key === lastViewKey) return;
        lastViewKey = key;
        if (!collapsedRef.current) toggleSidebarRef.current();
      });
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
    return () => {
      observer.disconnect();
      if (pending) pending();
      for (const attr of ["data-gaea-cost-view", "data-gaea-proposal-view", "data-gaea-wenxue-view"]) document.documentElement.removeAttribute(attr);
    };
  }, []);
  const wsSnapRef = (0, import_react2.useRef)(workspaceSnapshot);
  wsSnapRef.current = workspaceSnapshot;
  const items = workspaceSnapshot.items || [];
  const currentSession = (sessionSnapshot.ids || []).map((id) => sessionSnapshot.byId?.[id]).find((s) => s && s.retainedBy?.mainView);
  const currentWorkspace = currentSession?.cwd ? items.find((w) => {
    const root = normalizePath(w.path);
    const cwd = normalizePath(currentSession.cwd);
    return cwd === root || cwd.startsWith(root + "/");
  }) : void 0;
  (0, import_react2.useEffect)(() => {
    const w = window;
    w.__gaeaBoardCreateWorkspace = async (label) => {
      const wid = await createBoardWorkspace(ctx, label);
      if (wid) void commitBoardAssignments({ assign: { [wid]: [label] }, settle: [wid] });
      return wid;
    };
    return () => {
      delete w.__gaeaBoardCreateWorkspace;
    };
  }, [ctx]);
  const openBoardRef = (0, import_react2.useRef)(() => {
  });
  openBoardRef.current = (entry) => {
    const mode = (BOARD_META[entry.label] || {}).mode || "panel";
    if (mode !== "workspace") {
      selectPanel(entry.id);
      return;
    }
    const first = (wsSnapRef.current.items || []).find((w) => (boardAssignments().read().assignments[w.workspaceId] || []).includes(entry.label));
    setBoard(entry.label, first ? dirName(first.path) : null, first ? first.workspaceId : null);
    selectPanel(BOARD_HOME_IDS.has(entry.id) ? "gaea-board-home" : entry.id);
  };
  const openWxNewbookDialogRef = (0, import_react2.useRef)(() => {
  });
  (0, import_react2.useEffect)(() => {
    const onOpen = (event) => {
      const label = event.detail?.label;
      const target = RAIL.find((b) => b.label === label);
      if (target) {
        openBoardRef.current(target);
        return;
      }
      const tool = DSH.find((p) => p.label === label);
      if (tool) selectPanel(tool.id);
    };
    const onNewbookClick = (event) => {
      const target = event.target;
      const button = target && target.closest ? target.closest("[data-gaea-newbook]") : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      openWxNewbookDialogRef.current();
    };
    const onAddWorkspaceClick = (event) => {
      const target = event.target;
      const button = target && target.closest ? target.closest('button[aria-label="\u6DFB\u52A0\u5DE5\u4F5C\u533A"]') : null;
      if (!button || getBoard() !== "\u6587\u5B66" || !button.closest(SIDEBAR_COLUMN)) return;
      event.preventDefault();
      event.stopPropagation();
      openWxNewbookDialogRef.current();
    };
    window.addEventListener(BOARD_OPEN_EVENT, onOpen);
    document.addEventListener("click", onNewbookClick, true);
    document.addEventListener("click", onAddWorkspaceClick, true);
    return () => {
      window.removeEventListener(BOARD_OPEN_EVENT, onOpen);
      document.removeEventListener("click", onNewbookClick, true);
      document.removeEventListener("click", onAddWorkspaceClick, true);
    };
  }, [ctx]);
  openWxNewbookDialogRef.current = () => {
    openWxNewbookDialog(ctx, (wid, preset) => {
      const uiWorkspace = service(ctx, "uiWorkspace");
      void uiWorkspace.openWorkspace(wid, void 0, { agentPreset: preset });
    });
  };
  (0, import_react2.useEffect)(() => {
    const label = PANEL_BOARD_MAP[activePanelId];
    if (!label || label === getBoard()) return;
    const meta = BOARD_META[label] || {};
    if ((meta.mode || "panel") !== "workspace") {
      setBoard(label, null, null);
      return;
    }
    const first = (wsSnapRef.current.items || []).find((w) => (boardAssignments().read().assignments[w.workspaceId] || []).includes(label));
    setBoard(label, first ? dirName(first.path) : null, first ? first.workspaceId : null);
  }, [activePanelId]);
  (0, import_react2.useEffect)(() => {
    if (boardMeta.fixedWorkspace) document.documentElement.setAttribute("data-gaea-fixed-board", "");
    else document.documentElement.removeAttribute("data-gaea-fixed-board");
    return () => document.documentElement.removeAttribute("data-gaea-fixed-board");
  }, [boardMeta.fixedWorkspace, board]);
  const boardExpandedRef = (0, import_react2.useRef)("");
  (0, import_react2.useEffect)(() => {
    if (boardExpandedRef.current === board) return;
    boardExpandedRef.current = board;
    if (collapsed) toggleSidebarRef.current();
  }, [board, collapsed]);
  const knownWorkspaceIds = (0, import_react2.useRef)(null);
  const assignmentsSeeded = (0, import_react2.useRef)(false);
  (0, import_react2.useLayoutEffect)(() => {
    if (assignmentsSeeded.current) return;
    if (!assignReady) return;
    if (!items.length) return;
    assignmentsSeeded.current = true;
    const snapshot = boardAssignments().read();
    const additions = {};
    for (const w of items) {
      const owner = WORKSPACE_TITLE_MAP[w.title];
      if (owner && !(snapshot.assignments[w.workspaceId] || []).length && !snapshot.settled[w.workspaceId]) additions[w.workspaceId] = [owner];
    }
    void commitBoardAssignments({ assign: additions, settle: items.map((w) => w.workspaceId) });
  }, [items, assignReady]);
  (0, import_react2.useLayoutEffect)(() => {
    if (!assignReady) return;
    const ids = new Set(items.map((w) => w.workspaceId));
    if (knownWorkspaceIds.current === null) {
      knownWorkspaceIds.current = ids;
      return;
    }
    const snapshot = boardAssignments().read();
    const additions = {};
    const settle = [];
    for (const id of ids) {
      if (!knownWorkspaceIds.current.has(id) && boardMode === "workspace" && !boardMeta.fixedWorkspace && !(snapshot.assignments[id] || []).length && !snapshot.settled[id]) {
        additions[id] = [board];
        settle.push(id);
      }
    }
    knownWorkspaceIds.current = ids;
    void commitBoardAssignments({ assign: additions, settle });
  }, [items, board, boardMode, assignReady]);
  (0, import_react2.useLayoutEffect)(() => {
    if (!assignReady) return;
    if (boardMode !== "workspace" || boardMeta.fixedWorkspace || !currentWorkspace) return;
    const snapshot = boardAssignments().read();
    const wid = currentWorkspace.workspaceId;
    if ((snapshot.assignments[wid] || []).length) return;
    if (snapshot.settled[wid]) return;
    void commitBoardAssignments({ assign: { [wid]: [board] }, settle: [wid] });
  }, [board, boardMode, currentWorkspace?.workspaceId, assignReady]);
  const assignmentsKey = JSON.stringify(assignments);
  const allowedWorkspaceKey = items.filter((w) => (assignments[w.workspaceId] || []).includes(board)).map((w) => "workspace:" + w.workspaceId).sort().join("|");
  const allowedSessionKey = items.filter((w) => (assignments[w.workspaceId] || []).includes(board)).flatMap((w) => w.sessionIds || []).map((id) => "session:" + id).sort().join("|");
  (0, import_react2.useEffect)(() => {
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-gaea-tree-filter", "");
    document.head.appendChild(styleEl);
    const known = /* @__PURE__ */ new Map();
    const applyTreeFilter = () => {
      const privacy = window.__gaeaWenxuePrivacy;
      const hiddenList = (privacy && privacy.hiddenList ? privacy.hiddenList() : null) || [];
      const currentBoard = board;
      const wenxueBoard = currentBoard === "\u6587\u5B66";
      const boardRestricted = ((BOARD_META[currentBoard] || {}).mode || "panel") === "workspace";
      const snapshot = wsSnapRef.current && wsSnapRef.current.items || [];
      const hiddenWids = /* @__PURE__ */ new Set();
      const lit = /* @__PURE__ */ new Set();
      const boardAllowedWids = /* @__PURE__ */ new Set();
      for (const w of snapshot) {
        const wid = String(w.workspaceId);
        const title = String(w.title || "").trim();
        if (hiddenList.includes(title)) hiddenWids.add(wid);
        if (wenxueBoard) {
          const np = normalizePath(w.path);
          if (np === "c:/ai/tuwen" || np.startsWith("c:/ai/tuwen/") || title === "\u6587\u5B66" || (assignments[w.workspaceId] || []).includes("\u6587\u5B66")) lit.add(wid);
        }
        if ((assignments[w.workspaceId] || []).includes(currentBoard) || lit.has(wid)) boardAllowedWids.add(wid);
      }
      const selected = document.querySelector('[data-row-key^="session:"][aria-selected="true"]');
      let activeWid = "";
      let walker = selected;
      while (walker && walker.getAttribute) {
        const k = walker.getAttribute("data-row-key");
        if (k && k.indexOf("workspace:") === 0) {
          activeWid = k.slice(10);
          break;
        }
        walker = walker.parentElement;
      }
      const rows = document.querySelectorAll('[data-row-key^="workspace:"],[data-row-key^="session:"],[data-row-key^="overflow:"]');
      let curWid = "";
      let curHide = false;
      rows.forEach((row) => {
        const key = row.getAttribute("data-row-key") || "";
        if (key.indexOf("workspace:") === 0) {
          curWid = key.slice(10);
          curHide = hiddenWids.has(curWid) || wenxueBoard && curWid !== activeWid && !lit.has(curWid);
          if (curWid === activeWid) curHide = false;
        }
        const rowWid = key.indexOf("workspace:") === 0 ? key.slice(10) : key.indexOf("overflow:") === 0 ? key.slice(9) : curWid;
        const boardHide = boardRestricted && !boardAllowedWids.has(rowWid);
        known.set(key, curHide || boardHide);
      });
      let css = "";
      known.forEach((hide, key) => {
        if (hide) css += '[data-row-key="' + key + '"]{display:none!important}';
      });
      styleEl.textContent = css;
    };
    let pending = null;
    const schedule = () => {
      if (pending) pending();
      pending = scheduleFrame(() => {
        pending = null;
        applyTreeFilter();
      });
    };
    applyTreeFilter();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-row-key", "aria-selected"] });
    window.addEventListener("gaea.wenxue.privacy", schedule);
    window.addEventListener("focus", schedule);
    return () => {
      observer.disconnect();
      window.removeEventListener("gaea.wenxue.privacy", schedule);
      window.removeEventListener("focus", schedule);
      if (pending) pending();
      styleEl.remove();
    };
  }, [board, assignmentsKey, allowedWorkspaceKey, allowedSessionKey]);
  const home = activePanelId === "gaea-home";
  const top = "var(--dsh-frame-top-clearance, 0px)";
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { "data-gaea-rail-dock": "", style: { position: "absolute", inset: 0, pointerEvents: "none" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("style", { children: CSS }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { "data-gaea-rail-hover": "", "aria-hidden": "true", style: { position: "absolute", left: 0, top, bottom: 0, width: 10, pointerEvents: "auto" } }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "div",
      {
        "data-gaea-rail": "",
        style: {
          position: "absolute",
          left: 0,
          top,
          bottom: 0,
          width: 56,
          pointerEvents: "auto",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "9px 0 10px",
          gap: 2,
          overflowY: "auto",
          boxSizing: "border-box",
          flexShrink: 0,
          borderRight: "1px solid var(--dsw-alias-border-l2)",
          transform: "translateX(-103%)",
          transition: "transform 220ms cubic-bezier(.22,.78,.22,1) 300ms",
          background: "linear-gradient(180deg,var(--dsw-alias-bg-layer-2),var(--dsw-alias-bg-base))",
          boxShadow: "inset -1px 0 0 var(--dsw-alias-border-l2),14px 0 30px -22px color-mix(in srgb,var(--dsw-alias-label-primary) 55%,transparent)"
        },
        children: [
          collapsed ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(RailButton, { itemKey: "sidebar-expand", label: "\u5C55\u5F00\u4FA7\u8FB9\u680F", active: false, onClick: toggleSidebar, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.IconPanelLeftOutlineRegular, { size: 19 }) }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              "data-gaea-rail-home": "",
              title: "Gaea \u9996\u9875",
              "aria-label": "Gaea \u9996\u9875",
              "aria-current": home ? "page" : void 0,
              "data-gaea-rail-active": home ? "true" : "false",
              onClick: () => selectPanel("gaea-home"),
              style: {
                width: 42,
                height: 42,
                margin: "0 auto 6px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "none",
                borderRadius: 14,
                cursor: "pointer",
                flexShrink: 0,
                color: "var(--dsw-alias-label-primary)",
                background: home ? "color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-layer-1))" : "color-mix(in srgb,var(--dsw-alias-bg-layer-1) 86%,transparent)",
                boxShadow: home ? "inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,var(--dsw-alias-border-l2)),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,transparent)" : "inset 0 0 0 1px var(--dsw-alias-border-l2),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent)"
              },
              children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Glyph, { spec: GLYPHS.home, size: 21, name: "gaea-home" })
            }
          ),
          RAIL.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(RailButton, { itemKey: entry.id, label: entry.label, active: activePanelId === entry.id || board === entry.label, onClick: () => openBoardRef.current(entry), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Glyph, { spec: entry.icon, size: 21, name: entry.id }) }, entry.id)),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { "data-gaea-rail-divider": "", "aria-hidden": "true" }),
          DSH.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(RailButton, { itemKey: entry.id, label: entry.label, active: activePanelId === entry.id, onClick: () => selectPanel(entry.id), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Glyph, { spec: entry.icon, size: 21, name: entry.id }) }, entry.id)),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { flex: 1, minHeight: 8 } })
        ]
      }
    )
  ] });
}

// plugins/gaea-sidebar/client/chip.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function BoardSessionAction(props) {
  const wide = !!props.wide;
  const board = useBoard();
  const meta = BOARD_META[board];
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    props.children,
    wide ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "span",
      {
        "data-gaea-board-chip": "",
        "data-gaea-board": board,
        title: `\u5F53\u524D\u677F\u5757\uFF1A${board}`,
        style: {
          flex: "none",
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          padding: "0 4px 0 2px",
          color: "var(--dsw-alias-label-secondary)",
          fontSize: 12.5,
          fontWeight: 620,
          letterSpacing: "-.01em",
          whiteSpace: "nowrap",
          userSelect: "none"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Glyph, { spec: (meta || { icon: GLYPHS.folder }).icon, size: 15, name: "gaea-board-chip" }),
          board
        ]
      }
    ) : null
  ] });
}

// plugins/gaea-sidebar/client/menu.tsx
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime4 = require("react/jsx-runtime");
function BoardMenuActions(props) {
  const board = useBoard();
  const entries = Array.isArray(props.entries) ? props.entries : [];
  const open = (label) => {
    try {
      if (typeof props.onDismiss === "function") props.onDismiss();
    } catch {
    }
    window.dispatchEvent(new CustomEvent(BOARD_OPEN_EVENT, { detail: { label } }));
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_jsx_runtime4.Fragment, { children: RAIL.map((entry, index) => {
    const active = (BOARD_META[entry.label] || {}).mode === "workspace" ? board === entry.label : entries.some((candidate) => candidate.id === entry.id && candidate.active === true);
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      import_dsh_client_ui_primitives2.MenuItemButton,
      {
        current: active,
        separatorBefore: index === 0,
        icon: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Glyph, { spec: entry.icon, size: 16, name: "menu-" + entry.id }),
        onSelect: () => open(entry.label),
        children: entry.label
      },
      entry.id
    );
  }) });
}

// plugins/gaea-sidebar/client/index.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var inject = ["slots", "layout", "uiWorkspace"];
function apply(ctx) {
  boardAssignments();
  ctx.effect(() => installSessionPolicy(ctx), "gaea-sidebar: board session policy");
  ctx.slots.inject(
    "shell.overlay",
    () => ctx.slots.register({ name: "shell.overlay", id: "gaea-rail" }, function GaeaRail(props) {
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(RailDock, { ...props, ctx });
    })
  );
  ctx.slots.inject(
    "sidebar.session.action",
    () => ctx.slots.register({ name: "sidebar.session.action", id: "gaea-board-chip" }, BoardSessionAction)
  );
  ctx.slots.inject(
    "sidebar.panellist.actions",
    () => ctx.slots.register({ name: "sidebar.panellist.actions", id: "gaea-boards", order: -10 }, BoardMenuActions)
  );
}

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_SIDEBAR_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
