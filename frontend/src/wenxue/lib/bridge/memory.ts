// memory.ts — MemoryBindings（AppBindings 分域接口之一，Go MemoryB 门面）——文学树
// 的那份：与办公树同形（同一组 Go 绑定）。跨树运行期 import 会破坏板块隔离，所以
// 接口在两棵树各述一遍；改绑定时两处同批。
//
// 2026-11-29 记忆体系从零重建：记忆的浏览与管理只剩这一组 GaeaMemory*（后端
// internal/app/gaea_mnemo_bindings.go）。一套绑定四处挂载——中枢跨板块、跨工作区，
// 办公 / 文学 / 绘梦面板只取本板块——范围全由 MemFilterView 入参决定。写入口只有
// 这里的界面手写直接存，和引擎里的 remember 工具（恒弹确认卡）。
import type {
  AIFeedbackItem,
  DatabaseOverview,
  MemDocsView,
  MemEntryDetailView,
  MemEntryView,
  MemFilterView,
  MemGraphView,
  MemOverviewView,
  MemPageView,
  MemRecallView,
  MemSourceView,
  MemStatusView,
  MemSyncStats,
  MemWorkspaceView,
  UploadFileRow,
  WeixinAssistantStatusRow,
  WeixinAssistantView,
  WeixinReminderConfigView,
  WeixinReminderView,
  WhisperAnchorReplayView,
  WhisperAnchorView,
  WhisperEpisodeReplayView,
  WhisperEpisodeView,
  WhisperMemoryView,
  WhisperProactiveConfigView,
  WhisperProactiveResult,
  WhisperSubgraph,
} from "../types";
// chat 板块契约类型来自 wails 生成物（wails build 自动生成，勿手改生成物本身）。
import type { whisper } from "../../../../wailsjs/go/models";

export interface MemoryBindings {
  // ── 记忆系统（2026-11-29 从零重建，internal/gaea/mnemo）──
  // SetMemoryEnabled 记忆总开关：关闭后不注入规则文档 / 固化正文 / 索引，也不召回，
  // 持久化并重建各板块引擎立即生效。
  SetMemoryEnabled(enabled: boolean): Promise<void>;
  // MemorySources 四个板块作为记忆来源的可用性与在用数。
  MemorySources(): Promise<MemSourceView[]>;
  // MemoryEntries 按范围列记忆（分页；隐藏作品服务端恒滤；空页也是 []）。
  MemoryEntries(f: MemFilterView): Promise<MemPageView>;
  // MemoryEntry 一条记忆的全文 + 旧版本 + 近邻。
  MemoryEntry(source: string, dir: string, name: string): Promise<MemEntryDetailView>;
  // MemoryWorkspaces 一个板块的归属目录清单（板块级 / 待认领 / 各工作区）。
  MemoryWorkspaces(board: string): Promise<MemWorkspaceView[]>;
  // MemoryRecall 混合检索（与逐轮召回同一条管线），带各臂归因与降级说明。
  MemoryRecall(f: MemFilterView, query: string, limit: number): Promise<MemRecallView>;
  // MemoryGraph 神经网络视图：节点 = 在用记忆，连线 = 向量相似度。
  MemoryGraph(f: MemFilterView, minSim: number, maxPer: number): Promise<MemGraphView>;
  // MemoryNeighbors 存前查近邻（draft 的 Source / Dir 决定落点与范围）。
  MemoryNeighbors(draft: MemEntryView): Promise<MemEntryView[]>;
  // MemoryOverview 中枢汇总：各板块计数、待认领、检索后端健康、项目资料数 /
  // 会话数 / 附件数。
  MemoryOverview(): Promise<MemOverviewView>;
  // MemoryStatus 后端健康 + 各板块引擎会话（工作区、模式、可见数、最近召回轨迹）。
  MemoryStatus(): Promise<MemStatusView>;
  // MemoryDocs 某板块当前会话加载的规则文档与可写范围（引擎未就绪报错）。
  MemoryDocs(board: string): Promise<MemDocsView>;
  // MemorySave 新建 / 更新一条记忆（同名同目录 = 更新，旧版本留底；落盘前脱敏）。
  MemorySave(v: MemEntryView): Promise<MemEntryView>;
  // MemoryRename 改引用键（= 文件名）。
  MemoryRename(source: string, dir: string, name: string, newName: string): Promise<MemEntryView>;
  // MemoryArchive / MemoryUnarchive 回收站（可恢复）。
  MemoryArchive(source: string, dir: string, name: string): Promise<void>;
  MemoryUnarchive(source: string, dir: string, name: string): Promise<void>;
  // MemoryInvalidate 标失效（原文保留、不再注入；reason 与 supersededBy 至少给一个）
  // / MemoryRestore 撤销失效。
  MemoryInvalidate(source: string, dir: string, name: string, reason: string, supersededBy: string): Promise<void>;
  MemoryRestore(source: string, dir: string, name: string): Promise<void>;
  // MemorySetPinned 固化 / 取消固化：固化条目的正文进每场会话的前缀。
  MemorySetPinned(source: string, dir: string, name: string, pinned: boolean): Promise<void>;
  // MemoryPurge 彻底删除（文件、旧版本、索引行与使用计数），不可恢复；界面先确认。
  MemoryPurge(source: string, dir: string, name: string): Promise<void>;
  // MemoryMove 同一板块内换归属目录（待认领 → 工作区、工作区 ↔ 板块级）；撞名整批拒绝。
  MemoryMove(source: string, fromDir: string, toDir: string, names: string[], toPath: string): Promise<void>;
  // MemoryDocAppend 往规则文档追加一行 / MemoryDocWrite 覆盖一份规则文档。
  MemoryDocAppend(board: string, path: string, note: string): Promise<string>;
  MemoryDocWrite(board: string, path: string, body: string): Promise<string>;
  // MemoryRebuild 清空派生索引后全量重建（向量按当前模型重算；使用计数保留）。
  MemoryRebuild(): Promise<MemSyncStats>;

  // ── AI 反馈（ai_feedback 工具收集；加强落在包 1b）──
  // AIFeedbackList 反馈库（新→旧；全局跨板块）/ AIFeedbackDelete 面板逐条删除。
  AIFeedbackList(): Promise<AIFeedbackItem[]>;
  AIFeedbackDelete(id: string): Promise<void>;

  // ── 数据库存档（v4.479：本设备聊天记录与上传文件管理）──
  // DatabaseOverview 跨工作区（当前+最近）统计会话/归档/上传文件与磁盘占用。
  DatabaseOverview(): Promise<DatabaseOverview>;
  // UploadsList 指定工作区的上传文件列表（root 须在白名单内，否则空数组）。
  UploadsList(root: string): Promise<UploadFileRow[]>;
  // DeleteUpload 删除上传文件（护栏：路径必须落在白名单工作区的 .gaea/uploads 内）。
  DeleteUpload(path: string): Promise<void>;

  // ── 轻语（Whisper）聊天人格记忆：包 2 随聊天线处理 ──
  WhisperMemories(): Promise<WhisperMemoryView[]>;
  // ── v4.3 会客厅：关系图谱 + 主动关心 ──
  // WhisperGraphSubgraph 返回指定人格关系图谱中以 entity 为中心、hops 跳内子图。
  WhisperGraphSubgraph(personalityId: string, entity: string, hops: number): Promise<WhisperSubgraph>;
  // WhisperProactiveNow 手动触发主动关心评估（「轻语先开口」按钮/定时器共用）。
  WhisperProactiveNow(personalityId: string): Promise<WhisperProactiveResult>;
  // WhisperProactiveConfig 返回主动关心定时推送配置（频控上限/间隔/时窗/开关）。
  WhisperProactiveConfig(): Promise<WhisperProactiveConfigView>;
  // WhisperProactiveSetConfig 部分更新主动关心定时推送配置（JSON 字符串，校验失败报错）。
  WhisperProactiveSetConfig(cfgJSON: string): Promise<void>;
  // ── v4.4 微信触点（书房·离线代办；WhisperWeixin* 自 LegacySurface 转正）──
  // WhisperWeixinGetQR 获取微信扫码登录二维码（dataURL 图片 + 会话 token）。
  WhisperWeixinGetQR(): Promise<{ qrcode: string; imageUrl: string }>;
  // WhisperWeixinQRStatus 轮询扫码状态（waiting/scanned/confirmed；confirmed 携带 botToken/botId）。
  WhisperWeixinQRStatus(qrcode: string): Promise<Record<string, unknown>>;
  // WhisperWeixinQRStatusWithCode 带手机配对码轮询（need_verifycode 状态时使用）。
  WhisperWeixinQRStatusWithCode(qrcode: string, verifyCode: string): Promise<Record<string, unknown>>;
  // WhisperWeixinStatus 全部助手的微信通道状态（运行/过期/未配置）。
  WhisperWeixinStatus(): Promise<WeixinAssistantStatusRow[]>;
  // v4.48 起人格选择器：WeixinPage 经 bridge 消费（原 legacy wailsjsCompat
  // 直调转正，浏览器 dev mock 可达）；从 LegacySurfaceNames 摘除。
  // WhisperGetPersonalities 轻语预设人格清单。
  WhisperGetPersonalities(): Promise<whisper.PersonalityPreset[]>;
  // WhisperAssistantList 全部虚拟助手（微信绑定/人格/启停）。
  WhisperAssistantList(): Promise<WeixinAssistantView[]>;
  // WhisperAssistantSave 新建/更新助手（含 WxToken/WxBotID 微信绑定，保存后自动重拉通道）。
  WhisperAssistantSave(ast: Partial<WeixinAssistantView>): Promise<void>;
  // WhisperAssistantDelete 删除助手并停其微信通道。
  WhisperAssistantDelete(id: string): Promise<void>;
  // WeixinReminderList 全量微信提醒（待触发/已完成/失败，触发时间升序）。
  WeixinReminderList(): Promise<WeixinReminderView[]>;
  // WeixinReminderAdd 前端手动建提醒（fireAtRFC3339 为 RFC3339 时间串，必须在未来）。
  WeixinReminderAdd(text: string, fireAtRFC3339: string): Promise<{ id: string; fireAt: string; status: string }>;
  // WeixinReminderDelete 删除提醒（任意状态可删）。
  WeixinReminderDelete(id: string): Promise<void>;
  // WeixinReminderConfig 微信任务化配置（当前仅提醒开关）。
  WeixinReminderConfig(): Promise<WeixinReminderConfigView>;
  // WeixinReminderSetConfig 部分更新微信任务化配置（JSON 字符串）。
  WeixinReminderSetConfig(cfgJSON: string): Promise<void>;
  // WhisperEpisodes 聊天情节记忆（hermes.db，时间倒序）。
  WhisperEpisodes(): Promise<WhisperEpisodeView[]>;
  // WhisperEpisodeReplay 情节记忆回放（hermes.db，只读）：按情节 ID 重建原始对话。
  WhisperEpisodeReplay(episodeId: string): Promise<WhisperEpisodeReplayView>;
  // WhisperAnchors 轻语时间锚点列表（hermes.db，play 空间纪念日）。
  WhisperAnchors(): Promise<WhisperAnchorView[]>;
  // WhisperAnchorReplay 按时间锚点回放「重访那一天」：锚点 → 关联情节 → 原始对话。
  WhisperAnchorReplay(anchorId: string): Promise<WhisperAnchorReplayView>;
  // WhisperMemoryRetell 让 gaea 以当前人格口吻把一段记忆重述成故事（LLM 叙事）。
  WhisperMemoryRetell(kind: "episode" | "anchor", id: string, personalityId: string): Promise<string>;
  // WhisperCausalExplain 跨事实因果推断：基于图谱「导致」边 + event_chain 关联
  // 解释「为什么<entity>」，无证据时返回诚实回退文案。
  WhisperCausalExplain(entity: string, personalityId: string): Promise<string>;
  // WhisperExportArchive 导出聊天记忆归档（hermes.db → Markdown 分目录），返回文件数。
  WhisperExportArchive(dir: string): Promise<number>;
  // PickDirectory 系统目录选择对话框，返回所选目录（取消返回空串）。
  PickDirectory(): Promise<string>;
  // Herdsman 深挖：数字生命记忆总览（只读）与最近异步操作。
  HerdsmanDigitalLife(): Promise<unknown>;
  HerdsmanOperations(): Promise<unknown>;
}
