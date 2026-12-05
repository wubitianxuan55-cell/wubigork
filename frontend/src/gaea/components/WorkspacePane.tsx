import {
  createElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
} from "react";
import { Dropdown, Popover, Switch } from "antd";
import type { MenuProps } from "antd";
import { SplitCellsOutlined } from "@ant-design/icons";
import { usePaneTabsStore, type PaneSide } from "../lib/paneTabs";
import { usePaneEnabledStore } from "../lib/paneEnabled";
import { normalizePreviewPath } from "../lib/officeTurnProjection";
import { resolveEnabledEntries } from "../lib/workspaceTabs";
import {
  getWorkspaceRegistration,
  useWorkspaceFileViewer,
  useWorkspaceTabRegistrations,
  type WorkspacePanelContext,
  type WorkspaceTabRegistration,
} from "../lib/sidebarRegistry";
import { app } from "../lib/bridge";
import { getSidebarHost } from "../betterSidebar/host";
import { isPluginBodyTab } from "../betterSidebar/paneBridge";
import { PluginGuide } from "../betterSidebar/PluginGuide";
import { PluginTabChip, PluginTabStack } from "../betterSidebar/PluginTabStack";
import { usePluginTabKind } from "../betterSidebar/usePluginTabKind";
import { FileTypeIcon } from "../lib/fileIcon";
import { confirmDiscardEditor } from "../lib/editorDrafts";
import { FilePreview } from "./FilePreview";
import { BrowserPane } from "./BrowserPane";
import { SubagentPaneChat } from "./SubagentPaneChat";
import { ChevronRight, Maximize2, Minimize2, PanelRightClose, Plus, Settings } from "../icons";
import { useToast } from "./Toast";
import { useAppStore } from "../../stores/appStore";
import "./workspace-pane.css";

// WorkspacePane — 右栏工作台 pane（对标 dsh-better-sidebar）。
//
// 语义：
//   1. tabs 为空 = 官方「开始」页；宿主尚未激活时回落旧欢迎卡片；
//   2. 点「文件」卡片 → view:files tab（资源管理器视图本身只是其中一个 tab）；
//   3. 资源管理器里点文件 → file:<path> tab（文件浏览/编辑），与资源管理器
//      并存于同一 tab 条；
//   4. 浏览器同样是视图 tab（复用 sidebarRegistry 现有渲染器）；
//   5. 关闭全部 tab 回到欢迎卡片态。
//
// 2026-12-05 起文件 / Git / 代码类文件页签的正文由官方 dsh-better-sidebar 插件画
// （frontend/src/gaea/betterSidebar：宿主门面 + paneTabs ⇄ 插件控制器对账层）。tab 条
// 仍是 gaea 自己的（paneTabs 是状态源），所以这里是宿主：标题 chip 与正文从插件的
// 槽位登记里取（PluginTabStack），正文访问过就保持挂载（上游类型的 keepMounted 语义），
// 关闭先过插件登记的关闭钩子。文件 tab 统一交 FilePreview：Office 内部挂上游 plugin，
// PDF 走浏览器原生 viewer，图片与其它专用阅读面仍由 Gaea 画。

function WorkspacePanelManager({
  registrations,
  enabled,
  setEnabled,
}: {
  registrations: readonly WorkspaceTabRegistration[];
  enabled: Record<string, boolean>;
  setEnabled: (id: string, value: boolean) => void;
}) {
  const openSettings = useAppStore((state) => state.openSettings);
  return (
    <div className="workspace-manager" role="group" aria-label="管理工作台面板">
      <div className="workspace-manager__head">
        <strong>工作台面板</strong>
        <span>{registrations.filter((tab) => enabled[tab.id]).length}/{registrations.length} 已启用</span>
      </div>
      <div className="workspace-manager__list">
        {registrations.map((tab) => (
          <label key={tab.id} className="workspace-manager__row">
            <span className="workspace-manager__icon" aria-hidden="true">
              <tab.icon size={13} />
            </span>
            <span className="workspace-manager__copy">
              <strong>{tab.label}</strong>
              <span>{tab.description}</span>
            </span>
            <Switch
              size="small"
              checked={enabled[tab.id]}
              aria-label={`启用 ${tab.label}`}
              data-testid={`tab-enable-${tab.id}`}
              onChange={(value) => setEnabled(tab.id, value)}
            />
          </label>
        ))}
      </div>
      <p className="workspace-manager__note">停用只隐藏入口，已经打开的页签不会被强制关闭。</p>
      <button
        type="button"
        className="workspace-manager__settings-link"
        onClick={() => openSettings('rightpanel')}
      >
        打开完整右侧面板设置
      </button>
    </div>
  );
}

function WorkspaceIllustration() {
  return (
    <svg
      className="workspace-illustration"
      viewBox="0 0 112 78"
      aria-hidden="true"
      focusable="false"
    >
      <path className="workspace-illustration__route" d="M17 61C27 43 43 29 62 25c16-4 29-1 38 8" />
      <circle className="workspace-illustration__node" cx="17" cy="61" r="3" />
      <circle className="workspace-illustration__node workspace-illustration__node--accent" cx="99" cy="33" r="3" />

      <rect className="workspace-illustration__window" x="22" y="10" width="62" height="45" rx="7" />
      <path className="workspace-illustration__hairline" d="M22 20h62" />
      <circle className="workspace-illustration__dot" cx="29" cy="15" r="1.4" />
      <circle className="workspace-illustration__dot" cx="34" cy="15" r="1.4" />
      <circle className="workspace-illustration__dot" cx="39" cy="15" r="1.4" />

      <rect className="workspace-illustration__paper" x="42" y="28" width="52" height="36" rx="6" />
      <path className="workspace-illustration__muted" d="M50 37h25M50 42h31M50 47h20" />
      <rect className="workspace-illustration__bar" x="51" y="53" width="5" height="5" rx="1.5" />
      <rect className="workspace-illustration__bar workspace-illustration__bar--mid" x="59" y="50" width="5" height="8" rx="1.5" />
      <rect className="workspace-illustration__bar workspace-illustration__bar--accent" x="67" y="48" width="5" height="10" rx="1.5" />

      <path className="workspace-illustration__tick" d="M84 28v-9M84 19l-4 4M84 19l4 4" />
      <path className="workspace-illustration__spark" d="M88 12h7M91.5 8.5v7" />
    </svg>
  );
}

function WorkspacePaneSingle({
  context,
  badges,
  onActiveViewChange,
  sidebarScope = "gaea",
  pane,
  splitOpen,
  isRightmost,
  canSplit,
  onRequestSplit,
}: {
  context: WorkspacePanelContext;
  /** 视图级计数角标（deliverables=新产物）；0/缺省不显示。 */
  badges?: Partial<Record<string, number>>;
  /** 激活视图变化通知（App 用于角标已读/命令面板重排等）。 */
  onActiveViewChange?: (viewId: string | null) => void;
  /** 官方插件宿主中的板块命名空间；办公固定为 gaea。 */
  sidebarScope?: string;
  pane: PaneSide;
  splitOpen: boolean;
  isRightmost: boolean;
  canSplit: boolean;
  onRequestSplit: () => void;
}) {
  const primaryTabs = usePaneTabsStore((s) => s.tabs);
  const primaryActive = usePaneTabsStore((s) => s.active);
  const splitTabs = usePaneTabsStore((s) => s.splitTabs);
  const splitActive = usePaneTabsStore((s) => s.splitActive);
  const focusedPane = usePaneTabsStore((s) => s.focusedPane);
  const fullscreen = usePaneTabsStore((s) => s.fullscreen);
  const tabs = pane === "secondary" ? splitTabs : primaryTabs;
  const active = pane === "secondary" ? splitActive : primaryActive;
  // v4.524 可选卡红线：入口按启用集收敛（cad 默认关；store 为欢迎网格/＋下拉/
  // 命令面板三入口的响应式单源）。已开 tab 不因停用强关——启用集只管入口。
  const registrations = useWorkspaceTabRegistrations();
  const enabledOverrides = usePaneEnabledStore((s) => s.overrides);
  const enabled = useMemo(
    () => resolveEnabledEntries(registrations, enabledOverrides),
    [registrations, enabledOverrides],
  );
  const setEnabled = usePaneEnabledStore((s) => s.setEnabled);
  const enabledTabs = registrations.filter((t) => enabled[t.id]);
  const disabledTabs = registrations.filter((t) => !enabled[t.id]);
  // U4 写后预览实时跟随：文件 tab 的 FilePreview 消费 reloadTicks 总线
  // （App 从 office 写类工具成功回执派生，800ms 防抖合并连写后递增）。
  const reloadTicks = usePaneTabsStore((s) => s.reloadTicks);
  const activeTab = tabs.find((t) => t.id === active) ?? tabs[tabs.length - 1];
  const activeTabId = activeTab?.id;
  const activeViewId = activeTab?.kind === "view" ? activeTab.viewId : undefined;
  const activePluginKind = usePluginTabKind(sidebarScope, activeTab?.id);
  const customFileViewer = useWorkspaceFileViewer(
    activeTab?.kind === "file" ? activeTab.path : undefined,
  );
  const paneId = useId();
  const stripRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const api = usePaneTabsStore.getState;
  const toast = useToast();
  const openView = (viewId: string, title: string) => api().openView(viewId, title, pane);
  const closeTab = (id: string) => {
    const tab = tabs.find((item) => item.id === id);
    const sidebar = getSidebarHost();
    // 官方插件的 tab：先过插件登记的关闭钩子（没保存的草稿落盘等），钩子抛错 = 否决，
    // 页签保留；成功后由对账层把 paneTabs 这边的 tab 关掉。
    const bridge = sidebar?.bridgeOf(sidebarScope);
    if (bridge !== undefined && tab !== undefined && isPluginBodyTab(tab)) {
      try {
        bridge.close(id);
      } catch (error) {
        toast.show(`这个页签没能关上：${error instanceof Error ? error.message : String(error)}`, "error");
      }
      return;
    }
    confirmDiscardEditor(tab?.kind === "file" ? tab.path : undefined, () => api().close(id, pane));
  };
  const activateTab = (id: string) => {
    if (id === active && focusedPane === pane) return;
    confirmDiscardEditor(activeTab?.kind === "file" ? activeTab.path : undefined, () => api().activate(id, pane));
  };

  // 激活变化 → 通知外层（产物角标已读、命令面板重排）
  useEffect(() => {
    if (pane !== "primary") return;
    const viewId = activeViewId
      ? activeViewId
      : activeTab?.kind === "file"
        ? "files"
        : null;
    onActiveViewChange?.(viewId);
  }, [pane, activeTab?.id, activeTab?.kind, activeViewId, onActiveViewChange]);

  const badgeOf = (viewId: string): number => {
    const n = badges?.[viewId];
    return typeof n === "number" && n > 0 ? n : 0;
  };

  const manageContent = (
    <WorkspacePanelManager registrations={registrations} enabled={enabled} setEnabled={setEnabled} />
  );

  useEffect(() => {
    if (!activeTabId) return;
    const node = tabRefs.current[activeTabId];
    node?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeTabId]);

  // ── 欢迎卡片态（无任何 tab） ───────────────────────────────
  if (tabs.length === 0) {
    const featuredTab = enabledTabs[0];
    const secondaryTabs = enabledTabs.slice(1);
    const fallback = (
      <section
        data-workspace-pane
        data-pane-side={pane}
        className="workspace-shell workspace-shell--home"
        aria-label="工作台"
        onPointerDownCapture={() => api().focusPane(pane)}
        onFocusCapture={() => api().focusPane(pane)}
      >
        <header className="workspace-home__head">
          <div className="workspace-home__topline">
            <span className="workspace-home__eyebrow">WORKSPACE</span>
            <div className="workspace-home__actions">
              {splitOpen && pane === "secondary" && (
                <button
                  type="button"
                  data-testid="workspace-split-merge"
                  className="workspace-icon-button"
                  aria-label="合并分栏"
                  title="合并分栏"
                  onClick={() => api().mergeSplit()}
                >
                  <SplitCellsOutlined aria-hidden />
                </button>
              )}
              {isRightmost && (
                <>
                  <Popover content={manageContent} trigger="click" placement="bottomRight">
                    <button
                      type="button"
                      data-testid="tabs-manage"
                      className="workspace-icon-button"
                      aria-label="管理工作台面板"
                      title="管理工作台面板"
                    >
                      <Settings size={14} aria-hidden />
                    </button>
                  </Popover>
                  <button
                    type="button"
                    data-testid="workspace-fullscreen-toggle"
                    className="workspace-icon-button"
                    aria-label={fullscreen ? "退出全屏" : "全屏"}
                    title={fullscreen ? "退出全屏" : "全屏"}
                    aria-pressed={fullscreen}
                    onClick={() => api().setFullscreen(!fullscreen)}
                  >
                    {fullscreen ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
                  </button>
                  <button
                    type="button"
                    className="workspace-icon-button"
                    aria-label="收起工作台"
                    title="收起工作台"
                    onClick={() => context.onClosePanel?.()}
                  >
                    <PanelRightClose size={14} aria-hidden />
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="workspace-home__hero">
            <div className="workspace-home__heading">
              <h2>工作台</h2>
              <p>选择要打开的工作台页面</p>
            </div>
            <WorkspaceIllustration />
          </div>
        </header>

        <div className="workspace-home__scroll">
          {featuredTab && (
            <button
              type="button"
              data-welcome-card={featuredTab.id}
              className="workspace-launch-feature"
              aria-label={`打开${featuredTab.label}`}
              onClick={() => openView(featuredTab.id, featuredTab.label)}
            >
              <span className="workspace-launch-feature__icon" aria-hidden="true">
                <featuredTab.icon size={19} />
              </span>
              <span className="workspace-launch-feature__copy">
                <strong>{featuredTab.label}</strong>
                <span>{featuredTab.description}</span>
              </span>
              {badgeOf(featuredTab.id) > 0 && (
                <span className="workspace-launch-badge">
                  {badgeOf(featuredTab.id) > 99 ? "99+" : badgeOf(featuredTab.id)}
                </span>
              )}
              <span className="workspace-launch-feature__action" aria-hidden="true">
                <ChevronRight size={14} />
              </span>
            </button>
          )}

          {secondaryTabs.length > 0 && (
            <div className="workspace-launch-grid">
              {secondaryTabs.map((tab) => {
                const count = badgeOf(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-welcome-card={tab.id}
                    className="workspace-launch-card"
                    aria-label={`打开${tab.label}`}
                    onClick={() => openView(tab.id, tab.label)}
                  >
                    <span className="workspace-launch-card__top">
                      <span className="workspace-launch-card__icon" aria-hidden="true">
                        <tab.icon size={15} />
                      </span>
                      {count > 0 && (
                        <span className="workspace-launch-badge">
                          {count > 99 ? "99+" : count}
                        </span>
                      )}
                    </span>
                    <strong>{tab.label}</strong>
                    <span>{tab.description}</span>
                  </button>
                );
              })}
            </div>
          )}

          <footer className="workspace-home__foot">
            <span>{enabledTabs.length} 个面板可用</span>
            <span>{disabledTabs.length > 0 ? `${disabledTabs.length} 个已隐藏` : "全部面板已显示"}</span>
          </footer>
        </div>
      </section>
    );
    return (
      <PluginGuide
        paneStore={usePaneTabsStore}
        scope={sidebarScope}
        registrations={enabledTabs}
        manageContent={manageContent}
        onClosePanel={() => context.onClosePanel?.()}
        fallback={fallback}
      />
    );
  }

  // ── 内容渲染：视图 tab / 文件 tab ─────────────────────────
  // 插件 tab（文件 / Git 页、代码类文件）的正文在 PluginTabStack 里；前台是 gaea 自己的
  // 面板时栈只是隐藏，插件页的状态（树展开、滚动位、草稿）不丢。运行时注册的文件
  // viewer 是宿主对某类扩展名的显式认领，优先于插件的兜底编辑器。
  const pluginActive = activeTab !== undefined
    && customFileViewer === undefined
    && isPluginBodyTab(activeTab, activePluginKind);
  let content: React.ReactNode = null;
  if (pluginActive) {
    content = null;
  } else if (activeTab?.kind === "file" && activeTab.path && customFileViewer) {
    content = customFileViewer.render({
      relPath: activeTab.path,
      embedded: true,
      onClose: () => closeTab(activeTab.id),
      loadPreview: () => app.Preview(activeTab.path!),
    });
  } else if (activeTab?.kind === "file" && activeTab.path) {
    content = (
      <FilePreview
        relPath={activeTab.path}
        onClose={() => closeTab(activeTab.id)}
        onBackToFiles={() => openView("files", "文件")}
        embedded
        reloadSignal={reloadTicks[normalizePreviewPath(activeTab.path)] ?? 0}
      />
    );
  } else if (activeTab?.kind === "view" && activeTab.viewId === "subagent" && activeTab.meta?.subagentRef) {
    // 子代理会话 pane（2026-11-18，dsh S6 右侧 Sidebar 聊天页）：每 ref 一个
    // tab（openSubagentPane 动态开），完整会话（可插话/追问/停）。特殊渲染
    // 不走注册表——注册表是静态视图清单，本 tab 由目录树按 ref 动态开。
    content = (
      <SubagentPaneChat
        sessionPath={context.currentSessionPath ?? ""}
        target={activeTab.meta.subagentRef}
        fallbackTitle={activeTab.title}
        onClose={() => closeTab(activeTab.id)}
      />
    );
  } else if (activeTab?.kind === "view" && activeTab.viewId === "browser") {
    content = (
      <BrowserPane
        url={activeTab.meta?.url}
        onUrlChange={(u) => api().updateTabUrl(activeTab.id, u)}
      />
    );
  } else if (activeTab?.kind === "view" && activeTab.viewId) {
    // 视图 tab 统一走注册表渲染器（产物/浏览器/UI/CAD/图面；文件与 Git 两页是插件
    // tab，走不到这里）。动态插件卸载后旧快照如实显示不可用，
    // 绝不回落到首项而误挂到另一个面板。
    const registration = getWorkspaceRegistration(activeTab.viewId);
    content = registration
      ? registration.render(context)
      : (
        <div className="workspace-view-loading" role="status">
          面板 {activeTab.title} 当前未注册
        </div>
      );
  }

  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTab?.id));
  const panelId = `${paneId}-panel`;
  const tabIdOf = (index: number) => `${paneId}-tab-${index}`;

  const onTabKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else if (event.key === "ArrowLeft") nextIndex = index <= 0 ? tabs.length - 1 : index - 1;
    else nextIndex = index >= tabs.length - 1 ? 0 : index + 1;
    const next = tabs[nextIndex];
    if (!next) return;
    activateTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <section
      data-workspace-pane
      data-pane-side={pane}
      className="workspace-shell workspace-shell--active"
      aria-label="工作台"
      onPointerDownCapture={() => api().focusPane(pane)}
      onFocusCapture={() => api().focusPane(pane)}
    >
      <div className="workspace-tabbar">
        <div
          ref={stripRef}
          className="workspace-tabbar__scroll"
          role="tablist"
          aria-label="工作台标签页"
          onKeyDown={(event) => {
            const target = event.target;
            if (target instanceof HTMLButtonElement && target.getAttribute("role") === "tab") {
              const index = tabs.findIndex((tab) => tab.id === target.getAttribute("data-tab-id"));
              if (index >= 0) onTabKeyDown(event, index);
            }
          }}
        >
          {tabs.map((tab, index) => {
            const isActive = tab.id === activeTab?.id;
            const icon =
              tab.kind === "view"
                ? (() => {
                    const def = tab.viewId ? getWorkspaceRegistration(tab.viewId) : undefined;
                    return def ? createElement(def.icon, { size: 13 }) : null;
                  })()
                : createElement(FileTypeIcon as ComponentType<{ name: string; size?: number }>, {
                    name: (tab.path ?? "").split(/[\\/]/).pop() ?? tab.title,
                    size: 13,
                  });
            const count =
              tab.kind === "view" && tab.viewId ? badgeOf(tab.viewId) : 0;
            // 插件 tab 的图标与标题由插件画（编辑器页内换文件、侧聊起了标题后 chip 跟着变）；
            // 外面仍套 .workspace-tab__title，窄栏收纳规则对它照常生效。
            const plugin = isPluginBodyTab(tab);
            const plainLabel = (
              <>
                <span className="workspace-tab__icon">{icon}</span>
                <span className="workspace-tab__title">{tab.title}</span>
              </>
            );
            return (
              <div
                key={tab.id}
                data-pane-tab={tab.id}
                data-active={isActive}
                data-tab-kind={tab.kind}
                data-view-id={tab.viewId ?? ""}
                data-plugin={plugin ? "" : undefined}
                className="workspace-tab"
              >
                <button
                  ref={(node) => { tabRefs.current[tab.id] = node; }}
                  type="button"
                  role="tab"
                  id={tabIdOf(index)}
                  data-tab-id={tab.id}
                  aria-label={tab.kind === "file" ? `文件 ${tab.title}` : tab.title}
                  aria-selected={isActive}
                  aria-controls={panelId}
                  tabIndex={isActive ? 0 : -1}
                  title={tab.kind === "file" ? tab.path : tab.title}
                  className="workspace-tab__main"
                  onClick={() => activateTab(tab.id)}
                >
                  {plugin ? (
                    <span className="workspace-tab__title workspace-tab__title--plugin">
                      <PluginTabChip
                        paneStore={usePaneTabsStore}
                        scope={sidebarScope}
                        paneId={tab.id}
                        fallback={plainLabel}
                      />
                    </span>
                  ) : (
                    plainLabel
                  )}
                  {count > 0 && (
                    <span className="workspace-tab__badge" title={`${count} 个新项目`}>
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`关闭 ${tab.title}`}
                  title={`关闭 ${tab.title}`}
                  className="workspace-tab__close"
                  onClick={() => closeTab(tab.id)}
                >
                  <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden>
                    <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>

        <div className="workspace-tabbar__actions">
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                ...enabledTabs.map((tab) => ({
                  key: tab.id,
                  label: tab.label,
                  icon: createElement(tab.icon, { size: 13 }),
                })),
                ...(disabledTabs.length > 0
                  ? [
                      { type: "divider" as const },
                      ...disabledTabs.map((tab) => ({
                        key: tab.id,
                        label: `${tab.label}（未启用）`,
                        icon: createElement(tab.icon, { size: 13 }),
                      })),
                    ]
                  : []),
              ] as MenuProps["items"],
              onClick: ({ key }) => {
                const def = registrations.find((tab) => tab.id === key);
                if (!def) return;
                if (!enabled[def.id]) setEnabled(def.id, true);
                openView(def.id, def.label);
              },
            }}
          >
            <button
              type="button"
              title="新建标签页"
              aria-label="新建标签页"
              className="workspace-icon-button"
            >
              <Plus size={14} aria-hidden />
            </button>
          </Dropdown>

          {!splitOpen && pane === "primary" && (
            <button
              type="button"
              data-testid="workspace-split-toggle"
              title={canSplit ? "分栏" : "栏宽不足，拖宽右侧面板后再分栏"}
              aria-label="分栏"
              className="workspace-icon-button"
              disabled={!canSplit}
              onClick={onRequestSplit}
            >
              <SplitCellsOutlined aria-hidden />
            </button>
          )}

          {splitOpen && pane === "secondary" && (
            <button
              type="button"
              data-testid="workspace-split-merge"
              title="合并分栏"
              aria-label="合并分栏"
              className="workspace-icon-button"
              onClick={() => api().mergeSplit()}
            >
              <SplitCellsOutlined aria-hidden />
            </button>
          )}

          {isRightmost && (
            <>
              <Popover content={manageContent} trigger="click" placement="bottomRight">
                <button
                  type="button"
                  title="管理工作台面板"
                  aria-label="管理工作台面板"
                  className="workspace-icon-button"
                >
                  <Settings size={14} aria-hidden />
                </button>
              </Popover>

              <button
                type="button"
                data-testid="workspace-fullscreen-toggle"
                title={fullscreen ? "退出全屏" : "全屏"}
                aria-label={fullscreen ? "退出全屏" : "全屏"}
                aria-pressed={fullscreen}
                className="workspace-icon-button"
                onClick={() => api().setFullscreen(!fullscreen)}
              >
                {fullscreen ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
              </button>

              <button
                type="button"
                title="收起工作台"
                aria-label="收起工作台"
                className="workspace-icon-button"
                onClick={() => context.onClosePanel?.()}
              >
                <PanelRightClose size={14} aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabIdOf(activeIndex)}
        className="workspace-shell__body"
      >
        <div className="workspace-shell__content">
          {content}
          <PluginTabStack
            paneStore={usePaneTabsStore}
            scope={sidebarScope}
            hidden={!pluginActive}
            activeId={pluginActive && activeTab ? activeTab.id : null}
            onlyTabs={tabs}
          />
        </div>
      </div>
    </section>
  );
}

function WorkspaceSplitDivider({
  ratio,
  onRatioChange,
}: {
  ratio: number;
  onRatioChange: (ratio: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startRatio: ratio, width: 1 });
  return (
    <div
      className={`workspace-split__divider${dragging ? " is-active" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="调整分栏宽度"
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        onRatioChange(ratio + (event.key === "ArrowLeft" ? -0.03 : 0.03));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const box = event.currentTarget.parentElement?.getBoundingClientRect();
        dragRef.current = { startX: event.clientX, startRatio: ratio, width: box?.width ?? 1 };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const { startX, startRatio, width } = dragRef.current;
        onRatioChange(startRatio + (event.clientX - startX) / Math.max(1, width));
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        event.currentTarget.releasePointerCapture(event.pointerId);
        setDragging(false);
      }}
      onPointerCancel={() => setDragging(false)}
    />
  );
}

export function WorkspacePane({
  context,
  badges,
  onActiveViewChange,
  sidebarScope = "gaea",
}: {
  context: WorkspacePanelContext;
  badges?: Partial<Record<string, number>>;
  onActiveViewChange?: (viewId: string | null) => void;
  sidebarScope?: string;
}) {
  const splitOpen = usePaneTabsStore((s) => s.splitOpen);
  const splitRatio = usePaneTabsStore((s) => s.splitRatio);
  const setSplitRatio = usePaneTabsStore((s) => s.setSplitRatio);
  const primaryTabs = usePaneTabsStore((s) => s.tabs);
  const shellRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = shellRef.current;
    if (!node) return;
    const measure = () => setWidth(Math.round(node.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const requestSplit = () => {
    if (!usePaneTabsStore.getState().splitPane()) return;
  };
  const canSplit = primaryTabs.length > 0 && width >= 560;

  return (
    <div
      ref={shellRef}
      className="workspace-split"
      data-workspace-split={splitOpen ? "true" : undefined}
      style={splitOpen
        ? { gridTemplateColumns: `minmax(0, ${splitRatio}fr) 7px minmax(0, ${1 - splitRatio}fr)` }
        : undefined}
    >
      <div className="workspace-split__pane" data-pane-side="primary">
        <WorkspacePaneSingle
          context={context}
          badges={badges}
          onActiveViewChange={onActiveViewChange}
          sidebarScope={sidebarScope}
          pane="primary"
          splitOpen={splitOpen}
          isRightmost={!splitOpen}
          canSplit={canSplit}
          onRequestSplit={requestSplit}
        />
      </div>
      {splitOpen && (
        <>
          <WorkspaceSplitDivider ratio={splitRatio} onRatioChange={setSplitRatio} />
          <div className="workspace-split__pane" data-pane-side="secondary">
            <WorkspacePaneSingle
              context={context}
              badges={badges}
              sidebarScope={sidebarScope}
              pane="secondary"
              splitOpen
              isRightmost
              canSplit={false}
              onRequestSplit={requestSplit}
            />
          </div>
        </>
      )}
    </div>
  );
}
