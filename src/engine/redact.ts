/* Sirna v2 — 100% browser-local visual redaction (0 KB dependencies).
   Supports Blur, Pixelate, and Solid Obsidian blackout, plus progressive native FaceDetector API. */

export type RedactStyle = "blur" | "pixelate" | "solid" | "emoji";

export const REDACT_EMOJIS = ["🙈", "😎", "⭐", "🔒"] as const;

/** Normalized bounding box in [0..1] relative to image width & height. */
export interface RedactBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  style: RedactStyle;
  emoji?: string;
}

export function clampBox(box: Omit<RedactBox, "id" | "style" | "emoji">): { x: number; y: number; w: number; h: number } | null {
  const x1 = Math.max(0, Math.min(1, Math.min(box.x, box.x + box.w)));
  const y1 = Math.max(0, Math.min(1, Math.min(box.y, box.y + box.h)));
  const x2 = Math.max(0, Math.min(1, Math.max(box.x, box.x + box.w)));
  const y2 = Math.max(0, Math.min(1, Math.max(box.y, box.y + box.h)));
  const w = x2 - x1;
  const h = y2 - y1;
  if (w < 0.008 || h < 0.008) return null;
  return { x: x1, y: y1, w, h };
}

/** Paint a single redaction region onto a 2D canvas context directly from source canvas/image. */
export function paintRedactionRegion(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  box: RedactBox,
): void {
  const rx = Math.round(box.x * dstWidth);
  const ry = Math.round(box.y * dstHeight);
  const rw = Math.max(1, Math.round(box.w * dstWidth));
  const rh = Math.max(1, Math.round(box.h * dstHeight));

  const sx = Math.round(box.x * srcWidth);
  const sy = Math.round(box.y * srcHeight);
  const sw = Math.max(1, Math.round(box.w * srcWidth));
  const sh = Math.max(1, Math.round(box.h * srcHeight));

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (box.style === "solid") {
    ctx.fillStyle = "#0E0E0D";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  if (box.style === "pixelate") {
    const block = Math.max(8, Math.round(Math.min(dstWidth, dstHeight) * 0.022));
    const tinyW = Math.max(2, Math.round(rw / block));
    const tinyH = Math.max(2, Math.round(rh / block));
    const tmp = document.createElement("canvas");
    tmp.width = tinyW;
    tmp.height = tinyH;
    const tctx = tmp.getContext("2d");
    if (tctx) {
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(source, sx, sy, sw, sh, 0, 0, tinyW, tinyH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, tinyW, tinyH, rx, ry, rw, rh);
    }
    ctx.restore();
    return;
  }

  /* Blur (also used as irreversible privacy backdrop behind Emoji redaction) */
  const radius = Math.max(10, Math.round(Math.min(dstWidth, dstHeight) * 0.028));
  const pad = Math.min(radius * 2, 48);
  const smallScale = Math.max(0.06, Math.min(0.14, 16 / Math.max(rw, rh)));
  const bw = Math.max(4, Math.round(rw * smallScale));
  const bh = Math.max(4, Math.round(rh * smallScale));
  const tmp = document.createElement("canvas");
  tmp.width = bw;
  tmp.height = bh;
  const tctx = tmp.getContext("2d");
  if (tctx) {
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(source, sx, sy, sw, sh, 0, 0, bw, bh);
    if ("filter" in ctx) {
      ctx.filter = `blur(${Math.round(radius * 0.65)}px)`;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tmp, 0, 0, bw, bh, rx - pad / 2, ry - pad / 2, rw + pad, rh + pad);
    ctx.filter = "none";
  }

  if (box.style === "emoji") {
    const glyph = box.emoji || "🙈";
    const fontSize = Math.max(18, Math.round(Math.min(rw, rh) * 0.72));
    ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, rx + rw / 2, ry + rh / 2 + fontSize * 0.05);
  }
  ctx.restore();
}

/** Permanently bake redaction boxes into a fresh metadata-free image Blob. */
export async function applyRedactionsToBlob(
  blob: Blob,
  boxes: RedactBox[],
  targetMime = "image/jpeg",
  quality = 92,
): Promise<{ blob: Blob; mime: string }> {
  const bmp = await createImageBitmap(blob);
  const cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  const ctx = cv.getContext("2d");
  if (!ctx) {
    bmp.close();
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.drawImage(bmp, 0, 0);
  for (const box of boxes) {
    paintRedactionRegion(ctx, bmp, bmp.width, bmp.height, cv.width, cv.height, box);
  }
  bmp.close();

  const outMime =
    targetMime === "image/png" || targetMime === "image/webp" || targetMime === "image/jpeg"
      ? targetMime
      : "image/jpeg";

  const out = await new Promise<Blob>((resolve, reject) => {
    cv.toBlob(
      b => (b ? resolve(b) : reject(new Error("Gagal merender gambar bersensor."))),
      outMime,
      outMime === "image/png" ? undefined : quality / 100,
    );
  });
  return { blob: out, mime: outMime };
}

interface NativeFaceDetector {
  detect(image: ImageBitmap): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

export function hasNativeFaceDetector(): boolean {
  return typeof window !== "undefined" && "FaceDetector" in window;
}

/** Progressive 0-KB face detection using browser native Shape Detection API when supported. */
export async function detectFacesNative(blob: Blob, style: RedactStyle): Promise<RedactBox[]> {
  if (!hasNativeFaceDetector()) return [];
  const Ctor = (window as unknown as { FaceDetector: new (opts?: { fastMode?: boolean }) => NativeFaceDetector })
    .FaceDetector;
  const bmp = await createImageBitmap(blob);
  try {
    const detector = new Ctor({ fastMode: true });
    const faces = await detector.detect(bmp);
    const out: RedactBox[] = [];
    for (let i = 0; i < faces.length; i++) {
      const r = faces[i].boundingBox;
      const padX = r.width * 0.12;
      const padY = r.height * 0.16;
      const norm = clampBox({
        x: (r.x - padX) / bmp.width,
        y: (r.y - padY) / bmp.height,
        w: (r.width + padX * 2) / bmp.width,
        h: (r.height + padY * 2) / bmp.height,
      });
      if (norm) {
        out.push({ id: `face-${Date.now()}-${i}`, ...norm, style });
      }
    }
    return out;
  } finally {
    bmp.close();
  }
}
