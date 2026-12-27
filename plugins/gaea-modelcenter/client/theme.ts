// Model Center visual system. Kept as one vanilla-CSS string so the panel
// continues to ship through the existing esbuild wrapper without new assets.
export const CSS_TEXT = `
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
/* 探活卡整行：只认类选择器——:nth-child(5) 是五卡时代的位置账，Qwenox 插到第 5 位
   后语义漂移（会命中 Qwenox 卡），删（2026-12-26 审计）。 */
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

/* ── Editorial routing desk ─────────────────────────────────────────────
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
.gmc-runtime-details summary::after{content:"展开 +";color:var(--gmc-accent);font-family:var(--gmc-mono);font-size:9px;font-weight:620;}
.gmc-runtime-details[open] summary::after{content:"收起 −";}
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
.gmc-runtime-probe-disclosure[open]>summary em::after{content:"收起清单";font-size:9px;}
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
`
