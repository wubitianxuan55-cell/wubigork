// 临时脚本（阶段 1 机械扫描）：Go 测试里 t.Skip 的理由分类。
// 用法：node tskip.mjs <仓根>
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = process.argv[2];
const files = execFileSync("git", ["ls-files", "-z", "*.go"], { cwd: root, encoding: "utf8", maxBuffer: 128 * 1024 * 1024 })
  .split("\0").filter((f) => f.endsWith("_test.go") && !f.startsWith("plugins/") && !f.includes("node_modules/"));

const rules = [
  ["环境变量门控（GAEA_*_TEST / LIVE / SMOKE 之类）", /Getenv|LookupEnv|GAEA_[A-Z_]+/],
  ["需要外部真机或服务（LLM / 本地引擎 / 网络 / API Key）", /真机|实弹|本地引擎|llama|whisper|herdsman|API ?Key|api key|网络|在线|在线服务|模型服务|requires? (a )?(live|real|running|network)|live |real engine|OLLAMA|LM Studio/i],
  ["需要外部软件（LibreOffice / WPS / Python / Node / git 等）", /LibreOffice|soffice|WPS|wps|Python|python|Node|node|npm|pnpm|\bgit\b|Graphviz|dot\.exe|pandoc|soffice|Chrome|Edge|WebView/i],
  ["平台门控（Windows / darwin / linux 专属）", /windows|Windows|darwin|Darwin|linux|Linux|runtime\.GOOS|build constraints|跨平台/],
  ["需要样本文件或夹具（缺失则跳过）", /夹具|样本|fixture|sample|找不到|不存在|missing|not found|缺/i],
  ["时限/长耗时（慢测试默认跳过）", /慢|耗时|长测试|分钟|slow|long-running|too slow/i],
];

const rows = [];
for (const f of files) {
  const t = readFileSync(join(root, f), "utf8");
  const re = /t\.Skip(?:f|Now)?\(/g;
  let m;
  while ((m = re.exec(t))) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 220).replace(/\s+/g, " ").trim();
    const line = t.slice(0, m.index).split("\n").length;
    // 取调用实参的近似：到第一个「");」或「')」或行尾分号为止
    const arg = after.split(/\);\s/)[0].slice(0, 150);
    let cat = "其它（须人工看）";
    for (const [name, re2] of rules) {
      if (re2.test(arg)) { cat = name; break; }
    }
    rows.push({ f: f.replace("internal/", ""), line, cat, arg });
  }
}
const byCat = new Map();
for (const r of rows) byCat.set(r.cat, (byCat.get(r.cat) || 0) + 1);
console.log(`t.Skip 调用共 ${rows.length} 处，分布在 ${new Set(rows.map((r) => r.f)).size} 个测试文件`);
for (const [c, n] of [...byCat].sort((a, b) => b[1] - a[1])) console.log(`${n}\t${c}`);
console.log("\n## 各处明细");
for (const r of rows.sort((a, b) => a.cat.localeCompare(b.cat) || a.f.localeCompare(b.f))) console.log(`${r.cat.slice(0, 2)}\t${r.f}:${r.line}\t${r.arg}`);
