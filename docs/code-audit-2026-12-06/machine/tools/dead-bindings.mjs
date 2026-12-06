// 临时脚本（阶段 1 机械扫描）：绑定面死绑定普查。
// 用法：node dead-bindings.mjs <仓根>
// 对 bindingNames.ts 里每个 Go 绑定名，统计前端源码（不含登记表/类型声明/mock）里的引用：
//   prodFiles = 生产代码里有引用的文件数（剔除注释后）
//   commentOnly = 只在注释里出现
//   aliasFiles = 经 mappings.ts 别名被引用的文件数（别名只在同一棵树内计数）
//   testFiles  = 测试文件里出现的文件数
// 分类：live / comment-only / dead（生产源码零引用）。dead 与 comment-only 都要人工复核后才算数。
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const files = execFileSync("git", ["ls-files", "-z", "frontend/src"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  .split("\0").filter((f) => /\.(ts|tsx)$/.test(f));

const registry = (f) =>
  /(^|\/)(bindingNames|legacyBindings|bindingSignatures|spaceBindings)\.ts$/.test(f) || f.endsWith("lib/bridge/mappings.ts") ||
  f.endsWith("lib/bridge/drift.ts") || f.endsWith("types/wails.d.ts") || f.includes("/mock/") ||
  /\/lib\/bridge\/(appBindings|core|office|memory|cost|model|voice|chat|image,charlib|cad|wenxue|http|pantheon|proposal)\.ts$/.test(f) ||
  /\/lib\/bridge\/(core|office|memory|cost|model|voice|chat|image|charlib|cad|wenxue|http|pantheon|proposal)\.ts$/.test(f);
const isTest = (f) => /\.test\.(ts|tsx)$/.test(f) || /\/__tests__\//.test(f) || /\.d\.ts$/.test(f);

const read = (f) => readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n");
// 去注释的近似：块注释全去；行注释只在行首（可带缩进）或紧跟 ; { } 之后时去。
const strip = (t) =>
  t.replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").map((l) => l.replace(/(^|\s)(\/\/.*$)/, " ").replace(/^(\s*[;{}]\s+)\/\/.*$/, "$1")).join("\n");

const names = [...read("frontend/src/gaea/lib/bindingNames.ts").matchAll(/^\s*"([^"]+)",?\s*$/gm)].map((m) => m[1]);
const aliasTo = new Map(); // binding -> [{alias, tree}]
for (const [mp, tree] of [["frontend/src/gaea/lib/bridge/mappings.ts", "gaea"], ["frontend/src/wenxue/lib/bridge/mappings.ts", "wenxue"]]) {
  for (const m of read(mp).matchAll(/^\s*([A-Za-z0-9_]+)\s*:\s*"([A-Za-z0-9_]+)"/gm)) {
    const list = aliasTo.get(m[2]) || [];
    list.push({ alias: m[1], tree });
    aliasTo.set(m[2], list);
  }
}

const prod = [];
const test = [];
for (const f of files) {
  if (registry(f)) continue;
  const t = read(f);
  const rec = { f: f.replace("frontend/src/", ""), raw: t, s: strip(t), wenxue: f.includes("/wenxue/") };
  (isTest(f) ? test : prod).push(rec);
}

const esc = (s) => s.replace(/\$/g, "\\$");
const wordRe = (name) => new RegExp(`(^|[^A-Za-z0-9_$.])(?<!\\.)${esc(name)}([^A-Za-z0-9_$]|$)`);
const anyWordRe = (name) => new RegExp(`(^|[^A-Za-z0-9_$])${esc(name)}([^A-Za-z0-9_$]|$)`);

const rows = [];
for (const name of names) {
  const raw = new RegExp(`(^|[^A-Za-z0-9_$])${esc(name)}([^A-Za-z0-9_$]|$)`);
  const code = new RegExp(`(^|[^A-Za-z0-9_$])${esc(name)}([^A-Za-z0-9_$]|$)`);
  const rawHits = prod.filter((r) => raw.test(r.raw));
  const codeHits = prod.filter((r) => code.test(r.s));
  const aliasHits = [];
  for (const { alias, tree } of aliasTo.get(name) || []) {
    if (alias === name) continue;
    const re = new RegExp(`\\.${esc(alias)}\\b`);
    for (const r of prod) if ((tree === "wenxue") === r.wenxue && re.test(r.s)) aliasHits.push(`${tree}:${r.f}`);
  }
  const testHits = test.filter((r) => raw.test(r.raw));
  rows.push({
    name, rawFiles: rawHits.length, files: codeHits.length, aliasFiles: aliasHits.length, testFiles: testHits.length,
    sample: [...codeHits.map((r) => r.f), ...aliasHits].slice(0, 3).join(" | "),
  });
}

const live = rows.filter((r) => r.files + r.aliasFiles > 0);
const commentOnly = rows.filter((r) => r.files + r.aliasFiles === 0 && r.rawFiles > 0);
const dead = rows.filter((r) => r.files + r.aliasFiles === 0 && r.rawFiles === 0);

console.log(`绑定名 ${names.length} 个；生产源文件 ${prod.length}，测试文件 ${test.length}；别名映射条目 ${[...aliasTo.values()].reduce((a, b) => a + b.length, 0)}`);
console.log(`有代码引用 ${live.length}；只在注释里 ${commentOnly.length}；生产源码零引用 ${dead.length}（其中测试里有提及 ${dead.filter((r) => r.testFiles > 0).length}）`);
const one = live.filter((r) => r.files + r.aliasFiles === 1);
console.log(`有代码引用里：经别名引用 ${live.filter((r) => r.files === 0).length}；合计只有 1 个文件引用 ${one.length}`);
console.log("\n## 零引用（dead）");
for (const r of dead) console.log(`${r.name}\t测试文件 ${r.testFiles}`);
console.log("\n## 只在注释里（comment-only）");
for (const r of commentOnly) console.log(`${r.name}\t测试文件 ${r.testFiles}`);
console.log("\n## 只有 1 个生产文件引用（逐名待看）");
for (const r of one) console.log(`${r.name}\t${r.sample}`);

if (process.argv[3]) {
  for (const n of process.argv[3].split(",")) {
    const r = rows.find((x) => x.name === n);
    console.log(`DEBUG ${n}: ${r ? JSON.stringify(r) : "不在名单"}; 别名=${JSON.stringify(aliasTo.get(n) || [])}`);
  }
}
