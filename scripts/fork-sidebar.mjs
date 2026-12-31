// Fork the official @deepseek-ai/dsh-client-ui-sidebar built bundle into
// gaea-sidebar. Official npm package stays pristine; the fork is our own
// package. Phased surgical patches, each idempotent by marker.
//   Fork-1 re-id；Fork-2 unpinned seed；Fork-3 chatStart；Fork-4 rail wrap；
//   Fork-5 board 工作区切换；Fork-6 会话桥；Fork-7 板块预设建档。
// 2026-12-27 用户令：DSH 面板（插件 / 插件市场 / 自动化任务 / 上下文洞察）回到左列官方面板清单的
// 原位（工作区列表上方），不再常驻导轨（收起态除外）；Gaea 自己的面板与首页不钉。导轨照旧在左侧。
// 2026-12-27 用户令「像工具箱这种一样，把工作空间归属做成一个面板」：导轨加「工作区归属」
// （gaea-assign，面板本体在 gaea-desktop），列头里的归属弹窗整套撤掉；归属键与事件名两边逐字一致。
// 2026-12-19 审计删两件调试残留：__GAEA_PANEL_IDS__ 面板清单 dump（原 Fork-1b）与
// __GAEA_DUMP__/__gaeaSvc 服务形状 dump（原 Fork-3a）——运行面与冒烟零引用。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
// 上游包从脚本所在仓库的 node_modules 读（2026-12-28 前写死 C:/AI/Gaea：干净树验证在别的树里
// 跑时会把主树那份包 fork 进来——基座升级期间两棵树版本不同，fork 出的就是旧基座的侧栏）。
const SRC = join(root, '..', 'node_modules', '@deepseek-ai', 'dsh-client-ui-sidebar', 'lib', 'client.js')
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
    'const NO_PANELS=[`gaea-home`,`gaea-wenxue`,`gaea-dream`,`gaea-modelcenter`,`gaea-toolbox`,`gaea-memory`,`gaea-pantheon`,`gaea-assign`]/*__GAEA_UNPINNED_SEED__*/',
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

// Fork-5a: 板块默认工作区桥 createBoardWorkspace（板块名同名的目录不存在就在默认工作区根下建一个，
// 返回 workspaceId）。只建工作区、不开会话——2026-12-28 用户令「点击板块不再新建会话」：点板块只切
// 板块首页，板块首次使用时的工作区改在用户点「新会话」/ 板块首页「新建工作区」时才建。
if (!js.includes('createBoardWorkspace:')) {
  const b2 = 'setPinned:panelPins.setPinned'
  if (!js.includes(b2)) throw new Error('injectProps anchor 2 not found')
  js = js.replace(
    b2,
    'createBoardWorkspace:async b=>{try{const uw=workspaceNavigation;const list=()=>uw.workspaces.list.getSnapshot().items;const norm=p=>(p||"").replace(/[\\\\/]+$/,"");let ws=list().find(w=>norm(w.path).endsWith(b.board));if(!ws){let base;if(b.board==="文学"){base="C:\\\\AI\\\\tuwen"}else{const cur=norm((list()[0]||{}).path);if(!cur)throw new Error(`workspace root unavailable`);base=cur.replace(/[\\\\/]+[^\\\\/]+$/,"")||cur}const rm=ctx.get(`remote.workspace`);if(!rm||!rm.create)throw new Error(`workspace remote unavailable`);const dp=ctx.get(`remote.directoryPicker`);if(dp&&dp.createDirectory){try{await dp.createDirectory(base,b.board)}catch(e){/* web 端无原生建目录能力，目录须预建 */}}const dir=base+"\\\\"+b.board;const made=await rm.create({path:dir});if(!made||made.ok===false)throw new Error(`workspace create failed: `+JSON.stringify(made&&made.error||made).slice(0,220));ws=made.value.workspace;await new Promise(r=>setTimeout(r,300))}return ws.workspaceId}catch(e){console.warn(`gaea-sidebar createBoardWorkspace failed`,e);ctx.notify?.({kind:`error`,title:`新建工作区失败`,description:String(e&&e.message||e)});throw e}},setPinned:panelPins.setPinned',
  )
  patchCount.push('createBoardWorkspace')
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


// Fork-4d v5: wrap = [56px 图标轨 | 官方列(官方面板清单在工作区树上方，2026-12-27 起)]；
// 板点击=切板块+开板块首页、不建会话、不动左列展开 / 收起（2026-12-28）；工作区树由 5c 过滤为当前板。
// 收起态在桌面壳（标题栏覆盖条模式）下上游把这一列做成 0 宽、导轨会被夹没——组件尾部有
// MutationObserver 把第一列改回 56px（只在 html[data-windows-titlebar] 下生效，浏览器不受影响）。
if (!js.includes('function GaeaRailWrap(')) {
  const d1 = 'exports.inject=inject;return module.exports}'
  if (!js.includes(d1)) throw new Error('module tail anchor not found')
  const rail = `
let __gaeaBoard="聊天";try{const __gaeaSaved=(window).__GAEA_BOARD__||localStorage.getItem("gaea.board-current.v2");if(["聊天","编程","造价","方案","文学","众神殿","绘梦","模型中心","工具箱","记忆库","工作区归属"].includes(__gaeaSaved))__gaeaBoard=__gaeaSaved;(window).__GAEA_BOARD__=__gaeaBoard}catch{}const __gaeaBoardLs=new Set();function __gaeaSetBoardState(label,suffix,wsId){__gaeaBoard=label;(window).__GAEA_BOARD__=label;(window).__GAEA_BOARD_WS__=wsId;(window).__GAEA_BOARD_WS_NAME__=suffix||"";try{localStorage.setItem("gaea.board-current.v2",label);window.dispatchEvent(new CustomEvent("gaea-board-changed",{detail:{label,suffix:suffix||"",workspaceId:wsId||null}}))}catch{}__gaeaBoardLs.forEach(l=>l())}
const __GAEA_RAIL_GLYPHS={
  home:"M4.8 10.9 12 4.6l7.2 6.3v6.5a2.2 2.2 0 0 1-2.2 2.2H7a2.2 2.2 0 0 1-2.2-2.2v-6.5Z M10.3 19.6v-4.5a1.5 1.5 0 0 1 1.5-1.5h.4a1.5 1.5 0 0 1 1.5 1.5v4.5Z M12 8.2a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z||",
  chat:"M5.1 7.6A3.4 3.4 0 0 1 8.5 4.2h7a3.4 3.4 0 0 1 3.4 3.4v5a3.4 3.4 0 0 1-3.4 3.4h-2.9l-4.4 3.5.9-3.5a3.4 3.4 0 0 1-3-3.4v-5Z M9.2 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z M14.8 9.6a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Z||",
  code:"M4.4 7a2.6 2.6 0 0 1 2.6-2.6h10A2.6 2.6 0 0 1 19.6 7v10a2.6 2.6 0 0 1-2.6 2.6H7A2.6 2.6 0 0 1 4.4 17V7Z M8.8 9l3 2.5-3 2.5a.9.9 0 0 1-.9-.9v-3.2a.9.9 0 0 1 .9-.9Z M13.1 13.9h3.4a.8.8 0 0 1 0 1.6h-3.4a.8.8 0 0 1 0-1.6Z||",
  cost:"M8.4 3.9h7.2a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H8.4a2.2 2.2 0 0 1-2.2-2.2V6.1a2.2 2.2 0 0 1 2.2-2.2Z M8.5 6.2h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z M9.3 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M12 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M14.7 10.15a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3Z M8.5 14.6h7a1.05 1.05 0 0 1 0 2.1h-7a1.05 1.05 0 0 1 0-2.1Z||",
  proposal:"M5.3 3.9h11.4a2.2 2.2 0 0 1 2.2 2.2v11.8a2.2 2.2 0 0 1-2.2 2.2H5.3a1.4 1.4 0 0 1-1.4-1.4V5.3a1.4 1.4 0 0 1 1.4-1.4Z M7.2 3.9h1.3v16.2H7.2Z M9.9 6.8h6.4a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z M9.9 9.6h4.2a.8.8 0 0 1 0 1.6H9.9a.8.8 0 0 1 0-1.6Z||",
  wenxue:"M4.4 6.9c2.5-.7 4.9-.2 7.1 1.5v10.3c-2.2-1.6-4.6-2.1-7.1-1.5V6.9Z M19.6 6.9c-2.5-.7-4.9-.2-7.1 1.5v10.3c2.2-1.6 4.6-2.1 7.1-1.5V6.9Z||",
  dream:"M4.4 8.2A2.6 2.6 0 0 1 7 5.6h10a2.6 2.6 0 0 1 2.6 2.6v7.6a2.6 2.6 0 0 1-2.6 2.6H7a2.6 2.6 0 0 1-2.6-2.6V8.2Z M15.9 8.1a1.35 1.35 0 1 1 0 2.7 1.35 1.35 0 0 1 0-2.7Z M4.4 16.9c.6-.7 3.3-3.4 4-4.1l2.6 2.6 1.8-1.8 5.8 5.5v.3H7a2.6 2.6 0 0 1-2.5-2Z|M19.6 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z",
  modelcenter:"M12 7.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6Z M12 9.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2Z|M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2Z M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z|M12 2.3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M4.7 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z M19.3 15.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z",
  toolbox:"M3.6 9.2a2 2 0 0 1 2-2h1.7V6.3a2 2 0 0 1 2-2h5.4a2 2 0 0 1 2 2v.9h1.7a2 2 0 0 1 2 2v7.2a2.2 2.2 0 0 1-2.2 2.2H5.8a2.2 2.2 0 0 1-2.2-2.2V9.2Z M10.7 12.1h2.6v2.7h-2.6Z M3.6 12.7h5.9v1.4H3.6Z M14.5 12.7h5.9v1.4h-5.9Z||",
  memory:"M5.3 7.4c0-1.6 3-2.9 6.7-2.9s6.7 1.3 6.7 2.9v9.2c0 1.6-3 2.9-6.7 2.9s-6.7-1.3-6.7-2.9V7.4Z M5.3 8.9c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V8.9Z M5.3 12.4c0 1.55 3 2.8 6.7 2.8s6.7-1.25 6.7-2.8v1.3c0 1.55-3 2.8-6.7 2.8s-6.7-1.25-6.7-2.8V12.4Z||",
  pantheon:"M3.6 10.6 12 4.2l8.4 6.4v1.5H3.6v-1.5Z M4.6 12.7h14.8v1H4.6Z M5.9 14.5h2.1v4.7H5.9Z M10.95 14.5h2.1v4.7h-2.1Z M16 14.5h2.1v4.7H16Z M4.3 19.9h15.4v1.1H4.3Z||",
  assign:"M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.8l1.9 2.1h6.7a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M9.2 13.35h4.6a.75.75 0 0 1 0 1.5H9.2a.75.75 0 0 1 0-1.5Z M13.7 11.8l3.1 2.3-3.1 2.3Z||",
  plugins:"M7.8 8.7h8.4v3.6a4.2 4.2 0 0 1-4.2 4.2 4.2 4.2 0 0 1-4.2-4.2V8.7Z M12 9.7l1.6 1.8-1.6 1.8-1.6-1.8Z M9.5 3.6h1.5v3.2H9.5Z M13 3.6h1.5v3.2H13Z M11.4 16.5h1.2v3.9h-1.2Z||",
  market:"M5.4 8.6h13.2l1.2 11H4.2l1.2-11Z M9.1 8.4V7.3a2.9 2.9 0 0 1 5.8 0v1.1h-1.5V7.3a1.4 1.4 0 0 0-2.8 0v1.1H9.1Z||M19.2 2.6c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z",
  schedules:"M12 4.3a7.7 7.7 0 1 1 0 15.4 7.7 7.7 0 0 1 0-15.4Z M11.25 8.2h1.5v4.3h-1.5Z M12.15 11.3l1.5-1.5 1.05 1.05-1.5 1.5Z||",
  context:"M10.2 4.5a5.9 5.9 0 1 1 0 11.8 5.9 5.9 0 0 1 0-11.8Z M10.2 7.1a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6Z M14.3 15.4l3.9 3.9a.8.8 0 0 1-1.13 1.13l-3.9-3.9a.8.8 0 0 1 1.13-1.13Z|M10.2 9.9a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z",
  folder:"M3.7 8a2.1 2.1 0 0 1 2.1-2.1h3.9l1.9 2.1h6.6a2.1 2.1 0 0 1 2.1 2.1v7.4a2.1 2.1 0 0 1-2.1 2.1H5.8a2.1 2.1 0 0 1-2.1-2.1V8Z M3.7 10.7h16.6v1.3H3.7Z||",
};
const __GAEA_BOARD_META={"聊天":{label:"聊天",mode:"workspace",workspace:"default-workspace",fixedWorkspace:true,preset:"chat",icon:__GAEA_RAIL_GLYPHS.chat},"编程":{label:"编程",mode:"workspace",workspace:"编程",preset:"code",icon:__GAEA_RAIL_GLYPHS.code},"造价":{label:"造价",mode:"workspace",workspace:"造价",preset:"cost",icon:__GAEA_RAIL_GLYPHS.cost},"方案":{label:"方案",mode:"workspace",workspace:"方案",preset:"proposal",icon:__GAEA_RAIL_GLYPHS.proposal},"文学":{label:"文学",mode:"workspace",workspace:"文学",preset:"wenxue",icon:__GAEA_RAIL_GLYPHS.wenxue},"绘梦":{label:"绘梦",mode:"panel",icon:__GAEA_RAIL_GLYPHS.dream},"模型中心":{label:"模型中心",mode:"panel",icon:__GAEA_RAIL_GLYPHS.modelcenter},"Gaea 首页":{label:"Gaea 首页",mode:"panel",icon:__GAEA_RAIL_GLYPHS.home},"工具箱":{label:"工具箱",mode:"panel",icon:__GAEA_RAIL_GLYPHS.toolbox},"记忆库":{label:"记忆库",mode:"panel",icon:__GAEA_RAIL_GLYPHS.memory},"众神殿":{label:"众神殿",mode:"workspace",workspace:"众神殿",preset:"pantheon",icon:__GAEA_RAIL_GLYPHS.pantheon},"工作区归属":{label:"工作区归属",mode:"panel",icon:__GAEA_RAIL_GLYPHS.assign}};
const __GAEA_ASSIGNMENTS_KEY="gaea.board-workspaces.v1";
// 点板块不再新建会话（2026-12-28 用户令「点击板块不再新建会话，切到各自板块的首页」）：会话型的
// 四个板块（聊天 / 编程 / 造价 / 方案）开 gaea-board-home（gaea-desktop client/boardHome.tsx），
// 文学（书架）与众神殿自带的面板就是它们的首页。
const __GAEA_BOARD_HOME_IDS={chat:1,code:1,"gaea-cost":1,"gaea-proposal":1};
const __GAEA_WORKSPACE_TITLE_MAP={"default-workspace":"聊天","编程":"编程","造价":"造价","方案":"方案","文学":"文学"};
// 归属真源在宿主（2026-12-28 用户令「归属要各端共用」）：gaea-desktop 起页面时把共享模块的实例挂在
// window.__gaeaBoardAssignments（plugins/_shared/client/boardAssignments.ts，宿主半边
// /api/gaea-board-assignments）。本包是字符串补丁包、不能 import，经这个全局实例读写；实例还没起 /
// 宿主路由不在时退回 localStorage 的同一份缓存（共享模块每次变更都写这个键，口径与旧版逐字相同）。
function __gaeaAssignApi(){const api=(window).__gaeaBoardAssignments;return api&&typeof api.read==="function"?api:null}
// 第一次与宿主的同步做完了没有（共享模块的 synced()，见 _shared/client/boardAssignments.ts 文件头 synced 一段）。
// 本地缓存为空的客户端（全新浏览器配置、清过缓存的手机壳）在这之前读到的归属和 settled 都是空的——
// 启动时的自动归入要是抢在前面跑，全部工作区会被扫进当前板块、再经共享表盖到所有端（2026-12-28 实测）。
// 凡是「读表 → 决定写什么」的地方先看它：实例在就问实例；实例还没起时本地缓存里有东西才算就绪
//（实例起来也是拿它当首屏），空的就等实例同步完广播。
function __gaeaAssignReady(){const api=__gaeaAssignApi();if(api){return typeof api.synced!=="function"||api.synced()===true}try{const raw=JSON.parse(localStorage.getItem(__GAEA_ASSIGNMENTS_KEY)||"{}");return !!(raw&&(raw.settled&&typeof raw.settled==="object"&&Object.keys(raw.settled).length||raw.assignments&&typeof raw.assignments==="object"&&Object.keys(raw.assignments).length))}catch{return true}}
// 等第一次同步做完（没同步过时才等）；实例不在、等不到都放行
function __gaeaAssignWait(){const api=__gaeaAssignApi();return api&&typeof api.whenSynced==="function"?Promise.resolve(api.whenSynced()).catch(()=>{}):Promise.resolve()}
function __gaeaLoadAssignments(){const api=__gaeaAssignApi();if(api){try{return api.read().assignments}catch{}}try{const raw=JSON.parse(localStorage.getItem(__GAEA_ASSIGNMENTS_KEY)||"{}");const src=raw&&raw.assignments&&typeof raw.assignments==="object"?raw.assignments:{};const out={};for(const id of Object.keys(src)){const v=src[id];const list=Array.isArray(v)?v.filter(x=>typeof x==="string"):typeof v==="string"?[v]:[];if(list.length)out[id]=list}return out}catch{return{}}}
// 归属的持久化：{ version: 2, assignments: { 工作区id: 板块名[] }, settled: { 工作区id: true } }。
// settled = 这个工作区的归属已经定过（用户设的，或此前自动归入过）。没有它的话，启动时的自动归入
// 只认内存里「见过的工作区」（每次启动都是空的），列表又晚一拍才到——每次加载都会把所有没归属的
// 工作区扫进当前板块，用户取消掉的归属重启就被改回去（2026-12-27 用户抓到，探针复现）。
function __gaeaSaveAssignments(assignments,settled){const keep=settled===void 0?__gaeaLoadSettled():settled;const api=__gaeaAssignApi();if(api&&typeof api.replace==="function"){try{Promise.resolve(api.replace({assignments:assignments,settled:keep||{}})).catch(()=>{});return}catch{}}try{const out={version:2,assignments:assignments};if(keep&&Object.keys(keep).length)out.settled=keep;localStorage.setItem(__GAEA_ASSIGNMENTS_KEY,JSON.stringify(out))}catch{}}
// settled 读不出来（旧数据没有这一栏）→ null，由首次见到工作区列表时补齐
function __gaeaLoadSettled(){const api=__gaeaAssignApi();if(api){try{return api.read().settled}catch{}}try{const raw=JSON.parse(localStorage.getItem(__GAEA_ASSIGNMENTS_KEY)||"{}");const src=raw&&raw.settled&&typeof raw.settled==="object"?raw.settled:null;return src}catch{return null}}
// 把若干工作区记成「已定」（归属本体不动）
function __gaeaSettle(ids){const api=__gaeaAssignApi();if(api&&typeof api.settle==="function"){try{Promise.resolve(api.settle(ids||[])).catch(()=>{});return}catch{}}try{const st=Object.assign({},__gaeaLoadSettled()||{});for(const id of ids||[])if(id)st[id]=true;__gaeaSaveAssignments(__gaeaLoadAssignments(),st)}catch{}}
function __gaeaPresetStart(uw){return workspaceId=>__gaeaAssignWait().then(()=>{try{const meta=__GAEA_BOARD_META[__gaeaBoard];if(meta&&meta.preset&&meta.mode==="workspace"){const items=uw.workspaces.list.getSnapshot().items||[];let ws=workspaceId;if(!ws){if(meta.fixedWorkspace){ws=(items.find(w=>w.title==="default-workspace"||/default-workspace/i.test(w.path||""))||items[0]||{}).workspaceId}else{const asg=__gaeaLoadAssignments();ws=(items.find(w=>(asg[w.workspaceId]||[]).includes(meta.label))||{}).workspaceId}}if(!ws&&meta.label==="众神殿"&&items.length){ws=items[0].workspaceId;const asg=__gaeaLoadAssignments();const cur=Array.isArray(asg[ws])?asg[ws]:[];if(!cur.includes(meta.label)){asg[ws]=cur.concat([meta.label]);__gaeaSaveAssignments(asg);__gaeaSettle([ws]);try{window.dispatchEvent(new CustomEvent("gaea-board-assignments-changed"))}catch{}}}if(ws){return Promise.resolve(uw.startSession(ws,{agentPreset:meta.preset}))}}}catch(e){console.warn("gaea-sidebar preset startSession failed",e)}return uw.startSession(workspaceId)})}
const __GAEA_PANEL_BOARD_MAP={chat:"聊天",code:"编程","gaea-cost":"造价","gaea-proposal":"方案","gaea-wenxue":"文学","gaea-dream":"绘梦","gaea-modelcenter":"模型中心","gaea-toolbox":"工具箱","gaea-memory":"记忆库","gaea-pantheon":"众神殿","gaea-assign":"工作区归属"};
function GaeaRailWrap(props){
  const collapsed=!!props.collapsed;
  const width=typeof props.width==="number"?props.width:336;
  const renderSlot=props.renderSlot||(()=>null);
  const selectPanel=props.selectPanel||(()=>{});
  const createBoardWorkspace=props.createBoardWorkspace||(async()=>{throw new Error("createBoardWorkspace unavailable")});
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
  // 第一次同步做完之前不做任何自动归入（见 __gaeaAssignReady）
  const [assignReady,setAssignReady]=react.useState(__gaeaAssignReady);
  const knownWorkspaceIds=react.useRef(null);
  const assignmentsSeeded=react.useRef(false);
  const settledRef=react.useRef(null);
  if(settledRef.current===null)settledRef.current=__gaeaLoadSettled()||{};
  react.useEffect(()=>{const sync=()=>{settledRef.current=__gaeaLoadSettled()||{};setAssignments(__gaeaLoadAssignments());setAssignReady(__gaeaAssignReady())};window.addEventListener("gaea-board-assignments-changed",sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener("gaea-board-assignments-changed",sync);window.removeEventListener("storage",sync)}},[]);
  const activePanelId=typeof usePanelInfo==="function"?usePanelInfo(info=>(info&&info.activePanelId)||""):"";
  const board=react.useSyncExternalStore(cb=>{__gaeaBoardLs.add(cb);return()=>__gaeaBoardLs.delete(cb)},()=>__gaeaBoard,()=>__gaeaBoard);
  const boardExpandedRef=react.useRef("");
  // 进入板块时侧栏若被收起（上游对全幅面板自动收起）就展开一次——每个板块的左列都要可见；
  // 同板块内用户手动收起不打扰（board 未变早退）。导轨悬浮化后收起态左列全空，这步是板块左列的唯一保障。
  react.useEffect(()=>{if(boardExpandedRef.current===board)return;boardExpandedRef.current=board;if(collapsed)toggleSidebarRef.current()},[board,collapsed]);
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
  const mergeAssignments=(additions,settledIds)=>{const settle=(settledIds||[]).filter(Boolean);if(!Object.keys(additions).length&&!settle.length)return;// settle 当场记进 settledRef：同一次提交里排在后面的 effect 读到的就是「已定过」，不等 React 跑更新函数
    const st=Object.assign({},settledRef.current||{});for(const id of settle)st[id]=true;settledRef.current=st;setAssignments(prev=>{const next=Object.assign({},prev);for(const id of Object.keys(additions))next[id]=additions[id];__gaeaSaveAssignments(next,st);return next})};
  // 自动归入只认「没定过」的工作区（settled），定过的一律不动——用户设的归属重启后不能被改回去。
  // 等工作区列表到了再跑一次：名字恰好是板块名的默认工作区按名字归入；这一刻在册的工作区全部记成已定
  // （此后自动归入只对此后新出现的工作区生效）。
  react.useLayoutEffect(()=>{
    if(assignmentsSeeded.current)return;
    if(!assignReady)return;
    const items=workspaceSnapshot.items||[];
    if(!items.length)return;
    assignmentsSeeded.current=true;
    const settled=settledRef.current||{};
    const additions={};
    for(const w of items){const owner=__GAEA_WORKSPACE_TITLE_MAP[w.title];if(owner&&!(assignments[w.workspaceId]||[]).length&&!settled[w.workspaceId])additions[w.workspaceId]=[owner]}
    mergeAssignments(additions,items.map(w=>w.workspaceId));
  },[workspaceSnapshot.items,assignReady]);
  // 列表里新出现的工作区：归入当时所在的板块，并记成已定
  react.useLayoutEffect(()=>{
    if(!assignReady)return;
    const ids=new Set((workspaceSnapshot.items||[]).map(w=>w.workspaceId));
    if(knownWorkspaceIds.current===null){knownWorkspaceIds.current=ids;return}
    const settled=settledRef.current||{};
    const additions={};const settle=[];
    for(const id of ids){if(!knownWorkspaceIds.current.has(id)&&boardMode==="workspace"&&!boardMeta.fixedWorkspace&&!(assignments[id]||[]).length&&!settled[id]){additions[id]=[board];settle.push(id)}}
    knownWorkspaceIds.current=ids;
    mergeAssignments(additions,settle);
  },[workspaceSnapshot.items,board,boardMode,assignReady]);
  // 正在用的工作区没归属、也没定过：归入当前板块
  react.useLayoutEffect(()=>{
    if(!assignReady)return;
    if(boardMode!=="workspace"||boardMeta.fixedWorkspace||!currentWorkspace||(assignments[currentWorkspace.workspaceId]||[]).length)return;
    if((settledRef.current||{})[currentWorkspace.workspaceId])return;
    mergeAssignments({[currentWorkspace.workspaceId]:[board]},[currentWorkspace.workspaceId]);
  },[board,boardMode,currentWorkspace?.workspaceId,assignReady]);
  // 板块首页（gaea-desktop client/boardHome.tsx）空态里的「新建工作区」：建板块默认工作区并归入本板块。
  // 本函数在工厂作用域没有 ctx，建目录 / 注册工作区只能走 injectProps 桥——挂个全局函数给面板用。
  react.useEffect(()=>{(window).__gaeaBoardCreateWorkspace=async label=>{const wid=await createBoardWorkspace({board:label});if(wid)mergeAssignments({[wid]:[label]},[wid]);return wid};return()=>{delete (window).__gaeaBoardCreateWorkspace}},[]);
  const newSession=()=>{
    // 归属还没跟宿主对过（刚加载的头一瞬）就先等一下再判断「这个板块有没有工作区」——否则会凭空再建一个板块默认工作区
    const run=()=>{
    const items=wsSnapRef.current.items||[];
    const asg=__gaeaLoadAssignments();
    const hasWorkspace=!!boardMeta.fixedWorkspace||items.some(w=>(asg[w.workspaceId]||[]).includes(board));
    if(hasWorkspace||boardMode!=="workspace"){void Promise.resolve(startSession()).catch(()=>startSession());return}
    // 这个板块还没有工作区（首次使用）：先建板块默认工作区并归入本板块，再按板块预设起会话——
    // 只在用户点「新会话」时做；点板块本身什么都不建
    void createBoardWorkspace({board:board}).then(wid=>{if(!wid)return;mergeAssignments({[wid]:[board]},[wid]);return Promise.resolve(createPresetIn(wid,boardMeta.preset))}).catch(()=>{void Promise.resolve(startSession()).catch(()=>startSession())})
    };
    if(__gaeaAssignReady())run();else void __gaeaAssignWait().then(run,run)
  };
  const icon=(spec,size=20,name)=>{
    const parts=String(spec||"").split("|");
    const solid=parts[0]||"";
    const under=parts[1]||"";
    const accent=parts[2]||"";
    const kids=[
      under?(0,react_jsx_runtime.jsx)("path",{key:"under",d:under,fill:"currentColor","fill-opacity":0.18,stroke:"none"},"under"):null,
      solid?(0,react_jsx_runtime.jsx)("path",{key:"solid",d:solid,fill:"currentColor","fill-rule":"evenodd",stroke:"none"},"solid"):null,
      accent?(0,react_jsx_runtime.jsx)("path",{key:"accent",d:accent,fill:"currentColor",stroke:"none"},"accent"):null
    ].filter(Boolean);
    return (0,react_jsx_runtime.jsx)("svg",{
      width:size,height:size,viewBox:"0 0 24 24",fill:"none","aria-hidden":"true","data-gaea-icon":name||void 0,
      children:kids.length?kids:null
    });
  };
  const railButton=(key,label,child,active,onClick)=>(0,react_jsx_runtime.jsxs)("button",{type:"button",title:label,"aria-label":label,"aria-current":active?"page":void 0,"data-gaea-rail-item":key,"data-gaea-rail-active":active?"true":"false",onClick,style:{width:42,height:42,margin:"2px auto",display:"flex",alignItems:"center",justifyContent:"center",borderRadius:13,border:"none",background:active?"color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,var(--dsw-alias-bg-layer-1))":"transparent",color:active?"var(--dsw-alias-label-primary)":"var(--dsw-alias-label-secondary)",cursor:"pointer",flexShrink:0,position:"relative",boxShadow:active?"inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 24%,var(--dsw-alias-border-l2)),0 10px 20px -18px color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,transparent)":"none"},children:[child,active&&(0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{position:"absolute",left:0,top:10,bottom:10,width:2,borderRadius:4,background:"var(--dsw-alias-state-business-primary)",boxShadow:"0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent)"}})]},key);
  // workspace:true 字面量是 check-patch-yaml 守门对账 RAIL 清单的钉串（rail 代码本身
  // 不读它，但门禁按它核对 gaea-memory 等条目在册——2026-12-19 审计核实后保留不删）。
  const RAIL=[{id:"chat",label:"聊天",board:"聊天",workspace:true,icon:__GAEA_BOARD_META["聊天"].icon},{id:"code",label:"编程",board:"编程",workspace:true,icon:__GAEA_BOARD_META["编程"].icon},{id:"gaea-cost",label:"造价",board:"造价",workspace:true,icon:__GAEA_BOARD_META["造价"].icon},{id:"gaea-proposal",label:"方案",board:"方案",workspace:true,icon:__GAEA_BOARD_META["方案"].icon},{id:"gaea-wenxue",label:"文学",board:"文学",workspace:true,icon:__GAEA_BOARD_META["文学"].icon},{id:"gaea-dream",label:"绘梦",board:"绘梦",workspace:true,icon:__GAEA_BOARD_META["绘梦"].icon},{id:"gaea-modelcenter",label:"模型中心",board:"模型中心",workspace:true,icon:__GAEA_BOARD_META["模型中心"].icon},{id:"gaea-toolbox",label:"工具箱",board:"工具箱",workspace:true,icon:__GAEA_BOARD_META["工具箱"].icon},{id:"gaea-memory",label:"记忆库",board:"记忆库",workspace:true,icon:__GAEA_BOARD_META["记忆库"].icon},{id:"gaea-pantheon",label:"众神殿",board:"众神殿",workspace:true,icon:__GAEA_BOARD_META["众神殿"].icon},
    // 工作区归属（2026-12-27 用户令「像工具箱这种一样做成一个面板」）：面板本体在
    // plugins/gaea-desktop/client/workspaceAssign.tsx（主区 main 槽 gaea-assign），这里只放入口。
    {id:"gaea-assign",label:"工作区归属",icon:__GAEA_RAIL_GLYPHS.assign}];
  const DSH=[{id:"plugins",label:"插件",group:"tools",icon:__GAEA_RAIL_GLYPHS.plugins},{id:"dsh-market",label:"插件市场",group:"tools",icon:__GAEA_RAIL_GLYPHS.market},{id:"schedules",label:"自动化任务",group:"tools",icon:__GAEA_RAIL_GLYPHS.schedules},{id:"dsh-context",label:"上下文洞察",group:"tools",icon:__GAEA_RAIL_GLYPHS.context}];
  // 点板块 = 切板块 + 开它的首页，仅此而已（2026-12-28 用户令）：不开工作区、不建会话、不动左列的
  // 展开 / 收起（「工作空间列不用折叠」——左列照用户留下的样子，会话树直接可选）。此前点一次工作区型
  // 板块会开两个 0 轮空白会话并把左列收起。入口面板型板块只开面板；会话型的 聊天 / 编程 / 造价 /
  // 方案 开板块首页，文学 / 众神殿 自带的面板就是首页。板块状态里带的名下第一个工作区只是
  // 给 gaea-wenxue 的「当前书」兜底用的（没有会话时才读它）。
  const openBoard=async b=>{try{const mode=(__GAEA_BOARD_META[b.label]||{}).mode||"panel";if(mode!=="workspace"){selectPanel(b.id);return}const first=(workspaceSnapshot.items||[]).find(w=>(assignments[w.workspaceId]||[]).includes(b.label));__gaeaSetBoardState(b.label,first?String(first.path||"").replace(/[\\\\/]+$/,"").split(/[\\\\/]/).pop():null,first?first.workspaceId:null);selectPanel(__GAEA_BOARD_HOME_IDS[b.id]?"gaea-board-home":b.id)}catch(e){console.warn("gaea-sidebar open board failed",e)}};
  const openBoardRef=react.useRef(openBoard);openBoardRef.current=openBoard;
  // gaea-open-board 事件由 gaea-desktop boardHomes 派发（活）；gaea-start-board-session
  // 与 gaea-open-session 两个监听无任何派发方，删（2026-12-19 审计）。
  react.useEffect(()=>{const onOpen=e=>{const label=e&&e.detail&&e.detail.label;const target=RAIL.find(b=>b.label===label);if(target){void openBoardRef.current(target);return}const tool=DSH.find(p=>p.label===label);if(tool)selectPanel(tool.id)};window.addEventListener("gaea-open-board",onOpen);return()=>{window.removeEventListener("gaea-open-board",onOpen)}},[]);
  // 板块上下文跟随面板切换（2026-12-31 用户报「更多里切板块，工作空间没跟着切」）：
  // board 旧状态只由导轨 openBoard 写；官方面板清单 / 更多菜单走上游 selectPanel，列还钉在旧板块。
  // activePanelId 变到已知板块面板时反推板块并写回（工作区型带首个归属工作区后缀，与 openBoard 同口径；
  // gaea-home 与 gaea-board-home 不映射——首页无板块上下文，板块首页本来就带着当前板块）。
  react.useEffect(()=>{
    const label=__GAEA_PANEL_BOARD_MAP[activePanelId];
    if(!label||label===__gaeaBoard)return;
    const meta=__GAEA_BOARD_META[label]||{};
    if((meta.mode||"panel")!=="workspace"){__gaeaSetBoardState(label,null,null);return}
    const first=(wsSnapRef.current.items||[]).find(w=>(assignments[w.workspaceId]||[]).includes(label));
    __gaeaSetBoardState(label,first?String(first.path||"").replace(/[\\/]+$/,"").split(/[\\/]/).pop():null,first?first.workspaceId:null)
  },[activePanelId]);
  const allowedWorkspaceKey=Array.from(allowedWorkspaceIds).sort().join("|");
  // 导轨常驻左侧不隐藏（2026-12-27 用户令）。根因：上游在标题栏覆盖条模式（桌面壳的
  // html[data-windows-titlebar]）下把「收起的侧栏」做成整列 0 宽——
  //   const collapsedWidth=!sidebarOccupied||drawer||darwin||windowsTitlebar?0:56
  // 官方靠标题栏上一枚切换钮代替收起态的窄条；我们的一级导轨住在那一列里，列一收（开入口面板、
  // 全幅面板自动收起、用户手动收起）就被 overflow:hidden 夹没了。这里盯着布局框的行内列宽：
  // 标题栏模式下只要处于收起态，就把第一列改回导轨的 56px。上游每次渲染都会把列宽写回去，
  // 所以用 MutationObserver 盯 style 属性；自己的写回不会再触发改写（只认开头的 0px），不成环。
  react.useEffect(()=>{
    const apply=()=>{
      const frame=document.querySelector('[class*="_frame"][data-sidebar-collapsed="true"]');
      if(!frame)return;
      // 导轨已改悬浮层（2026-12-31 用户令「导轨默认隐藏」）：收起态首列一律归零，
      // 不再保 56px 旧常驻导轨位（导轨悬浮化后那是一列空白）。只认 56px 开头——自己的 0px 写回不触发改写，不成环。
      const cols=frame.style.gridTemplateColumns;
      if(cols&&/^56px\\s/.test(cols))frame.style.gridTemplateColumns="0px"+cols.slice(4);
      if(frame.style.getPropertyValue("--dsh-windows-sidebar-width")==="56px")frame.style.setProperty("--dsh-windows-sidebar-width","0px");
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
  react.useEffect(()=>{try{window.dispatchEvent(new CustomEvent("gaea-board-assignments-changed"))}catch{}},[assignmentsKey]);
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
      // 原生 <dialog>+showModal（2026-12-31 审计）：手搓 div 遮罩没有对话框语义（无 role/aria-modal/
      // 焦点圈/背景 inert），showModal 全自带；Esc 走 cancel 事件，点背景走 click target===ov
      const ov=document.createElement("dialog");
      ov.id="gaea-wx-newbook";
      ov.setAttribute("aria-label","新建书");
      ov.style.cssText="max-width:none;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:16px;width:380px;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)";
      ov.innerHTML='<div style="margin-bottom:8px;font-weight:600">新书名（将建在 C:\\\\AI\\\\tuwen 下）</div>'
        +'<label for="gaea-wx-newbook-name" style="display:block;margin-top:6px;font-size:12px;color:var(--dsw-alias-label-secondary)">书名</label>'
        +'<input id="gaea-wx-newbook-name" placeholder="如 孺子帝" style="width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:13px;color:inherit;background:transparent"/>'
        +'<div style="margin-top:10px;display:flex;align-items:center;gap:8px">'
        +'<label for="gaea-wx-newbook-level" style="flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)">成人等级</label>'
        +'<select id="gaea-wx-newbook-level" style="flex:1;min-width:0;padding:5px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent">'
        +'<option>全年龄</option><option>轻度（暗示级）</option><option>成人（限制级）</option><option>深度成人（无限制）</option>'
        +'</select></div>'
        +'<div id="gaea-wx-newbook-hint" style="margin-top:6px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))"></div>'
        +'<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary)">更多设定（可留空）</summary>'
        +'<input id="gaea-wx-newbook-genre" aria-label="题材" placeholder="题材，如 都市异闻" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
        +'<input id="gaea-wx-newbook-words" aria-label="目标字数" placeholder="目标字数，如 80 万" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent"/>'
        +'<textarea id="gaea-wx-newbook-intro" rows="3" aria-label="一句话简介" placeholder="一句话简介" style="margin-top:8px;width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-size:12.5px;color:inherit;background:transparent;resize:vertical;font-family:inherit"></textarea>'
        +'</details>'
        +'<div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end">'
        +'<button id="gaea-wx-newbook-cancel" style="padding:4px 12px;border-radius:6px">取消</button>'
        +'<button id="gaea-wx-newbook-ok" style="padding:4px 12px;border-radius:6px">创建</button></div>';
      document.body.appendChild(ov);
      const bk=document.createElement("style");
      bk.id="gaea-wx-newbook-backdrop";
      bk.textContent="#gaea-wx-newbook::backdrop{background:var(--dsw-alias-bg-mask-1)}";
      document.head.appendChild(bk);
      ov.showModal();
      const inp=document.getElementById("gaea-wx-newbook-name");
      const level=document.getElementById("gaea-wx-newbook-level");
      const hint=document.getElementById("gaea-wx-newbook-hint");
      const HINTS={"全年龄":"无成人内容；亲密与暴力不直接呈现。","轻度（暗示级）":"亲密与暴力以暗示、淡出处理，无直接描写。","成人（限制级）":"可直接描写成人内容与暴力，以叙事必要为度。","深度成人（无限制）":"零限制档：题材零限制正面直写；本书武装失焦遮罩，会话注入执行契约。"};
      const showHint=()=>{hint.textContent=HINTS[level.value]||"";hint.style.color="";};
      showHint();
      level.onchange=showHint;
      // 空书名报错后，重新输入即撤红（2026-12-31 审计 #4）
      inp.addEventListener("input",()=>{inp.removeAttribute("aria-invalid");showHint();});
      inp.focus();
      const close=()=>{const n=document.getElementById("gaea-wx-newbook");if(n){try{if(n.open)n.close()}catch{}n.remove()}const b=document.getElementById("gaea-wx-newbook-backdrop");if(b)b.remove()};
      // 原生 dialog 自己接 Esc（cancel 事件）：拦下转 close（节点与 backdrop 样式一并摘）
      ov.addEventListener("cancel",(ev)=>{ev.preventDefault();close();});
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
        if(!clean){hint.textContent="请输入书名";hint.style.color="var(--dsw-alias-state-error-primary)";inp.setAttribute("aria-invalid","true");inp.focus();return;}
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
  const styles=(0,react_jsx_runtime.jsx)("style",{children:"[data-gaea-rail]{position:relative;background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 68%,transparent),color-mix(in srgb,var(--dsw-alias-bg-base) 92%,transparent));box-shadow:inset -1px 0 0 color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);}[data-gaea-rail-home]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}@media (hover:hover) and (pointer:fine){[data-gaea-rail-home]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-1))!important;transform:translateY(-1px);}}[data-gaea-rail-home]:active{transform:scale(.94);}[data-gaea-rail-item]{transition:background-color 240ms cubic-bezier(.22,.78,.22,1),color 200ms cubic-bezier(.22,.78,.22,1),transform 220ms cubic-bezier(.22,.78,.22,1),box-shadow 260ms cubic-bezier(.22,.78,.22,1);}[data-gaea-rail-item] svg{display:block;transition:transform 320ms cubic-bezier(.22,.78,.22,1),opacity 220ms cubic-bezier(.22,.78,.22,1);}@media (hover:hover) and (pointer:fine){[data-gaea-rail-item]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5.5%,transparent)!important;color:var(--dsw-alias-label-primary)!important;}[data-gaea-rail-item]:hover svg{transform:translateY(-1px) scale(1.045);}}[data-gaea-rail-item]:active{transform:scale(.94);}[data-gaea-rail-item]:focus-visible,[data-gaea-rail-home]:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;}[data-gaea-rail-item][data-gaea-rail-active=true]{color:var(--dsw-alias-label-primary)!important;}@media (hover:hover) and (pointer:fine){[data-gaea-rail-item][data-gaea-rail-active=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,var(--dsw-alias-bg-layer-1))!important;}}[data-gaea-rail-item][data-gaea-rail-active=true] svg{transform:scale(1.035);}[data-gaea-rail-divider]{height:1px;width:24px;background:linear-gradient(90deg,transparent,var(--dsw-alias-border-l2) 24%,var(--dsw-alias-border-l2) 76%,transparent);margin:6px 0;flex:none;}[data-gaea-board-header]{border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 38%,transparent),transparent);}@media (hover:hover) and (pointer:fine){[data-gaea-board-header-button]:hover,[data-gaea-new-session]:hover{background:var(--dsw-alias-interactive-bg-hover)!important;}}[data-gaea-new-session]{transition:background-color 140ms ease,transform 140ms ease;}[data-gaea-new-session]:active{transform:scale(.985);}@media (prefers-reduced-motion:reduce){[data-gaea-rail-home],[data-gaea-rail-item],[data-gaea-rail-item] svg,[data-gaea-new-session]{transition:none!important;}}[data-gaea-rail] div:has(>[data-slot='settings.launcher']){flex-direction:column;height:auto;width:56px;align-items:center;gap:8px;padding:6px 0 8px;}[data-gaea-rail] [data-dshm-footer-group]{flex-direction:column;height:auto;width:auto;gap:8px;align-items:center;}[data-gaea-official-workspace]>div>div>div:first-child{display:none!important;}[data-gaea-brand-row]{transition:background-color 200ms cubic-bezier(.22,.78,.22,1);}@media (hover:hover) and (pointer:fine){[data-gaea-brand-row]:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5.5%,transparent)!important;}}[data-gaea-brand-row]:active{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)!important;}[data-gaea-rail-dock]{position:relative;flex:none;width:0;z-index:30;}[data-gaea-rail-hover]{position:absolute;left:0;top:0;bottom:0;width:10px;background:linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent),transparent 75%);}[data-gaea-rail-dock]:hover [data-gaea-rail]{transform:translateX(0)!important;transition:transform 190ms cubic-bezier(.22,.78,.22,1) 0ms;}[data-gaea-collapsed] [data-gaea-rail]{position:fixed!important;left:0!important;top:0!important;bottom:0!important;}[data-gaea-collapsed] [data-gaea-rail-hover]{position:fixed!important;left:0!important;top:0!important;bottom:0!important;}"});
  const fullCanvasStyle=(0,react_jsx_runtime.jsx)("style",{children:"html:is([data-gaea-cost-view=active],[data-gaea-proposal-view=active],[data-gaea-wenxue-view=active]) [data-conversation-content] [data-composer-seat]{display:none!important}"});
  const brand=renderSlot("sidebar.brand.mark",{size:24},{fallback:(0,react_jsx_runtime.jsx)("span",{style:{fontSize:17,fontWeight:700},children:"G"})});
  const rail=(0,react_jsx_runtime.jsxs)("div",{"data-gaea-rail":true,style:{width:56,flexShrink:0,position:"absolute",left:0,top:0,bottom:0,zIndex:30,display:"flex",flexDirection:"column",alignItems:"center",padding:"9px 0 10px",gap:2,overflowY:"auto",borderRight:"1px solid var(--dsw-alias-border-l2)",height:"100%",boxSizing:"border-box",transform:"translateX(-103%)",transition:"transform 220ms cubic-bezier(.22,.78,.22,1) 300ms",background:"linear-gradient(180deg,var(--dsw-alias-bg-layer-2),var(--dsw-alias-bg-base))",boxShadow:"inset -1px 0 0 var(--dsw-alias-border-l2),14px 0 30px -22px color-mix(in srgb,var(--dsw-alias-label-primary) 55%,transparent)"},children:[
    collapsed&&railButton("sidebar-expand","展开侧边栏",(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPanelLeftOutlineRegular,{size:19}),false,toggleSidebar),
    (0,react_jsx_runtime.jsx)("button",{type:"button","data-gaea-rail-home":true,title:"Gaea 首页","aria-label":"Gaea 首页","aria-current":activePanelId==="gaea-home"?"page":void 0,"data-gaea-rail-active":activePanelId==="gaea-home"?"true":"false",onClick:()=>{selectPanel("gaea-home")},style:{width:42,height:42,margin:"0 auto 6px",display:"flex",alignItems:"center",justifyContent:"center",border:"none",borderRadius:14,background:activePanelId==="gaea-home"?"color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-layer-1))":"color-mix(in srgb,var(--dsw-alias-bg-layer-1) 86%,transparent)",cursor:"pointer",color:"var(--dsw-alias-label-primary)",flexShrink:0,boxShadow:activePanelId==="gaea-home"?"inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 30%,var(--dsw-alias-border-l2)),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-state-business-primary) 72%,transparent)":"inset 0 0 0 1px var(--dsw-alias-border-l2),0 12px 24px -20px color-mix(in srgb,var(--dsw-alias-label-primary) 48%,transparent)"},children:icon(__GAEA_RAIL_GLYPHS.home,21,"gaea-home")}),
    RAIL.map(b=>railButton(b.id,b.label,icon(b.icon,21,b.id),activePanelId===b.id||board===b.label,()=>{void openBoard(b)})),
    // DSH 面板（插件 / 插件市场 / 自动化任务 / 上下文洞察）2026-12-27 起回到左列里官方面板清单的
    // 原位（工作区列表上方，用户令）。只在收起态——列里看不到那份清单——还留在导轨上。
    collapsed&&(0,react_jsx_runtime.jsx)("div",{"data-gaea-rail-divider":true,"aria-hidden":"true"}),
    collapsed&&DSH.map(p=>railButton(p.id,p.label,icon(p.icon,21,p.id),activePanelId===p.id,()=>selectPanel(p.id))),
    (0,react_jsx_runtime.jsx)("div",{style:{flex:1,minHeight:8}}),
    (0,react_jsx_runtime.jsx)("div",{style:{width:40,display:"flex",justifyContent:"center"},children:renderSlot("sidebar.settings",{})})
  ]});
  const railDock=(0,react_jsx_runtime.jsxs)("div",{"data-gaea-rail-dock":true,style:{position:"relative",flex:"none",width:0,zIndex:30},children:[(0,react_jsx_runtime.jsx)("div",{"data-gaea-rail-hover":true,"aria-hidden":"true"}),rail]});
  if(collapsed)return (0,react_jsx_runtime.jsxs)("div",{"data-gaea-collapsed":true,style:{height:"100%",display:"flex",position:"relative",zIndex:60},children:[styles,fullCanvasStyle,railDock]});
  const boardHeader=(0,react_jsx_runtime.jsxs)("header",{"data-gaea-board-header":true,style:{flex:"none",display:"flex",flexDirection:"column",padding:"12px 10px 10px",boxSizing:"border-box"},children:[
    (0,react_jsx_runtime.jsxs)("div",{style:{display:"flex",alignItems:"center",gap:9,minWidth:0},children:[
      (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{width:32,height:32,borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",flex:"none",background:"var(--dsw-alias-bg-layer-2)",color:"var(--dsw-alias-label-primary)",boxShadow:"inset 0 0 0 .5px var(--dsw-alias-border-l2)"},children:icon(boardMeta.icon,17)}),
      (0,react_jsx_runtime.jsxs)("span",{style:{minWidth:0,flex:1,display:"flex",flexDirection:"column",gap:1},children:[
        (0,react_jsx_runtime.jsx)("strong",{style:{fontSize:14,fontWeight:650,lineHeight:"18px",color:"var(--dsw-alias-label-primary)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"},children:board}),
        (0,react_jsx_runtime.jsx)("span",{style:{fontSize:10.5,lineHeight:"14px",color:"var(--dsw-alias-label-tertiary)"},children:"入口面板"})
      ]}),
      (0,react_jsx_runtime.jsx)("button",{type:"button","data-gaea-board-header-button":true,title:"收起侧边栏","aria-label":"收起侧边栏",onClick:toggleSidebar,style:{width:28,height:28,border:"none",borderRadius:8,display:"flex",alignItems:"center",justifyContent:"center",flex:"none",background:"transparent",color:"var(--dsw-alias-label-secondary)",cursor:"pointer"},children:(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPanelLeftOutlineRegular,{size:15})})
    ]}),
    boardMode!=="panel"&&(0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-new-session":true,onClick:newSession,style:{height:36,marginTop:10,border:"none",borderRadius:9,display:"flex",alignItems:"center",justifyContent:"center",gap:7,background:"var(--dsw-alias-bg-layer-2)",color:"var(--dsw-alias-label-primary)",fontSize:12.5,fontWeight:600,cursor:"pointer",boxShadow:"inset 0 0 0 .5px var(--dsw-alias-border-l2)"},children:[(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconNewChatOutlineMedium,{size:15}),"新会话"]})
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
  // 品牌行（2026-12-31 用户令「工作空间列的logo和品牌放在最上方」）：logo + Gaea 名，
  // 点击开首页——导轨顶部的首页钮不再扛 logo（同令「导轨上的首页不再显示logo」）。
  const brandRow=(0,react_jsx_runtime.jsxs)("div",{"data-gaea-brand-wrap":true,style:{height:44,flex:"none",display:"flex",alignItems:"center",gap:6,padding:"0 10px",boxSizing:"border-box"},children:[(0,react_jsx_runtime.jsxs)("button",{type:"button","data-gaea-brand-row":true,title:"Gaea 首页","aria-label":"Gaea 首页",onClick:()=>{selectPanel("gaea-home")},style:{height:36,display:"flex",alignItems:"center",gap:9,padding:"0 10px",border:"none",borderRadius:9,background:"transparent",cursor:"pointer"},children:[brand,(0,react_jsx_runtime.jsx)("span",{style:{fontWeight:650,fontSize:16,letterSpacing:".2px",color:"var(--dsw-alias-label-primary)",userSelect:"none"},children:"Gaea"})]}),(0,react_jsx_runtime.jsx)("span",{style:{flex:1}}),(0,react_jsx_runtime.jsx)("button",{type:"button",title:"收起侧边栏","aria-label":"收起侧边栏",onClick:toggleSidebar,style:{width:30,height:30,border:"none",borderRadius:8,display:"flex",alignItems:"center",justifyContent:"center",flex:"none",background:"transparent",color:"var(--dsw-alias-label-secondary)",cursor:"pointer"},children:(0,react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconPanelLeftOutlineRegular,{size:15})})]});
  if(boardMode==="workspace"){
    const workspaceHeader=(0,react_jsx_runtime.jsxs)("header",{"data-gaea-workspace-board-name":true,style:{height:44,flex:"none",display:"flex",alignItems:"center",gap:9,padding:"0 12px",boxSizing:"border-box",borderBottom:"1px solid var(--dsw-alias-border-l2)"},children:[
      (0,react_jsx_runtime.jsx)("span",{"aria-hidden":"true",style:{display:"inline-flex",color:"var(--dsw-alias-label-secondary)"},children:icon(boardMeta.icon,15)}),
      (0,react_jsx_runtime.jsx)("strong",{style:{fontSize:12.5,fontWeight:620,letterSpacing:"-.01em",color:"var(--dsw-alias-label-secondary)"},children:board})
    ]});
    const baseRenderSlot=props.renderSlot||(()=>null);
    const officialRenderSlot=(key,owner,opts)=>key==="sidebar.settings"?null:baseRenderSlot(key,owner,opts);
    const officialProps=Object.assign({},props,{width:Math.max(width-56,0),renderSlot:officialRenderSlot});
    return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",width,display:"flex",boxSizing:"border-box",overflow:"hidden"},children:[styles,fullCanvasStyle,railDock,(0,react_jsx_runtime.jsxs)("div",{"data-gaea-official-workspace":true,style:{flex:"1",minWidth:0,height:"100%",display:"flex",flexDirection:"column",overflow:"hidden"},children:[brandRow,workspaceHeader,(0,react_jsx_runtime.jsx)("div",{style:{flex:"1",minHeight:0,overflow:"hidden"},children:(0,react_jsx_runtime.jsx)(SidebarRoot,officialProps)})]})]});
  }
  return (0,react_jsx_runtime.jsxs)("div",{style:{height:"100%",width,display:"flex",boxSizing:"border-box",overflow:"hidden"},children:[styles,fullCanvasStyle,railDock,(0,react_jsx_runtime.jsxs)("div",{"data-gaea-board-column":true,style:{flex:"1",minWidth:0,height:"100%",display:"flex",flexDirection:"column",background:"var(--dsw-specific-sidebar-fill)",overflow:"hidden"},children:[brandRow,boardHeader,panelSection,toolRows,sidebarFoot]})]});
}
exports.inject=inject;return module.exports}`
  js = js.replace(d1, rail)
  patchCount.push('rail component v5')
}



mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, js)
copyFileSync(SRC + '.map', OUT + '.map')
console.log('gaea-sidebar lib/client.js forked:', patchCount.join(', ') || 'no changes')
