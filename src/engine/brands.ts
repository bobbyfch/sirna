/* Sirna v2 — 2026–2027 AI generator signature scanner & real brand logo registry.
   100% browser-local, zero external requests. */

export interface BrandLogo {
  file: string;
  mode: "pad" | "cover";
}

export interface ScanResult {
  found: string[];
  types: string[];
  interesting: string[];
  hasAI: boolean;
}

interface Signature {
  keys: string[];
  label: string;
  videoOnly?: boolean;
}

const SIGNATURES: Signature[] = [
  { keys: ["openai", "dall-e", "dall·e", "dalle", "chatgpt", "gpt-image", "gpt image"], label: "OpenAI / ChatGPT" },
  { keys: ["midjourney", "--v 6", "--v 7", "--ar "], label: "Midjourney" },
  { keys: ["stable diffusion", "stability ai", "automatic1111", "comfyui", "invokeai", "kohya"], label: "Stable Diffusion / ComfyUI" },
  { keys: ["firefly", "adobe photoshop", "adobe firefly"], label: "Adobe Firefly" },
  { keys: ["gemini", "imagen", "google ai", "synthid"], label: "Gemini / Imagen" },
  { keys: ["meta ai"], label: "Meta AI" },
  { keys: ["leonardo.ai", "leonardo ai"], label: "Leonardo AI" },
  { keys: ["ideogram"], label: "Ideogram" },
  { keys: ["black forest labs", "flux.", "flux1", "flux-"], label: "FLUX" },
  { keys: ["grok", "xai aurora", "aurora"], label: "Grok / Aurora" },
  { keys: ["recraft"], label: "Recraft" },
  { keys: ["seedream", "doubao", "jimeng", "bytedance"], label: "Seedream / ByteDance" },
  { keys: ["bing image creator", "microsoft designer", "image creator"], label: "Bing Image Creator" },
  { keys: ["sora"], label: "Sora (video)", videoOnly: true },
  { keys: ["runway", "gen-3", "gen-4"], label: "Runway (video)", videoOnly: true },
  { keys: ["veo", "google veo", "veo 3", "veo3"], label: "Veo (video)", videoOnly: true },
  { keys: ["kling"], label: "Kling (video)", videoOnly: true },
  { keys: ["luma", "dream machine"], label: "Luma (video)", videoOnly: true },
  { keys: ["pika"], label: "Pika (video)", videoOnly: true },
  { keys: ["hailuo", "minimax"], label: "Hailuo / MiniMax (video)", videoOnly: true },
  { keys: ["c2pa", "content credentials", "contentauthenticity", "jumbf"], label: "C2PA Content Credentials" },
  { keys: ["trainedalgorithmicmedia", "digital source type"], label: "Penanda resmi konten AI" },
  { keys: ["ai generated", "generated with ai", "made with ai", "created with ai"], label: "Label: AI Generated" },
];

export const LABEL_LOGOS: Record<string, BrandLogo> = {
  "OpenAI / ChatGPT": { file: "openai.png", mode: "pad" },
  "OpenAI / DALL·E": { file: "openai.png", mode: "pad" },
  "Midjourney": { file: "midjourney.png", mode: "cover" },
  "Stable Diffusion / ComfyUI": { file: "stability.png", mode: "pad" },
  "Adobe Firefly": { file: "firefly.png", mode: "cover" },
  "Gemini / Imagen": { file: "gemini.png", mode: "pad" },
  "Meta AI": { file: "metaai.png", mode: "pad" },
  "Leonardo AI": { file: "leonardo.png", mode: "cover" },
  "Ideogram": { file: "ideogram.png", mode: "cover" },
  "FLUX": { file: "flux.png", mode: "pad" },
  "Sora (video)": { file: "sora.png", mode: "cover" },
  "Runway (video)": { file: "runway.png", mode: "pad" },
  "Veo (video)": { file: "veo.png", mode: "pad" },
  "Kling (video)": { file: "kling.png", mode: "cover" },
  "Luma (video)": { file: "luma.png", mode: "pad" },
};

export function scanBuffer(
  buf: ArrayBuffer | Uint8Array,
  kind: "image" | "video" | "pdf" | "audio" | "office",
): ScanResult {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let full = "";
  try {
    full = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    full = "";
  }
  const hay = full.toLowerCase();
  const runs = (full.match(/[\x20-\x7E]{5,}/g) || []).join("\n").toLowerCase();
  const found: string[] = [];

  for (const sig of SIGNATURES) {
    if (sig.videoOnly && kind !== "video") continue;
    for (const key of sig.keys) {
      const hit = key.length <= 4 ? runs.includes(key) : hay.includes(key);
      if (hit) {
        found.push(sig.label);
        break;
      }
    }
  }

  const types: string[] = [];
  if (hay.includes("exif")) types.push("EXIF");
  if (hay.includes("http://ns.adobe.com/xap/1.0") || hay.includes("<x:xmpmeta")) types.push("XMP");
  if (hay.includes("iptc")) types.push("IPTC");
  if (hay.includes("c2pa") || hay.includes("jumbf")) types.push("C2PA");
  if (hay.includes("icc_profile") || hay.includes("icc profile")) types.push("ICC");

  const interesting: string[] = [];
  const seen = new Set<string>();
  const sample = full.slice(0, 4 * 1024 * 1024);
  const re = /(prompt|negative prompt|parameters|software|generator|workflow|seed|sampler|steps|cfg scale)[^\n\r]{0,120}/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sample)) !== null && interesting.length < 3) {
    const s = m[0].trim().replace(/\s+/g, " ");
    if (s.length > 8 && !seen.has(s)) {
      seen.add(s);
      interesting.push(s.slice(0, 140));
    }
  }

  const aiLabels = found.filter(lbl => lbl !== "C2PA Content Credentials");
  const hasAI = aiLabels.length > 0;

  return { found, types, interesting, hasAI };
}

export async function scanMediaBlob(
  blob: Blob,
  kind: "image" | "video" | "pdf" | "audio" | "office",
): Promise<ScanResult> {
  const MAX_SCAN = 12 * 1024 * 1024;
  if ((kind === "video" || kind === "audio") && blob.size > MAX_SCAN) {
    const head = new Uint8Array(await blob.slice(0, 4 * 1024 * 1024).arrayBuffer());
    const tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 4 * 1024 * 1024)).arrayBuffer());
    const merged = new Uint8Array(head.length + tail.length);
    merged.set(head, 0);
    merged.set(tail, head.length);
    return scanBuffer(merged, kind);
  }
  const ab = await blob.slice(0, MAX_SCAN).arrayBuffer();
  return scanBuffer(ab, kind);
}
