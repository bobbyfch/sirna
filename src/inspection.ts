import { scanTraces, filenameTrace, type Trace } from "./jejak";

export type C2paSourceType = "ai" | "camera" | "edited" | "unknown";

export interface C2paSummary {
  claimGenerator: string | null;
  sourceType: C2paSourceType;
  sourceLabel: string;
  actions: string[];
}

/** Inspection is read-only, fully on-device. No network/telemetry calls. */
export interface Inspection {
  name: string;
  size: number;
  mime: string;
  dimensions: { width: number; height: number } | null;
  traces: Trace[];
  aiHints: string[];
  credentials: "embedded" | "possible" | "not-seen";
  credentialEvidence: string;
  c2paSummary: C2paSummary | null;
  limited: boolean;
  risks: string[];
  privacyScore: number;
  promptHint: string | null;
}
export interface Integrity {
  originalSize: number;
  resultSize: number;
  resolution: "same" | "changed" | "unverified" | "not-applicable";
  bytes: "pixel-data-preserved" | "reencoded-or-unknown";
  mimeChange: boolean;
  remaining: number;
}

const HEADER_LIMIT = 12 * 1024 * 1024;
function ascii(b: Uint8Array, off: number, length: number): string {
  return Array.from(b.subarray(off, Math.min(b.length, off + length)))
    .map(x => (x >= 32 && x < 127 ? String.fromCharCode(x) : " "))
    .join("");
}

const C2PA_ACTION_LABELS: Record<string, string> = {
  "c2pa.created": "Dibuat (created)",
  "c2pa.opened": "Dibuka",
  "c2pa.edited": "Disunting",
  "c2pa.cropped": "Dipotong (crop)",
  "c2pa.resized": "Ubah ukuran",
  "c2pa.color_adjustments": "Koreksi warna",
  "c2pa.converted": "Konversi format",
  "c2pa.placed": "Gabungan layer",
  "c2pa.drawing": "Gambar / retouch",
  "c2pa.filtered": "Filter",
  "c2pa.redacted": "Disensor",
  "c2pa.transcoded": "Transcode",
  "c2pa.published": "Dipublikasikan",
};

/**
 * Extract human-readable C2PA X-Ray summary (claim_generator, digitalSourceType, actions)
 * directly from raw JUMBF/CBOR/JSON bytes without heavy WASM dependencies.
 */
export function parseC2paSummary(rawBytes: Uint8Array): C2paSummary | null {
  const sample = ascii(rawBytes, 0, Math.min(rawBytes.length, 512 * 1024));
  const lower = sample.toLowerCase();

  /* 1. Extract claim_generator */
  let claimGenerator: string | null = null;
  const genPatterns = [
    /claim_generator["'\s:]+([A-Za-z0-9][A-Za-z0-9 ._/\-()]{2,64})/i,
    /claim_generator_info[^a-z0-9]{1,24}name["'\s:]+([A-Za-z0-9][A-Za-z0-9 ._/\-()]{2,64})/i,
  ];
  for (const re of genPatterns) {
    const m = re.exec(sample);
    if (m && m[1]) {
      const cleaned = m[1]
        .replace(/\s{2,}.*$/, "")
        .replace(/["',}\]]+$/, "")
        .trim();
      if (cleaned.length >= 3 && !/^c2pa\./i.test(cleaned)) {
        claimGenerator = cleaned.slice(0, 64);
        break;
      }
    }
  }

  /* 2. Distinguish AI (trainedAlgorithmicMedia) vs Authentic Camera (digitalCapture) vs Edited */
  let sourceType: C2paSourceType = "unknown";
  let sourceLabel = "Sumber klaim belum dirinci";

  if (
    lower.includes("trainedalgorithmicmedia") ||
    lower.includes("compositewithtrainedalgorithmicmedia") ||
    lower.includes("algorithmicmedia")
  ) {
    sourceType = "ai";
    sourceLabel = lower.includes("compositewithtrainedalgorithmicmedia")
      ? "Campuran AI generatif (compositeWithTrainedAlgorithmicMedia)"
      : "AI generatif (trainedAlgorithmicMedia)";
  } else if (lower.includes("digitalcapture")) {
    sourceType = "camera";
    sourceLabel = "Tangkapan kamera asli (digitalCapture)";
  } else if (lower.includes("compositecapture") || lower.includes("digitalcreation")) {
    sourceType = "edited";
    sourceLabel = lower.includes("digitalcreation")
      ? "Kreasi digital (digitalCreation)"
      : "Komposit / suntingan (compositeCapture)";
  }

  /* 3. Extract C2PA actions */
  const actions: string[] = [];
  const actionRe = /c2pa\.([a-z_]{4,24})/gi;
  let am: RegExpExecArray | null;
  while ((am = actionRe.exec(sample)) !== null && actions.length < 6) {
    const full = `c2pa.${am[1].toLowerCase()}`;
    const label = C2PA_ACTION_LABELS[full];
    if (label && !actions.includes(label)) {
      actions.push(label);
    }
  }

  if (!claimGenerator && sourceType === "unknown" && actions.length === 0) {
    return null;
  }

  return { claimGenerator, sourceType, sourceLabel, actions };
}

function c2paMarker(b: Uint8Array): {
  status: Inspection["credentials"];
  evidence: string;
  payload: Uint8Array | null;
} {
  /* JPEG APP11 / JUMBF */
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let p = 2;
    const chunks: Uint8Array[] = [];
    while (p + 4 <= b.length) {
      if (b[p] !== 0xff) break;
      const marker = b[p + 1];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { p += 2; continue; }
      const len = (b[p + 2] << 8) | b[p + 3];
      if (len < 2 || p + 2 + len > b.length) break;
      if (marker === 0xeb) {
        const id = ascii(b, p + 4, Math.min(len - 2, 128)).toLowerCase();
        if (id.includes("c2pa") || id.includes("jumb") || id.includes("jp")) {
          chunks.push(b.subarray(p + 4, p + 2 + len));
        }
      }
      p += 2 + len;
    }
    if (chunks.length > 0) {
      let total = 0;
      for (const c of chunks) total += c.length;
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { merged.set(c, off); off += c.length; }
      return {
        status: "possible",
        evidence: "JPEG APP11 / JUMBF ditemukan; validitas tanda tangan belum diperiksa",
        payload: merged,
      };
    }
  }
  /* PNG caBX chunk */
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50) {
    let p = 8;
    while (p + 12 <= b.length) {
      const n = b[p] * 0x1000000 + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3];
      if (n < 0 || p + 12 + n > b.length) break;
      const type = ascii(b, p + 4, 4);
      if (type === "caBX") {
        return {
          status: "embedded",
          evidence: "PNG caBX (wadah manifest C2PA) ditemukan; tanda tangan belum divalidasi",
          payload: b.subarray(p + 8, p + 8 + n),
        };
      }
      if (type === "IEND") break;
      p += 12 + n;
    }
  }
  /* WebP RIFF chunks (C2PA / JUMB / XMP mentioning c2pa) */
  if (b.length >= 16 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    let p = 12;
    while (p + 8 <= b.length) {
      const type = ascii(b, p, 4);
      const len = b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] << 24);
      if (len < 0 || p + 8 + len > b.length) break;
      if (type === "C2PA" || type === "JUMB") {
        return {
          status: "embedded",
          evidence: "WebP " + type + " (wadah manifest C2PA) ditemukan; tanda tangan belum divalidasi",
          payload: b.subarray(p + 8, p + 8 + len),
        };
      }
      if (type === "XMP ") {
        const snippet = ascii(b, p + 8, Math.min(len, 4096)).toLowerCase();
        if (snippet.includes("c2pa") || snippet.includes("jumbf")) {
          return {
            status: "possible",
            evidence: "Indikasi C2PA/JUMBF ditemukan di XMP WebP; tanda tangan belum divalidasi",
            payload: b.subarray(p + 8, p + 8 + len),
          };
        }
      }
      p += 8 + len + (len % 2);
    }
  }
  /* WAV RIFF chunks (C2PA / JUMB) */
  if (b.length >= 16 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") {
    let p = 12;
    while (p + 8 <= b.length) {
      const type = ascii(b, p, 4);
      const len = (b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] << 24)) >>> 0;
      if (p + 8 + len > b.length) break;
      if (type === "C2PA" || type === "JUMB") {
        return {
          status: "embedded",
          evidence: "WAV " + type + " (wadah manifest C2PA) ditemukan; tanda tangan belum divalidasi",
          payload: b.subarray(p + 8, p + 8 + len),
        };
      }
      p += 8 + len + (len % 2);
    }
  }
  /* MP4 / MOV / M4A ISO BMFF top-level uuid box (C2PA JUMBF UUID: d8fec3d6-1b0e-483c-9297-5828877ec481) */
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") {
    let p = 0;
    while (p + 8 <= b.length) {
      const n = b[p] * 0x1000000 + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3];
      const type = ascii(b, p + 4, 4);
      if (n < 8 || p + n > b.length) break;
      if (type === "uuid" && n >= 24) {
        const isJumbfUuid =
          b[p + 8] === 0xd8 && b[p + 9] === 0xfe && b[p + 10] === 0xc3 && b[p + 11] === 0xd6 &&
          b[p + 12] === 0x1b && b[p + 13] === 0x0e && b[p + 14] === 0x48 && b[p + 15] === 0x3c;
        const snippet = ascii(b, p + 8, Math.min(n - 8, 256)).toLowerCase();
        if (isJumbfUuid || snippet.includes("c2pa") || snippet.includes("jumb")) {
          return {
            status: "embedded",
            evidence: "MP4/MOV/M4A uuid box (wadah C2PA/JUMBF) ditemukan; tanda tangan belum divalidasi",
            payload: b.subarray(p + 8, p + n),
          };
        }
      }
      p += n;
    }
  }
  return {
    status: "not-seen",
    evidence: "Tidak terlihat manifest tertanam pada bagian format yang dapat diperiksa",
    payload: null,
  };
}

function guessMime(b: Uint8Array, name: string, reported: string): string {
  if (b.length >= 5 && ascii(b, 0, 5) === "%PDF-") return "application/pdf";
  if (b.length > 11 && b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return "audio/wav";
  if (b.length >= 4 && ascii(b, 0, 4) === "fLaC") return "audio/flac";
  if (b.length >= 3 && ascii(b, 0, 3) === "ID3") return "audio/mpeg";
  if (ascii(b, 4, 4) === "ftyp") {
    const brand = ascii(b, 8, 4);
    if (/avif|avis/.test(brand)) return "image/avif";
    if (/heic|heix|hevc|hevx|mif1|msf1/.test(brand)) return "image/heic";
    if (/M4A /i.test(brand) || /\.m4a$/i.test(name)) return "audio/mp4";
    if (/qt  /.test(brand)) return "video/quicktime";
    if (/isom|mp41|mp42|M4V |avc1|iso2/.test(brand)) return "video/mp4";
  }
  if (b.length > 4 && (ascii(b, 0, 4) === "II* " || ascii(b, 0, 4) === "MM *")) return "image/tiff";
  const headText = ascii(b, 0, Math.min(b.length, 512)).trimStart().toLowerCase();
  if (headText.startsWith("<svg") || (headText.startsWith("<?xml") && headText.includes("<svg"))) {
    return "image/svg+xml";
  }
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    if (/\.docx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (/\.xlsx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (/\.pptx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }
  if (/\.svg$/i.test(name)) return "image/svg+xml";
  if (/\.flac$/i.test(name)) return "audio/flac";
  if (/\.mp3$/i.test(name)) return "audio/mpeg";
  if (/\.wav$/i.test(name)) return "audio/wav";
  if (/\.m4a$/i.test(name)) return "audio/mp4";
  if (/\.pdf$/i.test(name)) return "application/pdf";
  return reported || (/\.tiff?$/i.test(name) ? "image/tiff" : /\.hei[cf]$/i.test(name) ? "image/heic" : "application/octet-stream");
}

function scanNonImageTraces(head: Uint8Array, mime: string): Trace[] {
  const traces: Trace[] = [];
  if (mime === "application/pdf") {
    const text = ascii(head, 0, Math.min(head.length, 512 * 1024));
    const metadataFields = [
      ["Author", /\/Author\s*\(([^)]{1,80})\)/],
      ["Creator", /\/Creator\s*\(([^)]{1,80})\)/],
      ["Producer", /\/Producer\s*\(([^)]{1,80})\)/],
      ["Title", /\/Title\s*\(([^)]{1,80})\)/],
      ["ModDate", /\/ModDate\s*\(([^)]{1,80})\)/],
      ["CreationDate", /\/CreationDate\s*\(([^)]{1,80})\)/],
    ] as const;
    for (const [key, pattern] of metadataFields) {
      const m = pattern.exec(text);
      if (m && m[1].trim()) {
        traces.push({ kind: "xmp", label: `PDF ${key}`, detail: m[1].trim() });
      }
    }
    if (text.includes("<x:xmpmeta") || text.includes("/Metadata ")) {
      traces.push({ kind: "xmp", label: "PDF XMP", detail: "Stream metadata XMP tertanam di katalog PDF" });
    }
    if (text.includes("/EmbeddedFiles")) {
      traces.push({ kind: "xmp", label: "PDF EmbeddedFiles", detail: "Lampiran file tertanam di dalam PDF" });
    }
    if (text.includes("/JavaScript") || text.includes("/OpenAction") || text.includes("/AA ")) {
      traces.push({ kind: "xmp", label: "PDF Action/Script", detail: "Skrip atau aksi otomatis tertanam di PDF" });
    }
    if (text.includes("/PieceInfo")) {
      traces.push({ kind: "xmp", label: "PDF PieceInfo", detail: "Data internal aplikasi editor (Adobe/Word)" });
    }
  } else if (mime === "image/svg+xml") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(head);
    if (/<metadata\b/i.test(text)) traces.push({ kind: "xmp", label: "SVG Metadata", detail: "Blok <metadata> tertanam di SVG" });
    if (/<[!]--[\s\S]*?-->/.test(text)) traces.push({ kind: "comment", label: "Komentar XML", detail: "Komentar teks di sumber SVG" });
    if (/<script\b|\son[a-z]+\s*=|javascript:/i.test(text)) traces.push({ kind: "xmp", label: "SVG Script", detail: "Skrip atau event handler di SVG" });
    if (/(?:inkscape|sodipodi|sketch|illustrator|data-name)/i.test(text)) {
      traces.push({ kind: "xmp", label: "SVG Editor Tags", detail: "Namespace/atribut editor (Inkscape, Illustrator, Figma)" });
    }
    if (/(?:xlink:)?href\s*=\s*["']https?:\/\//i.test(text)) {
      traces.push({ kind: "xmp", label: "SVG Link Eksternal", detail: "Referensi URL eksternal di dalam SVG" });
    }
  } else if (mime === "audio/mpeg") {
    if (head.length >= 10 && ascii(head, 0, 3) === "ID3") {
      traces.push({ kind: "xmp", label: "Audio ID3v2", detail: "Tag ID3v2 (artis, album, komentar, atau perangkat)" });
    }
  } else if (mime === "audio/flac") {
    let p = 4;
    let last = false;
    while (p + 4 <= head.length && !last) {
      const hdr = head[p];
      last = (hdr & 0x80) !== 0;
      const bt = hdr & 0x7f;
      const len = (head[p + 1] << 16) | (head[p + 2] << 8) | head[p + 3];
      if (bt === 4) traces.push({ kind: "xmp", label: "FLAC Vorbis Comment", detail: "Tag artis, judul, komentar, atau software" });
      else if (bt === 6) traces.push({ label: "FLAC Cover Art", kind: "xmp", detail: "Gambar sampul tertanam di header FLAC" });
      else if (bt === 2) traces.push({ label: "FLAC Application", kind: "xmp", detail: "Blok metadata aplikasi di FLAC" });
      if (p + 4 + len > head.length) break;
      p += 4 + len;
    }
  } else if (mime === "audio/wav") {
    const text = ascii(head, 0, Math.min(head.length, 64 * 1024));
    if (text.includes("LIST") && text.includes("INFO")) {
      traces.push({ kind: "xmp", label: "WAV LIST/INFO", detail: "Metadata pembuat / software di header WAV" });
    }
    if (text.includes("bext") || text.includes("iXML")) {
      traces.push({ kind: "xmp", label: "WAV Broadcast", detail: "Metadata perangkat rekam (bext / iXML)" });
    }
  } else if (mime === "audio/mp4") {
    const text = ascii(head, 0, Math.min(head.length, 256 * 1024)).toLowerCase();
    if (text.includes("udta") || text.includes("meta") || text.includes("ilst")) {
      traces.push({ kind: "xmp", label: "M4A Atom Metadata", detail: "Tag perangkat / iTunes (udta / meta)" });
    }
  } else if (/wordprocessingml|spreadsheetml|presentationml/.test(mime)) {
    const text = ascii(head, 0, Math.min(head.length, 256 * 1024));
    if (text.includes("docProps/core.xml")) {
      traces.push({ kind: "xmp", label: "Office Core Props", detail: "Properti penulis, editor & tanggal di docProps/core.xml" });
    }
    if (text.includes("docProps/app.xml")) {
      traces.push({ kind: "xmp", label: "Office App Props", detail: "Info perusahaan & aplikasi di docProps/app.xml" });
    }
  }
  return traces;
}

/* Ekstrak prompt AI dari PNG tEXt/iTXt (parameters, prompt, Description, Comment)
   atau JPEG COM/XMP tanpa network. Maks 600 karakter agar ringkas dan cepat. */
function extractPromptHint(b: Uint8Array, mime: string): string | null {
  const dec = new TextDecoder("utf-8", { fatal: false });
  if (mime === "image/png" && b.length >= 8 && b[0] === 0x89 && b[1] === 0x50) {
    let p = 8;
    while (p + 12 <= b.length) {
      const len = b[p] * 0x1000000 + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3];
      if (len < 0 || p + 12 + len > b.length) break;
      const type = ascii(b, p + 4, 4);
      if (type === "tEXt" || type === "iTXt") {
        const chunk = b.subarray(p + 8, p + 8 + Math.min(len, 4096));
        const nul = chunk.indexOf(0);
        if (nul > 0) {
          const kw = dec.decode(chunk.subarray(0, nul)).toLowerCase();
          if (/^(parameters|prompt|description|comment|workflow|positive|generation_data)$/.test(kw)) {
            let valBytes = chunk.subarray(nul + 1);
            if (type === "iTXt") {
              let idx = 2;
              const n1 = valBytes.indexOf(0, idx);
              if (n1 !== -1) {
                const n2 = valBytes.indexOf(0, n1 + 1);
                if (n2 !== -1) valBytes = valBytes.subarray(n2 + 1);
              }
            }
            const raw = dec.decode(valBytes).replace(/\0+/g, " ").trim();
            if (raw.length >= 8) {
              const cleaned = raw.replace(/^prompt\s*:\s*/i, "").replace(/\s+/g, " ").trim();
              return cleaned.slice(0, 600);
            }
          }
        }
      }
      if (type === "IEND") break;
      p += 12 + len;
    }
  }
  return null;
}

// Legacy compatibility metric only; not a safety probability.
function computePrivacyScore(traces: Trace[], credentials: Inspection["credentials"], aiHints: string[]): number {
  let score = 100;
  if (traces.some(t => t.kind === "gps")) score -= 35;
  if (credentials !== "not-seen") score -= 25;
  if (aiHints.length > 0) score -= 20;
  const metaKinds = new Set(traces.map(t => t.kind));
  if (metaKinds.has("exif")) score -= 12;
  if (metaKinds.has("xmp") || metaKinds.has("iptc")) score -= 10;
  if (metaKinds.has("pngtext")) score -= 12;
  if (metaKinds.has("comment") || metaKinds.has("time")) score -= 6;
  if (metaKinds.has("filename")) score -= 5;
  return Math.max(0, Math.min(100, score));
}

async function imageDimensions(blob: Blob, mime: string): Promise<Inspection["dimensions"]> {
  if (!mime.startsWith("image/") || mime === "image/svg+xml" || blob.size > 90 * 1024 * 1024) return null;
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const result = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return result;
  } catch { return null; }
}

export async function inspectFile(blob: Blob, name: string): Promise<Inspection> {
  const head = new Uint8Array(await blob.slice(0, HEADER_LIMIT).arrayBuffer());
  const mime = guessMime(head, name, blob.type);
  const limited = blob.size > HEADER_LIMIT;
  const traces =
    mime.startsWith("image/") && mime !== "image/svg+xml"
      ? await scanTraces(limited ? blob.slice(0, HEADER_LIMIT, mime) : blob)
      : scanNonImageTraces(head, mime);
  const filename = filenameTrace(name);
  if (filename) traces.push(filename);
  const marker = c2paMarker(head);
  const c2paSummary = marker.payload ? parseC2paSummary(marker.payload) : null;
  const promptHint = extractPromptHint(head, mime);
  const hints: string[] = [];
  for (const tr of traces) {
    if (/pngtext|xmp|iptc|exif|comment/i.test(tr.kind)
      && /openai|dall.?e|gpt.?image|gemini|imagen|nano.?banana|prompt|seed|midjourney|stable diffusion|comfyui|firefly|flux|grok|aurora|recraft|seedream|seedance|dreamina|ideogram|leonardo|sora|veo|runway|kling|luma|mai.?image|muse|qwen|wanx|wan.?[23]|fal\.ai|pixverse|hailuo|minimax|aigc|contentproducer|produceid/i.test(tr.detail))
      hints.push(tr.label);
  }
  if (promptHint && !hints.includes("Prompt AI")) hints.push("Prompt AI");
  if (c2paSummary?.sourceType === "ai" && !hints.includes("Klaim AI C2PA")) hints.push("Klaim AI C2PA");
  const risks: string[] = [];
  if (traces.some(x => x.kind === "gps")) risks.push("Lokasi GPS");
  if (traces.some(x => ["time", "filename"].includes(x.kind))) risks.push("Waktu atau nama file");
  if (traces.some(x => ["exif", "xmp", "iptc", "pngtext", "comment"].includes(x.kind))) risks.push("Informasi pembuatan");
  if (marker.status !== "not-seen") risks.push("Content Credentials");
  const privacyScore = computePrivacyScore(traces, marker.status, hints);
  return {
    name, size: blob.size, mime, dimensions: await imageDimensions(blob, mime),
    traces, aiHints: [...new Set(hints)], credentials: marker.status,
    credentialEvidence: marker.evidence, c2paSummary, limited, risks, privacyScore, promptHint,
  };
}

export function integrityOf(original: Inspection, result: Inspection, lossless: boolean): Integrity {
  const resolution = !original.mime.startsWith("image/") ? "not-applicable" :
    !original.dimensions || !result.dimensions ? "unverified" :
      original.dimensions.width === result.dimensions.width &&
      original.dimensions.height === result.dimensions.height ? "same" : "changed";
  return {
    originalSize: original.size, resultSize: result.size, resolution,
    bytes: lossless ? "pixel-data-preserved" : "reencoded-or-unknown",
    mimeChange: original.mime !== result.mime,
    remaining: result.traces.filter(x => x.kind !== "filename").length,
  };
}

export type DetectionVerdict = "ai-detected" | "camera-c2pa" | "metadata-only" | "clean";

/**
 * Determine clear, honest AI vs metadata verdict for a file before cleaning.
 * Authentic camera C2PA (digitalCapture) is never misclassified as AI-generated.
 */
export function computeAiVerdict(
  scan: { hasAI: boolean; found: string[]; types: string[] } | null,
  inspection: Inspection | null,
): DetectionVerdict {
  if (!inspection || inspection.limited) return "metadata-only";
  const hasAiC2pa = inspection.c2paSummary?.sourceType === "ai";
  const hasAiHints = (inspection?.aiHints.length ?? 0) > 0;
  if (scan?.hasAI || hasAiC2pa || hasAiHints) {
    return "ai-detected";
  }
  if (inspection?.c2paSummary?.sourceType === "camera") {
    return "camera-c2pa";
  }
  const nonFilenameTraces = inspection
    ? inspection.traces.filter(t => t.kind !== "filename").length
    : 0;
  const hasCredentials = inspection ? inspection.credentials !== "not-seen" : false;
  const hasMetaTypes = (scan?.types.length ?? 0) > 0;
  if (nonFilenameTraces > 0 || hasCredentials || hasMetaTypes) {
    return "metadata-only";
  }
  return "clean";
}

/**
 * Skip unnecessary image re-processing when file is already clean and user has not
 * requested format conversion, target size compression, deep re-encode, or HEIC decoding.
 */
export function shouldSkipImageCleaning(
  verdict: DetectionVerdict,
  isHeic: boolean,
  opts: { profile: string; format: string; targetSizeKB: number },
): boolean {
  if (verdict !== "clean") return false;
  if (isHeic) return false;
  if (opts.profile === "deep") return false;
  if (opts.format !== "same") return false;
  if (opts.targetSizeKB > 0) return false;
  return true;
}
