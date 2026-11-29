// memoryPeek.ts — 记忆写入弹窗的呈现解析纯函数（波3.5 五卡实弹反馈第三条：
// remember 工具行点击弹窗查看完整内容）。纯函数独立成 lib 文件，让组件文件满足
// react-refresh only-export-components（组件与函数分文件）。
// 2026-11-29 记忆体系从零重建：remember 的参数改为 action / level / scope /
// name / title / description / type / tags / pinned / body；fact_add（会话事实库）
// 随旧体系删除。

/** 解析 remember 的 args → 弹窗呈现字段（纯函数，可测）。 */
export function parseMemoryPeek(
  tool: string,
  args?: string,
): { title: string; typeLabel: string; hook: string; body: string; bodyLabel: string } | null {
  if (!args || tool !== "remember") return null;
  let a: Record<string, unknown>;
  try {
    a = JSON.parse(args) as Record<string, unknown>;
  } catch {
    return null;
  }
  const action = a.action === "forget" ? "forget" : "save";
  const name = typeof a.name === "string" ? a.name : "";
  const title = typeof a.title === "string" && a.title ? a.title : name;
  if (action === "forget") {
    if (!name) return null;
    return { title: name, typeLabel: "remember · forget", hook: "", body: "", bodyLabel: "body" };
  }
  const body = typeof a.body === "string" ? a.body : "";
  if (!title && !body) return null;
  const parts = ["remember"];
  if (typeof a.type === "string" && a.type) parts.push(a.type);
  if (typeof a.level === "string" && a.level) parts.push(a.level === "board" ? "板块级" : "工作区");
  if (typeof a.scope === "string" && a.scope && a.scope !== "general") parts.push(a.scope);
  if (a.pinned === true) parts.push("固化");
  return {
    title: title || "…",
    typeLabel: parts.join(" · "),
    hook: typeof a.description === "string" ? a.description : "",
    body,
    bodyLabel: "body",
  };
}
