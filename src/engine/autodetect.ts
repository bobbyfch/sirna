/* Sirna v2 — 100% browser-local, self-hosted auto-detection engines (all lazy-loaded).
   Zero external CDNs, zero uploads:
   1. Universal Face Detection (native FaceDetector -> lazy MediaPipe BlazeFace ~225 KB)
   2. Background Privacy Blur (lazy MediaPipe SelfieSegmenter ~244 KB)
   3. QR / Barcode Detection (native BarcodeDetector -> lazy jsQR ~45 KB)
   4. Sensitive Text / PII OCR (lazy Tesseract.js self-hosted ~1.9 MB eng fast) */

import {
  buildRedactTemplate,
  clampBox,
  detectFacesNative,
  hasNativeFaceDetector,
  type RedactBox,
  type RedactStyle,
  type RedactTemplateId,
} from "./redact";

/** Match sensitive Indonesian PII tokens (NIK 16-digit, Phone, Email, Card/Account, License Plate). */
export function isSensitiveOcrToken(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 4) return false;
  /* Email */
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(s)) return true;
  /* NIK (16 digits) or Credit Card / Account number (>= 10 digits with optional separators) */
  const digits = s.replace(/[\s.-]/g, "");
  if (/^\d{10,19}$/.test(digits)) return true;
  /* Indonesian Phone number (+628... or 08...) */
  if (/^(?:\+62|62|0)8\d{7,12}$/.test(digits)) return true;
  /* NPWP pattern */
  if (/^\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}$/.test(s)) return true;
  return false;
}

/** Match multi-word sensitive lines (e.g. Indonesian license plates "B 1234 ABC" or spaced NIK). */
export function isSensitiveOcrLine(line: string): boolean {
  const s = line.trim();
  if (/\b[A-Z]{1,2}\s+\d{1,4}\s+[A-Z]{1,3}\b/.test(s)) return true;
  const digits = s.replace(/[\s.-]/g, "");
  if (/\d{16}/.test(digits)) return true;
  if (/(?:\+62|62|0)8\d{8,12}/.test(digits)) return true;
  return false;
}

/** 1. Universal Face Detection: tries native FaceDetector (0 KB) then lazy MediaPipe BlazeFace (self-hosted). */
export async function detectFacesUniversal(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
): Promise<{ boxes: RedactBox[]; engine: "native" | "mediapipe" }> {
  if (hasNativeFaceDetector()) {
    try {
      const nativeBoxes = await detectFacesNative(blob, style);
      if (nativeBoxes.length > 0) {
        return {
          boxes: nativeBoxes.map(b => ({ ...b, emoji })),
          engine: "native",
        };
      }
    } catch {
      /* fallback to MediaPipe */
    }
  }

  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks("/assets/ml/mediapipe");
  const detector = await vision.FaceDetector.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: "/assets/ml/blaze_face_short_range.tflite",
    },
    runningMode: "IMAGE",
    minDetectionConfidence: 0.45,
  });

  const bmp = await createImageBitmap(blob);
  try {
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return { boxes: [], engine: "mediapipe" };
    ctx.drawImage(bmp, 0, 0);

    const result = detector.detect(cv);
    const out: RedactBox[] = [];
    for (let i = 0; i < result.detections.length; i++) {
      const bb = result.detections[i].boundingBox;
      if (!bb) continue;
      const padX = bb.width * 0.14;
      const padY = bb.height * 0.18;
      const norm = clampBox({
        x: (bb.originX - padX) / bmp.width,
        y: (bb.originY - padY) / bmp.height,
        w: (bb.width + padX * 2) / bmp.width,
        h: (bb.height + padY * 2) / bmp.height,
      });
      if (norm) {
        out.push({ id: `mp-face-${Date.now()}-${i}`, ...norm, style, emoji, label: "Wajah" });
      }
    }
    return { boxes: out, engine: "mediapipe" };
  } finally {
    bmp.close();
    detector.close();
  }
}

export type BackgroundMode = "blur" | "transparent" | "red" | "blue";

/**
 * 2. One-Click Background Privacy Blur, Transparent Cutout, or Pas Foto Merah/Biru
 * using lazy self-hosted MediaPipe SelfieSegmenter (~244 KB) with smooth feathered edges.
 */
export async function processBackgroundAuto(
  blob: Blob,
  mode: BackgroundMode = "blur",
  targetMime = "image/jpeg",
  quality = 92,
): Promise<{ blob: Blob; mime: string }> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks("/assets/ml/mediapipe");
  const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: "/assets/ml/selfie_segmenter.tflite",
    },
    runningMode: "IMAGE",
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  });

  const bmp = await createImageBitmap(blob);
  try {
    const w = bmp.width;
    const h = bmp.height;

    const srcCv = document.createElement("canvas");
    srcCv.width = w;
    srcCv.height = h;
    const srcCtx = srcCv.getContext("2d");
    if (!srcCtx) throw new Error("Canvas tidak tersedia.");
    srcCtx.drawImage(bmp, 0, 0);

    const segResult = segmenter.segment(srcCv);
    const mask = segResult.confidenceMasks?.[0];
    if (!mask) throw new Error("Gagal memisahkan subjek dan latar belakang.");

    const mw = mask.width;
    const mh = mask.height;
    const probs = mask.getAsFloat32Array();

    /* Build alpha mask canvas for foreground subject with smooth anti-halo ramp */
    const maskCv = document.createElement("canvas");
    maskCv.width = mw;
    maskCv.height = mh;
    const mctx = maskCv.getContext("2d");
    if (!mctx) throw new Error("Canvas tidak tersedia.");
    const maskImg = mctx.createImageData(mw, mh);
    for (let i = 0; i < probs.length; i++) {
      const p = probs[i];
      const a = p <= 0.38 ? 0 : p >= 0.66 ? 255 : Math.round(((p - 0.38) / 0.28) * 255);
      maskImg.data[i * 4 + 3] = a;
    }
    mctx.putImageData(maskImg, 0, 0);
    segResult.close();

    /* Foreground cutout with subtle 1.2px edge feather for clean hair/shoulder transition */
    const fgCv = document.createElement("canvas");
    fgCv.width = w;
    fgCv.height = h;
    const fgCtx = fgCv.getContext("2d");
    if (!fgCtx) throw new Error("Canvas tidak tersedia.");
    fgCtx.drawImage(bmp, 0, 0);
    fgCtx.globalCompositeOperation = "destination-in";
    if ("filter" in fgCtx) fgCtx.filter = "blur(1.2px)";
    fgCtx.drawImage(maskCv, 0, 0, w, h);
    fgCtx.filter = "none";

    const outCv = document.createElement("canvas");
    outCv.width = w;
    outCv.height = h;
    const outCtx = outCv.getContext("2d");
    if (!outCtx) throw new Error("Canvas tidak tersedia.");

    if (mode === "red" || mode === "blue") {
      outCtx.fillStyle = mode === "red" ? "#C8102E" : "#0057B8";
      outCtx.fillRect(0, 0, w, h);
    } else if (mode === "blur") {
      const smallW = Math.max(16, Math.round(w * 0.08));
      const smallH = Math.max(16, Math.round(h * 0.08));
      const bgSmall = document.createElement("canvas");
      bgSmall.width = smallW;
      bgSmall.height = smallH;
      const bsCtx = bgSmall.getContext("2d");
      if (bsCtx) {
        bsCtx.drawImage(bmp, 0, 0, smallW, smallH);
        if ("filter" in outCtx) outCtx.filter = `blur(${Math.max(12, Math.round(Math.min(w, h) * 0.025))}px)`;
        outCtx.drawImage(bgSmall, 0, 0, w, h);
        outCtx.filter = "none";
      } else {
        outCtx.drawImage(bmp, 0, 0);
      }
    }
    /* For mode === "transparent", canvas stays transparent */

    /* Composite sharp subject over chosen background */
    outCtx.drawImage(fgCv, 0, 0);

    const outMime =
      mode === "transparent"
        ? "image/png"
        : targetMime === "image/png" || targetMime === "image/webp" || targetMime === "image/jpeg"
          ? targetMime
          : "image/jpeg";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      outCv.toBlob(
        b => (b ? resolve(b) : reject(new Error("Gagal merender latar belakang."))),
        outMime,
        outMime === "image/png" ? undefined : quality / 100,
      );
    });
    return { blob: outBlob, mime: outMime };
  } finally {
    bmp.close();
    segmenter.close();
  }
}

export async function blurBackgroundAuto(
  blob: Blob,
  targetMime = "image/jpeg",
  quality = 92,
): Promise<{ blob: Blob; mime: string }> {
  return processBackgroundAuto(blob, "blur", targetMime, quality);
}

interface NativeBarcodeDetector {
  detect(image: ImageBitmap): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

/** 3. Universal QR / Barcode Detection: tries native BarcodeDetector (0 KB), then lazy jsQR (~45 KB). */
export async function detectQrCodesUniversal(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
): Promise<RedactBox[]> {
  const bmp = await createImageBitmap(blob);
  try {
    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: new () => NativeBarcodeDetector }).BarcodeDetector;
        const det = new Ctor();
        const codes = await det.detect(bmp);
        if (codes.length > 0) {
          const out: RedactBox[] = [];
          for (let i = 0; i < codes.length; i++) {
            const r = codes[i].boundingBox;
            const norm = clampBox({
              x: (r.x - r.width * 0.08) / bmp.width,
              y: (r.y - r.height * 0.08) / bmp.height,
              w: (r.width * 1.16) / bmp.width,
              h: (r.height * 1.16) / bmp.height,
            });
            if (norm) out.push({ id: `qr-${Date.now()}-${i}`, ...norm, style, emoji });
          }
          return out;
        }
      } catch {
        /* fallback to jsQR */
      }
    }

    const mod = await import("jsqr");
    const jsQR = mod.default;
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const sw = Math.max(1, Math.round(bmp.width * scale));
    const sh = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement("canvas");
    cv.width = sw;
    cv.height = sh;
    const ctx = cv.getContext("2d");
    if (!ctx) return [];
    ctx.drawImage(bmp, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    const hit = jsQR(imgData.data, sw, sh, { inversionAttempts: "attemptBoth" });
    if (!hit) return [];

    const pts = [
      hit.location.topLeftCorner,
      hit.location.topRightCorner,
      hit.location.bottomLeftCorner,
      hit.location.bottomRightCorner,
    ];
    const minX = Math.min(...pts.map(p => p.x));
    const maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y));
    const maxY = Math.max(...pts.map(p => p.y));
    const padX = (maxX - minX) * 0.08;
    const padY = (maxY - minY) * 0.08;
    const norm = clampBox({
      x: (minX - padX) / sw,
      y: (minY - padY) / sh,
      w: (maxX - minX + padX * 2) / sw,
      h: (maxY - minY + padY * 2) / sh,
    });
    return norm ? [{ id: `qr-${Date.now()}-0`, ...norm, style, emoji, label: "QR" }] : [];
  } finally {
    bmp.close();
  }
}

/** 3b. Decode QR code text/URL safely offline (without scanning with phone camera). */
export async function decodeQrPayloadsUniversal(blob: Blob): Promise<string[]> {
  const bmp = await createImageBitmap(blob);
  try {
    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: new () => NativeBarcodeDetector }).BarcodeDetector;
        const det = new Ctor();
        const codes = await det.detect(bmp);
        const vals = codes
          .map(c => (c as { rawValue?: string }).rawValue?.trim() ?? "")
          .filter(Boolean);
        if (vals.length > 0) return [...new Set(vals)];
      } catch {
        /* fallback to jsQR */
      }
    }

    const mod = await import("jsqr");
    const jsQR = mod.default;
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const sw = Math.max(1, Math.round(bmp.width * scale));
    const sh = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement("canvas");
    cv.width = sw;
    cv.height = sh;
    const ctx = cv.getContext("2d");
    if (!ctx) return [];
    ctx.drawImage(bmp, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    const hit = jsQR(imgData.data, sw, sh, { inversionAttempts: "attemptBoth" });
    return hit?.data?.trim() ? [hit.data.trim()] : [];
  } finally {
    bmp.close();
  }
}

export interface OcrWordNorm {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  conf?: number;
}

export interface OcrLineNorm {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  words: OcrWordNorm[];
}

/**
 * Pure OCR image preprocessor:
 * - Suppresses cyan/blue security patterns (e.g. Indonesian e-KTP background) via red-weighted luminance
 * - Stretches 2nd..94th percentile dynamic range so printed ink snaps dark against a bright background.
 */
export function preprocessOcrPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const pixelCount = Math.max(1, width * height);
  const len = Math.min(rgba.length, pixelCount * 4);
  const actualPixels = Math.floor(len / 4);
  if (actualPixels <= 0) return new Uint8ClampedArray(rgba);

  const step = Math.max(1, Math.floor(actualPixels / 16000));
  let sumR = 0;
  let sumB = 0;
  let samples = 0;
  for (let p = 0; p < actualPixels; p += step) {
    const idx = p * 4;
    sumR += rgba[idx];
    sumB += rgba[idx + 2];
    samples++;
  }
  const avgR = sumR / Math.max(1, samples);
  const avgB = sumB / Math.max(1, samples);
  const cyanTinted = avgB - avgR > 12;

  const gray = new Uint8Array(actualPixels);
  const hist = new Uint32Array(256);
  for (let p = 0; p < actualPixels; p++) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const raw = cyanTinted ? 0.68 * r + 0.22 * g + 0.1 * b : 0.299 * r + 0.587 * g + 0.114 * b;
    const lum = Math.max(0, Math.min(255, Math.round(raw)));
    gray[p] = lum;
    hist[lum]++;
  }

  let low = 0;
  let high = 255;
  let cum = 0;
  const lowTarget = actualPixels * 0.02;
  const highTarget = actualPixels * 0.94;
  for (let k = 0; k < 256; k++) {
    cum += hist[k];
    if (cum >= lowTarget) {
      low = k;
      break;
    }
  }
  cum = 0;
  for (let k = 0; k < 256; k++) {
    cum += hist[k];
    if (cum >= highTarget) {
      high = k;
      break;
    }
  }

  const span = Math.max(24, high - low);
  const out = new Uint8ClampedArray(rgba.length);
  for (let p = 0; p < actualPixels; p++) {
    const norm = Math.max(0, Math.min(1, (gray[p] - low) / span));
    const stretched = Math.max(0, Math.min(255, Math.round(Math.pow(norm, 1.08) * 255)));
    const idx = p * 4;
    out[idx] = stretched;
    out[idx + 1] = stretched;
    out[idx + 2] = stretched;
    out[idx + 3] = 255;
  }
  return out;
}

async function prepareOcrCanvas(blob: Blob): Promise<{ canvas: HTMLCanvasElement; sw: number; sh: number } | null> {
  const bmp = await createImageBitmap(blob);
  try {
    const maxSide = Math.max(bmp.width, bmp.height, 1);
    const scale = maxSide > 2000 ? 2000 / maxSide : Math.min(2.2, 1800 / maxSide);
    const sw = Math.max(1, Math.round(bmp.width * scale));
    const sh = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement("canvas");
    cv.width = sw;
    cv.height = sh;
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    const processed = preprocessOcrPixels(imgData.data, sw, sh);
    imgData.data.set(processed);
    ctx.putImageData(imgData, 0, 0);
    return { canvas: cv, sw, sh };
  } finally {
    bmp.close();
  }
}

export async function extractOcrLayout(blob: Blob): Promise<OcrLineNorm[]> {
  const Tesseract = await import("tesseract.js");
  const prepared = await prepareOcrCanvas(blob);
  if (!prepared) return [];

  const worker = await Tesseract.createWorker("eng", 1, {
    workerPath: "/assets/ml/tesseract/worker.min.js",
    corePath: "/assets/ml/tesseract",
    langPath: "/assets/ml",
    cacheMethod: "readOnly",
  });
  try {
    const res = await worker.recognize(prepared.canvas, {}, { blocks: true });
    const lines: OcrLineNorm[] = [];
    const { sw, sh } = prepared;
    for (const block of res.data.blocks ?? []) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const text = (line.text || "").trim();
          const bb = line.bbox;
          if (!text || !bb) continue;
          const words: OcrWordNorm[] = [];
          for (const w of line.words ?? []) {
            const wt = (w.text || "").trim();
            if (!wt || !w.bbox) continue;
            words.push({
              text: wt,
              x0: Math.max(0, Math.min(1, w.bbox.x0 / sw)),
              y0: Math.max(0, Math.min(1, w.bbox.y0 / sh)),
              x1: Math.max(0, Math.min(1, w.bbox.x1 / sw)),
              y1: Math.max(0, Math.min(1, w.bbox.y1 / sh)),
              conf: w.confidence,
            });
          }
          words.sort((a, b) => a.x0 - b.x0);
          lines.push({
            text,
            x0: Math.max(0, Math.min(1, bb.x0 / sw)),
            y0: Math.max(0, Math.min(1, bb.y0 / sh)),
            x1: Math.max(0, Math.min(1, bb.x1 / sw)),
            y1: Math.max(0, Math.min(1, bb.y1 / sh)),
            words,
          });
        }
      }
    }
    lines.sort((a, b) => a.y0 - b.y0);
    return lines;
  } finally {
    await worker.terminate();
  }
}

function normalizeDigitCandidate(raw: string): string {
  const compact = raw.trim().replace(/[\s.,:/()\-|+]/g, "");
  if (!compact) return "";
  const digitCount = (compact.match(/\d/g) ?? []).length;
  const alnumCount = (compact.match(/[A-Za-z0-9]/g) ?? []).length;
  if (alnumCount === 0 || digitCount / alnumCount < 0.65) return compact;
  return compact
    .replace(/[OoQq]/g, "0")
    .replace(/[Il]/g, "1")
    .replace(/[Ss]/g, "5")
    .replace(/B/g, "8");
}

function classifySensitiveSpan(raw: string): string | null {
  const s = raw.trim().replace(/^[:;,]+|[:;,]+$/g, "");
  if (s.length < 4) return null;
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(s)) return "Email";
  if (/^\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}$/.test(s)) return "NPWP";

  const normDigits = normalizeDigitCandidate(s);
  if (/^\d{16}$/.test(normDigits)) return "NIK";
  if (/^(?:62|0)8\d{8,12}$/.test(normDigits)) return "No. HP";
  if (/^\d{10,19}$/.test(normDigits)) return "No. Rekening";

  if (/^[A-Z]{1,2}\s+\d{1,4}\s+[A-Z]{1,3}$/.test(s)) return "Plat Nomor";
  return null;
}

function boxOverlapRatio(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(a.x + a.w, b.x + b.w);
  const iy2 = Math.min(a.y + a.h, b.y + b.h);
  if (ix2 <= ix1 || iy2 <= iy1) return 0;
  const inter = (ix2 - ix1) * (iy2 - iy1);
  const minArea = Math.max(1e-6, Math.min(a.w * a.h, b.w * b.h));
  return inter / minArea;
}

/**
 * Pure value-only PII extractor from OCR layout:
 * - Groups adjacent tokens (e.g. spaced NIKs, formatted phone numbers, Indonesian license plates)
 * - Normalizes digit-context OCR confusions (O->0, I/l->1, S->5, B->8)
 * - Bounds ONLY the matched sensitive value words, skipping field labels ("NIK", "No.", "HP", "Plat", ":").
 */
export function extractSensitiveBoxesFromLayout(
  lines: OcrLineNorm[],
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
  ts = Date.now(),
): RedactBox[] {
  const rawOut: RedactBox[] = [];
  const labelStopRe = /^(:|nik|no\.?|nomor|hp|telp|wa|plat|nopol|rekening|rek|email|npwp)$/i;

  for (const line of lines) {
    const words =
      line.words && line.words.length > 0
        ? [...line.words].sort((a, b) => a.x0 - b.x0)
        : [{ text: line.text, x0: line.x0, y0: line.y0, x1: line.x1, y1: line.y1 }];

    let i = 0;
    let lineMatchedAny = false;
    while (i < words.length) {
      const w0 = words[i].text.trim();
      const w0Bare = w0.replace(/^[:;,]+|[:;,]+$/g, "");
      if (!w0Bare || labelStopRe.test(w0) || labelStopRe.test(w0Bare)) {
        i++;
        continue;
      }

      let hitLen = 0;
      let hitLabel: string | null = null;
      const maxLen = Math.min(5, words.length - i);
      for (let len = 1; len <= maxLen; len++) {
        const slice = words.slice(i, i + len);
        if (len > 1 && slice.some(sw => /^:$/.test(sw.text.trim()) || labelStopRe.test(sw.text.trim().replace(/[:;,]$/g, "")))) {
          break;
        }
        if (len > 1) {
          const firstHasDigits = /\d/.test(normalizeDigitCandidate(slice[0].text));
          const isPlateStart = /^[A-Z]{1,2}$/.test(slice[0].text.trim());
          if (!firstHasDigits && !isPlateStart) break;
        }
        const spanText = slice.map(sw => sw.text.trim()).join(" ");
        const cls = classifySensitiveSpan(spanText);
        if (cls) {
          hitLen = len;
          hitLabel = cls;
          /* Try extending spaced digit sequence if next word is short trailing digits */
          if (len === maxLen || cls === "Email" || cls === "NPWP" || cls === "Plat Nomor") break;
        }
      }

      if (hitLen > 0 && hitLabel) {
        const matched = words.slice(i, i + hitLen);
        const x0 = Math.min(...matched.map(w => w.x0));
        const y0 = Math.min(...matched.map(w => w.y0));
        const x1 = Math.max(...matched.map(w => w.x1));
        const y1 = Math.max(...matched.map(w => w.y1));
        const norm = clampBox({
          x: x0 - 0.004,
          y: y0 - 0.003,
          w: x1 - x0 + 0.008,
          h: y1 - y0 + 0.006,
        });
        if (norm) {
          rawOut.push({
            id: `ocr-w-${ts}-${rawOut.length}`,
            ...norm,
            style,
            emoji,
            strength,
            label: hitLabel,
          });
          lineMatchedAny = true;
        }
        i += hitLen;
      } else {
        i++;
      }
    }

    if (!lineMatchedAny && isSensitiveOcrLine(line.text)) {
      const stripped = line.text.replace(/^(?:nik|no\.?\s*hp|hp|telp|plat)\s*[:.]?\s*/i, "").trim();
      const norm = clampBox({
        x: line.x0 + (stripped.length < line.text.length ? Math.min(0.22, (line.x1 - line.x0) * 0.25) : 0) - 0.004,
        y: line.y0 - 0.003,
        w: line.x1 - line.x0 + 0.008,
        h: line.y1 - line.y0 + 0.006,
      });
      if (norm) {
        rawOut.push({
          id: `ocr-l-${ts}-${rawOut.length}`,
          ...norm,
          style,
          emoji,
          strength,
          label: "Info Sensitif",
        });
      }
    }
  }

  /* Deduplicate overlapping or contained boxes */
  const deduped: RedactBox[] = [];
  for (const b of rawOut) {
    if (!deduped.some(existing => boxOverlapRatio(existing, b) > 0.7)) {
      deduped.push(b);
    }
  }
  return deduped;
}

/** 4. Auto-Sensor Sensitive Text (NIK, Phone, Email, Card, Plate) via self-hosted lazy Tesseract.js OCR. */
export async function detectSensitiveTextOcr(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
): Promise<RedactBox[]> {
  const lines = await extractOcrLayout(blob);
  return extractSensitiveBoxesFromLayout(lines, style, emoji, strength);
}

interface LeftLineEntry {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  words: OcrWordNorm[];
}

function splitLabelAndValueWords(
  words: OcrWordNorm[],
  isNik = false,
): { labelEndX: number | null; valWords: OcrWordNorm[] } {
  const sorted = [...words].sort((a, b) => a.x0 - b.x0);
  const labelKeywordRe =
    /^(nik|nama|tempat|tempat\/tgl|tgl|lahir|tempat\/tgl\.?\s*lahir|jenis|kelamin|alamat|rt\/rw|rt|rw|kel\/desa|kel|desa|kecamatan|agama|darah)$/i;

  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i].text.trim();
    const cPos = t.indexOf(":");
    if (cPos >= 0) {
      const prefix = t.slice(0, cPos);
      const suffix = t.slice(cPos + 1).trim();
      const charFrac = t.length > 0 ? (cPos + 1) / t.length : 1;
      const splitX = sorted[i].x0 + (sorted[i].x1 - sorted[i].x0) * charFrac;
      const valWords: OcrWordNorm[] = [];
      if (suffix) {
        valWords.push({ ...sorted[i], text: suffix, x0: splitX + 0.002 });
      }
      valWords.push(...sorted.slice(i + 1));
      const labelEndX = splitX;
      return { labelEndX, valWords };
    }
  }

  let lastLabelIdx = -1;
  for (let i = 0; i < sorted.length; i++) {
    const clean = sorted[i].text.trim().replace(/[.:;,/]+$/, "");
    if (isNik && normalizeDigitCandidate(sorted[i].text).length >= 8) break;
    if (labelKeywordRe.test(clean) || labelKeywordRe.test(sorted[i].text.trim())) {
      lastLabelIdx = i;
    }
  }
  if (lastLabelIdx >= 0) {
    return {
      labelEndX: sorted[lastLabelIdx].x1,
      valWords: sorted.slice(lastLabelIdx + 1),
    };
  }

  return { labelEndX: null, valWords: sorted };
}

function medianNum(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Pure precision Indonesian e-KTP layout aligner:
 * - Isolates left text column strictly left of portrait photo face anchor
 * - Detects colon / label boundaries to place value-only boxes (never covering field labels)
 * - Uses Jenis Kelamin & Agama as non-redacted row boundaries so boxes never bleed vertically
 * - Places Tanda Tangan strictly below the portrait/city/date text on the right.
 */
export function alignKtpBoxesFromLayout(
  lines: OcrLineNorm[],
  faceBoxes: Array<{ x: number; y: number; w: number; h: number }>,
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
  ts = Date.now(),
): { boxes: RedactBox[]; anchored: boolean } {
  const fallback = buildRedactTemplate("ktp", style, emoji, strength);
  if (lines.length === 0) return { boxes: fallback, anchored: false };

  const rightFaces = faceBoxes.filter(f => f.x + f.w / 2 > 0.52);
  const ktpFace =
    rightFaces.length > 0
      ? [...rightFaces].sort((a, b) => b.w * b.h - a.w * a.h)[0]
      : null;

  const photoLeftX = ktpFace
    ? Math.max(0.54, Math.min(0.76, ktpFace.x - ktpFace.w * 0.42))
    : 0.665;
  const textMaxX = photoLeftX - 0.015;

  const leftEntries: LeftLineEntry[] = [];
  let dateBottomY: number | null = null;

  for (const ln of lines) {
    const allWords =
      ln.words && ln.words.length > 0
        ? [...ln.words].sort((a, b) => a.x0 - b.x0)
        : [{ text: ln.text, x0: ln.x0, y0: ln.y0, x1: ln.x1, y1: ln.y1 }];

    const leftWords = allWords.filter(w => w.x0 < textMaxX);
    if (leftWords.length > 0) {
      leftEntries.push({
        text: leftWords.map(w => w.text).join(" ").trim(),
        x0: Math.min(...leftWords.map(w => w.x0)),
        y0: Math.min(...leftWords.map(w => w.y0)),
        x1: Math.max(...leftWords.map(w => w.x1)),
        y1: Math.max(...leftWords.map(w => w.y1)),
        words: leftWords,
      });
    }

    const rightWords = allWords.filter(w => w.x0 >= photoLeftX - 0.06);
    if (rightWords.length > 0) {
      const rText = rightWords.map(w => w.text).join(" ");
      const ry0 = Math.min(...rightWords.map(w => w.y0));
      const ry1 = Math.max(...rightWords.map(w => w.y1));
      const minBelowPhotoY = ktpFace ? ktpFace.y + ktpFace.h * 0.85 : 0.6;
      const looksLikeDateOrCity =
        /\d{2}[-/.]\d{2}[-/.]\d{4}/.test(rText) || (ry0 >= minBelowPhotoY && ry0 <= 0.84 && /[A-Z]{3,}/i.test(rText));
      if (looksLikeDateOrCity && ry0 >= 0.5 && ry0 <= 0.85) {
        dateBottomY = dateBottomY === null ? ry1 : Math.max(dateBottomY, ry1);
      }
    }
  }

  const nikEntry = leftEntries.find(
    e =>
      (/\bnik\b/i.test(e.text) || /\d{12,16}/.test(normalizeDigitCandidate(e.text))) &&
      e.y0 > 0.06 &&
      e.y0 < 0.36,
  );
  const namaEntry = leftEntries.find(e => /\bnama\b/i.test(e.text) && e.y0 > 0.12 && e.y0 < 0.45);
  const ttlEntry = leftEntries.find(
    e =>
      (/tempat|lahir|\d{2}[-/.]\d{2}[-/.]\d{4}/i.test(e.text) && !/\bnama\b/i.test(e.text)) &&
      e.y0 > 0.22 &&
      e.y0 < 0.52,
  );
  const jkEntry = leftEntries.find(
    e => /jenis|kelamin|laki|perempuan|gol\.?\s*darah/i.test(e.text) && e.y0 > 0.30 && e.y0 < 0.62,
  );
  const addrEntries = leftEntries.filter(
    e => /alamat|rt\s*\/?\s*rw|rtrw|kel\s*\/?\s*desa|keldesa|kecamatan/i.test(e.text) && e.y0 > 0.32 && e.y0 < 0.78,
  );
  const agamaEntries = leftEntries.filter(
    e => /agama|islam|kristen|katolik|hindu|buddha|status|perkawinan|pekerjaan/i.test(e.text) && e.y0 > 0.46,
  );
  const minAgamaY0 = agamaEntries.length > 0 ? Math.min(...agamaEntries.map(e => e.y0)) : null;

  const anyAnchor = Boolean(nikEntry || namaEntry || ttlEntry || addrEntries.length > 0);
  if (!anyAnchor) return { boxes: fallback, anchored: false };

  const colCandidates: number[] = [];
  for (const row of [namaEntry, ttlEntry, jkEntry, ...addrEntries, ...agamaEntries]) {
    if (!row) continue;
    const sp = splitLabelAndValueWords(row.words, false);
    if (sp.valWords.length > 0 && sp.valWords[0].x0 >= 0.18 && sp.valWords[0].x0 <= 0.46) {
      colCandidates.push(sp.valWords[0].x0);
    } else if (sp.labelEndX !== null && sp.labelEndX >= 0.14 && sp.labelEndX <= 0.42) {
      colCandidates.push(sp.labelEndX + 0.012);
    }
  }
  const valueColX = medianNum(colCandidates, 0.285);
  const dy = nikEntry ? Math.max(-0.06, Math.min(0.06, nikEntry.y0 - 0.175)) : 0;

  const out: RedactBox[] = [];

  /* 1. NIK — single tight row over digits */
  if (nikEntry) {
    const sp = splitLabelAndValueWords(nikEntry.words, true);
    const hasVal = sp.valWords.length > 0;
    const x1 = hasVal
      ? Math.max(sp.labelEndX !== null ? sp.labelEndX + 0.005 : 0, Math.min(sp.valWords[0].x0 - 0.004, valueColX - 0.01))
      : Math.max(0.18, valueColX - 0.04);
    const x2 = hasVal
      ? Math.min(Math.max(textMaxX, 0.68), Math.max(sp.valWords[sp.valWords.length - 1].x1 + 0.008, x1 + 0.28))
      : Math.min(0.69, x1 + 0.40);
    let y1 = (hasVal ? Math.min(...sp.valWords.map(w => w.y0)) : nikEntry.y0) - 0.004;
    let y2 = (hasVal ? Math.max(...sp.valWords.map(w => w.y1)) : nikEntry.y1) + 0.004;
    if (y2 - y1 < 0.032) {
      const midY = (y1 + y2) / 2;
      y1 = midY - 0.017;
      y2 = midY + 0.017;
    }
    if (namaEntry) y2 = Math.min(y2, namaEntry.y0 - 0.002);
    const norm = clampBox({ x: x1, y: y1, w: x2 - x1, h: Math.max(0.025, y2 - y1) });
    if (norm) out.push({ id: `tpl-ktp-nik-${ts}`, ...norm, style, emoji, strength, label: "NIK" });
  } else {
    out.push({ ...fallback[0], y: Math.max(0.05, fallback[0].y + dy) });
  }

  /* 2. Nama — tight value-only box on Nama row */
  if (namaEntry) {
    const sp = splitLabelAndValueWords(namaEntry.words, false);
    const hasVal = sp.valWords.length > 0;
    const x1 = Math.max(
      sp.labelEndX !== null ? sp.labelEndX + 0.006 : 0,
      hasVal ? Math.min(sp.valWords[0].x0 - 0.004, valueColX - 0.004) : valueColX - 0.004,
    );
    const x2 = Math.min(
      textMaxX,
      hasVal ? Math.max(sp.valWords[sp.valWords.length - 1].x1 + 0.01, x1 + 0.22) : Math.max(valueColX + 0.28, x1 + 0.22),
    );
    const y1 = namaEntry.y0 - 0.004;
    let y2 = namaEntry.y1 + 0.004;
    if (ttlEntry) y2 = Math.min(y2, ttlEntry.y0 - 0.002);
    if (jkEntry) y2 = Math.min(y2, jkEntry.y0 - 0.003);
    const norm = clampBox({ x: x1, y: y1, w: x2 - x1, h: Math.max(0.022, y2 - y1) });
    if (norm) out.push({ id: `tpl-ktp-nama-${ts}`, ...norm, style, emoji, strength, label: "Nama" });
  }

  /* 3. Tempat/Tgl Lahir — separate tight box strictly above Jenis Kelamin */
  if (ttlEntry) {
    const sp = splitLabelAndValueWords(ttlEntry.words, false);
    const hasVal = sp.valWords.length > 0;
    const x1 = Math.max(
      sp.labelEndX !== null ? sp.labelEndX + 0.006 : 0,
      hasVal ? Math.min(sp.valWords[0].x0 - 0.004, valueColX - 0.004) : valueColX - 0.004,
    );
    const x2 = Math.min(
      textMaxX,
      hasVal ? Math.max(sp.valWords[sp.valWords.length - 1].x1 + 0.01, x1 + 0.24) : Math.max(valueColX + 0.30, x1 + 0.24),
    );
    const y1 = Math.max(namaEntry ? namaEntry.y1 + 0.002 : 0, ttlEntry.y0 - 0.004);
    let y2 = ttlEntry.y1 + 0.004;
    if (jkEntry) y2 = Math.min(y2, jkEntry.y0 - 0.003);
    const norm = clampBox({ x: x1, y: y1, w: x2 - x1, h: Math.max(0.022, y2 - y1) });
    if (norm) out.push({ id: `tpl-ktp-ttl-${ts}`, ...norm, style, emoji, strength, label: "TTL" });
  } else if (namaEntry) {
    const rowH = Math.max(0.032, namaEntry.y1 - namaEntry.y0);
    const y1 = namaEntry.y1 + 0.004;
    let y2 = y1 + rowH + 0.004;
    if (jkEntry) y2 = Math.min(y2, jkEntry.y0 - 0.003);
    const norm = clampBox({ x: valueColX - 0.004, y: y1, w: Math.max(0.2, textMaxX - (valueColX - 0.004)), h: Math.max(0.022, y2 - y1) });
    if (norm) out.push({ id: `tpl-ktp-ttl-${ts}`, ...norm, style, emoji, strength, label: "TTL" });
  } else {
    out.push({ ...fallback[1], x: valueColX - 0.004, w: Math.min(textMaxX - (valueColX - 0.004), fallback[1].w), y: Math.max(0.12, fallback[1].y + dy) });
  }

  /* 4. Alamat (Alamat, RT/RW, Kel/Desa, Kecamatan) — value column strictly bounded above Agama & left of photo */
  if (addrEntries.length > 0) {
    let maxLabelEndX: number | null = null;
    let maxValX1: number | null = null;
    for (const ae of addrEntries) {
      const sp = splitLabelAndValueWords(ae.words, false);
      if (sp.labelEndX !== null) {
        maxLabelEndX = maxLabelEndX === null ? sp.labelEndX : Math.max(maxLabelEndX, sp.labelEndX);
      }
      for (const vw of sp.valWords) {
        maxValX1 = maxValX1 === null ? vw.x1 : Math.max(maxValX1, vw.x1);
      }
    }
    const x1 = Math.min(textMaxX - 0.12, Math.max(maxLabelEndX !== null ? maxLabelEndX + 0.006 : 0, valueColX - 0.004));
    const x2 = Math.min(textMaxX, Math.max(maxValX1 !== null ? maxValX1 + 0.012 : valueColX + 0.28, x1 + 0.20));
    const y1 = Math.max(jkEntry ? jkEntry.y1 + 0.003 : 0, Math.min(...addrEntries.map(a => a.y0)) - 0.004);
    const y2 = Math.min(minAgamaY0 !== null ? minAgamaY0 - 0.004 : 0.78, Math.max(...addrEntries.map(a => a.y1)) + 0.005);
    const norm = clampBox({ x: x1, y: y1, w: x2 - x1, h: Math.max(0.04, y2 - y1) });
    if (norm) out.push({ id: `tpl-ktp-addr-${ts}`, ...norm, style, emoji, strength, label: "Alamat" });
  } else {
    out.push({
      ...fallback[2],
      x: valueColX - 0.004,
      w: Math.max(0.18, Math.min(textMaxX - (valueColX - 0.004), fallback[2].w)),
      y: Math.max(0.25, fallback[2].y + dy),
    });
  }

  /* 5. Tanda Tangan — strictly below right-side city/date line or portrait photo */
  const sigX = ktpFace ? Math.max(0.62, photoLeftX) : 0.69;
  const sigW = ktpFace ? Math.min(0.97 - sigX, Math.max(0.19, ktpFace.w * 1.55)) : 0.25;
  const sigY =
    dateBottomY !== null
      ? Math.max(0.66, Math.min(0.84, dateBottomY + 0.008))
      : ktpFace
        ? Math.max(0.71, Math.min(0.84, ktpFace.y + ktpFace.h * 1.55))
        : 0.75;
  const sigH = Math.min(0.15, Math.max(0.085, 0.94 - sigY));
  const sigNorm = clampBox({ x: sigX, y: sigY, w: sigW, h: sigH });
  if (sigNorm) {
    out.push({ id: `tpl-ktp-sig-${ts}`, ...sigNorm, style, emoji, strength, label: "Tanda Tangan" });
  }

  return { boxes: out, anchored: true };
}

/**
 * 5. Smart Document Template Alignment (e-KTP Indo, Kartu Bank, Resi Paket, Transfer, Chat).
 * Uses preprocessed local OCR + Face/QR anchors so boxes snap tightly to actual sensitive values.
 */
export async function detectDocumentTemplateSmart(
  blob: Blob,
  template: RedactTemplateId,
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
): Promise<{ boxes: RedactBox[]; anchored: boolean }> {
  const fallback = buildRedactTemplate(template, style, emoji, strength);
  const ts = Date.now();

  try {
    if (template === "resi") {
      const [qrBoxes, ocrBoxes] = await Promise.all([
        detectQrCodesUniversal(blob, style, emoji).catch(() => [] as RedactBox[]),
        detectSensitiveTextOcr(blob, style, emoji, strength).catch(() => [] as RedactBox[]),
      ]);
      const combined: RedactBox[] = [
        ...qrBoxes.map((b, i) => ({ ...b, strength, label: i === 0 ? "QR / Barcode" : `QR ${i + 1}` })),
        ...ocrBoxes.map((b, i) => ({ ...b, strength, label: b.label || `Teks ${i + 1}` })),
      ];
      if (combined.length > 0) return { boxes: combined, anchored: true };
      return { boxes: fallback, anchored: false };
    }

    if (template === "chat") {
      const ocrBoxes = await detectSensitiveTextOcr(blob, style, emoji, strength).catch(() => [] as RedactBox[]);
      const headerBox = fallback[0];
      const combined: RedactBox[] = [
        headerBox,
        ...ocrBoxes.filter(b => b.y > 0.11).map((b, i) => ({ ...b, strength, label: b.label || `Info ${i + 1}` })),
      ];
      return { boxes: combined, anchored: ocrBoxes.length > 0 };
    }

    if (template === "ktp") {
      const [lines, faceRes] = await Promise.all([
        extractOcrLayout(blob),
        detectFacesUniversal(blob, style, emoji).catch(() => ({ boxes: [] as RedactBox[], engine: "mediapipe" as const })),
      ]);
      return alignKtpBoxesFromLayout(lines, faceRes.boxes, style, emoji, strength, ts);
    }

    const lines = await extractOcrLayout(blob);
    if (lines.length === 0) return { boxes: fallback, anchored: false };

    if (template === "transfer") {
      const tfBoxes: RedactBox[] = [];
      for (const ln of lines) {
        const digits = normalizeDigitCandidate(ln.text);
        const isNominal = /\b(?:rp\.?\s*[\d.,]{3,}|saldo|nominal|total\s+bayar)\b/i.test(ln.text);
        const isRefOrRek =
          /\b(?:no\.?\s*ref|referensi|rekening|tujuan|pengirim|virtual|transaksi)\b/i.test(ln.text) ||
          /\d{10,20}/.test(digits);
        if (isNominal || isRefOrRek) {
          const sp = splitLabelAndValueWords(ln.words, false);
          const x1 = sp.valWords.length > 0 ? sp.valWords[0].x0 - 0.006 : ln.x0 - 0.008;
          const x2 = sp.valWords.length > 0 ? sp.valWords[sp.valWords.length - 1].x1 + 0.008 : ln.x1 + 0.008;
          const norm = clampBox({
            x: Math.max(0.01, x1),
            y: Math.max(0, ln.y0 - 0.005),
            w: Math.min(0.98, Math.max(0.08, x2 - x1)),
            h: Math.max(0.026, ln.y1 - ln.y0 + 0.01),
          });
          if (norm) {
            tfBoxes.push({
              id: `tpl-tf-${ts}-${tfBoxes.length}`,
              ...norm,
              style,
              emoji,
              strength,
              label: isNominal ? "Nominal / Saldo" : "Rekening / Ref",
            });
          }
        }
      }
      if (tfBoxes.length > 0) return { boxes: tfBoxes.slice(0, 8), anchored: true };
      return { boxes: fallback, anchored: false };
    }

    if (template === "card") {
      const cardBoxes: RedactBox[] = [];
      for (const ln of lines) {
        const digits = normalizeDigitCandidate(ln.text);
        if (/\d{12,19}/.test(digits)) {
          const norm = clampBox({ x: ln.x0 - 0.012, y: ln.y0 - 0.01, w: ln.x1 - ln.x0 + 0.024, h: ln.y1 - ln.y0 + 0.02 });
          if (norm) cardBoxes.push({ id: `tpl-card-num-${ts}-${cardBoxes.length}`, ...norm, style, emoji, strength, label: "Nomor Kartu" });
        } else if (/\b\d{2}\s*\/\s*\d{2,4}\b/.test(ln.text)) {
          const norm = clampBox({ x: ln.x0 - 0.012, y: ln.y0 - 0.01, w: ln.x1 - ln.x0 + 0.024, h: ln.y1 - ln.y0 + 0.02 });
          if (norm) cardBoxes.push({ id: `tpl-card-exp-${ts}-${cardBoxes.length}`, ...norm, style, emoji, strength, label: "Masa Berlaku" });
        }
      }
      if (cardBoxes.length > 0) return { boxes: cardBoxes, anchored: true };
      return { boxes: fallback, anchored: false };
    }

    return { boxes: fallback, anchored: false };
  } catch {
    return { boxes: fallback, anchored: false };
  }
}

/**
 * 6. 1-Click Universal Smart Scan: runs Face + QR + Sensitive Text (NIK/HP/Email/Plat) locally together.
 */
export async function detectAllSensitiveAuto(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
): Promise<{ boxes: RedactBox[]; counts: { faces: number; qr: number; text: number } }> {
  const [faceRes, qrRes, ocrRes] = await Promise.all([
    detectFacesUniversal(blob, style, emoji).catch(() => ({ boxes: [] as RedactBox[], engine: "mediapipe" as const })),
    detectQrCodesUniversal(blob, style, emoji).catch(() => [] as RedactBox[]),
    detectSensitiveTextOcr(blob, style, emoji, strength).catch(() => [] as RedactBox[]),
  ]);

  const boxes: RedactBox[] = [
    ...faceRes.boxes.map((b, i) => ({ ...b, strength, label: b.label || `Wajah ${i + 1}` })),
    ...qrRes.map((b, i) => ({ ...b, strength, label: b.label || `QR ${i + 1}` })),
    ...ocrRes.map((b, i) => ({ ...b, strength, label: b.label || `Teks ${i + 1}` })),
  ];

  return {
    boxes,
    counts: {
      faces: faceRes.boxes.length,
      qr: qrRes.length,
      text: ocrRes.length,
    },
  };
}

/** 7. Local Image-to-Text OCR: extracts clean readable text from a photo/scan 100% in-browser. */
export async function extractPlainTextOcr(blob: Blob): Promise<string> {
  const lines = await extractOcrLayout(blob);
  return lines
    .map(l => l.text.trim())
    .filter(Boolean)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface BodyZoneMaskInput {
  /** Foreground person probability mask (0..1), row-major length = maskW * maskH */
  mask: Float32Array;
  maskW: number;
  maskH: number;
  /** Optional detected faces in normalized [0..1] coordinates */
  faces?: Array<{ x: number; y: number; w: number; h: number }>;
}

export interface EstimatedBodyZone {
  kind: "chest-left" | "chest-right" | "chest" | "genital";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Pure geometric estimator for sensitive body zones (chest/nipples & genital/pelvic)
 * from a person foreground mask and optional face boxes. 100% local & deterministic.
 */
export function estimateSensitiveBodyZones(input: BodyZoneMaskInput): EstimatedBodyZone[] {
  const { mask, maskW, maskH, faces = [] } = input;
  if (maskW < 8 || maskH < 8 || mask.length < maskW * maskH) return [];

  const thresh = 0.45;
  let minX = maskW;
  let maxX = -1;
  let minY = maskH;
  let maxY = -1;
  let fgCount = 0;

  for (let y = 0; y < maskH; y++) {
    const rowOff = y * maskW;
    for (let x = 0; x < maskW; x++) {
      if (mask[rowOff + x] >= thresh) {
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  /* Require at least 1.5% person coverage */
  if (fgCount < maskW * maskH * 0.015 || maxX <= minX || maxY <= minY) return [];

  const pTop = minY / maskH;
  const pBottom = (maxY + 1) / maskH;
  const personH = pBottom - pTop;

  const rowSpanAt = (yNorm: number, hintCx?: number) => {
    const y0 = Math.max(0, Math.floor((yNorm - 0.025) * maskH));
    const y1 = Math.min(maskH - 1, Math.ceil((yNorm + 0.025) * maskH));
    let leftSum = 0;
    let rightSum = 0;
    let rowsHit = 0;
    let totalCells = 0;
    let fgCells = 0;

    for (let y = y0; y <= y1; y++) {
      const rowOff = y * maskW;
      let bestL = -1;
      let bestR = -1;
      let bestScore = -1;
      let x = 0;
      while (x < maskW) {
        totalCells++;
        if (mask[rowOff + x] >= thresh) {
          const segL = x;
          while (x < maskW && mask[rowOff + x] >= thresh) {
            fgCells++;
            totalCells++;
            x++;
          }
          const segR = x - 1;
          const segW = segR - segL + 1;
          const segCx = (segL + segR) / (2 * maskW);
          const distPenalty = hintCx !== undefined ? Math.max(0.25, 1 - Math.abs(segCx - hintCx) * 1.4) : 1;
          const score = segW * distPenalty;
          if (score > bestScore) {
            bestScore = score;
            bestL = segL;
            bestR = segR;
          }
        } else {
          x++;
        }
      }
      if (bestL >= 0 && bestR > bestL) {
        leftSum += bestL / maskW;
        rightSum += (bestR + 1) / maskW;
        rowsHit++;
      }
    }

    if (rowsHit === 0) return { left: 0, right: 0, center: hintCx ?? 0.5, width: 0, coverage: 0 };
    const left = leftSum / rowsHit;
    const right = rightSum / rowsHit;
    return {
      left,
      right,
      center: (left + right) / 2,
      width: Math.max(0, right - left),
      coverage: totalCells > 0 ? fgCells / totalCells : 0,
    };
  };

  const out: EstimatedBodyZone[] = [];
  const pushZone = (kind: EstimatedBodyZone["kind"], label: string, cx: number, cy: number, w: number, h: number) => {
    const norm = clampBox({ x: cx - w / 2, y: cy - h / 2, w, h });
    if (norm) out.push({ kind, label, ...norm });
  };

  if (faces.length > 0) {
    /* Face-anchored anatomical estimation (up to 3 people) */
    const sortedFaces = [...faces].sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 3);
    for (const face of sortedFaces) {
      const headH = Math.max(0.04, face.h);
      const headW = Math.max(0.04, face.w);
      const faceBot = face.y + face.h;
      const faceCx = face.x + face.w / 2;

      /* Chest / nipple zone (~0.98 head heights below chin) */
      const chestY = faceBot + headH * 0.98;
      if (chestY > 0.04 && chestY < 0.95 && pBottom >= faceBot + headH * 0.65) {
        const span = rowSpanAt(chestY, faceCx);
        if (span.width >= 0.06) {
          const torsoW = Math.min(span.width * 0.92, Math.max(headW * 2.1, span.width * 0.78));
          const cx = span.center * 0.65 + faceCx * 0.35;
          if (torsoW >= 0.14) {
            const boxW = Math.max(0.075, torsoW * 0.31);
            const boxH = Math.max(0.065, headH * 0.56);
            pushZone("chest-left", "Dada kiri", cx - torsoW * 0.23, chestY, boxW, boxH);
            pushZone("chest-right", "Dada kanan", cx + torsoW * 0.23, chestY, boxW, boxH);
          } else {
            pushZone("chest", "Area dada", cx, chestY, Math.max(0.09, torsoW * 0.85), Math.max(0.065, headH * 0.58));
          }
        }
      }

      /* Genital / pelvic zone (~3.05 head heights below chin) */
      const pelvicY = faceBot + headH * 3.05;
      if (pelvicY > 0.12 && pelvicY < 0.96 && pBottom >= faceBot + headH * 2.6) {
        const hipSpan = rowSpanAt(pelvicY, faceCx);
        if (hipSpan.width >= 0.06) {
          const hipW = Math.min(hipSpan.width * 0.9, Math.max(headW * 2.0, hipSpan.width * 0.78));
          const cx = hipSpan.center * 0.75 + faceCx * 0.25;
          pushZone(
            "genital",
            "Area intim",
            cx,
            pelvicY,
            Math.max(0.09, hipW * 0.5),
            Math.max(0.09, headH * 0.88),
          );
        }
      }
    }
  } else if (personH >= 0.25) {
    /* Headless / torso-cropped silhouette estimation */
    const chestY = pTop + personH * 0.27;
    const chestSpan = rowSpanAt(chestY);
    if (chestSpan.width >= 0.12) {
      const torsoW = chestSpan.width * 0.84;
      const boxW = Math.max(0.08, torsoW * 0.3);
      const boxH = Math.max(0.07, personH * 0.14);
      pushZone("chest-left", "Dada kiri", chestSpan.center - torsoW * 0.23, chestY, boxW, boxH);
      pushZone("chest-right", "Dada kanan", chestSpan.center + torsoW * 0.23, chestY, boxW, boxH);
    }

    if (personH >= 0.45) {
      const pelvicY = pTop + personH * 0.68;
      const hipSpan = rowSpanAt(pelvicY);
      if (hipSpan.width >= 0.1) {
        pushZone(
          "genital",
          "Area intim",
          hipSpan.center,
          pelvicY,
          Math.max(0.1, hipSpan.width * 0.46),
          Math.max(0.1, personH * 0.2),
        );
      }
    }
  }

  return out;
}

export interface PoseLandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

function isInFrame(p: PoseLandmarkPoint | undefined, margin = 0.03): p is PoseLandmarkPoint {
  return !!p && p.x >= -margin && p.x <= 1 + margin && p.y >= -margin && p.y <= 1 + margin;
}

function isVisible(p: PoseLandmarkPoint | undefined, minVis = 0.3): p is PoseLandmarkPoint {
  if (!p) return false;
  return p.visibility === undefined ? true : p.visibility >= minVis;
}

/**
 * Pure skeletal geometry estimator using MediaPipe PoseLandmarker 33 landmarks:
 * 11=left_shoulder, 12=right_shoulder, 23=left_hip, 24=right_hip, 25=left_knee, 26=right_knee.
 * Uses bilinear interpolation inside the torso quad (RS, LS, LH, RH) + hip-to-knee vector,
 * so it stays accurate for wide-angle selfies, reclining, sitting, and foreshortened poses.
 */
export function estimateBodyZonesFromPose(poses: PoseLandmarkPoint[][]): EstimatedBodyZone[] {
  const out: EstimatedBodyZone[] = [];
  const pushZone = (kind: EstimatedBodyZone["kind"], label: string, cx: number, cy: number, w: number, h: number) => {
    if (cx < 0.01 || cx > 0.99 || cy < 0.01 || cy > 0.99) return;
    const norm = clampBox({ x: cx - w / 2, y: cy - h / 2, w, h });
    if (norm) out.push({ kind, label, ...norm });
  };

  for (const lm of poses.slice(0, 3)) {
    if (!lm || lm.length < 25) continue;
    const ls = lm[11];
    const rs = lm[12];
    const lh = lm[23];
    const rh = lm[24];
    const lk = lm[25];
    const rk = lm[26];

    const hasShoulders = isVisible(ls, 0.3) && isVisible(rs, 0.3) && (isInFrame(ls, 0.08) || isInFrame(rs, 0.08));
    const hasHips = isVisible(lh, 0.25) && isVisible(rh, 0.25);

    const sx = hasShoulders ? (ls.x + rs.x) / 2 : 0.5;
    const sy = hasShoulders ? (ls.y + rs.y) / 2 : 0.3;
    const hx = hasHips ? (lh.x + rh.x) / 2 : sx;
    const hy = hasHips ? (lh.y + rh.y) / 2 : sy + 0.3;

    const shoulderW = hasShoulders ? Math.hypot(ls.x - rs.x, ls.y - rs.y) : 0;
    const hipW = hasHips ? Math.hypot(lh.x - rh.x, lh.y - rh.y) : shoulderW * 0.82;
    const torsoDx = hx - sx;
    const torsoDy = hy - sy;
    const torsoH = hasShoulders && hasHips ? Math.hypot(torsoDx, torsoDy) : Math.max(0.18, shoulderW * 1.45);

    /* 1. Chest / Nipple zones via bilinear interpolation inside torso quad (RS, LS, LH, RH) */
    if (hasShoulders && torsoH >= 0.05) {
      const lerp2 = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      });

      /* If hips aren't visible, project downward perpendicular to shoulder line */
      const perpX = shoulderW > 0.01 ? -(ls.y - rs.y) / shoulderW : 0;
      const perpY = shoulderW > 0.01 ? (ls.x - rs.x) / shoulderW : 1;
      const downSign = perpY >= 0 ? 1 : -1;
      const estLh = hasHips ? lh : { x: ls.x + perpX * downSign * torsoH, y: ls.y + perpY * downSign * torsoH };
      const estRh = hasHips ? rh : { x: rs.x + perpX * downSign * torsoH, y: rs.y + perpY * downSign * torsoH };

      /* Nipple line anatomically sits at ~29% from shoulder line toward hip line */
      const beta = 0.29;
      const leftNipple = lerp2(lerp2(rs, ls, 0.74), lerp2(estRh, estLh, 0.74), beta);
      const rightNipple = lerp2(lerp2(rs, ls, 0.26), lerp2(estRh, estLh, 0.26), beta);
      const centerChest = lerp2(lerp2(rs, ls, 0.5), lerp2(estRh, estLh, 0.5), beta);

      const boxW = Math.min(0.24, Math.max(0.06, shoulderW * 0.36));
      const boxH = Math.min(0.2, Math.max(0.055, torsoH * 0.24));

      if (shoulderW >= 0.095) {
        pushZone("chest-left", "Dada kiri", leftNipple.x, leftNipple.y, boxW, boxH);
        pushZone("chest-right", "Dada kanan", rightNipple.x, rightNipple.y, boxW, boxH);
      } else {
        /* Side-profile or distant person: single clean chest box */
        pushZone("chest", "Area dada", centerChest.x, centerChest.y, Math.max(0.08, shoulderW * 1.15), boxH);
      }
    }

    /* 2. Genital / Pelvic zone anchored at hip midpoint (23, 24) + thigh/torso direction */
    if (hasHips && (isInFrame(lh, 0.04) || isInFrame(rh, 0.04))) {
      const hasKnees =
        isVisible(lk, 0.3) &&
        isVisible(rk, 0.3) &&
        (isInFrame(lk, 0.25) || isInFrame(rk, 0.25));

      let gx = hx;
      let gy = hy;

      if (hasKnees) {
        const kx = (lk.x + rk.x) / 2;
        const ky = (lk.y + rk.y) / 2;
        const thighDx = kx - hx;
        const thighDy = ky - hy;
        const thighLen = Math.hypot(thighDx, thighDy);
        if (thighLen >= 0.04) {
          /* Sitting, standing, or legs raised: genital sits ~17% along hip-to-knee vector */
          gx = hx + thighDx * 0.17;
          gy = hy + thighDy * 0.17;
        } else if (torsoH >= 0.05) {
          gx = hx + torsoDx * 0.14;
          gy = hy + torsoDy * 0.14;
        }
      } else if (torsoH >= 0.05) {
        /* Knees off-frame: extend ~15% past hip midpoint along spine direction */
        gx = hx + torsoDx * 0.15;
        gy = hy + torsoDy * 0.15;
      }

      /* Only emit if genital center is actually visible inside the frame */
      if (gx >= 0.02 && gx <= 0.98 && gy >= 0.02 && gy <= 0.98) {
        const baseW = Math.max(hipW, shoulderW * 0.72, 0.11);
        const boxW = Math.min(0.28, Math.max(0.085, baseW * 0.66));
        const boxH = Math.min(0.26, Math.max(0.085, Math.max(torsoH * 0.28, baseW * 0.68)));
        pushZone("genital", "Area intim", gx, gy, boxW, boxH);
      }
    }
  }

  return out;
}

/**
 * 8. 100% Browser-Local Auto-Blur for Sensitive Body Areas (chest/nipples & genital/pelvic zones).
 * Primary: self-hosted MediaPipe PoseLandmarker (33 body joints — accurate for selfies, reclining, sitting, foreshortening).
 * Fallback: self-hosted MediaPipe SelfieSegmenter + FaceDetector for extreme cropped torsos.
 */
export async function detectSensitiveBodyUniversal(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
  strength = 0.85,
): Promise<{ boxes: RedactBox[]; chestCount: number; genitalCount: number }> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks("/assets/ml/mediapipe");

  const bmp = await createImageBitmap(blob);
  try {
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return { boxes: [], chestCount: 0, genitalCount: 0 };
    ctx.drawImage(bmp, 0, 0);

    let zones: EstimatedBodyZone[] = [];

    /* Primary: MediaPipe PoseLandmarker (33 skeletal joints) */
    let poseLandmarker: Awaited<ReturnType<typeof vision.PoseLandmarker.createFromOptions>> | null = null;
    try {
      poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/assets/ml/pose_landmarker_lite.task",
        },
        runningMode: "IMAGE",
        numPoses: 3,
        minPoseDetectionConfidence: 0.35,
        minPosePresenceConfidence: 0.35,
      });
      const poseRes = poseLandmarker.detect(cv);
      if (poseRes.landmarks && poseRes.landmarks.length > 0) {
        zones = estimateBodyZonesFromPose(poseRes.landmarks);
      }
    } catch {
      /* fallback to silhouette estimator below */
    } finally {
      poseLandmarker?.close();
    }

    /* Fallback: SelfieSegmenter + FaceDetector for extreme headless/close-up crops */
    if (zones.length === 0) {
      const [segmenter, faceRes] = await Promise.all([
        vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: "/assets/ml/selfie_segmenter.tflite",
          },
          runningMode: "IMAGE",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        }),
        detectFacesUniversal(blob, style, emoji).catch(() => ({ boxes: [] as RedactBox[], engine: "mediapipe" as const })),
      ]);
      try {
        const segResult = segmenter.segment(cv);
        const mask = segResult.confidenceMasks?.[0];
        if (mask) {
          const probs = new Float32Array(mask.getAsFloat32Array());
          zones = estimateSensitiveBodyZones({
            mask: probs,
            maskW: mask.width,
            maskH: mask.height,
            faces: faceRes.boxes.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
          });
        }
        segResult.close();
      } finally {
        segmenter.close();
      }
    }

    const ts = Date.now();
    const boxes: RedactBox[] = zones.map((z, i) => ({
      id: `body-${z.kind}-${ts}-${i}`,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
      style,
      emoji,
      strength,
      label: z.label,
    }));

    return {
      boxes,
      chestCount: zones.filter(z => z.kind.startsWith("chest")).length,
      genitalCount: zones.filter(z => z.kind === "genital").length,
    };
  } finally {
    bmp.close();
  }
}
