/* Sirna v2 — pure browser media & export helpers (100% local). */

export type ExportFormat = "same" | "image/jpeg" | "image/png" | "image/webp";
export type NamingMode = "copy" | "neutral" | "same";
export type MediaKind = "image" | "video" | "pdf" | "audio" | "office";
export type TargetSizeKB = 0 | 200 | 500 | 1024;

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
}

export function isVideoFile(f: File): boolean {
  if (f.type?.startsWith("video/")) return true;
  return /\.(mp4|mov|m4v|webm)$/i.test(f.name || "");
}

export function isPdfFile(f: File): boolean {
  if (f.type === "application/pdf") return true;
  return /\.pdf$/i.test(f.name || "");
}

export function isAudioFile(f: File): boolean {
  if (f.type?.startsWith("audio/")) return true;
  return /\.(mp3|wav|m4a)$/i.test(f.name || "");
}

export function isOfficeFile(f: File): boolean {
  if (/wordprocessingml|spreadsheetml|presentationml/i.test(f.type || "")) return true;
  return /\.(docx|xlsx|pptx)$/i.test(f.name || "");
}

export function getMediaKind(f: File): MediaKind {
  if (isVideoFile(f)) return "video";
  if (isPdfFile(f)) return "pdf";
  if (isAudioFile(f)) return "audio";
  if (isOfficeFile(f)) return "office";
  return "image";
}

export function isMediaFile(f: File): boolean {
  if (
    f.type?.startsWith("image/") ||
    f.type?.startsWith("video/") ||
    f.type?.startsWith("audio/") ||
    f.type === "application/pdf" ||
    /wordprocessingml|spreadsheetml|presentationml/i.test(f.type || "")
  ) {
    return true;
  }
  return /\.(jpe?g|png|webp|avif|heic|heif|tiff?|mp4|mov|m4v|webm|pdf|mp3|wav|m4a|docx|xlsx|pptx)$/i.test(
    f.name || "",
  );
}

export function extForMime(name: string, mime: string): string {
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "application/pdf") return ".pdf";
  if (mime === "audio/mpeg") return ".mp3";
  if (mime === "audio/wav") return ".wav";
  if (mime === "audio/mp4") return ".m4a";
  const dot = name.lastIndexOf(".");
  return dot !== -1 ? name.slice(dot) : ".jpg";
}

export function buildOutputName(
  originalName: string,
  kind: MediaKind,
  mime: string,
  naming: NamingMode,
  index: number,
): string {
  const base = originalName.replace(/\.[^.]+$/, "");
  const ext = extForMime(originalName, mime);
  if (naming === "neutral") {
    const prefix =
      kind === "video" ? "video" :
      kind === "pdf" ? "dokumen" :
      kind === "audio" ? "audio" :
      kind === "office" ? "office" :
      "foto";
    return `sirna-${prefix}-${index + 1}${ext}`;
  }
  if (naming === "same") return `${base}${ext}`;
  return `${base}-clean${ext}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard || typeof ClipboardItem === "undefined") {
    return false;
  }
  let pngBlob = blob;
  if (blob.type !== "image/png") {
    const bmp = await createImageBitmap(blob);
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    const ctx = cv.getContext("2d");
    if (!ctx) {
      bmp.close();
      return false;
    }
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    pngBlob = await new Promise<Blob>((resolve, reject) => {
      cv.toBlob(b => (b ? resolve(b) : reject(new Error("PNG conversion failed"))), "image/png");
    });
  }
  await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
  return true;
}

export async function exportZip(entries: Array<{ name: string; blob: Blob }>): Promise<void> {
  const mod = await import("jszip");
  const JSZip = mod.default;
  const zip = new JSZip();
  const used = new Map<string, number>();
  for (const e of entries) {
    let name = e.name;
    const count = used.get(name) ?? 0;
    if (count > 0) {
      const dot = name.lastIndexOf(".");
      name = dot !== -1 ? `${name.slice(0, dot)}-${count + 1}${name.slice(dot)}` : `${name}-${count + 1}`;
    }
    used.set(e.name, count + 1);
    zip.file(name, e.blob);
  }
  const out = await zip.generateAsync({ type: "blob" });
  downloadBlob(out, `sirna-clean-${entries.length}-file.zip`);
}
