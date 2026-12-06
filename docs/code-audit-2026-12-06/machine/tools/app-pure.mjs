// 临时脚本（阶段 1 机械扫描）：
//  1) internal/app 各文件里「包级函数（无接收者）」占多少行——纯逻辑下沉候选；
//  2) 大文件的改动热度（近 60 天被多少个提交碰过）——冷区=适合先拆。
// 用法：node app-pure.mjs <仓根> <gofuncs.json> <天数>
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = process.argv[2];
const days = process.argv[3];
const fns = JSON.parse(readFileSync(process.argv[4] ? process.argv[4] : "", "utf8"));

// 1) app 包级函数
const app = fns.filter((x) => x.pkg === "internal/app");
const byFile = new Map();
for (const x of app) {
  const r = byFile.get(x.file) || { pure: 0, pureN: 0, meth: 0, methN: 0, fns: [] };
  if (!x.recv) { r.pure += x.nlines; r.pureN++; if (x.nlines >= 25) r.fns.push(`${x.name}(${x.nlines})`); }
  else { r.meth += x.nlines; r.methN++; }
  byFile.set(x.file, r);
}
const totPure = [...byFile.values()].reduce((a, r) => a + r.pure, 0);
const totMeth = [...byFile.values()].reduce((a, r) => a + r.meth, 0);
console.log(`internal/app 函数体行：包级函数 ${totPure} 行，方法 ${totMeth} 行`);
const heavy = [...byFile].filter(([, r]) => r.pure >= 150).sort((a, b) => b[1].pure - a[1].pure);
console.log(`包级函数 ≥150 行的文件 ${heavy.length} 个，合计 ${heavy.reduce((a, [, r]) => a + r.pure, 0)} 行`);
for (const [f, r] of heavy) console.log(`${r.pure}\t(${r.pureN} 个包级函数 / ${r.methN} 个方法 ${r.meth} 行)\t${f}\t${r.fns.slice(0, 6).join(" ")}`);

// 2) 改动热度
const churn = new Map();
try {
  const out = execFileSync("git", ["log", `--since=${days}.days ago`, "--name-only", "--pretty=format:@@", "--", "internal", "frontend/src", "scripts"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  for (const l of out.split("\n")) {
    const f = l.trim();
    if (!f || f === "@@") continue;
    churn.set(f, (churn.get(f) || 0) + 1);
  }
} catch (e) {
  console.log("git log 失败", e.message);
}
console.log(`\n## 改动热度（近 ${days} 天；列出 ≥900 行的 Go 文件与 ≥1000 行的前端文件）`);
const loc = new Map();
for (const x of fns) loc.set(x.file, (loc.get(x.file) || 0) + x.nlines);
const big = fns.filter((x) => x.NLines > 0 && false);
const files = execFileSync("git", ["ls-files", "-z", "internal", "frontend/src", "scripts"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).split("\0").filter(Boolean)
  .filter((f) => (f.endsWith(".go") && !f.endsWith("_test.go")) || /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f));
const size = (f) => readFileSync(`${root}/${f}`, "utf8").split("\n").length;
const rows = [];
for (const f of files) {
  const n = size(f);
  if ((f.endsWith(".go") && n >= 900) || (!f.endsWith(".go") && n >= 1000)) rows.push({ f, n, c: churn.get(f) || 0 });
}
rows.sort((a, b) => a.c - b.c || b.n - a.n);
for (const r of rows) console.log(`${r.c}\t${r.n}\t${r.f}`);
const hot = [...churn].sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log(`\n## 近 ${days} 天改动最多的 25 个文件`);
for (const [f, c] of hot) console.log(`${c}\t${f}`);
