// 渲染刀单：把 status.json（人工台账）叠加到 units/*.json（审计代理原始发现）上，生成 ../cutlist.md。
// 用法：node cutlist.mjs <仓根>。改处置只改 status.json，然后重跑本脚本；cutlist.md 不手改。
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] || ".";
const base = join(root, "docs/code-audit-2026-12-06");
const status = JSON.parse(readFileSync(join(base, "status.json"), "utf8"));
const decisions = status.decisions || [];
const cuts = status.cuts || [];
const reclass = status.reclass || {};
const verified = new Set(status.verified || []);

const all = [];
const units = [];
for (const f of readdirSync(join(base, "units")).filter((x) => x.endsWith(".json")).sort()) {
  const j = JSON.parse(readFileSync(join(base, "units", f), "utf8"));
  units.push(j);
  for (const x of j.findings) all.push({ ...x, unit: j.id });
}
all.sort((a, b) => a.fid.localeCompare(b.fid, "en", { numeric: true }));

const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const cell = (s) => esc(s) || "—";
const groupOf = (fid) => decisions.find((g) => g.members.includes(fid));

// 单条发现的处置：台账优先，其次按「需拍板 / 已排刀 / 候选」落位。
function disp(f) {
  const rc = reclass[f.fid] || {};
  for (const key of ["fixed", "partial", "refuted", "outOfScope"]) {
    const e = status[key]?.[f.fid];
    if (e) return { state: { fixed: "已修", partial: "部分修", refuted: "证伪", outOfScope: "不属本轮" }[key], ...e };
  }
  if (rc.status === "fixed") return { state: "已修", commit: rc.commit, note: rc.note };
  const g = groupOf(f.fid);
  const note = rc.note || "";
  if ((rc.decision || f.decision) === "需拍板") return { state: "待拍板", group: g ? g.id : "", note };
  const cut = cuts.find((c) => c.refs.includes(f.fid));
  if (cut) return { state: "待动刀", cut: cut.id, note };
  return { state: "候选", note };
}

const out = [];
out.push("# 刀单与台账（自动生成）");
out.push("");
out.push("> 由 `machine/tools/cutlist.mjs` 从 `units/*.json` 与 `status.json` 渲染，**不手改**。");
out.push("> 改处置只改 `status.json`，然后 `node docs/code-audit-2026-12-06/machine/tools/cutlist.mjs .`。");
out.push(`> 台账截至提交 \`${status.head}\`。条目明细：\`node docs/code-audit-2026-12-06/machine/tools/audit-show.mjs . <单元ID> <序号>\`。`);
out.push("");

// ── 一、P0 台账 ──
out.push("## 一、P0 台账");
out.push("");
out.push("| 条目 | 目标 | 处置 | 提交 | 备注 |");
out.push("|---|---|---|---|---|");
for (const f of all.filter((x) => x.severity === "P0")) {
  const d = disp(f);
  const how = d.state === "待拍板" ? `待拍板 ${d.group}` : d.state;
  out.push(`| ${f.fid} | ${cell(f.title)} | ${how} | ${d.commit ? `\`${d.commit}\`` : "—"} | ${cell(d.note)} |`);
}
out.push("");

// ── 二、待拍板 ──
out.push("## 二、待拍板（按主题归并）");
out.push("");
for (const g of decisions) {
  out.push(`### ${g.id} · ${g.title}`);
  out.push("");
  out.push(`- **条目**：${g.members.map((m) => `\`${m}\``).join(" ")}`);
  out.push(`- **事实**：${g.fact}`);
  out.push(`- **建议**：${g.advice}`);
  out.push(`- **默认**：${g.default}`);
  out.push("");
}

// ── 三、W1 刀单 ──
out.push("## 三、已排刀单（已逐条对源码复核）");
out.push("");
for (const wave of [...new Set(cuts.map((c) => c.id.split("-")[0]))]) {
  out.push(`### ${wave}`);
  out.push("");
  out.push("| 刀 | 目标 | 文件 | 风险 | 验收 | 条目 | 提交 |");
  out.push("|---|---|---|---|---|---|---|");
  for (const c of cuts.filter((x) => x.id.split("-")[0] === wave)) {
    out.push(`| ${c.id} | ${cell(c.title)} | ${cell(c.files)} | ${cell(c.risk)} | ${cell(c.accept)} | ${c.refs.map((r) => `\`${r}\``).join(" ")} | ${c.commit ? `\`${c.commit}\`` : "—"} |`);
  }
  out.push("");
}

const w1 = all.filter((x) => x.cut === "W1" && x.severity !== "P0");
const w1Wait = w1.filter((x) => disp(x).state === "待拍板");
const w1Free = w1.filter((x) => disp(x).state === "候选");
out.push("### W1 里等拍板的条目");
out.push("");
out.push("| 条目 | 级 | 量 | 目标 | 文件:行 | 拍板 |");
out.push("|---|---|---|---|---|---|");
for (const f of w1Wait) out.push(`| \`${f.fid}\` | ${f.severity} | ${f.effort} | ${cell(f.title)} | ${cell(`${f.file}:${f.line}`)} | ${disp(f).group} |`);
out.push("");
if (w1Free.length) {
  out.push("### W1 里已免拍板但还没排进刀的条目");
  out.push("");
  for (const f of w1Free) out.push(`- \`${f.fid}\` ${f.title}`);
  out.push("");
}

// ── 四、W2–W5 候选 ──
out.push("## 四、W2–W5 候选（进波前逐条复核；✓ = 已对源码复核）");
out.push("");
out.push("只列 P1。P2 / P3 在各单元 JSON 里，进波时随 P1 一并过筛。");
out.push("");
for (const w of ["W2", "W3", "W4", "W5"]) {
  const rows = all.filter((x) => x.cut === w && x.severity === "P1");
  out.push(`### ${w}（P1 ${rows.length} 条）`);
  out.push("");
  out.push("| 条目 | 决策 | 量 | 目标 | 文件:行 | 复核 |");
  out.push("|---|---|---|---|---|---|");
  for (const f of rows) {
    const d = disp(f);
    const tag = d.state === "已修" ? `✓ 已修 \`${d.commit}\`` : d.state === "待拍板" ? `待拍板 ${d.group}` : verified.has(f.fid) ? "✓" : "进波前复核";
    out.push(`| \`${f.fid}\` | ${(reclass[f.fid]?.decision) || f.decision} | ${f.effort} | ${cell(f.title)} | ${cell(`${f.file}:${f.line}`)} | ${tag} |`);
  }
  out.push("");
}

// ── 五、计数 ──
out.push("## 五、各波计数");
out.push("");
out.push("| 波 | P0 | P1 | P2 | P3 | P1 免拍板 | P1 需拍板 |");
out.push("|---|---|---|---|---|---|---|");
for (const w of ["W1", "W2", "W3", "W4", "W5"]) {
  const rows = all.filter((x) => x.cut === w);
  const c = (s) => rows.filter((x) => x.severity === s).length;
  const p1 = rows.filter((x) => x.severity === "P1");
  out.push(`| ${w} | ${c("P0")} | ${c("P1")} | ${c("P2")} | ${c("P3")} | ${p1.filter((x) => (reclass[x.fid]?.decision) || x.decision === "免拍板").length} | ${p1.filter((x) => (reclass[x.fid]?.decision) || x.decision === "需拍板").length} |`);
}
out.push("");
const tally = {};
for (const f of all) {
  const s = f.severity === "P0" ? disp(f).state : (reclass[f.fid]?.decision) || f.decision;
  tally[`${f.severity} ${s}`] = (tally[`${f.severity} ${s}`] || 0) + 1;
}
out.push("按处置：");
out.push("");
for (const k of Object.keys(tally).sort()) out.push(`- ${k}：${tally[k]}`);
out.push("");

writeFileSync(join(base, "cutlist.md"), out.join("\n"), "utf8");
console.log(`cutlist.md 已生成：${all.length} 条发现，${decisions.length} 个拍板主题，${cuts.length} 刀。`);
