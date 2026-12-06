// 临时脚本（阶段 1 机械扫描）：CSS 类选择器的源码引用普查。
// 用法：node css-dead.mjs <仓根>
// 取 frontend/src 下第一方 CSS（不含 vendor）里出现的类名，逐个到 TS/TSX 源码（不含测试）里
// 找引用。找不到字面量、但源码里有同前缀的模板拼接（`tone-${x}`）的，归「疑动态」。
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const files = execFileSync("git", ["ls-files", "-z", "frontend/src"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  .split("\0").filter(Boolean);
const read = (f) => readFileSync(join(root, f), "utf8");
const cssFiles = files.filter((f) => f.endsWith(".css") && !f.includes("/vendor/") && !f.includes("/node_modules/"));
const srcFiles = files.filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f) && !/\.d\.ts$/.test(f) && !f.includes("/vendor/"));

const stripCssComment = (t) => t.replace(/\/\*[\s\S]*?\*\//g, " ");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

// 源码侧：去掉注释后的全文 + 各源码里出现的「前缀${」集合
let corpus = "";
const dynPrefixes = new Set();
for (const f of srcFiles) {
  let t = read(f).replace(/\/\*[\s\S]*?\*\//g, " ");
  t = t.split("\n").map((l) => l.replace(/(^|\s)(\/\/.*$)/, " ")).join("\n");
  corpus += "\n" + t;
  for (const m of t.matchAll(/([A-Za-z][A-Za-z0-9_-]*-)\$\{/g)) dynPrefixes.add(m[1]);
}

const report = [];
let total = 0;
let deadTotal = 0;
let dynTotal = 0;
const allDead = new Map(); // class -> [css files]
for (const f of cssFiles) {
  const css = stripCssComment(read(f));
  const classes = new Set();
  for (const m of css.matchAll(/\.(-?[_a-zA-Z][-_a-zA-Z0-9]*)/g)) classes.add(m[1]);
  const dead = [];
  const dyn = [];
  for (const c of classes) {
    // 第三方前缀不算第一方类
    if (/^(ant-|hljs|cm-|wails|markdown-|language-|tok-|MathJax|katex|ql-|monaco|react-)/.test(c)) continue;
    total++;
    const re = new RegExp(`(^|[^A-Za-z0-9_-])${esc(c)}(?![A-Za-z0-9_-])`);
    if (re.test(corpus)) continue;
    // 疑动态：存在某前缀 p（按 - 逐段截短）使源码里有 `p${`
    let isDyn = false;
    let idx = c.length;
    while ((idx = c.lastIndexOf("-", idx - 1)) > 0) {
      if (dynPrefixes.has(c.slice(0, idx + 1))) { isDyn = true; break; }
    }
    if (isDyn) { dyn.push(c); dynTotal++; continue; }
    dead.push(c); deadTotal++;
    if (!allDead.has(c)) allDead.set(c, []);
    allDead.get(c).push(f.replace("frontend/src/", ""));
  }
  const lines = read(f).split("\n").length;
  if (lines >= 300 || dead.length >= 20) report.push({ f: f.replace("frontend/src/", ""), lines, n: classes.size, dead: dead.length, dyn: dyn.length, sample: dead.slice(0, 12) });
}
console.log(`第一方 CSS 文件 ${cssFiles.length} 个；类名 ${total} 个：源码有字面量引用 ${total - deadTotal - dynTotal}，疑动态拼接 ${dynTotal}，零引用 ${deadTotal}（${(deadTotal / total * 100).toFixed(1)}%）`);
console.log("\n## 按文件（≥300 行或零引用 ≥20 的）");
for (const r of report.sort((a, b) => b.dead - a.dead)) console.log(`${r.f}\t${r.lines} 行\t类 ${r.n}\t零引用 ${r.dead}\t疑动态 ${r.dyn}\t例: ${r.sample.join(" ")}`);
console.log("\n## 零引用类名全表（类名 ← 所在 CSS 文件）");
for (const [c, fs] of [...allDead].sort()) console.log(`${c}\t${fs.join(" ")}`);
