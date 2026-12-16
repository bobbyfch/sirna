/* Sirna Void — 100% browser-local Office (DOCX/XLSX/PPTX) deep metadata & embedded-media scrubber.
   Reuses existing lazy-loaded JSZip — 0 KB new dependencies. */

import { stripJpegMeta, stripPngMeta, stripWebpMeta } from "./cleaner";

export interface OfficeCleanResult {
  blob: Blob;
  mime: string;
  removedFields: string[];
  lossless: boolean;
  note: string;
}

const CORE_FIELDS: Array<{ tag: string; label: string; pattern: RegExp }> = [
  { tag: "dc:creator", label: "Author", pattern: /<dc:creator(\b[^>]*)>([\s\S]*?)<\/dc:creator>/gi },
  { tag: "cp:lastModifiedBy", label: "Editor terakhir", pattern: /<cp:lastModifiedBy(\b[^>]*)>([\s\S]*?)<\/cp:lastModifiedBy>/gi },
  { tag: "dc:title", label: "Judul", pattern: /<dc:title(\b[^>]*)>([\s\S]*?)<\/dc:title>/gi },
  { tag: "dc:subject", label: "Subjek", pattern: /<dc:subject(\b[^>]*)>([\s\S]*?)<\/dc:subject>/gi },
  { tag: "dc:description", label: "Deskripsi", pattern: /<dc:description(\b[^>]*)>([\s\S]*?)<\/dc:description>/gi },
  { tag: "cp:keywords", label: "Kata kunci", pattern: /<cp:keywords(\b[^>]*)>([\s\S]*?)<\/cp:keywords>/gi },
  { tag: "cp:category", label: "Kategori", pattern: /<cp:category(\b[^>]*)>([\s\S]*?)<\/cp:category>/gi },
  { tag: "cp:revision", label: "Revisi", pattern: /<cp:revision(\b[^>]*)>([\s\S]*?)<\/cp:revision>/gi },
  { tag: "dcterms:created", label: "Tanggal dibuat", pattern: /<dcterms:created(\b[^>]*)>([\s\S]*?)<\/dcterms:created>/gi },
  { tag: "dcterms:modified", label: "Tanggal diubah", pattern: /<dcterms:modified(\b[^>]*)>([\s\S]*?)<\/dcterms:modified>/gi },
];

const APP_FIELDS: Array<{ tag: string; label: string; pattern: RegExp }> = [
  { tag: "Company", label: "Perusahaan", pattern: /<Company(\b[^>]*)>([\s\S]*?)<\/Company>/gi },
  { tag: "Manager", label: "Manajer", pattern: /<Manager(\b[^>]*)>([\s\S]*?)<\/Manager>/gi },
  { tag: "Application", label: "Aplikasi", pattern: /<Application(\b[^>]*)>([\s\S]*?)<\/Application>/gi },
  { tag: "AppVersion", label: "Versi aplikasi", pattern: /<AppVersion(\b[^>]*)>([\s\S]*?)<\/AppVersion>/gi },
  { tag: "Template", label: "Template", pattern: /<Template(\b[^>]*)>([\s\S]*?)<\/Template>/gi },
];

const EPOCH_ZIP_DATE = new Date(Date.UTC(1980, 0, 1, 12, 0, 0));

function stripXmlTagValues(xml: string, fields: Array<{ tag: string; label: string; pattern: RegExp }>, removed: string[]): string {
  let next = xml;
  for (const f of fields) {
    const re = f.pattern;
    next = next.replace(re, (full, attrs: string, inner: string) => {
      if (inner.trim().length > 0) {
        removed.push(f.label);
        return `<${f.tag}${attrs}></${f.tag}>`;
      }
      return full;
    });
  }
  return next;
}

export function officeMimeForName(name: string, fallback = "application/octet-stream"): string {
  if (/\.docx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (/\.xlsx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (/\.pptx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  return fallback;
}

export async function cleanOfficeBlob(file: Blob, name: string): Promise<OfficeCleanResult> {
  const MAX_OFFICE_BYTES = 60 * 1024 * 1024;
  if (file.size > MAX_OFFICE_BYTES) {
    throw new Error("Dokumen Office terlalu besar untuk diproses di memori browser (maks ~60 MB).");
  }
  const mod = await import("jszip");
  const JSZip = mod.default;

  let zip: InstanceType<typeof JSZip>;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error("File Office rusak, terenkripsi kata sandi, atau bukan format OOXML (DOCX/XLSX/PPTX) yang valid.");
  }

  const removed: string[] = [];

  const coreFile = zip.file("docProps/core.xml");
  if (coreFile) {
    const xml = await coreFile.async("string");
    const cleaned = stripXmlTagValues(xml, CORE_FIELDS, removed);
    zip.file("docProps/core.xml", cleaned, { date: EPOCH_ZIP_DATE });
  }

  const appFile = zip.file("docProps/app.xml");
  if (appFile) {
    const xml = await appFile.async("string");
    const cleaned = stripXmlTagValues(xml, APP_FIELDS, removed);
    zip.file("docProps/app.xml", cleaned, { date: EPOCH_ZIP_DATE });
  }

  if (zip.file("docProps/custom.xml")) {
    zip.remove("docProps/custom.xml");
    removed.push("Properti kustom");
  }

  if (zip.file("docProps/thumbnail.jpeg") || zip.file("docProps/thumbnail.wmf")) {
    zip.remove("docProps/thumbnail.jpeg");
    zip.remove("docProps/thumbnail.wmf");
    removed.push("Thumbnail dokumen");
  }

  /* Auto-strip Office comments, people identity list, customXml & printer settings */
  const exactPathsToRemove = [
    "word/comments.xml",
    "word/commentsExtended.xml",
    "word/commentsIds.xml",
    "word/people.xml",
    "xl/persons/person.xml",
    "ppt/commentAuthors.xml",
  ];
  for (const cp of exactPathsToRemove) {
    if (zip.file(cp)) {
      zip.remove(cp);
      removed.push(cp.includes("people") || cp.includes("person") ? "Daftar Penulis" : "Komentar dokumen");
    }
  }

  const entryPaths = Object.keys(zip.files);
  for (const p of entryPaths) {
    const entry = zip.files[p];
    if (!entry || entry.dir) continue;
    if (/^customXml\//i.test(p)) {
      zip.remove(p);
      removed.push("Custom XML");
      continue;
    }
    if (/\/printerSettings\//i.test(p)) {
      zip.remove(p);
      removed.push("Info Printer");
      continue;
    }
    if (/^xl\/(?:comments\d+|threadedComments\/[^/]+)\.xml$/i.test(p) || /^ppt\/comments\/[^/]+\.xml$/i.test(p)) {
      zip.remove(p);
      removed.push("Komentar dokumen");
      continue;
    }

    /* Strip speaker notes text in PowerPoint */
    if (/^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(p)) {
      const noteXml = await entry.async("string");
      const strippedNotes = noteXml.replace(/<a:t\b[^>]*>[\s\S]*?<\/a:t>/gi, "<a:t></a:t>");
      if (strippedNotes !== noteXml) {
        zip.file(p, strippedNotes, { date: EPOCH_ZIP_DATE });
        removed.push("Speaker Notes PPT");
      }
      continue;
    }

    /* Scrub EXIF/GPS/C2PA inside embedded media images (word/media, xl/media, ppt/media) */
    if (/^(?:word|xl|ppt)\/media\/.+\.(?:jpe?g|png|webp)$/i.test(p)) {
      const rawBytes = await entry.async("uint8array");
      const ab = rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength) as ArrayBuffer;
      const cleaned = /\.png$/i.test(p)
        ? stripPngMeta(ab, true)
        : /\.webp$/i.test(p)
          ? stripWebpMeta(ab)
          : stripJpegMeta(ab);
      if (cleaned.length !== rawBytes.length) {
        zip.file(p, cleaned, { date: EPOCH_ZIP_DATE });
        removed.push("EXIF Media Tertanam");
      }
    }
  }

  /* Anonymize Track Changes authors, timestamps, and Word session RSIDs in word/document.xml */
  const wordDoc = zip.file("word/document.xml");
  if (wordDoc) {
    let docXml = await wordDoc.async("string");
    let changed = false;
    if (/w:author="[^"]+"/i.test(docXml)) {
      docXml = docXml.replace(/w:author="[^"]+"/gi, 'w:author="Anonim"');
      removed.push("Penulis Track Changes");
      changed = true;
    }
    if (/w:date="[^"]+"/i.test(docXml)) {
      docXml = docXml.replace(/\s+w:date="[^"]+"/gi, "");
      removed.push("Tanggal Revisi");
      changed = true;
    }
    if (/w:rsid[A-Za-z]*="[^"]+"/i.test(docXml)) {
      docXml = docXml.replace(/\s+w:rsid[A-Za-z]*="[^"]+"/gi, "");
      removed.push("ID Sesi Revisi (RSID)");
      changed = true;
    }
    if (changed) {
      zip.file("word/document.xml", docXml, { date: EPOCH_ZIP_DATE });
    }
  }

  /* Inspect Excel hidden sheets warning */
  let hiddenSheetWarning = "";
  const workbookFile = zip.file("xl/workbook.xml");
  if (workbookFile) {
    const wbXml = await workbookFile.async("string");
    if (/state="(?:hidden|veryHidden)"/i.test(wbXml)) {
      hiddenSheetWarning = " Perhatian: ditemukan sheet tersembunyi (hidden/veryHidden) di Excel.";
    }
  }

  /* Zero every remaining ZIP entry timestamp so local clock/timezone never leaks */
  for (const key of Object.keys(zip.files)) {
    const f = zip.files[key];
    if (f) f.date = EPOCH_ZIP_DATE;
  }

  const uniqueRemoved = [...new Set(removed)];
  const mime = officeMimeForName(name, file.type || "application/octet-stream");
  const outBlob = await zip.generateAsync({
    type: "blob",
    mimeType: mime,
    compression: "DEFLATE",
  });

  return {
    blob: outBlob,
    mime,
    removedFields: uniqueRemoved,
    lossless: true,
    note:
      (uniqueRemoved.length
        ? `${uniqueRemoved.length} bidang metadata & jejak tersembunyi Office (${uniqueRemoved.slice(0, 4).join(", ")}${uniqueRemoved.length > 4 ? ", …" : ""}) dibersihkan.`
        : "Tidak ada metadata penulis/perusahaan yang ditemukan di dokumen ini.") + hiddenSheetWarning,
  };
}
