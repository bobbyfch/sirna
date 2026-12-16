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

function sniffImageKind(ab: ArrayBuffer, file?: Blob, fileName = ""): "png" | "jpeg" | "webp" | "heic" | "svg" | "other" {
  const b = new Uint8Array(ab);
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "webp";
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (/heic|heix|hevc|hevx|mif1|msf1/i.test(brand)) return "heic";
  }
  const headText = new TextDecoder("utf-8", { fatal: false })
    .decode(b.subarray(0, Math.min(b.length, 512)))
    .replace(/^\uFEFF/, "")
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith("<svg") ||
    (headText.startsWith("<?xml") && headText.includes("<svg")) ||
    file?.type === "image/svg+xml" ||
    /\.svg$/i.test(fileName)
  ) {
    return "svg";
  }
  return "other";
}

const PNG_CRITICAL_OR_TRNS = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS"]);
const PNG_META_DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "caBX", "tIME", "dSIG"]);

export function stripPngMeta(ab: ArrayBuffer, stripAllAncillary = false): Uint8Array {
  const b = new Uint8Array(ab);
  if (b.length < 8) return new Uint8Array(ab);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let pos = 8;

  while (pos + 12 <= b.length) {
    const len = b[pos] * 0x1000000 + (b[pos + 1] << 16) + (b[pos + 2] << 8) + b[pos + 3];
    if (len < 0 || pos + 12 + len > b.length) break;
    const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
    const total = 12 + len;
    const keep = stripAllAncillary ? PNG_CRITICAL_OR_TRNS.has(type) : !PNG_META_DROP.has(type);
    if (keep) parts.push(b.subarray(pos, pos + total));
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
  if (b.length < 2 || b[0] !== 0xff || b[1] !== 0xd8) return new Uint8Array(ab);
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let pos = 2;

  while (pos + 2 <= b.length) {
    while (pos + 1 < b.length && b[pos] === 0xff && b[pos + 1] === 0xff) pos++;
    if (b[pos] !== 0xff) {
      parts.push(b.subarray(pos));
      break;
    }
    if (pos + 1 >= b.length) break;
    const marker = b[pos + 1];
    if (marker === 0xd9) {
      /* EOI: preserve marker and drop any trailing Motion Photo / post-EOI payload */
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

    if (marker === 0xda) {
      /* SOS: scan entropy-coded data cleanly up to next non-RST marker so progressive scans & EOI truncation both work */
      let p = pos + 2 + len;
      let hitMarker = false;
      while (p < b.length) {
        if (b[p] !== 0xff) {
          p++;
          continue;
        }
        let f = p;
        while (f + 1 < b.length && b[f + 1] === 0xff) f++;
        if (f + 1 >= b.length) {
          p = b.length;
          break;
        }
        const next = b[f + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          p = f + 2;
          continue;
        }
        parts.push(b.subarray(pos, f));
        pos = f;
        hitMarker = true;
        break;
      }
      if (!hitMarker) {
        parts.push(b.subarray(pos));
        break;
      }
      continue;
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

/** Losslessly strip EXIF, XMP, ICCP, and C2PA/JUMB chunks from WebP and clear VP8X metadata flags. */
export function stripWebpMeta(ab: ArrayBuffer): Uint8Array {
  const b = new Uint8Array(ab);
  if (
    b.length < 12 ||
    b[0] !== 0x52 ||
    b[1] !== 0x49 ||
    b[2] !== 0x46 ||
    b[3] !== 0x46 ||
    b[8] !== 0x57 ||
    b[9] !== 0x45 ||
    b[10] !== 0x42 ||
    b[11] !== 0x50
  ) {
    return new Uint8Array(ab);
  }
  const DROP = new Set(["EXIF", "XMP ", "ICCP", "C2PA", "JUMB"]);
  const chunks: Uint8Array[] = [];
  let pos = 12;

  while (pos + 8 <= b.length) {
    const type = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2], b[pos + 3]);
    const len = (b[pos + 4] | (b[pos + 5] << 8) | (b[pos + 6] << 16) | (b[pos + 7] << 24)) >>> 0;
    const padded = len + (len % 2);
    if (pos + 8 + len > b.length) break;
    const total = Math.min(b.length - pos, 8 + padded);
    if (!DROP.has(type)) {
      if (type === "VP8X" && len >= 10) {
        const copy = new Uint8Array(b.subarray(pos, pos + total));
        /* Clear ICCP (0x20), EXIF (0x08), XMP (0x04) feature flags; keep Alpha (0x10) & Animation (0x02) */
        copy[8] = copy[8] & ~(0x20 | 0x08 | 0x04);
        chunks.push(copy);
      } else {
        chunks.push(b.subarray(pos, pos + total));
      }
    }
    pos += total;
  }

  let bodySize = 4;
  for (const c of chunks) bodySize += c.length;
  const out = new Uint8Array(8 + bodySize);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  out[4] = bodySize & 0xff;
  out[5] = (bodySize >>> 8) & 0xff;
  out[6] = (bodySize >>> 16) & 0xff;
  out[7] = (bodySize >>> 24) & 0xff;
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  let off = 12;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/** Pure local SVG sanitizer: strips metadata, comments, scripts, editor namespaces, event handlers & external hrefs. */
export function cleanSvgText(svg: string): { cleaned: string; removed: string[] } {
  const removed = new Set<string>();
  let out = svg.replace(/^\uFEFF/, "");

  const apply = (re: RegExp, replacer: string | ((m: string) => string), label: string) => {
    const next = out.replace(re, replacer as string);
    if (next !== out) {
      removed.add(label);
      out = next;
    }
  };

  apply(/<[!]--[\s\S]*?-->/g, "", "Komentar XML");
  apply(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, "", "Metadata SVG");
  apply(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "", "Title SVG");
  apply(/<desc\b[^>]*>[\s\S]*?<\/desc>/gi, "", "Desc SVG");
  apply(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "", "Script SVG");
  apply(/<script\b[^>]*\/>/gi, "", "Script SVG");
  apply(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, "", "ForeignObject");
  apply(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "", "Iframe SVG");
  apply(/<iframe\b[^>]*\/>/gi, "", "Iframe SVG");
  apply(/<object\b[^>]*>[\s\S]*?<\/object>/gi, "", "Object SVG");
  apply(/<embed\b[^>]*\/?>/gi, "", "Embed SVG");
  apply(
    /<(?:sodipodi|inkscape|illustrator|i|sketch|serif|x|xap):[A-Za-z0-9_-]+\b[^>]*>[\s\S]*?<\/(?:sodipodi|inkscape|illustrator|i|sketch|serif|x|xap):[A-Za-z0-9_-]+>/gi,
    "",
    "Tag Editor SVG",
  );
  apply(
    /<(?:sodipodi|inkscape|illustrator|i|sketch|serif|x|xap):[A-Za-z0-9_-]+\b[^>]*\/>/gi,
    "",
    "Tag Editor SVG",
  );
  apply(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "", "Event Handler");
  apply(
    /\s+((?:xlink:)?href)\s*=\s*(?:"\s*(?:javascript:|vbscript:|data:\s*text\/html)[^"]*"|'\s*(?:javascript:|vbscript:|data:\s*text\/html)[^']*')/gi,
    "",
    "Script URI",
  );
  apply(/\s+((?:xlink:)?href)\s*=\s*(?:"\s*https?:\/\/[^"]*"|'\s*https?:\/\/[^']*')/gi, "", "Link Eksternal SVG");
  apply(/url\(\s*['"]?https?:\/\/[^)'"]+['"]?\s*\)/gi, "none", "External CSS tracking URL");
  apply(
    /\s+(?:inkscape|sodipodi|sketch|serif|i|x|xap):[A-Za-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*')/gi,
    "",
    "Atribut Editor",
  );
  apply(
    /\s+xmlns:(?:inkscape|sodipodi|sketch|serif|i|x|xap)\s*=\s*(?:"[^"]*"|'[^']*')/gi,
    "",
    "Atribut Editor",
  );
  apply(/\s+data-name\s*=\s*(?:"[^"]*"|'[^']*')/gi, "", "Atribut Editor");

  out = out.replace(/\n{3,}/g, "\n\n").trim();
  return { cleaned: out, removed: [...removed] };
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

async function encodeBitmap(
  bmp: ImageBitmap,
  targetMime: string,
  qualityPct: number,
  voidNoise = false,
): Promise<Blob> {
  const cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  const ctx = cv.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.drawImage(bmp, 0, 0);
  if (voidNoise) {
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    let seed = ((Date.now() ^ (cv.width * 7919) ^ (cv.height * 104729)) >>> 0) || 0x9e3779b9;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const rShift = (seed & 3) === 0 ? -1 : (seed & 3) === 1 ? 1 : 0;
      const gShift = ((seed >> 2) & 3) === 0 ? -1 : ((seed >> 2) & 3) === 1 ? 1 : 0;
      const bShift = ((seed >> 4) & 3) === 0 ? -1 : ((seed >> 4) & 3) === 1 ? 1 : 0;
      const nr = d[i] + rShift;
      const ng = d[i + 1] + gShift;
      const nb = d[i + 2] + bShift;
      d[i] = nr < 0 ? 0 : nr > 255 ? 255 : nr;
      d[i + 1] = ng < 0 ? 0 : ng > 255 ? 255 : ng;
      d[i + 2] = nb < 0 ? 0 : nb > 255 ? 255 : nb;
    }
    ctx.putImageData(img, 0, 0);
  }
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
  voidNoise = false,
): Promise<{ blob: Blob; mime: string; note?: string }> {
  const bmp = await createImageBitmap(blob);
  try {
    const voidNote = voidNoise ? "Mode Total: piksel dirender ulang (+±1 LSB anti-stego)." : undefined;
    if (targetSizeKB > 0) {
      const targetBytes = targetSizeKB * 1024;
      const compressMime = targetMime === "image/png" ? "image/jpeg" : targetMime;
      const { best, quality: usedQ, hitTarget } = await binarySearchQuality(
        q => encodeBitmap(bmp, compressMime, q, voidNoise),
        targetBytes,
        Math.max(40, quality),
        28,
      );
      const sizeNote = hitTarget
        ? `Smart Compress: kualitas ${usedQ}% (target < ${targetSizeKB >= 1024 ? "1 MB" : `${targetSizeKB} KB`}).`
        : `Resolusi besar, mencapai ukuran minimum pada kualitas ${usedQ}% tanpa mengubah dimensi.`;
      return {
        blob: best,
        mime: compressMime,
        note: [sizeNote, voidNote].filter(Boolean).join(" "),
      };
    }
    const out = await encodeBitmap(bmp, targetMime, quality, voidNoise);
    return { blob: out, mime: targetMime, note: voidNote };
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
  const kind = sniffImageKind(ab, file, fileName);

  if (kind === "svg" && format === "same" && targetSizeKB === 0) {
    const rawSvg = new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(ab));
    const { cleaned, removed } = cleanSvgText(rawSvg);
    const outBlob = new Blob([cleaned], { type: "image/svg+xml" });
    const rescan = await scanMediaBlob(outBlob, "image");
    return {
      blob: outBlob,
      mime: "image/svg+xml",
      lossless: true,
      scan: rescan,
      note: removed.length
        ? `SVG dibersihkan (${removed.join(", ")}) tanpa rasterisasi.`
        : "SVG bersih (0 metadata & 0 script).",
    };
  }

  const isHeic = kind === "heic" || isHeicBlob(file, fileName);
  const nativeMime =
    kind === "png"
      ? "image/png"
      : kind === "jpeg"
        ? "image/jpeg"
        : kind === "webp"
          ? "image/webp"
          : kind === "svg"
            ? "image/svg+xml"
            : isHeic
              ? "image/heic"
              : file.type || "image/jpeg";
  const wantMime = format === "same" ? nativeMime : format;
  const mustReencode =
    targetSizeKB > 0 ||
    profile === "deep" ||
    wantMime !== nativeMime ||
    (kind !== "png" && kind !== "jpeg" && kind !== "webp");

  if (!mustReencode) {
    const stripped =
      kind === "png"
        ? stripPngMeta(ab, profile === "privacy")
        : kind === "webp"
          ? stripWebpMeta(ab)
          : stripJpegMeta(ab);
    const outBlob = new Blob([stripped.buffer as ArrayBuffer], { type: nativeMime });
    const rescan = await scanMediaBlob(outBlob, "image");
    if (!rescan.hasAI || profile === "label") {
      return { blob: outBlob, mime: nativeMime, lossless: true, scan: rescan };
    }
  }

  const target =
    wantMime === "image/heic" || wantMime === "image/heif" || wantMime === "image/tiff" || wantMime === "image/svg+xml"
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
    const { blob: outBlob, mime: finalMime, note } = await reencodeImage(
      sourceBlob,
      target,
      quality,
      targetSizeKB,
      profile === "deep",
    );
    const rescan = await scanMediaBlob(outBlob, "image");
    const combinedNote = [heicNote, note].filter(Boolean).join(" ") || undefined;
    return { blob: outBlob, mime: finalMime, lossless: false, scan: rescan, note: combinedNote };
  } catch {
    throw new Error(
      "Browser ini belum mendukung decode format gambar tersebut (mis. TIFF khusus). Ekspor dulu ke JPG atau PNG dari galeri.",
    );
  }
}

function u32be(b: Uint8Array, off: number): number {
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

function writeU32be(b: Uint8Array, off: number, val: number): void {
  b[off] = (val >>> 24) & 0xff;
  b[off + 1] = (val >>> 16) & 0xff;
  b[off + 2] = (val >>> 8) & 0xff;
  b[off + 3] = val & 0xff;
}

function asciiAt(b: Uint8Array, off: number, len: number): string {
  let out = "";
  const end = Math.min(b.length, off + len);
  for (let i = off; i < end; i++) out += String.fromCharCode(b[i]);
  return out;
}

function zeroMp4HeaderTimestamps(box: Uint8Array, removed: string[]): Uint8Array {
  if (box.length < 12) return box;
  const out = new Uint8Array(box);
  const version = out[8];
  if (version === 0 && out.length >= 20) {
    const hasTs = u32be(out, 12) !== 0 || u32be(out, 16) !== 0;
    if (hasTs) {
      writeU32be(out, 12, 0);
      writeU32be(out, 16, 0);
      removed.push("Timestamp MP4");
    }
  } else if (version === 1 && out.length >= 28) {
    let nonZero = false;
    for (let i = 12; i < 28; i++) {
      if (out[i] !== 0) {
        nonZero = true;
        out[i] = 0;
      }
    }
    if (nonZero) removed.push("Timestamp MP4");
  }
  return out;
}

function cleanMp4Container(box: Uint8Array, hdrLen: number, type: string, removed: string[]): Uint8Array {
  const kept: Uint8Array[] = [];
  let p = hdrLen;
  while (p + 8 <= box.length) {
    let size = u32be(box, p);
    const childType = asciiAt(box, p + 4, 4);
    let childHdr = 8;
    if (size === 1 && p + 16 <= box.length) {
      const dv = new DataView(box.buffer, box.byteOffset + p, 16);
      size = Number(dv.getBigUint64(8));
      childHdr = 16;
    } else if (size === 0) {
      size = box.length - p;
    }
    if (size < childHdr || p + size > box.length) {
      return box.slice();
    }
    if (
      childType === "udta" ||
      childType === "meta" ||
      childType === "uuid" ||
      childType === "free" ||
      childType === "skip"
    ) {
      removed.push(childType === "uuid" ? "C2PA/UUID" : childType === "free" || childType === "skip" ? "Padding" : `Atom ${childType}`);
    } else if (childType === "trak" || childType === "mdia") {
      kept.push(cleanMp4Container(box.subarray(p, p + size), childHdr, childType, removed));
    } else if (childType === "mvhd" || childType === "tkhd" || childType === "mdhd") {
      kept.push(zeroMp4HeaderTimestamps(box.subarray(p, p + size), removed));
    } else {
      kept.push(box.subarray(p, p + size));
    }
    p += size;
  }

  let total = 8;
  for (const k of kept) total += k.length;
  const out = new Uint8Array(total);
  writeU32be(out, 0, total);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let off = 8;
  for (const k of kept) {
    out.set(k, off);
    off += k.length;
  }
  return out;
}

function shiftMp4ChunkOffsets(box: Uint8Array, delta: number): void {
  if (delta === 0) return;
  const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl"]);
  function walk(start: number, end: number) {
    let p = start;
    while (p + 8 <= end) {
      let size = u32be(box, p);
      let hdrLen = 8;
      if (size === 1 && p + 16 <= end) {
        const dv64 = new DataView(box.buffer, box.byteOffset + p, 16);
        size = Number(dv64.getBigUint64(8));
        hdrLen = 16;
      } else if (size === 0) {
        size = end - p;
      }
      if (size < hdrLen || p + size > end) break;
      const type = asciiAt(box, p + 4, 4);
      if (CONTAINERS.has(type)) {
        walk(p + hdrLen, p + size);
      } else if (type === "stco" && size >= hdrLen + 8) {
        const count = u32be(box, p + hdrLen + 4);
        for (let i = 0; i < count; i++) {
          const entryOff = p + hdrLen + 8 + i * 4;
          if (entryOff + 4 > p + size) break;
          const oldVal = u32be(box, entryOff);
          writeU32be(box, entryOff, Math.max(0, oldVal + delta));
        }
      } else if (type === "co64" && size >= hdrLen + 8) {
        const dv = new DataView(box.buffer, box.byteOffset, box.byteLength);
        const count = u32be(box, p + hdrLen + 4);
        for (let i = 0; i < count; i++) {
          const entryOff = p + hdrLen + 8 + i * 8;
          if (entryOff + 8 > p + size) break;
          const oldVal = Number(dv.getBigUint64(entryOff));
          dv.setBigUint64(entryOff, BigInt(Math.max(0, oldVal + delta)));
        }
      }
      p += size;
    }
  }
  walk(0, box.length);
}

/** Losslessly strip top-level & nested moov metadata (GPS/camera udta, meta, uuid, timestamps) from MP4/MOV while patching stco/co64 offsets. */
export function stripMp4Meta(b: Uint8Array): { out: Uint8Array; removed: string[] } {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const atoms: Array<{ type: string; origOffset: number; data: Uint8Array }> = [];
  const removed: string[] = [];
  let off = 0;
  let hasFtyp = false;
  let hasMoovOrMdat = false;

  while (off + 8 <= b.length) {
    let size = dv.getUint32(off);
    const type = asciiAt(b, off + 4, 4);
    let hdrLen = 8;
    if (size === 1 && off + 16 <= b.length) {
      size = Number(dv.getBigUint64(off + 8));
      hdrLen = 16;
    } else if (size === 0) {
      size = b.length - off;
    }
    if (size < hdrLen || off + size > b.length) {
      throw new Error("File video rusak atau bukan MP4/MOV yang valid.");
    }
    if (type === "ftyp") hasFtyp = true;
    if (type === "moov" || type === "mdat") hasMoovOrMdat = true;

    if (type === "uuid" || type === "meta" || type === "udta" || type === "free" || type === "skip") {
      removed.push(type === "uuid" ? "C2PA/UUID" : type === "free" || type === "skip" ? "Padding" : `Atom ${type}`);
    } else if (type === "moov") {
      atoms.push({ type, origOffset: off, data: cleanMp4Container(b.subarray(off, off + size), hdrLen, "moov", removed) });
    } else {
      atoms.push({ type, origOffset: off, data: b.subarray(off, off + size) });
    }
    off += size;
  }

  if (!hasFtyp || !hasMoovOrMdat) {
    throw new Error("File video rusak atau bukan MP4/MOV yang valid.");
  }

  let newOffset = 0;
  let mdatDelta = 0;
  for (const a of atoms) {
    if (a.type === "mdat") {
      mdatDelta = newOffset - a.origOffset;
      break;
    }
    newOffset += a.data.length;
  }

  for (const a of atoms) {
    if (a.type === "moov" && mdatDelta !== 0) {
      shiftMp4ChunkOffsets(a.data, mdatDelta);
    }
  }

  let total = 0;
  for (const a of atoms) total += a.data.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of atoms) {
    out.set(a.data, pos);
    pos += a.data.length;
  }
  return { out, removed: [...new Set(removed)] };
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
  const { out, removed } = stripMp4Meta(new Uint8Array(ab));
  const mime = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4");
  const outBlob = new Blob([out.buffer as ArrayBuffer], { type: mime });
  const scan = await scanMediaBlob(outBlob, "video");
  return {
    blob: outBlob,
    mime,
    lossless: true,
    scan,
    note: removed.length
      ? `Dihapus tanpa re-encode: ${removed.join(", ")}.`
      : "Video MP4/MOV bersih tanpa metadata tambahan.",
  };
}

export async function scrubTracesBlob(blob: Blob): Promise<Blob> {
  const res = await cleanImageBlob(blob, "privacy", "same", 94);
  return res.blob;
}
