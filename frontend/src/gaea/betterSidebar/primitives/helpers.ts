// 官方产物从 primitives 读的两个工具函数（不是组件，单独成件以保持组件文件的快速刷新边界）。

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** 字节数的人读格式（1024 进制，B 取整、其余保留一位小数）。 */
export function fileSizeText(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  return unit === 0 ? `${value} ${SIZE_UNITS[0]}` : `${value < 10 ? value.toFixed(1) : Math.round(value)} ${SIZE_UNITS[unit]}`
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'])
const VIDEO_EXTS = new Set(['mp4', 'm4v', 'webm', 'ogv', 'mov'])
const AUDIO_EXTS = new Set(['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'oga', 'opus'])
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'zst'])

export type FileTypeClass = 'image' | 'video' | 'audio' | 'archive' | 'pdf' | 'text'

/** 按扩展名粗分文件类别（官方产物目前只判 image）。 */
export function classifyFileType(path: string): FileTypeClass {
  const dot = path.lastIndexOf('.')
  if (dot < 0) return 'text'
  const ext = path.slice(dot + 1).toLowerCase()
  if (IMAGE_EXTS.has(ext)) return 'image'
  if (VIDEO_EXTS.has(ext)) return 'video'
  if (AUDIO_EXTS.has(ext)) return 'audio'
  if (ARCHIVE_EXTS.has(ext)) return 'archive'
  if (ext === 'pdf') return 'pdf'
  return 'text'
}
