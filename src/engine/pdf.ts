/* Sirna v2 — 100% browser-local PDF metadata scrubber (lazy-loaded pdf-lib).
   Strips Author, Creator, Producer, Title, Subject, Keywords, Dates, and XMP /Metadata stream,
   plus warns about annotations / embedded attachments. */

export interface PdfMetaSummary {
  pageCount: number;
  fields: Array<{ key: string; value: string }>;
  hasXmp: boolean;
  annotationCount: number;
  hasEmbeddedFiles: boolean;
}

export interface PdfCleanResult {
  blob: Blob;
  mime: string;
  removedFields: string[];
  summary: PdfMetaSummary;
  lossless: boolean;
  note: string;
}

const MAX_PDF_BYTES = 80 * 1024 * 1024;

export async function cleanPdfBlob(
  file: Blob,
  opts: { stripAnnotations?: boolean } = {},
): Promise<PdfCleanResult> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("File PDF terlalu besar untuk diproses di memori browser (maks ~80 MB).");
  }

  const { PDFDocument, PDFName, PDFArray, PDFDict } = await import("pdf-lib");
  const ab = await file.arrayBuffer();

  let doc: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    doc = await PDFDocument.load(ab, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch {
    throw new Error("PDF terenkripsi kata sandi atau rusak sehingga tidak dapat dibersihkan secara lokal.");
  }

  const fields: Array<{ key: string; value: string }> = [];
  const removedFields: string[] = [];

  const title = doc.getTitle();
  if (title) { fields.push({ key: "Judul", value: title }); removedFields.push("Title"); }
  const author = doc.getAuthor();
  if (author) { fields.push({ key: "Author", value: author }); removedFields.push("Author"); }
  const subject = doc.getSubject();
  if (subject) { fields.push({ key: "Subjek", value: subject }); removedFields.push("Subject"); }
  const keywords = doc.getKeywords();
  if (keywords) { fields.push({ key: "Keywords", value: keywords }); removedFields.push("Keywords"); }
  const creator = doc.getCreator();
  if (creator) { fields.push({ key: "Creator", value: creator }); removedFields.push("Creator"); }
  const producer = doc.getProducer();
  if (producer) { fields.push({ key: "Producer", value: producer }); removedFields.push("Producer"); }

  try {
    const cDate = doc.getCreationDate();
    if (cDate) { fields.push({ key: "CreationDate", value: cDate.toISOString() }); removedFields.push("CreationDate"); }
  } catch { /* ignore invalid date */ }
  try {
    const mDate = doc.getModificationDate();
    if (mDate) { fields.push({ key: "ModDate", value: mDate.toISOString() }); removedFields.push("ModDate"); }
  } catch { /* ignore invalid date */ }

  /* Detect & remove XMP /Metadata stream on catalog */
  const metaKey = PDFName.of("Metadata");
  const hasXmp = doc.catalog.has(metaKey);
  if (hasXmp) {
    doc.catalog.delete(metaKey);
    removedFields.push("XMP");
  }

  /* Strip hidden scripts, editor PieceInfo, and catalog actions */
  for (const [k, label] of [
    ["OpenAction", "Action/Script"],
    ["AA", "Action/Script"],
    ["PieceInfo", "PieceInfo"],
    ["SpiderInfo", "SpiderInfo"],
  ] as const) {
    const kn = PDFName.of(k);
    if (doc.catalog.has(kn)) {
      doc.catalog.delete(kn);
      removedFields.push(label);
    }
  }

  /* Detect & strip annotations, per-page XMP, page AA, and page PieceInfo */
  let annotationCount = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of("Annots"));
    if (annots instanceof PDFArray) {
      const sz = annots.size();
      if (opts.stripAnnotations && sz > 0) {
        page.node.delete(PDFName.of("Annots"));
        removedFields.push("Anotasi PDF");
      } else {
        annotationCount += sz;
      }
    }
    if (page.node.has(metaKey)) {
      page.node.delete(metaKey);
      removedFields.push("Page XMP");
    }
    if (page.node.has(PDFName.of("PieceInfo"))) {
      page.node.delete(PDFName.of("PieceInfo"));
      removedFields.push("PieceInfo");
    }
    if (page.node.has(PDFName.of("AA"))) {
      page.node.delete(PDFName.of("AA"));
      removedFields.push("Action/Script");
    }
  }

  /* Strip EmbeddedFiles & embedded JavaScript names from catalog Names dict */
  const namesDict = doc.catalog.lookup(PDFName.of("Names"));
  if (namesDict instanceof PDFDict) {
    if (namesDict.has(PDFName.of("EmbeddedFiles"))) {
      namesDict.delete(PDFName.of("EmbeddedFiles"));
      removedFields.push("EmbeddedFiles");
    }
    if (namesDict.has(PDFName.of("JavaScript"))) {
      namesDict.delete(PDFName.of("JavaScript"));
      removedFields.push("JavaScript");
    }
    if (namesDict.keys().length === 0) {
      doc.catalog.delete(PDFName.of("Names"));
    }
  }
  const hasEmbeddedFiles = false;

  /* Wipe standard Info dictionary entries */
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer("");
  const epoch = new Date(0);
  doc.setCreationDate(epoch);
  doc.setModificationDate(epoch);

  /* Delete raw Info keys and detach Info & document ID pair from trailer */
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookup(infoRef);
    if (infoDict instanceof PDFDict) {
      for (const k of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"]) {
        infoDict.delete(PDFName.of(k));
      }
    }
    doc.context.trailerInfo.Info = undefined;
  }
  if (doc.context.trailerInfo.ID) {
    doc.context.trailerInfo.ID = undefined;
    removedFields.push("Document ID");
  } else {
    doc.context.trailerInfo.ID = undefined;
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const pageCount = doc.getPageCount();
  const uniqueRemoved = [...new Set(removedFields)];

  let note = uniqueRemoved.length
    ? `${uniqueRemoved.length} bidang metadata PDF (${uniqueRemoved.join(", ")}) dihapus secara lokal.`
    : "Metadata standar PDF sudah bersih.";
  if (annotationCount > 0) {
    note += ` Perhatian: terdeteksi ${annotationCount} anotasi/komentar di dalam halaman PDF.`;
  }

  return {
    blob,
    mime: "application/pdf",
    removedFields: uniqueRemoved,
    summary: { pageCount, fields, hasXmp, annotationCount, hasEmbeddedFiles },
    lossless: true,
    note,
  };
}

function wipePdfMetadata(
  doc: Awaited<ReturnType<(typeof import("pdf-lib"))["PDFDocument"]["create"]>>,
  PDFName: (typeof import("pdf-lib"))["PDFName"],
  PDFDict: (typeof import("pdf-lib"))["PDFDict"],
) {
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer("");
  const epoch = new Date(0);
  doc.setCreationDate(epoch);
  doc.setModificationDate(epoch);
  for (const k of ["Metadata", "OpenAction", "AA", "PieceInfo", "SpiderInfo"]) {
    const kn = PDFName.of(k);
    if (doc.catalog.has(kn)) doc.catalog.delete(kn);
  }
  const namesDict = doc.catalog.lookup(PDFName.of("Names"));
  if (namesDict instanceof PDFDict) {
    namesDict.delete(PDFName.of("EmbeddedFiles"));
    namesDict.delete(PDFName.of("JavaScript"));
    if (namesDict.keys().length === 0) {
      doc.catalog.delete(PDFName.of("Names"));
    }
  }
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of("Metadata"));
    page.node.delete(PDFName.of("PieceInfo"));
    page.node.delete(PDFName.of("AA"));
  }
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookup(infoRef);
    if (infoDict instanceof PDFDict) {
      for (const k of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"]) {
        infoDict.delete(PDFName.of(k));
      }
    }
    doc.context.trailerInfo.Info = undefined;
  }
  doc.context.trailerInfo.ID = undefined;
}

/** Stamp a diagonal anti-misuse verification watermark across every page of a PDF (100% local, 0 metadata). */
export async function addWatermarkToPdfBlob(
  file: Blob,
  text: string,
  opacity = 0.28,
): Promise<{ blob: Blob; mime: string; pageCount: number; note: string }> {
  const cleanText = text.trim();
  if (!cleanText) throw new Error("Teks watermark tidak boleh kosong.");
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("File PDF terlalu besar untuk diproses di memori browser (maks ~80 MB).");
  }
  const { PDFDocument, PDFName, PDFDict, StandardFonts, degrees, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false, updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const safeAscii = cleanText.replace(/[^\x20-\x7E]/g, "-");
  const pages = doc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    const fontSize = Math.max(14, Math.min(28, Math.round(Math.min(width, height) * 0.032)));
    const textWidth = font.widthOfTextAtSize(safeAscii, fontSize);
    const stepX = Math.max(textWidth + 70, width * 0.62);
    const stepY = Math.max(fontSize * 5.2, height * 0.26);
    for (let y = -height * 0.1; y <= height * 1.1; y += stepY) {
      for (let x = -width * 0.2; x <= width * 1.1; x += stepX) {
        page.drawText(safeAscii, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.91, 0.27, 0.17),
          opacity: Math.max(0.12, Math.min(0.65, opacity)),
          rotate: degrees(28),
        });
      }
    }
  }

  wipePdfMetadata(doc, PDFName, PDFDict);
  const bytes = await doc.save({ useObjectStreams: true });
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
    mime: "application/pdf",
    pageCount: pages.length,
    note: `Watermark verifikasi diterapkan ke ${pages.length} halaman PDF (0 metadata).`,
  };
}

async function normalizeImageBytesForPdf(blob: Blob): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const mime = (blob.type || "").toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg") {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), isPng: false };
  }
  if (mime === "image/png") {
    return { bytes: new Uint8Array(await blob.arrayBuffer()), isPng: true };
  }
  /* Convert WebP / other browser-decodable image formats to JPEG via Canvas */
  const bmp = await createImageBitmap(blob);
  try {
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0);
    const jpg = await new Promise<Blob>((resolve, reject) => {
      cv.toBlob(b => (b ? resolve(b) : reject(new Error("Gagal konversi gambar ke PDF."))), "image/jpeg", 0.92);
    });
    return { bytes: new Uint8Array(await jpg.arrayBuffer()), isPng: false };
  } finally {
    bmp.close();
  }
}

/** Convert a single clean/redacted image into a zero-metadata PDF (ideal for HRD / SSCASN / CPNS). */
export async function imageBlobToCleanPdf(blob: Blob): Promise<{ blob: Blob; mime: string }> {
  const { PDFDocument, PDFName, PDFDict } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const { bytes, isPng } = await normalizeImageBytesForPdf(blob);
  const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const page = doc.addPage([img.width, img.height]);
  page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  wipePdfMetadata(doc, PDFName, PDFDict);
  const out = await doc.save({ useObjectStreams: true });
  return { blob: new Blob([out.buffer as ArrayBuffer], { type: "application/pdf" }), mime: "application/pdf" };
}

/** Merge multiple PDFs and/or images into a single clean, zero-metadata PDF locally (e.g. CV + KTP + Ijazah). */
export async function mergeFilesToCleanPdf(
  inputs: Array<{ blob: Blob; kind: "pdf" | "image" }>,
): Promise<{ blob: Blob; mime: string; pageCount: number }> {
  if (inputs.length < 2) throw new Error("Pilih minimal 2 file PDF atau gambar untuk digabung.");
  const { PDFDocument, PDFName, PDFDict } = await import("pdf-lib");
  const merged = await PDFDocument.create();

  for (const item of inputs) {
    if (item.kind === "pdf") {
      const src = await PDFDocument.load(await item.blob.arrayBuffer(), { ignoreEncryption: false, updateMetadata: false });
      const copied = await merged.copyPages(src, src.getPageIndices());
      for (const p of copied) merged.addPage(p);
    } else {
      const { bytes, isPng } = await normalizeImageBytesForPdf(item.blob);
      const img = isPng ? await merged.embedPng(bytes) : await merged.embedJpg(bytes);
      const page = merged.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
  }

  wipePdfMetadata(merged, PDFName, PDFDict);
  const out = await merged.save({ useObjectStreams: true });
  return {
    blob: new Blob([out.buffer as ArrayBuffer], { type: "application/pdf" }),
    mime: "application/pdf",
    pageCount: merged.getPageCount(),
  };
}

/**
 * Parse human page range specs like "1-3, 5" into sorted unique 0-based page indices.
 * Throws a clear Indonesian error if syntax or range is invalid.
 */
export function parsePageRanges(spec: string, totalPages: number): number[] {
  const clean = spec.trim();
  if (!clean) throw new Error("Masukkan nomor halaman, mis. 1-3 atau 1, 3, 5.");
  const indices = new Set<number>();
  for (const rawPart of clean.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      if (start < 1 || end > totalPages) {
        throw new Error(`Rentang ${part} di luar jumlah halaman PDF (1 sampai ${totalPages}).`);
      }
      for (let p = start; p <= end; p++) indices.add(p - 1);
    } else if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p < 1 || p > totalPages) {
        throw new Error(`Halaman ${p} di luar jumlah halaman PDF (1 sampai ${totalPages}).`);
      }
      indices.add(p - 1);
    } else {
      throw new Error(`Format halaman "${part}" tidak dikenali. Gunakan angka atau rentang seperti 1-3, 5.`);
    }
  }
  const out = Array.from(indices).sort((a, b) => a - b);
  if (out.length === 0) throw new Error("Pilih minimal 1 halaman PDF.");
  return out;
}

/** Extract selected pages into a brand-new zero-metadata PDF locally. */
export async function extractPdfPages(
  file: Blob,
  pageSpec: string,
): Promise<{ blob: Blob; mime: string; pageCount: number; note: string }> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("File PDF terlalu besar untuk diproses di memori browser (maks ~80 MB).");
  }
  const { PDFDocument, PDFName, PDFDict } = await import("pdf-lib");
  const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false, updateMetadata: false });
  const indices = parsePageRanges(pageSpec, src.getPageCount());
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, indices);
  for (const p of copied) outDoc.addPage(p);
  wipePdfMetadata(outDoc, PDFName, PDFDict);
  const bytes = await outDoc.save({ useObjectStreams: true });
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
    mime: "application/pdf",
    pageCount: indices.length,
    note: `${indices.length} halaman terpilih (${pageSpec.trim()}) diekstrak ke PDF bersih (0 metadata).`,
  };
}

/** Rotate all pages in a PDF by 90, 180, or 270 degrees clockwise locally (0 metadata). */
export async function rotatePdfPages(
  file: Blob,
  angleDeg: 90 | 180 | 270 = 90,
): Promise<{ blob: Blob; mime: string; pageCount: number; note: string }> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("File PDF terlalu besar untuk diproses di memori browser (maks ~80 MB).");
  }
  const { PDFDocument, PDFName, PDFDict, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false, updateMetadata: false });
  const pages = doc.getPages();
  for (const page of pages) {
    const cur = page.getRotation().angle;
    page.setRotation(degrees((cur + angleDeg) % 360));
  }
  wipePdfMetadata(doc, PDFName, PDFDict);
  const bytes = await doc.save({ useObjectStreams: true });
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
    mime: "application/pdf",
    pageCount: pages.length,
    note: `${pages.length} halaman PDF diputar ${angleDeg}° secara lokal (0 metadata).`,
  };
}

export type PdfSignatureCorner = "bottom-right" | "bottom-center" | "bottom-left";

/** Stamp a transparent PNG handwritten signature onto a PDF page locally (0 metadata). */
export async function signPdfBlob(
  file: Blob,
  signaturePngBlob: Blob,
  opts: { pageTarget?: "last" | "first"; corner?: PdfSignatureCorner; widthRatio?: number } = {},
): Promise<{ blob: Blob; mime: string; pageCount: number; signedPage: number; note: string }> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("File PDF terlalu besar untuk diproses di memori browser (maks ~80 MB).");
  }
  const { PDFDocument, PDFName, PDFDict } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false, updateMetadata: false });
  const pages = doc.getPages();
  if (pages.length === 0) throw new Error("PDF tidak memiliki halaman.");

  const sigBytes = new Uint8Array(await signaturePngBlob.arrayBuffer());
  const sigImg = await doc.embedPng(sigBytes);
  const pageIdx = opts.pageTarget === "first" ? 0 : pages.length - 1;
  const page = pages[pageIdx];
  const { width, height } = page.getSize();

  const ratio = Math.max(0.14, Math.min(0.4, opts.widthRatio ?? 0.24));
  const drawW = Math.min(width * ratio, 200);
  const drawH = drawW * (sigImg.height / Math.max(1, sigImg.width));
  const marginX = Math.max(28, width * 0.06);
  const marginY = Math.max(32, height * 0.06);

  const corner = opts.corner ?? "bottom-right";
  const x =
    corner === "bottom-left"
      ? marginX
      : corner === "bottom-center"
        ? (width - drawW) / 2
        : width - drawW - marginX;
  const y = marginY;

  page.drawImage(sigImg, { x, y, width: drawW, height: drawH });
  wipePdfMetadata(doc, PDFName, PDFDict);
  const bytes = await doc.save({ useObjectStreams: true });
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
    mime: "application/pdf",
    pageCount: pages.length,
    signedPage: pageIdx + 1,
    note: `Tanda tangan diterapkan di halaman ${pageIdx + 1} secara lokal (0 metadata).`,
  };
}


