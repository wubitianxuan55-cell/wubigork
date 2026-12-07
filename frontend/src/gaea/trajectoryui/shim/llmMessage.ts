// shim for @deepseek-ai/dsh-llm/message —— extractTextContent 运行时。
// 上游 message.ts:344-348 原样拷贝（dsh-v0.2.3-alpha.4）：引擎的
// system-prompt.ts:194 用它把 system/message 事件的 content blocks 解析成
// 文本（系统提示卡正文）。ContentBlock 形状见 ./llmTypes.ts。
// 上游原文件还带消息构造/identity 工具，其闭包拖 util-crypto/brand——gaea
// 用不到，不取。

import type { ContentBlock } from './llmTypes.ts'

/**
 * Join the text of all text blocks in a content array.
 * @param content - content blocks to read.
 * @param options.separator - text inserted between text blocks; defaults to an empty string.
 * @param options.trim - trim each text block and omit blocks left empty, so they add no separator.
 * @returns joined text, or an empty string when no text blocks are present.
 */
export function extractTextContent(content: readonly ContentBlock[], options?: { separator?: string; trim?: boolean }): string {
  const blocks = content ?? []
  let texts = blocks.filter((block) => block.type === 'text').map((block) => block.text ?? '')
  if (options?.trim === true) texts = texts.map((text) => text.trim()).filter(Boolean)
  return texts.join(options?.separator ?? '')
}
