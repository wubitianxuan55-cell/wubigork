// drawioExt — drawio 图面扩展名判定（叶模块，零依赖）。
//
// Why: 与 cadExt 同构——paneTabs 快照净化要判「.drawio 文件 tab 走了错误
// 预览路径」，而 lib/drawioOpen.ts 依赖 paneTabs（openView），反向导入会成环；
// 扩展名判定抽叶模块，drawioOpen 与 paneTabs 各自从这里取。
//
// 2026-11-29 用户令「右侧面板加入 drawio viewer，生成后可以打开流程图」：
// diagram_gen/site_plan 的 .drawio 产物（mxGraphModel XML）统一落右栏
// 「图面」面板由 vendored drawio viewer 渲染（public/vendor/drawio/）。

/** 右栏图面面板承接的扩展名。 */
export const DRAWIO_FILE_EXTS = ["drawio"] as const;

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

/** 该路径是否为右栏图面面板承接的 drawio 文件。 */
export function isDrawioFilePath(rel: string): boolean {
  const name = rel.split(/[\\/]/).pop() || rel;
  return (DRAWIO_FILE_EXTS as readonly string[]).includes(extOf(name));
}
