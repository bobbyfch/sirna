/* Pure canvas zoom & pan viewport math (0 KB dependencies).
   Supports cursor-anchored wheel/pinch zoom, pan clamping, and Fit/100% reset. */

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

export interface ViewportTransform {
  zoom: number;
  tx: number;
  ty: number;
}

export const IDENTITY_VIEWPORT: ViewportTransform = {
  zoom: 1,
  tx: 0,
  ty: 0,
};

export function clampViewportTransform(
  next: ViewportTransform,
  stageW: number,
  stageH: number,
  contentW: number,
  contentH: number,
): ViewportTransform {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(next.zoom) ? next.zoom : MIN_ZOOM));
  if (zoom <= MIN_ZOOM + 0.001) {
    return IDENTITY_VIEWPORT;
  }

  const safeStageW = Math.max(1, stageW);
  const safeStageH = Math.max(1, stageH);
  const safeContentW = Math.max(1, contentW);
  const safeContentH = Math.max(1, contentH);

  const scaledW = safeContentW * zoom;
  const scaledH = safeContentH * zoom;

  const maxTx = scaledW > safeStageW ? (scaledW - safeStageW) / 2 + 36 : 0;
  const maxTy = scaledH > safeStageH ? (scaledH - safeStageH) / 2 + 36 : 0;

  const tx = Number.isFinite(next.tx) ? Math.max(-maxTx, Math.min(maxTx, next.tx)) : 0;
  const ty = Number.isFinite(next.ty) ? Math.max(-maxTy, Math.min(maxTy, next.ty)) : 0;

  return { zoom, tx, ty };
}

export function zoomAtPoint(
  cur: ViewportTransform,
  nextZoom: number,
  pointX: number,
  pointY: number,
  stageW: number,
  stageH: number,
  contentW: number,
  contentH: number,
): ViewportTransform {
  const z1 = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(cur.zoom) ? cur.zoom : MIN_ZOOM));
  const z2 = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(nextZoom) ? nextZoom : MIN_ZOOM));
  if (z2 <= MIN_ZOOM + 0.001) {
    return IDENTITY_VIEWPORT;
  }

  const ox = pointX - Math.max(1, stageW) / 2;
  const oy = pointY - Math.max(1, stageH) / 2;
  const ratio = z2 / z1;

  const tx2 = ox - (ox - cur.tx) * ratio;
  const ty2 = oy - (oy - cur.ty) * ratio;

  return clampViewportTransform({ zoom: z2, tx: tx2, ty: ty2 }, stageW, stageH, contentW, contentH);
}
