/* Sirna v2 — 100% browser-local Office (DOCX/XLSX/PPTX) metadata cleaner.
   Reuses existing lazy-loaded JSZip — 0 KB new dependencies. */

export interface OfficeCleanResult {
  blob: Blob;
  mime: string;
  removedFields: string[];
  lossless: boolean;
  note: string;
}

const CORE_FIELDS: Array<{ tag: string; label: string }> = [
  { tag: "dc:creator", label: "Author" },
  { tag: "cp:lastModifiedBy", label: "Editor terakhir" },
  { tag: "dc:title", label: "Judul" },
  { tag: "dc:subject", label: "Subjek" },
  { tag: "dc:description", label: "Deskripsi" },
  { tag: "cp:keywords", label: "Kata kunci" },
  { tag: "cp:category", label: "Kategori" },
  { tag: "cp:revision", label: "Revisi" },
  { tag: "dcterms:created", label: "Tanggal dibuat" },
  { tag: "dcterms:modified", label: "Tanggal diubah" },
];

const APP_FIELDS: Array<{ tag: string; label: string }> = [
  { tag: "Company", label: "Perusahaan" },
  { tag: "Manager", label: "Manajer" },
  { tag: "Application", label: "Aplikasi" },
  { tag: "AppVersion", label: "Versi aplikasi" },
  { tag: "Template", label: "Template" },
];

function stripXmlTagValues(xml: string, fields: Array<{ tag: string; label: string }>, removed: string[]): string {
  let next = xml;
  for (const f of fields) {
    const escaped = f.tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`<${escaped}(\\b[^>]*)>([\\s\\S]*?)</${escaped}>`, "gi");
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
    zip.file("docProps/core.xml", cleaned);
  }

  const appFile = zip.file("docProps/app.xml");
  if (appFile) {
    const xml = await appFile.async("string");
    const cleaned = stripXmlTagValues(xml, APP_FIELDS, removed);
    zip.file("docProps/app.xml", cleaned);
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

  /* Auto-strip Office comments & anonymize Track Changes author names */
  const commentPaths = [
    "word/comments.xml",
    "word/commentsExtended.xml",
    "word/commentsIds.xml",
    "ppt/commentAuthors.xml",
  ];
  for (const cp of commentPaths) {
    if (zip.file(cp)) {
      zip.remove(cp);
      removed.push("Komentar dokumen");
    }
  }
  const wordDoc = zip.file("word/document.xml");
  if (wordDoc) {
    const docXml = await wordDoc.async("string");
    if (/w:author="[^"]+"/i.test(docXml)) {
      const anonXml = docXml.replace(/w:author="[^"]+"/gi, 'w:author="Anonim"');
      zip.file("word/document.xml", anonXml);
      removed.push("Penulis Track Changes");
    }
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
    note: uniqueRemoved.length
      ? `${uniqueRemoved.length} bidang metadata Office (${uniqueRemoved.slice(0, 4).join(", ")}${uniqueRemoved.length > 4 ? ", …" : ""}) dibersihkan.`
      : "Tidak ada metadata penulis/perusahaan yang ditemukan di dokumen ini.",
  };
}
