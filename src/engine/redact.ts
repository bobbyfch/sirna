/* Sirna v2 — 100% browser-local visual redaction (0 KB dependencies).
   Supports Blur, Pixelate, Solid Obsidian, and Emoji redaction with tunable strength,
   Indonesian document templates (e-KTP, Bank Card, Resi), diagonal verification watermark,
   and progressive native FaceDetector API. */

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
  /** Redaction intensity in [0.25..1], default 0.75 (affects blur radius & pixel block size). */
  strength?: number;
  label?: string;
}

export type RedactTemplateId = "ktp" | "card" | "resi" | "transfer" | "chat";

/** Physical documents benefit from auto-crop & auto-straighten; phone screenshots should keep full frame. */
export function isPhysicalDocumentTemplate(template: RedactTemplateId): boolean {
  return template === "ktp" || template === "card" || template === "resi";
}

export function buildRedactTemplate(
  template: RedactTemplateId,
  style: RedactStyle,
  emoji?: string,
  strength = 0.75,
): RedactBox[] {
  const ts = Date.now();
  if (template === "ktp") {
    /* Calibrated Indonesian e-KTP layout (85.6x54mm): value column strictly right of labels/colon, left of photo */
    return [
      { id: `tpl-ktp-nik-${ts}`, x: 0.25, y: 0.17, w: 0.42, h: 0.068, style, emoji, strength, label: "NIK" },
      { id: `tpl-ktp-nama-${ts}`, x: 0.28, y: 0.255, w: 0.37, h: 0.108, style, emoji, strength, label: "Nama & TTL" },
      { id: `tpl-ktp-addr-${ts}`, x: 0.28, y: 0.425, w: 0.37, h: 0.175, style, emoji, strength, label: "Alamat" },
      { id: `tpl-ktp-sig-${ts}`, x: 0.69, y: 0.74, w: 0.25, h: 0.16, style, emoji, strength, label: "Tanda Tangan" },
    ];
  }
  if (template === "card") {
    /* Standard payment/bank card: 16-digit number + expiry/name */
    return [
      { id: `tpl-card-num-${ts}`, x: 0.08, y: 0.50, w: 0.84, h: 0.14, style, emoji, strength, label: "Nomor Kartu" },
      { id: `tpl-card-exp-${ts}`, x: 0.36, y: 0.67, w: 0.34, h: 0.11, style, emoji, strength, label: "Masa Berlaku" },
    ];
  }
  if (template === "transfer") {
    /* Indonesian mobile banking / e-wallet transfer receipt: No. Ref, Rekening, Saldo */
    return [
      { id: `tpl-tf-ref-${ts}`, x: 0.38, y: 0.24, w: 0.54, h: 0.08, style, emoji, strength, label: "No. Referensi" },
      { id: `tpl-tf-rek-${ts}`, x: 0.34, y: 0.42, w: 0.58, h: 0.12, style, emoji, strength, label: "Rekening / Nama" },
      { id: `tpl-tf-nom-${ts}`, x: 0.34, y: 0.62, w: 0.58, h: 0.10, style, emoji, strength, label: "Nominal / Saldo" },
    ];
  }
  if (template === "chat") {
    /* WhatsApp / DM screenshot: top contact avatar + name + status bar */
    return [
      { id: `tpl-chat-hdr-${ts}`, x: 0.09, y: 0.015, w: 0.66, h: 0.095, style, emoji, strength, label: "Kontak Chat" },
    ];
  }
  /* Indonesian shipping label (resi): recipient phone/address + QR area */
  return [
    { id: `tpl-resi-info-${ts}`, x: 0.08, y: 0.36, w: 0.48, h: 0.30, style, emoji, strength, label: "Penerima & HP" },
    { id: `tpl-resi-qr-${ts}`, x: 0.62, y: 0.32, w: 0.30, h: 0.44, style, emoji, strength, label: "QR / Barcode" },
  ];
}

export function clampBox(box: Pick<RedactBox, "x" | "y" | "w" | "h">): { x: number; y: number; w: number; h: number } | null {
  const x1 = Math.max(0, Math.min(1, Math.min(box.x, box.x + box.w)));
  const y1 = Math.max(0, Math.min(1, Math.min(box.y, box.y + box.h)));
  const x2 = Math.max(0, Math.min(1, Math.max(box.x, box.x + box.w)));
  const y2 = Math.max(0, Math.min(1, Math.max(box.y, box.y + box.h)));
  const w = x2 - x1;
  const h = y2 - y1;
  if (w < 0.01 || h < 0.01) return null;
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
  const strength = Math.max(0.25, Math.min(1, box.strength ?? 0.75));

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (box.style === "solid") {
    ctx.fillStyle = "#050506";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  if (box.style === "pixelate") {
    const factor = 0.012 + strength * 0.026;
    const block = Math.max(6, Math.round(Math.min(dstWidth, dstHeight) * factor));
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
  const radius = Math.max(6, Math.round(Math.min(dstWidth, dstHeight) * (0.012 + strength * 0.028)));
  const pad = Math.min(radius * 2, 56);
  const smallScale = Math.max(0.04, Math.min(0.22, (0.24 - strength * 0.16)));
  const bw = Math.max(3, Math.round(rw * smallScale));
  const bh = Math.max(3, Math.round(rh * smallScale));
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

/** Paint a subtle diagonal anti-misuse verification watermark (e.g. for e-KTP / ID verification). */
export function paintVerificationWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  opacity = 0.36,
): void {
  const clean = text.trim();
  if (!clean) return;
  const alpha = Math.max(0.14, Math.min(0.65, opacity));
  ctx.save();
  const fontSize = Math.max(14, Math.round(Math.min(width, height) * 0.042));
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-24 * Math.PI) / 180);

  const stepY = Math.max(fontSize * 3.1, height * 0.24);
  const stepX = Math.max(ctx.measureText(clean).width + fontSize * 2.4, width * 0.55);
  for (let y = -height; y <= height; y += stepY) {
    for (let x = -width; x <= width; x += stepX) {
      ctx.lineWidth = Math.max(2, fontSize * 0.12);
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.62, alpha + 0.08)})`;
      ctx.strokeText(clean, x, y);
      ctx.fillStyle = `rgba(17, 17, 20, ${alpha})`;
      ctx.fillText(clean, x, y);
    }
  }
  ctx.restore();
}

export const WATERMARK_PRESETS = [
  { id: "verif", label: "Verifikasi", prefix: "HANYA UNTUK VERIFIKASI" },
  { id: "kerja", label: "Lamar Kerja", prefix: "HANYA UNTUK LAMARAN KERJA" },
  { id: "bank", label: "Bank", prefix: "HANYA UNTUK BUKA REKENING" },
  { id: "kos", label: "Sewa Kos", prefix: "HANYA UNTUK SEWA KOS" },
  { id: "cpns", label: "CPNS", prefix: "HANYA UNTUK VERIFIKASI CPNS" },
] as const;

export function buildVerificationWatermarkText(prefix = "HANYA UNTUK VERIFIKASI"): string {
  const d = new Date();
  const formatted = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  return `${prefix} · ${formatted}`;
}

export function defaultKtpWatermarkText(): string {
  return buildVerificationWatermarkText("HANYA UNTUK VERIFIKASI");
}

/** Permanently bake redaction boxes & optional verification watermark into a fresh metadata-free image Blob. */
export async function applyRedactionsToBlob(
  blob: Blob,
  boxes: RedactBox[],
  targetMime = "image/jpeg",
  quality = 92,
  watermarkText = "",
  watermarkOpacity = 0.36,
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
  if (watermarkText.trim()) {
    paintVerificationWatermark(ctx, cv.width, cv.height, watermarkText, watermarkOpacity);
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
        out.push({ id: `face-${Date.now()}-${i}`, ...norm, style, label: `Wajah ${i + 1}` });
      }
    }
    return out;
  } finally {
    bmp.close();
  }
}
