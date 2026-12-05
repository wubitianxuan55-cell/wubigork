// useBetterSidebar — 板块右栏挂官方 dsh-better-sidebar 插件的接线（宿主单例的喂数口）。
//
// 做四件事：
//   · 登记本板块的 paneTabs 适配器；
//   · 挂载后启动激活（幂等；核心产物约 1.8 MB，让出首屏一拍再加载）；
//   · 会话（key / 工作根 / 运行态）变了就登记给插件——插件从会话清单取工作根
//     （ctx.sessions），宿主半（Go）按同一个会话 id 取文件树与 Git 的基准目录；
//   · 壳层可见板块变化时切换右栏对账席位（办公 / 文学 keepAlive 互不串台）；
//   · 应用语言变了同步给插件。
// 插件自己开 tab 时回调宿主：右栏没开就展开（模型发起的 sidebar_open 一类）。
import { useEffect } from "react";
import type { SidebarBoard } from "../betterSidebar/board";
import type { SidebarMemberInfo } from "../betterSidebar/host";
import {
  ensureSidebarHost,
  registerSidebarBoard,
  setSidebarBoardActive,
  setSidebarLocale,
  setSidebarOpenHandler,
  setSidebarSession,
} from "../betterSidebar/host";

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
  locale: string;
  onPluginOpen: () => void;
}): void {
  const { scope, active, board, sessionKey, cwd, sessionPath, title, running, members, locale, onPluginOpen } = options;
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
    setSidebarSession(scope, sessionKey, { cwd, sessionPath, title, running, members });
  }, [scope, sessionKey, cwd, sessionPath, title, running, members]);
  useEffect(() => {
    setSidebarLocale(locale);
  }, [locale]);
}
