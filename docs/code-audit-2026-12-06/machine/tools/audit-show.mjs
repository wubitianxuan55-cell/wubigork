// 打印指定 finding 的全文字段。用法：node audit-show.mjs <仓根> <ID> [fid序号...]（不带序号=该单元 P0）
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [root, id, ...nums] = process.argv.slice(2);
const j = JSON.parse(readFileSync(join(root, "docs/code-audit-2026-12-06/units", `${id}.json`), "utf8"));
const pick = nums.length ? j.findings.filter((f) => nums.some((n) => f.fid === `${id}-${n.padStart(2, "0")}` || f.fid.endsWith(`-${n}`))) : j.findings.filter((f) => f.severity === "P0");
for (const f of pick) {
  console.log(`\n=== ${f.fid} [${f.severity}/${f.category}/${f.cut}/${f.decision}/${f.effort}] ${f.title}`);
  console.log(`位置：${f.file}:${f.line}${f.prior_audit ? `（${f.prior_audit}）` : ""}`);
  console.log(`证据：${f.evidence}`);
  console.log(`原因：${f.why}`);
  console.log(`后果：${f.impact}`);
  console.log(`修法：${f.fix}`);
}
if (!nums.length && j.open_questions?.length) console.log(`\n--- open_questions ---\n${j.open_questions.map((q) => `- ${q}`).join("\n")}`);
