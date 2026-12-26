#!/usr/bin/env node
// install-sculta.mjs — Sculta（wrong-nebula/sculta，GPL-3.0）Windows 二进制钉版安装器。
//
// 用途：下载指定版本的官方 release（CLI 包 + SHA256 验签）→ 校验 → 解压 → 把
// sculta.exe / sculta-mcp.exe 部署到 runtime/bin\（宿主补丁 mcp-sculta 条目引用的路径）。
//
// 升级流程：改 SCULTA_VERSION 与两张验签表 → node scripts/install-sculta.mjs →
// 同步 cordis.patch.yml 两处 mcp-sculta 注释里的版本号 → 冷重启 3094。
//
// 验签表（release 附带的 sculta-windows-x86_64.sha256，钉死防投毒；升级必须换）：
//   0.5.1 cli zip    34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47
//   0.5.1 server zip b0dcff34093c8b92f9eea88e1fe1769b957de0622d0bf557c796838164e9b78c
//   （server zip 的 sculta-server.exe 是 HTTP 微服务形态，Gaea 不用，只做验签参考）

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, copyFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCULTA_VERSION = '0.5.1';
const SHA256 = {
  'sculta-windows-x86_64.zip': '34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47',
  'sculta-windows-x86_64.sha256': null, // 验签清单本身，不自校
};
const BASE = `https://github.com/wrong-nebula/sculta/releases/download/v${SCULTA_VERSION}`;
const WANTED = ['sculta.exe', 'sculta-mcp.exe']; // sculta-server.exe（HTTP 微服务）不部署

const repoRoot = resolve(fileURLToPath(import.meta.url), '..', '..');
const destDir = join(repoRoot, 'runtime', 'bin');
const workDir = join(tmpdir(), `sculta-install-${Date.now()}`);

async function download(name) {
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new Error(`download ${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return buf;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

try {
  mkdirSync(workDir, { recursive: true });
  console.log(`[sculta-install] v${SCULTA_VERSION} → ${destDir}`);

  // 1) 下载 CLI 包 + 官方验签清单
  const zipBuf = await download('sculta-windows-x86_64.zip');
  const listBuf = await download('sculta-windows-x86_64.sha256');

  // 2) 验签：实际哈希 对 官方清单（CRLF 兼容），再对 本脚本钉死值——两头都要中
  const official = Object.fromEntries(
    listBuf.toString().split('\n').map((l) => l.trim()).filter(Boolean)
      .map((l) => { const [h, f] = l.split(/\s+/); return [f.replace(/^\*/, ''), h]; }),
  );
  const actual = sha256(zipBuf);
  const pinned = SHA256['sculta-windows-x86_64.zip'];
  if (official['sculta-windows-x86_64.zip'] !== actual || actual !== pinned) {
    throw new Error(
      `SHA256 mismatch: actual=${actual} official=${official['sculta-windows-x86_64.zip']} pinned=${pinned}——拒绝安装`,
    );
  }
  console.log(`[sculta-install] SHA256 OK ${actual.slice(0, 16)}…（官方清单与钉死值双中）`);

  // 3) 解压（Windows 自带 bsdtar；下载件只解进一次性临时目录，不从里面执行任何东西）
  const zipPath = join(workDir, 'sculta.zip');
  const exDir = join(workDir, 'ex');
  mkdirSync(exDir, { recursive: true });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(zipPath, zipBuf);
  execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zipPath, '-C', exDir]);

  // 4) 部署到 runtime/bin（执行只发生在安装目标位）。
  //    目标 exe 正被宿主 MCP 子进程占用时（热重载拉起过）Windows 锁拷贝：
  //    同版本直接跳过；真升级要先冷重启 3094（或结束 sculta-mcp 进程）再跑本脚本。
  mkdirSync(destDir, { recursive: true });
  for (const exe of WANTED) {
    let src = join(exDir, exe);
    if (!existsSync(src)) src = join(exDir, 'cli', exe); // 包内可能带 cli/ 一层
    if (!existsSync(src)) throw new Error(`zip 内找不到 ${exe}`);
    const dst = join(destDir, exe);
    if (existsSync(dst) && sha256(readFileSync(dst)) === sha256(readFileSync(src))) {
      console.log(`[sculta-install] ${exe} 已是目标版本，跳过`);
      continue;
    }
    try {
      copyFileSync(src, dst);
      console.log(`[sculta-install] deployed ${exe}`);
    } catch (e) {
      if (e.code === 'EBUSY' || e.code === 'EPERM') {
        throw new Error(`${exe} 被运行中的进程锁住（宿主热重载拉起的 MCP 子进程）——先冷重启 3094 或结束 sculta-mcp.exe 进程再跑本脚本`);
      }
      throw e;
    }
  }

  // 5) 装后自证：目标位真身报版本
  const ver = execFileSync(join(destDir, 'sculta.exe'), ['--version'], { encoding: 'utf8' }).trim();
  const mcpSha = sha256(readFileSync(join(destDir, 'sculta-mcp.exe')));
  console.log(`[sculta-install] ${destDir}\\sculta.exe --version → ${ver}`);
  console.log(`[sculta-install] sculta-mcp.exe sha256 ${mcpSha.slice(0, 16)}…（记录进提交说明可比对）`);
  console.log('[sculta-install] 完成。MCP 接线生效需冷重启 3094（用户口令）。');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
