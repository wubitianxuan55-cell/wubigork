// 临时脚本（阶段 1 机械扫描）：办公(gaea)↔文学(wenxue) 前端双树配对差异普查。
// 用法：node twin-diff.mjs <仓根>
// 对 wenxue 树每个源文件：找同路径的 gaea 树文件；没有就按「行集合相似度」在 gaea 树与
// 顶层目录里找最像的文件。相似度 = 规范化行多重集的 Jaccard。
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const all = execFileSync("git", ["ls-files", "-z", "frontend/src"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  .split("\0").filter((f) => /\.(ts|tsx|css)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f) && !f.includes("/vendor/") && !f.includes("/mock/") && !/\.d\.ts$/.test(f));
const read = (f) => readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n");
const norm = (t) => t.split("\n").map((l) => l.trim()).filter((l) => l.length >= 8 && !/^[{}()[\];,]*$/.test(l) && !/^(\/\/|\/\*|\*|\/\/)/.test(l));

const sig = new Map(); // file -> { lines: n, set: Map(hash->count), keys: Set }
const bag = new Map(); // line -> [files]
for (const f of all) {
  const t = read(f);
  const ls = norm(t);
  const set = new Map();
  for (const l of ls) set.set(l, (set.get(l) || 0) + 1);
  sig.set(f, { n: t.split("\n").length, set });
  for (const l of set.keys()) {
    if (!bag.has(l)) bag.set(l, []);
    bag.get(l).push(f);
  }
}
const jac = (a, b) => {
  let inter = 0;
  let uni = 0;
  for (const [k, v] of a) uni += v, b.has(k) && (inter += Math.min(v, b.get(k)));
  for (const [k, v] of b) if (!a.has(k)) uni += v;
  return uni ? inter / uni : 0;
};
const best = (f) => {
  // 用倒排索引找候选（共享行最多的前 12 个），再精确算
  const cnt = new Map();
  for (const k of sig.get(f).set.keys()) for (const g of bag.get(k) || []) if (g !== f) cnt.set(g, (cnt.get(g) || 0) + 1);
  const cands = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([g]) => g);
  let out = null;
  for (const g of cands) {
    const j = jac(sig.get(f).set, sig.get(g).set);
    if (!out || j > out.j) out = { g, j };
  }
  return out;
};

const wenxue = all.filter((f) => f.startsWith("frontend/src/wenxue/"));
const gaea = all.filter((f) => f.startsWith("frontend/src/gaea/"));
const rows = [];
for (const w of wenxue) {
  const rel = w.replace("frontend/src/wenxue/", "");
  const same = `frontend/src/gaea/${rel}`;
  let twin = null;
  let how = "";
  if (sig.has(same)) { twin = same; how = "同路径"; }
  else {
    const b = best(w);
    if (b && b.j >= 0.3) { twin = b.g; how = "内容匹配"; }
  }
  const j = twin ? jac(sig.get(w).set, sig.get(twin).set) : 0;
  rows.push({ w, n: sig.get(w).n, twin, how, j, tn: twin ? sig.get(twin).n : 0 });
}
const pct = (x) => (x * 100).toFixed(0).padStart(3) + "%";
const bucket = (r) => (!r.twin ? "wenxue 独有" : r.j >= 0.98 ? "逐行相同" : r.j >= 0.8 ? "轻微漂移" : r.j >= 0.5 ? "明显漂移" : "大幅分叉");
const sum = new Map();
for (const r of rows) {
  const b = bucket(r);
  const s = sum.get(b) || { files: 0, lines: 0 };
  s.files++; s.lines += r.n; sum.set(b, s);
}
const total = rows.reduce((a, r) => a + r.n, 0);
console.log(`wenxue 树源文件 ${wenxue.length} 个 ${total} 行；gaea 树源文件 ${gaea.length} 个 ${gaee(gaea)} 行`);
function gaee(list) { return list.reduce((a, f) => a + sig.get(f).n, 0); }
for (const b of ["逐行相同", "轻微漂移", "明显漂移", "大幅分叉", "wenxue 独有"]) console.log(`${b}\t${sum.get(b)?.files || 0} 文件\t${sum.get(b)?.lines || 0} 行`);
console.log("\n## 明细（按相似度升序；漂移=需对账）");
for (const r of rows.sort((a, b) => a.j - b.j)) {
  console.log(`${pct(r.j)}\t${bucket(r)}\t${r.w.replace("frontend/src/wenxue/", "")}\t${r.n} 行\t${r.twin ? r.twin.replace("frontend/src/", "") + " " + r.tn + " 行 " + r.how : "-"}`);
}
// gaea 侧没有 wenxue 孪生的（办公独有，只计数）
const wenxueRels = new Set(wenxue.map((f) => f.replace("frontend/src/wenxue/", "")));
const onlyG = gaea.filter((f) => !wenxueRels.has(f.replace("frontend/src/gaea/", "")));
console.log(`\ngaea 树无同路径 wenxue 文件的：${onlyG.length} 个 ${onlyG.reduce((a, f) => a + sig.get(f).n, 0)} 行`);
