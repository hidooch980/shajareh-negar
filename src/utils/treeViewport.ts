export interface ViewportState {
  scale: number;
  x: number;
  y: number;
}

export interface ContentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2.5;

export function clampZoom(
  scale: number,
  min = MIN_ZOOM,
  max = MAX_ZOOM
): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(max, Math.max(min, scale));
}

/**
 * Zooms to `targetScale` while keeping the canvas point currently under
 * `(anchorX, anchorY)` (in container-local pixels) fixed at the exact same spot.
 */
export function zoomAroundPoint(
  viewport: ViewportState,
  targetScale: number,
  anchorX: number,
  anchorY: number,
  min = MIN_ZOOM,
  max = MAX_ZOOM
): ViewportState {
  const nextScale = clampZoom(targetScale, min, max);
  const currentScale =
    Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 1;
  const ratio = nextScale / currentScale;

  return {
    scale: nextScale,
    x: anchorX - (anchorX - viewport.x) * ratio,
    y: anchorY - (anchorY - viewport.y) * ratio,
  };
}

/**
 * Computes a centered viewport that fits `contentBounds` neatly inside
 * `containerWidth x containerHeight` with `padding` pixels on each side.
 */
export function computeFitToBounds(
  contentBounds: ContentBounds,
  containerWidth: number,
  containerHeight: number,
  padding = 32,
  min = MIN_ZOOM,
  max = 1.15
): ViewportState {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0
  ) {
    return { scale: 1, x: 0, y: 0 };
  }

  const contentWidth = Math.max(1, contentBounds.maxX - contentBounds.minX);
  const contentHeight = Math.max(1, contentBounds.maxY - contentBounds.minY);

  const safePad = Math.max(0, Math.min(padding, Math.min(containerWidth, containerHeight) / 4));
  const availW = Math.max(40, containerWidth - safePad * 2);
  const availH = Math.max(40, containerHeight - safePad * 2);

  const rawScale = Math.min(availW / contentWidth, availH / contentHeight);
  const scale = clampZoom(rawScale, min, max);

  const contentCenterX = (contentBounds.minX + contentBounds.maxX) / 2;
  const contentCenterY = (contentBounds.minY + contentBounds.maxY) / 2;

  return {
    scale,
    x: containerWidth / 2 - contentCenterX * scale,
    y: containerHeight / 2 - contentCenterY * scale,
  };
}

export function computeNodesBounds(
  nodes: ReadonlyArray<{ x: number; y: number; width: number; height: number }>
): ContentBounds | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }

  return { minX, minY, maxX, maxY };
}
