// pages/memory-hub/viewTransform.ts — 神经网络画布视角的纯数学。
// 旋转围绕画布中心，缩放可在指针处锚定；屏幕坐标与记忆布局坐标互逆。

export interface NetworkView {
  scale: number;
  /** 弧度，顺时针为正（Canvas 的 y 轴向下）。 */
  rotation: number;
  panX: number;
  panY: number;
}

export const MIN_SCALE = 0.55;
export const MAX_SCALE = 3.2;
export const INITIAL_NETWORK_VIEW: NetworkView = { scale: 1, rotation: 0, panX: 0, panY: 0 };

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
}

/** 归一到 [-π, π)，避免连续旋转后角度无限增长。 */
export function normalizeRotation(rotation: number): number {
  if (!Number.isFinite(rotation)) return 0;
  const turn = Math.PI * 2;
  return ((rotation + Math.PI) % turn + turn) % turn - Math.PI;
}

/** 布局坐标 → 屏幕坐标。 */
export function viewToScreen(
  x: number,
  y: number,
  width: number,
  height: number,
  view: NetworkView,
): { x: number; y: number } {
  const cx = width / 2;
  const cy = height / 2;
  const dx = x - cx;
  const dy = y - cy;
  const cos = Math.cos(view.rotation);
  const sin = Math.sin(view.rotation);
  return {
    x: cx + view.panX + (dx * cos - dy * sin) * view.scale,
    y: cy + view.panY + (dx * sin + dy * cos) * view.scale,
  };
}

/** 屏幕坐标 → 布局坐标（命中测试用）。 */
export function screenToView(
  x: number,
  y: number,
  width: number,
  height: number,
  view: NetworkView,
): { x: number; y: number } {
  const cx = width / 2;
  const cy = height / 2;
  const dx = (x - cx - view.panX) / view.scale;
  const dy = (y - cy - view.panY) / view.scale;
  const cos = Math.cos(view.rotation);
  const sin = Math.sin(view.rotation);
  return {
    x: cx + dx * cos + dy * sin,
    y: cy - dx * sin + dy * cos,
  };
}

/** 围绕指针缩放，缩放前后指针下的布局点保持不动。 */
export function zoomAtPoint(
  view: NetworkView,
  nextScale: number,
  screenX: number,
  screenY: number,
  width: number,
  height: number,
): NetworkView {
  const scale = clampScale(nextScale);
  const world = screenToView(screenX, screenY, width, height, view);
  const cx = width / 2;
  const cy = height / 2;
  const dx = world.x - cx;
  const dy = world.y - cy;
  const cos = Math.cos(view.rotation);
  const sin = Math.sin(view.rotation);
  return {
    ...view,
    scale,
    panX: screenX - cx - (dx * cos - dy * sin) * scale,
    panY: screenY - cy - (dx * sin + dy * cos) * scale,
  };
}

export function rotateBy(view: NetworkView, delta: number): NetworkView {
  return { ...view, rotation: normalizeRotation(view.rotation + delta) };
}

export function panBy(view: NetworkView, dx: number, dy: number): NetworkView {
  return { ...view, panX: view.panX + dx, panY: view.panY + dy };
}
