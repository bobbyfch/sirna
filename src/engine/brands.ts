/* Sirna v2 — 2026–2027 AI generator signature scanner, brand registry & human-readable origin summary.
   100% browser-local, zero external requests. */

import type { Inspection } from "../inspection";

export interface BrandLogo {
  file?: string;
  svgId?:
    | "seedream"
    | "grok"
    | "recraft"
    | "bing"
    | "pika"
    | "hailuo"
    | "wan"
    | "fal"
    | "pixverse"
    | "c2pa"
    | "camera";
  mode: "pad" | "cover";
}

export interface BrandMeta {
  label: string;
  displayName: string;
  maker: string;
  verb: string;
  logo: BrandLogo;
  isGenerator: boolean;
}

export interface ScanResult {
  found: string[];
  types: string[];
  interesting: string[];
  hasAI: boolean;
  modelHint?: string | null;
}

export interface OriginSummary {
  brandKey: string;
  displayName: string;
  maker: string;
  headline: string;
  subtitle: string | null;
  logo: BrandLogo;
  kind: "ai" | "camera";
  techTraces: string[];
}

interface Signature {
  keys: string[];
  label: string;
  videoOnly?: boolean;
}

const SIGNATURES: Signature[] = [
  { keys: ["openai", "dall-e", "dall·e", "dalle", "chatgpt", "gpt-image", "gpt image", "sunburst", "gpt-image-2"], label: "OpenAI / ChatGPT" },
  { keys: ["midjourney", "--v 6", "--v 7", "--v 8", "--ar "], label: "Midjourney" },
  { keys: ["stable diffusion", "stability ai", "automatic1111", "comfyui", "invokeai", "kohya"], label: "Stable Diffusion / ComfyUI" },
  { keys: ["firefly", "adobe photoshop", "adobe firefly"], label: "Adobe Firefly" },
  { keys: ["gemini", "imagen", "nano banana", "nanobanana", "nano-banana", "google ai", "synthid", "gemini omni"], label: "Gemini / Nano Banana" },
  { keys: ["meta ai", "meta muse", "muse image", "emu image"], label: "Meta AI / Muse" },
  { keys: ["leonardo.ai", "leonardo ai"], label: "Leonardo AI" },
  { keys: ["ideogram"], label: "Ideogram" },
  { keys: ["black forest labs", "flux.", "flux1", "flux2", "flux3", "flux-", "flux 3", "flux 2"], label: "FLUX" },
  { keys: ["grok", "xai aurora", "grok imagine", "aurora"], label: "Grok / xAI" },
  { keys: ["recraft"], label: "Recraft" },
  { keys: ["seedream", "dreamina", "doubao", "jimeng", "bytedance", "byteplus", "modelark"], label: "Seedream / ByteDance" },
  { keys: ["qwen-image", "qwen image", "tongyi", "wanx", "bailian", "alibaba cloud", "wan-2", "wan-3", "wan 3.0", "wan 2.7"], label: "Qwen / Wan (Alibaba)" },
  { keys: ["bing image creator", "microsoft designer", "mai-image", "mai image", "image creator"], label: "Microsoft MAI / Designer" },
  { keys: ["fal.ai", "fal-ai", "fal_ai"], label: "fal.ai" },
  { keys: ["seedance"], label: "Seedance (video)", videoOnly: true },
  { keys: ["sora"], label: "Sora (video)", videoOnly: true },
  { keys: ["runway", "gen-3", "gen-4", "gen-4.5"], label: "Runway (video)", videoOnly: true },
  { keys: ["veo", "google veo", "veo 3", "veo3", "veo-3", "google flow"], label: "Veo (video)", videoOnly: true },
  { keys: ["kling", "kuaishou"], label: "Kling (video)", videoOnly: true },
  { keys: ["luma", "dream machine", "ray 3", "ray-3"], label: "Luma (video)", videoOnly: true },
  { keys: ["pika"], label: "Pika (video)", videoOnly: true },
  { keys: ["hailuo", "minimax", "minimax h3"], label: "Hailuo / MiniMax (video)", videoOnly: true },
  { keys: ["pixverse", "higgsfield", "ltx studio", "ltx-2", "vidu"], label: "PixVerse / AI Video", videoOnly: true },
  { keys: ["c2pa", "content credentials", "contentauthenticity", "jumbf"], label: "C2PA Content Credentials" },
  { keys: ["trainedalgorithmicmedia", "digital source type", "contentproducer", "produceid", "\"aigc\""], label: "Penanda resmi konten AI" },
  { keys: ["ai generated", "generated with ai", "made with ai", "created with ai"], label: "Label: AI Generated" },
];

export const LABEL_LOGOS: Record<string, BrandLogo> = {
  "OpenAI / ChatGPT": { file: "openai.png", mode: "pad" },
  "OpenAI / DALL·E": { file: "openai.png", mode: "pad" },
  "Midjourney": { file: "midjourney.png", mode: "cover" },
  "Stable Diffusion / ComfyUI": { file: "stability.png", mode: "pad" },
  "Adobe Firefly": { file: "firefly.png", mode: "cover" },
  "Gemini / Nano Banana": { file: "gemini.png", mode: "pad" },
  "Gemini / Imagen": { file: "gemini.png", mode: "pad" },
  "Meta AI / Muse": { file: "metaai.png", mode: "pad" },
  "Meta AI": { file: "metaai.png", mode: "pad" },
  "Leonardo AI": { file: "leonardo.png", mode: "cover" },
  "Ideogram": { file: "ideogram.png", mode: "cover" },
  "FLUX": { file: "flux.png", mode: "pad" },
  "Grok / xAI": { svgId: "grok", mode: "pad" },
  "Grok / Aurora": { svgId: "grok", mode: "pad" },
  "Recraft": { svgId: "recraft", mode: "pad" },
  "Seedream / ByteDance": { svgId: "seedream", mode: "pad" },
  "Seedance (video)": { svgId: "seedream", mode: "pad" },
  "Qwen / Wan (Alibaba)": { svgId: "wan", mode: "pad" },
  "Microsoft MAI / Designer": { svgId: "bing", mode: "pad" },
  "Bing Image Creator": { svgId: "bing", mode: "pad" },
  "fal.ai": { svgId: "fal", mode: "pad" },
  "Sora (video)": { file: "sora.png", mode: "cover" },
  "Runway (video)": { file: "runway.png", mode: "pad" },
  "Veo (video)": { file: "veo.png", mode: "pad" },
  "Kling (video)": { file: "kling.png", mode: "cover" },
  "Luma (video)": { file: "luma.png", mode: "pad" },
  "Pika (video)": { svgId: "pika", mode: "pad" },
  "Hailuo / MiniMax (video)": { svgId: "hailuo", mode: "pad" },
  "PixVerse / AI Video": { svgId: "pixverse", mode: "pad" },
  "C2PA Content Credentials": { svgId: "c2pa", mode: "pad" },
};

export const BRAND_REGISTRY: Record<string, BrandMeta> = {
  "OpenAI / ChatGPT": {
    label: "OpenAI / ChatGPT",
    displayName: "OpenAI",
    maker: "ChatGPT / GPT Image",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["OpenAI / ChatGPT"],
    isGenerator: true,
  },
  "Midjourney": {
    label: "Midjourney",
    displayName: "Midjourney",
    maker: "Midjourney AI",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Midjourney"],
    isGenerator: true,
  },
  "Stable Diffusion / ComfyUI": {
    label: "Stable Diffusion / ComfyUI",
    displayName: "Stable Diffusion",
    maker: "Stability AI / ComfyUI",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Stable Diffusion / ComfyUI"],
    isGenerator: true,
  },
  "Adobe Firefly": {
    label: "Adobe Firefly",
    displayName: "Adobe Firefly",
    maker: "Adobe Creative Cloud",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Adobe Firefly"],
    isGenerator: true,
  },
  "Gemini / Nano Banana": {
    label: "Gemini / Nano Banana",
    displayName: "Google Gemini",
    maker: "Nano Banana / Imagen",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Gemini / Nano Banana"],
    isGenerator: true,
  },
  "Meta AI / Muse": {
    label: "Meta AI / Muse",
    displayName: "Meta AI",
    maker: "Meta Muse Image",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Meta AI / Muse"],
    isGenerator: true,
  },
  "Leonardo AI": {
    label: "Leonardo AI",
    displayName: "Leonardo AI",
    maker: "Canva / Leonardo",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Leonardo AI"],
    isGenerator: true,
  },
  "Ideogram": {
    label: "Ideogram",
    displayName: "Ideogram",
    maker: "Ideogram AI",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Ideogram"],
    isGenerator: true,
  },
  "FLUX": {
    label: "FLUX",
    displayName: "FLUX",
    maker: "Black Forest Labs",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["FLUX"],
    isGenerator: true,
  },
  "Grok / xAI": {
    label: "Grok / xAI",
    displayName: "Grok Imagine",
    maker: "xAI",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Grok / xAI"],
    isGenerator: true,
  },
  "Recraft": {
    label: "Recraft",
    displayName: "Recraft",
    maker: "Recraft AI",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Recraft"],
    isGenerator: true,
  },
  "Seedream / ByteDance": {
    label: "Seedream / ByteDance",
    displayName: "Seedream",
    maker: "ByteDance · Dreamina",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Seedream / ByteDance"],
    isGenerator: true,
  },
  "Qwen / Wan (Alibaba)": {
    label: "Qwen / Wan (Alibaba)",
    displayName: "Alibaba Wan / Qwen",
    maker: "Alibaba Cloud · AIGC",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Qwen / Wan (Alibaba)"],
    isGenerator: true,
  },
  "Microsoft MAI / Designer": {
    label: "Microsoft MAI / Designer",
    displayName: "Microsoft MAI",
    maker: "MAI-Image / Designer",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["Microsoft MAI / Designer"],
    isGenerator: true,
  },
  "fal.ai": {
    label: "fal.ai",
    displayName: "fal.ai",
    maker: "fal Content Credentials",
    verb: "Dibuat dengan",
    logo: LABEL_LOGOS["fal.ai"],
    isGenerator: true,
  },
  "Seedance (video)": {
    label: "Seedance (video)",
    displayName: "Seedance",
    maker: "ByteDance Dreamina",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Seedance (video)"],
    isGenerator: true,
  },
  "Sora (video)": {
    label: "Sora (video)",
    displayName: "OpenAI Sora",
    maker: "OpenAI Video AI",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Sora (video)"],
    isGenerator: true,
  },
  "Runway (video)": {
    label: "Runway (video)",
    displayName: "Runway",
    maker: "Runway Gen",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Runway (video)"],
    isGenerator: true,
  },
  "Veo (video)": {
    label: "Veo (video)",
    displayName: "Google Veo",
    maker: "Google DeepMind · Flow",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Veo (video)"],
    isGenerator: true,
  },
  "Kling (video)": {
    label: "Kling (video)",
    displayName: "Kling AI",
    maker: "Kuaishou",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Kling (video)"],
    isGenerator: true,
  },
  "Luma (video)": {
    label: "Luma (video)",
    displayName: "Luma Ray",
    maker: "Luma AI",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Luma (video)"],
    isGenerator: true,
  },
  "Pika (video)": {
    label: "Pika (video)",
    displayName: "Pika",
    maker: "Pika Labs",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Pika (video)"],
    isGenerator: true,
  },
  "Hailuo / MiniMax (video)": {
    label: "Hailuo / MiniMax (video)",
    displayName: "Hailuo AI",
    maker: "MiniMax",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["Hailuo / MiniMax (video)"],
    isGenerator: true,
  },
  "PixVerse / AI Video": {
    label: "PixVerse / AI Video",
    displayName: "PixVerse / AI Video",
    maker: "Generative Video AI",
    verb: "Video dibuat dengan",
    logo: LABEL_LOGOS["PixVerse / AI Video"],
    isGenerator: true,
  },
};

/* Cleanly extract human-readable AI model identifier (e.g. seedream-5-0-pro, gpt-image-2.5, nano-banana-2.1, flux-3, wan-3.0) */
function extractModelHint(sample: string): string | null {
  const patterns = [
    /\b(seedream-[0-9]+(?:[.-][0-9]+)*(?:-(?:pro|lite|turbo|fast|ultra|mini|max))?)/i,
    /\b(seedance[- ][0-9]+(?:\.[0-9]+)?)/i,
    /\b(gpt-image-[0-9]+(?:[.-][0-9a-z]+)?|dall-e-[0-9])/i,
    /\b(nano[- ]?banana[- ][0-9]+(?:\.[0-9]+)?)/i,
    /\b(mai-image-[0-9]+(?:\.[0-9]+)?)/i,
    /\b(imagen[- ][0-9]+(?:\.[0-9]+)?(?:-(?:ultra|fast|pro))?)/i,
    /\b(flux[ .-][0-9]+(?:\.[0-9]+)?(?:-(?:pro|dev|schnell|ultra|max))?)/i,
    /\b(wan[- ][0-9]+(?:\.[0-9]+)?)/i,
    /\b(firefly[- ](?:image[- ])?[0-9]+(?:\.[0-9]+)?)/i,
    /\b(midjourney[- ]v?[0-9]+(?:\.[0-9]+)?)/i,
    /\b(ideogram[- ]v?[0-9]+(?:\.[0-9]+)?)/i,
    /\b(recraft[- ]v?[0-9]+(?:\.[0-9]+)?)/i,
    /\b(veo[- ][0-9]+(?:\.[0-9]+)?|sora[- ][0-9]+(?:\.[0-9]+)?|kling[- ][0-9]+(?:\.[0-9]+)?|gen-4\.5|ray[- ]3(?:\.[0-9]+)?)/i,
  ];
  for (const re of patterns) {
    const m = sample.match(re);
    if (m?.[1]) {
      const cleaned = m[1].replace(/[-_.]+$/, "");
      if (cleaned.length >= 4 && cleaned.length <= 32) return cleaned;
    }
  }
  return null;
}

/* Reject raw binary CBOR/JUMBF noise so Prompt AI box only displays genuine human-readable prompts. */
function isReadablePromptCandidate(text: string): boolean {
  if (text.length < 14) return false;
  if (/[\uFFFD\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) return false;
  if (/softwareAgent|BytePlus|ModelArk|c2pa\.|jumbf|log_id|claim_generator|digitalSourceType|dnameq|gversion/i.test(text)) {
    return false;
  }
  /* Must contain at least 3 word-like tokens separated by spaces */
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return false;
  /* Reject single giant base64/CBOR glued tokens */
  if (words.some(w => w.length > 42 && !/^https?:\/\//i.test(w))) return false;
  return true;
}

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

  const sample = full.slice(0, 4 * 1024 * 1024);
  const modelHint = extractModelHint(sample);

  const interesting: string[] = [];
  const seen = new Set<string>();
  const re = /(?:prompt|negative prompt|parameters|steps:\s*\d+|cfg scale:\s*\d+)[^\n\r]{4,160}/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sample)) !== null && interesting.length < 3) {
    const s = m[0].trim().replace(/\s+/g, " ");
    if (isReadablePromptCandidate(s) && !seen.has(s)) {
      seen.add(s);
      interesting.push(s.slice(0, 180));
    }
  }

  const aiLabels = found.filter(lbl => lbl !== "C2PA Content Credentials");
  const hasAI = aiLabels.length > 0;

  return { found, types, interesting, hasAI, modelHint };
}

/* Build a human-centric provenance summary ("Dibuat dengan OpenAI", "Dibuat dengan Seedream", etc.) */
export function detectOriginSummary(
  scan: ScanResult | null | undefined,
  inspection: Inspection | null | undefined,
  allRemovedOrFound: string[],
): OriginSummary | null {
  const found = scan?.found ?? [];
  const primaryKey = found.find(lbl => BRAND_REGISTRY[lbl]?.isGenerator);

  if (primaryKey) {
    const meta = BRAND_REGISTRY[primaryKey];
    const parts: string[] = [meta.maker];
    if (scan?.modelHint && !meta.maker.toLowerCase().includes(scan.modelHint.toLowerCase())) {
      parts.push(scan.modelHint);
    } else if (
      inspection?.c2paSummary?.claimGenerator &&
      !inspection.c2paSummary.claimGenerator.toLowerCase().includes(meta.displayName.toLowerCase()) &&
      inspection.c2paSummary.claimGenerator.length <= 40
    ) {
      parts.push(inspection.c2paSummary.claimGenerator);
    }
    const techTraces = allRemovedOrFound.filter(lbl => lbl !== primaryKey);
    return {
      brandKey: primaryKey,
      displayName: meta.displayName,
      maker: meta.maker,
      headline: `${meta.verb} ${meta.displayName}`,
      subtitle: parts.join(" · "),
      logo: meta.logo,
      kind: "ai",
      techTraces,
    };
  }

  /* Verified camera C2PA origin */
  if (inspection?.c2paSummary?.sourceType === "camera") {
    const gen = inspection.c2paSummary.claimGenerator || "Kamera terverifikasi C2PA";
    const techTraces = allRemovedOrFound.filter(lbl => lbl !== "C2PA Content Credentials");
    return {
      brandKey: "Camera C2PA",
      displayName: gen,
      maker: "Foto kamera asli (C2PA)",
      headline: `Diambil dengan ${gen}`,
      subtitle: "Kredensial kamera asli (C2PA)",
      logo: { svgId: "camera", mode: "pad" },
      kind: "camera",
      techTraces,
    };
  }

  /* Generic AI C2PA without known brand name */
  if (inspection?.c2paSummary?.sourceType === "ai") {
    const gen = inspection.c2paSummary.claimGenerator;
    const techTraces = allRemovedOrFound.filter(lbl => lbl !== "Penanda resmi konten AI");
    return {
      brandKey: "AI C2PA",
      displayName: gen || "Generator AI",
      maker: "Penanda C2PA Content Credentials",
      headline: gen ? `Dibuat dengan ${gen}` : "Dibuat dengan AI",
      subtitle: "Teridentifikasi via C2PA Content Credentials",
      logo: { svgId: "c2pa", mode: "pad" },
      kind: "ai",
      techTraces,
    };
  }

  return null;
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
