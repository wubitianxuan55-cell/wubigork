// 令牌桥契约（2026-12-06 审计 FE4-01）：vendor 运行面不带回退值读取的每个 --dsw-*，
// 适配层令牌桥里都要有声明。vendor 的三张分类色板（折线 PlotBlock / 图表序列
// charts / 头像 basic）直接读 --dsw-static-*，桥里缺声明时内联样式在计算值阶段
// 整条失效。client/artifact/standalone-theme.ts 是独立产物页的自带主题，自己声明自己读的
// 令牌，不在宿主里渲染，豁免。同一份审计在 scripts/sync-dsh-genui.mjs 第 5b 步
// （上游升级时把关）；这里是门禁侧，防的是有人改桥。
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const VENDOR = join(__dirname, "..", "vendor");
const BRIDGE = join(__dirname, "dswTokens.css");
const SELF_THEMED = join("client", "artifact", "standalone-theme.ts");
/** 三张分类色板共用的 8 个静态令牌（PlotBlock.tsx / blocks/charts.tsx / blocks/basic.tsx） */
const PALETTE = [
  "deepseek-400",
  "green-400",
  "amber-400",
  "red-400",
  "blue-450",
  "deepseek-450",
  "neutral-bluish-400",
  "deepseek-300",
];

function listFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(p, base));
    else out.push(relative(base, p));
  }
  return out;
}

const declarationOf = (css: string, token: string): string | undefined =>
  css.match(new RegExp(`${token}\\s*:\\s*([^;]+);`))?.[1]?.trim();

describe("genui 令牌桥覆盖 vendor 读取（FE4-01）", () => {
  it("运行面不带回退值读取的 --dsw-* 令牌，桥里都有声明", () => {
    const declared = new Set<string>();
    const missing = new Map<string, Set<string>>();
    const bridge = readFileSync(BRIDGE, "utf8");
    for (const m of bridge.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) declared.add(m[1]);

    for (const rel of listFiles(VENDOR)) {
      if (!/\.(ts|tsx|css)$/.test(rel)) continue;
      const src = readFileSync(join(VENDOR, rel), "utf8");
      if (rel === SELF_THEMED) continue;
      for (const m of src.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) declared.add(m[1]);
      for (const m of src.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)\s*\)/g)) {
        const token = m[1];
        if (declared.has(token)) continue;
        if (!missing.has(token)) missing.set(token, new Set());
        missing.get(token)!.add(rel);
      }
    }
    expect(
      [...missing].map(([token, files]) => `${token} ← ${[...files].join(", ")}`),
    ).toEqual([]);
  });

  it("分类色板的值与 vendor 内自带主题（同一上游提交的拷贝）一致", () => {
    const theme = readFileSync(join(VENDOR, SELF_THEMED), "utf8");
    const bridge = readFileSync(BRIDGE, "utf8");
    for (const name of PALETTE) {
      const token = `--dsw-static-${name}`;
      expect(declarationOf(bridge, token), token).toBe(declarationOf(theme, token));
    }
  });
});
