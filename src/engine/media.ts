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
  return /\.(mp3|wav|m4a|flac)$/i.test(f.name || "");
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
  return /\.(jpe?g|png|webp|avif|heic|heif|tiff?|svg|mp4|mov|m4v|webm|pdf|mp3|wav|m4a|flac|docx|xlsx|pptx)$/i.test(
    f.name || "",
  );
}

export function extForMime(name: string, mime: string): string {
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/svg+xml") return ".svg";
  if (mime === "application/pdf") return ".pdf";
  if (mime === "audio/mpeg") return ".mp3";
  if (mime === "audio/wav") return ".wav";
  if (mime === "audio/mp4") return ".m4a";
  if (mime === "audio/flac" || mime === "audio/x-flac") return ".flac";
  if (mime === "video/mp4") return ".mp4";
  if (mime === "video/quicktime") return ".mov";
  const dot = name.lastIndexOf(".");
  return dot !== -1 ? name.slice(dot) : ".jpg";
}

function randomHex(len = 10): string {
  const bytes = new Uint8Array(Math.ceil(len / 2));
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, len);
}

export function buildOutputName(
  originalName: string,
  _kind: MediaKind,
  mime: string,
  naming: NamingMode,
  _index: number,
): string {
  const base = originalName.replace(/\.[^.]+$/, "");
  const ext = extForMime(originalName, mime);
  if (naming === "neutral") {
    return `${randomHex(10)}${ext}`;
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
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    if (!ctx) return false;
    let decodedWithBitmap = false;
    if (blob.type !== "image/svg+xml" && typeof createImageBitmap === "function") {
      try {
        const bmp = await createImageBitmap(blob);
        cv.width = bmp.width;
        cv.height = bmp.height;
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        decodedWithBitmap = true;
      } catch {
        decodedWithBitmap = false;
      }
    }
    if (!decodedWithBitmap) {
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Image decode failed"));
          el.src = objUrl;
        });
        cv.width = Math.max(1, img.naturalWidth || 1024);
        cv.height = Math.max(1, img.naturalHeight || 1024);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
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
  const epochDate = new Date(Date.UTC(1980, 0, 1, 12, 0, 0));
  for (const e of entries) {
    let name = e.name;
    const count = used.get(name) ?? 0;
    if (count > 0) {
      const dot = name.lastIndexOf(".");
      name = dot !== -1 ? `${name.slice(0, dot)}-${count + 1}${name.slice(dot)}` : `${name}-${count + 1}`;
    }
    used.set(e.name, count + 1);
    zip.file(name, e.blob, { date: epochDate });
  }
  const out = await zip.generateAsync({ type: "blob" });
  downloadBlob(out, `clean-${randomHex(8)}.zip`);
}

export function canShareFilesNatively(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  );
}

/** Share cleaned file directly via OS share sheet (WhatsApp, IG, X, AirDrop, Telegram) without leaving device. */
export async function shareCleanFile(blob: Blob, filename: string): Promise<"shared" | "cancelled" | "unsupported"> {
  if (!canShareFilesNatively()) return "unsupported";
  const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
  try {
    if (!navigator.canShare({ files: [file] })) return "unsupported";
    await navigator.share({
      files: [file],
      title: "File bersih dari Sirna",
    });
    return "shared";
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") return "cancelled";
    return "unsupported";
  }
}

/** Build an anonymous, zero-PII social summary (never includes filename or media content). */
export function buildPrivacyShareText(params: {
  removedCount: number;
  scoreBefore: number;
  scoreAfter: number;
  bytesSaved: number;
  isAi: boolean;
}): string {
  const parts: string[] = [];
  if (params.removedCount > 0) {
    parts.push(`${params.removedCount} jejak ${params.isAi ? "AI & metadata" : "metadata"} dibersihkan`);
  } else {
    parts.push("file sudah bersih & aman dibagikan");
  }
  if (params.scoreAfter > params.scoreBefore) {
    parts.push(`Skor Privasi ${params.scoreBefore} → ${params.scoreAfter}`);
  }
  if (params.bytesSaved > 0) {
    parts.push(`hemat ${formatBytes(params.bytesSaved)}`);
  }
  return `Baru saja cek & bersihkan file pakai Sirna (${parts.join(" · ")}). 100% lokal di browser, 0 KB diunggah. Coba cek filemu di https://sirna.limaraya.com/`;
}
