// 临时脚本（阶段 1 机械扫描）：Go 包依赖图——每个内部包的非测试/仅测试使用方数量。
// 用法：go list -f '{{.ImportPath}}|{{join .Imports " "}}' ./... > pkgs.txt
//       go list -test -f '{{.ImportPath}}|{{join .Imports " "}}' ./... > pkgs-test.txt
//       node go-deppkgs.mjs <pkgs.txt> <pkgs-test.txt>
import { readFileSync } from "node:fs";
const mod = "github.com/gaea/gaea/";
const parse = (f) => readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).map((l) => {
  const i = l.indexOf("|");
  return { id: l.slice(0, i), deps: l.slice(i + 1).split(" ").filter(Boolean) };
});
const prod = parse(process.argv[2]).filter((p) => !/\.test$|\.test\b|\[.*\.test\]/.test(p.id));
const test = parse(process.argv[3]).filter((p) => /\.test\b|\[.*\.test\]/.test(p.id) && !/\.test$/.test(p.id) || /\.test$/.test(p.id));
const users = new Map(); // pkg -> {prod:Set,test:Set}
const add = (list, kind) => {
  for (const p of list) {
    const src = p.id.replace(/\s*\[.*\]$/, "").replace(/\.test$/, "");
    for (const d of p.deps) {
      if (!d.startsWith(mod) || d === src) continue;
      if (!users.has(d)) users.set(d, { prod: new Set(), test: new Set() });
      users.get(d)[kind].add(src);
    }
  }
};
add(prod, "prod");
add(test, "test");
const all = new Set([...prod.map((p) => p.id), ...users.keys()]);
const rows = [...all].filter((id) => id.startsWith(mod) && !id.includes("node_modules")).map((id) => {
  const u = users.get(id) || { prod: new Set(), test: new Set() };
  return { id: id.replace(mod, ""), p: u.prod.size, t: u.test.size, prod: [...u.prod].map((x) => x.replace(mod, "")) };
});
const fmt = (r) => `${r.id}\t生产使用方 ${r.p}\t仅测试使用方 ${r.t}\t${r.prod.slice(0, 4).join(" ")}`;
console.log(`内部包 ${rows.length} 个`);
const dead = rows.filter((r) => r.p === 0 && r.t === 0);
const testOnly = rows.filter((r) => r.p === 0 && r.t > 0);
console.log(`\n## 没有任何使用方（${dead.length}）`);
for (const r of dead) console.log(fmt(r));
console.log(`\n## 只有测试在用（${testOnly.length}）`);
for (const r of testOnly) console.log(fmt(r));
const one = rows.filter((r) => r.p === 1 && r.t >= 0 && !r.id.startsWith("internal/app") && !/^internal\/app\b/.test(r.prod[0] || ""));
console.log(`\n## 只有一个生产使用方、且不是 app 包（${one.length}）`);
for (const r of one) console.log(fmt(r));
const fan = prod.map((p) => ({ id: p.id.replace(mod, ""), n: p.deps.filter((d) => d.startsWith(mod)).length })).sort((a, b) => b.n - a.n).slice(0, 8);
console.log(`\n## 扇出最大的包`);
for (const f of fan) console.log(`${f.n}\t${f.id}`);
