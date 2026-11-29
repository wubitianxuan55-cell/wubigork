// mock/memory.ts — 记忆系统 / AI 反馈 / 轻语（Whisper）/ 微信触点域的浏览器 dev mock。
//
// 2026-11-29 记忆体系从零重建：记忆面换成 GaeaMemory* 的内存小样例（办公三条 +
// 文学一条 + 聊天三条，够走查中枢外壳、筛选、详情、回收站与规则文档）；绘梦留席位，
// 按不可用如实返回。聊天随旧人格记忆退役并入（以角色为工作区，见 CHAT_PERSONAS）。
import type { AppBindings } from "../bridge";
import type {
  AIFeedbackItem,
  AIFeedbackPair,
  AIFeedbackPatch,
  MemEntryView,
  MemFilterView,
  MemGraphView,
  MemHitView,
  MemRecallView,
  MemSourceView,
  MemWorkspaceView,
} from "../types";
import { emitMock as emit } from "./shared";
import type { MakeMockState } from "./state";

// 轻语主动式频控配置槽（批 44 NOT_MOCKED 续刀；默认值同 Go defaultProactivePushCfg：
// enabled=true/limitPerHour=3/intervalMin=30/时窗 -1=未启用）。
const whisperProactiveCfg = {
  enabled: true,
  limitPerHour: 3,
  intervalMin: 30,
  quietStartHour: -1,
  quietEndHour: -1,
};

// ── 记忆样例（内存态，刷新即复位）────────────────────────────────────────
const memMockNow = "2026-11-29T09:00:00Z";
const memMockWs = "D--新工作-2630合并沧州";

// ── AI 反馈样例（内存态；独立库、永不进上下文、不问用户——2026-11-29 包 1b）──────
let fbMockItems: AIFeedbackItem[] = [
  {
    id: "fb-1",
    title: "insert_table 列宽参数不直观",
    detail: "希望按厘米直接给，现在要先换算成 twips；照文档给的数填进去列宽全乱。",
    category: "tool-friction",
    severity: "medium",
    status: "new",
    origin: "model",
    context: { source: "program", board: "office", workspace: "D:\\新工作\\2630合并沧州", sessionId: "sess-mock-1", model: "glm-5.4", appVersion: "4.544.0", tool: "insert_table", error: "列宽必须是正整数 twips", failCount: 1 },
    createdAt: memMockNow,
    updatedAt: memMockNow,
  },
  {
    id: "fb-2",
    title: "长文生成输出污染级联",
    detail: "重写约 500 行大纲时混入重复行 / 镜像行，write_file 落盘脏内容且回执仍报成功。",
    category: "bug",
    severity: "high",
    status: "triaging",
    batch: "fb-batch-20261128-01",
    occurrences: 2,
    context: { source: "program", board: "office", workspace: "D:\\新工作\\2630合并沧州", sessionId: "sess-mock-2", model: "glm-5.4", appVersion: "4.544.0" },
    createdAt: "2026-11-28T10:37:13Z",
    updatedAt: memMockNow,
  },
  {
    id: "fb-3",
    title: "交接卡逐件体检缺 xlsx 打开性检查",
    detail: "交付的 xlsx 损坏要等用户打开才发现。",
    category: "missing-capability",
    severity: "low",
    status: "fixed",
    resolution: "879ebc8d",
    origin: "legacy",
    context: { source: "model", board: "office" },
    createdAt: "2026-11-27T09:00:00Z",
    updatedAt: "2026-11-28T12:00:00Z",
  },
  {
    id: "fb-4",
    title: "insert_table 列宽单位不好记",
    detail: "按厘米直接给列宽会更顺手，twips 换算容易出错。",
    category: "tool-friction",
    severity: "low",
    status: "new",
    origin: "model",
    context: { source: "program", board: "office", workspace: "D:\\新工作\\2630合并沧州" },
    createdAt: "2026-11-28T12:39:05Z",
    updatedAt: "2026-11-28T12:39:05Z",
  },
];

// fbMockTokens 汉字二元组 + 英文 / 数字词（与 Go 侧 feedback.tokens 同款口径的简化版）。
function fbMockTokens(text: string): Set<string> {
  const set = new Set<string>();
  const lower = text.toLowerCase();
  for (const m of lower.matchAll(/[a-z0-9_-]{2,}/g)) set.add(m[0]);
  const cjk = lower.replace(/[^\p{Script=Han}]/gu, "");
  for (let i = 1; i < cjk.length; i++) set.add(cjk[i - 1] + cjk[i]);
  return set;
}

function fbMockSuggestions(): AIFeedbackPair[] {
  const open = fbMockItems.filter((it) => !it.mergedInto && (it.status === "new" || it.status === "triaging"));
  const toks = open.map((it) => fbMockTokens(it.title + "\n" + (it.detail ?? "")));
  const out: AIFeedbackPair[] = [];
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      let inter = 0;
      for (const t of toks[i]) if (toks[j].has(t)) inter++;
      const score = toks[i].size && toks[j].size ? inter / (toks[i].size + toks[j].size - inter) : 0;
      if (score >= 0.5) out.push({ a: open[i].id, b: open[j].id, score });
    }
  }
  return out;
}

function fbMockBatchMarkdown(id: string, items: AIFeedbackItem[]): string {
  const lines = [`# AI 反馈批次 ${id}`, "", `> 记忆中枢「反馈」层生成，共 ${items.length} 条。**本文件不自动注入任何会话。**`, ""];
  items.forEach((it, i) => {
    lines.push(`## ${i + 1}. ${it.title}`, "", `- ID：\`${it.id}\` ｜ 分类：${it.category ?? "other"} ｜ 出现：${(it.occurrences ?? 0) + 1} 次`, "");
    lines.push(it.detail ?? "", "");
  });
  return lines.join("\n");
}
function memMockEntry(p: Partial<MemEntryView> & Pick<MemEntryView, "source" | "id" | "title" | "summary">): MemEntryView {
  return {
    board: p.source,
    level: p.dir === undefined ? "board" : p.dir === "_unclaimed" ? "unclaimed" : "workspace",
    status: "active",
    createdAt: memMockNow,
    updatedAt: memMockNow,
    origin: "manual",
    ...p,
  } as MemEntryView;
}

let memMockEntries: MemEntryView[] = [
  memMockEntry({
    source: "office", id: "取费口径", title: "取费口径", summary: "二类工程按 2020 定额",
    body: "取费按 2020 版定额，二次搬运费单独列项。", type: "project",
    dir: memMockWs, workspace: "D:\\新工作\\2630合并沧州", workspaceName: "2630合并沧州", workspaceCurrent: true,
    mode: "cost", modeLabel: "造价",
  }),
  memMockEntry({
    source: "office", id: "reply-concise", title: "答复要精炼", summary: "反感小作文",
    body: "方向 / 规划问题直接给两段短列表，不铺陈。", type: "feedback",
    status: "pinned", pinned: true, tags: ["沟通"],
  }),
  memMockEntry({
    source: "office", id: "qufang-liucheng", title: "去芳流程口径", summary: "先核对删除史再提方案",
    body: "提方向前先核对删除史；否定句是拍板，但用户新指令可翻案。", type: "feedback",
    dir: memMockWs, workspace: "D:\\新工作\\2630合并沧州", workspaceName: "2630合并沧州", workspaceCurrent: true,
  }),
  memMockEntry({
    source: "office", id: "沿江-南岸-备注", title: "沿江南岸旧笔记", summary: "导入时对不回工作区",
    body: "一条待认领的样例：归属目录已不存在。", type: "project",
    dir: "_unclaimed", level: "unclaimed", workspaceBucket: "D--新工作-沿江一公里-南岸", workspaceUnknown: true,
    origin: "imported",
  }),
  memMockEntry({
    source: "wenxue", id: "wenxue-style", title: "文学行文偏好", summary: "短句、少形容词",
    body: "对话推动情节，段落不超过五行。", type: "user", origin: "imported",
  }),
  // 聊天：以角色为工作区（dir = 角色键），没有「当前工作区」（不带 workspaceCurrent）。
  memMockEntry({
    source: "chat", id: "称呼与口味", title: "称呼与口味", summary: "叫我阿沧；不喝咖啡，喝茶",
    body: "用户让我叫他阿沧。下午不喝咖啡，只喝茶——提议饮品时别推荐咖啡。", type: "user", origin: "agent",
    dir: "plain", workspace: "plain", workspaceName: "普通对话",
  }),
  memMockEntry({
    source: "chat", id: "reply-plain", title: "闲聊回复口径", summary: "闲聊别列清单",
    body: "日常闲聊用两三句人话说完，不列要点、不加标题。", type: "feedback", origin: "agent",
    dir: "plain", workspace: "plain", workspaceName: "普通对话",
  }),
  memMockEntry({
    source: "chat", id: "cangzhou-progress", title: "沧州项目的进度口径", summary: "以周一例会的结论为准",
    body: "2630 合并沧州这个项目的进度，以周一例会的结论为准，别按上周的旧口径说。", type: "project",
    dir: "gaea", workspace: "gaea", workspaceName: "gaea",
  }),
];

// 聊天的角色：普通对话（plain）+ 角色库里可聊天的角色（这里拿 gaea 代表）。角色键
// 既是归属目录键，也是状态行里的 workspacePath——面板按它认「本角色」那一行。
// 真机上这份清单来自角色库（whisperState.chatPersonas），mock 里写死两个。
const CHAT_PERSONAS: { id: string; label: string }[] = [
  { id: "plain", label: "普通对话" },
  { id: "gaea", label: "gaea" },
];

const MEM_BOARDS: { key: string; label: string; note?: string }[] = [
  { key: "office", label: "办公记忆" },
  { key: "wenxue", label: "文学记忆" },
  { key: "huimeng", label: "绘梦记忆", note: "绘梦暂无对话引擎，先留席位" },
  { key: "chat", label: "聊天记忆" },
];

function memBoardsOf(sources?: string[]): string[] {
  const want = new Set(sources ?? []);
  return MEM_BOARDS.map((b) => b.key).filter((k) => want.size === 0 || want.has(k));
}

// memMockFilter 与 Go 侧 memResolve / st.List 同口径：板块 → 归属目录 → 模式 / 状态 /
// 类型 → 子串。workspace 给了但对不回任何归属时返回空。
function memMockFilter(f: MemFilterView = {}): MemEntryView[] {
  const boards = memBoardsOf(f.sources);
  let rows = memMockEntries.filter((e) => boards.includes(e.source));
  if (f.dirs && f.dirs.length > 0) {
    const dirs = new Set(f.dirs.map((d) => d.trim()));
    rows = rows.filter((e) => dirs.has((e.dir ?? "").trim()));
  } else if (f.workspace) {
    const ws = f.workspace.trim().toLowerCase();
    const hit = rows.some(
      (e) => (e.workspace ?? "").toLowerCase() === ws || (e.dir ?? "").toLowerCase() === ws || (e.workspaceBucket ?? "").toLowerCase() === ws,
    );
    if (!hit) return [];
    rows = rows.filter(
      (e) => (e.workspace ?? "").toLowerCase() === ws || (e.dir ?? "").toLowerCase() === ws || (e.workspaceBucket ?? "").toLowerCase() === ws,
    );
  }
  if (f.mode !== undefined && f.mode !== "") rows = rows.filter((e) => (e.mode ?? "") === f.mode);
  if (f.ids && f.ids.length > 0) rows = rows.filter((e) => f.ids!.some((id) => id.toLowerCase() === e.id.toLowerCase()));
  rows = f.status ? rows.filter((e) => e.status === f.status) : rows.filter((e) => e.status !== "archived");
  if (f.type) rows = rows.filter((e) => e.type === f.type);
  const q = (f.query ?? "").trim().toLowerCase();
  if (q) rows = rows.filter((e) => `${e.title} ${e.summary} ${e.body ?? ""}`.toLowerCase().includes(q));
  return rows.sort((a, b) => (a.updatedAt ?? "") < (b.updatedAt ?? "") ? 1 : -1);
}

function memMockPage(f: MemFilterView = {}) {
  const rows = memMockFilter(f);
  const offset = Math.max(0, f.offset ?? 0);
  const limit = f.limit && f.limit > 0 ? Math.min(f.limit, 1000) : 200;
  return {
    entries: rows.slice(offset, offset + limit), total: rows.length, limit, offset,
    truncated: offset + limit < rows.length, notes: [] as string[],
  };
}

function memMockStat(board: string) {
  const rows = memMockEntries.filter((e) => e.source === board);
  const live = rows.filter((e) => e.status !== "archived" && e.status !== "invalid");
  return {
    board,
    label: MEM_BOARDS.find((b) => b.key === board)?.label ?? board,
    live: live.length,
    pinned: live.filter((e) => e.status === "pinned").length,
    invalid: rows.filter((e) => e.status === "invalid").length,
    archived: rows.filter((e) => e.status === "archived").length,
    boardLevel: rows.filter((e) => !e.dir).length,
    unclaimed: rows.filter((e) => e.dir === "_unclaimed").length,
    workspaces: new Set(rows.map((e) => e.dir).filter((d) => d && d !== "_unclaimed")).size,
  };
}

const memMockHealth = {
  embedConfigured: true, embedModel: "bge-m3", embedAvailable: true,
  rerankConfigured: true, rerankModel: "bge-reranker-v2-m3", rerankAvailable: true,
  indexed: memMockEntries.length, vectorized: memMockEntries.length,
};

// 汉字二元组 + 英文词的覆盖率（只给 mock 的检索归因看个样子）。
function memMockBigrams(s: string): string[] {
  const out: string[] = [];
  const t = s.toLowerCase();
  for (const w of t.split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    if (/^\p{Script=Han}+$/u.test(w)) {
      if (w.length <= 4) out.push(w);
      for (let i = 0; i + 2 <= w.length; i++) out.push(w.slice(i, i + 2));
    } else {
      out.push(w);
    }
  }
  return out;
}

type MemoryMethods = Pick<
  AppBindings,
  | "SetMemoryEnabled"
  // 记忆系统（2026-11-29 从零重建）。
  | "MemorySources" | "MemoryEntries" | "MemoryEntry" | "MemoryWorkspaces"
  | "MemoryRecall" | "MemoryGraph" | "MemoryNeighbors"
  | "MemoryOverview" | "MemoryStatus" | "MemoryDocs"
  | "MemorySave" | "MemoryRename" | "MemoryArchive" | "MemoryUnarchive"
  | "MemoryInvalidate" | "MemoryRestore" | "MemorySetPinned" | "MemoryPurge" | "MemoryMove"
  | "MemoryDocAppend" | "MemoryDocWrite" | "MemoryRebuild" | "MemoryRate"
  | "AIFeedbackList" | "AIFeedbackDelete" | "AIFeedbackUpdate" | "AIFeedbackMerge"
  | "AIFeedbackBatch" | "AIFeedbackSuggestions"
  // 数据库存档（v4.479：本设备聊天记录与上传文件管理）
  | "DatabaseOverview" | "UploadsList" | "DeleteUpload"
  // 轻语主动关心（play 空间）：频控配置对（批 44 NOT_MOCKED 续刀）+ 立即评估
  // （批 46 NOT_MOCKED 收尾刀）。旧人格记忆族（事实 / 情节 / 锚点 / 图谱 / 归档导出）
  // 随 2026-11-29 记忆体系重建整体退役，走上面的 GaeaMemory*。
  | "WhisperProactiveConfig" | "WhisperProactiveSetConfig" | "WhisperProactiveNow"
>;

export function buildMemory(_s: MakeMockState): MemoryMethods {
  return {
    async SetMemoryEnabled(enabled: boolean) {
      emit({ kind: "notice", level: "info", text: `memory ${enabled ? "enabled" : "disabled"}` });
    },
    // ── 记忆系统 mock ────────────────────────────────────────
    async MemorySources() {
      const out: MemSourceView[] = MEM_BOARDS.map((b) => ({
        key: b.key,
        board: b.key,
        label: b.label,
        space: "shared",
        available: true,
        writable: true,
        count: memMockEntries.filter((e) => e.source === b.key && e.status !== "archived" && e.status !== "invalid").length,
        storeDir: `%APPDATA%\\gaea\\memory\\${b.key}`,
        ...(b.note ? { note: b.note } : {}),
      }));
      return out;
    },
    async MemoryEntries(f: MemFilterView = {}) {
      return memMockPage(f);
    },
    async MemoryEntry(source: string, dir: string, name: string) {
      const e = memMockEntries.find(
        (x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id.toLowerCase() === name.toLowerCase(),
      );
      if (!e) throw new Error(`记忆不存在：${source}/${dir}/${name}`);
      return {
        entry: e,
        versions: [] as MemEntryView[],
        neighbors: memMockEntries
          .filter((x) => x !== e && x.source === source && x.status !== "archived")
          .map((x) => ({ ...x, _score: memMockBigrams(`${x.title} ${x.summary}`).filter((g) => memMockBigrams(`${e.title} ${e.summary}`).includes(g)).length }))
          .filter((x) => (x as { _score: number })._score > 0)
          .sort((a, b) => (b as { _score: number })._score - (a as { _score: number })._score)
          .slice(0, 6)
          .map(({ _score: _s, ...rest }) => rest as MemEntryView),
      };
    },
    async MemoryWorkspaces(board: string): Promise<MemWorkspaceView[]> {
      const rows = memMockEntries.filter((e) => e.source === board);
      const out: MemWorkspaceView[] = [
        { board, key: "", path: "", name: "板块级（全部工作区）", level: "board", live: 0, total: 0 },
      ];
      const byDir = new Map<string, MemEntryView[]>();
      for (const e of rows) {
        const d = e.dir ?? "";
        if (!byDir.has(d)) byDir.set(d, []);
        byDir.get(d)!.push(e);
      }
      for (const [key, es] of byDir) {
        if (key === "") {
          out[0].live = es.filter((e) => e.status !== "archived" && e.status !== "invalid").length;
          out[0].total = es.length;
          continue;
        }
        const first = es[0];
        out.push({
          board,
          key,
          path: first.workspace ?? "",
          name: first.workspaceName ?? first.workspaceBucket ?? key,
          level: key === "_unclaimed" ? "unclaimed" : "workspace",
          live: es.filter((e) => e.status !== "archived" && e.status !== "invalid").length,
          total: es.length,
          // 线上 current 带 omitempty：不是当前工作区就不带这个键（聊天恒不带）。
          ...(first.workspaceCurrent ? { current: true } : {}),
        });
      }
      if (board === "chat") {
        // 聊天以角色为工作区：每个角色都给一行（还没记过东西的给占位），面板要能
        // 往本角色新建条目；没有「当前工作区」，所以谁都不带 current。
        for (const p of CHAT_PERSONAS) {
          if (!out.some((w) => w.level === "workspace" && w.key === p.id)) {
            out.push({ board, key: p.id, path: p.id, name: p.label, level: "workspace", live: 0, total: 0 });
          }
        }
      }
      return out;
    },
    async MemoryRecall(f: MemFilterView, query: string, limit: number): Promise<MemRecallView> {
      const q = (query ?? "").trim();
      if (!q) return { hits: [], semantic: true, rerank: true, ms: 0 };
      const start = Date.now();
      const grams = memMockBigrams(q);
      const base = memMockFilter({ ...f, query: "" });
      const hits: MemHitView[] = base
        .map((e) => {
          const text = memMockBigrams(`${e.title} ${e.summary} ${e.body ?? ""}`);
          const overlap = grams.filter((g) => text.includes(g)).length;
          const coverage = grams.length ? overlap / grams.length : 0;
          return { e, coverage };
        })
        .filter((x) => x.coverage > 0)
        .sort((a, b) => b.coverage - a.coverage)
        .map((x, i) => ({
          entry: x.e,
          score: Number((1 / (60 + i + 1) * 2).toFixed(6)),
          dense: Number((0.5 + x.coverage * 0.4).toFixed(4)),
          denseRank: i + 1,
          sparseRank: i + 1,
          coverage: Number(x.coverage.toFixed(4)),
          rerankScore: Number((x.coverage * 6 - 1).toFixed(4)),
          reranked: true,
        }))
        .slice(0, Math.max(1, limit));
      return { hits, semantic: true, rerank: true, ms: Date.now() - start };
    },
    async MemoryGraph(f: MemFilterView, minSim: number, maxPer: number): Promise<MemGraphView> {
      const nodes: MemGraphView["nodes"] = memMockFilter({ ...f, status: undefined })
        .filter((e) => e.status !== "archived" && e.status !== "invalid")
        .map((e) => ({
          id: `${e.board}|${e.dir ?? ""}|${e.id}`,
          board: e.board,
          dir: e.dir,
          title: e.title,
          group: !e.dir ? "板块级" : e.dir === "_unclaimed" ? "待认领" : (e.workspaceName ?? e.dir),
          type: e.type,
          useCount: e.useCount,
          pinned: e.pinned,
          current: e.workspaceCurrent,
        }));
      const th = minSim > 0 ? minSim : 0.5;
      const links: MemGraphView["links"] = [];
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (nodes[i].board !== nodes[j].board) continue;
          const a = memMockBigrams(nodes[i].title);
          const b = memMockBigrams(nodes[j].title);
          const shared = a.filter((g) => b.includes(g)).length;
          const sim = shared / Math.max(1, Math.min(a.length, b.length));
          if (sim >= th) links.push({ source: nodes[i].id, target: nodes[j].id, sim: Number(sim.toFixed(4)) });
        }
      }
      const capped = maxPer > 0 ? links.slice(0, maxPer * nodes.length) : links;
      return {
        nodes, links: capped, semantic: capped.length > 0,
        ...(capped.length === 0 && nodes.length > 1 ? { note: "暂无相似连线：条目之间相似度都低于阈值" } : {}),
      };
    },
    async MemoryNeighbors(draft: MemEntryView) {
      const grams = memMockBigrams(`${draft.title} ${draft.summary} ${draft.body ?? ""}`);
      return memMockEntries
        .filter((x) => x.source === draft.source && x.id !== draft.id && x.status !== "archived")
        .map((x) => ({ x, score: memMockBigrams(`${x.title} ${x.summary} ${x.body ?? ""}`).filter((g) => grams.includes(g)).length }))
        .filter((h) => h.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map((h) => h.x);
    },
    async MemoryOverview() {
      const boards = MEM_BOARDS.map((b) => memMockStat(b.key));
      const live = memMockEntries.filter((e) => e.status !== "archived" && e.status !== "invalid");
      return {
        root: "%APPDATA%\\gaea\\memory",
        enabled: true,
        boards,
        health: memMockHealth,
        unclaimed: live.filter((e) => e.level === "unclaimed").length,
        pinnedMaterials: 3,
        sessionCount: 12,
        uploadCount: 5,
        latestUpdated: "2026-11-29 09:00",
        notes: [] as string[],
      };
    },
    async MemoryStatus() {
      return {
        root: "%APPDATA%\\gaea\\memory",
        enabled: true,
        health: memMockHealth,
        boards: [
          ...MEM_BOARDS.filter((b) => b.key !== "chat").map((b) => ({
            board: b.key,
            ready: b.key === "office" || b.key === "wenxue",
            workspaceKey: b.key === "office" ? memMockWs : undefined,
            workspacePath: b.key === "office" ? "D:\\新工作\\2630合并沧州" : undefined,
            mode: b.key === "office" ? "cost" : undefined,
            modeLabel: b.key === "office" ? "造价" : undefined,
            visible: b.key === "office" ? 3 : b.key === "wenxue" ? 1 : 0,
            prefixBytes: b.key === "office" ? 1840 : b.key === "wenxue" ? 620 : 0,
            lastRecall: { query: "", names: [], candidates: 0, reranked: false, at: undefined },
          })),
          // 聊天没有唯一的引擎实例：一个带着记忆的角色会话各一行（label 是角色名，
          // workspacePath 是角色键，面板按它认本角色）。真机上没有任何角色会话时
          // 只给一行未就绪的占位；mock 里两个角色都在会话中。
          ...CHAT_PERSONAS.map((p) => {
            const live = memMockEntries.filter(
              (e) => e.source === "chat" && e.dir === p.id && e.status !== "archived" && e.status !== "invalid",
            );
            return {
              board: "chat",
              ready: true,
              workspaceKey: p.id,
              workspacePath: p.id,
              label: p.label,
              visible: live.length,
              prefixBytes: live.some((e) => e.status === "pinned") ? 540 : 0,
              lastRecall: { query: "", names: [], candidates: 0, reranked: false, at: undefined },
            };
          }),
        ],
      };
    },
    async MemoryDocs(board: string) {
      if (board === "huimeng" || board === "chat") {
        // Go 同款口径：这两个板块没有规则文档面（聊天按角色开会话，不带 AGENTS.md 层级）。
        throw new Error(`${MEM_BOARDS.find((b) => b.key === board)?.label ?? board}板块没有规则文档`);
      }
      return {
        board,
        docs: [
          { path: `%APPDATA%\\gaea\\AGENTS.md`, scope: "user", body: "# 办公约定的持久记忆\n\n- 未经确认不写用户持久化数据。\n", bytes: 46, writable: true },
          { path: `${board === "office" ? "D:\\新工作\\2630合并沧州" : "C:\\AI\\tuwen\\当前作品"}\\AGENTS.md`, scope: "project", body: "# 工作区约定\n\n- 表格不手搓，交给 gaea 改。\n", bytes: 38, writable: true },
        ],
        scopes: [
          { scope: "user", path: `%APPDATA%\\gaea\\AGENTS.md` },
          { scope: "project", path: `${board === "office" ? "D:\\新工作\\2630合并沧州" : "C:\\AI\\tuwen\\当前作品"}\\AGENTS.md` },
        ],
        cwd: board === "office" ? "D:\\新工作\\2630合并沧州" : "C:\\AI\\tuwen\\当前作品",
        userDir: "%APPDATA%\\gaea",
      };
    },
    async MemorySave(v: MemEntryView) {
      const id = (v.id || v.title || "").trim();
      if (!id) throw new Error("记忆名称不合法（汉字 / 小写字母 / 数字 / 连字符）");
      const now = new Date().toISOString();
      const i = memMockEntries.findIndex((e) => e.source === v.source && (e.dir ?? "") === (v.dir ?? "") && e.id.toLowerCase() === id.toLowerCase());
      let saved: MemEntryView;
      if (i >= 0) {
        saved = { ...memMockEntries[i], ...v, id, updatedAt: now };
        memMockEntries[i] = saved;
        emit({ kind: "notice", level: "info", text: `updated → ${id}` });
      } else {
        saved = memMockEntry({ ...v, id, updatedAt: now, createdAt: now, level: v.dir ? "workspace" : "board" });
        memMockEntries = [saved, ...memMockEntries];
        emit({ kind: "notice", level: "info", text: `saved → ${id}` });
      }
      return saved;
    },
    async MemoryRename(source: string, dir: string, name: string, newName: string) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      e.id = newName.trim();
      emit({ kind: "notice", level: "info", text: `renamed → ${newName}` });
      return { ...e };
    },
    async MemoryArchive(source: string, dir: string, name: string) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      e.status = "archived";
      e.archivedAt = new Date().toISOString();
    },
    async MemoryUnarchive(source: string, dir: string, name: string) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      e.status = e.pinned ? "pinned" : "active";
      delete e.archivedAt;
    },
    async MemoryInvalidate(source: string, dir: string, name: string, reason: string, supersededBy: string) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      if (!reason && !supersededBy) throw new Error("失效原因与取代者至少给一个");
      e.status = "invalid";
      e.invalidReason = reason;
      e.supersededBy = supersededBy;
      e.invalidAt = new Date().toISOString();
    },
    async MemoryRestore(source: string, dir: string, name: string) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      e.status = e.pinned ? "pinned" : "active";
      delete e.invalidReason;
      delete e.supersededBy;
      delete e.invalidAt;
    },
    async MemorySetPinned(source: string, dir: string, name: string, pinned: boolean) {
      const e = memMockEntries.find((x) => x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name);
      if (!e) throw new Error(`记忆不存在：${name}`);
      e.pinned = pinned;
      if (e.status !== "archived" && e.status !== "invalid") e.status = pinned ? "pinned" : "active";
    },
    async MemoryPurge(source: string, dir: string, name: string) {
      const before = memMockEntries.length;
      memMockEntries = memMockEntries.filter((x) => !(x.source === source && (x.dir ?? "") === (dir ?? "") && x.id === name));
      if (memMockEntries.length === before) throw new Error(`记忆不存在：${name}`);
      emit({ kind: "notice", level: "info", text: `purged → ${name}` });
    },
    async MemoryMove(source: string, fromDir: string, toDir: string, names: string[], toPath: string) {
      const moving = memMockEntries.filter((x) => x.source === source && (x.dir ?? "") === (fromDir ?? "") && names.includes(x.id));
      if (moving.length !== names.length) throw new Error("有记忆不在来源目录里——整批未移动");
      const clash = moving.some((m) =>
        memMockEntries.some((x) => x.source === source && (x.dir ?? "") === (toDir ?? "") && x.id.toLowerCase() === m.id.toLowerCase() && !names.includes(x.id)),
      );
      if (clash) throw new Error("目标里已有同名记忆——整批未移动");
      for (const m of moving) {
        m.dir = toDir;
        m.level = toDir ? (toDir === "_unclaimed" ? "unclaimed" : "workspace") : "board";
        if (toDir) {
          m.workspace = toPath || toDir;
          m.workspaceName = toPath ? toPath.split(/[\\/]/).filter(Boolean).pop() : toDir;
          m.workspaceBucket = undefined;
          m.workspaceUnknown = false;
        } else {
          m.workspace = undefined;
          m.workspaceName = undefined;
          m.workspaceCurrent = false;
        }
      }
      emit({ kind: "notice", level: "info", text: `moved ${names.length} → ${toDir || "板块级"}` });
    },
    async MemoryDocAppend(board: string, path: string, _note: string) {
      if (board === "huimeng" || board === "chat") {
        throw new Error(`${MEM_BOARDS.find((b) => b.key === board)?.label ?? board}引擎未就绪（或记忆总开关关闭）`);
      }
      emit({ kind: "notice", level: "info", text: `appended → ${path}` });
      return path;
    },
    async MemoryDocWrite(board: string, path: string, _body: string) {
      if (board === "huimeng" || board === "chat") {
        throw new Error(`${MEM_BOARDS.find((b) => b.key === board)?.label ?? board}引擎未就绪（或记忆总开关关闭）`);
      }
      emit({ kind: "notice", level: "info", text: `saved → ${path}` });
      return path;
    },
    async MemoryRebuild() {
      return { scanned: memMockEntries.length, updated: 0, embedded: memMockEntries.length, removed: 0, engine: true };
    },
    // 回答 👍 / 👎（包 1b）：点踩只排一条尾部提示（提示在引擎侧，mock 里只回执）。
    async MemoryRate(_board: string, _rating: string, _text: string) {
      if (_rating === "down") emit({ kind: "notice", level: "info", text: "answer marked needs improvement → the model re-checks it next turn" });
    },

    // ── AI 反馈库（2026-11-20；2026-11-29 包 1b）：独立库、永不进上下文、不问用户。
    async AIFeedbackList() {
      return fbMockItems.filter((it) => !it.mergedInto);
    },
    async AIFeedbackSuggestions() {
      return fbMockSuggestions();
    },
    async AIFeedbackUpdate(id: string, p: AIFeedbackPatch) {
      const it = fbMockItems.find((x) => x.id === id);
      if (!it) throw new Error(`feedback ${id} 不存在`);
      Object.assign(it, p);
      it.updatedAt = memMockNow;
      return { ...it };
    },
    async AIFeedbackMerge(target: string, ids: string[]) {
      const t = fbMockItems.find((x) => x.id === target);
      if (!t) throw new Error(`feedback ${target} 不存在`);
      for (const id of ids) {
        const it = fbMockItems.find((x) => x.id === id);
        if (!it || it.id === target || it.mergedInto) continue;
        t.occurrences = (t.occurrences ?? 0) + (it.occurrences ?? 0) + 1;
        it.mergedInto = target;
        it.status = "duplicate";
      }
      return { ...t };
    },
    async AIFeedbackDelete(id: string) {
      fbMockItems = fbMockItems.filter((it) => it.id !== id);
      emit({ kind: "notice", level: "info", text: `feedback deleted → ${id}` });
    },
    async AIFeedbackBatch(ids: string[]) {
      const chosen = fbMockItems.filter((it) => ids.includes(it.id) && !it.mergedInto);
      const id = `fb-batch-${memMockNow.slice(0, 10).replace(/-/g, "")}-01`;
      for (const it of chosen) {
        it.batch = id;
        if (it.status === "new") it.status = "triaging";
      }
      return { id, createdAt: memMockNow, count: chosen.length, markdown: fbMockBatchMarkdown(id, chosen) };
    },
    // ── 数据库存档 mock（v4.479）：浏览器开发态无设备存档，空态/no-op。──
    async DatabaseOverview() {
      return { projects: [], totalSessions: 0, totalArchived: 0, totalUploads: 0, totalBytes: 0 };
    },
    async UploadsList(_root: string) {
      return [];
    },
    async DeleteUpload(_path: string) {
      // mock: no-op——浏览器开发态无文件可删。
    },

    // ── 轻语主动式频控配置对（v4.3c play 空间；批 44 NOT_MOCKED 续刀）──────
    // 模块级配置槽 + Go 同款校验（limitPerHour ≥ 1；intervalMin 10–120；时窗
    // -1 或 0–23），部分字段更新缺省保持原值——面板读写往返可走查。
    async WhisperProactiveConfig() {
      return { ...whisperProactiveCfg };
    },
    async WhisperProactiveSetConfig(cfgJSON: string) {
      let raw: {
        enabled?: boolean; limitPerHour?: number; intervalMin?: number;
        quietStartHour?: number; quietEndHour?: number;
      };
      try {
        raw = JSON.parse(cfgJSON) as typeof raw;
      } catch (e) {
        throw new Error(`解析主动关心配置失败: ${e instanceof Error ? e.message : String(e)}`);
      }
      if (raw.limitPerHour !== undefined) {
        if (raw.limitPerHour < 1) throw new Error("limitPerHour 必须 ≥ 1（关闭请用 enabled=false）");
        whisperProactiveCfg.limitPerHour = raw.limitPerHour;
      }
      if (raw.intervalMin !== undefined) {
        if (raw.intervalMin < 10 || raw.intervalMin > 120) throw new Error("intervalMin 必须在 10–120 分钟");
        whisperProactiveCfg.intervalMin = raw.intervalMin;
      }
      for (const v of [raw.quietStartHour, raw.quietEndHour]) {
        if (v !== undefined && (v < -1 || v > 23)) throw new Error("时窗小时必须为 -1（未启用）或 0–23");
      }
      if (raw.quietStartHour !== undefined) whisperProactiveCfg.quietStartHour = raw.quietStartHour;
      if (raw.quietEndHour !== undefined) whisperProactiveCfg.quietEndHour = raw.quietEndHour;
      if (raw.enabled !== undefined) whisperProactiveCfg.enabled = raw.enabled;
    },
    async WhisperProactiveNow(_personalityID: string) {
      // 立即评估（批 46 NOT_MOCKED 收尾刀）：mock 无轻语会话状态机，恒门控
      // 未过（Go 合法返回 {shouldSend:false}，非错误）。
      return { shouldSend: false };
    },
  };
}
