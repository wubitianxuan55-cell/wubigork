// useBetterSidebar — 板块右栏挂官方 dsh-better-sidebar 插件的接线（宿主单例的喂数口）。
//
// 做四件事：
//   · 登记本板块的 paneTabs 适配器；
//   · 挂载后启动激活（幂等；核心产物约 1.8 MB，让出首屏一拍再加载）；
//   · 会话（key / 工作根 / 运行态）变了就登记给插件——插件从会话清单取工作根
//     （ctx.sessions），宿主半（Go）按同一个会话 id 取文件树与 Git 的基准目录；
//   · 壳层可见板块变化时切换右栏对账席位（办公 / 文学 keepAlive 互不串台）；
//   · 应用语言变了同步给插件；
//   · 登记本板块右栏的展开状态面：上游「后台打开不顶替读者当前页」的闸读它，窄视口
//     停放后台页时经它把栏收回去；
//   · 主会话实时行（最后一段回复 / 最后的工具）随子代理快照推给宿主：任务树的根
//     节点卡片靠它显示主会话在做什么，否则只有写死的「思考中」套话。
// 插件自己开 tab 时回调宿主：右栏没开就展开（模型发起的 sidebar_open 一类）。
import { useEffect, useRef } from "react";
import type { SidebarBoard } from "../betterSidebar/board";
import type { SidebarMemberInfo } from "../betterSidebar/host";
import {
  ensureSidebarHost,
  registerSidebarBoard,
  setSidebarBoardActive,
  setSidebarLocale,
  setSidebarOpenHandler,
  setSidebarPanelState,
  setSidebarRootLive,
  setSidebarSession,
  setSidebarSubagentRefresher,
} from "../betterSidebar/host";
import type { SidebarRootLive } from "../betterSidebar/members";

/** 实时行随流式输出逐字变化：推给宿主的节奏封顶，每次只发最新的一份。 */
const ROOT_LIVE_INTERVAL = 400;

export function useBetterSidebar(options: {
  /** 板块 id；控制器会话会按它加前缀，避免办公 / 文学同名会话串席。 */
  scope: string;
  /** 本板块是否为壳层当前可见板块。 */
  active: boolean;
  /** 本板块的 paneTabs store、label 与专用文件视图。 */
  board: SidebarBoard;
  /** paneTabs 的会话 key（右栏 tab 条按它分席位，插件侧用同一个 id）。 */
  sessionKey: string;
  /** 当前会话工作区根目录。 */
  cwd: string | undefined;
  /** 当前磁盘会话路径；侧聊线程从它恢复父历史和 transcript。 */
  sessionPath?: string;
  title: string | undefined;
  running: boolean;
  members?: readonly SidebarMemberInfo[];
  /** 主会话自己的实时行（members.ts 的 sidebarRootLiveOf）。 */
  rootLive?: SidebarRootLive;
  locale: string;
  /** 本板块右栏此刻是否展开。 */
  panelOpen: boolean;
  /** 开关本板块右栏。 */
  togglePanel: () => void;
  /** 官方任务页「刷新」按钮的落点：重拉本板块当前会话的子代理台账。 */
  refreshSubagents?: () => void;
  onPluginOpen: () => void;
}): void {
  const { scope, active, board, sessionKey, cwd, sessionPath, title, running, members, rootLive, locale, panelOpen, togglePanel, refreshSubagents, onPluginOpen } = options;
  // 面板面按板块登记一次、长期有效；两个值经 ref 读最新的，登记不必跟着重渲染重做。
  const panelOpenRef = useRef(panelOpen);
  const togglePanelRef = useRef(togglePanel);
  useEffect(() => {
    panelOpenRef.current = panelOpen;
  }, [panelOpen]);
  useEffect(() => {
    togglePanelRef.current = togglePanel;
  }, [togglePanel]);
  // 任务页刷新入口同理：按板块登记一次，经 ref 调最新的。
  const refreshRef = useRef(refreshSubagents);
  useEffect(() => {
    refreshRef.current = refreshSubagents;
  }, [refreshSubagents]);
  useEffect(() => {
    setSidebarSubagentRefresher(scope, () => {
      refreshRef.current?.();
    });
    return () => {
      setSidebarSubagentRefresher(scope, undefined);
    };
  }, [scope]);
  // 实时行的最新值：会话登记每次重做都随行带上（members 变化会重做登记，不能把实时行丢了）。
  const rootLiveRef = useRef(rootLive);
  useEffect(() => {
    rootLiveRef.current = rootLive;
  }, [rootLive]);
  useEffect(() => {
    setSidebarPanelState(scope, {
      isOpen: () => panelOpenRef.current,
      toggle: () => togglePanelRef.current(),
    });
    return () => {
      setSidebarPanelState(scope, undefined);
    };
  }, [scope]);
  useEffect(() => {
    registerSidebarBoard(board);
    setSidebarBoardActive(scope, active);
    setSidebarOpenHandler(scope, onPluginOpen);
    const timer = window.setTimeout(() => {
      void ensureSidebarHost().catch(() => {
        // 失败原因已记进宿主快照，右栏正文栈会如实显示并给重试入口。
      });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      setSidebarOpenHandler(scope, undefined);
    };
  }, [scope, active, board, onPluginOpen]);
  useEffect(() => {
    setSidebarSession(scope, sessionKey, { cwd, sessionPath, title, running, members, rootLive: rootLiveRef.current });
  }, [scope, sessionKey, cwd, sessionPath, title, running, members]);
  // 实时行自己变化时走快路：只重推子代理快照，不重做会话登记。流式输出逐字触发，
  // 节奏封顶，定时器到点发的是那一刻的最新值。
  const rootLiveTimer = useRef<number | undefined>(undefined);
  const rootLiveSentAt = useRef(0);
  useEffect(() => {
    const wait = ROOT_LIVE_INTERVAL - (Date.now() - rootLiveSentAt.current);
    if (wait <= 0) {
      rootLiveSentAt.current = Date.now();
      setSidebarRootLive(scope, rootLive);
      return;
    }
    if (rootLiveTimer.current === undefined) {
      rootLiveTimer.current = window.setTimeout(() => {
        rootLiveTimer.current = undefined;
        rootLiveSentAt.current = Date.now();
        setSidebarRootLive(scope, rootLiveRef.current);
      }, wait);
    }
  }, [scope, rootLive]);
  useEffect(() => () => {
    if (rootLiveTimer.current !== undefined) window.clearTimeout(rootLiveTimer.current);
    rootLiveTimer.current = undefined;
  }, [scope]);
  useEffect(() => {
    setSidebarLocale(locale);
  }, [locale]);
}
