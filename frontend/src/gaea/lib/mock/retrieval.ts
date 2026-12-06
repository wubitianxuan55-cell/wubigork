// mock/retrieval.ts — 检索/索引/测评域（T6-10.1 拆分自 lib/mock.ts）。
// 从 office.ts 独立拆分（原 office 域超过 400 行预算）；方法体除
// RetrievalEvalRun 契约对齐（T6-10.4）外零改动。
import type { AppBindings } from "../bridge";
import type {
  FileSemanticHit,
  IntentResultView,
  RetrievalEvalReport,
  SemanticHitView,
  WorkspaceSearchHit,
} from "../types";
import type { MakeMockState } from "./state";

type RetrievalMethods = Pick<AppBindings, "UnifiedSearch" | "RouteIntent" | "RetrievalEvalRun">;

// ── 检索质量测评（T6-10.4 契约对齐 Go GaeaRetrievalEvalRun）─────────────
// 查询集与字段形状与 internal/app/gaea_retrieval_eval.go + docs/retrieval-eval-set.md
// 一致：total=查询集条数（12）、threshold=0.8（Go retrievalEvalThreshold）、
// expected/topHits 为 "kind:name"、recall 按 Go evalHitMatched 同规则计算
// （同 kind 且 name 精确相等或互为子串）、recallAt10=各条 recall 均值、
// passed=recallAt10>=threshold。topHits 为演示命中，非真实测评结果。
const RETRIEVAL_EVAL_THRESHOLD = 0.8; // Go retrievalEvalThreshold

interface EvalRow {
  query: string;
  expected: string[];
  topHits: string[];
}

// docs/retrieval-eval-set.md 的 12 条真实查询（kind:name 化）。
const RETRIEVAL_EVAL_SET: EvalRow[] = [
  { query: "打桩设备 台班价", expected: ["cost:HP300 高频液压振动锤", "cost:桩机台班费"], topHits: ["cost:HP300 高频液压振动锤", "cost:桩机台班费", "office:桩基检测规范要点"] },
  { query: "P.O 42.5 水泥 价格", expected: ["cost:P.O 42.5 水泥", "file:docs/材料价格信息价.md"], topHits: ["cost:P.O 42.5 水泥", "file:docs/材料价格信息价.md", "file:docs/成本测算.xlsx"] },
  { query: "振动锤选型要点", expected: ["office:振动锤选型要点", "office:桩基施工-振动锤选型"], topHits: ["office:振动锤选型要点", "file:docs/桩基施工方案.md", "office:桩基检测规范要点"] },
  { query: "投标文件格式要求", expected: ["office:投标文件格式要求", "file:docs/投标文件模板.md"], topHits: ["office:投标文件格式要求", "file:docs/投标文件模板.md", "office:项目-投标文件"] },
  { query: "挖掘机 220 台班 租赁价", expected: ["cost:挖掘机 220 台班"], topHits: ["cost:挖掘机 220 台班", "cost:桩机台班费"] },
  { query: "三轴搅拌桩 水泥掺量 20%", expected: ["office:三轴水泥搅拌桩工艺要点", "cost:桩机台班费"], topHits: ["office:三轴水泥搅拌桩工艺要点", "cost:桩机台班费", "office:抗浮设计要点"] },
  { query: "地下室抗浮水位 设计要求", expected: ["office:项目-地下室抗浮水位", "office:抗浮设计要点"], topHits: ["office:抗浮设计要点", "file:docs/基坑设计说明.md"] },
  { query: "桩基检测 低应变 规范", expected: ["office:桩基检测规范要点"], topHits: ["office:桩基检测规范要点", "office:桩基施工要点"] },
  { query: "螺纹钢 HRB400 价格", expected: ["cost:螺纹钢 HRB400"], topHits: ["cost:螺纹钢 HRB400", "cost:螺纹钢 HRB400E", "file:docs/材料价格信息价.md"] },
  { query: "C30 泵送混凝土 单价", expected: ["cost:泵送商品混凝土 C30"], topHits: ["cost:泵送商品混凝土 C30", "cost:商品混凝土 C30（泵送）", "file:docs/材料价格信息价.md"] },
  { query: "清单计价 综合单价 组成", expected: ["office:综合单价组成"], topHits: ["office:综合单价组成", "office:清单计价规范要点"] },
  { query: "土方开挖 放坡 安全要求", expected: ["office:土方开挖放坡要求", "office:项目-土方开挖方案"], topHits: ["office:土方开挖放坡要求", "office:项目-土方开挖方案", "file:docs/基坑支护方案.md"] },
];

// evalHitMatched / evalRecall：与 Go evalHitMatched / evalRecall 同规则。
function evalHitMatched(expectedKind: string, expectedName: string, hitKind: string, hitName: string): boolean {
  if (expectedKind !== hitKind) return false;
  if (expectedName === "" || hitName === "") return expectedName === hitName;
  return expectedName === hitName || hitName.includes(expectedName) || expectedName.includes(hitName);
}

function evalRecall(expected: string[], topHits: string[]): number {
  if (expected.length === 0) return 0;
  let matched = 0;
  for (const exp of expected) {
    const ei = exp.indexOf(":");
    if (ei <= 0 || ei === exp.length - 1) continue;
    const ek = exp.slice(0, ei);
    const en = exp.slice(ei + 1);
    for (const hit of topHits) {
      const hi = hit.indexOf(":");
      if (hi <= 0 || hi === hit.length - 1) continue;
      if (evalHitMatched(ek, en, hit.slice(0, hi), hit.slice(hi + 1))) {
        matched++;
        break;
      }
    }
  }
  return matched / expected.length;
}

// mock 的关键词 / 语义 / 文件语义三路样例，只给 UnifiedSearch 聚合用。Go 侧对应的
// 绑定壳 GaeaWorkspaceSearch / GaeaSemanticSearch / GaeaFileSemanticSearch 前端零
// 调用，2026-12-06 审计 AP4-08 删除；mock 不再暴露同名方法，样例数据原样保留。
async function mockSemanticSearch(query: string): Promise<SemanticHitView[]> {
  if (!query.trim()) return [];
  return [
    {
      kind: "cost", name: "hp300", score: 0.86,
      text: "HP300 高频液压振动锤（300kW） 单位台班 单价3200元 分类机械 来源市场询价",
    },
    {
      kind: "office", name: "桩基-施工要点", score: 0.71,
      text: "桩基施工要点 工程案例 振动锤选型需匹配地质条件…",
    },
  ];
}

async function mockFileSemanticSearch(query: string): Promise<FileSemanticHit[]> {
  if (!query.trim()) return [];
  return [
    {
      path: "docs/桩基施工方案.md", score: 0.82,
      snippet: "振动锤选型需匹配地质条件，HP300 高频液压振动锤…",
    },
    {
      path: "docs/成本测算.xlsx", score: 0.63,
      snippet: "机械台班单价明细：挖掘机、振动锤…",
    },
  ];
}

async function mockWorkspaceSearch(query: string, limit = 20): Promise<WorkspaceSearchHit[]> {
  const q = query.toLowerCase();
  const corpus = [
    { path: "docs/成本测算.xlsx", name: "成本测算.xlsx", size: 120, body: "成本测算总金额 100 万元，材料费 60 万、人工费 40 万。" },
    { path: "docs/方案.docx", name: "方案.docx", size: 80, body: "市政道路改造方案：背景、目标、实施计划与预算。" },
    { path: "docs/说明.md", name: "说明.md", size: 40, body: "这是固定的项目说明，包含本周进展与下周计划。" },
    { path: "README.md", name: "README.md", size: 18, body: "gaea 办公助手使用说明。" },
  ];
  const now = Date.now();
  return corpus
    .filter((f) => f.name.toLowerCase().includes(q) || f.body.toLowerCase().includes(q))
    .slice(0, limit)
    .map((f, i) => ({
      path: f.path,
      name: f.name,
      size: f.size,
      modTime: now - i * 1000,
      score: 0.9 - i * 0.1,
      snippet: f.body.length > 40 ? `…${f.body.slice(0, 40)}…` : f.body,
    }));
}


export function buildRetrieval(_s: MakeMockState): RetrievalMethods {
  return {
    // ── 跨库统一检索（mock：关键词 + 语义 + 三脑 + 文件语义各 1-2 条，
    // 与后端 GaeaUnifiedSearch 四组视图一致；S1.2-B 起带 scope 参数：
    // ""=全部/旧行为，"work"/"play"=只搜对应空间）──
    // 过滤规则对齐设计 docs/gaea-memory-isolation-design.md 检索面地图：
    //   · brain：brain.left/main 属 work，brain.right（轻语）属 play；
    //     work scope 滤 right，play scope 只留 right。
    //   · semantic：只对最终 hits 过滤（严禁动索引源）——演示数据里
    //     cost/knowledge/office 为 work 域，play scope 返回 play 分区命中。
    //   · keyword/files：工作区单根目录=共享面，不过滤。
    async UnifiedSearch(query: string, topN = 10, scope = "") {
      if (!query.trim()) return { keyword: [], semantic: [], memory: [], files: [] };
      const kw = await mockWorkspaceSearch(query, topN);
      const sem = await mockSemanticSearch(query);
      const files = await mockFileSemanticSearch(query);
      // 记忆命中（2026-11-29 记忆体系从零重建：取代原 brain 三脑样例）；条目与
      // mock/memory.ts 里的样例是同一条，中枢点开能对回真实念卡。
      const workMemory = [
        {
          entry: {
            source: "office", id: "取费口径", board: "office", title: "取费口径", summary: "二类工程按 2020 定额",
            dir: "D--新工作-2630合并沧州", level: "workspace", status: "active",
          },
          score: 0.0328, dense: 0.82, denseRank: 1, sparseRank: 1, coverage: 1, rerankScore: 4.2, reranked: true,
        },
      ];
      const playSemantic = [
        {
          kind: "office" as const,
          name: "娱乐偏好-策略模拟",
          score: 0.77,
          text: "乐园分区记忆：偏好策略与模拟经营类游戏，周末常玩。",
        },
      ];
      return {
        keyword: kw.length ? kw.slice(0, 2) : [],
        semantic:
          scope === "play" ? playSemantic : scope === "work" ? (sem.length ? sem.slice(0, 2) : []) : [...(sem.length ? sem.slice(0, 2) : []), ...playSemantic],
        memory: scope === "play" ? [] : workMemory,
        files: files.length ? files.slice(0, 2) : [],
      };
    },
    // ── 统一意图路由（v4.7 S4.6 命令面板接内核）：演示规则与 internal/intent
    // Parse 同方向（导航>生图>状态>提醒；宁漏勿误）；dryRun=true 零副作用，
    // 只回「将发生什么」预览语 + action/target（与 Go intentPreview 同构）。
    async RouteIntent(text: string, dryRun: boolean): Promise<IntentResultView> {
      const q = text.trim();
      const boards: Array<[string, string]> = [
        ["首页", "home"], ["轻语", "chat"], ["文学", "wenxue"], ["绘梦", "imagegen"],
        ["办公", "gaea"], ["造价", "cost"], ["记忆", "memoryhub"], ["模型", "modelcenter"],
        ["角色", "characterlib"], ["设置", "settings"], ["微信", "weixin"],
      ];
      const mk = (action: string, target: string, preview: string, execReply: string): IntentResultView =>
        dryRun ? { reply: preview, handled: true, action, target } : { reply: execReply, handled: true, action, target };
      const hit = boards.find(([alias]) => q.includes(alias));
      if (hit && /打开|进入|切换到|切到|跳到|转到|回到|回|返回|去/.test(q)) {
        const [label, id] = hit;
        return mk("navigate", id, `将打开「${label}」板块`, `好，已打开${label}。`);
      }
      const img = /^(?:请|麻烦|帮我)?(?:给我)?画(?:一张|一幅|一个|张|出)?(.+)$/.exec(q)
        ?? /^(?:请|麻烦|帮我)?(?:给我)?生成(?:一张|一幅|一个)?(?:的)?(?:图片|图像|画|一张图)(?:[，,：:]|一下)?(.*)$/.exec(q);
      if (img?.[1]?.trim()) {
        const desc = img[1].trim();
        return mk("generate_image", desc, `将生成图片：${desc}（默认模型与尺寸，完成后到绘梦查看）`, `好，开始生成：${desc}。完成后到绘梦板块查看。`);
      }
      if (/模型|引擎/.test(q)) {
        return mk("status", "model", "将查询当前模型引擎状态", "当前状态：Herdsman（本地）。");
      }
      if (/(?:读|念|看|识别).{0,2}屏幕|屏幕.{0,2}(?:读|念|看)|屏幕上.{0,4}(?:什么|啥)|读屏/.test(q)) {
        return mk("read_screen", "screen", "将截取屏幕并识别屏幕上的文字（OCR）", "屏幕上的文字如下：（演示）这是 mock 环境的屏幕文字。");
      }
      if (/提醒|叫我/.test(q)) {
        return mk("reminder", "", "将设提醒（时间解析后确认）", "好，已设提醒（演示）。到点我用微信叫你。");
      }
      return { reply: "", handled: false };
    },
    // ── 检索质量测评（契约对齐 Go；topHits 为演示命中）──
    async RetrievalEvalRun(): Promise<RetrievalEvalReport> {
      const perQuery = RETRIEVAL_EVAL_SET.map((row) => ({
        query: row.query,
        expected: row.expected,
        topHits: row.topHits,
        recall: evalRecall(row.expected, row.topHits),
      }));
      const recallAt10 = perQuery.reduce((sum, q) => sum + q.recall, 0) / perQuery.length;
      return {
        total: perQuery.length,
        threshold: RETRIEVAL_EVAL_THRESHOLD,
        recallAt10,
        passed: recallAt10 >= RETRIEVAL_EVAL_THRESHOLD,
        perQuery,
        note: "匹配规则：expected 与 topHits 均为 kind:name；同 kind 且 name 精确相等或互为子串记命中",
      };
    },
  };
}
