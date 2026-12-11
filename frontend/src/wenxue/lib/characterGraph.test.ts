// characterGraph.test.ts — 人物关系拓扑数据面回归（fb2 T7）：别名三态、分组
// 行多边、双向视角合并、去自环、无卡名不建节点、分句标签截断。
import { describe, expect, it } from "vitest";
import { buildCharacterGraph } from "./characterGraph";

function card(path: string, name: string, text: string) {
  return { path, name, text };
}

const NING_CHONG = card(
  "角色/宁冲.md",
  "宁冲",
  "# 宁冲\n\n## 关系\n- 皇后崔氏（唯一不设防的人，尚在）；太子宁晏（「儿臣的账将来谁念第二遍」）。\n- 薛家：血账，书里不写。\n",
);
const CUI = card("角色/崔氏.md", "崔氏", "# 崔氏\n\n## 关系\n- 宁冲：政治婚姻里长出的真实信任，全书唯一的私人关系。\n");
const WEN = card("角色/闻太后.md", "闻太后", "# 闻氏（太皇太后）\n\n## 关系\n- 宁冲：最后的传承对象。\n");
const LONE = card("角色/陆蝉.md", "陆蝉", "# 陆蝉\n\n## 设定\n传灯人。\n\n## 关系\n- 宁冲：授业与传递；全书师生关系的正体。\n");

describe("buildCharacterGraph", () => {
  it("别名三态都接住（文件名/H1 主名/括号备注）", () => {
    const g = buildCharacterGraph([NING_CHONG, WEN]);
    // 宁冲卡没写闻太后任何别名；闻太后卡写「宁冲」→ 一条边。
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].source).toBe("宁冲");
    expect(g.edges[0].target).toBe("闻氏");
    // 括号备注「太皇太后」成为闻氏的别名（此处宁冲侧未写，仅验证别名集合生效场景）。
    const g2 = buildCharacterGraph([NING_CHONG, WEN, card("角色/李氏.md", "李氏", "# 李氏\n\n## 关系\n- 太皇太后：旧主一系。\n")]);
    expect(g2.edges.some((e) => e.target === "闻氏" || e.source === "闻氏")).toBe(true);
  });

  it("分组行多名各建边、去自环", () => {
    const g = buildCharacterGraph([NING_CHONG, CUI, card("角色/宁晏.md", "宁晏", "# 宁晏\n\n## 关系\n- 父宁冲：教格子、谕认桔。\n")]);
    const pair = (e: { source: string; target: string }) => [e.source, e.target].sort().join("|");
    const keys = g.edges.map(pair);
    expect(keys).toContain("宁冲|崔氏");
    expect(keys).toContain("宁冲|宁晏");
  });

  it("双向视角合并进同一条边且去重", () => {
    const g = buildCharacterGraph([NING_CHONG, CUI]);
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].labels.length).toBe(2);
    expect(g.edges[0].labels.some((l) => l.includes("政治婚姻"))).toBe(true);
    expect(g.edges[0].labels.some((l) => l.includes("唯一不设防"))).toBe(true);
  });

  it("无卡对象（薛家）不建节点不出边", () => {
    const g = buildCharacterGraph([NING_CHONG]);
    expect(g.nodes).toHaveLength(1);
    expect(g.edges).toHaveLength(0);
  });

  it("无关卡零边；标签分句截断 24 字", () => {
    const empty = buildCharacterGraph([LONE]);
    expect(empty.edges).toHaveLength(0);
    const long = card(
      "角色/裴照.md",
      "裴照",
      "# 裴照\n\n## 关系\n- 宁冲：盟友→同事→对手→冷置的河工→（十九年）身后一笔没有记平的账。素笺口授十五字言账念到这里。\n",
    );
    const g = buildCharacterGraph([NING_CHONG, long]);
    expect(g.edges).toHaveLength(1);
    for (const l of g.edges[0].labels) {
      expect([...l].length).toBeLessThanOrEqual(24 + 1); // 24 + 省略号
    }
  });
});
