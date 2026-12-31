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
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/gaea-modelcenter/client/theme.ts
var CSS_TEXT = `
.gmc-root{
  --gmc-accent:var(--dsw-alias-state-business-primary);
  --gmc-accent-soft:color-mix(in srgb,var(--gmc-accent) 12%,transparent);
  --gmc-accent-wash:color-mix(in srgb,var(--gmc-accent) 6%,transparent);
  --gmc-ok:var(--dsw-alias-state-success-primary);
  --gmc-warn:var(--dsw-alias-state-warn-primary);
  --gmc-danger:var(--dsw-alias-state-error-primary);
  --gmc-paper:var(--dsw-alias-bg-base);
  --gmc-surface:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 84%,var(--gmc-paper));
  --gmc-surface-strong:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 94%,var(--gmc-paper));
  --gmc-surface-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--gmc-surface-strong));
  --gmc-surface-deep:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 68%,var(--gmc-paper));
  --gmc-line:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);
  --gmc-line-strong:color-mix(in srgb,var(--dsw-alias-label-primary) 17%,transparent);
  --gmc-muted:color-mix(in srgb,var(--dsw-alias-label-primary) 64%,var(--gmc-paper));
  --gmc-sheen:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);
  --gmc-ink:var(--dsw-alias-tooltip-bg);
  --gmc-ink-2:color-mix(in srgb,var(--gmc-ink) 90%,var(--gmc-accent));
  --gmc-on-ink:var(--dsw-alias-tooltip-label);
  --gmc-on-ink-muted:color-mix(in srgb,var(--gmc-on-ink) 70%,var(--gmc-ink));
  --gmc-accent-on-ink:color-mix(in srgb,var(--gmc-accent) 62%,var(--gmc-on-ink));
  --gmc-mono:"Cascadia Code","JetBrains Mono","SFMono-Regular",ui-monospace,monospace;
  --gmc-display:var(--dsw-font-family-brand,"Aptos Display","Segoe UI Variable Display","PingFang SC",sans-serif);
  --gmc-ease:cubic-bezier(.22,1,.36,1);
  position:relative;
  isolation:isolate;
  container-type:inline-size;
  container-name:gaea-modelcenter;
  width:100%;
  height:100%;
  overflow:hidden;
  box-sizing:border-box;
  color:var(--dsw-alias-label-primary);
  font-size:13px;
  line-height:1.5;
  background:
    radial-gradient(900px 360px at 8% -18%,color-mix(in srgb,var(--gmc-accent) 10%,transparent),transparent 68%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 95%,var(--gmc-surface-deep)),var(--gmc-paper));
}
.gmc-root *,.gmc-root *::before,.gmc-root *::after{box-sizing:border-box;}
.gmc-root button,.gmc-root input,.gmc-root select{font:inherit;}
.gmc-root :is(button,input,select,[tabindex]):focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;}
.gmc-shell{
  width:min(100%,1600px);
  height:100%;
  min-height:0;
  margin:0 auto;
  padding:18px 24px 22px;
  display:flex;
  flex-direction:column;
  gap:12px;
}
.gmc-topbar{
  flex:none;
  min-height:54px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:24px;
  padding:0 4px;
  animation:gmc-enter .42s var(--gmc-ease) both;
}
.gmc-identity{min-width:0;display:flex;align-items:center;gap:12px;}
.gmc-brand-mark{
  width:44px;
  height:44px;
  flex:none;
  display:grid;
  place-items:center;
  border-radius:14px;
  background:linear-gradient(145deg,var(--gmc-ink-2),var(--gmc-ink));
  color:var(--gmc-accent-on-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 15%,transparent),0 16px 32px -24px color-mix(in srgb,var(--gmc-ink) 76%,transparent);
}
.gmc-brand-mark svg{width:20px;height:20px;}
.gmc-kicker{
  display:block;
  color:var(--gmc-accent);
  font-size:10px;
  font-weight:650;
  letter-spacing:.12em;
}
.gmc-identity h1{
  margin:1px 0 0;
  font-family:var(--gmc-display);
  font-size:28px;
  font-weight:720;
  line-height:1.08;
  letter-spacing:-.045em;
}
.gmc-identity p{margin:3px 0 0;color:var(--gmc-muted);font-size:12px;line-height:1.45;}
.gmc-summary{
  flex:none;
  display:grid;
  grid-template-columns:repeat(3,minmax(112px,1fr));
  padding:6px 4px;
  border:1px solid var(--gmc-line);
  border-radius:16px;
  background:color-mix(in srgb,var(--gmc-surface-strong) 88%,transparent);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
}
.gmc-summary-item{min-width:0;padding:2px 17px;border-left:1px solid var(--gmc-line);}
.gmc-summary-item:first-child{padding-left:15px;border-left:0;}
.gmc-summary-item span{display:block;color:var(--gmc-muted);font-size:10px;font-weight:620;letter-spacing:.04em;}
.gmc-summary-item strong{
  display:block;
  margin-top:2px;
  font-family:var(--gmc-mono);
  font-size:23px;
  font-weight:650;
  line-height:1.1;
  letter-spacing:-.045em;
  font-variant-numeric:tabular-nums;
}
.gmc-summary-item:first-child strong{color:var(--gmc-accent);}
.gmc-summary-item strong small{color:var(--gmc-muted);font-size:12px;font-weight:520;letter-spacing:-.02em;}
.gmc-summary-item em{display:block;margin-top:2px;overflow:hidden;color:var(--gmc-muted);font-size:9.5px;font-style:normal;text-overflow:ellipsis;white-space:nowrap;}
.gmc-workbench{
  flex:1 1 auto;
  min-height:0;
  display:flex;
  flex-direction:column;
  overflow:hidden;
  border-radius:24px;
  background:var(--gmc-surface-strong);
  box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 34px 78px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);
  animation:gmc-enter .5s .04s var(--gmc-ease) both;
}
.gmc-commandbar{
  flex:none;
  min-height:62px;
  display:flex;
  align-items:center;
  gap:16px;
  padding:8px 12px;
  border-bottom:1px solid var(--gmc-line);
  background:linear-gradient(180deg,color-mix(in srgb,var(--gmc-surface-strong) 92%,var(--gmc-surface-soft)),var(--gmc-surface-strong));
}
.gmc-nav-list{min-width:0;display:flex;align-items:center;gap:4px;}
.gmc-nav-item{
  min-height:44px;
  min-width:0;
  display:grid;
  grid-template-columns:30px minmax(0,1fr) auto;
  align-items:center;
  gap:8px;
  padding:6px 12px 6px 7px;
  border:0;
  border-radius:12px;
  background:transparent;
  color:var(--dsw-alias-label-secondary);
  text-align:left;
  cursor:pointer;
  transition:background-color .22s var(--gmc-ease),color .22s var(--gmc-ease),transform .22s var(--gmc-ease);
}
.gmc-nav-item:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--gmc-accent) 6%,transparent);transform:translateY(-1px);}
.gmc-nav-item:active{transform:translateY(1px);}
.gmc-nav-item.is-active{background:var(--gmc-ink);color:var(--gmc-on-ink);box-shadow:0 12px 24px -20px color-mix(in srgb,var(--gmc-ink) 82%,transparent);}
.gmc-nav-icon{
  width:30px;
  height:30px;
  display:grid;
  place-items:center;
  border-radius:9px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);
  color:var(--gmc-muted);
  transition:background-color .22s var(--gmc-ease),color .22s var(--gmc-ease),transform .22s var(--gmc-ease);
}
.gmc-nav-item:hover .gmc-nav-icon{transform:translateY(-1px);}
.gmc-nav-item.is-active .gmc-nav-icon{background:color-mix(in srgb,var(--gmc-on-ink) 11%,transparent);color:var(--gmc-accent-on-ink);}
.gmc-nav-copy{min-width:0;display:block;}
.gmc-nav-copy strong{display:block;font-size:12.5px;font-weight:660;white-space:nowrap;}
.gmc-nav-detail{color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9.5px;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-on-ink-muted);}
.gmc-workspace-actions{flex:none;display:flex;align-items:center;gap:8px;margin-left:auto;}
.gmc-live{
  min-height:30px;
  display:inline-flex;
  align-items:center;
  gap:5px;
  padding:0 10px;
  border-radius:10px;
  background:var(--gmc-surface-soft);
  color:var(--gmc-muted);
  font-size:10.5px;
  font-weight:620;
  white-space:nowrap;
}
.gmc-live.is-error{color:var(--gmc-danger);background:color-mix(in srgb,var(--gmc-danger) 9%,transparent);}
.gmc-workspace{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:color-mix(in srgb,var(--gmc-paper) 42%,var(--gmc-surface-strong));}
.gmc-workspace-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:20px 22px 26px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-primary) 17%,transparent) transparent;}
.gmc-stack{min-width:0;display:flex;flex-direction:column;gap:16px;animation:gmc-content-in .3s var(--gmc-ease) both;}
.gmc-row{min-width:0;display:flex;}
.gmc-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.gmc-field{min-width:0;display:flex;flex-direction:column;gap:6px;font-size:11px;}
.gmc-field>.gmc-dim{margin:0;color:var(--gmc-muted);font-size:11px;font-weight:580;letter-spacing:.01em;}
.gmc-dim{color:var(--gmc-muted);font-size:12px;line-height:1.55;}
.gmc-danger{color:var(--gmc-danger);font-size:12px;}
.gmc-select{
  position:relative;
  z-index:1;
  width:100%;
  height:38px;
  min-width:0;
  padding:0 11px;
  border:1px solid var(--gmc-line-strong);
  border-radius:11px;
  background:var(--gmc-surface-strong);
  color:var(--dsw-alias-label-primary);
  font-size:12.5px;
  cursor:pointer;
  pointer-events:auto;
  touch-action:manipulation;
  transition:border-color .2s var(--gmc-ease),background-color .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-select:hover{border-color:color-mix(in srgb,var(--gmc-accent) 32%,var(--gmc-line-strong));}
.gmc-input{min-width:0;font-size:12.5px;border-radius:11px;}
.gmc-root :is(input,select,[role="combobox"]){min-width:0;}
.gmc-root button[class*="_button"]{
  min-height:34px;
  padding-inline:12px;
  border-radius:10px;
  font-size:12px;
  font-weight:630;
  transition:background-color .2s var(--gmc-ease),border-color .2s var(--gmc-ease),color .2s var(--gmc-ease),transform .2s var(--gmc-ease),opacity .2s var(--gmc-ease);
}
.gmc-root button[class*="_outline"]{border:1px solid var(--gmc-line-strong);background:var(--gmc-surface-strong);color:var(--dsw-alias-label-primary);}
.gmc-root button[class*="_outline"]:hover:not(:disabled){border-color:color-mix(in srgb,var(--gmc-accent) 34%,var(--gmc-line-strong));background:color-mix(in srgb,var(--gmc-accent) 6%,var(--gmc-surface-strong));}
.gmc-root button[class*="_primary"]{border-color:transparent;background:var(--gmc-ink);color:var(--gmc-on-ink);}
.gmc-root button[class*="_primary"]:hover:not(:disabled){background:var(--gmc-ink-2);}
.gmc-root button:disabled{opacity:.43;cursor:not-allowed;}
.gmc-root button:active:not(:disabled){transform:translateY(1px);}
.gmc-root [class*="_tag"]{padding:3px 7px;font-size:10px;font-weight:620;line-height:1.25;letter-spacing:.01em;}
.gmc-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;}
.gmc-feedback{
  padding:9px 12px;
  border-left:3px solid var(--gmc-accent);
  border-radius:0 10px 10px 0;
  background:var(--gmc-accent-wash);
  color:var(--dsw-alias-label-secondary);
  font-size:11.5px;
  line-height:1.5;
}

/* Secondary navigation lives inside each workspace, never above the primary tabs. */
.gmc-subnav-row{min-width:0;display:flex;align-items:center;justify-content:space-between;gap:14px;}
.gmc-subnav{
  min-width:0;
  display:inline-flex;
  align-items:center;
  gap:3px;
  padding:4px;
  border:1px solid var(--gmc-line);
  border-radius:14px;
  background:var(--gmc-surface-soft);
}
.gmc-subnav button{
  min-height:38px;
  display:flex;
  align-items:center;
  gap:8px;
  padding:0 13px;
  border:0;
  border-radius:10px;
  background:transparent;
  color:var(--gmc-muted);
  cursor:pointer;
  white-space:nowrap;
  transition:background-color .2s var(--gmc-ease),color .2s var(--gmc-ease),transform .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-subnav button:hover{color:var(--dsw-alias-label-primary);transform:translateY(-1px);}
.gmc-subnav button.is-active{
  background:var(--gmc-surface-strong);
  color:var(--dsw-alias-label-primary);
  box-shadow:inset 0 -2px 0 var(--gmc-accent),0 8px 18px -16px color-mix(in srgb,var(--dsw-alias-label-primary) 46%,transparent);
}
.gmc-subnav button span{font-size:12px;font-weight:660;}
.gmc-subnav button small{font-family:var(--gmc-mono);font-size:9.5px;font-weight:520;font-variant-numeric:tabular-nums;}
.gmc-subnav-hint{min-width:0;overflow:hidden;color:var(--gmc-muted);font-size:11px;text-overflow:ellipsis;white-space:nowrap;}

/* Preset route editor: a master list on the left and one calm editing surface. */
.gmc-default-route{
  display:grid;
  grid-template-columns:36px minmax(0,1fr) auto;
  align-items:center;
  gap:12px;
  padding:12px 14px;
  border:1px solid var(--gmc-line);
  border-radius:16px;
  background:var(--gmc-surface-soft);
}
.gmc-default-route-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:11px;background:var(--gmc-accent-wash);color:var(--gmc-accent);}
.gmc-default-route-copy{min-width:0;}
.gmc-default-route-title{font-size:12.5px;font-weight:680;letter-spacing:-.01em;}
.gmc-default-route-copy>.gmc-dim{margin-top:2px;font-size:10.5px;}
.gmc-default-route-value{max-width:none;}
.gmc-default-route-value [class*="_tag"]{display:block;max-width:460px;overflow:hidden;padding:6px 10px;border-radius:9px;font-family:var(--gmc-mono);text-overflow:ellipsis;white-space:nowrap;}
.gmc-inline-alert{margin-top:7px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-inline-alert.is-danger{padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--gmc-danger) 8%,transparent);color:var(--gmc-danger);}
.gmc-binding-desk{min-width:0;display:grid;grid-template-columns:minmax(220px,264px) minmax(0,1fr);gap:14px;align-items:start;}
.gmc-board-rail{position:sticky;top:0;min-width:0;overflow:hidden;border:1px solid var(--gmc-line);border-radius:16px;background:var(--gmc-surface-soft);}
.gmc-board-rail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px 9px;border-bottom:1px solid var(--gmc-line);}
.gmc-board-rail-head span{display:block;color:var(--gmc-muted);font-size:9px;font-weight:650;letter-spacing:.09em;}
.gmc-board-rail-head strong{display:block;margin-top:2px;font-size:12px;font-weight:680;}
.gmc-board-list{display:grid;gap:3px;max-height:min(60vh,620px);overflow-y:auto;padding:6px;scrollbar-width:thin;}
.gmc-board-item{
  width:100%;
  min-width:0;
  display:grid;
  grid-template-columns:29px minmax(0,1fr) 9px;
  align-items:center;
  gap:8px;
  padding:8px;
  border:1px solid transparent;
  border-radius:10px;
  background:transparent;
  color:var(--dsw-alias-label-primary);
  text-align:left;
  cursor:pointer;
  transition:background-color .2s var(--gmc-ease),border-color .2s var(--gmc-ease),transform .2s var(--gmc-ease);
}
.gmc-board-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-surface-strong));transform:translateX(1px);}
.gmc-board-item.is-active{border-color:color-mix(in srgb,var(--gmc-accent) 28%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-board-glyph{width:29px;height:29px;display:grid;place-items:center;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--gmc-muted);font-size:11px;font-weight:700;box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-board-item.is-active .gmc-board-glyph{background:var(--gmc-accent-soft);color:var(--gmc-accent);}
.gmc-board-item-copy{min-width:0;display:block;}
.gmc-board-item-copy strong,.gmc-board-item-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-board-item-copy strong{font-size:11.5px;font-weight:660;}
.gmc-board-item-copy small{margin-top:2px;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9.2px;}
.gmc-board-flag{width:7px;height:7px;border-radius:50%;background:var(--gmc-line-strong);}
.gmc-board-flag.is-bound{background:var(--gmc-accent);box-shadow:0 0 0 3px var(--gmc-accent-wash);}
.gmc-board-flag.is-dirty{background:var(--gmc-warn);}
.gmc-board-flag.is-invalid{background:var(--gmc-danger);box-shadow:0 0 0 3px color-mix(in srgb,var(--gmc-danger) 11%,transparent);}
.gmc-binding-editor{min-width:0;}
.gmc-binding-card.is-editor{
  display:block;
  padding:20px;
  border:1px solid var(--gmc-line);
  border-radius:18px;
  background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen),0 24px 46px -44px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);
}
.gmc-binding-card.is-editor.is-dirty{border-color:color-mix(in srgb,var(--gmc-warn) 34%,var(--gmc-line));}
.gmc-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.gmc-binding-id{min-width:0;display:flex;align-items:flex-start;gap:11px;}
.gmc-editor-head .gmc-board-glyph{width:38px;height:38px;border-radius:11px;font-size:14px;background:var(--gmc-accent-soft);color:var(--gmc-accent);}
.gmc-binding-ident{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px;}
.gmc-binding-name strong{font-size:17px;font-weight:700;line-height:1.2;letter-spacing:-.02em;}
.gmc-editor-head .gmc-dim{font-size:10.5px;}
.gmc-editor-actions,.gmc-card-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:7px;}
.gmc-editor-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:15px;padding:9px 11px;border:1px solid var(--gmc-line);border-radius:11px;background:var(--gmc-surface-soft);}
.gmc-editor-status>span:first-child{color:var(--gmc-muted);font-size:9.5px;font-weight:650;letter-spacing:.05em;}
.gmc-binding-controls{display:grid!important;grid-template-columns:minmax(0,1.05fr) minmax(0,1.35fr) minmax(94px,.62fr)!important;}
.gmc-binding-card .gmc-binding-controls{margin-top:15px;padding:0;gap:10px!important;}
.gmc-binding-warning{display:block;margin-top:9px;color:var(--gmc-warn);font-size:10.5px;}
.gmc-binding-feedback{margin-top:9px;color:var(--gmc-muted);font-size:11.5px;line-height:1.5;}
.gmc-binding-feedback.is-danger{color:var(--gmc-danger);}
.gmc-savebar{
  position:sticky;
  bottom:-26px;
  z-index:8;
  display:flex;
  align-items:center;
  gap:12px;
  padding:12px 14px;
  border:1px solid var(--gmc-line);
  border-radius:15px;
  background:color-mix(in srgb,var(--gmc-surface-strong) 94%,transparent);
  -webkit-backdrop-filter:blur(12px);
  backdrop-filter:blur(12px);
  box-shadow:0 18px 42px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 52%,transparent);
}
.gmc-savebar>div{min-width:0;margin-right:auto;}
.gmc-savebar strong{display:block;font-size:12px;font-weight:680;}
.gmc-savebar .gmc-dim{margin-top:2px;font-size:10.5px;}
.gmc-save-message{max-width:46ch;color:var(--gmc-muted);font-size:10.5px;line-height:1.45;}

/* Capability routes and model inventory are separate workspaces. */
.gmc-models-page{gap:13px;}
.gmc-capability-board,.gmc-catalog-panel{min-width:0;padding:18px;border:1px solid var(--gmc-line);border-radius:20px;background:var(--gmc-surface-soft);}
.gmc-panel-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:14px;}
.gmc-panel-head h3{margin:0;font-family:var(--gmc-display);font-size:20px;font-weight:710;line-height:1.2;letter-spacing:-.03em;}
.gmc-panel-head p{margin:4px 0 0;max-width:68ch;color:var(--gmc-muted);font-size:11.5px;line-height:1.55;}
.gmc-panel-side{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;}
.gmc-capability-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.gmc-capability-card{
  min-width:0;
  padding:12px 13px;
  border:1px solid transparent;
  border-radius:13px;
  background:var(--gmc-surface-strong);
  transition:border-color .2s var(--gmc-ease),background-color .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-capability-card:hover{border-color:var(--gmc-line-strong);}
.gmc-capability-card.is-bound{box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-card.is-unbound{background:color-mix(in srgb,var(--gmc-surface-strong) 72%,transparent);}
.gmc-capability-card.is-editing{grid-column:1/-1;border-color:color-mix(in srgb,var(--gmc-accent) 34%,var(--gmc-line));background:var(--gmc-surface-strong);box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-capability-card:last-child:nth-child(odd){grid-column:1/-1;}
.gmc-capability-main{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;gap:10px;}
.gmc-capability-icon,.gmc-engine-icon{width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--gmc-accent-wash);color:var(--gmc-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 15%,transparent);}
.gmc-capability-copy{min-width:0;}
.gmc-capability-title{min-width:0;display:flex;align-items:baseline;gap:7px;}
.gmc-capability-title strong{font-size:12.5px;font-weight:680;white-space:nowrap;}
.gmc-capability-title span{overflow:hidden;color:var(--gmc-muted);font-size:10px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value{min-width:0;display:flex;align-items:center;gap:6px;margin-top:5px;overflow:hidden;font-size:10px;}
.gmc-route-value span{flex:none;color:var(--gmc-accent);font-family:var(--gmc-mono);font-weight:650;}
.gmc-route-value strong{min-width:0;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-weight:520;text-overflow:ellipsis;white-space:nowrap;}
.gmc-route-value.is-empty span{color:var(--gmc-muted);}
.gmc-capability-editor{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);gap:11px;margin-top:13px;padding-top:13px;border-top:1px solid var(--gmc-line);}
.gmc-catalog-toolbar{display:grid;grid-template-columns:minmax(220px,1fr) auto;gap:9px 14px;margin-bottom:14px;padding:11px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-strong);}
.gmc-catalog-search{min-width:0;display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid var(--gmc-line);border-radius:10px;background:var(--gmc-surface-soft);color:var(--gmc-muted);}
.gmc-catalog-search>svg{flex:none;}
.gmc-catalog-search input{flex:1;min-width:0;height:34px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font-size:11.5px;outline:0;}
.gmc-catalog-search button{width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--gmc-muted);cursor:pointer;}
.gmc-filter-row{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:wrap;}
.gmc-filter-row:last-child{grid-column:2;}
.gmc-filter-row>span{padding-right:4px;color:var(--gmc-muted);font-size:9.5px;font-weight:660;letter-spacing:.04em;}
.gmc-filter-row button{
  min-height:28px;
  padding:0 9px;
  border:1px solid transparent;
  border-radius:8px;
  background:var(--gmc-surface-soft);
  color:var(--gmc-muted);
  font-size:10px;
  font-weight:620;
  line-height:1;
  white-space:nowrap;
  cursor:pointer;
  transition:color .2s var(--gmc-ease),background-color .2s var(--gmc-ease),border-color .2s var(--gmc-ease),transform .2s var(--gmc-ease);
}
.gmc-filter-row button:hover{color:var(--dsw-alias-label-primary);border-color:var(--gmc-line-strong);transform:translateY(-1px);}
.gmc-filter-row button.is-active{color:var(--gmc-accent);border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));background:var(--gmc-accent-wash);}
.gmc-model-groups{display:grid;gap:14px;}
.gmc-model-group{overflow:hidden;border-bottom:1px solid var(--gmc-line);padding-bottom:13px;}
.gmc-model-group:last-child{border-bottom:0;padding-bottom:0;}
.gmc-model-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:1px 1px 10px;}
.gmc-model-engine{min-width:0;display:flex;align-items:center;gap:9px;}
.gmc-model-engine>div{min-width:0;display:flex;flex-direction:column;gap:5px;}
.gmc-model-engine-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-model-engine-title strong{font-size:12px;font-weight:680;}
.gmc-count{flex:none;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;font-variant-numeric:tabular-nums;}
.gmc-model-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px;}
.gmc-model-card{
  min-width:0;
  min-height:58px;
  display:flex;
  flex-direction:column;
  padding:9px 10px;
  border:1px solid transparent;
  border-radius:11px;
  background:var(--gmc-surface-strong);
  transition:border-color .2s var(--gmc-ease),background-color .2s var(--gmc-ease),transform .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-model-card:hover{border-color:var(--gmc-line-strong);transform:translateY(-1px);box-shadow:0 10px 22px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);}
.gmc-model-card.is-bound{border-color:color-mix(in srgb,var(--gmc-accent) 26%,var(--gmc-line));box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-model-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
.gmc-model-card-head strong{min-width:0;overflow:hidden;font-family:var(--gmc-mono);font-size:10.5px;font-weight:650;line-height:1.45;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-label{margin-top:3px;overflow:hidden;color:var(--gmc-muted);font-size:9.8px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-model-card-foot{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:auto;padding-top:7px;}
.gmc-model-bound{padding:3px 6px;border-radius:6px;background:var(--gmc-accent-soft);color:var(--gmc-accent);font-size:9.5px;font-weight:620;}
.gmc-empty-state{display:flex;align-items:center;justify-content:center;gap:13px;padding:30px;border:1px dashed var(--gmc-line-strong);border-radius:16px;color:var(--gmc-muted);text-align:left;}
.gmc-empty-state>div{display:flex;flex-direction:column;gap:3px;}
.gmc-empty-state strong{color:var(--dsw-alias-label-primary);font-size:13px;}
.gmc-empty-state span{font-size:11px;}

/* Engine connections, local processes and custom endpoints are three views. */
.gmc-engine-stack{gap:13px;}
.gmc-engine-card{
  position:relative;
  min-width:0;
  display:flex;
  flex-direction:column;
  gap:10px;
  padding:16px;
  border:1px solid var(--gmc-line);
  border-radius:17px;
  background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .2s var(--gmc-ease),transform .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-engine-card.is-online{box-shadow:inset 3px 0 0 var(--gmc-ok),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-idle{box-shadow:inset 3px 0 0 var(--gmc-warn),inset 0 1px 0 var(--gmc-sheen);}
.gmc-engine-card.is-disabled{background:color-mix(in srgb,var(--gmc-surface-strong) 70%,transparent);opacity:.78;}
.gmc-engine-card:hover{border-color:var(--gmc-line-strong);transform:translateY(-1px);box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-engine-card.is-online:hover{box-shadow:inset 3px 0 0 var(--gmc-ok),0 18px 34px -32px color-mix(in srgb,var(--dsw-alias-label-primary) 36%,transparent);}
.gmc-engine-head{align-items:flex-start;gap:14px;}
.gmc-engine-title{min-width:0;display:flex;align-items:flex-start;gap:10px;}
.gmc-engine-title>div{min-width:0;}
.gmc-engine-title .gmc-card-title{display:block;font-size:13.5px;font-weight:680;line-height:1.3;letter-spacing:-.012em;}
.gmc-engine-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:6px;}
.gmc-engine-switch{display:flex;align-items:center;gap:6px;flex:none;padding-top:3px;}
.gmc-engine-address{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
.gmc-engine-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;}
.gmc-engine-route-note{display:flex;align-items:flex-start;gap:5px;margin-top:1px!important;padding:8px 9px;border-radius:9px;background:var(--gmc-surface-soft);color:var(--gmc-muted);font-size:10px;line-height:1.55;}
.gmc-status{min-height:24px;max-width:100%;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--gmc-muted);font-size:10.5px;font-weight:580;white-space:nowrap;}
.gmc-status.is-ok{background:color-mix(in srgb,var(--gmc-ok) 10%,transparent);color:var(--gmc-ok);}
.gmc-status.is-error{max-width:340px;background:color-mix(in srgb,var(--gmc-danger) 10%,transparent);color:var(--gmc-danger);}
.gmc-status-meta{max-width:210px;overflow:hidden;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:10px;text-overflow:ellipsis;}
.gmc-wide-card{width:100%;min-width:0;padding:18px;}
.gmc-card{border:1px solid var(--gmc-line);border-radius:18px;background:var(--gmc-surface-strong);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-custom-card{max-width:860px;padding:20px;background:var(--gmc-surface-soft);}
.gmc-panel-heading{display:flex;flex-direction:column;gap:3px;margin-bottom:14px;}
.gmc-panel-heading strong{font-size:14px;font-weight:690;letter-spacing:-.015em;}
.gmc-panel-heading span{color:var(--gmc-muted);font-size:11px;}
.gmc-panel-actions{display:flex;justify-content:flex-end;margin-top:13px;}
.gmc-custom-card>.gmc-stack{gap:7px!important;margin-top:13px!important;padding-top:13px;border-top:1px solid var(--gmc-line);animation:none;}
.gmc-runtime-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;align-items:start;}
.gmc-runtime-item{
  min-width:0;
  display:flex;
  flex-direction:column;
  gap:11px;
  padding:16px;
  border:1px solid var(--gmc-line);
  border-radius:17px;
  background:var(--gmc-surface-strong);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
  transition:border-color .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-runtime-item:hover{border-color:var(--gmc-line-strong);}
/* \u63A2\u6D3B\u5361\u6574\u884C\uFF1A\u53EA\u8BA4\u7C7B\u9009\u62E9\u5668\u2014\u2014:nth-child(5) \u662F\u4E94\u5361\u65F6\u4EE3\u7684\u4F4D\u7F6E\u8D26\uFF0CQwenox \u63D2\u5230\u7B2C 5 \u4F4D
   \u540E\u8BED\u4E49\u6F02\u79FB\uFF08\u4F1A\u547D\u4E2D Qwenox \u5361\uFF09\uFF0C\u5220\uFF082026-12-26 \u5BA1\u8BA1\uFF09\u3002 */
.gmc-runtime-probe{grid-column:1/-1;}
.gmc-runtime-item>.gmc-row:first-child{align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:0!important;}
.gmc-runtime-item>.gmc-row:first-child>div:first-child{min-width:130px;flex:1;font-size:13.5px;font-weight:690;line-height:1.35;letter-spacing:-.012em;}
.gmc-runtime-item>.gmc-row:first-child>div:nth-child(2){display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.gmc-runtime-item>.gmc-stack{gap:7px!important;margin-top:0!important;padding:0;animation:none;}
.gmc-runtime-item>.gmc-stack>.gmc-row:first-child{gap:8px!important;align-items:center;flex-wrap:wrap;}
.gmc-runtime-item>.gmc-stack>.gmc-row:first-child>span:not([class]){font-family:var(--gmc-mono);font-size:11px;font-weight:580;font-variant-numeric:tabular-nums;}
.gmc-runtime-item>.gmc-stack>.gmc-dim{padding-top:8px;border-top:1px solid var(--gmc-line);color:var(--gmc-muted);font-size:10.5px;line-height:1.65;}
.gmc-runtime-probe>.gmc-stack>.gmc-row{flex-wrap:wrap;gap:6px 8px!important;align-items:center;}
.gmc-runtime-probe>.gmc-stack>.gmc-row .gmc-dim{font-family:var(--gmc-mono);font-size:10px;}
.gmc-runtime-footnote{padding:2px 2px 0;color:var(--gmc-muted);font-size:10.5px;line-height:1.55;}

.gmc-error{flex:none;display:flex;align-items:center;gap:10px;margin:14px 22px 0;padding:12px 14px;border:1px solid color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));border-radius:14px;background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-surface-strong));color:var(--gmc-danger);}
.gmc-error>div{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.gmc-error>div strong{font-size:13px;}
.gmc-error span{overflow:hidden;font-size:11.5px;text-overflow:ellipsis;white-space:nowrap;}
.gmc-loading{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}
.gmc-loading span{height:140px;border-radius:17px;background:linear-gradient(100deg,var(--gmc-surface-soft),color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--gmc-surface-strong)),var(--gmc-surface-soft));background-size:220% 100%;animation:gmc-shimmer 1.35s var(--gmc-ease) infinite;}
.gmc-loading span:first-child{grid-column:1/-1;height:64px;}

@keyframes gmc-enter{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-content-in{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:translateY(0);}}
@keyframes gmc-shimmer{0%{background-position:120% 0;}100%{background-position:-120% 0;}}
@keyframes gmc-spin{to{transform:rotate(360deg);}}
.gmc-spin{animation:gmc-spin .9s var(--gmc-ease) infinite;}

@container gaea-modelcenter (max-width:1220px){
  .gmc-shell{padding:16px 18px 20px;}
  .gmc-nav-item{grid-template-columns:30px minmax(0,1fr);}
  .gmc-nav-detail{display:none;}
  .gmc-binding-desk{grid-template-columns:minmax(210px,238px) minmax(0,1fr);}
  .gmc-catalog-toolbar{grid-template-columns:1fr;}
  .gmc-filter-row,.gmc-filter-row:last-child{grid-column:auto;justify-content:flex-start;}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-topbar{align-items:flex-start;flex-direction:column;gap:10px;}
  .gmc-summary{width:100%;min-width:0;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-summary-item{padding:3px 14px;}
  .gmc-binding-desk{grid-template-columns:1fr;}
  .gmc-board-rail{position:static;}
  .gmc-board-list{display:flex;max-height:none;overflow-x:auto;padding:6px;}
  .gmc-board-item{flex:0 0 190px;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-capability-card.is-editing,.gmc-capability-card:last-child:nth-child(odd){grid-column:auto;}
  .gmc-runtime-grid{grid-template-columns:1fr;}
  .gmc-runtime-probe{grid-column:auto;}
}
@container gaea-modelcenter (max-width:760px){
  .gmc-shell{gap:10px;padding:13px 12px 16px;}
  .gmc-brand-mark{width:40px;height:40px;border-radius:12px;}
  .gmc-identity h1{font-size:25px;}
  .gmc-commandbar{gap:8px;padding:7px 8px;}
  .gmc-nav-list{overflow-x:auto;scrollbar-width:none;flex:1;}
  .gmc-nav-list::-webkit-scrollbar{display:none;}
  .gmc-nav-item{flex:1 0 auto;padding-right:10px;}
  .gmc-live{display:none;}
  .gmc-workspace-scroll{padding:14px 12px 20px;}
  .gmc-default-route{grid-template-columns:36px minmax(0,1fr);align-items:start;}
  .gmc-default-route-value{grid-column:1/-1;max-width:100%;padding-left:48px;}
  .gmc-editor-head{align-items:flex-start;flex-direction:column;gap:11px;}
  .gmc-editor-actions{width:100%;justify-content:flex-start;}
  .gmc-binding-card.is-editor{padding:15px;}
  .gmc-binding-controls,.gmc-binding-card .gmc-binding-controls{grid-template-columns:1fr!important;}
  .gmc-savebar{bottom:-20px;align-items:flex-start;flex-wrap:wrap;}
  .gmc-save-message{max-width:100%;flex-basis:100%;text-align:left;}
  .gmc-panel-head{align-items:flex-start;flex-direction:column;gap:8px;}
  .gmc-panel-side{width:100%;justify-content:flex-start;}
  .gmc-subnav-row{align-items:flex-start;flex-direction:column;}
  .gmc-subnav-hint{white-space:normal;}
  .gmc-subnav{max-width:100%;overflow-x:auto;scrollbar-width:none;}
  .gmc-capability-editor{grid-template-columns:1fr;}
  .gmc-model-card-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));}
  .gmc-grid3{grid-template-columns:1fr;}
  .gmc-loading{grid-template-columns:1fr;}
  .gmc-loading span:first-child{grid-column:auto;height:96px;}
}
@container gaea-modelcenter (max-width:500px){
  .gmc-summary{padding:5px 3px;}
  .gmc-summary-item{padding:2px 8px;}
  .gmc-summary-item strong{font-size:20px;}
  .gmc-summary-item em{display:none;}
  .gmc-identity p{font-size:11px;}
  .gmc-workspace-actions .gmc-live{display:none;}
  .gmc-subnav{width:100%;}
  .gmc-subnav button{flex:1 0 auto;justify-content:center;padding:0 9px;}
  .gmc-subnav button small{display:none;}
  .gmc-capability-main{grid-template-columns:30px minmax(0,1fr);}
  .gmc-capability-main>[class*="_button"],.gmc-capability-main>.gmc-card-actions{grid-column:1/-1;justify-self:start;}
  .gmc-capability-title{align-items:flex-start;flex-direction:column;gap:1px;}
  .gmc-model-card-grid{grid-template-columns:1fr;}
  .gmc-default-route-value{padding-left:0;}
  .gmc-runtime-item>.gmc-row:first-child{align-items:flex-start;flex-direction:column;}
}
@media (prefers-reduced-motion:reduce){
  .gmc-root *,.gmc-root *::before,.gmc-root *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;}
}

/* Phone web mode: top-level navigation keeps a stable viewport; the whole
   Model Center becomes the scroll owner and the command bar stays reachable. */
@media (max-width:700px){
  .gmc-root{overflow-y:auto;}
}
@container gaea-modelcenter (max-width:700px){
  .gmc-shell{height:auto;min-height:100%;padding:11px 12px 18px;}
  .gmc-topbar{min-height:0;}
  .gmc-kicker,.gmc-identity p{display:none;}
  .gmc-identity h1{font-size:23px;}
  .gmc-workbench{overflow:visible;border-radius:19px;}
  .gmc-commandbar{position:sticky;top:0;z-index:12;background:color-mix(in srgb,var(--gmc-surface-strong) 93%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
  .gmc-nav-list{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));}
  .gmc-nav-item{grid-template-columns:24px minmax(0,1fr);gap:6px;padding:6px 7px;}
  .gmc-nav-icon{width:24px;height:24px;border-radius:7px;}
  .gmc-nav-copy strong{font-size:11px;}
  .gmc-workspace{flex:none;overflow:visible;}
  .gmc-workspace-scroll{overflow:visible;padding:12px 11px 18px;}
  .gmc-runtime-item>.gmc-row:first-child{align-items:flex-start;flex-direction:column;}
}

/* \u2500\u2500 Editorial routing desk \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
   The second pass moves the product away from a generic settings page:
   an ink masthead, a paper workbench, route-chain editing and a
   master-detail engine console. All colour still comes from DSH aliases. */
.gmc-root{
  --gmc-serif:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong",serif;
  background:
    radial-gradient(820px 360px at 12% -10%,color-mix(in srgb,var(--gmc-accent) 12%,transparent),transparent 66%),
    radial-gradient(700px 320px at 96% 8%,color-mix(in srgb,var(--gmc-accent) 5%,transparent),transparent 70%),
    linear-gradient(180deg,color-mix(in srgb,var(--gmc-paper) 96%,var(--gmc-surface-deep)),var(--gmc-paper));
}
.gmc-root::before{
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  pointer-events:none;
  opacity:.3;
  background-image:
    linear-gradient(color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent) 1px,transparent 1px),
    linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent) 1px,transparent 1px);
  background-size:48px 48px;
  -webkit-mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 58%);
  mask-image:linear-gradient(to bottom,var(--gmc-ink),transparent 58%);
}
.gmc-shell{padding:18px 24px 22px;gap:12px;}
.gmc-topbar{
  position:relative;
  isolation:isolate;
  overflow:hidden;
  min-height:96px;
  padding:17px 22px;
  border-radius:25px;
  color:var(--gmc-on-ink);
  background:
    radial-gradient(500px 210px at 74% -45%,color-mix(in srgb,var(--gmc-accent-on-ink) 34%,transparent),transparent 68%),
    linear-gradient(118deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 68%,color-mix(in srgb,var(--gmc-ink) 84%,var(--gmc-accent)) 100%);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 14%,transparent),0 28px 58px -40px color-mix(in srgb,var(--gmc-ink) 82%,transparent);
}
.gmc-topbar::before{
  content:"";
  position:absolute;
  z-index:-1;
  right:-74px;
  top:-142px;
  width:380px;
  height:380px;
  border:1px solid color-mix(in srgb,var(--gmc-on-ink) 9%,transparent);
  border-radius:50%;
  box-shadow:
    0 0 0 34px color-mix(in srgb,var(--gmc-on-ink) 2.5%,transparent),
    0 0 0 70px color-mix(in srgb,var(--gmc-on-ink) 1.8%,transparent);
}
.gmc-topbar::after{
  content:"ROUTE / CAPABILITY / RUNTIME";
  position:absolute;
  right:24px;
  bottom:15px;
  color:color-mix(in srgb,var(--gmc-on-ink) 34%,transparent);
  font-family:var(--gmc-mono);
  font-size:8px;
  letter-spacing:.19em;
}
.gmc-identity{gap:14px;}
.gmc-brand-mark{
  width:50px;
  height:50px;
  border-radius:16px;
  background:linear-gradient(145deg,var(--gmc-accent-on-ink),var(--gmc-accent));
  color:var(--gmc-ink);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 32%,transparent),0 18px 34px -22px color-mix(in srgb,var(--gmc-ink) 78%,transparent);
}
.gmc-kicker{color:var(--gmc-accent-on-ink);letter-spacing:.16em;}
.gmc-identity h1{
  margin-top:2px;
  color:var(--gmc-on-ink);
  font-family:var(--gmc-serif);
  font-size:34px;
  font-weight:700;
  line-height:1.05;
  letter-spacing:-.025em;
}
.gmc-identity p{max-width:56ch;margin-top:4px;color:var(--gmc-on-ink-muted);font-size:12px;}
.gmc-summary{
  position:relative;
  z-index:1;
  padding:7px 5px;
  border-color:color-mix(in srgb,var(--gmc-on-ink) 12%,transparent);
  background:color-mix(in srgb,var(--gmc-on-ink) 5.5%,transparent);
  box-shadow:inset 0 1px 0 color-mix(in srgb,var(--gmc-on-ink) 12%,transparent);
}
.gmc-summary-item{border-left-color:color-mix(in srgb,var(--gmc-on-ink) 12%,transparent);}
.gmc-summary-item span,.gmc-summary-item em,.gmc-summary-item strong small{color:var(--gmc-on-ink-muted);}
.gmc-summary-item strong{color:var(--gmc-on-ink);}
.gmc-summary-item:first-child strong{color:var(--gmc-accent-on-ink);}
.gmc-workbench{
  border-radius:24px;
  background:var(--gmc-surface-strong);
  box-shadow:inset 0 0 0 1px var(--gmc-line),inset 0 1px 0 var(--gmc-sheen),0 32px 72px -58px color-mix(in srgb,var(--dsw-alias-label-primary) 40%,transparent);
}
.gmc-commandbar{min-height:64px;padding:8px 13px;gap:12px;background:linear-gradient(180deg,var(--gmc-surface-strong),color-mix(in srgb,var(--gmc-surface-strong) 90%,var(--gmc-accent)));}
.gmc-nav-list{gap:5px;}
.gmc-nav-item{
  min-height:46px;
  padding:7px 15px 7px 8px;
  border-radius:14px;
  color:var(--gmc-muted);
}
.gmc-nav-item:hover{color:var(--dsw-alias-label-primary);background:var(--gmc-accent-wash);}
.gmc-nav-item.is-active{
  background:linear-gradient(180deg,var(--gmc-surface-strong),var(--gmc-accent-wash));
  color:var(--dsw-alias-label-primary);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line)),inset 0 -3px 0 var(--gmc-accent),0 12px 22px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 44%,transparent);
}
.gmc-nav-item.is-active .gmc-nav-icon{background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:none;}
.gmc-nav-copy strong{font-size:13px;}
.gmc-nav-item.is-active .gmc-nav-detail{color:var(--gmc-accent);}
.gmc-workspace-scroll{padding:22px 24px 28px;}
.gmc-stack{gap:18px;}

/* Bindings: one route sheet with a three-step routing chain. */
.gmc-default-route{
  padding:13px 16px;
  border-color:color-mix(in srgb,var(--gmc-accent) 18%,var(--gmc-line));
  border-radius:18px;
  background:linear-gradient(105deg,color-mix(in srgb,var(--gmc-accent) 7%,var(--gmc-surface-strong)),var(--gmc-surface-soft) 56%);
}
.gmc-default-route-icon{background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:0 12px 22px -16px color-mix(in srgb,var(--gmc-ink) 72%,transparent);}
.gmc-binding-desk{grid-template-columns:minmax(228px,274px) minmax(0,1fr);gap:16px;}
.gmc-board-rail{border-radius:19px;border-color:var(--gmc-line);background:var(--gmc-surface-soft);}
.gmc-board-rail-head{padding:14px 14px 11px;}
.gmc-board-list{padding:7px;gap:4px;}
.gmc-board-item{padding:10px 9px;border-radius:12px;}
.gmc-board-item.is-active{
  border-color:color-mix(in srgb,var(--gmc-accent) 30%,var(--gmc-line));
  background:linear-gradient(100deg,var(--gmc-accent-wash),var(--gmc-surface-strong) 58%);
  box-shadow:inset 3px 0 0 var(--gmc-accent),0 12px 24px -22px color-mix(in srgb,var(--dsw-alias-label-primary) 44%,transparent);
}
.gmc-board-item.is-active .gmc-board-glyph{background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:none;}
.gmc-board-item-copy strong{font-size:12px;}
.gmc-binding-card.is-editor{
  position:relative;
  isolation:isolate;
  overflow:hidden;
  min-height:336px;
  padding:24px;
  border-radius:22px;
  background:linear-gradient(145deg,var(--gmc-surface-strong) 0%,color-mix(in srgb,var(--gmc-surface-strong) 90%,var(--gmc-accent)) 100%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen),0 26px 52px -48px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent);
}
.gmc-binding-card.is-editor::before{
  content:"";
  position:absolute;
  z-index:-1;
  right:-74px;
  top:-84px;
  width:250px;
  height:250px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 17%,transparent);
  border-radius:50%;
  box-shadow:0 0 0 30px color-mix(in srgb,var(--gmc-accent) 3%,transparent),0 0 0 62px color-mix(in srgb,var(--gmc-accent) 2%,transparent);
}
.gmc-editor-head{position:relative;z-index:1;padding-bottom:15px;border-bottom:1px solid var(--gmc-line);}
.gmc-editor-head .gmc-board-glyph{width:44px;height:44px;border-radius:13px;background:var(--gmc-ink);color:var(--gmc-accent-on-ink);font-family:var(--gmc-serif);font-size:17px;}
.gmc-binding-name strong{font-family:var(--gmc-serif);font-size:24px;font-weight:700;letter-spacing:-.02em;}
.gmc-editor-status{margin-top:16px;padding:11px 12px;background:color-mix(in srgb,var(--gmc-surface-soft) 78%,transparent);}
.gmc-binding-card .gmc-binding-controls{
  counter-reset:gmc-route;
  gap:0!important;
  margin-top:17px!important;
  overflow:hidden;
  border:1px solid var(--gmc-line);
  border-radius:16px;
  background:var(--gmc-surface-soft);
}
.gmc-binding-controls>.gmc-field{
  position:relative;
  min-width:0;
  padding:13px 13px 13px 52px;
  border-left:1px solid var(--gmc-line);
}
.gmc-binding-controls>.gmc-field:first-child{padding-left:52px;border-left:0;}
.gmc-binding-controls>.gmc-field::before{
  counter-increment:gmc-route;
  content:"0" counter(gmc-route);
  position:absolute;
  left:13px;
  top:50%;
  width:28px;
  height:28px;
  display:grid;
  place-items:center;
  transform:translateY(-50%);
  border-radius:50%;
  background:var(--gmc-ink);
  color:var(--gmc-accent-on-ink);
  font-family:var(--gmc-mono);
  font-size:9px;
  font-weight:650;
  box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-accent) 8%,transparent);
  pointer-events:none;
}
.gmc-binding-controls>.gmc-field>.gmc-dim{font-size:10px;letter-spacing:.05em;}
.gmc-binding-controls .gmc-select{height:42px;background:var(--gmc-surface-strong);}
.gmc-savebar{
  padding:13px 15px;
  border-color:color-mix(in srgb,var(--gmc-on-ink) 10%,transparent);
  background:linear-gradient(110deg,var(--gmc-ink) 0%,var(--gmc-ink-2) 100%);
  box-shadow:0 22px 46px -32px color-mix(in srgb,var(--gmc-ink) 76%,transparent);
}
.gmc-savebar strong{color:var(--gmc-on-ink);}
.gmc-savebar .gmc-dim,.gmc-save-message{color:var(--gmc-on-ink-muted);}
.gmc-savebar button[class*="_button"]{border-color:transparent;background:var(--gmc-accent-on-ink);color:var(--gmc-ink);box-shadow:0 10px 20px -16px color-mix(in srgb,var(--gmc-accent) 88%,transparent);}
.gmc-savebar button[class*="_button"]:hover:not(:disabled){background:var(--gmc-accent);color:var(--gmc-on-ink);}
.gmc-savebar button[class*="_button"]:disabled{background:color-mix(in srgb,var(--gmc-on-ink) 11%,transparent)!important;color:var(--gmc-on-ink-muted)!important;border-color:color-mix(in srgb,var(--gmc-on-ink) 10%,transparent)!important;box-shadow:none;opacity:1;}

/* Models: capabilities are a route ledger, the catalog remains its own desk. */
.gmc-panel-head h3{font-family:var(--gmc-serif);font-size:25px;letter-spacing:-.02em;}
.gmc-capability-board,.gmc-catalog-panel{padding:22px;border-radius:22px;background:var(--gmc-surface-soft);}
.gmc-capability-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px;border-top:1px solid var(--gmc-line);}
.gmc-capability-card{
  grid-column:auto!important;
  padding:14px 10px;
  border:0;
  border-bottom:1px solid var(--gmc-line);
  border-radius:0;
  background:transparent;
  box-shadow:none!important;
}
.gmc-capability-card:last-child{border-bottom:0;}
.gmc-capability-card:hover{background:color-mix(in srgb,var(--gmc-accent) 4%,transparent);}
.gmc-capability-card.is-bound>.gmc-capability-main{box-shadow:inset 3px 0 0 var(--gmc-accent);}
.gmc-capability-card.is-editing{margin:4px 0;padding:15px 14px;border:1px solid color-mix(in srgb,var(--gmc-accent) 34%,var(--gmc-line));border-radius:15px;background:var(--gmc-surface-strong);}
.gmc-capability-main{grid-template-columns:36px minmax(0,1fr) auto;gap:12px;padding:2px 8px;}
.gmc-capability-icon{width:36px;height:36px;border-radius:11px;}
.gmc-capability-title strong{font-size:13.5px;}
.gmc-capability-title span{font-size:10.5px;}
.gmc-route-value{margin-top:7px;font-size:11px;}
.gmc-catalog-toolbar{padding:13px;border-radius:16px;background:var(--gmc-surface-strong);}
.gmc-catalog-search{min-height:38px;}
.gmc-model-group-head{padding-bottom:12px;}
.gmc-model-card{border-radius:12px;}

/* Engines: a quiet directory on the left, one detailed connection on the right. */
.gmc-engine-console{display:grid;grid-template-columns:minmax(250px,318px) minmax(0,1fr);gap:16px;align-items:start;}
.gmc-engine-rail{
  position:sticky;
  top:0;
  min-width:0;
  overflow:hidden;
  border:1px solid var(--gmc-line);
  border-radius:20px;
  background:var(--gmc-surface-soft);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
}
.gmc-engine-rail-head{display:flex;flex-direction:column;gap:10px;padding:14px 14px 12px;border-bottom:1px solid var(--gmc-line);}
.gmc-engine-rail-head>div{display:flex;align-items:baseline;justify-content:space-between;gap:10px;}
.gmc-engine-rail-head>div>span{color:var(--gmc-accent);font-size:9.5px;font-weight:680;letter-spacing:.11em;}
.gmc-engine-rail-head strong{font-family:var(--gmc-serif);font-size:16px;font-weight:700;}
.gmc-engine-search{
  min-width:0;
  display:flex;
  align-items:center;
  gap:7px;
  padding:0 10px;
  border:1px solid var(--gmc-line);
  border-radius:11px;
  background:var(--gmc-surface-strong);
  color:var(--gmc-muted);
}
.gmc-engine-search>svg{flex:none;}
.gmc-engine-search input{flex:1;min-width:0;height:36px;padding:0;border:0;background:transparent;font-size:11.5px;outline:0;}
.gmc-engine-list{display:grid;gap:3px;max-height:min(67vh,700px);overflow-y:auto;padding:7px;scrollbar-width:thin;}
.gmc-engine-list-item{
  width:100%;
  min-width:0;
  display:grid;
  grid-template-columns:34px minmax(0,1fr) auto;
  align-items:center;
  gap:9px;
  padding:9px;
  border:1px solid transparent;
  border-radius:12px;
  background:transparent;
  color:var(--dsw-alias-label-primary);
  text-align:left;
  cursor:pointer;
  transition:background-color .22s var(--gmc-ease),border-color .22s var(--gmc-ease),transform .22s var(--gmc-ease),box-shadow .22s var(--gmc-ease);
}
.gmc-engine-list-item:hover{background:color-mix(in srgb,var(--gmc-accent) 5%,var(--gmc-surface-strong));transform:translateX(2px);}
.gmc-engine-list-item.is-active{
  border-color:color-mix(in srgb,var(--gmc-accent) 26%,var(--gmc-line));
  background:linear-gradient(100deg,var(--gmc-accent-wash),var(--gmc-surface-strong) 64%);
  box-shadow:inset 3px 0 0 var(--gmc-accent),0 10px 22px -22px color-mix(in srgb,var(--dsw-alias-label-primary) 44%,transparent);
}
.gmc-engine-list-icon{width:34px;height:34px;display:grid;place-items:center;border-radius:10px;background:var(--gmc-surface-strong);color:var(--gmc-muted);box-shadow:inset 0 0 0 1px var(--gmc-line);}
.gmc-engine-list-item.is-online .gmc-engine-list-icon{color:var(--gmc-accent);}
.gmc-engine-list-item.is-active .gmc-engine-list-icon{background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:none;}
.gmc-engine-list-copy{min-width:0;display:block;}
.gmc-engine-list-copy strong,.gmc-engine-list-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gmc-engine-list-copy strong{font-size:12px;font-weight:670;}
.gmc-engine-list-copy small{margin-top:2px;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9px;}
.gmc-engine-list-state{display:flex;align-items:center;gap:5px;color:var(--gmc-muted);font-family:var(--gmc-mono);font-size:9px;white-space:nowrap;}
.gmc-engine-list-empty{padding:22px 10px;color:var(--gmc-muted);font-size:11px;text-align:center;}
.gmc-engine-inspector{min-width:0;}
.gmc-engine-inspector-card{
  position:relative;
  isolation:isolate;
  overflow:hidden;
  min-height:440px;
  gap:15px;
  padding:26px;
  border-radius:22px;
  background:linear-gradient(145deg,var(--gmc-surface-strong) 0%,color-mix(in srgb,var(--gmc-surface-strong) 90%,var(--gmc-accent)) 100%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen),0 26px 52px -48px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent);
}
.gmc-engine-inspector-card::before{
  content:"";
  position:absolute;
  z-index:-1;
  right:-80px;
  top:-104px;
  width:290px;
  height:290px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 16%,transparent);
  border-radius:50%;
  box-shadow:0 0 0 34px color-mix(in srgb,var(--gmc-accent) 3%,transparent),0 0 0 70px color-mix(in srgb,var(--gmc-accent) 1.8%,transparent);
}
.gmc-engine-inspector-card .gmc-engine-head{padding-bottom:18px;border-bottom:1px solid var(--gmc-line);}
.gmc-engine-inspector-card .gmc-engine-title{gap:14px;align-items:center;}
.gmc-engine-inspector-card .gmc-engine-icon{width:46px;height:46px;border-radius:14px;background:var(--gmc-ink);color:var(--gmc-accent-on-ink);box-shadow:0 14px 24px -18px color-mix(in srgb,var(--gmc-ink) 72%,transparent);}
.gmc-engine-inspector-card .gmc-card-title{font-family:var(--gmc-serif);font-size:27px;font-weight:700;line-height:1.15;letter-spacing:-.02em;}
.gmc-engine-inspector-card .gmc-engine-meta{gap:8px;margin-top:8px;}
.gmc-engine-inspector-card .gmc-engine-switch{padding:8px 10px;border:1px solid var(--gmc-line);border-radius:12px;background:var(--gmc-surface-soft);}
.gmc-engine-inspector-card .gmc-engine-address{margin-top:2px;padding:5px;border:1px solid var(--gmc-line);border-radius:14px;background:var(--gmc-surface-soft);}
.gmc-engine-inspector-card .gmc-engine-address input{height:40px;padding-inline:10px;border:0!important;background:transparent!important;font-family:var(--gmc-mono);font-size:11px;}
.gmc-engine-inspector-card .gmc-engine-actions{gap:8px;padding-top:2px;}
.gmc-engine-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:hidden;border:1px solid var(--gmc-line);border-radius:14px;background:color-mix(in srgb,var(--gmc-surface-soft) 82%,transparent);}
.gmc-engine-facts>div{min-width:0;padding:11px 13px;border-left:1px solid var(--gmc-line);}
.gmc-engine-facts>div:first-child{border-left:0;}
.gmc-engine-facts span{display:block;color:var(--gmc-muted);font-size:9.5px;font-weight:620;letter-spacing:.05em;}
.gmc-engine-facts strong{display:block;margin-top:4px;overflow:hidden;font-family:var(--gmc-mono);font-size:10.5px;font-weight:620;text-overflow:ellipsis;white-space:nowrap;}
.gmc-engine-inspector-card .gmc-engine-route-note{padding:11px 12px;border:1px solid var(--gmc-line);border-radius:12px;background:color-mix(in srgb,var(--gmc-surface-soft) 76%,transparent);font-size:10.5px;}
.gmc-engine-inspector-empty{min-height:360px;display:grid;place-items:center;border:1px dashed var(--gmc-line-strong);border-radius:22px;color:var(--gmc-muted);font-size:12px;}
.gmc-runtime-item{border-radius:20px;padding:18px;background:linear-gradient(145deg,var(--gmc-surface-strong),color-mix(in srgb,var(--gmc-surface-strong) 93%,var(--gmc-accent)));}
.gmc-runtime-item>.gmc-row:first-child>div:first-child{font-family:var(--gmc-serif);font-size:16px;font-weight:700;}
.gmc-custom-card{border-radius:22px;padding:24px;background:linear-gradient(145deg,var(--gmc-surface-strong),var(--gmc-surface-soft));}

@container gaea-modelcenter (max-width:1220px){
  .gmc-shell{padding:16px 18px 20px;}
  .gmc-topbar{min-height:92px;padding:15px 18px;}
  .gmc-engine-console{grid-template-columns:minmax(230px,278px) minmax(0,1fr);}
  .gmc-binding-desk{grid-template-columns:minmax(210px,238px) minmax(0,1fr);}
}
@container gaea-modelcenter (max-width:980px){
  .gmc-topbar{min-height:0;align-items:flex-start;flex-direction:column;gap:14px;}
  .gmc-summary{width:100%;}
  .gmc-binding-desk,.gmc-engine-console{grid-template-columns:1fr;}
  .gmc-capability-grid{grid-template-columns:1fr;}
  .gmc-engine-rail{position:static;}
  .gmc-engine-list{display:flex;max-height:none;overflow-x:auto;padding:7px;}
  .gmc-engine-list-item{flex:0 0 224px;}
  .gmc-engine-inspector-card{min-height:0;}
}
@container gaea-modelcenter (max-width:760px){
  .gmc-shell{padding:12px 12px 16px;}
  .gmc-topbar{padding:15px 16px;border-radius:21px;}
  .gmc-topbar::after{display:none;}
  .gmc-brand-mark{width:42px;height:42px;border-radius:13px;}
  .gmc-identity h1{font-size:28px;}
  .gmc-binding-card.is-editor,.gmc-engine-inspector-card{padding:17px;border-radius:19px;}
  .gmc-binding-name strong,.gmc-engine-inspector-card .gmc-card-title{font-size:22px;}
  .gmc-binding-controls>.gmc-field{border-left:0;border-top:1px solid var(--gmc-line);}
  .gmc-binding-controls>.gmc-field:first-child{border-top:0;}
  .gmc-binding-card .gmc-binding-controls{grid-template-columns:1fr!important;}
  .gmc-savebar{background:linear-gradient(110deg,var(--gmc-ink),var(--gmc-ink-2));}
  .gmc-capability-board,.gmc-catalog-panel{padding:16px;border-radius:19px;}
  .gmc-engine-facts{grid-template-columns:1fr;}
  .gmc-engine-facts>div{border-left:0;border-top:1px solid var(--gmc-line);}
  .gmc-engine-facts>div:first-child{border-top:0;}
}
@container gaea-modelcenter (max-width:500px){
  .gmc-topbar{padding:14px;}
  .gmc-brand-mark{width:38px;height:38px;}
  .gmc-identity h1{font-size:25px;}
  .gmc-summary{padding:5px 3px;}
  .gmc-binding-controls>.gmc-field{padding:12px 10px 12px 48px;}
  .gmc-binding-controls>.gmc-field:first-child{padding-left:48px;}
  .gmc-binding-controls>.gmc-field::before{left:10px;}
  .gmc-engine-inspector-card .gmc-card-title{font-size:20px;}
  .gmc-engine-inspector-card .gmc-engine-head{gap:12px;}
}

/* Local runtime workbench: purpose-led lanes, one status language, controls first. */
.gmc-runtime-page{gap:14px;}
.gmc-runtime-overview{
  position:relative;
  isolation:isolate;
  overflow:hidden;
  display:grid;
  grid-template-columns:minmax(260px,1fr) auto;
  align-items:center;
  gap:20px;
  padding:14px 18px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 20%,var(--gmc-line));
  border-radius:21px;
  background:linear-gradient(112deg,color-mix(in srgb,var(--gmc-accent) 8%,var(--gmc-surface-strong)) 0%,var(--gmc-surface-strong) 48%,var(--gmc-surface-soft) 100%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen),0 20px 42px -40px color-mix(in srgb,var(--gmc-ink) 54%,transparent);
}
.gmc-runtime-overview::before{
  content:"";
  position:absolute;
  z-index:-1;
  right:-94px;
  top:-154px;
  width:310px;
  height:310px;
  border:1px solid color-mix(in srgb,var(--gmc-accent) 14%,transparent);
  border-radius:50%;
  box-shadow:0 0 0 34px color-mix(in srgb,var(--gmc-accent) 2.5%,transparent),0 0 0 72px color-mix(in srgb,var(--gmc-accent) 1.4%,transparent);
}
.gmc-runtime-overview-copy{min-width:0;}
.gmc-runtime-overview-copy>span{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:680;letter-spacing:.13em;}
.gmc-runtime-overview-copy h3{margin:3px 0 2px;font-family:var(--gmc-serif);font-size:26px;font-weight:700;line-height:1.08;letter-spacing:-.025em;}
.gmc-runtime-overview-copy p{margin:0;max-width:72ch;color:var(--gmc-muted);font-size:11px;line-height:1.48;text-wrap:pretty;}
.gmc-runtime-overview-side{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap;}
.gmc-runtime-overview-stats{display:grid;grid-template-columns:repeat(3,auto);align-items:stretch;padding:5px;border:1px solid var(--gmc-line);border-radius:15px;background:color-mix(in srgb,var(--gmc-surface-strong) 84%,transparent);box-shadow:inset 0 1px 0 var(--gmc-sheen);}
.gmc-runtime-overview-stats>div{min-width:88px;padding:3px 13px;border-left:1px solid var(--gmc-line);}
.gmc-runtime-overview-stats>div:first-child{border-left:0;}
.gmc-runtime-overview-stats strong{display:block;font-family:var(--gmc-mono);font-size:18px;font-weight:660;line-height:1.15;letter-spacing:-.035em;white-space:nowrap;font-variant-numeric:tabular-nums;}
.gmc-runtime-overview-stats>div:first-child strong{color:var(--gmc-accent);}
.gmc-runtime-overview-stats strong small{color:var(--gmc-muted);font-size:10px;font-weight:520;letter-spacing:-.01em;}
.gmc-runtime-overview-stats span{display:block;margin-top:3px;color:var(--gmc-muted);font-size:9px;white-space:nowrap;}
.gmc-runtime-overview-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;}

/* Two purpose lanes: dialogue on the left; creation, voice and retrieval on the right. */
.gmc-runtime-grid{
  display:grid;
  grid-template-columns:minmax(0,1.34fr) minmax(0,.86fr);
  grid-template-areas:
    "dialogue-head side-head"
    "qwenox comfy"
    "llama breeze"
    "whirl ondemand"
    "probe probe";
  gap:9px 14px;
  align-items:stretch;
}
.gmc-runtime-lane-dialogue{grid-area:dialogue-head;}
.gmc-runtime-lane-side{grid-area:side-head;}
.gmc-runtime-qwenox{grid-area:qwenox;}
.gmc-runtime-llama{grid-area:llama;}
.gmc-runtime-whirl{grid-area:whirl;}
.gmc-runtime-comfy{grid-area:comfy;}
.gmc-runtime-breeze{grid-area:breeze;}
.gmc-runtime-ondemand{grid-area:ondemand;}
.gmc-runtime-probe{grid-area:probe;}
.gmc-runtime-lane-head{min-width:0;align-self:end;padding:0 4px 1px;}
.gmc-runtime-lane-head>span{display:block;color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:680;letter-spacing:.11em;}
.gmc-runtime-lane-head>strong{display:block;margin-top:1px;font-family:var(--gmc-serif);font-size:17px;font-weight:700;line-height:1.2;letter-spacing:-.01em;}
.gmc-runtime-lane-head>p{margin:1px 0 0;color:var(--gmc-muted);font-size:9.8px;line-height:1.4;text-wrap:pretty;}

.gmc-runtime-item,
.gmc-runtime-item:nth-child(3),
.gmc-runtime-item:nth-child(4),
.gmc-runtime-item:nth-child(5){
  position:relative;
  isolation:isolate;
  overflow:hidden;
  grid-column:auto;
  min-width:0;
  display:flex;
  flex-direction:column;
  gap:8px;
  padding:13px 16px 9px 19px;
  border:1px solid var(--gmc-line);
  border-radius:18px;
  background:linear-gradient(142deg,var(--gmc-surface-strong) 18%,color-mix(in srgb,var(--gmc-surface-strong) 94%,var(--gmc-accent)) 100%);
  box-shadow:inset 0 1px 0 var(--gmc-sheen),0 18px 38px -38px color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);
  transition:border-color .24s var(--gmc-ease),transform .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease),background-color .24s var(--gmc-ease);
}
.gmc-runtime-item::before{content:"";position:absolute;left:0;top:18px;bottom:18px;width:3px;border-radius:0 4px 4px 0;background:var(--gmc-line-strong);opacity:.72;transition:background-color .24s var(--gmc-ease),box-shadow .24s var(--gmc-ease),opacity .24s var(--gmc-ease);}
.gmc-runtime-item.is-live{border-color:color-mix(in srgb,var(--gmc-ok) 25%,var(--gmc-line));background:linear-gradient(142deg,var(--gmc-surface-strong) 12%,color-mix(in srgb,var(--gmc-surface-strong) 90%,var(--gmc-ok)) 100%);}
.gmc-runtime-item.is-live::before{background:var(--gmc-ok);opacity:1;box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-ok) 9%,transparent);}
.gmc-runtime-item.is-starting{border-color:color-mix(in srgb,var(--gmc-warn) 30%,var(--gmc-line));}
.gmc-runtime-item.is-starting::before{background:var(--gmc-warn);opacity:1;box-shadow:0 0 0 4px color-mix(in srgb,var(--gmc-warn) 9%,transparent);}
.gmc-runtime-item:hover{border-color:var(--gmc-line-strong);transform:translateY(-1px);box-shadow:inset 0 1px 0 var(--gmc-sheen),0 22px 44px -36px color-mix(in srgb,var(--dsw-alias-label-primary) 38%,transparent);}
.gmc-runtime-item>.gmc-row:first-child,
.gmc-runtime-item>.gmc-row:first-child>div:first-child{min-width:0;flex:initial;margin:0;font-weight:inherit;}
.gmc-runtime-item>.gmc-row:first-child{align-items:flex-start;justify-content:space-between;gap:10px 12px;flex-wrap:wrap;}
.gmc-runtime-item>.gmc-row:first-child>div:first-child{flex:1 1 165px;}
.gmc-runtime-title{min-width:0;display:flex;align-items:center;gap:10px;}
.gmc-runtime-glyph{
  width:40px;
  height:40px;
  flex:none;
  display:grid;
  place-items:center;
  border-radius:12px;
  background:var(--gmc-ink);
  color:var(--gmc-accent-on-ink);
  font-family:var(--gmc-serif);
  font-size:16px;
  font-weight:700;
  box-shadow:0 12px 22px -16px color-mix(in srgb,var(--gmc-ink) 74%,transparent);
  transition:background-color .24s var(--gmc-ease),color .24s var(--gmc-ease);
}
.gmc-runtime-item.is-live .gmc-runtime-glyph{background:color-mix(in srgb,var(--gmc-ink) 89%,var(--gmc-ok));}
.gmc-runtime-title>div{min-width:0;display:flex;flex-direction:column;gap:1px;}
.gmc-runtime-title>div>span{color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:640;letter-spacing:.035em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.gmc-runtime-title>div>strong{font-family:var(--gmc-serif);font-size:19px;font-weight:700;line-height:1.2;letter-spacing:-.015em;}
.gmc-runtime-controls{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-left:auto;min-width:0;}
.gmc-runtime-controls button[class*="_button"]{min-height:34px;}
.gmc-runtime-controls .gmc-runtime-refresh{padding-inline:9px;border-color:transparent!important;background:transparent;color:var(--gmc-muted);}
.gmc-runtime-controls .gmc-runtime-refresh:hover{border-color:var(--gmc-line-strong);color:var(--dsw-alias-label-primary);}
.gmc-runtime-controls .gmc-runtime-stop:hover:not(:disabled){border-color:color-mix(in srgb,var(--gmc-danger) 38%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-danger) 7%,var(--gmc-surface-strong));color:var(--gmc-danger);}
.gmc-runtime-controls .gmc-menu-select{width:auto;max-width:250px;min-width:0;flex:1 1 190px;}
.gmc-runtime-controls .gmc-select{width:auto!important;max-width:250px;height:34px;font-size:10.5px;}
.gmc-runtime-item>.gmc-stack{min-width:0;gap:8px!important;margin-top:0!important;padding:0;animation:none;}
.gmc-runtime-item>.gmc-stack>.gmc-row{gap:8px!important;align-items:center;flex-wrap:wrap;min-height:36px;padding:7px 10px;border:1px solid var(--gmc-line);border-radius:12px;background:color-mix(in srgb,var(--gmc-surface-soft) 84%,transparent);}
.gmc-runtime-item.is-live>.gmc-stack>.gmc-row{border-color:color-mix(in srgb,var(--gmc-ok) 19%,var(--gmc-line));background:color-mix(in srgb,var(--gmc-ok) 4%,var(--gmc-surface-soft));}
.gmc-runtime-item>.gmc-stack>.gmc-row>span:not([class]){min-width:0;font-family:var(--gmc-mono);font-size:10.5px;font-weight:590;line-height:1.5;font-variant-numeric:tabular-nums;}
.gmc-runtime-details{margin-top:auto;padding-top:4px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-details summary{
  min-height:25px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  color:var(--gmc-muted);
  font-size:10.5px;
  font-weight:630;
  cursor:pointer;
  list-style:none;
  user-select:none;
}
.gmc-runtime-details summary::-webkit-details-marker{display:none;}
.gmc-runtime-details summary::after{content:"\u5C55\u5F00 +";color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:620;}
.gmc-runtime-details[open] summary::after{content:"\u6536\u8D77 \u2212";}
.gmc-runtime-details summary:focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;border-radius:6px;}
.gmc-runtime-detail-body{max-width:88ch;padding:2px 2px 7px;color:var(--gmc-muted);font-size:10.5px;line-height:1.68;}
.gmc-runtime-warning{padding:9px 11px;border-radius:11px;background:color-mix(in srgb,var(--gmc-danger) 9%,transparent);color:var(--gmc-danger);font-size:10.5px;line-height:1.55;}

/* Port checks are a diagnostic footer, not a seventh service card. */
.gmc-runtime-item.gmc-runtime-probe{
  display:flex;
  gap:8px;
  padding:14px 16px;
  border-radius:16px;
  background:color-mix(in srgb,var(--gmc-surface-soft) 82%,transparent);
  box-shadow:inset 0 1px 0 var(--gmc-sheen);
}
.gmc-runtime-probe::before{display:none;}
.gmc-runtime-probe>.gmc-row:first-child{align-items:center;}
.gmc-runtime-probe .gmc-runtime-glyph{width:34px;height:34px;border-radius:10px;background:var(--gmc-surface-strong);color:var(--gmc-accent);box-shadow:inset 0 0 0 1px var(--gmc-line);font-family:var(--gmc-mono);font-size:12px;}
.gmc-runtime-probe .gmc-runtime-title>div>strong{font-family:var(--gmc-serif);font-size:18px;}
.gmc-runtime-probe-disclosure{padding-top:2px;border-top:1px solid var(--gmc-line);}
.gmc-runtime-probe-disclosure>summary{min-height:31px;display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--gmc-muted);font-size:10.5px;font-weight:610;cursor:pointer;list-style:none;user-select:none;}
.gmc-runtime-probe-disclosure>summary::-webkit-details-marker{display:none;}
.gmc-runtime-probe-disclosure>summary em{font-family:var(--gmc-mono);font-size:9px;font-style:normal;color:var(--gmc-accent);}
.gmc-runtime-probe-disclosure[open]>summary em{font-size:0;}
.gmc-runtime-probe-disclosure[open]>summary em::after{content:"\u6536\u8D77\u6E05\u5355";font-size:9px;}
.gmc-runtime-probe-disclosure>summary:focus-visible{outline:2px solid var(--gmc-accent);outline-offset:2px;border-radius:6px;}
.gmc-runtime-probe-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px!important;padding:5px 0 2px;animation:none;}
.gmc-runtime-probe-list>.gmc-row{min-width:0;padding:7px 9px;border:1px solid var(--gmc-line);border-radius:10px;background:var(--gmc-surface-strong);flex-wrap:nowrap;overflow:hidden;}
.gmc-runtime-probe-list>.gmc-row>span:not([class]){flex:none;font-family:var(--gmc-mono);font-size:9.5px;font-weight:630;}
.gmc-runtime-probe-list>.gmc-row>.gmc-dim{min-width:0;font-family:var(--gmc-mono);font-size:9px;white-space:nowrap;}
.gmc-runtime-probe-list>.gmc-row>.gmc-dim:nth-last-child(2){flex:1;overflow:hidden;text-overflow:ellipsis;}
.gmc-runtime-probe-list>.gmc-row>.gmc-dim:last-child{flex:none;color:var(--gmc-accent);}
.gmc-runtime-probe-list>.gmc-dim{grid-column:1/-1;padding:7px 9px;}
.gmc-runtime-footnote{padding:0 4px 2px;color:var(--gmc-muted);font-size:10px;line-height:1.55;}

@container gaea-modelcenter (max-width:1120px){
  .gmc-runtime-overview{grid-template-columns:1fr;gap:14px;}
  .gmc-runtime-overview-side{justify-content:space-between;}
  .gmc-runtime-grid{
    grid-template-columns:1fr;
    grid-template-areas:"dialogue-head" "qwenox" "llama" "whirl" "side-head" "comfy" "breeze" "ondemand" "probe";
  }
  .gmc-runtime-lane-side{padding-top:13px;}
}
@container gaea-modelcenter (max-width:760px){
  .gmc-runtime-overview{padding:16px;border-radius:19px;}
  .gmc-runtime-overview-copy h3{font-size:24px;}
  .gmc-runtime-overview-side{align-items:stretch;flex-direction:column;}
  .gmc-runtime-overview-stats{width:100%;grid-template-columns:repeat(3,minmax(0,1fr));}
  .gmc-runtime-overview-stats>div{min-width:0;}
  .gmc-runtime-overview-actions{justify-content:flex-start;}
  .gmc-runtime-lane-head>strong{font-size:17px;}
  .gmc-runtime-item{padding:15px 14px 11px 17px;border-radius:17px;}
  .gmc-runtime-probe-list{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@container gaea-modelcenter (max-width:700px){
  .gmc-commandbar{gap:0;padding:6px;}
  .gmc-commandbar .gmc-workspace-actions{display:none;}
  .gmc-nav-list{width:100%;gap:3px;}
  .gmc-nav-item{min-height:42px;justify-content:center;padding:6px 4px;}
  .gmc-runtime-item>.gmc-row:first-child>div:first-child{flex:0 0 auto;}
  .gmc-runtime-controls{width:100%;justify-content:flex-start;margin-left:0;}
}
@container gaea-modelcenter (max-width:500px){
  .gmc-runtime-overview{padding:14px;gap:12px;}
  .gmc-runtime-overview-copy h3{font-size:23px;}
  .gmc-runtime-overview-copy p{font-size:10.5px;}
  .gmc-runtime-overview-stats{padding:5px 3px;}
  .gmc-runtime-overview-stats>div{padding:2px 7px;}
  .gmc-runtime-overview-stats strong{font-size:15px;}
  .gmc-runtime-overview-stats strong small{font-size:9px;}
  .gmc-runtime-overview-stats span{font-size:8.5px;}
  .gmc-runtime-overview-actions button[class*="_button"]{flex:1 1 126px;justify-content:center;}
  .gmc-runtime-item>.gmc-row:first-child{gap:9px;}
  .gmc-runtime-llama>.gmc-row:first-child{align-items:stretch;flex-direction:column;}
  .gmc-runtime-controls{width:100%;justify-content:flex-start;margin-left:0;}
  .gmc-runtime-controls .gmc-runtime-refresh{display:none;}
  .gmc-runtime-controls button[class*="_button"]{min-width:48px;min-height:36px;}
  .gmc-runtime-controls .gmc-menu-select{width:100%;max-width:none;flex:1 1 170px;}
  .gmc-runtime-glyph{width:37px;height:37px;border-radius:11px;font-size:14px;}
  .gmc-runtime-title>div>strong{font-size:18px;}
  .gmc-runtime-item>.gmc-stack>.gmc-row{padding:8px 9px;}
  .gmc-runtime-probe-list{grid-template-columns:1fr;}
  .gmc-runtime-probe-list>.gmc-row>.gmc-dim:nth-last-child(2){display:none;}
  .gmc-runtime-probe-list>.gmc-row>.gmc-dim:last-child{margin-left:auto;}
}

/* Reliable in-page menu for local runtime model profiles. */
.gmc-menu-select{position:relative;z-index:4;min-width:0;width:250px;max-width:280px;flex:1 1 250px;}
.gmc-menu-select.is-open{z-index:30;}
.gmc-menu-trigger{
  width:100%;
  height:34px;
  min-width:0;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  padding:0 10px;
  border:1px solid var(--gmc-line-strong);
  border-radius:10px;
  background:var(--gmc-surface-strong);
  color:var(--dsw-alias-label-primary);
  text-align:left;
  cursor:pointer;
  transition:border-color .2s var(--gmc-ease),background-color .2s var(--gmc-ease),box-shadow .2s var(--gmc-ease);
}
.gmc-menu-trigger:hover,.gmc-menu-select.is-open .gmc-menu-trigger{border-color:color-mix(in srgb,var(--gmc-accent) 42%,var(--gmc-line-strong));background:var(--gmc-surface-strong);}
.gmc-menu-select.is-open .gmc-menu-trigger{box-shadow:0 0 0 3px var(--gmc-accent-wash);}
.gmc-menu-trigger>span{min-width:0;overflow:hidden;font-size:10.5px;font-weight:590;text-overflow:ellipsis;white-space:nowrap;}
.gmc-menu-trigger>svg{flex:none;transition:transform .2s var(--gmc-ease);}
.gmc-menu-select.is-open .gmc-menu-trigger>svg{transform:rotate(180deg);}
.gmc-menu-popover{
  position:absolute;
  z-index:40;
  top:calc(100% + 6px);
  right:0;
  width:min(370px,calc(100vw - 32px));
  padding:5px;
  border:1px solid var(--gmc-line-strong);
  border-radius:14px;
  background:var(--gmc-surface-strong);
  box-shadow:0 24px 48px -24px color-mix(in srgb,var(--gmc-ink) 48%,transparent),inset 0 1px 0 var(--gmc-sheen);
  animation:gmc-content-in .18s var(--gmc-ease) both;
}
.gmc-menu-option{
  width:100%;
  min-height:42px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  padding:8px 10px;
  border:0;
  border-radius:10px;
  background:transparent;
  color:var(--dsw-alias-label-secondary);
  text-align:left;
  cursor:pointer;
  transition:background-color .18s var(--gmc-ease),color .18s var(--gmc-ease),transform .18s var(--gmc-ease);
}
.gmc-menu-option:hover,.gmc-menu-option:focus-visible{background:var(--gmc-accent-wash);color:var(--dsw-alias-label-primary);}
.gmc-menu-option.is-selected{background:var(--gmc-accent-wash);color:var(--dsw-alias-label-primary);box-shadow:inset 2px 0 0 var(--gmc-accent);}
.gmc-menu-option>span{min-width:0;font-size:11.5px;font-weight:590;line-height:1.45;}
.gmc-menu-option>i{width:23px;height:23px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--gmc-accent);color:var(--gmc-on-ink);font-size:10px;font-style:normal;font-weight:700;}
@container gaea-modelcenter (max-width:500px){
  .gmc-runtime-llama .gmc-runtime-controls .gmc-menu-select{width:auto;max-width:none;flex:1 1 150px;}
  .gmc-runtime-llama .gmc-menu-popover{left:0;right:auto;width:min(330px,calc(100vw - 42px));}
  .gmc-menu-trigger>span{font-size:9.5px;}
}
`;

// plugins/gaea-modelcenter/client/index.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var PANEL_ID = "gaea-modelcenter";
var ROUTE = "/api/gaea-modelcenter";
var EFFORT_OPTIONS = [
  { value: "", label: "\u8DDF\u968F\u9ED8\u8BA4" },
  { value: "off", label: "off" },
  { value: "low", label: "low" },
  { value: "high", label: "high" },
  { value: "max", label: "max" }
];
var CAPABILITIES = [
  { id: "image", label: "\u751F\u56FE", hint: "\u7ED8\u68A6 / \u89D2\u8272\u5267\u7167", kind: "image" },
  { id: "vision", label: "\u8BC6\u56FE", hint: "\u89C6\u89C9\u7406\u89E3", kind: "llm" },
  { id: "tts", label: "\u8BED\u97F3\u5408\u6210", hint: "TTS", kind: "tts" },
  { id: "asr", label: "\u8BED\u97F3\u8BC6\u522B", hint: "STT / ASR", kind: "stt" },
  { id: "ocr", label: "\u6587\u5B57\u8BC6\u522B", hint: "OCR", kind: "ocr" },
  { id: "embed", label: "\u5411\u91CF", hint: "\u8BED\u4E49\u68C0\u7D22", kind: "embedding" },
  { id: "rerank", label: "\u7CBE\u6392", hint: "\u68C0\u7D22\u91CD\u6392", kind: "rerank" }
];
var TAB_META = {
  bindings: { label: "\u677F\u5757\u7ED1\u5B9A", title: "\u4F1A\u8BDD\u8DEF\u7531", description: "\u4E3A\u6BCF\u4E2A\u677F\u5757\u9884\u8BBE\u56FA\u5B9A\u9ED8\u8BA4\u6A21\u578B\u3002" },
  runtime: { label: "\u672C\u5730\u8FDB\u7A0B", title: "\u672C\u673A\u8FD0\u884C\u53F0", description: "\u542F\u505C\u5BF9\u8BDD\u3001\u751F\u6210\u3001\u8BED\u97F3\u4E0E\u68C0\u7D22\u670D\u52A1\u3002" },
  models: { label: "\u6A21\u578B\u4E00\u89C8", title: "\u80FD\u529B\u4E0E\u76EE\u5F55", description: "\u914D\u7F6E\u56FE\u7247\u3001\u89C6\u89C9\u3001\u8BED\u97F3\u4E0E\u68C0\u7D22\u80FD\u529B\u3002" },
  engines: { label: "\u5F15\u64CE\u7BA1\u7406", title: "\u5F15\u64CE\u8FDE\u63A5", description: "\u7BA1\u7406\u4E91\u7AEF\u8FDE\u63A5\u3001\u51ED\u636E\u3001\u6A21\u578B\u76EE\u5F55\u4E0E\u81EA\u5B9A\u4E49\u63A5\u53E3\u3002" }
};
var KIND_META = {
  llm: { label: "\u5BF9\u8BDD", color: "var(--dsw-alias-state-business-primary)" },
  image: { label: "\u751F\u56FE", color: "var(--gmc-warn)" },
  tts: { label: "\u8BED\u97F3", color: "var(--gmc-ok)" },
  stt: { label: "\u8BC6\u522B", color: "var(--dsw-alias-state-business-primary)" },
  ocr: { label: "OCR", color: "var(--dsw-alias-label-secondary)" },
  rerank: { label: "\u7CBE\u6392", color: "var(--gmc-danger)" },
  embedding: { label: "\u5411\u91CF", color: "var(--gmc-ok)" }
};
var PRESET_DISPLAY_NAME = {
  ptc: "\u7A0B\u5E8F\u5316\u8C03\u7528",
  minimal: "\u6781\u7B80",
  cordis: "\u5185\u6838\u5F00\u53D1"
};
function presetDisplayName(row) {
  return PRESET_DISPLAY_NAME[row.preset] || row.board || row.preset;
}
async function rpc(endpoint, payload = {}) {
  const resp = await fetch(ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, payload })
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const result = await resp.json();
  if (result.ok) return result.value;
  throw new Error(result.error && result.error.message || `${endpoint} failed`);
}
var h = (n) => `${Math.round(n * 10) / 10}px`;
function TabIcon({ tab, size = 15 }) {
  if (tab === "bindings") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size });
  if (tab === "runtime") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRemoteConnectionOutlineRegular, { size });
  if (tab === "models") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLayersOutlineRegular, { size });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size });
}
function StatusLine({ status }) {
  if (!status || !status.connected && !status.error) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "idle", size: 6 }),
      "\u672A\u63A2\u6D4B"
    ] });
  }
  if (status.connected) {
    const viaRoute = typeof status.via === "string" && status.via.startsWith("route:") ? status.via.slice(6) : "";
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status is-ok", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
        "\u8FDE\u901A",
        viaRoute ? `\uFF08\u7ECF\u5BF9\u8BDD\u8DEF\u7531 ${viaRoute}\uFF09` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status-meta", children: [
        status.modelCount ?? 0,
        " \u6A21\u578B \xB7 ",
        status.latencyMs ?? 0,
        "ms"
      ] })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-status is-error", title: status.error, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "error", size: 6 }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FDE\u63A5\u5931\u8D25" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-status-meta", children: status.error })
  ] });
}
function Select({ value, onChange, options, style, ariaLabel }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "select",
    {
      className: "gmc-select",
      "aria-label": ariaLabel,
      value,
      onChange: (e) => onChange(e.target.value),
      style: { width: "100%", ...style },
      children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: o.value, children: o.label }, o.value))
    }
  );
}
function MenuSelect({ value, onChange, options, ariaLabel }) {
  const [open, setOpen] = (0, import_react.useState)(false);
  const rootRef = (0, import_react.useRef)(null);
  const triggerRef = (0, import_react.useRef)(null);
  const selected = options.find((option) => option.value === value);
  (0, import_react.useEffect)(() => {
    if (!open) return;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeEscape = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open]);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { ref: rootRef, className: `gmc-menu-select${open ? " is-open" : ""}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "button",
      {
        ref: triggerRef,
        type: "button",
        className: "gmc-menu-trigger",
        "aria-haspopup": "listbox",
        "aria-expanded": open,
        "aria-label": ariaLabel,
        onClick: () => setOpen((current) => !current),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: selected?.label || "\u8BF7\u9009\u62E9" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m3 4.5 3 3 3-3", stroke: "currentColor", strokeWidth: "1.35", strokeLinecap: "round", strokeLinejoin: "round" }) })
        ]
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-menu-popover", role: "listbox", "aria-label": ariaLabel, children: options.map((option) => {
      const active = option.value === value;
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        "button",
        {
          type: "button",
          role: "option",
          "aria-selected": active,
          className: `gmc-menu-option${active ? " is-selected" : ""}`,
          onClick: () => {
            onChange(option.value);
            setOpen(false);
            triggerRef.current?.focus();
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: option.label }),
            active && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { "aria-hidden": "true", children: "\u2713" })
          ]
        },
        option.value
      );
    }) })
  ] });
}
function ModelPicker({ value, onChange, models, providerId, ariaLabel = "\u9009\u62E9\u6A21\u578B" }) {
  const [manual, setManual] = (0, import_react.useState)(false);
  (0, import_react.useEffect)(() => {
    setManual(false);
  }, [providerId]);
  const known = models.some((m) => m.id === value);
  const freeText = manual || value !== "" && !known && models.length === 0;
  if (freeText) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6) }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value, onChange: (e) => onChange(e.target.value), placeholder: "\u6A21\u578B id\uFF08\u624B\u8F93\uFF09", className: "gmc-input", "aria-label": `${ariaLabel}\uFF08\u624B\u8F93\uFF09` }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
        setManual(false);
        if (models.length) onChange(models[0].id);
      }, children: "\u9009\u5355" })
    ] });
  }
  const options = [
    { value: "", label: value === "" ? "\u9009\u62E9\u6A21\u578B" : "\uFF08\u672A\u9009\uFF09" },
    ...models.map((m) => ({ value: m.id, label: m.label && m.label !== m.id ? `${m.label}\uFF08${m.id}\uFF09` : m.id })),
    ...value !== "" && !known ? [{ value, label: `${value}\uFF08\u5F53\u524D\uFF09` }] : [],
    { value: "__manual__", label: "\u624B\u8F93\u6A21\u578B ID" }
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    Select,
    {
      value,
      ariaLabel,
      options,
      onChange: (v) => {
        if (v === "__manual__") setManual(true);
        else onChange(v);
      }
    }
  );
}
var issueNote = (issue) => {
  if (issue.kind === "not-in-catalog") {
    return `\u7ED1\u5B9A\u65E0\u6548\uFF1A${issue.provider}/${issue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55${issue.candidates.length ? `\uFF08\u73B0\u6709\uFF1A${issue.candidates.join("\u3001")}\uFF09` : ""}\u3002\u65B0\u4F1A\u8BDD\u4F1A\u5148\u7528\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B\uFF0C\u8BF7\u6539\u9009\u3002`;
  }
  if (issue.kind === "provider-unregistered") return `\u8DEF\u7531 ${issue.provider} \u5F53\u524D\u672A\u6CE8\u518C\uFF08\u5F15\u64CE\u672A\u542F\u52A8\u6216\u672A\u914D\u7F6E\uFF1F\uFF09\uFF0C\u65B0\u4F1A\u8BDD\u5148\u4E0D\u7ED1\u5B9A\u3002`;
  return `\u6A21\u578B\u76EE\u5F55\u6682\u65F6\u8BFB\u4E0D\u51FA\uFF08${issue.detail || "\u76EE\u5F55\u4E3A\u7A7A"}\uFF09\uFF0C\u8FD9\u6761\u7ED1\u5B9A\u662F\u5426\u6709\u6548\u5F85\u5B9A\u3002`;
};
function BindingsTab({ bindingsSnap, providers, onChanged }) {
  const [drafts, setDrafts] = (0, import_react.useState)({});
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  const [selectedPreset, setSelectedPreset] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (!bindingsSnap) return;
    const next = {};
    for (const row of bindingsSnap.boards) {
      const cur = bindingsSnap.bindings[row.preset];
      next[row.preset] = {
        provider: cur?.provider || "",
        model: cur?.model || "",
        reasoningEffort: cur?.reasoningEffort || ""
      };
    }
    setDrafts(next);
  }, [bindingsSnap]);
  (0, import_react.useEffect)(() => {
    if (!bindingsSnap) return;
    const boardIds = new Set(bindingsSnap.boards.map((row) => row.preset));
    setSelectedPreset((current) => {
      if (current && boardIds.has(current)) return current;
      const broken = (bindingsSnap.issues || []).find((issue) => boardIds.has(issue.preset));
      return broken?.preset || bindingsSnap.boards[0]?.preset || "";
    });
  }, [bindingsSnap]);
  if (!bindingsSnap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u8BFB\u53D6\u4E2D\u2026" });
  const issues = bindingsSnap.issues || [];
  const defaultIssue = issues.find((issue) => issue.preset === "(default)");
  const providerOptions = [
    { value: "", label: "\uFF08\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4\uFF09" },
    ...providers.map((p) => ({ value: p.id, label: p.name !== p.id ? `${p.name} \xB7 ${p.id}` : p.id }))
  ];
  const normRow = (d) => {
    if (!d || !d.provider || !d.model) return null;
    return { provider: d.provider, model: d.model, ...d.reasoningEffort ? { reasoningEffort: d.reasoningEffort } : {} };
  };
  const incomplete = (d) => !!d && !!d.provider !== !!d.model;
  const dirtyPresets = (bindingsSnap.boards || []).map((b) => b.preset).filter((preset) => {
    const eff = normRow(bindingsSnap.bindings[preset] ? { provider: bindingsSnap.bindings[preset].provider, model: bindingsSnap.bindings[preset].model, reasoningEffort: bindingsSnap.bindings[preset].reasoningEffort || "" } : void 0);
    const current = drafts[preset];
    if (incomplete(current)) return true;
    const draft = normRow(current);
    return JSON.stringify(eff || null) !== JSON.stringify(draft || null);
  });
  const incompleteCount = (bindingsSnap.boards || []).filter((row) => incomplete(drafts[row.preset])).length;
  const submitBindings = async (note) => {
    setBusy(true);
    setMsg("");
    try {
      const merged = { ...bindingsSnap?.bindings || {} };
      let skipped = 0;
      for (const [preset, draft] of Object.entries(drafts)) {
        if (incomplete(draft)) {
          if (merged[preset]) skipped += 1;
          continue;
        }
        const row = normRow(draft);
        if (!row) delete merged[preset];
        else merged[preset] = row;
      }
      await rpc("setBindings", { bindings: merged });
      setMsg(skipped ? `${note} \xB7 ${skipped} \u884C\u4F9B\u5E94\u5546\u6216\u6A21\u578B\u6CA1\u586B\u5168\uFF0C\u672A\u63D0\u4EA4\uFF08\u539F\u7ED1\u5B9A\u4FDD\u7559\uFF09` : note);
      onChanged();
    } catch (e) {
      setMsg(`\u4FDD\u5B58\u5931\u8D25\uFF1A${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const save = () => void submitBindings("\u5DF2\u4FDD\u5B58\uFF1A\u65B0\u4F1A\u8BDD\u5373\u751F\u6548\uFF08\u7528\u6237\u624B\u9009\u4ECD\u4F18\u5148\uFF09");
  const selectedRow = bindingsSnap.boards.find((row) => row.preset === selectedPreset) || bindingsSnap.boards[0];
  const renderEditor = (row) => {
    const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
    const provider = providers.find((item) => item.id === draft.provider);
    const eff = bindingsSnap.bindings[row.preset];
    const bound = !!eff;
    const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
    const rowDirty = incomplete(draft) || JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
    const issue = rowDirty ? void 0 : issues.find((item) => item.preset === row.preset);
    const invalid = issue?.kind === "not-in-catalog";
    const setDraft = (patch) => setDrafts((prev) => ({ ...prev, [row.preset]: { ...draft, ...patch } }));
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-binding-card is-editor${bound ? " is-bound" : " is-default"}${rowDirty ? " is-dirty" : ""}${invalid ? " is-invalid" : ""}`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-editor-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-id", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-board-glyph", "aria-hidden": "true", children: presetDisplayName(row).slice(0, 1) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-ident", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-binding-name", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: presetDisplayName(row) }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u53EA\u5F71\u54CD\u8FD9\u4E2A\u677F\u5757\u7684\u65B0\u4F1A\u8BDD\uFF1B\u4F1A\u8BDD\u5185\u624B\u9009\u6A21\u578B\u4ECD\u4F18\u5148\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions gmc-editor-actions", children: [
          rowDirty && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busy,
              onClick: () => {
                const cur = bindingsSnap.bindings[row.preset];
                setDrafts((prev) => ({ ...prev, [row.preset]: { provider: cur?.provider || "", model: cur?.model || "", reasoningEffort: cur?.reasoningEffort || "" } }));
              },
              children: "\u64A4\u9500"
            }
          ),
          bound && !rowDirty && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            import_dsh_client_ui_primitives.Button,
            {
              size: "sm",
              variant: "outline",
              disabled: busy,
              onClick: () => setDraft({ provider: "", model: "", reasoningEffort: "" }),
              children: "\u6062\u590D\u9ED8\u8BA4"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-editor-status", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F53\u524D\u751F\u6548" }),
        rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: "\u8349\u7A3F\u5C1A\u672A\u4FDD\u5B58" }) : bound ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: invalid ? "danger" : issue ? "warning" : "info", children: [
          eff.provider,
          " / ",
          eff.model,
          eff.reasoningEffort ? ` \xB7 ${eff.reasoningEffort}` : ""
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
          "\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4 \xB7 ",
          bindingsSnap.defaultModel?.provider || "\u672A\u8BBE\u7F6E",
          " / ",
          bindingsSnap.defaultModel?.model || "\u672A\u8BBE\u7F6E"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-controls gmc-grid3", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u4F9B\u5E94\u5546" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { ariaLabel: "\u4F9B\u5E94\u5546", value: draft.provider, options: providerOptions, onChange: (v) => setDraft({ provider: v, model: "", reasoningEffort: "" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u6A21\u578B" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ModelPicker, { ariaLabel: "\u6A21\u578B", value: draft.model, models: provider?.models || [], providerId: draft.provider, onChange: (v) => setDraft({ model: v, reasoningEffort: "" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u63A8\u7406\u6863" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, { ariaLabel: "\u63A8\u7406\u6863", value: draft.reasoningEffort, options: EFFORT_OPTIONS, onChange: (v) => setDraft({ reasoningEffort: v }) })
        ] })
      ] }),
      incomplete(draft) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-binding-warning", children: draft.provider ? "\u9009\u4E86\u4F9B\u5E94\u5546\u540E\u8FD8\u9700\u9009\u6A21\u578B" : "\u624B\u8F93\u4E86\u6A21\u578B\uFF0C\u8FD8\u9700\u9009\u4F9B\u5E94\u5546" }),
      provider?.error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-feedback", children: [
        "\u6A21\u578B\u76EE\u5F55\u8BFB\u53D6\u5931\u8D25\uFF1A",
        provider.error
      ] }),
      issue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gmc-binding-feedback${invalid ? " is-danger" : ""}`, role: invalid ? "alert" : void 0, children: issueNote(issue) })
    ] });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-bindings-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-default-route", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-default-route-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLinkOutlineRegular, { size: 16 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-default-route-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-default-route-title", children: "\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u6CA1\u6709\u5355\u72EC\u7ED1\u5B9A\uFF0C\u6216\u628A\u677F\u5757\u6062\u590D\u9ED8\u8BA4\u65F6\uFF0C\u7531\u8FD9\u6761\u8DEF\u5F84\u515C\u5E95\u3002" }),
        defaultIssue && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "div",
          {
            className: `gmc-inline-alert${defaultIssue.kind === "not-in-catalog" ? " is-danger" : ""}`,
            role: defaultIssue.kind === "not-in-catalog" ? "alert" : void 0,
            children: defaultIssue.kind === "not-in-catalog" ? `\u5168\u5C40\u9ED8\u8BA4\u6A21\u578B ${defaultIssue.provider}/${defaultIssue.model} \u4E0D\u5728\u5F53\u524D\u6A21\u578B\u76EE\u5F55\u3002\u672A\u7ED1\u5B9A\u7684\u677F\u5757\u65B0\u4F1A\u8BDD\u4F1A\u843D\u5230\u300C\u8BF7\u9009\u62E9\u6A21\u578B\u300D\uFF0C\u8BF7\u5230\u8BBE\u7F6E\u9875\u6539\u9ED8\u8BA4\u6A21\u578B\u3002` : issueNote(defaultIssue)
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-default-route-value", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: defaultIssue?.kind === "not-in-catalog" ? "danger" : "outline", children: [
        bindingsSnap.defaultModel?.provider || "\u672A\u8BBE\u7F6E",
        " / ",
        bindingsSnap.defaultModel?.model || "\u672A\u8BBE\u7F6E"
      ] }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-binding-desk", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gmc-board-rail", "aria-label": "\u9884\u8BBE\u8DEF\u7531\u5217\u8868", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-board-rail-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4F1A\u8BDD\u5165\u53E3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              bindingsSnap.boards.length,
              " \u6761\u8DEF\u7531"
            ] })
          ] }),
          dirtyPresets.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: "warning", children: [
            dirtyPresets.length,
            " \u672A\u4FDD\u5B58"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-board-list", children: bindingsSnap.boards.map((row) => {
          const draft = drafts[row.preset] || { provider: "", model: "", reasoningEffort: "" };
          const eff = bindingsSnap.bindings[row.preset];
          const bound = !!eff;
          const effRow = bound ? { provider: eff.provider, model: eff.model, reasoningEffort: eff.reasoningEffort || "" } : null;
          const rowDirty = incomplete(draft) || JSON.stringify(effRow ? normRow(effRow) : null) !== JSON.stringify(normRow(draft));
          const issue = rowDirty ? void 0 : issues.find((item) => item.preset === row.preset);
          const invalid = issue?.kind === "not-in-catalog";
          const active = selectedRow?.preset === row.preset;
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: `gmc-board-item${active ? " is-active" : ""}${rowDirty ? " is-dirty" : ""}${invalid ? " is-invalid" : ""}`,
              "aria-pressed": active,
              onClick: () => setSelectedPreset(row.preset),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-board-glyph", "aria-hidden": "true", children: presetDisplayName(row).slice(0, 1) }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-board-item-copy", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: presetDisplayName(row) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: rowDirty ? "\u6709\u5C1A\u672A\u5E94\u7528\u7684\u4FEE\u6539" : bound ? `${eff.provider} / ${eff.model}` : "\u8DDF\u968F\u5168\u5C40\u9ED8\u8BA4" })
                ] }),
                rowDirty ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gmc-board-flag is-dirty", title: "\u672A\u4FDD\u5B58" }) : invalid ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "gmc-board-flag is-invalid", title: "\u7ED1\u5B9A\u5931\u6548" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: `gmc-board-flag${bound ? " is-bound" : ""}`, title: bound ? "\u5DF2\u5355\u72EC\u7ED1\u5B9A" : "\u8DDF\u968F\u9ED8\u8BA4" })
              ]
            },
            row.preset
          );
        }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gmc-binding-editor", "aria-label": "\u7F16\u8F91\u6240\u9009\u677F\u5757\u8DEF\u7531", children: selectedRow ? renderEditor(selectedRow) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u5F53\u524D\u6CA1\u6709\u53EF\u7BA1\u7406\u7684\u9884\u8BBE\u3002" }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-savebar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: dirtyPresets.length ? `${dirtyPresets.length} \u9879\u66F4\u6539\u5F85\u4FDD\u5B58` : "\u6240\u6709\u677F\u5757\u8DEF\u7531\u5747\u5DF2\u751F\u6548" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: incompleteCount ? `\u8FD8\u6709 ${incompleteCount} \u9879\u4F9B\u5E94\u5546\u6216\u6A21\u578B\u6CA1\u586B\u5168\uFF0C\u8865\u5168\u6216\u64A4\u9500\u540E\u624D\u80FD\u4FDD\u5B58\u3002` : dirtyPresets.length ? "\u4FDD\u5B58\u540E\uFF0C\u65B0\u4F1A\u8BDD\u6309\u8FD9\u91CC\u7684\u6A21\u578B\u542F\u52A8\uFF1B\u4F1A\u8BDD\u5185\u624B\u9009\u4ECD\u4F18\u5148\u3002" : "\u9009\u62E9\u5DE6\u4FA7\u677F\u5757\u5373\u53EF\u8C03\u6574\uFF0C\u6BCF\u9879\u66F4\u6539\u5148\u7559\u5728\u8349\u7A3F\u4E2D\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", onClick: save, disabled: busy || dirtyPresets.length === 0 || incompleteCount > 0, children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : incompleteCount ? "\u5148\u8865\u5168" : dirtyPresets.length ? `\u4FDD\u5B58\u66F4\u6539\uFF08${dirtyPresets.length}\uFF09` : "\u5DF2\u4FDD\u5B58" }),
      msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-save-message", children: msg })
    ] })
  ] });
}
function CapabilitiesTab({ engines, caps, onChanged }) {
  const [editing, setEditing] = (0, import_react.useState)("");
  const [draft, setDraft] = (0, import_react.useState)({ engine: "", model: "" });
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [msg, setMsg] = (0, import_react.useState)("");
  const [catalogSearch, setCatalogSearch] = (0, import_react.useState)("");
  const [catalogKind, setCatalogKind] = (0, import_react.useState)("all");
  const [catalogEngine, setCatalogEngine] = (0, import_react.useState)("all");
  const [view, setView] = (0, import_react.useState)("capabilities");
  const setDraftPatch = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const modelGroups = engines.map((engine) => ({ engine, models: engine.models || [] })).filter((group) => group.models.length > 0);
  const catalogKinds = Array.from(new Set(modelGroups.flatMap((group) => group.models.map((model) => model.kind || "llm"))));
  const catalogQuery = catalogSearch.trim().toLowerCase();
  const filteredModelGroups = modelGroups.filter((group) => catalogEngine === "all" || group.engine.id === catalogEngine).map((group) => ({
    ...group,
    models: group.models.filter((model) => {
      const kind = model.kind || "llm";
      if (catalogKind !== "all" && kind !== catalogKind) return false;
      if (!catalogQuery) return true;
      return `${model.id} ${model.label || ""} ${group.engine.label} ${group.engine.id}`.toLowerCase().includes(catalogQuery);
    })
  })).filter((group) => group.models.length > 0);
  const catalogVisibleCount = filteredModelGroups.reduce((sum, group) => sum + group.models.length, 0);
  const catalogTotalCount = modelGroups.reduce((sum, group) => sum + group.models.length, 0);
  const boundByModel = /* @__PURE__ */ new Map();
  for (const capability of CAPABILITIES) {
    const row = caps?.[capability.id];
    if (!row?.engine || !row?.model) continue;
    const key = `${row.engine}\0${row.model}`;
    const labels = boundByModel.get(key) || [];
    labels.push(capability.label);
    boundByModel.set(key, labels);
  }
  const startEdit = (capId) => {
    const cur = caps?.[capId] || {};
    setEditing(capId);
    setDraft({ engine: cur.engine || "", model: cur.model || "" });
    setMsg("");
  };
  const save = async (capId) => {
    if (!draft.engine || !draft.model) {
      setMsg("\u8BF7\u5148\u9009\u5F15\u64CE\u548C\u6A21\u578B\u518D\u4FDD\u5B58");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await rpc("setCapability", { capability: capId, engine: draft.engine, model: draft.model });
      setEditing("");
      setMsg(`${capId} \u5DF2\u7ED1\u5B9A ${draft.engine} / ${draft.model}`);
      onChanged();
    } catch (e) {
      setMsg(`\u4FDD\u5B58\u5931\u8D25\uFF1A${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const boundCount = Object.values(caps || {}).filter((row) => row?.engine && row?.model).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-models-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-subnav-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-subnav", role: "tablist", "aria-label": "\u6A21\u578B\u5DE5\u4F5C\u533A", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": view === "capabilities", className: view === "capabilities" ? "is-active" : "", onClick: () => setView("capabilities"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u80FD\u529B\u8DEF\u7531" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            boundCount,
            " / ",
            CAPABILITIES.length,
            " \u5DF2\u7ED1\u5B9A"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": view === "catalog", className: view === "catalog" ? "is-active" : "", onClick: () => setView("catalog"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6A21\u578B\u76EE\u5F55" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            catalogTotalCount,
            " \u4E2A\u6A21\u578B"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-subnav-hint", children: view === "capabilities" ? "\u9009\u62E9\u670D\u52A1\u7531\u8C01\u63D0\u4F9B" : "\u67E5\u627E\u5F15\u64CE\u5F53\u524D\u53EF\u7528\u7684\u6A21\u578B" })
    ] }),
    msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-feedback", role: "status", children: msg }),
    view === "capabilities" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-capability-board", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-panel-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u80FD\u529B\u8DEF\u7531" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6BCF\u9879\u80FD\u529B\u72EC\u7ACB\u9009\u62E9\u5F15\u64CE\u4E0E\u6A21\u578B\uFF0C\u4FDD\u5B58\u540E\u7ACB\u5373\u751F\u6548\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-panel-side", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { tone: boundCount === CAPABILITIES.length ? "info" : "warning", children: [
          boundCount,
          " / ",
          CAPABILITIES.length,
          " \u5DF2\u7ED1\u5B9A"
        ] }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-capability-grid", children: CAPABILITIES.map((cap) => {
        const cur = caps?.[cap.id] || {};
        const editingThis = editing === cap.id;
        const pool = engines.find((engine) => engine.id === draft.engine)?.models || [];
        const filtered = pool.filter((model) => (model.kind || "llm") === cap.kind);
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-capability-card${cur.engine ? " is-bound" : " is-unbound"}${editingThis ? " is-editing" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-main", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-capability-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconDataOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-copy", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: cap.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: cap.hint })
              ] }),
              !editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `gmc-route-value${cur.engine ? "" : " is-empty"}`, children: cur.engine ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: cur.engine }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: cur.model || "\uFF08\u672A\u9009\u6A21\u578B\uFF09" })
              ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5C1A\u672A\u7ED1\u5B9A" }) })
            ] }),
            !editingThis ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => startEdit(cap.id), children: "\u7ED1\u5B9A" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-actions", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy || !draft.engine || !draft.model, onClick: () => void save(cap.id), children: "\u4FDD\u5B58" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => {
                setEditing("");
                setMsg("");
              }, children: "\u53D6\u6D88" })
            ] })
          ] }),
          editingThis && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-capability-editor", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u5F15\u64CE" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                Select,
                {
                  ariaLabel: `${cap.label}\u5F15\u64CE`,
                  value: draft.engine,
                  onChange: (v) => setDraftPatch({ engine: v, model: "" }),
                  options: [{ value: "", label: "\uFF08\u672A\u7ED1\u5B9A\uFF09" }, ...engines.filter((engine) => engine.enabled).map((engine) => ({ value: engine.id, label: engine.label }))]
                }
              )
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-field", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
                "\u6A21\u578B \xB7 ",
                cap.kind,
                " \u7C7B",
                pool.length ? `\uFF08${filtered.length} / ${pool.length} \u5339\u914D\uFF09` : " \xB7 \u8BF7\u5148\u6D4B\u8BD5\u8FDE\u63A5\u6216\u5237\u65B0\u76EE\u5F55"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                ModelPicker,
                {
                  ariaLabel: `${cap.label}\u6A21\u578B`,
                  value: draft.model,
                  models: filtered.map((model) => ({ id: model.id, label: model.id })),
                  providerId: draft.engine,
                  onChange: (v) => setDraftPatch({ model: v })
                }
              )
            ] })
          ] })
        ] }, cap.id);
      }) })
    ] }),
    view === "catalog" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-catalog-panel", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-panel-head gmc-catalog-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u6A21\u578B\u76EE\u5F55" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6309\u540D\u79F0\u3001\u7528\u9014\u6216\u5F15\u64CE\u6536\u7A84\u8303\u56F4\uFF1B\u6B63\u5728\u63D0\u4F9B\u7684\u80FD\u529B\u4F1A\u76F4\u63A5\u6807\u5728\u6A21\u578B\u4E0A\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
          catalogVisibleCount,
          " / ",
          catalogTotalCount,
          " \u4E2A\u6A21\u578B"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-catalog-toolbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-catalog-search", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSearchOutlineRegular, { size: 15 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: catalogSearch, onChange: (event) => setCatalogSearch(event.target.value), placeholder: "\u641C\u7D22\u6A21\u578B\u540D\u3001\u6807\u7B7E\u6216\u5F15\u64CE", "aria-label": "\u641C\u7D22\u6A21\u578B\u76EE\u5F55" }),
          catalogSearch && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", onClick: () => setCatalogSearch(""), "aria-label": "\u6E05\u9664\u6A21\u578B\u641C\u7D22", children: "\xD7" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-filter-row", role: "group", "aria-label": "\u6309\u6A21\u578B\u7528\u9014\u7B5B\u9009", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u7528\u9014" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogKind === "all" ? "is-active" : "", onClick: () => setCatalogKind("all"), children: "\u5168\u90E8" }),
          catalogKinds.map((kind) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogKind === kind ? "is-active" : "", onClick: () => setCatalogKind(kind), children: (KIND_META[kind] || { label: kind }).label }, kind))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-filter-row", role: "group", "aria-label": "\u6309\u5F15\u64CE\u7B5B\u9009", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F15\u64CE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogEngine === "all" ? "is-active" : "", onClick: () => setCatalogEngine("all"), children: "\u5168\u90E8" }),
          modelGroups.map(({ engine }) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: catalogEngine === engine.id ? "is-active" : "", onClick: () => setCatalogEngine(engine.id), children: engine.label }, engine.id))
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-groups", children: filteredModelGroups.map(({ engine, models }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-model-group", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-model-group-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-engine", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 15 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-engine-title", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: engine.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: engine.isLocal ? "\u672C\u5730" : "\u4E91\u7AEF" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusLine, { status: engine.status })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-count", children: [
            models.length,
            " \u4E2A\u6A21\u578B"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-card-grid", children: models.map((model) => {
          const kind = model.kind || "llm";
          const meta = KIND_META[kind] || { label: kind, color: "var(--dsw-alias-label-secondary)" };
          const boundCapabilities = boundByModel.get(`${engine.id}\0${model.id}`) || [];
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-model-card is-kind-${kind}${boundCapabilities.length ? " is-bound" : ""}`, title: `${engine.label} \xB7 ${model.id}`, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-model-card-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: model.id }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: meta.label })
            ] }),
            model.label && model.label !== model.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-model-label", children: model.label }),
            boundCapabilities.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-model-card-foot", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-model-bound", children: [
              "\u6B63\u5728\u63D0\u4F9B ",
              boundCapabilities.join(" \xB7 ")
            ] }) })
          ] }, model.id);
        }) })
      ] }, engine.id)) }),
      filteredModelGroups.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-empty-state", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLayersOutlineRegular, { size: 22 }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelGroups.length ? "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u6A21\u578B" : "\u8FD8\u6CA1\u6709\u53EF\u7528\u7684\u6A21\u578B\u76EE\u5F55" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: modelGroups.length ? "\u6362\u4E2A\u5173\u952E\u8BCD\uFF0C\u6216\u6E05\u9664\u7528\u9014 / \u5F15\u64CE\u7B5B\u9009\u3002" : "\u524D\u5F80\u300C\u5F15\u64CE\u7BA1\u7406\u300D\uFF0C\u6D4B\u8BD5\u8FDE\u63A5\u6216\u5237\u65B0\u6A21\u578B\u76EE\u5F55\u540E\u518D\u56DE\u6765\u7ED1\u5B9A\u3002" })
        ] }),
        modelGroups.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => {
          setCatalogSearch("");
          setCatalogKind("all");
          setCatalogEngine("all");
        }, children: "\u6E05\u9664\u7B5B\u9009" })
      ] })
    ] })
  ] });
}
function EnginesTab({ engines, keyFlags, providers, onChanged, surface = "engines", refreshSignal = 0, onRuntimeSummary }) {
  const isRuntime = surface === "runtime";
  const [busyId, setBusyId] = (0, import_react.useState)("");
  const [pendingDeleteId, setPendingDeleteId] = (0, import_react.useState)("");
  const [msg, setMsg] = (0, import_react.useState)("");
  const [urlDrafts, setUrlDrafts] = (0, import_react.useState)({});
  const [keyDrafts, setKeyDrafts] = (0, import_react.useState)({});
  const [keyOpen, setKeyOpen] = (0, import_react.useState)({});
  const [customForm, setCustomForm] = (0, import_react.useState)({ name: "", baseUrl: "", apiKey: "" });
  const [localRows, setLocalRows] = (0, import_react.useState)([]);
  const [probeFailed, setProbeFailed] = (0, import_react.useState)(false);
  const [xaiAuth, setXaiAuth] = (0, import_react.useState)(null);
  const [whirl, setWhirl] = (0, import_react.useState)(null);
  const [comfy, setComfy] = (0, import_react.useState)(null);
  const [breeze, setBreeze] = (0, import_react.useState)(null);
  const [llama, setLlama] = (0, import_react.useState)(null);
  const [llamaProfile, setLlamaProfile] = (0, import_react.useState)("qwen35");
  const [qwenox, setQwenox] = (0, import_react.useState)(null);
  const [view, setView] = (0, import_react.useState)(isRuntime ? "local" : "connections");
  const [engineQuery, setEngineQuery] = (0, import_react.useState)("");
  const [selectedEngineId, setSelectedEngineId] = (0, import_react.useState)("");
  const probe = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("probeLocal");
      setLocalRows(v.local || []);
      setProbeFailed(false);
    } catch {
      setProbeFailed(true);
    }
  }, []);
  const pullWhirl = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("whirlStatus");
      setWhirl(v);
    } catch {
      setWhirl({ fetchFailed: true });
    }
  }, []);
  const pullComfy = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("comfyStatus");
      setComfy(v);
    } catch {
      setComfy({ fetchFailed: true });
    }
  }, []);
  const pullBreeze = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("breezeStatus");
      setBreeze(v);
    } catch {
      setBreeze({ fetchFailed: true });
    }
  }, []);
  const pullLlama = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("llamaStatus");
      setLlama(v);
    } catch {
      setLlama({ fetchFailed: true });
    }
  }, []);
  const pullQwenox = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("qwenoxStatus");
      setQwenox(v);
    } catch {
      setQwenox({ fetchFailed: true });
    }
  }, []);
  const [onDemand, setOnDemand] = (0, import_react.useState)(null);
  const pullOnDemand = (0, import_react.useCallback)(async () => {
    try {
      const v = await rpc("localEnginesStatus");
      setOnDemand(Array.isArray(v?.engines) ? v.engines : []);
    } catch {
      setOnDemand({ fetchFailed: true });
    }
  }, []);
  (0, import_react.useEffect)(() => {
    setView(isRuntime ? "local" : "connections");
  }, [isRuntime]);
  (0, import_react.useEffect)(() => {
    if (!isRuntime) return;
    void probe();
    void pullWhirl();
    void pullComfy();
    void pullBreeze();
    void pullLlama();
    void pullQwenox();
    void pullOnDemand();
  }, [isRuntime, refreshSignal, probe, pullWhirl, pullComfy, pullBreeze, pullLlama, pullQwenox, pullOnDemand]);
  (0, import_react.useEffect)(() => {
    if (isRuntime) return;
    rpc("xaiAuthStatus").then((v) => setXaiAuth(v)).catch(() => {
    });
  }, [isRuntime]);
  (0, import_react.useEffect)(() => {
    if (!engines.length) {
      setSelectedEngineId("");
      return;
    }
    setSelectedEngineId((current) => {
      if (current && engines.some((engine) => engine.id === current)) return current;
      return engines.find((engine) => engine.enabled && engine.status?.connected)?.id || engines[0].id;
    });
  }, [engines]);
  const act = async (id, endpoint, extra = {}, note) => {
    setBusyId(id + endpoint);
    setMsg("");
    let ok = false;
    try {
      await rpc(endpoint, { id, ...extra });
      ok = true;
      if (note) setMsg(note);
      onChanged();
    } catch (e) {
      setMsg(`${id}: ${e?.message || e}`);
      onChanged();
    } finally {
      setBusyId("");
    }
    return ok;
  };
  const needsKey = (e) => ["xai", "deepseek", "glm", "opencode-go", "mimo", "custom"].includes(e.type);
  const customs = engines.filter((e) => e.type === "custom");
  const routeOf = (e) => providers.find((p) => p.id === e.id || p.id === e.id + "-account");
  const localRunning = [whirl, comfy, breeze, llama, qwenox].filter((row) => row?.running).length;
  const onDemandRows = Array.isArray(onDemand) ? onDemand : [];
  const onDemandRunning = onDemandRows.filter((row) => row?.ready).length;
  (0, import_react.useEffect)(() => {
    if (isRuntime) onRuntimeSummary?.(localRunning + onDemandRunning);
  }, [isRuntime, localRunning, onDemandRunning, onRuntimeSummary]);
  const selectedEngine = engines.find((engine) => engine.id === selectedEngineId) || engines[0];
  const engineQueryText = engineQuery.trim().toLowerCase();
  const visibleEngines = engines.filter((engine) => !engineQueryText || `${engine.label} ${engine.id} ${engine.type}`.toLowerCase().includes(engineQueryText));
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: `gmc-stack gmc-engine-stack${isRuntime ? " gmc-runtime-page" : ""}`, children: [
    !isRuntime && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-subnav-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-subnav", role: "tablist", "aria-label": "\u5F15\u64CE\u5DE5\u4F5C\u533A", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": view === "connections", className: view === "connections" ? "is-active" : "", onClick: () => setView("connections"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FDE\u63A5\u4E0E\u51ED\u636E" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            engines.filter((engine) => engine.status?.connected).length,
            " / ",
            engines.length,
            " \u5728\u7EBF"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", { type: "button", role: "tab", "aria-selected": view === "custom", className: view === "custom" ? "is-active" : "", onClick: () => setView("custom"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u81EA\u5B9A\u4E49" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
            customs.length,
            " \u4E2A\u7AEF\u70B9"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 12 }), onClick: () => void onChanged(), children: "\u5237\u65B0\u8FDE\u63A5" })
    ] }),
    msg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-feedback", role: "status", children: msg }),
    view === "connections" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-console", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "gmc-engine-rail", "aria-label": "\u5F15\u64CE\u5217\u8868", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-engine-rail-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FDE\u63A5\u76EE\u5F55" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              engines.length,
              " \u4E2A\u5F15\u64CE"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-engine-search", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSearchOutlineRegular, { size: 14 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: engineQuery, onChange: (event) => setEngineQuery(event.target.value), placeholder: "\u67E5\u627E\u5F15\u64CE", "aria-label": "\u67E5\u627E\u5F15\u64CE" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-list", children: [
          visibleEngines.map((engine) => {
            const online = !!engine.status?.connected;
            const active = selectedEngine?.id === engine.id;
            return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                type: "button",
                className: `gmc-engine-list-item${active ? " is-active" : ""}${online ? " is-online" : ""}`,
                "aria-pressed": active,
                onClick: () => setSelectedEngineId(engine.id),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-list-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 14 }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-engine-list-copy", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: engine.label }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                      engine.type,
                      " \xB7 ",
                      engine.isLocal ? "\u672C\u5730" : "\u4E91\u7AEF"
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-engine-list-state", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: online ? "done" : "idle", size: 6 }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: online ? `${engine.models?.length || 0} \u6A21\u578B` : engine.enabled ? "\u5F85\u8FDE\u63A5" : "\u5DF2\u505C\u7528" })
                  ] })
                ]
              },
              engine.id
            );
          }),
          !visibleEngines.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-engine-list-empty", children: "\u6CA1\u6709\u5339\u914D\u7684\u5F15\u64CE" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { className: "gmc-engine-inspector", "aria-label": "\u6240\u9009\u5F15\u64CE\u914D\u7F6E", children: selectedEngine ? (() => {
        const e = selectedEngine;
        const urlDraft = urlDrafts[e.id] ?? e.baseUrl;
        const dirtyUrl = urlDraft !== e.baseUrl;
        const busy = busyId !== "";
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-engine-card gmc-engine-inspector-card${e.enabled ? e.status?.connected ? " is-online" : " is-idle" : " is-disabled"}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-card-head gmc-engine-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-engine-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconSettingsOutlineRegular, { size: 14 }) }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-card-title", children: e.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Tag, { children: [
                    e.type,
                    e.isLocal ? " \xB7 \u672C\u5730" : " \xB7 \u4E91\u7AEF"
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StatusLine, { status: e.status })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-switch", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u542F\u7528" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Switch, { checked: !!e.enabled, label: `${e.label} \u542F\u7528`, disabled: busy, onChange: (v) => void act(e.id, "saveEngine", { enabled: v }, void 0) })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-address", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Input,
              {
                value: urlDraft,
                onChange: (ev) => setUrlDrafts((p) => ({ ...p, [e.id]: ev.target.value })),
                className: "gmc-input",
                "aria-label": `${e.label} \u5730\u5740`
              }
            ),
            dirtyUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy, onClick: () => void act(e.id, "saveEngine", { baseUrl: urlDraft }, "\u5730\u5740\u5DF2\u4FDD\u5B58").then(() => setUrlDrafts((p) => ({ ...p, [e.id]: urlDraft }))), children: "\u5B58\u5730\u5740" })
          ] }),
          e.type === "glm" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginBottom: h(6) }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u7AEF\u70B9\uFF1A" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                variant: e.baseUrl.indexOf("/coding/") > 0 ? "outline" : "primary",
                disabled: busy,
                onClick: () => void act(e.id, "saveEngine", { baseUrl: "https://open.bigmodel.cn/api/paas/v4" }, "\u6807\u51C6\u7AEF\u70B9"),
                children: "\u6807\u51C6"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                variant: e.baseUrl.indexOf("/coding/") > 0 ? "primary" : "outline",
                disabled: busy,
                onClick: () => void act(e.id, "saveEngine", { baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4" }, "\u7F16\u7801\u5957\u9910\u7AEF\u70B9"),
                children: "\u7F16\u7801\u5957\u9910"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "testEngine", {}, void 0), children: busyId === e.id + "testEngine" ? "\u6D4B\u8BD5\u4E2D\u2026" : "\u6D4B\u8BD5\u8FDE\u63A5" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "refreshEngine", {}, "\u5DF2\u62C9\u53D6\u76EE\u5F55"), children: "\u5237\u65B0\u76EE\u5F55" }),
            e.defaultModel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "gmc-dim", children: [
              "\u9ED8\u8BA4\u6A21\u578B ",
              e.defaultModel
            ] }),
            needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => setKeyOpen((p) => ({ ...p, [e.id]: !p[e.id] })), children: [
              "Key \xB7 ",
              keyFlags[e.id] ? "\u5DF2\u8BBE\u7F6E" : "\u672A\u8BBE\u7F6E"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-engine-facts", "aria-label": "\u5F15\u64CE\u6458\u8981", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FDE\u63A5\u7C7B\u578B" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: e.isLocal ? "\u672C\u5730\u670D\u52A1" : "\u4E91\u7AEF\u63A5\u53E3" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u9ED8\u8BA4\u6A21\u578B" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { title: e.defaultModel || "\u672A\u6307\u5B9A", children: e.defaultModel || "\u672A\u6307\u5B9A" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u51ED\u636E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: needsKey(e) ? keyFlags[e.id] ? "\u5DF2\u7531\u5BBF\u4E3B\u6258\u7BA1" : "\u5C1A\u672A\u8BBE\u7F6E" : e.isLocal ? "\u672C\u5730\u670D\u52A1\u514D Key" : "\u7531\u5BF9\u8BDD\u8DEF\u7531\u6258\u7BA1" })
            ] })
          ] }),
          (() => {
            const route = routeOf(e);
            if (!route) return null;
            return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-dim gmc-engine-route-note", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
              " \u5BF9\u8BDD\u8DEF\u7531 ",
              route.id,
              " \xB7 ",
              route.models.length,
              " \u6A21\u578B\u5728\u7EBF\uFF08\u677F\u5757\u7ED1\u5B9A\u4E0B\u62C9\u540C\u6E90\uFF0C\u4F1A\u8BDD\u5DF2\u53EF\u76F4\u63A5\u7528\uFF09",
              e.type === "deepseek" ? " \xB7 \u8D26\u53F7\u8DEF\u7531\u514D Key\uFF0C\u4E0B\u65B9\u76F4\u8FDE Key \u4EC5\u79BB\u7EBF\u6D4B\u8BD5/\u5176\u4ED6\u7528\u9014" : ""
            ] });
          })(),
          e.id === "xai" && xaiAuth && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim gmc-engine-route-note", children: xaiAuth.mode === "subscription-oauth" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: "done", size: 6 }),
            " \u8BA2\u9605 OAuth \u5DF2\u5C31\u7EEA\uFF08dsh-xai-oauth \u63D2\u4EF6\u6258\u7BA1\uFF0C\u81EA\u52A8\u7EED\u671F\uFF09",
            xaiAuth.expiresAt ? ` \xB7 \u4EE4\u724C\u6709\u6548\u671F\u81F3 ${new Date(xaiAuth.expiresAt).toLocaleString()}` : ""
          ] }) : xaiAuth.mode === "api-key" ? "API Key \u6A21\u5F0F\uFF08\u9762\u677F\u624B\u8D34\uFF09" : xaiAuth.mode === "env" ? "XAI_API_KEY \u73AF\u5883\u53D8\u91CF\u6A21\u5F0F" : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: "\u672A\u63A5\u5165\u3002\u8BF7\u7528 SuperGrok / X Premium \u8BA2\u9605\u767B\u5F55\uFF1A\u8BBE\u7F6E \u2192 \u6A21\u578B\u63D0\u4F9B\u65B9 \u2192 xAI\uFF08Grok/X\uFF09\uFF1B\u6216\u5728\u4E0B\u65B9\u624B\u8D34 API Key" }) }),
          keyOpen[e.id] && needsKey(e) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), marginTop: h(6) }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Input,
              {
                type: "password",
                value: keyDrafts[e.id] ?? "",
                onChange: (ev) => setKeyDrafts((p) => ({ ...p, [e.id]: ev.target.value })),
                placeholder: keyFlags[e.id] ? "\u5DF2\u4FDD\u5B58\uFF08\u8F93\u5165\u65B0\u503C\u8986\u76D6\uFF09" : "\u7C98\u8D34 API Key",
                className: "gmc-input",
                "aria-label": `${e.label} API Key`
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", disabled: busy || !(keyDrafts[e.id] ?? "").trim(), onClick: () => void act(e.id, "setKey", { engine: e.id, key: (keyDrafts[e.id] ?? "").trim() }, "Key \u5DF2\u4FDD\u5B58\uFF08\u51ED\u636E\u4F53\u7CFB\u6258\u7BA1\uFF09").then((ok) => {
              if (ok) setKeyDrafts((p) => ({ ...p, [e.id]: "" }));
            }), children: "\u5B58 Key" }),
            keyFlags[e.id] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void act(e.id, "setKey", { engine: e.id, key: "" }, "Key \u5DF2\u6E05\u9664"), children: "\u6E05\u9664" })
          ] })
        ] });
      })() : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-engine-inspector-empty", children: "\u9009\u62E9\u4E00\u4E2A\u5F15\u64CE\u67E5\u770B\u8FDE\u63A5\u4E0E\u51ED\u636E\u3002" }) })
    ] }) }),
    view === "custom" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "gmc-card gmc-wide-card gmc-custom-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-panel-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6DFB\u52A0\u81EA\u5B9A\u4E49\u5F15\u64CE" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u63A5\u5165 OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u51ED\u636E\u7531\u5BBF\u4E3B\u6258\u7BA1\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-grid3", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u540D\u79F0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.name, onChange: (e) => setCustomForm((p) => ({ ...p, name: e.target.value })), placeholder: "\u4F8B\u5982\uFF1A\u5B9E\u9A8C\u5BA4\u96C6\u7FA4", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE\u540D\u79F0" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "\u670D\u52A1\u5730\u5740" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { value: customForm.baseUrl, onChange: (e) => setCustomForm((p) => ({ ...p, baseUrl: e.target.value })), placeholder: "https://\u2026/v1", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE\u670D\u52A1\u5730\u5740" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "gmc-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: "API Key\uFF08\u53EF\u7A7A\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Input, { type: "password", value: customForm.apiKey, onChange: (e) => setCustomForm((p) => ({ ...p, apiKey: e.target.value })), placeholder: "\u7C98\u8D34\u51ED\u636E", className: "gmc-input", "aria-label": "\u81EA\u5B9A\u4E49\u5F15\u64CE API Key" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-panel-actions", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        import_dsh_client_ui_primitives.Button,
        {
          size: "sm",
          disabled: busyId !== "" || !customForm.name || !customForm.baseUrl,
          onClick: () => void act("custom", "addCustomEngine", { ...customForm }, "\u5DF2\u6DFB\u52A0").then(() => setCustomForm({ name: "", baseUrl: "", apiKey: "" })),
          children: "\u6DFB\u52A0"
        }
      ) }),
      customs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(8), gap: h(6) }, children: customs.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(6), alignItems: "center" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: c.label }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: c.baseUrl }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            size: "sm",
            variant: "outline",
            disabled: busyId !== "",
            onClick: () => {
              if (pendingDeleteId !== c.id) {
                setPendingDeleteId(c.id);
                return;
              }
              setPendingDeleteId("");
              void act(c.id, "removeCustomEngine", {}, "\u5DF2\u5220\u9664");
            },
            children: pendingDeleteId === c.id ? "\u786E\u8BA4\u5220\u9664" : "\u5220\u9664"
          }
        )
      ] }, c.id)) })
    ] }),
    view === "local" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-overview", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-overview-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "LOCAL RUNTIME / \u672C\u673A\u8FD0\u884C\u53F0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: "\u672C\u5730\u8FDB\u7A0B" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u6309\u7528\u9014\u627E\u670D\u52A1\uFF0C\u7528\u524D\u542F\u52A8\uFF0C\u7528\u5B8C\u5373\u505C\u3002\u6D4B\u8BD5\u8FDE\u63A5\u4E0D\u4F1A\u81EA\u52A8\u62C9\u8D77\u8FDB\u7A0B\uFF1B\u542F\u52A8\u51B2\u7A81\u4F1A\u76F4\u63A5\u8BF4\u660E\u539F\u56E0\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-overview-side", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-overview-stats", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                localRunning + onDemandRunning,
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: " / 7" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8FD0\u884C\u4E2D" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: 7 - localRunning - onDemandRunning }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F85\u673A" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
                "10",
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("small", { children: " \u5206\u949F" })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u68C0\u7D22\u7A7A\u95F2\u81EA\u505C" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-overview-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 12 }), onClick: () => {
              void probe();
              void pullWhirl();
              void pullComfy();
              void pullBreeze();
              void pullLlama();
              void pullQwenox();
              void pullOnDemand();
            }, children: "\u5237\u65B0\u72B6\u6001" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void probe(), children: "\u7AEF\u53E3\u63A2\u6D3B" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-lane-head gmc-runtime-lane-dialogue", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5BF9\u8BDD\u5F15\u64CE" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u9009\u6863\u3001\u542F\u52A8\u3001\u5F00\u59CB\u5BF9\u8BDD" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u4E09\u4E2A\u670D\u52A1\u5171\u7528\u672C\u673A\u5185\u5B58\uFF0C\u540C\u4E00\u65F6\u95F4\u6309\u4E92\u65A5\u89C4\u5219\u8FD0\u884C\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-lane-head gmc-runtime-lane-side", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u751F\u6210 \xB7 \u8BED\u97F3 \xB7 \u68C0\u7D22" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u521B\u4F5C\u4E0E\u68C0\u7D22\u670D\u52A1" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u91CD\u578B\u751F\u6210\u624B\u52A8\u542F\u505C\uFF0C\u5411\u91CF\u4E0E\u7CBE\u6392\u7531\u68C0\u7D22\u6309\u9700\u5524\u9192\u3002" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-qwenox${qwenox?.ready ? " is-live" : qwenox?.running ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "Q" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5BF9\u8BDD\u8DEF\u7531 \xB7 8731" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Qwenox" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-runtime-controls", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || !!(qwenox && qwenox.ready), onClick: () => {
                setBusyId("qwenox-start");
                rpc("qwenoxStart", {}).then((v) => setMsg(v.ok ? `Qwenox \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 ${v.facts && v.facts.served && v.facts.served[0] || v.profile}` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullQwenox();
                  void probe();
                });
              }, children: busyId === "qwenox-start" ? "\u542F\u52A8\u4E2D\uFF08Heretic 36GB\uFF0C\u81F3\u591A 10 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  className: "gmc-runtime-stop",
                  disabled: busyId !== "" || !(qwenox && qwenox.running),
                  onClick: () => {
                    setBusyId("qwenox-stop");
                    rpc("qwenoxStop").then((v) => setMsg(v.ok ? "Qwenox \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                      setBusyId("");
                      void pullQwenox();
                      void probe();
                    });
                  },
                  children: busyId === "qwenox-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullQwenox(), children: "\u5237\u65B0" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: qwenox?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : qwenox ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: qwenox.ready ? "done" : qwenox.running ? "ongoing" : "idle", size: 6 }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                qwenox.activeProfile || "qwenox",
                " \xB7 8731 \xB7 ",
                qwenox.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(qwenox.facts && qwenox.facts.served || []).join(", ")}\uFF09` : qwenox.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
              ] }),
              qwenox.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u5BF9\u8BDD\u8DEF\u7531 qwenox\uFF08qwen4-heretic\uFF09\u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 Qwenox \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002\u8DD1\u7684\u662F Heretic v3 UD-Q4_K_XL\uFF0836.2GB + 256K \u4E0A\u4E0B\u6587\uFF0CKV q8 \u5206\u9875\uFF09\uFF1A\u601D\u8003\u5F00\u5173\u8D70\u8BF7\u6C42\u4F53\u9876\u5C42 enable_thinking / reasoning_effort\uFF08\u9009\u63A8\u7406\u6863\u5373\u751F\u6548\uFF09\u3002\u4E0E Llama\uFF08\u5168\u90E8\u6863\u4F4D\uFF09/ WHIRL \u5185\u5B58\u4E92\u65A5\uFF08\u4E24\u4FA7\u542F\u52A8\u6309\u94AE\u90FD\u4F1A\u62E6\uFF1B35B \u7EA7\u4E24\u4EFD\u540C\u9A7B\u4F1A\u9876\u6EE1\u7269\u7406\u5185\u5B58\uFF09\uFF1B\u5F15\u64CE\u672C\u4F53 8730 + API 8731 \u53CC\u53E3\uFF0C\u505C\u6B62\u4F1A\u6574\u6811\u6E05\u3002\u5B9E\u6D4B\u540C\u6743\u91CD\u6BD4 Llama \u9884\u586B\u5FEB\u7EA6 2.2 \u500D\u3001\u751F\u6210\u5FEB\u7EA6 25%\u3002" })
            ] }),
            qwenox.paths && (!qwenox.paths.pkgExists || !qwenox.paths.bashExists || (qwenox.paths.profiles || []).some((p) => !p.modelExists)) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-warning", children: [
              !qwenox.paths.pkgExists ? `\u8FD0\u884C\u5305\u7F3A\u5931\uFF08${qwenox.paths.pkg}\uFF09` : "",
              !qwenox.paths.bashExists ? " bash.exe \u7F3A\u5931\uFF08\u8BBE GAEA_QWENOX_BASH\uFF09" : "",
              (qwenox.paths.profiles || []).filter((p) => !p.modelExists).map((p) => ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${p.model}\uFF09`).join("")
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-llama${llama?.ready ? " is-live" : llama?.running ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "L" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5BF9\u8BDD\u8DEF\u7531 \xB7 8124" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Llama" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-runtime-controls", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                MenuSelect,
                {
                  ariaLabel: "Llama \u6A21\u578B\u6863\u4F4D",
                  value: llamaProfile,
                  onChange: setLlamaProfile,
                  options: (llama && llama.profiles || [
                    { id: "qwen35", label: "qwen3.6-35b-a3b-mtp\uFF08\u81EA\u7BA1 llama\uFF09" },
                    { id: "qwen4", label: "qwen4-35b-a3b \u65E0\u9650\u5236 + MTP\uFF08\u81EA\u7BA1 llama\uFF09" }
                  ]).map((p) => ({ value: p.id, label: p.label }))
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || !!(llama && llama.ready), onClick: () => {
                setBusyId("llama-start");
                rpc("llamaStart", { profile: llamaProfile }).then((v) => setMsg(v.ok ? `Llama \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 ${v.facts && v.facts.served && v.facts.served[0] || v.profile}` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullLlama();
                  void probe();
                });
              }, children: busyId === "llama-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D 35B\uFF0C\u81F3\u591A 15 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  className: "gmc-runtime-stop",
                  disabled: busyId !== "" || !(llama && llama.running),
                  onClick: () => {
                    setBusyId("llama-stop");
                    rpc("llamaStop").then((v) => setMsg(v.ok ? "Llama \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                      setBusyId("");
                      void pullLlama();
                      void probe();
                    });
                  },
                  children: busyId === "llama-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullLlama(), children: "\u5237\u65B0" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: llama?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : llama ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: llama.ready ? "done" : llama.running ? "ongoing" : "idle", size: 6 }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                llama.activeProfile || llamaProfile || "llama",
                " \xB7 8124 \xB7 ",
                llama.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(llama.facts && llama.facts.served || []).join(", ")}\uFF09` : llama.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
              ] }),
              llama.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u5BF9\u8BDD\u8DEF\u7531 llama\uFF08qwen35 / qwen4\uFF09\u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 Llama \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002\u6362\u6863\u4F4D\u8981\u5148\u505C\u6B62\u518D\u542F\u52A8\uFF08\u540C\u7AEF\u53E3\u4E00\u6B21\u4E00\u4E2A\u6863\u4F4D\uFF09\u3002qwen35 \u7F3A\u7701\u4E0D\u601D\u8003\uFF08\u7ED1\u5B9A/\u9009\u6A21\u578B\u7ED9\u63A8\u7406\u6863\u624D\u601D\u8003\uFF09\uFF0Cqwen4 \u65E0\u9650\u5236\u7248\u601D\u8003\u539F\u751F\u3002qwen4 \u662F 42.8 GB + 256K \u4E0A\u4E0B\u6587\u7684\u5927\u6863\uFF08\u539F\u751F 1M \u5728\u672C\u673A\u88C5\u4E0D\u4E0B\uFF0C256K \u662F f16 KV \u4E0D\u964D\u8D28\u6700\u5927\u5B89\u5168\u6863\uFF09\uFF1Aqwen4 \u6863\u4E0E WHIRL\u3001\u5168\u90E8\u6863\u4F4D\u4E0E Qwenox \u5185\u5B58\u4E92\u65A5\uFF08\u4E24\u4FA7\u542F\u52A8\u6309\u94AE\u90FD\u4F1A\u62E6\uFF1Bqwen4 \u4E0E WHIRL \u540C\u9A7B\u4F1A\u9876\u6EE1\u7269\u7406\u5185\u5B58\uFF09\uFF0Cqwen35 \u6863\u7EA6 19 GB\u3001\u53EF\u4E0E WHIRL \u540C\u8DD1\u3002" })
            ] }),
            llama.paths && (!llama.paths.binExists || (llama.paths.profiles || []).some((p) => !p.modelExists)) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-warning", children: [
              !llama.paths.binExists ? `llama-server.exe \u7F3A\u5931\uFF08${llama.paths.bin}\uFF09` : "",
              (llama.paths.profiles || []).filter((p) => !p.modelExists).map((p) => ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${p.model}\uFF09`).join("")
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-whirl${whirl?.ready ? " is-live" : whirl?.running ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "W" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u672C\u5730\u5BF9\u8BDD \xB7 8126" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "WHIRL" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-runtime-controls", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || !!(whirl && whirl.ready), onClick: () => {
                setBusyId("whirl-start");
                rpc("whirlStart", { profile: "qwen35_whirl" }).then((v) => setMsg(v.ok ? `WHIRL \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09\xB7 \u670D\u52A1 qwen35_whirl` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullWhirl();
                  void probe();
                });
              }, children: busyId === "whirl-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D 35B\uFF0C\u81F3\u591A 5 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  className: "gmc-runtime-stop",
                  disabled: busyId !== "" || !(whirl && whirl.running),
                  onClick: () => {
                    setBusyId("whirl-stop");
                    rpc("whirlStop").then((v) => setMsg(v.ok ? "WHIRL \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                      setBusyId("");
                      void pullWhirl();
                      void probe();
                    });
                  },
                  children: busyId === "whirl-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullWhirl(), children: "\u5237\u65B0" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: whirl?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : whirl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: whirl.ready ? "done" : whirl.running ? "ongoing" : "idle", size: 6 }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "qwen35_whirl \xB7 8126 \xB7 ",
                whirl.ready ? `\u5DF2\u5C31\u7EEA\uFF08${(whirl.served || []).join(", ")}\uFF09` : whirl.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
              ] }),
              whirl.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u542F\u52A8\u540E\u5E38\u9A7B\u7EA6 40 GB \u5185\u5B58\u8DD1 35B\uFF08UMA \u663E\u5B58\u5373\u5185\u5B58\uFF1B\u5B9E\u6D4B\u89E3\u7801 75\u2013100 tok/s\u3001\u9884\u586B\u5145 1100\u20131500 tok/s\uFF09\u3002\u5BF9\u8BDD\u8DEF\u7531 whirl / qwen35_whirl \u5E38\u9A7B\u6A21\u578B\u9009\u62E9\u5668\u3001\u4E0E\u5F15\u64CE\u662F\u5426\u5728\u8DD1\u65E0\u5173\u2014\u2014\u7528 WHIRL \u524D\u5148\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u6CA1\u8D77\u5C31\u9009\u5B83\uFF0C\u5BF9\u8BDD\u4F1A\u62A5\u8FDE\u63A5\u9519\u8BEF\u3002\u5185\u5B58\u4E92\u65A5\uFF1A\u4E0E Qwenox\u3001\u4E0E Llama \u7684 qwen4 \u6863\u4E92\u62E6\uFF08\u4E24\u4EFD 35B \u7EA7\u540C\u9A7B\u4F1A\u9876\u6EE1\u7269\u7406\u5185\u5B58\uFF0C\u4E24\u4FA7\u542F\u52A8\u6309\u94AE\u90FD\u4F1A\u62E6\uFF09\uFF1BLlama \u7684 qwen35 \u6863\u7EA6 19 GB\uFF0C\u53EF\u4E0E WHIRL \u540C\u8DD1\u3002" })
            ] }),
            whirl.paths && (!whirl.paths.binExists || !whirl.paths.modelExists) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-warning", children: [
              !whirl.paths.binExists ? `whirl-server.exe \u7F3A\u5931\uFF08${whirl.paths.bin}\uFF09` : "",
              !whirl.paths.modelExists ? ` \u6863\u4F4D GGUF \u7F3A\u5931\uFF08${whirl.paths.model}\uFF09` : ""
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-comfy${comfy?.ready ? " is-live" : comfy?.running ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "C" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u751F\u56FE\u5DE5\u4F5C\u6D41 \xB7 8188" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "ComfyUI" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-runtime-controls", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || !!(comfy && comfy.ready), onClick: () => {
                setBusyId("comfy-start");
                rpc("comfyStart").then((v) => setMsg(v.ok ? `ComfyUI \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullComfy();
                  void probe();
                });
              }, children: busyId === "comfy-start" ? "\u542F\u52A8\u4E2D\uFF08ROCm \u521D\u59CB\u5316\uFF0C\u81F3\u591A 3 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  className: "gmc-runtime-stop",
                  disabled: busyId !== "" || !(comfy && comfy.running),
                  onClick: () => {
                    setBusyId("comfy-stop");
                    rpc("comfyStop").then((v) => setMsg(v.ok ? "ComfyUI \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                      setBusyId("");
                      void pullComfy();
                      void probe();
                    });
                  },
                  children: busyId === "comfy-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullComfy(), children: "\u5237\u65B0" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: comfy?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : comfy ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: comfy.ready ? "done" : comfy.running ? "ongoing" : "idle", size: 6 }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "comfyui \xB7 8188 \xB7 ",
                comfy.ready ? "\u5DF2\u5C31\u7EEA" : comfy.running ? "\u76D1\u542C\u4E2D\uFF0C\u521D\u59CB\u5316\u4E2D" : "\u672A\u8FD0\u884C"
              ] }),
              comfy.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u7ED8\u68A6 ComfyUI \u94FE\u7684\u5F15\u64CE\u4F4D\uFF1Az-image-turbo / krea2 \u4E24\u65CF\u5DE5\u4F5C\u6D41\uFF08\u7ED1\u5230\u751F\u56FE\u80FD\u529B\u5373\u8FDB\u7ED8\u68A6\uFF09\u3002\u542F\u52A8\u52A0\u8F7D ROCm PyTorch\uFF088060S iGPU\uFF09\u3002" })
            ] }),
            comfy.paths && (!comfy.paths.dirExists || !comfy.paths.pythonStandalone) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-warning", children: [
              !comfy.paths.dirExists ? `main.py \u7F3A\u5931\uFF08${comfy.paths.dir}\uFF09` : "",
              !comfy.paths.pythonStandalone ? " \u672A\u627E\u5230 standalone-env\uFF08ROCm\uFF09\uFF0C\u5C06\u7528\u7CFB\u7EDF Python\uFF08CPU-only\uFF09" : ""
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-breeze${breeze?.ready ? " is-live" : breeze?.running ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "B" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BED\u97F3\u5408\u6210 \xB7 8012" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Breeze TTS" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row gmc-runtime-controls", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || !!(breeze && breeze.ready), onClick: () => {
                setBusyId("breeze-start");
                rpc("breezeStart").then((v) => setMsg(v.ok ? `Breeze \u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                  setBusyId("");
                  void pullBreeze();
                  void probe();
                });
              }, children: busyId === "breeze-start" ? "\u542F\u52A8\u4E2D\uFF08\u52A0\u8F7D\u6A21\u578B\uFF0C\u81F3\u591A 2 \u5206\u949F\uFF09\u2026" : "\u542F\u52A8" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                import_dsh_client_ui_primitives.Button,
                {
                  size: "sm",
                  variant: "outline",
                  className: "gmc-runtime-stop",
                  disabled: busyId !== "" || !(breeze && breeze.running),
                  onClick: () => {
                    setBusyId("breeze-stop");
                    rpc("breezeStop").then((v) => setMsg(v.ok ? "Breeze \u5DF2\u505C\u6B62" : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                      setBusyId("");
                      void pullBreeze();
                      void probe();
                    });
                  },
                  children: busyId === "breeze-stop" ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62"
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullBreeze(), children: "\u5237\u65B0" })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: breeze?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : breeze ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: breeze.ready ? "done" : breeze.running ? "ongoing" : "idle", size: 6 }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                "breeze-server \xB7 8012 \xB7 ",
                breeze.ready ? `\u5DF2\u5C31\u7EEA\uFF08${breeze.facts?.voices ?? "?"} \u6761\u58F0\u7EBF\uFF09` : breeze.running ? "\u76D1\u542C\u4E2D\uFF0C\u6A21\u578B\u52A0\u8F7D\u4E2D" : "\u672A\u8FD0\u884C"
              ] }),
              breeze.owned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Tag, { children: "\u5BBF\u4E3B\u6258\u7BA1" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u6717\u8BFB\u4E0E\u7ED8\u68A6\u914D\u97F3\u7684\u672C\u673A\u8BED\u97F3\u5F15\u64CE\u3002\u9ED8\u8BA4\u4E0D\u8DD1\uFF1A\u7528\u6717\u8BFB\u524D\u5728\u8FD9\u91CC\u542F\u52A8\uFF0C\u4E0D\u7528\u5C31\u505C\u2014\u2014\u505C\u7740\u65F6\u804A\u5929\u56DE\u590D\u4E0B\u65B9\u7684\u5587\u53ED\u6309\u94AE\u4E0D\u51FA\u73B0\uFF0C\u542F\u52A8\u540E\u7EA6 15 \u79D2\u5185\u56DE\u6765\u3002" })
            ] }),
            breeze.paths && (!breeze.paths.binExists || !breeze.paths.modelExists) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-warning", children: [
              !breeze.paths.binExists ? `breeze-server.exe \u7F3A\u5931\uFF08${breeze.paths.binDir} \u4E0B\u6CA1\u627E\u5230 breeze-tts-2-*\uFF09` : "",
              !breeze.paths.modelExists ? ` \u6A21\u578B GGUF \u7F3A\u5931\uFF08${breeze.paths.model}\uFF09` : ""
            ] })
          ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: `gmc-runtime-item gmc-runtime-ondemand${onDemandRows.some((row) => row?.ready) ? " is-live" : onDemandRows.some((row) => row?.starting || row?.running) ? " is-starting" : ""}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "\u68C0" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BB0\u5FC6\u68C0\u7D22 \xB7 8741 / 8742" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u5411\u91CF\u4E0E\u7CBE\u6392\uFF08\u6309\u9700\uFF09" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-row gmc-runtime-controls", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-refresh", onClick: () => void pullOnDemand(), children: "\u5237\u65B0" }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack", style: { marginTop: h(6), gap: h(4) }, children: [
            onDemand?.fetchFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : !onDemand ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u4E2D\u2026" }) : onDemandRows.map((row) => {
              const kindLabel = row.kind === "embed" ? "\u5411\u91CF" : "\u7CBE\u6392";
              const idleMin = Math.max(0, Math.ceil((row.idleMs - row.idleForMs) / 6e4));
              const state = row.ready ? "done" : row.starting || row.running && !row.ready ? "ongoing" : "idle";
              const text = row.ready ? `\u5DF2\u5C31\u7EEA \xB7 ${idleMin} \u5206\u949F\u540E\u81EA\u52A8\u505C` : row.starting || row.running && !row.ready ? "\u52A0\u8F7D\u4E2D\u2026" : row.breaker?.open ? `\u8D77\u4E0D\u6765\uFF08${row.lastError || row.breaker.reason}\uFF09\uFF0C${Math.ceil(row.breaker.retryInMs / 6e4)} \u5206\u949F\u540E\u81EA\u52A8\u91CD\u8BD5` : "\u672A\u8FD0\u884C\uFF08\u68C0\u7D22\u65F6\u81EA\u52A8\u62C9\u8D77\uFF0C\u7EA6 3\u20135 \u79D2\uFF09";
              return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state, size: 6 }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { flex: 1, minWidth: 0 }, children: [
                  kindLabel,
                  " \xB7 ",
                  row.model,
                  " \xB7 ",
                  row.port,
                  " \xB7 ",
                  text
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "primary", className: "gmc-runtime-start", disabled: busyId !== "" || row.ready || row.starting, onClick: () => {
                  setBusyId(`ondemand-start-${row.kind}`);
                  rpc("localEngineStart", { kind: row.kind }).then((v) => setMsg(v.ok ? `${kindLabel}\u5F15\u64CE\u5DF2\u5C31\u7EEA\uFF08${v.waitedMs ? `${Math.round(v.waitedMs / 1e3)}s` : "\u5DF2\u5728\u8DD1"}\uFF09` : `\u542F\u52A8\u5931\u8D25\uFF1A${v.error || v.reason}`)).catch((e) => setMsg(`\u542F\u52A8\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                    setBusyId("");
                    void pullOnDemand();
                    void probe();
                  });
                }, children: busyId === `ondemand-start-${row.kind}` ? "\u542F\u52A8\u4E2D\u2026" : "\u542F\u52A8" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", className: "gmc-runtime-stop", disabled: busyId !== "" || !row.running, onClick: () => {
                  setBusyId(`ondemand-stop-${row.kind}`);
                  rpc("localEngineStop", { kind: row.kind }).then((v) => setMsg(v.ok ? `${kindLabel}\u5F15\u64CE\u5DF2\u505C\u6B62` : `\u505C\u6B62\u5931\u8D25\uFF1A${v.error || ""}`)).catch((e) => setMsg(`\u505C\u6B62\u5931\u8D25\uFF1A${e?.message || e}`)).finally(() => {
                    setBusyId("");
                    void pullOnDemand();
                    void probe();
                  });
                }, children: busyId === `ondemand-stop-${row.kind}` ? "\u505C\u6B62\u4E2D\u2026" : "\u505C\u6B62" })
              ] }, row.kind);
            }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-details", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", { children: "\u8D44\u6E90\u4E0E\u8BF4\u660E" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-detail-body", children: "\u8BB0\u5FC6\u68C0\u7D22\u4E0E\u65B9\u6848\u8BED\u4E49\u68C0\u7D22\u7684\u672C\u673A\u5F15\u64CE\uFF08\u539F\u501F Herdsman\uFF0C\u73B0\u7531 Gaea \u81EA\u6301\uFF09\u3002\u9ED8\u8BA4\u4E0D\u5E38\u9A7B\uFF1A\u8BB0\u5FC6\u68C0\u7D22\u524D\u81EA\u52A8\u62C9\u8D77\uFF0C\u7A7A\u95F2 10 \u5206\u949F\u81EA\u52A8\u505C\u6B62\uFF1B\u4E24\u4EF6\u5408\u8BA1\u7EA6 1.3 GB\u3002\u8D77\u4E0D\u6765\u65F6 5 \u5206\u949F\u5185\u4E0D\u518D\u91CD\u590D\u62C9\u8D77\uFF0C\u68C0\u7D22\u81EA\u52A8\u9000\u56DE\u5B57\u9762\u5339\u914D\u3002" })
            ] }),
            onDemandRows.filter((row) => row.paths && (!row.paths.binExists || !row.paths.modelExists)).map((row) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-warning", children: !row.paths.binExists ? `llama-server.exe \u7F3A\u5931\uFF08${row.paths.bin}\uFF09` : ` \u6A21\u578B GGUF \u7F3A\u5931\uFF08${row.paths.model}\uFF09` }, `${row.kind}-missing`))
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "gmc-runtime-item gmc-runtime-probe", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-runtime-title", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-runtime-glyph", "aria-hidden": "true", children: "P" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u8BCA\u65AD" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u7AEF\u53E3\u8FDE\u901A\u6027" })
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: () => void probe(), children: "\u91CD\u65B0\u63A2\u6D4B" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { className: "gmc-runtime-probe-disclosure", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("summary", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: localRows.length ? `${localRows.filter((row) => row.up).length} / ${localRows.length} \u4E2A\u7AEF\u53E3\u53EF\u8FBE` : "\u67E5\u770B\u5404\u670D\u52A1\u7AEF\u53E3\u72B6\u6001" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: "\u5C55\u5F00\u6E05\u5355" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-stack gmc-runtime-probe-list", children: [
              localRows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-row", style: { gap: h(8), alignItems: "center" }, children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: r.up ? "done" : "idle", size: 6 }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: r.label }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: r.baseUrl }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-dim", children: r.up ? `up \xB7 ${r.latencyMs}ms` : "down" })
              ] }, r.id)),
              probeFailed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF08\u70B9\u5237\u65B0\u91CD\u8BD5\uFF09" }) : !localRows.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-dim", children: "\u63A2\u6D3B\u4E2D\u2026" })
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-runtime-footnote", children: "strata \u8FDB\u7A0B\u6258\u7BA1\u5F85\u540E\u7EED\u540C\u6784\u8FC1\u5165\uFF1B\u65E0\u7A7A\u95F2\u81EA\u52A8\u505C\uFF08\u5BF9\u8BDD\u6D41\u91CF\u5728 DSH \u4FA7\uFF0C\u5BBF\u4E3B\u770B\u4E0D\u5230\u7528\u91CF\uFF09\uFF0C\u505C\u6B62\u8BF7\u7528\u4E0A\u65B9\u6309\u94AE\u3002" })
    ] })
  ] });
}
function LoadingPanel({ rows = 5 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-loading", role: "status", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u6A21\u578B\u4E2D\u5FC3", children: Array.from({ length: rows }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}, index)) });
}
function ModelCenterPanel() {
  const [tab, setTab] = (0, import_react.useState)("bindings");
  const [bindingsSnap, setBindingsSnap] = (0, import_react.useState)(null);
  const [providers, setProviders] = (0, import_react.useState)([]);
  const [engines, setEngines] = (0, import_react.useState)([]);
  const [caps, setCaps] = (0, import_react.useState)(null);
  const [keyFlags, setKeyFlags] = (0, import_react.useState)({});
  const [error, setError] = (0, import_react.useState)("");
  const [bindingsLoading, setBindingsLoading] = (0, import_react.useState)(true);
  const [enginesLoading, setEnginesLoading] = (0, import_react.useState)(true);
  const [runtimeRefresh, setRuntimeRefresh] = (0, import_react.useState)(0);
  const [runtimeRunning, setRuntimeRunning] = (0, import_react.useState)(null);
  const pullBindings = (0, import_react.useCallback)(async () => {
    setBindingsLoading(true);
    setError("");
    try {
      const [b, m] = await Promise.all([rpc("getBindings"), rpc("getModels")]);
      setBindingsSnap(b);
      setProviders(m.providers || []);
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setBindingsLoading(false);
    }
  }, []);
  const pullEngines = (0, import_react.useCallback)(async () => {
    setEnginesLoading(true);
    setError("");
    try {
      const [e, k, c] = await Promise.all([rpc("listEngines"), rpc("listKeys"), rpc("listCapabilities")]);
      setEngines(e.engines || []);
      setKeyFlags(k.keys || {});
      setCaps(c.capabilities || {});
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setEnginesLoading(false);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void pullBindings();
    void pullEngines();
  }, [pullBindings, pullEngines]);
  const tabEffectArmed = (0, import_react.useRef)(false);
  (0, import_react.useEffect)(() => {
    if (!tabEffectArmed.current) {
      tabEffectArmed.current = true;
      return;
    }
    if (tab === "bindings") void pullBindings();
    else void pullEngines();
  }, [tab, pullBindings, pullEngines]);
  const onlineEngines = engines.filter((engine) => engine.status?.connected).length;
  const enabledEngines = engines.filter((engine) => engine.enabled).length;
  const engineModelCount = engines.reduce((sum, engine) => sum + (engine.models?.length || 0), 0);
  const providerModelCount = providers.reduce((sum, provider) => sum + (provider.models?.length || 0), 0);
  const modelCount = Math.max(engineModelCount, providerModelCount);
  const capabilityCount = Object.values(caps || {}).filter((row) => row?.engine && row?.model).length;
  const FALLBACK_BOARDS = [
    { board: "\u7F16\u7A0B\xB7\u6807\u51C6", preset: "standard" },
    { board: "\u804A\u5929", preset: "chat" },
    { board: "\u7F16\u7A0B", preset: "code" },
    { board: "\u9020\u4EF7", preset: "cost" },
    { board: "\u4F17\u795E\u6BBF", preset: "pantheon" },
    { board: "\u65B9\u6848", preset: "proposal" },
    { board: "\u6587\u5B66", preset: "wenxue" },
    { board: "\u4F17\u795E\u6BBF\xB7Gaea", preset: "pantheon-gaea" }
  ];
  const routeBoards = bindingsSnap?.boards?.length ? bindingsSnap.boards : FALLBACK_BOARDS;
  const activeLoading = tab === "bindings" ? bindingsLoading : enginesLoading;
  const activeReady = tab === "bindings" ? !!bindingsSnap : engines.length > 0;
  const refreshCurrent = () => {
    if (tab === "bindings") {
      void pullBindings();
      return;
    }
    void pullEngines();
    if (tab === "runtime") setRuntimeRefresh((current) => current + 1);
  };
  const recordRuntimeSummary = (0, import_react.useCallback)((running) => {
    setRuntimeRunning((current) => current === running ? current : running);
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: CSS_TEXT }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-shell", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", { className: "gmc-topbar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-identity", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-brand-mark", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PanelIcon, {}) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-kicker", children: "\u672C\u5730\u4E0E\u4E91\u7AEF\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: "\u6A21\u578B\u4E2D\u5FC3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "\u628A\u4F1A\u8BDD\u3001\u80FD\u529B\u548C\u672C\u5730\u8FDB\u7A0B\u5206\u522B\u7BA1\u6E05\u695A\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u6982\u89C8", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u5F15\u64CE\u5728\u7EBF" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              onlineEngines,
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                " / ",
                engines.length || 0
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
              enabledEngines,
              " \u4E2A\u542F\u7528"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u53EF\u7528\u6A21\u578B" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: modelCount || 0 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("em", { children: [
              providers.length || engines.length,
              " \u4E2A\u6765\u6E90"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-summary-item", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u80FD\u529B\u7ED1\u5B9A" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
              capabilityCount,
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("small", { children: [
                " / ",
                CAPABILITIES.length
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("em", { children: capabilityCount === CAPABILITIES.length ? "\u5168\u90E8\u5C31\u7EEA" : "\u6709\u5F85\u7ED1\u5B9A" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workbench", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-commandbar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", { className: "gmc-nav-list", "aria-label": "\u6A21\u578B\u4E2D\u5FC3\u5DE5\u4F5C\u533A", children: Object.entries(TAB_META).map(([id, meta]) => {
            const detail = id === "bindings" ? `${bindingsSnap?.boards?.length || routeBoards.length} \u4E2A\u9884\u8BBE` : id === "runtime" ? runtimeRunning == null ? "\u6309\u9700\u542F\u505C" : `${runtimeRunning} / 7 \u8FD0\u884C\u4E2D` : id === "models" ? `${modelCount || 0} \u4E2A\u6A21\u578B` : `${onlineEngines} / ${engines.length || 0} \u5728\u7EBF`;
            return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "button",
              {
                type: "button",
                className: `gmc-nav-item${tab === id ? " is-active" : ""}`,
                "aria-current": tab === id ? "page" : void 0,
                title: meta.description,
                onClick: () => setTab(id),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-icon", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TabIcon, { tab: id }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-copy", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: meta.label }) }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "gmc-nav-detail", children: detail })
                ]
              },
              id
            );
          }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-workspace-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: `gmc-live${error ? " is-error" : ""}`, children: [
              error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 12 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconCheckCircleOutlineRegular, { size: 12 }),
              error ? "\u8FDE\u63A5\u5F02\u5E38" : activeLoading ? "\u540C\u6B65\u4E2D" : "\u5DF2\u540C\u6B65"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                size: "sm",
                variant: "outline",
                icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 12, className: activeLoading ? "gmc-spin" : void 0 }),
                disabled: activeLoading,
                onClick: refreshCurrent,
                children: "\u5237\u65B0"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { className: "gmc-workspace", children: [
          error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "gmc-error", role: "alert", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconWarningTriangleOutlineRegular, { size: 15 }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "\u6A21\u578B\u6570\u636E\u8BFB\u53D6\u5931\u8D25" }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Button, { size: "sm", variant: "outline", onClick: refreshCurrent, children: "\u91CD\u8BD5" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "gmc-workspace-scroll", children: activeLoading && !activeReady ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoadingPanel, { rows: tab === "engines" || tab === "runtime" ? 6 : 5 }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            tab === "bindings" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BindingsTab, { bindingsSnap, providers, onChanged: () => void pullBindings() }),
            tab === "runtime" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EnginesTab, { engines, keyFlags, providers, onChanged: () => void pullEngines(), surface: "runtime", refreshSignal: runtimeRefresh, onRuntimeSummary: recordRuntimeSummary }),
            tab === "models" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CapabilitiesTab, { engines, caps, onChanged: () => void pullEngines() }),
            tab === "engines" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EnginesTab, { engines, keyFlags, providers, onChanged: () => void pullEngines() })
          ] }) })
        ] })
      ] })
    ] })
  ] });
}
function PanelIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9 9h6v6H9Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 2.5v2.5 M12 19v2.5 M2.5 12H5 M19 12h2.5" })
  ] });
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
