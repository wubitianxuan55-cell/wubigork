#!/usr/bin/env node
// sync-dsh-trajectory.mjs — vendor 上游 DSH 轨迹栈进 frontend/src/gaea/trajectoryui/vendor/。
//
// 与 sync-dsh-context.mjs 同族，但抽取方式不同：源是 C:/AI/re/deepseek-harness
// 参考克隆（monorepo，checkout 常年钉在别的蒸馏批次），本脚本用
// `git archive <tag>` 从对象库直接抽取四个目录，**不碰克隆的 checkout**。
//
// vendor 四根（整目录字节级拷贝，逐文件 sha256 记 UPSTREAM.json）：
//   1. packages/client/ui-trajectory/src          → vendor/ui-trajectory/src
//      （轨迹视图 + 8 个会话事件定义 + 快照 builder + watch-tool-result）
//   2. packages/client/ui-conversation/src/client/conversation + /contract
//                                                 → vendor/ui-conversation/src/client/…
//      （对话视图引擎：装配器/位置索引/注册表；UI 侧 input/skeleton/queue 不取）
//   3. packages/client/store/src                  → vendor/store/src
//      （zustand vanilla+immer 快照 store 引擎；frontend 需装 zustand+immer）
//   4. packages/util/values/src                   → vendor/util-values/src
//      （PartialArguments 流式参数解析 + WeakMapWithValues 等运行时工具）
//
// TS/TSX 一律加 `// @ts-nocheck` 头（vendor 不参与类型检查，gaea 只在
// adapter 边界做类型收口，口径同 contextui）。CSS 是 .module.css，vite
// 原生支持，逐组件随 import 走，无 vendorStyles.ts。
//
// 跑法（仓根）：node scripts/sync-dsh-trajectory.mjs [--tag dsh-v0.2.3-alpha.4]
// 之后人工核对脚本尾部的「外部依赖清单」报告，为每个 @deepseek-ai/* 缺口
// 补 vite alias + tsconfig.trajectoryui.json paths + shim 文件。

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argOf = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const upstream = argOf("--upstream", "C:/AI/re/deepseek-harness");
const tag = argOf("--tag", "dsh-v0.2.3-alpha.4");
const outRoot = argOf("--out", path.join(repo, "frontend/src/gaea/trajectoryui/vendor"));

// 四根：<克隆内路径> → <vendor 内路径>；dirs=整目录拷贝，files=单文件拷贝。
const ROOTS = [
  { dir: "packages/client/ui-trajectory/src", out: "ui-trajectory/src" },
  { dir: "packages/client/ui-conversation/src/client/conversation", out: "ui-conversation/src/client/conversation" },
  { dir: "packages/client/ui-conversation/src/client/contract", out: "ui-conversation/src/client/contract" },
  { dir: "packages/client/store/src", out: "store/src" },
  { dir: "packages/util/values/src", out: "util-values/src" },
];
const LICENSE_FILES = ["LICENSE"];

const NOCHECK = "// @ts-nocheck (vendored dsh trajectory stack; see UPSTREAM.json)\n";
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const git = (repoDir, cmdArgs, opts = {}) =>
  execFileSync("git", ["-C", repoDir, ...cmdArgs], { maxBuffer: 512 * 1024 * 1024, ...opts });

// ── 1. 版本钉位 ────────────────────────────────────────────────
let commit;
try {
  commit = git(upstream, ["rev-parse", `${tag}^{commit}`]).toString().trim();
} catch {
  console.error(`[sync-dsh-trajectory] tag ${tag} 不在 ${upstream}；先 git -C ${upstream} fetch --tags`);
  process.exit(1);
}
console.log(`[sync-dsh-trajectory] upstream=${upstream} tag=${tag} commit=${commit.slice(0, 12)}`);

// 轨迹视图的工具栏 / Tooltip / JSON 树 / 文件图标直接使用官方 primitives
// 源码，不能再由 gaea 手搓替身。tag 换版时同步脚本先挡住版本漂移。
const primitivesVersion = JSON.parse(
  git(upstream, ["show", `${tag}:packages/client/ui-primitives/package.json`]).toString("utf8"),
).version;
const frontendPkg = JSON.parse(fs.readFileSync(path.join(repo, "frontend/package.json"), "utf8"));
const declaredPrimitives = frontendPkg.dependencies?.["@deepseek-ai/dsh-client-ui-primitives"];
if (declaredPrimitives !== primitivesVersion) {
  console.error(
    `[sync-dsh-trajectory] primitives 版本漂移：tag=${primitivesVersion}，frontend/package.json=${declaredPrimitives ?? "(missing)"}`,
  );
  process.exit(1);
}
console.log(`[sync-dsh-trajectory] primitives=${primitivesVersion}`);

// ── 2. git archive 抽取到临时目录（checkout 不动）───────────────
const tmp = fs.mkdtempSync(path.join(process.env.TEMP || process.env.TMP || repo, "dsh-traj-"));
try {
  const wanted = [...ROOTS.map((r) => r.dir), ...LICENSE_FILES];
  const tarBuf = git(upstream, ["archive", tag, "--", ...wanted], { maxBuffer: 512 * 1024 * 1024 });
  execFileSync("tar", ["-x", "-C", tmp], { input: tarBuf, maxBuffer: 512 * 1024 * 1024 });

  // ── 3. 拷贝 + @ts-nocheck 头 + sha256 台账 ────────────────────
  const prevJson = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(outRoot, "UPSTREAM.json"), "utf8"));
    } catch {
      return null;
    }
  })();
  const files = {};
  const keptRel = new Set();
  let bytes = 0;
  for (const root of ROOTS) {
    const srcDir = path.join(tmp, root.dir);
    if (!fs.existsSync(srcDir)) {
      console.error(`[sync-dsh-trajectory] 抽取缺目录：${root.dir}`);
      process.exit(1);
    }
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          walk(abs);
          continue;
        }
        const relInRoot = path.relative(srcDir, abs).replaceAll("\\", "/");
        const rel = `${root.out}/${relInRoot}`;
        const dest = path.join(outRoot, rel);
        let src = fs.readFileSync(abs);
        if (/\.(ts|tsx)$/.test(relInRoot)) {
          src = Buffer.concat([Buffer.from(NOCHECK), src]);
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, src);
        files[rel] = sha256(src); // 台账记落盘内容（含 nocheck 头），复核以落盘为准
        keptRel.add(rel);
        bytes += src.length;
      }
    };
    walk(srcDir);
  }
  for (const lic of LICENSE_FILES) {
    const abs = path.join(tmp, lic);
    if (!fs.existsSync(abs)) continue;
    // 各包共用仓根 LICENSE → 每包根落一份，便于 vendor 目录自洽。
    for (const root of ROOTS) {
      const top = root.out.split("/")[0];
      const rel = `${top}/${lic}`;
      const src = fs.readFileSync(abs);
      fs.writeFileSync(path.join(outRoot, rel), src);
      files[rel] = sha256(src);
      keptRel.add(rel);
    }
  }

  // ── 4. 修剪：上次有、这次没选的文件删掉（升级路径）────────────
  let pruned = 0;
  if (prevJson?.files) {
    for (const rel of Object.keys(prevJson.files)) {
      if (keptRel.has(rel)) continue;
      const abs = path.join(outRoot, rel);
      if (fs.existsSync(abs)) {
        fs.rmSync(abs);
        pruned++;
      }
    }
  }

  // ── 5. UPSTREAM.json + 外部依赖报告 ───────────────────────────
  const manifest = {
    repo: "https://github.com/deepseek-ai/deepseek-harness",
    clone: upstream,
    tag,
    commit,
    syncedAt: new Date().toISOString().slice(0, 10),
    roots: ROOTS.map((r) => r.dir),
    fileCount: Object.keys(files).length,
    files,
  };
  fs.writeFileSync(path.join(outRoot, "UPSTREAM.json"), JSON.stringify(manifest, null, 2) + "\n");

  const externals = new Set();
  for (const rel of keptRel) {
    if (!/\.(ts|tsx)$/.test(rel)) continue;
    const text = fs.readFileSync(path.join(outRoot, rel), "utf8");
    for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*)["']([^"']+)["']/g)) {
      const spec = m[1];
      if (!spec.startsWith(".") && !spec.startsWith("@/")) externals.add(spec);
    }
  }
  const sorted = [...externals].sort();
  console.log(`[sync-dsh-trajectory] files=${manifest.fileCount} bytes=${bytes} pruned=${pruned}`);
  console.log(`[sync-dsh-trajectory] 外部依赖（shim/alias 核对清单）：`);
  for (const spec of sorted) console.log(`  ${spec}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
