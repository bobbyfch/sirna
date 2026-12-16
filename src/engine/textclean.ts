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

/** Auto-redact Indonesian PII, infra IPs/MACs, and developer API secrets/JWTs 100% locally (0 KB). */
export function redactSensitiveText(input: string): TextPiiResult {
  const rules: Array<{ label: string; re: RegExp; mask: string | ((...args: string[]) => string); isEnv?: boolean }> = [
    {
      label: "Private Key",
      re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      mask: "[KEY-DISENSOR]",
    },
    {
      label: "API Key / Token",
      re: /\b(?:sk-(?:ant-|proj_)?[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,})\b/g,
      mask: "[TOKEN-DISENSOR]",
    },
    {
      label: "Bearer / Auth",
      re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/gi,
      mask: "Bearer [TOKEN-DISENSOR]",
    },
    {
      label: "Secret .env",
      re: /(\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|PWD|API_KEY|PRIVATE_KEY|DATABASE_URL|ACCESS_KEY)\s*=\s*)([^\s"'`\r\n]+|"[^"\r\n]+"|'[^'\r\n]+')/gi,
      mask: "$1[SECRET-DISENSOR]",
      isEnv: true,
    },
    { label: "Email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, mask: "[EMAIL-DISENSOR]" },
    { label: "NPWP", re: /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g, mask: "[NPWP-DISENSOR]" },
    { label: "NIK (16 digit)", re: /\b\d{16}\b/g, mask: "[NIK-DISENSOR]" },
    { label: "Kartu / Rekening", re: /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/g, mask: "[KARTU-DISENSOR]" },
    { label: "No. HP", re: /(?:\+62|62|0)8\d{2}[\s-]?\d{3,4}[\s-]?\d{3,5}\b/g, mask: "[HP-DISENSOR]" },
    { label: "IP Address", re: /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g, mask: "[IP-DISENSOR]" },
    { label: "MAC Address", re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g, mask: "[MAC-DISENSOR]" },
    { label: "Plat Nomor", re: /\b[A-Z]{1,2}\s+\d{1,4}\s+[A-Z]{1,3}\b/g, mask: "[PLAT-DISENSOR]" },
  ];

  let text = input;
  const categories: Array<{ label: string; count: number }> = [];
  let totalMasked = 0;

  for (const r of rules) {
    let count = 0;
    if (r.isEnv) {
      text = text.replace(r.re, (_full, prefix: string, val: string) => {
        if (/^\[[A-Z-]+-DISENSOR\]$/.test(val)) return _full;
        count++;
        return `${prefix}[SECRET-DISENSOR]`;
      });
    } else {
      text = text.replace(r.re, () => {
        count++;
        return r.mask as string;
      });
    }
    if (count > 0) {
      totalMasked += count;
      categories.push({ label: r.label, count });
    }
  }

  return { redacted: text, totalMasked, categories };
}

export interface LlmVaultEntry {
  token: string;
  original: string;
  category: string;
}

export interface LlmAnonymizeResult {
  anonymized: string;
  vault: LlmVaultEntry[];
  totalReplaced: number;
  categories: Array<{ label: string; count: number }>;
}

/**
 * Reversible RAM-only anonymizer for ChatGPT/Claude prompts & dev logs.
 * Assigns consistent tokens ([EMAIL_1], [TOKEN_1], [TERM_1], etc.) using collision-free sentinels
 * so identical values keep the same alias and AI replies can be restored 100% locally.
 */
export function anonymizeTextForLlm(
  input: string,
  customTermsInput: string | string[] = [],
  existingVault: LlmVaultEntry[] = [],
): LlmAnonymizeResult {
  const vault: LlmVaultEntry[] = existingVault.map(e => ({ ...e }));
  const valToPlaceholder = new Map<string, string>();
  const prefixCounts = new Map<string, number>();
  existingVault.forEach((entry, idx) => {
    const m = /^\[([A-Z]+)_(\d+)\]$/.exec(entry.token);
    if (m) {
      const prefix = m[1];
      const num = Number(m[2]);
      prefixCounts.set(prefix, Math.max(prefixCounts.get(prefix) ?? 0, num));
      valToPlaceholder.set(`${prefix}::${entry.original}`, `\uE100${idx}\uE101`);
    }
  });
  const catCounts = new Map<string, number>();
  let totalReplaced = 0;
  let text = input;

  const allocSentinel = (prefix: string, category: string, original: string): string => {
    const key = `${prefix}::${original}`;
    let sentinel = valToPlaceholder.get(key);
    if (!sentinel) {
      const nextNum = (prefixCounts.get(prefix) ?? 0) + 1;
      prefixCounts.set(prefix, nextNum);
      const token = `[${prefix}_${nextNum}]`;
      const idx = vault.length;
      vault.push({ token, original, category });
      sentinel = `\uE100${idx}\uE101`;
      valToPlaceholder.set(key, sentinel);
    }
    totalReplaced++;
    catCounts.set(category, (catCounts.get(category) ?? 0) + 1);
    return sentinel;
  };

  /* 1. Custom "Always-Hide" terms first (longest first to preserve multi-word phrases) */
  const rawTerms = Array.isArray(customTermsInput)
    ? customTermsInput
    : customTermsInput.split(/[\n,;]+/);
  const terms = [...new Set(rawTerms.map(s => s.trim()).filter(s => s.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Literal user term: every RegExp metacharacter is escaped above; only fixed boundaries are added.
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
    const re = new RegExp(`(?<![A-Za-z0-9_\\uE100])${escaped}(?![A-Za-z0-9_\\uE101])`, "gi");
    text = text.replace(re, m => allocSentinel("TERM", "Istilah Kustom", m));
  }

  /* 2. Built-in Secrets, Infra & PII patterns (safe against sentinel range) */
  const rules: Array<{ prefix: string; label: string; re: RegExp; isEnv?: boolean }> = [
    {
      prefix: "KEY",
      label: "Private Key",
      re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    },
    {
      prefix: "TOKEN",
      label: "API Key / Token",
      re: /\b(?:sk-(?:ant-|proj_)?[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,})\b/g,
    },
    {
      prefix: "TOKEN",
      label: "Bearer / Auth",
      re: /\bBearer\s+([A-Za-z0-9._~+/=-]{16,})\b/gi,
    },
    {
      prefix: "SECRET",
      label: "Secret .env",
      re: /(\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|PWD|API_KEY|PRIVATE_KEY|DATABASE_URL|ACCESS_KEY)\s*=\s*)([^\s"'`\r\n\uE100]+|"[^"\r\n\uE100]+"|'[^'\r\n\uE100]+')/gi,
      isEnv: true,
    },
    { prefix: "EMAIL", label: "Email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
    { prefix: "NPWP", label: "NPWP", re: /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g },
    { prefix: "NIK", label: "NIK (16 digit)", re: /\b\d{16}\b/g },
    { prefix: "CARD", label: "Kartu / Rekening", re: /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}\b/g },
    { prefix: "PHONE", label: "No. HP", re: /(?:\+62|62|0)8\d{2}[\s-]?\d{3,4}[\s-]?\d{3,5}\b/g },
    { prefix: "IP", label: "IP Address", re: /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g },
    { prefix: "MAC", label: "MAC Address", re: /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g },
    { prefix: "PLATE", label: "Plat Nomor", re: /\b[A-Z]{1,2}\s+\d{1,4}\s+[A-Z]{1,3}\b/g },
  ];

  for (const r of rules) {
    if (r.isEnv) {
      text = text.replace(r.re, (_full, prefix: string, val: string) => {
        return `${prefix}${allocSentinel(r.prefix, r.label, val)}`;
      });
    } else if (r.label === "Bearer / Auth") {
      text = text.replace(r.re, (_full, secretPart: string) => {
        return `Bearer ${allocSentinel(r.prefix, r.label, secretPart)}`;
      });
    } else {
      text = text.replace(r.re, m => allocSentinel(r.prefix, r.label, m));
    }
  }

  /* 3. Resolve sentinels -> clean readable [TYPE_N] placeholders */
  const anonymized = text.replace(/\uE100(\d+)\uE101/g, (_, idxStr: string) => {
    const entry = vault[Number(idxStr)];
    return entry ? entry.token : "";
  });

  const categories = Array.from(catCounts.entries()).map(([label, count]) => ({ label, count }));
  return { anonymized, vault, totalReplaced, categories };
}

/** Restore anonymized [TYPE_N] tokens in an LLM reply back to original strings using the RAM vault. */
export function restoreAnonymizedText(
  input: string,
  vault: LlmVaultEntry[],
): { restored: string; count: number } {
  if (!vault.length || !input) return { restored: input, count: 0 };
  let out = input;
  let count = 0;
  for (const entry of vault) {
    if (!entry.token) continue;
    out = out.replaceAll(entry.token, () => {
      count++;
      return entry.original;
    });
  }
  return { restored: out, count };
}

export interface TrackingUrlCleanResult {
  cleaned: string;
  urlsCleaned: number;
  paramsRemoved: number;
}

const GLOBAL_TRACKING_PARAMS = new Set([
  "fbclid",
  "fb_action_ids",
  "fb_source",
  "gclid",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "mc_tc",
  "vero_id",
  "_hsenc",
  "_hsmi",
  "mkt_tok",
  "s_kwcid",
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

export type UrlRiskLevel = "safe" | "warn" | "danger";

export interface UrlSafetyReport {
  urlsFound: number;
  level: UrlRiskLevel;
  reasonsId: string[];
  reasonsEn: string[];
}

const SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "s.id",
  "cutt.ly",
  "rb.gy",
  "is.gd",
  "rebrand.ly",
  "shorturl.at",
  "t.ly",
  "ow.ly",
  "tiny.cc",
]);

const SUSPICIOUS_TLDS = /\.(xyz|top|click|buzz|cfd|icu|vip|tk|ml|ga|gq|cf|work|loan|rest|monster)$/i;
const IMPERSONATED_BRANDS = /(bca|bri|brimo|mandiri|livin|bni|bsi|dana|ovo|gopay|shopeepay|bpjs|dukcapil|sscasn|cpns|pajak|djp|jne|jnt|posindonesia|paypal|apple|icloud|microsoft|netflix)/i;
const PHISH_TERMS = /(verifikasi|aktivasi|tarif[-_]?baru|klaim|hadiah|undian|blokir|suspend|unlock|confirm[-_]?account|login[-_]?update)/i;

/** 100% offline heuristic safety check for pasted URLs (detects .APK WA scams, phishing lookalikes, punycode, raw IPs, shortlinks, HTTP). */
export function inspectUrlSafety(input: string): UrlSafetyReport {
  const urlRe = /https?:\/\/[^\s<>"')]+/gi;
  const matches = input.match(urlRe) ?? [];
  if (matches.length === 0) {
    return { urlsFound: 0, level: "safe", reasonsId: [], reasonsEn: [] };
  }

  let level: UrlRiskLevel = "safe";
  const reasonsId = new Set<string>();
  const reasonsEn = new Set<string>();

  const escalate = (next: UrlRiskLevel) => {
    if (next === "danger" || (next === "warn" && level === "safe")) level = next;
  };

  for (const raw of matches) {
    const core = raw.replace(/[.,!?;:]+$/, "");
    let parsed: URL;
    try {
      parsed = new URL(core);
    } catch {
      continue;
    }
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();
    const fullLower = `${host}${pathLower}${parsed.search.toLowerCase()}`;

    if (/\.(apk|exe|msi|scr|bat|vbs)(\?|$)/i.test(pathLower)) {
      escalate("danger");
      reasonsId.add("Tautan unduh langsung file berbahaya (.APK / .EXE) · rawan penipuan");
      reasonsEn.add("Direct executable/APK download link · high scam/malware risk");
    }

    if (host.includes("xn--")) {
      escalate("danger");
      reasonsId.add("Domain memakai karakter mirip/Punycode (xn--) · potensi phishing");
      reasonsEn.add("Punycode/homograph domain (xn--) · potential spoofing");
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      escalate("danger");
      reasonsId.add("Link menuju alamat IP mentah tanpa domain resmi");
      reasonsEn.add("Link points to a raw IP address instead of a verified domain");
    }

    const isOfficialIdGovOrBank =
      host.endsWith(".go.id") ||
      host.endsWith(".co.id") ||
      host.endsWith(".ac.id") ||
      host.endsWith(".or.id") ||
      host === "bca.co.id" ||
      host === "bri.co.id" ||
      host === "bankmandiri.co.id" ||
      host === "dana.id";

    if (!isOfficialIdGovOrBank && IMPERSONATED_BRANDS.test(host) && (SUSPICIOUS_TLDS.test(host) || PHISH_TERMS.test(fullLower))) {
      escalate("danger");
      reasonsId.add("Menyerupai nama bank/instansi di domain tidak resmi · waspada phishing");
      reasonsEn.add("Impersonates a bank/official brand on an unofficial domain · phishing risk");
    }

    if (SHORTENER_HOSTS.has(host)) {
      escalate("warn");
      reasonsId.add(`Memakai shortlink (${host}) yang menyembunyikan alamat tujuan asli`);
      reasonsEn.add(`Uses a URL shortener (${host}) that hides the real destination`);
    }

    if (parsed.protocol === "http:") {
      escalate("warn");
      reasonsId.add("Belum memakai HTTPS terenkripsi (http://)");
      reasonsEn.add("Uses unencrypted HTTP instead of HTTPS");
    }
  }

  return {
    urlsFound: matches.length,
    level,
    reasonsId: [...reasonsId],
    reasonsEn: [...reasonsEn],
  };
}


