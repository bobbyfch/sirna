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
