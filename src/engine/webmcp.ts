/* Sirna — Browser-Native WebMCP (W3C Community Group Draft, Nov 2026) Local Tool Registration.
   Exposes 4 safe, read-only, 100% browser-local privacy utilities to compatible AI browser agents.
   Zero file system mutation, zero secret exposure, zero network uploads. */

import {
  cleanInvisibleText,
  inspectUrlSafety,
  redactSensitiveText,
  stripTrackingUrls,
} from "./textclean";

export interface WebMcpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
  };
  execute: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

interface ModelContextLike {
  registerTool?: (
    tool: WebMcpToolDef,
    opts?: { signal?: AbortSignal },
  ) => void | Promise<unknown>;
}

export function createWebMcpTools(): WebMcpToolDef[] {
  return [
    {
      name: "sirna_get_capabilities",
      description:
        "Return Sirna's official origin, documented local-processing behavior and limitations, and supported media/document/text capabilities.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async () => ({
        name: "Sirna",
        edition: "Quiet Privacy (Dec 2026)",
        officialUrl: "https://sirna.limaraya.com/",
        repository: "https://github.com/bobbyfch/sirna",
        license: "GNU AGPL-3.0 (brand & trademarks reserved under TRADEMARKS.md)",
        privacyGuarantee: { // Legacy field name; describes design, not verified guarantees.
          localOnly: true,
          bytesUploaded: null,
          networkAudit: "not independently verified",
          limitations: "Not a safety or anonymity guarantee; required assets may use network",
          ramOnlyDefault: true,
          telemetry: false,
        },
        capabilities: {
          images: ["JPG", "PNG", "WebP", "HEIC", "SVG", "AVIF", "TIFF"],
          video: ["MP4 (moov/tkhd/mdhd scrub + stco/co64 patch)", "MOV", "WebM"],
          documents: ["PDF (strip scripts/EmbeddedFiles/ID, merge, split, rotate, watermark, e-sign)", "DOCX", "XLSX", "PPTX"],
          audio: ["MP3", "WAV", "M4A", "FLAC (lossless metadata strip + 4-stage voice disguise)"],
          redaction: ["Solid Black #050506 default; review output", "Visual blur/pixel masking", "Emoji", "Zoom/Pan canvas", "Auto face/QR/NIK OCR"],
          text: ["LLM Prompt Vault (RAM-only)", "Unicode AI watermark stripper", "URL tracker cleaner", "Offline phishing URL checker"],
        },
      }),
    },
    {
      name: "sirna_clean_text",
      description:
        "Locally normalize recognized invisible Unicode characters (zero-width, bidi, Unicode tags) and tracking query parameters (utm_*, igsh, fbclid, si) from pasted text.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text or links to sanitize locally." },
        },
        required: ["text"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async args => {
        const raw = typeof args.text === "string" ? args.text : "";
        const inv = cleanInvisibleText(raw);
        const url = stripTrackingUrls(inv.cleaned);
        return {
          cleanedText: url.cleaned,
          invisibleCharsRemoved: inv.removedCount + inv.normalizedSpaces,
          trackingParamsRemoved: url.paramsRemoved,
          urlsCleaned: url.urlsCleaned,
          processedLocally: true,
        };
      },
    },
    {
      name: "sirna_inspect_url_safety",
      description:
        "Inspect URLs offline for .APK malware links, punycode spoofing, raw IP hosts, bank impersonation, URL shorteners, and unencrypted HTTP.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "URL or message containing links to inspect offline." },
        },
        required: ["text"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async args => {
        const raw = typeof args.text === "string" ? args.text : "";
        const report = inspectUrlSafety(raw);
        return {
          ...report,
          processedLocally: true,
        };
      },
    },
    {
      name: "sirna_mask_sensitive_text",
      description:
        "Irreversibly mask PII and developer secrets (NIK, Indonesian phones, email, NPWP, card numbers, license plates, API keys, JWTs) locally.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Text to irreversibly mask locally." },
        },
        required: ["text"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async args => {
        const raw = typeof args.text === "string" ? args.text : "";
        const res = redactSensitiveText(raw);
        return {
          maskedText: res.redacted,
          totalMasked: res.totalMasked,
          categories: res.categories,
          processedLocally: true,
        };
      },
    },
  ];
}

/** Register read-only local Sirna tools into W3C WebMCP (`document.modelContext` / `navigator.modelContext`). */
export function registerSirnaWebMcp(): () => void {
  if (typeof document === "undefined" || typeof AbortController === "undefined") {
    return () => {};
  }
  const docCtx = (document as unknown as { modelContext?: ModelContextLike }).modelContext;
  const navCtx =
    typeof navigator !== "undefined"
      ? (navigator as unknown as { modelContext?: ModelContextLike }).modelContext
      : undefined;
  const ctx = docCtx ?? navCtx;
  if (!ctx || typeof ctx.registerTool !== "function") {
    return () => {};
  }

  const controller = new AbortController();
  const tools = createWebMcpTools();
  for (const tool of tools) {
    try {
      const registration = ctx.registerTool(tool, { signal: controller.signal });
      void Promise.resolve(registration).catch(() => {
        /* Ignore asynchronous browser permission, duplicate, or abort rejections. */
      });
    } catch {
      /* ignore browser WebMCP permission or duplicate registration differences */
    }
  }
  return () => controller.abort();
}
