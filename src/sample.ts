/* File contoh — digenerate DI RUNTIME 100% lokal di browser (tanpa file biner tambahan di repo).
   Mencakup foto berlabel AI + C2PA, PDF rahasia ber-metadata, Office DOCX internal,
   dan Audio WAV playable dengan LIST/INFO + C2PA agar semua alat bisa langsung dicoba 1-klik. */

var CRC_TABLE: number[] | null = null;
function crc32(bytes: Uint8Array): number {
  if (!CRC_TABLE) {
    CRC_TABLE = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  var crc = 0xffffffff;
  for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(typeStr: string, data: Uint8Array): Uint8Array {
  var enc = new TextEncoder();
  var type = enc.encode(typeStr);
  var out = new Uint8Array(12 + data.length);
  var dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(type, 4);
  out.set(data, 8);
  var crcIn = new Uint8Array(4 + data.length);
  crcIn.set(type, 0);
  crcIn.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcIn));
  return out;
}

function textChunk(keyword: string, value: string): Uint8Array {
  var enc = new TextEncoder();
  var kw = enc.encode(keyword);
  var val = enc.encode(value);
  var data = new Uint8Array(kw.length + 1 + val.length);
  data.set(kw, 0);
  data[kw.length] = 0;
  data.set(val, kw.length + 1);
  return pngChunk("tEXt", data);
}

/* Sisipkan chunk tepat setelah IHDR (chunk pertama PNG). */
function injectChunks(png: ArrayBuffer, chunks: Uint8Array[]): ArrayBuffer {
  var bytes = new Uint8Array(png);
  var ihdrEnd = 8 + 25;
  var extra = 0;
  chunks.forEach(function (c) { extra += c.length; });
  var out = new Uint8Array(bytes.length + extra);
  out.set(bytes.subarray(0, ihdrEnd), 0);
  var off = ihdrEnd;
  chunks.forEach(function (c) { out.set(c, off); off += c.length; });
  out.set(bytes.subarray(ihdrEnd), off);
  return out.buffer;
}

function drawSample(): Promise<Blob> {
  return new Promise(function (resolve, reject) {
    var W = 800, H = 600;
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    var x = cv.getContext("2d");
    if (!x) { reject(new Error("canvas tidak tersedia")); return; }
    const ctx = x;
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#7FB2E8");
    sky.addColorStop(0.55, "#F6C98B");
    sky.addColorStop(1, "#F2A65E");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#FFF3D6";
    ctx.beginPath(); ctx.arc(590, 170, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,243,214,.35)";
    ctx.beginPath(); ctx.arc(590, 170, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7A9B6D";
    ctx.beginPath(); ctx.moveTo(0, 420); ctx.bezierCurveTo(180, 330, 380, 460, 800, 380); ctx.lineTo(800, 600); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#4E7A45";
    ctx.beginPath(); ctx.moveTo(0, 500); ctx.bezierCurveTo(220, 420, 520, 540, 800, 470); ctx.lineTo(800, 600); ctx.lineTo(0, 600); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#2F5D33";
    [[150, 470], [640, 500], [330, 520]].forEach(function (p) {
      ctx.fillRect(p[0] - 4, p[1], 8, 42);
      ctx.beginPath(); ctx.arc(p[0], p[1] - 18, 34, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = "rgba(40,40,40,.75)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    [[240, 150], [300, 120], [350, 165]].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(p[0] - 12, p[1]); ctx.quadraticCurveTo(p[0] - 4, p[1] - 9, p[0], p[1]); ctx.quadraticCurveTo(p[0] + 4, p[1] - 9, p[0] + 12, p[1]); ctx.stroke();
    });
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "600 26px system-ui, sans-serif";
    ctx.fillText("Foto contoh — senja di bukit", 28, H - 30);
    cv.toBlob(function (b) {
      if (b) resolve(b);
      else reject(new Error("gagal membuat PNG contoh"));
    }, "image/png");
  });
}

interface SampleSpec {
  src: string;
  fileName: string;
  software: string;
  prompt: string;
  c2paClaim?: string;
}

const SAMPLES: SampleSpec[] = [
  {
    src: "/assets/samples/portrait-studio.webp",
    fileName: "contoh-potret-studio.png",
    software: "OpenAI DALL·E",
    prompt: "prompt: editorial studio portrait in golden window light, 50mm lens",
    c2paClaim: '{"claim_generator":"ChatGPT / OpenAI Image 2026","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia","actions":[{"action":"c2pa.created"},{"action":"c2pa.converted"}]}',
  },
  {
    src: "/assets/samples/matcha-cafe.webp",
    fileName: "contoh-produk-matcha.png",
    software: "Midjourney v6",
    prompt: "prompt: iced matcha latte and croissant on travertine stone --ar 4:3 --v 6",
  },
  {
    src: "/assets/samples/tokyo-rain.webp",
    fileName: "contoh-jalan-tokyo.png",
    software: "Google Gemini / Imagen",
    prompt: "prompt: rainy neon urban alley at night, teal and amber reflections, 35mm",
    c2paClaim: '{"claim_generator":"Google Gemini / Imagen 4","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia","actions":[{"action":"c2pa.created"}]}',
  },
  {
    src: "/assets/samples/bali-villa.webp",
    fileName: "contoh-vila-bali.png",
    software: "Adobe Firefly",
    prompt: "prompt: modern tropical minimalist villa with infinity pool at twilight",
    c2paClaim: '{"claim_generator":"Adobe Photoshop / Firefly 2026","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia","actions":[{"action":"c2pa.created"},{"action":"c2pa.color_adjustments"}]}',
  },
];

async function imageUrlToPng(url: string): Promise<Blob> {
  var res = await fetch(url);
  if (!res.ok) throw new Error("gagal memuat foto contoh");
  var srcBlob = await res.blob();
  var bmp = await createImageBitmap(srcBlob);
  var cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  var ctx = cv.getContext("2d");
  if (!ctx) {
    bmp.close();
    throw new Error("canvas tidak tersedia");
  }
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return await new Promise<Blob>(function (resolve, reject) {
    cv.toBlob(function (b) {
      if (b) resolve(b);
      else reject(new Error("gagal membuat PNG contoh"));
    }, "image/png");
  });
}

export async function makeSampleFile(index = 0): Promise<File> {
  var spec = SAMPLES[index] || SAMPLES[0];
  var blob: Blob;
  try {
    blob = await imageUrlToPng(spec.src);
  } catch (_e) {
    blob = await drawSample();
  }
  var buf = await blob.arrayBuffer();
  var chunks: Uint8Array[] = [
    textChunk("Software", spec.software),
    textChunk("parameters", spec.prompt),
  ];
  if (spec.c2paClaim) {
    chunks.push(pngChunk("caBX", new TextEncoder().encode(spec.c2paClaim)));
  }
  var labeled = injectChunks(buf, chunks);
  return new File([labeled], spec.fileName, { type: "image/png" });
}

export type SampleDocKind = "pdf" | "docx" | "wav";

function wavChunk(id: string, payload: Uint8Array): Uint8Array {
  const pad = payload.length % 2;
  const out = new Uint8Array(8 + payload.length + pad);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  dv.setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
}

/** Generate playable 1-second 440Hz WAV with LIST/INFO + C2PA metadata chunks. */
function buildSampleWav(): File {
  const sampleRate = 22050;
  const numSamples = sampleRate; // 1.0 sec
  const pcm = new Uint8Array(numSamples * 2);
  const pcmView = new DataView(pcm.buffer);
  for (let i = 0; i < numSamples; i++) {
    const env = Math.min(1, i / 1200) * Math.min(1, (numSamples - i) / 2400);
    const s = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.25 * env;
    pcmView.setInt16(i * 2, Math.round(s * 32767), true);
  }

  const fmtPayload = new Uint8Array(16);
  const fdv = new DataView(fmtPayload.buffer);
  fdv.setUint16(0, 1, true); // PCM
  fdv.setUint16(2, 1, true); // Mono
  fdv.setUint32(4, sampleRate, true);
  fdv.setUint32(8, sampleRate * 2, true);
  fdv.setUint16(12, 2, true);
  fdv.setUint16(14, 16, true);

  const enc = new TextEncoder();
  const listPayload = enc.encode("INFOIART\x0e\x00\x00\x00Studio Rahasia\x00\x00ISFT\x10\x00\x00\x00Voice Recorder 9\x00\x00");
  const c2paPayload = enc.encode(
    '{"claim_generator":"Voice Studio AI 2026","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia","actions":[{"action":"c2pa.created"}]}',
  );

  const fmtC = wavChunk("fmt ", fmtPayload);
  const listC = wavChunk("LIST", listPayload);
  const c2paC = wavChunk("C2PA", c2paPayload);
  const dataC = wavChunk("data", pcm);

  const bodySize = 4 + fmtC.length + listC.length + c2paC.length + dataC.length;
  const out = new Uint8Array(8 + bodySize);
  const dv = new DataView(out.buffer);
  out.set(enc.encode("RIFF"), 0);
  dv.setUint32(4, bodySize, true);
  out.set(enc.encode("WAVE"), 8);
  let off = 12;
  for (const c of [fmtC, listC, c2paC, dataC]) {
    out.set(c, off);
    off += c.length;
  }
  return new File([out], "contoh-rekaman-suara.wav", { type: "audio/wav" });
}

/** Generate valid 1-page PDF with Author/Creator/Producer/Title/Dates AND 1 annotation locally via lazy pdf-lib. */
async function buildSamplePdf(): Promise<File> {
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 420]);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await doc.embedFont(StandardFonts.Helvetica);

  page.drawText("Dokumen Contoh Sirna v2", { x: 48, y: 350, size: 22, font, color: rgb(0.08, 0.08, 0.08) });
  page.drawText("File ini memuat metadata Author/Creator/Producer serta 1 komentar/anotasi tersembunyi.", {
    x: 48,
    y: 315,
    size: 11.5,
    font: bodyFont,
    color: rgb(0.35, 0.34, 0.32),
  });
  page.drawText("Sirna menghapus metadata otomatis & menyediakan tombol 1-klik hapus anotasi.", {
    x: 48,
    y: 295,
    size: 11.5,
    font: bodyFont,
    color: rgb(0.35, 0.34, 0.32),
  });

  /* Embed 1 real PDF Text annotation so annotation warning & 1-click removal can be tested */
  const annot = doc.context.obj({
    Type: "Annot",
    Subtype: "Text",
    Rect: [48, 240, 72, 264],
    Contents: PDFString.of("Catatan internal: jangan kirim harga modal ke klien."),
    T: PDFString.of("Budi Santoso"),
  });
  const annotRef = doc.context.register(annot);
  page.node.set(PDFName.of("Annots"), doc.context.obj([annotRef]));

  doc.setTitle("Draft Kontrak Klien Rahasia");
  doc.setAuthor("Budi Santoso (Internal)");
  doc.setSubject("Lampiran Confidential 2026");
  doc.setCreator("Microsoft Word 365");
  doc.setProducer("macOS Quartz PDFContext");
  doc.setCreationDate(new Date("2026-10-14T09:30:00Z"));
  doc.setModificationDate(new Date("2026-11-28T16:45:00Z"));

  const bytes = await doc.save();
  return new File([bytes.buffer as ArrayBuffer], "contoh-kontrak-rahasia.pdf", {
    type: "application/pdf",
  });
}

/** Generate valid minimal DOCX with Author/Company + comments.xml + Track Changes author via lazy JSZip. */
async function buildSampleDocx(): Promise<File> {
  const mod = await import("jszip");
  const JSZip = mod.default;
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "docProps/core.xml",
    '<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"><dc:title>Laporan Internal Q4</dc:title><dc:creator>Rina Wijaya</dc:creator><cp:lastModifiedBy>Andi Pratama</cp:lastModifiedBy><cp:revision>7</cp:revision></cp:coreProperties>',
  );
  zip.file(
    "docProps/app.xml",
    '<?xml version="1.0" encoding="UTF-8"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application><Company>PT Contoh Nusantara Tbk</Company><Manager>Direktur Operasional</Manager></Properties>',
  );
  zip.file(
    "word/comments.xml",
    '<?xml version="1.0" encoding="UTF-8"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="Rina Wijaya"><w:p><w:r><w:t>Komentar internal sebelum revisi final.</w:t></w:r></w:p></w:comment></w:comments>',
  );
  zip.file(
    "word/document.xml",
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:ins w:id="1" w:author="Rina Wijaya"><w:r><w:t>Dokumen contoh DOCX dari Sirna v2 — 100% lokal.</w:t></w:r></w:ins></w:p></w:body></w:document>',
  );

  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  return new File([blob], "contoh-laporan-internal.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export async function makeSampleDocumentFile(kind: SampleDocKind): Promise<File> {
  if (kind === "pdf") return buildSamplePdf();
  if (kind === "docx") return buildSampleDocx();
  return buildSampleWav();
}

export type SampleRedactKind = "pii" | "qr";

/* Valid QR Version 1-L matrix encoding "SIRNA-DEMO-2026" (verified with jsQR) */
const DEMO_QR_ROWS = [
  "111111100100101111111",
  "100000100111001000001",
  "101110101100001011101",
  "101110100100001011101",
  "101110100011001011101",
  "100000100001001000001",
  "111111101010101111111",
  "000000001101100000000",
  "111011111110111000100",
  "110001010100100101110",
  "000110110110111111111",
  "011100010101000100001",
  "000001101000101111101",
  "000000001000101101000",
  "111111101010111110011",
  "100000101011100000001",
  "101110101010101100110",
  "101110100100101110110",
  "101110101100110010001",
  "100000101010010000010",
  "111111101101000010111",
];

/** Generate crisp high-contrast synthetic PNGs tailored for testing Auto-NIK/HP OCR and Auto-QR. */
export async function makeSampleRedactFile(kind: SampleRedactKind): Promise<File> {
  const W = 960;
  const H = 620;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia");

  /* Clean warm card background */
  ctx.fillStyle = "#FAF9F6";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E6E2D9";
  ctx.lineWidth = 3;
  ctx.fillRect(48, 48, W - 96, H - 96);
  ctx.strokeRect(48, 48, W - 96, H - 96);

  /* Header strip */
  ctx.fillStyle = "#141413";
  ctx.fillRect(48, 48, W - 96, 84);
  ctx.fillStyle = "#FAF9F6";
  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    kind === "pii" ? "CONTOH KARTU & DATA PRIBADI (FIKTIF)" : "CONTOH RESI PENGIRIMAN + QR (FIKTIF)",
    84,
    100,
  );

  if (kind === "pii") {
    ctx.fillStyle = "#63605A";
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.fillText("Gunakan tombol Auto-NIK/HP di panel kanan untuk sensor otomatis:", 84, 184);

    const rows = [
      ["NIK", "3171051203900001"],
      ["NO. HP", "081234567890"],
      ["EMAIL", "budi@contoh.id"],
      ["PLAT", "B 1234 ABC"],
    ];
    let y = 255;
    for (const [label, val] of rows) {
      ctx.fillStyle = "#63605A";
      ctx.font = "700 24px monospace";
      ctx.fillText(label, 84, y);
      ctx.fillStyle = "#141413";
      ctx.font = "700 34px monospace";
      ctx.fillText(val, 240, y);
      y += 82;
    }
  } else {
    ctx.fillStyle = "#63605A";
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.fillText("Gunakan Auto-QR atau Auto-NIK/HP di panel kanan:", 84, 184);

    ctx.fillStyle = "#141413";
    ctx.font = "700 26px system-ui, sans-serif";
    ctx.fillText("Penerima: Budi Santoso", 84, 255);
    ctx.font = "700 30px monospace";
    ctx.fillText("HP: 081298765432", 84, 315);
    ctx.font = "600 24px system-ui, sans-serif";
    ctx.fillStyle = "#63605A";
    ctx.fillText("Jl. Merdeka No. 10, Jakarta", 84, 370);
    ctx.fillText("Resi: SRN-2026-00991", 84, 420);

    /* Draw crisp 21x21 QR Code with 4-module quiet zone */
    const modSize = 10;
    const qrX = 610;
    const qrY = 210;
    const boxSize = (21 + 8) * modSize;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrX, qrY, boxSize, boxSize);
    ctx.strokeStyle = "#E6E2D9";
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX, qrY, boxSize, boxSize);

    ctx.fillStyle = "#141413";
    for (let r = 0; r < 21; r++) {
      for (let c = 0; c < 21; c++) {
        if (DEMO_QR_ROWS[r][c] === "1") {
          ctx.fillRect(qrX + (c + 4) * modSize, qrY + (r + 4) * modSize, modSize, modSize);
        }
      }
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    cv.toBlob(b => (b ? resolve(b) : reject(new Error("Gagal membuat gambar contoh"))), "image/png");
  });
  const ab = await blob.arrayBuffer();
  const tagged = injectChunks(ab, [textChunk("Comment", "Contoh uji Sensor Privasi Sirna v2")]);
  return new File(
    [tagged],
    kind === "pii" ? "contoh-kartu-nik-hp.png" : "contoh-resi-paket-qr.png",
    { type: "image/png" },
  );
}
