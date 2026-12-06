// 临时脚本（阶段 1 机械扫描）：行数底数。
// 用法：node loc-scan.mjs <仓根>
// 输出：Go 按包的非测试/测试行数、≥900 行的 Go 文件；前端按目录的行数、≥800 行的文件。
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  .split("\0").filter(Boolean);

const skip = (f) =>
  f.startsWith("plugins/") || f.includes("node_modules/") || f.includes("/vendor/") || f.startsWith("vendor/") ||
  /^releases\//.test(f) || f.startsWith("dsh-wubi/") || /\.worktrees\//.test(f);

const lines = (f) => {
  let t;
  try { t = readFileSync(join(root, f), "utf8"); } catch { return 0; }
  if (!t.length) return 0;
  let n = t.split("\n").length;
  if (t.endsWith("\n")) n -= 1;
  return n;
};

const goPkgs = new Map(); // pkg -> {nt, t, files, testFiles}
const goBig = [];
const feDirs = new Map(); // dir -> {src, test, css}
const feBig = [];
const totals = { goNt: 0, goT: 0, feSrc: 0, feTest: 0, feCss: 0, files: { goNt: 0, goT: 0, feSrc: 0, feTest: 0 } };
const extTotals = new Map();

for (const f of files) {
  if (skip(f)) continue;
  const ext = f.slice(f.lastIndexOf(".") + 1);
  if (!/^(go|ts|tsx|js|jsx|mjs|css|scss|md|json|yaml|yml|toml|ps1|py|sql)$/.test(ext)) continue;
  const n = lines(f);
  const e = extTotals.get(ext) || { files: 0, lines: 0 };
  e.files++; e.lines += n; extTotals.set(ext, e);
  if (ext === "go") {
    const isTest = f.endsWith("_test.go");
    const pkg = f.slice(0, f.lastIndexOf("/"));
    const p = goPkgs.get(pkg) || { nt: 0, t: 0, files: 0, testFiles: 0 };
    if (isTest) { p.t += n; p.testFiles++; totals.goT += n; totals.files.goT++; }
    else { p.nt += n; p.files++; totals.goNt += n; totals.files.goNt++; if (n >= 900) goBig.push([n, f]); }
    goPkgs.set(pkg, p);
  } else if (f.startsWith("frontend/src/") && /^(ts|tsx)$/.test(ext)) {
    const isTest = /\.test\.(ts|tsx)$/.test(f) || /\/__tests__\//.test(f) || /\.d\.ts$/.test(f);
    const dir = f.slice(0, f.lastIndexOf("/"));
    const d = feDirs.get(dir) || { src: 0, test: 0, css: 0 };
    if (isTest) { d.test += n; totals.feTest += n; totals.files.feTest++; }
    else { d.src += n; totals.feSrc += n; totals.files.feSrc++; if (n >= 800) feBig.push([n, f]); }
    feDirs.set(dir, d);
  } else if (f.startsWith("frontend/src/") && ext === "css") {
    const dir = f.slice(0, f.lastIndexOf("/"));
    const d = feDirs.get(dir) || { src: 0, test: 0, css: 0 };
    d.css += n; totals.feCss += n;
    if (n >= 800) feBig.push([n, f]);
    feDirs.set(dir, d);
  }
}

const out = [];
out.push("## 按扩展名（入库文件，排除 plugins/ node_modules vendor releases dsh-wubi）");
for (const [ext, e] of [...extTotals].sort((a, b) => b[1].lines - a[1].lines)) out.push(`${ext}\t${e.files} 文件\t${e.lines} 行`);
out.push("");
out.push(`## 合计：Go 非测试 ${totals.goNt} 行/${totals.files.goNt} 文件；Go 测试 ${totals.goT} 行/${totals.files.goT} 文件；前端源 ${totals.feSrc} 行/${totals.files.feSrc} 文件；前端测试 ${totals.feTest} 行；CSS ${totals.feCss} 行`);
out.push("");
out.push("## Go 按包（非测试 ≥1500 行）");
out.push("包\t非测试行\t文件数\t测试行\t测试文件数");
for (const [pkg, p] of [...goPkgs].sort((a, b) => b[1].nt - a[1].nt)) {
  if (p.nt >= 1500) out.push(`${pkg}\t${p.nt}\t${p.files}\t${p.t}\t${p.testFiles}`);
}
out.push("");
out.push(`## Go 包总数 ${goPkgs.size}；其中非测试 <300 行的包 ${[...goPkgs.values()].filter((p) => p.nt < 300).length} 个`);
out.push("");
out.push(`## Go ≥900 行的非测试文件（${goBig.length} 个）`);
for (const [n, f] of goBig.sort((a, b) => b[0] - a[0])) out.push(`${n}\t${f}`);
out.push("");
out.push("## 前端按二级目录（源 ≥3000 行）");
out.push("目录\t源行\t测试行\tCSS 行");
const agg = new Map();
for (const [dir, d] of feDirs) {
  const parts = dir.split("/"); // frontend/src/<tree>/<sub>...
  const key = parts.length >= 4 ? parts.slice(0, 4).join("/") : parts.slice(0, 3).join("/");
  const a = agg.get(key) || { src: 0, test: 0, css: 0 };
  a.src += d.src; a.test += d.test; a.css += d.css; agg.set(key, a);
}
for (const [dir, d] of [...agg].sort((a, b) => b[1].src - a[1].src)) {
  if (d.src >= 3000) out.push(`${dir}\t${d.src}\t${d.test}\t${d.css}`);
}
out.push("");
out.push(`## 前端 ≥800 行的源文件与样式表（${feBig.length} 个）`);
for (const [n, f] of feBig.sort((a, b) => b[0] - a[0])) out.push(`${n}\t${f}`);
console.log(out.join("\n"));
