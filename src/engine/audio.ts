/* Sirna v2 — 100% browser-local lossless metadata scrubber for MP3, WAV, and M4A audio.
   Zero external dependencies, zero re-encoding. */

export interface AudioMetaItem {
  label: string;
  detail: string;
}

export interface AudioCleanResult {
  blob: Blob;
  mime: string;
  format: "mp3" | "wav" | "m4a" | "flac";
  removedTags: string[];
  lossless: boolean;
  note?: string;
}

function ascii(b: Uint8Array, off: number, len: number): string {
  let out = "";
  const end = Math.min(b.length, off + len);
  for (let i = off; i < end; i++) {
    const c = b[i];
    out += c >= 32 && c < 127 ? String.fromCharCode(c) : " ";
  }
  return out;
}

function u32be(b: Uint8Array, off: number): number {
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

function u32le(b: Uint8Array, off: number): number {
  return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
}

function writeU32be(b: Uint8Array, off: number, val: number): void {
  b[off] = (val >>> 24) & 0xff;
  b[off + 1] = (val >>> 16) & 0xff;
  b[off + 2] = (val >>> 8) & 0xff;
  b[off + 3] = val & 0xff;
}

function writeU32le(b: Uint8Array, off: number, val: number): void {
  b[off] = val & 0xff;
  b[off + 1] = (val >>> 8) & 0xff;
  b[off + 2] = (val >>> 16) & 0xff;
  b[off + 3] = (val >>> 24) & 0xff;
}

function sniffAudioFormat(b: Uint8Array, name: string, mime: string): "mp3" | "wav" | "m4a" | "flac" {
  if (b.length >= 4 && ascii(b, 0, 4) === "fLaC") return "flac";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return "wav";
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") return "m4a";
  if (b.length >= 3 && ascii(b, 0, 3) === "ID3") return "mp3";
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "mp3";
  if (/\.flac$/i.test(name) || /flac/i.test(mime)) return "flac";
  if (/\.wav$/i.test(name) || /wav/i.test(mime)) return "wav";
  if (/\.m4a$/i.test(name) || /mp4|m4a|aac/i.test(mime)) return "m4a";
  return "mp3";
}

/** Losslessly strip Vorbis comments, cover art (PICTURE), APPLICATION, PADDING & CUESHEET blocks from FLAC. */
export function stripFlacMeta(bytes: Uint8Array): { out: Uint8Array; removed: string[] } {
  if (bytes.length < 8 || ascii(bytes, 0, 4) !== "fLaC") {
    throw new Error("File FLAC tidak valid atau rusak.");
  }
  const keptBlocks: Uint8Array[] = [];
  const removed: string[] = [];
  let pos = 4;
  let reachedLast = false;

  while (pos + 4 <= bytes.length && !reachedLast) {
    const hdr = bytes[pos];
    const isLast = (hdr & 0x80) !== 0;
    const blockType = hdr & 0x7f;
    const len = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
    const total = 4 + len;
    if (pos + total > bytes.length) {
      throw new Error("Struktur metadata FLAC tidak valid.");
    }
    if (blockType === 0 || blockType === 3) {
      const copy = new Uint8Array(bytes.subarray(pos, pos + total));
      copy[0] = blockType; // clear isLast for now; set on final kept block below
      keptBlocks.push(copy);
    } else {
      const label =
        blockType === 4
          ? "Vorbis Comment"
          : blockType === 6
            ? "Cover Art (Picture)"
            : blockType === 2
              ? "Application Block"
              : blockType === 5
                ? "Cuesheet"
                : "Padding";
      removed.push(label);
    }
    pos += total;
    if (isLast) reachedLast = true;
  }

  if (keptBlocks.length === 0) {
    throw new Error("File FLAC tidak memiliki blok STREAMINFO.");
  }
  keptBlocks[keptBlocks.length - 1][0] |= 0x80;

  const frames = bytes.subarray(pos);
  let total = 4 + frames.length;
  for (const b of keptBlocks) total += b.length;
  const out = new Uint8Array(total);
  out.set([0x66, 0x4c, 0x61, 0x43], 0); // fLaC
  let off = 4;
  for (const b of keptBlocks) {
    out.set(b, off);
    off += b.length;
  }
  out.set(frames, off);
  return { out, removed: [...new Set(removed)] };
}

/** Strip ID3v2 (head), ID3v1 (tail 128B), and APEv2 (tail) from MP3 without re-encoding frames. */
export function stripMp3Meta(bytes: Uint8Array): { out: Uint8Array; removed: string[] } {
  let start = 0;
  let end = bytes.length;
  const removed: string[] = [];

  /* ID3v2 header(s) at start */
  while (start + 10 <= end && bytes[start] === 0x49 && bytes[start + 1] === 0x44 && bytes[start + 2] === 0x33) {
    const flags = bytes[start + 5];
    const size =
      ((bytes[start + 6] & 0x7f) << 21) |
      ((bytes[start + 7] & 0x7f) << 14) |
      ((bytes[start + 8] & 0x7f) << 7) |
      (bytes[start + 9] & 0x7f);
    const footer = (flags & 0x10) ? 10 : 0;
    const total = 10 + size + footer;
    if (total <= 10 || start + total > end) break;
    removed.push("ID3v2");
    start += total;
  }

  /* ID3v1 tag at tail (128 bytes starting with 'TAG') */
  if (end - start >= 128 && bytes[end - 128] === 0x54 && bytes[end - 127] === 0x41 && bytes[end - 126] === 0x47) {
    removed.push("ID3v1");
    end -= 128;
  }

  /* APEv2 tag at tail ('APETAGEX' footer = 32 bytes) */
  if (end - start >= 32 && ascii(bytes, end - 32, 8) === "APETAGEX") {
    const apeSize = u32le(bytes, end - 20);
    const apeFlags = u32le(bytes, end - 12);
    const hasHeader = (apeFlags & 0x80000000) !== 0;
    const total = apeSize + (hasHeader ? 32 : 0);
    if (total >= 32 && end - total >= start) {
      removed.push("APEv2");
      end -= total;
    }
  }

  return { out: bytes.slice(start, end), removed: [...new Set(removed)] };
}

/** Strip non-essential metadata chunks from WAV (LIST/INFO, id3, iXML, bext, _PMX/XMP, C2PA/JUMB). */
export function stripWavMeta(bytes: Uint8Array): { out: Uint8Array; removed: string[] } {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WAVE") {
    throw new Error("File WAV tidak valid atau rusak.");
  }
  const KEEP = new Set(["fmt ", "data", "fact", "cue ", "smpl", "slnt"]);
  const chunks: Uint8Array[] = [];
  const removed: string[] = [];
  let pos = 12;

  while (pos + 8 <= bytes.length) {
    const id = ascii(bytes, pos, 4);
    const len = u32le(bytes, pos + 4);
    const padded = len + (len % 2);
    if (pos + 8 + len > bytes.length) break;
    const total = Math.min(bytes.length - pos, 8 + padded);
    if (KEEP.has(id)) {
      chunks.push(bytes.subarray(pos, pos + total));
    } else {
      const label =
        id === "LIST" ? "RIFF LIST/INFO" :
        id.toLowerCase() === "id3 " ? "ID3" :
        id === "_PMX" ? "XMP" :
        id === "C2PA" || id === "JUMB" ? "C2PA" :
        id.trim() || "Chunk metadata";
      removed.push(label);
    }
    pos += total;
  }

  let bodySize = 4; // 'WAVE'
  for (const c of chunks) bodySize += c.length;
  const out = new Uint8Array(8 + bodySize);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  writeU32le(out, 4, bodySize);
  out.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
  let off = 12;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return { out, removed: [...new Set(removed)] };
}

/** Patch stco/co64 chunk offsets inside a moov box when bytes before mdat shift by delta. */
function shiftMoovChunkOffsets(box: Uint8Array, delta: number): void {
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
      const type = ascii(box, p + 4, 4);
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

/** Rebuild moov atom without udta/meta/uuid children and return byte size reduction. */
function stripMoovChildren(moov: Uint8Array, hdrLen: number, removed: string[]): Uint8Array {
  const kept: Uint8Array[] = [];
  let p = hdrLen;
  while (p + 8 <= moov.length) {
    let size = u32be(moov, p);
    let childHdr = 8;
    if (size === 1 && p + 16 <= moov.length) {
      const dv64 = new DataView(moov.buffer, moov.byteOffset + p, 16);
      size = Number(dv64.getBigUint64(8));
      childHdr = 16;
    } else if (size === 0) {
      size = moov.length - p;
    }
    if (size < childHdr || p + size > moov.length) {
      return moov.slice();
    }
    const type = ascii(moov, p + 4, 4);
    if (type === "udta" || type === "meta" || type === "uuid") {
      removed.push(type === "uuid" ? "C2PA/UUID" : `Atom ${type}`);
    } else {
      kept.push(moov.subarray(p, p + size));
    }
    p += size;
  }
  let total = 8;
  for (const k of kept) total += k.length;
  const out = new Uint8Array(total);
  writeU32be(out, 0, total);
  out.set([0x6d, 0x6f, 0x6f, 0x76], 4); // moov
  let off = 8;
  for (const k of kept) {
    out.set(k, off);
    off += k.length;
  }
  return out;
}

/** Strip top-level & moov metadata atoms (meta, udta, uuid) from M4A with safe stco/co64 offset adjustment. */
export function stripM4aMeta(bytes: Uint8Array): { out: Uint8Array; removed: string[] } {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== "ftyp") {
    throw new Error("File M4A tidak valid atau rusak.");
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const atoms: Array<{ type: string; origOffset: number; data: Uint8Array }> = [];
  const removed: string[] = [];
  let pos = 0;

  while (pos + 8 <= bytes.length) {
    let size = u32be(bytes, pos);
    const type = ascii(bytes, pos + 4, 4);
    let hdrLen = 8;
    if (size === 1 && pos + 16 <= bytes.length) {
      size = Number(dv.getBigUint64(pos + 8));
      hdrLen = 16;
    } else if (size === 0) {
      size = bytes.length - pos;
    }
    if (size < hdrLen || pos + size > bytes.length) {
      throw new Error("Struktur atom M4A tidak valid.");
    }
    if (type === "uuid" || type === "meta" || type === "udta") {
      removed.push(type === "uuid" ? "C2PA/UUID" : `Atom ${type}`);
    } else if (type === "moov") {
      atoms.push({ type, origOffset: pos, data: stripMoovChildren(bytes.subarray(pos, pos + size), hdrLen, removed) });
    } else {
      atoms.push({ type, origOffset: pos, data: bytes.subarray(pos, pos + size) });
    }
    pos += size;
  }

  /* Compute mdat offset shift so playback stays 100% intact */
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
      shiftMoovChunkOffsets(a.data, mdatDelta);
    }
  }

  let total = 0;
  for (const a of atoms) total += a.data.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of atoms) {
    out.set(a.data, off);
    off += a.data.length;
  }
  return { out, removed: [...new Set(removed)] };
}

export async function inspectAudioTags(blob: Blob, name: string): Promise<AudioMetaItem[]> {
  const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 256 * 1024)).arrayBuffer());
  const tail =
    blob.size > 256
      ? new Uint8Array(await blob.slice(Math.max(0, blob.size - 256)).arrayBuffer())
      : head;
  const fmt = sniffAudioFormat(head, name, blob.type);
  const found: AudioMetaItem[] = [];

  if (fmt === "mp3") {
    if (head.length >= 10 && ascii(head, 0, 3) === "ID3") {
      found.push({ label: "Tag ID3v2", detail: `Versi 2.${head[3]}.${head[4]} (judul, artis, komentar, atau cover)` });
    }
    if (tail.length >= 128 && ascii(tail, tail.length - 128, 3) === "TAG") {
      found.push({ label: "Tag ID3v1", detail: "Blok metadata 128 byte di akhir file MP3" });
    }
    if (tail.length >= 32 && ascii(tail, tail.length - 32, 8) === "APETAGEX") {
      found.push({ label: "Tag APEv2", detail: "Metadata tambahan di akhir file audio" });
    }
  } else if (fmt === "wav") {
    let p = 12;
    while (p + 8 <= head.length) {
      const id = ascii(head, p, 4);
      const len = u32le(head, p + 4);
      if (id === "LIST") found.push({ label: "WAV LIST/INFO", detail: "Informasi pembuat / software / tanggal" });
      else if (id.toLowerCase() === "id3 ") found.push({ label: "WAV ID3", detail: "Tag ID3 tertanam di file WAV" });
      else if (id === "bext" || id === "iXML") found.push({ label: `WAV ${id}`, detail: "Metadata broadcast / perangkat rekam" });
      else if (id === "C2PA" || id === "JUMB") found.push({ label: "C2PA Audio", detail: "Wadah Content Credentials tertanam" });
      else if (id === "_PMX") found.push({ label: "WAV XMP", detail: "Metadata Adobe XMP tertanam" });
      if (len < 0 || p + 8 + len > head.length) break;
      p += 8 + len + (len % 2);
    }
  } else if (fmt === "flac") {
    let p = 4;
    let last = false;
    while (p + 4 <= head.length && !last) {
      const hdr = head[p];
      last = (hdr & 0x80) !== 0;
      const bt = hdr & 0x7f;
      const len = (head[p + 1] << 16) | (head[p + 2] << 8) | head[p + 3];
      if (bt === 4) found.push({ label: "FLAC Vorbis Comment", detail: "Tag artis, judul, komentar, atau perangkat rekam" });
      else if (bt === 6) found.push({ label: "FLAC Picture", detail: "Gambar cover tertanam di header FLAC" });
      else if (bt === 2) found.push({ label: "FLAC Application", detail: "Blok metadata aplikasi di header FLAC" });
      if (p + 4 + len > head.length) break;
      p += 4 + len;
    }
  } else if (fmt === "m4a") {
    const text = ascii(head, 0, head.length).toLowerCase();
    if (text.includes("udta") || text.includes("meta") || text.includes("ilst")) {
      found.push({ label: "Atom Metadata M4A", detail: "Tag iTunes / perangkat rekam (udta / meta)" });
    }
    if (text.includes("c2pa") || text.includes("jumb")) {
      found.push({ label: "C2PA Audio", detail: "Wadah Content Credentials tertanam" });
    }
  }

  return found;
}

export async function cleanAudioBlob(file: File): Promise<AudioCleanResult> {
  const MAX_AUDIO_BYTES = 120 * 1024 * 1024;
  if (file.size > MAX_AUDIO_BYTES) {
    throw new Error("File audio terlalu besar untuk diproses di memori browser (maks ~120 MB).");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffAudioFormat(bytes, file.name, file.type);

  if (format === "mp3") {
    const { out, removed } = stripMp3Meta(bytes);
    const mime = "audio/mpeg";
    return {
      blob: new Blob([out.buffer as ArrayBuffer], { type: mime }),
      mime,
      format,
      removedTags: removed,
      lossless: true,
      note: removed.length
        ? `Tag ${removed.join(", ")} dihapus tanpa re-encode audio.`
        : "Tidak ada tag ID3/APE yang ditemukan; audio tetap utuh.",
    };
  }

  if (format === "wav") {
    const { out, removed } = stripWavMeta(bytes);
    const mime = "audio/wav";
    return {
      blob: new Blob([out.buffer as ArrayBuffer], { type: mime }),
      mime,
      format,
      removedTags: removed,
      lossless: true,
      note: removed.length
        ? `Chunk ${removed.join(", ")} dihapus tanpa re-encode PCM.`
        : "WAV sudah bersih dari chunk metadata.",
    };
  }

  if (format === "flac") {
    const { out, removed } = stripFlacMeta(bytes);
    const mime = "audio/flac";
    return {
      blob: new Blob([out.buffer as ArrayBuffer], { type: mime }),
      mime,
      format,
      removedTags: removed,
      lossless: true,
      note: removed.length
        ? `Blok ${removed.join(", ")} dihapus secara lossless dari FLAC.`
        : "FLAC sudah bersih dari Vorbis comment & cover art.",
    };
  }

  const { out, removed } = stripM4aMeta(bytes);
  const mime = "audio/mp4";
  return {
    blob: new Blob([out.buffer as ArrayBuffer], { type: mime }),
    mime,
    format,
    removedTags: removed,
    lossless: true,
    note: removed.length
      ? `${removed.join(", ")} dihapus secara lossless.`
      : "Tidak ada atom metadata tambahan yang ditemukan.",
  };
}

function encodeAudioBufferToWav(buffer: AudioBuffer, addFloorDither = false): Blob {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const dataSize = length * numCh * bytesPerSample;
  const out = new Uint8Array(44 + dataSize);
  const dv = new DataView(out.buffer);
  const enc = new TextEncoder();

  out.set(enc.encode("RIFF"), 0);
  dv.setUint32(4, 36 + dataSize, true);
  out.set(enc.encode("WAVE"), 8);
  out.set(enc.encode("fmt "), 12);
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, numCh, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * numCh * bytesPerSample, true);
  dv.setUint16(32, numCh * bytesPerSample, true);
  dv.setUint16(34, 16, true);
  out.set(enc.encode("data"), 36);
  dv.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c));
  let off = 44;
  let ditherSeed = 0x51f23a9b;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = channels[c][i];
      if (addFloorDither) {
        ditherSeed ^= ditherSeed << 13;
        ditherSeed ^= ditherSeed >>> 17;
        ditherSeed ^= ditherSeed << 5;
        s += ((ditherSeed & 0xffff) / 0xffff - 0.5) * 0.0008; // ~-68 dBFS micro-dither
      }
      s = Math.max(-1, Math.min(1, s));
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([out.buffer as ArrayBuffer], { type: "audio/wav" });
}

/**
 * 100% browser-local voice privacy disguise (0 KB dependencies via Web Audio OfflineAudioContext).
 * Chains pitch shift + 95Hz sub-bass cut + dual formant shaping + 15.5kHz ultrasonic cut + floor dither,
 * outputting a metadata-free WAV.
 */
export async function anonymizeVoiceWav(blob: Blob, semitones = -3.2): Promise<Blob> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx || typeof OfflineAudioContext === "undefined") {
    throw new Error("Web Audio API tidak tersedia di browser ini.");
  }
  const tmpCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await tmpCtx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    await tmpCtx.close();
  }

  const rate = Math.pow(2, semitones / 12);
  const outLength = Math.max(1, Math.ceil(decoded.length / rate));
  const offline = new OfflineAudioContext(
    Math.min(2, decoded.numberOfChannels),
    outLength,
    decoded.sampleRate,
  );

  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.playbackRate.value = rate;

  const hp = offline.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 95;

  const formantLow = offline.createBiquadFilter();
  formantLow.type = "peaking";
  formantLow.frequency.value = 1150;
  formantLow.Q.value = 1.25;
  formantLow.gain.value = -5;

  const formantHigh = offline.createBiquadFilter();
  formantHigh.type = "peaking";
  formantHigh.frequency.value = 2600;
  formantHigh.Q.value = 1.4;
  formantHigh.gain.value = 3.5;

  const lp = offline.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = Math.min(15500, Math.floor(decoded.sampleRate * 0.45));

  src.connect(hp);
  hp.connect(formantLow);
  formantLow.connect(formantHigh);
  formantHigh.connect(lp);
  lp.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered, true);
}
