// 上游插件（vendored）状态清单与官方版本检测。
// 当前版本只取随包元数据；官方版本只读 GitHub API。网络失败、限流、仓库异常
// 都保留为可解释的失败结果，面板不会把“查不到”冒充成“已对齐”。
import bloomMeta from "../../bloomTheme/vendor.meta.json";
import meta from "../../../genui/vendor.meta.json";
import previewMeta from "../../betterSidebar/preview-plugins.meta.json";
import sidebarMeta from "../../betterSidebar/vendor.meta.json";
import trajectoryMeta from "../../trajectoryui/vendor/UPSTREAM.json";

declare const __DSH_CTX_VERSION__: string | undefined;
declare const __DSH_CTX_COMMIT__: string | undefined;
declare const __DSH_CTX_SYNCED_AT__: string | undefined;
declare const __DSH_CTX_FILE_COUNT__: number | undefined;

export interface VendorPluginInfo {
  id: "genui" | "context" | "office" | "audio" | "video" | "sidebar" | "trajectory" | "bloom" | "boot";
  name: string;
  role: string;
  description: string;
  /** 上游仓库 owner/name（GitHub API 用）。 */
  repo: string;
  repoUrl: string;
  /** 当前 vendored 版本：短 commit（genui）或 tag（context）。 */
  current: string;
  /** GitHub 可引用的当前 ref：commit 原值或带 v 的 tag。 */
  currentRef: string;
  /** 当前 vendor 元数据记录的提交。 */
  commit: string;
  /** 当前版本口径：'commit' | 'tag'。 */
  scheme: "commit" | "tag";
  syncedAt: string;
  detail: string;
  clonePath: string;
  fileCount: number;
  /** 本机同步命令（克隆位 + 同步脚本，升级唯一入口）。 */
  syncCommand: string;
  /** 来源形态：clone=仓内克隆树（升级在克隆树改后同步）；bundle=随包 bundle
   *  （office/audio/video 来自 DSH web profile 的 npm 包、sidebar 右栏直跑官方
   *  npm 构建产物，均经同步脚本拷入）；vendor-src=上游源码字节级 vendor
   *  （trajectory，编译期参与构建，出处=UPSTREAM.json 按 tag 抽取）；
   *  native=gaea 本土插件（无上游仓库，不经版本检测，管理入口走 manageCategory）。 */
  kind: "clone" | "bundle" | "vendor-src" | "native";
  /** bundle 形态的 npm 包名（clone 形态缺省）。 */
  pkg?: string;
  /** 许可证（bundle 形态必带，office=AGPL-3.0）。 */
  license?: string;
  /** gaea 改动名（office 增强包 gaePatch，如实声明非 npm 原包）。 */
  patched?: string;
  /** native 形态的管理入口：openSettings( manageCategory ) 直达设置分类。 */
  manageCategory?: string;
}

const contextCurrent = typeof __DSH_CTX_VERSION__ === "string" ? __DSH_CTX_VERSION__ : "0.0.0-dev";

export const VENDOR_PLUGINS: VendorPluginInfo[] = [
  {
    id: "genui",
    name: "dsh-genui",
    role: "GenUI 渲染内核",
    description: "回答内图表、卡片与交互界面",
    repo: "omdsh-dev/dsh-genui",
    repoUrl: "https://github.com/omdsh-dev/dsh-genui",
    current: meta.commit,
    currentRef: meta.commit,
    commit: meta.commit,
    scheme: "commit",
    syncedAt: meta.syncedAt,
    detail: "embed 闭包（随包）",
    clonePath: meta.clone,
    fileCount: meta.files,
    syncCommand: "node scripts/sync-dsh-genui.mjs --go --skill --assets",
  },
  {
    id: "context",
    name: "dsh-context",
    role: "上下文洞察",
    description: "上下文、时间线与编队视图",
    repo: "bowenliang123/dsh-context",
    repoUrl: "https://github.com/bowenliang123/dsh-context",
    current: contextCurrent,
    currentRef: contextCurrent.startsWith("v") ? contextCurrent : "v" + contextCurrent,
    commit: typeof __DSH_CTX_COMMIT__ === "string" ? __DSH_CTX_COMMIT__ : "",
    scheme: "tag",
    syncedAt: typeof __DSH_CTX_SYNCED_AT__ === "string" ? __DSH_CTX_SYNCED_AT__ : "",
    detail: "adapter / mount / shim 桥",
    clonePath: "C:/AI/wubigrok/plugins/dsh-context",
    fileCount: typeof __DSH_CTX_FILE_COUNT__ === "number" ? __DSH_CTX_FILE_COUNT__ : 0,
    syncCommand: "node scripts/sync-dsh-context.mjs --tag <上游版本>",
    kind: "clone",
  },
] as VendorPluginInfo[];

// ── 预览插件三名（W3 补齐，2026-12-08）：office 增强包 + audio/video npm 原包 ──
// 元数据单源 preview-plugins.meta.json（sync-dsh-preview-plugins.mjs 写）；当前
// 版本=npm 包版本，官方检测走各自 GitHub 仓库的 Release/tag（tag 口径）。office
// 是 gae/xlsx-style-fidelity 增强包（非 npm 原包，gaePatch 如实声明）。
const preview = (previewMeta.plugins ?? []) as Array<{
  family: string;
  package: string;
  version: string;
  upstream: string;
  license: string;
  file: string;
  clientUrl: string;
  gaePatch?: { name: string; sourceTree: string; changes: string };
}>;
const previewByName: Record<string, (typeof preview)[number]> = Object.fromEntries(
  preview.map((p) => [p.family, p]),
);
const DSH_PROFILE_ORIGIN = "C:/AI/dsh/home/profiles/web/node_modules";

function previewEntry(
  family: string,
  id: "office" | "audio" | "video",
  name: string,
  role: string,
  description: string,
  detail: string,
): VendorPluginInfo {
  const meta = previewByName[family];
  if (meta === undefined) {
    // meta 缺失不静默：面板少一张卡比一张假卡诚实——测试钉五名齐全，缺了会红。
    throw new Error(`preview-plugins.meta.json 缺 ${family}（同步脚本未跑？）`);
  }
  return {
    id,
    name,
    role,
    description,
    repo: meta.upstream,
    repoUrl: `https://github.com/${meta.upstream}`,
    current: meta.version,
    currentRef: meta.version.startsWith("v") ? meta.version : "v" + meta.version,
    commit: "",
    scheme: "tag",
    syncedAt: "",
    detail,
    clonePath:
      id === "office"
        ? meta.gaePatch?.sourceTree ?? `${DSH_PROFILE_ORIGIN}/${meta.package}`
        : `${DSH_PROFILE_ORIGIN}/${meta.package}`,
    fileCount: 0,
    syncCommand: "node scripts/sync-dsh-preview-plugins.mjs",
    kind: "bundle",
    pkg: meta.package,
    license: meta.license,
    patched: meta.gaePatch?.name,
  };
}

const PREVIEW_PLUGINS: VendorPluginInfo[] = [
  previewEntry(
    "office",
    "office",
    "office 增强包",
    "Office 预览（增强）",
    "docx/xlsx/pptx 预览；XLSX 带样式保真转换",
    "gae/xlsx-style-fidelity（ExcelJS 样式转换器；非 npm 原包）",
  ),
  previewEntry(
    "audio",
    "audio",
    "dsh-plugin-audio",
    "音频预览",
    "波形/频谱与 A-B 循环播放",
    "npm 原包原样拷贝",
  ),
  previewEntry(
    "video",
    "video",
    "dsh-video-preview",
    "视频预览",
    "HTTP Range 流式播放与拖动",
    "npm 原包原样拷贝",
  ),
];

VENDOR_PLUGINS.push(...PREVIEW_PLUGINS);

// ── 右栏宿主与轨迹栈两名（W3 补齐二，2026-12-08）─────────────────────
// sidebar：右栏直接运行官方 npm 构建产物（五 bundle 入 public/vendor/dsh-
// better-sidebar/lib/，契约面 vendor.meta.json.contract 是 Go 宿主测试的对账
// 清单）；trajectory：上游 DSH 轨迹栈字节级 vendor（UPSTREAM.json 按 tag 抽取，
// 逐文件 sha256）。元数据各取自自家 vendor meta，不二手抄。
VENDOR_PLUGINS.push(
  {
    id: "sidebar",
    name: "dsh-better-sidebar",
    role: "右侧面板宿主",
    description: "右栏页签/产物/Git/侧聊的官方 UI 面板",
    repo: sidebarMeta.upstream,
    repoUrl: `https://github.com/${sidebarMeta.upstream}`,
    current: sidebarMeta.version,
    currentRef: sidebarMeta.version.startsWith("v") ? sidebarMeta.version : "v" + sidebarMeta.version,
    commit: sidebarMeta.commit,
    scheme: "tag",
    syncedAt: sidebarMeta.syncedAt,
    detail: `npm 构建产物直跑（${sidebarMeta.files.length} bundle）`,
    clonePath: "C:/AI/re/dsh-better-sidebar",
    fileCount: sidebarMeta.files.length,
    syncCommand: "node scripts/sync-dsh-better-sidebar.mjs",
    kind: "bundle",
    pkg: sidebarMeta.package,
  },
  {
    id: "trajectory",
    name: "dsh-trajectory",
    role: "轨迹视图栈",
    description: "会话轨迹时间线（对话/轨迹页）",
    repo: trajectoryMeta.repo.replace(/^https:\/\/github\.com\//, ""),
    repoUrl: trajectoryMeta.repo,
    current: trajectoryMeta.tag,
    currentRef: trajectoryMeta.tag,
    commit: trajectoryMeta.commit.slice(0, 7),
    scheme: "tag",
    syncedAt: trajectoryMeta.syncedAt,
    detail: `源码 vendor（${trajectoryMeta.fileCount} 文件，字节级拷贝）`,
    clonePath: trajectoryMeta.clone,
    fileCount: trajectoryMeta.fileCount,
    syncCommand: "node scripts/sync-dsh-trajectory.mjs",
    kind: "vendor-src",
  },
);

// ── 外观主题（2026-12-08 直挂批）：官方 dsh-bloom-theme 产物直跑 ──
// gaea v4 手写移植版已退役；配色数据经 vendorPalette 生成件跟上游走，
// 染色走 ctx.theme.overrideTokens 官方口（4 个 --dsw-* 面 token），顶栏
// Switcher / 氛围 Decorations / 设置节经 bloomTheme 宿主槽位出口渲染。
VENDOR_PLUGINS.push({
  id: "bloom",
  name: "dsh-bloom-theme",
  role: "外观主题",
  description: "15 套配色、明暗、氛围装饰与顶栏 Switcher",
  repo: bloomMeta.upstream,
  repoUrl: `https://github.com/${bloomMeta.upstream}`,
  current: bloomMeta.version,
  currentRef: bloomMeta.version.startsWith("v") ? bloomMeta.version : "v" + bloomMeta.version,
  commit: bloomMeta.commit,
  scheme: "tag",
  syncedAt: bloomMeta.syncedAt,
  detail: `npm 构建产物直跑（${bloomMeta.files.length} bundle + palette 生成件）`,
  clonePath: "C:/AI/wubigrok/plugins/dsh-bloom-theme",
  fileCount: bloomMeta.files.length,
  syncCommand: "node scripts/sync-dsh-bloom-theme.mjs",
  kind: "bundle",
  pkg: bloomMeta.package,
  license: "MIT",
});

// ── 开机动画（2026-12-09 插件化批）：gaea 本土插件 ──
// 存储与 /boot/* 动态路由在 internal/gaea/bootpack（go:embed 内置星谷包 +
// %APPDATA%\gaea\boot-packs 用户包）；管理面=设置中枢「开机动画」分类。
// 无上游仓库：不做版本检测（面板 refresh 会滤掉 native），卡片展示包统计与
// 管理入口，syncCommand 留空（升级随 gaea 本体发版，无独立同步脚本）。
VENDOR_PLUGINS.push({
  id: "boot",
  name: "开机动画",
  role: "启动成片插件",
  description: "开机视频/音轨/海报/标可换装资产包，下次启动生效",
  repo: "",
  repoUrl: "",
  current: "内置 · 星谷",
  currentRef: "",
  commit: "",
  scheme: "tag",
  syncedAt: "",
  detail: "gaea 本土插件（go:embed 默认包 + /boot/* 动态路由）",
  clonePath: "internal/gaea/bootpack",
  fileCount: 0,
  syncCommand: "",
  kind: "native",
  manageCategory: "boot",
});

export interface UpstreamLatest {
  /** 上游最新 commit 短 sha 或最新 tag。 */
  ref: string;
  date?: string;
  /** 官方 commit / release / tag 页面。 */
  url: string;
}

export type UpstreamFailureKind = "offline" | "rate-limit" | "not-found" | "unavailable" | "invalid";

export interface UpstreamFailure {
  kind: UpstreamFailureKind;
  message: string;
}

export type UpstreamCheckResult =
  | { ok: true; latest: UpstreamLatest; checkedAt: number }
  | { ok: false; failure: UpstreamFailure; checkedAt: number };

interface RequestSuccess<T> {
  ok: true;
  body: T;
}

interface RequestFailure {
  ok: false;
  failure: UpstreamFailure;
}

type RequestResult<T> = RequestSuccess<T> | RequestFailure;

const GITHUB_ACCEPT = "application/vnd.github+json";
const CHECK_TIMEOUT_MS = 8_000;

function failureOfResponse(status: number): UpstreamFailure {
  if (status === 403 || status === 429) {
    return { kind: "rate-limit", message: "GitHub API 已限流，请稍后重试" };
  }
  if (status === 404) {
    return { kind: "not-found", message: "上游仓库接口不可用" };
  }
  return { kind: "unavailable", message: `GitHub API 返回 ${status}` };
}

async function requestJson<T>(url: string, signal: AbortSignal): Promise<RequestResult<T>> {
  try {
    const response = await fetch(url, { headers: { Accept: GITHUB_ACCEPT }, signal });
    if (!response.ok) return { ok: false, failure: failureOfResponse(response.status) };
    try {
      return { ok: true, body: (await response.json()) as T };
    } catch {
      return { ok: false, failure: { kind: "invalid", message: "GitHub 响应格式异常" } };
    }
  } catch {
    return { ok: false, failure: { kind: "offline", message: "网络不可达或请求超时" } };
  }
}

async function checkCommit(plugin: VendorPluginInfo, signal: AbortSignal): Promise<UpstreamCheckResult> {
  const response = await requestJson<{
    sha?: string;
    html_url?: string;
    commit?: { committer?: { date?: string } };
  }>(`https://api.github.com/repos/${plugin.repo}/commits/main`, signal);
  if (!response.ok) return { ok: false, failure: response.failure, checkedAt: Date.now() };
  const body = response.body;
  if (typeof body.sha !== "string") {
    return { ok: false, failure: { kind: "invalid", message: "官方提交信息缺少 SHA" }, checkedAt: Date.now() };
  }
  return {
    ok: true,
    checkedAt: Date.now(),
    latest: {
      ref: body.sha.slice(0, 7),
      date: body.commit?.committer?.date?.slice(0, 10),
      url: typeof body.html_url === "string" ? body.html_url : plugin.repoUrl + "/commit/" + body.sha,
    },
  };
}

async function checkTag(plugin: VendorPluginInfo, signal: AbortSignal): Promise<UpstreamCheckResult> {
  const release = await requestJson<{ tag_name?: string; html_url?: string; published_at?: string }>(
    `https://api.github.com/repos/${plugin.repo}/releases/latest`,
    signal,
  );
  if (release.ok) {
    const body = release.body;
    if (typeof body.tag_name !== "string") {
      return { ok: false, failure: { kind: "invalid", message: "官方 Release 缺少 tag 名称" }, checkedAt: Date.now() };
    }
    return {
      ok: true,
      checkedAt: Date.now(),
      latest: {
        ref: body.tag_name,
        date: body.published_at?.slice(0, 10),
        url: typeof body.html_url === "string"
          ? body.html_url
          : plugin.repoUrl + "/releases/tag/" + body.tag_name,
      },
    };
  }
  if (release.failure.kind !== "not-found") {
    return { ok: false, failure: release.failure, checkedAt: Date.now() };
  }
  const tags = await requestJson<Array<{ name?: string }>>(
    `https://api.github.com/repos/${plugin.repo}/tags`,
    signal,
  );
  if (!tags.ok) return { ok: false, failure: tags.failure, checkedAt: Date.now() };
  const tag = Array.isArray(tags.body) ? tags.body[0]?.name : undefined;
  if (typeof tag !== "string") {
    return { ok: false, failure: { kind: "invalid", message: "官方 tag 列表为空或格式异常" }, checkedAt: Date.now() };
  }
  return {
    ok: true,
    checkedAt: Date.now(),
    latest: { ref: tag, url: plugin.repoUrl + "/releases/tag/" + tag },
  };
}

/** 官方版本检测：commit 口径走 main 最新提交，tag 口径走 Release / tag 兜底。
 *  native 形态没有上游仓库——面板不应对它调用本函数；兜底给可解释失败。 */
export async function checkUpstream(plugin: VendorPluginInfo): Promise<UpstreamCheckResult> {
  if (plugin.kind === "native") {
    return {
      ok: false,
      failure: { kind: "invalid", message: "本土插件随 gaea 本体发版，无上游版本可检测" },
      checkedAt: Date.now(),
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    return plugin.scheme === "commit"
      ? await checkCommit(plugin, controller.signal)
      : await checkTag(plugin, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** 上游是否落后：commit 口径=当前 SHA 是官方 SHA 的前缀；tag 口径=去 v 后不等。 */
export function isBehind(plugin: VendorPluginInfo, latest: UpstreamLatest): boolean {
  if (plugin.scheme === "commit") return !latest.ref.startsWith(plugin.current);
  const norm = (v: string): string => v.replace(/^v/i, "");
  return norm(latest.ref) !== norm(plugin.current);
}

/** GitHub compare 页：从当前锁定 ref 到官方最新 ref。 */
export function compareUrlOf(plugin: VendorPluginInfo, latest: UpstreamLatest): string {
  return `${plugin.repoUrl}/compare/${encodeURIComponent(plugin.currentRef)}...${encodeURIComponent(latest.ref)}`;
}
