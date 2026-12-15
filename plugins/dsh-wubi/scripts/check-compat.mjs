import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { allowTargetPath, findDshHome } from "../lib/core.js";

// V5（gaea 主线）适配：不再有独立隔离根缺省——工作根就是 Gaea 仓库树；
// DSH_WUBI_ISOLATED_ROOT 由 start-v5-web.ps1 钉在 C:\AI\Gaea，wubi 永远出不了这棵树。
const root = path.resolve(process.env.DSH_WUBI_ISOLATED_ROOT || "C:\\AI\\Gaea");
const base = path.resolve(process.env.DSH_BASE || path.join(root, "node_modules", "@deepseek-ai"));
const home = path.resolve(process.env.DSH_HOME || path.join(root, "home"));

process.env.DSH_WUBI_ISOLATED_ROOT = root;
process.env.DSH_BASE = base;
process.env.DSH_HOME = home;

const dshVersion = JSON.parse(
  readFileSync(path.join(base, "dsh", "package.json"), "utf8"),
).version;
assert.equal(dshVersion, "0.3.0-rc.2", `unexpected DSH version: ${dshVersion}`);
assert.equal(findDshHome(), home, "DSH_HOME must stay inside the gaea root");
assert.equal(allowTargetPath(base, "web"), true, "gaea package root must be writable");
assert.equal(allowTargetPath(home, "web"), true, "gaea home must be writable");
assert.equal(
  allowTargetPath("C:\\Users\\wubi\\.dsh", "web"),
  false,
  "the personal DSH_HOME must be rejected",
);
assert.equal(
  allowTargetPath("C:\\Users\\wubi\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app", "web"),
  false,
  "the official desktop install must be rejected",
);
assert.equal(
  allowTargetPath("C:\\AI\\dsh", "web"),
  false,
  "the V4 isolated stack must be rejected (outside the gaea root)",
);

console.log(
  `OK: dsh ${dshVersion}; gaea root=${root}; home=${home}; desktop/personal/V4 targets rejected`,
);
