import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, UIEvent } from "react";
import {
  BookOpen, Check, ChevronRight, Clock, Download, FileText, List, ListTree,
  Maximize2, Minimize2, RefreshCw, Search, Smartphone, X,
} from "../icons";
import { app } from "../lib/bridge";
import { subscribe } from "../../events";
import { saveExportBlob } from "../lib/saveFile";
import { Markdown } from "./Markdown";
import { WenxueHubEmpty, WenxueHubFrame } from "./WenxueHubFrame";
import type { WenxueLanReaderStatus } from "../lib/bridge/wenxue";
import {
  countWords, markdownHeadings, readingMinutes, withoutLeadingH1,
} from "./wenxueHubUtils";
import type { ChapterImage } from "../lib/types/files";
import {
  loadReadingProgress,
  saveReadingChapter,
  saveReadingPosition,
} from "../lib/readingProgress";

// WenxueReadingHub — 文学板块「阅读」标签页。
// 数据面仍是工作空间「定稿」目录，不新增持久化格式。UI 从原来的双栏文件
// 浏览器升级为阅读室：章节目录、书页正文、章内导航与阅读偏好三层分工。
// agent 通过 wenxue_final_write 入库后，gaea-wenxue-filetree 通道会触发重载。

interface ReadingChapter {
  path: string;
  name: string;
  number: number;
  title: string;
  words: number;
}

const DIR_CANDIDATES = ["定稿", "final", "finalized"];

// LAN 防火墙放行命令（2026-12-11 实弹：无放行规则时手机必超时，本机回环自
// 测一切正常；管理员一次运行永久生效，面板检测到未放行时展示+复制）。
const LAN_FW_COMMAND =
  'netsh advfirewall firewall add rule name="gaea-lan-reader" dir=in action=allow protocol=TCP localport=18130';

// 阅读排版偏好（2026-11-23 用户拍板：字体可选/字号滑动改/首字不放大）。
// 字体全部走系统自带栈（Windows 优先），默认档沿用书宋 --wx-serif；
// 偏好存 localStorage（键名空间化，读写失败静默回默认）。
const READING_FONTS = [
  { key: "default", label: "书宋 · 默认", stack: "var(--wx-serif)" },
  { key: "song", label: "宋体", stack: '"SimSun", "Songti SC", "Noto Serif CJK SC", serif' },
  { key: "yahei", label: "雅黑", stack: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif' },
  { key: "kai", label: "楷体", stack: '"KaiTi", "Kaiti SC", "STKaiti", serif' },
  { key: "fangsong", label: "仿宋", stack: '"FangSong", "Fangsong SC", "STFangsong", serif' },
] as const;

type ReadingFontKey = (typeof READING_FONTS)[number]["key"];

const READING_BACKGROUNDS = [
  { key: "auto", label: "跟随主题" },
  { key: "paper", label: "纸白" },
  { key: "mist", label: "雾灰" },
  { key: "night", label: "夜墨" },
] as const;

type ReadingBackgroundKey = (typeof READING_BACKGROUNDS)[number]["key"];

const READING_SIZE_MIN = 14;
const READING_SIZE_MAX = 24;
const READING_LEADING_MIN = 1.62;
const READING_LEADING_MAX = 2.2;
const READING_LEADING_DEFAULT = 1.9;
const READING_MEASURE_MIN = 30;
const READING_MEASURE_MAX = 48;
const READING_MEASURE_DEFAULT = 40;
const READING_PREFS_KEY = "gaea.wenxue.reading.prefs";

interface ReadingPrefs {
  fontSize: number;
  fontKey: ReadingFontKey;
  lineHeight: number;
  lineWidth: number;
  hideToc: boolean;
  background: ReadingBackgroundKey;
}

function clampReadingSize(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 18;
  return Math.min(READING_SIZE_MAX, Math.max(READING_SIZE_MIN, Math.round(n)));
}

function clampReadingLeading(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return READING_LEADING_DEFAULT;
  return Math.min(
    READING_LEADING_MAX,
    Math.max(READING_LEADING_MIN, Math.round(n * 100) / 100),
  );
}

function clampReadingMeasure(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return READING_MEASURE_DEFAULT;
  return Math.min(READING_MEASURE_MAX, Math.max(READING_MEASURE_MIN, Math.round(n)));
}

function loadReadingPrefs(): ReadingPrefs {
  const fallback: ReadingPrefs = {
    fontSize: 18,
    fontKey: "default",
    lineHeight: READING_LEADING_DEFAULT,
    lineWidth: READING_MEASURE_DEFAULT,
    hideToc: false,
    background: "auto",
  };
  try {
    const raw = localStorage.getItem(READING_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ReadingPrefs>;
    const font = READING_FONTS.find((f) => f.key === parsed.fontKey);
    const background = READING_BACKGROUNDS.find((item) => item.key === parsed.background);
    return {
      fontSize: clampReadingSize(parsed.fontSize),
      fontKey: font ? font.key : "default",
      lineHeight: clampReadingLeading(parsed.lineHeight),
      lineWidth: clampReadingMeasure(parsed.lineWidth),
      hideToc: parsed.hideToc === true,
      background: background ? background.key : "auto",
    };
  } catch {
    return fallback;
  }
}

function readingFontStack(key: ReadingFontKey): string {
  return READING_FONTS.find((f) => f.key === key)?.stack ?? READING_FONTS[0].stack;
}

function parseChapterName(name: string): { number: number; title: string } {
  const stem = name.replace(/\.(md|markdown|txt)$/i, "");
  const m = stem.match(/^(\d+)[-_\s.：:]*(.*)$/);
  if (m) return { number: parseInt(m[1], 10), title: m[2].trim() || stem };
  return { number: 0, title: stem };
}

function chapterLabel(chapter: ReadingChapter): string {
  if (chapter.number > 0) return `第${chapter.number}章`;
  return chapter.title.includes("序") ? "序" : "章";
}

function safeExportName(value: string): string {
  const printable = Array.from(value).filter((char) => char.charCodeAt(0) > 31).join("");
  const cleaned = printable.replace(/[<>:"/\\|?*]/g, "_").replace(/[.\s]+$/g, "").trim();
  return cleaned || "章节";
}

function markdownToPlainText(source: string): string {
  return withoutLeadingH1(source.replace(/\r\n?/g, "\n"))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~`]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function WenxueReadingHub() {
  const [dirRel, setDirRel] = useState("");
  const [chapters, setChapters] = useState<ReadingChapter[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [body, setBody] = useState("");
  // fb 批 P1-2：章节插图关联（front-matter 声明 + 同章号自动配对），正文下方渲染。
  const [chapterImages, setChapterImages] = useState<ChapterImage[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [bookTitle, setBookTitle] = useState("当前作品");
  const [bookId, setBookId] = useState("当前作品");
  const [tocQuery, setTocQuery] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState(false);
  const [bulkNotice, setBulkNotice] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [prefs, setPrefs] = useState<ReadingPrefs>(loadReadingPrefs);
  const [scrollPct, setScrollPct] = useState(0);
  const loadToken = useRef(0);
  const readToken = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const tocRef = useRef<HTMLElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const bookIdRef = useRef(bookId);
  const restoredBookRef = useRef("");
  const pendingScrollRestoreRef = useRef<{ path: string; top: number; ratio: number } | null>(null);
  const latestPositionRef = useRef({ path: "", top: 0, ratio: 0 });
  const scrollSaveTimerRef = useRef(0);

  const load = useCallback(async () => {
    const token = ++loadToken.current;
    setLoading(true);
    setError("");
    try {
      const rootEntries = await app.ListDir("");
      let dir = "";
      for (const cand of DIR_CANDIDATES) {
        if (rootEntries.some((e) => e.isDir && e.name === cand)) {
          dir = cand;
          break;
        }
      }
      setDirRel(dir);
      if (!dir) {
        setChapters([]);
        setSelected("");
        setBody("");
        return;
      }
      const entries = await app.ListDir(dir);
      const rows: ReadingChapter[] = [];
      for (const e of entries) {
        if (e.isDir || !/\.(md|markdown|txt)$/i.test(e.name)) continue;
        const rel = `${dir}/${e.name}`;
        const tf = await app.GaeaReadTextFile(rel);
        const { number, title } = parseChapterName(e.name);
        rows.push({ path: rel, name: e.name, number, title, words: countWords(tf.text) });
      }
      rows.sort((a, b) => (a.number !== b.number
        ? a.number - b.number
        : a.name.localeCompare(b.name, "zh-Hans-CN")));
      if (token !== loadToken.current) return;
      setChapters(rows);
      setSelected((cur) => (rows.some((r) => r.path === cur) ? cur : rows[0]?.path ?? ""));
    } catch (err) {
      if (token === loadToken.current) {
        setChapters([]);
        setSelected("");
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (token === loadToken.current) setLoading(false);
    }
  }, []);

  const readChapter = useCallback(async (path: string) => {
    const token = ++readToken.current;
    setReading(true);
    setError("");
    try {
      const tf = await app.GaeaReadTextFile(path);
      if (token === readToken.current) setBody(tf.text);
      // fb 批 P1-2：插图关联随正文装载（失败=无图如实，不挡正文）。
      let imgs: ChapterImage[] = [];
      try {
        const view = await app.ChapterImages(path);
        imgs = (view?.images ?? []).filter((im) => typeof im?.rel === "string" && im.rel !== "");
      } catch { /* 关联面不可用：无图呈现 */ }
      if (token !== readToken.current) return;
      setChapterImages(imgs);
      const urls: Record<string, string> = {};
      await Promise.all(imgs.map(async (im) => {
        try {
          const pr = await app.Preview(im.rel);
          if (pr?.kind === "image" && pr.dataUrl) urls[im.rel] = pr.dataUrl;
        } catch { /* 单图失败占位呈现 */ }
      }));
      if (token !== readToken.current) return;
      setImageUrls(urls);
    } catch (err) {
      if (token === readToken.current) {
        setBody("");
        setChapterImages([]);
        setError(err instanceof Error ? err.message : "章节读取失败");
      }
    } finally {
      if (token === readToken.current) setReading(false);
    }
  }, []);

  useEffect(() => {
    if (!selected) {
      setBody("");
      return;
    }
    const saved = loadReadingProgress(bookIdRef.current);
    const position = saved?.positions[selected];
    pendingScrollRestoreRef.current = position
      ? { path: selected, top: position.top, ratio: position.ratio }
      : { path: selected, top: 0, ratio: 0 };
    void readChapter(selected);
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      setScrollPct(0);
    });
    return () => {
      window.clearTimeout(scrollSaveTimerRef.current);
      const latest = latestPositionRef.current;
      if (latest.path && bookIdRef.current) {
        saveReadingPosition(bookIdRef.current, latest.path, latest.top, latest.ratio);
      }
    };
  }, [readChapter, selected]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const handler = () => { void load(); };
    window.addEventListener("wenxue:workspace-changed", handler);
    return () => window.removeEventListener("wenxue:workspace-changed", handler);
  }, [load]);

  useEffect(() => {
    return subscribe("gaea-wenxue-filetree", (payload) => {
      const paths = (payload as { paths?: unknown } | null)?.paths;
      if (!Array.isArray(paths)) return;
      const hit = paths.some((p) =>
        typeof p === "string"
        && DIR_CANDIDATES.some((dir) => p.replaceAll("\\", "/").startsWith(`${dir}/`)),
      );
      if (hit) void load();
    });
  }, [load]);

  useEffect(() => {
    let live = true;
    const meta = (app as typeof app & { WenxueMeta?: () => Promise<{ cwd?: string }> }).WenxueMeta;
    if (typeof meta === "function") {
      void meta()
        .then((value) => {
          const cwd = value?.cwd?.replaceAll("\\", "/").replace(/\/+$/g, "").trim();
          const name = cwd?.split("/").filter(Boolean).pop();
          if (live && name) {
            setBookTitle(name);
            setBookId(cwd || name);
          }
        })
        .catch(() => {});
    }
    return () => { live = false; };
  }, []);

  useEffect(() => {
    bookIdRef.current = bookId;
  }, [bookId]);

  useEffect(() => {
    if (!bookId || chapters.length === 0 || restoredBookRef.current === bookId) return;
    restoredBookRef.current = bookId;
    const saved = loadReadingProgress(bookId);
    if (saved?.lastPath && chapters.some((chapter) => chapter.path === saved.lastPath)) {
      setSelected(saved.lastPath);
    }
  }, [bookId, chapters]);

  useEffect(() => {
    if (!bookId || !selected || restoredBookRef.current !== bookId) return;
    saveReadingChapter(bookId, selected);
  }, [bookId, selected]);

  useEffect(() => {
    const paths = new Set(chapters.map((chapter) => chapter.path));
    setSelectedPaths((previous) => {
      const next = new Set([...previous].filter((path) => paths.has(path)));
      return next.size === previous.size ? previous : next;
    });
  }, [chapters]);

  // LAN 手机阅读（2026-12-11）：扫码同网读当前书定稿。挂载即取一次状态
  //（分享跨标签页常驻，回页可见）；错误落 lanError 面板内展示。绑定存在性
  // 守卫照 WenxueMeta 先例（旧 mock/宿主面可能没有这三方法）。
  const [lanReader, setLanReader] = useState<WenxueLanReaderStatus>(
    { running: false, book: "", port: "", token: "", urls: [], qr: "", firewallOpen: true },
  );
  const [lanPanel, setLanPanel] = useState(false);
  const [lanBusy, setLanBusy] = useState(false);
  const [lanError, setLanError] = useState("");
  useEffect(() => {
    const status = (app as Partial<typeof app>).WenxueLanReaderStatus;
    if (typeof status !== "function") return;
    void status.call(app).then(setLanReader).catch(() => {});
  }, []);
  const toggleLanReader = useCallback(async () => {
    const start = (app as Partial<typeof app>).WenxueLanReaderStart;
    const stop = (app as Partial<typeof app>).WenxueLanReaderStop;
    if (typeof start !== "function" || typeof stop !== "function") {
      setLanError("当前宿主不支持 LAN 阅读（绑定面缺失）");
      return;
    }
    setLanBusy(true);
    setLanError("");
    try {
      if (lanReader.running) {
        await stop.call(app);
        setLanReader({ running: false, book: "", port: "", token: "", urls: [], qr: "", firewallOpen: true });
      } else {
        setLanReader(await start.call(app));
      }
    } catch (err) {
      setLanError(err instanceof Error ? err.message : String(err));
    } finally {
      setLanBusy(false);
    }
  }, [lanReader.running]);

  const idx = chapters.findIndex((c) => c.path === selected);
  const current = idx >= 0 ? chapters[idx] : undefined;
  const fontSize = prefs.fontSize;
  const fontKey = prefs.fontKey;
  const lineHeight = prefs.lineHeight;
  const lineWidth = prefs.lineWidth;
  const fontLabel = READING_FONTS.find((f) => f.key === fontKey)?.label ?? READING_FONTS[0].label;

  // 排版偏好持久化：字号/字体跨重启保留（读写失败静默——隐私模式等场景）。
  useEffect(() => {
    try {
      localStorage.setItem(READING_PREFS_KEY, JSON.stringify(prefs));
    } catch { /* 忽略持久化失败 */ }
  }, [prefs]);

  const totalWords = useMemo(() => chapters.reduce((sum, c) => sum + c.words, 0), [chapters]);
  const displayBody = useMemo(() => withoutLeadingH1(body), [body]);

  useEffect(() => {
    if (reading || !selected) return;
    const pending = pendingScrollRestoreRef.current;
    if (!pending || pending.path !== selected) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (!el || pendingScrollRestoreRef.current !== pending) return;
        const max = Math.max(0, el.scrollHeight - el.clientHeight);
        const top = max > 0
          ? Math.min(max, Math.max(0, pending.ratio * max))
          : Math.max(0, pending.top);
        el.scrollTop = top;
        latestPositionRef.current = {
          path: selected,
          top,
          ratio: max > 0 ? top / max : 0,
        };
        setScrollPct(Math.round(latestPositionRef.current.ratio * 100));
        pendingScrollRestoreRef.current = null;
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [displayBody, imageUrls, reading, selected]);

  const headings = useMemo(
    () => markdownHeadings(displayBody).filter((h) => h.level <= 3),
    [displayBody],
  );
  const filteredChapters = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter((c) => `${c.number} ${c.title} ${c.name}`.toLowerCase().includes(q));
  }, [chapters, tocQuery]);
  const bookProgress = chapters.length === 0
    ? 0
    : Math.round(((Math.max(0, idx) + (current ? 1 : 0)) / chapters.length) * 100);

  const toggleFocusMode = () => {
    setTocOpen(false);
    setInspectorOpen(false);
    setSettingsOpen(false);
    setFocusMode((value) => !value);
  };

  const toggleTocVisibility = useCallback(() => {
    setTocOpen((open) => !open);
    setPrefs((current) => ({ ...current, hideToc: !current.hideToc }));
  }, []);

  const jump = useCallback((delta: number) => {
    const next = chapters[idx + delta];
    if (next) setSelected(next.path);
  }, [chapters, idx]);

  const toggleBulkMode = () => {
    setBulkMode((enabled) => {
      if (enabled) {
        setSelectedPaths(new Set());
        setBulkNotice("");
        setBulkError("");
      }
      return !enabled;
    });
  };

  const toggleChapterSelection = (path: string) => {
    setSelectedPaths((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const selectFilteredChapters = () => {
    setSelectedPaths((previous) => {
      const next = new Set(previous);
      for (const chapter of filteredChapters) next.add(chapter.path);
      return next;
    });
  };

  const clearChapterSelection = () => setSelectedPaths(new Set());

  const exportSelectedChapters = async () => {
    const rows = chapters.filter((chapter) => selectedPaths.has(chapter.path));
    if (rows.length === 0) return;
    setExporting(true);
    setBulkNotice("");
    setBulkError("");
    try {
      const parts: string[] = [];
      for (const chapter of rows) {
        const file = await app.GaeaReadTextFile(chapter.path);
        const bodyText = markdownToPlainText(file.text);
        parts.push(`${chapterLabel(chapter)} ${chapter.title}${bodyText ? `\n\n${bodyText}` : ""}`);
      }
      const filename = `${safeExportName(bookTitle)}-${rows.length}章.txt`;
      const saved = await saveExportBlob(
        new Blob([`\uFEFF${parts.join("\n\n\n")}\n`], { type: "text/plain;charset=utf-8" }),
        filename,
      );
      setBulkNotice(saved ? `已按章节顺序导出 ${rows.length} 章：${filename}` : "已取消导出");
    } catch (err) {
      setBulkError(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
    const next = Math.round(ratio * 100);
    setScrollPct((prev) => (Math.abs(prev - next) >= 1 ? next : prev));
    if (!selected) return;
    const top = el.scrollTop;
    latestPositionRef.current = { path: selected, top, ratio };
    window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      if (!bookIdRef.current) return;
      saveReadingPosition(bookIdRef.current, selected, top, ratio);
    }, 180);
  };

  const jumpToHeading = (headingIndex: number) => {
    const nodes = paperRef.current?.querySelectorAll<HTMLElement>(
      ".wx-reading-prose .md h1, .wx-reading-prose .md h2, .wx-reading-prose .md h3",
    );
    nodes?.[headingIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!settingsRef.current?.contains(event.target as Node)) setSettingsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [settingsOpen]);

  useEffect(() => {
    if (!tocOpen && !inspectorOpen && !settingsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setTocOpen(false);
      setInspectorOpen(false);
      setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectorOpen, settingsOpen, tocOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      if ((event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      jump(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [jump]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if ((event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "[") {
        event.preventDefault();
        toggleTocVisibility();
      } else if (event.key === "]") {
        event.preventDefault();
        setInspectorOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleTocVisibility]);

  useEffect(() => {
    if (!selected) return;
    const frame = requestAnimationFrame(() => {
      tocRef.current
        ?.querySelector<HTMLElement>('[data-reading-active="true"]')
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  return (
    <WenxueHubFrame
      tone="reading"
      eyebrow="书稿阅读"
      title={bookTitle}
      description="目录随时可收，正文保持专注。字体、字号与行距都按你的阅读习惯保存。"
      hideMasthead
      metrics={[]}
    >
      {lanPanel && (
        <div
          data-testid="wenxue-lan-reader-panel"
          className="absolute right-5 top-14 z-50 w-72 block rounded-md border border-border-soft bg-bg-elev-2 shadow-lg p-3 text-left"
        >
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-medium">分享到手机</p>
            <button
              type="button"
              className="text-[12px] text-fg-faint hover:text-fg"
              onClick={() => setLanPanel(false)}
              aria-label="收起手机阅读面板"
            >
              ✕
            </button>
          </div>
          {lanReader.running ? (
            <>
              {lanReader.qr && (
                <img src={lanReader.qr} alt="手机扫码阅读" className="mx-auto my-2 w-40 rounded" />
              )}
              <p className="text-[11px] leading-relaxed text-fg-faint">
                同一 Wi-Fi 下扫码，或访问：
              </p>
              {lanReader.urls.map((url) => (
                <p key={url} className="select-all break-all text-[11px]">{url}</p>
              ))}
              {!lanReader.firewallOpen && (
                <div
                  className="mt-2 rounded border p-2 text-[11px] leading-relaxed"
                  style={{ borderColor: "var(--err)", color: "var(--err)" }}
                  data-testid="wenxue-lan-firewall-warn"
                >
                  防火墙未放行——手机会连不上（本机能开不代表手机可达）。允许防火墙弹窗，
                  或以管理员运行下方命令后重试：
                  <code className="mt-1 block break-all text-fg-dim" style={{ color: "inherit" }}>
                    {LAN_FW_COMMAND}
                  </code>
                  <button
                    type="button"
                    className="mt-1 rounded border border-border-soft px-2 py-0.5 text-[11px] hover:bg-bg-soft"
                    onClick={() => void navigator.clipboard?.writeText(LAN_FW_COMMAND).catch(() => {})}
                  >
                    复制命令
                  </button>
                </div>
              )}
              <button
                type="button"
                className="mt-2 w-full rounded border border-border-soft px-2 py-1 text-[12px] hover:bg-bg-soft"
                onClick={() => void toggleLanReader()}
                disabled={lanBusy}
                data-testid="wenxue-lan-reader-stop"
              >
                {lanBusy ? "停止中…" : "停止分享"}
              </button>
            </>
          ) : (
            <>
              <p className="text-[11px] leading-relaxed text-fg-faint">
                在手机浏览器读当前书定稿（同一局域网）。开启后本机 18130 端口带
                随机令牌对外只读；首次使用如弹 Windows 防火墙请选「允许」。
              </p>
              <button
                type="button"
                className="mt-2 w-full rounded border border-border-soft px-2 py-1 text-[12px] hover:bg-bg-soft"
                onClick={() => void toggleLanReader()}
                disabled={lanBusy}
                data-testid="wenxue-lan-reader-start"
              >
                {lanBusy ? "开启中…" : "开启分享（扫码阅读）"}
              </button>
            </>
          )}
          {lanError && <p className="mt-2 text-[11px]" style={{ color: "var(--err)" }}>{lanError}</p>}
        </div>
      )}
      <div
        className={`wx-reading${focusMode ? " is-focus" : ""}${tocOpen ? " is-toc-open" : ""}${prefs.hideToc ? " is-toc-collapsed" : ""}${inspectorOpen ? " is-inspector-open" : ""}`}
        data-reading-surface={prefs.background}
        data-testid="wenxue-reading-hub"
      >
        <div className="wx-reading__workspace">
          <aside className="wx-reading__toc" aria-label="定稿目录" ref={tocRef}>
            <div className="wx-reading__book">
              <span className="wx-reading__book-mark" aria-hidden>书</span>
              <div className="wx-reading__book-copy">
                <p>
                  {chapters.length
                    ? `定稿 · ${chapters.length} 章 · ${totalWords.toLocaleString("zh-CN")} 字`
                    : "定稿 · 待入库"}
                </p>
                <h2 title={bookTitle}>{bookTitle}</h2>
              </div>
              <button
                type="button"
                className="wx-reading__toc-close"
                onClick={() => setTocOpen(false)}
                aria-label="关闭目录"
              >
                <X size={14} aria-hidden />
              </button>
            </div>

            <div className="wx-reading__toc-tools">
              <div className="wx-hub-search">
                <Search size={12} aria-hidden />
                <input
                  value={tocQuery}
                  onChange={(event) => setTocQuery(event.target.value)}
                  placeholder="查找章节…"
                  aria-label="查找章节"
                />
                <button
                  type="button"
                  className="wx-hub-search__action"
                  onClick={() => void load()}
                  title="刷新定稿目录"
                  aria-label="刷新定稿目录"
                >
                  <RefreshCw size={11} />
                </button>
              </div>
            </div>
            <div className="wx-reading__bulkbar">
              <button
                type="button"
                className={`wx-reading__bulk-toggle${bulkMode ? " is-active" : ""}`}
                onClick={toggleBulkMode}
                aria-pressed={bulkMode}
              >
                {bulkMode ? "退出批量" : "批量导出"}
              </button>
              {bulkMode && (
                <>
                  <span className="wx-reading__bulk-count">已选 {selectedPaths.size}</span>
                  <button type="button" onClick={selectFilteredChapters}>全选</button>
                  <button type="button" onClick={clearChapterSelection} disabled={selectedPaths.size === 0}>
                    清空
                  </button>
                  <button
                    type="button"
                    className="wx-reading__bulk-export"
                    onClick={() => void exportSelectedChapters()}
                    disabled={selectedPaths.size === 0 || exporting}
                  >
                    <Download size={11} aria-hidden />
                    {exporting ? "导出中" : "TXT"}
                  </button>
                </>
              )}
            </div>
            {(bulkNotice || bulkError) && (
              <p
                className={`wx-reading__bulk-notice${bulkError ? " is-error" : ""}`}
                role={bulkError ? "alert" : "status"}
              >
                {bulkError || bulkNotice}
              </p>
            )}

            <div
              className="wx-reading__chapters"
              role="listbox"
              aria-label="章节目录"
              aria-multiselectable={bulkMode}
            >
              {loading ? (
                <div className="px-2 py-8 text-center text-[11px] text-fg-faint">读取定稿目录中…</div>
              ) : filteredChapters.length === 0 ? (
                <div className="px-3 py-8 text-center text-[10.5px] leading-relaxed text-fg-faint">
                  {chapters.length === 0 ? "定稿目录暂时为空。" : "没有匹配的章节。"}
                </div>
              ) : (
                filteredChapters.map((chapter) => {
                  const active = chapter.path === selected;
                  const checked = selectedPaths.has(chapter.path);
                  return (
                    <button
                      key={chapter.path}
                      type="button"
                      role="option"
                      aria-selected={bulkMode ? checked : active}
                      data-testid={`wenxue-reading-item-${chapter.number || chapter.name}`}
                      data-reading-active={active ? "true" : undefined}
                      className={`wx-reading__chapter${bulkMode ? " is-selecting" : ""}${active ? " is-current" : ""}`}
                      onClick={() => {
                        if (bulkMode) {
                          toggleChapterSelection(chapter.path);
                          return;
                        }
                        setSelected(chapter.path);
                        setTocOpen(false);
                      }}
                    >
                      {bulkMode && (
                        <span className="wx-reading__chapter-check" aria-hidden>
                          {checked && <Check size={10} />}
                        </span>
                      )}
                      <span className="wx-reading__chapter-no">{chapterLabel(chapter)}</span>
                      <span className="wx-reading__chapter-title">{chapter.title}</span>
                      <span className="wx-reading__chapter-words">{chapter.words}</span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="wx-reading__toc-foot">
              <div className="wx-reading__toc-progress-copy">
                <span>{current ? `第 ${idx + 1} / ${chapters.length} 章` : "等待定稿"}</span>
                <span>{bookProgress}%</span>
              </div>
              <div className="wx-reading__toc-progress" aria-hidden>
                <span style={{ width: `${bookProgress}%` }} />
              </div>
            </div>
          </aside>
          {tocOpen && (
            <button
              type="button"
              className="wx-reading__toc-scrim"
              aria-label="关闭目录"
              onClick={() => setTocOpen(false)}
            />
          )}

          <main className="wx-reading__main">
            {error && (
              <div className="wx-reading__error" role="alert">
                读取失败：{error}
                <button type="button" className="wx-hub-icon-btn ml-2" onClick={() => selected && void readChapter(selected)}>
                  重试
                </button>
              </div>
            )}

            {current ? (
              <>
                <div className="wx-reading__topline">
                  <button
                    type="button"
                    className={`wx-reading__icon-button wx-reading__toc-toggle${prefs.hideToc ? " is-active" : ""}`}
                    onClick={toggleTocVisibility}
                    title={prefs.hideToc ? "显示目录" : "隐藏目录"}
                    aria-label="显示或隐藏目录"
                    aria-pressed={prefs.hideToc}
                  >
                    <BookOpen size={15} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="wx-reading__icon-button"
                    onClick={() => jump(-1)}
                    disabled={idx <= 0}
                    title="上一章"
                    aria-label="上一章"
                  >
                    <ChevronRight size={12} style={{ transform: "rotate(180deg)" }} />
                  </button>
                  <div className="wx-reading__topline-copy">
                    <p>{bookTitle}</p>
                    <span>{chapterLabel(current)} · 第 {idx + 1} / {chapters.length} 章</span>
                  </div>
                  <button
                    type="button"
                    className="wx-reading__tool-button"
                    onClick={() => setInspectorOpen((open) => !open)}
                    aria-label="章内导航"
                    aria-expanded={inspectorOpen}
                    title="章内导航与本章信息"
                  >
                    <List size={14} aria-hidden />
                    <span>导航</span>
                  </button>
                  <div className="wx-reading__settings-anchor" ref={settingsRef}>
                    <button
                      type="button"
                      className="wx-reading__tool-button wx-reading__type-button"
                      onClick={() => setSettingsOpen((open) => !open)}
                      aria-label="阅读设置"
                      aria-expanded={settingsOpen}
                      title="字体、字号与行距"
                    >
                      <span className="wx-reading__aa" aria-hidden>Aa</span>
                      <span>{fontSize}</span>
                    </button>
                    {settingsOpen && (
                      <div className="wx-reading__settings" role="dialog" aria-label="阅读设置">
                        <div className="wx-reading__settings-head">
                          <div>
                            <strong>阅读设置</strong>
                            <span>自动保存</span>
                          </div>
                          <button
                            type="button"
                            className="wx-reading__icon-button"
                            onClick={() => setSettingsOpen(false)}
                            aria-label="关闭阅读设置"
                          >
                            <X size={13} aria-hidden />
                          </button>
                        </div>
                        <label className="wx-reading__setting-row">
                          <span>字体</span>
                          <select
                            className="wx-reading__fontselect"
                            value={fontKey}
                            onChange={(event) => setPrefs((p) => ({
                              ...p,
                              fontKey: event.target.value as ReadingFontKey,
                            }))}
                            aria-label="正文字体"
                          >
                            {READING_FONTS.map((font) => (
                              <option key={font.key} value={font.key}>{font.label}</option>
                            ))}
                          </select>
                        </label>
                        <div className="wx-reading__setting-row wx-reading__surface-row">
                          <span>背景</span>
                          <div className="wx-reading__surfaces" role="radiogroup" aria-label="阅读背景">
                            {READING_BACKGROUNDS.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                role="radio"
                                aria-checked={prefs.background === item.key}
                                className={`wx-reading__surface-option is-${item.key}`}
                                onClick={() => setPrefs((current) => ({
                                  ...current,
                                  background: item.key,
                                }))}
                                title={item.label}
                              >
                                <span
                                  className="wx-reading__surface-swatch"
                                  aria-hidden
                                />
                                <span>{item.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <label className="wx-reading__setting-row">
                          <span>字号</span>
                          <output title={`当前 ${fontSize}px`}>{fontSize}px</output>
                          <input
                            type="range"
                            className="wx-reading__sizeslider"
                            min={READING_SIZE_MIN}
                            max={READING_SIZE_MAX}
                            step={1}
                            value={fontSize}
                            onChange={(event) => setPrefs((p) => ({
                              ...p,
                              fontSize: clampReadingSize(event.target.value),
                            }))}
                            aria-label="正文字号"
                            title={`正文字号 ${fontSize}px`}
                          />
                        </label>
                        <label className="wx-reading__setting-row">
                          <span>行距</span>
                          <output title={`当前行距 ${lineHeight.toFixed(2)}`}>{lineHeight.toFixed(2)}</output>
                          <input
                            type="range"
                            className="wx-reading__sizeslider"
                            min={READING_LEADING_MIN}
                            max={READING_LEADING_MAX}
                            step={0.02}
                            value={lineHeight}
                            onChange={(event) => setPrefs((p) => ({
                              ...p,
                              lineHeight: clampReadingLeading(event.target.value),
                            }))}
                            aria-label="正文行距"
                          />
                        </label>
                        <label className="wx-reading__setting-row">
                          <span>版心</span>
                          <output title={`当前版心 ${lineWidth}em`}>{lineWidth}em</output>
                          <input
                            type="range"
                            className="wx-reading__sizeslider"
                            min={READING_MEASURE_MIN}
                            max={READING_MEASURE_MAX}
                            step={1}
                            value={lineWidth}
                            onChange={(event) => setPrefs((current) => ({
                              ...current,
                              lineWidth: clampReadingMeasure(event.target.value),
                            }))}
                            aria-label="正文版心宽度"
                          />
                        </label>
                        <p className="wx-reading__settings-hint">
                          Ctrl + 滚轮缩放窗口，Ctrl + 0 还原；Alt + ←/→ 翻章。
                        </p>
                        <p className="wx-reading__settings-hint">
                          长时间阅读建议纸白或雾灰，字号 18–20px。
                        </p>
                      </div>
                    )}
                  </div>
                  <span className="wx-reading__tool-divider" aria-hidden />
                  <button
                    type="button"
                    className="wx-reading__icon-button"
                    onClick={() => void load()}
                    title="同步定稿"
                    aria-label="同步定稿"
                  >
                    <RefreshCw size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={`wx-reading__icon-button${focusMode ? " is-active" : ""}`}
                    onClick={toggleFocusMode}
                    title={focusMode ? "退出专注阅读" : "专注阅读"}
                    aria-label={focusMode ? "退出专注阅读" : "专注阅读"}
                    aria-pressed={focusMode}
                  >
                    {focusMode
                      ? <Minimize2 size={14} aria-hidden />
                      : <Maximize2 size={14} aria-hidden />}
                  </button>
                  <button
                    type="button"
                    className={`wx-reading__icon-button${lanReader.running ? " is-active" : ""}`}
                    onClick={() => setLanPanel((open) => !open)}
                    title={lanReader.running ? "手机阅读中" : "手机阅读"}
                    aria-label={lanReader.running ? "手机阅读中" : "手机阅读"}
                    aria-expanded={lanPanel}
                  >
                    <Smartphone size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="wx-reading__icon-button"
                    onClick={() => jump(1)}
                    disabled={idx < 0 || idx >= chapters.length - 1}
                    title="下一章"
                    aria-label="下一章"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
                <div
                  className="wx-reading__progress"
                  role="progressbar"
                  aria-label="本章阅读进度"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={scrollPct}
                >
                  <div className="wx-reading__progress-fill" style={{ width: `${scrollPct}%` }} />
                </div>
                <div className="wx-reading__scroll" ref={scrollRef} onScroll={handleScroll}>
                  <article className="wx-reading__paper" ref={paperRef}>
                    <header className="wx-reading__chapter-head">
                      <div className="wx-reading__chapter-kicker">
                        <span>{chapterLabel(current)}</span>
                        <span>{current.words.toLocaleString("zh-CN")} 字</span>
                        <span>约 {readingMinutes(current.words)} 分钟</span>
                      </div>
                      <h1>{current.title}</h1>
                      <div className="wx-reading__chapter-rule" aria-hidden />
                    </header>
                    <div
                      className="wx-reading-prose"
                      style={{
                        "--wx-reading-size": `${fontSize}px`,
                        "--wx-reading-leading": lineHeight,
                        "--wx-reading-measure": `${lineWidth}em`,
                        "--wx-reading-font": readingFontStack(fontKey),
                      } as CSSProperties}
                    >
                      {reading ? (
                        <div className="py-12 text-center text-[11px] text-fg-faint">正在铺开书页…</div>
                      ) : (
                        <Markdown text={displayBody} imageBasePath={current.path} />
                      )}
                      {chapterImages.length > 0 && (
                        <div className="mt-8 border-t border-border-soft pt-5" data-testid="reading-illustrations">
                          <div className="mb-3 text-[12px] text-fg-faint">
                            本章插图 · {chapterImages.length} 张
                            {chapterImages.some((im) => im.source === "auto") ? "（含同章号自动配对）" : "（front-matter 声明）"}
                          </div>
                          <div className="flex flex-col gap-5">
                            {chapterImages.map((im) => (
                              <figure key={im.rel} className="mx-auto max-w-full">
                                {imageUrls[im.rel] ? (
                                  <img
                                    src={imageUrls[im.rel]}
                                    alt={im.name}
                                    className="max-h-[70vh] max-w-full rounded-md border border-border-soft object-contain"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex h-40 items-center justify-center rounded-md border border-border-soft text-[11px] text-fg-faint">
                                    插图加载失败：{im.name}
                                  </div>
                                )}
                                <figcaption className="mt-1.5 text-center text-[11px] text-fg-faint">
                                  {im.name}
                                  {im.source === "auto" ? " · 同章号配对" : ""}
                                </figcaption>
                              </figure>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <footer className="wx-reading__chapter-end">
                      <span>本章完</span>
                      {idx < chapters.length - 1 && (
                        <button type="button" onClick={() => jump(1)}>
                          继续读下一章
                          <ChevronRight size={12} aria-hidden />
                        </button>
                      )}
                    </footer>
                  </article>
                </div>
              </>
            ) : (
              <WenxueHubEmpty
                icon={BookOpen}
                title={loading ? "正在检查定稿" : dirRel ? "定稿目录尚无章节" : "这部作品还没有定稿"}
                description={
                  loading
                    ? "正在读取当前小说的定稿目录。"
                    : dirRel
                      ? "把发布稿放进「定稿」目录，或让 agent 用 wenxue_final_write 入库。落盘后这里会自动同步。"
                      : "先在章节里完成正文，再把发布稿放进「定稿」目录。阅读室只收定稿，不混入草稿。"
                }
                action={(
                  <button type="button" className="wx-hub-action is-primary" onClick={() => void load()}>
                    <RefreshCw size={13} aria-hidden />
                    <span>重新检查定稿</span>
                  </button>
                )}
              />
            )}
          </main>

          {inspectorOpen && (
            <aside className="wx-reading__aux" aria-label="阅读辅助">
              <div className="wx-reading__aux-head">
                <div>
                  <span>本章</span>
                  <strong>阅读导航</strong>
                </div>
                <button
                  type="button"
                  className="wx-reading__icon-button"
                  onClick={() => setInspectorOpen(false)}
                  aria-label="关闭阅读导航"
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
              {current ? (
                <>
                  <section className="wx-reading__aux-card">
                    <h3>章节信息</h3>
                    <div className="wx-reading__aux-stats">
                      <div className="wx-reading__aux-stat">
                        <span>字数</span>
                        <strong>{current.words.toLocaleString("zh-CN")}</strong>
                      </div>
                      <div className="wx-reading__aux-stat">
                        <span>阅读</span>
                        <strong>{readingMinutes(current.words)} 分</strong>
                      </div>
                      <div className="wx-reading__aux-stat">
                        <span>章序</span>
                        <strong>{idx + 1}/{chapters.length}</strong>
                      </div>
                      <div className="wx-reading__aux-stat">
                        <span>小节</span>
                        <strong>{headings.length}</strong>
                      </div>
                    </div>
                  </section>

                  <section className="wx-reading__aux-card">
                    <h3><ListTree size={11} className="mr-1 inline" aria-hidden />章内导航</h3>
                    {headings.length > 0 ? (
                      <div className="wx-reading__outline">
                        {headings.map((heading, headingIndex) => (
                          <button
                            key={`${heading.title}-${headingIndex}`}
                            type="button"
                            style={{ "--wx-outline-level": heading.level } as CSSProperties}
                            onClick={() => jumpToHeading(headingIndex)}
                            title={heading.title}
                          >
                            {heading.title}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="wx-reading__aux-note">
                        本章没有小标题。连续正文更适合沉浸在书中阅读。
                      </p>
                    )}
                  </section>

                  <section className="wx-reading__aux-card">
                    <h3>当前排版</h3>
                    <p className="wx-reading__aux-note">
                      {fontLabel} · {fontSize}px · 行距 {lineHeight.toFixed(2)} · 版心 {lineWidth}em
                    </p>
                    <div className="wx-reading__aux-meta">
                      <Clock size={11} aria-hidden />
                      <span>章内 {scrollPct}%</span>
                      <FileText size={11} className="ml-auto" aria-hidden />
                      <span>全书 {bookProgress}%</span>
                    </div>
                  </section>
                </>
              ) : (
                <section className="wx-reading__aux-card">
                  <h3>阅读提示</h3>
                  <p className="wx-reading__aux-note">
                    定稿只承载发布版本。章节草稿、设定和角色卡保留在各自目录，阅读时不会被未定稿内容打断。
                  </p>
                </section>
              )}

              <div className="wx-reading__navline">
                <button
                  type="button"
                  className="wx-reading__nav-button"
                  onClick={() => jump(-1)}
                  disabled={idx <= 0}
                >
                  <ChevronRight size={12} style={{ transform: "rotate(180deg)" }} aria-hidden />
                  上一章
                </button>
                <button
                  type="button"
                  className="wx-reading__nav-button"
                  onClick={() => jump(1)}
                  disabled={idx < 0 || idx >= chapters.length - 1}
                >
                  下一章
                  <ChevronRight size={12} aria-hidden />
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>
    </WenxueHubFrame>
  );
}
