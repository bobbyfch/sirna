/* Sirna v2 — 100% browser-local lossless & deep metadata cleaner for images, HEIC, and MP4/MOV video,
   plus Smart Compress binary search for target file size. */
import { scanMediaBlob, type ScanResult } from "./brands";
import { canDecodeImageNatively, decodeHeicLocally, isHeicBlob } from "./heic";
import type { ExportFormat, TargetSizeKB } from "./media";

export type CleanProfile = "label" | "privacy" | "deep";

export interface CleanResult {
  blob: Blob;
  mime: string;
  lossless: boolean;
  scan: ScanResult;
  note?: string;
}

const MAX_VIDEO_CLEAN_BYTES = 180 * 1024 * 1024;

function sniffImageKind(ab: ArrayBuffer): "png" | "jpeg" | "webp" | "heic" | "other" {
  const b = new Uint8Array(ab);
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "webp";
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (/heic|heix|hevc|hevx|mif1|msf1/i.test(brand)) return "heic";
  }
  return "other";
}

export function stripPngMeta(ab: ArrayBuffer, stripIcc = false): Uint8Array {
  const b = new Uint8Array(ab);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let pos = 8;
  const DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "caBX", "tIME", "dSIG"]);
  if (stripIcc) DROP.add("iCCP");

  while (pos + 12 <= b.length) {
    const len = b[pos] * 0x1000000 + (b[pos + 1] << 16) + (b[pos + 2] << 8) + b[pos + 3];
    if (len < 0 || pos + 12 + len > b.length) break;
    const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
    const total = 12 + len;
    if (!DROP.has(type)) parts.push(b.subarray(pos, pos + total));
    pos += total;
    if (type === "IEND") break;
  }

  let size = 0;
  for (const p of parts) size += p.length;
  const out = new Uint8Array(size);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export function stripJpegMeta(ab: ArrayBuffer): Uint8Array {
  const b = new Uint8Array(ab);
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let pos = 2;
  while (pos + 2 <= b.length) {
    if (b[pos] !== 0xff) {
      parts.push(b.subarray(pos));
      break;
    }
    const marker = b[pos + 1];
    if (marker === 0xda) {
      parts.push(b.subarray(pos));
      break;
    }
    if (marker === 0xd9) {
      parts.push(b.subarray(pos, pos + 2));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(b.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (pos + 4 > b.length) break;
    const len = (b[pos + 2] << 8) | b[pos + 3];
    if (len < 2 || pos + 2 + len > b.length) {
      parts.push(b.subarray(pos));
      break;
    }
    const isMeta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMeta) parts.push(b.subarray(pos, pos + 2 + len));
    pos += 2 + len;
  }

  let size = 0;
  for (const p of parts) size += p.length;
  const out = new Uint8Array(size);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Pure binary-search helper for Smart Compress (also unit-testable without DOM). */
export async function binarySearchQuality<T extends { size: number }>(
  encodeAtQuality: (qualityPct: number) => Promise<T>,
  targetBytes: number,
  maxQuality = 95,
  minQuality = 28,
): Promise<{ best: T; quality: number; hitTarget: boolean }> {
  const highRes = await encodeAtQuality(maxQuality);
  if (highRes.size <= targetBytes) {
    return { best: highRes, quality: maxQuality, hitTarget: true };
  }

  let lo = minQuality;
  let hi = maxQuality - 1;
  let best: T | null = null;
  let bestQ = minQuality;

  for (let iter = 0; iter < 7 && lo <= hi; iter++) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = await encodeAtQuality(mid);
    if (candidate.size <= targetBytes) {
      best = candidate;
      bestQ = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best) {
    return { best, quality: bestQ, hitTarget: true };
  }
  const floorRes = await encodeAtQuality(minQuality);
  return { best: floorRes, quality: minQuality, hitTarget: floorRes.size <= targetBytes };
}

async function encodeBitmap(bmp: ImageBitmap, targetMime: string, qualityPct: number): Promise<Blob> {
  const cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  const ctx = cv.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.drawImage(bmp, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    cv.toBlob(
      out => (out ? resolve(out) : reject(new Error("Gagal memproses gambar ulang."))),
      targetMime,
      targetMime === "image/png" ? undefined : qualityPct / 100,
    );
  });
}

async function reencodeImage(
  blob: Blob,
  targetMime: string,
  quality: number,
  targetSizeKB: TargetSizeKB = 0,
): Promise<{ blob: Blob; mime: string; note?: string }> {
  const bmp = await createImageBitmap(blob);
  try {
    if (targetSizeKB > 0) {
      const targetBytes = targetSizeKB * 1024;
      const compressMime = targetMime === "image/png" ? "image/jpeg" : targetMime;
      const { best, quality: usedQ, hitTarget } = await binarySearchQuality(
        q => encodeBitmap(bmp, compressMime, q),
        targetBytes,
        Math.max(40, quality),
        28,
      );
      const note = hitTarget
        ? `Smart Compress: kualitas ${usedQ}% (target < ${targetSizeKB >= 1024 ? "1 MB" : `${targetSizeKB} KB`}).`
        : `Resolusi besar — mencapai ukuran minimum pada kualitas ${usedQ}% tanpa mengubah dimensi.`;
      return { blob: best, mime: compressMime, note };
    }
    const out = await encodeBitmap(bmp, targetMime, quality);
    return { blob: out, mime: targetMime };
  } finally {
    bmp.close();
  }
}

export async function cleanImageBlob(
  file: Blob,
  profile: CleanProfile,
  format: ExportFormat,
  quality: number,
  targetSizeKB: TargetSizeKB = 0,
  fileName = "",
): Promise<CleanResult> {
  const ab = await file.arrayBuffer();
  const kind = sniffImageKind(ab);
  const isHeic = kind === "heic" || isHeicBlob(file, fileName);
  const nativeMime =
    kind === "png"
      ? "image/png"
      : kind === "jpeg"
        ? "image/jpeg"
        : kind === "webp"
          ? "image/webp"
          : isHeic
            ? "image/heic"
            : file.type || "image/jpeg";
  const wantMime = format === "same" ? nativeMime : format;
  const mustReencode =
    targetSizeKB > 0 ||
    profile === "deep" ||
    wantMime !== nativeMime ||
    (kind !== "png" && kind !== "jpeg");

  if (!mustReencode) {
    const stripped = kind === "png" ? stripPngMeta(ab, profile === "privacy") : stripJpegMeta(ab);
    const outBlob = new Blob([stripped.buffer as ArrayBuffer], { type: nativeMime });
    const rescan = await scanMediaBlob(outBlob, "image");
    if (!rescan.hasAI || profile === "label") {
      return { blob: outBlob, mime: nativeMime, lossless: true, scan: rescan };
    }
  }

  const target =
    wantMime === "image/heic" || wantMime === "image/heif" || wantMime === "image/tiff"
      ? "image/jpeg"
      : wantMime;

  /* Universal HEIC/HEIF: try native decode first; lazily load heic-to WASM only when needed */
  let sourceBlob: Blob = file;
  let heicNote: string | undefined;
  if (isHeic && !(await canDecodeImageNatively(file))) {
    try {
      const decodeFmt = target === "image/png" ? "image/png" : "image/jpeg";
      sourceBlob = await decodeHeicLocally(file, decodeFmt, quality / 100);
      heicNote = "HEIC didekode lokal di browser.";
    } catch {
      throw new Error("Gagal mendekode file HEIC/HEIF. Pastikan file tidak rusak.");
    }
  }

  try {
    const { blob: outBlob, mime: finalMime, note } = await reencodeImage(sourceBlob, target, quality, targetSizeKB);
    const rescan = await scanMediaBlob(outBlob, "image");
    const combinedNote = [heicNote, note].filter(Boolean).join(" ") || undefined;
    return { blob: outBlob, mime: finalMime, lossless: false, scan: rescan, note: combinedNote };
  } catch {
    throw new Error(
      "Browser ini belum mendukung decode format gambar tersebut (mis. TIFF khusus). Ekspor dulu ke JPG atau PNG dari galeri.",
    );
  }
}

export async function cleanVideoBlob(file: File): Promise<CleanResult> {
  const isWebm = /\.webm$/i.test(file.name) || file.type === "video/webm";
  if (isWebm) {
    const scan = await scanMediaBlob(file, "video");
    return {
      blob: file,
      mime: file.type || "video/webm",
      lossless: true,
      scan,
      note: "WebM hanya dipindai; pembersihan lossless mendukung MP4/MOV.",
    };
  }
  if (file.size > MAX_VIDEO_CLEAN_BYTES) {
    throw new Error("Video terlalu besar untuk dibersihkan di memori browser (maks ~180 MB).");
  }

  const ab = await file.arrayBuffer();
  const b = new Uint8Array(ab);
  const dv = new DataView(ab);
  const parts: Uint8Array[] = [];
  let off = 0;
  let hasFtyp = false;
  let hasMoovOrMdat = false;

  while (off + 8 <= b.length) {
    let size = dv.getUint32(off);
    const type = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
    if (size === 1 && off + 16 <= b.length) {
      size = Number(dv.getBigUint64(off + 8));
    } else if (size === 0) {
      size = b.length - off;
    }
    if (size < 8 || off + size > b.length) {
      throw new Error("File video rusak atau bukan MP4/MOV yang valid.");
    }
    if (type === "ftyp") hasFtyp = true;
    if (type === "moov" || type === "mdat") hasMoovOrMdat = true;
    /* Drop top-level C2PA uuid / meta / udta metadata boxes without re-encoding video */
    if (type !== "uuid" && type !== "meta" && type !== "udta") {
      parts.push(b.subarray(off, off + size));
    }
    off += size;
  }

  if (!hasFtyp || !hasMoovOrMdat) {
    throw new Error("File video rusak atau bukan MP4/MOV yang valid.");
  }

  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }

  const mime = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4");
  const outBlob = new Blob([out.buffer as ArrayBuffer], { type: mime });
  const scan = await scanMediaBlob(outBlob, "video");
  return { blob: outBlob, mime, lossless: true, scan };
}

export async function scrubTracesBlob(blob: Blob): Promise<Blob> {
  const res = await cleanImageBlob(blob, "privacy", "same", 94);
  return res.blob;
}
