/* Sirna v2 — 100% browser-local, self-hosted auto-detection engines (all lazy-loaded).
   Zero external CDNs, zero uploads:
   1. Universal Face Detection (native FaceDetector -> lazy MediaPipe BlazeFace ~225 KB)
   2. Background Privacy Blur (lazy MediaPipe SelfieSegmenter ~244 KB)
   3. QR / Barcode Detection (native BarcodeDetector -> lazy jsQR ~45 KB)
   4. Sensitive Text / PII OCR (lazy Tesseract.js self-hosted ~1.9 MB eng fast) */

import { clampBox, detectFacesNative, hasNativeFaceDetector, type RedactBox, type RedactStyle } from "./redact";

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
        out.push({ id: `mp-face-${Date.now()}-${i}`, ...norm, style, emoji });
      }
    }
    return { boxes: out, engine: "mediapipe" };
  } finally {
    bmp.close();
    detector.close();
  }
}

/** 2. One-Click Background Privacy Blur using lazy self-hosted MediaPipe SelfieSegmenter (~244 KB). */
export async function blurBackgroundAuto(
  blob: Blob,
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

    /* Build alpha mask canvas for foreground subject */
    const maskCv = document.createElement("canvas");
    maskCv.width = mw;
    maskCv.height = mh;
    const mctx = maskCv.getContext("2d");
    if (!mctx) throw new Error("Canvas tidak tersedia.");
    const maskImg = mctx.createImageData(mw, mh);
    for (let i = 0; i < probs.length; i++) {
      /* Smooth ramp around 0.45..0.65 for clean halo-free edge */
      const p = probs[i];
      const a = p <= 0.35 ? 0 : p >= 0.65 ? 255 : Math.round(((p - 0.35) / 0.3) * 255);
      maskImg.data[i * 4 + 3] = a;
    }
    mctx.putImageData(maskImg, 0, 0);
    segResult.close();

    /* Foreground cutout */
    const fgCv = document.createElement("canvas");
    fgCv.width = w;
    fgCv.height = h;
    const fgCtx = fgCv.getContext("2d");
    if (!fgCtx) throw new Error("Canvas tidak tersedia.");
    fgCtx.drawImage(bmp, 0, 0);
    fgCtx.globalCompositeOperation = "destination-in";
    fgCtx.drawImage(maskCv, 0, 0, w, h);

    /* Strongly blurred background */
    const outCv = document.createElement("canvas");
    outCv.width = w;
    outCv.height = h;
    const outCtx = outCv.getContext("2d");
    if (!outCtx) throw new Error("Canvas tidak tersedia.");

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

    /* Composite sharp subject over blurred background */
    outCtx.drawImage(fgCv, 0, 0);

    const outMime =
      targetMime === "image/png" || targetMime === "image/webp" || targetMime === "image/jpeg"
        ? targetMime
        : "image/jpeg";
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      outCv.toBlob(
        b => (b ? resolve(b) : reject(new Error("Gagal merender blur latar belakang."))),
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
    return norm ? [{ id: `qr-${Date.now()}-0`, ...norm, style, emoji }] : [];
  } finally {
    bmp.close();
  }
}

/** 4. Auto-Sensor Sensitive Text (NIK, Phone, Email, Card, Plate) via self-hosted lazy Tesseract.js OCR. */
export async function detectSensitiveTextOcr(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
): Promise<RedactBox[]> {
  const Tesseract = await import("tesseract.js");
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const sw = Math.max(1, Math.round(bmp.width * scale));
  const sh = Math.max(1, Math.round(bmp.height * scale));

  const cv = document.createElement("canvas");
  cv.width = sw;
  cv.height = sh;
  const ctx = cv.getContext("2d");
  if (!ctx) {
    bmp.close();
    return [];
  }
  ctx.drawImage(bmp, 0, 0, sw, sh);
  bmp.close();

  const worker = await Tesseract.createWorker("eng", 1, {
    workerPath: "/assets/ml/tesseract/worker.min.js",
    corePath: "/assets/ml/tesseract",
    langPath: "/assets/ml",
    cacheMethod: "readOnly",
  });

  try {
    const res = await worker.recognize(cv, {}, { blocks: true });
    const out: RedactBox[] = [];
    const blocks = res.data.blocks ?? [];
    for (const block of blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const lineMatched = isSensitiveOcrLine(line.text || "");
          let matchedWords = 0;
          for (const word of line.words ?? []) {
            if (isSensitiveOcrToken(word.text || "")) {
              matchedWords++;
              const bb = word.bbox;
              const norm = clampBox({
                x: (bb.x0 - 4) / sw,
                y: (bb.y0 - 3) / sh,
                w: (bb.x1 - bb.x0 + 8) / sw,
                h: (bb.y1 - bb.y0 + 6) / sh,
              });
              if (norm) out.push({ id: `ocr-w-${Date.now()}-${out.length}`, ...norm, style, emoji });
            }
          }
          if (lineMatched && matchedWords === 0 && line.bbox) {
            const bb = line.bbox;
            const norm = clampBox({
              x: (bb.x0 - 4) / sw,
              y: (bb.y0 - 3) / sh,
              w: (bb.x1 - bb.x0 + 8) / sw,
              h: (bb.y1 - bb.y0 + 6) / sh,
            });
            if (norm) out.push({ id: `ocr-l-${Date.now()}-${out.length}`, ...norm, style, emoji });
          }
        }
      }
    }
    return out;
  } finally {
    await worker.terminate();
  }
}
