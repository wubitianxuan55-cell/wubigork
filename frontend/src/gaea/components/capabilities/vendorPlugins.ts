// 上游插件（vendored）状态清单与上游最新版查询。
// 数据源：vendor.meta.json / vite define 随包内嵌（当前版本）+ GitHub API
// 实时查询（上游最新）；任何 fetch 失败返回 null（面板显示离线态，不假装最新）。
// 同步命令与 scripts/sync-*.mjs 单源对照（改脚本须同步这里）。
import meta from "../../../genui/vendor.meta.json";

declare const __DSH_CTX_VERSION__: string | undefined;

export interface VendorPluginInfo {
  id: string;
  name: string;
  /** 上游仓库 owner/name（GitHub API 用）。 */
  repo: string;
  repoUrl: string;
  /** 当前 vendored 版本：短 commit（genui）或 tag（context）。 */
  current: string;
  /** 当前版本口径：'commit' | 'tag'。 */
  scheme: "commit" | "tag";
  syncedAt: string;
  detail: string;
  /** 本机同步命令（克隆位 + 同步脚本，升级唯一入口）。 */
  syncCommand: string;
}

export const VENDOR_PLUGINS: VendorPluginInfo[] = [
  {
    id: "genui",
    name: "dsh-genui（GenUI 渲染内核）",
    repo: "omdsh-dev/dsh-genui",
    repoUrl: "https://github.com/omdsh-dev/dsh-genui",
    current: meta.commit,
    scheme: "commit",
    syncedAt: meta.syncedAt,
    detail: `embed 闭包 ${meta.files} 文件，克隆 ${meta.clone}`,
    syncCommand: "node scripts/sync-dsh-genui.mjs --go --skill --assets",
  },
  {
    id: "context",
    name: "dsh-context（上下文/洞察/编队）",
    repo: "bowenliang123/dsh-context",
    repoUrl: "https://github.com/bowenliang123/dsh-context",
    current: typeof __DSH_CTX_VERSION__ === "string" ? __DSH_CTX_VERSION__ : "0.0.0-dev",
    scheme: "tag",
    syncedAt: "2026-11-29",
    detail: "客户端整份 vendored，adapter/mount/shim 桥（frontend/src/gaea/contextui/）",
    syncCommand: "node scripts/sync-dsh-context.mjs --tag <上游版本>",
  },
];

export interface UpstreamLatest {
  /** 上游最新 commit 短 sha 或最新 tag。 */
  ref: string;
  date?: string;
}

/** 查上游最新：genui 用 commits/main（同步粒度=commit），context 用最新 tag。 */
export async function fetchUpstreamLatest(plugin: VendorPluginInfo): Promise<UpstreamLatest | null> {
  try {
    if (plugin.scheme === "commit") {
      const res = await fetch(`https://api.github.com/repos/${plugin.repo}/commits/main`, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { sha?: string; commit?: { committer?: { date?: string } } };
      if (typeof body.sha !== "string") return null;
      return { ref: body.sha.slice(0, 7), date: body.commit?.committer?.date?.slice(0, 10) };
    }
    // tag 口径：优先 latest release，仓库不发 release 时退首个 tag。
    let res = await fetch(`https://api.github.com/repos/${plugin.repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (res.ok) {
      const body = (await res.json()) as { tag_name?: string };
      if (typeof body.tag_name === "string") return { ref: body.tag_name };
    }
    res = await fetch(`https://api.github.com/repos/${plugin.repo}/tags`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (res.ok) {
      const body = (await res.json()) as Array<{ name?: string }>;
      if (Array.isArray(body) && typeof body[0]?.name === "string") return { ref: body[0].name };
    }
    return null;
  } catch {
    return null;
  }
}

/** 是否落后：commit 口径=上游 sha 前缀不接当前；tag 口径=去 v 前缀后不等。 */
export function isBehind(plugin: VendorPluginInfo, latest: UpstreamLatest): boolean {
  if (plugin.scheme === "commit") return !latest.ref.startsWith(plugin.current);
  const norm = (v: string): string => v.replace(/^v/i, "");
  return norm(latest.ref) !== norm(plugin.current);
}
