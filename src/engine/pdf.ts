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

  /* Detect (and optionally strip) annotations & embedded attachments */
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
  }
  const namesDict = doc.catalog.lookup(PDFName.of("Names"));
  const hasEmbeddedFiles = namesDict instanceof PDFDict && namesDict.has(PDFName.of("EmbeddedFiles"));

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

  /* Also delete raw Info keys and detach Info dictionary from trailer */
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
  if (hasEmbeddedFiles) {
    note += " Perhatian: PDF memuat lampiran tertanam (EmbeddedFiles).";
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
