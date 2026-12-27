// 文学写作执行契约的「设置面板覆盖」读取器（2026-12-26 用户令：契约要能在设置面板直接改）。
//
// 覆盖档 = $DSH_HOME/storages/gaea-wenxue/prompts.json 的 contract 字段（gaea-wenxue 宿主
// 半边 /gaea/wapi/contract 路由写它，settings「文学写作契约」节编辑）。本读取器只读这一个
// 字段；文件缺失 / 坏档 / 字段空 → 返回 null，调用方回落补丁行默认 injectTextByPreset.wenxue。
// 读路径在每次提示汇编的上下文回调里（高频）：按 mtime+size 缓存在进程内。
import fs from "node:fs";
import path from "node:path";

export const LIVE_CONTRACT_PATH = ["storages", "gaea-wenxue", "prompts.json"];

let cache = { file: "", mtime: -1, size: -1, text: null };

export function readLiveWenxueContract(home) {
  const base = typeof home === "string" ? home.trim() : "";
  if (!base) return null;
  const file = path.join(base, ...LIVE_CONTRACT_PATH);
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    cache = { file: "", mtime: -1, size: -1, text: null };
    return null;
  }
  if (cache.file === file && cache.mtime === stat.mtimeMs && cache.size === stat.size) return cache.text;
  let text = null;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw.contract : undefined;
    if (typeof value === "string" && value.trim()) text = value.replace(/\r\n?/g, "\n").trim();
  } catch {
    text = null;
  }
  cache = { file, mtime: stat.mtimeMs, size: stat.size, text };
  return text;
}
