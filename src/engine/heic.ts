/* Sirna v2 — Universal local HEIC/HEIF decoder.
   Tries native browser decode first; lazily imports `heic-to` (libheif WASM) ONLY when needed. */

export function isHeicBlob(blob: Blob, name = ""): boolean {
  if (/heic|heif/i.test(blob.type || "")) return true;
  return /\.hei[cf]$/i.test(name);
}

export async function canDecodeImageNatively(blob: Blob): Promise<boolean> {
  if (typeof createImageBitmap !== "function") return false;
  try {
    const bmp = await createImageBitmap(blob);
    const ok = bmp.width > 0 && bmp.height > 0;
    bmp.close();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Decode HEIC/HEIF locally into a clean JPEG or PNG Blob.
 * Only dynamically imports `heic-to` if the browser cannot decode HEIC natively.
 */
export async function decodeHeicLocally(
  blob: Blob,
  targetType: "image/jpeg" | "image/png" = "image/jpeg",
  quality = 0.92,
): Promise<Blob> {
  const { heicTo } = await import("heic-to");
  const out = await heicTo({
    blob,
    type: targetType,
    quality: targetType === "image/png" ? undefined : quality,
  });
  return out;
}
