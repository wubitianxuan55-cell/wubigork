// components/memory/capture.ts — 便签式记忆的解析（纯函数，可测）。
//
// 「记一条」默认只有一个输入框：想到什么写什么。第一行是标题；紧接的一行短句
// （不超过 80 字、且后面空一行或就到此为止）当摘要——它是进会话索引的那句钩子；
// 其余是正文。解析不出来就整段当正文、首行截短当标题，不让用户因为格式存不进去。

export interface Captured {
  title: string;
  summary: string;
  body: string;
}

const SUMMARY_MAX = 80;

/** 去掉 Markdown 标题符号与首尾空白。 */
function cleanTitle(s: string): string {
  return s.replace(/^#{1,6}\s+/, "").replace(/\s+#{0,6}$/, "").trim();
}

export function parseCapture(text: string): Captured {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const firstIdx = lines.findIndex((l) => l.trim() !== "");
  if (firstIdx < 0) return { title: "", summary: "", body: "" };
  const title = cleanTitle(lines[firstIdx]).slice(0, 120);
  const rest = lines.slice(firstIdx + 1);
  // 标题之后到下一行非空内容之间的空行数。
  let i = 0;
  while (i < rest.length && rest[i].trim() === "") i++;
  if (i >= rest.length) return { title, summary: "", body: "" };
  const candidate = rest[i].trim();
  const after = rest.slice(i + 1);
  const nextNonEmpty = after.findIndex((l) => l.trim() !== "");
  const endsBlock = nextNonEmpty < 0 || after.slice(0, nextNonEmpty).length > 0;
  if (candidate.length <= SUMMARY_MAX && endsBlock && !candidate.startsWith("-") && !candidate.startsWith("#")) {
    return { title, summary: candidate, body: rest.slice(i + 1).join("\n").replace(/^\n+/, "").trimEnd() };
  }
  return { title, summary: "", body: rest.join("\n").replace(/^\n+/, "").trimEnd() };
}

/** 便签下方的即时预览：标题 › 摘要。 */
export function capturePreview(c: Captured): string {
  if (!c.title) return "";
  return c.summary ? `${c.title} › ${c.summary}` : c.title;
}
