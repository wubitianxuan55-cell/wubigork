// shim for @deepseek-ai/dsh-attachment。
// vendored trajectory 消费（trajectory-contract/record/index 的类型面）：
// ImageAttachmentRef / FileAttachmentRef。gaea adapter 把日志里提取的图片
// 路径包成 ImageAttachmentRef（path 进 ref，尺寸未知留空——上游按缺省降级）。
// 上游 dsh-v0.2.3-alpha.4：packages/attachment/src/。

/** 图片附件引用（上游宽松面：gaea 只有路径，尺寸/名可缺省）。 */
export interface ImageAttachmentRef {
  readonly kind: 'image'
  /** gaea 侧：工作区绝对/相对路径（loadImage 据此读文件）。 */
  readonly path: string
  readonly name?: string
  readonly width?: number
  readonly height?: number
  readonly byteSize?: number
}

export interface FileAttachmentRef {
  readonly kind: 'file'
  readonly path: string
  readonly name?: string
  readonly byteSize?: number
}

export type AttachmentRef = ImageAttachmentRef | FileAttachmentRef
