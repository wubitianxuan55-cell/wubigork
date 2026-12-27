// Fork the official @deepseek-ai/dsh-client-ui-sidebar built bundle into
// gaea-sidebar. Official npm package stays pristine; the fork is our own
// package. Phased surgical patches, each idempotent by marker.
//   Fork-1 re-id；Fork-2 unpinned seed；Fork-3 chatStart；Fork-4 rail wrap；
//   Fork-5 board 工作区切换；Fork-6 会话桥；Fork-7 板块预设建档。
// 2026-12-27 用户令：DSH 面板（插件 / 插件市场 / 自动化任务 / 上下文洞察）回到左列官方面板清单的
// 原位（工作区列表上方），不再常驻导轨（收起态除外）；Gaea 自己的面板与首页不钉。导轨照旧在左侧。
// 2026-12-19 审计删两件调试残留：__GAEA_PANEL_IDS__ 面板清单 dump（原 Fork-1b）与
// __GAEA_DUMP__/__gaeaSvc 服务形状 dump（原 Fork-3a）——运行面与冒烟零引用。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const SRC = 'C:/AI/Gaea/node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js'
const OUT = join(root, '..', 'plugins', 'gaea-sidebar', 'lib', 'client.js')

let js = readFileSync(SRC, 'utf8')
const patchCount = []

// Fork-1a: re-id the ModuleLoader registration so our package owns it.
if (!js.includes(`id:\`gaea-sidebar\``)) {
  const before = `id:\`@deepseek-ai/dsh-client-ui-sidebar\``
  if (!js.includes(before)) throw new Error('loader id anchor not found')
  js = js.replace(before, `id:\`gaea-sidebar\``)
  patchCount.push('re-id')
}

// Fork-2: seed the in-memory unpinned list. 2026-12-27 起反过来钉：DSH 面板（插件 / 插件市场 /
// 自动化任务 / 上下文洞察）钉着——它们回到左列里官方面板清单的原位（工作区列表上方，用户令）；
// 不钉的是 Gaea 自己的面板与首页：入口在一级导轨上，列里再列一遍是重复（留在「更多」里）。
// `plugins` 是 FIXED，钉不钉都显示。
if (!js.includes('__GAEA_UNPINNED_SEED__')) {
  const anchor = 'const NO_PANELS=[]'
  if (!js.includes(anchor)) throw new Error('NO_PANELS anchor not found')
  js = js.replace(
    anchor,
    'const NO_PANELS=[`gaea-home`,`gaea-cost`,`gaea-proposal`,`gaea-wenxue`,`gaea-dream`,`gaea-modelcenter`,`gaea-toolbox`,`gaea-memory`,`gaea-pantheon`]/*__GAEA_UNPINNED_SEED__*/',
  )
  patchCount.push('unpinned seed')
}

// Fork-4a: wrap the registered component — same slot, same props; official
// SidebarRoot stays the sole filler with its full runtime/injected props.
// Wide and collapsed modes both render [Gaea icon rail | official column] (the
// column narrows to nothing when collapsed; the rail stays). DSH panels sit in
// the official panel list above the workspace tree, and on the rail only when
// collapsed (2026-12-27).
if (!js.includes('__GAEA_RAIL_REG__')) {
  const a1 = 'inject:injectProps},SidebarRoot)'
  if (!js.includes(a1)) throw new Error('registration component anchor not found')
  js = js.replace(a1, 'inject:injectProps},GaeaRailWrap)/*__GAEA_RAIL_REG__*/')
  patchCount.push('component wrap')
}

// Fork-4b: chat action on injectProps (create chat-preset session via
// uiWorkspace.createNamed + openSession; blank reuse switches preset server-side).
if (!js.includes('chatStart:')) {
  const b1 = 'setPinned:panelPins.setPinned'
  if (!js.includes(b1)) throw new Error('injectProps anchor not found')
  js = js.replace(
    b1,
    'chatStart:async()=>{try{const uw=workspaceNavigation;const items=uw.workspaces.list.getSnapshot().items;const ws=items[0];if(ws===void 0)return uw.startSession();const sid=await uw.createNamed({workspaceId:ws.workspaceId,agentPreset:`chat`});await uw.openSession(sid)}catch(e){console.warn(`gaea-sidebar chatStart failed`,e)}},setPinned:panelPins.setPinned',
  )
  patchCount.push('chatStart')
}

// Fork-5a: board workspace switching (create per-board workspace under the
// default workspace root on first use, then openWorkspace).
if (!js.includes('switchBoard:')) {
  const b2 = 'setPinned:panelPins.setPinned'
  if (!js.includes(b2)) throw new Error('injectProps anchor 2 not found')
  js = js.replace(
    b2,
    'switchBoard:async b=>{try{const uw=workspaceNavigation;const list=()=>uw.workspaces.list.getSnapshot().items;const norm=p=>(p||"").replace(/[\\\\/]+$/,"");let ws=list().find(w=>norm(w.path).endsWith(b.board));if(!ws){let base;if(b.board==="文学"){base="C:\\\\AI\\\\tuwen"}else{const cur=norm((list()[0]||{}).path);if(!cur)return;base=cur.replace(/[\\\\/]+[^\\\\/]+$/,"")||cur}const rm=ctx.get(`remote.workspace`);if(!rm||!rm.create)throw new Error(`workspace remote unavailable`);const dp=ctx.get(`remote.directoryPicker`);if(dp&&dp.createDirectory){try{await dp.createDirectory(base,b.board)}catch(e){/* web 端无原生建目录能力，目录须预建 */}}const dir=base+"\\\\"+b.board;const made=await rm.create({path:dir});if(!made||made.ok===false)throw new Error(`workspace create failed: `+JSON.stringify(made&&made.error||made).slice(0,220));ws=made.value.workspace;await new Promise(r=>setTimeout(r,300))}__gaeaSetBoardState(b.label,norm(ws.path).split(/[\\\\/]/).pop(),ws.workspaceId);await uw.openWorkspace(ws.workspaceId)}catch(e){console.warn(`gaea-sidebar switchBoard failed`,e)}},openDefaultBoard:async()=>{try{const uw=workspaceNavigation;const items=uw.workspaces.list.getSnapshot().items;const ws=items.find(w=>/default-workspace/i.test(w.path||""))||items[0];if(ws){__gaeaSetBoardState(`聊天`,`default-workspace`,ws.workspaceId);await uw.openWorkspace(ws.workspaceId)}}catch(e){console.warn(`gaea-sidebar openDefaultBoard failed`,e)}},setPinned:panelPins.setPinned',
  )
  patchCount.push('switchBoard/openDefaultBoard')
}

// Fork-6a: 板块工作区桥（openBoardWorkspace 供 GaeaRailWrap 打开板块工作空间）。
// 原还桥了 openSessionById / createBoardSession（preset 面板建档）——preset 面板形态
// 已退役、Rail 内也零消费，2026-12-19 审计随 boardMode==="preset" 死分支一并裁掉。
if (!js.includes('openBoardWorkspace:')) {
  const b3 = 'setPinned:panelPins.setPinned'
  if (!js.includes(b3)) throw new Error('injectProps anchor 3 not found')
  js = js.replace(
    b3,
    'openBoardWorkspace:async(id,preset)=>{await workspaceNavigation.openWorkspace(id,void 0,preset?{agentPreset:preset}:void 0)},setPinned:panelPins.setPinned',
  )
  patchCount.push('board workspace bridge')
}

// Fork-5b/c（已废弃：官方列退役后，板块标签与会话过滤改在 4d 自绘板会话栏内实现）。

// Fork-7: board=preset（板块即运行模式，系统规划 §3.5）。workspace 型板块内的
// 新建会话入口全部按板块预设建档：
//   - injectProps.startSession（官方列「新会话」，无参调用）→ __gaeaPresetStart；
//   - uw.createInWorkspace(workspaceId)（工作区树行「在<板块>中新建会话」）→
//     运行时包装为 createNamed({workspaceId, agentPreset})。
// 带显式 workspaceId 的调用同样套预设（目标就在本板块内）。老会话自带预设不
// 改（DSH 会话语义：切档=开新会话；composer 可手动切换）。板块带 preset：
// 聊天=chat、造价=cost、方案=proposal（M3.2）、文学=wenxue（M4.2）。
if (!js.includes('__gaeaPresetStart')) {
  const b5 = 'startSession:workspaceId=>{workspaceNavigation.startSession(workspaceId)}'
  if (!js.includes(b5)) throw new Error('injectProps startSession anchor not found')
  js = js.replace(
    b5,
    'startSession:__gaeaPresetStart(workspaceNavigation)',
  )
  patchCount.push('board=preset startSession')
}
// Fork-7c: 树行「在<板块>中新建会话」按钮（uw.createInWorkspace 的用户入口）——
// 不能直接包装 uw 方法（框架 openWorkspace 内部也调它，拦了会破坏空白会话准备），
// 改为 injectProps.createPresetIn 供 GaeaRailWrap 在捕获阶段拦截该按钮的用户
// 点击后按板块预设建档。
if (!js.includes('createPresetIn:')) {
  const b7 = 'setPinned:panelPins.setPinned'
  if (!js.includes(b7)) throw new Error('injectProps anchor 5 not found')
  js = js.replace(
    b7,
    'createPresetIn:async(workspaceId,preset)=>{try{const uw=workspaceNavigation;await uw.startSession(workspaceId,{agentPreset:preset})}catch(e){console.warn(`gaea-sidebar createPresetIn failed`,e);ctx.notify?.({kind:`error`,title:`新建会话失败`,description:String(e&&e.message||e)})}},createBookWorkspace:async(name)=>{try{const rm=ctx.get(`remote.workspace`);if(!rm||!rm.create)throw new Error(`workspace remote unavailable`);const dir="C:\\\\AI\\\\tuwen\\\\"+name;const dp=ctx.get(`remote.directoryPicker`);if(dp&&dp.createDirectory){try{await dp.createDirectory("C:\\\\AI\\\\tuwen",name)}catch(e2){/* 预建失败交 create 报 */}}const made=await rm.create({path:dir});if(!made||made.ok===false)throw new Error(`workspace create failed: `+JSON.stringify(made&&made.error||made).slice(0,220));const ws=made.value&&made.value.workspace;const wid=typeof ws===`string`?ws:(ws&&ws.workspaceId)||``;if(!wid)throw new Error(`workspace create failed: no workspaceId in `+JSON.stringify(made&&made.value||made).slice(0,220));return wid}catch(e){console.warn(`gaea-sidebar createBookWorkspace failed`,e);ctx.notify&&ctx.notify({kind:`error`,title:`新建书失败`,description:String(e&&e.message||e)});throw e}},notifyError:(title,message)=>{try{ctx.notify&&ctx.notify({kind:`error`,title,description:String(message)})}catch(e){console.warn(`gaea-sidebar notify failed`,e)}},setPinned:panelPins.setPinned',
  )
  patchCount.push('board=preset createPresetIn')
}


// Fork-4d v5: wrap = [56px 图标轨 | 官方列(官方面板清单在工作区树上方，2026-12-27 起)]；全面板挂出（无新建/无更多）；
// 板点击=switchBoard 切工作区+开板面板；工作区树由 5c 过滤为当前板（只见自己的工作空间）。
// 收起态在桌面壳（标题栏覆盖条模式）下上游把这一列做成 0 宽、导轨会被夹没——组件尾部有
// MutationObserver 把第一列改回 56px（只在 html[data-windows-titlebar] 下生效，浏览器不受影响）。
if (!js.includes('function GaeaRailWrap(')) {
  const d1 = 'exports.inject=inject;return module.exports}'
  if (!js.includes(d1)) throw new Error('module tail anchor not found')
  const rail = `
let __gaeaBoard="聊天";try{const __gaeaSaved=(window).__GAEA_BOARD__||localStorage.getItem("gaea.board-current.v2");if(["聊天","编程","造价","方案","文学","众神殿","绘梦","模型中心","工具箱","记忆库"].includes(__gaeaSaved))__gaeaBoard=__gaeaSaved;(window).__GAEA_BOARD__=__gaeaBoard}catch{}const __gaeaBoardLs=new Set();function __gaeaSetBoardState(label,suffix,wsId){__gaeaBoard=label;(window).__GAEA_BOARD__=label;(window).__GAEA_BOARD_WS__=wsId;(window).__GAEA_BOARD_WS_NAME__=suffix||"";try{localStorage.setItem("gaea.board-current.v2",label);window.dispatchEvent(new CustomEvent("gaea-board-changed",{detail:{label,suffix:suffix||"",workspaceId:wsId||null}}))}catch{}__gaeaBoardLs.forEach(l=>l())}
const __GAEA_RAIL_GLYPHS={
  chat:"M5.1 6.7A3.2 3.2 0 0 1 8.3 3.5h7.4a3.2 3.2 0 0 1 3.2 3.2v5.6a3.2 3.2 0 0 1-3.2 3.2h-3.5l-4.6 3.7.9-3.7h-.2a3.2 3.2 0 0 1-3.2-3.2V6.7Z M7.8 10.5h2.2 M14 10.5h2.2|M12 9.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z",
  code:"M5 8.2V6.6A2.6 2.6 0 0 1 7.6 4h8.8A2.6 2.6 0 0 1 19 6.6v10.8a2.6 2.6 0 0 1-2.6 2.6H10.2 M7.7 9.2l2.5 2.4-2.5 2.5 M12.7 14.2h3.6|M17.2 5.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z",
  cost:"M7.2 3.6h7.3l4.3 4.3v10.2a2.3 2.3 0 0 1-2.3 2.3H7.2a2.3 2.3 0 0 1-2.3-2.3V5.9a2.3 2.3 0 0 1 2.3-2.3Z M14.4 3.8v4.3H19 M8.7 10.2l2.3 3 2.3-3 M11 13.2v4 M8.3 13.8h5.4 M8.3 15.9h5.4|M14.8 4.8v3.2h3.2L14.8 4.8Z",
  proposal:"M9.2 4H6.8A2.8 2.8 0 0 0 4 6.8v10.4A2.8 2.8 0 0 0 6.8 20h10.4a2.8 2.8 0 0 0 2.8-2.8v-2.6 M7.6 16l3.3-3.3 2.5 1.8 2.4-3.7|M17 7.6A1.4 1.4 0 1 1 17 10.4 1.4 1.4 0 0 1 17 7.6Z",
  wenxue:"M4.5 6.3c2.7-.7 5.2-.1 7.5 1.7 2.3-1.8 4.8-2.4 7.5-1.7v10.1c-2.7-.6-5.2 0-7.5 1.7-2.3-1.7-4.8-2.3-7.5-1.7V6.3Z M12 8v10.1 M15.2 9.4h2.3 M15.2 11.8h1.4|M12 2.8c1.1 1.2 1.6 2 1.6 2.7a1.6 1.6 0 1 1-3.2 0c0-.7.5-1.5 1.6-2.7Z",
  dream:"M14.2 5.6H6.6A2.4 2.4 0 0 0 4.2 8v8.6a2.4 2.4 0 0 0 2.4 2.4h9.5a2.4 2.4 0 0 0 2.4-2.4v-5.2 M4.7 16.6l3.9-3.8 3.1 3 2.1-2 3.8 3.5|M18.2 2.7c.3 2.2 1 2.9 3.1 3.2-2.1.3-2.8 1-3.1 3.2-.3-2.2-1-2.9-3.1-3.2 2.1-.3 2.8-1 3.1-3.2Z M8.2 8.1a0.8 0.8 0 1 1 0 1.6 0.8 0.8 0 0 1 0-1.6Z",
  modelcenter:"M12 7.4a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2Z M12 1.9a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Z M5.4 15.7a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4Z M18.6 15.7a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4Z M12 7.4V5.1 M8.8 15.3l-1.9 1.25 M15.2 15.3l1.9 1.25|M12 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Z",
  plugins:"M9.2 3.4v3.2 M14.8 3.4v3.2 M7.1 6.6h9.8v3.6a4.9 4.9 0 0 1-9.8 0V6.6Z M12 15.1v5|M12 9.2l1.1 1.1L12 11.4l-1.1-1.1L12 9.2Z",
  market:"M6.1 8.3h12.8l1 11.1H5.1l1-11.1Z M8.5 8.3V7a3.5 3.5 0 0 1 7 0v1.3|M18.3 1.8c.25 1.45.72 1.92 2.17 2.17-1.45.25-1.92.72-2.17 2.17-.25-1.45-.72-1.92-2.17-2.17 1.45-.25 1.92-.72 2.17-2.17Z",
  schedules:"M19.2 8.1A8 8 0 1 0 20 12.4 M19.5 4.1v4.2h-4.2 M12 7.8v4.3l2.6 1.6|M12 10.85a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z",
  context:"M10.3 3.8a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z M15.1 15.1l5 5 M7.2 11.4l2-2.2 1.7 1.4 2.6-3.2|M13.5 6.25a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z",
  toolbox:"M14.2 4.4l5.4 5.4-9.9 9.9H4.3v-5.4l9.9-9.9Z|M11.6 7l5.4 5.4",
  home:"M4 10.5L12 3.8l8 6.7v8a2 2 0 0 1-2 2h-4v-5.2h-4V20H6a2 2 0 0 1-2-2v-7.5Z|M12 8.7l1.8 1.8-1.8 1.8-1.8-1.8L12 8.7Z",
  folder:"M3.8 7.6a2 2 0 0 1 2-2h4.1l1.9 2.1h6.4a2 2 0 0 1 2 2v7.7a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2V7.6Z M3.9 10.2h16.3|M12 12.5l1.4 1.4-1.4 1.4-1.4-1.4L12 12.5Z",
  memory:"M6.6 4.4h10.8a2.2 2.2 0 0 1 2.2 2.2v10.8a2.2 2.2 0 0 1-2.2 2.2H6.6a2.2 2.2 0 0 1-2.2-2.2V6.6a2.2 2.2 0 0 1 2.2-2.2Z M8.4 8.9h7.2 M8.4 11.7h7.2 M8.4 14.5h3.6|M16.6 13.7a0.8 0.8 0 1 1 0 1.6 0.8 0.8 0 0 1 0-1.6Z",
  pantheon:"M12 3.2 3.4 8.1h17.2L12 3.2Z M5.2 8.1v2.5h13.6V8.1 M7 10.6v6.3 M12 10.6v6.3 M17 10.6v6.3 M4.5 16.9h15 M3.3 19.5h17.4"
};
const __GAEA_BOARD_META={"聊天":{label:"聊天",mode:"workspace",workspace:"default-workspace",fixedWorkspace:true,preset:"chat",icon:__GAEA_RAIL_GLYPHS.chat},"编程":{label:"编程",mode:"workspace",workspace:"编程",preset:"code",icon:__GAEA_RAIL_GLYPHS.code},"造价":{label:"造价",mode:"workspace",workspace:"造价",preset:"cost",icon:__GAEA_RAIL_GLYPHS.cost},"方案":{label:"方案",mode:"workspace",workspace:"方案",preset:"proposal",icon:__GAEA_RAIL_GLYPHS.proposal},"文学":{label:"文学",mode:"workspace",workspace:"文学",preset:"wenxue",icon:__GAEA_RAIL_GLYPHS.wenxue},"绘梦":{label:"绘梦",mode:"panel",icon:__GAEA_RAIL_GLYPHS.dream},"模型中心":{label:"模型中心",mode:"panel",icon:__GAEA_RAIL_GLYPHS.modelcenter},"Gaea 首页":{label:"Gaea 首页",mode:"panel",icon:__GAEA_RAIL_GLYPHS.home},"工具箱":{label:"工具箱",mode:"panel",icon:__GAEA_RAIL_GLYPHS.toolbox},"记忆库":{label:"记忆库",mode:"panel",icon:__GAEA_RAIL_GLYPHS.memory},"众神殿":{label:"众神殿",mode:"workspace",workspace:"众神殿",preset:"pantheon",icon:__GAEA_RAIL_GLYPHS.pantheon}};
const __GAEA_ASSIGNMENTS_KEY="gaea.board-workspaces.v1";
const __GAEA_WORKSPACE_TITLE_MAP={"default-workspace":"聊天","编程":"编程","造价":"造价","方案":"方案","文学":"文学"};
function __gaeaLoadAssignments(){try{const raw=JSON.parse(localStorage.getItem(__GAEA_ASSIGNMENTS_KEY)||"{}");const src=raw&&raw.assignments&&typeof raw.assignments==="object"?raw.assignments:{};const out={};for(const id of Object.keys(src)){const v=src[id];const list=Array.isArray(v)?v.filter(x=>typeof x==="string"):typeof v==="string"?[v]:[];if(list.length)out[id]=list}return out}catch{return{}}}
function __gaeaSaveAssignments(assignments){try{localStorage.setItem(__GAEA_ASSIGNMENTS_KEY,JSON.stringify({version:2,assignments}))}catch{}}
function __gaeaPresetStart(uw){return workspaceId=>{try{const meta=__GAEA_BOARD_META[__gaeaBoard];if(meta&&meta.preset&&meta.mode==="workspace"){const items=uw.workspaces.list.getSnapshot().items||[];let ws=workspaceId;if(!ws){if(meta.fixedWorkspace){ws=(items.find(w=>w.title==="default-workspace"||/default-workspace/i.test(w.path||""))||items[0]||{}).workspaceId}else{const asg=__gaeaLoadAssignments();ws=(items.find(w=>(asg[w.workspaceId]||[]).includes(meta.label))||{}).workspaceId}}if(!ws&&meta.label==="众神殿"&&items.length){ws=items[0].workspaceId;const asg=__gaeaLoadAssignments();const cur=Array.isArray(asg[ws])?asg[ws]:[];if(!cur.includes(meta.label)){asg[ws]=cur.concat([meta.label]);__gaeaSaveAssignments(asg);try{window.dispatchEvent(new CustomEvent("gaea-board-assignments-changed"))}catch{}}}if(ws){return Promise.resolve(uw.startSession(ws,{agentPreset:meta.preset}))}}}catch(e){console.warn("gaea-sidebar preset startSession failed",e)}return uw.startSession(workspaceId)}}
function GaeaRailWrap(props){
  const collapsed=!!props.collapsed;
  const width=typeof props.width==="number"?props.width:336;
  const renderSlot=props.renderSlot||(()=>null);
  const selectPanel=props.selectPanel||(()=>{});
  const switchBoard=props.switchBoard||(()=>{});
  const openDefaultBoard=props.openDefaultBoard||(()=>{});
  const startSession=props.startSession||(()=>{});
  const chatStart=props.chatStart||startSession;
  // 报错通道由 injectProps 提供（本函数在工厂作用域，没有 ctx）；兜底只落控制台。
  const notifyError=props.notifyError||((title,message)=>{console.error(String(title),message)});
  const toggleSidebar=props.toggleSidebar||(()=>{});
  const collapsedRef=react.useRef(collapsed);
  const toggleSidebarRef=react.useRef(toggleSidebar);
  collapsedRef.current=collapsed;
  toggleSidebarRef.current=toggleSidebar;
  // Full-canvas conversation views fold the workspace column once on entry;
  // a manual reopen under the same view remains user-controlled.
  react.useEffect(()=>{
    let lastViewKey="";
    let frame=0;
    const check=()=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const labels=Array.from(document.querySelectorAll('[role="tab"][aria-selected="true"]'))
          .filter(el=>{const rect=el.getBoundingClientRect();return rect.width>0&&rect.height>0})
          .map(el=>String(el.textContent||"").replace(/\\s+/g,""));
        if(labels.some(label=>label.startsWith("造价数据库")))document.documentElement.setAttribute("data-gaea-cost-view","active");
        else document.documentElement.removeAttribute("data-gaea-cost-view");
        if(labels.some(label=>label.startsWith("方案库")))document.documentElement.setAttribute("data-gaea-proposal-view","active");
        else document.documentElement.removeAttribute("data-gaea-proposal-view");
        if(labels.some(label=>label.startsWith("文学库")))document.documentElement.setAttribute("data-gaea-wenxue-view","active");
        else document.documentElement.removeAttribute("data-gaea-wenxue-view");
        const selected=labels
          .find(label=>["上下文","编队","造价数据库","方案库","文学库"].some(name=>label.startsWith(name)))||"";
        if(!selected){lastViewKey="";return}
        const session=document.querySelector("[data-conversation-session]")?.getAttribute("data-conversation-session")||"";
        const key=session+"::"+selected;
        if(key===lastViewKey)return;
        lastViewKey=key;
        if(!collapsedRef.current)toggleSidebarRef.current();
      });
    };
    check();
    const observer=new MutationObserver(check);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-selected"]});
    return()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame);document.documentElement.removeAttribute("data-gaea-cost-view");document.documentElement.removeAttribute("data-gaea-proposal-view");document.documentElement.removeAttribute("data-gaea-wenxue-view")};
  },[]);
  const openWorkspace=props.openBoardWorkspace||(()=>{});
  const createBookWorkspace=props.createBookWorkspace||(()=>Promise.reject(new Error("createBookWorkspace unavailable")));
  const createPresetIn=props.createPresetIn||(()=>{});
  const usePanelInfo=props.usePanelInfo;
  const [assignments,setAssignments]=react.useState(__gaeaLoadAssignments);
  const knownWorkspaceIds=react.useRef(null);
  const assignmentsSeeded=react.useRef(false);
  const [assignOpen,setAssignOpen]=react.useState(false);
  const [rowOpenId,setRowOpenId]=react.useState(null);
  const assignPanelRef=react.useRef(null);
  const rowMenuRef=react.useRef(null);
  react.useEffect(()=>{const sync=()=>setAssignments(__gaeaLoadAssignments());window.addEventListener("gaea-board-assignments-changed",sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener("gaea-board-assignments-changed",sync);window.removeEventListener("storage",sync)}},[]);
  react.useEffect(()=>{const onDown=e=>{if(assignPanelRef.current&&!assignPanelRef.current.contains(e.target)){setAssignOpen(false);setRowOpenId(null);return}if(rowOpenId!==null&&rowMenuRef.current&&!rowMenuRef.current.contains(e.target))setRowOpenId(null)};document.addEventListener("pointerdown",onDown,true);return()=>document.removeEventListener("pointerdown",onDown,true)},[assignOpen,rowOpenId]);
  const activePanelId=typeof usePanelInfo==="function"?usePanelInfo(info=>(info&&info.activePanelId)||""):"";
  const board=react.useSyncExternalStore(cb=>{__gaeaBoardLs.add(cb);return()=>__gaeaBoardLs.delete(cb)},()=>__gaeaBoard,()=>__gaeaBoard);
  const pantheonExpandedRef=react.useRef(false);
  react.useEffect(()=>{if(board!=="众神殿"){pantheonExpandedRef.current=false;return}if(!pantheonExpandedRef.current&&collapsed){pantheonExpandedRef.current=true;toggleSidebarRef.current()}},[board,collapsed]);
  const boardMeta=__GAEA_BOARD_META[board]||{label:board,mode:"panel",icon:__GAEA_RAIL_GLYPHS.folder};
  const boardMode=boardMeta.mode||"panel";
  const workspaceSnapshot=typeof props.useWorkspaces==="function"?props.useWorkspaces(state=>state):{items:[]};
  const wsSnapRef=react.useRef(workspaceSnapshot);wsSnapRef.current=workspaceSnapshot;
  const sessionSnapshot=typeof props.useSessions==="function"?props.useSessions(state=>state):{ids:[],byId:{}};
  const allowedWorkspaces=(workspaceSnapshot.items||[]).filter(w=>(assignments[w.workspaceId]||[]).includes(board));
  const allowedWorkspaceIds=new Set(allowedWorkspaces.map(w=>"workspace:"+w.workspaceId));
  const allowedSessionIds=new Set(allowedWorkspaces.flatMap(w=>w.sessionIds||[]).map(id=>"session:"+id));
  const normalizePath=value=>{let p=String(value||"").replace(/\\\\/g,"/").toLowerCase();while(p.endsWith("/"))p=p.slice(0,-1);return p};
  const currentSession=(sessionSnapshot.ids||[]).map(id=>sessionSnapshot.byId?.[id]).find(s=>s&&s.retainedBy?.mainView);
  const currentWorkspace=currentSession?.cwd?(workspaceSnapshot.items||[]).find(w=>{const root=normalizePath(w.path);const cwd=normalizePath(currentSession.cwd);return cwd===root||cwd.startsWith(root+"/")}):undefined;
  const mergeAssignments=additions=>{if(!Object.keys(additions).length)return;setAssignments(prev=>{const next=Object.assign({},prev);for(const id of Object.keys(additions))next[id]=additions[id];__gaeaSaveAssignments(next);return next})};
  const toggleAssignment=(id,board)=>{setAssignments(prev=>{const cur=prev[id]||[];const next=cur.includes(board)?cur.filter(b=>b!==board):cur.concat([board]);const out=Object.assign({},prev);if(next.length)out[id]=next;else delete out[id];__gaeaSaveAssignments(out);return out})};
  const clearAssignment=id=>{setAssignments(prev=>{if(!prev[id])return prev;const next=Object.assign({},prev);delete next[id];__gaeaSaveAssignments(next);return next})};
  const ASSIGN_BOARDS=["编程","造价","方案","文学","众神殿"];
  const boardsOf=id=>assignments[id]||[];
  const managedWorkspaces=(workspaceSnapshot.items||[]).filter(w=>!boardsOf(w.workspaceId).includes("聊天"));
  const unassignedCount=managedWorkspaces.filter(w=>!boardsOf(w.workspaceId).length).length;
  react.useLayoutEffect(()=>{
    if(assignmentsSeeded.current)return;
    assignmentsSeeded.current=true;
    const additions={};
    for(const w of workspaceSnapshot.items||[]){const owner=__GAEA_WORKSPACE_TITLE_MAP[w.title];if(owner&&!(assignments[w.workspaceId]||[]).length)additions[w.workspaceId]=[owner]}
    mergeAssignments(additions);
  },[workspaceSnapshot.items]);
  react.useLayoutEffect(()=>{
    const ids=new Set((workspaceSnapshot.items||[]).map(w=>w.workspaceId));
    if(knownWorkspaceIds.current===null){knownWorkspaceIds.current=ids;return}
    const additions={};
    for(const id of ids){if(!knownWorkspaceIds.current.has(id)&&boardMode==="workspace"&&!boardMeta.fixedWorkspace&&!(assignments[id]||[]).length)additions[id]=[board]}
    knownWorkspaceIds.current=ids;
    mergeAssignments(additions);
  },[workspaceSnapshot.items,board,boardMode]);
  react.useLayoutEffect(()=>{
    if(boardMode!=="workspace"||boardMeta.fixedWorkspace||!currentWorkspace||(assignments[currentWorkspace.workspaceId]||[]).length)return;
    mergeAssignments({[currentWorkspace.workspaceId]:[board]});
  },[board,boardMode,currentWorkspace?.workspaceId]);
  const icon=(spec,size=20,name)=>{
    const parts=String(spec||"").split("|");
    const line=parts[0]||"";
    const accent=parts[1]||"";
    return (0,react_jsx_runtime.jsx)("svg",{
      width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.75,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true","data-gaea-icon":name||void 0,
      children:accent
        ?[
          (0,react_jsx_runtime.jsx)("path",{key:"line",d:line},"line"),
          (0,react_jsx_runtime.jsx)("path",{key:"accent",d:accent,fill:"currentColor",stroke:"none"},"accent")
        ]
        :(0,react_jsx_runtime.jsx)("path",{d:line})
    });
  };
  const railButton=(key,label,child,active,onClick)=>(0,react_jsx_runtime.jsxs)("button",{type:"button",title:label,"aria-label":label,"aria-current":active?"page":void 0,"data-gaea-rail-item":key,"data-gaea-rail-active":active?"true":"false",onClick,style:{width:42,height:42,margin:"2px auto",display:"flex",alignItems:"center",justifyContent:"center",borderRadius:13,border:"none",background:active?"color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,var(--dsw-alias-bg-layer-1))":"transparent",color:active?"var(--dsw-alias-label-primary)":"var(--dsw-alias-label-secondary)",cursor:"pointer",flexShrink:0,position:"relative",boxShadow:active?"inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 24%,var(--dsw-alias-border-l2)),0 10px 20px -18px color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,transparent)":"none"},children:[child,active&&(0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{position:"absolute",left:0,top:10,bottom:10,width:2,borderRadius:4,background:"var(--dsw-alias-state-business-primary)",boxShadow:"0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)"}})]},key);
  // workspace:true 字面量是 check-patch-yaml 守门对账 RAIL 清单的钉串（rail 代码本身
  // 不读它，但门禁按它核对 gaea-memory 等条目在册——2026-12-19 审计核实后保留不删）。
  const RAIL=[{id:"chat",label:"聊天",board:"聊天",workspace:true,icon:__GAEA_BOARD_META["聊天"].icon},{id:"code",label:"编程",board:"编程",workspace:true,icon:__GAEA_BOARD_META["编程"].icon},{id:"gaea-cost",label:"造价",board:"造价",workspace:true,icon:__GAEA_BOARD_META["造价"].icon},{id:"gaea-proposal",label:"方案",board:"方案",workspace:true,icon:__GAEA_BOARD_META["方案"].icon},{id:"gaea-wenxue",label:"文学",board:"文学",workspace:true,icon:__GAEA_BOARD_META["文学"].icon},{id:"gaea-dream",label:"绘梦",board:"绘梦",workspace:true,icon:__GAEA_BOARD_META["绘梦"].icon},{id:"gaea-modelcenter",label:"模型中心",board:"模型中心",workspace:true,icon:__GAEA_BOARD_META["模型中心"].icon},{id:"gaea-toolbox",label:"工具箱",board:"工具箱",workspace:true,icon:__GAEA_BOARD_META["工具箱"].icon},{id:"gaea-memory",label:"记忆库",board:"记忆库",workspace:true,icon:__GAEA_BOARD_META["记忆库"].icon},{id:"gaea-pantheon",label:"众神殿",board:"众神殿",workspace:true,icon:__GAEA_BOARD_META["众神殿"].icon}];
  const DSH=[{id:"plugins",label:"插件",group:"tools",icon:__GAEA_RAIL_GLYPHS.plugins},{id:"dsh-market",label:"插件市场",group:"tools",icon:__GAEA_RAIL_GLYPHS.market},{id:"schedules",label:"自动化任务",group:"tools",icon:__GAEA_RAIL_GLYPHS.schedules},{id:"dsh-context",label:"上下文洞察",group:"tools",icon:__GAEA_RAIL_GLYPHS.context}];
  const openBoard=async b=>{try{const mode=(__GAEA_BOARD_META[b.label]||{}).mode||"panel";if(mode!=="workspace"){if(!collapsed)toggleSidebar();selectPanel(b.id);return}if(collapsed&&b.id!=="gaea-wenxue")toggleSidebar();if(b.id==="gaea-pantheon"){__gaeaSetBoardState(b.label,null,null);selectPanel(b.id);return}if(b.id==="chat"){__gaeaSetBoardState(b.label,"default-workspace",null);const items=workspaceSnapshot.items||[];const ws=items.find(w=>w.title==="default-workspace"||/default-workspace/i.test(w.path||""))||items[0];if(ws)await Promise.resolve(startSession(ws.workspaceId));else await openDefaultBoard();return}const next=(workspaceSnapshot.items||[]).find(w=>(assignments[w.workspaceId]||[]).includes(b.label));let targetWorkspaceId;if(next){__gaeaSetBoardState(b.label,String(next.path||"").replace(/[\\\\/]+$/,"").split(/[\\\\/]/).pop(),next.workspaceId);targetWorkspaceId=next.workspaceId;await openWorkspace(next.workspaceId)}else{__gaeaSetBoardState(b.label,null,null);await switchBoard(b);targetWorkspaceId=(window).__GAEA_BOARD_WS__;if(targetWorkspaceId)mergeAssignments({[targetWorkspaceId]:[b.label]})}if(b.id==="code"&&targetWorkspaceId){await Promise.resolve(startSession(targetWorkspaceId))}else if(b.id==="gaea-wenxue"){selectPanel("gaea-wenxue");const t0=Date.now();const wxT=setInterval(()=>{if(collapsedRef.current){clearInterval(wxT);return}toggleSidebarRef.current();if(Date.now()-t0>5000)clearInterval(wxT)},300)}else if(b.id!=="code"){selectPanel(b.id)}return}catch(e){console.warn("gaea-sidebar open board failed",e)}};
  const openBoardRef=react.useRef(openBoard);openBoardRef.current=openBoard;
  // gaea-open-board 事件由 gaea-desktop boardHomes 派发（活）；gaea-start-board-session
  // 与 gaea-open-session 两个监听无任何派发方，删（2026-12-19 审计）。
  react.useEffect(()=>{const onOpen=e=>{const label=e&&e.detail&&e.detail.label;const target=RAIL.find(b=>b.label===label);if(target){void openBoardRef.current(target);return}const tool=DSH.find(p=>p.label===label);if(tool)selectPanel(tool.id)};window.addEventListener("gaea-open-board",onOpen);return()=>{window.removeEventListener("gaea-open-board",onOpen)}},[]);
  const allowedWorkspaceKey=Array.from(allowedWorkspaceIds).sort().join("|");
  // 导轨常驻左侧不隐藏（2026-12-27 用户令）。根因：上游在标题栏覆盖条模式（桌面壳的
  // html[data-windows-titlebar]）下把「收起的侧栏」做成整列 0 宽——
  //   const collapsedWidth=!sidebarOccupied||drawer||darwin||windowsTitlebar?0:56
  // 官方靠标题栏上一枚切换钮代替收起态的窄条；我们的一级导轨住在那一列里，列一收（开入口面板、
  // 全幅面板自动收起、用户手动收起）就被 overflow:hidden 夹没了。这里盯着布局框的行内列宽：
  // 标题栏模式下只要处于收起态，就把第一列改回导轨的 56px。上游每次渲染都会把列宽写回去，
  // 所以用 MutationObserver 盯 style 属性；自己的写回不会再触发改写（只认开头的 0px），不成环。
  react.useEffect(()=>{
    const RAIL=56;
    const apply=()=>{
      if(!document.documentElement.hasAttribute("data-windows-titlebar"))return;
      const frame=document.querySelector('[class*="_frame"][data-sidebar-collapsed="true"]');
      if(!frame)return;
      const cols=frame.style.gridTemplateColumns;
      if(cols&&/^0px\\s/.test(cols))frame.style.gridTemplateColumns=RAIL+"px"+cols.slice(3);
      if(frame.style.getPropertyValue("--dsh-windows-sidebar-width")==="0px")frame.style.setProperty("--dsh-windows-sidebar-width",RAIL+"px");
    };
    apply();
    const observer=new MutationObserver(apply);
    // 只盯布局框自己的 style / data-sidebar-collapsed（挂载时它还没出现才退回整棵子树）
    const frame=document.querySelector('[class*="_frame"]');
    observer.observe(frame||document.body,{attributes:true,subtree:!frame,attributeFilter:["style","data-sidebar-collapsed"]});
    return()=>observer.disconnect();
  },[]);
  const allowedSessionKey=Array.from(allowedSessionIds).sort().join("|");
  // ── 工作区树列过滤器 ──CSS 规则表方案（不是逐行改 style——那要在渲染后跑，
  // 官方树重绘也会冲掉内联隐藏）。规则按 data-row-key 生成进常驻 <style>：行一
  // 挂载就被既有规则盖住，展开「其余会话」不闪其它板块或隐私行。三类行都按所属工作区判定：
  //   workspace:<wid> / session:<sid> / overflow:<wid>（「展开其余 N 个会话」按钮，
  //   键就是所属工作区 id——2026-12-16 用户抓到的漏点）。
  //   ①隐私：书架隐藏清单里的书，其工作区行+会话行+展开钮任何板块都摘（清单读
  //     window.__gaeaWenxuePrivacy.hiddenList——gaea-wenxue 暴露，同源同键）；
  //   ②板块：所有工作区型板块只列归入当前板块的工作区；文学另纳入 tuwen 根 /
  //     名为「文学」的书库工作区；入口面板不限制；
  //   现工作区（含当前选中会话的行）永远豁免——正在用的列不消失，续读不断。
  // 判定用文档序游走：project 行后的 session/overflow 行归属该项目行（平铺/嵌套
  // 树形都成立）；映射进 known 表常驻，宿主树重渲染也即刻被规则覆盖。
  const assignmentsKey=JSON.stringify(assignments);
  react.useEffect(()=>{
    const styleEl=document.createElement("style");
    styleEl.setAttribute("data-gaea-tree-filter","");
    document.head.appendChild(styleEl);
    const known=new Map();
    let raf=0;
    const applyTreeFilter=()=>{
      raf=0;
      const hiddenList=((window).__gaeaWenxuePrivacy&&window.__gaeaWenxuePrivacy.hiddenList?window.__gaeaWenxuePrivacy.hiddenList():null)||[];
      const currentBoard=board;
      const wenxueBoard=currentBoard==="文学";
      const boardRestricted=((__GAEA_BOARD_META[currentBoard]||{}).mode||"panel")==="workspace";
      const items=(wsSnapRef.current.items||[]);
      const hiddenWids=new Set();const lit=new Set();const boardAllowedWids=new Set();
      items.forEach(w=>{
        const wid=String(w.workspaceId);const title=String(w.title||"").trim();
        if(hiddenList.includes(title))hiddenWids.add(wid);
        if(wenxueBoard){
          const BS=String.fromCharCode(92);let p=String(w.path||"");while(p.length&&(p.endsWith(BS)||p.endsWith("/")))p=p.slice(0,-1);p=p.split(BS).join("/");
          const np=p.toLowerCase();
          if(np==="c:/ai/tuwen"||np.startsWith("c:/ai/tuwen/")||title==="文学"||(assignments[w.workspaceId]||[]).includes("文学"))lit.add(wid);
        }
        if((assignments[w.workspaceId]||[]).includes(currentBoard)||lit.has(wid))boardAllowedWids.add(wid);
      });
      const sel=document.querySelector('[data-row-key^="session:"][aria-selected="true"]');
      let activeWid="";let walker=sel;
      while(walker&&walker.getAttribute){const k=walker.getAttribute("data-row-key");if(k&&k.indexOf("workspace:")===0){activeWid=k.slice(10);break}walker=walker.parentElement}
      const rows=document.querySelectorAll('[data-row-key^="workspace:"],[data-row-key^="session:"],[data-row-key^="overflow:"]');
      let curWid="";let curHide=false;
      rows.forEach(r=>{
        const key=r.getAttribute("data-row-key")||"";
        if(key.indexOf("workspace:")===0){
          curWid=key.slice(10);
          curHide=hiddenWids.has(curWid)||(wenxueBoard&&curWid!==activeWid&&!lit.has(curWid));
          if(curWid===activeWid)curHide=false;
        }
        const rowWid=key.indexOf("workspace:")===0?key.slice(10):key.indexOf("overflow:")===0?key.slice(9):curWid;
        const boardHide=boardRestricted&&!boardAllowedWids.has(rowWid);
        known.set(key,curHide||boardHide);
      });
      let css="";
      known.forEach((hide,key)=>{if(hide)css+='[data-row-key="'+key+'"]{display:none!important}'});
      styleEl.textContent=css;
    };
    const schedule=()=>{if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=0;applyTreeFilter()})};
    applyTreeFilter();
    const obs=new MutationObserver(schedule);
    obs.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-row-key","aria-selected"]});
    window.addEventListener("gaea.wenxue.privacy",schedule);
    window.addEventListener("focus",schedule);
    return()=>{obs.disconnect();window.removeEventListener("gaea.wenxue.privacy",schedule);window.removeEventListener("focus",schedule);if(raf)cancelAnimationFrame(raf);styleEl.remove()};
  },[board,assignmentsKey,allowedWorkspaceKey,allowedSessionKey]);
  react.useLayoutEffect(()=>{
    if(boardMode!=="workspace")return;
    const root=document.querySelector("[data-gaea-official-workspace]");
    if(!root)return;
    const apply=()=>{
      const addWorkspace=root.querySelector('button[aria-label="添加工作区"]');
      if(addWorkspace)addWorkspace.style.display=boardMeta.fixedWorkspace?"none":"";
    };
    apply();
    const observer=new MutationObserver(apply);
    observer.observe(root,{childList:true,subtree:true});
    // 树行「在<板块>中新建会话」按钮（uw.createInWorkspace 的用户入口）在捕获
    // 阶段拦下，按板块预设建档（框架内部对 createInWorkspace 的调用不受影响）。
    const onNewSessionClick=(e)=>{
      const tgt=e.target;const b=tgt&&tgt.closest?tgt.closest("button"):null;
      if(!b)return;
      const label=(b.getAttribute("aria-label")||"")+" "+(b.textContent||"");
      if(!/中新建会话/.test(label))return;
      if(!boardMeta.preset)return;
      const row=b.closest('[role="treeitem"][data-row-key]');
      const key=row?row.getAttribute("data-row-key")||"":"";
      if(!key.startsWith("workspace:"))return;
      const wid=key.slice("workspace:".length);
      if(!wid)return;
      e.preventDefault();e.stopPropagation();
      Promise.resolve(createPresetIn(wid,boardMeta.preset)).catch(()=>{});
    };
    // 文学板块「添加工作区」与书架面板「新建书籍」= 新建书：强制建在 C:\\\\AI\\\\tuwen 下
    // （M4.2 用户拍板，方便管理）。捕获阶段拦按钮，弹框收 书名+成人等级（+可选
    // 题材/目标字数/简介）后建骨架、落盘书籍信息.md（旁车 /api/book/create，V4
    // wenxueWriteBookInfo 同构）并注册工作区打开。等级决定三件事：书籍信息的分级
    // 口径与恒守线行、无限制档的执行契约节、隐私遮罩是否武装。书架按钮在宿主主区
    // （fork-sidebar 的侧栏根监听收不到），单独挂 document 级捕获监听。
    const openWxNewbookDialog=()=>{
      if(document.getElementById("gaea-wx-newbook"))return;
      const ov=document.createElement("div");
      ov.id="gaea-wx-newbook";
      ov.style.cssText="position:fixed;inset:0;z-index:9999;background:var(--dsw-alias-bg-mask-1);display:flex;align-items:center;justify-content:center";
      ov.innerHTML='<div style="background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:16px;width:380px;font-size:13px;color:var(--dsw-alias-label-primary)">'
        +'<div style="margin-bottom:8px;font-weight:600">新书名（将建在 C:\\\\AI\\\\tuwen 下）</div>'
        +'<input id="gaea-wx-newbook-name" placeholder="如 孺子帝" style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:13px;color:inherit;background:transparent"/>'
        +'<div style="margin-top:10px;display:flex;align-items:center;gap:8px">'
        +'<label for="gaea-wx-newbook-level" style="flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)">成人等级</label>'
        +'<select id="gaea-wx-newbook-level" style="flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent">'
        +'<option>全年龄</option><option>轻度（暗示级）</option><option>成人（限制级）</option><option>深度成人（无限制）</option>'
        +'</select></div>'
        +'<div id="gaea-wx-newbook-hint" style="margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))"></div>'
        +'<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary)">更多设定（可留空）</summary>'
        +'<input id="gaea-wx-newbook-genre" placeholder="题材，如 都市异闻" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
        +'<input id="gaea-wx-newbook-words" placeholder="目标字数，如 80 万" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
        +'<textarea id="gaea-wx-newbook-intro" rows="3" placeholder="一句话简介" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent;resize:vertical;font-family:inherit"></textarea>'
        +'</details>'
        +'<div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end">'
        +'<button id="gaea-wx-newbook-cancel" style="padding:4px 12px;border-radius:6px">取消</button>'
        +'<button id="gaea-wx-newbook-ok" style="padding:4px 12px;border-radius:6px">创建</button></div></div>';
      document.body.appendChild(ov);
      const inp=document.getElementById("gaea-wx-newbook-name");
      const level=document.getElementById("gaea-wx-newbook-level");
      const hint=document.getElementById("gaea-wx-newbook-hint");
      const HINTS={"全年龄":"无成人内容；亲密与暴力不直接呈现。","轻度（暗示级）":"亲密与暴力以暗示、淡出处理，无直接描写。","成人（限制级）":"可直接描写成人内容与暴力，以叙事必要为度。","深度成人（无限制）":"零限制档：题材零限制正面直写；本书武装失焦遮罩，会话注入执行契约。"};
      const showHint=()=>{hint.textContent=HINTS[level.value]||"";};
      showHint();
      level.onchange=showHint;
      inp.focus();
      const close=()=>{const n=document.getElementById("gaea-wx-newbook");if(n)n.remove();document.removeEventListener("keydown",wxNewbookKey,true);};
      const wxNewbookKey=(ev)=>{if(ev.key==="Escape"){ev.stopPropagation();close();}};
      document.addEventListener("keydown",wxNewbookKey,true);
      document.getElementById("gaea-wx-newbook-cancel").onclick=close;
      ov.addEventListener("click",(ev)=>{if(ev.target===ov)close();});
      const create=(clean,fields)=>{
        // 两步：①旁车建书骨架 + 落盘书籍信息.md（宿主侧 mkdir/写盘——web 端无原生能力）；
        // ②injectProps.createBookWorkspace（Fork-4 闭包持 ctx）注册工作区并打开。
        Promise.resolve(fetch('/gaea/wapi/book/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:clean,...fields})})).then(async(r)=>{
          const j=await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}));
          if(!j.ok)throw new Error(j.error||('HTTP '+r.status));
          return createBookWorkspace(clean);
          }).then(async(wid)=>{
          await new Promise(r=>setTimeout(r,300));
          mergeAssignments({[wid]:["文学"]});
          // openBoardWorkspace 第二参带板块预设：新书工作区里直接起 wenxue 空白会话
          //（与书架「开始编辑」createNamed({agentPreset:'wenxue'}) 同口径），
          // 不带预设会落一个默认档会话进书工作区。本函数在工厂作用域没有 ctx，
          // 不能直接摸 workspaceNavigation（只活在 apply 里）——走 injectProps 桥。
          await openWorkspace(wid,"wenxue");
        }).catch(err=>{console.warn("gaea wenxue add workspace failed",err);notifyError("新建书失败",err&&err.message||err)});
      };
      document.getElementById("gaea-wx-newbook-ok").onclick=()=>{
        const name=inp.value;
        const clean=name.replace(/[\\\/:*?"<>|]/g,"_").trim();
        if(!clean){inp.focus();return;}
        const genre=document.getElementById("gaea-wx-newbook-genre");
        const words=document.getElementById("gaea-wx-newbook-words");
        const intro=document.getElementById("gaea-wx-newbook-intro");
        const fields={adultLevel:level.value||"全年龄",genre:genre?genre.value.trim():"",targetWords:words?words.value.trim():"",intro:intro?intro.value.trim():""};
        close();
        create(clean,fields);
      };
      inp.addEventListener("keydown",(ev)=>{if(ev.key==="Enter"){document.getElementById("gaea-wx-newbook-ok").onclick();}});
    };
    // 官方「添加工作区」只在文学板块接管（侧栏根捕获）；书架面板「新建书籍」在宿主
    // 主区——挂 document 捕获才收得到，且任何板块下都有效。
    const onAddWorkspaceClick=(e)=>{
      const b=e.target&&e.target.closest?e.target.closest('button[aria-label="添加工作区"]'):null;
      if(!b||__gaeaBoard!=="文学")return;
      e.preventDefault();e.stopPropagation();
      openWxNewbookDialog();
    };
    const onNewbookClick=(e)=>{
      const b=e.target&&e.target.closest?e.target.closest('[data-gaea-newbook]'):null;
      if(!b)return;
      e.preventDefault();e.stopPropagation();
      openWxNewbookDialog();
    };
    root.addEventListener("click",onNewSessionClick,true);
      root.addEventListener("click",onAddWorkspaceClick,true);
    document.addEventListener("click",onNewbookClick,true);
    return()=>{observer.disconnect();root.removeEventListener("click",onNewSessionClick,true);root.removeEventListener("click",onAddWorkspaceClick,true);document.removeEventListener("click",onNewbookClick,true);};
  },[board,boardMode,allowedWorkspaceKey,allowedSessionKey]);
  const styles=(0,react_jsx_runtime.jsx)("style",{children:"[data-gaea-rail]{position:relative;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 68%,transparent),color-mix(in srgb,var(--dsw-alias-bg-base) 92%,transparent));box-shadow:inset -1px 0 0 color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);}[data-gaea-rail-home]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}[data-gaea-rail-home]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-1))!important;transform:translateY(-1px);}[data-gaea-rail-home]:active{transform:scale(.94);}[data-gaea-rail-item]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),color 200ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}[data-gaea-rail-item] svg{display:block;transition:transform 320ms cubic-bezier(.22,.78,.22,1),opacity 220ms cubic-bezier(.22,.78,.22,1);}[data-gaea-rail-item]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5.5%,transparent)!important;color:var(--dsw-alias-label-primary)!important;}[data-gaea-rail-item]:hover svg{transform:translateY(-1px) scale(1.045);}[data-gaea-rail-item]:active{transform:scale(.94);}[data-gaea-rail-item]:focus-visible,[data-gaea-rail-home]:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;}[data-gaea-rail-item][data-gaea-rail-active=true]{color:var(--dsw-alias-label-primary)!important;}[data-gaea-rail-item][data-gaea-rail-active=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,var(--dsw-alias-bg-layer-1))!important;}[data-gaea-rail-item][data-gaea-rail-active=true] svg{transform:scale(1.035);}[data-gaea-rail-divider]{height:1px;width:24px;background:linear-gradient(90deg,transparent,var(--dsw-alias-border-l2) 24%,var(--dsw-alias-border-l2) 76%,transparent);margin:6px 0;flex:none;}[data-gaea-board-header]{border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 38%,transparent),transparent);}[data-gaea-board-header-button]:hover,[data-gaea-new-session]:hover{background:var(--dsw-alias-interactive-bg-hover)!important;}[data-gaea-new-session]{transition:background-color 140ms ease,transform 140ms ease;}[data-gaea-new-session]:active{transform:scale(.985);}@media (prefers-reduced-motion:reduce){[data-gaea-rail-home],[data-gaea-rail-item],[data-gaea-rail-item] svg,[data-gaea-new-session]{transition:none!important;}}[data-gaea-assign-toggle]:hover,[data-gaea-assign-option]:hover{background:var(--dsw-alias-interactive-bg-hover)!important;}[data-gaea-assign-option]:hover{color:var(--dsw-alias-label-primary)!important;}[data-gaea-assign-select][aria-expanded=true]{background:var(--dsw-alias-bg-layer-2)!important;box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2);}[data-gaea-assign-toggle][aria-expanded=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}[data-gaea-assign-panel]::-webkit-scrollbar{width:6px}[data-gaea-assign-panel]::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2);border-radius:3px}[data-gaea-rail] div:has(>[data-slot='settings.launcher']){flex-direction:column;height:auto;width:56px;align-items:center;gap:8px;padding:6px 0 8px;}[data-gaea-rail] [data-dshm-footer-group]{flex-direction:column;height:auto;width:auto;gap:8px;align-items:center;}"});
  const fullCanvasStyle=(0,react_jsx_runtime.jsx)("style",{children:"html:is([data-gaea-cost-view=active],[data-gaea-proposal-view=active],[data-gaea-wenxue-view=active]) [data-conversation-content] [data-composer-seat]{display:none!important}"});
  const brand=renderSlot("sidebar.brand.mark",{size:24},{fallback:(0,react_jsx_runtime.jsx)("span",{style:{fontSize:17,fontWeight:700},children:"G"})});
  const rail=(0,react_jsx_runtime.jsxs)("div",{"data-gaea-rail":true,style:{width:56,flexShrink:0,display:"flex",flexDirection:"column",alignItems:"center",padding:"9px 0 10px",gap:2,overflowY:"auto",borderRight:"1px solid var(--dsw-alias-border-l2)",height:"100%",boxSizing:"border-box"},children:[
    collapsed&&railButton("sidebar-expand","展开侧边栏",(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPanelLeftOutlineRegular,{size:19}),false,toggleSidebar),
    (0,react_jsx_runtime.jsx)("button",{type:"button","data-gaea-rail-home":true,title:"Gaea 首页","aria-label":"Gaea 首页","aria-current":activePanelId==="gaea-home"?"page":void 0,"data-gaea-rail-active":activePanelId==="gaea-home"?"true":"false",onClick:()=>{selectPanel("gaea-home");if(!collapsed)toggleSidebar()},style:{width:42,height:42,margin:"0 auto 6px",display:"flex",alignItems:"center",justifyContent:"center",border:"none",borderRadius:14,background:activePanelId==="gaea-home"?"color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-layer-1))":"color-mix(in srgb,var(--dsw-alias-bg-layer-1) 86%,transparent)",cursor:"pointer",color:"var(--dsw-alias-label-primary)",flexShrink:0,boxShadow:activePanelId==="gaea-home"?"inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,var(--dsw-alias-border-l2)),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,transparent)":"inset 0 0 0 1px var(--dsw-alias-border-l2),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent)"},children:brand}),
    RAIL.map(b=>railButton(b.id,b.label,icon(b.icon,21,b.id),activePanelId===b.id||board===b.label,()=>{void openBoard(b)})),
    // DSH 面板（插件 / 插件市场 / 自动化任务 / 上下文洞察）2026-12-27 起回到左列里官方面板清单的
    // 原位（工作区列表上方，用户令）。只在收起态——列里看不到那份清单——还留在导轨上。
    collapsed&&(0,react_jsx_runtime.jsx)("div",{"data-gaea-rail-divider":true,"aria-hidden":"true"}),
    collapsed&&DSH.map(p=>railButton(p.id,p.label,icon(p.icon,21,p.id),activePanelId===p.id,()=>selectPanel(p.id))),
    (0,react_jsx_runtime.jsx)("div",{style:{flex:1,minHeight:8}}),
    (0,react_jsx_runtime.jsx)("div",{style:{width:40,display:"flex",justifyContent:"center"},children:renderSlot("sidebar.settings",{})})
  ]});
  if(collapsed)return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",display:"flex"},children:[styles,fullCanvasStyle,rail]});
  const boardHeader=(0,react_jsx_runtime.jsxs)("header",{"data-gaea-board-header":true,style:{flex:"none",display:"flex",flexDirection:"column",padding:"12px 10px 10px",boxSizing:"border-box"},children:[
    (0,react_jsx_runtime.jsxs)("div",{style:{display:"flex",alignItems:"center",gap:9,minWidth:0},children:[
      (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{width:32,height:32,borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",flex:"none",background:"var(--dsw-alias-bg-layer-2)",color:"var(--dsw-alias-label-primary)",boxShadow:"inset 0 0 0 .5px var(--dsw-alias-border-l2)"},children:icon(boardMeta.icon,17)}),
      (0,react_jsx_runtime.jsxs)("span",{style:{minWidth:0,flex:1,display:"flex",flexDirection:"column",gap:1},children:[
        (0,react_jsx_runtime.jsx)("strong",{style:{fontSize:14,fontWeight:650,lineHeight:"18px",color:"var(--dsw-alias-label-primary)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},children:board}),
        (0,react_jsx_runtime.jsx)("span",{style:{fontSize:10.5,lineHeight:"14px",color:"var(--dsw-alias-label-tertiary)"},children:"入口面板"})
      ]}),
      (0,react_jsx_runtime.jsx)("button",{type:"button","data-gaea-board-header-button":true,title:"收起侧边栏","aria-label":"收起侧边栏",onClick:toggleSidebar,style:{width:28,height:28,border:"none",borderRadius:8,display:"flex",alignItems:"center",justifyContent:"center",flex:"none",background:"transparent",color:"var(--dsw-alias-label-secondary)",cursor:"pointer"},children:(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPanelLeftOutlineRegular,{size:15})})
    ]}),
    boardMode!=="panel"&&(0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-new-session":true,onClick:()=>{void Promise.resolve(startSession()).catch(()=>startSession())},style:{height:36,marginTop:10,border:"none",borderRadius:9,display:"flex",alignItems:"center",justifyContent:"center",gap:7,background:"var(--dsw-alias-bg-layer-2)",color:"var(--dsw-alias-label-primary)",fontSize:12.5,fontWeight:600,cursor:"pointer",boxShadow:"inset 0 0 0 .5px var(--dsw-alias-border-l2)"},children:[(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconNewChatOutlineMedium,{size:15}),"新会话"]})
  ]});
  const panelSection=(0,react_jsx_runtime.jsxs)("section",{"data-gaea-panel-only":true,style:{flex:"1",minHeight:0,padding:"16px 14px",display:"flex",flexDirection:"column",gap:9,color:"var(--dsw-alias-label-secondary)"},children:[
    (0,react_jsx_runtime.jsx)("div",{style:{fontSize:12.5,fontWeight:650,color:"var(--dsw-alias-label-primary)"},children:"入口面板"}),
    (0,react_jsx_runtime.jsx)("div",{style:{fontSize:12,lineHeight:1.6},children:board==="模型中心"?"管理预设模型、能力包模型与本地引擎。":board==="绘梦"?"进入图库与生成入口，直接开始图片创作。":"从这里打开 Gaea 的板块内容。"}),
    (0,react_jsx_runtime.jsx)("div",{style:{marginTop:2,padding:"9px 10px",borderRadius:8,background:"color-mix(in srgb,var(--dsw-alias-bg-layer-1) 72%,transparent)",fontSize:11,lineHeight:1.55,color:"var(--dsw-alias-label-tertiary)"},children:"此板块直接打开内容，不需要工作区。"})
  ]});
  // 入口面板型板块的列里没有官方工作区树，也就没有官方面板清单：DSH 面板的入口在这里补一排
  const toolRows=(0,react_jsx_runtime.jsx)("section",{"data-gaea-tool-rows":true,"aria-label":"工具",style:{flex:"none",padding:"6px 8px",display:"flex",flexDirection:"column",gap:2},children:DSH.map(p=>(0,react_jsx_runtime.jsxs)("button",{key:p.id,type:"button",title:p.label,"aria-label":p.label,onClick:()=>selectPanel(p.id),style:{height:32,border:"none",borderRadius:"var(--dsw-radius-md)",padding:"0 8px",display:"flex",alignItems:"center",gap:8,background:"transparent",color:"var(--dsw-alias-label-primary)",fontSize:13,cursor:"pointer",textAlign:"left"},children:[(0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{display:"inline-flex",color:"var(--dsw-alias-label-secondary)"},children:icon(p.icon,17)}),p.label]},p.id))});
  const sidebarFoot=(0,react_jsx_runtime.jsxs)("div",{style:{flex:"none",borderTop:"1px solid var(--dsw-alias-border-l2)",padding:"4px 8px 6px"},children:[
    renderSlot("sidebar.footer.action",{wide:true}),
    renderSlot("sidebar.settings",{wide:true})
  ]});
  if(boardMode==="workspace"){
    const assignToggle=(0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-assign-toggle":true,title:"工作区归属","aria-label":"工作区归属","aria-haspopup":"dialog","aria-expanded":assignOpen?"true":"false",onClick:()=>setAssignOpen(v=>!v),style:{height:26,border:"none",borderRadius:8,display:"flex",alignItems:"center",gap:5,padding:"0 8px",background:assignOpen?"var(--dsw-alias-bg-layer-2)":"transparent",color:"var(--dsw-alias-label-secondary)",fontSize:11.5,fontWeight:600,cursor:"pointer",flex:"none"},children:["归属",unassignedCount>0&&(0,react_jsx_runtime.jsx)("span",{style:{minWidth:15,height:15,padding:"0 4px",borderRadius:999,background:"var(--dsw-alias-state-business-primary)",color:"var(--dsw-alias-label-primary-inverted)",fontSize:10,fontWeight:600,display:"inline-flex",alignItems:"center",justifyContent:"center"},children:unassignedCount})]});
    const assignPanel=!assignOpen?null:(0,react_jsx_runtime.jsxs)("div",{"data-gaea-assign-panel":true,role:"dialog","aria-label":"工作区归属",style:{position:"absolute",top:"calc(100% + 6px)",right:0,zIndex:80,width:264,maxWidth:"calc(100vw - 96px)",boxSizing:"border-box",background:"var(--dsw-alias-bg-layer-1)",borderRadius:10,boxShadow:"var(--dsw-elevation-panel),inset 0 0 0 .5px var(--dsw-alias-border-l2)",padding:8,display:"flex",flexDirection:"column",gap:6,maxHeight:340,overflowY:"auto"},children:[
      (0,react_jsx_runtime.jsx)("div",{style:{fontSize:11,fontWeight:650,color:"var(--dsw-alias-label-tertiary)",padding:"0 2px"},children:"把工作空间归入板块（可多板块共用）"}),
      managedWorkspaces.length===0?(0,react_jsx_runtime.jsx)("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary)",padding:"6px 2px"},children:"暂无可管理的工作区"}):null,
      managedWorkspaces.map(w=>{
        const owner=boardsOf(w.workspaceId);
        return (0,react_jsx_runtime.jsxs)("div",{style:{borderRadius:8,padding:"7px 8px",background:"color-mix(in srgb,var(--dsw-alias-bg-layer-2) 60%,transparent)",display:"flex",flexDirection:"column",gap:6},children:[
          (0,react_jsx_runtime.jsxs)("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0},children:[
            (0,react_jsx_runtime.jsx)("span",{style:{flex:"1 1 auto",minWidth:0,fontSize:12,fontWeight:600,color:"var(--dsw-alias-label-primary)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},children:w.title||w.workspaceId}),
            (0,react_jsx_runtime.jsx)("span",{style:{flex:"none",fontSize:10,padding:"1px 6px",borderRadius:999,color:owner.length?"var(--dsw-alias-label-secondary)":"var(--dsw-alias-label-tertiary)",background:"var(--dsw-alias-bg-layer-2)"},children:owner.length?owner.join("、"):"未归属"})
          ]}),
          (0,react_jsx_runtime.jsxs)("div",{ref:rowOpenId===w.workspaceId?rowMenuRef:null,style:{position:"relative",display:"flex"},children:[
            (0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-assign-toggle":true,"data-gaea-assign-select":true,"aria-haspopup":"listbox","aria-expanded":rowOpenId===w.workspaceId?"true":"false",onClick:()=>setRowOpenId(rowOpenId===w.workspaceId?null:w.workspaceId),style:{width:"100%",height:24,border:"none",borderRadius:6,padding:"0 8px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:6,background:"var(--dsw-alias-bg-layer-2)",color:owner.length?"var(--dsw-alias-label-primary)":"var(--dsw-alias-label-tertiary)",fontSize:11,cursor:"pointer"},children:[
              (0,react_jsx_runtime.jsx)("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},children:owner.length?owner.join("、"):"选择板块"}),
              (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{display:"inline-flex",flex:"none",transition:"transform 140ms ease",transform:rowOpenId===w.workspaceId?"rotate(180deg)":"none"},children:icon("M6 9l6 6 6-6",12)})
            ]},"trigger"),
            rowOpenId===w.workspaceId&&(0,react_jsx_runtime.jsxs)("div",{"data-gaea-assign-menu":true,role:"listbox","aria-multiselectable":"true",style:{position:"absolute",top:"calc(100% + 4px)",left:0,right:0,zIndex:90,background:"var(--dsw-alias-bg-layer-1)",borderRadius:8,boxShadow:"var(--dsw-elevation-prominent),inset 0 0 0 .5px var(--dsw-alias-border-l2)",padding:4,display:"flex",flexDirection:"column",gap:2},children:[
              ASSIGN_BOARDS.map(b=>{const on=owner.includes(b);return (0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-assign-option":true,role:"option","aria-selected":on?"true":"false",onClick:()=>{toggleAssignment(w.workspaceId,b)},style:{height:26,border:"none",borderRadius:6,padding:"0 7px",display:"flex",alignItems:"center",gap:7,background:"transparent",color:"var(--dsw-alias-label-primary)",fontSize:11.5,cursor:"pointer",textAlign:"left"},children:[
                (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{width:14,height:14,flex:"none",borderRadius:4,display:"inline-flex",alignItems:"center",justifyContent:"center",background:on?"var(--dsw-alias-state-business-primary)":"transparent",boxShadow:on?"none":"inset 0 0 0 .5px var(--dsw-alias-border-l2)",color:on?"var(--dsw-alias-label-primary-inverted)":"transparent"},children:on?icon("M5 10.5l3 3 6.5-7",11):null}),
                (0,react_jsx_runtime.jsx)("span",{style:{flex:1},children:b}),
                on?(0,react_jsx_runtime.jsx)("span",{style:{fontSize:10,color:"var(--dsw-alias-label-tertiary)"},children:"已归属"}):null
              ]},b)}),
              owner.length>0?(0,react_jsx_runtime.jsx)("button",{type:"button","data-gaea-assign-option":true,onClick:()=>{clearAssignment(w.workspaceId)},style:{height:24,border:"none",borderRadius:6,padding:"0 7px",display:"flex",alignItems:"center",gap:7,background:"transparent",color:"var(--dsw-alias-label-tertiary)",fontSize:11,cursor:"pointer",textAlign:"left"},children:"全部移除"},"clear"):null
            ]},"menu")
          ]},w.workspaceId+":assign")
        ]},w.workspaceId);
      })
    ]});
    const workspaceHeader=(0,react_jsx_runtime.jsxs)("header",{"data-gaea-workspace-board-name":true,style:{height:42,flex:"none",display:"flex",alignItems:"center",gap:8,padding:"0 12px",boxSizing:"border-box",borderBottom:"1px solid var(--dsw-alias-border-l2)",background:"linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 36%,transparent),transparent)"},children:[
      (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{display:"inline-flex",color:"var(--dsw-alias-label-primary)"},children:icon(boardMeta.icon,16)}),
      (0,react_jsx_runtime.jsx)("strong",{style:{fontSize:13.5,fontWeight:650,letterSpacing:"-.01em",color:"var(--dsw-alias-label-primary)"},children:board}),
      !boardMeta.fixedWorkspace&&(0,react_jsx_runtime.jsxs)("div",{ref:assignPanelRef,style:{position:"relative",marginLeft:"auto",flex:"none",display:"flex"},children:[assignToggle,assignPanel]})
    ]});
    const baseRenderSlot=props.renderSlot||(()=>null);
    const officialRenderSlot=(key,owner,opts)=>key==="sidebar.settings"?null:baseRenderSlot(key,owner,opts);
    const officialProps=Object.assign({},props,{width:Math.max(width-56,0),renderSlot:officialRenderSlot});
    return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",width,display:"flex",boxSizing:"border-box",overflow:"hidden"},children:[styles,fullCanvasStyle,rail,(0,react_jsx_runtime.jsxs)("div",{"data-gaea-official-workspace":true,style:{flex:"1",minWidth:0,height:"100%",display:"flex",flexDirection:"column",overflow:"hidden"},children:[workspaceHeader,(0,react_jsx_runtime.jsx)("div",{style:{flex:"1",minHeight:0,overflow:"hidden"},children:(0,react_jsx_runtime.jsx)(SidebarRoot,officialProps)})]})]});
  }
  return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",width,display:"flex",boxSizing:"border-box",overflow:"hidden"},children:[styles,fullCanvasStyle,rail,(0,react_jsx_runtime.jsxs)("div",{"data-gaea-board-column":true,style:{flex:"1",minWidth:0,height:"100%",display:"flex",flexDirection:"column",background:"var(--dsw-specific-sidebar-fill)",overflow:"hidden"},children:[boardHeader,panelSection,toolRows,sidebarFoot]})]});
}
exports.inject=inject;return module.exports}`
  js = js.replace(d1, rail)
  patchCount.push('rail component v5')
}



mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, js)
copyFileSync(SRC + '.map', OUT + '.map')
console.log('gaea-sidebar lib/client.js forked:', patchCount.join(', ') || 'no changes')
