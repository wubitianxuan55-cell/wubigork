import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  loadReadingProgress,
  saveReadingChapter,
  saveReadingPosition,
} from "./readingProgress";

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe("reading progress", () => {
  it("保存最后章节与按章的滚动位置", () => {
    saveReadingChapter("书甲", "定稿/001.md");
    saveReadingPosition("书甲", "定稿/001.md", 840, 0.42);

    const progress = loadReadingProgress("书甲");
    expect(progress?.lastPath).toBe("定稿/001.md");
    expect(progress?.positions["定稿/001.md"].top).toBe(840);
    expect(progress?.positions["定稿/001.md"].ratio).toBe(0.42);
  });

  it("损坏值与异常存储回落到安全默认", () => {
    localStorage.setItem(
      "gaea.wenxue.reading.progress.v1",
      JSON.stringify({
        书乙: {
          lastPath: 42,
          positions: {
            "定稿/002.md": { top: -8, ratio: 9, updatedAt: "bad" },
          },
        },
      }),
    );

    const progress = loadReadingProgress("书乙");
    expect(progress?.lastPath).toBe("");
    expect(progress?.positions["定稿/002.md"]).toEqual({
      top: 0,
      ratio: 1,
      updatedAt: 0,
    });
  });
});
