// shim for @deepseek-ai/dsh-util-crypto —— bytesToBase64。
// 上游 packages/util/crypto/src/index.ts:20-29 原样拷贝（dsh-v0.2.3-alpha.4）：
// 引擎 historical-images.ts 用它编码持久图片 URL。上游原文件还带 UUID 铸造
// 与解码器，gaea 数据路径不消费，不取。

/**
 * Encode bytes as canonical base64 without overflowing function argument limits.
 * @param data - Bytes to encode.
 * @returns base64 text.
 */
export function bytesToBase64(data: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < data.length; offset += chunk) {
    binary += String.fromCharCode(...data.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}
