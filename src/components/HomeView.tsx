import { useEffect, useState, type DragEvent } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  Download,
  FileAudio,
  FileSpreadsheet,
  FileText,
  Film,
  Fingerprint,
  Flame,
  FolderOpen,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ScanText,
  ShieldCheck,
  Sun,
  Trash2,
  UploadCloud,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  CopySimple,
  EyeSlash,
  FilePdf,
  Sparkle,
  TextAa,
} from "@phosphor-icons/react";
import type { HistoryEntry } from "../history";
import type { CleanProfile } from "../engine/cleaner";
import { formatBytes } from "../engine/media";
import type { OriginTrustReport } from "../engine/originGuard";
import type { LocalPrivacyStats } from "../engine/stats";
import {
  anonymizeTextForLlm,
  cleanInvisibleText,
  inspectUrlSafety,
  redactSensitiveText,
  restoreAnonymizedText,
  stripTrackingUrls,
  type LlmVaultEntry,
} from "../engine/textclean";
import { LangToggle, useI18n } from "../i18n";
import type { HomeMode } from "../types";

interface HomeViewProps {
  dark: boolean;
  originTrust: OriginTrustReport;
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
  saveHistory: boolean;
  onToggleSaveHistory: (next: boolean) => void;
  profile: CleanProfile;
  onChangeProfile: (next: CleanProfile) => void;
  instantVoid: boolean;
  onToggleInstantVoid: (next: boolean) => void;
  autoBurnMinutes: 0 | 5 | 15;
  autoBurnLeftSec: number | null;
  onCycleAutoBurn: () => void;
  swUpdateReady: boolean;
  onReloadApp: () => void;
  onBurnSession: () => void;
  burnNonce: number;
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
    label: "Sirnakan",
    labelEn: "Strip Clean",
    icon: Sparkle,
    title: "Jatuhkan file apa saja untuk disirnakan",
    titleEn: "Drop anything to erase its trace",
    subtitle: "Hapus GPS, EXIF, Motion Photo, label AI, lampiran tersembunyi & nama file asli.",
    subtitleEn: "Strip GPS, EXIF, Motion Photos, AI labels, hidden attachments & filename traces.",
    formats: "JPG · PNG · WebP · HEIC · SVG · MP4 · PDF · Office · Audio",
    formatsEn: "JPG · PNG · WebP · HEIC · SVG · MP4 · PDF · Office · Audio",
    cta: "Pilih File",
    ctaEn: "Choose Files",
  },
  {
    id: "redact",
    label: "Sensor & Blur",
    labelEn: "Blur & Redact",
    icon: EyeSlash,
    title: "Sensor wajah, area intim, NIK, atau QR secara presisi",
    titleEn: "Blur or redact faces, intimate areas, IDs, or QR precisely",
    subtitle: "Default Blur + opsi Hitam Pekat anti-deblur, preset KTP/transfer/chat, zoom/pan kanvas & scan.",
    subtitleEn: "Smooth Blur default + irreversible blackout option, ID/receipt presets, zoom/pan canvas & scan cleanup.",
    formats: "JPG · PNG · WebP · HEIC · SVG · Ekspor PDF Bersih",
    formatsEn: "JPG · PNG · WebP · HEIC · SVG · Clean PDF Export",
    cta: "Pilih Foto",
    ctaEn: "Choose Photo",
  },
  {
    id: "docs",
    label: "Dokumen & Audio",
    labelEn: "Docs & Audio",
    icon: FilePdf,
    title: "Bersihkan PDF, media Office, atau samarkan suara",
    titleEn: "Scrub PDFs, Office media, or disguise voice",
    subtitle: "Hapus EmbeddedFiles, script PDF, EXIF media DOCX/PPTX, speaker notes, FLAC & suara anonim.",
    subtitleEn: "Strip PDF EmbeddedFiles/scripts, Office embedded EXIF/notes, FLAC/MP3 tags & voice disguise.",
    formats: "PDF · DOCX · XLSX · PPTX · FLAC · MP3/WAV/M4A · Foto",
    formatsEn: "PDF · DOCX · XLSX · PPTX · FLAC · MP3/WAV/M4A · Photos",
    cta: "Pilih Berkas",
    ctaEn: "Choose Files",
  },
  {
    id: "text",
    label: "Vault AI & Link",
    labelEn: "AI Vault & Links",
    icon: TextAa,
    title: "Anonimkan prompt AI, log, & cek link berbahaya",
    titleEn: "Anonymize AI prompts, logs & inspect links",
    subtitle: "Sembunyikan API key, IP, NIK & istilah kustom sebelum dikirim ke ChatGPT/Claude — restore lokal di RAM.",
    subtitleEn: "Mask API keys, IPs, PII & custom terms before pasting to ChatGPT/Claude — restore locally in RAM.",
    formats: "Vault RAM-Only · 0 Data Keluar · Cek Offline",
    formatsEn: "RAM-Only Vault · Zero Upload · Offline Check",
    cta: "Bersihkan & Salin",
    ctaEn: "Clean & Copy",
  },
];

const FAQS = [
  {
    q: "Apa arti konsep Zero-Trace / Tanpa Jejak di Sirna?",
    qEn: "What does Zero-Trace mean in Sirna?",
    a: "Setiap file yang masuk dibedah semua jejaknya lalu disirnakan ke bentuk anonim: metadata EXIF/GPS/C2PA/AIGC, payload Motion Photo setelah EOF, metadata SVG/FLAC/Office embedded media, lampiran & script PDF, hingga nama file yang otomatis diganti hash acak (tanpa nama asli maupun merek aplikasi). Secara default Sirna berjalan di Mode RAM-Only.",
    aEn: "Every file is stripped down to an anonymous shell: EXIF/GPS/C2PA/AIGC metadata, trailing Motion Photo payloads, SVG/FLAC/Office embedded image EXIF, PDF scripts & EmbeddedFiles, plus randomized hex filenames with zero original name or app fingerprint. By default Sirna runs in RAM-Only mode and persists nothing.",
  },
  {
    q: "Bagaimana cara membuktikan file benar-benar tidak diunggah?",
    qEn: "How can I verify that nothing is ever uploaded?",
    a: "Klik pill '0 B OUT · AIRGAP' di atas untuk mengaudit resource browser secara langsung (0 host eksternal). Setelah halaman dimuat sekali, Anda bisa mematikan Wi-Fi atau mengaktifkan Airplane Mode — seluruh fitur tetap berjalan penuh.",
    aEn: "Tap the '0 B OUT · AIRGAP' telemetry pill above to inspect live browser resource entries (0 external hosts). Once loaded, turn off Wi-Fi or enable Airplane Mode and every feature keeps working locally.",
  },
  {
    q: "Apa fungsi Vault Anonim untuk ChatGPT / Claude?",
    qEn: "How does the RAM-Only LLM Prompt & Log Vault work?",
    a: "Di tab Vault AI & Link, Sirna otomatis mengganti email, token API/JWT, IP, NIK, dan daftar istilah kustom (mis. nama klien atau proyek) menjadi alias konsisten seperti [EMAIL_1] atau [TERM_1]. Peta aslinya hanya hidup di RAM browser, sehingga setelah AI membalas Anda bisa langsung klik Restore Asli dan tombol Burn Session untuk menghanguskan semuanya.",
    aEn: "In AI Vault & Links mode, Sirna replaces emails, API/JWT secrets, IPs, IDs, and custom always-hide terms with consistent placeholders like [EMAIL_1] or [TERM_1]. The mapping stays strictly in RAM so you can paste the AI's reply, restore original values locally, and click Burn Session to wipe everything.",
  },
  {
    q: "Apakah watermark AI piksel (SynthID) ikut hilang di Mode Total?",
    qEn: "Does Total mode guarantee removal of pixel watermarks like SynthID?",
    a: "Kami jujur soal batas teknis: Lapis 1 (EXIF, XMP, C2PA, prompt, standar AIGC, trailing bytes) dihapus tuntas oleh Sirna. Mode Total (Deep) juga merender ulang piksel dan menambah noise ±1 LSB untuk memutus steganografi LSB & hash persis. Namun watermark sinyal dalam seperti SynthID tertanam di frekuensi gambar/audio dan tidak dijamin hilang 100%.",
    aEn: "We stay transparent about technical limits: Layer 1 (EXIF, XMP, C2PA, prompts, AIGC tags, trailing bytes) is cleanly removed. Total (Deep) mode also re-encodes pixels with ±1 LSB perturbation to disrupt LSB stego and exact file hashes, but robust signal watermarks like SynthID cannot be guaranteed 100% removable.",
  },
  {
    q: "Kenapa tersedia pilihan Sensor Blur, Pixel, dan Hitam Pekat?",
    qEn: "Why does Sensor offer Blur, Pixel, and Solid Blackout styles?",
    a: "Secara default Sensor menggunakan Blur yang halus untuk wajah atau info cepat, dan Anda bisa beralih 1-klik ke Hitam Pekat (#050506) untuk data sangat sensitif seperti NIK, OTP, atau nomor rekening agar piksel asli tertimpa permanen dan tidak bisa direkonstruksi.",
    aEn: "Sensor defaults to smooth Blur for faces and everyday masking, and lets you switch in 1 click to Solid Black (#050506) for sensitive IDs, OTPs, or account numbers to permanently overwrite pixels against deblurring.",
  },
  {
    q: "Format file apa saja yang didukung tanpa server?",
    qEn: "Which formats are processed locally without a server?",
    a: "Foto & Vektor (JPG, PNG, WebP, HEIC iPhone, AVIF, TIFF, SVG), Video (MP4, MOV lossless moov scrub, WebM scan), Dokumen (PDF, DOCX, XLSX, PPTX termasuk media di dalamnya), dan Audio (MP3, WAV, M4A, FLAC + samarkan suara).",
    aEn: "Photos & Vector (JPG, PNG, WebP, iPhone HEIC, AVIF, TIFF, SVG), Video (MP4/MOV deep moov scrub, WebM scan), Documents (PDF, DOCX, XLSX, PPTX including embedded media EXIF), and Audio (MP3, WAV, M4A, FLAC + voice pitch disguise).",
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
  { kind: "pdf", label: "PDF Rahasia", labelEn: "Private PDF", hint: "Author · Anotasi · Script", hintEn: "Author · Annotation", icon: FileText },
  { kind: "docx", label: "DOCX Internal", labelEn: "Internal DOCX", hint: "Penulis · Komentar · Revisi", hintEn: "Author · Comments · RSID", icon: FileSpreadsheet },
  { kind: "wav", label: "Audio WAV", labelEn: "Audio WAV", hint: "C2PA · Samarkan Suara", hintEn: "C2PA · Voice Disguise", icon: FileAudio },
];

const SAMPLE_DIRTY_TEXT =
  "Laporan\u200B proyek Alpha untuk Budi Santoso (NIK 3171051203900001, HP 0812-3456-7890, budi@contoh.id, IP 10.24.8.15, API_KEY=sk-proj_abcdef1234567890xyz)\u202Fatau lihat https://www.instagram.com/p/sirna2026/?igsh=abc123&utm_source=ig_web";

function fmtBurnClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function HomeView({
  dark,
  originTrust,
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
  saveHistory,
  onToggleSaveHistory,
  profile,
  onChangeProfile,
  instantVoid,
  onToggleInstantVoid,
  autoBurnMinutes,
  autoBurnLeftSec,
  onCycleAutoBurn,
  swUpdateReady,
  onReloadApp,
  onBurnSession,
  burnNonce,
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
  const [customTerms, setCustomTerms] = useState("");
  const [llmVault, setLlmVault] = useState<LlmVaultEntry[]>([]);
  const [llmReply, setLlmReply] = useState("");
  const [copiedText, setCopiedText] = useState(false);
  const [airgapOpen, setAirgapOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  /* Clear RAM vault & text inputs whenever Burn Session triggers */
  useEffect(() => {
    if (burnNonce === 0) return;
    setRawText("");
    setCustomTerms("");
    setLlmVault([]);
    setLlmReply("");
    setAirgapOpen(false);
  }, [burnNonce]);

  const activeCfg = HOME_MODES.find(m => m.id === homeMode) ?? HOME_MODES[0];
  const textResult = homeMode === "text" && rawText ? cleanInvisibleText(rawText) : null;
  const urlResult = homeMode === "text" && rawText ? stripTrackingUrls(rawText) : null;
  const urlSafety = homeMode === "text" && rawText ? inspectUrlSafety(rawText) : null;

  /* Live browser origin audit for Airgap Proof panel */
  const externalHostsCount = (() => {
    if (typeof performance === "undefined" || typeof window === "undefined") return 0;
    try {
      const origin = window.location.origin;
      const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      return entries.filter(e => {
        if (!e.name || e.name.startsWith("data:") || e.name.startsWith("blob:")) return false;
        try {
          return new URL(e.name).origin !== origin;
        } catch {
          return false;
        }
      }).length;
    } catch {
      return 0;
    }
  })();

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

  const handleAnonymizeForLlm = async () => {
    if (!rawText) return;
    const inv = cleanInvisibleText(rawText);
    const url = stripTrackingUrls(inv.cleaned);
    const res = anonymizeTextForLlm(url.cleaned, customTerms, llmVault);
    setRawText(res.anonymized);
    if (res.vault.length > 0) {
      setLlmVault(res.vault);
    }
    try {
      await navigator.clipboard.writeText(res.anonymized);
    } catch {
      /* ignore */
    }
    onToast(
      res.totalReplaced > 0
        ? t(
            `${res.totalReplaced} rahasia/PII diganti alias Vault & disalin ✓`,
            `${res.totalReplaced} secrets/PII replaced with RAM Vault aliases & copied ✓`,
          )
        : t(
            "Tidak ditemukan rahasia, IP, NIK, atau istilah kustom.",
            "No secrets, IPs, PII, or custom terms detected.",
          ),
    );
  };

  const hasBurnableData = queueCount > 0 || history.length > 0 || rawText.length > 0 || llmVault.length > 0;

  return (
    <div className="motion-view min-h-dvh flex flex-col">
      {swUpdateReady && (
        <div
          id="swUpdateBanner"
          className="border-b border-[var(--clean)]/30 bg-[var(--clean-soft)] px-4 py-2 text-center text-xs font-bold text-[var(--clean)]"
        >
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-2.5">
            <span>{t("Versi Sirna terbaru siap dimuat.", "A newer version of Sirna is ready.")}</span>
            <button
              type="button"
              onClick={onReloadApp}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--clean)] px-3 py-1 text-[11px] font-extrabold text-[#050506]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{t("Muat ulang sekarang", "Reload now")}</span>
            </button>
          </div>
        </div>
      )}

      {/* Obsidian Header (Liquid Glass + RAM-Only Badge + Auto-Burn + Burn Action + ID/EN) */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] glass-chrome pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/logo.svg"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-[8px] shrink-0 shadow-[0_6px_14px_-6px_rgba(9,9,11,0.45)]"
            />
            <span className="text-[16px] font-extrabold tracking-[-0.04em]">Sirna</span>
            <span className="telemetry-mono rounded-md border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-[0.12em] text-[var(--muted)]">
              ZERO-TRACE
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 telemetry-mono text-[10px] font-bold text-[var(--muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--clean)] local-pulse" aria-hidden="true" />
              {saveHistory ? t("0 KB · LOKAL", "0 KB · LOCAL") : t("0 B DISK · RAM-ONLY", "0 B DISK · RAM-ONLY")}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <LangToggle compact />
            <button
              type="button"
              id="autoBurnBtn"
              onClick={onCycleAutoBurn}
              aria-label={t(
                `Auto-Burn saat idle (${autoBurnMinutes === 0 ? "Mati" : `${autoBurnMinutes} menit`})`,
                `Idle Auto-Burn (${autoBurnMinutes === 0 ? "Off" : `${autoBurnMinutes}m`})`,
              )}
              title={t("Auto-Burn saat idle: Mati / 5 menit / 15 menit", "Idle Auto-Burn: Off / 5m / 15m")}
              className={`inline-flex h-8 sm:h-9 items-center gap-1 rounded-full border px-2 sm:px-2.5 telemetry-mono text-[11px] font-bold transition-colors ${
                autoBurnMinutes > 0
                  ? "border-[var(--clean)]/40 bg-[var(--clean-soft)] text-[var(--clean)]"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>
                {autoBurnLeftSec !== null
                  ? fmtBurnClock(autoBurnLeftSec)
                  : autoBurnMinutes > 0
                    ? `${autoBurnMinutes}m`
                    : "Auto"}
              </span>
            </button>
            <button
              type="button"
              id="burnSessionBtn"
              onClick={onBurnSession}
              aria-label={t("Hanguskan sesi, RAM, dan riwayat", "Burn session, RAM, and history")}
              title={t("Burn Session (2×Esc) — Kosongkan RAM, riwayat & vault", "Burn Session (2×Esc) — Wipe RAM, history & vault")}
              className={`inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-full border px-2 sm:px-3 text-xs font-bold transition-colors ${
                hasBurnableData
                  ? "border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger)] hover:text-white"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--danger)]/50 hover:text-[var(--danger)]"
              }`}
            >
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Burn</span>
            </button>
            <a
              href="https://github.com/bobbyfch/sirna"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("Lihat kode sumber di GitHub", "View open-source code on GitHub")}
              title={t("Open Source di GitHub", "Open Source on GitHub")}
              className="hidden sm:grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--brand)]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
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
        {/* Centered Airlock Hero & Single Action Stage */}
        <section id="heroSection" className="sirna-hero pt-8 sm:pt-14 pb-6 text-center">
          <div className="mb-3.5 flex flex-col items-center gap-2">
            <button
              type="button"
              id="airgapPill"
              aria-expanded={airgapOpen}
              aria-controls="airgapPanel"
              onClick={() => setAirgapOpen(v => !v)}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 telemetry-mono text-[10.5px] font-bold text-[var(--ink)] shadow-2xs transition-colors hover:border-[var(--clean)]"
            >
              {isOnline ? (
                <span className="h-2 w-2 rounded-full bg-[var(--clean)] local-pulse" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[var(--clean)]" />
              )}
              <span>
                {isOnline
                  ? t("0 B OUT · AIRGAP LOKAL · KLIK AUDIT", "0 B OUT · LOCAL AIRGAP · INSPECT")
                  : t("OFFLINE · AIRGAP AKTIF · 100% LOKAL", "OFFLINE · AIRGAP ACTIVE · 100% LOCAL")}
              </span>
            </button>

            {airgapOpen && (
              <div
                id="airgapPanel"
                className="mx-auto w-full max-w-lg rounded-2xl border border-[var(--clean)]/30 bg-[var(--surface)] p-3.5 text-left text-xs shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="inline-flex items-center gap-1.5 font-extrabold text-[var(--clean)]">
                    <ShieldCheck className="h-4 w-4" />
                    {t("Bukti Airgap Real-Time (Browser Audit)", "Live Airgap Proof (Browser Resource Audit)")}
                  </strong>
                  <span className="telemetry-mono rounded-full bg-[var(--clean-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--clean)]">
                    {externalHostsCount === 0 ? "0 EXTERNAL HOSTS" : `${externalHostsCount} EXT`}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--muted)]">
                  {t(
                    `Kebijakan CSP (default-src 'self') aktif. Audit PerformanceResourceTiming menemukan ${externalHostsCount} permintaan ke server luar. Silakan matikan Wi-Fi atau nyalakan Airplane Mode — seluruh alat Sirna tetap jalan 100%.`,
                    `Strict CSP (default-src 'self') enforced. PerformanceResourceTiming recorded ${externalHostsCount} external requests. Turn off Wi-Fi or enable Airplane Mode — all tools keep running 100% locally.`,
                  )}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-[11px]">
                  <span className="font-semibold text-[var(--muted)]">
                    {t("Verifikasi Origin:", "Origin Verification:")}
                  </span>
                  <span
                    className={`telemetry-mono inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      originTrust.status === "official"
                        ? "bg-[var(--clean-soft)] text-[var(--clean)]"
                        : originTrust.status === "local-dev"
                          ? "border border-[var(--line)] bg-[var(--subtle)] text-[var(--ink)]"
                          : "bg-[var(--danger-soft)] text-[var(--danger)]"
                    }`}
                  >
                    {originTrust.status === "official"
                      ? t("Origin Resmi · sirna.limaraya.com", "Official · sirna.limaraya.com")
                      : originTrust.status === "local-dev"
                        ? t(`Build Lokal · ${originTrust.host}`, `Local Build · ${originTrust.host}`)
                        : t(`Mirror Tidak Resmi (${originTrust.host})`, `Unofficial Mirror (${originTrust.host})`)}
                  </span>
                </div>
              </div>
            )}
          </div>

          <h1 className="mx-auto max-w-3xl text-[clamp(34px,5.6vw,60px)] font-extrabold leading-[1.04] tracking-[-0.045em]">
            {t("Hilangkan jejak.", "Strip every trace.")}<br />
            <span className="text-[var(--muted)]">{t("Sirna tak berbekas.", "Gone without a trace.")}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] sm:text-[16.5px] leading-relaxed text-[var(--muted)]">
            {t(
              "Ruang privasi tanpa jejak di browser: lucuti metadata, GPS, label AI, rahasia prompt, dan sidik jari file jadi anonim.",
              "A zero-trace browser airlock: expose and strip metadata, GPS, AI labels, prompt secrets, and file fingerprints.",
            )}
          </p>

          {saveHistory && localStats.filesCleaned > 0 && (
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
            <div className="mt-4 inline-flex items-center gap-2.5 rounded-full border border-[var(--line)] bg-[var(--surface)] py-1.5 pl-4 pr-2 text-xs font-semibold shadow-2xs">
              <span>{t(`${queueCount} file di antrean RAM`, `${queueCount} files in RAM queue`)}</span>
              <button
                type="button"
                id="resumeBtn"
                onClick={onResumeEditor}
                className="rounded-full bg-[var(--brand)] px-3 py-1 text-xs font-bold text-[var(--brand-ink)]"
              >
                {t("Buka editor", "Open editor")}
              </button>
            </div>
          )}

          {/* Goal-First Quick Intent Pills */}
          <div className="sirna-goals mx-auto mt-8 max-w-[720px]">
            <p className="mb-2 text-[11.5px] font-semibold text-[var(--muted)]">
              {t("Pilih ruang sanitasi", "Choose sanitization mode")}
            </p>
            <div
              id="homeModeRail"
              role="group"
              aria-label={t("Pilih tujuan cepat", "Choose quick goal")}
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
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
                    className={`relative inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-[12px] font-bold transition-all ${
                      active
                        ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)] shadow-2xs"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--brand)]/50 hover:text-[var(--ink)]"
                    }`}
                  >
                    <Icon weight="duotone" className="h-3.5 w-3.5 shrink-0" />
                    <span>{isEn ? m.labelEn : m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact 3-Step Void Airlock Pipeline Indicator */}
          {homeMode !== "text" && (
            <div className="mx-auto mt-3 flex max-w-[720px] flex-wrap items-center justify-center gap-x-2 gap-y-1 telemetry-mono text-[10.5px] font-bold text-[var(--muted)]">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[var(--ink)]">
                01 {t("X-Ray Jejak", "Trace X-Ray")}
              </span>
              <span aria-hidden="true">→</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[var(--ink)]">
                02 {t("Strip + Acak Hex", "Strip + Hex Name")}
              </span>
              <span aria-hidden="true">→</span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--clean)]/30 bg-[var(--clean-soft)] px-2 py-0.5 text-[var(--clean)]">
                03 {t("0 Jejak RAM", "0 Trace RAM")}
              </span>
            </div>
          )}

          {/* Primary Universal Stage Card */}
          <div className="sirna-stage mx-auto mt-3 max-w-[720px] rounded-[24px] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[0_20px_50px_-36px_rgba(9,9,11,0.18)]">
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
                      onClick={() => {
                        setRawText(SAMPLE_DIRTY_TEXT);
                        setCustomTerms("Budi Santoso, Alpha");
                      }}
                      className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] hover:border-[var(--brand)]"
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

                {/* Custom Always-Hide Terms Input */}
                <div className="flex flex-col gap-1">
                  <label htmlFor="customTermsInput" className="text-[11px] font-bold text-[var(--muted)]">
                    {t("Daftar kata rahasia tambahan (opsional, pisahkan koma):", "Custom always-hide terms (optional, comma-separated):")}
                  </label>
                  <input
                    id="customTermsInput"
                    type="text"
                    value={customTerms}
                    onChange={e => setCustomTerms(e.target.value)}
                    placeholder={t("Contoh: Budi Santoso, PT Maju Jaya, ProjectAlpha", "e.g. John Doe, Acme Corp, ProjectAlpha")}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--muted)]/60"
                  />
                </div>

                <textarea
                  id="textCleanInput"
                  rows={5}
                  value={rawText}
                  onChange={e => setRawText(e.target.value)}
                  placeholder={t(
                    "Tempel prompt untuk ChatGPT/Claude, log .env, teks AI, atau link di sini…",
                    "Paste ChatGPT/Claude prompts, .env logs, AI text, or links here…",
                  )}
                  aria-label={t(
                    "Teks, prompt, log, atau link untuk disanitasi secara lokal",
                    "Text, prompt, log, or links to sanitize locally",
                  )}
                  className="w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-[13.5px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)]/70"
                />

                {textResult && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs">
                    {textResult.removedCount + textResult.normalizedSpaces + (urlResult?.paramsRemoved ?? 0) > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {textResult.removedCount + textResult.normalizedSpaces > 0 && (
                          <span className="font-bold text-[var(--ink)]">
                            {textResult.removedCount} {t("tak terlihat", "hidden")}
                            {textResult.normalizedSpaces > 0 ? ` · ${textResult.normalizedSpaces} ${t("spasi", "spaces")}` : ""}
                          </span>
                        )}
                        {(urlResult?.paramsRemoved ?? 0) > 0 && (
                          <span className="rounded-md bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--ink)]">
                            {urlResult!.paramsRemoved} {t("pelacak link", "link trackers")}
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
                          "Text & links clean (0 hidden chars, 0 trackers)",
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
                                `${pii.totalMasked} rahasia/PII (${pii.categories.map(c => c.label).join(", ")}) disensor permanen ✓`,
                                `${pii.totalMasked} sensitive items masked permanently ✓`,
                              )
                            : t(
                                "Tidak ditemukan NIK, HP, IP, email, atau secret token.",
                                "No ID numbers, phones, IPs, emails, or secret tokens found.",
                              ),
                        );
                      }}
                      className="btn-action-tile inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold"
                    >
                      <EyeSlash weight="duotone" className="h-4 w-4" />
                      <span>{t("Sensor Permanen", "Mask Permanently")}</span>
                    </button>

                    <button
                      type="button"
                      id="llmVaultBtn"
                      disabled={!rawText}
                      onClick={() => void handleAnonymizeForLlm()}
                      className="btn-action-tile inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[var(--clean)]" />
                      <span>{t("Anonimkan AI (Vault)", "LLM Vault Alias")}</span>
                    </button>

                    <button
                      type="button"
                      id="cleanTextBtn"
                      disabled={!rawText}
                      onClick={() => void handleCleanAndCopyText()}
                      className="btn-save-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[12.5px] font-extrabold"
                    >
                      {copiedText ? <Check className="h-4 w-4" /> : <CopySimple weight="duotone" className="h-4 w-4" />}
                      <span>{copiedText ? t("Disalin ✓", "Copied ✓") : t("Bersihkan & Salin", "Clean & Copy")}</span>
                    </button>
                  </div>
                </div>

                {/* Reversible RAM-Only LLM Reply Restore Panel */}
                {llmVault.length > 0 && (
                  <div
                    id="llmRestorePanel"
                    className="mt-1 rounded-xl border border-[var(--clean)]/30 bg-[var(--surface)] p-3 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--clean)]">
                        <Lock className="h-3.5 w-3.5" />
                        {t(
                          `Vault RAM aktif (${llmVault.length} alias — tidak disimpan ke disk)`,
                          `RAM Vault active (${llmVault.length} aliases — never written to disk)`,
                        )}
                      </span>
                      <button
                        type="button"
                        id="clearVaultBtn"
                        onClick={() => {
                          setLlmVault([]);
                          setLlmReply("");
                          onToast(t("Vault RAM dikosongkan ✓", "RAM Vault cleared ✓"));
                        }}
                        className="text-[11px] font-bold text-[var(--danger)] hover:underline"
                      >
                        {t("Hapus Vault", "Clear Vault")}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {llmVault.slice(0, 8).map(v => (
                        <span
                          key={v.token}
                          className="telemetry-mono rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--ink)]"
                        >
                          {v.token}
                        </span>
                      ))}
                      {llmVault.length > 8 && (
                        <span className="text-[10.5px] font-semibold text-[var(--muted)]">
                          +{llmVault.length - 8}
                        </span>
                      )}
                    </div>
                    <textarea
                      id="llmReplyInput"
                      rows={3}
                      value={llmReply}
                      onChange={e => setLlmReply(e.target.value)}
                      placeholder={t(
                        "Tempel balasan dari ChatGPT/Claude yang masih berisi [EMAIL_1] / [TERM_1] untuk dikembalikan ke teks asli di RAM…",
                        "Paste the ChatGPT/Claude reply containing [EMAIL_1] / [TERM_1] here to restore original values locally…",
                      )}
                      className="w-full resize-y rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--muted)]/60"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        id="llmRestoreBtn"
                        disabled={!llmReply}
                        onClick={async () => {
                          const { restored, count } = restoreAnonymizedText(llmReply, llmVault);
                          setLlmReply(restored);
                          try {
                            await navigator.clipboard.writeText(restored);
                            onToast(
                              count > 0
                                ? t(`${count} alias dikembalikan & disalin ✓`, `${count} aliases restored & copied ✓`)
                                : t("Tidak ada alias Vault ditemukan di balasan.", "No Vault aliases found in reply."),
                            );
                          } catch {
                            onToast(
                              count > 0
                                ? t(`${count} alias dikembalikan ✓`, `${count} aliases restored ✓`)
                                : t("Tidak ada alias Vault ditemukan di balasan.", "No Vault aliases found in reply."),
                            );
                          }
                        }}
                        className="btn-brand-primary inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-bold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t("Restore Asli & Salin", "Restore & Copy")}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 text-left">
                {/* Compact Airlock Mode Bar: Strip vs Void & Instant Void Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2">
                  <div
                    role="group"
                    aria-label={t("Tingkat sanitasi", "Sanitization level")}
                    className="inline-flex rounded-[10px] bg-[var(--subtle)] p-0.5"
                  >
                    <button
                      type="button"
                      data-home-profile="privacy"
                      aria-pressed={profile !== "deep"}
                      onClick={() => onChangeProfile("privacy")}
                      className={`h-7 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                        profile !== "deep"
                          ? "bg-[var(--surface)] text-[var(--ink)] shadow-2xs"
                          : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {t("Strip (Lossless)", "Strip (Lossless)")}
                    </button>
                    <button
                      type="button"
                      data-home-profile="deep"
                      aria-pressed={profile === "deep"}
                      onClick={() => onChangeProfile("deep")}
                      className={`h-7 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                        profile === "deep"
                          ? "bg-[var(--brand)] text-[var(--brand-ink)] shadow-2xs"
                          : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {t("Sirna Total (±1 LSB)", "Zero-Trace (±1 LSB)")}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="instantVoidToggle"
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-[var(--ink)]"
                      title={t(
                        "Langsung bersihkan & unduh nama acak hex otomatis setelah file dijatuhkan",
                        "Automatically strip and download randomized hex files right after drop",
                      )}
                    >
                      <Zap className="h-3.5 w-3.5 text-[var(--clean)]" />
                      <span>{t("Auto-Sirna", "Instant Strip")}</span>
                    </label>
                    <button
                      id="instantVoidToggle"
                      type="button"
                      role="switch"
                      aria-checked={instantVoid}
                      onClick={() => onToggleInstantVoid(!instantVoid)}
                      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors ${
                        instantVoid ? "bg-[var(--clean)]" : "bg-[var(--subtle)] border border-[var(--line)]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full shadow-xs transition-transform ${
                          instantVoid
                            ? "translate-x-[20px] bg-[#050506]"
                            : "translate-x-[2px] bg-[var(--ink)]"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  id="dropZone"
                  role="button"
                  tabIndex={0}
                  data-dragging={dragging ? "true" : "false"}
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
                  className={`void-stage-grid void-chamber flex flex-col items-center justify-center rounded-[16px] border-[1.5px] border-dashed px-5 py-8 sm:py-10 text-center transition-colors select-none cursor-pointer ${
                    dragging
                      ? "border-[var(--clean)] bg-[var(--clean-soft)]/30"
                      : "border-[var(--ink)]/20 hover:border-[var(--clean)]/60"
                  }`}
                >
                  <span className="void-reticle top-2.5 left-2.5 border-t-2 border-l-2 rounded-tl-[3px]" aria-hidden="true" />
                  <span className="void-reticle top-2.5 right-2.5 border-t-2 border-r-2 rounded-tr-[3px]" aria-hidden="true" />
                  <span className="void-reticle bottom-2.5 left-2.5 border-b-2 border-l-2 rounded-bl-[3px]" aria-hidden="true" />
                  <span className="void-reticle bottom-2.5 right-2.5 border-b-2 border-r-2 rounded-br-[3px]" aria-hidden="true" />

                  <div className="grid h-12 w-12 place-items-center rounded-[14px] border border-white/15 bg-gradient-to-br from-[#23232A] via-[#111114] to-[#070709] text-white shadow-[0_12px_26px_-12px_rgba(9,9,11,0.55)]">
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
                {t("Coba sensor otomatis pada contoh yang cocok", "Try auto-redaction on sample images")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label={t("Contoh uji Sensor Pekat", "Blackout Redaction Samples")}>
                <button
                  type="button"
                  id="sampleBtn"
                  disabled={sampleLoading !== null || redactSampleLoading !== null}
                  onClick={() => onTrySample(0)}
                  className="flex items-center gap-2.5 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[var(--brand)]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--ink)]">
                    <ScanFace className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {sampleLoading === 0 ? t("Memuat…", "Loading…") : t("Potret Wajah", "Portrait Face")}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      {t("Uji Auto-Wajah & Blur Latar", "Test Face & BG Blur")}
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
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--ink)]">
                    <ScanText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {redactSampleLoading === "pii" ? t("Membuat…", "Creating…") : t("Kartu NIK & HP", "ID & Phone Card")}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      {t("Uji Auto-NIK/HP & Plat (OCR)", "Test Auto-PII OCR")}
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
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--ink)]">
                    <QrCode className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                      {redactSampleLoading === "qr" ? t("Membuat…", "Creating…") : t("Resi + QR Code", "Label + QR Code")}
                    </strong>
                    <span className="block truncate text-[10.5px] text-[var(--muted)]">
                      {t("Uji Auto-QR & Sensor HP", "Test Auto-QR & Phone")}
                    </span>
                  </span>
                </button>
              </div>
            </div>
          )}

          {(homeMode === "all" || homeMode === "docs") && (
            <div id="docSampleRow" className="mx-auto mt-4 max-w-[640px]">
              <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
                {homeMode === "docs"
                  ? t("Coba dokumen & audio contoh", "Try sample documents & audio")
                  : t("Atau coba dokumen & audio contoh", "Or try sample documents & audio")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label={t("Contoh PDF, DOCX, dan Audio WAV", "PDF, DOCX, and WAV samples")}>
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
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--ink)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <strong className="block truncate text-xs font-bold text-[var(--ink)]">
                          {loading ? t("Membuat…", "Creating…") : isEn ? d.labelEn : d.label}
                        </strong>
                        <span className="block truncate text-[10.5px] text-[var(--muted)]">
                          {isEn ? d.hintEn : d.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Interactive Sirna Bento Hub (#voidDeck) */}
        <section id="voidDeck" className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-extrabold tracking-[-0.03em]">
                {t("Sirna · Akses Instan", "Sirna · Quick Actions")}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {t(
                  "Klik kartu mana saja untuk langsung masuk ke mode sanitasi atau menguji fitur Sirna.",
                  "Click any card to jump directly into its sanitization mode or live demo.",
                )}
              </p>
            </div>
            <span className="telemetry-mono text-[10.5px] font-bold text-[var(--clean)]">
              2× ESC = BURN SESSION
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onChangeHomeMode("text");
                if (!rawText) {
                  setRawText(SAMPLE_DIRTY_TEXT);
                  setCustomTerms("Budi Santoso, Alpha");
                }
                requestAnimationFrame(() =>
                  document.getElementById("textCleanerStage")?.scrollIntoView({ behavior: "smooth", block: "center" }),
                );
              }}
              className="void-bento-card group flex flex-col justify-between gap-2 rounded-2xl p-4 text-left"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--clean-soft)] px-2.5 py-0.5 telemetry-mono text-[10px] font-extrabold text-[var(--clean)]">
                  <KeyRound className="h-3 w-3" />
                  VAULT LLM RAM-ONLY
                </span>
                <ArrowUpRight className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--clean)]" />
              </div>
              <div>
                <h3 className="text-[14.5px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                  {t("Samarkan Prompt ChatGPT & Claude", "Mask ChatGPT & Claude Prompts")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  {t(
                    "Ganti API key, NIK, IP & istilah kustom jadi alias sebelum kirim ke AI, lalu restore balasan di RAM.",
                    "Replace API keys, IPs, IDs & custom terms with safe aliases before prompting, then restore in RAM.",
                  )}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeHomeMode("redact");
                requestAnimationFrame(() =>
                  document.getElementById("dropZone")?.scrollIntoView({ behavior: "smooth", block: "center" }),
                );
              }}
              className="void-bento-card group flex flex-col justify-between gap-2 rounded-2xl p-4 text-left"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 telemetry-mono text-[10px] font-extrabold text-[var(--ink)]">
                  <EyeSlash weight="duotone" className="h-3 w-3" />
                  BLUR · PIXEL · #050506
                </span>
                <ArrowUpRight className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--clean)]" />
              </div>
              <div>
                <h3 className="text-[14.5px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                  {t("Sensor Blur & Blok Anti-Deblur", "Smart Blur & Solid Redaction")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  {t(
                    "Blur cerdas otomatis untuk wajah/e-KTP/NIK/QR, opsi Hitam Pekat anti-deblur, zoom/pan kanvas, plus watermark verifikasi.",
                    "Automatic blur for faces/IDs/QR codes, optional irreversible blackout, zoom/pan canvas, plus verification watermarks.",
                  )}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeHomeMode("docs");
                requestAnimationFrame(() =>
                  document.getElementById("dropZone")?.scrollIntoView({ behavior: "smooth", block: "center" }),
                );
              }}
              className="void-bento-card group flex flex-col justify-between gap-2 rounded-2xl p-4 text-left"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 telemetry-mono text-[10px] font-extrabold text-[var(--ink)]">
                  <FilePdf weight="duotone" className="h-3 w-3" />
                  MOOV · SCRIPT · RSID · FLAC
                </span>
                <ArrowUpRight className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--clean)]" />
              </div>
              <div>
                <h3 className="text-[14.5px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                  {t("Scrub Video MP4, PDF, Office & FLAC", "Deep Scrub MP4, PDF, Office & Audio")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  {t(
                    "Hapus EmbeddedFiles & JavaScript PDF, EXIF foto di DOCX/PPTX, speaker notes, atom moov video & 1980 ZIP.",
                    "Strip PDF EmbeddedFiles/JS, Office embedded media EXIF & speaker notes, video moov timestamps & FLAC.",
                  )}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeProfile("deep");
                onChangeHomeMode("all");
                requestAnimationFrame(() =>
                  document.getElementById("dropZone")?.scrollIntoView({ behavior: "smooth", block: "center" }),
                );
                onToast(t("Mode Sirna Total (±1 LSB) aktif ✓ Drop file untuk sanitasi maksimal.", "Zero-Trace (±1 LSB) mode active ✓ Drop files to sanitize."));
              }}
              className="void-bento-card group flex flex-col justify-between gap-2 rounded-2xl p-4 text-left"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--clean-soft)] px-2.5 py-0.5 telemetry-mono text-[10px] font-extrabold text-[var(--clean)]">
                  <Fingerprint className="h-3 w-3" />
                  ±1 LSB + RANDOM HEX
                </span>
                <ArrowUpRight className="h-4 w-4 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--clean)]" />
              </div>
              <div>
                <h3 className="text-[14.5px] font-extrabold tracking-[-0.02em] text-[var(--ink)]">
                  {t("Mode Sirna Total (±1 LSB + Nama Hex)", "Zero-Trace Deep (±1 LSB + Hex Rename)")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  {t(
                    "Potong Motion Photo, strip chunk PNG/WebP, acak ±1 LSB anti-stego, putus SHA-256 & nama acak 10-hex.",
                    "Truncate Motion Photos, strip PNG/WebP chunks, perturb ±1 LSB against stego, break SHA-256 & hex rename.",
                  )}
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Zero-Trace RAM-Only Mode & Optional Local History Tray */}
        <section id="historySection" className="mt-10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[19px] font-extrabold tracking-[-0.03em]">{t("Riwayat", "Recent")}</h2>
                {!saveHistory && (
                  <span className="telemetry-mono inline-flex items-center gap-1 rounded-full bg-[var(--clean-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--clean)]">
                    <Lock className="h-3 w-3" />
                    {t("RAM-ONLY · 0 DISIMPAN", "RAM-ONLY · NOTHING SAVED")}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">
                {saveHistory
                  ? t("Disimpan lokal di IndexedDB browser ini saja.", "Stored locally in this browser's IndexedDB only.")
                  : t(
                      "Mode RAM-Only aktif: file & riwayat langsung sirna saat tab ditutup atau klik Burn.",
                      "RAM-Only mode active: files & history vanish when closing this tab or clicking Burn.",
                    )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="ephemeralToggle" className="cursor-pointer text-xs font-bold text-[var(--ink)]">
                  {t("Simpan riwayat lokal", "Save local history")}
                </label>
                <button
                  id="ephemeralToggle"
                  type="button"
                  role="switch"
                  aria-checked={saveHistory}
                  onClick={() => onToggleSaveHistory(!saveHistory)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    saveHistory ? "bg-[var(--brand)]" : "bg-[var(--subtle)] border border-[var(--line)]"
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 rounded-full shadow-xs transition-transform ${
                      saveHistory
                        ? "translate-x-[22px] bg-[var(--brand-ink)]"
                        : "translate-x-[3px] bg-[var(--ink)]"
                    }`}
                  />
                </button>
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
          </div>

          {history.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">
              {saveHistory
                ? t("Belum ada file yang diproses.", "No files processed yet.")
                : t(
                    "Mode RAM-Only aktif — tidak ada file yang ditulis ke penyimpanan browser.",
                    "RAM-Only mode active — zero files written to browser storage.",
                  )}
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
                  <span className="text-base font-bold text-[var(--ink)] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pb-4 text-[13px] leading-relaxed text-[var(--muted)]">{isEn ? f.aEn : f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] py-5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 text-xs text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Sirna · sirna.limaraya.com</span>
            <span aria-hidden="true">·</span>
            <span className="telemetry-mono text-[11px] font-semibold text-[var(--ink)]">
              {t("Update Des 2026", "Updated Dec 2026")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href="https://github.com/bobbyfch/sirna"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4 transition-colors hover:opacity-80"
            >
              {t("GitHub (Open Source)", "GitHub (Open Source)")}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://limaraya.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[var(--ink)]"
            >
              © 2026 Bobby Fajar Christian · limaraya.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
