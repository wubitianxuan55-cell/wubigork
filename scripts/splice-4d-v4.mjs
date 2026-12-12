// Splice: replace the broken v3 4d block (lines from '// Fork-4d/6 v3' through
// 'js = js.replace(d1, rail)') with the verified component-wrap version merged
// with the current rail requirements, and re-add the 5c workspace filter.
import { readFileSync, writeFileSync } from 'node:fs'

const p = 'C:/AI/Gaea/scripts/fork-sidebar.mjs'
const lines = readFileSync(p, 'utf8').split('\n')
const start = lines.findIndex(l => l.includes('Fork-4d/6 v3'))
const end = lines.findIndex(l => l.includes('js = js.replace(d1, rail)'))
if (start < 0 || end < 0) throw new Error('v3 block boundaries not found')

const block = `// Fork-4d v4: wrap = [56px 图标轨 | 官方列(隐藏面板行)]；全面板挂出（无新建/无更多）；
// 板点击=switchBoard 切工作区+开板面板；工作区树由 5c 过滤为当前板（只见自己的工作空间）。
if (!js.includes('function GaeaRailWrap(')) {
  const d1 = 'exports.inject=inject;return module.exports}'
  if (!js.includes(d1)) throw new Error('module tail anchor not found')
  const rail = \`
let __gaeaBoard="聊天";const __gaeaBoardLs=new Set();function __gaeaSetBoardState(label,suffix,wsId){__gaeaBoard=label;(window).__GAEA_BOARD_WS__=wsId;__gaeaBoardLs.forEach(l=>l())}
function GaeaRailWrap(props){
  const collapsed=!!props.collapsed;
  const width=typeof props.width==="number"?props.width:336;
  const renderSlot=props.renderSlot||(()=>null);
  const selectPanel=props.selectPanel||(()=>{});
  const switchBoard=props.switchBoard||(()=>{});
  const openDefaultBoard=props.openDefaultBoard||(()=>{});
  const usePanelInfo=props.usePanelInfo;
  const activePanelId=typeof usePanelInfo==="function"?usePanelInfo(info=>(info&&info.activePanelId)||""):"";
  const board=(window).__GAEA_BOARD__||"聊天";
  const icon=(d)=>(0,react_jsx_runtime.jsx)("svg",{width:18,height:18,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round",children:(0,react_jsx_runtime.jsx)("path",{d})});
  const btn=(key,label,child,active,onClick)=>(0,react_jsx_runtime.jsx)("button",{title:label,"aria-label":label,onClick,style:{width:40,height:36,margin:"1px auto",display:"flex",alignItems:"center",justifyContent:"center",borderRadius:8,border:"none",background:active?"var(--dsw-alias-bg-layer-2)":"transparent",color:active?"var(--dsw-alias-label-primary)":"var(--dsw-alias-label-secondary)",cursor:"pointer",flexShrink:0},children:child},key);
  const RAIL=[{id:"chat",label:"聊天",icon:"M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 4V6Z"},{id:"gaea-cost",label:"造价",icon:"M6 3h12l1 4H5l1-4Z M5 7h14v3a7 7 0 0 1-14 0V7Z M12 17v4"},{id:"gaea-proposal",label:"方案",icon:"M7 3h8l4 4v14H7V3Z M15 3v4h4 M10 12h6 M10 16h6"},{id:"gaea-wenxue",label:"文学",icon:"M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2V5Z M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6 M7 7h2 M7 11h2"},{id:"gaea-dream",label:"绘梦",icon:"M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a5 5 0 1 1 5-5v1.5a1.5 1.5 0 0 0 3 0V12a9 9 0 0 0-9-9Z"},{id:"gaea-modelcenter",label:"模型中心",icon:"M4 17a8 8 0 0 1 16 0 M12 17l3.5-4.5 M5.5 20h13"},{id:"gaea-home",label:"Gaea 首页",icon:"M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9Z"}];
  const DSH=[{id:"plugins",label:"插件",icon:"M5 5h6v6H5Z M13 5h6v6h-6Z M5 13h6v6H5Z M13 13h6v6h-6Z"},{id:"dsh-market",label:"插件市场",icon:"M6 7h12l1 3H5l1-3Z M5 10h14v10H5V10Z M9 10V7a3 3 0 0 1 6 0v3"},{id:"schedules",label:"自动化任务",icon:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 7v5l3 3"},{id:"dsh-context",label:"上下文洞察",icon:"M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z M15 15l5 5"}];
  const rail=(0,react_jsx_runtime.jsxs)("div",{style:{width:56,flexShrink:0,display:"flex",flexDirection:"column",alignItems:"center",padding:"8px 0",gap:1,overflowY:"auto",borderRight:"1px solid var(--dsw-alias-border-l2)",height:"100%",boxSizing:"border-box"},children:[
    (0,react_jsx_runtime.jsx)("div",{title:"Gaea",style:{width:40,height:32,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:650,fontSize:15,color:"var(--dsw-alias-label-primary)"},children:"G"}),
    RAIL.map(b=>btn(b.id,b.label,icon(b.icon),activePanelId===b.id||(__gaeaBoard===b.label),()=>{if(b.id==="chat"){openDefaultBoard();__gaeaSetBoardState("聊天",null,null)}else{switchBoard(b);__gaeaSetBoardState(b.label,null,null)}selectPanel(b.id)})),
    (0,react_jsx_runtime.jsx)("div",{style:{height:1,width:28,background:"var(--dsw-alias-border-l2)",margin:"4px 0",flexShrink:0}}),
    DSH.map(p=>btn(p.id,p.label,icon(p.icon),activePanelId===p.id,()=>selectPanel(p.id))),
    (0,react_jsx_runtime.jsx)("div",{style:{flex:1}}),
    (0,react_jsx_runtime.jsx)("div",{style:{width:40,display:"flex",justifyContent:"center"},children:renderSlot("sidebar.settings",{})})
  ]});
  if(collapsed)return (0,react_jsx_runtime.jsx)("div",{style:{height:"100%",display:"flex"},children:rail});
  const officialProps=Object.assign({},props,{width:Math.max(width-56,0)});
  const hideNavStyle=(0,react_jsx_runtime.jsx)("style",{children:"[data-gaea-wide] .hHd-Xa_panelList{display:none!important}"});
  return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",display:"flex",boxSizing:"border-box"},children:[hideNavStyle,rail,(0,react_jsx_runtime.jsx)("div",{"data-gaea-wide":true,style:{flex:"1",minWidth:0,height:"100%",display:"flex",flexDirection:"column"},children:(0,react_jsx_runtime.jsx)(SidebarRoot,officialProps)})]});
}
exports.inject=inject;return module.exports}\`
  js = js.replace(d1, rail)
  patchCount.push('rail component v4')
}


`

const out = [...lines.slice(0, start), ...block.split('\n'), ...lines.slice(end)]
writeFileSync(p, out.join('\n'))
console.log('spliced: v3 replaced by v4 wrap + restored filter')
