// Window zoom policy
//
// Most gaea boards keep the WebView at a fixed scale. The literary reader is
// the exception: Ctrl+wheel, touchpad pinch and Ctrl +/- must scale the whole
// window there, while the reader's own typography slider changes only prose.

export const WENXUE_READING_HUB_SELECTOR = '[data-testid="wenxue-reading-hub"]';
export const WINDOW_ZOOM_MIN = 0.8;
export const WINDOW_ZOOM_MAX = 1.5;
export const WINDOW_ZOOM_STEP = 0.1;

let currentZoomFactor = 1;

export function allowsNativeWindowZoom(root: Pick<Document, "querySelector"> = document): boolean {
  const hub = root.querySelector<HTMLElement>(WENXUE_READING_HUB_SELECTOR);
  return Boolean(hub && hub.getClientRects().length > 0);
}

export function clampWindowZoomFactor(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(WINDOW_ZOOM_MAX, Math.max(WINDOW_ZOOM_MIN, Math.round(n * 100) / 100));
}

export function getWindowZoomFactor(): number {
  return currentZoomFactor;
}

export function applyWindowZoomFactor(
  value: unknown,
  root: Pick<HTMLElement, "style"> = document.documentElement,
): number {
  currentZoomFactor = clampWindowZoomFactor(value);
  root.style.setProperty("zoom", currentZoomFactor === 1 ? "" : String(currentZoomFactor));
  return currentZoomFactor;
}

export function stepWindowZoom(
  direction: -1 | 1,
  root: Pick<HTMLElement, "style"> = document.documentElement,
): number {
  return applyWindowZoomFactor(currentZoomFactor + direction * WINDOW_ZOOM_STEP, root);
}

export function resetWindowZoom(
  root: Pick<HTMLElement, "style"> = document.documentElement,
): number {
  return applyWindowZoomFactor(1, root);
}
