/* Sirna v2 — 100% browser-local Document Auto-Detect, Auto-Crop & Auto-Straighten (0 KB dependencies).
   Uses border-color median estimation, saturation-aware foreground segmentation (ignores soft gray drop shadows),
   Andrew's monotone chain convex hull, and minimum-area oriented bounding box (OBB) deskewing. */

export interface DocumentBoundsResult {
  found: boolean;
  /** Tilt angle in degrees (positive = clockwise tilt that should be rotated by -angleDeg to straighten). */
  angleDeg: number;
  /** Normalized center X in [0..1]. */
  centerX: number;
  /** Normalized center Y in [0..1]. */
  centerY: number;
  /** Normalized OBB width in [0..1] relative to source width. */
  boxW: number;
  /** Normalized OBB height in [0..1] relative to source height. */
  boxH: number;
  shouldStraighten: boolean;
  shouldCrop: boolean;
}

interface Pt {
  x: number;
  y: number;
}

function medianOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Andrew's monotone chain 2D convex hull — O(n log n). */
function convexHull(points: Pt[]): Pt[] {
  if (points.length <= 3) return points;
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function projectBounds(hull: Pt[], angleRad: number) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of hull) {
    const u = p.x * c + p.y * s;
    const v = -p.x * s + p.y * c;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const bw = maxU - minU;
  const bh = maxV - minV;
  const midU = (minU + maxU) / 2;
  const midV = (minV + maxV) / 2;
  const cx = midU * c - midV * s;
  const cy = midU * s + midV * c;
  return { bw, bh, area: bw * bh, cx, cy };
}

/**
 * Pure pixel-buffer document/card detector (works in browser Canvas & Node unit tests).
 * Finds card boundaries, ignores soft gray drop-shadows on neutral backgrounds, and computes deskew angle.
 */
export function detectDocumentBounds(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): DocumentBoundsResult {
  const none: DocumentBoundsResult = {
    found: false,
    angleDeg: 0,
    centerX: 0.5,
    centerY: 0.5,
    boxW: 1,
    boxH: 1,
    shouldStraighten: false,
    shouldCrop: false,
  };
  if (width < 24 || height < 24) return none;

  /* 1. Sample outer border ring (2px inset) to estimate background color */
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const inset = Math.max(1, Math.min(4, Math.floor(Math.min(width, height) * 0.015)));
  const stepX = Math.max(1, Math.floor(width / 60));
  const stepY = Math.max(1, Math.floor(height / 60));

  const sampleAt = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 20) return;
    rs.push(rgba[idx]);
    gs.push(rgba[idx + 1]);
    bs.push(rgba[idx + 2]);
  };
  for (let x = inset; x < width - inset; x += stepX) {
    sampleAt(x, inset);
    sampleAt(x, height - 1 - inset);
  }
  for (let y = inset; y < height - inset; y += stepY) {
    sampleAt(inset, y);
    sampleAt(width - 1 - inset, y);
  }
  if (rs.length < 8) return none;

  const bgR = medianOf(rs);
  const bgG = medianOf(gs);
  const bgB = medianOf(bs);
  const bgSat = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);

  const dists: number[] = [];
  for (let i = 0; i < rs.length; i++) {
    dists.push(Math.hypot(rs[i] - bgR, gs[i] - bgG, bs[i] - bgB));
  }
  const bgMad = medianOf(dists);
  /* If the border itself is wildly chaotic (e.g., busy outdoor photo), don't hallucinate a document crop */
  if (bgMad > 42) return none;

  /* 2. Build foreground mask (ignores soft neutral drop shadows on light/gray backgrounds) */
  const colorThr = Math.max(26, Math.min(54, bgMad * 2.4 + 26));
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = (rowOff + x) * 4;
      const a = rgba[idx + 3];
      if (a < 20) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const d = Math.hypot(r - bgR, g - bgG, b - bgB);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const isNeutralShadow = bgSat < 18 && sat < 14 && d < colorThr + 22;
      if (isNeutralShadow) continue;
      if (d > colorThr || (bgSat < 18 && sat > 22 && d > 15)) {
        mask[rowOff + x] = 1;
      }
    }
  }

  /* 3. Fast 3x3 majority smoothing to suppress isolated noise speckles */
  const clean = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const sum =
        mask[rowOff - width + x - 1] +
        mask[rowOff - width + x] +
        mask[rowOff - width + x + 1] +
        mask[rowOff + x - 1] +
        mask[rowOff + x] +
        mask[rowOff + x + 1] +
        mask[rowOff + width + x - 1] +
        mask[rowOff + width + x] +
        mask[rowOff + width + x + 1];
      if (sum >= 5) clean[rowOff + x] = 1;
    }
  }

  /* 4. Extract boundary points & compute convex hull */
  const boundary: Pt[] = [];
  let fgCount = 0;
  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      if (!clean[rowOff + x]) continue;
      fgCount++;
      if (
        !clean[rowOff + x - 1] ||
        !clean[rowOff + x + 1] ||
        !clean[rowOff - width + x] ||
        !clean[rowOff + width + x]
      ) {
        boundary.push({ x, y });
      }
    }
  }

  const fgRatio = fgCount / (width * height);
  if (fgRatio < 0.12 || fgRatio > 0.97 || boundary.length < 16) return none;

  const hull = convexHull(boundary);
  if (hull.length < 4) return none;

  /* 5. Minimum-area oriented bounding box (coarse 0.5 deg -> fine 0.1 deg) */
  const zeroBox = projectBounds(hull, 0);
  let bestAngle = 0;
  let best = zeroBox;

  for (let deg = -22; deg <= 22; deg += 0.5) {
    const proj = projectBounds(hull, (deg * Math.PI) / 180);
    if (proj.area < best.area) {
      best = proj;
      bestAngle = deg;
    }
  }
  const coarseBest = bestAngle;
  for (let deg = coarseBest - 1; deg <= coarseBest + 1; deg += 0.1) {
    const proj = projectBounds(hull, (deg * Math.PI) / 180);
    if (proj.area < best.area) {
      best = proj;
      bestAngle = deg;
    }
  }

  /* Only straighten when tilt is genuinely visible (>= 0.8 deg) and reduces OBB area meaningfully (>= 2.5%) */
  const areaGain = (zeroBox.area - best.area) / Math.max(1, zeroBox.area);
  const shouldStraighten = Math.abs(bestAngle) >= 0.8 && areaGain >= 0.025;
  const finalAngle = shouldStraighten ? Number(bestAngle.toFixed(1)) : 0;
  const finalBox = shouldStraighten ? best : zeroBox;

  /* Add tiny 0.5% breathing margin so card text near edges is never clipped */
  const padX = Math.max(1, finalBox.bw * 0.005);
  const padY = Math.max(1, finalBox.bh * 0.005);
  const outW = Math.min(width, finalBox.bw + padX * 2);
  const outH = Math.min(height, finalBox.bh + padY * 2);

  const boxAreaRatio = (outW * outH) / (width * height);
  if (boxAreaRatio < 0.14) return none;

  const trimmedW = 1 - outW / width;
  const trimmedH = 1 - outH / height;
  const shouldCrop = trimmedW >= 0.025 || trimmedH >= 0.025;

  if (!shouldCrop && !shouldStraighten) return none;

  return {
    found: true,
    angleDeg: finalAngle,
    centerX: Math.max(0.05, Math.min(0.95, finalBox.cx / width)),
    centerY: Math.max(0.05, Math.min(0.95, finalBox.cy / height)),
    boxW: Math.max(0.15, Math.min(1, outW / width)),
    boxH: Math.max(0.15, Math.min(1, outH / height)),
    shouldStraighten,
    shouldCrop,
  };
}

export interface AutoCropStraightenOutput {
  blob: Blob;
  mime: string;
  changed: boolean;
  cropped: boolean;
  straightened: boolean;
  angleDeg: number;
}

/** Auto-detect document/card bounds, deskew tilt, and crop surrounding margins locally in Canvas. */
export async function autoCropAndStraightenDocument(
  blob: Blob,
  targetMime = "image/jpeg",
  quality = 93,
): Promise<AutoCropStraightenOutput> {
  const bmp = await createImageBitmap(blob);
  try {
    const origW = bmp.width;
    const origH = bmp.height;
    const scale = Math.min(1, 360 / Math.max(origW, origH));
    const sw = Math.max(24, Math.round(origW * scale));
    const sh = Math.max(24, Math.round(origH * scale));

    const scanCv = document.createElement("canvas");
    scanCv.width = sw;
    scanCv.height = sh;
    const sctx = scanCv.getContext("2d", { willReadFrequently: true });
    if (!sctx) {
      return { blob, mime: blob.type || targetMime, changed: false, cropped: false, straightened: false, angleDeg: 0 };
    }
    sctx.drawImage(bmp, 0, 0, sw, sh);
    const imgData = sctx.getImageData(0, 0, sw, sh);
    const bounds = detectDocumentBounds(imgData.data, sw, sh);

    if (!bounds.found || (!bounds.shouldCrop && !bounds.shouldStraighten)) {
      return { blob, mime: blob.type || targetMime, changed: false, cropped: false, straightened: false, angleDeg: 0 };
    }

    const outW = Math.max(64, Math.round(bounds.boxW * origW));
    const outH = Math.max(64, Math.round(bounds.boxH * origH));
    const outCv = document.createElement("canvas");
    outCv.width = outW;
    outCv.height = outH;
    const octx = outCv.getContext("2d");
    if (!octx) {
      return { blob, mime: blob.type || targetMime, changed: false, cropped: false, straightened: false, angleDeg: 0 };
    }

    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.translate(outW / 2, outH / 2);
    if (bounds.shouldStraighten && bounds.angleDeg !== 0) {
      octx.rotate((-bounds.angleDeg * Math.PI) / 180);
    }
    octx.drawImage(bmp, -bounds.centerX * origW, -bounds.centerY * origH);

    const outMime =
      targetMime === "image/png" || targetMime === "image/webp" || targetMime === "image/jpeg"
        ? targetMime
        : "image/jpeg";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      outCv.toBlob(
        b => (b ? resolve(b) : reject(new Error("Gagal merapikan & meluruskan dokumen."))),
        outMime,
        outMime === "image/png" ? undefined : quality / 100,
      );
    });

    return {
      blob: outBlob,
      mime: outMime,
      changed: true,
      cropped: bounds.shouldCrop,
      straightened: bounds.shouldStraighten,
      angleDeg: bounds.angleDeg,
    };
  } finally {
    bmp.close();
  }
}

export type DocScanLook = "color" | "bw";

/* Pure integral-image local background normalization (removes phone camera shadows & yellow paper cast,
   producing crisp white-paper scanner output while keeping color stamps/signatures sharp). */
export function enhanceDocumentScanPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  look: DocScanLook = "color",
): Uint8ClampedArray {
  const n = width * height;
  const out = new Uint8ClampedArray(rgba.length);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    lum[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }

  /* 2D integral image of luminance for O(1) local paper-white estimation */
  const stride = width + 1;
  const integ = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const yOff = y * width;
    const iRow = (y + 1) * stride;
    const prevRow = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += lum[yOff + x];
      integ[iRow + x + 1] = integ[prevRow + x + 1] + rowSum;
    }
  }

  const r = Math.max(12, Math.min(44, Math.round(Math.min(width, height) * 0.045)));
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      const mean = (integ[r1 + x1] - integ[r0 + x1] - integ[r1 + x0] + integ[r0 + x0]) / Math.max(1, area);
      /* Estimate local paper white slightly above local mean */
      const paperWhite = Math.max(60, Math.min(255, mean * 1.07));
      const idx = (y * width + x) * 4;

      if (look === "bw") {
        const norm = (lum[y * width + x] / paperWhite) * 255;
        /* S-curve contrast stretch: crisp white paper + sharp dark ink */
        const stretched = norm > 218 ? 255 : norm < 82 ? Math.max(0, norm * 0.65) : ((norm - 82) / 136) * 255;
        const v = Math.max(0, Math.min(255, Math.round(stretched)));
        out[idx] = v;
        out[idx + 1] = v;
        out[idx + 2] = v;
        out[idx + 3] = 255;
      } else {
        const gain = 252 / paperWhite;
        let R = rgba[idx] * gain;
        let G = rgba[idx + 1] * gain;
        let B = rgba[idx + 2] * gain;
        /* Gentle highlight snap so warm/yellowish paper looks crisp white without blowing out vivid stamps/seals */
        const lNew = 0.299 * R + 0.587 * G + 0.114 * B;
        if (lNew > 218 && Math.max(R, G, B) - Math.min(R, G, B) < 52) {
          R = G = B = 255;
        } else {
          /* Mild S-contrast boost on dark text */
          R = (R - 128) * 1.12 + 128;
          G = (G - 128) * 1.12 + 128;
          B = (B - 128) * 1.12 + 128;
        }
        out[idx] = Math.max(0, Math.min(255, Math.round(R)));
        out[idx + 1] = Math.max(0, Math.min(255, Math.round(G)));
        out[idx + 2] = Math.max(0, Math.min(255, Math.round(B)));
        out[idx + 3] = 255;
      }
    }
  }
  return out;
}

export async function enhanceDocumentScanBlob(
  blob: Blob,
  look: DocScanLook = "color",
  targetMime = "image/jpeg",
  quality = 92,
): Promise<{ blob: Blob; mime: string }> {
  const bmp = await createImageBitmap(blob);
  try {
    const w = bmp.width;
    const h = bmp.height;
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(bmp, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const enhanced = enhanceDocumentScanPixels(imgData.data, w, h, look);
    imgData.data.set(enhanced);
    ctx.putImageData(imgData, 0, 0);

    const outMime =
      targetMime === "image/png" || targetMime === "image/webp" || targetMime === "image/jpeg"
        ? targetMime
        : "image/jpeg";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      cv.toBlob(
        b => (b ? resolve(b) : reject(new Error("Gagal memproses mode scan dokumen."))),
        outMime,
        outMime === "image/png" ? undefined : quality / 100,
      );
    });
    return { blob: outBlob, mime: outMime };
  } finally {
    bmp.close();
  }
}

