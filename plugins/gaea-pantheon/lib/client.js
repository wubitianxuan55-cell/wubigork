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

// plugins/gaea-pantheon/client/index.tsx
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
var DRIVER_LABEL = {
  chairman: "\u4E3B\u5E2D\u4E3B\u9A71 \xB7 \u4E3B\u5E2D\u7528\u7F16\u6392\u5DE5\u5177\u4EB2\u81EA\u70B9\u540D",
  plan: "\u70B9\u540D\u5355\u9A71\u52A8 \xB7 \u4E3B\u5E2D\u70B9\u540D\u3001\u5BBF\u4E3B\u6267\u884C",
  host: "\u5BBF\u4E3B\u81EA\u9A71 \xB7 \u4E3B\u5E2D\u53EA\u505A\u8F6E\u95F4\u5C0F\u7ED3"
};
var SEAT_HUE = {
  codex: "var(--dsw-alias-state-success-primary)",
  gaea: "var(--dsw-alias-state-business-primary)",
  grok: "var(--dsw-alias-state-done-primary)",
  zcode: "var(--dsw-alias-state-warn-primary)",
  chairman: "var(--dsw-alias-brand-primary)",
  user: "var(--dsw-alias-link)"
};
var ACTIVE_STATUSES = ["briefing", "running", "waiting_input", "paused"];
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
.gp-root.has-agent-pane{grid-template-columns:280px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp-root.is-rail-collapsed.has-agent-pane{grid-template-columns:72px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp-main{min-width:0;min-height:0;overflow:auto;padding:20px clamp(18px,2.6vw,38px) 38px;container-type:inline-size;container-name:gp-main;scrollbar-width:thin}
.gp-agent-pane{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:linear-gradient(180deg,color-mix(in srgb,var(--gp-surface) 46%,var(--gp-layout)),var(--gp-layout) 28%);box-shadow:-14px 0 34px color-mix(in srgb,var(--gp-shadow) 55%,transparent);animation:gp-agent-pane-in 240ms var(--gp-ease) both}
.gp-agent-head{display:flex;align-items:center;gap:8px;min-height:58px;padding:9px 11px 9px 12px;border-bottom:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 82%,transparent)}
.gp-agent-back{display:inline-flex;align-items:center;gap:3px;min-height:36px;padding:0 8px 0 5px;border:1px solid transparent;border-radius:9px;color:var(--gp-muted);background:transparent;font-size:11px;white-space:nowrap}
.gp-agent-back:hover{color:var(--gp-ink);border-color:var(--gp-line);background:var(--gp-hover)}
.gp-agent-crumb-sep{color:var(--gp-faint);font-size:11px}
.gp-agent-title{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.gp-agent-title strong{overflow:hidden;color:var(--gp-ink);font-size:13px;font-weight:680;text-overflow:ellipsis;white-space:nowrap}
.gp-agent-title span{overflow:hidden;color:var(--gp-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.gp-agent-tool{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;padding:0;border:1px solid transparent;border-radius:9px;color:var(--gp-muted);background:transparent}
.gp-agent-tool:hover,.gp-agent-tool[aria-pressed="true"]{color:var(--gp-ink);border-color:var(--gp-line);background:var(--gp-hover)}
.gp-agent-search{padding:9px 12px;border-bottom:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 52%,transparent)}
.gp-agent-search label{display:block}
.gp-agent-search label>span{display:block;margin:0 0 5px 2px;color:var(--gp-muted);font-size:10px;font-weight:620}
.gp-agent-facts{display:flex;align-items:center;gap:5px 12px;flex-wrap:wrap;min-height:34px;padding:6px 14px;border-bottom:1px solid var(--gp-line);color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--gp-layout) 74%,var(--gp-surface))}
.gp-agent-facts span{white-space:nowrap}
.gp-agent-facts b{color:var(--gp-ink);font-weight:650}
.gp-agent-conversation{min-height:0;flex:1;overflow:auto;padding:16px 14px 24px;scrollbar-width:thin;scroll-behavior:smooth}
.gp-agent-conversation:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:-2px}
.gp-agent-turn{display:flex;flex-direction:column;gap:10px;max-width:840px;margin:0 auto 22px}
.gp-agent-turn:last-of-type{margin-bottom:4px}
.gp-chat-user{align-self:flex-end;max-width:90%;padding:10px 12px;border:1px solid color-mix(in srgb,var(--gp-info) 26%,var(--gp-line));border-radius:14px 14px 4px 14px;background:color-mix(in srgb,var(--gp-info) 7%,var(--gp-surface));box-shadow:0 1px 0 var(--gp-shine)}
.gp-chat-user>span{display:block;margin-bottom:3px;color:var(--gp-info);font-size:9.5px;font-weight:680;letter-spacing:.04em}
.gp-chat-user>b{display:block;color:var(--gp-ink);font-size:12.5px;font-weight:660}
.gp-chat-user p{margin:4px 0 0;color:var(--gp-muted);font-size:11.5px;line-height:1.58;white-space:pre-wrap}
.gp-chat-assistant{display:grid;grid-template-columns:29px minmax(0,1fr);align-items:start;gap:9px}
.gp-chat-avatar{padding-top:2px}
.gp-chat-message{min-width:0;padding:0 1px}
.gp-chat-message-head{display:flex;align-items:center;gap:6px 9px;flex-wrap:wrap;min-height:25px;color:var(--gp-muted);font-size:9.5px}
.gp-chat-message-head strong{color:var(--gp-ink);font-size:12px;font-weight:680}
.gp-chat-message-head time,.gp-chat-message-head span{white-space:nowrap}
.gp-chat-markdown{margin-top:7px;color:var(--gp-ink);font-size:13px;line-height:1.76;overflow-wrap:anywhere}
.gp-chat-markdown>:first-child{margin-top:0}
.gp-chat-markdown>:last-child{margin-bottom:0}
.gp-chat-assistant.is-live .gp-chat-message{padding:10px 11px 11px;border:1px solid color-mix(in srgb,var(--gp-info) 34%,var(--gp-line));border-radius:4px 14px 14px 14px;background:color-mix(in srgb,var(--gp-info) 4%,var(--gp-surface))}
.gp-chat-stream{padding-left:2px}
.gp-chat-thinking{display:flex;align-items:center;gap:7px;margin-top:9px;color:var(--gp-muted);font-size:11px}
.gp-chat-thinking i{width:7px;height:7px;border-radius:50%;background:var(--gp-info);animation:gp-trace-pulse 1.5s ease-in-out infinite}
.gp-agent-process{margin-top:8px;border:1px solid var(--gp-line);border-radius:10px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent);overflow:hidden}
.gp-agent-process summary{display:flex;align-items:center;gap:6px 8px;min-height:36px;padding:7px 9px;color:var(--gp-muted);font-size:10px;list-style:none;cursor:pointer;user-select:none}
.gp-agent-process summary::-webkit-details-marker{display:none}
.gp-agent-process summary:hover{color:var(--gp-ink);background:var(--gp-hover)}
.gp-agent-process summary b{color:var(--gp-ink);font-weight:650}
.gp-agent-process summary i{margin-left:auto;color:var(--gp-faint);font-style:normal}
.gp-agent-process[open] summary{border-bottom:1px solid var(--gp-line)}
.gp-agent-process[open] summary i{font-size:0}
.gp-agent-process[open] summary i::after{content:'\u6536\u8D77';font-size:10px}
.gp-agent-process .gp-trace-list{padding:3px 9px 4px}
.gp-agent-process.is-empty{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;color:var(--gp-muted);font-size:10px}
.gp-agent-process.is-empty small{white-space:nowrap}
.gp-agent-empty{max-width:360px;margin:64px auto;text-align:center;color:var(--gp-muted)}
.gp-agent-empty .gp-medal{margin:0 auto 10px}
.gp-agent-empty h3{margin:0;color:var(--gp-ink);font-size:14px;font-weight:660}
.gp-agent-empty p{margin:7px 0 0;font-size:11.5px;line-height:1.7}
.gp-agent-composer{display:grid;grid-template-columns:minmax(0,1fr) 42px;gap:8px;padding:10px 12px 12px;border-top:1px solid var(--gp-line);background:color-mix(in srgb,var(--gp-surface) 88%,var(--gp-layout))}
.gp-agent-composer textarea{width:100%;min-height:54px;max-height:140px;resize:vertical;padding:9px 10px;border:1px solid var(--gp-line);border-radius:12px;color:var(--gp-ink);background:var(--gp-raised);font-size:12px;line-height:1.55;outline:none}
.gp-agent-composer textarea:focus{border-color:var(--gp-selected-border);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp-selected-border) 12%,transparent)}
.gp-agent-composer textarea::placeholder{color:var(--gp-faint)}
.gp-agent-composer>button{display:grid;place-items:center;width:42px;height:42px;align-self:end;padding:0;border:0;border-radius:12px;color:var(--gp-ink-inverse);background:var(--gp-gold);box-shadow:0 6px 16px var(--gp-shadow)}
.gp-agent-composer>button:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-1px)}
.gp-agent-composer>button:disabled{opacity:.38;box-shadow:none}
.gp-agent-send-error{grid-column:1/-1;color:var(--gp-danger);font-size:10.5px;line-height:1.5}
.gp-agent-compose-off{grid-column:1/-1;display:flex;flex-direction:column;gap:2px;padding:4px 2px;color:var(--gp-muted);font-size:10.5px}
.gp-agent-compose-off b{color:var(--gp-ink);font-size:11.5px;font-weight:640}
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
.gp-drawer{display:flex;flex-direction:column;gap:12px;width:min(580px,97vw);height:100%;padding:20px;border-left:1px solid var(--gp-line-strong);color:var(--gp-ink);background:var(--gp-layout);box-shadow:-24px 0 70px var(--gp-shadow-strong);animation:gp-drawer-in 300ms var(--gp-ease) both}
.gp-drawer-head{display:flex;align-items:center;gap:10px;padding-bottom:13px;border-bottom:1px solid var(--gp-line)}
.gp-drawer-identity{min-width:0;flex:1}
.gp-drawer-identity strong{display:block;color:var(--seat-hue,var(--gp-ink));font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:19px;font-weight:650}
.gp-drawer-identity small{display:block;margin-top:3px;color:var(--gp-muted);font-size:10.5px}
.gp-drawer-tabs [role="tablist"]{display:flex;gap:3px;padding:3px;border:1px solid var(--gp-line);border-radius:11px;background:color-mix(in srgb,var(--gp-surface) 60%,transparent)}
.gp-drawer-tabs [role="tab"],.gp-drawer-tabs [role="tablist"] button{flex:1;min-height:34px;border:0;border-radius:8px;color:var(--gp-muted);background:transparent;font-size:11.5px}
.gp-drawer-tabs [aria-selected="true"]{color:var(--gp-ink)!important;background:var(--gp-selected-fill)!important;box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp-drawer-body{min-height:0;flex:1;overflow:auto;display:flex;flex-direction:column;gap:9px;padding-right:2px;scrollbar-width:thin}
.gp-track-panel{display:flex;flex-direction:column;gap:12px;padding-bottom:8px}
.gp-track-search{position:sticky;top:-1px;z-index:3;padding:1px 0 8px;background:linear-gradient(var(--gp-layout) 78%,transparent)}
.gp-track-search-label{display:block;margin:0 0 5px 2px;color:var(--gp-muted);font-size:10px;font-weight:620;letter-spacing:.04em}
.gp-track-overview{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.gp-track-stat{min-width:0;padding:10px 9px;border:1px solid var(--gp-line);border-radius:12px;background:linear-gradient(145deg,color-mix(in srgb,var(--gp-surface) 78%,transparent),color-mix(in srgb,var(--seat-hue,var(--gp-info)) 5%,transparent))}
.gp-track-stat>span{display:block;color:var(--gp-muted);font-size:10px;letter-spacing:.04em}
.gp-track-stat b{display:block;margin-top:3px;overflow:hidden;color:var(--gp-ink);font-size:14px;font-weight:690;font-variant-numeric:tabular-nums;text-overflow:ellipsis;white-space:nowrap}
.gp-track-stat small{display:block;margin-top:2px;overflow:hidden;color:var(--gp-faint);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp-track-card{overflow:hidden;border:1px solid var(--gp-line);border-radius:14px;background:var(--gp-surface);box-shadow:0 1px 0 var(--gp-shine)}
.gp-track-head{display:flex;align-items:center;gap:8px;min-height:44px;padding:9px 12px;list-style:none;cursor:pointer;user-select:none;font-size:11px;background:linear-gradient(90deg,color-mix(in srgb,var(--seat-hue,var(--gp-info)) 6%,var(--gp-panel)),var(--gp-panel) 60%)}
.gp-track-head::-webkit-details-marker{display:none}
.gp-track-head:hover{background:var(--gp-hover)}
.gp-track-card[open] .gp-track-head{border-bottom:1px solid var(--gp-line)}
.gp-track-round-no{color:var(--gp-ink);font-family:var(--font-serif,"Noto Serif SC","Songti SC",STSong,serif);font-size:13px;font-weight:680}
.gp-track-bar{width:70px;height:4px;margin-left:auto;border-radius:4px;background:color-mix(in srgb,var(--gp-ink) 8%,transparent);overflow:hidden}
.gp-track-bar i{display:block;height:100%;border-radius:inherit;background:var(--seat-hue,var(--gp-ink));transition:width 240ms var(--gp-ease)}
.gp-track-toggle{color:var(--gp-faint);font-size:9.5px}
.gp-track-body{display:flex;flex-direction:column;gap:10px;padding:10px}
.gp-track-turn,.gp-track-failed,.gp-track-live{padding:11px;border:1px solid var(--gp-line);border-radius:12px;background:color-mix(in srgb,var(--gp-surface) 72%,var(--gp-layout))}
.gp-track-turn-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:9px;border-bottom:1px solid var(--gp-line)}
.gp-track-turn-head>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}
.gp-track-turn-kicker{color:var(--seat-hue,var(--gp-info));font-size:10.5px;font-weight:690;letter-spacing:.05em}
.gp-track-turn-head b{color:var(--gp-ink);font-size:12.5px;font-weight:620}
.gp-track-turn-metrics{display:flex;align-items:center;justify-content:flex-end;gap:5px 8px;flex-wrap:wrap;color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-trace-state{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;font-size:9.5px;font-weight:680;line-height:1.35;white-space:nowrap}
.gp-trace-state.is-running{color:var(--gp-info);background:color-mix(in srgb,var(--gp-info) 12%,transparent)}
.gp-trace-state.is-completed{color:var(--gp-ok);background:color-mix(in srgb,var(--gp-ok) 12%,transparent)}
.gp-trace-state.is-failed{color:var(--gp-danger);background:color-mix(in srgb,var(--gp-danger) 12%,transparent)}
.gp-trace-state.is-cancelled{color:var(--gp-muted);background:color-mix(in srgb,var(--gp-muted) 10%,transparent)}
.gp-trace-state.is-info{color:var(--gp-warn);background:color-mix(in srgb,var(--gp-warn) 12%,transparent)}
.gp-trace-list{display:flex;flex-direction:column;padding-top:5px}
.gp-trace-item{position:relative;display:grid;grid-template-columns:30px minmax(0,1fr);gap:8px;padding:7px 0;min-height:48px}
.gp-trace-item:not(:last-child)::before{content:'';position:absolute;left:14px;top:33px;bottom:-12px;width:1px;background:var(--gp-line-strong)}
.gp-trace-node{position:relative;z-index:1;display:grid;place-items:center;width:29px;height:29px;border:1px solid var(--gp-line);border-radius:9px;color:var(--gp-muted);background:var(--gp-raised)}
.gp-trace-item.is-running .gp-trace-node{color:var(--gp-info);border-color:color-mix(in srgb,var(--gp-info) 42%,var(--gp-line));background:color-mix(in srgb,var(--gp-info) 10%,var(--gp-raised));box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-info) 6%,transparent)}
.gp-trace-item.is-completed .gp-trace-node{color:var(--gp-ok);border-color:color-mix(in srgb,var(--gp-ok) 32%,var(--gp-line))}
.gp-trace-item.is-failed .gp-trace-node{color:var(--gp-danger);border-color:color-mix(in srgb,var(--gp-danger) 38%,var(--gp-line));background:color-mix(in srgb,var(--gp-danger) 8%,var(--gp-raised))}
.gp-trace-content{min-width:0;padding-top:1px}
.gp-trace-title{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.gp-trace-title b{min-width:0;color:var(--gp-ink);font-size:12px;font-weight:620;line-height:1.5;overflow-wrap:anywhere}
.gp-trace-title time{flex:none;color:var(--gp-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp-trace-content p{margin:3px 0 0;color:var(--gp-muted);font-size:10.5px;line-height:1.55;overflow-wrap:anywhere}
.gp-trace-meta{display:flex;gap:4px 8px;flex-wrap:wrap;align-items:center;margin-top:4px;color:var(--gp-faint);font-size:9.5px;line-height:1.45}
.gp-trace-meta .gp-trace-state{padding:1px 5px}
.gp-trace-legacy{display:flex;flex-direction:column;gap:2px;margin-top:8px;padding:8px 9px;border:1px dashed var(--gp-line-strong);border-radius:9px;color:var(--gp-muted);background:color-mix(in srgb,var(--gp-surface) 52%,transparent);font-size:10.5px;line-height:1.55}
.gp-trace-legacy b{color:var(--gp-ink);font-size:11px}
.gp-trace-output{margin-top:7px;border-top:1px solid var(--gp-line)}
.gp-trace-output summary{min-height:36px;padding:9px 0 2px;color:var(--gp-muted);font-size:10.5px;cursor:pointer}
.gp-trace-output summary:hover{color:var(--gp-ink)}
.gp-trace-output-body{padding:7px 2px 2px;color:var(--gp-ink);font-size:12px;line-height:1.7}
.gp-track-live{border-color:color-mix(in srgb,var(--gp-info) 42%,var(--gp-line));background:linear-gradient(145deg,color-mix(in srgb,var(--gp-info) 8%,var(--gp-surface)),var(--gp-surface) 58%)}
.gp-track-live>header{display:flex;align-items:center;gap:7px;padding-bottom:8px;border-bottom:1px solid color-mix(in srgb,var(--gp-info) 20%,var(--gp-line))}
.gp-track-live>header b{min-width:0;flex:1;color:var(--gp-ink);font-size:12px;font-weight:650}
.gp-track-live>header span:last-child{color:var(--gp-muted);font-size:10px;font-variant-numeric:tabular-nums}
.gp-track-live-pulse{width:8px;height:8px;flex:none;border-radius:50%;background:var(--gp-info);box-shadow:0 0 0 4px color-mix(in srgb,var(--gp-info) 14%,transparent);animation:gp-trace-pulse 1.5s ease-in-out infinite}
.gp-track-live-buffer{margin-top:7px;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--gp-info) 6%,var(--gp-layout))}
.gp-track-live-buffer span{display:block;color:var(--gp-info);font-size:9.5px;font-weight:680;letter-spacing:.05em}
.gp-track-live-buffer p{margin:3px 0 0;color:var(--gp-ink);font-size:11.5px;line-height:1.6;white-space:pre-wrap}
.gp-track-failed{border-color:color-mix(in srgb,var(--gp-danger) 34%,var(--gp-line));background:color-mix(in srgb,var(--gp-danger) 4%,var(--gp-surface))}
.gp-track-failed>header{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;color:var(--gp-muted);font-size:10px}
.gp-track-failed>header b{color:var(--gp-ink);font-size:12px}
.gp-track-failed-reason{margin:8px 0 0;color:var(--gp-danger);font-size:11.5px;line-height:1.6;overflow-wrap:anywhere}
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
@keyframes gp-agent-pane-in{from{opacity:.72;transform:translateX(22px)}to{opacity:1;transform:none}}
@keyframes gp-breathe{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 48%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,var(--seat-hue,var(--gp-info)) 8%,transparent)}}
@keyframes gp-topo-dash{to{stroke-dashoffset:-22}}
@keyframes gp-shimmer{from{background-position:100% 0}to{background-position:-100% 0}}
@keyframes gp-trace-pulse{0%,100%{transform:scale(.9);opacity:.72}50%{transform:scale(1.12);opacity:1}}
@media (max-width:560px){
  .gp-track-overview{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp-track-head{flex-wrap:wrap}
  .gp-track-bar{display:none}
  .gp-track-turn-head{flex-direction:column}
  .gp-track-turn-metrics{justify-content:flex-start}
}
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
  .gp-root.has-agent-pane,.gp-root.is-rail-collapsed.has-agent-pane{display:block}
  .gp-agent-pane{position:fixed;z-index:90;right:0;top:0;bottom:0;width:min(660px,100vw);box-shadow:-24px 0 70px var(--gp-shadow-strong)}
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
  .gp-agent-back span,.gp-agent-crumb-sep{display:none}
  .gp-agent-conversation{padding:13px 10px 20px}
  .gp-chat-user{max-width:96%}
  .gp-agent-facts{gap:4px 9px;padding-inline:11px}
  .gp-agent-composer{padding:9px 10px 10px}
}
@media (prefers-reduced-motion:reduce){
  .gp-root *,.gp-root *::before,.gp-root *::after,.gp-drawer-layer *,.gp-drawer-layer *::before,.gp-drawer-layer *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}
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
var syncPantheonNativeWorkspaces = async () => {
  try {
    const inv = await api("inventory");
    assignPantheonWorkspaces(inv.sessions.map((s) => s.workspaceId || ""));
    await api("syncWorkspaceRooms");
  } catch {
  }
};
var fmtTime = (ts) => {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  const year = d.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : d.getFullYear() + "/";
  return `${year}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
var fmtTraceSpan = (ms) => {
  const value = Math.max(0, Math.round(Number(ms) || 0));
  if (value < 1e3) return value + " ms";
  if (value < 6e4) return (value / 1e3).toFixed(value < 1e4 ? 1 : 0) + " \u79D2";
  return Math.floor(value / 6e4) + " \u5206 " + Math.round(value % 6e4 / 1e3) + " \u79D2";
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
var pantheonBoardAssignmentsKey = "gaea.board-workspaces.v1";
var pantheonBoardLabel = "\u4F17\u795E\u6BBF";
var assignPantheonWorkspaces = (workspaceIds) => {
  const ids = [...new Set(workspaceIds.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!ids.length) return;
  try {
    const raw = JSON.parse(window.localStorage.getItem(pantheonBoardAssignmentsKey) || "{}");
    const source = raw && raw.assignments && typeof raw.assignments === "object" ? raw.assignments : {};
    const assignments = {};
    let changed = false;
    for (const [id, value] of Object.entries(source)) {
      const list = Array.isArray(value) ? value.map(String).filter(Boolean) : [];
      assignments[id] = list;
    }
    for (const id of ids) {
      const list = assignments[id] || [];
      if (list.includes(pantheonBoardLabel)) continue;
      assignments[id] = [...list, pantheonBoardLabel];
      changed = true;
    }
    if (!changed) return;
    window.localStorage.setItem(pantheonBoardAssignmentsKey, JSON.stringify({ version: 2, assignments }));
    window.dispatchEvent(new CustomEvent("gaea-board-assignments-changed"));
  } catch {
  }
};
var V5_STYLE = `
.gp5-root{
  --gp-gold:var(--dsw-alias-brand-primary);--gp-gold-strong:var(--dsw-alias-brand-primary);
  --gp-gold-soft:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);
  --gp-gold-faint:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);
  --gp-ink:var(--dsw-alias-label-primary);--gp-muted:var(--dsw-alias-label-secondary);--gp-faint:var(--dsw-alias-label-tertiary);
  --gp-line:var(--dsw-alias-border-l2);--gp-line-strong:var(--dsw-alias-border-l4);
  --gp-surface:var(--dsw-alias-bg-layer-1);--gp-layout:var(--dsw-alias-bg-base);
  --gp-panel:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,var(--dsw-alias-bg-base));
  --gp-raised:var(--dsw-alias-bg-layer-2);--gp-hover:var(--dsw-alias-interactive-bg-hover);
  --gp-selected-fill:var(--dsw-alias-appearance-selected-fill);--gp-selected-border:var(--dsw-alias-appearance-selected-border);
  --gp-ink-inverse:var(--dsw-alias-label-primary-inverted);--gp-info:var(--dsw-alias-state-business-primary);
  --gp-ok:var(--dsw-alias-state-success-primary);--gp-warn:var(--dsw-alias-state-warn-primary);
  --gp-warn-label:var(--dsw-alias-state-warn-label);--gp-danger:var(--dsw-alias-state-error-primary);
  --gp-done:var(--dsw-alias-state-done-primary);--gp-shadow:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 16%,transparent);
  --gp-shadow-strong:color-mix(in srgb,var(--dsw-alias-tooltip-bg) 24%,transparent);
  --gp-shine:color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 26%,transparent);--gp-ease:cubic-bezier(.22,1,.36,1);
  --gp5-bg:var(--dsw-alias-bg-base);--gp5-panel:var(--dsw-alias-bg-layer-1);--gp5-raised:var(--dsw-alias-bg-layer-2);
  --gp5-line:var(--dsw-alias-border-l2);--gp5-strong:var(--dsw-alias-border-l4);
  --gp5-ink:var(--dsw-alias-label-primary);--gp5-muted:var(--dsw-alias-label-secondary);--gp5-faint:var(--dsw-alias-label-tertiary);
  --gp5-brand:var(--dsw-alias-brand-primary);--gp5-info:var(--dsw-alias-state-business-primary);
  --gp5-ok:var(--dsw-alias-state-success-primary);--gp5-warn:var(--dsw-alias-state-warn-primary);--gp5-danger:var(--dsw-alias-state-error-primary);
  --gp5-shadow:var(--gp-shadow);--gp5-shine:var(--gp-shine);
  position:relative;display:grid;grid-template-columns:minmax(0,1fr);width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;
  border-radius:14px;color:var(--gp5-ink);background:var(--gp5-bg);font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);
}
.gp5-root.has-session-pane{grid-template-columns:236px minmax(0,1fr) clamp(440px,42vw,680px)}
.gp5-root *,.gp5-root *::before,.gp5-root *::after{box-sizing:border-box}
.gp5-root button,.gp5-root input,.gp5-root textarea,.gp5-root select{font:inherit}
.gp5-root button{cursor:pointer}
.gp5-root button:disabled{cursor:not-allowed}
.gp5-root button:focus-visible,.gp5-root input:focus-visible,.gp5-root textarea:focus-visible,.gp5-root select:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:2px}
.gp5-shell{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.gp5-issue-rail{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 86%,var(--gp5-bg))}
.gp5-rail-head{display:flex;align-items:center;gap:9px;padding:13px 12px 10px}
.gp5-rail-head .gp5-brand-mark{width:32px;height:32px;border-radius:9px}
.gp5-rail-head strong{display:block;color:var(--gp5-ink);font-size:13px;font-weight:700;line-height:1.2}
.gp5-rail-head span{display:block;margin-top:2px;color:var(--gp5-muted);font-size:9.5px}
.gp5-rail-new{padding:0 10px 10px}
.gp5-rail-new .gp5-btn{width:100%;justify-content:center;min-height:38px}
.gp5-rail-tools{padding:0 10px 9px}
.gp5-rail-search{position:relative;display:block;margin-bottom:7px}
.gp5-rail-search input{width:100%;height:34px;padding:0 9px 0 30px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:10.5px}
.gp5-rail-search svg{position:absolute;left:9px;top:9px;color:var(--gp5-faint);pointer-events:none}
.gp5-rail-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border:1px solid var(--gp5-line);border-radius:9px;background:var(--gp5-raised)}
.gp5-rail-filters button{min-height:27px;padding:0 3px;border:0;border-radius:6px;color:var(--gp5-muted);background:transparent;font-size:9.5px}
.gp5-rail-filters button.is-active{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border);font-weight:650}
.gp5-rail-list{min-height:0;flex:1;overflow:auto;padding:0 7px 10px;scrollbar-width:thin}
.gp5-rail-section{display:flex;align-items:center;justify-content:space-between;padding:7px 5px 6px;color:var(--gp5-faint);font-size:9px;font-weight:650;letter-spacing:.06em}
.gp5-rail-rowwrap{position:relative}
.gp5-rail-row{display:grid;grid-template-columns:7px minmax(0,1fr);align-items:start;gap:8px;width:100%;min-width:0;padding:9px 28px 9px 8px;border:1px solid transparent;border-radius:10px;color:inherit;text-align:left;background:transparent}
.gp5-rail-row:hover{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-rail-row.is-active{border-color:color-mix(in srgb,var(--gp5-brand) 38%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel))}
.gp5-rail-dot{width:7px;height:7px;margin-top:5px;border-radius:50%;background:var(--gp5-faint)}
.gp5-rail-dot.is-running{background:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 14%,transparent)}
.gp5-rail-dot.is-completed{background:var(--gp5-ok)}.gp5-rail-dot.is-failed{background:var(--gp5-danger)}.gp5-rail-dot.is-warn{background:var(--gp5-warn)}
.gp5-rail-row strong{display:block;overflow:hidden;color:var(--gp5-ink);font-size:11px;font-weight:640;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-rail-row small{display:block;margin-top:2px;overflow:hidden;color:var(--gp5-muted);font-size:9px;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}
.gp5-rail-del{position:absolute;right:5px;top:7px;display:grid;place-items:center;width:23px;height:23px;padding:0;border:1px solid transparent;border-radius:7px;color:var(--gp5-faint);background:transparent;opacity:0}
.gp5-rail-rowwrap:hover .gp5-rail-del,.gp5-rail-del:focus-visible{opacity:1}
.gp5-rail-del:hover{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 28%,var(--gp5-line))}
.gp5-rail-empty{padding:24px 10px;color:var(--gp5-muted);text-align:center;font-size:10.5px;line-height:1.65}
.gp5-rail-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:10px 11px 12px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:9px}
.gp5-rail-foot .gp-medal{width:20px;height:20px;font-size:8px}
.gp5-rail-foot .is-off{opacity:.42}
.gp5-topbar{display:flex;align-items:center;gap:10px;min-height:56px;padding:9px 18px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 88%,transparent)}
.gp5-brand{display:flex;align-items:center;gap:10px;min-width:0}
.gp5-brand-mark{display:grid;place-items:center;width:34px;height:34px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-brand);background:var(--gp5-raised)}
.gp5-brand strong{display:block;color:var(--gp5-ink);font-size:14px;font-weight:690;line-height:1.2}
.gp5-brand span{display:block;margin-top:2px;color:var(--gp5-muted);font-size:10px}
.gp5-topbar-space{flex:1}
.gp5-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px;font-weight:600;white-space:nowrap}
.gp5-btn:hover:not(:disabled){border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-btn.is-primary{border-color:var(--gp5-brand);color:var(--gp-ink-inverse);background:var(--gp5-brand)}
.gp5-btn.is-primary:hover:not(:disabled){filter:brightness(1.07);background:var(--gp5-brand)}
.gp5-btn.is-quiet{border-color:transparent;background:transparent;color:var(--gp5-muted)}
.gp5-btn.is-danger{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 34%,var(--gp5-line))}
.gp5-btn:disabled{opacity:.46}
.gp5-home{min-height:0;flex:1;overflow:auto;padding:28px clamp(18px,4vw,54px) 44px}
.gp5-home-inner{max-width:1160px;margin:0 auto}
.gp5-launcher-inner{max-width:920px}
.gp5-launch-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:24px;padding:24px;border:1px solid var(--gp5-line);border-radius:16px;background:var(--gp5-panel)}
.gp5-launch-copy{min-width:0}
.gp5-launch-label{display:inline-flex;padding:3px 8px;border:1px solid color-mix(in srgb,var(--gp5-brand) 30%,var(--gp5-line));border-radius:6px;color:var(--gp5-brand);background:var(--gp5-raised);font-size:10px;font-weight:650}
.gp5-launch-card h1{margin:12px 0 0;color:var(--gp5-ink);font-size:25px;font-weight:710;letter-spacing:-.025em;line-height:1.25}
.gp5-launch-card p{max-width:600px;margin:8px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.75}
.gp5-launch-panel{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-top:12px;padding:14px 16px;border:1px solid var(--gp5-line);border-radius:14px;background:color-mix(in srgb,var(--gp5-panel) 72%,var(--gp5-bg))}
.gp5-launch-stats{display:flex;align-items:center;gap:22px}
.gp5-launch-stats div{display:flex;flex-direction:column;gap:2px}
.gp5-launch-stats strong{color:var(--gp5-ink);font-size:18px;font-weight:680;font-variant-numeric:tabular-nums}
.gp5-launch-stats span{color:var(--gp5-faint);font-size:10px}
.gp5-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.gp5-lobby{position:relative;padding:0;background:radial-gradient(ellipse 72% 48% at 50% -8%,color-mix(in srgb,var(--gp5-brand) 10%,transparent) 0,transparent 74%)}
.gp5-lobby-inner{width:min(100%,920px);margin:0 auto;padding:clamp(58px,10vh,118px) clamp(20px,5vw,56px) 56px}
.gp5-lobby-refresh{position:absolute;right:clamp(14px,2.4vw,30px);top:16px;display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 10px;border:1px solid transparent;border-radius:10px;color:var(--gp5-muted);background:transparent;font-size:10.5px;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),border-color 160ms var(--gp-ease)}
.gp5-lobby-refresh:hover{color:var(--gp5-ink);border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-lobby-head{display:flex;flex-direction:column;align-items:center;text-align:center}
.gp5-lobby-kicker{display:inline-flex;align-items:center;gap:10px;color:var(--gp5-muted);font-size:11.5px;font-weight:650;letter-spacing:.18em}
.gp5-lobby-kicker>span{display:grid;place-items:center;width:34px;height:34px;border:1px solid color-mix(in srgb,var(--gp5-brand) 32%,var(--gp5-line));border-radius:11px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel));letter-spacing:0}
.gp5-lobby-head h1{margin:26px 0 0;color:var(--gp5-ink);font-size:clamp(38px,5vw,58px);font-weight:720;line-height:1.14;letter-spacing:-.025em;text-wrap:balance}
.gp5-lobby-head h1 span{display:block;color:var(--gp5-brand);font-weight:650}
.gp5-lobby-head p{max-width:690px;margin:20px 0 0;color:var(--gp5-muted);font-size:14px;line-height:1.9;letter-spacing:.005em;text-wrap:pretty}
.gp5-invoke{position:relative;margin-top:38px;overflow:hidden;border:1px solid color-mix(in srgb,var(--gp5-brand) 18%,var(--gp5-line));border-radius:24px;background:var(--gp5-panel);box-shadow:0 28px 72px -50px color-mix(in srgb,var(--gp5-ink) 58%,transparent),inset 0 1px 0 var(--gp5-shine);transition:border-color 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp5-invoke:focus-within{border-color:color-mix(in srgb,var(--gp5-brand) 52%,var(--gp5-line));box-shadow:0 28px 72px -48px color-mix(in srgb,var(--gp5-brand) 34%,transparent),0 0 0 4px color-mix(in srgb,var(--gp5-brand) 8%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-invoke textarea{display:block;width:100%;min-height:158px;max-height:360px;padding:24px 26px 10px;border:0;border-radius:24px 24px 0 0;outline:none;resize:none;color:var(--gp5-ink);background:transparent;font-size:17px;line-height:1.82;letter-spacing:.005em;scrollbar-width:thin}
.gp5-invoke textarea::placeholder{color:var(--gp5-faint);opacity:1}
.gp5-invoke-bar{display:flex;align-items:center;gap:12px;padding:8px 14px 14px 16px}
.gp5-invoke-summary{min-width:0;display:flex;align-items:center;gap:9px;min-height:46px;padding:4px 10px 4px 5px;border:1px solid transparent;border-radius:13px;color:var(--gp5-ink);text-align:left;background:transparent;transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-invoke-summary:hover,.gp5-invoke-summary[aria-expanded="true"]{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-invoke-summary-mark{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:10px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 9%,var(--gp5-raised))}
.gp5-invoke-summary-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-invoke-summary-copy b{font-size:11.5px;font-weight:680;line-height:1.25}
.gp5-invoke-summary-copy small{max-width:250px;overflow:hidden;color:var(--gp5-muted);font-size:9.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.gp5-invoke-summary-action{margin-left:2px;color:var(--gp5-brand);font-size:10px;font-weight:660;white-space:nowrap}
.gp5-invoke-keys{display:inline-flex;align-items:center;gap:5px;margin-left:auto;color:var(--gp5-faint);font-size:9.5px;white-space:nowrap}
.gp5-invoke-keys kbd{display:inline-flex;align-items:center;min-height:22px;padding:0 6px;border:1px solid var(--gp5-line);border-radius:6px;color:var(--gp5-muted);background:var(--gp5-raised);font:inherit;font-size:9px;box-shadow:0 1px 0 var(--gp5-line)}
.gp5-invoke-keys span+span{margin-left:5px}
.gp5-invoke-start{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:116px;min-height:46px;padding:0 19px;border:1px solid var(--gp5-brand);border-radius:13px;color:var(--gp-ink-inverse);background:var(--gp5-brand);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gp-ink-inverse) 18%,transparent),0 10px 24px -18px var(--gp5-brand);font-size:12.5px;font-weight:680;white-space:nowrap;transition:transform 160ms var(--gp-ease),filter 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease)}
.gp5-invoke-start:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-1px);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gp-ink-inverse) 18%,transparent),0 14px 28px -18px var(--gp5-brand)}
.gp5-invoke-start:active:not(:disabled){transform:translateY(0) scale(.985)}
.gp5-invoke-start:disabled{opacity:.42}
.gp5-invoke-spinner{width:13px;height:13px;border:1.5px solid color-mix(in srgb,var(--gp-ink-inverse) 36%,transparent);border-top-color:var(--gp-ink-inverse);border-radius:50%;animation:gp5-lobby-spin .8s linear infinite}
.gp5-invoke-settings{padding:22px 24px 20px;border-top:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 90%,var(--gp5-bg));animation:gp5-lobby-settings-in 180ms var(--gp-ease) both}
.gp5-setup-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:18px 20px}
.gp5-setup-field{min-width:0;display:flex;flex-direction:column;gap:8px}
.gp5-setup-field>span{display:flex;align-items:center;gap:7px;color:var(--gp5-muted);font-size:10.5px;font-weight:650;letter-spacing:.035em}
.gp5-setup-field>span small{color:var(--gp5-faint);font-size:9.5px;font-weight:520;letter-spacing:0}
.gp5-setup-field select{width:100%;height:44px;padding:0 12px;border:1px solid var(--gp5-line);border-radius:12px;outline:none;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px}
.gp5-setup-field select:focus{border-color:var(--gp5-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-brand) 10%,transparent)}
.gp5-setup-seats{grid-column:1/-1}
.gp5-path-picker{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;min-height:44px;padding:4px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-raised)}
.gp5-path-picker button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;min-width:0;padding:5px 10px;border:1px solid transparent;border-radius:9px;color:var(--gp5-muted);background:transparent;text-align:left}
.gp5-path-picker button:hover{color:var(--gp5-ink)}
.gp5-path-picker button.is-selected{border-color:color-mix(in srgb,var(--gp5-brand) 34%,var(--gp5-line));color:var(--gp5-ink);background:var(--gp5-panel);box-shadow:0 1px 0 var(--gp5-shine)}
.gp5-path-picker b{font-size:11px;font-weight:680;white-space:nowrap}
.gp5-path-picker small{overflow:hidden;color:var(--gp5-faint);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-setup-seat-list{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.gp5-setup-seat{min-width:0;display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 8px;border:1px solid var(--gp5-line);border-radius:12px;color:var(--gp5-muted);background:var(--gp5-raised);text-align:left;transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),opacity 160ms var(--gp-ease)}
.gp5-setup-seat:hover:not(:disabled){border-color:var(--gp5-strong);color:var(--gp5-ink)}
.gp5-setup-seat.is-selected{border-color:color-mix(in srgb,var(--gp5-brand) 48%,var(--gp5-line));color:var(--gp5-ink);background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel))}
.gp5-setup-seat:disabled{opacity:.42}
.gp5-setup-seat>.gp-medal{flex:none}
.gp5-setup-seat>span{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-setup-seat b,.gp5-setup-seat small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-setup-seat b{font-size:10.5px;font-weight:680}
.gp5-setup-seat small{color:var(--gp5-faint);font-size:8.5px}
.gp5-setup-seat>i{position:relative;width:16px;height:16px;flex:none;margin-left:auto;border:1px solid var(--gp5-strong);border-radius:50%;background:var(--gp5-panel)}
.gp5-setup-seat.is-selected>i{border-color:var(--gp5-brand);background:var(--gp5-brand)}
.gp5-setup-seat.is-selected>i::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid var(--gp-ink-inverse);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.gp5-setup-note{display:flex;align-items:center;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:10px;line-height:1.65}
.gp5-setup-note>.gp5-seat-dock-chair{display:inline-flex;align-items:center;min-height:26px;flex:none;padding:0 8px;border-radius:7px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:9.5px;font-weight:680;white-space:nowrap}
.gp5-lobby-error{margin:0 18px 16px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--gp5-danger) 35%,var(--gp5-line));border-radius:10px;color:var(--gp5-danger);background:color-mix(in srgb,var(--gp5-danger) 5%,transparent);font-size:10.5px;line-height:1.55}
.gp5-lobby-foot{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:18px 6px 0;color:var(--gp5-faint);font-size:10px;line-height:1.5}
.gp5-lobby-presence{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.gp5-lobby-presence i{width:6px;height:6px;border-radius:50%;background:var(--gp5-faint)}
.gp5-lobby-presence i.is-online{background:var(--gp5-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-ok) 12%,transparent)}
.gp5-lobby-foot-links{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:15px}
.gp5-lobby-recent{min-width:0;display:inline-flex;align-items:center;gap:6px;max-width:min(48vw,360px);min-height:28px;padding:0 2px;border:0;color:var(--gp5-faint);background:transparent;font-size:10px}
.gp5-lobby-recent:hover{color:var(--gp5-ink)}
.gp5-lobby-recent span{flex:none;color:var(--gp5-muted)}
.gp5-lobby-recent b{overflow:hidden;font-weight:560;text-overflow:ellipsis;white-space:nowrap}
.gp5-legacy-toggle{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 2px;border:0;color:var(--gp5-muted);background:transparent;font-size:10px}
.gp5-legacy-toggle:hover{color:var(--gp5-ink)}
.gp5-legacy-toggle span{display:inline-grid;place-items:center;min-width:19px;height:19px;padding:0 5px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-panel);font-size:8.5px;font-variant-numeric:tabular-nums}
.gp5-lobby-foot-note{text-align:right}
.gp5-lobby .gp5-unbound{margin-top:10px}
.gp5-unbound-list[hidden]{display:none}
@keyframes gp5-lobby-settings-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
@keyframes gp5-lobby-spin{to{transform:rotate(360deg)}}
.gp5-workspace-hint{margin:12px 2px 0;color:var(--gp5-muted);font-size:11.5px;line-height:1.65}
.gp5-unbound,.gp5-recent{margin-top:24px}
.gp5-unbound>header,.gp5-recent>header{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:10px}
.gp5-unbound h2,.gp5-recent h2{margin:0;color:var(--gp5-ink);font-size:14px;font-weight:680}
.gp5-unbound header p,.gp5-recent header p{margin:0;color:var(--gp5-faint);font-size:10.5px}
.gp5-unbound-list{display:grid;gap:8px}
.gp5-unbound-row{position:relative;display:flex;align-items:stretch;border:1px solid var(--gp5-line);border-radius:12px;background:var(--gp5-panel);transition:border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-unbound-row:hover{border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-unbound-main{min-width:0;flex:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 44px 12px 14px;border:0;border-radius:12px;color:inherit;text-align:left;background:transparent}
.gp5-unbound-main strong{overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.gp5-unbound-main>span:last-child{color:var(--gp5-muted);font-size:10px;white-space:nowrap}
.gp5-unbound-row .gp5-card-del{right:8px;top:50%;transform:translateY(-50%)}
.gp5-unbound-row:hover .gp5-card-del,.gp5-unbound-row .gp5-card-del:focus-visible{opacity:1}
.gp5-home-hero{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:22px}
.gp5-home-hero h1{margin:0;color:var(--gp5-ink);font-size:28px;font-weight:720;letter-spacing:-.025em}
.gp5-home-hero p{max-width:680px;margin:7px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.7}
.gp5-home-tools{display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap}
.gp5-search{position:relative;flex:1;min-width:220px;max-width:420px}
.gp5-search input{width:100%;height:38px;padding:0 11px 0 34px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-panel);font-size:12px}
.gp5-search svg{position:absolute;left:11px;top:11px;color:var(--gp5-faint);pointer-events:none}
.gp5-home-filter{display:flex;gap:4px;padding:3px;border:1px solid var(--gp5-line);border-radius:10px;background:var(--gp5-panel)}
.gp5-home-filter button{min-height:30px;padding:0 10px;border:0;border-radius:7px;color:var(--gp5-muted);background:transparent;font-size:10.5px}
.gp5-home-filter button.is-active{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border)}
.gp5-roster-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto;color:var(--gp5-muted);font-size:10.5px}
.gp5-roster-seat{display:inline-flex;align-items:center;gap:5px;padding:4px 7px 4px 4px;border:1px solid var(--gp5-line);border-radius:999px;background:var(--gp5-panel)}
.gp5-roster-seat.is-off{opacity:.55}
.gp5-roster-seat i{width:6px;height:6px;border-radius:50%;background:var(--gp5-ok)}
.gp5-roster-seat.is-off i{background:var(--gp5-faint)}
.gp5-issue-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.gp5-issue-card{position:relative;display:flex;flex-direction:column;min-width:0;min-height:170px;padding:16px;border:1px solid var(--gp5-line);border-radius:15px;color:inherit;text-align:left;background:var(--gp5-panel);transition:border-color 180ms var(--gp-ease),transform 180ms var(--gp-ease),box-shadow 180ms var(--gp-ease)}
.gp5-issue-card:hover{border-color:var(--gp5-strong);transform:translateY(-1px);box-shadow:0 10px 26px var(--gp-shadow)}
.gp5-issue-card-top{display:flex;align-items:center;gap:8px;margin-bottom:9px}
.gp5-status{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;font-weight:650;white-space:nowrap}
.gp5-status i{width:6px;height:6px;border-radius:50%;background:currentColor}
.gp5-status.is-running{color:var(--gp5-info)};.gp5-status.is-completed{color:var(--gp5-ok)};.gp5-status.is-failed{color:var(--gp5-danger)};.gp5-status.is-warn{color:var(--gp5-warn)}
.gp5-issue-card h3{margin:0;color:var(--gp5-ink);font-size:15px;font-weight:680;line-height:1.45}
.gp5-card-main{all:unset;display:block;width:100%;height:100%;cursor:pointer}
.gp5-issue-card p{display:-webkit-box;margin:6px 0 12px;overflow:hidden;color:var(--gp5-muted);font-size:11px;line-height:1.65;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.gp5-card-topology{display:flex;align-items:center;gap:5px;margin-top:auto;padding-top:11px;border-top:1px solid var(--gp5-line)}
.gp5-card-topology .gp-medal{width:22px;height:22px;font-size:8px}
.gp5-card-topology i{width:14px;height:1px;background:var(--gp5-line-strong)}
.gp5-card-meta{display:flex;gap:10px;margin-top:9px;color:var(--gp5-faint);font-size:9.5px;font-variant-numeric:tabular-nums}
.gp5-card-del{position:absolute;right:10px;top:10px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:1px solid transparent;border-radius:8px;color:var(--gp5-faint);background:transparent;opacity:0}
.gp5-issue-card:hover .gp5-card-del,.gp5-card-del:focus-visible{opacity:1}
.gp5-card-del:hover{color:var(--gp5-danger);border-color:color-mix(in srgb,var(--gp5-danger) 30%,var(--gp5-line))}
.gp5-empty{display:grid;place-items:center;min-height:280px;border:1px dashed var(--gp5-strong);border-radius:16px;color:var(--gp5-muted);text-align:center}
.gp5-empty h3{margin:0;color:var(--gp5-ink);font-size:15px}
.gp5-empty p{max-width:420px;margin:7px 0 15px;font-size:11.5px;line-height:1.7}
.gp5-compose{min-height:0;flex:1;overflow:auto;padding:26px clamp(18px,4vw,48px) 40px}
.gp5-compose-inner{max-width:1040px;margin:0 auto}
.gp5-compose-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:18px}
.gp5-compose-head h1{margin:0;font-size:24px;font-weight:720;letter-spacing:-.02em}
.gp5-compose-head p{margin:6px 0 0;color:var(--gp5-muted);font-size:11.5px;line-height:1.65}
.gp5-compose-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(300px,.85fr);gap:14px;align-items:start}
.gp5-paper{padding:17px;border:1px solid var(--gp5-line);border-radius:15px;background:var(--gp5-panel)}
.gp5-paper h3{margin:0 0 13px;color:var(--gp5-ink);font-size:12.5px;font-weight:680}
.gp5-field{display:block;margin-bottom:13px}
.gp5-field>span{display:block;margin-bottom:5px;color:var(--gp5-muted);font-size:10.5px;font-weight:620}
.gp5-field input,.gp5-field textarea,.gp5-field select{width:100%;padding:9px 10px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:12px;line-height:1.55}
.gp5-field textarea{resize:vertical;min-height:82px}
 .gp5-field small{display:block;margin-top:4px;color:var(--gp5-faint);font-size:9.5px;line-height:1.5}
 .gp5-static{margin-top:2px;font-size:12px;font-weight:650;line-height:1.5;color:var(--gp5-ink)}
.gp5-seat-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp5-seat-option{display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid var(--gp5-line);border-radius:10px;background:var(--gp5-raised);text-align:left}
.gp5-seat-option.is-on{border-color:color-mix(in srgb,var(--gp5-brand) 55%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-brand) 7%,var(--gp5-panel))}
.gp5-seat-option.is-off{opacity:.5}
.gp5-seat-option b{display:block;font-size:11px;font-weight:650}.gp5-seat-option small{display:block;margin-top:1px;color:var(--gp5-muted);font-size:9px}
.gp5-config-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.gp5-toggle{display:flex;align-items:flex-start;gap:8px;padding:8px 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.5}
.gp5-toggle b{display:block;color:var(--gp5-ink);font-size:11px}.gp5-toggle small{display:block;margin-top:2px}
.gp5-compose-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;padding:12px 2px 0;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:10.5px}
.gp5-issue-shell{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.gp5-issue-head{display:flex;align-items:center;gap:10px;min-height:62px;padding:9px 16px;border-bottom:1px solid var(--gp5-line);background:var(--gp5-panel)}
.gp5-back{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 9px 0 6px;border:1px solid transparent;border-radius:9px;color:var(--gp5-muted);background:transparent;font-size:11px}
.gp5-back:hover{color:var(--gp5-ink);border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-issue-title{min-width:0;flex:1;display:flex;align-items:center;gap:9px}
.gp5-issue-title h1{margin:0;overflow:hidden;color:var(--gp5-ink);font-size:15px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.gp5-issue-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-canvas{min-height:0;flex:1;overflow:auto;padding:18px clamp(14px,2vw,26px) 16px}
.gp5-canvas-inner{max-width:1160px;margin:0 auto}
.gp5-canvas-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:12px}
.gp5-canvas-intro h2{margin:0;color:var(--gp5-ink);font-size:15px;font-weight:680}
.gp5-canvas-intro p{max-width:720px;margin:4px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-canvas-meta{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-chip{display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:0 8px;border:1px solid var(--gp5-line);border-radius:999px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;white-space:nowrap}
.gp5-flow-card{overflow:hidden;border:1px solid var(--gp5-line);border-radius:17px;background:color-mix(in srgb,var(--gp5-panel) 84%,var(--gp5-bg));box-shadow:0 1px 0 var(--gp5-shine)}
.gp5-flow{padding:25px 22px;background-image:radial-gradient(circle,color-mix(in srgb,var(--gp5-ink) 9%,transparent) 1px,transparent 1px);background-size:22px 22px}
.gp5-flow-grid{display:grid;grid-template-columns:minmax(140px,.72fr) minmax(260px,1.7fr) minmax(150px,.8fr);gap:28px;align-items:center}
.gp5-flow-source,.gp5-flow-result{position:relative;min-width:0;padding:13px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel);box-shadow:0 6px 18px var(--gp-shadow)}
.gp5-flow-source{border-left:3px solid var(--gp5-brand)}
.gp5-flow-result{border-right:3px solid var(--gp5-ok)}
.gp5-flow-source small,.gp5-flow-result small{display:block;color:var(--gp5-muted);font-size:9px;font-weight:650;letter-spacing:.06em;text-transform:uppercase}
.gp5-flow-source b,.gp5-flow-result b{display:block;margin-top:4px;overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:660;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-flow-source p,.gp5-flow-result p{margin:5px 0 0;color:var(--gp5-muted);font-size:9.5px;line-height:1.55}
.gp5-flow-source::after,.gp5-flow-result::before{content:'';position:absolute;top:50%;width:29px;height:1px;background:var(--gp5-strong)}
.gp5-flow-source::after{right:-29px}.gp5-flow-result::before{left:-29px}
.gp5-lanes{display:flex;flex-direction:column;gap:10px;min-width:0}
.gp5-lane{position:relative;min-width:0}
.gp5-lane::before,.gp5-lane::after{content:'';position:absolute;top:50%;width:29px;height:1px;background:var(--gp5-strong)}
.gp5-lane::before{left:-29px}.gp5-lane::after{right:-29px}
.gp5-lane.is-live::before,.gp5-lane.is-live::after{height:2px;background:linear-gradient(90deg,transparent,var(--gp5-info),transparent);background-size:200% 100%;animation:gp5-flow-edge 1.2s linear infinite}
.gp5-agent-node{position:relative;display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:9px;width:100%;min-width:0;min-height:64px;padding:9px 10px;border:1px solid var(--gp5-line);border-radius:12px;color:inherit;text-align:left;background:var(--gp5-panel);box-shadow:0 3px 10px color-mix(in srgb,var(--gp5-shadow) 45%,transparent);transition:border-color 180ms var(--gp-ease),transform 180ms var(--gp-ease),background 180ms var(--gp-ease)}
.gp5-agent-node:hover{border-color:var(--gp5-strong);transform:translateY(-1px);background:var(--gp-hover)}
.gp5-agent-node.is-live{border-color:color-mix(in srgb,var(--gp5-info) 58%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-info) 6%,var(--gp5-panel));box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 8%,transparent),0 8px 20px var(--gp-shadow)}
.gp5-agent-node.is-live::before{content:'';position:absolute;left:-4px;top:16px;bottom:16px;width:3px;border-radius:3px;background:var(--gp5-info);box-shadow:0 0 10px color-mix(in srgb,var(--gp5-info) 55%,transparent)}
.gp5-agent-node.is-dissent{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line))}
.gp5-agent-node.is-off{opacity:.55}
.gp5-node-copy{min-width:0}
.gp5-node-copy strong{display:block;overflow:hidden;color:var(--gp5-ink);font-size:12px;font-weight:680;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-copy span{display:block;margin-top:2px;overflow:hidden;color:var(--gp5-muted);font-size:9.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-copy small{display:block;margin-top:3px;overflow:hidden;color:var(--gp5-faint);font-size:9px;text-overflow:ellipsis;white-space:nowrap}
.gp5-node-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.gp5-node-side time{color:var(--gp5-faint);font-size:9px;font-variant-numeric:tabular-nums}
.gp5-node-open{color:var(--gp5-muted);font-size:9px}
.gp5-flow-result.is-ready{border-right-color:var(--gp5-ok)}.gp5-flow-result.is-live{border-right-color:var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 5%,var(--gp5-panel))}.gp5-flow-result.is-verdict{border-right-color:var(--gp5-warn)}
.gp5-round-dock{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;margin-top:11px;padding:10px 12px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel)}
.gp5-rounds{display:flex;align-items:center;gap:4px;min-width:0;overflow:auto;padding-bottom:1px}
.gp5-rounds-label{padding:0 7px 0 2px;color:var(--gp5-muted);font-size:9.5px;font-weight:650;white-space:nowrap}
.gp5-round{display:inline-flex;align-items:center;gap:4px;min-width:34px;min-height:30px;justify-content:center;padding:0 8px;border:1px solid transparent;border-radius:8px;color:var(--gp5-faint);background:transparent;font-size:10px;font-variant-numeric:tabular-nums}
.gp5-round.is-done{color:var(--gp5-muted)}.gp5-round.is-current{color:var(--gp5-info);border-color:color-mix(in srgb,var(--gp5-info) 30%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-info) 8%,transparent)}
.gp5-round.is-selected{box-shadow:inset 0 0 0 1px var(--gp-selected-border);color:var(--gp5-ink);background:var(--gp-selected-fill)}
.gp5-round-summary{color:var(--gp5-muted);font-size:9.5px;white-space:nowrap}
.gp5-arguments{margin-top:12px;padding:14px;border:1px solid var(--gp5-line);border-radius:14px;background:var(--gp5-panel)}
.gp5-arguments-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:10px}
.gp5-arguments-head h2{margin:0;color:var(--gp5-ink);font-size:13.5px;font-weight:690}
.gp5-arguments-head p{max-width:680px;margin:4px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-argument-list{display:grid;gap:10px}
.gp5-argument-card{border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 72%,var(--gp5-panel));overflow:hidden}
.gp5-argument-card>header{display:flex;align-items:center;gap:8px;padding:9px 11px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-panel) 78%,transparent)}
.gp5-argument-card>header>div{min-width:0;display:flex;align-items:baseline;gap:7px}
.gp5-argument-card>header strong{color:var(--gp5-ink);font-size:11.5px;font-weight:670}
.gp5-argument-card>header span{color:var(--gp5-muted);font-size:10px}
.gp5-argument-card>header code{margin-left:auto;color:var(--gp5-faint);font-family:var(--font-mono,"Cascadia Code",Consolas,monospace);font-size:9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-card>header time{color:var(--gp5-faint);font-size:9.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gp5-argument-body{padding:11px 13px;color:var(--gp5-ink);font-size:12px;line-height:1.72;overflow-wrap:anywhere}
.gp5-argument-body> :first-child{margin-top:0}.gp5-argument-body> :last-child{margin-bottom:0}
.gp5-argument-body pre,.gp5-argument-body table{max-width:100%;overflow:auto}
.gp5-argument-card>footer{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 10px}
.gp5-arguments-empty{padding:18px 10px;color:var(--gp5-muted);text-align:center;font-size:11px}
.gp5-control{margin-top:11px;padding:12px 13px;border:1px solid var(--gp5-line);border-radius:13px;background:var(--gp5-panel)}
.gp5-control.is-warn{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-warn) 5%,var(--gp5-panel))}
.gp5-control.is-good{border-color:color-mix(in srgb,var(--gp5-ok) 36%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-ok) 4%,var(--gp5-panel))}
.gp5-control-head{display:flex;align-items:center;gap:8px;color:var(--gp5-muted);font-size:10px}
.gp5-control-head b{color:var(--gp5-ink);font-size:11.5px}
.gp5-control p{margin:5px 0 0;color:var(--gp5-muted);font-size:10.5px;line-height:1.6}
.gp5-control-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:9px}
.gp5-control textarea{width:100%;min-height:52px;resize:vertical;padding:8px 9px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:11.5px;line-height:1.5}
.gp5-verdict-band{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:start;margin-top:11px;padding:14px;border:1px solid color-mix(in srgb,var(--gp5-ok) 34%,var(--gp5-line));border-radius:13px;background:color-mix(in srgb,var(--gp5-ok) 4%,var(--gp5-panel))}
.gp5-verdict-band h3{margin:0 0 5px;color:var(--gp5-ink);font-size:12.5px;font-weight:680}
.gp5-verdict-band p{margin:0;color:var(--gp5-muted);font-size:11px;line-height:1.65}
.gp5-verdict-facts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.gp5-error-strip{margin:8px 16px 0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--gp5-danger) 35%,var(--gp5-line));border-radius:9px;color:var(--gp5-danger);background:color-mix(in srgb,var(--gp5-danger) 5%,transparent);font-size:10.5px}
.gp5-signoff{display:flex;gap:7px;align-items:center;min-width:260px}
.gp5-signoff input{min-width:0;flex:1;height:34px;padding:0 9px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-ink);background:var(--gp5-raised);font-size:10.5px}
@keyframes gp5-flow-edge{to{background-position:-200% 0}}
@media (max-width:900px){.gp5-invoke-keys{display:none}.gp5-invoke-summary{margin-right:auto}}
@media (max-width:820px){
  .gp5-setup-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-setup-seats{grid-column:auto}
  .gp5-setup-seat-list{grid-template-columns:repeat(2,minmax(0,1fr))}
  .gp5-setup-note{align-items:flex-start;flex-direction:column;gap:8px}
}
@media (max-width:1100px){.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr)}.gp5-root.has-session-pane>.gp5-issue-rail,.gp5-root.has-session-pane>.gp5-shell{display:none}.gp5-root.has-session-pane>.gp-agent-pane{width:100%;position:static}}
@media (max-width:760px){
  .gp5-root,.gp5-root.has-session-pane{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .gp5-issue-rail{max-height:196px;border-right:0;border-bottom:1px solid var(--gp5-line)}
  .gp5-rail-head{padding-top:9px}.gp5-rail-new{padding-bottom:7px}.gp5-rail-list{max-height:92px}.gp5-rail-foot{display:none}
  .gp5-home-hero,.gp5-compose-head,.gp5-canvas-intro{flex-direction:column;align-items:flex-start}
  .gp5-launch-card{grid-template-columns:minmax(0,1fr)}
  .gp5-launch-panel,.gp5-unbound>header,.gp5-recent>header{align-items:flex-start;flex-direction:column}
  .gp5-unbound-main{grid-template-columns:minmax(0,1fr)}
  .gp5-unbound-main>span:last-child{white-space:normal}
  .gp5-issue-grid,.gp5-compose-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-flow{padding:16px 12px;overflow:auto}
  .gp5-flow-grid{min-width:660px}
  .gp5-round-dock,.gp5-verdict-band{grid-template-columns:minmax(0,1fr)}
  .gp5-arguments-head{flex-direction:column}
  .gp5-argument-card>header{flex-wrap:wrap}
  .gp5-argument-card>header code{order:4;flex-basis:100%;margin-left:0}
  .gp5-issue-actions{justify-content:flex-start}
  .gp5-issue-head{align-items:flex-start;flex-wrap:wrap}
  .gp5-roster-line{margin-left:0}
  .gp5-lobby-inner{padding:52px 16px 38px}
  .gp5-lobby-refresh{right:10px;top:10px}.gp5-lobby-refresh span{display:none}
  .gp5-lobby-head h1{margin-top:22px;font-size:clamp(34px,9vw,46px)}
  .gp5-lobby-head p{margin-top:16px;font-size:13px;line-height:1.8}
  .gp5-invoke{margin-top:30px;border-radius:20px}
  .gp5-invoke textarea{min-height:150px;padding:20px 18px 8px;border-radius:20px 20px 0 0;font-size:16px;line-height:1.72}
  .gp5-invoke-bar{flex-wrap:wrap;align-items:stretch;gap:8px;padding:6px 12px 12px}
  .gp5-invoke-summary{flex:1 1 100%;padding-left:3px}
  .gp5-invoke-start{width:100%}
  .gp5-invoke-settings{padding:18px 14px 16px}
  .gp5-lobby-foot{align-items:flex-start;flex-wrap:wrap;margin-top:14px}
  .gp5-lobby-foot-links{width:100%;justify-content:space-between}
  .gp5-lobby-recent{max-width:72vw}
  .gp5-lobby-foot-note{text-align:left}
}
@media (max-width:520px){.gp5-setup-seat-list{grid-template-columns:minmax(0,1fr)}.gp5-invoke-summary-copy small{max-width:190px}.gp5-path-picker button{padding-inline:7px}}
@media (prefers-reduced-motion:reduce){.gp5-root *,.gp5-root *::before,.gp5-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`;
var V5_DESK_STYLE = `
.gp5-root{container-type:inline-size;container-name:gp5-desk}
.gp5-desk-header{min-height:66px;padding:10px clamp(16px,2.4vw,28px);background:color-mix(in srgb,var(--gp5-panel) 92%,var(--gp5-bg))}
.gp5-issue-heading{min-width:0}
.gp5-issue-heading>span{display:block;margin-bottom:2px;color:var(--gp5-brand);font-size:9px;font-weight:720;letter-spacing:.1em}
.gp5-desk-header .gp5-issue-title{align-items:flex-start;flex-direction:column;gap:2px}
.gp5-desk-header .gp5-issue-title h1{max-width:100%;font-size:15.5px;letter-spacing:-.012em}
.gp5-desk-header .gp5-issue-title .gp5-status{margin-top:0}
.gp5-desk-header .gp5-issue-actions{gap:4px;flex-wrap:nowrap}
.gp5-desk-header .gp5-btn{min-height:34px;padding-inline:11px;border-radius:10px}
.gp5-desk-canvas{padding:clamp(18px,2.2vw,30px) clamp(18px,3vw,46px) clamp(176px,19vh,228px)}
.gp5-desk-inner{width:100%;max-width:1480px}
.gp5-command-deck{position:relative;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(370px,.65fr);overflow:hidden;border:1px solid color-mix(in srgb,var(--gp5-brand) 16%,var(--gp5-line));border-radius:22px;background:var(--gp5-panel);box-shadow:0 26px 64px -48px color-mix(in srgb,var(--gp5-ink) 44%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-brief-lead{position:relative;min-width:0;padding:clamp(24px,2.6vw,36px);background:radial-gradient(ellipse 74% 100% at 0 0,color-mix(in srgb,var(--gp5-brand) 8%,transparent) 0,transparent 72%)}
.gp5-brief-lead::before{content:"";position:absolute;left:0;top:30px;bottom:30px;width:3px;border-radius:0 3px 3px 0;background:var(--gp5-brand)}
.gp5-overline{display:flex;align-items:center;gap:8px;color:var(--gp5-muted);font-size:9.5px;font-weight:720;letter-spacing:.11em;line-height:1.3}
.gp5-overline-mark{display:inline-grid;place-items:center;width:24px;height:24px;border:1px solid color-mix(in srgb,var(--gp5-brand) 24%,var(--gp5-line));border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 6%,var(--gp5-panel));letter-spacing:0}
.gp5-live-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--gp5-faint)}
.gp5-live-dot.is-live{background:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 13%,transparent);animation:gp5-desk-pulse 1.8s ease-in-out infinite}
.gp5-brief-lead h2{max-width:760px;margin:14px 0 0;color:var(--gp5-ink);font-size:clamp(25px,2.45vw,36px);font-weight:735;line-height:1.23;letter-spacing:-.035em;text-wrap:balance}
.gp5-brief-lead>p{max-width:72ch;margin:13px 0 0;color:var(--gp5-muted);font-size:12.5px;line-height:1.78;text-wrap:pretty}
.gp5-brief-meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:18px}
.gp5-brief-meta .gp5-chip{min-height:25px;background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-pulse-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin:0;padding:1px;border-left:1px solid var(--gp5-line);background:var(--gp5-line)}
.gp5-pulse-item{min-width:0;padding:21px clamp(18px,2vw,26px);background:color-mix(in srgb,var(--gp5-panel) 91%,var(--gp5-bg))}
.gp5-pulse-item dt{color:var(--gp5-muted);font-size:9.5px;font-weight:680;letter-spacing:.05em}
.gp5-pulse-item dd{display:flex;align-items:baseline;gap:4px;margin:6px 0 0;color:var(--gp5-ink);font-variant-numeric:tabular-nums}
.gp5-pulse-item dd strong{font-size:clamp(25px,2.3vw,33px);font-weight:720;letter-spacing:-.04em;line-height:1}
.gp5-pulse-item dd span{color:var(--gp5-muted);font-size:12px;font-weight:620}
.gp5-pulse-item small{display:block;margin-top:7px;overflow:hidden;color:var(--gp5-faint);font-size:9.5px;line-height:1.45;text-overflow:ellipsis;white-space:nowrap}
.gp5-action-zone{display:grid;gap:10px;margin-top:14px}
.gp5-action-zone:empty{display:none}
.gp5-action-zone .gp5-control{margin-top:0;border-radius:16px;box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-desk-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(310px,354px);gap:18px;align-items:start;margin-top:16px}
.gp5-desk-main{min-width:0;display:flex;flex-direction:column;gap:16px}
.gp5-round-board{border-radius:20px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-round-board-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:21px 22px 13px}
.gp5-round-board-head h2,.gp5-arguments-head h2{margin:5px 0 0;color:var(--gp5-ink);font-size:19px;font-weight:710;letter-spacing:-.02em;line-height:1.3}
.gp5-round-board-head .gp5-chip{margin-top:1px;background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-round-board .gp5-round-dock{gap:14px;margin:0;padding:0 22px 16px;border:0;border-radius:0;background:transparent}
.gp5-round-board .gp5-rounds{gap:3px;padding:3px;border:1px solid var(--gp5-line);border-radius:12px;background:var(--gp5-raised)}
.gp5-round-board .gp5-rounds-label{padding-left:7px}
.gp5-round-board .gp5-round{min-height:28px;border-radius:8px}
.gp5-round-board .gp5-round:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-round-board .gp5-round.is-current:not(.is-selected){color:var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 8%,var(--gp5-rail-bg,var(--gp5-panel)))}
.gp5-round-board .gp5-round-summary{max-width:42ch;overflow:hidden;text-overflow:ellipsis}
.gp5-round-board .gp5-flow{overflow:visible;padding:19px 20px 20px;border-top:1px solid var(--gp5-line);background:var(--gp5-panel);background-image:none}
.gp5-round-board .gp5-flow-grid{display:grid;grid-template-columns:minmax(168px,.58fr) minmax(0,2.1fr);gap:10px;align-items:stretch;min-width:0}
.gp5-round-board .gp5-flow-source{display:flex;flex-direction:column;justify-content:center;padding:15px 16px;border-left:3px solid var(--gp5-brand);border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-flow-source::after,.gp5-round-board .gp5-flow-result::before,.gp5-round-board .gp5-lane::before,.gp5-round-board .gp5-lane::after{content:none}
.gp5-round-board .gp5-flow-source small,.gp5-round-board .gp5-flow-result small{color:var(--gp5-brand);font-size:8.5px;letter-spacing:.09em}
.gp5-round-board .gp5-flow-source b{margin-top:7px;font-size:12.5px;line-height:1.55;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp5-round-board .gp5-flow-source p{margin-top:8px;font-size:9.5px;line-height:1.7}
.gp5-round-board .gp5-lanes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gp5-round-board .gp5-lane{min-width:0}
.gp5-round-board .gp5-agent-node{min-height:72px;padding:10px 11px;border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-agent-node:hover{transform:translateY(-1px);box-shadow:0 8px 22px -18px color-mix(in srgb,var(--gp5-ink) 48%,transparent)}
.gp5-round-board .gp5-agent-node.is-live{box-shadow:inset 3px 0 0 var(--gp5-info);background:color-mix(in srgb,var(--gp5-info) 6%,var(--gp5-panel))}
.gp5-round-board .gp5-agent-node.is-live::before{display:none}
.gp5-round-board .gp5-node-copy strong{font-size:11.5px}
.gp5-round-board .gp5-node-copy span{font-size:9px;line-height:1.45}
.gp5-round-board .gp5-node-copy small{font-size:8.5px}
.gp5-round-board .gp5-node-side{gap:3px}
.gp5-round-board .gp5-node-side .gp5-status{min-height:21px;padding:1px 6px;font-size:8.5px}
.gp5-round-board .gp5-node-open{font-size:8.5px;white-space:nowrap}
.gp5-round-board .gp5-flow-result{grid-column:1/-1;display:grid;grid-template-columns:minmax(92px,.35fr) minmax(190px,.9fr) minmax(0,1.45fr);align-items:center;gap:14px;padding:13px 15px;border-right:3px solid var(--gp5-ok);border-radius:14px;box-shadow:none}
.gp5-round-board .gp5-flow-result small{font-size:8.5px}
.gp5-round-board .gp5-flow-result b{display:block;margin:0;font-size:11.5px;line-height:1.55;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.gp5-round-board .gp5-flow-result p{margin:0;font-size:9.5px;line-height:1.65}
.gp5-round-board .gp5-flow-result.is-verdict{border-right-color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 5%,var(--gp5-panel))}
.gp5-desk-main .gp5-arguments{overflow:hidden;margin-top:0;padding:0;border-radius:20px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-arguments-head{align-items:flex-end;margin:0;padding:22px 22px 15px;border-bottom:1px solid var(--gp5-line)}
.gp5-arguments-head p{max-width:74ch;margin-top:5px;font-size:10.5px;line-height:1.65}
.gp5-argument-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;border-bottom:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-raised) 54%,var(--gp5-panel))}
.gp5-argument-lens{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--gp5-line);border-radius:11px;background:var(--gp5-panel)}
.gp5-argument-lens button{min-height:28px;padding:0 10px;border:0;border-radius:8px;color:var(--gp5-muted);background:transparent;font-size:9.5px;font-weight:620;white-space:nowrap;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease)}
.gp5-argument-lens button:hover{color:var(--gp5-ink)}
.gp5-argument-lens button[aria-pressed="true"]{color:var(--gp5-ink);background:var(--gp-selected-fill);box-shadow:inset 0 0 0 1px var(--gp-selected-border);font-weight:690}
.gp5-argument-search{position:relative;flex:0 1 250px;min-width:180px}
.gp5-argument-search svg{position:absolute;left:10px;top:10px;color:var(--gp5-faint);pointer-events:none}
.gp5-argument-search input{width:100%;height:34px;padding:0 10px 0 31px;border:1px solid var(--gp5-line);border-radius:10px;outline:0;color:var(--gp5-ink);background:var(--gp5-panel);font-size:10.5px}
.gp5-argument-search input::placeholder{color:var(--gp5-faint)}
.gp5-argument-search input:focus{border-color:color-mix(in srgb,var(--gp5-brand) 58%,var(--gp5-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-brand) 9%,transparent)}
.gp5-argument-workspace{display:grid;grid-template-columns:minmax(238px,.72fr) minmax(0,1.28fr);min-height:430px}
.gp5-argument-index{min-width:0;max-height:690px;overflow:auto;display:flex;flex-direction:column;gap:4px;padding:9px;border-right:1px solid var(--gp5-line);background:color-mix(in srgb,var(--gp5-raised) 46%,var(--gp5-panel));scrollbar-width:thin}
.gp5-argument-card{position:relative;appearance:none;display:grid;grid-template-columns:28px minmax(0,1fr);align-items:start;gap:9px;width:100%;min-width:0;padding:11px 10px;border:1px solid transparent;border-radius:12px;color:inherit;background:transparent;text-align:left;transition:border-color 170ms var(--gp-ease),background-color 170ms var(--gp-ease),transform 170ms var(--gp-ease)}
.gp5-argument-card:hover{border-color:var(--gp5-line);background:var(--gp-hover)}
.gp5-argument-card:active{transform:scale(.992)}
.gp5-argument-card.is-active{border-color:color-mix(in srgb,var(--seat-hue,var(--gp5-brand)) 34%,var(--gp5-line));background:var(--gp5-panel);box-shadow:0 8px 22px -20px color-mix(in srgb,var(--gp5-ink) 50%,transparent)}
.gp5-argument-card.is-active::before{content:"";position:absolute;left:-1px;top:16px;bottom:16px;width:3px;border-radius:0 3px 3px 0;background:var(--seat-hue,var(--gp5-brand))}
.gp5-argument-item-copy{min-width:0;display:block}
.gp5-argument-item-top{display:flex;align-items:baseline;gap:7px;min-width:0}
.gp5-argument-item-top b{overflow:hidden;color:var(--gp5-ink);font-size:10.5px;font-weight:690;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-item-top em{flex:none;color:var(--gp5-muted);font-size:8.5px;font-style:normal}
.gp5-argument-item-preview{display:-webkit-box;margin-top:5px;overflow:hidden;color:var(--gp5-muted);font-size:10px;line-height:1.6;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.gp5-argument-item-copy small{display:block;margin-top:7px;color:var(--gp5-faint);font-size:8.5px;font-variant-numeric:tabular-nums;line-height:1.35}
.gp5-argument-reader{min-width:0;background:var(--gp5-panel)}
.gp5-argument-document{display:flex;flex-direction:column;min-height:100%;height:100%;background:radial-gradient(ellipse 64% 62% at 100% 0,color-mix(in srgb,var(--seat-hue,var(--gp5-brand)) 5%,transparent) 0,transparent 72%)}
.gp5-document-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:19px 22px 12px}
.gp5-document-identity{display:flex;align-items:center;gap:10px;min-width:0}
.gp5-document-identity>div{min-width:0}
.gp5-document-identity small{display:block;color:var(--gp5-muted);font-size:9px;font-weight:670;letter-spacing:.06em}
.gp5-document-identity h3{overflow:hidden;margin:3px 0 0;color:var(--gp5-ink);font-size:15px;font-weight:720;letter-spacing:-.01em;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
.gp5-document-actions{display:flex;align-items:center;gap:7px;flex:none}
.gp5-document-actions time{color:var(--gp5-faint);font-size:9px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gp5-document-copy{min-height:29px;padding:0 9px;border:1px solid var(--gp5-line);border-radius:9px;color:var(--gp5-muted);background:var(--gp5-panel);font-size:9px;font-weight:620;white-space:nowrap;transition:color 160ms var(--gp-ease),border-color 160ms var(--gp-ease),background-color 160ms var(--gp-ease)}
.gp5-document-copy:hover{color:var(--gp5-ink);border-color:var(--gp5-strong);background:var(--gp-hover)}
.gp5-document-copy:active{transform:scale(.98)}
.gp5-document-origin{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:0 22px 13px;border-bottom:1px solid var(--gp5-line)}
.gp5-document-origin code{max-width:100%;overflow:hidden;color:var(--gp5-faint);font-family:var(--font-mono,"Cascadia Code",Consolas,monospace);font-size:8.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-argument-document .gp5-argument-body{width:100%;max-width:880px;padding:21px 24px 28px;color:var(--gp5-ink);font-size:13px;line-height:1.9;overflow-wrap:anywhere}
.gp5-argument-document .gp5-argument-body h1,.gp5-argument-document .gp5-argument-body h2,.gp5-argument-document .gp5-argument-body h3{letter-spacing:-.015em;text-wrap:balance}
.gp5-argument-document .gp5-argument-body p{margin:0 0 1em}
.gp5-argument-document>footer{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding:0 23px 21px}
.gp5-argument-document>footer .gp5-chip{background:color-mix(in srgb,var(--gp5-raised) 72%,transparent)}
.gp5-argument-nomatch,.gp5-argument-no-document{padding:28px 18px;color:var(--gp5-muted);font-size:10.5px;line-height:1.7;text-align:center}
.gp5-argument-no-document{display:grid;place-items:center;min-height:280px}
.gp5-decision-rail{position:sticky;top:0;display:flex;flex-direction:column;gap:12px;min-width:0;max-height:calc(100vh - 118px);overflow:auto;padding:0 2px 12px 0;scrollbar-width:thin}
.gp5-rail-card{flex:none;min-width:0;overflow:hidden;border:1px solid var(--gp5-line);border-radius:18px;background:var(--gp5-panel);box-shadow:inset 0 1px 0 var(--gp5-shine)}
.gp5-rail-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:18px 18px 12px}
.gp5-rail-card-head h2{margin:5px 0 0;color:var(--gp5-ink);font-size:16px;font-weight:710;letter-spacing:-.018em;line-height:1.35}
.gp5-rail-card-head .gp5-status,.gp5-rail-card-head>.gp5-chip{margin-top:2px}
.gp5-outcome-card{border-color:color-mix(in srgb,var(--gp5-brand) 24%,var(--gp5-line));background:radial-gradient(ellipse 90% 55% at 100% 0,color-mix(in srgb,var(--gp5-brand) 8%,transparent) 0,transparent 72%),var(--gp5-panel)}
.gp5-outcome-card.gp5-verdict-band{display:block;margin:0;padding:0}
.gp5-verdict-overview{padding:0 18px 18px}
.gp5-verdict-summary h3{margin:0;color:var(--gp5-ink);font-size:14.5px;font-weight:650;line-height:1.76;letter-spacing:-.005em;text-wrap:pretty}
.gp5-verdict-summary:not(.is-expanded) h3{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:5}
.gp5-verdict-toggle{display:inline-flex;align-items:center;min-height:28px;margin:5px 0 0;padding:0;border:0;color:var(--gp5-brand);background:transparent;font-size:9.5px;font-weight:680}
.gp5-verdict-toggle:hover{text-decoration:underline;text-underline-offset:3px}
.gp5-verdict-recommendation{margin-top:13px;padding:12px 13px;border-left:2px solid var(--gp5-brand);border-radius:0 11px 11px 0;background:color-mix(in srgb,var(--gp5-brand) 5%,var(--gp5-raised))}
.gp5-verdict-recommendation span,.gp5-rail-section-title{display:block;color:var(--gp5-muted);font-size:8.5px;font-weight:720;letter-spacing:.08em}
.gp5-verdict-recommendation p{margin:5px 0 0;color:var(--gp5-ink);font-size:10.5px;line-height:1.7}
.gp5-outcome-card .gp5-verdict-facts{justify-content:flex-start;gap:5px;margin-top:12px}
.gp5-outcome-card .gp5-signoff{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;min-width:0;margin-top:12px;gap:6px}
.gp5-outcome-card .gp5-signoff input{height:35px;background:var(--gp5-panel)}
.gp5-outcome-card .gp5-signoff .gp5-btn{min-height:35px;padding-inline:10px}
.gp5-action-list{display:flex;flex-direction:column;gap:7px;padding:0 14px 15px}
.gp5-action-item{display:grid;grid-template-columns:23px minmax(0,1fr);gap:9px;padding:10px;border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 70%,var(--gp5-panel))}
.gp5-action-item>i{display:grid;place-items:center;width:23px;height:23px;border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 9%,var(--gp5-panel));font-size:9px;font-style:normal;font-weight:740;font-variant-numeric:tabular-nums}
.gp5-action-item strong{display:block;color:var(--gp5-ink);font-size:10.5px;font-weight:670;line-height:1.55}
.gp5-action-item p{margin:4px 0 0;color:var(--gp5-muted);font-size:9.5px;line-height:1.6}
.gp5-action-item small{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;color:var(--gp5-faint);font-size:8.5px;line-height:1.45}
.gp5-action-item small span{padding:2px 5px;border:1px solid var(--gp5-line);border-radius:6px;background:var(--gp5-panel)}
.gp5-rail-disclosure{border-top:1px solid var(--gp5-line)}
.gp5-rail-disclosure summary{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:0 18px;color:var(--gp5-muted);font-size:9.5px;font-weight:650;cursor:pointer;list-style:none;user-select:none}
.gp5-rail-disclosure summary::-webkit-details-marker{display:none}
.gp5-rail-disclosure summary::after{content:"\uFF0B";color:var(--gp5-faint);font-size:11px}
.gp5-rail-disclosure[open] summary::after{content:"\uFF0D"}
.gp5-rail-disclosure summary:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-rail-disclosure summary:focus-visible{outline:2px solid var(--gp-selected-border);outline-offset:-3px;border-radius:8px}
.gp5-rail-disclosure-body{padding:0 18px 16px}
.gp5-fact-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.gp5-fact-list li{padding:9px 10px;border:1px solid var(--gp5-line);border-radius:10px;color:var(--gp5-muted);background:var(--gp5-raised);font-size:9.5px;line-height:1.62}
.gp5-fact-list strong{display:block;margin-bottom:2px;color:var(--gp5-ink);font-size:10px;font-weight:670}
.gp5-coverage-list{display:flex;flex-direction:column;gap:6px}
.gp5-coverage-row{display:grid;grid-template-columns:17px minmax(0,1fr);gap:7px;align-items:start;color:var(--gp5-muted);font-size:9.5px;line-height:1.55}
.gp5-coverage-row::before{content:"";display:block;width:7px;height:7px;margin:4px 0 0 3px;border-radius:50%;background:var(--gp5-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-ok) 11%,transparent)}
.gp5-coverage-row b{display:block;color:var(--gp5-ink);font-weight:650}
.gp5-focus-panel{padding:0 18px 18px}
.gp5-focus-panel>p{margin:0;color:var(--gp5-muted);font-size:11px;line-height:1.75}
.gp5-focus-steps{display:flex;flex-direction:column;margin-top:14px}
.gp5-focus-step{display:grid;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:7px;min-height:39px;border-top:1px solid var(--gp5-line);color:var(--gp5-muted);font-size:9.5px}
.gp5-focus-step:first-child{border-top:0}
.gp5-focus-step i{position:relative;display:block;width:11px;height:11px;border:1px solid var(--gp5-strong);border-radius:50%;background:var(--gp5-panel)}
.gp5-focus-step.is-done i{border-color:var(--gp5-ok);background:var(--gp5-ok)}
.gp5-focus-step.is-done i::after{content:"";position:absolute;left:3px;top:1px;width:3px;height:5px;border:solid var(--gp-ink-inverse);border-width:0 1px 1px 0;transform:rotate(45deg)}
.gp5-focus-step.is-live i{border-color:var(--gp5-info);box-shadow:0 0 0 3px color-mix(in srgb,var(--gp5-info) 11%,transparent)}
.gp5-focus-step b{color:var(--gp5-ink);font-weight:630}
.gp5-focus-step em{color:var(--gp5-faint);font-size:8.5px;font-style:normal;white-space:nowrap}
.gp5-issue-count{display:inline-flex;align-items:center;justify-content:center;min-width:25px;height:25px;padding:0 7px;border-radius:8px;color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel));font-size:10px;font-weight:740;font-variant-numeric:tabular-nums}
.gp5-issue-list{display:flex;flex-direction:column;gap:8px;padding:0 14px 14px}
.gp5-issue-row{padding:11px 12px;border:1px solid var(--gp5-line);border-radius:12px;background:color-mix(in srgb,var(--gp5-raised) 72%,var(--gp5-panel))}
.gp5-issue-row.is-blocking{border-color:color-mix(in srgb,var(--gp5-warn) 42%,var(--gp5-line));background:color-mix(in srgb,var(--gp5-warn) 4%,var(--gp5-panel))}
.gp5-issue-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.gp5-issue-row-head span:first-child{display:inline-flex;align-items:center;gap:5px;color:var(--gp5-muted);font-size:8.5px;font-weight:690}
.gp5-issue-row.is-blocking .gp5-issue-row-head span:first-child{color:var(--gp5-warn)}
.gp5-issue-row-head span:first-child::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.gp5-issue-row-head small{color:var(--gp5-faint);font-size:8.5px;font-variant-numeric:tabular-nums}
.gp5-issue-row>strong{display:block;margin-top:7px;color:var(--gp5-ink);font-size:10.5px;font-weight:670;line-height:1.58}
.gp5-issue-row dl{display:flex;flex-direction:column;gap:4px;margin:8px 0 0}
.gp5-issue-row dl div{display:grid;grid-template-columns:50px minmax(0,1fr);gap:6px;font-size:8.8px;line-height:1.55}
.gp5-issue-row dt{color:var(--gp5-faint)}
.gp5-issue-row dd{margin:0;color:var(--gp5-muted)}
.gp5-issues-empty{display:flex;align-items:flex-start;gap:9px;margin:0 14px 15px;padding:12px;border:1px dashed var(--gp5-line);border-radius:12px;color:var(--gp5-muted);background:color-mix(in srgb,var(--gp5-raised) 48%,transparent)}
.gp5-issues-empty>i{display:grid;place-items:center;width:23px;height:23px;flex:none;border-radius:8px;color:var(--gp5-ok);background:color-mix(in srgb,var(--gp5-ok) 10%,var(--gp5-panel));font-size:10px;font-style:normal;font-weight:760}
.gp5-issues-empty strong{display:block;color:var(--gp5-ink);font-size:10px;font-weight:660}
.gp5-issues-empty p{margin:3px 0 0;font-size:9px;line-height:1.55}
.gp5-rail-compact-list{display:flex;flex-direction:column;gap:8px;padding:0 18px 17px}
.gp5-rail-compact-item{margin:0;color:var(--gp5-muted);font-size:9.5px;line-height:1.65}
.gp5-rail-compact-item b{display:block;margin-bottom:2px;color:var(--gp5-ink);font-size:9px;font-weight:680}
.gp5-rail-warning-list{margin:0;padding:0 18px 16px 30px;color:var(--gp5-muted);font-size:9.5px;line-height:1.7}
.gp5-rail-warning-list li+li{margin-top:4px}
/* \u56FA\u5B9A\u89C6\u53E3\u5DE5\u4F5C\u53F0\uFF1A\u9875\u9762\u672C\u8EAB\u4E0D\u6EDA\u52A8\uFF0C\u5185\u5BB9\u53EA\u5728\u5404\u81EA\u9762\u677F\u5185\u6EDA\u52A8\u3002 */
[data-conversation-session]:has(.gp5-root) [data-conversation-region="composer"]{display:none!important}
.gp5-desk-canvas{min-height:0;overflow:hidden;padding:14px clamp(16px,2.4vw,38px)}
.gp5-desk-inner{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;max-width:1480px}
.gp5-command-deck{flex:none;grid-template-columns:minmax(0,1fr) minmax(430px,.62fr);border-radius:16px;box-shadow:0 18px 44px -40px color-mix(in srgb,var(--gp5-ink) 42%,transparent),inset 0 1px 0 var(--gp5-shine)}
.gp5-brief-lead{padding:10px 16px}
.gp5-brief-lead::before{top:15px;bottom:15px}
.gp5-overline-mark{width:21px;height:21px;border-radius:7px}
.gp5-brief-lead h2{margin-top:3px;font-size:20px;line-height:1.26;letter-spacing:-.025em}
.gp5-brief-lead>p{display:-webkit-box;max-width:96ch;margin-top:2px;overflow:hidden;font-size:9.5px;line-height:1.45;-webkit-box-orient:vertical;-webkit-line-clamp:1}
.gp5-brief-meta{display:none;margin-top:10px}
.gp5-pulse-grid{grid-template-columns:repeat(4,minmax(0,1fr));border-top:0;border-left:1px solid var(--gp5-line)}
.gp5-pulse-item{padding:10px 14px}
.gp5-pulse-item dt{font-size:8.5px}
.gp5-pulse-item dd{margin-top:2px}
.gp5-pulse-item dd strong{font-size:22px}
.gp5-pulse-item dd span{font-size:10px}
.gp5-pulse-item small{margin-top:3px;font-size:8.5px;line-height:1.35}
.gp5-action-zone{display:grid;flex:none;gap:8px;max-height:142px;margin-top:10px;overflow:auto;scrollbar-width:thin}
.gp5-workspace-nav{display:flex;flex:none;align-items:center;gap:4px;min-height:42px;margin-top:10px;padding:4px;border:1px solid var(--gp5-line);border-radius:13px;background:color-mix(in srgb,var(--gp5-raised) 64%,var(--gp5-panel))}
.gp5-workspace-tab{display:flex;align-items:center;gap:7px;min-height:32px;padding:0 14px;border:0;border-radius:9px;color:var(--gp5-muted);background:transparent;font-size:10.5px;font-weight:650;white-space:nowrap;transition:color 160ms var(--gp-ease),background-color 160ms var(--gp-ease),box-shadow 160ms var(--gp-ease),transform 160ms var(--gp-ease)}
.gp5-workspace-tab:hover{color:var(--gp5-ink);background:var(--gp-hover)}
.gp5-workspace-tab:active{transform:scale(.985)}
.gp5-workspace-tab[aria-pressed="true"]{color:var(--gp5-ink);background:var(--gp5-panel);box-shadow:inset 0 0 0 1px var(--gp-selected-border),0 4px 12px -10px color-mix(in srgb,var(--gp5-ink) 45%,transparent);font-weight:710}
.gp5-workspace-tab small{padding:1px 6px;border-radius:6px;color:var(--gp5-faint);background:color-mix(in srgb,var(--gp5-raised) 82%,var(--gp5-panel));font-size:8.5px;font-weight:650;font-variant-numeric:tabular-nums}
.gp5-workspace-tab[aria-pressed="true"] small{color:var(--gp5-brand);background:color-mix(in srgb,var(--gp5-brand) 8%,var(--gp5-panel))}
.gp5-workspace-nav-note{min-width:0;margin-left:auto;padding-right:9px;overflow:hidden;color:var(--gp5-faint);font-size:9px;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}
.gp5-desk-grid{display:grid;flex:1;grid-template-columns:minmax(0,1fr) minmax(310px,354px);gap:16px;align-items:stretch;min-height:0;margin-top:10px;overflow:hidden}
.gp5-desk-main{min-width:0;min-height:0;overflow:hidden}
.gp5-desk-grid.is-decision .gp5-desk-main{display:none}
.gp5-desk-grid.is-decision .gp5-decision-rail{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:12px;height:100%;max-height:none;padding:0 2px 12px 0;overflow:auto}
.gp5-desk-grid.is-decision .gp5-decision-rail>.gp5-outcome-card{grid-column:1/-1}
.gp5-round-board{display:flex;flex-direction:column;height:100%;min-height:0}
.gp5-round-board .gp5-flow{min-height:0;overflow:auto;scrollbar-width:thin}
.gp5-desk-main .gp5-arguments{display:flex;flex-direction:column;height:100%;min-height:0}
.gp5-argument-workspace{display:grid;flex:1;grid-template-columns:minmax(238px,.72fr) minmax(0,1.28fr);min-height:0;overflow:hidden}
.gp5-argument-index{min-height:0;max-height:none;overflow:auto}
.gp5-argument-reader{min-width:0;min-height:0;overflow:hidden}
.gp5-argument-document .gp5-argument-body{flex:1;min-height:0;overflow:auto;scrollbar-width:thin}
.gp5-decision-rail{position:static;top:auto;height:100%;min-height:0;max-height:none;overflow:auto;padding:0 2px 12px 0}
@keyframes gp5-desk-pulse{0%,100%{opacity:.55;transform:scale(.86)}50%{opacity:1;transform:scale(1.08)}}
@container gp5-desk (max-width:1220px){
  .gp5-desk-header{flex-wrap:wrap}
  .gp5-desk-header .gp5-issue-title{flex:1 1 280px}
  .gp5-desk-header .gp5-issue-actions{flex-wrap:wrap;justify-content:flex-end}
  .gp5-command-deck{grid-template-columns:minmax(0,1fr) minmax(330px,.68fr)}
  .gp5-pulse-item{padding:9px 11px}
  .gp5-pulse-item small{display:none}
  .gp5-workspace-nav-note{display:none}
  .gp5-round-board .gp5-flow-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-round-board .gp5-flow-source{flex-direction:row;align-items:center;justify-content:flex-start;gap:8px 12px;flex-wrap:wrap}
  .gp5-round-board .gp5-flow-source b{margin-top:0}
  .gp5-round-board .gp5-flow-source p{margin:0 0 0 auto}
  .gp5-round-board .gp5-flow-result{grid-template-columns:minmax(0,1fr);gap:5px}
  .gp5-argument-workspace{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
  .gp5-argument-index{flex-direction:row;overflow:auto;border-right:0;border-bottom:1px solid var(--gp5-line)}
  .gp5-argument-card{flex:0 0 245px}
  .gp5-argument-no-document{min-height:160px}
}
@container gp5-desk (max-width:880px){
  .gp5-desk-header .gp5-issue-actions{flex-wrap:wrap;justify-content:flex-start}
  .gp5-command-deck{grid-template-columns:minmax(0,1fr)}
  .gp5-brief-lead{padding:15px 18px}
  .gp5-brief-lead h2{margin-top:2px;font-size:18px}
  .gp5-brief-lead>p{display:none}
  .gp5-brief-meta{margin-top:8px}
  .gp5-pulse-grid{grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--gp5-line);border-left:0}
  .gp5-pulse-item{padding:10px 12px}
  .gp5-pulse-item small{display:none}
  .gp5-workspace-tab{flex:1;justify-content:center;padding-inline:8px}
  .gp5-workspace-tab small{display:none}
  .gp5-desk-grid{grid-template-columns:minmax(0,1fr)}
  .gp5-decision-rail{display:none}
  .gp5-desk-grid.is-decision .gp5-decision-rail{display:grid;grid-template-columns:minmax(0,1fr)}
  .gp5-desk-grid.is-decision .gp5-decision-rail>.gp5-outcome-card{grid-column:auto}
}
@container gp5-desk (max-width:700px){
  .gp5-desk-canvas{padding-inline:12px}
  .gp5-command-deck{border-radius:18px}
  .gp5-round-board-head{align-items:flex-start;flex-direction:column;padding-inline:17px}
  .gp5-round-board .gp5-round-dock{align-items:flex-start;grid-template-columns:minmax(0,1fr);padding-inline:17px}
  .gp5-round-board .gp5-round-summary{max-width:none;white-space:normal}
  .gp5-round-board .gp5-flow{padding:15px}
  .gp5-round-board .gp5-lanes{grid-template-columns:minmax(0,1fr)}
  .gp5-arguments-head{align-items:flex-start;flex-direction:column;padding:19px 17px 14px}
  .gp5-argument-toolbar{align-items:stretch;flex-direction:column}
  .gp5-argument-search{flex-basis:auto;width:100%}
  .gp5-argument-lens{overflow:auto}
  .gp5-argument-lens button{flex:1}
  .gp5-document-head{padding-inline:17px}
  .gp5-document-origin{padding-inline:17px}
  .gp5-argument-document .gp5-argument-body{padding:18px}
  .gp5-argument-document>footer{padding-inline:18px}
}
`;
function V5NetworkIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: "19", height: "19", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "5", cy: "12", r: "2.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18", cy: "6", r: "2.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18", cy: "18", r: "2.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7.3 11 8.4-4M7.3 13l8.4 4" })
  ] });
}
var V5_STATUS_LABEL = {
  briefing: "\u5F85\u5F00\u59CB",
  running: "\u8FD0\u884C\u4E2D",
  waiting_input: "\u7B49\u5F85\u8F93\u5165",
  paused: "\u5F85\u653E\u884C",
  completed: "\u5DF2\u6536\u53E3",
  cancelled: "\u5DF2\u7EC8\u6B62",
  failed: "\u6267\u884C\u5931\u8D25",
  interrupted: "\u5DF2\u4E2D\u65AD"
};
var v5StatusClass = (s) => s === "running" ? "is-running" : s === "completed" ? "is-completed" : s === "failed" ? "is-failed" : ["waiting_input", "paused", "interrupted"].includes(s) ? "is-warn" : "";
var v5SeatName = (seats, id, session) => {
  if (id === "chairman") return "\u4F17\u795E\u6BBF\u72EC\u7ACB\u4E3B\u5E2D";
  return seats.find((x) => x.id === id)?.name || id;
};
var PANTHEON_PATH_OPTIONS = [
  { value: "independent", label: "\u72EC\u7ACB\u5F00\u573A", note: "\u5148\u5404\u81EA\u5224\u65AD" },
  { value: "round_robin", label: "\u987A\u5E8F\u63A5\u529B", note: "\u9010\u5E2D\u63A5\u8BDD" },
  { value: "blind", label: "\u4E92\u76F2\u9A73\u8BBA", note: "\u5E76\u884C\u4F5C\u7B54" }
];
var pantheonPathLabel = (path) => PANTHEON_PATH_OPTIONS.find((item) => item.value === path)?.label || "\u72EC\u7ACB\u5F00\u573A";
function V5Home({ sessions, seats, workspaces, onOpen, onStart, onRemove, onRefresh }) {
  const availableIds = seats.filter((s) => s.available).map((s) => s.id);
  const [prompt, setPrompt] = (0, import_react.useState)("");
  const [roster, setRoster] = (0, import_react.useState)(availableIds);
  const [path, setPath] = (0, import_react.useState)("independent");
  const [workspaceId, setWorkspaceId] = (0, import_react.useState)((workspaces.find((w) => w.assigned) || workspaces[0])?.workspaceId || "");
  const [settingsOpen, setSettingsOpen] = (0, import_react.useState)(false);
  const [legacyOpen, setLegacyOpen] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const rosterHydratedRef = (0, import_react.useRef)(seats.length > 0);
  const recentBound = sessions.filter((s) => Boolean(s.workspaceId)).slice().sort((a, b) => b.createdAt - a.createdAt)[0];
  const unbound = sessions.filter((s) => !s.workspaceId).slice().sort((a, b) => b.createdAt - a.createdAt);
  const ready = seats.filter((s) => s.available).length;
  (0, import_react.useEffect)(() => {
    if (rosterHydratedRef.current || !seats.length) return;
    rosterHydratedRef.current = true;
    setRoster(seats.filter((s) => s.available).map((s) => s.id));
  }, [seats]);
  (0, import_react.useEffect)(() => {
    if (!workspaces.length) {
      if (workspaceId) setWorkspaceId("");
      return;
    }
    if (workspaces.some((w) => w.workspaceId === workspaceId)) return;
    setWorkspaceId((workspaces.find((w) => w.assigned) || workspaces[0]).workspaceId);
  }, [workspaceId, workspaces]);
  const selectedWorkspace = workspaces.find((w) => w.workspaceId === workspaceId);
  const toggleSeat = (id) => {
    const row = seats.find((seat) => seat.id === id);
    if (!row?.available) return;
    setRoster((current) => current.includes(id) ? current.filter((seatId) => seatId !== id) : [...current, id]);
  };
  const submit = async () => {
    const text = prompt.trim();
    if (!text) {
      setError("\u5148\u5199\u4E0B\u4F60\u8981\u8BA8\u8BBA\u6216\u5224\u65AD\u7684\u4E8B");
      return;
    }
    if (!roster.length) {
      setError("\u81F3\u5C11\u4FDD\u7559\u4E00\u4E2A\u53C2\u4F1A\u5E2D\u4F4D");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onStart({
        text,
        seats: roster,
        path,
        workspaceId,
        workspaceTitle: selectedWorkspace?.title || ""
      });
    } catch (cause) {
      setError(String(cause?.message || cause));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-shell", "data-testid": "gp5-home", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gp5-home gp5-lobby", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-lobby-refresh", onClick: onRefresh, "aria-label": "\u5237\u65B0\u4F17\u795E\u6BBF", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, {}),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5237\u65B0" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-lobby-inner", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-lobby-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-lobby-kicker", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5NetworkIcon, {}) }),
          "\u4F17\u795E\u6BBF"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h1", { id: "gp5-lobby-title", children: [
          "\u6709\u4EC0\u4E48\u4E8B\uFF0C",
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u503C\u5F97\u8BA4\u771F\u8BAE\u4E00\u8BAE\uFF1F" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { id: "gp5-lobby-description", children: "\u5199\u6E05\u80CC\u666F\u3001\u7EA6\u675F\u548C\u4F60\u8981\u5224\u65AD\u7684\u4E8B\u3002\u56DB\u5E2D\u5404\u81EA\u5F00\u573A\uFF0C\u72EC\u7ACB\u4E3B\u5E2D\u8D1F\u8D23\u628A\u5206\u6B67\u5E26\u5230\u53EF\u8FFD\u6EAF\u7684\u7ED3\u8BBA\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-invoke", "data-testid": "gp5-lobby-composer", "aria-labelledby": "gp5-lobby-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "gp5-sr-only", htmlFor: "gp5-lobby-prompt", children: "\u8981\u8BA8\u8BBA\u6216\u5224\u65AD\u7684\u4E8B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            id: "gp5-lobby-prompt",
            "data-testid": "gp5-lobby-prompt",
            value: prompt,
            onChange: (event) => {
              setPrompt(event.target.value);
              if (error) setError("");
            },
            onKeyDown: (event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void submit();
              }
            },
            rows: 5,
            placeholder: "\u5199\u4E0B\u4F60\u8981\u8BA8\u8BBA\u7684\u4E8B\u3002\u53EF\u4EE5\u7EE7\u7EED\u8865\u5145\u5DF2\u77E5\u4E8B\u5B9E\u3001\u8FB9\u754C\uFF0C\u4EE5\u53CA\u5E0C\u671B\u6700\u7EC8\u5F97\u5230\u4EC0\u4E48\u7ED3\u8BBA\u2026",
            "aria-describedby": "gp5-lobby-description gp5-lobby-keys"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-invoke-bar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: "gp5-invoke-summary",
              "aria-expanded": settingsOpen,
              "aria-controls": "gp5-lobby-settings",
              onClick: () => setSettingsOpen((open) => !open),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-invoke-summary-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5NetworkIcon, {}) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-invoke-summary-copy", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
                    roster.length,
                    " \u5E2D\u5706\u684C"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                    pantheonPathLabel(path),
                    " \xB7 ",
                    selectedWorkspace?.title || "\u672A\u7ED1\u5B9A\u5DE5\u4F5C\u7A7A\u95F4"
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-invoke-summary-action", children: settingsOpen ? "\u6536\u8D77" : "\u8BAE\u4E8B\u8BBE\u7F6E" })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-invoke-keys", id: "gp5-lobby-keys", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { children: "Enter" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F00\u59CB" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("kbd", { children: "Shift + Enter" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6362\u884C" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "gp5-invoke-start",
              onClick: () => void submit(),
              disabled: busy || !prompt.trim() || !roster.length,
              children: busy ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gp5-invoke-spinner", "aria-hidden": "true" }),
                "\u6B63\u5728\u5F00\u573A"
              ] }) : "\u5F00\u59CB\u8BAE\u4E8B"
            }
          )
        ] }),
        settingsOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-invoke-settings", id: "gp5-lobby-settings", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-setup-grid", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp5-setup-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5DE5\u4F5C\u7A7A\u95F4" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { value: workspaceId, onChange: (event) => setWorkspaceId(event.target.value), children: workspaces.length ? workspaces.map((workspace) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", { value: workspace.workspaceId, children: [
                workspace.title || workspace.path || workspace.workspaceId,
                workspace.assigned ? "\uFF08\u5DF2\u5F52\u5165\u4F17\u795E\u6BBF\uFF09" : ""
              ] }, workspace.workspaceId)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "", children: "\u6682\u65E0\u53EF\u7528\u5DE5\u4F5C\u7A7A\u95F4" }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-setup-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BA8\u8BBA\u8DEF\u5F84" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-path-picker", role: "group", "aria-label": "\u8BA8\u8BBA\u8DEF\u5F84", children: PANTHEON_PATH_OPTIONS.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                "button",
                {
                  type: "button",
                  className: path === option.value ? "is-selected" : "",
                  "aria-pressed": path === option.value,
                  onClick: () => setPath(option.value),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: option.label }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: option.note })
                  ]
                },
                option.value
              )) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-setup-field gp5-setup-seats", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "\u53C2\u4F1A\u5E2D\u4F4D ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                  roster.length,
                  "/",
                  availableIds.length,
                  " \u5DF2\u9009"
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-setup-seat-list", role: "group", "aria-label": "\u53C2\u4F1A\u5E2D\u4F4D", children: seats.map((seat) => {
                const selected = roster.includes(seat.id);
                return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                  "button",
                  {
                    type: "button",
                    className: "gp5-setup-seat" + (selected ? " is-selected" : ""),
                    "aria-pressed": selected,
                    disabled: !seat.available,
                    title: seat.reason || seat.detail || seat.model,
                    onClick: () => toggleSeat(seat.id),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: seat.id, size: "sm" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: seat.name }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: seat.available ? seat.model : "\u5F53\u524D\u79BB\u7EBF" })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" })
                    ]
                  },
                  seat.id
                );
              }) })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-setup-note", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-chair", children: "\u72EC\u7ACB\u4E3B\u5E2D \xB7 \u4E3B\u5BF9\u8BDD" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7531 Gaea \u7684 DeepSeek \u4E3B\u5E2D\u8D1F\u8D23\u70B9\u540D\u3001\u5C0F\u7ED3\u4E0E\u6536\u53E3\uFF0C\u4E0D\u5360\u7528\u53C2\u4F1A\u5E2D\u4F4D\u3002\u4E0D\u9650\u8F6E\u6B21\u3002" })
          ] })
        ] }) : null,
        error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-lobby-error", role: "alert", children: error }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-lobby-foot", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-lobby-presence", "aria-label": "\u672C\u673A\u5E2D\u4F4D\u72B6\u6001", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: ready ? "is-online" : "", "aria-hidden": "true" }),
          seats.length && ready === seats.length ? `${seats.length} \u5E2D\u5728\u4F4D` : `${ready}/${seats.length || 4} \u5E2D\u5728\u4F4D`
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-lobby-foot-links", children: [
          recentBound ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-lobby-recent", "data-testid": "gp5-recent-issue", onClick: () => onOpen(recentBound.id), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7EE7\u7EED\u6700\u8FD1" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: recentBound.title || recentBound.id })
          ] }) : null,
          unbound.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-legacy-toggle", "aria-expanded": legacyOpen, onClick: () => setLegacyOpen((open) => !open), children: [
            "\u65E7\u8BAE\u9898 ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: unbound.length })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-lobby-foot-note", children: "\u5DF2\u6709\u8BAE\u9898\u4ECE\u5DE6\u4FA7\u4F1A\u8BDD\u5217\u8868\u8FDB\u5165" })
        ] })
      ] }),
      unbound.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gp5-unbound", "data-testid": "gp5-unbound", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-unbound-list", "data-testid": "gp5-legacy-list", hidden: !legacyOpen, children: unbound.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp5-unbound-row", "data-testid": "gp5-issue-card", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-unbound-main", onClick: () => onOpen(s.id), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status " + v5StatusClass(s.status), children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
            V5_STATUS_LABEL[s.status]
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: s.title || s.id }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            s.contributions,
            " \u6B21\u53D1\u8A00 \xB7 ",
            s.openIssues,
            " \u6761\u5F00\u653E\u5206\u6B67 \xB7 ",
            s.hasVerdict ? "\u5DF2\u6709\u7ED3\u8BBA" : "\u5C1A\u65E0\u7ED3\u8BBA",
            " \xB7 ",
            fmtTime(s.createdAt)
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-card-del", "aria-label": "\u5220\u9664\u8BAE\u9898\uFF1A" + s.title, onClick: () => onRemove(s), children: "\xD7" })
      ] }, s.id)) }) }) : null
    ] })
  ] }) });
}
function V5IssueCanvas({
  session,
  reply,
  seats,
  agentSeat,
  onAgentSeat,
  onBack,
  onRefresh
}) {
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const [answer, setAnswer] = (0, import_react.useState)("");
  const [closing, setClosing] = (0, import_react.useState)(false);
  const [closeSummary, setCloseSummary] = (0, import_react.useState)("");
  const [closeWaive, setCloseWaive] = (0, import_react.useState)(false);
  const [signoffNote, setSignoffNote] = (0, import_react.useState)("");
  const [selectedRound, setSelectedRound] = (0, import_react.useState)(0);
  const [focusContributionId, setFocusContributionId] = (0, import_react.useState)("");
  const [argumentQuery, setArgumentQuery] = (0, import_react.useState)("");
  const [argumentLens, setArgumentLens] = (0, import_react.useState)("all");
  const [copiedContributionId, setCopiedContributionId] = (0, import_react.useState)("");
  const [verdictExpanded, setVerdictExpanded] = (0, import_react.useState)(false);
  const [workspaceView, setWorkspaceView] = (0, import_react.useState)(() => ["briefing", "running", "waiting_input", "paused"].includes(session.status) ? "arena" : "arguments");
  const [now, setNow] = (0, import_react.useState)(Date.now());
  const cs = session.contributions || [];
  const live = session.live || {};
  const activeRound = Math.max(Number(session.currentRound) || 0, ...cs.map((c) => c.round || 0), ...Object.values(live).map((x) => Number(x.round) || 0), 1);
  const shownRound = selectedRound || activeRound;
  const anyLive = Object.keys(live).length > 0;
  (0, import_react.useEffect)(() => {
    setSelectedRound(0);
    setFocusContributionId("");
    setArgumentQuery("");
    setArgumentLens("all");
    setCopiedContributionId("");
    setVerdictExpanded(false);
    setWorkspaceView(["briefing", "running", "waiting_input", "paused"].includes(session.status) ? "arena" : "arguments");
    setAnswer("");
    setClosing(false);
    setCloseSummary("");
    setSignoffNote("");
    setError("");
  }, [session.id]);
  (0, import_react.useEffect)(() => {
    if (!anyLive) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(timer);
  }, [anyLive]);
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
  const resume = () => act(async () => {
    await api("resume", { id: session.id });
  });
  const cancel = () => act(async () => {
    if (window.confirm("\u7EC8\u6B62\u672C\u573A\uFF1F\u5728\u9014 Agent \u4F1A\u505C\u6B62\uFF0C\u5DF2\u4EA7\u751F\u7684\u4F1A\u8BDD\u548C\u53D1\u8A00\u4ECD\u4FDD\u7559\u3002")) await api("cancel", { id: session.id });
  });
  const complete = () => act(async () => {
    await api("complete", { id: session.id, verdict: { summary: closeSummary.trim() }, waive: closeWaive });
    setClosing(false);
    setCloseSummary("");
    setCloseWaive(false);
  });
  const gate = () => act(async () => {
    await api("note", { id: session.id, kind: "gate", text: "\u653E\u884C\u4E0B\u4E00\u8F6E" });
  });
  const sendAnswer = () => act(async () => {
    await api("note", { id: session.id, kind: "answer", text: answer.trim() });
    setAnswer("");
  });
  const sign = () => act(async () => {
    await api("signoff", { id: session.id, note: signoffNote.trim() });
  });
  const exportMd = () => act(async () => {
    const out = await api("export", { id: session.id, format: "markdown" });
    const blob = new Blob([out.markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = session.title + ".md";
    a.click();
    URL.revokeObjectURL(url);
  });
  const liveCount = Object.keys(live).length;
  const replaying = Boolean(selectedRound && selectedRound !== activeRound);
  const dissentSeats = replaying ? /* @__PURE__ */ new Set() : new Set((session.issues || []).filter((i) => i.status === "open" || i.status === "dissent").flatMap((i) => [...i.claimSeatIds || [], ...i.dissentSeatIds || []]));
  const chairLive = live.chairman || null;
  const resumable = ["briefing", "interrupted", "cancelled", "failed"].includes(session.status);
  const doneRounds = new Set(cs.map((c) => c.round));
  const activeNodeCount = session.config.seats.filter((id) => live[id]).length + (chairLive ? 1 : 0);
  const roundContributions = cs.filter((c) => c.round === shownRound);
  const orderedRoundContributions = roundContributions.slice().sort((a, b) => a.createdAt - b.createdAt);
  const lensContributions = orderedRoundContributions.filter((c) => argumentLens === "all" ? true : argumentLens === "chair" ? c.phase === "moderation" : c.phase !== "moderation");
  const normalizedArgumentQuery = argumentQuery.trim().toLowerCase();
  const visibleContributions = normalizedArgumentQuery ? lensContributions.filter((c) => [
    c.seatName,
    v5SeatName(seats, c.seatId, session),
    c.phase === "moderation" ? c.purpose === "verdict" ? "\u7EC8\u5C40\u6C47\u603B" : "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A\u9648\u8BCD" : "\u8BA8\u8BBA\u9648\u8BCD",
    c.content,
    c.protocol?.consensus || ""
  ].join("\n").toLowerCase().includes(normalizedArgumentQuery)) : lensContributions;
  const defaultFocusedContribution = [...orderedRoundContributions].reverse().find((c) => c.phase === "moderation") || orderedRoundContributions.at(-1) || null;
  const focusedContribution = visibleContributions.find((c) => c.id === focusContributionId) || visibleContributions.find((c) => c.id === defaultFocusedContribution?.id) || visibleContributions.find((c) => c.phase === "moderation") || visibleContributions[0] || null;
  const verdict = session.verdict || {};
  const verdictSummary = String(verdict.summary || "").trim();
  const verdictRecommendation = String(verdict.recommendation || "").trim();
  const proposedActions = verdict.proposedActions || [];
  const coverage = verdict.coverage || [];
  const conditions = verdict.conditions || [];
  const risks = verdict.risks || [];
  const disagreements = verdict.disagreements || [];
  const openIssues = (session.issues || []).filter((issue) => issue.status === "open" || issue.status === "dissent");
  const sortedOpenIssues = openIssues.slice().sort((a, b) => Number(Boolean(b.blocking)) - Number(Boolean(a.blocking)) || (b.lastSeenIn || b.round) - (a.lastSeenIn || a.round));
  const resolvedIssues = (session.issues || []).filter((issue) => issue.status === "resolved");
  const blockingIssueCount = openIssues.filter((issue) => issue.blocking).length;
  const roundResponders = new Set(orderedRoundContributions.filter((c) => c.phase !== "moderation").map((c) => c.seatId)).size;
  const totalSeats = session.config.seats.length;
  const chairRoundContribution = [...orderedRoundContributions].reverse().find((c) => c.phase === "moderation");
  const chairSettled = Boolean(chairRoundContribution);
  const addressedCoverage = coverage.filter((item) => item.status === "addressed").length;
  const latestChairContribution = [...cs].reverse().find((c) => c.phase === "moderation");
  const hasVerdict = Boolean(verdictSummary);
  const memberCount = orderedRoundContributions.filter((c) => c.phase !== "moderation").length;
  const chairCount = orderedRoundContributions.length - memberCount;
  const headline = hasVerdict ? session.signoff ? "\u7ED3\u8BBA\u5DF2\u7B7E\u6CE8\uFF0C\u7248\u672C\u5DF2\u7ECF\u9501\u5B9A" : "\u8BA8\u8BBA\u5DF2\u6536\u53E3\uFF0C\u7ED3\u8BBA\u7B49\u5F85\u4F60\u7B7E\u6CE8" : session.status === "waiting_input" ? "\u6709\u4E00\u9879\u5173\u952E\u95EE\u9898\u6B63\u5728\u7B49\u4F60\u56DE\u7B54" : session.status === "paused" ? "\u672C\u8F6E\u5DF2\u7ECF\u505C\u8F66\uFF0C\u7B49\u5F85\u4EBA\u5DE5\u653E\u884C" : session.status === "running" ? chairLive ? "\u4E3B\u5E2D\u6B63\u5728\u5F62\u6210\u672C\u8F6E\u5224\u65AD" : activeNodeCount > 0 ? `\u7B2C ${activeRound} \u8F6E\u6B63\u5728\u6301\u7EED\u63A8\u8FDB` : "\u4E3B\u5E2D\u6B63\u5728\u51B3\u5B9A\u4E0B\u4E00\u6B65" : session.status === "briefing" ? "\u4F1A\u573A\u5DF2\u7ECF\u5C31\u7EEA\uFF0C\u7B49\u5F85\u70B9\u540D\u5F00\u573A" : session.status === "completed" ? "\u8BA8\u8BBA\u5DF2\u7ECF\u6536\u53E3\uFF0C\u5C1A\u672A\u5F62\u6210\u7ED3\u6784\u5316\u7ED3\u8BBA" : V5_STATUS_LABEL[session.status];
  const decisionDetail = hasVerdict ? verdictRecommendation || verdictSummary : session.pendingQuestion ? session.pendingQuestion.question : session.status === "paused" && session.gateReason ? session.gateReason : session.status === "running" && chairLive ? chairLive.phase || plainPreview(chairLive.buffer || "", 150) || "\u4E3B\u5E2D\u6B63\u5728\u9605\u8BFB\u672C\u8F6E\u6B63\u5F0F\u9648\u8BCD\u5E76\u6574\u7406\u4E0B\u4E00\u6B65\u3002" : session.error || (latestChairContribution ? plainPreview(latestChairContribution.content, 170) : "") || (session.brief.context || "").trim() || (session.brief.successCriteria || "").trim() || "\u6BCF\u4E2A\u5E2D\u4F4D\u53EA\u5728\u6B63\u5F0F\u6536\u58F0\u540E\u8FDB\u5165\u516C\u5F00\u8BB0\u5F55\uFF1B\u8FC7\u7A0B\u4ECD\u4FDD\u7559\u5728\u5404\u81EA\u539F\u751F\u4F1A\u8BDD\u4E2D\u3002";
  const copyArgument = async (content, id) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u526A\u8D34\u677F");
      await navigator.clipboard.writeText(content);
      setCopiedContributionId(id);
      window.setTimeout(() => setCopiedContributionId((current) => current === id ? "" : current), 1600);
    } catch (cause) {
      setError("\u590D\u5236\u9648\u8BCD\u5931\u8D25\uFF1A" + String(cause?.message || cause));
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-shell", "data-testid": "gp5-issue", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-issue-head gp5-desk-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-back", onClick: onBack, "aria-label": "\u8FD4\u56DE\u4F17\u795E\u6BBF", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\u2190" }),
        "\u4F17\u795E\u6BBF"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-issue-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-issue-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
            "\u5706\u684C\u5DE5\u4F5C\u53F0 \xB7 \u7B2C ",
            shownRound,
            " \u8F6E"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: session.title })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status " + v5StatusClass(session.status), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
          V5_STATUS_LABEL[session.status]
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-issue-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-quiet", onClick: exportMd, disabled: busy, children: "\u5BFC\u51FA\u7EAA\u8981" }),
        resumable ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void resume(), disabled: busy, children: session.status === "briefing" ? "\u5F00\u59CB" : "\u7EE7\u7EED\u8FD0\u884C" }) : null,
        !doesNotNeedClose(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn", onClick: () => setClosing((v) => !v), disabled: busy, children: "\u624B\u52A8\u6536\u53E3" }) : null,
        session.config.untilConsensus && !session.config.untilConsensusWaived && session.status === "running" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "gp5-btn",
            "data-testid": "gp5-waive",
            disabled: busy,
            title: "\u672A\u8FBE\u5168\u5458\u4E00\u81F4\u4E5F\u53EF\u6536\u53E3\uFF1A\u8C41\u514D\u540E\u4E3B\u5E2D\u4F1A\u5E26\u7F3A\u53E3\u843D\u7EC8\u5C40\uFF0C\u672C\u573A\u6807\u8BB0\u4E3A\u90E8\u5206\u5171\u8BC6",
            onClick: () => void act(async () => {
              await api("waive", { id: session.id });
            }),
            children: "\u5E26\u7F3A\u53E3\u6536\u53E3"
          }
        ) : null,
        !["completed", "cancelled"].includes(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-danger", onClick: () => void cancel(), disabled: busy, children: "\u7EC8\u6B62" }) : null
      ] })
    ] }),
    error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-error-strip", role: "alert", children: error }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", { className: "gp5-canvas gp5-desk-canvas", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-canvas-inner gp5-desk-inner", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-command-deck", "data-testid": "gp5-decision-brief", "aria-labelledby": "gp5-decision-headline", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-brief-lead", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-overline", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-overline-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5NetworkIcon, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u573A\u6B21\u7B80\u62A5" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gp5-live-dot" + (!replaying && anyLive ? " is-live" : ""), "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: replaying ? "\u5386\u53F2\u56DE\u653E" : anyLive ? `${activeNodeCount} \u4E2A Agent \u5728\u64AD` : V5_STATUS_LABEL[session.status] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { id: "gp5-decision-headline", "aria-live": "polite", children: headline }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: decisionDetail }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-brief-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-chip", children: session.config.workspaceTitle || "\u672A\u7ED1\u5B9A\u5DE5\u4F5C\u7A7A\u95F4" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", "data-testid": "gp5-round-chip", children: [
              "\u7B2C ",
              shownRound,
              " \u8F6E \xB7 \u4E0D\u9650\u8F6E\u6B21"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-chip", children: pantheonPathLabel(session.config.path || "independent") }),
            session.config.budgetMinutes ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
              "\u9884\u7B97 ",
              session.config.budgetMinutes,
              " \u5206"
            ] }) : null
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { className: "gp5-pulse-grid", "aria-label": "\u672C\u573A\u5173\u952E\u6307\u6807", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-pulse-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5E2D\u4F4D\u56DE\u6267" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: roundResponders }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "/",
                totalSeats
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
              "\u7B2C ",
              shownRound,
              " \u8F6E\u5DF2\u6709\u6B63\u5F0F\u9648\u8BCD"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-pulse-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u6B63\u5F0F\u8BBA\u8BC1" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: roundContributions.length }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6761" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
              "\u5168\u573A\u7D2F\u8BA1 ",
              cs.length,
              " \u6761\u53EF\u8FFD\u6EAF\u8BB0\u5F55"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-pulse-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u672A\u89E3\u5206\u6B67" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: openIssues.length }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u9879" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: blockingIssueCount ? `${blockingIssueCount} \u9879\u6B63\u5728\u963B\u585E\u6536\u53E3` : "\u5F53\u524D\u6CA1\u6709\u963B\u585E\u9879" })
          ] }),
          hasVerdict ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-pulse-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5EFA\u8BAE\u884C\u52A8" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: proposedActions.length }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u9879" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: addressedCoverage ? `\u9A8C\u6536\u76EE\u6807\u5DF2\u8986\u76D6 ${addressedCoverage}/${coverage.length}` : "\u7ED3\u8BBA\u5DF2\u5F62\u6210\uFF0C\u7B49\u5F85\u6267\u884C" })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-pulse-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5F53\u524D\u5728\u64AD" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dd", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: activeNodeCount }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5E2D" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: chairLive ? "\u4E3B\u5E2D\u6B63\u5728\u6C47\u603B\u672C\u8F6E\u5224\u65AD" : anyLive ? "\u5E2D\u4F4D\u6267\u884C\u8FDB\u5EA6\u5B9E\u65F6\u66F4\u65B0" : "\u7B49\u5F85\u4E0B\u4E00\u6B21\u70B9\u540D" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-action-zone", children: [
        session.status === "waiting_input" && session.pendingQuestion ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-control is-warn", "data-testid": "gp5-control", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-control-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status is-warn", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
              "\u7B49\u5F85\u7528\u6237"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: session.pendingQuestion.seatName || v5SeatName(seats, session.pendingQuestion.seatId || "", session) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
            session.pendingQuestion.question,
            session.pendingQuestion.default ? " \xB7 \u5EFA\u8BAE\u9ED8\u8BA4\uFF1A" + session.pendingQuestion.default : ""
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-control-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 2, value: answer, onChange: (e) => setAnswer(e.target.value), placeholder: "\u56DE\u7B54\u540E\uFF0C\u6D41\u7A0B\u4F1A\u4ECE\u5F53\u524D\u8F6E\u7EE7\u7EED\u2026", "aria-label": "\u56DE\u7B54 Agent \u7684\u95EE\u9898" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void sendAnswer(), disabled: !answer.trim() || busy, children: "\u56DE\u7B54\u5E76\u7EE7\u7EED" })
          ] })
        ] }) : null,
        session.status === "paused" && session.gatePending ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-control is-warn", "data-testid": "gp5-control", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-control-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status is-warn", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
              "\u8F6E\u95F4\u505C\u8F66"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u7B49\u5F85\u4EBA\u5DE5\u653E\u884C" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: session.gateReason || "\u5F53\u524D\u8F6E\u5DF2\u7ECF\u6536\u675F\uFF0C\u653E\u884C\u540E\u8FDB\u5165\u4E0B\u4E00\u8F6E\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 9 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void gate(), disabled: busy, children: "\u653E\u884C\u4E0B\u4E00\u8F6E" }) })
        ] }) : null,
        resumable ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-control is-warn", "data-testid": "gp5-control", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-control-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status is-warn", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
              "\u6D41\u7A0B\u5DF2\u505C"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: V5_STATUS_LABEL[session.status] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: session.error || (session.status === "briefing" ? "\u672C\u573A\u5C1A\u672A\u5F00\u59CB\u70B9\u540D\u3002" : "\u4FDD\u7559\u5DF2\u6709\u4F1A\u8BDD\u4E0E\u53D1\u8A00\uFF0C\u53EF\u4EE5\u4ECE\u5F53\u524D\u5F85\u529E\u4F4D\u7F6E\u7EE7\u7EED\u3002") }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { marginTop: 9 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void resume(), disabled: busy, children: busy ? "\u6B63\u5728\u6062\u590D\u2026" : session.status === "briefing" ? "\u5F00\u59CB\u8BAE\u4E8B" : "\u7EE7\u7EED\u8FD0\u884C" }) })
        ] }) : null,
        closing && !doesNotNeedClose(session.status) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-control", "data-testid": "gp5-manual-close", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-control-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u624B\u52A8\u6536\u53E3" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5C0F\u7ED3\u4F1A\u6210\u4E3A Verdict summary\uFF0C\u5E76\u4ECD\u9075\u5B88\u5171\u8BC6\u95E8\u4E0E\u8986\u76D6\u5EA6\u7559\u75D5\u3002\u5171\u8BC6\u505C\u673A\u573A\u672A\u8FBE\u5168\u5458\u4E00\u81F4\u65F6\u4F1A\u88AB\u62D2\u7EDD\u2014\u2014\u52FE\u9009\u300C\u5E26\u7F3A\u53E3\u6536\u53E3\u300D\u8C41\u514D\u540E\u653E\u884C\uFF0C\u672C\u573A\u6807\u8BB0\u4E3A\u90E8\u5206\u5171\u8BC6\u3002" }),
          session.config.untilConsensus && !session.config.untilConsensusWaived ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp5-toggle", style: { marginTop: 8 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Checkbox, { checked: closeWaive, onChange: setCloseWaive }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u5E26\u7F3A\u53E3\u6536\u53E3" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u8C41\u514D\u5171\u8BC6\u95E8\uFF0C\u672C\u573A\u6807\u8BB0\u4E3A\u90E8\u5206\u5171\u8BC6\u3002" })
            ] })
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-control-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", { rows: 2, value: closeSummary, onChange: (e) => setCloseSummary(e.target.value), placeholder: "\u5199\u6E05\u695A\u4E3A\u4EC0\u4E48\u73B0\u5728\u6536\u53E3\u3001\u6838\u5FC3\u7ED3\u8BBA\u662F\u4EC0\u4E48\u2026", "aria-label": "\u624B\u52A8\u6536\u53E3\u5C0F\u7ED3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void complete(), disabled: !closeSummary.trim() || busy, children: "\u786E\u8BA4\u6536\u53E3" })
          ] })
        ] }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", { className: "gp5-workspace-nav", "aria-label": "\u4F17\u795E\u6BBF\u5DE5\u4F5C\u533A\u89C6\u56FE", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-workspace-tab", "aria-pressed": workspaceView === "arena", onClick: () => setWorkspaceView("arena"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4F1A\u573A\u6001\u52BF" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            roundResponders,
            "/",
            totalSeats
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-workspace-tab", "aria-pressed": workspaceView === "arguments", onClick: () => setWorkspaceView("arguments"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BBA\u8BC1\u9605\u8BFB" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            roundContributions.length,
            " \u6761"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-workspace-tab", "aria-pressed": workspaceView === "decision", onClick: () => setWorkspaceView("decision"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u51B3\u8BAE\u4E0E\u5206\u6B67" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: hasVerdict ? session.signoff ? "\u5DF2\u7B7E\u6CE8" : "\u5F85\u7B7E\u6CE8" : `${openIssues.length} \u672A\u51B3` })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-workspace-nav-note", children: "\u5207\u6362\u89C6\u56FE\u4E0D\u4F1A\u6539\u53D8\u8F6E\u6B21\uFF1B\u957F\u5185\u5BB9\u53EA\u5728\u5F53\u524D\u9762\u677F\u5185\u6EDA\u52A8" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-desk-grid is-" + workspaceView, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-desk-main", children: [
          workspaceView === "arena" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-flow-card gp5-round-board", "data-testid": "gp5-flow", "aria-labelledby": "gp5-round-board-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-round-board-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-overline", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gp5-live-dot" + (!replaying && anyLive ? " is-live" : ""), "aria-hidden": "true" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u672C\u8F6E\u4F1A\u573A" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", { id: "gp5-round-board-title", children: [
                  "\u7B2C ",
                  shownRound,
                  " \u8F6E \xB7 ",
                  replaying ? "\u5386\u53F2\u56DE\u653E" : anyLive ? "\u5B9E\u65F6\u63A8\u8FDB" : "\u6536\u675F\u72B6\u6001"
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-chip", children: replaying ? "\u53EA\u8FD8\u539F\u5F53\u8F6E\uFF0C\u4E0D\u63D0\u524D\u663E\u793A\u540E\u7EED\u7ED3\u8BBA" : hasVerdict ? "\u7ED3\u8BBA\u5DF2\u6C89\u6DC0" : "\u70B9\u51FB\u5E2D\u4F4D\u6253\u5F00\u5B8C\u6574\u539F\u751F\u4F1A\u8BDD" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-round-dock", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-rounds", role: "group", "aria-label": "\u6309\u8F6E\u56DE\u653E", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-rounds-label", children: "\u8F6E\u6B21\u8F68\u9053" }),
                Array.from({ length: activeRound }, (_, i) => i + 1).map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-round" + (doneRounds.has(r) ? " is-done" : "") + (r === activeRound ? " is-current" : "") + (r === shownRound ? " is-selected" : ""), "data-testid": "gp5-round", onClick: () => setSelectedRound(r), children: r }, r))
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-round-summary", children: selectedRound && selectedRound !== activeRound ? "\u56DE\u770B\u7B2C " + selectedRound + " \u8F6E \xB7 " + cs.filter((c) => c.round === selectedRound).length + " \u6B21\u53D1\u8A00" : anyLive ? "\u5B9E\u65F6\u8DDF\u968F\u5F53\u524D\u8F6E" : session.status === "completed" ? "\u9009\u62E9\u8F6E\u6B21\u67E5\u770B\u5F53\u65F6\u7684\u53D1\u8A00\u4E0E\u8FDE\u7EBF" : "\u7B49\u5F85\u4E0B\u4E00\u52A8\u4F5C" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-flow", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-flow-grid", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-flow-source", "data-testid": "gp5-source-node", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: "\u8BAE\u9898\u8F93\u5165" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: session.title }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
                  session.config.seats.length,
                  " \u4E2A\u53C2\u4F1A Agent \xB7 \u4E3B\u5E2D \u72EC\u7ACB\u4E3B\u5BF9\u8BDD",
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
                  "\u516C\u5F00\u89C2\u70B9 ",
                  cs.length,
                  " \xB7 \u4EBA\u5DE5\u8F93\u5165 ",
                  (session.notes || []).length
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-lanes", children: session.config.seats.map((id) => {
                const row = seats.find((s) => s.id === id);
                const run = replaying ? null : live[id];
                const current = cs.filter((c) => c.seatId === id && c.round === shownRound);
                const all = cs.filter((c) => c.seatId === id);
                const failed = (session.failedRuns || []).filter((f) => f.seatId === id && f.round === shownRound);
                const currentTrace = run?.trace || [];
                const runningTool = [...currentTrace].reverse().find((x) => x.status === "running" && (x.type === "tool" || x.type === "command")) || [...currentTrace].reverse().find((x) => x.status === "running");
                const latestContent = current.length ? current[current.length - 1].content : "";
                const absentReason = !run && !current.length ? session.seatAbsent?.[id + "@" + shownRound] : void 0;
                const stateText = run ? run.phase || "\u6B63\u5728\u6267\u884C" : current.length ? "\u672C\u8F6E\u5DF2\u8FD4\u56DE" : replaying ? "\u672C\u8F6E\u65E0\u53D1\u8A00" : absentReason ? "\u672C\u8F6E\u7F3A\u5E2D" : session.status === "waiting_input" && session.pendingQuestion?.seatId === id ? "\u7B49\u5F85\u7528\u6237\u56DE\u7B54" : failed.length ? "\u672C\u8F6E\u5931\u8D25" : row?.available === false ? "\u5F53\u524D\u79BB\u7EBF" : all.length ? "\u5DF2\u6709\u4F1A\u8BDD\u8BB0\u5F55" : "\u5019\u573A";
                const subline = run ? runningTool?.label || run.phase || "\u6B63\u5728\u5EFA\u7ACB\u4F1A\u8BDD" : latestContent ? plainPreview(latestContent, 54) : absentReason ? plainPreview(absentReason, 54) : row?.available === false ? row.reason || "\u4E0D\u53EF\u7528" : "\u7B49\u5F85\u4E0B\u4E00\u6B21\u70B9\u540D";
                return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-lane" + (run ? " is-live" : ""), style: { "--seat-hue": SEAT_HUE[id] || "var(--gp5-brand)" }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-agent-node" + (run ? " is-live" : "") + (dissentSeats.has(id) ? " is-dissent" : "") + (row?.available === false ? " is-off" : ""), "data-testid": "gp5-agent-node", "data-seat-id": id, onClick: () => onAgentSeat(id), "aria-pressed": agentSeat === id, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: id, live: Boolean(run) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp-node-copy", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: v5SeatName(seats, id, session) }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: subline }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: run ? "\u6B63\u5728\u6267\u884C \xB7 " + fmtTraceSpan(Math.max(0, now - run.startedAt)) : stateText + " \xB7 " + (row?.model || all.length + " \u6B21\u53D1\u8A00") })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-node-side", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status " + (run ? "is-running" : current.length ? "is-completed" : failed.length ? "is-failed" : ""), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
                      run ? "\u6267\u884C\u4E2D" : current.length ? "\u5DF2\u8FD4\u56DE" : failed.length ? "\u5931\u8D25" : absentReason ? "\u7F3A\u5E2D" : "\u5019\u573A"
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-node-open", children: "\u539F\u751F\u4F1A\u8BDD \u2192" })
                  ] })
                ] }) }, id);
              }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-flow-result" + (!replaying && chairLive ? " is-live" : !replaying && hasVerdict ? " is-verdict" : " is-ready"), "data-testid": "gp5-result-node", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: replaying ? "\u5386\u53F2\u56DE\u653E" : hasVerdict ? "\u7EC8\u5C40\u7ED3\u8BBA" : "\u6C47\u603B / \u88C1\u51B3" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: replaying ? "\u7B2C " + shownRound + " \u8F6E\u6267\u884C\u5207\u7247" : hasVerdict ? String(session.verdict?.summary || "").slice(0, 88) : chairLive ? chairLive.phase || "\u4E3B\u5E2D\u4E3B\u6301\u4E2D" : "\u7B49\u5F85\u4E3B\u5E2D\u4E3B\u6301" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { title: session.orchestration?.reason || "", children: [
                  replaying ? "\u53EA\u663E\u793A\u8BE5\u8F6E\u771F\u5B9E\u53D1\u8A00\u4E0E\u5728\u9014\u72B6\u6001\uFF0C\u4E0D\u63D0\u524D\u6CC4\u6F0F\u540E\u7EED\u7ED3\u8BBA\u3002" : hasVerdict ? session.signoff ? "\u5DF2\u7B7E\u6CE8 \xB7 Verdict \u5DF2\u9501\u5B9A\u7248\u672C" : "\u5F85\u7528\u6237\u786E\u8BA4\u4E0E\u7B7E\u6CE8" : DRIVER_LABEL[session.orchestration?.driver || "chairman"] || DRIVER_LABEL.chairman,
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("br", {}),
                  "\u4FDD\u7559\u5206\u6B67 ",
                  openIssues.length,
                  " \u6761"
                ] })
              ] })
            ] }) })
          ] }) : null,
          workspaceView === "arguments" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-arguments", "data-testid": "gp5-arguments", "aria-labelledby": "gp5-arguments-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-arguments-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-overline", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BBA\u8BC1\u9605\u8BFB" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", { id: "gp5-arguments-title", children: [
                  "\u7B2C ",
                  shownRound,
                  " \u8F6E\u6B63\u5F0F\u9648\u8BCD"
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u5DE6\u4FA7\u6309\u5E2D\u4F4D\u5B9A\u4F4D\u89C2\u70B9\uFF0C\u53F3\u4FA7\u9605\u8BFB Markdown \u5168\u6587\uFF1B\u5B8C\u6574\u5DE5\u5177\u8FC7\u7A0B\u4ECD\u7559\u5728\u5404\u5E2D\u539F\u751F\u4F1A\u8BDD\u3002" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                roundContributions.length,
                " \u6761\u6B63\u5F0F\u8BB0\u5F55"
              ] })
            ] }),
            roundContributions.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-argument-toolbar", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-argument-lens", role: "group", "aria-label": "\u7B5B\u9009\u9648\u8BCD\u7C7B\u578B", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-pressed": argumentLens === "all", onClick: () => setArgumentLens("all"), children: [
                    "\u5168\u90E8 ",
                    orderedRoundContributions.length
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-pressed": argumentLens === "members", onClick: () => setArgumentLens("members"), children: [
                    "\u5E2D\u4F4D\u9648\u8BCD ",
                    memberCount
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", "aria-pressed": argumentLens === "chair", onClick: () => setArgumentLens("chair"), children: [
                    "\u4E3B\u5E2D\u6536\u58F0 ",
                    chairCount
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gp5-argument-search", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-sr-only", children: "\u641C\u7D22\u672C\u8F6E\u9648\u8BCD" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", "aria-hidden": "true", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "11", cy: "11", r: "6.5" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m16 16 4.2 4.2" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: argumentQuery, onChange: (event) => setArgumentQuery(event.target.value), placeholder: "\u641C\u7D22\u5E2D\u4F4D\u3001\u89C2\u70B9\u6216\u534F\u8BAE\u2026", "aria-label": "\u641C\u7D22\u672C\u8F6E\u9648\u8BCD" })
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-argument-workspace", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-argument-index", role: "list", "aria-label": "\u672C\u8F6E\u9648\u8BCD\u7D22\u5F15", children: visibleContributions.length ? visibleContributions.map((c) => {
                  const phaseLabel = c.phase === "moderation" ? c.purpose === "verdict" ? "\u7EC8\u5C40\u6C47\u603B" : "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A\u9648\u8BCD" : "\u8BA8\u8BBA\u9648\u8BCD";
                  const active = focusedContribution?.id === c.id;
                  const consensus = c.protocol?.consensus ? c.protocol.consensus === "yes" ? "\u5171\u8BC6\u4E00\u81F4" : "\u4ECD\u6709\u5206\u6B67" : "";
                  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                    "button",
                    {
                      type: "button",
                      role: "listitem",
                      className: "gp5-argument-card" + (active ? " is-active" : ""),
                      "data-testid": "gp5-argument-card",
                      "data-seat-id": c.seatId,
                      "aria-pressed": active,
                      onClick: () => setFocusContributionId(c.id),
                      style: { "--seat-hue": SEAT_HUE[c.seatId] || "var(--gp5-brand)" },
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: c.seatId, size: "sm" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-argument-item-copy", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-argument-item-top", children: [
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: c.seatName || v5SeatName(seats, c.seatId, session) }),
                            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: phaseLabel })
                          ] }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-argument-item-preview", children: plainPreview(c.content, 116) }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                            fmtTime(c.createdAt),
                            consensus ? " \xB7 " + consensus : ""
                          ] })
                        ] })
                      ]
                    },
                    c.id
                  );
                }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-argument-nomatch", children: "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u9648\u8BCD\u3002\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u5207\u56DE\u300C\u5168\u90E8\u300D\u3002" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-argument-reader", children: focusedContribution ? (() => {
                  const c = focusedContribution;
                  const phaseLabel = c.phase === "moderation" ? c.purpose === "verdict" ? "\u7EC8\u5C40\u6C47\u603B" : "\u4E3B\u5E2D\u5C0F\u7ED3" : c.phase === "opening" ? "\u5F00\u573A\u9648\u8BCD" : "\u8BA8\u8BBA\u9648\u8BCD";
                  const protocol = c.protocol || {};
                  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp5-argument-document", "data-testid": "gp5-argument-document", "data-contribution-id": c.id, "data-seat-id": c.seatId, style: { "--seat-hue": SEAT_HUE[c.seatId] || "var(--gp5-brand)" }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-document-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-document-identity", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SeatMedal, { seatId: c.seatId }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: phaseLabel }),
                          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: c.seatName || v5SeatName(seats, c.seatId, session) })
                        ] })
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-document-actions", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: fmtTime(c.createdAt) }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-document-copy", onClick: () => void copyArgument(c.content, c.id), children: copiedContributionId === c.id ? "\u5DF2\u590D\u5236" : "\u590D\u5236\u5168\u6587" })
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-document-origin", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", { children: c.id }),
                      c.durationMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u5386\u65F6 ",
                        fmtTraceSpan(c.durationMs)
                      ] }) : null,
                      c.usage?.steps ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        c.usage.steps,
                        " \u6B65"
                      ] }) : null
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-argument-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.MarkdownText, { text: c.content, labels: { code: { copyLabel: "\u590D\u5236", copiedLabel: "\u5DF2\u590D\u5236" }, footnotes: "\u811A\u6CE8" } }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", { children: [
                      protocol.consensus ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u5171\u8BC6 ",
                        protocol.consensus === "yes" ? "\u4E00\u81F4" : "\u4ECD\u6709\u5206\u6B67"
                      ] }) : null,
                      protocol.confidence ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u7F6E\u4FE1\u5EA6 ",
                        protocol.confidence
                      ] }) : null,
                      protocol.residual ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u5269\u4F59\u5206\u6B67 ",
                        protocol.residual
                      ] }) : null,
                      protocol.discussionAct ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u52A8\u4F5C ",
                        protocol.discussionAct
                      ] }) : null
                    ] })
                  ] });
                })() : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-argument-no-document", children: "\u9009\u62E9\u5DE6\u4FA7\u4E00\u6761\u9648\u8BCD\u5F00\u59CB\u9605\u8BFB\u3002" }) })
              ] })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-arguments-empty", children: "\u672C\u8F6E\u5C1A\u672A\u4EA7\u751F\u6B63\u5F0F\u9648\u8BCD\u3002" })
          ] }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gp5-decision-rail", "aria-label": "\u51B3\u7B56\u6458\u8981", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "section",
            {
              className: "gp5-rail-card gp5-outcome-card" + (hasVerdict ? " gp5-verdict-band" : ""),
              "data-testid": hasVerdict ? "gp5-verdict-band" : "gp5-outcome-live",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-rail-card-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-overline", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: hasVerdict ? "\u51B3\u8BAE\u8D44\u4EA7" : "\u573A\u6B21\u7126\u70B9" }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: hasVerdict ? "\u7EC8\u5C40\u7ED3\u8BBA" : "\u5F53\u524D\u6B63\u5728\u53D1\u751F\u4EC0\u4E48" })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-status " + v5StatusClass(session.status), children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", {}),
                    hasVerdict ? session.signoff ? "\u5DF2\u7B7E\u6CE8" : "\u5F85\u7B7E\u6CE8" : V5_STATUS_LABEL[session.status]
                  ] })
                ] }),
                hasVerdict ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-verdict-overview", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-verdict-summary" + (verdictExpanded ? " is-expanded" : ""), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: verdictSummary }) }),
                    verdictSummary.length > 140 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-verdict-toggle", onClick: () => setVerdictExpanded((open) => !open), children: verdictExpanded ? "\u6536\u8D77\u6458\u8981" : "\u5C55\u5F00\u5B8C\u6574\u6458\u8981" }) : null,
                    verdictRecommendation ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-verdict-recommendation", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5EFA\u8BAE\u91C7\u7528" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: verdictRecommendation })
                    ] }) : null,
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-verdict-facts", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u8986\u76D6 ",
                        coverage.length,
                        " \u9879"
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-chip", children: [
                        "\u884C\u52A8 ",
                        proposedActions.length,
                        " \u9879"
                      ] }),
                      session.signoff ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-chip", children: "\u5DF2\u7B7E\u6CE8" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-signoff", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { value: signoffNote, onChange: (e) => setSignoffNote(e.target.value), placeholder: "\u7B7E\u6CE8\u9644\u6CE8\uFF08\u53EF\u9009\uFF09", "aria-label": "\u7B7E\u6CE8\u9644\u6CE8" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: () => void sign(), disabled: busy, children: "\u7B7E\u6CE8\u7ED3\u8BBA" })
                      ] })
                    ] })
                  ] }),
                  proposedActions.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-rail-section-title", style: { padding: "0 18px 8px" }, children: "\u5EFA\u8BAE\u884C\u52A8" }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-action-list", children: proposedActions.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp5-action-item", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { children: String(index + 1).padStart(2, "0") }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: item.action || "\u672A\u547D\u540D\u884C\u52A8" }),
                        item.rationale ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: item.rationale }) : null,
                        item.suggestedOwner || item.risk || item.acceptanceEvidence ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                          item.suggestedOwner ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                            "\u8D1F\u8D23 ",
                            item.suggestedOwner
                          ] }) : null,
                          item.risk ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                            "\u98CE\u9669 ",
                            item.risk
                          ] }) : null,
                          item.acceptanceEvidence ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                            "\u9A8C\u6536 ",
                            item.acceptanceEvidence
                          ] }) : null
                        ] }) : null
                      ] })
                    ] }, item.id || index)) })
                  ] }) : null,
                  conditions.length || risks.length || disagreements.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp5-rail-disclosure", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
                      "\u6210\u7ACB\u6761\u4EF6\u3001\u98CE\u9669\u4E0E\u672A\u51B3\u9879 ",
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: conditions.length + risks.length + disagreements.length })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-rail-disclosure-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", { className: "gp5-fact-list", children: [
                      conditions.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6210\u7ACB\u6761\u4EF6" }),
                        item
                      ] }, "condition-" + index)),
                      risks.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u98CE\u9669" }),
                        item
                      ] }, "risk-" + index)),
                      disagreements.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u4FDD\u7559\u5206\u6B67" }),
                        item
                      ] }, "disagreement-" + index))
                    ] }) })
                  ] }) : null,
                  coverage.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp5-rail-disclosure", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
                      "\u9A8C\u6536\u8986\u76D6 \xB7 ",
                      addressedCoverage,
                      "/",
                      coverage.length
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-rail-disclosure-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-coverage-list", children: coverage.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-coverage-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: item.criterion || "\u672A\u547D\u540D\u9A8C\u6536\u9879" }),
                      item.note || item.status || "\u5DF2\u5904\u7406"
                    ] }) }, index)) }) })
                  ] }) : null
                ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-focus-panel", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: decisionDetail }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-focus-steps", "aria-label": "\u672C\u8F6E\u63A8\u8FDB\u6B65\u9AA4", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-focus-step" + (roundResponders ? " is-done" : ""), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u5E2D\u4F4D\u5F62\u6210\u6B63\u5F0F\u9648\u8BCD" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
                        roundResponders,
                        "/",
                        totalSeats,
                        " \u5DF2\u56DE\u6267"
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-focus-step" + (chairSettled ? " is-done" : chairLive ? " is-live" : ""), children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u72EC\u7ACB\u4E3B\u5E2D\u6536\u675F\u672C\u8F6E" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: chairSettled ? "\u5DF2\u6536\u58F0" : chairLive ? "\u4E3B\u6301\u4E2D" : "\u5F85\u5F00\u59CB" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-focus-step", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: "\u5F62\u6210\u7ED3\u8BBA\u5E76\u4EA4\u7531\u4F60\u7B7E\u6CE8" }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: hasVerdict ? "\u5DF2\u5F62\u6210" : "\u5C1A\u672A\u5F62\u6210" })
                    ] })
                  ] })
                ] })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-rail-card", "data-testid": "gp5-issues", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-rail-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-overline", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5206\u6B67\u53F0\u8D26" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u8FD8\u6CA1\u89E3\u5F00\u7684\u5206\u6B67" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-issue-count", "aria-label": `${openIssues.length} \u6761\u672A\u89E3\u5206\u6B67`, children: openIssues.length })
            ] }),
            sortedOpenIssues.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-issue-list", children: sortedOpenIssues.map((issue) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gp5-issue-row" + (issue.blocking ? " is-blocking" : ""), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-issue-row-head", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: issue.blocking ? "\u963B\u585E\u6536\u53E3" : issue.status === "dissent" ? "\u4FDD\u7559\u5F02\u8BAE" : "\u5F85\u95ED\u5408" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                  "R",
                  issue.lastSeenIn || issue.round,
                  " \xB7 ",
                  issue.seatName || v5SeatName(seats, issue.seatId || "", session)
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: issue.summary }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", { children: [
                issue.disposition ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u5F53\u524D\u5904\u7F6E" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: issue.disposition })
                ] }) : null,
                issue.verification ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u4E0B\u4E00\u6B65" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: issue.verification })
                ] }) : null,
                issue.flipCondition ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u7FFB\u8F6C\u6761\u4EF6" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: issue.flipCondition })
                ] }) : null,
                issue.challengedClaim ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", { children: "\u4E89\u70B9" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", { children: issue.challengedClaim })
                ] }) : null
              ] })
            ] }, issue.id)) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-issues-empty", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true", children: "\u2713" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5F53\u524D\u6CA1\u6709\u672A\u95ED\u5408\u5206\u6B67" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u65B0\u5206\u6B67\u4E00\u65E6\u8FDB\u5165\u53F0\u8D26\uFF0C\u4F1A\u8FDE\u540C\u963B\u585E\u7EA7\u522B\u3001\u7FFB\u8F6C\u6761\u4EF6\u548C\u4E0B\u4E00\u6B65\u6838\u9A8C\u51FA\u73B0\u5728\u8FD9\u91CC\u3002" })
              ] })
            ] }),
            resolvedIssues.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gp5-rail-disclosure", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
                "\u5DF2\u95ED\u5408\u8BB0\u5F55 ",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: resolvedIssues.length })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-rail-disclosure-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gp5-fact-list", children: resolvedIssues.map((issue) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: issue.summary }),
                issue.resolutionEvidence || issue.disposition || `\u5DF2\u5728\u7B2C ${issue.resolvedIn || issue.round} \u8F6E\u95ED\u5408`
              ] }, issue.id)) }) })
            ] }) : null
          ] }),
          (session.notes || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-rail-card", "data-testid": "gp5-notes", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-rail-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-overline", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4EBA\u5DE5\u8F93\u5165" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u4F60\u5728\u4F1A\u4E2D\u7684\u4ECB\u5165" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-issue-count", children: session.notes.length })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-rail-compact-list", children: session.notes.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("blockquote", { className: "gp5-rail-compact-item", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("b", { children: [
                note.kind === "answer" ? "\u56DE\u7B54" : note.kind === "ask" ? "\u5411\u5E2D\u4F4D\u63D0\u95EE" : note.kind === "gate" ? "\u4EBA\u5DE5\u653E\u884C" : "\u8865\u5145\u8BF4\u660E",
                " \xB7 ",
                fmtTime(note.createdAt)
              ] }),
              note.text
            ] }, note.id)) })
          ] }) : null,
          (session.warnings || []).length ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-rail-card", "data-testid": "gp5-warnings", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gp5-rail-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-overline", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FD0\u884C\u63D0\u9192" }) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { children: "\u9700\u8981\u7559\u610F\u7684\u8FC7\u7A0B\u4FE1\u53F7" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-issue-count", children: session.warnings.length })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "gp5-rail-warning-list", children: session.warnings.map((warning, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: warning }, index)) })
          ] }) : null
        ] })
      ] })
    ] }) })
  ] });
}
var doesNotNeedClose = (status) => status === "completed" || status === "cancelled";
var pantheonRoomIds = /* @__PURE__ */ new Set();
var gateCtx = null;
var pantheonRoomSubscribers = /* @__PURE__ */ new Map();
var pantheonChildBaselines = /* @__PURE__ */ new Map();
var pantheonTopologyOpened = /* @__PURE__ */ new Set();
var waitForUi = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function subagentChatAddress(rootSessionId, childSessionId, mode = "continuable") {
  if (mode === "root") return `dsh-resource://subagentchat/session/${encodeURIComponent(rootSessionId)}`;
  const query = new URLSearchParams({ parent: rootSessionId, mode });
  return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId)}?${query.toString()}`;
}
function subscribePantheonRoom(rootSessionId, listener) {
  let bucket = pantheonRoomSubscribers.get(rootSessionId);
  if (!bucket) {
    bucket = /* @__PURE__ */ new Set();
    pantheonRoomSubscribers.set(rootSessionId, bucket);
  }
  bucket.add(listener);
  return () => {
    bucket?.delete(listener);
    if (bucket?.size === 0) pantheonRoomSubscribers.delete(rootSessionId);
  };
}
function publishPantheonRoom(session) {
  const rootSessionId = String(session?.dshRoom?.rootSessionId || "");
  if (!rootSessionId || !session) return;
  pantheonRoomIds.add(rootSessionId);
  for (const listener of [...pantheonRoomSubscribers.get(rootSessionId) || []]) {
    try {
      listener(session);
    } catch {
    }
  }
}
function armPantheonTopologyWatch(rootSessionId) {
  if (!rootSessionId || pantheonTopologyOpened.has(rootSessionId)) return;
  if (!pantheonChildBaselines.has(rootSessionId)) pantheonChildBaselines.set(rootSessionId, 0);
}
function pantheonExternalChildCount(session, rootSessionId) {
  let count = 0;
  for (const seat of Object.values(session?.dshRoom?.seats || {})) {
    if (seat && typeof seat.sessionId === "string" && seat.sessionId && seat.sessionId !== rootSessionId) count += 1;
  }
  return count;
}
function openNativeSubagentTopology(rootSessionId) {
  const ctx = gateCtx;
  try {
    const better = ctx?.get?.("betterSidebar");
    if (better?.isTabEnabled?.("subagent") === false) return false;
    if (typeof better?.openTab === "function") {
      better.openTab({ type: "subagent", title: "\u4EFB\u52A1\u7BA1\u7406" }, { sessionId: rootSessionId });
      return true;
    }
    const sidebar = ctx?.get?.("sidebarRight");
    if (sidebar?.mounted?.getSnapshot?.() === rootSessionId && typeof sidebar.openResource === "function") {
      sidebar.openResource("sidebar://subagent", { kind: "subagent", revealIfOpened: true });
      return true;
    }
  } catch (error) {
    console.warn("[gaea-pantheon] \u81EA\u52A8\u6253\u5F00\u539F\u751F\u5B50\u4EE3\u7406\u62D3\u6251\u5931\u8D25\uFF1A" + String(error?.message || error));
  }
  return false;
}
function considerPantheonTopology(session) {
  const rootSessionId = String(session?.dshRoom?.rootSessionId || "");
  if (!rootSessionId) return;
  const childCount = pantheonExternalChildCount(session, rootSessionId);
  const baseline = pantheonChildBaselines.get(rootSessionId);
  if (baseline === void 0) {
    pantheonChildBaselines.set(rootSessionId, childCount);
    return;
  }
  if (childCount <= baseline) return;
  pantheonChildBaselines.set(rootSessionId, childCount);
  if (pantheonTopologyOpened.has(rootSessionId)) return;
  pantheonTopologyOpened.add(rootSessionId);
  openNativeSubagentTopology(rootSessionId);
}
var PANTHEON_DOCK_STYLE = `
[data-composer-dock]:has([data-gp5-seat-dock-host]){flex-wrap:wrap;gap:4px}
[data-gp5-seat-dock-host]{flex:1 1 100%;display:flex;justify-content:center;min-width:0;padding-top:2px}
.gp5-seat-dock{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:min(100%,780px);max-width:100%;min-width:0;color:var(--dsw-alias-label-primary);font-family:var(--font-sans,"Noto Sans SC","Microsoft YaHei UI",sans-serif);font-size:11px}
.gp5-seat-dock *{box-sizing:border-box}
.gp5-seat-dock button,.gp5-seat-dock select{font:inherit}
.gp5-seat-dock button{cursor:pointer}
.gp5-seat-dock button:disabled{cursor:not-allowed}
.gp5-seat-dock-summary{min-width:280px;max-width:100%;display:flex;align-items:center;gap:9px;min-height:50px;padding:6px 12px 6px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;color:inherit;background:var(--dsw-alias-bg-layer-1);text-align:left;box-shadow:0 18px 42px -30px color-mix(in srgb,var(--dsw-alias-tooltip-bg) 32%,transparent),inset 0 1px 0 color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 20%,transparent);transition:border-color 160ms cubic-bezier(.22,1,.36,1),background-color 160ms cubic-bezier(.22,1,.36,1),transform 160ms cubic-bezier(.22,1,.36,1)}
.gp5-seat-dock-summary:hover,.gp5-seat-dock-summary[aria-expanded="true"]{border-color:var(--dsw-alias-border-l4);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,var(--dsw-alias-bg-layer-2));transform:translateY(-1px)}
.gp5-seat-dock-summary:active{transform:translateY(0) scale(.99)}
.gp5-seat-dock-summary-mark{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:10px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-2))}
.gp5-seat-dock-summary-copy{min-width:0;display:flex;flex-direction:column;gap:2px}
.gp5-seat-dock-summary-copy b{font-size:11.5px;font-weight:680;line-height:1.25}
.gp5-seat-dock-summary-copy small{overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-summary-action{margin-left:4px;color:var(--dsw-alias-brand-primary);font-size:10px;font-weight:660;white-space:nowrap}
.gp5-seat-dock-summary:focus-visible,.gp5-seat-dock-seat:focus-visible,.gp5-seat-dock-paths button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.gp5-seat-dock-panel{flex:1 0 100%;display:flex;flex-direction:column;gap:13px;padding:15px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 18px 42px -30px color-mix(in srgb,var(--dsw-alias-tooltip-bg) 32%,transparent),inset 0 1px 0 color-mix(in srgb,var(--dsw-alias-label-primary-inverted) 20%,transparent);animation:gp5-dock-settings-in 180ms cubic-bezier(.22,1,.36,1) both}
.gp5-seat-dock-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(260px,.9fr);gap:16px;align-items:start}
.gp5-seat-dock-group{min-width:0;display:flex;flex-direction:column;gap:8px}
.gp5-seat-dock-label{color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:650;letter-spacing:.035em}
.gp5-seat-dock-seats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gp5-seat-dock-seat{min-width:0;display:flex;align-items:center;gap:7px;min-height:46px;padding:5px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);text-align:left;transition:border-color 160ms cubic-bezier(.22,1,.36,1),background-color 160ms cubic-bezier(.22,1,.36,1),opacity 160ms cubic-bezier(.22,1,.36,1)}
.gp5-seat-dock-seat:hover:not(:disabled){border-color:var(--dsw-alias-border-l4);color:var(--dsw-alias-label-primary)}
.gp5-seat-dock-seat.is-on{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 46%,var(--dsw-alias-border-l2));color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1))}
.gp5-seat-dock-seat.is-off{opacity:.42}
.gp5-seat-dock-mark{display:grid;place-items:center;width:22px;height:22px;flex:none;border-radius:7px;color:var(--dsw-alias-label-primary-inverted);background:var(--dsw-seat-hue,var(--dsw-alias-brand-primary));font-size:8.5px;font-weight:700}
.gp5-seat-dock-seat>span:last-child{min-width:0;display:flex;flex-direction:column;gap:1px}
.gp5-seat-dock-seat b,.gp5-seat-dock-seat small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-seat b{font-size:10px;font-weight:680}
.gp5-seat-dock-seat small{color:var(--dsw-alias-label-tertiary);font-size:8px}
.gp5-seat-dock-paths{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.gp5-seat-dock-paths button{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:1px;min-height:38px;padding:5px 7px;border:1px solid transparent;border-radius:8px;color:var(--dsw-alias-label-secondary);background:transparent;text-align:left}
.gp5-seat-dock-paths button:hover{color:var(--dsw-alias-label-primary)}
.gp5-seat-dock-paths button.is-selected{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,var(--dsw-alias-border-l2));color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.gp5-seat-dock-paths b{font-size:9.5px;font-weight:680;white-space:nowrap}
.gp5-seat-dock-paths small{overflow:hidden;max-width:100%;color:var(--dsw-alias-label-tertiary);font-size:7.5px;text-overflow:ellipsis;white-space:nowrap}
.gp5-seat-dock-fixed{display:flex;align-items:center;gap:9px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:9.5px;line-height:1.55}
.gp5-seat-dock-chair{display:inline-flex;align-items:center;min-height:25px;flex:none;padding:0 8px;border-radius:7px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);font-size:9px;font-weight:680;white-space:nowrap}
.gp5-seat-dock-error{flex:1 0 100%;padding:6px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l2));border-radius:10px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-1);font-size:10px;line-height:1.5;text-align:center}
@keyframes gp5-dock-settings-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
@media (max-width:720px){.gp5-seat-dock-row{grid-template-columns:minmax(0,1fr)}.gp5-seat-dock-fixed{align-items:flex-start;flex-direction:column}}
@media (max-width:560px){.gp5-seat-dock-summary{min-width:0;width:100%}.gp5-seat-dock-summary-action{margin-left:auto}.gp5-seat-dock-panel{padding:14px 11px}}
@media (prefers-reduced-motion:reduce){.gp5-seat-dock-panel{animation:none}.gp5-seat-dock-summary,.gp5-seat-dock-seat{transition:none}}
`;
function PantheonComposerDock(props) {
  const sessionId = String(props.sessionId || "");
  const preset = props.useSessions?.((state) => String(state?.byId?.[sessionId]?.projectionValues?.agentPreset || "")) || "";
  const cwd = props.useSessions?.((state) => String(state?.byId?.[sessionId]?.cwd || "")) || "";
  const draft = String(props.useInput?.((state) => state?.draft || "") || "");
  const workspaceItems = props.useWorkspaces?.((state) => Array.isArray(state?.items) ? state.items : []) || [];
  const [seats, setSeats] = (0, import_react.useState)([]);
  const [roster, setRoster] = (0, import_react.useState)(["gaea", "codex", "grok", "zcode"]);
  const [path, setPath] = (0, import_react.useState)("independent");
  const [setupOpen, setSetupOpen] = (0, import_react.useState)(false);
  const [bound, setBound] = (0, import_react.useState)(false);
  const [checking, setChecking] = (0, import_react.useState)(true);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)("");
  const submitRef = (0, import_react.useRef)(() => {
  });
  const draftRef = (0, import_react.useRef)(draft);
  draftRef.current = draft;
  (0, import_react.useEffect)(() => {
    if (preset !== "pantheon" || !sessionId) return;
    let cancelled = false;
    setChecking(true);
    setError("");
    void (async () => {
      try {
        await api("room", { rootSessionId: sessionId });
        if (cancelled) return;
        pantheonRoomIds.add(sessionId);
        syncPantheonTab(true);
        setBound(true);
      } catch {
        try {
          const inv = await api("inventory");
          if (cancelled) return;
          setSeats(inv.seats || []);
          const next = (inv.seats || []).filter((s) => s.available).map((s) => s.id);
          if (next.length) {
            setRoster(next);
          }
        } catch (e) {
          if (!cancelled) setError(String(e.message || e));
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preset, sessionId]);
  const seatMap = new Map(seats.map((s) => [s.id, s]));
  const displayIds = seats.length ? seats.map((s) => s.id) : ["gaea", "codex", "grok", "zcode"];
  const seatLabel = (id) => seatMap.get(id)?.name || ({ gaea: "Gaea", codex: "Codex", grok: "Grok", zcode: "ZCode" }[id] || id);
  const toggleSeat = (id) => {
    setRoster((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return next;
    });
  };
  const normalizedPath = (value) => String(value || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const workspace = workspaceItems.find((w) => {
    const root = normalizedPath(w.path);
    const current = normalizedPath(cwd);
    return root && current && (current === root || current.startsWith(root + "/"));
  });
  const submit = async () => {
    const text = draft.trim();
    if (!text) {
      setError("\u5148\u5728\u8F93\u5165\u6846\u5199\u4E0B\u8BAE\u9898\uFF0C\u518D\u5F00\u59CB\u8BAE\u4E8B");
      return;
    }
    if (!roster.length) {
      setError("\u81F3\u5C11\u4FDD\u7559\u4E00\u4E2A\u53C2\u4E0E\u5E2D\u4F4D");
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    const firstLine = text.split(/\r?\n/).map((x) => x.trim()).find(Boolean) || "\u672A\u547D\u540D\u8BAE\u9898";
    try {
      const started = await api("start", {
        title: [...firstLine].slice(0, 120).join(""),
        context: text,
        seats: roster,
        path,
        mode: "roundtable",
        workspaceId: workspace?.workspaceId || "",
        workspaceTitle: workspace?.title || "",
        rootSessionId: sessionId
      });
      pantheonRoomIds.add(sessionId);
      armPantheonTopologyWatch(sessionId);
      publishPantheonRoom(started?.session);
      props.inputActions?.setDraft?.("");
      syncPantheonTab(true);
      setBound(true);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  };
  submitRef.current = () => {
    if (!busy) void submit();
  };
  (0, import_react.useEffect)(() => {
    if (preset !== "pantheon" || !sessionId || bound || checking) return;
    const body = [...document.querySelectorAll("[data-conversation-session]")].find((element) => element.getAttribute("data-conversation-session") === sessionId);
    const card = body?.querySelector("[data-composer-card]");
    if (!card) return;
    const interceptClick = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest("button[aria-busy]");
      if (!button || button.disabled || !card.contains(button) || !draftRef.current.trim()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      submitRef.current();
    };
    const interceptEnter = (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      const target = event.target;
      if (!(target instanceof Element) || !target.closest("[data-composer-input]") || !draftRef.current.trim()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      submitRef.current();
    };
    card.addEventListener("click", interceptClick, true);
    card.addEventListener("keydown", interceptEnter, true);
    return () => {
      card.removeEventListener("click", interceptClick, true);
      card.removeEventListener("keydown", interceptEnter, true);
    };
  }, [preset, sessionId, bound, checking]);
  if (preset !== "pantheon" || !sessionId || bound || checking) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: PANTHEON_DOCK_STYLE }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gp5-seat-dock" + (setupOpen ? " is-open" : ""), "data-testid": "gp5-seat-dock", "aria-label": "\u4F17\u795E\u6BBF\u8BAE\u4E8B\u8BBE\u7F6E", "aria-busy": busy, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          type: "button",
          className: "gp5-seat-dock-summary",
          "aria-expanded": setupOpen,
          "aria-controls": "gp5-seat-dock-settings",
          onClick: () => setSetupOpen((open) => !open),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-summary-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5NetworkIcon, {}) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gp5-seat-dock-summary-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: busy ? "\u6B63\u5728\u5F00\u573A\u2026" : "\u4F17\u795E\u5706\u684C" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                roster.length,
                " \u5E2D \xB7 ",
                pantheonPathLabel(path),
                " \xB7 \u72EC\u7ACB\u4E3B\u5E2D"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-summary-action", children: setupOpen ? "\u6536\u8D77\u8BBE\u7F6E" : "\u8BAE\u4E8B\u8BBE\u7F6E" })
          ]
        }
      ),
      setupOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-seat-dock-panel", id: "gp5-seat-dock-settings", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-seat-dock-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-seat-dock-group", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-label", children: "\u53C2\u4F1A\u5E2D\u4F4D" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-seat-dock-seats", role: "group", "aria-label": "\u53C2\u4E0E\u5E2D\u4F4D", children: displayIds.map((id) => {
              const row = seatMap.get(id);
              const available = row?.available !== false;
              const on = roster.includes(id);
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: "gp5-seat-dock-seat" + (on ? " is-on" : "") + (available ? "" : " is-off"), "aria-pressed": on, disabled: !available, title: row?.reason || row?.model || seatLabel(id), onClick: () => toggleSeat(id), children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-mark", style: { "--dsw-seat-hue": SEAT_HUE[id] || "var(--dsw-alias-brand-primary)" }, children: monogramOf(id) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: seatLabel(id) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: available ? row?.model || "\u5DF2\u5C31\u4F4D" : "\u5F53\u524D\u79BB\u7EBF" })
                ] })
              ] }, id);
            }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-seat-dock-group gp5-seat-dock-path-group", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-label", children: "\u8BA8\u8BBA\u8DEF\u5F84" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-seat-dock-paths", role: "group", "aria-label": "\u4F17\u795E\u6BBF\u8BAE\u4E8B\u8DEF\u5F84", children: PANTHEON_PATH_OPTIONS.map((option) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", className: path === option.value ? "is-selected" : "", "aria-pressed": path === option.value, onClick: () => setPath(option.value), children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("b", { children: option.label }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: option.note })
            ] }, option.value)) })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-seat-dock-fixed", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-chair", children: "\u72EC\u7ACB\u4E3B\u5E2D \xB7 \u4E3B\u5BF9\u8BDD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7531 Gaea \u7684 DeepSeek \u4E3B\u5E2D\u8D1F\u8D23\u70B9\u540D\u3001\u5C0F\u7ED3\u4E0E\u6536\u53E3\uFF0C\u4E0D\u5360\u7528\u53C2\u4F1A\u5E2D\u4F4D\u3002\u4E0D\u9650\u8F6E\u6B21\u3002" })
        ] })
      ] }) : null,
      error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gp5-seat-dock-error", role: "alert", children: error }) : null
    ] })
  ] });
}
function PantheonHeroSeatPortal(props) {
  const sessionId = String(props.sessionId || "");
  const preset = props.useSessions?.((state) => String(state?.byId?.[sessionId]?.projectionValues?.agentPreset || "")) || "";
  const [host, setHost] = (0, import_react.useState)(null);
  (0, import_react.useEffect)(() => {
    if (preset !== "pantheon" || !sessionId) {
      setHost(null);
      return;
    }
    let mounted = true;
    let node = null;
    let observer = null;
    const attach = () => {
      if (!mounted) return false;
      const body = [...document.querySelectorAll("[data-conversation-session]")].find((el) => el.getAttribute("data-conversation-session") === sessionId);
      const dock = body?.querySelector("[data-composer-dock]");
      if (!dock) return false;
      node = document.createElement("div");
      node.setAttribute("data-gp5-seat-dock-host", "");
      dock.appendChild(node);
      setHost(node);
      return true;
    };
    if (!attach()) {
      observer = new MutationObserver(() => {
        if (attach()) {
          observer?.disconnect();
          observer = null;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      mounted = false;
      observer?.disconnect();
      node?.remove();
      setHost(null);
    };
  }, [preset, sessionId]);
  if (!host || preset !== "pantheon") return null;
  return (0, import_react_dom.createPortal)(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PantheonComposerDock, { ...props }), host);
}
async function openPantheonRoot(rootSessionId) {
  pantheonRoomIds.add(rootSessionId);
  syncPantheonTab(true);
  const ctx = gateCtx;
  const workspace = ctx?.get?.("uiWorkspace");
  const layout = ctx?.get?.("layout");
  workspace?.openSession?.(rootSessionId);
  layout?.selectPanel?.(null);
  await waitForUi(80);
}
function openPantheonLauncher() {
  const ctx = gateCtx;
  const layout = ctx?.get?.("layout");
  layout?.selectPanel?.(PANEL_ID);
}
async function openPantheonSeatConversation(room) {
  pantheonTopologyOpened.add(room.rootSessionId);
  await openPantheonRoot(room.rootSessionId);
  const ctx = gateCtx;
  const sidebar = ctx?.get?.("sidebarRight");
  for (let i = 0; i < 30; i += 1) {
    if (sidebar?.mounted?.getSnapshot?.() === room.rootSessionId) break;
    await waitForUi(60);
  }
  if (!sidebar?.openResource) throw new Error("DSH \u5B98\u65B9\u53F3\u4FA7\u8FB9\u680F\u670D\u52A1\u4E0D\u53EF\u7528");
  if (sidebar.mounted?.getSnapshot?.() !== room.rootSessionId) throw new Error("\u5B98\u65B9\u53F3\u4FA7\u8FB9\u680F\u5C1A\u672A\u6302\u5230\u5F53\u524D\u4E3B\u5E2D\u4F1A\u8BDD");
  sidebar.openResource(
    subagentChatAddress(room.rootSessionId, room.childSessionId, room.mode || "continuable"),
    { kind: "subagentchat", preferNewPane: true }
  );
}
async function openPantheonIssueRoom(issueId) {
  const room = await api("prepareRoom", { id: issueId });
  await openPantheonRoot(room.rootSessionId);
  return room;
}
function PantheonV5Panel({ sessionId: roomRootId } = {}) {
  (0, import_react.useEffect)(() => {
    if (!roomRootId) return;
    const ctx = gateCtx;
    const sidebar = ctx?.get?.("sidebarRight");
    try {
      if (sidebar?.isExpanded?.() && typeof sidebar.toggleExpanded === "function") sidebar.toggleExpanded();
    } catch (cause) {
      console.warn("[gaea-pantheon] \u6298\u53E0\u53F3\u4FA7\u680F\u5931\u8D25\uFF1A" + String(cause?.message || cause));
    }
  }, [roomRootId]);
  const [sessions, setSessions] = (0, import_react.useState)([]);
  const [seats, setSeats] = (0, import_react.useState)([]);
  const [selected, setSelected] = (0, import_react.useState)("");
  const [detail, setDetail] = (0, import_react.useState)(null);
  const [reply, setReply] = (0, import_react.useState)(null);
  const [view, setView] = (0, import_react.useState)("home");
  const [agentSeat, setAgentSeat] = (0, import_react.useState)("");
  const [phase, setPhase] = (0, import_react.useState)("loading");
  const [error, setError] = (0, import_react.useState)("");
  const [refreshKey, setRefreshKey] = (0, import_react.useState)(0);
  const [workspaces, setWorkspaces] = (0, import_react.useState)(readPantheonWorkspaces());
  const selectedRef = (0, import_react.useRef)("");
  const workspaceSyncedRef = (0, import_react.useRef)(false);
  selectedRef.current = selected;
  const refresh = (0, import_react.useCallback)(() => setRefreshKey((k) => k + 1), []);
  (0, import_react.useEffect)(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const inv = await api("inventory");
        if (cancelled) return;
        setSessions(inv.sessions);
        setSeats(inv.seats);
        setPhase("ready");
        setError("");
        setWorkspaces(readPantheonWorkspaces());
        if (!workspaceSyncedRef.current) {
          workspaceSyncedRef.current = true;
          assignPantheonWorkspaces(inv.sessions.map((s) => s.workspaceId || ""));
          setWorkspaces(readPantheonWorkspaces());
          void api("syncWorkspaceRooms").catch(() => {
          });
        }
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
              selectedRef.current = "";
              setSelected("");
              setDetail(null);
              setView("home");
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
  (0, import_react.useEffect)(() => {
    if (!roomRootId) return;
    let cancelled = false;
    void (async () => {
      try {
        const room = await api("room", { rootSessionId: roomRootId });
        if (cancelled) return;
        selectedRef.current = room.session.id;
        setSelected(room.session.id);
        setDetail(room.session);
        setReply(room);
        setView("issue");
        setPhase("ready");
        setError("");
      } catch (e) {
        if (!cancelled) setError(String(e.message || e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomRootId]);
  const liveActive = sessions.some((s) => s.status === "running" || s.status === "waiting_input");
  (0, import_react.useEffect)(() => {
    if (!liveActive) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setRefreshKey((k) => k + 1);
    }, 1500);
    return () => clearInterval(timer);
  }, [liveActive]);
  const open = (0, import_react.useCallback)((id) => {
    if (roomRootId && selectedRef.current !== id) {
      void openPantheonIssueRoom(id).catch((e) => setError(String(e.message || e)));
      return;
    }
    selectedRef.current = id;
    setSelected(id);
    setDetail(null);
    setReply(null);
    setAgentSeat("");
    setView("issue");
    setRefreshKey((k) => k + 1);
  }, [roomRootId]);
  const back = () => {
    selectedRef.current = "";
    setSelected("");
    setDetail(null);
    setReply(null);
    setAgentSeat("");
    setView("home");
  };
  const startFromLobby = async (input) => {
    const freshWorkspaces = readPantheonWorkspaces();
    const workspace = freshWorkspaces.find((row) => row.workspaceId === input.workspaceId) || freshWorkspaces.find((row) => row.assigned) || freshWorkspaces[0];
    if (!workspace) throw new Error("\u8FD8\u6CA1\u6709\u53EF\u7528\u7684\u5DE5\u4F5C\u7A7A\u95F4\uFF0C\u8BF7\u5148\u5728\u5DE6\u4FA7\u6DFB\u52A0\u4E00\u4E2A\u5DE5\u4F5C\u7A7A\u95F4");
    assignPantheonWorkspaces([workspace.workspaceId]);
    const ctx = gateCtx;
    const uiWorkspace = ctx?.get?.("uiWorkspace");
    if (typeof uiWorkspace?.createNamed !== "function") throw new Error("\u539F\u751F\u5DE5\u4F5C\u7A7A\u95F4\u6682\u65F6\u65E0\u6CD5\u521B\u5EFA\u4F1A\u8BDD");
    const rootSessionId = await uiWorkspace.createNamed({ workspaceId: workspace.workspaceId, agentPreset: "pantheon" });
    if (!rootSessionId) throw new Error("\u539F\u751F\u4F1A\u8BDD\u6CA1\u6709\u8FD4\u56DE\u6709\u6548\u7F16\u53F7");
    const firstLine = input.text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || "\u672A\u547D\u540D\u8BAE\u9898";
    const started = await api("start", {
      title: [...firstLine].slice(0, 120).join(""),
      context: input.text,
      seats: input.seats,
      path: input.path,
      mode: "roundtable",
      workspaceId: workspace.workspaceId,
      workspaceTitle: workspace.title || "",
      rootSessionId
    });
    pantheonRoomIds.add(rootSessionId);
    armPantheonTopologyWatch(rootSessionId);
    publishPantheonRoom(started?.session);
    syncPantheonTab(true);
    await openPantheonRoot(rootSessionId);
  };
  const goHome = () => {
    back();
    openPantheonLauncher();
  };
  const remove = async (row) => {
    const running = ACTIVE_STATUSES.includes(row.status);
    if (!window.confirm(running ? "\u300C" + row.title + "\u300D\u6B63\u5728\u8FD0\u884C\uFF0C\u5220\u9664\u4F1A\u7EC8\u6B62\u5E76\u6E05\u9664\u5168\u90E8\u4F1A\u8BDD\u4E0E\u5F52\u6863\uFF0C\u786E\u5B9A\uFF1F" : "\u5220\u9664\u300C" + row.title + "\u300D\u53CA\u5176\u5168\u90E8\u4F1A\u8BDD\u5F52\u6863\uFF1F")) return;
    try {
      await api("remove", { id: row.id });
      if (selectedRef.current === row.id) back();
      refresh();
    } catch (e) {
      setError(String(e.message || e));
    }
  };
  const openSeat = (0, import_react.useCallback)(async (seatId) => {
    const issueId = selectedRef.current;
    if (!issueId) return;
    if (roomRootId) pantheonTopologyOpened.add(roomRootId);
    setAgentSeat(seatId);
    setError("");
    try {
      const room = await api("prepareSeat", { id: issueId, seatId });
      await openPantheonSeatConversation(room);
    } catch (e) {
      setAgentSeat("");
      setError(String(e.message || e));
    }
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gp5-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: THEME_STYLE + V5_STYLE + V5_DESK_STYLE }),
    phase === "failed" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-shell", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-home", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-empty", "data-testid": "gp5-error", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u4F17\u795E\u6BBF\u6570\u636E\u9762\u4E0D\u53EF\u7528" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: error }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "gp5-btn is-primary", onClick: refresh, children: "\u91CD\u65B0\u8FDE\u63A5" })
    ] }) }) }) }) : phase === "loading" && view === "home" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-shell", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-home", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6B63\u5728\u8F7D\u5165\u4F17\u795E\u6BBF\u2026" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u8BFB\u53D6\u8BAE\u9898\u3001\u4F1A\u8BDD\u548C Agent \u72B6\u6001\u3002" })
    ] }) }) }) }) : view === "issue" && detail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5IssueCanvas, { session: detail, reply, seats, agentSeat, onAgentSeat: (id) => void openSeat(id), onBack: goHome, onRefresh: refresh }) : view === "issue" && selected ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-shell", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gp5-empty", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6B63\u5728\u8F7D\u5165\u8BAE\u9898\u2026" }) }) }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(V5Home, { sessions, seats, workspaces, onOpen: open, onStart: startFromLobby, onRemove: (row) => void remove(row), onRefresh: refresh })
  ] });
}
var disposeDbTab = null;
function syncPantheonTab(visible) {
  if (gateCtx === null) return;
  const ctx = gateCtx;
  if (visible && disposeDbTab === null && ctx?.slots) {
    disposeDbTab = ctx.slots.register(
      // dsh-context 的「编队」是 order 30；众神殿固定排在它右侧相邻位置。
      { name: "conversation.view", id: "pantheon-v5-room", order: 31, label: () => "\u4F17\u795E\u6BBF" },
      PantheonV5Panel
    );
  } else if (!visible && disposeDbTab !== null) {
    disposeDbTab();
    disposeDbTab = null;
  }
}
function PantheonTabGate({ sessionId }) {
  const [room, setRoom] = (0, import_react.useState)(() => sessionId !== void 0 && pantheonRoomIds.has(sessionId));
  (0, import_react.useEffect)(() => {
    let cancelled = false;
    if (sessionId === void 0) {
      setRoom(false);
      syncPantheonTab(false);
      return;
    }
    const cached = pantheonRoomIds.has(sessionId);
    setRoom(cached);
    if (cached) syncPantheonTab(true);
    else syncPantheonTab(false);
    let timer;
    const startTimer = () => {
      if (timer !== void 0) return;
      timer = window.setInterval(() => {
        if (document.visibilityState !== "hidden") void inspect();
      }, 700);
    };
    const stopTimer = () => {
      if (timer === void 0) return;
      window.clearInterval(timer);
      timer = void 0;
    };
    const accept = (session) => {
      if (cancelled) return;
      pantheonRoomIds.add(sessionId);
      setRoom(true);
      syncPantheonTab(true);
      startTimer();
      considerPantheonTopology(session);
    };
    const unsubscribe = subscribePantheonRoom(sessionId, accept);
    const inspect = async () => {
      try {
        const reply = await api("room", { rootSessionId: sessionId });
        accept(reply.session);
      } catch {
        if (cancelled) return;
        if (!pantheonRoomIds.has(sessionId)) {
          setRoom(false);
          syncPantheonTab(false);
        }
      }
    };
    if (cached) startTimer();
    void inspect();
    return () => {
      cancelled = true;
      unsubscribe();
      stopTimer();
    };
  }, [sessionId]);
  (0, import_react.useEffect)(() => {
    syncPantheonTab(room);
  }, [room]);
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
  c.slots.inject("main", () => c.slots.register({ name: "main", key: PANEL_ID }, PantheonV5Panel));
  c.slots.inject(
    "sidebar.panellist",
    () => c.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 43, label: "\u4F17\u795E\u6BBF" }, PanelIcon)
  );
  c.slots.inject(
    "conversation.composer.dock",
    () => c.slots.register({ name: "conversation.composer.dock", id: "pantheon-seat-dock", order: 20 }, PantheonComposerDock)
  );
  c.slots.inject(
    "conversation.hero.options",
    () => c.slots.register({ name: "conversation.hero.options", id: "pantheon-seat-dock-hero", order: 20 }, PantheonHeroSeatPortal)
  );
  gateCtx = ctx;
  void syncPantheonNativeWorkspaces();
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
