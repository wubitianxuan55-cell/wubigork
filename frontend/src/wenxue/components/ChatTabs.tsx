/* eslint-disable react-refresh/only-export-components -- ChatTabId/白名单与页签组件同源导出，拆文件会重新引入多次漏白名单事故。 */
import type React from "react";
import { BarChart3, Blocks, BookOpen, Brain, ListTree, MessageSquare, PieChart, ScrollText, Users } from "../icons";

// 对话窗口上方的视图标签（dsh-context 移植，v4.17-v4.20 已完整接通）：
// [对话] 现有 Transcript；[轨迹] 事件账本（概览/搜索/折叠/增量渲染）；
// [上下文] 上下文构成看板（趋势/事件/文件活动/浏览器/Agent 网络）。
// v4.72：删除「概览」tab（统计信息已由上下文页 Token/费用/会话信息卡承载）。
// v4.542 刀3：第五 tab「洞察」（跨会话 Context Insights，对标 dsh-context
// 洞察页；会话级四 tab 之后的第一个跨会话视图）。
// 2026-11-16 记忆左右脑批：「记忆」tab 退役——它挂的是办公脑的窗（app 级
// Memory/Remember/DreamPurge 绑定=全局默认脑；做梦/晨报/建议卡/蒸馏也全是
// 办公域机制，图文引擎有意不挂）。图文记忆=独立脑（boot MemoryUserDir 缝），
// 读写走会话内 remember/forget/memory_search 工具。
// 2026-11-16 设定批：「编队」退役（当年它挂的是办公域文件流水线看板，图文无 DAG 面）；
// 新增「设定」——世界观/时间线/规则等设定文档查看/编辑/AI 生成，与
// write_file+时间线工具同源（设定|worldview|设定集 + 时间线|timeline 目录）。
// 2026-11-29 上游上下文插件对接：「编队」以新含义回来——上游 dsh-context 的编队视图
// （主会话与子代理的成员卡 / 通讯 / 任务），与办公板块同一个挂载点，数据取图文
// 自己的智能体网络 / 家族事件 / 子代理台账（用户令：文学板块补上编队页和子代理）。
export type ChatTabId = "chat" | "trajectory" | "context" | "insights" | "fleet" | "characters" | "reading" | "settings" | "memory";

/** 动态会话 tab（子代理独立会话，better-sidebar openSubagent 语义）。 */
export interface ChatSessionTab {
  id: string;
  label: string;
  /** 会话状态（子代理运行态；有值时 tab 前显示实时状态点，与主代理运行态同口径） */
  /** aborted = 用户中止（D4 结算词汇） */
  status?: "queued" | "running" | "completed" | "failed" | "aborted";
  /** 悬停详情（任务/状态/模型等完整信息；缺省回退 id） */
  detail?: string;
}

/** 视图 tab id 单源（useSubagentTabs 白名单/App 持久化校验共用）：
 *  漏新 id 的后果=被当成子代理会话 tab 吃掉（2026-11-05/2026-11-15 两次真机定罪）。 */
export const CHAT_VIEW_TAB_IDS: ChatTabId[] = [
  "chat", "trajectory", "context", "insights",
  // 编队（2026-11-29）：上游编队视图，子代理家族的成员 / 通讯 / 任务。
  "fleet",
  // 图文板块专属（2026-11-15 角色页移植）：角色卡管理，与 agent 的
  // wenxue_character_* 专属工具同源（角色/ 目录 md 卡）。
  "characters",
  // 图文板块专属（2026-11-15 阅读刀）：定稿阅读，与 agent 的 wenxue_final_*
  // 专属工具同源（定稿/ 目录发布稿）。
  "reading",
  // 图文板块专属（2026-11-16 设定批）：设定文档+时间线查看/编辑/AI 生成，
  // 与 agent 的 write_file/时间线工具同源。
  "settings",
  // 图文板块专属（2026-11-16 记忆面板恢复批）：图文脑记忆管理，与 agent 的
  // 记忆五件工具同源（wenxue-brain 独立 DB）。漏白名单 = tab 被当子代理
  // tab 吃掉、内容回落 chat（useSubagentTabs 白名单老坑）。
  "memory",
];

const TABS: { id: ChatTabId; label: string; icon: typeof MessageSquare }[] = [
  { id: "chat", label: "对话", icon: MessageSquare },
  { id: "trajectory", label: "轨迹", icon: ListTree },
  { id: "context", label: "上下文", icon: BarChart3 },
  { id: "insights", label: "洞察", icon: PieChart },
  { id: "fleet", label: "编队", icon: Blocks },
  { id: "characters", label: "角色", icon: Users },
  { id: "reading", label: "阅读", icon: BookOpen },
  { id: "settings", label: "设定", icon: ScrollText },
  { id: "memory", label: "记忆", icon: Brain },
];

export function ChatTabs({ active, onChange, tabs, labelOverrides, className, extraTabs, onCloseExtra }: {
  active: string;
  onChange: (id: string) => void;
  /** 渲染的视图 tab 子集（按传入顺序；缺省全部四个——原罪复用只挂 对话/轨迹/上下文）。 */
  tabs?: ChatTabId[];
  /** 标签文案覆盖（原罪主 tab 显示「故事」；键缺省回落内置文案）。 */
  labelOverrides?: Partial<Record<ChatTabId, string>>;
  /** 外部追加类（宿主布局调整内边距用；不影响内部结构）。 */
  className?: string;
  /** 独立会话 tab（如子代理会话），渲染在四视图之后。 */
  extraTabs?: ChatSessionTab[];
  /** 关闭动态会话 tab。 */
  onCloseExtra?: (id: string) => void;
}) {
  const visible = (tabs ?? TABS.map((t) => t.id))
    .map((id) => TABS.find((t) => t.id === id))
    .filter((t): t is (typeof TABS)[number] => !!t);
  // tablist 键盘导航（v4.427）：←/→（含 Home/End）在全部 tab（主视图+动态会话）
  // 间循环。roving tabindex：仅选中项在 tab 序里，方向键/点击移动焦点。
  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const nodes = Array.from(
      (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'),
    );
    if (nodes.length === 0) return;
    const idx = nodes.findIndex((n) => n.getAttribute("aria-selected") === "true");
    let next = idx;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = nodes.length - 1;
    else if (idx < 0) next = 0;
    else next = (idx + (e.key === "ArrowRight" ? 1 : -1) + nodes.length) % nodes.length;
    nodes[next]?.focus();
    nodes[next]?.click();
  };
  return (
    <div
      className={`flex items-center gap-1 px-12 pt-2 pb-0 border-b border-border-soft bg-bg/80 select-none ${className ?? ""}`}
      role="tablist"
      onKeyDown={onListKeyDown}
    >
      {visible.map((t) => {
        const Icon = t.icon;
        const selected = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-chat-view-tab={t.id}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-t-md border-0 bg-transparent cursor-pointer transition-colors ${
              selected ? "text-accent" : "text-fg-dim hover:text-fg"
            }`}
            onClick={() => onChange(t.id)}
            title={t.id === "trajectory" ? "工具调用/步骤时间线" : undefined}
          >
            <Icon size={13} aria-hidden />
            {labelOverrides?.[t.id] ?? t.label}
            {selected && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />}
          </button>
        );
      })}
      {(extraTabs ?? []).map((s) => {
        const selected = s.id === active;
        return (
          <div
            key={s.id}
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            data-chat-session-tab={s.id}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-t-md border-0 cursor-pointer transition-colors ${
              selected ? "text-accent" : "text-fg-dim hover:text-fg"
            }`}
            onClick={() => onChange(s.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onChange(s.id);
              }
            }}
            title={s.detail || s.id}
          >
            {s.status && (
              <span
                data-testid={`chat-tab-status-${s.id}`}
                className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                style={{
                  background:
                    s.status === "running"
                      ? "var(--gaea-glow)"
                      : s.status === "queued"
                        ? "var(--fg-faint)"
                        : s.status === "failed"
                          ? "var(--md-sys-color-destructive)"
                          : "var(--md-sys-color-success)",
                }}
                aria-hidden
              />
            )}
            <MessageSquare size={13} />
            <span className="max-w-[140px] truncate">{s.label}</span>
            {onCloseExtra && (
              <button
                type="button"
                aria-label={`关闭 ${s.label}`}
                className="flex items-center justify-center w-4 h-4 rounded text-fg-faint hover:text-fg hover:bg-bg-soft"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseExtra(s.id);
                }}
              >
                <svg width="8" height="8" viewBox="0 0 10 10" aria-hidden>
                  <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </button>
            )}
            {selected && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />}
          </div>
        );
      })}
    </div>
  );
}
