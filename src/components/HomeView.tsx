import { useState, type DragEvent } from "react";
import { motion } from "motion/react";
import {
  Check,
  Download,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Moon,
  Plus,
  QrCode,
  ScanFace,
  ScanText,
  Sun,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  CopySimple,
  EyeSlash,
  FilePdf,
  Sparkle,
  TextAa,
} from "@phosphor-icons/react";
import type { HistoryEntry } from "../history";
import { formatBytes } from "../engine/media";
import type { LocalPrivacyStats } from "../engine/stats";
import { cleanInvisibleText, inspectUrlSafety, redactSensitiveText, stripTrackingUrls } from "../engine/textclean";
import { LangToggle, useI18n } from "../i18n";
import type { HomeMode } from "../types";

interface HomeViewProps {
  dark: boolean;
  homeMode: HomeMode;
  onChangeHomeMode: (mode: HomeMode) => void;
  onToggleTheme: () => void;
  onPickFiles: () => void;
  onPickVideo: () => void;
  onPickFolder: () => void;
  onDropFiles: (files: File[]) => void;
  onTrySample: (index: number) => void;
  sampleLoading: number | null;
  onTryDocSample: (kind: "pdf" | "docx" | "wav") => void;
  docSampleLoading: "pdf" | "docx" | "wav" | null;
  onTryRedactSample: (kind: "pii" | "qr") => void;
  redactSampleLoading: "pii" | "qr" | null;
  localStats: LocalPrivacyStats;
  onResetStats: () => void;
  queueCount: number;
  onResumeEditor: () => void;
  history: HistoryEntry[];
  historyThumbs: Record<number, string>;
  onOpenHistory: (id: number) => void;
  onDownloadHistory: (id: number) => void;
  onDeleteHistory: (id: number) => void;
  onClearHistory: () => void;
  onToast: (msg: string) => void;
  isTouch: boolean;
  canPickFolder: boolean;
}

const SAMPLES = [
  { idx: 0, name: "Potret", nameEn: "Portrait", img: "/assets/samples/portrait-studio.webp", logo: "/assets/logos/openai.png", pad: true, alt: "Potret studio" },
  { idx: 1, name: "Produk", nameEn: "Product", img: "/assets/samples/matcha-cafe.webp", logo: "/assets/logos/midjourney.png", pad: false, alt: "Produk kafe" },
  { idx: 2, name: "Malam", nameEn: "Night", img: "/assets/samples/tokyo-rain.webp", logo: "/assets/logos/gemini.png", pad: true, alt: "Jalan malam" },
  { idx: 3, name: "Vila", nameEn: "Villa", img: "/assets/samples/bali-villa.webp", logo: "/assets/logos/firefly.png", pad: false, alt: "Vila tropis" },
];

const HOME_MODES: Array<{
  id: HomeMode;
  label: string;
  labelEn: string;
  icon: typeof Sparkle;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  formats: string;
  formatsEn: string;
  cta: string;
  ctaEn: string;
}> = [
  {
    id: "all",
    label: "Bersihkan",
    labelEn: "Clean",
    icon: Sparkle,
    title: "Taruh foto atau file di sini",
    titleEn: "Drop files here",
    subtitle: "Hapus label AI, lokasi GPS, info kamera & kecilkan ukuran buat WA / CPNS / kerja",
    subtitleEn: "Strip AI labels, C2PA, GPS & metadata or smart-compress under any size limit",
    formats: "JPG · PNG · WebP · HEIC · MP4 · PDF · DOCX · MP3/WAV/M4A",
    formatsEn: "JPG · PNG · WebP · HEIC · MP4 · PDF · DOCX · MP3/WAV/M4A",
    cta: "Pilih File",
    ctaEn: "Choose Files",
  },
  {
    id: "redact",
    label: "Sensor & Scan",
    labelEn: "Redact & Scan",
    icon: EyeSlash,
    title: "Sensor KTP, scan rapi & bikin pas foto",
    titleEn: "Redact IDs, clean paper scan & ID photo",
    subtitle: "Blur wajah/QR/NIK otomatis, scan kertas putih bersih tanpa watermark, pas foto merah/biru & ambil teks",
    subtitleEn: "Watermark-free paper scan, auto-redact faces/QR/PII, red/blue ID photo & local OCR",
    formats: "JPG · PNG · WebP · HEIC · Bisa langsung jadi PDF bersih",
    formatsEn: "JPG · PNG · WebP · HEIC · Export directly to clean PDF",
    cta: "Pilih Foto / Dokumen",
    ctaEn: "Choose Photo / Document",
  },
  {
    id: "docs",
    label: "PDF & Audio",
    labelEn: "PDF & Audio",
    icon: FilePdf,
    title: "Gabung, pisah, tanda tangan & bersihkan PDF",
    titleEn: "Clean, merge, sign & watermark PDF",
    subtitle: "Hapus nama penulis/komentar di PDF & Word, gabung berkas lamaran, atau ubah suara audio",
    subtitleEn: "Strip author & annotations from PDF/Office, merge/split/sign PDFs, or disguise voice",
    formats: "PDF · DOCX · XLSX · PPTX · MP3 · WAV · M4A",
    formatsEn: "PDF · DOCX · XLSX · PPTX · MP3 · WAV · M4A",
    cta: "Pilih PDF / Word / Audio",
    ctaEn: "Choose PDF / Office / Audio",
  },
  {
    id: "text",
    label: "Teks & Link",
    labelEn: "Text & Links",
    icon: TextAa,
    title: "Cek link penipuan, bersihkan URL & teks AI",
    titleEn: "Check phishing links, strip trackers & AI text",
    subtitle: "Cek link .APK/phishing sebelum diklik, buang pelacak IG/TikTok/Shopee & sensor NIK/no HP",
    subtitleEn: "Offline .APK/phishing link check, strip UTM/igsh/fbclid trackers, mask PII & AI watermarks",
    formats: "Langsung di browser · 0 KB diupload",
    formatsEn: "100% browser-local · 0 KB uploaded",
    cta: "Bersihkan & Salin",
    ctaEn: "Clean & Copy",
  },
];

const FAQS = [
  {
    q: "Kenapa sosmed bisa tahu fotoku buatan AI?",
    qEn: "How do social platforms detect AI-generated images?",
    a: "Ada 2 cara deteksi sekarang: (1) metadata & label C2PA/EXIF yang nempel di file dan bisa dihapus bersih oleh Sirna, dan (2) watermark piksel/suara seperti SynthID yang menyatu di gambar sehingga tidak ada alat yang bisa menjamin hilang 100%.",
    aEn: "There are 2 detection layers in 2026: (1) embedded metadata & C2PA/EXIF containers which Sirna removes cleanly, and (2) pixel/audio watermarks like SynthID baked into the signal itself, which no metadata stripper can guarantee 100% removal of.",
  },
  {
    q: "Aman nggak buat KTP, bukti transfer, dan PDF lamaran?",
    qEn: "Is it safe for ID cards, bank receipts, and private PDFs?",
    a: "Aman banget. Semua proses (sensor KTP, scan kertas, watermark, sampai gabung PDF) jalan langsung di browser HP/laptopmu. File kamu nggak pernah diupload ke server mana pun.",
    aEn: "Yes. Every operation (auto-crop, OCR PII redaction, verification watermarks, PDF merge/sign) runs 100% locally in your browser. 0 KB of your files ever leave your device.",
  },
  {
    q: "File apa aja yang bisa diproses di sini?",
    qEn: "Which formats and privacy workflows are supported?",
    a: "Foto (JPG, PNG, WebP, HEIC iPhone), Video (MP4, MOV), PDF (bersihkan, gabung, pisah, tanda tangan & watermark), Word/Excel/PPT, Audio (MP3, WAV, M4A + ubah suara), sampai cek link penipuan .APK & hapus pelacak IG/TikTok/Shopee.",
    aEn: "Photos (JPG, PNG, WebP, iPhone HEIC), Videos (MP4, MOV), Documents (clean, merge, split, e-sign & watermark PDF; DOCX/XLSX/PPTX), Audio (MP3, WAV, M4A + voice anonymizer), plus AI text & URL tracker cleaner.",
  },
  {
    q: "Riwayat file bersih disimpan di mana?",
    qEn: "Where is my recent history stored?",
    a: "Cuma disimpan di browser HP/laptop ini saja (maksimal 20 file). Nggak pernah dikirim ke server dan bisa kamu hapus kapan aja.",
    aEn: "Only on this device (browser IndexedDB, up to 20 files). Never synced or uploaded anywhere, and clearable anytime.",
  },
];

const DOC_SAMPLES: Array<{
  kind: "pdf" | "docx" | "wav";
  label: string;
  labelEn: string;
  hint: string;
  hintEn: string;
  icon: typeof FileText;
}> = [
  { kind: "pdf", label: "PDF Rahasia", labelEn: "Private PDF", hint: "Author · 1 Anotasi/Komentar", hintEn: "Author · 1 Annotation", icon: FileText },
  { kind: "docx", label: "DOCX Internal", labelEn: "Internal DOCX", hint: "Penulis · Komentar · Revisi", hintEn: "Author · Comments · Tracked", icon: FileSpreadsheet },
  { kind: "wav", label: "Audio WAV", labelEn: "Audio WAV", hint: "C2PA · Samarkan Suara", hintEn: "C2PA · Voice Pitch", icon: FileAudio },
];

const SAMPLE_DIRTY_TEXT =
  "Laporan\u200B ini\u202Fdisusun\u200D otomatis\u200B oleh AI\u{E0061}. Hubungi Budi (NIK 3171051203900001, HP 0812-3456-7890, budi@contoh.id)\u202Fatau lihat https://www.instagram.com/p/sirna2026/?igsh=abc123&utm_source=ig_web";

export function HomeView({
  dark,
  homeMode,
  onChangeHomeMode,
  onToggleTheme,
  onPickFiles,
  onPickVideo,
  onPickFolder,
  onDropFiles,
  onTrySample,
  sampleLoading,
  onTryDocSample,
  docSampleLoading,
  onTryRedactSample,
  redactSampleLoading,
  localStats,
  onResetStats,
  queueCount,
  onResumeEditor,
  history,
  historyThumbs,
  onOpenHistory,
  onDownloadHistory,
  onDeleteHistory,
  onClearHistory,
  onToast,
  isTouch,
  canPickFolder,
}: HomeViewProps) {
  const { isEn, t } = useI18n();
  const [dragging, setDragging] = useState(false);
  const [rawText, setRawText] = useState("");
  const [copiedText, setCopiedText] = useState(false);

  const activeCfg = HOME_MODES.find(m => m.id === homeMode) ?? HOME_MODES[0];
  const textResult = homeMode === "text" && rawText ? cleanInvisibleText(rawText) : null;
  const urlResult = homeMode === "text" && rawText ? stripTrackingUrls(rawText) : null;
  const urlSafety = homeMode === "text" && rawText ? inspectUrlSafety(rawText) : null;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  };
  const handleDragLeave = () => setDragging(false);
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const list = Array.from(e.dataTransfer?.files ?? []);
    if (list.length) onDropFiles(list);
  };

  const handleCleanAndCopyText = async () => {
    if (!rawText) return;
    const inv = cleanInvisibleText(rawText);
    const url = stripTrackingUrls(inv.cleaned);
    setRawText(url.cleaned);
    const invTotal = inv.removedCount + inv.normalizedSpaces;
    const parts: string[] = [];
    if (invTotal > 0) parts.push(t(`${invTotal} karakter tersembunyi`, `${invTotal} hidden chars`));
    if (url.paramsRemoved > 0) parts.push(t(`${url.paramsRemoved} pelacak link`, `${url.paramsRemoved} link trackers`));
    try {
      await navigator.clipboard.writeText(url.cleaned);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
      onToast(
        parts.length > 0
          ? t(`${parts.join(" & ")} dibersihkan & disalin ✓`, `${parts.join(" & ")} cleaned & copied ✓`)
          : t("Teks & link sudah bersih & disalin ✓", "Text & links already clean & copied ✓"),
      );
    } catch {
      onToast(
        parts.length > 0
          ? t(`${parts.join(" & ")} dibersihkan ✓`, `${parts.join(" & ")} cleaned ✓`)
          : t("Teks sudah bersih ✓", "Text is clean ✓"),
      );
    }
  };

  return (
    <div className="motion-view min-h-dvh flex flex-col">
      {/* Limaraya Stealth Header (Liquid Glass + Nothing Telemetry Pill + ID/EN) */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] glass-chrome pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/logo.svg"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-[8px] shrink-0 shadow-[0_6px_14px_-6px_rgba(232,69,44,0.55)]"
            />
            <span className="text-[16px] font-extrabold tracking-[-0.04em]">Sirna</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 telemetry-mono text-[10px] font-bold text-[var(--muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--clean)] local-pulse" aria-hidden="true" />
              {t("0 KB · LOKAL", "0 KB · LOCAL")}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LangToggle compact />
            <button
              type="button"
              id="themeBtn"
              onClick={onToggleTheme}
              aria-label={dark ? t("Ganti ke mode terang", "Switch to light mode") : t("Ganti ke mode gelap", "Switch to dark mode")}
              aria-pressed={dark}
              className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--brand)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              id="topAddBtn"
              onClick={onPickFiles}
              className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-full bg-[var(--ink)] px-3 sm:px-4 text-[12.5px] sm:text-[13px] font-bold text-[var(--bg)] transition-opacity hover:opacity-88"
            >
              <Plus className="h-4 w-4" />
              <span>{t("File", "File")}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pb-12">
        {/* Centered Tool-First Hero & Single Action Stage */}
        <section id="heroSection" className="pt-6 sm:pt-10 pb-6 text-center">
          <div className="mb-3.5 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 telemetry-mono text-[10.5px] font-bold text-[var(--muted)] shadow-2xs">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--clean)] local-pulse" aria-hidden="true" />
            <span>{t("TANPA UPLOAD · 100% DI HP / LAPTOPMU", "0 KB UPLOADED · 100% BROWSER-LOCAL")}</span>
          </div>
          <h1 className="mx-auto max-w-3xl text-[clamp(34px,5.6vw,60px)] font-extrabold leading-[1.05] tracking-[-0.045em]">
            {t("Lebih sedikit jejak.", "Leave less trace.")}<br />
            <span className="text-[var(--brand)]">{t("Lebih tenang dibagikan.", "Keep full control.")}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] sm:text-[16.5px] leading-relaxed text-[var(--muted)]">
            {t(
              "Hapus label AI & lokasi GPS, sensor KTP/bukti transfer, scan kertas tanpa watermark, urus PDF, sampai cek link penipuan. Semua langsung di browser, tanpa upload.",
              "Strip AI labels, C2PA & GPS metadata, auto-redact IDs & faces, merge/sign/watermark PDFs, anonymize audio, and clean tracking links. 100% on your device.",
            )}
          </p>

          {localStats.filesCleaned > 0 && (
            <div
              id="localStatsBar"
              className="mt-3.5 inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full glass-pill px-3.5 py-1.5 text-[11.5px] font-semibold text-[var(--muted)]"
            >
              <span>
                <strong className="telemetry-mono font-extrabold text-[var(--ink)]">{localStats.filesCleaned}</strong>{" "}
                {t("file dibersihkan", "files cleaned")}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="telemetry-mono font-extrabold text-[var(--clean)]">{localStats.tracesRemoved}</strong>{" "}
                {t("jejak dihapus", "traces removed")}
              </span>
              {localStats.bytesSaved > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t("hemat", "saved")}{" "}
                    <strong className="telemetry-mono font-extrabold text-[var(--ink)]">{formatBytes(localStats.bytesSaved)}</strong>
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={onResetStats}
                aria-label={t("Reset statistik lokal", "Reset local stats")}
                title={t("Reset statistik lokal di perangkat ini", "Reset local stats on this device")}
                className="ml-0.5 text-[10.5px] font-bold text-[var(--muted)] underline decoration-[var(--line)] hover:text-[var(--danger)]"
              >
                Reset
              </button>
            </div>
          )}

          {queueCount > 0 && (
            <div className="mt-4 inline-flex items-center gap-2.5 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-1.5 pl-4 pr-2 text-xs font-semibold">
              <span>{t(`${queueCount} file di antrean`, `${queueCount} files in queue`)}</span>
              <button
                type="button"
                id="resumeBtn"
                onClick={onResumeEditor}
                className="rounded-full bg-[var(--brand)] px-3 py-1 text-xs font-bold text-white"
              >
                {t("Buka editor", "Open editor")}
              </button>
            </div>
          )}

          {/* Apple HIG Liquid Glass Segmented Tool Picker (WWDC 2026) */}
          <div className="mx-auto mt-6 max-w-[640px]">
            <div
              id="homeModeRail"
              role="group"
              aria-label={t("Pilih alat privasi", "Choose privacy tool")}
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-[18px] glass-pill p-1"
            >
              {HOME_MODES.map(m => {
                const Icon = m.icon;
                const active = homeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-home-mode={m.id}
                    aria-pressed={active}
                    onClick={() => onChangeHomeMode(m.id)}
                    className={`relative inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[13px] px-2.5 text-[12.5px] font-bold transition-colors ${
                      active ? "text-[var(--brand)]" : "text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="homeModePill"
                        transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        className="glass-pill-active absolute inset-0 rounded-[13px]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon weight="duotone" className="relative z-10 h-4 w-4 shrink-0" />
                    <span className="relative z-10 truncate">{isEn ? m.labelEn : m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Single Stage Card */}
          <div className="mx-auto mt-3.5 max-w-[640px] rounded-[24px] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[0_20px_50px_-36px_rgba(11,11,13,0.18)]">
            {homeMode === "text" ? (
              <div id="textCleanerStage" className="flex flex-col gap-3 rounded-[16px] bg-[var(--bg)] p-4 sm:p-5 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[17px] font-bold tracking-[-0.02em]">{isEn ? activeCfg.titleEn : activeCfg.title}</h2>
                    <p className="text-xs text-[var(--muted)]">{isEn ? activeCfg.subtitleEn : activeCfg.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      id="sampleTextBtn"
                      onClick={() => setRawText(SAMPLE_DIRTY_TEXT)}
                      className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--brand)] hover:border-[var(--brand)]"
                    >
                      {t("Coba teks contoh", "Try sample text")}
                    </button>
                    {rawText && (
                      <button
                        type="button"
                        onClick={() => setRawText("")}
                        className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--muted)] hover:text-[var(--ink)]"
                      >
                        {t("Kosongkan", "Clear")}
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="textCleanInput"
                  rows={5}
                  value={rawText}
                  onChange={e => setRawText(e.target.value)}
                  placeholder={t(
                    "Tempel teks AI atau link IG, TikTok, YouTube, Shopee di sini…",
                    "Paste AI text or Instagram, TikTok, YouTube, X, Amazon links here…",
                  )}
                  aria-label={t(
                    "Teks atau link untuk dibersihkan dari karakter tak terlihat dan parameter pelacak",
                    "Text or links to strip hidden Unicode watermarks and tracking parameters",
                  )}
                  className="w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-[13.5px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)]/70"
                />

                {textResult && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs">
                    {textResult.removedCount + textResult.normalizedSpaces + (urlResult?.paramsRemoved ?? 0) > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {textResult.removedCount + textResult.normalizedSpaces > 0 && (
                          <span className="font-bold text-[var(--brand)]">
                            {textResult.removedCount} tak terlihat
                            {textResult.normalizedSpaces > 0 ? ` · ${textResult.normalizedSpaces} spasi` : ""}
                          </span>
                        )}
                        {(urlResult?.paramsRemoved ?? 0) > 0 && (
                          <span className="rounded-md bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--brand)]">
                            {urlResult!.paramsRemoved} pelacak link
                          </span>
                        )}
                        {textResult.findings.slice(0, 2).map(f => (
                          <span
                            key={f.codePoint}
                            className="rounded-md bg-[var(--subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--muted)]"
                          >
                            {f.codePoint} ({f.count})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--clean)]">
                        <Check className="h-3.5 w-3.5" />
                        {t(
                          "Teks & link bersih (0 karakter tersembunyi, 0 pelacak)",
                          "Text & links are clean (0 hidden chars, 0 trackers)",
                        )}
                      </span>
                    )}
                  </div>
                )}

                {urlSafety && urlSafety.urlsFound > 0 && (
                  <div
                    id="urlSafetyBanner"
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      urlSafety.level === "danger"
                        ? "border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]"
                        : urlSafety.level === "warn"
                          ? "border-[var(--warn)]/35 bg-[var(--warn-soft)] text-[var(--warn)]"
                          : "border-[var(--clean)]/30 bg-[var(--clean-soft)] text-[var(--clean)]"
                    }`}
                  >
                    <strong className="block font-extrabold">
                      {urlSafety.level === "danger"
                        ? t("Waspada Link Berbahaya / Phishing", "Suspicious or Phishing Link Detected")
                        : urlSafety.level === "warn"
                          ? t("Perlu Hati-hati dengan Link Ini", "Proceed with Caution")
                          : t("Link Terlihat Aman (HTTPS · Cek Offline)", "Link Looks Safe (HTTPS · Offline Check)")}
                    </strong>
                    {(isEn ? urlSafety.reasonsEn : urlSafety.reasonsId).length > 0 && (
                      <ul className="mt-1 list-disc pl-4 text-[11.5px] font-medium leading-snug">
                        {(isEn ? urlSafety.reasonsEn : urlSafety.reasonsId).map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="telemetry-mono text-[10.5px] font-semibold text-[var(--muted)]">
                    {isEn ? activeCfg.formatsEn : activeCfg.formats}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      id="redactPiiTextBtn"
                      disabled={!rawText}
                      onClick={() => {
                        if (!rawText) return;
                        const pii = redactSensitiveText(rawText);
                        setRawText(pii.redacted);
                        onToast(
                          pii.totalMasked > 0
                            ? t(
                                `${pii.totalMasked} data pribadi (${pii.categories.map(c => c.label).join(", ")}) disensor ✓`,
                                `${pii.totalMasked} sensitive items masked ✓`,
                              )
                            : t(
                                "Tidak ditemukan NIK, HP, email, atau token sensitif.",
                                "No ID numbers, phones, emails, or secret tokens found.",
                              ),
                        );
                      }}
                      className="btn-action-tile inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-[12.5px] font-bold"
                    >
                      <EyeSlash weight="duotone" className="h-4 w-4 text-[var(--brand)]" />
                      <span>{t("Sensor NIK / HP", "Mask PII")}</span>
                    </button>
                    <button
                      type="button"
                      id="cleanTextBtn"
                      disabled={!rawText}
                      onClick={() => void handleCleanAndCopyText()}
                      className="btn-save-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-5 text-[13px] font-extrabold"
                    >
                      {copiedText ? <Check className="h-4 w-4" /> : <CopySimple weight="duotone" className="h-4 w-4" />}
                      <span>{copiedText ? t("Disalin ✓", "Copied ✓") : t("Bersihkan & Salin", "Clean & Copy")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                id="dropZone"
                role="button"
                tabIndex={0}
                aria-label={isEn ? activeCfg.titleEn : activeCfg.title}
                onClick={onPickFiles}
                onKeyDown={e => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onPickFiles();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`dot-matrix-surface flex flex-col items-center justify-center rounded-[16px] border-[1.5px] border-dashed px-5 py-8 sm:py-10 transition-colors select-none cursor-pointer ${
                  dragging
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                    : "border-[var(--ink)]/20 hover:border-[var(--brand)]"
                }`}
              >
                <div className="grid h-12 w-12 place-items-center rounded-[14px] bg-gradient-to-br from-[#F45E43] via-[#E8452C] to-[#C8311B] text-white shadow-[0_12px_26px_-12px_rgba(232,69,44,0.55)]">
                  {homeMode === "redact" ? (
                    <EyeSlash weight="duotone" className="h-6 w-6" />
                  ) : homeMode === "docs" ? (
                    <FilePdf weight="duotone" className="h-6 w-6" />
                  ) : (
                    <UploadCloud className="h-6 w-6" />
                  )}
                </div>
                <h2 className="mt-3.5 text-[20px] font-bold tracking-[-0.03em]">
                  {isEn ? activeCfg.titleEn : activeCfg.title}
                </h2>
                <p className="mt-1 text-[13.5px] text-[var(--muted)]">
                  {isEn ? activeCfg.subtitleEn : activeCfg.subtitle}{" "}
                  <span className="whitespace-nowrap">
                    · {t("tempel", "paste")}{" "}
                    <kbd className="telemetry-mono rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ink)]">
                      ⌘V
                    </kbd>
                  </span>
                </p>

                <div
                  className="mt-5 flex flex-wrap items-center justify-center gap-2"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    type="button"
                    id="pickLabel"
                    onClick={onPickFiles}
                    className="btn-save-primary inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-[13.5px] font-extrabold"
                  >
                    <ImageIcon className="h-4 w-4" />
                    <span>{isEn ? activeCfg.ctaEn : activeCfg.cta}</span>
                  </button>
                  {isTouch && homeMode === "all" && (
                    <button
                      type="button"
                      id="videoPickBtn"
                      onClick={onPickVideo}
                      className="btn-action-tile inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-bold"
                    >
                      <Film className="h-4 w-4" />
                      <span>Video</span>
                    </button>
                  )}
                  {canPickFolder && !isTouch && homeMode !== "redact" && (
                    <button
                      type="button"
                      id="folderBtn"
                      onClick={onPickFolder}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-4 text-[13px] font-bold text-[var(--ink)] hover:border-[var(--brand)]"
                    >
                      <FolderOpen className="h-4 w-4" />
                      <span>Folder</span>
                    </button>
                  )}
                </div>

                <p className="telemetry-mono mt-4 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] opacity-80">
                  {isEn ? activeCfg.formatsEn : activeCfg.formats}
                </p>
              </div>
            )}
          </div>

          {/* Contextual Sample Try-Out Rows */}
          {homeMode === "all" && (
            <div id="sampleRow" className="mx-auto mt-5 max-w-[640px]">
              <p className="mb-2.5 text-xs font-semibold text-[var(--muted)]">
                {t("Coba foto contoh (AI & C2PA)", "Try sample photos (AI & C2PA)")}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="group" aria-label={t("Foto contoh berlabel AI", "AI-labeled sample photos")}>
                {SAMPLES.map(s => (
                  <button
                    key={s.idx}
                    type="button"
                    id={s.idx === 0 ? "sampleBtn" : undefined}
                    disabled={sampleLoading !== null || docSampleLoading !== null || redactSampleLoading !== null}
                    onClick={() => onTrySample(s.idx)}
                    className="group relative aspect-[4/3] overflow-hidden rounded-[13px] border border-[var(--line)] bg-[var(--subtle)] text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                  >
                    <img
                      src={s.img}
                      alt={s.alt}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <img
                      src={s.logo}
                      alt=""
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-2 left-2 h-5 w-5 rounded-[6px] shadow ${
                        s.pad ? "bg-white object-contain p-[2.5px]" : "object-cover"
                      }`}
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-4 pb-1.5 text-[11.5px] font-bold text-white">
                      {sampleLoading === s.idx ? t("Memuat…", "Loading…") : isEn ? s.nameEn : s.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {homeMode === "redact" && (
            <div id="redactSampleRow" className="mx-auto mt-5 max-w-[640px]">
              <p className="mb-2.5 text-xs font-semibold text-[var(--muted)]">
                Coba sensor otomatis pada contoh yang cocok
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Contoh uji Sensor Privasi">
                <button
                  type="button"
                  id="sampleBtn"
                  disabled={sampleLoading !== null || redactSampleLoading !== null}
                  onClick={() => onTrySample(0)}
                  className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                    <ScanFace className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {sampleLoading === 0 ? "Memuat…" : "Potret Wajah"}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      Uji Auto-Wajah &amp; Blur Latar
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  data-redact-sample="pii"
                  disabled={sampleLoading !== null || redactSampleLoading !== null}
                  onClick={() => onTryRedactSample("pii")}
                  className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                    <ScanText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {redactSampleLoading === "pii" ? "Membuat…" : "Kartu NIK & HP"}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      Uji Auto-NIK/HP &amp; Plat (OCR)
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  data-redact-sample="qr"
                  disabled={sampleLoading !== null || redactSampleLoading !== null}
                  onClick={() => onTryRedactSample("qr")}
                  className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                    <QrCode className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {redactSampleLoading === "qr" ? "Membuat…" : "Resi + QR Code"}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      Uji Auto-QR &amp; Sensor HP
                    </span>
                  </span>
                </button>
              </div>
            </div>
          )}

          {(homeMode === "all" || homeMode === "docs") && (
            <div id="docSampleRow" className="mx-auto mt-4 max-w-[640px]">
              <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
                {homeMode === "docs" ? "Coba dokumen & audio contoh" : "Atau coba dokumen & audio contoh"}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Contoh PDF, DOCX, dan Audio WAV">
                {DOC_SAMPLES.map(d => {
                  const Icon = d.icon;
                  const loading = docSampleLoading === d.kind;
                  return (
                    <button
                      key={d.kind}
                      type="button"
                      data-doc-sample={d.kind}
                      disabled={sampleLoading !== null || docSampleLoading !== null}
                      onClick={() => onTryDocSample(d.kind)}
                      className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                          {loading ? "Membuat…" : d.label}
                        </strong>
                        <span className="block truncate text-[10.5px] text-[var(--muted)]">{d.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Local History Tray */}
        <section id="historySection" className="mt-10">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-[19px] font-extrabold tracking-[-0.03em]">{t("Baru dibersihkan", "Recent")}</h2>
              <p className="text-xs text-[var(--muted)]">
                {t("Cuma tersimpan di browser ini, nggak diupload ke mana-mana.", "Stored locally on this device only, never uploaded.")}
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--danger)]"
              >
                {t("Hapus semua", "Clear all")}
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">
              {t("Belum ada file. Hasil bersihmu bakal muncul di sini.", "Nothing yet. Your cleaned files will appear here.")}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {history.map(h => (
                <div
                  key={h.id}
                  className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => onOpenHistory(h.id)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--subtle)] text-left"
                  >
                    {historyThumbs[h.id] && (
                      <img src={historyThumbs[h.id]} alt={h.name} className="h-full w-full object-cover" />
                    )}
                  </button>
                  <div className="flex items-center justify-between gap-1.5 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{h.name}</p>
                      <p className="truncate text-[10.5px] font-semibold text-[var(--clean)]">{h.label}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadHistory(h.id)}
                        aria-label={`${t("Unduh", "Download")} ${h.name}`}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--line)] text-[var(--ink)] hover:border-[var(--brand)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(h.id)}
                        aria-label={`${t("Hapus", "Delete")} ${h.name}`}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--line)] text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Compact 2-Column FAQ */}
        <section id="faqSection" className="mt-12">
          <h2 className="mb-3 text-[19px] font-extrabold tracking-[-0.03em]">
            {t("Sering ditanya", "Frequently asked")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FAQS.map(f => (
              <details
                key={f.q}
                className="group rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4"
              >
                <summary className="flex min-h-[50px] cursor-pointer list-none items-center justify-between gap-3 py-3 text-[13.5px] font-bold">
                  <span>{isEn ? f.qEn : f.q}</span>
                  <span className="text-base font-bold text-[var(--brand)] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pb-4 text-[13px] leading-relaxed text-[var(--muted)]">{isEn ? f.aEn : f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] py-5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 text-xs text-[var(--muted)]">
          <span>Sirna · sirna.limaraya.com</span>
          <span>© 2026 Bobby Fajar Christian · limaraya.com</span>
        </div>
      </footer>
    </div>
  );
}
