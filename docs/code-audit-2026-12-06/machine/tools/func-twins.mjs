// 临时脚本（阶段 1 机械扫描）：Go 函数级孪生/克隆配对（输入 gofuncsig 的 json）。
// 用法：node func-twins.mjs <gofuncsig.json>
// 两种比法：原文行集合（逐字克隆）与形状行集合（标识符/字面量抽象后同型）。
// A 组：文学(wenxue)侧 ↔ 其它侧的孪生；B 组：其余高相似对（通用克隆）。
import { readFileSync } from "node:fs";

const fns = JSON.parse(readFileSync(process.argv[2], "utf8"));
const isWenxue = (x) => /(^|\/)wenxue_[^/]*\.go$/.test(x.f) || /^wenxue/i.test(x.n) || /wenxue|Wenxue/i.test(x.r || "");

function pairs(field, minShared, minJac, dfMax) {
  // 先建全量倒排，再把太常见的行（df > dfMax）剔掉：对判断相似没有信息量，却会让候选集爆掉。
  const df = new Map();
  for (const x of fns) for (const l of new Set(x[field])) df.set(l, (df.get(l) || 0) + 1);
  const common = new Set([...df].filter(([, c]) => c > dfMax).map(([l]) => l));
  const body = fns.map((x) => x[field].filter((l) => !common.has(l)));
  const index = new Map();
  body.forEach((b, i) => {
    for (const l of new Set(b)) {
      if (!index.has(l)) index.set(l, []);
      index.get(l).push(i);
    }
  });
  const shared = (a, b) => {
    const ca = new Map();
    for (const l of a) ca.set(l, (ca.get(l) || 0) + 1);
    let inter = 0;
    let uni = a.length;
    for (const l of b) {
      const c = ca.get(l) || 0;
      if (c > 0) { inter++; ca.set(l, c - 1); } else uni++;
    }
    return { inter, j: uni ? inter / uni : 0 };
  };
  const out = [];
  const seen = new Set();
  body.forEach((xb, i) => {
    const cnt = new Map();
    for (const l of new Set(xb)) for (const k of index.get(l) || []) if (k !== i) cnt.set(k, (cnt.get(k) || 0) + 1);
    const cands = [...cnt].filter(([, c]) => c >= minShared).sort((a, b) => b[1] - a[1]).slice(0, 20);
    for (const [k] of cands) {
      const key = i < k ? `${i}-${k}` : `${k}-${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const r = shared(xb, body[k]);
      if (r.inter >= minShared && r.j >= minJac) out.push({ i, j: k, inter: r.inter, jacc: r.j });
    }
  });
  return out.sort((a, b) => b.inter - a.inter);
}

const nm = (x) => `${x.r ? "(" + x.r + ")." : ""}${x.n}`;
const fmt = (p) => {
  const a = fns[p.i];
  const b = fns[p.j];
  return `${(p.jacc * 100).toFixed(0).padStart(3)}%\t共享 ${String(p.inter).padStart(4)} 行\t${a.f}:${a.l} ${nm(a)} (${a.ln} 行)\t↔\t${b.f}:${b.l} ${nm(b)} (${b.ln} 行)`;
};
const smaller = (ps) => ps.reduce((s, p) => s + Math.min(fns[p.i].ln, fns[p.j].ln), 0);
const report = (title, ps, minInter) => {
  const A = ps.filter((p) => isWenxue(fns[p.i]) !== isWenxue(fns[p.j]));
  const B = ps.filter((p) => isWenxue(fns[p.i]) === isWenxue(fns[p.j]) && p.inter >= minInter);
  console.log(`\n# ${title}：${ps.length} 对；文学↔其它 ${A.length} 对（小侧行数合计 ${smaller(A)}），其它 ${B.length} 对（小侧行数合计 ${smaller(B)}）`);
  console.log(`## A 组：文学侧 ↔ 其它侧孪生`);
  for (const p of A) console.log(fmt(p));
  console.log(`## B 组：其余克隆对`);
  for (const p of B) console.log(fmt(p));
};

report("原文行集合（逐字克隆；共享 ≥15 行、Jaccard ≥0.5）", pairs("b", 15, 0.5, 80), 15);
report("形状行集合（标识符与字面量抽象后同型；共享 ≥8 行、Jaccard ≥0.55）", pairs("c", 8, 0.55, 300), 20);
