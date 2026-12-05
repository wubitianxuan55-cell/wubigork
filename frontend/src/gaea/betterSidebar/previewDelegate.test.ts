import { describe, expect, it } from "vitest";
import { shouldDelegateMainPreview } from "./previewDelegate";

describe("主区预览交官方编辑器", () => {
  it("通用文本 / 代码 / 无扩展名文件交给右栏编辑器", () => {
    for (const path of ["notes.txt", "src/main.ts", "data.json", "Makefile", "table.csv", "deck.fods"]) {
      expect(shouldDelegateMainPreview(path), path).toBe(true);
    }
  });

  it("专用阅读面与 gaea 自有预览继续留在主区", () => {
    for (const path of [
      "README.md",
      "docs/guide.mdx",
      "events.jsonl",
      "page.html",
      "report.docx",
      "cost.xlsx",
      "scan.pdf",
      "cover.png",
      "plan.gsched.json",
      "drawing.dwg",
      "board.drawio",
    ]) {
      expect(shouldDelegateMainPreview(path), path).toBe(false);
    }
  });
});
