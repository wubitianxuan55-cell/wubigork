window.__ModuleLoader__.load({ id: 'gaea-pantheon', factory: (require) => {
  (window).__GAEA_PANTHEON__ = ((window).__GAEA_PANTHEON__ || 0) + 1;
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

// client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");
var import_react_dom = require("react-dom");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-pantheon";
var ROUTE = "/api/gaea-pantheon";
var STATUS_LABEL = {
  briefing: "\u5F85\u5F00\u8BAE",
  running: "\u8BAE\u4E8B\u4E2D",
  waiting_input: "\u7B49\u7528\u6237\u8F93\u5165",
  paused: "\u8F6E\u95F4\u505C\u8F66",
  completed: "\u5DF2\u6536\u53E3",
  cancelled: "\u5DF2\u53D6\u6D88",
  failed: "\u5931\u8D25",
  interrupted: "\u4E2D\u65AD"
};
var STATUS_HUE = {
  briefing: "var(--dsw-alias-state-idle-primary)",
  running: "var(--dsw-alias-state-business-primary)",
  waiting_input: "var(--dsw-alias-state-warn-primary)",
  paused: "var(--dsw-alias-state-warn-primary)",
  completed: "var(--dsw-alias-state-success-primary)",
  cancelled: "var(--dsw-alias-state-idle-primary)",
  failed: "var(--dsw-alias-state-error-primary)",
  interrupted: "var(--dsw-alias-state-warn-primary)"
};
var SEAT_HUE = {
  codex: "var(--dsw-alias-state-success-primary)",
  gaea: "var(--dsw-alias-state-business-primary)",
  grok: "var(--dsw-alias-state-done-primary)",
  zcode: "var(--dsw-alias-state-warn-primary)",
  chairman: "var(--dsw-alias-brand-primary)",
  user: "var(--dsw-alias-link)"
};
var ACT_LABEL = {
  claim: "\u4E3B\u5F20",
  challenge: "\u8D28\u7591",
  respond: "\u56DE\u5E94",
  revise: "\u4FEE\u6B63",
  reinforce: "\u8865\u5F3A",
  broaden: "\u62D3\u5BBD"
};
var ORIGIN_LABEL = {
  challenge: "\u5B9A\u5411\u8D28\u7591",
  residual: "\u5269\u4F59\u5206\u6B67",
  user: "\u7528\u6237\u63D2\u8BDD"
};
var ISSUE_STATUS_LABEL = {
  open: "\u672A\u95ED\u5408",
  resolved: "\u5DF2\u64A4\u56DE",
  dissent: "\u4FDD\u7559\u5F02\u8BAE"
};
var ISSUE_STATUS_HUE = {
  open: "var(--dsw-alias-state-warn-primary)",
  resolved: "var(--dsw-alias-state-success-primary)",
  dissent: "var(--dsw-alias-state-done-primary)"
};
var COVERAGE_LABEL = { addressed: "\u5DF2\u8986\u76D6", partial: "\u90E8\u5206\u8986\u76D6", unaddressed: "\u672A\u8986\u76D6" };
var COVERAGE_HUE = {
  addressed: "var(--dsw-alias-state-success-primary)",
  partial: "var(--dsw-alias-state-warn-primary)",
  unaddressed: "var(--dsw-alias-state-error-primary)"
};
var OUTCOME_LABEL = { resolved: "\u5DF2\u95ED\u5408", retain: "\u4FDD\u7559", user_decision: "\u4EA4\u7528\u6237\u51B3\u7B56", needs_verification: "\u5F85\u6838\u9A8C" };
var CHAIR_DECISION_LABEL = {
  continue: "",
  completed: "\u4E3B\u5E2D\u5BA3\u5E03\u6536\u53E3",
  "needs-input": "\u4E3B\u5E2D\u8BF7\u6C42\u7528\u6237\u8F93\u5165",
  blocked: "\u4E3B\u5E2D\u5224\u5B9A\u963B\u585E"
};
var ALIGN_LABEL = { "on-track": "\u8BAE\u9898\u5BF9\u9F50", drift: "\u8BAE\u9898\u6F02\u79FB" };
var RECEIPT_HUE = {
  spoke: "var(--dsw-alias-state-success-primary)",
  silent: "var(--dsw-alias-state-warn-primary)",
  pending: "var(--dsw-alias-state-idle-primary)",
  failed: "var(--dsw-alias-state-error-primary)",
  skipped: "var(--dsw-alias-state-idle-primary)",
  unavailable: "var(--dsw-alias-state-idle-primary)"
};
var ACTIVE_STATUSES = ["briefing", "running", "waiting_input", "paused"];
var MUTED = "var(--dsw-alias-label-secondary)";
var THEME_STYLE = `
.gp-root{
  --gp-gold:var(--dsw-alias-brand-primary);
  --gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);
  --gp-muted:var(--dsw-alias-label-secondary);
  --gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);
  --gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);
  --gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);
  --gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);
  --gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);
  --gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);
  --gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);
  --gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);
  --gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);
  --gp-radius-panel:20px;
  --gp-radius-soft:14px;
  --gp-radius-control:10px;
  --gp-ease:cubic-bezier(.22,1,.36,1);
  position:relative;
  display:grid;
  grid-template-columns:280px minmax(0,1fr);
  transition:grid-template-columns 220ms var(--gp-ease);
  width:100%;
  height:100%;
  min-width:0;
  min-height:0;
  overflow:hidden;
  isolation:isolate;
  border-radius:18px;
  color:var(--gp-ink);
  font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);
  background:
    radial-gradient(760px 420px at 86% -8%,var(--gp-gold-soft),transparent 68%),
    radial-gradient(560px 420px at 20% 112%,color-mix(in srgb,var(--gp-gold) 8%,transparent),transparent 70%),
    var(--gp-layout);
}
.gp-root *,.gp-root *::before,.gp-root *::after,.gp-drawer-layer,.gp-drawer-layer *,.gp-drawer-layer *::before,.gp-drawer-layer *::after{box-sizing:border-box}
.gp-root button,.gp-root input,.gp-root textarea,.gp-root select,.gp-drawer-layer button,.gp-drawer-layer input,.gp-drawer-layer textarea,.gp-drawer-layer select{font:inherit}
.gp-root button,.gp-drawer-layer button{cursor:pointer}
.gp-root button:disabled,.gp-drawer-layer button:disabled{cursor:not-allowed}
.gp-root button:focus-visible,.gp-root summary:focus-visible,.gp-root input:focus-visible,.gp-root textarea:focus-visible,.gp-root select:focus-visible,.gp-root [role="tab"]:focus-visible,.gp-drawer-layer button:focus-visible,.gp-drawer-layer summary:focus-visible,.gp-drawer-layer input:focus-visible{
  outline:2px solid var(--gp-selected-border);
  outline-offset:3px;
}
.gp-root::before{
  content:'';position:absolute;inset:0;z-index:0;pointer-events:none;
  background:
    linear-gradient(90deg,transparent 49.8%,color-mix(in srgb,var(--gp-gold) 8%,transparent) 50%,transparent 50.2%),
    linear-gradient(0deg,transparent 49.8%,color-mix(in srgb,var(--gp-gold) 8%,transparent) 50%,transparent 50.2%);
  background-size:88px 88px;
  -webkit-mask-image:radial-gradient(circle at 74% 30%,var(--gp-ink),transparent 72%);
  mask-image:radial-gradient(circle at 74% 30%,var(--gp-ink),transparent 72%);
}
.gp-root>*{position:relative;z-index:1}
.gp-gold-word{
  color:var(--gp-gold-strong);
  background:var(--gp-gold-strong);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
}
.gp-serif{font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif)}
.gp-eyebrow{
  display:inline-flex;align-items:center;gap:8px;color:var(--gp-gold-strong);
  font-size:11px;font-weight:650;letter-spacing:.16em;text-transform:uppercase;
}
.gp-eyebrow::before{content:'';width:18px;height:1px;background:currentColor;opacity:.7}
.gp-muted{color:var(--gp-muted)}
.gp-chip{
  display:inline-flex;align-items:center;gap:5px;min-height:23px;padding:2px 8px;border-radius:6px;
  color:var(--gp-muted);border:1px solid var(--gp-line);background:var(--gp-surface);
  font-size:11px;line-height:1.25;white-space:nowrap;font-variant-numeric:tabular-nums;
}
.gp-chip.is-warm{color:var(--gp-gold-strong);border-color:var(--gp-selected-border);background:var(--gp-selected-fill)}
.gp-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 15px;
  border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-ink);
  background:var(--gp-raised);font-size:13px;font-weight:600;
  transition:transform 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),color 180ms var(--gp-ease);
}
.gp-btn:hover:not(:disabled){border-color:var(--gp-line-strong);background:var(--gp-hover)}
.gp-btn:active:not(:disabled){transform:translateY(1px) scale(.985)}
.gp-btn:disabled{opacity:.45}
.gp-btn.is-primary{
  color:var(--gp-ink-inverse);border-color:var(--dsw-alias-brand-primary);
  background:var(--dsw-alias-button-primary-fill);
  box-shadow:0 8px 22px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
}
.gp-btn.is-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);border-color:var(--dsw-alias-button-primary-hover)}
.gp-btn.is-quiet{min-height:34px;padding:0 11px;font-size:12px;background:transparent}
.gp-btn.is-danger{color:var(--gp-danger)}
.gp-record-actions [data-testid="gp-resume"],.gp-start-call>button,.gp-ops-row>button,.gp-notice-actions>button:first-child,.gp-signoff>button{
  min-height:38px;padding:0 14px;border-radius:10px;color:var(--gp-ink-inverse)!important;border-color:var(--dsw-alias-brand-primary)!important;
  background:var(--dsw-alias-button-primary-fill)!important;box-shadow:0 8px 20px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
  font-size:12px;font-weight:650;
}
.gp-record-actions [data-testid="gp-resume"]:hover:not(:disabled),.gp-start-call>button:hover:not(:disabled),.gp-ops-row>button:hover:not(:disabled),.gp-notice-actions>button:first-child:hover:not(:disabled),.gp-signoff>button:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)!important}
.gp-icon-btn{
  display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;
  border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-muted);
  background:var(--gp-raised);
  transition:transform 180ms var(--gp-ease),color 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease);
}
.gp-icon-btn:hover{border-color:var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-hover)}
.gp-icon-btn:active{transform:scale(.96)}
.gp-rail{
  display:flex;min-width:0;min-height:0;flex-direction:column;overflow:hidden;
  border-right:1px solid var(--gp-line);
  background:
    linear-gradient(180deg,var(--gp-gold-faint),transparent 22%),
    var(--gp-surface);
}
.gp-rail-head{display:flex;align-items:center;gap:12px;padding:20px 18px 14px}
.gp-brand-mark{
  display:grid;place-items:center;width:46px;height:46px;flex:0 0 auto;padding:0;
  border:1px solid color-mix(in srgb,var(--gp-gold) 48%,var(--gp-line));
  border-radius:16px 5px 16px 5px;color:var(--gp-gold-strong);
  background:linear-gradient(145deg,var(--gp-gold-soft),transparent 62%),var(--gp-raised);
  box-shadow:inset 0 1px 0 var(--gp-shine),0 8px 22px var(--gp-shadow);
  transition:transform 260ms var(--gp-ease),border-color 260ms var(--gp-ease);
}
.gp-brand-mark:hover{transform:translateY(-2px);border-color:var(--gp-gold)}
.gp-brand-copy{min-width:0;flex:1}
.gp-brand-copy .gp-gold-word{margin:1px 0 0;font-size:23px;font-weight:750;line-height:1.15;letter-spacing:.04em}
.gp-brand-copy p{margin:4px 0 0;overflow:hidden;color:var(--gp-muted);font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.gp-rail-create{padding:0 16px 12px}
.gp-rail-create .gp-btn{width:100%}
.gp-rail-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 18px 13px;color:var(--gp-muted);font-size:11px;font-variant-numeric:tabular-nums}
.gp-rail-meta strong{color:var(--gp-gold-strong);font-size:12px}
.gp-rail-toggle{width:32px;height:32px;flex:0 0 auto;border-color:transparent;background:transparent}
.gp-fold-chevron{display:block;width:8px;height:8px;border-left:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform 200ms var(--gp-ease)}
.gp-collapsed-shortcut{display:none}
.gp-collapsed-seats{display:none}
.gp-rail-scroll{min-height:0;flex:1;padding:0 10px 12px;overflow:auto;scrollbar-width:thin}
.gp-rail-section-head{display:flex;align-items:center;justify-content:space-between;padding:8px 7px 9px;color:var(--gp-muted);font-size:11px;font-weight:650;letter-spacing:.06em}
.gp-rail-count{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-rail-tools{display:flex;flex-direction:column;gap:8px;padding:0 5px 11px}
.gp-search{position:relative;display:flex;align-items:center}
.gp-search::before{content:'';position:absolute;left:11px;width:10px;height:10px;border:1.5px solid var(--gp-muted);border-radius:50%;pointer-events:none}
.gp-search::after{content:'';position:absolute;left:21px;top:23px;width:6px;height:1.5px;background:var(--gp-muted);transform:rotate(45deg);pointer-events:none}
.gp-search input{
  width:100%;height:38px;padding:0 10px 0 34px;border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);
  color:var(--gp-ink);background:var(--gp-raised);font-size:12px;outline:none;
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease);
}
.gp-search input::placeholder{color:var(--gp-faint)}
.gp-search input:focus{border-color:var(--gp-selected-border);background:var(--gp-surface)}
.gp-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.gp-filter{
  min-width:0;min-height:31px;padding:0 5px;border:1px solid transparent;border-radius:8px;
  color:var(--gp-muted);background:transparent;font-size:11px;white-space:nowrap;
  transition:color 180ms var(--gp-ease),background 180ms var(--gp-ease),border-color 180ms var(--gp-ease);
}
.gp-filter:hover{color:var(--gp-ink);background:var(--gp-gold-faint)}
.gp-filter.is-active{border-color:var(--gp-line);color:var(--gp-ink);background:color-mix(in srgb,var(--gp-surface) 76%,transparent);font-weight:650}
.gp-filter span{margin-left:4px;color:var(--gp-gold-strong);font-variant-numeric:tabular-nums}
.gp-session-list{display:flex;flex-direction:column;gap:6px}
.gp-session-row{
  position:relative;display:grid;grid-template-columns:7px minmax(0,1fr) auto;align-items:start;gap:9px;
  width:100%;min-width:0;padding:11px 9px 11px 10px;border:1px solid transparent;border-radius:12px;
  color:inherit;text-align:left;background:transparent;
  transition:transform 220ms var(--gp-ease),border-color 220ms var(--gp-ease),background 220ms var(--gp-ease);
}
.gp-session-row:hover{border-color:color-mix(in srgb,var(--gp-gold) 34%,var(--gp-line));background:var(--gp-gold-faint);transform:translateX(2px)}
.gp-session-row:active{transform:translateX(1px) scale(.992)}
.gp-session-row.is-active{border-color:color-mix(in srgb,var(--gp-gold) 46%,var(--gp-line));background:linear-gradient(110deg,var(--gp-gold-soft),var(--gp-gold-faint) 70%)}
.gp-session-row.is-active::before{content:'';position:absolute;left:-1px;top:12px;bottom:12px;width:2px;border-radius:2px;background:var(--gp-gold)}
.gp-session-dot{width:7px;height:7px;margin-top:5px;border-radius:50%;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 14%,transparent)}
.gp-session-copy{min-width:0}
.gp-session-title{display:block;overflow:hidden;color:var(--gp-ink);font-size:13px;font-weight:650;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp-session-summary{display:block;margin-top:3px;overflow:hidden;color:var(--gp-muted);font-size:10.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-session-side{display:flex;align-items:flex-end;flex-direction:column;gap:5px}
.gp-session-time{color:var(--gp-faint);font-size:9.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-session-rowwrap{position:relative}
.gp-session-del{
  position:absolute;right:6px;top:7px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;
  border:1px solid transparent;border-radius:7px;color:var(--gp-faint);background:color-mix(in srgb,var(--gp-surface) 82%,transparent);
  opacity:0;cursor:pointer;padding:0;font-size:12px;line-height:1;
  transition:opacity 160ms var(--gp-ease),color 160ms var(--gp-ease),border-color 160ms var(--gp-ease),background 160ms var(--gp-ease);
}
.gp-session-rowwrap:hover .gp-session-del,.gp-session-del:focus-visible{opacity:1}
.gp-session-del:hover{color:#c0392b;border-color:color-mix(in srgb,#c0392b 36%,transparent);background:color-mix(in srgb,#c0392b 10%,transparent)}
.gp-rail-empty{padding:26px 14px;color:var(--gp-muted);text-align:center;font-size:12px;line-height:1.7}
.gp-rail-roster{padding:13px 14px 16px;border-top:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 46%,transparent)}
.gp-rail-roster-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px;color:var(--gp-muted);font-size:10.5px}
.gp-rail-roster-head strong{color:var(--gp-ink);font-size:11px;font-weight:650}
.gp-roster{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.gp-seat-roster{
  display:flex;align-items:center;gap:7px;min-width:0;padding:7px 8px;border:1px solid var(--gp-line);border-radius:10px;
  background:color-mix(in srgb,var(--gp-surface) 60%,transparent);
}
.gp-seat-roster.is-off{opacity:.58;background:transparent}
.gp-roster-copy{min-width:0;line-height:1.25}
.gp-roster-name{display:block;font-size:11.5px;font-weight:650;white-space:nowrap}
.gp-roster-model{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp-medal{
  display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:28px;height:28px;border-radius:50%;
  color:var(--gp-ink-inverse);font-size:10px;font-weight:750;letter-spacing:.02em;
  background:var(--seat-hue,var(--gp-gold));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 24%,transparent),inset 0 1px 0 var(--gp-shine);
  text-shadow:0 1px 2px var(--gp-shadow);
}
.gp-medal.sm{width:23px;height:23px;font-size:9px}
.gp-medal.live{animation:gp-breathe 1.8s var(--gp-ease) infinite}
.gp-main{min-width:0;min-height:0;overflow:auto;padding:20px clamp(18px,2.6vw,38px) 38px;container-type:inline-size;container-name:gp-main;scrollbar-width:thin}
.gp-main-top{display:flex;align-items:center;gap:10px;min-height:40px;margin-bottom:18px;color:var(--gp-muted);font-size:11.5px}
.gp-main-top strong{color:var(--gp-ink);font-size:12px;font-weight:650}
.gp-main-top .gp-crumbs{display:flex;align-items:center;gap:7px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.gp-main-top .gp-crumbs i{width:3px;height:3px;border-radius:50%;background:var(--gp-gold);opacity:.7}
.gp-main-top .gp-spacer{flex:1}
.gp-main-top .gp-icon-btn{width:34px;height:34px}
.gp-view{width:100%;max-width:1160px;margin:0 auto;animation:gp-enter 360ms var(--gp-ease) both}
.gp-welcome-hero{
  display:grid;grid-template-columns:minmax(0,1.04fr) minmax(330px,.86fr);align-items:end;gap:clamp(28px,4vw,58px);
  padding:22px 0 32px;border-bottom:1px solid var(--gp-line);
}
.gp-welcome-copy h1{margin:15px 0 0;max-width:660px;font-size:clamp(38px,4.8vw,58px);font-weight:650;line-height:1.08;letter-spacing:-.045em;text-wrap:balance}
.gp-welcome-copy h1 span{display:block}
.gp-welcome-copy h1 span:last-child{color:var(--gp-gold-strong);font-weight:520}
.gp-welcome-copy>p{max-width:52ch;margin:18px 0 0;color:var(--gp-muted);font-size:14px;line-height:1.85;text-wrap:pretty}
.gp-welcome-actions{display:flex;align-items:center;gap:14px;margin-top:24px;flex-wrap:wrap}
.gp-welcome-actions .gp-btn{min-height:46px;padding:0 20px;font-size:14px}
.gp-readiness{display:inline-flex;align-items:center;gap:8px;color:var(--gp-muted);font-size:11.5px;font-variant-numeric:tabular-nums}
.gp-readiness i{width:7px;height:7px;border-radius:50%;background:var(--gp-ok);box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-ok) 14%,transparent)}
.gp-bevel{padding:6px;border:1px solid var(--gp-line);border-radius:24px;background:color-mix(in srgb,var(--gp-surface) 44%,transparent)}
.gp-core{border:1px solid var(--gp-line);border-radius:18px;background:linear-gradient(145deg,color-mix(in srgb,var(--gp-surface) 94%,var(--gp-gold) 6%),var(--gp-panel));box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-council-preview{position:relative;overflow:hidden}
.gp-council-preview .gp-core{padding:17px}
.gp-council-preview::after{content:'\u8B70';position:absolute;right:-8px;bottom:-34px;color:color-mix(in srgb,var(--gp-gold) 7%,transparent);font:700 128px/1 var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);pointer-events:none}
.gp-preview-head{position:relative;z-index:1;display:flex;align-items:center;gap:10px;margin-bottom:14px}
.gp-preview-head .gp-brand-mark{width:36px;height:36px;border-radius:12px 4px 12px 4px}
.gp-preview-head strong{display:block;font-size:13px;font-weight:680}
.gp-preview-head small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10.5px}
.gp-preview-head .gp-chip{margin-left:auto}
.gp-preview-grid{position:relative;z-index:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gp-preview-seat{display:flex;align-items:center;gap:9px;min-width:0;padding:11px;border:1px solid var(--gp-line);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 74%,transparent)}
.gp-preview-seat.is-ready{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 34%,var(--gp-line))}
.gp-preview-seat-copy{min-width:0;flex:1}
.gp-preview-seat-copy strong{display:block;font-size:12.5px;font-weight:660}
.gp-preview-seat-copy small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-seat-state{display:inline-flex;align-items:center;gap:5px;color:var(--gp-muted);font-size:10px;white-space:nowrap}
.gp-seat-state i{width:6px;height:6px;border-radius:50%;background:currentColor}
.gp-preview-seat.is-ready .gp-seat-state{color:var(--gp-ok)}
.gp-preview-foot{position:relative;z-index:1;display:flex;align-items:center;gap:8px;margin-top:13px;color:var(--gp-muted);font-size:10.5px}
.gp-preview-foot i{width:20px;height:1px;background:var(--gp-gold);opacity:.55}
.gp-stage{gap:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:28px;border-top:1px solid var(--gp-line);border-bottom:1px solid var(--gp-line)}
.gp-stage-step{position:relative;padding:20px 22px 22px 0}
.gp-stage-step+.gp-stage-step{padding-left:24px;border-left:1px solid var(--gp-line)}
.gp-stage-step span{display:block;color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace);letter-spacing:.1em}
.gp-stage-step strong{display:block;margin-top:8px;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:18px;font-weight:620}
.gp-stage-step p{max-width:30ch;margin:6px 0 0;color:var(--gp-muted);font-size:11.5px;line-height:1.7}
.gp-stage-note{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 2px 0;color:var(--gp-muted);font-size:10.5px}
.gp-stage-note b{color:var(--gp-gold-strong);font-weight:600}
.gp-page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin:0 0 15px}
.gp-page-head h1{margin:10px 0 0;font-size:clamp(30px,3.2vw,42px);font-weight:640;line-height:1.12;letter-spacing:-.035em}
.gp-page-head p{max-width:58ch;margin:8px 0 0;color:var(--gp-muted);font-size:12.5px;line-height:1.75}
.gp-composer-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(340px,.9fr);gap:20px;align-items:stretch;margin-top:16px}
.gp-paper{border:1px solid var(--gp-line);border-radius:var(--gp-radius-panel);background:var(--gp-panel);box-shadow:0 18px 60px var(--gp-shadow)}
.gp-workspace-bar{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(260px,380px);align-items:center;gap:12px;padding:11px 14px;border:1px solid var(--gp-line);border-radius:16px;background:var(--gp-panel);box-shadow:0 10px 30px var(--gp-shadow)}
.gp-workspace-mark{display:grid;place-items:center;width:38px;height:38px;border:1px solid var(--gp-line-strong);border-radius:12px 4px 12px 4px;color:var(--gp-gold-strong);background:var(--gp-raised)}
.gp-workspace-copy{min-width:0}
.gp-workspace-copy strong{display:block;margin-top:3px;font-size:12.5px;font-weight:680}
.gp-workspace-copy small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-workspace-field{min-width:0}
.gp-workspace-field .gp-select{width:100%;min-height:40px}
.gp-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.gp-compose-paper{padding:clamp(18px,2.2vw,28px);display:flex;flex-direction:column;gap:18px;min-width:0}
.gp-brief-section,.gp-brief-guards{display:flex;flex-direction:column;gap:13px;padding-top:16px;border-top:1px solid var(--gp-line)}
.gp-brief-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.gp-brief-section-head h3{margin:6px 0 0;font-size:19px;font-weight:640;line-height:1.15}
.gp-brief-fields{display:flex;flex-direction:column;gap:14px}
.gp-brief-guards .gp-switches{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.gp-compose-footnote{display:flex;align-items:flex-start;gap:8px;padding:2px 2px 0;color:var(--gp-muted);font-size:10.5px;line-height:1.65}
.gp-compose-footnote svg{width:16px;height:16px;flex:0 0 auto;margin-top:1px;color:var(--gp-gold-strong)}
.gp-field{display:flex;flex-direction:column;gap:7px;min-width:0}
.gp-field>label,.gp-field-label{display:flex;align-items:center;justify-content:space-between;color:var(--gp-muted);font-size:11px;font-weight:650;letter-spacing:.02em}
.gp-field>label small,.gp-field-label small{color:var(--gp-faint);font-size:10px;font-weight:500}
.gp-field input,.gp-field textarea{
  width:100%;border:1px solid var(--gp-line);border-radius:var(--gp-radius-control);color:var(--gp-ink);
  background:color-mix(in srgb,var(--gp-panel) 72%,transparent);outline:none;
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease);
}
.gp-field input{padding:0 13px;min-height:42px;font-size:13px}
.gp-field textarea{padding:11px 13px;font-size:13px;line-height:1.65;resize:vertical}
.gp-field input::placeholder,.gp-field textarea::placeholder{color:var(--gp-faint)}
.gp-field input:focus,.gp-field textarea:focus{border-color:color-mix(in srgb,var(--gp-gold) 62%,var(--gp-line));background:var(--gp-panel);box-shadow:0 0 0 3px var(--gp-gold-faint)}
.gp-topic-field .gp-field>label{color:var(--gp-gold-strong)}
.gp-topic-field textarea{min-height:108px!important;padding:14px 16px!important;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:20px!important;line-height:1.55!important;font-weight:600}
.gp-field-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.gp-config-paper{padding:18px;display:flex;flex-direction:column;gap:16px;min-width:0}
.gp-config-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--gp-line)}
.gp-config-head h2{margin:8px 0 0;font-size:22px;font-weight:640;line-height:1.15}
.gp-config-badges{display:flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:wrap}
.gp-config-badges span{padding:3px 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.gp-config-section{display:flex;flex-direction:column;gap:10px}
.gp-config-title{display:flex;align-items:center;justify-content:space-between;color:var(--gp-muted);font-size:10.5px;font-weight:650;letter-spacing:.08em}
.gp-config-title span{color:var(--gp-gold-strong);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-seat-checks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp-seat-check{min-width:0;padding:9px 9px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-seat-check.is-off{opacity:.58}
.gp-select,.gp-number{
  width:100%;min-height:38px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-ink);
  background:color-mix(in srgb,var(--gp-panel) 76%,transparent);padding:0 10px;outline:none;
}
.gp-select:focus,.gp-number:focus{border-color:color-mix(in srgb,var(--gp-gold) 58%,var(--gp-line))}
.gp-field-help{color:var(--gp-faint);font-size:9.8px;line-height:1.55;overflow-wrap:anywhere}
.gp-config-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.gp-config-control{display:flex;flex-direction:column;gap:5px}
.gp-config-control span{color:var(--gp-muted);font-size:10.5px}
.gp-chair-control{margin-top:9px;padding-top:10px;border-top:1px solid var(--gp-line)}
.gp-order-list{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
.gp-order-item{display:flex;align-items:center;gap:7px;min-width:0;padding:6px 8px;border:1px solid var(--gp-line);border-radius:10px;background:var(--gp-raised)}
.gp-order-item+.gp-order-item{box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-order-no{width:22px;flex:0 0 auto;color:var(--gp-faint);font:600 9.5px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-order-copy{display:flex;align-items:baseline;gap:6px;min-width:0;flex:1}
.gp-order-copy strong{display:block;font-size:11.5px;font-weight:650}
.gp-order-copy small{display:block;margin-top:0;color:var(--gp-muted);font-size:9.5px;white-space:nowrap}
.gp-order-actions{display:flex;gap:4px;flex:0 0 auto}
.gp-order-move{display:grid;place-items:center;width:27px;height:27px;padding:0;border:1px solid var(--gp-line);border-radius:7px;color:var(--gp-muted);background:var(--gp-surface);font-size:11px;font-weight:700;transition:transform 160ms var(--gp-ease),background 160ms var(--gp-ease),color 160ms var(--gp-ease)}
.gp-order-move:hover:not(:disabled){color:var(--gp-ink);background:var(--gp-hover)}
.gp-order-move:active:not(:disabled){transform:scale(.94)}
.gp-order-move:disabled{opacity:.32}
.gp-order-empty{padding:12px;border:1px dashed var(--gp-line-strong);border-radius:10px;color:var(--gp-muted);font-size:10.5px;text-align:center}
.gp-switches{display:flex;flex-direction:column;gap:8px}
.gp-switch-row{padding:9px 10px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 48%,transparent)}
.gp-truth-note{margin:0;padding:10px 12px;border-left:2px solid color-mix(in srgb,var(--gp-gold) 62%,transparent);color:var(--gp-muted);font-size:10.5px;line-height:1.7;background:var(--gp-gold-faint)}
.gp-compose-footer{position:relative;display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:16px;padding:12px 14px;border:1px solid var(--gp-line);border-radius:16px;background:var(--gp-panel);box-shadow:0 12px 36px var(--gp-shadow)}
.gp-compose-footer>.gp-notice{flex:1 1 240px}
.gp-compose-summary{min-width:0;flex:1}
.gp-compose-summary-title{display:block;color:var(--gp-muted);font-size:10.5px}
.gp-compose-summary-title b{color:var(--gp-gold-strong);font-size:13px;font-variant-numeric:tabular-nums}
.gp-compose-summary-chips{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px}
.gp-compose-summary-chips span{padding:2px 7px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9.5px;white-space:nowrap}
.gp-compose-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto}
.gp-compose-actions .gp-btn{min-height:42px}
.gp-compose-go{min-width:158px!important}
.gp-compose-cancel{min-width:76px}
.gp-record{display:flex;flex-direction:column;gap:13px;min-width:0}
.gp-record-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:3px}
.gp-record-title{min-width:0;flex:1}
.gp-record-kicker{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--gp-muted);font-size:11px}
.gp-record-title h2{max-width:760px;margin:9px 0 0;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:clamp(28px,3.2vw,42px);font-weight:630;line-height:1.2;letter-spacing:-.025em;text-wrap:balance}
.gp-record-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;color:var(--gp-muted);font-size:10.5px}
.gp-record-actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap;max-width:460px}
.gp-record-actions>button,.gp-record-actions .gp-btn{min-height:36px;padding:0 11px;border-radius:9px;font-size:11.5px}
.gp-record-actions .gp-action-danger{color:var(--gp-danger)}
.gp-brief-card{position:relative;overflow:hidden;padding:18px 20px 16px;border:1px solid color-mix(in srgb,var(--gp-gold) 28%,var(--gp-line));border-radius:18px;background:linear-gradient(112deg,color-mix(in srgb,var(--gp-surface) 86%,var(--gp-gold) 6%),var(--gp-panel));box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-brief-card::after{content:'';position:absolute;right:-60px;top:-90px;width:260px;height:260px;border:1px solid color-mix(in srgb,var(--gp-gold) 18%,transparent);border-radius:50%;box-shadow:0 0 0 28px color-mix(in srgb,var(--gp-gold) 3%,transparent),0 0 0 56px color-mix(in srgb,var(--gp-gold) 2%,transparent);pointer-events:none}
.gp-brief-grid{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(240px,.65fr);gap:22px;align-items:start}
.gp-brief-copy h3{margin:0 0 8px;font-size:11px;color:var(--gp-gold-strong);font-weight:650;letter-spacing:.08em}
.gp-brief-copy p{margin:0;color:var(--gp-muted);font-size:12px;line-height:1.75;white-space:pre-wrap}
.gp-brief-copy p+p{margin-top:7px}
.gp-brief-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp-fact{padding:9px 10px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 62%,transparent)}
.gp-fact span{display:block;color:var(--gp-muted);font-size:9.5px}
.gp-fact strong{display:block;margin-top:3px;font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
.gp-phase{position:relative;z-index:1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px;padding-top:13px;border-top:1px solid var(--gp-line);font-size:11px}
.gp-phase-track{flex:1;min-width:120px;height:4px;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 9%,transparent);overflow:hidden}
.gp-phase-track i{display:block;height:100%;border-radius:inherit;background:var(--gp-gold-strong);transition:transform 420ms var(--gp-ease);transform-origin:left}
.gp-notice{padding:13px 15px;border:1px solid var(--gp-line);border-left:3px solid var(--gp-gold);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 68%,transparent);font-size:12px;line-height:1.65}
.gp-notice--warn{border-left-color:var(--gp-warn);background:color-mix(in srgb,var(--gp-warn) 7%,var(--gp-surface))}
.gp-notice--danger{border-left-color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 6%,var(--gp-surface))}
.gp-notice--good{border-left-color:var(--gp-ok);background:color-mix(in srgb,var(--gp-ok) 6%,var(--gp-surface))}
.gp-notice-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;font-weight:680}
.gp-notice-body{color:var(--gp-muted)}
.gp-notice-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.gp-viewbar{position:sticky;top:-20px;z-index:8;display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:10px 0 8px;background:linear-gradient(to bottom,var(--gp-layout) 72%,transparent)}
.gp-viewbar [role="tablist"]{display:flex;align-items:center;gap:3px;max-width:100%;padding:4px;border:1px solid var(--gp-line);border-radius:13px;background:color-mix(in srgb,var(--gp-surface) 82%,transparent);overflow:auto;scrollbar-width:none}
.gp-viewbar [role="tablist"]::-webkit-scrollbar{display:none}
.gp-viewbar [role="tab"],.gp-viewbar [role="tablist"] button{
  min-height:34px;padding:0 13px;border:0;border-radius:9px;color:var(--gp-muted);background:transparent;font-size:11.5px;font-weight:600;white-space:nowrap;
  transition:color 180ms var(--gp-ease),background 180ms var(--gp-ease),transform 180ms var(--gp-ease);
}
.gp-viewbar [role="tab"]:hover,.gp-viewbar [role="tablist"] button:hover{color:var(--gp-ink);background:var(--gp-gold-faint)}
.gp-viewbar [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border),inset 0 1px 0 var(--gp-shine)}
.gp-tab-body{animation:gp-enter 280ms var(--gp-ease) both}
.gp-panel{padding:16px;border:1px solid var(--gp-line);border-radius:16px;background:color-mix(in srgb,var(--gp-surface) 72%,transparent)}
.gp-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}
.gp-panel-head h3{margin:0;font-size:13px;font-weight:680}
.gp-panel-head p{margin:3px 0 0;color:var(--gp-muted);font-size:10.5px}
.gp-ops{display:flex;flex-direction:column;gap:9px;padding:14px;border:1px solid color-mix(in srgb,var(--gp-gold) 28%,var(--gp-line));border-radius:15px;background:linear-gradient(120deg,var(--gp-gold-faint),color-mix(in srgb,var(--gp-surface) 68%,transparent))}
.gp-ops-row{display:flex;align-items:center;gap:8px;min-width:0}
.gp-ops-row>label{width:58px;flex:0 0 auto;color:var(--gp-muted);font-size:10.5px}
.gp-ops-field{min-width:0;flex:1}
.gp-ops-field input{width:100%!important;min-height:39px}
.gp-ops-row .gp-select{width:105px;flex:0 0 auto}
.gp-ops-row .gp-btn{min-width:68px;min-height:39px}
.gp-timeline{display:flex;flex-direction:column;gap:9px;min-width:0}
.gp-round-section{overflow:hidden;border:1px solid var(--gp-line);border-radius:14px;background:var(--gp-surface)}
.gp-round-summary{display:flex;align-items:center;gap:10px;padding:10px 12px;list-style:none;cursor:pointer;user-select:none;background:var(--gp-panel);transition:background 180ms var(--gp-ease)}
.gp-round-summary::-webkit-details-marker,.gp-track-head::-webkit-details-marker{display:none}
.gp-round-summary:hover{background:var(--gp-hover)}
.gp-round-index{display:grid;place-items:center;width:29px;height:29px;flex:0 0 auto;border:1px solid var(--gp-line-strong);border-radius:8px;color:var(--gp-gold-strong);background:var(--gp-raised);font:650 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-round-copy{min-width:0;flex:1}
.gp-round-copy strong{display:block;font-size:12px;font-weight:680}
.gp-round-copy small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10px}
.gp-round-toggle{display:inline-flex;align-items:center;gap:6px;color:var(--gp-muted);font-size:10px;white-space:nowrap}
.gp-round-toggle i{width:7px;height:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform 180ms var(--gp-ease)}
.gp-round-section[open] .gp-round-toggle i{transform:rotate(225deg)}
.gp-round-body{display:flex;flex-direction:column;gap:8px;padding:10px;border-top:1px solid var(--gp-line)}
.gp-contribution{
  position:relative;min-width:0;padding:13px 15px 14px 17px;border:1px solid var(--gp-line);border-radius:14px;
  background:color-mix(in srgb,var(--gp-surface) 72%,transparent);
  box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold));
  transition:border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),transform 180ms var(--gp-ease);
}
.gp-contribution:hover{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 34%,var(--gp-line));background:color-mix(in srgb,var(--gp-surface) 86%,transparent)}
.gp-contribution-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:7px}
.gp-contribution-seat{color:var(--seat-hue,var(--gp-ink));font-size:12.5px;font-weight:680}
.gp-contribution-meta time,.gp-contribution-meta .gp-cost{color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-contribution-meta .gp-cost{margin-left:auto}
.gp-contribution-body{color:var(--gp-ink);font-size:13px;line-height:1.72;overflow-wrap:anywhere}
.gp-contribution-body pre{margin:0;white-space:pre-wrap;font:inherit}
.gp-contribution-preview{display:-webkit-box;margin:0;overflow:hidden;color:var(--gp-muted);font-size:12.5px;line-height:1.72;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp-fold-btn{display:inline-flex;align-items:center;min-height:25px;margin-top:8px;padding:0 9px;border:1px solid var(--gp-line);border-radius:7px;color:var(--gp-muted);background:var(--gp-raised);font-size:10px;font-weight:600;transition:color 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease)}
.gp-fold-btn:hover{color:var(--gp-ink);border-color:var(--gp-line-strong);background:var(--gp-hover)}
.gp-live-buffer{padding:10px 11px;border-left:2px solid var(--gp-info);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--gp-info) 6%,transparent);color:var(--gp-muted);font-size:12px;line-height:1.65;white-space:pre-wrap}
.gp-live-label{display:inline-flex;align-items:center;gap:6px;margin-bottom:5px;color:var(--gp-info);font-size:10.5px;font-weight:650}
.gp-protocol{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.gp-protocol span{display:inline-flex;align-items:center;min-height:22px;padding:2px 7px;border:1px solid color-mix(in srgb,var(--chip-hue,var(--gp-muted)) 35%,transparent);border-radius:6px;color:var(--chip-hue,var(--gp-muted));background:color-mix(in srgb,var(--chip-hue,var(--gp-muted)) 7%,transparent);font-size:10px}
.gp-chair-extra{display:flex;flex-direction:column;gap:5px;margin-top:9px;padding-top:8px;border-top:1px dashed var(--gp-line);font-size:11px;line-height:1.6}
.gp-chair-extra b{font-weight:650}
.gp-user-note{padding:11px 13px;border:1px solid color-mix(in srgb,var(--dsw-alias-link) 25%,var(--gp-line));border-left:3px solid var(--dsw-alias-link);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-link) 4%,var(--gp-surface))}
.gp-user-note header{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:5px;color:var(--gp-muted);font-size:10.5px}
.gp-user-note header b{color:var(--dsw-alias-link);font-weight:680}
.gp-user-note p{margin:0;font-size:12.5px;line-height:1.65;white-space:pre-wrap}
.gp-empty{padding:46px 20px;border:1px dashed var(--gp-line-strong);border-radius:16px;text-align:center;background:color-mix(in srgb,var(--gp-surface) 36%,transparent)}
.gp-empty-mark{display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;margin-bottom:12px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:15px 5px 15px 5px;color:var(--gp-gold-strong);background:var(--gp-gold-faint)}
.gp-empty h3{margin:0;font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:620}
.gp-empty p{max-width:46ch;margin:7px auto 14px;color:var(--gp-muted);font-size:12px;line-height:1.7}
.gp-start-call{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:15px;background:linear-gradient(115deg,var(--gp-gold-soft),var(--gp-gold-faint) 65%)}
.gp-start-call h3{margin:0;font-size:13px;font-weight:680}
.gp-start-call p{margin:4px 0 0;color:var(--gp-muted);font-size:11px;line-height:1.65}
.gp-topology{
  position:relative;height:570px;min-height:570px;overflow:hidden;border:1px solid var(--gp-line);border-radius:20px;
  background:
    radial-gradient(circle at 50% 50%,color-mix(in srgb,var(--gp-gold) 13%,transparent),transparent 34%),
    repeating-radial-gradient(circle at 50% 50%,transparent 0 56px,color-mix(in srgb,var(--gp-gold) 7%,transparent) 57px 58px),
    color-mix(in srgb,var(--gp-surface) 66%,transparent);
}
.gp-topology::before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent 49.9%,var(--gp-line) 50%,transparent 50.1%),linear-gradient(0deg,transparent 49.9%,var(--gp-line) 50%,transparent 50.1%);opacity:.45;pointer-events:none}
.gp-topology-links{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.gp-topology-node{
  position:absolute;display:flex;flex-direction:column;gap:6px;width:184px;min-width:0;padding:12px;
  border:1px solid color-mix(in srgb,var(--seat-hue,var(--gp-muted)) 34%,var(--gp-line));border-radius:14px;color:var(--gp-ink);text-align:left;
  background:color-mix(in srgb,var(--gp-surface) 94%,var(--seat-hue,var(--gp-muted)) 6%);
  box-shadow:0 10px 28px var(--gp-shadow),inset 0 1px 0 var(--gp-shine);
  transform:translate(-50%,-50%);
  transition:transform 240ms var(--gp-ease),border-color 240ms var(--gp-ease),box-shadow 240ms var(--gp-ease),background 240ms var(--gp-ease);
}
.gp-topology-node:hover{z-index:2;border-color:var(--seat-hue,var(--gp-gold));background:color-mix(in srgb,var(--gp-surface) 92%,var(--seat-hue,var(--gp-gold)) 8%);transform:translate(-50%,-52%);box-shadow:0 14px 34px color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 16%,transparent)}
.gp-topology-node:active{transform:translate(-50%,-50%) scale(.985)}
.gp-topology-node.is-live{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-info)) 72%,var(--gp-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 13%,transparent),0 12px 30px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 15%,transparent)}
.gp-topology-node.is-chairman{left:50%;top:13%;width:168px;border-color:color-mix(in srgb,var(--gp-gold) 48%,var(--gp-line));background:linear-gradient(140deg,var(--gp-gold-soft),color-mix(in srgb,var(--gp-surface) 85%,var(--gp-gold) 5%))}
.gp-topology-node[data-pos="0"]{left:81%;top:24%}
.gp-topology-node[data-pos="1"]{left:81%;top:77%}
.gp-topology-node[data-pos="2"]{left:19%;top:77%}
.gp-topology-node[data-pos="3"]{left:19%;top:24%}
.gp-topology-node-head{display:flex;align-items:center;gap:7px;min-width:0}
.gp-topology-node-name{min-width:0;font-size:12px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp-topology-node-order{margin-left:auto;color:var(--gp-faint);font:600 9px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-topology-node-state{display:inline-flex;align-items:center;gap:4px;color:var(--gp-muted);font-size:9.5px}
.gp-topology-node-state i{width:5px;height:5px;border-radius:50%;background:var(--seat-hue,var(--gp-muted))}
.gp-topology-node.is-live .gp-topology-node-state{color:var(--seat-hue,var(--gp-info));font-weight:650}
.gp-topology-preview{min-height:18px;overflow:hidden;color:var(--gp-muted);font-size:10px;line-height:1.55;text-overflow:ellipsis;white-space:nowrap}
.gp-topology-context{display:flex;align-items:center;gap:7px;color:var(--gp-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp-topology-load{height:3px;flex:1;border-radius:3px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-topology-load i{display:block;height:100%;border-radius:inherit;background:var(--seat-hue,var(--gp-gold))}
.gp-topo-hub{
  position:absolute;left:50%;top:50%;width:258px;padding:17px 18px 15px;border:1px solid color-mix(in srgb,var(--gp-gold) 58%,var(--gp-line));border-radius:18px;
  color:var(--gp-ink);background:radial-gradient(180px 100px at 50% 0%,var(--gp-gold-soft),transparent 76%),color-mix(in srgb,var(--gp-surface) 90%,var(--gp-gold) 8%);
  box-shadow:0 0 0 5px var(--gp-gold-faint),0 18px 46px color-mix(in srgb,var(--gp-gold) 16%,transparent),inset 0 1px 0 var(--gp-shine);
  transform:translate(-50%,-50%);text-align:center;
}
.gp-topo-hub-title{display:flex;align-items:center;justify-content:center;gap:7px;color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:16px;font-weight:680}
.gp-topo-hub-live{margin-top:5px;color:var(--gp-muted);font-size:10px}
.gp-topo-hub-live.is-live{color:var(--gp-info);font-weight:650}
.gp-topo-hub-latest{margin:9px 0 0;padding:8px 9px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-muted);font-size:10px;line-height:1.55;background:color-mix(in srgb,var(--gp-surface) 54%,transparent);text-align:left}
.gp-topo-hub-counts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-top:9px}
.gp-topo-hub-counts span{padding:6px 4px;border:1px solid var(--gp-line);border-radius:8px;color:var(--gp-muted);font-size:9px}
.gp-topo-hub-counts b{display:block;margin-bottom:2px;color:var(--gp-ink);font-size:12px;font-variant-numeric:tabular-nums}
.gp-topo-hub-foot{margin-top:9px;color:var(--gp-faint);font-size:9.5px}
.gp-topo-link-live{stroke-dasharray:6 5;animation:gp-topo-dash 1.6s var(--gp-ease) infinite}
.gp-seat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.gp-seat-card{display:flex;flex-direction:column;min-width:0;padding:14px;border:1px solid var(--gp-line);border-radius:15px;background:color-mix(in srgb,var(--gp-surface) 70%,transparent);box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold));cursor:pointer;transition:transform 180ms var(--gp-ease),border-color 180ms var(--gp-ease),background 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp-seat-card:hover{border-color:color-mix(in srgb,var(--seat-hue,var(--gp-gold)) 44%,var(--gp-line));background:color-mix(in srgb,var(--gp-surface) 88%,var(--seat-hue,var(--gp-gold)) 5%);transform:translateY(-2px);box-shadow:inset 3px 0 0 var(--seat-hue,var(--gp-gold)),0 10px 24px var(--gp-shadow)}
.gp-seat-card:active{transform:translateY(0) scale(.993)}
.gp-seat-card:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:3px}
.gp-seat-card-head{display:flex;align-items:center;gap:9px;width:100%;min-width:0;color:inherit;text-align:left}
.gp-seat-card-copy{min-width:0;flex:1}
.gp-seat-card-copy strong{display:block;color:var(--seat-hue,var(--gp-ink));font-size:13px}
.gp-seat-card-copy small{display:block;margin-top:2px;color:var(--gp-muted);font-size:10px}
.gp-seat-card-arrow{color:var(--gp-faint);font-size:16px;transition:transform 180ms var(--gp-ease)}
.gp-seat-card:hover .gp-seat-card-arrow{color:var(--gp-gold-strong);transform:translate(2px,-2px)}
.gp-seat-card-metrics{display:flex;gap:5px;flex-wrap:wrap;margin-top:9px}
.gp-seat-card-preview{display:-webkit-box;margin-top:9px;overflow:hidden;color:var(--gp-muted);font-size:11.5px;line-height:1.65;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.gp-seat-card-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:11px;border-top:1px solid var(--gp-line);color:var(--gp-faint);font-size:9.5px}
.gp-seat-card-cta b{color:var(--gp-muted);font-size:10px;font-weight:600;white-space:nowrap}
.gp-seat-card:hover .gp-seat-card-cta b{color:var(--gp-ink)}
.gp-ledger-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}
.gp-ledger-stat{padding:10px 11px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 54%,transparent)}
.gp-ledger-stat b{display:block;font-size:18px;line-height:1;font-variant-numeric:tabular-nums}
.gp-ledger-stat span{display:block;margin-top:4px;color:var(--gp-muted);font-size:10px}
.gp-issue{padding:12px 0;border-top:1px solid var(--gp-line)}
.gp-issue:first-of-type{border-top:0;padding-top:0}
.gp-issue-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.gp-issue-id{font:650 10px/1 var(--font-mono,"JetBrains Mono",monospace)}
.gp-issue-summary{margin-top:6px;font-size:13px;line-height:1.65}
.gp-issue-meta{margin-top:4px;color:var(--gp-muted);font-size:10.5px}
.gp-issue details{margin-top:7px}
.gp-issue details summary{cursor:pointer;color:var(--gp-muted);font-size:10.5px}
.gp-audit{display:grid;grid-template-columns:88px minmax(0,1fr);gap:5px 12px;margin-top:9px;padding:10px 12px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 48%,transparent);font-size:11px;line-height:1.6}
.gp-audit dt{color:var(--gp-faint)}
.gp-audit dd{margin:0;color:var(--gp-ink);overflow-wrap:anywhere}
.gp-audit dd.is-missing{color:var(--gp-warn-label)}
.gp-receipt{padding:10px 0;border-top:1px solid var(--gp-line);font-size:11.5px;line-height:1.65}
.gp-receipt:first-of-type{border-top:0;padding-top:0}
.gp-receipt-status{font-size:10px;font-weight:650}
.gp-verdict{position:relative;overflow:hidden;padding:20px;border:1px solid color-mix(in srgb,var(--gp-gold) 46%,var(--gp-line));border-radius:18px;background:linear-gradient(145deg,var(--gp-gold-faint),var(--gp-panel) 42%);box-shadow:inset 0 1px 0 var(--gp-shine)}
.gp-verdict::before{content:'\u65AD';position:absolute;right:18px;top:14px;display:grid;place-items:center;width:42px;height:42px;border:1px solid color-mix(in srgb,var(--gp-gold) 36%,var(--gp-line));border-radius:14px 5px 14px 5px;color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:18px;background:var(--gp-gold-faint)}
.gp-verdict-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;max-width:calc(100% - 56px);margin-bottom:13px}
.gp-verdict-title{color:var(--gp-gold-strong);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:16px;font-weight:680}
.gp-verdict-summary{max-width:78ch;margin:0;font-size:15px;font-weight:520;line-height:1.85;white-space:pre-wrap;text-wrap:pretty}
.gp-recommendation{max-width:80ch;margin-top:12px;padding:12px 14px;border-left:2px solid var(--gp-gold);border-radius:0 10px 10px 0;background:var(--gp-gold-faint);font-size:13px;line-height:1.75;white-space:pre-wrap}
.gp-verdict-section{margin-top:16px;padding-top:13px;border-top:1px solid var(--gp-line)}
.gp-verdict-section h4{margin:0 0 8px;color:var(--gp-muted);font-size:10.5px;font-weight:680;letter-spacing:.06em}
.gp-verdict-row{padding:8px 0;border-top:1px solid var(--gp-line);font-size:12px;line-height:1.65}
.gp-verdict-row:first-of-type{border-top:0;padding-top:0}
.gp-action-card{padding:10px 11px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 54%,transparent)}
.gp-action-card+.gp-action-card{margin-top:7px}
.gp-action-card b{font-size:12.5px}
.gp-action-meta{display:flex;gap:5px 12px;flex-wrap:wrap;margin-top:6px;color:var(--gp-muted);font-size:10.5px;line-height:1.55}
.gp-signoff{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:15px;padding-top:14px;border-top:1px solid var(--gp-line)}
.gp-signoff>div{min-width:220px;flex:1}
.gp-drawer-layer{
  --gp-gold:var(--dsw-alias-brand-primary);
  --gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);
  --gp-muted:var(--dsw-alias-label-secondary);
  --gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);
  --gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);
  --gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);
  --gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);
  --gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);
  --gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);
  --gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);
  --gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);
  --gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);
  --gp-ease:cubic-bezier(.22,1,.36,1);
  position:fixed;inset:0;z-index:70;display:flex;justify-content:flex-end;background:var(--dsw-alias-bg-mask-1);animation:gp-fade 180ms var(--gp-ease) both;
}
.gp-drawer{display:flex;flex-direction:column;gap:12px;width:min(480px,96vw);height:100%;padding:20px;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-layout);box-shadow:-24px 0 70px var(--gp-shadow-strong);animation:gp-drawer-in 300ms var(--gp-ease) both}
.gp-drawer-head{display:flex;align-items:center;gap:10px;padding-bottom:13px;border-bottom:1px solid var(--gp-line)}
.gp-drawer-identity{min-width:0;flex:1}
.gp-drawer-identity strong{display:block;color:var(--seat-hue,var(--gp-ink));font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:650}
.gp-drawer-identity small{display:block;margin-top:3px;color:var(--gp-muted);font-size:10.5px}
.gp-drawer-tabs [role="tablist"]{display:flex;gap:3px;padding:3px;border:1px solid var(--gp-line);border-radius:11px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-drawer-tabs [role="tab"],.gp-drawer-tabs [role="tablist"] button{flex:1;min-height:34px;border:0;border-radius:8px;color:var(--gp-muted);background:transparent;font-size:11.5px}
.gp-drawer-tabs [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp-drawer-body{min-height:0;flex:1;overflow:auto;display:flex;flex-direction:column;gap:9px;padding-right:2px;scrollbar-width:thin}
.gp-track-card{overflow:hidden;border:1px solid var(--gp-line);border-radius:12px;background:var(--gp-surface)}
.gp-track-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:10px 12px;list-style:none;cursor:pointer;user-select:none;font-size:11px;background:var(--gp-panel)}
.gp-track-head:hover{background:var(--gp-hover)}
.gp-track-card[open] .gp-track-head{border-bottom:1px solid var(--gp-line)}
.gp-track-bar{width:78px;height:4px;margin-left:auto;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-track-bar i{display:block;height:100%;background:var(--seat-hue,var(--gp-ink))}
.gp-track-toggle{color:var(--gp-faint);font-size:9.5px}
.gp-track-body{padding:2px 12px 7px}
.gp-track-item{padding:7px 0;border-top:1px solid var(--gp-line);color:var(--gp-muted);font-size:11.5px;line-height:1.6;white-space:pre-wrap}
.gp-track-item:first-child{border-top:0}
.gp-metrics-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.gp-metric{padding:9px 8px;border:1px solid var(--gp-line);border-radius:9px;background:color-mix(in srgb,var(--gp-surface) 58%,transparent);text-align:center}
.gp-metric span{display:block;color:var(--gp-muted);font-size:9px}
.gp-metric b{display:block;margin-top:3px;font-size:12px;font-variant-numeric:tabular-nums}
.gp-context-table{width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums}
.gp-context-table th{padding:5px 7px 5px 0;color:var(--gp-faint);font-weight:600;text-align:left}
.gp-context-table td{padding:6px 7px 6px 0;border-top:1px solid var(--gp-line);color:var(--gp-muted)}
.gp-context-table td:first-child{color:var(--gp-ink)}
.gp-skeleton{display:flex;flex-direction:column;gap:12px}
.gp-skeleton-bar{height:12px;border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,var(--gp-ink) 6%,transparent),color-mix(in srgb,var(--gp-ink) 12%,transparent),color-mix(in srgb,var(--gp-ink) 6%,transparent));background-size:200% 100%;animation:gp-shimmer 1.5s var(--gp-ease) infinite}
.gp-skeleton-card{height:112px;border:1px solid var(--gp-line);border-radius:16px;background:color-mix(in srgb,var(--gp-surface) 46%,transparent)}
.gp-error-state{display:flex;align-items:flex-start;gap:11px;padding:15px 16px;border:1px solid color-mix(in srgb,var(--gp-danger) 36%,var(--gp-line));border-radius:14px;color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 6%,var(--gp-surface));font-size:12px;line-height:1.7}
.gp-fade-in{animation:gp-enter 320ms var(--gp-ease) both}
@keyframes gp-enter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes gp-fade{from{opacity:0}to{opacity:1}}
@keyframes gp-drawer-in{from{opacity:.7;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 48%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 8%,transparent)}}
@keyframes gp-topo-dash{to{stroke-dashoffset:-22}}
@keyframes gp-shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
@container gp-main (max-width:880px){
  .gp-welcome-hero{grid-template-columns:minmax(0,1fr);align-items:start;gap:28px}
  .gp-welcome-copy h1{max-width:720px}
  .gp-composer-layout{grid-template-columns:minmax(0,1fr);align-items:start}
  .gp-workspace-bar{grid-template-columns:auto minmax(0,1fr)}
  .gp-workspace-field{grid-column:1/-1}
  .gp-brief-grid{grid-template-columns:minmax(0,1fr)}
  .gp-record-head{flex-direction:column}
  .gp-record-actions{justify-content:flex-start;max-width:none}
  .gp-topology{height:auto;min-height:0;padding:18px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;background:radial-gradient(circle at 50% 25%,color-mix(in srgb,var(--gp-gold) 12%,transparent),transparent 46%),color-mix(in srgb,var(--gp-surface) 60%,transparent)}
  .gp-topology-links{display:none}
  .gp-topology-node,.gp-topo-hub{position:relative!important;left:auto!important;top:auto!important;width:auto!important;transform:none!important}
  .gp-topology-node:hover{transform:translateY(-2px)!important}
  .gp-topology-node:active{transform:scale(.985)!important}
  .gp-topology-node.is-chairman{grid-column:1/-1;justify-self:center;width:min(100%,320px)!important}
  .gp-topo-hub{grid-column:1/-1;grid-row:2;justify-self:center;width:min(100%,420px)!important}
  .gp-topology-node[data-pos="0"],.gp-topology-node[data-pos="1"],.gp-topology-node[data-pos="2"],.gp-topology-node[data-pos="3"]{grid-row:auto}
}
@container gp-main (max-width:620px){
  .gp-page-head{display:block}
  .gp-stage{grid-template-columns:minmax(0,1fr)}
  .gp-stage-step,.gp-stage-step+.gp-stage-step{padding:16px 0;border-left:0}
  .gp-stage-step+.gp-stage-step{border-top:1px solid var(--gp-line)}
  .gp-preview-grid,.gp-seat-grid,.gp-seat-checks,.gp-field-pair,.gp-brief-guards .gp-switches{grid-template-columns:minmax(0,1fr)}
  .gp-brief-facts{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-ops-row{align-items:stretch;flex-direction:column}
  .gp-ops-row>label{width:auto}
  .gp-ops-row .gp-select{width:100%}
  .gp-ops-row .gp-btn{width:100%}
  .gp-topology{grid-template-columns:minmax(0,1fr)}
  .gp-topology-node.is-chairman,.gp-topo-hub{grid-column:auto;width:100%!important}
  .gp-seat-grid{grid-template-columns:minmax(0,1fr)}
  .gp-ledger-summary{grid-template-columns:repeat(3,minmax(0,1fr))}
  .gp-audit{grid-template-columns:minmax(0,1fr);gap:1px}
  .gp-audit dd{margin-bottom:7px}
  .gp-metrics-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .gp-start-call{align-items:flex-start;flex-direction:column}
  .gp-compose-footer{align-items:stretch;flex-direction:column}
  .gp-compose-actions{width:100%}
  .gp-compose-actions .gp-btn{flex:1}
}
@media (min-width:981px){
  .gp-root.is-rail-collapsed{grid-template-columns:72px minmax(0,1fr)}
  .gp-root.is-rail-collapsed .gp-rail-head{flex-direction:column;gap:9px;padding:16px 8px 10px}
  .gp-root.is-rail-collapsed .gp-brand-copy{display:none}
  .gp-root.is-rail-collapsed .gp-rail-toggle{width:30px;height:30px;color:var(--gp-muted)}
  .gp-root.is-rail-collapsed .gp-rail-toggle .gp-fold-chevron{transform:rotate(225deg)}
  .gp-root.is-rail-collapsed .gp-rail-create{padding:0 10px 10px}
  .gp-root.is-rail-collapsed .gp-rail-create .gp-btn{width:44px;min-width:44px;min-height:44px;margin:0 auto;padding:0;border-radius:12px}
  .gp-root.is-rail-collapsed .gp-create-label{display:none}
  .gp-root.is-rail-collapsed .gp-rail-meta,
  .gp-root.is-rail-collapsed .gp-rail-scroll,
  .gp-root.is-rail-collapsed .gp-rail-roster{display:none}
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut{
    display:flex;align-items:center;flex-direction:column;gap:4px;width:46px;margin:3px auto 0;padding:9px 0;
    border:1px solid var(--gp-line);border-radius:10px;color:var(--gp-muted);background:var(--gp-raised);font-size:9px;
  }
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut:hover{color:var(--gp-ink);border-color:var(--gp-line-strong);background:var(--gp-hover)}
  .gp-root.is-rail-collapsed .gp-collapsed-shortcut b{color:var(--gp-gold-strong);font-size:10px;font-variant-numeric:tabular-nums}
  .gp-root.is-rail-collapsed .gp-collapsed-seats{display:flex;align-items:center;flex-direction:column;gap:8px;margin-top:auto;padding:12px 0 14px}
  .gp-root.is-rail-collapsed .gp-collapsed-seats-label{padding:2px 5px;border:1px solid var(--gp-line);border-radius:6px;color:var(--gp-muted);font-size:9px;font-variant-numeric:tabular-nums}
  .gp-root.is-rail-collapsed .gp-collapsed-seat{display:inline-flex}
}
@media (max-width:980px){
  .gp-root{display:block;height:100%;overflow:auto;border-radius:14px}
  .gp-rail{max-height:none;border-right:0;border-bottom:1px solid var(--gp-line);overflow:visible}
  .gp-rail-toggle{display:none}
  .gp-rail-head{padding:16px 16px 11px}
  .gp-rail-create{padding:0 16px 10px}
  .gp-rail-meta{padding-bottom:10px}
  .gp-rail-scroll{max-height:190px;padding-bottom:8px}
  .gp-session-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-rail-roster{display:none}
  .gp-main{overflow:visible;padding:17px 16px 28px}
  .gp-main-top{margin-bottom:12px}
  .gp-viewbar{top:-17px}
}
@media (max-width:720px){
  .gp-rail{display:grid;grid-template-columns:minmax(0,1fr) auto}
  .gp-rail-head{grid-column:1;padding:12px 10px 9px 14px}
  .gp-rail-create{grid-column:2;align-self:center;padding:0 12px 0 0}
  .gp-rail-create .gp-btn{padding:0 12px}
  .gp-rail-meta{grid-column:1/-1;padding:0 14px 8px}
  .gp-rail-scroll{grid-column:1/-1;max-height:176px;padding:0 8px 8px}
  .gp-session-list,.gp-roster{grid-template-columns:minmax(0,1fr)}
  .gp-rail-roster{display:none}
  .gp-root{padding:0}
  .gp-main-top .gp-crumbs span:last-child{display:none}
  .gp-record-actions{width:100%}
  .gp-record-actions>button,.gp-record-actions .gp-btn{flex:1 1 auto}
  .gp-viewbar{position:static;padding-top:3px}
  .gp-welcome-copy h1{font-size:36px}
}
@media (prefers-reduced-motion:reduce){
  .gp-root *,.gp-root *::before,.gp-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}
}
`;
var MONOGRAM = { codex: "Co", gaea: "Ga", grok: "Gr", zcode: "Zc", chairman: "\u4E3B", user: "\u4F60" };
var monogramOf = (id) => MONOGRAM[id] || String(id[0] || "?").toUpperCase();
function SeatMedal({ seatId, size, live }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "span",
    {
      className: "gp-medal" + (size === "sm" ? " sm" : "") + (live ? " live" : ""),
      style: { "--seat-hue": SEAT_HUE[seatId] || "var(--gp-muted)" },
      children: monogramOf(seatId)
    }
  );
}
async function api(endpoint, payload = {}) {
  const res = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload })
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.ok !== true) {
    throw new Error(body && body.error && body.error.message || "HTTP " + res.status);
  }
  return body.value;
}
var fmtTime = (ts) => {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  const year = d.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : d.getFullYear() + "/";
  return `${year}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
var fmtDur = (ms) => {
  const s = Math.max(0, Math.round(ms / 1e3));
  if (s < 90) return s + " \u79D2";
  return Math.floor(s / 60) + " \u5206 " + s % 60 + " \u79D2";
};
var fmtTokens = (n) => {
  if (n == null) return "\u2014";
  if (n >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, "") + " \u4E07";
  return String(n);
};
var cleanMarkdownLine = (line) => line.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").replace(/^>\s*/, "").replace(/\*\*/g, "").replace(/`/g, "").trim();
var plainPreview = (text, max) => {
  const clean = text.split(/\r?\n/).map((line) => cleanMarkdownLine(line.trim())).filter(Boolean).join(" ");
  return clean.length > max ? clean.slice(0, max) + "\u2026" : clean;
};
var readPantheonWorkspaces = () => {
  const fn = window.__gaeaPantheonWorkspaces;
  if (typeof fn !== "function") return [];
  try {
    return fn();
  } catch {
    return [];
  }
};
function Composer({ onDone, onCancel, seatRows }) {
  const [title, setTitle] = (0, import_react.useState)("");
  const [context, setContext] = (0, import_react.useState)("");
  const [successCriteria, setSuccessCriteria] = (0, import_react.useState)("");
  const [materials, setMaterials] = (0, import_react.useState)("");
  const [rounds, setRounds] = (0, import_react.useState)(4);
  const [seats, setSeats] = (0, import_react.useState)(["codex", "gaea", "grok", "zcode"]);
  const [chairman, setChairman] = (0, import_react.useState)("codex");
  const [workspaces, setWorkspaces] = (0, import_react.useState)(() => readPantheonWorkspaces());
  const [workspaceId, setWorkspaceId] = (0, import_react.useState)(() => {
    const rows = readPantheonWorkspaces();
    return (rows.find((w) => w.assigned) || rows[0])?.workspaceId || "";
  });
  const [mode, setMode] = (0, import_react.useState)("roundtable");
  const [path, setPath] = (0, import_react.useState)("independent");
  const [budgetMinutes, setBudgetMinutes] = (0, import_react.useState)(0);
  const [pauseEachRound, setPauseEachRound] = (0, import_react.useState)(false);
  const [untilConsensus, setUntilConsensus] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    let cancelled = false;
    let timer = 0;
    const sync = () => {
      const rows = readPantheonWorkspaces();
      if (!rows.length || cancelled) return false;
      setWorkspaces(rows);
      setWorkspaceId((cur) => cur && rows.some((w) => w.workspaceId === cur) ? cur : (rows.find((w) => w.assigned) || rows[0]).workspaceId);
      return true;
    };
    if (sync()) return () => {
      cancelled = true;
    };
    timer = window.setInterval(() => {
      if (sync()) window.clearInterval(timer);
    }, 300);
    const stop = window.setTimeout(() => window.clearInterval(timer), 6e3);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, []);
  const toggleSeat = (id, on) => {
    if (on) {
      if (seats.includes(id)) return;
      const next2 = [...seats, id];
      setSeats(next2);
      if (!chairman || !next2.includes(chairman)) setChairman(next2.includes("codex") ? "codex" : next2[0] || "");
      return;
    }
    const next = seats.filter((x) => x !== id);
    setSeats(next);
    if (chairman === id) setChairman(next.includes("codex") ? "codex" : next[0] || "");
  };
  const moveSeat = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= seats.length) return;
    const next = [...seats];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    setSeats(next);
  };
  const seatLabel = (id) => {
    const row = seatRows.find((s) => s.id === id);
    return row ? row.name : id === "codex" ? "Codex" : id === "gaea" ? "Gaea" : id === "grok" ? "Grok" : id === "zcode" ? "ZCode" : id;
  };
  const submit = async () => {
    if (!title.trim() || busy || seats.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const list = materials.split(/^\s*---\s*$/m).map((block) => block.trim()).filter(Boolean).map((block) => {
        const lines = block.split("\n");
        const head = /^名[:：]\s*(.+)$/.exec(lines[0] || "");
        return head ? { name: head[1].trim(), content: lines.slice(1).join("\n").trim() } : { name: "\u6750\u6599", content: block };
      });
      const pickedWorkspace2 = workspaces.find((w) => w.workspaceId === workspaceId);
      const chair = seats.includes(chairman) ? chairman : seats.includes("codex") ? "codex" : seats[0] || "";
      const out = await api("start", {
        title,
        context,
        successCriteria,
        materials: list,
        rounds,
        seats,
        chairman: chair,
        workspaceId: pickedWorkspace2?.workspaceId || "",
        workspaceTitle: pickedWorkspace2?.title || "",
        mode,
        path,
        budgetMinutes,
        pauseEachRound,
        untilConsensus
      });
      onDone(out.session.id);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  const effectiveChair = seats.includes(chairman) ? chairman : seats.includes("codex") ? "codex" : seats[0] || "";
  const pickedWorkspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const filledExtras = [context, successCriteria, materials].filter((value) => value.trim()).length;
  const guardCount = Number(pauseEachRound) + Number(untilConsensus);
  const modeText = { roundtable: "\u5706\u684C\u4F1A\u8BCA", inquiry: "\u5B9A\u5411\u8D28\u8BE2", redteam: "\u7EA2\u961F\u8BC4\u5BA1" }[mode] || mode;
  const pathText = { independent: "\u72EC\u7ACB\u5F00\u573A", round_robin: "\u5706\u684C\u63A5\u529B", blind: "\u4E92\u76F2\u9A73\u8BBA" }[path] || path;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-view gp-fade-in", "data-testid": "gp-composer", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-page-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "\u65B0\u5EFA\u8BAE\u4E8B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { className: "gp-serif", children: "\u7ACB\u9898\u5377" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u628A\u95EE\u9898\u3001\u8FB9\u754C\u4E0E\u6210\u529F\u6807\u51C6\u8BF4\u6E05\u3002\u56DB\u5E2D\u53EA\u56F4\u7ED5\u8FD9\u4E00\u5377\u8BAE\u4E8B\uFF0C\u540E\u7EED\u6BCF\u4E2A\u5224\u65AD\u90FD\u80FD\u56DE\u5230\u4F60\u5199\u4E0B\u7684\u76EE\u6807\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", children: "\u672C\u673A\u8BAE\u4E8B \xB7 \u4EBA\u5DE5\u4E3B\u6301" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-workspace-bar", "aria-label": "\u5DE5\u4F5C\u7A7A\u95F4", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-workspace-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-workspace-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "Workspace" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { title: pickedWorkspace?.path || "", children: pickedWorkspace?.path || "\u9009\u62E9\u672C\u573A\u8BAE\u4E8B\u5F52\u6863\u6240\u5C5E\u7684\u5DE5\u4F5C\u7A7A\u95F4" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-workspace-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-sr-only", children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "select",
          {
            "data-testid": "gp-workspace",
            className: "gp-select",
            value: workspaceId,
            onChange: (e) => setWorkspaceId(e.target.value),
            disabled: !workspaces.length,
            "aria-label": "\u5DE5\u4F5C\u7A7A\u95F4",
            children: workspaces.length ? workspaces.map((w) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: w.workspaceId, children: [
              w.title || w.path || w.workspaceId,
              w.assigned ? " \xB7 \u4F17\u795E\u6BBF" : ""
            ] }, w.workspaceId)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u6682\u65E0\u53EF\u7528\u5DE5\u4F5C\u7A7A\u95F4\uFF08\u4F7F\u7528\u9ED8\u8BA4\u5F52\u5C5E\uFF09" })
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-composer-layout", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-paper gp-compose-paper", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-field gp-topic-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { htmlFor: "gp-topic", children: [
            "\u8BAE\u9898 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u4E00\u53E5\u8BDD\uFF0C\u5FC5\u987B\u80FD\u5224\u65AD\u662F\u5426\u56DE\u7B54" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "textarea",
            {
              id: "gp-topic",
              "data-testid": "gp-topic",
              value: title,
              rows: 3,
              onChange: (event) => setTitle(event.target.value),
              placeholder: "\u4F8B\u5982\uFF1A\u662F\u5426\u5E94\u91C7\u7528\u65B0\u7684\u9020\u4EF7\u53D6\u8D39\u53E3\u5F84\uFF1F"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-brief-section", "data-testid": "gp-brief-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-brief-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "Additional Brief" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "gp-serif", children: "\u8865\u5145\u8BAE\u9898\u7B80\u62A5" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: filledExtras ? `${filledExtras}/3 \u5DF2\u586B\u5199` : "\u53EF\u9009 \xB7 3 \u9879" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brief-fields", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { htmlFor: "gp-context", children: [
                "\u80CC\u666F\u4E0E\u7EA6\u675F ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u8BA9\u5E2D\u4F4D\u77E5\u9053\u6240\u5904\u73B0\u573A" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "textarea",
                {
                  id: "gp-context",
                  "data-testid": "gp-context",
                  value: context,
                  rows: 3,
                  onChange: (e) => setContext(e.target.value),
                  placeholder: "\u53EF\u9009\u3002\u5199\u6E05\u73B0\u72B6\u3001\u9650\u5236\u3001\u5DF2\u77E5\u4E8B\u5B9E\uFF0C\u4EE5\u53CA\u54EA\u4E9B\u5185\u5BB9\u4E0D\u5728\u672C\u6B21\u8BA8\u8BBA\u8303\u56F4\u5185\u3002"
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { htmlFor: "gp-success", children: [
                "\u6210\u529F\u6807\u51C6 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u4E00\u884C\u4E00\u6761\uFF0C\u7EC8\u5C40\u4F1A\u9010\u6761\u6838\u5BF9" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "textarea",
                {
                  id: "gp-success",
                  value: successCriteria,
                  rows: 3,
                  onChange: (e) => setSuccessCriteria(e.target.value),
                  placeholder: "\u53E3\u5F84\u53EF\u6267\u884C\n\u5173\u952E\u7ED3\u8BBA\u6709\u4F9D\u636E"
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { htmlFor: "gp-materials", children: [
                "\u6750\u6599 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u7528\u5355\u72EC\u4E00\u884C --- \u5206\u5757\uFF1B\u5757\u9996\u53EF\u5199\u300C\u540D\uFF1Axxx\u300D" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "textarea",
                {
                  id: "gp-materials",
                  value: materials,
                  rows: 4,
                  onChange: (e) => setMaterials(e.target.value),
                  placeholder: "\u540D\uFF1A\u6D4B\u7B97\u5E95\u7A3F\n\u7C98\u8D34\u539F\u6587\u6216\u5173\u952E\u6570\u636E\n---\n\u540D\uFF1A\u73B0\u884C\u53E3\u5F84\n\u7C98\u8D34\u53E6\u4E00\u4EFD\u6750\u6599"
                }
              )
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-brief-guards", "data-testid": "gp-brief-guards", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-brief-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "Human Gates" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "gp-serif", children: "\u505C\u8F66\u4E0E\u6536\u53E3" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: guardCount ? `${guardCount} \u9879\u5DF2\u5F00` : "\u9ED8\u8BA4\u4E0D\u542F\u7528" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-switches", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-switch-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Checkbox, { checked: pauseEachRound, label: "\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF08\u51B3\u7B56\u95E8\uFF09", onChange: setPauseEachRound }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-switch-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Checkbox, { checked: untilConsensus, label: "\u5171\u8BC6\u505C\u673A\uFF08\u5168\u5458\u4E00\u81F4\u4E14\u65E0\u5269\u4F59\u5206\u6B67\u624D\u6536\u53E3\uFF09", onChange: setUntilConsensus }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gp-truth-note", children: "\u5F00\u542F\u5171\u8BC6\u505C\u673A\u540E\uFF0C\u672A\u8FBE\u4E00\u81F4\u65F6\u4E3B\u5E2D\u4E0D\u80FD\u76F4\u63A5\u6536\u53E3\uFF1B\u82E5\u5DF2\u65E0\u65B0\u7684\u53EF\u6267\u884C\u6838\u9A8C\u52A8\u4F5C\uFF0C\u6216\u8F6E\u6B21\u7528\u5C3D\uFF0C\u624D\u53EF\u5E26\u7F3A\u53E3\u8BF4\u660E\u6536\u53E3\u5E76\u6807\u8BB0\u4E3A\u90E8\u5206\u5171\u8BC6\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-compose-footnote", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6750\u6599\u4E0E\u6B63\u6587\u53EA\u8FDB\u5165\u672C\u673A\u4F17\u795E\u6BBF\u6863\u6848\u3002\u6CA1\u6709\u63D0\u4F9B\u7684\u4F9D\u636E\u4E0D\u4F1A\u7531\u5E2D\u4F4D\u4EE3\u5199\uFF1B\u7EC8\u5C40\u4F1A\u5982\u5B9E\u6807\u6CE8\u7F3A\u53E3\u3002" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gp-paper gp-config-paper", "aria-label": "\u8BAE\u4E8B\u914D\u7F6E", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-config-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "Council Setup" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "gp-serif", children: "\u8BAE\u4E8B\u914D\u7F6E" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-badges", "aria-hidden": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              seats.length,
              " \u5E2D"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              rounds,
              " \u8F6E"
            ] }),
            guardCount ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              guardCount,
              " \u9053\u95F8"
            ] }) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-config-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-title", children: [
            "\u53C2\u4F1A\u5E2D\u4F4D ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              "01 \xB7 ",
              seats.length,
              "/",
              [...seatRows].length || 4
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-seat-checks", children: seatRows.map((sr) => {
            const on = seats.includes(sr.id);
            return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "div",
              {
                className: "gp-seat-check" + (on ? "" : " is-off"),
                title: sr.available ? sr.detail || sr.model : sr.reason || "\u4E0D\u53EF\u7528",
                children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  import_dsh_client_ui_primitives.Checkbox,
                  {
                    checked: on,
                    label: sr.name + "\u5E2D",
                    title: sr.available ? sr.detail || sr.model : sr.reason || "\u4E0D\u53EF\u7528",
                    onChange: (next) => toggleSeat(sr.id, next)
                  }
                )
              },
              sr.id
            );
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-config-control gp-chair-control", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4E3B\u5E2D\uFF08\u8F6E\u95F4\u6C47\u603B\u5E2D\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "select",
              {
                "data-testid": "gp-chairman",
                className: "gp-select",
                value: seats.includes(chairman) ? chairman : seats.includes("codex") ? "codex" : seats[0] || "",
                onChange: (e) => setChairman(e.target.value),
                disabled: !seats.length,
                "aria-label": "\u4E3B\u5E2D",
                children: seats.map((id) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: id, children: [
                  seatLabel(id),
                  " \u5E2D \xB7 \u8D1F\u8D23\u6C47\u603B"
                ] }, id))
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-field-help", children: "\u4E3B\u5E2D\u8D1F\u8D23\u8F6E\u95F4\u5C0F\u7ED3\u3001\u5BF9\u9F50\u5224\u5B9A\u4E0E\u4E0B\u8F6E\u6D3E\u5DE5\uFF1B\u5176\u4ED6\u5E2D\u4F4D\u7167\u5E38\u72EC\u7ACB\u53D1\u8A00\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-config-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-title", children: [
            "\u53D1\u8A00\u987A\u5E8F ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "02 \xB7 \u7B2C 1 \u4F4D\u8D77" })
          ] }),
          seats.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", { className: "gp-order-list", "data-testid": "gp-order-list", children: seats.map((id, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { className: "gp-order-item", "data-testid": "gp-order-" + id, style: { "--seat-hue": SEAT_HUE[id] || "var(--gp-muted)" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-order-no", children: String(index + 1).padStart(2, "0") }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: id, size: "sm" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-order-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: seatLabel(id) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                index === 0 ? "\u672C\u8F6E\u9996\u4F4D" : `\u672C\u8F6E\u7B2C ${index + 1} \u4F4D`,
                chairman === id ? " \xB7 \u4E3B\u5E2D" : ""
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-order-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  className: "gp-order-move",
                  "data-testid": "gp-order-up-" + id,
                  "aria-label": `${seatLabel(id)}\u524D\u79FB`,
                  title: "\u524D\u79FB",
                  disabled: index === 0 || busy,
                  onClick: () => moveSeat(index, -1),
                  children: "\u2191"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "button",
                {
                  type: "button",
                  className: "gp-order-move",
                  "data-testid": "gp-order-down-" + id,
                  "aria-label": `${seatLabel(id)}\u540E\u79FB`,
                  title: "\u540E\u79FB",
                  disabled: index === seats.length - 1 || busy,
                  onClick: () => moveSeat(index, 1),
                  children: "\u2193"
                }
              )
            ] })
          ] }, id)) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-order-empty", children: "\u81F3\u5C11\u9009\u62E9\u4E00\u4F4D\u4E0A\u573A\u5E2D\u4F4D\u540E\uFF0C\u624D\u80FD\u5B89\u6392\u53D1\u8A00\u987A\u5E8F\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-field-help", children: "\u540E\u7EED\u8F6E\u6B21\u987A\u79FB\u9996\u4F4D\uFF1B\u4E3B\u5E2D\u4ECD\u6309\u53C2\u4F1A\u5E2D\u6B63\u5E38\u53D1\u8A00\uFF0C\u4E0D\u6324\u51FA\u540D\u518C\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-config-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-title", children: [
            "\u8BAE\u4E8B\u65B9\u6CD5 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "03 \xB7 \u5F62\u6001 \xD7 \u8DEF\u5F84" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-config-control", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F62\u6001" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: mode, onChange: (e) => setMode(e.target.value), className: "gp-select", "aria-label": "\u8BAE\u4E8B\u5F62\u6001", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "roundtable", children: "\u5706\u684C\u4F1A\u8BCA" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "inquiry", children: "\u5B9A\u5411\u8D28\u8BE2" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "redteam", children: "\u7EA2\u961F\u8BC4\u5BA1" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-config-control", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8DEF\u5F84" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", { value: path, onChange: (e) => setPath(e.target.value), className: "gp-select", "aria-label": "\u8BAE\u4E8B\u8DEF\u5F84", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "independent", children: "\u72EC\u7ACB\u5F00\u573A" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "round_robin", children: "\u5706\u684C\u63A5\u529B" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "blind", children: "\u4E92\u76F2\u9A73\u8BBA" })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-config-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-config-control", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8F6E\u6570\u4E0A\u9650" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "input",
                {
                  className: "gp-number",
                  type: "number",
                  min: 1,
                  max: 20,
                  value: rounds,
                  onChange: (e) => setRounds(Math.min(Math.max(Number(e.target.value) || 4, 1), 20))
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp-config-control", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5899\u949F\u9884\u7B97\uFF08\u5206\u949F\uFF0C0 \u4E3A\u4E0D\u9650\uFF09" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "input",
                {
                  className: "gp-number",
                  type: "number",
                  min: 0,
                  max: 720,
                  value: budgetMinutes,
                  onChange: (e) => setBudgetMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))
                }
              )
            ] })
          ] })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "gp-compose-footer", "data-testid": "gp-compose-footer", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-compose-summary", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-compose-summary-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: seats.length }),
          " \u5E2D\u51C6\u5907\u5C31\u7EEA"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-compose-summary-chips", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: pickedWorkspace?.title || pickedWorkspace?.path || "\u9ED8\u8BA4\u5DE5\u4F5C\u7A7A\u95F4" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u4E3B\u5E2D ",
            seatLabel(effectiveChair) || "\u672A\u9009"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            modeText,
            " \xB7 ",
            pathText
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            rounds,
            " \u8F6E",
            Number(budgetMinutes) > 0 ? ` \xB7 ${budgetMinutes} \u5206\u9884\u7B97` : ""
          ] })
        ] })
      ] }),
      error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice gp-notice--danger", role: "alert", children: error }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-compose-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-btn gp-compose-cancel", onClick: onCancel, disabled: busy, children: "\u53D6\u6D88" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-btn is-primary gp-compose-go", onClick: () => void submit(), disabled: !title.trim() || seats.length === 0 || busy, children: busy ? "\u5EFA\u6863\u4E2D\u2026" : "\u5EFA\u6863\u5E76\u5F00\u573A" })
      ] })
    ] })
  ] });
}
function Roster({ seats }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-roster", "data-testid": "gp-roster", children: seats.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "div",
    {
      "data-testid": "gp-seat",
      className: "gp-seat-roster" + (s.available ? "" : " is-off"),
      title: s.available ? s.detail || s.model : s.reason || "\u4E0D\u53EF\u7528",
      style: {
        "--seat-hue": SEAT_HUE[s.id] || "var(--gp-muted)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: s.id, size: "sm" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-roster-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-roster-name", children: [
            s.name,
            "\u5E2D"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-roster-model", children: s.available ? s.model : s.reason || "\u4E0D\u53EF\u7528" })
        ] })
      ]
    },
    s.id
  )) });
}
function ProtocolChips({ p }) {
  const chips = [];
  if (p.discussionAct) chips.push({ text: ACT_LABEL[p.discussionAct] || p.discussionAct + (p.targetContributionId ? " \u2192 " + p.targetContributionId : ""), hue: "var(--dsw-alias-state-done-primary)" });
  if (p.confidence) chips.push({ text: "\u7F6E\u4FE1\u5EA6 " + p.confidence, hue: p.confidence.startsWith("\u672A\u9A8C\u8BC1") ? "var(--dsw-alias-state-warn-primary)" : "var(--dsw-alias-state-success-primary)" });
  if (p.consensus) chips.push({ text: p.consensus === "yes" ? "\u5171\u8BC6\uFF1A\u4E00\u81F4" : "\u5171\u8BC6\uFF1A\u4ECD\u6709\u5206\u6B67", hue: p.consensus === "yes" ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-state-warn-primary)" });
  if (p.residual && !["\u65E0", "\u6CA1\u6709", "none", "no", "\u65E0\u5206\u6B67", "\u65E0\u5269\u4F59\u5206\u6B67"].includes(String(p.residual).trim())) chips.push({ text: "\u5269\u4F59\u5206\u6B67", hue: "var(--dsw-alias-state-error-primary)" });
  if (p.responseVerdict) chips.push({ text: "\u56DE\u5E94\uFF1A" + { accept: "\u63A5\u53D7", partial: "\u90E8\u5206\u63A5\u53D7", reject: "\u62D2\u7EDD" }[p.responseVerdict], hue: "var(--dsw-alias-state-business-primary)" });
  if (chips.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-protocol", children: chips.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { "--chip-hue": c.hue }, children: c.text }, i)) });
}
function ChairExtras({ c, seatName }) {
  const decisionLabel = c.chairDecision ? CHAIR_DECISION_LABEL[c.chairDecision.status] : "";
  if (!(c.chairAssignments || []).length && !c.chairAlignment && !decisionLabel) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-chair-extra", children: [
    c.chairAlignment ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip " + (c.chairAlignment === "drift" ? "" : "is-warm"), style: { marginRight: 6, color: c.chairAlignment === "drift" ? "var(--dsw-alias-state-error-primary)" : void 0 }, children: ALIGN_LABEL[c.chairAlignment] || c.chairAlignment }),
      c.chairDriftNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-muted", children: c.chairDriftNote }) : null
    ] }) : null,
    (c.chairAssignments || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { className: "gp-muted", children: "\u4E3B\u5E2D\u6D3E\u5DE5" }),
      c.chairAssignments.map((a, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { paddingLeft: 10 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { color: SEAT_HUE[a.agentId] || "var(--gp-muted)", fontWeight: 600 }, children: seatName(a.agentId) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
          " \u2192 ",
          a.instruction
        ] })
      ] }, i))
    ] }) : null,
    decisionLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { color: "var(--dsw-alias-state-warn-label)" }, children: [
      "\u4E3B\u5E2D\u7EC8\u5C40\u4FE1\u53F7\uFF1A",
      decisionLabel,
      c.chairDecision?.detail ? " \u2192 " + c.chairDecision.detail : ""
    ] }) : null
  ] });
}
function ContributionCard({ c, live, seatName }) {
  const hue = SEAT_HUE[c.seatId] || "var(--gp-muted)";
  const phaseLabel = c.phase === "moderation" ? "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A" : "\u8BA8\u8BBA";
  const shouldFold = !live && (c.content.length > 180 || c.content.split(/\r?\n/).length > 4);
  const [expanded, setExpanded] = (0, import_react.useState)(false);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp-contribution", "data-testid": "gp-contribution", style: { "--seat-hue": hue }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-contribution-meta", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: c.seatId, size: "sm" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-contribution-seat", children: c.seatName }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
        c.round > 0 ? `\u7B2C ${c.round} \u8F6E` : "\u5B9E\u65F6",
        " \xB7 ",
        phaseLabel
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { dateTime: new Date(c.createdAt).toISOString(), children: fmtTime(c.createdAt) }),
      c.usage && (c.usage.inputTokens || c.usage.outputTokens) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-cost", children: [
        "tokens \u2191",
        fmtTokens(c.usage.inputTokens),
        " \u2193",
        fmtTokens(c.usage.outputTokens),
        c.usage.cacheReadTokens ? `\uFF08\u7F13\u5B58 ${fmtTokens(c.usage.cacheReadTokens)}\uFF09` : "",
        c.durationMs ? ` \xB7 ${fmtDur(c.durationMs)}` : ""
      ] }) : c.durationMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-cost", children: [
        "\u7528\u65F6 ",
        fmtDur(c.durationMs)
      ] }) : null,
      c.archiveFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", title: c.archiveFile, children: "\u5168\u6587\u5DF2\u5F52\u6863" }) : null
    ] }),
    live ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-live-buffer", "data-testid": "gp-live-buffer", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-live-label", children: "\u25CF \u53D1\u8A00\u4E2D\u2026" }),
      live.slice(-1600)
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      shouldFold && !expanded ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gp-contribution-preview", children: plainPreview(c.content, 220) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-contribution-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { text: c.content, labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) }),
      shouldFold ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "gp-fold-btn",
          "aria-expanded": expanded,
          "data-testid": "gp-contribution-fold",
          onClick: () => setExpanded((v) => !v),
          children: expanded ? "\u6536\u8D77" : "\u5C55\u5F00\u5168\u6587"
        }
      ) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProtocolChips, { p: c.protocol }),
      c.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice gp-notice--danger", style: { marginTop: 8, padding: "8px 10px" }, children: [
        "\u6267\u884C\u5F02\u5E38\uFF1A",
        c.error
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChairExtras, { c, seatName }),
      c.protocol?.needsInput ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-truth-note", style: { marginTop: 8 }, children: [
        "NEEDS INPUT\uFF1A",
        c.protocol.needsInput.question
      ] }) : null
    ] })
  ] });
}
function UserNoteCard({ n, seatName }) {
  const head = n.kind === "answer" ? "\u4F60\uFF08\u56DE\u7B54\u63D0\u95EE\uFF09" : n.kind === "ask" ? `\u4F60\u70B9\u540D\u95EE ${n.targetSeat ? seatName(n.targetSeat) : "\u5168\u573A"}` : n.kind === "gate" ? "\u4F60\uFF08\u653E\u884C\u51B3\u7B56\u95E8\uFF09" : "\u4F60\uFF08\u63D2\u8BDD\uFF09";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp-user-note", "data-testid": "gp-user-note", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: head }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        fmtTime(n.createdAt),
        n.deliveredRound ? ` \xB7 \u7B2C ${n.deliveredRound} \u8F6E\u9001\u8FBE` : ""
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: n.text })
  ] });
}
function PhaseTrack({ session }) {
  const cs = session.contributions || [];
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0);
  const hasOpening = cs.some((c) => c.phase === "opening");
  const done = session.status === "completed";
  const pct = done ? 100 : Math.min(100, Math.round(maxRound / Math.max(1, session.config.rounds) * 100));
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-phase", "data-testid": "gp-phase", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-muted", children: "\u8BAE\u7A0B" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip " + (hasOpening ? "is-warm" : ""), style: hasOpening ? { color: "var(--dsw-alias-state-success-primary)" } : void 0, children: hasOpening ? "\u5F00\u573A\u5B8C\u6210" : "\u5F85\u5F00\u573A" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-phase-track", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { transform: `scaleX(${pct / 100})`, background: done ? "var(--dsw-alias-state-success-primary)" : void 0 } }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-muted", children: done ? "\u5DF2\u6536\u53E3" : maxRound > 0 ? `\u8BA8\u8BBA ${maxRound}/${session.config.rounds} \u8F6E` : `\u8F6E\u6570\u4E0A\u9650 ${session.config.rounds}` })
  ] });
}
function StopBanner({ stop, session }) {
  if (!stop || !ACTIVE_STATUSES.includes(session.status)) return null;
  const idleMs = Date.now() - (session.updatedAt || session.createdAt);
  const stale = session.status === "running" && idleMs > 12e4;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice gp-notice--warn", "data-testid": "gp-stop", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-head", style: { color: "var(--dsw-alias-state-warn-label)" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u505C\u673A\u4FE1\u53F7" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", children: stop.untilConsensus ? "\u5171\u8BC6\u505C\u673A" : "\u8F6E\u6B21\u9884\u7B97" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: stop.consensusReached ? `\u7B2C ${stop.round} \u8F6E\u5168\u5458\u5171\u8BC6\u8FBE\u6210` : `\u7B2C ${stop.round} \u8F6E\u672A\u8FBE\u5168\u5458\u4E00\u81F4` }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-muted", children: stop.didRemaining > 0 ? `\u5269\u4F59\u53EF\u6267\u884C\u6838\u9A8C ${stop.didRemaining} \u9879\uFF08${(stop.didLabels || []).join("\u3001")}\uFF09` : "\u65E0\u672A\u6D88\u8D39\u7684\u6838\u9A8C\u52A8\u4F5C" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-body", children: stop.hint }),
    stale ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-body", style: { color: "var(--dsw-alias-state-warn-label)" }, "data-testid": "gp-stale", children: [
      "\u5DF2 ",
      Math.round(idleMs / 1e3),
      " \u79D2\u65E0\u65B0\u52A8\u9759\uFF08\u6700\u540E\u52A8\u9759 ",
      fmtTime(session.updatedAt || session.createdAt),
      "\uFF09\u2014\u2014\u5E2D\u4F4D\u53EF\u80FD\u4ECD\u5728\u957F\u8F93\u51FA\uFF0C\u4E5F\u53EF\u80FD\u5DF2\u9759\u9ED8\u5361\u4F4F\uFF1B\u6D3B\u6027\u672A\u77E5\uFF0C\u4E0D\u66FF\u8FDB\u7A0B\u62C5\u4FDD\u3002"
    ] }) : null
  ] });
}
function LedgerItem({ i }) {
  const hue = ISSUE_STATUS_HUE[i.status] || MUTED;
  const auditRows = [
    { k: "\u4F9D\u636E", v: i.evidence || (i.status === "resolved" ? i.resolutionEvidence : "") },
    { k: "\u7FFB\u8F6C\u6761\u4EF6", v: i.flipCondition },
    { k: "\u4E0B\u4E00\u6B65\u6838\u9A8C", v: i.verification },
    { k: "\u5904\u7F6E", v: i.disposition },
    { k: "\u56DE\u5E94\u7ED3\u8BBA", v: i.responseVerdict ? { accept: "\u63A5\u53D7", partial: "\u90E8\u5206\u63A5\u53D7", reject: "\u62D2\u7EDD" }[i.responseVerdict] || i.responseVerdict : "" },
    { k: "\u56DE\u5E94\u4F9D\u636E", v: i.responseEvidence },
    { k: "\u5BF9\u8C61", v: i.targetContributionId },
    { k: "\u547D\u9898", v: i.challengedClaim },
    { k: "\u4E3B\u5F20\u65B9", v: (i.claimSeatNames || []).join("\u3001") },
    { k: "\u5F02\u8BAE\u65B9", v: (i.dissentSeatNames || []).join("\u3001") || i.seatName },
    { k: "\u6700\u540E\u51FA\u73B0", v: i.lastSeenIn ? "\u7B2C " + i.lastSeenIn + " \u8F6E" : "" }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp-issue", "data-testid": "gp-issue", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-issue-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-issue-id", children: i.id }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", style: { color: hue, borderColor: `color-mix(in srgb, ${hue} 38%, transparent)` }, children: ISSUE_STATUS_LABEL[i.status] || i.status }),
      i.blocking && i.status === "open" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "danger", children: "\u963B\u585E" }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-issue-meta", children: [
        "\u7B2C ",
        i.round,
        " \u8F6E \xB7 ",
        i.seatName || i.seatId,
        i.origin && ORIGIN_LABEL[i.origin] ? ` \xB7 ${ORIGIN_LABEL[i.origin]}` : ""
      ] }),
      i.status === "resolved" && i.resolvedIn ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-issue-meta", children: [
        "\u7B2C ",
        i.resolvedIn,
        " \u8F6E\u95ED\u5408"
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-issue-summary", children: [
      i.summary,
      i.targetContributionId ? `\uFF08\u5BF9\u8C61 ${i.targetContributionId}\uFF09` : ""
    ] }),
    i.status === "open" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u5C55\u5F00\u5BA1\u8BA1\u5B57\u6BB5" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dl", { className: "gp-audit", children: auditRows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_react.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: r.k }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { className: r.v ? "" : "is-missing", children: r.v ? String(r.v) : "\u672A\u63D0\u4F9B\uFF0C\u4E0B\u4E00\u8F6E\u9700\u8865\u9F50" })
      ] }, r.k)) })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-issue-meta", children: i.status === "resolved" ? "\u5DF2\u95ED\u5408" + (i.resolutionEvidence ? "\uFF1A" + i.resolutionEvidence : "") : "\u4FDD\u7559\u5F02\u8BAE\u2014\u2014\u6536\u53E3\u4E0D\u7B49\u4E8E\u6D88\u706D\u5206\u6B67" })
  ] });
}
function ChairReceiptsCard({ receipts, seatName }) {
  if (!receipts.length) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-panel", "data-testid": "gp-receipts", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-panel-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u4E3B\u5E2D\u6D3E\u5DE5\u56DE\u6267" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6700\u8FD1\u4E24\u8F6E \xB7 \u56DE\u6267\u53EA\u8BC1\u660E\u300C\u53D1\u8A00\u8FC7\u300D\uFF0C\u4E0D\u8BC1\u660E\u6307\u4EE4\u88AB\u6267\u884C\uFF0C\u5B8C\u6210\u60C5\u51B5\u4EE5\u53D1\u8A00\u5185\u5BB9\u4E3A\u51C6\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: "\u6700\u8FD1\u4E24\u8F6E" })
    ] }),
    receipts.map((r, idx) => {
      const hue = RECEIPT_HUE[r.status] || MUTED;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-receipt", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
          "\u7B2C ",
          r.round,
          " \u8F6E"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { style: { color: SEAT_HUE[r.seatId] || "var(--gp-muted)", marginLeft: 6 }, children: seatName(r.seatId) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
          " \xB7 ",
          r.instruction
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-receipt-status", style: { marginLeft: 8, color: hue }, children: r.statusLabel || r.status })
      ] }, idx);
    })
  ] });
}
function SeatWall({ session, seats, seatName, onSeat }) {
  const cs = session.contributions || [];
  const ids = [.../* @__PURE__ */ new Set([...session.config.seats || [], "chairman", ...cs.map((c) => c.seatId)])];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-seat-grid gp-tab-body", "data-testid": "gp-seatwall", children: ids.map((sid) => {
    const own = cs.filter((c) => c.seatId === sid);
    const tokens = own.reduce(
      (acc, c) => ({
        in: acc.in + (c.usage?.inputTokens || 0),
        out: acc.out + (c.usage?.outputTokens || 0),
        cache: acc.cache + (c.usage?.cacheReadTokens || 0),
        steps: acc.steps + (c.usage?.steps || 0),
        ms: acc.ms + (c.durationMs || 0)
      }),
      { in: 0, out: 0, cache: 0, steps: 0, ms: 0 }
    );
    const reported = own.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens));
    const latest = own.length ? own[own.length - 1] : null;
    const hue = SEAT_HUE[sid] || "var(--gp-muted)";
    const row = seats.find((s) => s.id === (sid === "chairman" ? session.config.chairman || "" : sid));
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "article",
      {
        className: "gp-seat-card",
        "data-testid": "gp-seatcard",
        role: "button",
        tabIndex: 0,
        title: "\u70B9\u5F00\u5E2D\u4F4D\u8BE6\u60C5",
        "aria-label": `${seatName(sid)}\u5E2D\u4F4D\uFF0C${own.length} \u6761\u53D1\u8A00\uFF0C\u6253\u5F00\u5E2D\u4F4D\u8BE6\u60C5`,
        style: { "--seat-hue": hue },
        onClick: () => onSeat(sid),
        onKeyDown: (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onSeat(sid);
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-seat-card-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: row ? row.available ? "done" : "error" : "idle", size: 7 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: sid, size: "sm", live: Object.prototype.hasOwnProperty.call(session.live || {}, sid) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-seat-card-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: seatName(sid) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: sid === "chairman" ? "\u4E3B\u6301 \xB7 \u8F6E\u95F4\u5C0F\u7ED3\u4E0E\u6D3E\u5DE5" : row ? `${row.model} \xB7 ${row.available ? "\u5728\u4F4D" : row.reason || "\u4E0D\u53EF\u7528"}` : "\u53C2\u4F1A\u5E2D" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-seat-card-arrow", "aria-hidden": "true", children: "\u2197" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-seat-card-metrics", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u53D1\u8A00 ",
            own.length,
            reported ? ` \xB7 tokens \u2191${fmtTokens(tokens.in)} \u2193${fmtTokens(tokens.out)}${tokens.cache ? `\uFF08\u7F13\u5B58 ${fmtTokens(tokens.cache)}\uFF09` : ""}` : " \xB7 tokens \u2014\uFF08\u672A\u4E0A\u62A5\uFF09",
            tokens.ms ? ` \xB7 \u7D2F\u8BA1 ${fmtDur(tokens.ms)}` : ""
          ] }) }),
          latest ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-seat-card-preview", children: plainPreview(latest.content, 200) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-seat-card-preview", children: sid === "chairman" ? "\u8FD8\u6CA1\u6709\u8F6E\u95F4\u5C0F\u7ED3" : "\u672C\u5E2D\u8FD8\u6CA1\u6709\u53D1\u8A00" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-seat-card-cta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u70B9\u51FB\u4EFB\u610F\u4F4D\u7F6E\u67E5\u770B\u5E2D\u4F4D\u8BE6\u60C5" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
              own.length ? `\u5168\u90E8\u53D1\u8A00 ${own.length}` : "\u6682\u65E0\u53D1\u8A00",
              " \u2192"
            ] })
          ] })
        ]
      },
      sid
    );
  }) });
}
function TopologyView({ session, seats, seatName, onSeat }) {
  const cs = session.contributions || [];
  const maxRound = cs.reduce((m, c) => Math.max(m, c.round || 0), 0);
  const openIssues = (session.issues || []).filter((i) => i.status === "open").length;
  const liveSeats = Object.keys(session.live || {});
  const seatIds = [.../* @__PURE__ */ new Set([...session.config.seats || [], ...cs.map((c) => c.seatId)])].filter((id) => id !== "chairman");
  const lastOf = (sid) => {
    const own = cs.filter((c) => c.seatId === sid);
    return own.length ? own[own.length - 1] : null;
  };
  const latest = cs.length ? cs[cs.length - 1] : null;
  const previewOf = (c, fallback, max = 54) => {
    if (!c) return fallback;
    const raw = c.content.split(/\r?\n/).map((x) => x.trim()).find(Boolean) || fallback;
    const line = cleanMarkdownLine(raw) || fallback;
    return line.length > max ? line.slice(0, max) + "\u2026" : line;
  };
  const usageOf = (sid) => cs.filter((c) => c.seatId === sid).reduce(
    (a, c) => ({ out: a.out + (c.usage?.outputTokens || 0) }),
    { out: 0 }
  ).out;
  const maxOut = Math.max(1, ...seatIds.map(usageOf));
  const modLive = cs.length > 0 && cs[cs.length - 1].phase === "moderation";
  const returned = seatIds.filter((sid) => lastOf(sid)).length;
  const positions = [{ x: 81, y: 24 }, { x: 81, y: 77 }, { x: 19, y: 77 }, { x: 19, y: 24 }];
  const posOf = (i) => positions[i % positions.length];
  const nodeBox = (sid, i) => {
    const hue = SEAT_HUE[sid] || "var(--gp-muted)";
    const live = liveSeats.includes(sid);
    const pos = i === null ? { x: 50, y: 13 } : posOf(i);
    const last = lastOf(sid);
    const out = usageOf(sid);
    const row = seats.find((s) => s.id === (sid === "chairman" ? session.config.chairman || "" : sid));
    const isChairman = i === null;
    const state = live ? "\u6B63\u5728\u53D1\u8A00" : last ? `\u5DF2\u8FD4\u56DE${last.round ? ` \xB7 \u7B2C ${last.round} \u8F6E` : ""}` : row && !row.available ? "\u7F3A\u5E2D" : "\u5019\u573A";
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        type: "button",
        "data-testid": "gp-topo-node",
        "data-pos": i === null ? void 0 : i,
        onClick: () => onSeat(sid),
        title: "\u70B9\u5F00\u5E2D\u4F4D\u8BE6\u60C5",
        "aria-label": `${seatName(sid)}\uFF0C${state}\uFF0C\u70B9\u5F00\u5E2D\u4F4D\u8BE6\u60C5`,
        className: "gp-topology-node" + (live ? " is-live" : "") + (isChairman ? " is-chairman" : ""),
        style: {
          left: pos.x + "%",
          top: pos.y + "%",
          "--seat-hue": isChairman ? "var(--dsw-alias-brand-primary)" : hue,
          opacity: row && !row.available && !last ? 0.64 : 1
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topology-node-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: sid, size: "sm", live }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-topology-node-name", children: seatName(sid) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-topology-node-order", children: isChairman ? "\u4E3B\u6301" : String((i || 0) + 1).padStart(2, "0") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topology-node-state", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
            state
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-topology-preview", children: previewOf(last, isChairman ? "\u8FD8\u6CA1\u6709\u8F6E\u95F4\u5C0F\u7ED3" : "\u5C1A\u65E0\u516C\u5F00\u89C2\u70B9", 46) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topology-context", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              "\u89C2\u70B9 ",
              cs.filter((c) => c.seatId === sid).length
            ] }),
            !isChairman && out > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u2193",
                fmtTokens(out)
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-topology-load", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { width: Math.max(8, Math.round(out / maxOut * 100)) + "%" } }) })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isChairman ? "\u8F6E\u95F4\u5C0F\u7ED3\u4E0E\u6D3E\u5DE5" : row?.model || "\u53C2\u4F1A\u5E2D" })
          ] })
        ]
      },
      sid
    );
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topology gp-tab-body", "data-testid": "gp-panel-map", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { className: "gp-topology-links", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "50", y1: "15", x2: "50", y2: "50", stroke: "var(--dsw-alias-brand-primary)", strokeWidth: modLive ? 1.8 : 1, strokeOpacity: modLive ? 0.95 : 0.38, strokeDasharray: "3 3", vectorEffect: "non-scaling-stroke" }),
      seatIds.map((sid, i) => {
        const p = posOf(i);
        const live = liveSeats.includes(sid);
        const hue = SEAT_HUE[sid] || "var(--gp-muted)";
        const mx = (50 + p.x) / 2 + (p.y - 50) / 10;
        const my = (50 + p.y) / 2 - (p.x - 50) / 10;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "path",
          {
            d: `M 50 50 Q ${mx} ${my} ${p.x} ${p.y}`,
            fill: "none",
            stroke: hue,
            strokeWidth: live ? 2 : 1.3,
            strokeOpacity: live ? 0.95 : 0.45,
            className: live ? "gp-topo-link-live" : void 0,
            vectorEffect: "non-scaling-stroke"
          },
          sid
        );
      })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { "data-testid": "gp-topo-hub", className: "gp-topo-hub", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topo-hub-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}),
        "\u5171\u4EAB\u8BA8\u8BBA"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-topo-hub-live" + (liveSeats.length ? " is-live" : ""), children: liveSeats.length ? `${liveSeats.map(seatName).join("\u3001")} \u6B63\u5728\u53D1\u8A00` : session.status === "completed" ? "\u8BA8\u8BBA\u5DF2\u7ECF\u6536\u53E3" : "\u56DB\u5E2D\u5019\u573A \xB7 \u7B49\u5F85\u4E0B\u4E00\u58F0" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gp-topo-hub-latest", children: latest ? `${seatName(latest.seatId)}\uFF1A${previewOf(latest, "\u5DF2\u843D\u6863", 74)}` : "\u8FD8\u6CA1\u6709\u516C\u5F00\u89C2\u70B9\u3002\u5F00\u573A\u540E\uFF0C\u5404\u5E2D\u53D1\u8A00\u4F1A\u6C47\u5165\u8FD9\u91CC\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topo-hub-counts", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
            returned,
            "/",
            seatIds.length || 0
          ] }),
          "\u5DF2\u8FD4\u56DE"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: liveSeats.length }),
          "\u5728\u64AD"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: openIssues }),
          "\u5F85\u6536\u53E3"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-topo-hub-foot", children: [
        "\u7B2C ",
        maxRound,
        " \u8F6E \xB7 ",
        cs.length,
        " \u6B21\u516C\u5F00\u53D1\u8A00 \xB7 \u70B9\u51FB\u5E2D\u4F4D\u67E5\u770B\u72EC\u7ACB\u7A97\u53E3"
      ] })
    ] }),
    nodeBox("chairman", null),
    seatIds.map((sid, i) => nodeBox(sid, i))
  ] });
}
function SeatDetailDrawer({ session, seatId, seats, seatName, onClose }) {
  const [tab, setTab] = (0, import_react.useState)("views");
  const [q, setQ] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const cs = (session.contributions || []).filter((c) => c.seatId === seatId);
  const rounds = [...new Set(cs.map((c) => c.round))].sort((a, b) => a - b);
  const totals = cs.reduce(
    (a, c) => ({
      in: a.in + (c.usage?.inputTokens || 0),
      out: a.out + (c.usage?.outputTokens || 0),
      cache: a.cache + (c.usage?.cacheReadTokens || 0),
      steps: a.steps + (c.usage?.steps || 0),
      ms: a.ms + (c.durationMs || 0)
    }),
    { in: 0, out: 0, cache: 0, steps: 0, ms: 0 }
  );
  const reported = cs.some((c) => c.usage && (c.usage.inputTokens || c.usage.outputTokens));
  const maxRoundOut = Math.max(1, ...rounds.map((r) => cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0)));
  const row = seats.find((s) => s.id === (seatId === "chairman" ? session.config.chairman || "" : seatId));
  const filtered = q.trim() ? cs.filter((c) => c.content.includes(q.trim())) : cs;
  const hue = SEAT_HUE[seatId] || "var(--gp-muted)";
  return (0, import_react_dom.createPortal)(/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-drawer-layer", onClick: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "aside",
    {
      className: "gp-drawer",
      "data-testid": "gp-drawer",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": `${seatName(seatId)}\u5E2D\u4F4D\u8BE6\u60C5`,
      onClick: (e) => e.stopPropagation(),
      style: { "--seat-hue": hue },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-drawer-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId, live: Object.prototype.hasOwnProperty.call(session.live || {}, seatId) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-drawer-identity", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: seatName(seatId) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
              seatId === "chairman" ? "\u4E3B\u6301 \xB7 \u8F6E\u95F4\u5C0F\u7ED3\u4E0E\u6D3E\u5DE5" : row ? `${row.model} \xB7 ${row.available ? "\u5728\u4F4D" : row.reason || "\u4E0D\u53EF\u7528"}` : "\u53C2\u4F1A\u5E2D",
              " \xB7 \u516C\u5F00\u89C2\u70B9 ",
              cs.length,
              " \u6761"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-icon-btn", onClick: onClose, "data-testid": "gp-drawer-close", "aria-label": "\u5173\u95ED\u5E2D\u4F4D\u8BE6\u60C5", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCloseOutlineMedium, {}) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-drawer-tabs", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.SegmentedTabs,
          {
            label: "\u5E2D\u4F4D\u8BE6\u60C5\u89C6\u56FE",
            value: tab,
            onChange: (id) => setTab(id),
            items: [
              { value: "views", id: "gp-dtab-views", panelId: "gp-dpanel-views", label: "\u89C2\u70B9" },
              { value: "track", id: "gp-dtab-track", panelId: "gp-dpanel-track", label: "\u8F68\u8FF9" },
              { value: "ctx", id: "gp-dtab-ctx", panelId: "gp-dpanel-ctx", label: "\u4E0A\u4E0B\u6587" }
            ]
          }
        ) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-drawer-body", children: [
          tab === "views" ? cs.length ? cs.slice().reverse().map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c, seatName }, c.id)) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-empty", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u8FD8\u6CA1\u6709\u516C\u5F00\u89C2\u70B9" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u672C\u5E2D\u53D1\u8A00\u843D\u6863\u540E\u4F1A\u6309\u65F6\u95F4\u5012\u5E8F\u51FA\u73B0\u5728\u8FD9\u91CC\u3002" })
          ] }) : null,
          tab === "track" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-field", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: q, onChange: (event) => setQ(event.target.value), placeholder: "\u5728\u672C\u5E2D\u53D1\u8A00\u91CC\u641C\u2026" }) }),
            rounds.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u8FD8\u6CA1\u6709\u8F68\u8FF9" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u672C\u5E2D\u5C1A\u672A\u516C\u5F00\u53D1\u8A00\u3002" })
            ] }) : null,
            rounds.map((r) => {
              const own = filtered.filter((c) => c.round === r);
              const out = cs.filter((c) => c.round === r).reduce((a, c) => a + (c.usage?.outputTokens || 0), 0);
              if (q.trim() && own.length === 0) return null;
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp-track-card", "data-testid": "gp-track-round", open: Boolean(q.trim()) || r === rounds[rounds.length - 1], children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { className: "gp-track-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
                    "\u7B2C ",
                    r,
                    " \u8F6E"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
                    "\u53D1\u8A00 ",
                    cs.filter((c) => c.round === r).length,
                    " \u6761"
                  ] }),
                  out > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
                    "\u2193",
                    fmtTokens(out)
                  ] }) : null,
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-track-bar", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { style: { width: Math.round(out / maxRoundOut * 100) + "%" } }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-track-toggle", children: "\u5F00\u5408" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-track-body", children: own.length ? own.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-track-item", children: plainPreview(c.content, 360) }, c.id)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-track-item", children: "\u641C\u7D22\u65E0\u547D\u4E2D\u3002" }) })
              ] }, r);
            })
          ] }) : null,
          tab === "ctx" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { "data-testid": "gp-ctx", children: !reported ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-body", children: "\u8BE5\u5E2D\u6CA1\u6709\u4E0A\u62A5 usage\uFF08CLI \u672A\u7ED9\u8D26\u76EE\uFF09\u3002\u8FD9\u91CC\u4E0D\u4F2A\u9020\u5360\u7528\u3002" }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metrics-grid", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metric", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8F93\u5165" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.in) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metric", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8F93\u51FA" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.out) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metric", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7F13\u5B58" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.cache) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metric", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6B65\u6570" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtTokens(totals.steps) })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-metric", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7D2F\u8BA1\u7528\u65F6" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: fmtDur(totals.ms) })
              ] })
            ] }),
            totals.in > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-head", children: [
                "\u7F13\u5B58\u7387 ",
                Math.round(totals.cache / totals.in * 100),
                "%"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-body", children: "\u6309\u300C\u7F13\u5B58\u547D\u4E2D\u91CF / \u8F93\u5165\u91CF\u300D\u8BA1\u7B97\uFF1B\u672A\u4E0A\u62A5\u7684\u8F6E\u6B21\u4E0D\u53C2\u4E0E\u4F30\u7B97\u3002" })
            ] }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-panel", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", { className: "gp-context-table", "data-testid": "gp-ctx-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: ["\u8F6E\u6B21", "\u8F93\u5165", "\u7F13\u5B58", "\u8F93\u51FA", "\u6B65\u6570", "\u7528\u65F6"].map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: h }, h)) }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: rounds.map((r) => {
                const agg = cs.filter((c) => c.round === r).reduce(
                  (a, c) => ({
                    in: a.in + (c.usage?.inputTokens || 0),
                    cache: a.cache + (c.usage?.cacheReadTokens || 0),
                    out: a.out + (c.usage?.outputTokens || 0),
                    steps: a.steps + (c.usage?.steps || 0),
                    ms: a.ms + (c.durationMs || 0)
                  }),
                  { in: 0, cache: 0, out: 0, steps: 0, ms: 0 }
                );
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { "data-testid": "gp-ctx-row", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { children: [
                    "\u7B2C ",
                    r,
                    " \u8F6E"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: fmtTokens(agg.in) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: fmtTokens(agg.cache) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: fmtTokens(agg.out) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: agg.steps || "\u2014" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: agg.ms ? fmtDur(agg.ms) : "\u2014" })
                ] }, r);
              }) })
            ] }) })
          ] }) }) : null
        ] })
      ]
    }
  ) }), document.body);
}
function VerdictCard({ session, busy, onSignoff }) {
  const v = session.verdict || {};
  const [note, setNote] = (0, import_react.useState)("");
  const signoff = session.signoff;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-verdict", "data-testid": "gp-verdict", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-verdict-title", children: "\u7EC8\u5C40\u5C0F\u7ED3\uFF08Verdict\uFF09" }),
      v.partial ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u90E8\u5206\u5171\u8BC6\u6536\u53E3\uFF08\u672A\u8FBE\u5168\u5458\u4E00\u81F4\uFF09" }) : null,
      signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "info", children: "\u5DF2\u7B7E\u6CE8" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u5F85\u7B7E\u6CE8" })
    ] }),
    v.summary ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "gp-verdict-summary", "data-testid": "gp-verdict-summary", children: v.summary }) : null,
    v.recommendation ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-recommendation", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { className: "gp-eyebrow", style: { marginBottom: 4 }, children: "\u5EFA\u8BAE" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: v.recommendation })
    ] }) : null,
    (v.coverage || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-section", "data-testid": "gp-coverage", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: "\u6210\u529F\u6807\u51C6\u8986\u76D6" }),
      v.coverage.map((row, i) => {
        const hue = COVERAGE_HUE[row.status || ""] || MUTED;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", style: { color: hue, borderColor: `color-mix(in srgb, ${hue} 36%, transparent)`, marginRight: 7 }, children: COVERAGE_LABEL[row.status || ""] || row.status || "\u672A\u5224\u5B9A" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: row.criterion }),
          row.note ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", children: [
            " \xB7 ",
            row.note
          ] }) : null
        ] }, i);
      })
    ] }) : null,
    (v.proposedActions || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: "\u884C\u52A8\u63D0\u6848\uFF08\u53EA\u8BFB\u2014\u2014\u662F\u5426\u91C7\u7EB3\u7531\u4F60\u5B9A\uFF09" }),
      v.proposedActions.map((a, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-action-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: a.action }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-muted", style: { marginTop: 3, fontSize: 12, lineHeight: 1.65 }, children: a.rationale }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-action-meta", children: [
          a.suggestedOwner ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u5EFA\u8BAE\u8D1F\u8D23\uFF1A",
            a.suggestedOwner
          ] }) : null,
          a.dependsOn ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u4F9D\u8D56\uFF1A",
            Array.isArray(a.dependsOn) ? a.dependsOn.join("\u3001") : a.dependsOn
          ] }) : null,
          a.acceptanceEvidence ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u9A8C\u6536\u8BC1\u636E\uFF1A",
            a.acceptanceEvidence
          ] }) : null,
          a.risk ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u98CE\u9669\uFF1A",
            a.risk
          ] }) : null
        ] })
      ] }, a.id || i))
    ] }) : null,
    (v.issueReviews || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { children: "\u5206\u6B67\u53F0\u8D26\u590D\u6838" }),
      v.issueReviews.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: r.issueId }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", style: { margin: "0 7px" }, children: OUTCOME_LABEL[r.outcome || ""] || r.outcome }),
        r.reason ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-muted", children: r.reason }) : null
      ] }, i))
    ] }) : null,
    ["conditions", "disagreements", "risks", "evidenceNotes"].map((key) => {
      const list = v[key];
      const labels = { conditions: "\u6761\u4EF6", disagreements: "\u4FDD\u7559\u5206\u6B67", risks: "\u98CE\u9669", evidenceNotes: "\u8BC1\u636E\u6CE8\u8BB0" };
      if (!Array.isArray(list) || !list.length) return null;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp-verdict-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { className: "gp-muted", style: { cursor: "pointer", fontSize: 11 }, children: [
          labels[key],
          "\uFF08",
          list.length,
          "\uFF09"
        ] }),
        list.map((x, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-verdict-row", children: [
          "\xB7 ",
          String(x)
        ] }, i))
      ] }, key);
    }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp-verdict-section gp-verdict-raw", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { className: "gp-muted", style: { cursor: "pointer", fontSize: 11 }, children: "\u539F\u59CB JSON" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 12, marginTop: 8 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { text: "```json\n" + JSON.stringify(v, null, 2) + "\n```", labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) })
    ] }),
    signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice gp-notice--good", style: { marginTop: 15 }, children: [
      "\u7B7E\u6CE8 ",
      fmtTime(signoff.at),
      " \xB7 SHA256 ",
      signoff.verdictSha256.slice(0, 16),
      "\u2026",
      signoff.note ? " \xB7 " + signoff.note : ""
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-signoff", "data-testid": "gp-signoff", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: note, onChange: (event) => setNote(event.target.value), placeholder: "\u7B7E\u6CE8\u9644\u6CE8\uFF08\u53EF\u9009\uFF09" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void onSignoff(note), disabled: busy, children: "\u7B7E\u6CE8\u672C\u5C0F\u7ED3" })
    ] })
  ] });
}
function SessionView({
  session,
  reply,
  seats,
  onRefresh,
  onBack,
  onOpen
}) {
  const [tab, setTab] = (0, import_react.useState)(session.status === "completed" ? "minutes" : "live");
  const [answer, setAnswer] = (0, import_react.useState)("");
  const [note, setNote] = (0, import_react.useState)("");
  const [askSeat, setAskSeat] = (0, import_react.useState)(session.config.seats[0] || "");
  const [askText, setAskText] = (0, import_react.useState)("");
  const [closing, setClosing] = (0, import_react.useState)(false);
  const [drawerSeat, setDrawerSeat] = (0, import_react.useState)("");
  const [closeSummary, setCloseSummary] = (0, import_react.useState)("");
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const [roundOpen, setRoundOpen] = (0, import_react.useState)({});
  (0, import_react.useEffect)(() => {
    setTab(session.status === "completed" ? "minutes" : "live");
    setClosing(false);
    setDrawerSeat("");
    setCloseSummary("");
    setAnswer("");
    setNote("");
    setAskText("");
    setAskSeat(session.config.seats[0] || "");
    setRoundOpen({});
  }, [session.id]);
  const seatName = (0, import_react.useCallback)((id) => {
    if (id === "chairman") {
      const chairId = session.config.chairman || "";
      const name = chairId ? seats.find((s) => s.id === chairId)?.name : "";
      return name ? `${name} \xB7 \u4E3B\u5E2D` : "\u4E3B\u5E2D";
    }
    return seats.find((s) => s.id === id)?.name || id;
  }, [seats, session.config.chairman]);
  const act = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      onRefresh();
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  const cfg = session.config;
  const chairWorkspaceId = cfg.workspaceId || "";
  const modeLabel = { roundtable: "\u5706\u684C\u4F1A\u8BCA", inquiry: "\u5B9A\u5411\u8D28\u8BE2", redteam: "\u7EA2\u961F\u8BC4\u5BA1" }[String(cfg.mode)] || "";
  const pathLabel = { round_robin: "\u5706\u684C\u63A5\u529B", independent: "\u72EC\u7ACB\u5F00\u573A", blind: "\u4E92\u76F2\u9A73\u8BBA" }[String(cfg.path)] || "";
  const budgetLabel = Number(cfg.budgetMinutes) > 0 ? String(cfg.budgetMinutes) : "";
  const exportJson = async () => {
    try {
      const out = await api("export", { id: session.id, format: "json" });
      const blob = new Blob([JSON.stringify(out.json, null, 2)], { type: "application/json;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = session.id + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  const releaseGate = async () => {
    await act(async () => {
      await api("note", { id: session.id, kind: "gate", text: "\u653E\u884C\uFF0C\u7EE7\u7EED\u4E0B\u4E00\u8F6E" });
    });
  };
  const resume = async () => {
    await act(async () => {
      await api("resume", { id: session.id });
    });
  };
  const startFollowUp = async () => {
    await act(async () => {
      const out = await api("start", {
        title: "\u3010\u7EED\u8BAE\u3011" + session.title,
        context: "",
        successCriteria: session.brief.successCriteria || "",
        materials: session.brief.materials || [],
        rounds: cfg.rounds,
        seats: cfg.seats,
        chairman: cfg.chairman || (cfg.seats.includes("codex") ? "codex" : cfg.seats[0] || ""),
        workspaceId: chairWorkspaceId,
        workspaceTitle: cfg.workspaceTitle || "",
        mode: cfg.mode,
        path: cfg.path,
        budgetMinutes: cfg.budgetMinutes,
        pauseEachRound: Boolean(cfg.pauseEachRound),
        untilConsensus: Boolean(cfg.untilConsensus),
        parentId: session.id
      });
      onOpen(out.session.id);
    });
  };
  const exportMd = async () => {
    try {
      const out = await api("export", { id: session.id });
      const blob = new Blob([out.markdown], { type: "text/markdown;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = session.id + ".md";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  const openIssues = (session.issues || []).filter((i) => i.status === "open");
  const runningSeats = Object.keys(session.live || {});
  const receipts = reply?.chairReceipts || [];
  const stop = reply?.stop || null;
  const suggested = reply?.suggestedNextRound;
  const canInterject = ACTIVE_STATUSES.includes(session.status);
  const resumable = ["interrupted", "cancelled", "failed"].includes(session.status);
  const blockNote = resumable && (session.pendingQuestion ? "\u6709\u672A\u56DE\u7B54\u7684\u95EE\u9898\u2014\u2014\u5148\u56DE\u7B54\u518D\u7EED\u8DD1" : session.gatePending ? "\u6709\u4E00\u9053\u51B3\u7B56\u95E8\u6CA1\u653E\u884C\u2014\u2014\u5148\u653E\u884C\u518D\u7EED\u8DD1" : "");
  const lines = [
    ...(session.contributions || []).map((c) => ({ at: c.createdAt, kind: "c", c })),
    ...(session.notes || []).map((n) => ({ at: n.createdAt, kind: "n", n }))
  ].sort((a, b) => a.at - b.at);
  const timelineSections = [];
  const sectionByKey = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const round = line.kind === "c" ? line.c.round : line.n.deliveredRound ?? null;
    const key = round == null ? "extra" : "round-" + round;
    let section = sectionByKey.get(key);
    if (!section) {
      section = { key, round, items: [] };
      sectionByKey.set(key, section);
      timelineSections.push(section);
    }
    section.items.push(line);
  }
  timelineSections.sort((a, b) => {
    if (a.round == null) return 1;
    if (b.round == null) return -1;
    return a.round - b.round;
  });
  const latestRound = (session.contributions || []).reduce((m, c) => Math.max(m, c.round || 0), 0);
  const latestTimelineKey = latestRound > 0 ? "round-" + latestRound : timelineSections[timelineSections.length - 1]?.key || "";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-view gp-record", "data-testid": "gp-record", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-record-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-record-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-record-kicker", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-btn is-quiet", onClick: onBack, children: "\u2190 \u8BAE\u9898\u5217\u8868" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "span",
            {
              className: "gp-chip",
              style: { color: STATUS_HUE[session.status], borderColor: `color-mix(in srgb, ${STATUS_HUE[session.status]} 38%, transparent)` },
              "data-testid": "gp-status",
              children: STATUS_LABEL[session.status]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: session.id })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: session.title }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-record-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u8F6E\u6570\u4E0A\u9650 ",
            cfg.rounds
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u540D\u518C ",
            cfg.seats.map(seatName).join(" / ")
          ] }),
          cfg.chairman ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip is-warm", children: [
            "\u4E3B\u5E2D ",
            seatName(cfg.chairman)
          ] }) : null,
          cfg.workspaceTitle || cfg.workspaceId ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u5DE5\u4F5C\u7A7A\u95F4 ",
            cfg.workspaceTitle || cfg.workspaceId
          ] }) : null,
          modeLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: modeLabel }) : null,
          pathLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: pathLabel }) : null,
          budgetLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u9884\u7B97 ",
            budgetLabel,
            " \u5206"
          ] }) : null,
          cfg.untilConsensus ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", children: "\u5171\u8BC6\u505C\u673A" }) : null,
          cfg.pauseEachRound ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", children: "\u6BCF\u8F6E\u505C\u8F66" }) : null,
          session.parentId ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
            "\u7EED\u8BAE\u81EA ",
            session.parentId
          ] }) : null
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-record-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: exportMd, children: "\u5BFC\u51FA\u7EAA\u8981" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: exportJson, children: "\u5BFC\u51FA JSON" }),
        session.status === "completed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: startFollowUp, disabled: busy, children: "\u7EED\u8BAE\u65B0\u573A" }) : null,
        resumable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void resume(), disabled: busy, title: blockNote || "\u4FDD\u7559\u5168\u90E8\u53D1\u8A00\uFF0C\u4E3B\u5E2D\u4ECE\u4E0B\u4E00\u8F6E\u7EE7\u7EED", "data-testid": "gp-resume", children: "\u7EED\u8DD1\u672C\u573A" }) : null,
        ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => setClosing((v) => !v), disabled: busy, children: "\u624B\u52A8\u6536\u53E3\u2026" }) : null,
        ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => void act(async () => {
          await api("cancel", { id: session.id });
        }), disabled: busy, children: "\u7EC8\u6B62\u672C\u573A" }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => {
          if (!window.confirm(session.status === "running" ? "\u300C" + session.title + "\u300D\u6B63\u5728\u8BAE\u4E8B\u2014\u2014\u5220\u9664\u5C06\u7EC8\u6B62\u672C\u573A\u5E76\u6E05\u6863\uFF08\u53D1\u8A00\u4E0E\u5F52\u6863\u4E00\u5E76\u6E05\u9664\uFF09\uFF0C\u786E\u5B9A\uFF1F" : "\u5220\u9664\u300C" + session.title + "\u300D\uFF1F\u8BE5\u573A\u6863\u6848\u4E0E\u5F52\u6863\u5C06\u4E00\u5E76\u6E05\u9664\uFF0C\u4E0D\u53EF\u6062\u590D\u3002")) return;
          void act(async () => {
            await api("remove", { id: session.id });
            onBack();
          });
        }, disabled: busy || session.status === "running", title: session.status === "running" ? "\u5148\u7EC8\u6B62\u672C\u573A\u518D\u5220\u9664" : "", children: "\u5220\u9664" })
      ] })
    ] }),
    resumable && blockNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice gp-notice--warn", children: blockNote }) : null,
    closing && ACTIVE_STATUSES.includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-notice gp-notice--good", "data-testid": "gp-closing", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-head", children: "\u624B\u52A8\u6536\u53E3" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-body", style: { marginBottom: 9 }, children: "\u624B\u52A8\u6536\u53E3\uFF08\u4E0E\u4E3B\u5E2D\u6536\u53E3\u540C\u4E00\u9053\u5171\u8BC6\u95E8\uFF09\uFF1A\u5C0F\u7ED3\u5C06\u4F5C\u4E3A\u7EC8\u5C40 Verdict \u7684 summary \u843D\u6863\uFF1B untilConsensus \u573A\u672A\u8FBE\u4E00\u81F4\u4E14\u672A\u5230\u8F6E\u4E0A\u9650\u4F1A\u88AB\u62D2\u7EDD\uFF0C\u8F6E\u6B21\u7528\u5C3D\u540E\u653E\u884C\u4F46\u6807\u8BB0\u90E8\u5206\u5171\u8BC6\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-field", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "textarea",
        {
          value: closeSummary,
          rows: 3,
          "data-testid": "gp-close-summary",
          onChange: (e) => setCloseSummary(e.target.value),
          placeholder: "\u6536\u53E3\u5C0F\u7ED3\uFF08\u5FC5\u586B\uFF09"
        }
      ) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            disabled: !closeSummary.trim() || busy,
            onClick: () => void act(async () => {
              await api("complete", { id: session.id, verdict: { summary: closeSummary.trim() } });
              setClosing(false);
              setCloseSummary("");
            }),
            children: "\u786E\u8BA4\u6536\u53E3"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", onClick: () => setClosing(false), children: "\u53D6\u6D88" })
      ] })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brief-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brief-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brief-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u8BAE\u9898\u5377" }),
          session.brief.topic ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u8BAE\u9898\uFF1A" }),
            session.brief.topic
          ] }) : null,
          session.brief.successCriteria ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u6210\u529F\u6807\u51C6\uFF1A" }),
            session.brief.successCriteria
          ] }) : null,
          session.brief.context ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u80CC\u666F\uFF1A" }),
            session.brief.context
          ] }) : null,
          !session.brief.topic && !session.brief.successCriteria && !session.brief.context ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u672C\u573A\u6CA1\u6709\u9644\u52A0\u80CC\u666F\uFF1B\u5224\u65AD\u4EE5\u5E2D\u4F4D\u516C\u5F00\u89C2\u70B9\u4E0E\u6700\u7EC8 Verdict \u4E3A\u51C6\u3002" }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brief-facts", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-fact", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u516C\u5F00\u89C2\u70B9" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: (session.contributions || []).length })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-fact", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5E2D\u4F4D" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: cfg.seats.length })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-fact", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F85\u6536\u53E3\u5206\u6B67" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: openIssues.length })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-fact", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6750\u6599" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              session.brief.materials?.length || 0,
              " \u5757"
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhaseTrack, { session })
    ] }),
    session.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice gp-notice--danger", "data-testid": "gp-session-error", children: session.error }) : null,
    session.gatePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-notice gp-notice--warn", "data-testid": "gp-gate", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-head", style: { color: "var(--dsw-alias-state-warn-label)" }, children: "\u8F6E\u95F4\u51B3\u7B56\u95E8\u5F85\u653E\u884C\uFF08\u6BCF\u8F6E\u4E4B\u95F4\u505C\u4E00\u6B21\uFF09" }),
      session.gateReason ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice-body", children: session.gateReason }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => void releaseGate(), disabled: busy, children: "\u653E\u884C\u4E0B\u4E00\u8F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-muted", style: { fontSize: 11 }, children: [
          "\u653E\u884C\u540E\u5BBF\u4E3B\u81EA\u9A71\u7F16\u6392\u81EA\u52A8\u5F00",
          suggested ? `\u7B2C ${suggested} \u8F6E` : "\u4E0B\u4E00\u8F6E",
          "\u2014\u2014\u65E0\u9700\u518D\u505A\u4EFB\u4F55\u64CD\u4F5C\u3002"
        ] })
      ] })
    ] }) : null,
    session.pendingQuestion ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-notice gp-notice--warn", "data-testid": "gp-question", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-notice-head", style: { color: "var(--dsw-alias-state-warn-label)" }, children: [
        session.pendingQuestion.seatName,
        " \u63D0\u95EE\uFF08\u5168\u573A\u5DF2\u505C\u8F66\u7B49\u56DE\u7B54\uFF09"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { fontSize: 13, marginBottom: 8 }, children: session.pendingQuestion.question }),
      session.pendingQuestion.default ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-muted", style: { fontSize: 11, marginBottom: 8 }, children: [
        "\u5EFA\u8BAE\u9ED8\u8BA4\uFF1A",
        session.pendingQuestion.default
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ops-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-ops-field", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: answer, onChange: (event) => setAnswer(event.target.value), placeholder: "\u4F60\u7684\u56DE\u7B54\u2026" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            disabled: !answer.trim() || busy,
            onClick: () => void act(async () => {
              await api("note", { id: session.id, kind: "answer", text: answer });
              setAnswer("");
            }),
            children: "\u56DE\u7B54\u5E76\u7EE7\u7EED"
          }
        )
      ] })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StopBanner, { stop, session }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-viewbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.SegmentedTabs,
        {
          label: "\u573A\u6B21\u89C6\u56FE",
          value: tab,
          onChange: (id) => setTab(id),
          items: [
            { value: "map", id: "gp-tab-map", panelId: "gp-panel-map", label: "\u5706\u684C\u56FE" },
            { value: "live", id: "gp-tab-live", panelId: "gp-panel-live", label: "\u5706\u684C\u76F4\u64AD" },
            { value: "seats", id: "gp-tab-seats", panelId: "gp-panel-seats", label: "\u5E2D\u4F4D" },
            { value: "ledger", id: "gp-tab-ledger", panelId: "gp-panel-ledger", label: "\u53F0\u8D26\u4E0E\u56DE\u6267" },
            { value: "minutes", id: "gp-tab-minutes", panelId: "gp-panel-minutes", label: "\u7EAA\u8981" }
          ]
        }
      ),
      openIssues.length && session.status !== "completed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: [
        openIssues.length,
        " \u9879\u5F85\u6536\u53E3"
      ] }) : null
    ] }),
    tab === "live" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-tab-body", style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-live", children: [
      canInterject ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-ops", "aria-label": "\u8BAE\u4E8B\u64CD\u4F5C\u53F0", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ops-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "\u5168\u573A\u63D2\u8BDD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-ops-field", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: note, onChange: (event) => setNote(event.target.value), placeholder: "\u5411\u5168\u573A\u63D2\u8BDD\uFF08\u4E0B\u4E00\u8F6E\u5168\u4F53\u53EF\u89C1\u3001\u5FC5\u987B\u56DE\u5E94\uFF09\u2026" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              disabled: !note.trim() || busy,
              onClick: () => void act(async () => {
                await api("note", { id: session.id, kind: "note", text: note });
                setNote("");
              }),
              children: "\u63D2\u8BDD"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ops-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "\u70B9\u540D\u63D0\u95EE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: askSeat, onChange: (e) => setAskSeat(e.target.value), className: "gp-select", "data-testid": "gp-ask-seat", children: cfg.seats.map((sid) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: sid, children: seatName(sid) }, sid)) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-ops-field", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: askText, onChange: (event) => setAskText(event.target.value), placeholder: "\u5411\u8BE5\u5E2D\u70B9\u540D\u63D0\u95EE\uFF08\u4E0B\u4E00\u8F6E\u5B83\u7684\u7B2C\u4E00\u6BB5\u5FC5\u987B\u56DE\u7B54\uFF09\u2026" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              disabled: !askText.trim() || !askSeat || busy,
              onClick: () => void act(async () => {
                await api("note", { id: session.id, kind: "ask", targetSeat: askSeat, text: askText });
                setAskText("");
              }),
              children: "\u70B9\u540D"
            }
          )
        ] })
      ] }) : null,
      runningSeats.map((sid) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        ContributionCard,
        {
          c: { id: "live", phase: "discussion", round: 0, seatId: sid, seatName: seatName(sid), content: "", protocol: {}, createdAt: Date.now() },
          live: session.live[sid]?.buffer || "",
          seatName
        },
        "live-" + sid
      )),
      (session.contributions || []).length === 0 && runningSeats.length === 0 && (session.notes || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-start-call", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u672C\u573A\u8FD8\u5728\u7B49\u5019\u5F00\u573A" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u70B9\u51FB\u53F3\u4FA7\u6309\u94AE\u5F00\u573A\uFF1A\u5BBF\u4E3B\u81EA\u9A71\u7F16\u6392\u76F4\u63A5\u5F00\u8DD1\u2014\u2014\u5404\u5E2D\u6309\u540D\u518C\u987A\u5E8F\u81EA\u52A8\u70B9\u540D\uFF0C\u8FDB\u5EA6\u5728\u4E0B\u65B9\u65F6\u95F4\u7EBF\u4E0E\u5706\u684C\u56FE\u5B9E\u65F6\u53EF\u89C1\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { onClick: () => {
          void act(async () => {
            await api("resume", { id: session.id });
          });
        }, children: "\u5524\u4E3B\u5E2D\u5F00\u573A" })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-timeline", children: timelineSections.map((section) => {
        const open = roundOpen[section.key] ?? section.key === latestTimelineKey;
        const contributions = section.items.filter((line) => line.kind === "c").map((line) => line.c);
        const noteCount = section.items.length - contributions.length;
        const phaseText = contributions.length ? contributions.every((c) => c.phase === "moderation") ? "\u4E3B\u5E2D\u5C0F\u7ED3" : contributions.some((c) => c.phase === "opening") ? "\u5F00\u573A" : "\u8BA8\u8BBA" : "\u7528\u6237\u8F93\u5165";
        const title = section.round == null ? "\u8865\u5145\u8BB0\u5F55" : `\u7B2C ${section.round} \u8F6E`;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "details",
          {
            className: "gp-round-section" + (open ? " is-open" : ""),
            open,
            "data-testid": "gp-round-section-" + (section.round ?? "extra"),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "summary",
                {
                  className: "gp-round-summary",
                  "aria-label": `${title}\uFF0C${phaseText}\uFF0C${contributions.length} \u6761\u53D1\u8A00${open ? "\uFF0C\u6536\u8D77" : "\uFF0C\u5C55\u5F00"}`,
                  onClick: (event) => {
                    event.preventDefault();
                    setRoundOpen((cur) => ({ ...cur, [section.key]: !open }));
                  },
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-round-index", "aria-hidden": "true", children: section.round == null ? "\u8865" : String(section.round).padStart(2, "0") }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-round-copy", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: title }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                        phaseText,
                        " \xB7 ",
                        contributions.length,
                        " \u6761\u53D1\u8A00",
                        noteCount ? ` \xB7 ${noteCount} \u6761\u7528\u6237\u8BB0\u5F55` : ""
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-round-toggle", children: [
                      open ? "\u6536\u8D77" : "\u5C55\u5F00",
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" })
                    ] })
                  ]
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-round-body", children: section.items.map((line) => line.kind === "n" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserNoteCard, { n: line.n, seatName }, line.n.id) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContributionCard, { c: line.c, seatName }, line.c.id)) })
            ]
          },
          section.key
        );
      }) })
    ] }) : null,
    tab === "map" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TopologyView, { session, seats, seatName, onSeat: setDrawerSeat }) : null,
    tab === "seats" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatWall, { session, seats, seatName, onSeat: setDrawerSeat }) : null,
    tab === "ledger" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-tab-body", style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-ledger", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-panel", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-panel-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { children: [
              "\u5206\u6B67\u53F0\u8D26\uFF08open ",
              openIssues.length,
              "/",
              (session.issues || []).length,
              "\uFF09"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5206\u6B67\u4E0D\u56E0\u6536\u53E3\u6D88\u5931\u3002\u6BCF\u6761\u90FD\u4FDD\u7559\u63D0\u51FA\u8F6E\u6B21\u3001\u5F53\u524D\u72B6\u6001\u4E0E\u53BB\u5411\u3002" })
          ] }),
          openIssues.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip is-warm", children: [
            openIssues.length,
            " \u9879\u5F85\u6536\u53E3"
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip", children: "\u5F53\u524D\u65E0\u5F85\u6536\u53E3" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ledger-summary", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ledger-stat", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: openIssues.length }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u672A\u95ED\u5408" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ledger-stat", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: (session.issues || []).filter((i) => i.status === "resolved").length }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DF2\u64A4\u56DE" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-ledger-stat", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: (session.issues || []).filter((i) => i.status === "dissent").length }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4FDD\u7559\u5F02\u8BAE" })
          ] })
        ] }),
        (session.issues || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u53F0\u8D26\u8FD8\u662F\u7A7A\u7684" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5E2D\u4F4D\u58F0\u660E\u5269\u4F59\u5206\u6B67\u3001\u5B9A\u5411\u8D28\u7591\u6216\u7528\u6237\u63D2\u8BDD\u5F62\u6210\u5F85\u529E\u547D\u9898\u65F6\uFF0C\u4F1A\u81EA\u52A8\u5728\u8FD9\u91CC\u5165\u8D26\u3002" })
        ] }) : session.issues.map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LedgerItem, { i }, i.id))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChairReceiptsCard, { receipts, seatName })
    ] }) : null,
    tab === "minutes" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-tab-body", style: { display: "flex", flexDirection: "column", gap: 10 }, "data-testid": "gp-panel-minutes", children: [
      session.verdict ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        VerdictCard,
        {
          session,
          busy,
          onSignoff: async (noteText) => {
            await act(async () => {
              await api("signoff", { id: session.id, note: noteText });
            });
          }
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-empty", "data-testid": "gp-no-verdict", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-empty-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: session.status === "completed" ? "\u5DF2\u7ED3\u675F\uFF0C\u5C1A\u672A\u843D\u7EC8\u5C40\u5C0F\u7ED3" : "\u7EC8\u5C40\u5C0F\u7ED3\u5C1A\u672A\u751F\u6210" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: session.status === "completed" ? "\u53EF\u7528\u4E0A\u65B9\u300C\u624B\u52A8\u6536\u53E3\u2026\u300D\u8865\u843D\uFF0C\u4ECD\u8D70\u540C\u4E00\u9053\u5171\u8BC6\u95E8\u3002" : "\u6536\u53E3\u540E\u5C06\u5728\u8FD9\u91CC\u5448\u73B0\u6838\u5FC3\u7ED3\u8BBA\u3001\u5EFA\u8BAE\u3001\u6210\u529F\u6807\u51C6\u8986\u76D6\u3001\u884C\u52A8\u63D0\u6848\u4E0E\u5206\u6B67\u590D\u6838\u3002" })
      ] }),
      (session.warnings || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp-panel", "data-testid": "gp-warnings", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { className: "gp-muted", style: { cursor: "pointer", fontSize: 11.5 }, children: [
          "\u5BA1\u8BA1\u4E0E\u8B66\u793A\uFF08",
          session.warnings.length,
          "\uFF0C\u65B0\u5728\u4E0A\uFF09"
        ] }),
        [...session.warnings].reverse().map((w, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-issue-meta", style: { padding: "7px 0", borderTop: `1px solid var(--gp-line)` }, children: [
          "\xB7 ",
          w
        ] }, i))
      ] }) : null
    ] }) : null,
    drawerSeat ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatDetailDrawer, { session, seatId: drawerSeat, seats, seatName, onClose: () => setDrawerSeat("") }) : null,
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice gp-notice--danger", role: "alert", children: error }) : null
  ] });
}
var FILTER_LABEL = {
  all: "\u5168\u90E8",
  active: "\u8FDB\u884C\u4E2D",
  done: "\u5DF2\u6536\u53E3",
  interrupted: "\u4E2D\u65AD",
  closed: "\u53D6\u6D88\u4E0E\u5931\u8D25"
};
var filterOf = (s) => ACTIVE_STATUSES.includes(s.status) ? "active" : s.status === "completed" ? "done" : s.status === "interrupted" ? "interrupted" : "closed";
var RAIL_COLLAPSED_KEY = "gaea.pantheon.rail-collapsed.v1";
var readRailCollapsed = () => {
  try {
    return localStorage.getItem(RAIL_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};
function PantheonSkeleton() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-view gp-skeleton", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u4F17\u795E\u6BBF", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-skeleton-bar", style: { width: "18%" } }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-skeleton-bar", style: { width: "54%", height: 34 } }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-skeleton-bar", style: { width: "38%" } }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-skeleton-card" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-skeleton-card", style: { height: 180 } })
  ] });
}
function WelcomeHall({ seats, onCompose }) {
  const ready = seats.filter((s) => s.available).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-view gp-fade-in", "data-testid": "gp-welcome", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-welcome-hero", "aria-labelledby": "gp-welcome-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-welcome-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", children: "Gaea Council \xB7 \u672C\u673A\u8BAE\u4E8B\u5385" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h1", { id: "gp-welcome-title", className: "gp-serif", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4E00\u95EE\u5165\u6BBF\uFF0C" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u56DB\u5E2D\u5171\u8BAE\uFF0C\u843D\u7B14\u6210\u65AD\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u8BA9\u5F02\u6784\u6A21\u578B\u56F4\u7ED5\u540C\u4E00\u4E2A\u8BAE\u9898\u516C\u5F00\u4EA4\u950B\u3002\u6BCF\u4E00\u6B65\u53D1\u8A00\u3001\u5206\u6B67\u3001\u8BC1\u636E\u4E0E\u6536\u53E3\u90FD\u7559\u6863\u53EF\u67E5\uFF0C\u6700\u540E\u7531\u4F60\u7B7E\u6CE8\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-welcome-actions", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-btn is-primary", onClick: onCompose, children: "\u7ACB\u9898\u5F00\u8BAE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-readiness", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
            ready,
            "/",
            seats.length || 4,
            " \u5E2D\u5DF2\u5C31\u7EEA \xB7 \u53EA\u5728\u672C\u673A\u8BAE\u4E8B"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-council-preview gp-bevel", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-core", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-preview-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u672C\u673A\u5E2D\u6B21" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u6E05\u70B9\u6B64\u523B\u80FD\u5165\u5E2D\u7684\u5F15\u64CE" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip is-warm", children: [
            ready,
            "/",
            seats.length || 0,
            " \u5728\u4F4D"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-preview-grid", children: seats.length ? seats.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "div",
          {
            className: "gp-preview-seat" + (s.available ? " is-ready" : ""),
            style: { "--seat-hue": SEAT_HUE[s.id] || "var(--gp-gold)" },
            title: s.available ? s.detail || s.model : s.reason || "\u4E0D\u53EF\u7528",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: s.id, size: "sm" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-preview-seat-copy", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                  s.name,
                  "\u5E2D"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: s.available ? s.model : s.reason || "\u4E0D\u53EF\u7528" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-seat-state", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
                s.available ? "\u5728\u4F4D" : "\u7F3A\u5E2D"
              ] })
            ]
          },
          s.id
        )) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-preview-seat", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-preview-seat-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u7B49\u5F85\u5E2D\u4F4D\u63A2\u9488" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u7A0D\u540E\u5237\u65B0\u540D\u518C" })
        ] }) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-preview-foot", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
          "\u5F00\u573A\u9648\u8FF0 ",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
          "\u8865\u5145\u8BBA\u8BC1 ",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
          "\u534F\u4F5C\u7EFC\u5408"
        ] })
      ] }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp-stage", "aria-label": "\u8BAE\u4E8B\u6D41\u7A0B", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-stage-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "01 / \u7ACB\u9898" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { className: "gp-serif", children: "\u628A\u95EE\u9898\u9489\u4F4F" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5199\u4E0B\u80CC\u666F\u3001\u8FB9\u754C\u548C\u6210\u529F\u6807\u51C6\u3002\u8BAE\u9898\u4E0D\u6E05\uFF0C\u5E2D\u4F4D\u518D\u591A\u4E5F\u53EA\u4F1A\u70ED\u95F9\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-stage-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "02 / \u4F17\u8BAE" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { className: "gp-serif", children: "\u8BA9\u5206\u6B67\u9732\u9762" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6BCF\u5E2D\u516C\u5F00\u7ED9\u5224\u65AD\u3001\u4F9D\u636E\u4E0E\u7FFB\u8F6C\u6761\u4EF6\uFF1B\u4F60\u80FD\u968F\u65F6\u63D2\u8BDD\u3001\u70B9\u540D\u6216\u53EB\u505C\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-stage-step", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "03 / \u6C47\u65AD" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { className: "gp-serif", children: "\u628A\u7ED3\u8BBA\u7B7E\u5B9E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u4E3B\u5E2D\u6C47\u603B\u65F6\u4E0D\u62B9\u5E73\u5F02\u8BAE\u3002\u884C\u52A8\u63D0\u6848\u53EA\u4F9B\u4F60\u5BA1\u9605\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u6267\u884C\u6216\u5199\u76D8\u3002" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-stage-note", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u6863\u6848\u4F18\u5148" }),
        " \xB7 \u5DE6\u4FA7\u6BCF\u4E00\u573A\u90FD\u53EF\u56DE\u5230\u539F\u59CB\u53D1\u8A00\u3001\u53F0\u8D26\u4E0E Verdict"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5706\u684C\u8BAE\u4E8B / \u72EC\u7ACB\u5F00\u573A / \u4E92\u76F2\u9A73\u8BBA" })
    ] })
  ] });
}
function PantheonPanel() {
  const [seats, setSeats] = (0, import_react.useState)([]);
  const [sessions, setSessions] = (0, import_react.useState)([]);
  const [selected, setSelected] = (0, import_react.useState)("");
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [reply, setReply] = (0, import_react.useState)(null);
  const [composing, setComposing] = (0, import_react.useState)(false);
  const [filter, setFilter] = (0, import_react.useState)("all");
  const [query, setQuery] = (0, import_react.useState)("");
  const [refreshKey, setRefreshKey] = (0, import_react.useState)(0);
  const [phase, setPhase] = (0, import_react.useState)("idle");
  const [error, setError] = (0, import_react.useState)("");
  const [railCollapsed, setRailCollapsed] = (0, import_react.useState)(readRailCollapsed);
  const selectedRef = (0, import_react.useRef)("");
  selectedRef.current = selected;
  const refresh = (0, import_react.useCallback)(() => setRefreshKey((k) => k + 1), []);
  (0, import_react.useEffect)(() => {
    try {
      localStorage.setItem(RAIL_COLLAPSED_KEY, railCollapsed ? "1" : "0");
    } catch {
    }
  }, [railCollapsed]);
  (0, import_react.useEffect)(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const inv = await api("inventory");
        if (cancelled) return;
        setSeats(inv.seats);
        setSessions(inv.sessions);
        setPhase("ready");
        setError("");
        const want = selectedRef.current;
        if (want) {
          try {
            const d = await api("get", { id: want });
            if (!cancelled) {
              setDetail(d.session);
              setReply(d);
            }
          } catch {
            if (!cancelled) {
              setDetail(null);
              setReply(null);
              setSelected("");
            }
          }
        }
      } catch (e) {
        if (!cancelled) {
          setPhase("failed");
          setError(String(e.message || e));
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);
  const liveActive = sessions.some((s) => s.status === "running" || s.status === "waiting_input");
  (0, import_react.useEffect)(() => {
    if (!liveActive) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setRefreshKey((k) => k + 1);
    }, 1500);
    return () => clearInterval(timer);
  }, [liveActive]);
  const open = (0, import_react.useCallback)(async (id) => {
    setSelected(id);
    setDetail(null);
    setReply(null);
    setComposing(false);
    setRefreshKey((k) => k + 1);
  }, []);
  const onStart = async (id) => {
    refresh();
    void open(id);
  };
  const shown = sessions.filter((s) => filter === "all" || filterOf(s) === filter).filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });
  const counts = Object.fromEntries(
    Object.keys(FILTER_LABEL).map((f) => [f, f === "all" ? sessions.length : sessions.filter((s) => filterOf(s) === f).length])
  );
  const readySeats = seats.filter((s) => s.available).length;
  const openComposer = () => {
    setComposing(true);
    setSelected("");
    setDetail(null);
    setReply(null);
  };
  const backToHall = () => {
    setSelected("");
    setDetail(null);
    setReply(null);
    setComposing(false);
  };
  const removeSession = async (row) => {
    const label = row.title || row.id;
    const running = ACTIVE_STATUSES.includes(row.status);
    const ok = window.confirm(running ? "\u300C" + label + "\u300D\u6B63\u5728\u8BAE\u4E8B\u2014\u2014\u5220\u9664\u5C06\u7EC8\u6B62\u672C\u573A\u5E76\u6E05\u6863\uFF08\u53D1\u8A00\u4E0E\u5F52\u6863\u4E00\u5E76\u6E05\u9664\uFF09\uFF0C\u786E\u5B9A\uFF1F" : "\u5220\u9664\u300C" + label + "\u300D\uFF1F\u8BE5\u573A\u6863\u6848\u4E0E\u5F52\u6863\u5C06\u4E00\u5E76\u6E05\u9664\uFF0C\u4E0D\u53EF\u6062\u590D\u3002");
    if (!ok) return;
    try {
      await api("remove", { id: row.id });
      if (selectedRef.current === row.id) backToHall();
      refresh();
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-root" + (railCollapsed ? " is-rail-collapsed" : ""), children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: THEME_STYLE }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gp-rail" + (railCollapsed ? " is-collapsed" : ""), "aria-label": "\u4F17\u795E\u6BBF\u6863\u6848\u680F", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-rail-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-brand-mark", onClick: backToHall, "aria-label": "\u8FD4\u56DE\u4F17\u795E\u6BBF\u8BAE\u4E8B\u5385", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-brand-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-eyebrow", style: { fontSize: 9 }, children: "Gaea Council" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-gold-word gp-serif", children: "\u4F17\u795E\u6BBF" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5F02\u6784\u56DB\u5E2D \xB7 \u672C\u673A\u8BAE\u4E8B\u53F0" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "gp-icon-btn gp-rail-toggle",
            onClick: () => setRailCollapsed((v) => !v),
            "aria-label": railCollapsed ? "\u5C55\u5F00\u8BA8\u8BBA\u6863\u6848" : "\u6298\u53E0\u8BA8\u8BBA\u6863\u6848",
            "aria-expanded": !railCollapsed,
            "aria-controls": "gp-rail-content",
            "data-testid": "gp-rail-toggle",
            title: railCollapsed ? "\u5C55\u5F00\u8BA8\u8BBA\u6863\u6848" : "\u6298\u53E0\u8BA8\u8BBA\u6863\u6848",
            children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-fold-chevron", "aria-hidden": "true" })
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-rail-create", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp-btn is-primary", onClick: openComposer, "aria-label": "\u5F00\u8BAE\u9898", title: "\u5F00\u8BAE\u9898", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconPlusOutlineRegular, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-create-label", children: "\u5F00\u8BAE\u9898" })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: readySeats }),
          " / ",
          seats.length || 0,
          " \u5E2D\u5728\u4F4D"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
          sessions.length,
          " \u573A\u6863\u6848"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          type: "button",
          className: "gp-collapsed-shortcut",
          onClick: () => setRailCollapsed(false),
          "aria-label": `\u5C55\u5F00\u8BA8\u8BBA\u6863\u6848\uFF0C\u5171 ${sessions.length} \u573A`,
          "aria-controls": "gp-rail-content",
          "aria-expanded": false,
          "data-testid": "gp-rail-shortcut",
          title: "\u5C55\u5F00\u8BA8\u8BBA\u6863\u6848",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6863\u6848" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: sessions.length })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-collapsed-seats", "aria-label": "\u672C\u673A\u5E2D\u4F4D\u72B6\u6001", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-collapsed-seats-label", children: [
          readySeats,
          "/",
          seats.length || 0
        ] }),
        seats.map((seat) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "span",
          {
            className: "gp-collapsed-seat",
            title: `${seat.name}\u5E2D \xB7 ${seat.available ? "\u5728\u4F4D" : seat.reason || "\u4E0D\u53EF\u7528"}`,
            children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: seat.id, size: "sm" })
          },
          seat.id
        ))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { id: "gp-rail-content", className: "gp-rail-scroll", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-section-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BAE\u4E8B\u6863\u6848" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-rail-count", children: shown.length })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-tools", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "gp-search", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              type: "search",
              "data-testid": "gp-search",
              value: query,
              onChange: (event) => setQuery(event.target.value),
              placeholder: "\u641C\u6807\u9898 / \u573A\u6B21 ID",
              "aria-label": "\u641C\u7D22\u8BAE\u4E8B\u6863\u6848"
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-filters", role: "group", "aria-label": "\u8BA8\u8BBA\u72B6\u6001\u7B5B\u9009", children: Object.keys(FILTER_LABEL).map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              "data-testid": "gp-filter-" + f,
              className: "gp-filter" + (filter === f ? " is-active" : ""),
              "aria-pressed": filter === f,
              onClick: () => setFilter(f),
              children: [
                FILTER_LABEL[f],
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: counts[f] })
              ]
            },
            f
          )) })
        ] }),
        phase === "ready" && sessions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-empty", children: [
          "\u6863\u6848\u8FD8\u662F\u7A7A\u7684\u3002",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
          "\u70B9\u4E0A\u65B9\u300C\u5F00\u8BAE\u9898\u300D\u7ACB\u7B2C\u4E00\u573A\u3002"
        ] }) : null,
        sessions.length > 0 && shown.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-empty", children: [
          "\u6CA1\u6709\u7B26\u5408\u5F53\u524D\u7B5B\u9009\u7684\u573A\u6B21\u3002",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
          "\u6362\u4E2A\u5173\u952E\u8BCD\u6216\u72B6\u6001\u770B\u770B\u3002"
        ] }) : null,
        shown.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gp-session-list", "aria-label": "\u8BAE\u4E8B\u573A\u6B21", "data-testid": "gp-list", children: shown.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-session-rowwrap", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              "data-testid": "gp-row",
              "aria-current": selected === s.id ? "true" : void 0,
              className: "gp-session-row" + (selected === s.id ? " is-active" : ""),
              onClick: () => void open(s.id),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-session-dot", style: { background: STATUS_HUE[s.status], color: STATUS_HUE[s.status] } }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-session-copy", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-session-title", children: s.title || s.id }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-session-summary", children: [
                    STATUS_LABEL[s.status],
                    " \xB7 \u53D1\u8A00 ",
                    s.contributions,
                    " \xB7 \u53F0\u8D26 ",
                    s.openIssues,
                    s.hasVerdict ? " \xB7 \u5DF2\u51FA\u5C0F\u7ED3" : "",
                    s.signedOff ? " \xB7 \u5DF2\u7B7E\u6CE8" : ""
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-session-side", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { className: "gp-session-time", dateTime: new Date(s.createdAt).toISOString(), children: fmtTime(s.createdAt) }),
                  s.status === "interrupted" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-chip is-warm", children: "\u53EF\u7EED\u8DD1" }) : null,
                  s.openIssues > 0 && ACTIVE_STATUSES.includes(s.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-chip", children: [
                    "\u5F85\u6536\u53E3 ",
                    s.openIssues
                  ] }) : null
                ] })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              "data-testid": "gp-row-del",
              className: "gp-session-del",
              "aria-label": "\u5220\u9664\u573A\u6B21\uFF1A" + (s.title || s.id),
              title: ACTIVE_STATUSES.includes(s.status) ? "\u5220\u9664\uFF08\u5C06\u5148\u7EC8\u6B62\u672C\u573A\uFF09" : "\u5220\u9664\u672C\u573A\u6863\u6848",
              onClick: () => void removeSession(s),
              children: "\u2715"
            }
          )
        ] }, s.id)) }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { className: "gp-rail-roster", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-rail-roster-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u672C\u673A\u5E2D\u6B21" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u63A2\u9488 ",
            readySeats,
            "/",
            seats.length || 0,
            " \u5728\u4F4D"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Roster, { seats })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gp-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp-main-top", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-crumbs", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u4F17\u795E\u6BBF" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: composing ? "\u7ACB\u9898\u5377" : detail ? "\u8BAE\u4E8B\u7EAA\u8981" : "\u8BAE\u4E8B\u5385" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp-spacer" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: detail ? detail.id : "\u672C\u673A \xB7 \u6863\u6848\u53EA\u8BFB" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp-icon-btn", onClick: refresh, "aria-label": "\u5237\u65B0\u540D\u518C\u4E0E\u6863\u6848", title: "\u5237\u65B0\u540D\u518C\u4E0E\u6863\u6848", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, {}) })
      ] }),
      error && phase !== "failed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-notice gp-notice--danger", role: "alert", children: error }) : null,
      phase === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp-view gp-error-state", "data-testid": "gp-failed", role: "alert", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, {}),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
            "\u6570\u636E\u9762\u4E0D\u53EF\u7528\uFF1A",
            error
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp-muted", style: { marginTop: 3 }, children: "\u6863\u6848\u76EE\u5F55\u6216\u672C\u673A\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u8BFB\u3002\u5DF2\u6709\u5185\u5BB9\u4E0D\u4F1A\u88AB\u8FD9\u6B21\u5931\u8D25\u8986\u76D6\uFF0C\u53EF\u7A0D\u540E\u91CD\u8BD5\u3002" })
        ] })
      ] }) : composing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        Composer,
        {
          onDone: (id) => {
            setComposing(false);
            void onStart(id);
          },
          onCancel: () => setComposing(false),
          seatRows: seats
        }
      ) : detail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        SessionView,
        {
          session: detail,
          reply,
          seats,
          onRefresh: refresh,
          onBack: backToHall,
          onOpen: (id) => void open(id)
        }
      ) : selected ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PantheonSkeleton, {}) : phase === "ready" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WelcomeHall, { seats, onCompose: openComposer }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PantheonSkeleton, {})
    ] })
  ] });
}
var gateCtx = null;
var disposeDbTab = null;
function syncPantheonTab(visible) {
  if (gateCtx === null) return;
  const ctx = gateCtx;
  if (visible && disposeDbTab === null && ctx?.slots) {
    disposeDbTab = ctx.slots.register(
      { name: "conversation.view", id: "pantheon-minutes", order: 39, label: () => "\u5706\u684C\u7EAA\u8981" },
      PantheonPanel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function PantheonTabGate({ sessionId, useSessions }) {
  const preset = useSessions?.(((state) => {
    const row = sessionId !== void 0 ? state.byId?.[sessionId] : void 0;
    const values = row && row.projectionValues;
    return values && typeof values.agentPreset === "string" ? values.agentPreset : void 0;
  }));
  (0, import_react.useEffect)(() => {
    syncPantheonTab(preset === "pantheon");
  }, [preset, sessionId]);
  return null;
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 3.4 3.6 8.2h16.8L12 3.4Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.4 8.2v2.4h13.2V8.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7 10.6v6.2 M12 10.6v6.2 M17 10.6v6.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.6 16.8h14.8 M3.4 19.4h17.2" })
  ] });
}
function apply(ctx) {
  const c = ctx;
  if (!c?.slots) return;
  c.slots.inject("main", () => c.slots.register({ name: "main", key: PANEL_ID }, PantheonPanel));
  c.slots.inject(
    "sidebar.panellist",
    () => c.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 43, label: "\u4F17\u795E\u6BBF" }, PanelIcon)
  );
  gateCtx = ctx;
  const uiWorkspaceOf = () => c.get?.("uiWorkspace");
  const assignedFor = (label) => {
    const out = /* @__PURE__ */ new Set();
    try {
      const raw = JSON.parse(localStorage.getItem("gaea.board-workspaces.v1") || "{}");
      const src = raw && raw.assignments && typeof raw.assignments === "object" ? raw.assignments : {};
      for (const wid of Object.keys(src)) {
        const list = Array.isArray(src[wid]) ? src[wid] : [];
        if (list.includes(label)) out.add(wid);
      }
    } catch {
    }
    return out;
  };
  const listWorkspaceRows = () => {
    const uw = uiWorkspaceOf();
    const items = uw?.workspaces?.list?.getSnapshot?.()?.items || [];
    const assigned = assignedFor("\u4F17\u795E\u6BBF");
    return items.map((w) => ({
      workspaceId: w.workspaceId,
      title: w.title || "",
      path: w.path || "",
      assigned: assigned.has(w.workspaceId)
    })).sort((a, b) => Number(b.assigned) - Number(a.assigned) || a.title.localeCompare(b.title, "zh-CN"));
  };
  window.__gaeaPantheonWorkspaces = listWorkspaceRows;
  c.slots.inject(
    "conversation.session.header.actions",
    () => c.slots.register({ name: "conversation.session.header.actions", id: "pantheon-db-gate", order: 904 }, PantheonTabGate)
  );
}
var inject = ["slots", "uiWorkspace"];

  })(require, module, module.exports);
  } catch (e) { (window).__GAEA_PANTHEON_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }
  return module.exports;
}});
