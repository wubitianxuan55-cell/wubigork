// Reading progress is deliberately local and small: one last chapter plus a
// clamped scroll position per visited chapter. It never participates in the
// agent context or semantic index.

const STORAGE_KEY = "gaea.wenxue.reading.progress.v1";
const MAX_BOOKS = 12;
const MAX_CHAPTERS_PER_BOOK = 600;

export interface ChapterReadingPosition {
  top: number;
  ratio: number;
  updatedAt: number;
}

export interface BookReadingProgress {
  lastPath: string;
  positions: Record<string, ChapterReadingPosition>;
  updatedAt: number;
}

type ProgressStore = Record<string, BookReadingProgress>;

function clamp01(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function nonNegative(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function readStore(): ProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressStore;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeStore(store: ProgressStore): void {
  try {
    const entries = Object.entries(store)
      .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_BOOKS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Quota or privacy-mode failures must never block reading.
  }
}

function normalizeBookProgress(value: unknown): BookReadingProgress | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Partial<BookReadingProgress>;
  const positions: Record<string, ChapterReadingPosition> = {};
  if (raw.positions && typeof raw.positions === "object" && !Array.isArray(raw.positions)) {
    for (const [path, position] of Object.entries(raw.positions)) {
      if (!path || !position || typeof position !== "object") continue;
      const p = position as Partial<ChapterReadingPosition>;
      positions[path] = {
        top: nonNegative(p.top),
        ratio: clamp01(p.ratio),
        updatedAt: nonNegative(p.updatedAt),
      };
    }
  }
  return {
    lastPath: typeof raw.lastPath === "string" ? raw.lastPath : "",
    positions,
    updatedAt: nonNegative(raw.updatedAt),
  };
}

export function loadReadingProgress(bookId: string): BookReadingProgress | null {
  if (!bookId) return null;
  return normalizeBookProgress(readStore()[bookId]);
}

function updateReadingProgress(
  bookId: string,
  update: (previous: BookReadingProgress) => BookReadingProgress,
): void {
  if (!bookId) return;
  const store = readStore();
  const previous = normalizeBookProgress(store[bookId]) ?? {
    lastPath: "",
    positions: {},
    updatedAt: 0,
  };
  const next = update(previous);
  const positions = Object.fromEntries(
    Object.entries(next.positions)
      .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CHAPTERS_PER_BOOK),
  );
  store[bookId] = {
    lastPath: next.lastPath,
    positions,
    updatedAt: Date.now(),
  };
  writeStore(store);
}

export function saveReadingChapter(bookId: string, path: string): void {
  if (!bookId || !path) return;
  updateReadingProgress(bookId, (previous) => ({ ...previous, lastPath: path }));
}

export function saveReadingPosition(
  bookId: string,
  path: string,
  top: number,
  ratio: number,
): void {
  if (!bookId || !path) return;
  updateReadingProgress(bookId, (previous) => ({
    ...previous,
    lastPath: path,
    positions: {
      ...previous.positions,
      [path]: {
        top: nonNegative(top),
        ratio: clamp01(ratio),
        updatedAt: Date.now(),
      },
    },
  }));
}
