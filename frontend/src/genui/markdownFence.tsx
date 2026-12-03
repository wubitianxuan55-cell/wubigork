/* eslint-disable react-refresh/only-export-components -- fence 辅助函数与组件同文件 */
// react-markdown code 适配：三个渲染缝共用的 genui 围栏分支。
// 用法（Markdown.tsx / ChatMarkdown.tsx / genuiAdapter 覆盖件）：
//   const { text, lang, isBlock } = extractFence(className, children);
//   if (lang !== undefined && isGenuiFenceLang(lang) && isBlock) return <GenuiMarkdownFence code={text} stateKey={...} />;
// FE6-05：language- 提取 + 去尾换行 + 块级判定这段样板收敛为 extractFence
// 单源（此前在 ChatMarkdown / genuiAdapter / Markdown 三处逐字重复）。
//
// vendored 切换（2026-12-03）：规格解析走上游统一管线（adapter/resolve →
// vendor shared/fence-resolve），渲染走 vendored GenuiBlock（adapter/
// UpstreamBlock）；本文件只保留缝语义（fence 标签、markdown 切段、降级面、
// 面板 chip、超限闸）。

import type { ReactNode } from "react";
import { UpstreamBlock } from "./adapter/UpstreamBlock";
import { resolveGenuiFenceBody } from "./adapter/resolve";
import { genuiSourceExceedsLimit, genuiPlaceholderUrl } from "./sourceGate";
import { genuiStateKey } from "./fingerprint";
import type { GenuiScope } from "./scope";

/** 围栏标签：genui 主用 + dsh-ui 兼容别名（2026-09 拍板保留）。 */
export const GENUI_FENCE_LANGS: ReadonlySet<string> = new Set(["genui", "dsh-ui"]);

export function isGenuiFenceLang(lang: string): boolean {
  return GENUI_FENCE_LANGS.has(lang.trim().toLowerCase());
}

/** code 组件样板单源：className 解出 language-*、children 去尾换行、块级判定。 */
export function extractFence(
  className: string | undefined,
  children: ReactNode,
): { text: string; lang: string | undefined; isBlock: boolean } {
  const text = String(children ?? "").replace(/\n$/, "");
  const match = /language-([\w-]+)/.exec(className ?? "");
  const lang = match?.[1];
  const isBlock = match !== null || text.includes("\n");
  return { text, lang, isBlock };
}

/** 文本段或围栏段（自 parse.ts 迁入：markdown 切段属缝语义）。 */
export type GenuiSegment =
  | { kind: "text"; text: string }
  | { kind: "fence"; lang: string; body: string; closed: boolean; fenceNo: number };

export interface GenuiFenceSplit {
  segments: GenuiSegment[];
  /** 围栏序号 → 段索引（便于宿主快速定位）。 */
  fenceIndex: number[];
}

/**
 * 把 markdown 文本按 ```genui / ```dsh-ui 围栏切段。
 * 其他语言的代码块原样留在 text 段内（由 markdown 渲染器处理）。
 */
export function splitGenuiFences(text: string): GenuiFenceSplit {
  if (genuiSourceExceedsLimit(text)) {
    return { segments: [{ kind: "text", text }], fenceIndex: [] };
  }
  const lines = text.split("\n");
  const segments: GenuiSegment[] = [];
  const fenceIndex: number[] = [];
  let buf: string[] = [];
  let pending: { lang: string; fenceNo: number } | null = null;
  let fenceNo = 0;

  const flushText = (): void => {
    if (buf.length > 0) {
      segments.push({ kind: "text", text: buf.join("\n") });
      buf = [];
    }
  };

  for (const line of lines) {
    const open = /^```([\w-]+)\s*$/.exec(line);
    if (open && GENUI_FENCE_LANGS.has(open[1])) {
      flushText();
      pending = { lang: open[1], fenceNo };
      fenceIndex[fenceNo] = segments.length;
      segments.push({ kind: "fence", lang: open[1], body: "", closed: false, fenceNo });
      fenceNo += 1;
      continue;
    }
    if (pending !== null) {
      if (/^\s*```\s*$/.test(line)) {
        const seg = segments[segments.length - 1];
        if (seg.kind === "fence" && seg.fenceNo === pending.fenceNo) {
          segments[segments.length - 1] = {
            ...seg,
            body: seg.body.replace(/\n$/, ""),
            closed: true,
          };
        }
        pending = null;
        continue;
      }
      const seg = segments[segments.length - 1];
      if (seg.kind === "fence" && seg.fenceNo === pending.fenceNo) {
        segments[segments.length - 1] = { ...seg, body: `${seg.body}${line}\n` };
      }
      continue;
    }
    buf.push(line);
  }
  flushText();
  return { segments, fenceIndex };
}

export function GenuiMarkdownFence({
  code,
  stateKey,
  /** office 对 panel:true 规格只渲染占位 chip（发布动作由宿主面板层负责）。 */
  panelRender = "block",
}: {
  code: string;
  stateKey?: string;
  panelRender?: "block" | "chip";
}) {
  if (genuiSourceExceedsLimit(code)) {
    return (
      <div className="gui-fence-placeholder" data-genui-placeholder={genuiPlaceholderUrl("oversize")}>
        UI 组件超过 2 MiB 上限，已拒绝渲染
      </div>
    );
  }
  const { spec, unconsumedText } = resolveGenuiFenceBody(code);
  if (spec === null) {
    // 上游守卫判不可渲染：折叠给出原文（2026-11-11 契约——解析失败不静默
    // 蒸发，内容可见且不打断阅读）。
    return (
      <details
        className="gui-fence-fallback"
        data-genui-placeholder={genuiPlaceholderUrl(stateKey ?? "invalid")}
      >
        <summary>UI 组件未通过校验，点击查看原文</summary>
        <pre>{code}</pre>
      </details>
    );
  }
  const tailWarn =
    unconsumedText !== undefined ? (
      <div className="gui-fence-tail-warn">围栏 JSON 后有未消费的文字，模型应分离正文与围栏重发</div>
    ) : null;
  if (spec.panel === true && panelRender === "chip") {
    return (
      <>
        <div className="gui-panel-chip">已更新 UI 面板</div>
        {tailWarn}
      </>
    );
  }
  return (
    <>
      <UpstreamBlock spec={spec} stateKey={stateKey} />
      {tailWarn}
    </>
  );
}

/** 由宿主作用域 + 消息源 key + 围栏体构造稳定状态 key。 */
export function genuiFenceStateKey(
  scope: GenuiScope | null,
  sourceKey: string | undefined,
  body: string,
): string | undefined {
  if (scope === null || sourceKey === undefined) return undefined;
  return genuiStateKey(scope.scope, scope.sessionKey, sourceKey, body);
}
