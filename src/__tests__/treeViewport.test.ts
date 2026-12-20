import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  computeFitToBounds,
  computeNodesBounds,
  MAX_ZOOM,
  MIN_ZOOM,
  zoomAroundPoint,
} from '../utils/treeViewport';

describe('treeViewport', () => {
  it('clamps zoom within default and custom bounds and handles NaN/Infinity', () => {
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(0.05)).toBe(MIN_ZOOM);
    expect(clampZoom(10)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clampZoom(0.1, 0.5, 2)).toBe(0.5);
    expect(clampZoom(5, 0.5, 2)).toBe(2);
  });

  it('zoomAroundPoint keeps the exact canvas point under the anchor fixed', () => {
    const initial = { scale: 1, x: 50, y: -30 };
    const anchorX = 200;
    const anchorY = 150;

    // Canvas point currently under (anchorX, anchorY)
    const contentX = (anchorX - initial.x) / initial.scale;
    const contentY = (anchorY - initial.y) / initial.scale;

    const zoomedIn = zoomAroundPoint(initial, 1.8, anchorX, anchorY);
    expect(zoomedIn.scale).toBe(1.8);
    expect(zoomedIn.x + contentX * zoomedIn.scale).toBeCloseTo(anchorX, 6);
    expect(zoomedIn.y + contentY * zoomedIn.scale).toBeCloseTo(anchorY, 6);

    const zoomedOut = zoomAroundPoint(zoomedIn, 0.4, anchorX, anchorY);
    expect(zoomedOut.scale).toBe(0.4);
    expect(zoomedOut.x + contentX * zoomedOut.scale).toBeCloseTo(anchorX, 6);
    expect(zoomedOut.y + contentY * zoomedOut.scale).toBeCloseTo(anchorY, 6);
  });

  it('zoomAroundPoint respects min/max zoom clamp without drifting', () => {
    const initial = { scale: 2.4, x: -100, y: -80 };
    const clamped = zoomAroundPoint(initial, 5, 180, 120);
    expect(clamped.scale).toBe(MAX_ZOOM);

    const contentX = (180 - initial.x) / initial.scale;
    const contentY = (120 - initial.y) / initial.scale;
    expect(clamped.x + contentX * clamped.scale).toBeCloseTo(180, 6);
    expect(clamped.y + contentY * clamped.scale).toBeCloseTo(120, 6);
  });

  it('computeFitToBounds centers and scales content inside container with padding', () => {
    const bounds = { minX: 100, minY: 50, maxX: 1100, maxY: 550 }; // 1000 x 500
    const vp = computeFitToBounds(bounds, 400, 600, 40);

    // Available width = 320 -> 320 / 1000 = 0.32
    expect(vp.scale).toBeCloseTo(0.32, 4);

    // Content center (600, 300) maps to container center (200, 300)
    expect(vp.x + 600 * vp.scale).toBeCloseTo(200, 4);
    expect(vp.y + 300 * vp.scale).toBeCloseTo(300, 4);
  });

  it('computeFitToBounds handles zero-sized containers gracefully', () => {
    const bounds = { minX: 0, minY: 0, maxX: 500, maxY: 300 };
    expect(computeFitToBounds(bounds, 0, 0)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('computeNodesBounds returns exact bounding box or null for empty array', () => {
    expect(computeNodesBounds([])).toBeNull();
    expect(
      computeNodesBounds([
        { x: 50, y: 20, width: 100, height: 80 },
        { x: 250, y: 180, width: 120, height: 90 },
      ])
    ).toEqual({ minX: 50, minY: 20, maxX: 370, maxY: 270 });
  });
});
