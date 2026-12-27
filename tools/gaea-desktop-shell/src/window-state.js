// 窗口位置与大小的记忆（纯逻辑，不依赖 electron）。存 userData\window-state.json：
// 换显示器、拔了外接屏之后，存下来的位置可能落在所有屏幕之外——那种就回到默认位置，不让人找窗口。

export const DEFAULT_SIZE = { width: 1440, height: 900 }
// 最小宽度对齐上游布局的抽屉断点（SIDEBAR_AUTO_COLLAPSE = 1024）：视口窄过它，整个侧栏连同
// 一级导轨会被收进抽屉里藏起来。用户令导轨常驻左侧不隐藏（2026-12-27），所以窗口不许缩进抽屉模式。
export const MIN_SIZE = { width: 1024, height: 600 }

// 默认窗口：主显示器工作区居中；屏幕小就缩到工作区的 90%
export function defaultBounds(primaryWorkArea) {
  const width = Math.min(DEFAULT_SIZE.width, Math.round(primaryWorkArea.width * 0.9))
  const height = Math.min(DEFAULT_SIZE.height, Math.round(primaryWorkArea.height * 0.9))
  return {
    x: primaryWorkArea.x + Math.round((primaryWorkArea.width - width) / 2),
    y: primaryWorkArea.y + Math.round((primaryWorkArea.height - height) / 2),
    width,
    height,
  }
}

function overlapArea(a, b) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

// 存下来的窗口至少四成面积落在某块屏的工作区里才算有效；尺寸不小于最小值
export function sanitizeBounds(saved, workAreas) {
  if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return null
  if (!Number.isFinite(saved.width) || !Number.isFinite(saved.height)) return null
  const bounds = {
    x: Math.round(saved.x),
    y: Math.round(saved.y),
    width: Math.max(MIN_SIZE.width, Math.round(saved.width)),
    height: Math.max(MIN_SIZE.height, Math.round(saved.height)),
  }
  const visible = workAreas.filter((area) => overlapArea(bounds, area) >= bounds.width * bounds.height * 0.4)
  if (visible.length === 0) return null
  // 只在宽度被抬到最小值时管（旧版存下的 900 宽窗口）：右缘探出屏幕的，能整扇放进那块屏就拉回屏内；
  // 用户自己摆的半出屏窗口照用
  if (Math.round(saved.width) < MIN_SIZE.width) {
    for (const area of visible) {
      const maxX = area.x + area.width - bounds.width
      if (maxX >= area.x && bounds.x > maxX) bounds.x = maxX
    }
  }
  return bounds
}

export function createWindowStateStore({ file, readFile, writeFile }) {
  return {
    load() {
      try {
        const parsed = JSON.parse(readFile(file))
        return parsed && typeof parsed === 'object' ? parsed : null
      } catch {
        return null
      }
    },
    save(state) {
      try {
        writeFile(file, JSON.stringify(state))
      } catch {
        // 记不住位置不影响用
      }
    },
  }
}
