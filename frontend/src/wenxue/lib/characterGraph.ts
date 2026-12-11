// characterGraph.ts — 人物关系拓扑数据面（fb2 T7）：从角色卡「关系」节纯前端
// 解析关系边；不新增 Go 绑定、不落任何文件（角色卡是唯一事实源）。
//
// 别名集 = 文件名 stem + H1 主名 + H1 括号备注段（《孺子帝》实况：闻太后.md ↔
// H1「闻氏（太皇太后）」↔ 关系文写「太皇太后」，三态都接住）。匹配不到卡的
// 关系对象（薛家/已故未立卡）不建虚节点——无 NER 的词表匹配宁可少画不画错。
// 边保留双向视角：宁冲卡写裴照「冷置的河工」，裴照卡写宁冲「盟友→对手」，
// 同一条边两个标签都保留（这正是关系图的价值所在）。

export interface GraphCardInput {
  path: string;
  name: string; // 文件 stem（列表回传名）
  text: string; // 卡全文
}

export interface CharacterGraphNode {
  path: string;
  name: string; // 展示名（H1 优先，回落文件 stem）
  degree: number;
}

export interface CharacterGraphEdge {
  source: string; // 展示名（字典序小的一端，保证双向去重的键稳定）
  target: string;
  labels: string[]; // 双向视角关系句（去重后）
}

export interface CharacterGraph {
  nodes: CharacterGraphNode[];
  edges: CharacterGraphEdge[];
}

const LABEL_MAX = 24;

function sectionBodyOf(text: string, title: string): string {
  const lines = text.split("\n");
  let inSection = false;
  const body: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("## ")) {
      if (inSection) break;
      inSection = t.slice(3).trim() === title;
      continue;
    }
    if (inSection && t) body.push(t);
  }
  return body.join("\n");
}

function h1Of(text: string, fallback: string): { name: string; aliases: string[] } {
  const first = text.split("\n").map((l) => l.trim()).find((l) => l.startsWith("# "));
  const raw = (first ? first.slice(2).trim() : "") || fallback;
  const aliases = new Set<string>([fallback, raw]);
  for (const m of raw.matchAll(/[（(]([^（）()]*)[)）]/g)) {
    for (const piece of m[1].split(/[、,，/·]/)) {
      const p = piece.trim();
      if (p) aliases.add(p);
    }
  }
  // 展示名剥括号备注（图上节点标签干净；备注段已进别名集，仍可被匹配）。
  const bare = raw.replace(/[（(][^（）()]*[)）]/g, "").trim() || fallback;
  return { name: bare, aliases: [...aliases] };
}

// labelAround 取行内包含 alias 命中位置的分句（按 ；。！？切），钳 24 字。
function labelAround(line: string, idx: number): string {
  const clauses = line.split(/[；。！？!?]/);
  let acc = 0;
  for (const clause of clauses) {
    const start = acc;
    acc += clause.length + 1;
    if (idx >= start && idx < acc) {
      const c = clause.trim().replace(/^-[-•*·]?\s*/, "");
      if (!c) return "";
      const runes = [...c];
      return runes.length > LABEL_MAX ? `${runes.slice(0, LABEL_MAX).join("")}…` : c;
    }
  }
  return "";
}

export function buildCharacterGraph(cards: GraphCardInput[]): CharacterGraph {
  interface CardEntry {
    path: string;
    name: string;
    aliases: string[];
    relations: string;
  }
  const entries: CardEntry[] = cards.map((card) => {
    const { name, aliases } = h1Of(card.text, card.name);
    return { path: card.path, name, aliases: [...aliases].filter((a) => a.length > 0), relations: sectionBodyOf(card.text, "关系") };
  });

  const edgeMap = new Map<string, CharacterGraphEdge>();
  const nodeByName = new Map<string, CharacterGraphNode>();
  for (const e of entries) {
    if (!nodeByName.has(e.name)) {
      nodeByName.set(e.name, { path: e.path, name: e.name, degree: 0 });
    }
  }
  for (const e of entries) {
    for (const rawLine of e.relations.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      for (const other of entries) {
        if (other.path === e.path) continue;
        let hit = -1;
        for (const alias of other.aliases) {
          hit = line.indexOf(alias);
          if (hit >= 0) break;
        }
        if (hit < 0) continue;
        const [a, b] = [e.name, other.name].sort();
        const key = `${a}\u0000${b}`;
        let edge = edgeMap.get(key);
        if (!edge) {
          edge = { source: a, target: b, labels: [] };
          edgeMap.set(key, edge);
        }
        const label = labelAround(line, hit);
        if (label && !edge.labels.includes(label)) edge.labels.push(label);
      }
    }
  }
  const edges = [...edgeMap.values()];
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
    degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
  }
  const nodes = [...nodeByName.values()]
    .map((n) => ({ ...n, degree: degree.get(n.name) ?? 0 }))
    .sort((x, y) => (y.degree - x.degree) || x.name.localeCompare(y.name));
  return { nodes, edges };
}
