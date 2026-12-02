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
        out.push({ id: `mp-face-${Date.now()}-${i}`, ...norm, style, emoji });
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
    return norm ? [{ id: `qr-${Date.now()}-0`, ...norm, style, emoji }] : [];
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

interface OcrLineNorm {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

async function extractOcrLines(blob: Blob): Promise<OcrLineNorm[]> {
  const Tesseract = await import("tesseract.js");
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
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
    const lines: OcrLineNorm[] = [];
    for (const block of res.data.blocks ?? []) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const text = (line.text || "").trim();
          const bb = line.bbox;
          if (!text || !bb) continue;
          lines.push({
            text,
            x0: bb.x0 / sw,
            y0: bb.y0 / sh,
            x1: bb.x1 / sw,
            y1: bb.y1 / sh,
          });
        }
      }
    }
    return lines;
  } finally {
    await worker.terminate();
  }
}

/**
 * 5. Smart Document Template Alignment (e-KTP Indo, Kartu Bank, Resi Paket).
 * Runs local OCR/QR anchor detection on the (already cropped & straightened) card so boxes land
 * directly on the real text fields instead of blind percentages, with calibrated fallback.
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
        detectSensitiveTextOcr(blob, style, emoji).catch(() => [] as RedactBox[]),
      ]);
      const combined: RedactBox[] = [
        ...qrBoxes.map((b, i) => ({ ...b, strength, label: i === 0 ? "QR / Barcode" : `QR ${i + 1}` })),
        ...ocrBoxes.map((b, i) => ({ ...b, strength, label: i === 0 ? "HP / Info" : `Teks ${i + 1}` })),
      ];
      if (combined.length > 0) return { boxes: combined, anchored: true };
      return { boxes: fallback, anchored: false };
    }

    if (template === "chat") {
      /* Mask top contact header bar + any phone/email/NIK found inside chat bubbles */
      const ocrBoxes = await detectSensitiveTextOcr(blob, style, emoji).catch(() => [] as RedactBox[]);
      const headerBox = fallback[0];
      const combined: RedactBox[] = [
        headerBox,
        ...ocrBoxes
          .filter(b => b.y > 0.11)
          .map((b, i) => ({ ...b, strength, label: `Info ${i + 1}` })),
      ];
      return { boxes: combined, anchored: ocrBoxes.length > 0 };
    }

    const lines = await extractOcrLines(blob);
    if (lines.length === 0) return { boxes: fallback, anchored: false };

    if (template === "transfer") {
      const tfBoxes: RedactBox[] = [];
      for (const ln of lines) {
        const digits = ln.text.replace(/[\s.-]/g, "");
        const isNominal = /\b(?:rp\.?\s*[\d.,]{3,}|saldo|nominal|total\s+bayar)\b/i.test(ln.text);
        const isRefOrRek =
          /\b(?:no\.?\s*ref|referensi|rekening|tujuan|pengirim|virtual|transaksi)\b/i.test(ln.text) ||
          /\d{10,20}/.test(digits);
        if (isNominal || isRefOrRek) {
          const norm = clampBox({
            x: Math.max(0.02, ln.x0 - 0.015),
            y: Math.max(0, ln.y0 - 0.008),
            w: Math.min(0.96, ln.x1 - ln.x0 + 0.03),
            h: Math.max(0.032, ln.y1 - ln.y0 + 0.016),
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
        const digits = ln.text.replace(/[\s.-]/g, "");
        if (/\d{12,19}/.test(digits)) {
          const norm = clampBox({ x: ln.x0 - 0.02, y: ln.y0 - 0.015, w: ln.x1 - ln.x0 + 0.04, h: ln.y1 - ln.y0 + 0.03 });
          if (norm) cardBoxes.push({ id: `tpl-card-num-${ts}-${cardBoxes.length}`, ...norm, style, emoji, strength, label: "Nomor Kartu" });
        } else if (/\b\d{2}\s*\/\s*\d{2,4}\b/.test(ln.text)) {
          const norm = clampBox({ x: ln.x0 - 0.02, y: ln.y0 - 0.015, w: ln.x1 - ln.x0 + 0.04, h: ln.y1 - ln.y0 + 0.03 });
          if (norm) cardBoxes.push({ id: `tpl-card-exp-${ts}-${cardBoxes.length}`, ...norm, style, emoji, strength, label: "Masa Berlaku" });
        }
      }
      if (cardBoxes.length > 0) return { boxes: cardBoxes, anchored: true };
      return { boxes: fallback, anchored: false };
    }

    /* e-KTP Indo: align NIK, Nama & TTL, Alamat, and Tanda Tangan directly to OCR anchor rows */
    const nikLine = lines.find(
      l => /\bnik\b/i.test(l.text) || /\d{12,16}/.test(l.text.replace(/[\s.-]/g, "")),
    );
    const namaLine = lines.find(l => /\bnama\b/i.test(l.text) && l.y0 > 0.18 && l.y0 < 0.42);
    const ttlLine = lines.find(
      l => /tempat|lahir|\d{2}[-/]\d{2}[-/]\d{4}/i.test(l.text) && l.y0 > 0.22 && l.y0 < 0.48,
    );
    const addrLines = lines.filter(
      l => /alamat|rt\s*\/?\s*rw|kel\s*\/?\s*desa|kecamatan/i.test(l.text) && l.y0 > 0.34 && l.y0 < 0.72,
    );

    const anyAnchor = Boolean(nikLine || namaLine || ttlLine || addrLines.length > 0);
    if (!anyAnchor) return { boxes: fallback, anchored: false };

    /* Compute vertical anchor drift if NIK was found, so any missing fallback stays aligned */
    const dy = nikLine ? Math.max(-0.08, Math.min(0.08, nikLine.y0 - 0.185)) : 0;
    const valX = 0.21;
    const valW = 0.49;
    const out: RedactBox[] = [];

    if (nikLine) {
      const norm = clampBox({
        x: valX,
        y: nikLine.y0 - 0.012,
        w: valW,
        h: Math.max(0.075, nikLine.y1 - nikLine.y0 + 0.024),
      });
      if (norm) out.push({ id: `tpl-ktp-nik-${ts}`, ...norm, style, emoji, strength, label: "NIK" });
    } else {
      out.push({ ...fallback[0], y: Math.max(0.05, fallback[0].y + dy) });
    }

    if (namaLine || ttlLine) {
      const topY = namaLine ? namaLine.y0 - 0.01 : (ttlLine!.y0 - 0.065);
      const botY = ttlLine ? ttlLine.y1 + 0.012 : (namaLine!.y1 + 0.065);
      const norm = clampBox({ x: valX, y: topY, w: valW, h: Math.max(0.10, botY - topY) });
      if (norm) out.push({ id: `tpl-ktp-nama-${ts}`, ...norm, style, emoji, strength, label: "Nama & TTL" });
    } else {
      out.push({ ...fallback[1], y: Math.max(0.12, fallback[1].y + dy) });
    }

    if (addrLines.length > 0) {
      const topY = Math.min(...addrLines.map(l => l.y0)) - 0.01;
      const botY = Math.max(...addrLines.map(l => l.y1)) + 0.015;
      const norm = clampBox({ x: valX, y: topY, w: valW, h: Math.max(0.14, botY - topY) });
      if (norm) out.push({ id: `tpl-ktp-addr-${ts}`, ...norm, style, emoji, strength, label: "Alamat" });
    } else {
      out.push({ ...fallback[2], y: Math.max(0.25, fallback[2].y + dy) });
    }

    /* Tanda Tangan region (bottom-right below photo) */
    out.push({ ...fallback[3], y: Math.max(0.55, Math.min(0.78, fallback[3].y + dy)) });
    return { boxes: out, anchored: true };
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
    detectSensitiveTextOcr(blob, style, emoji).catch(() => [] as RedactBox[]),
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
  const lines = await extractOcrLines(blob);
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
