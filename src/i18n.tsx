import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "id" | "en";

interface I18nContextValue {
  lang: Lang;
  isEn: boolean;
  setLang: (next: Lang) => void;
  t: (idText: string, enText: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "id",
  isEn: false,
  setLang: () => {},
  t: idText => idText,
});

const STORAGE_KEY = "sirna_lang";

function readInitialLang(): Lang {
  if (typeof window === "undefined") return "id";
  try {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (param === "en" || param === "id") return param;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "id") return saved;
  } catch {
    /* ignore storage restrictions */
  }
  return "id";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      const url = new URL(window.location.href);
      if (next === "en") url.searchParams.set("lang", "en");
      else url.searchParams.delete("lang");
      window.history.replaceState({}, "", url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
    document.title =
      lang === "en"
        ? "Sirna · Zero-Trace Privacy Airlock · Strip EXIF/C2PA, Blur Redact & LLM Vault Locally"
        : "Sirna · Privasi Tanpa Jejak · Hapus Metadata, Sensor Blur, Vault AI & PDF 100% Lokal";
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute(
        "content",
        lang === "en"
          ? "100% browser-local Zero-Trace Privacy Airlock: strip EXIF, GPS, C2PA & MP4 moov, blur or black-out IDs with zoom/pan, mask LLM prompts in RAM, sanitize PDF/Office/Audio with 0 KB uploaded."
          : "Ruang privasi tanpa jejak 100% lokal di browser: hapus paksa EXIF/GPS/C2PA/MP4 moov, sensor Blur/Hitam e-KTP + watermark dengan zoom/pan, samarkan prompt LLM di RAM, bersihkan SVG/FLAC/Office, dan olah PDF tanpa upload 0 KB.",
      );
    }
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) {
      canonEl.setAttribute(
        "href",
        lang === "en" ? "https://sirna.limaraya.com/?lang=en" : "https://sirna.limaraya.com/",
      );
    }
  }, [lang]);

  const t = useCallback((idText: string, enText: string) => (lang === "en" ? enText : idText), [lang]);

  return (
    <I18nContext.Provider value={{ lang, isEn: lang === "en", setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function LangToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <div
      role="group"
      aria-label={lang === "en" ? "Language switcher" : "Pilih bahasa"}
      className="inline-flex h-8 items-center rounded-full border border-[var(--line)] bg-[var(--subtle)] p-0.5 telemetry-mono text-[10.5px] font-bold"
    >
      {(["id", "en"] as const).map(code => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            data-lang={code}
            aria-pressed={active}
            onClick={() => setLang(code)}
            className={`h-full rounded-full uppercase transition-colors ${
              compact ? "px-2" : "px-2.5"
            } ${
              active
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
