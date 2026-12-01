/* Sirna v2 — 100% browser-local invisible Unicode & AI text stealth watermark cleaner (0 KB dependencies). */

export interface TextFinding {
  codePoint: string;
  name: string;
  count: number;
}

export interface TextCleanResult {
  cleaned: string;
  removedCount: number;
  normalizedSpaces: number;
  findings: TextFinding[];
}

const INVISIBLE_NAMES: Record<number, string> = {
  0x200b: "Zero-Width Space (ZWSP)",
  0x200c: "Zero-Width Non-Joiner (ZWNJ)",
  0x200d: "Zero-Width Joiner (ZWJ)",
  0x200e: "Left-to-Right Mark",
  0x200f: "Right-to-Left Mark",
  0x202a: "Bidi LRE",
  0x202b: "Bidi RLE",
  0x202c: "Bidi PDF",
  0x202d: "Bidi LRO",
  0x202e: "Bidi RLO",
  0x2060: "Word Joiner",
  0x2061: "Function Application",
  0x2062: "Invisible Times",
  0x2063: "Invisible Separator",
  0x2064: "Invisible Plus",
  0x2066: "Bidi LRI",
  0x2067: "Bidi RLI",
  0x2068: "Bidi FSI",
  0x2069: "Bidi PDI",
  0x00ad: "Soft Hyphen",
  0xfeff: "Byte Order Mark (BOM)",
  0x034f: "Combining Grapheme Joiner",
  0x180e: "Mongolian Vowel Separator",
};

const SPECIAL_SPACE_NAMES: Record<number, string> = {
  0x00a0: "Non-Breaking Space (NBSP)",
  0x202f: "Narrow No-Break Space",
  0x2007: "Figure Space",
  0x2008: "Punctuation Space",
  0x2009: "Thin Space",
  0x200a: "Hair Space",
};

function isTagBlock(cp: number): boolean {
  return cp >= 0xe0000 && cp <= 0xe007f;
}

function isVariationSelectorSupplement(cp: number): boolean {
  return cp >= 0xe0100 && cp <= 0xe01ef;
}

function fmtCodePoint(cp: number): string {
  return "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
}

/** Detect and remove invisible Unicode watermark characters & normalize stealth spaces. */
export function cleanInvisibleText(input: string): TextCleanResult {
  const counts = new Map<string, TextFinding>();
  let removedCount = 0;
  let normalizedSpaces = 0;
  const out: string[] = [];

  const record = (cp: number, name: string) => {
    const key = fmtCodePoint(cp);
    const existing = counts.get(key);
    if (existing) existing.count++;
    else counts.set(key, { codePoint: key, name, count: 1 });
  };

  for (const ch of input) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;

    if (cp in INVISIBLE_NAMES) {
      record(cp, INVISIBLE_NAMES[cp]);
      removedCount++;
      continue;
    }
    if (isTagBlock(cp)) {
      record(cp, "Unicode Tag Steganography");
      removedCount++;
      continue;
    }
    if (isVariationSelectorSupplement(cp)) {
      record(cp, "Variation Selector Supplement");
      removedCount++;
      continue;
    }
    if (cp in SPECIAL_SPACE_NAMES) {
      record(cp, SPECIAL_SPACE_NAMES[cp]);
      normalizedSpaces++;
      out.push(" ");
      continue;
    }
    out.push(ch);
  }

  return {
    cleaned: out.join(""),
    removedCount,
    normalizedSpaces,
    findings: Array.from(counts.values()).sort((a, b) => b.count - a.count),
  };
}

export interface TextPiiResult {
  redacted: string;
  totalMasked: number;
  categories: Array<{ label: string; count: number }>;
}

/** Auto-redact Indonesian PII (NIK, Phone, Email, Card/Account, API Keys) 100% locally (0 KB). */
export function redactSensitiveText(input: string): TextPiiResult {
  const rules: Array<{ label: string; re: RegExp; mask: string }> = [
    { label: "API Key / Token", re: /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})\b/g, mask: "[TOKEN-DISENSOR]" },
    { label: "Email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, mask: "[EMAIL-DISENSOR]" },
    { label: "NPWP", re: /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g, mask: "[NPWP-DISENSOR]" },
    { label: "NIK (16 digit)", re: /\b\d{16}\b/g, mask: "[NIK-DISENSOR]" },
    { label: "Kartu / Rekening", re: /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, mask: "[KARTU-DISENSOR]" },
    { label: "No. HP", re: /(?:\+62|62|0)8\d{2}[\s-]?\d{3,4}[\s-]?\d{3,5}\b/g, mask: "[HP-DISENSOR]" },
    { label: "Plat Nomor", re: /\b[A-Z]{1,2}\s+\d{1,4}\s+[A-Z]{1,3}\b/g, mask: "[PLAT-DISENSOR]" },
  ];

  let text = input;
  const categories: Array<{ label: string; count: number }> = [];
  let totalMasked = 0;

  for (const r of rules) {
    let count = 0;
    text = text.replace(r.re, () => {
      count++;
      return r.mask;
    });
    if (count > 0) {
      totalMasked += count;
      categories.push({ label: r.label, count });
    }
  }

  return { redacted: text, totalMasked, categories };
}

export interface TrackingUrlCleanResult {
  cleaned: string;
  urlsCleaned: number;
  paramsRemoved: number;
}

const GLOBAL_TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "igsh",
  "igshid",
  "ig_rid",
  "si",
  "feature",
  "pp",
  "is_from_webapp",
  "sender_device",
  "sender_web_id",
  "_r",
  "_t",
  "sec_uid",
  "u_code",
  "share_item_id",
  "share_app_id",
  "sp_atk",
  "xptdk",
  "extparam",
  "whid",
  "aff_short_key",
  "publish_id",
  "ref_src",
  "ref_url",
]);

/** Strip tracking query parameters (UTM, IG igsh, YouTube si, TikTok, Shopee, Tokopedia, X, FB) locally. */
export function stripTrackingUrls(input: string): TrackingUrlCleanResult {
  let urlsCleaned = 0;
  let paramsRemoved = 0;
  const urlRe = /https?:\/\/[^\s<>"')]+/gi;

  const cleaned = input.replace(urlRe, rawUrl => {
    /* Preserve trailing sentence punctuation */
    const trailMatch = rawUrl.match(/[.,!?;:]+$/);
    const trail = trailMatch ? trailMatch[0] : "";
    const core = trail ? rawUrl.slice(0, -trail.length) : rawUrl;
    try {
      const parsed = new URL(core);
      const host = parsed.hostname.toLowerCase();
      const isX = host === "x.com" || host.endsWith(".x.com") || host === "twitter.com" || host.endsWith(".twitter.com");
      const toDelete: string[] = [];
      for (const key of parsed.searchParams.keys()) {
        const lower = key.toLowerCase();
        if (lower.startsWith("utm_") || GLOBAL_TRACKING_PARAMS.has(lower) || (isX && (lower === "s" || lower === "t"))) {
          toDelete.push(key);
        }
      }
      if (toDelete.length === 0) return rawUrl;
      for (const k of toDelete) parsed.searchParams.delete(k);
      urlsCleaned++;
      paramsRemoved += toDelete.length;
      return parsed.toString() + trail;
    } catch {
      return rawUrl;
    }
  });

  return { cleaned, urlsCleaned, paramsRemoved };
}

