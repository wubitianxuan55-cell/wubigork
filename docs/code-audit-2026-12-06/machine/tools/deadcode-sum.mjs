// 临时脚本（阶段 1 机械扫描）：整理 deadcode 输出——去掉 node_modules、标出绑定面方法、按目录聚合。
// 用法：node deadcode-sum.mjs <deadcode.txt> <仓根>
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[3];
const raw = readFileSync(process.argv[2], "utf8").split(/\r?\n/).filter((l) => l.includes("unreachable func"));
const names = new Set([...readFileSync(join(root, "frontend/src/gaea/lib/bindingNames.ts"), "utf8").matchAll(/^\s*"([^"]+)",?\s*$/gm)].map((m) => m[1]));
const rows = [];
for (const l of raw) {
  const m = l.match(/^(.*?):(\d+):\d+: unreachable func: (.*)$/);
  if (!m) continue;
  const [, file, line, sym] = m;
  if (file.includes("node_modules")) continue;
  const isTest = /_test\.go$/.test(file);
  // 符号形如 github.com/gaea/gaea/internal/x.Type.Method 或 github.com/gaea/gaea/internal/x.Func 或 (*T).M
  const short = sym.replace("github.com/gaea/gaea/", "");
  const last = short.split(".").filter(Boolean).pop();
  const parts = short.split(".");
  const recvIdx = parts.findIndex((p) => /^[(*]/.test(p));
  const recv = recvIdx >= 0 ? parts[recvIdx] : "";
  const fnName = parts[parts.length - 1];
  const isBinding = !isTest && names.has(fnName) && /App|\(\*[A-Za-z]*B\)|B$/.test(recv);
  rows.push({ file: file.replace(/\\/g, "/"), line, sym: short, isTest, isBinding, recv, fnName });
}
const live = rows.filter((r) => !r.isTest && !r.isBinding);
console.log(`deadcode 报告 ${raw.length} 条；去掉 node_modules 后 ${rows.length} 条；其中测试文件 ${rows.filter((r) => r.isTest).length} 条、绑定面方法（Wails 反射调用，属误报）${rows.filter((r) => r.isBinding).length} 条；余 ${live.length} 条`);
const byDir = new Map();
for (const r of live) {
  const d = r.file.split("/").slice(0, -1).join("/");
  byDir.set(d, (byDir.get(d) || 0) + 1);
}
console.log("\n## 按目录");
for (const [d, n] of [...byDir].sort((a, b) => b[1] - a[1])) console.log(`${n}\t${d}`);
console.log("\n## 明细（非测试、非绑定面）");
for (const r of live.sort((a, b) => a.file.localeCompare(b.file) || +a.line - +b.line)) console.log(`${r.file}:${r.line}\t${r.sym}`);
