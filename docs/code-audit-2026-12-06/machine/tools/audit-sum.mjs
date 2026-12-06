// 汇总各单元审计 JSON：按严重度列出条目（fid / severity / cut / decision / title / file:line / fix 摘要）。
// 用法：node audit-sum.mjs <仓根> [单元ID...]；不带 ID = 全部。
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
const dir = join(root, "docs/code-audit-2026-12-06/units");
const ids = process.argv.slice(3).length ? process.argv.slice(3) : readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
const sev = { P0: 0, P1: 1, P2: 2, P3: 3 };
const cutCount = {};
const decisionCount = {};
let total = 0;
for (const id of ids) {
  const p = join(dir, `${id}.json`);
  if (!existsSync(p)) { console.log(`${id}: 缺`); continue; }
  const j = JSON.parse(readFileSync(p, "utf8"));
  const fs = [...j.findings].sort((a, b) => (sev[a.severity] ?? 9) - (sev[b.severity] ?? 9));
  const c = { P0: 0, P1: 0, P2: 0, P3: 0 };
  for (const f of fs) {
    c[f.severity] = (c[f.severity] || 0) + 1;
    total++;
    cutCount[f.cut] = (cutCount[f.cut] || 0) + 1;
    decisionCount[f.decision] = (decisionCount[f.decision] || 0) + 1;
  }
  console.log(`\n## ${id} · ${j.module} · score ${j.score} · P0 ${c.P0} / P1 ${c.P1} / P2 ${c.P2} / P3 ${c.P3}`);
  const max = process.env.ALL ? 9 : Number(process.env.MAXSEV || 1);
  for (const f of fs) {
    if (sev[f.severity] > max) continue;
    console.log(`- ${f.fid} [${f.severity}/${f.cut}/${f.decision}/${f.effort}] ${f.title}\n    ${f.file}:${f.line}`);
  }
}
console.log(`\n合计 ${total} 条；按刀 ${JSON.stringify(cutCount)}；按拍板 ${JSON.stringify(decisionCount)}`);
