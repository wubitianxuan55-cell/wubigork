// 主区大预览的通用文本文件不再由 gaea 的 CodeEditor / <pre> 分支绘制：
// 它们统一定向官方右栏编辑器。Markdown / JSONL / HTML 的专用阅读体验、
// Office / PDF / 图片的 gaea 预览、CAD / drawio 专用面板都留在原链路。
import { isCadFilePath } from "../lib/cadOpen";
import { isDrawioFilePath } from "../lib/drawioOpen";
import { isHostPreviewPath } from "./paneBridge";

const SPECIAL_MAIN_PREVIEW_EXTS = new Set([
  "md", "markdown", "mdx", "jsonl", "ndjson", "html", "htm",
]);

function extensionOf(path: string): string {
  const clean = path.replace(/\\/g, "/").split(/[?#]/)[0];
  const name = clean.slice(clean.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 || dot === name.length - 1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function shouldDelegateMainPreview(path: string | null | undefined): boolean {
  if (path === null || path === undefined || path.trim() === "") return false;
  if (isHostPreviewPath(path) || isCadFilePath(path) || isDrawioFilePath(path)) return false;
  if (/\.gsched\.json$/i.test(path)) return false;
  return !SPECIAL_MAIN_PREVIEW_EXTS.has(extensionOf(path));
}
